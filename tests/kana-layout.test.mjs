// Kana (registry/apps/kana-cards) layout: the pure numbers in src/layout.js.
// The app and this test run the same file. The quick screenshots in sdk/UI.md 12 are the other half:
// this holds the remaining arithmetic (table, card and quiz sizing); the e2e test holds rendered boxes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON, runScript } from "./helpers.mjs";

const Layout = runScript("registry/apps/kana-cards/src/layout.js").KanaLayout;
const SIZES = [[331, 359], [346, 518], [386, 606], [386, 650], [386, 738], [348, 323]];
test("layout: the smallest screen keeps readable table and card sizes", () => {
  const m = Layout.metrics(331, 359);
  assert.equal(m.content, 307, "the column uses the width the 10 px padding leaves");
  assert.equal(m.row, 44, "the minimum touch target");
  assert.equal(m.gap, 5);
  assert.equal(m.cell, 58, "a table cell a little taller than the old 56");
  assert.ok(m.cell >= 56 && m.kana >= 25, "the table keeps its kana readable");
  assert.equal(m.card, 124, "the short screen keeps its short card");
  assert.ok(m.content <= 331 - 20, "the column fits inside main's padding");
});

test("layout: the largest screen gives the table and quiz the width", () => {
  const m = Layout.metrics(386, 738);
  assert.equal(m.content, 362, "the column grows past 300, short of the 520 cap");
  assert.equal(m.row, 48);
  assert.ok(m.row >= 44, "rows stay above the touch minimum");
  assert.equal(m.cell, 69, "the table cells follow the wider column");
  assert.ok(m.cell >= 56);
  assert.equal(m.card, 192);
  assert.ok(m.kanaCard > 76 && m.quizKana > 48, "the large screen gets larger kana");
  assert.equal(m.quizRow, 64, "the quiz choices can grow past the touch minimum");
});

test("layout: intermediate stage metrics remain valid", () => {
  for (const [w, h] of SIZES) {
    const m = Layout.metrics(w, h);
    assert.ok(m.content <= w - 20, `${w}x${h}: the column overflows main's padding`);
    assert.ok(m.row >= 44 && m.cell >= 44, `${w}x${h}: a target under 44 px`);
    assert.ok(m.gap >= 5 && m.gap <= 12, `${w}x${h}: rows crowd or drift apart (${m.gap})`);
    assert.equal(m.cardW, Math.min(m.content, 420), `${w}x${h}: the card's width`);
  }
});

test("layout: junk sizes fall back to the smallest phone instead of throwing", () => {  for (const v of [null, undefined, 0, -10, NaN, "331"]) {
    const m = Layout.metrics(v, v);
    assert.equal(m.w, 331);
    assert.equal(m.h, 359);
  }
});

test("layout: apply writes every size the stylesheet reads", () => {
  const set = {};
  const doc = { documentElement: { style: { setProperty(k, v) { set[k] = v; } } } };
  Layout.apply(doc, Layout.metrics(386, 738));
  assert.deepEqual(Object.keys(set).sort(), ["--card", "--cardw", "--cell", "--content", "--gap",
    "--kana-card", "--kana-cell", "--qcard", "--qkana", "--qrow", "--roma-cell", "--row"]);
  assert.equal(set["--content"], "362px");
  assert.equal(set["--row"], "48px");
  assert.equal(set["--cell"], "69px");
  /* a document without a style object is ignored, not a crash */
  Layout.apply(null, Layout.metrics(331, 359));
  Layout.apply({}, Layout.metrics(331, 359));
});

test("layout: the app ships 1.8.0 and its bundled page carries this same file", () => {
  assert.equal(readJSON("registry/apps/kana-cards/manifest.json").version, "1.8.0");
  const html = readFileSync(join(ROOT, "registry/apps/kana-cards/index.html"), "utf8");
  const src = readFileSync(join(ROOT, "registry/apps/kana-cards/src/layout.js"), "utf8");
  assert.ok(html.includes(src.trim()), "the src block is filled into index.html");
   /* the 331 x 359 sizes are the stylesheet's defaults, for the first frame before fitLayout runs;
      307 is the width that stage really gets, so the first frame is already right */
  assert.match(html, /:root \{ --content: 307px; --cardw: 307px; --gap: 6px; --row: 44px;/);
  assert.match(html, /#reference \{ grid-template-rows: repeat\(16, var\(--cell\)\); \}/);
});
