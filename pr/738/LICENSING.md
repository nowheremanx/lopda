# Licensing / 许可说明

## Code: MIT

Everything in this repository is under the **MIT License** (`LICENSE`), except
the third-party parts listed below. Use it, change it, ship it, sell it; keep the
copyright notice. `sdk/LICENSE` is the same MIT license, kept next to the SDK so
app authors who copy only that folder carry it along.

仓库里除下面列出的第三方部分外，全部采用 MIT 许可。可以使用、修改、分发、商用，保留版权声明即可。

Earlier versions were published under the PolyForm Noncommercial License 1.0.0.
The copyright holder also makes those versions available under the MIT License.

## Name and icons

The MIT License covers the code, not the name. "Lo-PDA" and the Lo-PDA icons
identify this project. You may say your work is "based on Lo-PDA" or "for
Lo-PDA", and an app in the registry may say it runs on Lo-PDA. A fork or a
product built from this code that is published for others must use a different
name and icon, so nobody mistakes it for this project.

MIT 许可只覆盖代码，不覆盖名字。可以说「基于 Lo-PDA」或「为 Lo-PDA 开发」；但对外发布的 fork 或产品要换
名字和图标，以免被误认为是本项目。

## Apps in the registry: permissive licenses only

Every app in `registry/apps/` must declare one of these SPDX identifiers in its
`manifest.json`:

`MIT`, `0BSD`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `Apache-2.0`, `CC0-1.0`, `Unlicense`

This keeps the whole registry redistributable together with the project, by
anyone, under terms at least as open as the project's own. `tools/check-app.mjs`
rejects any other license string. Authors keep their copyright.

## Contributions

Contributions are accepted under the MIT License, the same terms as the project.
See `CONTRIBUTING.md`.

## Third-party material

- Game Boy emulator core: binjgb by Ben Smith, MIT License, prebuilt web files
  copied unchanged into `runtime/vendor/binjgb/` with its license file.
- Pixel font: `sdk/fonts/lopix12.json` is a modified version of Fusion Pixel Font
  (which combines Ark Pixel, Cubic 11 and Galmuri), all SIL Open Font License 1.1.
  Its French letters (â ç œ € « » and the accented capitals, 2026-12) are composed from its own
  glyphs by `tools/lopix12-french.mjs`. It is not called Fusion Pixel, a Reserved Font Name. Apps built with lo-game.js
  carry a subset with the full OFL notice inside the font block
  (`sdk/fonts/LICENSE-lopix12.txt`; upstream licenses in `sdk/fonts/upstream-licenses/`).
  Two Pies (`registry/apps/two-pies/src/font.js`) carries the everyday part of it, for words the player types, packed by
  `tools/lopix12-pack.mjs`, under the OFL, with the licence copied in full in that file.
- LCD fonts: `runtime/fonts/` holds DotGothic16 (Fontworks Inc., The DotGothic16
  Project Authors) and VT323 (Peter Hull, The VT323 Project Authors), both SIL Open
  Font License 1.1: the WOFF2 files Google Fonts serves, unchanged (see
  `runtime/fonts/README.md`). Licence files: `runtime/fonts/OFL-DotGothic16.txt`,
  `runtime/fonts/OFL-VT323.txt`. Since runtime 0.5.0 they ship with the handheld instead
  of loading from Google Fonts, so they work offline and no request leaves the device.
  The kana app (`registry/apps/kana-cards/src/kana16.js`) carries the kana of DotGothic16 as
  16-dot bitmaps made by `tools/kana16.mjs`, a modified version of the font that stays under
  the OFL, with the licence copied in full in that file. The Japanese course
  (`registry/apps/japanese-travel/src/ja12.js`) carries the same kind of bitmaps, squeezed to 12 dots, for the letters lopix12 lacks
  (ー and kanji such as 焼), made by `tools/kana16.mjs --app=japanese-travel`, under the OFL in the same way.
- Street names of Courier (`registry/apps/courier-king/src/08-names.js`): about a hundred characters of Fusion Pixel Font 8px
  by TakWolf as 8-dot bitmaps, made by `tools/courier-names.py`, a modified version that stays under the SIL Open Font
  License 1.1, with the licence copied in full in that file. The app's street plans were drawn by hand with
  OpenStreetMap (© OpenStreetMap contributors) as a reference; no map data is in the repository.
- `experiments/street-game/letters.js` has the characters of GB 2312, JIS X 0208 (kana, Japanese kanji, punctuation),
  Traditional Chinese ideographs the font has beyond those, and printable ASCII from the same font (from its zh_hans, ja and
  zh_hant release files), made by `tools/street-letters.py`, under the same licence, copied in full in that file.
- `runtime/streets/letters8.js` is the same character set copied for the runtime (`LopdaStreetLetters`),
  under the same SIL Open Font License 1.1, with the licence copied in full in that file.
- China holiday data: statutory days off and make-up workdays from holiday-cn by
  NateScarlet, MIT License, the year files copied unchanged into
  `runtime/vendor/holiday-cn/` with its license file. The calendar may download a
  missing year's file from jsDelivr, at most once every 7 days and with nothing about
  the user in the request (see docs/decisions.md section 14).
- QR codes: QR Code Generator for JavaScript by Kazuhiko Arase (npm
  qrcode-generator 1.4.4), MIT License, the browser file copied unchanged into
  `runtime/vendor/qrcode-generator/` with its license file. `runtime/qr.js` draws
  the code on the LCD; nothing leaves the device (see docs/decisions.md section 37).
