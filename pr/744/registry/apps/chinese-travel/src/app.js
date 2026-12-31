/* Chinese for Travel / 中文·旅游篇: this course's own configuration. MIT License.
   The screens and the flow are sdk/lo-course.js (LoCourse.app); what is left here is the course alone: the words
   of its UI in both languages, the trip's units, and the call that hands the library its data, its art and the
   hooks src/trip.js keeps (the prices, the bill, the bill card, the dish labels, the tone question).
   The learned language is Chinese (profile zh: target zh, gloss en, reading py), so every line of the course is
   hanzi over pinyin over English, and the UI follows the player's phone (PAD.lang; en for an American learner).
   ES5 on purpose: the app is inlined into an iframe with no modules. */
(function () {
  "use strict";

  /* every word of the app's own chrome; the course's own Chinese lines stay Chinese in either UI (design 1).
     hookLike holds the teaching card's sounds-like line: 像 "knee how" / like "knee how" */
  var WORDS = {
    zh: {
      title: "中文·旅游篇", you: "你", youSay: "你说：",
      learn: "学习", phrasebook: "短语本", phrEmpty: "先上一课，这里会收着这一课的词句",
      lessonAt: "第 {n} 课", allDone: "全部学完", phrCount: "{n} 个词句",
      reviewDone: "复习完成", statRight: "答对", statUp: "升盒", statTomorrow: "明天", statStreak: "连续",
      streakDays: "连续 {n} 天", quitSubR: "已经答过的会保存",
      subtotal: "小计", tax: "税", total: "一共 {money}", receiptNote: "不收税，不收小费。",
      week: ["日", "一", "二", "三", "四", "五", "六"],
      next: "继续", check: "检查", hearWord: "点这里听", noAudio: "现在不方便听",
      askMeaning: "选出它的意思", askEnglish: "选出它的中文", askHear: "听一听，选出这个词",
      askWord: "读一读，选出这个词", askTone: "听一听，选声调",
      askFill: "填上缺的词", right: "对！", answer: "答案：", tapOn: "点一下继续",
      askMatch: "把中文和英文配对", skip: "跳过",
      partWarm: "热身", partScene: "场景", partPractice: "练习", partReview: "复习",
      partQuiz: "单元测验", partQuizSub: "{n}课的词句混在一起考",
      partWarmSub: "先认识 {n} 个词", partPracticeSub: "把刚学的词句再用一遍",
      partReviewSub: "今天有 {n} 句要复习",
      goOn: "继续", serveHint: "点一下，听一听",
      quitQ: "退出这一课？", quitSub: "这一课的进度不会保存", stay: "继续学", quit: "退出",
      start: "开始", goalFoot: "今日 {n}/{g}", daysTab: "连续 {n} 天",
      reviewBtn: "复习 {n}", reviewNone: "复习", soon: "即将推出",
      unitTest: "关", badge: "单元 {u} 过关", badgeSub: "{n}课的词句都考了一遍",
      phrasesN: "学会 {n} 个词句", unitPhrases: "本单元共 {n} 个词句",
      toPath: "回到路线",
      unreadable: "存档读不出来", noVoice: "中文朗读暂不可用；仍可继续学习。",
      legacy: "此版本不支持中文朗读；仍可继续学习。",
      hookLike: "像 \"{hook}\""
    },
    en: {
      title: "Chinese for Travel", you: "You", youSay: "You say:",
      learn: "Learn", phrasebook: "Phrasebook", phrEmpty: "Finish a lesson and its phrases collect here",
      lessonAt: "Lesson {n}", allDone: "All done", phrCount: "{n} phrases",
      reviewDone: "Review done", statRight: "Right", statUp: "Boxes up", statTomorrow: "Tomorrow", statStreak: "Streak",
      streakDays: "{n}-day streak", quitSubR: "What you answered is kept",
      subtotal: "Subtotal", tax: "Tax", total: "Total {money}", receiptNote: "No tax, no tip.",
      week: ["S", "M", "T", "W", "T", "F", "S"],
      next: "Continue", check: "Check", hearWord: "Tap to hear", noAudio: "Can't listen now",
      askMeaning: "Pick its meaning", askEnglish: "Choose the Chinese", askHear: "Pick the word you hear",
      askWord: "Read it, pick the word", askTone: "Pick its tone",
      askFill: "Fill in the missing word", right: "Right!", answer: "Answer: ", tapOn: "Tap to go on",
      askMatch: "Match the pairs", skip: "Skip",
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
      unreadable: "Save can't be read", noVoice: "Chinese speech is unavailable; you can keep studying.",
      legacy: "Chinese speech needs a newer handheld; keep studying.",
      hookLike: "like \"{hook}\""
    }
  };

  /* the whole trip, unit by unit (docs/design/chinese-travel.md section 2); a unit without lessons is a sign
     until its lessons arrive. Unit 0 is the pinyin first step, before the airport */
  var TRIP = [
    { n: 0, zh: "拼音打底", en: "Pinyin basics" },
    { n: 1, zh: "落地", en: "Arrival" },
    { n: 2, zh: "出行", en: "Getting around" },
    { n: 3, zh: "酒店", en: "Hotel" },
    { n: 4, zh: "吃", en: "Eating" },
    { n: 5, zh: "买", en: "Shopping" },
    { n: 6, zh: "景点和麻烦", en: "Sights & trouble" }
  ];

  LoCourse.app({
    key: "chinese-travel-state",
    course: COURSE, trip: TRIP, words: WORDS,
    scenes: Scenes, cover: TITLE_COVER,
    profile: LoCourse.profiles.zh,
    testHook: "__ct",
    ext: Trip.ext
  });
})();
