// tools/lopix12-french.mjs: the French letters added to sdk/fonts/lopix12.json, and the promise that
// nothing the font already had moved (docs/design/english-travel.md's French course draws with it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const FRENCH = Array.from("âçôœûîïëÿÉÈÊËÀÂÇÔÎÛÙŒ€«»ĀĒĪŌŪ");   /* the last five: the Japanese course's romaji */

const font = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));
const before = JSON.parse(execFileSync("git", ["show", "HEAD:sdk/fonts/lopix12.json"], { cwd: ROOT, encoding: "utf8" }));

/* the glyph format: "advance:base64", font.cell rows of bits, row by row, MSB first */
function decode(glyph) {
  const cut = glyph.indexOf(":");
  const w = +glyph.slice(0, cut);
  const raw = Buffer.from(glyph.slice(cut + 1), "base64");
  const bits = [];
  for (let i = 0; i < raw.length * 8; i++) bits.push((raw[i >> 3] >> (7 - (i & 7))) & 1);
  return { w, raw, bits };
}

test("every French letter the course needs is in lopix12", () => {
  for (const ch of FRENCH) assert.ok(Object.prototype.hasOwnProperty.call(font.glyphs, ch), "missing " + JSON.stringify(ch));
});

test("every glyph lopix12 had before the French letters is byte-identical", () => {
  for (const ch of Object.keys(before.glyphs)) {
    assert.equal(font.glyphs[ch], before.glyphs[ch], "changed glyph " + JSON.stringify(ch));
  }
});

test("every French letter's bitmap fits the cell", () => {
  for (const ch of FRENCH) {
    const g = decode(font.glyphs[ch]);
    assert.ok(Number.isInteger(g.w) && g.w >= 1 && g.w <= font.cell, JSON.stringify(ch) + ": advance " + g.w + " does not fit the cell");
    /* exactly the bytes w * cell bits need, so no ink spills past row 12 or past the advance */
    assert.equal(g.raw.length, Math.ceil((g.w * font.cell) / 8), JSON.stringify(ch) + ": base64 length does not match the advance");
    for (let i = g.w * font.cell; i < g.bits.length; i++) assert.equal(g.bits[i], 0, JSON.stringify(ch) + ": ink in the padding bits");
  }
});
