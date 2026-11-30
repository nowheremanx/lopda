// sdk/lo-learn.js: the release bookkeeping, its framework block, and the rules and screens in node:vm.
// The screens are drawn on a fake canvas; only their targets and a few pixels are compared, never a whole buffer.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON, tool, copyApp } from "./helpers.mjs";
import { LIBL, LIBL_VERSION, LIBL_BLOCK, appText, build, fontBlock, sha } from "../tools/lo-game-lib.mjs";

const SRC = readFileSync(join(ROOT, "sdk", "lo-learn.js"), "utf8");
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));

test("the current lo-learn.js is a released version", () => {
  const versions = readJSON("sdk/lo-learn.versions.json");
  assert.equal(LIBL_VERSION, "0.1.1");
  assert.match(LIBL_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(versions[LIBL_VERSION], sha(LIBL), "bump VERSION and add the new hash to sdk/lo-learn.versions.json");
  assert.match(LIBL, new RegExp("lo-learn\\.js " + LIBL_VERSION.replace(/\./g, "\\.")), "header comment names the version");
  assert.match(LIBL, /var LoLearn = \(function \(\) \{/);
  assert.doesNotMatch(LIBL, /<\/script/i);
  assert.doesNotMatch(LIBL.replace(/\/\*[\s\S]*?\*\//g, ""), /\.drawImage\(/, "putImageData only (Safari swaps red and blue)");
  const code = LIBL.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  assert.doesNotMatch(code, /\b(?:let|const|class)\s+[\w$]/, "ES5 only");
  assert.doesNotMatch(code, /=>/, "ES5 only");
});

/* a context with the library in it; each screen gets its own, like a fresh page */
function context(dpr) {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary") });
  ctx.window = ctx;
  ctx.devicePixelRatio = dpr === undefined ? 2 : dpr;
  vm.runInContext(SRC, ctx, { filename: "sdk/lo-learn.js" });
  return ctx.LoLearn;
}
const L = context();
const plain = (v) => JSON.parse(JSON.stringify(v));
/* values made inside the vm have that realm's Array prototype, which a strict deepEqual refuses: copy them out */
const arr = (v) => Array.from(v);

/* a canvas 331 x 359 gives a 165 x 179 LCD at 2x; 334 x 722 gives 167 x 361 */
function surface(w, h, dpr = 2) {
  const api = context(dpr);
  let image = null;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData(img) { image = img; }
    })
  };
  const ui = api.ui.create(canvas, { font: FONT });
  ui.fit();
  /* tone 0 is ink, 3 paper: the library's order (ink, dark, mid, paper) */
  const tones = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  const tone = (x, y) => {
    const q = (Math.floor(y) * ui.u * image.width + Math.floor(x) * ui.u) * 4;
    for (let i = 0; i < 4; i++) if (image.data[q] === tones[i][0] && image.data[q + 1] === tones[i][1] && image.data[q + 2] === tones[i][2]) return i;
    return -1;
  };
  const palette = () => {
    const seen = new Set();
    for (let q = 0; q < image.data.length; q += 4) seen.add(image.data[q] + "," + image.data[q + 1] + "," + image.data[q + 2]);
    return [...seen].sort();
  };
  return { L: api, ui, canvas, tone, palette };
}

const T = {
  next: "NEXT", check: "CHECK", hearWord: "HEAR", askMatch: "MATCH", askBuild: "BUILD", askSeq: "SEQ",
  askMeaning: "MEANING", newWord: "NEW", start: "START",
  quitQ: "QUIT?", quitSub: "SURE?", stay: "STAY", quit: "QUIT"
};
const PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96).fill(3).map((v, i) => (Math.floor(i / 160) === 48 ? 1 : 3)) };
const FOUR = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];

/* ---------- srs ---------- */

