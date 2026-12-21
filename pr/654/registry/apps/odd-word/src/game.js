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
  var LANG = PAD.lang === "en" ? "en" : "zh", T = OW_TEXT[LANG], MAX_CLUE = 30, MAX_JAB = 20, MAX_LAST = 24, MAX_WHY = 60;
  var N_SEATS = 6, MAX_ROUNDS = 8;
  var S = null, running = false, live = null, aiState = "none", saved = null;
  var lines = [], setup = null, setMode = "watch", bench = OW_BENCH.empty(), pick = -1;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  var rnd = function (n) { return Math.floor(Math.random() * n); };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- the game state ---------- */
  /* setup.ai: one {card, line} per AI seat in seat order ("" = random card / the runtime's own line) */
  /* six players, set.k odd ones (1 or 2), the odd ones sharing the odd word */
  function sizes(set) { return { n: N_SEATS, k: set && set.k === 2 ? 2 : 1 }; }
  function newGame(mode, fixed, set) {
    if (fixed) return upgrade(JSON.parse(JSON.stringify(fixed)));
    var size = sizes(set), N = size.n;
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
    var odd = shuffle(seats.map(function (s, i) { return i; })).slice(0, size.k).sort();
    return { v: 1, lang: LANG, game: "w" + Date.now().toString(36), mode: mode, pair: [p[flip], p[1 - flip]], odd: odd,
      seats: seats, round: 1, phase: "desc", start: rnd(N), turn: 0, log: [], votes: {}, winner: null };
  }
  /* a game saved by 0.2.0 or the recorded one: one odd seat in spy */
  function upgrade(g) { if (g && !Array.isArray(g.odd) && typeof g.spy === "number") { g.odd = [g.spy]; delete g.spy; } return g; }
  function count() { return S.seats.length; }
  function isOdd(i) { return S.odd.indexOf(i) >= 0; }
  /* one odd one wins when three are left (the usual rule); two odd ones win when they are as many as the table.
     Played out with a table that spots an odd one two to three times better than chance, both give the odd side about
     three games in ten (decisions.md section 118); two odd ones on the three-left rule would win about half. */
  function oddWins() {
    var o = oddAlive(), c = alive().length - o;
    if (!o) return false;
    return S.odd.length === 1 ? o + c <= 3 : o >= c;
  }
  function oddAlive() { return S.odd.filter(function (i) { return S.seats[i].alive; }).length; }
  function lineById(id) { for (var i = 0; i < lines.length; i++) if (lines[i].id === id) return lines[i]; return null; }
  function wordOf(i) { return isOdd(i) ? S.pair[1] : S.pair[0]; }
  function alive() { var a = []; S.seats.forEach(function (s, i) { if (s.alive) a.push(i); }); return a; }
  function order() {
    var a = [], i, k;
    var N = count();
    for (k = 0; k < N; k++) { i = (S.start + S.round - 1 + k) % N; if (S.seats[i].alive) a.push(i); }
    return a;
  }
  function human() { for (var i = 0; i < count(); i++) if (S.seats[i].human) return i; return -1; }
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
    var N = count(), K = S.odd.length, odd = K === 1
      ? "One player, the odd one, got a different but related word and does not know it. "
      : "Two players, the odd ones, both got the same different but related word, and neither knows it. ";
    return "You are a player in the party game Odd Word. " + N + " players sit at a table, seats 1 to " + N + ". Each got a " +
      "secret word. " + (N - K) + " share the same word. " + odd +
      "Each round every player still in gives one short clue about their own word, without saying the word. Then everyone " +
      "votes for who they think holds the odd word; most votes is out. On a tie the others vote once more between the tied " +
      "players; a second tie means nobody is out. The others win when every odd one " +
      "is voted out; " + (K === 1 ? "the odd one wins by staying in until three players are left. "
        : "the odd ones win when as many odd ones as others are left. ") + "At most " + MAX_ROUNDS + " rounds: an odd one " +
      "still in after round " + MAX_ROUNDS + " wins for the odd side. You are not told whether you are " + (K === 1 ? "the odd one" : "an odd one") + ": compare the others' " +
      "clues with your word. If most clues do not fit your word, you are probably odd: then give vague clues that could fit " +
      "both words, and vote for someone else. " +
      (K === 2 ? "If you think you are odd, the other player whose clues fit your word is likely your partner: cover for " +
        "them quietly, don't vote for them, and don't make it obvious. " : "") +
      "Never say your word. Keep it friendly: no swearing, no insults about people. Before you answer, write one short " +
      "private thought in \"think\" (at most " + MAX_WHY + " characters, in " + (LANG === "en" ? "English" : "Chinese") +
      "): what you suspect and why. Nobody at the table sees it; it is shown after the game. Each round, judge afresh " +
      "from all the clues so far: your notes may be wrong. Write in " + (LANG === "en" ? "English" : "simplified Chinese") + ".";
  }
  /* the seat's own last two thoughts, with when it had them: enough to remember, not so many that it only repeats
     itself (a seat fed four of them kept the same suspect for six rounds) */
  function memo(i) {
    var mine = S.log.filter(function (e) { return e.s === i && e.w; }).slice(-2);
    return mine.map(function (e) {
      var when = e.k === "desc" ? "giving a clue" : e.k === "vote" ? "voting" : "last words";
      return "Round " + e.r + ", " + when + ": " + LoAgents.quote(e.w, MAX_WHY);
    }).join("\n");
  }
  /* where the table stands, said plainly each turn: who is in, who is out and what they held, last round's votes */
  function situation() {
    var inn = alive().map(function (j) { return j + 1; }).join(", ");
    var out = S.log.filter(function (e) { return e.k === "out" || e.k === "odd"; }).map(function (e) {
      return "seat " + (e.s + 1) + " (" + (e.k === "odd" ? "odd word" : "common word") + ")";
    });
    var votes = {}, last = 0;
    S.log.forEach(function (e) { if (e.k === "vote") last = e.r; });
    S.log.forEach(function (e) { if (e.k === "vote" && e.r === last && !e.pk) votes[e.v] = (votes[e.v] || 0) + 1; });
    var vs = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; }).map(function (k) { return "seat " + (+k + 1) + " got " + votes[k]; });
    return "Round " + S.round + " of " + MAX_ROUNDS + ". Still in: seats " + inn + "." +
      (out.length ? " Out: " + out.join(", ") + "." : "") +
      (vs.length ? " Votes in round " + last + ": " + vs.join(", ") + "." : "") +
      (S.odd.length === 2 ? " Odd ones still in: " + oddAlive() + "." : "") + " ";
  }
  /* an answer's line and thought: the AI's {say, why}, or a rule bot's plain line */
  function spoken(r) { var v = r.value; return typeof v === "string" ? { t: v, w: "" } : { t: v.say, w: v.why || "" }; }
  function thought(j) { return String((j && j.think) || "").replace(/[\r\n]+/g, " ").trim().slice(0, MAX_WHY); }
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
      if (e.k === "vote") return "Round " + e.r + (e.pk ? " runoff" : "") + ", " + who + " voted seat " + (e.v + 1) + (e.t ? ": " + LoAgents.quote(e.t, 40) : "");
      if (e.k === "pk") return "Round " + e.r + ": a tie between seats " + e.c.map(function (j) { return j + 1; }).join(" and ") + "; the others vote again between them.";
      if (e.k === "out") return "Round " + e.r + ": " + who + " was voted out and had the common word.";
      if (e.k === "odd") return "Round " + e.r + ": " + who + " was voted out and had the odd word. One odd one is still in.";
      if (e.k === "tie") return "Round " + e.r + ": a tie, nobody out.";
      if (e.k === "last") return who + " last words: " + LoAgents.quote(e.t, 40);
      return "";
    }).filter(Boolean);
  }
  function others(i) { return alive().filter(function (j) { return j !== i; }); }
  function clean(s) { return String(s || "").trim().replace(/^["'「“]+|["'」”]+$/g, "").trim(); }
  function chatFor() { return S.mode === "demo" ? OW_DEMO_CHAT : undefined; }

  /* every agent turn goes through here: the trace keeps what happened (line, answer, why a rule bot played, time,
     tokens) for the exported game; the prompts of the first turns a rule bot played are kept too */
  var TRACE_MAX = 300, PROMPTS_MAX = 10;
  function agentAsk(o) {
    var t0 = Date.now(), p = LoAgents.ask(o);
    var q = p.then(function (r) { trace(o, r, Date.now() - t0); return r; });
    q.stop = p.stop;
    return q;
  }
  function trace(o, r, ms) {
    if (!S.trace) S.trace = [];
    if (S.trace.length >= TRACE_MAX) return;
    var u = r.usage || {}, e = { who: o.who, line: o.line || "", via: r.via, tries: r.tries, ms: ms,
      "in": u["in"] || 0, out: u.out || 0, text: String(r.text || "").slice(0, 400) };
    if (r.why) e.why = r.why;
    if (r.via !== "ai" && S.trace.filter(function (x) { return x.prompt; }).length < PROMPTS_MAX)
      e.prompt = o.messages.map(function (m) { return { role: m.role, content: m.content.slice(0, 4000) }; });
    S.trace.push(e);
  }
  function askClue(i) {
    return agentAsk({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".d" + S.round, max: 300, timeout: 40000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        memo: memo(i), question: situation() + "Give your clue: one sentence, at most " + MAX_CLUE + " characters.",
        answer: '{"think": "...", "say": "..."}' }),
      onText: function (piece, all) { var m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(all); if (m) liveLine(i, m[1]); },
      validate: function (j) {
        var t = clean(j && j.say);
        var bad = LoAgents.checkLine(t, { max: MAX_CLUE, banned: [wordOf(i)] });
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j) } };
      },
      fallback: function () { return T.botClues[rnd(T.botClues.length)]; }
    });
  }
  function askVote(i) {
    var can = S.pk ? S.pk.filter(function (j) { return j !== i; }) : others(i);
    return agentAsk({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".v" + S.round, max: 250, timeout: 40000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        memo: memo(i), question: situation() + (S.pk ? "A runoff: seats " + S.pk.map(function (j) { return j + 1; }).join(" and ") +
          " tied. " : "") + "Vote for the seat you think holds the odd word. You may vote for seats " +
          can.map(function (j) { return j + 1; }).join(", ") + ". Add one short jab at that player, at most " + MAX_JAB + " characters.",
        answer: '{"think": "...", "vote": <seat number>, "jab": "..."}' }),
      validate: function (j) {
        var v = j && +j.vote - 1;
        if (can.indexOf(v) < 0) return { error: "vote must be one of seats " + can.map(function (k) { return k + 1; }).join(", ") + "." };
        var t = clean(j.jab), bad = t ? LoAgents.checkLine(t, { max: MAX_JAB, banned: [wordOf(i)] }) : null;
        return bad ? { error: bad + "." } : { value: { vote: v, jab: t, why: thought(j) } };
      },
      fallback: function () { return { vote: botVote(i, can), jab: "" }; }
    });
  }
  function askLast(i) {
    return agentAsk({
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".l" + S.round, max: 200, timeout: 40000,
      messages: LoAgents.prompt({ rules: rules(), persona: persona(i), log: logLines(), secret: "Your word: " + wordOf(i) + ".",
        memo: memo(i), question: situation() + "You were just voted out, and you had the common word. Say one last line to the table, at most " + MAX_LAST +
          " characters, without saying your word.", answer: '{"think": "...", "say": "..."}' }),
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_LAST, banned: [wordOf(i)] });
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j) } };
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
    if (S.phase === "last") return lastStep();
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
      var x = spoken(r);
      spend(i, r); say("desc", i, x.t, r.via === "ai" ? (x.w ? { w: x.w } : null) : { bot: 1, why: r.why || "" });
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
  /* who votes now: everyone still in; in a runoff, everyone but the tied (all of them when nobody else is left) */
  function votersNow() {
    var a = alive();
    if (!S.pk) return a;
    var v = a.filter(function (i) { return S.pk.indexOf(i) < 0; });
    return v.length ? v : a;
  }
  function voteStep() {
    var voters = votersNow().filter(function (i) { return !S.seats[i].human && S.votes[i] == null; });
    var h = human(), needHuman = h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null;
    showAction(needHuman ? "vote" : "voting");
    var asks = voters.map(askVote), all = Promise.all(asks);
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    all.then(function (rs) {
      live = null; if (!running) return;
      rs.forEach(function (r, k) { spend(voters[k], r); S.votes[voters[k]] = { v: r.value.vote, t: r.value.jab, bot: r.via !== "ai", w: r.value.why || "", why: r.via !== "ai" ? r.why || "" : "" }; });
      store();
      maybeTally();
    }, stopped);
  }
  /* your vote: tap a face (tap another to change), then a line like the AI's jab, or none, and the button casts it */
  function humanVote(j) {
    var h = human();
    if (S.votes[h] != null || j === h || !S.seats[j].alive) return;
    pick = j; PAD.sfx("tap"); drawSeats(); showAction("voteSay", j);
  }
  function castVote(text) {
    var h = human(), t = clean(text);
    if (pick < 0 || S.votes[h] != null) return;
    var bad = !t ? null : t.length > MAX_JAB ? fmt(T.tooLongN, { n: MAX_JAB }) : LoAgents.checkLine(t, { max: MAX_JAB, banned: [wordOf(h)] }) ? T.mustNot : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    S.votes[h] = { v: pick, t: t }; pick = -1; PAD.sfx("ok"); store(); drawSeats();
    showAction(votersNow().every(function (i) { return S.votes[i] != null; }) ? "" : "voting");
    maybeTally();
  }
  /* last words of a seat voted out with the common word: the AI's, or yours, typed or skipped */
  function lastStep() {
    var top = S.lastSeat;
    function done(text, extra) {
      delete S.lastSeat;
      if (text) say("last", top, text, extra);
      return next();
    }
    if (S.seats[top].human) { showAction("last"); lastDone = done; return; }
    showAction("think", top);
    live = askLast(top);
    live.then(function (r) {
      live = null; if (!running) return;
      var x = spoken(r);
      spend(top, r); return done(x.t, r.via === "ai" ? (x.w ? { w: x.w } : null) : { bot: 1, why: r.why || "" });
    }, stopped);
  }
  var lastDone = null;
  function humanLast(text, skip) {
    var t = clean(text);
    if (!lastDone) return;
    if (!skip) {
      var bad = !t ? T.empty : t.length > MAX_LAST ? fmt(T.tooLongN, { n: MAX_LAST }) : LoAgents.checkLine(t, { max: MAX_LAST, banned: [wordOf(human())] }) ? T.mustNot : null;
      if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    }
    var f = lastDone; lastDone = null; PAD.sfx("tap");
    f(skip ? "" : t, null);
  }
  function maybeTally() {
    var voters = votersNow();
    if (!voters.every(function (i) { return S.votes[i] != null; })) return;
    var tally = {}, top = -1, n = 0, tie = false, runoff = !!S.pk;
    voters.forEach(function (i) {
      var v = S.votes[i]; tally[v.v] = (tally[v.v] || 0) + 1;
      var ex = { v: v.v, bot: v.bot ? 1 : 0 };
      if (runoff) ex.pk = 1;
      if (v.w) ex.w = v.w;
      if (v.bot && v.why) ex.why = v.why;
      say("vote", i, v.t, ex);
    });
    Object.keys(tally).forEach(function (k) { if (tally[k] > n) { n = tally[k]; top = +k; tie = false; } else if (tally[k] === n) tie = true; });
    S.votes = {};
    if (tie && !runoff) {
      /* a first tie: the tied vote once more, between themselves, by the others */
      S.pk = Object.keys(tally).filter(function (k) { return tally[k] === n; }).map(Number).sort(function (a, b) { return a - b; });
      say("pk", -1, fmt(T.pk, { names: S.pk.map(shown).join(T.and) }), { c: S.pk.slice() });
      return wait(paceMs()).then(step);
    }
    delete S.pk;
    if (tie) { say("tie", -1, T.tie); return next(); }
    S.seats[top].alive = false;
    if (isOdd(top)) {
      var left = oddAlive();
      say("odd", top, left ? fmt(T.outSpyLeft, { name: shown(top), k: left }) : fmt(T.outSpy, { name: shown(top) }));
      if (!left) { S.winner = "civ"; S.phase = "over"; return wait(paceMs()).then(step); }
      return next();
    }
    say("out", top, fmt(T.outCiv, { name: shown(top) }));
    S.phase = "last"; S.lastSeat = top;
    return wait(paceMs()).then(step);
  }
  function next() {
    if (oddWins()) { S.winner = "spy"; S.phase = "over"; }
    else if (S.round >= MAX_ROUNDS) { S.winner = "spy"; S.phase = "over"; say("sys", -1, fmt(T.roundsUp, { n: MAX_ROUNDS })); }
    else { S.round++; S.phase = "desc"; S.turn = 0; }
    return wait(paceMs()).then(step);
  }
  function endGame() {
    running = false;
    if (OW_BENCH.record(bench, S)) { try { PAD.save("bench", bench); } catch (e) {} }
    store();
    var spy = S.odd.map(shown).join(T.and);
    $("result").textContent = S.winner === "civ" ? fmt(T.civWin, { name: spy }) : fmt(T.spyWin, { name: spy });
    $("words").textContent = fmt(T.words, { c: S.pair[0], s: S.pair[1] });
    $("cost").textContent = "";
    if (S.mode !== "demo" && PAD.ai) {
      PAD.ai.endGame(S.game);
      PAD.ai.usage(S.game).then(function (u) { $("cost").textContent = fmt(T.cost, { calls: u.calls, tok: u["in"] + u.out }); }, function () {});
    }
    var mine = S.mode === "play" && isOdd(human()) ? "spy" : "civ";
    PAD.sfx(S.mode !== "play" || S.winner === mine ? "win" : "lose");
    drawSeats(true); drawLog(); showAction("end");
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
    return S.phase === "vote" && running && h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null && j !== h &&
      S.seats[j].alive && (!S.pk || S.pk.indexOf(j) >= 0);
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
      if (god && isOdd(i)) tags.push(T.spyMark);
      if (!s.alive) tags.push(T.outMark);
      var hv = S.votes && S.votes[human()];
      if (S.phase === "vote" && ((hv && hv.v === i) || (!hv && pick === i))) tags.unshift(T.myVote);
      if (S.phase === "vote" && !hv && pick === i) d.className += " talk";
      m.textContent = tags.join(" · "); d.appendChild(m);
      box.appendChild(d);
    });
    var h = human();
    $("word").textContent = S.mode === "play" && !reveal ? fmt(T.yourWord, { w: wordOf(h) }) : fmt(T.godView, { c: S.pair[0], s: S.pair[1] });
    $("tag").textContent = S.mode === "demo" ? T.demoTag : fmt(T.roundOf, { n: S.round, m: MAX_ROUNDS });
  }
  function drawLog() {
    var box = $("log"); box.textContent = "";
    S.log.forEach(function (e) { box.appendChild(logLine(e)); });
    box.scrollTop = box.scrollHeight;
  }
  function span(t) { var s = document.createElement("span"); s.textContent = t; return s; }
  function logLine(e) {
    var p = document.createElement("p");
    if (e.k === "sys" || e.k === "tie" || e.k === "out" || e.k === "odd" || e.k === "pk") { p.className = "sys"; p.textContent = e.t; return p; }
    var who = document.createElement("b");
    if (e.k === "vote") {
      who.textContent = fmt(T.votedFor, { a: shown(e.s), b: shown(e.v) });
      p.appendChild(who);
      if (e.t) p.appendChild(span("「" + e.t + "」"));
    } else {
      who.textContent = (e.k === "last" ? fmt(T.lastWords, { name: shown(e.s) }) : shown(e.s)) + "：";
      p.appendChild(who); p.appendChild(span(e.t));
    }
    if (e.bot) {
      var b = document.createElement("small");
      b.textContent = " (" + T.bot + (e.why ? T.colon + (T.botWhy[e.why] || e.why) : "") + ")"; p.appendChild(b);
    }
    if (e.w && showWhy()) { var w = document.createElement("small"); w.className = "why"; w.textContent = fmt(T.thinks, { w: e.w }); p.appendChild(w); }
    return p;
  }
  /* the AI's private thoughts: always when watching, and after the game for the review when you played */
  function showWhy() { return S.mode !== "play" || S.phase === "over"; }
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
    if (kind === "voteSay" || kind === "last") {
      var vs = kind === "voteSay";
      if (vs) highlight(seat);
      $("hint").textContent = vs ? fmt(T.voteSay, { name: shown(seat) }) : T.yourLast;
      var r = document.createElement("div"); r.className = "row";
      var jin = document.createElement("input"); jin.type = "text"; jin.maxLength = 40; jin.placeholder = vs ? T.jabPh : T.lastPh;
      jin.setAttribute("enterkeyhint", "send");
      var go = function () { if (vs) castVote(jin.value); else humanLast(jin.value, false); };
      jin.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
      r.appendChild(jin); a.appendChild(r);
      btn(vs ? fmt(T.voteFor, { name: shown(seat) }) : T.say, go, true);
      if (!vs) btn(T.skipLast, function () { humanLast("", true); });
      return;
    }
    if (kind === "paused") { $("hint").textContent = T.paused; btn(T.cont, function () { running = true; step(); }, true); exportBtn(); btn(T.menu, toMenu); return; }
    if (kind === "end") { btn(T.again, function () { begin(S.mode); }, true); exportBtn(); btn(T.menu, toMenu); }
    function exportBtn() { if (typeof PAD.exportFile === "function" && S.mode !== "demo") btn(T.exportJson, exportGame); }
  }
  /* the whole game as JSON, for a look at why things went as they did: the state, the log with every thought, and the
     trace of each AI turn (no key: the runtime never gives one to the app) */
  function exportGame() {
    var out = { app: "odd-word", exported: new Date().toISOString(), game: S };
    PAD.exportFile({ name: "odd-word-" + S.game + ".json", type: "application/json", data: JSON.stringify(out, null, 1) })
      .then(function (r) { if (r === "saved") $("hint").textContent = T.exported; }, function () { $("hint").textContent = T.exportFail; });
  }
  function highlight(i) {
    for (var k = 0; k < count(); k++) { var d = $("seat" + k); if (d) d.classList.toggle("talk", k === i); }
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
  function aiSeats() { var n = sizes(setup).n; return setMode === "play" ? n - 1 : n; }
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
    for (var k = 0; k < N_SEATS; k++) if (!setup.ai[k]) setup.ai[k] = { card: "", line: "" };
    /* a line that is gone (deleted, turned off) goes back to the default */
    setup.ai.forEach(function (a) { if (a.line && !lineById(a.line)) a.line = ""; });
    var def = lines.filter(function (l) { return l.def; })[0] || lines[0];
    var cardOpts = [["", T.randomCard]].concat(OW_CARDS.map(function (c, i) { return [String(i), c.label[LANG]]; }));
    var lineOpts = [["", fmt(T.defLine, { name: def ? def.name : "" })]].concat(lines.map(function (l) { return [l.id, l.name + " · " + l.model]; }));
    var box = $("setRows"); box.textContent = "";
    var size = sizes(setup), top = document.createElement("div"); top.className = "setrow";
    top.appendChild(select([["1", T.oneOdd], ["2", T.twoOdd]], String(size.k), function (v) { setup.k = +v; keepSetup(); }));
    box.appendChild(top);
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
    for (var k = 0; k < N_SEATS; k++) setup.ai[k].line = lines.length ? lines[k % lines.length].id : "";
    keepSetup(); showSetup(); PAD.sfx("tap");
  }
  function randomCards() { setup.ai.forEach(function (a) { a.card = ""; }); keepSetup(); showSetup(); PAD.sfx("tap"); }
  function begin(mode) {
    if (mode !== "demo" && aiState !== "ready") { PAD.sfx("err"); return; }
    S = newGame(mode, mode === "demo" ? OW_DEMO_STATE[LANG] : null, setup); pick = -1; lastDone = null;
    if (mode === "demo") S.game = "demo";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    running = true; screen("table"); drawLog(); PAD.sfx("ok"); step();
  }
  function resume() {
    if (!saved) return;
    S = saved; saved = null; pick = -1; lastDone = null;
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
    if (g && g.v === 1 && g.phase !== "over" && g.lang === LANG && Array.isArray(g.seats) && g.seats.length === N_SEATS) saved = upgrade(g);
    refresh();
  }, function () { refresh(); });
  screen("menu");
})();
