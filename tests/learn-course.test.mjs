// tools/learn-course.mjs: the course compiler -- authored lesson JSON + code-drawn scenes + the four-tone cover
// in, a checked and stable src/course-data.js out, and the phrase-id ledger that must never reuse an id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { tempDir, tool, ROOT } from "./helpers.mjs";

/* a tiny scenes file in the shape of a real one: a global Scenes, acts and draw(g, t, st) into a 160 x 96 buffer */
const SCENES = `var Scenes = (function () {
  function fill(g, c) { for (var i = 0; i < g.buf.length; i++) g.buf[i] = c; }
  function spots(show, t) {
    return (show || []).map(function (item, i) { return { i: i, item: item, x: 4 + i * 30, y: 40, w: 20, h: 20 }; });
  }
  return {
    cafe: { acts: ["machine", "hand", "serve"], spots: spots, draw: function (g, t, st) {
      fill(g, 3);
      g.buf[0] = st.act === "hand" ? 1 : 0;
      g.buf[1] = st.talk ? 2 : 0;
      g.buf[2] = t === 1000 ? 3 : 2;
    } },
    late: { acts: ["door"], draw: function (g, t, st) { if (t === 1000) throw new Error("t 1000"); fill(g, 0); } },
    actonly: { acts: ["door", "chair"], draw: function (g, t, st) { if (st.act === "chair") throw new Error("act chair"); fill(g, 1); } },
    talkonly: { acts: ["door"], draw: function (g, t, st) { fill(g, st.talk ? 4 : 2); } },
    stray: { acts: ["door"], draw: function (g, t, st) { fill(g, 2); g.buf[10] = 9; } },
    noacts: { draw: function (g) { fill(g, 1); } },
    nodraw: { acts: ["door"] },
    dishes: {
      latte: { zh: "拿铁", w: 12, h: 12, draw: function (p, x, y) { p.rect(x - 5, y - 8, 11, 8, 1); } },
      water: { zh: "白水", w: 8, h: 12, draw: function (p, x, y) { p.rect(x - 3, y - 10, 7, 10, 2); } }
    }
  };
})();`;

/* the scenes and acts the four authored unit 4 lessons use: the real file's own three scenes */
const REAL_SCENES = `var Scenes = (function () {
  function fill(g, c) { for (var i = 0; i < g.buf.length; i++) g.buf[i] = c; }
  function spots(show, t) {
    return (show || []).map(function (item, i) { return { i: i, item: item, x: 6 + i * 30, y: 30, w: 20, h: 20 }; });
  }
  function scene(acts) { return { acts: acts, spots: spots, draw: function (g, t, st) { fill(g, 3); } }; }
  function dish() { return { zh: "菜", w: 10, h: 10, draw: function (p, x, y) { p.rect(x - 4, y - 8, 9, 8, 1); } }; }
  return {
    cafe: scene(["machine", "hand", "stars", "serve"]),
    diner: scene(["menu", "water", "soup", "bread", "food", "dessert", "check", "reader", "sulk", "beam", "frozen", "serve"]),
    burger: scene(["order", "tray", "number", "serve"]),
    dishes: { latte: dish(), cheeseburger: dish(), fries: dish(), "iced tea": dish() }
  };
})();`;

function words(times, word) { return Array.from({ length: times }, () => word).join(" "); }

/* the fixture for the owner's rule: every "you" line needs a choice (a question's wrong key is enough) */
function wrongChoice(en = "Yes, please.", who = "barista") {
  return { en, oops: { who, en: "Sorry?", zh: "抱歉？" } };
}

function plainLines() {
  return [
    { who: "barista", en: "Hi, what can I get you?", zh: "你好，想要点什么？" },
    { who: "you", en: "Can I get a medium latte, please?", zh: "请给我一杯中杯拿铁。", gap: ["medium"], wrong: [wrongChoice("I'd like a pizza, please.")] },
    { who: "barista", en: "Hot or iced?", zh: "热的还是冰的？" },
    { who: "you", en: "Can I pay by card?", zh: "可以刷卡吗？", wrong: [wrongChoice("Can I have a card?")] },
  ];
}

function plainLesson(over = {}) {
  return withAutoTeach({
    id: "u4-1",
    unit: 4,
    title: { zh: "咖啡店点单", en: "Ordering coffee" },
    scene: "cafe",
    cast: { barista: { zh: "店员", en: "Barista" } },
    lines: plainLines(),
    phrases: [{ en: "Can I get ..., please?", zh: "请给我……", line: 1 }, { en: "Can I pay by card?", zh: "可以刷卡吗？", line: 3 }],
    tip: {
      zh: "美国说 to go，英国常说 take away。",
      en: "Americans say to go; the British often say take away.",
      src: "https://www.oxfordlearnersdictionaries.com/definition/english/takeaway",
    },
    drill: [
      { type: "meaning", line: 0 },
      { type: "english", line: 2 },
      { type: "fill", line: 1 },
      { type: "order", line: 3 },
      { type: "listen", word: "card" },
    ],
    /* "auto": writeApp fills the warm-up from the lesson's lines as written, after a test changed them */
    teach: "auto",
    extra: ["latte", "iced"],
    ...over,
  });
}
/* "auto" becomes a warm-up of the lines' first words whenever the lesson is written out */
function withAutoTeach(o) {
  return Object.defineProperty(o, "toJSON", {
    enumerable: false,
    value() { const c = { ...this }; if (c.teach === "auto") c.teach = teachFrom(c.lines || []); return c; },
  });
}
function teachFrom(lines) {
  const seen = [];
  for (const l of lines) for (const w of String(l.en || "").toLowerCase().split(/\s+/).filter((x) => !/['’]/.test(x)).map((x) => x.replace(/[^a-z]/g, ""))) if (/^[a-z]{3,}$/.test(w) && !seen.includes(w)) seen.push(w);
  return seen.slice(0, 3).map((en) => ({ en, zh: "词" }));
}

/* the full lesson: a wrong choice, acts, and a free tip screen at the end that must come through unchanged */
function richLesson(over = {}) {
  return plainLesson({
    lines: [
      { who: "barista", en: "Hi, what can I get you?", zh: "你好，想要点什么？" },
      {
        who: "you", en: "Can I get a medium latte, please?", zh: "请给我一杯中杯拿铁。", gap: ["medium"],
        wrong: [{
          en: "I want big cold coffee.",
          oops: { who: "barista", en: "One extra large iced coffee, coming up!", zh: "一杯超大杯冰咖啡，马上好！" },
        }],
      },
      { who: "barista", en: "Hot or iced?", zh: "热的还是冰的？", act: "machine" },
      { who: "you", en: "Can I pay by card?", zh: "可以刷卡吗？", wrong: [wrongChoice("Can I have a card?")] },
      { who: "barista", en: "That's $4.50.", zh: "一共 4.5 美元。" },
      {
        who: "you", free: "tip", en: "Add a tip?", zh: "加小费吗？",
        options: [
          { label: "No tip", react: { who: "barista", en: "No problem! Have a nice day!", zh: "没关系！祝你愉快！" }, act: "hand" },
          { label: "$1", react: { who: "barista", en: "Thanks! Have a nice day!", zh: "谢谢！祝你愉快！" } },
        ],
      },
    ],
    extra: ["latte", "iced"],
    ...over,
  });
}

/* a branch (two right sentences, one pick) plus a serve item that reads it; every "you" line is a choice */
function branchLesson(over = {}) {
  return plainLesson({
    lines: [
      { who: "barista", en: "Hot or iced?", zh: "热的还是冰的？" },
      {
        who: "you", en: "Hot, please.", zh: "热的，谢谢。", pick: "latte-temp", value: "hot",
        alts: [{ en: "Iced, please.", zh: "冰的，谢谢。", value: "iced" }],
      },
      { who: "barista", en: "For here or to go?", zh: "在这儿喝还是带走？" },
      { who: "you", en: "To go, please.", zh: "带走。", wrong: [wrongChoice()] },
      { who: "scene", act: "serve", show: [
        { item: "latte", if: { "latte-temp": "hot" } },
        { item: "water", if: { "latte-temp": "iced" } },
      ] },
    ],
    phrases: [{ en: "Hot or iced?", zh: "热的还是冰的？", line: 0 }],
    drill: [{ type: "meaning", line: 0 }],
    ...over,
  });
}

function writeApp(t, lessons, opts = {}) {
  const dir = tempDir(t);
  mkdirSync(join(dir, "course"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "scenes.js"), opts.scenes === undefined ? SCENES : opts.scenes);
  for (const item of lessons) {
    const lesson = item.lesson || item;
    if (lesson && lesson.teach === "auto") lesson.teach = teachFrom(lesson.lines || []);
    const name = item.name || `${lesson.id}.json`;
    writeFileSync(join(dir, "course", name), typeof item.text === "string" ? item.text : JSON.stringify(lesson, null, 2));
  }
  if (opts.cover) writeFileSync(join(dir, "course", "cover.png"), opts.cover);
  if (opts.ids !== undefined) writeFileSync(join(dir, "course", "ids.json"), typeof opts.ids === "string" ? opts.ids : JSON.stringify(opts.ids, null, 2));
  return dir;
}

const run = (...args) => tool("learn-course.mjs", ...args);
const readData = (dir) => readFileSync(join(dir, "src", "course-data.js"), "utf8");
const courseOf = (dir) => new Function(readData(dir) + "\nreturn COURSE;")();

/* ---- PNG helper: tone pixels, filters 0-4, RGB or RGBA ---- */
const TONE_RGB = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]];

function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/* rgbaFn(x, y) -> [r, g, b, a?]; every row uses the filter y % 5 so filters 0-4 are exercised */
function makePng(w, h, rgbaFn, { color = 6, depth = 8, interlace = 0, extraChunks = [] } = {}) {
  const bpp = color === 6 ? 4 : color === 2 ? 3 : 1;
  const stride = w * bpp;
  const raw = Buffer.alloc((stride + 1) * h);
  let o = 0, prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(stride);
    for (let x = 0; x < w; x++) {
      const px = rgbaFn(x, y);
      row[x * bpp] = px[0];
      if (bpp > 1) row[x * bpp + 1] = px[1];
      if (bpp > 2) row[x * bpp + 2] = px[2];
      if (bpp > 3) row[x * bpp + 3] = px[3];
    }
    const filter = y % 5;
    raw[o++] = filter;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = y ? prev[i] : 0;
      const c = i >= bpp && y ? prev[i - bpp] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) pred = paeth(a, b, c);
      raw[o++] = (row[i] - pred) & 255;
    }
    prev = row;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth;
  ihdr[9] = color;
  ihdr[12] = interlace;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    ...extraChunks.map(([type, data]) => chunk(type, data)),
    chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const tonePng = (extra) => makePng(160, 160, (x, y) => {
  const px = TONE_RGB[(x >> 4) % 4].concat(255);
  return extra ? extra(x, y, px) || px : px;
});

