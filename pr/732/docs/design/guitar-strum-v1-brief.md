# 吉他扫弦课 v1: build brief (for the coding agent)

> Superseded on 2026-12-04: Part A was built (0.2.0); the owner then changed direction (see guitar-strum.md, "0.3.0").
> Parts B-D are on hold.

Design: `docs/design/guitar-strum.md` (read sections 1, 2, 2.1, 2.2, 3, 4 first). The prototype 0.1.4 in
`registry/apps/guitar-strum/` works and is the base: keep its judge, calibration, sound and metronome.
Work on branch `claude/project-thread-e11lja` (PR #567). Commit and push after each part.

## Must NOT change

- Anything outside `registry/apps/guitar-strum/`, `tests/guitar-strum.test.mjs`, `tests/e2e-guitar-strum.test.mjs`,
  `docs/design/guitar-strum*.md`, `registry/index.json` (regenerated only). No runtime, SPEC, sdk, chord-book or other app.
- `Rhythm.judge`, `Rhythm.windows`, `Rhythm.calibrate` behaviour (their tests must keep passing unchanged), the
  calibration flow, the metronome page, `Guitar.*` sound code (only add functions if needed).
- The save stays compatible: `{v:1, cal, best, metro}`. Old `best` keys `eighths`, `folk`, `chuck` map to the new
  levels 1-2, 2-2, 4-2 on load (keep their stars).
- Four tones only, no emoji, no square-wave sounds, all text zh + en through `T(zh, en)`.
- Chords: only Em, G, C, D, Am (`Rhythm.CHORDS`); chapters 1-3 use Em and G only, changing every 2 bars at most.

## Part A: the course and the path

- `src/rhythm.js`: replace the three `LESSONS` with the chapter 1-5 level list from design section 2 (ids like `1-1`),
  each `{id, chapter, zh, en, tipZh, tipEn, bar, chords, bpm, pass}`; a chapter test `{test: true, from: [ids]}`
  switches pattern every 2 bars. 1-4 "数出来" shows only the counts on the grid (no arrows) during practice.
- Bars of 16 slots for chapter 5 (sixteenths): `bar` may be 8 or 16 letters; `timeline`, `count` (1 e & a),
  the learn grid and the lane follow the length. In a 16-slot bar, even slots are down, odd up.
- Unlock: a level opens when the one before has 1 star; the first level of a chapter opens when the previous
  chapter's test (or last level) has 1 star. Practice "pass": 1 star at the level's `pass` BPM or faster.
- Home becomes the path: chapters as headed groups, each level a row with its arrows, stars and best BPM, locked
  rows dimmed and not tappable, the next level marked. Keep 节拍器 / 校准 at the foot.
- Unit tests: every level parses, directions by slot, 16-slot timeline spacing, unlock rules, old-save mapping.

## Part B: 用 (play along, speed up)

- From the result screen ("用起来"), and from the learn screen once the level has a star: the level's pattern over its
  chords, rounds of 4 bars with no pause between them; each round with rate >= 80% and extra <= 1 adds 6 BPM, the
  first failed round ends the run. Big current chord name, the bar's grid, a bar chart of rounds as in mockup 5.
  Best BPM saved per level (`best[id].top`). Unit-test the round logic as a pure function in rhythm.js.

## Part C: 回声 (echo) chapter, chapter 6 in v1

- Design section 2.2: 5 levels, 6 phrases each, from a hand-written phrase table in rhythm.js (1 or 2 bars of the same
  8-letter notation). Listen once (grid hidden, the guitar plays, count-in clicks), then the player plays it back
  right after a one-bar count-in; judged with the same judge; after it, show the right grid and the player's taps.
  A level's stars come from the mean rate of its 6 phrases.

## Part D: 听写 (daily review)

- After a level gets a star, its pattern joins a review box (Leitner boxes 1-5 by day, own small code in rhythm.js,
  saved as `review`). Home shows "复习 N" when patterns are due; a review is up to 8 questions: the guitar plays 2 bars
  of a pattern, pick it from 4 learned patterns (shown as arrows). Right moves it up a box, wrong back to box 1.

## Tests (run only these while working, each with a hard limit on the Mac)

```sh
timeout 120 node --max-old-space-size=2048 --test tests/guitar-strum.test.mjs
timeout 300 node --max-old-space-size=2048 --test tests/e2e-guitar-strum.test.mjs   # extend it for each part
node tools/bundle-app.mjs registry/apps/guitar-strum && node tools/check-app.mjs registry/apps/guitar-strum
node tools/build-index.mjs   # after each part, then commit registry/index.json
```

Never run the full `node --test`. Browser tests use `launchChromium` from tests/helpers.mjs. Every new screen fits
331x359 with buttons inside the frame (the e2e `fits` helper), in zh and en. Bump the manifest version per part
(0.2.0 A, 0.3.0 B, 0.4.0 C, 0.5.0 D).
