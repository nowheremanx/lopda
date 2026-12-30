// sdk/lo-streets.js with 单王's own part (registry/apps/courier-king/src/12-away.js): three made-up cities become maps that keep the
// rules the hand-drawn ones keep (tests/courier-king.test.mjs), step by step, the same every time; and what 单王 keeps of a place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { read } from "./helpers.mjs";
import { sha, LIBS, LIBS_VERSION, LIBS_MIN } from "../tools/lo-game-lib.mjs";

const SRC = "registry/apps/courier-king/src/";
/* as one function in this realm, not in a vm context: there every look-up of Math is many times slower */
const { CK, LoStreets } = new Function(["sdk/lo-streets.js", SRC + "00-map.js", SRC + "10-rules.js", SRC + "12-away.js"].map(read).join("\n") + "\nreturn { CK: CK, LoStreets: LoStreets };")();
const cities = createRequire(import.meta.url)("../sdk/dev-streets.js")(), A = CK.AWAY;
const win = {}; new Function("window", read("runtime/streets.js")).call(win, win); const font = new Function(read("runtime/streets/letters8.js") + "\nreturn LopdaStreetLetters;")();
function planOf(city, name = city) {
  const p = { v: 1, name, reach: 1600, credit: "x", lines: [], lakes: [], marks: [], water: [], green: [], ...cities[city] };
  p.letters = (win.LopdaStreets || globalThis.LopdaStreets).letters(p, font); return p;
}
/* one try of each size is enough to see that the rules hold; the whole search is what the app does */
function made(plan, o) { const job = A.job(plan, o); let n = 0, part = 0; while (!job.step()) { n++; assert.ok(job.part >= part - 1e-9 && job.part <= 1, "it only goes forward"); part = job.part; assert.ok(n < 5000); } return { job, n }; }

test("the current lo-streets.js is a released version, as written and stripped", () => {
  const versions = JSON.parse(read("sdk/lo-streets.versions.json"));
  assert.equal(versions[LIBS_VERSION], sha(LIBS), "bump VERSION and add the new hashes to sdk/lo-streets.versions.json");
  assert.equal(versions[LIBS_VERSION + " min"], sha(LIBS_MIN)); assert.equal(LoStreets.VERSION, LIBS_VERSION);
});

const MAPS = {};
for (const city of ["big", "grid", "old"]) test(`${city}: a real plan becomes a map that a thumb can ride`, () => {
  const { job, n } = made(planOf(city), { halves: [800, 1250], apart: [21] }); assert.ok(job.best, "a map"); assert.ok(n > 20, "in many small steps");
  const M = MAPS[city] = JSON.parse(JSON.stringify(job.best.map)), G = CK.graph(M);          // as it comes back from the store
  assert.ok(M.nodes.length >= 12 && M.roads.length >= 16, `${M.nodes.length} corners, ${M.roads.length} roads`);
  for (const row of G.D) for (const d of row) assert.ok(d < 1000, "a point nobody can ride to");
  G.out.forEach((x, i) => {
    assert.ok(x.length >= 2, `dead end at ${M.nodes[i]}`);
    for (const p of x) for (const q of x) if (p !== q) assert.ok(p.x * q.x + p.y * q.y < 0.93, `two ways at ${M.nodes[i]} that a thumb cannot tell apart`);
    for (const p of x) assert.ok(Array.from({ length: 72 }, (_, k) => k * Math.PI / 36).some((t) => { const c = (q) => q.x * Math.cos(t) + q.y * Math.sin(t); return c(p) > 0.7 && x.every((q) => q === p || c(q) < c(p) - 0.03); }), `no swipe for a road at ${M.nodes[i]}`);
  });
  assert.equal(G.places.filter((p) => p.shop).length, M.shops.length); assert.ok(G.places.filter((p) => !p.shop).length > 8);
  /* nothing slips under the score or off the picture */
  for (const c of M.nodes) assert.ok(c[1] - 22 >= 1 && c[1] + 8 <= M.h && c[0] - 7 >= 0 && c[0] + 8 <= M.w, `the bike at ${c}`);
  for (const p of G.places) assert.ok(p.y - (p.shop ? 22 : 17) >= 1 && p.x - (p.shop ? 10 : 7) >= 0 && p.x + (p.shop ? 11 : 7) <= M.w, `the sign at ${p.x}, ${p.y}`);
  assert.ok(M.signs.length + M.words.length >= 3, "it has the names of its streets"); assert.ok(M.first.length >= 1);
  for (const t of [...M.signs, ...M.words, ...M.waters]) for (const c of t[0]) assert.ok(M.letters[c], "a letter with no dots");
  assert.ok(JSON.stringify(M).length < 30000, `${JSON.stringify(M).length} bytes`);
});

test("the same plan gives the same map; the place is known by it, so its record is found again", () => {
  const again = JSON.parse(JSON.stringify(made(planOf("old"), { halves: [800, 1250], apart: [21] }).job.best.map));
  assert.deepEqual(again, MAPS.old); assert.equal(A.place("a", again).id, A.place("b", MAPS.old).id); assert.notEqual(A.place("a", MAPS.big).id, A.place("a", MAPS.old).id);
});

