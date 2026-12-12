# 爵士乐句 / Jazz Lines: design (2026-12-12, 0.1.0)

A store app (`registry/apps/jazz-lines`, education) for practising jazz guitar lines over a looping band. It is the
offline, portable side of the jazz guitar course whose website is github.com/nowheremanx/jazz-guitar; both use the
same exercises and the same fingering solver.

## What 0.1.0 does

- Home: the lessons and their exercises (one lesson, ii-V-I, with two exercises: guide tones and an arpeggio line with a b9).
- Practice: the line on standard notation and tab together, tab only, or staff only (one button cycles them, the choice is saved).
  Chord names over each bar. Bars wrap to the width; at 331 px one bar per row.
- Play loops a band under the line: the solo and the bass on the nylon-string guitar voice, comping on a soft electric-piano-like keys voice in the Charleston rhythm (one, and of two), and a bass
  on the root and fifth. "Solo off" mutes the line so the player improvises over the band. Speed 50%-125%.
  A plays and stops, B goes back. The note being played is lit with a mid-tone column.

## How

| File | What |
|---|---|
| `src/line.js` | The fingering solver, the same file as `core/line.js` in jazz-guitar. One finger per fret from a position, stretches of one fret at a cost, open strings and shifts cost; a Viterbi pass fingers the whole phrase at once. |
| `src/chords.js` | Copied unchanged from chord-book; comping voicings come from `jazzVoicings` (shell for guide tones, drop 2 for the line), picked per bar so the hand moves least, never with open strings. |
| `src/guitar.js` | Copied from chord-book's Karplus-Strong guitar, plus `at(midi, t, dur, vol)` to schedule one note on the AudioContext clock, and `keys(midi, t, dur, vol)`: a small additive piano (inharmonic partials, detuned pairs, lowpassed) for the comping, because the steel string sounded harsh in chords (owner, 2026-12-12). |
| `src/band.js` | An exercise to a timed band: notes in beats, a voicing and bass notes per bar. |
| `src/sheet.js` | SVG in the four tones: staff (written an octave up, flats for black keys, ledger lines, accidentals remembered per bar), tab, chord names, a column marker per note. |
| `src/app.js` | The two screens, the 0.2 s look-ahead scheduler, the cursor on the same clock. |

The app's own Web Audio does not follow the runtime's volume (SPEC.md 4); like chord-book it keeps the guitar quiet.
With no AudioContext the cursor still runs and a line says the band is silent.

The treble clef is the Unicode character U+1D11E in a serif font; check it on an iPhone. If it does not render there,
draw it as a path instead.

## Music

Every line is original, written for this course (SPEC.md 6.3). The website credits The Jazz Piano Site for the order of
its topics; no text or example comes from it.

## Next

- More lessons, following the website: shell voicings, the minor ii-V-i, blues, rhythm changes.
- Transpose to any key (the solver re-fingers the line; voicings are found per chord).
- A swing feel for eighths, and a metronome click.
