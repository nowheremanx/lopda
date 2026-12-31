# Lo-PDA app UI: rules that make a small screen work

Read this before laying out any app screen. The rules are concrete on purpose: follow them as written and
the app will be usable on every phone the handheld runs on.

An app has two kinds of screen, and this file has rules for both:

| Kind | What it is | How it is built | Sections |
|---|---|---|---|
| **HTML screen** | a tool, a form, a list, anything with text the player types or text of any length (a word, a note, help) | the skeleton of section 2, the system font | 2-8 |
| **Canvas screen** | a game or a story: its title, play, pause, shop and result screens | one canvas over the whole stage, the pixel font: `sdk/lo-game.js` with `fill: true`, titles with `sdk/lo-title.js` | 11, 13 |

Sections 1, 3, 4, 7, 9, 10 and 12 apply to both. Draw a screen on the canvas only when every word on it is known
ahead (the bundler embeds only the glyphs the app uses), and keep any screen a player reads at length or types into in
HTML: a screen reader cannot read a canvas.

## 1. Know the screen you get

The app fills the handheld's LCD, an iframe. Measured in the runtime (CSS pixels):

| Phone | Without the chin pad | With `"buttons": true` |
|---|---|---|
| iPhone SE (375×667) | 331 × 473 | **331 × 359** |
| iPhone 14/15/16 (390×844) | 346 × 650 | 346 × 518 |
| iPhone Pro Max (430×932) | 386 × 738 | 386 × 606 |

- **The chin pad costs about 120 px of height**, a fifth of the screen. Set `"buttons": true` only when the
  app needs the pad: games, and apps whose main way of working is moving a cursor. An app driven by taps
  (a form, a list you tap, a tool with on-screen buttons) must leave it out and use the space.
  A one-thumb game leaves it out too, and says `"keys": true` so that a keyboard, a controller or a remote plays it (SPEC.md section 4).
  Local scripts in the Scripts app follow the same rule without a manifest: their runner shows the pad only when
  the code reads `PAD.isDown`, `PAD.on("press")`, `PAD.on("release")` or `PAD.BUTTONS`.
- Design for **331 × 359** (the smallest) and check at **386 × 738** (the largest). Nothing may be cut off at
  the smallest size, and nothing may look lost at the largest.
- In a Safari tab (not the home-screen app) the browser's bars leave less: as little as **348 × 323** with the pad.
  A canvas screen covers that too (section 13); an HTML screen scrolls its `main`.

## 2. One layout skeleton

Every HTML screen is a column of three parts: a fixed header, **one** content area that takes all the space left
and scrolls if it must, and an optional fixed footer.

```html
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #a3ad7e; color: #1f2a14; font-family: monospace; }
  body { display: flex; flex-direction: column; }
  header { flex: none; }
  main { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }  /* min-height: 0 is required */
  footer { flex: none; }
</style>
<body><header>...</header><main>...</main><footer>...</footer></body>
```

- `min-height: 0` on the scrolling child is not optional. Without it a flex child grows to fit its content,
  never scrolls, and the bottom is cut off by `overflow: hidden` on the body.
- **At most one scrolling area per screen**, and it is the main one. Never put a small scrolling box inside
  a page of fixed controls: the player can only scroll inside that small box, which feels broken.
- Keep header and footer short (one or two lines each). If controls do not fit beside the content, the
  content is the scrolling `main` and the controls go in it too, or on a separate screen.
- No horizontal scrolling, ever. Long words and numbers wrap: `overflow-wrap: anywhere` on text that can be long.

## 3. Touch targets

- Every tappable thing is **at least 44 px tall** and as wide as it can be (a list row is the full width).
  Apple's guidelines ask for 44 × 44 points; anything smaller is missed by thumbs.
- At least 8 px between separate targets.
- A tap does one thing, on `pointerup` or `click`, not both. Use `touch-action: manipulation` on tappable
  things (the runtime already sets it) so a double tap does not zoom.
- A long press must not select text or open the iPhone's callout. An app whose screen is a canvas, or whose
  keys are drawn rather than typed, sets `html, body, canvas { -webkit-user-select: none; user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }` (lo-game and lo-learn set it for you).
  Keep text the player may copy (a note, a result to share) selectable.

## 4. Text and the four tones

Contrast of the four tones against each other (WCAG contrast ratio):

| Text on background | Ratio | Use it for |
|---|---|---|
| ink `#1f2a14` on paper `#a3ad7e` | 6.3 | **all normal text** |
| paper on ink | 6.3 | inverted text: the selected row, primary buttons |
| ink on mid `#7d8a58` | 4.0 | text on a mid panel, at 14 px or more |
| dark `#4a5a32` on paper | 3.2 | secondary text only, 14 px or more (hints, units) |
| anything with mid on paper, or ink on dark | 1.6 – 2.0 | **never text**; only lines, fills, shadows |

