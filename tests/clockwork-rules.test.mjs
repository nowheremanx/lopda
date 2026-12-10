// 发条塔 / Clockwork: the simulation's rules, units and save round trip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEngine, playRun } from "../tools/clockwork-sim.mjs";

const { TD, config } = loadEngine();
const clone = (v) => JSON.parse(JSON.stringify(v));

function pathLength(state) {
  let last = null;
  for (let s = 0; s < 10000; s += 4) {
    const p = TD.pathPoint(state, s);
    if (last && p.x === last.x && p.y === last.y) return s - 4;
    last = p;
  }
  throw new Error("path does not end");
}

/* A tower on slot 26 sits above the door, so an enemy at s=0 is in range of
   every tower's first level. */
const SLOT = 26;

function addEnemy(state, id, opts = {}) {
  const def = config.enemies[id];
  const s = opts.s == null ? 0 : opts.s;
  const fly = opts.fly == null ? !!def.fly : !!opts.fly;
  const p = TD.pathPoint(state, s, fly);
  const hp = opts.hp == null ? def.hp : opts.hp;
  const e = {
    uid: state.nextUid++,
    id: id,
    s: s,
    fly: fly,
    hp: hp,
    maxHp: opts.maxHp == null ? def.hp : opts.maxHp,
    speed: opts.speed == null ? def.speed : opts.speed,
    slow: 1, slowFor: 0, stunFor: 0,
    healCd: def.heal ? def.heal.every : 0,
    abilityCd: def.ability ? def.ability.every : 0,
    spawnCd: def.spawn ? def.spawn.every : 0,
    hitFlash: 0,
    x: p.x, y: p.y,
    hpMul: 1, spdMul: 1, bountyMul: opts.bountyMul == null ? 1 : opts.bountyMul,
    armor: def.armor || 0, splashResist: def.splashResist || 0, slowResist: def.slowResist || 0,
    enraged: false, dead: false
  };
  state.enemies.push(e);
  return e;
}

function build(state, towerId, slot = SLOT, level = 1) {
  const result = TD.build(state, slot, towerId);
  assert.equal(result.ok, true, "build failed: " + result.reason);
  const t = state.towers[state.towers.length - 1];
  t.level = level;
  return t;
}

function drain(state) { return TD.drainEvents(state); }

/* Injected enemies only move while a wave is running. */
function makeWave(state) {
  state.phase = "wave";
  state.wave = 0;
  state.pending = [];
  state.nextIn = 0;
}

test("the config validates, and a broken one fails with useful paths", () => {
  const valid = TD.validate(config);
  assert.equal(valid.ok, true, valid.errors.join("\n"));
  assert.equal(valid.errors.length, 0);

  const bad = clone(config);
  bad.towers.gear.levels.pop();
  bad.towers.steam.cost = -1;
  bad.maps.floor.slots.push([0, 11]); // on the path
  bad.waves[0].groups[0].enemy = "nobody";
  const result = TD.validate(bad);
  assert.equal(result.ok, false);
  const text = result.errors.join("\n");
  assert.match(text, /towers\.gear\.levels: exactly three/);
  assert.match(text, /towers\.steam\.cost/);
  assert.match(text, /slots\[28\]: sits on the path/);
  assert.match(text, /unknown enemy nobody/);

  const badGroup = clone(config);
  badGroup.waves[0].groups[0].splashResist = 1.5;
  badGroup.waves[0].groups[0].armor = -1;
  const groupErrors = TD.validate(badGroup).errors.join("\n");
  assert.match(groupErrors, /splashResist: must be between 0 and 1/);
  assert.match(groupErrors, /armor: must be >= 0/);

  const brokenAir = clone(config);
  brokenAir.maps.floor.air[1] = [4, 9, 2, 9];
  assert.match(TD.validate(brokenAir).errors.join("\n"), /maps\.floor\.air: segments must meet at adjacent tiles/);
  const oldMap = clone(config);
  delete oldMap.maps.floor.air;
  assert.equal(TD.validate(oldMap).ok, true, "maps without an air route remain valid");

  const oneCellAir = clone(config);
  oneCellAir.maps.floor.air = [[0, 11, 0, 11]];
  assert.match(TD.validate(oneCellAir).errors.join("\n"), /maps\.floor\.air: needs at least two distinct cells/);
  const offBoardAir = clone(config);
  offBoardAir.maps.floor.air[6] = [6, 4, 6, 13];
  assert.match(TD.validate(offBoardAir).errors.join("\n"), /maps\.floor\.air: leaves the 13x12 board/);
});

