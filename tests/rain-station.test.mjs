// registry/apps/rain-station: save compatibility, the lo-title menu, choice rows and the end song.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";

const APP = join(ROOT, "registry/apps/rain-station/index.html");

function bootWith(initial, options = {}) {
  const on = { press: [], release: [], back: [] }, data = JSON.parse(JSON.stringify(initial)), writes = [];
  let resolveLoad, rejectLoad;
  const pad = {
    lang: "zh", spec: "lopda/1",
    on: (type, f) => { if (on[type]) on[type].push(f); },
    off: (type, f) => { if (on[type]) on[type] = on[type].filter((g) => g !== f); },
    guard() {}, isDown: () => false,
    load: (k) => options.pendingLoad && k === "story"
      ? new Promise((resolve, reject) => { resolveLoad = resolve; rejectLoad = reject; })
      : options.rejectLoad && k === "story" ? Promise.reject(new Error("unreadable"))
        : Promise.resolve(k in data ? JSON.parse(JSON.stringify(data[k])) : null),
    save: (k, v) => { writes.push(k); data[k] = JSON.parse(JSON.stringify(v)); },
    remove: (k) => { writes.push("-" + k); delete data[k]; },
    exit() {}, sfx() {}, music: { play() {}, stop() {} }, ambience() {}
  };
  const app = boot(APP, { pad, seed: 3 });
  /* lo-title unregisters its visibility listener when the title canvas is destroyed. */
  app.ctx.get("document").removeEventListener = () => {};
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await app.ctx.get("__yield")(); } };
  const tap = async (b) => { on.press.forEach((f) => f(b)); await run(2); on.release.forEach((f) => f(b)); await run(4); };
  return {
    app, data, writes, run, tap, on,
    resolveLoad: (v) => resolveLoad(v),
    rejectLoad: (e) => rejectLoad(e)
  };
}

test("an older version's position is set aside under story.old before the story starts again", async () => {
  const old = { v: 0, at: 40, flags: { phones: true }, scene: "waiting", stage: { dad: "crouch" } };
  const t = bootWith({ story: old });
  await t.run(10);
  assert.deepEqual(t.data["story.old"], old);
  await t.tap("a");
  await t.run(30);
  assert.equal(t.data.story.v, 1, "the new story saves under its own key");
  assert.deepEqual(t.data["story.old"], old, "the old position is still on disk");
});

test("a save offers Continue then Start over, and each choice keeps its existing behavior", async () => {
  const save = { v: 1, at: 3, flags: { kept: true }, scene: null, stage: {} };
  const cont = bootWith({ story: save });
  await cont.run(10);
  assert.deepEqual(cont.app.ctx.get("titleItems")().map((item) => item.label), ["继续", "从头开始"]);
  assert.equal(cont.app.ctx.get("titleItems")()[0].status, undefined, "the previous title showed no save status");
  await cont.tap("a");
  await cont.run(40);
  assert.equal(cont.app.ctx.get("S").flags.kept, true, "Continue resumes the loaded save");

  const fresh = bootWith({ story: save });
  await fresh.run(10);
  await fresh.tap("down");
  assert.equal(fresh.app.ctx.get("titleMenu").index(), 1);
  await fresh.tap("a");
  await fresh.run(40);
  assert.equal(fresh.app.ctx.get("S").flags.kept, undefined, "Start over begins with fresh flags");
  assert.equal(fresh.app.ctx.get("S").at, 0);
});

test("without a save, Start begins the story", async () => {
  const t = bootWith({});
  await t.run(10);
  assert.deepEqual(t.app.ctx.get("titleItems")().map((item) => item.label), ["开始"]);
  await t.tap("a");
  await t.run(40);
  assert.equal(t.app.ctx.get("S").v, 1);
  assert.equal(t.app.ctx.get("cur").kind, "chapter", "Start opens the first chapter");
});

test("the title cannot start while the save is still being read", async () => {
  const save = { v: 1, at: 3, flags: { kept: true }, scene: null, stage: {} };
  const t = bootWith({}, { pendingLoad: true });
  await t.run(4);
  assert.equal(t.app.ctx.get("loading"), true);
  assert.equal(t.app.ctx.get("titleItems")()[0].locked, true);
  await t.tap("a");
  assert.equal(t.app.ctx.get("S"), null);
  assert.equal(t.app.ctx.get("loading"), true);
  assert.deepEqual(t.writes, [], "an early press must not write over the unread save");

  t.resolveLoad(save);
  await t.run(4);
  assert.equal(t.app.ctx.get("loading"), false);
  assert.deepEqual(t.app.ctx.get("titleItems")().map((item) => item.label), ["继续", "从头开始"]);
  await t.tap("a");
  await t.run(40);
  assert.equal(t.app.ctx.get("S").flags.kept, true);
});

test("a newer version's save is left alone: nothing is written while reading", async () => {
  const newer = { v: 2, at: 40, flags: {}, scene: "waiting", stage: {} };
  const t = bootWith({ story: newer });
  await t.run(10);
  assert.equal(t.app.ctx.get("canSave"), false);
  assert.deepEqual(t.app.ctx.get("titleItems")().map((item) => item.label), ["开始"]);
  assert.equal(t.app.ctx.get("titleNote")(), "存档来自新版，这次不存档");
  await t.tap("a");
  await t.run(30);
  assert.deepEqual(t.writes, []);
  assert.deepEqual(t.data.story, newer);
});

