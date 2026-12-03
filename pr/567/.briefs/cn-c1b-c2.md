# Brief C1b + C2 (spec: docs/design/chinese-travel.md; same Must-NOT-change list and Mac rules as cn-c1.md)

## C1b: one layout path in lo-learn (do this first; lo-learn 0.5.0 is not released yet, keep the version)
The reading support added ~630 lines to sdk/lo-learn.js because each view got a second, reading-aware copy of its
layout. Duplicated layouts are exactly what the owner wants to avoid ("以后不用到处 maintain"). Fold them back:
each view keeps ONE layout function; a line's reading row is just an extra height that is 0 when the field is absent,
and the measuring helpers (fineMeasure / fineWrap) are used only when a reading or a hook is present, so the old path
keeps today's pixels. Target: lo-learn grows by a small fraction of today's +23 KB stripped. Proof as before:
lo-learn-reading's "no new fields = 0.4.0 byte-identical" test, course-shots 48/48 vs main, kana tests + e2e, and the
four real looks (tmp-playtest/cn-look/real/) unchanged versus your step-2 PNGs (compare pixel by pixel).

Also fix the small gaps you listed:
- the "you say" choice prompt carries py; quiet()'s fallback fill carries tilesPy;
- a listening question in a zh course: options carry py when the word has one (from seg);
- ext.drills types work with again()/retry() (a missed custom question is asked once more at the end);
- the phrasebook draws the pinyin row under each target line (lo-course); EN phrasebook unchanged.
Report sizes after.

## C2: learn-course for a Chinese course
tools/learn-course.mjs gets a zh mode, chosen by the course (e.g. course/course.json {"target": "zh"} or the app's
manifest; pick the simplest and document it). Checks, each with a clear error naming lesson and line:
- every target text has `py`; hanzi count (CJK ideographs, punctuation and digits excluded) equals the pinyin
  syllable count; every syllable is a valid Mandarin syllable with a tone mark (neutral tone unmarked is allowed);
  punctuation in py mirrors the hanzi (，。！？ -> , . ! ?);
- writes `seg` per line from the pinyin word spacing (each py word's syllable count takes that many hanzi);
- every character's reading is in tools/data/zh-readings.json, else a warning (not an error); a line may carry
  `"read": {"还": "hái"}` to settle a polyphone; 一 and 不 accept their sandhi tones;
- limits from profiles.zh: line <= 14 hanzi, option <= 9 hanzi and optionPy <= 24 chars, build <= 6 tiles,
  hook <= 16 chars; menu options in a zh course carry `py`, `say` and `sayPy` (or `say` as {zh, py});
- the 5000-word English check is skipped in zh mode; nothing changes for english-travel (its course-data.js stays
  byte-identical; learn-course.test 48 unchanged).
tools/gen-zh-readings.mjs (one-off, like gen-ecdict): reads a local Unihan_Readings.txt (path as argument; the person
running it downloads it from unicode.org), keeps kMandarin + kHanyuPinyin for a given character list (the course's
characters, or all of GB2312 level 1 if simpler and under ~60 KB), writes tools/data/zh-readings.json with the
Unicode licence text in tools/data/LICENSE-unihan.txt; add a line to LICENSING.md and NOTICE. If you cannot download
Unihan on the Mac, stop and tell me.
Tests: tests/learn-course-zh.test.mjs with a tiny fixture course (good lines, each error once).
Stop after C2 and report like before.
