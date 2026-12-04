/* 节拍器 / Beat Grid: the app's own click. 1.0.0 had the strum app's soft woodblock (a sine falling in pitch through a
   lowpassed tick); on the iPhone the owner found it dull and asked for a standard metronome sound (2026-12-04). So
   1.1.0 makes the crisp "tock" of an electronic metronome: a high sine with no pitch drop, a faint partial at 2.76
   times it (the first overtone of a struck wooden bar, which makes it read as wood and not as a beep), a 1 ms attack,
   a short exponential decay, and a 5 ms band-passed noise burst around 3.5 kHz for the edge of the hit. Still no
   square or sawtooth wave (docs/decisions.md section 84).
   Four kinds: strong is a fifth above normal and loudest, normal is the plain beat, weak is normal and softer, a cell
   inside the beat is lower, softer and shorter, so it reads as "inside the beat". The app's own AudioContext, made on
   the first tap; it does not follow the runtime's volume. */
var Sound = (function () {
  "use strict";
  var ctx = null, master = null, noiseBuf = null;
  var KINDS = {
    strong: { hz: 1976, vol: 0.55, decay: 0.045, edge: 0.22 },  /* B6 */
    normal: { hz: 1319, vol: 0.45, decay: 0.040, edge: 0.18 },  /* E6 */
    weak:   { hz: 1319, vol: 0.24, decay: 0.032, edge: 0.10 },
    sub:    { hz: 1047, vol: 0.17, decay: 0.024, edge: 0.07 }   /* C6 */
  };

  /* a context the page hid, or Safari interrupted, wakes on resume; anything else is handed back as no context */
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
      master.gain.value = 0.60;
      master.connect(ctx.destination);
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
      ctx = null; master = null;
      return null;
    }
    return wake() ? ctx : null;
  }

  /* 20 ms of noise, faded at the end so it never clicks; one buffer per context */
  function noise() {
    if (noiseBuf) return noiseBuf;
    var n = Math.max(1, Math.floor(ctx.sampleRate * 0.02));
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    return noiseBuf;
  }

  /* one sine voice: a 1 ms attack, then an exponential fall to silence over `decay` */
  function tone(c, t, hz, vol, decay) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(hz, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.001 + decay);
    o.connect(g);
    g.connect(master);
    o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    o.start(t);
    o.stop(t + decay + 0.02);
  }

  function click(when, kind) {
    var c = ensure();
    if (!c) return false;
    var p = KINDS[kind] || KINDS.normal;
    /* a pump that stalled can ask for a past moment: play it now rather than throw */
    var t = Math.max(when, c.currentTime + 0.001);
    tone(c, t, p.hz, p.vol, p.decay);
    tone(c, t, p.hz * 2.76, p.vol * 0.18, p.decay * 0.5);

    var src = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    src.buffer = noise();
    bp.type = "bandpass";
    bp.frequency.value = 3500;
    bp.Q.value = 1.2;
    ng.gain.setValueAtTime(p.edge, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.005);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    src.onended = function () { try { src.disconnect(); bp.disconnect(); ng.disconnect(); } catch (e) {} };
    src.start(t);
    src.stop(t + 0.008);
    return true;
  }

  /* the audio clock, or null with no context; start() makes the context (call it from a tap) */
  function now() { return ctx ? ctx.currentTime : null; }
  function start() { return !!ensure(); }
  /* what the phone says sits between the clock and the speaker, in seconds (0 when it does not say) */
  function latency() { return ctx ? (ctx.outputLatency || 0) : 0; }

  return { start: start, now: now, latency: latency, click: click };
})();
