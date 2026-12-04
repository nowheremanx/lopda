# Brief J1: lo-course 0.3.0 (gloss follows the UI language, profiles.ja) + learn-course (gloss pair, Japanese)

Branch `claude/project-thread-ae48p2`, Mac worktree `../lopda-japanese`. Design: docs/design/japanese-travel.md
sections 1 and 3; dialogues (not needed for this part): docs/design/japanese-travel-content.md.
The French course (another thread) will add `profiles.fr` on top of this, so the gloss-pair parts must not know
anything about Japanese.

## Part P1: sdk/lo-course.js 0.3.0 (additive only)

1. **gloss "ui"**. A profile may say `gloss: "ui"`: every line, phrase, option, wrong sentence, oops, react and teach
   item then carries both `zh` and `en`. `setup({profile, ext, lang})` (and `LoCourse.app`, which passes `PAD.lang`,
   falling back to "en" when PAD.lang is not "zh") resolves it: a shallow copy of the profile with `gloss` set to the
   UI language and `fits.gloss` taken from `fits.glossBy[lang]` when the profile has `glossBy` (zh 12, en 40, the
   numbers profiles.en and profiles.zh use today). Every module keeps reading `P.gloss`; nothing else changes.
   `LoCourse.profile()` returns the resolved copy. A profile without "ui" is used as given (same object).
2. **hook pairs**. A teach item's `hook` may be `{zh, en}`; the warm-up card takes `hook[lang]` (missing or empty:
   no hook line). A string hook works as today.
3. **seg profiles**. Factor the Han profile into `segProfile(opts)` (target, gloss, reading, isWord, say, fits,
   limits, marks); `profiles.zh = segProfile({...})` must behave byte for byte as today (same functions' results;
   add a test that runs the existing zh profile assertions against it). Export it as `LoCourse.segProfile`.
4. **profiles.ja** = segProfile with target "ja", gloss "ui", reading "ro", say {lang: "ja"},
   isWord: one or more of hiragana, katakana (incl. ー) or CJK ideographs; marks: the zh marks plus 「」『』・ー is NOT a
   mark (it is part of katakana words); fits {words: 5, chars: 18, glossBy: {zh: 12, en: 40}};
   limits {option: 10, optionPy: 24, sentence: 12, hook: 16, line: 20} (provisional: the course-fit gate will
   tune them in J3). Readings join with a space when a gap spans several seg words, as zh does.
5. VERSION "0.3.0"; header comment documents gloss "ui", hook pairs, segProfile and profiles.ja;
   sdk/LO-COURSE.md gets a short section "A course for two audiences" (gloss "ui").
   Add both hashes to sdk/lo-course.versions.json (`node tools/bundle-app.mjs --hash`), rebundle
   english-travel and chinese-travel, `node tools/build-index.mjs` (english-travel and chinese-travel versions do
   NOT change unless check-app demands it; if it does, bump patch only and say why).

Tests (only these while working): tests/lo-course*.test.mjs (add: ui gloss resolves for zh and en, hook pair,
segProfile zh equivalence, profiles.ja words/readingOf/isWord on 「駅はどこですか」 with seg), tests/english-travel.test.mjs,
tests/chinese-travel*.test.mjs, tests/repo.test.mjs, tests/tools*.test.mjs if any touch versions.
Then the pixel proof: `node tests/course-shots.mjs` capture on main (worktree) and on the branch for
english-travel and chinese-travel, compare: 0 differences.

## Part P2: tools/learn-course.mjs

1. course.json may say `{"target": "ja", "gloss": "ui"}`; `gloss: "ui"` is independent of the target (French will
   use `{"target": "fr", "gloss": "ui"}` later): every gloss-bearing object must have non-empty `zh` and `en`; a hook
   may be a string or `{zh, en}`, each at most limits.hook characters. Write this as one helper used for any target.
   Without `gloss` the en and zh courses are checked exactly as today (their course-data.js byte-identical).
2. target "ja": target text in `ja`, reading in `ro`, words in `seg` ([ja, ro] pairs, marks left out).
   Checks: seg joined equals `ja` with the marks removed; each seg reading matches /^[a-zāīūēō']+(-[a-z]+)?$/ (one word,
   lowercase; `-sama` style suffix allowed); `ro` lowercased with its marks removed equals the seg readings joined
   with spaces; `ro` starts with a capital; length limits from profiles.ja.limits (read from sdk/lo-course.js like
   profiles.zh is today), counting characters without marks; gaps must be a seg word or a run of seg words; no
   5000-word list, no Unihan readings. The ja text is drawn with the phone font (like zh): only glosses are measured
   in lopix12 (zh gloss: the zh rules of english-travel's gloss; en gloss: the zh course's English rules).
3. Tests: tests/learn-course.test.mjs gets fixtures for a ja lesson (good and each failure) and for gloss "ui" with a
   missing en; existing assertions unchanged.

## Must NOT change
- Any pixel, text, save key or save format of english-travel, chinese-travel, kana-cards (course-shots 0 diff;
  kana's lo-learn pixel tests untouched).
- sdk/lo-learn.js, runtime/, SPEC.md, sdk/lo-title.js, existing course JSON.
- Existing behaviour of profiles.en and profiles.zh, and existing test assertions.
- No new app yet (J3 makes registry/apps/japanese-travel).

## Mac safety
Node tests with `--max-old-space-size=2048` and a hard timeout of about 120 s each, never in the background.
Never the full `node --test` (CI runs it). Commit after each part; Claude pushes.

## Numbers taken elsewhere (12-04)
French PR #571 has runtime 1.10.0 and decisions.md §94. This work changes no runtime; if it adds a decisions
section, use §95 (whoever merges second renumbers).
