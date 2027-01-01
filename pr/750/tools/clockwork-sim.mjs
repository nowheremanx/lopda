#!/usr/bin/env node
// 发条塔 / Clockwork balance lab. Usage:
//   node tools/clockwork-sim.mjs [naive|balanced|expert|all] [--json] [--verbose] [--endless]
// Loads src/00-config.js and src/10-rules.js in a vm and plays the floor with a
// deterministic auto-player. No dependencies; the balance test imports playRun.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = join(import.meta.dirname, "..");

export function loadEngine(root = ROOT) {
  const ctx = vm.createContext({ console, window: {} });
  ctx.window = ctx;
  for (const f of ["00-config.js", "10-rules.js"]) {
    vm.runInContext(readFileSync(join(root, "registry/apps/clockwork/src", f), "utf8"), ctx, { filename: f });
  }
  return { TD: ctx.TD, config: ctx.CLOCK_CONFIG };
}

/* ---------------------------------------------------------------- */
/* path model shared by the auto-players                             */
/* ---------------------------------------------------------------- */

function pathSamples(TD, state, fly = false) {
  const points = [];
  const length = TD.routeLength(state, fly);
  for (let s = 0; s < length; s += 8) {
    const p = TD.pathPoint(state, s, fly);
    points.push(p);
  }
  points.push(TD.pathPoint(state, length, fly));
  return { points, length };
}

function coverage(state, slotInfo, range, samples) {
  let n = 0;
  const r2 = range * range;
  for (const p of samples) {
    const dx = p.x - slotInfo.x, dy = p.y - slotInfo.y;
    if (dx * dx + dy * dy <= r2) n++;
  }
  return n;
}

