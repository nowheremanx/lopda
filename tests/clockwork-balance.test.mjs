// 发条塔 / Clockwork: the difficulty bands the owner accepted.
// These runs are deterministic; a failure means the config or an engine rule moved.
// 1.2.0 (docs/design/clockwork-1.2.md, Part D) measured them with the sparrows on the outer air route and
// the players using 拨钟 / Rewind. The brief asked for leaks on four normal waves, a 7-9 minute run and
// 40 s normal waves; the shipped tuning reaches three, 9.8 minutes and 41 s, and the bands below say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEngine, playRun, singleKindStrategies } from "../tools/clockwork-sim.mjs";

const naive = playRun("naive");
const balanced = playRun("balanced");
const expert = playRun("expert");
const endless = playRun("expert", { endless: true });
const singles = Object.keys(singleKindStrategies).map((name) => playRun(name));
const { config } = loadEngine();

test("naive (gears only, no upgrades, early calls) stops at wave 8-10", () => {
  assert.equal(naive.won, false, "a gear-only camp must not clear the floor");
  assert.ok(naive.wave >= 8 && naive.wave <= 10, `naive reached wave ${naive.wave}`);
});

test("balanced clears with 3-6 lives and takes 8-11 minutes", () => {
  assert.equal(balanced.won, true);
  assert.ok(balanced.lives >= 3 && balanced.lives <= 6, `balanced lives ${balanced.lives}`);
  const minutes = balanced.time / 60;
  assert.ok(minutes >= 8 && minutes <= 11, `balanced took ${minutes.toFixed(2)} min`);
});

test("the clock moves on normal waves: balanced leaks on at least three of them", () => {
  const hit = balanced.perWave.filter((w) => !w.boss && w.leaks > 0).map((w) => w.wave);
  assert.ok(hit.length >= 3, `balanced leaked on normal waves ${hit.join(", ") || "none"}`);
});

test("expert clears with 8 or more lives", () => {
  assert.equal(expert.won, true);
  assert.ok(expert.lives >= 8, `expert lives ${expert.lives}`);
});

test("expert endless stops at wave 18-25", () => {
  assert.equal(endless.won, false);
  assert.ok(endless.wave >= 18 && endless.wave <= 25, `endless reached wave ${endless.wave}`);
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
  assert.ok(b2Effective >= 700 && b2Effective <= 1200, `boss2 effective ${b2Effective.toFixed(0)}`);
});

test("no single tower kind clears the floor, even with upgrades", () => {
  for (const run of singles) {
    assert.equal(run.won, false, `${run.strategy} must not clear the floor`);
  }
});

test("the accepted runs keep normal waves under 42 s, bosses under 55 s, the first two under 25 s", () => {
  for (const run of [balanced, expert]) {
    for (const w of run.perWave) {
      const cap = w.boss ? 55 : (w.wave <= 2 ? 25 : 42);
      assert.ok(w.duration <= cap, `${run.strategy} wave ${w.wave} lasted ${w.duration.toFixed(1)} s (cap ${cap})`);
    }
  }
});
