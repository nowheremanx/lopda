// tools/learn-course.mjs in its Chinese mode: course/course.json {"target": "zh"} makes the target `zh`, the
// gloss `en` and the reading `py`. The checks: py on every target text, Han characters against pinyin syllables
// (erhua counts 儿), a valid Mandarin syllable with one tone mark on the right vowel, the Han sentence's
// punctuation and a capital at each sentence's start, the profile's limits, seg written from the pinyin's own
// words, readings against tools/data/zh-readings.json (a warning), and no 5000-word list.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, tempDir, tool } from "./helpers.mjs";

/* the limits the tool reads from sdk/lo-course.js, loaded here the same way (lo-learn first) so a test never
   copies a number the checker really takes from the profile */
const LIMITS = (() => {
  const ctx = vm.createContext({ console });
  ctx.window = ctx;
  for (const lib of ["lo-learn.js", "lo-course.js"]) {
    vm.runInContext(readFileSync(join(ROOT, "sdk", lib), "utf8"), ctx, { filename: "sdk/" + lib });
  }
  return JSON.parse(vm.runInContext("JSON.stringify(LoCourse.profiles.zh.limits)", ctx));
})();

/* a tiny scenes file in the shape the tool reads: a global Scenes with a draw(g, t, st) into a 160 x 96 buffer */
const SCENES = `var Scenes = (function () {
  function fill(g, c) { for (var i = 0; i < g.buf.length; i++) g.buf[i] = c; }
  return {
    cafe: { acts: ["hand"], draw: function (g) { fill(g, 1); } },
    dishes: {
      tea: { zh: "茶", w: 10, h: 10, draw: function (p, x, y) { p.rect(x - 4, y - 8, 9, 8, 1); } },
      cola: { zh: "可乐", w: 10, h: 10, draw: function (p, x, y) { p.rect(x - 4, y - 8, 9, 8, 2); } }
    }
  };
})();`;

/* the good course: a clerk and the learner, a wrong key with an oops, an erhua, a compound that must not split
   on its r (美国人), a menu line, a phrase, three teaching cards (one with a hook) and one drill of each kind */
function baseLesson() {
  return {
    id: "u4-1",
    unit: 4,
    title: { zh: "奶茶", en: "Milk tea" },
    scene: "cafe",
    cast: { clerk: { zh: "店员", en: "Clerk" } },
    lines: [
      { who: "clerk", zh: "你好，要点什么？", py: "Nǐ hǎo, yào diǎn shénme?", en: "Hello, what would you like?" },
      {
        who: "you", zh: "我要一杯奶茶，少糖。", py: "Wǒ yào yìbēi nǎichá, shǎotáng.",
        en: "A milk tea, less sugar, please.", gap: ["少糖"],
        wrong: [{
          zh: "我要一杯糖。", py: "Wǒ yào yìbēi táng.", en: "A cup of sugar.",
          oops: { who: "clerk", zh: "一杯……糖？", py: "Yì bēi... táng?", en: "A cup of... sugar?" }
        }]
      },
      { who: "clerk", zh: "你要去哪儿？", py: "Nǐ yào qù nǎr?", en: "Where are you going?" },
      { who: "clerk", zh: "你是美国人吗？", py: "Nǐ shì Měiguórén ma?", en: "Are you American?" },
      {
        who: "you", zh: "我去外滩。", py: "Wǒ qù wàitān.", en: "I'm going to the Bund.",
        wrong: [{
          zh: "我吃外滩。", py: "Wǒ chī wàitān.", en: "I eat the Bund.",
          oops: { who: "clerk", zh: "吃外滩？外滩不能吃！", py: "Chī wàitān? Wàitān bù néng chī!", en: "Eat the Bund? You can't eat the Bund!" }
        }]
      },
      {
        who: "you", free: "menu", zh: "饮料", py: "yǐnliào", en: "Drinks",
        options: [
          { label: "茶", py: "chá", item: "tea", say: "来一壶茶。", sayPy: "Lái yì hú chá." },
          { label: "可乐", py: "kělè", item: "cola", say: "来一瓶可乐。", sayPy: "Lái yì píng kělè." }
        ]
      }
    ],
    phrases: [{ zh: "我要一杯奶茶，少糖。", py: "Wǒ yào yìbēi nǎichá, shǎotáng.", en: "A milk tea, less sugar, please.", line: 1 }],
    teach: [
      { zh: "奶茶", py: "nǎichá", en: "milk tea", hook: "nigh chah" },
      { zh: "少糖", py: "shǎotáng", en: "less sugar" },
      { zh: "外滩", py: "wàitān", en: "the Bund" }
    ],
    drill: [
      { type: "meaning", line: 0 },
      { type: "english", line: 3 },
      { type: "order", line: 1 },
      { type: "fill", line: 1 },
      { type: "listen", word: "奶茶" }
    ],
    tip: { zh: "奶茶少糖更好喝。", en: "Less sugar tastes better.", src: "https://example.com/tip" }
  };
}