test("writes sorted course data, the phrase ids and the report, and a second run makes the same bytes", (t) => {
  const dir = writeApp(t, [richLesson()]);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^lesson\s+lines\s+words\s+outside 2000/m);
  assert.match(r.out, /u4-1\s+6\s+\d+\s+.*latte.*\s+\d+\s+iced, latte/);
  assert.match(r.out, /wrote src\/course-data\.js and course\/ids\.json/);

  const data = readData(dir);
  assert.match(data, /^\/\* English travel course data; generated by tools\/learn-course\.mjs -- do not edit\. \*\/\nvar COURSE = /);
  assert.equal(data.trim().split("\n").length, 2, "the header comment and the whole course on one line");
  const course = courseOf(dir);
  assert.deepEqual(course.units, [{ lessons: ["u4-1"], unit: 4 }]);
  assert.equal(course.lessons.length, 1);
  const lesson = course.lessons[0];
  assert.equal(lesson.id, "u4-1");
  assert.equal(lesson.lines.length, 6);
  /* the free line comes through as authored */
  assert.deepEqual(lesson.lines[5].options.map((o) => o.label), ["No tip", "$1"]);
  assert.equal(lesson.lines[5].options[0].react.who, "barista");
  /* phrase ids are <lesson id>.<n>, numbered from 1 */
  assert.deepEqual(lesson.phrases.map((p) => p.id), ["u4-1.1", "u4-1.2"]);
  /* every object's keys are sorted, so the output is byte-stable */
  assert.deepEqual(Object.keys(lesson), [...Object.keys(lesson)].sort());
  assert.deepEqual(Object.keys(lesson.lines[5].options[0]), [...Object.keys(lesson.lines[5].options[0])].sort());

  const ids = JSON.parse(readFileSync(join(dir, "course", "ids.json"), "utf8"));
  assert.deepEqual(ids, { "u4-1.1": "Can I get ..., please?", "u4-1.2": "Can I pay by card?" });

  /* the same input, the same bytes, and the ledger untouched */
  const beforeData = readData(dir), beforeIds = readFileSync(join(dir, "course", "ids.json"), "utf8");
  const again = run(dir);
  assert.equal(again.code, 0, again.out);
  assert.equal(readData(dir), beforeData);
  assert.equal(readFileSync(join(dir, "course", "ids.json"), "utf8"), beforeIds);
});

test("--check writes nothing and fails on a missing or stale course-data.js", (t) => {
  const dir = writeApp(t, [richLesson()]);
  assert.equal(run(dir, "--check").code, 1, "no file yet");
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);
  assert.equal(existsSync(join(dir, "course", "ids.json")), false, "check never grows the ledger");

  assert.equal(run(dir).code, 0);
  const good = readData(dir);
  const r = run(dir, "--check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /is up to date/);

  const stale = good.replace('"unit":4', '"unit":5');
  writeFileSync(join(dir, "src", "course-data.js"), stale);
  const bad = run(dir, "--check");
  assert.equal(bad.code, 1);
  assert.match(bad.out, /is out of date/);
  assert.equal(readData(dir), stale, "check leaves the file alone");
});

test("contractions are split and a lemma makes a form common", (t) => {
  const lesson = plainLesson({
    lines: [
      { who: "barista", en: "It's fine. I'll go.", zh: "没关系，我走。" },
      { who: "you", en: "That's it, can't wait.", zh: "就这样，等不及了。", gap: ["wait"], wrong: [wrongChoice("Not yet.")] },
      { who: "barista", en: "He doesn't know.", zh: "他不知道。" },
      { who: "you", en: "She ran here.", zh: "她跑来的。", wrong: [wrongChoice("She runs.")] },
    ],
  });
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 0, r.out);
});

test("an -ing form the lemma table misses reads as its base word", (t) => {
  const lesson = plainLesson({
    lines: [
      { who: "barista", en: "Where are you staying?", zh: "你住哪里？" },
      { who: "you", en: "I'm making tea, running late.", zh: "我在泡茶，要迟到了。", gap: ["tea"], wrong: [wrongChoice("Not yet.")] },
      { who: "barista", en: "Fine.", zh: "好。" },
      { who: "you", en: "Thanks for the tea.", zh: "谢谢你的茶。", wrong: [wrongChoice("No.")] },
    ],
  });
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 0, r.out);
});

test("an English word outside the 5000 most common needs extra", (t) => {
  const lesson = plainLesson();
  lesson.lines[0].en = "Hi, what can I get you? A venti?";
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.en: "venti" is outside the 5000 most common words and not in "extra"/);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);
  assert.equal(existsSync(join(dir, "course", "ids.json")), false);
});

test("a lesson outside the first 5000 words can whitelist up to four extras", (t) => {
  const dir = writeApp(t, [plainLesson({ extra: [] })]);
  assert.equal(run(dir).code, 1, "latte is not in the list");
  writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(plainLesson({ extra: ["latte", "iced"] })));
  assert.equal(run(dir).code, 0);
  writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(plainLesson({ extra: ["latte", "iced", "a", "b", "c"] })));
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /extra: 5 words \(at most 4\)/);
});

test("structural errors are all listed and nothing is written", (t) => {
  const lesson = plainLesson({
    unit: 5,
    title: { zh: "咖啡店点单", en: "" },
    lines: [
      { who: "ghost", en: "Hi, what can I get you?", zh: "你好，想要点什么？" },
      {
        who: "barista", en: "Can I get a latte, please?", zh: "可以给我拿铁吗？", gap: ["mocha"],
        wrong: [{ en: "I want tea.", oops: { who: "ghost", en: "Sure.", zh: "好的。" } }],
      },
      { who: "you", en: "Hot, please.", zh: "热的，谢谢。", act: "nope", wrong: [wrongChoice()] },
    ],
    phrases: [{ en: "Hi.", zh: "你好。", line: 9 }],
    drill: [
      { type: "sing", line: 0 },
      { type: "reply", line: 0 },
      { type: "fill", line: 1 },
      { type: "listen" },
    ],
  });
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 1);
  for (const want of [
    /unit: the id says unit 4 but "unit" is 5/,
    /title\.en: must be a non-empty string/,
    /lines: 3 lines \(need 4-20\)/,
    /lines\[0\]\.who: "ghost" is not "you" or a cast member/,
    /lines\[1\]\.gap\[0\]: "mocha" does not appear as a word in the line/,
    /lines\[1\]\.wrong: wrong choices only make sense on a "you" line/,
    /lines\[2\]\.act: "nope" is not an act of scene "cafe"/,
    /phrases\[0\]\.line: must point at one of the lesson's lines/,
    /drill\[0\]\.type: "sing" is not one of/,
    /drill\[1\]\.type: "reply" is gone: pick what you say next in the scene; use "english"/,
    /drill\[2\]: fill needs a gap on its line/,
    /drill\[3\]\.word: a listen exercise needs a word from the lesson/,
  ]) assert.match(r.out, want, want.source);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);
  assert.equal(existsSync(join(dir, "course", "ids.json")), false);
});

