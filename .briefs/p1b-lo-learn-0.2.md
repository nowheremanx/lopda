# Brief P1b: lo-learn 0.2.0, the Kana 2.1 screen fixes (issue #555)

Branch: claude/project-thread-kcg0uf (PR #553; main with kana 2.1 is merged in). Do this after P2.
Read first: issue #555 (text copied below in short), docs/decisions.md section 86, and the kana 2.1 diff of the app-local kit:
`git diff 6280c98 origin/main -- registry/apps/kana-cards/src/learn-ui.js registry/apps/kana-cards/src/learn-views.js`.
That diff is the reference implementation; port it into sdk/lo-learn.js (LoLearn.ui / LoLearn.views), generalised, not kana-specific.

## Port (owner-approved on iPhone)
1. Fine text: any text drawn at scale >= 2 (and an opt-in per call for scale 1, off by default) is typed in the phone's font at device
   resolution, thresholded at alpha 128 into one tone and laid over the LCD in present(). A whole text() call is one line in the font's
   own spacing, centred on the box lopix12 measures for it (may spill one letter gap each side; scaled down only past that).
   The scratch canvas uses getContext("2d", {willReadFrequently: true}). Without document.createElement (Node tests) it falls back to dots.
2. cover(x, y, w, h) hides only the covered part of fine text (answer bar, path bands); flatten() only for the dimmed dialog.
3. Answer bar: paper for right and wrong, ink top line; right has a tick before its word; wrong adds a dithered edge.
   Option keys after a check: right = MID face with a tick in its corner; wrong = MID face with a strike line.
4. bottomGap(): 18 LCD px when H >= 240, else 4; every bottom key (continue, check, the bar's key) sits that far up.
5. Tap anywhere to go on: views with a continue key (intro, the answer bar, done, scene lines) also return a full-screen target id
   "anywhere" listed last (hit() returns the topmost first, so real keys still win); document that apps ignore taps for 400 ms after the
   screen changes (put a helper LoLearn.ui.guard(ms) that apps can call: returns a function telling whether a tap may count).
6. "No audio" / 不方便听 key on listening exercises (pick with autoSay and no big text): an extra target "noaudio" under the hear card;
   the label comes from T.noAudio. The view only draws it; the app decides what it does (document: the session turns later listening
   questions into reading ones, not saved).
7. Keep the 0.1.1 whole-pixel fix (dot, dither) and add the same floor to any other direct buf write.

## Version
VERSION "0.2.0", header comment, sdk/lo-learn.versions.json keeps 0.1.0 and 0.1.1 and adds 0.2.0, LO-LEARN.md updated (new calls,
the 400 ms rule, PAD.say spacing: once a second, "unavailable" also means "too soon", count only repeated misses as no voice).

## Must NOT change
registry/apps/** (kana-cards moves onto the SDK later, in its own part), runtime/**, SPEC.md, other sdk libraries, tools/** except
nothing, the learn-course tool from P2.

## Tests
Extend tests/lo-learn.test.mjs: bottom keys at H - bottomGap - h on 165x179 and 167x361; "anywhere" is last and hit() on a key still
returns the key; noaudio present only on listening picks; right/wrong option styles (a few pixels); cover() leaves fine text outside the
box; guard(). Run only `perl -e 'alarm 120; exec @ARGV' node --max-old-space-size=2048 --test tests/lo-learn.test.mjs` and
`node tools/check-app.mjs registry/apps/*`. Same dev -> scoped review -> verify -> fix process as P1; commit, push (merge, never force).
