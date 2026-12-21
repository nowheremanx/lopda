// sdk/LO-STORY.md is the story pack interface for the theater (剧场). These checks hold it to the code, so a tag, a
// size or a sound added on one side fails here until the other side says the same; and its example pack must import
// and play with the real engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, runScript } from "./helpers.mjs";

const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
const DOC = read("sdk/LO-STORY.md");
const FLAT = DOC.replace(/\s+/g, " ");   /* for phrases the doc wraps over two lines */
const TAGS_SRC = read("runtime/inktags.js");
const THEATER_SRC = read("runtime/apps/theater.js");
const T = runScript("runtime/inktags.js").LopdaInkTags;
const SP = runScript("runtime/storypack.js").LopdaStoryPack;
const PLAY = runScript("runtime/theater-play.js", { LopdaInkTags: T }).LopdaTheaterPlay;

/* one numbered section of the doc: from "## n." to the next "## " heading */
function section(n) {
  const at = DOC.indexOf("\n## " + n + ". ");
  assert.ok(at >= 0, "LO-STORY.md has a section " + n);
  const end = DOC.indexOf("\n## ", at + 4);
  return DOC.slice(at, end < 0 ? DOC.length : end);
}
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const sorted = (a) => [...new Set(a)].sort();

/* the names parse() knows: every `case "x":` of its switch and the bare words it returns early */
function codeTags() {
  const body = TAGS_SRC.slice(TAGS_SRC.indexOf("function parse(tag)"), TAGS_SRC.indexOf("function speaker("));
  const cases = [...body.matchAll(/case "([a-z_]+)":/g)].map((m) => m[1]);
  const bare = [...body.matchAll(/if \(prop === "([a-z_]+)"\) return/g)].map((m) => m[1]);
  return { all: sorted(cases.concat(bare)), bare: sorted(bare) };
}

test("the doc's tag table names exactly the tags runtime/inktags.js reads", () => {
  const rows = section(4).split("\n").filter((l) => l.startsWith("| `"));
  const doc = sorted(rows.flatMap((r) => ticks(r.split("|")[1])));
  const code = codeTags();
  assert.ok(code.all.length > 30, "found the parser's tags");
  assert.deepEqual(doc, code.all, "tags in LO-STORY.md section 4 vs runtime/inktags.js parse()");
  /* every name the doc lists parses to something known, and a made-up one does not */
  const SAMPLE = { ambience: "rain", ambient: "rain", weather: "snow" };
  for (const n of doc) {
    const t = T.parse(code.bare.includes(n) ? n : n + ": " + (SAMPLE[n] || "x"));
    assert.notEqual(t.kind, "unknown", n);
  }
  assert.equal(T.parse("no_such_tag: x").kind, "unknown");
});

test("the doc names the bare-word tags and every place a figure can stand", () => {
  const s = section(4);
  const at = s.indexOf("bare words with no colon");
  assert.ok(at >= 0, "the sentence on bare words");
  const next = s.slice(at).split(";")[0];
  assert.deepEqual(sorted(ticks(next)), codeTags().bare);
  const pos = /var POSITIONS = \{([^}]*)\}/.exec(TAGS_SRC)[1];
  const keys = [...pos.matchAll(/(\w+):/g)].map((m) => m[1]);
  const show = s.split("\n").find((l) => l.startsWith("| `show`"));
  for (const k of keys) assert.match(show, new RegExp("\\b" + k + "\\b"), "show row names " + k);
});

test("moods, named sounds and ambience presets agree across the doc, the tag parser, the theater and the chip", () => {
  const rows = section(6).split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Kind") && !l.startsWith("| ---"));
  const cell = (label) => sorted(ticks(rows.find((r) => r.includes(label)).split("|")[2]));
  const theaterMoods = [...THEATER_SRC.slice(THEATER_SRC.indexOf("var MOODS={")).split("};")[0].matchAll(/^\s*(\w+):\{bpm/gm)].map((m) => m[1]);
  assert.deepEqual(sorted(theaterMoods), sorted(T.MOODS), "theater.js mood songs vs inktags.js MOODS");
  assert.deepEqual(cell("Moods"), sorted(T.MOODS));
  const appSfx = JSON.parse(/var APP_SFX=(\[[^\]]*\])/.exec(read("runtime/core.js"))[1]);
  assert.deepEqual(cell("Named sounds"), sorted(appSfx));
  const chipAmb = JSON.parse(/var AMBIENCES=(\[[^\]]*\])/.exec(read("runtime/chip.js"))[1]);
  assert.deepEqual(sorted(T.AMBIENCES), sorted(chipAmb), "inktags.js AMBIENCES vs chip.js");
  assert.deepEqual(cell("Presets"), sorted(T.AMBIENCES));
});

