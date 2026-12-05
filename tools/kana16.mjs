#!/usr/bin/env node
/* tools/kana16.mjs: the kana of DotGothic16 (SIL OFL 1.1, runtime/fonts/) as a 16-dot bitmap font for the kana app.
   lopix12 draws kana on a 12-dot grid, where the voicing marks of ぞ or ブ are two or three dots and blur into the
   letter. DotGothic16 was drawn on a 16-dot grid, so its kana keep the marks apart. The app's canvas draws letters
   from bitmaps (sdk/UI.md 13), so this tool renders each kana in Chromium at 10 device pixels a dot, finds the dot
   grid of that glyph (its phase can be half a dot off), and keeps one bit per dot.

   Output: registry/apps/kana-cards/src/kana16.js, the same "width:base64" rows as sdk/fonts/lopix12.json, cell 16.
   Usage: node tools/kana16.mjs   (needs Playwright with Chromium; serves the repo itself on a free port)

   --app=<id> (a lo-course app, today japanese-travel) writes registry/apps/<id>/src/ja12.js instead, var Ja12, with
   ー and every kana or kanji its course/*.json and src/*.js use that lopix12 lacks (焼, 鳥, 計: lopix12 is a
   Simplified Chinese font), each squeezed from 16 dots to lopix12's 12 in a 13-row cell. A line holding one of
   them is typed in the phone's font (lo-learn's opts.big), so no letter of it is ever blank; the bitmap only
   measures it (and shows under a dimmed dialog), at lopix12's size, so the line takes the room a lopix12 line
   would: a 16-dot cell made every tile of an order drill taller and pushed the readings off the smallest screen.
   Run it again after the course's text changes; tests/japanese-travel.test.mjs checks that nothing is missing. */
import { createServer } from "node:http";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join, normalize, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = (process.argv.find((a) => a.startsWith("--app=")) || "").slice(6);
if (APP && !/^[a-z0-9-]+$/.test(APP)) throw new Error("kana16: bad --app " + APP);
const OUT = join(ROOT, APP ? "registry/apps/" + APP + "/src/ja12.js" : "registry/apps/kana-cards/src/kana16.js");
const HIRA = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";
const KATA = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポ";
const CHARS = APP ? await appChars(APP) : HIRA + KATA + "ー";

/* --app: the letters the app's own text uses that a 16-dot Japanese line needs (see the header), in code order */
async function appChars(id) {
  const dir = join(ROOT, "registry/apps", id), lopix = JSON.parse(await readFile(join(ROOT, "sdk/fonts/lopix12.json"), "utf8")).glyphs;
  let text = "";
  for (const sub of ["course", "src"]) {
    for (const f of (await readdir(join(dir, sub)).catch(() => [])).sort()) {
      if (f === "ja12.js" || !/\.(json|js)$/.test(f)) continue;
      text += await readFile(join(dir, sub, f), "utf8");
    }
  }
  const set = new Set("ー");
  for (const ch of text) if (/[\u3041-\u30fe\u3005\u4e00-\u9fff]/.test(ch) && !lopix[ch]) set.add(ch);
  return Array.from(set).sort().join("");
}

