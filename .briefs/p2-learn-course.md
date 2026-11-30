# Brief P2: tools/learn-course.mjs (course JSON + pictures -> an app's src/course-data.js)

Branch: claude/project-thread-kcg0uf (PR #553). Start after P1 is pushed. Read first: docs/design/english-travel.md sections 2 and 5;
tools/bundle-app.mjs and tools/lo-game-lib.mjs (style of the repo's Node tools: ESM, no dependencies, Node 20+).

## Goal
`node tools/learn-course.mjs <appDir>` reads `<appDir>/course/*.json` (one lesson each, format in design section 2) and
`<appDir>/src/scenes.js` (scenes are drawn in code, design section 6; load it in node:vm), checks everything, and only when every check passes writes `<appDir>/src/course-data.js`:
`var COURSE = {units: [...], lessons: [...]};`
(ES5-safe: plain object literal, sorted keys, stable output so a second run makes no diff). Prints a report table per lesson:
lines, words, words outside the 2000 most common, longest English line, extra words used. Exit 1 with every error listed
(file, lesson id, line index, what is wrong) when any check fails; never write a partial file.
Also `--check` (check only, write nothing; exit 1 if the existing src/course-data.js differs from what would be written).

## Checks (design section 2 table)
- structure: id `u<unit>-<n>` unique; unit 1-6; title {zh,en}; scene is a key of `Scenes` with a draw function; a line's optional
  `act` is in that scene's `acts`; cast names used by `who` (plus "you");
  4-10 lines; 1-4 phrases each with a valid `line`; `wrong` only on "you" lines, 1-2 items, each with en and an `oops` {who, en, zh};
  `gap` words appear in that line; drill entries have a known type (meaning, reply, fill, order, listen) and valid line / word;
  `reply` needs the next line to be a "you" line; `fill` needs a `gap` on its line.
- common words: every English word of lines, wrong options, oops lines and phrases, lowercased, split on spaces and punctuation,
  "..." placeholders ignored, possessive 's and n't contractions split (can't -> can, not; it's -> it, is; I'll -> i, will;
  that's -> that, is) is within the first 5000 of runtime/vendor/ecdict/ecdict.words.gz, or its lemma (ecdict.lemma.gz: "form\tlemma")
  is, or it is in the lesson's `extra` (at most 4) . Numbers written as digits and "$4.50"-style prices pass.
- glyphs: every character of every string is in sdk/fonts/lopix12.json glyphs (report the missing characters).
- lengths: English line <= 60 characters, Chinese <= 24 characters, option text <= 40 characters.
- tip.src is an https URL; tip has zh and en.
- scenes: each scene used is drawn once into a 160x96 buffer at t = 0 and t = 1000 for every act without throwing, and writes only 0-3.
- cover: `course/cover.png` if present: PNG 8-bit RGB or RGBA (decode with node:zlib, filters 0-4), 160x160, every pixel exactly one of
  #1f2a14 #4a5a32 #7d8a58 #a3ad7e (fully opaque); report the count of other pixels and stop.
- phrase ids `<lesson id>.<index>` are written out; a phrase removed later must not let its id be reused: keep `<appDir>/course/ids.json`
  (the tool appends new ids, never removes; a phrase whose en changed keeps its id only if `keep: true` is set; otherwise error).

## Tests: tests/learn-course.test.mjs
Small fixture lessons written by the test into a temp dir (one good lesson, plus one broken per check), a tiny scenes.js fixture, a 4-tone cover PNG made in
the test (write PNG with node:zlib), a stable-output test (two runs, same bytes), --check behaviour, the contraction split.

## Must NOT change
registry/apps/** (no app exists yet), runtime/**, SPEC.md, sdk/** (lo-learn is released by P1; read only), other tools' behaviour,
docs/decisions.md.

## Tests to run (only these)
`timeout 120 node --max-old-space-size=2048 --test tests/learn-course.test.mjs` in the foreground. Commit, push to the branch.
