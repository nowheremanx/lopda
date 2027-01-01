// registry/apps/ranch: the rules (src/00-model.js), the species (16-kinds.js) and their habits (18-minds.js) with no
// screen, then the bundled app on phone-sized stages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, ROOT, PHONE_STAGES } from "./helpers.mjs";
import { boot, mulberry32 } from "./app-vm.mjs";

const SRC = "registry/apps/ranch/src/";
const FONT = JSON.parse(read("sdk/fonts/lopix12.json"));
const HOUR = 36e5, DAY = 864e5, NOW = new Date(2026, 11, 31, 14).getTime();
function load(lang = "zh", seed = 5) {
  const files = ["00-model", "10-pen", "12-walk", "14-look", "16-kinds", "18-minds", "20-tank"];
  const src = files.map((f) => read(SRC + f + ".js")).join("\n;\n");
  const DF = new Function("PAD", "LoTitle", src + "\n;return DF;")({ lang }, { fontData: () => FONT });
  DF.rnd = mulberry32(seed);
  return DF;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
function pool(DF, s, W = 346, H = 650) {
  const L = DF.tank.layout(W, H);
  const w = { W, top: L.top, horizon: L.horizon, fieldTop: L.fieldTop, floor: L.floor, pond: L.pond, trough: L.trough, scale: L.scale, on: true, quality: 1, food: s.food };
  return { L, w, live: DF.minds.sync([], s, w, L.scale) };
}

test("ranch: the species of the first pasture can live together", () => {
  const DF = load(), s = DF.fresh(NOW), ks = DF.kindsFor(s);
  assert.equal(ks.length, DF.KINDS.length, "every species suits the only pasture there is");
  assert.ok(ks.length >= 8, "a pasture worth visiting");
  for (const K of ks) {
    assert.equal(K.pasture, "meadow");
    assert.ok(K.steps[0] === 0 && K.steps.length > 1, K.id);
    assert.ok(DF.minds.HABITS[K.habit], K.id + " has a known habit");
    assert.ok(["hay", "none"].includes(K.eats), K.id);
    assert.ok(K.steps[1] * K.room <= DF.ROOM, K.id + " fits");
    assert.ok(K.zh && K.en && K.len > 20, K.id);
  }
  assert.deepEqual(plain(DF.living(s).map((f) => f.kind).sort()), ["chicken", "chicken", "cow", "dog", "duck", "duck", "horse", "pig", "rabbit", "sheep", "sheep"]);
  assert.ok(DF.load(s) <= DF.ROOM, "the default herd fits the meadow");
});

test("ranch: every hungry animal finds hay by itself, and hay in the pond is left alone", () => {
  for (const K of load().KINDS.filter((k) => k.eats === "hay")) {
    const DF = load("zh", 11), s = DF.fresh(NOW);
    s.animals = []; s.food = []; DF.setCount(s, K.id, 1);
    s.animals.forEach((f) => { f.fed = 0.2; });
    const { w, live } = pool(DF, s);
    for (let i = 0; i < 30 * 5; i++) DF.minds.step(live, w, 1 / 30);
    DF.feed(s, 0.5, 0.5);
    let ate = 0;
    for (let i = 0; i < 30 * 90; i++) ate += DF.minds.step(live, w, 1 / 30).ate;
    assert.ok(ate >= 2, `${K.id} ate ${ate} of 4`);
    assert.ok(s.animals[0].fed > 0.65, `${K.id} is still hungry: ${s.animals[0].fed}`);
  }
  const DF = load(), s = DF.fresh(NOW);
  s.animals = []; s.food = []; DF.setCount(s, "duck", 1); s.animals[0].fed = 0.2;
  const { w, L, live } = pool(DF, s);
  for (let i = 0; i < 4; i++) s.food.push({ x: L.pond.x / L.W, y: (L.pond.y - L.fieldTop) / (L.floor - L.fieldTop), age: 0, sway: 0 });
  let ate = 0;
  for (let i = 0; i < 30 * 30; i++) ate += DF.minds.step(live, w, 1 / 30).ate;
  assert.equal(ate, 0, "hay in the water is not food");
  assert.equal(s.food.length, 4);
});

test("ranch: nobody leaves the field, and nobody jumps", () => {
  for (const [W, H] of [[331, 359], [346, 650], [386, 738]]) {
    const DF = load("zh", W), s = DF.fresh(NOW);
    s.animals = []; for (const K of DF.KINDS) DF.setCount(s, K.id, K.steps[1]);
    assert.ok(DF.load(s) <= DF.ROOM);
    const { w, L, live } = pool(DF, s, W, H);
    let far = 0;
    for (let i = 0; i < 30 * 240; i++) {
      const was = live.map((m) => [m.body.x, m.body.y]);
      if (i % 900 === 450) DF.minds.clap(live, w, W * ((i / 900) % 3) / 3 + 20, L.horizon);
      DF.minds.step(live, w, 1 / 30);
      live.forEach((m, k) => {
        const half = m.body.spec.len * 0.42;
        assert.ok(m.body.x >= half + 1.5 && m.body.x <= W - half - 1.5, `${W}x${H} ${m.kind.id} x ${m.body.x.toFixed(1)}`);
        assert.ok(m.body.y >= w.fieldTop + 5 && m.body.y <= w.floor + 3, `${W}x${H} ${m.kind.id} y ${m.body.y.toFixed(1)}`);
        assert.ok(Number.isFinite(m.body.x) && Number.isFinite(m.body.y), m.kind.id);
        far = Math.max(far, Math.hypot(m.body.x - was[k][0], m.body.y - was[k][1]));
      });
    }
    assert.ok(far < 9, `at most ${far.toFixed(1)} px in one frame`);
  }
});

test("ranch: a clap on the fence spooks only the animals near it, away from it", () => {
  const DF = load(), s = DF.fresh(NOW), { w, live } = pool(DF, s);
  live.forEach((m, i) => { m.body.x = i % 2 ? 60 : 300; m.body.y = 300; m.inPond = false; });
  const n = live.filter((m, i) => i % 2).length;
  assert.equal(DF.minds.clap(live, w, 40, 300), n);
  live.forEach((m, i) => {
    assert.equal(m.flee > 0, i % 2 === 1);
    if (m.flee > 0) assert.ok(m.fx > 0, "away from the hand");
    else assert.equal(m.flee, 0);
  });
  /* at the very edge, the push never points off the field */
  live.forEach((m) => { m.body.x = 30; m.flee = 0; });
  DF.minds.clap(live, w, 12, 300);
  live.forEach((m) => assert.ok(m.fx > 0, "inward"));
});

test("ranch: choosing animals always does something, and one taken out comes back as itself", () => {
  const DF = load(), s = DF.fresh(NOW);
  const pig = s.animals.find((f) => f.kind === "pig");
  pig.age = 12 * DAY;
  const steps = DF.kind("pig").steps;
  DF.setCount(s, "pig", steps[steps.length - 1]);
  assert.deepEqual(plain(DF.cycle(s, "pig")), { ok: true, n: 0 });
  assert.equal(DF.count(s, "pig"), 0);
  assert.equal(DF.cycle(s, "pig").n, 1);
  assert.equal(DF.living(s).find((f) => f.kind === "pig"), pig, "the same animal comes back");
  /* tap everything many times: the pasture is never overfull, and no species is ever stuck */
  for (let i = 0; i < 400; i++) {
    const K = DF.KINDS[Math.floor(DF.rnd() * DF.KINDS.length)], before = DF.count(s, K.id), r = DF.cycle(s, K.id);
    assert.ok(DF.load(s) <= DF.ROOM, "overfull after " + K.id);
    assert.equal(DF.count(s, K.id), r.n);
    if (before > 0) assert.notEqual(r.n, before, K.id + " can always be changed or taken out");
  }
  for (const K of DF.KINDS) DF.setCount(s, K.id, 0);
  const back = DF.read(plain(s), NOW).state;
  assert.equal(DF.living(back).length, 0, "an empty pasture stays empty");
});

test("ranch: two species marked apart never share a pasture", () => {
  const DF = load(), s = DF.fresh(NOW);
  DF.kind("sheep").apart.push("dog");
  const r = DF.cycle(s, "sheep");
  assert.equal(r.why, "apart"); assert.equal(r.who.id, "dog"); assert.equal(DF.count(s, "sheep"), 2);
});

test("ranch: an old save becomes real animals, a damaged one is repaired, a newer one is left alone", () => {
  const DF = load();
  const old = { v: 1, t: NOW - HOUR, born: NOW - 9 * DAY, grass: 61, water: 40, weeds: 20, time: "day",
    animals: [{ id: 5, kind: "cow", age: 8 * DAY, fed: 0.4, x: 0.3, y: 0.3 }, { kind: "cow", age: DAY }, { kind: "goat", age: 9 * DAY, out: true }, null, { kind: "dragon" }],
    food: [{ x: 0.5, y: 0.5 }], plants: [null, { kind: "bush", x: 0.8, growth: 0.5 }, { kind: "tall" }] };
  const s = DF.read(old, NOW).state;
  assert.equal(DF.count(s, "cow"), 2); assert.equal(DF.count(s, "goat"), 0); assert.equal(s.animals.length, 3);
  assert.equal(s.animals.find((f) => f.kind === "cow").age, 8 * DAY);
  assert.equal(s.grass, 61); assert.equal(s.time, "day"); assert.equal(s.plants.length, 2); assert.equal(s.days, 10);
  assert.equal(DF.read({ v: 9 }, NOW).state, null, "a newer save is refused");
  const bad = DF.read({ v: 1, t: "x", born: NaN, grass: -4, water: 1e9, weeds: -10, pasture: "moon", time: "x",
    animals: [{ kind: "cow", age: -1, fed: 9, x: "a" }, { kind: "sheep", out: true }], food: [{}, null], plants: "no" }, NOW).state;
  assert.equal(bad.grass, 5); assert.equal(bad.water, 100); assert.equal(bad.weeds, 0); assert.equal(bad.pasture, "meadow"); assert.equal(bad.time, "auto");
  assert.equal(bad.animals.length, 2); assert.equal(bad.food.length, 1); assert.equal(bad.plants.length, 2);
  assert.ok(bad.animals.every((f) => f.age === 0 && f.fed >= 0.6 && f.fed <= 1 && f.x >= 0 && f.x <= 1));
  const a = DF.fresh(NOW), b = DF.read(plain(a), NOW).state;
  assert.deepEqual(plain(b.animals), plain(a.animals), "round trip");
  assert.deepEqual(plain(b.plants), plain(a.plants));
  /* more animals than the meadow holds: the last to come wait outside, and nothing is lost */
  const many = DF.read({ v: 1, animals: Array.from({ length: 30 }, () => ({ kind: "cow", age: DAY })) }, NOW).state;
  assert.equal(many.animals.length, 30); assert.ok(DF.load(many) <= DF.ROOM); assert.equal(DF.count(many, "cow"), 6);
});

test("ranch: time away: grass, water, weeds, growth and what the note says", () => {
  const DF = load(), s = DF.fresh(NOW);
  assert.equal(DF.simulate(s, NOW + HOUR), null, "an hour is not worth a note");
  const t = DF.fresh(NOW), n = t.animals.length, r = DF.simulate(t, NOW + 7 * DAY);
  assert.ok(t.water < 60 && t.water > 5, "a week without care drains the trough: " + t.water);
  assert.ok(t.weeds > 25, "and weeds come up: " + t.weeds);
  assert.ok(t.grass < 92, "the herd grazes it down: " + t.grass);
  assert.match(r.title, /7 天/); assert.doesNotMatch(r.title + r.lines.join(), /\{/);
  assert.equal(t.animals.length, n, "nobody dies");
  assert.ok(t.animals.every((f) => f.age >= 7 * DAY), "they grow while away");
  assert.ok(r.lines.some((l) => l.includes("奶牛")), "a young animal is noted as grown");
  assert.ok(r.lines.includes(DF.T.awayWater), "the note warns about the trough");
  assert.ok(r.lines.includes(DF.T.awayWeeds), "and about the weeds");
  assert.equal(r.lines[0], t.grass >= 60 ? DF.T.awayLush : DF.T.awayDry);
  /* two weeks: the grass really thins, and the pasture is slow and tired */
  const w2 = DF.fresh(NOW), r2 = DF.simulate(w2, NOW + 14 * DAY);
  assert.ok(w2.grass < 60, "a fortnight thins the grass: " + w2.grass);
  assert.equal(r2.lines[0], DF.T.awayDry);
  assert.ok(DF.quality(w2) < 0.5, "and the animals will move slower");
  /* a few hours away is not worth a note */
  const g = DF.fresh(NOW), rr = DF.simulate(g, NOW + 10 * HOUR);
  assert.equal(rr.lines[0], DF.T.awayLush);
  assert.equal(rr.lines.length, 1, "ten hours away: grass, nothing to worry about");
  /* the phone's clock going back does not freeze the pasture */
  const k = DF.fresh(NOW); DF.simulate(k, NOW - 3 * DAY); assert.equal(k.t, NOW - 3 * DAY);
});

test("ranch: water, weeds and plants", () => {
  const DF = load(), s = DF.fresh(NOW);
  assert.equal(DF.water(s), true); assert.equal(DF.water(s), false, "grass and trough are full");
  s.weeds = 1; assert.equal(DF.weed(s), false); s.weeds = 70; assert.equal(DF.weed(s), true); assert.equal(s.weeds, 10);
  assert.equal(DF.plant(s, "flower", 0.21), "ok"); assert.equal(s.plants.length, 2, "planted over the old one");
  while (s.plants.length < 5) assert.equal(DF.plant(s, "bush", null), "ok");
  assert.equal(DF.plant(s, "bush", null), "full");
  for (let i = 0; i < 5; i++) assert.ok(DF.unplant(s, 0.5)); assert.equal(DF.unplant(s, 0.5), false);
  assert.equal(DF.feed(s, 0.5, 0.5), true); assert.equal(s.food.length, 4);
  for (let i = 0; i < 5; i++) DF.feed(s, 0.5, 0.5);
  assert.equal(DF.feed(s, 0.5, 0.5), false, "no more hay than the field takes");
  assert.equal(s.food.length, DF.MAX_FOOD);
});

test("ranch: every line fits the smallest phone, in both languages", () => {
  for (const lang of ["zh", "en"]) {
    const DF = load(lang), T = DF.T, wide = (x, max) => assert.ok(DF.tank.width(x) <= max, `${lang} "${x}" is ${DF.tank.width(x)} of ${max}`);
    const L = DF.tank.layout(326, 359), sheet = 326 - 16 - 24;
    for (const x of [T.feed, T.water, T.weed, T.arrange, T.add, T.flower, T.bush, T.haystack, T.removePlant, T.finish]) wide(x, L.keys[0].w - 2);
    for (const x of [T.fed, T.tooMuchFood, T.fullWater, T.watered, T.weeded, T.cleanWeeds, T.clap, T.hint, T.planted, T.removed, T.plantFull, T.plantNone, T.readErr, ...Object.values(T.timeSay), ...DF.PLANTS.map((p) => DF.fmt(T.plantPick, { name: T[p] }))]) wide(x, 326 - 28);
    for (const x of [...T.how, T.awayLush, T.awaySame, T.awayDry, T.awayWater, T.awayWeeds, DF.fmt(T.away, { dur: DF.fmt(T.days, { n: 14 }) })]) wide(x, sheet);
    for (const K of DF.KINDS) { wide(K[lang], 326 - 24 - 96 - 12 - DF.tank.width(T.none) - 6); wide(DF.fmt(T.awayGrow, { name: K[lang] }), sheet); }
    for (const x of [T.herdFull, ...DF.KINDS.map((K) => DF.fmt(T.herdApart, { name: K[lang] }))]) wide(x, sheet - DF.tank.width(T.herdTitle) - 8);
    wide(DF.fmt(T.hud, { d: 365, n: 24 }), 326 - 24 - DF.tank.width(T.time.auto));
    wide(DF.fmt(T.day, { n: 365 }), sheet);
  }
});

/* ---- the bundled app ---- */
async function app(stage, save) {
  const on = {}, out = { saved: null, sfx: 0 };
  let last = null;
  const pad = { lang: "zh", load: async () => save, save: async (k, v) => { out.saved = plain(v); }, setSchema() {}, sfx() { out.sfx++; }, ambience() {}, menu() {}, on(t, f) { on[t] = f; }, off(t) { delete on[t]; } };
  const a = boot(ROOT + "/registry/apps/ranch/index.html", { pad, stage: { w: stage[0], h: stage[1] }, now: NOW, seed: 2, onPut: (img) => { last = img; } });
  await new Promise((r) => setTimeout(r, 10));
  const frames = (n, ms) => { for (let i = 0; i < n; i++) a.frame(ms); };
  const tap = (x, y) => { a.pointerRaw("pointerdown", x, y); a.pointerRaw("pointerup", x, y); };
  return { ...a, frames, tap, press: (b) => on.press(b), on, out, get last() { return last; } };
}

test("ranch: the pasture covers every phone stage in the four tones", async () => {
  for (const [w, h] of [...PHONE_STAGES, [331, 473], [1200, 800]]) {
    const a = await app([w, h], { v: 1, time: "day" });
    a.frames(3); a.press("a"); a.frames(20);
    const { width, height, data } = a.last;
    assert.ok(Math.abs(width / height - w / h) < 0.01 && width >= 326, `${w}x${h}: ${width}x${height}`);
    const px = new Uint32Array(data.buffer), seen = new Set(px);
    assert.deepEqual([...seen].map((v) => (v & 0xffffff).toString(16)).sort(), ["142a1f", "325a4a", "588a7d", "7eada3"], `${w}x${h}`);
  }
});

test("ranch: a bundle of hay is saved within seconds, and a tap lands where it looks", async () => {
  const a = await app([346, 650], { v: 1 });
  a.frames(3); a.press("a"); a.frames(10);
  a.tap(64, 556); a.frames(80, 34);
  assert.ok(a.out.saved.food.length >= 3, "hay on the grass is saved soon after the tap");
  assert.equal(a.out.saved.v, 1);
  a.tap(30, 250); a.frames(90, 34); assert.ok(a.out.saved.water > 99, "the trough waters the field: " + a.out.saved.water);
  a.tap(170, 12); a.frames(90, 34); assert.equal(a.out.saved.time, "day", "the hood cycles the hours");
  a.tap(310, 620); a.frames(10);                                          /* the herd sheet */
  a.tap(170, 366); a.frames(90, 34);                                      /* row 6: hens */
  assert.equal(a.out.saved.animals.filter((f) => f.kind === "chicken" && !f.out).length, 4, "a row of the sheet changed the herd");
  assert.ok(a.out.saved.animals.reduce((n, f) => n + (f.out ? 0 : { cow: 4, horse: 4, sheep: 2, goat: 2, pig: 3, chicken: 1, duck: 1, rabbit: 1, dog: 2 }[f.kind]), 0) <= 24);
  const n = JSON.stringify(a.out.saved).length;
  assert.ok(n < 30000, n + " bytes");
});

test("ranch: a save that cannot be read is never written over", async () => {
  const a = await app([346, 650], { v: 99 });
  a.frames(3); a.press("a"); a.frames(10); a.tap(170, 380); a.frames(80, 1000);
  assert.equal(a.out.saved, null);
});

test("ranch: a frame is cheap enough for a phone", () => {
  const DF = load(), s = DF.fresh(NOW);
  s.animals = []; for (const K of DF.KINDS) DF.setCount(s, K.id, K.steps[1]);
  const { L, w, live } = pool(DF, s), surf = DF.pen.surface(346, 650, 0);
  for (let i = 0; i < 60; i++) DF.minds.step(live, w, 1 / 30);
  const v = { st: s, live, on: true, t: 1 };
  DF.tank.draw(surf, L, v);
  const t0 = performance.now();
  for (let i = 0; i < 40; i++) { v.t += 1 / 30; DF.tank.draw(surf, L, v); }
  const ms = (performance.now() - t0) / 40;
  assert.ok(ms < 40, `${ms.toFixed(1)} ms a frame`);                       /* a laptop takes a few; this only catches a blow-up */
});