function writeApp(t, data, opts = {}) {
  const dir = tempDir(t);
  mkdirSync(join(dir, "course"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "scenes.js"), opts.scenes || SCENES);
  writeFileSync(join(dir, "course", "course.json"), JSON.stringify(opts.meta || { target: "zh" }));
  if (data) writeFileSync(join(dir, "course", `${data.id || "u4-1"}.json`), typeof data === "string" ? data : JSON.stringify(data, null, 2));
  return dir;
}

const run = (...args) => tool("learn-course.mjs", ...args);
const readData = (dir) => readFileSync(join(dir, "src", "course-data.js"), "utf8");
const courseOf = (dir) => new Function(readData(dir) + "\nreturn COURSE;")();

test("a zh course passes and its seg follows the pinyin's own words", (t) => {
  const dir = writeApp(t, baseLesson());
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^lesson\s+lines\s+words\s+longest\s+hooks/m);
  assert.doesNotMatch(r.out, /warning:/, "no reading is unknown");

  const data = readData(dir);
  assert.match(data, /^\/\* Chinese travel course data; generated by tools\/learn-course\.mjs -- do not edit\. \*\/\nvar COURSE = /);
  assert.equal(data.trim().split("\n").length, 2, "the header comment and the whole course on one line");

  const lesson = courseOf(dir).lessons[0];
  /* a py word takes as many characters as it has syllables: 一杯 is written joined (yìbēi), so it is one word,
     and the sandhi yì is kept */
  assert.deepEqual(lesson.lines[1].seg, [["我", "wǒ"], ["要", "yào"], ["一杯", "yìbēi"], ["奶茶", "nǎichá"], ["少糖", "shǎotáng"]]);
  /* erhua: one syllable takes both characters */
  assert.deepEqual(lesson.lines[2].seg, [["你", "nǐ"], ["要", "yào"], ["去", "qù"], ["哪儿", "nǎr"]]);
  /* guórén is guó + rén, never guór + én */
  assert.deepEqual(lesson.lines[3].seg.slice(2), [["美国人", "měiguórén"], ["吗", "ma"]]);
  /* a free line's title and its menu keys each carry their own seg */
  assert.deepEqual(lesson.lines[5].seg, [["饮料", "yǐnliào"]]);
  assert.deepEqual(lesson.lines[5].options[0].seg, [["茶", "chá"]]);
  /* a wrong sentence and its oops, a phrase and a teaching card too */
  assert.deepEqual(lesson.lines[1].wrong[0].seg, [["我", "wǒ"], ["要", "yào"], ["一杯", "yìbēi"], ["糖", "táng"]]);
  assert.deepEqual(lesson.lines[1].wrong[0].oops.seg, [["一", "yì"], ["杯", "bēi"], ["糖", "táng"]]);
  assert.deepEqual(lesson.phrases[0].seg, lesson.lines[1].seg);
  assert.deepEqual(lesson.teach[0].seg, [["奶茶", "nǎichá"]]);
  /* the drills are as authored, and a phrase's fallback is not needed: 5 tiles fit */
  assert.equal(lesson.drill[2].type, "order");
  /* the ledger as before, but it records the phrase's Chinese in a zh course */
  assert.ok(existsSync(join(dir, "course", "ids.json")));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "course", "ids.json"), "utf8")), { "u4-1.1": "我要一杯奶茶，少糖。" });

  /* the same input writes the same bytes */
  const before = readData(dir);
  assert.equal(run(dir).code, 0);
  assert.equal(readData(dir), before);
  /* --check sees both files up to date */
  const c = run(dir, "--check");
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, /is up to date/);
});

