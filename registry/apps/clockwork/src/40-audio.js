/* Cogfall / 发条塔: sound. The effects are synthesized through PAD.sfx's custom voices, so
   nothing samples another game; on a runtime without PAD.music (before 0.11.0) they fall back to
   the named sounds that still exist. No projectile makes a noise: the engine reports hits, kills,
   builds and waves, and the UI calls us on those events. MIT, like the rest of Cogfall. */
var AUDIO = (function () {
  "use strict";

  /* custom voices: soft enough for a phone speaker, short enough for a crowd */
  var SFX = {
    gear: { wave: "triangle", from: 520, to: 660, ms: 55, attack: 2, decay: 48, vol: 0.32 },
    steam: { wave: "noise", from: 900, to: 140, ms: 190, attack: 4, decay: 165, vol: 0.5 },
    pendulum: { wave: "triangle", from: 440, to: 392, ms: 140, attack: 6, decay: 125, vol: 0.4, vibrato: { depth: 0.5, rate: 6 } },
    bolt: { wave: "square", duty: 2, from: 220, to: 110, ms: 70, attack: 1, decay: 60, vol: 0.3 },
    hit: { wave: "noise", from: 700, to: 280, ms: 45, attack: 1, decay: 38, vol: 0.3 },
    /* armour taking the blow: lower and shorter than a hit, a clank rather than a crack */
    block: { wave: "square", duty: 1, from: 180, to: 150, ms: 40, attack: 1, decay: 34, vol: 0.18 },
    kill: { wave: "noise", from: 600, to: 110, ms: 150, attack: 2, decay: 135, vol: 0.42 },
    coin: { wave: "triangle", from: 880, to: 1320, ms: 90, attack: 2, decay: 80, vol: 0.4 },
    build: { wave: "triangle", from: 330, to: 523, ms: 170, attack: 4, decay: 150, vol: 0.45 },
    upgrade: { wave: "triangle", from: 523, to: 880, ms: 200, attack: 4, decay: 180, vol: 0.45 },
    sell: { wave: "triangle", from: 660, to: 330, ms: 140, attack: 3, decay: 120, vol: 0.4 },
    leak: { wave: "triangle", from: 220, to: 98, ms: 520, attack: 8, decay: 470, vol: 0.55 },
    wave: { wave: "triangle", from: 392, to: 784, ms: 300, attack: 8, decay: 270, vol: 0.5 },
    boss: { wave: "noise", from: 240, to: 55, ms: 800, attack: 25, decay: 740, vol: 0.6 },
    rewind: { wave: "triangle", from: 660, to: 440, ms: 75, attack: 4, decay: 62, vol: 0.28 },
    rewindTock: { wave: "triangle", from: 440, to: 523, ms: 85, attack: 4, decay: 72, vol: 0.28 },
    ui: { wave: "triangle", from: 660, to: 660, ms: 28, attack: 1, decay: 24, vol: 0.32 }
  };

  /* names the runtime already owns: these are NOT replaced, so the menu and dialogs keep
     the handheld's own voice; custom sounds are used only for the game's own events */
  var NAMED = { tap: 1, tick: 1, move: 1, ok: 1, err: 1 };

  /* fallback for runtimes older than 0.11.0 (no custom sfx, no music) */
  var FALLBACK = {
    gear: "tick", steam: "hit", pendulum: "miss", bolt: "hit", hit: "hit", block: "tick", kill: "coin",
    coin: "coin", build: "ok", upgrade: "ok", sell: "coin", leak: "err", wave: "ok", boss: "err",
    rewind: "tick", rewindTock: "tick", ui: "tap"
  };

  /* the engine and the UI use a few shorter names for the same event */
  var ALIAS = {
    cannon: "steam", boom: "steam", pulse: "pendulum", shot: "gear", ball: "gear",
    place: "build", buy: "build", no: "err", select: "tap"
  };

  var lastAt = [], lastSame = {}, nowTrack = null;
  var MAX_PER_SEC = 12, SAME_MS = 60;

  function now() {
    if (typeof performance !== "undefined" && performance.now) return performance.now();
    return Date.now();
  }
  function pad() {
    return typeof PAD !== "undefined" && PAD ? PAD : null;
  }
  function custom() {
    var p = pad();
    return !!(p && p.sfx && p.music);
  }

  function sfx(name) {
    name = ALIAS[name] || name;
    var t = now();
    while (lastAt.length && t - lastAt[0] >= 1000) lastAt.shift();
    if (lastAt.length >= MAX_PER_SEC) return false;
    if (lastSame[name] != null && t - lastSame[name] < SAME_MS) return false;
    lastAt.push(t);
    lastSame[name] = t;

    var p = pad();
    if (!p || !p.sfx) return false;
    if (NAMED[name]) { p.sfx(name); return true; }
    var voice = SFX[name];
    if (!voice) return false;
    if (custom()) {
      p.sfx(voice);
      if (name === "rewind" && typeof setTimeout === "function") {
        /* The delayed second strike makes the rewind a tick-tock instead of a single pitch bend. */
        setTimeout(function () { sfx("rewindTock"); }, 90);
      }
      return true;
    }
    var fb = FALLBACK[name];
    if (fb) { p.sfx(fb); return true; }
    return false;
  }

  function music(track) {
    if (nowTrack === track) return false;          /* only scene changes restart a track */
    var song = typeof CLOCK_MUSIC !== "undefined" && CLOCK_MUSIC ? CLOCK_MUSIC[track] : null;
    if (!song) return false;
    nowTrack = track;
    var p = pad();
    if (!p || !p.music || !p.music.play) return false;
    p.music.play(song, { loop: true });
    return true;
  }

  function stopMusic() {
    nowTrack = null;
    var p = pad();
    if (p && p.music && p.music.stop) p.music.stop();
  }

  return {
    VERSION: "1.0.0",
    sfx: sfx,
    music: music,
    stopMusic: stopMusic,
    MAX_PER_SEC: MAX_PER_SEC,
    SAME_MS: SAME_MS,
    names: function () { return Object.keys(SFX); },
    track: function () { return nowTrack; }
  };
})();
