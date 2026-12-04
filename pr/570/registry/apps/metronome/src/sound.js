/* 节拍器 / Beat Grid: the app's own soft woodblock, copied from the strum app's click (registry/apps/guitar-strum),
   not imported. A sine drops a few semitones in 25 ms with a short decay, plus a very short lowpassed noise tick for
   the wooden attack. No square or sawtooth wave anywhere: docs/decisions.md section 84.
   Four kinds: strong is the highest and loudest, normal next, weak softer; a subdivision cell is softer, shorter and a
   little lower, so it reads as "inside the beat". The app's own AudioContext, made on the first tap. It does not follow
   the runtime's volume, so the levels stay quiet. */
var Sound = (function () {
  "use strict";
  var ctx = null, master = null, noiseBuf = null;
  var KINDS = {
    strong: { hz: 1175, vol: 0.50, decay: 0.070, tick: 0.060 },
    normal: { hz: 880,  vol: 0.32, decay: 0.060, tick: 0.040 },
    weak:   { hz: 660,  vol: 0.17, decay: 0.050, tick: 0.024 },
    sub:    { hz: 760,  vol: 0.10, decay: 0.035, tick: 0.016 }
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

  function click(when, kind) {
    var c = ensure();
    if (!c) return false;
    var p = KINDS[kind] || KINDS.normal;
    /* a pump that stalled can ask for a past moment: play it now rather than throw */
    var t = Math.max(when, c.currentTime + 0.001);
    var o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(p.hz, t);
    o.frequency.exponentialRampToValueAtTime(p.hz * 0.8, t + 0.025);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p.vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.003 + p.decay);
    o.connect(g);
    g.connect(master);
    o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    o.start(t);
    o.stop(t + p.decay + 0.025);

    var src = c.createBufferSource(), lp = c.createBiquadFilter(), ng = c.createGain();
    src.buffer = noise();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    lp.Q.value = 0.7;
    ng.gain.value = p.tick;
    src.connect(lp);
    lp.connect(ng);
    ng.connect(master);
    src.onended = function () { try { src.disconnect(); lp.disconnect(); ng.disconnect(); } catch (e) {} };
    src.start(t);
    src.stop(t + 0.02);
    return true;
  }

  /* the audio clock, or null with no context; start() makes the context (call it from a tap) */
  function now() { return ctx ? ctx.currentTime : null; }
  function start() { return !!ensure(); }
  /* what the phone says sits between the clock and the speaker, in seconds (0 when it does not say) */
  function latency() { return ctx ? (ctx.outputLatency || 0) : 0; }

  return { start: start, now: now, latency: latency, click: click };
})();
