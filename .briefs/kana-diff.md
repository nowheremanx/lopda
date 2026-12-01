# Kana's private learn kit vs `sdk/lo-learn.js` 0.2.1 — the full difference list

Step 0 / Part A of `.briefs/kana-lolearn.md`. Nothing here is changed by this file; it only records what Part C
would have to preserve, add to lo-learn, or decide.

Sources compared:

- app copy: `registry/apps/kana-cards/src/learn-ui.js` (476 lines) and `registry/apps/kana-cards/src/learn-views.js` (352 lines);
  the bundled copies live in `registry/apps/kana-cards/index.html:824` (`LearnUI`) and `:912` (`LearnViews`);
- shared kit: `sdk/lo-learn.js` 0.2.1 (`LoLearn.ui` at `:293`, `LoLearn.views` at `:924`) and `sdk/LO-LEARN.md`;
- how kana uses the kit: only the glue script in `index.html:951-1861` calls it — no other `src/*.js` does
  (`grep -n "LearnUI\|LearnViews" registry/apps/kana-cards/src/*.js` finds nothing outside the two files);
- reference user of the shared kit: `registry/apps/english-travel/src/app.js` (`LoLearn.ui.create` at `:2152`,
  `guard` at `:1644`, `fling` at `:1916`).

History (`git log --oneline -15 -- sdk/lo-learn.js registry/apps/kana-cards/src/learn-ui.js registry/apps/kana-cards/src/learn-views.js`):
lo-learn 0.1.0 (`74033791`) was filled from kana 2.0's kit; kana 2.1 (`3d4b98c1`) then changed its own kit and added
`trace` + the 16-dot kana font; lo-learn 0.2.0 (`8dd67bce`) re-ported the kana 2.1 screen fixes "for any course" and
every commit since is lo-learn-only except kana 2.1.1 (`ef23603e`), which added the ink-centred key label to kana's
kit and only the long-press CSS to lo-learn. So: **kana has fixes lo-learn never got (opts.big, ink-centred key
labels, the 4 px key standoff), and lo-learn has fixes kana never got (wrap/3-line card, answer-bar rows, match
scroll, back arrow, guard, fling).**

## Reading the tables

Every row has an id (`U…` ui, `V…` views, `G…` app glue) used by §2 and §5. `SAME` means identical output; code
may differ in names or in how a value is reached.

| class | meaning |
| --- | --- |
| SAME | identical, or only cosmetic code differences with identical output |
| LOLEARN-NEWER | lo-learn 0.2.x deliberately changed/fixed it; the kana screen changes in the stated way |
| ADD-TO-LOLEARN | kana-only behaviour that must be added generically to lo-learn 0.3.0 |
| KEEP-IN-APP | stays in kana (trace view, T aliases, `fineFonts` config, glue) |
| NEEDS-CHOICE | pixels change on a kana screen for a reason that is **not** a documented lo-learn 0.2.x fix, or two behaviours conflict |

---

## 1. API surface

### 1.1 `LearnUI` / `LoLearn.ui` — the surface