test("every line the learner says is a choice: a plain \"you\" line is refused", (t) => {
  const lesson = branchLesson();
  lesson.lines[1] = { who: "you", en: "Hot, please.", zh: "热的，谢谢。" };
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]: every line the learner says is a choice: add wrong ones or alts/);
});

test("a branch passes its pick, value and alts through, and a serve item reads them with if", (t) => {
  const dir = writeApp(t, [branchLesson()]);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const lesson = courseOf(dir).lessons[0];
  const line = lesson.lines[1];
  assert.equal(line.pick, "latte-temp");
  assert.equal(line.value, "hot");
  assert.deepEqual(line.alts, [{ en: "Iced, please.", zh: "冰的，谢谢。", value: "iced" }]);
  assert.deepEqual(lesson.lines[4].show, [
    { item: "latte", if: { "latte-temp": "hot" } },
    { item: "water", if: { "latte-temp": "iced" } },
  ], "a serve item's if comes through with it");
  /* a branch with a wrong key too is one shuffled choice list, not two screens */
  const withWrong = branchLesson();
  withWrong.lines[1].wrong = [wrongChoice()];
  const dir2 = writeApp(t, [withWrong]);
  assert.equal(run(dir2).code, 0, "");
  assert.equal(courseOf(dir2).lessons[0].lines[1].wrong.length, 1);
});

test("alts need pick, value and a value on every alt, and alt text follows the line rules", (t) => {
  const cases = [
    { why: "no pick", mutate: (l) => { delete l.lines[1].pick; }, want: /lines\[1\]\.pick: must be the notebook key the branch writes/ },
    { why: "no value", mutate: (l) => { delete l.lines[1].value; }, want: /lines\[1\]\.value: must be the first right value/ },
    { why: "empty alts", mutate: (l) => { l.lines[1].alts = []; }, want: /lines\[1\]\.alts: must be an array of right choices/ },
    { why: "alt en", mutate: (l) => { delete l.lines[1].alts[0].en; }, want: /lines\[1\]\.alts\[0\]\.en: must be a non-empty string/ },
    { why: "alt zh", mutate: (l) => { delete l.lines[1].alts[0].zh; }, want: /lines\[1\]\.alts\[0\]\.zh: must be a non-empty string/ },
    { why: "alt value", mutate: (l) => { delete l.lines[1].alts[0].value; }, want: /lines\[1\]\.alts\[0\]\.value: must be a right value/ },
    { why: "same value", mutate: (l) => { l.lines[1].alts[0].value = "hot"; }, want: /lines\[1\]\.alts\[0\]\.value: "hot" is used twice in the branch/ },
    { why: "alt on barista", mutate: (l) => { l.lines[0].alts = [{ en: "Iced, please.", zh: "冰的，谢谢。", value: "iced" }]; }, want: /lines\[0\]\.alts: alts only make sense on a "you" line/ },
    { why: "alt wraps", mutate: (l) => { l.lines[1].alts[0].en = "Hi, I'm your server. Can I get you something to drink?"; }, want: /lines\[1\]\.alts\[0\]\.en: wraps to 3 lines at 147 px \(at most 2\)/ },
    { why: "alt word", mutate: (l) => { l.lines[1].alts[0].en = "A venti, please."; }, want: /lines\[1\]\.alts\[0\]\.en: "venti" is outside the 5000 most common words/ },
  ];
  for (const c of cases) {
    const lesson = branchLesson();
    c.mutate(lesson);
    const r = run(writeApp(t, [lesson]));
    assert.equal(r.code, 1, c.why);
    assert.match(r.out, c.want, c.why);
  }
});

test("if names an earlier line's pick and one of its values", (t) => {
  const cases = [
    { why: "no pick", mutate: (l) => { l.lines[2].if = { "meal-where": "here" }; }, want: /lines\[2\]\.if\.meal-where: "meal-where" is not a pick set by an earlier line of this lesson/ },
    { why: "later pick", mutate: (l) => { l.lines[0].if = { "latte-temp": "hot" }; }, want: /lines\[0\]\.if\.latte-temp: "latte-temp" is not a pick set by an earlier line of this lesson/ },
    { why: "not a value", mutate: (l) => { l.lines[2].if = { "latte-temp": "cold" }; }, want: /lines\[2\]\.if\.latte-temp: "cold" is not a value of "latte-temp" \(hot, iced\)/ },
    { why: "not an object", mutate: (l) => { l.lines[2].if = "hot"; }, want: /lines\[2\]\.if: must be an object of pick -> value/ },
    { why: "serve item", mutate: (l) => { l.lines[4].show[0].if = { "meal-where": "here" }; }, want: /lines\[4\]\.show\[0\]\.if\.meal-where: "meal-where" is not a pick set by an earlier line of this lesson/ },
  ];
  for (const c of cases) {
    const lesson = branchLesson();
    c.mutate(lesson);
    const r = run(writeApp(t, [lesson]));
    assert.equal(r.code, 1, c.why);
    assert.match(r.out, c.want, c.why);
  }
});

test("pick and value need alts: a line with no branch cannot write the notebook", (t) => {
  let lesson = branchLesson();
  delete lesson.lines[1].alts;
  let r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]: pick and value need alts: a single right line is a question or a free screen/);

  lesson = branchLesson();
  lesson.lines[3].value = "somewhere";
  r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[3\]: pick and value need alts/);
});

test("the same pick cannot be written by two lines of one lesson", (t) => {
  const lesson = branchLesson();
  lesson.lines[3] = {
    who: "you", en: "Iced, please.", zh: "冰的，谢谢。", pick: "latte-temp", value: "iced",
    alts: [{ en: "Hot, please.", zh: "热的，谢谢。", value: "hot" }],
  };
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[3\]\.pick: "latte-temp" is already used by lines\[1\]/);
});

test("a branch pick may not take a menu key", (t) => {
  let lesson = branchLesson();
  lesson.lines[1].pick = "drink";
  let r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.pick: "drink" is a menu key; a branch pick needs a lesson-scoped name like latte-temp/);

  /* any key a free menu writes, not just the four course keys */
  lesson = branchLesson();
  lesson.lines.push({
    who: "you", free: "menu", en: "Coffee", zh: "咖啡",
    options: [
      { label: "Latte", item: "latte", say: "A latte, please." },
      { label: "Water", item: "water", say: "Water, please." },
    ],
  });
  lesson.lines[1].pick = "coffee";
  r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.pick: "coffee" is a menu key; a branch pick needs a lesson-scoped name like latte-temp/);
});

test("alts may not repeat the line or another alt", (t) => {
  let lesson = branchLesson();
  lesson.lines[1].alts[0].en = "Hot, please.";
  let r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.alts\[0\]\.en: "Hot, please\." repeats another right sentence in the branch/);

  lesson = branchLesson();
  lesson.lines[1].alts.push({ en: "Iced, please.", zh: "冰的，谢谢。", value: "cold" });
  r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.alts\[1\]\.en: "Iced, please\." repeats another right sentence in the branch/);
});

test("an if line cannot be a drill or a phrase target", (t) => {
  const lesson = branchLesson({
    drill: [{ type: "meaning", line: 2 }],
    phrases: [{ en: "For here or to go?", zh: "在这儿喝还是带走？", line: 2 }],
  });
  lesson.lines[2].if = { "latte-temp": "hot" };
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /drill\[0\]\.line: points at an if line; an if line is not a drill target/);
  assert.match(r.out, /phrases\[0\]\.line: points at an if line; an if line is not a phrase target/);
});

