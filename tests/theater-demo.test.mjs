// The Theater's sample story, runtime/samples/theater-demo.zip (tools/make-theater-demo.mjs): a fresh build is the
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
const FILE = join(ROOT, "runtime/samples/theater-demo.zip");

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

test("the pack: both languages compiled, every tag known, every file there, pictures in the four tones", async () => {
  const p = await pack();
  assert.equal(JSON.stringify(p.issues), "[]");
  assert.equal(p.stories.zh.kind, "json"); assert.equal(p.stories.en.kind, "json");
  for (const lang of ["zh", "en"]) {
    const s = p.stories[lang], rep = SP.report(SP.scan(s.text), { parse: tags.parse, assets: p.assets, from: s.path });
    assert.equal(JSON.stringify(rep.unknown), "{}", lang);
    assert.equal(JSON.stringify(rep.missing), "[]", lang);
    assert.equal(Play.layout(rep), "stage");
  }
  assert.ok(p.assets.includes("pics/outside.zh.png") && p.assets.includes("pics/outside.en.png"));
  assert.ok(p.assets.includes("music/pillar.mml") && p.assets.includes("sounds/horn.mml"));
  /* every picture is a 160 x 90 palette PNG of exactly the four tones, which the theater shows pixel for pixel */
  const u8 = new Uint8Array(readFileSync(FILE));
  for (const e of Z.list(u8).filter((e) => /\.png$/.test(e.name))) {
    const b = Buffer.from(await Z.read(u8, e, null, crc32));
    assert.equal(b.readUInt32BE(16), 160, e.name); assert.equal(b.readUInt32BE(20), 90, e.name);
    assert.equal(b[25], 3, e.name + " is a palette PNG");
    const plte = b.indexOf("PLTE");
    assert.equal(b.subarray(plte + 4, plte + 16).toString("hex"), "1f2a144a5a327d8a58a3ad7e", e.name);
  }
});

/* every way through: the two choices make four readings */
function play(text, picks) {
  const run = Play.runner(new ink.Story(text)), seen = { chapters: [], sms: 0, bgs: new Set(), sfx: 0, music: null };
  let s, n = 0, k = 0;
  while (n++ < 400) {
    s = run.next();
    if (s.type === "end") break;
    if (s.type === "choices") { run.choose(s.list[picks[k++]].i); continue; }
    if (s.chapter) seen.chapters.push(s.chapter.title);
    if (s.sms) seen.sms++;
    if (s.sfx) seen.sfx += s.sfx.length;
    seen.bgs.add(run.stage.bg);
    if (run.stage.music) seen.music = run.stage.music.src;
    if (s.end) seen.end = s.end;
  }
  seen.last = s;
  return seen;
}
test("each language plays every way through to the end, with its chapters, texts, sounds and end song", async () => {
  const p = await pack();
  for (const lang of ["zh", "en"]) {
    for (const picks of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const seen = play(p.stories[lang].text, picks), tag = lang + " " + picks;
      assert.equal(seen.last.type, "end", tag);
      assert.deepEqual(seen.chapters, lang === "zh" ? ["序章", "第一章", "第二章", "终章"] : ["Prologue", "Chapter One", "Chapter Two", "Last Chapter"], tag);
      assert.equal(seen.end, lang === "zh" ? "三号柱子" : "Pillar Three", tag);
      assert.equal(seen.sms, 6, tag);
      assert.equal(seen.sfx, 5, tag);
      assert.equal(seen.music, "music/pillar.mml", tag);
      assert.ok(seen.bgs.has("pics/outside." + lang + ".png"), tag);
      /* the window while the train pulls out follows the choice: open, or still behind the glass */
      assert.ok(seen.bgs.has(picks[1] === 0 ? "pics/window-5.png" : "pics/window-6.png"), tag);
    }
  }
});

test("the speakers: lines with a name before the colon are spoken, the rest is narration", async () => {
  const p = await pack();
  const run = Play.runner(new ink.Story(p.stories.zh.text)), who = new Set();
  let s, n = 0, sawReply = false;
  while (n++ < 400 && (s = run.next()).type !== "end") {
    if (s.type === "choices") { run.choose(s.list[0].i); continue; }
    if (s.who) who.add(s.who);
    if (s.runs && s.runs.map((r) => r.t).join("") === "你回：吃了。") { sawReply = true; assert.equal(s.who, null); }
  }
  /* 妈 only ever texts: her name comes from "# sms: 妈" (runtime 1.21.10) */
  assert.deepEqual([...who].sort(), ["你", "列车员", "妈", "爸", "老周"].sort());
  assert.ok(sawReply, "the narration line with a colon stays narration");
});