test("srs: dayKey is the local day, and addDays is calendar arithmetic across month ends and DST", () => {
  assert.equal(L.srs.dayKey(new Date(2026, 2, 8, 0, 30)), "2026-03-08", "local, never the UTC day");
  assert.equal(L.srs.dayKey(new Date(2026, 10, 30, 23, 59)), "2026-11-30");
  assert.equal(L.srs.dayKey(null), "");
  assert.equal(L.srs.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(L.srs.addDays("2024-02-28", 1), "2024-02-29", "a leap year");
  assert.equal(L.srs.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(L.srs.addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(L.srs.addDays("bad", 1), "");
  /* 500 days by the local calendar must equal the same days by a UTC date: 86,400,000 ms would not */
  const civil = (day, n) => {
    const [y, m, d] = day.split("-").map(Number), z = new Date(Date.UTC(y, m - 1, d + n));
    return z.getUTCFullYear() + "-" + String(z.getUTCMonth() + 1).padStart(2, "0") + "-" + String(z.getUTCDate()).padStart(2, "0");
  };
  for (let i = -400; i <= 500; i++) assert.equal(L.srs.addDays("2025-11-30", i), civil("2025-11-30", i), "day " + i);
});

test("srs: read keeps only [box, day] entries and clamps the box; junk keys and days are dropped", () => {
  const got = L.srs.read({ boxes: {
    a: [2, "2026-01-01"], b: [9, "2026-01-02"], c: [1, "2026-13-01"], d: "no", e: [1.7, "2026-01-03"], f: [-3, "2026-01-04"]
  }, days: { last: "2026-01-05", streak: 4 } });
  assert.deepEqual(plain(got.boxes), { a: [2, "2026-01-01"], b: [5, "2026-01-02"], e: [1, "2026-01-03"], f: [0, "2026-01-04"] });
  assert.deepEqual(plain(got.days), { last: "2026-01-05", streak: 4 });
  /* a bare boxes map (an older save) is read as boxes; a streak without a day resets */
  assert.deepEqual(plain(L.srs.read({ a: [1, "2026-01-01"] }).boxes), { a: [1, "2026-01-01"] });
  assert.deepEqual(plain(L.srs.read({ days: { last: "junk", streak: 9 } }).days), { last: "", streak: 0 });
  assert.deepEqual(plain(L.srs.read(null)), { boxes: {}, days: { last: "", streak: 0 } });
});

test("srs: dueList asks the started keys oldest first, then the new ones in course order, at most 8 a day", () => {
  const boxes = { a: [1, "2026-03-01"], b: [3, "2026-02-20"], c: [2, "2026-04-01"], d: [0, "2026-03-05"] };
  const got = L.srs.dueList(boxes, "2026-03-05", ["d", "e", "f", "a", "b", "c"], 0, 2);
  assert.deepEqual(plain(got.due), ["b", "a"], "oldest due day first, the future one waits");
  assert.deepEqual(plain(got.fresh), ["d", "e"], "box 0 and never seen count as new, in course order, capped");
  assert.deepEqual(plain(L.srs.dueList(boxes, "2026-03-05", ["d", "e"], 2, 2).fresh), [], "two answered today leave none");
  assert.deepEqual(plain(L.srs.dueList({}, "2026-03-05", ["a", "b"], 0).fresh), ["a", "b"], "8 a day by default");
  const many = Array.from({ length: 12 }, (_, i) => "x" + i);
  assert.equal(L.srs.dueList({}, "2026-03-05", many, 0).fresh.length, 8);
  assert.deepEqual(plain(L.srs.dueList({}, "2026-03-05", ["a", "a", "b"], 0, 3).fresh), ["a", "b"], "a repeated id never appears twice");
  assert.deepEqual(plain(L.srs.dueList(boxes, "", ["d"], 0, 3).due), [], "no day, nothing is due");
});

test("srs: a right answer moves one box on and waits its box's days, a miss goes back to the first", () => {
  assert.deepEqual(plain(L.srs.applyAnswer(null, true, "2026-03-05")), [1, "2026-03-06"]);
  assert.deepEqual(plain(L.srs.applyAnswer([1, "2026-03-05"], true, "2026-03-05")), [2, "2026-03-07"]);
  assert.deepEqual(plain(L.srs.applyAnswer([4, "2026-03-05"], true, "2026-03-05")), [5, "2026-03-21"], "box 5 waits 16 days");
  assert.deepEqual(plain(L.srs.applyAnswer([5, "2026-03-05"], true, "2026-03-05")), [5, "2026-03-21"], "and stays there");
  assert.deepEqual(plain(L.srs.applyAnswer([5, "2026-03-05"], false, "2026-03-05")), [1, "2026-03-06"]);
  assert.deepEqual(plain(L.srs.applyAnswer("junk", true, "2026-03-05")), [1, "2026-03-06"]);
});

test("srs: the streak continues yesterday, stays on the same day and starts over after a missed day", () => {
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-04", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 4 });
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-05", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 3 });
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-02", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 1 });
  assert.deepEqual(plain(L.srs.streakAfter(null, "2026-03-05")), { last: "2026-03-05", streak: 1 });
  assert.equal(L.srs.liveStreak({ last: "2026-03-05", streak: 3 }, "2026-03-05"), 3);
  assert.equal(L.srs.liveStreak({ last: "2026-03-04", streak: 3 }, "2026-03-05"), 3, "yesterday's run is still alive today");
  assert.equal(L.srs.liveStreak({ last: "2026-03-03", streak: 3 }, "2026-03-05"), 0, "a missed day ends it");
  assert.equal(L.srs.liveStreak({ last: "", streak: 3 }, "2026-03-05"), 0);
});

/* ---------- progress ---------- */

test("progress: next offers the first lesson not done, and only it or a done one opens", () => {
  const order = ["u4-1", "u4-2", "u4-3", "u4-4"];
  assert.equal(L.progress.next(order, []), "u4-1");
  assert.equal(L.progress.next(order, ["u4-1"]), "u4-2");
  assert.equal(L.progress.next(order, order), "", "every lesson done offers none");
  assert.equal(L.progress.open(order, ["u4-1"], "u4-1"), true, "a done lesson opens again");
  assert.equal(L.progress.open(order, ["u4-1"], "u4-2"), true);
  assert.equal(L.progress.open(order, ["u4-1"], "u4-3"), false);
  assert.equal(L.progress.open(order, [], "nope"), false);
  assert.equal(L.progress.GOAL, 1);
  assert.equal(L.progress.LOG, 14);
});

test("progress: a finished lesson is marked once, counts today's goal and logs the day", () => {
  let p = L.progress.readProgress({});
  p = L.progress.finishLesson(p, "u4-1", "2026-03-01");
  assert.deepEqual(plain(p), { les: ["u4-1"], goal: { day: "2026-03-01", n: 1 }, log: ["2026-03-01"] });
  p = L.progress.finishLesson(p, "u4-1", "2026-03-01");
  assert.deepEqual(plain(p.les), ["u4-1"], "a lesson taken again is not added twice");
  assert.equal(p.goal.n, 2, "but it counts for today's goal");
  assert.equal(L.progress.goalToday(p.goal, "2026-03-02"), 0, "the goal starts over the next day");
  p = L.progress.finishLesson(p, "u4-2", "2026-03-02");
  assert.deepEqual(plain(p.log), ["2026-03-01", "2026-03-02"]);
  assert.deepEqual(plain(L.progress.week(p.log, "2026-03-02")), [false, false, false, false, false, true, true]);
  /* the log keeps 14 days, newest last, without repeats */
  let log = [];
  for (let i = 0; i < 20; i++) log = L.progress.logDay(log, L.srs.addDays("2026-01-01", i));
  assert.equal(log.length, 14);
  assert.equal(log[13], L.srs.addDays("2026-01-01", 19));
  assert.equal(L.progress.logDay(log, log[13]).length, 14, "the same day twice is one day");
});

test("progress: readProgress drops junk and keeps the last 14 logged days", () => {
  const log = Array.from({ length: 20 }, (_, i) => L.srs.addDays("2026-01-01", i));
  const got = L.progress.readProgress({
    les: ["u4-2", "u4-1", "u4-1", 7, "", null],
    goal: { day: "2026-03-01", n: 2 },
    log: log.concat(["junk", 4])
  });
  assert.deepEqual(plain(got.les), ["u4-1", "u4-2"]);
  assert.deepEqual(plain(got.goal), { day: "2026-03-01", n: 2 });
  assert.equal(got.log.length, 14);
  assert.deepEqual(plain(L.progress.readProgress({ goal: { day: "bad", n: -1 }, log: "no", les: "no" })), { les: [], goal: { day: "", n: 0 }, log: [] });
});

/* ---------- ex ---------- */

test("ex: a seeded rng repeats exactly, and shuffle only reorders", () => {
  const a = L.ex.rng(42), b = L.ex.rng(42), c = L.ex.rng(43);
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [c(), c(), c()]);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
  const list = ["a", "b", "c", "d", "e"];
  const one = L.ex.shuffle(list.slice(), L.ex.rng(7)), two = L.ex.shuffle(list.slice(), L.ex.rng(7));
  assert.deepEqual(one, two, "the same seed gives the same order");
  assert.deepEqual(one.slice().sort(), list.slice().sort(), "nothing is added or lost");
});

test("ex: a type is registered, made and checked, and an unknown type is loud", () => {
  L.ex.register("test-pick", {
    scored: true,
    make: (ctx, target) => ({ type: "test-pick", target, options: [target, target + "x"], answer: 0 }),
    check: (ex, i) => ({ ok: i === ex.answer, answer: ex.options[ex.answer] })
  });
  L.ex.register("test-intro", { scored: false, make: (ctx, t) => ({ type: "test-intro", t }), check: () => ({ ok: true, answer: "" }) });
  const ex = L.ex.make("test-pick", {}, "a");
  assert.equal(L.ex.check(ex, 0).ok, true);
  assert.equal(L.ex.check(ex, 1).ok, false);
  assert.equal(L.ex.check(ex, 1).answer, "a");
  assert.equal(L.ex.scored(ex), true);
  assert.equal(L.ex.scored(L.ex.make("test-intro", {}, 1)), false);
  assert.throws(() => L.ex.make("nope", {}, 1), /no type "nope"/);
  assert.throws(() => L.ex.check({ type: "nope" }, 1), /no type "nope"/);
  assert.throws(() => L.ex.register("", {}), /type name/);
  assert.throws(() => L.ex.register("bad", { make() {} }), /needs make and check/);
  assert.equal(L.ex.scored({ type: "nope" }), false, "an unknown type is simply not scored");
});

/* ---------- wrap ---------- */

const ui = surface(331, 359).ui;
const JOINED = (lines, sep = " ") => arr(lines).join(sep);
const LINES = (lines) => arr(lines);

test("wrap: English breaks at spaces, a long word breaks by letters, Chinese by character", () => {
  const one = "hi there";
  assert.deepEqual(LINES(ui.wrap(one, 1000)), [one], "one line when it fits");
  const w = ui.measure("hello world", 1) - 10;
  const two = LINES(ui.wrap("hello world again", w));
  assert.ok(two.length >= 2);
  assert.equal(JOINED(two), "hello world again", "no word is lost or split");
  assert.ok(two.every((l) => ui.measure(l, 1) <= w));
  const long = LINES(ui.wrap("abcdefghijkl", ui.measure("abc", 1)));
  assert.ok(long.length >= 3, JSON.stringify(long));
  assert.equal(long.join(""), "abcdefghijkl");
  assert.deepEqual(LINES(ui.wrap("咖啡店点单", ui.measure("咖啡", 1))), ["咖啡", "店点", "单"]);
  assert.deepEqual(LINES(ui.wrap("", 100)), []);
  assert.deepEqual(LINES(ui.wrap("a\nb", 100)), ["a", "b"], "a newline starts a line");
});

test("wrap: a closing mark never starts a line", () => {
  const text = "你好，世界。今天天气很好，我们去公园散步吧。";
  for (const w of [ui.measure("你好，", 1), ui.measure("你好，世", 1), ui.measure("你好，世界。今", 1)]) {
    const lines = LINES(ui.wrap(text, w));
    assert.equal(lines.join(""), text, "nothing lost");
    lines.slice(1).forEach((l) => assert.doesNotMatch(l[0], /[，。！？]/, JSON.stringify(lines)));
    /* and the same for a sentence with a long Latin word in it */
    const mixed = LINES(ui.wrap("I want a cappuccino，please.", w));
    assert.equal(mixed.join(" ").replace(/ /g, ""), "Iwantacappuccino，please.");
    mixed.slice(1).forEach((l) => assert.doesNotMatch(l[0], /[，。！？]/, JSON.stringify(mixed)));
  }
});

/* ---------- the screens ---------- */

/* every target must be wholly on the screen: a tap and the d-pad reach the same box */
function checkTargets(name, s, got) {
  assert.ok(Array.isArray(got) && got.length > 0, name + ": targets");
  for (const t of got) {
    assert.equal(typeof t.id, "string", name + ": an id");
    for (const k of ["x", "y", "w", "h"]) assert.equal(typeof t.r[k], "number", name + " " + t.id + ": " + k);
    assert.ok(t.r.x >= 0 && t.r.y >= 0 && t.r.x + t.r.w <= s.ui.W && t.r.y + t.r.h <= s.ui.H,
      name + ": " + t.id + " is off the " + s.ui.W + "x" + s.ui.H + " screen: " + JSON.stringify(t.r));
    assert.ok(t.r.w > 0 && t.r.h > 0, name + ": " + t.id + " is empty");
  }
  assert.ok(s.palette().every((c) => FOUR.includes(c)), name + ": the four tones only: " + s.palette().join(" "));
}
const ids = (list) => Array.from(list).map((t) => t.id).sort();

function screen(size, name, fn) {
  const s = surface(size[0], size[1]);
  const got = fn(s.ui, s.L);
  s.ui.present();
  checkTargets(name + " " + s.ui.W + "x" + s.ui.H, s, got);
  return { s, got };
}
const SIZES = [[331, 359], [334, 722]];

const MODELS = {
  intro: () => ({ ex: { big: "medium", small: "中杯" }, total: 8, done: 2 }),
  pick: () => ({ ex: { ask: "askMeaning", big: "Hi, what can I get you?", options: [{ text: "你好" }, { text: "谢谢" }, { text: "再见" }, { text: "多少钱" }], answer: 0 }, total: 8, done: 2 }),
  match: () => ({ ex: { left: [{ text: "latte", key: 0 }, { text: "card", key: 1 }, { text: "tip", key: 2 }, { text: "check", key: 3 }],
    right: [{ text: "拿铁", key: 0 }, { text: "卡", key: 1 }, { text: "小费", key: 2 }, { text: "账单", key: 3 }] }, total: 8, done: 2 }),
  build: () => ({ ex: { tiles: ["Can", "I", "get", "a", "latte", "please"], seq: ["Can", "I", "get", "a", "latte", "please"], zh: "请给我一杯拿铁", en: "A latte, please" }, placed: [], total: 8, done: 2 }),
  buildPlaced: () => ({ ex: { tiles: ["Can", "I", "get", "a", "latte", "please"], seq: ["Can", "I", "get", "a", "latte", "please"], zh: "请给我一杯拿铁", en: "A latte, please" }, placed: [0, 1, 2, 3], total: 8, done: 2 }),
  done: () => ({ end: { title: "GOOD", sub: "4 phrases", stats: [["A", "1"], ["B", "2"], ["C", "3"]], week: [true, false, true, true, false, true, true], weekLabels: ["M", "T", "W", "T", "F", "S", "S"], goal: "goal" } }),
  scene: () => ({ pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?", zh: "你好，想要点什么？" }, voice: true, total: 8, done: 2 }),
  sceneChoices: () => ({ pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?", zh: "你好" }, voice: true,
    choices: [{ text: "Can I get a medium latte, please?" }, { text: "I want big cold coffee." }, { text: "Hello." }], total: 8, done: 2 }),
  reply: () => ({ line: { name: "Clerk", en: "For here or to go?", zh: "在这儿吃还是带走？" },
    choices: [{ text: "For here, please." }, { text: "To go, please." }, { text: "Yes." }], voice: true, total: 8, done: 2 }),
  fill: () => ({ parts: ["Can I get a ", null, " latte, please?"], tiles: ["medium", "large", "small", "iced"], filled: [], ask: "Which word?", total: 8, done: 2 }),
  fillFilled: () => ({ parts: ["Can I get a ", null, " latte, please?"], tiles: ["medium", "large", "small", "iced"], filled: [0], total: 8, done: 2 })
};
const VIEWS = {
  intro: ["quit", "hear", "next"],
  pick: ["quit", "opt0", "opt1", "opt2", "opt3"],
  match: ["quit", "L0", "L1", "L2", "L3", "R0", "R1", "R2", "R3"],
  build: ["quit", "tile0", "tile1", "tile2", "tile3", "tile4", "tile5"],
  buildPlaced: ["quit", "slot0", "slot1", "slot2", "slot3", "tile4", "tile5", "check"],
  done: ["next"],
  scene: ["quit", "next", "hear"],
  sceneChoices: ["quit", "hear", "opt0", "opt1", "opt2"],
  reply: ["quit", "hear", "opt0", "opt1", "opt2"],
  fill: ["quit", "gap0", "tile0", "tile1", "tile2", "tile3"],
  fillFilled: ["quit", "gap0", "tile1", "tile2", "tile3", "check"]
};

const CASES = [
  ["intro", "intro", "intro"], ["pick", "pick", "pick"], ["match", "match", "match"],
  ["build", "build", "build"], ["build placed", "build", "buildPlaced"], ["done", "done", "done"],
  ["scene", "scene", "scene"], ["scene choices", "scene", "sceneChoices"], ["reply", "reply", "reply"],
  ["fill", "fill", "fill"], ["fill filled", "fill", "fillFilled"]
];
for (const [name, view, model] of CASES) {
  test("view " + name + ": the expected targets, wholly on a short and a tall screen", () => {
    for (const size of SIZES) {
      const { got } = screen(size, name, (ui2, api) => api.views[view](ui2, MODELS[model](), T));
      assert.deepEqual(ids(got), VIEWS[model].slice().sort(), name + " " + size.join("x"));
    }
  });
}

test("pick with long answers: one column of two-line keys, the keys' text not cut to one line", () => {
  const model = { ex: { ask: "askMeaning", big: "", options: [
    { text: "Here you go." }, { text: "Can I get a medium latte, please?" }, { text: "Can I pay by card?" }, { text: "For here or to go?" }
  ], answer: 1 }, total: 8, done: 2 };
  for (const size of SIZES) {
    const { s, got } = screen(size, "pick long", (ui2, api) => api.views.pick(ui2, model, T));
    assert.equal(got.length, 5, "the quit key and four answers");
    const opts = got.filter((t) => t.id.startsWith("opt"));
    assert.ok(opts.every((t) => t.r.x === opts[0].r.x && t.r.w === opts[0].r.w), "one column");
    for (let i = 1; i < opts.length; i++) assert.ok(opts[i].r.y >= opts[i - 1].r.y + opts[i - 1].r.h, "stacked, never overlapping");
    /* every answer's text fits in two lines inside its key: the second line is drawn */
    const long = opts[1];
    assert.ok(long.r.h >= 26, "a key tall enough for two lines");
    const inkRows = new Set();
    for (let y = long.r.y + 2; y < long.r.y + long.r.h - 2; y++) for (let x = long.r.x + 3; x < long.r.x + long.r.w - 3; x++) if (s.tone(x, y) === 0) inkRows.add(y);
    assert.ok(inkRows.size >= 8, "the wrapped text is drawn");
  }
});

test("scene: the picture is cropped from the middle, the speech box holds the name and the line", () => {
  for (const size of SIZES) {
    const { s, got } = screen(size, "scene", (ui2, api) => api.views.scene(ui2, MODELS.scene(), T));
    const box = got.find((t) => t.id === "next").r;
    assert.equal(s.tone(box.x + 2, box.y + 3), 0, "the name sits on an ink strip");
    assert.equal(s.tone(box.x + box.w - 4, box.y + box.h - 4), 3, "the lines sit on paper");
    /* the one dark row of the picture survives the middle crop */
    const dark = [];
    for (let y = 0; y < box.y - 1; y++) if (s.tone(3, y) === 1) dark.push(y);
    assert.equal(dark.length, 1, "exactly the picture's mid row is dark: " + JSON.stringify(dark));
    assert.ok(dark[0] > 28, "under the top bar");
  }
});

test("scene with choices: the picture gives up the room, and the keys take the Chinese line's place", () => {
  const short = surface(331, 359);
  const without = short.L.views.scene(short.ui, MODELS.scene(), T);
  short.ui.present();
  const withKeys = surface(331, 359);
  const got = withKeys.L.views.scene(withKeys.ui, MODELS.sceneChoices(), T);
  withKeys.ui.present();
  const boxNo = without.find((t) => t.id === "next").r;
  const boxYes = got.find((t) => t.id === "hear").r;
  assert.ok(boxYes.y < boxNo.y, "the keys pushed the speech box up, so the picture is shorter");
  assert.equal(got.filter((t) => t.id.startsWith("opt")).length, 3);
  assert.ok(!got.some((t) => t.id === "next"), "a scene waiting for an answer has no tap-to-go-on");
  checkTargets("scene choices", withKeys, withKeys.L.views.scene(withKeys.ui, MODELS.sceneChoices(), T));
});

test("fill: two gaps are two blanks, and both are targets", () => {
  const s = surface(331, 359);
  const got = s.L.views.fill(s.ui, { parts: ["I want a ", null, " and an ", null, "."], tiles: ["tea", "coffee", "iced", "large"], filled: [null, null] }, T);
  s.ui.present();
  checkTargets("fill two gaps", s, got);
  assert.ok(got.some((t) => t.id === "gap0") && got.some((t) => t.id === "gap1"));
  const g0 = got.find((t) => t.id === "gap0").r, g1 = got.find((t) => t.id === "gap1").r;
  assert.ok(g1.y > g0.y || g1.x > g0.x, "the second blank follows the first");
});

test("fill: the gaps are the sentence's blanks and a placed tile fills one", () => {
  const s = surface(331, 359);
  const got = s.L.views.fill(s.ui, MODELS.fill(), T);
  s.ui.present();
  const gap = got.find((t) => t.id === "gap0").r;
  const filled = surface(331, 359);
  filled.L.views.fill(filled.ui, MODELS.fillFilled(), T);
  filled.ui.present();
  /* the blank is a ruled line: ink somewhere along its bottom, and the placed word above it */
  assert.equal(s.tone(gap.x, gap.y + 14), 0, "the rule");
  let ink = 0;
  for (let y = gap.y; y < gap.y + 13; y++) for (let x = gap.x; x < gap.x + gap.w - 4; x++) if (filled.tone(x, y) === 0) ink++;
  assert.ok(ink > 8, "the chosen word is drawn in the blank: " + ink);
});

test("the answer bar and the quit box take every target away while they show", () => {
  const pick = MODELS.pick();
  const s1 = surface(331, 359);
  const fb = s1.L.views.pick(s1.ui, Object.assign({}, pick, { phase: "fb", fb: { ok: true, title: "RIGHT", line: "yes" } }), T);
  s1.ui.present();
  assert.deepEqual(ids(fb), ["next"]);
  assert.equal(s1.tone(2, s1.ui.H - 2), 0, "the bar covers the bottom in ink");
  checkTargets("fb", s1, fb);
  const s2 = surface(331, 359);
  const dlg = s2.L.views.scene(s2.ui, Object.assign({}, MODELS.scene(), { dialog: true }), T);
  s2.ui.present();
  assert.deepEqual(ids(dlg), ["dlg0", "dlg1"]);
  checkTargets("dialog", s2, dlg);
});

test("path: the road scrolls, only a stone wholly on the road is a target, and the review key lights up", () => {
  const path = { tabs: [{ id: "t1", label: "UNIT 1", on: true }, { id: "t2", label: "UNIT 2", dot: true }], foot: "goal 0/1 · 3 days",
    review: { n: 2, label: "REVIEW" }, units: [
      { name: "UNIT 1", lessons: [{ n: 1, label: "1", state: "done" }, { n: 2, label: "2", state: "now" }, { n: 3, label: "3", state: "open" }, { n: 4, label: "4", state: "lock" }] },
      { name: "UNIT 2", lessons: [{ n: 5, label: "5", state: "lock" }] }
    ] };
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const first = s.L.views.path(s.ui, { path, scroll: 0, blink: true, total: 8, done: 2 }, T);
    s.ui.present();
    checkTargets("path", s, first.targets);
    for (const t of first.targets) {
      if (!t.id.startsWith("n")) continue;
      assert.ok(t.r.y >= 24 && t.r.y + t.r.h <= s.ui.H - 24, "a stone on the road: " + t.id);
    }
    assert.ok(first.targets.some((t) => t.id === "n2"), "the current stone");
    if (s.ui.H < 250) assert.ok(!first.targets.some((t) => t.id === "n5"), "a stone below the fold is not a target");
    /* scrolled to the bottom the last stone is reachable */
    const last = s.L.views.path(s.ui, { path, scroll: first.height - first.view, blink: false, total: 8, done: 2 }, T);
    s.ui.present();
    checkTargets("path scrolled", s, last.targets);
    assert.ok(last.targets.some((t) => t.id === "n5"), "the last stone when scrolled to");
    /* nothing due: the review key is drawn faint and is not a target */
    const none = s.L.views.path(s.ui, { path: Object.assign({}, path, { review: { n: 0, label: "REVIEW" } }), scroll: 0 }, T);
    assert.ok(!none.targets.some((t) => t.id === "review"));
    checkTargets("path no review", s, none.targets);
  }
});

test("path: the dotted road stays drawn while a finger scrolls by fractions of a pixel (0.1.1)", () => {
  const path = { tabs: [{ id: "t1", label: "UNIT 1", on: true }], foot: "", review: { n: 0, label: "REVIEW" }, units: [
    { name: "UNIT 1", lessons: [1, 2, 3, 4, 5, 6].map((n) => ({ n, label: String(n), state: n < 3 ? "done" : n === 3 ? "now" : "lock" })) }] };
  const s = surface(331, 359);
  /* the road's dots are the only dark pixels between the stones' columns; count dark pixels on the whole road band */
  const dark = (scroll) => {
    s.L.views.path(s.ui, { path, scroll, blink: false }, T);
    s.ui.present();
    let n = 0;
    for (let y = 30; y < s.ui.H - 30; y++) for (let x = 0; x < s.ui.W; x++) if (s.tone(x, y) === 1) n++;
    return n;
  };
  const whole = dark(10);
  for (const f of [10.25, 10.5, 10.75]) assert.ok(whole > 0 && dark(f) >= whole / 2, "road dots at scroll " + f + ": " + dark(f) + " vs " + whole);
});

test("a bare model still draws: no picture, no line and no choices", () => {
  for (const size of SIZES) {
    for (const name of ["scene", "reply", "fill", "build", "pick", "match", "intro", "done"]) {
      const s = surface(size[0], size[1]);
      let got;
      assert.doesNotThrow(() => { got = s.L.views[name](s.ui, {}, T); }, name);
      s.ui.present();
      checkTargets(name + " bare", s, got);
    }
  }
});

test("ui.create takes its letters from LoTitle.fontData(), as the app's two blocks hand them in", () => {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  vm.runInContext(readFileSync(join(ROOT, "sdk", "lo-title.js"), "utf8"), ctx, { filename: "sdk/lo-title.js" });
  ctx.LoTitle.font(FONT);
  vm.runInContext(SRC, ctx, { filename: "sdk/lo-learn.js" });
  const make = () => {
    const canvas = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 331, height: 359 }),
      getContext: () => ({ createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), putImageData() {} }) };
    return ctx.LoLearn.ui.create(canvas, {});
  };
  const fromTitle = make(), withFont = surface(331, 359).ui;
  fromTitle.fit();
  assert.ok(fromTitle.W > 0);
  assert.equal(fromTitle.measure("hello world", 1), withFont.measure("hello world", 1), "the same letters");
  assert.ok(fromTitle.measure("你", 1) > 8, "a real full-width advance, not the 6 px blank fallback");
});

