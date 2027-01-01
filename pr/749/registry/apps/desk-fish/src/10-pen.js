/* A drawing surface of tones: polygons, lines and discs with hard edges, and layers that get a clean
   one-pixel contour before they are laid down. No dither in here; -1 is see-through. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.pen = (function () {
  function surface(w, h, fill) {
    var px = new Int8Array(w * h); if (fill !== undefined) px.fill(fill);
    return { w: w, h: h, px: px };
  }
  /* layers for one frame come out of a pool: a fish needs half a dozen of them, thirty times a second */
  var pool = [], used = 0;
  function layer(w, h) {
    var need = w * h, L = pool[used];
    if (!L || L.mem.length < need) L = pool[used] = { mem: new Int8Array(Math.max(need, 1024) * 2) };
    used++;
    L.w = w; L.h = h; L.px = L.mem.subarray(0, need); L.px.fill(-1);
    return L;
  }
  function release(n) { used = n || 0; }
  function mark() { return used; }
  function set(s, x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < s.w && y < s.h) s.px[y * s.w + x] = c; }
  var xs = [];
  /* pts: [x0, y0, x1, y1, ...] in pixels, filled where a pixel's centre is inside (non-zero winding).
     c: a tone, or fn(x, y) -> tone. clip: only where that surface is not see-through */
  function poly(s, pts, c, clip) {
    var n = pts.length, i, y, lo = 1e9, hi = -1e9;
    for (i = 1; i < n; i += 2) { if (pts[i] < lo) lo = pts[i]; if (pts[i] > hi) hi = pts[i]; }
    var y0 = Math.max(0, Math.ceil(lo - 0.5)), y1 = Math.min(s.h - 1, Math.floor(hi - 0.5));
    for (y = y0; y <= y1; y++) {
      var yy = y + 0.5; xs.length = 0;
      for (i = 0; i < n; i += 2) {
        var ax = pts[i], ay = pts[i + 1], k = (i + 2) % n, bx = pts[k], by = pts[k + 1];
        if ((ay <= yy) !== (by <= yy)) xs.push({ x: ax + (yy - ay) * (bx - ax) / (by - ay), d: by > ay ? 1 : -1 });
      }
      xs.sort(function (a, b) { return a.x - b.x; });
      var wind = 0;
      for (i = 0; i < xs.length - 1; i++) {
        wind += xs[i].d;
        if (!wind) continue;
        var x0 = Math.max(0, Math.ceil(xs[i].x - 0.5)), x1 = Math.min(s.w - 1, Math.ceil(xs[i + 1].x - 0.5) - 1);
        for (var x = x0; x <= x1; x++) {
          var at = y * s.w + x;
          if (clip && clip.px[at] < 0) continue;
          s.px[at] = typeof c === "function" ? c(x, y) : c;
        }
      }
    }
  }
  function line(s, x0, y0, x1, y1, c, clip) {
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1); y1 = Math.floor(y1);
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, e = dx + dy, g = 4000;
    while (g--) {
      if (x0 >= 0 && y0 >= 0 && x0 < s.w && y0 < s.h && (!clip || clip.px[y0 * s.w + x0] >= 0)) s.px[y0 * s.w + x0] = c;
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  function path(s, pts, c, clip) { for (var i = 0; i + 3 < pts.length; i += 2) line(s, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], c, clip); }
  /* a line w pixels wide, as a ribbon */
  function ribbon(s, pts, wide, c, clip) {
    var l = [], r = [], n = pts.length / 2;
    for (var i = 0; i < n; i++) {
      var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      var dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1], d = Math.sqrt(dx * dx + dy * dy) || 1;
      var h = (typeof wide === "function" ? wide(i / (n - 1)) : wide) / 2;
      l.push(pts[i * 2] - dy / d * h, pts[i * 2 + 1] + dx / d * h);
      r.unshift(pts[i * 2] + dy / d * h, pts[i * 2 + 1] - dx / d * h);
    }
    poly(s, l.concat(r), c, clip);
  }
  function disc(s, cx, cy, rx, ry, c, clip) {
    var y0 = Math.ceil(cy - ry - 0.5), y1 = Math.floor(cy + ry - 0.5);
    for (var y = y0; y <= y1; y++) {
      var v = (y + 0.5 - cy) / ry, h = rx * Math.sqrt(Math.max(0, 1 - v * v));
      for (var x = Math.ceil(cx - h - 0.5); x <= Math.floor(cx + h - 0.5); x++)
        if (!clip || (x >= 0 && y >= 0 && x < s.w && y < s.h && clip.px[y * s.w + x] >= 0)) set(s, x, y, c);
    }
  }
  /* the pixels of a shape that touch the outside become its contour */
  function contour(s, c) {
    var w = s.w, h = s.h, p = s.px, out = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = y * w + x;
      if (p[i] < 0) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || p[i - 1] < 0 || p[i + 1] < 0 || p[i - w] < 0 || p[i + w] < 0) out.push(i);
    }
    for (var k = 0; k < out.length; k++) p[out[k]] = typeof c === "function" ? c(out[k] % w, (out[k] / w) | 0) : c;
  }
  function lay(dst, src, x0, y0) {
    for (var y = 0; y < src.h; y++) {
      var dy = y + y0; if (dy < 0 || dy >= dst.h) continue;
      for (var x = 0; x < src.w; x++) {
        var c = src.px[y * src.w + x], dx = x + x0;
        if (c >= 0 && dx >= 0 && dx < dst.w) dst.px[dy * dst.w + dx] = c;
      }
    }
  }
  /* a smooth line through points (Catmull-Rom), n steps a span */
  function smooth(pts, n, closed) {
    var o = [], m = pts.length / 2, last = closed ? m : m - 1;
    function g(i, k) { i = closed ? (i + m) % m : Math.max(0, Math.min(m - 1, i)); return pts[i * 2 + k]; }
    for (var i = 0; i < last; i++) for (var q = 0; q < n; q++) {
      var t = q / n, t2 = t * t, t3 = t2 * t;
      for (var k = 0; k < 2; k++)
        o.push(0.5 * (2 * g(i, k) + (g(i + 1, k) - g(i - 1, k)) * t + (2 * g(i - 1, k) - 5 * g(i, k) + 4 * g(i + 1, k) - g(i + 2, k)) * t2 + (3 * g(i, k) - g(i - 1, k) - 3 * g(i + 1, k) + g(i + 2, k)) * t3));
    }
    if (!closed) o.push(pts[(m - 1) * 2], pts[(m - 1) * 2 + 1]);
    return o;
  }
  return { surface: surface, layer: layer, release: release, mark: mark, set: set, poly: poly, line: line, path: path, ribbon: ribbon, disc: disc, contour: contour, lay: lay, smooth: smooth };
})();
