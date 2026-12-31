// registry/apps/desk-fish: the rules (src/00-model.js), the species (16-kinds.js) and their habits (18-minds.js) with no
// screen, then the bundled app on phone-sized stages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { read, ROOT, PHONE_STAGES } from "./helpers.mjs";
import { boot, mulberry32 } from "./app-vm.mjs";

const SRC = "registry/apps/desk-fish/src/";
const FONT = JSON.parse(read("sdk/fonts/lopix12.json"));
const HOUR = 36e5, DAY = 864e5, NOW = new Date(2026, 11, 31, 14).getTime();
function load(lang = "zh", seed = 5) {
  const files = ["00-model", "10-pen", "12-swim", "14-look", "16-kinds", "18-minds", "20-tank"];
  const src = files.map((f) => read(SRC + f + ".js")).join("\n;\n");
  const DF = new Function("PAD", "LoTitle", src + "\n;return DF;")({ lang }, { fontData: () => FONT });
  DF.rnd = mulberry32(seed);
  return DF;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
function pool(DF, s, W = 346, H = 650) {
  const L = DF.tank.layout(W, H), w = { W, top: L.top, floor: L.floor, stones: L.stones, schools: {}, on: true, quality: 1, food: s.food };
  return { L, w, live: DF.minds.sync([], s, w, L.scale) };
}

test("desk-fish: the species of the first tank can live together", () => {
  const DF = load(), s = DF.fresh(NOW), ks = DF.kindsFor(s);
  assert.equal(ks.length, DF.KINDS.length, "every species suits the only tank there is");
  for (const K of ks) {
    assert.equal(K.water, "fresh");
    assert.ok(K.steps[0] === 0 && K.steps.length > 1, K.id);
    assert.ok(DF.minds.HABITS[K.habit], K.id + " has a known habit");
    assert.ok(["water", "gravel", "algae"].includes(K.eats), K.id);
    assert.ok(K.steps[1] * K.room <= DF.ROOM, K.id + " fits");
  }
  assert.deepEqual(plain(DF.kind("betta").steps), [0, 1], "a betta lives alone among its kind");
  assert.deepEqual(plain(DF.living(s).map((f) => f.kind)), [...Array(6).fill("neon"), "betta", ...Array(3).fill("panda")]);
});

test("desk-fish: every hungry fish finds food by itself, without a knock on the glass first", () => {
  for (const id of ["neon", "harlequin", "betta", "panda", "loach"]) {
    const DF = load("zh", 11), s = DF.fresh(NOW);
    s.fish = []; DF.setCount(s, id, DF.kind(id).steps[1]);
    s.fish.forEach((f) => { f.fed = 0.2; });
    const { w, live } = pool(DF, s);
    w.on = id !== "loach";                                              /* a night fish */
    for (let i = 0; i < 30 * 5; i++) DF.minds.step(live, w, 1 / 30);
    let ate = 0, rot = 0;
    for (let n = 0; n < 4; n++) {
      DF.feed(s, 0.2 + n * 0.2);
      for (let i = 0; i < 30 * 45; i++) { rot += DF.minds.sink(s.food, w, 1 / 30); ate += DF.minds.step(live, w, 1 / 30).ate; }
    }
    assert.ok(ate >= (id === "betta" ? 3 : 6), `${id} ate ${ate} of 16, ${rot} rotted`);
  }
});

test("desk-fish: nobody leaves the glass, and nobody jumps", () => {
  for (const [W, H] of [[331, 359], [346, 650], [386, 738]]) {
    const DF = load("zh", W), s = DF.fresh(NOW);
    s.fish = []; for (const K of DF.KINDS) DF.setCount(s, K.id, K.steps[1]);
    const { w, live } = pool(DF, s, W, H);
    let far = 0;
    for (let i = 0; i < 30 * 240; i++) {
      const was = live.map((m) => [m.body.x, m.body.y]);
      if (i % 900 === 450) DF.minds.knock(live, w, W * ((i / 900) % 3) / 3 + 20, H / 2);
      DF.minds.step(live, w, 1 / 30);
      live.forEach((m, k) => {
        assert.ok(m.body.x >= 7 && m.body.x <= W - 7 && m.body.y >= w.top && m.body.y <= w.floor + 6 && Number.isFinite(m.body.z), m.kind.id);
        far = Math.max(far, Math.hypot(m.body.x - was[k][0], m.body.y - was[k][1]));
      });
    }
    assert.ok(far < 9, `at most ${far.toFixed(1)} px in one frame`);
  }
});

test("desk-fish: a knock moves only the fish near it, away from it", () => {
  const DF = load(), s = DF.fresh(NOW), { w, live } = pool(DF, s);
  live.forEach((m, i) => { m.body.x = i % 2 ? 60 : 300; m.body.y = 300; });
  assert.equal(DF.minds.knock(live, w, 40, 300), live.filter((m, i) => i % 2).length);
  live.forEach((m, i) => { assert.equal(m.flee > 0, i % 2 === 1); if (m.flee > 0) assert.ok(m.fx > 0, "away from the finger"); });
});

test("desk-fish: choosing fish always does something, and a grown fish taken out comes back as itself", () => {
  const DF = load(), s = DF.fresh(NOW);
  const betta = s.fish.find((f) => f.kind === "betta");
  betta.age = 12 * DAY;
  assert.deepEqual(plain(DF.cycle(s, "betta")), { ok: true, n: 0 });
  assert.equal(DF.count(s, "betta"), 0);
  assert.equal(DF.cycle(s, "betta").n, 1);
  assert.equal(DF.living(s).find((f) => f.kind === "betta"), betta);
  /* tap everything many times: the tank is never overfull, and no species is ever stuck */
  for (let i = 0; i < 400; i++) {
    const K = DF.KINDS[Math.floor(DF.rnd() * DF.KINDS.length)], before = DF.count(s, K.id), r = DF.cycle(s, K.id);
    assert.ok(DF.load(s) <= DF.ROOM);
    assert.equal(DF.count(s, K.id), r.n);
    if (before > 0) assert.notEqual(r.n, before, K.id + " can always be changed or taken out");
  }
  for (const K of DF.KINDS) DF.setCount(s, K.id, 0);
  const back = DF.read(plain(s), NOW).state;
  assert.equal(DF.living(back).length, 0, "an empty tank stays empty");
});

test("desk-fish: two species marked apart never share a tank", () => {
  const DF = load(), s = DF.fresh(NOW);
  DF.kind("harlequin").apart.push("betta");
  const r = DF.cycle(s, "harlequin");
  assert.equal(r.why, "apart"); assert.equal(r.who.id, "betta"); assert.equal(DF.count(s, "harlequin"), 0);
});

test("desk-fish: the preview's old save becomes real fish, with their days", () => {
  const DF = load();
  const old = { v: 1, t: NOW - HOUR, born: NOW - 9 * DAY, water: 61, algae: 30, lamp: "on", plants: [null, { kind: "tall", x: 0.8, growth: 0.5 }, { kind: "grass" }],
    fish: [{ id: 5, kind: "minnow", age: 8 * DAY, fed: 0.4, x: 0.3, y: 0.3 }, { kind: "minnow", age: DAY }, { kind: "veil", age: 9 * DAY }, { kind: "veil", age: 9 * DAY }, { kind: "whisker", age: 3 * DAY }, null, { kind: "shark" }] };
  const s = DF.read(old, NOW).state;
  assert.equal(DF.count(s, "neon"), 6); assert.equal(DF.count(s, "betta"), 1); assert.equal(DF.count(s, "panda"), 3);
  assert.equal(s.fish.find((f) => f.kind === "betta").age, 9 * DAY);
  assert.equal(s.water, 61); assert.equal(s.lamp, "on"); assert.equal(s.plants.length, 2); assert.equal(s.days, 10);
});

test("desk-fish: a damaged save is repaired, a newer one is left alone", () => {
  const DF = load();
  assert.equal(DF.read({ v: 3 }, NOW).state, null);
  const s = DF.read({ v: 2, t: "x", born: NaN, water: -4, algae: 1e9, tank: "sea", fish: [{ kind: "neon", age: -1, fed: 9, x: "a" }], food: [{}, null], plants: "no" }, NOW).state;
  assert.equal(s.water, 5); assert.equal(s.algae, 100); assert.equal(s.tank, "river"); assert.equal(s.fish.length, 1); assert.equal(s.food.length, 1);
  assert.ok(s.fish.every((f) => f.age === 0 && f.fed === 1 && f.x >= 0 && f.x <= 1));
  /* round trip */
  const a = DF.fresh(NOW), b = DF.read(plain(a), NOW).state;
  assert.deepEqual(plain(b.fish), plain(a.fish));
});

test("desk-fish: time away: water, algae, growth and what the note says", () => {
  const DF = load(), s = DF.fresh(NOW);
  assert.equal(DF.simulate(s, NOW + HOUR), null, "an hour is not worth a note");
  const r = DF.simulate(s, NOW + 7 * DAY);
  assert.ok(s.water < 60 && s.water > 5, "a week without care clouds it: " + s.water);
  assert.match(r.title, /7 天/); assert.doesNotMatch(r.title + r.lines.join(), /\{/);
  assert.equal(r.lines[0], DF.T.awayCloudy);
  assert.equal(s.fish.length, 10, "nobody dies");
  /* already cloudy, and no worse: it does not claim to be clear */
  const t = DF.fresh(NOW); t.fish = []; t.water = 20;
  assert.equal(DF.simulate(t, NOW + 7 * HOUR).lines[0], DF.T.awaySame);
  /* the phone's clock going back does not freeze the tank */
  DF.simulate(t, NOW - 3 * DAY); assert.equal(t.t, NOW - 3 * DAY);
  const o = DF.fresh(NOW), c = DF.fresh(NOW); o.algae = c.algae = 40; DF.setCount(o, "oto", 2);
  DF.simulate(o, NOW + 4 * DAY); DF.simulate(c, NOW + 4 * DAY);
  assert.ok(o.algae < c.algae, "otos keep the glass cleaner");
});

test("desk-fish: water, glass and plants", () => {
  const DF = load(), s = DF.fresh(NOW);
  assert.equal(DF.changeWater(s), false); s.water = 40; assert.equal(DF.changeWater(s), true); assert.ok(s.water > 65 && s.water < 80);
  s.algae = 1; assert.equal(DF.wipe(s), false); s.algae = 70; DF.wipe(s); assert.equal(s.algae, 10);
  assert.equal(DF.plant(s, "fern", 0.21), "ok"); assert.equal(s.plants.length, 2, "planted over the old one");
  while (s.plants.length < 5) assert.equal(DF.plant(s, "grass", null), "ok");
  assert.equal(DF.plant(s, "grass", null), "full");
  for (let i = 0; i < 5; i++) assert.ok(DF.unplant(s, 0.5)); assert.equal(DF.unplant(s, 0.5), false);
});

test("desk-fish: every line fits the smallest phone, in both languages", () => {
  for (const lang of ["zh", "en"]) {
    const DF = load(lang), T = DF.T, wide = (x, max) => assert.ok(DF.tank.width(x) <= max, `${lang} "${x}" is ${DF.tank.width(x)} of ${max}`);
    const L = DF.tank.layout(326, 359), sheet = 326 - 16 - 24;
    for (const x of [T.feed, T.change, T.wipe, T.arrange, T.add, T.grass, T.fern, T.tall, T.removePlant, T.finish]) wide(x, L.keys[0].w - 2);
    for (const x of [T.fed, T.tooMuchFood, T.clear, T.changed, T.wiped, T.clean, T.knock, T.hint, T.planted, T.removed, T.plantFull, T.plantNone, T.readErr, ...Object.values(T.lampSay), ...DF.PLANTS.map((p) => DF.fmt(T.plantPick, { name: T[p] }))]) wide(x, 326 - 28);
    for (const x of [...T.how, T.awayClear, T.awaySame, T.awayCloudy, T.awayAlgae, DF.fmt(T.away, { dur: DF.fmt(T.days, { n: 14 }) })]) wide(x, sheet);
    for (const K of DF.KINDS) { wide(K[lang], 326 - 24 - 96 - 12 - DF.tank.width(T.none) - 6); wide(DF.fmt(T.awayGrow, { name: K[lang] }), sheet); }
    for (const x of [T.fishFull, ...DF.KINDS.map((K) => DF.fmt(T.fishApart, { name: K[lang] }))]) wide(x, sheet - DF.tank.width(T.fishTitle) - 8);
    wide(DF.fmt(T.hud, { d: 365, n: 24 }), 326 - 24 - DF.tank.width(T.lamp.auto));
  }
});

/* ---- the bundled app ---- */
async function app(stage, save) {
  const on = {}, out = { saved: null, sfx: 0 };
  let last = null;
  const pad = { lang: "zh", load: async () => save, save: async (k, v) => { out.saved = plain(v); }, setSchema() {}, sfx() { out.sfx++; }, ambience() {}, menu() {}, on(t, f) { on[t] = f; }, off(t) { delete on[t]; } };
  const a = boot(ROOT + "/registry/apps/desk-fish/index.html", { pad, stage: { w: stage[0], h: stage[1] }, now: NOW, seed: 2, onPut: (img) => { last = img; } });
  await new Promise((r) => setTimeout(r, 10));
  const frames = (n, ms) => { for (let i = 0; i < n; i++) a.frame(ms); };
  const tap = (x, y) => { a.pointerRaw("pointerdown", x, y); a.pointerRaw("pointerup", x, y); };
  return { ...a, frames, tap, press: (b) => on.press(b), on, out, get last() { return last; } };
}

test("desk-fish: the tank covers every phone stage in the four tones", async () => {
  for (const [w, h] of [...PHONE_STAGES, [331, 473], [1200, 800]]) {
    const a = await app([w, h], undefined);
    a.frames(3); a.press("a"); a.frames(20);
    const { width, height, data } = a.last;
    assert.ok(Math.abs(width / height - w / h) < 0.01 && width >= 326, `${w}x${h}: ${width}x${height}`);
    const px = new Uint32Array(data.buffer), seen = new Set(px);
    assert.deepEqual([...seen].map((v) => (v & 0xffffff).toString(16)).sort(), ["142a1f", "325a4a", "588a7d", "7eada3"], `${w}x${h}`);
  }
});

test("desk-fish: a meal just eaten is saved within seconds, and a tap lands where it looks", async () => {
  const a = await app([346, 650], undefined);
  a.frames(3); a.press("a"); a.frames(10);
  a.tap(170, 60); a.frames(120, 34);
  assert.equal(a.out.saved.food.length + 0 > 0, true, "food in the water is saved soon after the tap");
  assert.equal(a.out.saved.v, 2);
  a.tap(320, 12); a.frames(90, 34); assert.equal(a.out.saved.lamp, "on", "the hood is the lamp's switch");
  a.tap(310, 620); a.frames(10);                                          /* the fish sheet */
  a.tap(170, 300); a.frames(90, 34);
  assert.notEqual(a.out.saved.fish.filter((f) => !f.out).length, 10, "a row of the sheet changed who is in");
  const n = JSON.stringify(a.out.saved).length;
  assert.ok(n < 20000, n + " bytes");
});

test("desk-fish: a save that cannot be read is never written over", async () => {
  const a = await app([346, 650], { v: 99 });
  a.frames(3); a.press("a"); a.frames(10); a.tap(170, 60); a.frames(80, 1000);
  assert.equal(a.out.saved, null);
});

test("desk-fish: a frame is cheap enough for a phone", () => {
  const DF = load(), s = DF.fresh(NOW);
  s.fish = []; [["neon", 10], ["betta", 1], ["panda", 3], ["loach", 2]].forEach((g) => DF.setCount(s, g[0], g[1]));
  const { L, w, live } = pool(DF, s), surf = DF.pen.surface(346, 650, 0);
  for (let i = 0; i < 60; i++) DF.minds.step(live, w, 1 / 30);
  const v = { st: s, live, on: true, t: 1, top: L.top };
  DF.tank.draw(surf, L, v);
  const t0 = performance.now();
  for (let i = 0; i < 40; i++) { v.t += 1 / 30; DF.tank.draw(surf, L, v); }
  const ms = (performance.now() - t0) / 40;
  assert.ok(ms < 40, `${ms.toFixed(1)} ms a frame`);                       /* a laptop takes about 5; this only catches a blow-up */
});
