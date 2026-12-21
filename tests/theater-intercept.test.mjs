// The Theater's second sample, runtime/samples/the-intercept.zip (tools/make-theater-intercept.mjs, decisions.md section 115.3):
// a fresh build is the file in the repo, inkle's MIT licence travels in it, both languages compile, carry their title,
// licence and content note as global tags the theater knows, and follow the same paths choice for choice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, runScript } from "./helpers.mjs";
import { build } from "../tools/make-theater-intercept.mjs";

const tags = runScript("runtime/inktags.js").LopdaInkTags;
const SP = runScript("runtime/storypack.js").LopdaStoryPack;
const ink = runScript("runtime/vendor/inkjs/ink-full.js", {}).inkjs;
const Z = runScript("runtime/zip.js", { TextDecoder, TextEncoder }).LopdaZip;
const crc32 = runScript("runtime/negative.js").LopdaNegative.crc32;
const FILE = join(ROOT, "runtime/samples/the-intercept.zip");

test("the second sample in the repo is a fresh build of tools/theater-intercept", () => {
  assert.equal(Buffer.compare(Buffer.from(build()), readFileSync(FILE)), 0, "run node tools/make-theater-intercept.mjs");
});

async function files() {
  const u8 = new Uint8Array(readFileSync(FILE)), out = {};
  for (const e of Z.list(u8)) out[e.name] = new TextDecoder().decode(new Uint8Array(await Z.read(u8, e, null, crc32)));
  return out;
}

test("the pack: inkle's licence, two Ink sources found as an import would, title, licence and note as known tags", async () => {
  const f = await files();
  assert.deepEqual(Object.keys(f).sort(), ["LICENSE.txt", "story.en.ink", "story.zh.ink"]);
  assert.match(f["LICENSE.txt"], /Copyright \(c\) 2016 inkle Ltd/);
  assert.match(f["LICENSE.txt"], /Permission is hereby granted, free of charge/);
  const p = SP.fromFiles(Object.keys(f).map((path) => ({ path, text: f[path] })));
  assert.equal(p.stories.zh.kind, "ink"); assert.equal(p.stories.en.kind, "ink");
  const want = { zh: "截获", en: "The Intercept" };
  for (const lang of ["zh", "en"]) {
    const story = new ink.Compiler(f["story." + lang + ".ink"]).Compile();
    const meta = {};
    for (const g of new ink.Story(story.ToJson()).globalTags) { const t = tags.parse(g); assert.equal(t.kind, "meta", g); meta[t.name] = t.value; }
    assert.equal(meta.title, want[lang]);
    assert.match(meta.license, /MIT/); assert.match(meta.license, /inkle/);
    assert.ok(meta.note && meta.note.length > 10, "a content note");
  }
});

test("the translation follows the original choice for choice", () => {
  const json = {};
  for (const l of ["en", "zh"]) json[l] = new ink.Compiler(readFileSync(join(ROOT, "tools/theater-intercept/story." + l + ".ink"), "utf8")).Compile().ToJson();
  const story = (lang) => new ink.Story(json[lang]);
  for (let seed = 1; seed <= 40; seed++) {
    const a = story("en"), b = story("zh"); let r = seed, lines = [0, 0];
    for (let n = 0; n < 400; n++) {
      while (a.canContinue) { a.Continue(); lines[0]++; }
      while (b.canContinue) { b.Continue(); lines[1]++; }
      assert.equal(a.currentChoices.length, b.currentChoices.length, "seed " + seed);
      if (!a.currentChoices.length) break;
      r = (r * 1103515245 + 12345) % 2147483648;
      const i = r % a.currentChoices.length;
      a.ChooseChoiceIndex(i); b.ChooseChoiceIndex(i);
    }
    assert.equal(lines[0], lines[1], "seed " + seed);
  }
});
