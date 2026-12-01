# lo-game.js

A small game framework for Lo-PDA apps. MIT License. Version 1.5.0.

It gives every game the same base: a four-tone pixel screen, crisp Chinese and English text,
the chin buttons, scenes, dialogue boxes, menus, tile maps and saving. You write
the game; the framework handles the handheld.

**Writing a game with an AI?** Paste this whole file into the conversation, then
describe your game. The assistant only writes your game code; it never retypes
the framework.

---

## 1. Setting up an app

```
registry/apps/<id>/
  manifest.json    "spec": "lopda/1", and "buttons": true if you use the D-pad
  index.html
```

`index.html` has an empty framework block, then your code:

```html
<!doctype html>
<html lang="zh">
<head><meta charset="utf-8"><title>My game</title></head>
<body>
<script data-lo-game="1.5.0"></script>
<script>
var game = LoGame.create({ width: 160, height: 144, lang: "zh" });
var T = game.t;
game.scene("main", {
  update: function (dt) { if (game.pressed("a")) game.sfx("tap"); },
  draw: function (g) { g.clear(g.PAPER); g.text(T({ zh: "你好", en: "Hello" }), 80, 64, { align: "center" }); }
});
game.start("main");
</script>
</body>
</html>
```

Then fill in the framework and check the app:

```sh
node tools/bundle-app.mjs registry/apps/<id>  # (lo-game.mjs is the same tool) copies sdk/lo-game.js in, adds the pixel-font block
node tools/check-app.mjs registry/apps/<id>   # verifies the copy is unmodified
```

While developing, `sdk/dev.html?app=registry/apps/<id>` fills an empty block by
itself, so you can edit and reload without running the tool.

Do not edit the framework inside your app. The checker rejects a modified copy.
That keeps review short: reviewers read your game, not the framework.

`sdk/template-game/` is a complete small example: a title menu, walking on a tile
map, talking to a cat, a choice, picking up an item, and saving, in Chinese and English.

## 2. The screen

- `LoGame.create({ width, height, lang })`. `lang` is your game's own language
  (`"zh"`, the default, or `"en"`), used when the runtime does not say (section 7.1). The default size is 160×144, the size of a Game Boy
  screen. Any size works; keep it small. A game for the store passes `fill: true` and a `bands` callback: the canvas
  grows to cover the whole stage and the extra rows are your scenery (section 2.1; the templates start that way).
  Without `fill`, the world is scaled to fit with even pixels and paper fills the rest of the screen, the 1.4.0
  layout, which is fine while you prototype.
- Every pixel is one of four tones. Use the numbers, not colours:

| Name | Value | Hex |
|---|---|---|
| `g.INK` | 0 | `#1f2a14` |
| `g.DARK` | 1 | `#4a5a32` |
| `g.MID` | 2 | `#7d8a58` |
| `g.PAPER` | 3 | `#a3ad7e` |

- Draw everything in `draw(g)`. The screen is not cleared for you.
- The phone screen around your canvas is 331×359 CSS px at the smallest (iPhone SE with the chin pad).
  Text drawn with `g.text` must stay readable there: with the default 160×144 canvas, ink or paper text
  only, never `g.MID` text on `g.PAPER`. Menus and dialogues follow `sdk/UI.md` sections 5 and 6:
  the selected item inverted, a hint line with only the keys that work, and arrows moving through a grid
  by rows and columns, not one item at a time in reading order.

### 2.1 Filling the phone (1.5.0)

A phone is taller than a small game screen, and a square game with paper bars above and below it reads as a
prototype. `fill: true` grows the canvas around the world; the world keeps its size, its drawing and its hit tests
(`sdk/UI.md` section 13):

```js
var game = LoGame.create({
  width: 160, height: 144, fill: true,
  bands: function (s, stage) {          /* every pixel of the canvas on every call; the world goes on top */
    s.clear(s.DARK);                                               /* the sky, and the sides on a wide stage */
    s.dither(0, 0, stage.w, stage.y, s.INK, 1);                    /* a little night in it */
    s.rect(0, stage.y + stage.worldH, stage.w, stage.h, s.INK);    /* the floor below the world */
  }
});
```