- Zstandard decoding (flashcard packages, `runtime/apkg.js`): fzstd 0.1.1 by Arjun Barrett,
  MIT License, the UMD browser file copied unchanged into `runtime/vendor/fzstd/`
  with its license file. The test fixtures in `tests/fixtures/apkg/` are made by Anki
  itself (AGPL-3.0) run as a tool on a developer machine (`tools/make-apkg-fixtures.py`);
  no Anki code is in the repository, and the fixtures' words and pictures are self-made.
  Anki is a trademark of Ankitects Pty Ltd; Lo-PDA is not affiliated with it and only
  reads its documented export format.
- Ink stories (the theater, 剧场): inkjs 2.4.0 by inkle Ltd and the inkjs contributors (npm inkjs), MIT
  License, `dist/ink-full.js` (the story engine with its compiler) copied unchanged into `runtime/vendor/inkjs/`
  with its license file. It is loaded only when the theater opens (docs/design/theater.md). Stories that players
  import are theirs; Lo-PDA ships only its own. The test story `tests/fixtures/ink/TheIntercept.ink` is
  "The Intercept" by inkle Ltd, MIT License, copied unchanged with its notice in `tests/fixtures/ink/LICENSE`.
  The theater's second sample, `runtime/samples/the-intercept.zip` (built by `tools/make-theater-intercept.mjs` from
  `tools/theater-intercept/`), is the same story with four global tags added at the top (title, author, licence, a
  content note) and a Chinese translation made for Lo-PDA (MIT, Copyright (c) 2026 Haowei Wu); inkle's MIT notice
  travels inside the zip as `LICENSE.txt`, and the theater shows the licence on the story's About page.
- Almanac auspicious/inauspicious-day table: lunar-javascript by 6tail, MIT
  License; the 宜忌 table and lookup data are ported into
  `registry/apps/luck-compass/src/almanac.js` (see its
  `src/LICENSE-lunar-javascript`).
- English-Chinese dictionary: `runtime/vendor/ecdict/` is an abridged ECDICT by
  skywind3000 (Linwei), MIT License, converted to StarDict by `tools/gen-ecdict.mjs`;
  licence files `runtime/vendor/ecdict/LICENSE` and `LICENSE-WordNet`. Review of the fields
  (runtime 0.7.0, docs/decisions.md section 15):
  - Kept: headword, Chinese senses, English senses, word forms (exchange). Corpus ranks (BNC,
    COCA) only choose which words go in and are not shipped.
  - Dropped: phonetics (crawled from various sites, per ECDICT's README), Collins stars and Oxford
    3000 marks (taken from commercial dictionaries), exam tags, and Chinese lines marked `[网络]`
    (web translations of unknown origin).
  - English senses: mostly WordNet 3.0 (ECDICT's README says it filled them from WordNet), some
    Webster's Revised Unabridged (1913, public domain). The WordNet licence asks for its notice on
    all copies, so it is kept next to the data and in NOTICE.
  - Chinese senses: ECDICT's author compiled them from a word list found online (EDictAZ) and exam
    vocabularies, and releases the whole as MIT. Where those lists came from cannot be checked
    further; dictionary senses are short factual glosses, and this is the residual risk we accept.
  - Word forms: generated by ECDICT from the BNC corpus with NodeBox / WordNet tools; this is data
    about English (running is a form of run), not a copy of either tool.
  The dictionary program only imports other dictionaries the user brings. It does not ship, link
  to or recommend any.
- Chinese course readings: `tools/data/zh-readings.json` keeps the Mandarin readings (kMandarin and
  kHanyuPinyin, all of them) of the 3755 characters of GB2312 level 1 and of every character a
  Chinese course writes, taken from the Unicode Character Database's Unihan database (Unicode
  License v3) by `tools/gen-zh-readings.mjs`; licence `tools/data/LICENSE-unihan.txt`. Read only by
  `tools/learn-course.mjs`, which warns when a course writes a reading a character does not have;
  never shipped in an app.
- Sample books: `runtime/books/alice.txt` is Lewis Carroll's *Alice's Adventures in Wonderland*
  (1865, public domain), taken from Project Gutenberg eBook #11
  (https://www.gutenberg.org/ebooks/11, plain text UTF-8). `runtime/books/lunyu.txt` is the
  Analects (《論語》, Traditional Chinese, public domain), taken from Project Gutenberg eBook #23839
  (https://www.gutenberg.org/ebooks/23839, "Lun Yu", plain text UTF-8). Only the public-domain
  text is kept: Project Gutenberg's header, footer, licence and trademark were removed from both,
  as were, for Alice, the edition line, contents list and illustration marker, and, for the
  Analects, the producer credit and a transcriber's note (an erratum already applied in the
  text). The Analects were taken from Wikisource before, which is CC BY-SA; Project Gutenberg's
  copy is used instead so the repository keeps to permissive and public-domain material. Both
  are plain text the reader imports like any other TXT file.
- Pick One's optional dish pack (`registry/apps/pick-one/src/pack.js`): 52 everyday dish names
  hand-picked from [HowToCook](https://github.com/Anduin2017/HowToCook), released into the public
  domain under the Unlicense (the repository's `LICENSE` is the Unlicense text). Only the names are
  used, grouped by five of the app's scenes, with alcohol, brand names and appliance-specific dishes
  left out; the pack is added to the offline picks only when the player taps "加入开源扩展包" (see
  `docs/decisions.md` section 163).
- No GPL code: it would turn the whole project GPL.
- No game ROMs are bundled or distributed. The cartridge player only plays files
  the user supplies. Do not add ROMs to this repository or to the registry.

This document explains intent. It is not legal advice.