- Sizes: body text **15 px** or more (Chinese needs it more than Latin), secondary text 13 px or more, nothing
  under 12 px.
- Text inputs: **font-size 16 px or more**. Smaller makes iPhone Safari zoom the page when the field gets focus.
  Style the placeholder too (`::placeholder { color: #4a5a32 }`); the browser's default light gray reads as white on paper.
- Short labels, like an old device: "存档", "SAVE", not sentences.

## 5. The cursor (apps with `"buttons": true`)

- One thing is selected at all times, drawn **inverted** (ink background, paper text). Never only an outline
  or a small arrow: those vanish on a bright screen.
- Up and Down move the selection; it wraps or stops at the ends, the same in every list of the app.
- When the buttons sit in more than one row, treat them as a grid, not one long list: Left and Right move along
  the row, Up and Down move between rows (same column, clamped when the last row is shorter). A button that spans
  the full width is its own row. Never make every arrow walk a two-column grid one item at a time in reading order:
  Down then visibly goes Right, and choices in the lower row look unreachable.
- When the selection moves, keep it on screen: `el.scrollIntoView({ block: "nearest" })`.
- A confirms, B goes back or cancels (SPEC section 4). The pad and touch do the same things: tapping a row
  selects it and acts, like A.
- Left and Right do one clear thing on the whole screen or nothing. Do not make them change a value on some
  rows and jump between sections on others.
- START and SELECT only when there is a natural job (a menu, the next group); unused keys are fine.

## 6. Say what the keys do

- A one-line footer lists only the keys that work **on this screen**, in this order: arrows, A, B, then
  START and SELECT. `↑↓ 选　A 播放　B 返回`.
- Change the footer when the screen changes. A hint for a key that does nothing here is a bug.
- A canvas screen has no footer under the play: the title's bar names the keys (`lo-title`'s `hint`), and play teaches
  them once, when a level opens or a key first matters (section 13.8). A pause or result screen may end with one key line
  drawn in the scene.

## 7. Feedback

- Every action gives two answers: a sound (`PAD.sfx`) and a visible change. A failed action plays `err` and
  says why in a few words.
- **A sound that repeats must not sting.** The handheld's speaker is small and bright, and its loudest volume
  is set well above comfortable. A pickup, a step, a hit or a menu blip is heard hundreds of times; it has to
  stay soft at that volume. The worst offender is a square wave that climbs above about 1 kHz.
- For bright sounds prefer `"triangle"` or `"noise"` to `"square"`, keep the top note under about 1.2 kHz, use
  an `attack` of 3 ms or more, and let `decay` fade to the end instead of cutting off. Lower `vol` before you
  shorten the sound: a short piercing click is worse than a slightly longer soft one. The ten named sounds are
  already balanced; use one of them when it fits.
- Test on the phone's own speaker at the loudest volume, never only in headphones, and play the effect twenty
  times in a row. If it makes you flinch, it will make the player flinch.
- Anything that takes longer than about half a second shows it is working ("…", a counter, an animation)
  and ignores repeated presses until it is done.
- Disabled controls look disabled (dark text, or a dashed border) and play `err` when pressed.

## 8. Lists, dialogs, screens

- A list of more than about 8 items scrolls in `main` (section 2), with the cursor kept in view.
- Group long lists with small headings (secondary text), not boxes inside boxes.
- A confirmation is a small in-app panel with two choices, the safe one selected first. Never `alert`/`confirm`.
- Prefer a new screen to a crowded one. Two simple screens beat one screen with ten controls.

### 8.1 ◂ and HOME: two levels (SPEC.md 6.10, decisions.md 91)

Above the app the runtime draws ◂, and under the screen sits HOME. Every app with more than one screen does this:

- **The main screen** is the one the app opens on: a game's title, a tool's first page. There the app does not listen to
  `PAD.on("back")`, so ◂ closes the app.
- **Any other screen** (a list, a page, a dialog, a result, settings, help): ◂ goes **straight back to the main screen**,
  closing whatever is open on the way. Never one step at a time: that is B's job. Listen on every screen but the main
  one, stop listening on the main one.
