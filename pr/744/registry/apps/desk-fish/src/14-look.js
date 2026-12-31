/* How a creature is drawn: a profile, soft fins and marks on the flank, all laid out along the swimming body
   (u: 0 snout .. 1 tail root, v: -1 belly .. 1 back), so the drawing bends and turns with it. The species
   themselves are data, in 16-kinds.js. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.look = (function () {
  var P = 0, I = 3, pen = DF.pen, swim = DF.swim;

  function curve(k) {
    var pts = []; k.forEach(function (p) { pts.push(p[0], p[1]); });
    var sm = pen.smooth(pts, 10), t = new Float32Array(65), j = 0;
    for (var i = 0; i <= 64; i++) {
      var u = i / 64;
      while (j + 4 < sm.length && sm[j + 2] < u) j += 2;
      var a = sm[j], b = sm[j + 2], w = b > a ? (u - a) / (b - a) : 0;
      t[i] = Math.max(0, sm[j + 1] + (sm[j + 3] - sm[j + 1]) * Math.max(0, Math.min(1, w)));
    }
    return function (u) { var x = Math.max(0, Math.min(1, u)) * 64, i = Math.min(63, x | 0); return t[i] + (t[i + 1] - t[i]) * (x - i); };
  }
  function fan(n, a0, a1, lens, u, v0, v1) {
    var o = [];
    for (var i = 0; i < n; i++) {
      var k = n === 1 ? 0 : i / (n - 1), li = k * (lens.length - 1), l0 = Math.floor(li), l1 = Math.min(lens.length - 1, l0 + 1);
      o.push({ u: u, v: v0 + (v1 - v0) * k, a: a0 + (a1 - a0) * k, len: lens[l0] + (lens[l1] - lens[l0]) * (li - l0) });
    }
    return o;
  }
  function row(n, u0, u1, v, a0, a1, lens) {
    var o = fan(n, a0, a1, lens, 0, v, v);
    for (var i = 0; i < n; i++) o[i].u = u0 + (u1 - u0) * i / (n - 1);
    return o;
  }

  var KINDS = {};
  /* register one creature's look. From the drawing it also works out what the swimming module needs: where each
     ray starts and points. Fields: len, top / bot (profile above and below the spine, shares of the length),
     wide (thickness, a share of the height), body (tone), fins, feelers, eye, marks(k); see 16-kinds.js */
  function add(K) {
    KINDS[K.id] = K;
    K.topAt = curve(K.top); K.botAt = curve(K.bot); K.raySpecs = []; K.groups = []; K.feelerIdx = [];
    function ray(r, fin, side) {
      K.raySpecs.push({ u: r.u, v: r.v, a: r.a, len: r.len, nodes: fin.nodes || 2, stiff: fin.stiff || 12, flap: fin.flap || 0, side: side || 0 });
      return K.raySpecs.length - 1;
    }
    K.fins.forEach(function (fin) {
      (fin.flank ? [-1, 1] : [0]).forEach(function (side) {
        K.groups.push({ fin: fin, side: side, idx: fin.rays.map(function (r) { return ray(r, fin, side); }) });
      });
    });
    (K.feelers || []).forEach(function (f) {
      [-1, 1].forEach(function (side) { K.feelerIdx.push({ side: side, i: ray(f, { nodes: 3, stiff: 9 }, side) }); });
    });
    return K;
  }

  function body(id, size, x, y, z, dir) {
    var K = KINDS[id], len = K.len * size, o = { p: {}, f: {}, u: {}, s: {} };
    var spec = {
      len: len, beat: K.beat, wave: K.wave, sway: K.sway, bend: K.bend, joints: K.joints,
      rays: K.raySpecs.map(function (r) {
        return {
          len: r.len * len, nodes: r.nodes, stiff: r.stiff,
          root: function (b, out) {
            swim.at(b, r.u, o);
            var h = (r.v > 0 ? K.topAt(r.u) : K.botAt(r.u)) * len * r.v, w = r.side ? r.side * K.wide * (K.topAt(r.u) + K.botAt(r.u)) / 2 * len * Math.sqrt(Math.max(0, 1 - r.v * r.v)) : 0;
            out.p.x = o.p.x + o.u.x * h + o.s.x * w; out.p.y = o.p.y + o.u.y * h + o.s.y * w; out.p.z = o.p.z + o.u.z * h + o.s.z * w;
            var a = r.a + (r.flap ? Math.sin(b.phase * 0.55 + (r.side > 0 ? 0.5 : 0)) * r.flap * 0.5 : 0);
            var c = -Math.cos(a), s = Math.sin(a), q = r.side * 0.45;
            out.d.x = o.f.x * c + o.u.x * s + o.s.x * q; out.d.y = o.f.y * c + o.u.y * s + o.s.y * q; out.d.z = o.f.z * c + o.u.z * s + o.s.z * q;
          }
        };
      })
    };
    var b = swim.make(spec, x, y, z, dir);
    b.kind = id;
    return b;
  }

  /* draw one creature on a surface, joints and rays given in the surface's own pixels */
  function draw(s, b) {
    var K = KINDS[b.kind], len = b.spec.len, i, j, small = len < 46, o = { p: {}, f: {}, u: {}, s: {} }, start = pen.mark();
    swim.at(b, 0.3, o);
    var near = o.s.z >= 0 ? 1 : -1;

    /* a point on the skin; nz tells whether it faces the viewer */
    function skin(u, v, sd) {
      swim.at(b, u, o);
      var hh = K.topAt(u) + K.botAt(u), h = (v > 0 ? K.topAt(u) : K.botAt(u)) * len, w = K.wide * hh / 2 * len, c = Math.sqrt(Math.max(0, 1 - v * v)) * sd;
      return { x: o.p.x + o.u.x * h * v + o.s.x * w * c, y: o.p.y + o.u.y * h * v + o.s.y * w * c, nz: o.u.z * v / Math.max(1, h) + o.s.z * c / Math.max(1, w) };
    }
    function along(r, f, k) {
      var t = Math.min(r.length - 1.0001, f * (r.length - 1)), a = Math.floor(t);
      return r[a][k] + (r[a + 1][k] - r[a][k]) * (t - a);
    }

    /* ---- fins ---- */
    function fin(gr) {
      var F = gr.fin, rs = gr.idx.map(function (q) { return b.rays[q]; }), n = rs.length, q, k, t;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (q = 0; q < n; q++) for (k = 0; k < rs[q].length; k++) {
        var p = rs[q][k]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      x0 = Math.floor(x0) - 4; y0 = Math.floor(y0) - 4;
      var L = pen.layer(Math.ceil(x1) - x0 + 5, Math.ceil(y1) - y0 + 5);
      function X(r, f) { return along(r, f, "x") - x0; }
      function Y(r, f) { return along(r, f, "y") - y0; }
      /* the edge at a share of the rays' length, drawn in between the tips when it is scalloped */
      function edge(f, scallop) {
        var e = [];
        for (var a = 0; a < n; a++) {
          e.push(X(rs[a], f), Y(rs[a], f));
          if (scallop && a < n - 1) e.push((X(rs[a], f - scallop) + X(rs[a + 1], f - scallop)) / 2, (Y(rs[a], f - scallop) + Y(rs[a + 1], f - scallop)) / 2);
        }
        return small ? e : pen.smooth(e, 4);
      }
      function wing(f, scallop) {
        var up = [], dn = [], root = [], a;
        for (a = 0; a < n; a++) root.unshift(X(rs[a], 0), Y(rs[a], 0));
        for (a = 0; a < f - 0.02; a += 0.125) { up.push(X(rs[0], a), Y(rs[0], a)); dn.unshift(X(rs[n - 1], a), Y(rs[n - 1], a)); }
        return up.concat(edge(f, scallop), dn, root);
      }
      function rib(r, from, to, c) {
        var e = [];
        for (var a = 0; a <= 4; a++) { t = from + (to - from) * a / 4; e.push(X(r, t), Y(r, t)); }
        pen.path(L, e, c, L);
      }
      pen.poly(L, wing(0.998, F.scallop), F.band ? F.bandTone : F.tone);
      if (F.band) pen.poly(L, wing(F.band, F.scallop ? 0.10 : 0), F.tone, L);
      if (F.ray !== undefined) for (q = 1; q < n - 1; q++) {
        rib(rs[q], 0, F.band || 0.93, F.ray);
        if (F.band && F.ray2 !== undefined) rib(rs[q], F.band, 0.95, F.ray2);
      }
      for (q = 1; q <= (F.bars || 0); q++) { pen.path(L, edge(q / (F.bars + 1), 0), F.barTone, L); if (!small) pen.path(L, edge(q / (F.bars + 1) + 0.06, 0), F.barTone, L); }
      if (F.stripe !== undefined) rib(rs[(n - 1) / 2], 0, 0.9, F.stripe);
      if (F.spine) { var e = []; for (q = 0; q <= 4; q++) e.push(X(rs[0], q * 0.248), Y(rs[0], q * 0.248)); pen.ribbon(L, e, function (a) { return F.spine * (1 - 0.5 * a); }, I); }
      pen.contour(L, F.ink === undefined ? I : F.ink);
      pen.lay(s, L, x0, y0);
    }
    function feeler(f) {
      var pts = [];
      b.rays[f.i].forEach(function (p) { pts.push(p.x, p.y); });
      pen.path(s, small ? pts : pen.smooth(pts, 4), I);
    }

    K.feelerIdx.forEach(function (f) { if (f.side !== near) feeler(f); });
    K.groups.forEach(function (gr) { if (gr.fin.flank && gr.side !== near) fin(gr); });
    K.groups.forEach(function (gr) { if (!gr.fin.flank) fin(gr); });

    /* ---- the body: a tube of ellipses, only the half that faces the viewer ---- */
    var m = 0, bx = 1e9, by = 1e9, ex = -1e9, ey = -1e9;
    for (i = 0; i <= 8; i++) m = Math.max(m, K.topAt(i / 8), K.botAt(i / 8));
    m = m * len + 3;
    b.pts.forEach(function (p) { bx = Math.min(bx, p.x - m); by = Math.min(by, p.y - m); ex = Math.max(ex, p.x + m); ey = Math.max(ey, p.y + m); });
    bx = Math.floor(bx); by = Math.floor(by);
    var L = pen.layer(Math.ceil(ex) - bx + 2, Math.ceil(ey) - by + 2);
    var NS = Math.max(9, Math.min(30, Math.round(len / 3.5))), NV = small ? 5 : 7, ring = [], a;
    for (i = 0; i <= NS; i++) {
      a = [];
      for (j = 0; j < NV * 2; j++) { var ph = j / NV * Math.PI; a.push(skin(i / NS, Math.sin(ph), Math.cos(ph) >= 0 ? 1 : -1)); }
      ring.push(a);
    }
    for (i = 0; i < NS; i++) for (j = 0; j < NV * 2; j++) {
      var j2 = (j + 1) % (NV * 2), a0 = ring[i][j], a1 = ring[i][j2], c0 = ring[i + 1][j], c1 = ring[i + 1][j2];
      if (a0.nz < 0 && a1.nz < 0 && c0.nz < 0 && c1.nz < 0) continue;
      pen.poly(L, [a0.x - bx, a0.y - by, a1.x - bx, a1.y - by, c1.x - bx, c1.y - by, c0.x - bx, c0.y - by], K.body);
    }
    /* both flanks while it turns: a bent body shows one near the head and the other near the tail */
    [-near, near].forEach(function (sd) {
      if (skin(0.1, 0, sd).nz <= 0 && skin(0.45, 0, sd).nz <= 0 && skin(0.85, 0, sd).nz <= 0) return;
      K.marks(painter(L, skin, sd, len, bx, by));
      eye(L, sd);
    });
    /* no line across the tail root: the body runs on into the tail */
    var end = b.pts[b.n - 1], ef = b.fwd[b.n - 1], keep = Math.abs(ef.x) + Math.abs(ef.y) > 0.5 ? L.px.slice() : null;
    pen.contour(L, function (x, y) { return keep && (x + 0.5 + bx - end.x) * -ef.x + (y + 0.5 + by - end.y) * -ef.y > -1.6 ? keep[y * L.w + x] : I; });
    pen.lay(s, L, bx, by);
    K.groups.forEach(function (gr) { if (gr.fin.flank && gr.side === near) fin(gr); });
    K.feelerIdx.forEach(function (f) { if (f.side === near) feeler(f); });
    pen.release(start);

    function eye(L, sd) {
      var E = K.eye, e = skin(E.u, E.v, sd);
      if (e.nz <= 0) return;
      swim.at(b, E.u, o);
      var r = E.r * len, fx = Math.max(0.4, Math.abs(o.s.z)), x = e.x - bx, y = e.y - by, fd = o.f.x >= 0 ? 1 : -1;
      /* a small eye has no room for its own ring: a light disc with a pupil reads better */
      if (r < 3.4) {
        r = Math.max(r, 2.3);
        pen.disc(L, x, y, (r + 0.7) * fx, r + 0.7, P, L);
        pen.disc(L, x + fd * 0.3, y, r * 0.72 * fx, r * 0.72, I, L);
        if (r > 2.6) pen.set(L, x + fd * 0.8, y - r * 0.4, P);
        return;
      }
      pen.disc(L, x, y, (r + 1) * fx, r + 1, I, L); pen.disc(L, x, y, r * fx, r, P, L);
      pen.disc(L, x + fd * 0.3 * fx, y, r * 0.66 * fx, r * 0.66, I, L);
      pen.set(L, x + fd * r * 0.25, y - r * 0.38, P);
    }
  }

  /* what a species' marks(k) may paint on the flank; every shape is given in (u, v) and clipped to the body */
  function painter(L, skin, sd, len, bx, by) {
    function to(u, v, out) { var q = skin(u, v, sd); out.push(q.x - bx, q.y - by); return q.nz; }
    function seen(u, v) { return skin(u, v, sd).nz > 0; }
    function val(f, u) { return typeof f === "function" ? f(u) : f; }
    var small = len < 46, k = {
      small: small,
      /* an area between two lines along the body, v0 and v1 numbers or fn(u) */
      band: function (v0, v1, u0, u1, c) {
        /* piece by piece, so that only the part of it that faces the viewer is painted */
        var n = small ? 7 : 12, ax = null;
        for (var q = 0; q <= n; q++) {
          var u = u0 + (u1 - u0) * q / n, p = [];
          to(u, val(v0, u), p); to(u, val(v1, u), p);
          if (ax && skin(u, 0, sd).nz > 0) pen.poly(L, [ax[0], ax[1], ax[2], ax[3], p[2], p[3], p[0], p[1]], c, L);
          ax = p;
        }
      },
      /* a line along the body, w a share of the length */
      stripe: function (u0, u1, v0, v1, w, c) {
        var p = [];
        for (var q = 0; q <= 12; q++) to(u0 + (u1 - u0) * q / 12, v0 + (v1 - v0) * q / 12, p);
        if (!seen((u0 + u1) / 2, v0)) return;
        if (w * len < 1.6) pen.path(L, p, c, L);
        else pen.ribbon(L, p, function (t) { return w * len * Math.min(1, 0.35 + t * 3) * (1 - 0.35 * t); }, c, L);
      },
      spot: function (u, v, r, c) { var q = skin(u, v, sd); if (q.nz > 0) pen.disc(L, q.x - bx, q.y - by, Math.max(0.8, r * len), Math.max(0.8, r * len), c, L); },
      /* a line across the body, bowed toward the tail */
      gill: function (u, v0, v1, bow, c) {
        var p = [];
        for (var q = 0; q <= 8; q++) to(u + bow * Math.sin(Math.PI * q / 8), v0 + (v1 - v0) * q / 8, p);
        if (seen(u, 0)) pen.path(L, p, c, L);
      },
      mouth: function (u0, v0, u1, v1) {
        var p = [];
        to(u0, v0, p); to((u0 + u1) / 2, v0 * 0.4 + v1 * 0.6, p); to(u1, v1, p);
        if (seen(0.1, 0)) pen.path(L, p, I, L);
      },
      scales: function (u0, u1, du, dv, c, high) {
        for (var v = -0.72, r = 0; v <= 0.80; v += dv, r++) for (var u = u0 + (r % 2 ? du / 2 : 0); u < u1; u += du) {
          var p = [];
          to(u, v + dv * 0.42, p); to(u + du * 0.34, v + dv * 0.2, p); to(u + du * 0.40, v - dv * 0.1, p); to(u + du * 0.1, v - dv * 0.42, p);
          if (seen(u, v)) pen.path(L, p, v > 0.25 ? high : c, L);
        }
      },
      plates: function (u0, u1, du, lean, c) {
        for (var u = u0; u < u1; u += du) {
          var p = [];
          to(u, 0.6, p); to(u + lean, 0.0, p); to(u, -0.72, p);
          if (seen(u, 0)) pen.path(L, p, c, L);
        }
      }
    };
    return k;
  }
  return { KINDS: KINDS, add: add, body: body, draw: draw, fan: fan, row: row };
})();
