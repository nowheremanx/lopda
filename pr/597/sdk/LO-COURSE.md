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
<script data-lo-course="0.2.0"></script>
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
`opts.big` (0.5.0, optional) is a second bitmap font, `{cell, glyphs}`, handed to lo-learn's `ui.create` as its `opts.big`:
a line holding one of its letters is typed in the phone's font at every size. japanese-travel passes `Ja12` (src/ja12.js, at lopix12's 13-row cell,
`node tools/kana16.mjs --app=japanese-travel`), the letters lopix12 lacks (ー, 焼, 鳥, 計), which were blank on the smallest stage.

## The profile

A course has a target language (learned) and a gloss language (explaining). The profile says where those two texts
live in a line, a phrase or an option, and how the target is cut, compared and joined. `LoCourse.profiles.en` is target
`"en"`, gloss `"zh"`:

| Field | English |
|---|---|
| `target`, `gloss` | the field names in the course data: `"en"`, `"zh"` |
| `words(text, src)`, `join(tokens)` | split on spaces, join with a space (`src` is ignored) |
| `clean(word)`, `norm(word)`, `textKey(text)` | strip marks; lowercase and straight quotes; trim and fold spaces |
| `wordChar`, `isWord(w)`, `wordOk(w)` | `A-Za-z0-9'`; a fill gap is two or more letters; a tile word is 2+ characters and not a number |
| `fits` | the build screen holds 7 words, 36 characters, and a gloss of 12 characters |
| `limits` | `{}` (English is checked by `fits` alone) |
| `say` | `{lang: "en"}`, passed to `PAD.say` |
| `first(text, src)` | the first word, a menu line's fallback notebook key (`src` is ignored) |

`LoCourse.profiles.zh` is the other profile: target `"zh"`, gloss `"en"`, reading `"py"` (a Han course, whose
lesson data carries a third line). `words(text, src)` is the course's own segmentation (`src.seg`, below) when the
line or phrase has one, else one character at a time with the punctuation dropped; `readingOf(word, src)` is that
word's reading out of `src.seg`; marks (Han and Latin punctuation, spaces) are stripped before two words are
compared, and `norm` also lowercases Latin; `join(tokens)` is `tokens.join("")` and `wordChar` is `""` (a gap is
found by plain `indexOf`); `isWord(w)` is one or more Han characters, `wordOk(w)` any non-empty word that is not a
number; `fits` is `{words: 6, chars: 14, gloss: 40}`; `say` is `{lang: "zh"}`; `first(text, src)` is the first
`seg` word.

| Field | Chinese |
|---|---|
| `target`, `gloss`, `reading` | `"zh"`, `"en"`, `"py"` |
| `words(text, src)`, `readingOf(word, src)`, `join(tokens)` | the course's `seg`; tiles joined with no space |
| `clean(word)`, `norm(word)`, `textKey(text)` | strip Han and Latin marks and spaces; lowercase Latin |
| `wordChar`, `isWord(w)`, `wordOk(w)` | `""`; 1+ Han characters; a word that is not a number |
| `fits` | the build screen holds 6 tiles, 14 characters, and a gloss of 40 characters |
| `limits` | `{option: 9, optionPy: 24, sentence: 9, hook: 16, line: 14}`: what C2's learn-course checks a menu key, its reading, a scene choice's sentence, a hook and a dialogue line against |
| `say` | `{lang: "zh"}` |

### profiles.fr (0.4.0)

The French course's profile: target `"fr"`, gloss `"ui"` (both glosses, the reader's own shown; see the section
below), no reading. A line is `{who, fr, zh, en}`.

