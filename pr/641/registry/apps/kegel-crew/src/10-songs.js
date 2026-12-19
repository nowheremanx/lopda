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
    /* A minor, i-VI-III-VII: feel-good morning house. Piano chords on the off-beats, the hook on an electric piano, a
       round bass that bounces 3-3-2. The verse climbs (C-E-A, falls back, then the same shape a third up to C), steps
       up into the chorus, and the chorus sits high: E-D-E, landing on C, then on G at the top, and walks home. */
    id: "standup", zh: "早会前", en: "Before Standup", bpm: 120,
    key: 45, scale: "minor", leadIns: "ep", bassIns: "bass2", voices: [48, 64],
    echo: { beats: 0.75, fb: 0.3, wet: 0.2 }, room: 0.3,
    sections: [
      { bars: 2, chords: ["Am", "F"], drums: "build",
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.8 },
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce",
        comp: { ins: "piano", hits: ["..x...x...x...x."] }, leadVel: 1.2,
        lead: ["3--5--a-a-------", "a--6--5-6-------", "5--7--c-c-------", "d--c--b-b-------",
          "3--5--a-a---c-b-", "a--6--5-6-------", "5--7--c-c---e-d-", "b---c---d-------"],
        chart: "[q - q - | q - q -]2 | [h4 | r4]2" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce", keys: "pump", fill: true,
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.7 }, leadVel: 1.3,
        lead: ["e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---f---e---d---",
          "e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---f---e---d---"],
        chart: "[h4 | r4]2 | [q - q -]2 | h4 | r4" },
      { bars: 4, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce", keys: "pump",
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.7 }, leadVel: 1.3,
        lead: ["e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---e---d-------"],
        chart: "[q - q -]2 | h4 | r4" },
      { bars: 2, chords: ["F", "Am"], drums: "none", keys: "pad",
        comp: { ins: "piano", hits: ["x---------------"], vel: 0.8 },
        chart: "q - - - | r4" }
    ]
  },
  {
    /* The reference track (the owner, 2026-12-19: make Track 2 genuinely good first). Disco in G major at 124: an octave
       bass that walks into every chord, an electric piano on a 3-3-2 stroke, a muted guitar chop on the off-beats,
       strings for the chorus, a clean lead. The verse climbs (A-A-B-D, back down, the same shape a third up) and
       steps up to G before the chorus, with a bell answering in the gaps; the chorus hook is a little turn, E-D-E, that leaps up to G and falls back, sung four times on four chords and
       resolved on the last. The middle section strips down to strings and the hook on the piano, then the groove
       comes back and the last chorus gets a counter-line. */
    id: "cubicle", zh: "工位迪斯科", en: "Cubicle Disco", bpm: 124,
    key: 55, scale: "major", leadIns: "lead2", bassIns: "bass2", voices: [50, 69],
    echo: { beats: 0.5, fb: 0.2, wet: 0.16 }, room: 0.35, risers: false,
    sections: [
      { bars: 2, chords: ["Am7", "D7"], drums: "discoIntro",
        bassLine: ["2-b-2-b-2-b-2-b4", "E-5-E-5-E-5-E-5G"],
        comp: { ins: "chop", hits: ["................", "..x...x...x...x."] },
        chart: "r4 | q - q -" },
      { bars: 8, chords: ["Am7", "D7", "Gmaj7", "Em7"], chart: "[q - q -]4 | [h4 | r4]2",
        parts: [
          { bars: 4, drums: "disco",
            bassLine: ["2-b-2-b-2-b-2-b4", "E-5-E-5-E-5-E-5G", "1-a-1-a-1-a-1-aG", "F-6-F-6-F-6-1-7-"],
            comp: { ins: "ep", hits: ["x-----x-----x---"] },
            lead: ["..2.2.3.5---3---", "4---3-2---------", "..3.3.5.7---5---", "6---5-3---------"] },
          { bars: 4, drums: "disco",
            bassLine: ["2-b-2-b-2-b-2-b4", "E-5-E-5-E-5-E-5G", "1-a-1-a-1-a-1-aG", "F-6-F-6-F-6-1-7-"],
            comp: { ins: "ep", hits: ["x-----x-----x---"] },
            lead: ["..2.2.3.5---3---", "4---3-2---------", "..3.3.5.7---a---", "6---7-a-----a-7-"],
            answer: ["................", "..........c-b-a-", "................", "................"] }
        ] },
      { bars: 8, chords: ["Cmaj7", "D7", "Bm7", "Em7", "Am7", "D7", "G", "G"], chart: "h6 r6 h6 r6 [q -]4",
        parts: [
          { bars: 8, drums: "disco", fill: true, pad: "strings",
            comp: { ins: "chop", hits: ["..x...x...x...x."] },
            bassLine: ["D-4-D-4-D-4-D-4-", "E-5-E-5-E-5-E-5-", "3-c-3-c-3-c-3-c-", "F-6-F-6-F-6-1-7-",
              "2-b-2-b-2-b-2-b-", "E-5-E-5-E-5-4-3-", "1-a-1-a-1-a-1-a-", "1-a-1-a-7-6-5-4-"],
            lead: ["6.5.6---a-6-5-3-", "5-----4-5-6-----", "6.5.6---b-a-6-5-", "3-----5-6-------",
              "6.5.6---a-6-5-3-", "4---3-4-5-6-7---", "a-------7-a-b-a-", "a-------........"] }
        ] },
      { bars: 8, chords: ["Cmaj7", "D7", "Bm7", "Em7"], chart: "[q q - -]4 | h4 r4 h4 r4",
        parts: [
          { bars: 4, drums: "discoLite", pad: "strings", padVel: 1.2,
            bassLine: ["D---------------", "E---------------", "3---------------", "F---------------"],
            leadIns: "ep", leadVel: 1.3,
            lead: ["6.5.6---a-6-5-3-", "5-----4-5-6-----", "6.5.6---b-a-6-5-", "3-----5-6-------"] },
          { bars: 4, chords: ["Am7", "D7", "Gmaj7", "Em7"], drums: "discoIntro", fill: true,
            bassLine: ["2-b-2-b-2-b-2-b4", "E-5-E-5-E-5-E-5G", "1-a-1-a-1-a-1-aG", "F-6-F-6-F-6-1-7-"],
            comp: { ins: "ep", hits: ["x-----x-----x---"] },
            lead: ["..2.2.3.5---3---", "4---3-2---------", "..3.3.5.7---a---", "6---7-a-----a-7-"] }
        ] },
      { bars: 8, chords: ["Cmaj7", "D7", "Bm7", "Em7", "Am7", "D7", "G", "G"], chart: "h6 r6 h6 r6 [q -]4",
        parts: [
          { bars: 8, drums: "disco", pad: "strings",
            comp: { ins: "chop", hits: ["..x...x...x...x."] },
            bassLine: ["D-4-D-4-D-4-D-4-", "E-5-E-5-E-5-E-5-", "3-c-3-c-3-c-3-c-", "F-6-F-6-F-6-1-7-",
              "2-b-2-b-2-b-2-b-", "E-5-E-5-E-5-4-3-", "1-a-1-a-1-a-1-a-", "1-a-1-a-7-6-5-4-"],
            lead: ["6.5.6---a-6-5-3-", "5-----4-5-6-----", "6.5.6---b-a-6-5-", "3-----5-6-------",
              "6.5.6---a-6-5-3-", "4---3-4-5-6-7---", "a-------7-a-b-a-", "a-------........"],
            answer: ["................", "............d-c-", "................", "..........b-c-d-",
              "................", "................", "................", "........b-a-7-6-"] }
        ] },
      { bars: 2, chords: ["Cmaj7", "Gmaj7"], drums: "discoIntro", pad: "strings",
        bassLine: ["D-4-D-4-D-4-D-4-", "1---------------"],
        lead: ["6.5.6---a-------", "................"],
        chart: "r8" }
    ]
  },
  {
    /* D minor, i-VI-III-VII: progressive house. Plucked sixteenths underneath, a bass that rolls between the kicks, and
       a lead of long notes, each answered by three short ones that climb. The build-up takes the same shape higher and
       walks up D-E-F-G into the chorus, which starts on the top A, reaches the high C and comes back down. */
    id: "report", zh: "周报", en: "Weekly Report", bpm: 126,
    key: 50, scale: "minor", bassIns: "bass2", room: 0.4,
    sections: [
      { bars: 4, chords: ["Dm", "Bb", "F", "C"], drums: "build", keys: "arp",
        chart: "r4 [q -]2 [q q - -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp",
        lead: ["5-------3-4-5---", "6-------5-6-a---", "7-------5-7-a---", "b---a---7-------",
          "5-------3-4-5---", "6-------5-6-a---", "7-------5-7-b---", "c---------------"],
        chart: "[q - q - q q - -]2 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp", pad: "strings", fill: true,
        lead: ["a-------7-a-b---", "c-------b-c-d---", "c-------a-c-e---", "e-------d-c-b---",
          "a-------7-a-b---", "c-------b-c-d---", "d-------c-d-e---", "a---b---c---d---"],
        chart: "h6 r6 h6 r6 [q q - -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "rolling", keys: "pump", pad: "strings",
        lead: ["e-------d---c---", "d-------c---a---", "c-------d---e---", "g-----e-d-------",
          "e-------d---c---", "d-------c---a---", "c-------d---e---", "e-----d-b-------"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "breakd", bass: "half", keys: "arp", pad: "strings", fill: true,
        chart: "h8 r8" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp",
        lead: ["5-------3-4-5---", "6-------5-6-a---", "7-------5-7-a---", "b---a---7-------",
          "5-------3-4-5---", "6-------5-6-a---", "7-------5-7-b---", "a---b---c---d---"],
        chart: "h6 r6 h6 r6 [q - q q]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "drive", bass: "rolling", keys: "pump", pad: "strings",
        lead: ["e-------d---c---", "d-------c---a---", "c-------d---e---", "g-----e-d-------",
          "e-------d---c---", "d-------c---a---", "c-------d---e---", "e-----d-a-------"],
        chart: "[q q - -]2 [q -]4 h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "build", bass: "half", keys: "pad",
        chart: "q - q - r4 r8" }
    ]
  },
  {
    /* E minor: eurodance, the hardest push of the day. Saw stabs, a bass that gallops on the off-beats and a clean
       lead with short phrases and room between them. The verse hook (B-B-D-E) climbs one step a bar for three bars;
       the chorus moves to C-D-G-Em, rings out on G and B, peaks on the high D and comes down to E. */
    id: "commute", zh: "通勤地铁", en: "Rush Hour", bpm: 128,
    key: 52, scale: "minor", leadIns: "lead2", room: 0.25, echo: { beats: 0.75, fb: 0.35, wet: 0.24 },
    sections: [
      { bars: 4, chords: ["Em", "G", "D", "C"], drums: "build", bass: "gallop",
        chart: "[q -]4 [q q q -]2" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "gallop", keys: "stab",
        lead: ["5-5-7-a---7-----", "7-7-a-b---a-----", "a-a-b-c---b-----", "c---b---a-------",
          "5-5-7-a---7-----", "7-7-a-b---a-----", "a-a-b-c---b-----", "c---b---c---d---"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["C", "D", "G", "Em"], drums: "drive", bass: "gallop", keys: "pump", fill: true,
        lead: ["c---c---e---d---", "d-------c-b-a---", "c---c---e---d---", "d---c---b---a---",
          "c---c---e---d---", "d-------c-b-a---", "c---c---e---g---", "e---d---b---a---"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Em", "G", "D", "C"], drums: "drive", bass: "gallop", keys: "stab",
        lead: ["5-5-7-a---7-----", "7-7-a-b---a-----", "a-a-b-c---b-----", "c---b---a-------",
          "5-5-7-a---7-----", "7-7-a-b---a-----", "a-a-b-c---b-----", "c---b---c---d---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["C", "D", "G", "Em"], drums: "drive", bass: "gallop", keys: "pump",
        lead: ["c---c---e---d---", "d-------c-b-a---", "c---c---e---d---", "d---c---b---a---",
          "c---c---e---d---", "d-------c-b-a---", "c---c---e---g---", "e---d---b---a---"],
        chart: "h8 r8 [q q q -]4" },
      { bars: 8, chords: ["C", "D", "Bm", "Em"], drums: "breakd", bass: "half", keys: "arp", fill: true,
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["C", "D", "G", "Em"], drums: "drive", bass: "gallop", keys: "pump",
        lead: ["c---c---e---d---", "d-------c-b-a---", "c---c---e---d---", "d---c---b---a---",
          "c---c---e---d---", "d-------c-b-a---", "c---c---e---g---", "e---d---b---a---"],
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
