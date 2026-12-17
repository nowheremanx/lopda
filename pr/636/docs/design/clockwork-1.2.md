# 发条塔 / Cogfall 1.2.0: look, touch and pressure (brief)

Owner chose P1 (look and touch) + P2 (mechanics) after a review on 2026-12-05. Story, extra maps,
stars and chapters (P3) are NOT in this round. App: `registry/apps/clockwork` (1.1.0 now).
Balance lab: `node tools/clockwork-sim.mjs all --verbose`.

## What the review found (the reason for each part)

- The title is the old dark list menu with a subtitle, unlike the card titles since #541.
- The board is busy: brick floor texture, 28 paper-ringed slots and the paper road compete; enemies are
  10-14 px ink figures that get lost; gear and steam towers look alike at a glance.
- The build sheet is text: 2x2 small cards, abbreviations such as 「程 48」 and 「伤 12」.
- In the sim the balanced player loses no life on waves 1-9 and 11-14; only bosses take ticks. The clock
  face (the life meter) hardly moves, so there is no tension. Waves are 35-45 s; wave 1 is 8 soldiers in 44 s.
- During a wave the keeper has nothing to decide.

## Part A: title (lo-title card)

- `src/50-game.js` titleMount: `layout: "card", menu: "buttons"` (see sdk/LO-TITLE.md and how daily-box or
  chord-book mount it). Keep the items (继续 / 新的一局 / 无尽 / 玩法) and their locks.
- No subtitle line under the menu (drop the 「守钟人的一夜」 note; a save error may still show there).
- The art: a 160x160 cover the owner will make in ChatGPT; Claude quantizes it and sets the title into it
  later. Until then, add `ART.coverCard()` in the art pack returning a 160x160 crop of today's cover so the
  card has a picture. Keep `ART.cover()` for anything else that uses it.

## Part B: a board you can read at a glance (art pack only, `src/21-art-pack.js`)

- Floor: mostly the dark tone with sparse mortar, so the paper road and the towers stand out. No grain under
  the road.
- Empty slots: a mid-tone ring on dark (not paper). The selected slot keeps its strong marker.
- Enemies: a 1 px paper rim on the side away from the road edge, or a dark shadow under the feet, so an ink
  figure on the paper road and on the dark floor both read. Bosses unchanged in size.
- Towers: four clearly different silhouettes at level 1: gear = round toothed wheel, steam = tall chimney
  with a stubby barrel, swing = tall A-frame with a weight, bolt = wide horizontal crossbow. Level 2/3 still
  grow as README.md asks. Keep every key, size limit and anchor rule in README.md; update README.md if a
  size changes.

## Part C: build sheet, tower panel and bar (`src/30-ui.js`)

- Build cards: the tower's level-1 sprite drawn large in the card, its name, the cost, and one role word:
  单体 / 范围 / 减速 / 穿透 (Single / Splash / Slow / Pierce). Locked cards show the sprite in dark with
  「第 N 波」. No abbreviations anywhere: 伤害, 射程, 射速.
- Tower panel: 「伤害 12  射程 52」 and the next level as 「升级后 伤害 … 射程 …」; same rows and targets.
- Bottom bar: the tower's own small silhouette instead of the generic icon; a tower you cannot afford is
  dithered dark. The bar stays read-only.
- Touch: the slot hit radius already reaches 22 CSS px; keep it. Add feedback: on pointer down over a slot,
  draw its marker at once (before the sheet opens), so a finger sees which slot it hit.

## Part D: pressure on normal waves (`src/00-config.js`, rules only where named)

- New enemy 钟雀 / Cog Sparrow (art key `sparrow`, 2 frames, about 10x8): flies a second, shorter route
  defined in the map as `air` (runs of tile centres like `path`, from the door side to the clock). The engine
  moves an enemy on `air` when its config says `fly: true`; every tower kind can hit it; pendulum slow works
  at half strength on it. First appears in wave 7, then in some later waves and in endless.
  Draw the air route faintly (a dotted dark line) only from the wave before it first appears.
- Retune with the sim so that:
  - naive loses at wave 8-10;
  - balanced wins with 3-6 lives AND loses at least one tick on at least four non-boss waves;
  - expert wins with 8 or more lives;
  - gear-only and steam-only still lose; endless reaches 18-25 for expert.
  Update the bands in tests/clockwork-balance.test.mjs to these and teach the sim's players to place towers
  for the air route too.
- Pace: waves 1-2 under 20 s for the balanced player; normal waves at most 40 s; whole balanced run 7-9 min.
  Shorter gaps early are fine.

## Part E: 拨钟 / Rewind, the keeper's one move per wave

- During a wave, START (or a tap on the clock face) turns the clock back: every enemy moves at 35 % speed
  for 3 s (bosses 60 %). Once per wave; it recharges when the next wave starts. Between waves START and the
  clock tap still call the wave early, as now.
- Rules: `TD.rewind(state)` in 10-rules.js, pure and deterministic, returns {ok, reason}; the charge and the
  timer live in the state and in `snapshot` / `restore` (old saves without the field load with a full charge).
  Rules tests for: works once, refused twice, recharges next wave, saved and restored.
