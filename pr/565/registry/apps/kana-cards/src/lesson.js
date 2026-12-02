/* 五十音图 / Kana: lessons, reviews and the progress around them. MIT License.
   No DOM, no PAD and no clock: the caller passes today as "YYYY-MM-DD" and an rng, so the app and the tests run
   this same copy. The Leitner boxes stay in src/srs.js; this file only decides what a session asks, and what a
   finished session changes: the lessons done, the day's goal, the streak and the days of the week that were used.
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var KanaLesson = (function () {
  var GOAL = 1;          /* lessons a day; a review also keeps the streak */
  var LOG = 14;          /* the days kept for the week row */
  var DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function isDay(s) { return typeof s === "string" && DAY_RE.test(s); }
  function isInt(n) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n; }

  /* a context for KanaEx from the script's tables and what the learner knows */
  function context(table, roma, pool, rng, voice) {
    return { table: table, roma: roma, pool: pool, rng: rng, voice: !!voice };
  }

  /* lesson n: the new kana two at a time (shown, then asked), a matching board, the new kana asked the other way
     round (or heard, when the phone has a Japanese voice), then two words to spell */
  function build(n, table, roma, rng, voice) {
    var L = KanaCourse.lesson(n);
    if (!L) return [];
    var known = KanaCourse.taught(n), pool = [];
    for (var k in known) pool.push(Number(k));
    var ctx = context(table, roma, pool, rng, voice), q = [], fresh = L.kana;
    function add(type, target) { q.push(KanaEx.make(type, ctx, target)); }
    for (var i = 0; i < fresh.length; i += 2) {
      var pair = fresh.slice(i, i + 2);
      pair.forEach(function (t) { add("intro", t); });
      pair.forEach(function (t) { add("pick", t); });
      /* the board once four kana (or all three of a short row) have been shown, while they are fresh */
      if (i === 2) {
        var board = fresh.slice(0, 4);
        if (board.length < 4) board = board.concat(KanaEx.shuffle(pool.filter(function (p) { return fresh.indexOf(p) < 0; }), rng).slice(0, 4 - board.length));
        if (board.length >= 3) add("match", board);
      }
    }
    KanaEx.shuffle(fresh.slice(), rng).slice(0, 3).forEach(function (t, j) {
      add(voice && j === 1 ? "listen" : "reverse", t);
    });
    words(n, table, rng).forEach(function (w) { add("build", w); });
    return q;
  }

  /* two words to spell, those with a new kana first; before any word is spellable, two or three new kana in a row */
  function words(n, table, rng) {
    var L = KanaCourse.lesson(n), script = table[0] === "あ" ? "hira" : "kata";
    var fresh = {};
    L.kana.forEach(function (k) { fresh[table[k]] = true; });
    var all = KanaEx.shuffle(KanaCourse.wordsFor(script, n, table), rng);
    var withNew = all.filter(function (w) { return w.chars.some(function (ch) { return fresh[ch]; }); });
    var rest = all.filter(function (w) { return withNew.indexOf(w) < 0; });
    var out = withNew.concat(rest).slice(0, 2);
    while (out.length < 2) {
      var ks = KanaEx.shuffle(L.kana.slice(), rng).slice(0, out.length ? 3 : 2);
      out.push({ chars: ks.map(function (k) { return table[k]; }) });
    }
    return out;
  }

  /* the day's review: one question per due kana, in the order srs.js gave, the question's direction alternating */
  function review(due, table, roma, started, rng, voice) {
    var ctx = context(table, roma, started, rng, voice), types = voice ? ["pick", "reverse", "listen"] : ["pick", "reverse"];
    return due.map(function (k, i) { return KanaEx.make(types[i % types.length], ctx, k); });
  }

  /* a missed exercise comes back once at the end of the session, asked afresh */
  function again(ex, table, roma, pool, rng, voice) {
    var ctx = context(table, roma, pool, rng, voice);
    if (ex.type === "match") return KanaEx.make("match", ctx, ex.targets);
    if (ex.type === "build") return KanaEx.make("build", ctx, { chars: ex.chars, zh: ex.zh, en: ex.en });
    return KanaEx.make(ex.type, ctx, ex.target);
  }

  /* ---- progress: { les: {hira: [n...], kata: [...]}, goal: {day, n}, log: [day...] } ---- */

  function readList(src, max) {
    var seen = {}, out = [];
    if (!Array.isArray(src)) return out;
    src.forEach(function (n) { if (isInt(n) && n >= 0 && n < max && !seen[n]) { seen[n] = true; out.push(n); } });
    return out.sort(function (a, b) { return a - b; });
  }

  /* lessons a save made before lessons existed: a lesson whose kana are all in a box counts as done */
  function fromBoxes(boxes) {
    var out = [];
    for (var n = 0; n < KanaCourse.lessonCount(); n++) {
      var all = KanaCourse.lesson(n).kana.every(function (k) { var e = boxes && boxes[String(k)]; return Array.isArray(e) && e[0] >= 1; });
      if (all) out.push(n);
    }
    return out;
  }

  function readProgress(saved, srs) {
    var max = KanaCourse.lessonCount(), s = saved && typeof saved === "object" ? saved : {};
    var les = s.les && typeof s.les === "object" && !Array.isArray(s.les) ? s.les : null;
    var goal = s.goal && isDay(s.goal.day) && isInt(s.goal.n) && s.goal.n >= 0 ? { day: s.goal.day, n: s.goal.n } : { day: "", n: 0 };
    var log = Array.isArray(s.log) ? s.log.filter(isDay).slice(-LOG) : [];
    return {
      les: {
        hira: les ? readList(les.hira, max) : fromBoxes(srs && srs.hira),
        kata: les ? readList(les.kata, max) : fromBoxes(srs && srs.kata)
      },
      goal: goal, log: log
    };
  }

  /* the first lesson not done is the one the path offers; done ones can be taken again */
  function next(done) {
    for (var n = 0; n < KanaCourse.lessonCount(); n++) if (done.indexOf(n) < 0) return n;
    return -1;
  }
  function open(done, n) { var nx = next(done); return done.indexOf(n) >= 0 || n === nx; }

  function goalToday(goal, today) { return goal && goal.day === today ? goal.n : 0; }

  /* a finished lesson: marked done, counted for today's goal, and the day logged */
  function finishLesson(prog, script, n, today) {
    var done = prog.les[script].slice();
    if (done.indexOf(n) < 0) { done.push(n); done.sort(function (a, b) { return a - b; }); }
    var les = { hira: prog.les.hira, kata: prog.les.kata };
    les[script] = done;
    return { les: les, goal: { day: today, n: goalToday(prog.goal, today) + 1 }, log: logDay(prog.log, today) };
  }
  function logDay(log, today) {
    var out = (log || []).filter(function (d) { return d !== today; });
    if (isDay(today)) out.push(today);
    return out.slice(-LOG);
  }

  /* the lesson's new kana join the review: box 1, due tomorrow; a kana already in a box keeps it */
  function enter(boxes, kana, today) {
    kana.forEach(function (k) {
      var e = boxes[String(k)];
      if (!(Array.isArray(e) && e[0] >= 1)) boxes[String(k)] = KanaSRS.applyAnswer(null, true, today);
    });
    return boxes;
  }

  /* the last seven days, oldest first, each true when a lesson or review was finished that day */
  function week(log, today) {
    var out = [];
    for (var i = 6; i >= 0; i--) out.push((log || []).indexOf(KanaSRS.addDays(today, -i)) >= 0);
    return out;
  }

  return { GOAL: GOAL, build: build, review: review, again: again, readProgress: readProgress, next: next, open: open,
    goalToday: goalToday, finishLesson: finishLesson, logDay: logDay, enter: enter, week: week };
})();
