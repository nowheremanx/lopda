# P4a: the app plays all six units (framework only, no new lessons)

Branch base: `claude/project-thread-5lfp07`. App: `registry/apps/english-travel`. Read first: `docs/design/english-travel.md`
(sections 1-3 and the unit-quiz section), `docs/decisions.md` section 88, `sdk/LO-LEARN.md`.
Today the app is built for unit 4 only (`TEST_ID = "u4-test"`, `unitName: "4 吃"`, `data.picks.u4`, units 1-3/5/6 drawn as
"soon" signs). Units 1, 2, 3, 5, 6 are being written in parallel as `course/u<N>-<k>.json` + `src/scenes-u<N>.js`. Make the
app play whatever units `COURSE.units` holds, exactly the way it plays unit 4 now.

## Do
1. Units come from `COURSE.units` (`[{unit, lessons:[ids]}]`, from tools/learn-course.mjs). For each unit that has lessons:
   its order is its lessons then `u<N>-test` (the unit quiz; only when the unit has 2+ lessons). The TRIP table keeps the
   six names; a unit with no lessons stays a "soon" sign as today.
2. Unlocking: inside a unit, lessons open one after another (today's rule, `LoLearn.progress.next(unitOrder, done)`);
   **every unit is open from the start** (a traveller may want "eating" before "arrival"). Each unit has its own "now" stone.
3. Title's 学习 status: the first unfinished stop in trip order, "1 抵达 · 第 2 课" / "1 Arrival · Lesson 2"; the quiz stop
   says the quiz; everything done -> "全部学完" / "All done". The path opens scrolled to that stop (as today for unit 4).
4. Unit quiz per unit: `UnitTest.build` gets a course of that unit's lessons only. Texts take the lesson count:
   zh "{n}课的词句混在一起考" with Chinese numerals (三课 / 四课), en "Phrases from all {n} lessons"; badge
   "单元 {u} 过关" / "Unit {u} passed"; the badge sub line likewise. Each unit's sign turns ink when ITS quiz is done.
5. Everything that says "4" today follows the run's unit: `unitName` (the part card sub line), the path's sign painter
   (`drawUnitSign` must use each unit's real stop count and paint every passed unit), `scenePicks()` reads
   `data.picks["u" + unit]` of the lesson being played (not always `u4`).
6. The tip pad: the money under "15%" etc. is unit 4's bill (4-2's order). Show that sub line only in unit 4
   (other units may use `free: "tip"`, e.g. a taxi; they show the label alone). The bill / receipt code stays unit 4 only.
7. Phrasebook and review: all units' phrases; the phrasebook groups by unit with a unit header row (unit order), as
   the path does. Reviews mix all units (no change if already so).
8. Tests: `tests/english-travel.test.mjs` and `tests/e2e-english-travel.test.mjs`. Add tests that build a fake course with a
   second unit (e.g. two tiny lessons of unit 1 reusing the cafe scene, inside the vm, not on disk) and check: order per
   unit, both units open, title status, quiz per unit with the right lesson count text, badge per unit, scenePicks per unit,
   tip pad sub line only in unit 4. Keep every existing test passing unchanged unless a test hard-codes "only unit 4"
   behaviour that this brief changes (say which in your report).

## Must NOT change
- `course/*.json`, `course/ids.json` (no lesson content), `src/scenes.js` drawings, `src/play.js` / `src/drill.js` behaviour.
- The save format (`SaveDoc.V` stays; old saves with unit 4 progress keep it: no migration needed, ids are global).
- `sdk/lo-learn.js` and its versions.json, `tools/**` (except nothing), other apps, runtime, SPEC.
- Unit 4's screens: with only unit 4 in the course, every screen looks the same as now except texts that now come from counts.

## Run (only these; Mac: `timeout 120 node --max-old-space-size=2048 --test <file>`)
- `node tools/learn-course.mjs registry/apps/english-travel && node tools/bundle-app.mjs registry/apps/english-travel`
- `node tools/check-app.mjs registry/apps/english-travel`
- `tests/english-travel.test.mjs`, `tests/learn-course.test.mjs`, `tests/e2e-english-travel.test.mjs` (needs Playwright; timeout 300)
- Never the full `node --test`.
Commit on your worktree branch with a clear message; report files changed, tests run with results, tokens and wall time.
