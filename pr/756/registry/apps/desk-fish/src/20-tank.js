/* The tank and everything around the fish: water, light, stones, plants, the hood, the keys and the paper sheets.
   One canvas pixel is one world pixel; the water's back is painted once and kept until the light, the murk or the
   screen changes. All in the four tones; dither only where light or murk fades. */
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
  /* u: canvas pixels to a CSS pixel, 1 on most phones, more where the screen's density is an odd one: what a finger
     presses grows with it */
  function layout(W, H, u) {
    u = u || 1;
    var keyH = Math.round(48 * u), hood = 30, floor = H - keyH - 24, L = { W: W, H: H, u: u, hood: hood, top: hood + 18, floor: floor, keyY: H - keyH, keyH: keyH, keys: [] };
    var kw = (W - 6 * 4) / 5;
    for (var i = 0; i < 5; i++) L.keys.push({ x: 4 + i * (kw + 4), y: L.keyY + 4, w: kw, h: keyH - 8 });
    /* fish are drawn to the room there is */
    L.scale = DF.clamp(Math.min(W / 346, (floor - L.top) / 440), 0.72, 1.5);
    var k = Math.max(0.8, L.scale);
    L.stones = [{ x: W * 0.60, y: floor - 4 * k, r: 34 * k, h: 25 * k, seed: 21 }, { x: W * 0.725, y: floor + 3, r: 19 * k, h: 13 * k, seed: 25 }, { x: W * 0.38, y: floor + 4, r: 15 * k, h: 10 * k, seed: 28 }];
    return L;
  }

  /* ---- still life ---- */
  function stone(s, o, C) {
    var x = o.x, y = o.y, rx = o.r, ry = o.h, pts = [], i, at = pen.mark();
    var X = Math.floor(x - rx * 1.3) - 2, Y = Math.floor(y - ry * 1.3) - 2, L = pen.layer(Math.ceil(rx * 2.6) + 6, Math.ceil(ry * 2.6) + 6);
    for (i = 0; i < 12; i++) { var a = i / 12 * 2 * Math.PI, r = 0.86 + hash(i, o.seed) * 0.22; pts.push(x + Math.cos(a) * rx * r - X, y + Math.sin(a) * ry * r - Y); }
    pen.poly(L, pen.smooth(pts, 5, true), C[D]);
    pen.disc(L, x - rx * 0.12 - X, y - ry * 0.95 - Y, rx * 0.80, ry * 0.75, C[M], L);
    pen.disc(L, x - rx * 0.25 - X, y - ry * 1.02 - Y, rx * 0.5, ry * 0.38, C[P], L);
    pen.contour(L, I); pen.lay(s, L, X, Y); pen.release(at);
  }
  function pebbles(s, L, C) {
    box(s, 0, L.floor + 8, L.W, L.keyY - L.floor, I);
    for (var r = 0; r < 3; r++) for (var i = -1; i * 14.6 < L.W + 14; i++) {
      var k = r * 60 + i, rx = 6 + hash(k, 3) * 4.5, ry = 4.6 + hash(k, 8), x = i * 14.6 + (r % 2 ? 7 : 0) + hash(k, 4) * 6, y = L.floor + 6 + r * 8 + hash(k, 6) * 3;
      var tone = [P, M, D, M, D][Math.floor(hash(k, 7) * 5)];
      pen.disc(s, x, y, rx, ry, I); pen.disc(s, x, y, rx - 1, ry - 1, C[tone]);
      if (tone !== P) pen.line(s, x - rx * 0.4, y - 2.4, x + rx * 0.15, y - 2.8, C[tone - 1]);
    }
  }
  var still = { key: "", px: null };
  function scenery(L, on, murk) {
    var key = [L.W, L.H, on, murk].join();
    if (still.key === key) return still.px;
    var s = pen.surface(L.W, L.H, P), C = on ? DAYLIGHT : NIGHT, W = L.W, deep = L.floor - (L.floor - L.top) * 0.20, i, q;
    box(s, 0, L.hood, W, L.H - L.hood, C[M]);
    /* lamp light: three soft shafts from the hood, fading on the way down */
    if (on) [[0.18, 26], [0.47, 38], [0.82, 24]].forEach(function (r) {
      var x0 = r[0] * W, len = (L.floor - L.top) * (0.80 - murk * 0.05);
      for (var k = 0; k < 4; k++) {
        var y0 = len * k / 4, y1 = len * (k + 1) / 4, w0 = r[1] * (1 + k * 0.22), w1 = r[1] * (1.22 + k * 0.22);
        pen.poly(s, [x0 - y0 * 0.16 - w0 / 2, L.top + y0, x0 - y0 * 0.16 + w0 / 2, L.top + y0, x0 - y1 * 0.16 + w1 / 2, L.top + y1, x0 - y1 * 0.16 - w1 / 2, L.top + y1], dith([0.25, 0.1875, 0.125, 0.0625][k], M, P));
      }
    });
    /* depth: a far bank, and the water darkening above it */
    function bank(up, k) { var o = [0, L.floor + 10]; for (var x = 0; x <= W + 6; x += 6) o.push(x, deep - up + (Math.sin(x * 0.028 + 1) * 13 + Math.sin(x * 0.071) * 6) * k); o.push(W + 6, L.floor + 10); return o; }
    pen.poly(s, bank(44, 0.5), dith(0.0625, C[M], C[D])); pen.poly(s, bank(31, 0.7), dith(0.125, C[M], C[D])); pen.poly(s, bank(17, 0.85), dith(0.25, C[M], C[D]));
    pen.poly(s, bank(0, 1), C[D]);
    for (i = 0; i < 9; i++) {
      var h = 30 + hash(i, 9) * 56, lp = [];
      for (q = 0; q <= 4; q++) lp.push(W * (0.30 + i * 0.045) + Math.sin(q * 0.9 + i) * 3, deep + 16 - h * q / 4);
      pen.ribbon(s, pen.smooth(lp, 5), function (u) { return Math.max(1, 5 * (1 - u * 0.8)); }, C[D]);
    }
    /* cloudy water: grains of the darker tone all through it */
    if (murk) for (i = L.top * W; i < (L.floor + 8) * W; i++) if (s.px[i] < C[D] && lit(i % W, (i / W) | 0, murk * 0.0625)) s.px[i] = C[D];
    L.stones.forEach(function (o) { stone(s, o, C); });
    pebbles(s, L, C);
    stone(s, { x: 22, y: L.floor + 1, r: 13, h: 8, seed: 31 }, C);
    still.key = key; still.px = s.px;
    return s.px;
  }

  /* ---- plants: ribbons with their own contour, swaying, and pushed about by whoever swims past ---- */
  function leaf(s, pts, wide, tone, rib) {
    var a = pen.smooth(pts, 6), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, at = pen.mark();
    for (i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
    x0 = Math.floor(x0) - 9; y0 = Math.floor(y0) - 9;
    var L = pen.layer(Math.ceil(x1) - x0 + 10, Math.ceil(y1) - y0 + 10);
    for (i = 0; i < a.length; i += 2) { a[i] -= x0; a[i + 1] -= y0; }
    pen.ribbon(L, a, wide, tone); pen.contour(L, I);
    if (rib !== undefined) pen.path(L, a.slice(0, Math.floor(a.length * 0.44) * 2), rib, L);
    pen.lay(s, L, x0, y0); pen.release(at);
  }
  function blade(x, y, h, lean, sway, bend, n) {
    var pts = [];
    for (var q = 0; q <= n; q++) { var u = q / n; pts.push(x + lean * u * u + Math.sin(sway - u * 2.6) * bend * u * u, y - h * u); }
    return pts;
  }
  var PLANT = {
    grass: { front: true, draw: function (s, L, x, k, t, push, C) {
      for (var i = 0; i < 15; i++) leaf(s, blade(x + (i - 7) * 3, L.floor + 8, (30 + hash(i, 5) * 44) * k, (i - 7) * 4.4 + push * 0.5, t * 1.1 + i * 0.9, 4, 4), function (u) { return 5 * (1 - u * 0.7); }, i % 2 ? C[M] : C[P]);
    } },
    fern: { front: true, draw: function (s, L, x, k, t, push, C) {
      for (var i = 0; i < 9; i++) {
        var a = (i - 4) * 0.32, h = (58 + hash(i, 7) * 40) * k;
        leaf(s, blade(x + (i - 4) * 2.4, L.floor + 8, h * Math.cos(a * 0.7), Math.sin(a) * h * 0.9 + push * 0.6, t * 0.7 + i * 1.3, 4, 5), function (u) { return (u < 0.22 ? 2.4 : 13 * Math.sin(Math.PI * Math.min(1, (u - 0.12) / 0.92)) + 1.5) * (0.7 + 0.3 * k); }, i % 2 ? C[D] : C[M], i % 2 ? C[M] : C[P]);
      }
    } },
    tall: { front: false, draw: function (s, L, x, k, t, push, C) {
      var room = Math.min(1, (L.floor - L.top) / 400);
      for (var i = 0; i < 9; i++) leaf(s, blade(x + (i - 4) * 3.4, L.floor + 8, (150 + hash(i, 1) * 190) * k * room, (i - 4) * 7 + (hash(i, 2) - 0.5) * 12 + push, t * 0.8 + i * 0.7, 9, 6),
        function (u) { return 7.5 * Math.min(1, 0.55 + u * 2) * Math.min(1, (1 - u) * 5 + 0.25); }, i % 3 === 1 ? C[M] : C[D], i % 3 === 1 ? C[P] : C[M]);
    } }
  };
  function plants(s, L, st, t, front, C) {
    st.plants.forEach(function (p, i) {
      if (PLANT[p.kind].front === front) PLANT[p.kind].draw(s, L, p.x * L.W, 0.45 + p.growth * 0.55, t + i * 2, (L.push && L.push[i]) || 0, C);
    });
  }
  /* the water a fish drags along bends the leaves it passes */
  function stir(L, st, live, dt) {
    if (!L.push || L.push.length !== st.plants.length) L.push = st.plants.map(function () { return 0; });
    st.plants.forEach(function (p, i) {
      var f = 0;
      live.forEach(function (me) {
        var dx = Math.abs(me.body.x - p.x * L.W);
        if (dx < 46) f += Math.cos(me.body.yaw) * me.body.v * me.body.spec.len / 74 * (1 - dx / 46);
      });
      L.push[i] += (DF.clamp(f * 0.5, -26, 26) - L.push[i]) * Math.min(1, dt * 2.2);
    });
  }

  function surface(s, top, t, on, L) {
    var C = on ? DAYLIGHT : NIGHT;
    for (var x = 0; x < s.w; x++) {
      var a = Math.round(top + Math.sin(x * 0.055 + t * 1.3) * 1.6 + Math.sin(x * 0.023 - t * 0.9) * 1.6), b = Math.round(top + 9 + Math.sin(x * 0.040 - t * 1.1 + 2) * 2.4);
      for (var y = L.hood; y <= b; y++) s.px[y * s.w + x] = y === a ? I : C[P];
      s.px[(b + 3) * s.w + x] = C[P];
    }
  }
  function bubbles(s, L, top, t, C) {
    for (var i = 0; i < 9; i++) {
      var u = (t * 0.16 + i * 0.113) % 1, r = 1.6 + hash(i, 12) * 2.6 + u, x = 25 + Math.sin(u * 14 + i * 2) * (2 + u * 7), y = L.floor - 6 - u * (L.floor - top - 20);
      pen.disc(s, x, y, r + 1, r + 1, C[D]); pen.disc(s, x, y, r, r, C[P]);
      if (r > 2.4) pen.disc(s, x + 0.6, y + 0.6, r - 1.6, r - 1.6, C[M]);
    }
  }
  function hood(s, L, st, on) {
    var W = L.W, left = DF.fmt(T.hud, { d: st.days, n: DF.living(st).length }), lamp = T.lamp[st.lamp], lx = W - 10 - width(lamp);
    box(s, 0, 0, W, L.hood, I);
    box(s, 16, L.hood, W - 32, 5, on ? P : D);
    pen.line(s, 16, L.hood + 5, W - 17, L.hood + 5, I);
    text(s, left, 10, 3, P); text(s, lamp, lx, 3, on ? P : M);
    /* how clear the water is */
    var gx = 10 + width(left) + 14, gw = Math.min(84, lx - 14 - gx);
    if (gw > 24) { box(s, gx, 10, gw, 11, P); box(s, gx + 2, 12, gw - 4, 7, I); box(s, gx + 4, 14, (gw - 8) * DF.quality(st), 3, P); }
  }
  function keys(s, L, labels, down, cursor) {
    box(s, 0, L.keyY, L.W, L.keyH, I);
    L.keys.forEach(function (k, i) {
      var on = down === i;
      box(s, k.x, k.y, k.w, k.h, on ? M : P);
      if (!on) box(s, k.x, k.y + k.h - 3, k.w, 3, M);
      /* only someone on keys sees a cursor */
      if (cursor === i) { box(s, k.x + 2, k.y + 2, k.w - 4, k.h - 4, I); box(s, k.x + 4, k.y + 4, k.w - 8, k.h - 8, P); }
      middle(s, labels[i], k.x + k.w / 2, k.y + k.h / 2 - 1, I);
    });
  }
  function say(s, L, line) {
    var w = Math.min(L.W - 8, width(line) + 20), x = (L.W - w) / 2, y = L.top + 16;
    box(s, x, y, w, 30, I); box(s, x + 2, y + 2, w - 4, 26, P);
    middle(s, line, L.W / 2, y + 15, I);
  }

  /* ---- one frame. v: {st, live, on, t, top, anim, arrange, wipe} ---- */
  function draw(s, L, v) {
    var st = v.st, C = v.on ? DAYLIGHT : NIGHT, murk = Math.round(DF.clamp((66 - st.water) / 60, 0, 1) * 5), i;
    pen.release(0);
    s.px.set(scenery(L, v.on, murk));
    surface(s, v.top, v.t, v.on, L);
    box(s, 9, L.hood, 4, L.floor - L.hood - 2, I); pen.line(s, 10, L.hood, 10, L.floor - 4, C[M]);
    plants(s, L, st, v.t, false, C);
    bubbles(s, L, v.top, v.t, C);
    st.food.forEach(function (p) { if (p.px) { pen.disc(s, p.px, p.py, 2.8, 2.2, I); pen.disc(s, p.px, p.py - 0.4, 1.5, 1.1, P); } });
    v.live.slice().sort(function (a, b) { return a.body.z - b.body.z; }).forEach(function (me) { DF.look.draw(s, me.body); });
    plants(s, L, st, v.t, true, C);
    if (v.arrange) st.plants.forEach(function (p) { var x = Math.round(p.x * L.W); pen.poly(s, [x - 7, L.floor + 22, x, L.floor + 12, x + 7, L.floor + 22], I); pen.poly(s, [x - 4, L.floor + 20.5, x, L.floor + 14.5, x + 4, L.floor + 20.5], P); });
    slime(s, L, st.algae, v.wipe === undefined ? -1 : v.wipe * L.W, C[D]);
    var a = v.anim;
    if (a && a.kind === "knock") for (i = 0; i < 2; i++) ring(s, a.x, a.y, 6 + a.u * (26 + i * 16), i ? M : P);
    if (a && a.kind === "ring") ring(s, a.x, v.top + 4, 3 + a.u * 16, D, 0.25);
    if (a && a.kind === "change" && a.u > 0.45) for (var y = L.hood; y < v.top + 14; y++) for (i = 0; i < 5; i++) pen.set(s, L.W - 40 + i + Math.sin(y * 0.2 + v.t * 14) * 1.2, y, i === 0 || i === 4 ? I : (y + Math.floor(v.t * 60)) % 9 < 3 ? M : P);
    if (v.wipe !== undefined) {
      var x = v.wipe * L.W, wy = L.top + (L.floor - L.top) * (0.5 + 0.38 * Math.sin(v.wipe * 11));
      box(s, x - 15, wy - 24, 30, 48, I); box(s, x - 13, wy - 22, 26, 44, D); box(s, x - 13, wy - 22, 26, 10, M); box(s, x - 6, wy - 4, 12, 8, P);
    }
    /* the pane itself: a glint down each side */
    box(s, 3, L.top + 26, 2, (L.floor - L.top) * 0.42, C[P]); box(s, L.W - 5, L.top + 44, 2, (L.floor - L.top) * 0.30, C[P]);
    hood(s, L, st, v.on);
  }
  /* algae: soft patches on the front pane, thickest low down and at the sides; gone where the wiper has been */
  function slime(s, L, n, from, c) {
    var N = Math.floor((n - 6) * 0.7);
    for (var i = 0; i < N; i++) {
      var e = hash(i, 41), x = (e < 0.5 ? Math.pow(e * 2, 1.8) * 0.5 : 1 - Math.pow((1 - e) * 2, 1.8) * 0.5) * L.W;
      var y = L.top + 14 + (1 - Math.pow(hash(i, 42), 1.6)) * (L.floor - L.top - 14), r = 5 + hash(i, 43) * 11;
      if (x < from) continue;
      for (var yy = Math.max(L.top + 8, Math.floor(y - r)); yy < Math.min(L.floor + 6, y + r); yy++) for (var xx = Math.max(0, Math.floor(x - r * 1.2)); xx < Math.min(L.W, x + r * 1.2); xx++) {
        var d = Math.pow((xx - x) / (r * 1.2), 2) + Math.pow((yy - y) / r, 2);
        if (d < 1 && lit(xx, yy, d < 0.4 ? 0.5 : 0.25)) s.px[yy * s.w + xx] = c;
      }
    }
  }
  function ring(s, x, y, r, c, flat) {
    for (var i = 0; i < 48; i++) { var a = i * Math.PI / 24; pen.line(s, x + Math.cos(a) * r, y + Math.sin(a) * r * (flat || 1), x + Math.cos(a + 0.09) * r, y + Math.sin(a + 0.09) * r * (flat || 1), c); }
  }

  /* ---- paper sheets ----
     p: {title, rows: [{label, kind, value}], buttons: [labels], sel (cursor or -1)}. Returns the boxes a tap can hit. */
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
  /* a small picture of a species, swum into shape once */
  var FACE = {};
  function portrait(s, id, cx, cy, w, h) {
    var key = id + "," + w + "," + h, f = FACE[key], i;
    if (!f) {
      var k = 1, b, x0, x1, y0, y1;
      for (var pass = 0; pass < 2; pass++) {
        b = DF.look.body(id, k, 200, 200, 0, 1);
        for (i = 0; i < 60; i++) DF.swim.steer(b, { x: b.x + 300, y: b.y, z: 0, speed: 12 }, 1 / 30);
        x0 = y0 = 1e9; x1 = y1 = -1e9;
        b.pts.concat.apply(b.pts, b.rays).forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
        var fat = b.spec.len * 0.1 * k; y0 -= fat; y1 += fat;
        if (!pass) k = Math.min(w / (x1 - x0), h * 1.45 / (y1 - y0), 1.4);   /* long fins may run out of the frame */
      }
      f = FACE[key] = pen.surface(w + 6, h + 2, -1);
      var dx = (w + 6) / 2 - (x0 + x1) / 2, dy = (h + 2) / 2 - (y0 + y1) / 2;
      b.pts.forEach(function (p) { p.x += dx; p.y += dy; }); b.rays.forEach(function (r) { r.forEach(function (p) { p.x += dx; p.y += dy; }); });
      DF.look.draw(f, b);
    }
    pen.lay(s, f, Math.round(cx - f.w / 2), Math.round(cy - f.h / 2));
  }

  return { layout: layout, draw: draw, stir: stir, keys: keys, say: say, sheet: sheet, sheetBoxes: sheetBoxes, width: width, text: text, plants: plants, surface: surface, pebbles: pebbles, leaf: leaf, blade: blade, dith: dith, box: box, stone: stone, DAYLIGHT: DAYLIGHT };
})();
