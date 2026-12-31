/* Swimming bodies: how a creature moves in water, without a word about how it looks.
   A creature is a chain of joints that follows its head through a shallow 3D tank (x right, y down, z toward
   the viewer) and any number of soft rays (fins, feelers) that trail in the water. Lengths are in CSS pixels,
   time in seconds. Nothing here draws or knows a species: the look reads the joints and the rays.

   Physics, kept cheap: thrust against quadratic drag along the body, a tail beat tied to the speed, a turning
   rate with inertia, buoyancy back to an even keel, and overdamped rays that the water holds back.

   spec: {len, joints, beat, wave, bend, sway, rays: [{root(body, out), len, nodes, stiff}]}
     wave  how far the tail swings, a share of the length; bend how many radians of wave lie along the body
     sway  how much of that swing is up and down, so that it shows from the side (an eel: a lot) */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.swim = (function () {
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  function make(spec, x, y, z, dir) {
    var n = spec.joints || 11, b = {
      spec: spec, n: n, seg: spec.len / (n - 1),
      x: x, y: y, z: z, yaw: dir < 0 ? Math.PI : 0, yawV: 0, pitch: 0, v: 0, thrust: 0,
      phase: 0, amp: 0.3, joints: [], pts: [], fwd: [], up: [], side: [], rays: null
    };
    for (var i = 0; i < n; i++) {
      b.joints.push({ x: x - dir * i * b.seg, y: y, z: z });
      b.pts.push({ x: 0, y: 0, z: 0 }); b.fwd.push({ x: 1, y: 0, z: 0 });
      b.up.push({ x: 0, y: -1, z: 0 }); b.side.push({ x: 0, y: 0, z: 1 });
    }
    pose(b);
    trail(b, 0);
    return b;
  }

  /* want: {x, y, z, speed}: the point to swim to and how fast to go when lined up with it.
     Optional: turn (top turning rate, radians a second), steep (how far it may nose up or down),
     pitch (hold this angle), dir (face -1 or 1 whatever the point), still (rest: the tail stops),
     sink (settle to y without swimming) */
  function steer(b, want, dt) {
    var dx = want.x - b.x, dy = want.y - b.y, dz = want.z - b.z;
    var goal = Math.atan2(dz, dx);
    /* a point just ahead or behind is no reason to spin round */
    if (Math.abs(dx) < b.spec.len * 0.2 && !want.turn) goal = Math.cos(b.yaw) >= 0 ? 0 : Math.PI;
    if (want.dir) goal = want.dir > 0 ? 0 : Math.PI;
    var err = wrap(goal - b.yaw);
    /* a turn is a spring with a top rate: quick to start, soft to end */
    var top = want.turn || 2.6;
    b.yawV += (clamp(err * 5, -top, top) - b.yawV) * Math.min(1, dt * 6);
    b.yaw = wrap(b.yaw + b.yawV * dt);
    var flat = Math.sqrt(dx * dx + dz * dz) + b.spec.len * 0.6;
    var most = want.steep || 0.6, pitch = want.pitch !== undefined ? want.pitch : clamp(Math.atan2(dy, flat), -most, most);
    b.pitch += (pitch - b.pitch) * Math.min(1, dt * 3);
    /* thrust against quadratic drag: the speed settles where the two meet; spread fins brake when it wants to go slower */
    var line = Math.max(0.25, Math.cos(wrap(goal - b.yaw)));
    b.thrust += (want.speed * line - b.thrust) * Math.min(1, dt * 3.5);
    b.v = clamp(b.v + (b.thrust * b.thrust - b.v * b.v) / (b.spec.len * 0.45) * dt - Math.max(0, b.v - want.speed) * 1.8 * dt, 0, b.spec.len * 6);
    var c = Math.cos(b.pitch);
    b.x += Math.cos(b.yaw) * c * b.v * dt;
    b.z += Math.sin(b.yaw) * c * b.v * dt;
    b.y += Math.sin(b.pitch) * b.v * dt;
    /* heavier than water: what lives on the bottom settles there when it stops */
    if (want.sink) b.y += clamp((want.y - b.y) * 3, -75, 75) * dt;
    /* the tail beats faster and wider the harder it pushes, and still sculls when hovering */
    var rate = (b.spec.beat || 1) * (0.7 + 2.1 * b.thrust / b.spec.len * 1.6);
    b.phase += rate * 2 * Math.PI * dt;
    var amp = clamp(0.35 + 0.75 * b.thrust / b.spec.len + Math.abs(b.yawV) * 0.1, 0.35, 1.15);
    if (want.still) amp = 0.06;
    b.amp += (amp - b.amp) * Math.min(1, dt * 4);
    follow(b);
    pose(b);
    trail(b, dt);
  }

  /* each joint is drawn along behind the one before it, partly along its old line: the body bends through a turn */
  function follow(b) {
    var j = b.joints, c = Math.cos(b.pitch), px = Math.cos(b.yaw) * c, py = Math.sin(b.pitch), pz = Math.sin(b.yaw) * c;
    j[0].x = b.x; j[0].y = b.y; j[0].z = b.z;
    for (var i = 1; i < b.n; i++) {
      var dx = j[i - 1].x - j[i].x, dy = j[i - 1].y - j[i].y, dz = j[i - 1].z - j[i].z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, k = i < 3 ? 0.8 : 0.42;
      dx = dx / d * (1 - k) + px * k; dy = dy / d * (1 - k) + py * k; dz = dz / d * (1 - k) + pz * k;
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      px = dx / d; py = dy / d; pz = dz / d;
      j[i].x = j[i - 1].x - px * b.seg; j[i].y = j[i - 1].y - py * b.seg; j[i].z = j[i - 1].z - pz * b.seg;
    }
  }

  /* add the swimming wave to the followed line, then find each joint's own forward, up and side */
  function pose(b) {
    var j = b.joints, i, w = (b.spec.wave || 0.10) * b.spec.len * b.amp;
    frames(b, j);
    for (i = 0; i < b.n; i++) {
      var u = i / (b.n - 1), a = w * (0.12 - 0.35 * u + 1.25 * u * u) * Math.sin(b.phase - u * (b.spec.bend || 4.4));
      b.pts[i].x = j[i].x + b.side[i].x * a;
      b.pts[i].y = j[i].y + b.side[i].y * a + a * (b.spec.sway || 0.12);
      b.pts[i].z = j[i].z + b.side[i].z * a;
    }
    frames(b, b.pts);
  }
  function frames(b, p) {
    for (var i = 0; i < b.n; i++) {
      var a = p[Math.max(0, i - 1)], c = p[Math.min(b.n - 1, i + 1)], f = b.fwd[i], u = b.up[i], s = b.side[i];
      var dx = a.x - c.x, dy = a.y - c.y, dz = a.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      f.x = dx / d; f.y = dy / d; f.z = dz / d;
      /* up: the world's up with the part along the body taken out */
      var k = -f.y, ux = -k * f.x, uy = -1 - k * f.y, uz = -k * f.z, ud = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      u.x = ux / ud; u.y = uy / ud; u.z = uz / ud;
      s.x = f.y * u.z - f.z * u.y; s.y = f.z * u.x - f.x * u.z; s.z = f.x * u.y - f.y * u.x;
    }
  }

  /* a point of the body between joints: u 0 snout .. 1 tail root, in p, with fwd / up / side */
  function at(b, u, o) {
    var t = clamp(u, 0, 1) * (b.n - 1), i = Math.min(b.n - 2, Math.floor(t)), k = t - i;
    o = o || { p: {}, f: {}, u: {}, s: {} };
    mix(o.p, b.pts[i], b.pts[i + 1], k); mix(o.f, b.fwd[i], b.fwd[i + 1], k);
    mix(o.u, b.up[i], b.up[i + 1], k); mix(o.s, b.side[i], b.side[i + 1], k);
    return o;
  }
  function mix(o, a, c, k) { o.x = a.x + (c.x - a.x) * k; o.y = a.y + (c.y - a.y) * k; o.z = a.z + (c.z - a.z) * k; }

  /* rays: a node wants to stand straight out from the one before it, but the water lets it move only so fast;
     its distance to that node never changes. Root nodes are stiff, tips are soft. */
  function trail(b, dt) {
    var rays = b.spec.rays, i, k;
    if (!rays) return;
    var first = !b.rays;
    if (first) b.rays = rays.map(function (r) { var a = []; for (var q = 0; q <= r.nodes; q++) a.push({ x: 0, y: 0, z: 0 }); return a; });
    var o = { p: {}, d: {} };
    for (i = 0; i < rays.length; i++) {
      var r = rays[i], n = b.rays[i], seg = r.len / r.nodes;
      r.root(b, o);
      n[0].x = o.p.x; n[0].y = o.p.y; n[0].z = o.p.z;
      var dx = o.d.x, dy = o.d.y, dz = o.d.z;
      for (k = 1; k <= r.nodes; k++) {
        var tx = n[k - 1].x + dx * seg, ty = n[k - 1].y + dy * seg, tz = n[k - 1].z + dz * seg;
        var give = first ? 1 : 1 - Math.exp(-r.stiff * (1 - 0.75 * (k - 1) / r.nodes) * dt);
        var q2 = n[k];
        q2.x += (tx - q2.x) * give; q2.y += (ty - q2.y) * give; q2.z += (tz - q2.z) * give;
        var ex = q2.x - n[k - 1].x, ey = q2.y - n[k - 1].y, ez = q2.z - n[k - 1].z;
        var d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
        ex /= d; ey /= d; ez /= d;
        q2.x = n[k - 1].x + ex * seg; q2.y = n[k - 1].y + ey * seg; q2.z = n[k - 1].z + ez * seg;
        /* the next piece carries on along this one, bent a little back to the root's line */
        dx = ex * 0.8 + o.d.x * 0.2; dy = ey * 0.8 + o.d.y * 0.2; dz = ez * 0.8 + o.d.z * 0.2;
        d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= d; dy /= d; dz /= d;
      }
    }
  }
  return { make: make, steer: steer, at: at, clamp: clamp, wrap: wrap };
})();
