/* Walking bodies: how a land animal moves over a field, without a word about how it looks.
   The ground is a flat plane seen from the side (x across, y nearer the viewer lower down); a body is one point on
   it that faces left or right, walks with a gait phase, turns around in place, and carries soft rays (tails, ears,
   manes) that trail behind. Nothing here draws or knows a species: the look reads the body and the rays.

   Physics, kept cheap: speed eases toward what the errand wants and brakes as it arrives, the gait phase follows
   distance walked, a turn is a quick half-circle that narrows the body instead of flipping it, and the head eases
   down to graze or drink.

   spec: {len, stride, rays: [{len, nodes, stiff, droop, root(body, out)}]} */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.walk = (function () {
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mix(a, b, k) { return a + (b - a) * k; }

  function make(spec, x, y, dir) {
    var b = {
      spec: spec, x: x, y: y, dir: dir < 0 ? -1 : 1, v: 0, phase: 0, sz: 1,
      turn: null, graze: 0, rest: 0, swim: 0, flap: 0, rays: null, t: 0
    };
    return b;
  }

  /* want: {x, y, speed, dir?, graze?, rest?, swim?, still?, flap?, arrive?} */
  function steer(b, want, dt) {
    b.t += dt;
    var dx = (want.x === undefined ? b.x : want.x) - b.x, dy = (want.y === undefined ? b.y : want.y) - b.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var speed = want.speed || 0;

    /* turning around in place: the body narrows to nothing and opens again facing the other way */
    if (b.turn) {
      var T = b.turn;
      T.t += dt / T.dur;
      if (T.t >= 0.5 && !T.flipped) { T.flipped = true; b.dir = T.to; }
      if (T.t >= 1) { b.turn = null; b.sz = 1; }
      else b.sz = 1 - 0.68 * Math.sin(Math.PI * T.t);
    } else if (speed > 0 && !want.still) {
      var face = want.dir ? (want.dir < 0 ? -1 : 1) : (Math.abs(dx) > 5 ? (dx < 0 ? -1 : 1) : b.dir);
      if (face !== b.dir) b.turn = { from: b.dir, to: face, t: 0, dur: 0.4 + 0.001 * b.spec.len, flipped: false };
    }

    var targetV = 0;
    if (!b.turn && !want.still && speed > 0) {
      targetV = want.arrive === false ? speed : Math.min(speed, d * 2.2 + 3);
    }
    b.v += (targetV - b.v) * Math.min(1, dt * 3.4);
    if (b.v < 0.02 && !targetV) b.v = 0;
    if (b.v > 0 && d > 0.01) {
      var step = Math.min(b.v * dt, d);
      b.x += dx / d * step;
      b.y += dy / d * step;
    }

    var g = want.graze || 0;
    b.graze += (g - b.graze) * Math.min(1, dt * 3.4);
    var rest = want.rest ? 1 : 0;
    b.rest += (rest - b.rest) * Math.min(1, dt * 2.6);
    var swim = want.swim ? 1 : 0;
    b.swim += (swim - b.swim) * Math.min(1, dt * 3);
    if (want.flap && b.flap <= 0) b.flap = 0.75;
    if (b.flap > 0) b.flap = Math.max(0, b.flap - dt);

    /* the gait follows the ground covered */
    b.phase += (b.v / Math.max(6, b.spec.stride || b.spec.len * 0.5)) * 2 * Math.PI * dt;
    trail(b, dt);
  }

  /* rays: a node wants to carry on from the one before it (bent a little by gravity or lift), but the air lets
     it move only so fast; each node keeps its distance from the one before. Root nodes are stiff, tips are soft. */
  function trail(b, dt) {
    var rays = b.spec.rays, i, k;
    if (!rays) return;
    var first = !b.rays;
    if (first) b.rays = rays.map(function (r) { var a = []; for (var q = 0; q <= r.nodes; q++) a.push({ x: 0, y: 0 }); return a; });
    var o = { p: {}, d: {} };
    for (i = 0; i < rays.length; i++) {
      var r = rays[i], n = b.rays[i], seg = r.len / r.nodes;
      r.root(b, o);
      n[0].x = o.p.x; n[0].y = o.p.y;
      var dx = o.d.x, dy = o.d.y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      for (k = 1; k <= r.nodes; k++) {
        var ty = dy + (r.droop || 0) * (k / r.nodes), tx = dx;
        var tl = Math.sqrt(tx * tx + ty * ty) || 1; tx /= tl; ty /= tl;
        var wantX = n[k - 1].x + tx * seg, wantY = n[k - 1].y + ty * seg;
        var give = first ? 1 : 1 - Math.exp(-(r.stiff || 10) * (1 - 0.7 * (k - 1) / r.nodes) * dt);
        var q = n[k];
        q.x += (wantX - q.x) * give; q.y += (wantY - q.y) * give;
        var ex = q.x - n[k - 1].x, ey = q.y - n[k - 1].y, ed = Math.sqrt(ex * ex + ey * ey) || 1;
        ex /= ed; ey /= ed;
        q.x = n[k - 1].x + ex * seg; q.y = n[k - 1].y + ey * seg;
        /* the next piece carries on along this one, bent back toward the root's line */
        dx = ex * 0.8 + dx * 0.2; dy = ey * 0.8 + dy * 0.2;
        dl = Math.sqrt(dx * dx + dy * dy) || 1; dx /= dl; dy /= dl;
      }
    }
  }

  return { make: make, steer: steer, clamp: clamp, mix: mix };
})();
