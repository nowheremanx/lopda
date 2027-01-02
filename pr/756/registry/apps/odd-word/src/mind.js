/* Odd Word: what follows from an AI player's own marks. MIT.
 *
 * A model is good at a small question ("is this clue true of your word?") and poor at the inference over all of them: in a
 * played game (2026-12-25) the undercover held 晚霞, wrote that the table's word was 彩虹 and that hardly a clue suited its
 * own, and still took itself for one of the table; two others passed over 「傍晚天空常常出现它」 to accuse 「像一座跨天的桥」. So the model
 * marks each clue from 0 to 10 for how true it is of its own word, and the arithmetic is done here:
 *   odds(o)         every way the undercover cards can lie, each weighed by the marks: how likely this seat holds the
 *                   undercover word, and how likely each other seat does
 *   pickClue(list)  of the clues it thought of, the one that is true of both words without naming its own
 *   marksOf(j, seats)  the marks out of an answer
 * The marks are the model's own opinion, so nothing here is a hint from the game: a seat that misjudges a clue is misled by
 * its own mark. Pure functions.
 *
 * Since 0.18 a clue has two marks: how true it is of the marker's word, and how much only that word fits it. With the first
 * alone, 「时间到了就响」 from the undercover (计时器) and 「早晨叫我起床」 from the table (闹钟) both got 10, and the table voted three of
 * its own out (a played game, 2026-12-25). What only your word fits is what tells a friend; a broad clue tells nothing.
 */
var OWMind = (function () {
  "use strict";
  /* how much likelier a mark is from a player with the other word than from one with yours. The words are close, so a high
     mark says less than a low one: a player with the other word often says something true of both. A mark of 0 says less than
     a 3: the other word is a neighbour, so what is wholly untrue of yours is untrue of it too, a joke or a slip (「没饭吃的时候，它就是
     我的救星」 of a power bank, by one of the table). */
  var TELL = [2, 3.5, 5.5, 6, 4.5, 2.5, 1.4, 0.8, 0.65, 0.55, 0.5];
  function tell(m, only) {
    m = Math.max(0, Math.min(10, m));
    var a = Math.floor(m), b = Math.min(10, a + 1), t = TELL[a] + (TELL[b] - TELL[a]) * (m - a);
    if (only == null || m < 6) return t;
    /* true of yours: 1 when its neighbours do it too, down to a third when only your word does */
    return (m < 7 ? t : 1) * (1 - 0.7 * Math.max(0, Math.min(10, only) - 3) / 7);
  }
  /* o: {n: seats, k: undercovers, me, marks: {seat: [mark or [mark, only]]}, told: {seat: "odd" | "civ"}} -> {me: 0-1, by: {seat: 0-1}} or null
     when the marks fit no deal. A seat voted out has its side told, and its clues say most about which word is yours. */
  function odds(o) {
    var weigh = [], s, t = 0, me = 0, by = {}, told = o.told || {};
    for (s = 0; s < o.n; s++) {
      var w = 1; ((o.marks && o.marks[s]) || []).forEach(function (m) { w *= Array.isArray(m) ? tell(m[0], m[1]) : tell(m); });
      weigh[s] = Math.max(0.04, Math.min(60, w)); by[s] = 0;
    }
    (function deal(from, set) {
      if (set.length === o.k) {
        for (var x = 0; x < o.n; x++) if (told[x] && (told[x] === "odd") !== (set.indexOf(x) >= 0)) return;
        var mine = set.indexOf(o.me) >= 0, p = 1;
        for (x = 0; x < o.n; x++) if (x !== o.me && (set.indexOf(x) >= 0) !== mine) p *= weigh[x];
        t += p; set.forEach(function (y) { by[y] += p; });
        return;
      }
      for (var y = from; y < o.n; y++) deal(y + 1, set.concat([y]));
    })(0, []);
    if (!t) return null;
    me = by[o.me] / t; delete by[o.me];
    Object.keys(by).forEach(function (y) { by[y] = by[y] / t; });
    return { me: me, by: by };
  }
  function side(p) { return p >= 0.6 ? "odd" : p <= 0.35 ? "civ" : "unsure"; }
  function num(v) { if (typeof v === "string") v = parseFloat(v); return typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(10, v)) : null; }
  /* {"2": ["彩虹", 9, 2]} -> {1: [9, 2]}; {"2": ["彩虹", 3]}, {"2": 3} or {"2": {"mark": 3}} -> {1: 3}, for the seats asked about only */
  function marksOf(j, seats) {
    var o = j && j.marks, out = {}, n = 0;
    if (!o || typeof o !== "object") return null;
    seats.forEach(function (s) {
      var v = o[s + 1], k;
      if (Array.isArray(v)) {
        k = (typeof v[0] === "string" ? v.slice(1) : v).map(num).filter(function (x) { return x != null; });
        if (k.length > 1) { out[s] = [k[0], k[1]]; n++; return; }
        v = k[0];
      }
      else if (v && typeof v === "object") { for (k in v) if (num(v[k]) != null) { v = v[k]; break; } }
      v = num(v);
      if (v != null) { out[s] = v; n++; }
    });
    return n >= Math.ceil(seats.length / 2) ? out : null;
  }
  /* the clues an answer offers: [["the clue", mine, other, gives]], objects with the same names, or one plain "say" */
  function tries(j) {
    var a = j && Array.isArray(j["try"]) ? j["try"] : [], out = [];
    a.forEach(function (x) {
      if (typeof x === "string") x = [x];
      if (x && !Array.isArray(x)) x = [x.say || x.clue, x.mine, x.other, x.gives];
      if (x && typeof x[0] === "string") out.push({ say: x[0], mine: num(x[1]), other: num(x[2]), gives: num(x[3]) });
    });
    if (!out.length && j && typeof j.say === "string") out.push({ say: j.say, mine: null, other: null, gives: null });
    return out;
  }
  /* true of your word, true of the other one, not a clue that names your word on its own, not an empty one either, and not what
     the table has heard already (echo: how many pieces of earlier clues it uses again) */
  function worth(c) {
    var mine = c.mine == null ? 7 : c.mine, other = c.other == null ? 5 : c.other, gives = c.gives == null ? 5 : c.gives;
    return Math.min(mine, other) - (mine < 6 ? 6 : 0) - Math.max(0, gives - 5) - (gives < 2 ? 2 : 0) - Math.min(4, 1.5 * (c.echo || 0));
  }
  function pickClue(list) {
    var best = null;
    list.forEach(function (c) { if (!best || worth(c) > worth(best)) best = c; });
    return best;
  }
  return { odds: odds, side: side, marksOf: marksOf, tries: tries, worth: worth, pickClue: pickClue, tell: tell };
})();