/* ---------- the framework block ---------- */

/* the counter template with an empty lo-learn block in front of its script (and the title block that fonts it) */
function withLearn(t, title = true) {
  const dir = copyApp(t, "sdk/template", "my-app");
  const file = join(dir, "index.html");
  const extra = `<script data-lo-learn="0.1.0"></script>\n` + (title ? `<script data-lo-title="0.1.1"></script>\n` : "");
  writeFileSync(file, readFileSync(file, "utf8").replace("<script>", extra + "<script>"));
  return { dir, file };
}

test("an empty lo-learn block fails the checker; the tool fills it, and the app passes", (t) => {
  const { dir, file } = withLearn(t);
  assert.match(tool("check-app.mjs", dir).out, /the lo-learn block is empty/);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /lo-learn \d+\.\d+\.\d+/);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-learn="${LIBL_VERSION}">\n${LIBL}</script>`));
  assert.ok(html.includes("<script data-lo-font=\"lopix12\">"), "the title block's font follows");
  assert.equal(build(html, dir), html, "idempotent");
  const c = tool("check-app.mjs", dir);
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, new RegExp(`lo-learn ${LIBL_VERSION.replace(/\./g, "\\.")} verified`));
  assert.match(c.out, /lo-font verified \(\d+ glyphs\)/);
  /* the framework copy is never scanned as the app's own code, and its words are not in the font subset */
  assert.ok(!appText(html).includes("var LoLearn"), "appText drops the block");
  assert.ok(html.includes("）"), "the copy itself carries punctuation");
  assert.ok(!appText(html).includes("）"), "but the font subset is not built from it");
  /* an edited copy is rejected */
  writeFileSync(file, html.replace(LIBL_BLOCK, (m) => m.replace("</script>", "/* mine */\n</script>")));
  assert.match(tool("check-app.mjs", dir).out, /the lo-learn copy differs from every released version/);
});

test("lo-learn without a lo-title block is filled, gets no font block, and the checker fails it", (t) => {
  const { dir, file } = withLearn(t, false);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-learn="${LIBL_VERSION}">\n${LIBL}</script>`));
  assert.ok(!html.includes("data-lo-font"), "the letters come from lo-title");
  /* every letter would be blank without the font block, so this is an error, not advice */
  const c = tool("check-app.mjs", dir);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /the lo-learn block needs a data-lo-title block for its font/);
});

