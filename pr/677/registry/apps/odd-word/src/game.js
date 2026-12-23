/* Odd Word (谁是卧底): the game. MIT.
 *
 * Six seats. In "play" you hold one, five are AI; in "watch" all six are AI and the words and the odd seat are shown;
 * "demo" is a recorded watch game played back for free (src/demo.js). The engine decides everything: whose turn it is,
 * what is a legal clue (one line of 5 to 25 characters or 3 to 15 English words, never the word itself), who is out, who wins. A model only
 * proposes a clue or a vote through LoAgents.ask; a clue that breaks a rule is sent back once, then a rule bot speaks.
 * A seat never learns another's word, and nobody (the AI included) is told whether they hold the odd word.
 *
 * The state is saved after every step (PAD.save "game"), so a call stopped by HOME or a locked phone is asked again
 * from where it stopped. Each round is clues, a discussion, then a vote. Cost: about 25 calls a round with six AI; a played
 * four-round game took about 340 thousand tokens before 0.15.1 kept only short tags of the questions in the history, a long
 * one with ties can pass a million (SPEC.md 6.12, decisions.md sections 118 and 119).
 */
(function () {
  "use strict";
  var LANG = PAD.lang === "en" ? "en" : "zh", T = OW_TEXT[LANG], MAX_JAB = 20, MAX_LAST = 24, MAX_WHY = 60;
  /* a clue: 5 to 25 characters, or 3 to 15 words in English; a view in the discussion a little longer */
  var CLUE = LANG === "en" ? { min: 3, max: 15, chars: 100 } : { min: 5, max: 25, chars: 25 };
  var MAX_CLUE = CLUE.chars, MAX_TALK = LANG === "en" ? 90 : 30, MAX_NOTE = LANG === "en" ? 400 : 200, MAX_POST = LANG === "en" ? 160 : 60;
  var N_SEATS = 6, MAX_ROUNDS = 8;
  var S = null, running = false, live = null, aiState = "none", saved = null;
  var lines = [], setup = null, setMode = "watch", bench = OW_BENCH.empty(), pick = -1;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  var rnd = function (n) { return Math.floor(Math.random() * n); };
  function seq(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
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
      seats: seats, round: 1, phase: "desc", start: rnd(N), turn: 0, log: [], votes: {}, winner: null, deep: !(set && set.deep === false),
      refLine: refLine ? refLine.id : "" };
  }
  /* a game saved by 0.2.0 or the recorded one: one odd seat in spy */
  function upgrade(g) { if (g && !Array.isArray(g.odd) && typeof g.spy === "number") { g.odd = [g.spy]; delete g.spy; } return g; }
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
    S.log.push(e); drawLog(); return e;
  }
  function spend(i, r) { var u = r && r.usage; if (u) S.seats[i].tok = (S.seats[i].tok || 0) + (u["in"] || 0) + (u.out || 0); }
  function store() { if (S && S.mode === "replay") return; try { PAD.save("game", S); } catch (e) {} }

  /* ---------- the prompts ----------
     Each AI seat keeps one conversation for the whole game, only ever added to (LoAgents.memory): the system message (the
     rules, its card and its word) never changes, every turn adds one user message (what happened since its last turn,
     where the table stands, the question) and its own answer, thought included. So it sees every round and everything it
     thought, and a provider's prefix cache can reuse all of it from the turn before. Only the newest message carries the
     full question and the JSON to answer with; the history keeps a short tag instead. A turn a rule bot played is not
     added: those events come again with the next turn, the bot's line marked as played for it. */
  function rules() {
    var N = count(), K = S.odd.length, odd = K === 1
      ? "One player, the undercover, got a different but related word and does not know it. "
      : "Two players, the undercovers, both got the same different but related word, and neither knows it. ";
    return "You are a player in the party game Who Is the Undercover. " + N + " players sit at a table, seats 1 to " + N + ". Each got a " +
      "secret word. " + (N - K) + " share the same word. " + odd +
      "Each round has three parts. CLUES: every player still in, in turn, gives one clue about their own word (" +
      (LANG === "en" ? "3 to 15 words" : "5 to 25 characters") + "): no saying the word, no sound-alikes, no splitting it into " +
      "parts or translating it, and nothing unrelated just to hide. DISCUSSION: everyone says one short view on the clues. " +
      "VOTE: everyone votes for who they think holds the undercover word, all at once; most votes is out, and only whether they " +
      "held the undercover word is told, never the word. On a tie the tied players each say one more line, then everyone still in " +
      "votes again between them; a second tie means nobody is out. The others win when every undercover is voted out; " +
      "the undercover side wins as soon as " + (K === 1 ? "the undercover is" : "the undercovers still in are") + " as many as the " +
      "others (" + (K === 1 ? "one against one" : "two against two") + "). At most " + MAX_ROUNDS + " rounds: an undercover " +
      "still in after round " + MAX_ROUNDS + " wins for the undercover side. You are not told whether you are " +
      (K === 1 ? "the undercover" : "an undercover") + ".\n\n" +
      "YOUR GOAL. Compare everyone's clues with your word and decide which side you are on, again every round.\n" +
      "- If most clues fit your word, you hold the common word: hunt the " + (K === 1 ? "undercover" : "undercovers") + ". Name who you " +
      "suspect and why, push the table to vote them out, and speak up even if nobody agrees yet.\n" +
      "- If most clues do not fit your word, you are probably an undercover: hide. Give clues that could fit the others' word too, " +
      "and steer the votes onto someone else.\n" +
      "- Judge your side honestly. The two words are close, so the others' clues will always sound near your word; what " +
      "counts is whether they fit your word itself or a word right next to it. Several clues about a neighbour of your " +
      "word (a violin when you hold a cello) mean you are the undercover.\n" +
      "- A clue must be true of your word but must not name the one thing only your word has (for a cello: played sitting, " +
      "held between the knees). A clue that pins your word down gives you away if you are an undercover, and tells the undercover your word " +
      "if you are not. Above all in round 1, before you know your side, say something its close neighbour shares too. " +
      "Before each clue, name to yourself the word you think is next to yours and check the clue fits that word as well.\n" +
      "- In the clue part give only your clue; keep doubts and accusations for the discussion.\n" +
      /* the count, said as a rule of its own: with the count only in the setup line, models playing a one-undercover game
         still accused two players of teaming up (owner, 2026-12-22) */
      (K === 1 ? "- There is exactly ONE undercover in this game. Nobody has a partner or a team: never say two players are " +
        "working together, teaming up or covering for each other. Several players agreeing is normal, because " + (N - 1) +
        " of you share the common word; when two players both look suspicious, at most one of them is the undercover.\n"
        : "- There are exactly TWO undercovers in this game, and they hold the same word. If you think you are an undercover, " +
        "the other player whose clues fit your word is likely your partner: cover for them quietly, never vote for them, " +
        "and don't make it obvious.\n") +
      "- When you suspect, accuse, defend or jab at someone, call them by their name (you may add the seat number), so " +
      "everyone at the table, the person too, knows who you mean.\n" +
      "- Every clue must add something new: never repeat a clue, yours or anyone's, or a reason you gave before.\n" +
      "- In the discussion, react to what was said: point at the clue that does not fit, ask someone about it, answer " +
      "an accusation, or back someone up. One view, said plainly.\n" +
      "- Keep a suspicion score for every other player still in, 0 (surely the common word) to 100 (surely an undercover), and " +
      "give it with every answer in \"sus\". Change it when something new comes up and let it guide what you say and how " +
      "you vote; you may be wrong, and you may change your mind.\n" +
      "- When something new happens (someone is out and their word is told, someone changes their vote, someone calls for a " +
      "vote), say in your thought whether you change your mind or keep it, and why.\n\n" +
      "Never say your word, or any part of it (" + (LANG === "en" ? "any of its words" : "any two of its characters in a row") +
      "), in any line. Keep it friendly: no swearing, no insults about people. Before you answer, write one short " +
      "private thought in \"think\" (at most " + MAX_WHY + " characters): what you believe now and why. Nobody at the table " +
      "sees it; it is shown after the game. Write everything, the thought included, in " + (LANG === "en" ? "English" : "simplified Chinese") + ".";
  }
  function persona(i) {
    var c = OW_CARDS[S.seats[i].card];
    return "You are seat " + (i + 1) + ", named " + S.seats[i].name + ". " + c.description + " " + c.personality +
      " A line in your manner: " + c.mes_example;
  }
  /* who sits where: the same all game, so it stays in the part of the prompt that never changes */
  function table() {
    return "THE TABLE: " + S.seats.map(function (s, j) { return "seat " + (j + 1) + " " + LoAgents.quote(s.name, 12); }).join(", ") + ".";
  }
  function system(i) { return rules() + "\n\n" + table() + "\n\n" + persona(i) + "\n\nYOUR WORD: " + wordOf(i) + "."; }
  /* where the table stands, said plainly each turn: who is in, who is out and what they held, last round's votes */
  function situation() {
    var inn = alive().map(function (j) { return j + 1; }).join(", ");
    var out = S.log.filter(function (e) { return e.k === "out" || e.k === "odd"; }).map(function (e) {
      return "seat " + (e.s + 1) + " (" + (e.k === "odd" ? "undercover word" : "common word") + ")";
    });
    return "Round " + S.round + " of " + MAX_ROUNDS + ". Still in: seats " + inn + "." +
      (out.length ? " Out: " + out.join(", ") + "." : "") +
      " Undercovers in this game: " + S.odd.length + ", still in: " + oddAlive() + ".";
  }
  /* one log entry as seat i reads it; null for its own AI turns, which are already in its conversation */
  function eventLine(e, i) {
    var mine = e.s === i, who = e.s < 0 ? "" : mine ? "You (seat " + (i + 1) + ")" : "Seat " + (e.s + 1) + " (" + S.seats[e.s].name + ")";
    if (mine && (e.k === "desc" || e.k === "vote" || e.k === "last" || e.k === "talk" || e.k === "def") && !e.bot) return null;
    var forYou = mine && e.bot ? " (you ran out of time; the game played this for you)" : "";
    if (e.k === "note") return null;
    if (e.k === "sys") return "-- " + e.t + " --";
    if (e.k === "desc") return who + " clue: " + LoAgents.quote(e.t, 110) + forYou;
    if (e.k === "talk") return who + " said in the discussion: " + LoAgents.quote(e.t, 100) + forYou;
    if (e.k === "def") return who + " (tied) said: " + LoAgents.quote(e.t, 100) + forYou;
    if (e.k === "vote") return who + (e.pk ? " (runoff)" : "") + " voted seat " + (e.v + 1) + (e.t ? ": " + LoAgents.quote(e.t, 40) : "") + forYou;
    if (e.k === "pk") return "A tie between seats " + e.c.map(function (j) { return j + 1; }).join(" and ") + ": each of them says one more line, then everyone votes again between them.";
    if (e.k === "out") return who + " was voted out and had the common word.";
    if (e.k === "odd") return who + " was voted out and had the undercover word.";
    if (e.k === "tie") return "A tie again: nobody is out this round.";
    if (e.k === "last") return who + " last words: " + LoAgents.quote(e.t, 40) + forYou;
    return null;
  }
  /* one seat's memory (LoAgents.memory, lo-agents 0.2.0): the history keeps the events and a short tag for each answered
     turn, the full question only goes into the newest message, and a long game folds its older rounds into a short record
     after the system message (recap below) instead of dropping them */
  function convo(i) {
    if (!S.conv) S.conv = {};
    if (!S.conv[i]) S.conv[i] = {};
    return LoAgents.memory(S.conv[i], {
      system: function () { return system(i); },
      events: function (from, to) {
        var ev = [];
        for (var k = from; k < to; k++) { var t = eventLine(S.log[k], i); if (t) ev.push(t); }
        return ev;
      },
      recap: function (to) { return recap(i, to); }
    });
  }
  /* the rounds a seat's memory folded away, written short from the log: every clue, view and vote, who went out, and this
     seat's own lines with what it thought then (its thought as the log kept it) */
  function recap(i, to) {
    var out = [];
    for (var k = 0; k < to && k < S.log.length; k++) {
      var e = S.log[k], t = null, w = e.w ? " (you thought: " + LoAgents.quote(e.w, MAX_NOTE) + ")" : "";
      if (e.s === i && !e.bot && (e.k === "desc" || e.k === "talk" || e.k === "def" || e.k === "vote" || e.k === "last")) {
        t = (e.k === "desc" ? "You clue: " + LoAgents.quote(e.t, 110)
          : e.k === "vote" ? "You voted seat " + (e.v + 1) + (e.t ? ": " + LoAgents.quote(e.t, 40) : "")
          : e.k === "last" ? "Your last words: " + LoAgents.quote(e.t, 40)
          : "You said: " + LoAgents.quote(e.t, 100)) + w;
      } else if (e.k === "note") t = e.s === i && e.w ? "Your private read: " + LoAgents.quote(e.w, MAX_NOTE) : null;
      else t = eventLine(e, i);
      if (t) out.push(t);
    }
    return out.length ? "EARLIER ROUNDS, IN SHORT (your own answers from then are summed up here):\n" + out.join("\n") : "";
  }
  /* the messages for seat i's turn; keep() adds the turn to its memory once the AI itself answered it. tag is what the
     history keeps in place of the question ("Round 2, your clue.") */
  function turn(i, question, answer, tag) {
    return convo(i).turn({ now: S.log.length, round: S.round, question: situation() + " " + question, answer: answer,
      tag: "Round " + S.round + ", " + tag + "." });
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
  function thought(j) { return String((j && j.think) || "").replace(/[\r\n]+/g, " ").trim().slice(0, MAX_WHY); }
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
    if (judging) return;
    if (!t || S.mode !== "play" || !PAD.ai) { go(); return; }
    judging = true; $("hint").textContent = T.refWait;
    var game = S.game;
    referee(kind, t).then(function (rule) {
      judging = false;
      if (!running || !S || S.game !== game) return;
      if (rule && rule !== "ok" && T.ref[rule]) { $("hint").textContent = T.ref[rule]; PAD.sfx("err"); return; }
      go();
    });
  }
  /* a clue said before, by anyone, is sent back: the same words again tell the table nothing */
  function said(t) {
    var key = function (x) { return String(x).replace(/[\s,.!?;:，。！？；：、"'「」“”]/g, "").toLowerCase(); }, k = key(t);
    return S.log.some(function (e) { return e.k === "desc" && key(e.t) === k; });
  }

  /* every agent turn goes through here: the trace keeps what happened (line, answer, why a rule bot played, time,
     tokens) for the exported game, and the turn is added to the seat's conversation once answered */
  var TRACE_MAX = 200;
  function agentAsk(i, o, tn) {
    var t0 = Date.now(), sent = 1, own = o.onRetry;
    o.messages = tn.messages;
    o.onRetry = function (t) { sent = t.n; if (own) own(t); };
    var p = LoAgents.ask(o);
    var q = p.then(function (r) { tn.keep(r); trace(o, r, Date.now() - t0, sent); return r; });
    q.stop = p.stop;
    return q;
  }
  function trace(o, r, ms, sent) {
    if (!S.trace) S.trace = [];
    if (S.trace.length >= TRACE_MAX) return;
    var u = r.usage || {}, e = { who: o.who, line: o.line || "", via: r.via, tries: r.tries, ms: ms,
      "in": u["in"] || 0, out: u.out || 0, cached: u.cached || 0, text: String(r.text || "").slice(0, 200) };
    if (r.why) e.why = r.why;
    if (sent > 1) e.sent = sent;
    S.trace.push(e);
  }
  function askClue(i) {
    var tn = turn(i, "Your clue for round " + S.round + ": one sentence, " + (LANG === "en" ? "3 to 15 words" : "5 to 25 characters") +
      ", something nobody has said yet. First write in \"near\" your best guess of the word next to yours (the one the " +
      "other side holds), then give a clue that is true of BOTH your word and that guess. If it is only true of yours, it " +
      "gives you away: pick another.", '{"think": "...", "near": "...", ' + susAnswer(i) + ', "say": "..."}', "your clue");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".d" + S.round, max: 300,
      onText: function (piece, all) { var m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(all); if (m) liveLine(i, m[1]); },
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = clean(j && j.say);
        var len = clueLen(t);
        var bad = LoAgents.checkLine(t, { max: MAX_CLUE, banned: banOf(i) }) ||
          (len === "short" ? "the clue is too short: " + (LANG === "en" ? "at least 3 words" : "at least 5 characters") : null) ||
          (len === "long" ? "the clue is too long: " + (LANG === "en" ? "at most 15 words" : "at most 25 characters") : null) ||
          (said(t) ? "that clue was already said; give a new one" : null) ||
          (namesIn(t, i).length ? "the clue part is only for describing your word: no names and no judging other players " +
            "here, keep that for the discussion" : null);
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j), sus: suspicion(j, i), near: nearOf(j) } };
      },
      fallback: function () { return T.botClues[rnd(T.botClues.length)]; }
    }, tn);
  }
  function askVote(i) {
    var can = S.pk ? S.pk.filter(function (j) { return j !== i; }) : others(i);
    var tn = turn(i, (S.pk ? "A runoff: seats " + S.pk.map(function (j) { return j + 1; }).join(" and ") + " tied. " : "") +
      "Vote for the seat you think holds the undercover word. You may vote for seats " + can.map(function (j) { return j + 1; }).join(", ") +
      ". Add one short jab at that player, at most " + MAX_JAB + " characters.", '{"think": "...", ' + susAnswer(i) + ', "vote": <seat number>, "jab": "..."}',
      S.pk ? "your runoff vote" : "your vote");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".v" + S.round, max: 250,
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var v = j && +j.vote - 1;
        if (can.indexOf(v) < 0) return { error: "vote must be one of seats " + can.map(function (k) { return k + 1; }).join(", ") + "." };
        var t = clean(j.jab), bad = t ? LoAgents.checkLine(t, { max: MAX_JAB, banned: banOf(i) }) : null;
        return bad ? { error: bad + "." } : { value: { vote: v, jab: t, why: thought(j), sus: suspicion(j, i) } };
      },
      fallback: function () { return { vote: botVote(i, can), jab: "" }; }
    }, tn);
  }
  /* the discussion: one view on the round's clues; on a tie, the tied player's one line for themselves */
  function askTalk(i) {
    var def = S.phase === "pktalk";
    var tn = turn(i, def
      ? "You are tied with " + S.pk.filter(function (j) { return j !== i; }).map(function (j) { return S.seats[j].name; }).join(" and ") +
        ". Say one line to the table for yourself, at most " + MAX_TALK + " characters."
      : "The discussion: say your one view on this round's clues, at most " + MAX_TALK + " characters. Call people by name.",
      '{"think": "...", ' + susAnswer(i) + ', "say": "..."}', def ? "your line as one of the tied" : "your view in the discussion");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + (def ? ".p" : ".t") + S.round, max: 300,
      onText: function (piece, all) { var m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(all); if (m) liveLine(i, m[1]); },
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_TALK, banned: banOf(i) });
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j), sus: suspicion(j, i) } };
      },
      fallback: function () { return def ? T.botDef : T.botTalk[rnd(T.botTalk.length)]; }
    }, tn);
  }
  function askReflect(i) {
    var tn = turn(i, "Before the discussion, take a moment to think this round over. Nobody hears this. Go through every " +
      "clue so far: which side are you on, who looks like an undercover, what is the word next to yours? Write your read in \"think\" " +
      "(at most " + MAX_NOTE + " characters).", '{"think": "...", "near": "...", ' + susAnswer(i) + '}', "your private read of the round");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".m" + S.round, max: 1500, quick: false,
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = String((j && j.think) || "").replace(/[\r\n]+/g, " ").trim();
        if (!t) return { error: "write your read in think." };
        return { value: { why: t.slice(0, MAX_NOTE), sus: suspicion(j, i), near: nearOf(j) } };
      },
      fallback: function () { return null; }
    }, tn);
  }
  /* after the game: the whole game thought over once more, slowly, and one line to the table; nothing is secret now */
  function askPost(i) {
    var odd = isOdd(i), won = (S.winner === "spy") === odd, seat = S.seats[i];
    var tn = turn(i, "The game is over. The common word was \"" + S.pair[0] + "\" and the undercover word was \"" + S.pair[1] +
      "\". The " + (S.odd.length === 1 ? "undercover was seat " : "undercovers were seats ") + S.odd.map(function (j) { return j + 1; }).join(" and ") +
      ". You " + (odd ? "were the undercover" : "had the common word") + " and your side " + (won ? "won" : "lost") +
      (seat.alive ? "" : "; you were voted out in round " + (seat.outAt || S.round)) + ". Think the whole game over: what you " +
      "read right, what fooled you, which clue or vote decided it. Then say one line to the table about your game, at most " +
      MAX_POST + " characters. Both words may be said now.", '{"think": "...", "say": "..."}', "the game is over, your thoughts on it");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: seat.line, who: "s" + (i + 1) + ".end", max: 1500, quick: false,
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_POST });
        return bad ? { error: bad + "." } : { value: { say: t, why: String((j && j.think) || "").replace(/[\r\n]+/g, " ").trim().slice(0, MAX_NOTE) } };
      },
      fallback: function () { return null; }
    }, tn);
  }
  function askLast(i) {
    var tn = turn(i, "You were just voted out, and you had the common word. Say one last line to the table, at most " +
      MAX_LAST + " characters, without saying your word.", '{"think": "...", "say": "..."}', "you were voted out, your last words");
    return agentAsk(i, {
      chat: chatFor(), game: S.game, line: S.seats[i].line, who: "s" + (i + 1) + ".l" + S.round, max: 200,
      onRetry: function (t) { retrying(i, t); },
      validate: function (j) {
        var t = clean(j && j.say), bad = LoAgents.checkLine(t, { max: MAX_LAST, banned: banOf(i) });
        return bad ? { error: bad + "." } : { value: { say: t, why: thought(j) } };
      },
      fallback: function () { return T.botLast; }
    }, tn);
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
    if (S.phase === "reflect") return reflectStep();
    if (S.phase === "talk" || S.phase === "pktalk") return talkStep();
    if (S.phase === "vote") return voteStep();
    if (S.phase === "last") return lastStep();
    if (S.phase === "over") return S.mode !== "demo" && !S.posted && botSeats().length ? postStep() : endGame();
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
    if (S.turn >= ord.length) { S.phase = S.deep ? "reflect" : "talk"; S.turn = 0; step(); return; }
    var i = ord[S.turn];
    if (S.turn === 0) say("sys", -1, fmt(T.round, { n: S.round }));
    if (S.seats[i].human) { showAction("clue"); return; }
    showAction("think", i);
    live = askClue(i);
    live.then(function (r) {
      live = null; if (!running) return;
      var x = spoken(r);
      spend(i, r); say("desc", i, x.t, r.via === "ai" ? mind(x) : botOf(r));
      S.turn++;
      return wait(paceMs()).then(step);
    }, stopped);
  }
  /* after the clues, every AI seat still in thinks the round over once, all at the same time, with the model's own deep
     thinking on (S.deep, on unless the setup turned it off): a note nobody else hears, its suspicion scores and its guess
     of the neighbouring word, kept in its conversation. The discussion and the vote that follow stay quick. */
  function reflectStep() {
    var who = alive().filter(function (i) { return !S.seats[i].human; });
    showAction("reflect");
    var asks = who.map(askReflect), all = Promise.all(asks);
    who.forEach(function (i, k) { think(i, true); asks[k].then(function () { think(i, false); }, function () {}); });
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    all.then(function (rs) {
      live = null; if (!running) return;
      rs.forEach(function (r, k) {
        spend(who[k], r);
        if (r.via === "ai" && r.value) say("note", who[k], "", mind({ w: r.value.why, sus: r.value.sus, near: r.value.near }));
      });
      S.phase = "talk"; S.turn = 0;
      return wait(paceMs()).then(step);
    }, stopped);
  }
  /* the game is won: the result is said, then every AI thinks it over at once and says one line to the table (the owner,
     2026-12-22: "我希望结束后，每个模型还可以深度思考发表感言"); the end row comes after */
  function postStep() {
    var who = botSeats();
    if (!S.postSaid) { say("sys", -1, resultLine()); S.postSaid = 1; store(); }
    showAction("post");
    var asks = who.map(askPost), all = Promise.all(asks);
    who.forEach(function (i, k) { think(i, true); asks[k].then(function () { think(i, false); }, function () {}); });
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    all.then(function (rs) {
      live = null; if (!running) return;
      rs.forEach(function (r, k) {
        spend(who[k], r);
        if (r.via === "ai" && r.value && r.value.say) say("post", who[k], r.value.say, mind({ w: r.value.why }));
      });
      S.posted = 1;
      return wait(paceMs()).then(step);
    }, stopped);
  }
  function botSeats() { return S.seats.map(function (s, i) { return s.human ? -1 : i; }).filter(function (i) { return i >= 0; }); }
  function resultLine() { var spy = S.odd.map(shown).join(T.and); return fmt(S.winner === "civ" ? T.civWin : T.spyWin, { name: spy }); }
  /* the discussion, or the tied players' lines: one each, in turn; then the vote */
  function talkStep() {
    var def = S.phase === "pktalk", ord = def ? order().filter(function (j) { return S.pk.indexOf(j) >= 0; }) : order();
    if (S.turn >= ord.length) { S.phase = "vote"; S.votes = {}; step(); return; }
    var i = ord[S.turn];
    if (S.turn === 0 && !def) say("sys", -1, T.talkTime);
    if (S.seats[i].human) { showAction(def ? "def" : "talk"); return; }
    showAction("think", i);
    live = askTalk(i);
    live.then(function (r) {
      live = null; if (!running) return;
      var x = spoken(r);
      spend(i, r); say(def ? "def" : "talk", i, x.t, r.via === "ai" ? mind(x) : botOf(r));
      S.turn++;
      return wait(paceMs()).then(step);
    }, stopped);
  }
  function humanTalk(text, skip) {
    var def = S.phase === "pktalk", t = clean(text);
    if (!skip || def) {
      var bad = !t ? T.empty : t.length > MAX_TALK ? fmt(T.tooLongN, { n: MAX_TALK }) : LoAgents.checkLine(t, { max: MAX_TALK, banned: banOf(human()) }) ? T.mustNot : null;
      if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
      judged("t", t, function () { say(def ? "def" : "talk", human(), t); S.turn++; PAD.sfx("tap"); step(); });
      return;
    }
    S.turn++; PAD.sfx("tap"); step();
  }
  function humanClue(text) {
    var t = clean(text), len = t ? clueLen(t) : null;
    var bad = !t ? T.empty : len === "long" ? T.tooLong : len === "short" ? T.tooShort
      : LoAgents.checkLine(t, { max: MAX_CLUE, banned: banOf(human()) }) ? T.mustNot
      : namesIn(t, human()).length ? T.ref.judge : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    judged("d", t, function () { say("desc", human(), t); S.turn++; PAD.sfx("tap"); step(); });
  }
  /* who votes now: everyone still in, in a runoff too (the tied vote between the others who tied) */
  function votersNow() { return alive(); }
  function voteStep() {
    var voters = votersNow().filter(function (i) { return !S.seats[i].human && S.votes[i] == null; });
    var h = human(), needHuman = h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null;
    showAction(needHuman ? "vote" : "voting");
    var asks = voters.map(askVote), all = Promise.all(asks);
    voters.forEach(function (i, k) { think(i, true); asks[k].then(function () { think(i, false); }, function () {}); });
    live = { stop: function () { asks.forEach(function (a) { a.stop(); }); } };
    all.then(function (rs) {
      live = null; if (!running) return;
      rs.forEach(function (r, k) { spend(voters[k], r); S.votes[voters[k]] = { v: r.value.vote, t: r.value.jab, bot: r.via !== "ai", w: r.value.why || "", sus: r.via === "ai" ? r.value.sus || null : null, why: r.via !== "ai" ? r.why || "" : "", sent: r.via !== "ai" ? r.sent || 0 : 0 }; });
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
    var bad = !t ? null : t.length > MAX_JAB ? fmt(T.tooLongN, { n: MAX_JAB }) : LoAgents.checkLine(t, { max: MAX_JAB, banned: banOf(h) }) ? T.mustNot : null;
    if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    var to = pick;
    judged("v", t, function () {
      if (S.votes[h] != null) return;
      S.votes[h] = { v: to, t: t }; pick = -1; PAD.sfx("ok"); store(); drawSeats();
      showAction(votersNow().every(function (i) { return S.votes[i] != null; }) ? "" : "voting");
      maybeTally();
    });
  }
  /* last words of a seat voted out with the common word: the AI's, or yours, typed or skipped */
  function lastStep() {
    var top = S.lastSeat;
    function done(text, extra) {
      delete S.lastSeat;
      if (text) say("last", top, text, extra);
      if (S.seats[top].human && !oddWins()) say("sys", -1, T.youOut);
      return next();
    }
    if (S.seats[top].human) { showAction("last"); lastDone = done; return; }
    showAction("think", top);
    live = askLast(top);
    live.then(function (r) {
      live = null; if (!running) return;
      var x = spoken(r);
      spend(top, r); return done(x.t, r.via === "ai" ? mind(x) : botOf(r));
    }, stopped);
  }
  var lastDone = null;
  function humanLast(text, skip) {
    var t = clean(text);
    if (!lastDone) return;
    if (!skip) {
      var bad = !t ? T.empty : t.length > MAX_LAST ? fmt(T.tooLongN, { n: MAX_LAST }) :
        LoAgents.checkLine(t, { max: MAX_LAST, banned: banOf(human()) }) ? T.mustNot :
        LoAgents.checkLine(t, { max: MAX_LAST, banned: banBoth() }) ? T.mustNotBoth : null;
      if (bad) { $("hint").textContent = bad; PAD.sfx("err"); return; }
    }
    judged("l", skip ? "" : t, function () {
      if (!lastDone) return;
      var f = lastDone; lastDone = null; PAD.sfx("tap");
      f(skip ? "" : t, null);
    });
  }
  /* out and done: the words, the marks and the thoughts open only once your last words are said (or skipped), or they
     would tell you what to say in them */
  function youOut() { var h = human(); return h >= 0 && !S.seats[h].alive && !(S.phase === "last" && S.lastSeat === h); }
  function maybeTally() {
    var voters = votersNow();
    if (!voters.every(function (i) { return S.votes[i] != null; })) return;
    var tally = {}, top = -1, n = 0, tie = false, runoff = !!S.pk;
    voters.forEach(function (i) {
      var v = S.votes[i]; tally[v.v] = (tally[v.v] || 0) + 1;
      var ex = { v: v.v, bot: v.bot ? 1 : 0 };
      if (runoff) ex.pk = 1;
      if (v.w) ex.w = v.w;
      if (v.sus) ex.sus = v.sus;
      if (v.bot && v.why) ex.why = v.why;
      if (v.bot && v.sent > 1) ex.sent = v.sent;
      say("vote", i, v.t, ex);
    });
    Object.keys(tally).forEach(function (k) { if (tally[k] > n) { n = tally[k]; top = +k; tie = false; } else if (tally[k] === n) tie = true; });
    S.votes = {};
    if (tie && !runoff) {
      /* a first tie: the tied each say one more line, then everyone votes again between them */
      S.pk = Object.keys(tally).filter(function (k) { return tally[k] === n; }).map(Number).sort(function (a, b) { return a - b; });
      say("pk", -1, fmt(T.pk, { names: S.pk.map(shown).join(T.and) }), { c: S.pk.slice() });
      S.phase = "pktalk"; S.turn = 0;
      return wait(paceMs()).then(step);
    }
    delete S.pk;
    if (tie) { say("tie", -1, T.tie); return next(); }
    S.seats[top].alive = false; S.seats[top].outAt = S.round;
    if (S.seats[top].human && isOdd(top) && oddAlive()) say("sys", -1, T.youOut);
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
    var h = human();
    $("result").textContent = resultLine() +
      (h >= 0 && !S.seats[h].alive ? fmt(T.youOutAt, { n: S.seats[h].outAt || S.round }) : "");
    $("words").textContent = fmt(T.words, { c: S.pair[0], s: S.pair[1] });
    $("cost").textContent = "";
    if (S.mode !== "demo" && PAD.ai) {
      PAD.ai.endGame(S.game);
      PAD.ai.usage(S.game).then(function (u) { $("cost").textContent = fmt(T.cost, { calls: u.calls, tok: u["in"] + u.out }); }, function () {});
    }
    guard(false);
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
  /* the seats the player may vote for now: tap a face to vote */
  function canPick(j) {
    var h = human();
    return S.phase === "vote" && running && h >= 0 && votersNow().indexOf(h) >= 0 && S.votes[h] == null && j !== h &&
      S.seats[j].alive && (!S.pk || S.pk.indexOf(j) >= 0);
  }
  /* the table: one row of six faces (tap one to vote), the round and the word in the bar above */
  function drawSeats(reveal) {
    var box = $("seats"); box.textContent = "";
    var god = S.mode !== "play" || reveal || youOut(), hv = S.votes && S.votes[human()];
    S.seats.forEach(function (s, i) {
      var d = document.createElement("div"); d.className = "seat" + (s.alive ? "" : " out") + (s.human ? " me" : "");
      d.id = "seat" + i;
      if (canPick(i)) {
        d.className += " pick"; d.setAttribute("role", "button"); d.setAttribute("tabindex", "0");
        d.addEventListener("click", function () { humanVote(i); });
        d.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); humanVote(i); } });
      }
      if (S.phase === "vote" && ((hv && hv.v === i) || (!hv && pick === i))) d.className += " talk";
      d.appendChild(avatar(s.av, !s.alive));
      if (s.human) d.appendChild(crown());
      var n = document.createElement("b"); n.textContent = (i + 1) + " " + s.name; d.appendChild(n);
      if (god && isOdd(i)) { var m = document.createElement("small"); m.className = "mark"; m.textContent = T.spyMark; d.appendChild(m); }
      if (thinkers[i]) { d.className += " think"; d.appendChild(dots()); }
      box.appendChild(d);
    });
    var h = human(), word = S.mode === "play" && !reveal && !youOut() ? fmt(T.yourWord, { w: wordOf(h) }) : fmt(T.godView, { c: S.pair[0], s: S.pair[1] });
    $("tag").textContent = (S.mode === "demo" ? T.demoTag : fmt(T.roundOf, { n: S.round, m: MAX_ROUNDS })) + " · " + word;
  }
  function drawLog() {
    var box = $("log"); box.textContent = "";
    S.log.forEach(function (e) { if (e.k !== "note" || showWhy()) box.appendChild(logLine(e)); });
    box.scrollTop = box.scrollHeight;
  }
  function span(t) { var s = document.createElement("span"); s.textContent = t; return s; }
  function small(cls, t) { var s = document.createElement("small"); s.className = cls; s.textContent = t; return s; }
  /* a chat: each line from its speaker's face, yours on the right; the table's news in the middle */
  function logLine(e) {
    if (e.k === "sys" || e.k === "tie" || e.k === "out" || e.k === "odd" || e.k === "pk") {
      var p = document.createElement("p"); p.className = "sys"; p.textContent = e.t; return p;
    }
    var seat = S.seats[e.s], row = document.createElement("div");
    row.className = "msg" + (seat.human ? " me" : "");
    row.appendChild(avatar(seat.av, !seat.alive));
    var b = document.createElement("div"); b.className = "bub";
    b.appendChild(small("hd", head(e.s, e.k)));
    if (e.k === "note") {
      b.className = "bub note";
      b.appendChild(small("why", fmt(T.noteLine, { w: e.w || "" })));
      if (e.near) b.appendChild(small("why", fmt(T.nearLine, { w: e.near })));
      if (e.sus) b.appendChild(small("why", susLine(e.sus)));
      row.appendChild(b);
      return row;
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
    row.appendChild(b);
    return row;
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
  var thinkers = {};
  function dropTyping() { var t = $("typing"); if (t && t.parentNode) t.parentNode.removeChild(t); }
  function typingRow(i) {
    dropTyping();
    var seat = S.seats[i], box = $("log"), row = document.createElement("div");
    row.id = "typing"; row.className = "msg" + (seat.human ? " me" : "");
    row.appendChild(avatar(seat.av, false));
    var b = document.createElement("div"); b.className = "bub";
    b.appendChild(small("hd", head(i, S.phase === "last" ? "last" : S.phase === "talk" ? "talk" : S.phase === "pktalk" ? "def" : "")));
    var t = span(""); t.id = "typingText"; b.appendChild(t);
    b.appendChild(dots());
    row.appendChild(b); box.appendChild(row);
    box.scrollTop = box.scrollHeight;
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
    $("hint").textContent = fmt(T.retrying, { name: shown(i), why: T.botWhy[t.why] || t.why, n: t.n, of: t.of });
    var tx = $("typingText"); if (tx) tx.textContent = "";
  }
  function mixedLines() {
    var seen = {};
    S.seats.forEach(function (s) { if (s.line) seen[s.line] = 1; });
    return Object.keys(seen).length > 1;
  }
  /* the AI's private thoughts: always when watching, and after the game for the review when you played */
  function showWhy() { return S.mode !== "play" || S.phase === "over" || youOut(); }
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
    if (!$("typingText")) typingRow(i);
    $("typingText").textContent = safeLive(i, text.replace(/\\n/g, " ").replace(/\\"/g, "\"")) + " ";
    var box = $("log"); box.scrollTop = box.scrollHeight;
  }
  function showAction(kind, seat) {
    var a = $("act"); a.textContent = ""; dropTyping(); $("hint").textContent = "";
    if (kind !== "vote" && kind !== "voteSay" && kind !== "voting" && kind !== "reflect" && kind !== "post") thinkNone();
    $("table").classList.remove("typing");
    function btn(label, fn, primary, into) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label; if (primary) b.className = "primary";
      b.addEventListener("click", fn); (into || a).appendChild(b); return b;
    }
    /* one line to type and its buttons side by side, so the chat above keeps its height; while typing a clue or last
       words the faces fold away too */
    function typeRow(ph, go, fold) {
      var r = document.createElement("div"); r.className = "row";
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 100; inp.placeholder = ph;
      inp.setAttribute("enterkeyhint", "send");
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(inp.value); } });
      if (fold) {
        inp.addEventListener("focus", function () { $("table").classList.add("typing"); });
        inp.addEventListener("blur", function () { $("table").classList.remove("typing"); });
      }
      r.appendChild(inp); a.appendChild(r);
      return { row: r, input: inp };
    }
    if (kind === "think") { $("hint").textContent = fmt(T.thinking, { name: shown(seat) }); highlight(seat); think(seat, true); typingRow(seat); return; }
    highlight(-1);
    if (kind === "voting") { $("hint").textContent = T.voting; return; }
    if (kind === "reflect") { $("hint").textContent = T.reflecting; return; }
    if (kind === "post") { $("hint").textContent = T.posting; return; }
    if (kind === "replay") {
      $("hint").textContent = fmt(T.replayAt, { n: RP.at, m: RP.log.length });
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
    if (kind === "vote") { $("hint").textContent = T.voteNow; return; }
    if (kind === "voteSay" || kind === "last") {
      var vs = kind === "voteSay";
      if (vs) highlight(seat);
      $("hint").textContent = vs ? fmt(T.voteSay, { name: shown(seat) }) : T.yourLast;
      var go = function (v) { if (vs) castVote(v); else humanLast(v, false); };
      var l = typeRow(vs ? T.jabPh : T.lastPh, go, !vs);
      btn(vs ? fmt(T.voteFor, { name: shown(seat) }) : T.say, function () { go(l.input.value); }, true, l.row);
      if (!vs) btn(T.skipLast, function () { humanLast("", true); }, false, l.row);
      return;
    }
    if (kind === "paused") { $("hint").textContent = T.paused; btn(T.cont, function () { running = true; step(); }, true); btn(T.menu, toMenu); return; }
    /* the end: the three ways on in one row, so the chat above keeps its height; 回顾 folds the result and the faces away
       and gives the whole screen to the game's words and thoughts. Export moved to the menu. */
    if (kind === "end") {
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
    var out = { app: "odd-word", exported: new Date().toISOString(), game: S };
    PAD.exportFile({ name: "odd-word-" + S.game + ".json", type: "application/json", data: JSON.stringify(out, null, 1) })
      .then(function (r) { if (r === "saved") $("hint").textContent = T.exported; }, function () { $("hint").textContent = T.exportFail; });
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
  var KINDS = ["sys", "desc", "talk", "def", "vote", "pk", "tie", "out", "odd", "last", "note", "post"];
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
    RP = { game: g, log: g.log, at: 0, paused: false, timer: null };
    running = false; pick = -1; lastDone = null; coverMsg = "";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    $("table").classList.remove("review"); closeSheet(); guard(false);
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
    drawSeats(true); drawLog(); showAction("end");
  }

  /* ---------- the screens ---------- */
  function screen(id) {
    ["menu", "setup", "table", "stats", "linesPage", "rulesPage"].forEach(function (s) { $(s).hidden = s !== id; });
    if (id !== "menu" && cover) { cover.destroy(); cover = null; }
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
  function showSetup() {
    if (!setup) setup = { v: 1, ai: [] };
    for (var k = 0; k < N_SEATS; k++) if (!setup.ai[k]) setup.ai[k] = { card: "" };
    var cardOpts = [["", T.randomCard]].concat(OW_CARDS.map(function (c, i) { return [String(i), c.label[LANG]]; }));
    var box = $("setRows"); box.textContent = "";
    var size = sizes(setup), top = document.createElement("div"); top.className = "setrow";
    top.appendChild(select([["1", T.oneOdd], ["2", T.twoOdd]], String(size.k), function (v) { setup.k = +v; keepSetup(); }));
    top.appendChild(select([["on", T.deepOn], ["off", T.deepOff]], setup.deep === false ? "off" : "on", function (v) { setup.deep = v === "on"; keepSetup(); }));
    box.appendChild(top);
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
    screen("setup");
  }
  var nameBox = null;
  function keepSetup() { try { PAD.save("setup", setup); } catch (e) {} }
  function randomCards() { setup.ai.forEach(function (a) { a.card = ""; }); keepSetup(); showSetup(); PAD.sfx("tap"); }
  function begin(mode) {
    if (mode !== "demo" && aiState !== "ready") { PAD.sfx("err"); return; }
    if (mode === "play" && nameBox && setup) { setup.me = myName(nameBox.value); keepSetup(); }
    S = newGame(mode, mode === "demo" ? OW_DEMO_STATE[LANG] : null, setup); pick = -1; lastDone = null;
    if (mode === "demo") S.game = "demo";
    $("result").textContent = ""; $("words").textContent = ""; $("cost").textContent = "";
    $("table").classList.remove("review"); closeSheet(); guard(true);
    running = true; screen("table"); drawLog(); PAD.sfx("ok"); step();
  }
  function resume() {
    if (!saved) return;
    S = saved; saved = null; pick = -1; lastDone = null;
    if (S.mode !== "demo" && aiState !== "ready") { S = null; PAD.sfx("err"); refresh(); return; }
    $("table").classList.remove("review"); closeSheet(); guard(true);
    running = true; screen("table"); drawLog(); step();
  }
  /* while a game is on, HOME leaves only when held (the runtime's own rule, SPEC.md 6.10): a tap does not end it by mistake */
  function guard(on) { if (typeof PAD.guard === "function") PAD.guard(on ? T.guard : null); }
  /* the menu over the table: resume, the rules, the export, the main menu; the game goes on underneath */
  function openSheet() {
    if (!S) return;
    var box = $("sheetBtns"); box.textContent = ""; $("sheetRules").hidden = true;
    var over = S.phase === "over";
    function item(label, fn, primary) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label; if (primary) b.className = "primary";
      b.addEventListener("click", fn); box.appendChild(b); return b;
    }
    item(T.resumeGame, closeSheet, true);
    item(T.rules, function () { var r = $("sheetRules"); r.textContent = T.rulesText; r.hidden = !r.hidden; });
    if (canExport()) item(T.exportJson, function () { closeSheet(); exportGame(); });
    item(over || S.mode === "replay" ? T.homeOver : T.homeKept, function () { closeSheet(); toMenu(); });
    $("sheet").hidden = false; PAD.sfx("tap");
  }
  function closeSheet() { $("sheet").hidden = true; }
  function sheetOpen() { return !$("sheet").hidden; }
  function toMenu() {
    guard(false); closeSheet();
    running = false; if (live && live.stop) live.stop(); live = null;
    /* a replay keeps nothing and leaves a saved half game alone */
    if (S && S.mode === "replay") { stopReplay(); S = null; screen("menu"); refresh(); return; }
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

  $("note").textContent = T.aiNote; $("linesTitle").textContent = T.mLines; $("linesBack").textContent = T.back; $("rulesBack").textContent = T.back;
  $("go").textContent = T.go; $("setBack").textContent = T.back; $("randCards").textContent = T.randCards;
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
  $("stop").addEventListener("click", function () { if (sheetOpen()) closeSheet(); else openSheet(); });
  PAD.on("press", function (b) { if (cover && !$("menu").hidden) cover.press(b); });
  PAD.on("back", function () {
    if (!$("table").hidden) { if (sheetOpen()) closeSheet(); else openSheet(); }
    else if ($("menu").hidden) showMenu();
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
