/* Cogfall / 发条塔: the renderer. It reads CLOCK_ART (21-art-pack.js) and draws with lo-game's
   four-tone surface. No sprite lives here: a later artist replaces the pack, not this file.
   MIT, like the rest of Cogfall. */
var ART = (function () {
  "use strict";

  var VERSION = "1.0.0";
  var PW = 208, PH = 192;
  var built = false, cfg = null;
  var towerArts = {}, enemyArts = {}, fxFrames = {}, iconArts = {}, faceArt = null;
  var floorCache = {}, floorArtCache = {};
  var missing = {}, warned = 0;

  function warnMissing(key) {
    if (missing[key]) return;
    missing[key] = true;
    warned++;
    if (typeof console !== "undefined" && console.warn) console.warn("Clockwork art missing: " + key);
  }
  function placeholder() {
    /* a generated 8 x 8 hatch, not a sprite literal: visible, obviously not art, never a crash */
    var rows = [];
    for (var y = 0; y < 8; y++) {
      var row = "";
      for (var x = 0; x < 8; x++) {
        var edge = x === 0 || y === 0 || x === 7 || y === 7;
        var diag = ((x + y) & 3) === 0 || ((x - y + 8) & 3) === 0;
        row += edge ? "0" : diag ? "0" : ((x + y) & 1) ? "2" : "1";
      }
      rows.push(row);
    }
    return LoGame.sprite(rows);
  }
  function spriteOf(rows, key) {
    if (!rows || !rows.length) { warnMissing(key); return placeholder(); }
    try { return LoGame.sprite(rows); }
    catch (e) { warnMissing(key + " (" + e.message + ")"); return placeholder(); }
  }
  function entryFrames(entry, key) {
    if (!entry || !entry.frames || !entry.frames.length) {
      warnMissing(key);
      return { frames: [placeholder()], anchor: [4, 8] };
    }
    var out = [];
    for (var i = 0; i < entry.frames.length; i++) out.push(spriteOf(entry.frames[i], key + ".frame" + i));
    var a = entry.anchor || [4, 8];
    return { frames: out, anchor: [a[0] | 0, a[1] | 0] };
  }

  function planMap() {
    return {
      art: "floor",
      path: [[0, 11, 11, 11], [11, 10, 11, 8], [10, 8, 1, 8], [1, 7, 1, 5], [2, 5, 11, 5], [11, 4, 11, 3], [10, 3, 6, 3]],
      slots: [[8, 0], [10, 0], [4, 1], [8, 2], [10, 2], [12, 2], [5, 3], [0, 4], [2, 4], [7, 4], [9, 4], [12, 4],
        [0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [10, 6], [12, 6], [0, 8], [12, 8], [2, 9], [4, 9], [6, 9], [8, 9], [10, 9], [0, 10], [12, 10]]
    };
  }

  function buildFloors() {
    var maps = (cfg && cfg.maps) || { floor: planMap() };
    Object.keys(maps).forEach(function (id) {
      var map = maps[id] || planMap();
      var key = map.art || id;
      var painter = CLOCK_ART.floor && CLOCK_ART.floor[key];
      var px = new Uint8Array(PW * PH);
      px.fill(1);
      if (typeof painter === "function") {
        try { painter(px, PW, PH, map); }
        catch (e) { warnMissing("floor." + key + " (" + e.message + ")"); }
      } else {
        warnMissing("floor." + key);
        for (var y = 0; y < PH; y++) for (var x = 0; x < PW; x++) if ((x + y) & 7) px[y * PW + x] = 0;
      }
      floorCache[id] = { w: PW, h: PH, px: px };
      if (!floorArtCache[key]) floorArtCache[key] = floorCache[id];
    });
  }

  function init(config) {
    cfg = config || null;
    built = true;
    missing = {}; warned = 0;

    towerArts = {};
    var towers = (CLOCK_ART && CLOCK_ART.towers) || {};
    var ids = (cfg && cfg.towers && Object.keys(cfg.towers)) || Object.keys(towers);
    ids.forEach(function (kind) {
      var entry = towers[kind];
      if (!entry) { warnMissing("towers." + kind); towerArts[kind] = { levels: [{ frames: [placeholder()], anchor: [4, 8] }] }; return; }
      var levels = [];
      (entry.levels || []).forEach(function (level, li) {
        levels.push(entryFrames(level, "towers." + kind + ".level" + (li + 1)));
      });
      if (!levels.length) { warnMissing("towers." + kind + ".levels"); levels.push({ frames: [placeholder()], anchor: [4, 8] }); }
      towerArts[kind] = { levels: levels };
    });

    enemyArts = {};
    var enemies = (CLOCK_ART && CLOCK_ART.enemies) || {};
    var eids = (cfg && cfg.enemies && Object.keys(cfg.enemies)) || Object.keys(enemies);
    eids.forEach(function (kind) {
      var entry = enemies[kind];
      if (!entry) { warnMissing("enemies." + kind); enemyArts[kind] = { frames: [placeholder()], anchor: [4, 8] }; return; }
      enemyArts[kind] = entryFrames(entry, "enemies." + kind);
    });

    fxFrames = {};
    var fx = (CLOCK_ART && CLOCK_ART.fx) || {};
    Object.keys(fx).forEach(function (kind) { fxFrames[kind] = entryFrames(fx[kind], "fx." + kind); });

    iconArts = {};
    var icons = (CLOCK_ART && CLOCK_ART.icons) || {};
    Object.keys(icons).forEach(function (kind) { iconArts[kind] = spriteOf(icons[kind], "icons." + kind); });

    faceArt = spriteOf(CLOCK_ART && CLOCK_ART.clockFace, "clockFace");

    floorCache = {}; floorArtCache = {};
    buildFloors();
  }

  function ensure() { if (!built) init(cfg); }

  function floorSprite(mapId) {
    ensure();
    var id = mapId;
    if (id == null) {
      var maps = (cfg && cfg.maps) || {};
      id = Object.keys(maps)[0] || "floor";
    }
    if (floorCache[id]) return floorCache[id];
    var map = cfg && cfg.maps && cfg.maps[id];
    if (!map) { map = planMap(); }
    var key = map.art || id;
    if (floorArtCache[key]) { floorCache[id] = floorArtCache[key]; return floorCache[id]; }
    buildFloors();
    if (!floorCache[id]) floorCache[id] = floorArtCache[key] || { w: PW, h: PH, px: new Uint8Array(PW * PH) };
    return floorCache[id];
  }

  function levelArt(kind, level) {
    var t = towerArts[kind];
    if (!t) { warnMissing("towers." + kind); return { frames: [placeholder()], anchor: [4, 8] }; }
    var i = Math.max(0, Math.min(t.levels.length - 1, (level | 0) - 1));
    return t.levels[i];
  }

  function frameOf(entry, frame) {
    var n = entry.frames.length;
    var f = ((frame | 0) % n + n) % n;
    return entry.frames[f];
  }

  function tower(g, kind, level, frame, x, y, opts) {
    ensure();
    opts = opts || {};
    var art = levelArt(kind, level), sp = frameOf(art, frame);
    var ax = art.anchor[0], ay = art.anchor[1];
    var o = {};
    if (opts.flash) o.color = 3;
    else if (opts.dim) o.map = [0, 0, 1, 2];
    g.sprite(sp, Math.round(x) - ax, Math.round(y) - ay, o);
  }

  function towerStamp(g, kind, x, y, scale, opts) {
    ensure();
    var art = levelArt(kind, 1), sp = art.frames[0], step, w, h, sx, sy, tone, size;
    opts = opts || {};
    scale = scale || 1;
    step = scale < 1 ? Math.round(1 / scale) : 1;
    size = scale < 1 ? 1 : scale;
    w = Math.ceil(sp.w / step); h = Math.ceil(sp.h / step);
    for (var oy = 0; oy < h; oy++) for (var ox = 0; ox < w; ox++) {
      sx = Math.min(sp.w - 1, ox * step);
      sy = Math.min(sp.h - 1, oy * step);
      tone = sp.px[sy * sp.w + sx];
      if (tone === 255) continue;
      if (opts.dither && ((ox + oy) & 1)) continue;
      g.rect(Math.round(x) + ox * size, Math.round(y) + oy * size, size, size,
        opts.tone == null ? tone : opts.tone);
    }
    return { w: w * size, h: h * size };
  }

  function enemy(g, kind, frame, x, y, opts) {
    ensure();
    opts = opts || {};
    var art = enemyArts[kind];
    if (!art) { warnMissing("enemies." + kind); art = { frames: [placeholder()], anchor: [4, 8] }; }
    if (opts.slow) {
      var sy = Math.round(y) - 1;
      g.dither(Math.round(x) - 5, sy, 11, 3, 2, 2);
    }
    if (opts.alpha != null && opts.alpha <= 0.15) return;
    var sp = frameOf(art, frame);
    var o = {};
    if (opts.flash) o.color = 3;
    else if (opts.alpha != null && opts.alpha < 0.55) o.map = [0, 0, 1, 2];
    else if (opts.alpha != null && opts.alpha < 0.85) o.map = [0, 1, 1, 2];
    g.sprite(sp, Math.round(x) - art.anchor[0], Math.round(y) - art.anchor[1], o);
  }

  function fx(g, kind, frame, x, y, opts) {
    ensure();
    opts = opts || {};
    var art = fxFrames[kind];
    if (!art) { warnMissing("fx." + kind); art = { frames: [placeholder()], anchor: [4, 4] }; }
    var sp = frameOf(art, frame);
    var o = opts.tone == null ? {} : { color: opts.tone };
    if (opts.flip) o.flip = true;
    g.sprite(sp, Math.round(x) - art.anchor[0], Math.round(y) - art.anchor[1], o);
  }

  function shot(g, kind, x, y, angle, frame) {
    ensure();
    var flip = Math.cos(angle == null ? 0 : angle) < 0;
    if (kind === "bolt" || kind === "boltBeam" || kind === "beam") {
      fx(g, kind === "beam" ? "beam" : "bolt", frame, x, y, { flip: flip });
      return;
    }
    if (kind === "cannon" || kind === "steam" || kind === "ball") {
      fx(g, "ball", frame, x, y);
      return;
    }
    /* the gear shot: the pack's turning four-tooth wheel */
    fx(g, "gear", frame, x, y);
  }

  function muzzle(g, kind, x, y, tx, ty, frame) {
    ensure();
    var a = Math.atan2(ty - y, tx - x);
    var f = ((frame | 0) % 3 + 3) % 3;
    var d = kind === "bolt" || kind === "beam" ? 2 : 3;
    fx(g, "muzzle", f, x + Math.cos(a) * d, y + Math.sin(a) * d, { flip: Math.cos(a) < 0 });
  }

  function ring(g, cx, cy, r, tone) {
    if (CLOCK_ART && typeof CLOCK_ART.ring === "function") { CLOCK_ART.ring(g, cx, cy, r, tone); return; }
    warnMissing("ring");
  }

  function icon(g, name, x, y, tone) {
    ensure();
    var sp = iconArts[name];
    if (!sp) { warnMissing("icons." + name); sp = placeholder(); }
    g.sprite(sp, Math.round(x), Math.round(y), tone == null ? {} : { color: tone });
  }

  /* the great clock: the health bar, the wave timer and the failure screen in one 48 x 48 face */
  function clock(g, state, progress, opts) {
    ensure();
    state = state || {};
    opts = opts || {};
    var lives = Math.max(0, Math.min(12, state.lives == null ? 12 : state.lives));
    var dead = !!opts.dead || lives <= 0;
    var p = progress == null ? 0 : progress;
    p = ((p % 1) + 1) % 1;
    g.sprite(faceArt, 80, 24);
    var cx = 104, cy = 48, i, a, x0, y0, x1, y1;
    for (i = 0; i < 12; i++) {
      a = -Math.PI / 2 + i * Math.PI / 6;
      var lit = i < lives;
      x0 = cx + Math.cos(a) * 17; y0 = cy + Math.sin(a) * 17;
      x1 = cx + Math.cos(a) * 20.5; y1 = cy + Math.sin(a) * 20.5;
      g.line(x0, y0, x1, y1, lit ? 0 : 2);
      if (lit) {
        g.line(x0 + Math.cos(a + Math.PI / 2), y0 + Math.sin(a + Math.PI / 2),
          x1 + Math.cos(a + Math.PI / 2), y1 + Math.sin(a + Math.PI / 2), 0);
      }
    }
    if (dead) {
      /* stopped at twelve, with the last ticks gone dark */
      g.line(cx, cy, cx, cy - 14, 0);
      g.line(cx, cy, cx, cy - 9, 2);
      g.line(cx - 1, cy, cx - 1, cy - 13, 0);
      g.circle(cx, cy, 2, 0, true); g.pixel(cx, cy, 3);
    } else {
      var hourA = -Math.PI / 2 + (lives / 12) * Math.PI * 2;
      var minA = -Math.PI / 2 + p * Math.PI * 2;
      g.line(cx, cy, cx + Math.cos(hourA) * 9, cy + Math.sin(hourA) * 9, 0);
      g.line(cx, cy, cx + Math.cos(hourA) * 8, cy + Math.sin(hourA) * 8, 0);
      g.line(cx, cy, cx + Math.cos(minA) * 15, cy + Math.sin(minA) * 15, 0);
      g.line(cx + 1, cy, cx + 1 + Math.cos(minA) * 14, cy + Math.sin(minA) * 14, 0);
      g.line(cx, cy, cx - Math.cos(minA) * 4, cy - Math.sin(minA) * 4, 0);
      var secA = -Math.PI / 2 + p * Math.PI * 4;
      g.line(cx, cy, cx + Math.cos(secA) * 18, cy + Math.sin(secA) * 18, 2);
      g.circle(cx, cy, 2, 0, true); g.pixel(cx, cy, 3);
    }
    if (lives <= 3 && lives > 0) {
      g.line(cx + 2, cy - 12, cx - 3, cy - 5, 0); g.line(cx - 3, cy - 5, cx + 2, cy - 1, 0);
      g.line(cx - 10, cy + 8, cx - 5, cy + 4, 0); g.line(cx - 5, cy + 4, cx - 8, cy - 2, 0);
    }
    if (lives <= 1) {
      g.line(cx + 11, cy + 3, cx + 6, cy + 8, 0); g.line(cx + 6, cy + 8, cx + 9, cy + 13, 0);
      g.line(cx - 13, cy - 6, cx - 9, cy - 9, 0);
    }
    if (dead) {
      /* the stopped clock reads as a dead screen, not just a number */
      g.dither(82, 26, 44, 44, 1, 1);
      g.line(cx - 8, cy - 8, cx + 8, cy + 8, 0);
      g.line(cx - 8, cy + 8, cx + 8, cy - 8, 0);
    }
  }

  function coverArt() {
    var c = CLOCK_ART && CLOCK_ART.cover;
    if (!c || !c.px) { warnMissing("cover"); return { w: 160, h: 240, px: new Uint8Array(160 * 240), fps: 12 }; }
    var art = { w: c.w || 160, h: c.h || 240, px: new Uint8Array(c.px), fps: c.fps || 18 };
    if (typeof c.paint === "function") art.paint = function (px, t) { c.paint(px, t); };
    return art;
  }

  function coverCardArt() {
    var c = CLOCK_ART && CLOCK_ART.coverCard;
    if (!c || !c.px) { warnMissing("coverCard"); return { w: 160, h: 160, px: new Uint8Array(160 * 160), fps: 12 }; }
    var art = { w: c.w || 160, h: c.h || 160, px: new Uint8Array(c.px), fps: c.fps || 18 };
    if (typeof c.paint === "function") art.paint = function (px, t) { c.paint(px, t); };
    return art;
  }

  /* the stage around the world (lo-game's bands); 30-ui calls this when present */
  function bands(s, stage) {
    if (CLOCK_ART && typeof CLOCK_ART.bands === "function") { CLOCK_ART.bands(s, stage); return; }
    s.clear(s.INK);
    if (stage.y > 0) s.rect(0, 0, stage.w, stage.y, s.INK);
    if (stage.h > stage.y + stage.worldH) s.rect(0, stage.y + stage.worldH, stage.w, stage.h - stage.y - stage.worldH, s.INK);
    if (stage.x > 0) s.rect(0, 0, stage.x, stage.h, s.INK);
    if (stage.w > stage.x + stage.worldW) s.rect(stage.x + stage.worldW, 0, stage.w - stage.x - stage.worldW, stage.h, s.INK);
  }

  /* a developer strip: every configured frame, five seconds a page, for ?artcheck */
  function artCheck(g, config, time) {
    ensure();
    var c = config || cfg || {};
    var towerIds = Object.keys((c.towers) || towerArts);
    var enemyIds = Object.keys((c.enemies) || enemyArts);
    var pages = [];

    pages.push(function () {
      var mapId = Object.keys(c.maps || {})[0];
      var f = floorSprite(mapId);
      g.clear(3);
      g.text("FLOOR " + f.w + "x" + f.h, 3, 2, { color: 0 });
      g.sprite(f, 0, 24);
    });

    towerIds.forEach(function (kind) {
      pages.push(function () {
        g.clear(3);
        g.text("TOWER " + kind.toUpperCase(), 3, 2, { color: 0 });
        var art = towerArts[kind];
        if (!art) return;
        for (var li = 0; li < art.levels.length; li++) {
          var y = 42 + li * 62;
          g.text("L" + (li + 1), 3, y - 30, { color: 1 });
          var frames = art.levels[li].frames;
          for (var fi = 0; fi < frames.length; fi++) {
            var x = 54 + fi * 34;
            g.frame(x - 16, y - 26, 32, 32, 2);
            tower(g, kind, li + 1, fi, x, y, {});
            g.text("" + (fi + 1), x - 2, y + 3, { color: 1 });
          }
        }
      });
    });

    function enemyPage(ids, title) {
      pages.push(function () {
        g.clear(3);
        g.text(title, 3, 2, { color: 0 });
        for (var i = 0; i < ids.length; i++) {
          var kind = ids[i];
          var col = i % 3, row = Math.floor(i / 3);
          var x = 34 + col * 68, y = 52 + row * 72;
          g.text(kind, x - 24, y - 36, { color: 1 });
          var art = enemyArts[kind];
          if (!art) continue;
          for (var fi = 0; fi < art.frames.length; fi++) {
            g.frame(x - 14 + fi * 18, y - 26, 17, 32, 2);
            enemy(g, kind, fi, x + fi * 18, y, {});
          }
        }
      });
    }
    var small = [], bosses = [];
    enemyIds.forEach(function (k) { if (/^boss/.test(k)) bosses.push(k); else small.push(k); });
    enemyPage(small, "ENEMIES");
    enemyPage(bosses, "BOSSES");

    pages.push(function () {
      g.clear(3);
      g.text("FX", 3, 2, { color: 0 });
      var ids = Object.keys(fxFrames);
      for (var i = 0; i < ids.length; i++) {
        var kind = ids[i], row = i % 8, col = Math.floor(i / 8);
        var x = 18 + col * 92, y = 30 + row * 26;
        g.text(kind, x, y - 10, { color: 1 });
        var art = fxFrames[kind];
        for (var fi = 0; fi < Math.min(4, art.frames.length); fi++) {
          g.frame(x + 30 + fi * 16, y - 8, 15, 18, 2);
          fx(g, kind, fi, x + 37 + fi * 16, y + 1, {});
        }
      }
    });

    pages.push(function () {
      g.clear(3);
      g.text("ICONS", 3, 2, { color: 0 });
      var ids = Object.keys(iconArts);
      for (var i = 0; i < ids.length; i++) {
        var col = i % 4, row = Math.floor(i / 4);
        var x = 9 + col * 50, y = 25 + row * 34;
        g.frame(x - 2, y - 2, 12, 12, 2);
        icon(g, ids[i], x, y);
        g.text(ids[i].slice(0, 5), x - 3, y + 12, { color: 1 });
      }
    });

    pages.push(function () {
      g.clear(3);
      g.text("CLOCK FACE + STATES", 3, 2, { color: 0 });
      g.sprite(faceArt, 8, 32);
      g.text("face", 10, 84, { color: 1 });
      var states = [{ lives: 12, p: 0.1, dead: false, label: "12" },
        { lives: 6, p: 0.55, dead: false, label: "6" },
        { lives: 1, p: 0.9, dead: false, label: "1" },
        { lives: 0, p: 0, dead: true, label: "stop" }];
      for (var i = 0; i < states.length; i++) {
        var col = i % 2, row = Math.floor(i / 2);
        var bx = 72 + col * 66, by = 32 + row * 88;
        g.frame(bx - 2, by - 2, 50, 50, 2);
        g.clip(bx, by, 48, 48);
        g.origin(bx - 80, by - 24);
        clock(g, { lives: states[i].lives }, states[i].p, { dead: states[i].dead });
        g.origin(0, 0);
        g.clip();
        g.text(states[i].label, bx + 20, by + 52, { color: 1 });
      }
      g.clip();
    });

    var page = Math.floor((time || 0) / 5) % pages.length;
    pages[page]();
  }

  return {
    VERSION: VERSION,
    init: init,
    floor: floorSprite,
    tower: tower,
    towerStamp: towerStamp,
    enemy: enemy,
    fx: fx,
    shot: shot,
    muzzle: muzzle,
    ring: ring,
    icon: icon,
    clock: clock,
    cover: coverArt,
    coverCard: coverCardArt,
    bands: bands,
    artCheck: artCheck,
    missingKeys: function () { return Object.keys(missing); },
    warned: function () { return warned; }
  };
})();
