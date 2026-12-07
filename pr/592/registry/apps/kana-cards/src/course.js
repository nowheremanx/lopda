/* 五十音图 / Kana: what the lessons teach. MIT License.
   Pure data plus two lookups: no DOM, no PAD, no clock, so the app and the tests run this same copy.
   A lesson teaches one row of the table (わ and ん share one); four units group them on the path.
   The words are the app's own short list of everyday words, each with a Chinese and an English meaning.
   Hiragana gets native words, katakana gets loanwords, as a learner meets them. A word is only asked once
   every kana in it has been taught; "ー" (the long vowel mark) needs no lesson.
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var KanaCourse = (function () {
  /* kana indices into the app's tables (the 五十音 order of HIRA / KATA / ROMA) */
  var LESSONS = [
    { unit: 0, kana: [0, 1, 2, 3, 4] },        /* あ */
    { unit: 0, kana: [5, 6, 7, 8, 9] },        /* か */
    { unit: 0, kana: [10, 11, 12, 13, 14] },   /* さ */
    { unit: 1, kana: [15, 16, 17, 18, 19] },   /* た */
    { unit: 1, kana: [20, 21, 22, 23, 24] },   /* な */
    { unit: 1, kana: [25, 26, 27, 28, 29] },   /* は */
    { unit: 2, kana: [30, 31, 32, 33, 34] },   /* ま */
    { unit: 2, kana: [35, 36, 37] },           /* や */
    { unit: 2, kana: [38, 39, 40, 41, 42] },   /* ら */
    { unit: 2, kana: [43, 44, 45] },           /* わ を ん */
    { unit: 3, kana: [46, 47, 48, 49, 50] },   /* が */
    { unit: 3, kana: [51, 52, 53, 54, 55] },   /* ざ */
    { unit: 3, kana: [56, 57, 58, 59, 60] },   /* だ */
    { unit: 3, kana: [61, 62, 63, 64, 65] },   /* ば */
    { unit: 3, kana: [66, 67, 68, 69, 70] }    /* ぱ */
  ];
  var UNITS = {
    zh: ["清音 一", "清音 二", "清音 三", "浊音"],
    en: ["Basics 1", "Basics 2", "Basics 3", "Voiced"]
  };
  /* [kana, 中文, English] */
  var WORDS = {
    hira: [
      ["あい", "爱", "love"], ["いえ", "家", "house"], ["うえ", "上面", "up"], ["あお", "蓝色", "blue"],
      ["いけ", "池塘", "pond"], ["かお", "脸", "face"], ["えき", "车站", "station"], ["あき", "秋天", "autumn"],
      ["こい", "鲤鱼", "carp"], ["きく", "菊花", "mum"], ["かさ", "伞", "umbrella"], ["あし", "脚", "leg"],
      ["いす", "椅子", "chair"], ["すし", "寿司", "sushi"], ["しお", "盐", "salt"], ["うし", "牛", "cow"],
      ["くつ", "鞋", "shoes"], ["つくえ", "桌子", "desk"], ["そと", "外面", "outside"], ["した", "下面", "down"],
      ["ねこ", "猫", "cat"], ["いぬ", "狗", "dog"], ["なつ", "夏天", "summer"], ["さかな", "鱼", "fish"],
      ["にく", "肉", "meat"], ["ひと", "人", "person"], ["はな", "花", "flower"], ["ふね", "船", "boat"],
      ["ほし", "星星", "star"], ["ふく", "衣服", "clothes"], ["うみ", "海", "sea"], ["やま", "山", "mountain"],
      ["みみ", "耳朵", "ear"], ["むし", "虫子", "bug"], ["もも", "桃子", "peach"], ["ゆき", "雪", "snow"],
      ["よる", "夜晚", "night"], ["はる", "春天", "spring"], ["さる", "猴子", "monkey"], ["くるま", "汽车", "car"],
      ["そら", "天空", "sky"], ["とり", "鸟", "bird"], ["りす", "松鼠", "squirrel"], ["かわ", "河", "river"],
      ["わたし", "我", "me"], ["ほん", "书", "book"], ["みかん", "橘子", "tangerine"], ["かぜ", "风", "wind"],
      ["ひざ", "膝盖", "knee"], ["かぎ", "钥匙", "key"], ["ゆび", "手指", "finger"], ["まど", "窗户", "window"],
      ["ぶた", "猪", "pig"], ["からだ", "身体", "body"], ["でんわ", "电话", "phone"], ["ごはん", "米饭", "rice"],
      ["みず", "水", "water"], ["かばん", "包", "bag"], ["ねずみ", "老鼠", "mouse"], ["さんぽ", "散步", "walk"],
      ["てんぷら", "天妇罗", "tempura"], ["たんぽぽ", "蒲公英", "dandelion"]
    ],
    kata: [
      ["ココア", "可可", "cocoa"], ["ケーキ", "蛋糕", "cake"], ["アイス", "冰淇淋", "ice cream"], ["スキー", "滑雪", "ski"],
      ["ソース", "酱汁", "sauce"], ["テキスト", "课本", "textbook"], ["タクシー", "出租车", "taxi"], ["テニス", "网球", "tennis"],
      ["ナイフ", "刀", "knife"], ["ノート", "本子", "notebook"], ["ハム", "火腿", "ham"], ["メモ", "便条", "memo"],
      ["ミルク", "牛奶", "milk"], ["トマト", "番茄", "tomato"], ["ホテル", "酒店", "hotel"], ["レモン", "柠檬", "lemon"],
      ["メロン", "甜瓜", "melon"], ["ワイン", "葡萄酒", "wine"], ["カメラ", "相机", "camera"], ["ライオン", "狮子", "lion"],
      ["キリン", "长颈鹿", "giraffe"], ["コアラ", "考拉", "koala"], ["ゲーム", "游戏", "game"], ["ギター", "吉他", "guitar"],
      ["ゴルフ", "高尔夫", "golf"], ["ズボン", "裤子", "trousers"], ["ラジオ", "收音机", "radio"], ["ドア", "门", "door"],
      ["テレビ", "电视", "TV"], ["バナナ", "香蕉", "banana"], ["バス", "公交车", "bus"], ["パン", "面包", "bread"],
      ["ピアノ", "钢琴", "piano"], ["パンダ", "熊猫", "panda"], ["ペン", "笔", "pen"], ["ペンギン", "企鹅", "penguin"]
    ]
  };
  var LONG = "ー";

  function lessonCount() { return LESSONS.length; }
  function lesson(i) { return LESSONS[i] || null; }
  function unitName(u, lang) { return (UNITS[lang === "en" ? "en" : "zh"] || [])[u] || ""; }

  /* the kana taught up to and including lesson n, as a map of index -> true */
  function taught(n) {
    var out = {};
    for (var i = 0; i <= n && i < LESSONS.length; i++) LESSONS[i].kana.forEach(function (k) { out[k] = true; });
    return out;
  }

  /* the words a learner can spell after lesson n: every character taught (or the long mark).
     table is the script's kana list, so a word maps back to indices. */
  function wordsFor(script, n, table) {
    var known = taught(n), at = {}, out = [];
    table.forEach(function (ch, i) { at[ch] = i; });
    (WORDS[script === "kata" ? "kata" : "hira"] || []).forEach(function (w) {
      var chars = Array.from(w[0]), ok = chars.length > 1;
      chars.forEach(function (ch) { if (ch !== LONG && !(ch in at && known[at[ch]])) ok = false; });
      if (ok) out.push({ text: w[0], chars: chars, zh: w[1], en: w[2] });
    });
    return out;
  }

  return { LESSONS: LESSONS, WORDS: WORDS, LONG: LONG, lessonCount: lessonCount, lesson: lesson,
    unitName: unitName, taught: taught, wordsFor: wordsFor };
})();
