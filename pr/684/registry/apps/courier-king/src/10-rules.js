/* 单王: the rules, with no screen and no sound (tests and tools/ run them in Node).
   CK.run({seed, day}) makes one lunch rush; run.step(dt) moves it; what happened is in run.events, emptied by whoever reads it. */
(function () {
  "use strict";
  var T = CK.TUNE = {
    time: 180, bag: 5,
    slow: 46, fast: 70, gain: 9,            /* you pick up speed while nothing stops you, px/s and px/s per s */
    boost: 26, accel: 150, brake: 420,
    chain: 5.5,                             /* seconds between two drops that still count as one run */
    limits: [34, 27, 21],                   /* the platform's delivery time, minute by minute */
    wave: 6, waveAt: 5,                     /* five drops in a run turn every light your way, for this long */
    crash: 0.9, safe: 1.6, reach: 5,
    car: 46, carLen: 11, carGap: [4, 8.5],
    aveGreen: 3.2, streetGreen: 4.6, clear: 0.5
  };
  /* the others. Each has one habit a player can learn to use:
     fei takes the nearest job, likes the one you are after, and never stops at a red light;
     zhou is slow and careful, and only takes what lies on his way;
     xue has worked the app out: he waits at the shop where the next order will come */
  CK.RIVALS = {
    fei: { slow: 34, fast: 46, bag: 3, stop: 0.8, at: 5, waits: false, start: "rival" },
    zhou: { slow: 27, fast: 35, bag: 4, stop: 0.5, at: 4, waits: true, start: "rival2" },
    xue: { slow: 32, fast: 42, bag: 2, stop: 0.9, at: 6, waits: true, start: "rival3" }
  };
  /* who rides on each day, how much faster than their table above, and how long they wait before easing off when ahead */
  CK.DAYS = [{ who: ["fei"], pace: 0.97, mercy: 1 }, { who: ["fei", "zhou"], pace: 1.18, mercy: 2 }, { who: ["fei", "zhou", "xue"], pace: 1.36, mercy: 4 }];
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function dot(ax, ay, bx, by) { return ax * bx + ay * by; }

  CK.run = function (opt) {
    opt = opt || {};
    var G = opt.graph || CK.graph(CK.MAP), M = G.map, rnd = rng(opt.seed == null ? 1 : opt.seed);
    var R = { G: G, t: 0, left: T.time, over: false, events: [], orders: [], cars: [], lights: {}, nextId: 1, wave: 0, next: null, spawnIn: 2.2, minute: 0 };
    function say(type, o) { o = o || {}; o.type = type; R.events.push(o); }

    /* ---- riders: always on a road, from one point toward the next ---- */
    function rider(from, to, d, who) {
      var x = G.exit(from, to);
      return { who: who, from: from, to: to, d: d || 0, len: x.len, hx: x.x, hy: x.y, x: 0, y: 0, v: 0, flow: 0, boost: 0, braking: false,
        wish: null, down: 0, safe: 0, bag: [], done: 0, late: 0, chain: 0, best: 0, lastDrop: -99, crashes: 0 };
    }
    function put(m) { var p = G.nodes[m.from]; m.x = p[0] + m.hx * m.d; m.y = p[1] + m.hy * m.d; }
    function take(m, x, d) { m.to = x.to; m.len = x.len; m.hx = x.x; m.hy = x.y; m.d = d; }
    function turnBack(m) { var f = m.from; m.from = m.to; m.to = f; m.d = m.len - m.d; m.hx = -m.hx; m.hy = -m.hy; }
    /* the exit of a point that lies nearest a direction, if one is near enough; a park path must be meant, not brushed */
    function toward(node, wx, wy, limit, not) {
      var best = null, top = limit;
      G.out[node].forEach(function (x) { if (x.to === not) return; var c = dot(x.x, x.y, wx, wy) - (M.roads[x.road].path ? 0.06 : 0); if (c > top) { top = c; best = x; } });
      return best;
    }
    function ride(m, dt, choose) {
      m.d += m.v * dt;
      var guard = 0;
      while (m.d >= m.len && guard++ < 4) { var over = m.d - m.len, back = m.from, off = G.exit(back, m.to).ave, hx = m.hx, hy = m.hy; m.from = m.to; take(m, choose(m, m.from, back), over); m.free = off && !G.exit(m.from, m.to).ave; m.straight = dot(m.hx, m.hy, hx, hy) > 0.8; }
      if (m.d > 14) m.free = false;
      put(m);
    }
    /* how far a rider has to go to a place: straight on, through the next point, or turning back */
    function far(m, p) {
      function via(node) { return Math.min(G.D[node][p.a] + p.at, G.D[node][p.b] + p.len - p.at); }
      if (m.from === p.a && m.to === p.b) return m.d <= p.at ? p.at - m.d : m.d - p.at + 14;
      if (m.from === p.b && m.to === p.a) return m.d <= p.len - p.at ? p.len - p.at - m.d : m.d - (p.len - p.at) + 14;
      return Math.min(m.len - m.d + via(m.to), m.d + via(m.from) + 14);
    }
    R.far = far;

    /* ---- you ---- */
    var me = R.me = rider(M.start.from, M.start.to, M.start.at, "me"); put(me);
    /* a swipe, as a direction. It turns you round at once, or waits for the next corner that goes there. A swipe a
       moment after riding straight over a corner still counts for that corner. */
    R.steer = function (wx, wy) {
      var l = Math.sqrt(wx * wx + wy * wy); if (!l) return; wx /= l; wy /= l;
      var c = dot(me.hx, me.hy, wx, wy);
      if (c > 0.8) { me.wish = null; return; }
      if (c < -0.7) { turnBack(me); me.flow *= 0.5; me.wish = null; put(me); return; }
      if (me.d < 7 && me.straight) {
        var x = toward(me.from, wx, wy, 0.7, -1);
        if (x && x.to !== me.to) { take(me, x, me.d); me.wish = null; put(me); return; }
      }
      me.wish = { x: wx, y: wy };
    };
    /* at a corner: the swipe if a road goes there, else straight on, else the only way, else the way with work */
    function myWay(m, node, back) {
      var x;
      if (m.wish) { x = toward(node, m.wish.x, m.wish.y, 0.7, back); if (x) { m.wish = null; return x; } }
      x = toward(node, m.hx, m.hy, 0.8, back); if (x) return x;
      var ways = G.out[node].filter(function (w) { return w.to !== back; }), best = ways[0], least = 1e9;
      if (ways.length > 1) ways.forEach(function (w) {
        var near = 1e8;
        goals(m).forEach(function (p) { near = Math.min(near, w.len + Math.min(G.D[w.to][p.a], G.D[w.to][p.b])); });
        if (near < least) { least = near; best = w; }
      });
      return best;
    }
    function goals(m) {
      var g = m.bag.map(function (o) { return o.home; });
      if (m.bag.length < T.bag) R.orders.forEach(function (o) { if (o.on) g.push(o.shop); });
      return g;
    }

    /* ---- the others ---- */
    var day = CK.DAYS[Math.min(CK.DAYS.length, opt.day || 1) - 1];
    var rivals = R.rivals = day.who.map(function (name) {
      var h = CK.RIVALS[name], from = M[h.start], m = rider(from.from, from.to, 0, name);
      m.habit = h; m.out = false; m.think = 0; m.stop = 0; m.goal = null; put(m); return m;
    });
    var him = R.him = rivals[0];
    function onRoad(m, p) { return (m.from === p.a && m.to === p.b && m.d <= p.at + 2) || (m.from === p.b && m.to === p.a && m.d <= p.len - p.at + 2); }
    function sameRoad(m, p) { return (m.from === p.a && m.to === p.b) || (m.from === p.b && m.to === p.a); }
    function plan(m) {
      var best = null, least = 1e9, h = m.habit;
      m.bag.forEach(function (o) { var c = far(m, o.home) - 8 * m.bag.length; if (c < least) { least = c; best = o.home; } });
      if (m.bag.length < h.bag) R.orders.forEach(function (o) {
        if (!o.on) return;
        var a = far(m, o.shop), b = far(me, o.shop), c = a;
        if (m.who === "fei" && a < b + 18 && b < 80) c -= 22;
        if (m.who === "zhou") {
          /* on the way, or close by; the rest he leaves to the young */
          var way = best ? a + between(o.shop, best) - far(m, best) : a;
          if (way > (best ? 40 : 90)) return;
          c = way - 10;
        }
        if (c < least) { least = c; best = o.shop; }
      });
      if (m.who === "xue" && R.next && m.bag.length < h.bag && far(m, R.next) + 25 < least) best = R.next;
      m.goal = best;
      if (!best || onRoad(m, best)) return;
      var back = via(m.from, best) + m.d, on = via(m.to, best) + m.len - m.d;
      if (sameRoad(m, best) || back + 14 < on) turnBack(m);
    }
    function via(node, p) { return Math.min(G.D[node][p.a] + p.at, G.D[node][p.b] + p.len - p.at); }
    /* a careful rider stops for a red light, and one who waits for an order stands at the shop */
    function holds(m) {
      if (m.stop > 0) return true;
      if (m.goal && m.goal === R.next && sameRoad(m, m.goal) && Math.abs(m.x - m.goal.x) + Math.abs(m.y - m.goal.y) < 3) {
        if (!m.camp) { m.camp = true; say("camp", { who: m.who }); }
        return true;
      }
      m.camp = false;
      if (!m.habit.waits) return false;
      var left = m.len - m.d;
      return left > 9 && left < 16 && lights.some(function (L) { return L.node === m.to && R.go(L, m.hx) === false; });
    }
    function hisWay(m, node, back) {
      var p = m.goal, ways = G.out[node], best = null, least = 1e9;
      if (!p) return toward(node, m.hx, m.hy, 0.8, back) || ways.filter(function (w) { return w.to !== back; })[0];
      ways.forEach(function (w) {
        var c = (node === p.a && w.to === p.b) ? p.at : (node === p.b && w.to === p.a) ? p.len - p.at
          : w.len + Math.min(G.D[w.to][p.a] + p.at, G.D[w.to][p.b] + p.len - p.at) + (w.to === back ? 14 : 0);
        if (c < least) { least = c; best = w; }
      });
      return best;
    }

    /* ---- orders ---- */
    function limit() { return T.limits[Math.min(T.limits.length - 1, Math.floor(R.t / 60))]; }
    function busy(p) { return R.orders.some(function (o) { return (o.on && o.shop === p) || (!o.on && o.home === p) || (o.on && o.home === p); }); }
    function add(shop, home) { var o = { id: R.nextId++, shop: shop, home: home, on: true, born: R.t, by: null, due: 0, limit: 0 }; R.orders.push(o); say("order", { o: o }); return o; }
    function pick(list) { return list[Math.floor(rnd() * list.length)]; }
    /* the next shop is settled one order ahead: that is what 学霸 has worked out */
    function nearest(p) { var d = 1e9; rivals.forEach(function (m) { if (m.out && m.who !== "xue") d = Math.min(d, far(m, p)); }); return d; }
    function choose() {
      var shops = G.places.filter(function (p) { return p.shop && !busy(p) && far(me, p) > 45 && nearest(p) > 40; });
      if (!shops.length) return null;
      /* two of them, and the one the race for it is closer to */
      var s = pick(shops), s2 = pick(shops);
      if (him.out && Math.abs(far(me, s2) - nearest(s2)) < Math.abs(far(me, s) - nearest(s))) s = s2;
      return s;
    }
    function spawn() {
      var s = R.next && !busy(R.next) ? R.next : choose();
      if (!s) return false;
      var homes = G.places.filter(function (p) { if (p.shop || busy(p)) return false; var d = between(s, p); return d > 75 && d < 190; });
      if (!homes.length) return false;
      /* half of them end near a door you already ride to: that is what makes a run of drops */
      var h = pick(homes);
      if (me.bag.length && rnd() < 0.6) {
        var least = 1e9;
        for (var i = 0; i < 4; i++) { var q = pick(homes); me.bag.forEach(function (o) { var d = between(q, o.home); if (d < least) { least = d; h = q; } }); }
      }
      add(s, h); R.next = choose(); return true;
    }
    function between(p, q) { return Math.min(G.D[p.a][q.a] , G.D[p.a][q.b], G.D[p.b][q.a], G.D[p.b][q.b]) + p.len / 2 + q.len / 2; }
    function wanted() { return (R.t < 60 ? 2 : 3) + (rivals.length > 1 && R.t > 30 ? 1 : 0); }

    function touch(m, size) {
      for (var i = R.orders.length - 1; i >= 0; i--) {
        var o = R.orders[i], p = o.on ? o.shop : o.home;
        if (!((m.from === p.a && m.to === p.b) || (m.from === p.b && m.to === p.a))) continue;
        if (Math.abs(m.x - p.x) + Math.abs(m.y - p.y) > T.reach) continue;
        if (o.on) {
          if (m.bag.length >= size) { if (m === me && !m.full) { m.full = 1.5; say("full"); } continue; }
          o.on = false; o.by = m; o.limit = limit(); o.due = R.t + o.limit; m.bag.push(o);
          say("pick", { who: m.who, o: o, close: m !== me && far(me, p) < 48 });
        } else if (o.by === m) {
          m.bag.splice(m.bag.indexOf(o), 1); R.orders.splice(i, 1); m.done++;
          var late = R.t > o.due; if (late) m.late++;
          m.chain = !late && R.t - m.lastDrop <= T.chain ? m.chain + 1 : 1; m.lastDrop = R.t;
          m.best = Math.max(m.best, m.chain);
          if (m !== me) m.stop = m.habit.stop;               /* they get off at every door, you throw it from the bike */
          if (!late) m.boost = Math.min(2.4, 0.7 + 0.35 * m.chain);
          say("drop", { who: m.who, o: o, late: late, chain: m.chain });
          if (m === me && m.chain % T.waveAt === 0) { R.wave = T.wave; say("wave", { chain: m.chain }); }
        }
      }
    }

    /* ---- the lights: where cars cross. "go" is for the road that crosses the cars ---- */
    var ways = M.avenues.map(function (av, i) {
      var a = G.nodes[av.nodes[0]], b = G.nodes[av.nodes[av.nodes.length - 1]], horizontal = a[1] === b[1];
      return { i: i, h: horizontal, line: horizontal ? a[1] : a[0], from: -16, to: (horizontal ? M.w : M.h) + 16 };
    });
    M.avenues.forEach(function (av, i) {
      av.nodes.forEach(function (n, k) {
        var L = R.lights[n] || (R.lights[n] = { node: n, x: G.nodes[n][0], y: G.nodes[n][1], aves: [], clock: 0 });
        L.aves.push(i); L.clock = (k * 1.7 + i) % 6;
        L.wide = !G.out[n].some(function (x) { return !x.ave; });
      });
    });
    var lights = Object.keys(R.lights).map(function (k) { return R.lights[k]; }).filter(function (L) { return G.out[L.node].length > 2 || L.aves.length > 1; });
    R.lights = lights;
    /* the first crossing on your way is green when you get there, however long the first screen stood */
    function firstLight() { lights.forEach(function (L) { if (M.start.shop.concat(M.start.home).indexOf(L.node) >= 0) L.clock = T.aveGreen + T.clear - 1.2; }); }
    var cycle = T.aveGreen + T.streetGreen + 2 * T.clear;
    /* may avenue i's cars pass this light now? */
    function green(L, i) {
      if (R.wave > 0) return false;
      var c = L.clock % cycle;
      if (L.aves.length > 1 && i !== L.aves[0]) return c >= T.aveGreen + T.clear && c < cycle - T.clear;
      return c < T.aveGreen;
    }
    /* may a rider with this heading cross without meeting cars? null where nothing crosses */
    R.go = function (L, hx) {
      var c = L.clock % cycle;
      if (R.wave > 0 && (L.aves.length > 1 || ways[L.aves[0]].h !== (Math.abs(hx) > 0.7))) return true;
      if (L.aves.length > 1) { var along = ways[L.aves[0]].h === (Math.abs(hx) > 0.7); return along ? c < T.aveGreen + 0.3 : c >= T.aveGreen + T.clear && c < cycle - T.clear + 0.3; }
      if (ways[L.aves[0]].h === (Math.abs(hx) > 0.7)) return null;
      return c >= T.aveGreen + T.clear && c < cycle - T.clear + 0.3;
    };

    /* ---- cars: two lanes on each avenue, they queue at a red light and never look out for riders ---- */
    var lanes = [];
    ways.forEach(function (w) { [1, -1].forEach(function (s) { lanes.push({ w: w, s: s, next: rnd() * 2, cars: [] }); }); });
    function carAt(l, c) { var side = l.w.h ? 4 * l.s : -4 * l.s; c.x = l.w.h ? c.p : l.w.line + side; c.y = l.w.h ? l.w.line + side : c.p; c.hx = l.w.h ? l.s : 0; c.hy = l.w.h ? 0 : l.s; }
    function traffic(dt) {
      if (R.wave <= 0) lights.forEach(function (L) { L.clock += dt; });
      lanes.forEach(function (l) {
        l.next -= dt;
        var first = l.s > 0 ? l.w.from : l.w.to, tail = l.cars[l.cars.length - 1];
        if (l.next <= 0 && (!tail || Math.abs(tail.p - first) > T.carLen + 8)) {
          var c = { p: first, v: T.car, kind: rnd() < 0.25 ? 1 : 0 }; carAt(l, c); l.cars.push(c);
          l.next = T.carGap[0] + rnd() * (T.carGap[1] - T.carGap[0]);
        }
        l.cars.forEach(function (c, i) {
          var room = 1e9;
          if (i) room = Math.abs(l.cars[i - 1].p - c.p) - T.carLen - 4;
          lights.forEach(function (L) {
            if (L.aves.indexOf(l.w.i) < 0 || green(L, l.w.i)) return;
            var stop = ((l.w.h ? L.x : L.y) - c.p) * l.s - (L.aves.length > 1 ? 18 : 14);
            if (stop > -3) room = Math.min(room, stop);
          });
          var want = room < 1 ? 0 : Math.min(T.car, room * 4);
          c.v += Math.max(-260 * dt, Math.min(80 * dt, want - c.v)); if (room <= 0) c.v = 0;
          c.p += c.v * l.s * dt; carAt(l, c);
        });
        while (l.cars.length && (l.cars[0].p - (l.s > 0 ? l.w.to : l.w.from)) * l.s > 0) l.cars.shift();
      });
      R.cars = [].concat.apply([], lanes.map(function (l) { return l.cars; }));
    }
    function hit(m) {
      if (m.safe > 0 || m.down > 0 || m.free || (m === me && (R.t < 3.5 || R.wave > 0))) return;   /* free: just turned off the avenue, with its cars and not across them */
      R.cars.some(function (c) {
        if (c.v < 10 || Math.abs(dot(c.hx, c.hy, m.hx, m.hy)) > 0.8) return false;
        var along = Math.abs((m.x - c.x) * c.hx + (m.y - c.y) * c.hy), across = Math.abs((m.x - c.x) * c.hy + (m.y - c.y) * c.hx);
        if (along > T.carLen / 2 + 1.5 || across > 4) return false;
        m.down = T.crash; m.v = 0; m.flow = 0; m.boost = 0; m.chain = 0; m.lastDrop = -99; m.crashes++;
        say("crash", { who: m.who, x: m.x, y: m.y }); return true;
      });
    }

    function speed(m, dt, low, high) {
      if (m.down > 0) { m.down -= dt; m.v = 0; if (m.down <= 0) m.safe = T.safe; return; }
      if (m.safe > 0) m.safe -= dt;
      if (m.boost > 0) m.boost -= dt;
      m.flow = m.braking ? 0 : Math.min(high - low, m.flow + T.gain * dt);
      var want = m.braking ? 0 : low + m.flow + (m.boost > 0 ? T.boost : 0);
      m.v += Math.max(-(m.braking ? T.brake : 90) * dt, Math.min(T.accel * dt, want - m.v));
    }

    /* who leads: you first on a tie of the others only */
    R.best = function () { return rivals.reduce(function (a, m) { return m.done > a.done ? m : a; }, rivals[0]); };
    R.won = function () { return me.done > R.best().done; };
    R.idle = function (dt) { traffic(dt); };       /* the street behind the first screen */
    R.begin = function () { if (!R.orders.length) add(G.place(M.start.shop), G.place(M.start.home)); };
    R.setOff = function () { firstLight(); };
    R.step = function (dt) {
      if (R.over) return;
      R.t += dt; R.left = Math.max(0, T.time - R.t);
      traffic(dt);
      if (me.full > 0) me.full -= dt;
      speed(me, dt, T.slow, T.fast); ride(me, dt, myWay); hit(me); touch(me, T.bag);
      if (R.wave > 0) { R.wave -= dt; me.boost = Math.max(me.boost, 0.2); me.lastDrop = R.t; }     /* and the run does not run out meanwhile */
      rivals.forEach(function (m) {
        var h = m.habit;
        if (!m.out) { if (R.t < h.at) return; m.out = true; say("enter", { who: m.who }); }
        /* a little quicker when behind, and easing off when far ahead */
        var gap = m.done - me.done, k = day.pace * (gap > day.mercy + 3 ? 0.7 : gap > day.mercy ? 0.85 : gap < -5 ? 1.12 : 1);
        m.think -= dt; if (m.think <= 0) { m.think = 0.25; plan(m); }
        if (m.stop > 0) m.stop -= dt;
        m.braking = holds(m);
        speed(m, dt, h.slow * k, h.fast * k); ride(m, dt, hisWay); hit(m); touch(m, h.bag);
      });
      var open = 0; R.orders.forEach(function (o) { if (o.on) open++; });
      R.spawnIn -= dt;
      if (R.spawnIn <= 0 && open < wanted()) R.spawnIn = spawn() ? (1.6 + rnd() * 1.2) / (1 + 0.25 * (rivals.length - 1)) : 0.3;
      var minute = Math.floor(R.t / 60);
      if (minute !== R.minute && R.left > 0) { R.minute = minute; say("rush", { minute: minute }); }
      if (R.left <= 0) { R.over = true; say("over"); }
    };
    return R;
  };
})();
