/* English travel: the unit 4 checkpoint. MIT License.
   The unit test is 4-1's whole scene plus 4-3's checkout lines (0-3), with every learner's line a choice. It has
   no free screens and no drill: a free line is skipped, and a wrong choice leaves the step where it is (no oops,
   no hint) so the learner tries again. Pure: no DOM, no PAD and no clock. ES5 on purpose: the app is inlined. */
var UnitTest = (function () {
  var LESSONS = ["u4-1", "u4-3"];
  var CHECK_LINES = 4;          /* 4-3 lines 0-3: the check, Here you go, pay by card, Of course */

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  function each(list, fn) { (Array.isArray(list) ? list : []).forEach(fn); }

  /* every line the learner says in the course, in course order: the pool of wrong sentences */
  function spoken(course) {
    var out = [];
    each(course && course.lessons, function (lesson) {
      if (!isObj(lesson)) return;
      each(lesson.lines, function (line) {
        if (isObj(line) && line.who === "you" && !line.free && typeof line.en === "string" && line.en) out.push(line.en);
      });
    });
    return out;
  }

  /* 2-3 keys: the right sentence and up to two wrong ones, from the line's own wrongs, then this lesson's
     other learner's lines, then the rest of the course's */
  function choicesFor(line, scope, pool, rng) {
    var seen = {}, wrong = [], right = String(line.en || "");
    function add(text) {
      if (typeof text !== "string" || text === "" || text === right || seen[text]) return;
      seen[text] = true;
      wrong.push(text);
    }
    each(line.wrong, function (w) { if (isObj(w)) add(w.en); });
    each(scope, function (l) { if (isObj(l) && l.who === "you" && !l.free) add(l.en); });
    each(pool, add);
    var picked = LoLearn.ex.shuffle(wrong.slice(), rng).slice(0, 2), options;
    /* a line with no other sentence at all still gets a second key: the course has none, but a blank test
       must not become a one-key press */
    if (!picked.length) picked = [right + "?"];
    options = LoLearn.ex.shuffle([right].concat(picked), rng);
    return { choices: options, answer: options.indexOf(right) };
  }

  function build(course, seed) {
    var lessons = {}, pool = spoken(course), steps = [];
    each(course && course.lessons, function (l) { if (isObj(l) && l.id) lessons[l.id] = l; });
    var rng = LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0);
    LESSONS.forEach(function (id) {
      var lesson = lessons[id];
      if (!lesson) return;
      var scope = id === "u4-3" ? (lesson.lines || []).slice(0, CHECK_LINES) : (lesson.lines || []);
      var act = "";
      scope.forEach(function (line) {
        if (!isObj(line) || line.free || line.who === "scene") return;
        if (line.act) act = line.act;
        var base = {
          lesson: id, scene: lesson.scene, who: line.who, en: line.en || "", zh: line.zh || "",
          act: act, actNow: line.act || ""
        };
        if (line.who === "you") {
          var c = choicesFor(line, scope, pool, rng);
          base.kind = "choice";
          base.choices = c.choices;
          base.answer = c.answer;
        } else base.kind = "line";
        steps.push(base);
      });
    });
    return { steps: steps, at: 0, total: steps.length };
  }

  function current(state) {
    if (!state || !Array.isArray(state.steps)) return { kind: "end" };
    return state.at < state.steps.length ? state.steps[state.at] : { kind: "end" };
  }

  function answer(state, choice) {
    var s = current(state);
    if (s.kind === "line") { state.at += 1; return { ok: true, step: s }; }
    if (s.kind === "choice") {
      if (typeof choice !== "number" || !s.choices[choice]) return { ok: false, step: s };
      if (choice !== s.answer) return { ok: false, step: s };
      state.at += 1;
      return { ok: true, step: s };
    }
    return { ok: false, step: s };
  }

  function done(state) { return !state || !Array.isArray(state.steps) || state.at >= state.steps.length; }

  return {
    LESSONS: LESSONS, CHECK_LINES: CHECK_LINES,
    build: build, start: build, current: current, answer: answer, done: done
  };
})();
if (typeof module !== "undefined") module.exports = UnitTest;
