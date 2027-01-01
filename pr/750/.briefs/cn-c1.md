# Brief C1: lo-learn 0.5.0 + lo-course 0.2.0 for a Chinese course (spec: docs/design/chinese-travel.md sections 1, 3, 7)

Read sdk/LO-COURSE.md, sdk/LO-LEARN.md and docs/design/lo-course.md first. Same Mac rules as before (timeout + memory cap,
launchChromium, foreground only, never deepEqual pixel buffers). The branch claude/project-thread-ft9mof was restarted
from main after #564 merged: reset your worktree to origin/claude/project-thread-ft9mof. Commit and push after each step;
open no PR (the cloud thread does).

## Must NOT change
- any pixel, text, target id or save of registry/apps/english-travel and registry/apps/kana-cards
  (prove: tests/course-shots.mjs compare vs a capture of origin/main = 0 differing; kana e2e and its tests pass)
- runtime/**, SPEC.md; existing behaviour of lo-learn / lo-course (additions only; an app that does not use a new field
  draws exactly what it drew)
- existing test assertions

## Step 1: a look first (stop and report with PNGs before step 2)
A throwaway Playwright script (not committed; launchChromium) that draws, at 331x359 and 390x844, with today's views
and a quick hack: (a) a dialogue box with a Chinese line "我要一杯奶茶，少糖。" + pinyin "Wǒ yào yì bēi nǎichá, shǎo táng."
+ English "A milk tea, less sugar, please."; (b) a teach card 你好 / nǐ hǎo / hello / sounds like "knee how";
(c) a choice screen with three Chinese options each with pinyin; (d) a build (order) screen with word tiles 我 / 要 /
一杯 / 奶茶 each with its pinyin under it. Hanzi in the fine (phone) font, pinyin smaller. Save the PNGs under
tmp-playtest/cn-look/ in the worktree (git-ignored). Report the paths and what did not fit.

## Step 2 (after the cloud thread says go): the real thing
1. lo-learn 0.5.0: an optional reading line under a target text in the views that show one (scene/reply dialogue,
   pick/choice keys, teach card, build tiles, fill); an optional `hook` line on the teach card. Absent fields draw
   nothing and keep today's layout to the pixel.
2. lo-course 0.2.0: LoCourse.profiles.zh (target "zh", gloss "en", reading "py"; words from a per-line segmentation
   `seg` that learn-course will write; clean/norm strip CJK and Latin punctuation; join ""; fits counted in characters,
   build <= 8 tiles, line <= 14 hanzi; say {lang: "zh"}; first = first seg word); every object the library hands back
   carries `py` (and `hook` on warm cards) when the course has it; `ext.drills` lets an app register extra drill types
   (made with LoLearn.ex, shown with the pick view) that course JSON names in `drill`.
3. versions.json hashes, bundle english-travel and kana-cards, check-app, build-index, LO-LEARN.md / LO-COURSE.md
   sections for the new fields, tests for each new field (small, vm), course-shots compare = 0 differing, kana tests + e2e.
Stop and report: commits, tests, shots compare, sizes, open questions.
