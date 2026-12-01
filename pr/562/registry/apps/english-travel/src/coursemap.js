/* English travel: the course's map. MIT License.
   The app plays whatever units the course holds, each with its own lessons and its own unit quiz. This file is
   the pure model of that map: the units (in COURSE.units order), a unit's order (its lessons, then its test when
   it has two or more lessons), the trip's flat stops (so a path stone has one number across units), the first
   unfinished stop, the quiz's course, the notebook of one lesson's unit and the tip pad's sub line. No DOM, no
   PAD, no clock and no LoLearn: ES5 on purpose, the app is inlined. */
var CourseMap = (function () {
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function fmt(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) {
      return vars && has(vars, k) ? String(vars[k]) : "";
    });
  }

  function testId(unit) { return "u" + unit + "-test"; }

  /* the units the course holds, each {unit, lessons, order, test}; a unit with two or more lessons ends in its
     test, and only the lessons whose objects the course really has are kept */
  function units(course) {
    var byId = {}, lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
    lessons.forEach(function (l) { if (isObj(l) && typeof l.id === "string") byId[l.id] = l; });
    var list = isObj(course) && Array.isArray(course.units) ? course.units : [], out = [];
    list.forEach(function (u) {
      if (!isObj(u) || typeof u.unit !== "number") return;
      var ids = (Array.isArray(u.lessons) ? u.lessons : []).filter(function (id) {
        return typeof id === "string" && !!byId[id];
      });
      var order = ids.slice(), test = "";
      if (ids.length >= 2) { test = testId(u.unit); order.push(test); }
      out.push({ unit: u.unit, lessons: ids, order: order, test: test });
    });
    return out;
  }
  function rec(units, unit) {
    var list = Array.isArray(units) ? units : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].unit === unit) return list[i];
    return null;
  }

  /* the trip's stops, in the trip's unit order: every lesson (no 1..n within its unit) and then the test (no 0),
     each with one number for the whole path, so two units' first stones never share a target */
  function flat(units, tripNums) {
    var out = [], n = 0;
    (Array.isArray(tripNums) ? tripNums : []).forEach(function (unit) {
      var r = rec(units, unit);
      if (!r) return;
      r.lessons.forEach(function (id, i) {
        out.push({ n: n++, unit: unit, id: id, no: i + 1, test: false });
      });
      if (r.test) out.push({ n: n++, unit: unit, id: r.test, no: 0, test: true });
    });
    return out;
  }
  /* the first unfinished stop in trip order: the title's status and the path's way in */
  function firstUnfinished(units, tripNums, done) {
    var stops = flat(units, tripNums), d = Array.isArray(done) ? done : [];
    for (var i = 0; i < stops.length; i++) if (d.indexOf(stops[i].id) < 0) return stops[i];
    return null;
  }
  /* the course a unit's test asks: that unit's lessons only */
  function quizCourse(course, unit) {
    var byId = {}, lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
    lessons.forEach(function (l) { if (isObj(l) && typeof l.id === "string") byId[l.id] = l; });
    var r = rec(units(course), unit), list = [];
    if (r) r.lessons.forEach(function (id) { if (byId[id]) list.push(byId[id]); });
    return { lessons: list };
  }

  /* a lesson count in the UI's language: Chinese numerals for the Chinese app ("三课", "四课") */
  function numText(n, lang) {
    if (lang !== "zh") return String(n);
    var CN = ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
    return n >= 1 && n <= 10 ? CN[n] : String(n);
  }
  function lessonText(template, n, lang) { return fmt(template, { n: numText(n, lang) }); }

  /* the title's status: "1 Arrival · Lesson 2", the quiz's stop by its name, or all done */
  function status(stop, T, name) {
    if (!stop) return T.allDone;
    return name + " · " + (stop.test ? T.partQuiz : fmt(T.lessonAt, { n: stop.no }));
  }

  /* the notebook a lesson's art reads: its own unit's picks, never another unit's */
  function picksFor(picks, lesson) {
    if (!isObj(lesson) || typeof lesson.unit !== "number" || !isObj(picks)) return {};
    var p = picks["u" + lesson.unit];
    return isObj(p) ? p : {};
  }

  /* the money under a tip key: the bill is unit 4's, so another unit's tip pad shows the label alone */
  function optionSub(unit, free, label, tipMoney) {
    var m = /^(\d+)%$/.exec(String(label || ""));
    if (free !== "tip" || unit !== 4 || !m || typeof tipMoney !== "function") return "";
    return tipMoney(Number(m[1]));
  }

  return {
    testId: testId, units: units, rec: rec, flat: flat,
    firstUnfinished: firstUnfinished, quizCourse: quizCourse,
    numText: numText, lessonText: lessonText, fmt: fmt, status: status,
    picksFor: picksFor, optionSub: optionSub
  };
})();
if (typeof module !== "undefined") module.exports = CourseMap;