test("too few streets make no map, and say so instead of breaking", () => {
  for (const streets of [[], [{ kind: "residential", name: "A", points: [[0, 0], [300, 0]] }]]) assert.equal(made({ ...planOf("old"), streets }).job.best, null);
});

test("the old town has its river, with bridges one can feel: slower up, quicker down, and the story's rules stay as they were", () => {
  const M = MAPS.old, r = M.roads.find((x) => x.deck && !x.walk); assert.ok(M.wet, "water"); assert.ok(r, "a bridge");
  const ride = (slopes) => {
    let R = CK.run({ seed: 3, day: 1, graph: CK.graph(M) }); if (slopes) R = CK.slopes(R); const me = R.me, x = R.G.exit(r.a, r.b), v = []; R.orders.length = 0;
    Object.assign(me, { from: r.a, to: r.b, len: x.len, hx: x.x, hy: x.y, d: Math.max(0, r.deck[0] - 3), v: 50, wish: null, safe: 99 });
    while (me.from === r.a && me.to === r.b && v.length < 600) { R.step(1 / 60); if (me.d > r.deck[0] && me.d < r.deck[1]) v.push([me.v, me.lift || 0]); } return v;
  };
  const up = ride(true), flat = ride(false), low = Math.min(...up.map((q) => q[0])), high = Math.max(...up.map((q) => q[0]));
  assert.ok(low < 42, `${low}`); assert.ok(high > low * 1.4, `${low} to ${high}`); assert.ok(Math.max(...up.map((q) => q[1])) > 2, "and one sees it"); assert.ok(flat.every((q) => q[1] === 0 && q[0] >= 45));
  /* a hand-drawn quarter rides to the pixel as before, also after a ride elsewhere */
  const trace = () => { const R = CK.run({ seed: 7, day: 12, heat: 2, gear: {} }); R.begin(); for (let i = 0; i < 3600; i++) { if (i % 90 === 0) R.steer(...[[1, 0], [0, 1], [-1, 0], [0, -1]][(i / 90) % 4]); R.step(1 / 60); } return JSON.stringify([R.me.x, R.me.y, R.me.earn, R.rivals.map((m) => [m.x, m.y, m.earn])]); };
  const was = trace(), R = A.run(A.place("x", M), { seed: 1, date: 20261230 }); R.begin(); for (let i = 0; i < 600; i++) R.step(1 / 60); assert.equal(trace(), was);
});

test("a run elsewhere: two minutes, all three rivals, one weather a day for everybody, a plain bike", () => {
  const p = A.place("x", MAPS.big), kinds = new Set();
  for (let d = 1; d <= 28; d++) { const k = A.kind(p, 20270100 + d); assert.equal(k, A.kind({ id: p.id }, 20270100 + d)); kinds.add(k); } assert.ok(kinds.size >= 5, [...kinds].join());
  const R = A.run(p, { seed: 1, date: 20270101 }); assert.equal(R.left, 120); assert.deepEqual([...R.day.who], ["fei", "zhou", "xue"]); assert.equal(R.day.kind, A.kind(p, 20270101)); assert.equal(R.guard, 0); assert.equal(R.G.map, p.map);
  R.begin(); while (!R.over) R.step(1 / 60); assert.ok(R.rivals.some((m) => m.done > 3), "the others find their way");
});

test("the record is the run with the most orders, then the wider lead; winning heats the place, losing cools it", () => {
  const p = A.place("x", MAPS.big), end = (done, earn, his) => A.done(p, { me: { done, earn }, best: () => ({ earn: his }) });
  let e = end(10, 100, 140); assert.deepEqual(p.best, { done: 10, lead: -40 }); assert.equal(e.was, null); assert.ok(p.heat < 0);
  e = end(9, 200, 100); assert.equal(e.better, false); assert.equal(p.best.done, 10); const cold = p.heat; e = end(10, 150, 140); assert.ok(e.better); assert.equal(p.best.lead, 10); assert.ok(p.heat > cold); assert.equal(p.rides, 3);
});

test("twelve places are kept, the last ridden first; a known one keeps its record; what is damaged is left out", () => {
  let list = []; const at = (i) => ({ ...A.place("p" + i, MAPS.big), id: i });
  for (let i = 0; i < 12; i++) list = A.add(list, at(i)).list; assert.equal(list.length, 12); list[11].best = { done: 5, lead: 1 };
  let r = A.add(list, { ...at(0) }); assert.equal(r.gone, null); assert.equal(r.at.best.done, 5); assert.equal(r.list[0].id, 0); r = A.add(r.list, at(99)); assert.equal(r.list.length, 12); assert.equal(r.gone.id, 1);
  const good = JSON.parse(JSON.stringify({ v: 1, places: [A.place("ok", MAPS.big), null, { name: "x" }, { ...A.place("y", MAPS.old), map: { ...MAPS.old, start: { from: 0, to: 0 } } }] }));
  assert.deepEqual(A.read(good).map((p) => p.name), ["ok"]); for (const d of [null, {}, { v: 2, places: good.places }, { v: 1 }]) assert.equal(A.read(d).length, 0);
});