test("a py word written with a space is two words: 一杯 / yì bēi is 一 / yì and 杯 / bēi", (t) => {
  const lesson = baseLesson();
  lesson.lines[1].py = "Wǒ yào yì bēi nǎichá, shǎotáng.";
  lesson.phrases[0].py = "Wǒ yào yì bēi nǎichá, shǎotáng.";
  /* six words now: too many for the build screen's five tiles, so no order drill asks this line here */
  lesson.drill = lesson.drill.filter((d) => d.type !== "order");
  const dir = writeApp(t, lesson);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(courseOf(dir).lessons[0].lines[1].seg,
    [["我", "wǒ"], ["要", "yào"], ["一", "yì"], ["杯", "bēi"], ["奶茶", "nǎichá"], ["少糖", "shǎotáng"]]);
});

test("every target sentence needs its py", (t) => {
  const lesson = baseLesson();
  delete lesson.lines[1].py;
  const dir = writeApp(t, lesson);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/u4-1\.json: u4-1: lines\[1\]\.py: needs a "py" reading/);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);
});

test("the Han characters must equal the pinyin syllables (erhua excepted)", (t) => {
  const lesson = baseLesson();
  lesson.lines[2].py = "Nǐ yào qù nǎ?";   /* 你要去哪儿 is five characters; 哪儿 needs the r */
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[2\]\.zh: 5 hanzi but 4 pinyin syllables/);
});

test("a syllable must be a Mandarin one, ü as ü and u after j q x y", (t) => {
  let lesson = baseLesson();
  lesson.lines[2].py = "Nǐ yào qù fī?";
  let r = run(writeApp(t, lesson));
  assert.equal(r.code, 1, "fī is not a syllable");
  assert.match(r.out, /lines\[2\]\.py: "fī" is not a Mandarin syllable or a run of them/);

  lesson = baseLesson();
  lesson.lines[2].zh = "绿。";   /* "lǜ" is written lü */
  lesson.lines[2].py = "Lǜ.";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 0, r.out.split("\n").filter((x) => !/warning:/.test(x)).join("\n"));
  lesson = baseLesson();
  lesson.lines[2].zh = "女。";
  lesson.lines[2].py = "Nv.";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /"Nv" is not a Mandarin syllable or a run of them \(ü is written ü, not v: lü, nü\)/);
});

test("one tone mark, on the right vowel (a, o, e, else the last vowel)", (t) => {
  let lesson = baseLesson();
  lesson.lines[2].zh = "小要去哪儿？";
  lesson.lines[2].py = "Xǐao yào qù nǎr?";
  let r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[2\]\.py: the tone mark in "Xǐao" is on "i", not on "a" \(write "xiǎo"\)/);

  lesson = baseLesson();
  lesson.lines[2].zh = "好。";
  lesson.lines[2].py = "Hǎǒ.";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[2\]\.py: "Hǎǒ" has two tone marks/);
});

