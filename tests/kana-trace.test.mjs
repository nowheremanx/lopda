// Kana (registry/apps/kana-cards) writing: the stroke data in src/strokes.js and the judge in src/trace.js.
// The app and this test run the same files. The screen is covered by tests/e2e-kana-cards.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const APP = join(ROOT, "registry/apps/kana-cards");
const ctx = vm.createContext({});
for (const f of ["strokes", "trace"]) vm.runInContext(readFileSync(join(APP, "src", f + ".js"), "utf8"), ctx, { filename: f + ".js" });
const { KanaStrokes: Data, KanaTrace: Trace } = vm.runInContext("({ KanaStrokes, KanaTrace })", ctx);
const html = readFileSync(join(APP, "index.html"), "utf8");
const list = (name) => JSON.parse(html.match(new RegExp(`var ${name} = (\\[.*?\\]);`))[1]);
const HIRA = list("HIRA"), KATA = list("KATA");

/* the stroke counts a Japanese school teaches; the data has to agree with every one */
const COUNTS = {
  あ: 3, い: 2, う: 2, え: 2, お: 3, か: 3, き: 4, く: 1, け: 3, こ: 2, さ: 3, し: 1, す: 2, せ: 3, そ: 1, た: 4, ち: 2, つ: 1, て: 1, と: 2,
  な: 4, に: 3, ぬ: 2, ね: 2, の: 1, は: 3, ひ: 1, ふ: 4, へ: 1, ほ: 4, ま: 3, み: 2, む: 3, め: 2, も: 3, や: 3, ゆ: 2, よ: 2,
  ら: 2, り: 2, る: 1, れ: 2, ろ: 1, わ: 2, を: 3, ん: 1,
  ア: 2, イ: 2, ウ: 3, エ: 3, オ: 3, カ: 2, キ: 3, ク: 2, ケ: 3, コ: 2, サ: 3, シ: 3, ス: 2, セ: 2, ソ: 2, タ: 3, チ: 3, ツ: 3, テ: 3, ト: 2,
  ナ: 2, ニ: 2, ヌ: 2, ネ: 4, ノ: 1, ハ: 2, ヒ: 2, フ: 1, ヘ: 1, ホ: 4, マ: 2, ミ: 3, ム: 2, メ: 2, モ: 3, ヤ: 2, ユ: 2, ヨ: 3,
  ラ: 2, リ: 2, ル: 2, レ: 1, ロ: 3, ワ: 2, ヲ: 3, ン: 2
};

const plainPts = (s) => s.pts.map((p) => ({ x: p.x, y: p.y }));
const shift = (pts, dx, dy, k = 1) => pts.map((p) => ({ x: 50 + (p.x - 50) * k + dx, y: 50 + (p.y - 50) * k + dy }));
/* a hand never draws the exact line: a little wobble across it */
const wobble = (pts, amp) => pts.map((p, i) => ({ x: p.x + Math.sin(i * 1.7) * amp, y: p.y + Math.cos(i * 2.3) * amp }));

test("strokes: all 92 plain kana, with the school's stroke counts, inside the box", () => {
  assert.equal(Object.keys(Data).length, 92);
  for (const ch in COUNTS) {
    assert.ok(Data[ch], ch + " has strokes");
    assert.equal(Data[ch].length, COUNTS[ch], ch + " stroke count");
    for (const s of Data[ch]) {
      const n = s.trim().split(/\s+/).map(Number);
      assert.ok(n.length >= 4 && n.length % 2 === 0, ch + ": pairs of numbers");
      for (const v of n) assert.ok(Number.isInteger(v) && v >= 0 && v <= 100, ch + ": " + v + " in the box");
    }
  }
});

test("strokes: every kana of the app's tables can be written, voiced ones with their marks", () => {
  for (const ch of HIRA.concat(KATA)) {
    const st = Trace.strokes(ch);
    assert.ok(st && st.length, ch + " has strokes");
    const plain = Trace.DAKU.includes(ch) ? 2 : Trace.HANDAKU.includes(ch) ? 1 : 0;
    const base = plain ? String.fromCharCode(ch.charCodeAt(0) - (plain === 2 ? 1 : 2)) : ch;
    assert.equal(st.length, COUNTS[base] + plain, ch + " = " + base + " + " + plain + " marks");
    for (const s of st) for (const p of s.pts) assert.ok(p.x >= -2 && p.x <= 102 && p.y >= -2 && p.y <= 102, ch + " stays in the box");
  }
  assert.equal(Trace.strokes("ー"), null);
});

test("trace: each model stroke, wobbled or a little off, passes; reversed or far off fails", () => {
  for (const ch of HIRA.concat(KATA)) {
    for (const s of Trace.strokes(ch)) {
      const pts = plainPts(s);
      assert.ok(Trace.judgeTrace(wobble(pts, 2), s).ok, ch + " wobbled");
      assert.ok(Trace.judgeTrace(shift(pts, 5, -4), s).ok, ch + " a little off");
      assert.equal(Trace.judgeTrace(shift(pts, 30, 0), s).ok, false, ch + " far off");
      if (!s.loop && Trace.length(pts) > 12) assert.equal(Trace.judgeTrace(pts.slice().reverse(), s).why, "back", ch + " reversed");
    }
  }
  const s = Trace.strokes("あ")[0];
  assert.equal(Trace.judgeTrace([{ x: 14, y: 24 }, { x: 15, y: 24 }], s).why, "short", "a tap is not a stroke");
});

test("free: a kana written smaller and elsewhere passes; wrong order, count or direction fails", () => {
  for (const ch of HIRA.concat(KATA)) {
    const model = Trace.strokes(ch), drawn = model.map((s) => wobble(shift(plainPts(s), -12, 8, 0.6), 1.2));
    assert.ok(Trace.judgeFree(drawn, model).ok, ch + " smaller and moved");
    assert.equal(Trace.judgeFree(drawn.slice(1), model).why, "count", ch + " one stroke short");
    if (model.length >= 2) {
      /* two strokes swapped is wrong unless they are the same line (none are) */
      const swapped = drawn.slice(); swapped[0] = drawn[1]; swapped[1] = drawn[0];
      assert.equal(Trace.judgeFree(swapped, model).ok, false, ch + " order");
    }
    const i = model.findIndex((s) => !s.loop && Trace.length(s.pts) > 25);
    if (i >= 0) {
      const back = drawn.slice(); back[i] = drawn[i].slice().reverse();
      const r = Trace.judgeFree(back, model);
      assert.equal(r.ok, false, ch + " stroke " + (i + 1) + " reversed");
      assert.equal(r.n, i + 1);
    }
  }
});

test("part: the stroke-order film grows a stroke from its start", () => {
  const s = Trace.strokes("く")[0].pts;
  const half = Trace.part(s, 0.5), all = Trace.part(s, 1);
  assert.ok(Math.abs(Trace.length(half) - Trace.length(s) / 2) < 0.5);
  assert.equal(all.length, s.length);
  assert.deepEqual({ ...half[0] }, { ...s[0] });
});
