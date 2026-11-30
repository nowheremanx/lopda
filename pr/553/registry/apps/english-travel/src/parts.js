/* English travel: the three parts a lesson runs in, and the daily review's card. MIT License.
   The pure model of the card shown before each part: one big part name, the one line under it, and the row of
   parts with the current one marked. No DOM, no PAD and no clock; the app draws the card with LoLearn.ui and
   passes its own words in. ES5 on purpose: the app is inlined. */
var Parts = (function () {
  var LESSON = ["warm", "scene", "practice"];

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function fmt(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) {
      return vars && has(vars, k) ? String(vars[k]) : "";
    });
  }
  function isPart(part) { return part === "warm" || part === "scene" || part === "practice" || part === "review"; }

  /* T: {partWarm, partScene, partPractice, partReview, partWarmSub, partPracticeSub, partReviewSub}
     opts: {title, teach, due} — the lesson's title in the UI's language, how many words the warm-up teaches and
     how many sentences the review asks today */
  function card(part, T, opts) {
    var o = opts || {};
    if (!isPart(part)) part = "warm";
    /* the review is not one of the lesson's three steps, so its card has no row */
    var ids = part === "review" ? [] : LESSON.slice();
    function label(id) {
      return id === "warm" ? T.partWarm : id === "scene" ? T.partScene : id === "practice" ? T.partPractice : T.partReview;
    }
    var sub;
    if (part === "warm") sub = fmt(T.partWarmSub || "", { n: o.teach || 0 });
    else if (part === "scene") sub = String(o.title || "");
    else if (part === "practice") sub = String(T.partPracticeSub || "");
    else sub = fmt(T.partReviewSub || "", { n: o.due || 0 });
    return {
      part: part, name: label(part), sub: sub,
      parts: ids.map(function (id) { return { id: id, label: label(id), on: id === part }; })
    };
  }

  return { LESSON: LESSON, card: card };
})();
if (typeof module !== "undefined") module.exports = Parts;
