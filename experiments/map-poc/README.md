# Map POC

One page that draws OpenStreetMap vector tiles in the four tones, on the CPU, with two cores to switch between: plain JS
and Rust built to WebAssembly. They are the same program twice, so the timings say something about the language. A second
switch compares two ways to fill a shape, which says something about the algorithm. Not part of the handheld.

```sh
python3 -m http.server 8086                 # from the repo root
# http://localhost:8086/experiments/map-poc/            ?place=demo for the made-up city, no network
node experiments/map-poc/check.mjs          # both cores paint the same picture? and timings
experiments/map-poc/rust/build.sh           # after a change to the Rust: rebuilds core.wasm
```

| File | What |
| --- | --- |
| `core.js` | the JS core: decode a tile, fill, draw lines |
| `rust/src/lib.rs` | the Rust core, same steps and names in the same order; no crates |
| `wasm.js` | the glue, no wasm-bindgen: copy bytes in, call, look at the pixels in place |
| `style.js` | the look, as lists both cores are given: what to paint, and which names to write |
| `font.js` | packs `sdk/fonts/lopix12.json` (12 dots, OFL) for the cores |
| `demo-tile.js` | a made-up city as a vector tile, written from scratch, no OSM data |
| `index.html` | tiles, dragging, the switches, the bench |

**What is timed.** Draw: handing over the style, clearing, painting every tile on the screen, writing the names; for Rust the copy of the style
numbers is inside. Decode: bytes to lists, with the copy into wasm memory inside. Paste: one byte a pixel to colours to
the canvas, JS for both. The bench lets the ways take turns, warms up once and reports the median of seven rounds.

**Sameness.** Both use 64-bit floats and only + - * / sqrt and ceil, which IEEE 754 fixes to the last bit, so the pictures
must match pixel for pixel. The bench checks it on the view shown, `check.mjs` on 300 views of the made-up city.

**Tiles.** `vector.openstreetmap.org`, Shortbread schema, zoom 14 at most, drawn larger beyond that. Its
[usage policy](https://operations.osmfoundation.org/policies/vector/): fetch only what is looked at, keep the cache headers,
show the credit, no bulk or offline download. So no OSM tile is in this repo.

**Names.** Both cores place and write them: streets, stations, sights, quarters, in the order `mapLabels` gives, each only
where it covers none written before. Letters are never turned freely, only stepped along the street, stacked, or laid on
their back. The local name is used if the font can write it, else the English one, else none.

**Left out.** No building names: the tiles have none. No cache of the drawn picture (dragging repaints everything, on purpose). Bad tiles are
not handled: they stop the core.

**To try next in Rust.** Fill without sorting: for each edge and row add its direction to a counter at the pixel where it
crosses, then sum along the row. The picture must stay the same; `check.mjs` will tell.
