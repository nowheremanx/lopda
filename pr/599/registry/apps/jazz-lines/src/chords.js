/* 爵士乐句 / Jazz Lines: copied unchanged from registry/apps/chord-book/src/chords.js (comping voicings).
   和弦大全 / Chords: the chord maths, free of the DOM and of PAD so tests/chord-book.test.mjs runs it in Node.
   Standard tuning only. Every voicing is either from the hand-written table of common shapes below or computed by
   generate(); nothing comes from an outside chord database (docs/design/chord-book.md section 2).
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Chords = (function () {
  "use strict";

  var OPEN = [40, 45, 50, 55, 59, 64];          /* E2 A2 D3 G3 B3 E4, low string first */
  var MAX_FRET = 15, SPAN = 3, LIMIT = 24;
  /* the note names shown, the same set the four-track uses */
  var NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  /* the picker's root and bass labels: the book's names with the common enharmonic beside them (1.4.5). Only those two
     grids read this; chord names, tone names, search and saves keep NAMES. */
  var PICK_NAMES = ["C", "C#/Db", "D", "Eb/D#", "E", "F", "F#/Gb", "G", "Ab/G#", "A", "Bb/A#", "B"];
  var LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /* The 32 qualities, in the order the picker lists them (section 2.1). iv: semitones above the root; lab: how each
     interval is written; opt: intervals a voicing may leave out (the fifth). group: the picker's heading; common: how
     readily identify() picks it when two names fit the same notes. A 9, 11 or 13 is stored as its mod-12 interval
     (2, 5, 9); tones() stacks it an octave up. */
  var QUALS = [
    { id: "",      zh: "大三",   en: "major",       iv: [0, 4, 7],         lab: ["R", "3", "5"],                 opt: [],  group: 0, common: 1 },
    { id: "m",     zh: "小三",   en: "minor",       iv: [0, 3, 7],         lab: ["R", "b3", "5"],                opt: [],  group: 0, common: 1 },
    { id: "dim",   zh: "减三",   en: "diminished",  iv: [0, 3, 6],         lab: ["R", "b3", "b5"],               opt: [],  group: 0, common: 0.4 },
    { id: "aug",   zh: "增三",   en: "augmented",   iv: [0, 4, 8],         lab: ["R", "3", "#5"],                opt: [],  group: 0, common: 0.4 },
    { id: "5",     zh: "强力",   en: "power",       iv: [0, 7],            lab: ["R", "5"],                      opt: [],  group: 0, common: 0.5 },
    { id: "7",     zh: "属七",   en: "dominant 7",  iv: [0, 4, 7, 10],     lab: ["R", "3", "5", "b7"],           opt: [7], group: 1, common: 0.8 },
    { id: "maj7",  zh: "大七",   en: "major 7",     iv: [0, 4, 7, 11],     lab: ["R", "3", "5", "7"],            opt: [7], group: 1, common: 0.7 },
    { id: "m7",    zh: "小七",   en: "minor 7",     iv: [0, 3, 7, 10],     lab: ["R", "b3", "5", "b7"],          opt: [7], group: 1, common: 0.8 },
    { id: "m7b5",  zh: "半减七", en: "half-dim",    iv: [0, 3, 6, 10],     lab: ["R", "b3", "b5", "b7"],         opt: [],  group: 1, common: 0.5 },
    { id: "dim7",  zh: "减七",   en: "dim 7",       iv: [0, 3, 6, 9],      lab: ["R", "b3", "b5", "bb7"],        opt: [],  group: 1, common: 0.5 },
    { id: "mmaj7", zh: "小大七", en: "minor maj7",  iv: [0, 3, 7, 11],     lab: ["R", "b3", "5", "7"],           opt: [7], group: 1, common: 0.3, show: "m(maj7)" },
    { id: "sus2",  zh: "挂二",   en: "sus2",        iv: [0, 2, 7],         lab: ["R", "2", "5"],                 opt: [],  group: 2, common: 0.6 },
    { id: "sus4",  zh: "挂四",   en: "sus4",        iv: [0, 5, 7],         lab: ["R", "4", "5"],                 opt: [],  group: 2, common: 0.6 },
    { id: "7sus4", zh: "属七挂四", en: "7sus4",     iv: [0, 5, 7, 10],     lab: ["R", "4", "5", "b7"],           opt: [7], group: 2, common: 0.5 },
    { id: "add9",  zh: "加九",   en: "add9",        iv: [0, 2, 4, 7],      lab: ["R", "9", "3", "5"],            opt: [7], group: 3, common: 0.5 },
    { id: "6",     zh: "大六",   en: "major 6",     iv: [0, 4, 7, 9],      lab: ["R", "3", "5", "6"],            opt: [7], group: 3, common: 0.4 },
    { id: "m6",    zh: "小六",   en: "minor 6",     iv: [0, 3, 7, 9],      lab: ["R", "b3", "5", "6"],           opt: [7], group: 3, common: 0.4 },
    { id: "9",     zh: "属九",   en: "dominant 9",  iv: [0, 2, 4, 7, 10],  lab: ["R", "9", "3", "5", "b7"],      opt: [7], group: 4, common: 0.4 },
    { id: "m9",    zh: "小九",   en: "minor 9",     iv: [0, 2, 3, 7, 10],  lab: ["R", "9", "b3", "5", "b7"],     opt: [7], group: 4, common: 0.4 },
    { id: "maj9",  zh: "大九",   en: "major 9",     iv: [0, 2, 4, 7, 11],  lab: ["R", "9", "3", "5", "7"],       opt: [7], group: 4, common: 0.35 },
    { id: "13",    zh: "十三",   en: "dominant 13",  iv: [0, 2, 4, 7, 9, 10], lab: ["R", "9", "3", "5", "13", "b7"], opt: [7, 2], group: 4, common: 0.3 },
    { id: "7#9",   zh: "属七升九", en: "7 sharp 9", iv: [0, 3, 4, 7, 10],  lab: ["R", "#9", "3", "5", "b7"],     opt: [7], group: 5, common: 0.3 },
    { id: "6/9",   zh: "六九",   en: "six-nine",    iv: [0, 2, 4, 7, 9],   lab: ["R", "9", "3", "5", "6"],       opt: [7], group: 3, common: 0.35 },
    { id: "m11",   zh: "小十一", en: "minor 11",    iv: [0, 2, 3, 5, 7, 10], lab: ["R", "9", "b3", "11", "5", "b7"], opt: [7, 2], group: 4, common: 0.3 },
    { id: "add11", zh: "加十一", en: "add11",       iv: [0, 4, 5, 7],     lab: ["R", "3", "11", "5"],          opt: [7], group: 3, common: 0.3 },
    { id: "7b9",   zh: "属七降九", en: "7 flat 9",   iv: [0, 1, 4, 7, 10], lab: ["R", "b9", "3", "5", "b7"],    opt: [7], group: 5, common: 0.3 },
    { id: "7b5",   zh: "属七降五", en: "7 flat 5",   iv: [0, 4, 6, 10],    lab: ["R", "3", "b5", "b7"],         opt: [],  group: 5, common: 0.3 },
    { id: "7#5",   zh: "属七升五", en: "7 sharp 5",  iv: [0, 4, 8, 10],    lab: ["R", "3", "#5", "b7"],         opt: [],  group: 5, common: 0.3 },
    /* 1.4.9's four colours: a Lydian major 7, a minor 13, a suspended 9 and a minor add9 */
    { id: "maj7#11", zh: "大七升十一", en: "major 7 sharp 11", iv: [0, 4, 6, 7, 11], lab: ["R", "3", "#11", "5", "7"], opt: [7], group: 4, common: 0.3 },
    { id: "m13",     zh: "小十三",     en: "minor 13",        iv: [0, 2, 3, 7, 9, 10], lab: ["R", "9", "b3", "5", "13", "b7"], opt: [7, 2], group: 4, common: 0.3 },
    { id: "9sus4",   zh: "属九挂四",   en: "9sus4",           iv: [0, 2, 5, 7, 10],   lab: ["R", "9", "4", "5", "b7"], opt: [7], group: 2, common: 0.35 },
    { id: "madd9",   zh: "小加九",     en: "minor add9",      iv: [0, 2, 3, 7],       lab: ["R", "9", "b3", "5"],   opt: [7], group: 3, common: 0.35 }
  ];
  var GROUPS = [{ zh: "三和弦", en: "Triads" }, { zh: "七和弦", en: "Sevenths" }, { zh: "挂留", en: "Suspended" },
    { zh: "加音、六", en: "Added, sixths" }, { zh: "九、十一、十三", en: "Ninths, elevenths, thirteenths" },
    { zh: "变化属七", en: "Altered dominants" }];
  var QI = {};
  QUALS.forEach(function (q, i) { QI[q.id] = i; });

  /* Names people write for each quality (section 2.2). Looked up as written first, then lower-cased for the
     longer ones, so "Cmaj7" and "CMAJ7" both work but "CM" (major) and "Cm" (minor) stay apart. */
  var ALIAS = {
    "": "", "maj": "", "M": "", "major": "",
    "m": "m", "min": "m", "-": "m", "minor": "m",
    "dim": "dim", "°": "dim", "o": "dim",
    "aug": "aug", "+": "aug", "+5": "aug", "#5": "aug",
    "5": "5",
    "7": "7", "dom7": "7",
    "maj7": "maj7", "M7": "maj7", "Δ": "maj7", "Δ7": "maj7", "ma7": "maj7", "j7": "maj7",
    "m7": "m7", "min7": "m7", "-7": "m7",
    "m7b5": "m7b5", "ø": "m7b5", "ø7": "m7b5", "m7-5": "m7b5", "-7b5": "m7b5", "min7b5": "m7b5",
    "dim7": "dim7", "°7": "dim7", "o7": "dim7",
    "mmaj7": "mmaj7", "mM7": "mmaj7", "m(maj7)": "mmaj7", "mΔ": "mmaj7", "mΔ7": "mmaj7", "-Δ7": "mmaj7", "minmaj7": "mmaj7",
    "sus2": "sus2", "sus4": "sus4", "sus": "sus4", "7sus4": "7sus4", "7sus": "7sus4",
    "add9": "add9", "add2": "add9", "(add9)": "add9",
    "6": "6", "maj6": "6", "M6": "6", "m6": "m6", "min6": "m6", "-6": "m6",
    "9": "9", "m9": "m9", "min9": "m9", "-9": "m9",
    "maj9": "maj9", "M9": "maj9", "Δ9": "maj9", "ma9": "maj9", "major9": "maj9",
    "13": "13", "dom13": "13",
    "7#9": "7#9", "7(#9)": "7#9",
    "6/9": "6/9", "69": "6/9", "6add9": "6/9", "M6/9": "6/9",
    "m11": "m11", "min11": "m11", "-11": "m11",
    "add11": "add11", "add4": "add11", "(add11)": "add11",
    "7b9": "7b9", "7(b9)": "7b9", "7-9": "7b9",
    "7b5": "7b5", "7(b5)": "7b5", "7-5": "7b5",
    /* aug7 and 7#5 are the same chord (owner, 1.4.8): one quality, several names */
    "7#5": "7#5", "7(#5)": "7#5", "7+5": "7#5", "7+": "7#5", "aug7": "7#5", "+7": "7#5",
    /* 1.4.9's four colours and the ways players write them */
    "maj7#11": "maj7#11", "M7#11": "maj7#11", "Δ7#11": "maj7#11", "ma7#11": "maj7#11", "maj7(#11)": "maj7#11",
    "m13": "m13", "min13": "m13", "-13": "m13",
    "9sus4": "9sus4", "9sus": "9sus4",
    "madd9": "madd9", "minadd9": "madd9", "-add9": "madd9", "m(add9)": "madd9",
    /* not qualities of this book: a major 11, a minor 6/9, a major 13 / add9 and M7#11 must not fall through
       the lowercase aliases to m11, 6/9, m13, madd9 or maj7#11 (M/m stay apart, as the comment above says) */
    "M11": null, "m6/9": null, "m7#11": null, "M13": null, "Madd9": null, "M(add9)": null
  };
  var ALIAS_LOWER = {};
  /* null entries are exact-only rejects. A valid mixed-case alias is not copied over a lowercase reject (M7#11 is
     valid, m7#11 is not), while a valid lowercase alias such as madd9 still serves CmAdd9 / CmADD9. */
  Object.keys(ALIAS).forEach(function (k) {
    if (k.length >= 3 && ALIAS[k] !== null && ALIAS[k.toLowerCase()] !== null) ALIAS_LOWER[k.toLowerCase()] = ALIAS[k];
  });

  function mod12(n) { return ((n % 12) + 12) % 12; }
  function pcOf(s) {
    var m = /^([A-Ga-g])([#b]*)$/.exec(s);
    if (!m) return null;
    var pc = LETTER[m[1].toUpperCase()];
    for (var i = 0; i < m[2].length; i++) pc += m[2][i] === "#" ? 1 : -1;
    return mod12(pc);
  }
  /* "C#m7b5", "d/f#", "Bb maj7", "E♭m" -> {root, q, bass} with bass null for a plain chord; null if it is not a chord */
  function parse(text) {
    if (typeof text !== "string") return null;
    /* the sharp and flat signs as escapes: older runtimes stripped what an old engine calls a pictograph (♯ ♭ among them)
       from the script's own text, and a bare /♯/g became //g, a comment (1.9.2) */
    var s = text.replace(/\s+/g, "").replace(/\u266F/g, "#").replace(/\u266D/g, "b");
    var m = /^([A-Ga-g])(#|bb|b)?(.*?)(?:\/([A-Ga-g](?:#|b)?))?$/.exec(s);
    if (!m) return null;
    var root = pcOf(m[1] + (m[2] || ""));
    var q = Object.prototype.hasOwnProperty.call(ALIAS, m[3]) ? ALIAS[m[3]]
      : Object.prototype.hasOwnProperty.call(ALIAS_LOWER, m[3].toLowerCase()) && m[3].length >= 3 ? ALIAS_LOWER[m[3].toLowerCase()] : null;
    if (root === null || q === null) return null;
    var bass = m[4] ? pcOf(m[4]) : null;
    if (m[4] && bass === null) return null;
    if (bass === root) bass = null;
    return { root: root, q: q, bass: bass };
  }
  /* the name a player writes: the quality's own spelling where it has one (Am(maj7), not Ammaj7) */
  function name(c) { var Q = qual(c.q); return NAMES[c.root] + (Q && Q.show ? Q.show : c.q) + (c.bass === null || c.bass === undefined ? "" : "/" + NAMES[c.bass]); }
  function qual(id) { return Object.prototype.hasOwnProperty.call(QI, id) ? QUALS[QI[id]] : null; }

  /* the shape chord -> the chord its strings sound with a capo, and back with a negative n (15.2): root and bass up n
     semitones, the quality unchanged, no bass stays no bass. n 0 returns the same chord. */
  function transpose(c, n) {
    n = n || 0;
    return { root: mod12(c.root + n), q: c.q, bass: c.bass === null || c.bass === undefined ? null : mod12(c.bass + n) };
  }

  /* the labs that name an extension (a 9, 11 or 13, plain or altered): stacked an octave up when a chord's tones are
     read, so an add11 sounds at 17 semitones, above the 5th */
  var EXTLAB = { "9": true, "b9": true, "#9": true, "11": true, "#11": true, "13": true, "b13": true };

  /* the chord's notes and how each is written, bass first when it is not a chord tone */
  function tones(c) {
    var Q = qual(c.q), out = [];
    if (c.bass !== null && c.bass !== undefined && Q.iv.map(function (i) { return mod12(c.root + i); }).indexOf(c.bass) < 0)
      out.push({ pc: c.bass, lab: "/", iv: null });
    /* listed as they stack up from the root: a 9 is a ninth (14 semitones), not a second, so it comes last */
    var up = [];
    for (var i = 0; i < Q.iv.length; i++) up.push({ pc: mod12(c.root + Q.iv[i]), lab: Q.lab[i], iv: Q.iv[i] + (EXTLAB[Q.lab[i]] ? 12 : 0) });
    up.sort(function (a, b) { return a.iv - b.iv; });
    return out.concat(up);
  }

  /* the degree of any pitch class above the chord's root: the chord's own tones as the chord writes them (4 in a sus4,
     6 in a 6 chord), every other note as an upper extension, the way a player looks for one to add (11, not 4) */
  var EXT = ["R", "b9", "9", "b3", "3", "11", "#11", "5", "b13", "13", "b7", "7"];
  function degree(c, pc) {
    var Q = qual(c.q);
    for (var i = 0; i < Q.iv.length; i++) if (mod12(c.root + Q.iv[i]) === pc) return { lab: Q.lab[i], tone: true };
    return { lab: EXT[mod12(pc - c.root)], tone: false };
  }

  /* what each string of a voicing sounds, low E first: null for a muted string, else its pitch and the degree it is in the
     chord (R, 3, 5, b7, 9...), "/" for a slash chord's extra bass. An open C is x, R, 3, 5, R, 3: five notes, not three.
     With a capo (1.4.10) the pitch and the note name move up but the degree is still read against the shape: c is the shape
     chord, so the degree lookup uses OPEN + frets, without the capo. */
  function strings(frets, c, capo) {
    capo = capo || 0;
    var ts = tones(c), out = [];
    for (var s = 0; s < 6; s++) {
      if (frets[s] < 0) { out.push(null); continue; }
      var shape = OPEN[s] + frets[s], m = shape + capo, pc = mod12(m), lab = "";
      for (var i = 0; i < ts.length; i++) if (ts[i].pc === mod12(shape)) { lab = ts[i].lab; break; }
      out.push({ s: s, midi: m, pc: pc, lab: lab });
    }
    return out;
  }
  /* a chord tone's name spelled from the root's letter (1.7.0): the third of F# is A#, not Bb, and the minor third of
     Bb is Db, not C#. The degree label gives the letter (R 0 steps up, 2 / 9 one, 3 two, 4 / 11 three, 5 four, 6 / 13
     five, 7 six); the note then takes the one sharp or flat that reaches its pitch. A double sharp or flat (the bb7 of
     Ebdim7) and anything without a degree (a slash bass, a note outside the chord) keep the plain NAMES spelling, which
     is how a guitarist reads them. root is the name shown for the chord's root ("F#", or "Gb" from a progression). */
  var STEP = { R: 0, "2": 1, "9": 1, "3": 2, "4": 3, "11": 3, "5": 4, "6": 5, "13": 5, "7": 6 };
  var LETTERS = "CDEFGAB";
  function spell(root, lab, pc) {
    var d = String(lab || "").replace(/^[#b]+/, ""), r = String(root || "");
    if (!Object.prototype.hasOwnProperty.call(STEP, d) || !LETTER.hasOwnProperty(r.charAt(0))) return NAMES[mod12(pc)];
    var L = LETTERS.charAt((LETTERS.indexOf(r.charAt(0)) + STEP[d]) % 7), acc = mod12(pc - LETTER[L]);
    return acc === 0 ? L : acc === 1 ? L + "#" : acc === 11 ? L + "b" : NAMES[mod12(pc)];
  }

  /* ---------------- the hand-written shapes (section 2.3) ---------------- */
  function fr(s) {
    var out = [], i = 0;
    while (i < s.length) {
      if (s[i] === "(") { var j = s.indexOf(")", i); out.push(parseInt(s.slice(i + 1, j), 10)); i = j + 1; }
      else { out.push(s[i] === "x" ? -1 : parseInt(s[i], 10)); i++; }
    }
    return out;
  }
  /* open chords: [chord, frets, fingers] in the order they are best known; T in fingers is the thumb */
  var OPENS = [
    ["C", "x32010", "032010"], ["A", "x02220", "001230"], ["G", "320003", "210003"], ["G", "320033", "210034"],
    ["E", "022100", "023100"], ["D", "xx0232", "000132"],
    ["Am", "x02210", "002310"], ["Em", "022000", "023000"], ["Dm", "xx0231", "000231"],
    ["C7", "x32310", "032410"], ["A7", "x02020", "002030"], ["G7", "320001", "320001"], ["E7", "020100", "020100"],
    ["D7", "xx0212", "000213"], ["B7", "x21202", "021304"],
    ["Am7", "x02010", "002010"], ["Em7", "022030", "023040"], ["Em7", "020000", "020000"], ["Dm7", "xx0211", "000211"],
    ["Cmaj7", "x32000", "032000"], ["Amaj7", "x02120", "002130"], ["Gmaj7", "320002", "320001"], ["Emaj7", "021100", "031200"],
    ["Dmaj7", "xx0222", "000111"], ["Fmaj7", "xx3210", "003210"],
    ["Asus2", "x02200", "001200"], ["Dsus2", "xx0230", "000130"], ["Esus4", "022200", "023400"], ["Asus4", "x02230", "001230"],
    ["Dsus4", "xx0233", "000134"], ["A7sus4", "x02030", "002030"], ["E7sus4", "020200", "020300"],
    ["Cadd9", "x32030", "021030"], ["D6", "xx0202", "000203"], ["A6", "x02222", "001111"], ["Am6", "x02212", "002314"],
    ["Em6", "022020", "023040"], ["C9", "x32333", "021333"], ["E9", "020102", "020103"],
    ["E5", "022xxx", "012000"], ["A5", "x022xx", "001200"], ["D5", "xx023x", "000120"],
    ["Edim7", "012020", "012030"], ["Ammaj7", "x02110", "003120"],
    /* the colours of 1.4.7: their first shapes under Common, each naming itself first in the finder */
    ["Cmaj9", "x3243x", "021430"], ["C13", "x30355", "010234"], ["E7#9", "076780", "021340"],
    ["C6/9", "x32233", "021134"], ["Cm11", "x31311", "021311"], ["Cadd11", "x32011", "032011"],
    /* 1.4.8's three altered dominants: E7b9 bars D-G-B at 6 with the ring finger on G 7; C7b5 sits at 3-4, C7#5 at 3-6 */
    ["E7b9", "07676x", "021310"], ["C7b5", "x34310", "024310"], ["C7#5", "x36350", "013120"],
    /* 1.4.9's four colours: open Cmaj7 with F# on the D string, and the minor 13 / 9sus4 / minor add9 shapes */
    ["Cmaj7#11", "x34000", "012000"], ["Cm13", "x30345", "010234"],
    ["C9sus4", "x3333x", "011110"], ["Cmadd9", "x3103x", "021030"],
    /* slash chords */
    ["D/F#", "2x0232", "T00132"], ["G/B", "x20003", "010003"], ["C/G", "332010", "432010"], ["C/E", "032010", "032010"],
    ["Am/G", "3x2210", "402310"], ["F/C", "x33211", "034211"], ["D/A", "x00232", "000132"], ["Am/E", "002210", "002310"]
  ];
  /* movable shapes: [quality, string the root is on (0 = low E), offsets from the root's fret (null = muted),
     fingers, tier]. E and A shapes are the barre chords everyone learns (tier 80); D and C shapes less so (60). */
  var MOVABLE = [
    ["", 0, [0, 2, 2, 1, 0, 0], "134211", 80], ["m", 0, [0, 2, 2, 0, 0, 0], "134111", 80],
    ["7", 0, [0, 2, 0, 1, 0, 0], "131211", 80], ["m7", 0, [0, 2, 0, 0, 0, 0], "131111", 80],
    ["maj7", 0, [0, null, 1, 1, 0, null], "103420", 80], ["7sus4", 0, [0, 2, 0, 2, 0, 0], "131411", 80],
    ["m7b5", 0, [0, null, 0, 0, -1, null], "203410", 80], ["5", 0, [0, 2, 2, null, null, null], "134000", 80],
    ["dim7", 0, [0, null, -1, 0, -1, null], "201310", 80],
    ["", 1, [null, 0, 2, 2, 2, 0], "013331", 80], ["m", 1, [null, 0, 2, 2, 1, 0], "013421", 80],
    ["7", 1, [null, 0, 2, 0, 2, 0], "013141", 80], ["m7", 1, [null, 0, 2, 0, 1, 0], "013121", 80],
    ["maj7", 1, [null, 0, 2, 1, 2, 0], "013241", 80], ["sus2", 1, [null, 0, 2, 2, 0, 0], "013411", 80],
    ["sus4", 1, [null, 0, 2, 2, 3, 0], "012341", 80], ["6", 1, [null, 0, 2, 2, 2, 2], "013333", 80],
    ["9", 1, [null, 0, -1, 0, 0, 0], "021333", 80], ["m9", 1, [null, 0, -2, 0, 0, 0], "021333", 80],
    ["dim7", 1, [null, 0, 1, -1, 1, null], "023140", 80], ["m7b5", 1, [null, 0, 1, 0, 1, null], "013240", 80],
    ["dim", 1, [null, 0, 1, 2, 1, null], "012430", 80], ["aug", 1, [null, 0, -1, -2, -2, null], "032110", 80],
    ["mmaj7", 1, [null, 0, 2, 1, 1, 0], "014231", 80], ["m6", 1, [null, 0, null, -1, 1, 0], "020143", 80],
    ["add9", 1, [null, 0, -1, -3, 0, null], "032140", 80], ["5", 1, [null, 0, 2, 2, null, null], "013400", 80],
    ["", 2, [null, null, 0, 2, 3, 2], "001243", 60], ["m", 2, [null, null, 0, 2, 3, 1], "001342", 60],
    ["", 1, [null, 3, 2, 0, 1, 0], "043121", 60]
  ];
  /* the C shape's root sits on the A string three frets above its lowest fret: its offsets are counted from that
     lowest fret, and ROOT_AT says where the root is */
  var ROOT_AT = { 29: 3 };

  function fingersOf(s) { return s.split("").map(function (c) { return c === "T" ? 5 : parseInt(c, 10); }); }

  var SHAPES = null;   /* chord key -> list of {frets, fingers, tier, order}, built once */
  function key(c) { return c.root + ":" + c.q + ":" + (c.bass === null || c.bass === undefined ? "" : c.bass); }
  function addShape(c, frets, fingers, tier, order) {
    var k = key(c);
    (SHAPES[k] = SHAPES[k] || []).push({ frets: frets, fingers: fingers, tier: tier, order: order });
  }
  function shapes() {
    if (SHAPES) return SHAPES;
    SHAPES = {};
    OPENS.forEach(function (o, i) { addShape(parse(o[0]), fr(o[1]), fingersOf(o[2]), 100, i); });
    MOVABLE.forEach(function (m, mi) {
      var Q = qual(m[0]), s = m[1], off = m[2], rootAt = ROOT_AT[mi] || 0;
      var low = Math.min.apply(null, off.filter(function (o) { return o !== null; }));
      for (var root = 0; root < 12; root++) {
        var r = mod12(root - OPEN[s] - rootAt);
        if (r + low < 0) r += 12;
        for (; r + Math.max.apply(null, off.filter(function (o) { return o !== null; })) <= MAX_FRET; r += 12) {
          var frets = off.map(function (o) { return o === null ? -1 : r + o; });
          /* a shape that lands on the nut with every fret open is an open chord already in OPENS, or not a shape */
          if (frets.every(function (f) { return f <= 0; })) continue;
          addShape({ root: root, q: Q.id, bass: null }, frets, fingersOf(m[3]).map(function (f, i) { return frets[i] === 0 ? 0 : f; }), m[4], 1000 + mi);
        }
      }
    });
    return SHAPES;
  }

  /* ---------------- the generator (section 2.4) ---------------- */
  function midiOf(frets, capo) {
    var out = [], c = capo || 0;
    for (var i = 0; i < 6; i++) if (frets[i] >= 0) out.push(OPEN[i] + frets[i] + c);
    return out;
  }
  /* which fingers a hand needs: a barre on the lowest fret when two or more strings share it and nothing between
     them is lower (an open or muted string cannot sit under a barre); one finger for every other fretted note */
  function fingerCount(frets) {
    var lo = Infinity, i, n = 0;
    for (i = 0; i < 6; i++) if (frets[i] > 0) { n++; if (frets[i] < lo) lo = frets[i]; }
    if (!n) return { n: 0, barre: null };
    var a = -1, z = -1;
    for (i = 0; i < 6; i++) if (frets[i] === lo) { if (a < 0) a = i; z = i; }
    var count = 0;
    for (i = a; i <= z; i++) if (frets[i] === lo) count++;
    if (count >= 2) {
      var ok = true;
      for (i = a; i <= z; i++) if (frets[i] < lo) ok = false;
      if (ok) return { n: n - count + 1, barre: { fret: lo, from: a, to: z } };
    }
    return { n: n, barre: null };
  }
  /* The barre a shape's own fingers show (1.4.1): the lowest fret where one finger 1-4 holds two or more sounding
     strings, spanning the first and the last of them. A string under that span that is open, muted or lower than the
     barre means the finger cannot be lying across it, so there is no barre at that fret. Finger 1 is the usual index
     barre; C9 x32333 is barred by the ring finger across G-B-E (1.4.4). Hand-written shapes know their fingering;
     fingerCount guesses from the frets alone, which would turn D xx0232 (three separate fingers) into a barre. */
  function barreFromFingers(frets, fingers) {
    var best = null, k, i, j, a, z, ok;
    for (k = 1; k <= 4; k++) {
      var held = [];
      for (i = 0; i < 6; i++) if (frets[i] > 0 && fingers[i] === k) held.push(i);
      if (held.length < 2) continue;
      for (i = 0; i < held.length; i++) {
        var f = frets[held[i]], n = 0;
        for (j = 0; j < held.length; j++) if (frets[held[j]] === f) n++;
        if (n < 2 || (best && f >= best.fret)) continue;
        a = -1; z = -1;
        for (j = 0; j < 6; j++) if (frets[j] === f && fingers[j] === k) { if (a < 0) a = j; z = j; }
        ok = true;
        for (j = a; j <= z; j++) if (frets[j] < f) ok = false;
        if (ok) best = { fret: f, from: a, to: z, finger: k };
      }
    }
    return best;
  }
  /* fingers for a computed voicing: index on the barre, then the other notes by fret and string */
  function assignFingers(frets) {
    var fc = fingerCount(frets), out = [0, 0, 0, 0, 0, 0], notes = [], i, f = 1;
    for (i = 0; i < 6; i++) if (frets[i] > 0) {
      if (fc.barre && frets[i] === fc.barre.fret && i >= fc.barre.from && i <= fc.barre.to) out[i] = 1;
      else notes.push(i);
    }
    if (fc.barre) f = 2;
    notes.sort(function (x, y) { return frets[x] - frets[y] || x - y; });
    for (i = 0; i < notes.length; i++) out[notes[i]] = Math.min(4, f + i);
    return out;
  }
  function position(frets) {
    var lo = Infinity, hi = 0, open = false;
    for (var i = 0; i < 6; i++) { if (frets[i] > 0) { lo = Math.min(lo, frets[i]); hi = Math.max(hi, frets[i]); } if (frets[i] === 0) open = true; }
    if (lo === Infinity) return 0;
    return open && hi <= 4 ? 0 : lo;
  }
  /* how easy and familiar a voicing is: higher is more common (weights of section 2.4) */
  function score(frets) {
    var sounding = 0, lo = Infinity, hi = 0, open = 0, i, first = -1, gaps = 0;
    for (i = 0; i < 6; i++) {
      if (frets[i] >= 0) { sounding++; if (first < 0) first = i; }
      if (frets[i] > 0) { lo = Math.min(lo, frets[i]); hi = Math.max(hi, frets[i]); }
      if (frets[i] === 0) open++;
    }
    for (i = first; i < 6; i++) if (frets[i] < 0) gaps++;
    var fc = fingerCount(frets), span = lo === Infinity ? 0 : hi - lo, low = lo === Infinity ? 0 : lo;
    var s = sounding - 0.7 * fc.n - 0.8 * span - 0.25 * low - 2 * gaps;
    if (open && low <= 3) s += 2.5;
    if (fc.barre) s -= 1;
    return s;
  }
  /* every voicing of a chord within a 4-fret hand position: the lowest note is the bass (the root, or a slash chord's
     bass), every note is a chord tone, every required tone is there, at least 4 strings (2 for a power chord), muted
     strings only at the low side plus one in the middle, at most 4 fingers. */
  function generate(c) {
    var Q = qual(c.q), bass = c.bass === null || c.bass === undefined ? c.root : c.bass;
    var allowed = [], needMask = 0, i;
    for (i = 0; i < 12; i++) allowed.push(false);
    Q.iv.forEach(function (v) {
      var pc = mod12(c.root + v);
      allowed[pc] = true;
      if (Q.opt.indexOf(v) < 0) needMask |= 1 << pc;
    });
    allowed[bass] = true;
    needMask |= 1 << bass;
    var minStrings = Q.id === "5" ? 2 : Math.min(4, Q.iv.length + 1);
    var seen = {}, out = [], frets = [0, 0, 0, 0, 0, 0], reach = [0, 0, 0, 0, 0, 0, 0];
    /* a pitch-class bitmask and the running low note keep the hot path free of arrays and objects; reach[s] is every
       pitch class still playable on strings s..5 at this hand position, so a branch that can no longer supply a
       required tone is cut before it descends */
    function setReach(lo, hi) {
      reach[6] = 0;
      for (var s = 5; s >= 0; s--) {
        var m = allowed[mod12(OPEN[s])] ? 1 << mod12(OPEN[s]) : 0;
        for (var f = lo; f <= hi; f++) if (allowed[mod12(OPEN[s] + f)]) m |= 1 << mod12(OPEN[s] + f);
        reach[s] = m | reach[s + 1];
      }
    }
    function finish(mask, sounding, lowest) {
      if (sounding < minStrings) return;
      if (mod12(lowest) !== bass) return;
      if ((mask & needMask) !== needMask) return;
      if (fingerCount(frets).n > 4) return;
      var id = frets.join(",");
      if (seen[id]) return;
      seen[id] = true;
      out.push(frets.slice());
    }
    function walk(s, lo, hi, started, gaps, mask, sounding, lowest) {
      if (sounding + (6 - s) < minStrings) return;
      if (((mask | reach[s]) & needMask) !== needMask) return;
      if (s === 6) { finish(mask, sounding, lowest); return; }
      /* muted */
      if (!started || gaps === 0) { frets[s] = -1; walk(s + 1, lo, hi, started, started ? gaps + 1 : 0, mask, sounding, lowest); }
      /* open */
      if (allowed[mod12(OPEN[s])]) {
        frets[s] = 0;
        walk(s + 1, lo, hi, true, gaps, mask | (1 << mod12(OPEN[s])), sounding + 1, Math.min(lowest, OPEN[s]));
      }
      for (var f = lo; f <= hi; f++) if (allowed[mod12(OPEN[s] + f)]) {
        frets[s] = f;
        walk(s + 1, lo, hi, true, gaps, mask | (1 << mod12(OPEN[s] + f)), sounding + 1, Math.min(lowest, OPEN[s] + f));
      }
    }
    for (var start = 1; start + SPAN <= MAX_FRET; start++) {
      setReach(start, start + SPAN);
      walk(0, start, start + SPAN, false, 0, 0, 0, Infinity);
    }
    return out;
  }

  var CACHE = {};
  /* the voicings of a chord, most common first (section 2.5): the hand-written shapes by tier, then the computed ones
     by score, at most LIMIT. Each is {frets, fingers, tier, pos, rank, barre}. */
  function voicings(c) {
    var k = key(c);
    if (CACHE[k]) return CACHE[k];
    var list = [], seen = {};
    (shapes()[k] || []).forEach(function (s) {
      var id = s.frets.join(",");
      if (seen[id]) return;
      seen[id] = true;
      /* among the barre shapes the one lower on the neck wins: Bm is x24432 before 799777 */
      list.push({ frets: s.frets, fingers: s.fingers, tier: s.tier,
        rank: s.tier - s.order * 0.001 + (s.tier === 100 ? 0 : score(s.frets) - 0.3 * position(s.frets)) });
    });
    generate(c).forEach(function (f) {
      var id = f.join(",");
      if (seen[id]) return;
      seen[id] = true;
      list.push({ frets: f, fingers: null, tier: 0, rank: score(f) });
    });
    list.sort(function (a, b) { return b.rank - a.rank; });
    list = list.slice(0, LIMIT);
    list.forEach(function (v) {
      if (!v.fingers) v.fingers = assignFingers(v.frets);   /* only the 24 shown, not every candidate */
      v.pos = position(v.frets);
      v.barre = v.tier > 0 ? barreFromFingers(v.frets, v.fingers) : fingerCount(v.frets).barre;
    });
    CACHE[k] = list;
    return list;
  }
  /* the same voicings in "position" order: open chords first, then up the neck, the common ones first at each fret */
  function byPosition(list) {
    return list.slice().sort(function (a, b) { return a.pos - b.pos || b.rank - a.rank; });
  }
  function fretText(frets) {
    return frets.map(function (f) { return f < 0 ? "x" : f < 10 ? String(f) : "(" + f + ")"; }).join("");
  }

  /* ---------------- the jazz layer (section 16) ---------------- */
  /* A second, optional list of shapes for the same chords: shell, drop 2, drop 3, rootless and triad voicings. The
     default 24 and their order are not touched (section 16.5): jazzVoicings() has its own table, cache and rules. */
  var JAZZ_CAP = 24;
  var JAZZ_ORDER = ["shell", "drop2", "rootless", "drop3", "triad"];
  var JAZZ_LABEL = { shell: "Shell", drop2: "Drop 2", rootless: "Rootless", drop3: "Drop 3", triad: "Triad" };
  var JAZZ_QUOTA = { shell: 6, drop2: 8, rootless: 4, drop3: 3, triad: 12 };
  var TRIAD_Q = { "": true, m: true, dim: true, aug: true, sus2: true, sus4: true };
  var ROOTLESS_Q = { "9": true, m9: true, maj9: true, "13": true, "7#9": true, "6/9": true, m11: true, "7b9": true, "maj7#11": true, m13: true };

  /* [quality, frets on C, fingers, family] in table order. Tier 90 only orders them inside the jazz list; the all
     list's 100 / 80 / 60 never see them. Moved to a root like MOVABLE: the lowest octave that stays within 15 frets
     (section 16.3). */
  var JAZZ_FIXED = [
    /* shells: the fifth-string root first, then the sixth, then the fourth (C7 opens on x323xx) */
    ["7", "x323xx", "032400", "shell"], ["7", "8x89xx", "102300", "shell"], ["7", "xx(10)9(11)x", "002130", "shell"],
    ["maj7", "x324xx", "021300", "shell"], ["maj7", "8x99xx", "103300", "shell"], ["maj7", "xx(10)9(12)x", "002130", "shell"],
    ["m7", "x313xx", "031400", "shell"], ["m7", "8x88xx", "102300", "shell"], ["m7", "xx(10)8(11)x", "002130", "shell"],
    ["6", "x322xx", "031100", "shell"], ["6", "8x79xx", "201300", "shell"], ["6", "xx(10)9(10)x", "002130", "shell"],
    ["m6", "x312xx", "031200", "shell"], ["m6", "8x78xx", "201300", "shell"], ["m6", "xx(10)8(10)x", "002130", "shell"],
    ["7sus4", "x333xx", "011100", "shell"], ["7sus4", "8x8(10)xx", "102400", "shell"], ["7sus4", "xx(10)(10)(11)x", "001120", "shell"],
    ["mmaj7", "x314xx", "021300", "shell"], ["mmaj7", "8x98xx", "103200", "shell"], ["mmaj7", "xx(10)8(12)x", "002130", "shell"],
    /* drop 2: one on 6-5-4-3, one on 5-4-3-2 */
    ["7", "3323xx", "231400", "drop2"], ["7", "x3535x", "013140", "drop2"],
    ["maj7", "3324xx", "231400", "drop2"], ["maj7", "x2201x", "011020", "drop2"],
    ["m7", "3313xx", "231400", "drop2"], ["m7", "x3534x", "013120", "drop2"],
    ["6", "3322xx", "231100", "drop2"], ["6", "x3525x", "023140", "drop2"],
    ["m6", "3312xx", "241300", "drop2"], ["m6", "x3524x", "024130", "drop2"],
    ["m7b5", "2313xx", "241300", "drop2"], ["m7b5", "x3434x", "012130", "drop2"],
    /* drop 3: the two every jazz guitarist learns first */
    ["maj7", "0354xx", "024300", "drop3"], ["m7", "6(10)(10)8xx", "134200", "drop3"]
  ];

  function requiredIvs(Q) {
    return Q.iv.filter(function (iv) { return Q.opt.indexOf(iv) < 0; });
  }
  /* the third of a shell: 3, b3, a sus4's 4 or a sus2's 2 */
  function thirdIv(Q) {
    if (Q.iv.indexOf(4) >= 0) return 4;
    if (Q.iv.indexOf(3) >= 0) return 3;
    if (Q.iv.indexOf(5) >= 0) return 5;
    return 2;
  }
  /* root + third + seventh; a 6 chord's 6 stands in for the seventh, and an add9 / add11 lends its added note.
     Null when the three notes cannot hold every required tone (the triads, the power chord and the 15 extended
     qualities with no shell, section 16.2). */
  function shellIvs(Q) {
    var third = thirdIv(Q), seventh = -1;
    if (Q.iv.indexOf(10) >= 0) seventh = 10;
    else if (Q.iv.indexOf(11) >= 0) seventh = 11;
    else if (Q.iv.indexOf(9) >= 0) seventh = 9;
    else if (Q.iv.indexOf(2) >= 0) seventh = 2;
    else if (Q.iv.indexOf(5) >= 0) seventh = 5;
    if (seventh < 0 || seventh === third) return null;
    var ivs = [0, third, seventh], req = requiredIvs(Q);
    for (var i = 0; i < req.length; i++) if (ivs.indexOf(req[i]) < 0) return null;
    return ivs;
  }
  /* the four notes of a drop voicing: every required tone, plus the fifth when a required tone left a gap */
  function dropIvs(Q) {
    if (TRIAD_Q[Q.id] || Q.id === "5") return null;
    var ivs = requiredIvs(Q).slice();
    if (ivs.length < 4 && Q.iv.indexOf(7) >= 0 && ivs.indexOf(7) < 0) ivs.push(7);
    return ivs.length === 4 ? ivs : null;
  }
  /* the two guide tones plus one colour from each group (13; 11 or #11; 9, b9 or #9), then the fifth if short; no root */
  function rootlessIvs(Q) {
    if (!ROOTLESS_Q[Q.id]) return null;
    var third = Q.iv.indexOf(4) >= 0 ? 4 : 3;
    var seventh = Q.iv.indexOf(10) >= 0 ? 10 : Q.iv.indexOf(11) >= 0 ? 11 : 9;
    var ivs = [third, seventh], groups = [[9], [5, 6], [2, 1, 3]];
    for (var g = 0; g < groups.length; g++) for (var j = 0; j < groups[g].length; j++) {
      var iv = groups[g][j];
      if (Q.iv.indexOf(iv) >= 0) { if (ivs.indexOf(iv) < 0) ivs.push(iv); break; }
    }
    if (ivs.length < 4 && Q.iv.indexOf(7) >= 0 && ivs.indexOf(7) < 0) ivs.push(7);
    return ivs.length === 4 && ivs.indexOf(0) < 0 ? ivs : null;
  }
  function jazzFamilyHas(Q, fam) {
    if (fam === "shell") return shellIvs(Q) !== null;
    if (fam === "drop2" || fam === "drop3") return dropIvs(Q) !== null;
    if (fam === "rootless") return rootlessIvs(Q) !== null;
    return !!TRIAD_Q[Q.id];
  }
  function pcList(c, ivs) {
    var out = [];
    ivs.forEach(function (iv) { var pc = mod12(c.root + iv); if (out.indexOf(pc) < 0) out.push(pc); });
    return out;
  }
  function fretList(s, pcs) {
    var out = [];
    for (var f = 0; f <= MAX_FRET; f++) if (pcs.indexOf(mod12(OPEN[s] + f)) >= 0) out.push(f);
    return out;
  }
  /* every way to put one of pcs on each string, each pitch class exactly once; the other strings stay muted */
  function enumOn(strings, pcs) {
    var lists = strings.map(function (s) { return fretList(s, pcs); });
    var out = [], frets = [-1, -1, -1, -1, -1, -1];
    function walk(i, used) {
      if (used.length + (strings.length - i) < pcs.length) return;
      if (i === strings.length) {
        if (used.length !== pcs.length) return;
        out.push(frets.slice());
        return;
      }
      var fl = lists[i];
      for (var k = 0; k < fl.length; k++) {
        var pc = mod12(OPEN[strings[i]] + fl[k]);
        if (used.indexOf(pc) >= 0) continue;
        frets[strings[i]] = fl[k]; used.push(pc);
        walk(i + 1, used);
        used.pop();
      }
    }
    walk(0, []);
    return out;
  }
  function frettedSpan(frets) {
    var lo = Infinity, hi = -1;
    for (var i = 0; i < 6; i++) if (frets[i] > 0) { lo = Math.min(lo, frets[i]); hi = Math.max(hi, frets[i]); }
    return hi < 0 ? 0 : hi - lo;
  }
  function lowestPc(frets) { return mod12(Math.min.apply(null, midiOf(frets))); }
  /* the reverse test of section 16.2: raise the lowest note an octave. If the four notes then fit inside an octave
     and the raised one is the second-highest, it is a drop 2; the third-highest is a drop 3. */
  function dropKind(pitches) {
    var a = pitches.slice().sort(function (x, y) { return x - y; });
    if (a.length !== 4) return 0;
    var up = a[0] + 12, b = [a[1], a[2], a[3], up].sort(function (x, y) { return x - y; });
    if (b[3] - b[0] >= 12 || up === b[3]) return 0;
    if (up === b[2]) return 2;
    if (up === b[1]) return 3;
    return 0;
  }
  /* every jazz shape keeps the common rules (section 16.2): 3 or 4 strings, chord tones only, every required tone
     present (the root alone may be absent from a rootless shape), the lowest note a chord tone (a slash chord's own
     bass), within 4 frets, 4 fingers and 15 frets. */
  function jazzAccept(c, frets, fam) {
    var Q = qual(c.q), root = c.root, sounding = [], i;
    for (i = 0; i < 6; i++) if (frets[i] >= 0) sounding.push(mod12(OPEN[i] + frets[i]));
    if (sounding.length !== (fam === "shell" || fam === "triad" ? 3 : 4)) return false;
    var allowed = Q.iv.map(function (iv) { return mod12(root + iv); });
    for (i = 0; i < sounding.length; i++) if (allowed.indexOf(sounding[i]) < 0) return false;
    var req = requiredIvs(Q);
    for (i = 0; i < req.length; i++) {
      if (fam === "rootless" && req[i] === 0) continue;
      if (sounding.indexOf(mod12(root + req[i])) < 0) return false;
    }
    if (fam === "rootless" && sounding.indexOf(root) >= 0) return false;
    if (c.bass !== null && c.bass !== undefined) { if (lowestPc(frets) !== c.bass) return false; }
    else if (allowed.indexOf(lowestPc(frets)) < 0) return false;
    if (frettedSpan(frets) > 4) return false;
    if (fingerCount(frets).n > 4) return false;
    return true;
  }
  var JAZZ_GROUPS4 = [[0, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 5]];
  var JAZZ_GROUPS3 = [[0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 5]];
  var JAZZ_SHELL_GROUPS = [[0, 2, 3], [1, 2, 3], [2, 3, 4]];
  /* the computed shapes of one family for a chord, before ordering */
  function jazzCandidates(c, fam) {
    var Q = qual(c.q), out = [], seen = {}, ivs;
    function add(frets, kind) {
      if (kind !== undefined && kind !== (fam === "drop3" ? 3 : 2)) return;
      var id = frets.join(",");
      if (seen[id] || !jazzAccept(c, frets, fam)) return;
      seen[id] = true;
      out.push(frets);
    }
    if (fam === "shell") {
      ivs = shellIvs(Q);
      if (ivs) JAZZ_SHELL_GROUPS.forEach(function (g) {
        enumOn(g, pcList(c, ivs)).forEach(function (f) { if (mod12(OPEN[g[0]] + f[g[0]]) === c.root) add(f); });
      });
    } else if (fam === "drop2" || fam === "drop3") {
      ivs = dropIvs(Q);
      if (ivs) JAZZ_GROUPS4.forEach(function (g) {
        enumOn(g, pcList(c, ivs)).forEach(function (f) { add(f, dropKind(midiOf(f))); });
      });
    } else if (fam === "rootless") {
      ivs = rootlessIvs(Q);
      if (ivs) JAZZ_GROUPS4.forEach(function (g) {
        enumOn(g, pcList(c, ivs)).forEach(function (f) { add(f, dropKind(midiOf(f))); });
      });
    } else if (fam === "triad") {
      JAZZ_GROUPS3.forEach(function (g) {
        enumOn(g, pcList(c, Q.iv)).forEach(function (f) { add(f); });
      });
    }
    return out;
  }
  /* the hand-written C shapes moved up to a root; a shape that cannot stay inside 0-15 frets at any octave is left out */
  function jazzFixedFor(c) {
    var out = [];
    JAZZ_FIXED.forEach(function (s, order) {
      if (s[0] !== c.q) return;
      var base = fr(s[1]), shift = null, i;
      var n = mod12(c.root);
      [n - 12, n, n + 12].forEach(function (d) {
        if (shift !== null) return;
        var lo = Infinity, hi = -1;
        for (i = 0; i < 6; i++) if (base[i] >= 0) { lo = Math.min(lo, base[i] + d); hi = Math.max(hi, base[i] + d); }
        if (lo >= 0 && hi <= MAX_FRET) shift = d;
      });
      if (shift === null) return;
      var frets = base.map(function (f) { return f < 0 ? -1 : f + shift; });
      if (!jazzAccept(c, frets, s[3])) return;
      var changed = false;
      for (i = 0; i < 6; i++) if ((base[i] <= 0) !== (frets[i] <= 0)) changed = true;
      var fingers = changed ? assignFingers(frets) : fingersOf(s[2]);
      fingers = fingers.map(function (f, j) { return frets[j] <= 0 ? 0 : f; });
      out.push({ frets: frets, fingers: fingers, fam: s[3], rank: 90 - order * 0.001 });
    });
    return out;
  }
  var JCACHE = {};
  /* the jazz voicings of a chord, at most 24: the hand-written shapes first, then Shell, Drop 2, Rootless, Drop 3 and
     Triad, each by score minus a little for the position; every family keeps its quota before the rest fill up
     (section 16.5). Each is {frets, fingers, tier, rank, pos, barre, fam}. */
  function jazzVoicings(c) {
    var k = key(c);
    if (JCACHE[k]) return JCACHE[k];
    var Q = qual(c.q), out = [];
    if (!Q || Q.id === "5") { JCACHE[k] = out; return out; }
    var seen = {}, hands = jazzFixedFor(c), handByFam = {}, gen = {}, i;
    JAZZ_ORDER.forEach(function (f) { handByFam[f] = 0; gen[f] = []; });
    hands.forEach(function (h) {
      var id = h.frets.join(",");
      if (seen[id]) return;
      seen[id] = true;
      handByFam[h.fam]++;
      out.push(h);
    });
    JAZZ_ORDER.forEach(function (fam) {
      if (!jazzFamilyHas(Q, fam)) return;
      jazzCandidates(c, fam).forEach(function (f) {
        var id = f.join(",");
        if (seen[id]) return;
        seen[id] = true;
        gen[fam].push({ frets: f, fam: fam, rank: score(f) - 0.3 * position(f) });
      });
      gen[fam].sort(function (a, b) { return b.rank - a.rank || (a.frets.join(",") < b.frets.join(",") ? -1 : 1); });
    });
    var counts = {}, total = 0;
    JAZZ_ORDER.forEach(function (fam) {
      counts[fam] = Math.min(JAZZ_QUOTA[fam], handByFam[fam] + gen[fam].length);
      total += counts[fam];
    });
    /* quotas are a floor, not a ceiling: the spare places go to Shell first, then down the family order */
    var spare = JAZZ_CAP - total;
    JAZZ_ORDER.forEach(function (fam) {
      while (spare > 0 && counts[fam] < handByFam[fam] + gen[fam].length) { counts[fam]++; spare--; total++; }
    });
    /* if the quotas of the families together promised more than 24, the computed tail of the last family goes */
    for (i = JAZZ_ORDER.length - 1; i >= 0 && total > JAZZ_CAP; i--) {
      var fam = JAZZ_ORDER[i];
      while (total > JAZZ_CAP && counts[fam] > handByFam[fam]) { counts[fam]--; total--; }
    }
    hands.forEach(function (h) {
      h.tier = 90; h.pos = position(h.frets); h.barre = barreFromFingers(h.frets, h.fingers);
    });
    JAZZ_ORDER.forEach(function (fam) {
      var n = counts[fam] - handByFam[fam];
      for (var j = 0; j < n; j++) {
        var v = gen[fam][j];
        v.tier = 0; v.fingers = assignFingers(v.frets); v.pos = position(v.frets); v.barre = fingerCount(v.frets).barre;
        out.push(v);
      }
    });
    JCACHE[k] = out;
    return out;
  }
  /* the picker shows its 指型 row only for a chord that has both a default shape and a jazz shape (section 16.4) */
  function canJazz(c) { return voicings(c).length > 0 && jazzVoicings(c).length > 0; }

  /* ---------------- naming a voicing (section 3.4) ---------------- */
  /* frets -> up to three names, best first: [{root, q, bass, score}], or [] when the notes are no chord of the 32.
     The notes' pitch classes must hold every required tone of the quality and nothing outside it but the bass.
     With a capo the frets sound capo semitones higher, so the names are the chords actually heard (15.3). */
  function identify(frets, capo) {
    var notes = midiOf(frets, capo);
    if (notes.length < 2) return [];
    var bass = mod12(Math.min.apply(null, notes)), have = {}, set = [];
    notes.forEach(function (n) { if (!have[mod12(n)]) { have[mod12(n)] = true; set.push(mod12(n)); } });
    var found = [];
    for (var root = 0; root < 12; root++) {
      if (!have[root]) continue;
      for (var qi = 0; qi < QUALS.length; qi++) {
        var Q = QUALS[qi], want = {}, ok = true, missing = 0;
        Q.iv.forEach(function (v) { want[mod12(root + v)] = true; });
        for (var j = 0; j < Q.iv.length; j++) {
          if (!have[mod12(root + Q.iv[j])]) { if (Q.opt.indexOf(Q.iv[j]) >= 0) missing++; else ok = false; }
        }
        if (!ok) continue;
        var slash = bass !== root, extra = 0;
        set.forEach(function (pc) { if (!want[pc] && !(slash && pc === bass)) extra++; });
        if (extra) continue;
        /* a bass that is not a chord tone may appear only once, as the bass */
        if (Q.id === "5" && set.length > 2) continue;
        var s = (slash ? -1 : 2) + Q.common - 0.5 * missing;
        found.push({ root: root, q: Q.id, bass: slash ? bass : null, score: s });
      }
    }
    found.sort(function (a, b) { return b.score - a.score; });
    return found.slice(0, 3);
  }

  return {
    OPEN: OPEN, NAMES: NAMES, PICK_NAMES: PICK_NAMES, QUALS: QUALS, GROUPS: GROUPS, LIMIT: LIMIT, MAX_FRET: MAX_FRET,
    OPENS: OPENS, MOVABLE: MOVABLE, ROOT_AT: ROOT_AT, EXTLAB: EXTLAB,
    parse: parse, name: name, qual: qual, transpose: transpose, tones: tones, strings: strings, spell: spell, degree: degree, mod12: mod12, fr: fr,
    shapes: shapes, generate: generate, voicings: voicings, byPosition: byPosition, score: score,
    jazzVoicings: jazzVoicings, canJazz: canJazz, JAZZ_FIXED: JAZZ_FIXED, JAZZ_ORDER: JAZZ_ORDER, JAZZ_LABEL: JAZZ_LABEL,
    JAZZ_QUOTA: JAZZ_QUOTA, JAZZ_CAP: JAZZ_CAP, JCACHE: JCACHE,
    fingerCount: fingerCount, assignFingers: assignFingers, barreFromFingers: barreFromFingers, position: position,
    midiOf: midiOf, fretText: fretText,
    identify: identify
  };
})();
