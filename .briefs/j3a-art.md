# Brief J3a: the Japanese travel course's scenes and cover (units 0 and 4)

Repo: this directory (Lo-PDA). Read CLAUDE.md first. Do NOT git commit/push. Scratch files only under
tmp-playtest/ (delete before you finish). Another worker is editing sdk/, tools/ and tests/ at the same time:
do not touch those. You write ONLY these new files:
  registry/apps/japanese-travel/src/scenes.js      (the Scenes object: shared pens, unit 4's scenes, the dishes)
  registry/apps/japanese-travel/src/scenes-u0.js   (unit 0's scenes, added to Scenes the way chinese-travel's
                                                    scenes-u0.js adds to its Scenes)
  registry/apps/japanese-travel/src/cover.js       (the title cover, same shape as chinese-travel/src/cover.js)

Model: registry/apps/chinese-travel/src/scenes.js, scenes-u0.js, cover.js (read them fully first: the buffer, the four
tones, LoCourse.art pens, fy, acts, talk, spots(show, t), dishes {en, zh, w, h, draw}). Copy that structure and
style (ES5, comments say why, only rects/lines/discs/dither). Write new drawings: a Japanese setting, not Shanghai.
Content of each lesson (who stands where, what happens): docs/design/japanese-travel-content.md, units 0 and 4.
Design notes: docs/design/japanese-travel.md section 5. No brand names, no logos, no real shop signs, no text in
the pictures except at most a single 円 is NOT allowed either: no text at all.

Scenes (names and acts are fixed: the lesson JSON will use exactly these):
| scene | lesson | picture | acts |
|---|---|---|---|
| shrine   | u0-1 | a shrine gate (torii) and stone path, an old man with a broom on the right | candy (he holds out a wrapped sweet) |
| taiyaki  | u0-2 | a street stall with a fish-shaped cake mould, a stall keeper on the right   | coin (a coin on the counter, then change) |
| crossing | u0-3 | a street corner, zebra crossing, a station entrance far left, a passer-by on the right | point (the passer-by points left at the station) |
| konbini  | u4-1 | a convenience-store counter, a register, a microwave behind, a clerk on the right | counter (a boxed meal and a rice ball appear on the counter), heat (microwave lit, then the meal back), bag (a small bag on the counter) |
| ramen    | u4-2 | a ramen counter; at first a ticket machine (rows of buttons) beside the door, a cook behind the counter on the right | machine (the machine in front, one top-left button lit), ticket (a ticket slip on the counter), serve (the bowl arrives, steam), empty (the bowl empty) |
| izakaya  | u4-3 | a counter under red (dark tone) paper lanterns, a server on the right | otoshi (a tiny dish set down), serve (the picked dishes on the counter, via show + spots), bill (a bill slip on a small tray) |

Dishes (Scenes.dishes, each {en, zh, w, h, draw(p, cx, base, t)}; `en`/`zh` are the label words):
ramen {en "ramen", zh "拉面"}, otoshi {"starter dish", "小菜"}, beer {"beer", "啤酒"}, oolong {"oolong tea", "乌龙茶"},
yakitori {"yakitori", "烤鸡串"}, edamame {"edamame", "毛豆"}, karaage {"fried chicken", "炸鸡块"}. The izakaya's serve
act shows the drink and the two picked dishes (show keys "drink", "starter", "main" or literal items); spots(show, t)
like chinese-travel's restaurant scene.
Cover (cover.js): a ramen bowl with steam, a train ticket, a passport, and Mount Fuji's silhouette through a window;
the top third left calm for the title (see how chinese-travel's cover leaves room).

People: use LoCourse.art.person like chinese-travel does; the person talking moves (st.talk). Faces and the key
thing between rows 24 and 72 (fy).

## Verify
Write tmp-playtest/render.mjs that loads sdk/lo-learn.js, sdk/lo-course.js and your three files in node:vm (see
how tests/chinese-travel.test.mjs or tools/learn-course.mjs load scenes: a global Scenes), draws every scene at t=0
and t=1000 for "" and each act (talk true and false), and the cover, and writes PNGs (four tones #1f2a14 #4a5a32
#7d8a58 #a3ad7e, scale 3) into tmp-playtest/shots/. Check every buffer value is 0-3 and nothing throws.
Leave tmp-playtest/shots/ in place for the dispatcher to look at (only delete render scratch you do not need).
End with RESULT: files written, scene list with acts, anything unsure.
