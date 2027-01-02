/* English for Travel / 英语·旅游篇: this course's own data and New York's part of it. MIT License.
   The screens and the flow are sdk/lo-course.js 0.1.0 (LoCourse.app); what is left here is the course alone:
   its words, its trip's units, and the check (4-2's prices, New York City's 8.875% sales tax, 4-3's bill, tip
   and receipt), plus the menu's notebook keys, the water row and the dish names. LoCourse.app takes them as its
   data and its ext hooks; the old global names Play, Drill, Warmup, Parts, CourseMap, SaveDoc and UnitTest stay
   in src/trip.js for the tests. ES5 on purpose: the app is inlined into an iframe with no modules. */
(function () {
  "use strict";

  var LANG = (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh";

  /* every word of the app's own chrome; the course's own Chinese lines stay Chinese in either UI (design 1) */
  var WORDS = {
    zh: {
      title: "英语·旅游篇", you: "你", youSay: "你说：",
      learn: "学习", phrasebook: "短语本", phrEmpty: "先上一课，这里会收着这一课的词句",
      lessonAt: "第 {n} 课", allDone: "全部学完", phrCount: "{n} 个词句",
      reviewDone: "复习完成", statRight: "答对", statUp: "升盒", statTomorrow: "明天", statStreak: "连续",
      streakDays: "连续 {n} 天", quitSubR: "已经答过的会保存",
      subtotal: "小计", tax: "税", total: "总计 {money}", receiptNote: "税是 8.875%。",
      week: ["日", "一", "二", "三", "四", "五", "六"],
      next: "继续", check: "检查", hearWord: "点这里听", noAudio: "现在不方便听",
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
      next: "Continue", check: "Check", hearWord: "Tap to hear", noAudio: "Can't listen now",
      askMeaning: "Pick its meaning", askEnglish: "Pick its English", askHear: "Pick what you hear", askWord: "Read it and pick the word",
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
  };
  var TXT = WORDS[LANG];

  /* the whole trip, unit by unit; a unit without lessons is a sign until its lessons arrive */
  var TRIP = [
    { n: 1, zh: "抵达", en: "Arrival" },
    { n: 2, zh: "出行", en: "Transit" },
    { n: 3, zh: "酒店", en: "Hotel" },
    { n: 4, zh: "吃", en: "Eating" },
    { n: 5, zh: "逛街", en: "Shops" },
    { n: 6, zh: "麻烦", en: "Trouble" }
  ];

  /* ---------- the check: 4-2's order on 4-3's bill ---------- */
  var DEFAULT_PICKS = { drink: "iced tea", starter: "soup of the day", main: "burger" };
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function unitPicks(picks) {
    /* a lesson uses what 4-2 stored; before any order it is the menu's default */
    var p = picks && picks.u4;
    if (isObj(p) && (p.drink || p.starter || p.main || p.dessert)) return p;
    return DEFAULT_PICKS;
  }
  function billNow(picks) { var p = unitPicks(picks); return Play.bill(p, Play.tipPctOf(p)); }
  function receiptData(picks) {
    var b = billNow(picks);
    return {
      items: b.items.map(function (it) { return { name: it.name, cents: it.cents, price: Play.money(it.cents) }; }),
      subtotal: Play.money(b.subtotal), tax: Play.money(b.tax), total: Play.money(b.total),
      note: TXT.receiptNote
    };
  }
  /* the receipt is drawn with the screen helpers LoCourse.app hands in: it knows nothing of dollars itself */
  function drawReceipt(scr, picks, at) {
    var col = scr.column(), b = billNow(picks), o = at || {};
    var note = true, rows = b.items.length + 2 + 1;
    var h = 8 + rows * 13, y0 = scr.H - 4 - h;
    /* never over the speech box (owner, 2026-12-02): at the foot when it is clear of the box, else over the picture
       above it; on a stage with room for neither, the tax note goes and the bill sits at the foot */
    if (isFinite(o.boxBottom) && y0 < o.boxBottom + 4) {
      if (o.boxTop - 4 - h >= 28) y0 = o.boxTop - 4 - h;
      /* the box is as tall as the lesson's longest line, this one's words sit at its top: the bill may lie on its
         empty foot (tests/course-fit.test.mjs proves no word goes under it), never past the screen */
      else { note = false; rows--; h -= 13; y0 = scr.H - 4 - h; }
    }
    var card = { x: col.x - 2, y: y0, w: col.w + 4, h: h };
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
    if (note) scr.center(scr.clip(TXT.receiptNote, w, 1), x, w, y, scr.DARK, 1);
    return card;
  }
  function dishLabel(item) {
    var zh = Scenes.dishes && Scenes.dishes[item] ? Scenes.dishes[item].zh : "";
    return zh ? item + " / " + zh : String(item || "");
  }
  function dishLines(item) {
    return [item, (Scenes.dishes[item] || {}).zh || ""].filter(Boolean);
  }

  var ext = {
    pickKey: Play.pickKey,
    pickValue: Play.pickValue,
    /* the amount under a percentage is unit 4's bill (4-2's order); another unit's tip pad shows the label alone */
    optionSub: function (unit, free, label, picks) {
      if (unit !== 4) return "";
      return LoCourse.map.optionSub(unit, free, label, function (pct) {
        return Play.money(Play.bill(unitPicks(picks), pct).tip);
      });
    },
    /* 4-3's tip: the next card carries what was actually paid, tax and tip included */
    totalLine: function (lessonId, T, picks) {
      if (lessonId !== "u4-3") return "";
      return LoCourse.map.fmt(T.total, { money: Play.money(billNow(picks).total) });
    },
    /* the receipt is the check line itself (4-3's "Here you go."), not every line until the next act: the bill is
       unit 4's, so no other unit draws it */
    receipt: {
      on: function (state) {
        return state.unit === 4 && state.step === "play" && state.lineAct === "check";
      },
      data: receiptData,
      draw: drawReceipt
    },
    dishLabel: dishLabel,
    dishLines: dishLines
  };

  LoCourse.app({
    key: "english-travel-state",
    course: COURSE, trip: TRIP, words: WORDS,
    scenes: Scenes, cover: TITLE_COVER,
    profile: LoCourse.profiles.en,
    testHook: "__et",
    ext: ext
  });
})();
