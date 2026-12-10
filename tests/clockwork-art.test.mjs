/* Cogfall / 发条塔: the art pack contract. These tests are the gate a later artist runs after
   replacing src/21-art-pack.js: every configured sprite exists, every grid is rectangular and
   four-tone, every anchor is inside its frame, and the floor/cover have the promised sizes.
   The config may not exist while the engine agent is still working; the plan's keys are the
   fallback, so this test is useful from the first art commit. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "registry/apps/clockwork");

const PLAN = {
  maps: {
    floor: {
      art: "floor",
      path: [[0, 11, 11, 11], [11, 10, 11, 8], [10, 8, 1, 8], [1, 7, 1, 5], [2, 5, 11, 5], [11, 4, 11, 3], [10, 3, 6, 3]],
      slots: [[8, 0], [10, 0], [4, 1], [8, 2], [10, 2], [12, 2], [5, 3], [0, 4], [2, 4], [7, 4], [9, 4], [12, 4],
        [0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [10, 6], [12, 6], [0, 8], [12, 8], [2, 9], [4, 9], [6, 9],
        [8, 9], [10, 9], [0, 10], [12, 10]]
    }
  },
  towers: {
    gear: { art: "gear", levels: [1, 2, 3] },
    steam: { art: "steam", levels: [1, 2, 3] },
    pendulum: { art: "pendulum", levels: [1, 2, 3] },
    bolt: { art: "bolt", levels: [1, 2, 3] }
  },
  enemies: {
    soldier: { art: "soldier" }, spring: { art: "spring" }, sparrow: { art: "sparrow" }, tin: { art: "tin" },
    twin: { art: "twin" }, twinling: { art: "twinling" }, oiler: { art: "oiler" },
    boss1: { art: "boss1" }, boss2: { art: "boss2" }, boss3: { art: "boss3" }
  }
};

function load() {
  const sandbox = { console, Uint8Array, Math, JSON, Object, Array, String, Number, isFinite, Date };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (file) => vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), sandbox, { filename: file });

  run("sdk/lo-game.js");
  const configPath = path.join(APP, "src/00-config.js");
  const hasConfig = fs.existsSync(configPath);
  if (hasConfig) run("registry/apps/clockwork/src/00-config.js");
  run("registry/apps/clockwork/src/21-art-pack.js");
  run("registry/apps/clockwork/src/20-art.js");

  return { sandbox, hasConfig, config: (hasConfig && sandbox.CLOCK_CONFIG) || PLAN };
}

const { sandbox, config } = load();
const ART = sandbox.CLOCK_ART;
const CONFIG = config;

function framesOf(entry, where) {
  assert.ok(entry, where + " exists");
  assert.ok(Array.isArray(entry.frames) && entry.frames.length, where + " has frames");
  return entry.frames;
}

function checkGrid(rows, where) {
  assert.ok(Array.isArray(rows) && rows.length, where + " has rows");
  const w = rows[0].length;
  assert.ok(w > 0, where + " is not empty");
  rows.forEach((row, y) => {
    assert.equal(typeof row, "string", `${where} row ${y} is a string`);
    assert.equal(row.length, w, `${where} row ${y} is ${row.length} wide, expected ${w}`);
    assert.match(row, /^[.0123]+$/, `${where} row ${y} uses only .0123`);
  });
  return { w, h: rows.length };
}

function checkEntry(entry, where) {
  const frames = framesOf(entry, where);
  assert.ok(frames.length <= 4, where + " has at most 4 frames");
  let size = null;
  frames.forEach((rows, i) => {
    const s = checkGrid(rows, `${where} frame ${i}`);
    if (!size) size = s;
    assert.deepEqual(s, size, `${where} frames share one size`);
  });
  const a = entry.anchor;
  assert.ok(Array.isArray(a) && a.length === 2, where + " has a two-number anchor");
  assert.ok(Number.isInteger(a[0]) && Number.isInteger(a[1]), where + " anchor is integers");
  assert.ok(a[0] >= 0 && a[0] <= size.w, where + " anchor x is inside its frame");
  assert.ok(a[1] >= 0 && a[1] <= size.h, where + " anchor y is inside its frame");
  return { size, frames };
}

test("the art pack covers every configured key", () => {
  const towerKeys = Object.keys(CONFIG.towers || {});
  assert.ok(towerKeys.length >= 4, "the config names the four towers");
  towerKeys.forEach((kind) => {
    assert.ok(ART.towers[kind], "tower art " + kind);
    assert.equal(ART.towers[kind].levels.length, 3, kind + " has three levels");
    ART.towers[kind].levels.forEach((level, i) => {
      const f = framesOf(level, `${kind} level ${i + 1}`);
      assert.ok(f.length >= 1, `${kind} level ${i + 1} has a frame`);
    });
    /* level 2 and 3 must be visible upgrades, not a tone swap */
    const shown = ART.towers[kind].levels.map((l) => l.frames[0].join("\n"));
    assert.notEqual(shown[1], shown[0], `${kind} level 2 differs from level 1`);
    assert.notEqual(shown[2], shown[1], `${kind} level 3 differs from level 2`);
  });

  Object.keys(CONFIG.enemies || {}).forEach((kind) => {
    assert.ok(ART.enemies[kind], "enemy art " + kind);
    assert.ok(ART.enemies[kind].frames.length >= 1, kind + " has at least one frame");
  });
  assert.equal(ART.enemies.sparrow.frames.length, 2, "sparrow has two wing frames");
  assert.deepEqual(
    { w: ART.enemies.sparrow.frames[0][0].length, h: ART.enemies.sparrow.frames[0].length },
    { w: 12, h: 9 },
    "sparrow is about 12x9"
  );

  Object.keys(CONFIG.maps || {}).forEach((id) => {
    const key = (CONFIG.maps[id] && CONFIG.maps[id].art) || id;
    assert.equal(typeof ART.floor[key], "function", "floor painter " + key);
  });

  ["spark", "smoke", "coin", "gear", "ball", "bolt", "beam", "crack", "muzzle"].forEach((k) => {
    assert.ok(ART.fx[k], "fx " + k);
  });
  ["gear", "steam", "pendulum", "bolt", "clock", "coin", "lock"].forEach((k) => {
    assert.ok(ART.icons[k], "icon " + k);
  });
  assert.ok(ART.clockFace, "clock face");
  assert.ok(ART.cover, "cover");
  assert.ok(ART.coverCard, "card cover");
  assert.equal(typeof ART.bands, "function", "stage bands painter");
  assert.equal(typeof ART.ring, "function", "range/pulse ring painter");
});