test("campaign maps have separate valid ground and air routes", () => {
  const ids = Object.keys(config.maps);
  assert.deepEqual(ids, ["floor", "gallery", "escapement"]);
  const groundLengths = [], airLengths = [];
  for (const id of ids) {
    const state = TD.newRun(config, id, { seed: 201 });
    assert.equal(state.mapId, id);
    assert.equal(TD.validate(config).ok, true);
    assert.equal(TD.slotInfo(state).length, config.maps[id].slots.length);
    groundLengths.push(TD.routeLength(state));
    airLengths.push(TD.routeLength(state, true));
  }
  assert.ok(new Set(groundLengths).size >= 2, "the later ground route changes the path length");
  assert.ok(new Set(airLengths).size >= 2, "the later maps change the sparrow route lengths");
});

test("map wave lists override the default and invalid overrides are reported by map", () => {
  assert.equal(TD.wavesFor(config, "floor"), config.waves, "the original floor uses the shared wave list");
  assert.equal(TD.wavesFor(config, "gallery"), config.maps.gallery.waves);
  assert.equal(TD.wavesFor(config, "escapement"), config.maps.escapement.waves);

  const floor = TD.newRun(config, "floor", { seed: 205 });
  const gallery = TD.newRun(config, "gallery", { seed: 206 });
  assert.equal(TD.waveInfo(gallery).total, 15);
  assert.ok(TD.waveGroups(gallery, 7).some((group) => group.enemy === "gearling"),
    "the gearlings only arrive on the gallery's eighth wave");
  assert.ok(!TD.waveGroups(floor, 7).some((group) => group.enemy === "gearling"),
    "the original floor keeps its pre-expansion eighth wave");

  const bad = clone(config);
  bad.maps.gallery.waves[0].groups[0].enemy = "missing";
  assert.match(TD.validate(bad).errors.join("\n"), /maps\.gallery\.waves\[0\].groups\[0\]\.enemy: unknown enemy missing/);
});

test("the escapement's seventh wave attacks from opposite sides", () => {
  const map = config.maps.escapement;
  assert.equal(map.path[0][0], 12, "ground troops enter at the lower right");
  assert.equal(map.path[0][1], 11, "ground troops enter at the lower right");
  assert.equal(map.air[0][0], 0, "sparrows enter at the lower left");
  assert.equal(map.air[0][1], 11, "sparrows enter at the lower left");
  const state = TD.newRun(config, "escapement", { seed: 204 });
  state.wave = 6;
  state.phase = "between";
  state.nextIn = 0;
  TD.step(state);
  let ground = null, bird = null;
  for (let i = 0; i < 1200 && (!ground || !bird); i++) {
    TD.step(state);
    ground = state.enemies.find((enemy) => enemy.id === "tin") || ground;
    bird = state.enemies.find((enemy) => enemy.id === "sparrow") || bird;
  }
  assert.ok(ground && bird, "wave 7 has both fronts active together");
  assert.ok(ground.x > 150, "the ground force is still on the right");
  assert.ok(bird.x < 20, "the flying force has entered from the left");
});

