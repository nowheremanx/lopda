// 发条塔 / Clockwork: the difficulty bands the owner accepted.
// These runs are deterministic; a failure means the config or an engine rule moved.
// 1.2.0 (docs/design/clockwork-1.2.md, Part D) measured them with the sparrows on the outer air route and
// the players using 拨钟 / Rewind. The brief asked for leaks on four normal waves, a 7-9 minute run and
// 40 s normal waves; the shipped tuning reaches three, 9.8 minutes and 41 s, and the bands below say so.
// Part F (the owner found it too easy on the phone) tightened the economy only: bounties, wave rewards,
// start gold, waves 9-10 hp and the endless growth. Targets: naive dies at 7-9, balanced clears with 1-3
// lives on every seed, expert with 5-8, endless expert 15-20, and the expert never fills the field.
// Then the owner's run met a wall at wave 15: the Hour Hand (armor 12) barely lost health. It became a
// fight (armor 6, 500 raw, half a splash, speed 14); killing it gives back the three lives its leak used
// to cost. The three-map campaign keeps separate difficulty bands: floor 5-6, gallery 3-5, escapement
// 1-4 for balanced, with each map's waves and route measured independently.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadEngine, playRun, singleKindStrategies } from "../tools/clockwork-sim.mjs";

const naive = playRun("naive");
/* the Hour Hand's health, sampled every 5 s of its walk, and how it ended */
function hourHand(strategy, seed) {
  const trace = { marks: [], end: null };
  let uid = null, t0 = 0;
  const run = playRun(strategy, { seed, onStep(state, events) {
    const boss = state.enemies.find((e) => e.id === "boss3");
    if (boss && uid == null) { uid = boss.uid; t0 = state.time; }
    if (boss && state.time - t0 >= trace.marks.length * 5) trace.marks.push(boss.hp / boss.maxHp);
    for (const ev of events) if (ev.uid === uid && (ev.type === "kill" || ev.type === "leak")) trace.end = ev.type;
  } });
  return { run, trace };
}
const balanced = playRun("balanced");
const balancedSeeds = [2, 3].map((seed) => playRun("balanced", { seed }));
const expert = playRun("expert");
const endless = playRun("expert", { endless: true });
const singles = Object.keys(singleKindStrategies).map((name) => playRun(name));
const mapBands = [
  { mapId: "floor", range: [5, 6], runs: [balanced, ...balancedSeeds] },
  { mapId: "gallery", range: [3, 5], runs: [1, 2, 3].map((seed) => playRun("balanced", { mapId: "gallery", seed })) },
  { mapId: "escapement", range: [1, 4], runs: [1, 2, 3].map((seed) => playRun("balanced", { mapId: "escapement", seed })) }
];
const naiveMaps = ["floor", "gallery", "escapement"].map((mapId) => ({ mapId, run: playRun("naive", { mapId }) }));
const { config } = loadEngine();

test("naive (gears only, no upgrades, early calls) loses on every floor", () => {
  assert.equal(naive.won, false, "a gear-only camp must not clear the floor");
  assert.ok(naive.wave >= 7 && naive.wave <= 9, `naive reached wave ${naive.wave}`);
  for (const { mapId, run } of naiveMaps) {
    assert.equal(run.won, false, `${mapId} campaign is not clearable with gears only`);
  }
});

test("every floor has a written plan that clears it with no leak (three stars)", () => {
  const plans = JSON.parse(readFileSync(new URL("./clockwork-plans.json", import.meta.url), "utf8"));
  for (const mapId of ["floor", "gallery", "escapement"]) {
    const run = playRun("script", { mapId, plan: plans[mapId] });
    assert.equal(run.won, true, `${mapId} plan clears`);
    assert.equal(run.lives, config.start.lives, `${mapId} plan keeps all ${config.start.lives} lives, kept ${run.lives}`);
  }
});

test("balanced clears every map in its target life band", () => {
  for (const { mapId, range, runs } of mapBands) {
    for (const run of runs) {
      assert.equal(run.won, true, `${mapId} campaign clear`);
      assert.ok(run.lives >= range[0] && run.lives <= range[1],
        `${mapId} balanced lives ${run.lives} outside ${range[0]}-${range[1]}`);
      assert.ok(Number.isFinite(run.time) && run.time > 0, `${mapId} has a finite run time`);
    }
  }
  const minutes = balanced.time / 60;
  assert.ok(minutes >= 8 && minutes <= 11, `floor balanced took ${minutes.toFixed(2)} min`);
});

