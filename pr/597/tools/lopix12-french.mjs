#!/usr/bin/env node
/* tools/lopix12-french.mjs: add the French letters sdk/fonts/lopix12.json lacks (and the Japanese course's
   macron capitals Ā Ē Ī Ō Ū, made the same way).

   The French travel course needs accented letters lopix12 never carried. Rather than bring in another
   font, this tool composes them from glyphs the font already has, so they keep lopix12's stroke weight
   and 13-row cell: a lowercase letter takes the circumflex of ê or the diaeresis of ü (see the marks of
   é and à too), a capital takes the same mark in the two free rows above it, ç grows a small cedilla,
   œ and Œ are o+e and O+E joined on the column where they touch, € is C with two bars, and « » are the
   x-height part of < and >, repeated one blank column apart.

   It adds a glyph only when it is missing (an existing glyph is never touched), appends the new keys
   after the old ones and keeps the file's one-line JSON otherwise byte for byte. It also writes a
   contact sheet to _to_delete/lopix12-french.png (scale 6, ink on paper), with node:zlib only.

   MIT (c) 2026 Haowei Wu, like the rest of the repo. lopix12 itself stays under the SIL Open Font
   License 1.1 (sdk/fonts/LICENSE-lopix12.txt); these letters are a modification of its own glyphs.

   Usage: node tools/lopix12-french.mjs */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FONT = join(ROOT, "sdk", "fonts", "lopix12.json");
const SHEET = join(ROOT, "_to_delete", "lopix12-french.png");

const text = readFileSync(FONT, "utf8");
const doc = JSON.parse(text);
const CELL = doc.cell;

/* ---------- the glyph format: "advance:base64", cell rows of bits, row by row, MSB first ---------- */

function decode(str) {
  const cut = str.indexOf(":");
  const w = +str.slice(0, cut);
  const raw = Buffer.from(str.slice(cut + 1), "base64");
  const rows = [];
  for (let y = 0; y < CELL; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      row.push((raw[i >> 3] >> (7 - (i & 7))) & 1);
    }
    rows.push(row);
  }
  return { w, rows };
}
function encode(g) {
  const bits = [];
  for (const row of g.rows) for (const b of row) bits.push(b);
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) bytes[i >> 3] |= 0x80 >> (i & 7); });
  return g.w + ":" + bytes.toString("base64");
}
function blank(w) {
  const rows = [];
  for (let y = 0; y < CELL; y++) rows.push(new Array(w).fill(0));
  return { w, rows };
}
function glyph(ch, from) {
  const src = (from || doc.glyphs)[ch];
  if (typeof src !== "string") throw new Error("lopix12 has no glyph " + JSON.stringify(ch));
  return decode(src);
}
/* the ink box (inclusive) of rows y0..y1; null when they are empty */
function inkBox(g, y0, y1) {
  let minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < g.w; x++) if (g.rows[y][x]) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return maxX < 0 ? null : { minX, maxX, minY, maxY };
}
/* copy mark's ink onto g at (x0, y0), leaving g's own pixels alone */
function stamp(g, mark, x0, y0) {
  for (let y = 0; y < mark.rows.length; y++) for (let x = 0; x < mark.w; x++) {
    if (!mark.rows[y][x]) continue;
    const X = x0 + x, Y = y0 + y;
    if (X < 0 || X >= g.w || Y < 0 || Y >= CELL) throw new Error("mark falls outside the cell");
    g.rows[Y][X] = 1;
  }
}
/* place a mark so that its ink centre sits over centre, within [0, g.w - 1] */
function centred(g, mark, y0, centre) {
  const box = inkBox(mark, 0, mark.rows.length - 1);
  const markCentre = (box.minX + box.maxX) / 2;
  let dx = Math.round(centre - markCentre);
  dx = Math.max(dx, -box.minX);
  dx = Math.min(dx, g.w - 1 - box.maxX);
  stamp(g, mark, dx, y0);
  return dx;
}

/* ---------- the marks, taken from the accented letters the font already has ---------- */

