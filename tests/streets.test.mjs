// The street-plan module ported from experiments/street-game into runtime/streets.js.
// All tiles are built by the small encoder here; no network, no real OSM data.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { read, runScript } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const refReadTile = require("../experiments/street-game/tiles.js");
const refLetters = require("../experiments/street-game/letters.js");
const S = runScript("runtime/streets.js", { Promise }).LopdaStreets;

/* ---- a tiny MVT encoder, just enough to make the tiles these tests need ---- */
function cat() { return Buffer.concat([].slice.call(arguments)); }
function uvar(n) {
  const out = [];
  while (n >= 128) { out.push((n & 127) | 128); n = Math.floor(n / 128); }
  out.push(n);
  return Buffer.from(out);
}
function tag(f, w) { return uvar((f << 3) | w); }
function bytesField(f, b) { return cat(tag(f, 2), uvar(b.length), b); }
function strField(f, s) { return bytesField(f, Buffer.from(s, "utf8")); }
function uintField(f, n) { return cat(tag(f, 0), uvar(n)); }
function packedField(f, arr) { return bytesField(f, Buffer.concat(arr.map(uvar))); }
function zz(n) { return (n << 1) ^ (n >> 31); }

function geom(pts, close) {
  const words = [1 | (1 << 3)], p = pts.map((q) => [Math.round(q[0] * 4096), Math.round(q[1] * 4096)]);
  let x = 0, y = 0;
  p.forEach((q, i) => {
    words.push(zz(q[0] - x), zz(q[1] - y)); x = q[0]; y = q[1];
    if (i === 0 && p.length > 1) words.push(2 | ((p.length - 1) << 3));
  });
  if (close) words.push(7 | (1 << 3));
  return packedField(4, words);
}
function idx(list, item) {
  const k = JSON.stringify(item);
  for (let i = 0; i < list.length; i++) if (JSON.stringify(list[i]) === k) return i;
  list.push(item);
  return list.length - 1;
}
function feat(table, props, pts, close) {
  const tags = [];
  for (const k of Object.keys(props)) {
    const v = props[k];
    tags.push(idx(table.keys, k), idx(table.values, typeof v === "boolean" ? { b: v } : { s: String(v) }));
  }
  return cat(packedField(2, tags), geom(pts, close));
}
function layer(name, table, features) {
  const parts = [strField(1, name), uintField(5, 4096)];
  table.keys.forEach((k) => parts.push(strField(3, k)));
  table.values.forEach((v) => parts.push(bytesField(4, v.b !== undefined ? cat(tag(7, 0), uvar(v.b ? 1 : 0)) : strField(1, v.s))));
  features.forEach((f) => parts.push(bytesField(2, f)));
  return Buffer.concat(parts);
}
function tile(layers) { return Buffer.concat(layers.map((l) => bytesField(3, l))); }

