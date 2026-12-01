# P3d: every line the learner says is a choice (english-travel)

Owner's words (2026-12-01):

> 我觉得所有的对话都应该让玩家选，尽管有些是带支线，有些是只有一个选项是reasonable。不然有时让玩家说话，有时直接代表玩家说话，
> 感觉有点奇怪。比如冰咖啡和热咖啡，都是可以的（图也要画两个版本，呵呵）

Rule from now on: a `"who": "you"` line is never just said for the learner. It is one of:

1. a **question** (one right sentence, plainly wrong ones with an `oops`), as today;
2. a **branch** (two or more right sentences, each a different, equally fine choice that the scene follows), new;
3. a **free** pad or menu (tip, menu), as today.

Pull first: `git pull --no-rebase origin claude/project-thread-kcg0uf`. Do not touch sdk/ or runtime/.

## Course shape (new)

A branch is a "you" line with `pick` (the notebook key it writes) and `alts` (the other right sentences). The line's
own `en` / `zh` stay the taught sentence (phrases, gap, drills keep using it) and carry its `value`:

```json
{"who": "you", "en": "Hot, please.", "zh": "热的，谢谢。", "pick": "latte-temp", "value": "hot",
 "alts": [{"en": "Iced, please.", "zh": "冰的，谢谢。", "value": "iced"}],
 "wrong": [{"en": "Yes, please.", "oops": {"who": "barista", "en": "Hot, or iced?", "zh": "要热的还是冰的？"}}]}
```

- Play: choices = the line, its alts and its wrong ones, shuffled (one seed, as now). Any right one goes on: the learner's
  line shows the picked sentence (its en and zh) and `picks[pick] = value` (the same unit notebook as the menu, saved
  the same way). A wrong one plays its oops and asks again, as now.
- `if`: any line, and any item of a serve `show`, may carry `"if": {"<pick>": "<value>"}`; it plays / shows only when
  the notebook holds that value (a missing pick counts as the line's first `value`, so an old save still plays).
- Scenes read the picks: the drawing functions get the notebook, so a cup or a tray follows the branch.
- Keys are lesson-scoped names (`latte-temp`, `latte-where`, `meal-where`), so they never clash with 4-2's
  drink / starter / main / dessert, which the 4-3 bill reads.
- tools/learn-course.mjs: a "you" line with none of `wrong`, `alts`, `free` fails ("every line the learner says is a
  choice: add wrong ones or alts"); `alts` needs `pick`, `value` on the line and on each alt (distinct), `en` and `zh`
  on each alt, alt English within the same 2-line limit; an `if` names a pick set by an earlier line of the same lesson
  and one of its values. Tests for each. Alts are not phrases (no ids), but their words go through the same word checks.
- docs/design/english-travel.md: the line table (pick / value / alts / if) and the rule above.

## The content (final; Claude's)

### 4-1 (cafe)

| line | kind | right | wrong (oops) |
|---|---|---|---|
| 3 "Hot, please." | branch `latte-temp` | hot: "Hot, please." 热的，谢谢。 / iced: "Iced, please." 冰的，谢谢。 | "Yes, please." (barista: "Hot, or iced?" 要热的还是冰的？) |
| 5 "To go, please." | branch `latte-where` | togo: "To go, please." 带走。 / here: "For here, please." 在这儿喝。 | keep "Go, please." and its oops |
| 9 "Can I pay by card?" | question | as is | "Can I have a card?" (barista: "A card? Like a birthday card?" 卡？生日贺卡吗？) |
| 14 "Thanks!" | question | as is | "You're welcome!" (barista: "Um... thank YOU?" 呃……该我谢你吧？) |

Line 13's serve shows `{"item": "latte", "if": {"latte-temp": "hot"}}` and `{"item": "iced latte", "if": {"latte-temp":
"iced"}}`. The label of "iced latte" is "iced latte / 冰拿铁" (add it to the dish names the tool and the app know).

Pictures (four tones, readable at the scene's size): the cup follows both picks, in the scene's hand-over, the close-up
and the photo card.

- hot + to go: paper cup with sleeve and lid, steam (today's);
- hot + here: a ceramic mug with a handle on a saucer, steam;
- iced + to go: a clear plastic cup with a dome lid, a straw, ice cubes and the latte's two layers (milk over coffee);
- iced + here: a tall glass with ice cubes and a straw, no lid.

### 4-3 (the check)

| line | kind | right | wrong (oops) |
|---|---|---|---|
| 2 "Can I pay by card?" | question | as is | "I pay card." (server: "Sure... you want to pay by card?" 好……你是想刷卡吧？) |

### 4-4 (fast food)

| line | kind | right | wrong (oops) |
|---|---|---|---|
| 1 "Can I get a cheeseburger meal?" | question | as is | "Can I be a cheeseburger?" (cashier: "Uh... you want to BE a burger?" 呃……你想变成汉堡？) |
| 5 "For here." | branch `meal-where` | here: "For here, please." 在这儿吃。 / togo: "To go, please." 带走。 | "For go." (cashier: "Sorry, for here or to go?" 抱歉，在这儿吃还是带走？) |
| 7 "Yes, that's it." | question | as is | "No, thanks, I'm full." (cashier: "Full? You haven't eaten yet!" 饱了？你还没吃呢！) |

(Line 5's taught sentence becomes "For here, please."; if a phrase or drill quotes "For here." keep the phrase id with
`"keep"`.) Line 9's serve and line 10's act follow `meal-where`: here = the tray as today; togo = an open paper bag on the
counter with the wrapped burger and the fries showing, the iced tea beside it with a lid, all three still tap targets.

Keep 4-4's drink (line 3, already a question) as it is, not a branch: the unit notebook's `drink` belongs to 4-2's bill.

## Tests

- tests/english-travel.test.mjs: no "you" line in any lesson is said for the learner (every one is a question, a branch
  or free); a branch's every alt goes on and sets its pick; `if` lines play only on their branch; the 4-1 serve shows
  "iced latte" after Iced and "latte" after Hot; a save without the pick plays the first value.
- tests/learn-course.test.mjs: the new refusals.
- tests/e2e-english-travel.test.mjs: 4-1 picking Iced + For here reaches the close-up with the iced latte target and
  its label; 4-4 To go shows the bag. At 331 x 359 and 390 x 844, launchChromium as before.
- `--max-old-space-size=2048` and a hard timeout; never deepEqual pixel buffers. check-app, bundle, build-index,
  `learn-course registry/apps/english-travel` then `--check`.

Report: commits, files, test table, DeepSeek token table, an iPhone checklist in Chinese, and 331 x 359 screenshots of
the four cups and the bag in .briefs/shots-p3d/ (Claude deletes them after looking).
