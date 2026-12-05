// 发条塔 / Clockwork: the difficulty bands the owner accepted.
// These runs are deterministic; a failure means the config or an engine rule moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { playRun, singleKindStrategies } from "../tools/clockwork-sim.mjs";

const naive = playRun("naive");
const balanced = playRun("balanced");
const expert = playRun("expert");
const endless = playRun("balanced", { endless: true });
const singles = Object.keys(singleKindStrategies).map((name) => playRun(name));

test("naive (gears only, no upgrades, early calls) stops at wave 8-12", () => {
  assert.equal(naive.won, false, "a gear-only camp must not clear the floor");
  assert.ok(naive.wave >= 8 && naive.wave <= 12, `naive reached wave ${naive.wave}`);
});

test("balanced clears with 4-6 lives and takes 8-12 minutes", () => {
  assert.equal(balanced.won, true);
  assert.ok(balanced.lives >= 4 && balanced.lives <= 6, `balanced lives ${balanced.lives}`);
  const minutes = balanced.time / 60;
  assert.ok(minutes >= 8 && minutes <= 12, `balanced took ${minutes.toFixed(2)} min`);
});

test("expert clears with 8-10 lives", () => {
  assert.equal(expert.won, true);
  assert.ok(expert.lives >= 8 && expert.lives <= 10, `expert lives ${expert.lives}`);
});

test("balanced endless stops at wave 20-24", () => {
  assert.equal(endless.won, false);
  assert.ok(endless.wave >= 20 && endless.wave <= 24, `endless reached wave ${endless.wave}`);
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

test("no single tower kind clears the floor, even with upgrades", () => {
  for (const run of singles) {
    assert.equal(run.won, false, `${run.strategy} must not clear the floor`);
  }
});

test("the accepted runs keep every wave under the 55 s design cap", () => {
  for (const run of [balanced, expert]) {
    for (const w of run.perWave) {
      assert.ok(w.duration <= 55, `${run.strategy} wave ${w.wave} lasted ${w.duration.toFixed(1)} s`);
    }
  }
});
