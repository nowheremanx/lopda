/* 节拍器 / Beat Grid: the beat grid's rules, with no DOM and no audio.
   A bar is `beats` beats; each beat splits into its own number of cells (1-8) at the same tempo, so one beat can be
   eighths while the next is triplets. Cell 0 of a beat is the beat itself and follows the accent: 0 strong, 1 normal,
   2 weak, 3 silent. Cells after it are on or off on their own.
   schedule() is the whole time table: the app asks it for the events in a small window on the audio clock, and it
   crosses bar boundaries for the caller, so the pump never has to know where a bar ends.
   docs/design/metronome.md. */
var Beat = (function () {
  "use strict";
  var MIN_BPM = 30, MAX_BPM = 300, MAX_BEATS = 7, MAX_CELLS = 8;

  function clamp(n, lo, hi) { return n < lo ? lo : n > hi ? hi : n; }

  function cellBeat(acc, cells) {
    var sub = [];
    for (var i = 0; i < cells; i++) sub.push(true);
    return { acc: acc, sub: sub };
  }
  /* a preset's plain shape: first beat strong, the rest normal, every beat the same cells */
  function uniform(n, cells, silent) {
    var beats = [], i;
    n = Math.round(Number(n));
    n = clamp(isFinite(n) ? n : 4, 1, MAX_BEATS);
    for (i = 0; i < n; i++) beats.push(cellBeat(silent ? 3 : (i === 0 ? 0 : 1), cells));
    return beats;
  }
  var DEFAULT = { v: 1, bpm: 90, beats: [cellBeat(0, 2), cellBeat(1, 2), cellBeat(1, 2), cellBeat(1, 2)] };

  var PRESETS = [
    { id: "quarters", zh: "四分", en: "Quarters",
      make: function (n) { return uniform(n, 1, false); } },
    { id: "eighths", zh: "八分", en: "Eighths",
      make: function (n) { return uniform(n, 2, false); } },
    { id: "triplets", zh: "三连音", en: "Triplets",
      make: function (n) { return uniform(n, 3, false); } },
    { id: "sixteenths", zh: "十六分", en: "Sixteenths",
      make: function (n) { return uniform(n, 4, false); } },
    { id: "sextuplets", zh: "六连音", en: "Sextuplets",
      make: function (n) { return uniform(n, 6, false); } },
    { id: "quintuplets", zh: "五连音", en: "Quintuplets",
      make: function (n) { return uniform(n, 5, false); } },
    { id: "offbeat-eighths", zh: "反拍八分", en: "Off-beat eighths",
      make: function (n) { return uniform(n, 2, true); } },
    { id: "syncopation", zh: "切分", en: "Syncopation",
      /* four beats of eighths; beats 2 and 3 (the middle ones) start silent */
      make: function () { return [cellBeat(0, 2), cellBeat(3, 2), cellBeat(3, 2), cellBeat(1, 2)]; } },
    { id: "shuffle", zh: "Shuffle", en: "Shuffle",
      /* triplets with the middle cell off: long-short, long-short */
      make: function (n) {
        var beats = uniform(n, 3, false);
        for (var i = 0; i < beats.length; i++) beats[i].sub[1] = false;
        return beats;
      } },
    { id: "waltz", zh: "华尔兹 3/4", en: "Waltz 3/4",
      make: function () { return [cellBeat(0, 1), cellBeat(2, 1), cellBeat(2, 1)]; } },
    { id: "six-eight", zh: "6/8", en: "6/8",
      make: function () { return [cellBeat(0, 3), cellBeat(1, 3)]; } },
    { id: "offbeat-sixteenths", zh: "十六分反拍", en: "Off-beat 16ths",
      /* the beat and the middle of each sixteenth are silent: only "e" and "a" sound */
      make: function (n) {
        var beats = uniform(n, 4, true), i;
        for (i = 0; i < beats.length; i++) beats[i].sub[2] = false;
        return beats;
      } }
  ];

  /* a save is either usable or not: unknown versions and wrong shapes are null, numbers that are merely out of
     range are clamped, and long cell lists lose their tail rather than the whole save */
  function fix(save) {
    if (!save || typeof save !== "object" || Array.isArray(save)) return null;
    if (save.v !== 1) return null;
    if (typeof save.bpm !== "number" || !isFinite(save.bpm)) return null;
    if (!Array.isArray(save.beats) || save.beats.length < 1) return null;
    var beats = [], n = Math.min(MAX_BEATS, save.beats.length), i, j;
    for (i = 0; i < n; i++) {
      var b = save.beats[i];
      if (!b || typeof b !== "object" || Array.isArray(b)) return null;
      if (typeof b.acc !== "number" || !isFinite(b.acc)) return null;
      if (!Array.isArray(b.sub) || b.sub.length < 1) return null;
      var sub = [], nc = Math.min(MAX_CELLS, b.sub.length);
      for (j = 0; j < nc; j++) {
        if (typeof b.sub[j] !== "boolean") return null;
        sub.push(b.sub[j]);
      }
      beats.push({ acc: clamp(Math.round(b.acc), 0, 3), sub: sub });
    }
    return { v: 1, bpm: clamp(Math.round(save.bpm), MIN_BPM, MAX_BPM), beats: beats };
  }

  function barLen(state) { return state.beats.length * 60 / state.bpm; }

  /* the sounding events in [t0, t1), for bars starting at `from`. Events on a bar boundary belong to the later bar;
     the loop moves on until the next bar starts after t1, so one call can cover a window of any length. */
  function schedule(state, from, t0, t1) {
    var out = [], beatLen = 60 / state.bpm, len = barLen(state);
    if (!(t1 > t0) || !(beatLen > 0) || !isFinite(len) || !(len > 0)) return out;
    var k = Math.floor((t0 - from) / len);
    if (!isFinite(k) || k < 0) k = 0;
    /* a floating point gap at a boundary must not lose the bar that contains t0 */
    while (from + k * len + len <= t0) k++;
    var guard = 0;
    while (from + k * len < t1 && guard++ < 10000) {
      var bar = from + k * len, b, c;
      for (b = 0; b < state.beats.length; b++) {
        var bt = state.beats[b], n = bt.sub.length;
        var start = bar + b * beatLen, step = beatLen / n;
        for (c = 0; c < n; c++) {
          var t = start + c * step, kind;
          if (t < t0 || t >= t1) continue;
          if (c === 0) {
            if (bt.acc === 3) continue;
            kind = bt.acc === 0 ? "strong" : bt.acc === 1 ? "normal" : "weak";
          } else {
            if (!bt.sub[c]) continue;
            kind = "sub";
          }
          out.push({ t: t, beat: b, cell: c, kind: kind });
        }
      }
      k++;
    }
    return out;
  }

  /* the last up to 5 taps whose neighbours are less than 2 s apart, as a rounded tempo; one tap is not a tempo */
  function tapTempo(times) {
    if (!Array.isArray(times)) return null;
    var t = [], i;
    for (i = 0; i < times.length; i++) if (typeof times[i] === "number" && isFinite(times[i])) t.push(times[i]);
    if (t.length < 2) return null;
    var end = t.length - 1, start = end;
    while (start > 0 && end - start < 4 && t[start] - t[start - 1] < 2000) start--;
    var n = end - start + 1;
    if (n < 2) return null;
    var gap = (t[end] - t[start]) / (n - 1);
    if (!(gap > 0)) return null;
    return clamp(Math.round(60000 / gap), MIN_BPM, MAX_BPM);
  }

  return { DEFAULT: DEFAULT, PRESETS: PRESETS, MIN_BPM: MIN_BPM, MAX_BPM: MAX_BPM,
    MAX_BEATS: MAX_BEATS, MAX_CELLS: MAX_CELLS,
    fix: fix, barLen: barLen, schedule: schedule, tapTempo: tapTempo };
})();