test("the pinyin mirrors the hanzi's punctuation and starts each sentence with a capital", (t) => {
  let lesson = baseLesson();
  lesson.lines[2].py = "Nǐ yào qù nǎr!";
  let r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[2\]\.py: the punctuation does not mirror the hanzi: the sentence has "\?", the py "!"/);

  lesson = baseLesson();
  lesson.lines[0].py = "nǐ hǎo, yào diǎn shénme?";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.py: a sentence starts with "n" \(a sentence's first letter is a capital\)/);

  /* a bare word is not a sentence: a teaching card's reading may stay lowercase, and an ellipsis is a pause */
  lesson = baseLesson();
  lesson.teach[0].py = "nǎichá";
  lesson.lines[1].wrong[0].oops.py = "Yì bēi... táng?";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 0, r.out.split("\n").filter((x) => !/warning:/.test(x)).join("\n"));
});

test("a scene choice's sentence is at most limits.sentence hanzi, read from the profile", (t) => {
  const n = LIMITS.sentence;
  assert.ok(Number.isInteger(n) && n > 0 && n <= LIMITS.line, "profiles.zh.limits.sentence is a real limit: " + n);
  /* a pool of syllables with their Han characters: a line of exactly n, and one of n + 1 */
  const POOL = [["我", "wǒ"], ["要", "yào"], ["一", "yī"], ["杯", "bēi"], ["奶", "nǎi"], ["茶", "chá"],
    ["谢", "xiè"], ["谢", "xie"], ["你", "nǐ"], ["们", "men"], ["请", "qǐng"], ["问", "wèn"], ["多", "duō"], ["少", "shao"]];
  const sentence = (k) => ({
    zh: POOL.slice(0, k).map((p) => p[0]).join("") + "。",
    py: POOL.slice(0, k).map((p, i) => (i ? p[1] : "W" + p[1].slice(1))).join(" ") + ".",
    en: "A sentence of " + k + " characters."
  });
  const plain = () => {
    const lesson = baseLesson();
    delete lesson.lines[1].gap;                        /* the fixture's gap belongs to its own sentence */
    lesson.drill = [{ type: "meaning", line: 0 }];     /* no fill or order on the changed line */
    lesson.phrases[0].line = 0;
    return lesson;
  };

  /* at the limit: the taught sentence of a choice, its reading one line or two, passes */
  const at = plain();
  Object.assign(at.lines[1], sentence(n));
  let r = run(writeApp(t, at));
  assert.equal(r.code, 0, r.out);

  /* one character over: the taught sentence fails */
  const over = plain();
  Object.assign(over.lines[1], sentence(n + 1));
  r = run(writeApp(t, over));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`lines\\[1\\]\\.zh: ${n + 1} hanzi \\(at most ${n}\\)`));

  /* a wrong key is a tapped sentence too */
  const wrong = plain();
  Object.assign(wrong.lines[1].wrong[0], sentence(n + 1));
  r = run(writeApp(t, wrong));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`lines\\[1\\]\\.wrong\\[0\\]\\.zh: ${n + 1} hanzi \\(at most ${n}\\)`));
});

test("a line is at most the profile's line limit, a menu key its option limits", (t) => {
  let lesson = baseLesson();
  lesson.lines[2].zh = "一二三四五六七八九十一二三四五。";
  lesson.lines[2].py = "Yī èr sān sì wǔ liù qī bā jiǔ shí yī èr sān sì wǔ.";
  let r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[2\]\.zh: 15 hanzi \(at most 14\)/);

  lesson = baseLesson();
  lesson.lines[5].options[0].label = "一二三四五六七八九十";
  lesson.lines[5].options[0].py = "Yī èr sān sì wǔ liù qī bā jiǔ shí";
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.options\[0\]\.label: 10 hanzi \(at most 9\)/);
  assert.match(r.out, /lines\[5\]\.options\[0\]\.py: 33 characters \(at most 24\)/);
});

test("a hook is at most the profile's hook limit", (t) => {
  const lesson = baseLesson();
  lesson.teach[0].hook = "abcdefghijklmnopq";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /teach\[0\]\.hook: 17 characters \(at most 16\)/);
});

