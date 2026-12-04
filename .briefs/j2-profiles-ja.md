# Brief J2: lo-course 0.3.1 (segProfile, profiles.ja) + learn-course target "ja"

Repo: this directory (Lo-PDA). Read CLAUDE.md first. Branch already set up; do NOT run git commit/push (the
dispatcher commits). Scratch files only under tmp-playtest/ (delete before you finish).
Background: docs/design/japanese-travel.md sections 1 and 3. lo-course 0.3.0 (already in this tree) added
`gloss: "ui"` (setup resolves P.gloss to the UI language) and hook pairs {zh, en}; read the header of
sdk/lo-course.js and sdk/LO-COURSE.md section "A course for two audiences". tools/learn-course.mjs already exports
checkGlossPair(ctx, where, obj, teach) and checkHook(ctx, where, hook) and parses course.json "gloss": "ui"
(glossOfMeta) - use them, do not write new gloss checks.

## Part A: sdk/lo-course.js 0.3.1 (additive only)

1. Factor the Han profile into `segProfile(opts)` (opts: target, gloss, reading, isWord, say, fits, limits, marks
   RegExp). `profiles.zh = segProfile({...})` must behave exactly as today: same words / readingOf / clean / norm /
   textKey / join / wordChar / isWord / wordOk / first results. Export as `LoCourse.segProfile`.
2. `profiles.ja = segProfile({target: "ja", gloss: "ui", reading: "ro", say: {lang: "ja"},
   isWord: one or more hiragana / katakana (U+3040-U+30FF, includes ー) or CJK ideographs (U+4E00-U+9FFF, also 々),
   marks: the zh marks but NOT ー and NOT ・ (they are inside katakana words; keep ・ out of marks only if the zh
   marks contain it: zh marks contain "·" U+00B7, which is a different character, so just make sure ー U+30FC and
   ・ U+30FB are not marks for ja), fits: {words: 5, chars: 18, glossBy: {zh: 12, en: 40}},
   limits: {option: 10, optionPy: 24, sentence: 12, hook: 16, line: 20}})`.
   readingOf: a gap spanning several seg words joins their readings with a space (as zh does).
3. VERSION "0.3.1"; header comment line 1 and the profile section mention segProfile and profiles.ja (ja: target
   text in `ja`, reading `ro` = Hepburn romaji, words from `seg` [ja, ro] pairs). LO-COURSE.md: a short paragraph.
4. Add both hashes to sdk/lo-course.versions.json (`node tools/bundle-app.mjs --hash` prints them). Update the
   version string in tests/lo-course.test.mjs (header test) and tests/lo-course-tools.test.mjs. Then change
   `data-lo-course="0.3.0"` to "0.3.1" in registry/apps/english-travel/index.html and chinese-travel/index.html,
   run `node tools/bundle-app.mjs registry/apps/english-travel` and the same for chinese-travel, then
   `node tools/build-index.mjs`, then `git checkout registry/index.json` hunks that are NOT english-travel or
   chinese-travel (only their sha256/bytes may change). App versions do not change.
5. Tests in tests/lo-course.test.mjs (append): segProfile zh equivalence (build a profile with segProfile and the zh
   options and compare results of every function against LoCourse.profiles.zh on several inputs incl. seg sources);
   profiles.ja on {ja: "駅はどこですか？", ro: "Eki wa doko desu ka?", seg: [["駅","eki"],["は","wa"],["どこ","doko"],["です","desu"],["か","ka"]]}:
   words, readingOf("どこ"), readingOf("ですか") === "desu ka", isWord("ラーメン") true, isWord("A") false,
   clean("ラーメン！") === "ラーメン"; setup({profile: profiles.ja, lang: "en"}) gives gloss "en", fits.gloss 40.

## Part B: tools/learn-course.mjs target "ja"

