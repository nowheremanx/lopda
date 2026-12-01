/* English for Travel / 英语·旅游篇: the screens, the input and the save. MIT License.
   One canvas over the whole stage, in the four tones, with the lopix12 letters of lo-learn's ui (sdk/LO-LEARN.md).
   A run is one lesson (or the unit test): its scene played through Play (src/play.js), then its drill
   (src/drill.js), then the photo card that finishes it. Everything a screen shows is drawn from plain data, so
   window.__et can say where the targets are. ES5 on purpose: the app is inlined into an iframe with no modules. */
(function () {
  "use strict";

  var LANG = (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh";
  var KEY = "english-travel-state";
  var SAVE_V = SaveDoc.V;
  var SAY_GAP = 1100;          /* the runtime lets an app speak once a second; a call sooner is never queued */

  /* every word of the app's own chrome; the course's own Chinese lines stay Chinese in either UI (design 1) */
  var TXT = {
    zh: {
      title: "英语·旅游篇", you: "你", youSay: "你说：",
      learn: "学习", phrasebook: "短语本", phrEmpty: "先上一课，这里会收着这一课的词句",
      lessonAt: "第 {n} 课", allDone: "全部学完", phrCount: "{n} 个词句",
      reviewDone: "复习完成", statRight: "答对", statUp: "升盒", statTomorrow: "明天", statStreak: "连续",
      streakDays: "连续 {n} 天", quitSubR: "已经答过的会保存",
      subtotal: "小计", tax: "税", total: "总计 {money}", receiptNote: "税是 8.875%。",
      week: ["日", "一", "二", "三", "四", "五", "六"],
      next: "继续", check: "检查", hearWord: "点这里听", noAudio: "不方便听",
      askMeaning: "选出它的意思", askEnglish: "选出它的英文", askHear: "听一听，选出这个单词", askWord: "读一读，选出这个单词",
      askFill: "填上缺的词", right: "对！", answer: "答案：", tapOn: "点一下继续",
      askMatch: "把英文和中文配对", skip: "跳过",
      partWarm: "热身", partScene: "场景", partPractice: "练习", partReview: "复习",
      partQuiz: "单元测验", partQuizSub: "{n}课的词句混在一起考",
      partWarmSub: "先认识 {n} 个词", partPracticeSub: "把刚学的词句再用一遍",
      partReviewSub: "今天有 {n} 句要复习",
      goOn: "继续", serveHint: "点一下，听听英文",
      quitQ: "退出这一课？", quitSub: "这一课的进度不会保存", stay: "继续学", quit: "退出",
      start: "开始", goalFoot: "今日 {n}/{g}", daysTab: "连续 {n} 天",
      reviewBtn: "复习 {n}", reviewNone: "复习", soon: "即将推出",
      unitTest: "关", badge: "单元 {u} 过关", badgeSub: "{n}课的词句都考了一遍",
      phrasesN: "学会 {n} 个词句", unitPhrases: "本单元共 {n} 个词句",
      toPath: "回到路线",
      unreadable: "存档读不出来", noVoice: "英语朗读暂不可用；仍可继续学习。",
      legacy: "此版本不支持英语朗读；仍可继续学习。"
    },
    en: {
      title: "English for Travel", you: "You", youSay: "You say:",
      learn: "Learn", phrasebook: "Phrasebook", phrEmpty: "Finish a lesson and its phrases collect here",
      lessonAt: "Lesson {n}", allDone: "All done", phrCount: "{n} phrases",
      reviewDone: "Review done", statRight: "Right", statUp: "Boxes up", statTomorrow: "Tomorrow", statStreak: "Streak",
      streakDays: "{n}-day streak", quitSubR: "What you answered is kept",
      subtotal: "Subtotal", tax: "Tax", total: "Total {money}", receiptNote: "Tax is 8.875%.",
      week: ["S", "M", "T", "W", "T", "F", "S"],
      next: "Continue", check: "Check", hearWord: "Tap to hear", noAudio: "No audio",
      askMeaning: "Pick its meaning", askEnglish: "Pick its English", askHear: "Listen and pick the word", askWord: "Read it and pick the word",
      askFill: "Fill in the missing word", right: "Right!", answer: "Answer: ", tapOn: "Tap to go on",
      askMatch: "Match each pair", skip: "Skip",
      partWarm: "Warm-up", partScene: "Scene", partPractice: "Practice", partReview: "Review",
      partQuiz: "Unit quiz", partQuizSub: "Phrases from all {n} lessons",
      partWarmSub: "Meet {n} words first", partPracticeSub: "Use what you just learned",
      partReviewSub: "{n} to review today",
      goOn: "Go on", serveHint: "Tap one to hear it",
      quitQ: "Leave this lesson?", quitSub: "This lesson won't be saved", stay: "Stay", quit: "Leave",
      start: "Start", goalFoot: "Goal {n}/{g}", daysTab: "{n}-day streak",
      reviewBtn: "{n} to review", reviewNone: "Review", soon: "Soon",
      unitTest: "T", badge: "Unit {u} passed", badgeSub: "All {n} lessons' phrases",
      phrasesN: "{n} new phrases", unitPhrases: "{n} phrases in the unit",
      toPath: "Back to the path",
      unreadable: "Save can't be read", noVoice: "English speech is unavailable; you can keep studying.",
      legacy: "English speech needs a newer handheld; keep studying."
    }
  }[LANG];
  var TT = (function () { var t = {}, k; for (k in TXT) if (has(TXT, k)) t[k] = TXT[k]; t.lang = "zh"; return t; })();

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return vars && has(vars, k) ? String(vars[k]) : ""; }); }
  function sfx(name) { if (typeof PAD !== "undefined" && PAD.sfx) PAD.sfx(name); }
  function clamp(n, lo, hi) { return n < lo ? lo : n > hi ? hi : n; }
  function today() { return LoLearn.srs.dayKey(new Date()); }

  /* ---------- the course: whatever units COURSE.units holds, each with its own lessons and quiz ---------- */
  var LESSONS = (typeof COURSE !== "undefined" && COURSE && Array.isArray(COURSE.lessons)) ? COURSE.lessons : [];
  var BY_ID = {};
  LESSONS.forEach(function (l) { if (l && l.id) BY_ID[l.id] = l; });
  var LESSON_IDS = LESSONS.map(function (l) { return l.id; });
  /* every phrase of the course, in course order, and the way back from a review's phrase id */
  var PHRASES = [], PHRASE_OF = {};
  LESSONS.forEach(function (l) {
    (Array.isArray(l.phrases) ? l.phrases : []).forEach(function (p) {
      if (!p || !p.id) return;
      var rec = { lesson: l, phrase: p };
      PHRASES.push(rec);
      PHRASE_OF[p.id] = rec;
    });
  });
  /* the whole trip, unit by unit; a unit without lessons is a sign until its lessons arrive */
  var TRIP = [
    { n: 1, zh: "抵达", en: "Arrival" },
    { n: 2, zh: "出行", en: "Transit" },
    { n: 3, zh: "酒店", en: "Hotel" },
    { n: 4, zh: "吃", en: "Eating" },
    { n: 5, zh: "逛街", en: "Shops" },
    { n: 6, zh: "麻烦", en: "Trouble" }
  ];
  var TRIP_NUMS = TRIP.map(function (u) { return u.n; });
  /* the course's units (each lesson, then its quiz when it has two or more), and the trip's flat stops */
  var UNITS = CourseMap.units(COURSE);
  var STOPS = CourseMap.flat(UNITS, TRIP_NUMS);
  /* the save's order: every stop of every unit, so an old save's ids stay its own */
  var ORDER = [];
  UNITS.forEach(function (u) { u.order.forEach(function (id) { ORDER.push(id); }); });

  function tripOf(n) {
    for (var i = 0; i < TRIP.length; i++) if (TRIP[i].n === n) return TRIP[i];
    return null;
  }
  function unitRec(n) { return CourseMap.rec(UNITS, n); }
  function unitOrder(n) { var r = unitRec(n); return r ? r.order : []; }
  function unitLessons(n) { var r = unitRec(n); return r ? r.lessons : []; }
  function testOf(n) { var r = unitRec(n); return r ? r.test : ""; }
  /* the unit of the lesson being played (or of the quiz being taken), 0 outside a run */
  function runUnit() {
    var l = run && run.playOf ? BY_ID[run.playOf] : null;
    if (l && typeof l.unit === "number") return l.unit;
    return run && typeof run.unit === "number" ? run.unit : 0;
  }
  /* a unit's name on the path and the title ("4 吃" / "4 Eating") */
  function tripName(n) {
    var u = tripOf(n);
    return u ? u.n + " " + (LANG === "en" ? u.en : u.zh) : String(n);
  }

  /* ---------- the save: {v, srs, prog, picks, seen}; junk is dropped, never written before the first read ---------- */
  var data = SaveDoc.blank();
  var loaded = false, settled = false, saveBlocked = false, notice = "";
  var screen = "title";
  var PM = { scroll: 0, blink: true, keys: false, focus: "", center: true, maxScroll: 0, path: null };
  var PB = { scroll: 0, maxScroll: 0, sel: 0, rows: [], total: 0 };
  var titleRow = 0, titleCanvas = null, titleMenu = null, titleSig = "";
  var run = null;
  /* leaving (lo-learn 0.4.0, runtime 1.9.0): the runtime's ◂ is this app's back key on every screen but the title,
     and HOME must be held while a lesson is half done. Then no screen draws a quit cross of its own (two backs a
     finger apart were mixed up; owner, 2026-12-01). On an older runtime nothing changes. */
  var NOQUIT = LoLearn.leave.supported();
  var Views = {};
  Object.keys(LoLearn.views).forEach(function (k) {
    var v = LoLearn.views[k];
    Views[k] = typeof v !== "function" ? v : function (s, m, T) { if (m) m.noQuit = NOQUIT; return v(s, m, T); };
  });
  /* only a lesson or a unit test half done loses anything: a review keeps every answer, a finished one is saved */
  function syncLeave() {
    var busy = screen === "run" && !!run && run.kind !== "review" && run.step !== "done" && run.step !== "photo";
    LoLearn.leave(screen === "title" ? null : onBack, busy ? quitSub() : null);
  }
  function onBack() {
    var t = byTouch;
    onKey("b");
    byTouch = t;
  }
  var scr = null, canvas = null, targets = [], guard = null, guardKey = "";
  var byTouch = false, drag = null, blinkTimer = null, raf = 0, lastPaintAt = 0, warmTimer = null, warmSayTimer = null, drawnDialog = null;

  /* the quit box's second line: a review keeps what was answered, a lesson is not saved. TT is the table the
     kit's views draw from, so its value follows the run too (the app's own dialog calls quitSub()). */
  function quitSub() { return run && run.kind === "review" ? TXT.quitSubR : TXT.quitSub; }
  Object.defineProperty(TT, "quitSub", { get: quitSub, enumerable: true, configurable: true });

  function save() {
    if (!loaded || saveBlocked) return;
    if (typeof PAD === "undefined" || !PAD.save) return;
    PAD.save(KEY, {
      v: SAVE_V,
      srs: { boxes: data.srs.boxes, days: data.srs.days },
      prog: { les: data.prog.les, goal: data.prog.goal, log: data.prog.log },
      picks: data.picks,
      seen: data.seen
    });
  }
  function applyLoad(res) {
    data = res.doc;
    saveBlocked = !res.canWrite;
    loaded = !res.unreadable;
    notice = res.unreadable ? TXT.unreadable : "";
    settled = true;
    render();
  }

  /* ---------- the phone's English voice ----------
     PAD.say speaks once a second and answers "unavailable" to a call inside that second, so the app never calls
     twice inside SAY_GAP and never queues: a line that comes too soon is simply not read. Only two misses in a
     row, each with the gap respected, count as no voice; the session then goes quiet and reading. */
  var lastSay = -1e9, sayMisses = 0, voiceOk = true;
  function voiceApi() {
    return typeof PAD !== "undefined" && !!PAD.say && !!PAD.say.languages && PAD.say.languages.indexOf("en") >= 0;
  }
  function hasVoice() { return voiceOk && voiceApi(); }
  function voiceOn() { return hasVoice() && !!run && !run.noAudio; }
  function say(text, asked) {
    if (!text) return false;
    if (!hasVoice()) {
      if (asked && typeof PAD !== "undefined" && !PAD.say) notice = TXT.legacy;
      return false;
    }
    if (!asked && run && run.noAudio) return false;
    var now = Date.now();
    /* never queued: the older line keeps its second; false says the call did not go out */
    if (now - lastSay < SAY_GAP) return false;
    lastSay = now;
    PAD.say(text, { lang: "en" }).then(function (r) {
      if (r === "unavailable") {
        sayMisses += 1;
        if (sayMisses >= 2) noVoice();
      } else {
        sayMisses = 0;
        voiceOk = true;
      }
    }, function () { sayMisses += 1; });
    return true;
  }
  function noVoice() {
    voiceOk = false;
    notice = TXT.noVoice;
    if (!run) return;
    if (run.step === "drill" && run.phase === "ask") goQuiet();
    else { run.noAudio = true; render(); }
  }
  /* an english question's sentence is read once the learner is right, never while it shows. PAD.say refuses a
     call inside its second, so one timer tries again after the gap — for that answer, and nothing else. */
  var drillSayTimer = null;
  function stopDrillSay() { if (drillSayTimer) { clearTimeout(drillSayTimer); drillSayTimer = null; } }
  function sayAnswer(ex) {
    if (!ex || !ex.say || !voiceOn()) return;
    if (say(ex.say)) { stopDrillSay(); return; }
    var wait = Math.max(80, lastSay + SAY_GAP - Date.now() + 20);
    stopDrillSay();
    drillSayTimer = setTimeout(function () {
      drillSayTimer = null;
      if (!run || run.step !== "drill" || run.phase !== "fb" || run.dialog || run.ex !== ex) return;
      say(ex.say);
    }, wait);
  }

  /* ---------- the scene: a 160 x 96 picture drawn every frame while a scene shows ---------- */
  var PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96) };
  var PEN = { W: 160, H: 96, buf: PIC.px };
  function talkNow() {
    if (!run || run.step !== "play" || !run.moment) return null;
    if (run.moment.talk) return run.moment.who === "you" ? "you" : run.moment.who;
    if (Date.now() < run.talkUntil) return run.talkWho;
    return null;
  }
  function drawPicture(name, act, still, at) {
    var sc = name ? Scenes[name] : null;
    if (!sc) return null;
    /* the serve act keeps its dishes after the moment: the table is still full while the next lines play */
    var show = act === "serve" && run && run.served ? run.served : null;
    var t = at !== undefined ? at : still ? (show ? 6000 : 0) : show ? serveTime() : Math.max(0, Date.now() - (run ? run.sceneT0 : 0));
    PIC.px.fill(3);
    sc.draw(PEN, t, { talk: still ? null : talkNow(), act: act || "", show: show, picks: scenePicks() });
    return PIC;
  }
  /* the notebook the drawings read: Play's first value for every branch under the learner's saved picks of the
     lesson's own unit, so a cup or a bag and resolveShow agree even before the learner has answered in this run */
  function scenePicks() {
    if (run && run.play) return Play.resolvedPicks(run.play);
    return CourseMap.picksFor(data.picks, run && run.playOf ? BY_ID[run.playOf] : null);
  }
  /* ms since the meal started arriving (the serve moment's own clock, not the scene's) */
  function serveTime() { return Math.max(0, Date.now() - (run && run.serveT0 ? run.serveT0 : 0)); }

  /* the play's own progress row: the lines behind us out of the lesson's lines */
  function playTotal() {
    if (run && run.step === "warm" && run.warm) return run.warm.total;
    var l = run && run.playOf ? BY_ID[run.playOf] : null;
    return l ? l.lines.length : 0;
  }
  function playDone() {
    if (run && run.step === "warm" && run.warm) {
      return run.warm.at + (run.warm.phase === "match" && Warmup.allMatched(run.warm) ? 1 : 0);
    }
    var t = playTotal();
    return run && run.play ? clamp(t - run.play.queue.length, 0, t) : 0;
  }

  /* ---------- the check: 4-2's order on 4-3's bill ---------- */
  var DEFAULT_PICKS = { drink: "iced tea", starter: "soup of the day", main: "burger" };
  function unitPicks() {
    /* a lesson uses what 4-2 stored; before any order it is the menu's default */
    var p = data.picks && data.picks.u4;
    if (isObj(p) && (p.drink || p.starter || p.main || p.dessert)) return p;
    return DEFAULT_PICKS;
  }
  function billNow() { var p = unitPicks(); return Play.bill(p, Play.tipPctOf(p)); }
  function receiptData() {
    var b = billNow();
    return {
      items: b.items.map(function (it) { return { name: it.name, cents: it.cents, price: Play.money(it.cents) }; }),
      subtotal: Play.money(b.subtotal), tax: Play.money(b.tax), total: Play.money(b.total),
      note: TXT.receiptNote
    };
  }
  /* the receipt is the check line itself (4-3's "Here you go."), not every line until the next act: the bill is
     unit 4's, so no other unit draws it */
  function receiptOn() {
    if (!run || runUnit() !== 4) return false;
    if (run.step === "play") return !!(run.play && run.play.line && run.play.line.act === "check");
    return false;
  }
  function drawReceipt() {
    var col = scr.column(), b = billNow();
    var rows = b.items.length + 2 + 1;
    var h = 8 + rows * 13, card = { x: col.x - 2, y: scr.H - 4 - h, w: col.w + 4, h: h };
    var x = card.x + 6, w = card.w - 12, y = card.y + 4;
    scr.cover(card.x, card.y, card.w, card.h);
    scr.card(card);
    function moneyRow(name, money) {
      var pw = scr.measure(money, 1);
      scr.text(scr.clip(name, w - pw - 6, 1), x, y, scr.INK, 1);
      scr.text(money, x + w - pw, y, scr.INK, 1);
      y += 13;
    }
    b.items.forEach(function (it) { moneyRow(it.name, Play.money(it.cents)); });
    moneyRow(TXT.subtotal, Play.money(b.subtotal));
    moneyRow(TXT.tax, Play.money(b.tax));
    scr.center(scr.clip(TXT.receiptNote, w, 1), x, w, y, scr.DARK, 1);
    return card;
  }

  function speakerName(who, lesson) {
    if (who === "you") return TXT.you;
    var cast = lesson && isObj(lesson.cast) ? lesson.cast[who] : null;
    if (!cast) return who || "";
    return LANG === "en" ? (cast.en || cast.zh || who) : (cast.zh || cast.en || who);
  }
  function localized(title) {
    if (!isObj(title)) return "";
    return LANG === "en" ? (title.en || title.zh || "") : (title.zh || title.en || "");
  }

  /* ---------- the lesson run ---------- */
  function startRun(ids, kind) {
    stopBlink();
    run = {
      kind: kind, ids: ids.slice(), at: 0, step: "part", part: "", due: null, seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: ids[0] || "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      serveT0: 0, served: null, serveSel: -1, serveBoxes: null, labelBox: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0 }, total: 0, done: 0, act: "", scene: "", photo: null, totalLine: "",
      warm: null, warmSaid: -1, warmGuard: 0
    };
    screen = "run";
    notice = "";
    /* a new session listens again: a phone that would not speak last time gets a fresh try, and a runtime with
       no PAD.say at all goes straight to reading */
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("warm");
  }
  function stopWarmTimer() { if (warmTimer) { clearTimeout(warmTimer); warmTimer = null; } }
  function stopWarmSayTimer() { if (warmSayTimer) { clearTimeout(warmSayTimer); warmSayTimer = null; } }
  /* the English is said once on show. If PAD.say's once-a-second gap swallowed the call, one timer tries again
     after the gap; a screen change or another card clears it. noAudio means no automatic call at all. */
  function sayWarmCard() {
    if (!run || run.step !== "warm" || !voiceOn()) { stopWarmSayTimer(); return; }
    var c = Warmup.current(run.warm);
    if (c.kind !== "card" || !c.card || run.warmSaid === c.index) { stopWarmSayTimer(); return; }
    if (say(c.card.en)) {
      run.warmSaid = c.index;
      stopWarmSayTimer();
      return;
    }
    var wait = Math.max(80, lastSay + SAY_GAP - Date.now() + 20);
    stopWarmSayTimer();
    warmSayTimer = setTimeout(function () {
      warmSayTimer = null;
      if (!run || run.step !== "warm") return;
      var now = Warmup.current(run.warm);
      if (now.kind !== "card" || !now.card || run.warmSaid === now.index) return;
      sayWarmCard();
    }, wait);
  }
  /* ---------- the card between the parts ----------
     A lesson runs in three parts (warm-up, scene, practice) and the daily review is its own one; before each,
     the app shows a card that names it, says one line about it and marks it in a row of the parts. A tap or A
     goes on, never a clock: the learner decides when the next part starts. */
  function showPart(part) {
    if (!run) return;
    run.step = "part";
    run.part = part;
    run.dialog = false; run.keys = false; run.focus = "";
    stopWarmTimer();
    stopWarmSayTimer();
    stopDrillSay();
    render();
  }
  function partNext() {
    if (!run || run.step !== "part") return;
    sfx("tap");
    if (run.part === "warm") { startWarm(run.ids[0]); return; }
    if (run.part === "scene") { startPlay(run.playOf || run.ids[0]); return; }
    if (run.part === "practice") { startDrill(); return; }
    if (run.part === "review") { beginReview(); return; }
    if (run.part === "quiz") { beginQuiz(); return; }
  }
  /* the card's words: the part's name, its one line, and the row of the lesson's three parts (none for the
     review, which is not one of them). The quiz's line takes the unit's own lesson count. */
  function partText() {
    if (!run || run.part !== "quiz") return TT;
    var t = {}, k;
    for (k in TT) if (has(TT, k)) t[k] = TT[k];
    t.partQuizSub = CourseMap.lessonText(TXT.partQuizSub, unitLessons(run.unit).length, LANG);
    return t;
  }
  function partCard() {
    var lesson = BY_ID[(run && (run.playOf || run.ids[0]))] || null;
    return Parts.card(run ? run.part : "warm", partText(), {
      title: lesson ? localized(lesson.title) : "",
      teach: lesson && Array.isArray(lesson.teach) ? lesson.teach.length : 0,
      due: run && run.due ? run.due.length : 0
    });
  }

  /* a lesson starts with its warm-up: a card per teach item, then one match board, then the scene */
  function startWarm(id) {
    var lesson = BY_ID[id];
    if (!lesson) { leaveRun(); return; }
    run.playOf = id;
    /* only a lesson has a warm-up: reviews and the unit quiz go straight to their own start */
    if (!Warmup.applies(run.kind)) { showPart("scene"); return; }
    run.warm = Warmup.start(lesson, run.seed, data.prog.les.indexOf(id) >= 0);
    if (!run.warm.cards.length) { showPart("scene"); return; }
    run.step = "warm";
    run.total = run.warm.total;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    run.warmSaid = -1;
    stopWarmSayTimer();
    sayWarmCard();
    render();
  }
  function startPlay(id) {
    var lesson = BY_ID[id];
    if (!lesson) { leaveRun(); return; }
    stopWarmTimer();
    stopWarmSayTimer();
    run.step = "play";
    run.warm = null;
    run.playOf = id;
    run.act = "";                 /* every scene starts at the lesson's own first act */
    run.play = Play.start(lesson, data.picks["u" + lesson.unit] || {}, (run.seed + run.at * 37) >>> 0);
    run.sceneT0 = Date.now();
    run.talkUntil = 0; run.talkWho = null;
    run.dialog = false; run.keys = false; run.focus = "";
    syncMoment();
    render();
  }
  /* the moment just changed: what the other person says is read once, and their mouth keeps moving a moment */
  function syncMoment() {
    var cur = Play.current(run.play);
    run.moment = cur;
    run.serveSel = -1;
    run.serveBoxes = null;
    run.labelBox = null;
    /* the photo card keeps the last act that was the room, never the dish close-up */
    if (cur && cur.act && cur.act !== "serve") run.act = cur.act;
    if (cur && cur.kind === "serve") {
      run.serveT0 = Date.now();
      run.served = cur.show.map(function (d) { return d.item; });
    } else if (!cur || cur.act !== "serve") {
      run.served = null;
    }
    if (cur && cur.talk) {
      run.talkUntil = Date.now() + 1200;
      run.talkWho = cur.who;
      if (cur.en) say(cur.en);
    }
  }
  function storePicks() {
    var lesson = BY_ID[run.playOf];
    if (!lesson) return;
    data.picks["u" + lesson.unit] = Play.picks(run.play);
    save();
  }
  function advancePlay(choice) {
    if (!run || run.step !== "play") return;
    var before = run.moment;
    /* a branch's answer is the unit notebook's pick, saved like a menu's (the serve later reads it) */
    var branchPick = before && before.kind === "choice" && run.play.line ? run.play.line.pick : "";
    Play.answer(run.play, choice);
    if (before && before.kind === "free") {
      storePicks();
      /* 4-3's tip: the next card carries what was actually paid, tax and tip included */
      if (before.free === "tip" && run.playOf === "u4-3") {
        run.totalLine = fmt(TXT.total, { money: Play.money(billNow().total) });
      }
    } else if (branchPick && run.play.line && run.play.line.said) {
      storePicks();
    }
    var next = Play.current(run.play);
    if (next.kind === "end") { endPlay(); return; }
    syncMoment();
    render();
  }
  function endPlay() {
    var lesson = BY_ID[run.playOf];
    var cur = Play.current(run.play);
    /* the photo card shows the room at its last act; a "serve" act there would be the dish close-up */
    if (cur.act && cur.act !== "serve") run.act = cur.act;
    if (lesson) run.scene = lesson.scene;
    storePicks();
    showPart("practice");
  }

  /* ---------- the drill: the lesson's questions, a miss asked once more at the end ---------- */
  function makeSession(pairs, seed) {
    var list = pairs.slice(), at = 0, misses = [], second = false;
    return {
      pair: function () { return at < list.length ? list[at] : null; },
      answer: function (ok) {
        if (at >= list.length) return;
        if (!ok) misses.push(list[at]);
        at += 1;
        if (at >= list.length && !second && misses.length) {
          second = true;
          var extra = [];
          misses.forEach(function (m) {
            var fresh = Drill.again(m.ex, m.lesson, seed + 1, LANG);
            if (fresh) { fresh.redo = true; extra.push({ ex: fresh, lesson: m.lesson }); }
          });
          list = list.concat(extra);
        }
      },
      count: function () { return list.length; },
      index: function () { return at; }
    };
  }
  function startDrill() {
    var seed = run.seed + 101, pairs = [];
    run.ids.forEach(function (id, i) {
      var lesson = BY_ID[id];
      if (!lesson) return;
      Drill.build(lesson, seed + i * 7, LANG).forEach(function (ex) { pairs.push({ ex: ex, lesson: lesson }); });
    });
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0 };
    run.dialog = false;
    stopFrames();
    nextExercise();
  }

  /* ---------- the daily review: one question per phrase due today ---------- */
  /* the review opens on its own card (复习, "today N sentences"), then beginReview builds the questions */
  function startReview() {
    var due = duePhraseIds();
    if (!due.length) { sfx("err"); return; }
    stopBlink();
    stopFrames();
    run = {
      kind: "review", ids: [], at: 0, step: "part", part: "review", due: due,
      seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0, up: 0 }, total: due.length, done: 0, act: "", scene: "", photo: null, end: null
    };
    screen = "run";
    notice = "";
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("review");
  }
  function beginReview() {
    var seed = run.seed, pairs = [];
    (run.due || []).forEach(function (id, i) {
      var rec = PHRASE_OF[id];
      if (!rec) return;
      var kind = Drill.REVIEW_TYPES[i % Drill.REVIEW_TYPES.length];
      var ex = Drill.review(rec.lesson, rec.phrase, seed + i * 13, LANG, kind);
      if (ex) pairs.push({ ex: ex, lesson: rec.lesson });
    });
    if (!pairs.length) { sfx("err"); leaveRun(); return; }
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0, up: 0 };
    run.total = (run.due || []).length;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    stopFrames();
    nextExercise();
  }
  function weekLabels() {
    var out = [], t = today();
    for (var i = 6; i >= 0; i--) {
      var d = LoLearn.srs.addDays(t, -i);
      out.push(TXT.week[new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay()]);
    }
    return out;
  }
  function finishReview() {
    var t = today();
    run.step = "done";
    stopFrames();
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    data.prog.log = LoLearn.progress.logDay(data.prog.log, t);
    var tomorrow = LoLearn.srs.dueList(data.srs.boxes, LoLearn.srs.addDays(t, 1), phraseIds(), 0, 0).due.filter(function (id) {
      return !!PHRASE_OF[id];
    }).length;
    run.end = {
      title: TXT.reviewDone, sub: "",
      stats: [
        [TXT.statRight, (run.res.right || 0) + "/" + ((run.res.right || 0) + (run.res.wrong || 0))],
        [TXT.statUp, String(run.res.up || 0)],
        [TXT.statTomorrow, String(tomorrow)]
      ],
      week: LoLearn.progress.week(data.prog.log, t),
      weekLabels: weekLabels(),
      goal: fmt(TXT.streakDays, { n: data.srs.days.streak })
    };
    sfx("win");
    save();
    render();
  }

  /* ---------- a unit's quiz: ten questions from that unit's lessons' phrases ---------- */
  /* the last stone is not a stitched scene (a coffee shop then a restaurant bill made no sense): it opens on its
     part card, then asks that unit's phrases by english, meaning, fill and order, a miss again at the end */
  function startUnitTest(unit) {
    stopBlink();
    stopFrames();
    run = {
      kind: "test", unit: unit, ids: [], at: 0, step: "part", part: "quiz", due: null, seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0 }, total: 0, done: 0, act: "", scene: "", photo: null, end: null,
      totalLine: ""
    };
    screen = "run";
    notice = "";
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("quiz");
  }
  function beginQuiz() {
    var seed = run.seed, quiz = UnitTest.start(CourseMap.quizCourse(COURSE, run.unit), seed, LANG), pairs = [];
    (quiz.list || []).forEach(function (q) { if (q && q.ex) pairs.push({ ex: q.ex, lesson: q.lesson }); });
    if (!pairs.length) { sfx("err"); leaveRun(); return; }
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0 };
    run.total = pairs.length;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    stopFrames();
    nextExercise();
  }
  function finishUnitTest() {
    var t = today(), unit = run.unit || 4, count = unitLessons(unit).length;
    run.step = "done";
    stopFrames();
    data.prog = LoLearn.progress.finishLesson(data.prog, CourseMap.testId(unit), t);
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    run.end = {
      title: fmt(TXT.badge, { u: unit }), sub: CourseMap.lessonText(TXT.badgeSub, count, LANG),
      stats: [
        [TXT.statRight, (run.res.right || 0) + "/" + ((run.res.right || 0) + (run.res.wrong || 0))],
        [TXT.statStreak, String(data.srs.days.streak)]
      ],
      week: LoLearn.progress.week(data.prog.log, t),
      weekLabels: weekLabels(),
      goal: fmt(TXT.streakDays, { n: data.srs.days.streak })
    };
    sfx("win");
    save();
    render();
  }

  function warmView() {
    var cur = Warmup.current(run.warm), out, m, col;
    if (cur.kind === "card") {
      col = scr.column();
      m = {
        ex: { big: cur.card.en, small: cur.card.zh },
        total: playTotal(), done: playDone(), voice: voiceOn(), keys: run.keys, focus: run.focus,
        dialog: run.dialog
      };
      out = Views.intro(scr, m, TT);
      if (!run.dialog && Warmup.skipAllowed(run.warm)) {
        var key = { x: col.x + Math.floor(col.w / 2) - 30, y: scr.H - scr.bottomGap() - 22 - 26, w: 60, h: 22 };
        scr.cover(key.x, key.y, key.w, key.h);
        scr.button(key, TXT.skip, { focus: focusOn(run, "skip") });
        out.push({ id: "skip", r: key });
      }
      return out;
    }
    if (cur.kind === "match") {
      var w = run.warm, fm = /^[LR](\d+)$/.exec(run.keys && run.focus || "");
      /* the cursor's row is brought into view (the rows of the last paint; the first paint has none and starts at 0) */
      if (fm && w.rows && w.rows[+fm[1]] && !(drag && drag.moved) && !flick.moving()) {
        var row = w.rows[+fm[1]];
        if (row.y < (w.scroll || 0)) w.scroll = row.y;
        else if (row.y + row.h > (w.scroll || 0) + w.view) w.scroll = row.y + row.h - w.view;
      }
      w.scroll = clamp(Math.round(w.scroll || 0), 0, w.scrollMax || 0);
      m = {
        ex: { left: w.left, right: w.right }, scroll: w.scroll,
        matched: w.matched, wrong: w.wrong, selL: w.selL, selR: w.selR,
        total: playTotal(), done: playDone(), keys: run.keys, focus: run.focus, dialog: run.dialog
      };
      out = Views.match(scr, m, TT);
      /* the board may be taller than the screen: a long phrase takes two lines and the board scrolls (kit 0.2.0) */
      w.scrollMax = out.scrollMax || 0; w.rows = out.rows || null; w.view = out.view || 0;
      if (w.scroll > w.scrollMax) { w.scroll = w.scrollMax; return warmView(); }
      return out;
    }
    return [];
  }
  function warmNextCard() {
    if (!run || run.step !== "warm") return;
    stopWarmSayTimer();
    Warmup.nextCard(run.warm);
    run.keys = false; run.focus = ""; run.warmSaid = -1;
    if (run.warm.phase === "match") {
      run.warmGuard = Date.now() + 400;      /* a double tap on the last Continue must not pick a pair */
      stopWarmSayTimer();
    } else sayWarmCard();
    render();
  }
  function warmActivate(id) {
    var cur = Warmup.current(run.warm);
    if (!cur || cur.kind === "done") return;
    if (cur.kind === "card") {
      if (id === "hear") {
        /* with no voice the card itself is just another Continue key */
        if (voiceOn()) {
          stopWarmSayTimer();
          if (say(cur.card.en, true)) run.warmSaid = cur.index;
          else sayWarmCard();
          return;
        }
        id = "next";
      }
      if (id !== "next" && id !== "skip") return;
      if (id === "skip" && !Warmup.skipAllowed(run.warm)) return;
      sfx("tap");
      if (id === "skip") { showPart("scene"); return; }
      warmNextCard();
      return;
    }
    if (cur.kind !== "match") return;
    if (Date.now() < (run.warmGuard || 0)) return;
    if (!id || (id.charAt(0) !== "L" && id.charAt(0) !== "R")) return;
    var side = id.charAt(0), idx = Number(id.slice(1));
    if (!(idx >= 0) || id.length < 2) return;
    var r = Warmup.select(run.warm, side, idx);
    if (r.kind === "none") return;
    if (r.kind === "match") {
      sfx("ok");
      if (r.done) {
        run.keys = false; run.focus = "";
        render();
        stopWarmTimer();
        warmTimer = setTimeout(function () {
          warmTimer = null;
          if (run && run.step === "warm") showPart("scene");
        }, 450);
      } else {
        warmFocusNext();
        render();
      }
    } else if (r.kind === "wrong") {
      sfx("miss");
      run.keys = false; run.focus = "";
      render();
      stopWarmTimer();
      warmTimer = setTimeout(function () {
        warmTimer = null;
        if (!run || run.step !== "warm") return;
        Warmup.clearWrong(run.warm);
        warmFocusNext();
        render();
      }, 650);
    } else {
      warmFocusNext();
      render();
    }
  }

  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function splitGaps(text, gaps) {
    var parts = [], rest = String(text), i;
    for (i = 0; i < gaps.length; i++) {
      var g = gaps[i], m = new RegExp("(^|[^A-Za-z0-9'])" + escapeRe(g) + "(?=[^A-Za-z0-9']|$)", "i").exec(rest);
      if (!m) { parts.push(rest); rest = ""; continue; }
      var start = m.index + m[1].length;
      parts.push(rest.slice(0, start));
      parts.push(null);
      rest = rest.slice(start + g.length);
    }
    parts.push(rest);
    return parts;
  }
  function findingLine(lesson, word) {
    var lines = lesson && Array.isArray(lesson.lines) ? lesson.lines : [];
    var re = new RegExp("(^|[^A-Za-z0-9'])" + escapeRe(word) + "(?=[^A-Za-z0-9']|$)", "i");
    for (var i = 0; i < lines.length; i++) if (lines[i] && re.test(String(lines[i].en || ""))) return lines[i];
    return null;
  }
  function quiet(ex, lesson) {
    if (!ex || ex.type !== "listen") return ex;
    var word = String(ex.say || ""), line = findingLine(lesson, word), copy, k;
    if (!line) {
      copy = {};
      for (k in ex) if (has(ex, k)) copy[k] = ex[k];
      copy.big = word; copy.ask = "askWord"; copy.autoSay = false;
      return copy;
    }
    return {
      type: "fill", view: "fill", target: ex.target, reading: true,
      parts: splitGaps(line.en, [word]), gapWords: [word],
      tiles: ex.options.map(function (o) { return o.text; }),
      hint: line.zh || "", answer: word
    };
  }
  function goQuiet() {
    if (!run) return;
    run.noAudio = true;
    var pair = run.drill ? run.drill.pair() : null;
    if (pair && run.ex && run.ex.type === "listen") {
      run.ex = quiet(pair.ex, pair.lesson);
      setupAsk();
    }
    render();
  }
  function setupAsk() {
    run.phase = "ask"; run.fb = null; run.sel = -1; run.placed = []; run.filled = [];
    var n = 0, i;
    if (run.ex && run.ex.view === "fill") (run.ex.parts || []).forEach(function (p) { if (p === null) n++; });
    for (i = 0; i < n; i++) run.filled.push(null);
    if (run.ex && run.ex.autoSay) say(run.ex.say);
  }
  function nextExercise() {
    stopDrillSay();
    var pair = run.drill ? run.drill.pair() : null;
    if (!pair) {
      if (run.kind === "review") finishReview();
      else if (run.kind === "test") finishUnitTest();
      else startPhoto();
      return;
    }
    run.ex = run.noAudio ? quiet(pair.ex, pair.lesson) : pair.ex;
    run.total = run.drill.count();
    run.done = run.drill.index();
    run.dialog = false; run.keys = false; run.focus = "";
    setupAsk();
    render();
  }
  function checkDrill(answer) {
    if (!run || run.step !== "drill" || run.phase !== "ask" || !run.ex) return;
    var r = LoLearn.ex.check(run.ex, answer);
    if (r.ok) run.res.right++; else run.res.wrong++;
    /* the phrase's box moves on a review's first ask; a mistaken phrase asked again at the end is not counted twice */
    if (run.kind === "review" && run.ex.review && !run.ex.redo) {
      var pid = run.ex.target && run.ex.target.phrase;
      var was = data.srs.boxes[pid] ? data.srs.boxes[pid][0] : 0;
      var nb = LoLearn.srs.applyAnswer(data.srs.boxes[pid] || null, r.ok, today());
      data.srs.boxes[pid] = nb;
      if (r.ok && nb[0] > was) run.res.up = (run.res.up || 0) + 1;
      save();
    }
    run.drill.answer(r.ok);
    run.phase = "fb";
    /* the words of a right answer are on the screen already (the marked key, the built line, the filled gap), so
       the bar says only "Right!"; a miss still shows the right answer */
    run.fb = { ok: r.ok, title: r.ok ? TXT.right : TXT.answer, line: r.ok ? "" : r.answer };
    run.total = run.drill.count();
    run.done = run.drill.index();
    run.focus = "next"; run.keys = false;
    sfx(r.ok ? "ok" : "miss");
    if (r.ok && run.ex.type === "english") sayAnswer(run.ex);
    render();
  }

  /* ---------- the photo card: the scene at its last act, the lesson, the phrases it gave ---------- */
  function startPhoto() {
    var t = today(), count = 0;
    run.step = "photo";
    stopFrames();
    var id = run.ids[0];
    data.prog = LoLearn.progress.finishLesson(data.prog, id, t);
    run.ids.forEach(function (lid) {
      var l = BY_ID[lid];
      if (!l) return;
      if (data.seen.indexOf(lid) < 0) data.seen.push(lid);
      (l.phrases || []).forEach(function (p) {
        if (p && p.id && !data.srs.boxes[p.id]) data.srs.boxes[p.id] = [1, LoLearn.srs.addDays(t, 1)];
        count++;
      });
    });
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    var first = BY_ID[run.ids[0]] || { title: {} };
    run.photo = {
      scene: run.scene || first.scene,
      act: run.act,
      title: localized(first.title),
      sub: typeof first.unit === "number" ? tripName(first.unit) : "",
      line: fmt(TXT.phrasesN, { n: count }),
      total: run.totalLine || ""
    };
    sfx("win");
    save();
    render();
  }

  /* ---------- screens drawn by the app itself ---------- */
  function topBar(out, total, done) {
    var col = scr.column(), q = { x: col.x, y: 2, w: 22, h: 22 };
    if (NOQUIT) { scr.pips({ x: col.x, y: 10, w: col.w, h: 6 }, total, done); return; }
    scr.icon("x", q.x + 6, q.y + 6, scr.DARK);
    out.push({ id: "quit", r: q });
    scr.pips({ x: col.x + 28, y: 10, w: col.w - 28, h: 6 }, total, done);
  }
  function withDialog(m, out) {
    if (!m.dialog) return out;
    /* the lines the app's own quit box draws (the drill's comes from the kit's views, TT.quitSub) */
    drawnDialog = [TXT.quitQ, quitSub()];
    var keys = scr.dialog(drawnDialog,
      [{ label: TXT.stay, primary: true }, { label: TXT.quit }],
      m.keys ? (m.focus === "dlg1" ? 1 : 0) : -1);
    return [{ id: "dlg0", r: keys[0] }, { id: "dlg1", r: keys[1] }];
  }
  function focusOn(m, id) { return !!m.keys && m.focus === id; }

  /* a free line is a tablet (tip) or a menu card over the scene's lower half: no right answer, at least 22 LCD px
     a key (44 css px at the smallest stage). When a menu's rows do not fit one to a row, it uses two columns; when
     even that needs more room than the picture leaves, the picture band shrinks (to nothing), never the keys. */
  function freeOptions(cur) {
    var unit = runUnit();
    return (cur.options || []).map(function (o) {
      var label = String(o.label || "");
      /* the money under a percentage is unit 4's bill (4-2's order); another unit's tip pad shows the label alone */
      var sub = CourseMap.optionSub(unit, cur.free, label, function (pct) {
        return Play.money(Play.bill(unitPicks(), pct).tip);
      });
      return { label: label, sub: sub, more: !!o.more };
    });
  }
  function chunk(list, n) {
    var out = [], i;
    for (i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
    return out;
  }
  function freeLayout(cur, opts) {
    var col = scr.column(), top = 28, gap = cur.free === "tip" ? 4 : 5;
    var title = cur.title.en || cur.title.zh || "", sub = cur.title.zh || "";
    var tsMax = Math.min(2, scr.scaleFor(title, col.w - 4, 2));
    /* a tip key shows a label over its amount ("15%" over "$4.65"): 30 px, two whole lines */
    var minKH = cur.free === "tip" ? 30 : 22;
    var start = Math.min(96, Math.max(0, Math.floor((scr.H - top) * 0.42)));
    var pics = [], p, pi;
    for (p = start; p > 0; p -= 6) pics.push(p);
    pics.push(0);
    var fallback = null;
    for (pi = 0; pi < pics.length; pi++) {
      p = pics[pi];
      var tabY = top + p - Math.floor(p / 2), tab = { x: col.x - 2, y: tabY, w: col.w + 4, h: scr.H - 4 - tabY };
      if (tab.h < 40) continue;
      var x = tab.x + 6, w = tab.w - 12, room = tab.h - 12;
      /* five tip keys in two columns need their 30 px even on the smallest screen: the picture goes first, then
         the title drops one scale */
      var tss = cur.free === "tip" && tsMax > 1 ? [tsMax, tsMax - 1] : [tsMax];
      for (var ti = 0; ti < tss.length; ti++) {
        var ts = tss[ti];
        var blockTitle = 13 * ts + (sub ? 17 : 0) + 6;
        var colsList = cur.free === "tip" ? [2] : [1, 2];
        for (var ci = 0; ci < colsList.length; ci++) {
          var rows = chunk(opts, colsList[ci]);
          var avail = Math.floor((room - blockTitle - gap * (rows.length - 1)) / Math.max(1, rows.length));
          /* a menu label too wide for a half-width key ("Soup of the day") wraps onto two lines, never "Soup of t..."
             so in two columns such a menu needs keys tall enough for two lines */
          var needKH = minKH;
          if (cur.free !== "tip" && colsList[ci] === 2 && opts.some(function (o) {
            return scr.measure(o.label || "", 1) > Math.floor((w - gap) / 2) - 6;
          })) needKH = 30;
          if (avail >= needKH) {
            return { picH: p, tab: tab, x: x, w: w, ts: ts, title: title, sub: sub, rows: rows,
              kh: Math.min(30, avail), gap: gap, blockTitle: blockTitle };
          }
          if (!fallback) fallback = { picH: p, tab: tab, x: x, w: w, ts: ts, title: title, sub: sub, rows: rows,
            kh: minKH, gap: gap, blockTitle: blockTitle };
        }
      }
    }
    return fallback;
  }
  function freeKey(r, o, idx, tip) {
    var f = focusOn(run, "opt" + idx), lines, ty;
    if (tip) {
      /* a tip key uses nearly all its width, so "Custom tip" sits on one line */
      var w = r.w - 2;
      scr.button(r, "", { focus: f });
      if (o.sub) {
        ty = r.y + Math.max(0, Math.floor((r.h - 25) / 2));
        scr.center(scr.clip(o.label, w, 1), r.x, r.w, ty, scr.INK, 1);
        scr.center(scr.clip(o.sub, w, 1), r.x, r.w, ty + 12, scr.DARK, 1);
      } else {
        lines = scr.wrap(o.label, w, 1).slice(0, 2);
        ty = r.y + Math.max(0, Math.floor((r.h - 13 * lines.length) / 2));
        lines.forEach(function (l, i) { scr.center(scr.clip(l, w, 1), r.x, r.w, ty + i * 13, scr.INK, 1); });
      }
    } else if (scr.measure(o.label || "", 1) <= r.w - 6 || r.h < 30) {
      scr.button(r, scr.clip(o.label, r.w - 6, 1), { focus: f });
    } else {
      /* a long menu label in a tall key: two whole lines */
      scr.button(r, "", { focus: f });
      lines = scr.wrap(o.label, r.w - 6, 1).slice(0, 2);
      ty = r.y + Math.max(0, Math.floor((r.h - 2 - 13 * lines.length) / 2));
      lines.forEach(function (l, i) { scr.center(scr.clip(l, r.w - 6, 1), r.x, r.w, ty + i * 13, scr.INK, 1); });
    }
    if (f) scr.corners(r);
  }
  function freeView() {
    var out = [], cur = run.moment, top = 28;
    scr.clear();
    topBar(out, playTotal(), playDone());
    var lay = freeLayout(cur, freeOptions(cur));
    if (!lay) return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
    if (lay.picH > 0) {
      var pic = drawPicture((BY_ID[run.playOf] || {}).scene, cur.act, false);
      scr.image(Math.floor((scr.W - 160) / 2), top, pic, { y: Math.floor((96 - lay.picH) / 2), h: lay.picH });
      scr.rect(0, top + lay.picH, scr.W, 1, scr.INK);
    }
    scr.card(lay.tab);
    var x = lay.x, w = lay.w, gap = lay.gap;
    var blockH = lay.blockTitle + lay.rows.length * lay.kh + gap * (lay.rows.length - 1);
    var y = lay.tab.y + Math.max(6, Math.floor((lay.tab.h - blockH) / 2));
    scr.center(scr.clip(lay.title, w - 4, 1), x, w, y, scr.INK, lay.ts);
    y += 13 * lay.ts;
    if (lay.sub) { scr.center(scr.clip(lay.sub, w, 1), x, w, y + 2, scr.DARK, 1); y += 17; }
    y += 6;
    var idx = 0;
    lay.rows.forEach(function (row) {
      var kw = Math.floor((w - gap * (row.length - 1)) / Math.max(1, row.length));
      if (idx === 0) run.freeKeyW = kw;
      row.forEach(function (o, j) {
        var r = { x: x + j * (kw + gap), y: y, w: kw, h: lay.kh };
        freeKey(r, o, idx, cur.free === "tip");
        out.push({ id: "opt" + idx, r: r });
        idx++;
      });
      y += lay.kh + gap;
    });
    run.freeKeyH = lay.kh;
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }

  /* the meal arrives: the scene picture on its own (no speech box), a target on every dish already set down, a
     tap naming one and saying its English. The Go on key (or START) moves the scene on; B or the quit cross
     opens the lesson's quit box, as everywhere. */
  function dishLabel(item) {
    var zh = Scenes.dishes && Scenes.dishes[item] ? Scenes.dishes[item].zh : "";
    return zh ? item + " / " + zh : String(item || "");
  }
  /* the label by the tapped dish: above, below or beside it, inside the screen, never over the dish itself
     and never over another dish's centre */
  function labelCovers(box, self, boxes) {
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.i === self.i) continue;
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) return true;
    }
    return false;
  }
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }
  function drawDishLabel(s, boxes, key) {
    var text = dishLabel(s.item), maxW = Math.min(scr.W - 6, 152);
    var one = scr.measure(text, 1) <= maxW - 8;
    var lines = one ? [text] : [s.item, (Scenes.dishes[s.item] || {}).zh || ""].filter(Boolean);
    var w = 8, i;
    for (i = 0; i < lines.length; i++) w = Math.max(w, scr.measure(lines[i], 1) + 8);
    w = Math.min(maxW, w);
    var h = lines.length * 13 + 4;
    var x = clamp(Math.round(s.x + s.w / 2 - w / 2), 1, Math.max(1, scr.W - 1 - w));
    var top = 26, bottom = Math.max(26, key.y - 4 - h), box = null;
    var midY = s.y + Math.round((s.h - h) / 2);
    /* above, below, right, left: the first that fits the screen and covers neither this dish nor another's centre */
    var tries = [
      { x: x, y: s.y - h - 3 }, { x: x, y: s.y + s.h + 3 },
      { x: s.x + s.w + 3, y: midY }, { x: s.x - w - 3, y: midY }
    ];
    for (i = 0; i < tries.length && !box; i++) {
      var b = {
        x: clamp(Math.round(tries[i].x), 1, Math.max(1, scr.W - 1 - w)),
        y: clamp(Math.round(tries[i].y), top, bottom), w: w, h: h
      };
      if (!labelCovers(b, s, boxes) && !rectsOverlap(b, s)) box = b;
    }
    if (!box) {
      for (i = 0; i < tries.length && !box; i++) {
        var c = {
          x: clamp(Math.round(tries[i].x), 1, Math.max(1, scr.W - 1 - w)),
          y: clamp(Math.round(tries[i].y), top, bottom), w: w, h: h
        };
        if (!rectsOverlap(c, s)) box = c;
      }
    }
    if (!box) box = { x: x, y: clamp(Math.round(s.y - h - 3), top, bottom), w: w, h: h };
    scr.card(box);
    for (i = 0; i < lines.length; i++) scr.center(scr.clip(lines[i], w - 8, 1), box.x, w, box.y + 3 + i * 13, scr.INK, 1);
    return box;
  }
  function serveView() {
    var out = [], cur = run.moment, scene = (BY_ID[run.playOf] || {}).scene, col = scr.column();
    scr.clear();
    topBar(out, playTotal(), playDone());
    var items = (cur && cur.show ? cur.show : []).map(function (d) { return d.item; });
    var t = serveTime();
    var pic = drawPicture(scene, "serve", false, t);
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    var py = 28 + Math.max(0, Math.floor((key.y - 8 - 28 - 96 - 17) / 2));
    var ix = Math.floor((scr.W - 160) / 2);
    if (pic) {
      scr.image(ix, py, pic);
      scr.frame(ix - 2, py - 2, 164, 100, scr.INK, 1);
      scr.center(scr.clip(TXT.serveHint, col.w, 1), col.x, col.w, py + 96 + 6, scr.DARK, 1);
    }
    var sc = scene ? Scenes[scene] : null;
    var spots = sc && sc.spots ? sc.spots(items, t, scenePicks()) : [];
    var boxes = spots.map(function (sp) { return { i: sp.i, item: sp.item, x: ix + sp.x, y: py + sp.y, w: sp.w, h: sp.h }; });
    run.serveBoxes = boxes;
    run.labelBox = null;
    boxes.forEach(function (s) {
      /* the dish's own drawing is big now; the target keeps its box and stays on the screen */
      var r = { x: s.x, y: s.y, w: Math.max(22, s.w), h: Math.max(22, s.h) };
      r.x = Math.round(r.x - (r.w - s.w) / 2); r.y = Math.round(r.y - (r.h - s.h) / 2);
      r.x = clamp(r.x, 1, Math.max(1, scr.W - 1 - r.w));
      r.y = clamp(r.y, 22, Math.max(22, scr.H - 1 - r.h));
      if (run.serveSel === s.i) {
        scr.corners({ x: Math.round(s.x) + 2, y: Math.round(s.y) + 2, w: Math.max(4, Math.round(s.w) - 4), h: Math.max(4, Math.round(s.h) - 4) });
        run.labelBox = drawDishLabel(s, boxes, key);
      }
      out.push({ id: "dish" + s.i, r: r });
    });
    scr.button(key, TXT.goOn, { primary: true, focus: focusOn(run, "next") });
    out.push({ id: "next", r: key });
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }
  /* a dish was tapped (or A was pressed on it): name it and say its English, once. The cursor stays on that
     dish, so A names it again and the d-pad moves on from there. */
  function pickDish(i) {
    var cur = run.moment;
    if (!cur || cur.kind !== "serve" || !cur.show || !cur.show[i]) return;
    run.serveSel = i;
    run.keys = true; run.focus = "dish" + i;
    sfx("tap");
    say(cur.show[i].item, true);
    render();
  }

  function photoView() {
    var p = run.photo || {}, out = [], col = scr.column();
    scr.clear();
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    var ts = Math.min(2, scr.scaleFor(p.title || "", col.w - 6, 2));
    var titleH = 13 * ts, subH = p.sub ? 17 : 0, lineH = 17 + (p.total ? 17 : 0);
    var chrome = titleH + subH + 6 + 8 + lineH;
    var ph = Math.max(0, Math.min(96, key.y - 14 - chrome));
    var blockH = chrome + ph;
    var y = Math.max(6, Math.min(key.y - 8 - blockH, Math.floor((scr.H - blockH) / 3)));
    scr.center(scr.clip(p.title || "", col.w, 1), col.x, col.w, y, scr.INK, ts);
    y += titleH;
    if (p.sub) { scr.center(scr.clip(p.sub, col.w, 1), col.x, col.w, y + 2, scr.DARK, 1); y += subH; }
    y += 6;
    var pic = drawPicture(p.scene, p.act, true);
    if (pic && ph > 0) {
      var ix = Math.floor((scr.W - 160) / 2), sh = Math.min(ph, 96);
      scr.image(ix, y, pic, { y: Math.floor((96 - sh) / 2), h: sh });
      scr.frame(ix - 2, y - 2, 164, sh + 4, scr.INK, 1);
    }
    y += ph + 8;
    scr.center(scr.clip(p.line || "", col.w, 1), col.x, col.w, y, scr.INK, 1);
    if (p.total) { y += 17; scr.center(scr.clip(p.total, col.w, 1), col.x, col.w, y, scr.DARK, 1); }
    var f = focusOn({ keys: run.keys, focus: run.focus }, "next");
    scr.button(key, TXT.toPath, { primary: true, focus: f });
    out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: scr.W, h: scr.H }, skip: true });
    return out;
  }

  /* the card between the parts, drawn here in the four tones: the part's name big, its one line under it, the
     row of parts with the current one on ink, and the Continue key at the foot (a tap anywhere goes on too).
     The quit cross is the lesson screens' own, so a thumb can leave a part card as well. */
  function partView() {
    var out = [], col = scr.column(), p = partCard();
    scr.clear();
    var q = { x: col.x, y: 2, w: 22, h: 22 }, top = 28;
    if (!NOQUIT) scr.icon("x", q.x + 6, q.y + 6, scr.DARK);
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    var lines = scr.wrap(p.sub, col.w - 16, 1).slice(0, 2);
    var k = Math.max(2, scr.scaleFor(p.name, col.w - 10, 4));
    var rowH = 17, hasRow = p.parts.length > 0;
    var total = 13 * k + 8 + lines.length * 13 + (hasRow ? 14 + rowH : 0);
    var y = top + Math.max(0, Math.floor((key.y - 8 - top - total) / 2));
    scr.center(p.name, col.x, col.w, y, scr.INK, k);
    y += 13 * k + 8;
    lines.forEach(function (l, i) {
      scr.center(scr.clip(l, col.w - 12, 1), col.x, col.w, y + i * 13, scr.DARK, 1, { fine: true });
    });
    y += lines.length * 13 + (hasRow ? 14 : 0);
    /* the row of parts: each a word, the current one on an ink bar */
    var rowGap = 6;
    var widths = p.parts.map(function (c) { return scr.measure(c.label, 1) + (c.on ? 4 : 0); });
    var widest = 0;
    widths.forEach(function (w) { widest += w; });
    widest += rowGap * (p.parts.length - 1);
    var x = col.x + Math.max(0, Math.floor((col.w - widest) / 2));
    p.parts.forEach(function (c, i) {
      if (c.on) {
        scr.rect(x, y, widths[i], rowH, scr.INK);
        scr.center(c.label, x, widths[i], y + 2, scr.PAPER, 1);
      } else scr.center(c.label, x, widths[i], y + 2, scr.DARK, 1);
      x += widths[i] + rowGap;
    });
    scr.button(key, TXT.next, { primary: true, focus: focusOn({ keys: run.keys, focus: run.focus }, "next") });
    if (!NOQUIT) out.push({ id: "quit", r: q });
    out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: scr.W, h: scr.H }, skip: true });
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }

  function drillView() {
    var ex = run.ex;
    if (!ex) return [];
    var m = {
      ex: ex, total: run.total, done: run.done, phase: run.phase, fb: run.fb,
      sel: run.sel, answer: typeof ex.answer === "number" ? ex.answer : -1,
      focus: run.keys ? run.focus : "", keys: run.keys, dialog: run.dialog,
      voice: voiceOn(), placed: run.placed, filled: run.filled
    };
    if (ex.view === "fill") {
      m.parts = ex.parts; m.tiles = ex.tiles; m.ask = TXT.askFill;
      /* the blank is as wide as its answer, so a word and the mark right after it ("the ___, please?") sit
         together instead of the mark floating past a fixed-width box */
      var gw = 0;
      (ex.gapWords || []).forEach(function (w) { gw = Math.max(gw, scr.measure(String(w), 1)); });
      if (gw) m.gapW = gw + 4;
      run.gapW = m.gapW || 0;
      return Views.fill(scr, m, TT);
    }
    if (ex.view === "build") return Views.build(scr, m, TT);
    if (ex.view === "reply") {
      m.line = ex.line || { name: "", en: ex.say || "", zh: "" };
      m.choices = ex.options || [];
      return Views.reply(scr, m, TT);
    }
    return Views.pick(scr, m, TT);
  }

  /* ---------- the path ---------- */
  function phraseIds() {
    var out = [];
    LESSONS.forEach(function (l) {
      (l.phrases || []).forEach(function (p) { if (p && p.id) out.push(p.id); });
    });
    return out;
  }
  /* a lesson reached the phrasebook once it is seen or finished; a phrase already in a box (an older save,
     or one whose seen list was pruned) counts too, so a learner never loses a phrase they have met */
  function lessonSeen(l) {
    if (!l) return false;
    if (data.seen.indexOf(l.id) >= 0 || data.prog.les.indexOf(l.id) >= 0) return true;
    return (l.phrases || []).some(function (p) { return p && p.id && data.srs.boxes[p.id]; });
  }
  function seenPhraseCount() {
    var n = 0;
    LESSONS.forEach(function (l) { if (lessonSeen(l)) n += (l.phrases || []).length; });
    return n;
  }
  function duePhraseIds() {
    return LoLearn.srs.dueList(data.srs.boxes, today(), phraseIds(), 0, 0).due.filter(function (id) {
      return !!PHRASE_OF[id];
    });
  }
  function dueCount() { return duePhraseIds().length; }
  /* the day's goal as the foot shows it: once it is met it stays 1/1, not 5/1 */
  function goalShown(t) {
    return Math.min(LoLearn.progress.goalToday(data.prog.goal, t), LoLearn.progress.GOAL);
  }
  function pathModel() {
    var done = data.prog.les, t = today(), due = dueCount(), units = [], si = 0;
    var streak = LoLearn.srs.liveStreak(data.srs.days, t);
    TRIP.forEach(function (u) {
      var name = tripName(u.n), rec = unitRec(u.n), lessons = [];
      if (rec && rec.lessons.length) {
        /* every unit is open from the start: its own next stone is its "now" */
        var nx = LoLearn.progress.next(rec.order, done);
        rec.order.forEach(function (id) {
          var stop = STOPS[si++];
          var state = done.indexOf(id) >= 0 ? "done" : id === nx ? "now" : "lock";
          lessons.push({ n: stop ? stop.n : si - 1, id: id, label: id === rec.test ? TXT.unitTest : String(rec.lessons.indexOf(id) + 1), state: state });
        });
      } else name += " · " + TXT.soon;
      name = scr.clip(name, scr.column().w - 12, 1);
      units.push({ name: name, lessons: lessons });
    });
    return {
      /* the streak is the top band's chip (a tab that is on is a label, not a target); today's goal and the
         review key share the foot, so all three fit 165 px */
      tabs: [{ id: "days", label: fmt(TXT.daysTab, { n: streak }), on: true }],
      review: { n: due, label: due ? fmt(TXT.reviewBtn, { n: due }) : TXT.reviewNone },
      foot: notice || fmt(TXT.goalFoot, { n: goalShown(t), g: LoLearn.progress.GOAL }),
      units: units
    };
  }
  /* a unit's sign turns ink once its own quiz is passed; the road's own drawing has no unit state,
     so the sign is painted again over it at the same place */
  function unitPassed(n) {
    var t = testOf(n);
    return !!t && data.prog.les.indexOf(t) >= 0;
  }
  function unitBadge() {
    var has = false, i, t;
    for (i = 0; i < TRIP.length; i++) {
      t = testOf(TRIP[i].n);
      if (!t) continue;
      if (!unitPassed(TRIP[i].n)) return false;
      has = true;
    }
    return has;
  }
  function drawUnitSign() {
    var col = scr.column(), head = 24, foot = 24, y = head + 6 - PM.scroll, i;
    for (i = 0; i < TRIP.length; i++) {
      var u = TRIP[i], count = unitOrder(u.n).length;
      if (count && unitPassed(u.n) && y >= head + 1 && y + 15 <= scr.H - foot) {
        var name = tripName(u.n);
        var nw = scr.measure(name, 1) + 10, cx = col.x + Math.floor(col.w / 2);
        scr.rect(cx - Math.floor(nw / 2), y, nw, 15, scr.INK);
        scr.center(name, col.x, col.w, y + 1, scr.PAPER, 1);
      }
      y += 22 + count * 34 + 6;
    }
  }
  /* the y of a stone on the road as path() lays it out (the head included), for the first look at the path:
     the title's first unfinished stop is the one in the middle */
  function pathAnchor(model, n) {
    var head = 24, y = head + 6, i, j, ls;
    for (i = 0; i < model.units.length; i++) {
      y += 22;
      ls = model.units[i].lessons;
      for (j = 0; j < ls.length; j++) {
        if (ls[j].n === n) return y - head;
        y += 34;
      }
      y += 6;
    }
    return 0;
  }
  /* ---------- the title: lo-title's card, the cover, and two keys ---------- */
  function titleItems() {
    var out = [{ label: TXT.learn }, { label: TXT.phrasebook }];
    if (settled) {
      var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les);
      out[0].status = CourseMap.status(first, TT, first ? tripName(first.unit) : "");
      out[1].status = fmt(TXT.phrCount, { n: seenPhraseCount() });
    }
    return out;
  }
  function titleNote() {
    if (!settled) return "";
    if (notice) return notice;
    return fmt(TXT.goalFoot, { n: goalShown(today()), g: LoLearn.progress.GOAL }) +
      " · " + fmt(TXT.daysTab, { n: LoLearn.srs.liveStreak(data.srs.days, today()) });
  }
  function titleLabel(items, note) {
    return TXT.title + ". " + items.map(function (it) { return it.label + (it.status ? ": " + it.status : ""); }).join(". ") + (note ? ". " + note : "");
  }
  function titlePick(i) {
    if (!settled) return;
    titleRow = i;
    sfx("tap");
    if (i === 0) openPath(); else openPhrasebook();
  }
  function titleSync() {
    if (typeof LoTitle === "undefined") return;
    var items = titleItems(), note = titleNote(), sig = JSON.stringify(items) + "|" + note;
    if (!titleCanvas || !titleMenu) {
      titleCanvas = document.createElement("canvas");
      titleCanvas.className = "lotitle";
      titleCanvas.style.width = "100%";
      titleCanvas.style.height = "100%";
      titleCanvas.setAttribute("aria-label", titleLabel(items, note));
      document.getElementById("stage").appendChild(titleCanvas);
      var art = (typeof TITLE_COVER !== "undefined") ? { w: TITLE_COVER.W, h: TITLE_COVER.H, px: TITLE_COVER.forTitle() } : null;
      titleMenu = LoTitle.mount(titleCanvas, {
        layout: "card", menu: "buttons", theme: "light",
        art: art,
        title: { text: TXT.title },
        items: items,
        index: titleRow,
        note: note,
        onMove: function (i) { titleRow = i; sfx("move"); },
        onPick: function (i) { titlePick(i); }
      });
      titleSig = sig;
      return;
    }
    if (sig !== titleSig) {
      titleMenu.set({ items: items, note: note, index: titleRow });
      titleCanvas.setAttribute("aria-label", titleLabel(items, note));
      titleSig = sig;
    }
  }
  function titleUnmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    titleSig = "";
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  /* the two menu boxes in page pixels, so a test taps what a finger taps */
  function titleTargets() {
    if (!titleCanvas || !titleMenu) return [];
    var r = titleCanvas.getBoundingClientRect(), ids = ["learn", "phrases"], out = [];
    for (var i = 0; i < ids.length; i++) {
      var b = titleMenu.box(i);
      if (b) out.push({ id: ids[i], r: { x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h } });
    }
    return out;
  }
  function openTitle() {
    stopFrames();
    stopBlink();
    run = null;
    screen = "title";
    render();
  }

  /* ---------- the phrasebook: the seen lessons' phrases, a tap says one ---------- */
  /* grouped by unit, in trip order, as the path groups its stones */
  function phraseGroups() {
    var out = [];
    TRIP.forEach(function (u) {
      var rec = unitRec(u.n), phrases = [];
      if (!rec) return;
      rec.lessons.forEach(function (id) {
        var l = BY_ID[id];
        if (!l || !lessonSeen(l)) return;
        (l.phrases || []).filter(function (p) { return p && p.id; }).forEach(function (p) { phrases.push(p); });
      });
      if (phrases.length) out.push({ unit: u, phrases: phrases });
    });
    return out;
  }
  function phrasebookRows() {
    var col = scr.column(), tw = col.w - 12, rows = [], list = [], y = 0, n = 0;
    phraseGroups().forEach(function (g) {
      rows.push({ kind: "head", y: y, h: 18, text: tripName(g.unit.n) });
      y += 18;
      g.phrases.forEach(function (p) {
        var en = scr.wrap(String(p.en || ""), tw, 1), zh = scr.wrap(String(p.zh || ""), tw, 1);
        var h = 4 + Math.max(1, en.length) * 13 + (zh.length ? 3 + zh.length * 13 : 0) + 4;
        rows.push({ kind: "phrase", y: y, h: h, p: p, en: en, zh: zh, i: n });
        list.push(p);
        y += h + 4;
        n++;
      });
      y += 4;
    });
    return { rows: rows, list: list, total: y, count: n };
  }
  function phrasebookView() {
    var col = scr.column(), head = 24, top = head + 4, bot = scr.H - 4;
    var model = phrasebookRows();
    PB.rows = model.rows; PB.list = model.list; PB.total = model.total; PB.count = model.count;
    PB.maxScroll = Math.max(0, model.total - (bot - top));
    PB.scroll = clamp(Math.round(PB.scroll), 0, PB.maxScroll);
    if (PB.sel >= model.count) PB.sel = Math.max(0, model.count - 1);
    scr.clear();
    var out = [];
    if (!model.count) {
      scr.center(scr.clip(TXT.phrEmpty, col.w, 1), col.x, col.w, Math.floor((scr.H - 13) / 2), scr.DARK, 1);
    } else {
      var oy = top - PB.scroll;
      model.rows.forEach(function (row) {
        var y = oy + row.y;
        if (y + row.h < top || y > bot) return;
        if (row.kind === "head") {
          if (y + 13 > top && y < bot) scr.text(scr.clip(row.text, col.w, 1), col.x, y + 2, scr.DARK, 1);
          if (y + 16 >= top && y + 16 < bot) scr.rect(col.x, y + 16, col.w, 1, scr.MID);
          return;
        }
        scr.card({ x: col.x, y: y, w: col.w, h: row.h });
        var ty = y + 4, i;
        for (i = 0; i < row.en.length; i++) {
          if (ty + i * 13 + 13 > top && ty + i * 13 < bot) scr.text(scr.clip(row.en[i], col.w - 12, 1), col.x + 6, ty + i * 13, scr.INK, 1);
        }
        var zy = ty + Math.max(1, row.en.length) * 13 + 3;
        for (i = 0; i < row.zh.length; i++) {
          if (zy + i * 13 + 13 > top && zy + i * 13 < bot) scr.text(scr.clip(row.zh[i], col.w - 12, 1), col.x + 6, zy + i * 13, scr.DARK, 1);
        }
        if (row.i === PB.sel) scr.rect(col.x + 3, y + 4, 2, Math.max(2, row.h - 8), scr.INK);
        var a = Math.max(top, y), b = Math.min(bot, y + row.h);
        if (b > a) out.push({ id: "p" + row.i, r: { x: col.x, y: a, w: col.w, h: b - a } });
      });
    }
    /* the head band over any card that scrolled up under it */
    scr.rect(0, 0, scr.W, head, scr.INK);
    var back = { x: col.x, y: 1, w: 26, h: 22 };
    scr.icon("back", back.x + 4, back.y + 6, scr.PAPER);
    scr.center(scr.clip(TXT.phrasebook, Math.max(1, col.w - 30), 1), col.x + 28, Math.max(1, col.w - 28), 6, scr.PAPER, 1);
    out.unshift({ id: "back", r: back });
    return out;
  }
  function phraseRowAt(i) {
    for (var k = 0; k < PB.rows.length; k++) if (PB.rows[k].kind === "phrase" && PB.rows[k].i === i) return PB.rows[k];
    return null;
  }
  function phraseEnsureVisible() {
    var row = phraseRowAt(PB.sel), top = 28, vis = scr.H - 4 - top;
    if (!row) return;
    if (row.y < PB.scroll) PB.scroll = row.y;
    else if (row.y + row.h > PB.scroll + vis) PB.scroll = row.y + row.h - vis;
    PB.scroll = clamp(Math.round(PB.scroll), 0, PB.maxScroll);
  }
  function phraseSpeak(i) {
    var p = PB.list && PB.list[i];
    if (p && p.en) say(String(p.en), true);
  }
  function openPhrasebook() {
    stopFrames();
    stopBlink();
    titleUnmount();
    run = null;
    screen = "phrases";
    PB.scroll = 0; PB.sel = 0; PB.maxScroll = 0;
    render();
  }

  function drawScreen() {
    if (screen === "title") return [];
    if (screen === "phrases") return phrasebookView();
    if (screen === "path") {
      PM.path = pathModel();
      var res = Views.path(scr, PM, TT);
      if (PM.center) {
        /* first look: the first unfinished stop in trip order is in the middle. Every stone done means there is
           no current one, so the last one is used as the anchor (marked for one draw, its own geometry read,
           then put back). */
        PM.center = false;
        var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les), bi;
        for (bi = 0; PM.back && bi < STOPS.length; bi++) if (STOPS[bi].id === PM.back) { first = STOPS[bi]; break; }
        PM.back = "";
        var anchor = first ? pathAnchor(PM.path, first.n) : 0, mark = null, u, ls;
        if (!anchor) {
          for (u = PM.path.units.length - 1; u >= 0 && !mark; u--) {
            ls = PM.path.units[u].lessons;
            if (ls.length) mark = ls[ls.length - 1];
          }
          if (mark) {
            mark.state = "now";
            anchor = Views.path(scr, PM, TT).nowY;
            mark.state = "done";
          }
        }
        PM.scroll = Math.max(0, Math.min(res.height - res.view, anchor - Math.floor(res.view / 2)));
        res = Views.path(scr, PM, TT);
      }
      PM.maxScroll = Math.max(0, res.height - res.view);
      drawUnitSign();
      return res.targets;
    }
    if (!run) return [];
    if (run.step === "part") return partView();
    if (run.step === "warm") return warmView();
    if (run.step === "play") {
      var cur = run.moment;
      if (cur && cur.kind === "free") return freeView();
      if (cur && cur.kind === "serve") return serveView();
      if (!cur || cur.kind === "end") return [];
      var lesson = BY_ID[run.playOf] || { cast: {} }, col = scr.column();
      var m = {
        pic: drawPicture(lesson.scene, cur.act, false),
        line: { name: "", en: "", zh: "" }, choices: [], voice: false,
        total: playTotal(), done: playDone(), phase: "ask", fb: null, sel: -1, answer: -1,
        focus: run.keys ? run.focus : "", keys: run.keys, dialog: run.dialog
      };
      if (cur.kind === "choice") {
        m.line = { name: TXT.youSay, en: cur.hint || "", zh: "" };
        m.choices = cur.choices;
      } else if (cur.kind === "oops") {
        m.line = { name: speakerName(cur.who, lesson), en: cur.en || "", zh: cur.zh || "" };
        m.voice = voiceOn() && cur.who !== "you";
      } else {
        m.line = { name: speakerName(cur.who, lesson), en: cur.en || "", zh: cur.zh || "" };
        m.voice = voiceOn() && cur.who !== "you";
      }
      var out = Views.scene(scr, m, TT);
      if (receiptOn()) out.push({ id: "receipt", r: drawReceipt() });
      /* a tall stage leaves paper under the speech box: the lesson's name, the total after a tip, and the rule */
      if (!m.choices.length && scr.H >= 250) {
        if (run.totalLine) scr.center(scr.clip(run.totalLine, col.w, 1), col.x, col.w, scr.H - 56, scr.INK, 1);
        else scr.center(scr.clip(localized(lesson.title), col.w, 1), col.x, col.w, scr.H - 56, scr.DARK, 1);
        scr.center(TXT.tapOn, col.x, col.w, scr.H - 34, scr.DARK, 1);
      } else if (!m.choices.length && run.totalLine) {
        scr.center(scr.clip(run.totalLine, col.w, 1), col.x, col.w, scr.H - 20, scr.DARK, 1);
      }
      return out;
    }
    if (run.step === "drill") return drillView();
    if (run.step === "done") return Views.done(scr, { end: run.end, keys: run.keys, focus: run.focus }, TT);
    if (run.step === "photo") return photoView();
    return [];
  }

  /* ---------- drawing and the frame loop ---------- */
  /* every key at least 22 LCD pixels tall (44 css at the smallest stage), even when a view drew it smaller:
     the hit box may stand a little taller than the face. The top bar's own keys are left as they are drawn. */
  function padTargets(list) {
    var out = [], i, t, r, cy;
    for (i = 0; i < list.length; i++) {
      t = list[i]; r = { x: t.r.x, y: t.r.y, w: t.r.w, h: t.r.h };
      if (t.id !== "quit" && t.id !== "back" && t.id !== "anywhere" && r.h < 22) {
        cy = r.y + r.h / 2;
        r.y = Math.round(cy - 11);
        if (r.y < 0) r.y = 0;
        if (r.y + 22 > scr.H) r.y = scr.H - 22;
        r.h = 22;
      }
      out.push({ id: t.id, r: r, skip: t.skip });
    }
    return out;
  }
  function paint() {
    if (!scr) return;
    syncLeave();
    if (screen === "title") { titleSync(); targets = []; return; }
    if (titleCanvas || titleMenu) titleUnmount();
    var changed = scr.fit();
    if (changed) {
      if (screen === "path") PM.center = true;
    }
    targets = padTargets(drawScreen());
    scr.present();
    armGuard();
  }
  /* what the screen is showing, for the 400 ms guard: it changes when the step, the part, the question, its
     scene line, the serve moment, the phase (ask/fb) or the quit box really changes — and never when a tile
     is placed, a word picked or a dish named, so those leave the next tap alone. A line of dialogue is not a new
     screen (tapping through the scene stays quick); a choice, a menu or the meal arriving is. */
  function screenKey() {
    if (screen === "title") return "title";
    if (screen === "phrases") return "phrases";
    if (screen === "path") return "path";
    if (!run) return "run";
    var key = run.step + "|" + (run.part || "") + "|" + (run.dialog ? "dlg" : "-");
    if (run.step === "drill") key += "|" + (run.drill ? run.drill.index() : 0) + "|" + run.phase;
    else if (run.step === "play") key += "|" + (run.moment ? run.moment.kind : "") + (run.moment && run.moment.kind === "serve" ? "|" + playDone() : "");
    else if (run.step === "warm" && run.warm) key += "|" + run.warm.phase + "|" + run.warm.at;
    return key;
  }
  function armGuard() {
    var key = screenKey();
    if (key === guardKey && guard) return;
    guardKey = key;
    guard = LoLearn.ui.guard(400);
  }
  /* a screen changed: repaint, and let armGuard start the 400 ms quiet only when it really is another screen
     (LoLearn.ui.guard) */
  function render() {
    paint();
    if (wantsFrames()) startFrames(); else stopFrames();
  }
  function wantsFrames() {
    return screen === "run" && !!run && run.step === "play" && !run.dialog;
  }
  function startFrames() {
    if (raf || !wantsFrames()) return;
    lastPaintAt = 0;
    raf = requestAnimationFrame(frame);
  }
  function stopFrames() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function frame(now) {
    raf = 0;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!wantsFrames()) return;
    if (now - lastPaintAt >= 80) { lastPaintAt = now; paint(); }
    if (wantsFrames()) raf = requestAnimationFrame(frame);
  }
  function startBlink() {
    if (blinkTimer) return;
    blinkTimer = setInterval(function () {
      if (screen !== "path" || (typeof document !== "undefined" && document.hidden)) { stopBlink(); return; }
      PM.blink = !PM.blink;
      paint();
    }, 600);
  }
  function stopBlink() { if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null; } }
  /* back: the stop just played or left, so the path opens where the learner was (owner, 2026-12-01: it jumped to
     the first unfinished stone, often another unit); from the title it opens at the first unfinished one */
  function openPath(back) {
    titleUnmount();
    PM.center = true; PM.scroll = 0; PM.keys = false; PM.focus = ""; PM.back = back || "";
    screen = "path";
    run = null;
    stopFrames();
    startBlink();
    render();
  }

  /* ---------- what a target does ---------- */
  /* the next key on the match board: the first unmatched English; after a left pick the right that belongs to
     it; after a right pick the left that belongs to it; after a match the next unmatched English */
  function warmDefaultId() {
    var w = run && run.warm, i, j, key;
    if (!w || w.phase !== "match") return "";
    if (w.selL >= 0 && w.selR < 0) {
      key = w.left[w.selL].key;
      for (j = 0; j < w.right.length; j++) if (!w.matched["R" + j] && w.right[j].key === key) return "R" + j;
    }
    if (w.selR >= 0 && w.selL < 0) {
      key = w.right[w.selR].key;
      for (i = 0; i < w.left.length; i++) if (!w.matched["L" + i] && w.left[i].key === key) return "L" + i;
    }
    for (i = 0; i < w.left.length; i++) if (!w.matched["L" + i]) return "L" + i;
    return "";
  }
  /* the cursor moves on only for a player on the keys. After a tap it sat on the right half of the pair (a hint
     the finger never asked for), and since the board keeps the cursor's row in view, every drag snapped back to it:
     the board could not be scrolled (owner, 2026-12-01, u1-1's "check a bag") */
  function warmFocusNext() {
    if (byTouch) { run.focus = ""; run.keys = false; return; }
    run.focus = warmDefaultId();
    run.keys = !!run.focus;
  }
  function warmWrongPending() {
    if (!run || !run.warm || !run.warm.wrong) return false;
    for (var k in run.warm.wrong) if (has(run.warm.wrong, k)) return true;
    return false;
  }
  function defaultId() {
    if (screen === "path") {
      var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les);
      return first ? "n" + first.n : "";
    }
    if (!run) return "";
    if (run.dialog) return "dlg0";
    if (run.step === "part") return "next";
    if (run.step === "done") return "next";
    if (run.step === "photo") return "next";
    if (run.step === "warm") {
      return Warmup.current(run.warm).kind === "match" ? warmDefaultId() : "next";
    }
    if (run.step === "play") {
      var k = run.moment && run.moment.kind;
      if (k === "serve") return run.moment.show && run.moment.show.length ? "dish0" : "next";
      return k === "choice" || k === "free" ? "opt0" : "next";
    }
    if (run.phase === "fb") return "next";
    if (run.ex && run.ex.view === "build") return run.placed.length ? "check" : "tile0";
    if (run.ex && run.ex.view === "fill") {
      return run.filled.length && run.filled.indexOf(null) < 0 ? "check" : "tile0";
    }
    return "opt0";
  }
  function focusIndex() {
    var want = screen === "path" ? PM.focus : (run ? run.focus : "");
    for (var i = 0; i < targets.length; i++) if (targets[i].id === want) return i;
    return -1;
  }
  function pathActivate(id) {
    if (id === "back") { sfx("tap"); openTitle(); return; }
    if (id === "review") { startReview(); return; }
    if (id.indexOf("n") !== 0) return;             /* a tab is a label for now */
    var n = Number(id.slice(1)), stop = STOPS[n], rec = stop ? unitRec(stop.unit) : null;
    if (!stop || !rec || rec.order.indexOf(stop.id) < 0) return;
    if (!LoLearn.progress.open(rec.order, data.prog.les, stop.id)) { sfx("err"); return; }
    sfx("tap");
    if (stop.test) startUnitTest(stop.unit);
    else startRun([stop.id], "lesson");
  }
  function playActivate(id) {
    var cur = run.moment;
    if (!cur) return;
    if (id === "hear") { if (cur.en) say(cur.en, true); return; }
    if (id === "receipt") { sfx("tap"); advancePlay(0); return; }
    if (cur.kind === "serve") {
      if (id.indexOf("dish") === 0) { var di = Number(id.slice(4)); if (di >= 0) pickDish(di); return; }
      if (id === "next") { sfx("tap"); advancePlay(0); }
      return;
    }
    if (cur.kind === "choice" || cur.kind === "free") {
      if (id.indexOf("opt") !== 0) return;
      var k = Number(id.slice(3));
      var n = cur.kind === "choice" ? cur.choices.length : cur.options.length;
      if (k < 0 || k >= n) return;
      sfx("tap");
      advancePlay(k);
      return;
    }
    if (id === "next") { sfx("tap"); advancePlay(0); }
  }
  function drillActivate(id) {
    var ex = run.ex;
    if (id === "hear") { if (ex && ex.say) say(ex.say, true); return; }
    if (id === "noaudio") { if (run.phase === "ask") { sfx("tap"); goQuiet(); } return; }
    if (id === "next") { if (run.phase === "fb") nextExercise(); return; }
    if (run.phase !== "ask" || !ex) return;
    if (id.indexOf("opt") === 0 && (ex.view === "pick" || ex.view === "reply")) {
      var k = Number(id.slice(3));
      if (!(k >= 0 && k < ex.options.length)) return;
      run.sel = k; run.keys = false;
      checkDrill(k);
      return;
    }
    if (ex.view === "fill") {
      if (id.indexOf("tile") === 0) {
        var t = Number(id.slice(4));
        if (!(t >= 0 && t < ex.tiles.length) || run.filled.indexOf(t) >= 0) return;
        var at = run.filled.indexOf(null);
        if (at < 0) return;
        run.filled[at] = t; sfx("tap"); render();
        return;
      }
      if (id.indexOf("gap") === 0) {
        var g = Number(id.slice(3));
        if (g >= 0 && g < run.filled.length) { run.filled[g] = null; sfx("tick"); render(); }
        return;
      }
      if (id === "check") {
        if (!run.filled.length || run.filled.indexOf(null) >= 0) { sfx("err"); return; }
        checkDrill(run.filled.slice());
        return;
      }
    }
    if (ex.view === "build") {
      if (id.indexOf("tile") === 0) {
        var b = Number(id.slice(4));
        if (!(b >= 0 && b < ex.tiles.length) || run.placed.indexOf(b) >= 0) return;
        run.placed.push(b); sfx("tap"); render();
        return;
      }
      if (id.indexOf("slot") === 0) {
        var s = Number(id.slice(4));
        if (s >= 0 && s < run.placed.length) { run.placed.splice(s, 1); sfx("tick"); render(); }
        return;
      }
      if (id === "check") {
        if (!run.placed.length) { sfx("err"); return; }
        checkDrill(run.placed.slice());
      }
    }
  }
  /* the path stone of the run being left: a lesson's own, a unit quiz's; a review has none */
  function runStop() {
    if (!run) return "";
    if (run.kind === "test") return CourseMap.testId(run.unit || 4);
    if (run.kind === "lesson" && run.ids && run.ids.length) return run.ids[0];
    return "";
  }
  function leaveRun() {
    var back = runStop();
    stopWarmTimer();
    stopDrillSay();
    stopFrames();
    openPath(back);
  }
  function activate(id) {
    if (!settled || !id) return;
    if (id === "anywhere") id = "next";
    /* a hurried tap after the screen changed must not answer the next question or skip a card; the quit key is
       always open, since leaving is never an accident the guard should stop */
    if (id !== "quit" && guard && !guard()) return;
    if (screen === "title") {
      if (id === "learn") titlePick(0); else if (id === "phrases") titlePick(1);
      return;
    }
    if (screen === "phrases") {
      if (id === "back") { sfx("tap"); openTitle(); return; }
      if (id.indexOf("p") === 0) {
        var pi = Number(id.slice(1));
        if (!(pi >= 0 && pi < PB.count)) return;
        PB.sel = pi;
        phraseSpeak(pi);
        render();
      }
      return;
    }
    if (screen === "path") { pathActivate(id); return; }
    if (!run) return;
    if (id === "quit") {
      stopWarmTimer();
      stopWarmSayTimer();
      if (run.step === "warm" && run.warm && Warmup.current(run.warm).kind === "match") Warmup.clearWrong(run.warm);
      run.dialog = true; run.keys = false; run.focus = "dlg0";
      render();
      return;
    }
    if (run.dialog) {
      if (id === "dlg0") {
        run.dialog = false; run.focus = "";
        if (run.step === "warm" && run.warm) {
          var wc = Warmup.current(run.warm);
          if (wc.kind === "match") {
            if (Warmup.allMatched(run.warm)) { showPart("scene"); return; }
            warmFocusNext();
            render();
            return;
          }
          if (wc.kind === "card") sayWarmCard();
        }
        render();
      } else if (id === "dlg1") { leaveRun(); }
      return;
    }
    if (run.step === "warm") { warmActivate(id); return; }
    if (run.step === "part") { partNext(); return; }
    if (run.step === "play") { playActivate(id); return; }
    if (run.step === "drill") { drillActivate(id); return; }
    if (run.step === "done" && id === "next") { sfx("tap"); leaveRun(); return; }
    if (run.step === "photo" && id === "next") { sfx("tap"); leaveRun(); }
  }

  /* ---------- touch first, then the keys; both read the same targets ---------- */
  function pointerDown(e) {
    if (!settled || !scr) return;
    byTouch = true;
    stopFling();                                   /* a finger on a moving list stops it, as on a phone */
    var board = warmBoard(), p = scr.point(e);
    drag = {
      p: p, scroll: board ? board.scroll || 0 : screen === "phrases" ? PB.scroll : PM.scroll, moved: false
    };
    flick.down(p.y, Date.now());
  }
  /* ---------- the fling: a list let go while moving keeps going and slows down (owner, 2026-12-01: the path
     stopped dead under the finger). LoLearn.ui.fling keeps the finger's speed and its decay; this drives the
     frames for whichever list the finger moved. ---------- */
  var flick = LoLearn.ui.fling(), flickRun = 0;
  /* the scroll a drag or a fling moves: the warm-up board, the phrasebook or the path, read and written alike */
  function scrollBox() {
    var board = warmBoard();
    if (board) return { get: function () { return board.scroll || 0; }, set: function (v) { board.scroll = clamp(Math.round(v), 0, board.scrollMax); }, max: function () { return board.scrollMax; } };
    if (screen === "phrases") return { get: function () { return PB.scroll; }, set: function (v) { PB.scroll = clamp(Math.round(v), 0, PB.maxScroll); }, max: function () { return PB.maxScroll; } };
    if (screen === "path") return { get: function () { return PM.scroll; }, set: function (v) { PM.scroll = clamp(Math.round(v), 0, PM.maxScroll); }, max: function () { return PM.maxScroll; } };
    return null;
  }
  function startFling() {
    var box = scrollBox();
    if (!box || !flick.moving()) { flick.stop(); return; }
    var where = screen, pos = box.get(), t0 = Date.now(), me = ++flickRun;
    var tick = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (f) { return setTimeout(f, 16); };
    function step() {
      if (me !== flickRun || screen !== where || !flick.moving()) return;
      var now = Date.now();
      pos = flick.step(now - t0, pos, box.max());
      t0 = now;
      box.set(pos);
      paint();
      if (flick.moving()) tick(step);
    }
    tick(step);
  }
  function stopFling() { flick.stop(); flickRun++; }
  /* the warm-up's match board when it can scroll, else null */
  function warmBoard() {
    if (screen !== "run" || !run || run.step !== "warm" || run.dialog || !run.warm || !run.warm.scrollMax) return null;
    return Warmup.current(run.warm).kind === "match" ? run.warm : null;
  }
  function pointerMove(e) {
    var board = warmBoard();
    if (!drag || (screen !== "path" && screen !== "phrases" && !board)) return;
    var py = scr.point(e).y, dy = py - drag.p.y;
    flick.move(py, Date.now());
    if (Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) {
      if (board) board.scroll = clamp(Math.round(drag.scroll - dy), 0, board.scrollMax);
      else if (screen === "phrases") PB.scroll = clamp(Math.round(drag.scroll - dy), 0, PB.maxScroll);
      else PM.scroll = clamp(Math.round(drag.scroll - dy), 0, PM.maxScroll);
      paint();
    }
  }
  function pointerUp(e) {
    var d = drag;
    drag = null;
    if (!d || !scr) return;
    if (d.moved) {
      flick.up(scr.point(e).y, Date.now());
      startFling();
      return;
    }
    var i = LoLearn.ui.hit(targets, scr.point(e));
    if (i >= 0) activate(targets[i].id);
    else paint();
  }
  function onKey(button) {
    if (!settled) return;
    byTouch = false;
    stopFling();
    var dir = button === "up" || button === "down" || button === "left" || button === "right";
    if (screen === "title") { if (titleMenu) titleMenu.press(button); return; }
    if (screen === "phrases") {
      if (button === "up" || button === "down") {
        PB.sel = clamp(PB.sel + (button === "up" ? -1 : 1), 0, Math.max(0, PB.count - 1));
        phraseEnsureVisible();
        paint();
        return;
      }
      if (button === "a" || button === "start") { if (guard && !guard()) return; phraseSpeak(PB.sel); return; }
      if (button === "b") { openTitle(); return; }
      return;
    }
    if (screen === "path") {
      if (button === "up" || button === "down") {
        PM.scroll = clamp(PM.scroll + (button === "up" ? -34 : 34), 0, PM.maxScroll);
        paint();
        return;
      }
      if (dir) {
        PM.keys = true;
        var at = focusIndex();
        var i = LoLearn.ui.nav(targets, Math.max(0, at), button);
        if (targets[i]) PM.focus = targets[i].id;
        paint();
        return;
      }
      if (button === "a" || button === "start") { var d = defaultId(); if (d) activate(d); return; }
      if (button === "b") { openTitle(); return; }
      return;
    }
    if (!run) return;
    if (dir) {
      run.keys = true;
      var cur = focusIndex();
      var ni = LoLearn.ui.nav(targets, Math.max(0, cur), button);
      if (targets[ni]) run.focus = targets[ni].id;
      paint();
      return;
    }
    if (button === "a") {
      var d = run.focus || defaultId();
      /* the guard covers A as well as a tap; the quit key is the one A never is */
      if (guard && !guard()) return;
      /* the first A shows the cursor on the first option; it never picks it by surprise */
      if (!run.keys && d && (d.indexOf("opt") === 0 || d.indexOf("tile") === 0 || d.charAt(0) === "L" || d.charAt(0) === "R")) {
        run.keys = true; run.focus = d; paint(); return;
      }
      activate(d);
      return;
    }
    if (button === "b") {
      if (run.dialog) { activate("dlg0"); return; }
      if (run.step === "photo" || run.step === "done") { leaveRun(); return; }
      if (run.phase === "ask" && run.ex && run.ex.view === "build" && run.placed.length) {
        run.placed.pop(); sfx("tick"); render(); return;
      }
      activate("quit");
      return;
    }
    if (button === "start") {
      if (run.step === "photo" || run.step === "done") { activate("next"); return; }
      if (run.phase === "fb") { activate("next"); return; }
      if (run.step === "drill" && run.ex) {
        if (run.ex.view === "build" && run.placed.length) { activate("check"); return; }
        if (run.ex.view === "fill" && run.filled.length && run.filled.indexOf(null) < 0) { activate("check"); return; }
      }
      if (run.step === "play" && run.moment && (run.moment.kind === "line" || run.moment.kind === "oops" || run.moment.kind === "serve")) { activate("next"); return; }
      var d2 = defaultId(); if (d2) activate(d2);
    }
  }

  /* ---------- for the e2e: where the targets are and what the app is doing ---------- */
  function cssTargets() {
    if (screen === "title") return titleTargets();
    if (!scr || !canvas) return [];
    var r = canvas.getBoundingClientRect();
    var k = scr.u * (scr.cssW / scr.devW);
    return targets.map(function (t) {
      return { id: t.id, r: { x: r.left + t.r.x * k, y: r.top + t.r.y * k, w: t.r.w * k, h: t.r.h * k } };
    });
  }
  function summary() {
    var out = {
      screen: screen, lesson: "", kind: "", step: "", phase: "", index: 0, total: 0,
      free: "", options: 0, noAudio: false, dialog: false, voice: hasVoice(), ready: settled,
      phraseCount: seenPhraseCount(), phraseScroll: PB.scroll, phraseMax: PB.maxScroll,
      pathScroll: PM.scroll, pathMax: PM.maxScroll, flinging: flick.moving(),
      phraseIds: screen === "phrases" && PB.list ? PB.list.map(function (p) { return p.id; }) : [],
      prog: data.prog.les.slice(), seen: data.seen.slice(), due: dueCount(), unitBadge: unitBadge(),
      passed: TRIP.filter(function (u) { return unitPassed(u.n); }).map(function (u) { return u.n; }),
      goal: LoLearn.progress.goalToday(data.prog.goal, today()),
      goalShown: goalShown(today()),
      streak: LoLearn.srs.liveStreak(data.srs.days, today()),
      picks: data.picks, mayTap: !guard || guard(), quitSub: quitSub(), kitQuitSub: TT.quitSub,
      dialogSub: drawnDialog ? drawnDialog[1] : ""
    };
    if (run) {
      out.kind = run.kind;
      out.unit = runUnit();
      out.keys = !!run.keys; out.focus = run.focus || "";
      out.step = run.step;
      out.lesson = run.playOf || "";
      out.part = run.part || "";
      out.noAudio = !!run.noAudio;
      out.dialog = !!run.dialog;
      out.keys = !!run.keys;
      out.focus = run.focus || "";
      out.totalLine = run.totalLine || "";
      out.index = run.at;
      out.total = run.ids.length;
      if (run.step === "part") {
        var pc = partCard();
        out.phase = run.part;
        out.total = run.due ? run.due.length : run.ids.length;
        out.partName = pc.name;
        out.partSub = pc.sub;
        out.partRow = pc.parts.map(function (c) { return c.label; });
        out.partOn = pc.parts.map(function (c) { return c.on; });
      } else if (run.step === "warm" && run.warm) {
        var wc = Warmup.current(run.warm);
        out.phase = wc.kind;
        out.index = run.warm.at;
        out.total = run.warm.total;
        out.warm = {
          phase: run.warm.phase, at: run.warm.at, cards: run.warm.cards.length, total: run.warm.total,
          matched: Warmup.matchedCount(run.warm), skip: !!run.warm.skip,
          wrong: Object.keys(run.warm.wrong), left: run.warm.left, right: run.warm.right,
          scroll: run.warm.scroll || 0, scrollMax: run.warm.scrollMax || 0
        };
      } else if (run.step === "play" && run.moment) {
        var c = run.moment;
        out.phase = c.kind;
        out.free = c.free || "";
        out.options = (c.kind === "choice" ? c.choices : c.kind === "free" ? c.options : []).length;
        out.answer = c.kind === "choice" ? c.answer : -1;
        out.labels = (c.kind === "choice" ? c.choices.map(function (x) { return x.text; })
          : c.kind === "free" ? c.options.map(function (x) { return x.label; }) : []);
        if (c.kind === "free") {
          out.subLabels = freeOptions(c).map(function (o) { return o.sub; });
          out.keyW = run.freeKeyW || 0;
          out.keyH = run.freeKeyH || 0;
          out.labelW = (c.options || []).map(function (o) { return scr.measure(String(o.label || ""), 1); });
        }
        if (c.kind === "serve") {
          out.serve = c.show.map(function (d) { return d.item; });
          out.serveKeys = c.show.map(function (d) { return d.key; });
          out.dish = run.serveSel >= 0 && c.show[run.serveSel] ? c.show[run.serveSel].item : "";
          out.label = out.dish ? dishLabel(out.dish) : "";
          out.serveBoxes = run.serveBoxes || null;
          out.labelBox = run.labelBox || null;
        }
        out.level = c.level || 0;
      } else if (run.step === "drill") {
        out.phase = run.phase;
        out.type = run.ex ? run.ex.type : "";
        out.ex = run.ex;
        out.fb = run.fb;
        out.gapW = run.gapW || 0;
        out.index = run.drill ? run.drill.index() : 0;
        out.total = run.drill ? run.drill.count() : 0;
        out.placed = run.placed.slice();
        out.filled = run.filled.slice();
      } else if (run.step === "photo") { out.phase = "photo"; out.photo = run.photo; }
      else if (run.step === "done") { out.phase = "done"; out.end = run.end; }
      if (run.step === "play") out.receipt = receiptOn() ? receiptData() : null;
    }
    if (screen === "path" && scr) out.foot = pathModel().foot;
    return out;
  }

  /* ---------- boot ---------- */
  canvas = document.createElement("canvas");
  canvas.className = "learn";
  document.getElementById("stage").appendChild(canvas);
  scr = LoLearn.ui.create(canvas, { font: (typeof LoTitle !== "undefined" && LoTitle.fontData) ? LoTitle.fontData() : null });
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", function () { drag = null; });

  function relayout() {
    if (!scr || !settled) return;
    paint();
    if (screen === "path") startBlink();
  }
  window.addEventListener("resize", relayout);
  if (typeof window.ResizeObserver === "function") new window.ResizeObserver(relayout).observe(document.documentElement);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") {
      stopFrames(); stopBlink(); stopWarmTimer(); stopWarmSayTimer(); stopDrillSay();
      return;
    }
    if (run && run.step === "warm" && run.warm) {
      var wc = Warmup.current(run.warm);
      if (wc.kind === "match") {
        if (Warmup.allMatched(run.warm)) { showPart("scene"); return; }
        if (warmWrongPending()) { Warmup.clearWrong(run.warm); warmFocusNext(); }
      } else if (wc.kind === "card") sayWarmCard();
    }
    relayout();
    if (wantsFrames()) { paint(); startFrames(); }
  });
  if (typeof PAD !== "undefined" && PAD.on) PAD.on("press", onKey);
  else document.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k.indexOf("Arrow") === 0) { e.preventDefault(); onKey(k.slice(5).toLowerCase()); }
    else if (k === "x" || k === "X") { e.preventDefault(); onKey("a"); }
    else if (k === "z" || k === "Z") { e.preventDefault(); onKey("b"); }
    else if (k === "Enter") { e.preventDefault(); onKey("start"); }
  }, false);
  document.documentElement.lang = LANG === "en" ? "en" : "zh-CN";

  window.__et = { targets: cssTargets, state: summary };

  render();
  if (typeof PAD !== "undefined" && PAD.load) {
    PAD.load(KEY).then(function (saved) {
      applyLoad(SaveDoc.load(saved, false, ORDER, LESSON_IDS));
    }, function () {
      applyLoad(SaveDoc.load(null, true, ORDER, LESSON_IDS));
    });
  } else {
    loaded = true; settled = true; render();
  }
})();