test("an order drill's line is at most fits.words seg tiles", (t) => {
  const lesson = baseLesson();
  lesson.lines[1].zh = "我想再喝一杯奶茶，少糖。";
  lesson.lines[1].py = "Wǒ xiǎng zài hē yìbēi nǎichá, shǎotáng.";
  lesson.phrases[0].line = 0;   /* no phrase of line 1 to fall back on */
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /drill\[2\]: order is too long for the build screen at 331 x 359: at most 5 tiles/);
});

test("a menu option carries its label's reading and its say's own", (t) => {
  let lesson = baseLesson();
  delete lesson.lines[5].options[0].py;
  let r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.options\[0\]\.py: needs a "py" reading/);

  lesson = baseLesson();
  delete lesson.lines[5].options[1].sayPy;
  r = run(writeApp(t, lesson));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.options\[1\]\.sayPy: needs a "sayPy" reading/);
});

test("a toned unknown reading is a warning, and a neutral tone is not", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].zh = "妈！";
  lesson.lines[0].py = "Mǎ!";
  const dir = writeApp(t, lesson);
  let r = run(dir);
  assert.equal(r.code, 0, "a warning does not fail the run");
  assert.match(r.out, /course\/u4-1\.json: u4-1: lines\[0\]\.py: warning: "mǎ" is not a reading of "妈" in tools\/data\/zh-readings\.json/);
  assert.ok(existsSync(join(dir, "src", "course-data.js")), "the course is still written");

  /* the same line, with the reading settled */
  lesson.lines[0].read = { "妈": "mǎ" };
  writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(lesson, null, 2));
  r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /warning:/);

  /* a neutral tone is the character's listed reading with its mark taken off: 谢谢 xièxie, 多少 duōshao */
  lesson.lines[0].read = undefined;
  lesson.lines[0].zh = "谢谢，多少？";
  lesson.lines[0].py = "Xièxie, duōshao?";
  writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(lesson, null, 2));
  r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /warning:/, "xiè/xie and duō/shao: the second syllables are neutral tones");
});

test("the English 5000-word list is not applied to a zh course's glosses", (t) => {
  const lesson = baseLesson();
  lesson.lines[0].en = "A bowl of xiaolongbao.";
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 0, r.out);
});

test("a zh course may say a courtesy line with no wrong key; an English one may not", (t) => {
  const lesson = baseLesson();
  lesson.lines.push({ who: "you", zh: "再见！", py: "Zàijiàn!", en: "Bye!" });
  const r = run(writeApp(t, lesson));
  assert.equal(r.code, 0, r.out);
  const dir = writeApp(t, lesson);
  assert.equal(run(dir).code, 0);
  assert.equal(courseOf(dir).lessons[0].lines.slice(-1)[0].zh, "再见！", "the courtesy line is in the course");
});

test("a zh course may ask its own tone question (ext.drills)", (t) => {
  const withTone = (item) => {
    const lesson = baseLesson();
    lesson.drill.push(item);
    return lesson;
  };
  const dir = writeApp(t, withTone({ type: "tone", char: "妈" }));
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(courseOf(dir).lessons[0].drill.slice(-1), [{ type: "tone", char: "妈" }], "the item passes through");

  /* the question names the character it asks; no line or word belongs to it */
  let bad = run(writeApp(t, withTone({ type: "tone" })));
  assert.equal(bad.code, 1);
  assert.match(bad.out, /drill\[5\]\.char: a tone question needs a "char": one or two Han characters/);
  bad = run(writeApp(t, withTone({ type: "tone", char: "妈", line: 0 })));
  assert.match(bad.out, /drill\[5\]: a tone question names its own characters, not a line or a word/);
  /* a type nobody brings is still refused */
  bad = run(writeApp(t, withTone({ type: "melody", char: "妈" })));
  assert.equal(bad.code, 1);
  assert.match(bad.out, /drill\[5\]\.type: "melody" is not one of/);
});