- **Play that would be lost** (a level, a round, a match that is not saved yet): call `PAD.guard("one line")` for as long
  as it lasts, so a tap on HOME says what would be lost (since runtime 1.22.17 HOME is held anyway, but for apps with `"quickExit"`), and make ◂ open the game's own pause menu; ◂ again from that menu goes to the main
  screen. A game without a pause menu stops listening during such play instead: the runtime then wants ◂ held like
  HOME. Play that saves every step has no guard: ◂ goes to the main screen at once.
- **Do not drop a key**: B, the app's own buttons and the title's items keep working. Older runtimes have no
  `PAD.guard`; check `typeof PAD.guard === "function"` and change nothing there.
- A learning app uses `LoLearn.leave` (LO-LEARN.md): its course map is the main screen, and a lesson asks first.

## 9. Tilt and the microphone (SPEC.md 6.4)

- They are another way to play. Every screen also works with keys or touch, and the first screen says how to switch
  (`倾斜机身，或用方向键`).
- A tilt app offers a recentre action (`PAD.motion.zero()`), on a key the footer names (START or SELECT) or a button,
  and starts with "the way you hold it now is level". Never ask the player to lay the phone flat: nobody plays that way.
  An app that is meant to be used lying flat (a compass, a level) may say so and guide the player with `flat` (runtime 0.35.0+).
- Show that tilt is live (the ball moves, a small level mark) and what happens when it is not: `"denied"` or `"none"`
  quietly falls back to keys, with one line saying so.
- Turn the microphone on only while the app listens for something (a candle to blow out), and off as soon as it is
  done: while it is on the phone's silent switch does nothing. Say what to do ("对着话筒吹"), and give a key that does
  the same (hold A to blow).

## 10. The camera (SPEC.md 6.6)

- Ask for a photo when the player chooses to (a "拍一张" button or key), never on start: every `snap()` covers the app
  with the runtime's viewfinder.
- Show the picture the player took, as it is, before using it, with two choices: use it (A) and take it again (B, which
  calls `snap()` once more). People blink.
- `null` is normal (cancelled, no camera, refused): go back to where the player was, with one line at most, and keep a way
  to play without a photo (a drawn face, a built-in picture).
- Draw the picture with the four tones at whole-pixel scale (`image-rendering: pixelated`), never smoothed.

## 11. Art: retro, not ugly

Four tones and big pixels are the charm, not an excuse. The models to copy are LostDeck (`lost-deck`), Paper Tower
(`paper-tower`) and Foothill (`shanjiao-diner`): open them in `sdk/dev.html` before you draw.

1. **A title screen for every game and story**: a pixel illustration of the app's world plus its name, not a line of
   text over a menu. The gallery (`gallery/`) uses it as the app's cover, so draw it once and draw it well. A tool
   (a calculator, a dictionary card) opens straight on the tool instead (rule 6); its name and a small drawing can sit
   in the header. Draw the title with `sdk/lo-title.js` (`LO-TITLE.md`): the fog title, the picture edge to edge
   with the menu as bare words in a fog over its calm lower third, one layout for every app, so the store and the
   gallery read as one family. The picture may move: an app whose title already animates (`lost-deck`) keeps its
   animation and only takes the drum menu. Never a picture with a few boxed text buttons beside or under it. A tool whose first moment is a
   permission (the microphone, the camera) may open on its cover with one button that starts it (`string-tuner`).
2. **Dither only large gradients**: a sky, a shadow, a fade to dark, at most a third of the screen. Under text and
   buttons the tone is always flat. A whole screen of grain reads as noise on a phone, not as "retro".
3. **Small text is ink on paper, or paper on ink**: never mid on anything, never dark on mid (section 4). If the scene
   behind a line is busy, put the line on a flat paper or ink band.
4. **Show the game, not a list of buttons**: a game screen is sprites and a scene (the mole, the board, the crate), with
   text only for what a picture cannot say. A row of text buttons standing in for the play is a prototype, not an app.
5. **A pixel font and few sizes**: games draw text in lopix12 (`sdk/lo-game.js` embeds the glyphs the app uses,
   `LO-GAME.md`); plain HTML screens keep the one font of section 2's skeleton. Use the sizes of section 4 (body,
   secondary, and a title if the screen has one) and no others: three sizes at most on one screen.
6. **One thing per screen**: the first screen shows the game or the tool, not a page of instructions. Teach in one line
   at the moment it matters (a hint the first time, the key legend of section 6), and put the rest behind a help key. Listen to `PAD.on("help")` as well, so the runtime's ⋯ menu opens the same help
   screen (SPEC.md 6.9). What is not pressed every round (a sound switch, settings, an export, a view option) does not need a key on the screen: hand it to the ⋯ menu
   with `PAD.menu` (SPEC.md 6.13, runtime 1.22.20; keep your own key only where `PAD.menu` is missing). A pause or an undo stays on the screen.
