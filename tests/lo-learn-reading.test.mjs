// sdk/lo-learn.js 0.5.0: the reading line, the hook, fineMeasure/fineText/fineWrap and the views that use them.
// The screens are drawn on a fake canvas under node:vm. Views with no new field must still draw exactly what the
// 0.4.0 copy (bd5271c5) drew, so that copy is kept in tests/fixtures/lo-learn-0.4.0.js (CI checks out shallow) and the device pictures compared byte for
// byte (never assert.deepEqual on two pixel buffers: it walks every byte and hangs the run).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const SRC = readFileSync(join(ROOT, "sdk", "lo-learn.js"), "utf8");
const OLD_SRC = readFileSync(join(ROOT, "tests", "fixtures", "lo-learn-0.4.0.js"), "utf8");
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));

const plain = (v) => JSON.parse(JSON.stringify(v));
const ids = (list) => Array.from(list).map((t) => t.id).sort();

function context(dpr, doc, src) {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary") });
  ctx.window = ctx;
  ctx.devicePixelRatio = dpr === undefined ? 2 : dpr;
  if (doc) ctx.document = doc;
  vm.runInContext(src || SRC, ctx, { filename: "sdk/lo-learn.js" });
  return ctx.LoLearn;
}

/* a canvas whose scratch context types a one-bit checkerboard, so a fine line really reaches the picture; it keeps
   every font it was asked for, like tests/lo-learn.test.mjs */
function fineDoc() {
  const doc = { fonts: [] };
  doc.createElement = function () {
    let w = 8, h = 8, px = new Uint8ClampedArray(w * h * 4);
    const ctx = {
      font: "10px sans-serif", textAlign: "left", textBaseline: "alphabetic", fillStyle: "#000",
      clearRect() { px.fill(0); },
      measureText(s) {
        const m = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
        return { width: String(s).length * (m ? Number(m[1]) : 10) * 0.6 };
      },
      fillText(s, cx, cy) {
        doc.fonts.push(ctx.font);
        const m = /(\d+(?:\.\d+)?)px/.exec(ctx.font), size = m ? Number(m[1]) : 10;
        const tw = Math.min(w, String(s).length * size * 0.6);
        const x0 = Math.max(0, Math.floor(cx - tw / 2)), x1 = Math.min(w, Math.ceil(cx + tw / 2));
        const y0 = Math.max(0, Math.floor(cy - size * 0.4)), y1 = Math.min(h, Math.ceil(cy + size * 0.4));
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (((i + j) & 1) === 0) px[(j * w + i) * 4 + 3] = 255;
      },
      getImageData(ox, oy, a, b) {
        const out = new Uint8ClampedArray(a * b * 4);
        for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
          if (ox + i < w && oy + j < h) out[(j * a + i) * 4 + 3] = px[((oy + j) * w + ox + i) * 4 + 3];
        }
        return { data: out };
      }
    };
    return {
      get width() { return w; },
      set width(v) { w = v; px = new Uint8ClampedArray(w * h * 4); },
      get height() { return h; },
      set height(v) { h = v; px = new Uint8ClampedArray(w * h * 4); },
      getContext() { return ctx; }
    };
  };
  return doc;
}

function surface(w, h, dpr = 2, doc, opts, src) {
  const api = context(dpr, doc, src);
  let image = null;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData(img) { image = img; }
    })
  };
  const ui = api.ui.create(canvas, Object.assign({ font: FONT }, opts));
  ui.fit();
  const tones = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  const palette = () => {
    const seen = new Set();
    if (!image) return [];
    for (let q = 0; q < image.data.length; q += 4) seen.add(image.data[q] + "," + image.data[q + 1] + "," + image.data[q + 2]);
    return [...seen].sort();
  };
  const devInk = (x0, y0, x1, y1) => {
    if (!image) return 0;
    let n = 0;
    for (let y = Math.floor(y0 * ui.u); y < Math.min(image.height, Math.floor(y1 * ui.u)); y++)
      for (let x = Math.floor(x0 * ui.u); x < Math.min(image.width, Math.floor(x1 * ui.u)); x++) {
        const q = (y * image.width + x) * 4;
        if (image.data[q] === tones[0][0] && image.data[q + 1] === tones[0][1] && image.data[q + 2] === tones[0][2]) n++;
      }
    return n;
  };
  return { L: api, ui, palette, devInk, img: () => image };
}

const FOUR = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];
const T = {
  next: "NEXT", check: "CHECK", hearWord: "HEAR", askMatch: "MATCH", askBuild: "BUILD", askSeq: "SEQ",
  askMeaning: "MEANING", newWord: "NEW", start: "START",
  quitQ: "QUIT?", quitSub: "SURE?", stay: "STAY", quit: "QUIT", noAudio: "NO AUDIO"
};
const PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96).fill(3).map((v, i) => (Math.floor(i / 160) === 48 ? 1 : 3)) };
const SIZES = [[331, 359], [390, 844]];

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

