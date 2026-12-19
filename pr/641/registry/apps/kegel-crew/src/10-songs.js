/* 劲肛团 / Kegel Crew: the five songs of an office day and their charts. Every tune here is original (Haowei Wu, 2026,
   MIT), written for this app, in the manner of a spin class, a disco and a square dance (the owner, 2026-12-19:
   "动感单车、dj舞厅、广场舞那种音乐"), international rather than Chinese-sounding (his word on the pentatonic first
   draft: "有点中国风了，不喜欢"): full seven-note scales, chord-tone hooks, a kick on every beat, and each song its own
   style so that the five are told apart: house, disco, progressive house, eurodance, and the party.
   A song is sections of whole bars. Each section names its chords (one a bar, cycled; "Am7,G" splits a bar in two),
   its drum pattern, bass and keys styles (src/20-score.js) and an optional lead: 16 steps a bar, "1"-"7" the scale's
   degrees from the key an octave up, "a"-"g" the same an octave higher, "A"-"G" an octave lower, "-" holds the note,
   "." rests. "fill" rolls the snare and sweeps a riser through the section's last bar.
   The chart is the same section's moves in beats: "q" a quick squeeze on the beat, "hN" a slow squeeze held N beats,
   "rN" N beats of rest, "-" one beat with nothing, "[ ... ]N" repeats. A section's chart fills exactly its bars.
   The moves follow the usual shape of pelvic floor practice: quick squeezes, slow holds of two to four seconds, and a
   rest at least as long as each hold. */
