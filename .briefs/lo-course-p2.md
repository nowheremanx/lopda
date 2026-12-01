# Brief: lo-course P2 + P3 (spec: docs/design/lo-course.md; same "Must NOT change" list as lo-course-p0-p1.md)

## Decisions on the P1 open points (Claude, foreman)
1. storePick's "water" rule -> ext: add `ext.pickValue(line, opt, value)` (returns the value to store; default returns value
   unchanged); english-travel's trip.js keeps the water rule. The "tip" key stays in the library (`free: "tip"` is part of
   the course JSON format).
2. `free: "tip" | "menu"` kinds stay in the library. OK.
3. map.optionSub: drop the unused `unit` parameter only if no test asserts on it; otherwise leave it, note it in LO-COURSE.md.
4. lessonWords' "length < 2 or starts with a digit" filter -> `profile.wordOk(w)`; profiles.en keeps today's rule exactly.
5. ", " joins of fill answers: display text, leave as is. OK.
6. "pick" fallback: keep. OK.
7. Output keys en/zh (exercises, Play.current, warm cards): keep for now. Document in LO-COURSE.md that `en` means
   "target" and `zh` means "gloss" in these objects; the Chinese course will decide later. Do not rename now.

## P2: LoCourse.app (design section 2 and 4)
- Move app.js's flow and screens into LoCourse.app(opts): canvas, title (lo-title card), path, warm-up, scene play
  (line / choice / oops / free / serve), drill, photo card, phrasebook, review, unit quiz, quit dialog, save/load,
  voice (through profile.say), LoLearn.leave / back handling (decisions.md sections 90-91), window.__et test hooks
  (keep the same name and shape so e2e is untouched; allow opts.testHook name, default "__et").
- New York only stays in the app through ext: DEFAULT_PICKS, bill / money / tipPct, receipt (receiptOn/Data/draw),
  dishLabel, pickKey, pickValue. Rule: price, tax, tip amount, receipt, New York or a dish name -> ext; else library.
  Move first, then split; never "improve" while moving.
- LoCourse.art: pen, person, restArm, reach, steam, stars, ellipse, digits, serveBoxes/Place/Spots/Draw. Scenes.pen and
  Scenes.kit stay and point at LoCourse.art; scenes-u1..u6 unchanged; dishes stay in the app.
- english-travel src/app.js ends up as configuration: TXT, TRIP, ext, and one LoCourse.app({...}) call.
- Same checks as P1, plus course-shots compare vs the main baseline: 0 differing files. Report sizes.

## P3: docs and release
- sdk/LO-COURSE.md: how to make a new scene course (course JSON, learn-course, scenes with LoCourse.art, profile, ext,
  blocks needed: data-lo-title, data-lo-learn, data-lo-course; the checks to run incl. course-shots). Written for other
  agents to copy; short, with a minimal example.
- CLAUDE.md layout: add sdk/lo-course.js + LO-COURSE.md and tests/course-shots.mjs in one line each.
- docs/decisions.md: new section 92 "场景课程播放器搬进 SDK：lo-course 0.1.0" (Chinese, short: why a separate block,
  what moved, profile/ext, how pixel identity was proven). Check the next free number first.
- english-travel manifest version 1.3.0; node tools/build-index.mjs.
- Delete .briefs/ in the last commit.
Stop after P3 and report like last time.