function sampleTile() {
  const t = { keys: [], values: [] }, wl = { keys: [], values: [] }, wp = { keys: [], values: [] };
  const land = { keys: [], values: [] }, pois = { keys: [], values: [] }, pt = { keys: [], values: [] };
  const lakes = { keys: [], values: [] }, ocean = { keys: [], values: [] };
  return tile([
    layer("street_labels", t, [
      feat(t, { kind: "primary", name: "建国路" }, [[0.1, 0.2], [0.5, 0.2], [0.9, 0.6]]),
      feat(t, { kind: "secondary", name: "Broadway" }, [[0.1, 0.9], [0.3, 0.7]]),
      feat(t, { kind: "primary", name: "东直门隧道", tunnel: true }, [[0.2, 0.2], [0.8, 0.2]])
    ]),
    layer("water_lines", wl, [
      feat(wl, { kind: "river", name: "通惠河" }, [[0.2, 0.1], [0.8, 0.4]]),
      feat(wl, { kind: "stream", name: "小溪" }, [[0.1, 0.4], [0.9, 0.4]])
    ]),
    layer("water_polygons", wp, [
      feat(wp, { kind: "lake" }, [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4], [0.2, 0.2]], true),
      feat(wp, { kind: "glacier" }, [[0.6, 0.6], [0.8, 0.6], [0.8, 0.8], [0.6, 0.6]], true)
    ]),
    layer("land", land, [
      feat(land, { kind: "park" }, [[0.5, 0.5], [0.7, 0.5], [0.7, 0.7], [0.5, 0.5]], true),
      feat(land, { kind: "sand" }, [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2], [0.1, 0.1]], true)
    ]),
    layer("pois", pois, [
      feat(pois, { amenity: "theatre", name: "首都剧场" }, [[0.4, 0.4]]),
      feat(pois, { historic: "monument", tourism: "museum", name: "纪念碑" }, [[0.6, 0.3]])
    ]),
    layer("public_transport", pt, [
      feat(pt, { kind: "station", name: "国贸站" }, [[0.5, 0.5]]),
      feat(pt, { kind: "bus_stop", name: "不收" }, [[0.6, 0.5]])
    ]),
    layer("water_polygons_labels", lakes, [
      feat(lakes, { kind: "lake", name: "昆明湖" }, [[0.3, 0.3]])
    ]),
    layer("ocean", ocean, [
      feat(ocean, {}, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0]], true)
    ])
  ]);
}

function streetTile(name, pts, kind) {
  const t = { keys: [], values: [] };
  return tile([layer("street_labels", t, [feat(t, { kind: kind || "primary", name: name }, pts)])]);
}

const FONT = runScript("runtime/streets/letters8.js", {}).LopdaStreetLetters;

/* generate.js's letter() encoding, for checking plan.letters bit for bit */
function generateLetter(c) {
  const at = {}, raw = Buffer.from(FONT.dots, "base64").toString("latin1");
  Array.from(FONT.chars).forEach((k, i) => { at[k] = i; });
  const i = at[c];
  let h = "";
  if (i == null) return "";
  for (let k = 0; k < 8; k++) h += (256 + raw.charCodeAt(i * 8 + k)).toString(16).slice(1);
  return h;
}

/* a manual clock and a fake fetch: nothing reaches the network */
function makeEnv(opts) {
  const o = opts || {};
  let now = 0, seq = 0, inflight = 0, maxInflight = 0;
  const timers = {}, calls = [];
  const env = {
    url: o.url || "https://tiles.example.invalid/14/{x}/{y}.mvt",
    letters: () => Promise.resolve(o.letters || FONT),
    setTimeout(fn, ms) { const id = ++seq; timers[id] = { fn, at: now + ms }; return id; },
    clearTimeout(id) { delete timers[id]; },
    fetch(url) {
      calls.push(url);
      inflight++;
      maxInflight = Math.max(maxInflight, inflight);
      return Promise.resolve().then(() => o.fetch(url, calls.length)).then(
        (r) => { inflight--; return r; }, (e) => { inflight--; throw e; }
      );
    },
    advance(ms) {
      now += ms;
      for (const id of Object.keys(timers)) {
        const t = timers[id];
        if (t && t.at <= now) { delete timers[id]; t.fn(); }
      }
    },
    async flushTimers() {
      for (let k = 0; k < 300; k++) {
        const ids = Object.keys(timers);
        if (!ids.length) { await Promise.resolve(); continue; }
        const next = Math.min(...ids.map((id) => timers[id].at));
        env.advance(next - now);
        await Promise.resolve();
      }
    },
    calls, get maxInflight() { return maxInflight; }
  };
  return env;
}
function response(bytes, status) {
  return { status: status == null ? 200 : status, ok: (status == null ? 200 : status) >= 200 && (status == null ? 200 : status) < 300,
    arrayBuffer: () => Promise.resolve(bytes) };
}
function urlXY(url) {
  const m = /\/(\d+)\/(\d+)\.mvt$/.exec(url);
  return [+m[1], +m[2]];
}

