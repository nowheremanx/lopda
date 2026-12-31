/* 单王: the rules, with no screen and no sound (tests and tools/ run them in Node).
   CK.run({seed, day}) makes one lunch rush; run.step(dt) moves it; what happened is in run.events, emptied by whoever reads it. */
(function () {
  "use strict";
  var T = CK.TUNE = {
    time: 120,
    boxes: [3, 5, 6, 8], calls: [0, 0, 1, 2], callsMost: 4,      /* the box by its level: what it holds, and how many more orders the app keeps in the air because of it.
                                               They are for everyone: a big box earns more, and is no win by itself. With the day's own they are never more than callsMost */
    slow: 46, fast: 70, gain: 9,            /* you pick up speed while nothing stops you, px/s and px/s per s */
    boost: 26, accel: 150, brake: 420,
    chain: 5.5,                             /* seconds between two drops that still count as one run */
    pay: 6,                                 /* day one: every order pays the same */
    rate: 1.2,                              /* what a run of two minutes puts on every price, so that a day still earns what it did in three */
    twice: 0.25,                            /* the last part of a run, half a minute: whatever is delivered now pays double, for everyone */
    easy: 0.5, steep: 1.25, big: 0.45,      /* later: what a door on a plain street pays of the price by distance, what the hardest one adds to it,
                                               and from where on an order counts as a hard one */
    look: 80,                               /* how far ahead an order shows its door */
    gone: 22, grace: 8,                     /* an order nobody takes leaves after this; a late one is called off after this */
    junk: 0.36, full: 3, gold: 25, head: 2, /* how often an order is junk; deliveries of it that earn a gold one; what that pays;
                                               and the seconds it is yours alone to see, since you earned it */
    limits: [34, 27, 21],                   /* the platform's delivery time on day one, by thirds of the run */
    tight: [1.1, 0.95, 0.82], base: 7, per: 3.2,    /* after that it goes by the way: base + per for each 60 px, and shorter with every third */
    nag: 0.16, nagPay: 1.7, nagBase: 3.2, nagPer: 1.9, fine: 12,    /* 催命鬼: how often, what they pay, how long they wait, and what a miss costs you */
    bill: 25,                               /* a crash, from day two */
    wave: 6, waveAt: 5,                     /* five drops in a run clear the avenues, for this long */
    crash: 0.9, safe: 1.6, reach: 5,
    walk: 25, legs: 5,                      /* on foot, px/s; and what an order to a door on foot pays on top */
    note: 0.14,                             /* how often an order comes with a note that matters: a tip, or a slow kitchen */
    bus: 105, busLen: 26, busWarn: 1.3, busFirst: 9     /* a bus: its lane goes dark this long before it comes in sight */
  };
  /* the others. Each has one habit a player can learn to use:
     fei takes the nearest job, likes the one you are after, and never looks out for a bus;
     zhou is slow, lets every bus go by, and only takes what lies on his way;
     xue has worked the app out: he waits at the shop where the next order will come */
  CK.RIVALS = {
    fei: { slow: 34, fast: 46, bag: 3, stop: 0.8, at: 5, waits: false, start: "rival" },
    zhou: { slow: 27, fast: 35, bag: 4, stop: 0.5, at: 4, waits: true, start: "rival2" },
    xue: { slow: 32, fast: 42, bag: 2, stop: 0.9, at: 6, waits: true, start: "rival3" }
  };
  /* The days. The first six bring one new thing each: orders that pay by their price; junk that fills the rating, and gold;
     催命鬼 / nags, who pay well, wait for nobody and fine you; the old town; the campus, where you walk. After that they go on for ever: the parts of
     town take turns and each day has a mood of its own (`kind`). What makes them harder is `heat`: up with every day
     you win, down with every day you lose, and by two when it was not close, so it stays a race whatever your bike can do by then.
     From day three on the money lies where the riding is hard (`hard`: how often an order looks for such a door). */
  CK.HEAT = [-6, 26];
  CK.warmer = function (heat, mine, best, again) {
    /* `again`: the story is over and you ride on. They never let a win pass lightly any more */
    var step = mine > best ? (again || mine > best * 1.25 + 10 ? 2 : 1) : mine * 1.6 < best && !again ? -2 : -1;
    return Math.max(CK.HEAT[0], Math.min(CK.HEAT[1], heat + step));
  };
  /* where the day is ridden. A new map on the day it opens; until all are open, the one not seen for longest; then rounds,
     each map once in a round, in a new order every time and never the same one two days running */
  function luck(k) { var x = Math.imul(k ^ 0x5bd1e995, 0x27d4eb2d); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }
  function round(k) {
    var a = CK.TOWNS.map(function (t) { return t[0]; }), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(luck(k * 16 + i) * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  CK.town = function (n) {
    var T = CK.TOWNS, all = T[T.length - 1][1], seen = {}, d, at, k, was;
    function first(d) { for (var i = 0; i < T.length; i++) if (T[i][1] === d) return T[i][0]; return null; }
    if (n <= all) {
      for (d = 1; d <= n; d++) { at = first(d) || T.filter(function (t) { return t[1] < d; }).sort(function (a, b) { return seen[a[0]] - seen[b[0]]; })[0][0]; seen[at] = d; }
      return at;
    }
    k = Math.floor((n - all - 1) / T.length); d = round(k); was = k ? round(k - 1)[T.length - 1] : T[T.length - 1][0];
    if (d[0] === was) { d[0] = d[1]; d[1] = was; }
    return d[(n - all - 1) % T.length];
  };
  /* The years. Ten days on the bike are one year, from 2017 to 2026, and each opens with one thing that really happened to the
     people who do this work, and what it did to their day (the words are in src/36-years.js, the sources in docs/decisions.md).
     price: what an order pays; time: how long they give you; more: orders in the air; bus: the gap between buses; rental: what
     the bike costs a day; bonus: the deliveries prize; cover: what is left of a doctor's bill; fine: whether being late costs money */
  CK.YEAR = 10; CK.FIRST = 2017;
  CK.YEARS = [
    { price: 1, time: 1.08, bonus: 1.5 },                           /* 2017: 3 km in 45 minutes, prizes for every ladder of orders */
    { time: 1 },                                                    /* 2018: the same 3 km in 38 */
    { time: 0.96, rental: 17 },                                     /* 2019: the new standard for electric bikes; plates */
    { time: 1.02, more: 1, bus: 2 },                                /* 2020: empty streets, food left at the door */
    { time: 1.12 },                                                 /* 2021: seven ministries: not the strictest algorithm */
    { time: 1.12, cover: 0.5 },                                     /* 2022: injury cover starts in seven provinces */
    { time: 1.12, cover: 0.5, price: 0.9 },                         /* 2023: more riders, less for each order */
    { time: 1.12, cover: 0.5, price: 0.85 },                        /* 2024: over ten million of them */
    { time: 1.12, cover: 0.5, price: 1.3, more: 2, bonus: 1.5 },    /* 2025: the big apps' war, milk tea for nothing */
    { time: 1.12, cover: 0.5, price: 0.8, fine: false }             /* 2026: the war is over, and late is points, not money */
  ];
  CK.turn = function (n) { return Math.floor((Math.max(1, n) - 1) / CK.YEAR); };       /* which ten days these are, for as long as you ride */
  CK.year = function (n) { return Math.min(CK.YEARS.length - 1, Math.floor((Math.max(1, n) - 1) / CK.YEAR)); };
  /* what the day takes back, whoever won it. The app's cut, the bike and its batteries, the insurance: about what they are in life,
     and together with the room close to the third of the pay that riders say it is */
  CK.CUT = 0.06; CK.INSURE = 3; CK.BATTERY = 9; CK.RENTAL = 14;
  /* the deliveries prize: so many orders, so much. The money is a real ladder of one lunch, from 2023 (half of it is paid here, for
     half the pay); the steps are set for how many this bike brings in two minutes */
  CK.LADDER = [[10, 21], [17, 59], [22, 87], [28, 126]];
  CK.ladder = function (done) { var i = 0; while (i < CK.LADDER.length && done >= CK.LADDER[i][0]) i++; return { won: i ? CK.LADDER[i - 1][1] : 0, at: i ? CK.LADDER[i - 1][0] : 0, next: CK.LADDER[i] || null }; };
  /* the evening's bill: what came in, what went out, line by line, and what is left of the day. `o`: day, wins, goal, own (the bike is yours) */
  CK.bill = function (R, won, o) {
    var y = CK.YEARS[CK.year(o.day)], s = R.sum, inn = [], out = [], total = 0;
    function row(list, id, n, k) { if (n > 0) { list.push({ id: id, n: n, k: k }); total += list === inn ? n : -n; } }
    row(inn, "pay", s.pay - s.twice, R.me.done); row(inn, "twice", s.twice); row(inn, "ladder", Math.round(CK.ladder(R.me.done).won * (y.bonus || 1) * 0.5), CK.ladder(R.me.done).at); row(inn, "tips", s.tips);
    row(inn, "prize", won ? CK.prize(o.goal) : 0); row(inn, "fans", won ? 0 : CK.fans(o.goal));
    row(out, "cut", Math.round(s.pay * CK.CUT)); row(out, "late", s.late + s.fines, s.nLate + s.nFines); row(out, "doctor", R.bills);
    row(out, "bike", (o.own ? 0 : y.rental || CK.RENTAL) + CK.BATTERY); row(out, "insure", CK.INSURE); row(out, "room", CK.rent(o.day, o.wins));
    return { inn: inn, out: out, total: total };
  };
  /* the account of all the days, for the end of the story: a day R and its bill go into `s`. A pixel of road is fifteen metres, which
     makes a day of about 80 kilometres, as it is in life */
  CK.count = function (s, R, B) {
    function get(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].n; return 0; }
    s.orders += R.me.done; s.km += R.me.px * 0.015; s.crashes += R.me.crashes; s.doctor += R.bills; s.cut += get(B.out, "cut"); B.inn.forEach(function (r) { s.earned += r.n; });
  };
  /* `test`: what the cheats asked for, to try one thing without riding up to it: map, kind (the mood or the bus of the day), secs */
  CK.day = function (n, heat, test) {
    test = test || {}; n = Math.max(1, Math.floor(n) || 1); if (test.kind && n < 7) n = 7; heat = Math.max(CK.HEAT[0], Math.min(CK.HEAT[1], heat || 0));
    if (n === 1) return { n: 1, who: ["fei"], pace: 0.97, mercy: 1, bus: [3, 5.5], map: test.map || "GUOMAO", year: 0, time: 1, cover: 1, fine: true };
    var d = { n: n, who: n === 2 ? ["fei", "zhou"] : ["fei", "zhou", "xue"], pace: (n === 2 ? 1.11 : n === 3 ? 1.15 : 1.13) + 0.03 * heat, mercy: 2 + Math.max(0, heat) / 3, bus: n === 2 ? [2.5, 4.5] : [2, 4],
      map: test.map || CK.town(n), price: 1, hard: n < 3 ? 0 : Math.max(0.3, Math.min(0.9, 0.35 + 0.08 * (n - 3) + 0.03 * heat)), junk: n >= 3 ? CK.TUNE.junk : 0, nag: n >= 4 ? CK.TUNE.nag : 0, more: 0 };
    if (n > 6) {
      /* the odd days bring a new bus until all are known, the even ones a mood */
      var odd = n % 2, step = (n - 7) >> 1; d.kind = odd && step < CK.BUSES.length ? CK.BUSES[step] : odd ? "" : ["nags", "sale", "jam", "rain"][((n - 8) >> 1) % 4];
      if (test.kind) d.kind = test.kind;
      if (d.kind === "sale") { d.more = 2; d.price = 0.8; } else if (d.kind === "nags") d.nag = 0.36; else if (d.kind === "jam") { d.bus = [1.2, 2.4]; d.price = 1.25; } else if (d.kind === "rain") { d.more = 1; d.price = 1.4; }
      d.buses = test.kind && CK.BUSES.indexOf(test.kind) >= 0 ? [test.kind] : CK.BUSES.slice(0, step + odd); d.fresh = CK.BUSES.indexOf(d.kind) >= 0 ? d.kind : "";
    }
    var y = CK.YEARS[d.year = CK.year(n)]; d.price *= y.price || 1; d.more += y.more || 0; d.time = y.time || 1; d.cover = y.cover || 1; d.fine = y.fine !== false;
    if (y.bus) d.bus = [d.bus[0] * y.bus, d.bus[1] * y.bus];
    return d;
  };
  /* the other buses: one long as a house, one that does not slow for the stop, and two nose to tail with a gap a brave rider can use */
  CK.BUSES = ["long", "fast", "pair"];
  /* what the room costs: nothing on the first evening, more each time the landlord hears you were king, and more every year */
  CK.ROOM = 80;
  CK.rent = function (n, wins) { return n < 2 ? 0 : Math.round(Math.min(CK.ROOM, 20 + 3 * (wins || 0)) * (1 + 0.03 * CK.year(n))); };
  /* what the money in your pocket is for, one after the other and only ever added to at the end (a save counts how many are
     paid): the roof that leaks at home, a phone for the parents, ten midnight suppers with the host of the livestream, and,
     once the house stands, two tickets home. A day stays a day's money, two or three hundred: being king pays a little more
     as people get to know you, and never over 200 */
  CK.GOALS = [["roof", 500], ["phone", 1500]].concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return ["supper", 1000, n]; })).concat([["home", 1200]])
    .map(function (g) { return { id: g[0], price: g[1], nth: g[2] || 0 }; });
  CK.LOVE = 12;                 /* this many paid: the tenth supper */
  CK.prize = function (goal) { return Math.min(200, 50 + 25 * goal); };
  /* a day that somebody else won still has its fans, once the host has said your name on the air */
  CK.fans = function (goal) { return goal > 2 ? Math.round(CK.prize(goal) / 4) : 0; };
  /* the house, 300 000 in six payments, is not paid from the pocket. Ten days are a year, so at the end of them the bankbook gets
     what a year like those ten days puts by: 15 times their money, not 36 times, because a year is also eaten and lived, and
     some of it is sent home. The book builds by itself, a step as soon as there is enough for it. */
  CK.HOUSE = [["base", 10000], ["ground", 30000], ["upper", 50000], ["top", 60000], ["tiles", 70000], ["yard", 80000]].map(function (g) { return { id: g[0], price: g[1] }; });
  CK.SAVES = 15;
  /* the end of a year for a save {tens, book, house, gear}: what was put by, what was built with it, and what has worn out. A year
     takes one level off the motor and the whole helmet; the alarm clock lives for ever */
  CK.settle = function (s) {
    var o = { earned: s.tens, add: Math.max(0, Math.round(s.tens * CK.SAVES / 100) * 100), built: [], from: s.house, motor: s.gear.motor, helmet: s.gear.helmet, box: s.gear.box || 0 };
    s.tens = 0; s.book += o.add;
    while (s.house < CK.HOUSE.length && s.book >= CK.HOUSE[s.house].price) { s.book -= CK.HOUSE[s.house].price; o.built.push(s.house++); }
    s.gear.motor = Math.max(0, s.gear.motor - 1); s.gear.helmet = 0; if (s.gear.box > 1) s.gear.box--; o.left = s.book;
    return o;
  };
  /* what the pocket buys: the price of the first, the second... as many as there are prices. The guard breaks when it saves you,
     the meal and the tip last one day, a year wears down the rest. `up`: it costs more every year, two thirds more by 2026 */
  CK.SHOP = {
    guard: { price: [25, 25, 25], up: true }, helmet: { price: [120], up: true }, motor: { price: [120, 250, 380, 500] }, box: { price: [80, 300, 500] },
    early: { price: [100, 240, 450] }, food: { price: [15], up: true }, mood: { price: [20], up: true }
  };
  CK.price = function (what, have, day) { var s = CK.SHOP[what], p = s.price; return have >= p.length ? 0 : Math.round(p[have] * (s.up ? 1 + CK.year(day || 1) * 0.074 : 1)); };

  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function dot(ax, ay, bx, by) { return ax * bx + ay * by; }

  CK.run = function (opt) {
    opt = opt || {};
    var day = CK.day(opt.day, opt.heat, opt.test), long = opt.test && opt.test.secs || T.time, gear = opt.gear || {};
    var G = opt.graph || CK.graph(CK[day.map]), M = G.map, rnd = rng(opt.seed == null ? 1 : opt.seed);
    var R = { G: G, size: T.boxes[gear.box || 0], calls: day.price ? T.calls[gear.box || 0] : 0, t: 0, left: long, over: false, events: [], orders: [], bus: null, busIn: T.busFirst, nextId: 1, wave: 0, next: null, rating: 0, gold: 0, day: day, guard: gear.guard || 0, chain: T.chain + (gear.mood ? 1.5 : 0), bills: 0, twice: false, sum: { pay: 0, twice: 0, late: 0, fines: 0, tips: 0, nLate: 0, nFines: 0 }, notes: 0, spawnIn: 2.2, third: 0 };
    function say(type, o) { o = o || {}; o.type = type; R.events.push(o); }

    /* ---- riders: always on a road, from one point toward the next ---- */
    function rider(from, to, d, who) {
      var x = G.exit(from, to);
      return { who: who, from: from, to: to, d: d || 0, len: x.len, hx: x.x, hy: x.y, x: 0, y: 0, v: 0, flow: 0, boost: 0, braking: false,
        wish: null, down: 0, safe: 0, bag: [], done: 0, earn: 0, late: 0, chain: 0, best: 0, lastDrop: -99, crashes: 0, px: 0 };
    }
    function put(m) { var p = G.nodes[m.from]; m.x = p[0] + m.hx * m.d; m.y = p[1] + m.hy * m.d; }
    function take(m, x, d) { m.walk = x.walk; m.to = x.to; m.len = x.len; m.hx = x.x; m.hy = x.y; m.d = d; }
    function turnBack(m) { var f = m.from; m.from = m.to; m.to = f; m.d = m.len - m.d; m.hx = -m.hx; m.hy = -m.hy; }
    /* the exit of a point that lies nearest a direction, if one is near enough; a park path must be meant, not brushed */
    function toward(node, wx, wy, limit, not) {
      var best = null, top = limit;
      G.out[node].forEach(function (x) { if (x.to === not) return; var c = dot(x.x, x.y, wx, wy) - (M.roads[x.road].path ? 0.06 : 0); if (c > top) { top = c; best = x; } });
      return best;
    }
    function ride(m, dt, choose) {
      m.d += m.v * dt; m.px += m.v * dt;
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
    /* the order you are about to reach without turning back, close enough to show its door: ride through and it is
       yours, turn off and it is not */
    R.look = function () {
      var best = null, least = T.look;
      if (!day.price || me.bag.length >= R.size) return null;
      R.orders.forEach(function (o) {
        if (!o.on) return;
        var p = o.shop, d = me.from === p.a && me.to === p.b ? p.at - me.d : me.from === p.b && me.to === p.a ? p.len - p.at - me.d
          : me.len - me.d + (me.to === p.a ? p.at : me.to === p.b ? p.len - p.at : Math.min(G.D[me.to][p.a] + p.at, G.D[me.to][p.b] + p.len - p.at));
        if (d >= -T.reach && d < least) { least = d; best = o; }
      });
      return best;
    };

    /* ---- you ---- */
    var kick = 1 + 0.04 * (gear.motor || 0);       /* each better motor: 4 % */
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
        goals(m).forEach(function (p) { near = Math.min(near, w.cost + Math.min(G.D[w.to][p.a], G.D[w.to][p.b])); });
        if (near < least) { least = near; best = w; }
      });
      return best;
    }
    function goals(m) {
      var g = m.bag.map(function (o) { return o.home; });
      if (m.bag.length < R.size) R.orders.forEach(function (o) { if (o.on) g.push(o.shop); });
      return g;
    }

    /* ---- the others ---- */
    var rivals = R.rivals = day.who.map(function (name) {
      var h = CK.RIVALS[name], from = M[h.start], m = rider(from.from, from.to, 0, name);
      m.habit = h; m.out = false; m.think = 0; m.stop = 0; m.goal = null; put(m); return m;
    });
    var him = R.him = rivals[0];
    function onRoad(m, p) { return (m.from === p.a && m.to === p.b && m.d <= p.at + 2) || (m.from === p.b && m.to === p.a && m.d <= p.len - p.at + 2); }
    function sameRoad(m, p) { return (m.from === p.a && m.to === p.b) || (m.from === p.b && m.to === p.a); }
    function plan(m) {
      var best = null, least = 1e9, h = m.habit;
      m.bag.forEach(function (o) { var c = far(m, o.home) - 8 * m.bag.length - (o.gold || o.nag ? 40 : 0); if (c < least) { least = c; best = o.home; } });
      if (m.bag.length < h.bag) R.orders.forEach(function (o) {
        if (!o.on || (o.gold && R.t - o.born < T.head)) return;
        var a = far(m, o.shop), b = far(me, o.shop), c = a;
        if (m.who === "fei" && a < b + 18 && b < 80) c -= 22;
        if (day.price && m.who === "fei") c -= 5 * (o.pay / T.rate - 5);                    /* he goes where the money is */
        if (day.price && m.who === "xue") { if (o.junk || o.nag) return; c -= 3 * (o.pay / T.rate - 5); }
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
    /* a careful rider stops short of a dark lane, and one who waits for an order stands at the shop */
    function holds(m) {
      if (m.stop > 0) return true;
      if (m.goal && m.goal === R.next && sameRoad(m, m.goal) && Math.abs(m.x - m.goal.x) + Math.abs(m.y - m.goal.y) < 3) {
        if (!m.camp) { m.camp = true; say("camp", { who: m.who }); }
        return true;
      }
      m.camp = false;
      if (!m.habit.waits) return false;
      var left = m.len - m.d;
      return left > 10 && left < 18 && !R.clear(m.to, m.hx, m.hy);
    }
    function hisWay(m, node, back) {
      var p = m.goal, ways = G.out[node], best = null, least = 1e9;
      if (!p) return toward(node, m.hx, m.hy, 0.8, back) || ways.filter(function (w) { return w.to !== back; })[0];
      ways.forEach(function (w) {
        var c = (node === p.a && w.to === p.b) ? p.at : (node === p.b && w.to === p.a) ? p.len - p.at
          : w.cost + Math.min(G.D[w.to][p.a] + p.at, G.D[w.to][p.b] + p.len - p.at) + (w.to === back ? 14 : 0);
        if (c < least) { least = c; best = w; }
      });
      return best;
    }

    /* ---- orders ---- */
    function third() { return Math.min(2, Math.floor(R.t / (long / 3))); }
    /* what an order pays if it is delivered now: the price on its sign, in the last half minute as before */
    R.price = function (o) { return R.twice ? o.pay * 2 : o.pay; };
    function limit(o) {
      var i = third(), d = between(o.shop, o.home) / 60;
      return !day.price ? T.limits[i] : o.nag ? T.nagBase + T.nagPer * d + (o.home.walk ? 1 : 0) : (T.base + T.per * d) * T.tight[i] * day.time * (o.slow ? 0.75 : 1);
    }
    /* money goes, but never below nothing */
    function lose(m, n) { n = Math.min(n, m.earn); m.earn -= n; return n; }
    function busy(p) { return R.orders.some(function (o) { return (o.on && o.shop === p) || (!o.on && o.home === p) || (o.on && o.home === p); }); }
    function add(shop, home, kind) {
      var d = between(shop, home), hard = G.hard(shop, home), pay = !day.price ? T.pay : kind === "gold" ? T.gold : kind === "junk" ? 1 : Math.max(kind === "nag" ? 10 : 4, Math.round(d / 22 * T.rate * (day.hard ? T.easy + rnd() * 0.35 + T.steep * hard : 0.7 + rnd() * 0.8) * day.price * (kind === "nag" ? T.nagPay : 1))) + (home.walk ? T.legs : 0);
      if (day.hard && !kind || kind === "nag") pay = Math.min(pay, T.gold - 1);          /* nothing pays like gold */
      var tell = day.price && !kind && R.notes < 4 && rnd() < T.note ? (R.notes++, rnd() < 0.65 ? "tip" : "slow") : null;
      var o = { tip: tell === "tip" ? 3 + Math.floor(rnd() * 4) : 0, slow: tell === "slow", pay: pay, junk: kind === "junk", gold: kind === "gold", nag: kind === "nag", hard: !!day.hard && hard >= T.big && kind !== "junk", id: R.nextId++, shop: shop, home: home, on: true, born: R.t, by: null, due: 0, limit: 0 };
      R.orders.push(o); say(o.gold ? "gold" : "order", { o: o }); return o;
    }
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
      /* a gold order comes as soon as the rating is full; junk is a long way for little money */
      var kind = R.gold > 0 ? "gold" : day.junk && R.t > 8 && rnd() < day.junk ? "junk" : day.nag && R.t > 4 && rnd() < day.nag ? "nag" : null, low = kind === "junk" ? 150 : 75, high = kind === "junk" ? 290 : 190;
      var homes = G.places.filter(function (p) { if (p.shop || busy(p)) return false; var d = between(s, p); return d > low && d < high; });
      if (!homes.length) return false;
      /* half of them end near a door you already ride to: that is what makes a run of drops */
      var h = pick(homes);
      if (!kind && me.bag.length && rnd() < 0.6) {
        var least = 1e9;
        for (var i = 0; i < 4; i++) { var q = pick(homes); me.bag.forEach(function (o) { var d = between(q, o.home); if (d < least) { least = d; h = q; } }); }
      }
      /* and the money goes to the doors that are hard to ride to: of a few, the hardest. Gold always does */
      if (day.hard && (kind === "gold" || (!kind && rnd() < day.hard))) for (var n = kind === "gold" ? 5 : 3; n--;) { var u = pick(homes); if (G.hard(s, u) > G.hard(s, h)) h = u; }
      if (kind === "gold") R.gold--;
      add(s, h, kind); R.next = choose(); return true;
    }
    function between(p, q) { return Math.min(G.D[p.a][q.a] , G.D[p.a][q.b], G.D[p.b][q.a], G.D[p.b][q.b]) + p.len / 2 + q.len / 2; }
    function wanted() { return (R.t < long / 3 ? 2 : 3) + (rivals.length > 1 && R.t > long / 6 ? 1 : 0) + (day.junk ? 1 : 0) + Math.min(T.callsMost, (day.more || 0) + R.calls) + R.gold; }

    function touch(m, size) {
      for (var i = R.orders.length - 1; i >= 0; i--) {
        var o = R.orders[i], p = o.on ? o.shop : o.home;
        if (!((m.from === p.a && m.to === p.b) || (m.from === p.b && m.to === p.a))) continue;
        if (Math.abs(m.x - p.x) + Math.abs(m.y - p.y) > T.reach) continue;
        if (o.on) {
          if (m.bag.length >= size) { if (m === me && !m.full) { m.full = 1.5; say("full"); } continue; }
          o.on = false; o.by = m; o.limit = limit(o); o.due = R.t + o.limit; m.bag.push(o);
          say("pick", { who: m.who, o: o, close: m !== me && far(me, p) < 48 });
        } else if (o.by === m) {
          m.bag.splice(m.bag.indexOf(o), 1); R.orders.splice(i, 1); m.done++;
          var late = R.t > o.due; if (late) m.late++;
          /* late, and the app keeps half; from 2026 it keeps its hands off the money and takes a point of your rating instead */
          var full = R.price(o), pay = late && day.price && day.fine ? Math.floor(full / 2) : full, tip = late ? 0 : o.tip; m.earn += pay + tip;
          if (m === me) { R.sum.pay += full; R.sum.twice += full - o.pay; R.sum.late += full - pay; R.sum.tips += tip; if (late) R.sum.nLate++; if (late && !day.fine) R.rating = Math.max(0, R.rating - 1); }
          m.chain = !late && R.t - m.lastDrop <= (m === me ? R.chain : T.chain) ? m.chain + 1 : 1; m.lastDrop = R.t;
          m.best = Math.max(m.best, m.chain);
          if (m !== me) m.stop = m.habit.stop;               /* they get off at every door, you throw it from the bike */
          if (!late) m.boost = Math.min(2.4, 0.7 + 0.35 * m.chain) * (m === me && gear.food ? 1.4 : 1);     /* a full stomach pushes longer */
          say("drop", { who: m.who, o: o, late: late, chain: m.chain, pay: pay + tip, tip: tip });
          if (m === me) { var L = CK.ladder(m.done); if (L.at === m.done) say("ladder", { n: L.at }); }
          if (m === me && o.junk && !late && ++R.rating >= T.full) { R.rating = 0; R.gold++; R.spawnIn = 0; say("rated"); }
          if (m === me && m.chain % T.waveAt === 0) { R.wave = T.wave; say("wave", { chain: m.chain }); }
        }
      }
    }

    /* ---- the bus: the only traffic there is, and one at a time. Its whole lane goes dark first, then it comes through
       without slowing. Riding along the avenue is safe; crossing in front of it is not. ---- */
    var ways = M.avenues.map(function (av) { return CK.line(M, av.nodes); });
    /* so far along the line, on the right hand side of the road */
    function busAt(c) { var q = c.way.at(c.p); c.hx = q.hx * c.s; c.hy = q.hy * c.s; c.x = q.x - 5 * c.hy; c.y = q.y + 5 * c.hx; }
    function traffic(dt) {
      var c = R.bus;
      if (c) {
        c.p += c.v * c.s * dt; busAt(c);
        if ((c.s > 0 ? c.p - c.way.end : -c.p) > c.len + c.gap) { R.bus = null; R.busIn = day.bus[0] + rnd() * (day.bus[1] - day.bus[0]); }
        return;
      }
      if (R.wave > 0) return;
      R.busIn -= dt;
      if (R.busIn > 0) return;
      /* a day that brings a new bus shows it every other time; after that any of those known may come */
      var kind = "", some = day.buses || []; if (some.length && rnd() < 0.5) kind = day.fresh || pick(some);
      var w = pick(ways), s = rnd() < 0.5 ? 1 : -1, len = kind === "long" ? 52 : T.busLen, v = kind === "fast" ? 160 : T.bus;
      c = R.bus = { way: w, s: s, kind: kind, len: len, v: v, gap: kind === "pair" ? 74 : 0, p: (s > 0 ? 0 : w.end) - s * (len / 2 + v * T.busWarn) };
      busAt(c); say("bus", { bus: c });
    }
    /* is it safe to cross at this point, for someone heading this way? */
    R.clear = function (node, hx, hy) {
      var c = R.bus, i; if (!c || R.wave > 0 || (i = c.way.nodes.indexOf(node)) < 0) return true;
      var q = c.way.at(c.way.on[i]); if (Math.abs(dot(q.hx, q.hy, hx, hy)) > 0.8) return true;
      var ahead = (c.way.on[i] - c.p) * c.s;
      return ahead < -c.len - c.gap || ahead > c.v * 1.2;
    };
    /* on the bus's own road: with it, and not across it */
    function along(c, m) { var i = c.way.nodes.indexOf(m.from), j = c.way.nodes.indexOf(m.to); return i >= 0 && j >= 0 && Math.abs(i - j) === 1; }
    /* a bus is as long as it is, and bends with the road */
    function under(c, m, p) {
      for (var d = -c.len / 2; d <= c.len / 2; d += 2) {
        var q = c.way.at(p + d), hx = q.hx * c.s, hy = q.hy * c.s, x = m.x - q.x + 5 * hy, y = m.y - q.y - 5 * hx;
        if (Math.abs(x * hx + y * hy) <= 1.5 && Math.abs(x * hy - y * hx) <= 4) return true;
      }
      return false;
    }
    function hit(m) {
      var c = R.bus;
      if (!c || m.safe > 0 || m.down > 0 || m.free || (m === me && R.wave > 0)) return;   /* free: just turned off the avenue, with the bus and not across it */
      if (along(c, m) || Math.abs(m.x - c.x) + Math.abs(m.y - c.y) > c.len + c.gap + 12) return;
      if (!under(c, m, c.p) && !(c.gap && under(c, m, c.p - c.s * c.gap))) return;
      if (m === me && R.guard > 0) { R.guard--; m.safe = T.safe; m.v *= 0.5; m.flow = 0; say("guard", { x: m.x, y: m.y }); return; }
      var bill = day.price ? lose(m, Math.round(T.bill * day.cover * (m === me && gear.helmet ? 0.5 : 1))) : 0; if (m === me) R.bills += bill;
      m.down = T.crash; m.v = 0; m.flow = 0; m.boost = 0; m.chain = 0; m.lastDrop = -99; m.crashes++;
      say("crash", { who: m.who, x: m.x, y: m.y, bill: bill });
    }

    function speed(m, dt, low, high) {
      if (m.down > 0) { m.down -= dt; m.v = 0; if (m.down <= 0) m.safe = T.safe; return; }
      if (m.safe > 0) m.safe -= dt;
      if (m.boost > 0) m.boost -= dt;
      /* on foot: no speed to build up and none to lose, for anyone */
      if (m.walk) { m.flow = 0; low = high = T.walk; }
      m.flow = m.braking ? 0 : Math.min(high - low, m.flow + T.gain * dt);
      var want = m.braking ? 0 : low + m.flow + (m.boost > 0 && !m.walk ? T.boost : 0);
      m.v += Math.max(-(m.braking ? T.brake : m.walk ? 240 : 90) * dt, Math.min(T.accel * dt, want - m.v));
    }

    /* who leads: you first on a tie of the others only */
    R.best = function () { return rivals.reduce(function (a, m) { return m.earn > a.earn ? m : a; }, rivals[0]); };
    R.won = function () { return me.earn > R.best().earn; };
    R.begin = function () { if (!R.orders.length) add(G.place(M.start.shop), G.place(M.start.home)); };
    R.step = function (dt) {
      if (R.over) return;
      R.t += dt; R.left = Math.max(0, long - R.t);
      if (!R.twice && R.left <= long * T.twice) { R.twice = true; say("twice"); }
      traffic(dt);
      if (me.full > 0) me.full -= dt;
      speed(me, dt, T.slow * kick, T.fast * kick); ride(me, dt, myWay); hit(me); touch(me, R.size);
      if (R.wave > 0) { R.wave -= dt; me.boost = Math.max(me.boost, 0.2); me.lastDrop = R.t; }     /* and the run does not run out meanwhile */
      rivals.forEach(function (m) {
        var h = m.habit;
        if (!m.out) { if (R.t < h.at + 3 * (gear.early || 0)) return; m.out = true; say("enter", { who: m.who }); }
        /* a little quicker when behind, and easing off when far ahead */
        var gap = (m.earn - me.earn) / T.pay, k = day.pace * (gap > day.mercy + 3 ? 0.7 : gap > day.mercy ? 0.85 : gap < -5 ? 1.12 : 1);
        m.think -= dt; if (m.think <= 0) { m.think = 0.25; plan(m); }
        if (m.stop > 0) m.stop -= dt;
        m.braking = holds(m);
        speed(m, dt, h.slow * k, h.fast * k); ride(m, dt, hisWay); hit(m); touch(m, h.bag);
      });
      if (day.price) for (var q = R.orders.length - 1; q >= 0; q--) {
        var o = R.orders[q];
        /* what nobody wants goes back to the app; what you never bring is called off, and costs a point of rating */
        if (o.on ? !o.gold && R.t - o.born > T.gone : R.t > o.due + (o.nag ? 0 : T.grace)) {
          R.orders.splice(q, 1);
          if (!o.on) { o.by.bag.splice(o.by.bag.indexOf(o), 1); var cost = o.nag && day.fine ? lose(o.by, T.fine) : 0; if (o.by === me) { R.sum.fines += cost; if (o.nag) R.sum.nFines++; R.rating = Math.max(0, R.rating - 1); me.chain = 0; say(o.nag ? "angry" : "off", { o: o, cost: cost }); } }
        }
      }
      var open = 0; R.orders.forEach(function (o) { if (o.on) open++; });
      R.spawnIn -= dt;
      if (R.spawnIn <= 0 && open < wanted()) R.spawnIn = spawn() ? (1.6 + rnd() * 1.2) / (1 + 0.25 * (rivals.length - 1 + R.calls)) : 0.3;
      if (third() !== R.third) { R.third = third(); say("rush", { third: R.third }); }
      if (R.left <= 0) { R.over = true; say("over"); }
    };
    return R;
  };
})();
