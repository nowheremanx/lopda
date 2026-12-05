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
  assert.ok(SRC.startsWith("/* lo-course.js 0.5.0: the scene-course player for Lo-PDA learning apps. MIT License."),
    "the first line names the file and the version");
  assert.ok(SRC.includes('var VERSION = "0.5.0";'), "the version is in the file");
  assert.ok(SRC.includes("var LoCourse = (function () {"), "one IIFE, one global");
  assert.ok(!SRC.includes("</script"), "never the text that would close an app's script block");
  assert.equal(LoCourse.VERSION, "0.5.0");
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

  assert.deepEqual(plain(p.fits), { words: 5, chars: 14, gloss: 40 }, "five two-line tiles (six ran into the Check key at 331 x 359), fourteen characters, a 40-character gloss");
  assert.deepEqual(plain(p.limits), { option: 9, optionPy: 24, sentence: 9, hook: 16, line: 14 },
    "the menu key and reading limits, the scene choice's sentence, the hook and the line limits, for learn-course");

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

/* ---------- 0.2.0 follow-up: the "you say" hint, a heard word's keys, and the course's own types again ---------- */

test("play: a question's hint keeps its reading once a mistake shows it", () => {
  zhSetup();
  const state = LoCourse.play.start(ZH_LESSON, {}, 1);
  LoCourse.play.answer(state, 0);
  let cur = plain(LoCourse.play.current(state));
  assert.equal(cur.kind, "choice");
  assert.equal("hintPy" in cur, false, "no hint yet: the box is the name strip alone");

  LoCourse.play.answer(state, cur.answer === 0 ? 1 : 0);
  assert.equal(plain(LoCourse.play.current(state)).kind, "oops", "a wrong key shows its oops first");
  LoCourse.play.answer(state, 0);
  cur = plain(LoCourse.play.current(state));
  assert.equal(cur.kind, "choice");
  assert.equal(cur.hint, "我要一杯奶茶，少糖。", "the right sentence the box shows after a mistake");
  assert.equal(cur.hintPy, "Wǒ yào yì bēi nǎichá, shǎo táng.", "and its reading travels with it");
  assert.equal(cur.line.py, undefined, "the box itself is still empty: the app puts the hint in it");

  /* the English course's choice carries no such key */
  LoCourse.setup({ profile: LoCourse.profiles.en });
  const en = LoCourse.play.start({
    lines: [
      { who: "a", en: "Hello.", zh: "你好。" },
      { who: "you", en: "One tea.", zh: "一杯茶。", wrong: [{ en: "Two teas.", zh: "两杯茶。" }] }
    ]
  }, {}, 1);
  LoCourse.play.answer(en, 0);
  let ec = plain(LoCourse.play.current(en));
  LoCourse.play.answer(en, ec.answer === 0 ? 1 : 0);
  LoCourse.play.answer(en, 0);
  ec = plain(LoCourse.play.current(en));
  assert.equal(ec.hint, "One tea.");
  assert.equal("hintPy" in ec, false, "profiles.en adds nothing");
});

/* one lesson whose only question is a heard word, with its reading in the line's own segmentation */
const LISTEN_ZH = {
  id: "zl",
  lines: [
    { who: "clerk", zh: "请喝奶茶。", py: "Qǐng hē nǎichá.", en: "Please have a milk tea.",
      seg: [["请", "qǐng"], ["喝", "hē"], ["奶茶", "nǎichá"]] },
    { who: "you", zh: "我要一杯。", py: "Wǒ yào yì bēi.", en: "I would like one cup.",
      seg: [["我", "wǒ"], ["要", "yào"], ["一杯", "yì bēi"]] }
  ],
  drill: [{ type: "listen", word: "奶茶" }]
};