function makePlan(TD, state) {
  const path = pathSamples(TD, state);
  const air = pathSamples(TD, state, true);
  let fliers = 0, totalEnemies = 0;
  for (const wave of state.config.waves) for (const group of wave.groups) {
    totalEnemies += group.count;
    if (state.config.enemies[group.enemy]?.fly) fliers += group.count;
  }
  // Normalize route sample counts: full air coverage should be worth only its share
  // of written-wave enemies, not nearly as much as full ground-route coverage.
  const airWeight = totalEnemies && air.points.length
    ? (fliers / totalEnemies) * (path.points.length / air.points.length) : 0;
  const slots = TD.slotInfo(state);
  const start = path.points[0];
  const nearStart = slots
    .map((s) => ({ index: s.slot, d: Math.hypot(s.x - start.x, s.y - start.y) }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .map((s) => s.index);
  return {
    samples: path.points, airSamples: air.points, airWeight: airWeight,
    pathLength: path.length, slots, nearStart, cache: {}
  };
}

function maybeRewind(state, TD) {
  if (state.phase !== "wave" || !state.rewindReady) return;
  let leading = false;
  for (const enemy of state.enemies) {
    const length = TD.routeLength(state, !!enemy.fly);
    if (!enemy.dead && length > 0 && enemy.s / length >= 0.75) leading = true;
  }
  // Hold the single charge until an enemy is roughly three quarters along its own route.
  if (leading) TD.rewind(state);
}

function rangeOf(config, towerId) {
  return config.towers[towerId].levels[0].range;
}

function slotScore(state, plan, config, slotIndex, towerId) {
  const key = towerId + ":" + slotIndex;
  if (plan.cache[key] == null) {
    const info = plan.slots.find((s) => s.slot === slotIndex);
    plan.cache[key] = info
      ? coverage(state, info, rangeOf(config, towerId), plan.samples) +
        coverage(state, info, rangeOf(config, towerId), plan.airSamples) * plan.airWeight
      : 0;
  }
  return plan.cache[key];
}

function bestEmptySlot(state, plan, config, towerId, TD) {
  let best = -1, bestScore = -1;
  for (const s of TD.slotInfo(state)) {
    if (s.tower) continue;
    const score = slotScore(state, plan, config, s.slot, towerId);
    if (score > bestScore) { bestScore = score; best = s.slot; }
  }
  return best;
}

function countTowers(state, id) {
  let n = 0;
  for (const t of state.towers) if (t.id === id) n++;
  return n;
}

function buildOne(state, plan, config, TD, towerId, slot) {
  if (state.gold < config.towers[towerId].cost) return false;
  const chosen = slot == null ? bestEmptySlot(state, plan, config, towerId, TD) : slot;
  if (chosen < 0) return false;
  return TD.build(state, chosen, towerId).ok;
}

/* Upgrade the tower whose first-level range covers the most ground and air travel. */
function upgradeCore(state, plan, config, TD, opts = {}) {
  const minGold = opts.minGold == null ? 80 : opts.minGold;
  if (state.gold <= minGold) return false;
  const order = opts.order || null;
  const candidates = state.towers.slice().sort((a, b) => {
    if (order) {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      if (ia !== ib) return ia - ib;
    }
    const sa = slotScore(state, plan, config, a.slot, a.id);
    const sb = slotScore(state, plan, config, b.slot, b.id);
    return sb - sa || a.level - b.level || a.slot - b.slot;
  });
  for (const t of candidates) {
    if (t.level >= 3) continue;
    const price = config.towers[t.id].upgrade[t.level - 1];
    if (state.gold < price + (opts.reserve || 0)) return false;
    return TD.upgrade(state, t.slot).ok;
  }
  return false;
}

/* ---------------------------------------------------------------- */
/* strategies                                                        */
/* ---------------------------------------------------------------- */

/* Only gears, no upgrades, built as close to the door as possible, and the
   next wave is called the moment the last affordable gear is down. */
const naive = {
  name: "naive",
  tick(state, { TD, config, plan }) {
    if (state.phase === "lost" || state.phase === "won") return;
    const info = TD.slotInfo(state);
    for (const slot of plan.nearStart) {
      if (info[slot].tower) continue;
      if (state.gold < config.towers.gear.cost) break;
      TD.build(state, slot, "gear");
    }
    if (state.phase === "between") TD.callWave(state);
  }
};

/* The plan's mixed camp, built and upgraded in the order a careful player
   would: a couple of gears, then steam, pendulum and bolt as they unlock,
   upgrades only when there is money to spare. */
const BALANCED_BUILDS = [
  [1, "gear", 2], [2, "gear", 3], [3, "steam", 1], [3, "gear", 4],
  [4, "pendulum", 1], [5, "steam", 2], [5, "pendulum", 2],
  [6, "bolt", 1], [6, "steam", 3], [7, "pendulum", 3], [8, "steam", 4],
  [9, "gear", 5], [10, "bolt", 2], [11, "gear", 6], [12, "bolt", 3],
  [13, "pendulum", 4], [14, "steam", 5], [15, "gear", 7]
];

function balancedBuild(state, ctx) {
  const { TD, config, plan } = ctx;
  const waveNo = state.wave + 1;
  for (const [gate, id, n] of BALANCED_BUILDS) {
    if (waveNo < gate) break;
    if (countTowers(state, id) >= n) continue;
    if (state.gold < config.towers[id].cost) return false;
    if (!buildOne(state, plan, config, TD, id)) return false;
    return true;
  }
  return false;
}

const balanced = {
  name: "balanced",
  tick(state, ctx) {
    const { TD, config, plan } = ctx;
    if (state.phase === "lost" || state.phase === "won") return;
    maybeRewind(state, TD);
    if (balancedBuild(state, ctx)) return;
    if (upgradeCore(state, plan, config, TD, { minGold: 120 })) return;
    // an endless camp keeps growing; standard waves 1-15 are already covered
    if (state.endless && state.wave >= 15 && state.gold > 110) {
      const missing = ["steam", "bolt", "pendulum", "gear"].find((id) =>
        state.gold >= config.towers[id].cost && bestEmptySlot(state, plan, config, id, TD) >= 0);
      if (missing) buildOne(state, plan, config, TD, missing);
    }
  }
};

/* Counter-picks: bolts for armour, steam for crowds, pendulums for speed.
   Upgrades the best-placed tower first and calls a wave once the camp is set. */
const EXPERT_BUILDS = [
  [1, "gear", 2], [2, "gear", 3], [3, "steam", 1], [3, "gear", 4],
  [4, "pendulum", 1], [5, "steam", 2], [5, "pendulum", 2],
  [6, "bolt", 1], [6, "steam", 3], [7, "bolt", 2], [7, "pendulum", 3],
  [8, "bolt", 3], [9, "steam", 4], [10, "bolt", 4], [11, "bolt", 5],
  [12, "gear", 5], [13, "bolt", 6], [14, "gear", 6], [15, "bolt", 7]
];

function expertBuild(state, ctx) {
  const { TD, config, plan } = ctx;
  const waveNo = state.wave + 1;
  for (const [gate, id, n] of EXPERT_BUILDS) {
    if (waveNo < gate) break;
    if (countTowers(state, id) >= n) continue;
    if (state.gold < config.towers[id].cost) return false;
    if (!buildOne(state, plan, config, TD, id)) return false;
    return true;
  }
  return false;
}

const expert = {
  name: "expert",
  tick(state, ctx) {
    const { TD, config, plan } = ctx;
    if (state.phase === "lost" || state.phase === "won") return;
    maybeRewind(state, TD);
    if (expertBuild(state, ctx)) return;
    if (upgradeCore(state, plan, config, TD, { minGold: 20 })) return;
    if (state.endless && state.wave >= 15 && state.gold > 90) {
      const missing = ["bolt", "steam", "pendulum", "gear"].find((id) =>
        state.gold >= config.towers[id].cost && bestEmptySlot(state, plan, config, id, TD) >= 0);
      if (missing) buildOne(state, plan, config, TD, missing);
    }
    // expert presses the clock when the camp has nothing left to buy
    if (state.phase === "between" && state.nextIn > 3) {
      const affordable = EXPERT_BUILDS.some(([gate, id, n]) =>
        state.wave + 1 >= gate && countTowers(state, id) < n &&
        state.gold >= config.towers[id].cost);
      if (!affordable) TD.callWave(state);
    }
  }
};

/* One-kind camps, used to prove no single tower clears the floor. They use the
   same greedy placement (most path covered) and upgrade (most-covered tower)
   logic, and call the next wave as soon as they can. */
function makeSingle(kind) {
  return {
    name: kind + "-only",
    tick(state, { TD, config, plan }) {
      if (state.phase === "lost" || state.phase === "won") return;
      if (state.wave + 1 < config.towers[kind].unlockWave) return;
      if (state.gold >= config.towers[kind].cost) {
        const slot = bestEmptySlot(state, plan, config, kind, TD);
        if (slot >= 0) TD.build(state, slot, kind);
      }
      if (state.gold > config.towers[kind].upgrade[0] + 10) {
        let slot = -1, best = -1;
        for (const s of TD.slotInfo(state)) {
          if (!s.tower || s.tower.id !== kind || s.tower.level >= 3) continue;
          const score = slotScore(state, plan, config, s.slot, kind);
          if (score > best) { best = score; slot = s.slot; }
        }
        if (slot >= 0) TD.upgrade(state, slot);
      }
      if (state.phase === "between" && state.nextIn > 2) TD.callWave(state);
    }
  };
}

export const singleKindStrategies = {
  "gear-only": makeSingle("gear"),
  "steam-only": makeSingle("steam"),
  "pendulum-only": makeSingle("pendulum"),
  "bolt-only": makeSingle("bolt")
};

export const strategies = Object.assign({ naive, balanced, expert }, singleKindStrategies);

/* A written plan: build and upgrade steps in order, each the moment it is affordable, the
   clock's rewind held until an enemy is `rewindAt` along its route, early calls only where
   the plan has a ["call", wave] step.
   tests/clockwork-plans.json keeps one such plan per floor that clears it with no leak. */
export function scriptStrategy(plan) {
  let next = 0;
  return {
    name: "script",
    tick(state, { TD, config }) {
      if (state.phase === "lost" || state.phase === "won") return;
      if (state.phase === "wave" && state.rewindReady) {
        for (const e of state.enemies) {
          const length = TD.routeLength(state, !!e.fly);
          if (!e.dead && length > 0 && e.s / length >= plan.rewindAt) { TD.rewind(state); break; }
        }
      }
      while (next < plan.steps.length) {
        const [what, slot, towerId] = plan.steps[next];
        if (what === "call") {
          /* ["call", wave]: press the clock early once that wave is the next one up */
          if (state.phase !== "between" || state.wave !== slot) return;
          TD.callWave(state);
        } else if (what === "build") {
          if (state.wave + 1 < config.towers[towerId].unlockWave || state.gold < config.towers[towerId].cost) return;
          TD.build(state, slot, towerId);
        } else {
          const tower = state.towers.find((t) => t.slot === slot);
          if (tower && tower.level < 3) {
            if (state.gold < config.towers[tower.id].upgrade[tower.level - 1]) return;
            TD.upgrade(state, slot);
          }
        }
        next++;
      }
    }
  };
}

/* ---------------------------------------------------------------- */
/* one run                                                           */
/* ---------------------------------------------------------------- */

export function playRun(strategyName, opts = {}) {
  const { TD, config } = loadEngine(opts.root || ROOT);
  const strategy = opts.plan ? scriptStrategy(opts.plan) : strategies[strategyName];
  if (!strategy) throw new Error("unknown strategy: " + strategyName);
  const state = TD.newRun(config, opts.mapId || "floor", {
    endless: !!opts.endless,
    seed: opts.seed == null ? 1 : opts.seed
  });
  const plan = makePlan(TD, state);
  const ctx = { TD, config, plan };
  const perWave = [];
  const log = [];
  let current = null;

  const startWave = (ev) => {
    current = {
      wave: ev.wave, boss: !!ev.boss, start: state.time, lives: state.lives,
      gold: state.gold, hp: 0, spawn: 0, kills: 0, leaks: 0, damage: 0,
      reward: 0, dps: 0
    };
  };
  const closeWave = (ev, lost) => {
    if (!current) return;
    const duration = Math.max(0.001, state.time - current.start);
    current.duration = duration;
    current.dps = current.damage / duration;
    current.lives = state.lives;
    current.gold = state.gold;
    if (ev) current.reward = ev.reward || 0;
    if (lost) current.lost = true;
    perWave.push(current);
    current = null;
  };

  const maxTime = opts.maxTime || (state.endless ? 7200 : 1800);
  let steps = 0;
  const maxSteps = Math.ceil(maxTime / TD.STEP);
  while (state.phase !== "won" && state.phase !== "lost" && steps < maxSteps) {
    strategy.tick(state, ctx);
    TD.step(state);
    const events = TD.drainEvents(state);
    steps++;
    /* a probe for tuning: called after every step with the state and its events */
    if (opts.onStep) opts.onStep(state, events);
    for (const ev of events) {
      if (ev.type === "waveStart") startWave(ev);
      else if (ev.type === "waveClear") closeWave(ev, false);
      else if (ev.type === "lose") closeWave(null, true);
      else if (ev.type === "spawn" && current) {
        current.spawn++;
        current.hp += ev.hp || 0;
      } else if (ev.type === "kill" && current) current.kills++;
      else if (ev.type === "leak" && current) current.leaks++;
      else if (ev.type === "hit" && current) current.damage += ev.damage || 0;
      else if (ev.type === "build" || ev.type === "upgrade" || ev.type === "sell" || ev.type === "call") {
        if (opts.verbose && log.length < 400) {
          const what = ev.type === "build" ? `build ${ev.tower} @${ev.slot}`
            : ev.type === "upgrade" ? `upgrade @${ev.slot} L${ev.level}`
            : ev.type === "sell" ? `sell @${ev.slot} +${ev.refund}`
            : `call +${ev.bonus}`;
          log.push(`${state.time.toFixed(1)}s ${what}`);
        }
      }
    }
  }
  if (current) closeWave(null, state.phase !== "won");
  const won = state.phase === "won";
  const wave = state.phase === "won" ? config.waves.length : state.wave + 1;
  return {
    strategy: strategyName,
    won,
    wave,
    lives: state.lives,
    gold: state.gold,
    time: state.time,
    perWave,
    log,
    stats: state.stats,
    towers: state.towers.map((t) => ({ slot: t.slot, id: t.id, level: t.level }))
  };
}

/* ---------------------------------------------------------------- */
/* CLI                                                               */
/* ---------------------------------------------------------------- */

function printRun(run, verbose) {
  const mins = run.time / 60;
  console.log(`${run.strategy}: ${run.won ? "WON" : "LOST"}  wave ${run.wave}  lives ${run.lives}  gold ${run.gold}  time ${mins.toFixed(1)} min`);
  if (!verbose) return;
  console.log("wave boss  start  lives  gold  spawn  kill  leak   damage   dps   dur   reward");
  for (const w of run.perWave) {
    console.log(
      String(w.wave).padStart(4), (w.boss ? "yes" : " - ").padStart(5),
      w.start.toFixed(1).padStart(6), String(w.lives).padStart(6), String(w.gold).padStart(5),
      String(w.spawn).padStart(6), String(w.kills).padStart(5), String(w.leaks).padStart(5),
      w.damage.toFixed(0).padStart(9), w.dps.toFixed(1).padStart(6),
      w.duration.toFixed(1).padStart(5), String(w.reward).padStart(7),
      w.lost ? " lost" : ""
    );
  }
  const normal = run.perWave.filter((w) => !w.boss);
  const boss = run.perWave.filter((w) => w.boss);
  const maxNormal = Math.max(...normal.map((w) => w.duration || 0));
  console.log(`max normal wave ${maxNormal.toFixed(1)} s; boss waves ` +
    (boss.length ? boss.map((w) => `${w.wave}:${w.duration.toFixed(1)}s`).join(" ") : "none"));
  if (run.log.length) {
    console.log("actions:");
    for (const line of run.log) console.log("  " + line);
  }
}

function main() {
  const args = process.argv.slice(2);
  const name = args.find((a) => !a.startsWith("--")) || "balanced";
  const json = args.includes("--json");
  const verbose = args.includes("--verbose");
  const endless = args.includes("--endless");
  const names = name === "all" ? ["naive", "balanced", "expert"] : [name];
  const runs = names.map((n) => playRun(n, { endless, verbose }));
  if (json) { console.log(JSON.stringify(runs.length === 1 ? runs[0] : runs, null, 2)); return; }
  runs.forEach((run) => printRun(run, verbose));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