test("a serve show may list both branches; the same dish under the same if is still a duplicate", (t) => {
  /* 4-4's tray and bag: the same three dishes, each listed once per branch */
  const lesson = branchLesson();
  lesson.lines[4].show = [
    { item: "latte", if: { "latte-temp": "hot" } },
    { item: "water", if: { "latte-temp": "hot" } },
    { item: "latte", if: { "latte-temp": "iced" } },
    { item: "water", if: { "latte-temp": "iced" } },
  ];
  let dir = writeApp(t, [lesson]);
  let r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.equal(courseOf(dir).lessons[0].lines[4].show.length, 4, "both branches are listed");

  /* the same dish with the same condition twice is still a duplicate */
  const dup = branchLesson();
  dup.lines[4].show.push({ item: "latte", if: { "latte-temp": "hot" } });
  r = run(writeApp(t, [dup]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[4\]\.show\[2\]: "latte" is listed twice/);
});

test("free lines have no right answer and need 2-6 options", (t) => {
  const line = richLesson().lines[5];
  line.who = "barista";
  line.gap = ["tip"];
  line.wrong = [{ en: "Tip.", oops: { who: "barista", en: "Okay.", zh: "好的。" } }];
  line.options = [
    { label: "", react: { who: "ghost", en: "Thanks!", zh: "谢谢！" }, act: "hand" },
    { label: "x".repeat(41), react: { who: "you", en: "Okay.", zh: "好的。" } },
  ];
  const lesson = richLesson({
    lines: richLesson().lines.slice(0, 5).concat([line]),
    drill: [{ type: "order", line: 5 }],
    phrases: [{ en: "Add a tip?", zh: "加小费吗？", line: 5 }],
  });
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 1);
  for (const want of [
    /lines\[5\]: a free line must have who "you"/,
    /lines\[5\]: a free line has no right answer, so it cannot have gap/,
    /lines\[5\]: a free line has no right answer, so it cannot have wrong/,
    /lines\[5\]\.options\[0\]\.label: must be a non-empty string/,
    /lines\[5\]\.options\[0\]\.react\.who: "ghost" is not a cast member/,
    /lines\[5\]\.options\[1\]\.label: 41 characters \(at most 40\)/,
    /drill\[0\]\.line: points at a free line; free lines are not drill targets/,
    /phrases\[0\]\.line: points at a free line without a say; free lines have no saying to collect/,
  ]) assert.match(r.out, want, want.source);
});

test("a free line takes 2-6 options, and say counts without {item}", (t) => {
  const options = (n) => Array.from({ length: n }, (_, i) => ({
    label: `Tip ${i}`,
    react: { who: "barista", en: "Thanks!", zh: "谢谢！" },
  }));
  const free = (opts, over = {}) => ({
    who: "you", free: "tip", en: "Add a tip?", zh: "加小费吗？", options: opts, ...over,
  });
  const base = richLesson();

  let dir = writeApp(t, [richLesson({ lines: base.lines.slice(0, 5).concat([free(options(1))]) })]);
  let r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /options: 1 options \(need 2-6\)/);

  dir = writeApp(t, [richLesson({ lines: base.lines.slice(0, 5).concat([free(options(7))]) })]);
  r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /options: 7 options \(need 2-6\)/);

  /* the template is a menu line: {item} is replaced by the dish name when it is shown */
  dir = writeApp(t, [richLesson({ lines: base.lines.slice(0, 5).concat([free(options(2).map((o) => ({ ...o, item: "coffee", say: "I'll have the {item}, please." })))]) })]);
  r = run(dir);
  assert.equal(r.code, 0, r.out);
  const course = courseOf(dir);
  assert.equal(course.lessons[0].lines[5].options[0].say, "I'll have the {item}, please.");

  const longSay = options(2);
  longSay[0].item = "coffee";
  longSay[0].say = "I'll have the {item}, please, and also a large one to go";
  dir = writeApp(t, [richLesson({ lines: base.lines.slice(0, 5).concat([free(longSay)]) })]);
  r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /options\[0\]\.say: \d+ characters without \{item\} \(at most 40\)/);
});

test("free options may carry item, say, more and then, checked at every level", (t) => {
  const menu = () => plainLesson({
    lines: plainLines().concat([{
      who: "you", free: "menu", en: "Choose a main", zh: "主菜",
      say: "I'll have the {item}, please.",
      options: [
        {
          label: "Steak", item: "steak", act: "hand",
          then: [
            { who: "barista", en: "How would you like it?", zh: "要几分熟？" },
            {
              who: "you", free: "menu", en: "Steak", zh: "熟度", say: "{item}, please.",
              options: [{ label: "Medium", item: "medium" }, { label: "Well done", item: "well done" }],
            },
          ],
        },
        {
          label: "Custom tip",
          more: [
            { label: "$5", react: { who: "barista", en: "Thanks!", zh: "谢谢！" } },
            { label: "$10", react: { who: "barista", en: "Thanks!", zh: "谢谢！" }, act: "hand" },
          ],
        },
      ],
    }]),
    /* a menu line speaks a say template, so a phrase may come from it */
    phrases: [{ en: "I'll have the ..., please.", zh: "我要……", line: 4 }],
  });

  const dir = writeApp(t, [menu()]);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const lesson = courseOf(dir).lessons[0];
  assert.equal(lesson.lines.length, 5, "then lines do not count as top-level lines");
  const line = lesson.lines[4];
  assert.equal(line.say, "I'll have the {item}, please.");
  assert.equal(line.options[0].then.length, 2);
  assert.equal(line.options[0].item, "steak");
  assert.equal(line.options[0].then[1].free, "menu");
  assert.deepEqual(line.options[0].then[1].options.map((o) => o.label), ["Medium", "Well done"]);
  assert.deepEqual(line.options[1].more.map((o) => o.label), ["$5", "$10"]);

  /* the same fields are rejected when they are wrong, at whatever depth they sit */
  const bad = menu();
  const top = bad.lines[4];
  top.options[0].label = "x".repeat(41);
  top.options[0].item = "y".repeat(41);
  top.options[0].say = "a".repeat(41);
  top.options[0].act = "nope";
  top.options[0].then[0].gap = ["cold"];
  top.options[0].then[0].wrong = [{ en: "Hey.", oops: { who: "barista", en: "Hey.", zh: "嗨。" } }];
  top.options[0].then[1].who = "barista";
  top.options[1].more = [{ label: "$5", react: { who: "ghost", en: "Thanks!", zh: "谢谢！" } }];
  bad.drill = [{ type: "order", line: 4 }];
  const badDir = writeApp(t, [bad]);
  const badRun = run(badDir);
  assert.equal(badRun.code, 1);
  for (const want of [
    /lines\[4\]\.options\[0\]\.label: 41 characters \(at most 40\)/,
    /lines\[4\]\.options\[0\]\.item: 41 characters \(at most 40\)/,
    /lines\[4\]\.options\[0\]\.say: 41 characters without \{item\} \(at most 40\)/,
    /lines\[4\]\.options\[0\]\.act: "nope" is not an act of scene "cafe"/,
    /lines\[4\]\.options\[0\]\.then\[0\]\.gap\[0\]: "cold" does not appear as a word in the line/,
    /lines\[4\]\.options\[0\]\.then\[0\]\.wrong: wrong choices only make sense on a "you" line/,
    /lines\[4\]\.options\[0\]\.then\[1\]: a free line must have who "you"/,
    /lines\[4\]\.options\[1\]\.more: 1 more options \(need 2-6\)/,
    /lines\[4\]\.options\[1\]\.more\[0\]\.react\.who: "ghost" is not a cast member/,
    /drill\[0\]\.line: points at a free line; free lines are not drill targets/,
  ]) assert.match(badRun.out, want, want.source);
  assert.equal(existsSync(join(badDir, "src", "course-data.js")), false);
});