test("drill: a heard word's keys say how they sound when the lesson's seg knows them", () => {
  zhSetup();
  const ex = plain(LoCourse.drill.build(LISTEN_ZH, 1)[0]);
  assert.equal(ex.type, "listen");
  const right = ex.options[ex.answer];
  assert.equal(right.text, "奶茶", "the word heard is the right key");
  assert.equal(right.py, "nǎichá", "and its reading is under it");
  assert.ok(ex.options.every((o) => o.py), "every wrong key here is a word with a reading in the lesson");
  ex.options.forEach((o) => assert.equal(o.py, { 奶茶: "nǎichá", 请: "qǐng", 喝: "hē", 我: "wǒ", 要: "yào", 一杯: "yì bēi" }[o.text], o.text));

  /* a word the seg never carries keeps no py key: the same lesson, heard by a word from no segmentation */
  const bare = {
    id: "zl2",
    lines: [
      { who: "clerk", zh: "糖。", en: "Sugar.", py: "táng." },
      { who: "you", zh: "请喝奶茶。", py: "Qǐng hē nǎichá.", en: "A milk tea.",
        seg: [["请", "qǐng"], ["喝", "hē"], ["奶茶", "nǎichá"]] }
    ],
    drill: [{ type: "listen", word: "糖" }]
  };
  const bareEx = plain(LoCourse.drill.build(bare, 1)[0]);
  const bareRight = bareEx.options[bareEx.answer];
  assert.equal(bareRight.text, "糖");
  assert.equal("py" in bareRight, false, "no seg knows 糖, so its key has no reading");
  assert.ok(bareEx.options.filter((o) => o.text !== "糖").every((o) => o.py), "the words the seg knows still do");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

/* one lesson for the course's own type: two tone questions, no built-in drill at all */
const TONE_LESSON = {
  id: "zt",
  lines: [{ who: "clerk", zh: "妈。", py: "mā.", en: "Mum.", seg: [["妈", "mā"]] }],
  drill: [{ type: "tone", word: "妈" }, { type: "tone", word: "马" }]
};

function toneDrill() {
  return {
    make: (ctx, item) => ({
      type: "tone", view: "pick", ask: "askTone", big: item.word,
      options: [{ text: "1" }, { text: "2" }], answer: 1
    }),
    check: (ex, i) => ({ ok: i === ex.answer, answer: ex.options[ex.answer].text })
  };
}

test("drill: a course's own type is asked again and retried, rebuilt from its own drill item", () => {
  zhSetup({ drills: { tone: toneDrill() } });
  const list = LoCourse.drill.build(TONE_LESSON, 1);
  assert.equal(list.length, 2);
  const first = list[0];
  assert.equal(first.big, "妈");
  assert.deepEqual(plain(first.item), { type: "tone", word: "妈" }, "the exercise keeps the drill list's item");

  const fresh = plain(LoCourse.drill.again(first, TONE_LESSON, 9, "zh"));
  assert.ok(fresh, "a missed course question is asked again");
  assert.equal(fresh.type, "tone");
  assert.equal(fresh.big, "妈", "the same item, through the course's own make");
  assert.deepEqual(plain(fresh.item), { type: "tone", word: "妈" });
  assert.deepEqual(plain(C.LoLearn.ex.check(fresh, 1)), { ok: true, answer: "2" }, "the retry still answers");

  assert.deepEqual(plain(LoCourse.drill.retry(list, TONE_LESSON, 9, "zh")).map((ex) => ex.big), ["妈", "马"],
    "retry() asks each one afresh");

  /* a run: the second question is missed, and the run grows by one, asking it again at the end */
  const s = LoCourse.drill.session(TONE_LESSON, 1, "zh");
  assert.equal(s.count(), 2);
  s.answer(true);
  s.answer(false);
  assert.equal(s.count(), 3, "the miss is asked once more at the end");
  const again = s.current();
  assert.equal(again.type, "tone");
  assert.equal(again.big, "马", "the question that was missed");
  s.answer(true);
  assert.equal(s.done(), true);
  assert.equal(s.misses().length, 1);

  /* a skip (no audio) moves on without a miss, and asks nothing again at the end */
  const sk = LoCourse.drill.session(TONE_LESSON, 1, "zh");
  sk.skip();
  assert.equal(sk.index(), 1, "the skipped question is behind us");
  assert.equal(sk.misses().length, 0, "a skip is not a miss");
  sk.skip();
  assert.equal(sk.done(), true);
  assert.equal(sk.count(), 2, "no retry round for a skip");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("drill: a course type no ext.drills carries is still skipped, and again() does not invent one", () => {
  zhSetup();
  assert.deepEqual(plain(LoCourse.drill.build(TONE_LESSON, 1)), [], "nobody knows 'tone'");
  zhSetup({ drills: { tone: toneDrill() } });
  const first = LoCourse.drill.build(TONE_LESSON, 1)[0];
  zhSetup();
  assert.equal(LoCourse.drill.again(first, TONE_LESSON, 9, "zh"), null, "the course no longer brings it");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

/* the no-audio behavior lives inside app() (no vm seam): a question by ear is skipped, not turned into a fill or
   a reading question (owner, 2026-12-02: "不方便听就直接跳过"). This source guard keeps the skip in place. */
test("app: with no audio a question by ear is skipped, not turned into another (source guard)", () => {
  const code = stripComments(SRC);
  assert.match(code, /function asksByEar\(ex\) \{[\s\S]*?ex\.type === "listen"/,
    "a question by ear is the listen type, a course's quietBig type, or one with no text to read");
  assert.match(code, /while \(pair && run\.noAudio && asksByEar\(pair\.ex\)\) \{ run\.drill\.skip\(\); pair = run\.drill\.pair\(\); \}/,
    "the session skips every question by ear while there is no audio");
  assert.match(code, /run\.drill\.skip\(\);\s*nextExercise\(\);/,
    "the key skips the question in front of the learner");
  assert.doesNotMatch(code, /function quiet\(|lessonWordPy/, "the old reading/fill fallback is gone");
});

/* ---------- a cutscene: a scene line with an act and no show ---------- */

const BEAT = {
  id: "beat",
  title: { zh: "切幕", en: "Beat" },
  lines: [
    { who: "attendant", zh: "我们快到了。", en: "We're almost there." },
    { who: "scene", act: "flight" },
    { who: "attendant", zh: "到了。", en: "Here we are." }
  ]
};

test("play: a scene line with an act and no show is a beat the picture plays, then the scene goes on", () => {
  LoCourse.setup({ profile: LoCourse.profiles.en });
  assert.equal(LoCourse.CUT_MS, 2000, "a beat is about two seconds of picture");
  const state = LoCourse.play.start(BEAT, {}, 3);
  assert.equal(LoCourse.play.current(state).kind, "line", "the first line is spoken");
  LoCourse.play.answer(state, 0);
  const cut = LoCourse.play.current(state);
  assert.equal(cut.kind, "cut", "the beat, not the meal arriving");
  assert.equal(cut.act, "flight", "the act the course's scene draws");
  assert.equal(cut.show.length, 0, "a beat has nothing to tap");
  assert.equal(cut.en, undefined, "a beat has no words");
  assert.equal(cut.talk, false, "and says nothing");
  LoCourse.play.answer(state, 0);          /* the app's clock, or the learner's tap */
  const after = LoCourse.play.current(state);
  assert.equal(after.kind, "line", "the scene goes on by itself");
  assert.equal(after.en, "Here we are.", "with the next line");
});

/* ---------- 0.3.0: a course for two audiences (gloss "ui") ---------- */

/* a French-shaped profile with gloss "ui": English's words and joins, its own target field, both glosses */
const UI = Object.assign({}, LoCourse.profiles.en, {
  target: "fr", gloss: "ui", say: { lang: "fr" },
  fits: { words: 7, chars: 36, glossBy: { zh: 12, en: 40 } }
});
const UI_LESSON = {
  id: "u3-1",
  title: { zh: "点咖啡", en: "A coffee" },
  lines: [{ who: "you", fr: "Un café, s'il vous plaît.", zh: "一杯咖啡，谢谢。", en: "A coffee, please." }],
  teach: [
    { fr: "Bonjour", zh: "你好", en: "Hello", hook: { zh: "蹦猪", en: "bohn-ZHOOR" } },
    { fr: "Merci", zh: "谢谢", en: "Thank you", hook: { en: "mair-SEE" } },
    { fr: "Un café", zh: "一杯咖啡", en: "A coffee", hook: "uhn ka-FAY" }
  ],
  drill: [{ type: "meaning", line: 0 }],
  phrases: [{ id: "u3-1.1", line: 0, fr: "Un café, s'il vous plaît.", zh: "一杯咖啡，谢谢。", en: "A coffee, please." }]
};

test("gloss ui: setup resolves the gloss and its fit to the UI language, on a copy", () => {
  LoCourse.setup({ profile: UI, lang: "zh" });
  const zh = LoCourse.profile();
  assert.notEqual(zh, UI, "a resolved copy, not the course's object");
  assert.equal(zh.gloss, "zh");
  assert.equal(zh.fits.gloss, 12, "the zh gloss line's fit");
  assert.equal(zh.fits.words, 7, "the other fits are kept");
  assert.equal(UI.gloss, "ui", "the course's profile is unchanged");
  assert.equal(UI.fits.gloss, undefined, "and so are its fits");
  assert.equal(plain(LoCourse.drill.build(UI_LESSON, 1))[0].options[0].text, "一杯咖啡，谢谢。", "a zh reader's meaning");

  LoCourse.setup({ profile: UI, lang: "en" });
  assert.equal(LoCourse.profile().gloss, "en");
  assert.equal(LoCourse.profile().fits.gloss, 40, "the en gloss line's fit");
  const ex = plain(LoCourse.drill.build(UI_LESSON, 1))[0];
  assert.equal(ex.big, "Un café, s'il vous plaît.", "the target is the profile's own field");
  assert.equal(ex.options[0].text, "A coffee, please.", "an en reader's meaning");

  LoCourse.setup({ profile: UI });
  assert.equal(LoCourse.profile().gloss, "zh", "no lang: the app's own default, zh");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("gloss ui: a profile without it is used as given", () => {
  LoCourse.setup({ profile: LoCourse.profiles.zh, lang: "zh" });
  assert.equal(LoCourse.profile(), LoCourse.profiles.zh, "the same object, its gloss still en");
  LoCourse.setup({ profile: LoCourse.profiles.en, lang: "en" });
  assert.equal(LoCourse.profile(), LoCourse.profiles.en, "lang does not touch a course with one gloss");
  assert.equal(LoCourse.profile().gloss, "zh");
});

test("warm: a hook pair shows the gloss language's side; a missing side shows none; a string as before", () => {
  LoCourse.setup({ profile: UI, lang: "zh" });
  let cards = plain(LoCourse.warm.start(UI_LESSON, 1, false).cards);
  assert.deepEqual(cards[0], { en: "Bonjour", zh: "你好", hook: "蹦猪" });
  assert.deepEqual(cards[1], { en: "Merci", zh: "谢谢" }, "no zh hook: no hook line");
  assert.equal(cards[2].hook, "uhn ka-FAY", "a string hook is the same for both");

  LoCourse.setup({ profile: UI, lang: "en" });
  cards = plain(LoCourse.warm.start(UI_LESSON, 1, false).cards);
  assert.deepEqual(cards[0], { en: "Bonjour", zh: "Hello", hook: "bohn-ZHOOR" });
  assert.equal(cards[1].hook, "mair-SEE");
  LoCourse.setup({ profile: LoCourse.profiles.en });
});

/* ---------- 0.4.0: profiles.fr, a French course for two audiences ---------- */

/* a small French lesson: a greeting, the learner's order with a gap and a wrong key, and the two drills the
   French app needs first (a fill and an order) */
const FR_LESSON = {
  id: "f1",
  title: { zh: "咖啡", en: "Coffee" },
  lines: [
    { who: "serveur", fr: "Bonjour ! Vous désirez ?", zh: "您好！您要点什么？", en: "Hello! What would you like?" },
    {
      who: "you", fr: "Un café, s'il vous plaît.", zh: "一杯咖啡，谢谢。", en: "A coffee, please.", gap: ["café"],
      wrong: [{
        fr: "Un cadeau, s'il vous plaît.", zh: "一个礼物，谢谢。", en: "A gift, please.",
        oops: { who: "serveur", fr: "Un cadeau ? Ici, c'est un café !", zh: "礼物？这儿是咖啡馆！", en: "A gift? This is a café!" }
      }]
    }
  ],
  drill: [{ type: "fill", line: 1 }, { type: "order", line: 1 }],
  phrases: [{ id: "f1.1", line: 1, fr: "Un café, s'il vous plaît.", zh: "一杯咖啡，谢谢。", en: "A coffee, please." }],
  teach: [{ fr: "un café", zh: "一杯咖啡", en: "a coffee" }]
};

test("profiles.fr: French words keep an apostrophe and a hyphen, and a mark stays with its word", () => {
  const fr = LoCourse.profiles.fr;
  assert.equal(fr.target, "fr");
  assert.equal(fr.gloss, "ui", "both glosses, the reader's own one shown");
  assert.equal(fr.reading, "", "no third line");
  assert.deepEqual(plain(fr.say), { lang: "fr" }, "the phone's French voice");

  assert.deepEqual(plain(fr.words("C'est loin ?")), ["C'est", "loin ?"]);
  assert.deepEqual(plain(fr.words("« Bonne fête ! »")), ["« Bonne", "fête ! »"], "a mark first sticks to the next word");
  assert.deepEqual(plain(fr.words("Où sont les toilettes ?")), ["Où", "sont", "les", "toilettes ?"]);
  assert.deepEqual(plain(fr.words("C'était délicieux, merci !")), ["C'était", "délicieux,", "merci !"]);
  assert.deepEqual(plain(fr.words("s'il l'addition Excusez-moi steak-frites")),
    ["s'il", "l'addition", "Excusez-moi", "steak-frites"], "an apostrophe and a hyphen stay inside the word");
  assert.deepEqual(plain(fr.words("Un\u00A0café,\u202Fmerci")), ["Un", "café,", "merci"],
    "a no-break space splits too, though a course must not use one");

  assert.equal(fr.clean("« Bonne"), "Bonne");
  assert.equal(fr.clean("loin ?"), "loin");
  assert.equal(fr.clean("fête ! »"), "fête");
  assert.equal(fr.clean("s'il"), "s'il", "an inner apostrophe stays");
  assert.equal(fr.norm("Où"), "où");
  assert.equal(fr.norm("OÙ"), "où");
  assert.equal(fr.norm("C’est"), "c'est", "a curly apostrophe is read as a straight one");
  assert.equal(fr.norm("loin ?"), "loin");
  assert.equal(fr.textKey("  Un\u00A0café,\u202F s'il  vous plaît. "), "un café, s'il vous plaît.");
  assert.equal(fr.textKey("C’EST"), "c'est");
  assert.equal(fr.first("C'est loin ?"), "c'est");
  assert.equal(fr.first("Un café, s'il vous plaît."), "un");
  assert.equal(fr.first("« Bonne fête ! »"), "bonne");

  assert.equal(fr.wordChar, "A-Za-z0-9'\u2019\\-\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153");
  assert.equal(fr.isWord("loin"), true);
  assert.equal(fr.isWord("s'il"), true);
  assert.equal(fr.isWord("a"), false, "one letter is not a gap");
  assert.equal(fr.isWord("?"), false);
  assert.equal(fr.isWord("42"), false);
  assert.equal(fr.wordOk("a"), false, "one character is not a tile");
  assert.equal(fr.wordOk("42"), false, "a number is not a tile");
  assert.equal(fr.wordOk("de"), true);

  assert.deepEqual(plain(fr.fits), { words: 7, chars: 36, glossBy: { zh: 12, en: 40 } });
  assert.deepEqual(plain(fr.limits), { hook: 22 }, "a hook pair's side is at most 22 characters");
});

test("profiles.fr: gloss ui resolves to the reader's gloss and fit, and a fill and an order build in both", () => {
  LoCourse.setup({ profile: LoCourse.profiles.fr, lang: "en" });
  const en = LoCourse.profile();
  assert.notEqual(en, LoCourse.profiles.fr, "a resolved copy, not the course's object");
  assert.equal(en.gloss, "en");
  assert.equal(en.fits.gloss, 40, "the en gloss line's fit");
  assert.equal(LoCourse.profiles.fr.gloss, "ui", "the course's profile is unchanged");
  assert.equal(LoCourse.profiles.fr.fits.gloss, undefined, "and so are its fits");

  let fill = plain(LoCourse.drill.build(FR_LESSON, 1).find((ex) => ex.type === "fill"));
  assert.deepEqual(fill.gapWords, ["café"]);
  assert.equal(fill.parts.filter((p) => p === null).length, 1, "the gap is cut out of the French sentence");
  assert.ok(fill.tiles.includes("café"));
  assert.equal(fill.hint, "A coffee, please.", "an en reader's hint");
  let order = plain(LoCourse.drill.build(FR_LESSON, 1).find((ex) => ex.type === "order"));
  assert.equal(order.en, "Un café, s'il vous plaît.", "the target is the profile's own field");
  assert.deepEqual(order.seq, ["Un", "café,", "s'il", "vous", "plaît."]);
  assert.equal(order.sentence, "Un café, s'il vous plaît.", "French tiles join with a space");
  assert.equal(order.join, undefined, "so the build view needs no no-space marker");
  assert.equal(order.zh, "A coffee, please.", "an en reader's gloss");

  LoCourse.setup({ profile: LoCourse.profiles.fr, lang: "zh" });
  assert.equal(LoCourse.profile().gloss, "zh");
  assert.equal(LoCourse.profile().fits.gloss, 12, "the zh gloss line's fit");
  fill = plain(LoCourse.drill.build(FR_LESSON, 1).find((ex) => ex.type === "fill"));
  assert.equal(fill.hint, "一杯咖啡，谢谢。", "a zh reader's hint");
  order = plain(LoCourse.drill.build(FR_LESSON, 1).find((ex) => ex.type === "order"));
  assert.equal(order.zh, "一杯咖啡，谢谢。", "a zh reader's gloss");
  assert.equal(order.en, "Un café, s'il vous plaît.", "the target is still French");

  LoCourse.setup({ profile: LoCourse.profiles.en });
});

test("app: the UI language goes into setup, read once from PAD.lang (source guard)", () => {
  assert.match(SRC, /var LANG = \(typeof PAD !== "undefined" && PAD\.lang === "en"\) \? "en" : "zh";\n\s+setup\(\{ profile: O\.profile, ext: O\.ext, lang: LANG \}\);/);
  assert.equal(SRC.split('var LANG = ').length, 2, "one LANG in the app");
});

/* ---------- 0.5.0: segProfile, and the Japanese profile ---------- */

const ZH_MARKS = /[\s，。！？、；：,.!?;:'"“”‘’「」『』（）()［］\[\]{}《》〈〉【】…—–\-~～·]+/g;
function zhLikeProfile() {
  return LoCourse.segProfile({
    target: "zh", gloss: "en", reading: "py",
    isWord: (w) => /^[\u4e00-\u9fff]+$/.test(String(w)),
    say: { lang: "zh" },
    fits: { words: 5, chars: 14, gloss: 40 },
    limits: { option: 9, optionPy: 24, sentence: 9, hook: 16, line: 14 },
    marks: ZH_MARKS
  });
}

test("segProfile: the zh options reproduce profiles.zh function for function", () => {
  const mine = zhLikeProfile(), zh = LoCourse.profiles.zh;
  const line = ZH_LESSON.lines[1];
  const gap = { seg: [["多少", "duōshao"], ["钱", "qián"]] };
  const texts = [line.zh, "你好。", "多少钱", "Wǒ", " 你好， ", ""];
  for (const t of texts) {
    assert.deepEqual(plain(mine.words(t, line)), plain(zh.words(t, line)), "words: " + t);
    assert.equal(mine.textKey(t), zh.textKey(t), "textKey: " + t);
  }
  assert.deepEqual(plain(mine.words("你好。")), plain(zh.words("你好。")), "no seg: one character at a time");
  assert.deepEqual(plain(mine.words(line.zh, line)), plain(zh.words(line.zh, line)), "with seg");
  for (const w of ["一杯", "糖", "多少钱", "奶茶，", "我"]) {
    assert.equal(mine.readingOf(w, line), zh.readingOf(w, line), "readingOf in the line: " + w);
    assert.equal(mine.readingOf(w, gap), zh.readingOf(w, gap), "readingOf as a seg run: " + w);
  }
  assert.equal(mine.readingOf("一杯", null), zh.readingOf("一杯", null), "no source, no reading");
  for (const w of ["奶茶，", "Wǒ", " 你好， ", "42", ""]) {
    assert.equal(mine.clean(w), zh.clean(w), "clean: " + w);
    assert.equal(mine.norm(w), zh.norm(w), "norm: " + w);
  }
  assert.equal(mine.join(["我", "要", "一杯"]), zh.join(["我", "要", "一杯"]));
  assert.equal(mine.wordChar, zh.wordChar);
  for (const w of ["奶茶", "milk", "妈", "2", "42", "a"]) {
    assert.equal(mine.isWord(w), zh.isWord(w), "isWord: " + w);
    assert.equal(mine.wordOk(w), zh.wordOk(w), "wordOk: " + w);
  }
  assert.equal(mine.first(line.zh, line), zh.first(line.zh, line), "first with seg");
  assert.equal(mine.first("你好。"), zh.first("你好。"), "first without seg");
  assert.deepEqual(plain(mine.fits), plain(zh.fits));
  assert.deepEqual(plain(mine.limits), plain(zh.limits));
  assert.deepEqual(plain(mine.say), plain(zh.say));
  assert.equal(mine.target, zh.target);
  assert.equal(mine.gloss, zh.gloss);
  assert.equal(mine.reading, zh.reading);
});

test("profiles.ja: a Japanese course's words, readings and marks; its gloss follows the UI", () => {
  const p = LoCourse.profiles.ja;
  const src = {
    ja: "駅はどこですか？", ro: "Eki wa doko desu ka?",
    seg: [["駅", "eki"], ["は", "wa"], ["どこ", "doko"], ["です", "desu"], ["か", "ka"]]
  };
  assert.equal(p.target, "ja");
  assert.equal(p.gloss, "ui");
  assert.equal(p.reading, "ro");
  assert.deepEqual(plain(p.say), { lang: "ja" });

  assert.deepEqual(plain(p.words(src.ja, src)), ["駅", "は", "どこ", "です", "か"]);
  assert.equal(p.readingOf("どこ", src), "doko");
  assert.equal(p.readingOf("ですか", src), "desu ka", "a gap of two seg words joins their readings with a space");
  assert.equal(p.readingOf("どこ", null), "", "no source, no reading");

  assert.equal(p.isWord("ラーメン"), true, "katakana, the long vowel ー included");
  assert.equal(p.isWord("A"), false, "Latin is not a word");
  assert.equal(p.isWord("ー"), true, "ー is a word character");
  assert.equal(p.isWord("々"), true, "々 is a word character");
  assert.equal(p.clean("ラーメン！"), "ラーメン", "the mark ！ goes, ー stays");
  assert.equal(p.clean("サーモン・ロール"), "サーモン・ロール", "・ is inside a katakana word");
  assert.equal(p.join(["駅", "は", "どこ"]), "駅はどこ", "tiles join with no space");

  LoCourse.setup({ profile: p, lang: "en" });
  assert.equal(LoCourse.profile().gloss, "en", "an en reader's gloss");
  assert.equal(LoCourse.profile().fits.gloss, 40, "the en gloss line's fit");
  assert.equal(LoCourse.profiles.ja.gloss, "ui", "the profile itself is unchanged");

  LoCourse.setup({ profile: p, lang: "zh" });
  assert.equal(LoCourse.profile().gloss, "zh");
  assert.equal(LoCourse.profile().fits.gloss, 12, "a zh reader's gloss line");

  LoCourse.setup({ profile: LoCourse.profiles.en });
});