| id | name | kana signature (ref) | lo-learn equivalent and signature (ref) | difference | class |
| --- | --- | --- | --- | --- | --- |
| U1 | module | `var LearnUI = (function(){…})()` `learn-ui.js:19` | `LoLearn.ui`, an inner IIFE `lo-learn.js:293-916` | name/scope only; both are globals the app reads | SAME |
| U2 | `create` | `create(canvas, opts)` `learn-ui.js:54` | `create(canvas, opts)` `lo-learn.js:333` | identical `fit`/`present`/`point`/buffer code; `opts` differ (U3-U6) | SAME |
| U3 | `opts.font` | `o.font \|\| null` `learn-ui.js:55`; kana passes `LoTitle.fontData()` `index.html:1329` | `o.font \|\| LoTitle.fontData()` `lo-learn.js:335` | same font object either way | SAME |
| U4 | `opts.big` | `{glyphs:{ch:"w:base64"}, cell:16}` `learn-ui.js:55`; decoded at `:33-37`; used by `letter`/`hasBig`/`lineH` `:202-210`, `text` `:217-229`, `inkRows` `:238-246`, `isFine` `:234`, `bigCard` `learn-views.js:37`, path lock label `learn-views.js:230` | **none** | the 16-dot kana font and everything that follows from it (line height 16, fine at scale 1, 2-dot baseline drop, glyph widths 12-15 instead of 6) is missing | ADD-TO-LOLEARN |
| U5 | fine faces | fixed in `fineFont` `learn-ui.js:94-99`: Han (not kana) → Chinese face, else the Japanese face (so romaji match the kana) | `opts.fineFonts {latin, kana, han}` `lo-learn.js:338-342`; Latin defaults to `"Helvetica Neue","Arial",sans-serif` | kana must pass `fineFonts.latin` = its Japanese list (`LO-LEARN.md:120-122` says exactly this); without it every scale-2 Latin line (romaji cards, an English `done` title) is typed in Helvetica | KEEP-IN-APP |
| U6 | long-press guard | none | one `<style id="lo-learn-css">` added per page `lo-learn.js:343-350` (0.2.1) | no LCD pixel changes; a long press on the lesson canvas no longer selects text or opens the iPhone callout (kana sets the same rule in its own CSS since 2.1.1) | LOLEARN-NEWER |
| U7 | tones, minimum | `INK/DARK/MID/PAPER` `learn-ui.js:20`, `RGB` `:21`, `MIN_W 160/MIN_H 176` `:22` | same `lo-learn.js:294-296` | identical | SAME |
| U8 | surface getters | `W H u devW cssW` `learn-ui.js:440-441` | same `lo-learn.js:821-822` | identical (neither has `cssH`/`devH`) | SAME |
| U9 | `fit` `present` `point` `clear` `rect` `frame` | `learn-ui.js:62,80,174,179,180,185` | `lo-learn.js:357,375,475,480,481,486` | byte-identical logic | SAME |
| U10 | `dither` | `dither(x,y,w,h,t)` rounds x,y,w,h `learn-ui.js:192-196` | floors x,y, uses w,h raw `lo-learn.js:491-495` | every caller passes whole numbers (checked: `button`, `pips`, `dialog`, path lock, `feedback`), so output is identical today; only a fractional caller would differ | SAME |
| U11 | `dot` | `dot(x,y,t)` rounds `learn-ui.js:197-200` | floors `lo-learn.js:496-498` | same reasoning as U10; the path already passes `Math.round(...)` on both sides (`learn-views.js:229`, `lo-learn.js:1367`) | SAME |
| U12 | `glyph` + `LONG` | `glyph(font,ch)` `learn-ui.js:40-52`; `"ー"` gets a hand-made 12x13 stroke when the font lacks it `:43-46` | `glyph(font,ch)` `lo-learn.js:300-311`, no `LONG`: a missing char is a blank 6x13 | dead for kana (`src/kana16.js:243` has `ー`), but a generic fallback worth carrying; without it any app whose font lacks `ー` measures it 6 wide and draws nothing | ADD-TO-LOLEARN |
| U13 | big-font helpers | `unpack` `:27-31`, `bigGlyph` `:33-37`, `letter` `:202`, `hasBig` `:203-208`, `lineH(str,s)` `:210` | none | `lineH` is a public method kana's views call (`learn-views.js:37,39,66,159,230`); lo-learn has no such method | ADD-TO-LOLEARN |
| U14 | `measure` | `measure(str,s)` over `letter()` `learn-ui.js:211-215` | over `glyph()` `lo-learn.js:500-504` | identical without `opts.big`; with it, `measure("あ")=14`, `measure("ー")=12` instead of 6 | ADD-TO-LOLEARN |
| U15 | `text` | `text(str,x,y,t,s,opts)` `learn-ui.js:216-231` | `text(str,x,y,t,s,opts)` `lo-learn.js:505-520` | four differences, all from `opts.big`/`mid`: (a) kana is *fine* when the line holds a big char at **any** scale (`k>=2 \|\| tall`, `:219`); lo-learn only at `k>=2` or `{fine:true}` (`:509`). (b) the fine record's height is `lineH` (16·k for a kana line) `:229` vs `13*k` `:518` — this sets the type size in `mask()`. (c) a lopix12 letter in a 16-dot line drops `2*k` dots so baselines meet `:222-223`. (d) `opts.mid` is recorded and passed to `mask` `:229`; lo-learn has no `mid` | ADD-TO-LOLEARN |
| U16 | key labels | `isFine` `:234-236`, `inkRows` `:238-246`, `keyLabel(label,r,fy,fh,t,k)` `:248-253`, `mask(...,mid)` `:103-127`; used by `button` `:286,297` | `button` places the label by the 13·k line box: `pad=fh-13*k, ty=fy+floor(pad/2)+(pad>=5?1:0)` `lo-learn.js:631-634` | kana centres a label's **ink** (a fine label by its actual ascent/descent, a dot label by its inked rows). lo-learn centres the line box. Labels therefore sit 1-3 px lower on kana's keys than lo-learn's (the 2.1.1 fix, `ef23603e`, that was never ported). Adding it unconditionally changes EN Trip's output, which `kana-lolearn.md` rule 3 forbids → it needs an opt-in flag (see §6) | NEEDS-CHOICE |
| U17 | `scaleFor` `clip` | `learn-ui.js:255,260` | `lo-learn.js:523,528` | identical | SAME |
| U18 | `wrap` `pieces` `layout` | none | `lo-learn.js:589,827,540` | new API; kana's views never wrap (they `clip`), so no output change | SAME |
| U19 | `corners` | `learn-ui.js:270-276` | `lo-learn.js:605-611` | identical | SAME |
| U20 | `button` | `button(r,label,st)` `learn-ui.js:281-300` | `button(r,label,st)` `lo-learn.js:616-639` | label placement is U16; the marks are U21; the face/edge/`off`/`down`/`primary` drawing is identical | NEEDS-CHOICE |
| U21 | `button` marks | tick drawn **after** the label, no `cover` `:296-298` | tick and strike drawn after the label **and** `cover()`ed `lo-learn.js:636-637` | a fine (2x) label can paint over kana's tick/strike in `present()`; lo-learn keeps the marks whole. On a kana answer key at scale 2 the tick's left pixels can change | LOLEARN-NEWER |
| U22 | `choice` | none | `choice(r,str,st)` `lo-learn.js:643-658` | new (a key with one or two wrapped lines); kana's views use `button`; for one-line labels `choice` calls `button` → identical | SAME |
| U23 | `pips` | `learn-ui.js:303-317` | `lo-learn.js:661-675` | identical (only `else {…}` vs `else …`) | SAME |
| U24 | `card` | `:320-323` | `:678-681` | identical | SAME |
| U25 | `icon` | `x`, `speaker`, `check` `:326-335` | adds `back` (a 6-row `<`) `lo-learn.js:691-692` | kana draws the path's back key as the text `"←"` (`learn-views.js:248`), lo-learn as the `back` icon (`:1387`) — different shape and 1 px lower (see V24) | LOLEARN-NEWER |
| U26 | `pen` `dots` | `pen(pts,r,t)` `:338-350`, `dots(pts,r,gap,t)` `:352-359` | none | the trace screen's brush; must live in `src/trace-view.js` | KEEP-IN-APP |
| U27 | `flow` `stat` `week` | `:362,373,382` | `flow :698`, `stat :709`, `week = weekRow :718` | identical; `week` is exported as `week` on both | SAME |
| U28 | `feedback` rows | `feedback(ok,title,line,keyLabel,focus)` `:394-410`: the answer line is `clip`ped to one row, `h = 52 + gap` `:397,406` | same signature `lo-learn.js:731-751`: the line is `wrap`ped into up to 2 extra rows, `h = 52 + gap + 13*rows` `:736-739`, rows drawn at `y+19+i*13` `:747` | a long answer (kana's build line is `word + " " + romaji + " = " + meaning`, e.g. `ケーキ ke-ki = 蛋糕`, longer than `col.w - 16 - measure(title)` = 112 px (measured: the line is 119 px, the title 对！ 25)) is no longer cut with "…": the bar grows 13 px per row and covers 13-26 px more of the card above it. Short lines (`あ = a`) are unchanged | LOLEARN-NEWER |
| U29 | `feedback` key | key `{y: S.H-26-gap, h:22}` `:407` | key `{y: S.H-gap-22, h:22}` `:748` | the continue key sits **4 px lower**, its ink edge flush with `bottomGap()` instead of 4 px above it; the 4 px of bar under it disappears | NEEDS-CHOICE |
| U30 | `bottomGap` `column` `dialog` | `:414,417,423-436` | `:755,758,764-777` | identical, including `flatten` + `dither` + `card` + keys in `dialog` (only a shadowed `k` renamed to `kk`) | SAME |
| U31 | `image` `bubble` | none | `lo-learn.js:781,804` | new (scene pictures, speech boxes); unused by kana's views | SAME |
| U32 | `cover` `flatten` | `:155-168` | `:455-469` | identical | SAME |
| U33 | `nav(targets,cur,dir)` | `:450-464` | `:835-849` | identical (nearest that way, sideways step ×2, `skip` ignored) | SAME |
| U34 | `hit(targets,p)` | `:467-473` returns the **last** target under the point (±2 px) | `:854-863` returns a real key, else `"anywhere"` | same answer for each side's own target order; kana lists `anywhere` first (`learn-views.js:53,88,207`), lo-learn last (`lo-learn.js:968,1072,1344`). The **order of `targets` changes** (§4) | SAME |
| U35 | `guard(ms,clock)` | none; kana does `if (Date.now() - (L.shownAt\|\|0) < 400) return;` for the `anywhere` tap only (`index.html:1627`) | `guard(ms,clock)` `lo-learn.js:868-873` | a new helper. Adopted for every tap (as EN Trip does, `app.js:1851`) it also swallows a tap on a real key within 400 ms of a redraw — kana only guards `anywhere` today | LOLEARN-NEWER |
| U36 | `fling()` `FLING` | none | `lo-learn.js:883-912` (0.2.1) | the path stops dead when the finger lifts today (`index.html:1749-1751`); after migration a flicked road keeps moving and decays | LOLEARN-NEWER |
| U37 | `GLYPHS` | none | `" …START"` `lo-learn.js:1564` | the bundler adds these to the app's font block; kana's own views draw `…` and `←` already, so no output change | SAME |

### 1.2 `LearnViews` / `LoLearn.views`

| id | name | kana (ref) | lo-learn (ref) | difference | class |
| --- | --- | --- | --- | --- | --- |
| V1 | `BAR`, `topBar` | `BAR 52` `learn-views.js:11`; `topBar` `:13-18` (x at `col.x+6`, pips from `col.x+28`) | `BAR 52` `lo-learn.js:925`; `topBar` `:929-934` | identical | SAME |
| V2 | `body(s,keyRow)` | `bottom = s.H - (keyRow ? 30+gap : 4)` `learn-views.js:21-25` | `bottom = s.H - (keyRow ? 26+gap : 4)` `lo-learn.js:937-941` | on a key-row screen (intro, build) the body is **4 px taller** and everything in it moves down or grows: intro's card is 4 px taller (`learn-views.js:81` vs `lo-learn.js:1065`), build's card/tiles get 4 px | NEEDS-CHOICE |
| V3 | `ask` | always `text(...)` then `17` `:27-30` | `if (line) text(...)` then `17` `lo-learn.js:943-946` | an empty string draws nothing either way | SAME |
| V4 | `bigCard` | `lh = big ? s.lineH(big,1) : 13` `:33-45` | `13` hard-coded `lo-learn.js:949-959` | with `opts.big` a kana card line is 16 dots tall, so the scale (`floor((r.h-8-smallH)/lh)`) and the vertical centring differ; without it the kana line would be measured as 6-wide blanks | ADD-TO-LOLEARN |
| V5 | `finish` | bar targets `[anywhere, next]` `:47-61` | `[next, anywhere]` `lo-learn.js:962-976` | same pixels and same tap result (each with its own `hit`); the target order changes | SAME |
| V6 | `keyScale` | `:65-70`: a 13-dot label at scale 2 when it fits and `bh >= 28`; a kana label at a quarter-step scale up to 2 | removed; lo-learn inlines `scale: bh >= 36 && measure(text,2) <= w-8 ? 2 : 1` `lo-learn.js:1163,1219` | on the match board at 331×359 (`bh = 28`) kana draws the romaji at scale **2**, lo-learn at scale **1**; the pick grid (`bh = 36`) agrees | NEEDS-CHOICE |
| V7 | `intro` | `T.newKana` `:80`; key `y = s.H-26-gap` `:84` | `T.newWord` `lo-learn.js:1064`; key `y = s.H-gap-22` `:1068` | the word key differs (alias in the glue) and the key is 4 px lower (U29); the card is 4 px taller (V2) | SAME |
| V8 | `pick` grid | `gap 6`, `bh = H>=240?44:36`, `gridH = bh*2+gap`, `bw = floor((a.w-gap)/2)` `:100,114` | `gap 5`, `half = max(40,floor((a.w-gap)/2))`, `rows = ceil(n/2)`, `bh` fitted and floored at 22, `gridH = rows*bh+(rows-1)*gap` `lo-learn.js:1103-1109,1149-1150` | at 165×179 (4 options, `bh` 36 both): keys 76 px wide vs **77**, `gridH` 78 vs **77** → the option rows sit 1 px lower, the card 1 px taller, the right column's edge 1 px further right | NEEDS-CHOICE |
| V9 | `pick` one column | none | long answers take the full width, one per row, two lines each `lo-learn.js:1111-1147` | never taken by kana (its options are ≤ 19 px wide, and `bh` never falls under 22), so no output change | SAME |
| V10 | `pick` prompt card | `bigCard(r, ex.big, "", hear)` `:102` | `promptCard` `lo-learn.js:1078-1093,1157`: a short line → `bigCard`; a long one → up to 3 wrapped lines, last cut with "…" | kana's prompts (`新假名`, `选出它的读音`, `听一听，选出假名`, `配对假名和读音`…) all fit one line at scale 1, so the 3-line path is never taken: no output change today | SAME |
| V11 | `pick` "tap to hear" | `if (!ex.big) s.center(T.hearWord, r.x, r.w, r.y+floor((r.h-13)/2)-(noEar?7:0), INK, **1**)` `:106` | `promptCard(s, r, ex.big, noEar ? "" : T.hearWord, hear)` `:1157`; with `ex.big === ""` the body becomes `T.hearWord`, which fits one line → `bigCard` → the largest scale that fits | on a **listening** question (`src/exercises.js:90` makes `big: ""`) kana draws 点这里听 / Tap to hear at **scale 1**, lo-learn draws it at **scale 2** (measured: 51 → 102 px on a 147 px card) in the Han face | NEEDS-CHOICE |
| V12 | `pick` no-audio key | target id `"noear"`, word `T.noEar` `:105-112` | id `"noaudio"`, word `T.noAudio`, drawn by `noAudioKey` `lo-learn.js:983-992,1156-1159` | the id, the T key and (because kana's `T()` copies `TXT`, which has no `noAudio`) the very existence of the key differ: without `T.noAudio` lo-learn draws **no** way out of a listening question. Geometry is the same when it is drawn (same `y`, same `+3`/rule). `kana-lolearn.md` rule 4 freezes `window.__kana.targets()`, and `tests/e2e-kana-cards.test.mjs:694` taps `"noear"` | NEEDS-CHOICE |
| V13 | `pick` options | `s.button(b, o.text, {scale: keyScale(...)})` `:117-119` | `s.choice(b, o.text, {scale: ..., focus})` `lo-learn.js:1161-1166` | one-line labels: `choice` → `button`, and the scale agrees at `bh 36`; identical output | SAME |
| V14 | `match` columns | `bw = floor((a.w-10)/2)`; columns at `a.x` and `a.x+bw+10` `:133,138` | widths share the room by need (`widths=[bw,bw]`, or a long side takes the spare), right column at `a.x + a.w - widths[1]` `lo-learn.js:1193-1200,1214` | at 165 px: kana's right column starts at `a.x+84` (width 74, ends 158), lo-learn's at `a.x+85` (ends 159) — **1 px right**; with a long word the two columns become uneven where kana keeps 74/74 | NEEDS-CHOICE |
| V15 | `match` rows | `n = ex.left.length`; `bh = min(44, floor((a.h-gap*(n-1))/n))`, one row per pair `:128,133` | `n = max(left,right)`; `bh` from a fit function, gap 6→3 under 19 px, a two-line pair gets `KEY2 = 32`, rows scrolled by `m.scroll`, a key under 32 px clipped to one line, returns `.scrollMax/.rows/.view` `lo-learn.js:1182-1190,1201-1244` | kana's board is at most 4 pairs (`src/exercises.js:99`), one line each: at 331×359 both give 4×28 rows with 6 px gaps, the same centring and the same `bh`, so no output change; the scroll/clip/two-line machinery never engages and the extra return fields change no pixel | SAME |
| V16 | `match` ask line | drawn before the board `:132` | drawn after the board at `a.y-17` `lo-learn.js:1237` | same pixels, different order | SAME |
| V17 | `build` tiles | fixed width for every tile: `k = W>=250\|\|H>=280 ? 2:1`, `lh = lineH(tiles,1)`, `tw = lh*k+12-(lh-12)`, `th = lh*k+(H>=220?13:9)-(lh-13)`, `gap 3`, `s.flow(...)` `:159-160` | variable width `min(area.w, measure(label,1)+10)`, `th = 13*k+(H>=220?12:8)`, tiles **shrunk 2 px at a time** until the answer line and bank fit, `k = H>=280 ? 2 : 1`, labels drawn at **scale 1** (no `scale` passed) `lo-learn.js:1256-1273,1312-1317` | at 331×359: kana 24×22 tiles with 16-dot kana at scale 1; lo-learn 24-25×21 tiles, also scale 1 → 1 px shorter rows, per-glyph widths. At 390×664: kana 40×42 tiles with the kana at **scale 2**; lo-learn 24-25×**38** tiles with the kana at **scale 1** — a clearly different build screen | NEEDS-CHOICE |
| V18 | `build` tile scale rule | `W>=250 \|\| H>=280` `:159` | `H>=280` only `lo-learn.js:1256` | on a wide, short window (e.g. 500×300 CSS) kana draws big tiles, lo-learn small; the two test sizes (331×359, 390×664) agree | NEEDS-CHOICE |
| V19 | `build` ask line | `if (s.H >= 220) a.y += ask(s, a, ex.zh ? T.askBuild : T.askSeq)` `:157` | never drawn in `build` (only `fill`/`scene` have an ask) | on any screen with `H >= 220` (390×664 → `H = 284`) the line `用假名拼出这个词` / `Spell the word` (or `按读音拼出假名`) is **gone** and the card/tiles get its 17 px; at 331×359 nothing changes | NEEDS-CHOICE |
| V20 | `build` prompt content | `meaning = ex.zh ? (T.lang === "en" ? ex.en : ex.zh) : ""`; `bigCard(meaning \|\| ex.romaji, meaning ? ex.romaji : "")` `:164,168` | `meaning = ex.zh \|\| ""`, `small = ex.hint \|\| ""`, `bigCard(meaning \|\| ex.big, meaning ? small : "")` `lo-learn.js:1276-1283` | the English UI would show the **Chinese** meaning where kana shows the English one (`T.lang` is never read by lo-learn), and the romaji under it disappears because lo-learn wants it in `ex.hint`; a kana word with no `zh` falls back to `ex.big` (undefined) instead of `ex.romaji` | NEEDS-CHOICE |
| V21 | `build` block placement | the whole block is pushed down: `a.y += max(0, floor((a.h-cardH-6-rest)/3))` `:166` | starts at the body top `lo-learn.js:1281` | the formula differs, but at 331×359 and 390×664 the spare room is ≤ 0 for kana's words, so the shift is 0 and the output is identical there (the card never reaches its 64/84 cap); kana's block would sit lower only on a much taller window — not in the screenshot set, but worth a look in Part D | SAME |
| V22 | `build` answer line marks | every placed tile `st.right` when `fb.ok`, else `st.wrong` `:172-177` | no ticks at all; only the words out of place are struck `lo-learn.js:1299-1308` | a right sentence loses its row of ticks (documented: "a tick on every word filled the screen") | LOLEARN-NEWER |
| V23 | `done` | `:193-209` | `lo-learn.js:1329-1346` | identical except the 4 px key (U29) and the target order (V5) | SAME |
| V24 | `path` back key | `s.text("←", back.x+4, 6, PAPER, 1)` `:248` | `s.icon("back", back.x+4, back.y+6, PAPER)` `lo-learn.js:1387` | the 12×13 `←` glyph becomes a 6-row pixel `<` one row lower (documented: "a real back arrow") | LOLEARN-NEWER |
| V25 | `path` lock stone | label `r.y + floor((r.h-2-lineH(label,1))/2)` `:230` | label `r.y + 6` `lo-learn.js:1368` | with `lineH = 16` a locked stone's kana label sits at `r.y+4` on kana and `r.y+6` on lo-learn: 2 px lower unless the formula becomes `lineH`-aware with `opts.big` | NEEDS-CHOICE |
| V26 | `path` tabs | `tw = floor((col.w-32)/2)` for exactly two tabs `:250-262` | `tw2 = floor((col.w-30-2*(n-1))/n)`, tabs past the band dropped `lo-learn.js:1389-1392` | for kana's two tabs both give 63 px at `col.w = 159` and the same `x` → identical | SAME |
| V27 | `path` stone targets | a stone partly on the road is a target: `r.y+r.h > head && r.y < H-foot` `:237` | only a stone wholly on the road: `r.y >= head && r.y+r.h <= H-foot` `lo-learn.js:1376` | no pixels; a partly visible stone stops being a tap target and a d-pad stop | LOLEARN-NEWER |
| V28 | `path` start tag | `T.start` `:234` | `T.start \|\| "START"` `lo-learn.js:1372` | kana always passes it; identical | SAME |
| V29 | `trace` | `:280-349`, returns `{targets, box, scale, origin}` | absent | the 描红 screen (watch / trace / write, pen, dots, the copybook square, step tabs, `box` target) stays in the app | KEEP-IN-APP |
| V30 | `scene` `reply` `fill` | none | `lo-learn.js:1418,1464,1494` | new screens; kana never calls them | SAME |
| V31 | missing words | kana's views index `T.next` etc. directly (a missing key throws or draws "undefined") | `words(T)` + `\|\| ""` everywhere `lo-learn.js:927,964,971` | only a robustness change; kana's `T` is complete | SAME |

### 1.3 The app glue (`index.html`) — how kana uses the kit

| id | call | kana (ref) | what Part C needs | class |
| --- | --- | --- | --- | --- |
| G1 | create | `LearnUI.create(c, {font, big: Kana16})` `index.html:1330` | `LoLearn.ui.create(c, {font, big: Kana16, fineFonts: {latin: <the Japanese list>}})` | KEEP-IN-APP |
| G2 | draw | `s.fit(); LearnViews[view](s, L, t); s.present()` `index.html:1375-1399`; `path` re-drawn once to centre `index.html:1385-1392` | `LoLearn.views[view]`; `path` returns the same `{targets, height, nowY, view}`; `trace` from `src/trace-view.js` returning `{targets, box, scale, origin}` (`__kana.box` reads `L.view.origin/scale`, `index.html:1776-1780`) | KEEP-IN-APP |
| G3 | words | `T()` copies `TXT`, adds `lang`, swaps `quitSub` for a review, swaps `next` after a written kana `index.html:1344-1355` | add `newWord = TXT.newKana`, `noAudio = TXT.noEar`; drop `lang` from the kit's view of T (only build used it, V20) | KEEP-IN-APP |
| G4 | activate | ids `quit dlg0 dlg1 hear noear next anywhere opt# L# R# tile# slot# check` `index.html:1623-1705` | `noear` ← `noaudio` (V12); `anywhere` moves in the array (V5); everything else unchanged | KEEP-IN-APP |
| G5 | keys | `LearnUI.nav` `index.html:1695`; path `up/down` scrolls 34 px `:1693`; A on the path opens the next stone `:1698` | `LoLearn.ui.nav`; same ids; `anywhere` is `skip` so the d-pad still never lands on it | SAME |
| G6 | pointer | drag scrolls the path, `Math.round`ed, no momentum `index.html:1739-1751`; `LearnUI.hit` `:1766` | `LoLearn.ui.hit`; `LoLearn.ui.fling` if the momentum is adopted (U36) | KEEP-IN-APP |
| G7 | tests hook | `window.__kana.targets()` maps each rect with `k = scr.u * (scr.cssW / scr.devW)` `index.html:1782-1786` | same getters exist on lo-learn's surface, so the mapping is unchanged; the rects and ids are not (§4) | SAME |

---

## 2. Classification, item by item

The table's last column is authoritative; this is the same list grouped, with the reason.

### SAME (38)

U1, U2, U3, U7, U8, U9, U10, U11, U17, U18, U19, U22, U23, U24, U27, U30, U31, U32, U33, U34, U37,
V1, V3, V5, V7, V9, V10, V13, V15, V16, V21, V23, V26, V28, V30, V31, G5, G7.

- U10/U11 differ only in rounding vs flooring and every caller passes whole numbers (checked `button`, `pips`,
  `dialog`, `feedback`, the path's `dot(Math.round(...))`), so no pixel changes.
- U34/V5: the two `hit` implementations differ, but each pairs with its own target order and gives the same tap
  result; what changes is the order of the array (§4).
- V9/V10/V13/V15/V30 are lo-learn-only code paths that kana's data never enters (measured: options ≤ 19 px wide,
  prompts ≤ 1 line, `bh` never under 22, at most 4 one-line match pairs).

### LOLEARN-NEWER (9)

- **U6** long-press CSS: no pixel change; a long press on the lesson canvas selects nothing and opens no callout.
- **U21** `cover()` over the tick/strike: a right answer's tick is no longer painted over by its own fine (2×) label.
- **U25 + V24** the path's back key: the 12×13 `←` glyph becomes a 6-row pixel `<` at `y+7`.
- **U28** the answer bar: a long line (a build's `ケーキ ke-ki = 蛋糕`) is wrapped onto up to two extra rows and the
  bar grows 13 px per row instead of being cut with "…".
- **U35** `guard(400)`: a new helper; if adopted for every tap it also swallows a key tap inside 400 ms of a redraw
  (kana guards only `anywhere` today).
- **U36** `fling()`: a flicked path keeps moving and decays instead of stopping dead.
- **V22** a right build sentence loses its row of ticks.
- **V27** a stone only partly on the road is no longer a target (tap or d-pad).

### ADD-TO-LOLEARN (6)

- **U4** `opts.big`: the second bitmap font (decode, `letter`, `hasBig`, `lineH`).
- **U12** the `ー` fallback for a font that lacks it (dead for kana, generic).
- **U13** `unpack`/`bigGlyph`/`letter`/`hasBig`/`lineH` as public/generic parts.
- **U14** `measure` over `letter()`.
- **U15** `text`: fine at any scale when the line holds a big char; the fine record's height is `lineH`; the 2·k
  baseline drop for lopix12 letters; `opts.mid`.
- **V4** `bigCard`'s `lh` from `lineH`.

### KEEP-IN-APP (8)

- **U5** the app passes `fineFonts.latin` = its Japanese face (otherwise Latin fine text changes face).
- **U26** `pen`/`dots` move into `src/trace-view.js`.
- **V29** the whole trace view.
- **G1** the `create` call (add `fineFonts`, keep `big`).
- **G2** the view dispatch and the `{targets, box, scale, origin}` contract.
- **G3** the T aliases (`newKana`→`newWord`, `noEar`→`noAudio`) and the app's own `quitSub`/`next` swaps.
- **G4** `activate`'s id table (only the no-audio id is a decision, V12).
- **G6** the pointer handling (drag scroll, `hit`); `fling` is U36 if the momentum is adopted.

### NEEDS-CHOICE (14)

- **U16** key labels: kana centres a label's ink, lo-learn centres the line box → every key's label moves. Adding
  it to lo-learn changes EN Trip's output, which rule 3 forbids; it needs an opt-in.
- **U20** `button`'s label placement (the same root as U16).
- **U29** bottom keys and the answer-bar key sit 4 px lower (kana leaves 4 px of bar under the key; lo-learn's key
  is flush with `bottomGap()`), while the doc (`LO-LEARN.md:48-49`) describes lo-learn's numbers.
- **V2** `body(s,true)` is 4 px taller, so the intro card grows 4 px and build's card/tiles gain 4 px.
- **V6** the match romaji drop from scale 2 to scale 1 at 331×359 (`bh 28`, kana's rule is `>= 28`, lo-learn's `>= 36`).
- **V8** the pick grid: keys 1 px wider, rows 1 px lower, card 1 px taller (gap 5 vs 6).
- **V11** a listening question's "tap to hear" word is drawn at scale 2 instead of scale 1.
- **V12** `noear` → `noaudio` (id + T key); without `T.noAudio` the way out disappears, and rule 4 freezes the ids.
- **V14** the match board's right column moves 1 px right (and the columns share the width by need).
- **V17** build tiles: variable width, 1-4 px shorter, and the kana drawn at scale 1 instead of 2 on a phone.
- **V18** build's tile scale rule (`W>=250 || H>=280` vs `H>=280`): differs on a wide, short window.
- **V19** build's ask line (`用假名拼出这个词` / `按读音拼出假名`) is dropped on any screen with `H >= 220`.
- **V20** build's prompt: always Chinese, romaji moved to `ex.hint`, `T.lang` ignored, `ex.big` fallback.
- **V25** a locked stone's label sits 2 px lower unless the centring uses `lineH`.

---

## 3. T strings

kana's words are `TXT` in `index.html` (zh `:964-979`, en `:981-995`) and the glue's `T()` (`:1344-1355`) copies them
all and adds `lang`. lo-learn reads `T` as a plain table; `LO-LEARN.md:150-153` names the common fields and
`english-travel/src/app.js:24,50` is the reference table.

| what | kana key (zh / en) | lo-learn key | lo-learn/reference value | mismatch |
| --- | --- | --- | --- | --- |
| intro's line | `newKana` `index.html:967,983` — 新假名 / New kana | `newWord` `lo-learn.js:1064` | `lo-learn.test.mjs:107` "NEW"; EN Trip has none | **name only**: the app must add `newWord` |
| listening way out | `noEar` `index.html:968,984` — 不方便听 / No audio | `noAudio` `lo-learn.js:983,1127,1156` | 不方便听 / No audio (`app.js:24,50`) | **name only**; without it lo-learn draws no key (V12) |
| tap to hear | `hearWord` `:968,984` — 点这里听 / Tap to hear | `hearWord` `lo-learn.js:988,1128,1157` | same words (`app.js:24,50`) | none |
| match ask | `askMatch` `:967,983` — 配对假名和读音 / Match the pairs | `askMatch` `lo-learn.js:1237` | EN Trip 把英文和中文配对 / Match each pair | none (each app keeps its own words) |
| pick asks | `askRoma` 选出它的读音 / Pick its sound; `askKana` 选出这个读音的假名 / Pick the kana; `askHear` 听一听，选出假名 / Listen and pick (`:967,983`) | `T[ex.ask]` `lo-learn.js:1107,1151` | the app's own key (EN Trip: `askMeaning`, `askEnglish`, `askHear`, `askWord`) | none — the exercise names its key (`exercises.js:69,79,90`) |
| build asks | `askBuild` 用假名拼出这个词 / Spell the word; `askSeq` 按读音拼出假名 / Spell the sounds (`:968,984`) | **never read** by `build` (V19) | — | orphaned: the app must drop them or the kit must draw them |
| check | `check` 检查 / Check (`:968,984`) | `check` `lo-learn.js:1322,1551` | 检查 / Check | none |
| continue | `next` 继续 / Continue (`:968,984`); the glue swaps it to `nextKana` 下一个假名 / Next kana after a written kana (`index.html:1350`) | `next` `lo-learn.js:964,1069,1343` | 继续 / Continue | none (the app's swap stays app-side) |
| quit box | `quitQ` 退出这一课？ / Leave this lesson?; `quitSub` 这一课的进度不会保存 / This lesson won't be saved; `quitSubR` 答过的题已经记下 / Your answers are kept (a review, `index.html:969,985`); `stay` 继续学 / Stay; `quit` 退出 / Leave | `quitQ quitSub stay quit` `lo-learn.js:971` | same words (`app.js:24,50`) | none (the review swap stays app-side) |
| path tag | `start` 开始 / Start (`:966,982`) | `start`, with `\|\| "START"` `lo-learn.js:1372` | 开始 / Start | none |
| answer bar titles | `right` 对！ / Right!; `answer` 答案： / Answer: (`:969,985`) — passed in `m.fb.title` by the glue (`index.html:1470`) | not read by the views (they draw `m.fb.title`) | — | none |
| trace | `stepWatch` 看 / Watch, `stepTrace` 描 / Trace, `stepWrite` 写 / Write (`:974,990`); `again` 再看一遍 / Replay, `toTrace` 开始描 / Trace it, `redo` 重来 / Clear, `showOrder` 看笔顺 / Watch (`:975,991,977,993`) | not read by lo-learn (no trace view) | — | stays app-side (V29) |
| `lang` | `T.lang = LANG` `index.html:1347`, read only by `build` `learn-views.js:164` | never read | — | dead after V20 |

Summary: only two names change (`newKana`→`newWord`, `noEar`→`noAudio`); `askBuild`/`askSeq` and `lang` stop being
read; every other word is shared verbatim.

---

## 4. Tap targets and `window.__kana.targets()`

How each side makes targets:

- both: a view returns `[{id, r:{x,y,w,h}}]` in LCD pixels; `hit(targets,p)` is ±2 px forgiving and `nav` skips
  `skip: true` (`learn-ui.js:450-473`, `lo-learn.js:835-863`);
- kana lists the full-screen `anywhere` **first** and relies on `hit` returning the **last** match
  (`learn-views.js:53,88,207`; `learn-ui.js:467-473`); lo-learn lists it **last** and `hit` returns it only when no
  real key is under the point (`lo-learn.js:968,1072,1344,854-863`);
- `window.__kana.targets()` (`index.html:1782-1786`) maps every rect to CSS pixels with
  `k = scr.u * (scr.cssW / scr.devW)` and returns `{id,x,y,w,h}`; it reads the `targets` array of the last draw.
  `LoLearn.ui` exposes the same `u`, `cssW`, `devW` getters (`lo-learn.js:821-822`), so the mapping itself survives.

What changes if the views are swapped:

1. **Order.** `[anywhere, …, next]` becomes `[…, next, anywhere]`. No kana test compares the order
   (`tests/e2e-kana-cards.test.mjs:216,231,383` use `includes`/`find`/`some`), but the brief's rule 4 names
   `targets()` as frozen.
2. **Ids.** `noear` → `noaudio` (V12). `tests/e2e-kana-cards.test.mjs:694,698` taps and then asserts on `noear`.
3. **Geometry.** Every rect moves where §5 says so: intro/build/done/answer-bar keys 4 px down, the intro card 4 px
   taller, the pick grid 1 px, the match right column 1 px, build's tiles 1-4 px, the trace screen unchanged.
4. **Which parts are targets.** The path's partly visible stones stop being targets (V27); the match board's
   half-visible keys stop being targets (`lo-learn.js:1225`) — never the case for kana's 4 pairs.
5. **The trace screen** returns `{targets, box, scale, origin}` (`learn-views.js:348`) and `__kana.box`
   (`index.html:1776-1780`) plus the pen code (`index.html:1724-1770`) read `box`/`scale`/`origin`; `src/trace-view.js`
   must keep that shape, and `__kana.targets()` must keep receiving the trace view's `targets`.
6. **The 400 ms rule** lives in `activate` (`index.html:1627`) for `anywhere` only; `LoLearn.ui.guard(400)` is a
   separate helper the app would have to call at the top of `activate`/`learnKey` (EN Trip does it at
   `app.js:1851,2020`). Moving to `guard` for every tap is a behaviour change (a key tap inside 400 ms of a redraw
   is ignored), not a pixel change.

---

## 5. Pixel-affecting summary

Each bullet is a difference that changes pixels on a kana screen if kana moves onto lo-learn 0.2.1 **as it is**.
Bullets are tagged `LOLEARN-NEWER` or `NEEDS-CHOICE`; §5c lists the ones that change pixels only until an
`ADD-TO-LOLEARN` item lands (no decision needed — the plan already says add them).

### 5a. LOLEARN-NEWER (intentional lo-learn 0.2.x changes)

- The path's back key: `s.text("←", back.x+4, 6, PAPER, 1)` (`learn-views.js:248`) → `s.icon("back", back.x+4,
  back.y+6, PAPER)` (`lo-learn.js:1387`, icon at `:692`). LOLEARN-NEWER
- The answer bar's answer line: clipped to one row (`learn-views.js:406`) → wrapped into up to 2 extra rows and the
  bar 13 px taller per row (`lo-learn.js:736-739,746-747`). LOLEARN-NEWER
- A right build sentence: a tick on every placed tile (`learn-views.js:174`) → no ticks, only out-of-place words
  struck (`lo-learn.js:1304-1306`). LOLEARN-NEWER
- A fine (2×) key label over a tick or a strike: kana draws the mark and then lets the label paint over it
  (`learn-ui.js:296-298`); lo-learn `cover()`s the mark (`lo-learn.js:636-637`). LOLEARN-NEWER
- (no pixels, listed for completeness) long-press CSS `lo-learn.js:343-350`; `guard` `:868-873`; `fling` `:883-912`;
  the path's stone target rule `:1376`.

### 5b. NEEDS-CHOICE (a decision before Part C)

U16 and U20 are one root cause (the key label) and share the first bullet, so these 13 bullets cover the 14
NEEDS-CHOICE rows.

- Key labels' ink centring: `learn-ui.js:248-253` + `:286,297` + `mask(...,mid)` `:103-127` vs `lo-learn.js:631-634`.
  Every key's label moves 1-3 px. NEEDS-CHOICE
- Bottom keys: `s.H-26-gap` (`learn-views.js:84,185,205`; `learn-ui.js:407`) vs `s.H-gap-22`
  (`lo-learn.js:748,1068,1255,1342`): 4 px lower, and 4 px less paper under the answer-bar key. NEEDS-CHOICE
- Body with a key row: `30+gap` (`learn-views.js:22`) vs `26+gap` (`lo-learn.js:938`): the intro card 4 px taller,
  build's card/tiles 4 px more room. NEEDS-CHOICE
- The match board's romaji at 331×359: scale 2 (`learn-views.js:66` → `keyScale`, `:139`) vs scale 1
  (`lo-learn.js:1219`). NEEDS-CHOICE
- The pick grid: `gap 6`, `bw 76`, `gridH 78` (`learn-views.js:100,114`) vs `gap 5`, `half 77`, `gridH 77`
  (`lo-learn.js:1103-1104,1149-1150`): keys 1 px wider, rows 1 px lower, card 1 px taller. NEEDS-CHOICE
- A listening question's "tap to hear": scale 1 at `learn-views.js:106` vs the card's big line at scale 2 via
  `promptCard` (`lo-learn.js:1081-1083,1157`). NEEDS-CHOICE
- The no-audio key: id/T `noear`/`noEar` (`learn-views.js:105-112`) vs `noaudio`/`noAudio`
  (`lo-learn.js:983-992,1156-1159`); without `T.noAudio` the key is not drawn at all. NEEDS-CHOICE
- The match board's right column: `a.x+bw+10` = `a.x+84` (`learn-views.js:138`) vs `a.x+a.w-widths[1]` = `a.x+85`
  (`lo-learn.js:1214`). NEEDS-CHOICE
- Build's tiles: fixed `tw/th` from `lineH` (`learn-views.js:159-160`) vs per-word width, `th` from 13·k and labels
  at scale 1 (`lo-learn.js:1256-1273,1312-1317`): 1 px at 331×359, 4 px and half the kana size at 390×664.
  NEEDS-CHOICE
- Build's tile scale: `W>=250 || H>=280` (`learn-views.js:159`) vs `H>=280` (`lo-learn.js:1256`). NEEDS-CHOICE
- Build's ask line: drawn when `H >= 220` (`learn-views.js:157`) vs never (`lo-learn.js:1249-1325`): 17 px of the
  screen and a whole line of words. NEEDS-CHOICE
- Build's prompt: `T.lang`-chosen meaning + romaji (`learn-views.js:164,168`) vs `ex.zh` + `ex.hint`
  (`lo-learn.js:1276-1283`): different words on the English UI, no romaji unless `ex.hint` is set. NEEDS-CHOICE
- A locked stone's label: `r.y+floor((r.h-2-lineH)/2)` = `r.y+4` (`learn-views.js:230`) vs `r.y+6`
  (`lo-learn.js:1368`). NEEDS-CHOICE

### 5c. Pixel changes only until an ADD-TO-LOLEARN item lands (no decision needed)

- `opts.big` absent (U4, U13-U15, V4): every kana character would be a 6-wide blank glyph, a kana line 13 dots tall
  instead of 16, a kana line at scale 1 drawn as dots instead of the phone font (`learn-ui.js:219` vs
  `lo-learn.js:509`), the fine mask 13·k instead of 16·k (`:229` vs `:518`), no 2-dot baseline drop for a mixed
  line (`:222-223`), and `measure("あ")` 6 instead of 14 (`:211` vs `:500`). ADD-TO-LOLEARN
- The path's locked stones, the match/pick keys, the build tiles and the intro card are all measured with `lineH` in
  kana (`learn-views.js:37,39,66,159,230`) — with `opts.big` added and `lineH` exported, they come back.
  ADD-TO-LOLEARN
- The `ー` fallback (U12) is dead for kana (`src/kana16.js:243` has it). ADD-TO-LOLEARN

---

## 6. Plan for Part B/C

### 6.1 What `opts.big` must do in lo-learn 0.3.0

Exact semantics as kana does it today (`registry/apps/kana-cards/src/learn-ui.js`):

1. **Shape.** `opts.big = {glyphs: {ch: "width:base64"}, cell: 16}` — the same `"width:base64"` format as the font
   block, `cell` rows of bits, row by row (`src/kana16.js:101-243`, header `:3-4`). `cell` defaults to 16 (`:35`).
   A missing character is not an error: `letter(ch)` falls back to the app font (`:202`).
2. **Decoding.** Decode once per character into a cache (`BIG`, `:24,33-37`); never re-parse per frame.
3. **Which characters.** `bigGlyph` returns a glyph only for a character in `opts.big.glyphs`; `letter(ch)` prefers
   it, `hasBig(str)` is true when any character of the line is in it (`:202-208`). Everything else keeps using the
   shared font.
4. **`lineH(str, s)`** (new public method): `(hasBig(str) ? big.cell : 13) * (s || 1)` (`:210`). It must be exported,
   because views use it to size cards (`learn-views.js:37,39`), keys (`:66`), tiles (`:159`) and the path's stone
   labels (`:230`).
5. **`measure`** sums `letter(ch).w + 1` (`:211-215`), so a kana is 12-15 wide instead of 6 and a tile is 10 px wider
   than a 6-wide blank would be.
6. **`text`** (`:216-231`):
   - a line is **fine** when `k >= 2` **or** `hasBig(str)` — i.e. a single kana at scale 1 is typed in the phone font
     (this is what makes the path's stones, the match/pick keys and the build tiles readable). `{fine: true}` at
     scale 1 must keep working for apps without `opts.big`;
   - the fine record's `h` is `lineH(str, k)`, so `mask()` types the kana at `h·u·0.86` device pixels (a 16-dot
     line is typed 16/13 as large as a lopix12 line);
   - **baseline sharing**: a lopix12 glyph inside a 16-dot line is drawn `2 * k` dots lower, both on the dot path and
     in the fine record's `by` (`:222-223`), so its baseline meets the big font's; `inkRows` applies the same `+2`
     (`:241`).
   - `opts.mid` (U16) must be carried through to `mask()` when the ink-centred key labels are added.
7. **`opts.big` absent = byte-identical 0.2.1 output**: `hasBig` is false for every string, `lineH` returns `13*s`,
   `measure`/`text` are the 0.2.1 code, and no `{fine:true}` call changes. The test to add: render every view at
   165×179 and 167×284 with and without the new code and compare the buffers with `Buffer.compare` (never
   `deepEqual` on pixel buffers — the brief's Mac rule).
8. **Key labels (U16) need an opt-in too**, for the same reason: `keyLabel`/`inkRows`/`mask(mid)` change EN Trip's
   keys if applied unconditionally. Suggested: `opts.keyInk` (or fold it into `opts.big`, since kana is the only
   caller), documented as "a key's label is centred on its ink".

### 6.2 What `src/trace-view.js` needs from `LoLearn.ui`

From `learn-views.js:280-349`, in call order: `column()` `:281`, `icon("x")` `:284`, `measure` `:287,308-309`,
`text` `:295,296,310`, `clip` `:290,291,296`, `center` `:290,291`, `corners` `:292`, `frame` `:300`,
`H`/`bottomGap()` `:298,344`, `dot` `:301`, `rect` `:309`, `button` `:345`, plus `clear()` `:282`. The drawing
helpers `pen(pts, r, t)` and `dots(pts, r, gap, t)` (`learn-ui.js:338-359`) do not exist in lo-learn: they move into
`src/trace-view.js` (they only use `dot`). The view must keep returning `{targets, box: b, scale: k, origin: {x: ox,
y: oy}}` (`:348`) because the glue reads `view.box`, `view.scale`, `view.origin` for `__kana.box` and the pen
(`index.html:1726-1781`), and `finish(s, m, T, out)` (`:348`) must be re-implemented or copied app-side (lo-learn's
`finish` is private to `views`). It uses fixed 13-dot line heights (`:309`), so it needs no `opts.big`; its keys go
through `ui.button`, so the key-label ink centring (U16) matters for it too.

### 6.3 What Part C's glue must do (beyond deleting the two files)

- `create(c, {font, big: Kana16, fineFonts: {latin: <the Japanese list>, kana: <same>, han: <the Chinese list>}})`
  (U5, G1);
- `T()`: add `newWord` and `noAudio` (G3); keep the `quitSub`/`next` swaps;
- `activate`: rename the no-audio id back to `noear` if rule 4 stands, or accept the id change and update
  `tests/e2e-kana-cards.test.mjs:694,698` (V12 — a decision);
- build's model: pass `ex.zh` as the meaning to show (per `T.lang`), `ex.hint = ex.romaji`, and keep `ex.chars`
  (lo-learn reads `ex.seq || ex.chars`, `lo-learn.js:1252`) — or the build screen changes words (V20);
- decide V2/U29 (the 4 px) before any screenshot is compared; everything else in §5c comes back with `opts.big`.

---

## RESULT

**File written:** `.briefs/kana-diff.md` (only file touched; no commit).

**Counts per classification** (the 75 rows of §1, `U…`/`V…`/`G…`):

- SAME — 38
- LOLEARN-NEWER — 9
- ADD-TO-LOLEARN — 6
- KEEP-IN-APP — 8
- NEEDS-CHOICE — 14

**NEEDS-CHOICE items, one line each:**

1. U16 — key labels: kana centres a label's ink, lo-learn the line box (adding it changes EN Trip, so it needs an opt-in).
2. U20 — `button`'s label placement (same root as U16).
3. U29 — the foot key and the answer-bar key sit 4 px lower in lo-learn (`S.H-gap-22` vs `S.H-26-gap`).
4. V2 — `body(s,true)` is 4 px taller in lo-learn, so the intro card grows and build gains 4 px.
5. V6 — the match romaji drop from scale 2 to 1 at 331×359 (`bh 28`; kana's threshold 28, lo-learn's 36).
6. V8 — the pick grid: keys 1 px wider, rows 1 px lower, card 1 px taller (gap 5 vs 6).
7. V11 — a listening question's "tap to hear" is drawn at scale 2 instead of scale 1.
8. V12 — `noear` → `noaudio` (id and T key), and the way out vanishes without `T.noAudio`; rule 4 freezes the ids.
9. V14 — the match board's right column moves 1 px right (and the columns share the width by need).
10. V17 — build's tiles: per-word width, 1-4 px shorter, kana at scale 1 instead of 2 on a phone.
11. V18 — build's tile scale rule (`W>=250 || H>=280` vs `H>=280`) differs on a wide, short window.
12. V19 — build's ask line (`用假名拼出这个词` / `按读音拼出假名`) is dropped on any screen with `H >= 220`.
13. V20 — build's prompt is always `ex.zh`, the romaji must move to `ex.hint`, and `T.lang` stops being read.
14. V25 — a locked stone's label sits 2 px lower unless its centring uses `lineH`.

**Notes / caveats.** (a) The SAME count includes U10/U11 (rounding vs flooring) and V9/V10/V13/V15/V30 (lo-learn-only
paths kana's data never enters) — I checked the callers rather than assuming. (b) I could not run the screens
themselves: every geometry claim in §5 was computed from the two files' formulas at `W = 165, H = 179` (331×359)
and `W = 167, H = 284` (390×664, dpr 3 → `u = 7`), using the real glyph widths (`measure("あ") = 14`,
`measure("shi", 2) = 36`, `measure("点这里听", 1) = 51`, `measure("ケーキ ke-ki = 蛋糕") = 119` from
`sdk/fonts/lopix12.json` and `src/kana16.js`); where a claim depends on a font of the machine (the fine masks), I
only claimed a difference in *which* face or size is asked for, not its pixels. That computation is also why V21
(build's block placement) is SAME: the third-of-the-spare-room shift is 0 at both sizes for kana's words — but it is
the one row a screenshot pass should re-check on a taller window. (c) The 390×664 grid depends on
`devicePixelRatio`: at dpr 2 it is `W = 195, H = 332`, still `H >= 280`, so V17/V19 keep their conclusions.

## Decision (owner, 2026-12-01): a mix

| Items | Decision |
|---|---|
| 1, 2, 3, 4, 6, 7, 9, 14 | Take lo-learn's look; kana changes (1-4 px shifts, key label centring, foot key position, body height, tap-to-hear scale, locked stone label). No opt-in. |
| 8 | Rename kana's `noear` target id and T key to lo-learn's `noaudio` / `T.noAudio`; update tests/e2e-kana-cards.test.mjs. Wording stays 不方便听 / No audio. |
| 5, 10, 11, 12, 13 | Keep kana's look through generic opt-in options of lo-learn 0.3.0 (absent = exactly 0.2.1 output, EN Trip unchanged), documented in lo-learn's header comment: match romaji scale threshold; build tile width/scale (scale 2 on a phone); build ask line kept on tall screens; build prompt romaji hint / T.lang. |

Part D's allowed differences: exactly the "take lo-learn's look" items above plus lo-learn's intended 0.2.x changes.
