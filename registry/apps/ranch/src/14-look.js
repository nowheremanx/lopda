/* How a land animal is drawn: a side-view body laid out along its length (u: -0.5 rump .. +0.5 chest,
   h: height above the ground in shares of the body length), a head and neck that swing down to graze or
   rest, legs that follow the gait, and soft rays (tails, ears, beards) trailing behind. The species
   themselves are data, in 16-kinds.js. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.look = (function () {
  var P = 0, M = 1, D = 2, I = 3, pen = DF.pen, walk = DF.walk;
  var KINDS = {};

  /* a profile curve through [u, h] points, u in 0..1, sampled into a table */
  function curve(pts) {
    var q = [];
    pts.forEach(function (p) { q.push(p[0], p[1]); });
    var sm = pen.smooth(q, 10), t = new Float32Array(65), j = 0, i;
    for (i = 0; i <= 64; i++) {
      var u = i / 64;
      while (j + 4 < sm.length && sm[j + 2] < u) j += 2;
      var a = sm[j], b = sm[j + 2], w = b > a ? (u - a) / (b - a) : 0;
      t[i] = Math.max(0, sm[j + 1] + (sm[j + 3] - sm[j + 1]) * Math.max(0, Math.min(1, w)));
    }
    return function (u) { var x = Math.max(0, Math.min(1, u)) * 64, i = Math.floor(Math.min(63, x)); return t[i] + (t[i + 1] - t[i]) * (x - i); };
  }

  /* register one species' look and work out what the walking body needs: its length, stride and rays */
  function add(K) {
    KINDS[K.id] = K;
    K.topAt = curve(K.top); K.botAt = curve(K.bot);
    K.raySpecs = (K.rays || []).map(function (r) {
      return {
        at: r.at || "tail", s: r.s || 0, t: r.t || 0, a: r.a || 0, len: r.len, nodes: r.nodes || 3,
        stiff: r.stiff || 12, droop: r.droop || 0, w: r.w || 0.03, wTip: r.wTip === undefined ? 0.012 : r.wTip,
        tone: r.tone === undefined ? K.body : r.tone
      };
    });
    return K;
  }

  function pose(b) {
    var K = b.K, legL = K.legs.len, amp = Math.min(1, b.v / 8);
    var bob = (K.hop ? Math.abs(Math.sin(b.phase)) * K.hop : Math.sin(b.phase * 2) * 0.012) * amp;
    return { bob: bob, amp: amp, rest: b.rest, swim: b.swim, drop: b.rest * legL * 0.78 + b.swim * legL * 0.72 };
  }

  /* where the head and neck point: up and forward at rest, swung down to the grass to graze */
  function headPose(b, P0) {
    var K = b.K, g = b.graze, H = K.head;
    var a = H.a + (H.graze - H.a) * g - (H.rest || 0) * P0.rest + Math.sin(b.phase * 2) * 0.025 * P0.amp;
    return { a: a, pu: K.neck.u + (H.fwd || 0) * g, ph: K.neck.h + P0.bob - P0.drop - (H.low || 0) * g, ca: Math.cos(a), sa: Math.sin(a) };
  }
  /* a point in head coordinates (s along the neck axis, t across it, up positive) in shares of the length */
  function headPt(b, s, t) {
    var H = headPose(b, pose(b)), L = b.spec.len;
    var u = H.pu + s * H.ca - t * H.sa, h = H.ph + s * H.sa + t * H.ca;
    return { u: u, h: h, x: b.x + b.dir * u * L * b.sz, y: b.y - h * L };
  }

  function rootRay(b, r, out) {
    var K = b.K, L = b.spec.len, P0 = pose(b);
    if (r.at === "tail") {
      var h = K.topAt(0.03) + P0.bob - P0.drop - 0.015;
      out.p.x = b.x + b.dir * (-0.47) * L * b.sz;
      out.p.y = b.y - h * L;
      var a = r.a + Math.sin(b.t * (K.tailRate || 1.8) + b.x * 0.013) * (K.tailWag || 0.12);
      out.d.x = b.dir * Math.cos(a) * b.sz;
      out.d.y = -Math.sin(a);
    } else {
      var q = headPt(b, r.s, r.t), H = headPose(b, P0), a2 = H.a + r.a;
      out.p.x = q.x; out.p.y = q.y;
      out.d.x = b.dir * Math.cos(a2) * b.sz;
      out.d.y = -Math.sin(a2);
    }
  }

  function body(id, size, x, y, dir) {
    var K = KINDS[id], len = K.len * size;
    var spec = {
      len: len, stride: (K.stride || 0.42) * len,
      rays: K.raySpecs.map(function (r) {
        return { len: r.len * len, nodes: r.nodes, stiff: r.stiff, droop: r.droop, root: function (b, out) { rootRay(b, r, out); } };
      })
    };
    var b = walk.make(spec, x, y, dir);
    b.kind = id; b.K = K;
    walk.steer(b, { x: x, y: y, speed: 0, still: true }, 1 / 30);
    return b;
  }
  function settle(b) {
    for (var i = 0; i < 36; i++) walk.steer(b, { x: b.x, y: b.y, speed: 0, still: true }, 1 / 30);
    return b;
  }

  /* draw one animal on a surface; its ground point (b.x, b.y) and rays are in the surface's own pixels */
  function draw(s, b) {
    var K = KINDS[b.kind], len = b.spec.len, dir = b.dir, sz = b.sz, P0 = pose(b), i, j;
    var start = pen.mark(), HP = headPose(b, P0);
    function X(u) { return b.x + dir * u * len * sz; }
    function Y(h) { return b.y - h * len; }
    function HPt(sq, tq) {
      var u = HP.pu + sq * HP.ca - tq * HP.sa, h = HP.ph + sq * HP.sa + tq * HP.ca;
      return { x: X(u), y: Y(h) };
    }
    var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    function grow(x, y) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }

    /* ---- the shapes ---- */
    var NT = 14, torso = [], t, w;
    for (i = 0; i <= NT; i++) {
      t = i / NT;
      w = K.wool ? Math.sin(t * Math.PI * K.wool.n) * K.wool.amp * (0.65 + 0.35 * Math.sin(t * 3.1)) : 0;
      torso.push(X(t - 0.5), Y(K.topAt(t) + P0.bob - P0.drop + w));
    }
    for (i = NT; i >= 0; i--) {
      t = i / NT;
      w = K.wool ? Math.sin(t * Math.PI * K.wool.n) * K.wool.amp * 0.55 : 0;
      torso.push(X(t - 0.5), Y(K.botAt(t) + P0.bob - P0.drop - w));
    }
    for (i = 0; i < torso.length; i += 2) grow(torso[i], torso[i + 1]);
    var head = [];
    K.head.shape.forEach(function (p) { var q = HPt(p[0], p[1]); head.push(q.x, q.y); grow(q.x, q.y); });
    /* ornaments that stick out of the head */
    (K.horns || []).forEach(function (h) { h.pts.forEach(function (p) { var q = HPt(p[0], p[1]); grow(q.x, q.y); }); });
    (K.comb || []).forEach(function (c) { var q = HPt(c.s, c.t); grow(q.x - c.r * len, q.y - c.r * len); grow(q.x + c.r * len, q.y + c.r * len); });
    if (K.beak) K.beak.forEach(function (p) { var q = HPt(p[0], p[1]); grow(q.x, q.y); });
    if (K.mane) { var m0 = HPt(K.mane.s0, K.mane.t), m1 = HPt(K.mane.s1, K.mane.t + K.mane.len); grow(m0.x, m0.y); grow(m1.x, m1.y); grow(m1.x, m1.y - len * 0.1); }
    /* rays: tails, ears, beards */
    var rayPts = [];
    (b.rays || []).forEach(function (r) {
      var pts = [];
      r.forEach(function (q) { pts.push(q.x, q.y); grow(q.x, q.y); });
      rayPts.push(pts);
    });

    /* ---- legs: four for beasts, two for birds; the far pair sits behind and darker ---- */
    var legs = [], LN = K.legs.n, U = K.legs.u;
    function legGeom(u0, p) {
      var hipH = K.botAt(Math.max(0, Math.min(1, u0 + 0.5))) + P0.bob - P0.drop + 0.03;
      var swing = Math.sin(p) * P0.amp * (K.legs.swing || 0.15);
      var lift = Math.max(0, Math.cos(p)) * P0.amp * (K.legs.lift || 0.06) * (1 - P0.rest) * (1 - P0.swim);
      var footU = u0 + swing, footH = Math.max(0, lift);
      var kneeU = (u0 + footU) / 2 + (K.legs.knee || 0.03) * (LN === 2 ? 0.3 : 1), kneeH = (hipH + footH) / 2 + 0.012;
      return { pts: [[u0, hipH], [kneeU, kneeH], [footU, footH]], footU: footU, footH: footH };
    }
    function addLeg(u0, p, far) { var g = legGeom(u0, p); g.far = far; g.tone = far ? (K.legs.farTone === undefined ? D : K.legs.farTone) : (K.legs.tone === undefined ? K.body : K.legs.tone); g.pts.forEach(function (q) { grow(X(q[0]) - dir * len * 0.04, Y(q[1])); grow(X(q[0]) + dir * len * 0.04, Y(q[1])); }); legs.push(g); return g; }
    if (LN === 2) { addLeg(U[0], b.phase, true); addLeg(U[0], b.phase + Math.PI, false); }
    else {
      addLeg(U[0], b.phase + Math.PI, true); addLeg(U[1], b.phase, true);
      addLeg(U[0], b.phase + Math.PI, false); addLeg(U[1], b.phase, false);
    }

    bx0 = Math.floor(bx0) - 5; by0 = Math.floor(by0) - 5;
    var W = Math.ceil(bx1) - bx0 + 11, H = Math.ceil(by1) - by0 + 11, ox = bx0, oy = by0;

    function drawLeg(L, g) {
      var pts = [];
      g.pts.forEach(function (q) { pts.push(X(q[0]) - ox, Y(q[1]) - oy); });
      var thick = K.legs.thick * len;
      if (LN === 2) {
        pen.ribbon(L, pen.smooth(pts, 4), function (t2) { return Math.max(1.2, thick * (0.85 - 0.25 * t2)); }, g.tone);
        var fx = X(g.footU) - ox, fy = Y(g.footH) - oy, fl = Math.max(2.5, len * 0.05);
        pen.line(L, fx, fy, fx + dir * fl, fy, g.tone);
        pen.line(L, fx, fy, fx - dir * fl * 0.55, fy, g.tone);
        pen.line(L, fx + dir * fl, fy, fx + dir * fl * 1.15, fy + 1.5, g.tone);
      } else {
        pen.ribbon(L, pen.smooth(pts, 4), function (t2) { return Math.max(1.8, thick * (1.1 - 0.42 * t2)); }, g.tone);
        if (K.legs.foot === "hoof") {
          var hx = X(g.footU) - ox, hy = Y(g.footH) - oy, hw = Math.max(1.8, thick * 0.56), hh = Math.max(2.2, len * 0.036);
          pen.poly(L, [hx - hw, hy + hh * 0.2, hx + hw, hy + hh * 0.2, hx + hw * 0.92, hy - hh * 1.2, hx - hw * 0.92, hy - hh * 1.2], K.legs.footTone === undefined ? I : K.legs.footTone);
        }
      }
    }

    /* far legs first, on a layer of their own so they keep their own outline behind the body */
    var Lf = pen.layer(W, H);
    legs.forEach(function (g) { if (g.far) drawLeg(Lf, g); });
    pen.contour(Lf, I);
    pen.lay(s, Lf, ox, oy);

    var L = pen.layer(W, H);

    /* tail first, behind the body */
    (K.raySpecs || []).forEach(function (r, q) {
      if (r.at !== "tail" || !rayPts[q] || rayPts[q].length < 4) return;
      var pts = [];
      for (i = 0; i < rayPts[q].length; i += 2) pts.push(rayPts[q][i] - ox, rayPts[q][i + 1] - oy);
      var line = rayPts[q].length > 4 ? pen.smooth(pts, 4) : pts;
      pen.ribbon(L, line, function (t2) { return Math.max(1.4, (r.w + (r.wTip - r.w) * t2) * len); }, r.tone);
    });

    pen.poly(L, torso.map(function (v, q) { return q % 2 ? v - oy : v - ox; }), K.body);
    pen.poly(L, head.map(function (v, q) { return q % 2 ? v - oy : v - ox; }), K.head.tone === undefined ? K.body : K.head.tone);

    /* marks on the coat, clipped to the body already laid down */
    if (K.marks) K.marks(painter(L, ox, oy));

    /* mane along the neck */
    if (K.mane) {
      var M0 = K.mane, top = [], bot = [];
      for (i = 0; i <= 8; i++) {
        var ss = M0.s0 + (M0.s1 - M0.s0) * i / 8, sw = Math.sin(i * 1.9 + b.phase) * 0.02;
        var a = HPt(ss, M0.t), c = HPt(ss - 0.03, M0.t + M0.len * (0.8 + 0.2 * Math.sin(i * 1.3)) + sw);
        bot.push(a.x - ox, a.y - oy); top.push(c.x - ox, c.y - oy);
      }
      pen.poly(L, top.concat(bot.reverse()), M0.tone);
    }
    /* horns, comb and beak live in head coordinates */
    (K.horns || []).forEach(function (h) {
      var pts = [];
      h.pts.forEach(function (p) { var q = HPt(p[0], p[1]); pts.push(q.x - ox, q.y - oy); });
      pen.ribbon(L, pen.smooth(pts, 4), h.w * len, h.tone);
    });
    if (K.beak) {
      var bp = [];
      K.beak.forEach(function (p) { var q = HPt(p[0], p[1]); bp.push(q.x - ox, q.y - oy); });
      pen.poly(L, bp, K.beakTone === undefined ? M : K.beakTone);
    }
    (K.comb || []).forEach(function (c) { var q = HPt(c.s, c.t); pen.disc(L, q.x - ox, q.y - oy, c.r * len, c.r * len, K.combTone === undefined ? I : K.combTone); });

    /* near legs */
    legs.forEach(function (g) { if (!g.far) drawLeg(L, g); });

    /* ears and beards: the remaining rays, in front of the head */
    (K.raySpecs || []).forEach(function (r, q) {
      if (r.at === "tail" || !rayPts[q] || rayPts[q].length < 4) return;
      var pts = [];
      for (i = 0; i < rayPts[q].length; i += 2) pts.push(rayPts[q][i] - ox, rayPts[q][i + 1] - oy);
      var line = rayPts[q].length > 4 ? pen.smooth(pts, 4) : pts;
      pen.ribbon(L, line, function (t2) { return Math.max(1.2, (r.w + (r.wTip - r.w) * t2) * len); }, r.tone);
    });

    /* face */
    var E = K.eye, eq = HPt(E.s, E.t), ex = eq.x - ox, ey = eq.y - oy, er = Math.max(1.7, E.r * len);
    pen.disc(L, ex, ey, er + 0.9, er + 0.9, I);
    pen.disc(L, ex, ey, er, er, P);
    pen.disc(L, ex + dir * er * 0.34, ey, er * 0.56, er * 0.56, I);
    if (er > 2.4) pen.set(L, ex + dir * er * 0.05, ey - er * 0.45, P);
    if (K.nose) {
      var nq = HPt(K.nose.s, K.nose.t), nr = Math.max(0.9, K.nose.r * len || 1.1);
      pen.disc(L, nq.x - ox, nq.y - oy, nr, nr * 0.8, I);
    }
    if (K.mouth) {
      var mq0 = HPt(K.mouth[0], K.mouth[1]), mq1 = HPt(K.mouth[2], K.mouth[3]);
      pen.line(L, mq0.x - ox, mq0.y - oy, mq1.x - ox, mq1.y - oy, I);
    }

    pen.contour(L, I);
    pen.lay(s, L, ox, oy);
    pen.release(start);

    /* what a species' marks(k) may paint: every shape is in body or head shares and clipped to the animal */
    function painter(L, ox, oy) {
      function pt(u, h) { return [X(u) - ox, Y(h + P0.bob - P0.drop) - oy]; }
      return {
        len: len, small: len < 34,
        /* an oval on the flank: u -0.5..0.5, h above the ground */
        patch: function (u, h, ru, rh, tone) {
          var p = [], n = 10, i, a, q;
          for (i = 0; i < n; i++) { a = i / n * 2 * Math.PI; q = pt(u + Math.cos(a) * ru, h + Math.sin(a) * rh); p.push(q[0], q[1]); }
          pen.poly(L, p, tone, L);
        },
        stripe: function (u0, h0, u1, h1, w2, tone) {
          var p = [], q, z;
          for (q = 0; q <= 8; q++) { var t2 = q / 8; z = pt(u0 + (u1 - u0) * t2, h0 + (h1 - h0) * t2); p.push(z[0], z[1]); }
          if (w2 * len < 1.8) pen.path(L, p, tone, L); else pen.ribbon(L, p, w2 * len, tone, L);
        },
        hpatch: function (sq, tq, rs, rt, tone) {
          var p = [], n = 10, i, a, q;
          for (i = 0; i < n; i++) { a = i / n * 2 * Math.PI; q = HPt(sq + Math.cos(a) * rs, tq + Math.sin(a) * rt); p.push(q.x - ox, q.y - oy); }
          pen.poly(L, p, tone, L);
        },
        hstripe: function (s0, t0, s1, t1, w2, tone) {
          var p = [], q, z;
          for (q = 0; q <= 6; q++) { var tt = q / 6; z = HPt(s0 + (s1 - s0) * tt, t0 + (t1 - t0) * tt); p.push(z.x - ox, z.y - oy); }
          if (w2 * len < 1.8) pen.path(L, p, tone, L); else pen.ribbon(L, p, w2 * len, tone, L);
        }
      };
    }
  }

  return { KINDS: KINDS, add: add, body: body, draw: draw, settle: settle };
})();
