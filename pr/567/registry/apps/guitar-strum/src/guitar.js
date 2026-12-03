/* 吉他扫弦课 / Guitar Strum: the guitar of 和弦大全 (registry/apps/chord-book/src/guitar.js, copied as it was in
   chord-book 1.8.0), plus what a rhythm trainer needs and the chord book does not: strums placed at an exact time on
   the audio clock (strumAt), the down and the up stroke in their own string order, a muted strum (a chuck), and a soft
   click for the count (click). Everything above `return` that the chord book has is unchanged.
   The chord book's notes follow.

   和弦大全 / Chords: a plucked guitar for strumming a voicing. Each note is a physically modelled string rendered once
   into a 2.5 s buffer and kept: a pluck sets a tuned delay loop going, the loop loses its highs faster than its lows,
   and what the string drives (an acoustic body, or a pickup and an amp) colours it. The last 75 ms fade with a raised
   cosine, so the buffer neither clicks in nor cuts off. Three voices (1.6.1, rebuilt as three instruments in 1.6.5):
   Steel, Nylon and Electric clean, one parameter set each in TONES below. The app's own AudioContext, made on the
   first tap; PAD.music has three tonal voices and a chord needs six, so it is only the fallback when no
   AudioContext can be made. It does not follow the runtime's volume, so it stays quiet and has its own switch
   (off, small, middle).
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Guitar = (function () {
  "use strict";
  var ctx = null, master = null, cache = {}, playing = [], level = 3, fellBack = false;
  /* Six strings at 0.08 each through a master of 0.55 at Middle: 6 * 0.08 * 0.55 = 0.264, under the 0.3 peak the
     old six at 0.09 x 0.6 could reach. Low is 0.30 (0.144), Off is 0. The pick transient is inside the normalised
     buffer, so it costs no extra headroom. */
  var LEVELS = [0, 0.30, 0.55, 1.0];
  /* Strum adds Loud (1.0, 6 * 0.08 = 0.48 at the peak, still clear of clipping) and plays at it: a practice app is
     heard over a real guitar in the room, and the owner found Middle too quiet on an iPhone at full volume
     (2026-12-03). The chord book keeps its three levels. */
  var NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
  /* The three guitars (1.6.5, docs/design/chord-book.md 19): one physical recipe, three instruments. A string is a
     Karplus-Strong loop tuned exactly (a one-pole loss filter plus a first-order allpass for the fraction of a sample),
     so the buffer plays at rate 1. What makes the instruments differ is what a real one differs in:
     - how the string is set going (pluck): a pick is a short, bright burst; a finger is a soft, round push. Where it is
       plucked (`at`, a fraction of the string) cuts a comb of harmonics: near the bridge is thin and bright, further
       in is round and hollow;
     - how long it rings, low and high (`t60` at 110 Hz, `hi` at 4 kHz, in seconds): steel rings long and keeps its
       highs (the metallic shimmer), nylon's highs are gone within a fraction of a second, an electric's solid body
       sustains longest;
     - a second, slightly detuned copy of the string (`twin`, `cents`): a real string moves in two planes that tune a
       hair apart, which gives steel its slow shimmer;
     - what turns the string into sound: an acoustic's hollow body (`body`: air and top resonances as peaking filters),
       an electric's magnetic pickup (`pickup`, where it sits under the string, and its resonance near 3 kHz) through a
       lightly driven amp and a speaker cabinet that rolls off the top (`drive`, `cab`).
     `gain` evens out the voices' loudness after each buffer is normalised to a peak of 1; `gap` scales a strum (a
     thumb brushes slower than a pick), never an arpeggio or single notes. */
  var TONES = [
    { /* Steel: a dreadnought strummed with a pick */
      exc: 7000, at: 0.13, attack: 0.0004, pick: 0.10, pickHz: 4500,
      t60: 9, hi: 1.3, twin: 0.35, cents: 0.9,
      body: [[98, 4, 5], [205, 3, 3.5], [3200, 0.9, 3]], lowpass: 0,
      pickup: 0, drive: 0, cab: 0, gain: 1.0, gap: 1.0 },
    { /* Nylon: a classical guitar played with the fingers */
      exc: 1700, at: 0.22, attack: 0.006, pick: 0, pickHz: 0,
      t60: 5, hi: 0.22, twin: 0.15, cents: 0.4,
      body: [[92, 3.5, 6], [190, 2.5, 5], [420, 1.5, 2]], lowpass: 3600,
      pickup: 0, drive: 0, cab: 0, gain: 0.8, gap: 1.7 },
    { /* Electric clean: a solid body, the neck-side pickup, a clean amp just at the edge of breaking up */
      exc: 5000, at: 0.12, attack: 0.0008, pick: 0.05, pickHz: 3500,
      t60: 14, hi: 2.2, twin: 0, cents: 0,
      body: [], lowpass: 0,
      pickup: { at: 0.21, hz: 2900, q: 2.2 }, drive: 2.2, cab: 5200, gain: 0.5, gap: 0.8 }
  ];
  var toneId = 0;

  function rng(seed) {
    var x = seed >>> 0 || 1;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }
  function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* a suspended context (the page hidden, a phone call, another app taking the audio) or Safari's "interrupted"
     wakes on resume; anything else, or a context that cannot be made, is handed to the caller as no context */
  function wake() {
    if (!ctx) return false;
    if (ctx.state === "closed") return false;
    if (ctx.state === "suspended" || ctx.state === "interrupted") {
      if (!ctx.resume) return false;
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) { return false; }
    }
    return true;
  }
  function ensure() {
    if (ctx) return wake() ? ctx : null;
    var AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = LEVELS[level];
      master.connect(ctx.destination);
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
      ctx = null; master = null;
      return null;
    }
    return wake() ? ctx : null;
  }

  /* an RBJ-cookbook biquad run in place: "peak" (gain in dB), "lp" or "hp" */
  function biquad(x, type, f0, q, db, sr) {
    var w = 2 * Math.PI * Math.min(f0, sr * 0.45) / sr, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
    var b0, b1, b2, a0, a1, a2, A;
    if (type === "peak") {
      A = Math.pow(10, db / 40);
      b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A;
    } else if (type === "lp") {
      b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al;
    } else {
      b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < x.length; i++) {
      var y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
  }

  /* one string, added into out: the excitation exc (one period long) circulates through a loop of exactly sr / f
     samples. The loss filter is a one-pole lowpass whose gain gives the low partials t60 seconds and whose pole gives
     4 kHz `hi` seconds, so a high note and a low note lose their highs at the same speed per second, as a real string
     does (a plain Karplus-Strong average dulls high notes far faster than low ones). */
  function string(out, exc, f, sr, t60, hi, level) {
    var D = sr / f, g0 = Math.pow(10, -3 / (f * t60)), gh = Math.pow(10, -3 / (f * hi)), r = Math.min(0.999, gh / g0);
    var c = Math.cos(2 * Math.PI * Math.min(4000, sr * 0.4) / sr);
    var B = (1 - r * r * c) / (1 - r * r), a = B - Math.sqrt(Math.max(0, B * B - 1));
    var w0 = 2 * Math.PI * f / sr;
    var dLp = Math.atan2(a * Math.sin(w0), 1 - a * Math.cos(w0)) / w0;   /* the loss filter's delay at the fundamental */
    var N = Math.max(2, Math.floor(D - dLp - 0.1)), frac = D - dLp - N, C = (1 - frac) / (1 + frac);
    var line = new Float64Array(N), k = 0, lp = 0, ax = 0, ay = 0, i, len = out.length;
    for (i = 0; i < N; i++) line[i] = exc[i % exc.length];
    for (i = 0; i < len; i++) {
      var v = line[k];
      out[i] += level * v;
      var ap = C * v + ax - C * ay;
      ax = v; ay = ap;
      lp = g0 * (1 - a) * ap + a * lp;
      line[k] = lp;
      k = k + 1 === N ? 0 : k + 1;
    }
  }

  /* one note in the current voice, 2.5 s, faded over its last 75 ms and normalised to a peak of 1 after the fade.
     The tone's parameter set is read once; the cache key holds it so a change never reuses a buffer from the old voice */
  function bufferFor(midi) {
    var key = toneId + ":" + midi;
    if (cache[key]) return cache[key];
    var p = TONES[toneId];
    var sr = ctx.sampleRate, f = freq(midi), P = Math.max(2, Math.round(sr / f));
    var len = Math.floor(sr * 2.5), out = new Float32Array(len), r = rng(0x7a3f19c5 ^ (midi * 2654435761) ^ (toneId * 40503));
    var i, j;
    /* the pluck: noise for one period, softened by two one-pole lowpasses (a pick barely, a finger a lot), with the
       comb of the pluck point taken out and the offset removed so the string does not drift */
    var exc = new Float64Array(P), a = 1 - Math.exp(-2 * Math.PI * p.exc / sr), l1 = 0, l2 = 0, mean = 0;
    for (i = 0; i < P; i++) { l1 += a * (r() * 2 - 1 - l1); l2 += a * (l1 - l2); exc[i] = l2; }
    var at = Math.max(1, Math.round(p.at * P)), comb = new Float64Array(P);
    for (i = 0; i < P; i++) { comb[i] = exc[i] - exc[(i - at + P) % P]; mean += comb[i]; }
    mean /= P;
    for (i = 0; i < P; i++) comb[i] -= mean;
    var sig = new Float64Array(len);
    string(sig, comb, f, sr, p.t60 * Math.pow(110 / f, 0.35), p.hi, 1);
    /* the string's second plane: a hair sharp, a little shorter, quieter */
    if (p.twin) string(sig, comb, f * Math.pow(2, p.cents / 1200), sr, p.t60 * 0.7 * Math.pow(110 / f, 0.35), p.hi * 0.8, p.twin);
    /* the attack: a finger's flesh takes a few ms to let go; a pick lets go at once */
    var rise = Math.max(1, Math.floor(sr * p.attack));
    for (i = 0; i < rise && i < len; i++) sig[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / rise);
    /* the pick's tick on the string, 3 ms of high-passed noise, before the body so the body answers it too */
    if (p.pick) {
      var pk = Math.floor(sr * 0.003), pa = 1 - Math.exp(-2 * Math.PI * p.pickHz / sr), plp = 0, peak0 = 0;
      for (i = 0; i < len; i++) peak0 = Math.max(peak0, Math.abs(sig[i]));
      for (i = 0; i < pk; i++) {
        var pn = r() * 2 - 1;
        plp += pa * (pn - plp);
        sig[i] += p.pick * peak0 * (pn - plp) * (1 - i / pk);
      }
    }
    /* an electric's pickup hears the string at one point (another comb) and rings near 3 kHz with the cable */
    if (p.pickup) {
      var d = Math.max(1, Math.round(p.pickup.at * sr / f)), pu = new Float64Array(len);
      for (i = 0; i < len; i++) pu[i] = sig[i] - (i >= d ? sig[i - d] : 0);
      sig = pu;
      biquad(sig, "lp", p.pickup.hz, p.pickup.q, 0, sr);
    }
    /* an acoustic's body: air and top resonances; nylon's cedar top and slack strings give little above 3 kHz */
    for (j = 0; j < p.body.length; j++) biquad(sig, "peak", p.body[j][0], p.body[j][1], p.body[j][2], sr);
    if (p.lowpass) biquad(sig, "lp", p.lowpass, 0.7, 0, sr);
    biquad(sig, "hp", 70, 0.7, 0, sr);
    /* the amp: a soft clip on the normalised signal (louder strings flatten a little, the sustain evens out), then a
       speaker cabinet's roll-off */
    if (p.drive) {
      var pd = 0, td = Math.tanh(p.drive);
      for (i = 0; i < len; i++) pd = Math.max(pd, Math.abs(sig[i]));
      if (pd > 0) for (i = 0; i < len; i++) sig[i] = Math.tanh(p.drive * sig[i] / pd) / td;
      biquad(sig, "lp", p.cab, 0.8, 0, sr);
      biquad(sig, "lp", p.cab * 1.4, 0.6, 0, sr);
    }
    /* a raised-cosine fade over the last 75 ms: 1 at the start of the fade, 0 at the end; the peak is taken after it */
    var fade = Math.min(len, Math.floor(sr * 0.075));
    for (i = 0; i < fade; i++) sig[len - fade + i] *= 0.5 * (1 + Math.cos(Math.PI * i / fade));
    var peak = 0;
    for (i = 0; i < len; i++) peak = Math.max(peak, Math.abs(sig[i]));
    if (peak > 0) for (i = 0; i < len; i++) out[i] = sig[i] / peak;
    var buf = ctx.createBuffer(1, len, sr);
    buf.getChannelData(0).set(out);
    cache[key] = { buf: buf, gain: p.gain };
    return cache[key];
  }

  /* no AudioContext to be had: PAD.music's pulse plays one short, quiet arpeggio of the same notes, so a tap still
     answers. It is the design's fallback voice, not the guitar; the runtime may have no music either. */
  function fallback(notes) {
    if (typeof PAD === "undefined" || !PAD || !PAD.music || !PAD.music.play) return false;
    var text = "@2 v5 l8", k;
    for (k = 0; k < notes.length && k < 8; k++) {
      var m = notes[k];
      if (m < 12 || m > 107) continue;
      text += " o" + (Math.floor(m / 12) - 1) + " " + NAMES[m % 12];
    }
    if (text === "@2 v5 l8") return false;
    try {
      PAD.music.play({ bpm: 300, p1: text }, { loop: false });
      fellBack = true;
      return true;
    } catch (e) { return false; }
  }

  function hush(list) {
    var t = ctx.currentTime;
    list.forEach(function (p) {
      try { p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, 0.02); p.src.stop(t + 0.1); } catch (e) {}
    });
  }
  function stop() {
    if (fellBack) {
      fellBack = false;
      try { if (typeof PAD !== "undefined" && PAD && PAD.music && PAD.music.stop) PAD.music.stop(); } catch (e) {}
    }
    if (!ctx) return;
    hush(playing);
    playing = [];
  }

  /* notes: midi numbers, low string first; gap: seconds between strings (0.012 for a strum, 0.18 for an arpeggio).
     ring: leave what is sounding alone (single tones tapped one after another ring together, so an interval is heard
     both ways); at most 8 notes ring, the oldest go first */
  function play(notes, gap, ring) {
    if (!level || !notes.length) return false;
    if (!ensure()) {
      if (!ring) stop();
      return fallback(notes);
    }
    if (!ring) stop();
    else if (playing.length + notes.length > 8) hush(playing.splice(0, playing.length + notes.length - 8));
    /* a strum (a gap under 50 ms) takes the voice's hand: a thumb brushes slower than a pick; an arpeggio keeps its gap */
    var t0 = ctx.currentTime + 0.02, step = gap < 0.05 ? gap * TONES[toneId].gap : gap;
    notes.forEach(function (m, k) {
      var b = bufferFor(m), src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b.buf;
      g.gain.value = 0.08 * b.gain;
      src.connect(g);
      g.connect(master);
      src.start(t0 + k * step);
      playing.push({ src: src, g: g });
    });
    return true;
  }

  function setLevel(n) {
    level = Math.max(0, Math.min(LEVELS.length - 1, n | 0));
    if (master) master.gain.value = LEVELS[level];
    if (!level) stop();
  }
  /* a new voice drops the buffers made for the old one and hushes what is still ringing, so no string carries on
     in the old tone; the same voice again is no work */
  function setTone(n) {
    n = Math.max(0, Math.min(2, n | 0));
    if (n === toneId) return;
    toneId = n;
    cache = {};
    stop();
  }
  /* a hidden page goes quiet and lets the phone's audio go (the fallback's music too) */
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    stop();
    if (ctx && ctx.suspend) ctx.suspend();
  });

  /* ---- added for the rhythm trainer ---- */

  /* a muted strum's "chk": 45 ms of noise through a bandpass round 1.8 kHz, the palm on the strings. Made once. */
  var chk = null;
  function chkBuffer() {
    if (chk) return chk;
    var sr = ctx.sampleRate, len = Math.floor(sr * 0.045), b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    var r = rng(0x51ed27), x = new Float64Array(len), i, peak = 0;
    for (i = 0; i < len; i++) x[i] = (r() * 2 - 1) * Math.exp(-i / (sr * 0.012));
    biquad(x, "peak", 1800, 1.2, 9, sr);
    biquad(x, "lp", 3500, 0.7, 0, sr);
    biquad(x, "hp", 300, 0.7, 0, sr);
    for (i = 0; i < len; i++) peak = Math.max(peak, Math.abs(x[i]));
    for (i = 0; i < len; i++) d[i] = peak ? x[i] / peak : 0;
    chk = b;
    return b;
  }

  /* one stroke at audio time `when` (null: now). notes: midi numbers, low string first. dir "d" sounds the strings low
     to high, "u" the top four high to low (an up stroke rarely reaches the bass strings). mute: the palm lands as the
     pick crosses, so each string sounds for a few ms only and the chk is heard. A new stroke damps what still rings, as
     the pick and the palm do on a real guitar. vol: 0-1 on top of the switch's level (a demo plays a little softer). */
  function strumAt(notes, when, dir, mute, vol) {
    if (!level || !notes.length || !ensure()) return false;
    var t0 = when === null || when === undefined ? ctx.currentTime + 0.005 : Math.max(when, ctx.currentTime);
    var list = dir === "u" ? notes.slice(-4).reverse() : notes.slice();
    /* an up stroke is lighter and quicker than a down stroke: the pick meets the thin strings first, catches three or
       four of them and rarely digs in (sample libraries record the two strokes apart for this reason) */
    var up = dir === "u", step = 0.011 * TONES[toneId].gap * (up ? 0.8 : 1), v = (vol === undefined ? 1 : vol) * (up ? 0.7 : 1);
    /* damp what rings, just before this stroke's first string */
    playing.forEach(function (p) {
      try { p.g.gain.cancelScheduledValues(t0); p.g.gain.setTargetAtTime(0, t0, mute ? 0.008 : 0.03); p.src.stop(t0 + 0.3); } catch (e) {}
    });
    playing = [];
    list.forEach(function (m, k) {
      var b = bufferFor(m), src = ctx.createBufferSource(), g = ctx.createGain(), t = t0 + k * step;
      src.buffer = b.buf;
      g.gain.setValueAtTime(0.08 * b.gain * v * (mute ? 0.5 : 1), t);
      if (mute) g.gain.setTargetAtTime(0, t + 0.006, 0.006);
      src.connect(g);
      g.connect(master);
      src.start(t);
      /* stop() only after start(): before it, Safari and Chromium throw InvalidStateError (0.1.3) */
      if (mute) src.stop(t + 0.08);
      if (!mute) playing.push({ src: src, g: g });
    });
    if (mute) {
      var n = ctx.createBufferSource(), ng = ctx.createGain();
      n.buffer = chkBuffer();
      ng.gain.value = 0.32 * v;
      n.connect(ng);
      ng.connect(master);
      n.start(t0);
    }
    return true;
  }

  /* the count: a soft wooden tick, a sine dropping a few semitones in 25 ms with a 40 ms decay (no square wave:
     docs/decisions.md section 84). The first beat of a bar is a fifth higher. */
  function click(when, accent, vol) {
    if (!level || !ensure()) return false;
    var t = Math.max(when, ctx.currentTime), o = ctx.createOscillator(), g = ctx.createGain(), f = accent ? 1320 : 880;
    o.type = "sine";
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.025);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((accent ? 0.5 : 0.32) * (vol === undefined ? 1 : vol), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.08);
    return true;
  }

  /* the audio clock, or null with no context; start() makes the context (call it from a tap) */
  function now() { return ctx ? ctx.currentTime : null; }
  function start() { return !!ensure(); }
  /* what the phone says sits between the clock and the speaker, in seconds (0 when it does not say) */
  function latency() {
    if (!ctx) return { out: 0, base: 0 };
    return { out: ctx.outputLatency || 0, base: ctx.baseLatency || 0 };
  }

  /* After the microphone: an AudioContext that played while the mic was on keeps iOS on the phone-call route (the
     earpiece, quiet, the silent switch ignored) even once the mic is off (docs/decisions.md, 0.24.3: the runtime does
     the same for its own). So the app drops its context when the mic stops; the next tap's start() makes a new one
     on the normal route. The strings are rendered again for it. */
  function reset() {
    stop();
    try { if (ctx && ctx.close) { var p = ctx.close(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
    ctx = null; master = null; cache = {}; playing = [];
  }

  return { strumAt: strumAt, click: click, now: now, start: start, latency: latency, reset: reset,
    play: play, stop: stop, setLevel: setLevel, level: function () { return level; },
    setTone: setTone, tone: function () { return toneId; } };
})();
