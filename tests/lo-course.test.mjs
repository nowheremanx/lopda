// lo-course: the seams of sdk/lo-course.js only, not the course's behaviour (tests/english-travel.test.mjs
// asks that, on the real unit 4 course). Here: the file is the ES5 block it claims to be; the language profile
// really is what drill.build reads; play's pick key goes through ext.pickKey and falls back to the first word; and
// this course's check (its prices, tax, tip and money format) stayed in the app's src/trip.js, not in the library.
// 0.2.0's additions are here too: profiles.zh and the reading (py/seg), and ext.drills, on a hand-written Han lesson.
// No browser: sdk/lo-learn.js then sdk/lo-course.js run in node:vm, as tests/english-travel.test.mjs loads them.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const read = (...parts) => readFileSync(join(ROOT, ...parts), "utf8");
const SRC = read("sdk", "lo-course.js");

function context() {
  const ctx = vm.createContext({ console });
  ctx.window = ctx;
  for (const [key, src] of [["learn", read("sdk", "lo-learn.js")], ["locourse", SRC]]) {
    vm.runInContext(src, ctx, { filename: key + ".js" });
  }
  return ctx;
}
const C = context();
const LoCourse = C.LoCourse;
/* values made inside the vm have that realm's prototypes, which a strict deepEqual refuses */
const plain = (v) => JSON.parse(JSON.stringify(v));

/* ---------- the file itself ---------- */

test("lo-course: an ES5 block whose header names its version", () => {
  assert.ok(SRC.startsWith("/* lo-course.js 0.2.0: the scene-course player for Lo-PDA learning apps. MIT License."),
    "the first line names the file and the version");
  assert.ok(SRC.includes('var VERSION = "0.2.0";'), "the version is in the file");
  assert.ok(SRC.includes("var LoCourse = (function () {"), "one IIFE, one global");
  assert.ok(!SRC.includes("</script"), "never the text that would close an app's script block");
  assert.equal(LoCourse.VERSION, "0.2.0");
});

/* ---------- the profile: drill.build reads the current one, at call time ---------- */

/* one tiny lesson, in both languages: a greeting and an order question on it */
const TINY = {
  id: "t1",
  title: { zh: "问候", en: "Greeting" },
  lines: [{ who: "you", zh: "你好。", en: "Hello." }],
  teach: [{ zh: "你好", en: "Hello" }],
  drill: [{ type: "meaning", line: 0 }, { type: "order", line: 0 }],
  phrases: [{ id: "t1.1", line: 0, zh: "你好。", en: "Hello." }]
};

/* a course in Chinese: the target is the Han sentence, the gloss its English, words are single characters and
   tiles are joined with no space (what the Chinese course will fill in; only the seams are tested here) */
const ZH = {
  target: "zh",
  gloss: "en",
  words: (text) => Array.from(String(text === undefined || text === null ? "" : text)),
  clean: (w) => String(w === undefined || w === null ? "" : w),
  norm: (w) => String(w === undefined || w === null ? "" : w),
  textKey: (text) => String(text === undefined || text === null ? "" : text).trim(),
  join: (tokens) => tokens.join(""),
  wordChar: "\\u4e00-\\u9fff",
  isWord: (w) => String(w || "").length > 0,
  fits: { words: 12, chars: 24, gloss: 40 },
  say: { lang: "zh" },
  first: (text) => String(text === undefined || text === null ? "" : text).charAt(0)
};

test("profile: setup changes what the drill reads, and setup back to en restores it", () => {
  LoCourse.setup({ profile: LoCourse.profiles.en });
  const enList = plain(LoCourse.drill.build(TINY, 1));
  assert.equal(enList[0].type, "meaning");
  assert.equal(enList[0].big, "Hello.", "the target text is the line's en");
  assert.equal(enList[1].sentence, "Hello.", "an English order question is words");

  LoCourse.setup({ profile: ZH });
  const zhList = plain(LoCourse.drill.build(TINY, 1));
  assert.equal(zhList[0].big, "你好。", "the target text is the line's zh under this profile");
  assert.deepEqual(zhList[0].options.map((o) => o.text), ["Hello."], "the meanings are the gloss texts");
  assert.equal(zhList[1].sentence, "你好。", "characters joined with no space");
  assert.deepEqual(zhList[1].seq, ["你", "好", "。"], "the target text is split per character");

  LoCourse.setup({ profile: LoCourse.profiles.en });
  assert.equal(plain(LoCourse.drill.build(TINY, 1))[0].big, "Hello.", "back to en");
});

