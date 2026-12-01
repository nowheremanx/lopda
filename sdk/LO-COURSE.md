# lo-course: the scene-course player

`sdk/lo-course.js` (MIT) is a whole scene course on the handheld: the title card, the path of units and lessons, the
warm-up (teaching cards, then a match board), the scene where the learner plays one side of a dialogue, the practice,
the photo card, the phrasebook, the daily review, a unit's quiz, the quit box and the save. It is built on
`sdk/lo-learn.js` (its rules, views and buttons) and draws its letters through lo-title's font block.

`registry/apps/english-travel` is the working example: its `src/` holds the course alone, and `LoCourse` does the rest.
A new course (another language, another trip) copies that app and replaces its data. The design and its history are in
`docs/design/lo-course.md` and `docs/decisions.md` section 92.

## Put it in an app

Keep three empty blocks, lo-course after lo-learn, then your own scripts, and run the bundler:

```html
<script data-lo-learn="0.4.0"></script>
<script data-lo-course="0.1.0"></script>
<script data-lo-title="0.3.1"></script>
<script data-src="src/scenes.js"></script>      <!-- your scenes, drawn with LoCourse.art -->
<script data-src="src/course-data.js"></script> <!-- written by tools/learn-course.mjs -->
<script data-src="src/cover.js"></script>       <!-- the title card's picture -->
<script data-src="src/app.js"></script>         <!-- configuration: words, trip, ext, one LoCourse.app call -->
```

`node tools/bundle-app.mjs registry/apps/<id>` fills them. The checker refuses a lo-course block without a lo-learn
block, without a lo-title block, or before the lo-learn block (LoCourse registers its exercise types with LoLearn when
it loads), and accepts only released copies (`sdk/lo-course.versions.json`).

## The parts of an app

| File | What it is |
|---|---|
| `course/<lesson>.json`, `course/ids.json` | one lesson per file; `node tools/learn-course.mjs registry/apps/<id>` checks every rule and writes `src/course-data.js` (`var COURSE`). The format is `docs/design/english-travel.md` section 2. |
| `src/scenes.js` (+ `scenes-u<N>.js`) | `var Scenes = {...}`: each scene `{acts, draw(g, t, st), spots(show, t)}` into a 160 x 96 buffer of tone indices, and `Scenes.dishes` for things a scene can put on the table. Draw with `LoCourse.art` (below). |
| `src/cover.js` | the title card's picture. |
| `src/app.js` | the words of the UI in both languages, the trip's units, the `ext` hooks, and the call. |

```js
(function () {
  "use strict";
  var WORDS = { zh: { title: "...", /* every key english-travel's WORDS has */ }, en: { title: "...", ... } };
  var TRIP = [{ n: 1, zh: "抵达", en: "Arrival" }, { n: 2, zh: "...", en: "..." }];
  LoCourse.app({
    key: "my-course-state",          // PAD.save key: never change it once the app is released
    course: COURSE, trip: TRIP, words: WORDS,
    scenes: Scenes, cover: TITLE_COVER,
    profile: LoCourse.profiles.en,   // the language learned and the one explaining it
    ext: {}                          // what only this course has; every hook is optional
  });
})();
```

`opts.testHook` names the window object the e2e tests read (`"__et"` in english-travel).

## The profile

A course has a target language (learned) and a gloss language (explaining). The profile says where those two texts
live in a line, a phrase or an option, and how the target is cut, compared and joined. `LoCourse.profiles.en` is target
`"en"`, gloss `"zh"`:

| Field | English |
|---|---|
| `target`, `gloss` | the field names in the course data: `"en"`, `"zh"` |
| `words(text)`, `join(tokens)` | split on spaces, join with a space |
| `clean(word)`, `norm(word)`, `textKey(text)` | strip marks; lowercase and straight quotes; trim and fold spaces |
| `wordChar`, `isWord(w)`, `wordOk(w)` | `A-Za-z0-9'`; a fill gap is two or more letters; a tile word is 2+ characters and not a number |
| `fits` | the build screen holds 7 words, 36 characters, and a gloss of 12 characters |
| `say` | `{lang: "en"}`, passed to `PAD.say` |
| `first(text)` | the first word, a menu line's fallback notebook key |

Only profiles.en exists so far. A course in another language writes its own object with the same fields and passes
it as `profile`. In the objects the library hands back (an exercise, `play.current`, a warm-up card) the keys stay
`en` and `zh`: there `en` means the target and `zh` means the gloss, whatever the profile is.

The UI language (`PAD.lang`, a cast member's name, `words[lang]`) is a different thing and never goes through the
profile.

## ext: what only one course has

The library knows no money, prices, tax, receipt, city or dish name. A course passes those in:

| Hook | english-travel |
|---|---|
| `pickKey(line)` | the menu titles' notebook keys ("Drinks" -> `drink`); "" falls back to `profile.first` |
| `pickValue(line, opt, value)` | an option with no item labelled "Water" stores `water` |
| `optionSub(unit, free, label, picks)` | the dollars under a tip percentage, unit 4 only |
| `totalLine(lessonId, T, picks)` | the total paid, after 4-3's tip |
| `receipt: {on(state), data(picks), draw(scr, picks)}` | 4-3's check card, drawn with the screen helpers handed in |
| `dishLabel(item)`, `dishLines(item)` | a dish's English and Chinese name on its label |

Without a hook the course still plays: no money line, no receipt, a label that is the item itself.
`LoCourse.map.optionSub` keeps its `unit` argument (the tests call it so); the library ignores it.

## LoCourse.art: the shared pens

`LoCourse.art.pen(g)` returns `{dot, rect, frame, box, dither, line, disc, digits}` over a `{W, H, buf}` tone buffer.
`person`, `restArm`, `reach`, `steam`, `stars` and `ellipse` draw people and small effects, and
`LoCourse.art.serve(dishes)` returns `{serveBoxes, servePlace, serveSpots, serveDraw}` laid out over your dish table.
Only rectangles, lines, discs and dither: no images.

## The pure parts

`LoCourse.play`, `drill`, `warm`, `parts`, `map`, `save` and `quiz` have no DOM, no PAD and no clock, so a test runs
them in `node:vm` after `sdk/lo-learn.js` (see `tests/english-travel.test.mjs`). `LoCourse.setup({profile, ext})`
sets the profile and ext they read; `LoCourse.app` calls it for you.

## Checks before a PR

```sh
node tools/learn-course.mjs registry/apps/<id>      # the course rules; writes src/course-data.js
node tools/bundle-app.mjs registry/apps/<id>
node tools/check-app.mjs registry/apps/<id>
node tools/build-index.mjs
node --test tests/lo-course.test.mjs tests/lo-course-tools.test.mjs   # plus your app's own tests
```

When you change `sdk/lo-course.js`, it is a new release: bump `VERSION`, add both hashes from
`node tools/bundle-app.mjs --hash` to `sdk/lo-course.versions.json`, rebundle every app that uses it, and prove
english-travel unchanged with `tests/course-shots.mjs`: `capture <main checkout> <dirA>`, `capture . <dirB>`,
`compare <dirA> <dirB>` must say all files are the same.
