# Brief J3b: the Japanese travel app (skeleton + units 0 and 4)

Repo: this directory (Lo-PDA). Read CLAUDE.md first. Do NOT git commit/push. Scratch only under tmp-playtest/.
Model app: registry/apps/chinese-travel (read its manifest.json, index.html, src/app.js, src/trip.js, course/*.json,
tests/chinese-travel.test.mjs). Design: docs/design/japanese-travel.md. The dialogues, teach cards and tips:
docs/design/japanese-travel-content.md, units 0 and 4 ONLY (u0-1, u0-2, u0-3, u4-1, u4-2, u4-3). Already in the
tree and done (do not rewrite): sdk/lo-course.js with LoCourse.profiles.ja (target "ja", gloss "ui", reading "ro",
seg [ja, ro] pairs), tools/learn-course.mjs target "ja" (course.json {"target": "ja", "gloss": "ui"}), and the art:
registry/apps/japanese-travel/src/scenes.js, scenes-u0.js, cover.js (scenes shrine/taiyaki/crossing/konbini/ramen/
izakaya with their acts, dishes ramen otoshi beer oolong yakitori edamame karaage; read them for the act names).
Do not change those three art files except to fix a bug learn-course reports (say so in RESULT).

## Write
1. registry/apps/japanese-travel/manifest.json: id "japanese-travel", name "日语·旅游篇", glyph "日", category
   "education", version "0.1.0", license MIT, author "Haowei Wu", permissions [], buttons false, a 16x16 icon of your
   own (a torii), description zh "试用版：跟着一趟东京之旅学日语，罗马字注音；先学打招呼和数字，再学便利店、拉面店、居酒屋。"
   i18n en name "JP Trip", en description "Trial: Japanese for a Tokyo trip, with romaji: greetings, numbers, then the
   konbini, a ramen shop and an izakaya." (zh i18n = the zh one).
2. index.html: same shape as chinese-travel's (lo-title, lo-learn, lo-course blocks, fonts), with the script tags for
   src/course-data.js, src/scenes.js, src/scenes-u0.js, src/cover.js, src/trip.js, src/app.js. Fill with
   `node tools/bundle-app.mjs registry/apps/japanese-travel`.
3. src/app.js: like chinese-travel's: WORDS zh/en for this course (Japanese instead of Chinese in the strings:
   askEnglish "选出它的日语" / "Choose the Japanese", askMatch "把日语和意思配对" / "Match the pairs", noVoice
   "日语朗读暂不可用；仍可继续学习。" / "Japanese speech is unavailable; you can keep studying.", legacy likewise,
   receiptNote "含税，不收小费。" / "Tax included, no tip.", hookLike "像 \"{hook}\"" / "like \"{hook}\""; drop
   askTone); TRIP units 0-6: 0 打底 Basics, 1 落地 Arrival, 2 出行 Getting around, 3 住 Staying, 4 吃 Eating, 5 买 Shopping,
   6 景点和麻烦 Sights & trouble; LoCourse.app({key: "japanese-travel-state", profile: LoCourse.profiles.ja,
   testHook: "__jt", ext: Trip.ext, ...}).
4. src/trip.js: this course's hooks, modelled on chinese-travel's but for yen: prices in 円 written "650円"; the
   izakaya bill card for u4-3 (rows: お通し 300, the drink (beer 550 / oolong 350), the two picked dishes
   (yakitori 600 / edamame 400 / karaage 650), the total, and the receiptNote line; no tip row); pickKey mapping
   for the u4-3 menu free line(s); dishLabel(item) giving the dish's ja name. No tone drills.
5. course/course.json {"target": "ja", "gloss": "ui"}; course/u0-1.json ... u0-3.json and u4-1.json ... u4-3.json
   from the content doc. Rules:
   - Copy every Japanese sentence, romaji, zh and en EXACTLY as the doc writes them (fix nothing silently; if
     something in the doc cannot pass the tool, change the least and list it in RESULT).
   - `ro` is the doc's romaji; `seg` splits the sentence into words, particles (は が を に で と も か ね よ の から まで)
     as their own words, です / ます forms as their own word (e.g. ["駅","eki"],["は","wa"],["どこ","doko"],["です","desu"],
     ["か","ka"]); readings lowercase, exactly the romaji words of `ro` in order. A doc romaji word that spans two
     Japanese words (gozaimasu etc.) stays one seg word.
   - `空` -> gap (a seg word or run), `换` -> alts (with pick/value per the doc's `选 <key>`), `错 → 反应` -> wrong with
     oops, `动作` -> the act names of the scene. who: "you" and a cast key per lesson (cast with zh/en names).
   - teach: 3-6 items {ja, ro, seg, zh, en, hook?}; hook is {zh, en} WITHOUT the doc's 像/like wrapper and without
     quotes (the app adds them), each at most 16 characters (shorten the doc's if needed, keeping the start);
     drop the doc's "一〜十" number card. Every teach word must occur in the lesson.
   - tip: one or two {zh, en, src} from the doc's 小知识 with their https source; phrases: 2-4 per lesson.
   - drill: like chinese-travel's lessons (meaning, english, fill, order, listen), on lines that fit the limits.
   - u4-3's menu is a free line with options yakitori / edamame / karaage (pick two as the doc says, or one menu
     line per pick if the player supports only one choice per free line: read how chinese-travel u4-2/u4-3 do it).
6. registry/order.json: add "japanese-travel" after "chinese-travel"; run `node tools/build-index.mjs`, keep only
   index.json hunks for japanese-travel.
7. tests: tests/japanese-travel.test.mjs modelled on tests/chinese-travel.test.mjs (only tests that make sense
   here: the course data loads, every lesson plays through with LoCourse.play, the bill card total for the doc's
   example is 1850, the drills build, the ja gloss follows lang zh / en). Add {id: "japanese-travel", hook: "__jt"}
   to the APPS list of tests/course-fit.test.mjs and HOOKS of tools/course-atlas.mjs.

## Must NOT change
english-travel, chinese-travel, kana-cards (any file); sdk/*.js; runtime/; SPEC.md; existing tests' assertions.

## Verify (each with `node --max-old-space-size=2048 --test --test-timeout=120000 <file>`, never the full suite)
`node tools/learn-course.mjs registry/apps/japanese-travel` exits 0; `node tools/check-app.mjs registry/apps/japanese-travel`
PASS (report its size); tests/japanese-travel.test.mjs, tests/repo.test.mjs, tests/course-fit.test.mjs (it needs
Playwright from ../../node_modules; if it cannot run say so). End with RESULT: files, test results, every place the
doc's text had to change and why, anything unsure.