test("loading streets.js makes no requests and exposes its five functions", () => {
  let fetched = 0;
  const ctx = runScript("runtime/streets.js", {
    fetch() { fetched++; throw new Error("network"); }, Promise
  });
  assert.equal(fetched, 0);
  assert.deepEqual(Object.keys(ctx.LopdaStreets).sort(),
    ["CREDIT", "FAMOUS", "MAX_TILES", "join", "letters", "load", "readTile", "tilesFor"]);
  for (const k of ["readTile", "tilesFor", "join", "load", "letters"]) assert.equal(typeof ctx.LopdaStreets[k], "function");
});

test("readTile matches experiments/street-game/tiles.js byte for byte on a hand-built tile", () => {
  const bytes = sampleTile();
  const mine = S.readTile(bytes);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(mine)), refReadTile(bytes));
  assert.equal(mine.streets.length, 2);
  assert.equal(mine.streets[0].name, "建国路");
  assert.equal(mine.lines.length, 1);
  assert.equal(mine.water.length, 2);
  assert.equal(mine.green.length, 1);
  assert.equal(mine.marks.length, 3);
  assert.equal(mine.lakes.length, 1);
});

test("every truncation of a tile is read without hanging, all under five seconds", () => {
  const bytes = sampleTile();
  const t0 = Date.now();
  for (let n = 0; n < bytes.length; n++) {
    try {
      const out = S.readTile(bytes.subarray(0, n));
      assert.equal(typeof out, "object");
    } catch (e) {
      assert.equal(e.code, "offline");
    }
  }
  assert.ok(Date.now() - t0 < 5000, "truncations must finish in 5 seconds");
});

test("a street crossing two adjacent tiles is clipped once per tile and meets at the seam", () => {
  const lat = 40, lon = 116.461, list = S.tilesFor(lat, lon, 1600);
  const j = list[Math.floor(list.length / 2)];
  assert.ok(list.some((q) => q.x === j.x + 1 && q.y === j.y));
  const a = streetTile("Seam St", [[0.8, 0.5], [1.2, 0.5]]);
  const b = streetTile("Seam St", [[-0.2, 0.5], [0.2, 0.5]]);
  const plan = S.join([{ x: j.x, y: j.y, tile: S.readTile(a) }, { x: j.x + 1, y: j.y, tile: S.readTile(b) }], lat, lon, 1600);
  const parts = plan.streets.filter((s) => s.name === "Seam St");
  assert.equal(parts.length, 2, "one clipped part per tile, nothing twice");
  parts.sort((p, q) => p.points[0][0] - q.points[0][0]);
  const left = parts[0].points[parts[0].points.length - 1], right = parts[1].points[0];
  assert.ok(Math.hypot(left[0] - right[0], left[1] - right[1]) < 0.2, "seam gap under 0.2 m");
  assert.ok(left[0] <= right[0] + 0.2, "no overlap across the seam");
});

test("metres conversion at latitude 0, 40 and 60 stays within 1%", () => {
  for (const lat of [0, 40, 60]) {
    const lon = 116.461, reach = 1600, j = S.tilesFor(lat, lon, reach)[0];
    const tile = streetTile("Scale St", [[0.4, 0.5], [0.6, 0.5]]);
    const plan = S.join([{ x: j.x, y: j.y, tile: S.readTile(tile) }], lat, lon, reach);
    assert.equal(plan.streets.length, 1);
    const p = plan.streets[0].points;
    const got = Math.abs(p[1][0] - p[0][0]);
    const want = 0.2 / 16384 * 40075017 * Math.cos(lat * Math.PI / 180);
    assert.ok(Math.abs(got - want) / want < 0.01, `lat ${lat}: ${got} vs ${want}`);
  }
});

