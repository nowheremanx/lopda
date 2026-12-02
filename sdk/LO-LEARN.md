# lo-learn: the shared learning kit

`sdk/lo-learn.js` (MIT) is the parts a teaching app on the handheld needs: the spaced review's boxes, the course's
progress, a small exercise framework, and lesson screens drawn in the four tones with the lopix12 letters. It knows
no language, no course and no kind of exercise: the app keeps its own data, registers its own exercise types and
passes the words in.

## Put it in an app

Keep two empty blocks before your own script and run the bundler:

```html
<script data-lo-learn="0.3.0"></script>
<script data-lo-title="0.3.1"></script>
```

`node tools/bundle-app.mjs registry/apps/<id>` fills both from `sdk/` and writes the `data-lo-font` block with only
the glyphs your app uses. The letters reach lo-learn through `LoTitle.fontData()`, so **lo-learn needs the lo-title
block**: an app with lo-learn and no lo-title gets no font block, and the checker warns about it. The font block still
follows the later of the lo-game and lo-title blocks, as it always has; `data-lo-learn` takes no part in that rule.
The checker accepts only unmodified released copies (`sdk/lo-learn.versions.json`).

Give it a canvas sized by your CSS, then draw a screen and present it:

```js
var ui = LoLearn.ui.create(canvas, {});      // {font} overrides LoTitle.fontData(); {big} adds a second bitmap font
ui.fit();                                    // true when the LCD grid changed (then draw again)
var targets = LoLearn.views.pick(ui, m, T);  // draws the whole screen, returns [{id, r}]
ui.present();                                // one putImageData for the frame
```

`LoLearn.ui.hit(targets, p)` turns an LCD point into a target index and `LoLearn.ui.nav(targets, cur, dir)` moves the
d-pad cursor; both read the same boxes. A target is `{id, r: {x, y, w, h}}` in LCD pixels. The screen is at least
160 x 176 LCD pixels (165 x 179 on a 331 x 359 stage at 2x), so design for that.

Views with a continue key (intro, the answer bar, done, a scene line) also return a full-screen target `anywhere`,
listed last: `hit()` returns a real key under the point and only falls back to `anywhere` when nothing else is
there, and the d-pad never lands on it. A tap just after the screen changed should not count — the second tap of a
hurried learner would skip the next question. `LoLearn.ui.guard(ms)` starts a clock and returns a function that says
whether a tap may count; call it when a screen is drawn, and ignore taps for 400 ms (the default) after that:

```js
var mayTap = LoLearn.ui.guard(400);
function draw() { targets = LoLearn.views[screen](ui, model, T); ui.present(); mayTap = LoLearn.ui.guard(400); }
PAD.on("press", function (b) { if (b !== "a") return; if (!mayTap()) return; ... });
```

At 165 x 179 the screen changes under a thumb often: a key at the foot of the screen stands `bottomGap()` off the
bottom edge (4 LCD px there, 18 on a phone), where the phone's own HOME key sits.

## The five parts

| part | what it is |
| --- | --- |
| `LoLearn.srs` | the Leitner boxes: any string key sits in box 0 (new) to 5, and comes back after 1, 2, 4, 8 or 16 days |
| `LoLearn.progress` | the lessons done (string ids), today's goal, the 14-day log and the week row |
| `LoLearn.ex` | a registry of exercise types, a seeded rng, `make` / `check` / `scored`, `shuffle` |
| `LoLearn.ui` | one canvas in the four tones: letters, wrapping, cards, keys, the answer bar and the quit box |
| `LoLearn.views` | the screens: intro, pick, match, build, done, path, scene, reply, fill |

### `srs`

The document is `{boxes: {id: [box, "YYYY-MM-DD"]}, days: {last, streak}}`. The caller passes today, so an app and
its tests run the same copy.

| call | what it does |
| --- | --- |
| `dayKey(date)` | the phone's own calendar day, `"YYYY-MM-DD"` (never the UTC one) |
| `addDays(day, n)` | local calendar arithmetic, safe across DST |
| `read(saved)` | the current shape from any save; junk entries are dropped and a box is clamped to 0-5 |
| `dueList(boxes, today, ids, newUsedToday, cap)` | `{due, fresh}`: every started key whose day has come (listed in the course or not), oldest first; a tie goes to a listed id in course order, then by id; then the never-answered ids in course order |
| `applyAnswer(entry, right, today)` | the new `[box, dueDay]`: right moves one box on, a miss goes back to box 1 |
| `streakAfter(days, today)` | the days after finishing a review today |
| `liveStreak(days, today)` | the streak still alive today (a missed day ends it) |