course.json `{"target": "ja", "gloss": "ui"}` (ja requires gloss "ui"; error otherwise). The limits come from
profiles.ja in sdk/lo-course.js, loaded like loadZhProfile does (add loadProfile(name) or a ja twin). For a ja course:
- Every gloss-bearing object (line, then line, wrong sentence, oops, alt, react, free line title, option that is
  said, phrase, teach item) has its target in `ja`, reading `ro`, words `seg`, and both glosses checked with
  checkGlossPair (teach: teach=true). Teach hooks through checkHook. Mirror where the zh branch calls
  checkTargetZh: add a `checkTargetJa(ctx, where, roWhere, text, obj, maxChars)` and call it in the same places
  (follow every `if (ctx.zh)` branch; a ja course is NOT ctx.zh; add ctx.ja and make each branch three-way).
  Things that are zh-only (pinyin syllables, readings table, tone drills, SHOW_KEYS_ZH, COURSE_OF_ZH) do not apply.
- checkTargetJa: `ja` non-empty string, no lopix12 glyph check (phone font), no "</script";
  `seg` is an authored array of [ja, ro] string pairs (the tool does NOT generate seg for ja, unlike zh);
  seg's ja joined equals `ja` with marks removed (use profiles.ja.clean on the whole text); each seg reading matches
  /^[a-zāīūēō']+(-[a-zāīūēō']+)*$/ ; `ro` non-empty, starts with a capital letter (after any leading mark), and
  ro lowercased with its punctuation (. , ! ? : ; ... and quotes) removed and spaces collapsed equals the seg
  readings joined by single spaces (a hyphen inside a word is part of it); ro is drawn in lopix12, so its glyphs
  are checked (ō ū etc. must exist; report missing ones). Length: ja without marks at most maxChars characters
  (line: limits.line; keys the learner taps: sentenceLimit(ctx) using limits.sentence; menu option label:
  limits.option with ro at most limits.optionPy).
- Gaps (`gap`) must be a seg word or a run of consecutive seg words of that line. An order drill's line has at
  most fits.words seg words. No 5000-word list, no reading table. Phrase ids and ids.json record the `ja` text
  (as zh records zh). course-data.js header: "/* Japanese travel course data; generated by tools/learn-course.mjs
  -- do not edit. */". Header comment of the tool: one paragraph describing the ja mode.
- Pick keys for ja menus: free lines' ext.pickKey is the app's; in the tool, a ja free line's notebook key comes
  from an explicit `"key"` field on the free line if present, else the existing English rules on its `en`.
  (Keep it minimal; unit 4 has no free menus in the first draft.)
- Tests: new tests/learn-course-ja.test.mjs in the style of tests/learn-course-zh.test.mjs (writeApp with
  course.json {target:"ja", gloss:"ui"}, a small valid lesson with scenes stub; it passes and writes course-data;
  then one failing fixture each: missing en gloss, seg not matching ja, ro not matching seg, lowercase ro start,
  bad seg reading "Eki", gap not a seg run, line over limit, hook pair too long, ja without gloss ui).
  Existing tests unchanged and still passing.

## Must NOT change
- Any behaviour, pixel, text, save of english-travel, chinese-travel, kana-cards; existing en/zh learn-course
  results (their course-data.js byte-identical: run `node tools/learn-course.mjs registry/apps/english-travel --check`
  and the same for chinese-travel, both must exit 0).
- sdk/lo-learn.js, runtime/, SPEC.md, sdk/lo-title.js, existing course JSON, existing test assertions.

## Verify (only these; each with `node --max-old-space-size=2048 --test --test-timeout=120000 <file>`, never in
the background, never the full `node --test`)
tests/lo-course.test.mjs tests/lo-course-tools.test.mjs tests/learn-course.test.mjs tests/learn-course-zh.test.mjs
tests/learn-course-gloss.test.mjs tests/learn-course-ja.test.mjs tests/repo.test.mjs tests/english-travel.test.mjs
tests/chinese-travel.test.mjs; plus `node tools/check-app.mjs registry/apps/english-travel registry/apps/chinese-travel`.
End with RESULT: files changed, test results (pass/fail counts), anything you were unsure of.
