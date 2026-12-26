#!/usr/bin/env node
// Writes registry/apps/two-pies/src/font.js: lopix12 cut down for an app whose player types words of their own. A
// data-lo-font block holds only the letters an app's source uses; here it has to be any everyday word, so this keeps
// Latin, punctuation and the 3,755 characters of GB 2312's first level (what a word the player types is made of; a rarer
// one falls back to the system font), as one string of bits. OFL, like the font: the licence travels inside the file.
// Usage: node tools/lopix12-pack.mjs          (tests/two-pies.test.mjs checks the file is what this makes)
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(import.meta.dirname, "..");
export const OUT = join(ROOT, "registry/apps/two-pies/src/font.js");
/* characters of the first set that are not GB 2312 level one */
const MORE = "、。，！？：；…·「」『』（）《》“”‘’—～￥←→↑↓×＋－嗯啵噢";

export function pack() {
  const { glyphs, cell } = JSON.parse(readFileSync(join(ROOT, "sdk/fonts/lopix12.json"), "utf8"));
  const gb = new TextDecoder("gb18030");
  const want = new Set();
  for (let c = 32; c < 0x180; c++) want.add(String.fromCharCode(c));
  for (const c of MORE) want.add(c);
  for (let a = 0xb0; a <= 0xd7; a++) for (let b = 0xa1; b <= 0xfe; b++) want.add(gb.decode(Uint8Array.of(a, b)));
  const chars = [...want].filter((c) => glyphs[c]).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  let widths = "", bits = "";
  for (const c of chars) {
    const [w, b64] = glyphs[c].split(":");
    widths += (+w).toString(16);
    bits += [...Buffer.from(b64, "base64")].map((x) => x.toString(2).padStart(8, "0")).join("").slice(0, w * cell);
  }
  const bytes = Buffer.from(bits.match(/.{1,8}/g).map((s) => parseInt(s.padEnd(8, "0"), 2)));
  const licence = readFileSync(join(ROOT, "sdk/fonts/LICENSE-lopix12.txt"), "utf8").trim();
  return `/* lopix12, a part of it, packed by tools/lopix12-pack.mjs; do not edit.\n\n${licence.replaceAll("*/", "* /")}\n*/\n`
    + `var TP_FONT = {\n  h: ${cell},\n  chars: ${JSON.stringify(chars.join(""))},\n  widths: "${widths}",\n  bits: "${bytes.toString("base64")}"\n};\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = pack();
  writeFileSync(OUT, s);
  console.log(`${OUT}: ${s.length} characters`);
}
