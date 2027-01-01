/* The pasture and everything around the animals: sky, hills, mill, fence, grass, trough, pond, plants, the hood,
   the keys and the paper sheets. One canvas pixel is one world pixel; the still life is painted once and kept
   until the light, the grass or the weeds change enough. All in the four tones; dither only for distance and cloud. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.tank = (function () {
  var P = 0, M = 1, D = 2, I = 3, pen = DF.pen, T = DF.T;
  var DAYLIGHT = [P, M, D, I], NIGHT = [M, D, I, I];
  var B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function hash(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
  function lit(x, y, lv) { return (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < lv; }
  function dith(lv, a, b) { return function (x, y) { return lit(x, y, lv) ? b : a; }; }
  function box(s, x, y, w, h, c) { pen.poly(s, [x, y, x + w, y, x + w, y + h, x, y + h], c); }

  /* ---- letters: lopix12 at twice its size, from the title's own font block ---- */
  var GLYPH = {}, K = 2;
  function glyph(ch) {
    if (GLYPH[ch]) return GLYPH[ch];
    var F = typeof LoTitle !== "undefined" && LoTitle.fontData ? LoTitle.fontData() : null;
    var src = F && (F.glyphs[ch] || F.glyphs["?"]), g = { w: 5, h: 13, m: null };
    if (src) {
      var cut = src.indexOf(":"), raw = atob(src.slice(cut + 1));
      g.w = +src.slice(0, cut); g.h = F.cell; g.m = [];
      for (var i = 0; i < g.w * g.h; i++) g.m.push((raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1);
    }
    return (GLYPH[ch] = g);
  }
  function width(str) { var w = 0, a = Array.from(String(str)); for (var i = 0; i < a.length; i++) w += glyph(a[i]).w * K; return w; }
  function text(s, str, x, y, c) {
    var a = Array.from(String(str)); x = Math.round(x); y = Math.round(y);
    for (var i = 0; i < a.length; i++) {
      var g = glyph(a[i]);
      if (g.m) for (var yy = 0; yy < g.h; yy++) for (var xx = 0; xx < g.w; xx++) if (g.m[yy * g.w + xx])
        for (var q = 0; q < K * K; q++) pen.set(s, x + xx * K + q % K, y + yy * K + (q / K | 0), c);
      x += g.w * K;
    }
  }
  function middle(s, str, cx, cy, c) { text(s, str, cx - width(str) / 2, cy - 12, c); }

  /* ---- where things are ---- */
  function layout(W, H, u) {
    u = u || 1;
    var keyH = Math.round(48 * u), hood = 30, floor = H - keyH - 24, top = hood + 16;
    var horizon = Math.round(top + (floor - top) * 0.34);
    var L = { W: W, H: H, u: u, hood: hood, top: top, horizon: horizon, fieldTop: horizon + 30, floor: floor, keyY: H - keyH, keyH: keyH, keys: [] };
    var kw = (W - 6 * 4) / 5, i;
    for (i = 0; i < 5; i++) L.keys.push({ x: 4 + i * (kw + 4), y: L.keyY + 4, w: kw, h: keyH - 8 });
    L.scale = DF.clamp(Math.min(W / 346, (floor - top) / 380), 0.8, 1.5);
    var s = L.scale;
    L.trough = { x: 10, y: horizon + 15, w: Math.round(44 + 18 * s), h: Math.round(16 + 5 * s) };
    L.pond = { x: Math.round(W * 0.80), y: Math.round(floor - (floor - horizon) * 0.24), rx: Math.round(W * 0.15), ry: Math.round(Math.min(26, (floor - horizon) * 0.14)) };
    L.mill = { x: Math.round(W * 0.18), y: horizon - Math.round(22 * s), r: Math.round(15 * s) };
    return L;
  }

  /* ---- still life: sky, sun or moon, hills, grass, fence, mill tower, foreground ---- */
  function weedClump(s, x, y, k, C) {
    for (var i = 0; i < 5; i++) {
      var a = (i - 2) * 0.35, h = (5 + (i % 2) * 3) * k / 5 * 1.6;
      pen.line(s, x + (i - 2) * 1.5, y, x + (i - 2) * 1.5 + Math.sin(a) * h * 0.8, y - h, i % 2 ? C[I] : C[D]);
    }
    pen.disc(s, x, y, k * 0.6, k * 0.35, C[I]);
  }
  var still = { key: "", px: null };
  function scenery(L, on, gBand, wBand) {
    var key = [L.W, L.H, on, gBand, wBand].join();
    if (still.key === key) return still.px;
    var s = pen.surface(L.W, L.H, P), C = on ? DAYLIGHT : NIGHT, W = L.W, i, x, y;
    var hor = L.horizon, top = L.top, fh = Math.round((hor - top) * 0.34), nh = Math.round((hor - top) * 0.22);
    box(s, 0, L.hood, W, L.H - L.hood, C[P]);
    /* sun by day, crescent moon and stars by night */
    var sx = W * 0.80, sy = top + Math.round((hor - top) * 0.30);
    if (on) {
      var sr = Math.max(9, Math.round(W * 0.034));
      pen.disc(s, sx, sy, sr + 3, sr + 3, C[M]);
      pen.disc(s, sx, sy, sr + 1, sr + 1, C[P]);
      pen.disc(s, sx, sy, sr - 2, sr - 2, C[M]);
      pen.disc(s, sx, sy, sr - 4, sr - 4, C[P]);
    } else {
      var mr = Math.max(7, Math.round(W * 0.028));
      pen.disc(s, sx, sy, mr, mr, P);
      pen.disc(s, sx + mr * 0.55, sy - mr * 0.3, mr * 0.88, mr * 0.88, C[P]);
      for (i = 0; i < 16; i++) {
        var stx = Math.round(hash(i, 11) * (W - 16) + 8), sty = Math.round(top + 6 + hash(i, 12) * (hor - top - 30));
        if (Math.abs(stx - sx) < mr + 4 && Math.abs(sty - sy) < mr + 4) continue;
        pen.set(s, stx, sty, P);
        if (i % 3 === 0) { pen.set(s, stx - 1, sty, P); pen.set(s, stx + 1, sty, P); pen.set(s, stx, sty - 1, P); pen.set(s, stx, sty + 1, P); }
      }
    }
    /* rolling hills: the far ones a light dither, the near ones solid, then the field */
    function hills(up, k, seed) {
      var o = [0, hor + 2];
      for (x = 0; x <= W + 6; x += 6) o.push(x, hor - up + (Math.sin(x * 0.021 + seed) * 10 + Math.sin(x * 0.055 + seed * 2) * 4) * k);
      o.push(W + 6, hor + 2);
      return o;
    }
    pen.poly(s, hills(fh, 0.7, 1.2), dith(0.1875, C[P], C[M]));
    pen.poly(s, hills(nh, 0.8, 3.4), C[M]);
    /* field */
    box(s, 0, hor, W, L.keyY - hor, C[M]);
    pen.poly(s, [0, hor, W, hor, W, hor + 9, 0, hor + 9], dith(0.5, C[M], C[D]));
    /* grass tufts: how many depends on how green the field is */
    var dens0 = gBand / 16;
    for (y = hor + 12; y < L.floor + 12; y += 8) for (x = ((y / 8 | 0) % 2) * 6 - 4; x < W; x += 12) {
      var h1 = hash(x * 0.37 + y * 0.11, 3), h2 = hash(x * 0.13 + y * 0.29, 7);
      if (h1 > dens0 * (0.45 + 0.55 * (y - hor) / Math.max(1, L.floor - hor))) continue;
      var bx = x + h2 * 7, by = y + h1 * 4, bh = 3 + h2 * 3, tone = h2 > 0.45 ? C[P] : C[D];
      pen.line(s, bx, by, bx - 1.5, by - bh, tone);
      pen.line(s, bx, by, bx + 1.5, by - bh * 0.85, tone);
    }
    for (i = 0; i < wBand; i++) weedClump(s, hash(i, 51) * (W - 30) + 15, hor + 18 + hash(i, 52) * (L.floor - hor - 18), 4 + hash(i, 53) * 5, C);
    /* the mill tower at the horizon */
    var m = L.mill;
    pen.poly(s, [m.x - 5, hor + 2, m.x + 5, hor + 2, m.x + 3, m.y - 1, m.x - 3, m.y - 1], C[D]);
    pen.poly(s, [m.x - 3, hor + 2, m.x + 1, hor + 2, m.x + 1, m.y + 1, m.x - 2, m.y + 1], C[I]);
    pen.line(s, m.x - 4, m.y - 1, m.x + 4, m.y - 1, C[I]);
    /* the fence along the back of the field */
    var fy = hor + 2;
    for (i = 0; i * 34 < W + 20; i++) {
      var px = 12 + i * 34;
      box(s, px - 1, fy - 13, 3, 25, C[D]);
      box(s, px - 1, fy - 13, 3, 2, C[I]);
      box(s, px - 1, fy + 10, 3, 2, C[I]);
      pen.line(s, px, fy - 11, px, fy + 9, C[M]);
    }
    box(s, 0, fy - 7, W, 2, C[D]); pen.line(s, 0, fy - 7, W, fy - 7, C[I]);
    box(s, 0, fy + 5, W, 2, C[D]); pen.line(s, 0, fy + 5, W, fy + 5, C[I]);
    /* the dark fringe at the very front, where the keys start */
    box(s, 0, L.floor + 10, W, L.keyY - L.floor - 10, C[D]);
    for (x = -4; x < W + 8; x += 5) {
      var bh2 = 5 + hash(x, 23) * 7;
      pen.line(s, x, L.floor + 11, x + (hash(x, 24) - 0.5) * 5, L.floor + 11 - bh2, hash(x, 25) > 0.5 ? C[M] : C[I]);
    }
    still.key = key; still.px = s.px;
    return s.px;
  }

  /* ---- things that move on their own: clouds, mill sails, birds, water ---- */
  function cloud(s, x, y, w, seed, C) {
    var pts = [], n = 10, i, a;
    for (i = 0; i < n; i++) {
      a = i / n * 2 * Math.PI;
      var r = 0.72 + 0.28 * Math.abs(Math.sin(i * 1.7 + seed));
      pts.push(x + Math.cos(a) * w * 0.5 * (0.9 + 0.2 * r), y + Math.sin(a) * w * 0.16 * r);
    }
    pen.poly(s, pen.smooth(pts, 5, true), dith(0.25, C[P], C[M]));
  }
  function clouds(s, L, t, C) {
    var skyH = L.horizon - L.top;
    for (var i = 0; i < 4; i++) {
      var sp = 3 + (i % 2) * 2, w = 34 + hash(i, 61) * 26, y = L.top + 10 + hash(i, 62) * skyH * 0.40;
      var x = ((t * sp + i * 97) % (L.W + w + 40)) - w - 20;
      cloud(s, x, y, w, i, C);
    }
  }
  function mill(s, L, t, C) {
    var m = L.mill, a0 = t * 0.7, i;
    pen.disc(s, m.x, m.y, 2.5, 2.5, C[I]);
    for (i = 0; i < 4; i++) {
      var a = a0 + i * Math.PI / 2, cx = Math.cos(a), sy = Math.sin(a), px = -sy, py = cx;
      var ex = m.x + cx * m.r, ey = m.y + sy * m.r, w = m.r * 0.34;
      var sx0 = m.x + cx * m.r * 0.42, sy0 = m.y + sy * m.r * 0.42;
      pen.line(s, m.x, m.y, ex, ey, C[I]);
      pen.poly(s, [sx0 + px * 1.5, sy0 + py * 1.5, ex + px * w, ey + py * w, ex + px * (w + 2.5), ey + py * (w + 2.5), sx0 + px * 4, sy0 + py * 4], C[D]);
      pen.line(s, ex + px * w, ey + py * w, ex + px * (w + 2.5), ey + py * (w + 2.5), C[I]);
    }
  }
  function birds(s, L, t) {
    for (var i = 0; i < 3; i++) {
      var x = ((t * (8 + i * 2) + i * 73) % (L.W + 40)) - 20, y = L.top + 14 + i * 11 + Math.sin(t * 0.9 + i) * 3;
      var w = 3 + (i % 2);
      pen.line(s, x - w, y - 1, x, y, I); pen.line(s, x, y, x + w, y - 1, I);
    }
  }
  function trough(s, L, st, C) {
    var B = L.trough, x = B.x, y = B.y, w = B.w, h = B.h, i;
    /* the post behind it */
    box(s, x + 4, y - 8, 4, h + 8, C[I]);
    box(s, x + 4, y - 8, 4, 2, C[D]);
    /* a wooden trough */
    pen.poly(s, [x, y + 2, x + w, y + 2, x + w - 4, y + h, x + 4, y + h], C[D]);
    pen.poly(s, [x + 2, y + 4, x + w - 2, y + 4, x + w - 5, y + h - 2, x + 5, y + h - 2], C[I]);
    var top = y + 5, bot = y + h - 4, lv = DF.clamp(st.water / 100, 0, 1), wy = bot - (bot - top) * lv;
    if (bot - wy > 0.5) box(s, x + 4, wy, w - 8, bot - wy, C[P]);
    pen.line(s, x + 4, wy, x + w - 4, wy, C[M]);
    box(s, x + 4, y + h - 2, w - 8, 3, C[I]);
    box(s, x + 7, y + h + 1, 3, 5, C[I]); box(s, x + w - 10, y + h + 1, 3, 5, C[I]);
  }
  function pond(s, L, t, C) {
    var Q = L.pond, x = Q.x, y = Q.y, rx = Q.rx, ry = Q.ry, i, a;
    pen.disc(s, x, y, rx + 3, ry + 2.5, C[D]);
    pen.disc(s, x, y, rx + 1, ry + 1, C[I]);
    pen.disc(s, x, y, rx - 1, ry - 0.5, C[P]);
    for (i = 0; i < 3; i++) {
      var r = 6 + ((t * 5 + i * 9) % 18), k = r / (rx * 0.9);
      if (k > 0.86) continue;
      for (a = 0; a < 12; a++) {
        var a0 = a * Math.PI / 6 + i * 0.7, a1 = a0 + 0.35;
        pen.line(s, x + Math.cos(a0) * rx * k * 0.9, y + Math.sin(a0) * ry * k * 0.9, x + Math.cos(a1) * rx * k * 0.9, y + Math.sin(a1) * ry * k * 0.9, C[M]);
      }
    }
    /* a lily pad */
    pen.disc(s, x - rx * 0.45, y - ry * 0.32, 5, 3.2, C[D]);
    pen.disc(s, x - rx * 0.45, y - ry * 0.32 - 0.6, 4, 2.4, C[M]);
  }
  function ripples(s, L, t, C, live) {
    live.forEach(function (me) {
      if (me.kind.habit !== "pond" || me.body.swim < 0.4) return;
      var b = me.body, rx = b.spec.len * 0.62, ry = Math.max(2, rx * 0.28), i, a;
      for (i = 0; i < 2; i++) {
        var rr = rx * (0.9 + i * 0.28) + Math.sin(t * 3 + me.n) * 1.5;
        for (a = 0; a < 6; a++) {
          var a0 = a * Math.PI / 3 + i * 0.5 + t * 0.2, a1 = a0 + 0.5;
          pen.line(s, b.x + Math.cos(a0) * rr, b.y - ry * 0.25 + Math.sin(a0) * ry, b.x + Math.cos(a1) * rr, b.y - ry * 0.25 + Math.sin(a1) * ry, C[I]);
        }
      }
    });
  }
  function hay(s, x, y, sw, C) {
    for (var i = 0; i < 5; i++) {
      var a = -1.9 + i * 0.42 + Math.sin(sw + i) * 0.08, l = 5 + (i % 2) * 2.5, bx = x - 1 + (i - 2) * 1.2;
      pen.line(s, bx, y, bx + Math.cos(a) * l, y + Math.sin(a) * l, i % 2 ? C[P] : C[M]);
    }
    pen.line(s, x - 3, y, x + 3, y, C[I]);
  }

  /* ---- plants: wild flowers, a bush, a haystack; swaying a little ---- */
  function flower(s, x, y, k, t, C) {
    for (var i = 0; i < 3; i++) {
      var ox = (i - 1) * 6 * k, h = (13 + (i % 2) * 5) * k, sway = Math.sin(t * 1.3 + i * 1.9) * 2.2 * k;
      var tx = x + ox + sway, ty = y - h;
      pen.ribbon(s, pen.smooth([x + ox, y, x + ox + sway * 0.4, y - h * 0.55, tx, ty], 4), Math.max(1.2, 1.8 * k), C[D]);
      pen.line(s, x + ox + sway * 0.2, y - h * 0.35, x + ox + 3 * k + sway * 0.3, y - h * 0.5, C[I]);
      var r = (2.6 + (i === 1 ? 0.8 : 0)) * k;
      pen.disc(s, tx, ty, r + 1.1, r + 1.1, C[I]);
      pen.disc(s, tx, ty, r, r, C[P]);
      pen.disc(s, tx, ty, r * 0.45, r * 0.45, C[M]);
    }
  }
  function bush(s, x, y, k, t, C) {
    var at = pen.mark(), rx = 17 * k, ry = 12 * k;
    var X = Math.floor(x - rx - 4), Y = Math.floor(y - ry * 2 - 6), Lw = pen.layer(Math.ceil(rx * 2 + 8), Math.ceil(ry * 2 + 10));
    var sway = Math.sin(t * 0.8) * 1.5 * k, cx = x - X, cy = y - Y, i;
    pen.disc(Lw, cx, cy - ry * 0.7, rx, ry, C[M]);
    pen.disc(Lw, cx - rx * 0.55 + sway * 0.3, cy - ry * 0.55, rx * 0.55, ry * 0.8, C[M]);
    pen.disc(Lw, cx + rx * 0.55 + sway * 0.4, cy - ry * 0.6, rx * 0.58, ry * 0.85, C[M]);
    pen.disc(Lw, cx + sway * 0.6, cy - ry * 1.15, rx * 0.62, ry * 0.8, C[M]);
    pen.disc(Lw, cx - rx * 0.25 + sway * 0.4, cy - ry * 1.05, rx * 0.3, ry * 0.42, C[P], Lw);
    pen.disc(Lw, cx + rx * 0.42 + sway * 0.4, cy - ry * 0.75, rx * 0.22, ry * 0.3, C[P], Lw);
    for (i = 0; i < 4; i++) pen.disc(Lw, cx + (hash(i, 91) - 0.5) * rx * 1.4 + sway * 0.5, cy - ry * (0.4 + hash(i, 92) * 0.8), 1.6 * k, 1.6 * k, C[I]);
    pen.contour(Lw, C[I]);
    pen.lay(s, Lw, X, Y);
    pen.release(at);
  }
  function haystack(s, x, y, k, t, C) {
    var at = pen.mark(), w = 22 * k, h = 18 * k;
    var X = Math.floor(x - w - 3), Y = Math.floor(y - h - 5), Lw = pen.layer(Math.ceil(w * 2 + 6), Math.ceil(h + 8));
    var cx = x - X, cy = y - Y, i;
    var pts = [cx - w, cy, cx - w * 0.92, cy - h * 0.45, cx - w * 0.45, cy - h * 0.92, cx, cy - h, cx + w * 0.45, cy - h * 0.92, cx + w * 0.92, cy - h * 0.45, cx + w, cy];
    pen.poly(Lw, pen.smooth(pts, 5), C[P]);
    for (i = -2; i <= 2; i++) {
      var bx = cx + i * w * 0.3;
      pen.line(Lw, bx - w * 0.12, cy - h * 0.12, bx + w * 0.12, cy - h * 0.75, C[M], Lw);
    }
    pen.path(Lw, pen.smooth([cx - w * 0.9, cy - h * 0.35, cx - w * 0.4, cy - h * 0.5, cx + w * 0.1, cy - h * 0.42, cx + w * 0.85, cy - h * 0.3], 4), C[M], Lw);
    pen.contour(Lw, C[I]);
    pen.lay(s, Lw, X, Y);
    pen.release(at);
  }
  function plant(s, kind, x, y, k, t, C) {
    if (kind === "flower") flower(s, x, y, k, t, C);
    else if (kind === "bush") bush(s, x, y, k, t, C);
    else haystack(s, x, y, k, t, C);
  }
  function plantY(L, x) {
    var Q = L.pond, lo = L.fieldTop + 8, hi = L.floor - 2, y = lo + (hi - lo) * (0.42 + 0.5 * hash(x * 91.7, 17));
    if (Q) {
      var ex = (x - Q.x) / (Q.rx + 14), ey = (y - Q.y) / (Q.ry + 12);
      if (ex * ex + ey * ey < 1) y = Math.max(lo, Q.y - Q.ry - 14 - hash(x * 3.1, 9) * 10);
    }
    return y;
  }

  /* ---- one frame. v: {st, live, on, t, anim} ---- */
  function draw(s, L, v) {
    var st = v.st, C = v.on ? DAYLIGHT : NIGHT, i, t = v.t, a = v.anim;
    pen.release(0);
    var gBand = Math.round(DF.clamp((st.grass - 5) / 95, 0, 1) * 16), wBand = Math.round(DF.clamp(st.weeds / 60, 0, 1) * 10);
    s.px.set(scenery(L, v.on, gBand, wBand));
    clouds(s, L, t, C);
    mill(s, L, t, C);
    if (v.on) birds(s, L, t);
    trough(s, L, st, C);
    pond(s, L, t, C);
    st.food.forEach(function (p) { if (p.px) hay(s, p.px, p.py, p.sway || 0, C); });
    var items = [];
    st.plants.forEach(function (p, q) {
      var py = plantY(L, p.x);
      items.push({ y: py, plant: p, py: py, k: (0.55 + 0.45 * p.growth) * L.scale, q: q });
    });
    v.live.forEach(function (me) { items.push({ y: me.body.y, me: me }); });
    items.sort(function (p, q) { return p.y - q.y; });
    items.forEach(function (it) {
      if (it.me) DF.look.draw(s, it.me.body);
      else plant(s, it.plant.kind, it.plant.x * L.W, it.py, it.k, t + it.q * 2.1, C);
    });
    ripples(s, L, t, C, v.live);
    if (a && a.kind === "clap") for (i = 0; i < 2; i++) ring(s, a.x, a.y, 6 + a.u * (26 + i * 14), i ? C[M] : P, 1.4);
    if (a && a.kind === "hay") ring(s, a.x, a.y, 4 + a.u * 12, C[P], 0.5);
    if (a && a.kind === "splash") { ring(s, a.x, a.y, 4 + a.u * 20, P, 0.45); ring(s, a.x, a.y, 2 + a.u * 12, C[P], 0.45); }
    if (a && a.kind === "water") {
      for (i = 0; i < 16; i++) {
        var wx = 20 + hash(i, 71) * (L.W - 40), wy = L.fieldTop + (hash(i, 72) * (L.floor - L.fieldTop) + a.u * 30) % Math.max(1, L.floor - L.fieldTop);
        pen.set(s, wx, wy, C[P]);
        if (a.u < 0.55) pen.set(s, wx + 1, wy - 1, C[P]);
      }
    }
    hood(s, L, st, v.on);
  }
  function ring(s, x, y, r, c, flat) {
    for (var i = 0; i < 40; i++) {
      var a = i * Math.PI / 20;
      pen.line(s, x + Math.cos(a) * r, y + Math.sin(a) * r * (flat || 1), x + Math.cos(a + 0.11) * r, y + Math.sin(a + 0.11) * r * (flat || 1), c);
    }
  }
  function hood(s, L, st, on) {
    var W = L.W, left = DF.fmt(T.hud, { d: st.days, n: DF.living(st).length }), tm = T.time[st.time], lx = W - 10 - width(tm);
    box(s, 0, 0, W, L.hood, I);
    box(s, 16, L.hood, W - 32, 5, on ? P : D);
    pen.line(s, 16, L.hood + 5, W - 17, L.hood + 5, I);
    text(s, left, 10, 3, P); text(s, tm, lx, 3, on ? P : M);
    var gx = 10 + width(left) + 14, gw = Math.min(84, lx - 14 - gx);
    if (gw > 24) { box(s, gx, 10, gw, 11, P); box(s, gx + 2, 12, gw - 4, 7, I); box(s, gx + 4, 14, (gw - 8) * DF.quality(st), 3, P); }
  }
  function keys(s, L, labels, down, cursor) {
    box(s, 0, L.keyY, L.W, L.keyH, I);
    L.keys.forEach(function (k, i) {
      var on = down === i;
      box(s, k.x, k.y, k.w, k.h, on ? M : P);
      if (!on) box(s, k.x, k.y + k.h - 3, k.w, 3, M);
      if (cursor === i) { box(s, k.x + 2, k.y + 2, k.w - 4, k.h - 4, I); box(s, k.x + 4, k.y + 4, k.w - 8, k.h - 8, P); }
      middle(s, labels[i], k.x + k.w / 2, k.y + k.h / 2 - 1, I);
    });
  }
  function say(s, L, line) {
    var w = Math.min(L.W - 8, width(line) + 20), x = (L.W - w) / 2, y = L.top + 16;
    box(s, x, y, w, 30, I); box(s, x + 2, y + 2, w - 4, 26, P);
    middle(s, line, L.W / 2, y + 15, I);
  }

  /* ---- paper sheets ---- */
  function sheetBoxes(L, p) {
    var u = L.u, top = 38, foot = Math.round(12 + 40 * u), gap = 8, h = p.rows.length ? Math.min((p.rowH || 44) * u, Math.floor((L.H - 12 - top - foot) / p.rows.length)) : 0;
    var H = top + foot + h * p.rows.length, x = gap, w = L.W - gap * 2, y = Math.max(4, Math.round((L.H - H) / 2)), out = { x: x, y: y, w: w, h: H, rows: [], buttons: [] };
    p.rows.forEach(function (r, i) { out.rows.push({ x: x + 4, y: y + top + i * h, w: w - 8, h: h }); });
    var bw = (w - 20 - (p.buttons.length - 1) * 8) / p.buttons.length;
    if (p.buttons.length === 1) bw = Math.min(bw, 150);
    var bx = x + (w - bw * p.buttons.length - (p.buttons.length - 1) * 8) / 2;
    p.buttons.forEach(function (b, i) { out.buttons.push({ x: bx + i * (bw + 8), y: y + H - foot + 4, w: bw, h: foot - 12 }); });
    return out;
  }
  function sheet(s, L, p) {
    var b = sheetBoxes(L, p);
    box(s, b.x - 2, b.y - 2, b.w + 4, b.h + 4, P); box(s, b.x, b.y, b.w, b.h, I); box(s, b.x + 2, b.y + 2, b.w - 4, b.h - 4, P);
    box(s, b.x + 2, b.y + 2, b.w - 4, 30, I); text(s, p.title, b.x + 12, b.y + 5, P);
    if (p.note) text(s, p.note, b.x + b.w - 12 - width(p.note), b.y + 5, M);
    p.rows.forEach(function (r, i) {
      var q = b.rows[i], cy = q.y + q.h / 2;
      if (i) for (var x = q.x + 6; x < q.x + q.w - 6; x += 4) pen.set(s, x, q.y, D);
      if (p.sel === i) { box(s, q.x + 2, q.y + 2, 4, q.h - 4, I); }
      if (r.kind) {
        box(s, q.x + 10, q.y + 3, 76, q.h - 6, M);
        portrait(s, r.kind, q.x + 48, cy, 70, q.h - 8);
        text(s, r.label, q.x + 96, cy - 12, I);
        text(s, r.value, q.x + q.w - 12 - width(r.value), cy - 12, r.dim ? D : I);
      } else text(s, r.label, q.x + 10, cy - 12, I);
    });
    p.buttons.forEach(function (label, i) {
      var q = b.buttons[i], on = p.sel === p.rows.length + i;
      box(s, q.x, q.y, q.w, q.h, I);
      if (on) { box(s, q.x + 2, q.y + 2, q.w - 4, q.h - 4, P); box(s, q.x + 4, q.y + 4, q.w - 8, q.h - 8, I); }
      middle(s, label, q.x + q.w / 2, q.y + q.h / 2, P);
    });
  }
  /* a small standing picture of a species, drawn into shape once */
  var FACE = {};
  function portrait(s, id, cx, cy, w, h) {
    var key = id + "," + w + "," + h, f = FACE[key], i, x, y, pass, k = 1, sw = 200, sh = 160, x0 = 0, y0 = 0, x1 = 1, y1 = 1, bw, bh;
    if (!f) {
      for (pass = 0; pass < 2; pass++) {
        var scr = pen.surface(sw, sh, -1), b;
        pen.release(0);
        b = DF.look.body(id, k, 100, 140, 1);
        DF.look.settle(b);
        DF.look.draw(scr, b);
        if (!pass) {
          x0 = sw; y0 = sh; x1 = -1; y1 = -1;
          for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) if (scr.px[y * sw + x] >= 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          if (x1 < x0) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
          bw = x1 - x0 + 1; bh = y1 - y0 + 1;
          k = Math.min((w - 2) / bw, (h - 2) / bh, 2.2);
        }
      }
      f = FACE[key] = pen.surface(w + 4, h + 2, -1);
      pen.release(0);
      var b2 = DF.look.body(id, k, (w + 4) / 2 - ((x0 + x1) / 2 - 100) * k, (h + 2) / 2 - ((y0 + y1) / 2 - 140) * k, 1);
      DF.look.settle(b2);
      DF.look.draw(f, b2);
      pen.release(0);
    }
    pen.lay(s, f, Math.round(cx - f.w / 2), Math.round(cy - f.h / 2));
  }

  return { layout: layout, draw: draw, keys: keys, say: say, sheet: sheet, sheetBoxes: sheetBoxes, width: width, text: text, plant: plant, hay: hay, ring: ring, dith: dith, box: box, DAYLIGHT: DAYLIGHT };
})();
