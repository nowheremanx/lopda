// lo-course 0.1.0: the seams of sdk/lo-course.js only, not the course's behaviour (tests/english-travel.test.mjs
// asks that, on the real unit 4 course). Here: the file is the ES5 block it claims to be; the language profile
// really is what drill.build reads; play's pick key goes through ext.pickKey and falls back to the first word; and
// this course's check (its prices, tax, tip and money format) stayed in the app's src/trip.js, not in the library.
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
  assert.ok(SRC.startsWith("/* lo-course.js 0.1.0: the scene-course player for Lo-PDA learning apps. MIT License."),
    "the first line names the file and the version");
  assert.ok(SRC.includes('var VERSION = "0.1.0";'), "the version is in the file");
  assert.ok(SRC.includes("var LoCourse = (function () {"), "one IIFE, one global");
  assert.ok(!SRC.includes("</script"), "never the text that would close an app's script block");
  assert.equal(LoCourse.VERSION, "0.1.0");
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

/* ---------- what stayed in the app ---------- */

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
}

test("lo-course: the New York check (prices, tax, tip, money) is not in the library", () => {
  const code = stripComments(SRC);
  for (const word of ["TAX", "PRICES", "8875", "tipPctOf"]) {
    assert.ok(!code.includes(word), "the library has no " + word);
  }
  /* the money sign as text: "$4.50" is built with a quoted dollar. A RegExp's $ anchor is ES5 syntax, not money. */
  assert.ok(!/["']\$/.test(code), "the library has no dollar");
});