test("the clock marshal speeds nearby allies, not distant enemies", () => {
  const boosted = TD.newRun(config, "floor", { seed: 202 });
  const ordinary = TD.newRun(config, "floor", { seed: 203 });
  makeWave(boosted);
  makeWave(ordinary);
  addEnemy(boosted, "marshal", { s: 100 });
  const near = addEnemy(boosted, "soldier", { s: 120 });
  const far = addEnemy(boosted, "soldier", { s: 260 });
  const plainNear = addEnemy(ordinary, "soldier", { s: 120 });
  const plainFar = addEnemy(ordinary, "soldier", { s: 260 });
  TD.step(boosted);
  TD.step(ordinary);
  assert.ok(near.s - 120 > (plainNear.s - 120) * 1.25, "nearby ally gets the marshal's speed boost");
  assert.ok(Math.abs((far.s - 260) - (plainFar.s - 260)) < 1e-9, "distant ally keeps its normal speed");
});

test("sparrows follow the shorter air route and leaks cost a life", () => {
  const birdWaves = config.waves.map((wave, i) =>
    wave.groups.some((group) => group.enemy === "sparrow") ? i + 1 : 0).filter(Boolean);
  assert.equal(Array.from(birdWaves).join(","), "7,8,11,12,13,14");
  const state = TD.newRun(config, "floor", { seed: 101 });
  makeWave(state);
  const bird = addEnemy(state, "sparrow");
  assert.equal(bird.fly, true);
  for (let i = 0; i < 30; i++) TD.step(state);
  assert.ok(bird.s > 0);
  const point = TD.pathPoint(state, bird.s, true);
  assert.ok(Math.abs(point.x - bird.x) < 1e-9 && Math.abs(point.y - bird.y) < 1e-9);
  const groundPoint = TD.pathPoint(state, bird.s);
  assert.ok(Math.abs(point.x - groundPoint.x) > 1 || Math.abs(point.y - groundPoint.y) > 1,
    "the bird has moved along the air segments rather than the ground route");
  const end = TD.routeLength(state, true);
  const leak = TD.newRun(config, "floor", { seed: 102 });
  makeWave(leak);
  addEnemy(leak, "sparrow", { s: end - 1, speed: 1000 });
  TD.step(leak);
  assert.equal(leak.lives, config.start.lives - 1);
  assert.ok(drain(leak).some((ev) => ev.type === "leak" && ev.enemy === "sparrow"));
});

test("a real wave 7 spawn creates a sparrow on the air route", () => {
  const state = TD.newRun(config, "floor", { seed: 106 });
  state.wave = 6;
  state.phase = "between";
  state.nextIn = 0;
  TD.step(state);
  assert.equal(state.phase, "wave");
  assert.equal(state.wave, 6);
  let bird = null;
  for (let i = 0; i < 600 && !bird; i++) {
    TD.step(state);
    bird = state.enemies.find((enemy) => enemy.id === "sparrow") || null;
  }
  assert.ok(bird, "wave 7 spawned the configured sparrow group");
  assert.equal(bird.fly, true);
  for (let i = 0; i < 30; i++) TD.step(state);
  const air = TD.pathPoint(state, bird.s, true);
  const ground = TD.pathPoint(state, bird.s);
  assert.ok(Math.abs(air.x - bird.x) < 1e-9 && Math.abs(air.y - bird.y) < 1e-9);
  assert.ok(Math.abs(air.x - ground.x) > 1 || Math.abs(air.y - ground.y) > 1);
});

test("target choice compares remaining distance across routes", () => {
  const state = TD.newRun(config, "floor", { seed: 107 });
  makeWave(state);
  /* slot 12 sits by the left wall: the bird flies up past it, and the road's long bottom loop
     brings the walker within range at s 368 while it still has half the road to go */
  build(state, "gear", 12);
  const bird = addEnemy(state, "sparrow", { s: 100, hp: 1000, maxHp: 1000 });
  const walker = addEnemy(state, "soldier", { s: 368, hp: 1000, maxHp: 1000 });
  assert.ok(bird.s < walker.s, "the flier has the smaller raw route distance");
  assert.ok(TD.routeLength(state, true) - bird.s < TD.routeLength(state, false) - walker.s,
    "the flier is closer to the clock by remaining distance");
  TD.step(state);
  const shot = state.shots.find((item) => item.target != null);
  assert.ok(shot);
  assert.equal(shot.target, bird.uid, "the gear shoots the enemy that reaches the clock sooner");
});

