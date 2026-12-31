/* What each creature is up to: habits that turn a species' entry into a place to swim to. The bodies obey the
   water (12-swim.js); this file only wants things. Positions are CSS pixels inside the tank.

   world: {W, top, floor, on (lamp), quality 0..1, food: [{px, py, ...}], stones: [{x, y, r}], plants: [{x}]}
   Adding a habit is adding a function to HABITS: (me, world, dt) -> {x, y, z, speed, ...} for DF.swim.steer. */
var DF = (typeof DF !== "undefined" && DF) || {};
DF.minds = (function () {
  var clamp = DF.clamp;
  function rnd(a, b) { return a + (b - a) * DF.rnd(); }
  function depth(w, v) { return w.top + 14 + (w.floor - w.top - 14) * v; }

  /* bodies for the living fish of a save; those already swimming go on as they are */
  function sync(live, s, w, scale) {
    var next = [];
    DF.living(s).forEach(function (f) {
      var K = DF.kind(f.kind), size = DF.size(f) * scale, old = null, i;
      for (i = 0; i < live.length; i++) if (live[i].fish === f) old = live[i];
      if (old && Math.abs(old.size - size) < 0.02) { next.push(old); return; }
      var b = old ? old.body : null, lo = K.level[0], hi = K.level[1];
      var x = b ? b.x : clamp(f.x, 0.08, 0.92) * w.W, y = b ? b.y : depth(w, clamp(f.y, lo, hi));
      var me = { fish: f, kind: K, size: size, home: rnd(-24, 24), t: 0, want: null, flee: 0, prey: null, gulp: rnd(25, 90), n: next.length };
      me.body = DF.look.body(K.id, size, x, y, me.home, f.dir);
      next.push(me);
    });
    return next;
  }

  function wander(me, w) {
    var K = me.kind, b = me.body, ahead = Math.cos(b.yaw) >= 0 ? 1 : -1;
    if (b.x > w.W * 0.75) ahead = -1; else if (b.x < w.W * 0.25) ahead = 1; else if (DF.rnd() < 0.2) ahead = -ahead;
    /* a long-finned fish turns further from the pane, so its tail stays in the picture */
    var edge = Math.min(w.W * 0.3, Math.max(w.W * 0.12, b.spec.len));
    return { x: clamp(b.x + ahead * rnd(0.25, 0.7) * w.W, edge, w.W - edge), y: depth(w, rnd(K.level[0], K.level[1])), z: me.home };
  }
  function near(me, p, r) { var dx = me.body.x - p.x, dy = me.body.y - p.y; return dx * dx + dy * dy < r * r; }
  /* the height at which a creature lies on the gravel */
  function lie(me, w) { return w.floor + 5 - me.kind.botAt(0.3) * me.body.spec.len; }

  var HABITS = {
    /* on its own, unhurried, stopping to look around */
    roam: function (me, w, dt) {
      me.t -= dt;
      if (!me.to || me.t <= 0 || near(me, me.to, 26)) {
        me.rest = me.to && !me.rest && DF.rnd() < 0.45;
        if (!me.rest) me.to = wander(me, w);
        me.t = me.rest ? rnd(1.5, 4.5) : 16;
      }
      return { x: me.to.x, y: me.to.y, z: me.to.z, speed: me.rest ? me.kind.speed * 0.25 : me.kind.speed };
    },
    /* one point moves about for the whole school; everyone keeps a loose place around it */
    school: function (me, w, dt) {
      var g = w.schools[me.kind.id] || (w.schools[me.kind.id] = { t: 0, x: me.body.x, y: me.body.y, dir: 1 });
      if (g.by !== w.tick) {
        g.by = w.tick; g.t -= dt;
        if (g.t <= 0 || near(me, g, 34)) {
          var to = wander(me, w);
          g.dir = to.x > g.x ? 1 : -1; g.x = to.x; g.y = to.y; g.t = rnd(6, 13);
        }
      }
      /* places on a sunflower spiral, breathing a little, and reached not quite together */
      var a = me.n * 2.4 + Math.sin(w.time * 0.23 + me.n) * 0.5, r = 13 * Math.sqrt(me.n % 12 + 0.6) * me.size;
      var x = clamp(g.x + Math.cos(a) * r * 1.9, 20, w.W - 20), y = clamp(g.y + Math.sin(a) * r, w.top + 18, w.floor - 24);
      var far = Math.abs(x - me.body.x);
      return { x: x, y: y, z: me.home * 1.5, speed: me.kind.speed * clamp(0.55 + far / 90, 0.55, 1.7) * (0.9 + (me.n % 5) * 0.06), steep: 0.42 };
    },
    /* sits on the gravel, hops a little way, noses about, keeps near the others */
    gravel: function (me, w, dt) {
      me.t -= dt;
      var y = lie(me, w);
      if (!me.to || me.t <= 0) {
        me.rest = !me.rest;
        if (!me.rest) {
          var mid = 0, n = 0;
          w.live.forEach(function (o) { if (o.kind === me.kind) { mid += o.body.x; n++; } });
          me.to = { x: clamp(me.body.x * 0.6 + mid / n * 0.4 + rnd(-90, 90), 36, w.W - 36) };
        }
        me.t = me.rest ? rnd(1.2, 5) : rnd(1.5, 3.2);
      }
      if (me.rest || Math.abs(me.to.x - me.body.x) < 10) return { x: me.body.x, y: y, z: me.home, speed: 0, still: true, sink: true, pitch: 0.05 };
      return { x: me.to.x, y: y - 5 * Math.abs(Math.sin(me.t * 3)), z: me.home, speed: me.kind.speed, steep: 0.35, sink: true };
    },
    /* winds along the bottom, mostly after dark; by day it lies by a stone, and now and then swims up and down again */
    eel: function (me, w, dt) {
      me.t -= dt;
      var y = lie(me, w), awake = !w.on;
      if (!me.to || me.t <= 0 || !me.rest && near(me, me.to, 24)) {
        me.rest = !me.rest && DF.rnd() < (awake ? 0.3 : 0.75);
        if (!me.rest) {
          me.to = wander(me, w);
          me.to.y = DF.rnd() < (awake ? 0.4 : 0.15) ? depth(w, rnd(0.35, 0.8)) : y;
          if (!awake && w.stones.length && DF.rnd() < 0.6) { me.to.x = w.stones[me.n % w.stones.length].x; me.to.y = y; }
        }
        me.t = me.rest ? rnd(4, awake ? 7 : 16) : 14;
      }
      if (me.rest) return { x: me.body.x, y: y, z: me.home, speed: 0, pitch: 0, sink: true, still: me.body.y > y - 6 };
      return { x: me.to.x, y: me.to.y, z: me.to.y < y - 10 ? 20 : me.home, speed: me.kind.speed * (awake ? 1.3 : 1), steep: 0.8 };
    },
    /* clings to the panes and the stones, working slowly over them, then darts to another place */
    graze: function (me, w, dt) {
      me.t -= dt;
      if (!me.to || me.t <= 0) {
        var q = DF.rnd(), len = me.body.spec.len;
        if (q < 0.34) me.to = { x: 11 + len * 0.12, y: depth(w, rnd(0.25, 0.8)), pitch: -1.38, dir: -1 };
        else if (q < 0.68) me.to = { x: w.W - 11 - len * 0.12, y: depth(w, rnd(0.25, 0.8)), pitch: -1.38, dir: 1 };
        else if (q < 0.85 && w.stones.length) { var st = w.stones[Math.floor(DF.rnd() * w.stones.length)]; me.to = { x: st.x + st.r * rnd(-0.1, 0.5), y: st.y - st.r * 0.62 - len * 0.06, pitch: 0.05, dir: DF.rnd() < 0.5 ? -1 : 1 }; }
        else me.to = { x: rnd(0.2, 0.8) * w.W, y: lie(me, w), pitch: 0.05, dir: DF.rnd() < 0.5 ? -1 : 1 };
        me.t = rnd(9, 26); me.on = false;
      }
      if (!me.on && near(me, me.to, 13)) me.on = true;
      if (!me.on) return { x: me.to.x, y: me.to.y, z: 26, speed: me.kind.speed * 1.2, steep: 1.1 };
      /* holding on: drawn to the spot, creeping forward along it */
      var b = me.body, k = 1 - Math.exp(-5 * dt), creep = me.to.pitch < -1 ? 2.2 * dt : 0;
      me.to.y = Math.max(w.top + 26, me.to.y - creep);
      b.x += (me.to.x - b.x) * k; b.y += (me.to.y - b.y) * k; b.z += (26 - b.z) * k;
      return { x: b.x, y: b.y, z: 26, speed: 0, still: true, pitch: me.to.pitch, dir: me.to.dir, turn: 4 };
    }
  };

  /* food a hungry fish can tell: seen ahead of its eye and within reach, or just now heard landing on the water;
     and only where it eats */
  function spot(me, w) {
    var b = me.body, c = Math.cos(b.yaw) >= 0 ? 1 : -1, best = 1e9, found = null;
    if (me.fish.fed > 0.92 || me.kind.eats === "algae") return null;
    w.food.forEach(function (p) {
      if (p.gone || p.wait > 0) return;
      var dx = p.px - b.x, dy = p.py - b.y, d = dx * dx + dy * dy;
      if (me.kind.eats === "gravel" && p.py < w.floor - 46) return;
      if (me.kind.eats === "water" && p.py > w.floor - 12) return;
      var heard = p.lived < 3 && me.kind.eats === "water";
      if (d > (heard ? w.W * w.W * 0.6 : 150 * 150)) return;
      if (!heard && (dx * c < -14 || Math.abs(dy) > Math.abs(dx) * 1.6 + 30)) return;
      if (d < best) { best = d; found = p; }
    });
    return found;
  }

  /* nobody swims through a neighbour of the same kind: those too close ease apart, along the gravel or in open water */
  function apart(live, dt) {
    for (var i = 0; i < live.length; i++) for (var j = i + 1; j < live.length; j++) {
      var a = live[i], c = live[j];
      if (a.kind !== c.kind || a.on || c.on) continue;
      var flat = a.kind.level[0] > 0.8, r = (a.body.spec.len + c.body.spec.len) * (a.kind.habit === "eel" ? 0.2 : 0.42);
      var dx = c.body.x - a.body.x, dy = flat ? 0 : (c.body.y - a.body.y) * 2, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      if (d > r) continue;
      var push = (r - d) * 0.9 * dt / d;
      a.body.x -= dx * push; c.body.x += dx * push;
      if (!flat) { a.body.y -= dy * push * 0.5; c.body.y += dy * push * 0.5; }
    }
  }

  /* one step of everything alive. Returns {ate: n} */
  function step(live, w, dt) {
    var ate = 0, slow = 0.55 + 0.45 * w.quality;
    w.live = live; w.tick = (w.tick || 0) + 1; w.time = (w.time || 0) + dt;
    live.forEach(function (me) {
      var b = me.body, K = me.kind, want = null, p;
      if (me.flee > 0) {
        me.flee -= dt; me.prey = null;
        want = { x: b.x + me.fx * 160, y: clamp(b.y + me.fy * 90, w.top + 16, w.floor - 6), z: me.home, speed: K.speed * 2 + 60 + 50 * K.shy, turn: 11 };
      } else {
        if (me.prey && (me.prey.gone || me.fish.fed > 0.92 || K.eats === "water" && me.prey.py > w.floor - 8)) me.prey = null;
        p = me.prey = me.prey || spot(me, w);
        if (p) {
          var gx = p.px - b.x, gy = p.py - b.y, gd = Math.sqrt(gx * gx + gy * gy);
          want = { x: p.px, y: p.py, z: b.z, speed: clamp(gd * 1.6, 16, (K.speed * 1.4 + 34) * slow), turn: 5, steep: 1.1 };
          if (gd < 7 + b.spec.len * 0.08) {
            p.gone = true; me.prey = null; me.to = null; ate++;
            me.fish.fed = Math.min(1, me.fish.fed + 0.5 / Math.max(1, K.room));
          }
        } else {
          /* bettas and corys breathe air too: up to the surface for a gulp, and back */
          if (K.gulps) me.gulp -= dt;
          if (me.gulp < 0) {
            want = { x: b.x + (Math.cos(b.yaw) >= 0 ? 60 : -60), y: w.top + 5, z: me.home, speed: K.speed * 1.7, steep: 1.2 };
            if (b.y < w.top + 12) { me.gulp = rnd(50, 140); me.to = null; w.gulped = { x: b.x, t: w.time }; }
          } else want = HABITS[K.habit](me, w, dt);
        }
        if (want.speed) want.speed *= slow;
      }
      DF.swim.steer(b, want, dt);
    });
    apart(live, dt);
    /* the glass, the surface and the gravel are hard */
    live.forEach(function (me) {
      var b = me.body;
      b.x = clamp(b.x, 7, w.W - 7);
      b.y = clamp(b.y, w.top + 6, w.floor + 5 - me.kind.botAt(0.3) * b.spec.len);
      b.z = clamp(b.z, -46, 46);
    });
    return { ate: ate };
  }

  /* flakes float a moment, then rock down through the water and lie on the gravel until someone eats them or they rot.
     Returns how many rotted. */
  function sink(food, w, dt) {
    var rot = 0;
    for (var i = food.length - 1; i >= 0; i--) {
      var p = food[i];
      p.lived = (p.lived || 0) + dt;
      if (p.wait > 0) { p.wait -= dt; p.py = w.top; }
      else p.py = Math.min(w.floor + 1, w.top + p.y * (w.floor - w.top) + 17 * dt);
      p.y = clamp((p.py - w.top) / (w.floor - w.top), 0, 1);
      if (p.y < 0.99) p.x = clamp(p.x + Math.cos(w.time * 1.7 + p.sway) * 7 * dt / w.W, 0.02, 0.98);
      p.px = p.x * w.W;
      if (p.lived > 100) { p.gone = true; rot++; }
      if (p.gone) food.splice(i, 1);
    }
    return rot;
  }

  /* a knuckle on the glass: only fish near it bolt, away from it, the nearer the longer */
  function knock(live, w, x, y) {
    var R = w.W * 0.42, n = 0;
    live.forEach(function (me) {
      var dx = me.body.x - x, dy = me.body.y - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > R) return;
      if (d < 4) { dx = me.body.x < w.W / 2 ? 1 : -1; dy = -0.4; d = 1; }
      me.fx = dx / d; me.fy = dy / d;
      /* nowhere to go that way: along the glass instead */
      if (me.body.x < 40 && me.fx < 0 || me.body.x > w.W - 40 && me.fx > 0) me.fx = -me.fx;
      me.flee = 0.5 + 0.7 * (1 - d / R); me.to = null; me.on = false; n++;
    });
    return n;
  }
  /* where everyone is, back into the save */
  function store(live, w) {
    live.forEach(function (me) {
      me.fish.x = Math.round(clamp(me.body.x / w.W, 0, 1) * 1000) / 1000;
      me.fish.y = Math.round(clamp((me.body.y - w.top - 14) / (w.floor - w.top - 14), 0, 1) * 1000) / 1000;
      me.fish.dir = Math.cos(me.body.yaw) >= 0 ? 1 : -1;
    });
  }
  return { sync: sync, step: step, sink: sink, knock: knock, store: store, HABITS: HABITS };
})();
