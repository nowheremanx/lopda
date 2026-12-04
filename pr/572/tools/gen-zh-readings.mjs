// Builds the reading table of the Chinese course checker: one character's Mandarin readings, for every
// character of GB2312 level 1 and every character a zh course uses.
// Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
//
//   node tools/gen-zh-readings.mjs <path to Unihan_Readings.txt>      writes tools/data/zh-readings.json
//
// Unihan_Readings.txt comes from the Unicode Character Database's Unihan.zip
// (https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip), file Unihan_Readings.txt, Unicode
// License v3. Run once; the output is committed. What is kept, and why:
//   - the characters of GB2312 level 1 (the 3755 two-byte codes 0xB0A1..0xD7F9, decoded with gb18030)
//     plus every Han character in a zh course's registry/apps/<id>/course/*.json (a course is zh when
//     its course/course.json says {"target": "zh"}), so the checker covers ordinary words the author
//     may reach for and every character the course actually writes;
//   - kMandarin and kHanyuPinyin only: the modern standard readings and the Hanyu Da Cidian readings,
//     every one of them, deduplicated, tone marks kept (neutral tone unmarked). Nothing else in the
//     Unihan database is needed. A reading that a character does not have becomes a warning when
//     tools/learn-course.mjs checks the course (settle a polyphone per line with "read": {"还": "hái"}).
// Format: one JSON object on one line, character -> its readings separated by single spaces,
// {"一":"yī yí yì"}, sorted by code point; about 59 KB. The checker reads it; it is never shipped in an app.
// Licence: the licence text beside the input (license.txt) is copied to tools/data/LICENSE-unihan.txt.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "tools", "data");
const HAN = /\p{Unified_Ideograph}/u;

const input = process.argv[2];
if (!input) {
  console.error("usage: node tools/gen-zh-readings.mjs <path to Unihan_Readings.txt>");
  process.exit(2);
}
if (!existsSync(input)) {
  console.error(`${input}: not a file`);
  process.exit(2);
}

/* ---- the character set ---- */

/* GB2312 level 1: rows 16-55, the two-byte codes 0xB0A1..0xD7F9 (3755 characters) */
function gbLevel1() {
  const decoder = new TextDecoder("gb18030");
  const out = [];
  for (let lead = 0xb0; lead <= 0xd7; lead++) {
    for (let trail = 0xa1; trail <= 0xfe; trail++) {
      if (lead === 0xd7 && trail > 0xf9) continue;
      let ch;
      try { ch = decoder.decode(Buffer.from([lead, trail])); } catch { continue; }
      if (ch.length === 1 && ch !== "\ufffd") out.push(ch);
    }
  }
  return out;
}

/* every Han character a zh course's lesson JSON holds, in any string field */
function courseChars() {
  const out = new Set();
  const apps = join(ROOT, "registry", "apps");
  if (!existsSync(apps)) return out;
  const walk = (v) => {
    if (typeof v === "string") { for (const ch of v) if (HAN.test(ch)) out.add(ch); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === "object") Object.keys(v).forEach((k) => walk(v[k]));
  };
  for (const app of readdirSync(apps).sort()) {
    const courseDir = join(apps, app, "course");
    if (!existsSync(courseDir) || !statSync(courseDir).isDirectory()) continue;
    const meta = join(courseDir, "course.json");
    let zh = false;
    if (existsSync(meta)) { try { zh = JSON.parse(readFileSync(meta, "utf8")).target === "zh"; } catch { zh = false; } }
    if (!zh) continue;
    for (const f of readdirSync(courseDir).sort()) {
      if (!f.endsWith(".json") || f === "ids.json" || f === "course.json") continue;
      try { walk(JSON.parse(readFileSync(join(courseDir, f), "utf8"))); } catch { /* learn-course reports it */ }
    }
  }
  return out;
}

const chars = new Set(gbLevel1());
const course = courseChars();
for (const ch of course) chars.add(ch);

/* ---- the readings ---- */

const readings = new Map();   // character -> Set of readings
const text = readFileSync(input, "utf8");
for (const line of text.split("\n")) {
  const cols = line.split("\t");
  if (cols.length < 3) continue;
  if (!/^U\+[0-9A-F]{4,6}$/.test(cols[0])) continue;
  const ch = String.fromCodePoint(parseInt(cols[0].slice(2), 16));
  if (!chars.has(ch)) continue;
  let list = null;
  if (cols[1] === "kMandarin") {
    list = cols[2].split(/\s+/);
  } else if (cols[1] === "kHanyuPinyin") {
    /* "10011.060:bù,fǒu 10011.070:bú": the readings come after each location's colon */
    list = [];
    for (const part of cols[2].split(/\s+/)) {
      const colon = part.indexOf(":");
      if (colon >= 0) list.push(...part.slice(colon + 1).split(","));
    }
  }
  if (!list) continue;
  const set = readings.get(ch) || new Set();
  for (const r of list) {
    const v = r.trim().normalize("NFC");
    if (v) set.add(v);
  }
  readings.set(ch, set);
}

const sorted = [...chars].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
const table = {};
let readingCount = 0;
for (const ch of sorted) {
  const set = readings.get(ch);
  if (!set || !set.size) continue;
  const rs = [...set].sort();
  readingCount += rs.length;
  table[ch] = rs.join(" ");
}

mkdirSync(OUT, { recursive: true });
const file = join(OUT, "zh-readings.json");
/* one line: a per-character object with quoted readings is 10 KB more, and git sees the whole table change
   when a character is added anyway (the course characters are few) */
const json = JSON.stringify(table) + "\n";
writeFileSync(file, json);

const licence = join(dirname(resolve(input)), "license.txt");
if (existsSync(licence)) copyFileSync(licence, join(OUT, "LICENSE-unihan.txt"));
else console.error("license.txt is not beside the input; copy the Unicode licence to tools/data/LICENSE-unihan.txt");

const missing = course.size ? [...chars].filter((ch) => course.has(ch) && !readings.has(ch)) : [];
if (missing.length) console.error(`no Unihan reading for: ${missing.join("")}`);

console.log(`${sorted.length} characters (${gbLevel1().length} GB2312 level 1 + ${course.size} from courses)`);
console.log(`${Object.keys(table).length} characters kept, ${readingCount} readings`);
console.log(`wrote ${file} (${Buffer.byteLength(json)} bytes)`);