test("the four real unit 4 lessons pass every check but the common-word list", (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, "course"));
  mkdirSync(join(dir, "src"));
  for (const n of [1, 2, 3, 4]) {
    writeFileSync(join(dir, "course", `u4-${n}.json`), readFileSync(join(ROOT, "registry", "apps", "english-travel", "course", `u4-${n}.json`)));
  }
  writeFileSync(join(dir, "course", "ids.json"), readFileSync(join(ROOT, "registry", "apps", "english-travel", "course", "ids.json")));
  writeFileSync(join(dir, "src", "scenes.js"), readFileSync(join(ROOT, "registry", "apps", "english-travel", "src", "scenes.js")));

  const r = run(dir);
  const lines = r.out.split("\n").filter((l) => l.trim() !== "");
  const wordErrors = lines.filter((l) => l.includes("is outside the 5000 most common words"));
  /* a passing run prints a summary table and "wrote ..."; only "course/..." lines are errors */
  const other = lines.filter((l) => /^course\//.test(l) && !l.includes("is outside the 5000 most common words"));
  assert.deepEqual(other, [], "structure, glyph, length, tip and scene checks must pass:\n" + other.join("\n"));
  assert.equal(r.code, wordErrors.length ? 1 : 0, "the run fails only when a word is flagged");

  const flagged = new Map();
  for (const e of wordErrors) {
    const m = /^course\/u4-\d\.json: (u4-\d): .*?: "([^"]+)" is outside the 5000 most common words/.exec(e);
    assert.ok(m, "unexpected error shape: " + e);
    if (!flagged.has(m[1])) flagged.set(m[1], new Set());
    flagged.get(m[1]).add(m[2]);
  }
  /* printed so the course's author can see exactly what to fix or whitelist */
  for (const id of ["u4-1", "u4-2", "u4-3", "u4-4"]) {
    console.log(`${id} common words: ${[...(flagged.get(id) || [])].sort().join(", ") || "-"}`);
  }
  /* the unit 4 lessons were reworded so nothing is flagged (Claude, 11-30); keep it that way */
  assert.deepEqual(wordErrors, [], "no word outside the common list or the lesson's extra");
  if (!wordErrors.length) {
    const course = courseOf(dir);
    assert.deepEqual(course.lessons.map((l) => l.id), ["u4-1", "u4-2", "u4-3", "u4-4"]);
    assert.deepEqual(course.units, [{ lessons: ["u4-1", "u4-2", "u4-3", "u4-4"], unit: 4 }]);
  } else {
    assert.equal(existsSync(join(dir, "src", "course-data.js")), false, "nothing is written on a failed run");
  }
});

test("lengths and glyphs are checked on text the learner sees", (t) => {
  const lesson = plainLesson({
    lines: [
      { who: "barista", en: "Hi, what can I get you?", zh: "你好，想要点什么？" },
      { who: "you", en: words(12, "please"), zh: "字".repeat(25), gap: ["please"], wrong: [wrongChoice()] },
      { who: "barista", en: "That is £5.", zh: "一共五英镑。" },
      { who: "you", en: "Hot, please.", zh: "热的，谢谢。", wrong: [wrongChoice()] },
    ],
    phrases: [{ en: "Hi, what can I get you?", zh: "你好。", line: 0 }],
  });
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.en: 83 characters \(at most 60\)/);
  assert.match(r.out, /lines\[1\]\.zh: 25 characters \(at most 24\)/);
  assert.match(r.out, /lines\[2\]\.en: missing glyphs: £/);
});

test("an English line must wrap to two lines of the 147 px speech box", (t) => {
  const lesson = plainLesson({
    lines: [
      { who: "barista", en: "Hi, I'm your server. Can I get you something to drink?", zh: "你好。" },
      { who: "you", en: "Can I get a latte, please?", zh: "请给我一杯拿铁。", wrong: [wrongChoice()] },
      { who: "barista", en: "Sure thing.", zh: "好的。" },
      { who: "you", en: "Thanks.", zh: "谢谢。", wrong: [wrongChoice("You're welcome.")] },
    ],
    phrases: [{ en: "Can I get a latte, please?", zh: "请给我一杯拿铁。", line: 1 }],
  });
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[0\]\.en: wraps to 3 lines at 147 px \(at most 2\)/);
  assert.doesNotMatch(r.out, /lines\[1\]\.en: wraps/);
});

test("the warm-up: 3-6 words or short phrases, each from the lesson", (t) => {
  let r = run(writeApp(t, [plainLesson({ teach: undefined })]));
  assert.equal(r.code, 1);
  assert.match(r.out, /teach: must be 3-6 items/);
  r = run(writeApp(t, [plainLesson({ teach: [{ en: "latte", zh: "拿铁" }, { en: "banana", zh: "香蕉" }, { en: "latte", zh: "拿铁" }] })]));
  assert.equal(r.code, 1);
  assert.match(r.out, /teach\[1\]: "banana" does not occur in the lesson/);
  assert.match(r.out, /teach\[2\]: "latte" is listed twice/);
});

test("english is a drill type and reply is refused; the lesson needs two other lines for its wrong keys", (t) => {
  const reply = plainLesson({ drill: [{ type: "reply", line: 2 }] });
  let r = run(writeApp(t, [reply]));
  assert.equal(r.code, 1);
  assert.match(r.out, /drill\[0\]\.type: "reply" is gone: pick what you say next in the scene; use "english"/);

  const dir = writeApp(t, [plainLesson({ drill: [{ type: "english", line: 3 }, { type: "fill", line: 1 }] })]);
  r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.equal(courseOf(dir).lessons[0].drill[0].type, "english", "english comes through as authored");

  /* every other line says the same thing as the target: there is no plainly wrong key to offer */
  const same = plainLesson({
    lines: [
      { who: "barista", en: "Hot, please.", zh: "热的，谢谢。" },
      { who: "barista", en: "Hot, please.", zh: "热的，谢谢。" },
      { who: "you", en: "Can I get a latte, please?", zh: "请给我一杯拿铁。", gap: ["latte"], wrong: [wrongChoice()] },
      { who: "you", en: "Hot, please.", zh: "热的，谢谢。", wrong: [wrongChoice()] },
    ],
    drill: [{ type: "english", line: 3 }, { type: "fill", line: 2 }],
  });
  r = run(writeApp(t, [same]));
  assert.equal(r.code, 1);
  assert.match(r.out, /drill\[0\]: english needs two other lines with a different English and a different Chinese \(this lesson has 1\)/);
});

test("english: two lines that both mean the same cannot both be wrong keys (the Hot / Warm '热的。' case)", (t) => {
  const lesson = plainLesson({
    lines: [
      { who: "barista", en: "Hot or iced?", zh: "热的。" },
      { who: "you", en: "Hot, please.", zh: "热的。", wrong: [wrongChoice()] },
      { who: "barista", en: "Warm, please.", zh: "热的。" },
      { who: "you", en: "Two, please.", zh: "两位。", wrong: [wrongChoice()] },
    ],
    drill: [{ type: "english", line: 1 }],
    phrases: [{ en: "Hot, please.", zh: "热的。", line: 1 }],
  });
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  /* drill.js's englishOptions would keep "Two, please." and drop both "热的。" lines: only two keys */
  assert.match(r.out, /drill\[0\]: english needs two other lines with a different English and a different Chinese \(this lesson has 1\)/);
});

test("a scene line puts the meal on the table, as authored", (t) => {
  const lesson = plainLesson({
    lines: plainLines().concat([
      { who: "you", free: "menu", en: "Drinks", zh: "饮料", say: "I'll have the {item}, please.",
        options: [{ label: "Iced tea", item: "iced tea" }, { label: "Water", say: "Just water, please." }] },
      { who: "scene", act: "serve", show: ["drink", { item: "latte" }] },
    ]),
    drill: [{ type: "english", line: 1 }, { type: "fill", line: 1 }],
    phrases: [{ en: "Hi, what can I get you?", zh: "你好。", line: 0 }],
  });
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const out = courseOf(dir).lessons[0];
  assert.deepEqual(out.lines[5], { who: "scene", act: "serve", show: ["drink", { item: "latte" }] }, "the scene line comes through as authored");
  assert.match(r.out, /u4-1\s+6\s+/, "a scene line counts as one of the lesson's lines");
});

