/* English travel: the three parts a lesson runs in, and the cards of the daily review and the unit quiz.
   MIT License. The pure model of the card shown before each part: one big part name, the one line under it, and
   the row of parts with the current one marked. No DOM, no PAD and no clock; the app draws the card with
   LoLearn.ui and passes its own words in. ES5 on purpose: the app is inlined. */
var Parts = (function () {
  var LESSON = ["warm", "scene", "practice"];

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function fmt(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) {
      return vars && has(vars, k) ? String(vars[k]) : "";
    });
  }
  function isPart(part) { return part === "warm" || part === "scene" || part === "practice" || part === "review" || part === "quiz"; }

  /* T: {partWarm, partScene, partPractice, partReview, partQuiz, partWarmSub, partPracticeSub, partReviewSub,
     partQuizSub}
     opts: {title, teach, due} — the lesson's title in the UI's language, how many words the warm-up teaches and
     how many sentences the review asks today */
  function card(part, T, opts) {
    var o = opts || {};
    if (!isPart(part)) part = "warm";
    /* the review and the unit quiz are not one of the lesson's three steps, so their cards have no row */
    var ids = part === "review" || part === "quiz" ? [] : LESSON.slice();
    function label(id) {
      return id === "warm" ? T.partWarm : id === "scene" ? T.partScene : id === "practice" ? T.partPractice
        : id === "quiz" ? T.partQuiz : T.partReview;
    }
    var sub;
    if (part === "warm") sub = fmt(T.partWarmSub || "", { n: o.teach || 0 });
    else if (part === "scene") sub = String(o.title || "");
    else if (part === "practice") sub = String(T.partPracticeSub || "");
    else if (part === "quiz") sub = String(T.partQuizSub || "");
    else sub = fmt(T.partReviewSub || "", { n: o.due || 0 });
    return {
      part: part, name: label(part), sub: sub,
      parts: ids.map(function (id) { return { id: id, label: label(id), on: id === part }; })
    };
  }

  return { LESSON: LESSON, card: card };
})();
if (typeof module !== "undefined") module.exports = Parts;
