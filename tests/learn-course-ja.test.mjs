// tools/learn-course.mjs in its Japanese mode: course/course.json {"target": "ja", "gloss": "ui"} makes the
// target `ja`, the reading `ro` (Hepburn) and the words the author's `seg` ([ja, ro] pairs, never generated here).
// The checks: every gloss-bearing object has both `zh` and `en` (checkGlossPair), a teach item's hook through
// checkHook; the seg words join to the ja sentence without its marks; each seg reading is lowercase romaji and the
// ro matches the readings; ro starts with a capital and its glyphs are in lopix12; the ja character limits and an
// order drill's seg tiles come from profiles.ja; a gap is a seg word or a run of seg words; no 5000-word list.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, tempDir, tool } from "./helpers.mjs";

const LIMITS = (() => {
  const ctx = vm.createContext({ console });
  ctx.window = ctx;
  for (const lib of ["lo-learn.js", "lo-course.js"]) {
    vm.runInContext(readFileSync(join(ROOT, "sdk", lib), "utf8"), ctx, { filename: "sdk/" + lib });
  }
  return JSON.parse(vm.runInContext("JSON.stringify(LoCourse.profiles.ja.limits)", ctx));
})();

/* a tiny scenes file in the shape the tool reads: a global Scenes with a draw(g, t, st) into a 160 x 96 buffer */
const SCENES = `var Scenes = (function () {
  function fill(g, c) { for (var i = 0; i < g.buf.length; i++) g.buf[i] = c; }
  return {
    cafe: { acts: ["hand"], draw: function (g) { fill(g, 1); } },
    dishes: {
      tea: { zh: "茶", w: 10, h: 10, draw: function (p, x, y) { p.rect(x - 4, y - 8, 9, 8, 1); } },
      water: { zh: "水", w: 10, h: 10, draw: function (p, x, y) { p.rect(x - 4, y - 8, 9, 8, 2); } }
    }
  };
})();`;

/* the good course: a clerk and the learner, a wrong key with an oops, a courtesy line with no wrong key, a menu
   whose option is said, a phrase, three teaching cards (one with a hook pair) and a drill of five kinds */
function baseLesson() {
  return {
    id: "u4-1",
    unit: 4,
    title: { zh: "便利店", en: "Convenience store" },
    scene: "cafe",
    cast: { clerk: { zh: "店员", en: "Clerk" } },
    lines: [
      {
        who: "clerk", ja: "いらっしゃいませ。", ro: "Irasshaimase.",
        seg: [["いらっしゃいませ", "irasshaimase"]],
        zh: "欢迎光临。", en: "Welcome."
      },
      {
        who: "you", ja: "これをください。", ro: "Kore o kudasai.",
        seg: [["これ", "kore"], ["を", "o"], ["ください", "kudasai"]],
        zh: "请给我这个。", en: "This, please.",
        gap: ["ください"],
        wrong: [{
          ja: "それをください。", ro: "Sore o kudasai.",
          seg: [["それ", "sore"], ["を", "o"], ["ください", "kudasai"]],
          zh: "请给我那个。", en: "That, please.",
          oops: {
            who: "clerk", ja: "それは……", ro: "Sore wa...",
            seg: [["それ", "sore"], ["は", "wa"]],
            zh: "那个……", en: "That one...?"
          }
        }]
      },
      {
        who: "clerk", ja: "お弁当は温めますか？", ro: "Obentō wa atatamemasu ka?",
        seg: [["お弁当", "obentō"], ["は", "wa"], ["温めます", "atatamemasu"], ["か", "ka"]],
        zh: "便当要加热吗？", en: "Shall I heat up the bento?"
      },
      {
        who: "you", ja: "はい、さようなら！", ro: "Hai, sayōnara!",
        seg: [["はい", "hai"], ["さようなら", "sayōnara"]],
        zh: "好，再见！", en: "Okay, goodbye!"
      },
      {
        who: "you", free: "menu", ja: "飲み物", ro: "Nomimono",
        seg: [["飲み物", "nomimono"]],
        zh: "饮料", en: "Drinks",
        say: "{item}をください。", sayRo: "{item} o kudasai.",
        options: [
          {
            label: "お茶", ro: "Ocha", seg: [["お茶", "ocha"]], item: "お茶",
            say: "お茶をください。", sayRo: "Ocha o kudasai."
          },
          {
            label: "水", ro: "Mizu", seg: [["水", "mizu"]], item: "水",
            say: "水をください。", sayRo: "Mizu o kudasai."
          }
        ]
      }
    ],
    phrases: [{
      ja: "これをください。", ro: "Kore o kudasai.",
      seg: [["これ", "kore"], ["を", "o"], ["ください", "kudasai"]],
      zh: "请给我这个。", en: "This, please.", line: 1
    }],
    teach: [
      { ja: "お茶", ro: "Ocha", seg: [["お茶", "ocha"]], zh: "茶", en: "tea", hook: { zh: "哦恰", en: "oh-chah" } },
      { ja: "水", ro: "Mizu", seg: [["水", "mizu"]], zh: "水", en: "water" },
      { ja: "ください", ro: "Kudasai", seg: [["ください", "kudasai"]], zh: "请给我", en: "please", hook: "koo-dah-sigh" }
    ],
    drill: [
      { type: "meaning", line: 0 },
      { type: "english", line: 2 },
      { type: "order", line: 1 },
      { type: "fill", line: 1 },
      { type: "listen", word: "ください" }
    ],
    tip: { zh: "先把便当交给店员，再说要不要加热。", en: "Hand the bento over first, then say whether to heat it.", src: "https://example.com/tip" }
  };
}