test("a serve line may only show a dish the unit's menus can order", (t) => {
  const menu = () => ({ who: "you", free: "menu", en: "Drinks", zh: "饮料", say: "I'll have the {item}, please.",
    options: [{ label: "Iced tea", item: "iced tea" }, { label: "Water", say: "Just water, please." }] });
  const serve = (show) => ({ who: "scene", act: "serve", show });
  const withMenu = (id, show) => plainLesson({
    id,
    lines: plainLines().concat([menu(), serve(show)]),
    drill: [{ type: "english", line: 1 }, { type: "fill", line: 1 }],
    phrases: [{ en: "Hi, what can I get you?", zh: "你好。", line: 0 }],
  });
  const consumer = (id, show) => plainLesson({
    id,
    lines: plainLines().concat([serve(show)]),
    drill: [{ type: "english", line: 1 }, { type: "fill", line: 1 }],
    phrases: [{ en: "Hi, what can I get you?", zh: "你好。", line: 0 }],
  });

  /* the same lesson's own menu fills the key */
  let r = run(writeApp(t, [withMenu("u4-1", ["drink"])]));
  assert.equal(r.code, 0, r.out);

  /* so does an earlier lesson's menu in the same unit */
  r = run(writeApp(t, [
    plainLesson({ id: "u4-1", lines: plainLines().concat([menu()]) }),
    consumer("u4-2", ["drink"]),
  ]));
  assert.equal(r.code, 0, r.out);

  /* a menu that comes later in the unit cannot fill it */
  r = run(writeApp(t, [
    consumer("u4-1", ["drink"]),
    plainLesson({ id: "u4-2", lines: plainLines().concat([menu()]) }),
  ]));
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/u4-1\.json: u4-1: lines\[4\]\.show\[0\]: "drink" is never on the menu here: no free line with an item for it in this lesson or an earlier one of the unit/);

  /* a course with no dessert menu cannot serve a dessert */
  r = run(writeApp(t, [withMenu("u4-1", ["dessert"])]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.show\[0\]: "dessert" is never on the menu here/);

  /* an option without an item fills nothing (the learner's "just water" is not a dish key) */
  const noItem = { who: "you", free: "menu", en: "Drinks", zh: "饮料",
    options: [{ label: "Water", say: "Just water, please." }, { label: "Tea", say: "Tea, please." }] };
  r = run(writeApp(t, [plainLesson({ lines: plainLines().concat([noItem, serve(["drink"])]) })]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.show\[0\]: "drink" is never on the menu here/);
});

test('act "serve" belongs to a scene line only', (t) => {
  const line = plainLesson({
    lines: plainLines().concat([{ who: "barista", en: "Coming up!", zh: "马上来。", act: "serve" }]),
  });
  let r = run(writeApp(t, [line]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[4\]\.act: act "serve" is the meal arriving: only a \{who: "scene"\} line may use it/);

  const opt = plainLesson({
    lines: plainLines().concat([{ who: "you", free: "menu", en: "Drinks", zh: "饮料",
      options: [{ label: "Iced tea", item: "iced tea", act: "serve" }, { label: "Water", say: "Just water, please." }] }]),
  });
  r = run(writeApp(t, [opt]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[4\]\.options\[0\]\.act: act "serve" is the meal arriving: only a \{who: "scene"\} line may use it/);
});

test("scene lines: act serve, a show of pick keys or known dishes, no sentence, never a target", (t) => {
  const lines = plainLines().concat([
    { who: "scene", act: "plate", show: ["drink"] },
    { who: "scene", act: "serve", en: "Dinner is served", show: ["drink"] },
    { who: "scene", act: "serve", show: [] },
    { who: "scene", act: "serve", show: ["tip"] },
    { who: "scene", act: "serve", show: [{ item: "pizza" }] },
    { who: "scene", act: "serve", show: [{ item: "latte", x: 1 }] },
    { who: "scene", act: "serve", show: ["drink", "drink"] },
    { who: "scene", act: "serve", show: "drink" },
  ]);
  const lesson = plainLesson({
    lines,
    drill: [{ type: "english", line: 1 }, { type: "order", line: 4 }],
    phrases: [{ en: "Hi, what can I get you?", zh: "你好。", line: 5 }],
  });
  const dir = writeApp(t, [lesson]);
  const r = run(dir);
  assert.equal(r.code, 1);
  for (const want of [
    /lines\[4\]\.act: a scene line's act must be "serve" \(the meal arrives\)/,
    /lines\[5\]\.en: a scene line is not a sentence: it has no en/,
    /lines\[6\]\.show: must be an array of 1-8 dishes/,
    /lines\[7\]\.show\[0\]: "tip" is not a pick key \(drink, starter, main, dessert\)/,
    /lines\[8\]\.show\[0\]\.item: "pizza" is not a dish in src\/scenes\.js \(Scenes\.dishes\)/,
    /lines\[9\]\.show\[0\]: must be \{"item": "<dish>"\} with an optional "if"/,
    /lines\[10\]\.show\[1\]: "drink" is listed twice/,
    /lines\[11\]\.show: must be an array of 1-8 dishes/,
    /drill\[1\]\.line: points at a scene line; scene lines are not drill targets/,
    /phrases\[0\]\.line: points at a scene line; scene lines are not phrase targets/,
  ]) assert.match(r.out, want, want.source);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);

  /* the scene must be able to say where its dishes are */
  const noSpots = SCENES.replace('acts: ["machine", "hand", "serve"], spots: spots,', 'acts: ["machine", "hand", "serve"],');
  const one = plainLesson({ lines: plainLines().concat([{ who: "scene", act: "serve", show: ["drink"] }]) });
  const dir2 = writeApp(t, [one], { scenes: noSpots });
  const r2 = run(dir2);
  assert.equal(r2.code, 1);
  assert.match(r2.out, /lines\[4\]\.act: scene "cafe" has no spots\(show, t\), so the app cannot place its dishes/);
});

test("the tip needs both languages and an https source", (t) => {
  let dir = writeApp(t, [plainLesson({ tip: { zh: "小知识", en: "A fact", src: "http://example.com/tip" } })]);
  let r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /tip\.src: "http:\/\/example.com\/tip" is not an https link/);

  dir = writeApp(t, [plainLesson({ tip: { zh: "小知识", src: "https://example.com/tip" } })]);
  r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /tip\.en: must be a non-empty string/);
});

test("scenes must exist, list acts, and draw every act at t = 0 and 1000 with both talk values", (t) => {
  const lessons = [
    plainLesson({ id: "u4-1", scene: "late" }),
    plainLesson({ id: "u4-2", scene: "actonly" }),
    plainLesson({ id: "u4-3", scene: "talkonly" }),
    plainLesson({ id: "u4-4", scene: "stray" }),
    plainLesson({ id: "u4-5", scene: "noacts" }),
    plainLesson({ id: "u4-6", scene: "nodraw" }),
    plainLesson({ id: "u4-7", scene: "missing" }),
  ];
  const dir = writeApp(t, lessons);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /src\/scenes\.js: -: scene "late": act "door" at t=1000: throws \(t 1000\)/);
  assert.match(r.out, /src\/scenes\.js: -: scene "actonly": act "chair" at t=0: throws \(act chair\)/);
  assert.match(r.out, /src\/scenes\.js: -: scene "talkonly": act "door" at t=0: 15360 bytes outside 0-3/);
  assert.match(r.out, /src\/scenes\.js: -: scene "stray": act "door" at t=0: 1 bytes outside 0-3/);
  assert.match(r.out, /src\/scenes\.js: -: scene "noacts": acts must be an array of strings/);
  assert.match(r.out, /src\/scenes\.js: -: scene "nodraw": has no draw function/);
  assert.match(r.out, /course\/u4-7\.json: u4-7: scene: "missing" is not a scene in src\/scenes\.js/);
  assert.equal(existsSync(join(dir, "src", "course-data.js")), false);
});

test("the cover must be a 160 x 160, fully opaque, four-tone PNG", (t) => {
  const good = writeApp(t, [richLesson()], { cover: tonePng() });
  let r = run(good);
  assert.equal(r.code, 0, r.out);

  const small = writeApp(t, [richLesson()], { cover: makePng(159, 159, (x, y) => TONE_RGB[(x + y) % 4].concat(255)) });
  r = run(small);
  assert.equal(r.code, 1);
  assert.match(r.out, /cover: 159 x 159 \(need 160 x 160\)/);

  const offTone = writeApp(t, [richLesson()], { cover: tonePng((x, y, px) => (x === 5 && y === 6 ? [1, 2, 3, 255] : px)) });
  r = run(offTone);
  assert.equal(r.code, 1);
  assert.match(r.out, /cover: 1 pixels are not one of the four tones/);

  const clear = writeApp(t, [richLesson()], { cover: tonePng((x, y, px) => (x === 5 && y === 6 ? [px[0], px[1], px[2], 254] : px)) });
  r = run(clear);
  assert.equal(r.code, 1);
  assert.match(r.out, /1 pixels are not one of the four tones/);

  const gray = writeApp(t, [richLesson()], { cover: makePng(160, 160, () => [100], { color: 0 }) });
  r = run(gray);
  assert.equal(r.code, 1);
  assert.match(r.out, /colour type 0 \(need 2 RGB or 6 RGBA\)/);

  /* RGB (no alpha) works too: those pixels are opaque by definition */
  const rgb = writeApp(t, [richLesson()], { cover: makePng(160, 160, (x, y) => TONE_RGB[(x >> 4) % 4], { color: 2 }) });
  assert.equal(run(rgb).code, 0);

  /* no cover at all is fine */
  assert.equal(run(writeApp(t, [richLesson()])).code, 0);
});

