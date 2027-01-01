# 发条塔 / Cogfall — the art pack

`src/21-art-pack.js` is the only file a later artist edits. It holds every visible game pixel:
tower and enemy frames, effects, icons, the great clock's face, the battlefield floor, the stage
around it and the title cover. The HUD, health bars, panels and text are UI code. `src/20-art.js` is
the renderer; it knows the keys and the anchor rule, never a sprite.

```
registry/apps/clockwork/src/21-art-pack.js   ← edit me
registry/apps/clockwork/src/20-art.js        ← the renderer, leave it alone
```

After a change, run `node tools/bundle-app.mjs registry/apps/clockwork` and
`node --test tests/clockwork-art.test.mjs`. The checker and the test fail on a missing key, a
ragged row, a colour outside `.0123`, or a frame whose anchor falls outside the picture.

## Tones

Sprites, floor and effects use lo-game's order:

| char | tone | use |
|---|---|---|
| `0` | ink `#1f2a14` | outlines, structures, shadows |
| `1` | dark `#4a5a32` | floor, metal bodies |
| `2` | mid `#7d8a58` | brass, secondary detail |
| `3` | paper `#a3ad7e` | the road, highlights, effects |
| `.` | clear | transparent |

The title cover is the other way round, because that is what lo-title reads: `0` paper, `1` mid,
`2` dark, `3` ink. A cover `paint` may only write 0–3.

Keep the brightness hierarchy: road = paper, floors = dark or mid, structures = ink, enemies = ink
body with paper highlights, towers = ink + mid + paper, effects = paper. Dither only large shadows,
night, steam and range rings; never under text and never as full-screen grain.

## A sprite entry

```js
soldier: { frames: [rows, rows2], anchor: [6, 14] }
```

- `frames` is 1–4 grids. A grid is an array of strings, one string per row; every row in the frame
  has the same length and contains only `.0123`. A tower's frames play in order while it works.
- `anchor` is `[ax, ay]`, the offset from the frame's top-left corner to the anchor point. The
  renderer draws at `(x - ax, y - ay)`.
  - **tower**: bottom-centre of the footprint. The UI passes the brass slot at the bottom of the
    cell: `world x = col*16 + 8`, `world y = 24 + row*16 + 16`.
  - **enemy**: bottom-centre at the feet; the renderer passes the path point.
  - **effect**: the centre of the picture.
  Changing a sprite's size does not change its position in the game as long as the anchor stays on
  that point.

Tower levels must be visibly stronger, not just a tone swap: level 2 adds a second gear / barrel /
weight / limb, level 3 adds a third part and grows the silhouette. The test compares level 1, 2 and
3 and fails if they are identical.

## Current keys

Towers (`towers`), each `name` plus three `levels`:

| kind | frames per level | frame size L1 / L2 / L3 | anchor |
|---|---|---|---|
| `gear` | 4 / 4 / 4 | 20×22 / 22×24 / 24×26 | `[10,22]` / `[11,24]` / `[12,26]` |
| `steam` | 2 / 2 / 2 | 20×22 / 22×24 / 24×26 | same |
| `pendulum` | 4 / 4 / 4 | 20×22 / 22×24 / 24×26 | same |
| `bolt` | 2 / 2 / 2 | 20×22 / 22×24 / 24×26 | same |

