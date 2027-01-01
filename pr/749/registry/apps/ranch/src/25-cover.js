/* The cover: the pasture by itself, 224 x 224 (small enough that a short screen still has room for the menu),
   with the whole herd out in the morning: cow, horse, sheep, rabbit, hen and a duck on the pond. The same
   animals and the same field as in the app; the sky at the top stays free for the name. */
DF.cover = (function () {
  var W = 224, H = 224, TOP = 52, HOR = 98, FIELD = 120, FLOOR = 204, P = 0, M = 1, D = 2, I = 3, pen = DF.pen, tk = DF.tank;
  var L = { W: W, H: H, top: TOP, horizon: HOR, fieldTop: FIELD, floor: FLOOR, keyY: H, keyH: 0, hood: 0, scale: 0.95 };
  L.mill = { x: 174, y: 76, r: 15 };
  L.pond = { x: 180, y: 194, rx: 30, ry: 11 };
  function hash(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
  function py(x) { return FIELD + (FLOOR - FIELD) * (0.42 + 0.5 * hash(x * 91.7, 17)); }

  var still = (function () {
    var s = pen.surface(W, H, P), x, y, i, hor = HOR;
    tk.box(s, 0, 0, W, H, P);
    /* the morning sun */
    pen.disc(s, 198, 26, 11, 11, M); pen.disc(s, 198, 26, 8, 8, P); pen.disc(s, 198, 26, 3, 3, M);
    function hills(up, k, seed) {
      var o = [0, hor + 2];
      for (x = 0; x <= W + 6; x += 6) o.push(x, hor - up + (Math.sin(x * 0.026 + seed) * 8 + Math.sin(x * 0.066 + seed * 2) * 4) * k);
      o.push(W + 6, hor + 2);
      return o;
    }
    pen.poly(s, hills(24, 0.7, 1.2), tk.dith(0.1875, P, M));
    pen.poly(s, hills(13, 0.8, 3.4), M);
    tk.box(s, 0, hor, W, H - hor, M);
    pen.poly(s, [0, hor, W, hor, W, hor + 8, 0, hor + 8], tk.dith(0.5, M, D));
    for (y = hor + 12; y < H; y += 8) for (x = ((y / 8 | 0) % 2) * 6 - 4; x < W; x += 12) {
      var h1 = hash(x * 0.37 + y * 0.11, 3), h2 = hash(x * 0.13 + y * 0.29, 7);
      if (h1 > 0.72) continue;
      var bx = x + h2 * 7, by = y + h1 * 4, bh = 3 + h2 * 3, tone = h2 > 0.45 ? P : D;
      pen.line(s, bx, by, bx - 1.5, by - bh, tone);
      pen.line(s, bx, by, bx + 1.5, by - bh * 0.85, tone);
    }
    /* the mill tower */
    var m = L.mill;
    pen.poly(s, [m.x - 5, hor + 2, m.x + 5, hor + 2, m.x + 3, m.y - 1, m.x - 3, m.y - 1], D);
    pen.poly(s, [m.x - 3, hor + 2, m.x + 1, hor + 2, m.x + 1, m.y + 1, m.x - 2, m.y + 1], I);
    pen.line(s, m.x - 4, m.y - 1, m.x + 4, m.y - 1, I);
    /* the fence */
    var fy = hor + 2;
    for (i = 0; i * 34 < W + 20; i++) {
      var px = 12 + i * 34;
      tk.box(s, px - 2, fy - 13, 4, 25, D); tk.box(s, px - 2, fy - 13, 4, 2, I); tk.box(s, px - 2, fy + 10, 4, 2, I);
      pen.line(s, px - 1, fy - 12, px - 1, fy + 9, M);
    }
    tk.box(s, 0, fy - 8, W, 3, D); pen.line(s, 0, fy - 8, W, fy - 8, I);
    tk.box(s, 0, fy + 3, W, 3, D); pen.line(s, 0, fy + 3, W, fy + 3, I);
    /* the pond */
    var Q = L.pond;
    pen.disc(s, Q.x, Q.y, Q.rx + 3, Q.ry + 2.5, D);
    pen.disc(s, Q.x, Q.y, Q.rx + 1, Q.ry + 1, I);
    pen.disc(s, Q.x, Q.y, Q.rx - 1, Q.ry - 0.5, P);
    pen.disc(s, Q.x - Q.rx * 0.5, Q.y - Q.ry * 0.3, 5, 3, D);
    pen.disc(s, Q.x - Q.rx * 0.5, Q.y - Q.ry * 0.3 - 0.6, 4, 2.2, M);
    /* the dark fringe at the very front */
    tk.box(s, 0, FLOOR + 4, W, H - FLOOR - 4, D);
    for (x = -4; x < W + 8; x += 5) {
      var h3 = hash(x, 23);
      pen.line(s, x, FLOOR + 5, x + (h3 - 0.5) * 5, FLOOR + 5 - (5 + h3 * 7), h3 > 0.5 ? M : I);
    }
    return s;
  })();

  var cast = null, last = 0, s = pen.surface(W, H, P);
  function make() {
    cast = [
      { id: "cow", x: 100, y: 180, dir: -1, sz: 0.86, graze: 0.3 },
      { id: "horse", x: 150, y: 166, dir: 1, sz: 0.82, graze: 0.1 },
      { id: "sheep", x: 38, y: 190, dir: 1, sz: 0.9, graze: 0.35 },
      { id: "chicken", x: 106, y: 201, dir: -1, sz: 0.95, graze: 0.7 },
      { id: "duck", x: 178, y: 194, dir: 1, sz: 0.95, graze: 0, swim: 1 },
      { id: "rabbit", x: 66, y: 200, dir: 1, sz: 0.9, graze: 0.4 }
    ].map(function (c, i) {
      return { b: DF.look.body(c.id, c.sz, c.x, c.y, c.dir), x: c.x, y: c.y, dir: c.dir, i: i, graze: c.graze, swim: c.swim || 0 };
    });
  }
  function move(t, dt) {
    cast.forEach(function (c) {
      var b = c.b, tx = c.x + Math.sin(t * 0.4 + c.i * 1.7) * (c.swim ? 5 : 3), ty = c.y + (c.swim ? Math.sin(t * 0.9 + c.i) * 2 : 0);
      var g = c.swim ? 0 : Math.max(0, Math.min(1, c.graze + Math.sin(t * 0.5 + c.i * 1.3) * 0.32));
      DF.walk.steer(b, { x: tx, y: ty, speed: c.swim ? 5 : 7, dir: c.dir, graze: g, swim: c.swim }, dt);
    });
  }
  function cloud(x, y, w, seed) {
    var pts = [], n = 10, i, a;
    for (i = 0; i < n; i++) {
      a = i / n * 2 * Math.PI;
      var r = 0.72 + 0.28 * Math.abs(Math.sin(i * 1.7 + seed));
      pts.push(x + Math.cos(a) * w * 0.5 * (0.9 + 0.2 * r), y + Math.sin(a) * w * 0.16 * r);
    }
    pen.poly(s, pen.smooth(pts, 5, true), tk.dith(0.25, P, M));
  }
  return {
    w: W, h: H, px: new Uint8Array(W * H), fps: 20,
    paint: function (px, t) {
      if (!cast) { make(); for (var i = 0; i < 60; i++) move(i / 30, 1 / 30); last = t; }
      var dt = Math.min(0.1, Math.max(0, t - last)); last = t;
      if (dt > 0) move(t + 3, dt);
      pen.release(0);
      s.px.set(still.px);
      /* clouds drift below the name */
      for (var q = 0; q < 2; q++) {
        var cw = 30 + q * 8, cx = ((t * (3 + q) + q * 131) % (W + cw + 30)) - cw - 15, cy = 48 + q * 9;
        cloud(cx, cy, cw, q + 1);
      }
      /* mill sails */
      var m = L.mill, a0 = t * 0.7, k;
      pen.disc(s, m.x, m.y, 2.5, 2.5, I);
      for (k = 0; k < 4; k++) {
        var a = a0 + k * Math.PI / 2, cx2 = Math.cos(a), sy = Math.sin(a), px2 = -sy, py2 = cx2;
        var ex = m.x + cx2 * m.r, ey = m.y + sy * m.r, w = m.r * 0.34, sx0 = m.x + cx2 * m.r * 0.42, sy0 = m.y + sy * m.r * 0.42;
        pen.line(s, m.x, m.y, ex, ey, I);
        pen.poly(s, [sx0 + px2 * 1.5, sy0 + py2 * 1.5, ex + px2 * w, ey + py2 * w, ex + px2 * (w + 2.5), ey + py2 * (w + 2.5), sx0 + px2 * 4, sy0 + py2 * 4], D);
        pen.line(s, ex + px2 * w, ey + py2 * w, ex + px2 * (w + 2.5), ey + py2 * (w + 2.5), I);
      }
      /* pond ripples */
      var Q = L.pond;
      for (k = 0; k < 2; k++) {
        var rr = 9 + ((t * 4 + k * 9) % 16), f = rr / (Q.rx * 0.8);
        if (f > 0.82) continue;
        for (var a2 = 0; a2 < 10; a2++) {
          var b0 = a2 * Math.PI / 5 + k * 0.6, b1 = b0 + 0.4;
          pen.line(s, Q.x + Math.cos(b0) * Q.rx * f * 0.9, Q.y + Math.sin(b0) * Q.ry * f * 0.9, Q.x + Math.cos(b1) * Q.rx * f * 0.9, Q.y + Math.sin(b1) * Q.ry * f * 0.9, M);
        }
      }
      /* plants, swaying */
      var C = tk.DAYLIGHT;
      tk.plant(s, "bush", 18, py(0.12), 0.72, t, C);
      tk.plant(s, "haystack", 72, py(0.55), 0.78, t, C);
      tk.plant(s, "flower", 134, py(0.86), 0.95, t, C);
      tk.plant(s, "flower", 206, py(0.70), 0.85, t + 1.3, C);
      cast.slice().sort(function (a3, b3) { return a3.b.y - b3.b.y; }).forEach(function (c) { DF.look.draw(s, c.b); });
      /* the duck's wake, over its lowered body */
      cast.forEach(function (c) {
        if (!c.swim) return;
        var b = c.b, rx = b.spec.len * 0.62, ry = Math.max(2, rx * 0.28);
        for (k = 0; k < 2; k++) {
          var r2 = rx * (0.9 + k * 0.28) + Math.sin(t * 3 + c.i) * 1.5;
          for (var a4 = 0; a4 < 6; a4++) {
            var d0 = a4 * Math.PI / 3 + k * 0.5 + t * 0.2, d1 = d0 + 0.5;
            pen.line(s, b.x + Math.cos(d0) * r2, b.y - ry * 0.25 + Math.sin(d0) * ry, b.x + Math.cos(d1) * r2, b.y - ry * 0.25 + Math.sin(d1) * ry, I);
          }
        }
      });
      px.set(s.px);
    }
  };
})();
