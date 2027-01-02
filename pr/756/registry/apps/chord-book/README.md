# 和弦大全 / Chords: notes for maintainers

A guitar chord dictionary for Lo-PDA. This version covers **32 chord qualities plus slash chords, in standard tuning
(EADGBE) only, with a capo from 0 to 12, and an optional jazz layer (All / Jazz)**; other tunings and a left-handed
layout are not planned yet. It has 65 hand-written open and slash shapes, 35 hand-written jazz shapes, up to 24
voicings each, four pictures of a chord, 32 common progressions with a note on why each works and a page of real-world
notes (1.6.2), a scale view for improvising, a finder that names the chord your fingers make, and a scrolling help
screen that explains the terms the four pictures, the picker and the finder use (1.5.3). Sound is a plucked string made
in the app: a 2.5 s physically modelled string (an exactly tuned Karplus-Strong loop) with a 75 ms raised-cosine fade at
its end, in three voices (1.6.1, rebuilt as three instruments in 1.6.5) — Steel (a picked dreadnought, default), Nylon
(a classical played with the fingers) and Electric clean (a pickup through a clean amp) — six strings at 0.08 each under a 0 / 0.30 / 0.55 master (0.264 at Mid), and a short PAD.music
arpeggio when no AudioContext can be made.

This file says where things are and what must not break. Why things are the way they are is in
[`docs/design/chord-book.md`](../../../docs/design/chord-book.md) (the design, section 13 for each version's changes) and
[`docs/decisions.md`](../../../docs/decisions.md) section 76 (each version's decisions, with the owner's requests).

## Files

`index.html` is the shipped app. Its `<script data-src="src/...">` blocks are filled from `src/` by the bundler, so edit
`src/` and never the filled blocks. The CSS and the markup live in `index.html` itself.

| File | What it holds | Pure (no DOM, no PAD) |
|---|---|---|
| `src/chords.js` | Note names, the 32 qualities, name parsing and spelling, the hand-written shapes, the voicing generator, the jazz layer (`JAZZ_FIXED`, `jazzVoicings`, `canJazz`), fingers, scores, sorting, naming a voicing (`identify`), each string's note and degree | yes |
| `src/draw.js` | The four pictures as tone buffers (0 ink, 1 dark, 2 mid, 3 paper), their hit tests, and `paint` onto a canvas | yes, except `paint` |
| `src/guitar.js` | The Karplus-Strong string and the strum, with the app's own AudioContext | no |
| `src/progs.js` | The progressions table, its why-it-works notes and each card's real-world notes; `forChord` finds and spells the ones a chord is in | yes |
| `src/metro.js` | The practice page's metronome: where each beat falls (count-in, the card's bars, laps), the tempo marks, and the runner that puts clicks on the audio clock ahead of time | yes |
| `src/scales.js` | The improv view's scales per quality, the four kinds of note, picking the mode from a key | yes |
| `src/app.js` | Screens, keys, the save | no |

The load order in `index.html` matters: chords, draw, guitar, progs, scales, metro, app. The later files use the earlier
ones' globals (`Chords`, `Draw`, `Guitar`, `Progs`, `Scales`, `Metro`).

## The main screen

From top to bottom:

- **Header:** the chord name, which opens the picker; 返回 / Back, which appears only after a progression chip jumps
  to a chord and reopens that list; 进行 / Progs, the progressions of the chord in view; the view button. A chord opened from a
  progression keeps the key's spelling here (`G#dim7`), and the quality line adds the book's own name (`减七 · Abdim7`);
  a normal pick, search or recent chip clears the note (1.4.4).
- **Picture:** one of four views.
- **Quality line:** the chord quality, or in the improv view the scale's name.
- **Info line:** the frets, the voicing's number and its position, or in the improv view the scale's degrees. With a capo
  on, the frets are followed by `变调夹 n · 实际 X` / `Capo n · sounds X`: the frets, the capo and the real chord are
  never dropped when the line is long; the voicing's number goes first, then the position. Under the Jazz filter the
  shape's family (`Shell`, `Drop 2`, `Drop 3`, `Rootless`, `Triad`) is the last word, and it is the first thing dropped
  when the line is long, before the position; a temporary finder or progression shape has no family (1.5.0).
