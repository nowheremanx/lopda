# Brief: move 五十音图 / Kana (registry/apps/kana-cards) onto sdk/lo-learn.js

Issue #555. Base: main after PR #558 (lo-learn 0.2.1, EN Trip 1.1.0, kana 2.1.1) is merged.
Branch: claude/project-thread-oebapx. Foreman: Claude. Coder: opencode on the owner's Mac.

## Goal
Kana stops carrying its own copy of the learning kit (src/learn-ui.js, src/learn-views.js) and uses the shared
`<script data-lo-learn="...">` block like english-travel. Kana then gets lo-learn's later fixes for free
(momentum scrolling on the path via LoLearn.ui.fling, guard(ms), long-press / no-select guard, 3-line prompt card).

## What moves, what stays
| Part | Now | After |
|---|---|---|
| learn-ui.js (canvas, tones, lopix12, fine text, cover/flatten, nav/hit) | app | deleted; LoLearn.ui |
| learn-views.js intro/pick/match/build/done/path | app | deleted; LoLearn.views |
| learn-views.js `trace` (描红 screen) | app | stays in the app as src/trace-view.js, drawn with LoLearn.ui primitives |
| opts.big: the 16-dot kana font (src/kana16.js), lineH, baseline sharing | app's learn-ui | ADD to lo-learn as a generic option of LoLearn.ui.create (any app may pass an extra bitmap font for some characters; future Korean/Japanese trips need it). Bump lo-learn to 0.3.0 |
| kana16.js, strokes.js, trace.js, exercises.js, course.js, cover.js, layout.js | app | unchanged |
| srs.js, lesson.js (save v4, stats, newDay, migrate) | app | UNCHANGED in this PR. They hold kana's save format; swapping them to LoLearn.srs/progress risks user data for no visible gain. |

Step 0 (before writing code): list every difference between kana's learn-ui/learn-views and LoLearn.ui/views
(function by function: signature, drawing, T strings, targets). Commit the list as .briefs/kana-diff.md. Each kana-only
behaviour must either exist in lo-learn already, be added to lo-learn generically (0.3.0), or be kept app-side.
Stop and report if a difference needs a choice that changes how a kana screen looks.

## Must NOT change
1. Kana's save: key `kana-cards-state`, SAVE_V 4, every field and migration. Old saves load identically
   (tests/kana-srs.test.mjs, tests/kana-learn.test.mjs stay green, untouched except imports if needed).
2. Kana's screens. Prove it: tests/runtime-style screenshot capture of every kana screen (home, table, card, path
   both scripts, lesson intro/pick/listen+no-audio/match/build/answer bar right+wrong/quit dialog/done, review done,
   trace watch/trace/write) BEFORE (main) and AFTER, at 331x359 and 390x664 (iPhone), compared pixel by pixel.
   Allowed differences only where lo-learn 0.2.x intentionally changed a part (e.g. 3-line prompt card); list each
   with before/after images. Anything else must be identical.
3. english-travel (EN Trip): do not rebundle it; its block stays 0.2.1 and its tests stay green. lo-learn 0.3.0 must be
   a pure addition (opts.big absent = exactly 0.2.1 output); prove with tests/lo-learn tests + one EN Trip e2e run.
4. Kana content, strings, tap targets (window.__kana.targets()), the d-pad/keys behaviour, "buttons": false.

## Rules
- ES5, comments say why. lo-learn: bump VERSION to 0.3.0, add both hashes (`node tools/bundle-app.mjs --hash`) to
  sdk/lo-learn.versions.json, re-run the bundler on kana-cards only, then `node tools/build-index.mjs` and
  `node tools/check-app.mjs registry/apps/*`. Bump kana to 2.2.0 (manifest).
- Mac safety: every node test as `timeout 120 node --max-old-space-size=2048 --test <file>`, foreground, never
  deepEqual pixel buffers (compare with Buffer.compare). Every Playwright script uses launchChromium from
  tests/helpers.mjs (muted, speech stand-in); never pw.chromium.launch.
- Run only focused tests: kana-*.test.mjs, lo-learn tests, e2e-kana-cards, e2e-english-travel. Never the full suite.
- Commit and push after each part. Put screenshots in .briefs/shots/ during work (removed before merge).
- Record wall time and token usage per run.

## Parts
A. Step 0 diff list. B. lo-learn 0.3.0 opts.big (+ test that omitted opts.big is byte-identical output).
C. kana on LoLearn (delete learn-ui/learn-views, add src/trace-view.js, rebundle). D. Screenshot comparison + report.
