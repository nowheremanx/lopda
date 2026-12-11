/* LoFX: pixelfx effects on the four-tone LCD. MIT License. Copyright (c) 2026 Haowei Wu.
   A trial of what a lo-fx module would be (decisions.md, the pixelfx question): effects keep their own colours and
   light while they draw, then every pixel of the screen, the world under them included, becomes one of the four tones.
   The world is drawn first into a tone buffer (0 ink .. 3 paper, lo-game's numbers); each tone is a grey under the
   effects, so a torch's light really lights the rock around it, and a smoke puff really darkens the floor. Then the
   brightness of each pixel picks its tone, with an ordered dither only where an effect touched the pixel, so the world
   stays flat and the glow and smoke shade.
   Effects are positioned in world pixels; begin() places the frame at the camera, the frame's ox, oy. */
var LoFX = (function () {
  var X = window.PIXELFX;
  /* the grey each tone stands for under the effects, dark to light */
  var GREY = [16, 78, 150, 236];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var BG = new Uint32Array(4);
  for (var i = 0; i < 4; i++) BG[i] = (255 << 24) | (GREY[i] << 16) | (GREY[i] << 8) | GREY[i];
  /* brightness 0..255 to a tone level 0..3 as a float, so the dither can sit between two tones */
  var LEVEL = new Float32Array(256);
  for (var v = 0; v < 256; v++) {
    var t = 0;
    if (v <= GREY[0]) t = 0;
    else if (v >= GREY[3]) t = 3;
    else for (var k = 0; k < 3; k++) if (v <= GREY[k + 1]) { t = k + (v - GREY[k]) / (GREY[k + 1] - GREY[k]); break; }
    LEVEL[v] = t;
  }

  function screen(w, h) {
    var frame = X.createFrame(w, h, 0, 0);
    var bg = new Uint32Array(w * h), rgba = new Uint8ClampedArray(w * h * 4);
    var tones = new Uint8Array(w * h);
    var S = {
      w: w, h: h, frame: frame, tones: tones,
      /* how many pixels away from the plain world tone, in tenths of a tone, before the dither starts */
      dither: true,
      begin: function (camX, camY) {
        X.clearFrame(frame);
        frame.ox = Math.round(camX); frame.oy = Math.round(camY);
      },
      /* tones -> greys -> pixelfx's composite -> tones again */
      finish: function () {
        var n = w * h, C = frame.color, L = frame.light, i, j;
        for (i = 0; i < n; i++) bg[i] = BG[tones[i]];
        X.composite(frame, rgba, bg);
        var dith = S.dither;
        for (i = 0, j = 0; i < n; i++, j += 4) {
          if (!C[i] && !L[i]) continue;   /* untouched: the world's own tone */
          var lum = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
          var lv = LEVEL[lum], tone;
          if (dith) {
            var x = i % w, y = (i / w) | 0;
            tone = Math.floor(lv + (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16);
          } else tone = Math.round(lv);
          tones[i] = tone > 3 ? 3 : tone < 0 ? 0 : tone;
        }
        return tones;
      },
      /* the tone buffer as a lo-game sprite, drawn with g.sprite(S.sprite, 0, 0) */
      sprite: { w: w, h: h, px: tones }
    };
    return S;
  }

  /* An effect in the world: pixelfx's createFx with a world position, a clock you can hold still, and its own scratch
     frame for bounds (where its bright pixels are this frame, for hit tests). */
  function Fx(id, o) {
    var mod = X.fx[id];
    if (!mod) throw new Error("LoFX: no effect " + id);
    o = o || {};
    this.id = id; this.mod = mod; this.meta = mod.meta || {};
    this.x = o.x || 0; this.y = o.y || 0; this.flip = !!o.flip;
    this.opts = { x: 0, y: 0, flip: this.flip, seed: o.seed == null ? 1 : o.seed };
    for (var k in o) if (k !== "x" && k !== "y" && k !== "flip") this.opts[k] = o[k];
    this.fx = X.createFx(mod, this.opts);
    this.t = 0; this.held = !!o.held; this.dead = false;
  }
  Fx.prototype.update = function (dt) {
    if (this.dead || this.held) return;
    this.t += dt;
    this.fx.update(dt);
    if (!this.meta.loop && this.fx.done()) this.dead = true;
  };
  Fx.prototype.restart = function () { this.fx = X.createFx(this.mod, this.opts); this.t = 0; this.dead = false; };
  /* draw into the screen's frame at the world position (pixelfx's painter takes the frame's ox, oy off itself);
     layer "back", "front" or undefined for both */
  Fx.prototype.draw = function (S, layer) {
    if (this.dead) return;
    var o = this.fx.options;
    o.x = this.x; o.y = this.y; o.flip = this.flip;
    this.fx.draw(S.frame, layer);
  };
  /* the box of this effect's pixels at least `min` bright (0-255; 0 means any pixel at all), in world pixels, or null.
     Drawn alone into a scratch frame the size of the effect's canvas. */
  Fx.prototype.bounds = function (min) {
    if (this.dead) return null;
    var sz = this.meta.size || [96, 96], org = this.meta.origin || [sz[0] >> 1, sz[1] >> 1];
    var w = sz[0], h = sz[1];
    if (!this.scratch) this.scratch = X.createFrame(w, h, 0, 0);
    var f = this.scratch; X.clearFrame(f);
    var o = this.fx.options;
    o.x = org[0]; o.y = org[1]; o.flip = this.flip;
    this.fx.draw(f);
    var C = f.color, L = f.light, x0 = w, y0 = h, x1 = -1, y1 = -1;
    min = min || 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = y * w + x, c = C[i], l = L[i];
      if (!c && !l) continue;
      if (min) {
        var a = c >>> 24, b = ((c & 255) * 77 + ((c >>> 8) & 255) * 150 + ((c >>> 16) & 255) * 29) >> 8;
        b = (b * a) / 255 + ((((l & 255) * 77 + ((l >>> 8) & 255) * 150 + ((l >>> 16) & 255) * 29) >> 8));
        if (b < min) continue;
      }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    var dx = this.x - org[0], dy = this.y - org[1];
    return { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx + 1, y1: y1 + dy + 1 };
  };

  /* A body from pixelfx's rig: a pose drawn with its feet at (x, y), facing left when flip. Pixels go in as paint. */
  function body(S, pose, x, y, flip, alpha) {
    var r = X.posed(pose), W = S.w, H = S.h, C = S.frame.color;
    var bx = Math.round(x + (flip ? -(pose.x || 0) : (pose.x || 0))) - S.frame.ox, by = Math.round(y + (pose.y || 0)) - S.frame.oy;
    var skip = alpha != null && alpha < 1 ? Math.round((1 - alpha) * 4) : 0;
    for (var i = 0; i < r.n; i++) {
      var px = flip ? bx - r.xs[i] - 1 : bx + r.xs[i], py = by + r.ys[i];
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      if (skip && ((px + py) & 3) < skip) continue;
      C[py * W + px] = r.color[i];
    }
  }

  return { screen: screen, Fx: Fx, body: body, X: X, GREY: GREY };
})();