function writeApp(t, data, opts = {}) {
  const dir = tempDir(t);
  mkdirSync(join(dir, "course"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "scenes.js"), opts.scenes || SCENES);
  writeFileSync(join(dir, "course", "course.json"), JSON.stringify(opts.meta || { target: "ja", gloss: "ui" }));
  if (data) writeFileSync(join(dir, "course", `${data.id || "u4-1"}.json`), typeof data === "string" ? data : JSON.stringify(data, null, 2));
  return dir;
}

const run = (...args) => tool("learn-course.mjs", ...args);
const readData = (dir) => readFileSync(join(dir, "src", "course-data.js"), "utf8");
const courseOf = (dir) => new Function(readData(dir) + "\nreturn COURSE;")();

test("a ja course passes and writes the authored seg and both glosses", (t) => {
  const dir = writeApp(t, baseLesson());
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^lesson\s+lines\s+words\s+longest\s+hooks/m);

  const data = readData(dir);
  assert.match(data, /^\/\* Japanese travel course data; generated by tools\/learn-course\.mjs -- do not edit\. \*\/\nvar COURSE = /);
  assert.equal(data.trim().split("\n").length, 2, "the header comment and the whole course on one line");

  const lesson = courseOf(dir).lessons[0];
  assert.deepEqual(lesson.lines[1].seg, [["これ", "kore"], ["を", "o"], ["ください", "kudasai"]],
    "the author's seg passes through unchanged");
  assert.deepEqual(lesson.lines[1].wrong[0].oops.seg, [["それ", "sore"], ["は", "wa"]]);
  assert.equal(lesson.lines[1].wrong[0].zh, "请给我那个。", "both glosses stay (the app picks one)");
  assert.equal(lesson.lines[1].wrong[0].en, "That, please.");
  assert.deepEqual(lesson.lines[4].options[0].seg, [["お茶", "ocha"]]);
  assert.equal(lesson.lines[4].options[0].sayRo, "Ocha o kudasai.");
  assert.deepEqual(lesson.phrases[0].seg, lesson.lines[1].seg);
  assert.equal(lesson.teach[0].hook.zh, "哦恰", "a hook pair stays a pair");
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "course", "ids.json"), "utf8")), { "u4-1.1": "これをください。" },
    "the ledger records the phrase's Japanese");

  const before = readData(dir);
  assert.equal(run(dir).code, 0);
  assert.equal(readData(dir), before, "the same input writes the same bytes");
  const c = run(dir, "--check");
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, /is up to date/);
});

test("every gloss-bearing object needs both glosses (a missing en)", (t) => {
  const lesson = baseLesson();
  delete lesson.lines[0].en;
  const dir = writeApp(t, lesson);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/u4-1\.json: u4-1: lines\[0\]\.en: must be a non-empty string/);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false, "a failed run writes nothing");
});

test("the seg words must join to the ja sentence without its marks", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].seg[0][0] = "いらっしゃい";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.seg: the seg words join to "いらっしゃい", not the sentence's "いらっしゃいませ" without marks/);
});

test("the ro must match the seg readings", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].ro = "Irasshaimasen.";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.ro: the ro does not match the seg readings: the seg says "irasshaimase", the ro says "irasshaimasen"/);
});

test("a sentence's ro starts with a capital letter", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].ro = "irasshaimase.";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.ro: a sentence starts with "i" \(a sentence's first letter is a capital\)/);
});

test("a seg reading is lowercase romaji", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].seg[0][1] = "Eki";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.seg\[0\]: the reading must be lowercase romaji/);
});

test("a gap is a seg word or a run of consecutive seg words", (t) => {
  const lesson = baseLesson();
  lesson.lines[1].gap = ["これください"];   /* を is between the two words */
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.gap\[0\]: "これください" is not a seg word or a run of consecutive seg words in the line/);
});

test("a line is at most the profile's line limit, counted without marks", (t) => {
  const n = LIMITS.line;
  const lesson = baseLesson();
  const long = "あ".repeat(n + 1);
  lesson.lines[2].ja = long + "。";
  lesson.lines[2].seg = [[long, "a".repeat(n + 1)]];
  lesson.lines[2].ro = "A".repeat(n + 1) + ".";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`lines\\[2\\]\\.ja: ${n + 1} characters without marks \\(at most ${n}\\)`));
});

test("a hook pair is checked on both sides", (t) => {
  const lesson = baseLesson();
  lesson.teach[0].hook = { zh: "x".repeat(LIMITS.hook + 1), en: "ok" };
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`teach\\[0\\]\\.hook\\.zh: ${LIMITS.hook + 1} characters \\(at most ${LIMITS.hook}\\)`));
});

test("a ja course without gloss ui is refused", (t) => {
  const dir = writeApp(t, baseLesson(), { meta: { target: "ja" } });
  const r = run(dir, "--check");
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /course\/course\.json: -: gloss: the ja course needs "gloss": "ui"/);
});
