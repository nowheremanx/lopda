/* 爵士乐句 / Jazz Lines: the same file as core/line.js in github.com/nowheremanx/jazz-guitar (MIT, Haowei Wu).
   Line: places a single-note line (a solo, a lick, a scale) on the guitar neck so a hand can play it.
   Pure functions, no DOM, no dependencies: the website and the Lo-PDA app load the same file, and Node runs the tests.

   Model. The fretting hand sits at a position p: the index finger over fret p, one finger per fret, so fingers 1-4
   cover frets p..p+3. A fretted note is played by finger f - p + 1. Two stretches are allowed at a cost: the index
   reaching back to fret p - 1 and the little finger reaching up to fret p + 4. Open strings need no finger and leave
   the hand where it is. Each note's candidates are every (string, fret, finger, position) that sounds it; a Viterbi
   pass picks the sequence with the least total cost, so the whole phrase is fingered at once, not note by note.

   Costs (all tunable through opts): moving the hand (a fixed cost per shift plus a cost per fret moved), stretches,
   open strings (jazz lines usually avoid them), skipping strings, the same finger playing two different notes in a
   row, and a small pull toward lower positions. Hard limits: frets 0..maxFret, positions 1..maxFret.

   Strings are indexed 0..5 from the low E (the sixth string) up, like chord-book's chords.js; stringNumber() gives the
   number a player reads (1 = high E). MIT License. */
