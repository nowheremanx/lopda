/* 劲肛团 / Kegel Crew: the app's own sound.
   The cues to squeeze and to let go have to land on the beat the player hears, so the music is this file's own Web Audio
   sequencer (as the metronome and the strum course do), not PAD.music: every note and every cue is scheduled on the
   AudioContext clock, and the screen follows that same clock. The cost is that the runtime's volume does not reach it; the phone's own volume does.
   The context is made on the first real tap or key in the app (a key that reaches the app as a message from the runtime is
   not a gesture to the browser), and it is suspended whenever the page hides.
   Every instrument is synthesized here: sine, triangle and a filtered pulse, noise for the drums. No samples. */
var AU = (function () {
  "use strict";
  var ctx = null, master = null, bus = null, noiseBuf = null, echo = null, echoIn = null;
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
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.07);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.3);
      env(g, t, 1.0 * v, 0.002, 0.32);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.36);
      o.onended = done([o, g]);
      noiseHit(t, "lowpass", 3000, 0.7, 0.14 * v, 0.01, out);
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
    /* the bass: a sawtooth behind a lowpass with a sine under it, short and punchy on the off-beats */
    bass: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.Q.value = 4;
      fl.frequency.setValueAtTime(1500, t); fl.frequency.exponentialRampToValueAtTime(380, t + Math.max(0.06, len * 0.8));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.005);
      g.gain.setValueAtTime(0.28 * v, Math.max(t + 0.01, end - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.02);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f, t, end + 0.05, fl);
      var sg = ctx.createGain(); sg.gain.value = 1.2; sg.connect(g);
      var b = osc("sine", f, t, end + 0.05, sg);
      a.onended = done([a, b, sg, fl, g]);
    },
    /* the pumping chord: three detuned saws that duck on every kick and swell back, as on a dance floor */
    pump: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len, peak = 0.035 * v;
      fl.type = "lowpass"; fl.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t);
      for (var k = 0; t + k * spb < end - 0.02; k++) {
        var tb = t + k * spb;
        g.gain.setValueAtTime(peak * 0.12, tb);
        g.gain.linearRampToValueAtTime(peak, tb + spb * 0.55);
      }
      g.gain.setValueAtTime(peak, end - 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
      fl.connect(g); g.connect(out);
      var os = [0.994, 1, 1.006].map(function (d) { return osc("sawtooth", f * d, t, end + 0.1, fl); });
      os[0].onended = done(os.concat([fl, g]));
    },
    /* an off-beat chord stab, bright and short */
    stab: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), d = Math.min(0.22, len);
      fl.type = "lowpass"; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(900, t + d);
      env(g, t, 0.05 * v, 0.003, d);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f * 0.997, t, t + d + 0.05, fl), b = osc("square", f * 1.003, t, t + d + 0.05, fl);
      a.onended = done([a, b, fl, g]);
    },
    /* a soft pad for the breaks and the cool-down */
    pad: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 1600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.045 * v, t + 0.3);
      g.gain.setValueAtTime(0.045 * v, Math.max(t + 0.31, end - 0.1));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.4);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f * 1.004, t, end + 0.45, fl), b = osc("triangle", f * 0.996, t, end + 0.45, fl);
      a.onended = done([a, b, fl, g]);
    },
    crash: function (t, m, len, v, out) { noiseHit(t, "highpass", 4500, 0.5, 0.16 * v, 1.3, out); },
    riser: function (t, m, len, v, out) {
      var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), d = Math.min(len, 4);
      s.buffer = noise(); s.loop = true;
      fl.type = "bandpass"; fl.Q.value = 2; fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(6000, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 * v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.02);
      s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.05);
      s.onended = done([s, fl, g]);
    },
    pluck: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m);
      fl.type = "lowpass"; fl.frequency.setValueAtTime(4000, t); fl.frequency.exponentialRampToValueAtTime(800, t + 0.15);
      env(g, t, 0.07 * v, 0.002, 0.18);
      fl.connect(g); g.connect(out);
      if (echoIn) g.connect(echoIn);
      var a = osc("square", f, t, t + 0.22, fl);
      a.onended = done([a, fl, g]);
    },
    /* the lead: three detuned saws and a square an octave down, a little vibrato on long notes, and a send to the echo */
    lead: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 3800; fl.Q.value = 1;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.008);
      g.gain.setValueAtTime(0.042 * v, Math.max(t + 0.02, end - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
      fl.connect(g); g.connect(out);
      if (echoIn) g.connect(echoIn);
      var os = [0.993, 1, 1.007].map(function (d) { return osc("sawtooth", f * d, t, end + 0.1, fl); });
      var lg = ctx.createGain(); lg.gain.value = 0.5; lg.connect(fl);
      os.push(osc("square", f / 2, t, end + 0.1, lg));
      var lfo = ctx.createOscillator(), dg = ctx.createGain();
      lfo.frequency.value = 5.8; dg.gain.setValueAtTime(0, t);
      if (len > 0.3) dg.gain.linearRampToValueAtTime(f * 0.006, t + 0.3);
      lfo.connect(dg); os.forEach(function (o) { dg.connect(o.frequency); }); lfo.start(t); lfo.stop(end + 0.1);
      os[0].onended = done(os.concat([lfo, dg, lg, fl, g]));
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
    /* a dotted-eighth echo for the lead, the dance-floor sound */
    try {
      echoIn = ctx.createGain(); echoIn.gain.value = 0.28;
      echo = ctx.createDelay(1.5); echo.delayTime.value = Math.min(1.4, spb * 0.75);
      var fb = ctx.createGain(); fb.gain.value = 0.32;
      var tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 2600;
      echoIn.connect(echo); echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(bus);
    } catch (e) { echoIn = null; }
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