The canvas is laid out to cover the stage edge to edge from the stage's own
`getBoundingClientRect` (fractional on an iPhone), with `k` CSS pixels to a canvas pixel:

- Normally the world's width fills the stage (`k = stageW / worldW`); the canvas has as many rows as the height
  allows, and the rows above and below the world are scenery. The world is centred in those rows.
- A stage too short for that (Safari's bars leave as little as 348 × 323) fits by height instead and the canvas
  grows **wider** than the world; the extra columns at the sides carry the scenery, never paper.
- Canvas rows round up, CSS sizes are exact (never rounded), and the canvas is re-laid-out whenever the stage's
  size changes, checked every animation frame after it starts. The canvas is repainted immediately.
- The canvas covers the stage edge to edge; a fractional CSS size may overshoot the bottom or sides by less than
  one canvas pixel. If you pass your own `parent`, give that stage `overflow: hidden`, or the overshoot can show
  as a scrollbar or a line at the edge.

`bands(s, stage)` is called on every drawn frame, before the world is copied in:

- `s` is a drawing surface with all of section 3's methods, in **stage pixels**: `(0, 0)` is the canvas's top
  left and `s.width`/`s.height` are the canvas's size. It has its own origin and clip. The surface persists
  between frames, so `bands` must clear it (or paint every pixel it owns) on every call, or what it drew last
  frame remains as a ghost wherever this frame paints nothing.
- `stage` is `{w, h, k, x, y, worldW, worldH}`: the canvas's size, CSS pixels a canvas pixel, where the world
  sits in the canvas, and the world's size. The object is reused between frames.
- Anything the world draws covers what `bands` painted in the world's rect, so a HUD in `bands` goes in the
  bands. Palette effects (`game.fade`, `game.flash`, `game.shake`) apply to the whole canvas.

The world itself is unchanged: `game.g` draws into a `game.width` × `game.height` buffer and all hit tests stay
in world pixels. With fill on:

- `game.stage` is `{w, h, k, x, y}` (the canvas and the world's place in it); `game.scale` is `k`.
- `game.pointer.x` / `y` stay in **world** pixels (clamped to the world, so a tap on a band lands on the near
  edge); `game.pointer.stageX` / `stageY` give the same tap in canvas pixels.
- A press that starts in a band is **not** a world tap: `game.ok()`, the built-in dialogue box and `game.choose`
  ignore it. `game.pointer.pressed` is still true, so a game reading it directly must check `stageX`/`stageY`
  against `game.stage` (`x` to `x + width`, `y` to `y + height`). The templates' `worldTap()` is that check.
- Bands are scenery, never paper: the world's own sky, ceiling, walls or floor, and the scoreboard if the game has one
  (`sdk/UI.md` 13.5). A game whose world must stay at whole pixels uses a drawn frame instead (UI.md 13).

With fill off (the default) nothing changes: the world is scaled to fit with even pixels and paper around it.
`LoGame.fillLayout(stageW, stageH, worldW, worldH)` returns `{w, h, k, x, y}` for the fill case and
`LoGame.containLayout(stageW, stageH, worldW, worldH, dpr)` returns `{w, h, k}` for the old one, so a game can
reason about its canvas without a browser. `registry/apps/lost-deck/src/60-game.js` (`paintBands`) is the
worked example.

## 3. Drawing: `g`

All positions are in screen pixels. Numbers are rounded.

```js
g.clear(tone)                         // fill the screen (default PAPER)
g.rect(x, y, w, h, tone)              // filled rectangle
g.frame(x, y, w, h, tone)             // 1-pixel outline
g.pixel(x, y, tone)
g.line(x0, y0, x1, y1, tone)
g.circle(cx, cy, r, tone, fill)       // fill: true for a disc
g.dither(x, y, w, h, tone, level)     // level 0-4: 2 is a checkerboard, for shading
g.sprite(s, x, y, { flip, flipY, color, map })
                                      // color: paint every pixel one tone (silhouettes, hit flashes)
                                      // map: [a,b,c,d] swaps tones 0-3
g.text(str, x, y, { color, align, width, shadow })  // returns the height drawn
                                      // align "center"/"right": around x, or inside width if given
                                      // width: wraps lines (Chinese wraps by character)
g.measure(str)                        // width in pixels
g.wrap(str, width)                    // -> array of lines
g.lineHeight                          // 14 with the default 12-pixel font
g.window(x, y, w, h, { thin })        // the standard box: paper inside, ink border
g.arrow(x, y, "right" | "down", tone) // small triangle, for menus
g.origin(x, y)                        // shift everything drawn after this; g.origin(0, 0) to reset
g.clip(x, y, w, h)                    // only draw inside; g.clip() to reset
g.get(x, y)                           // tone at a pixel, or null
```

Text uses lopix12, a 12-pixel bitmap font (derived from Fusion Pixel Font,
SIL OFL 1.1). The tool copies in only the characters your app's text contains,
plus all of ASCII, so a typical game carries a few hundred glyphs (10-20 KB).
**Run the tool again whenever you add new text**, or new characters fall back to
the phone's own font, which is blurrier. `LoGame.create({ font: { system: true } })`
forces the phone's font. About 13 Chinese characters fit across 160 pixels.

## 4. Sprites and maps

```js
var hero = LoGame.sprite([      // any size; every row the same length
  "..0000..",                   // 0 ink, 1 dark, 2 mid, 3 paper, . clear
  ".011110.",
  "..0110..",
]);
var ART = LoGame.sprites({ hero: [...], tree: [...] });   // many at once

var map = LoGame.tilemap({
  size: 8,                                     // tile size in pixels
  tiles: { ".": ART.grass, "#": ART.wall },    // one character per tile
  solid: "#",                                  // characters you cannot walk through
  map: ["#####", "#...#", "#####"]
});
map.draw(g, camX, camY)       // draws only what is on screen
map.get(tx, ty)               // character at a tile, null outside
map.set(tx, ty, ch)
map.solid(tx, ty)             // true for solid tiles and outside the map
map.find("D")                 // -> [{x, y}] every tile with that character
map.at(px, py)                // pixel position -> tile {x, y}
map.width, map.height         // in pixels

var cam = LoGame.camera(px, py, viewW, viewH, map.width, map.height)  // -> {x, y}, keeps px,py centred
```

Animate by picking a frame from the clock: `frames[Math.floor(game.time * 6) % frames.length]`.

## 5. Scenes

```js
game.scene("battle", {
  enter: function (args) {},   // when the scene starts
  update: function (dt) {},    // 60 times a second, dt = 1/60
  draw: function (g) {},       // once per screen refresh
  exit: function () {}
});
game.start("title");                       // first scene
game.go("battle", args)                    // switch scenes with a fade; returns a Promise
game.go("battle", args, { fade: false })
game.go("battle", args, { to: g.INK })     // fade through black instead of paper
```

Overlays sit on top of the current scene. Only the top one updates; all of them draw.

```js
game.push(sceneOrName, args)  // -> Promise of whatever game.pop(value) passes
game.pop(value)
game.top()                    // the scene that is updating now
```

`game.go` clears timers and tweens. Promises from `game.wait` that are pending at
that moment never resolve, so don't wait across a scene change.

**◂ and HOME** (runtime 1.9.0, SPEC.md 6.10, UI.md 8.1). Every scene's `enter` says what the runtime's ◂ does there:
nothing on the title (◂ closes the app), the title on every other screen, and the pause menu during play that is not
saved yet, which also holds HOME:

```js
var backFn = null;
function onBack() { if (backFn) backFn(); }
function leave(fn, guardText) {            // fn: what ◂ does on this screen, null on the title
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;   // older runtimes
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn || null;
  PAD.guard(guardText || null);
}
function toTitle() { game.go("title"); }
function playing() { leave(function () { game.push("pause"); }, "This level would start over"); }
game.scene("title", { enter: function () { leave(null); }, ... });
game.scene("levels", { enter: function () { leave(toTitle); }, ... });
game.scene("play", { enter: playing, ... });
game.scene("pause", {                      // pushed over play: play's enter does not run again on resume
  enter: function () { leave(toTitle, "This level would start over"); },
  exit: playing, ...
});
game.scene("results", { enter: function () { leave(toTitle); }, ... });   // saved: no guard
```

`PAD.guard` only says what is on now: every `leave` call sets it, `null` where nothing is lost (results, lists).

## 6. Input

```js
game.btn("left")        // held now
game.pressed("a")       // went down this frame (never missed, even a very quick tap)
game.released("a")
game.repeat("down")     // on press, then every 0.09 s after 0.32 s held: for menus
game.dir()              // {x, y}: -1, 0 or 1 from the D-pad, with repeat
game.ok()               // A, START or a tap inside the world (a band tap with fill does not count)
game.pointer            // {x, y, down, pressed, released} in screen pixels
```

Buttons: `up down left right a b start select`. On Lo-PDA they come from the chin
(set `"buttons": true` in the manifest). The keyboard works too: arrows, X = A,
Z = B, Enter = START, Shift = SELECT. Say on your first screen which button does what.

## 7. Dialogue and menus

Both pause the scene underneath and return Promises, so a story reads top to bottom:

```js
async function talkToCat() {
  await game.say(["喵。", "一只橘猫看着你。"], { name: "猫" });
  var i = await game.choose(["摸摸它", "走开"]);
  if (i === 0) await game.say("它呼噜呼噜。");
}
```

- `game.say(text or [pages], { name, top, lines, speed, blip })` types the text out.
  A or a tap shows the whole page, then turns it. Long text pages itself.
  `name` puts a name tag on the box, `top: true` moves the box to the top,
  `speed` is characters per second (40), `blip: false` turns off the typing sound.
- `game.choose(items, { title, x, y, width, index, cancel })` resolves with the
  chosen index, or -1 when the player presses B (`cancel: false` disables that).

Set a `busy` flag of your own while a script runs, so a held D-pad doesn't walk
the hero between two lines.

`game.choose` is for menus inside the game (a shop, a pause, a reply). The game's
first screen is a title, not a `choose` list: a cover picture of the game's world
with the menu as big words over it, drawn by `sdk/lo-title.js` (`sdk/LO-TITLE.md`,
`sdk/UI.md` 11.1). `registry/apps/paper-tower` mounts it beside a lo-game play
screen.

### 7.1 Two languages

Lo-PDA runs in Chinese or English. Bilingual games are recommended, not required.
Write each piece of text once with both languages and let `game.t` pick:

```js
var T = game.t;
await game.say([T({ zh: "喵。", en: "Mew." }), T({ zh: "一只橘猫看着你。", en: "A ginger cat watches you." })],
               { name: T({ zh: "猫", en: "Cat" }) });
var i = await game.choose([T({ zh: "摸摸它", en: "Pet it" }), T({ zh: "走开", en: "Leave" })]);
g.text(T({ zh: "分 {n}", en: "PTS {n}" }, { n: score }), 4, 2);   // {name} is filled from the second argument
```

- `game.t(text, vars)`: `text` is `{zh, en}` or a plain string (passed through).
  It picks `PAD.lang`; on runtimes that don't set it, the `lang` you gave `create`;
  when an entry is missing, whichever language is there.
- `game.lang` is the language in use, `"zh"` or `"en"`. It does not change while the
  game runs; switching language in Settings starts the game again.
- `LoGame.t(text, vars)` does the same outside a game (it uses `PAD.lang`, else `zh`).
- English takes more room than Chinese: about 26 letters fit across 160 pixels.
  Keep it terse, and look at both languages before you publish.
- The font block holds the glyphs of both languages, since both are in your source.
- Add `"i18n": {"en": {"name": "...", "description": "..."}}` to the manifest so the
  store shows your game in the player's language.

## 8. Time, motion, effects

```js
game.time, game.frame                 // seconds and frames since start
game.after(sec, fn)                   // -> cancel function
game.every(sec, fn)                   // -> cancel function
await game.wait(sec)
await game.tween(obj, { x: 40 }, 0.3, "out")   // eases: linear, in, out, inOut
await game.fade("out" | "in", sec, tone)
game.flash(sec)                       // invert the screen briefly: hits, pickups
game.shake(pixels, sec)
```

## 9. Sound and saving

```js
game.sfx("hit")      // tap tick move ok err hit miss coin win lose
game.sfx({ wave: "noise", from: 900, to: 120, ms: 180, attack: 5, decay: 175, vol: 0.8 })  // your own (1.3.0)
/* effects that repeat (pickups, hits, steps) must stay soft at the loudest volume: prefer triangle or noise
   to a square above about 1 kHz; see sdk/UI.md section 7 */
game.music(song)                      // loop a song (1.3.0); game.music(song, { loop: false }) plays it once
game.musicStop()                      // fade it out
game.ambience("rain", 0.6)            // a background of rain at level 0-1 (1.4.0); game.ambience(null) fades it out
game.save("slot1", { hp: 30, x: 4 })  // any JSON value, up to 256 KB per app
var v = await game.load("slot1")      // null when nothing was saved
game.remove("slot1")
```

Sounds, music and ambience follow the player's volume and mute settings, stop when the game closes and
hold while the phone is locked. A song is an object of MML strings, one per channel:

```js
var song = { bpm: 96,
  p1:    "@1 v11 o4 l8 a4 >c d c4< a4 | g a g f d4. r",   // pulse wave: the tune
  p2:    "@0 v7  o3 l8 [r f a >c< r a >c< a]2",            // pulse wave: the chords
  tri:   "v12 o2 l4 f >c f c< d a >d< a",                  // triangle: the bass
  noise: "l8 [v5 x r v3 x x v6 X4 v3 x r]2" };             // noise: x short, X long
```

The MML, the sound fields and the rules are in SPEC.md section 6.3. Keep a long score in its own
file under `src/` (section 11 of SPEC.md); `registry/apps/paper-tower/src/music.js` is the worked example.
`game.music` asked for before the player has touched the screen waits and starts on the first tap or key.
On runtimes before 0.11.0 there is no music and no custom sounds: those calls do nothing, and named
sounds still play.

Ambience is a background the runtime makes for you: pick one of `rain`, `waves`, `waterfall`, `wind`,
`fire`, `stream` and a level from 0 to 1. Only one plays at a time; calling again fades over about a
second to the new preset or level, so a scene can make the rain heavier or lighter. It sits under the
music. Call it when a scene starts, not every frame (at most 4 calls a second). On runtimes before
0.13.0 `game.ambience` does nothing.

A sound of your own can wobble: `vibrato: { depth: 0.5, rate: 6 }` (depth in semitones, 0-2;
rate in Hz, 1-20), for a voice, a siren or a magic hum. Music must be your own, or public domain with its source named: no tunes from
other games, however short.

Save at meaningful moments (a save point, a level cleared), not every frame.

A save survives app updates and uninstall/reinstall, so keep it backward compatible: put a schema
number in the value and migrate old values on load (read, transform, validate, then save back).
`PAD.saveInfo()` tells you the schema on disk; `PAD.setSchema(n)` records the one this build writes.
If the save is newer than the game, do not overwrite it. Catch a rejected `game.load` and tell the
player; do not start a new game over a damaged save. SPEC.md section 8 has the full rule.

## 10. Helpers

```js
LoGame.clamp(v, min, max)
LoGame.lerp(a, b, t)
LoGame.approach(v, target, step)
var r = LoGame.rng(seed)    // r.next() 0..1, r.int(a, b), r.pick(array), r.chance(p)
```

## 11. Rules that still apply

Everything in `SPEC.md` holds: one HTML file up to 512 KB with the framework
included (it is about 33 KB), no network, no `eval`, no emoji, short text in Chinese,
English or (recommended) both, and a first screen that says how to play.