test("the clock moves on normal waves: balanced leaks on at least two of them", () => {
  const hit = balanced.perWave.filter((w) => !w.boss && w.leaks > 0).map((w) => w.wave);
  assert.ok(hit.length >= 2, `balanced leaked on normal waves ${hit.join(", ") || "none"}`);
});

test("expert clears with 8-10 lives", () => {
  assert.equal(expert.won, true);
  assert.ok(expert.lives >= 8 && expert.lives <= 10, `expert lives ${expert.lives}`);
});

test("the Hour Hand is a fight, not a wall: its bar drops steadily and a mixed camp kills it", () => {
  for (const [strategy, seed] of [["balanced", 1], ["balanced", 2], ["balanced", 3], ["expert", 1]]) {
    const { trace } = hourHand(strategy, seed);
    assert.equal(trace.end, "kill", `${strategy} seed ${seed}: the Hour Hand ${trace.end || "never ended"}`);
    /* every 10 s of its walk it loses at least 8% of its health */
    for (let i = 2; i < trace.marks.length; i++) {
      const drop = trace.marks[i - 2] - trace.marks[i];
      assert.ok(drop >= 0.08, `${strategy} seed ${seed}: only ${(100 * drop).toFixed(0)}% in ${(i - 2) * 5}-${i * 5} s`);
    }
  }
});

test("the purse runs out before the field is full: the expert invests at most 70% of a full field", () => {
  const invested = (id, level) => {
    const d = config.towers[id];
    let sum = d.cost;
    for (let i = 0; i < level - 1; i++) sum += d.upgrade[i];
    return sum;
  };
  const spent = expert.towers.reduce((a, t) => a + invested(t.id, t.level), 0);
  /* a full field: every slot at level 3, in the expert's own mix of kinds */
  const full = expert.towers.reduce((a, t) => a + invested(t.id, 3), 0) / expert.towers.length * config.maps.floor.slots.length;
  assert.ok(spent / full <= 0.7, `expert invested ${(100 * spent / full).toFixed(0)}% of a full field`);
});

test("expert endless stops at wave 15-21", () => {
  assert.equal(endless.won, false);
  assert.ok(endless.wave >= 15 && endless.wave <= 21, `endless reached wave ${endless.wave}`);
});

test("the skilled runs leak in small numbers, not in floods", () => {
  for (const run of [balanced, expert]) {
    for (const w of run.perWave) {
      const cap = w.boss ? 3 : 2;
      assert.ok(w.leaks <= cap, `${run.strategy} wave ${w.wave}: ${w.leaks} leaks (cap ${cap})`);
    }
  }
});

test("the strategies are ordered: naive dies first, expert keeps the most lives", () => {
  assert.ok(balanced.wave > naive.wave, "balanced must outlive naive");
  assert.ok(expert.lives > balanced.lives, "expert must keep more lives than balanced");
});

test("boss1 and boss2 are still a real fight after their mitigation", () => {
  const b1 = config.enemies.boss1;
  const b1Raw = b1.hp * config.waves[4].hp;
  const b1SteamHit = (45 - b1.armor) * (1 - b1.splashResist);
  const b1Effective = b1Raw * 45 / b1SteamHit;
  assert.ok(b1Effective >= 700 && b1Effective <= 1200, `boss1 effective ${b1Effective.toFixed(0)}`);

  const b2 = config.enemies.boss2;
  const b2Raw = b2.hp * config.waves[9].hp;
  const b2BoltHit = 32 - Math.max(0, b2.armor - 2);
  const b2Effective = b2Raw * 32 / b2BoltHit;
  /* Part F raised wave 10 to hp 3.1: 1240, a little over D's 1200 */
  assert.ok(b2Effective >= 700 && b2Effective <= 1250, `boss2 effective ${b2Effective.toFixed(0)}`);
});

test("no single tower kind clears the floor, even with upgrades", () => {
  for (const run of singles) {
    assert.equal(run.won, false, `${run.strategy} must not clear the floor`);
  }
});

/* Part F: with fewer towers the long normal waves (3 and 7) take 43 s instead of 41 */
test("the accepted runs keep normal waves under 44 s, bosses under 55 s, the first two under 25 s", () => {
  for (const run of [balanced, expert]) {
    for (const w of run.perWave) {
      const cap = w.boss ? 55 : (w.wave <= 2 ? 25 : 44);
      assert.ok(w.duration <= cap, `${run.strategy} wave ${w.wave} lasted ${w.duration.toFixed(1)} s (cap ${cap})`);
    }
  }
});