const CIRCUMFLEX = glyph("ê").rows.slice(2, 4);  /* rows 2-3 of ê */
const DIAERESIS = glyph("ü").rows.slice(2, 3);   /* row 2 of ü */
const ACUTE = glyph("é").rows.slice(2, 4);       /* rows 2-3 of é */
const GRAVE = glyph("à").rows.slice(2, 4);       /* rows 2-3 of à */
const MACRON = glyph("ā").rows.slice(2, 3);     /* row 2 of ā: the Japanese course's romaji (Ōsaka, Āa) */
const asMark = (rows) => ({ w: rows[0].length, rows });

/* a lowercase letter with a mark at rows 2.., centred over the letter's body (rows 5 down) */
function lowercase(base, markRows) {
  const g = glyph(base);
  for (let y = 0; y < 5; y++) g.rows[y].fill(0);       /* i's dot goes: the mark replaces it */
  const body = inkBox(g, 5, CELL - 1);
  centred(g, asMark(markRows), 2, (body.minX + body.maxX) / 2);
  return { g };
}
/* a capital with its mark tight to the top row, centred over the capital's top row; all of the
   font's capitals begin at row 2, so a two-row mark fills rows 0-1 and a one-row mark row 0 */
function capital(base, markRows) {
  const g = glyph(base);
  const top = inkBox(g, 0, CELL - 1).minY;
  if (top < markRows.length) throw new Error(JSON.stringify(base) + " leaves no room for a mark");
  const line = inkBox({ w: g.w, rows: [g.rows[top]] }, 0, 0);
  centred(g, asMark(markRows), 0, (line.minX + line.maxX) / 2);
  return { g };
}
/* c / C plus a two-pixel cedilla hanging from the bottom row's centre */
function cedilla(base) {
  const g = glyph(base);
  const box = inkBox(g, 0, CELL - 1);
  const bottom = inkBox({ w: g.w, rows: [g.rows[box.maxY]] }, 0, 0);
  const cx = Math.round((bottom.minX + bottom.maxX) / 2);
  const rows = [[cx, box.maxY + 1], [cx - 1, box.maxY + 2]];
  if (rows[1][1] >= CELL) throw new Error("the cedilla does not fit the cell");
  for (const [x, y] of rows) g.rows[y][x] = 1;
  return { g };
}
/* o + e joined: e's left stem lands on o's rightmost ink column, which the two then share */
function ligature(o, e) {
  const left = glyph(o), right = glyph(e);
  const join = inkBox(left, 0, CELL - 1).maxX;
  const g = blank(join + right.w);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < left.w; x++) if (left.rows[y][x]) g.rows[y][x] = 1;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < right.w; x++) if (right.rows[y][x]) g.rows[y][join + x] = 1;
  return { g, join };
}
/* €: C moved one column right, with two bars through its middle */
function euro() {
  const c = glyph("C");
  const g = blank(c.w + 1);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < c.w; x++) if (c.rows[y][x]) g.rows[y][x + 1] = 1;
  for (const y of [5, 7]) for (let x = 0; x <= 4; x++) g.rows[y][x] = 1;
  return { g };
}
/* « / »: the x-height rows 5-9 of < / >, twice, the second two dots along, so their diagonals keep
   one blank column */
function guillemet(lt) {
  const one = glyph(lt ? "<" : ">");
  const g = blank(one.w + 2);
  for (let y = 5; y <= 9; y++) for (let x = 0; x < one.w; x++) if (one.rows[y][x]) {
    g.rows[y][x] = 1;
    g.rows[y][x + 2] = 1;
  }
  return { g };
}

/* ---------- the list: character, how it is made, and the base letter the sheet puts it beside ---------- */