test("a level-3 steam push leaves a flier on its air route", () => {
  const state = TD.newRun(config, "floor", { seed: 108 });
  makeWave(state);
  build(state, "steam", 12, 3);
  const bird = addEnemy(state, "sparrow", { s: 100, hp: 1000, maxHp: 1000 });
  let hit = false;
  for (let i = 0; i < 50 && !hit; i++) {
    TD.step(state);
    hit = drain(state).some((event) => event.type === "hit" && event.uid === bird.uid);
  }
  assert.ok(hit, "the level-3 steam shell hit the sparrow");
  const air = TD.pathPoint(state, bird.s, true);
  assert.ok(Math.abs(air.x - bird.x) < 1e-9 && Math.abs(air.y - bird.y) < 1e-9);
});

test("every tower kind damages a flier and pendulum slow has half strength", () => {
  for (const kind of ["gear", "steam", "pendulum", "bolt"]) {
    const state = TD.newRun(config, "floor", { seed: 103 });
    makeWave(state);
    state.wave = kind === "bolt" ? 5 : 2;
    build(state, kind, SLOT, kind === "pendulum" ? 3 : 1);
    const bird = addEnemy(state, "sparrow", { hp: 1000, maxHp: 1000 });
    TD.step(state);
    if (kind === "pendulum") assert.equal(bird.stunFor, config.towers.pendulum.levels[2].stun / 2);
    for (let i = 1; i < 18; i++) TD.step(state);
    const hits = drain(state).filter((ev) => ev.type === "hit" && ev.uid === bird.uid);
    assert.ok(hits.length > 0, kind + " hits a flying target");
    if (kind === "pendulum") {
      assert.equal(bird.slow, 1 - (1 - config.towers.pendulum.levels[2].slow) / 2);
      assert.ok(bird.slowFor > 0 && bird.slowFor < config.towers.pendulum.levels[2].slowFor);
    }
  }
});

test("snapshots preserve an air-route enemy and old enemy records default to ground", () => {
  const state = TD.newRun(config, "floor", { seed: 104 });
  makeWave(state);
  const bird = addEnemy(state, "sparrow", { s: 80 });
  const snap = TD.snapshot(state);
  assert.equal(snap.enemies[0].fly, true);
  const restored = TD.restore(config, snap);
  assert.equal(restored.enemies[0].fly, true);
  assert.equal(restored.enemies[0].s, state.enemies[0].s);
  assert.equal(restored.enemies[0].x, state.enemies[0].x);
  assert.equal(restored.enemies[0].y, state.enemies[0].y);
  TD.step(restored);
  const p = TD.pathPoint(restored, restored.enemies[0].s, true);
  assert.ok(Math.abs(p.x - restored.enemies[0].x) < 1e-9);
  assert.ok(Math.abs(p.y - restored.enemies[0].y) < 1e-9);

  const oldState = TD.newRun(config, "floor", { seed: 105 });
  makeWave(oldState);
  addEnemy(oldState, "soldier", { s: 80 });
  const old = TD.snapshot(oldState);
  delete old.enemies[0].fly;
  const oldLoaded = TD.restore(config, old);
  assert.equal(oldLoaded.enemies[0].fly, false);
  const ground = TD.pathPoint(oldLoaded, oldLoaded.enemies[0].s);
  assert.equal(oldLoaded.enemies[0].x, ground.x);
  assert.equal(oldLoaded.enemies[0].y, ground.y);
});