test("the stage, figure and Ink version numbers in the doc are the code's", () => {
  const m = /var W=(\d+), H=(\d+), FIG_W=(\d+), FIG_H=(\d+)/.exec(THEATER_SRC);
  assert.ok(m, "theater.js stage constants");
  assert.ok(FLAT.includes(m[1] + " × " + m[2]), "stage " + m[1] + " × " + m[2]);
  assert.ok(FLAT.includes(m[3] + " × " + m[4]), "figure " + m[3] + " × " + m[4]);
  const p = /var POS=\{left:(\d+), center:(\d+), right:(\d+)\}/.exec(THEATER_SRC);
  assert.ok(FLAT.includes("x = " + p[1] + " (left), " + p[2] + " (center) and " + p[3] + " (right)"), "figure places");
  assert.ok(FLAT.includes("N must be " + SP.INK_MIN + " to " + SP.INK_MAX), "ink versions");
  const cur = /inkVersionCurrent=(\d+)/.exec(read("runtime/vendor/inkjs/ink-full.js"))[1];
  assert.ok(FLAT.includes("the compiler in the Theater writes " + cur), "compiler version");
});

test("the doc's chip-file examples are a song and an effect the theater plays", () => {
  const blocks = [...section(6).matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  assert.equal(blocks.length, 2);
  assert.ok(blocks[0].p1 != null || blocks[0].tri != null, "a song has p1 or tri");
  assert.ok(blocks[1].wave, "an effect has a wave");
});

test("the doc's minimal pack imports and plays both ways with the real engine", () => {
  const s = section(10);
  const ink = runScript("runtime/vendor/inkjs/ink-full.js", {}).inkjs;
  const src = /```ink\n([\s\S]*?)```/.exec(s)[1];
  const tree = /```\n([\s\S]*?)```/.exec(s)[1].split("\n").slice(1).filter(Boolean);
  const assets = tree.map((l) => l.trim().split(/\s+/)[0]).filter((p) => p !== "story.ink");
  const mml = tree.find((l) => l.includes(".mml"));
  assert.ok(JSON.parse(mml.slice(mml.indexOf("{"))).wave, "the tree's .mml is an effect");

  const pack = SP.fromFiles([{ path: "story.ink", text: src }].concat(assets.map((p) => ({ path: p }))));
  assert.equal(pack.stories.any.kind, "ink");
  const c = new ink.Compiler(src);
  let json;
  try { json = c.Compile().ToJson(); } catch (e) { throw new Error(c.errors.join("\n") || String(e)); }
  const rep = SP.report(SP.scan(json), { parse: T.parse, assets, from: "story.ink" });
  assert.deepEqual(Object.keys(rep.unknown), [], "no unknown tags");
  assert.deepEqual([...rep.missing], [], "every path resolves");
  assert.equal(PLAY.layout(rep), "stage");
  for (const k of ["bg", "music", "ambience", "chapter", "show", "dim", "hide", "sfx", "end"]) assert.ok(rep.tags[k], "uses " + k);
  /* a figure by name finds its picture by file name */
  assert.ok(assets.some((a) => /(^|\/)Mei\.png$/.test(a)));

  const story0 = new ink.Story(json);
  /* the opening block's tags are Ink's global tags: the metadata among them, the stage's first tags too */
  const meta = {};
  for (const g of story0.globalTags) { const t = T.parse(g); if (t.kind === "meta") meta[t.name] = t.value; }
  assert.deepEqual(meta, { title: "The Last Bus", author: "Your Name", license: "CC-BY-4.0" });

  for (const [pick, ending] of [[0, "The Last Bus"], [1, "On Foot"]]) {
    const run = PLAY.runner(new ink.Story(json));
    let step = run.next(), ends = [];
    assert.equal(run.stage.bg, "pics/stop.png");
    assert.deepEqual(JSON.parse(JSON.stringify(step.chapter)), { title: "One", sub: "The Stop" });
    assert.equal(run.stage.music.mood, "night");
    for (let n = 0; n < 50 && step.type !== "end"; n++) {
      if (step.end) ends.push(step.end);
      if (step.type === "choices") { run.choose(step.list[pick].i); step = run.next(); continue; }
      if (step.who) assert.equal(step.who, "Mei");
      step = run.next();
    }
    assert.equal(step.type, "end");
    assert.deepEqual(ends, [ending]);
    assert.equal(step.title, ending);
  }
});