test("tilesFor wraps across longitude 180 and drops out-of-range y", () => {
  const a = S.tilesFor(0, 179.999, 1600), b = S.tilesFor(0, -179.999, 1600);
  assert.ok(a.some((t) => t.x === 16383), "179.999 has the west side");
  assert.ok(a.some((t) => t.x === 0), "179.999 has the east side");
  assert.ok(b.some((t) => t.x === 0), "-179.999 has the east side");
  assert.ok(b.some((t) => t.x === 16383), "-179.999 has the west side");
  for (const t of a.concat(b)) assert.ok(t.x >= 0 && t.x < 16384 && t.y >= 0 && t.y < 16384);
  const top = S.tilesFor(85.0511, 0, 1600);
  assert.ok(top.length > 0 && top.every((t) => t.y >= 0 && t.y < 16384));
});

test("load: success, credit, no coordinates or addresses in the plan, letters match generate.js", async () => {
  const lat = 39.9087, lon = 116.4610, reach = 1600;
  const tile = streetTile("建国路", [[0.2, 0.5], [0.8, 0.5]]);
  const env = makeEnv({ fetch: () => Promise.resolve(response(tile)) });
  const plan = await S.load({ lat, lon, name: "国贸", reach }, env);
  assert.equal(plan.v, 1);
  assert.equal(plan.name, "国贸");
  assert.equal(plan.reach, 1600);
  assert.equal(plan.credit, "© OpenStreetMap contributors");
  assert.deepEqual(Object.keys(plan).sort(),
    ["credit", "green", "lakes", "letters", "lines", "marks", "name", "reach", "streets", "v", "water"]);
  assert.ok(plan.streets.length >= 1);
  for (const s of plan.streets) for (const q of s.points) {
    assert.equal(q[0], Math.round(q[0] * 10) / 10);
    assert.equal(q[1], Math.round(q[1] * 10) / 10);
  }
  const json = JSON.stringify(plan);
  assert.ok(!json.includes(String(lat)), "no latitude in the plan");
  assert.ok(!json.includes(String(lon)), "no longitude in the plan");
  assert.ok(!json.includes("https://tiles.example.invalid"), "no tile address in the plan");
  const used = new Set([plan.name]);
  for (const key of ["streets", "lines", "lakes", "marks"]) plan[key].forEach((item) => used.add(item.name || ""));
  const expected = new Set();
  for (const name of used) for (const c of name) if (FONT.chars.includes(c)) expected.add(c);
  assert.deepEqual(Object.keys(plan.letters).sort(), [...expected].sort(), "only font characters used by names");
  for (const c of Object.keys(plan.letters)) assert.equal(plan.letters[c], generateLetter(c));
  assert.match(plan.letters["国"], /^[0-9a-f]{16}$/);
});

test("load: 404 and 204 are empty tiles, so a streetless place fails with empty", async () => {
  for (const status of [404, 204]) {
    const env = makeEnv({ fetch: () => Promise.resolve(response(Buffer.alloc(0), status)) });
    await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "空", reach: 1600 }, env), (e) => e.code === "empty");
    assert.equal(env.calls.length, new Set(env.calls).size, "no retry for 404/204");
  }
  const blank = tile([layer("water_lines", { keys: [], values: [] }, [])]);
  const env = makeEnv({ fetch: () => Promise.resolve(response(blank)) });
  await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "空", reach: 1600 }, env), (e) => e.code === "empty");
});

test("load: a 15-second timeout fails with offline", async () => {
  const env = makeEnv({ fetch: () => new Promise(() => {}) });
  const p = S.load({ lat: 39.9087, lon: 116.4610, name: "慢", reach: 1600 }, env);
  await env.flushTimers();
  await assert.rejects(p, (e) => e.code === "offline");
});

test("load: one failed tile is retried once and then succeeds", async () => {
  const tile = streetTile("国贸路", [[0.2, 0.5], [0.8, 0.5]]);
  let first = true;
  const env = makeEnv({
    fetch(url) {
      return Promise.resolve().then(() => {
        if (first && url === env.calls[0]) { first = false; throw new Error("transient"); }
        return response(tile);
      });
    }
  });
  const plan = await S.load({ lat: 39.9087, lon: 116.4610, name: "国贸", reach: 1600 }, env);
  assert.ok(plan.streets.length >= 1);
  assert.equal(env.calls.length, new Set(env.calls).size + 1, "exactly one retry");
});

