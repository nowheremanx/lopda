/* 和弦大全 / Chords: a plucked guitar for strumming a voicing. The same Karplus-Strong string as the four-track's
   guitar (runtime/studio-synth.js guitarFor): a short burst of soft noise fed round a delay line that loses a little
   each pass, rendered once per note and kept. A 3 ms high-frequency pick rides on the start and the last 75 ms fade
   with a raised cosine, so the 2.5 s buffer neither clicks in nor cuts off. Three voices (1.6.1): Steel, Nylon and
   Electric clean, one parameter set each; Steel is exactly the 1.5.1 sound. The app's own AudioContext, made on the
   first tap; PAD.music has three tonal voices and a chord needs six, so it is only the fallback when no
   AudioContext can be made. It does not follow the runtime's volume, so it stays quiet and has its own switch
   (off, small, middle).
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Guitar = (function () {
  "use strict";
  var ctx = null, master = null, cache = {}, playing = [], level = 2, fellBack = false;
  /* Six strings at 0.08 each through a master of 0.55 at Middle: 6 * 0.08 * 0.55 = 0.264, under the 0.3 peak the
     old six at 0.09 x 0.6 could reach. Low is 0.30 (0.144), Off is 0. The pick transient is inside the normalised
     buffer, so it costs no extra headroom. */
  var LEVELS = [0, 0.30, 0.55];
  var NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
  /* hp: excitation lowpass cutoff; mix / raw: lowpassed body and raw noise; damp: delay-line decay; loop: the
     two-tap weight of the delay line (0.5 is the 1.5.1 sound; other weights shift the edge slightly); pick: pick
     level; pickHz: pick high-pass cutoff. Steel is exactly the 1.5.1 values, including 0.7 and 0.3 as written.
     Nylon's darkness/short decay and Electric's brightness/long decay come mainly from hp, mix/raw, pick and damp;
     loop only shades the edge (1.6.3). */
  var TONES = [
    { hp: 3000, mix: 0.70, raw: 0.30, damp: 0.996, loop: 0.5, pick: 0.09,  pickHz: 5000 },  // Steel
    { hp: 900,  mix: 0.94, raw: 0.06, damp: 0.988, loop: 0.2, pick: 0.012, pickHz: 2000 },  // Nylon
    { hp: 4500, mix: 0.60, raw: 0.40, damp: 0.999, loop: 0.8, pick: 0.04,  pickHz: 6500 }   // Electric clean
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

  /* one string's sound, 2.5 s, normalised after the fade; the delay line is a whole number of samples and the
     playback rate tunes it. The tone's parameter set is read once; the cache key holds it so a change never reuses
     a buffer from the old voice */
  function bufferFor(midi) {
    var key = toneId + ":" + midi;
    if (cache[key]) return cache[key];
    var p = TONES[toneId];
    var sr = ctx.sampleRate, f = freq(midi), N = Math.max(2, Math.floor(sr / f));
    var len = Math.floor(sr * 2.5), out = new Float32Array(len), r = rng(0x7a3f19c5 ^ (midi * 2654435761));
    var a = 1 - Math.exp(-2 * Math.PI * p.hp / sr), lp = 0, i;
    for (i = 0; i < N && i < len; i++) {
      var n = r() * 2 - 1;
      lp += a * (n - lp);
      out[i] = p.mix * lp + p.raw * n;
    }
    /* the delay line's two-tap weight: Steel's 0.5 is written as the original `0.5 * (x1 + x2)` so 1.5.1's
       floating-point result is kept exactly; the other weights only shade the edge (the voice's brightness comes
       from hp, mix/raw, pick and damp). */
    for (i = N; i < len; i++) {
      if (p.loop === 0.5) out[i] = p.damp * 0.5 * (out[i - N] + (i - N - 1 >= 0 ? out[i - N - 1] : 0));
      else out[i] = p.damp * (p.loop * out[i - N] + (1 - p.loop) * (i - N - 1 >= 0 ? out[i - N - 1] : 0));
    }
    /* the pick: 3 ms of high-passed noise laid on the very start, decaying and quiet, so it is a pick and not a click.
       It is mixed after the delay line, so even the shortest string gets the whole transient. */
    var pick = Math.min(len, Math.floor(sr * 0.003)), pa = 1 - Math.exp(-2 * Math.PI * p.pickHz / sr), plp = 0;
    for (i = 0; i < pick; i++) {
      var pn = r() * 2 - 1;
      plp += pa * (pn - plp);
      out[i] += p.pick * (pn - plp) * (1 - i / pick);
    }
    /* a raised-cosine fade over the last 75 ms: 1 at the start of the fade, 0 at the end. The peak is taken after
       it, as before; the pick can take the peak, so the body moves less than half a dB. The buffer stays within [-1, 1]. */
    var fade = Math.min(len, Math.floor(sr * 0.075));
    for (i = 0; i < fade; i++) out[len - fade + i] *= 0.5 * (1 + Math.cos(Math.PI * i / fade));
    var peak = 0;
    for (i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0) for (i = 0; i < len; i++) out[i] /= peak;
    var buf = ctx.createBuffer(1, len, sr);
    buf.getChannelData(0).set(out);
    cache[key] = { buf: buf, rate: (N + 0.5) * f / sr };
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
    var t0 = ctx.currentTime + 0.02;
    notes.forEach(function (m, k) {
      var b = bufferFor(m), src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b.buf;
      src.playbackRate.value = b.rate;
      g.gain.value = 0.08;
      src.connect(g);
      g.connect(master);
      src.start(t0 + k * gap);
      playing.push({ src: src, g: g });
    });
    return true;
  }

  function setLevel(n) {
    level = Math.max(0, Math.min(2, n | 0));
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

  return { play: play, stop: stop, setLevel: setLevel, level: function () { return level; },
    setTone: setTone, tone: function () { return toneId; } };
})();
