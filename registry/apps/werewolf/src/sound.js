/* 狼人杀 / Werewolf: the night's music and five effects. MIT.
 *
 * The owner asked for fast, suspenseful staccato piano at night (2026-12-23) and picked the sketch "夜巡 / Prowl" and the five
 * effects from /mnt/project-files/werewolf-audio (synth.py there is the same recipe in Python). The runtime's chip sounds
 * like a square wave, not a piano, so this is the app's own Web Audio (as in 劲肛团): the notes are built here from a few
 * inharmonic sine partials with a felt click, cut short by a damper, rendered once into buffers, and played through a
 * small room. SPEC.md 4: own Web Audio ignores the handheld's volume and its silent switch choice, so the app has its own
 * switch (声音, in the table's bar) and keeps the level low.
 *
 * What the sound may say: nothing hidden. The night loop plays from dusk to dawn whatever happens in the dark: who acts,
 * whether a potion is used, which god is alive; it never changes with a seat or an answer. The effects come only on what
 * the whole table sees: night falls, day breaks, a death read out, the vote opens, the cards turned over at the end.
 * Pausing, the menu, a hidden page and the switch all stop it.
 *
 * WWS.trace lists every request (also with no AudioContext, as in the tests), so a test can hold the rules above.
 */
var WWS = (function () {
  "use strict";
  var SR = 44100;
  var NOTE = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  function midi(s) { return 12 * (+s.slice(-1) + 1) + NOTE[s.slice(0, -1)]; }
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /* a small seeded random, so every phone renders the same loop */
  function rand(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* one piano note: dur seconds held, then the damper; vel 0..1 sets level and brightness */
  function piano(m, dur, vel, bright, r) {
    var f = freq(m), tail = 0.09, n = Math.floor((dur + tail) * SR), x = new Float32Array(n), i, k;
    var T0 = Math.min(4, Math.max(0.25, 1.6 * Math.sqrt(220 / f))), B = 0.00035;
    for (k = 1; k <= 8; k++) {
      var fk = k * f * Math.sqrt(1 + B * k * k);
      if (fk > 7000) break;
      var a = (1 / Math.pow(k, 1.35 - 0.35 * vel * bright)) * (k === 1 ? 1 : 0.8), Tk = T0 / (1 + 0.6 * (k - 1));
      /* two strings a hair apart; each sine by the two-term recurrence (sin(n+1) = 2cos(w) sin(n) - sin(n-1)), no Math.sin a sample */
      var ph = r() * 6.28, w1 = 2 * Math.PI * fk / SR, w2 = w1 * 1.0009, dec = Math.exp(-1 / (Tk * SR)), env = a;
      var c1 = 2 * Math.cos(w1), c2 = 2 * Math.cos(w2), p1 = Math.sin(ph - w1), q1 = Math.sin(ph), p2 = Math.sin(ph - w2), q2 = q1, t1, t2;
      for (i = 0; i < n; i++) {
        x[i] += env * (q1 + 0.6 * q2); env *= dec;
        t1 = c1 * q1 - p1; p1 = q1; q1 = t1; t2 = c2 * q2 - p2; p2 = q2; q2 = t2;
      }
    }
    var held = Math.floor(dur * SR), damp = Math.exp(-1 / (0.03 * SR)), g = 1;
    for (i = 0; i < n; i++) {
      var att = i < 88 ? i / 88 : 1;
      if (i > held) g *= damp;
      x[i] *= att * g;
    }
    /* the felt: a few milliseconds of soft noise */
    var hn = Math.min(n, Math.floor(0.02 * SR)), s = 0, hd = Math.exp(-1 / (0.003 * SR)), he = 0.25 * (0.4 + vel);
    for (i = 0; i < hn; i++) { s += ((r() * 2 - 1) - s) * 0.3; x[i] += s * he; he *= hd; }
    var lv = vel * 0.12;
    for (i = 0; i < n; i++) x[i] *= lv;
    return x;
  }
  function thump(f0, dur, vel) {
    var n = Math.floor(dur * SR), x = new Float32Array(n);
    for (var i = 0; i < n; i++) { var t = i / SR; x[i] = Math.sin(2 * Math.PI * (f0 * t + 2 * (1 - Math.exp(-t * 20)))) * Math.exp(-t / (dur / 4)) * vel * 0.5; }
    return x;
  }
  /* lay notes into one buffer; with wrap, what rings past the end comes in at the start, so the loop has no seam */
  function mix(events, seconds, wrap) {
    var L = Math.floor(seconds * SR), out = new Float32Array(wrap ? L : L + Math.floor(2 * SR));
    events.forEach(function (e) {
      var at = Math.floor(e[0] * SR), x = e[1], len = out.length;
      for (var i = 0; i < x.length; i++) { var j = at + i; if (wrap) j %= len; if (j < len) out[j] += x[i]; }
    });
    return out;
  }
  function cache(r) {
    var memo = {};
    return function (m, dur, vel, bright) {
      var key = m + "|" + dur.toFixed(4) + "|" + vel.toFixed(3) + "|" + (bright || 1);
      return memo[key] || (memo[key] = piano(m, dur, vel, bright || 1, r));
    };
  }

  /* 夜巡 / Prowl: E minor, 132 bpm, 16 bars. Octaves in the bass on 3+3+2, a line creeping down by half steps
     in repeated eighths, short chords off the beat, a high minor second every fourth bar like a clock. No tune. */
  function night() {
    var r = rand(23), P = cache(r), s8 = 60 / 132 / 2, ev = [], b, i, k;
    var line = ["B3", "A#3", "A3", "G#3", "G3", "F#3", "F3", "F#3"];
    var roots = ["E1", "E1", "E1", "E1", "C2", "C2", "A1", "B1", "E1", "E1", "E1", "E1", "C2", "C2", "F1", "B1"];
    var stabs = { E1: ["E3", "G3", "B3"], C2: ["E3", "G3", "C4"], A1: ["E3", "A3", "C4"], B1: ["D#3", "F#3", "A3"], F1: ["F3", "A3", "C4"] };
    for (b = 0; b < 16; b++) {
      var bt = b * 8 * s8, rt = midi(roots[b]);
      [0, 3, 6].forEach(function (q) {
        var v = q === 0 ? 0.95 : 0.75;
        ev.push([bt + q * s8, P(rt, s8 * 0.7, v)]);
        ev.push([bt + q * s8, P(rt + 12, s8 * 0.7, v * 0.8)]);
      });
      if (b >= 8) ev.push([bt + 7 * s8, P(rt + 12, s8 * 0.5, 0.6)]);
      var m = midi(line[(b >> 1) % line.length]) + (b >= 8 ? 12 : 0);
      for (i = 0; i < 8; i++) if (i !== 0 && i !== 3 && i !== 6) ev.push([bt + i * s8, P(m, s8 * 0.4, i === 7 ? 0.6 : 0.5)]);
      var ch = stabs[roots[b]].map(midi), at = b < 8 ? [2.5, 5.5] : [1.5, 2.5, 4.5, 5.5];
      for (i = 0; i < at.length; i++) for (k = 0; k < ch.length; k++) ev.push([bt + at[i] * s8, P(ch[k], s8 * 0.3, 0.55 - 0.05 * k)]);
      if (b % 4 === 3) { ev.push([bt + 6 * s8, P(midi("E6"), s8 * 0.3, 0.35)]); ev.push([bt + 7 * s8, P(midi("F6"), s8 * 0.3, 0.35)]); }
    }
    return mix(ev, 16 * 8 * s8, true);
  }
  function arp(P, notes, gap, dur, v0, dv, bright) { return notes.map(function (n, i) { return [i * gap, P(midi(n), dur, v0 + dv * i, bright)]; }); }
  var FX = {
    night: function (P) { /* night falls: a low cluster rolled downward, a soft thump */
      var ev = ["A4", "E4", "C4", "A3", "D3"].map(function (n, i) { return [i * 0.07, P(midi(n), 0.9, 0.7 - 0.08 * i)]; });
      ev.push([0.32, thump(48, 1.2, 0.8)]);
      return mix(ev, 2.4, false);
    },
    dawn: function (P) { return mix(arp(P, ["D4", "A4", "E5", "F#5", "A5", "D6"], 0.06, 0.5, 0.5, 0.05, 1.3), 1.8, false); },
    death: function (P) { /* a low minor second struck hard, a high tritone over it */
      return mix([[0, P(midi("C2"), 1.2, 1)], [0, P(midi("C#3"), 1.2, 0.8)], [0, thump(42, 1, 0.7)],
        [0.18, P(midi("G5"), 0.8, 0.45)], [0.18, P(midi("C#6"), 0.8, 0.45)]], 2.2, false);
    },
    vote: function (P) { /* a low note faster and faster, then a stab */
      var ts = [0, 0.16, 0.30, 0.42, 0.52, 0.60, 0.67, 0.73, 0.78];
      var ev = ts.map(function (t, i) { return [t, P(midi("D3") + (i % 2 ? 12 : 0), 0.06, 0.5 + 0.05 * i)]; });
      ["D3", "A3", "D4", "F4"].forEach(function (n) { ev.push([0.86, P(midi(n), 0.25, 0.9)]); });
      return mix(ev, 1.6, false);
    },
    reveal: function (P) { /* a run up the scale, a held chord */
      var ev = arp(P, ["D4", "E4", "F4", "G4", "A4", "Bb4", "C#5", "D5"], 0.045, 0.08, 0.45, 0.05);
      ["D2", "D3", "A3", "D4", "F4", "A4"].forEach(function (n) { ev.push([0.42, P(midi(n), 1.4, 0.75)]); });
      return mix(ev, 2.6, false);
    }
  };

  /* ---------- playing it ---------- */
  var ctx = null, out = null, verb = null, bufs = {}, loop = null, loopGain = null, on = true, want = false, trace = [];
  function AC() { return typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext); }
  function make() {
    if (ctx || !AC()) return ctx;
    try {
      ctx = new (AC())();
      out = ctx.createGain(); out.gain.value = 0.42; out.connect(ctx.destination);
      /* the room: a second and a half of soft noise dying away, mixed in low */
      var n = Math.floor(1.6 * ctx.sampleRate), ir = ctx.createBuffer(1, n, ctx.sampleRate), d = ir.getChannelData(0), r = rand(5), s = 0;
      for (var i = 0; i < n; i++) { s += ((r() * 2 - 1) - s) * 0.15; d[i] = s * Math.exp(-i / (0.45 * ctx.sampleRate)); }
      verb = ctx.createConvolver(); verb.buffer = ir;
      var wet = ctx.createGain(); wet.gain.value = 0.12; verb.connect(wet); wet.connect(out);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function buffer(name) {
    if (bufs[name] || !ctx) return bufs[name];
    var data = name === "loop" ? night() : FX[name](cache(rand(11)));
    var b = ctx.createBuffer(1, data.length, SR);
    if (b.copyToChannel) b.copyToChannel(data, 0); else b.getChannelData(0).set(data);
    return (bufs[name] = b);
  }
  function route(node) { node.connect(out); node.connect(verb); }
  /* a real tap or key in the page wakes the sound (iOS starts audio only from one) */
  var ORDER = ["night", "loop", "dawn", "vote", "death", "reveal"], warming = false;
  /* render the buffers one at a time between frames once the sound is awake, so a night never waits for them */
  function warm() {
    if (warming || !ctx) return;
    warming = true;
    (function next() {
      for (var i = 0; i < ORDER.length; i++) if (!bufs[ORDER[i]]) { buffer(ORDER[i]); setTimeout(next, 40); return; }
    })();
  }
  function unlock() {
    if (!make()) return;
    warm();
    try { if (ctx.state !== "running" && ctx.resume) { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
    if (want) startLoop();
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    ["pointerdown", "touchend", "keydown", "click"].forEach(function (t) { document.addEventListener(t, unlock, true); });
    document.addEventListener("visibilitychange", function () {
      if (!ctx) return;
      /* both answer with a promise, and iOS refuses a resume that no tap asked for: the next tap wakes the sound */
      try { var p = document.hidden ? ctx.suspend() : on ? ctx.resume() : null; if (p && p.catch) p.catch(function () {}); } catch (e) {}
    });
  }
  function startLoop() {
    if (loop || !ctx || !on) return;
    try {
      var src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
      src.buffer = buffer("loop"); src.loop = true;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.6);
      src.connect(g); route(g); src.start(t);
      loop = src; loopGain = g;
    } catch (e) { loop = null; }
  }
  function stopLoop(fade) {
    if (!loop) return;
    var src = loop, g = loopGain, t = ctx.currentTime;
    loop = null; loopGain = null;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); src.stop(t + fade + 0.05); } catch (e) {}
  }
  return {
    trace: trace,
    /* the night loop: on from dusk while the game runs, off at dawn, on pause, in the menu, at the end */
    night: function (yes) {
      yes = !!yes;
      if (yes === want) return;
      want = yes; trace.push(yes ? "music" : "quiet");
      if (yes) startLoop(); else stopLoop(0.8);
    },
    play: function (name, delay) {
      if (!FX[name]) return;
      trace.push(name);
      if (!on || !ctx || ctx.state !== "running") return;
      try { var src = ctx.createBufferSource(); src.buffer = buffer(name); route(src); src.start(ctx.currentTime + (delay || 0)); } catch (e) {}
    },
    on: function () { return on; },
    set: function (yes) {
      on = !!yes;
      if (!on) stopLoop(0.2); else if (want) { unlock(); startLoop(); }
    },
    /* for tests and the sketch: the rendered samples, no AudioContext needed */
    render: function (name) { return name === "loop" ? night() : FX[name](cache(rand(11))); },
    SR: SR
  };
})();
