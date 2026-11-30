# Part 3b: a warm-up before every scene lesson (owner, 11-30)

The owner's playtest: "before a lesson starts there should be a short vocabulary drill or teaching, not straight
into the game; a complete beginner can't take that." Also: a choice with one right answer must have wrong options
that are plainly wrong (done in the course: 4-1's iced-coffee option is now "I'd like a pizza, please." and the
barista says "Sorry, this is a coffee shop!").

## Course data (done by Claude, do not change)
- Every lesson now has `teach`: 3-6 items `{en, zh}`, the lesson's key words or short phrases, in teaching order.
  tools/learn-course.mjs checks it (3-6 items, each word occurs in the lesson, common words, glyphs) and
  src/course-data.js already carries it.

## The app (registry/apps/english-travel/src/app.js, maybe a small pure helper in its own src file with tests)
1. A lesson run (`kind` "lesson", not review, not the unit test) starts with a new step "warm" before `startPlay`:
   - one lo-learn `views.intro` card per teach item: big English, the Chinese under it, the speaker; the English is
     said once with PAD.say on show (respect run.noAudio / the existing say() throttle); A, the continue key or a tap
     anywhere goes to the next card (keep the 400 ms guard).
   - then one `views.match` board with all the items (English left, Chinese right, shuffled with the run seed);
     wrong pairs flash and stay, right pairs lock; when all are paired, go on to the scene (startPlay).
   - the top bar's progress shows the warm-up as part of the lesson (count the cards + 1 match in run.total, or
     give the warm-up its own pips; whichever reads cleanly at 165 x 179).
   - B / the quit key during the warm-up opens the same quit dialog as in the scene.
2. Replaying a lesson that is already done still shows the warm-up, but put a "skip" key on the first card
   (跳过 / Skip, the T strings in both languages) so returning learners can go straight in. Not on a first run.
3. Every teach word goes into the phrasebook? No: leave the phrasebook as it is.
4. Tests: a unit test for the warm-up's sequence (cards then match then play) on the real course data, and the e2e
   for 4-1 at 331 x 359 must pass through the warm-up (cards, match) before the first scene line. Keep all 44 css
   targets. Update `window.__et` / the test hook if the e2e needs the step name.
5. After changes: `node tools/bundle-app.mjs registry/apps/english-travel`, `node tools/build-index.mjs`,
   `node tools/learn-course.mjs registry/apps/english-travel --check`, the app's tests and e2e, check-app.

Same rules as before: dev run, read-only review run, fixes; memory cap and 120 s timeout on node tests (e2e may
need longer, keep a hard timeout); never push to main; don't touch sdk/, tools/ or course/*.json (tell me if the
kit or the data needs a change). Report files, tests, review findings and the DeepSeek token table.
