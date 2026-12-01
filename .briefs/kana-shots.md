# Kana on lo-learn: screenshot comparison (issue #555, part D)

Tool: `.briefs/kana-shots.mjs` (seeded Math.random, fixed clock, launchChromium). `before/` is base 12646f6f (kana 2.1.1 with
its own kit; two captures were byte-identical, so the tool is deterministic), `after/` is kana 2.2.0 on lo-learn 0.3.0.
`diff/<size>/<screen>.png` = before | after | red where different. 42 screens: 14 identical, 28 differ.

**Identical at both sizes:** home, home-en, table, card, trace-watch, trace-trace, trace-write.

| Screen | Why it differs (decision item in kana-diff.md) |
|---|---|
| lesson-intro | 4 body 4 px taller (331 only), 3 continue key 4 px lower |
| lesson-pick, lesson-listen(-noaudio) | 6 grid 1 px, 1/2 key labels centred by the line box, 7 tap-to-hear; 8 id noear -> noaudio |
| lesson-match | 9 right column 1 px, 1/2 label centring; the kana and romaji keep kana's scale (5, ex.look.keyScale2At) |
| lesson-build(-en) | 4 body (331: card and tiles 4 px lower), 3 check key, 1/2 labels; tiles/ask line/prompt keep kana's look (10-13) |
| answer-right / -wrong | 6 and 3, 1/2; the bar's targets list next before anywhere (lo-learn's order) |
| lesson-done, review-done, quit-dialog | 3 key 4 px lower; review-done's "3/3" refit by lo-learn 0.2.x fine-text mask |
| path-hira / path-kata | lo-learn's back key "<" (0.2.x) instead of kana's "←", 14 locked stone labels 2 px |

Not allowed and fixed during review: lo-learn centred a 16-dot kana label as a 13-dot line (3-4 px low in every key);
`button` now uses lineH (opts.big only). The A key with no focus opened the quit box on the intro (lo-learn lists
"anywhere" last); the glue now prefers "anywhere", with an e2e test.

## Raw compare output
```
SCREEN                 SIZE       DIFF PX  BBOX                    TARGET CHANGES
---------------------  --------  --------  ----------------------  --------------
answer-right           331x359       9290  6,174 323,349           ids anywhere,next -> next,anywhere
answer-wrong           331x359       9722  6,174 323,349           ids anywhere,next -> next,anywhere
card                   331x359          0  -                       
home-en                331x359          0  -                       
home                   331x359          0  -                       
lesson-build-en        331x359      13836  6,78 323,345            rects tile0,tile1,tile2,tile3
lesson-build           331x359      14876  6,71 323,345            rects tile0,tile1,tile2,tile3
lesson-done            331x359       5584  6,298 323,349           ids anywhere,next -> next,anywhere
lesson-intro           331x359       9966  6,119 323,349           ids anywhere,quit,hear,next -> quit,hear,next,anywhere
lesson-listen-noaudio  331x359       5722  6,174 323,349           rects opt0,opt1,opt2,opt3
lesson-listen          331x359       7714  6,108 323,349           ids quit,hear,noear,opt0,opt1,opt2,opt3 -> quit,hear,noaudio,opt0,opt1,opt2,opt3
lesson-match           331x359       4280  64,90 323,349           rects R0,R1,R2,R3
lesson-pick            331x359       6490  6,174 323,349           rects opt0,opt1,opt2,opt3
path-hira              331x359        634  14,14 175,279           
path-kata              331x359        610  14,14 176,279           
quit-dialog            331x359       4108  6,256 323,349           
review-done            331x359       5584  6,298 323,349           ids anywhere,next -> next,anywhere
table                  331x359          0  -                       
trace-trace            331x359          0  -                       
trace-watch            331x359          0  -                       
trace-write            331x359          0  -                       
answer-right           390x664      15642  6,126 383,627           ids anywhere,next -> next,anywhere
answer-wrong           390x664      16192  6,126 383,627           ids anywhere,next -> next,anywhere
card                   390x664          0  -                       
home-en                390x664          0  -                       
home                   390x664          0  -                       
lesson-build-en        390x664       6024  6,399 383,623           
lesson-build           390x664       6076  6,399 383,623           
lesson-done            390x664       6544  6,576 383,627           ids anywhere,next -> next,anywhere
lesson-intro           390x664       6544  6,576 383,627           ids anywhere,quit,hear,next -> quit,hear,next,anywhere
lesson-listen-noaudio  390x664       8488  6,308 383,515           rects opt0,opt1,opt2,opt3
lesson-listen          390x664       9536  6,276 383,515           ids quit,hear,noear,opt0,opt1,opt2,opt3 -> quit,hear,noaudio,opt0,opt1,opt2,opt3
lesson-match           390x664       5926  70,108 383,495          rects R0,R1,R2,R3
lesson-pick            390x664       9010  6,126 383,515           rects opt0,opt1,opt2,opt3
path-hira              390x664       1104  14,14 256,539           
path-kata              390x664        936  14,14 255,538           
quit-dialog            390x664       3288  6,576 383,627           
review-done            390x664       6848  6,209 383,627           ids anywhere,next -> next,anywhere
table                  390x664          0  -                       
trace-trace            390x664          0  -                       
trace-watch            390x664          0  -                       
trace-write            390x664          0  -                       

42 png compared, 28 with differing pixels, 20 with target changes, 0.5 s
```
