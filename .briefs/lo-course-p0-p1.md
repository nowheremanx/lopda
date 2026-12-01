# Brief: lo-course P0 + P1 (read docs/design/lo-course.md first; it is the spec)

Branch: claude/project-thread-ft9mof. Work in your own worktree ../lopda-lo-course. Commit and push after each step.
Run node tests on the Mac as `timeout 120 node --max-old-space-size=2048 --test <file>` (gtimeout / perl alarm on macOS),
foreground only; never deepEqual pixel buffers (compare with Buffer.compare). Playwright scripts use launchChromium from
tests/helpers.mjs.

## Must NOT change
- registry/apps/kana-cards/**, sdk/lo-learn.js, sdk/lo-learn.versions.json, runtime/**, SPEC.md
- registry/apps/english-travel/course/*.json, src/course-data.js (must stay byte-identical when regenerated),
  src/scenes*.js, src/cover.js, any UI text, the save key "english-travel-state" and the save format
- any pixel of any english-travel screen, any target id
- assertions of existing tests (only file paths they read may change)

## P0: tests/course-shots.mjs (on main's code, before any move)
A Playwright tool like tests/runtime-shots.mjs: `capture <repoRoot> <outDir>` and `compare <dirA> <dirB>`.
It opens sdk/dev.html?app=registry/apps/english-travel with a fixed clock and seeded Math.random, and screenshots every
screen listed in docs/design/lo-course.md section 5 step 4, at 331x359 and 390x844. Reuse the helpers and the driving code of
tests/e2e-english-travel.test.mjs where you can. Save PNGs with stable names; compare pixel by pixel and print each differing
file. Capture twice on the same tree: both captures must be identical (prove it is deterministic). Commit the tool only,
never the PNGs (put them under /tmp).

## P1: pure modules into sdk/lo-course.js 0.1.0
1. New sdk/lo-course.js (ES5, one IIFE, global LoCourse, VERSION "0.1.0"). Move into it, as LoCourse.play / drill / warm /
   parts / map / save / quiz, the code of english-travel src/play.js, drill.js, warmup.js, parts.js, coursemap.js,
   savedoc.js, unittest.js. Behaviour identical.
2. LoCourse.profiles.en per design section 3: every place that reads the target language or the gloss, splits words,
   normalises, joins tokens, checks build fits or picks the first word goes through the profile. No `.en`/`.zh` literal
   left for target/gloss (cast names by UI language stay as they are).
3. ext per design section 4 for play/map: prices, TAX, bill, money, tipPctOf, COURSE_OF stay in the app
   (a small src/trip.js or inside app.js) and are passed in; the library has no dollar, tax or tip.
4. english-travel: delete the moved src files, add `<script data-lo-course="0.1.0"></script>` after the lo-learn block,
   app.js calls LoCourse.* (keep the old global names as thin aliases inside app.js if that keeps the diff small).
5. Tooling: tools/lo-game-lib.mjs (LIBC, LIBC_BLOCK, stripped copy), tools/bundle-app.mjs (fill the block, --hash prints it),
   tools/check-app.mjs (verify against sdk/lo-course.versions.json; error if lo-course is present without lo-learn and
   lo-title blocks), sdk/lo-course.versions.json with both hashes; tests/repo.test.mjs or wherever lo-learn's released-hash
   rule lives gets the same rule for lo-course.
6. tests/english-travel.test.mjs reads sdk/lo-course.js (and the app's remaining src) instead of the moved files;
   no assertion changes. Add tests/lo-course.test.mjs only for the profile/ext seams (small).
7. Run: node tools/bundle-app.mjs registry/apps/english-travel; node tools/check-app.mjs registry/apps/*;
   node tools/build-index.mjs; the english-travel, learn-course, lo-learn, repo, tools tests;
   tests/e2e-english-travel.test.mjs; then course-shots capture on this tree and compare with the P0 capture from main:
   must be 0 differing files. Report the stripped size of english-travel before and after (check-app prints it).

Stop after P1 and report: commits, test results, shots compare result, sizes, and every place you were unsure whether
something is "New York only" (ext) or generic.
