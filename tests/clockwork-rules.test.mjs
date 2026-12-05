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
  const p = TD.pathPoint(state, s);
  const hp = opts.hp == null ? def.hp : opts.hp;
  const e = {
    uid: state.nextUid++,
    id: id,
    s: s,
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
  assert.equal(TD.build(state, SLOT, "gear").ok, true);
  assert.equal(state.gold, 60);
  assert.equal(TD.build(state, SLOT, "gear").reason, "occupied");
  assert.equal(TD.build(state, SLOT + 1, "pendulum").reason, "locked");
  assert.equal(TD.build(state, SLOT + 1, "gear").ok, true);
  assert.equal(state.gold, 40);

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
  assert.equal(state.gold, 60 + 4);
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