test("phrase ids follow the words: moving keeps the id, an edit names the old id with keep", (t) => {
  const A = "Can I get ..., please?", B = "Can I pay by card?";
  const seed = () => {
    const dir = writeApp(t, [richLesson()]);
    assert.equal(run(dir).code, 0);
    return dir;
  };
  const phrases = (dir, list) => writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(withAutoTeach({ ...richLesson(), phrases: list })));

  /* first ids start at 1 */
  const movedDir = seed();
  assert.deepEqual(JSON.parse(readFileSync(join(movedDir, "course", "ids.json"), "utf8")), { "u4-1.1": A, "u4-1.2": B });
  phrases(movedDir, [{ en: B, zh: "可以刷卡吗？", line: 3 }, { en: A, zh: "请给我……", line: 1 }]);
  let r = run(movedDir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(courseOf(movedDir).lessons[0].phrases.map((p) => p.id), ["u4-1.2", "u4-1.1"], "moved phrases keep their ids");

  /* removing the first phrase does not shift the second onto the freed id */
  phrases(movedDir, [{ en: B, zh: "可以刷卡吗？", line: 3 }]);
  r = run(movedDir);
  assert.equal(r.code, 0, r.out);
  assert.equal(courseOf(movedDir).lessons[0].phrases[0].id, "u4-1.2");
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(movedDir, "course", "ids.json"), "utf8"))).sort(), ["u4-1.1", "u4-1.2"]);

  /* an edited phrase without keep takes the next number; the old id stays recorded */
  const editedDir = seed();
  phrases(editedDir, [{ en: A, zh: "请给我……", line: 1 }, { en: "Can I pay with a card?", zh: "可以刷卡吗？", line: 3 }]);
  r = run(editedDir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(courseOf(editedDir).lessons[0].phrases.map((p) => p.id), ["u4-1.1", "u4-1.3"]);
  const editedIds = JSON.parse(readFileSync(join(editedDir, "course", "ids.json"), "utf8"));
  assert.equal(editedIds["u4-1.2"], B, "the old id keeps its old text");

  /* keep: "<old id>" keeps that id and moves the recorded text with the edit */
  const keepDir = seed();
  phrases(keepDir, [{ en: A, zh: "请给我……", line: 1 }, { en: "Can I pay with a card?", zh: "可以刷卡吗？", line: 3, keep: "u4-1.2" }]);
  r = run(keepDir);
  assert.equal(r.code, 0, r.out);
  const kept = courseOf(keepDir).lessons[0].phrases;
  assert.deepEqual(kept.map((p) => p.id), ["u4-1.1", "u4-1.2"]);
  assert.equal(kept[1].keep, undefined, "keep is authoring-only");
  assert.equal(JSON.parse(readFileSync(join(keepDir, "course", "ids.json"), "utf8"))["u4-1.2"], "Can I pay with a card?");

  /* keep: true is an error that names the id form */
  const trueDir = seed();
  phrases(trueDir, [{ en: A, zh: "请给我……", line: 1, keep: true }]);
  r = run(trueDir);
  assert.equal(r.code, 1);
  assert.match(r.out, /phrases\[0\]\.keep: keep: true is no longer accepted; name the id to keep/);

  /* two phrases cannot claim one id */
  const claimDir = seed();
  phrases(claimDir, [{ en: A, zh: "请给我……", line: 1 }, { en: "Can I pay with a card?", zh: "可以刷卡吗？", line: 3, keep: "u4-1.1" }]);
  r = run(claimDir);
  assert.equal(r.code, 1);
  assert.match(r.out, /phrases\[1\]: id u4-1\.1 is also claimed by phrases\[0\]/);
});

test("scene drawing runs in the vm: hangs stop, host objects never reach it, talk is an id", (t) => {
  const hang = writeApp(t, [plainLesson({ scene: "spin" })], { scenes: "var Scenes={spin:{acts:[],draw:function(){for(;;){}}}};" });
  let r = run(hang);
  assert.equal(r.code, 1, "an endless draw must be cut off");
  assert.match(r.out, /src\/scenes\.js: -: scene "spin": draw took longer than 2 s/);

  /* g.constructor is the context's Object, so this cannot reach the host's process */
  const escape = writeApp(t, [plainLesson({ scene: "escape" })], { scenes: `var Scenes={escape:{acts:[],draw:function(g){ g.constructor.constructor("return process")().exit(3); }}};` });
  r = run(escape);
  assert.equal(r.code, 1, "the scene must not be able to end the host process");
  assert.match(r.out, /scene "escape": act "" at t=0: throws/);

  /* design section 6: talk is a speaker id or null, not a boolean */
  const talk = writeApp(t, [plainLesson({ scene: "talk" })], { scenes: `var Scenes={talk:{acts:[],draw:function(g,t,st){ for (var i=0;i<g.buf.length;i++) g.buf[i]=3; if (st.talk === "barista") throw new Error("talking"); }}};` });
  r = run(talk);
  assert.equal(r.code, 1);
  assert.match(r.out, /scene "talk": act "" at t=0: throws \(talking\)/);

  /* g.buf is read after the call, so a replaced buffer is the one checked */
  const shrink = writeApp(t, [plainLesson({ scene: "shrink" })], { scenes: `var Scenes={shrink:{acts:[],draw:function(g){ g.buf = new Uint8Array(4); g.buf[0] = 9; }}};` });
  r = run(shrink);
  assert.equal(r.code, 1);
  assert.match(r.out, /scene "shrink": act "" at t=0: 1 bytes outside 0-3 \(first at 0\)/);
});

test("a missing ids.json is rebuilt from course-data before a new id is handed out", (t) => {
  const dir = writeApp(t, [richLesson()]);
  assert.equal(run(dir).code, 0);
  const old = JSON.parse(readFileSync(join(dir, "course", "ids.json"), "utf8"));
  unlinkSync(join(dir, "course", "ids.json"));
  const edited = richLesson();
  edited.phrases = [edited.phrases[0], { en: "Can I pay with a card?", zh: "可以刷卡吗？", line: 3 }];
  writeFileSync(join(dir, "course", "u4-1.json"), JSON.stringify(edited));
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  const ids = JSON.parse(readFileSync(join(dir, "course", "ids.json"), "utf8"));
  assert.equal(courseOf(dir).lessons[0].phrases[1].id, "u4-1.3", "the edited phrase gets a new id, not the old one");
  assert.equal(ids["u4-1.2"], old["u4-1.2"], "the old id and its text come back from course-data");
  assert.equal(ids["u4-1.3"], "Can I pay with a card?");
});

test("--check also fails when only the ledger would change", (t) => {
  const dir = writeApp(t, [richLesson()]);
  assert.equal(run(dir).code, 0);
  const idsFile = join(dir, "course", "ids.json");
  const ids = JSON.parse(readFileSync(idsFile, "utf8"));
  delete ids["u4-1.2"];
  writeFileSync(idsFile, JSON.stringify(ids, null, 2) + "\n");
  const dataBefore = readData(dir);
  const r = run(dir, "--check");
  assert.equal(r.code, 1);
  assert.match(r.out, /check: course\/ids\.json is out of date \(run the tool\)/);
  assert.equal(readData(dir), dataBefore, "still writes nothing");
  assert.equal(JSON.parse(readFileSync(idsFile, "utf8"))["u4-1.2"], undefined, "not even the ledger");
});