test("a wave spawns its group, clears, pays the reward and wins the last wave", () => {
  const cfg = clone(config);
  cfg.enemies.soldier.hp = 1;
  cfg.enemies.soldier.speed = 5;
  cfg.waves = [{ reward: 7, gap: 9, groups: [{ enemy: "soldier", count: 2, gap: 0.2, delay: 0 }] }];
  const state = TD.newRun(cfg, "floor", { seed: 3 });
  build(state, "gear");
  const before = state.gold;
  TD.callWave(state);
  const seen = new Set();
  for (let i = 0; i < 1200 && state.phase !== "won" && state.phase !== "lost"; i++) {
    for (const ev of TD.step(state)) seen.add(ev.type);
  }
  for (const ev of drain(state)) seen.add(ev.type);
  assert.ok(seen.has("waveStart"));
  assert.ok(seen.has("spawn"));
  assert.ok(seen.has("waveClear"));
  assert.ok(seen.has("win"));
  assert.equal(state.lives, cfg.start.lives);
  assert.ok(state.gold >= before - 20 + 7, "reward was paid");
});

test("build, upgrade and sell follow the prices and the 70% refund", () => {
  const state = TD.newRun(config, "floor", { seed: 1 });
  const start = config.start.gold;
  assert.equal(TD.build(state, SLOT, "gear").ok, true);
  assert.equal(state.gold, start - 20);
  assert.equal(TD.build(state, SLOT, "gear").reason, "occupied");
  assert.equal(TD.build(state, SLOT + 1, "pendulum").reason, "locked");
  assert.equal(TD.build(state, SLOT + 1, "gear").ok, true);
  assert.equal(state.gold, start - 40);

  state.gold = 1000;
  assert.equal(TD.upgrade(state, SLOT).ok, true);
  assert.equal(state.gold, 984);
  assert.equal(TD.upgrade(state, SLOT).ok, true);
  assert.equal(state.gold, 960);
  assert.equal(TD.upgrade(state, SLOT).reason, "max");

  const sold = TD.sell(state, SLOT);
  assert.equal(sold.ok, true);
  assert.equal(sold.refund, Math.floor((20 + 16 + 24) * 0.7));
  assert.equal(state.gold, 960 + sold.refund);
  const slots = TD.slotInfo(state).map((s) => s.tower && s.tower.id);
  assert.equal(slots.filter(Boolean).length, 1);
});

test("armour subtracts, and a level-3 bolt ignores it", () => {
  const gearState = TD.newRun(config, "floor", { seed: 4 });
  makeWave(gearState);
  build(gearState, "gear", SLOT, 1);
  addEnemy(gearState, "tin", { hp: 100, maxHp: 100 });
  for (let i = 0; i < 30; i++) TD.step(gearState);
  const gearHits = drain(gearState).filter((e) => e.type === "hit");
  assert.ok(gearHits.length >= 1);
  assert.equal(gearHits[0].damage, 7 - config.enemies.tin.armor);

  const boltState = TD.newRun(config, "floor", { seed: 4 });
  makeWave(boltState);
  boltState.wave = 5;
  build(boltState, "bolt", SLOT, 3);
  addEnemy(boltState, "tin", { hp: 100, maxHp: 100 });
  for (let i = 0; i < 30; i++) TD.step(boltState);
  const boltHits = drain(boltState).filter((e) => e.type === "hit");
  assert.ok(boltHits.length >= 1);
  assert.equal(boltHits[0].damage, 32 - Math.max(0, config.enemies.tin.armor - 2));
});

test("a pulse slows the strongest way and the slow expires", () => {
  const state = TD.newRun(config, "floor", { seed: 5 });
  makeWave(state);
  state.wave = 2;
  build(state, "pendulum", SLOT, 1);
  const enemy = addEnemy(state, "soldier");
  TD.step(state);
  const pulse = drain(state).find((e) => e.type === "pulse");
  assert.ok(pulse, "the pendulum pulsed");
  assert.equal(enemy.slow, 0.75);
  assert.ok(enemy.slowFor > 1);
  for (let i = 0; i < 90; i++) TD.step(state);
  assert.equal(enemy.slow, 1);
  assert.equal(enemy.slowFor, 0);
});