`CAP` is 8 new keys a day and `WAIT` is `[1, 2, 4, 8, 16]`. `ids` is the course's ids in order: a started key
the course no longer lists still comes back, so a phrase dropped from a lesson is not silently forgotten.

### `progress`

The document is `{les: [id...], goal: {day, n}, log: [day...]}`.

| call | what it does |
| --- | --- |
| `next(order, done)` | the first id in the course order not done, or `""` |
| `open(order, done, id)` | true for a done lesson or the next one |
| `finishLesson(prog, id, today)` | `{les, goal, log}`: the lesson marked once, today's goal + 1, the day logged |
| `week(log, today)` | seven booleans, oldest first |
| `readProgress(saved)` | the current shape; junk ids, days and goals are dropped |

`GOAL` is 1 and `LOG` is 14; `goalToday(goal, today)` and `logDay(log, today)` are the two pieces `finishLesson`
uses.

### `ex`

No type is built in: an app registers the ones its course needs.

```js
LoLearn.ex.register("meaning", {
  scored: true,                                             // a false type is not counted (an intro card)
  make: function (ctx, target) { return { type: "meaning", view: "pick", big: target.en, options: ..., answer: 0 }; },
  check: function (ex, i) { return { ok: i === ex.answer, answer: ex.options[ex.answer].text }; }
});
LoLearn.ex.make("meaning", ctx, {en: "Hi"});                 // the exercise object, with its type and view
LoLearn.ex.check(ex, 2);                                    // {ok, answer}: right, and what the right one was
LoLearn.ex.scored(ex);                                      // false for an intro
LoLearn.ex.shuffle(list, rng);                              // in place, through the rng
var rng = LoLearn.ex.rng(seed);                             // mulberry32: the same seed, the same lesson
```

`ctx` is yours: whatever `make` needs (the course, the items, the rng). Nothing inside lo-learn calls `Math.random`,
so a seeded rng makes a session repeatable in a test.

### `ui`

`LoLearn.ui.create(canvas, {font, big, fineFonts})` returns the surface; `fit`, `present`, `point`, `clear`, `rect`,
`frame`, `dither`, `dot`, `measure`, `lineH`, `text`, `center`, `scaleFor`, `clip`, `corners`, `button`, `choice`,
`pips`, `card`, `icon`, `flow`, `stat`, `week`, `feedback`, `column`, `dialog`, `image`, `bubble`, `wrap`,
`bottomGap`, `cover`, `flatten`, `fineMeasure`, `fineText`, `fineWrap` and (on `LoLearn.ui` itself) `hit`, `nav`,
`guard` and `READ`. Every pixel is one of the four
tones, written with `putImageData`. `font` overrides `LoTitle.fontData()`; `fineFonts` is `{latin, kana, han}`, a CSS
font-family list each, for the fine text below (defaults: `"Helvetica Neue","Arial",sans-serif` for Latin, a
Japanese face for kana, a Chinese face for Han; a kana course passes its Latin face as the Japanese one so its romaji
matches).