/* ---------- the ext hook: a menu line's notebook key ---------- */

const MENU = {
  lines: [{
    who: "you", free: "menu", en: "Drinks", zh: "饮料",
    options: [{ label: "Lemonade", item: "lemonade" }]
  }]
};
function picked(picks) {
  const state = LoCourse.play.start(MENU, {}, 1);
  assert.equal(LoCourse.play.current(state).kind, "free");
  LoCourse.play.answer(state, 0);
  return plain(LoCourse.play.picks(state));
}

test("play: pickKey is the ext's key when it has one, else the title's first word", () => {
  LoCourse.setup({ profile: LoCourse.profiles.en, ext: { pickKey: (line) => (line && line.en === "Drinks" ? "drink" : "") } });
  assert.deepEqual(picked({}), { drink: "lemonade" }, "the course's own key for its menu");

  /* an ext that does not know the line returns "", so the library keeps its own fallback */
  LoCourse.setup({ profile: LoCourse.profiles.en, ext: { pickKey: () => "" } });
  assert.deepEqual(picked({}), { drinks: "lemonade" }, "the first word of the title");

  /* no ext at all: the same fallback */
  LoCourse.setup({ profile: LoCourse.profiles.en });
  assert.deepEqual(picked({}), { drinks: "lemonade" });
});

/* ---------- the ext hook: the value a free option stores ---------- */

const WATER = {
  lines: [{
    who: "you", free: "menu", en: "Drinks", zh: "饮料",
    options: [{ label: "Water" }]
  }]
};
function waterPick() {
  const state = LoCourse.play.start(WATER, {}, 1);
  assert.equal(LoCourse.play.current(state).kind, "free");
  LoCourse.play.answer(state, 0);
  return plain(LoCourse.play.picks(state));
}

test("play: pickValue is the ext's value when it has one, else the library stores nothing", () => {
  /* no hook: a label with no item and no tip is stored as "" (the notebook drops it) */
  LoCourse.setup({ profile: LoCourse.profiles.en });
  assert.deepEqual(waterPick(), {}, "the default leaves the value as it is");

  /* the course's own rule: the water row has no item, yet its notebook says water */
  LoCourse.setup({ profile: LoCourse.profiles.en, ext: {
    pickValue: (line, opt, value) => (value === "" && String(opt.label).toLowerCase() === "water" ? "water" : value)
  } });
  assert.deepEqual(waterPick(), { drinks: "water" }, "the hook's value is what is stored");

  LoCourse.setup({ profile: LoCourse.profiles.en });
});

/* ---------- the profile's word rule ---------- */

test("profile: wordOk is English's rule, and the drill's word tiles read the current profile", () => {
  const en = LoCourse.profiles.en;
  assert.equal(en.wordOk("a"), false, "one letter is not a tile");
  assert.equal(en.wordOk("42"), false, "a number is not a tile");
  assert.equal(en.wordOk("go"), true);

  const FILL = {
    lines: [{ who: "you", en: "One two three four five six seven", zh: "一", gap: ["four"] }],
    drill: [{ type: "fill", line: 0 }]
  };
  LoCourse.setup({ profile: en });
  assert.equal(plain(LoCourse.drill.build(FILL, 1))[0].tiles.length, 3, "the gap and two words the profile allows");

  /* a profile that allows no word leaves the gap alone: wordOk, not a length rule of the library's */
  const noWords = Object.assign({}, en, { wordOk: () => false });
  LoCourse.setup({ profile: noWords });
  assert.deepEqual(plain(LoCourse.drill.build(FILL, 1))[0].tiles, ["four"]);

  LoCourse.setup({ profile: en });
});