- Show it: the clock's minute hand visibly sweeps back during the 3 s; a small brass pip under the clock is
  lit while the charge is ready. A short tick-tock sound (synthesized, original). Help page and the wave-1
  hint mention it in one line each, both languages.
- The sim's balanced and expert players may use it (once per wave, when enemies are near the clock); the
  bands above are measured with it.

## Must NOT change

- Anything outside `registry/apps/clockwork/`, `tools/clockwork-sim.mjs`, `tests/clockwork-*.test.mjs`,
  `tests/e2e-clockwork.test.mjs`, `registry/index.json` (regenerated) and this file. No runtime, SDK,
  lo-game / lo-title copies other than released ones, or other apps.
- The 208x240 world, the four tones, the 28 slots and the ground path, the four towers' roles, the save
  format version (add fields with defaults; a 1.1.0 save must still continue), the art-pack contract
  (add keys, never rename or remove), the help-in-⋯-menu rule, PAD.guard behaviour, music.
- No story changes (P3 is later).

## Tests to run (only these while working)

```
node tools/bundle-app.mjs registry/apps/clockwork
node tools/check-app.mjs registry/apps/clockwork
node --test tests/clockwork-rules.test.mjs tests/clockwork-balance.test.mjs tests/clockwork-art.test.mjs
node --test tests/e2e-clockwork.test.mjs      # needs Playwright
node tools/build-index.mjs
```

On the Mac: `--max-old-space-size=2048` and a hard timeout. Version: manifest 1.2.0. One commit per part
(A-E), pushed to the branch after each. Open a draft PR after the first push.

## Outcome (shipped in 1.2.0)

- Part D: the owner chose pace (option A) plus an outer route for the sparrows: up the left wall, along the
  top edge, down into the clock (21 cells against the road's 45). Measured with the sim (rewind on):
  naive loses at wave 10; balanced wins with 3 lives and leaks on three normal waves (7, 11, 12); expert wins
  with 9 lives; gear-only and steam-only lose; expert endless reaches wave 23; balanced takes 9.8 minutes.
- Missed against the targets above, and written so in tests/clockwork-balance.test.mjs: leaks on three normal
  waves, not four; 9.8 minutes, not 7-9; waves 1-2 take 23-24 s, not under 20; two normal waves take 41 s.
  On this board the camp either holds a normal wave completely or collapses; small leaks spread over many
  waves need a design change (tower range, slots or route), left for later.

## Part F: a tighter purse (after the owner's iPhone run)

The owner found the floor too easy. The sim agreed: the expert ended with 9 lives and the field nearly
built out. Part F changed the economy only. Towers, the map, the sparrow route and the pacing stayed the same.

- Start gold 80 -> 75. Wave rewards x0.9. From wave 6, a kill pays 0.85 of its bounty (rounded per kill).
- Waves 9 and 10 at hp 3.1 (from 2.8 and 3.0). Endless growth: hp 8, speed 0.3 per wave past 15.

| Run | Before | After |
|---|---|---|
| naive | loses at wave 10 | loses at wave 9 |
| balanced (seeds 1-3) | wins, 3 lives | wins, 2-3 lives |
| expert | wins, 9 lives | wins, 6 lives |
| expert endless | wave 23 | wave 20 |
| gear-only / steam-only | lose at 12 | lose at 10 |

The reference rule is that money runs out with the field 60-70% full. Here the expert ends with 20 of
28 slots built, at 54% of a full field's cost, and keeps about 70 gold. On this board, lives are the
binding limit rather than gold. The balance test now requires the expert's investment to stay at or
below 70%. The pressure-ratio metric and a human-like sim player, calibrated to the owner's runs, come
in a later PR.

### The Hour Hand: a fight, not a wall

The owner's run stalled at wave 15. The Hour Hand had armor 12: gears and swings dealt 1 per hit, and
steam dealt a tenth of its damage. Against every sim camp it lost about 6% of its health on the whole walk,
then leaked for three lives. It now has armor 6, 500 raw health (x5.0 = 2500), half of a splash hit, and
speed 14. Its health, in % left every 5 s against the balanced camp:

| Boss | Balanced camp, every 5 s | End |
|---|---|---|
| Hour Hand, before | 100 99 99 99 97 96 95 94 | leak |
| Hour Hand, after | 100 91 80 75 56 42 22 11 1 | kill at 41 s |
| Gear Colossus (unchanged) | 100 86 80 75 61 47 27 24 22 | leak |
| Bell Colossus (unchanged) | 100 92 91 87 76 57 41 18 3 | kill |

Killing the Hour Hand gives back the three lives its leak used to cost. Balanced now ends with 5-6 lives,
expert with 9, and naive still dies at wave 9. A hit that armour or a shield mostly absorbs now shows 挡 /
"block" with a dull clank, at most once every 0.8 s per enemy. The wave-15 brief says how to beat the boss.
The speed toggle is now x1 / x2 only (owner: at x3 a wave was over before he could react); a saved 3 loads as 2.