- `big` is a second bitmap font for some characters, in the font block's own format: `{cell: 16, glyphs: {ch:
  "width:base64"}}`, `cell` rows of bits, row by row (kana-cards passes its 16-dot kana from `src/kana16.js`). A
  character it has is used wherever it appears, so `measure` takes its width and `lineH(str, s)` is 13 dots a line,
  or the big font's cell (16) when the line holds one of its letters, times the scale. `bigCard` (and `buildTiles`'
  tiles) are laid out with it. A line with a big letter is typed in the phone's font at **any** scale, even at
  scale 1, since a 16-dot letter drawn dot by dot on a phone is unreadable; its lopix12 letters drop 2 dots, so the
  two baselines meet. A one-line key whose text holds a big letter takes kana's quarter-step scale — as large as the
  key's height allows, up to 2, 0.25 down while it does not fit, never under 1: a 16-dot kana is drawn at 1.25 on a
  28-row key, 2 on a 44-row one. Without `big`, `lineH` is `13 * s` and every screen keeps its 0.2.1 layout.

- `text(str, x, y, tone, scale, opts)` draws a line at scale 1 or more. A line at **scale 2 or more** — a card's
  big word, a big answer — is not blown up dot by dot: it is typed in the phone's own font at the device's
  resolution, thresholded at alpha 128 into one tone, and laid over the LCD picture in `present()`. One `text()`
  call is one line in that font's own spacing, centred on the box lopix12 measures for it; it may spill into a
  letter gap on each side and is scaled down only past that. The bitmaps stay for measuring, so wrapping and
  centring never change. The face follows the line's script: kana, else Han, else Latin (`fineFonts`). At scale 1
  the call has to ask: `text(str, ..., 1, {fine: true})`, unless the line holds a big letter (`opts.big`), which is
  always typed; otherwise a small line stays dots. This is the one place the four-tone rule is drawn finer than the
  LCD grid (decisions.md section 86).
- `cover(x, y, w, h)` darkens nothing by itself: it tells the fine lines already drawn that the box is about to
  cover them, so only the part under the box goes and the rest stays fine (the answer bar, the path's bands).
  `flatten(x, y, w, h)` is the other way: the fine lines inside the box become dots again, for the dimmed dialog,
  whose dim must show through the letters. Just draw; `present()` puts both together.
- `bottomGap()` is how far the keys at the foot of a screen stand off the bottom edge: 18 LCD px when `H >= 240`,
  else 4. A view that puts a continue or check key there uses it (and above, its body leaves room for it).
- `wrap(str, w, s)` -> lines no wider than `w` at scale `s`. English breaks at spaces (a word longer than the line
  breaks by letters), Chinese breaks per character, and no line starts with `，。！？、；：` or a closing bracket.
- `image(x, y, img, crop)` draws `img = {w, h, px}` (tone indices 0-3) one LCD pixel a picture pixel; `crop = {y, h}`
  takes a band and is how the scene crops a picture from the middle on a short screen.
- `bubble(r, name, lines, opts)` draws a speech box: the speaker's name on an ink strip, the lines on paper, and with
  `opts.icon` a speaker at the strip's right end. It returns the body's rect.
- `choice(r, text, st)` is a key whose text may be long: two wrapped lines at scale 1, one line at any scale.
  `st.right` marks an answer that was right: a mid face with a tick in the corner, as a wrong one is a mid face
  with a strike (after a check, an ink face for right was too heavy); `st.primary` is the ink face.

### `views`

Each draws the whole screen from a plain model `m` and the app's words `T`, and returns its targets. Common model
fields: `total` and `done` (the progress row), `phase` (`"ask"` or `"fb"`) and `fb {ok, title, line}` (the answer
bar), `focus` and `keys` (the key cursor), `dialog` (the quit box). Common `T` fields: `next`, `check`, `quitQ`,
`quitSub`, `stay`, `quit`, `start`, `hearWord`.

An exercise may carry `m.ex.look`, the parts of the kana course's screens an app keeps. Each field absent (or false)
is that screen's 0.2.1 layout, so an app that never sets `look` draws exactly what it drew before:

| field | what it does |
| --- | --- |
| `keyScale2At` | a one-line key's text goes to scale 2 from this row height up (default 36; the kana course's 28): `pick`'s grid and `match`'s board. A label holding a big-font letter (`opts.big`) ignores the threshold and takes kana's quarter-step scale instead: up to 2, 0.25 down while it does not fit, never under 1 (1.25 on a 28-row key) |
| `buildTiles` | `true` draws kana's `build`: every tile the same width and height, worked out from the line's own height (`lineH`) and at scale 2 when the screen is wide (`W >= 250`) or tall (`H >= 280`) enough, instead of a tile per word shrunk to fit |
| `buildAsk` | `true` draws the line asking for the sentence above `build`'s card on a screen 220 dots tall or more (`T.askBuild`, or `T.askSeq` when the exercise has no `ex.zh`) and moves the block down its 17 rows |
| `buildLang` | `true` picks `build`'s prompt by the UI's language (`T.lang === "en" ? ex.en : ex.zh`) and puts `ex.romaji` under it, as kana does; the default asks in Chinese in both UIs and shows `ex.hint` |

| view | model | targets |
| --- | --- | --- |
| `intro` | `ex {big, small}` | `quit`, `hear`, `next`, `anywhere` |
| `pick` | `ex {ask, big, options: [{text}], answer, autoSay, sel}` | `quit`, `opt0..`, `hear` (a heard prompt), `noaudio` |
| `match` | `ex {left: [{text, key}], right: [{text, key}]}`, `matched`, `wrong`, `selL`, `selR`, `boardFit?` (0.5.0) | `quit`, `L0..`, `R0..` |
| `build` | `ex {tiles, seq, zh, en, hint, romaji, big, look}`, `placed: [tile index...]` | `quit`, `slot0..`, `tile0..`, `check` |
| `done` | `end {title, sub, stats: [[label, value] x3], week: [7], weekLabels, goal}` | `next`, `anywhere` |
| `path` | `path {tabs: [{id, label, on, dot}], foot, review: {n, label}, units: [{name, lessons: [{n, label, state}]}]}`, `scroll`, `blink` | `back`, a tab id, `n<lesson>`, `review` |
| `scene` | `pic {w, h, px}`, `line {name, en, zh}`, `choices: [{text}]`, `voice`, `answer`, `sel`, `layout?` (0.5.0) | `quit`, `next` (no choices), `anywhere` (no choices), `hear`, `opt0..` |
| `reply` | `line {name, en, zh}`, `choices: [{text}]`, `voice`, `answer`, `sel`, `layout?` (0.5.0) | `quit`, `hear`, `opt0..` |
| `fill` | `parts: ["Can I get a ", null, ", please?"]`, `tiles`, `filled: [tile index or null per gap]`, `ask`, `gapW` | `quit`, `gap0..`, `tile0..`, `check` |

`path` is the one screen that returns more than its targets: `{targets, height, nowY, view}`, so the app can scroll
the road (`height` is the road's full height, `nowY` where the current stone sits on it, `view` the height shown).
Only a stone wholly on the road is a target. With `phase: "fb"` the answer bar takes every target away and returns
`next` and `anywhere`; with `dialog` the quit box returns only `dlg0` and `dlg1`. A drag gives fractional scrolls; since 0.1.1 every part draws on whole pixels, so any scroll works, but keep
`scroll` a whole number anyway (`Math.round`) so the road does not shimmer between two rows while the finger moves.

`pick` with `autoSay` and no big text is a listening question. When the card has room (40 LCD px or more) and `T`
has `noAudio`, it draws that word under "tap to hear" as the target `noaudio` — a way out for a quiet room or a
voice that will not speak — in both layouts (the grid and the one column of long answers). The view only draws it:
the app decides what the session does next. The kana course turns the rest of that session's listening questions
into reading ones (the prompt shows its romaji) and saves nothing; the next session is back to listening. Do the
same or ask the learner again, but keep it session-only.

A voice that answers "unavailable" may simply be too soon: `PAD.say` speaks once a second, so a second call inside
that second is refused. Count only repeated misses as no voice, and let the learner's `noaudio` key end it. The word
`T.noAudio` (say 不方便听 / "Can't listen") is the one to use; a `T` without it draws no such key, so an older app is
unaffected.

## An example

```js
var ui = LoLearn.ui.create(canvas, {});
var T = { newWord: "新说法", next: "继续", check: "检查",
  quitQ: "退出？", quitSub: "进度还在。", stay: "留下", quit: "退出" };
