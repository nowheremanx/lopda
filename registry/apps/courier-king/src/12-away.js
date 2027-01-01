/* 单王: riding elsewhere (去别处骑), the part with no screen (tests run it in Node). The streets of a real place come from the
   handheld (PAD.streets, SPEC.md 6.14), sdk/lo-streets.js makes them ridable, and here they become one of this game's maps: shops,
   buses, landmarks, where everyone starts, bridges one can feel, and what is kept of a place. None of it reads or writes the
   story: no day goes by, no money comes home (decisions.md section 166). */
(function () {
  "use strict";
  /* what can stand between the streets: pictures in rows of tones, as in 20-art.js, where the others in OWN are kept (width,
     height here). Nothing on the street is paper, so they stop at tone 2 */
  var ART = {
    church: ["....0....", "...020...", "....0....", "...020...", "..02220..", "..02120..", ".0222220.", ".0212120.", ".0222220.", ".0200020.", ".0200020.", ".0000000."],
    pagoda: ["....0....", "...000...", "..02220..", ".0000000.", "..02120..", ".0000000.", "..02120..", ".0000000.", ".0212120.", "000000000", ".0212120.", ".0220220.", "000000000"],
    stadium: ["....000000000....", "..0022222222200..", ".022111111111220.", "02211122222111220", "02211200000211220", "02211122222111220", ".022111111111220.", "..0022222222200..", "....000000000...."],
    mall: ["0000000000000", "0222222222220", "0200000000020", "0222222222220", "0212121212120", "0222222222220", "0212100012120", "0222100012220", "0000000000000"],
    museum: ["......0......", "....00200....", "..002222200..", "0000000000000", ".02.02.02.02.", ".02.02.02.02.", ".02.02.02.02.", "0222222222220", "0000000000000"],
    station: ["000000000", "022222220", "020000020", "020212020", "020222020", "022222220", "020222020", "000000000", "..0...0.."],
    iron: ["......0......", "......0......", ".....020.....", ".....020.....", ".....020.....", ".....020.....", "....02120....", "....02020....", "....02120....", "....02020....", "...0221220...", "...0000000...", "...0220220...", "..022000220..", "..02200022...", "..020000020..", ".00000000000.", ".0220...0220.", ".020.....020.", "0220.....0220", "000.......000"],
    twins: ["0000.....0000", "0220..0..0220", "0210..0..0120", "0220.020.0220", "0210.020.0120", "0000000000000", "0222222222220", "0212000002120", "0220212120220", "0212000002120", "0222222222220", "0202202202020", "0202202202020", "0000000000000"],
    spire: ["....0....", "....0....", "...020...", "..02220..", "..02120..", ".0222220.", ".0212120.", ".0222220.", ".0212120.", "022222220", "021212120", "022222220", "021212120", "022222220", "000000000"],
    twist: ["....00...", "...0220..", "..02220..", "..02120..", "..022120.", ".0221220.", ".0212220.", ".0122220.", ".0222210.", ".0222120.", "02221220.", "02212220.", "02122220.", "01222210.", "022222120", "022221220", "022212220", "021222220", "000000000"],
    arch: ["0000000000000", "0222222222220", "0212121212120", "0000000000000", "0222000002220", "0220000000220", "021000.000120", "02200...00220", "02100...00120", "02200...00220", "00000...00000"],
    pyramid: ["......0......", ".....020.....", "....02120....", "...0212120...", "..021212120..", ".02121212120.", "0212121212120", "0000000000000"],
    dome: ["......0......", ".....020.....", ".....000.....", "....02220....", "...0222220...", "..022222220..", "..000000000..", "..020202020..", "..020202020..", "0000000000000", "0220202020220", "0220202020220", "0000000000000"],
    altar: ["......0......", ".....020.....", "....02220....", "...0222220...", "..000000000..", "...0222220...", "..022222220..", ".00000000000.", "..020202020..", "..020202020..", ".02222222220.", "0000000000000"]
  };
  var OWN = { loop: [19, 18], vase: [11, 22], pearl: [11, 32], clock: [7, 14], waist: [9, 23], gate: [15, 9], stele: [9, 16],
    temple: [13, 8], bell: [13, 13], hall: [13, 7], masts: [9, 18], stilts: [17, 12], boat: [6, 9] };
  function size(what) { return OWN[what] || (ART[what] ? [ART[what][0].length, ART[what].length] : null); }

  /* the app's part of the work in LoStreets: shops, two bus roads, what stands where, and where everyone starts */
  function dress(kit) {
    var g = kit.g, land = kit.land, marks = kit.marks, W = kit.W, H = kit.H, dist = kit.dist, unit = kit.unit, dot = kit.dot, nearest = kit.nearest, n = g.nodes, notes = [];
    function flat(e) { var u = unit(n[e.a], n[e.b]); return Math.abs(u[1]) < 0.45; }
    function mid(e) { return [(n[e.a][0] + n[e.b][0]) / 2, (n[e.a][1] + n[e.b][1]) / 2]; }
    /* the straight ways through the map, corner by corner */
    function through(flatOnes) {
      var ways = [];
      g.edges.forEach(function (e) {
        if (flat(e) !== flatOnes || e.walk) return;
        var list = n[e.a][flatOnes ? 0 : 1] < n[e.b][flatOnes ? 0 : 1] ? [e.a, e.b] : [e.b, e.a], es = [e];
        [1, 0].forEach(function (fore) {
          for (;;) {
            var at = fore ? list[list.length - 1] : list[0], was = fore ? list[list.length - 2] : list[1], u = unit(n[was], n[at]), best = null, top = 0.86;
            g.edges.forEach(function (x) {
              var to = x.a === at ? x.b : x.b === at ? x.a : -1; if (to < 0 || list.indexOf(to) >= 0 || x.walk) return;
              var c = dot(u, unit(n[at], n[to])) + (x.rank === es[0].rank ? 0.05 : 0); if (c > top) { top = c; best = [to, x]; }
            });
            if (!best) break;
            if (fore) { list.push(best[0]); es.push(best[1]); } else { list.unshift(best[0]); es.unshift(best[1]); }
          }
        });
        ways.push({ nodes: list, edges: es, good: es.reduce(function (s, x) { return s + x.rank; }, 0) + list.length * 2 });
      });
      return ways.sort(function (p, q) { return q.good - p.good; });
    }
    /* walking is for a street or two, not for a quarter */
    var foot = g.edges.filter(function (e) { return e.walk; }).slice(0, 3); g.edges.forEach(function (e) { if (e.walk && foot.indexOf(e) < 0) e.walk = false; });
    var along = through(true), down = through(false), avenues = [along[0], down[0]].filter(function (w) { return w && w.nodes.length > 2; });
    avenues.forEach(function (w) { w.edges.forEach(function (e) { e.ave = true; }); });
    var ranks = g.edges.filter(function (e) { return !e.ave; }).map(function (e) { return e.rank; }).sort(function (p, q) { return q - p; }), broad = ranks[Math.floor(ranks.length / 4)] || 9;
    g.edges.forEach(function (e) { if (e.ave || e.walk) return; if (e.rank >= broad && e.rank >= 3.5) e.wide = true; else if (e.rank < 2.4) e.lane = true; });

    /* what is taken: roads, water, and the pictures as they come. A famous building chooses before the shops do */
    var used = new Uint8Array(W * H), x, y, put = [];
    function half(e) { return e.ave ? 9 : e.walk || e.lane ? 3 : e.wide ? 7 : 5; }
    function road(p, q, r) { for (var y = Math.max(0, Math.floor(Math.min(p[1], q[1]) - r)); y < Math.min(H, Math.max(p[1], q[1]) + r + 1); y++) for (var x = Math.max(0, Math.floor(Math.min(p[0], q[0]) - r)); x < Math.min(W, Math.max(p[0], q[0]) + r + 1); x++) if (nearest([p, q], [x, y]).d <= r) used[y * W + x] = 1; }
    g.edges.forEach(function (e) { road(n[e.a], n[e.b], half(e) + 1); });
    avenues.forEach(function (w) { [[0, 1], [w.nodes.length - 1, w.nodes.length - 2]].forEach(function (k) { var p = n[w.nodes[k[0]]], u = unit(n[w.nodes[k[1]]], p); road(p, [p[0] + u[0] * 60, p[1] + u[1] * 60], 10); }); });
    var roads = used.slice(), open = used.slice();
    for (y = 0; y < W * H; y++) if (land.wet[y]) used[y] = 1;
    function free(px, x, y, w, h) { if (x < 0 || y < 1 || x + w > W || y + h > H) return false; for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if (px[(y + j) * W + x + i]) return false; return true; }
    function take(x, y, w, h) { for (var j = Math.max(0, y); j < Math.min(H, y + h); j++) for (var i = Math.max(0, x); i < Math.min(W, x + w); i++) used[j * W + i] = roads[j * W + i] = 1; }
    function shopAt(e) { var q = mid(e); return [Math.round(q[0]) - 9, Math.round(q[1]) - (e.ave ? 27 : e.wide ? 25 : 23), 19, 18]; }
    function stand(m, most, island) {
      var wh = size(m.what), best = null, d = most * most, f = -1, near = 1e9, x, y, q; if (!wh) return false;
      for (y = 0; y < H; y += 2) for (x = 0; x < W; x += 2) { q = land.back(x, y); var e = (q[0] - m.at[0]) * (q[0] - m.at[0]) + (q[1] - m.at[1]) * (q[1] - m.at[1]); if (e < near) { near = e; f = y * W + x; } }
      /* what stands a little way off, over the water, or just off the picture, is still in the view: at its edge */
      var away = near > 30; if (f < 0 || away && !(m.famous && near < 90 * 90 && land.face[f] < 0)) return null;
      if (away) { if (!island) return false; most = 60; }
      var tx = f % W, ty = (f - tx) / W, block = land.face[f];
      for (y = Math.max(1, ty - 50); y < ty + 50; y++) for (x = Math.max(0, tx - 50); x < tx + 50; x++) {
        var cx = x + (wh[0] >> 1), cy = y + (wh[1] >> 1), e2 = (cx - tx) * (cx - tx) + (cy - ty) * (cy - ty);
        if (e2 < d && cx < W && cy < H && (land.face[cy * W + cx] === block || island) && free(island ? roads : used, x, y, wh[0], wh[1])) { d = e2; best = [x, y]; }
      }
      if (!best) return false;
      take(best[0] - 1, best[1] - 1, wh[0] + 2, wh[1] + 2); put.push({ art: m.what, x: best[0], y: best[1] }); return true;
    }
    var lost = []; marks.filter(function (m) { return m.famous; }).forEach(function (m) { if (stand(m, 30) === false && !stand(m, 34, true)) lost.push(m.name); });
    function clear(e) { var q = shopAt(e); return !put.some(function (p) { var s = size(p.art); return q[0] < p.x + s[0] && p.x < q[0] + q[2] && q[1] < p.y + s[1] && p.y < q[1] + q[3]; }); }

    /* a first order that needs no corner: three roads in a row, the shop on the second, the door on the third */
    var start = null;
    function drawn(e) { var q = mid(e), w = 0; for (var y = -20; y < -6; y += 2) for (var x = -7; x < 9; x += 2) w += soaked(q[0] + x, q[1] + y); return w < 12; }         // room for a shop that is not in a river
    function soaked(x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H ? land.wet[y * W + x] : 0; }
    along.concat(down).some(function (w) {
      var quiet = !w.edges[0].ave;
      for (var i = 0; i + 2 < w.edges.length; i++) if (quiet && flat(w.edges[i + 1]) && drawn(w.edges[i + 1]) && clear(w.edges[i + 1])) {
        var u = unit(n[w.nodes[i]], n[w.nodes[i + 1]]), v = unit(n[w.nodes[i + 1]], n[w.nodes[i + 2]]), x = unit(n[w.nodes[i + 2]], n[w.nodes[i + 3]]);
        if (dot(u, v) > 0.9 && dot(v, x) > 0.9) { start = { nodes: w.nodes.slice(i, i + 4), edges: w.edges.slice(i, i + 3) }; return true; }
      }
      return false;
    });
    if (!start) { var w = along.filter(function (w) { return w.edges.length > 2; })[0] || down.filter(function (w) { return w.edges.length > 2; })[0]; if (w) { start = { nodes: w.nodes.slice(0, 4), edges: w.edges.slice(0, 3) }; notes.push("the first order lies on a bus road"); } }
    if (!start) return null;
    take.apply(null, shopAt(start.edges[1]));

    /* shops on level roads, as far from each other as they go; a quarter of all the roads */
    var shops = [start.edges[1]], most = Math.max(7, Math.round(g.edges.length * 0.27));
    var level = g.edges.filter(function (e) { return flat(e) && !e.walk && e !== start.edges[2] && dist(n[e.a], n[e.b]) >= 26 && mid(e)[1] >= 24 && drawn(e) && clear(e); });
    while (shops.length < most) {
      var best = null, top = 20;
      level.forEach(function (e) { if (shops.indexOf(e) >= 0) return; var d = Math.min.apply(null, shops.map(function (s) { return dist(mid(s), mid(e)); })); if (d > top) { top = d; best = e; } });
      if (!best) break; shops.push(best); take.apply(null, shopAt(best));
    }
    var seen = {};
    marks.filter(function (m) { if (m.famous || seen[m.name]) return false; seen[m.name] = 1; return (seen[m.what] = (seen[m.what] || 0) + 1) <= 3; }).some(function (m) { stand(m, 16); return put.length > 7; });

    /* the names of the streets, then those on the water */
    var names = kit.streetNames(g), waters = kit.waterNames(land, kit.world, roads, take, names.letters);
    /* a boat, where there is water for one */
    for (y = 20, x = 0; y < H - 12 && x >= 0; y += 3) for (x = 1; x < W - 8; x += 3) { var ok = free(roads, x - 1, y - 1, 8, 11); for (var j = 0; ok && j < 9; j += 2) for (var i = 0; i < 6; i++) if (!land.wet[(y + j) * W + x + i]) { ok = false; break; } if (ok) { put.push({ art: "boat", x: x, y: y }); x = -9; break; } }

    /* the others wait at the far corners */
    var from = n[start.nodes[0]], far = [];
    while (far.length < 3) {
      var pickOne = null, reach = -1;
      g.edges.forEach(function (e) { if (e.walk || far.indexOf(e) >= 0 || start.edges.indexOf(e) >= 0) return; var d = Math.min.apply(null, [dist(from, mid(e))].concat(far.map(function (f) { return dist(mid(f), mid(e)); }))); if (d > reach) { reach = d; pickOne = e; } });
      far.push(pickOne || g.edges[0]);
    }
    /* from where to where a road is over the water: its bridge, never so short that one would not feel it */
    function deck(e) {
      if (!e.bridge) return null;
      var a = n[e.a], b = n[e.b], l = dist(a, b), lo = -1, hi = -1;
      for (var d = 0; d <= l; d++) if (soaked(a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l)) { if (lo < 0) lo = d; hi = d; }
      if (lo < 0 || hi - lo < 4) return null;
      var mid = (lo + hi) / 2, half = Math.max(12, (hi - lo) / 2 + 3); lo = Math.max(3, mid - half); hi = Math.min(l - 3, mid + half);
      return hi - lo < 14 ? null : [Math.round(lo), Math.round(hi)];
    }
    function bits(px) { var s = ""; for (var i = 0; i < px.length; i += 4) s += (px[i] * 8 + px[i + 1] * 4 + px[i + 2] * 2 + px[i + 3]).toString(16); return s; }
    var some = land.wet.some(Boolean), map = {
      w: W, h: H, name: "away", rivers: [], waters: waters, words: names.words, nodes: n,
      roads: g.edges.map(function (e) { var r = { a: e.a, b: e.b }; if (e.ave) r.ave = 1; else if (e.walk) r.walk = r.path = 1; else if (e.wide) r.wide = 1; else if (e.lane) r.path = 1; var d = deck(e); if (d) r.deck = d; return r; }),
      shops: shops.map(function (e) { return [e.a, e.b]; }), avenues: avenues.map(function (w) { return { nodes: w.nodes }; }), signs: names.signs,
      start: { from: start.nodes[0], to: start.nodes[1], at: 4, shop: [start.edges[1].a, start.edges[1].b], home: [start.edges[2].a, start.edges[2].b] },
      look: kit.half > 600 ? "new" : "old", letters: names.letters, marks: put, wet: some ? bits(land.wet) : "", green: land.green.some(Boolean) ? bits(land.green) : ""
    };
    ["rival", "rival2", "rival3"].forEach(function (k, i) { map[k] = { from: far[i].a, to: far[i].b }; });
    return { map: map, notes: notes, missing: names.missing, lost: lost, roads: open,
      score: -(avenues.length < 2 ? 5 : 0) - notes.length * 2 + Math.min(8, map.signs.length + map.words.length) * 0.2 - lost.length * 2 };
  }
  /* a scripted rider who looks at the street four times a second, six rides on an ordinary first day: how much worse a map is
     than one on which he beats 小飞 by fifteen orders */
  function rode(G, seed) {
    var rnd = (function (a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(seed * 31);
    var R = CK.slopes(CK.run({ seed: seed, day: 1, heat: 0, gear: { box: 1 }, graph: G })), me = R.me, next = 0, seen = -1, asleep = false; R.begin();
    while (!R.over) {
      if (R.t >= next && me.down <= 0) {
        next = R.t + 0.25; var goal = null, least = 1e9;
        R.orders.forEach(function (o) { if (o.on ? me.bag.length >= R.size : o.by !== me) return; var p = o.on ? o.shop : o.home, d = R.far(me, p); if (d < least) { least = d; goal = p; } });
        var road = me.from * 100 + me.to; if (road !== seen) { seen = road; asleep = rnd() < 0.03; }
        if (goal && !asleep) {
          var via = function (n) { return Math.min(G.D[n][goal.a] + goal.at, G.D[n][goal.b] + goal.len - goal.at); };
          var here = me.from === goal.a && me.to === goal.b ? goal.at - me.d : me.from === goal.b && me.to === goal.a ? goal.len - goal.at - me.d : null;
          if (here !== null) { if (here < 0) R.steer(-me.hx, -me.hy); }
          else if (via(me.from) + me.d + 14 < via(me.to) + me.len - me.d) R.steer(-me.hx, -me.hy);
          else {
            var way = null, best = 1e9;
            G.out[me.to].forEach(function (w) { if (w.to === me.from) return; var c = me.to === goal.a && w.to === goal.b ? goal.at : me.to === goal.b && w.to === goal.a ? goal.len - goal.at : w.len + via(w.to); if (c < best) { best = c; way = w; } });
            if (me.d > 8 && way) R.steer(way.x, way.y);
          }
        }
      }
      R.step(1 / 60); R.events.length = 0;
    }
    return [R.me.done, R.him.done];
  }
  function tried(M) { var G = CK.graph(M), a = 0, b = 0; for (var i = 1; i <= 6; i++) { var r = rode(G, i); a += r[0]; b += r[1]; } return Math.max(0, 15 - (+(a / 6).toFixed(0) - +(b / 6).toFixed(0))) * 0.25; }

  /* Bridges one can feel: slower on the way up, and a short push on the way down, for everyone who rides. A road that has a bridge
     carries `deck`: from where to where along it, in pixels from its corner a. It goes round the rules (R.step) without touching
     them, and a rider gets `lift`, how high up the bridge he is, for the picture */
  CK.slopes = function (R) {
    var UP = 0.68, DOWN = 1.45, M = R.G.map, step = R.step, known = {};                     // of the speed he came with
    M.roads.forEach(function (r) { if (r.deck) known[r.a + ">" + r.b] = r.deck; });
    function deck(m) { var d = known[m.from + ">" + m.to]; if (d) return d; d = known[m.to + ">" + m.from]; return d ? [m.len - d[1], m.len - d[0]] : null; }
    function slope(m, dt) {
      var d = m.walk || m.down > 0 ? null : deck(m);
      if (!d || m.d < d[0] || m.d > d[1]) { m.came = 0; m.lift = 0; return; }
      var mid = (d[0] + d[1]) / 2, half = mid - d[0]; if (!m.came) m.came = Math.max(24, m.v);
      m.lift = 3 * Math.cos((m.d - mid) / half * Math.PI / 2);
      if (m.braking) return;
      /* the rules pull him back to his own speed meanwhile (150 a second up, 90 down): these are stronger by a little */
      if (m.d < mid) m.v = Math.max(m.came * UP, m.v - 300 * dt); else m.v = Math.min(m.came * DOWN, m.v + 260 * dt);
    }
    R.step = function (dt) { step(dt); if (R.over) return; slope(R.me, dt); R.rivals.forEach(function (m) { slope(m, dt); }); };
    return R;
  };

  /* a plan from PAD.streets -> a job of LoStreets; job.best.map is a map of this game. A wide plan is looked at from further off */
  var AWAY = CK.AWAY = { ART: ART, size: size, MOST: 12, FAR: 3200, KINDS: ["rain", "jam", "sale", "nags", "long", "fast", "pair"] };
  AWAY.job = function (plan, o) {
    var p = { dress: dress, size: size, ride: tried, corners: [22, 25], roads: 36 }; if (plan.reach >= AWAY.FAR) p.halves = [1700, 2000, 2400];
    for (var k in o || {}) p[k] = o[k];
    return LoStreets.start(plan, p);
  };
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ h >>> 13) >>> 0; }
  /* a place as it is kept: {id, name, map, heat, best: {done, lead} | null, rides}. The id is the map itself: the same spot picked
     again is the same place, with its record */
  AWAY.place = function (name, map, heat) { return { id: hash(JSON.stringify([map.nodes, map.roads, map.signs, map.words])), name: String(name || "").slice(0, 40), map: map, heat: heat || 0, best: null, rides: 0 }; };
  /* the newest first, twelve of them. -> {list, at: the place in it (the old one, if it was there), gone: the one that had to go} */
  AWAY.add = function (list, p) {
    var old = list.filter(function (q) { return q.id === p.id; })[0], out = [old || p].concat(list.filter(function (q) { return q.id !== p.id; }));
    return { list: out.slice(0, AWAY.MOST), at: out[0], gone: out[AWAY.MOST] || null };
  };
  /* what the store gives back, checked: a place whose map no longer rides is left out */
  AWAY.read = function (d) {
    if (!d || d.v !== 1 || !Array.isArray(d.places)) return [];
    return d.places.filter(function (p) {
      try {
        if (!p || typeof p.name !== "string" || p.map.w !== 160 || p.map.h !== 180) return false;
        var G = CK.graph(p.map), M = p.map; if (!G.places.some(function (q) { return q.shop; }) || !M.avenues.length || ["signs", "words", "waters", "marks"].some(function (k) { return !Array.isArray(M[k]); })) return false;
        [M.start, M.rival, M.rival2, M.rival3].forEach(function (r) { if (!G.exit(r.from, r.to)) throw new Error("no such road"); });
        p.heat = Math.max(CK.HEAT[0], Math.min(CK.HEAT[1], Math.floor(p.heat) || 0)); p.rides = Math.max(0, Math.floor(p.rides) || 0);
        if (p.best && !(p.best.done >= 0 && isFinite(p.best.lead))) p.best = null;
        return true;
      } catch (e) { return false; }
    }).slice(0, AWAY.MOST);
  };
  /* the weather or the buses of the day: one of seven, by the date (20261230) and the place, the same for everyone who rides there */
  AWAY.kind = function (p, date) { return AWAY.KINDS[hash(date + "/" + p.id) % AWAY.KINDS.length]; };
  /* a run there: two minutes, all three rivals, everybody on a plain bike (yours with a box for five, whatever hangs on it at home), and the race as hot as this place has become. `secs`: the
     testers' cheat for a short one */
  AWAY.run = function (p, o) {
    var R = CK.slopes(CK.run({ seed: o.seed, day: 9, heat: p.heat, gear: { box: 1 }, graph: CK.graph(p.map), test: { kind: AWAY.kind(p, o.date), secs: o.secs || 0 } }));
    return R;
  };
  /* what a run leaves behind, all of it in the place: how many orders, how much more money than the second (less, when he lost), and
     how fast they ride next time. The best run is the one with the most orders, then the wider lead */
  AWAY.done = function (p, R) {
    var now = { done: R.me.done, lead: R.me.earn - R.best().earn }, was = p.best, heat = p.heat, better = !was || now.done > was.done || now.done === was.done && now.lead > was.lead;
    if (better) p.best = now; p.rides++; p.heat = CK.warmer(p.heat, R.me.earn, R.best().earn, false);
    return { now: now, was: was, better: better, step: p.heat - heat };
  };
})();
