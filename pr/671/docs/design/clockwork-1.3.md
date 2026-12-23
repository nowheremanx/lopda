# 发条塔 / Cogfall 1.3.0 — the upper floors

The 1.2.0 release deliberately kept one battlefield and deferred the longer story. This follow-up
adds two campaign floors without changing the four tower roles or the fifteen-wave structure.

## Campaign

- The title's 新的一局 and 无尽 entries open a map selector. 钟楼底层 is available immediately;
  clearing it opens 齿轮回廊, and clearing the gallery opens 擒纵机房. Each floor has its own best
  wave, and endless can be started on any unlocked map.
- This is a repair, not a retreat: the clock's power train runs from the mainspring at the bottom,
  through the gear train, to the escapement and dial above. The keeper repairs one part on each
  floor, bottom to top; enemies climb the stairs to disrupt that work. The twelve lives are how much
  of tonight's repair remains intact.
- Each floor plays differently. 钟楼底层 is the long switchback (45 cells, 28 slots): learn the
  towers. 齿轮回廊 is a ring (30 cells, 17 slots): the road runs round a central island, so the
  island slots reach two or three legs and the rim slots one; the sparrows take the empty left
  wall. 擒纵机房 is a short anchor-shaped hook (26 cells, 16 slots): ground troops enter at the
  right, swing round a pit and go straight up the middle; the three pit slots are the prize, and the
  sparrows come up the left wall and cut across row 3, so wave 7 puts both fronts on the board.
  The upper floors use the floor's wave numbers plus their own new enemies; the map itself makes
  them harder (sim, balanced: 5 / 3 / 2 lives left). A short road gives an armoured boss too
  little time under fire, so the gallery's boss waves are 20% lighter and the escapement's are
  40% slower and 20% lighter: a perfect clear must stay possible. `tests/clockwork-plans.json`
  keeps one written plan per floor that clears it with all 12 lives (`scriptStrategy` in
  `tools/clockwork-sim.mjs` replays it), and the balance test checks every floor against it.
- Stars: a cleared floor earns one star, two with 8 or more lives left, three with no leak
  (`CLOCK_CONFIG.stars`). The best per floor is kept in the save (`best.stars`, version 1 still)
  and shown on the floor selector; the results screen shows the run's stars. Slot picking, build art, route previews, timing estimates and saves all use the selected
  map.
- Existing v1 saves continue on 钟楼底层. Their endless unlock also opens the first added floor,
  since that flag means the original campaign was already cleared; the second added floor remains
  gated until the gallery is cleared.

## New enemies and story

- 齿轮幼兽 / Gearling splits into two existing 小双子 when destroyed.
- 巡钟将军 / Clock Marshal walks the route and gives nearby enemies a 1.3× speed boost; its radius
  is shown on the battlefield. The effect ends when the marshal is removed.
- 秒针虫 / Secondhand Crawler accelerates after losing half its health.
- Each map owns its wave list: 钟楼底层 retains the 1.2.0 waves; 齿轮回廊 adds gearlings and later
  marshals; 擒纵机房 adds secondhand crawlers and tighter late-wave scaling. The balanced-simulation
  bands are 5–6 lives on floor 1, 3–5 on floor 2, and 1–4 on floor 3; a gear-only camp loses on all
  three.
- Each map has a short three-page animated-clock introduction and a clear interlude. The first
  introduction sets up all three repairs; later ones name the part at risk. Each ending says what
  was repaired and where its power goes next, with the escapement repair bringing the town's clocks
  back to life. Wave briefs teach the new enemy behaviors. No tower or weapon was added: the four
  established defenses remain the strategy vocabulary, with per-floor balance bands guarding the
  climb.

## Compatibility and checks

The save stays at version 1: existing runs keep their `floor` map ID, old best-wave data is retained,
and new per-map progress and unlocks have defaults. App assets are authored in `src/` and bundled into
`index.html`.

Validation commands and exact results are recorded in the pull request.