| Field | French |
|---|---|
| `target`, `gloss`, `reading` | `"fr"`, `"ui"`, `""` |
| `words(text)`, `join(tokens)` | split on whitespace (U+00A0 / U+202F too); a mark alone (`? ! : ; « » …`) is not a word: it sticks to the word before it, or to the word after it when it comes first (`C'est loin ?` -> `C'est`, `loin ?`; `« Bonne` -> one word); an apostrophe and a hyphen stay inside (`s'il`, `l'addition`, `Excusez-moi`, `steak-frites`); tiles join with a space |
| `clean(word)`, `norm(word)`, `textKey(text)` | strip the marks around a word; lowercase and `’` -> `'`, keeping accents (`où` and `ou` differ); trim and fold spaces |
| `wordChar`, `isWord(w)`, `wordOk(w)` | `A-Za-z0-9'’\-` plus `À-ÖØ-öø-ÿŒœ`; two or more letters after `clean`; 2+ characters and not a number |
| `fits` | `{words: 7, chars: 36, glossBy: {zh: 12, en: 40}}`: the build screen holds 7 words and 36 characters, the gloss line 12 characters in Chinese and 40 in English |
| `limits` | `{hook: 22}`: a hook pair's side |
| `say` | `{lang: "fr"}`, passed to `PAD.say` (runtime 1.11.0 speaks French; a phone without it goes quiet like any other) |
| `first(text)` | the first word, cleaned and lowercased |

Only profiles.en, profiles.zh, profiles.fr and profiles.ja exist so far. A course in another language writes its own object with the same
fields and passes it as `profile`. In the objects the library hands back (an exercise, `play.current`, a warm-up
card) the keys stay `en` and `zh`: there `en` means the target and `zh` means the gloss, whatever the profile is.
A `reading` of `""` (profiles.en) means the course has no third line, and no reading is ever added.

### profiles.ja (0.5.0)

`LoCourse.profiles.ja` is the Japanese course (0.5.0): target `"ja"`, gloss `"ui"`, reading `"ro"` (Hepburn
romaji), its words from the course's own `seg` `[ja, ro]` pairs; `isWord` is one or more hiragana, katakana (ー
included) or CJK ideographs (々 too), and ー / ・ are not marks, so they stay inside katakana words; `fits` is
`{words: 5, chars: 18, glossBy: {zh: 12, en: 40}}` and `limits` is
`{option: 10, optionPy: 24, sentence: 12, hook: 16, line: 20}`. A segmented profile is made by
`LoCourse.segProfile(opts)` (target, gloss, reading, isWord, say, fits, limits, marks), which profiles.zh and
profiles.ja both use; profiles.en is the plain English one.

