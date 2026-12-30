/* 单王: a felt piano and a few strings, for the film at the end. The runtime's chip is a square wave, and a slow tune on it stings
   (the owner heard it: "声音太尖锐"), so the film has its own Web Audio, as 劲肛团 and 狼人杀 do. That sound does not follow the
   handheld's volume (SPEC.md 4): it is kept low, it only starts after a touch, and the film shows the shared speaker key. With no
   context, or before a touch, PIANO.ready() is false and the film falls back on the chip.
   PIANO.rig(ctx, out) builds the room on any context, so tools/courier-film.mjs renders the same notes offline. */
var PIANO = (function () {
  var ctx = null, live = null;
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function rig(c, out) {
    var dry = c.createGain(), wet = c.createGain(), room = c.createConvolver(), soft = c.createBiquadFilter(), n = Math.floor(c.sampleRate * 2.6), buf = c.createBuffer(2, n, c.sampleRate), seed = 777, ch, i;
    for (ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch), low = 0; for (i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; low += (seed / 2147483648 - 1 - low) * (0.5 - 0.4 * i / n); d[i] = low * Math.pow(1 - i / n, 3); } }
    room.buffer = buf; soft.type = "lowpass"; soft.frequency.value = 3200; soft.Q.value = 0.3; dry.connect(soft); dry.connect(wet); wet.gain.value = 0.32; wet.connect(room); room.connect(soft); soft.connect(out);
    var hiss = c.createBuffer(1, c.sampleRate, c.sampleRate), w = hiss.getChannelData(0); for (i = 0; i < w.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; w[i] = seed / 2147483648 - 1; }
    return { c: c, out: dry, end: soft, hiss: hiss };
  }
  function osc(R, type, f, t, end, to) { var o = R.c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(end); return o; }
  /* a hammer of felt: four sines, the high ones quieter and gone sooner, no click at the front. `len`: until the damper falls */
  function piano(R, t, m, len, v) {
    var f = hz(m), ring = Math.min(3.6, 2.6 * Math.sqrt(262 / f)), g = R.c.createGain(), end = t + Math.min(len, ring * 1.6), a = 0.004 + 0.006 * (1 - v);
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, end); g.gain.linearRampToValueAtTime(0, end + 0.25); g.connect(R.out);
    [[1, 1, 1], [2, 0.16 + 0.2 * v, 0.6], [3, 0.03 + 0.09 * v, 0.4], [4, 0.04 * v, 0.25]].forEach(function (p) {
      if (f * p[0] > 4000) return; var h = R.c.createGain(), top = 0.17 * v * p[1];
      h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(top, t + a); h.gain.setTargetAtTime(0, t + a, ring * p[2] / 2.2); h.connect(g); osc(R, "sine", f * p[0] * (1 + 0.0003 * p[0] * p[0]), t, end + 0.3, h);
    });
  }
  /* a section: two saws a hair apart with everything sharp taken off, a slow bow and a late vibrato */
  function strings(R, t, m, len, v, slow) {
    var f = hz(m), fl = R.c.createBiquadFilter(), g = R.c.createGain(), end = t + len, up = Math.min(slow ? 0.7 : 0.16, len * 0.5), top = 0.05 * v, lfo = R.c.createOscillator(), depth = R.c.createGain();
    fl.type = "lowpass"; fl.frequency.value = Math.min(1500, 500 + f * 1.1); fl.Q.value = 0.2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + up); g.gain.setValueAtTime(top, Math.max(t + up, end - 0.06)); g.gain.linearRampToValueAtTime(0, end + (slow ? 0.7 : 0.22));
    fl.connect(g); g.connect(R.out); lfo.frequency.value = 5; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.0035, t + 0.7); lfo.connect(depth); lfo.start(t); lfo.stop(end + 0.8);
    [0.9975, 1.0025].forEach(function (k) { depth.connect(osc(R, "sawtooth", f * k, t, end + 0.8, fl).frequency); });
  }
  /* the low end: a sine and a little of its octave, so that a phone has something to play */
  function cello(R, t, m, len, v) {
    var f = hz(m), g = R.c.createGain(), h = R.c.createGain(), end = t + len; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 * v, t + 0.09); g.gain.setTargetAtTime(0.08 * v, t + 0.1, 0.5); g.gain.setValueAtTime(0.09 * v, end); g.gain.linearRampToValueAtTime(0, end + 0.25);
    g.connect(R.out); h.gain.value = 0.4; h.connect(g); osc(R, "sine", f, t, end + 0.3, g); osc(R, "triangle", f * 2, t, end + 0.3, h);
  }
  /* a noise of the film, said as PAD.sfx says it, but round: a sine for the triangle, and for the chip's grain real air through a
     lowpass, with a front that never clicks. A step, a knock, a parcel put down */
  function noise(R, t, o) {
    var g = R.c.createGain(), s, end = t + o.ms / 1000 + 0.05, up = Math.max(0.006, (o.attack || 0) / 1000), top = 0.42 * o.vol, lp = null;
    if (o.wave === "noise") { s = R.c.createBufferSource(); s.buffer = R.hiss; s.loop = true; lp = R.c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.3; lp.frequency.setValueAtTime(Math.min(1600, o.from), t); lp.frequency.exponentialRampToValueAtTime(Math.max(120, Math.min(1600, o.to)), end); s.connect(lp); lp.connect(g); s.start(t, t % 0.7); }
    else { s = R.c.createOscillator(); s.type = "sine"; s.frequency.setValueAtTime(o.from, t); s.frequency.exponentialRampToValueAtTime(o.to, end); s.connect(g); s.start(t); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + up); g.gain.setTargetAtTime(0, t + up, (end - t - up) / 3.2); g.gain.linearRampToValueAtTime(0, end + 0.06); g.connect(R.out); s.stop(end + 0.08);
  }
  var HAND = { piano: piano, strings: strings, pad: function (R, t, m, len, v) { strings(R, t, m, len, v, true); }, cello: cello };
  /* a note is [seconds from the start, instrument, midi, seconds, how loud 0-1] */
  function strike(R, t0, n) { HAND[n[1]](R, t0 + n[0], n[2], n[3], n[4]); }
  return {
    rig: rig, strike: strike, noise: noise,
    /* now, if the piano is the one playing */
    hit: function (o) { if (!live) return false; noise(live.R, ctx.currentTime, o); return true; },
    sleep: function () { if (ctx && ctx.state === "running") setTimeout(function () { if (!live) { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } }, 400); },
    /* from a real touch or key: iOS starts a context only there, and wants one silent sample played */
    unlock: function () {
      var C = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext); if (!C) return;
      try { if (!ctx) ctx = new C(); if (ctx.state !== "running") { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) { ctx = null; }
    },
    ready: function () { return !!ctx && ctx.state === "running"; },
    /* `notes` in order; the first of them are `from` seconds in */
    play: function (notes, from) { PIANO.stop(); var g = ctx.createGain(); g.gain.value = 0.8; g.connect(ctx.destination); live = { R: rig(ctx, g), g: g, notes: notes, i: 0, t0: ctx.currentTime + 0.06 - from }; while (live.i < notes.length && notes[live.i][0] < from - 0.02) live.i++; PIANO.tick(); },
    /* a quarter of a second is laid out ahead of the clock */
    tick: function () { if (!live) return; var now = ctx.currentTime; while (live.i < live.notes.length && live.t0 + live.notes[live.i][0] < now + 0.25) { var n = live.notes[live.i++]; if (live.t0 + n[0] > now - 0.1) strike(live.R, Math.max(now, live.t0 + n[0]) - n[0], n); } },
    stop: function () { if (!live) return; var l = live, t = ctx.currentTime; live = null; l.g.gain.setValueAtTime(0.8, t); l.g.gain.linearRampToValueAtTime(0, t + 0.12); setTimeout(function () { try { l.g.disconnect(); } catch (e) { /* the context is gone */ } }, 300); }
  };
})();
