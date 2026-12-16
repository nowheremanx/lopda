// 中年修炼手册 / MidLife (draft): the app in Node (tests/app-vm.mjs). It boots on every phone stage, every pixel it
// shows is one of the four tones, a whole day plays (fishing, a foot soak and prayer beads, each paying 心得 into the
// save), the night sums it up and the next morning's almanac starts day 2, and a save it cannot read is never written over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT, read, PHONE_STAGES } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";

const APP = join(ROOT, "registry/apps/midlife/index.html");
const TONES = new Set(["31,42,20", "74,90,50", "125,138,88", "163,173,126"]);
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };

function start(stage, lang = "zh", store = {}) {
  const on = { press: [], release: [] };
  const pad = {
    lang, spec: "lopda/1",
    on(type, f) { (on[type] = on[type] || []).push(f); },
    off(type, f) { const a = on[type] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
    isDown() { return false; }, sfx() {}, exit() {}, guard() {}, setSchema() {}, ambience() {},
    load(k) { return Promise.resolve(store[k] != null ? JSON.parse(JSON.stringify(store[k])) : null); },
    save(k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    remove(k) { delete store[k]; }
  };
  let bad = 0, puts = 0;
  const app = boot(APP, {
    pad, seed: 3, stage,
    onPut(img) {
      puts++;
      const d = img.data;
      for (let i = 0; i < d.length; i += 4 * 7) if (!TONES.has(d[i] + "," + d[i + 1] + "," + d[i + 2])) bad++;
    }
  });
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await settle(); } };
  const tap = async (b, after = 4) => { on.press.forEach((f) => f(b)); await run(2); on.release.forEach((f) => f(b)); await run(after); };
  const scene = () => (app.ctx.get("game").top() || {}).name;
  const until = async (name, max = 4000) => {
    for (let i = 0; i < max && scene() !== name; i++) await run(1);
    await run(40);
    assert.equal(scene(), name, "reached " + name);
  };
  return { app, run, tap, scene, until, store, on, get: (n) => app.ctx.get(n), stats: () => ({ bad, puts }) };
}

test("midlife: bundled with lo-game 1.5.0 and lo-title, a fill screen, no permissions", () => {
  const html = read("registry/apps/midlife/index.html");
  assert.match(html, /<script data-lo-game="1\.5\.0">/);
  assert.match(html, /<script data-lo-title="0\.3\.\d+">/);
  assert.match(read("registry/apps/midlife/src/00-core.js"), /fill: true/);
  const m = JSON.parse(read("registry/apps/midlife/manifest.json"));
  assert.deepEqual(m.permissions, []);
});

test("midlife: the people engine is the night market's, unchanged", () => {
  assert.equal(read("registry/apps/midlife/src/60-people.js"), read("registry/apps/night-market/src/60-people.js"));
});

test("midlife: every phone stage, title to the first almanac page, four tones only", { timeout: 60000 }, async () => {
  for (const [w, h] of PHONE_STAGES) {
    const s = start({ w, h });
    await s.run(20);
    await s.tap("a");
    await s.until("morning");
    await s.tap("a");
    await s.until("home");
    const ML = s.get("ML");
    assert.equal(ML.S.day, 1);
    assert.equal(ML.S.morning, 1, `${w}x${h}: the almanac page was read`);
    const { bad, puts } = s.stats();
    assert.ok(puts > 10, "the game drew");
    assert.equal(bad, 0, `${w}x${h}: every sampled pixel is one of the four tones`);
  }
});

