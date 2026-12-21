// runtime/theater-play.js: the theater's story runner, driven with the real inkjs engine (docs/design/theater.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const tags = runScript("runtime/inktags.js").LopdaInkTags;
const ctx = runScript("runtime/theater-play.js", { LopdaInkTags: tags });
const ink = runScript("runtime/vendor/inkjs/ink-full.js", {}).inkjs;
const Play = ctx.LopdaTheaterPlay;
const J = (x) => JSON.parse(JSON.stringify(x));
function story(lines) {
  const c = new ink.Compiler(lines.join("\n"));
  try { return new ink.Story(c.Compile().ToJson()); } catch (e) { throw new Error(c.errors.join("\n") || String(e)); }
}

const STATION = [
  "VAR waited = 0",
  "# chapter: 序章 / 晚点",
  "# bg: pics/station.png",
  "# music: music/rain.mp3",
  "# ambience: rain 0.7",
  "八月底，雨下了一整天。",
  "爸：不急。 # show: 爸 left",
  "# show: 老周 right slide",
  "老周：K728 晚点五十分钟。 # sfx: hit",
  "# dim: 爸",
  "妈：到了没 # sms",
  "* [等一等]",
  "  ~ waited = 1",
  "  你们坐了很久。",
  "* [去站台]",
  "- # hide: 老周 slide",
  "# weather: rain 3",
  "{waited: 雨更大了。|你先走了。} # end: 等车",
  "-> END"
];

test("a story plays line by line; tags change the stage; chapter, sounds and sms ride on their line", () => {
  const run = Play.runner(story(STATION));
  let s = run.next();
  assert.equal(s.type, "line");
  assert.equal(s.text, "八月底，雨下了一整天。");
  assert.equal(s.who, null);
  assert.deepEqual(J(s.chapter), { title: "序章", sub: "晚点" }, "a tag-only line's chapter card waits for the next words");
  assert.deepEqual(J(run.stage.music), { src: "music/rain.mp3", mood: null });
  assert.deepEqual(J(run.stage.ambience), { name: "rain", level: 0.7 });
  assert.equal(run.stage.bg, "pics/station.png");
  s = run.next();
  assert.deepEqual([s.who, s.text], ["爸", "不急。"]);
  assert.deepEqual(J(run.stage.figs), [{ who: "爸", at: "left", dim: false, slide: false }]);
  s = run.next();
  assert.deepEqual([s.who, s.text], ["老周", "K728 晚点五十分钟。"]);
  assert.deepEqual(J(s.sfx), [{ name: "hit", src: null }]);
  assert.deepEqual(J(run.stage.figs.map((f) => [f.who, f.at, f.slide])), [["爸", "left", false], ["老周", "right", true]]);
  s = run.next();
  assert.deepEqual([s.who, s.text, s.sms], ["妈", "到了没", true]);
  assert.equal(run.stage.figs[0].dim, true, "dim is kept");
  s = run.next();
  assert.equal(s.type, "choices");
  assert.deepEqual(J(s.list.map((c) => c.text)), ["等一等", "去站台"]);
  run.choose(s.list[0].i);
  s = run.next();
  assert.equal(s.text, "你们坐了很久。");
  s = run.next();
  assert.equal(s.text, "雨更大了。");
  assert.equal(s.end, "等车");
  assert.deepEqual(J(s.gone.map((f) => f.who)), ["老周"], "a figure that slides off is handed to the view once");
  assert.deepEqual(J(run.stage.figs.map((f) => f.who)), ["爸"]);
  assert.deepEqual(J(run.stage.weather), { name: "rain", level: 3 });
  s = run.next();
  assert.deepEqual(J(s), { type: "end", title: "等车" });
});

test("a save lands on the same line or the same choices, with the same stage and backlog", () => {
  const st = story(STATION), run = Play.runner(st);
  run.next(); run.next(); const shown = run.next();
  const saved = JSON.parse(JSON.stringify(run.save()));
  const again = Play.runner(story(STATION));
  const back = again.load(saved);
  assert.deepEqual([back.who, back.text], [shown.who, shown.text]);
  assert.deepEqual(J(again.stage), J(run.stage));
  assert.deepEqual(J(again.log), J(run.log));
  assert.equal(again.next().text, "到了没");
  const atChoice = again.next();
  assert.equal(atChoice.type, "choices");
  const s2 = Play.runner(story(STATION)), c = s2.load(JSON.parse(JSON.stringify(again.save())));
  assert.equal(c.type, "choices");
  s2.choose(c.list[1].i);
  assert.equal(s2.next().text, "你先走了。");
});

