/* The cover: the tank by itself, 224 x 224 (small enough that a short screen still has room for the menu), with one
   betta and a few others. The same fish and the same water as in the app; the lit air over the water is kept free
   for the name. */
DF.cover = (function () {
  var W = 224, H = 224, TOP = 70, FLOOR = 203, P = 0, M = 1, D = 2, I = 3, pen = DF.pen, tk = DF.tank;
  var L = { W: W, H: H, hood: 10, top: TOP, floor: FLOOR, keyY: H, keyH: 0, push: [0, 0] };
  var still = (function () {
    var s = pen.surface(W, H, P), x, o;
    tk.box(s, 0, TOP, W, H - TOP, M);
    [[0.22, 20], [0.54, 32], [0.88, 18]].forEach(function (r) {
      for (var k = 0; k < 4; k++) {
        var x0 = r[0] * W, y0 = 96 * k / 4, y1 = 96 * (k + 1) / 4, w0 = r[1] * (1 + k * 0.22), w1 = r[1] * (1.22 + k * 0.22);
        pen.poly(s, [x0 - y0 * 0.2 - w0 / 2, TOP + y0, x0 - y0 * 0.2 + w0 / 2, TOP + y0, x0 - y1 * 0.2 + w1 / 2, TOP + y1, x0 - y1 * 0.2 - w1 / 2, TOP + y1], tk.dith([0.25, 0.1875, 0.125, 0.0625][k], M, P));
      }
    });
    function bank(up, k) { o = [0, H]; for (x = 0; x <= W + 6; x += 6) o.push(x, 182 - up + (Math.sin(x * 0.034 + 2.4) * 8 + Math.sin(x * 0.09) * 4) * k); o.push(W + 6, H); return o; }
    pen.poly(s, bank(25, 0.6), tk.dith(0.0625, M, D)); pen.poly(s, bank(16, 0.8), tk.dith(0.125, M, D)); pen.poly(s, bank(8, 0.9), tk.dith(0.25, M, D)); pen.poly(s, bank(0, 1), D);
    tk.stone(s, { x: 128, y: FLOOR - 1, r: 23, h: 16, seed: 21 }, tk.DAYLIGHT); tk.stone(s, { x: 104, y: FLOOR + 3, r: 13, h: 9, seed: 25 }, tk.DAYLIGHT);
    tk.pebbles(s, L, tk.DAYLIGHT);
    return s;
  })();
  var cast = null, last = 0, plants = { plants: [{ kind: "grass", x: 0.07, growth: 0.3 }, { kind: "tall", x: 0.93, growth: 0.1 }] };
  function make() {
    cast = [["neon", 0.80, 58, 166, -18, -1], ["neon", 0.80, 84, 178, -14, -1], ["neon", 0.76, 40, 183, -20, -1], ["panda", 0.74, 158, 194, 10, 1], ["betta", 1.10, 38, 118, 0, -1]].map(function (c, i) {
      return { b: DF.look.body(c[0], c[1], c[2], c[3], c[4], c[5]), x: c[2], y: c[3], z: c[4], dir: c[5], i: i, low: c[0] === "panda" };
    });
  }
  function move(t, dt) {
    cast.forEach(function (c) {
      /* they hold their places, breathing back and forth, so the picture stays the picture */
      var b = c.b, x = c.x + Math.sin(t * 0.5 + c.i * 1.7) * (c.low ? 0 : 5), y = c.y + Math.sin(t * 0.37 + c.i) * (c.low ? 0 : 5);
      DF.swim.steer(b, { x: b.x + c.dir * 200, y: b.y, z: c.z, speed: 10, dir: c.dir, still: c.low }, dt);
      var k = 1 - Math.exp(-2.5 * dt); b.x += (x - b.x) * k; b.y += (y - b.y) * k; b.z += (c.z - b.z) * k;
    });
  }
  var s = pen.surface(W, H, P);
  return {
    w: W, h: H, px: new Uint8Array(W * H), fps: 20,
    paint: function (px, t) {
      if (!cast) { make(); for (var i = 0; i < 90; i++) move(i / 30, 1 / 30); last = t; }
      var dt = Math.min(0.1, Math.max(0, t - last)); last = t;
      if (dt > 0) move(t + 3, dt);
      pen.release(0);
      s.px.set(still.px);
      tk.surface(s, TOP, t, true, { hood: 0 });
      tk.plants(s, L, plants, t, false, tk.DAYLIGHT);
      cast.forEach(function (c) { DF.look.draw(s, c.b); });
      tk.plants(s, L, plants, t, true, tk.DAYLIGHT);
      px.set(s.px);
    }
  };
})();
