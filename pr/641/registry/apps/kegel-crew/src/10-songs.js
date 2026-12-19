/* 劲肛团 / Kegel Crew: the five songs of an office day and their charts. Every tune here is original (Haowei Wu, 2026,
   MIT), written for this app.
   A song is sections of whole bars. Each section names its chords (one a bar, cycled; "Am7,G" splits a bar in two),
   its drum pattern, bass and keys styles (src/20-score.js) and an optional lead: 16 steps a bar, "1"-"7" the scale's
   degrees, "a"-"g" the same an octave up, "A"-"G" an octave down, "-" holds the note, "." rests.
   The chart is the same section's moves in beats: "q" a quick squeeze on the beat, "hN" a slow squeeze held N beats,
   "rN" N beats of rest, "-" one beat with nothing, "[ ... ]N" repeats. A section's chart fills exactly its bars.
   The moves follow the usual shape of pelvic floor practice: quick squeezes, slow holds of two to five seconds, and a
   rest at least as long as each hold. */
var SONGS = [
  {
    id: "standup", zh: "早会前", en: "Before Standup", bpm: 90,
    key: 57, scale: "dorian",
    sections: [
      { bars: 2, chords: ["Am9", "D9"], drums: "intro", keys: "lofi",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Am9", "D9"], drums: "lofi", bass: "lofi", keys: "lofi",
        lead: ["5---3---1-2-3---", "6---5-4-3---2---", "5---3---1-2-3-5-", "6-5-4-3-2-------"],
        chart: "[q - q - | q - q -]2 | [h4 | r4]2" },
      { bars: 8, chords: ["Cmaj7", "Bm7", "Am9", "D9"], drums: "lofi", bass: "lofi", keys: "ep",
        lead: ["7---5---3---5---", "4---3-2-4-------", "3---1---5---3---", "6---5---4-3-2---"],
        chart: "[h4 | r4]2 | [q - q -]2 | h4 | r4" },
      { bars: 4, chords: ["Am9", "D9"], drums: "lofi", bass: "lofi", keys: "lofi", fill: true,
        lead: ["5---3---1-2-3---", "6---5-4-3---2---"],
        chart: "[q - q -]2 | h4 | r4" },
      { bars: 2, chords: ["Am9"], drums: "none", keys: "pad",
        chart: "q - - - | r4" }
    ]
  },
  {
    id: "cubicle", zh: "工位 Lo-fi", en: "Cubicle Lo-fi", bpm: 96,
    key: 60, scale: "major",
    sections: [
      { bars: 2, chords: ["Fmaj7", "Em7"], drums: "intro", keys: "lofi",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Fmaj7", "Em7", "Dm7", "Cmaj7"], drums: "lofi", bass: "lofi", keys: "lofi",
        lead: ["6---5-3-5---1---", "5---3-2-3-------", "4---2---1-2-4---", "3-------5-------"],
        chart: "[q - q -]4 | [h4 | r4]2" },
      { bars: 8, chords: ["Am7", "Dm9", "G7sus4", "Cmaj7"], drums: "lofi", bass: "lofi", keys: "ep",
        lead: ["a---7-6-5---3---", "4---6---a---6---", "5-6-5-4-2-------", "3-----2-1-------"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 8, chords: ["Fmaj7", "Em7", "Dm7", "Cmaj7"], drums: "lofi", bass: "lofi", keys: "lofi", fill: true,
        lead: ["6---5-3-5---1---", "5---3-2-3-------", "4---2---1-2-4---", "3-------5-------"],
        chart: "[q q - -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Am7", "Dm9", "G7sus4", "Cmaj7"], drums: "lofi", bass: "lofi", keys: "ep",
        lead: ["a---7-6-5---3---", "4---6---a---6---", "5-6-5-4-2-------", "3-----2-1-------"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 2, chords: ["Fmaj7", "Cmaj7"], drums: "none", keys: "pad",
        chart: "r8" }
    ]
  },
  {
    id: "report", zh: "周报", en: "Weekly Report", bpm: 106,
    key: 52, scale: "dorian",
    sections: [
      { bars: 4, chords: ["Em7", "A7"], drums: "funk", bass: "funk",
        chart: "r4 [q -]2 [q q - -]2" },
      { bars: 8, chords: ["Em7", "A7"], drums: "funk", bass: "funk", keys: "stab",
        lead: ["1-3-5-----3-1-G-", "6---5-6-5-3-2---"],
        chart: "[q - q - q q - -]2 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Gmaj7", "F#m7", "Em7", "A7"], drums: "funk", bass: "funk", keys: "stab",
        lead: ["7---6-5-3-------", "2---3---6---5---", "5-3-1-3-5---a---", "6-------5-6-7---"],
        chart: "h6 r6 h6 r6 [q q - -]2" },
      { bars: 8, chords: ["Em7", "A7"], drums: "funk", bass: "funk", keys: "stab", fill: true,
        lead: ["1-3-5-----3-1-G-", "6---5-6-5-3-2---"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 4, chords: ["Em7", "A7"], drums: "halftime", bass: "half", keys: "pad",
        chart: "h8 r8" },
      { bars: 8, chords: ["Gmaj7", "F#m7", "Em7", "A7"], drums: "funk", bass: "funk", keys: "stab",
        lead: ["7---6-5-3-------", "2---3---6---5---", "5-3-1-3-5---a---", "6-------5-6-7---"],
        chart: "h6 r6 h6 r6 [q - q q]2" },
      { bars: 8, chords: ["Em7", "A7"], drums: "funk", bass: "funk", keys: "stab", fill: true,
        lead: ["1-3-5-----3-1-G-", "6---5-6-5-3-2---"],
        chart: "[q q - -]2 [q -]4 h4 r4 h4 r4" },
      { bars: 4, chords: ["Em7", "A7", "Em7", "Em7"], drums: "intro", bass: "half", keys: "pad",
        chart: "q - q - r4 r8" }
    ]
  },
  {
    id: "commute", zh: "通勤地铁", en: "Rush Hour", bpm: 116,
    key: 50, scale: "minor",
    sections: [
      { bars: 4, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "drive",
        chart: "[q -]4 [q q q -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "drive", keys: "arp",
        lead: ["5---5-6-5---3---", "4---3---2---1---", "3---5---a---5---", "2---3-2-1---G---"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Gm", "Bb", "Dm", "A7"], drums: "drive", bass: "drive", keys: "stab",
        lead: ["4---6---5-4-3---", "2-3-4---6---4---", "5---3---1-------", "5---2---5-------"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "drive", keys: "arp", fill: true,
        lead: ["5---5-6-5---3---", "4---3---2---1---", "3---5---a---5---", "2---3-2-1---G---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Gm", "Bb", "Dm", "A7"], drums: "drive", bass: "drive", keys: "stab",
        lead: ["4---6---5-4-3---", "2-3-4---6---4---", "5---3---1-------", "5---2---5-------"],
        chart: "h8 r8 [q q q -]4" },
      { bars: 8, chords: ["Bb", "C", "Dm", "Dm"], drums: "halftime", bass: "half", keys: "arp",
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "drive", keys: "arp", fill: true,
        lead: ["5---5-6-5---3---", "4---3---2---1---", "3---5---a---5---", "2---3-2-1---G---"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 6, chords: ["Dm", "Bb", "Dm", "Dm"], drums: "intro", bass: "half", keys: "pad",
        chart: "[q -]4 r8 r8" }
    ]
  },
  {
    id: "overtime", zh: "加班到十点", en: "Overtime", bpm: 124,
    key: 55, scale: "dorian",
    sections: [
      { bars: 4, chords: ["Gm7", "C7"], drums: "disco", bass: "octave",
        chart: "[q -]4 [q q - -]2" },
      { bars: 8, chords: ["Gm7", "C7"], drums: "disco", bass: "octave", keys: "stab",
        lead: ["5-5-a---7-5---4-", "3---4-3-1---G---"],
        chart: "[q q q -]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bbmaj7", "Am7", "Gm7", "C7"], drums: "disco", bass: "octave", keys: "ep",
        lead: ["5---a---b---a---", "a---5---4---5---", "3---5---a-b-c---", "b---a---7-6-5---"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Gm7", "C7"], drums: "disco", bass: "octave", keys: "stab", fill: true,
        lead: ["5-5-a---7-5---4-", "3---4-3-1---G---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bbmaj7", "Am7", "Gm7", "Gm7"], drums: "kick", bass: "half", keys: "pad",
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Bbmaj7", "Am7", "Gm7", "C7"], drums: "disco", bass: "octave", keys: "ep",
        lead: ["5---a---b---a---", "a---5---4---5---", "3---5---a-b-c---", "b---a---7-6-5---"],
        chart: "h6 r6 h6 r6 [q q q -]2" },
      { bars: 8, chords: ["Gm7", "C7"], drums: "disco", bass: "octave", keys: "arp",
        lead: ["5-5-a---7-5---4-", "3---4-3-1---G---"],
        chart: "[q q q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bbmaj7", "Am7", "Gm7", "C7"], drums: "disco", bass: "octave", keys: "ep", fill: true,
        lead: ["5---a---b---a---", "a---5---4---5---", "3---5---a-b-c---", "b---a---7-6-5---"],
        chart: "h8 r8 [q q - -]2 [q -]4" },
      { bars: 8, chords: ["Gm7", "C7"], drums: "disco", bass: "octave", keys: "arp",
        lead: ["5-5-a---7-5---4-", "3---4-3-1---G---"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 8, chords: ["Gm7", "C7", "Bbmaj7", "Gm7"], drums: "intro", bass: "half", keys: "pad",
        chart: "[q -]4 h4 r4 r8 r8" }
    ]
  }
];
