# Story packs for the Theater (剧场)

The Theater is a built-in program (runtime 1.21.8 and later) that plays stories written in **Ink**, inkle's scripting
language for branching stories. The player imports a story pack once; it stays on the handheld with its saves.

This page is the interface: what a pack holds, every tag the Theater reads, and what it does with pictures and sounds.
Write a pack by hand from it, or give it to a coding agent that converts a story from another engine. Everything here
is read from the code: `runtime/inktags.js` (tags, speakers, inline text), `runtime/storypack.js` (finding the story,
paths, the import report), `runtime/theater-play.js` (what each tag does to the stage) and `runtime/apps/theater.js`
(pictures, sound, the shelf). If the page and the code disagree, the page is wrong: `tests/lo-story-doc.test.mjs` checks
the tag names, the sizes and the example below against the code. The design and its history are in
`docs/design/theater.md` and `docs/decisions.md` section 115.

Ink itself is not described here. Its manual is inkle's
[Writing with Ink](https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md). The Theater runs every
part of the language through inkjs 2.4 (`runtime/vendor/inkjs/`, MIT), with the exceptions in section 8.

## 1. The pack

A pack is a zip. The file may end in `.zip` or `.lostory`; use `.zip`, because the iPhone's file picker only offers
files whose extension it knows. The Theater also takes a single file with no pictures: a compiled story (`.json`), an
Ink source file (`.ink`) or an Inky web export's `story.js`. It goes by what is in a file, not its name, so a `.ink`
that a phone saved as `.txt` still imports.

```
the-last-bus.zip
  story.ink            the story: Ink source, compiled on import ...
  story.json           ... or already compiled (this one wins when both are there)
  pics/stop.png        backgrounds and full-stage pictures, any folder
  cast/Mei.png         figures, found by name (section 5.3)
  sounds/bell.mml      chip files (section 6.4)
  music/theme.mp3      the pack's own music and sounds
  LICENSE.txt          not read by the Theater; ship one anyway
```

**Which file is the story.**

- A compiled story is any `.json` whose first 200 characters hold `"inkVersion": N`. N must be 18 to 21 (Ink 1.0 and
  later; the compiler in the Theater writes 21). An older one is skipped and the import says to bring the `.ink`
  source instead.
- An Inky "export for web" `story.js` (`var storyContent = {...};`) counts as a compiled story.
- Every `.ink` is a story unless another `.ink` in the pack names it with `INCLUDE`. Included files are compiled with
  the story that includes them; an `INCLUDE` path is relative to that story's folder and must stay inside it.
- When a language has more than one candidate, a compiled story beats a source file, and between two of the same kind
  the shorter path wins. Keep one story per language.

**Languages.** The handheld runs in Chinese or English. A pack may hold one story for each:

- by name: `story.zh.json` and `story.en.json`, or `story_zh.ink`, `story-en.ink`, `story.zh-cn.json` (a `.`, `_` or
  `-`, then `zh` or `en`, then optionally one more part, then the extension)
- or by folder: `zh/story.ink` and `en/story.ink`

A story with no language mark is used for both. On play the Theater picks the handheld's language, else the other one.
The language that matches the handheld at import is the **main** one: it decides the layout, the cover and the report,
and paths in both languages are looked up from its folder. So keep both story files in the same folder, and when the
two languages share a picture, write the same path in both.

The text of `.json`, `.ink` and `.js` files is read whole, so keep each under 32 MB; a single file picked on its own
may be at most 16 MB. Pictures and sounds are read one at a time. Files under `__MACOSX/`, `.DS_Store`, `.git/` and
`._*` are ignored.

## 2. Metadata

Tags at the very top of the story, before its first line of text, are Ink's global tags. The Theater reads these from
them, separately for each language:

| Tag | Shown as |
| --- | --- |
| `# title: The Last Bus` | the name on the shelf, the story page and About; without it, the file's name |
| `# author: Lo-PDA` | under the title, and in About |
| `# license: CC-BY-4.0` (or `licence`) | About |
| `# note: Contains ...` | a content note at the top of About |