The UI language (`PAD.lang`, a cast member's name, `words[lang]`) is a different thing and never goes through the
profile.

## A course's third line: py, seg and hook (0.2.0)

A Han course writes its readings into the same data. A line, a phrase, an option, a wrong sentence or a teach item
may carry `py` (the whole sentence's pinyin) and `seg` (its words in order, each `[text, reading]`, punctuation
left out); a teach item may also carry `hook`, a mnemonic in the reader's own letters:

```json
{ "who": "you", "zh": "我要一杯奶茶，少糖。", "py": "Wǒ yào yì bēi nǎichá, shǎo táng.",
  "en": "A milk tea, less sugar, please.", "gap": ["少糖"],
  "seg": [["我", "wǒ"], ["要", "yào"], ["一杯", "yì bēi"], ["奶茶", "nǎichá"], ["少糖", "shǎo táng"]] }
```

`node tools/learn-course.mjs` checks them (C2) against the profile's `limits`: a menu key is at most 9 characters
with a reading of 24; a sentence the learner taps in a scene choice (the taught sentence, an alt, a wrong key) is
at most `sentence` (9) characters, with no length limit of its own on the reading; a hook 16, a dialogue line 14.
Every object the library hands back carries what the data has, and
nothing when the profile has no `reading`:

| object | fields |
|---|---|
| `play.current` (a line, an oops) | `py` and `line.py` |
| `play.current` (a question) | `choices[i].py`, each key's sentence; `hintPy` once a mistake shows the right sentence in the "you say" box |
| `drill.build` / `drill.review` | `py` when the big text is the target (meaning), `options[i].py` when the options are target texts (english, and a heard word's keys), `tilesPy` for an order or a fill's tiles (the no-voice fill a listening question turns into included), and `join: ""` on an order whose tiles join with no space |
| `LoCourse.warm` cards | `py` and `hook` |
| `Drill.phraseText` | `py` |
| the phrasebook (`LoCourse.app`) | the pinyin row under each phrase's target line, in the phone font at `LoLearn.ui.READ.py` |

`LoCourse.app` hands the views those fields, and fills the hook into the app's `words[lang].hookLike` — write it as
`"like \"{hook}\""` in English (`"knee how"` becomes `like "knee how"`) and `"像 \"{hook}\""` in Chinese; a course
without that word shows the hook bare.

## How a course says it is Chinese: `course/course.json` (0.2.0)

`tools/learn-course.mjs` reads `course/course.json`, a reserved file name beside the lessons (like `ids.json`, it
is never read as a lesson). `{"target": "zh"}` makes the course a Han course: the target is `zh`, the gloss `en`,
the reading `py`, and every check reads `profiles.zh`. Without the file, or with `{"target": "en"}`, the course is
English and nothing changes.

A zh course writes each target object's sentence in `zh`, its English in `en` and its pinyin in `py`; the tool
writes `seg` from the pinyin's own word spacing (each space-separated pinyin word takes as many Han characters as
it has syllables: 一杯 written `yìbēi` is one word, written `yì bēi` it is two; 哪儿 written `nǎr` is one word that
takes both characters). An option that is said carries its sentence's reading in `sayPy` beside `say`, and a
menu's option carries `py`, the reading of its label. The tool checks the syllable table, one tone mark on the
right vowel, the Han count, the sentence's punctuation, a capital at each sentence's start and the limits of
`profiles.zh` (line 14, option 9 / 24, hook 16), and warns about a reading the character does not have in
`tools/data/zh-readings.json` (a line settles a polyphone with `"read": {"还": "hái"}`). The English 5000-word
list does not apply to a zh course's glosses.

## A course for two audiences: gloss "ui" (0.3.0)

A course whose target is neither Chinese nor English (French, Japanese) is read by both of the UI's audiences. Its
profile says `gloss: "ui"`, and every gloss-bearing object (a line, a phrase, an option and its reaction, a wrong
sentence and its oops, a teach item) carries both glosses:

```json
{ "who": "you", "fr": "Un café, s'il vous plaît.", "zh": "一杯咖啡，谢谢。", "en": "A coffee, please." }
```

`LoCourse.setup({profile, ext, lang})` resolves such a profile into a shallow copy whose `gloss` is the UI language
(`lang` "en", else "zh"), and whose `fits.gloss` comes from `fits.glossBy[lang]` when the profile gives
`glossBy: {zh: 12, en: 40}` (what profiles.fr and profiles.ja hold). Every module keeps reading the resolved
`gloss`, so the play, the drills, the warm-up and the phrasebook show one gloss, the reader's own; there is no
switch (CLAUDE.md's design rule). `LoCourse.app` passes its own UI language (`PAD.lang` "en", else "zh");
`LoCourse.profile()` returns the resolved copy. A profile without "ui" is used as given.

A teach item's `hook` may be a pair, `{"zh": "蹦猪", "en": "bohn-ZHOOR"}`: the card shows the one in the gloss
language, and none when that one is missing or empty. Each audience gets its own sounds-like line, never a
translation of the other's. A string hook works as before.

`tools/learn-course.mjs` reads it from `course/course.json`: `{"target": "<lang>", "gloss": "ui"}`. Then every
gloss-bearing object needs a non-empty `zh` and `en` (the zh one checked as English travel's Chinese gloss, the
en one as the Chinese course's English gloss), and a hook is a string or a `{zh, en}` pair, each at most the
profile's `limits.hook` characters; the tool's `checkGlossPair` and `checkHook` do it for any target. "ui" does
not go with the targets "en" and "zh", whose gloss is the other language.

## ext.drills: a type the course brings (0.2.0)

A course may register its own exercise type (C2's "listen, then pick the tone", say) without changing the library.
Give it to `ext.drills`; a lesson's `drill` list may then ask it by name:

```js
LoCourse.app({
  /* ..., profile, words, course */
  ext: {
    drills: {
      tone: {
        /* item is the drill list's own object: {type: "tone", word: "妈"} */
        make: function (ctx, item) {
          return { type: "tone", view: "pick", ask: "askTone", big: item.word,
            options: [{ text: "1" }, { text: "2" }, { text: "3" }, { text: "4" }], answer: 0 };
        },
        check: function (ex, i) { return { ok: i === ex.answer, answer: ex.options[ex.answer].text }; }
      }
    }
  }
});
```

`Drill.build` registers the type with `LoLearn.ex` (scored) the first time a lesson asks it, then makes the
exercise through your `make`; `check` is optional and falls back to picking the right option index. The view is one
of the kit's own, so `pick` is the usual choice. The exercise keeps the drill list's own item, so a missed custom
question is asked once more at the end of a run exactly like a built-in one: `Drill.again` / `retry` hand that item
back to your `make` with a fresh seed (`ctx.rng` is new; `ctx.srcs` still holds the lesson's segmentations). A
drill item of a type nobody knows is skipped, as before.

A question by ear is skipped when the learner cannot listen: the "can't listen now" key (or a phone with no voice)
moves the session past it without a right or a wrong, and every later question by ear goes the same way, rather than
turning into a question by reading (owner, 2026-12-02: "不方便听就直接跳过"). The built-in `listen` type and any
question opened with a word and no text (`autoSay` with no `big`) are such; a question that shows its text is read.

Every option of a zh course's pick carries its reading: a listening key's words are looked up in every `seg` the
lesson has (lines, phrases, wrong sentences, oops lines, alts, teach items), and a gap of two seg words (多少钱 = 多少 +
钱) takes their readings joined, so no key shows bare hanzi next to keys with pinyin. A free menu's keys carry
their option's `py` too (the label over its pinyin, left-aligned) and its title shows `yǐnliào · Drinks`; on the
smallest stage such a menu drops the picture and tightens to 26-row keys before any key leaves the screen.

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

## One picture band per lesson (0.5.0)

`LoCourse.app` lists the screens a lesson draws with `scene()` — its lines, their wrong keys' replies and the learner's
own questions — and works one geometry out for the whole lesson and screen size (`LoLearn.views.scenePlan`), cached by
lesson and stage size and dropped on a resize. Every screen of that lesson therefore keeps one picture band (at least 48
rows: the scene is the lesson, so it never goes while the stage has room for it), one speech box (the lesson's tallest,
its text at the top; 17 rows on the learner's turn before a hint) and one row for the keys, from the first line to the
last: the picture no longer changes height and nothing moves between two lines. A tall stage's spare rows go to the keys
first (up to 30 each, easier to tap) and then equally above and below the block, so "tap to go on" stands right under
the box instead of at the foot of the screen. The lesson's name is not repeated there: it is under its stone on the
path and on the scene's part card (owner, 2026-12-02: the name under every line looked odd). A lesson too tall for the stage drops the gloss line,
then one-lines the target and then shares the keys out, rather than the picture. When the tallest line leaves no band at
all on a small stage, a screen whose own box and keys do fit packs itself with its own box and a band from the middle of
the picture (at least 48 rows) and keeps the "tap to go on" row under it, so the picture is not
lost on every line because one line was long (0.5.1/0.5.2; owner 2026-12-02: "I can't see the picture, there is space
enough"). A check line's bill is the exception: on a stage with no band it puts the picture aside, so the card can sit
on the speech box's empty foot without covering a word (and the picture would be under the card anyway). The warm-up's
match board takes the
stage's height too (rows up to 56, the answer bar's room only while it shows, a chevron at the board's foot when more is
below).

## The path names every lesson (0.2.4)

Each stone on the road carries its lesson's own name under it, in the 10 px phone font, so a learner can see what a
lesson is before opening it (owner, 2026-12-02: the name was only repeated under every scene line, which looked odd).
The unit test's stone says 单元测验 / Unit quiz. The path model gives each lesson a `title` and the road a `step` tall
enough for the longest name (34 rows when a course gives none, as kana does); `pathAnchor` and the unit signs use the
same step, so the first look at the road and the signs stay on their stones.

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
