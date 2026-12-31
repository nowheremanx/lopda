/* Odd Word (谁是卧底): the game. MIT.
 *
 * Six seats. In "play" you hold one, five are AI; in "watch" all six are AI and the words and the odd seat are shown;
 * "demo" is a recorded watch game played back for free (src/demo.js). The engine decides everything: whose turn it is,
 * what is a legal clue (one line of 5 to 25 characters or 3 to 15 English words, never the word itself), who is out, who wins. A model only
 * proposes a clue or a vote through LoAgents.ask; a clue that breaks a rule is sent back once, then a rule bot speaks.
 * A seat never learns another's word, and nobody (the AI included) is told whether they hold the odd word.
 *
 * The state is saved after every step (PAD.save "game"), so a call stopped by HOME or a locked phone is asked again
 * from where it stopped. Each round is clues, a discussion, then a vote. How hard the AI thinks is the game's level
 * (S.level): 0 answers at once, 1 also writes one private read of the round after the clues, 2 writes that read with the
 * model's own deep thinking. What may be known, by a seat or by the screen, is src/referee.js's word. What a game costs and
 * how long it waits: tools/odd-word-ai.mjs, decisions.md section 138.
 */
(function () {
  "use strict";
  var LANG = PAD.lang === "en" ? "en" : "zh", T = OW_TEXT[LANG], MAX_JAB = 20, MAX_LAST = 24, MAX_WHY = 60;
  /* a clue: 5 to 25 characters, or 3 to 15 words in English; a view in the discussion a little longer */
  var CLUE = LANG === "en" ? { min: 3, max: 15, chars: 100 } : { min: 5, max: 25, chars: 25 };
  var MAX_CLUE = CLUE.chars, MAX_TALK = LANG === "en" ? 90 : 30, MAX_NOTE = LANG === "en" ? 400 : 200, MAX_POST = LANG === "en" ? 160 : 60;
  /* a model counts characters badly: a line somewhat over the length it was asked for is said all the same, and yours too. In two
     played games (2026-12-25) two thirds of the discussion's answers were sent back, most for a few characters too many: a second
     call each, and twice the rule bot spoke for a seat. */
  function roomy(max) { return Math.round(max * 1.6); }
  var N_SEATS = 6, MAX_ROUNDS = 8;
  var VERSION = "0.20.1"; /* the manifest's, for the export: which prompts a sent-in game was played on */
  var S = null, running = false, live = null, aiState = "none", saved = null;
  var lines = [], setup = null, setMode = "watch", bench = OW_BENCH.empty(), pick = -1;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  var rnd = function (n) { return Math.floor(Math.random() * n); };
  function seq(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clip(t, n) { return String(t || "").replace(/[\r\n]+/g, " ").trim().slice(0, n); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- the game state ---------- */
  /* setup.ai: one {card} per AI seat in seat order ("" = a random card). setup.lv {civ, odd}: the two levels' lines, set on
     the menu ("" = the runtime's own line): the odd word is the harder hand, so the odd ones get the smarter model */
  /* six players, set.k odd ones (1 or 2), the odd ones sharing the odd word */
  function sizes(set) { return { n: N_SEATS, k: set && set.k === 2 ? 2 : 1 }; }
  /* the name you typed, made safe: one line, no quotes or brackets, no emoji; three characters, or ten when it is all
     Latin letters and digits. Empty means a random name. */
  function myName(v) {
    var t = String(v || "").replace(/[\u0000-\u001f\u007f"'`<>\\{}\[\]「」“”]+/g, "").replace(/\s+/g, " ").trim();
    for (var k = 0; k < t.length; k++) { var c = t.charCodeAt(k); if (c >= 0xd800 && c <= 0xdfff) return ""; }
    return t.slice(0, /^[A-Za-z0-9 .-]*$/.test(t) ? 10 : 3).trim();
  }
  function clash(name, word) { var a = name.toLowerCase(), b = word.toLowerCase(); return a.indexOf(b) >= 0 || b.indexOf(a) >= 0; }
  function newGame(mode, fixed, set) {
    if (fixed) return upgrade(JSON.parse(JSON.stringify(fixed)));
    var size = sizes(set), N = size.n;
    /* your own name, when you gave one: never one that holds a word or sits inside one (it would give the word away) */
    var me = mode === "play" ? myName(set && set.me) : "";
    var pairs = OW_WORDS[LANG].filter(function (q) { return !me || !clash(me, q[0]) && !clash(me, q[1]); });
    if (!pairs.length) pairs = OW_WORDS[LANG];
    var p = pairs[rnd(pairs.length)], flip = rnd(2);
    /* no name that holds either word: a clue naming that seat would be refused, and the name would give a word away */
    var names = shuffle(OW_NAMES[LANG].filter(function (n) {
      return n.toLowerCase().indexOf(p[0].toLowerCase()) < 0 && n.toLowerCase().indexOf(p[1].toLowerCase()) < 0 && n !== me;
    })), cards = shuffle(OW_CARDS.map(function (c, i) { return i; }));
    var human = mode === "play" ? rnd(N) : -1, seats = [], ai = (set && set.ai) || [], k = 0;
    /* chosen cards stay; random seats draw from the cards nobody chose */
    var chosen = ai.map(function (a) { return a && typeof a.card === "number" ? a.card : -1; });
    cards = cards.filter(function (c) { return chosen.indexOf(c) < 0; });
    var def = lines.filter(function (l) { return l.def; })[0] || lines[0] || null, lv = (set && set.lv) || {};
    var odd = shuffle(seq(N)).slice(0, size.k).sort(), refLine = lineById(lv.odd) || def;
    for (var i = 0; i < N; i++) {
      var seat = { name: i === human && me ? me : names[i], card: 0, av: rnd(1e9), human: i === human, alive: true, tok: 0 };
      if (i !== human) {
        var a = ai[k++] || {}, line = lineById(odd.indexOf(i) >= 0 ? lv.odd : lv.civ) || def;
        seat.card = typeof a.card === "number" && OW_CARDS[a.card] ? a.card : cards.length ? cards.shift() : rnd(OW_CARDS.length);
        if (line) { seat.line = line.id; seat.lineName = line.name; seat.model = line.model; }
      }
      seats.push(seat);
    }
    return { v: 1, lang: LANG, game: "w" + Date.now().toString(36), mode: mode, pair: [p[flip], p[1 - flip]], odd: odd,
      seats: seats, round: 1, phase: "desc", start: rnd(N), turn: 0, log: [], votes: {}, winner: null, level: levelOf(set),
      refLine: refLine ? refLine.id : "" };
  }
  /* the AI's level: what the setup says; a setup kept by 0.15 said only whether the AI thinks deeply */
  function levelOf(set) {
    if (set && (set.level === 0 || set.level === 1 || set.level === 2)) return set.level;
    return set && set.deep === false ? 0 : 1;
  }
  /* a game saved by 0.2.0 or the recorded one: one odd seat in spy; one saved by 0.15 has no level, a conversation per
     seat, and may have stopped while everyone was thinking the round over */
  function upgrade(g) {
    if (!g) return g;
    if (!Array.isArray(g.odd) && typeof g.spy === "number") { g.odd = [g.spy]; delete g.spy; }
    if (g.level == null) { g.level = g.mode === "demo" ? 0 : levelOf(g); delete g.deep; delete g.conv; }
    if (g.phase === "reflect") { g.phase = "talk"; g.turn = 0; }
    return g;
  }
  function count() { return S.seats.length; }
  function isOdd(i) { return S.odd.indexOf(i) >= 0; }
  /* the odd side wins as soon as its players still in are as many as the others (the owner's rule, 2026-12-21): one odd
     one in the last two, two odd ones at two against two. Played out with a table that spots an odd one two times better
     than chance, one odd one wins about one game in fifteen and two odd ones about one in five (decisions.md section 118);
     ties and the round cap help the odd side a little. */
  function oddWins() {
    var o = oddAlive(), c = alive().length - o;
    return o > 0 && o >= c;
  }
  function oddAlive() { return S.odd.filter(function (i) { return S.seats[i].alive; }).length; }
  function lineById(id) { for (var i = 0; i < lines.length; i++) if (lines[i].id === id) return lines[i]; return null; }
  function wordOf(i) { return isOdd(i) ? S.pair[1] : S.pair[0]; }
  /* what a seat may not say: its word, and in Chinese every two characters in a row from it too (化妆师: 化妆, 妆师), so
     「化妆」 is sent back like 「化妆师」; in English each word of four letters or more (alarm clock: alarm, clock) */
  function banOf(i) { return piecesOf(wordOf(i), []); }
  function piecesOf(w, out) {
    var k;
    if (out.indexOf(w) < 0) out.push(w);
    if (LANG === "en") w.split(/[\s-]+/).forEach(function (x) { if (x.length >= 4 && out.indexOf(x) < 0) out.push(x); });
    else for (k = 0; k + 2 <= w.length; k++) if (out.indexOf(w.substr(k, 2)) < 0) out.push(w.substr(k, 2));
    return out;
  }
  /* your last words: by then the screen has shown you both words, so neither may be said (a played game showed 「赶紧投豆浆那位吧」) */
  function banBoth() { return piecesOf(S.pair[1], piecesOf(S.pair[0], [])); }
  function alive() { var a = []; S.seats.forEach(function (s, i) { if (s.alive) a.push(i); }); return a; }
  function order() {
    var a = [], i, k;
    var N = count();
    for (k = 0; k < N; k++) { i = (S.start + S.round - 1 + k) % N; if (S.seats[i].alive) a.push(i); }
    return a;
  }
  function human() { for (var i = 0; i < count(); i++) if (S.seats[i].human) return i; return -1; }
  /* a seat's name as the screen shows it: yours too (your seat has a crown in its corner), so the name the AI calls you by is one you know */
  function shown(i) { return S.seats[i].name; }
  function say(kind, seat, text, extra) {
    var e = { r: S.round, k: kind, s: seat, t: text };
    if (extra) for (var k in extra) e[k] = extra[k];
    S.log.push(e); return e; /* drawn by went(), once for everything a step adds */
  }
  function spend(i, r) { var u = r && r.usage; if (u) S.seats[i].tok = (S.seats[i].tok || 0) + (u["in"] || 0) + (u.out || 0); }
  /* a recording and a replay keep nothing: they must not take the place of your own half game */
  function free() { return !!S && (S.mode === "demo" || S.mode === "replay"); }
  function store() { if (free()) return; try { PAD.save("game", S); } catch (e) {} }

  /* ---------- the prompts ----------
     Every question is built afresh in this order: the rules and who sits where, the public record, what only this seat
     knows (its card, its word, the referee's facts, its own notes), the question. The first two are the same bytes for all
     six seats and only ever grow, so a provider's prefix cache serves one seat's question from another's, and a question
     stays short in a long game. Until 0.15 each seat had a conversation of its own that was sent again with every
     question: 1,100 tokens a call in round 1, 5,000 in round 4 (the owner's exported games). It still sees every clue,
     view and vote of the game and what it thought itself. */
  function rules() {
    var N = count(), K = S.odd.length, chars = LANG === "en" ? "3 to 15 words" : "5 to 25 characters";
    var one = K === 1;
    return "You play Who Is the Undercover: " + N + " players, seats 1 to " + N + ", each with a secret word. " + (N - K) +
      " hold the same COMMON word; " + (one ? "one, the undercover, holds" : "two, the undercovers, both hold") +
      " a different, closely related one. Nobody is told their side, you neither.\n" +
      "ROUND: each player in turn gives one clue about their own word (" + chars + "); each says one short view; all vote at once. " +
      "Most votes is out and the table is told their side, never the word. Tied players add a line and all vote again between them; a second tie puts nobody out.\n" +
      "WIN: the others win when every undercover is out; the undercover side wins as soon as " + (one
        ? "the undercover is as many as the others (one against one)" : "the undercovers still in are as many as the others (two against two)") +
      ", or if an undercover is still in after round " + MAX_ROUNDS + ".\n\n" +
      "HOW TO PLAY\n" +
      "- Work out your side first. Of each clue ask one thing only: is it TRUE of your word? Vivid, strange, short or plain wording " +
      "proves nothing (for a lighthouse, both \"a candle for ships\" and \"a tall white tower\" are true). At most " + (one ? "ONE other player holds" : "TWO other players hold") +
      " another word: when more clues than that are not true of yours, the different word is YOURS.\n" +
      "- \"Too vague\", \"reciting\" or \"acting\" is no reason against anybody. A broad clue that is true of your word, an example or an " +
      "explanation that fits it speaks FOR its player; only what is not true of your word speaks against.\n" +
      "- What fits your word and none of its neighbours (for a lighthouse: it guides ships at night) most likely comes from a player with your " +
      "word. What fits the neighbours just as well (it is tall) tells nothing: whoever has said only such things so far is the one to ask.\n" +
      "- Common word: hunt the undercover" + (one ? "" : "s") + ", name the clue that does not fit, push the vote. Probably undercover: hide, say what " +
      "fits the others' word too, turn the vote onto someone else, and never insist on a clue that fits only your own word.\n" +
      "- A clue is true of your word but never the one thing only your word has (for a cello: held between the knees): that gives you " +
      "away, or hands the undercover your word. Early on, say something the neighbouring word shares. No judging players in a clue.\n" +
      "- In the discussion answer what was said, call people by name (never \"seat 3\" or a bare number), and do not say what kind of thing your word is. Never repeat a " +
      "clue or a reason, yours or anyone's.\n" +
      /* the count, said as a rule of its own: with the count only in the setup line, models playing a one-undercover game
         still accused two players of teaming up (owner, 2026-12-22) */
      (one ? "- There is exactly ONE undercover and nobody has a partner: never say two players are working together. Agreeing is normal, " + (N - 1) +
        " of you share a word.\n"
        : "- There are exactly TWO undercovers with the same word. If you think you are one, the player whose clues fit your word is " +
        "likely your partner: cover for them quietly and never vote for them.\n") +
      "- Never say your word or any part of it (" + (LANG === "en" ? "any of its words" : "any two of its characters in a row") +
      "), a sound-alike, its spelling or a translation. No insults.\n" +
      "- Write \"think\" first: a private thought (at most " + MAX_WHY + " characters), what you believe now and why.\n" +
      "Write everything in " + (LANG === "en" ? "English" : "simplified Chinese: the undercover is 卧底, a common player 平民") + ".";
  }
  /* who sits where: the same all game, so it stays in the part of the prompt that never changes */
  function table() {
    return "THE TABLE: " + S.seats.map(function (s, j) { return "seat " + (j + 1) + " " + LoAgents.quote(s.name, 12); }).join(", ") + ".";
  }
  function system() { return rules() + "\n\n" + table(); }
  /* the seat's card, its word, its own clues and the referee's facts for this turn. The card is left out where a clue is thought of
     or judged: told that it is only for the manner of speaking, 吃货 still said 「没饭吃的时候，它就是我的救星」 of a power bank and 怀旧
     「吵醒全家不道歉」 of an alarm clock, and both were voted out in round 1 (two played games, 2026-12-25). */
  function secret(i, kind) {
    var s = S.seats[i], c = OW_CARDS[s.card], plain = kind === "clue" || kind === "read", mine = S.log.filter(function (e) { return e.s === i && e.k === "desc"; });
    return "You are seat " + (i + 1) + ", named " + s.name + "." + (plain ? "" : " YOUR MANNER, for how you talk and never for how you judge or vote: " +
      c.description + " " + c.personality + " A line in it: " + c.mes_example) +
      "\nYOUR WORD: " + wordOf(i) + "." +
      (mine.length ? "\nYour own clues so far: " + mine.map(function (e) { return LoAgents.quote(e.t, 110) + (e.bot ? " (the game spoke for you)" : ""); }).join(" ") : "") +
      (kind === "end" ? "" : "\nTHE REFEREE'S FACTS (certain):\n- " + OWRef.facts(S, i, kind, order()).join("\n- "));
  }
  /* what this seat thought: every thought of this round, and of each round before its private read, or its last thought */
  function notes(i, kindOf) {
    var by = {}, out = [];
    S.log.forEach(function (e) { if (e.s === i && e.w && !e.bot) (by[e.r] = by[e.r] || []).push(e); });
    var now = noteOf(i);
    if (now) (by[S.round] = by[S.round] || []).push({ k: "note", w: now.w, near: now.near });
    Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) {
      var rd = by[r].filter(function (e) { return e.k === "note"; });
      (r === S.round ? by[r] : rd.length ? rd : by[r].slice(-1)).forEach(function (e) {
        out.push("Round " + r + ", " + ({ desc: "your clue", talk: "the discussion", def: "tied", vote: "your vote", note: "your read", last: "last words" }[e.k] || e.k) + ": " +
          LoAgents.quote(e.w, MAX_NOTE) + (e.near ? " You guessed the neighbouring word is " + LoAgents.quote(e.near, 12) + "." : ""));
      });
    });
    var od = kindOf === "end" ? "" : verdict(i);
    return out.length || od ? "(only you see these; change your mind when the facts change)\n" + out.concat(od ? [od] : []).join("\n") : "";
  }
  /* ---------- a seat's own marks, and what follows from them (src/mind.js) ----------
     Each clue is marked once, in the private read: how true it is of the marker's own word. The marks stay in the log with the
     read; the arithmetic over all of them, and over the sides told of those who are out, is done here, not by the model. */
  function noteOf(i) { var now = S.read && S.read[i]; return now && now.r === S.round && now.v && !now.put ? now.v : null; }
  function marksBy(i) {
    var out = {}, add = function (r, m) { if (m) Object.keys(m).forEach(function (s) { (out[s] = out[s] || {})[r] = m[s]; }); };
    S.log.forEach(function (e) { if (e.k === "note" && e.s === i) add(e.r, e.marks); });
    var v = noteOf(i); if (v) add(S.round, v.marks);
    return out;
  }
  /* the others' clues of this round, and of any round this seat has not marked (a read that was lost), by the game's rule bots left out */
  function unmarked(i) {
    var by = marksBy(i), last = {};
    S.log.forEach(function (e) { if (e.k === "desc" && e.s !== i && !e.bot && !(by[e.s] && by[e.s][e.r] != null)) last[e.s] = e; });
    return Object.keys(last).map(Number).map(function (s) { return last[s]; });
  }
  function oddsOf(i) {
    var by = marksBy(i), m = {}, told = {}, n = 0;
    Object.keys(by).forEach(function (s) { m[s] = Object.keys(by[s]).map(function (r) { n++; return by[s][r]; }); });
    S.log.forEach(function (e) { if (e.k === "out") told[e.s] = "civ"; else if (e.k === "odd") told[e.s] = "odd"; });
    return n ? OWMind.odds({ n: count(), k: S.odd.length, me: i, marks: m, told: told }) : null;
  }
  function pct(x) { return Math.max(1, Math.min(99, Math.round(100 * x))); }
  function nearNow(i) {
    var v = noteOf(i), w = v && v.near || "";
    if (!w) S.log.forEach(function (e) { if (e.s === i && e.near) w = e.near; });
    return w;
  }
  /* the seats still in, the likeliest undercover first */
  function ranked(i, o) { return others(i).sort(function (a, b) { return o.by[b] - o.by[a] || a - b; }); }
  /* the seats whose clues so far fit the marker's own word and hardly another: with it, most likely */
  function clear(o, rk) {
    var mean = 0; rk.forEach(function (j) { mean += o.by[j] / rk.length; });
    var a = rk.filter(function (j) { return o.by[j] < 0.6 * mean; }).slice(-3).map(function (j) { return S.seats[j].name; });
    return a.length ? " Most likely with you, by what they said: " + a.join(", ") + "." : "";
  }
  function verdict(i) {
    var o = oddsOf(i); if (!o) return "";
    var d = OWMind.side(o.me), near = nearNow(i), nq = near ? " (most likely " + LoAgents.quote(near, 12) + ")" : "", rk = ranked(i, o);
    var list = rk.slice(0, 3).map(function (j) { return "seat " + (j + 1) + " " + S.seats[j].name + " " + pct(o.by[j]); }).join(", ");
    return "WHAT FOLLOWS FROM YOUR OWN MARKS (worked out for you, in chances of 100): that YOU hold the undercover word: " + pct(o.me) + ". " +
      (d === "odd" ? "So you are the UNDERCOVER and the others' word is another one" + nq + ". From now on talk as if you held that word, never " +
          "say your own clue was the exact one, and get somebody else voted out." +
          (S.odd.length > 1 && o.by[rk[0]] > 0.4 ? " Likely your partner: seat " + (rk[0] + 1) + " " + S.seats[rk[0]].name + "." : "")
        : (o.by[rk[0]] - o.by[rk[rk.length - 1]] < 0.08 ? "Nobody among the others stands out yet, so ask and do not accuse: " : "Most likely an undercover among the others: ") +
          list + "." + clear(o, rk) + (d === "civ" ? " You hold the common word: go after the first of these."
          : " Your side is not clear yet: say only what is true of both words" + nq + "."));
  }
  /* the messages for seat i's turn */
  function turn(i, kind, question, answer) {
    return LoAgents.prompt({ rules: system(), log: OWRef.record(S), secret: secret(i, kind), memo: notes(i, kind), question: question, answer: answer });
  }
  /* an answer's line and thought: the AI's {say, why}, or a rule bot's plain line */
  /* why a rule bot played the turn, and how many times the runtime sent the call first */
  function botOf(r) { var b = { bot: 1, why: r.why || "" }; if (r.sent > 1) b.sent = r.sent; return b; }
  function spoken(r) { var v = r.value; return typeof v === "string" ? { t: v, w: "" } : { t: v.say, w: v.why || "", sus: v.sus || null, near: v.near || "" }; }
  /* what a log entry keeps of an AI turn: its thought and its suspicion scores, for the review */
  function mind(x) {
    var m = null;
    if (x.w) (m = m || {}).w = x.w;
    if (x.sus) (m = m || {}).sus = x.sus;
    if (x.near) (m = m || {}).near = x.near;
    if (x.side) (m = m || {}).side = x.side;
    if (x.marks) (m = m || {}).marks = x.marks;
    return m;
  }
  /* the word an agent guesses sits next to its own: private, kept for the review */
  function nearOf(j) { return String((j && j.near) || "").replace(/[\r\n]+/g, " ").trim().slice(0, 12); }
  /* the agent's suspicion of each other player still in, 0-100; what is not a seat in play or not a number is dropped */
  function suspicion(j, i) {
    var o = j && j.sus, out = {}, n = 0;
    if (!o || typeof o !== "object") return null;
    others(i).forEach(function (k) {
      var v = o[k + 1] != null ? o[k + 1] : o[String(k + 1)];
      if (typeof v === "string") v = parseFloat(v);
      if (typeof v === "number" && isFinite(v)) { out[k] = Math.max(0, Math.min(100, Math.round(v))); n++; }
    });
    return n ? out : null;
  }
  function susAnswer(i) { return '"sus": {' + others(i).map(function (k) { return '"' + (k + 1) + '": 0-100'; }).join(", ") + "}"; }
  function thought(j) { return clip(j && j.think, MAX_WHY); }
  function others(i) { return alive().filter(function (j) { return j !== i; }); }
  function clean(s) { return String(s || "").trim().replace(/^["'「“]+|["'」”]+$/g, "").trim(); }
  function chatFor() { return S.mode === "demo" ? OW_DEMO_CHAT : undefined; }
  /* a clue's length: characters in Chinese, words in English */
  function clueLen(t) {
    if (LANG === "en") { var w = t.split(/\s+/).filter(Boolean).length; return w < CLUE.min ? "short" : w > CLUE.max || t.length > CLUE.chars ? "long" : null; }
    var c = t.replace(/[\s,.!?;:，。！？；：、"'「」“”…—-]/g, "").length;
    return c < CLUE.min ? "short" : t.length > CLUE.chars ? "long" : null;
  }
  /* another player's name in a clue: the clue part is for describing your word, judging people waits for the discussion
     (a played game had the undercover's clue 「豆豆你老是摇一摇，这话我听着可疑」). Chinese names are found anywhere in the line,
     English ones as whole words */
  function namesIn(t, i) {
    var low = String(t).toLowerCase();
    return S.seats.filter(function (s, j) {
      if (j === i || !s.name) return false;
      var n = s.name.toLowerCase();
      if (LANG === "en") return new RegExp("(^|[^a-z])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z])").test(low);
      return low.indexOf(n) >= 0;
    }).map(function (s) { return s.name; });
  }
  /* ---------- the referee: your lines only ----------
     A program can catch your word and its pieces; a sound-alike, a word taken apart, a translation or judging people in the
     clue part needs a reader. The AI players' lines are checked by the program alone (one more call for each of theirs
     would double the game). The referee is one quick call with no conversation: its system prompt is the same in every
     game (the part a provider caches), the line and your word come after. It answers with a rule's name only, and the
     screen shows that rule's own words: a referee writing its own reason could say something of the other word. Anything
     but a clear ruling (an error, a timeout, an answer it cannot read) lets the line through. */
  var REF_RULES = ["word", "sound", "split", "translate", "judge"], judging = false;
  function refSystem() {
    return "You are the referee of a word game called Who Is the Undercover. Players get a secret word and describe it " +
      "without saying it. You read ONE line from ONE player and say whether it breaks one of these rules:\n" +
      "- word: it says the player's word, part of it, or an obvious form of it.\n" +
      "- sound: it uses a sound-alike of the word, a homophone, or its pinyin.\n" +
      "- split: it says how the word is written: its characters, their parts or strokes, its letters, its initials, or " +
      "how many characters or letters it has.\n" +
      "- translate: it gives the word in another language.\n" +
      "- judge: in the clue part only, it talks about another player or another clue instead of describing the word. In the " +
      "discussion, a jab or last words, talking about other players is allowed.\n" +
      "Judge only these rules. A clue that is weak, vague, too revealing or plain wrong is still ok: that is the player's " +
      "own risk, not a rule. When you are not sure, it is ok.\n" +
      "ANSWER WITH ONE JSON OBJECT, NOTHING ELSE: {\"rule\": \"ok\" | \"word\" | \"sound\" | \"split\" | \"translate\" | \"judge\"}";
  }
  function referee(kind, t) {
    var h = human(), part = { d: "the clue part", t: "the discussion", v: "a jab with a vote", l: "last words" }[kind];
    var words = kind === "l" ? "THE TWO WORDS (the player has seen both now; neither may be said): " + S.pair[0] + ", " + S.pair[1]
      : "THE PLAYER'S WORD: " + wordOf(h);
    var user = "GAME LANGUAGE: " + (LANG === "en" ? "English" : "Chinese") + "\nPART: " + part + "\n" + words +
      "\nPLAYERS AT THE TABLE: " + S.seats.map(function (s) { return LoAgents.quote(s.name, 12); }).join(", ") +
      "\nTHE LINE: " + LoAgents.quote(t, 200);
    var o = { chat: chatFor(), game: S.game, line: S.refLine || undefined, who: "ref." + kind + S.round, max: 60, quick: true,
      timeout: 20000, retries: 0, messages: [{ role: "system", content: refSystem() }, { role: "user", content: user }],
      validate: function (j) {
        var r = j && String(j.rule || "").toLowerCase();
        return r === "ok" || REF_RULES.indexOf(r) >= 0 ? { value: r } : { error: "rule must be one of ok, " + REF_RULES.join(", ") + "." };
      },
      fallback: function () { return "ok"; } };
    var t0 = Date.now();
    return LoAgents.ask(o).then(function (r) { trace(o, r, Date.now() - t0, 1); return r.value; }, function () { return "ok"; });
  }
  /* a line of yours that the program let through goes to the referee first (a game you play, not a recording) */
  function judged(kind, t, go) {
    /* one line a turn: a second press while the first was being read, or just after, said it twice, and the table then voted
       twice over (a played game, 2026-12-25) */
    if (judging || !askingYou) return;
    if (!t || S.mode !== "play" || !PAD.ai) { go(); return; }
    judging = true; $("hint").textContent = T.refWait;
    var game = S.game;
    referee(kind, t).then(function (rule) {
      judging = false;
      if (!running || !askingYou || !S || S.game !== game) return;
      if (rule === "judge" && kind !== "d") rule = "ok"; /* talking about people is what the discussion is for */
      if (rule && rule !== "ok" && T.ref[rule]) { $("hint").textContent = T.ref[rule]; PAD.sfx("err"); return; }
      go();
    });
  }
  /* a clue said before, by anyone, is sent back: the same words again tell the table nothing */
  function said(t) {
    var key = function (x) { return String(x).replace(/[\s,.!?;:，。！？；：、"'「」“”]/g, "").toLowerCase(); }, k = key(t);
    return S.log.some(function (e) { return e.k === "desc" && key(e.t) === k; });
  }

  /* Every agent turn goes through here. The trace keeps what happened (line, answer, time, tokens) for the exported game.
     A line that stops answering is a drop: the game stops and says so, and the player picks (reconnect, or let the seat sit
     this turn out); a rule bot never plays behind their back (the owner, 2026-12-24: "玩家断线了，必须要声明断线了，而不是自动采取机器规则").
     A model that answers but breaks the rules twice is not a drop: the rule bot's line is played and marked. */
  var TRACE_MAX = 200;
  function key(i, k) { return "s" + (i + 1) + "." + k + S.round + (S.pk ? "r" : ""); }
  function skipped(i, k) { return S.skip && S.skip[key(i, k)] || ""; }
  function agentAsk(i, o, quiet) {
    var g = S, t0 = Date.now(), sent = 1, own = o.onRetry, id = key(i, /\.([a-z]+)/.exec(o.who)[1]);
    o.chat = chatFor(); o.game = S.game; o.line = S.seats[i].line;
    o.onRetry = function (t) { sent = t.n; if (own) own(t); };
    var p = LoAgents.ask(o);
    var q = p.then(function (r) {
      if (S !== g) return r; /* the table was left meanwhile */
      trace(o, r, Date.now() - t0, sent); spend(i, r);
      if (r.via !== "ai" && r.why !== "invalid" && S.mode !== "demo" && !quiet) {
        var e = new Error("drop"); e.code = "drop"; e.seat = i; e.key = id; e.why = r.why; throw e;
      }
      return r;
    });
    q.stop = p.stop;
    return q;
  }
  function trace(o, r, ms, sent) {
    if (!S.trace) S.trace = [];
    if (S.trace.length >= TRACE_MAX) return;
    var u = r.usage || {}, e = { who: o.who, line: o.line || "", via: r.via, tries: r.tries, ms: ms,
      "in": u["in"] || 0, out: u.out || 0, cached: u.cached || 0, text: String(r.text || "").slice(0, 400) };
    if (r.why) e.why = r.why;
    if (sent > 1) e.sent = sent;
    S.trace.push(e);
  }
  function streaming(i) { return function (piece, all) { var m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(all); if (m) liveLine(i, m[1]); }; }
  /* a clue: three thought of in one answer, each marked by the model, and the best one is said (OWMind.pickClue). Until 0.16 it
     was the first that came to mind: 「雨后天边出现的一道彩色光带」 opened a game about a rainbow. A clue the rules forbid falls out here
     instead of costing a second call. */
  function clueBad(t, i) {
    var len = clueLen(t);
    return LoAgents.checkLine(t, { max: MAX_CLUE, banned: banOf(i) }) ||
      (len === "short" ? "the clue is too short: " + (LANG === "en" ? "at least 3 words" : "at least 5 characters") : null) ||
      (len === "long" ? "the clue is too long: " + (LANG === "en" ? "at most 15 words" : "at most 25 characters") : null) ||
      (said(t) ? "that clue was already said; give a new one" : null) ||
      (namesIn(t, i).length ? "the clue part is only for describing your word: no names and no judging other players " +
        "here, keep that for the discussion" : null);
  }
  /* how many pieces of the clues already given a new one uses again: two characters in a row, or a word of four letters and more.
     In a played game (值班, 2026-12-25) ten clues of fifteen were 「守着…不能走开」 in other words, and the table had nothing to tell apart. */
  function pieces(t) {
    var out = {}, k, c = String(t).toLowerCase();
    if (LANG === "en") { (c.match(/[a-z']{4,}/g) || []).forEach(function (w) { out[w] = 1; }); return out; }
    c = c.replace(/[^\u4e00-\u9fff]+/g, " ");
    for (k = 0; k < c.length - 1; k++) if (c[k] !== " " && c[k + 1] !== " ") out[c[k] + c[k + 1]] = 1;
    return out;
  }
  function echo(t) {
    var old = {}, n = 0;
    S.log.forEach(function (e) { if (e.k === "desc") Object.keys(pieces(e.t)).forEach(function (w) { old[w] = 1; }); });
    Object.keys(pieces(t)).forEach(function (w) { if (old[w]) n++; });
    return n;
  }
  /* the sides a seat looks at its word from, three a turn and not the same three as the seat before */
  var SIDES = ["when or where you meet it", "who has to do with it", "how it looks, sounds or feels", "what you do with it or it does to you",
    "what people say or grumble about it", "what comes before it, after it or along with it"];
  function sides() { var a = S.turn + S.round; return [0, 1, 3].map(function (d) { return SIDES[(a + d) % SIDES.length]; }).join("; "); }
  function askClue(i) {
    var heard = S.log.some(function (e) { return e.k === "desc" && e.s !== i; });
    return agentAsk(i, {
      who: "s" + (i + 1) + ".d" + S.round, max: 450,
      messages: turn(i, "clue", "Your clue for round " + S.round + ": one sentence, " + (LANG === "en" ? "3 to 15 words" : "5 to 25 characters") +
        ", a new idea, not one already given in other words. Work it out in this order.\n" +
        (heard ? "\"table\": the ONE word all the others' clues so far describe best together, as a stranger would guess it. If that is not " +
          "your word, you are most likely the undercover and it is theirs.\n" : "") +
        "\"near\": the other word in play: " + (heard ? "\"table\" when that is not your word, else " : "") + "your best guess of the word next to yours.\n" +
        "\"try\": THREE different clues, one from each of these sides (" + sides() + "), each with three marks from 0 to 10: how true it is of your word, how true it is of \"near\", and " +
        "how surely a stranger would name your word from this clue alone. Aim for true of both and not naming it: at a lighthouse, " +
        "\"" + (LANG === "en" ? "it flashes to guide ships" : "一闪一闪给船指路") + "\" names it (10), \"" + (LANG === "en" ? "people travel there for photos" : "很多人专门跑去拍照") +
        "\" does not (3). Plain words: a stranger who knows the word must see at once why it is true, so no joke, no riddle and no picture. " +
        "The game says the best of the three.",
        '{"think": "...", ' + (heard ? '"table": "...", ' : "") + '"near": "...", "try": [["<clue>", 0-10, 0-10, 0-10], ["<clue>", ...], ["<clue>", ...]]}'),
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var bad = "", ok = OWMind.tries(j).filter(function (c) {
          c.say = clean(c.say); var b = clueBad(c.say, i); if (b && !bad) bad = b; c.echo = b ? 0 : echo(c.say); return !b;
        });
        var c = OWMind.pickClue(ok);
        return c ? { value: { say: c.say, why: thought(j), near: nearOf(j) } } : { error: (bad || "write three clues in try") + "." };
      },
      fallback: function () { return T.botClues[rnd(T.botClues.length)]; }
    });
  }
  /* the scores are given once a round: in the private read, or with the vote on the level that has none. Until 0.15 every
     answer carried five of them, a third of what a quick turn wrote. */
  function askVote(i) {
    var can = S.pk ? S.pk.filter(function (j) { return j !== i; }) : others(i), sus = !S.level && !S.pk;
    return agentAsk(i, {
      who: "s" + (i + 1) + ".v" + S.round, max: 250,
      messages: turn(i, "vote", (S.pk ? "A runoff: seats " + S.pk.map(function (j) { return j + 1; }).join(" and ") + " tied. " : "") +
        "Vote for the seat you think holds the undercover word (or, if that is you, the one you want out)." +
        (sus || !oddsOf(i) ? "" : " Go by what follows from your marks; only something said since that does not fit is a reason to change it, and being accused " +
          "by them is not.") + " You may vote for seats " +
        can.map(function (j) { return j + 1; }).join(", ") + ". Add one short jab at that player, at most " + MAX_JAB + " characters: what in their clue does not fit, in plain words." +
        (sus ? " In \"sus\" score how much you suspect each player." : ""),
        '{"think": "...", ' + (sus ? susAnswer(i) + ", " : "") + '"vote": <seat number>, "jab": "..."}'),
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var v = j && +j.vote - 1;
        if (can.indexOf(v) < 0) return { error: "vote must be one of seats " + can.map(function (k) { return k + 1; }).join(", ") + "." };
        var t = clean(j.jab), bad = t ? LoAgents.checkLine(t, { max: roomy(MAX_JAB), banned: banOf(i) }) : null;
        return bad ? { error: bad + "." } : { value: { vote: v, jab: t, why: thought(j), sus: suspicion(j, i) } };
      },
      fallback: function () { return { vote: botVote(i, can), jab: "" }; }
    });
  }
  /* the discussion: one view on the round's clues; on a tie, the tied player's one line for themselves */
  function askTalk(i) {
    var def = S.phase === "pktalk";
    return agentAsk(i, {
      who: "s" + (i + 1) + (def ? ".p" : ".t") + S.round, max: 300, onText: streaming(i),
      messages: turn(i, def ? "def" : "talk", def
        ? "You are tied with " + S.pk.filter(function (j) { return j !== i; }).map(function (j) { return S.seats[j].name; }).join(" and ") +
          ". Say one line to the table for yourself, at most " + MAX_TALK + " characters."
        : "The discussion: one line to the table, at most " + MAX_TALK + " characters. Call people by name. " + move(i) +
          " Talk like a person at a table, in plain words anybody can follow: which clue you mean, and what it fits or does not fit. No figure " +
          "of speech, no \"X is too vague\", no line like one already said. For your word say \"" + (LANG === "en" ? "our word" : "咱们的词") + "\", never the word.",
        '{"think": "...", "say": "..."}'),
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: roomy(MAX_TALK), banned: banOf(i) });
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j) } };
      },
      fallback: function () { return def ? T.botDef : T.botTalk[rnd(T.botTalk.length)]; }
    });
  }
  /* what a seat might do with its line, by what it believes and whose turn it is, so six lines are not six times 「某某的线索太偏，我投某某」 */
  function move(i) {
    var o = oddsOf(i); if (!o) return "Say what you make of one clue, or ask its player about it.";
    var d = OWMind.side(o.me), top = ranked(i, o)[0], name = S.seats[top].name, turnOf = (i + S.round + S.turn) % 3, hit = {}, inn = others(i);
    S.log.forEach(function (e) {
      if (e.r === S.round && e.k === "talk") inn.forEach(function (j) { if (j !== e.s && e.t.indexOf(S.seats[j].name) >= 0) hit[j] = (hit[j] || 0) + 1; });
    });
    var first = "If somebody put something to you, answer that first. ";
    if (d === "odd") {
      var prey = inn.slice().sort(function (a, b) { return (hit[b] || 0) - (hit[a] || 0); })[0];
      return first + ["Explain your own clue so that it fits the others' word too.",
        hit[prey] ? "Join the doubt about " + S.seats[prey].name + " with a reason of your own." : "Raise a doubt about the player whose clue says least.",
        "Agree with a clue that everybody likes, then turn to another player with a question."][turnOf];
    }
    var safe = inn.filter(function (j) { return hit[j] && o.by[j] < 0.12; })[0];
    if (d === "civ" && safe != null && turnOf === 1) return first + S.seats[safe].name + " is being pressed though their clue is true of your word: stand up for them, and turn to " + name + ".";
    if (d === "civ" && o.by[top] >= 0.3) return first + ["Ask " + name + " one question about their clue that is easy to answer with the common word and hard without it.",
      "Set " + name + "'s clue beside another player's and say where the two part.",
      "Say what in " + name + "'s clue does not sit right with you" + (hit[top] > 1 ? ", something the others have not said yet." : ".")][turnOf];
    return first + ["Pick the clue that would suit almost anything and ask its player for more.", "Say which two clues sound least alike.",
      "Ask " + name + " what they meant by their clue."][turnOf];
  }
  /* the private read of a round, levels 1 and 2: nobody hears it; on level 2 the model thinks for as long as it likes. A
     read that fails is left out (the seat's talk, right after it, says that the line dropped). */
  function askReflect(i) {
    var todo = unmarked(i), seats = todo.map(function (e) { return e.s; }), u = S.odd.length;
    var o = {
      who: "s" + (i + 1) + ".m" + S.round, max: S.level > 1 ? 1800 : 600,
      messages: turn(i, "read", "Before the discussion, judge the clues. Nobody hears this. Your word is " + LoAgents.quote(wordOf(i), 20) + ".\n" +
        "\"marks\": for each of these clues first write the everyday word it brings to mind on its own, as if you did not know yours, then two " +
        "marks from 0 to 10. TRUE: how true it is of YOUR word: 10 it is exactly your word, 7 plainly true of it, 4 only with a stretch, 0 not " +
        "true. Be strict: what suits the word it brought to mind but is not plainly true of yours gets 4 or less, however close the two are. " +
        "ONLY: how much it fits your word alone: 10 no neighbouring word does this, 5 some do, 0 they do it just as well. For a lighthouse, " +
        "\"it guides ships at night\" is 10, 9 and \"it is tall\" 10, 1. Judge the meaning, not the wording.\n" + todo.map(function (e) { return "seat " + (e.s + 1) + ": " + LoAgents.quote(e.t, 110); }).join("\n") +
        "\n\"near\": the other word in play. If more than " + (u === 1 ? "one" : "two") + " of the clues got 4 or less in TRUE, the different word is YOURS, and " +
        "\"near\" is what those clues describe; else your best guess. The two words are always close neighbours of one kind (lighthouse and " +
        "watchtower), so never a word that one stray clue brings to mind.\n" +
        "\"think\": your read of the round in at most " + MAX_NOTE + " characters: which side that puts you on, and whom you doubt over which clue.",
        '{"marks": {' + seats.map(function (k) { return '"' + (k + 1) + '": ["<word>", TRUE, ONLY]'; }).join(", ") + '}, "near": "...", "think": "..."}'),
      validate: function (j) {
        var t = clip(j && j.think, MAX_NOTE), m = seats.length ? OWMind.marksOf(j, seats) : {};
        if (!m) return { error: "marks needs, for each seat asked about, the word its clue brings to mind and two marks from 0 to 10." };
        if (!t) return { error: "write your read in think." };
        return { value: { w: t, marks: m, near: nearOf(j) } };
      },
      fallback: function () { return null; }
    };
    if (S.level > 1) o.quick = false;
    return agentAsk(i, o, true);
  }
  /* what the review shows of a read: the side and the suspicions that follow from the marks */
  function settled(i, v) {
    if (!v || !v.marks) return v;
    var o = oddsOf(i); if (!o) return v;
    v.side = OWMind.side(o.me); v.sus = {};
    others(i).forEach(function (j) { v.sus[j] = Math.round(100 * o.by[j]); });
    /* sure of being the only undercover itself: nobody else to suspect, so no row of zeros */
    if (!others(i).some(function (j) { return v.sus[j] >= 3; })) delete v.sus;
    return v;
  }
  /* after the game: the whole game thought over once more and one line to the table; nothing is secret now */
  function askPost(i) {
    var odd = isOdd(i), won = (S.winner === "spy") === odd, seat = S.seats[i];
    var o = {
      who: "s" + (i + 1) + ".end", max: S.level > 1 ? 1500 : 400,
      messages: turn(i, "end", "The game is over. The common word was \"" + S.pair[0] + "\" and the undercover word was \"" + S.pair[1] +
        "\". The " + (S.odd.length === 1 ? "undercover was seat " : "undercovers were seats ") + S.odd.map(function (j) { return j + 1; }).join(" and ") +
        ". You " + (odd ? "were the undercover" : "had the common word") + " and your side " + (won ? "won" : "lost") +
        (seat.alive ? "" : "; you were voted out in round " + (seat.outAt || S.round)) + ". Think the whole game over: what you " +
        "read right, what fooled you, which clue or vote decided it. Then say one line to the table about your game, at most " +
        MAX_POST + " characters. Both words may be said now.", '{"think": "...", "say": "..."}'),
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_POST });
        return bad ? { error: bad + "." } : { value: { say: t, why: clip(j && j.think, MAX_NOTE) } };
      },
      fallback: function () { return null; }
    };
    if (S.level > 1) o.quick = false;
    return agentAsk(i, o, true);
  }
  function askLast(i) {
    return agentAsk(i, {
      who: "s" + (i + 1) + ".l" + S.round, max: 200, onText: streaming(i),
      messages: turn(i, "last", "You were just voted out, and you had the common word. Say one last line to the table, at most " +
        MAX_LAST + " characters, without saying your word.", '{"think": "...", "say": "..."}'),
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: roomy(MAX_LAST), banned: banOf(i) });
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

  /* ---------- time to read ----------
     As in Werewolf (the owner, 2026-12-24: "AI速度太快了，来不及读"; "刷到底的时候，event才继续"): what was just said stays the newest
     line for as long as it takes to read, and the next seat is asked meanwhile, so the wait for an answer hides behind the
     reading. While the talk is not at its end nothing new is put on it and an arrow shows there is more. A tap on the talk
     goes on. follow: the talk is at its end; settle: it only just got there. */
  var turnNo = 0, reading = null, follow = true, settle = 0, gate = null, logN = 0, logOf = null, logOpen = false, base = "", askingYou = false;
  function readTime(e) {
    var mine = S.mode === "play" && e.s === human();
    if (e.k === "pass" || (mine && e.k !== "out" && e.k !== "odd")) return 0;
    if (e.k === "sys" || e.k === "pk" || e.k === "tie" || e.k === "out" || e.k === "odd" || e.k === "drop") return 1300;
    var n = (e.t || "").length + (showWhy() ? (e.w || "").length * 0.5 : 0);
    return (e.k === "vote" ? 400 : 800) + n * (LANG === "en" ? 35 : 110);
  }
  function startReading(from) {
    var ms = 0, r = { over: false };
    for (var k = from; k < S.log.length; k++) ms += readTime(S.log[k]);
    r.by = Date.now() + Math.min(ms, 9000);
    r.end = function () { if (r.over) return; r.over = true; if (reading === r) readCheck(); };
    reading = r;
    if (ms) setTimeout(r.end, Math.min(ms, 9000)); else r.end();
  }
  function atEnd() { var l = $("log"); return !(l.scrollHeight - l.scrollTop - l.clientHeight > 16); }
  function toEnd() { var l = $("log"); l.scrollTop = l.scrollHeight; }
  function ready() { return follow && !settle && whoAt === null && (!reading || reading.over); }
  /* the next answer, held until what is on the table has been read */
  function whenRead(a) {
    if (ready()) return a;
    return new Promise(function (res) { gate = function () { res(a); }; drawHint(); });
  }
  function readCheck() {
    if (!S || !ready()) return;
    if (gate) { var g = gate; gate = null; drawHint(); g(); }
    else if (RP && RP.held && !RP.paused && S.mode === "replay") { RP.held = false; replayNext(); }
    else { showTyping(); drawHint(); }
  }
  function scrolled() {
    if (!S) return;
    var now = atEnd();
    if (now === follow) return;
    follow = now;
    clearTimeout(settle); settle = 0;
    if (now) settle = setTimeout(function () { settle = 0; readCheck(); }, 800);
    drawHint();
  }
  /* a tap on the talk: down a page while there is more, then on to the next line */
  function readOn() {
    if (!S) return;
    if (!follow) { pageBy(1); return; }
    clearTimeout(settle); settle = 0;
    if (reading) reading.end();
    readCheck();
  }
  function pageBy(n) { var l = $("log"); l.scrollTop += n * Math.max(60, l.clientHeight - 40); scrolled(); }
  /* your own act: you are done reading, and see what comes of it */
  function caughtUp() { follow = true; clearTimeout(settle); settle = 0; if (reading) reading.end(); toEnd(); drawHint(); }
  /* the line under the talk: what the step says, or that there is more to read; a question to you keeps its own words */
  function drawHint() {
    $("more").hidden = follow;
    if (askingYou) return;
    $("hint").textContent = !S ? "" : !follow && (running || posting || S.mode === "replay") ? T.readDown : gate ? T.tapNext : base;
  }
  function setHint(t) { base = t; drawHint(); }

  /* ---------- one player's page ----------
     A tap on a face, at the top or in the talk (the owner, 2026-12-26: "票人用下方选择按钮，而不是点头像。点头像显示说的话和标记"): what that
     player said round by round, whom they voted for and who voted for them, how they went; by the referee's word (OWRef.page), so it
     shows nothing the talk does not. The same page as Werewolf's (decisions.md section 151). The faces stay in sight above it: another
     face goes on to that player, the same one closes. It lies over the talk and the question, so half-typed words, the vote picked and
     the place in the talk stay as they are; the game waits under it: an answer already asked for is kept until it closes, and no
     further seat is asked. It asks no AI.
     The marks are your own guesses, S.marks {seat: mark}: saved with the game, in no prompt and in no export. A side the table is told
     takes the mark's place. */
  var whoAt = null, whoLast = null, back = null, readLeft = 0, UNDER = ["bar", "logBox", "foot"];
  function openWho(i) {
    if (!S || !S.seats[i] || $("table").hidden || sheetOpen()) return;
    if (i === whoAt) { closeWho(); return; }
    if (whoAt === null) {
      readLeft = reading && !reading.over ? Math.max(0, reading.by - Date.now()) : 0;
      var f = document.activeElement; if (f && f.tagName === "INPUT" && f.blur) f.blur(); /* the phone's keyboard goes */
      $("table").classList.remove("typing");
    }
    whoAt = whoLast = i;
    UNDER.forEach(function (k) { $(k).inert = true; });
    $("table").classList.add("who"); $("whoPage").hidden = false;
    drawSeats(); drawWho();
    $("whoLog").scrollTop = $("whoLog").scrollHeight; /* the latest in view, as in the talk */
  }
  function closeWho() {
    if (whoAt === null) return;
    whoAt = null;
    UNDER.forEach(function (k) { $(k).inert = false; });
    $("table").classList.remove("who"); $("whoPage").hidden = true;
    if (!S) return;
    drawSeats();
    /* the line that was being read gets the rest of its time */
    if (follow) { toEnd(); clearTimeout(settle); settle = setTimeout(function () { settle = 0; readCheck(); }, Math.max(800, readLeft)); }
    if (back) { var b = back; back = null; b(); }
  }
  function placeWho() { var s = $("seats"); $("whoPage").style.top = s.offsetTop + s.offsetHeight + "px"; }
  /* left and right with no page open: whoever was looked at last, or spoke last */
  function whoKey(by) {
    var n = count(), last = S.log.filter(function (e) { return e.s >= 0 && e.k !== "note"; }).pop();
    PAD.sfx("move");
    openWho(whoAt !== null ? (whoAt + by + n) % n : whoLast !== null && whoLast < n ? whoLast : last ? last.s : 0);
  }
  /* what you may mark a seat as: nothing on your own, on one whose side was told, or once the cards are open */
  function marksFor(i) { return OWRef.open(S) || S.seats[i].human || OWRef.told(S, i) ? [] : ["odd", "civ", "same", "unsure"]; }
  function markOf(i) { var m = S.marks && S.marks[i]; return m && T.marks[m] ? m : ""; }
  function setMark(i, m) {
    if (!S.marks) S.marks = {};
    if (!m || S.marks[i] === m) delete S.marks[i]; else S.marks[i] = m;
    PAD.sfx("tick"); store(); drawSeats(); drawMarks();
  }
  /* a key of two lines, what is chosen turned over */
  function twoKey(top, under, on, fn) {
    var b = document.createElement("button"), h = document.createElement("b"); b.type = "button";
    h.textContent = top; b.appendChild(h); b.appendChild(span(under)); lit(b, on);
    b.addEventListener("click", fn);
    return b;
  }
  function lit(b, on) { b.className = on ? "primary" : ""; b.setAttribute("aria-pressed", on ? "true" : "false"); }
  function drawMarks() {
    var box = $("whoMarks"), i = whoAt, list = marksFor(i);
    box.textContent = ""; box.hidden = !list.length;
    if (!list.length) return;
    var p = document.createElement("p"), row = document.createElement("div"); p.textContent = T.whoMarks; row.className = "two";
    list.forEach(function (m) {
      var b = twoKey(T.marks[m][0], T.marks[m][1], markOf(i) === m, function () { setMark(i, m); });
      b.setAttribute("data-v", "mark-" + m); row.appendChild(b);
    });
    box.appendChild(p); box.appendChild(row);
  }
  function numbered(i) { return (i + 1) + " " + shown(i); }
  function drawWho() {
    if (whoAt === null) return;
    var i = whoAt, s = S.seats[i], log = $("whoLog"), was = log.scrollTop, at = "", out = OWRef.told(S, i), had = markOf(i), st = [];
    $("whoFace").textContent = ""; $("whoFace").appendChild(avatar(s.av, !s.alive));
    $("whoH").textContent = numbered(i);
    if (!s.human) st.push(OW_CARDS[s.card].label[LANG]);
    st.push(out ? fmt(T.whoOut, { n: out.r, x: T.marks[out.odd ? "odd" : "civ"][1] }) : T.whoIn);
    if (had && !marksFor(i).length) st.push(fmt(T.whoMine, { x: T.marks[had][1] }));
    $("whoSt").textContent = st.join(" · ");
    log.textContent = "";
    function put(node, e) {
      var h = e.k === "post" ? T.postTag : fmt(T.round, { n: e.r });
      if (h !== at) { var t = document.createElement("h3"); t.textContent = h; log.appendChild(t); at = h; }
      log.appendChild(node);
    }
    function sys(t) { var p = document.createElement("p"); p.className = "sys"; p.textContent = t; return p; }
    var list = OWRef.page(S, i).map(function (k) { return S.log[k]; }), KIND = { desc: T.clueTag, talk: T.talkTag, def: T.defTag, last: T.lastTag };
    list.forEach(function (e, k) {
      if (e.k === "out" || e.k === "odd") put(sys(e.t), e);
      else if (e.s === i) {
        var b = document.createElement("div"); b.className = "bub";
        if (KIND[e.k]) b.appendChild(small("kind", KIND[e.k]));
        put(fill(b, e), e);
      }
      /* the votes for them, one line after the last of each count */
      var same = function (x) { return x.k === "vote" && x.r === e.r && !x.pk === !e.pk; };
      if (e.k === "vote" && !list.slice(k + 1).some(same)) {
        var by = list.filter(function (x) { return same(x) && x.v === i; });
        if (by.length) put(sys(fmt(T.whoGot, { n: by.length, by: by.map(function (x) { return numbered(x.s); }).join(T.and) })), e);
      }
    });
    if (!at) log.appendChild(sys(T.whoNone));
    drawMarks(); log.scrollTop = was;
  }

  /* ---------- the loop: one step at a time, saved after each ---------- */
  function step() {
    if (!running) return;
    if (whoAt !== null) { back = step; return; } /* nobody further is asked while you look at a player's page */
    store(); drawSeats();
    if (S.phase === "desc") return clueStep();
    if (S.phase === "talk" || S.phase === "pktalk") return talkStep();
    if (S.phase === "vote") return voteStep();
    if (S.phase === "last") return lastStep();
    if (S.phase === "over") return finish();
  }
  function run() { turnNo++; running = true; dropped = null; step(); }
  /* stop asking: the state stays as it is, and run() asks again from there */
  function halt() {
    turnNo++; running = false; askingYou = false; pick = -1; gate = null; reading = null; voteErr = null; judging = false; back = null;
    if (live && live.stop) live.stop();
    live = null; stopReads(); stopPost(); thinkNone(); typing = -1;
  }
  /* p's answer, held until the talk has been read, then handed to fn */
  function play(p, fn) {
    var mine = turnNo;
    live = p;
    p.then(whenRead).then(function (r) {
      if (mine !== turnNo) return;
      live = null; fn(r);
    }).then(null, function (e) { if (mine === turnNo) failed(e); });
  }
  var dropped = null;
  function failed(e) {
    var code = e && e.code;
    halt(); store();
    if (code === "stopped") { showAction("paused"); return; }
    if (code === "drop") { dropped = { seat: e.seat, key: e.key, why: e.why }; drawLog(); showAction("drop"); return; }
    throw e;
  }
  /* what a step added is on the table: saved, drawn, given its time to be read; the next seat is asked at once */
  function went(from) {
    var mine = turnNo;
    typing = -1; dropTyping(); thinkNone();
    store(); drawSeats(); drawLog(); startReading(from);
    return wait(250).then(function () { if (mine === turnNo) step(); });
  }
  /* the line that opens a part of the round, once, when its first line comes */
  function opening(part, text) {
    if (S.turn > 0 || S.head === part + S.round) return;
    S.head = part + S.round; say("sys", -1, text); drawLog();
  }
  /* a seat whose line dropped and that you let sit this turn out: the table is told */
  function sitOut(i, of) { var from = S.log.length; say("drop", i, "", { of: of, why: skipped(i, WHO[of]) }); S.turn++; return went(from); }
  var WHO = { desc: "d", talk: "t", def: "p", vote: "v", last: "l" };
  function clueStep() {
    var ord = order();
    if (S.turn >= ord.length) { S.phase = "talk"; S.turn = 0; step(); return; }
    var i = ord[S.turn], head = fmt(T.round, { n: S.round });
    if (S.seats[i].human) { opening("d", head); showAction("clue"); return; }
    if (skipped(i, "d")) { opening("d", head); return sitOut(i, "desc"); }
    showAction("think", i);
    play(askClue(i), function (r) {
      var from = S.log.length, x = spoken(r);
      opening("d", head); say("desc", i, x.t, r.via === "ai" ? mind(x) : botOf(r));
      S.turn++; went(from);
    });
  }
  /* ---------- the private reads (levels 1 and 2) ----------
     Asked in the background in speaking order once the clues are done. A seat's view in the discussion waits for its own
     read only: until 0.15 the whole table waited for the slowest of all, more than half of a game's waiting. The runtime
     runs three calls of an app at once, so a read never takes the last place from a seat that is speaking. A read is kept
     (S.read) until its seat speaks, and is then put into the log just before its line.
     The table shows none of this: dots blink on the seat whose turn it is and on no other. Until 0.17 every read blinked, and
     three faces thinking at once in a discussion that goes one by one made no sense (the owner, 2026-12-25: "为什么有多个AI同时思考，
     无法理解，不应该一个接一个吗？"). */
  var reads = null;
  function hasRead(i) { return S.read && S.read[i] && S.read[i].r === S.round; }
  function startReads() {
    if (!S.level || S.mode === "demo" || S.phase !== "talk") return;
    if (reads && reads.r === S.round) return;
    reads = { r: S.round, live: {}, todo: order().slice(S.turn).filter(function (i) { return !S.seats[i].human && !hasRead(i) && !skipped(i, "t"); }), wait: {} };
    pumpReads();
  }
  function stopReads() { var q = reads; reads = null; if (q) Object.keys(q.live).forEach(function (k) { q.live[k].stop(); }); }
  function pumpReads() {
    var q = reads;
    while (q && q.todo.length && Object.keys(q.live).length < (typing >= 0 && !q.wait[typing] ? 2 : 3)) (function (i) {
      var p = q.live[i] = askReflect(i);
      p.then(function (r) { S.read = S.read || {}; S.read[i] = { r: q.r, v: r.via === "ai" ? r.value : null }; settled(i, S.read[i].v); return null; }, function (e) { return e; }).then(function (e) {
        if (reads !== q) return;
        delete q.live[i];
        var w = q.wait[i]; delete q.wait[i];
        if (!e) store();
        if (w) w(e);
        pumpReads();
      });
    })(q.todo.shift());
  }
  /* seat i's own read, there or still coming; one that was stopped or not begun goes first */
  function readOf(i) {
    if (!S.level || S.mode === "demo" || S.phase !== "talk" || hasRead(i)) return Promise.resolve();
    var q = reads;
    q.todo = q.todo.filter(function (k) { return k !== i; });
    if (!q.live[i]) q.todo.unshift(i);
    var p = new Promise(function (res, rej) { q.wait[i] = function (e) { if (e) rej(e); else res(); }; });
    pumpReads();
    return p;
  }
  /* p, then what f makes of it, with one stop() for both */
  function chain(p, f) {
    var cur = p, out = p.then(function (v) { cur = f(v); return cur; });
    out.stop = function () { if (cur.stop) cur.stop(); };
    return out;
  }
  function botSeats() { return S.seats.map(function (s, i) { return s.human ? -1 : i; }).filter(function (i) { return i >= 0; }); }
  function resultLine() { var spy = S.odd.map(shown).join(T.and); return fmt(S.winner === "civ" ? T.civWin : T.spyWin, { name: spy }); }
  /* the discussion, or the tied players' lines: one each, in turn; then the vote */
  function talkStep() {
    var def = S.phase === "pktalk", ord = def ? order().filter(function (j) { return S.pk.indexOf(j) >= 0; }) : order(), of = def ? "def" : "talk";
    if (S.turn >= ord.length) { S.phase = "vote"; S.votes = {}; step(); return; }
    var i = ord[S.turn];
    startReads();
    if (S.seats[i].human) { if (!def) opening("t", T.talkTime); showAction(def ? "def" : "talk"); return; }
    if (skipped(i, WHO[of])) { if (!def) opening("t", T.talkTime); return sitOut(i, of); }
    showAction("think", i);
    play(chain(readOf(i), function () { return askTalk(i); }), function (r) {
      var from = S.log.length, x = spoken(r), rd = !def && hasRead(i) ? S.read[i] : null;
      if (!def) opening("t", T.talkTime);
      if (rd && rd.v && !rd.put) { say("note", i, "", mind(rd.v)); rd.put = 1; }
      say(of, i, x.t, r.via === "ai" ? mind(x) : botOf(r));
      S.turn++; went(from);
    });
  }
  function humanTalk(text, skip) {
    var def = S.phase === "pktalk", t = clean(text);
    if (!skip || def) {
      var bad = !t ? T.empty : t.length > roomy(MAX_TALK) ? fmt(T.tooLongN, { n: roomy(MAX_TALK) }) : LoAgents.checkLine(t, { max: roomy(MAX_TALK), banned: banOf(human()) }) ? T.mustNot : null;
      if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
      judged("t", t, function () { yours(def ? "def" : "talk", t); });
      return;
    }
    yours("pass", "");
  }
  function humanClue(text) {
    var t = clean(text), len = t ? clueLen(t) : null;
    var bad = !t ? T.empty : len === "long" ? T.tooLong : len === "short" ? T.tooShort
      : LoAgents.checkLine(t, { max: MAX_CLUE, banned: banOf(human()) }) ? T.mustNot
      : namesIn(t, human()).length ? T.ref.judge : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    judged("d", t, function () { yours("desc", t); });
  }
  /* your own line is on the table */
  function yours(kind, t) {
    if (!askingYou) return;
    var from = S.log.length;
    delete S.draft; askingYou = false; caughtUp();
    say(kind, human(), t); S.turn++; PAD.sfx("tap"); went(from);
  }
  /* who votes now: everyone still in, in a runoff too (the tied vote between the others who tied) */
  function votersNow() { return alive(); }
  /* everyone still in votes at once: each AI's vote is kept as it comes, so a call that stopped or dropped is the only one
     asked again; you pick meanwhile. The count waits for the last vote and for the talk to be read. */
  var voteErr = null;
  function needsYou() { var h = human(); return h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null; }
  function voteStep() {
    var mine = turnNo, voters;
    votersNow().forEach(function (i) { if (S.votes[i] == null && skipped(i, "v")) S.votes[i] = { v: -1, why: skipped(i, "v") }; });
    voters = votersNow().filter(function (i) { return !S.seats[i].human && S.votes[i] == null; });
    showAction(needsYou() ? "vote" : "voting"); voteErr = null;
    if (!voters.length) { maybeTally(); return; }
    var asks = voters.map(askVote), open = asks.length;
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    voters.forEach(function (i, k) {
      think(i, true);
      asks[k].then(function (r) {
        if (mine !== turnNo) return;
        var ai = r.via === "ai", v = r.value;
        S.votes[i] = { v: v.vote, t: v.jab, bot: !ai, w: v.why || "", sus: ai ? v.sus || null : null, why: ai ? "" : r.why || "" };
        store();
      }, function (e) { if (mine === turnNo && (!voteErr || e.code === "stopped")) voteErr = e; }).then(function () {
        if (mine !== turnNo) return;
        think(i, false);
        if (--open) return;
        live = null;
        if (!needsYou()) maybeTally(); /* else your own vote counts them, or says that a line dropped */
      });
    });
  }
  /* your vote: one of the keys under the talk (another one to change), a line like the AI's jab, or none, and the last key casts it.
     Until 0.19 a face was tapped; a face now opens that player's page. All of it is there from the start and only the keys' look
     changes, so nothing moves under the finger and what you typed stays. */
  function castVote(text) {
    var h = human(), t = clean(text);
    if (S.votes[h] != null || judging) return;
    if (!canPick(pick)) { $("hint").textContent = T.votePick; PAD.sfx("err"); return; }
    var bad = !t ? null : t.length > roomy(MAX_JAB) ? fmt(T.tooLongN, { n: roomy(MAX_JAB) }) : LoAgents.checkLine(t, { max: roomy(MAX_JAB), banned: banOf(h) }) ? T.mustNot : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    var to = pick;
    judged("v", t, function () {
      if (S.votes[h] != null) return;
      S.votes[h] = { v: to, t: t }; pick = -1; PAD.sfx("ok"); delete S.draft; store(); drawSeats();
      askingYou = false; caughtUp(); showAction("voting");
      if (!live) maybeTally();
    });
  }
  /* last words of a seat voted out with the common word: the AI's, or yours, typed or skipped */
  function lastStep() {
    var top = S.lastSeat;
    function done(text, extra) {
      var from = S.log.length;
      delete S.lastSeat; delete S.draft;
      if (text) say("last", top, text, extra);
      if (S.seats[top].human && !oddWins()) say("sys", -1, T.youOut);
      return next(from);
    }
    if (S.seats[top].human) { showAction("last"); lastDone = done; return; }
    if (skipped(top, "l")) { return done(""); }
    showAction("think", top);
    play(askLast(top), function (r) { var x = spoken(r); done(x.t, r.via === "ai" ? mind(x) : botOf(r)); });
  }
  var lastDone = null;
  function humanLast(text, skip) {
    var t = clean(text);
    if (!lastDone) return;
    if (!skip) {
      var bad = !t ? T.empty : t.length > roomy(MAX_LAST) ? fmt(T.tooLongN, { n: roomy(MAX_LAST) }) :
        LoAgents.checkLine(t, { max: roomy(MAX_LAST), banned: banOf(human()) }) ? T.mustNot :
        LoAgents.checkLine(t, { max: roomy(MAX_LAST), banned: banBoth() }) ? T.mustNotBoth : null;
      if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    }
    judged("l", skip ? "" : t, function () {
      if (!lastDone) return;
      var f = lastDone; lastDone = null; PAD.sfx("tap"); askingYou = false; caughtUp();
      f(skip ? "" : t, null);
    });
  }
  /* out and done: the words, the marks and the thoughts open only once your last words are said (or skipped), or they
     would tell you what to say in them (src/referee.js open()) */
  function youOut() { var h = human(); return S.mode === "play" && h >= 0 && !S.seats[h].alive && OWRef.open(S); }
  function maybeTally() {
    var voters = votersNow(), mine = turnNo;
    if (voteErr && !live) { var e = voteErr; voteErr = null; failed(e); return; }
    if (!voters.every(function (i) { return S.votes[i] != null; })) { if (!live) step(); return; }
    Promise.resolve().then(whenRead).then(function () { if (mine === turnNo && S.phase === "vote") tallyNow(voters); });
  }
  function tallyNow(voters) {
    var tally = {}, top = -1, n = 0, tie = false, runoff = !!S.pk, from = S.log.length;
    voters.forEach(function (i) {
      var v = S.votes[i];
      if (v.v < 0) { say("drop", i, "", { of: "vote", why: v.why }); return; }
      tally[v.v] = (tally[v.v] || 0) + 1;
      var ex = { v: v.v, bot: v.bot ? 1 : 0 };
      if (runoff) ex.pk = 1;
      if (v.w) ex.w = v.w;
      if (v.sus) ex.sus = v.sus;
      if (v.bot && v.why) ex.why = v.why;
      say("vote", i, v.t, ex);
    });
    Object.keys(tally).forEach(function (k) { if (tally[k] > n) { n = tally[k]; top = +k; tie = false; } else if (tally[k] === n) tie = true; });
    S.votes = {};
    if (tie && !runoff) {
      /* a first tie: the tied each say one more line, then everyone votes again between them */
      S.pk = Object.keys(tally).filter(function (k) { return tally[k] === n; }).map(Number).sort(function (a, b) { return a - b; });
      say("pk", -1, fmt(T.pk, { names: S.pk.map(shown).join(T.and) }), { c: S.pk.slice() });
      S.phase = "pktalk"; S.turn = 0;
      return went(from);
    }
    delete S.pk;
    if (tie || top < 0) { say("tie", -1, T.tie); return next(from); }
    S.seats[top].alive = false; S.seats[top].outAt = S.round;
    if (S.seats[top].human && isOdd(top) && oddAlive()) say("sys", -1, T.youOut);
    if (isOdd(top)) {
      var left = oddAlive();
      say("odd", top, left ? fmt(T.outSpyLeft, { name: shown(top), k: left }) : fmt(T.outSpy, { name: shown(top) }));
      if (!left) { S.winner = "civ"; S.phase = "over"; return went(from); }
      return next(from);
    }
    say("out", top, fmt(T.outCiv, { name: shown(top) }));
    S.phase = "last"; S.lastSeat = top;
    return went(from);
  }
  function next(from) {
    if (oddWins()) { S.winner = "spy"; S.phase = "over"; }
    else if (S.round >= MAX_ROUNDS) { S.winner = "spy"; S.phase = "over"; say("sys", -1, fmt(T.roundsUp, { n: MAX_ROUNDS })); }
    else { S.round++; S.phase = "desc"; S.turn = 0; }
    return went(from);
  }
  /* the game is won: the result and the way on are there at once, and every AI's one line about the game (the owner,
     2026-12-22: "我希望结束后，每个模型还可以…发表感言") is added as it comes, one at a time, at the reader's pace */
  function finish() {
    if (S.mode === "demo" || S.posted || !botSeats().length) { S.posted = 1; endGame(); return; }
    if (!S.postSaid) { say("sys", -1, resultLine()); S.postSaid = 1; }
    posting = { jobs: [], ready: [], left: 0, busy: false };
    endGame(); afterWords();
  }
  var posting = null;
  function stopPost() { var q = posting; posting = null; if (!q) return; q.jobs.forEach(function (p) { p.stop(); }); closeBooks(); }
  function afterWords() {
    var q = posting, g = S;
    /* asked all at once, said one by one: the dots are on one face at a time here too */
    var open = botSeats();
    function blink() { thinkNone(); if (open.length) think(open[0], true); }
    q.jobs = botSeats().map(function (i) {
      var p = askPost(i); q.left++;
      p.then(function (r) { return r; }, function () { return null; }).then(function (r) {
        if (posting !== q || S !== g) return;
        open.splice(open.indexOf(i), 1); blink(); q.left--;
        if (r && r.via === "ai" && r.value && r.value.say) q.ready.push([i, r.value]);
        next1();
      });
      return p;
    });
    blink();
    function next1() {
      if (posting !== q || q.busy) return;
      if (!q.ready.length) {
        if (!q.left) { posting = null; S.posted = 1; store(); closeBooks(); showAction("end"); }
        return;
      }
      q.busy = true;
      Promise.resolve().then(whenRead).then(function () {
        if (posting !== q) return;
        var x = q.ready.shift(), from = S.log.length;
        say("post", x[0], x[1].say, mind({ w: x[1].why }));
        store(); drawLog(); startReading(from); q.busy = false; next1();
      });
    }
  }
  /* what it costs, in money: before a game from the runtime's prices for the lines at the table and what a game takes
     (tools/odd-word-ai.mjs; half of what is read counted as cached: real games had 47% and 52%), rounded up; after it from
     the runtime's own count. Nothing is said where the price is not known (decisions.md section 152) */
  function ofWhom(of) { return LANG === "en" ? " " + (of ? of + "'s " : "list ") : of ? " " + of + " " : ""; }
  function costAhead(at, tokens, written) {
    var out = tokens * written, c = LoAgents.estimate(at, { "in": tokens - out, cached: (tokens - out) / 2, out: out }), m = LoAgents.money(c, T.cash, true);
    return !c ? "" : m ? fmt(c.peak ? T.byPeak : T.byPrice, { of: ofWhom(c.of), m: m }) : T.byFree;
  }
  function tokenWords(n) { return n < 10000 ? String(n) : LANG === "en" ? Math.round(n / 1000) + "k" : (n / 10000).toFixed(1).replace(".0", "") + " 万"; }
  function usedWords(line, u) {
    var m = LoAgents.money(u.cost, T.cash), all = u["in"] || 0;
    return fmt(line, { calls: u.calls, tok: tokenWords(all + (u.out || 0)),
      hit: u.cached > 0 && all ? fmt(T.usedHit, { p: Math.round(u.cached * 100 / all) }) : "",
      cost: !u.cost || !u.calls ? "" : m ? fmt(T.usedPrice, { of: ofWhom(u.cost.of), m: m }) : T.usedFree });
  }
  /* what the game used, once its last call is over */
  function closeBooks() {
    var g = S;
    if (!g || g.mode === "demo" || g.mode === "replay" || g.closed || !PAD.ai) return;
    g.closed = 1; PAD.ai.endGame(g.game);
    PAD.ai.usage(g.game).then(function (u) { if (S === g) $("cost").textContent = usedWords(T.cost, u); }, function () {});
  }
  function endGame() {
    running = false;
    if (OW_BENCH.record(bench, S)) { try { PAD.save("bench", bench); } catch (e) {} }
    store();
    var h = human();
    $("result").textContent = resultLine() +
      (h >= 0 && !S.seats[h].alive ? fmt(T.youOutAt, { n: S.seats[h].outAt || S.round }) : "");
    $("words").textContent = fmt(T.words, { c: S.pair[0], s: S.pair[1] });
    $("cost").textContent = "";
    if (!posting) closeBooks();
    hold();
    var mine = S.mode === "play" && isOdd(human()) ? "spy" : "civ";
    PAD.sfx(S.mode !== "play" || S.winner === mine ? "win" : "lose");
    drawSeats(); drawLog(); showAction("end");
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
  /* a small crown in the top right corner of your seat, so you find yourself at a glance without a word of text */
  var CROWN = ["1001001", "1101011", "1111111", "1111111"];
  function crown() {
    var c = document.createElement("canvas"); c.width = 7; c.height = 4; c.className = "crown";
    var x = c.getContext("2d"), im = x.createImageData(7, 4);
    for (var y = 0; y < 4; y++) for (var k = 0; k < 7; k++) if (CROWN[y][k] === "1") {
      var o = (y * 7 + k) * 4; im.data[o] = TONES[0][0]; im.data[o + 1] = TONES[0][1]; im.data[o + 2] = TONES[0][2]; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  /* the seats the player may vote for now */
  function canPick(j) {
    var h = human();
    return j >= 0 && S.phase === "vote" && running && h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null && j !== h &&
      S.seats[j].alive && (!S.pk || S.pk.indexOf(j) >= 0);
  }
  /* a finger on a face while the table is drawn anew: the faces wait until it is up, or the tap is lost */
  var touching = false, stale = false;
  function touchEnd() { touching = false; if (stale) setTimeout(function () { if (stale) drawSeats(); }, 0); }
  /* the table: one row of six faces (a tap opens that player's page), the round and the word in the bar above. Once your screen may show
     the cards (you watch, you are out, or it is over) every seat has its own word under its name, the undercover's in
     ink (the owner, 2026-12-24: "旁观时，应该要很容易知道他们的底牌"). */
  function drawSeats() {
    if (!S) return;
    if (touching) { stale = true; return; }
    stale = false;
    var box = $("seats"), f = document.activeElement, on = f && f.parentNode === box ? f.id : "";
    box.textContent = "";
    var god = OWRef.open(S), hv = S.votes && S.votes[human()];
    S.seats.forEach(function (s, i) {
      var d = document.createElement("button"), g = marksFor(i).length ? markOf(i) : "";
      d.type = "button"; d.className = "seat" + (s.alive ? "" : " out") + (s.human ? " me" : "") + (whoAt === i ? " look" : "");
      d.id = "seat" + i;
      d.setAttribute("aria-label", fmt(T.whoSee, { who: numbered(i) }) + (g ? T.and + fmt(T.whoMine, { x: T.marks[g][1] }) : ""));
      d.addEventListener("click", function () { touching = false; PAD.sfx("tap"); openWho(i); });
      if (S.phase === "vote" && ((hv && hv.v === i) || (!hv && pick === i))) d.className += " talk";
      d.appendChild(avatar(s.av, !s.alive));
      if (s.human) d.appendChild(crown());
      var n = document.createElement("b"); n.textContent = (i + 1) + " " + s.name; d.appendChild(n);
      var card = OWRef.card(S, i);
      if (card) {
        var w = document.createElement("i"); w.className = "word" + (card.odd ? " odd" : ""); w.textContent = card.word; d.appendChild(w);
        if (card.odd) { var m = document.createElement("small"); m.className = "mark"; m.textContent = T.spyMark; d.appendChild(m); }
      }
      if (g) d.appendChild(small("guess", T.marks[g][0]));
      if (thinkers[i]) { d.className += " think"; d.appendChild(dots()); }
      box.appendChild(d);
      if (on === d.id) d.focus();
    });
    if (whoAt !== null) placeWho();
    var word = god ? S.phase === "over" ? T.overTag : fmt(T.godView, { k: oddAlive() }) : fmt(T.yourWord, { w: wordOf(human()) });
    $("tag").textContent = (S.mode === "demo" ? T.demoTag : fmt(T.roundOf, { n: S.round, m: MAX_ROUNDS })) + " · " + word;
    menuRows(); /* out of the game, or the game over: it can be exported now */
  }
  function drawLog() {
    var box = $("log"), was = box.scrollTop, all = showWhy();
    box.textContent = ""; rowOn = false;
    var n0 = box.children.length;
    S.log.forEach(function (e) { if (OWRef.shows(S, e)) box.appendChild(logLine(e)); });
    /* a reader further up stays there; at the end the new lines come into view, from their first one when they are taller
       than the talk */
    var fresh = logOf !== S || logOpen !== all, first = box.children[n0 + logN], top = first ? first.offsetTop - box.children[n0].offsetTop : NaN;
    logN = box.children.length - n0; logOf = S; logOpen = all;
    if (fresh) follow = true;
    if (!follow) box.scrollTop = was;
    else {
      toEnd();
      if (!fresh && top < box.scrollTop) box.scrollTop = top;
      follow = atEnd();
    }
    drawHint(); drawWho();
  }
  function span(t) { var s = document.createElement("span"); s.textContent = t; return s; }
  function small(cls, t) { var s = document.createElement("small"); s.className = cls; s.textContent = t; return s; }
  /* a face in the talk opens the same page as the one at the top; the tap is not the talk's own (readOn) */
  function talkFace(i) {
    var c = avatar(S.seats[i].av, !S.seats[i].alive);
    c.addEventListener("click", function (e) { if (e.stopPropagation) e.stopPropagation(); PAD.sfx("tap"); openWho(i); });
    return c;
  }
  /* a chat: each line from its speaker's face, yours on the right; the table's news in the middle */
  function logLine(e) {
    if (e.k === "sys" || e.k === "tie" || e.k === "out" || e.k === "odd" || e.k === "pk") {
      var p = document.createElement("p"); p.className = "sys"; p.textContent = e.t; return p;
    }
    var seat = S.seats[e.s], row = document.createElement("div");
    row.className = "msg" + (seat.human ? " me" : "");
    row.appendChild(talkFace(e.s));
    var b = document.createElement("div"); b.className = "bub";
    var hd = small("hd", head(e.s, e.k)), card = OWRef.card(S, e.s);
    if (card && card.odd) hd.appendChild(small("tagodd", T.spyMark));
    b.appendChild(hd);
    row.appendChild(fill(b, e));
    return row;
  }
  /* what an entry says, put into its bubble b: in the talk and on a player's page */
  function fill(b, e) {
    if (e.k === "drop") { b.appendChild(small("bot", fmt(e.of === "vote" ? T.droppedVote : T.droppedSay, { why: T.botWhy[e.why] || e.why || "" }))); return b; }
    if (e.k === "note") {
      b.className = "bub note";
      b.appendChild(small("why", fmt(T.noteLine, { w: e.w || "" })));
      if (e.side) b.appendChild(small("why", T.sideLine[e.side] || ""));
      if (e.near) b.appendChild(small("why", fmt(T.nearLine, { w: e.near })));
      if (e.sus) b.appendChild(small("why", susLine(e.sus)));
      return b;
    }
    if (e.k === "vote") {
      b.appendChild(span(fmt(e.pk ? T.voteForPk : T.voteFor, { name: shown(e.v) })));
      if (e.t) b.appendChild(span("「" + e.t + "」"));
    } else b.appendChild(span(e.t));
    if (e.bot) b.appendChild(small("bot", " (" + T.bot + (e.why ? T.colon + (T.botWhy[e.why] || e.why) : "") +
      (e.sent > 1 ? fmt(T.sentN, { n: e.sent }) : "") + ")"));
    if (e.w && showWhy()) b.appendChild(small("why", fmt(T.thinks, { w: e.w })));
    if (e.near && showWhy()) b.appendChild(small("why", fmt(T.nearLine, { w: e.near })));
    if (e.sus && showWhy()) b.appendChild(small("why", susLine(e.sus)));
    return b;
  }
  /* a bubble's first line: the name, an AI's card and, when the table mixes lines, its line */
  function head(i, last) {
    var seat = S.seats[i], hd = [shown(i)];
    if (!seat.human) hd.push(OW_CARDS[seat.card].label[LANG]);
    /* which line a seat is on says which side it is on (the odd ones get the smarter one): shown only when you may see
       everything */
    if (!seat.human && mixedLines() && seat.lineName && showWhy()) hd.push(seat.lineName);
    if (last === "last") hd.push(T.lastTag);
    if (last === "post") hd.push(T.postTag);
    if (last === "talk") hd.push(T.talkTag);
    if (last === "def") hd.push(T.defTag);
    return hd.join(" · ");
  }
  /* the scores an AI gave, the most suspected first: who it thinks holds the odd word, and how sure it is */
  function susLine(o) {
    var ks = Object.keys(o).map(Number).filter(function (k) { return S.seats[k]; }).sort(function (a, b) { return o[b] - o[a]; });
    return fmt(T.susLine, { list: ks.map(function (k) { return shown(k) + " " + o[k]; }).join(" · ") });
  }
  function dots() {
    var d = document.createElement("span"); d.className = "dots"; d.setAttribute("aria-hidden", "true");
    for (var k = 0; k < 3; k++) d.appendChild(span("\u2022"));
    return d;
  }
  /* the seat that is thinking: a bubble at the foot of the chat whose three dots blink until its words arrive, so a slow
     model reads as thinking, not as a stuck game; the faces still thinking in a vote blink too */
  var thinkers = {}, typing = -1, typed = "", rowOn = false;
  /* the seat being asked gets its bubble once the talk has been read: nothing is put on it before */
  function showTyping() {
    if (typing < 0 || !running || rowOn || gate || !ready()) return;
    if (S.phase === "desc") opening("d", fmt(T.round, { n: S.round }));
    else if (S.phase === "talk") opening("t", T.talkTime);
    typingRow(typing);
    if (typed) $("typingText").textContent = typed + " ";
  }
  function dropTyping() { rowOn = false; var t = $("typing"); if (t && t.parentNode) t.parentNode.removeChild(t); }
  function typingRow(i) {
    dropTyping();
    var seat = S.seats[i], box = $("log"), row = document.createElement("div");
    row.id = "typing"; row.className = "msg" + (seat.human ? " me" : "");
    row.appendChild(talkFace(i));
    var b = document.createElement("div"); b.className = "bub";
    b.appendChild(small("hd", head(i, S.phase === "last" ? "last" : S.phase === "talk" ? "talk" : S.phase === "pktalk" ? "def" : "")));
    var t = span(""); t.id = "typingText"; b.appendChild(t);
    b.appendChild(dots());
    row.appendChild(b); box.appendChild(row); rowOn = true;
    toEnd();
  }
  function think(i, on) {
    if (on) thinkers[i] = 1; else delete thinkers[i];
    var d = $("seat" + i);
    if (!d) return;
    d.classList.toggle("think", !!on);
    var old = d.querySelector ? d.querySelector(".dots") : null;
    if (on && !old) d.appendChild(dots());
    if (!on && old && old.parentNode) old.parentNode.removeChild(old);
  }
  function thinkNone() { Object.keys(thinkers).forEach(function (k) { think(+k, false); }); }
  /* the runtime is sending a seat's call again: say so, and the words streamed so far start over */
  function retrying(i, t) {
    if (!running) return;
    typed = "";
    if (!askingYou) setHint(fmt(T.retrying, { name: shown(i), why: T.botWhy[t.why] || t.why, n: t.n, of: t.of }));
    var tx = $("typingText"); if (tx) tx.textContent = "";
  }
  function mixedLines() {
    var seen = {};
    S.seats.forEach(function (s) { if (s.line) seen[s.line] = 1; });
    return Object.keys(seen).length > 1;
  }
  /* the AI's private thoughts: always when watching, and after the game for the review when you played */
  function showWhy() { return OWRef.open(S); }
  /* the words a seat is typing are shown before the line is checked, so they stop short of any part of its word: up to
     the first such piece (that answer is sent back and the next try starts over), and a last character or two that may
     be the start of one wait for the next piece of the stream */
  function safeLive(i, text) {
    var ban = banOf(i), low = text.toLowerCase(), cut = text.length, k, n, b;
    for (k = 0; k < ban.length; k++) { n = low.indexOf(ban[k].toLowerCase()); if (n >= 0 && n < cut) cut = n; }
    text = text.slice(0, cut); low = low.slice(0, cut);
    for (k = 0; k < ban.length; k++) {
      b = ban[k].toLowerCase();
      for (n = Math.min(b.length - 1, low.length); n > 0; n--) if (low.slice(low.length - n) === b.slice(0, n)) break;
      if (n > 0 && low.length - n < text.length) { text = text.slice(0, low.length - n); low = low.slice(0, text.length); }
    }
    return text;
  }
  function liveLine(i, text) {
    if (i !== typing) return;
    typed = safeLive(i, text.replace(/\\n/g, " ").replace(/\\"/g, "\""));
    if (gate || !ready()) return;
    showTyping();
    if (rowOn) { $("typingText").textContent = typed + " "; toEnd(); }
  }
  /* what you were typing is kept with the game until it is said: a call that comes, a dropped line or HOME does not lose
     it (the owner, 2026-12-24: "如果我当时正在输入信息，那我的输入的信息应该保存") */
  var draftTimer = null, YOU = { clue: 1, talk: 1, def: 1, vote: 1, last: 1 };
  function drafted(inp, kind) {
    var id = kind + S.round;
    if (S.draft && S.draft.key === id) inp.value = S.draft.text;
    inp.addEventListener("input", function () {
      S.draft = { key: id, text: String(inp.value || "").slice(0, 200) };
      clearTimeout(draftTimer); draftTimer = setTimeout(store, 300);
    });
  }
  /* what stands at the foot now. A taller foot leaves the talk less room, so its last line is brought into view again */
  function showAction(kind, seat) { layFoot(kind, seat); if (follow) toEnd(); }
  function layFoot(kind, seat) {
    var a = $("act"); a.textContent = ""; dropTyping(); typing = -1; typed = "";
    askingYou = !!YOU[kind]; setHint("");
    $("table").classList.remove("typing");
    function btn(label, fn, primary, into) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label; if (primary) b.className = "primary";
      b.addEventListener("click", fn); (into || a).appendChild(b); return b;
    }
    /* one line to type and its buttons side by side, so the chat above keeps its height; while typing a clue or last
       words the faces fold away too */
    function typeRow(ph, go, fold) {
      var r = document.createElement("div"); r.className = "row";
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 100; inp.placeholder = ph; drafted(inp, kind);
      inp.setAttribute("enterkeyhint", "send");
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(inp.value); } });
      if (fold) {
        inp.addEventListener("focus", function () { $("table").classList.add("typing"); });
        inp.addEventListener("blur", function () { $("table").classList.remove("typing"); });
      }
      r.appendChild(inp); a.appendChild(r);
      return { row: r, input: inp };
    }
    if (kind === "think") { setHint(fmt(T.thinking, { name: shown(seat) })); highlight(seat); think(seat, true); typing = seat; showTyping(); return; }
    highlight(-1);
    if (kind === "voting") { setHint(T.voting); return; }
    if (kind === "drop") {
      setHint(fmt(T.dropAsk, { name: shown(dropped.seat), why: T.botWhy[dropped.why] || dropped.why }));
      var dr = document.createElement("div"); dr.className = "row end"; a.appendChild(dr);
      btn(T.reconnect, run, true, dr);
      btn(T.sitOut, function () { if (!S.skip) S.skip = {}; S.skip[dropped.key] = dropped.why; run(); }, false, dr);
      return;
    }
    if (kind === "replay") {
      setHint(fmt(T.replayAt, { n: RP.at, m: RP.log.length }));
      var rr = document.createElement("div"); rr.className = "row end"; a.appendChild(rr);
      btn(RP.paused ? T.cont : T.pause, function () { RP.paused = !RP.paused; if (RP.paused) clearTimeout(RP.timer); else replayNext(); showAction("replay"); }, true, rr);
      btn(T.nextLine, function () { clearTimeout(RP.timer); var was = RP.paused; RP.paused = false; replayNext(); if (S.phase === "over") return; RP.paused = was; if (was) clearTimeout(RP.timer); showAction("replay"); highlight(S.log[S.log.length - 1].s); }, false, rr);
      btn(T.toEnd, function () { clearTimeout(RP.timer); while (RP.at < RP.log.length) replayLine(RP.log[RP.at++]); replayEnd(); }, false, rr);
      return;
    }
    if (kind === "clue") {
      $("hint").textContent = T.yourTurn;
      var c = typeRow(T.sayPh, humanClue, true);
      c.input.id = "clue";
      btn(T.say, function () { humanClue(c.input.value); }, true, c.row);
      return;
    }
    if (kind === "talk" || kind === "def") {
      var df = kind === "def";
      $("hint").textContent = df ? T.yourDef : T.yourTalk;
      var tk = typeRow(T.talkPh, function (v) { humanTalk(v, false); }, true);
      btn(T.say, function () { humanTalk(tk.input.value, false); }, true, tk.row);
      if (!df) btn(T.skipTalk, function () { humanTalk("", true); }, false, tk.row);
      return;
    }
    if (kind === "vote") {
      $("hint").textContent = S.pk ? T.voteRun : T.voteNow;
      var keys = document.createElement("div"), can = seq(count()).filter(canPick); keys.className = "two"; a.appendChild(keys);
      var list = can.map(function (j) {
        var k = twoKey(j + 1, shown(j), false, function () { if (judging) return; pick = j; PAD.sfx("tap"); chosen(); });
        k.setAttribute("data-v", "vote-" + j); keys.appendChild(k); return k;
      });
      var jab = typeRow(T.jabPh, castVote, true), cast = btn(T.voteKey, function () { castVote(jab.input.value); }, true, jab.row);
      var chosen = function () {
        list.forEach(function (k, n) { lit(k, can[n] === pick); });
        highlight(pick); cast.disabled = pick < 0;
        cast.textContent = pick < 0 ? T.voteKey : fmt(T.voteFor, { name: shown(pick) });
        $("hint").textContent = S.pk ? T.voteRun : T.voteNow; /* in place of what was wrong a moment ago */
      };
      chosen();
      return;
    }
    if (kind === "last") {
      $("hint").textContent = T.yourLast;
      var l = typeRow(T.lastPh, function (v) { humanLast(v, false); }, true);
      btn(T.say, function () { humanLast(l.input.value, false); }, true, l.row);
      btn(T.skipLast, function () { humanLast("", true); }, false, l.row);
      return;
    }
    if (kind === "paused") { setHint(T.paused); btn(T.cont, run, true); btn(T.menu, toMenu); return; }
    /* the end: the three ways on in one row, so the chat above keeps its height; 回顾 folds the result and the faces away
       and gives the whole screen to the game's words and thoughts. Export moved to the menu. */
    if (kind === "end") {
      if (posting) setHint(T.posting);
      var er = document.createElement("div"); er.className = "row end"; a.appendChild(er);
      var rev = $("table").classList.contains("review");
      if (S.mode === "replay") btn(T.replayAgain, function () { replay(RP.game); }, true, er);
      else btn(T.again, function () { begin(S.mode); }, true, er);
      btn(rev ? T.result : T.review, function () { $("table").classList.toggle("review"); showAction("end"); var b = $("log"); if (!$("table").classList.contains("review")) b.scrollTop = b.scrollHeight; }, false, er);
      btn(T.menu, toMenu, false, er);
    }
  }
  /* the whole game as JSON, for a look at why things went as they did: the state, the log with every thought, and the
     trace of each AI turn (no key: the runtime never gives one to the app) */
  /* the export holds the whole game: both words, the odd seats and every seat's conversation. In a game you play it waits
     until you are out or the game is over, like the marks and the thoughts on the screen (showWhy) */
  function canExport() { return typeof PAD.exportFile === "function" && S.mode !== "demo" && S.mode !== "replay" && showWhy(); }
  function exportGame() {
    if (!canExport()) return;
    var out = { app: "odd-word", version: VERSION, exported: new Date().toISOString(), game: S };
    out.game = {}; Object.keys(S).forEach(function (k) { if (k !== "marks") out.game[k] = S[k]; }); /* your marks are nobody else's */
    PAD.exportFile({ name: "odd-word-" + S.game + ".json", type: "application/json", data: JSON.stringify(out, null, 1) })
      .then(function (r) { if (r === "saved") { S.kept = 1; hold(); setHint(T.exported); } }, function () { setHint(T.exportFail); });
  }
  function highlight(i) {
    for (var k = 0; k < count(); k++) { var d = $("seat" + k); if (d) d.classList.toggle("talk", k === i); }
  }

  /* ---------- a game loaded back from its export, played again line by line like reading the script (the owner,
     2026-12-22: "导出的json应该可以载入复盘，像看剧本一样"). Nothing from the file is trusted: every field is copied over
     by type and range, text only ever goes in as text. Nothing is stored and no AI is called. ---------- */
  var RP = null;
  function loadGame() {
    if (typeof PAD.importFile !== "function") return;
    PAD.importFile({ accept: ["application/json", ".json"] }).then(function (f) {
      if (!f) return;
      var g = readExport(f.data);
      if (!g) { coverMsg = T.loadBad; PAD.sfx("err"); drawCover(); return; }
      replay(g);
    }, function () { coverMsg = T.loadBad; PAD.sfx("err"); drawCover(); });
  }
  function fileText(d) {
    var t = String(d || ""), c = t.indexOf(",");
    if (!/^data:/.test(t) || c < 0) return t;
    if (!/;base64/.test(t.slice(0, c))) return decodeURIComponent(t.slice(c + 1));
    var bin = atob(t.slice(c + 1)), u = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    return new TextDecoder("utf-8").decode(u);
  }
  var KINDS = ["sys", "desc", "talk", "def", "vote", "pk", "tie", "out", "odd", "last", "note", "post", "drop"];
  function readExport(data) {
    var o; try { o = JSON.parse(fileText(data)); } catch (e) { return null; }
    var g = o && o.game;
    if (!o || o.app !== "odd-word" || !g || !Array.isArray(g.seats) || !Array.isArray(g.log) || !Array.isArray(g.pair) || !Array.isArray(g.odd)) return null;
    var n = g.seats.length;
    if (n < 3 || n > 8 || g.pair.length !== 2) return null;
    function str(x, max) { return typeof x === "string" ? x.slice(0, max) : ""; }
    function seat(x) { x = +x; return x === Math.floor(x) && x >= 0 && x < n ? x : -1; }
    function nums(o) {
      if (!o || typeof o !== "object") return null;
      var out = {}, any = false;
      Object.keys(o).forEach(function (k) { var i = seat(k), v = +o[k]; if (i >= 0 && isFinite(v)) { out[i] = Math.max(0, Math.min(100, Math.round(v))); any = true; } });
      return any ? out : null;
    }
    var seats = g.seats.map(function (x) {
      x = x || {};
      var c = +x.card;
      return { name: str(x.name, 12) || "?", card: c === Math.floor(c) && c >= 0 && c < OW_CARDS.length ? c : 0, av: isFinite(+x.av) ? +x.av : 0,
        human: !!x.human, alive: true, line: "", lineName: str(x.lineName, 40), model: str(x.model, 80) };
    });
    var odd = g.odd.map(seat).filter(function (i) { return i >= 0; });
    if (!odd.length) return null;
    var log = [];
    g.log.forEach(function (e) {
      if (!e || KINDS.indexOf(e.k) < 0) return;
      var s = e.s === -1 ? -1 : seat(e.s);
      if (s < 0 && !(e.k === "sys" || e.k === "pk" || e.k === "tie")) return;
      var c = { r: Math.max(1, Math.min(99, Math.floor(+e.r) || 1)), k: e.k, s: s, t: str(e.t, 400) };
      if (e.k === "vote") { c.v = seat(e.v); if (c.v < 0) return; if (e.pk) c.pk = 1; }
      if (e.bot) c.bot = 1;
      if (e.why) c.why = str(e.why, 40);
      if (e.w) c.w = str(e.w, 800);
      if (e.near) c.near = str(e.near, 20);
      if (e.side === "odd" || e.side === "civ" || e.side === "unsure") c.side = e.side;
      if (e.k === "drop") c.of = e.of === "vote" ? "vote" : "talk";
      var sus = nums(e.sus); if (sus) c.sus = sus;
      if (e.sent > 1) c.sent = Math.min(9, Math.floor(+e.sent) || 2);
      log.push(c);
    });
    if (!log.length) return null;
    return { lang: g.lang === "en" ? "en" : "zh", pair: [str(g.pair[0], 20), str(g.pair[1], 20)], odd: odd, seats: seats, log: log,
      winner: g.winner === "spy" ? "spy" : g.winner === "civ" ? "civ" : null };
  }
  function replay(g) {
    stopReplay();
    S = { v: 1, lang: g.lang, game: "replay", mode: "replay", pair: g.pair.slice(), odd: g.odd.slice(), round: 1, phase: "replay",
      seats: g.seats.map(function (x) { var c = {}; for (var k in x) c[k] = x[k]; return c; }), log: [], votes: {}, winner: g.winner };
    RP = { game: g, log: g.log, at: 0, paused: false, timer: null, held: false };
    running = false; pick = -1; reading = null; gate = null; lastDone = null; coverMsg = "";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    $("table").classList.remove("review"); closeSheet(); hold();
    screen("table"); drawSeats(); drawLog(); PAD.sfx("ok");
    replayNext();
  }
  function stopReplay() { if (RP) { clearTimeout(RP.timer); RP.paused = true; } }
  /* one line of the script: who went out goes grey, the round moves on */
  function replayLine(e) {
    if (e.r) S.round = e.r;
    if ((e.k === "out" || e.k === "odd") && S.seats[e.s]) { S.seats[e.s].alive = false; S.seats[e.s].outAt = e.r; }
    S.log.push(e);
  }
  /* time to read a line: about six characters a second in Chinese, a little more for the thoughts under it */
  function readMs(e) { var n = (e.t || "").length + (e.w || "").length / 2; return Math.max(900, Math.min(5000, 600 + n * (LANG === "en" ? 40 : 160))); }
  function replayNext() {
    if (!RP || RP.paused || S.mode !== "replay") return;
    if (!follow || settle || whoAt !== null) { RP.held = true; return; } /* the reader is further up: it goes on once they are back at the end */
    if (RP.at >= RP.log.length) return replayEnd();
    var e = RP.log[RP.at++];
    replayLine(e); drawSeats(); drawLog();
    showAction("replay");
    if (e.s >= 0) highlight(e.s);
    RP.timer = setTimeout(replayNext, readMs(e));
  }
  function replayEnd() {
    RP.paused = true; S.phase = "over";
    $("result").textContent = S.winner ? resultLine() : "";
    $("words").textContent = fmt(T.words, { c: S.pair[0], s: S.pair[1] });
    drawSeats(); drawLog(); showAction("end");
  }

  /* ---------- the screens ---------- */
  function screen(id) {
    closeWho(); whoLast = null;
    ["menu", "setup", "table", "stats", "linesPage", "rulesPage"].forEach(function (s) { $(s).hidden = s !== id; });
    if (id !== "menu" && cover) { cover.destroy(); cover = null; }
    menuRows();
  }
  /* the table's 菜单 key lies in the runtime's ⋯ menu (PAD.menu, runtime 1.22.20; the owner, 2026-12-26), and the rules in its
     说明: the bar over the seats is a line of text instead of a row of keys. An older runtime keeps the key. The ◂ opens the
     app's own sheet either way. */
  var MENU = typeof PAD.menu === "function", rowsNow = "[]";
  function menuRows() {
    if (!MENU) return;
    var rows = [];
    if (S && !$("table").hidden) {
      if (canExport()) rows.push({ id: "export", text: T.exportShort });
      rows.push({ id: "home", text: T.homeOver });
    }
    var s = JSON.stringify(rows);
    if (s !== rowsNow) { rowsNow = s; PAD.menu(rows); }
  }
  function showMenu() { screen("menu"); refresh(); }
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
  /* one of a few, side by side: what is chosen is seen without opening anything (the owner never saw Werewolf's level while
     it was a thin row, 2026-12-24) */
  function seg(box, title, names, sel, note, choose) {
    var r = document.createElement("div"); r.className = "setrow";
    var h = document.createElement("b"); h.textContent = title; r.appendChild(h);
    var g = document.createElement("div"); g.className = "seg"; r.appendChild(g);
    names.forEach(function (n, k) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = n; b.className = k === sel ? "primary" : "";
      b.setAttribute("aria-pressed", k === sel ? "true" : "false");
      b.addEventListener("click", function () { PAD.sfx("tap"); choose(k); keepSetup(); showSetup(); });
      g.appendChild(b);
    });
    if (note) { var p = document.createElement("p"); p.className = "line"; p.textContent = note; r.appendChild(p); }
    box.appendChild(r);
  }
  function showSetup() {
    if (!setup) setup = { v: 1, ai: [] };
    for (var k = 0; k < N_SEATS; k++) if (!setup.ai[k]) setup.ai[k] = { card: "" };
    if (nameBox) setup.me = myName(nameBox.value);
    var cardOpts = [["", T.randomCard]].concat(OW_CARDS.map(function (c, i) { return [String(i), c.label[LANG]]; }));
    var box = $("setRows"), size = sizes(setup), lv = levelOf(setup); box.textContent = "";
    seg(box, T.levelH, T.levels, lv, T.levelNotes[lv], function (k) { setup.level = k; delete setup.deep; });
    seg(box, T.oddH, [T.oneOdd, T.twoOdd], size.k - 1, "", function (k) { setup.k = k + 1; });
    nameBox = null;
    if (setMode === "play") {
      var mine = document.createElement("div"); mine.className = "setrow";
      var mh = document.createElement("b"); mh.textContent = T.myName; mine.appendChild(mh);
      var inp = nameBox = document.createElement("input"); inp.type = "text"; inp.id = "myName"; inp.maxLength = 10;
      inp.placeholder = T.myNamePh; inp.value = setup.me || "";
      inp.addEventListener("change", function () { setup.me = myName(inp.value); inp.value = setup.me; keepSetup(); });
      mine.appendChild(inp); box.appendChild(mine);
    }
    for (k = 0; k < aiSeats(); k++) (function (k) {
      var a = setup.ai[k], row = document.createElement("div"); row.className = "setrow";
      var h = document.createElement("b"); h.textContent = fmt(T.aiN, { n: k + 1 }); row.appendChild(h);
      row.appendChild(select(cardOpts, a.card === "" ? "" : String(a.card), function (v) { a.card = v === "" ? "" : +v; keepSetup(); }));
      box.appendChild(row);
    })(k);
    $("setTitle").textContent = setMode === "play" ? T.setPlay : T.setWatch;
    $("setNote").textContent = T.setLevels;
    /* the start key says what it starts and what that costs (tools/odd-word-ai.mjs) */
    var go = $("go"); go.textContent = T.go;
    go.appendChild(small("goes", fmt(T.goWith, { l: T.levels[lv], k: size.k === 2 ? T.twoOdd : T.oneOdd, t: T.costs[lv] })));
    /* the undercovers may sit on a line of their own */
    var kinds = setup.lv || {}, def = lines.filter(function (l) { return l.def; })[0] || lines[0], at = [];
    for (k = 0; def && k < size.n; k++) at.push(lineById(k < size.k ? kinds.odd : kinds.civ) || def);
    var c = costAhead(at, T.costs[lv] * (LANG === "en" ? 1000 : 10000), lv === 2 ? 0.15 : 0.05);
    if (c) go.appendChild(small("goes", c));
    screen("setup");
  }
  var nameBox = null;
  function keepSetup() { try { PAD.save("setup", setup); } catch (e) {} }
  function randomCards() { setup.ai.forEach(function (a) { a.card = ""; }); keepSetup(); showSetup(); PAD.sfx("tap"); }
  function begin(mode) {
    if (mode !== "demo" && aiState !== "ready") { PAD.sfx("err"); return; }
    if (mode === "play" && nameBox && setup) { setup.me = myName(nameBox.value); keepSetup(); }
    halt();
    S = newGame(mode, mode === "demo" ? OW_DEMO_STATE[LANG] : null, setup); pick = -1; lastDone = null;
    if (mode === "demo") S.game = "demo";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    $("table").classList.remove("review"); closeSheet(); hold();
    screen("table"); drawLog(); PAD.sfx("ok"); run();
  }
  function resume() {
    if (!saved) return;
    S = saved; saved = null; pick = -1; lastDone = null;
    if (S.mode !== "demo" && aiState !== "ready") { S = null; PAD.sfx("err"); refresh(); return; }
    $("table").classList.remove("review"); closeSheet(); hold();
    screen("table"); drawLog(); run();
  }
  /* HOME leaves only when held (the runtime's own rule, SPEC.md 6.10) as long as there is a table on the screen. Until 0.17 it let go
     once a finished game was exported, and never held in a replay or the recording; but that is when one sits reading what the AI
     thought, and a brush of HOME closed it all (the owner, 2026-12-25). The menu and its pages lose nothing. */
  var held = null;
  function hold() {
    if (typeof PAD.guard !== "function") return;
    var t = !S ? null : free() ? T.guardShow : S.phase !== "over" ? T.guard : S.kept ? T.guardKept : T.guardEnd;
    if (t !== held) { held = t; PAD.guard(t); }
  }
  /* 说明 in the runtime's menu: the rules, over the table or on their page */
  function openHelp() {
    if (!$("table").hidden) openSheet(true); else if ($("rulesPage").hidden) screen("rulesPage");
  }
  /* the menu over the table: resume, the rules, the export, the main menu; the game goes on underneath. help: the rules alone */
  function openSheet(help) {
    if (!S) return;
    var box = $("sheetBtns"); box.textContent = ""; $("sheetRules").hidden = true;
    var over = S.phase === "over";
    $("sheetTitle").textContent = T.sheetTitle + (S.mode === "play" || S.mode === "watch" ? " · " + fmt(T.levelNow, { l: T.levels[S.level] }) : "");
    function item(label, fn, primary) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label; if (primary) b.className = "primary";
      b.addEventListener("click", fn); box.appendChild(b); return b;
    }
    item(T.resumeGame, closeSheet, true);
    if (help === true) {
      $("sheetTitle").textContent = T.rules; $("sheetRules").textContent = T.rulesText; $("sheetRules").hidden = false;
      $("sheet").hidden = false; PAD.sfx("tap"); return;
    }
    item(T.rules, function () { var r = $("sheetRules"); r.textContent = T.rulesText; r.hidden = !r.hidden; });
    if (canExport()) item(T.exportJson, function () { closeSheet(); exportGame(); });
    item(over || free() ? T.homeOver : T.homeKept, function () { closeSheet(); toMenu(); });
    $("sheet").hidden = false; PAD.sfx("tap");
  }
  function closeSheet() { $("sheet").hidden = true; }
  function sheetOpen() { return !$("sheet").hidden; }
  function toMenu() {
    closeSheet(); halt();
    /* a recording or a replay leaves a saved half game alone */
    if (free()) { if (S.mode === "replay") stopReplay(); S = null; hold(); screen("menu"); refresh(); return; }
    if (S && S.phase !== "over") { saved = S; store(); } else { PAD.remove("game"); saved = null; }
    S = null; hold();
    screen("menu"); refresh();
  }
  function showStats() {
    var box = $("benchList"); box.textContent = "";
    var rows = OW_BENCH.rows(bench);
    $("benchNote").textContent = fmt(T.benchNote, { n: OW_BENCH.ENOUGH });
    if (!rows.length) { var e = document.createElement("p"); e.className = "line"; e.textContent = T.benchNone; box.appendChild(e); }
    rows.forEach(function (r) {
      var d = document.createElement("div"); d.className = "bench";
      var h = document.createElement("b"); h.textContent = r.name + " · " + r.model + (r.level == null ? "" : " · " + T.levels[r.level]); d.appendChild(h);
      var p = function (t) { var x = document.createElement("p"); x.className = "line"; x.textContent = t; d.appendChild(x); };
      p(fmt(T.benchGames, { n: r.games }) + (r.enough ? "" : " " + T.benchFew));
      p(fmt(T.benchRoles, { sn: r.spy.n, sw: r.spy.won, cn: r.civ.n, cw: r.civ.won }));
      p(fmt(T.benchHit, { hit: r.hit == null ? "-" : r.hit + "%", bot: r.bot == null ? "-" : r.bot + "%", tok: r.tok }));
      box.appendChild(d);
    });
    $("benchClear").hidden = !rows.length;
    screen("stats");
  }
  /* the two levels on the menu: the line the table plays on and the line the odd ones play on; one line means no choice */
  function drawLevels() {
    var box = $("levels"); box.textContent = "";
    $("linesNote").textContent = aiState === "ready" && lines.length < 2 ? T.linesOne : "";
    /* the lines live in the handheld's Settings: one button there, with or without a line yet */
    var go = $("toAiSettings"); go.hidden = !(PAD.ai && typeof PAD.ai.openSettings === "function"); go.textContent = T.toAiSettings;
    if (aiState !== "ready" || lines.length < 2) { box.hidden = true; return; }
    box.hidden = false;
    if (!setup) setup = { v: 1, ai: [] };
    var lv = setup.lv = setup.lv || { civ: "", odd: "" };
    ["civ", "odd"].forEach(function (k) { if (lv[k] && !lineById(lv[k])) lv[k] = ""; });
    var def = lines.filter(function (l) { return l.def; })[0] || lines[0];
    var opts = [["", fmt(T.defLine, { name: def.name + " · " + def.model })]].concat(lines.map(function (l) { return [l.id, l.name + " · " + l.model]; }));
    [["civ", T.lvCiv], ["odd", T.lvOdd]].forEach(function (x) {
      var row = document.createElement("div"); row.className = "setrow";
      var h = document.createElement("b"); h.textContent = x[1]; row.appendChild(h);
      row.appendChild(select(opts, lv[x[0]], function (v) { lv[x[0]] = v; keepSetup(); }));
      box.appendChild(row);
    });
    var n = document.createElement("p"); n.className = "line"; n.textContent = T.lvNote; box.appendChild(n);
  }
  /* the main menu: the cover framed on paper and the choices as a row of buttons under it (lo-title's card), like most
     of the store; what needs words of its own (the AI lines' two levels, the rules) has a page of its own */
  var cover = null, coverActs = [], coverMsg = "";
  function lockWhy() { return T.lock[aiState] || T.lock.nokey; }
  function drawCover() {
    if ($("menu").hidden) return;
    var ready = aiState === "ready", items = [], acts = [];
    function add(label, act, more) { var it = { label: label }; for (var k in more || {}) it[k] = more[k]; items.push(it); acts.push(act); }
    if (saved && saved.phase !== "over") add(T.mResume, "resume", { status: fmt(T.resumeAt, { n: saved.round }) });
    /* no line yet (or this app's AI off, or the budget spent): the way to fix it comes first, one tap to the handheld's
       own Settings -> AI line page (the owner, 2026-12-22: a first start could not find where to set it up) */
    if (canSetUp()) add(T.mSetup, "setup", { status: T.setupNote });
    /* with no line, what can be done now comes first: setting one up, then the recording */
    if (!ready) add(T.mDemo, "demo", { status: T.demoNote });
    add(T.mPlay, "play", ready ? null : { locked: true, reason: lockWhy() });
    add(T.mWatch, "watch", ready ? null : { locked: true, reason: lockWhy() });
    if (ready) add(T.mDemo, "demo", { status: T.demoNote });
    if (typeof PAD.importFile === "function") add(T.mLoad, "load", { status: T.loadNote });
    add(T.mLines, "lines");
    add(T.mBench, "bench");
    add(T.mRules, "rules");
    coverActs = acts;
    $("cover").setAttribute("data-acts", acts.join(" ")); /* what each place in the menu does, for tests and a reader */
    var index = 0;
    var note = coverMsg || (ready ? fmt(T.readyShort, { left: coverLeft }) : lockWhy());
    if (cover) { cover.set({ items: items, index: Math.min(cover.index(), items.length - 1), note: note }); return; }
    cover = LoTitle.mount($("cover"), {
      layout: "card", menu: "buttons", art: OW_COVER,
      title: { text: T.title, x: 5, y: 4, scale: 2 },
      items: items, index: index, note: note, hint: T.pickHint,
      onMove: function () { PAD.sfx("move"); },
      onLocked: function () { PAD.sfx("err"); },
      onPick: function (i) { pickMenu(coverActs[i]); }
    });
  }
  function canSetUp() {
    return PAD.ai && typeof PAD.ai.openSettings === "function" && (aiState === "nokey" || aiState === "off" || aiState === "over");
  }
  function openAiSettings() { if (PAD.ai && typeof PAD.ai.openSettings === "function") { PAD.sfx("tap"); PAD.ai.openSettings(); } }
  function pickMenu(act) {
    coverMsg = "";
    if (act === "resume") resume();
    else if (act === "play" || act === "watch" || act === "demo") start(act);
    else if (act === "lines") { screen("linesPage"); drawLevels(); PAD.sfx("tap"); }
    else if (act === "bench") showStats();
    else if (act === "load") loadGame();
    else if (act === "setup") openAiSettings();
    else if (act === "rules") { screen("rulesPage"); PAD.sfx("tap"); }
  }
  var coverLeft = 0;
  function refresh() {
    LoAgents.status().then(function (s) {
      aiState = s.state; coverLeft = s.left ? s.left.day : 0;
      $("state").textContent = s.state === "ready" ? fmt(T.ready, { left: coverLeft }) : T[s.state] || T.nokey;
      if (s.state === "ready" && PAD.ai && PAD.ai.lines) PAD.ai.lines().then(function (ls) { lines = ls || []; drawLevels(); }, function () { lines = []; drawLevels(); });
      else drawLevels();
      drawCover();
    });
  }

  document.documentElement.lang = LANG;
  $("note").textContent = T.aiNote; $("linesTitle").textContent = T.mLines; $("linesBack").textContent = T.back; $("rulesBack").textContent = T.back;
  $("setBack").textContent = T.back; $("randCards").textContent = T.randCards;
  $("benchTitle").textContent = T.bench; $("benchBack").textContent = T.back; $("benchClear").textContent = T.benchClear;
  $("rulesH").textContent = T.rules; $("rulesP").textContent = T.rulesText; $("stop").textContent = T.stop; $("sheetTitle").textContent = T.sheetTitle;
  $("go").addEventListener("click", function () { begin(setMode); });
  $("setBack").addEventListener("click", showMenu);
  $("linesBack").addEventListener("click", showMenu);
  $("rulesBack").addEventListener("click", showMenu);
  $("toAiSettings").addEventListener("click", openAiSettings);
  $("randCards").addEventListener("click", randomCards);
  $("benchBack").addEventListener("click", showMenu);
  $("benchClear").addEventListener("click", function () {
    if ($("benchClear").getAttribute("data-sure") !== "1") { $("benchClear").setAttribute("data-sure", "1"); $("benchClear").textContent = T.benchSure; return; }
    bench = OW_BENCH.empty(); PAD.remove("bench"); $("benchClear").setAttribute("data-sure", "0"); $("benchClear").textContent = T.benchClear; showStats();
  });
  $("log").addEventListener("click", readOn);
  $("hint").addEventListener("click", readOn);
  $("log").addEventListener("scroll", scrolled);
  $("more").addEventListener("click", function () { PAD.sfx("tap"); pageBy(1); });
  $("more").setAttribute("aria-label", T.readDown);
  $("whoBack").textContent = T.back; $("whoBack").addEventListener("click", function () { PAD.sfx("tap"); closeWho(); });
  $("seats").addEventListener("pointerdown", function () { touching = true; });
  ["pointerup", "pointercancel"].forEach(function (k) { window.addEventListener(k, touchEnd); });
  window.addEventListener("resize", function () { if (follow) toEnd(); if (whoAt !== null) placeWho(); }); /* the keyboard, or a turned phone */
  $("stop").addEventListener("click", function () { if (sheetOpen()) closeSheet(); else openSheet(); });
  $("stop").hidden = MENU;
  PAD.on("help", openHelp);
  PAD.on("menu", function (m) {
    if ($("table").hidden) return;
    if (m.id === "export") { closeSheet(); exportGame(); }
    else if (m.id === "home") { PAD.sfx("tap"); toMenu(); }
  });
  PAD.on("press", function (b) {
    if (cover && !$("menu").hidden) { cover.press(b); return; }
    if (!S || $("table").hidden) return;
    var f = document.activeElement, n = b === "up" ? -1 : b === "down" ? 1 : 0;
    if (sheetOpen()) { if (b === "b") closeSheet(); }
    else if (whoAt !== null) {
      if (b === "b") closeWho();
      else if (b === "left" || b === "right") whoKey(b === "left" ? -1 : 1);
      else if (n) $("whoLog").scrollTop += n * 120;
      else if (b === "a") { var ms = marksFor(whoAt); if (ms.length) setMark(whoAt, ms[ms.indexOf(markOf(whoAt)) + 1]); } /* one mark after another, then none */
    }
    else if (f && f.tagName === "INPUT") return;
    else if (n) pageBy(n);
    else if (b === "a") readOn();
    else if (b === "left" || b === "right") whoKey(0);
  });
  PAD.on("back", function () {
    if (!$("table").hidden) { if (sheetOpen()) closeSheet(); else if (whoAt !== null) closeWho(); else openSheet(); }
    else if ($("menu").hidden) showMenu();
    else PAD.exit();
  });
  PAD.load("setup").then(function (x) { if (x && x.v === 1 && Array.isArray(x.ai)) setup = x; }, function () {});
  PAD.load("bench").then(function (x) { bench = OW_BENCH.load(x); }, function () {});
  PAD.load("game").then(function (g) {
    if (g && g.v === 1 && g.mode !== "demo" && g.phase !== "over" && g.lang === LANG && Array.isArray(g.seats) && g.seats.length === N_SEATS) saved = upgrade(g);
    refresh();
  }, function () { refresh(); });
  screen("menu");
})();