test("Inky's web tags: a picture, a clear, an unclickable choice, a restart", () => {
  const run = Play.runner(story([
    "Once upon a time. # IMAGE: art/castle.jpg",
    "<i>Quietly</i>, she left. # CLEAR",
    "* [Open the door # UNCLICKABLE]",
    "* [Wait]",
    "- Waited.",
    "# RESTART",
    "-> END"
  ]));
  let s = run.next();
  assert.equal(s.image, "art/castle.jpg");
  s = run.next();
  assert.equal(s.clear, true);
  assert.deepEqual(J(s.runs), [{ t: "Quietly", em: true }, { t: ", she left." }]);
  s = run.next();
  assert.deepEqual(J(s.list.map((c) => [c.text, c.off])), [["Open the door", true], ["Wait", false]]);
  run.choose(s.list[1].i);
  assert.equal(run.next().text, "Waited.");
  s = run.next();
  assert.equal(s.text, "Once upon a time.", "RESTART goes back to the start");
});

test("layout: a story with backgrounds or figures plays on the stage, the rest as a page", () => {
  assert.equal(Play.layout({ tags: { bg: 2 } }), "stage");
  assert.equal(Play.layout({ tags: { show: 1 } }), "stage");
  assert.equal(Play.layout({ tags: { image: 3, music: 1 } }), "book");
  assert.equal(Play.layout(null), "book");
});

test("a figure by its picture's path, and taken off by its place", () => {
  const run = Play.runner(story([
    "# show: half/anna_smile.png left", "# show: 老周 right", "Hi.",
    "# hide: left", "Bye.",
    "# hide: center", "Still here.", "-> END"]));
  run.next();
  assert.deepEqual(J(run.stage.figs.map((f) => [f.who, f.at])), [["half/anna_smile.png", "left"], ["老周", "right"]]);
  run.next();
  assert.deepEqual(J(run.stage.figs.map((f) => f.who)), ["老周"], "hide: left takes whoever stands at the left");
  run.next();
  assert.deepEqual(J(run.stage.figs.map((f) => f.who)), ["老周"], "nobody at the centre: nothing happens");
});

test("a text's sender: the name on # sms, unless the line names its own speaker or is marked narration", () => {
  const run = Play.runner(story([
    "到了没 # sms: 妈", "爸：到了 # sms: 妈", "到了 # sms", "旁白 # sms: 妈 # speaker:", "-> END"]));
  const pick = (s) => [s.who, s.text, s.sms];
  assert.deepEqual(pick(run.next()), ["妈", "到了没", "妈"]);
  assert.deepEqual(pick(run.next()), ["爸", "到了", "妈"]);
  assert.deepEqual(pick(run.next()), [null, "到了", true]);
  assert.deepEqual(pick(run.next()), [null, "旁白", "妈"]);
});

test("an EXTERNAL with an Ink function of the same name runs it; one without stops the story at once", () => {
  const ok = Play.runner(story(["EXTERNAL beep(x)", "Hello {beep(3)}.", "-> END", "=== function beep(x)", "~ return x + 1"]));
  assert.equal(ok.next().text, "Hello 4.");
  assert.equal(ok.next().type, "end");
  const bad = Play.runner(story(["EXTERNAL beep(x)", "First.", "Hello {beep(3)}.", "-> END"]));
  assert.throws(() => bad.next(), /beep/);
});

test("a fade's mode rides on the line it comes with, slow or not", () => {
  const run = Play.runner(story(["# bg: a.png", "One.", "Two. # fade: slow out", "# fade: in", "Three.", "-> END"]));
  assert.equal(run.next().fade, null);
  const two = run.next();
  assert.equal(two.fade, "slow-out");
  assert.equal(run.stage.fade, "out");
  const three = run.next();
  assert.equal(three.fade, "in");
  assert.equal(run.stage.fade, "in");
});
