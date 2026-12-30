#!/usr/bin/env node
// THE build command for an app. Fills, in this order, each with a stripped copy (tools/strip-js.mjs: no comments,
// no spare whitespace, every token kept; the repo keeps the commented sources, decisions.md section 87):
//   <script data-src="src/x.js"></script>   the app's own source files (src/ folder)
//   <script data-lo-3d="1.0.0"></script>    sdk/lo-3d.js
//   <script data-lo-game="1.2.0"></script>  sdk/lo-game.js, then a pixel-font block with only the glyphs used
//   <script data-lo-title="0.1.2"></script> sdk/lo-title.js (the shared title screen; the font block follows the
//                                           later of the lo-game and lo-title blocks)
//   <script data-lo-agents="0.1.0"></script> sdk/lo-agents.js (the AI harness kit; draws nothing, takes no font)
//   <script data-lo-streets="0.1.0"></script> sdk/lo-streets.js (a street plan of PAD.streets into a map to ride; draws nothing)
//   <script data-lo-learn="0.1.0"></script> sdk/lo-learn.js (the shared learning kit; its letters come from the
//                                           lo-title font block, so an app with it keeps a data-lo-title block too)
//   <script data-lo-course="0.1.0"></script> sdk/lo-course.js (the shared scene-course player; it uses LoLearn when
//                                           it loads, so its block comes after data-lo-learn and beside data-lo-title)
// Run it again whenever src/ or the app's text changes. Re-running is safe (filled blocks are replaced).
// Usage: node tools/bundle-app.mjs registry/apps/<id> [more dirs...]
//        node tools/bundle-app.mjs --hash     (the version and the hashes of sdk/lo-game.js, lo-3d.js, lo-title.js, lo-learn.js
//                                              and lo-course.js — the last only once it exists — the file, then its stripped
//                                              copy: both go in sdk/<name>.versions.json, as "1.5.0" and "1.5.0 min")
// tools/lo-game.mjs is the same tool under its old name.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { LIB, LIB_VERSION, LIB3D, LIB3D_VERSION, LIBT, LIBT_VERSION, LIBL, LIBL_VERSION, LIBC, LIBC_VERSION, LIBA, LIBA_VERSION, LIBA_BLOCK, LIBS, LIBS_VERSION, LIBS_BLOCK, LIB_BLOCK, LIB3D_BLOCK, LIBT_BLOCK, LIBL_BLOCK, LIBC_BLOCK, SRC_BLOCK, build, sha, strip } from "./lo-game-lib.mjs";

const name = process.argv[1].replace(/^.*[\\/]/, "");
/* sdk/lo-course.js is still being written: its checks only apply once the file is there */
const hasCourse = existsSync(join(import.meta.dirname, "..", "sdk", "lo-course.js"));
if (!LIB_VERSION) { console.error("sdk/lo-game.js has no VERSION"); process.exit(2); }
if (!LIB3D_VERSION) { console.error("sdk/lo-3d.js has no VERSION"); process.exit(2); }
if (!LIBL_VERSION) { console.error("sdk/lo-learn.js has no VERSION"); process.exit(2); }
if (!LIBA_VERSION) { console.error("sdk/lo-agents.js has no VERSION"); process.exit(2); }
if (/<\/script/i.test(LIBA)) { console.error("sdk/lo-agents.js must not contain </script"); process.exit(2); }
if (!LIBS_VERSION) { console.error("sdk/lo-streets.js has no VERSION"); process.exit(2); }
if (/<\/script/i.test(LIBS)) { console.error("sdk/lo-streets.js must not contain </script"); process.exit(2); }
if (hasCourse && !LIBC_VERSION) { console.error("sdk/lo-course.js has no VERSION"); process.exit(2); }
if (/<\/script/i.test(LIB)) { console.error("sdk/lo-game.js must not contain </script"); process.exit(2); }
if (/<\/script/i.test(LIB3D)) { console.error("sdk/lo-3d.js must not contain </script"); process.exit(2); }
if (/<\/script/i.test(LIBL)) { console.error("sdk/lo-learn.js must not contain </script"); process.exit(2); }
if (hasCourse && /<\/script/i.test(LIBC)) { console.error("sdk/lo-course.js must not contain </script"); process.exit(2); }
const args = process.argv.slice(2);
if (args[0] === "--hash") {
  const libs = [["lo-game", LIB_VERSION, LIB], ["lo-3d", LIB3D_VERSION, LIB3D], ["lo-title", LIBT_VERSION, LIBT], ["lo-learn", LIBL_VERSION, LIBL], ["lo-agents", LIBA_VERSION, LIBA], ["lo-streets", LIBS_VERSION, LIBS]];
  if (hasCourse) libs.push(["lo-course", LIBC_VERSION, LIBC]);
  for (const [n, v, src] of libs) {
    console.log(`${n} ${v} ${sha(src)}`);
    console.log(`${n} ${v} min ${sha(strip(src))}`);
  }
  process.exit(0);
}
if (!args.length) { console.error(`usage: node tools/${name} registry/apps/<id> [...]`); process.exit(2); }
let failed = 0;
for (const dir of args) {
  const file = join(dir, "index.html");
  const html = readFileSync(file, "utf8");
  let out;
  try { out = build(html, dir); } catch (e) { console.log(`error ${dir}: ${e.message}`); failed++; continue; }
  if (out === null) { console.log(`skip  ${dir}: no data-src, data-lo-3d, data-lo-game, data-lo-title or data-lo-learn block`); failed++; continue; }
  writeFileSync(file, out);
  const did = [];
  const nSrc = (html.match(new RegExp(SRC_BLOCK.source, "g")) || []).length;
  if (nSrc) did.push(`${nSrc} src file${nSrc > 1 ? "s" : ""}`);
  if (LIB3D_BLOCK.test(html)) did.push(`lo-3d ${LIB3D_VERSION}`);
  if (LIB_BLOCK.test(html)) did.push(`lo-game ${LIB_VERSION}`);
  if (LIBT_BLOCK.test(html)) did.push(`lo-title ${LIBT_VERSION}`);
  if (LIBL_BLOCK.test(html)) did.push(`lo-learn ${LIBL_VERSION}`);
  if (LIBC_BLOCK.test(html)) did.push(`lo-course ${LIBC_VERSION}`);
  if (LIBA_BLOCK.test(html)) did.push(`lo-agents ${LIBA_VERSION}`);
  if (LIBS_BLOCK.test(html)) did.push(`lo-streets ${LIBS_VERSION}`);
  if (LIB_BLOCK.test(html) || LIBT_BLOCK.test(html)) {
    const n = (out.match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/) || [])[1];
    did.push(`${n ? Object.keys(JSON.parse(n).glyphs).length : 0} glyphs`);
  }
  console.log(`ok    ${dir}: ${did.join(", ")}`);
}
process.exit(failed ? 1 : 0);
