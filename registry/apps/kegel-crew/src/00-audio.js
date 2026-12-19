/* 劲肛团 / Kegel Crew: the app's own sound.
   The cues to squeeze and to let go have to land on the beat the player hears, so the music is this file's own Web Audio
   sequencer (as the metronome and the strum course do), not PAD.music: every note and every cue is scheduled on the
   AudioContext clock, and the screen follows that same clock. The cost is that the runtime's volume does not reach it; the phone's own volume does.
   The context is made on the first real tap or key in the app (a key that reaches the app as a message from the runtime is
   not a gesture to the browser), and it is suspended whenever the page hides.
   Every instrument is synthesized here: sine, triangle and a filtered pulse, noise for the drums. No samples. */
var AU = (function () {
  "use strict";
  var ctx = null, master = null, bus = null, noiseBuf = null;
  var timer = null, events = [], cursor = 0, start = 0, spb = 0.5, swing8 = 0, swing16 = 0, endBeat = 0;
  var LOOK = 0.16;   /* seconds of music scheduled ahead of the clock */

  function AC() { return typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext); }
  function make() {
    if (ctx) return ctx;
    var C = AC();
    if (!C) return null;
    try {
      ctx = new C();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = 0.62;
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
      ctx = null; master = null;
    }
    return ctx;
  }
  /* called from a real gesture: make the context, wake it and play one silent sample, which is what iOS wants */
  function unlock() {
    var c = make();
    if (!c) return false;
    try {
      if (c.state !== "running" && c.resume) { var p = c.resume(); if (p && p.catch) p.catch(function () {}); }
      var b = c.createBuffer(1, 1, c.sampleRate), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) {}
    return true;
  }
  function ready() { return !!ctx && ctx.state === "running"; }
  function now() { return ctx ? ctx.currentTime : 0; }
  /* what the phone says sits between the clock and the speaker */
  function latency() { return ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0; }
  /* the clock time being heard at performance.now() time `perf`: the output timestamp when the browser gives one,
     else the clock minus the latency it reports */
  function heard(perf) {
    if (!ctx) return perf / 1000;
    if (ctx.getOutputTimestamp) {
      try {
        var ts = ctx.getOutputTimestamp();
        if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (perf - ts.performanceTime) / 1000;
      } catch (e) {}
    }
    return ctx.currentTime - latency() + (perf - performance.now()) / 1000;
  }
  function has() { return !!ctx; }
  function sleep() { if (ctx && ctx.state === "running" && ctx.suspend) { try { ctx.suspend(); } catch (e) {} } }
  function wake() {
    if (ctx && ctx.state !== "running" && ctx.state !== "closed" && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  }

  function noise() {
    if (noiseBuf) return noiseBuf;
    var n = Math.floor(ctx.sampleRate * 0.5);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 12345;
    for (var i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 2147483648) - 1; }
    return noiseBuf;
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function done(nodes) { return function () { nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} }); }; }
  function osc(type, f, t, stop, out) {
    var o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    o.connect(out); o.start(t); o.stop(stop);
    return o;
  }
  function noiseHit(t, type, f, q, peak, d, out) {
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise();
    fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    env(g, t, peak, 0.002, d);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.3); s.stop(t + d + 0.03);
    s.onended = done([s, fl, g]);
  }

  /* ---- the instruments: (t seconds, midi, length seconds, velocity 0-1, out) ---- */
  var INS = {
    kick: function (t, m, len, v, out) {
      var g = ctx.createGain(), o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      env(g, t, 0.95 * v, 0.002, 0.26);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
      o.onended = done([o, g]);
      noiseHit(t, "lowpass", 2400, 0.7, 0.12 * v, 0.012, out);
    },
    snare: function (t, m, len, v, out) {
      noiseHit(t, "bandpass", 1900, 0.8, 0.42 * v, 0.15, out);
      var g = ctx.createGain(), o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      env(g, t, 0.3 * v, 0.002, 0.09);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
      o.onended = done([o, g]);
    },
    clap: function (t, m, len, v, out) {
      for (var i = 0; i < 3; i++) noiseHit(t + i * 0.011, "bandpass", 1200, 1.4, 0.3 * v, i === 2 ? 0.13 : 0.012, out);
    },
    hat: function (t, m, len, v, out) { noiseHit(t, "highpass", 7200, 0.7, 0.16 * v, 0.032, out); },
    open: function (t, m, len, v, out) { noiseHit(t, "highpass", 6800, 0.7, 0.13 * v, 0.14, out); },
    shaker: function (t, m, len, v, out) { noiseHit(t, "bandpass", 5200, 1.1, 0.1 * v, 0.05, out); },
    /* the bass: a triangle with a quiet, lowpassed pulse on it, so a phone speaker still hears the line */
    bass: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 700; fl.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.006);
      g.gain.setValueAtTime(0.42 * v, Math.max(t + 0.01, end - 0.05));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.02);
      fl.connect(g); g.connect(out);
      var a = osc("triangle", f, t, end + 0.05, fl);
      var pg = ctx.createGain(); pg.gain.value = 0.22; pg.connect(fl);
      var b = osc("square", f, t, end + 0.05, pg);
      b.onended = done([a, b, pg, fl, g]);
    },
    /* an electric piano: a sine, its octave, and a fast bell partial for the strike */
    ep: function (t, m, len, v, out) {
      var g = ctx.createGain(), f = hz(m), d = Math.min(2.2, Math.max(0.25, len));
      env(g, t, 0.11 * v, 0.004, d);
      g.connect(out);
      var a = osc("sine", f, t, t + d + 0.05, g);
      var g2 = ctx.createGain(); env(g2, t, 0.25, 0.003, d * 0.5); g2.connect(g);
      var b = osc("sine", f * 2, t, t + d + 0.05, g2);
      var g3 = ctx.createGain(); env(g3, t, 0.18, 0.001, 0.12); g3.connect(g);
      var c = osc("sine", f * 7.01, t, t + 0.15, g3);
      a.onended = done([a, b, c, g, g2, g3]);
    },
    /* a slow pad: two triangles a few cents apart behind a lowpass */
    pad: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.25);
      g.gain.setValueAtTime(0.05 * v, Math.max(t + 0.26, end - 0.1));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.35);
      fl.connect(g); g.connect(out);
      var a = osc("triangle", f * 1.0035, t, end + 0.4, fl), b = osc("triangle", f * 0.9965, t, end + 0.4, fl);
      a.onended = done([a, b, fl, g]);
    },
    pluck: function (t, m, len, v, out) {
      var g = ctx.createGain(), f = hz(m);
      env(g, t, 0.12 * v, 0.002, 0.22);
      g.connect(out);
      var a = osc("triangle", f, t, t + 0.26, g);
      a.onended = done([a, g]);
    },
    /* the lead: a soft pulse behind a lowpass, with a slow vibrato on held notes */
    lead: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 2300; fl.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085 * v, t + 0.012);
      g.gain.setValueAtTime(0.07 * v, Math.max(t + 0.02, end - 0.04));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
      fl.connect(g); g.connect(out);
      var a = osc("square", f, t, end + 0.1, fl);
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t);
      if (len > 0.3) lg.gain.linearRampToValueAtTime(9, t + 0.3);
      lfo.connect(lg); lg.connect(a.detune); lfo.start(t); lfo.stop(end + 0.1);
      a.onended = done([a, lfo, lg, fl, g]);
    },
    /* the cues for practising without looking: two soft notes up where a squeeze starts, down where a hold lets go */
    cueup: function (t, m, len, v, out) {
      [[880, 0], [1319, 0.07]].forEach(function (n) {
        var g = ctx.createGain(); env(g, t + n[1], 0.2 * v, 0.003, 0.12); g.connect(out);
        var a = osc("triangle", n[0], t + n[1], t + n[1] + 0.16, g); a.onended = done([a, g]);
      });
    },
    cuedown: function (t, m, len, v, out) {
      [[1175, 0], [784, 0.08]].forEach(function (n) {
        var g = ctx.createGain(); env(g, t + n[1], 0.17 * v, 0.003, 0.14); g.connect(out);
        var a = osc("triangle", n[0], t + n[1], t + n[1] + 0.18, g); a.onended = done([a, g]);
      });
    },
    click: function (t, m, len, v, out) {
      var g = ctx.createGain();
      env(g, t, 0.35 * v, 0.001, 0.05);
      g.connect(out);
      var a = osc("sine", m ? 1568 : 1047, t, t + 0.08, g);
      a.onended = done([a, g]);
    }
  };

  /* one shot outside the song (a hit, a calibration click) */
  function shot(name, m, v, when) {
    if (!ready()) return;
    var t = Math.max(when || 0, ctx.currentTime + 0.002);
    try { INS[name](t, m || 0, 0.1, v == null ? 1 : v, master); } catch (e) {}
  }

  /* beat -> seconds on the clock, with swing on the off-beats */
  function timeOf(b) {
    var f = b - Math.floor(b), d = 0;
    if (swing8 && Math.abs(f - 0.5) < 1e-6) d = swing8 * spb * 0.5;
    else if (swing16 && (Math.abs(f - 0.25) < 1e-6 || Math.abs(f - 0.75) < 1e-6)) d = swing16 * spb * 0.25;
    return start + (b + 0) * spb + d;
  }
  function pump() {
    if (!ctx || !bus) return;
    var until = ctx.currentTime + LOOK;
    while (cursor < events.length) {
      var e = events[cursor], t = timeOf(e.b);
      if (t > until) break;
      cursor++;
      if (t < ctx.currentTime - 0.05) continue;   /* a stalled pump drops what it missed rather than stacking it */
      try { INS[e.i](Math.max(t, ctx.currentTime + 0.001), e.m, e.d * spb, e.v, bus); } catch (x) {}
    }
  }
  /* play(compiled song, from beat, count-in beats): clicks on the count-in, music from `from`. Returns the clock time of
     beat 0 (the song's own beat 0, which lies in the past when resuming). */
  function play(song, from, countIn) {
    stop();
    if (!make()) return null;
    wake();
    spb = 60 / song.bpm; swing8 = song.swing8 || 0; swing16 = song.swing16 || 0;
    events = song.events; endBeat = song.beats;
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    start = ctx.currentTime + 0.25 + countIn * spb - from * spb;
    for (var i = 0; i < countIn; i++) {
      var b = from - countIn + i;
      INS.click(timeOf(b), i === 0 ? 1 : 0, 0.1, i === 0 ? 1 : 0.7, bus);
    }
    cursor = 0;
    while (cursor < events.length && events[cursor].b < from - 1e-6) cursor++;
    pump();
    timer = setInterval(pump, 25);
    return start;
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (bus) {
      var b = bus; bus = null;
      try {
        b.gain.setValueAtTime(b.gain.value, ctx.currentTime);
        b.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.06);
        setTimeout(function () { try { b.disconnect(); } catch (e) {} }, 200);
      } catch (e) { try { b.disconnect(); } catch (e2) {} }
    }
  }
  /* calibration: n clicks at bpm, the first at `lead` seconds from now; returns the clock time of the first */
  function clicks(n, bpm, lead) {
    stop();
    if (!make()) return null;
    wake();
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    var t0 = ctx.currentTime + lead, s = 60 / bpm;
    for (var i = 0; i < n; i++) INS.click(t0 + i * s, i % 4 === 0 ? 1 : 0, 0.1, i % 4 === 0 ? 1 : 0.7, bus);
    return t0;
  }

  if (typeof document !== "undefined" && document.addEventListener) {
    ["pointerup", "touchend", "keydown", "click"].forEach(function (t) {
      document.addEventListener(t, function () { unlock(); }, true);
    });
  }
  return { unlock: unlock, ready: ready, now: now, latency: latency, heard: heard, has: has, sleep: sleep, wake: wake,
    play: play, stop: stop, shot: shot, clicks: clicks, hz: hz, INS: INS };
})();