test("load: persistent failure rejects with offline after one retry per tile", async () => {
  const env = makeEnv({ fetch: () => Promise.reject(new Error("down")) });
  await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "断网", reach: 1600 }, env), (e) => e.code === "offline");
  assert.equal(env.calls.length, new Set(env.calls).size * 2, "each tile tried twice");
});

test("load: once it has failed nothing more is asked for, and what is on its way is let go", async () => {
  let aborted = 0;
  const env = makeEnv({ fetch: (url) => url === env.calls[0] ? Promise.resolve(response(new Uint8Array(0), 429)) : new Promise(() => {}) });
  env.AbortController = function () { this.signal = {}; this.abort = () => { aborted++; }; };
  assert.ok(S.tilesFor(39.9087, 116.4610, 3200).length > 4);
  await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "忙", reach: 3200 }, env), (e) => e.code === "offline");
  for (let k = 0; k < 50; k++) await Promise.resolve();
  assert.equal(env.calls.length, 4, "a refusal is not asked again, and the tiles still waiting are never asked for");
  assert.equal(aborted, 4);
});

test("the file parses where strict mode allows no function inside a block (ES5 engines)", () => {
  let depth = 0;                                    // two spaces a level: a declaration may only open a function's own body
  const lines = read("runtime/streets.js").split("\n"), open = [];
  for (const l of lines) {
    const at = l.search(/\S/); if (at < 0) continue;
    while (open.length && open[open.length - 1].at >= at && /^\s*\}/.test(l)) open.pop();
    if (/^\s*function \w+\(/.test(l) && open.length) assert.ok(open[open.length - 1].fn, "function in a block: " + l.trim());
    if (/\{\s*(\/\/.*|\/\*.*\*\/)?$/.test(l)) open.push({ at, fn: /function\b[^{]*\{\s*(\/\/.*)?$/.test(l) });
    depth = Math.max(depth, open.length);
  }
  assert.ok(depth > 3);
});

test("load: invalid place or reach fails with empty, and load stays usable after failure", async () => {
  await assert.rejects(S.load({ lat: 999, lon: 0, name: "坏", reach: 1600 }, makeEnv()), (e) => e.code === "empty");
  await assert.rejects(S.load({ lat: 39.9, lon: 116.4, name: "坏", reach: 800 }, makeEnv()), (e) => e.code === "empty");
  const bad = makeEnv({ fetch: () => Promise.reject(new Error("down")) });
  await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "坏", reach: 1600 }, bad), (e) => e.code === "offline");
  const good = makeEnv({ fetch: () => Promise.resolve(response(streetTile("国贸路", [[0.2, 0.5], [0.8, 0.5]]))) });
  const plan = await S.load({ lat: 39.9087, lon: 116.4610, name: "国贸", reach: 1600 }, good);
  assert.ok(plan.streets.length >= 1);
});

test("load: a second overlapping load fails immediately with busy, and the first finishes", async () => {
  const waiting = [];
  const env = makeEnv({ fetch: () => new Promise((done) => { waiting.push(done); }) });
  const first = S.load({ lat: 39.9087, lon: 116.4610, name: "一", reach: 1600 }, env);
  await assert.rejects(S.load({ lat: 31.24, lon: 121.48, name: "二", reach: 1600 }, makeEnv()), (e) => e.code === "busy");
  const tile = streetTile("国贸路", [[0.2, 0.5], [0.8, 0.5]]);
  for (let k = 0; k < 20; k++) {
    await Promise.resolve();
    while (waiting.length) waiting.shift()(response(tile));
  }
  await first;
  const after = makeEnv({ fetch: () => Promise.resolve(response(tile)) });
  assert.ok((await S.load({ lat: 39.9087, lon: 116.4610, name: "三", reach: 1600 }, after)).streets.length >= 1);
});