var Line = (function () {
  "use strict";

  var OPEN = [40, 45, 50, 55, 59, 64];   /* E2 A2 D3 G3 B3 E4, low string first */
  var DEFAULTS = {
    tuning: OPEN,
    maxFret: 15,
    shiftBase: 2,        /* any change of position */
    shiftPerFret: 0.6,   /* plus this per fret moved */
    stretch: 2.5,        /* index back one fret or little finger up one fret */
    open: 1.5,           /* an open string */
    skip: 0.8,           /* per string skipped between two notes */
    sameFinger: 1.5,     /* one finger on two different notes in a row */
    height: 0.05,        /* per fret of position, a slight pull toward the nut */
    position: null,      /* lock the hand to this position (stretches still allowed) */
    pins: null           /* {index: {string, fret}}: notes the author placed by hand */
  };

  var NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /* "C4" = 60, "Bb3" = 58, "F#5" = 78; a number passes through. */
  function midi(n) {
    if (typeof n === "number") return n;
    var m = /^([A-Ga-g])(#|b|##|bb)?(-?\d)$/.exec(String(n).trim());
    if (!m) throw new Error("not a note: " + n);
    var acc = { "#": 1, "##": 2, b: -1, bb: -2 }[m[2]] || 0;
    return NAMES[m[1].toUpperCase()] + acc + (parseInt(m[3], 10) + 1) * 12;
  }

  function merge(opts) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    if (opts) for (k in opts) if (opts[k] !== undefined) o[k] = opts[k];
    return o;
  }

  /* Every way to play one pitch: {s, f, finger, p, stretch}. Open strings get one candidate per position the hand
     might be in, so the hand's place carries through them. */
  function candidates(m, o, pin) {
    var out = [], s, f, finger, p, maxP = o.maxFret;
    for (s = 0; s < o.tuning.length; s++) {
      f = m - o.tuning[s];
      if (f < 0 || f > o.maxFret) continue;
      if (pin && (pin.string !== s || pin.fret !== f)) continue;
      if (f === 0) {
        for (p = 1; p <= maxP; p++) if (o.position == null || p === o.position) out.push({ s: s, f: 0, finger: 0, p: p, stretch: false });
        continue;
      }
      for (finger = 1; finger <= 4; finger++) {
        p = f - finger + 1;
        if (p >= 1 && p <= maxP) out.push({ s: s, f: f, finger: finger, p: p, stretch: false });
      }
      if (f + 1 <= maxP) out.push({ s: s, f: f, finger: 1, p: f + 1, stretch: true });   /* index reaches back */
      if (f - 4 >= 1) out.push({ s: s, f: f, finger: 4, p: f - 4, stretch: true });       /* little finger reaches up */
    }
    if (o.position != null) out = out.filter(function (c) { return c.p === o.position; });
    return out;
  }

  function local(c, o) {
    return (c.f === 0 ? o.open : 0) + (c.stretch ? o.stretch : 0) + o.height * c.p;
  }

  function move(a, b, o) {
    var d = Math.abs(a.p - b.p), cost = d ? o.shiftBase + o.shiftPerFret * d : 0;
    cost += Math.max(0, Math.abs(a.s - b.s) - 1) * o.skip;
    if (a.finger && a.finger === b.finger && (a.s !== b.s || a.f !== b.f)) cost += o.sameFinger;
    return cost;
  }

  /* notes: an array of pitches ("D4", 62) or of objects {note | midi, ...} whose other fields are kept; null or
     {rest: true} is a rest and leaves the hand where it is. Returns {notes: [...each with s, f, finger, p, string],
     cost, shifts}. Throws when a pitch cannot be played in range or under the lock. */
  function solve(notes, opts) {
    var o = merge(opts), items = [], layers = [], i, j, k;
    for (i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n == null || n.rest) { items.push({ rest: true, src: n }); continue; }
      var m = midi(typeof n === "object" ? (n.midi != null ? n.midi : n.note) : n);
      var pin = o.pins && o.pins[i];
      var cs = candidates(m, o, pin);
      if (!cs.length) throw new Error("cannot place note " + i + " (" + m + ")" + (o.position != null ? " at position " + o.position : ""));
      items.push({ midi: m, src: n, cs: cs });
      layers.push(items.length - 1);
    }
    if (!layers.length) return { notes: items.map(out), cost: 0, shifts: 0 };

    /* Viterbi over the sounding notes */
    var first = items[layers[0]], best = first.cs.map(function (c) { return local(c, o); }), back = [null];
    for (k = 1; k < layers.length; k++) {
      var prev = items[layers[k - 1]].cs, cur = items[layers[k]].cs, nb = [], bk = [];
      for (j = 0; j < cur.length; j++) {
        var lo = Infinity, arg = -1;
        for (i = 0; i < prev.length; i++) {
          var v = best[i] + move(prev[i], cur[j], o);
          if (v < lo) { lo = v; arg = i; }
        }
        nb.push(lo + local(cur[j], o));
        bk.push(arg);
      }
      best = nb; back.push(bk);
    }
    var end = 0;
    for (j = 1; j < best.length; j++) if (best[j] < best[end]) end = j;
    var total = best[end], pick = [];
    for (k = layers.length - 1; k >= 0; k--) {
      pick[k] = items[layers[k]].cs[end];
      if (k) end = back[k][end];
    }
    var shifts = 0;
    for (k = 0; k < layers.length; k++) {
      items[layers[k]].c = pick[k];
      if (k && pick[k].p !== pick[k - 1].p) shifts++;
    }
    return { notes: items.map(out), cost: Math.round(total * 100) / 100, shifts: shifts };

    function out(it) {
      var r = {}, key, src = it.src;
      if (src && typeof src === "object") for (key in src) r[key] = src[key];
      if (it.rest) { r.rest = true; return r; }
      r.midi = it.midi;
      r.s = it.c.s; r.f = it.c.f; r.finger = it.c.finger; r.p = it.c.p; r.stretch = it.c.stretch;
      r.string = stringNumber(it.c.s, o.tuning.length);
      return r;
    }
  }

  function stringNumber(s, count) { return (count || 6) - s; }

  /* The solved line as alphaTex for alphaTab: one beat per note, "fret.string.duration", bars split by "|".
     Each note may carry dur (1, 2, 4, 8, 16; default 8) and bar: true to start a new bar before it; chord: "Dm7" puts
     a chord name above that beat. */
  function toAlphaTex(solved, meta) {
    meta = meta || {};
    var head = [];
    if (meta.title) head.push("\\title \"" + meta.title.replace(/"/g, "'") + "\"");
    if (meta.tempo) head.push("\\tempo " + meta.tempo);
    head.push("\\staff {score tabs}");
    var beats = [], bars = [];
    solved.notes.forEach(function (n, i) {
      if (n.bar && i) { bars.push(beats.join(" ")); beats = []; }
      var d = n.dur || 8, fx = [];
      if (n.chord) fx.push("ch \"" + n.chord + "\"");
      var acc = !n.rest && [1, 3, 6, 8, 10].indexOf(n.midi % 12) >= 0 ? "{acc b}" : "";   /* flats, not sharps */
      var b = n.rest ? "r." + d : n.f + "." + n.string + acc + "." + d;
      if (fx.length) b += " {" + fx.join(" ") + "}";
      beats.push(b);
    });
    if (beats.length) bars.push(beats.join(" "));
    return head.join("\n") + "\n.\n" + bars.join(" |\n") + " |";
  }

  return { solve: solve, midi: midi, candidates: function (m, opts) { return candidates(midi(m), merge(opts)); },
           stringNumber: stringNumber, toAlphaTex: toAlphaTex, DEFAULTS: DEFAULTS, OPEN: OPEN };
})();