test("lo-learn does not move the font block: it still follows the later of lo-game and lo-title", () => {
  const html = '<body>\n<script data-lo-learn="0.1.0"></script>\n<script data-lo-game="9.9.9"></script>\n'
    + '<script data-lo-title="9.9.9"></script>\n<script>var a = 1;</script>\n</body>';
  const out = build(html);
  assert.equal((out.match(/data-lo-font=/g) || []).length, 1);
  const fontAt = out.search(/<script data-lo-font="/);
  assert.ok(fontAt > out.search(/<script data-lo-title="/), "after lo-title");
  assert.ok(fontAt > out.search(/<script data-lo-game="/), "and after lo-game");
  assert.equal(build(out), out, "idempotent");
  /* an app that only asks for lo-learn is built too */
  assert.ok(build('<script data-lo-learn="0.1.0"></script>').includes(`data-lo-learn="${LIBL_VERSION}"`));
});


/* ---------- round 1 fixes ---------- */

test("pick: a long answer list keeps the prompt card and its speaker", () => {
  const model = { ex: { ask: "askMeaning", big: "Hi, what can I get you?", autoSay: true, answer: 0, options: [
    { text: "你好，想要点什么？" }, { text: "可以刷卡吗？" }, { text: "在这儿喝还是带走？" }] }, total: 8, done: 2, voice: true };
  const s = surface(331, 359);
  const got = s.L.views.pick(s.ui, model, T);
  s.ui.present();
  checkTargets("pick with a prompt", s, got);
  assert.deepEqual(ids(got), ["hear", "opt0", "opt1", "opt2", "quit"], "the speaker is still a target");
  const card = got.find((t) => t.id === "hear").r, first = got.find((t) => t.id === "opt0").r;
  assert.ok(card.h >= 26, "the card is drawn: " + card.h);
  assert.ok(card.y + card.h <= first.y, "the card stands above the answers");
  let ink = 0;
  for (let y = card.y + 3; y < card.y + card.h - 3; y++) for (let x = card.x + 3; x < card.x + card.w - 3; x++) if (s.tone(x, y) === 0) ink++;
  assert.ok(ink > 20, "the English line is painted in the card: " + ink);
});

test("scene and reply: a two-line answer keeps both lines at 165 x 179", () => {
  const scene = surface(331, 359);
  const got = scene.L.views.scene(scene.ui, { pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?" }, voice: false,
    choices: [{ text: "Hello." }, { text: "Can I get a medium latte, please?" }, { text: "No, thanks." }] }, T);
  scene.ui.present();
  checkTargets("scene long answer", scene, got);
  const key = got.find((t) => t.id === "opt1").r;
  assert.ok(key.h >= 26, "two lines need 26 px: " + key.h);
  const rowInk = (y0, y1) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = key.x + 3; x < key.x + key.w - 3; x++) if (scene.tone(x, y) === 0) n++;
    return n;
  };
  assert.ok(rowInk(key.y, key.y + 13) > 4, "the first line is drawn");
  assert.ok(rowInk(key.y + 13, key.y + 26) > 4, "and the second");
  /* a one-line answer keeps its smaller key */
  const short = got.find((t) => t.id === "opt0").r;
  assert.ok(short.h < 26, "a one-line answer is not padded to two");

  const reply = surface(331, 359);
  const rg = reply.L.views.reply(reply.ui, { line: { name: "Clerk", en: "For here or to go?" }, choices: [
    { text: "Can I get a medium latte, please?" }, { text: "For here, please." }, { text: "To go, please." }] }, T);
  reply.ui.present();
  checkTargets("reply long answer", reply, rg);
  assert.ok(rg.find((t) => t.id === "opt0").r.h >= 26);
});

test("path: three tabs share the room right of the back key", () => {
  /* three tabs that can be tapped (the chosen one is drawn, not a target) */
  const p = { tabs: [{ id: "t1", label: "UNIT 1" }, { id: "t2", label: "UNIT 2" }, { id: "t3", label: "UNIT 3" }],
    foot: "", review: { n: 0, label: "REVIEW" }, units: [] };
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const got = s.L.views.path(s.ui, { path: p, scroll: 0 }, T).targets;
    s.ui.present();
    checkTargets("path 3 tabs " + size.join("x"), s, got);
    const tabs = got.filter((t) => /^t\d$/.test(t.id));
    assert.equal(tabs.length, 3);
    for (let i = 1; i < tabs.length; i++) assert.ok(tabs[i].r.x >= tabs[i - 1].r.x + tabs[i - 1].r.w - 1, "no overlap");
    assert.ok(tabs[2].r.x + tabs[2].r.w <= s.ui.W, "the third tab ends on the screen");
  }
});

test("pick: five and six short answers fit the grid", () => {
  const words = ["Yes", "No", "Maybe", "Later", "Never", "Always"];
  for (const n of [5, 6]) for (const size of SIZES) {
    const model = { ex: { ask: "askMeaning", big: "Hi", options: words.slice(0, n).map((t) => ({ text: t })), answer: 0 }, total: 8, done: 2 };
    const { got } = screen(size, "pick " + n, (ui2, api) => api.views.pick(ui2, model, T));
    const opts = got.filter((t) => /^opt\d$/.test(t.id));
    assert.equal(opts.length, n, n + " answers");
    if (n === 6) assert.ok(opts[4].r.y > opts[2].r.y, "three rows of two");
  }
});

test("match: six pairs and an uneven board stay on the screen", () => {
  const words = ["latte", "card", "tip", "check", "change", "receipt"];
  const side = (n, zh) => words.slice(0, n).map((t, i) => ({ text: zh ? "中文" + (i + 1) : t, key: i }));
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const got = s.L.views.match(s.ui, { ex: { left: side(6), right: side(6, true) } }, T);
    s.ui.present();
    checkTargets("match 6 " + size.join("x"), s, got);
    assert.equal(got.filter((t) => /^L\d$/.test(t.id)).length, 6);
    const uneven = { left: side(4), right: side(6, true) };
    const got2 = s.L.views.match(s.ui, { ex: uneven }, T);
    s.ui.present();
    checkTargets("match 4/6 " + size.join("x"), s, got2);
    const right = got2.filter((t) => /^R\d$/.test(t.id)).map((t) => t.r);
    assert.equal(right.length, 6, "the longer side sets the rows");
    assert.ok(right[5].y > right[0].y);
  }
});

test("fill: a long sentence keeps every gap, and a huge gapW is clamped", () => {
  const parts = ["I would like a ", null, " and also some ", null, " with my breakfast, thank you."];
  const tiles = ["tea", "coffee", "toast", "eggs"];
  const s = surface(331, 359);
  /* the case: with the default blank width this sentence truly needs three lines */
  const items = [];
  let gaps = 0;
  parts.forEach((part) => {
    if (part === null) { items.push({ gap: gaps++, w: 53 }); return; }
    s.ui.pieces(part).forEach((x) => items.push(x));
  });
  assert.ok(s.ui.layout(items, 159, 1).length >= 3, "the sentence wraps to three lines");
  for (const extra of [{}, { gapW: 300 }]) {
    const view = surface(331, 359);
    const got = view.L.views.fill(view.ui, Object.assign({ parts, tiles, filled: [null, null] }, extra), T);
    view.ui.present();
    checkTargets("fill long " + JSON.stringify(extra), view, got);
    const g0 = got.find((t) => t.id === "gap0"), g1 = got.find((t) => t.id === "gap1");
    assert.ok(g0 && g1, "both gaps are targets: " + JSON.stringify(extra));
    for (const g of [g0, g1]) {
      assert.ok(g.r.x >= 0 && g.r.x + g.r.w <= view.ui.W, "inside the width");
      assert.ok(g.r.y >= 0 && g.r.y + g.r.h <= view.ui.H, "inside the height");
    }
  }
});

test("srs: a started key the course no longer lists is still reviewed", () => {
  const got = L.srs.dueList({ a: [2, "2026-03-01"] }, "2026-03-05", ["b"], 0, 8);
  assert.deepEqual(plain(got.due), ["a"], "not in the course, still due");
  assert.deepEqual(plain(got.fresh), ["b"]);
  const tie = L.srs.dueList({ x: [1, "2026-03-01"], a: [1, "2026-03-01"], b: [1, "2026-03-01"], y: [1, "2026-03-01"] },
    "2026-03-05", ["a", "b"], 0, 8);
  assert.deepEqual(plain(tie.due), ["a", "b", "x", "y"], "listed ids in course order, then the rest by id");
  const older = L.srs.dueList({ a: [1, "2026-03-01"], z: [1, "2026-02-01"] }, "2026-03-05", ["a"], 0, 8);
  assert.deepEqual(plain(older.due), ["z", "a"], "the older due day comes first");
});

test("the bundler adds lo-learn's own characters to the font block", (t) => {
  /* the kit draws a space, an ellipsis and START from its own literals, and appText leaves its code out */
  const plainHtml = '<body><script data-lo-title="9.9.9"></script><script>var a = 1;</script></body>';
  const learnHtml = plainHtml.replace("<script>", '<script data-lo-learn="0.1.0"></script><script>');
  const glyphs = (fb) => JSON.parse(fb.match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/)[1]).glyphs;
  const before = fontBlock(plainHtml), after = fontBlock(learnHtml);
  assert.equal(glyphs(before)["…"], undefined, "no lo-learn, no ellipsis");
  assert.ok(glyphs(before).S, "the ASCII range is always there");
  const g = glyphs(after);
  for (const ch of "… START") assert.ok(g[ch], "the font block has " + JSON.stringify(ch));
  /* and a bundled app really carries it */
  const { dir, file } = withLearn(t);
  assert.equal(tool("bundle-app.mjs", dir).code, 0);
  const html = readFileSync(file, "utf8");
  assert.ok(fontBlock(html).includes('"…"'), "the bundled font block has the ellipsis");
  assert.ok(html.includes('"…"'), "so does the app");
});