The config's `tower.art` selects the key; `level` selects 1–3. `ART.tower(g, kind, level, frame, x, y,
{flash, dim})` draws it. `flash` is the paper silhouette for an upgraded/selected tower; `dim` darkens
it while a boss disables it.

Enemies (`enemies`), 2–3 frames each (soldier 3, twinling 2, bosses 2):

| kind | size | anchor | note |
|---|---|---|---|
| `soldier` | 12×14 | `[6,14]` | walking wind-up soldier, a key on the back |
| `spring` | 10×12 | `[5,12]` | coiled legs, fast |
| `tin` | 14×16 | `[7,16]` | shield and riveted plating |
| `twin` | 12×15 | `[6,15]` | two bodies with a seam |
| `twinling` | 8×10 | `[4,10]` | the split child |
| `oiler` | 12×15 | `[6,15]` | oil can and spout |
| `sparrow` | 12×9 | `[6,9]` | right-facing clockwork bird, paper wing beats and a wind-up key |
| `gearling` | 10×10 | `[5,10]` | small gear beast; its split uses the existing twinling |
| `marshal` | 16×18 | `[8,18]` | clockwork officer whose nearby escort is visibly ringed in play |
| `secondhand` | 10×14 | `[5,14]` | narrow, hand-shaped crawler that speeds up when hurt |
| `boss1` | 24×32 | `[12,32]` | the brass bell |
| `boss2` | 28×32 | `[14,32]` | the gear golem |
| `boss3` | 30×32 | `[15,32]` | the hour hand |

Bosses must read as bosses at a glance: a wider silhouette, a different head, a heavy foot. Their
frames may be a 1-pixel bob or a turning gear.

Effects (`fx`), anchors at the centre:

`spark` (5×5, 3 frames), `smoke` (6×6, 3), `coin` (8×8, 3), `gear` (8×8, 2), `ball` (7×7, 2),
`bolt` (7×5, 2), `beam` (13×3, 1), `crack` (7×7, 2), `muzzle` (5×5, 3). Keep them readable at 1.5 CSS px per pixel: a single tone plus one highlight is
enough.

`ART.shot(g, kind, x, y, angle, frame)` uses the pack: `gear` for a gear shot, `ball` for a steam
cannonball, `bolt` or `beam` for a bolt. `ART.muzzle(g, kind, x, y, tx, ty, frame)` places
`fx.muzzle` toward the target, so the flash is a sprite, not a `g.circle`. There is no trail: a short
sprite is enough at this scale.

Range and pulse rings are a pack function, not a sprite:

```js
ring: function (g, cx, cy, r, tone) { /* one-pixel dotted circle, pack tones */ }
```

`ART.ring(g, cx, cy, r, tone)` forwards to it; the UI's range circle, pendulum pulse and boss
telegraph use the same look. The selected-slot cursor (the two plain circles around the active slot),
enemy and boss health bars, the HUD, build/pause/result panels and buttons, and all text are UI code,
not art.

Icons (`icons`) are plain grids, not frame entries: 8×8 each. At least `gear`, `steam`, `pendulum`,
`bolt`, `clock`, `coin`, `lock`; the pack also has `wave`, `skull`, `speed`, `pause`, `upgrade`,
`sell`, `sound`. `ART.icon(g, name, x, y, tone)` can recolour a whole icon with `tone`.

## The great clock

`clockFace` is a **48×48** face sprite. The renderer puts it at world `(80,24)`, so its centre is
`(104,48)`. It must contain the rim and dial only: **no 12 tick marks and no hands.** `ART.clock`
draws the 12 ticks live (lit for each life, dark for each lost life), the hour/minute/second hands
(`progress` 0–1 drives the long hand), and cracks at 1–3 lives, then a stopped clock for `{dead:true}`.
Leave the centre and the radius 14–21 ring readable.

The floor leaves the rectangle `x 80–128, y 0–48` as a dark recess for the face.

## The stage around the world

`bands(s, stage)` paints the stone, night and pipes that show outside the 208×240 world on a taller
phone (`stage` is `{w, h, k, x, y, worldW, worldH}` in canvas pixels). It is optional: if it is
missing, `20-art.js` fills the band with ink, and the UI has its own fallback. Keep it quiet and
never paper; on the smallest screen it is only a few pixels at the sides.

## The floor

`floor` is an object of painters keyed by the map's `art` name (the plan map uses `floor`). The
renderer calls `paint(px, 208, 192, map)` once and caches a `{w:208,h:192,px}` sprite, drawn at world
`y = 24`. `map` is the config map: `{path, slots, art}`. **Read the path and slots from `map`** (or
use the plan's fallback values inside the pack), never a different hard-coded layout.

- `path` is a list of segments `[c0, r0, c1, r1]`; the painter walks each segment and fills 16×16
  cells with paper, an ink edge, a mid inner edge and a dithered floor shadow. The campaign has the
  original 45-cell switchback road, the Gear Gallery's ring round a central island (30 cells),
  and the Escapement Room's short anchor-shaped hook round a pit (26 cells, 16 slots).
  There, ground troops enter at the lower right while sparrows enter at the lower left, so wave 7
  attacks from both sides at once.
- `slots` is a list of `[col, row]` cells. Draw a brass ring at `(col*16 + 8, row*16 + 11)`; a tower's
  foot sits at `(col*16 + 8, row*16 + 16)`.
- The plan's exact values are in `docs/design/clockwork-plan.md` section 1 and at the bottom of
  `21-art-pack.js` as `PLAN_PATH` / `PLAN_SLOTS`.
- The floor map may also provide `air`, a shorter list of horizontal/vertical runs in the same
  tile-centre format as `path`. It is an enemy route, not a build restriction: slots may sit over it.
  Each map has its own sparrow route; the UI adds its dotted preview before the first sparrow wave.
  On Escapement Room the sparrow entrance is opposite the ground entrance. Fliers use their own
  route distance and are drawn above walkers with a small floor shadow.

Keep the floor quiet under the HUD and text, and leave the clock recess dark. Corner pillars, side
pipes, night windows and the half-seen gear are flavour: they may be redrawn, but must not cover the
road, a slot ring, or the clock recess.

## The cover

`cover` is `{w:160, h:240, px:Uint8Array(160*240), paint(px,t), fps}` in lo-title's order
(`0` paper … `3` ink). The picture is a night clocktower: a huge clock face, the keeper's small
silhouette with a lantern, gears and stars. Keep the lower third calm for the title's fog and menu.
`paint(px, t)` may animate the hands, the lantern and a gear; it must write only 0–3, must not resize
`px`, and should stay cheap (the renderer caps it at `fps`, default 18).

`ART.cover()` returns a fresh `{w, h, px, paint, fps}` for `LoTitle.mount`.
`coverCard` is the title card's 160×160 picture: the owner's painting, reduced to the four tones
(lo-title's order), stored as base64 with four pixels a byte. The name is drawn into its vault.

## Looking at it

- `index.html?artcheck` (development only; not a title menu item) draws every configured tower level
  and frame, every enemy and boss, the effects, the icons, the clock states and the floor in labelled
  pages, changing every five seconds. `ART.artCheck(g, config, time)` is the implementation.
- A missing key draws a generated 8×8 hatch and logs one `console.warn`; the test still fails,
  because the store build must not ship a placeholder.
- Screenshot at 2× device pixel ratio on 331×359 (iPhone SE): the world is about 1.5 CSS px per
  pixel, and that is where the silhouettes must read. A browser screenshot is enough for art review;
  the app's own screenshots are the UI agent's job.

## What not to change

- Do not edit `20-art.js`, `00-config.js`, `10-rules.js` or the UI to fit a new sprite. Change the
  pack's size and anchor instead; the renderer and the engine stay the same.
- Do not use colour, gradients, anti-aliasing, `drawImage` or emoji. Every pixel is one of the four
  tones, written into the tone buffer.
- Do not transcribe art from another game. Everything here is original, MIT, drawn for Cogfall.

## Audio is separate

The sounds and the three original MML tunes live in `src/40-audio.js` and `src/41-music.js`; they are
not part of the visual pack. `AUDIO.sfx(name)` and `AUDIO.music("tick"|"climb"|"hour")` are the calls
the UI makes on scene and event changes.