test("midlife: a whole day, three hobbies, the night, then day 2", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a"); await s.until("morning"); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  const lucky = ML.lucky(1);
  const paid = (id, x) => (lucky === id ? x * 2 : x);

  /* 钓鱼: cast whenever ready, strike when the float goes right under */
  await s.tap("a"); await s.until("fish");
  await s.tap("a", 30);
  let caught = 0;
  for (let i = 0; i < 2600 && s.scene() === "fish"; i++) {
    const F = ML.fishNow();
    if (F.phase === "ready") await s.tap("a", 1);
    else if (F.phase === "wait" && F.dip === 2) await s.tap("a", 1);
    else await s.run(1);
    caught = F.catches.length;
  }
  await s.until("result");
  assert.equal(ML.S.today.length, 1);
  assert.equal(ML.S.today[0].h, "fish");
  assert.ok(caught >= 1, "striking on the bite lands fish");
  assert.equal(ML.S.fish.n, caught);
  assert.ok(ML.S.xp.fish >= paid("fish", 2));
  assert.equal(ML.S.slot, 1);

  /* 泡脚: pour, then let it cool */
  await s.tap("a"); await s.until("home");
  await s.tap("right"); await s.tap("right");
  await s.tap("a"); await s.until("foot");
  await s.tap("a", 20);
  s.on.press.forEach((f) => f("a")); await s.run(90); s.on.release.forEach((f) => f("a"));
  await s.until("result", 1600);
  assert.equal(ML.S.today[1].h, "foot");
  assert.ok(ML.S.foot.best > 0, "some time in the good zone");

  /* 盘串: right, left, right, left in an even rhythm */
  await s.tap("a"); await s.until("home");
  await s.tap("down"); await s.tap("left"); await s.tap("left");
  await s.tap("a"); await s.until("beads");
  await s.tap("a", 20);
  for (let i = 0; i < 40 && s.scene() === "beads"; i++) await s.tap(i % 2 ? "b" : "a", 20);
  await s.until("result", 1200);
  assert.equal(ML.S.today[2].h, "beads");
  assert.equal(ML.S.xp.beads, paid("beads", 3), "an even rhythm earns the most");
  assert.ok(ML.S.gloss > 0, "the beads took a little patina");
  assert.equal(ML.S.slot, 3);

  /* the night, then the next almanac page */
  await s.tap("a"); await s.until("night");
  await s.run(30); await s.tap("a"); await s.until("morning");
  assert.equal(ML.S.day, 2);
  assert.equal(ML.S.slot, 0);
  assert.deepEqual(ML.S.today, []);
  assert.equal(s.store.save.day, 2, "the new day is saved");
  assert.equal(s.store.save.plays, 3);
  assert.equal(s.stats().bad, 0, "four tones all day");
});

test("midlife: English runs the same day without a crash", { timeout: 60000 }, async () => {
  const s = start({ w: 348, h: 323 }, "en");
  await s.run(20); await s.tap("a"); await s.until("morning"); await s.tap("a"); await s.until("home");
  await s.tap("start", 20);
  await s.tap("a"); await s.until("book");
  assert.equal(s.stats().bad, 0);
});

test("midlife: a played-out day opens on its night; bad fields are dropped", { timeout: 60000 }, async () => {
  const store = { save: { v: 1, day: 7, slot: 3, morning: 7, today: [{ h: "fish", x: 2 }, { h: "nope", x: 9 }, { h: "foot", x: "x" }],
    tier: 99, xp: { fish: 20, foot: 3, beads: -1, wat: 5 }, gloss: 500, plays: 21, fish: { n: 4, kong: 1, big: 0 }, foot: { best: 9 }, beads: { best: 30 } } };
  const s = start({ w: 331, h: 359 }, "zh", store);
  await s.run(20); await s.tap("a"); await s.until("night");
  const ML = s.get("ML");
  assert.deepEqual(ML.S.today, [{ h: "fish", x: 2 }]);
  assert.equal(ML.S.tier, 0, "the tier is clamped to the ones this version has");
  assert.equal(ML.S.gloss, 100, "patina tops out at 100");
  assert.equal(ML.S.xp.wat, undefined, "unknown hobbies are dropped");
  assert.equal(ML.stars("fish"), 3);
});

test("midlife: a newer save is not written over", { timeout: 60000 }, async () => {
  const newer = { v: 9, day: 40, slot: 0, something: "new" };
  const store = { save: JSON.parse(JSON.stringify(newer)) };
  const s = start({ w: 331, h: 359 }, "zh", store);
  await s.run(20); await s.tap("a"); await s.run(200); await s.tap("a"); await s.run(200);
  assert.deepEqual(store.save, newer, "the newer save is left as it was");
});
