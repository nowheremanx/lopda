/* 和弦大全 / Chords: the metronome of a progression's practice page (1.9.0, docs/design/chord-book.md 22).
   Two parts, both without the DOM, so the tests run them in node with a fake clock:
   - where a beat falls: a bar of count-in, then the card's chords for their bars, four beats a bar, looping (`at`);
   - the runner: each click is put on the audio clock about 0.12 s ahead, so a busy page or a slow timer never moves
     a beat; only the screen follows the timer, and it is told each beat as its time comes (`Runner`).
   The tempo list is the old Maelzel scale a mechanical metronome is marked with (40 to 160), so - and + step the
   way a real one's weight does. MIT License. Copyright (c) 2026 Haowei Wu. */
var Metro = (function () {
  "use strict";
  var TEMPI = [40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 63, 66, 69, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108,
    112, 116, 120, 126, 132, 138, 144, 152, 160];
  var DEFAULT = 72, BEATS = 4, COUNT = 4;
  var AHEAD = 0.12, TICK = 25, LEAD = 0.1;

  function valid(bpm) { return TEMPI.indexOf(bpm) >= 0; }
  /* the next mark up (d > 0) or down; a tempo off the list (none is stored, but be safe) goes to the nearest mark */
  function step(bpm, d) {
    var i = TEMPI.indexOf(bpm);
    if (i < 0) { i = 0; while (i < TEMPI.length - 1 && TEMPI[i] < bpm) i++; return TEMPI[i]; }
    return TEMPI[Math.max(0, Math.min(TEMPI.length - 1, i + (d > 0 ? 1 : -1)))];
  }
  /* beat n from the first count-in click: {count, beat (0-3), chord, next, lap (from 1)}. bars[i] is how many bars
     the card's chord i holds (1 when missing). During the count-in chord is -1 and next is the first chord. */
  function at(n, bars) {
    var len = bars.length, total = 0, i;
    for (i = 0; i < len; i++) total += (bars[i] || 1) * BEATS;
    if (n < COUNT) return { count: true, beat: n, chord: -1, next: 0, lap: 0 };
    var m = n - COUNT, r = m % total, lap = Math.floor(m / total) + 1, acc = 0;
    for (i = 0; i < len; i++) {
      acc += (bars[i] || 1) * BEATS;
      if (r < acc) break;
    }
    return { count: false, beat: r % BEATS, chord: i, next: (i + 1) % len, lap: lap };
  }

  /* o: now() in seconds, click(time, accent) puts one click on that clock (or does nothing when silent), bpm() the
     tempo now (a change takes effect from the next beat), onBeat(n) when beat n's time has come, and the timer pair
     (setTimeout / clearTimeout, injectable for tests). */
  function Runner(o) {
    var timer = 0, last = 0, n = 0, queue = [], on = false;
    var set = o.setTimeout || setTimeout, clear = o.clearTimeout || clearTimeout;
    /* each beat's time is the last one's plus the tempo read now, so - or + is heard from the very next click */
    function tick() {
      var now = o.now(), t;
      /* a timer that came very late (a busy or throttled page) must not fire a burst of beats that are already past:
         the next beat goes 20 ms from now and the count carries on */
      if (last + 60 / o.bpm() < now) last = now + 0.02 - 60 / o.bpm();
      while ((t = last + 60 / o.bpm()) < now + AHEAD) {
        o.click(t, n % BEATS === 0);
        queue.push({ n: n, t: t });
        last = t;
        n++;
      }
      var shown = -1;
      while (queue.length && queue[0].t <= now) shown = queue.shift().n;
      if (shown >= 0) o.onBeat(shown);
      if (on) timer = set(tick, TICK);
    }
    return {
      start: function () {
        clear(timer);
        on = true; n = 0; queue = [];
        last = o.now() + LEAD - 60 / o.bpm();   /* so the first beat falls LEAD seconds from now */
        tick();
      },
      stop: function () { on = false; clear(timer); timer = 0; queue = []; },
      running: function () { return on; }
    };
  }

  return { TEMPI: TEMPI, DEFAULT: DEFAULT, BEATS: BEATS, COUNT: COUNT, valid: valid, step: step, at: at, Runner: Runner };
})();
