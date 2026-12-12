/* 爵士乐句 / Jazz Lines: an exercise made playable. The solo is fingered by Line (the whole phrase at once), the
   comping voicings come from Chords and are chosen so the hand moves as little as possible from bar to bar, and the
   bass plays the root and the fifth. Everything is timed in beats; the app turns beats into seconds.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Band = (function () {
  "use strict";
  var BEATS = { 1: 4, 2: 2, 4: 1, 8: 0.5, 16: 0.25 };

  /* one voicing per bar from the family, no open strings; Viterbi on the distance between positions */
  function comp(chords, fam) {
    var lists = chords.map(function (name) {
      var all = Chords.jazzVoicings(Chords.parse(name)).filter(function (v) {
        return v.fam === fam && v.frets.every(function (f) { return f !== 0; });
      });
      return all.length ? all : Chords.voicings(Chords.parse(name)).slice(0, 1);
    });
    var best = lists[0].map(function (v) { return v.pos * 0.05; }), back = [null], k, i, j;
    for (k = 1; k < lists.length; k++) {
      var nb = [], bk = [];
      for (j = 0; j < lists[k].length; j++) {
        var lo = Infinity, arg = 0;
        for (i = 0; i < lists[k - 1].length; i++) {
          var c = best[i] + Math.abs(lists[k - 1][i].pos - lists[k][j].pos);
          if (c < lo) { lo = c; arg = i; }
        }
        nb.push(lo + lists[k][j].pos * 0.05); bk.push(arg);
      }
      best = nb; back.push(bk);
    }
    var end = 0, out = [];
    for (j = 1; j < best.length; j++) if (best[j] < best[end]) end = j;
    for (k = lists.length - 1; k >= 0; k--) { out[k] = lists[k][end]; if (k) end = back[k][end]; }
    return out;
  }

  /* ex -> {notes: [{beat, len, midi?, rest?, s, f, finger, string, bar}], bars: [{chord, voicing, bass: [midi, midi]}],
     beats} */
  function make(ex) {
    var flat = [], beat = 0;
    ex.bars.forEach(function (bar, b) {
      bar.solo.forEach(function (n) {
        var len = BEATS[n.dur] * (n.dot ? 1.5 : 1);
        flat.push(n.rest ? { rest: true, dur: n.dur, beat: beat, len: len, bar: b }
                         : { note: n.note, dur: n.dur, beat: beat, len: len, bar: b });
        beat += len;
      });
    });
    var line = Line.solve(flat);
    var voicings = comp(ex.bars.map(function (b) { return b.chord; }), ex.comp || "shell");
    var bars = ex.bars.map(function (bar, b) {
      var c = Chords.parse(bar.chord), root = 28 + ((c.root - 4 + 12) % 12);
      return { chord: bar.chord, voicing: voicings[b], bass: [root, root + 7] };
    });
    return { notes: line.notes, bars: bars, beats: beat, shifts: line.shifts };
  }

  return { make: make, comp: comp };
})();
