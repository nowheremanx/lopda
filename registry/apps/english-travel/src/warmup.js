/* English travel: the warm-up before a scene lesson. MIT License.
   The pure sequence: one teaching card per `lesson.teach` pair, then one match board (English left in teaching
   order, Chinese right shuffled with the run's seed). No DOM, no PAD and no clock; the app draws the cards and
   the board with lo-learn's views and passes taps back in. ES5 on purpose: the app is inlined. */
var Warmup = (function () {
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  function teachOf(lesson) {
    var out = [];
    (isObj(lesson) && Array.isArray(lesson.teach) ? lesson.teach : []).forEach(function (t) {
      if (isObj(t) && typeof t.en === "string" && t.en && typeof t.zh === "string" && t.zh) {
        out.push({ en: t.en, zh: t.zh });
      }
    });
    return out;
  }

  function allMatched(w) {
    if (!w || !Array.isArray(w.left) || !w.left.length) return false;
    for (var i = 0; i < w.left.length; i++) if (!w.matched["L" + i]) return false;
    return true;
  }

  function matchedCount(w) {
    var n = 0;
    if (!w || !w.matched) return 0;
    for (var i = 0; i < w.left.length; i++) if (w.matched["L" + i]) n++;
    return n;
  }

  function straight(w) {
    for (var i = 0; i < w.left.length; i++) if (w.right[i] && w.right[i].key === w.left[i].key) return true;
    return false;
  }

  function start(lesson, seed, canSkip) {
    var cards = teachOf(lesson), left = [], right = [], i;
    for (i = 0; i < cards.length; i++) {
      left.push({ key: String(i), text: cards[i].en });
      right.push({ key: String(i), text: cards[i].zh });
    }
    /* the English side keeps the teaching order; the Chinese side is the one to find. With three or more
       items no Chinese item may sit straight across from its English: retry the seeded shuffle, then rotate
       the last arrangement by one (the keys are unique, so that always clears every row). */
    var rng = LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0), tries = 0;
    var w = { left: left, right: right };
    do { LoLearn.ex.shuffle(right, rng); } while (cards.length >= 3 && straight(w) && ++tries < 20);
    if (cards.length >= 3 && straight(w)) right.push(right.shift());
    return {
      cards: cards, left: left, right: right,
      at: 0, phase: cards.length ? "card" : "match",
      total: cards.length + 1,
      skip: !!canSkip && cards.length > 0,
      matched: {}, wrong: {}, selL: -1, selR: -1
    };
  }

  function current(w) {
    if (!w) return { kind: "done" };
    if (w.phase === "card") return { kind: "card", card: w.cards[w.at] || null, index: w.at };
    if (w.phase === "match") return { kind: "match" };
    return { kind: "done" };
  }

  function nextCard(w) {
    if (!w || w.phase !== "card") return current(w);
    w.at += 1;
    if (w.at >= w.cards.length) { w.phase = "match"; w.at = w.cards.length; }
    return current(w);
  }

  /* side "L" or "R", index in that column. Returns select / match / wrong / none; a wrong pair is marked
     wrong (and stays selected) until clearWrong() is called by the app's flash timer. */
  function select(w, side, index) {
    if (!w || w.phase !== "match" || (side !== "L" && side !== "R")) return { kind: "none" };
    var list = side === "L" ? w.left : w.right, item = list[index];
    if (!item || w.matched[side + index]) return { kind: "none" };
    if (side === "L") w.selL = index; else w.selR = index;
    if (w.selL < 0 || w.selR < 0) return { kind: "select" };
    var l = w.left[w.selL], r = w.right[w.selR];
    if (l.key === r.key) {
      w.matched["L" + w.selL] = true;
      w.matched["R" + w.selR] = true;
      w.selL = -1; w.selR = -1;
      return { kind: "match", done: allMatched(w) };
    }
    var ids = ["L" + w.selL, "R" + w.selR];
    w.wrong[ids[0]] = true; w.wrong[ids[1]] = true;
    return { kind: "wrong", ids: ids };
  }

  function clearWrong(w) {
    if (!w) return;
    w.wrong = {}; w.selL = -1; w.selR = -1;
  }

  /* the Skip key belongs to the first card of a warm-up the learner may skip, nowhere else */
  function skipAllowed(w) {
    return !!w && !!w.skip && w.phase === "card" && w.at === 0;
  }

  /* only a lesson has a warm-up; a review and the unit checkpoint start at their own step */
  function applies(kind) { return kind === "lesson"; }

  return {
    start: start, current: current, nextCard: nextCard, select: select, clearWrong: clearWrong,
    allMatched: allMatched, matchedCount: matchedCount, skipAllowed: skipAllowed, applies: applies
  };
})();
if (typeof module !== "undefined") module.exports = Warmup;
