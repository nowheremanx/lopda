# Real streets as a game map

Pick a place; its real street plan becomes a map for 单王 / Courier (`registry/apps/courier-king`), and the game runs on it
in the page. An experiment: can a generated map be ridden as well as one of the game's thirteen, which were drawn by hand?

```sh
python3 -m http.server 8086                    # from the repo root
# http://localhost:8086/experiments/street-game/          ?place=big for a made-up city, no network; ?at=39.908,116.461
node experiments/street-game/check.mjs         # the made-up cities against the hand-drawn maps
```

Open it with no `place` or `at` in the address and the page asks the browser where you are, then builds the map around that
point at once (rounded to three decimals, about 100 m); if the browser will not say, it falls back to the chosen place.
「我的位置」 asks again. 「搜索」 finds an address with OpenStreetMap's Nominatim, one request per press and no searching
while typing, as its usage policy asks; pick a result to build its map. Coordinates can still be pasted.

The test page is the shop's 单王 with its first map swapped for this one, played for the day: it starts with ￥1000 in the
pocket and with 小飞, 老周 and 学霸 all on the road (four riders with you), so the shelf and a full race can be tried.

| File | What |
| --- | --- |
| `tiles.js` | what a game map needs of a vector tile: streets, water, parks, points of interest |
| `generate.js` | the generator: join, pick, meet, pull, dress (its header says how) |
| `land.js` | carries rivers and parks along with the pulled streets, so that every bridge stays a bridge |
| `marks.js` | pictures of buildings, and where the famous ones stand |
| `letters.js` | 8-dot characters for street names: GB 2312, JIS X 0208 (kana, Japanese kanji, punctuation), Traditional Chinese and ASCII, made by `tools/street-letters.py` |
| `slopes.js` | bridges one can feel: slower up, a push on the way down, for every rider |
| `judge.js` | the questions the game's own test asks of a map, and a scripted rider |
| `play.js` | the game's page with the map put in, and the test page's ￥1000 and three rivals; the store's game is not changed. With `font: "system"` it draws the names with the browser's fonts instead of the 8-dot letters |
| `fake-cities.js` | three made-up cities to try it on |

Tiles come from `vector.openstreetmap.org` for the place being looked at, at most a few at a time, with the credit on the
page ([policy](https://operations.osmfoundation.org/policies/vector/)); no map data is in the repo. Address search uses
Nominatim (`nominatim.openstreetmap.org`), credited on the page; the page sends the search words there, one request per
press, and keeps the answers for the rest of the visit.

A place is turned until its main streets run along and up the screen (`?north` keeps north up). How much of the city fits is
tried in six sizes, from 0.9 to 3.2 km across, and further where streets are few; the page can also be told near, mid or far
(`?zoom=near`).

**Not there yet.** Stairs, one-way streets, railways. A street name that is longer than its road is left out.

**System-font experiment.** The select 「路名：像素字 / 系统字」 (or `?font=system`) swaps the game's own 8-dot letters for the
browser's fonts when drawing street names: each whole name is drawn by the device's font (so whatever script it has is shaped
properly), cut to one bit a pixel with 3× over-sampling, and laid into the map's four tones where the game would have put its
letters. `?fs=` sets the height in map pixels (default 10), `?fw=` the weight (600), `?ft=` the cut-off (0.45), `?ss=` the
over-sampling (3), `?slab` puts a backing under every name. The app carries no font for this and the pixel font is untouched.
In this mode the generator also keeps street names in scripts the 8-dot letters do not have (Greek, Cyrillic, Hebrew, Arabic,
Indic, Thai, Hangul), shortened like the Latin ones; in the store's game those names are still left out.

What it showed, on a desktop browser (macOS, PingFang / Hiragino / system fallbacks):

- **Latin** reads well and looks natural — proportional letters and digits (PARIS, 54 ST, 5 AV) — though wider than the 2-letters-a-square
  TINY hand, so some long names collide where the pixel layout had room; at 9-10 px the pixel hand is still crisper.
- **Hangul** is good at 11 px; **Hebrew and Arabic** come out right-to-left and joined, which the 8-dot font can never do, but
  they are thin and need a heavier weight and `?slab`.
- **Chinese and Japanese** are the weak spot: at 10-12 px the system font's strokes smear together when cut to one bit
  (惠, 環, 灣, 通り), clearly less legible than the hand-made 8-px pixel font; they only become comfortable around 14 px, where
  names are half again as wide and collide in a map laid out for 8-10 px a character. The pixel font stays the better choice
  for CJK; the system font is the way to cover other scripts without shipping a font.

`?check` 把同一个地方再用 `runtime/streets.js`（掌机要用的取图模块）取一遍，和这一页自己读出来的逐个数字比，结果写在页面下方。

网址就是地图：图一出来，网址变成 `?at=纬度,经度&zoom=near|mid|far`（自带的地方是 `?place=`，自动范围不写 `zoom`），「复制链接」复制的就是它。坐标只留三位小数，约 100 米。