test("a twin splits into two bounty-free twinlings", () => {
  const state = TD.newRun(config, "floor", { seed: 6 });
  makeWave(state);
  build(state, "gear");
  const twin = addEnemy(state, "twin", { s: 20, hp: 1, maxHp: 40 });
  let killed = false;
  for (let i = 0; i < 60 && !killed; i++) {
    TD.step(state);
    killed = drain(state).some((e) => e.type === "kill" && e.uid === twin.uid);
  }
  assert.ok(killed);
  assert.equal(state.enemies.length, 2);
  for (const child of state.enemies) {
    assert.equal(child.id, "twinling");
    assert.equal(child.bountyMul, 0);
  }
  assert.equal(state.gold, config.start.gold - 20 + config.enemies.twin.bounty);
});

test("an oiler heals nearby enemies every two seconds", () => {
  const state = TD.newRun(config, "floor", { seed: 7 });
  makeWave(state);
  const oiler = addEnemy(state, "oiler", { s: 20, hp: 20, maxHp: 48 });
  const soldier = addEnemy(state, "soldier", { s: 20, hp: 10, maxHp: 28 });
  oiler.healCd = 0.01;
  for (let i = 0; i < 3; i++) TD.step(state);
  assert.ok(soldier.hp > 10, "the soldier was healed");
  assert.ok(oiler.hp > 20, "the oiler healed itself too");
  assert.ok(soldier.hp <= soldier.maxHp);
});

test("bosses stun, disable and sweep nearby towers", () => {
  for (const id of ["boss1", "boss2", "boss3"]) {
    const state = TD.newRun(config, "floor", { seed: 8 });
    makeWave(state);
    build(state, "gear");
    const boss = addEnemy(state, id, { s: 5 });
    boss.abilityCd = 0.01;
    TD.step(state);
    TD.step(state);
    const events = drain(state);
    assert.ok(events.some((e) => e.type === "bossAbility" && e.enemy === id), id + " used its ability");
    assert.ok(state.towers[0].disabledFor > 0, id + " stunned the tower");
  }
});

test("boss2 summons soldiers, and boss3 enrages below half health", () => {
  const summonState = TD.newRun(config, "floor", { seed: 9 });
  makeWave(summonState);
  const boss2 = addEnemy(summonState, "boss2", { s: 100 });
  boss2.spawnCd = 0.01;
  for (let i = 0; i < 3; i++) TD.step(summonState);
  assert.equal(summonState.enemies.filter((e) => e.id === "soldier").length, 2);

  const enrageState = TD.newRun(config, "floor", { seed: 10 });
  makeWave(enrageState);
  build(enrageState, "gear");
  const boss3 = addEnemy(enrageState, "boss3", { hp: 100, maxHp: 1000, speed: config.enemies.boss3.speed });
  boss3.abilityCd = 999;
  for (let i = 0; i < 30 && !boss3.enraged; i++) TD.step(enrageState);
  assert.equal(boss3.enraged, true);
  assert.ok(Math.abs(boss3.speed - config.enemies.boss3.speed * config.enemies.boss3.enrage.speed) < 1e-9);
  assert.ok(drain(enrageState).some((e) => e.type === "enrage"));
});

test("a boss that reaches the clock costs three lives", () => {
  const state = TD.newRun(config, "floor", { seed: 11 });
  state.phase = "wave";
  state.wave = 0;
  state.pending = [];
  const end = pathLength(state);
  addEnemy(state, "boss1", { s: end - 1, speed: 1000 });
  TD.step(state);
  assert.equal(state.lives, 9);
  assert.ok(drain(state).some((e) => e.type === "leak" && e.boss === true));
});

test("an endless wave scales HP and never crashes", () => {
  const state = TD.newRun(config, "floor", { seed: 12, endless: true });
  state.wave = 15; // the 16th wave
  state.phase = "between";
  state.nextIn = 0;
  TD.step(state);
  assert.equal(state.wave, 15);
  assert.equal(state.phase, "wave");
  const pending = state.pending.find((p) => p.enemyId === "soldier");
  assert.ok(pending);
  assert.ok(pending.hpMul > 1);
  for (let i = 0; i < 10; i++) TD.step(state);
  const soldier = state.enemies.find((e) => e.id === "soldier");
  assert.ok(soldier);
  assert.ok(soldier.maxHp > config.enemies.soldier.hp);
  assert.ok(soldier.s >= 0 && soldier.s <= pathLength(state));

  const air = TD.newRun(config, "floor", { seed: 22, endless: true });
  air.wave = 17; // endless wave 18 (third endless cycle): sparrows enter its plan
  air.phase = "between";
  air.nextIn = 0;
  assert.ok(TD.waveGroups(air, air.wave).some((group) => group.enemy === "sparrow"));
  TD.step(air);
  assert.ok(air.pending.some((p) => p.enemyId === "sparrow"));
});