test("wrap: a carriage return is a space, not a word", () => {
  assert.deepEqual(LINES(ui.wrap("hello\r\nworld", 1000)), ["hello", "world"]);
  assert.deepEqual(LINES(ui.wrap("a\rb", 1000)), ["a b"]);
});

test("srs: a day of the month that does not exist is junk", () => {
  const got = L.srs.read({ boxes: { a: [1, "2026-02-31"], b: [1, "2024-02-29"], c: [1, "2026-04-31"] } });
  assert.deepEqual(plain(got.boxes), { b: [1, "2024-02-29"] }, "only a real day survives");
  assert.equal(L.srs.addDays("2026-02-31", 1), "");
  assert.deepEqual(plain(L.srs.dueList({ a: [1, "2026-02-31"] }, "2026-03-01", ["a"], 0, 8).due), []);
});

test("path: a review with no label draws nothing there", () => {
  const s = surface(331, 359);
  const p = { tabs: [{ id: "t", label: "U", on: true }], foot: "", review: { n: 2 }, units: [] };
  const got = s.L.views.path(s.ui, { path: p, scroll: 0 }, T).targets;
  s.ui.present();
  checkTargets("path no review label", s, got);
  assert.ok(!got.some((t) => t.id === "review"), "nothing to press");
  let paper = 0;
  for (let y = s.ui.H - 22; y < s.ui.H - 2; y++) for (let x = s.ui.W - 40; x < s.ui.W - 3; x++) if (s.tone(x, y) === 3) paper++;
  assert.equal(paper, 0, "no paper key, and no 'undefined' drawn on the band");
});

