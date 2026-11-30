# lo-learn: the shared learning kit

`sdk/lo-learn.js` (MIT) is the parts a teaching app on the handheld needs: the spaced review's boxes, the course's
progress, a small exercise framework, and lesson screens drawn in the four tones with the lopix12 letters. It knows
no language, no course and no kind of exercise: the app keeps its own data, registers its own exercise types and
passes the words in.

## Put it in an app

Keep two empty blocks before your own script and run the bundler:

```html
<script data-lo-learn="0.1.1"></script>
<script data-lo-title="0.3.1"></script>
```

`node tools/bundle-app.mjs registry/apps/<id>` fills both from `sdk/` and writes the `data-lo-font` block with only
the glyphs your app uses. The letters reach lo-learn through `LoTitle.fontData()`, so **lo-learn needs the lo-title
block**: an app with lo-learn and no lo-title gets no font block, and the checker warns about it. The font block still
follows the later of the lo-game and lo-title blocks, as it always has; `data-lo-learn` takes no part in that rule.
The checker accepts only unmodified released copies (`sdk/lo-learn.versions.json`).

Give it a canvas sized by your CSS, then draw a screen and present it:

```js
var ui = LoLearn.ui.create(canvas, {});      // {font} overrides LoTitle.fontData()
ui.fit();                                    // true when the LCD grid changed (then draw again)
var targets = LoLearn.views.pick(ui, m, T);  // draws the whole screen, returns [{id, r}]
ui.present();                                // one putImageData for the frame
```

`LoLearn.ui.hit(targets, p)` turns an LCD point into a target index and `LoLearn.ui.nav(targets, cur, dir)` moves the
d-pad cursor; both read the same boxes. A target is `{id, r: {x, y, w, h}}` in LCD pixels. The screen is at least
160 x 176 LCD pixels (165 x 179 on a 331 x 359 stage at 2x), so design for that.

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

`LoLearn.ui.create(canvas, {font})` returns the surface; `fit`, `present`, `point`, `clear`, `rect`, `frame`,
`dither`, `dot`, `measure`, `text`, `center`, `scaleFor`, `clip`, `corners`, `button`, `choice`, `pips`, `card`,
`icon`, `flow`, `stat`, `week`, `feedback`, `column`, `dialog`, `image`, `bubble`, and `wrap`. Every pixel is one of
the four tones, written with `putImageData`.

- `wrap(str, w, s)` -> lines no wider than `w` at scale `s`. English breaks at spaces (a word longer than the line
  breaks by letters), Chinese breaks per character, and no line starts with `，。！？、；：` or a closing bracket.
- `image(x, y, img, crop)` draws `img = {w, h, px}` (tone indices 0-3) one LCD pixel a picture pixel; `crop = {y, h}`
  takes a band and is how the scene crops a picture from the middle on a short screen.
- `bubble(r, name, lines, opts)` draws a speech box: the speaker's name on an ink strip, the lines on paper, and with
  `opts.icon` a speaker at the strip's right end. It returns the body's rect.
- `choice(r, text, st)` is a key whose text may be long: two wrapped lines at scale 1, one line at any scale.

### `views`

Each draws the whole screen from a plain model `m` and the app's words `T`, and returns its targets. Common model
fields: `total` and `done` (the progress row), `phase` (`"ask"` or `"fb"`) and `fb {ok, title, line}` (the answer
bar), `focus` and `keys` (the key cursor), `dialog` (the quit box). Common `T` fields: `next`, `check`, `quitQ`,
`quitSub`, `stay`, `quit`, `start`, `hearWord`.

| view | model | targets |
| --- | --- | --- |
| `intro` | `ex {big, small}` | `quit`, `hear`, `next` |
| `pick` | `ex {ask, big, options: [{text}], answer, autoSay, sel}` | `quit`, `opt0..`, `hear` (a heard prompt) |
| `match` | `ex {left: [{text, key}], right: [{text, key}]}`, `matched`, `wrong`, `selL`, `selR` | `quit`, `L0..`, `R0..` |
| `build` | `ex {tiles, seq, zh, en, hint, big}`, `placed: [tile index...]` | `quit`, `slot0..`, `tile0..`, `check` |
| `done` | `end {title, sub, stats: [[label, value] x3], week: [7], weekLabels, goal}` | `next` |
| `path` | `path {tabs: [{id, label, on, dot}], foot, review: {n, label}, units: [{name, lessons: [{n, label, state}]}]}`, `scroll`, `blink` | `back`, a tab id, `n<lesson>`, `review` |
| `scene` | `pic {w, h, px}`, `line {name, en, zh}`, `choices: [{text}]`, `voice`, `answer`, `sel` | `quit`, `next` (no choices), `hear`, `opt0..` |
| `reply` | `line {name, en, zh}`, `choices: [{text}]`, `voice`, `answer`, `sel` | `quit`, `hear`, `opt0..` |
| `fill` | `parts: ["Can I get a ", null, ", please?"]`, `tiles`, `filled: [tile index or null per gap]`, `ask`, `gapW` | `quit`, `gap0..`, `tile0..`, `check` |

`path` is the one screen that returns more than its targets: `{targets, height, nowY, view}`, so the app can scroll
the road (`height` is the road's full height, `nowY` where the current stone sits on it, `view` the height shown).
Only a stone wholly on the road is a target. With `phase: "fb"` the answer bar takes every target away and returns
only `next`; with `dialog` the quit box returns only `dlg0` and `dlg1`. A drag gives fractional scrolls; since 0.1.1 every part draws on whole pixels, so any scroll works, but keep
`scroll` a whole number anyway (`Math.round`) so the road does not shimmer between two rows while the finger moves.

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
target id. `registry/apps/kana-cards/src/learn-views.js` is the older copy of these screens without the exercise
framework; `sdk/lo-learn.js` carries the same rules with no kana in it.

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