const JOBS = [
  { ch: "â", base: "a", make: () => ({ ...lowercase("a", CIRCUMFLEX), note: "a + ê's circumflex (rows 2-3), centred over a's body" }) },
  { ch: "ç", base: "c", make: () => ({ ...cedilla("c"), note: "c + a two-pixel cedilla under its bottom row" }) },
  { ch: "ô", base: "o", make: () => ({ ...lowercase("o", CIRCUMFLEX), note: "o + ê's circumflex (rows 2-3), centred over o's body" }) },
  { ch: "œ", base: "o", make: () => ({ ...ligature("o", "e"), note: "o + e joined on o's right vertical (shared column)" }) },
  { ch: "û", base: "u", make: () => ({ ...lowercase("u", CIRCUMFLEX), note: "u + ê's circumflex (rows 2-3), centred over u's body" }) },
  { ch: "î", base: "i", make: () => ({ ...lowercase("i", CIRCUMFLEX), note: "dotless i (the dot is cleared) + ê's circumflex, centred over the stem" }) },
  { ch: "ï", base: "i", make: () => ({ ...lowercase("i", DIAERESIS), note: "dotless i (the dot is cleared) + ü's two dots, over the stem" }) },
  { ch: "ë", base: "e", make: () => ({ ...lowercase("e", DIAERESIS), note: "e + ü's two dots (row 2)" }) },
  { ch: "ÿ", base: "y", make: () => ({ ...lowercase("y", DIAERESIS), note: "y + ü's two dots (row 2)" }) },
  { ch: "É", base: "E", make: () => ({ ...capital("E", ACUTE), note: "E + é's acute in rows 0-1 (no separator row: the capital starts at row 2)" }) },
  { ch: "È", base: "E", make: () => ({ ...capital("E", GRAVE), note: "E + à's grave in rows 0-1 (no separator row)" }) },
  { ch: "Ê", base: "E", make: () => ({ ...capital("E", CIRCUMFLEX), note: "E + ê's circumflex in rows 0-1 (no separator row)" }) },
  { ch: "Ë", base: "E", make: () => ({ ...capital("E", DIAERESIS), note: "E + ü's two dots on row 0, row 1 stays empty" }) },
  { ch: "À", base: "A", make: () => ({ ...capital("A", GRAVE), note: "A + à's grave in rows 0-1 (no separator row), centred over A's point" }) },
  { ch: "Â", base: "A", make: () => ({ ...capital("A", CIRCUMFLEX), note: "A + ê's circumflex in rows 0-1 (no separator row), over A's point" }) },
  { ch: "Ç", base: "C", make: () => ({ ...cedilla("C"), note: "C + a two-pixel cedilla under its bottom row" }) },
  { ch: "Ô", base: "O", make: () => ({ ...capital("O", CIRCUMFLEX), note: "O + ê's circumflex in rows 0-1 (no separator row)" }) },
  { ch: "Î", base: "I", make: () => ({ ...capital("I", CIRCUMFLEX), note: "I + ê's circumflex in rows 0-1 (no separator row)" }) },
  { ch: "Û", base: "U", make: () => ({ ...capital("U", CIRCUMFLEX), note: "U + ê's circumflex in rows 0-1 (no separator row)" }) },
  { ch: "Ù", base: "U", make: () => ({ ...capital("U", GRAVE), note: "U + à's grave in rows 0-1 (no separator row)" }) },
  { ch: "Œ", base: "O", make: () => ({ ...ligature("O", "E"), note: "O + E joined on O's right vertical (shared column)" }) },
  { ch: "€", base: "C", make: () => ({ ...euro(), note: "C shifted one column right, with bars on rows 5 and 7" }) },
  { ch: "«", base: "<", make: () => ({ ...guillemet(true), note: "two copies of < at rows 5-9, two dots along (one blank column between)" }) },
  { ch: "»", base: ">", make: () => ({ ...guillemet(false), note: "two copies of > at rows 5-9, two dots along (one blank column between)" }) },
  /* the capitals with a macron, for the Japanese course's Hepburn romaji (a sentence may start with Ō or Ū) */
  { ch: "Ā", base: "A", make: () => ({ ...capital("A", MACRON), note: "A + ā's macron on row 0, row 1 stays empty" }) },
  { ch: "Ē", base: "E", make: () => ({ ...capital("E", MACRON), note: "E + ā's macron on row 0, row 1 stays empty" }) },
  { ch: "Ī", base: "I", make: () => ({ ...capital("I", MACRON), note: "I + ā's macron on row 0, row 1 stays empty" }) },
  { ch: "Ō", base: "O", make: () => ({ ...capital("O", MACRON), note: "O + ā's macron on row 0, row 1 stays empty" }) },
  { ch: "Ū", base: "U", make: () => ({ ...capital("U", MACRON), note: "U + ā's macron on row 0, row 1 stays empty" }) },
];

/* ---------- compose, add only what is missing ---------- */

const added = [];
const entries = [];
for (const job of JOBS) {
  const made = job.make();
  const bits = encode(made.g);
  const exists = Object.prototype.hasOwnProperty.call(doc.glyphs, job.ch);
  entries.push({ ch: job.ch, base: job.base, new: !exists, g: made.g });
  if (exists) {
    console.log(job.ch + ": already in lopix12, left alone");
    continue;
  }
  doc.glyphs[job.ch] = bits;
  added.push(job.ch);
  console.log(job.ch + " (w " + made.g.w + "): " + made.note);
}