/* ---------- the three surface calls and READ ---------- */

test("0.5.0 READ holds the two row sizes", () => {
  const L = context();
  assert.deepEqual(plain(L.ui.READ), { hanzi: 13, py: 10 });
});

test("0.5.0 fineMeasure falls back to the bitmap measure without a document, and follows size", () => {
  const s = surface(331, 359);
  const ui = s.ui;
  assert.equal(ui.fineMeasure("你好世界", 13), ui.measure("你好世界", 1), "a 13-row line is the bitmap measure");
  assert.equal(ui.fineMeasure("你好世界", 10), ui.measure("你好世界", 1) * 10 / 13, "a 10-row line is smaller in proportion");
  assert.equal(ui.fineMeasure("", 13), 0);
  assert.equal(ui.fineMeasure(null, 13), 0);
});

test("0.5.0 fineWrap keeps every line inside the width, breaks CJK by character and never starts with a closing mark", () => {
  const s = surface(331, 359, 2, fineDoc());
  const text = "我要一杯奶茶，少糖。今天天气很好，我们去公园散步吧。";
  for (const size of [13, 10]) for (let w = 24; w <= 120; w += 9) {
    const lines = Array.from(s.ui.fineWrap(text, w, size));
    assert.equal(lines.join(""), text, "nothing lost at " + w + " x " + size);
    for (const line of lines) assert.ok(s.ui.fineMeasure(line, size) <= w, JSON.stringify(line) + " is too wide");
    lines.slice(1).forEach((l) => assert.doesNotMatch(l[0], /[，。！？]/, JSON.stringify(lines)));
  }
  const latin = Array.from(s.ui.fineWrap("nǐ hǎo, wǒ yào yì bēi nǎichá", 60, 10));
  assert.equal(latin.join(" "), "nǐ hǎo, wǒ yào yì bēi nǎichá", "Latin breaks at spaces, no word lost");
  assert.deepEqual(Array.from(s.ui.fineWrap("", 100, 13)), []);
  assert.deepEqual(Array.from(s.ui.fineWrap("a\nb", 100, 13)), ["a", "b"], "a newline starts a line");
});

test("0.5.0 fineText types left-aligned at its real width and returns the x after it", () => {
  const s = surface(331, 359, 2, fineDoc());
  s.ui.clear();
  const w = s.ui.fineMeasure("你好", 13);
  const after = s.ui.fineText("你好", 20, 40, s.ui.INK, 13);
  assert.ok(Math.abs(after - (20 + w)) < 1e-9, "returns x + fineMeasure: " + after + " vs " + (20 + w));
  s.ui.present();
  assert.ok(s.devInk(20, 40, 20 + w + 2, 40 + 13) > 0, "the line is drawn where it was put");
  assert.ok(s.palette().every((c) => FOUR.includes(c)), "the four tones only");
});

/* ---------- the views ---------- */