Each value is cut at 200 characters; the first of each kind wins. The same tags later in the story mean nothing.
`lang`, `language`, `class` and `theme` are accepted anywhere and ignored. Other tags in the same opening block, such
as a first `# bg`, still apply to the first line as usual.

## 3. Lines, speakers and text

Each line Ink gives is one step: the player presses A (or taps) for the next. A line made only of tags shows nothing;
its tags take effect and ride along with the next line that has words.

**Who speaks.** A line that starts with a name and a colon is spoken by that name, which is drawn above the words:

- Chinese: up to 10 characters before a full-width colon `：`, with no spaces and none of `:,，。.!！?？"“”'‘’()（）[]【】`
  in the name. `妈：到了没` is 妈 saying 到了没.
- Latin: a capital letter first, at most three words, then `: ` (colon and space). `Old Zhou: Late again.` works;
  `Note, she said: go` stays narration. So does `You reply: I ate it.`, which is read as a speaker `You reply`; use
  `# speaker:` when the rule guesses wrong.

`# sms: Name` makes Name the sender of a line that names no speaker of its own. `# speaker: Name` on a line sets the
speaker and keeps the whole line as words. `# speaker:` with nothing after it
makes the line narration even if it starts with a name and a colon.

**Inline text.** Inky's web template shows text as HTML, so stories found online carry tags in their text. The Theater
keeps `<br>`, the end of `<p>` and `<div>` as line breaks, `<i>` `<em>` `<cite>` as italics, `<b>` `<strong>` as bold
and `<u>` `<ins>` as underline. Every other tag is dropped and its text kept; `<script>`, `<style>`, `<iframe>`,
`<object>`, `<embed>`, `<svg>`, `<math>`, `<template>` and `<noscript>` are dropped with their content. The common
entities (`&amp;` `&lt;` `&gt;` `&quot;` `&apos;` `&nbsp;` `&hellip;` `&mdash;` `&ndash;` the curly quotes, and numeric
ones) become their characters. Nothing is ever set as HTML. Emoji are removed.

Text is drawn in the player's chosen font and size (Settings in the Theater). Any Chinese or Latin text works; letters
the LCD font lacks come from the phone's font. A long line scrolls inside the text box before the next line comes.

## 4. Tag reference

Write a tag as `# name: value` at the end of a line, or on a line of its own just before the line it belongs to.
Names ignore case (`# BG:` is `# bg:`), and spaces in a name count as `_` (`# background image:` is
`# background_image:`). The value is everything after the first colon, trimmed. Four tags are bare words with no colon:
`clear`, `restart`, `unclickable` and `sms`; any other bare word (`# hide`, `# bg-forest`) is an unknown tag.