if (added.length) {
  /* the file is one line of compact JSON; splice the new keys in at the end so every old byte stands */
  const cut = text.lastIndexOf("}}");
  if (cut < 0 || !text.endsWith("}}")) throw new Error("lopix12.json does not end the way this tool expects");
  const tail = added.map((ch) => JSON.stringify(ch) + ":" + JSON.stringify(doc.glyphs[ch])).join(",");
  const out = text.slice(0, cut) + "," + tail + text.slice(cut);
  JSON.parse(out);   /* never write a font the runtime cannot read */
  writeFileSync(FONT, out);
  console.log("\nadded " + added.length + " glyphs -> " + FONT);
} else {
  console.log("\nnothing to add; lopix12 already has every French letter");
}

/* ---------- the contact sheet: every new glyph beside its base, then a sample line ---------- */

const INK = [0x1f, 0x2a, 0x14], PAPER = [0xa3, 0xad, 0x7e];
const S = 6;                       /* scale of the pair grid and the sample */
const M = 14;                      /* margin, in image pixels */

function drawGlyph(ch) {
  /* the glyph as it now stands, new or old */
  const src = ch === " " ? doc.glyphs[" "] : doc.glyphs[ch];
  return src ? decode(src) : glyph("?");
}
function textWidth(str, scale) {
  let w = 0;
  for (const ch of Array.from(str)) w += drawGlyph(ch).w * scale + scale;
  return Math.max(0, w - scale);
}

let cols = 5;
const padX = 24, padY = 20;
const cellW = Math.max(...entries.map((e) => (drawGlyph(e.base).w + 1 + e.g.w) * S)) + padX;
const cellH = CELL * S + 12 + 8 + 18;
const gridW = cols * cellW;
const SAMPLE = "Où est la gare ? Ça coûte 2,50 €. « Bonne fête ! » Œuf, île, Noël, À bientôt";
const sampleW = textWidth(SAMPLE, S);
const W = Math.max(gridW, sampleW) + M * 2;
const rows = Math.ceil(entries.length / cols);
const gridH = rows * cellH;
const H = M + gridH + 18 + CELL * S + M;

const px = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { px[i * 3] = PAPER[0]; px[i * 3 + 1] = PAPER[1]; px[i * 3 + 2] = PAPER[2]; }
function fillRect(x, y, w, h) {
  if (x < 0 || y < 0 || x + w > W || y + h > H) throw new Error("drawing outside the sheet");
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const o = (yy * W + xx) * 3;
    px[o] = INK[0]; px[o + 1] = INK[1]; px[o + 2] = INK[2];
  }
}
function blit(g, x, y, scale) {
  for (let gy = 0; gy < g.rows.length; gy++) for (let gx = 0; gx < g.w; gx++) {
    if (g.rows[gy][gx]) fillRect(x + gx * scale, y + gy * scale, scale, scale);
  }
}
function blitText(str, x, y, scale) {
  let cx = x;
  for (const ch of Array.from(str)) {
    const g = drawGlyph(ch);
    blit(g, cx, y, scale);
    cx += g.w * scale + scale;
  }
  return cx - scale;
}

entries.forEach((e, i) => {
  const col = i % cols, row = Math.floor(i / cols);
  const x = M + col * cellW, y0 = M + row * cellH;
  const base = drawGlyph(e.base);
  blit(base, x, y0, S);
  blit(e.g, x + (base.w + 1) * S, y0, S);
  /* the code point, in letters and digits the font already has */
  const label = "U+" + e.ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
  blitText(label, x, y0 + CELL * S + 8, 1);
});
const sampleY = M + gridH + 18;
blitText(SAMPLE, M, sampleY, S);

/* ---------- the PNG: 8-bit RGB, node:zlib, a CRC-32 of its own ---------- */

const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c;
}
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;    /* bit depth */
ihdr[9] = 2;    /* colour type: RGB */
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) px.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync(dirname(SHEET), { recursive: true });
writeFileSync(SHEET, png);
console.log("contact sheet: " + W + "x" + H + ", " + png.length + " bytes -> " + SHEET);
