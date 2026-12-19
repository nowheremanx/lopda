/* 劲肛团 / Kegel Crew: the five songs of an office day and their charts. Every tune here is original (Haowei Wu, 2026,
   MIT), written for this app, in the manner of a spin class, a disco and a square dance (the owner, 2026-12-19:
   "动感单车、dj舞厅、广场舞那种音乐"): major keys, the pop progressions everybody knows the feel of (I-V-vi-IV, the
   canon walk, IV-V-iii-vi), pentatonic hooks that repeat, a kick on every beat.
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
    /* D major, I-V-vi-IV: the warm-up, a sunny morning tune */
    id: "standup", zh: "早会前", en: "Before Standup", bpm: 120,
    key: 50, scale: "major",
    sections: [
      { bars: 2, chords: ["D", "A"], drums: "build", bass: "off",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["D", "A", "Bm", "G"], drums: "dance", bass: "off", keys: "stab",
        lead: ["1-1-2-3-----2-1-", "2-2-3-5-----3-2-", "3-3-5-6-----5-3-", "6---5---3-2-1---"],
        chart: "[q - q - | q - q -]2 | [h4 | r4]2" },
      { bars: 8, chords: ["G", "A", "F#m", "Bm"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["a---6-5-6---5-3-", "5---3-2-3---2-1-", "3-5-3-2-3---5---", "6---a---6-5-6---"],
        chart: "[h4 | r4]2 | [q - q -]2 | h4 | r4" },
      { bars: 4, chords: ["D", "A", "Bm", "G"], drums: "dance", bass: "roll", keys: "pump",
        lead: ["1-1-2-3-----2-1-", "2-2-3-5-----3-2-", "3-3-5-6-----5-3-", "6---5---3-2-1---"],
        chart: "[q - q -]2 | h4 | r4" },
      { bars: 2, chords: ["G", "D"], drums: "none", keys: "pad",
        chart: "q - - - | r4" }
    ]
  },
  {
    /* F major, the canon walk I-V-vi-iii-IV-I-IV-V, a disco under the desks */
    id: "cubicle", zh: "工位迪斯科", en: "Cubicle Disco", bpm: 124,
    key: 53, scale: "major",
    sections: [
      { bars: 2, chords: ["F", "C"], drums: "build", bass: "off",
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["F", "C", "Dm", "Am", "Bb", "F", "Bb", "C"], drums: "dance", bass: "off", keys: "stab",
        lead: ["5---3-5-a---6-5-", "5---2-3-5---3-2-", "6---5-6-a---6-5-", "3---2-3-5-------",
          "4---6-a-6---5-4-", "3---5-3-1-------", "6---5-4-6---a---", "b---a-6-5-------"],
        chart: "[q - q -]4 | [h4 | r4]2" },
      { bars: 8, chords: ["F", "C", "Dm", "Am", "Bb", "F", "Bb", "C"], drums: "dance", bass: "roll", keys: "pump",
        lead: ["a-a-a-6-a---b-c-", "b-b-b-5-b---a-6-", "a-a-a-6-a---c-b-", "3---5---3---5---",
          "4-4-6-a---6-4---", "3-3-5-a---5-3---", "4-6-a-b---a-6---", "5---6---7---a---"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 8, chords: ["F", "C", "Dm", "Am", "Bb", "F", "Bb", "C"], drums: "dance", bass: "off", keys: "stab", fill: true,
        lead: ["5---3-5-a---6-5-", "5---2-3-5---3-2-", "6---5-6-a---6-5-", "3---2-3-5-------",
          "4---6-a-6---5-4-", "3---5-3-1-------", "6---5-4-6---a---", "b---a-6-5-------"],
        chart: "[q q - -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["F", "C", "Dm", "Am", "Bb", "F", "Bb", "C"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-a-a-6-a---b-c-", "b-b-b-5-b---a-6-", "a-a-a-6-a---c-b-", "3---5---3---5---",
          "4-4-6-a---6-4---", "3-3-5-a---5-3---", "4-6-a-b---a-6---", "5---6---7---a---"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 2, chords: ["Bb", "F"], drums: "none", keys: "pad",
        chart: "r8" }
    ]
  },
  {
    /* C major, IV-V-iii-vi: the pop progression of a hundred karaoke nights */
    id: "report", zh: "周报", en: "Weekly Report", bpm: 126,
    key: 48, scale: "major",
    sections: [
      { bars: 4, chords: ["F", "G", "Em", "Am"], drums: "build", bass: "off",
        chart: "r4 [q -]2 [q q - -]2" },
      { bars: 8, chords: ["F", "G", "Em", "Am"], drums: "dance", bass: "off", keys: "stab",
        lead: ["6---a---6-5-3---", "5---3-2-2---3-5-", "3-5-3-2-3---2---", "1---F---E-F-----"],
        chart: "[q - q - q q - -]2 | h4 r4 h4 r4" },
      { bars: 8, chords: ["F", "G", "Em", "Am"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["a-b-c-b-a---6-5-", "5-6-a-6-5---3-2-", "3-5-6-5-3---2-1-", "1-2-3-2-1-------"],
        chart: "h6 r6 h6 r6 [q q - -]2" },
      { bars: 8, chords: ["F", "G", "Em", "Am"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-b-c-b-a---6-5-", "5-6-a-6-5---3-2-", "3-5-6-5-3---2-1-", "1-2-3-2-1-------"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 4, chords: ["F", "G", "Em", "Am"], drums: "breakd", bass: "half", keys: "pad", fill: true,
        chart: "h8 r8" },
      { bars: 8, chords: ["F", "G", "Em", "Am"], drums: "dance", bass: "off", keys: "stab",
        lead: ["6---a---6-5-3---", "5---3-2-2---3-5-", "3-5-3-2-3---2---", "1---F---E-F-----"],
        chart: "h6 r6 h6 r6 [q - q q]2" },
      { bars: 8, chords: ["F", "G", "Em", "Am"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["a-b-c-b-a---6-5-", "5-6-a-6-5---3-2-", "3-5-6-5-3---2-1-", "1-2-3-2-1-------"],
        chart: "[q q - -]2 [q -]4 h4 r4 h4 r4" },
      { bars: 4, chords: ["F", "G", "C", "C"], drums: "build", bass: "half", keys: "pad",
        chart: "q - q - r4 r8" }
    ]
  },
  {
    /* G major, vi-IV-I-V: the commute, driving and bright */
    id: "commute", zh: "通勤地铁", en: "Rush Hour", bpm: 128,
    key: 55, scale: "major",
    sections: [
      { bars: 4, chords: ["Em", "C", "G", "D"], drums: "build", bass: "off",
        chart: "[q -]4 [q q q -]2" },
      { bars: 8, chords: ["Em", "C", "G", "D"], drums: "dance", bass: "off", keys: "arp",
        lead: ["6---6-a---b-a-6-", "a---5-6-a---6-5-", "3---2-1-1---3-5-", "2---3-2-5-------"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Em", "C", "G", "D"], drums: "drive", bass: "roll", keys: "pump", fill: true,
        lead: ["6-6-6-5-6---a-b-", "a-a-a-6-a---6-5-", "3-3-3-2-3---5-6-", "5---6-5-2-------"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Em", "C", "G", "D"], drums: "dance", bass: "off", keys: "arp",
        lead: ["6---6-a---b-a-6-", "a---5-6-a---6-5-", "3---2-1-1---3-5-", "2---3-2-5-------"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Em", "C", "G", "D"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["6-6-6-5-6---a-b-", "a-a-a-6-a---6-5-", "3-3-3-2-3---5-6-", "5---6-5-2-------"],
        chart: "h8 r8 [q q q -]4" },
      { bars: 8, chords: ["C", "D", "Bm", "Em"], drums: "breakd", bass: "half", keys: "arp", fill: true,
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Em", "C", "G", "D"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["6-6-6-5-6---a-b-", "a-a-a-6-a---6-5-", "3-3-3-2-3---5-6-", "5---6-5-2-------"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 6, chords: ["C", "D", "G", "G"], drums: "build", bass: "half", keys: "pad",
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