test("every sprite is rectangular, four-tone and anchored inside", () => {
  Object.keys(ART.towers).forEach((kind) => {
    ART.towers[kind].levels.forEach((level, i) => checkEntry(level, `tower ${kind} L${i + 1}`));
  });
  Object.keys(ART.enemies).forEach((kind) => checkEntry(ART.enemies[kind], "enemy " + kind));
  Object.keys(ART.fx).forEach((kind) => {
    const e = ART.fx[kind];
    const { size } = checkEntry(e, "fx " + kind);
    const cx = size.w / 2, cy = size.h / 2;
    assert.ok(Math.abs(e.anchor[0] - cx) <= 1 && Math.abs(e.anchor[1] - cy) <= 1, "fx " + kind + " anchor is its centre");
  });
  Object.keys(ART.icons).forEach((kind) => checkGrid(ART.icons[kind], "icon " + kind));
  const face = checkGrid(ART.clockFace, "clockFace");
  assert.deepEqual(face, { w: 48, h: 48 }, "the clock face is 48 x 48");
});

test("projectiles, muzzle flashes and rings come from the pack", () => {
  sandbox.ART.init(CONFIG);
  const calls = { sprite: 0, line: 0, circle: 0, pixel: [] };
  const g = {
    sprite: () => { calls.sprite++; },
    line: () => { calls.line++; },
    circle: () => { calls.circle++; },
    pixel: (x, y, tone) => { calls.pixel.push([x, y, tone]); }
  };
  ["gear", "cannon", "steam", "bolt", "beam"].forEach((kind) => sandbox.ART.shot(g, kind, 100, 100, 0.7, 1));
  assert.ok(calls.sprite >= 5, "every projectile is a pack sprite");
  assert.equal(calls.line, 0, "shot() draws no primitive lines");
  assert.equal(calls.circle, 0, "shot() draws no primitive circles");
  const before = calls.sprite;
  ["gear", "steam", "pendulum", "bolt"].forEach((kind) => sandbox.ART.muzzle(g, kind, 100, 100, 120, 90, 1));
  assert.ok(calls.sprite > before, "muzzle() uses fx.muzzle");
  assert.equal(calls.line, 0, "muzzle() draws no primitive lines");
  assert.equal(calls.circle, 0, "muzzle() draws no primitive circles");

  sandbox.ART.ring(g, 50, 50, 12, 1);
  assert.ok(calls.pixel.length > 10, "ring() plots a dotted circle");
  calls.pixel.forEach(([x, y, tone]) => {
    assert.ok(tone >= 0 && tone <= 3, "ring tone is a pack tone");
    const d = Math.hypot(x - 50, y - 50);
    assert.ok(d >= 10.5 && d <= 13.5, "ring pixel sits on the radius");
  });
});

