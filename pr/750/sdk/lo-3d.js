/*
 * lo-3d.js 1.3.0, a small software 3D renderer for Lo-PDA apps.
 * MIT License. Copyright (c) 2026 Haowei Wu. See sdk/LICENSE.
 *
 * Paste-in library, like lo-game.js: an app carries its own copy inside a script tag
 * marked data-lo-3d="1.3.0", and `node tools/bundle-app.mjs registry/apps/<id>` fills it in.
 * Do not edit the copy inside an app; the checker verifies it.
 *
 * Pipeline: triangles and billboard sprites are rasterised into a luminance buffer with a
 * z-buffer (flat sun shading and fog per surface, point lights per pixel), then a 4x4 Bayer
 * dither turns luminance into the four tones 0-3. The result is a lo-game sprite
 * ({w, h, px}), so a lo-game app draws it with g.sprite(r.image, 0, 0).
 * 1.1.0 adds fixed tones and screen-door transparency (draw and sprite options tone, alpha), the mesh
 * builder (tri, quad, box, cone, roof, tube, ribbon), ground shadows, R.lookAt and whole-number sprite scales.
 * 1.2.0 adds r.band: surfaces shade in flat tone bands, dithered only near each band's edge; the
 * background (pixels no surface covered) keeps the full dither.
 * 1.3.0 adds the sprite option upright (each row's depth is that of an upright figure, so a person in front of a
 * tree stays whole) and makes crisp sizes continuous (whole-pixel heights, 1:1 near 1:1, no jump at the band's edge).
 * Reference: sdk/LO-3D.md
 */
