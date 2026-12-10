# 发条塔 / Cogfall 1.3.0 — the upper floors

The 1.2.0 release deliberately kept one battlefield and deferred the longer story. This follow-up
adds two campaign floors without changing the four tower roles or the fifteen-wave structure.

## Campaign

- The title's 新的一局 and 无尽 entries open a map selector. 钟楼底层 is available immediately;
  clearing it opens 齿轮回廊, and clearing the gallery opens 擒纵机房. Each floor has its own best
  wave, and endless can be started on any unlocked map.
- The campaign ascends: the keeper starts on the tower's lowest floor, climbs through the Gear
  Gallery, and reaches the highest Escapement Room. Enemies move inward toward the clock.
- The gallery reverses the original switchback and carries its own air lane. Escapement's ground
  troops enter from the lower right and its sparrows from the lower left; wave 7 puts both fronts
  on the board together. Slot picking, build art, route previews, timing estimates and saves all
  use the selected map.
- Existing v1 saves continue on 钟楼底层. Their endless unlock also opens the first added floor,
  since that flag means the original campaign was already cleared; the second added floor remains
  gated until the gallery is cleared.

## New enemies and story

- 齿轮幼兽 / Gearling splits into two existing 小双子 when destroyed.
- 巡钟将军 / Clock Marshal walks the route and gives nearby enemies a 1.3× speed boost; its radius
  is shown on the battlefield. The effect ends when the marshal is removed.
- 秒针虫 / Secondhand Crawler accelerates after losing half its health.
- Each map has a short three-page animated-clock introduction and a clear interlude. Floor numbers
  and story text make the upward journey explicit. Wave briefs teach the new enemy behaviors. No
  tower or weapon was added: the four established defenses remain the strategy vocabulary, keeping
  this map-and-story expansion measurable against the existing balance bands.

## Compatibility and checks

The save stays at version 1: existing runs keep their `floor` map ID, old best-wave data is retained,
and new per-map progress and unlocks have defaults. App assets are authored in `src/` and bundled into
`index.html`.

Validation commands and exact results are recorded in the pull request.