test("gap words are whole words in the line, with ’ read as ', and glyph-checked", (t) => {
  const am = plainLesson();
  am.lines[1].en = "I'm fine, thank you.";
  am.lines[1].gap = ["am"];
  let r = run(writeApp(t, [am]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.gap\[0\]: "am" does not appear as a word in the line/);

  const curly = plainLesson();
  curly.lines[1].en = "I’m fine, thank you.";
  curly.lines[1].gap = ["i'm"];
  r = run(writeApp(t, [curly]));
  assert.equal(r.code, 0, r.out);

  const glyph = plainLesson();
  glyph.lines[1].en = "It is five.";
  glyph.lines[1].gap = ["₩"];
  r = run(writeApp(t, [glyph]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.gap\[0\]: missing glyphs: ₩/);
});

test("cast ids are lowercase ids, glyph-checked, and names are not whitelisted", (t) => {
  const bad = plainLesson({
    cast: {
      barista: { zh: "店员", en: "Barista" },
      Sam: { zh: "山姆", en: "Sam" },
      "barista₩": { zh: "店员", en: "Barista" },
    },
  });
  let r = run(writeApp(t, [bad]));
  assert.equal(r.code, 1);
  assert.match(r.out, /cast\.Sam: cast ids must match/);
  assert.match(r.out, /cast\.barista₩: cast ids must match/);
  assert.match(r.out, /cast\.barista₩: missing glyphs: ₩/);

  const named = plainLesson({ cast: { lin: { zh: "林", en: "Lin" } } });
  named.lines[1].en = "It's Lin.";
  delete named.lines[1].gap;
  r = run(writeApp(t, [named]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[1\]\.en: "lin" is outside the 5000 most common words/);
});

test('free is only "tip" or "menu"', (t) => {
  const lesson = richLesson();
  lesson.lines[5].free = "smile";
  const r = run(writeApp(t, [lesson]));
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.free: must be "tip" or "menu"/);
});

test("a say template with {item} needs an item wherever it is spoken", (t) => {
  const base = richLesson();
  const free = {
    who: "you", free: "menu", en: "Choose a drink", zh: "选饮料",
    say: "I'll have the {item}, please.",
    options: [
      { label: "One" },
      { label: "Two", item: "tea" },
      { label: "Three", say: "Just water, please." },
      {
        label: "Four",
        more: [
          { label: "$5", react: { who: "barista", en: "Thanks!", zh: "谢谢！" } },
          { label: "$10", react: { who: "barista", en: "Thanks!", zh: "谢谢！" } },
        ],
      },
      { label: "Five", say: "I'll have the {item}, please." },
    ],
  };
  const dir = writeApp(t, [richLesson({ lines: base.lines.slice(0, 5).concat([free]) })]);
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /lines\[5\]\.options\[0\]: needs an "item": the say template has \{item\}/);
  assert.match(r.out, /lines\[5\]\.options\[4\]: needs an "item": its say template has \{item\}/);
});

test("42nd/1st/1990s pass as numbers and extras are trimmed, lowercased and one word each", (t) => {
  const nums = plainLesson();
  nums.lines[2].en = "In the 1990s, the 42nd and 3rd.";
  nums.lines[2].zh = "在 1990 年代，第 42 和第 3。";
  let r = run(writeApp(t, [nums]));
  assert.equal(r.code, 0, r.out);

  const extra = plainLesson({ extra: [" Latte ", " ICED "] });
  const dir = writeApp(t, [extra]);
  r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /iced, latte/, "the report uses the trimmed lowercase extras");

  const spaced = writeApp(t, [plainLesson({ extra: ["ice cream"] })]);
  r = run(spaced);
  assert.equal(r.code, 1);
  assert.match(r.out, /extra\[0\]: one word per extra/);
});

test("a long error list is not cut off", (t) => {
  const spam = Array.from({ length: 20 }, () => ({
    who: "barista", en: Array.from({ length: 20 }, () => "zz").join(" "), zh: "你好。",
  }));
  const dir = writeApp(t, [1, 2, 3].map((n) => plainLesson({ id: `u4-${n}`, lines: spam })));
  const r = run(dir);
  assert.equal(r.code, 1);
  const wordErrors = r.out.split("\n").filter((l) => l.includes("is outside the 5000 most common words"));
  assert.equal(wordErrors.length, 1200, "every line's every unknown word is listed");
  assert.match(r.out, /course\/u4-3\.json: u4-3: lines\[19\]\.en: "zz" is outside/);
});

test("the cover rejects tRNS and lists every header problem before stopping", (t) => {
  const opaque = (x, y) => TONE_RGB[(x >> 4) % 4].concat(255);
  const trns = writeApp(t, [richLesson()], { cover: makePng(160, 160, opaque, { extraChunks: [["tRNS", Buffer.alloc(6)]] }) });
  let r = run(trns);
  assert.equal(r.code, 1);
  assert.match(r.out, /cover: a tRNS chunk makes pixels transparent; the cover must be opaque/);

  const header = writeApp(t, [richLesson()], { cover: makePng(159, 159, () => [100], { color: 0, depth: 4, interlace: 1 }) });
  r = run(header);
  assert.equal(r.code, 1);
  for (const want of [
    /cover: 159 x 159 \(need 160 x 160\)/,
    /cover: 4-bit channels \(need 8\)/,
    /cover: PNG colour type 0 \(need 2 RGB or 6 RGBA\)/,
    /cover: interlaced PNG \(need none\)/,
  ]) assert.match(r.out, want, want.source);
});

test("lessons are ordered by unit and number, and duplicate ids fail", (t) => {
  const dir = writeApp(t, [
    { name: "second.json", lesson: plainLesson({ id: "u4-2", title: { zh: "第二课", en: "The second" } }) },
    { name: "first.json", lesson: plainLesson({ id: "u4-1" }) },
  ]);
  let r = run(dir);
  assert.equal(r.code, 0, r.out);
  const course = courseOf(dir);
  assert.deepEqual(course.units, [{ lessons: ["u4-1", "u4-2"], unit: 4 }]);
  assert.deepEqual(course.lessons.map((l) => l.id), ["u4-1", "u4-2"]);
  assert.ok(r.out.indexOf("u4-1") < r.out.indexOf("u4-2"), "the report follows the course order");

  const dup = writeApp(t, [
    { name: "a.json", lesson: plainLesson({ id: "u4-1" }) },
    { name: "b.json", lesson: plainLesson({ id: "u4-1" }) },
  ]);
  r = run(dup);
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/b\.json: u4-1: id: "u4-1" is already used by course\/a\.json/);
});

test("missing and broken inputs are reported, never written", (t) => {
  const noCourse = tempDir(t);
  mkdirSync(join(noCourse, "src"));
  writeFileSync(join(noCourse, "src", "scenes.js"), SCENES);
  let r = run(noCourse);
  assert.equal(r.code, 1);
  assert.match(r.out, /course: -: course: no course\/ folder/);

  const empty = writeApp(t, []);
  r = run(empty);
  assert.equal(r.code, 1);
  assert.match(r.out, /course: -: course: no lesson JSON files/);

  const noScenes = writeApp(t, [plainLesson()], { scenes: "" });
  writeFileSync(join(noScenes, "src", "scenes.js"), "var Nope = 1;");
  r = run(noScenes);
  assert.equal(r.code, 1);
  assert.match(r.out, /src\/scenes\.js: -: scene: does not define a Scenes object/);
  assert.equal(existsSync(join(noScenes, "src", "course-data.js")), false);

  const throwScenes = writeApp(t, [plainLesson()], { scenes: "throw new Error('boom');" });
  r = run(throwScenes);
  assert.equal(r.code, 1);
  assert.match(r.out, /src\/scenes\.js: -: scene: does not run: boom/);

  const badJson = writeApp(t, [{ name: "broken.json", text: "{ not json" }]);
  r = run(badJson);
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/broken\.json: -: json:/);

  const badIds = writeApp(t, [plainLesson()], { ids: "{ nope" });
  r = run(badIds);
  assert.equal(r.code, 1);
  assert.match(r.out, /course\/ids\.json: -: ids: is not valid JSON/);
});

test("usage errors exit 2", (t) => {
  const dir = writeApp(t, [plainLesson()]);
  assert.equal(run().code, 2);
  assert.equal(run(dir, "--now").code, 2);
  assert.equal(run(dir, dir).code, 2);
});

test("an order drill must fit the build screen: 7 words and 36 characters, or a phrase of its line that does", (t) => {
  /* 8 words on a line with no phrase: refused */
  const long = plainLesson({ drill: [{ type: "order", line: 0 }, { type: "listen", word: "card" }] });
  long.lines[0].en = "Hi there, what can I get for you today?";
  let r = run(writeApp(t, [long]));
  assert.equal(r.code, 1);
  assert.match(r.out, /drill\[0\]: order is too long for the build screen/);
  /* the same length on a line whose phrase fits: asked by the phrase, so it passes */
  const own = plainLesson({ drill: [{ type: "order", line: 1 }, { type: "listen", word: "card" }] });
  own.lines[1].en = "Can I get a medium latte to go, please?";
  own.phrases = [{ en: "Can I get a medium latte?", zh: "请给我一杯中杯拿铁。", line: 1 }, { en: "Can I pay by card?", zh: "可以刷卡吗？", line: 3 }];
  r = run(writeApp(t, [own]));
  assert.equal(r.code, 0, r.out);
});

/* ---------- unit 0: the Chinese course's pinyin first step ---------- */

test("a lesson of unit 0 passes like any other, and unit 7 is still no unit", (t) => {
  const zero = plainLesson({ id: "u0-1", unit: 0 });
  const dir = writeApp(t, [zero]);
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(courseOf(dir).units, [{ lessons: ["u0-1"], unit: 0 }], "unit 0 keeps its own group, before unit 1");
  assert.deepEqual(courseOf(dir).lessons.map((l) => l.id), ["u0-1"]);

  const seven = run(writeApp(t, [plainLesson({ id: "u7-1", unit: 7 })]));
  assert.equal(seven.code, 1);
  assert.match(seven.out, /u7-1: id: "u7-1" is not u<unit>-<n> with unit 0-6/);
  assert.match(seven.out, /u7-1: unit: must be an integer 0-6/);
  const mixed = run(writeApp(t, [plainLesson({ id: "u0-1", unit: 7 })]));
  assert.match(mixed.out, /the id says unit 0 but "unit" is 7/);
});
