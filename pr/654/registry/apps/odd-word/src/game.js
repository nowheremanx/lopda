/* Odd Word (谁是卧底): the game. MIT.
 *
 * Six seats. In "play" you hold one, five are AI; in "watch" all six are AI and the words and the odd seat are shown;
 * "demo" is a recorded watch game played back for free (src/demo.js). The engine decides everything: whose turn it is,
 * what is a legal clue (one line, no more than 30 characters, never the word itself), who is out, who wins. A model only
 * proposes a clue or a vote through LoAgents.ask; a clue that breaks a rule is sent back once, then a rule bot speaks.
 * A seat never learns another's word, and nobody (the AI included) is told whether they hold the odd word.
 *
 * The state is saved after every step (PAD.save "game"), so a call stopped by HOME or a locked phone is asked again
 * from where it stopped. Cost per game: about 30 calls of 1-2 thousand tokens (SPEC.md 6.12, decisions.md section 118).
 */
(function () {
  "use strict";
  var LANG = PAD.lang === "en" ? "en" : "zh", T = OW_TEXT[LANG], N = 6, MAX_CLUE = 30, MAX_JAB = 20, MAX_LAST = 24;
  var S = null, running = false, live = null, aiState = "none", saved = null;
  var lines = [], setup = null, setMode = "watch", bench = OW_BENCH.empty();
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  var rnd = function (n) { return Math.floor(Math.random() * n); };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- the game state ---------- */
  /* setup.ai: one {card, line} per AI seat in seat order ("" = random card / the runtime's own line) */
  function newGame(mode, fixed, set) {
    if (fixed) return JSON.parse(JSON.stringify(fixed));
    var pairs = OW_WORDS[LANG], p = pairs[rnd(pairs.length)], flip = rnd(2);
    /* no name that holds either word: a clue naming that seat would be refused, and the name would give a word away */
    var names = shuffle(OW_NAMES[LANG].filter(function (n) {
      return n.toLowerCase().indexOf(p[0].toLowerCase()) < 0 && n.toLowerCase().indexOf(p[1].toLowerCase()) < 0;
    })), cards = shuffle(OW_CARDS.map(function (c, i) { return i; }));
    var human = mode === "play" ? rnd(N) : -1, seats = [], ai = (set && set.ai) || [], k = 0;
    /* chosen cards stay; random seats draw from the cards nobody chose */
    var chosen = ai.map(function (a) { return a && typeof a.card === "number" ? a.card : -1; });
    cards = cards.filter(function (c) { return chosen.indexOf(c) < 0; });
    var def = lines.filter(function (l) { return l.def; })[0] || lines[0] || null;
    for (var i = 0; i < N; i++) {
      var seat = { name: names[i], card: 0, av: rnd(1e9), human: i === human, alive: true, tok: 0 };
      if (i !== human) {
        var a = ai[k++] || {}, line = lineById(a.line) || def;
        seat.card = typeof a.card === "number" && OW_CARDS[a.card] ? a.card : cards.length ? cards.shift() : rnd(OW_CARDS.length);
        if (line) { seat.line = line.id; seat.lineName = line.name; seat.model = line.model; }
      }
      seats.push(seat);
    }
    return { v: 1, lang: LANG, game: "w" + Date.now().toString(36), mode: mode, pair: [p[flip], p[1 - flip]], spy: rnd(N),
      seats: seats, round: 1, phase: "desc", start: rnd(N), turn: 0, log: [], votes: {}, winner: null };
  }
  function lineById(id) { for (var i = 0; i < lines.length; i++) if (lines[i].id === id) return lines[i]; return null; }
  function wordOf(i) { return i === S.spy ? S.pair[1] : S.pair[0]; }
  function alive() { var a = []; S.seats.forEach(function (s, i) { if (s.alive) a.push(i); }); return a; }
  function order() {
    var a = [], i, k;
    for (k = 0; k < N; k++) { i = (S.start + S.round - 1 + k) % N; if (S.seats[i].alive) a.push(i); }
    return a;
  }
  function human() { for (var i = 0; i < N; i++) if (S.seats[i].human) return i; return -1; }
  function shown(i) { return S.seats[i].human ? T.you : S.seats[i].name; }
  function say(kind, seat, text, extra) {
    var e = { r: S.round, k: kind, s: seat, t: text };
    if (extra) for (var k in extra) e[k] = extra[k];
    S.log.push(e); drawLog(); return e;
  }
  function spend(i, r) { var u = r && r.usage; if (u) S.seats[i].tok = (S.seats[i].tok || 0) + (u["in"] || 0) + (u.out || 0); }
  function store() { try { PAD.save("game", S); } catch (e) {} }

  /* ---------- the prompts: the rules and the card stay the same all game, the log grows ---------- */
  function rules() {
    return "You are a player in the party game Odd Word. Six players sit at a table, seats 1 to 6. Each got a secret word. " +
      "Five share the same word; one player, the odd one, got a different but related word and does not know it. " +
      "Each round every player still in gives one short clue about their own word, without saying the word. Then everyone " +
      "votes for who they think holds the odd word; most votes is out, a tie means nobody. The others win when the odd one " +
      "is voted out; the odd one wins by staying in until three players are left. You are not told whether you are the odd " +
      "one: compare the others' clues with your word. If most clues do not fit your word, you are probably the odd one: then " +
      "give vague clues that could fit both words, and vote for someone else. Never say your word. Keep it friendly: no " +
      "swearing, no insults about people. Write in " + (LANG === "en" ? "English" : "Chinese") + ".";
  }
  function persona(i) {
    var c = OW_CARDS[S.seats[i].card];
    return "You are seat " + (i + 1) + ", named " + S.seats[i].name + ". " + c.description + " " + c.personality +
      " A line in your manner: " + c.mes_example;
  }
  function logLines() {
    return S.log.filter(function (e) { return e.k !== "sys"; }).map(function (e) {
      /* a tie has no seat (-1) */
      var who = e.s >= 0 ? "seat " + (e.s + 1) + " (" + S.seats[e.s].name + ")" : "";
      if (e.k === "desc") return "Round " + e.r + ", " + who + " clue: " + LoAgents.quote(e.t, 60);
      if (e.k === "vote") return "Round " + e.r + ", " + who + " voted seat " + (e.v + 1) + (e.t ? ": " + LoAgents.quote(e.t, 40) : "");
      if (e.k === "out") return "Round " + e.r + ": " + who + " was voted out and had the common word.";
      if (e.k === "tie") return "Round " + e.r + ": a tie, nobody out.";
      if (e.k === "last") return who + " last words: " + LoAgents.quote(e.t, 40);
      return "";
    }).filter(Boolean);
  }
  function others(i) { return alive().filter(function (j) { return j !== i; }); }
  function clean(s) { return String(s || "").trim().replace(/^["'「“]+|["'」”]+$/g, "").trim(); }
  function chatFor() { return S.mode === "demo" ? OW_DEMO_CHAT : undefined; }

  function askClue(i) {
    return LoAgents.ask({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".d" + S.round, max: 150, timeout: 25000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        question: "Round " + S.round + ". Give your clue: one sentence, at most " + MAX_CLUE + " characters.",
        answer: '{"say": "..."}' }),
      onText: function (piece, all) { var m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(all); if (m) liveLine(i, m[1]); },
      validate: function (j) {
        var t = clean(j && j.say);
        var bad = LoAgents.checkLine(t, { max: MAX_CLUE, banned: S.pair });
        return bad ? { error: bad + "." } : { value: t };
      },
      fallback: function () { return T.botClues[rnd(T.botClues.length)]; }
    });
  }
  function askVote(i) {
    var can = others(i);
    return LoAgents.ask({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".v" + S.round, max: 120, timeout: 25000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        question: "Round " + S.round + ". Vote for the seat you think holds the odd word. You may vote for seats " +
          can.map(function (j) { return j + 1; }).join(", ") + ". Add one short jab at that player, at most " + MAX_JAB + " characters.",
        answer: '{"vote": <seat number>, "jab": "..."}' }),
      validate: function (j) {
        var v = j && +j.vote - 1;
        if (can.indexOf(v) < 0) return { error: "vote must be one of seats " + can.map(function (k) { return k + 1; }).join(", ") + "." };
        var t = clean(j.jab), bad = t ? LoAgents.checkLine(t, { max: MAX_JAB, banned: S.pair }) : null;
        return bad ? { error: bad + "." } : { value: { vote: v, jab: t } };
      },
      fallback: function () { return { vote: botVote(i, can), jab: "" }; }
    });
  }
  function askLast(i) {
    return LoAgents.ask({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".l" + S.round, max: 100, timeout: 20000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        question: "You were just voted out, and you had the common word. Say one last line to the table, at most " + MAX_LAST +
          " characters, without saying your word.", answer: '{"say": "..."}' }),
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_LAST, banned: S.pair });
        return bad ? { error: bad + "." } : { value: t };
      },
      fallback: function () { return T.botLast; }
    });
  }
  /* the rule bot's vote: whoever got the most votes so far, else anyone */
  function botVote(i, can) {
    var score = {};
    S.log.forEach(function (e) { if (e.k === "vote" && can.indexOf(e.v) >= 0) score[e.v] = (score[e.v] || 0) + 1; });
    var best = can.slice().sort(function (a, b) { return (score[b] || 0) - (score[a] || 0); });
    return (score[best[0]] || 0) > 0 && Math.random() < 0.7 ? best[0] : can[rnd(can.length)];
  }

  /* ---------- the loop: one step at a time, saved after each ---------- */
  function step() {
    if (!running) return;
    store(); drawSeats();
    if (S.phase === "desc") return clueStep();
    if (S.phase === "vote") return voteStep();
    if (S.phase === "over") return endGame();
  }
  function paceMs() { return S.mode === "play" ? 500 : 900; }
  function stopped(e) {
    if (!running) return;
    live = null;
    if (e && e.code === "stopped") { showAction("paused"); return; }
    throw e;
  }
  function clueStep() {
    var ord = order();
    if (S.turn >= ord.length) { S.phase = "vote"; S.votes = {}; step(); return; }
    var i = ord[S.turn];
    if (S.turn === 0) say("sys", -1, fmt(T.round, { n: S.round }));
    if (S.seats[i].human) { showAction("clue"); return; }
    showAction("think", i);
    live = askClue(i);
    live.then(function (r) {
      live = null; if (!running) return;
      spend(i, r); say("desc", i, r.value, r.via === "ai" ? null : { bot: 1 });
      S.turn++;
      return wait(paceMs()).then(step);
    }, stopped);
  }
  function humanClue(text) {
    var t = clean(text), bad = !t ? T.empty : t.length > MAX_CLUE ? T.tooLong
      : LoAgents.checkLine(t, { max: MAX_CLUE, banned: [wordOf(human())] }) ? T.mustNot : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    say("desc", human(), t);
    S.turn++; PAD.sfx("tap"); step();
  }
  function voteStep() {
    var voters = alive().filter(function (i) { return !S.seats[i].human && S.votes[i] == null; });
    var h = human(), needHuman = h >= 0 && S.seats[h].alive && S.votes[h] == null;
    showAction(needHuman ? "vote" : "voting");
    var asks = voters.map(askVote), all = Promise.all(asks);
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    all.then(function (rs) {
      live = null; if (!running) return;
      rs.forEach(function (r, k) { spend(voters[k], r); S.votes[voters[k]] = { v: r.value.vote, t: r.value.jab, bot: r.via !== "ai" }; });
      store();
      maybeTally();
    }, stopped);
  }
  function humanVote(j) {
    var h = human();
    if (S.votes[h] != null || j === h || !S.seats[j].alive) return;
    S.votes[h] = { v: j, t: "" }; PAD.sfx("tap"); store(); drawSeats();
    showAction(alive().every(function (i) { return S.votes[i] != null; }) ? "" : "voting");
    maybeTally();
  }
  function maybeTally() {
    if (!alive().every(function (i) { return S.votes[i] != null; })) return;
    var count = {}, top = -1, n = 0, tie = false;
    alive().forEach(function (i) {
      var v = S.votes[i]; count[v.v] = (count[v.v] || 0) + 1;
      say("vote", i, v.t, { v: v.v, bot: v.bot ? 1 : 0 });
    });
    Object.keys(count).forEach(function (k) { if (count[k] > n) { n = count[k]; top = +k; tie = false; } else if (count[k] === n) tie = true; });
    S.votes = {};
    if (tie) { say("tie", -1, T.tie); return next(); }
    S.seats[top].alive = false;
    if (top === S.spy) { say("sys", -1, fmt(T.outSpy, { name: shown(top) })); S.winner = "civ"; S.phase = "over"; return wait(paceMs()).then(step); }
    say("out", top, fmt(T.outCiv, { name: shown(top) }));
    if (S.seats[top].human) return next();
    showAction("think", top);
    live = askLast(top);
    live.then(function (r) { live = null; if (!running) return; spend(top, r); say("last", top, r.value, r.via === "ai" ? null : { bot: 1 }); return next(); }, stopped);
  }
  function next() {
    if (S.seats[S.spy].alive && alive().length <= 3) { S.winner = "spy"; S.phase = "over"; }
    else if (S.round >= 6) { S.winner = "spy"; S.phase = "over"; }
    else { S.round++; S.phase = "desc"; S.turn = 0; }
    return wait(paceMs()).then(step);
  }
  function endGame() {
    running = false;
    if (OW_BENCH.record(bench, S)) { try { PAD.save("bench", bench); } catch (e) {} }
    store();
    var spy = shown(S.spy);
    $("result").textContent = S.winner === "civ" ? fmt(T.civWin, { name: spy }) : fmt(T.spyWin, { name: spy });
    $("words").textContent = fmt(T.words, { c: S.pair[0], s: S.pair[1] });
    $("cost").textContent = "";
    if (S.mode !== "demo" && PAD.ai) {
      PAD.ai.endGame(S.game);
      PAD.ai.usage(S.game).then(function (u) { $("cost").textContent = fmt(T.cost, { calls: u.calls, tok: u["in"] + u.out }); }, function () {});
    }
    PAD.sfx(S.winner === "civ" ? (S.mode === "play" && human() === S.spy ? "lose" : "win") : (human() === S.spy ? "win" : "lose"));
    drawSeats(true); showAction("end");
  }

  /* ---------- drawing ---------- */
  var TONES = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  /* a face of 16 x 16 pixels from the seat's seed (src/faces.js); a seat that is out fades to the middle tone */
  function avatar(seed, out) {
    var c = document.createElement("canvas"); c.width = c.height = 16;
    var x = c.getContext("2d"), im = x.createImageData(16, 16), g = OW_FACE(seed);
    for (var k = 0; k < g.length; k++) {
      var t = g[k]; if (t < 0) continue;
      if (out && t < 2) t = 2;
      var o = k * 4; im.data[o] = TONES[t][0]; im.data[o + 1] = TONES[t][1]; im.data[o + 2] = TONES[t][2]; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    c.className = "face";
    return c;
  }
  /* the seats the player may vote for now: tap a face to vote */
  function canPick(j) {
    var h = human();
    return S.phase === "vote" && running && h >= 0 && S.seats[h].alive && S.votes[h] == null && j !== h && S.seats[j].alive;
  }
  function drawSeats(reveal) {
    var box = $("seats"); box.textContent = "";
    var god = S.mode !== "play" || reveal, seen = {};
    S.seats.forEach(function (s) { if (s.line) seen[s.line] = 1; });
    var mixed = Object.keys(seen).length > 1;
    S.seats.forEach(function (s, i) {
      var d = document.createElement("div"); d.className = "seat" + (s.alive ? "" : " out") + (s.human ? " me" : "");
      d.id = "seat" + i;
      if (canPick(i)) {
        d.className += " pick"; d.setAttribute("role", "button"); d.setAttribute("tabindex", "0");
        d.addEventListener("click", function () { humanVote(i); });
        d.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); humanVote(i); } });
      }
      d.appendChild(avatar(s.av, !s.alive));
      var n = document.createElement("b"); n.textContent = (i + 1) + " " + shown(i); d.appendChild(n);
      var m = document.createElement("small");
      var tags = [];
      if (!s.human) tags.push(OW_CARDS[s.card].label[LANG]);
      if (!s.human && mixed && s.lineName) tags.push(s.lineName);
      if (god && i === S.spy) tags.push(T.spyMark);
      if (!s.alive) tags.push(T.outMark);
      var hv = S.votes && S.votes[human()];
      if (S.phase === "vote" && hv && hv.v === i) tags.unshift(T.myVote);
      m.textContent = tags.join(" · "); d.appendChild(m);
      box.appendChild(d);
    });
    var h = human();
    $("word").textContent = S.mode === "play" && !reveal ? fmt(T.yourWord, { w: wordOf(h) }) : fmt(T.godView, { c: S.pair[0], s: S.pair[1] });
    $("tag").textContent = S.mode === "demo" ? T.demoTag : fmt(T.round, { n: S.round });
  }
  function drawLog() {
    var box = $("log"); box.textContent = "";
    S.log.forEach(function (e) { box.appendChild(logLine(e)); });
    box.scrollTop = box.scrollHeight;
  }
  function span(t) { var s = document.createElement("span"); s.textContent = t; return s; }
  function logLine(e) {
    var p = document.createElement("p");
    if (e.k === "sys" || e.k === "tie" || e.k === "out") { p.className = "sys"; p.textContent = e.t; return p; }
    var who = document.createElement("b");
    if (e.k === "vote") {
      who.textContent = fmt(T.votedFor, { a: shown(e.s), b: shown(e.v) });
      p.appendChild(who);
      if (e.t) p.appendChild(span("「" + e.t + "」"));
    } else {
      who.textContent = (e.k === "last" ? fmt(T.lastWords, { name: shown(e.s) }) : shown(e.s)) + "：";
      p.appendChild(who); p.appendChild(span(e.t));
    }
    if (e.bot) { var b = document.createElement("small"); b.textContent = " (" + T.bot + ")"; p.appendChild(b); }
    return p;
  }
  function liveLine(i, text) {
    var p = $("live"); p.hidden = false;
    p.textContent = shown(i) + "：" + text.replace(/\\n/g, " ").replace(/\\"/g, "\"");
  }
  function showAction(kind, seat) {
    var a = $("act"); a.textContent = ""; $("live").hidden = true; $("hint").textContent = "";
    function btn(label, fn, primary) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label; if (primary) b.className = "primary";
      b.addEventListener("click", fn); a.appendChild(b); return b;
    }
    if (kind === "think") { $("hint").textContent = fmt(T.thinking, { name: shown(seat) }); highlight(seat); return; }
    highlight(-1);
    if (kind === "voting") { $("hint").textContent = T.voting; return; }
    if (kind === "clue") {
      $("hint").textContent = T.yourTurn;
      var f = document.createElement("div"); f.className = "row";
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 40; inp.placeholder = T.sayPh; inp.id = "clue";
      inp.setAttribute("enterkeyhint", "send");
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); humanClue(inp.value); } });
      f.appendChild(inp); a.appendChild(f);
      btn(T.say, function () { humanClue(inp.value); }, true);
      return;
    }
    if (kind === "vote") { $("hint").textContent = T.voteNow; return; }
    if (kind === "paused") { $("hint").textContent = T.paused; btn(T.cont, function () { running = true; step(); }, true); btn(T.menu, toMenu); return; }
    if (kind === "end") { btn(T.again, function () { begin(S.mode); }, true); btn(T.menu, toMenu); }
  }
  function highlight(i) {
    for (var k = 0; k < N; k++) { var d = $("seat" + k); if (d) d.classList.toggle("talk", k === i); }
  }

  /* ---------- the screens ---------- */
  function screen(id) { ["menu", "setup", "table", "stats"].forEach(function (s) { $(s).hidden = s !== id; }); }
  /* play and watch open the setup first: each AI seat's card and line, remembered for next time */
  function start(mode) {
    if (mode !== "demo" && aiState !== "ready") { PAD.sfx("err"); return; }
    if (mode === "demo") { begin("demo"); return; }
    setMode = mode;
    (PAD.ai.lines ? PAD.ai.lines() : Promise.resolve([])).then(function (ls) { lines = ls; showSetup(); }, function () { lines = []; showSetup(); });
  }
  function aiSeats() { return setMode === "play" ? N - 1 : N; }
  function select(opts, value, onChange) {
    var w = document.createElement("label"); w.className = "pick";
    var sel = document.createElement("select");
    opts.forEach(function (o) {
      var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1];
      if (o[0] === value) op.selected = true;
      sel.appendChild(op);
    });
    sel.value = value;
    sel.addEventListener("change", function () { onChange(sel.value); });
    w.appendChild(sel); w.appendChild(span("▾"));
    return w;
  }
  function showSetup() {
    if (!setup) setup = { v: 1, ai: [] };
    for (var k = 0; k < N; k++) if (!setup.ai[k]) setup.ai[k] = { card: "", line: "" };
    /* a line that is gone (deleted, turned off) goes back to the default */
    setup.ai.forEach(function (a) { if (a.line && !lineById(a.line)) a.line = ""; });
    var def = lines.filter(function (l) { return l.def; })[0] || lines[0];
    var cardOpts = [["", T.randomCard]].concat(OW_CARDS.map(function (c, i) { return [String(i), c.label[LANG]]; }));
    var lineOpts = [["", fmt(T.defLine, { name: def ? def.name : "" })]].concat(lines.map(function (l) { return [l.id, l.name + " · " + l.model]; }));
    var box = $("setRows"); box.textContent = "";
    for (k = 0; k < aiSeats(); k++) (function (k) {
      var a = setup.ai[k], row = document.createElement("div"); row.className = "setrow";
      var h = document.createElement("b"); h.textContent = fmt(T.aiN, { n: k + 1 }); row.appendChild(h);
      row.appendChild(select(cardOpts, a.card === "" ? "" : String(a.card), function (v) { a.card = v === "" ? "" : +v; keepSetup(); }));
      if (lines.length > 1) row.appendChild(select(lineOpts, a.line, function (v) { a.line = v; keepSetup(); }));
      box.appendChild(row);
    })(k);
    $("setTitle").textContent = setMode === "play" ? T.setPlay : T.setWatch;
    $("setNote").textContent = lines.length > 1 ? (setMode === "watch" ? T.setBench : T.setLines) : T.oneLine;
    $("spread").hidden = lines.length < 2;
    screen("setup");
  }
  function keepSetup() { try { PAD.save("setup", setup); } catch (e) {} }
  /* every line in turn round the table: a quick match of models */
  function spread() {
    for (var k = 0; k < N; k++) setup.ai[k].line = lines.length ? lines[k % lines.length].id : "";
    keepSetup(); showSetup(); PAD.sfx("tap");
  }
  function randomCards() { setup.ai.forEach(function (a) { a.card = ""; }); keepSetup(); showSetup(); PAD.sfx("tap"); }
  function begin(mode) {
    if (mode !== "demo" && aiState !== "ready") { PAD.sfx("err"); return; }
    S = newGame(mode, mode === "demo" ? OW_DEMO_STATE[LANG] : null, setup);
    if (mode === "demo") S.game = "demo";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    running = true; screen("table"); drawLog(); PAD.sfx("ok"); step();
  }
  function resume() {
    if (!saved) return;
    S = saved; saved = null;
    if (S.mode !== "demo" && aiState !== "ready") { S = null; PAD.sfx("err"); refresh(); return; }
    running = true; screen("table"); drawLog(); step();
  }
  function toMenu() {
    running = false; if (live && live.stop) live.stop(); live = null;
    if (S && S.phase !== "over") { saved = S; store(); } else { PAD.remove("game"); saved = null; }
    screen("menu"); refresh();
  }
  function showStats() {
    var box = $("benchList"); box.textContent = "";
    var rows = OW_BENCH.rows(bench);
    $("benchNote").textContent = fmt(T.benchNote, { n: OW_BENCH.ENOUGH });
    if (!rows.length) { var e = document.createElement("p"); e.className = "line"; e.textContent = T.benchNone; box.appendChild(e); }
    rows.forEach(function (r) {
      var d = document.createElement("div"); d.className = "bench";
      var h = document.createElement("b"); h.textContent = r.name + " · " + r.model; d.appendChild(h);
      var p = function (t) { var x = document.createElement("p"); x.className = "line"; x.textContent = t; d.appendChild(x); };
      p(fmt(T.benchGames, { n: r.games }) + (r.enough ? "" : " " + T.benchFew));
      p(fmt(T.benchRoles, { sn: r.spy.n, sw: r.spy.won, cn: r.civ.n, cw: r.civ.won }));
      p(fmt(T.benchHit, { hit: r.hit == null ? "-" : r.hit + "%", bot: r.bot == null ? "-" : r.bot + "%", tok: r.tok }));
      box.appendChild(d);
    });
    $("benchClear").hidden = !rows.length;
    screen("stats");
  }
  function refresh() {
    LoAgents.status().then(function (s) {
      aiState = s.state;
      $("state").textContent = s.state === "ready" ? fmt(T.ready, { left: s.left.day }) : T[s.state] || T.nokey;
      $("play").disabled = $("watch").disabled = s.state !== "ready";
      $("demo").className = s.state === "ready" ? "" : "primary";
      $("resume").hidden = !(saved && saved.phase !== "over");
    });
  }

  $("title").textContent = T.title; $("sub").textContent = T.sub; $("note").textContent = T.aiNote;
  $("play").textContent = T.play; $("watch").textContent = T.watch; $("demo").textContent = T.demo; $("resume").textContent = T.resume;
  $("go").textContent = T.go; $("setBack").textContent = T.back; $("spread").textContent = T.spread; $("randCards").textContent = T.randCards;
  $("benchBtn").textContent = T.bench; $("benchTitle").textContent = T.bench; $("benchBack").textContent = T.back; $("benchClear").textContent = T.benchClear;
  $("rulesH").textContent = T.rules; $("rulesP").textContent = T.rulesText; $("stop").textContent = T.stop;
  $("play").addEventListener("click", function () { start("play"); });
  $("watch").addEventListener("click", function () { start("watch"); });
  $("demo").addEventListener("click", function () { start("demo"); });
  $("resume").addEventListener("click", resume);
  $("go").addEventListener("click", function () { begin(setMode); });
  $("setBack").addEventListener("click", function () { screen("menu"); refresh(); });
  $("spread").addEventListener("click", spread);
  $("randCards").addEventListener("click", randomCards);
  $("benchBtn").addEventListener("click", showStats);
  $("benchBack").addEventListener("click", function () { screen("menu"); });
  $("benchClear").addEventListener("click", function () {
    if ($("benchClear").getAttribute("data-sure") !== "1") { $("benchClear").setAttribute("data-sure", "1"); $("benchClear").textContent = T.benchSure; return; }
    bench = OW_BENCH.empty(); PAD.remove("bench"); $("benchClear").setAttribute("data-sure", "0"); $("benchClear").textContent = T.benchClear; showStats();
  });
  $("stop").addEventListener("click", toMenu);
  PAD.on("back", function () {
    if (!$("table").hidden) toMenu();
    else if (!$("setup").hidden || !$("stats").hidden) { screen("menu"); refresh(); }
    else PAD.exit();
  });
  PAD.load("setup").then(function (x) { if (x && x.v === 1 && Array.isArray(x.ai)) setup = x; }, function () {});
  PAD.load("bench").then(function (x) { bench = OW_BENCH.load(x); }, function () {});
  PAD.load("game").then(function (g) {
    if (g && g.v === 1 && g.phase !== "over" && g.lang === LANG && Array.isArray(g.seats) && g.seats.length === N) saved = g;
    refresh();
  }, function () { refresh(); });
  screen("menu");
})();