test("a rejected save read warns and lets the story start without saving", async () => {
  const t = bootWith({}, { rejectLoad: true });
  await t.run(10);
  assert.equal(t.app.ctx.get("canSave"), false);
  assert.deepEqual(t.app.ctx.get("titleItems")().map((item) => item.label), ["开始"]);
  assert.equal(t.app.ctx.get("titleNote")(), "存档读不出，这次不存档");
  await t.tap("a");
  await t.run(30);
  assert.ok(t.app.ctx.get("S"), "the story remains readable");
  assert.deepEqual(t.writes, [], "the unreadable save is never replaced");
});

test("choice rows retain their touch targets; the title uses its canvas menu", async () => {
  const t = bootWith({});
  await t.run(10);
  const choiceRow = t.app.ctx.get("choiceRow");
  const rows = [choiceRow(0, 2), choiceRow(1, 2)];
  rows.forEach((r) => assert.ok(r.h * 2 >= 44, `row ${JSON.stringify(r)}`));
  assert.ok(rows.every((r) => r.y >= 0 && r.y + r.h <= t.app.ctx.get("PIC_H")));
  assert.ok(rows[1].y - (rows[0].y + rows[0].h) >= 4, "a gap between choice rows");
  assert.equal(t.app.ctx.get("titleCanvas").className, "lotitle");
  assert.ok(t.app.ctx.get("titleMenu"), "the shared title menu is mounted");
});

test("B does nothing on the title; Continue and Start over remain reachable (#395)", async () => {
  for (const initial of [{}, { story: { v: 1, at: 3, flags: {}, scene: null, stage: {} } }]) {
    const t = bootWith(initial);
    await t.run(10);
    const menu = t.app.ctx.get("titleMenu"), start = menu.index(), titleItems = t.app.ctx.get("titleItems")();
    await t.tap("b");
    assert.equal(t.app.ctx.get("titleOn"), true);
    assert.equal(menu.index(), start, "B leaves the title selection unchanged");
    assert.deepEqual(t.app.ctx.get("titleItems")().map((item) => item.label), titleItems.map((item) => item.label));
  }
});

test("a tap beside a choice's rows picks nothing but answers; the box says to tap a line, and fits (#396)", async () => {
  const t = bootWith({});
  await t.run(10);
  const STORY = t.app.ctx.get("STORY"), at = STORY.findIndex((s) => s.choice);
  const t2 = bootWith({ story: { v: t.app.ctx.get("SAVE_VERSION"), at, flags: {}, scene: null, stage: {} } });
  await t2.run(10);
  await t2.tap("a");                                  /* 继续 */
  await t2.run(40);
  assert.equal(t2.app.ctx.get("cur").kind, "choice");
  const game = t2.app.ctx.get("game"), g = game.g, BOX_Y = t2.app.ctx.get("BOX_Y"), sfx = [];
  const play = game.sfx; game.sfx = (s) => { sfx.push(s); return play.call(game, s); };
  t2.app.pointer("pointerdown", 80, BOX_Y + 14); await t2.run(2); t2.app.pointer("pointerup", 80, BOX_Y + 14); await t2.run(4);
  assert.equal(t2.app.ctx.get("cur").kind, "choice", "still choosing");
  assert.equal(t2.app.ctx.get("S").at, at);
  assert.deepEqual(sfx, ["tick"]);
  for (const lang of ["zh", "en"]) {
    game.lang = lang;
    const text = g.text, said = [];
    g.text = function (s) { said.push(String(s)); return text.apply(g, arguments); };
    await t2.run(1);
    g.text = text;
    const hint = said.filter((s) => /点上面|Tap a line|回看|log/.test(s));
    assert.equal(hint.length, 2, `${lang}: ${said.join(" | ")}`);
    hint.forEach((s) => assert.ok(g.measure(s) <= 156, `${lang} "${s}" is ${g.measure(s)} px`));
  }
});

test("the end song plays on over the title; a new reading stops it (#398)", async () => {
  const t = bootWith({});
  await t.run(10);
  const STORY = t.app.ctx.get("STORY"), end = STORY.findIndex((s) => s.end);
  const t2 = bootWith({ story: { v: t.app.ctx.get("SAVE_VERSION"), at: end, flags: {}, scene: null, stage: {} } });
  const stops2 = [];
  t2.app.ctx.get("PAD").music = { play() {}, stop: () => stops2.push(1) };
  await t2.run(10);
  await t2.tap("a");
  await t2.run(40);
  assert.equal(t2.app.ctx.get("cur").kind, "end");
  const before = stops2.length;
  await t2.run(120);                                 /* past the card's 1.5 s hold */
  await t2.tap("a");
  await t2.run(40);
  assert.equal(stops2.length, before, "going back to the title does not stop the song");
  await t2.tap("a");                                 /* 开始 */
  await t2.run(40);
  assert.ok(stops2.length > before, "a new reading stops it");
});

test("◂ goes straight to the title while the story reads; 继续 picks up the saved line; the title leaves ◂ alone (UI.md 8.1)", async () => {
  const t = bootWith({});
  await t.run(10);
  assert.equal(t.on.back.length, 0, "the title does not take ◂: it closes the app");
  await t.tap("a");
  await t.run(40);
  assert.equal(t.on.back.length, 1, "the story takes ◂");
  for (let i = 0; i < 6; i++) { await t.tap("a"); await t.run(30); }
  const at = t.data.story.at;
  assert.ok(at > 0, "the story moved on and was saved");
  t.on.back.forEach((f) => f());
  await t.run(40);
  assert.equal(t.app.ctx.get("titleOn"), true, "◂ went to the title");
  assert.equal(t.on.back.length, 0);
  assert.equal(t.app.ctx.get("titleItems")()[0].label, "继续");
  await t.tap("a");
  await t.run(40);
  assert.equal(t.app.ctx.get("S").at, at, "继续 resumes the line ◂ left");
});