Where a value is a path, only its first word is taken (Inky's `# IMAGE: pic.png left 40%` gives `pic.png`); put a path
with spaces in double or single quotes. An "off" value is any of `off` `none` `stop` `null` `false` `-`.

| Tag | Value | What it does |
| --- | --- | --- |
| `bg` `background` `background_image` | a path, or off | Sets the stage's background and takes down a full-stage picture. Off leaves bare paper. After `fade: out`, a new background brings the stage back. |
| `image` `img` `picture` `pic` | a path | On the stage: a picture over the whole stage, figures hidden, until the next `bg` or `clear`. In a book: a picture between paragraphs, shown once when it changes. |
| `show` | `Name [left\|center\|right] [slide]` | A figure steps on. The place defaults to center; `l` `c` `r` `centre` `middle` work too, other words are ignored. One figure to a place: whoever stood there steps off. Showing someone already on stage moves them and undims them. `slide` slides them in from the nearer side. Quote a name with spaces. The name may be a picture's path instead (section 5.3). |
| `hide` | `Name [slide]`, a place, or nothing | The figure steps off (`slide`: slides out). A place (`left` `center` `right`) takes off whoever stands there. `# hide:` with nothing after the colon clears every figure. |
| `dim` | `Name` | The figure is drawn on every other pixel, to show who is listening. It stays dim until shown again. |
| `fade` | `out`, `in`, `slow out`, `slow in` | `out` darkens the whole stage to black, figures too, in about half a second; `in` brings it back the same way. The slow ones take about a second and a half (1.21.10; before that every fade was instant). Anything else counts as `out`. |
| `music` `bgm` `audioloop` | a mood, a path, or off | The music: one of the built-in moods (section 6.2, only with `music`), a sound file looped, or a chip song (`.mml`). Off stops it. A new song replaces the old one. |
| `sfx` `sound` `se` `audio` | a named sound, a path | A sound once. A word with no file extension is one of the named sounds (section 6.2); with `audio` it is always a path. A `.mml` path plays a chip effect. |
| `ambience` `ambient` | `preset [level]`, or off | A background sound under the music: a preset from section 6.2, level 0-1 (default 0.5). An unknown preset is an unknown tag. |
| `weather` | `rain\|snow [1-3]`, or off | Rain or snow drawn over the stage, heavier with the number (default 2). Anything but rain or snow is an unknown tag. |
| `sms` `text_message` | nothing, or a name | This line is drawn as a text-message bubble. A name is drawn above it as the sender (1.21.10), unless the line names its own speaker. |
| `chapter` | `Title / Subtitle` | A chapter card: on the stage, over the picture until the player presses A; in a book, a heading. The subtitle is optional; `\|` and `｜` also split it. |
| `end` `ending` | an ending's name | Records this ending in the story's list of endings seen. It does not stop the story: Ink's `-> END` does. A story that ends without one records "The End". |
| `speaker` `who` `name` | a name, or nothing | Sets who speaks this line (section 3). |
| `clear` | bare | Takes down a full-stage picture; in a book, clears the page. |
| `restart` | bare | The story starts again from the top, stage cleared. |
| `unclickable` | bare, on a choice | The choice is shown but cannot be taken. |
| `title` `author` `license` `licence` `note` | text | Metadata, read from the opening tags only (section 2). |
| `lang` `language` `class` `theme` | anything | Accepted and ignored. |

Any other tag is kept out of the way and listed in the story's About page with how often it appears, so a converted
story shows what it lost. Tags on choices are read only for `unclickable`.

## 5. Pictures

### 5.1 The stage

A story with at least one `bg` or `show` tag plays on the **stage**: a picture 320 × 180 pixels in the handheld's four
tones, with the text box under it. A story with neither is a **book**: a page of words that scrolls, as in a web Ink
player, with `image` pictures between the paragraphs (backgrounds and figures are not drawn in a book). The four tones,
dark to light: ink `#1f2a14`, dark `#4a5a32`, mid `#7d8a58`, paper `#a3ad7e`.

Formats: PNG, JPEG, GIF (its first frame) and WebP. Pictures are converted once, on import; the originals are not kept.

### 5.2 Backgrounds and full-stage pictures

A picture is cut to 16:9 around its middle, scaled to 320 × 180, its levels stretched so the darkest 2 % is ink and
the lightest 2 % is paper, then dithered to the four tones by error diffusion (Atkinson's). Photos and paintings work.
For the best result:

- draw or crop to 16:9, at least 640 × 360
- keep big light and dark areas apart; fine texture and small text turn to noise
- keep what matters away from the bottom third when figures will stand in front of it

**Pixel art kept exactly.** A picture that is already in the four tones (every opaque pixel within 8 levels of a
tone in each of red, green and blue; transparent pixels count as paper) and is 320 × 180, or that size divided by a
whole number (160 × 90, 80 × 45, 64 × 36 ...), is kept pixel for pixel and enlarged by that whole number: no crop, no
dither. One pixel off, or any other size, and the whole picture is dithered like a photo.

**The cover.** The shelf shows the first background or full-stage picture the main story names (in the compiled
story's order, which follows the source) that imported. Put the opening scene's `bg` first.

### 5.3 Figures

`# show: Mei` looks for a picture named after the figure: a file anywhere in the pack whose name without its extension
is exactly `Mei` (case counts), PNG, GIF, WebP or JPEG. When there are several, one in a folder called `cast`,
`figure`, `figures`, `char`, `chars` or `characters` wins. `# show: half/mei_smile.png left` uses that picture directly,
looked up like any path; each picture is then a figure of its own, named by its path, so `# hide: left` is the easy
way to take it down. A figure with no picture still speaks: its name shows in the text box and nothing is drawn.

A figure picture is trimmed to its opaque pixels (alpha 128 or more), scaled up or down to fit 200 × 172 keeping its
shape, dithered, and given a one-pixel ink outline so it reads on any background. Use a PNG or WebP with a transparent
background, the figure filling the picture from head to foot. Figures stand on the bottom edge, centred at x = 68
(left), 160 (center) and 252 (right), so a figure wider than about 90 pixels after scaling overlaps its neighbours when
three stand at once.

A figure drawn in the four tones (at most 320 × 180, transparent where it is not) is kept exactly: trimmed, enlarged
by the largest whole number that fits 200 × 172, and given no outline, so draw your own.

## 6. Sound

### 6.1 Files

Music and sounds may be MP3, M4A/AAC, WAV or Ogg/Opus. Ogg and Opus may not play on older iPhones, and About says so;
use MP3 or M4A. Music loops; a sound plays once each time its tag comes. Both follow the handheld's volume. Files are
kept as they come, so their size is the pack's size on the phone.

### 6.2 Built-in sounds

| Kind | Names |
| --- | --- |
| Moods for `# music:` (short original chip loops) | `calm` `tense` `sad` `night` `spy` `warm` |
| Named sounds for `# sfx:` | `tap` `tick` `move` `ok` `err` `hit` `miss` `coin` `win` `lose` |
| Presets for `# ambience:` | `rain` `waves` `waterfall` `wind` `fire` `stream` |

A pack with no sound files at all can still sound right with these.

### 6.3 What stops and starts

Music, ambience and weather stay until a tag changes them. Saves remember them, so a loaded save sounds as it did.
Moods and chip songs play on the handheld's sound chip; a file plays as audio; starting one stops the other.

### 6.4 Chip files (`.mml`)

A `.mml` file in a pack is **JSON**, not bare MML text. It holds either a song or an effect, in the same shape an app
passes to `PAD.music.play` or `PAD.sfx` (SPEC.md section 6.3 has every field and the MML grammar).

A song, for `# music: music/theme.mml`:

```json
{ "bpm": 66,
  "p1": "@1 v8 o4 l4 g4. e8 d c | e2 a g | f4. e8 d c | d2. r",
  "tri": "v10 o2 l2 c g | a e | f >c< | g d",
  "loop": false }
```

`bpm`, `p1`, `p2`, `tri` and `noise` as in a song; it needs `p1` or `tri`. `"loop": false` plays it once; it loops
otherwise.

An effect, for `# sfx: sounds/bell.mml`:

```json
{ "wave": "triangle", "from": 196, "to": 185, "ms": 1100, "attack": 80, "decay": 700, "vol": 0.6 }
```

It needs `wave` (`square`, `triangle` or `noise`); `duty`, `from`, `to`, `ms`, `attack`, `decay`, `vol` and `vibrato`
as in `PAD.sfx`, pulled into range. A file that does not parse, a song given to `sfx` or an effect given to `music`
plays nothing.

## 7. Paths

A path in a tag is looked up in the pack in this order:

1. relative to the main story file's folder (`../` works)
2. from the top of the pack
3. both again, ignoring case
4. by file name alone, when exactly one file in the pack has it (for packs zipped a folder deeper than the paths say)

A leading `http://host/` or `https://host/`, and anything from `?` or `#` on, are removed; `%20` and the like are
decoded. A path that finds nothing is listed in About under missing files, and its tag does nothing.

**Write every path out in full.** The import finds the files a story needs by reading its tags without running it. A
path built at play time (`# bg: pics/{place}.png`) is not seen, so its picture is never imported. Write a choice
between known paths with conditions instead.

## 8. Ink: what works and what does not

Everything Ink does runs: variables, conditions, functions, lists, tunnels, threads, once-only and sticky choices,
visit counts, glue, random. Choice text keeps the inline styles of section 3. The first press of A on a list of
choices only points at the first one, so a player tapping through lines never makes a choice by accident.

- **`EXTERNAL` functions:** nothing outside the story is ever bound to them. An `EXTERNAL` with an Ink function of the
  same name (Ink's fallback) runs that function (1.21.10; before that such a story stopped when it started). One with no
  fallback stops the story as soon as it starts, and About lists its name. Converters: give every external a fallback.
- **Dynamic tags** (`# bg: {x}.png`) run, but their files are not imported (section 7).
- **Text input, timers and real-time events** do not exist in Ink, and the Theater adds none.

## 9. What is not the author's job

The Theater keeps saves: one automatic save at every choice and nine slots the player fills from the menu card (START while playing), with
the stage (background, figures, music, ambience, weather) in each. It keeps the last lines for the backlog, the endings
seen, and the player's text size and font. A story never writes saves, menus, a title screen or settings, and should
not tell the player which keys to press. Importing a pack again makes a new entry on the shelf; the old entry keeps its
saves until the player deletes it.

## 10. A minimal pack

```
the-last-bus.zip
  story.ink
  pics/stop.png       a bus stop at night, 16:9 (or 160 x 90 pixel art in the four tones)
  cast/Mei.png        a woman with an umbrella, transparent background
  sounds/bell.mml     { "wave": "triangle", "from": 1320, "to": 1300, "ms": 600, "attack": 2, "decay": 590, "vol": 0.5 }
```

`story.ink`:

```ink
# title: The Last Bus
# author: Your Name
# license: CC-BY-4.0

VAR waited = false

# bg: pics/stop.png
# music: night
# ambience: rain 0.6
# chapter: One / The Stop
Ten past eleven. The rain has not stopped since noon.
# show: Mei left slide
Mei: Is the last bus gone?
* [Wait with her]
    ~ waited = true
    You sit down on the wet bench. # dim: Mei
* [Walk home]
    # hide: Mei slide
    You turn up your collar and go.
- # sfx: sounds/bell.mml
{ waited:
    Headlights. The bus comes round the corner after all. # end: The Last Bus
- else:
    Behind you, a bell rings at the stop. # end: On Foot
}
-> END
```

For both languages, add `story.zh.ink` beside it (and rename this one `story.en.ink`), with `# title:` and the lines in
Chinese and the same paths.

## 11. Converting from another engine

Map each thing the old story does to one of these:

| In the old engine | In the pack |
| --- | --- |
| scenes, rooms, CGs | a picture and `# bg:` (or `# image:` for a one-off over everything) |
| characters on screen | `# show:` / `# hide:` with `cast/<Name>.png`; expressions as `# show: path` |
| "Name: line", name boxes | `Name: line` in the text, or `# speaker:` |
| narration | plain lines (`# speaker:` with nothing if a line looks like a name) |
| menus, branches | Ink choices, `->` diverts, knots and stitches |
| flags, counters, inventory | `VAR`, Ink lists |
| background music | `# music:` with a file, a `.mml` song or a mood |
| sound effects | `# sfx:` with a file, a `.mml` effect or a named sound |
| fades to black, transitions | `# fade: out` / `# fade: in`; a new `# bg:` also ends a fade |
| rain, snow | `# weather:` and `# ambience:` |
| chapters | `# chapter:` |
| endings | `# end:` on the last line, then `-> END` |
| phone or chat screens | `# sms` |

What is lost: colour (everything becomes four tones), more than three figures at once, any place but left, center and
right, zoom and camera moves, animation other than sliding in and out, timed text and auto-advance, typing effects,
video, per-story fonts and colours, voice acting kept in step with lines, mini-games, text input and timers. Say what
was cut in the pack's README so the player knows.

Before you hand the pack over:

1. Compile it. An `.ink` that does not compile does not import, and the Theater shows the compiler's first error.
2. Check that every path in a tag is written out in full and that the file is in the pack.
3. Put `# title:`, `# author:` and `# license:` at the very top of each language's story.
4. Keep both language files in one folder, and give every `EXTERNAL` a fallback function in Ink.
5. Import it on the handheld and open About: it lists unknown tags, missing files and external functions.
6. Ship only words, pictures and music you may share. A pack is its author's; the Lo-PDA repository and store carry
   only content under the licences in LICENSING.md.