test("load: never more than four requests in flight at once", async () => {
  const lat = 39.9087, lon = 116.4610, reach = 3200;
  assert.ok(S.tilesFor(lat, lon, reach).length > 4);
  const env = makeEnv({
    fetch(url) {
      const [x, y] = urlXY(url);
      return new Promise((resolve) => env.setTimeout(() => resolve(response(streetTile("建国路", [[0.2, 0.5], [0.8, 0.5]]))), 10));
    }
  });
  const p = S.load({ lat, lon, name: "国贸", reach }, env);
  for (let i = 0; i < 60; i++) {
    env.advance(10);
    for (let k = 0; k < 5; k++) await Promise.resolve();
    assert.ok(env.maxInflight <= 4, "at most 4 in flight, got " + env.maxInflight);
  }
  const plan = await p;
  assert.equal(env.maxInflight, 4, "four at once, and no more");
  assert.ok(env.calls.length >= 9);
  assert.ok(plan.streets.length >= 1);
});

test("runtime/streets/letters8.js keeps the OFL text and only renames the global", () => {
  const src = read("runtime/streets/letters8.js");
  const exp = read("experiments/street-game/letters.js");
  assert.ok(src.includes("SIL OPEN FONT LICENSE Version 1.1"), "full OFL notice stays");
  assert.ok(src.includes("Copyright (c) 2022, TakWolf"));
  assert.equal(src, exp.replace(/STREET_LETTERS/g, "LopdaStreetLetters"));
  assert.doesNotThrow(() => new vm.Script(src, { filename: "runtime/streets/letters8.js" }));
  assert.equal(FONT.chars.length * 8, Buffer.from(FONT.dots, "base64").length);
  assert.equal(S.FAMOUS.length, 23);
  assert.equal(read("runtime/sw.js").includes('"streets/letters8.js"'), true);
  assert.equal(read("runtime/index.html").includes('"streets/letters8.js"'), false);
});

/* the place page's 停 (B while it loads): env.signal stops the load, nothing more is asked for, and it ends with "stopped" */
test("load: env.signal stops the load: what is on its way is let go, nothing more is asked, the code is stopped", async () => {
  let aborted = 0, listener = null;
  const signal = { aborted: false, addEventListener(type, fn) { if (type === "abort") listener = fn; } };
  const env = makeEnv({ fetch: () => new Promise(() => {}) });
  env.signal = signal;
  env.AbortController = function () { this.signal = {}; this.abort = () => { aborted++; }; };
  const p = S.load({ lat: 39.9087, lon: 116.4610, name: "停", reach: 3200 }, env);
  for (let k = 0; k < 10; k++) await Promise.resolve();
  assert.equal(env.calls.length, 4);
  signal.aborted = true; listener();
  await assert.rejects(p, (e) => e.code === "stopped");
  for (let k = 0; k < 50; k++) await Promise.resolve();
  assert.equal(env.calls.length, 4, "no tile is asked for after the stop");
  assert.equal(aborted, 4);
  /* a stopped load leaves the module free for the next one */
  const tile = streetTile("建国路", [[0.2, 0.5], [0.8, 0.5]]);
  const again = makeEnv({ fetch: () => Promise.resolve(response(tile)) });
  assert.equal((await S.load({ lat: 39.9087, lon: 116.4610, name: "再来", reach: 1600 }, again)).name, "再来");
});

test("load: a signal aborted before the start asks for nothing", async () => {
  const env = makeEnv({ fetch: () => { throw new Error("must not be asked"); } });
  env.signal = { aborted: true, addEventListener() {} };
  await assert.rejects(S.load({ lat: 39.9087, lon: 116.4610, name: "停", reach: 1600 }, env), (e) => e.code === "stopped");
  assert.equal(env.calls.length, 0);
});