7. **One way back, and no lost progress**: an app with more than one screen listens to `PAD.on("back")` everywhere but
   its main screen, so the runtime's ◂ goes straight back to the main screen (section 8.1), and drops its own top-left
   back or quit cross when the runtime has it; while a lesson or a level is half done it calls `PAD.guard("...")`, so
   HOME must be held, and ◂ opens the pause menu (SPEC.md 6.10). Guard only what a sudden exit loses.

## 12. Check before you submit

1. Open the app in `sdk/dev.html` and in the runtime at the smallest size (331 × 359 with the pad, 331 × 473
   without) and the largest (386 × 738). In desktop browsers use the device toolbar.
2. Nothing is cut off; the main content is visible without scrolling at the smallest size, or it is the one
   scrolling area and scrolls all the way to its last line.
3. Tap every control with a finger-sized target; use every key the footer lists; press the keys it does not list.
4. Read every text at arm's length on a phone. If you squint, it is too small or too low in contrast.
5. A game: at every size of item 1 and at 348 × 323, no paper shows outside the world, nothing is cut, and a tap on the
   scenery does nothing (section 13).
6. Run `node tools/check-app.mjs` (it checks colors, size and the rest of SPEC.md; it cannot check layout).

## 13. A game's screens: fill the phone

A game whose world has a fixed size (a 160 × 144 mine, a board, a level) still fills the whole app screen, on every
screen of the game: title, play, pause, shop and results. A small fixed square with paper or HTML bars around it reads
as a prototype. Pick one of two ways:

- **Fill** (the default). The world keeps its size and the canvas grows around it; the extra rows or columns are
  the world's own scenery (sky, ceiling, floor, the walls of the room) with the scoreboard in them.
  With lo-game: `LoGame.create({fill: true, bands})` does items 2 to 4 for you (`LO-GAME.md` 2.1);
  `registry/apps/lost-deck` (`src/60-game.js`, `paintBands`) is the example. Without lo-game,
  `registry/apps/lao-zhang` (`src/22-hud.js`, `GM.frameLayout`) and `gomoku` do the same by hand.
- **Frame.** When the world must stay at whole pixels (a 3D window, a photo, a drawing grid) or *is* an object (a toy,
  a book page), it sits at the largest whole-pixel scale in the middle, and a canvas behind it paints a frame that
  belongs to the world: `zhenyao-tower`'s shrine (`src/frame.js`), `photo-puzzle`'s print on a page, `vector-dream`'s
  toy on a desk, `paint`'s sheets. Never a plain border, a mat of paper, or a 1 px box.

A game on lo-game that frames instead of filling is listed, with its reason, in `tests/lo-game.test.mjs` (`FRAMED`).
These rules come from making lao-zhang and the store's games fit on an iPhone.

1. **The world keeps its size and its rules.** Never stretch or reshape the playfield to fit a phone: levels, item
   positions, reach and difficulty would change with the screen. Grow the canvas around the world instead.
2. **One canvas, edge to edge.** The play screen is one `<canvas>` filling the stage, with no HTML bars around it.
   Work out the layout from the stage's size, in canvas pixels, with `k` CSS pixels to a canvas pixel:
   - Normally the world's width fills the stage's width (`k = w / worldW`). The canvas is as many rows as the height
     allows, and the rows over the world's height become scenery: sky above, bedrock or a floor below.
   - When the stage is too short for that (Safari's bars leave as little as **348 × 323**, shorter than the
     331 × 359 the handheld promises), fit by height instead and make the canvas **wider** than the world. The
     extra columns at the sides carry the world's edge on: the same sky, ground line and dirt, with no items, and
     out of the hook's or player's reach. A wide desktop window works the same way.
   - Paper (or any flat bars) beside or under the canvas is the bug this section is about.
3. **Size the canvas from the exact box, and round toward covering.** Read the stage with
   `getBoundingClientRect()`, whose sizes can be fractional on an iPhone. Set the canvas's CSS size to
   `W * k` and `H * k` without rounding: a rounded width left a one-pixel line of paper down each side in the
   home-screen app. Round the canvas's rows *up* (`Math.ceil`), so the stage cuts off part of a row rather than
   leaving a gap, and centre the canvas in a stage with `overflow: hidden`.
4. **Fit again whenever the stage changes, not only on `resize`.** On the iPhone the page can be sized after the app
   starts, with no resize event afterwards, so the game kept its first, too-small size. Compare the stage's
   `clientWidth` / `clientHeight` with the last fit on every animation frame, and fit again when they differ (it
   costs two reads a frame). Setting `canvas.height` clears the canvas, so redraw straight after a fit.