/* ---------- the shared art ---------- */

test("art: the pens are the library's, and serve binds one course's dish table", () => {
  for (const k of ["pen", "person", "restArm", "reach", "steam", "stars", "ellipse"]) {
    assert.equal(typeof LoCourse.art[k], "function", "LoCourse.art." + k);
  }
  const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
  const p = LoCourse.art.pen(g);
  p.digits("8", 0, 0, 3);
  assert.equal(g.buf[0], 3, "the pen's digits write into the buffer");

  const drawn = [];
  const serve = LoCourse.art.serve({ soup: { w: 40, h: 30, hot: true, draw: (pen, cx, base) => drawn.push([cx, base]) } });
  assert.deepEqual(Object.keys(serve).sort(), ["serveBoxes", "serveDraw", "servePlace", "serveSpots"]);
  const boxes = serve.serveBoxes(["soup"]);
  assert.equal(boxes.length, 1);
  assert.deepEqual([boxes[0].x, boxes[0].y, boxes[0].w, boxes[0].h, boxes[0].cx, boxes[0].base], [60, 54, 40, 30, 80, 84]);
  serve.serveDraw(LoCourse.art.pen({ W: 160, H: 96, buf: new Uint8Array(160 * 96) }), ["soup"], 400, {});
  assert.deepEqual(drawn, [[80, 84]], "the dish table's own draw function places it");
});

/* ---------- what stayed in the app ---------- */

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
}

