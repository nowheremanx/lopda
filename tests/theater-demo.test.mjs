// The Theater's sample story, runtime/samples/theater-demo.lostory (tools/make-theater-demo.mjs): a fresh build is the
// file in the repo, the pack is found and checked as an import would, every tag is one the theater knows, every
// picture is in the pack, and both languages play to each ending.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, runScript } from "./helpers.mjs";
import { build } from "../tools/make-theater-demo.mjs";

const tags = runScript("runtime/inktags.js").LopdaInkTags;
const SP = runScript("runtime/storypack.js").LopdaStoryPack;
const Play = runScript("runtime/theater-play.js", { LopdaInkTags: tags }).LopdaTheaterPlay;
const ink = runScript("runtime/vendor/inkjs/ink-full.js", {}).inkjs;
const Z = runScript("runtime/zip.js", { TextDecoder, TextEncoder }).LopdaZip;
const crc32 = runScript("runtime/negative.js").LopdaNegative.crc32;
const FILE = join(ROOT, "runtime/samples/theater-demo.lostory");

test("the sample in the repo is a fresh build of tools/theater-demo", () => {
  assert.equal(Buffer.compare(Buffer.from(build()), readFileSync(FILE)), 0, "run node tools/make-theater-demo.mjs");
});

async function pack() {
  const u8 = new Uint8Array(readFileSync(FILE)), list = Z.list(u8), files = [];
  for (const e of list) {
    const f = { path: e.name };
    if (/\.(json|ink)$/.test(e.name)) f.text = new TextDecoder().decode(new Uint8Array(await Z.read(u8, e, null, crc32)));
    files.push(f);
  }
  return SP.fromFiles(files);
}

test("the pack: both languages compiled, every tag known, every picture there, figures by name", async () => {
  const p = await pack();
  assert.equal(JSON.stringify(p.issues), "[]");
  assert.equal(p.stories.zh.kind, "json"); assert.equal(p.stories.en.kind, "json");
  for (const lang of ["zh", "en"]) {
    const s = p.stories[lang], rep = SP.report(SP.scan(s.text), { parse: tags.parse, assets: p.assets, from: s.path });
    assert.equal(JSON.stringify(rep.unknown), "{}", lang);
    assert.equal(JSON.stringify(rep.missing), "[]", lang);
    assert.equal(Play.layout(rep), "stage");
  }
  assert.ok(p.assets.includes("cast/司机.png") && p.assets.includes("cast/Driver.png"));
});

test("each language plays to both endings, with its chapter card, sms and the driver on stage", async () => {
  const p = await pack();
  for (const lang of ["zh", "en"]) {
    for (const pick of [0, 1]) {
      const run = Play.runner(new ink.Story(p.stories[lang].text));
      let s, sawSms = false, sawDriver = false, chapter = null, end = null, n = 0;
      while (n++ < 60) {
        s = run.next();
        if (s.type === "end") break;
        if (s.type === "choices") { run.choose(s.list[s.list.length > 1 && n > 6 ? pick : 0].i); continue; }
        if (s.chapter) chapter = s.chapter.title;
        if (s.sms) sawSms = true;
        if (run.stage.figs.some((f) => f.who === (lang === "zh" ? "司机" : "Driver"))) sawDriver = true;
        if (s.end) end = s.end;
      }
      assert.equal(s.type, "end", lang + " ends");
      assert.equal(chapter, lang === "zh" ? "末班车" : "The Last Bus");
      assert.ok(sawSms && sawDriver, lang);
      const want = lang === "zh" ? ["回家", "有人来接"] : ["Home", "Someone came"];
      assert.equal(end || s.title, want[pick], lang + " " + pick);
    }
  }
});
