#!/usr/bin/env node
// THE build command for an app. Fills, in this order, each with a stripped copy (tools/strip-js.mjs: no comments,
// no spare whitespace, every token kept; the repo keeps the commented sources, decisions.md section 87):
//   <script data-src="src/x.js"></script>   the app's own source files (src/ folder)
//   <script data-lo-3d="1.0.0"></script>    sdk/lo-3d.js
//   <script data-lo-game="1.2.0"></script>  sdk/lo-game.js, then a pixel-font block with only the glyphs used
//   <script data-lo-title="0.1.2"></script> sdk/lo-title.js (the shared title screen; the font block follows the
//                                           later of the lo-game and lo-title blocks)
//   <script data-lo-learn="0.1.0"></script> sdk/lo-learn.js (the shared learning kit; its letters come from the
//                                           lo-title font block, so an app with it keeps a data-lo-title block too)
// Run it again whenever src/ or the app's text changes. Re-running is safe (filled blocks are replaced).
// Usage: node tools/bundle-app.mjs registry/apps/<id> [more dirs...]
//        node tools/bundle-app.mjs --hash     (the version and the hashes of sdk/lo-game.js, lo-3d.js, lo-title.js and lo-learn.js,
//                                              the file, then its stripped copy: both go in sdk/<name>.versions.json,
//                                              as "1.5.0" and "1.5.0 min")
// tools/lo-game.mjs is the same tool under its old name.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIB, LIB_VERSION, LIB3D, LIB3D_VERSION, LIBT, LIBT_VERSION, LIBL, LIBL_VERSION, LIB_BLOCK, LIB3D_BLOCK, LIBT_BLOCK, LIBL_BLOCK, SRC_BLOCK, build, sha, strip } from "./lo-game-lib.mjs";

const name = process.argv[1].replace(/^.*[\\/]/, "");
if (!LIB_VERSION) { console.error("sdk/lo-game.js has no VERSION"); process.exit(2); }
if (!LIB3D_VERSION) { console.error("sdk/lo-3d.js has no VERSION"); process.exit(2); }
if (!LIBL_VERSION) { console.error("sdk/lo-learn.js has no VERSION"); process.exit(2); }
if (/<\/script/i.test(LIB)) { console.error("sdk/lo-game.js must not contain </script"); process.exit(2); }
if (/<\/script/i.test(LIB3D)) { console.error("sdk/lo-3d.js must not contain </script"); process.exit(2); }
if (/<\/script/i.test(LIBL)) { console.error("sdk/lo-learn.js must not contain </script"); process.exit(2); }
const args = process.argv.slice(2);
if (args[0] === "--hash") {
  for (const [n, v, src] of [["lo-game", LIB_VERSION, LIB], ["lo-3d", LIB3D_VERSION, LIB3D], ["lo-title", LIBT_VERSION, LIBT], ["lo-learn", LIBL_VERSION, LIBL]]) {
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
  if (LIB_BLOCK.test(html) || LIBT_BLOCK.test(html)) {
    const n = (out.match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/) || [])[1];
    did.push(`${n ? Object.keys(JSON.parse(n).glyphs).length : 0} glyphs`);
  }
  console.log(`ok    ${dir}: ${did.join(", ")}`);
}
process.exit(failed ? 1 : 0);
