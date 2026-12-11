# 余烬洞 / Ember Cave

One side-scrolling level, made to try [pixelfx](https://github.com/patch-gg/pixelfx) (MIT) on the four-tone LCD before
deciding whether Lo-PDA should have a shared `lo-fx` block.

- `src/pixelfx.js`: the pixelfx core and the 19 effects the level uses, one ES2015 script made by `src/build-pixelfx.mjs`
  (about 260 KB as source, less once the bundler strips it). Licence: `src/LICENSE-pixelfx`.
- `src/lofx.js`: the four-tone adapter, the prototype of `lo-fx`. The cave is drawn as tones, each tone stands for a grey
  under the effects, pixelfx composites its colour and light over it, and every touched pixel goes back to a tone with an
  ordered dither. Effects take world positions; `Fx.bounds()` gives an effect's bright box for hit tests.
- `src/level.js`: the map, in blocks of 20 columns. `src/game.js`: the hero (pixelfx's rig with a sword), enemies,
  pickups, the barrel, the flame vents, the chest, the title and the results.

Controls: left and right walk, A jumps (hold for higher), B swings, START or the back key pauses.
