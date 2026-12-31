# lo-streets.js

A real street plan in, a map one can ride round out. MIT. For apps that ask the handheld for the streets of a place with
`PAD.streets.pick()` (SPEC.md 6.14, experimental, runtime 1.22.26+). A plan holds thousands of pieces of street in metres; a
game on a small screen wants two dozen crossings, blocks with room between them, streets a thumb can tell apart, and still the
place itself: its main roads, its river, its bridges, the names on its streets. That is what this file works out. It draws
nothing, keeps nothing and asks for nothing. 单王 / Courier (`registry/apps/courier-king/src/12-away.js`) is the example.

## Use

Keep an empty block before your own scripts and run `node tools/bundle-app.mjs <dir>`, which fills it with the released copy
(the checker accepts only released copies, `sdk/lo-streets.versions.json`; about 38 KB):

```html
<script data-lo-streets="0.1.0"></script>
```

```js
const plan = await PAD.streets.pick({ reach: 1600 });   // { place: "shibuya" } for a city tapped on a map of your own, SPEC.md 6.14
if (!plan) return;
const job = LoStreets.start(plan, { dress: dress });
function frame() {                       // some 200 to 350 steps, each up to about 0.1 s: draw in between
  const t = Date.now(); let done;
  do done = job.step(); while (!done && Date.now() - t < 14);
  if (done) use(job.best); else { drawProgress(job.part, job.graph); requestAnimationFrame(frame); }
}
```

`job.best` is `null` when there are too few streets for a map (ask for a wider one, `reach: 3200`, or another place), else
`{map, graph, half, angle, bridges, score}`: `map` is what your `dress` made, `half` half the width of the area in metres,
`angle` how far it was turned. `job.graph` is the best network so far, to draw while waiting; `job.part` goes from 0 to 1. The
same plan gives the same map every time. Keep the map (10 to 17 KB in 单王), not the plan.

## dress(kit): your part

Called for every candidate that may win (about 20 times), so it must be quick and must not change the page. Return `null` to
turn a candidate down, or `{map, roads, score?}`: the map in your own shape, a `Uint8Array` with a byte a pixel that is 1 on the
roads, and what your part of it is worth (subtract for what is missing).

| `kit.` | what it is |
| --- | --- |
| `g` | `{nodes: [[x, y]], edges: [{a, b, rank, name, bridge, walk}]}` in map pixels. `rank` 6 is a motorway, 2 a small street; `bridge` how much of it is over water |
| `land` | `{wet, green, face, back(x, y)}`: a byte a pixel for water and grass, which block a pixel lies in, and where it is in the frame of `world` and `marks` |
| `marks`, `world` | the landmarks `{what, name, at, famous}` and the lines, water and lakes, in that frame |
| `W`, `H`, `half` | the picture's size, and half the width of the area in metres |
| `streetNames(g)` | the names where they fit: `{signs: [[text, corners]], words: [[text, x, y, dx, dy, plate]], letters, first, missing}`. Set `ave` or `walk` on an edge first for a plate under the name. Latin letters are four dots wide, written one by one as private-use characters; `letters` has the dots of every one |
| `waterNames(land, world, roads, take, letters)` | the names on the water, `[[text, x, y, dx, dy]]` |
| `nearest`, `unit`, `dist`, `dot` | the small geometry used all over |

## Options

| option | default | what it is |
| --- | --- | --- |
| `dress` | required | see above |
| `ride(map)` | none | the last word: 0 for a good map, more for a worse one; asked of the best four |
| `size(what)` | none | `[w, h]` of your picture for a landmark, `null` for one you do not draw. Blocks grow to hold a famous one |
| `w`, `h`, `box` | 160, 180, `{x0: 8, y0: 25, x1: 152, y1: 170}` | the picture, and where corners may lie |
| `corners`, `roads` | `[22, 25]`, 36 | how many corners a map should have, and from how many roads on it is full |
| `halves` | 450 to 1600 | the sizes of the area to try, half the width in metres |
| `apart` | `[17, 21, 25]` | how close two streets beside each other may lie, in pixels |
| `reach` | the plan's | how far the plan goes; sizes that would look past it are left out |
| `north` | false | true keeps north up |

An app that shows such a map credits OpenStreetMap on it (SPEC.md 6.14).
