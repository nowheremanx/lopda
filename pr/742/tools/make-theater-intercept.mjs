#!/usr/bin/env node
// Builds the Theater's second sample, runtime/samples/the-intercept.zip (decisions.md section 115.3): The Intercept by inkle
// (MIT, github.com/inkle/the-intercept) with a Chinese translation made for Lo-PDA. Words only, no pictures or sounds, so the
// theater shows it as a page. The pack carries the two Ink sources (checked here with the runtime's own inkjs; the theater
// compiles them on import) and the licence. A stored zip through runtime/zip.js, a fixed date, so a build is byte for byte.
//   node tools/make-theater-intercept.mjs            writes the file
//   node tools/make-theater-intercept.mjs --check    exits 1 if the file in the repo differs from a fresh build
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { compile } from "./make-theater-demo.mjs";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "runtime/samples/the-intercept.zip");
const SRC = join(ROOT, "tools/theater-intercept");
const FILES = ["story.zh.ink", "story.en.ink", "LICENSE.txt"];

const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(join(ROOT, "runtime/negative.js"), "utf8"), ctx);
vm.runInContext(readFileSync(join(ROOT, "runtime/zip.js"), "utf8"), ctx);

export function build() {
  const t = new Date(2026, 11, 20, 12, 0, 0).getTime();
  const entries = FILES.map((name) => {
    const text = readFileSync(join(SRC, name), "utf8");
    if (/\.ink$/.test(name)) compile(text, name);
    return { name, data: new TextEncoder().encode(text), time: t };
  });
  return ctx.LopdaZip.write(entries, ctx.LopdaNegative.crc32);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const out = build();
  if (process.argv.includes("--check")) {
    const now = readFileSync(OUT);
    if (Buffer.compare(Buffer.from(out), now)) { console.error("runtime/samples/the-intercept.zip is not a fresh build"); process.exit(1); }
    console.log("ok");
  } else { writeFileSync(OUT, out); console.log("wrote", OUT, out.length, "bytes"); }
}
