# Brief P1: sdk/lo-learn.js 0.1.0 (the shared learning kit)

Branch: claude/project-thread-kcg0uf (PR #553, draft). Read first: docs/design/english-travel.md sections 3, 4 and 7;
CLAUDE.md "App spec" and "Code style"; sdk/LO-TITLE.md (how a versioned sdk block is filled and checked);
registry/apps/kana-cards/src/{srs,lesson,exercises,learn-ui,learn-views}.js (the code to generalise).

## Goal
One ES5 file sdk/lo-learn.js (`var LoLearn = (function () { ... })();`, `VERSION = "0.1.0"`, MIT header, comments say why)
with five parts: `LoLearn.srs`, `LoLearn.progress`, `LoLearn.ex`, `LoLearn.ui`, `LoLearn.views`, as in design section 4.
Copy kana's code and generalise it; no kana words, tables or romaji remain. Then the plumbing so apps can use it like lo-title.

## Do
1. sdk/lo-learn.js:
   - srs: Leitner boxes keyed by any string id: entry [box 0-5, "YYYY-MM-DD" due]; dayKey, addDays, read(src) (drops junk),
     dueList(boxes, today, freshIds, newUsedToday, cap), applyAnswer(entry, right, today), streakAfter, liveStreak. Same WAIT
     [1,2,4,8,16] and CAP 8 as kana. No kana migration code.
   - progress: lessons done as string ids in course order; next(order, done), open(order, done, id), finishLesson(prog, id, today)
     -> {les, goal, log}, week(log, today), GOAL = 1, LOG = 14; readProgress(saved) that drops junk.
   - ex: shuffle(list, rng), rng(seed) (a small seeded PRNG, e.g. mulberry32), register(type, {make, check, scored}),
     make(type, ctx, target), check(ex, answer), scored(ex). Built-in types: none (apps register their own).
   - ui: LearnUI.create as it is (fit/present/point/text/button/card/feedback/dialog/...), nav, hit, plus
     wrap(str, w, s) -> lines (English breaks at spaces, a word longer than w breaks by letters, CJK breaks per character,
     no line starts with ，。！？ ), image(x, y, img, crop) where img = {w, h, px: Uint8Array of tone indices 0-3} and
     crop = {y, h} optional, bubble(r, name, lines, opts) (a speaker name tag on an ink strip + wrapped lines on paper,
     optional speaker icon at top right). Keep the 4 tones and putImageData only.
   - views: intro, pick, match, build, done, path from kana's learn-views.js with the kana-only words removed (all text comes in
     T or the model). pick: options may be long text -> a button shows up to 2 wrapped lines at scale 1; when options are long the
     grid becomes one column. build: tiles are words of different widths (tile width = text width + 10), flowed and wrapped.
     New: scene(s, m, T) (picture band on top: m.pic, cropped from the middle when the screen is short so the bubble and up to 3
     option keys fit on 165x179; bubble with m.line {name, en, zh}; when m.choices is set, option keys replace the zh line),
     reply(s, m, T) (another's line in a bubble + 3 option keys), fill(s, m, T) (a sentence with 1-2 gaps drawn as ruled blanks,
     4 word tiles under it, check key). Every view returns [{id, r}] like kana's, and the answer bar / quit dialog via finish().
2. sdk/lo-learn.versions.json: {"0.1.0": "<sha256 of sdk/lo-learn.js>"}.
3. tools/lo-game-lib.mjs, tools/bundle-app.mjs, tools/check-app.mjs: support `<script data-lo-learn="x.y.z"></script>` exactly as
   data-lo-title is supported (fill from sdk, verify against released versions, exclude from the app-code scan and from appText).
   The font block placement rule stays as it is (lo-learn needs lo-title's font block; document that in the file header).
4. sdk/LO-LEARN.md: a short guide (what each part is, the model fields each view reads, the targets it returns, a 20-line example).
5. tests/lo-learn.test.mjs (node:test, node:vm, small fake canvas like tests/kana-learn.test.mjs): srs and progress rules
   (due order, junk dropped, streak across a missed day, DST-safe addDays), ex rng repeatable, wrap (English, Chinese, long word,
   punctuation), each view returns the expected target ids at 165x179 and at 167x361, and every target lies inside the screen;
   a pick with long options; scene with and without choices. Compare a few pixels, never deepEqual whole pixel buffers.
   Plus a test in tests/ that bundle-app fills a data-lo-learn block and check-app accepts it and rejects a modified copy
   (follow the existing lo-title tests).

## Must NOT change
- anything under registry/apps/ (kana-cards keeps its own copies; no app adopts lo-learn in this part)
- runtime/**, SPEC.md, sdk/pad-shim.js, sdk/dev.html
- sdk/lo-game.js, sdk/lo-title.js, sdk/lo-3d.js and their versions.json files; existing behaviour of bundle-app/check-app for
  lo-game, lo-3d, lo-title and data-src blocks (all current apps must still pass `node tools/check-app.mjs registry/apps/*`)
- docs/decisions.md (Claude writes it)

## Tests to run (only these; never the full `node --test`)
On the Mac each run: `timeout 120 node --max-old-space-size=2048 --test <file>` in the foreground.
- tests/lo-learn.test.mjs
- the existing tests for tools you touched (find them: grep -l "bundle-app\|check-app\|lo-game-lib" tests/*.mjs), e.g. tests/lo-title.test.mjs
- `node tools/check-app.mjs registry/apps/*` must still pass
Commit with a clear message and push to the branch when done.