test("snapshot / restore round trips and two runs stay byte-identical", () => {
  const state = TD.newRun(config, "floor", { seed: 13 });
  build(state, "gear");
  build(state, "steam", SLOT + 1);
  TD.upgrade(state, SLOT);
  TD.callWave(state);
  for (let i = 0; i < 300; i++) TD.step(state);
  const snap = TD.snapshot(state);
  assert.deepEqual(TD.snapshot(TD.restore(config, snap)), snap);

  const a = TD.restore(config, snap);
  const b = TD.restore(config, snap);
  for (let i = 0; i < 600; i++) { TD.step(a); TD.step(b); }
  assert.deepEqual(TD.snapshot(a), TD.snapshot(b));
  assert.equal(JSON.stringify(TD.snapshot(a)), JSON.stringify(TD.snapshot(b)));
});

test("calling a wave early pays the time bonus and auto-start counts down", () => {
  const called = TD.newRun(config, "floor", { seed: 14 });
  const bonus = TD.callWave(called);
  assert.equal(bonus, 4);
  assert.equal(called.gold, config.start.gold + 4);
  assert.equal(called.phase, "wave");
  assert.ok(drain(called).some((e) => e.type === "call" && e.bonus === 4));

  const auto = TD.newRun(config, "floor", { seed: 15 });
  for (let i = 0; i < Math.ceil(config.start.waveGap * 60) + 2; i++) TD.step(auto);
  assert.equal(auto.phase, "wave");
  assert.ok(drain(auto).some((e) => e.type === "waveStart" && e.wave === 1));
});

test("rewind slows enemies once per wave, recharges, and survives old and new saves", () => {
  const state = TD.newRun(config, "floor", { seed: 18 });
  makeWave(state);
  const enemy = addEnemy(state, "soldier");
  assert.equal(state.rewindReady, true);
  assert.equal(state.rewindFor, 0);
  assert.equal(TD.rewind(state).ok, true);
  assert.equal(state.rewindReady, false);
  assert.equal(state.rewindFor, config.rewind.secs);
  assert.ok(drain(state).some((e) => e.type === "rewind"));

  const plain = TD.newRun(config, "floor", { seed: 18 });
  makeWave(plain);
  const plainEnemy = addEnemy(plain, "soldier");
  for (let i = 0; i < 60; i++) { TD.step(state); TD.step(plain); }
  assert.ok(enemy.s < plainEnemy.s, "the rewound enemy moved less over the same steps");
  assert.ok(Math.abs(enemy.s / plainEnemy.s - config.rewind.speed) < 1e-9, "a walker moves at exactly the rewind speed");
  assert.ok(state.rewindFor < config.rewind.secs && state.rewindFor > 0);
  assert.equal(TD.rewind(state).reason, "used");
  for (let i = 0; i < 120; i++) TD.step(state);
  assert.equal(state.rewindFor, 0, "the timer expires after three seconds of wave steps");
  assert.equal(TD.rewind(state).reason, "used", "the charge does not come back when the timer runs out");

  const between = TD.newRun(config, "floor", { seed: 19 });
  assert.equal(TD.rewind(between).reason, "not-wave");

  state.phase = "between";
  state.wave = 1;
  state.nextIn = 0;
  TD.step(state);
  assert.equal(state.phase, "wave");
  assert.equal(state.rewindReady, true);
  assert.equal(state.rewindFor, 0);

  makeWave(state);
  TD.rewind(state);
  const snap = TD.snapshot(state);
  assert.equal(snap.rewindReady, false);
  assert.ok(snap.rewindFor > 0);
  const restored = TD.restore(config, snap);
  assert.equal(restored.rewindReady, false);
  assert.equal(restored.rewindFor, snap.rewindFor);

  const old = TD.snapshot(TD.newRun(config, "floor", { seed: 20 }));
  delete old.rewindReady;
  delete old.rewindFor;
  const oldRestored = TD.restore(config, old);
  assert.equal(oldRestored.rewindReady, true);
  assert.equal(oldRestored.rewindFor, 0);
  old.rewindReady = "spent";
  old.rewindFor = config.rewind.secs + 1;
  const badRestored = TD.restore(config, old);
  assert.equal(badRestored.rewindReady, true);
  assert.equal(badRestored.rewindFor, 0);
});