- **Bottom row:** one 44 x 44 cell per string, or in the improv view the why and the legend. A tap on the why opens it
  in full on its own screen (`#whyfull`). A tap on a cell plays that string alone; a finger slid across the row strums
  the strings it crosses, each one sounding as the finger enters its cell, so left to right is a down strum and right to
  left an up, and a muted `x` stays silent (1.7.0).
  The runtime's ⋯ menu offers 说明 / Help (runtime 1.8.0, `PAD.on("help")`); it opens the same help screen as the
  picker's 说明, over whichever screen is showing (1.7.0).
- **Footer:** previous, arpeggio, strum, next. In the improv view previous and next become Prev scale and Next scale, and
  both are off when the chord has a single scale. Arpeggio (0.18 s between the strings) and Strum (0.012 s) work in every
  view, one click each. There is no mute button: the picker's 声音 / Sound row (off / low / mid) is the one switch, and
  the phone's silent switch turns the guitar off too.

The view button cycles through four views. The view is saved as `set.view`.

| `set.view` | Shows | A tap plays | Left / right |
|---|---|---|---|
| `box` (框图) | The voicing on 6 strings x 5 frets, fingers in the dots, the root as a square, a barre as a bar (finger 1, or a ring finger as in C9 x32333) | the note at that string and fret, among the five frets (and the open strings when the box starts at the nut) | voicing |
| `neck` (指板) | The voicing on 15 frets, with the chord's notes elsewhere as small dots | the note anywhere on 15 frets | voicing |
| `map` (度数) | The box's five frets with every place named by its degree | as `box` | voicing |
| `scale` (即兴) | The chosen scale on 15 frets: root square, chord tone dot, tension ring, avoid cross | as `neck` | scale (both buttons off when there is only one) |

A swipe slides the picture (`slide()` in app.js). The words and the hit tests change at once; only the picture moves.
The finder opened from the picker starts from the pending chord's first voicing, and its Back returns to the picker
(`finderFromPicker` in app.js); 看这个和弦 always goes to the main screen.

### The picker

