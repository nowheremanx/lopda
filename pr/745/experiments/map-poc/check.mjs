// Do both cores paint the same picture, and how long do they take here? Uses only the made-up city.
//   node experiments/map-poc/check.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const js = require("./core.js")();
const rust = await require("./wasm.js")(readFileSync(new URL("./core.wasm", import.meta.url)));
const { mapSteps, mapLabels } = require("./style.js");
const tile = require("./demo-tile.js")();
const W = 331, H = 359, NAMES = ["JS, every edge", "JS, edge table", "Rust, every edge", "Rust, edge table"];
const letters = require("./font.js")(JSON.parse(readFileSync(new URL("../../sdk/fonts/lopix12.json", import.meta.url), "utf8")));
js.setFont(letters); rust.setFont(letters);
const ids = [js.addTile(tile), rust.addTile(tile)];

function draw(way, zoom, u, v) {                       // way: 0-3 as in NAMES; u, v: the tile point (0-1) in mid screen
  const core = way < 2 ? js : rust, size = 512 * 2 ** (zoom - 14), left = W / 2 - u * size, top = H / 2 - v * size;
  core.setSteps(mapSteps(zoom));
  core.clear(W, H, Math.round(-left), Math.round(-top));
  core.drawTile(ids[way >> 1], left, top, size, Math.max(0, Math.ceil(left - 0.5)), Math.max(0, Math.ceil(top - 0.5)),
    Math.min(W, Math.ceil(left + size - 0.5)), Math.min(H, Math.ceil(top + size - 0.5)), way % 2 === 1);
  core.setLabels(mapLabels(zoom));
  core.nameTile(ids[way >> 1], left, top, size);
  core.drawNames();
  return core.pixels();
}

let bad = 0, seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 300; i++) {
  const view = [12 + random() * 6, random(), random()], first = Buffer.from(draw(0, ...view));
  for (let way = 1; way < 4; way++) if (!first.equals(Buffer.from(draw(way, ...view)))) { bad++; console.log("differs:", NAMES[way], view); }
}
console.log(bad ? bad + " pictures differ" : "300 views, 4 ways each: the same picture, pixel for pixel");

function median(fn, rounds = 60) {
  const t = [];
  for (let i = 0; i < rounds; i++) { const a = performance.now(); fn(); t.push(performance.now() - a); }
  return t.sort((a, b) => a - b)[rounds >> 1].toFixed(2).padStart(7) + " ms";
}
for (const [name, core] of [["JS", js], ["Rust", rust]]) {
  console.log(("decode " + (tile.length / 1024).toFixed(0) + " KB, " + name).padEnd(34), median(() => core.freeTile(core.addTile(tile))));
}
for (const zoom of [13.4, 14, 16]) for (let way = 0; way < 4; way++) {
  console.log(("draw at zoom " + zoom + ", " + NAMES[way]).padEnd(34), median(() => draw(way, zoom, 0.5, 0.5)));
}
process.exit(bad ? 1 : 0);