test("lo-course: the New York check (prices, tax, tip, money) is not in the library", () => {
  const code = stripComments(SRC);
  for (const word of ["TAX", "PRICES", "8875", "8.875", "tipPctOf"]) {
    assert.ok(!code.includes(word), "the library has no " + word);
  }
  /* the money sign as text: "$4.50" is built with a quoted dollar. A RegExp's $ anchor is ES5 syntax, not money. */
  assert.ok(!/["']\$/.test(code), "the library has no dollar");
});

test("lo-course: app is a function, and the file is ES5", () => {
  assert.equal(typeof LoCourse.app, "function", "LoCourse.app is the course's flow and screens");
  const code = stripComments(SRC);
  assert.ok(!/\b(?:let|const)\s/.test(code), "no let or const");
  assert.ok(!/=>/.test(code), "no arrow functions");
  assert.ok(!/`/.test(code), "no template literals");
});

/* ---------- 0.2.0: a course in another language ---------- */

/* a two-line lesson of the Chinese course, written by hand: the target is the Han sentence, the gloss its English,
   the reading its pinyin, and each line's `seg` is its words with their readings (what C2's learn-course writes).
   The first line is the clerk's (a plain line, with a reading); the second is the learner's, with one wrong
   sentence, so it is a question; the drill list asks three of the six types and one the course brings itself. */
const ZH_LESSON = {
  id: "z1",
  title: { zh: "奶茶", en: "Milk tea" },
  cast: { clerk: { zh: "店员", en: "Clerk" } },
  lines: [
    { who: "clerk", zh: "你好，要点什么？", py: "Nǐ hǎo, yào diǎn shénme?", en: "Hello, what would you like?",
      seg: [["你", "nǐ"], ["好", "hǎo"], ["要", "yào"], ["点", "diǎn"], ["什么", "shénme"]] },
    { who: "you", zh: "我要一杯奶茶，少糖。", py: "Wǒ yào yì bēi nǎichá, shǎo táng.",
      en: "A milk tea, less sugar, please.",
      seg: [["我", "wǒ"], ["要", "yào"], ["一杯", "yì bēi"], ["奶茶", "nǎichá"], ["少糖", "shǎo táng"]],
      wrong: [{ zh: "我要一杯糖。", py: "Wǒ yào yì bēi táng.", en: "A cup of sugar.",
        oops: { who: "clerk", zh: "一杯……糖？", py: "Yì bēi... táng?", en: "A cup of... sugar?" } }] }
  ],
  teach: [{ zh: "你好", py: "nǐ hǎo", en: "Hello", hook: "knee how" }],
  drill: [
    { type: "meaning", line: 1 }, { type: "english", line: 0 }, { type: "order", line: 1 },
    { type: "tone", word: "妈" }
  ],
  phrases: [{
    id: "z1.1", line: 1, zh: "我要一杯奶茶，少糖。", py: "Wǒ yào yì bēi nǎichá, shǎo táng.",
    en: "A milk tea, less sugar, please.",
    seg: [["我", "wǒ"], ["要", "yào"], ["一杯", "yì bēi"], ["奶茶", "nǎichá"], ["少糖", "shǎo táng"]]
  }]
};

/* every seg word of the lesson and its reading, for checking a tile's line */
const ZH_PY = { 你: "nǐ", 好: "hǎo", 要: "yào", 点: "diǎn", 什么: "shénme", 我: "wǒ", 一杯: "yì bēi", 奶茶: "nǎichá", 少糖: "shǎo táng" };

function zhSetup(ext) {
  LoCourse.setup({ profile: LoCourse.profiles.zh, ext: ext || {} });
  return LoCourse.profiles.zh;
}

test("profiles.zh: a Han course's words, marks, join, fits and limits", () => {
  const p = zhSetup();
  assert.equal(p.target, "zh");
  assert.equal(p.gloss, "en");
  assert.equal(p.reading, "py", "the reading lives in py");
  assert.deepEqual(plain(p.say), { lang: "zh" }, "the phone's Mandarin voice");

  /* the words are the course's own segmentation, with their readings */
  const line = ZH_LESSON.lines[1];
  assert.deepEqual(plain(p.words(line.zh, line)), ["我", "要", "一杯", "奶茶", "少糖"]);
  assert.equal(p.readingOf("一杯", line), "yì bēi");
  assert.equal(p.readingOf("糖", line), "", "a word the line has no pair for");
  assert.equal(p.readingOf("一杯", null), "", "no source, no reading");
  assert.equal(p.first(line.zh, line), "我", "the first word of the segmentation");

  /* with no seg, one character at a time, punctuation dropped */
  assert.deepEqual(plain(p.words("你好。")), ["你", "好"]);
  assert.equal(p.first("你好。"), "你");

  assert.equal(p.join(["我", "要", "一杯"]), "我要一杯", "tiles join with no space");
  assert.equal(p.clean("奶茶，"), "奶茶", "a word without its marks");
  assert.equal(p.norm("Wǒ"), "wǒ", "norm lowercases Latin");
  assert.equal(p.textKey(" 你好， "), "你好", "a text's key is its characters, no marks, no spaces");
  assert.equal(p.isWord("奶茶"), true);
  assert.equal(p.isWord("milk"), false, "not a Han word");
  assert.equal(p.wordOk("奶"), true, "one Han character is a tile");
  assert.equal(p.wordOk("2"), false, "a number is not");

  assert.deepEqual(plain(p.fits), { words: 6, chars: 14, gloss: 40 }, "six tiles, fourteen characters, a 40-character gloss");
  assert.deepEqual(plain(p.limits), { option: 9, optionPy: 24, hook: 16, line: 14 },
    "the C1 mock's key, reading, hook and line limits, for C2's checker");

  /* the English profile gains the two fields a course may have and nothing else */
  assert.equal(LoCourse.profiles.en.reading, "");
  assert.equal(LoCourse.profiles.en.readingOf("一杯", line), "", "English has no reading");
  assert.deepEqual(plain(LoCourse.profiles.en.limits), {});
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("play: a Han line carries its reading, and so does each key", () => {
  zhSetup();
  const state = LoCourse.play.start(ZH_LESSON, {}, 1);
  let cur = plain(LoCourse.play.current(state));
  assert.equal(cur.kind, "line", "the clerk's line first");
  assert.equal(cur.py, "Nǐ hǎo, yào diǎn shénme?");
  assert.equal(cur.line.py, cur.py, "the speech box's own line carries it too");
  assert.equal(cur.line.en, "你好，要点什么？", "en is still the target");
  assert.equal(cur.line.zh, "Hello, what would you like?", "zh is still the gloss");

  LoCourse.play.answer(state, 0);
  cur = plain(LoCourse.play.current(state));
  assert.equal(cur.kind, "choice");
  assert.deepEqual(cur.choices.map((c) => c.py).sort(),
    ["Wǒ yào yì bēi nǎichá, shǎo táng.", "Wǒ yào yì bēi táng."].sort(), "every key has its own reading");
  assert.equal(cur.choices[cur.answer].text, "我要一杯奶茶，少糖。");
  assert.equal(cur.choices[cur.answer].py, "Wǒ yào yì bēi nǎichá, shǎo táng.", "the right key's reading is the line's");

  LoCourse.play.answer(state, cur.answer);
  cur = plain(LoCourse.play.current(state));
  assert.equal(cur.kind, "line", "the learner's own sentence");
  assert.equal(cur.said, true);
  assert.equal(cur.py, "Wǒ yào yì bēi nǎichá, shǎo táng.", "the picked sentence keeps its reading");
  assert.equal(cur.line.py, cur.py);

  /* a wrong key's oops carries the reading the course gave it */
  const other = LoCourse.play.start(ZH_LESSON, {}, 1);
  LoCourse.play.answer(other, 0);
  const at = plain(LoCourse.play.current(other));
  LoCourse.play.answer(other, at.answer === 0 ? 1 : 0);
  const oops = plain(LoCourse.play.current(other));
  assert.equal(oops.kind, "oops");
  assert.equal(oops.py, "Yì bēi... táng?");
  assert.equal(oops.line.py, "Yì bēi... táng?");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("drill: a Han order question builds from seg, with a reading per tile and no space between them", () => {
  zhSetup();
  const order = plain(LoCourse.drill.build(ZH_LESSON, 1).find((ex) => ex.type === "order"));
  assert.deepEqual(plain(order.seq), ["我", "要", "一杯", "奶茶", "少糖"], "the line's own words, in order");
  assert.equal(order.sentence, "我要一杯奶茶少糖", "and they join with no space");
  assert.equal(order.join, "", "so the build screen joins placed tiles with none");
  assert.equal(order.tiles.length, 5);
  assert.equal(order.tilesPy.length, order.tiles.length, "a reading for every tile, in the tiles' own order");
  order.tiles.forEach((w, i) => assert.equal(order.tilesPy[i], ZH_PY[w], "the reading of " + w));
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("drill: a reading goes under a target shown big, never under a gloss, and each target key has its own", () => {
  zhSetup();
  const list = plain(LoCourse.drill.build(ZH_LESSON, 1));
  const meaning = list.find((ex) => ex.type === "meaning");
  assert.equal(meaning.big, "我要一杯奶茶，少糖。", "the target is the card");
  assert.equal(meaning.py, "Wǒ yào yì bēi nǎichá, shǎo táng.");
  assert.ok(meaning.options.every((o) => !("py" in o)), "the meanings are glosses: no reading under them");

  const english = list.find((ex) => ex.type === "english");
  assert.equal(english.big, "Hello, what would you like?", "here the card is the gloss");
  assert.equal(english.py, undefined, "so no reading goes under it");
  const right = english.options[english.answer];
  assert.equal(right.text, "你好，要点什么？");
  assert.equal(right.py, "Nǐ hǎo, yào diǎn shénme?", "but each target key says how it sounds");
  assert.ok(english.options.every((o) => o.py), "and every key is a target sentence of the lesson");

  const text = plain(LoCourse.drill.phraseText(ZH_LESSON, ZH_LESSON.phrases[0]));
  assert.equal(text.py, "Wǒ yào yì bēi nǎichá, shǎo táng.", "a phrase's text carries its reading");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("warm: a Han teaching card carries its reading and its hook", () => {
  zhSetup();
  const w = LoCourse.warm.start(ZH_LESSON, 1, false);
  assert.deepEqual(plain(w.cards), [{ en: "你好", zh: "Hello", py: "nǐ hǎo", hook: "knee how" }],
    "the card has its reading and the course's hook");
  assert.equal(w.phase, "card");
  assert.equal(w.left.length, 1, "the match board is unchanged");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("drill: ext.drills makes a type the course brings, and an unknown type is still skipped", () => {
  const tone = {
    make: (ctx, item) => ({
      type: "tone", view: "pick", ask: "askTone", big: item.word,
      options: [{ text: "1" }, { text: "2" }, { text: "3" }, { text: "4" }], answer: 3
    }),
    check: (ex, i) => ({ ok: i === ex.answer, answer: ex.options[ex.answer].text })
  };
  zhSetup();
  const plainList = plain(LoCourse.drill.build(ZH_LESSON, 1));
  assert.equal(plainList.length, 3, "with no ext.drills the tone item is skipped, as an unknown type always was");
  assert.ok(!plainList.some((ex) => ex.type === "tone"));

  zhSetup({ drills: { tone } });
  const list = LoCourse.drill.build(ZH_LESSON, 1);
  assert.equal(list.length, 4, "the course's own type is asked too");
  const made = list.find((ex) => ex.type === "tone");
  assert.ok(made, "it is in the run");
  assert.equal(made.big, "妈", "made by the course's own make(ctx, item)");
  assert.equal(C.LoLearn.ex.scored(made), true, "registered with the kit as a scored type");
  assert.deepEqual(plain(C.LoLearn.ex.check(made, 3)), { ok: true, answer: "4" }, "and its check answers");
  assert.deepEqual(plain(C.LoLearn.ex.check(made, 0)), { ok: false, answer: "4" });

  /* asking again builds the same list: a type is registered once, and the run is the same */
  assert.deepEqual(plain(LoCourse.drill.build(ZH_LESSON, 1).map((ex) => ex.type)), ["meaning", "english", "order", "tone"]);
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("profiles.en: english-travel's own lessons gain no py, tilesPy, join or hook", () => {
  vm.runInContext(read("registry", "apps", "english-travel", "src", "course-data.js"), C, { filename: "course-data.js" });
  const lessons = C.COURSE.lessons;
  LoCourse.setup({ profile: LoCourse.profiles.en });
  let checked = 0;
  for (const lesson of lessons) {
    for (const ex of plain(LoCourse.drill.build(lesson, 3))) {
      assert.ok(!("py" in ex), lesson.id + " " + ex.type + ": no py");
      assert.ok(!("tilesPy" in ex), lesson.id + " " + ex.type + ": no tilesPy");
      assert.ok(!("join" in ex), lesson.id + " " + ex.type + ": no join marker");
      (ex.options || []).forEach((o) => assert.ok(!("py" in o), lesson.id + " " + ex.type + ": no key has a py"));
      if (ex.line) assert.ok(!("py" in ex.line), lesson.id + ": the reply box has none");
      checked++;
    }
    for (const card of plain(LoCourse.warm.start(lesson, 3, false).cards)) {
      assert.deepEqual(Object.keys(card).sort(), ["en", "zh"], lesson.id + ": a teaching card is still en and zh");
    }
    for (const phrase of lesson.phrases) {
      const text = plain(LoCourse.drill.phraseText(lesson, phrase));
      assert.deepEqual(Object.keys(text).sort(), ["en", "zh"], phrase.id + ": a phrase's text is still en and zh");
    }
  }
  assert.ok(checked > 40, "every lesson's questions were checked: " + checked);

  /* the gate is the profile's reading field, not the data: the same line under profiles.zh does carry one */
  const line = { who: "clerk", en: "Hello.", zh: "你好。", py: "nǐ hǎo", seg: [["Hello.", "nǐ hǎo"]] };
  const state = LoCourse.play.start({ lines: [line] }, {}, 1);
  const cur = plain(LoCourse.play.current(state));
  assert.ok(!("py" in cur) && !("py" in cur.line), "profiles.en reads no py even when the data has one");
  LoCourse.setup({ profile: LoCourse.profiles.zh });
  const zhCur = plain(LoCourse.play.current(LoCourse.play.start({ lines: [line] }, {}, 1)));
  assert.equal(zhCur.py, "nǐ hǎo", "the same line under profiles.zh does");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});