var SONGS = [
  {
    /* A minor, i-VI-III-VII: morning house, piano chords on the off-beat, a 3-3-2 hook */
    id: "standup", zh: "早会前", en: "Before Standup", bpm: 120,
    key: 45, scale: "minor",
    sections: [
      { bars: 2, chords: ["Am", "F"], drums: "build", bass: "off",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "off", keys: "stab",
        lead: ["5--5--3-5-6-5---", "6--6--5-6-a-6---", "5--5--3-5-7-5---", "4--4--2-4-5-7---"],
        chart: "[q - q - | q - q -]2 | [h4 | r4]2" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["a---7-a---c-b-a-", "a---7-6---5-6-7-", "5---3-5---7-a-b-", "b---a-7---5---7-"],
        chart: "[h4 | r4]2 | [q - q -]2 | h4 | r4" },
      { bars: 4, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "roll", keys: "pump",
        lead: ["5--5--3-5-6-5---", "6--6--5-6-a-6---", "5--5--3-5-7-5---", "4--4--2-4-5-7---"],
        chart: "[q - q -]2 | h4 | r4" },
      { bars: 2, chords: ["F", "Am"], drums: "none", keys: "pad",
        chart: "q - - - | r4" }
    ]
  },
  {
    /* F major, ii-V-I-vi: a disco, octave bass and short off-beat notes, then a sung chorus */
    id: "cubicle", zh: "工位迪斯科", en: "Cubicle Disco", bpm: 124,
    key: 53, scale: "major",
    sections: [
      { bars: 2, chords: ["Gm7", "C7"], drums: "build", bass: "octave",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Gm7", "C7", "Fmaj7", "Dm7"], drums: "dance", bass: "octave", keys: "stab",
        lead: ["..4.4.2.4...5.4.", "..7.7.5.7...4.5.", "..3.3.5.a...7.5.", "..6.6.5.6...a.6."],
        chart: "[q - q -]4 | [h4 | r4]2" },
      { bars: 8, chords: ["Gm7", "C7", "Fmaj7", "Dm7"], drums: "drive", bass: "octave", keys: "pump",
        lead: ["b---a-b-4-------", "7---6-7-5-------", "5---6-5-3-------", "a---6-5-6---4---"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 8, chords: ["Gm7", "C7", "Fmaj7", "Dm7"], drums: "dance", bass: "octave", keys: "stab", fill: true,
        lead: ["..4.4.2.4...5.4.", "..7.7.5.7...4.5.", "..3.3.5.a...7.5.", "..6.6.5.6...a.6."],
        chart: "[q q - -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Gm7", "C7", "Fmaj7", "Dm7"], drums: "drive", bass: "octave", keys: "pump",
        lead: ["b---a-b-4-------", "7---6-7-5-------", "5---6-5-3-------", "a---6-5-6---4---"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 2, chords: ["Gm7", "Fmaj7"], drums: "none", keys: "pad",
        chart: "r8" }
    ]
  },
  {
    /* D minor, i-VI-III-VII: progressive house, an arpeggio that climbs, then long notes over the whole floor */
    id: "report", zh: "周报", en: "Weekly Report", bpm: 126,
    key: 50, scale: "minor",
    sections: [
      { bars: 4, chords: ["Dm", "Bb", "F", "C"], drums: "build", bass: "off", keys: "arp",
        chart: "r4 [q -]2 [q q - -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "off", keys: "stab",
        lead: ["1-3-5-3-a-5-3-5-", "F-1-3-1-6-3-1-3-", "3-5-7-5-c-7-5-7-", "G-2-4-2-7-4-2-4-"],
        chart: "[q - q - q q - -]2 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["5-------3---4-3-", "3-------4---1---", "3-------5---7---", "7-----b---a-7---"],
        chart: "h6 r6 h6 r6 [q q - -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-------7---5---", "6-------5---4---", "5-------7---a---", "b-----a---7-b---"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "breakd", bass: "half", keys: "arp", fill: true,
        chart: "h8 r8" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "off", keys: "stab",
        lead: ["1-3-5-3-a-5-3-5-", "F-1-3-1-6-3-1-3-", "3-5-7-5-c-7-5-7-", "G-2-4-2-7-4-2-4-"],
        chart: "h6 r6 h6 r6 [q - q q]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-------7---5---", "6-------5---4---", "5-------7---a---", "b-----a---7-b---"],
        chart: "[q q - -]2 [q -]4 h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "build", bass: "half", keys: "pad",
        chart: "q - q - r4 r8" }
    ]
  },
  {
    /* E minor, i-III-VII-VI: eurodance, a sixteenth-note riff that will not stop, the hardest push of the day */
    id: "commute", zh: "通勤地铁", en: "Rush Hour", bpm: 128,
    key: 52, scale: "minor",
    sections: [
      { bars: 4, chords: ["Em", "G", "D", "C"], drums: "build", bass: "drive",
        chart: "[q -]4 [q q q -]2" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "drive", keys: "stab",
        lead: ["a-a-7-a---5-7-a-", "c-c-b-c---7-b-c-", "b-b-a-b---4-5-7-", "a-a-7-a---5-6-7-"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "roll", keys: "pump", fill: true,
        lead: ["5---7---a---b---", "c-----b-a---7---", "b---a---7---5---", "6-----5-3---5---"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "drive", keys: "stab",
        lead: ["a-a-7-a---5-7-a-", "c-c-b-c---7-b-c-", "b-b-a-b---4-5-7-", "a-a-7-a---5-6-7-"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["5---7---a---b---", "c-----b-a---7---", "b---a---7---5---", "6-----5-3---5---"],
        chart: "h8 r8 [q q q -]4" },
      { bars: 8, chords: ["C", "D", "Bm", "Em"], drums: "breakd", bass: "half", keys: "arp", fill: true,
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-a-7-a---5-7-a-", "c-c-b-c---7-b-c-", "b-b-a-b---4-5-7-", "a-a-7-a---5-6-7-"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 6, chords: ["C", "D", "Em", "Em"], drums: "build", bass: "half", keys: "pad",
        chart: "[q -]4 r8 r8" }
    ]
  },
  {
    /* B-flat major, I-vi-IV-V: the overtime party, the fastest and the longest */
    id: "overtime", zh: "加班到十点", en: "Overtime", bpm: 130,
    key: 46, scale: "major",
    sections: [
      { bars: 4, chords: ["Bb", "Gm", "Eb", "F"], drums: "build", bass: "off",
        chart: "[q -]4 [q q - -]2" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "off", keys: "stab",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q q q -]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Eb", "F", "Gm", "Gm"], drums: "breakd", bass: "half", keys: "pad", fill: true,
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "off", keys: "stab",
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h6 r6 h6 r6 [q q q -]2" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "arp",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q q q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump", fill: true,
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h8 r8 [q q - -]2 [q -]4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 8, chords: ["Eb", "F", "Bb", "Bb"], drums: "build", bass: "half", keys: "pad",
        chart: "[q -]4 h4 r4 r8 r8" }
    ]
  }
];
