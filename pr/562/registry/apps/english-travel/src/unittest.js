/* English travel: the unit 4 quiz. MIT License.
   The unit's last stop is not a stitched scene: it is ten questions drawn (seeded) from the four lessons' own
   phrases, each asked by one of drill.js's review kinds (english, meaning, fill, order) from the phrase's
   source line, so a question never needs anything the four lessons did not show. The kinds take turns, so every
   one of the four is on the quiz, and the four lessons are all asked; a missed question is the app's business
   (it asks it once more at the end). Pure: no DOM, no PAD and no clock, so a seed builds the same quiz. ES5 on
   purpose: the app is inlined. */
var UnitTest = (function () {
  var COUNT = 10;                                              /* questions in the quiz */
  var KINDS = ["english", "meaning", "fill", "order"];         /* the drill's review kinds, in turn */

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  /* each lesson's phrases, in a seeded order */
  function grouped(course, rng) {
    var out = [];
    var lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
    lessons.forEach(function (lesson) {
      if (!isObj(lesson)) return;
      var list = [];
      (Array.isArray(lesson.phrases) ? lesson.phrases : []).forEach(function (p) {
        if (isObj(p) && p.id) list.push({ lesson: lesson, phrase: p });
      });
      out.push(LoLearn.ex.shuffle(list, rng));
    });
    return out;
  }

  /* the phrases the quiz asks: the four lessons take turns, so every one is in it, up to COUNT */
  function pick(groups) {
    var out = [], more = true;
    while (more && out.length < COUNT) {
      more = false;
      groups.forEach(function (list) {
        if (list.length && out.length < COUNT) { out.push(list.shift()); more = true; }
      });
    }
    return out;
  }

  /* the quiz: [{ex, lesson}] in the order it asks them, and the kinds' order */
  function build(course, seed, lang) {
    var rng = LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0);
    var phrases = pick(grouped(course, rng)), order = LoLearn.ex.shuffle(KINDS.slice(), rng), list = [];
    phrases.forEach(function (rec, i) {
      var kind = order[i % order.length];
      var ex = Drill.review(rec.lesson, rec.phrase, (isFinite(seed) ? Math.floor(seed) : 0) + i * 13, lang, kind);
      if (ex) list.push({ ex: ex, lesson: rec.lesson });
    });
    return { list: list, total: list.length, kinds: order };
  }

  return { COUNT: COUNT, KINDS: KINDS, build: build, start: build };
})();
if (typeof module !== "undefined") module.exports = UnitTest;