var Lo3D = (function () {
  "use strict";

  var VERSION = "1.3.0";
  var TONES = ["#1f2a14", "#4a5a32", "#7d8a58", "#a3ad7e"];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  /* screen-door transparency: the same 16 levels as BAYER with the 2x2 levels swapped, so the pixels a
     half-transparent surface keeps still meet every dither threshold (alpha and dither would cancel out otherwise) */
  var SCREEN = [0, 2, 8, 10, 3, 1, 11, 9, 12, 14, 4, 6, 15, 13, 7, 5];
  var CLEAR = 255;   /* a transparent sprite pixel, as in lo-game */
  var FAR = 1e9;

  /* ---------------- vector helpers: points are [x, y, z] arrays ---------------- */
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function scale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function rotX(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }
  function rotY(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
  function rotZ(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }

  /* ---------------- meshes: {v: [[x,y,z]...], t: [[a,b,c]...], c: [albedo per triangle], two} ----------------
     World axes: x right, y up, z away from the camera at yaw 0. A face is seen from the side where its
     corners run counter-clockwise; `two: true` draws both sides. */
  function box(w, h, d) {
    var v = [], t = [], i, x = w / 2, y = h / 2, z = d / 2;
    for (i = 0; i < 8; i++) v.push([(i & 1 ? x : -x), (i & 2 ? y : -y), (i & 4 ? z : -z)]);
    var q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
    for (i = 0; i < 6; i++) t.push([q[i][0], q[i][2], q[i][1]], [q[i][0], q[i][3], q[i][2]]);
    return { v: v, t: t };
  }
  function ico(r) {
    var g = (1 + Math.sqrt(5)) / 2, v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
    var t = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (var i = 0; i < v.length; i++) { var n = norm(v[i]); v[i] = [n[0] * r, n[1] * r, n[2] * r]; }
    return { v: v, t: t.map(function (f) { return [f[0], f[2], f[1]]; }) };
  }
  /* a copy of a mesh with every vertex passed through fn(p) -> p; albedo `c` and `two` are kept */
  function transform(mesh, fn) {
    return { v: mesh.v.map(function (p) { return fn(p.slice()); }), t: mesh.t, c: mesh.c, two: mesh.two };
  }
  function move(mesh, dx, dy, dz) { return transform(mesh, function (p) { return [p[0] + dx, p[1] + dy, p[2] + dz]; }); }
  /* paint a whole mesh one albedo (0..1) */
  function paint(mesh, albedo) { var c = []; for (var i = 0; i < mesh.t.length; i++) c.push(albedo); return { v: mesh.v, t: mesh.t, c: c, two: mesh.two }; }
  /* one mesh from many: draw a static scene in a single call */
  function merge(list) {
    var v = [], t = [], c = [], two = false;
    list.forEach(function (m) {
      var base = v.length;
      m.v.forEach(function (p) { v.push(p); });
      m.t.forEach(function (tr, i) { t.push([tr[0] + base, tr[1] + base, tr[2] + base]); c.push(m.c ? m.c[i] : 1); });
      if (m.two) two = true;
    });
    return { v: v, t: t, c: c, two: two };
  }

  /* ---------------- the builder: a mesh you add faces to ----------------
     Every face is wound so that it is seen from the side `out` points to, so you never think about winding.
     Each method takes an albedo last and returns the builder; the builder itself is the mesh to draw. */
  function builder() {
    var m = { v: [], t: [], c: [] };
    m.tri = function (a, b, c, out, alb) {
      var i = m.v.length;
      m.v.push(a, b, c);
      m.t.push(dot(cross(sub(b, a), sub(c, a)), out) <= 0 ? [i, i + 1, i + 2] : [i, i + 2, i + 1]);
      m.c.push(alb);
      return m;
    };
    m.quad = function (a, b, c, d, out, alb) { m.tri(a, b, c, out, alb); return m.tri(a, c, d, out, alb); };
    /* an axis-aligned box from (x0,y0,z0) to (x1,y1,z1); no bottom; top: false for none, or its own albedo */
    m.box = function (x0, y0, z0, x1, y1, z1, alb, top) {
      m.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], alb);
      m.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], alb);
      m.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], alb);
      m.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], alb);
      if (top !== false) m.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], top == null || top === true ? alb : top);
      return m;
    };
    /* an n-sided cone standing at (x, y, z), radius r, height h; turn rotates it (in whole turns) */
    m.cone = function (x, y, z, r, h, n, alb, turn) {
      for (var i = 0; i < n; i++) {
        var a0 = (i / n + (turn || 0)) * Math.PI * 2, a1 = ((i + 1) / n + (turn || 0)) * Math.PI * 2, am = (a0 + a1) / 2;
        m.tri([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x, y + h, z],
          [Math.cos(am), r / h, Math.sin(am)], alb);
      }
      return m;
    };
    /* a four-sided roof over the rectangle x0..x1, z0..z1 at height y, rising h to a ridge along x
       (half length `ridge`) or, with ridge 0, to a point */
    m.roof = function (x0, z0, x1, z1, y, h, ridge, alb) {
      var xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, r = ridge || 0;
      var A = [xm - r, y + h, zm], B = [xm + r, y + h, zm];
      m.quad([x0, y, z0], [x1, y, z0], B, A, [0, 1, -1], alb);
      m.quad([x0, y, z1], [x1, y, z1], B, A, [0, 1, 1], alb);
      m.tri([x0, y, z0], [x0, y, z1], A, [-1, 1, 0], alb);
      m.tri([x1, y, z0], [x1, y, z1], B, [1, 1, 0], alb);
      return m;
    };
    /* a tube of `sides` sides (6) along a path of points, closed at both ends. radius is a number or
       fn(t, i) with t from 0 to 1 along the path, for tapering. Each ring's frame is carried along from the
       one before (parallel transport), so the tube does not twist where the path turns. */
    m.tube = function (path, radius, sides, alb) {
      var n = path.length, rings = [], N = null, i, j;
      sides = sides || 6;
      if (n < 2) return m;
      for (i = 0; i < n; i++) {
        var T = tangent(path, i), r = typeof radius === "function" ? radius(i / (n - 1), i) : radius;
        N = across(T, N);
        var B = cross(T, N), ring = [];
        for (j = 0; j < sides; j++) {
          var a = j / sides * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r, p = path[i];
          ring.push([p[0] + N[0] * c + B[0] * s, p[1] + N[1] * c + B[1] * s, p[2] + N[2] * c + B[2] * s]);
        }
        ring.r = r;
        rings.push(ring);
      }
      for (i = 0; i < n - 1; i++) {
        var axis = scale(add(path[i], path[i + 1]), 0.5), A0 = rings[i], A1 = rings[i + 1];
        for (j = 0; j < sides; j++) {
          var k = (j + 1) % sides, mid = scale(add(add(A0[j], A0[k]), add(A1[j], A1[k])), 0.25);
          m.quad(A0[j], A0[k], A1[k], A1[j], sub(mid, axis), alb);
        }
      }
      [[0, sub(path[0], path[1])], [n - 1, sub(path[n - 1], path[n - 2])]].forEach(function (e) {
        var ring = rings[e[0]];
        if (ring.r) for (j = 0; j < sides; j++) m.tri(path[e[0]], ring[j], ring[(j + 1) % sides], e[1], alb);
      });
      return m;
    };
    /* a flat band along a path: width is a number or fn(t, i). It lies across `up` ([0, 1, 0]: flat on the
       ground, like a road or a ripple) and is seen from the side `up` points to; draw with two: true for both */
    m.ribbon = function (path, width, alb, up) {
      var n = path.length, L = [], Rt = [], i;
      up = up || [0, 1, 0];
      if (n < 2) return m;
      for (i = 0; i < n; i++) {
        var T = tangent(path, i), S = norm(cross(up, T)), w = (typeof width === "function" ? width(i / (n - 1), i) : width) / 2, p = path[i];
        if (!dot(S, S)) S = across(T, null);
        L.push([p[0] + S[0] * w, p[1] + S[1] * w, p[2] + S[2] * w]);
        Rt.push([p[0] - S[0] * w, p[1] - S[1] * w, p[2] - S[2] * w]);
      }
      for (i = 0; i < n - 1; i++) m.quad(L[i], Rt[i], Rt[i + 1], L[i + 1], up, alb);
      return m;
    };
    return m;
  }
  /* the direction of a path at point i */
  function tangent(path, i) {
    var n = path.length;
    return norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
  }
  /* a unit vector at right angles to T: `prev` minus its part along T, or a fresh one when prev is null or parallel */
  function across(T, prev) {
    if (prev) {
      var q = sub(prev, scale(T, dot(prev, T)));
      if (dot(q, q) > 1e-8) return norm(q);
    }
    var ax = Math.abs(T[0]), ay = Math.abs(T[1]), az = Math.abs(T[2]);
    return norm(cross(T, ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1]));
  }
  /* a round shadow of radius r (n sides, 8) lying just above the ground at the origin, albedo 0.02.
     Draw it under a character with a fn that moves and squashes it: R.draw(s, function (p) {...}) */
  function shadow(r, n, albedo) {
    /* a cone of no height: flat, but wound and lit like any other face */
    return builder().cone(0, 0.03, 0, r, 0.0001, n || 8, albedo == null ? 0.02 : albedo);
  }

  /* ---------------- the renderer ---------------- */
  function create(opt) {
    opt = opt || {};
    var W = opt.width || 160, H = opt.height || 144, N = W * H;
    var lum = new Float32Array(N), depth = new Float32Array(N);
    /* per-pixel data for point lights, made on first use: albedo, view-space normal, true view depth */
    var alb = null, nxb = null, nyb = null, nzb = null, vzb = null;
    /* fixed tones (the tone option), made on first use: -1 where the pixel goes through light and dither */
    var fix = null;
    var px = new Uint8Array(N);
    var THR = BAYER.map(function (b) { return (b + 0.5) / 16; });

    var r = {
      width: W, height: H,
      image: { w: W, h: H, px: px },   /* tones 0-3, a lo-game sprite */
      lum: lum, depth: depth,
      /* view(p) = rotX(rotY(p - (x,y,z), -yaw), pitch) + (0, 0, dist): an eye at (x,y,z) when dist is 0,
         or a camera orbiting the point (x,y,z) at distance dist */
      camera: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, dist: 0, focal: 120 },
      near: 0.2,
      clip: true,        /* clip triangles at the near plane; false skips any triangle that crosses it */
      sun: { dir: norm([-0.5, 0.8, -0.4]), ambient: 0.12, diffuse: 0.88 },   /* dir points toward the sun */
      lights: [],        /* point lights: {x, y, z, radius, power} */
      fog: null,         /* {near, far, lum}: surfaces fade to lum between the two view depths */
      focus: null,       /* {near, far}: outside these view depths the dither is twice as coarse */
      band: 1,           /* surfaces only: 1 dithers the whole ramp between two tones; 0.25 shades flat bands and
                            dithers only a quarter of each step, at its edge (less grain); 0 is no dither at all */
      stats: { tris: 0 }
    };
    var cam, cy, sy, cp, sp, F, near, fog, fNear, fSpan, fLum;
    function begin() {
      cam = r.camera; cy = Math.cos(-cam.yaw); sy = Math.sin(-cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch);
      F = cam.focal; near = r.near; fog = r.fog;
      if (fog) { fNear = fog.near; fSpan = fog.far - fog.near; fLum = fog.lum; }
      if (r.lights.length && !alb) {
        alb = new Float32Array(N); nxb = new Float32Array(N); nyb = new Float32Array(N); nzb = new Float32Array(N); vzb = new Float32Array(N);
      }
    }
    /* world -> view space */
    function view(p) {
      var x = p[0] - cam.x, y = p[1] - cam.y, z = p[2] - cam.z;
      var q0 = x * cy + z * sy, q2 = -x * sy + z * cy;
      return [q0, y * cp - q2 * sp, y * sp + q2 * cp + cam.dist];
    }
    function dir(n) { var q0 = n[0] * cy + n[2] * sy, q2 = -n[0] * sy + n[2] * cy; return [q0, n[1] * cp - q2 * sp, n[1] * sp + q2 * cp]; }
    function proj(q) { return [W / 2 + q[0] * F / q[2], H / 2 - q[1] * F / q[2], q[2]]; }

    function fixed() { if (!fix) { fix = new Int8Array(N); fix.fill(-1); } }
    /* the options both draw and sprite take: tone 0-3 or -1, and alpha as 0-16 screen-door levels */
    function toneOf(o) { if (o.tone == null) return -1; fixed(); return Math.max(0, Math.min(3, Math.round(o.tone))); }
    function alphaOf(o) { return o.alpha == null ? 16 : Math.max(0, Math.min(16, Math.round(o.alpha * 16))); }

    r.clear = function (v) {
      depth.fill(FAR);
      if (alb) alb.fill(0);
      if (fix) fix.fill(-1);
      if (typeof v === "function") { for (var y = 0; y < H; y++) { var l = v(y); for (var x = 0; x < W; x++) lum[y * W + x] = l; } }
      else lum.fill(v == null ? 1 : v);
      r.stats.tris = 0;
    };
    r.clearDepth = function () { depth.fill(FAR); };
    /* world point -> [screenX, screenY, viewDepth], or null behind the near plane */
    r.project = function (p) { begin(); var q = view(p); return q[2] < near ? null : proj(q); };
    /* an eye at `eye` looking at `target`: sets the camera's position, yaw and pitch, with dist 0 */
    r.lookAt = function (eye, target) {
      var c = r.camera, dx = target[0] - eye[0], dy = target[1] - eye[1], dz = target[2] - eye[2];
      c.x = eye[0]; c.y = eye[1]; c.z = eye[2]; c.dist = 0;
      if (dx || dz) c.yaw = Math.atan2(dx, dz);
      c.pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
      return c;
    };

    /* rasterise one screen triangle; L is its fogless luminance, n its view-space normal (for point lights),
       al its screen-door level (16: solid), tn a fixed tone or -1 */
    function tri(A, B, C, L, a, n, al, tn) {
      var minx = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxx = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      var miny = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxy = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      var area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (area === 0) return;
      var ia = 1 / area, x, y, lit = n && a > 0;
      var iA = 1 / A[2], iB = 1 / B[2], iC = 1 / C[2];
      for (y = miny; y <= maxy; y++) {
        var py = y + 0.5;
        for (x = minx; x <= maxx; x++) {
          var pxx = x + 0.5;
          var w0 = ((B[0] - pxx) * (C[1] - py) - (B[1] - py) * (C[0] - pxx)) * ia;
          var w1 = ((C[0] - pxx) * (A[1] - py) - (C[1] - py) * (A[0] - pxx)) * ia;
          var w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          var z = w0 * A[2] + w1 * B[2] + w2 * C[2], k = y * W + x;
          if (z < depth[k]) {
            if (al < 16 && SCREEN[(y & 3) * 4 + (x & 3)] >= al) continue;
            depth[k] = z;
            if (tn >= 0) { fix[k] = tn; if (alb) alb[k] = 0; continue; }
            if (fix) fix[k] = -1;
            var l = L;
            if (fog) { var f = Math.min(1, Math.max(0, (z - fNear) / fSpan)); l = l * (1 - f) + fLum * f; }
            lum[k] = l;
            if (alb) {
              if (lit) { alb[k] = a; nxb[k] = n[0]; nyb[k] = n[1]; nzb[k] = n[2]; vzb[k] = 1 / (w0 * iA + w1 * iB + w2 * iC); }
              else alb[k] = 0;
            }
          }
        }
      }
    }
    /* a screen-space line into the luminance buffer, no depth: wireframes */
    function line(A, B, l, tn) {
      var x0 = Math.round(A[0]), y0 = Math.round(A[1]), x1 = Math.round(B[0]), y1 = Math.round(B[1]);
      var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy2 = y0 < y1 ? 1 : -1, e = dx + dy, guard = 0;
      while (guard++ < 600) {
        if (x0 >= 0 && y0 >= 0 && x0 < W && y0 < H) { lum[y0 * W + x0] = l; if (alb) alb[y0 * W + x0] = 0; if (fix) fix[y0 * W + x0] = tn; }
        if (x0 === x1 && y0 === y1) break;
        var e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy2; }
      }
    }
    /* the part of a view-space triangle in front of the near plane, as 0-2 triangles */
    function clipNear(a, b, c) {
      var src = [a, b, c], out = [];
      for (var i = 0; i < 3; i++) {
        var p = src[i], q = src[(i + 1) % 3], pin = p[2] >= near, qin = q[2] >= near;
        if (pin) out.push(p);
        if (pin !== qin) { var t = (near - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, near]); }
      }
      return out.length === 4 ? [[out[0], out[1], out[2]], [out[0], out[2], out[3]]] : out.length === 3 ? [out] : [];
    }

    /* draw a mesh; fn maps a model-space vertex to world space (omit for meshes already in place).
       o: {bias: added luminance (glow), wire: outline instead of fill, albedo: default 1, two: both sides,
           tone: 0-3, one tone with no light or fog (still depth-tested), alpha: 0-1, screen-door transparency} */
    r.draw = function (mesh, fn, o) {
      o = o || {};
      begin();
      var n = mesh.v.length, wv = new Array(n), vv = new Array(n), sv = new Array(n), i;
      var sun = r.sun, LIGHT = sun.dir, amb = sun.ambient, dif = sun.diffuse, bias = o.bias || 0;
      var two = mesh.two || o.two, wire = o.wire, cols = mesh.c, base = o.albedo == null ? 1 : o.albedo;
      var tn = toneOf(o), al = alphaOf(o);
      if (!al) return;
      var wantN = !!alb && r.lights.length > 0 && tn < 0;
      for (i = 0; i < n; i++) { wv[i] = fn ? fn(mesh.v[i]) : mesh.v[i]; vv[i] = view(wv[i]); sv[i] = vv[i][2] < near ? null : proj(vv[i]); }
      /* a mesh drawn in place keeps its face normals between frames */
      var normals = fn ? null : mesh.normals || (mesh.normals = mesh.t.map(function (f) { return norm(cross(sub(mesh.v[f[1]], mesh.v[f[0]]), sub(mesh.v[f[2]], mesh.v[f[0]]))); }));
      for (i = 0; i < mesh.t.length; i++) {
        var t = mesh.t[i], A = sv[t[0]], B = sv[t[1]], C = sv[t[2]], parts = null;
        if (!A || !B || !C) {
          if (wire || !r.clip) continue;
          parts = clipNear(vv[t[0]], vv[t[1]], vv[t[2]]);
          if (!parts.length) continue;
          parts = parts.map(function (p) { return [proj(p[0]), proj(p[1]), proj(p[2])]; });
          A = parts[0][0]; B = parts[0][1]; C = parts[0][2];
        }
        var area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (wire) {
          if (area > 0 && !two) continue;
          var lt = tn < 0 ? 0 : tn / 3;
          line(A, B, lt, tn); line(B, C, lt, tn); line(C, A, lt, tn); r.stats.tris++;
          continue;
        }
        if (area >= 0 && !two) continue;
        /* counter-clockwise faces in a left-handed world: nn points into the surface, away from the viewer */
        var nn = normals ? normals[i] : norm(cross(sub(wv[t[1]], wv[t[0]]), sub(wv[t[2]], wv[t[0]])));
        if (area > 0) nn = [-nn[0], -nn[1], -nn[2]];
        var d = nn[0] * LIGHT[0] + nn[1] * LIGHT[1] + nn[2] * LIGHT[2];
        var a = cols ? cols[i] * base : base;
        var L = a === 1 ? amb + dif * Math.max(0, -d) + bias : a * (amb + dif * Math.max(0, -d)) + bias;
        var vn = wantN ? dir([-nn[0], -nn[1], -nn[2]]) : null;
        if (parts) for (var j = 0; j < parts.length; j++) tri(parts[j][0], parts[j][1], parts[j][2], L, a, vn, al, tn);
        else tri(A, B, C, L, a, vn, al, tn);
        r.stats.tris++;
      }
    };

    /* an upright sprite that always faces the camera, depth-tested against the scene.
       o: {scale: world units per sprite pixel (1/16), anchor: "bottom" | "center", flip, map: [t0..t3],
           shade: luminance factor (1), lit: true to take point lights,
           crisp: near 1:1 size (0.85-1.2), draw at exactly 1:1 on whole pixels, so characters stay readable; beyond
             that band the size keeps changing smoothly from there (no jump), in whole-pixel heights (1.3.0+;
             1.2.0 drew 0.7-1.45 at 1:1 and the true size outside, so a person jumped in size at 0.7),
           upright (1.3.0+): each row of the sprite takes the depth of that height on an upright figure standing at
             (x, y, z), not the depth of its feet; with the camera looking down, a figure's head is nearer than its
             feet, so foliage or a wall top just behind the feet no longer cuts through the body,
           snap: any size, round the scale to a whole multiple (or a whole fraction) on whole pixels, so every
           sprite pixel is equally thick, tone: every opaque pixel in this one tone, alpha: 0-1 as for draw} */
    r.sprite = function (s, x, y, z, o) {
      o = o || {};
      begin();
      var q = view([x, y, z]);
      if (q[2] < near) return;
      var P = proj(q), k = (o.scale || 1 / 16) * F / q[2];
      /* crisp: 1:1 between 0.85 and 1.2; outside, the true size divided by the band's edge, so the size runs on
         from 1 without a jump, then rounded to a whole number of pixels in height */
      if (o.crisp) { k = k < 0.85 ? k / 0.85 : k > 1.2 ? k / 1.2 : 1; if (k !== 1) k = Math.max(1, Math.round(s.h * k)) / s.h; }
      if (o.snap) k = k >= 1 ? Math.round(k) : 1 / Math.round(1 / k);
      var sw = s.w * k, sh = s.h * k;
      var left = P[0] - sw / 2, top = o.anchor === "center" ? P[1] - sh / 2 : P[1] - sh;
      if (o.crisp || o.snap) { left = Math.round(left); top = Math.round(top); }
      var tn = toneOf(o), al = alphaOf(o);
      if (!al) return;
      var x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W - 1, Math.ceil(left + sw));
      var y0 = Math.max(0, Math.floor(top)), y1 = Math.min(H - 1, Math.ceil(top + sh));
      var zz = q[2], shade = o.shade == null ? 1 : o.shade, map = o.map, lit = o.lit && alb, ff = 0;
      if (fog) ff = Math.min(1, Math.max(0, (zz - fNear) / fSpan));
      /* upright: a row v stands (base - v - 0.5) sprite pixels above the anchor; view depth changes by sp per world unit up */
      var up = o.upright ? (o.scale || 1 / 16) * sp : 0, base = o.anchor === "center" ? s.h / 2 : s.h, z0 = zz;
      for (var yy = y0; yy <= y1; yy++) {
        var v = Math.floor((yy + 0.5 - top) / k);
        if (v < 0 || v >= s.h) continue;
        if (up) zz = z0 + (base - v - 0.5) * up;
        for (var xx = x0; xx <= x1; xx++) {
          var u = Math.floor((xx + 0.5 - left) / k);
          if (u < 0 || u >= s.w) continue;
          var c = s.px[v * s.w + (o.flip ? s.w - 1 - u : u)];
          if (c === CLEAR) continue;
          var kk = yy * W + xx;
          if (zz >= depth[kk]) continue;
          if (al < 16 && SCREEN[(yy & 3) * 4 + (xx & 3)] >= al) continue;
          depth[kk] = zz;
          if (tn >= 0) { fix[kk] = tn; if (alb) alb[kk] = 0; continue; }
          if (fix) fix[kk] = -1;
          var tone = (map ? map[c] : c) / 3, l = tone * shade;
          lum[kk] = fog ? l * (1 - ff) + fLum * ff : l;
          if (alb) {
            if (lit) { alb[kk] = tone; nxb[kk] = 0; nyb[kk] = 0; nzb[kk] = -1; vzb[kk] = zz; }
            else alb[kk] = 0;
          }
        }
      }
    };

    /* luminance -> tones: point lights, then the dither. Returns r.image. */
    var acc = new Float32Array(N);
    r.present = function () {
      begin();
      var i, x, y, k, foc = r.focus, band = r.band == null ? 1 : Math.max(0, Math.min(1, r.band)), lit = false, hw = W / 2, hh = H / 2;
      /* each point light only visits the pixels inside its sphere's screen rectangle */
      if (alb && r.lights.length) {
        acc.fill(0);
        r.lights.forEach(function (L) {
          var q = view([L.x, L.y, L.z]), rad = L.radius, r2 = rad * rad, pw = L.power == null ? 1 : L.power;
          if (q[2] + rad < near) return;
          var zf = Math.max(near, q[2] - rad), half = rad * F / zf, cx = hw + q[0] * F / zf, cyy = hh - q[1] * F / zf;
          if (q[2] - rad > near) { var P = proj(q); cx = P[0]; cyy = P[1]; }
          var x0 = Math.max(0, Math.floor(cx - half)), x1 = Math.min(W - 1, Math.ceil(cx + half));
          var y0 = Math.max(0, Math.floor(cyy - half)), y1 = Math.min(H - 1, Math.ceil(cyy + half));
          for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
            var kk = yy * W + xx;
            if (alb[kk] <= 0 || depth[kk] >= FAR) continue;
            var Z = vzb[kk], dx = q[0] - (xx + 0.5 - hw) * Z / F, dy = q[1] - (hh - yy - 0.5) * Z / F, dz = q[2] - Z;
            var d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= r2) continue;
            var ndl = (nxb[kk] * dx + nyb[kk] * dy + nzb[kk] * dz) / (Math.sqrt(d2) || 1);
            if (ndl <= 0) continue;
            var att = 1 - d2 / r2;
            acc[kk] += pw * att * att * ndl;
            lit = true;
          }
        });
      }
      for (y = 0, k = 0; y < H; y++) for (x = 0; x < W; x++, k++) {
        if (fix && fix[k] >= 0) { px[k] = fix[k]; continue; }
        var l = lum[k], z = depth[k];
        if (lit && acc[k]) l += alb[k] * acc[k] * (fog ? 1 - Math.min(1, Math.max(0, (z - fNear) / fSpan)) : 1);
        var coarse = foc && z < FAR && (z < foc.near || z > foc.far);
        var th = coarse ? THR[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] : THR[(y & 3) * 4 + (x & 3)];
        if (band !== 1 && z < FAR) th = 0.5 + (th - 0.5) * band;
        var lv = l * 3 + th - 0.5;
        px[k] = lv < 0.5 ? 0 : lv < 1.5 ? 1 : lv < 2.5 ? 2 : 3;
      }
      return r.image;
    };

    /* after present: particles straight into the tone image, hidden behind nearer surfaces */
    r.dot = function (p, tone, size) {
      begin();
      var q = view(p); if (q[2] < near) return;
      var P = proj(q), s = Math.max(1, Math.round((size || 0) * F / q[2])), x0 = Math.round(P[0] - s / 2), y0 = Math.round(P[1] - s / 2);
      for (var yy = y0; yy < y0 + s; yy++) for (var xx = x0; xx < x0 + s; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        var k = yy * W + xx; if (q[2] < depth[k]) px[k] = tone;
      }
    };
    r.streak = function (a, b, tone) {
      begin();
      var qa = view(a), qb = view(b); if (qa[2] < near || qb[2] < near) return;
      var A = proj(qa), B = proj(qb), n = Math.max(1, Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]))));
      for (var i = 0; i <= n; i++) {
        var t = i / n, xx = Math.round(A[0] + (B[0] - A[0]) * t), yy = Math.round(A[1] + (B[1] - A[1]) * t);
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        var k = yy * W + xx; if (A[2] + (B[2] - A[2]) * t < depth[k]) px[k] = tone;
      }
    };

    /* for apps without lo-game: write the tone image into a canvas ImageData of the same size */
    var RGB = TONES.map(function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
    r.paint = function (imageData) {
      var d = imageData.data;
      for (var i = 0, o = 0; i < N; i++, o += 4) { var c = RGB[px[i]]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
      return imageData;
    };

    r.clear(1);
    return r;
  }

  return {
    VERSION: VERSION, TONES: TONES.slice(), create: create,
    add: add, sub: sub, scale: scale, dot: dot, cross: cross, norm: norm, rotX: rotX, rotY: rotY, rotZ: rotZ,
    box: box, ico: ico, transform: transform, move: move, paint: paint, merge: merge,
    builder: builder, shadow: shadow
  };
})();