const types = { ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html" };
const server = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    const body = path === "/" ? "<!doctype html><link rel=stylesheet href=/runtime/fonts/fonts.css><body>" : await readFile(join(ROOT, path));
    res.writeHead(200, { "content-type": types[extname(path)] || "text/html" });
    res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("http://127.0.0.1:" + server.address().port + "/");
const glyphs = await page.evaluate(async (chars) => {
  await document.fonts.load("160px DotGothic16", chars);
  const S = 240, D = 10, BASE = 200, X0 = 20;
  const c = document.createElement("canvas"); c.width = S; c.height = S;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.font = "160px DotGothic16"; x.textBaseline = "alphabetic"; x.fillStyle = "#000";
  const out = {};
  for (const ch of Array.from(chars)) {
    x.clearRect(0, 0, S, S); x.fillText(ch, X0, BASE);
    const d = x.getImageData(0, 0, S, S).data;
    const on = (px, py) => d[(py * S + px) * 4 + 3] > 127;
    /* the phase where every dot is all ink or all paper: count the device pixels that disagree with their dot */
    let best = null;
    for (let fx = 0; fx < D; fx++) for (let fy = 0; fy < D; fy++) {
      let bad = 0;
      for (let r = 0; r < 18; r++) for (let q = 0; q < 18; q++) {
        let n = 0;
        for (let a = 1; a < D - 1; a++) for (let b = 1; b < D - 1; b++) n += on(X0 - D + fx + q * D + b, BASE - 16 * D + fy + r * D + a) ? 1 : 0;
        bad += Math.min(n, 64 - n);
      }
      if (!best || bad < best.bad) best = { fx, fy, bad };
    }
    const rows = [];
    for (let r = 0; r < 18; r++) {
      const row = [];
      for (let q = 0; q < 18; q++) {
        let n = 0;
        for (let a = 1; a < D - 1; a++) for (let b = 1; b < D - 1; b++) n += on(X0 - D + best.fx + q * D + b, BASE - 16 * D + best.fy + r * D + a) ? 1 : 0;
        row.push(n > 32 ? 1 : 0);
      }
      rows.push(row);
    }
    out[ch] = { rows, bad: best.bad };
  }
  return out;
}, CHARS);
await browser.close();
server.close();

/* one vertical window of 16 rows for every glyph, so the kana share a baseline; each glyph trimmed left and right */
let top = 99, bottom = -1;
for (const ch in glyphs) glyphs[ch].rows.forEach((row, r) => { if (row.some(Boolean)) { top = Math.min(top, r); bottom = Math.max(bottom, r); } });
if (bottom - top + 1 > 16) throw new Error("kana taller than 16 dots: " + (bottom - top + 1));
top = Math.max(0, bottom - 15);
const entries = [];
for (const ch of Array.from(CHARS)) {
  const rows = glyphs[ch].rows.slice(top, top + 16);
  let l = 99, r = -1;
  rows.forEach((row) => row.forEach((b, q) => { if (b) { l = Math.min(l, q); r = Math.max(r, q); } }));
  /* a full-width letter keeps at least 12 dots, so ー and narrow kana still take a kana's room */
  while (r - l + 1 < 12) { if (l > 0) l--; if (r - l + 1 < 12) r++; }
  let w = r - l + 1, bits = [];
  if (APP) {
    /* 16 dots to 12: a dot is ink when any of the 16-dot dots that fall on it is, rows 1-12 of a 13-row cell
       (lopix12's kana leave row 0 empty the same way) */
    const nw = Math.max(1, Math.round(w * 0.75)), out = [];
    for (let y = 0; y < 13; y++) out.push(new Array(nw).fill(0));
    rows.forEach((row, y) => { for (let q = l; q <= r; q++) if (row[q]) out[1 + Math.min(11, Math.floor(y * 12 / 16))][Math.min(nw - 1, Math.floor((q - l) * nw / w))] = 1; });
    w = nw;
    out.forEach((row) => row.forEach((b) => bits.push(b)));
  } else rows.forEach((row) => { for (let q = l; q <= r; q++) bits.push(row[q] || 0); });
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) bytes[i >> 3] |= 0x80 >> (i & 7); });
  entries.push(JSON.stringify(ch) + ":" + JSON.stringify(w + ":" + bytes.toString("base64")));
  if (glyphs[ch].bad > 400) console.warn("kana16: " + ch + " does not sit on a dot grid (" + glyphs[ch].bad + ")");
}
/* the licence travels with the bitmaps: an installed app is one file, away from the repo's licence files */
const ofl = (await readFile(join(ROOT, "runtime/fonts/OFL-DotGothic16.txt"), "utf8")).trim().replace(/\*\//g, "* /");
const NAME = APP ? "Ja12" : "Kana16", CELL = APP ? 13 : 16;
const HEAD = APP ? APP + ": the letters lopix12 lacks (ー, 焼, 鳥, 計...), of DotGothic16 squeezed to lopix12's 12 dots, made by tools/kana16.mjs --app=" + APP + " (do not edit by hand)."
  : "五十音图 / Kana: the kana of DotGothic16 as a 16-dot bitmap font, made by tools/kana16.mjs (do not edit by hand).";
const src = `/* ${HEAD}
   These bitmaps are a modified version of DotGothic16 and stay under its licence, the SIL Open Font License 1.1,
   copied in full below; the rest of the app is MIT.
   Each entry is "width:base64" of ${CELL} rows of bits, row by row, the format of sdk/fonts/lopix12.json.

${ofl}
*/
var ${NAME} = { cell: ${CELL}, glyphs: {
${entries.map((e) => "  " + e).join(",\n")}
} };
`;
await writeFile(OUT, src);
console.log("kana16: " + entries.length + " glyphs, " + src.length + " bytes -> " + OUT);
