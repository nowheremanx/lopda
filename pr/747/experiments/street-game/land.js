/* The ground under a generated map: which face (block) of the street graph a pixel lies in, where that pixel is in the real
   world, and so what is there: water, grass, a landmark. The streets were pulled out of their real places, so everything between
   them has to go with them. Inside a block the way back is by mean value coordinates (Floater 2003), which run on without a break
   from one block to the next: a river that crosses three real streets crosses the same three here, and those are the bridges.

   landUnder(real, now, edges, world, W, H) -> { back(x, y) -> [x, y] in the frame of `real`, face: Int16Array, wet, green: Uint8Array } */
var landUnder = (function () {
  "use strict";
  var S = 2, M = 24;                                          // the world as a picture: two dots to a pixel, and this much round the frame

  /* polygons and lines in the frame of the map as a bitmap */
  function paint(world, W, H) {
    var w = (W + 2 * M) * S, h = (H + 2 * M) * S;
    function sheet() { return new Uint8Array(w * h); }
    function fill(px, rings) {
      var low = 1e9, high = -1e9; rings.forEach(function (r) { r.forEach(function (p) { low = Math.min(low, p[1]); high = Math.max(high, p[1]); }); });
      for (var y = Math.max(0, Math.floor((low + M) * S)); y < Math.min(h, Math.ceil((high + M) * S)); y++) {
        var v = (y + 0.5) / S - M, cuts = [];
        rings.forEach(function (r) { for (var i = 0; i < r.length; i++) { var a = r[i], b = r[(i + 1) % r.length]; if (a[1] <= v !== b[1] <= v) cuts.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } });
        cuts.sort(function (p, q) { return p - q; });
        for (var i = 0; i + 1 < cuts.length; i += 2) for (var x = Math.max(0, Math.round((cuts[i] + M) * S)); x < Math.min(w, Math.round((cuts[i + 1] + M) * S)); x++) px[y * w + x] = 1;
      }
    }
    function stroke(px, p, half) {
      for (var i = 1; i < p.length; i++) {
        var n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * S) + 1;
        for (var k = 0; k <= n; k++) {
          var cx = (p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n + M) * S, cy = (p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n + M) * S, r = half * S;
          for (var y = Math.floor(cy - r); y <= cy + r; y++) for (var x = Math.floor(cx - r); x <= cx + r; x++) if (x >= 0 && y >= 0 && x < w && y < h && (x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy) <= r * r) px[y * w + x] = 1;
        }
      }
    }
    var wet = sheet(), run = sheet(), green = sheet();
    world.green.forEach(function (g) { fill(green, g.rings); });
    world.water.forEach(function (g) { fill(wet, g.rings); });
    world.lines.forEach(function (l) { stroke(wet, l.points, 0.6); stroke(run, l.points, 0.6); });
    function ask(px) { return function (x, y) { var i = Math.floor((x + M) * S), j = Math.floor((y + M) * S); return i >= 0 && j >= 0 && i < w && j < h ? px[j * w + i] : 0; }; }
    return { wet: ask(wet), run: ask(run), green: ask(green) };
  }

  /* the blocks between the streets, each as the ring of its corners */
  function faces(now, edges) {
    var out = now.map(function () { return []; }), done = {}, list = [];
    edges.forEach(function (e) { out[e.a].push(e.b); out[e.b].push(e.a); });
    out.forEach(function (o, i) { o.sort(function (p, q) { return Math.atan2(now[p][1] - now[i][1], now[p][0] - now[i][0]) - Math.atan2(now[q][1] - now[i][1], now[q][0] - now[i][0]); }); });
    edges.forEach(function (e) {
      [[e.a, e.b], [e.b, e.a]].forEach(function (h) {
        var a = h[0], b = h[1], ring = [];
        while (!done[a + ">" + b]) { done[a + ">" + b] = 1; ring.push(a); var o = out[b], c = o[(o.indexOf(a) + 1) % o.length]; a = b; b = c; }
        if (ring.length) list.push(ring);
      });
    });
    function area(r) { var s = 0; r.forEach(function (p, i) { var q = r[(i + 1) % r.length]; s += now[p][0] * now[q][1] - now[q][0] * now[p][1]; }); return s / 2; }
    /* the outside is the one ring that runs the other way round, and round everything */
    list.sort(function (p, q) { return Math.abs(area(q)) - Math.abs(area(p)); });
    var sign = area(list[0]) > 0;
    return { round: list[0], blocks: list.slice(1).filter(function (r) { return r.length > 2 && area(r) > 0 !== sign; }) };
  }
  function within(ring, x, y) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; }

  function mean(ring, to, x, y) {
    var n = ring.length, r = [], w = 0, ox = 0, oy = 0, half = [], i;
    for (i = 0; i < n; i++) { r.push([ring[i][0] - x, ring[i][1] - y, 0]); r[i][2] = Math.sqrt(r[i][0] * r[i][0] + r[i][1] * r[i][1]); if (r[i][2] < 1e-6) return to[i]; }
    for (i = 0; i < n; i++) {
      var a = r[i], b = r[(i + 1) % n], cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1];
      if (Math.abs(cross) < 1e-6 && dot <= 0) { var t = a[2] / (a[2] + b[2]), p = to[i], q = to[(i + 1) % n]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
      half.push(cross ? (a[2] * b[2] - dot) / cross : 0);     // the tangent of half the angle between them
    }
    for (i = 0; i < n; i++) { var k = (half[(i + n - 1) % n] + half[i]) / r[i][2]; w += k; ox += to[i][0] * k; oy += to[i][1] * k; }
    return [ox / w, oy / w];
  }

  function landUnder(real, now, edges, sheets, W, H) {
    var F = faces(now, edges), face = new Int16Array(W * H).fill(-1), wet = new Uint8Array(W * H), green = new Uint8Array(W * H), bx = new Float32Array(W * H), by = new Float32Array(W * H);
    function at(list) { return function (r) { return r.map(function (i) { return list[i]; }); }; }
    var here = F.blocks.map(at(now)), there = F.blocks.map(at(real)), round = F.round, x, y;
    /* outside: as far from the nearest street as it is really, by the scale of the whole */
    function spread(l, k) { var a = 1e9, b = -1e9; l.forEach(function (p) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); }); return b - a || 1; }
    var sx = spread(real, 0) / spread(now, 0), sy = spread(real, 1) / spread(now, 1);
    function outside(x, y) {
      var best = 1e9, out = null;
      for (var i = 0; i < round.length; i++) {
        var a = round[i], b = round[(i + 1) % round.length], p = now[a], q = now[b], dx = q[0] - p[0], dy = q[1] - p[1];
        var t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), ex = x - p[0] - dx * t, ey = y - p[1] - dy * t, d = ex * ex + ey * ey;
        if (d < best) { best = d; out = [real[a][0] + (real[b][0] - real[a][0]) * t + ex * sx, real[a][1] + (real[b][1] - real[a][1]) * t + ey * sy]; }
      }
      return out;
    }
    here.forEach(function (ring, f) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; ring.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      for (var y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, y1); y++) for (var x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, x1); x++) if (within(ring, x + 0.5, y + 0.5)) face[y * W + x] = f;
    });
    var thin = [];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x, f = face[i], p = f >= 0 ? mean(here[f], there[f], x + 0.5, y + 0.5) : outside(x + 0.5, y + 0.5);
      bx[i] = p[0]; by[i] = p[1]; if (sheets.wet(p[0], p[1])) wet[i] = 1; if (sheets.green(p[0], p[1])) green[i] = 1; if (sheets.run(p[0], p[1])) thin.push(i);
    }
    /* a river is never thinner than one can see */
    thin.forEach(function (i) { var cx = i % W, cy = (i - cx) / W; for (var v = -4; v <= 4; v++) for (var u = -4; u <= 4; u++) if (u * u + v * v <= 18 && cx + u >= 0 && cx + u < W && cy + v >= 0 && cy + v < H) wet[(cy + v) * W + cx + u] = 1; });
    return { back: function (x, y) { var i = y * W + x; return [bx[i], by[i]]; }, face: face, wet: wet, green: green, W: W, H: H };
  }
  landUnder.paint = paint; landUnder.faces = faces; landUnder.within = within;
  return landUnder;
})();
if (typeof module === "object") module.exports = landUnder;