test("the floor and cover have the promised size and tones", () => {
  sandbox.ART.init(CONFIG);
  assert.deepEqual(sandbox.ART.missingKeys(), [], "no configured key is missing");

  const mapId = Object.keys(CONFIG.maps || { floor: { art: "floor" } })[0];
  const floor = sandbox.ART.floor(mapId);
  assert.equal(floor.w, 208, "floor width");
  assert.equal(floor.h, 192, "floor height");
  assert.equal(floor.px.length, 208 * 192, "floor pixel count");
  for (let i = 0; i < floor.px.length; i++) {
    assert.ok(floor.px[i] >= 0 && floor.px[i] <= 3, "floor pixel " + i + " is a tone");
  }

  const cover = sandbox.ART.cover();
  assert.equal(cover.w, 160, "cover width");
  assert.equal(cover.h, 240, "cover height");
  assert.equal(cover.px.length, 160 * 240, "cover pixel count");
  for (let i = 0; i < cover.px.length; i++) {
    assert.ok(cover.px[i] >= 0 && cover.px[i] <= 3, "cover pixel " + i + " is a tone");
  }
  const painted = new Uint8Array(cover.px);
  if (typeof cover.paint === "function") {
    cover.paint(painted, 12.3);
    assert.equal(painted.length, cover.px.length, "paint does not resize the picture");
    for (let i = 0; i < painted.length; i++) assert.ok(painted[i] >= 0 && painted[i] <= 3, "painted pixel " + i + " is a tone");
  }
  const card = sandbox.ART.coverCard();
  assert.equal(card.w, 160, "card cover width");
  assert.equal(card.h, 160, "card cover height");
  assert.equal(card.px.length, 160 * 160, "card cover pixel count");
  for (let i = 0; i < card.px.length; i++) {
    assert.ok(card.px[i] >= 0 && card.px[i] <= 3, "card cover pixel " + i + " is a tone");
  }
});

test("the floor uses the map's own path and slots", () => {
  /* a path cell's centre is paper; a slot ring uses the brass tones. If the painter ignored the
     config this would miss on a map with a different layout. */
  const map = CONFIG.maps[Object.keys(CONFIG.maps)[0]] || PLAN.maps.floor;
  const path = map.path || PLAN.maps.floor.path;
  const inside = {};
  path.forEach((seg) => {
    const c = seg[0], r = seg[1], c1 = seg[2], r1 = seg[3];
    const dc = c1 === c ? 0 : c1 > c ? 1 : -1, dr = r1 === r ? 0 : r1 > r ? 1 : -1;
    let cc = c, rr = r;
    for (;;) {
      inside[cc + "," + rr] = true;
      if (cc === c1 && rr === r1) break;
      cc += dc; rr += dr;
    }
  });
  const cells = Object.keys(inside).map((k) => k.split(",").map(Number));
  const floor = sandbox.ART.floor(Object.keys(CONFIG.maps)[0]);
  let bright = 0;
  cells.forEach(([c, r]) => {
    if (floor.px[(r * 16 + 8) * floor.w + c * 16 + 8] === 3) bright++;
  });
  assert.ok(bright >= Math.max(1, Math.floor(cells.length * 0.85)), "the road is drawn paper along the map path");

  const ids = Object.keys(CONFIG.maps);
  const images = ids.map((id) => sandbox.ART.floor(id).px);
  assert.notDeepEqual(Array.from(images[0]), Array.from(images[1]), "the gallery has its own floor art");
  assert.notDeepEqual(Array.from(images[1]), Array.from(images[2]), "the escapement room has its own floor art");
  ids.forEach((id, mapIndex) => {
    const configMap = CONFIG.maps[id], pixels = images[mapIndex];
    const road = {};
    configMap.path.forEach((seg) => {
      const dc = seg[0] === seg[2] ? 0 : seg[2] > seg[0] ? 1 : -1;
      const dr = seg[1] === seg[3] ? 0 : seg[3] > seg[1] ? 1 : -1;
      let x = seg[0], y = seg[1];
      for (;;) {
        road[x + "," + y] = true;
        if (x === seg[2] && y === seg[3]) break;
        x += dc; y += dr;
      }
    });
    const tiles = Object.keys(road);
    const paper = tiles.filter((key) => {
      const [x, y] = key.split(",").map(Number);
      return pixels[(y * 16 + 8) * 208 + x * 16 + 8] === 3;
    }).length;
    assert.ok(paper >= Math.floor(tiles.length * 0.85), id + " keeps its road readable");
  });
});