test("rewind slows bosses by their configured factor", () => {
  const state = TD.newRun(config, "floor", { seed: 21 });
  makeWave(state);
  const boss = addEnemy(state, "boss1");
  const plain = TD.newRun(config, "floor", { seed: 21 });
  makeWave(plain);
  const plainBoss = addEnemy(plain, "boss1");
  TD.rewind(state);
  for (let i = 0; i < 30; i++) { TD.step(state); TD.step(plain); }
  assert.ok(boss.s < plainBoss.s);
  assert.ok(Math.abs(boss.s / plainBoss.s - config.rewind.bossSpeed) < 1e-9);
});

test("the steam cannon splashes everyone around its impact", () => {
  const state = TD.newRun(config, "floor", { seed: 16 });
  makeWave(state);
  build(state, "steam");
  const a = addEnemy(state, "soldier", { s: 0 });
  const b = addEnemy(state, "soldier", { s: 8 });
  for (let i = 0; i < 30; i++) TD.step(state);
  const hits = drain(state).filter((e) => e.type === "hit" && e.kind === "splash");
  const hitUids = new Set(hits.map((e) => e.uid));
  assert.ok(hitUids.has(a.uid) && hitUids.has(b.uid), "both soldiers were splashed");
  for (const h of hits) assert.equal(h.damage, 18);
});

test("wave 3 uses the unplated tin, wave 7 the plated one", () => {
  const early = TD.newRun(config, "floor", { seed: 17, endless: false });
  early.wave = 2; // wave 3
  early.phase = "between";
  early.nextIn = 0;
  TD.step(early);
  const earlyTin = early.enemies.find((e) => e.id === "tin");
  assert.ok(earlyTin, "wave 3 spawned a tin");
  assert.equal(earlyTin.armor, 2);
  assert.equal(earlyTin.splashResist, 0);

  const late = TD.newRun(config, "floor", { seed: 17, endless: false });
  late.wave = 6; // wave 7
  late.phase = "between";
  late.nextIn = 0;
  TD.step(late);
  const lateTin = late.enemies.find((e) => e.id === "tin");
  assert.ok(lateTin, "wave 7 spawned a tin");
  assert.equal(lateTin.armor, config.enemies.tin.armor);
  assert.equal(lateTin.splashResist, config.enemies.tin.splashResist);
});

test("a full auto-played run terminates with finite, legal values", () => {
  const run = playRun("balanced");
  assert.equal(run.won, true);
  assert.ok(run.wave >= 8 && run.wave <= 15);
  assert.ok(run.lives >= 0 && run.lives <= config.start.lives);
  assert.ok(run.gold >= 0);
  assert.ok(isFinite(run.time) && run.time > 0);
  for (const w of run.perWave) {
    for (const key of ["start", "duration", "lives", "gold", "damage", "dps", "hp"]) {
      assert.ok(isFinite(w[key]), `wave ${w.wave} ${key}`);
    }
    assert.ok(w.lives >= 0 && w.gold >= 0);
  }
  const slots = new Set(run.towers.map((t) => t.slot));
  assert.equal(slots.size, run.towers.length, "no two towers share a slot");
});
