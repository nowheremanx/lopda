/* What each animal is up to: habits that turn a species' entry into a place to walk to. The bodies obey the
   ground (12-walk.js); this file only wants things. Positions are canvas pixels inside the pasture; the body's
   anchor is the ground under the animal.

   world: {W, fieldTop, floor, scale, on (day), quality 0..1, pond, trough, food: [{px, py, ...}], live, time, tick}
   Adding a habit is adding a function to HABITS: (me, world, dt) -> {x, y, speed, ...} for DF.walk.steer. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.minds = (function () {
  var clamp = DF.clamp;
  function rnd(a, b) { return a + (b - a) * DF.rnd(); }
  function depth(w, v) { return w.fieldTop + (w.floor - w.fieldTop) * v; }
  function near(me, p, r) { var dx = me.body.x - p.x, dy = me.body.y - p.y; return dx * dx + dy * dy < r * r; }
  function inPond(P, x, y, pad) {
    if (!P) return false;
    var ex = (x - P.x) / (P.rx * (pad || 1) + 2), ey = (y - P.y) / (P.ry * (pad || 1) + 2);
    return ex * ex + ey * ey < 1;
  }

  /* bodies for the living animals of a save; those already walking go on as they are */
  function sync(live, s, w, scale) {
    var next = [];
    DF.living(s).forEach(function (f) {
      var K = DF.kind(f.kind), v = clamp(f.y, 0, 1), size = DF.size(f) * scale * (0.80 + 0.22 * v), old = null, i;
      for (i = 0; i < live.length; i++) if (live[i].animal === f) old = live[i];
      if (old && Math.abs(old.size - size) < 0.02) { next.push(old); return; }
      var b = old ? old.body : null;
      var x = b ? b.x : clamp(f.x, 0.06, 0.94) * w.W, y = b ? b.y : depth(w, v);
      var me = {
        animal: f, kind: K, size: size, t: 0, flee: 0, prey: null, act: null, to: null, fx: 1, fy: 0,
        inPond: false, drinking: false, rest: false, flapOnce: false, flapT: rnd(3, 9), pa: 0, pdir: 1, tan: 0, n: next.length
      };
      me.body = DF.look.body(K.id, size, x, y, f.dir);
      next.push(me);
    });
    return next;
  }

  /* a place to walk to: anywhere in the field, away from the water; sheep keep loosely together */
  function pickSpot(me, w) {
    var K = me.kind, b = me.body, L = b.spec.len, lo = Math.min(w.W * 0.12, L * 0.45) + 4, hi = w.W - lo;
    var x = rnd(lo, hi), y = rnd(w.fieldTop + 6, w.floor - 2);
    if (K.flock) {
      var mx = 0, n = 0;
      w.live.forEach(function (o) { if (o.kind === K && o !== me) { mx += o.body.x; n++; } });
      if (n) x = clamp(b.x * 0.45 + (mx / n) * 0.55 + rnd(-60, 60), lo, hi);
    }
    var P = w.pond;
    if (P) {
      var ex = (x - P.x) / (P.rx + 10), ey = (y - P.y) / (P.ry + 8);
      if (ex * ex + ey * ey < 1) { x = clamp(P.x + (ex < 0 ? -1 : 1) * (P.rx + 14 + rnd(0, 16)), lo, hi); }
    }
    return { x: x, y: y };
  }
  function troughSpot(me, w) {
    var T = w.trough, L = me.body.spec.len;
    return { x: clamp(T.x + T.w + 6 + L * 0.3, 12, w.W - 12), y: clamp(T.y + T.h + 3, w.fieldTop + 6, w.floor - 2) };
  }
  function pondEdge(me, w) {
    var P = w.pond, L = me.body.spec.len, side = me.body.x < P.x ? -1 : 1;
    return { x: clamp(P.x + side * (P.rx * 0.86 + L * 0.2), 16, w.W - 16), y: clamp(P.y + P.ry * 0.2, w.fieldTop + 6, w.floor - 2) };
  }
  function flock(w, me) {
    var sx = 0, sy = 0, n = 0;
    w.live.forEach(function (o) { if (o !== me && o.kind.habit !== "guard") { sx += o.body.x; sy += o.body.y; n++; } });
    if (!n) return { x: w.W * 0.5, y: (w.fieldTop + w.floor) / 2 };
    return { x: sx / n, y: sy / n };
  }

  var HABITS = {
    /* grazers: a few steps, then head down in the grass, or lie down for a while; now and then a drink at the trough */
    graze: function (me, w, dt) {
      var K = me.kind, b = me.body;
      if (!me.act) { me.act = "walk"; me.to = null; me.t = 0; }
      if (me.act === "walk") {
        if (!me.to) { me.to = pickSpot(me, w); if (!(me.t > 0)) me.t = 14; }
        if (me.t <= 0 || near(me, me.to, 9)) {
          me.to = null;
          var r = DF.rnd(), night = !w.on;
          if (r < (night ? 0.2 : 0.58)) { me.act = "graze"; me.t = rnd(2.2, 6.0); }
          else if (r < (night ? 0.9 : 0.84)) { me.act = "rest"; me.t = rnd(4, 10); }
          else { me.act = "drink"; me.t = 18; me.drinking = false; me.to = troughSpot(me, w); }
        }
      } else if (me.act === "graze" || me.act === "rest") {
        if (me.t <= 0) { me.act = "walk"; me.to = null; me.t = 0; }
      } else if (me.act === "drink") {
        if (!me.to) me.to = troughSpot(me, w);
        if (near(me, me.to, 12)) {
          if (!me.drinking) { me.drinking = true; me.t = rnd(1.8, 3.4); }
          if (me.t <= 0) { me.drinking = false; me.act = "walk"; me.to = null; me.t = 0; }
        } else if (me.t <= 0) { me.act = "walk"; me.to = null; me.t = 0; }
      }
      if (me.act === "walk") {
        if (!me.to) { me.to = pickSpot(me, w); me.t = 14; }
        return { x: me.to.x, y: me.to.y, speed: K.speed };
      }
      if (me.act === "graze") return { x: b.x, y: b.y, speed: 0, still: true, graze: 1 };
      if (me.act === "rest") return { x: b.x, y: b.y, speed: 0, still: true, rest: 1 };
      return { x: me.to.x, y: me.to.y, speed: K.speed * 0.9, graze: me.drinking ? 1 : 0 };
    },
    /* hens: a few quick steps, then peck at the ground, then sit a moment */
    peck: function (me, w, dt) {
      var K = me.kind, b = me.body;
      if (!me.act) { me.act = "walk"; me.to = null; me.t = 0; }
      if (me.act === "walk") {
        if (!me.to) { me.to = pickSpot(me, w); if (!(me.t > 0)) me.t = rnd(1.6, 3.2); }
        if (me.t <= 0 || near(me, me.to, 6)) { me.to = null; me.act = "peck"; me.t = rnd(1.2, 3.0); }
      } else if (me.act === "peck") {
        if (me.t <= 0) {
          if (DF.rnd() < 0.22) { me.act = "rest"; me.t = rnd(2, 5); }
          else { me.act = "walk"; me.to = null; me.t = 0; }
        }
      } else if (me.act === "rest") {
        if (me.t <= 0) { me.act = "walk"; me.to = null; me.t = 0; }
      }
      if (me.act === "walk") {
        if (!me.to) { me.to = pickSpot(me, w); me.t = rnd(1.6, 3.2); }
        return { x: me.to.x, y: me.to.y, speed: K.speed };
      }
      if (me.act === "peck") return { x: b.x, y: b.y, speed: 0, still: true, graze: 0.55 + 0.45 * Math.sin(w.time * 7 + me.n * 1.7) };
      return { x: b.x, y: b.y, speed: 0, still: true, rest: 1 };
    },
    /* ducks: waddle to the pond and paddle slow circles in it */
    pond: function (me, w, dt) {
      var K = me.kind, b = me.body, P = w.pond;
      if (!P) return HABITS.graze(me, w, dt);
      if (me.inPond) {
        me.pa += dt * 0.42 * me.pdir;
        var tx = P.x + Math.cos(me.pa) * P.rx * 0.52, ty = P.y + Math.sin(me.pa) * P.ry * 0.42;
        return { x: tx, y: ty, speed: 8, swim: 1, dir: tx >= b.x ? 1 : -1 };
      }
      if (!me.to) { me.to = pondEdge(me, w); if (!(me.t > 0)) me.t = 18; }
      if (near(me, me.to, 8) || me.t <= 0) {
        me.inPond = true; me.pa = Math.atan2(b.y - P.y, b.x - P.x); me.pdir = DF.rnd() < 0.5 ? -1 : 1; me.to = null;
        return { x: b.x, y: b.y, speed: 0, still: true, swim: 1 };
      }
      return { x: me.to.x, y: me.to.y, speed: K.speed };
    },
    /* the dog: circles the flock in wide arcs and sits down now and then */
    guard: function (me, w, dt) {
      var K = me.kind, b = me.body;
      if (me.rest) {
        if (me.t > 0) return { x: b.x, y: b.y, speed: 0, still: true, rest: 1 };
        me.rest = false; me.to = null; me.t = 0;
      }
      if (!me.to || me.t <= 0 || near(me, me.to, 12)) {
        if (DF.rnd() < 0.3) { me.rest = true; me.t = rnd(3, 7); me.to = null; return { x: b.x, y: b.y, speed: 0, still: true, rest: 1 }; }
        var c = flock(w, me);
        me.tan += rnd(0.8, 1.5);
        me.to = { x: clamp(c.x + Math.cos(me.tan) * rnd(46, 86), 22, w.W - 22), y: clamp(c.y + Math.sin(me.tan) * 28, w.fieldTop + 6, w.floor - 2) };
        me.t = 12;
      }
      return { x: me.to.x, y: me.to.y, speed: K.speed };
    }
  };

  /* hay a hungry animal can tell: in front of its eyes and within sight, or lying close by; never hay in the pond */
  function spot(me, w) {
    var b = me.body, dir = b.dir, best = 1e9, found = null, reach = w.W * 0.30;
    if (me.animal.fed > 0.92) return null;
    w.food.forEach(function (p) {
      if (p.gone || inPond(w.pond, p.px, p.py, 1)) return;
      var dx = p.px - b.x, dy = p.py - b.y, d2 = dx * dx + dy * dy;
      var close = d2 < Math.pow(b.spec.len * 0.9 + 20, 2);
      var seen = dx * dir > -8 && d2 < reach * reach && Math.abs(dy) < reach * 0.75;
      if (!close && !seen) return;
      if (d2 < best) { best = d2; found = p; }
    });
    return found;
  }

  /* nobody walks through a neighbour of the same kind: those too close ease apart */
  function apart(live, dt) {
    for (var i = 0; i < live.length; i++) for (var j = i + 1; j < live.length; j++) {
      var a = live[i], c = live[j];
      if (a.kind !== c.kind || a.inPond || c.inPond) continue;
      var r = (a.body.spec.len + c.body.spec.len) * 0.38;
      var dx = c.body.x - a.body.x, dy = (c.body.y - a.body.y) * 1.8, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      if (d > r) continue;
      var push = (r - d) * 0.9 * dt / d;
      a.body.x -= dx * push; c.body.x += dx * push;
      a.body.y -= dy * push * 0.3; c.body.y += dy * push * 0.3;
    }
  }

  /* one step of everything alive. Returns {ate: n} */
  function step(live, w, dt) {
    var ate = 0, slow = (0.55 + 0.45 * w.quality) * (w.scale || 1);
    w.live = live; w.tick = (w.tick || 0) + 1; w.time = (w.time || 0) + dt;
    w.food.forEach(function (p) { p.px = p.x * w.W; p.py = depth(w, p.y); });
    live.forEach(function (me) {
      var b = me.body, K = me.kind, want = null, p;
      me.t -= dt;
      if (K.flap) { me.flapT -= dt; if (me.flapT <= 0) { me.flapOnce = true; me.flapT = rnd(4, 11); } }
      if (me.flee > 0) {
        me.flee -= dt;
        want = {
          x: clamp(b.x + me.fx * 150, 20, w.W - 20), y: clamp(b.y + me.fy * 46, w.fieldTop + 6, w.floor + 1),
          speed: (K.speed * 1.9 + 34) * slow, graze: 0, rest: 0, swim: 0
        };
        if (me.flee <= 0) { me.to = null; me.act = null; }
      } else {
        if (me.prey && me.prey.gone) me.prey = null;
        p = me.prey = me.prey || (K.eats === "hay" ? spot(me, w) : null);
        if (p) {
          var gx = p.px - b.x, gy = p.py - b.y, gd = Math.sqrt(gx * gx + gy * gy), eatR = Math.max(6, b.spec.len * 0.24);
          me.to = null; me.act = null; me.inPond = false; me.drinking = false;
          want = { x: p.px, y: p.py, speed: clamp(gd * 1.5 + 8, 14, K.speed * 1.9 + 14) * slow, graze: gd < b.spec.len * 0.95 ? 0.85 : 0 };
          if (gd < eatR) {
            p.gone = true; me.prey = null;
            me.animal.fed = Math.min(1, me.animal.fed + 0.5 / Math.max(1, K.room));
            ate++;
          }
        } else {
          want = HABITS[K.habit](me, w, dt);
          if (want.speed) want.speed *= slow;
        }
      }
      if (me.flapOnce) { want.flap = true; me.flapOnce = false; }
      DF.walk.steer(b, want, dt);
    });
    apart(live, dt);
    live.forEach(function (me) {
      var b = me.body, half = b.spec.len * 0.42;
      b.x = clamp(b.x, half + 2, w.W - half - 2);
      if (me.inPond && w.pond) b.y = clamp(b.y, w.pond.y - w.pond.ry * 0.5, w.pond.y + w.pond.ry * 0.5);
      else b.y = clamp(b.y, w.fieldTop + 6, w.floor + 2);
    });
    for (var i = w.food.length - 1; i >= 0; i--) if (w.food[i].gone) w.food.splice(i, 1);
    return { ate: ate };
  }

  /* a clap on the fence: only the animals near it bolt, away from it and off the fence, the nearer the longer */
  function clap(live, w, x, y) {
    var R = Math.min(140, Math.max(84, w.W * 0.32)), n = 0;
    live.forEach(function (me) {
      var b = me.body, dx = b.x - x, dy = (b.y - y) * 1.4, d = Math.sqrt(dx * dx + dy * dy);
      if (d > R) return;
      if (d < 4) { dx = b.x < w.W / 2 ? 1 : -1; dy = 0.35; d = 1; }
      var fx = dx / d, fy = dy / d;
      if ((b.x < 44 && fx < 0) || (b.x > w.W - 44 && fx > 0)) fx = -fx;
      if (fy < 0.12) fy = 0.3;
      me.fx = fx; me.fy = fy;
      me.flee = (0.55 + 0.8 * (1 - d / R)) * (me.kind.shy === undefined ? 1 : me.kind.shy);
      me.to = null; me.act = null; me.prey = null; me.inPond = false; me.drinking = false; me.rest = false;
      if (me.kind.flap) me.flapOnce = true;
      n++;
    });
    return n;
  }
  /* a splash in the pond: the ducks on it flap */
  function splash(live, w) {
    var n = 0;
    live.forEach(function (me) { if (me.kind.habit === "pond" && me.inPond) { me.flapOnce = true; n++; } });
    return n;
  }
  /* where everyone is, back into the save */
  function store(live, w) {
    live.forEach(function (me) {
      var b = me.body;
      me.animal.x = Math.round(clamp(b.x / w.W, 0, 1) * 1000) / 1000;
      me.animal.y = Math.round(clamp((b.y - w.fieldTop) / Math.max(1, w.floor - w.fieldTop), 0, 1) * 1000) / 1000;
      me.animal.dir = b.dir;
    });
  }
  return { sync: sync, step: step, clap: clap, splash: splash, store: store, HABITS: HABITS };
})();