test("build: nine word tiles fit at 165 x 179; a bank past the body drops its last rows", () => {
  const tiles = ["Can", "I", "get", "a", "medium", "latte"];
  const s = surface(331, 359);
  const got = s.L.views.build(s.ui, { ex: { tiles, seq: tiles, zh: "请给我一杯中杯拿铁" }, placed: [] }, T);
  s.ui.present();
  checkTargets("build six", s, got);
  assert.equal(got.filter((t) => /^tile\d$/.test(t.id)).length, 6, "every tile is reachable");
  /* nine short tiles still fit; eleven are three rows of tiles under three rows of slots, and the last row
     of the bank falls past the body, so those tiles are drawn but are not targets */
  const nine = tiles.concat(["please", "now", "hot"]);
  const s9 = surface(331, 359);
  const got9 = s9.L.views.build(s9.ui, { ex: { tiles: nine, seq: nine }, placed: [] }, T);
  s9.ui.present();
  checkTargets("build nine", s9, got9);
  assert.equal(got9.filter((t) => /^tile\d$/.test(t.id)).length, 9, "nine tiles are reachable");
  const many = nine.concat(["and", "cold"]);
  const s2 = surface(331, 359);
  const got2 = s2.L.views.build(s2.ui, { ex: { tiles: many, seq: many }, placed: [] }, T);
  s2.ui.present();
  checkTargets("build eleven", s2, got2);
  assert.ok(got2.filter((t) => /^tile\d$/.test(t.id)).length < many.length, "the rows past the body are not targets");
});
