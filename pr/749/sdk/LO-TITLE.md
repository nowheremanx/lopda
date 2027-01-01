# lo-title: the shared title screen

`sdk/lo-title.js` (MIT) draws an app's first screen the same way in every app: the cover picture covers the whole
screen edge to edge, and the menu stands in front of it as bare words. The chosen item is big, painted like a sign
(a paper-to-mid gradient, an ink outline and a drop shadow); the items before and after it are small and dim. Up and
Down roll the menu (it stops at the ends), A or START picks; on touch, a tap on the big word picks, a tap on a small
word rolls to it, and a finger dragged up or down turns it. A list has no roll: up and down move the cursor at once,
a tap on a row chooses it and a tap on the chosen row picks. An ink bar at the bottom holds one live line and the keys.
There are no detail lines under the items: what an item needs to say goes on the bar.

Three options give the screen a different look: `theme` flips it to light paper with ink letters, `base` decides what
stands behind the menu (a fog, a fog that starts lower, a solid band, a framed plate, or nothing), and `menu: "list"`
shows every item at once with a cursor instead of the rolling drum. The defaults are the fog title, unchanged.

Use it for the title of a game or a story (two to five items). Long lists, round pickers and shops are not this menu.

## Put it in an app

1. Keep an empty block before your own scripts, and run the bundler:

   ```html
   <script data-lo-title="0.3.2"></script>
   ```

   `node tools/bundle-app.mjs registry/apps/<id>` fills it with the released copy (stripped of comments and spare whitespace) and writes a `data-lo-font` block
   with the lopix12 glyphs your app uses (one block feeds both lo-game and lo-title when an app has the two; it
   goes after whichever framework block comes later in the file). The checker accepts only unmodified released
   copies (`sdk/lo-title.versions.json`).

2. Give it a canvas sized by your CSS (the whole screen, or what is left under a top bar), and your picture as
   tone indices:

   ```js
   var menu = LoTitle.mount(document.getElementById("title"), {
     art: { w: 156, h: 156, px: tones },        // Uint8Array, 0 paper, 1 mid, 2 dark, 3 ink, row by row
     title: { text: "矿工老张", sub: "钩金子", x: 17, y: 6, w: 86 },
     items: [
       { label: "继续", status: "第 3 关 · $1,200" },
       { label: "随机关", locked: true, reason: "通关 30 关后开放" },
       { label: "玩法" }
     ],
     index: 0,
     note: "最高 第 5 关",
     hint: "选 · A 确定",
     onMove: function (i) { PAD.sfx("move"); },
     onPick: function (i) { /* open item i */ },
     onLocked: function (i) { PAD.sfx("err"); }
   });
   PAD.on("press", function (b) { if (onTitle) menu.press(b); });
   ```

   `menu.box(i)` is where a tap reaches item `i` on the last frame, `{x, y, w, h}` in CSS pixels of the canvas, or null (a
   drum shows only the chosen item and its neighbours): a test taps the middle of it instead of guessing a row.
   `menu.set({items, index, note})` changes the text later (say, once the save is read); `menu.index()` is the chosen
   item. A canvas that leaves the page is forgotten on the next resize.
   `menu.destroy()` is for a screen you leave on purpose (play, a shop, a pause): it removes the window resize and
   canvas pointer listeners and cancels the queued frame, so the closed menu and its picture are not kept alive.
   `LoTitle.fontData()` (0.3.1+) returns the lopix12 data the font block handed in, `{cell, line, glyphs}`, or null: an app
   that draws its own canvas screens (registry/apps/kana-cards, `src/learn-ui.js`) uses the same letters without a second copy.

## The options