5. **The scoreboard is drawn in the scenery, not on the world.** Paint level, score, target, time and items into
   the extra sky with the app's pixel font (lopix12, at 1x and 2x). Keep it outside the world's own rows, so nothing
   in the world (a rival, a speech bubble, a label) can cover it or be covered by it. Plan the rows it needs:
   - full: a label, the number at 2x and a gauge, about 56 canvas rows;
   - slim: one line of about 18 rows, for when the screen is short.
   Check the screens where the most is on screen at once (lao-zhang: level 11, with Old Wang and his taunts).
6. **Use the leftover space for something that plays along.** On tall phones, lao-zhang's bedrock band has mine carts
   that fill as the level's cash comes in, one for the player and one for the rival. Blank bands read as unfinished.
   Keep such extras for the screen sizes that have room for them, and skip them on the smallest.
7. **Count progress within the level.** When the score runs over the whole game, a gauge of score / target opens
   nearly full on later levels. Remember the score when the level started, and count from that.
8. **Teach the keys when the level opens**, in the tip box over the world, not in a key line under it all game.
9. **A press that starts on the scenery does nothing.** With fill, lo-game clamps such a press to the world's near
   edge, so a tap on the sky would act on the top row. `game.ok()` and `game.choose` ignore it already; a game that
   reads `game.pointer` itself checks `pointer.stageX` / `stageY` against `game.stage` (the templates' `worldTap`), and
   judges a drag by where the finger went down, not where it is now.
10. **Menus, pauses and results are drawn in the canvas too**, over the world or in the bands, never an HTML overlay with
    its own borders. They follow sections 3 and 5: rows a finger can hit (about 44 CSS px; at k = 2 that is 22 canvas
    rows) and an inverted selected row.
11. **Paint with `putImageData` into ImageData only.** Put the world at its offset (`x0`, the sky's height) and each
   band at its own position. Never `drawImage` one canvas onto another (Safari swaps red and blue on that path).
   Repaint a band only when what it shows changes: build a key from its values and compare it with the last one.
12. **Test the layout as numbers, then look.** lo-game's own layout is tested once (`tests/lo-game.test.mjs`); an
    app tests what is its own: its stage covers `PHONE_STAGES` (`tests/helpers.mjs`: 331 × 359, 346 × 518, 386 × 606,
    348 × 323, 386 × 738), its bands hold no paper, and a band press does nothing (`tests/lost-deck-fill.test.mjs`).
    A game that lays out by hand also tests its arithmetic (`W * k >= w`, `H * k >= h`, less than one canvas pixel
    over). Then take screenshots at those sizes in `sdk/dev.html`, and try the app in both Safari and the home-screen
    app on an iPhone: they differ.

## Mistakes seen in this repo, and the fix

| Mistake | Fix |
|---|---|
| A test app with three big buttons and the result in a small scrolling box below them, plus a chin pad it did not need | No pad; the result is `main` and scrolls; the buttons go in the header in one row |
| A catalogue whose Left/Right changed a level on some rows and jumped sections on others | Left/Right only change the level; SELECT goes to the next group |
| A two-column button grid where every arrow moved to the next button in reading order: Down went right, and the lower rows sat below the fold | Keep the screen fixed, use 4 buttons in a 2×2 grid, and make Up/Down move a row (section 5) |
| Hints in 12 px dark text on paper | 13 px or more, or ink |
| A gem or pickup chirp on a square wave, climbing to 1.8 kHz; it stings after the tenth haul at full volume | Drop an octave, use `triangle`, keep the top note under 1.2 kHz and soften `vol` (section 7) |
| A game played in a fixed square with HTML stat bars above and below, and paper at the sides in Safari | One canvas over the whole stage: the world at full width, the scoreboard in the extra sky, wider scenery when short (section 13) |
| A canvas sized once at start, and to rounded pixels: thin paper lines down both sides on an iPhone | Fit from `getBoundingClientRect()` without rounding, rows rounded up, and fit again on any frame where the stage's size changed (section 13) |
| With fill on, a tap on the sky landed on the world's top row and picked a menu item or moved the player | Judge the press by `pointer.stageX` / `stageY`, where it went down (section 13.9) |
| A title of a picture over boxed text buttons, or "PRESS A" in a window | The fog title of `sdk/lo-title.js` (section 11.1) |
| Bands painted once, or in paper: the last frame's sprites ghosted in the sky, or a bright strip showed in a shake | Paint every band pixel on every `bands` call, in the scene's own tones (`LO-GAME.md` 2.1) |
