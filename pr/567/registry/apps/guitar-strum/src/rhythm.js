/* 吉他扫弦课 / Guitar Strum: the lessons, the timeline and the judge. No DOM, no PAD, no audio, so
   tests/guitar-strum.test.mjs runs it in Node. Times are seconds on the audio clock.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Rhythm = (function () {
  "use strict";

  /* Open chords a beginner learns first, low E string first, null for a string not played. Only shapes with one to
     three fingers, so the left hand never gets in the way of what the right hand is learning (owner, 2026-12-03).
     Chops that stop the sound with the left hand need closed shapes; those lessons come later and bring their own. */
  var CHORDS = {
    Em: [40, 47, 52, 55, 59, 64],   /* 0 2 2 0 0 0 */
    G:  [43, 47, 50, 55, 59, 67],   /* 3 2 0 0 0 3 */
    C:  [null, 48, 52, 55, 60, 64], /* x 3 2 0 1 0 */
    D:  [null, null, 50, 57, 62, 66], /* x x 0 2 3 2 */
    Am: [null, 45, 52, 57, 60, 64]  /* x 0 2 2 1 0 */
  };
  function voicing(name) { return (CHORDS[name] || CHORDS.Em).filter(function (m) { return m !== null; }); }

  /* A bar of 4/4 in eighths, written as eight letters: the hand moves down on every beat and up on every "and"
     whether it hits the strings or not, so a letter's place says its direction. D down, U up, X a muted strum (a
     chuck: the palm lands as the pick crosses), "-" the hand passes without touching the strings. */
  var LESSONS = [
    { id: "eighths", zh: "八分扫弦", en: "Eighths",
      tipZh: "手腕像甩水一样上下摆，下在拍上，上在两拍中间。", tipEn: "Shake the wrist: down on the beat, up between.",
      bar: "DUDUDUDU", chords: ["Em"], bpm: 70 },
    { id: "folk", zh: "民谣扫弦", en: "Folk strum",
      tipZh: "下 下上 上下上。空着的那下手照样往下走，只是不碰弦。", tipEn: "Down, down-up, up-down-up. The hand still moves on the gaps.",
      bar: "D-DU-UDU", chords: ["Em", "Em", "G", "G"], bpm: 70 },
    { id: "chuck", zh: "闷音切音", en: "Chuck",
      tipZh: "第 2、4 拍手掌外侧砸在弦上，发出“嚓”。左手不用动。", tipEn: "On 2 and 4 the side of the palm hits the strings: chk.",
      bar: "D-XU-UXU", chords: ["Em", "Em", "G", "G"], bpm: 70 }
  ];
  function lesson(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i];
    return null;
  }

  /* every slot of `bars` bars from audio time t0: {t, slot, bar, dir, kind}, kind "strum", "mute" or "ghost" */
  function timeline(ls, bpm, t0, bars) {
    var eighth = 30 / bpm, out = [], b, s;
    for (b = 0; b < bars; b++) {
      for (s = 0; s < 8; s++) {
        var c = ls.bar.charAt(s);
        out.push({ t: t0 + (b * 8 + s) * eighth, slot: s, bar: b, dir: s % 2 ? "u" : "d",
          kind: c === "-" ? "ghost" : c === "X" ? "mute" : "strum", chord: ls.chords[b % ls.chords.length] });
      }
    }
    return out;
  }

  /* Hit windows, seconds. Wide on purpose: a phone's touch and audio add tens of ms of jitter that no calibration
     removes (decided with the owner: about +-60 ms; on time is +-45, early/late counts up to +-90). Never wider than
     45% of the gap between two slots, so one tap can never be near two notes. */
  function windows(bpm) {
    var gap = 30 / bpm;
    return { good: Math.min(0.090, gap * 0.45), perfect: Math.min(0.045, gap * 0.25) };
  }

  /* The judge of one run. notes: the timeline's strum and mute slots. tap(t, kind) takes a tap already moved by the
     calibration; it hits the nearest note of the same kind still open within the window, else it is "extra". sweep(now)
     closes notes whose window has passed as "miss". dir(i, d) records the stroke's direction once the finger moved. */
  function judge(notes, bpm) {
    var w = windows(bpm), open = notes.map(function () { return true; }), res = notes.map(function () { return null; });
    var extra = 0, wrongDir = 0;
    function tap(t, kind) {
      var best = -1, bestD = Infinity;
      for (var i = 0; i < notes.length; i++) {
        if (!open[i] || notes[i].kind !== kind) continue;
        var d = t - notes[i].t;
        if (Math.abs(d) <= w.good && Math.abs(d) < Math.abs(bestD)) { best = i; bestD = d; }
      }
      if (best < 0) { extra++; return { grade: "extra" }; }
      open[best] = false;
      var grade = Math.abs(bestD) <= w.perfect ? "perfect" : bestD < 0 ? "early" : "late";
      res[best] = { grade: grade, dt: bestD };
      return { grade: grade, dt: bestD, i: best };
    }
    function sweep(now) {
      var missed = [];
      for (var i = 0; i < notes.length; i++) {
        if (open[i] && now > notes[i].t + w.good) { open[i] = false; res[i] = { grade: "miss" }; missed.push(i); }
      }
      return missed;
    }
    function dir(i, d) {
      if (i === undefined || i < 0 || !res[i]) return;
      res[i].dir = d;
      if (d !== notes[i].dir) wrongDir++;
    }
    function summary() {
      var c = { perfect: 0, early: 0, late: 0, miss: 0 }, sum = 0, n = 0, slotMiss = [0, 0, 0, 0, 0, 0, 0, 0];
      res.forEach(function (r, i) {
        var g = r ? r.grade : "miss";
        c[g]++;
        if (r && r.dt !== undefined) { sum += r.dt; n++; }
        if (g !== "perfect") slotMiss[notes[i].slot]++;
      });
      var hits = c.perfect + c.early + c.late, total = notes.length || 1, rate = hits / total;
      var stars = 0;
      if (rate >= 0.8 && extra <= 2) stars = 1;
      if (stars && rate >= 0.9 && c.perfect / total >= 0.6) stars = 2;
      if (stars === 2 && rate >= 0.95 && extra === 0 && wrongDir === 0 && c.perfect / total >= 0.75) stars = 3;
      var worst = -1, wc = 1;
      slotMiss.forEach(function (m, s) { if (m > wc) { wc = m; worst = s; } });
      return { counts: c, extra: extra, wrongDir: wrongDir, total: notes.length, rate: rate, stars: stars,
        meanMs: n ? Math.round(sum / n * 1000) : 0, worstSlot: worst };
    }
    return { tap: tap, sweep: sweep, dir: dir, summary: summary, windows: w };
  }

  /* Calibration: taps against clicks. Each tap is paired with the nearest click; the first two are warm-up. The
     offset is the median of the rest, so one stray tap does not move it. null when fewer than four taps count. */
  function calibrate(clicks, taps) {
    var d = [];
    taps.slice(2).forEach(function (t) {
      var best = Infinity;
      clicks.forEach(function (c) { if (Math.abs(t - c) < Math.abs(best)) best = t - c; });
      if (Math.abs(best) < 0.4) d.push(best);
    });
    if (d.length < 4) return null;
    d.sort(function (a, b) { return a - b; });
    var m = d.length >> 1, med = d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2;
    var spread = d[d.length - 1] - d[0];
    return { offset: med, spread: spread };
  }

  /* How hard a stroke lands, as a player's hand does it: beat 1 strongest, beat 3 next, the other downs a little
     lighter (the up strokes are already lighter in the guitar itself). With a random source r (0-1), a demo stroke
     also drifts by up to +-6% in loudness and +-6 ms in time, so the demo does not sound like a machine; a stroke
     the player makes gets no drift, since the player's own hand already gives it. -> {vol, dt} */
  var ACCENT = [1, 0.84, 0.86, 0.84, 0.94, 0.84, 0.86, 0.84];
  function feel(slot, r) {
    var v = ACCENT[slot & 7], dt = 0;
    if (r) { v *= 0.94 + 0.12 * r(); dt = (r() - 0.5) * 0.012; }
    return { vol: v, dt: dt };
  }
  /* a small seeded random source (xorshift), so a demo sounds the same each time it is tested */
  function rand(seed) {
    var x = seed >>> 0 || 1;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }

  /* the count's text for a slot: 1 & 2 & 3 & 4 & */
  function count(slot) { return slot % 2 ? "&" : String(slot / 2 + 1); }

  return { CHORDS: CHORDS, LESSONS: LESSONS, lesson: lesson, voicing: voicing, timeline: timeline,
    windows: windows, judge: judge, calibrate: calibrate, count: count, feel: feel, rand: rand };
})();