var model = { ex: { big: "Can I get a medium latte, please?", small: "请给我一杯中杯拿铁。" },
  total: 8, done: 0, voice: true };
var targets = [], cur = 0, screen = "intro";

function draw() {
  ui.fit();
  targets = LoLearn.views[screen](ui, model, T);   // draws the whole screen
  ui.present();
  cur = 0;
}
draw();

PAD.on("press", function (b) {
  if (b === "a") return pick(targets[cur].id);      // pick() is your own: it knows the model
  cur = LoLearn.ui.nav(targets, cur, b);
  draw();
});
```

The app keeps the cursor (`cur`) and feeds `ui.hit` / `ui.nav` the same `targets`, then switches screens on the
target id. `registry/apps/kana-cards` is the course these screens came from; its app-local `src/learn-ui.js` and
`src/learn-views.js` are the kana-specific copy (the big 16-dot kana font and the writing screen) and will move onto
the kit in their own part. `sdk/lo-learn.js` carries the same rules with no kana in it.

## What does not fit at 165 x 179

The screens shrink what they can and never put a target off the screen, but a lesson written past these limits
loses something (a wrapped line, a small key) or, for `build`, a row of tiles:

| screen | what still fits at 165 x 179 | what it looks like past that |
| --- | --- | --- |
| `pick` | 6 short answers in a three-row grid (about 27 px keys); 4 long answers one to a row, two lines each, with the prompt card above | 7 or more answers: 22 px keys or less in one column, one line each, cut with `…` |
| `match` | 6 pairs (about 16 px rows); the two lines of a cell are cut with `…` below 26 px | 8 pairs: rows under 14 px |
| `build` | 9 short word tiles plus the answer line (two rows of tiles each); a prompt card only when the body has room | a bank taller than the body keeps the rows that fit: 11 short tiles on 165 x 179 lose their last row (drawn but not targets), and a longer word costs a row earlier |
| `scene` | a picture band (24 px or more) with a one-line speech line and 3 short answers; two-line answers spend the band's room | the band goes to 0 first, then the Chinese line, then the English to one line |
| `reply` | the speech box and 3 two-line answers | the Chinese line goes, then the English to one line, then shorter keys |
| `fill` | 4 tiles in two rows and a sentence of 3 lines with 2 gaps | the ask line goes, then the tiles shrink to 14 px, then the line height follows what is left; no line is dropped |
| `path` | 3 tabs beside the back key; the stones wholly on the road | more tabs get narrower; a stone only partly on the road is not a target |

`LoLearn.GLYPHS` lists the characters the kit itself draws (the word space, the ellipsis and `START`); the bundler
adds them to the app's font block, so an app needs no data of its own for them.

## 0.2.0

The screen fixes from the kana course (decisions.md section 86), which 0.1.1's apps get by updating the block:

- a line at scale 2 or more, or at scale 1 with `{fine: true}`, is typed in the phone's font at the device's
  resolution and cut to one tone, in the face its script calls for (`fineFonts`: Latin, kana, Han); `cover()` and
  `flatten()` say what hides it;
- every key at the foot of a screen stands `bottomGap()` off the bottom edge;
- views with a continue key return `anywhere` last, and `LoLearn.ui.guard(400)` keeps a hurried second tap from
  skipping the next question;
- the answer bar is paper for right and wrong (an ink top line, a tick before right's word, a dithered edge for
  wrong), and an option that was right is a mid face with a tick instead of an ink face;
- `pick` offers `noaudio` on a listening question, and `T.noAudio` names it;
- `dot` and `dither` already rounded their place in 0.1.1; every part still draws on whole pixels.

0.1.1's apps keep working: a `T` without `noAudio` draws no such key, and a model without `voice` gets no way out.

## 0.2.1

- `ui.fling()` gives a drag-scrolled list a phone's momentum: feed it the finger with `down / move / up (y, t)`, then
  `pos = f.step(dt, pos, max)` each frame while `f.moving()`; `f.stop()` on a touch or a key. The speed is the
  finger's over its last 100 ms, it loses about a quarter every 100 ms and stops at either end (`ui.FLING` holds
  the numbers). Pure, no clock or DOM of its own; english-travel's path, phrasebook and match board use it.

- `ui.create` adds one style to the page: `html, body, canvas` take `user-select: none`, `-webkit-touch-callout: none`
  and a transparent tap highlight, so a long press on iPhone selects nothing and opens no callout. An app that draws
  its own screens without the kit must set the same (sdk/UI.md).

- `pick`'s prompt card shows as many wrapped lines as it holds (up to three on a card 43 px or taller) before it
  cuts the last one with "…": a long English line on the smallest screen read "blocks, then turn…".

## 0.3.0

A pure addition: an app on 0.2.1 draws exactly the same screens, pixel for pixel and target for target (the tests
compare every view at 331 x 359, 334 x 722 and 390 x 844 against the 0.2.1 block english-travel still ships).

- `ui.create(canvas, {big})` takes a second bitmap font for some characters — `{cell: 16, glyphs: {ch:
  "width:base64"}}`, the font block's format — and the surface gains `lineH(str, s)`. A line holding one of its
  letters is 16 dots tall, is typed in the phone's font even at scale 1, and its lopix12 letters drop 2 dots.
  `bigCard` sizes its line by `lineH`. Kana-cards passes its 16-dot kana; a course on lopix12 alone does not.
- `m.ex.look` keeps the kana course's look where the owner asked for it (see the table above): `keyScale2At`,
  `buildTiles`, `buildAsk` and `buildLang`. Everything else on those screens follows lo-learn's own look.


## 0.4.0

A pure addition, for runtime 1.9.0's `PAD.on("back")` and `PAD.guard` (SPEC.md 6.10): an app that does not use it
draws the same screens as on 0.3.0.

- `LoLearn.leave(back, guard)`: call it whenever the screen changes; it tells the runtime only what changed.
  `back` is a function while the app has a step back to take (the runtime's ◂ then runs it, as B would) and null on
  the app's top screen, where ◂ closes the app as before. `guard` is the line under "Hold HOME to leave" while a
  sudden exit would lose progress (a lesson half done), else null. Returns true when the runtime has both;
  `LoLearn.leave.supported()` asks without changing anything.
- `m.noQuit`: the lesson views (`intro`, `pick`, `match`, `build`, `scene`, `reply`, `fill`) draw no quit cross and
  return no `quit` target; the pips take the whole top row. Set it when `leave.supported()`, so the screen has one
  way back, the runtime's ◂ (two backs a finger apart were mixed up on a phone; owner, 2026-12-01). The quit box
  (`m.dialog`) is unchanged: ◂ in a lesson opens it, as B does.
- Guard only what a sudden exit loses: a lesson or a quiz half done. A review that keeps each answer, a finished
  lesson, the path and the title stay unguarded, so HOME there leaves at once.

## 0.5.0

A pure addition for a course whose target is written in the phone's font (Chinese today). Every new field is
optional; when none is set, each screen draws exactly what 0.4.0 drew, pixel for pixel and target for target.

**The surface.** `ui.create` returns three more calls and the row sizes in `LoLearn.ui.READ`:

| call | what it does |
| --- | --- |
| `fineMeasure(str, size)` | the width in LCD px of `str` typed in the phone font at `size` LCD rows (13 is a hanzi line, 10 a reading line). Without a document (the Node tests) it falls back to `measure(str, 1) * size / 13` |
| `fineText(str, x, y, tone, size)` | types `str` **left-aligned** at `x`, `size` rows tall, in one tone, and records it like the fine lines `text()` already records, so `cover()`, `flatten()` and `present()` treat it the same; returns the x after it |
| `fineWrap(str, w, size)` | lines no wider than `w` by `fineMeasure`: CJK breaks per character, Latin at spaces, and no line starts with `，。！？` (the same rule as `wrap()`) |

`LoLearn.ui.READ` is `{hanzi: 13, py: 10}`; a course's own reading size can be passed to the three calls directly.

**The views.** The keys stay as they are: `en` is the target text, `zh` the gloss. The reading is a new field:

| view | field | what it draws |
| --- | --- | --- |
| `scene`, `reply` | `m.line.py` | the target `line.en` with `fineWrap`/`fineText` at `READ.hanzi`, then `line.py` at `READ.py` in DARK, then `line.zh` as before |
| `scene`, `reply` | `m.choices[i].py` | that answer's text in the phone font and its reading under it; the key's height accounts for the second line |
| `pick` | `m.ex.py` | the reading under the prompt card's big target text |
| `pick` | `m.ex.options[i].py` | each answer's text and its reading under it; answers with a reading take the one-column layout so the reading has the column's width |
| `intro` | `m.ex.py` | the reading under the big word (`READ.py` or a little larger) |
| `intro` | `m.ex.hook` | a ready line such as `like "knee how"`, one DARK line under `ex.small`; the big line's scale shrinks to fit |
| `build` | `m.ex.tilesPy` | each tile, in the bank and placed, is two lines: the tile at `READ.hanzi` and its reading at `READ.py`. When `m.ex.join === ""` placed tiles join with no space |
| `fill` | `m.tilesPy` | the bank's tiles are two lines, as in `build`; the sentence and its gaps are unchanged |

`match` takes no reading field. A field absent, empty or an empty string is the 0.4.0 path for that part of the screen.

**Small additions (0.5.0, owner's iPhone test 2026-12-02).**

| view | field / change | what it does |
| --- | --- | --- |
| `intro` | `m.skip` (a label) | a Skip key shares the Continue row, a third of it on the left (target `skip`), so the card keeps its whole height |
| `pick` | `m.earKey` | the way out of a question by ear (`noaudio`) is drawn as a framed key, not an underlined word |
| `match` | partial targets (with `boardFit`) | a cell partly scrolled out is a target on the part in view (`partial: true`), not only a wholly shown one; the app scrolls its row into view on the tap |
| `fill`, `build` | tile widths | a two-line tile leaves `fineWrap`'s own margin, so a reading is never wrapped and half lost; a word or reading a key has no rows for is reported to the fit guard |

**One picture band and one speech box per lesson.** `scene` worked its picture band out from the line it was drawing,
so the picture changed height and the box and the keys moved up and down between two lines of one lesson. Three pure
calls work a lesson's numbers out once, and the views draw them:

| call | what it does |
| --- | --- |
| `views.sceneNeed(s, line, choices)` | the rows that line needs: its speech box (`sceneBox`), its keys and the gap between them (4 with no keys, 6 with) |
| `views.sceneBox(s, line, choices)` | the rows its speech box alone needs: the name strip (15), the target's two lines at most (13 each, 13 at least), the reading (11 each), the gloss (13 each, and none when keys ask what to say), and the 4 rows under them; a box with no sentence at all is its name strip alone (17) |
| `views.scenePlan(s, screens, pic)` | one lesson's `{band, boxH, keysY, keyH, top, block}` for this screen size. `screens` is `[{line, choices}]`, every screen the lesson draws with `scene()`; `pic` is its picture `{w, h}` or `null`. `band = clamp(body height - (the tallest box + the tallest keys) - 8, 0, pic.h)` but never under `min(48, pic.h)` while the body has 120 rows (the picture is the lesson), and 0 under `min(48, pic.h)` rows (a thinner band is a sliver with the speech box on the faces: whole picture, a crop of at least 48 rows, or none; the fit guard reports a thinner one); `boxH` is the tallest box; the rows a tall screen leaves go to the keys first (up to 30 each) and then equally above and below the block. A scene line never shows the answer bar, so no room is kept for it |

`scene` and `reply` take that plan as `m.layout`, `{band, boxH, keysY, keyH?, block}` (`keysY` and the rest are absolute
LCD rows; `keyH` is a one-line key's height, 20 or 22 as today when absent). The band, the box and the keys' row then stay
put for the whole lesson and the box's text sits at the top of it. The learner's turn before a mistake has no hint yet:
its box is the 17-row name strip at the box's top, the paper under it plain, and the keys where the plan puts them.

When the lesson's own block is taller than the body (`block` over the body's height) each screen packs itself under the
band and gives way in the old order — the gloss line, then the target to one line, then the keys — rather than the
picture, which keeps its 48 rows. Without `m.layout` both views draw the 0.4.0 screen, line by line.

**A screen that fits still shows the picture (0.5.1).** The plan gives the picture up for the lesson's tallest line, but
that line may be the only one too tall for a small stage: the first line of a lesson can leave half the body blank under
an empty box while no picture is drawn. So when the plan's `band` is 0 and this screen's own box and keys leave room for
a band of at least 48 rows, `scene` packs the screen itself — its own box, that band (cropped from the middle of the
picture), the keys under it, the block in the middle. No choices on a stage of 250 rows or more also keep 45 rows under
the box for the "tap to go on" row and the lesson's name; the player draws those two rows from the box's own bottom, so a
packed screen keeps them on the screen.

**`match` with `m.boardFit`.** `true` lets the board use the body's height: a row is
`floor((body - gaps) / rows)` up to 56 LCD rows (44 without it), the board is centred, and the answer bar's room is
kept only while `m.phase === "fb"`. A board that still scrolls draws a small DARK chevron at the foot of the board
until the last row is in view. Without the field the board is 0.4.0's, pixel for pixel.

**`match` with `m.vanish`** (0.5.0, "消消乐"). A found pair leaves the board: `m.pop` gives each matched key's age in ms
(`{L2: 120, R0: 120}`); for its first 260 ms the key flashes on its "right" face, then its frame shrinks to the middle
while four sparks fly out, and over the next 180 ms its slot closes and the keys under it in that column float up.
A matched key with no age (or an old one) takes no room. Each column stacks its own keys, so the board gets shorter as
it is solved and a scroll often goes away. The board keeps the top it had when full. The result adds `slots`
(`{id: {y, h}}`, where each key sits now on the unscrolled board) for the app to scroll a cursor or a tapped key into
view. The app keeps painting while an age is under 440 ms (lo-course runs its frame loop for it). Without the field,
matched keys stay as dithered blanks.
