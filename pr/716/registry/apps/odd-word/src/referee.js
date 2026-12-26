/* Odd Word: the referee in code. MIT.
 *
 * One place that says who may know what (as in Werewolf, decisions.md section 121). Three kinds of answer, all pure
 * functions of the game state S:
 *   open(S), card(S, i)   what your screen may show: every word and side when you watch, once you are out and have said
 *                         your last words, or when the game is over; before that only your own word
 *   told(S, i)            how seat i went, as the whole table was told: {r, odd}, or null while it is in
 *   shows(S, e), page(S, i)   whether your screen may show an entry of the log, and which entries make up seat i's page
 *   record(S)             the public record, a line for each thing said (seat number, name: their words), the same text for every seat and only ever added to, so a provider's prefix
 *                         cache serves one seat's question from another's
 *   facts(S, i, kind)     what the rules make certain for seat i now: who is in, what was told about those who are out,
 *                         what a wrong vote costs, who has had no chance to speak yet, who named this seat
 * record() and facts() read only what the whole table was told. They never use a word, a hidden side or a private thought,
 * and say nothing about what a clue means: the clues are the game, and a hint from the referee would spoil it
 * (tests/odd-word-referee.test.mjs deals the hidden cards another way and checks that not a letter changes).
 */
var OWRef = (function () {
  "use strict";
  function q(t, n) { return LoAgents.quote(t, n); }
  function alive(S) { var a = []; S.seats.forEach(function (s, i) { if (s.alive) a.push(i); }); return a; }
  function human(S) { for (var i = 0; i < S.seats.length; i++) if (S.seats[i].human) return i; return -1; }
  function nums(a) { return a.map(function (i) { return i + 1; }).join(", "); }
  function seats(a) { return (a.length === 1 ? "seat " : "seats ") + nums(a); }
  function named(S, i) { return "seat " + (i + 1) + " " + q(S.seats[i].name, 12); }

  /* ---------- the screen ---------- */
  function open(S) {
    if (S.mode !== "play" || S.phase === "over") return true;
    var h = human(S);
    return h >= 0 && !S.seats[h].alive && !(S.phase === "last" && S.lastSeat === h);
  }
  /* a seat's card as your screen may show it: {word, odd}, or null */
  function card(S, i) {
    if (!open(S)) return null;
    var odd = S.odd.indexOf(i) >= 0;
    return { word: S.pair[odd ? 1 : 0], odd: odd };
  }

  function told(S, i) {
    var t = null;
    S.log.forEach(function (e) { if ((e.k === "out" || e.k === "odd") && e.s === i) t = { r: e.r, odd: e.k === "odd" }; });
    return t;
  }
  /* an entry of the log, on the talk or on a seat's page: a private read is a thought, and a view that was skipped is nothing */
  function shows(S, e) { return e.k !== "pass" && (e.k !== "note" || open(S)); }
  /* one seat's page: the places in S.log of what they said and did, and of the votes for them. A vote is in the log only once
     all are counted, so one still being cast (S.votes) is on nobody's page */
  function page(S, i) {
    var out = [];
    S.log.forEach(function (e, k) { if (shows(S, e) && (e.s === i || (e.k === "vote" && e.v === i))) out.push(k); });
    return out;
  }

  /* ---------- the public record ---------- */
  function line(S, e) {
    var who = e.s >= 0 ? (e.s + 1) + " " + q(S.seats[e.s].name, 12).slice(1, -1) : "", by = e.bot ? " (the game spoke for them)" : "";
    if (e.k === "desc") return who + ": " + q(e.t, 110) + by;
    if (e.k === "talk") return who + ": " + q(e.t, 100) + by;
    if (e.k === "def") return who + " (tied): " + q(e.t, 100) + by;
    if (e.k === "drop") return who + ": (lost the connection, " + (e.of === "vote" ? "no vote" : "said nothing") + ")";
    if (e.k === "pass") return who + ": (said nothing)";
    if (e.k === "vote") return who + " -> " + (e.v + 1) + (e.t ? " " + q(e.t, 60) : "") + by;
    if (e.k === "pk") return "A tie between " + seats(e.c) + ": each says one more line, then everyone votes again between them.";
    if (e.k === "tie") return "A tie again: nobody is out this round.";
    if (e.k === "out") return "Seat " + who + " was voted out. They held the COMMON word.";
    if (e.k === "odd") return "Seat " + who + " was voted out. They held the UNDERCOVER word.";
    if (e.k === "last") return who + ", last words: " + q(e.t, 60) + by;
    return null;
  }
  var PART = { desc: "clues", talk: "discussion", vote: "votes (seat -> who they voted for)" };
  function record(S) {
    var out = [], at = "";
    S.log.forEach(function (e) {
      var t = line(S, e);
      if (!t) return;
      var part = PART[e.k] || (e.k === "drop" ? PART[e.of] : null), h = part ? "ROUND " + e.r + ", " + part + (e.pk ? " (runoff)" : "") + ":" : at;
      if (h !== at) { out.push(h); at = h; }
      out.push(t);
    });
    return out.join("\n");
  }

  /* ---------- the facts for one seat ---------- */
  /* how many undercovers are still in: told to all, because every player voted out has their side told */
  function left(S) {
    var out = 0;
    S.log.forEach(function (e) { if (e.k === "odd") out++; });
    return S.odd.length - out;
  }
  /* what the vote decides: the undercover side wins as soon as it is as many as the others */
  function stakes(S) {
    var n = alive(S).length, u = left(S), c = n - u, t = [];
    t.push(u >= c - 1 ? "If a player with the common word is voted out now, the undercover side WINS AT ONCE."
      : "If a player with the common word is voted out now, the game goes on with " + (c - 1) + " common and " + u + " undercover.");
    t.push(u === 1 ? "If " + (S.odd.length === 1 ? "the" : "the last") + " undercover is voted out now, the others win at once."
      : "If an undercover is voted out now, one more is still in.");
    return t.join(" ");
  }
  /* the seats that speak in this part of the round, in order, given by the game; who has, and who has not yet */
  function floor(S, order, kind) {
    var done = {}, k = kind === "clue" ? "desc" : "talk", spoke, wait;
    S.log.forEach(function (e) { if (e.r === S.round && (e.k === k || (e.k === "pass" && k === "talk") || (e.k === "drop" && e.of === k))) done[e.s] = 1; });
    spoke = order.filter(function (i) { return done[i]; }); wait = order.filter(function (i) { return !done[i]; });
    return { spoke: spoke, wait: wait };
  }
  function facts(S, i, kind, order) {
    var inn = alive(S), n = inn.length, u = left(S), out = [], f;
    out.push("Round " + S.round + ". Still in: " + seats(inn) + ". " + u + " of these " + n + (u === 1 ? " holds" : " hold") +
      " the undercover word, " + (n - u) + " the common word.");
    S.log.forEach(function (e) {
      if (e.k !== "out" && e.k !== "odd") return;
      var cl = S.log.filter(function (x) { return x.k === "desc" && x.s === e.s && !x.bot; }).map(function (x) { return q(x.t, 60); });
      out.push((e.s === i ? "You were" : named(S, e.s) + " was") + " voted out with the " + (e.k === "odd" ? "UNDERCOVER" : "COMMON") + " word" +
        (cl.length ? ", so these clues are true of that word: " + cl.join(" ") : "") + ".");
    });
    /* the mistake of his exported games: 「连续两人是平民，我定是奇」 and 老唐是平民 → so his word is the other one */
    if (n < S.seats.length) out.push("Their side was told, never their word. It does not say by itself which word is yours: only comparing their clues with your word does.");
    var hits = S.log.filter(function (e) { return e.k === "vote" && !e.pk && S.log.some(function (x) { return x.k === "odd" && x.s === e.v; }); });
    var miss = S.log.filter(function (e) { return e.k === "vote" && !e.pk && S.log.some(function (x) { return x.k === "out" && x.s === e.v; }); });
    function by(list) {
      var c = {};
      list.forEach(function (e) { if (S.seats[e.s].alive) c[e.s] = (c[e.s] || 0) + 1; });
      return Object.keys(c).map(Number).sort(function (a, b) { return c[b] - c[a] || a - b; }).map(function (s) { return "seat " + (s + 1) + (c[s] > 1 ? " (" + c[s] + " times)" : ""); }).join(", ");
    }
    if (by(miss)) out.push("Voted for players who turned out common: " + by(miss) + ".");
    if (by(hits)) out.push("Voted for an undercover who is out now: " + by(hits) + ".");
    if (kind === "clue" || kind === "talk") {
      f = floor(S, order, kind);
      out.push(!f.spoke.length ? "You speak first " + (kind === "clue" ? "this round: nobody has given a clue yet." : "in this discussion.")
        : "Spoken in this part: " + seats(f.spoke) + "." + (f.wait.length > 1 ? " Still to speak, so their silence means nothing: " +
          seats(f.wait.filter(function (x) { return x !== i; })) + "." : " You are the last to speak."));
    }
    if (kind === "talk" || kind === "vote" || kind === "def") {
      var me = S.seats[i].name.toLowerCase(), at = [];
      S.log.forEach(function (e) {
        if (e.r === S.round && e.s !== i && (e.k === "talk" || e.k === "def") && at.indexOf(e.s) < 0 && String(e.t).toLowerCase().indexOf(me) >= 0) at.push(e.s);
      });
      if (at.length) out.push("Named you this round: " + seats(at) + ".");
    }
    if (kind !== "clue") out.push(stakes(S));
    return out;
  }
  return { open: open, card: card, told: told, shows: shows, page: page, record: record, facts: facts, left: left, stakes: stakes, floor: floor };
})();