The root and bass grids write the common enharmonic beside the book's name (`C#/Db`, `Eb/D#`, `F#/Gb`, `Ab/G#`,
`Bb/A#`), from the pure array `Chords.PICK_NAMES`. Only those labels change: a tap still selects the pitch class, the
selected state is still the pitch class, the bass grid still leaves the root out, and the title and every chord name,
tone name, search result and save keep `Chords.NAMES` (so tapping `C#/Db` gives C#). Five characters fit the four-column
grid at 331, and the cells stay 44 px tall (1.4.5).

Above the order row is `#jbar`, the 指型 / Shapes filter (1.5.0): `全部 / All` and `爵士 / Jazz`, two 44 px cells in a
`grid2`. It picks between `Chords.voicings` and `Chords.jazzVoicings`; the all list is exactly the 1.4.10 one, and the
jazz list is at most 24 shapes in five families. It takes effect at once (`set.filter`, `store()`, repaint), and Back
does not undo it. The whole row hides for a chord with no jazz shape (a power chord, Am/G, any slash bass that yields no jazz shape, or one of the 18 chords that
never open); the main screen then uses All even when the saved filter is `jazz`, and the row comes back selected when a
chord with jazz shapes does (section 16.4).

The capo row, 0-12 (`#capo`, a `grid4` with 13 cells). It takes effect at once, like the order and the
sound: `set.capo`, then `store()` and a repaint of the main screen behind the picker. A new capo is a new real chord and
a new real scale, so the key's spelling (`spelledName`) and the chosen scale (`md`) are cleared with it (1.4.10).

Between 声音 and 变调夹 is the tone row, 音色 / Tone (`#tone`, a `grid3`): 钢弦 / 尼龙 / 电 clean, or Steel /
Nylon / Electric. It is touch-only, like the capo row (the bass row's keys came in 1.6.4, below), and takes effect at once: `set.tone` (0/1/2),
`Guitar.setTone`, `store()`, a repaint and a full E major preview `[40, 47, 52, 56, 59, 64]` (a tick instead at level 0).
`Guitar.setTone` clamps to 0-2, clears the note cache and stops what is ringing, so no string carries on in the old
voice; the same voice again is no work. An old save, or a tone outside 0-2, is Steel (1.6.1). Since 1.6.5 the three
are three instruments rather than three settings of one string: see the parameters under "Rules the screen depends on".

Below it, the picker's last row is `说明 / Help` (`#phelp`), full width: it opens the help screen (1.5.3).

### The help screen (1.5.3)

`#phelp`, the picker's last row, opens `#help`, one `.screen` with a 返回 header and a scrolling `#hbody`: ten short
sections (`h3` + rows, `.hsec`) in both languages, from the `HELP` array in `app.js` beside `T`. They explain the four
pictures, chord names and enharmonics, Common / Position, the degrees and tension / avoid, the capo, the five jazz
families, the progressions and 主和弦, the finder's x / o / · and temporary shapes, the footer's Strum / Arpeggio and
the swipe on the string row, sound off in the picker, and
this book's scope. The body is built once at startup with `document.createElement` and `textContent`. B closes the help
first, then the picker's own B closes the picker; `#hback` does the same, and the picker stays open behind it. It only
explains: `chords.js`, `draw.js`, `guitar.js`, `progs.js` and `scales.js` are untouched, and every default list, the
Common order and the hash `2099df65` are the same (docs/design/chord-book.md 17).

### The keyboard (1.6.4)

The picker and the finder take the desktop keyboard without moving a control:

- **Picker:** SELECT moves the arrows between the root row and the bass row, and the row in use gets a dashed
  `.pickfocus` frame; ← / → change the focused row (the root, or 无 plus every pitch class but the root), ↑ / ↓ still
  change the quality. A / START apply the pick, B closes, and touch is unchanged.
- **Finder:** SELECT puts a `.cursor` frame on the first x / o cell; the arrows move it round the six rows (x / o and
  five frets) and six strings, A changes the cell the way a tap does, START shows the chord, and B or SELECT leaves the
  cursor. With no cursor, ← / → still move the base and A / START still show the chord.
- The rename: the header button says 进行 (2 characters) and the title `{c} 的和弦进行`; English keeps `Progs` and
  `Progressions with {c}`. The help screen has one Keyboard row for each screen.

### The capo: a shape and the chord it sounds

The header, the picker, the voicings, the save and the finder's frets all hold the **shape**; everything played or worked
out by key holds the **sounding** chord, `Chords.transpose(shape, capo)` (root and bass moved, quality unchanged). So C
x32010 under capo 2 is written `C` in the header and `实际 D` in the info line, and its strings are D F# A D F# with the
shape's degrees R 3 5 R 3.

`Chords.midiOf(frets, capo)`, `strings(frets, c, capo)`, `identify(frets, capo)` and `Draw.scale(notes, capo)` take the
capo as an optional last argument; 0 is a no-op. `strings` looks its degrees up with `OPEN + frets` (the shape) and adds
the capo only to `midi` / `pc`. `Draw.box`, `map` and `neck` take no capo at all: they are pictures of the shape, so the
four pictures are the same at every capo (an e2e test compares `#pic` pixel by pixel at 0, 2 and 12).

### The jazz layer (1.5.0)

`Chords.jazzVoicings(c)` is a second list for the same chord, cached in `JCACHE`; `Chords.voicings`, `generate`, `CACHE`
and `SHAPES` are untouched (a unit test hashes all 384 default lists and expects `2099df65`). A jazz shape is still
`{frets, fingers, tier, rank, pos, barre}` plus `fam`, so `byPosition`, `fretText`, `Draw.*` and the save need no change.

The five families and their rules are in `docs/design/chord-book.md` 16.2:

- **Shell** (3 strings): root on the 6 / 5 / 4 string, with the third and the seventh (a 6 chord's 6, or an add9 /
  add11's added note, when there is no seventh). Only the 10 qualities whose three required tones fit.
- **Drop 2 / Drop 3** (4 strings): the four-note set is every required tone plus the fifth when a gap is left; a shape
  qualifies when raising its lowest note an octave puts the four notes in one octave with the raised note second-
  highest (drop 2) or third-highest (drop 3).
- **Rootless** (4 strings): the two guide tones and one colour from each group (13; 11 / #11; 9 / b9 / #9), then the
  fifth if short; never the root.
- **Triad** (3 strings): the three notes of a triad on adjacent strings, any inversion. `5` is not a triad and has no
  jazz list.

The hand-written table `JAZZ_FIXED` has 35 C shapes (21 shell, 12 drop 2, 2 drop 3), tier 90, moved to every root the
same way `MOVABLE` is; they come first. The computed families follow in the order Shell → Drop 2 → Rootless → Drop 3 →
Triad, each by `score - 0.3 * position`; each family keeps a quota (6 / 8 / 4 / 3 / 12) before the rest fill up to 24,
so the cap never cuts a whole family. `canJazz(c)` is true only when both lists have a shape, which is what the picker
uses to show or hide `#jbar`.

### The progressions screen

32 hand-written progressions (`src/progs.js`), each a card with its key, Roman numerals, a chip per chord (the one you
came from underlined), a Play button and a note on why it works. The sequence strums one chord a bar, holds a chord for
its `p.bars[i]` bars and fills the chip that is sounding; a second tap stops it. A chip opens that chord on the main
screen on the voicing it was played with, and the key's spelling follows. After that, a 返回 (Back) button appears beside 进行 (B does the
same): it reopens the same cards, tonic filter and scroll, with the original chord back on the main screen; 进行 still opens the new chord’s own progressions. A real
chord, capo or 指型 change clears this one-level return, so it never points at a different board (1.5.2).

The card's shapes are chosen together (`Progs.pickVoicings`, 1.9.1, docs/design/chord-book.md 23), the way songbooks
voice a progression: the chord you came from keeps the shape in view, and the others take familiar shapes (open
chords, the E and A barres, then the C and D shapes; a small `MORE` table of the dim, aug, 6, sus4 and minor-line grips
every barre chart prints) that sit close on the neck and are easy to change to, round the whole loop. In C the pop loop
is x32010 320003 x02210 133211. A `MORE` shape is not among the chord's own 24, so a chip opening one shows it first as
a temporary voicing.

Each card's 听 / Play row also has a 练习 / Practice button: it opens an overview of every chord in that card, each on the
voicing Play uses (1.6.0), with a metronome under it (1.9.0, below).

The progressions header has one compact 44 px filter button (`#gfilter`, 主和弦 / Tonic); there is no separate row, and
the title keeps `flex:1`, so it takes the whole width whenever the button hides. All cards show by default;
`主和弦 / Tonic` keeps only the cards where the chord is the tonic of its key (`r.p.ch[r.at][0] === 0`, 12 of C's 15),
and the button then reads `全部 / All` in the on style. The filtered array is the list everywhere: the cards drawn, the
`seq.card` index, the keyboard focus and what Play plays. Toggling stops a running sequence, clears the focus and scrolls
to the top; every visit starts with all cards. The button appears only when there is a mix to choose between: a chord
with no tonic card (Bdim is only vii° of the circle) or with every card already tonic (Cmaj7's two) hides it, so the
filter never leaves an empty screen or does nothing (1.4.5; moved into the header in 1.6.3).

Each card's `.why` is followed by a full-width 44 px `现实用法 / In use` button; see the real-world notes below (1.6.2).

### Real-world notes (1.6.2)

Every card carries a second text beside `why`: `use: {where, feel, how}` in both languages (`src/progs.js`). **场景 /
Where** is the genre, era or scene a progression turns up in; **感觉 / Feel** is tempo and groove (straight or shuffle, a
bar or two beats a chord, strummed, picked or held; the twelve-bar blues keeps its 4-2-2-1-1-2 count); **怎么弹 / How** is
one or two practical moves (a substitution, a turnaround, a bass line, a half-step voice move, an extension, dynamics),
chosen from that card's own chords. A field is one or two short sentences.

Under the `why`, the `现实用法 / In use` button (`.guse`, no drop shadow) opens `#inuse`, a `.screen` between `#progshapes`
and `#finder`: a 返回 header with the card's name · key · `变调夹 n`, and a scrolling `#ibody` of three `h3` + `p`
sections (场景 / 感觉 / 怎么弹, or Where / Feel / How). `openInUse(n)` reads `gshown[n]`, so it follows the tonic filter;
the card list stays open behind, and B or 返回 closes the notes first (a second B closes the list). Nothing is rebuilt and
`playProg` is untouched: a running 听 keeps going under the page, and the return is the same cards, filter and scroll.
While the page is open the other keys do nothing.

**No names.** The only work named anywhere in the app is Pachelbel's Canon (public domain, already in that card's `why`);
the real-world notes name genres and eras only, never songs, artists, albums, lyrics or a recognisable melody. They say a
choice is common or worth trying, never "correct".

The optional 6–8 extra cards in #529 are deferred; adding them later means appending to `LIST` with `why` and `use`, and
leaves the 32 cards, the default list and the hash `2099df65` alone.

### The practice page: shapes overview (1.6.0) and metronome (1.9.0)

A card's 练习 / Practice button (指法 / Shapes before 1.9.0) opens `#progshapes`, a full-screen scrolling two-column grid with one cell per chord, in card
order: the chord's name, its Roman numeral and a 104 x 104 box of the exact voicing the card's Play uses. That is
`voicingFor(r, i)`, the same call behind the sound, so the box and the strum are one hand; the box's root is the shape's
root below the capo, as `Draw.box` always takes it, while the subtitle names the real key and adds `变调夹 n` (15.2).
The chord the card came from is underlined. A tap on a cell closes the overview and runs the same `jumpTo` as a chip, so
the 1.5.2 返回 (or B) reopens the same cards, filter and scroll; the overview is closed first so it cannot sit above the
main screen. Four-chord cards are 2 x 2 and fit at 331 x 473 with the metronome under them (name and numeral share a
line since 1.9.0 to make the room); an eight-chord card scrolls. A chord with no shape is drawn
disabled with `这个和弦没有按法`. B closes the overview before it closes the progressions; there is no other key. The tab
(六线谱) view in #527 is **not wanted for now**: the owner (2026-11-29) accepted the box overview for progressions;
tab, with a switch to a five-line staff, is deferred until future improv-lick examples (docs/design/chord-book.md 18.5).

The metronome (1.9.0, `src/metro.js`, docs/design/chord-book.md 22): four beat squares in the header (the bar's first
bigger), the lap at the end of the card's line, and `−` / tempo / `+` / 开始 (Start) at the foot. Start counts one bar
in (预备 4 3 2 1, the first chord already framed to hold, no dashed frame yet), then the card's chords light in turn for their `p.bars` (four beats a bar, 4/4 for every card), looping, with
第 n 遍 / Lap n: the chord sounding has a thick frame and its name reversed, the next one a dashed frame, and the grid
scrolls to it. The tempo steps along a mechanical metronome's marks, 40 to 160 (`Metro.TEMPI`), default 72; − and +
repeat while held, ← ↓ and → ↑ do the same, A starts and stops, B leaves (and stops). It is saved as `set.bpm`. While it
runs a tap on a cell strums that chord and stays; stopped, a tap opens it as before. The clicks are scheduled on the
AudioContext's clock about 0.12 s ahead (`Metro.Runner`), so a slow timer never moves a beat; the screen follows each
beat as its time comes. The click (`Guitar.click`) is a soft wood block: two sines, 880 Hz on beat one and 660 Hz on the
others, 2 ms in and a 20 ms fall, through the guitar's master, so the 声音 switch sets it and Off is silent (the squares
still move). A hidden page, Back or B stops it, and it never restarts by itself; the phone's silent switch silences it.

### Rules the screen depends on

- **The picture's scale.** `Draw.paint` scales the canvas by a whole number to fit `#pwrap`, so every row around
  the picture has a fixed height. If a row grows, the picture drops from 3x to 2x for that one chord. An e2e test steps
  through every voicing of C and Ebmaj7 on the smallest and a large screen to catch this.
- **Four tones only.** Every pixel is one of `#1f2a14 #4a5a32 #7d8a58 #a3ad7e`. That is why the slide moves in whole
  css pixels and never fades. It is also why the degree names are dark or mid text and not colours.
- **No `drawImage` after `putImageData`.** Safari swaps red and blue on that path. The sliding ghost canvas is painted
  with `Draw.paint` from the previous buffer.
- **Three voices (1.6.1; three instruments since 1.6.5).** `TONES` in `guitar.js` is one instrument per row. A note is
  a string loop tuned to the fraction of a sample (a one-pole loss filter and a first-order allpass), so every voice is
  in tune (the older two-tap loop played a high fret up to 14 cents sharp) and the buffer plays at rate 1. Each row
  says how the string is set going (`exc`, the pluck's lowpass, and `at`, the pluck point as a fraction of the string;
  `attack` and `pick` for the pick's tick), how long it rings (`t60` at 110 Hz, `hi` at 4 kHz, a little longer on low
  notes), a second plane of the string (`twin` level, `cents` sharp: steel's slow shimmer), and what it drives: an
  acoustic `body` of peaking resonances (air near 95 Hz, top near 200 Hz, and Steel's presence near 3 kHz, Nylon's
  `lowpass` at 3.6 kHz), or an electric `pickup` (its own comb at 0.21 of the string and a 2.9 kHz resonance) into a
  soft-clipping amp (`drive`) and a cabinet's roll-off (`cab`). `gain` evens the voices out after each buffer is
  normalised to a peak of 1 (Steel 1, Nylon 0.8, Electric 0.5, so no string goes over 0.08), and `gap` scales a strum
  (a gap under 50 ms): Nylon's thumb 1.7 x, Electric's pick 0.8 x; an arpeggio and single notes keep their gap. The
  cache key is `tone:midi`, and `setTone` clears it and calls `stop()`; the 2.5 s length, 75 ms fade, peak
  normalisation, 0 / 0.30 / 0.55 master and the
  `PAD.music` fallback are shared by all three. The picker's tone preview is a full E major `[40, 47, 52, 56, 59, 64]`.
  Twelve-string and muted are not done; twelve-string waits on the owner's device memory / CPU measurement.
- **Sound starts on a click.** Strum, Arpeggio and a tapped string play on the `click`, which arrives on the release,
  because iPhone only lets audio start in a gesture that ends; the long press that used to turn Strum into the arpeggio
  is gone (1.7.0), and the two are buttons of their own. The guitar's own AudioContext is tried first (`suspended` and `interrupted` are
  both resumed); if it cannot be made, or has no usable `resume()`, `PAD.music` plays one quiet pulse arpeggio of the same notes
  and `Guitar.play` still returns true; only without `PAD.music` does it return false. The fallback replaces the previous
  pulse instead of letting tapped strings ring together.
- **The iPhone's silent switch and interruptions (owner, 2026-11-29).** The hardware silent switch mutes the app's
  guitar; flipping it back lets the still-ringing tail be heard. A Siri interruption returns and resumes. The lock
  screen or switching apps cuts the sound, which is normal iOS behavior and not a bug; a playing progression's card
  used to keep saying 停 and a chip stay filled, and now goes back to 听 (1.6.4). Nothing is claimed for other
  devices, or about the sound continuing while locked.
- **A chord with no voicing never opens.** Eighteen root / quality / bass combinations have no voicing: `Ab9/B`, the m9
  family over some basses (`Ebm9` over G, Bb and B; `Bbm9` over D, F, F# and B), the 1.4.7 batch's `D7#9/Eb`,
  `F7#9` over C, C# and Bb, `A7#9/Bb`, `Bb7#9/Eb`, `Ab6/9/B` and `Bbmaj9/C#`, `C7b9/B`, and 1.4.9's `Cm13/B`. `go()` in
  app.js checks `Chords.voicings(c)` first, plays `err` and leaves the main screen
  alone; the picker's 好, search, recent chips and 在指板上点出和弦 all stay put and say 这个和弦没有按法 / No voicing for
  this chord, and the finder does not open. The main screen's ↑ ↓ 换性质 is refused too, but silently apart from the
  `err` sound (the main screen has no message row). An old save holding one of them starts on C (1.4.4).
- **The jazz list never hides a chord.** `Chords.jazzVoicings` is a display layer only: a chord with no jazz shape keeps
  its all list and hides `#jbar`; the connection's play, the card's shapes and `identify` still use the all list and
  the notes, so a display switch never changes the sound. A shape played by a progression that is not in the jazz list
  becomes a `temp` first voicing, with no family name (1.5.0). A temp is only put first when the current pool does not already hold those frets; switching back to a list that has it leaves it at its real index (All stays 24 distinct shapes).
- **No chin pad.** SELECT exists only as Shift on a computer keyboard. Every key has a button on screen.
- **Keys are what the code does.** In the picker ← → change the root and ↑ ↓ the quality; the bass row is touch-only.
  In the finder ← → move the position; its x / o row and 6 x 5 grid are touch-only. Every one of those actions also has
  a button (the bass row, the grid, the why line, the two strum buttons). The string row plays from a tap and from a
  slide, and from the keyboard's own click on a focused cell (1.7.0).

## Data that is ours

Nothing comes from an outside chord database. The shapes in `chords.js` are hand-written. The rest are generated and
scored. The progression notes, the real-world notes and the scale explanations are our own words. A progression or a
mode is not anyone's property; songs are not named.

`scales.js` writes the avoid notes by hand per chord and scale instead of deriving them from one rule, because the
textbook exceptions matter. A b9 over a dominant chord is a tension. The 3 over a sus4 is avoided although it sits
below a chord tone. The tests check that every avoid note is a half step over a chord tone, or the 3 of a sus4.

## Saved state

`PAD.save("set", {v: 1, cur: {root, q, bass, i}, sort, view, vol, lastVol, capo, filter, tone, recent})`. `adopt()` in app.js reads older saves:

- 1.2.0's `map: true` becomes `view: "map"`.
- a save from before 1.4.10 has no `capo`: it opens at 0; only a whole number 0-12 is believed.
- a save from before 1.5.0 has no `filter`: it is `"all"`; only `"all"` / `"jazz"` are believed. It stays `"jazz"` even
  when the chord in view has no jazz shape, so the next jazz chord comes back on the jazz list.
- a save from before 1.6.1 has no `tone`: it is Steel (0); only 0, 1 and 2 are believed (Steel, Nylon, Electric clean).
- Anything it does not know is dropped.

The scale chosen in the improv view is not saved: a new chord starts on its default.

## Build and test

From the repo root:

```sh
node tools/bundle-app.mjs registry/apps/chord-book   # after any change in src/
node tools/check-app.mjs registry/apps/chord-book
node tools/build-index.mjs                           # after a version or manifest change
node --test tests/chord-book.test.mjs                # the pure files in node:vm
node --test tests/e2e-chord-book.test.mjs            # the screens in Chromium; skipped without Playwright, run in CI
```

- **Unit tests:** `tests/chord-book.test.mjs` checks the shapes, the golden first choices for common chords, the
  generator's rules, the jazz families' rules and quotas, the default list's FNV-1a hash, the progressions, the degree
  names, the hit tests and the scales. It also checks the 1.6.2 real-world notes: all 32 cards have `where`, `feel` and
  `how` in zh and en, non-empty and one line, within 80 (Chinese) and 240 (English) characters, and no card repeats
  another's words in the same field. A fake AudioContext (no real sound) checks the 1.5.1 buffer: its end fades,
  every sample stays within ±1, `interrupted` is resumed, and without a context the fallback MML is built. It also
  checks the 1.6.1 voices: Steel is the default and rebuilds byte for byte, Nylon and Electric clean are new buffers
  of the same 2.5 s with their own samples, every buffer peaks at 1, a tone past 2 clamps, and each change clears the
  cache. Since 1.6.5 it also measures the difference on midi 48: what is left at 1.2–1.3 s against 0.05–0.15 s puts
  Nylon below 0.8 x Steel and Electric above 1.6 x, and the zero-crossing rate at 0.1–0.6 s puts Nylon below 0.6 x
  Steel; every voice is within 2 cents on midi 40, 45, 64 and 76; a strum spreads wider on Nylon and narrower on
  Electric while an arpeggio keeps its 0.18 s; and no string's gain is over 0.08.
  The objects come from another realm (`node:vm`), so spread an array (`[...x]`) before `deepEqual`.
- **Screen tests:** `tests/e2e-chord-book.test.mjs` drives the screens with a fake PAD. `window.__press(k)` is a key,
  `window.__saves` the save store. Wrap `window.Guitar.play` to see which notes played. It now also covers the help
  screen at both sizes: ten sections, the scroll to the last one, no sideways overflow, the 44 px row, and B / 返回
  each closing the help before the picker (1.5.3). The shapes overview (1.6.0) is covered too: a four-chord card's four
  cells and boxes at both sizes with a jump through 返回, the same notes as Play, the eight-chord 卡农 card scrolling at
  the small screen, B closing the overview before the progressions, the capo shape and the jazz shape, and the English
  words. The tone row (1.6.1) is checked at both sizes: three 44 px buttons, the default Steel, Nylon and Electric
  clean taking effect and being saved, the selection surviving a close and a reload, an old save and `tone: 7` falling
  back to Steel, and the English words. The real-world notes (1.6.2) are checked at both sizes: the card's 44 px
  `现实用法` button opening `#inuse`, its title, the three 场景 / 感觉 / 怎么弹 sections, no sideways overflow, B and 返回
  closing it first while the cards' why, chips, Play and scroll stay put, and the English Where / Feel / How. The tonic
  filter (1.6.3) is checked at both sizes too: the header button reads 主和弦 / Tonic and 全部 / All, the header and the
  page do not overflow at 331 (nor when a capo's longer title wraps), the 12-of-15 split, the focused list and the hidden
  button for Bdim and Cmaj7. The keyboard (1.6.4) is checked at both sizes: SELECT's frame on the root and bass rows,
  ← / → in each, the bass wrapping, ↑ / ↓ keeping the bass, SELECT's finder cursor, A changing the x / o and a fret
  cell, B leaving the cursor and a second B closing the finder, START showing the chord, and the 进行 / Progs labels.
  The lock-screen state (1.6.4) is checked at both sizes too: a playing card's 停 goes back to 听 when `document.hidden`
  turns true, no chip is left with `sel`, and restoring the page changes nothing. The footer and the string row (1.7.0)
  are checked at 331 x 359 and 331 x 473: the four buttons 上一个 / 分解 / 扫弦 / 下一个 (Prev / Arpeggio / Strum / Next)
  with no `#mute` and no tooltip, the improv view's scale labels, `#arp`'s 0.18 s against `#strum`'s 0.012 s and a held
  press that only strums on release, a mouse drag across `#tones` playing [48] [52] [55] [60] [64] once each (and
  backwards), the `x` cell silent, a tap playing one cell once, and the keyboard's own click on a focused cell.
- **Phone:** the PR preview link opens the app on a phone. iPhone Safari is the target that matters.

A change to this app alone needs no runtime version bump. Bump `version` in `manifest.json` and add a line to the
design doc's section 13 and to decisions.md section 76.

## Ideas not built yet

These are in `docs/design/chord-book.md` section 11:

- exporting a progression to Tape4;
- naming an arpeggio by ear with the microphone;
- tab phrases.