test("the three tunes parse and are original clockwork length", () => {
  vm.runInContext(fs.readFileSync(path.join(ROOT, "runtime/chip.js"), "utf8"), sandbox, { filename: "runtime/chip.js" });
  vm.runInContext(fs.readFileSync(path.join(APP, "src/41-music.js"), "utf8"), sandbox, { filename: "src/41-music.js" });
  const parse = sandbox.window.LopdaChip.parse;
  assert.ok(sandbox.CLOCK_MUSIC, "CLOCK_MUSIC exists");
  ["tick", "climb", "hour"].forEach((track) => {
    const song = sandbox.CLOCK_MUSIC[track];
    assert.ok(song, "track " + track);
    const r = parse(song);
    assert.equal(r.error, undefined, track + " parses: " + (r.error || ""));
    assert.ok(r.song.seconds > 12, track + " is a tune, not a jingle");
    assert.ok(r.song.seconds < 70, track + " loops in well under a minute");
    assert.ok(Object.keys(song).filter((k) => k !== "bpm").join("").length > 0, track + " has channels");
    assert.ok(Object.entries(song).filter(([k]) => k !== "bpm").every(([, v]) => typeof v === "string" && v.length < 8192), track + " is under the 8 KB MML limit");
  });
});

test("sound effects throttle and music follows the scene", () => {
  const calls = [];
  sandbox.PAD = {
    sfx: (v) => calls.push(v),
    music: { play: (song, o) => calls.push(["play", song.bpm, o && o.loop]), stop: () => calls.push(["stop"]) }
  };
  vm.runInContext(fs.readFileSync(path.join(APP, "src/40-audio.js"), "utf8"), sandbox, { filename: "src/40-audio.js" });
  vm.runInContext(fs.readFileSync(path.join(APP, "src/41-music.js"), "utf8"), sandbox, { filename: "src/41-music.js" });
  const A = sandbox.AUDIO;
  assert.ok(A, "AUDIO exists");
  assert.equal(A.sfx("build"), true, "a build sound is audible once");
  assert.equal(A.sfx("build"), false, "the same event inside 60 ms is dropped");
  assert.equal(A.sfx("tap"), true, "a named UI sound uses the runtime's voice");
  assert.equal(A.sfx("nonsense"), false, "an unknown name is silent");
  assert.equal(A.music("tick"), true, "the intermission starts");
  assert.equal(A.music("tick"), false, "the same track is not restarted");
  assert.equal(A.music("climb"), true, "the wave track starts on a scene change");
  A.stopMusic();
  assert.equal(A.music("climb"), true, "a stopped track can start again");
});

test("the manifest is a legal lopda/1 game card", () => {
  const m = JSON.parse(fs.readFileSync(path.join(APP, "manifest.json"), "utf8"));
  assert.equal(m.spec, "lopda/1");
  assert.equal(m.id, "clockwork");
  assert.equal(m.category, "game");
  assert.equal(m.version, "1.3.0");
  assert.equal(m.license, "MIT");
  assert.deepEqual(m.permissions, []);
  assert.equal(m.buttons, true);
  assert.ok(m.name.length > 0 && m.name.length <= 8, "name is short");
  assert.ok(Array.from(m.i18n.en.name).length <= 8, "English name fits");
  assert.ok(Array.from(m.description).length <= 80, "Chinese description fits");
  assert.ok(Array.from(m.i18n.en.description).length <= 80, "English description fits");
  assert.ok(!/pendulum/i.test(m.i18n.en.description), "English description matches the tower's display name");
  assert.equal(m.icon.length, 16, "icon has 16 rows");
  m.icon.forEach((row) => assert.match(row, /^[.0123]{16}$/, "icon row " + row));
});