/* each model in its 0.5.0 form and the same model without the new fields */
const PY = {
  scene: {
    read: { pic: PIC, line: { name: "你", en: "我要一杯奶茶，少糖。", py: "Wǒ yào yì bēi nǎichá, shǎo táng.", zh: "A milk tea, less sugar, please." }, voice: true, total: 8, done: 2 },
    old: { pic: PIC, line: { name: "You", en: "我要一杯奶茶，少糖。", zh: "A milk tea, less sugar, please." }, voice: true, total: 8, done: 2 }
  },
  sceneChoices: {
    read: { pic: PIC, line: { name: "你", en: "我要一杯奶茶。", py: "Wǒ yào yì bēi nǎichá.", zh: "A milk tea.", }, voice: true,
      choices: [{ text: "好的。", py: "Hǎo de." }, { text: "不要糖。", py: "Bú yào táng." }, { text: "谢谢。", py: "Xièxie." }], total: 8, done: 2 },
    old: { pic: PIC, line: { name: "You", en: "我要一杯奶茶。", zh: "A milk tea." }, voice: true,
      choices: [{ text: "好的。" }, { text: "不要糖。" }, { text: "谢谢。" }], total: 8, done: 2 }
  },
  reply: {
    read: { line: { name: "店员", en: "在这儿吃还是带走？", py: "Zài zhèr chī háishì dàizǒu?", zh: "For here or to go?" }, voice: true,
      choices: [{ text: "在这儿吃。", py: "Zài zhèr chī." }, { text: "带走。", py: "Dàizǒu." }, { text: "谢谢。", py: "Xièxie." }], total: 8, done: 2 },
    old: { line: { name: "Clerk", en: "在这儿吃还是带走？", zh: "For here or to go?" }, voice: true,
      choices: [{ text: "在这儿吃。" }, { text: "带走。" }, { text: "谢谢。" }], total: 8, done: 2 }
  },
  pick: {
    read: { ex: { ask: "askMeaning", big: "Two dumplings, please.", py: "Liǎng gè jiǎozi.", options: [
      { text: "两个包子。", py: "Liǎng gè bāozi." }, { text: "两个饺子。", py: "Liǎng gè jiǎozi." }, { text: "一杯茶。", py: "Yì bēi chá." }], answer: 0 }, total: 8, done: 2 },
    old: { ex: { ask: "askMeaning", big: "Two dumplings, please.", options: [
      { text: "两个包子。" }, { text: "两个饺子。" }, { text: "一杯茶。" }], answer: 0 }, total: 8, done: 2 }
  },
  pickPrompt: {
    read: { ex: { ask: "askMeaning", big: "奶茶", py: "nǎichá", options: [{ text: "milk tea" }, { text: "coffee" }, { text: "water" }], answer: 0 }, total: 8, done: 2 },
    old: { ex: { ask: "askMeaning", big: "奶茶", options: [{ text: "milk tea" }, { text: "coffee" }, { text: "water" }], answer: 0 }, total: 8, done: 2 }
  },
  intro: {
    read: { ex: { big: "你好", py: "nǐ hǎo", small: "hello", hook: 'like "knee how"' }, voice: true, total: 8, done: 2 },
    old: { ex: { big: "你好", small: "hello" }, voice: true, total: 8, done: 2 }
  },
  build: {
    read: { ex: { tiles: ["奶茶", "我", "一杯", "要"], tilesPy: ["nǎichá", "wǒ", "yì bēi", "yào"], seq: ["我", "要", "一杯", "奶茶"], en: "我要一杯奶茶", zh: "I want a milk tea.", join: "" }, placed: [1], total: 8, done: 2 },
    old: { ex: { tiles: ["奶茶", "我", "一杯", "要"], seq: ["我", "要", "一杯", "奶茶"], zh: "I want a milk tea." }, placed: [1], total: 8, done: 2 }
  },
  fill: {
    read: { parts: ["我要", null, "。"], tiles: ["奶茶", "咖啡", "茶"], tilesPy: ["nǎichá", "kāfēi", "chá"], filled: [], ask: "要什么？", total: 8, done: 2 },
    old: { parts: ["我要", null, "。"], tiles: ["奶茶", "咖啡", "茶"], filled: [], ask: "要什么？", total: 8, done: 2 }
  }
};
const CASES = [
  ["scene", "scene", "scene"], ["scene choices", "scene", "sceneChoices"], ["reply", "reply", "reply"],
  ["pick", "pick", "pick"], ["pick prompt", "pick", "pickPrompt"], ["intro", "intro", "intro"],
  ["build", "build", "build"], ["fill", "fill", "fill"]
];

for (const [name, view, model] of CASES) {
  test("0.5.0 view " + name + ": the new fields draw, keep their targets and stay on the screen", () => {
    for (const size of SIZES) {
      const withPy = surface(size[0], size[1], 2, fineDoc());
      const got = withPy.L.views[view](withPy.ui, PY[model].read, T);
      withPy.ui.present();
      checkTargets(name + " " + size.join("x"), withPy, got);
      const without = surface(size[0], size[1], 2, fineDoc());
      const base = without.L.views[view](without.ui, PY[model].old, T);
      without.ui.present();
      assert.deepEqual(ids(got), ids(base), name + " " + size.join("x") + ": the same target ids");
    }
  });
}

/* the old models name their speakers in Latin letters: a Chinese name gets one more ink row under it since the
   owner's iPhone found its letters touching the box (tests/lo-learn-tall.test.mjs), the one change on purpose.
   intro is left out on purpose too: a big lopix12 word that reached the card's speaker now takes a scale down
   (tests/course-fit.test.mjs found "chicken" under the speaker); a big-font word (kana) is drawn as before */
test("0.5.0: without the new fields every changed view draws exactly what the 0.4.0 copy drew", () => {
  assert.match(OLD_SRC, /lo-learn\.js 0\.4\.0/, "the fixture is the 0.4.0 block");
  for (const size of SIZES) for (const [name, view, model] of CASES.filter((c) => c[1] !== "intro")) {
    const where = name + " " + size.join("x");
    /* no document: both copies draw their bitmap letters, so the comparison is the whole picture */
    const old = surface(size[0], size[1], 2, undefined, undefined, OLD_SRC);
    const now = surface(size[0], size[1], 2, undefined, undefined, SRC);
    old.L.views[view](old.ui, PY[model].old, T);
    old.ui.present();
    now.L.views[view](now.ui, PY[model].old, T);
    now.ui.present();
    assert.equal(Buffer.compare(Buffer.from(old.img().data.buffer), Buffer.from(now.img().data.buffer)), 0, where + ": the same pixels");
  }
});
