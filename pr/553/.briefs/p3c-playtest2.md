# P3c: the owner's second playtest (english-travel)

Owner's words (2026-11-30), the parts this brief covers:

> 复习中间出现对话选择很奇怪，应该是中英互译选择题，或者填词等。。。对话选择是游戏环节要做的。
> 然后几个session之间应该有一个明确的切换环节，告诉用户现在是warm up，场景对话，复习等等。
> 点餐结束后，直接就是吃完的对话，很突兀，起码搞一个过场动画（显示选择的饮料和菜，甚至可以点击object展示英文，
> 比如点汉堡，就有tooltip展示汉堡英文和翻译之类的）
> "新说法"是什么意思？

Claude does the kit (sdk/lo-learn.js: match keys on two lines with scrolling, no ticks on a finished sentence, the
path's back key) and the cover in parallel. Do not touch sdk/, src/cover.js or runtime/. Pull before you commit:
`git pull --no-rebase origin claude/project-thread-kcg0uf`.

## 1. The practice part asks no dialogue replies

The exercises after the scene (and the daily review) must not ask "reply" (choose what you say next): choosing
replies is the scene's job. Replace it with **Chinese to English**: the Chinese of a line, three English lines from
the same lesson, pick the right one. Name the type `english` (view "pick", spoken on the right answer).

- `src/drill.js`: add `english`, keep `reply` registered only so an old save cannot crash, never build it from
  `lesson.drill` any more (map an old `reply` item to `english` on the same line). Wrong options: other English lines
  of the same lesson, never one that means the same (the owner's rule: with one right answer, the wrong ones must be
  plainly wrong). The daily review's kinds become meaning / english / fill / order.
- `course/u4-*.json`: every `{"type":"reply"}` becomes `{"type":"english"}` on a fitting line (a "you" line or a
  staff line, both fine). Keep each lesson at 6-7 items with at least one fill or order. Run
  `node tools/learn-course.mjs registry/apps/english-travel` afterwards.
- `tools/learn-course.mjs`: DRILL_TYPES accepts `english`; `reply` is refused in new course files with a message
  that says to use `english`. Update tests/learn-course.test.mjs for it.
- docs/design/english-travel.md: the drill table.

## 2. A card between the parts

A lesson runs in three parts: 热身 / Warm-up, 场景 / Scene, 练习 / Practice (then the photo card). Before each part
show a short part card: one big part name, one line under it (热身: 先认识 6 个词 / Meet 6 words first; 场景: 在咖啡店
点一杯咖啡 (the lesson's own title) ; 练习: 把刚学的说法再用一遍 / Use what you just learned), and a step row of the three
parts with the current one ink. A tap or A goes on; it does not time out. The daily review gets one card too
(复习 / Review, "今天有 N 句要复习"). Keep the 400 ms guard after it.

The warm card's small label "新说法" goes: the part card says 热身 already, so the card itself shows only the word
(and its Chinese), no label. If the kit's intro view needs a label, pass "".

## 3. The meal arrives (4-2), with things to tap

After the main course is ordered (between 4-2's lines 8 and 9, "How is everything?"), and before the dessert and
the check, play an interlude: the server brings the food, the table fills with what the learner chose (drink,
starter, main from the 4-2 picks; the same picks the 4-3 bill reads). Draw it in code in src/scenes.js, four tones,
the scene's 160 x 96 size, a short animation (plates set down one by one, steam), about 3 s, then it waits.

While it waits, each dish and the drink is a target: a tap shows a small label next to it with the English and the
Chinese (e.g. "cheeseburger / 芝士汉堡"), spoken once with PAD.say. A "继续 / Go on" key moves to line 9. B opens the
quit dialog as elsewhere. Every dish of the menu needs a drawing that reads at this size (a bowl of soup, a salad,
wings, a steak, pasta, a burger...); simple shapes are fine, the owner wants it recognisable, not detailed.

Put this in the course data, not in app code by lesson id: a line `{"who": "scene", "act": "serve", "show": ["drink",
"starter", "main"]}` (or a shape you think is cleaner; then update the tool's checks, its tests and the design doc).
Give 4-4 the same moment after the order (the tray: cheeseburger, fries, iced tea) and 4-1 after the barista hands
the coffee over, if it fits without slowing the lesson.

## Tests

- tests/english-travel.test.mjs: no lesson builds a `reply`; the english type's wrong options are other lines; the
  part cards come in order (warm-up, scene, practice) with the lesson's title; the serve moment shows the picks.
- tests/e2e-english-travel.test.mjs: walks through the part cards and the serve moment (tap one dish, see its label,
  Go on) at 331 x 359 and 390 x 844. Keep using launchChromium.
- Run with `--max-old-space-size=2048` and a hard timeout, as before. check-app, bundle, build-index, learn-course
  --check.

Report: commits, files, test table, DeepSeek token table, and an iPhone checklist in Chinese.