| option | what it is |
| --- | --- |
| `art` | the picture, `{w, h, px, paint?, fps?}`. `px` is a `Uint8Array` of tone indices. Leave the app's name out of it when you pass `title`. |
| `paint(px, t)` | optional `art` function called before each picture redraw, with the same `px` array and seconds since mounting. It must only write tone indices 0-3 into `px`, must not resize it, and should stay cheap. |
| `fps` | optional `art` frame-rate cap for `paint` and picture redraws (default 30; 10–15 is enough for most scenes, like rain or stars). Menu motion still updates on every animation frame. |
| `title` | optional `{text, sub?, x?, y?, w?, scale?}`: the name painted into the sky, three LCD pixels a font pixel (fewer when it is wider than `w`), and `sub` under it at half that size. `scale` is 1 to 6 and replaces the 3. `x`, `y`, `w` are in picture pixels; without `x` the name is centred. |
| `items` | `[{label, status?, locked?, reason?}]`. `status` is the bar's line while that item is chosen (a run's level and cash). A `locked` item is a tone darker with a padlock; picking it shakes the word, shows `reason` on the bar for 1.5 s and calls `onLocked`, never `onPick`. |
| `index` | the chosen item at first. |
| `note` | the bar's line while the chosen item has no `status` (a record, a save warning). |
| `hint` | the keys, drawn after the up and down arrows this file draws (so leave the arrows out of the text). |
| `layout` | `"full"` (default: the picture covers the screen edge to edge, the menu over it) or `"card"`: the picture as a card with an ink frame on paper, in the biggest whole-pixel size that leaves room for the menu under it; nothing covers the picture, and `base`, `focus`, `calm` and `frame` do not apply. |
| `theme` | `"dark"` (default) or `"light"`: dark letters on a light ground. A light title flips every tone this file paints (the fog lightens instead of darkening, the bar is paper, the letters are ink); the cover's own pixels keep their tones. |
| `base` | what stands behind the menu: `"fog"` (default), `"short"` (the same fog, but it starts just above the menu so the picture stays clear down to there), `"band"` (a solid band with a double rule at its top edge), `"plate"` (a framed panel behind the menu only, the picture around it), or `"none"` (nothing, so the small words get the big word's outline). Anything else is `"fog"`. |
| `menu` | `"buttons"`: the usual partner of `"card"`. One or two items stand as boxes side by side (the chosen one ink with paper letters); more than two make one row that turns, the chosen button in the middle and its neighbours faint at the sides with arrows, so the menu never takes more than a row from the picture. Left and right choose (up and down still work), and the key line shows left / right arrows. The row rolls from one button to the next and follows a finger dragged sideways; `roll: false` makes it jump instead. Since 0.3.2 no word is left out for want of room: a word longer than the usual box gets a wider one (of two buttons, the long one takes room from the short one), and a neighbour too long for its side is cut short with three dots. Short labels still read best: about 5 Chinese characters or 11 letters keep the usual box on the smallest screen. Or `"drum"` (default: one big word that rolls) or `"list"` (every item at once, the chosen one big with a cursor beside it; up and down move at once). |
| `maxScale` | optional: the largest size of the big word, in LCD pixels a font pixel (3 without it). |
| `calm` | optional: the picture row from which the menu may cover it (default two thirds down). |
| `focus` | optional: the picture row holding the subject; short screens: set focus to your subject's row. |
| `frame` | optional `{x, y, w, h}` in picture pixels: a box the picture keeps for the menu (an empty frame, a sign, a dark panel). The menu stands in its middle at the biggest size that fits it, a `plate` fills it exactly, and on a short screen the picture is lifted until the box clears the bar (then `focus` is not used). |
| `onMove(i)`, `onPick(i)`, `onLocked(i)` | item `i` became the chosen one; was picked; was picked but is locked. Play the sounds here. |

## Choosing a look

- Most apps: `layout: "card", menu: "buttons"`. A framed picture on paper with a few buttons under it is light and
  calm, and the picture is seen whole (gomoku, klotski, lao-zhang and most of the store use it).
- `"full"` for a cover whose mood is the whole screen (a night, a storm, a deep space: lost-deck, rain-station,
  zhenyao-tower). Then:
- Dark covers go with `theme: "dark"` and `"fog"`, `"short"` or `"plate"`; light covers go with `theme: "light"` and
  `"band"` or `"none"`.
- `"plate"` when the picture's bottom is busy (a crowd, a texture) and the words need their own ground: the panel
  gives them one without hiding the whole lower third.
- `"short"` keeps more of the picture than the fog does, and `"none"` keeps all of it: only use `"none"` on a calm
  lower third, or the small words fight the picture.
- `menu: "list"` when the items are three to five, or when the cover is light and the drum's big word would not read;
  `"drum"` for two or three items on a dark ground.

## The layout

- The picture is as wide as the screen in whole device pixels a picture pixel (cropped evenly at the sides), so it
  never wobbles; on a screen taller than the picture, dark ground goes on under it.
- The fog (the default `base`) starts a little above the calm row and is near ink behind the menu, so the words read
  on any picture. `"short"` starts it just above the menu, `"band"` puts a solid strip under the picture, `"plate"`
  a framed panel behind the menu, and `"none"` nothing at all.
  Draw the picture with its lower third calm (ground, water, a floor) and keep the name and the subject in the upper
  two thirds. The menu stands between the calm row and the bar when there is room, else it hangs off the bar.
- On a short screen, `art.focus` can keep a subject in view: when that picture row would fall below the fog, the
  picture is cropped from the top so the row sits about four picture pixels above the fog. This moves the picture
  and its ground, but not the title text.
- The big word is as large as fits the width while the menu keeps off the picture's upper 40 percent (a list's upper 32 percent); `maxScale`
  caps it at 3 LCD pixels a font pixel unless the app asks for another size. A list fits the same way, its whole
  block (every row, the cursor and the widest word) inside the screen.
- Every pixel is one of the four tones, written with `putImageData` (no `drawImage`, UI.md section 13.11). With a still
  cover frames run only while something moves; with `paint`, the picture keeps animating while the canvas is on the
  page. Animated frames pause while the page is hidden and stop on `destroy()`.

## An animated cover

Keep a base copy and redraw into the provided array on every call. This example adds four falling mid-tone rain streaks:

```js
var base = new Uint8Array(tones);
var art = { w: 156, h: 156, px: new Uint8Array(base), fps: 20 };
art.paint = function (px, t) {
  px.set(base);
  for (var i = 0; i < 4; i++) {
    var x = 18 + i * 37, y = Math.floor((t * 24 + i * 31) % art.h);
    for (var j = 0; j < 5 && y + j < art.h; j++) px[(y + j) * art.w + x] = 1;
  }
};
```

`paint` may change pixels but must not replace or resize the provided array. Keep it cheap: it runs repeatedly, and
the resulting picture is redrawn with the same fog, dust, title and menu as a still cover.

`registry/apps/lao-zhang` is the example.
