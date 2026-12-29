/* A real street plan in, a map for 单王 out: the plan of registry/apps/courier-king/src/00-map.js, made without a hand.

   What the hand did there, in steps:
     1. join   the pieces of the data into long streets
     2. pick   the big ones first, and no street close beside one already picked: that drops small streets, the other
               carriageway and the side roads in one go
     3. meet   find where they cross, and keep only what can be ridden round: no dead ends
     4. pull   pull the blocks apart until a shop fits in and a thumb can ride them, keeping the lean of every street
     5. ground carry the rivers, parks and landmarks along with the streets they lie between (land.js)
     6. dress  choose shops, two bus roads, names, and where everyone starts

   generateMap(world, o) -> { map, seen: what each step left, score, notes }
   world: { streets: [{ kind, name, points: [[x, y], ...] }], lines: [{ name, points }] rivers, water and green: [{ rings }],
   lakes: [{ name, at }], marks: [{ what, name, at, famous }] }, in metres from the middle, y down; or only its streets. o.half: half the width of the area in
   metres; without it several are tried and the best map is kept. o.reach: how far the data goes, in metres. */
var generateMap = (function () {
  "use strict";
  var node = typeof module === "object", under = node ? require("./land.js") : landUnder, MARK = node ? require("./marks.js") : MARKS, LETTERS = node ? require("./letters.js") : STREET_LETTERS;
  var W = 160, H = 180, BOX = { x0: 8, y0: 25, x1: 152, y1: 170 };
  var RANK = { motorway: 6, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1.5, pedestrian: 3 };

  function dist(a, b) { var x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); }
  function unit(a, b) { var l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
  function lengthOf(p) { var s = 0; for (var i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; }
  /* the point of the line p nearest to q: how far, where, and how many units along */
  function nearest(p, q) {
    var best = { d: 1e9 }, along = 0;
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
      var t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)), at = [a[0] + t * dx, a[1] + t * dy], d = dist(at, q);
      if (d < best.d) best = { d: d, at: at, along: along + t * Math.sqrt(l2), dir: unit(a, b) };
      along += Math.sqrt(l2);
    }
    return best;
  }
  /* points every `step` along a line, with its first and last */
  function evenly(p, step) {
    var out = [p[0]], left = step;
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i], l = dist(a, b), u = unit(a, b), d = 0;
      while (l - d >= left) { d += left; out.push([a[0] + u[0] * d, a[1] + u[1] * d]); left = step; }
      left -= l - d;
    }
    if (dist(out[out.length - 1], p[p.length - 1]) > step * 0.3) out.push(p[p.length - 1]);
    return out;
  }

  /* ---- 0. north need not be up: the place is turned until its main streets run along and up the screen, as a thumb likes them.
     Asked of the big streets near the middle only, and by the way most of them run, so that one bent street does not spoil it ---- */
  function crooked(streets, half) {
    var at = new Float64Array(90), best = 0, top = -1, k;
    streets.forEach(function (l) {
      var rank = RANK[l.kind]; if (!rank) return;
      for (var i = 1; i < l.points.length; i++) {
        var a = l.points[i - 1], b = l.points[i]; if (Math.abs(a[0]) > half * 1.1 || Math.abs(a[1]) > half * 1.1) continue;
        var t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; at[((Math.round(t) % 90) + 90) % 90] += dist(a, b) * rank * rank;
      }
    });
    for (k = -44; k <= 45; k++) {
      var sum = 0; for (var d = -9; d <= 9; d++) sum += at[(k + d + 180) % 90] * (1 - Math.abs(d) / 10);
      sum *= 1 - Math.abs(k) * 0.002;                           // between two as good as each other, the smaller turn
      if (sum > top) { top = sum; best = k; }
    }
    return Math.abs(best) > 1 ? best * Math.PI / 180 : 0;
  }
  function spun(world, angle) {
    if (!angle) return world;
    var c = Math.cos(-angle), s = Math.sin(-angle);
    function spin(p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
    function area(l) { return l.map(function (a) { return { rings: a.rings.map(function (r) { return r.map(spin); }) }; }); }
    return {
      streets: world.streets.map(function (l) { return { kind: l.kind, name: l.name, points: l.points.map(spin) }; }), lines: world.lines.map(function (l) { return { name: l.name, points: l.points.map(spin) }; }),
      water: area(world.water), green: area(world.green), lakes: world.lakes.map(function (l) { return { name: l.name, at: spin(l.at) }; }), marks: world.marks.map(function (m) { return { what: m.what, name: m.name, famous: m.famous, at: spin(m.at) }; })
    };
  }

  /* ---- cut to the area, in world units ---- */
  function cut(streets, half, off) {
    var s = (BOX.x1 - BOX.x0) / 2 / half, mx = (BOX.x0 + BOX.x1) / 2 - off[0] * s, my = (BOX.y0 + BOX.y1) / 2 - off[1] * s, out = [], least = half > 1700 && streets.length > 4000 ? 3 : 0;
    streets.forEach(function (l) {
      if (!RANK[l.kind] || RANK[l.kind] < least) return;
      var run = null, last = null;
      evenly(l.points.map(function (p) { return [mx + p[0] * s, my + p[1] * s]; }), 1.5).forEach(function (p) {
        var inside = p[0] >= BOX.x0 && p[0] <= BOX.x1 && p[1] >= BOX.y0 && p[1] <= BOX.y1;
        if (!inside) run = null;
        else if (run) run.points.push(p); else { run = { rank: RANK[l.kind], kind: l.kind, name: l.name, points: [p] }; out.push(run); }
        last = p;
      });
    });
    return out.filter(function (l) { return l.points.length > 1; });
  }

  /* ---- 1. join: two loose ends that touch and run on straight, the straightest pair first ---- */
  function join(lines) {
    var ends = [], pairs = [], i, j;
    lines.forEach(function (l, id) {
      var p = l.points, k = Math.min(4, p.length - 1);
      l.names = [{ name: l.name, points: p }];
      ends.push({ line: id, end: 0, at: p[0], out: unit(p[k], p[0]) }, { line: id, end: 1, at: p[p.length - 1], out: unit(p[p.length - 1 - k], p[p.length - 1]) });
    });
    var row = ends.map(function (e, i) { return i; }).sort(function (p, q) { return ends[p].at[0] - ends[q].at[0] || p - q; });
    for (var x = 0; x < row.length; x++) for (var y = x + 1; y < row.length && ends[row[y]].at[0] - ends[row[x]].at[0] <= 2.2; y++) {
      i = Math.min(row[x], row[y]); j = Math.max(row[x], row[y]);
      var a = ends[i], b = ends[j];
      if (a.line === b.line || dist(a.at, b.at) > 2.2) continue;
      var straight = -dot(a.out, b.out), same = lines[a.line].name && lines[a.line].name === lines[b.line].name;
      if (straight < 0.8) continue;
      pairs.push({ i: i, j: j, good: straight + (same ? 0.3 : 0) - Math.abs(lines[a.line].rank - lines[b.line].rank) * 0.1 - dist(a.at, b.at) * 0.05 });
    }
    var mate = ends.map(function () { return -1; });
    pairs.sort(function (p, q) { return q.good - p.good || p.i - q.i || p.j - q.j; }).forEach(function (p) { if (mate[p.i] < 0 && mate[p.j] < 0) { mate[p.i] = p.j; mate[p.j] = p.i; } });
    var done = {}, out = [];
    function walk(id, from) {                                  // from the loose end `from` of line `id` to the other end of the chain
      var s = { points: [], names: [], rank: 0, long: 0 }, e = id * 2 + from;
      for (;;) {
        var line = lines[e >> 1], p = line.points; if (done[e >> 1]) break; done[e >> 1] = 1;
        if (e & 1) p = p.slice().reverse();
        s.points = s.points.concat(p); s.names = s.names.concat(line.names);
        var l = lengthOf(p); s.rank += line.rank * l; s.long += l; s.walk = (s.walk || 0) + (line.kind === "pedestrian" ? l : 0);
        e = mate[e ^ 1]; if (e < 0) break;
      }
      s.rank /= s.long || 1; s.walk = s.walk > s.long * 0.6; out.push(s);
    }
    lines.forEach(function (l, id) { if (!done[id] && mate[id * 2] < 0) walk(id, 0); else if (!done[id] && mate[id * 2 + 1] < 0) walk(id, 1); });
    lines.forEach(function (l, id) { if (!done[id]) walk(id, 0); });              // rings
    return out;
  }

  function boxOf(p) { var b = [1e9, 1e9, -1e9, -1e9]; p.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; }

  /* is there water between two points? A river keeps the streets on its banks apart, however near they are */
  function over(wet, p, q) { var n = Math.ceil(dist(p, q) * 2); for (var i = 1; i < n; i++) if (wet(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)) return true; return false; }

  function deep(wet, p, q) { var n = Math.ceil(dist(p, q) * 2), w = 0; for (var i = 1; i < n; i++) if (wet(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)) w += 0.5; return w; }

  /* ---- 2. pick ---- */
  function pick(streets, apart, wet) {
    var picked = [];
    streets.sort(function (a, b) { return b.rank * 22 + Math.min(150, b.long) - a.rank * 22 - Math.min(150, a.long); }).forEach(function (s) {
      if (s.long < 24) return;
      /* the stretches of it that no street beside it already serves */
      var p = evenly(s.points, 2), run = [], runs = [];
      p.forEach(function (q, i) {
        var close = picked.filter(function (o) { return q[0] > o.box[0] - apart && q[0] < o.box[2] + apart && q[1] > o.box[1] - apart && q[1] < o.box[3] + apart; });
        var u = unit(p[Math.max(0, i - 3)], p[Math.min(p.length - 1, i + 3)]);
        var beside = close.some(function (o) { var n = nearest(o.points, q); return n.d < apart && (Math.abs(dot(n.dir, u)) > 0.75 || n.d < 4 && Math.abs(dot(n.dir, u)) > 0.5) && !(n.d > 2 && over(wet, q, n.at)); });
        if (!beside) run.push(q); else { if (run.length) runs.push(run); run = []; }
      });
      if (run.length) runs.push(run);
      runs.forEach(function (r) {
        if (r.length < 13) return;
        picked.push({ points: r, rank: s.rank, names: s.names, long: lengthOf(r), walk: s.walk, box: boxOf(r) });
      });
    });
    return picked;
  }

  /* A big street that just ends would be cut off as a dead end. In the city one goes on from there by a small street: find that way
     through all the streets there are, to the next one picked, and take it in as a lane */
  function lanes(picked, lines, apart) {
    var pts = [], next = [], cells = {}, CELL = 2;
    function key(p) { return Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL); }
    lines.forEach(function (l, id) { l.points.forEach(function (p, i) { var me = pts.length; pts.push({ p: p, line: id }); next.push([]); if (i) { next[me].push(me - 1); next[me - 1].push(me); } (cells[key(p)] = cells[key(p)] || []).push(me); }); });
    function around(p, r, fn) { var cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL); for (var y = cy - 1; y <= cy + 1; y++) for (var x = cx - 1; x <= cx + 1; x++) (cells[x + "," + y] || []).forEach(function (i) { if (dist(pts[i].p, p) <= r) fn(i); }); }
    pts.forEach(function (a, i) { around(a.p, 1.3, function (j) { if (j > i && pts[j].line !== a.line) { next[i].push(j); next[j].push(i); } }); });
    /* which picked street a point lies on */
    var on = new Int16Array(pts.length).fill(-1);
    function claim(s, id) { s.points.forEach(function (p) { around(p, 1.6, function (i) { if (on[i] < 0) on[i] = id; }); }); }
    picked.forEach(claim);
    picked.slice().forEach(function (s, id) {
      [0, 1].forEach(function (end) {
        var p = s.points, q = end ? p[p.length - 1] : p[0], back = end ? p[Math.max(0, p.length - 6)] : p[Math.min(p.length - 1, 5)], u = unit(back, q);
        if (picked.some(function (o) { return o !== s && nearest(o.points, q).d < 3; })) return;
        var seen = {}, open = [], goal = -1; around(q, 2, function (i) { seen[i] = { d: 0, from: -1 }; open.push(i); });
        while (open.length && goal < 0) {
          var k = 0; for (var i = 1; i < open.length; i++) if (seen[open[i]].d < seen[open[k]].d) k = i;
          var at = open.splice(k, 1)[0], d = seen[at].d; if (seen[at].done) continue; seen[at].done = true;
          if (d > 60) break;
          if (on[at] >= 0 && on[at] !== id && d > 6) { goal = at; break; }
          next[at].forEach(function (j) { if (on[j] === id && d > 4) return; var e = d + dist(pts[at].p, pts[j].p) + 0.05; if (!seen[j] || e < seen[j].d) { seen[j] = { d: e, from: at }; open.push(j); } });
        }
        if (goal < 0) return;
        var way = [], names = {}; for (var g = goal; g >= 0; g = seen[g].from) { way.unshift(pts[g].p); names[pts[g].line] = 1; }
        var chord = dist(way[0], way[way.length - 1]); if (chord < 12 || seen[goal].d > chord * 1.5 || dot(u, unit(way[0], way[way.length - 1])) < -0.3) return;
        /* not another street right beside one that is there */
        var close = 0; way.forEach(function (w, i) { var v = unit(way[Math.max(0, i - 3)], way[Math.min(way.length - 1, i + 3)]); if (picked.some(function (o) { if (o === s) return false; var n = nearest(o.points, w); return n.d < apart * 0.75 && Math.abs(dot(n.dir, v)) > 0.75; })) close++; });
        if (close > way.length * 0.4) return;
        var lane = { points: way, rank: 2, names: Object.keys(names).map(function (l) { return { name: lines[l].name, points: lines[l].points }; }), long: chord, walk: false, box: boxOf(way) };
        picked.push(lane); claim(lane, picked.length - 1);
      });
    });
    return picked;
  }

  /* ---- 3. meet ---- */
  function meet(picked, reach, wet) {
    /* a loose end goes on to the street it nearly touches */
    picked.forEach(function (s) {
      [0, 1].forEach(function (end) {
        var p = s.points, q = end ? p[p.length - 1] : p[0], back = end ? p[Math.max(0, p.length - 5)] : p[Math.min(p.length - 1, 4)], u = unit(back, q), best = null;
        picked.forEach(function (o) {
          if (o === s) return;
          var n = nearest(o.points, q); if (n.d < 0.01) return;
          if (n.d <= reach && !(n.d > 2 && over(wet, q, n.at)) && (n.d < 5 || dot(unit(q, n.at), u) > 0.3) && (!best || n.d < best.d)) best = n;
        });
        if (best) { var more = [best.at[0] + (best.at[0] - q[0]) / best.d * 0.4, best.at[1] + (best.at[1] - q[1]) / best.d * 0.4]; if (end) p.push(more); else p.unshift(more); }
      });
    });
    var hits = picked.map(function () { return []; }), nodes = [];
    function node(q) {
      var best = -1, d = 9;                                     // crossings of a big junction are one crossing
      nodes.forEach(function (n, i) { var e = dist(n.at, q); if (e < d && !(e > 1.5 && over(wet, n.at, q))) { d = e; best = i; } });
      if (best < 0) { nodes.push({ at: q.slice(), n: 1 }); return nodes.length - 1; }
      var n = nodes[best]; n.at = [(n.at[0] * n.n + q[0]) / (n.n + 1), (n.at[1] * n.n + q[1]) / (n.n + 1)]; n.n++; return best;
    }
    for (var a = 0; a < picked.length; a++) for (var b = a + 1; b < picked.length; b++) {
      var p = picked[a].points, q = picked[b].points, la = 0;
      for (var i = 1; i < p.length; i++) {
        var lb = 0, x1 = p[i - 1], x2 = p[i], l1 = dist(x1, x2);
        for (var j = 1; j < q.length; j++) {
          var y1 = q[j - 1], y2 = q[j], l2 = dist(y1, y2);
          if (Math.abs(x1[0] - y1[0]) < l1 + l2 && Math.abs(x1[1] - y1[1]) < l1 + l2) {
            var rx = x2[0] - x1[0], ry = x2[1] - x1[1], sx = y2[0] - y1[0], sy = y2[1] - y1[1], den = rx * sy - ry * sx;
            if (Math.abs(den) > 1e-9) {
              var t = ((y1[0] - x1[0]) * sy - (y1[1] - x1[1]) * sx) / den, v = ((y1[0] - x1[0]) * ry - (y1[1] - x1[1]) * rx) / den;
              if (t >= 0 && t <= 1 && v >= 0 && v <= 1) { var id = node([x1[0] + rx * t, x1[1] + ry * t]); hits[a].push([la + t * l1, id]); hits[b].push([lb + v * l2, id]); }
            }
          }
          lb += l2;
        }
        la += l1;
      }
    }
    var edges = [], known = {};
    picked.forEach(function (s, id) {
      hits[id].sort(function (x, y) { return x[0] - y[0]; });
      for (var i = 1; i < hits[id].length; i++) {
        var a = hits[id][i - 1], b = hits[id][i], key = Math.min(a[1], b[1]) + "-" + Math.max(a[1], b[1]);
        if (a[1] === b[1] || known[key]) continue;
        /* a road that is much longer than the way across bends: give it a corner */
        known[key] = 1; edges.push({ a: a[1], b: b[1], street: id, rank: s.rank, walk: s.walk, name: nameOf(s, a[0], b[0]) });
      }
    });
    edges.forEach(function (e) { var p = nodes[e.a].at, q = nodes[e.b].at; e.bridge = !wet(p[0], p[1]) && !wet(q[0], q[1]) ? deep(wet, p, q) : 0; });
    return { nodes: nodes.map(function (n) { return n.at; }), edges: edges };
  }
  /* the name most of this stretch has */
  function nameOf(s, from, to) {
    var count = {}, best = "", p = evenly(s.points, 2), lo = Math.max(0, Math.ceil(from / 2)), hi = Math.min(p.length - 1, Math.floor(to / 2));
    for (var k = 1; k < 8; k++) {
      var i = Math.round(lo + (hi - lo) * k / 8);
      var near = 1e9, name = "";
      s.names.forEach(function (n) { var d = nearest(n.points, p[i]).d; if (d < near) { near = d; name = n.name; } });
      count[name] = (count[name] || 0) + 1; if (name && count[name] > (count[best] || 0)) best = name;
    }
    return best;
  }

  function degrees(g) { var d = g.nodes.map(function () { return 0; }); g.edges.forEach(function (e) { d[e.a]++; d[e.b]++; }); return d; }
  /* no dead ends, one piece, no point in the middle of a straight road, no road shorter than a bike or two */
  function tidy(g) {
    for (;;) {
      var d = degrees(g), before = g.edges.length;
      g.edges = g.edges.filter(function (e) { return d[e.a] > 1 && d[e.b] > 1; });
      if (g.edges.length === before) break;
    }
    var part = g.nodes.map(function (n, i) { return i; }), moved = true;
    while (moved) { moved = false; g.edges.forEach(function (e) { var m = Math.min(part[e.a], part[e.b]); if (part[e.a] !== m || part[e.b] !== m) { part[e.a] = part[e.b] = m; moved = true; } }); }
    var size = {}, best = -1; g.edges.forEach(function (e) { size[part[e.a]] = (size[part[e.a]] || 0) + 1; }); Object.keys(size).forEach(function (k) { if (best < 0 || size[k] > size[best]) best = +k; });
    g.edges = g.edges.filter(function (e) { return part[e.a] === best; });
    for (var i = 0; i < g.nodes.length; i++) {
      var at = g.edges.filter(function (e) { return e.a === i || e.b === i; }); if (at.length !== 2) continue;
      var p = at[0].a === i ? at[0].b : at[0].a, q = at[1].a === i ? at[1].b : at[1].a;
      if (p === q || dot(unit(g.nodes[i], g.nodes[p]), unit(g.nodes[i], g.nodes[q])) > -0.88 || linked(g, p, q)) continue;
      if (dist(g.nodes[p], g.nodes[q]) > 62 || !at[0].bridge !== !at[1].bridge) continue;
      g.edges.splice(g.edges.indexOf(at[1]), 1); at[0].a = p; at[0].b = q; at[0].name = at[0].name || at[1].name;
    }
    var used = {}, to = {}, nodes = []; g.edges.forEach(function (e) { used[e.a] = used[e.b] = 1; });
    g.nodes.forEach(function (n, i) { if (used[i]) { to[i] = nodes.length; nodes.push(n); } });
    g.nodes = nodes; g.edges.forEach(function (e) { e.a = to[e.a]; e.b = to[e.b]; });
    return g;
  }
  function linked(g, p, q) { return g.edges.some(function (e) { return e.a === p && e.b === q || e.a === q && e.b === p; }); }

  /* ---- 4. pull ---- */
  function pull(g, box, marks) {
    var n = g.nodes, first = n.map(function (p) { return p.slice(); });
    var want = g.edges.map(function (e) {
      var dx = first[e.b][0] - first[e.a][0], dy = first[e.b][1] - first[e.a][1], l = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
      var axis = Math.round(a / (Math.PI / 2)) * Math.PI / 2, off = a - axis;
      if (Math.abs(off) < 0.4) a = axis + off * 0.2;            // nearly straight up or along: nearly as easy for the thumb
      l = Math.max(33 + Math.min(18, e.bridge * 1.9), Math.min(e.bridge ? 60 : 50, l));      // a river has to be wide enough to be one
      return [Math.cos(a) * l, Math.sin(a) * l];
    });
    /* a block with a famous building in it has to hold the building */
    var known = marks.filter(function (m) { return m.famous; }), stiff = {};
    if (known.length) under.faces(first, g.edges).blocks.forEach(function (ring) {
      var shape = ring.map(function (i) { return first[i]; });
      known.forEach(function (m) {
        if (!under.within(shape, m.at[0], m.at[1])) return; var size = MARK.size(m.what);
        ring.forEach(function (a, i) { var b = ring[(i + 1) % ring.length]; g.edges.forEach(function (e, k) {
          if (!(e.a === a && e.b === b || e.a === b && e.b === a)) return;
          var along = Math.abs(want[k][0]) > Math.abs(want[k][1]), l = Math.hypot(want[k][0], want[k][1]), need = (along ? size[0] : size[1]) + 17; if (l < need) { want[k][0] *= need / l; want[k][1] *= need / l; stiff[k] = 1; }
        }); });
      });
    });
    /* a street that runs straight through a crossing goes on doing so */
    var straight = [];
    n.forEach(function (p, i) {
      var at = g.edges.filter(function (e) { return e.a === i || e.b === i; });
      at.forEach(function (e, x) { at.slice(x + 1).forEach(function (f) { var p = e.a === i ? e.b : e.a, q = f.a === i ? f.b : f.a; if (p !== q && dot(unit(first[i], first[p]), unit(first[i], first[q])) < -0.96) straight.push([p, i, q]); }); });
    });
    function fit(how) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      n.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      n.forEach(function (p) {
        p[0] += (box.x0 + (p[0] - x0) / (x1 - x0 || 1) * (box.x1 - box.x0) - p[0]) * how;
        p[1] += (box.y0 + (p[1] - y0) / (y1 - y0 || 1) * (box.y1 - box.y0) - p[1]) * how;
      });
    }
    fit(1);
    for (var round = 0; round < 700; round++) {
      var k = round < 500 ? 0.12 : 0.05;
      g.edges.forEach(function (e, i) {
        var a = n[e.a], b = n[e.b], ex = want[i][0] - (b[0] - a[0]), ey = want[i][1] - (b[1] - a[1]), f = e.bridge > 3 || stiff[i] ? k * 2.6 : k;
        a[0] -= ex * f; a[1] -= ey * f; b[0] += ex * f; b[1] += ey * f;
      });
      for (var i = 0; i < n.length; i++) for (var j = i + 1; j < n.length; j++) {
        var dx = n[j][0] - n[i][0], dy = n[j][1] - n[i][1], d = Math.hypot(dx, dy) || 0.1; if (d >= 30) continue;
        var f = (30 - d) * 0.3 / d; n[i][0] -= dx * f; n[i][1] -= dy * f; n[j][0] += dx * f; n[j][1] += dy * f;
      }
      g.edges.forEach(function (e) {                            // nobody lives on somebody else's road
        for (var i = 0; i < n.length; i++) {
          if (i === e.a || i === e.b) continue;
          var p = n[e.a], q = n[e.b], o = n[i];
          if (o[0] < Math.min(p[0], q[0]) - 23 || o[0] > Math.max(p[0], q[0]) + 23 || o[1] < Math.min(p[1], q[1]) - 23 || o[1] > Math.max(p[1], q[1]) + 23) continue;
          var m = nearest([p, q], o); if (m.d >= 23 || m.d < 1e-6) continue;
          var ux = (n[i][0] - m.at[0]) / m.d, uy = (n[i][1] - m.at[1]) / m.d, f = (23 - m.d) * 0.22;
          n[i][0] += ux * f; n[i][1] += uy * f; n[e.a][0] -= ux * f / 2; n[e.a][1] -= uy * f / 2; n[e.b][0] -= ux * f / 2; n[e.b][1] -= uy * f / 2;
        }
      });
      straight.forEach(function (t) {
        var p = n[t[0]], o = n[t[1]], q = n[t[2]], u = unit(p, q), off = ((o[0] - p[0]) * -u[1] + (o[1] - p[1]) * u[0]) * 0.12;
        o[0] += u[1] * off * 2; o[1] -= u[0] * off * 2; p[0] -= u[1] * off; p[1] += u[0] * off; q[0] -= u[1] * off; q[1] += u[0] * off;
      });
      fit(0.3);
    }
    fit(1);
    n.forEach(function (p) { p[0] = Math.round(p[0]); p[1] = Math.round(p[1]); });
  }

  /* what is still wrong with it, the roads to blame first: the rules of tests/courier-king.test.mjs */
  function faults(g) {
    var bad = [], n = g.nodes, ways = n.map(function () { return []; });
    g.edges.forEach(function (e) { ways[e.a].push({ e: e, u: unit(n[e.a], n[e.b]) }); ways[e.b].push({ e: e, u: unit(n[e.b], n[e.a]) }); });
    function blame(list, why) { bad.push({ why: why, edge: list.slice().sort(function (p, q) { return p.rank - q.rank; })[0] }); }
    ways.forEach(function (w) {
      for (var i = 0; i < w.length; i++) for (var j = i + 1; j < w.length; j++) if (dot(w[i].u, w[j].u) >= 0.9) blame([w[i].e, w[j].e], "two ways that look the same");
      w.forEach(function (p) {
        var ok = false;
        for (var k = 0; k < 72 && !ok; k++) {
          var t = [Math.cos(k * Math.PI / 36), Math.sin(k * Math.PI / 36)], c = dot(p.u, t);
          ok = c > 0.7 && w.every(function (q) { return q === p || dot(q.u, t) < c - 0.04; });
        }
        if (!ok) blame([p.e], "no swipe asks for it");
      });
    });
    g.edges.forEach(function (e, i) {
      if (dist(n[e.a], n[e.b]) < 23) blame([e], "too short");
      for (var j = i + 1; j < g.edges.length; j++) {
        var o = g.edges[j]; if (o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) continue;
        if (cross(n[e.a], n[e.b], n[o.a], n[o.b])) blame([e, o], "a crossing with no corner");
      }
      n.forEach(function (p, k) { if (k !== e.a && k !== e.b && nearest([n[e.a], n[e.b]], p).d < 13) blame([e].concat(ways[k].map(function (w) { return w.e; })), "a corner on another road"); });
    });
    return bad;
  }
  function side(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function cross(a, b, c, d) { return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; }

  /* water beyond the last street on a side is part of the place: leave it a strip of the picture */
  function shore(g, wet) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, box = { x0: BOX.x0, y0: BOX.y0, x1: BOX.x1, y1: BOX.y1 };
    g.nodes.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    function part(ax, ay, bx, by) { var n = 0, w = 0; for (var i = 0; i <= 12; i++) for (var j = 0; j <= 12; j++) { n++; w += wet(ax + (bx - ax) * i / 12, ay + (by - ay) * j / 12); } return w / n; }
    if (part(x1 + 3, y0, x1 + 21, y1) > 0.4) box.x1 -= 24; if (part(x0 - 21, y0, x0 - 3, y1) > 0.4) box.x0 += 24;
    if (part(x0, y1 + 3, x1, y1 + 17) > 0.4) box.y1 -= 12;
    return box;
  }

  /* ---- 6. dress ---- */
  /* a name in letters the game can write, eight dots each: Chinese (Simplified and Traditional) and Japanese as they stand, Latin in a small hand, two letters to a square */
  var TINY = { A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247",
    0: "75557", 1: "26227", 2: "61247", 3: "61216", 4: "55711", 5: "74616", 6: "34757", 7: "71222", 8: "75757", 9: "75716", "-": "00700", ".": "00002", " ": "00000" };
  var dots = null, keepForeign = false;
  function letter(c) {
    if (!dots) { dots = { at: {}, raw: typeof atob === "function" ? atob(LETTERS.dots) : "" }; Array.from(LETTERS.chars).forEach(function (k, i) { dots.at[k] = i; }); }
    var i = dots.at[c], h = ""; if (i == null) return "";
    for (var k = 0; k < 8; k++) h += (256 + dots.raw.charCodeAt(i * 8 + k)).toString(16).slice(1);
    return h;
  }
  function short(name) {
    if (native(name)) {
      /* a bilingual sign ("中環灣仔繞道 Central–Wan Chai Bypass", "沙梨頭海邊街 Rua da ..."): the native name is the sign */
      var foreign = /[A-Za-z\u00c0-\u024f]/.test(name);
      name = name.replace(/\s+[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*(\s+[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*)*$/, "")
        .replace(/^[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*(\s+[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*)*\s+(?=[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef])/, "").trim();
      if (foreign) name = name.replace(/\s*[（(][^）)]*[）)]/g, "");
      return name.replace(/(.{2,3})门(内|外)大街$/, function (m, a, b) { return a.charAt(0) + b + "大街"; }).replace(/^(.{2,4}路).{2,}段$/, "$1");
    }
    /* on a sign this small the kind of street says nothing: the name itself is what one knows the place by. Only a number or a
       single letter keeps it (42 ST and 5 AV are two things) */
    name = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2019'-]/g, " ").toUpperCase();
    name = name.replace(/\u00df/g, "SS").replace(/\b(DE|DU|DES|LA|LE|LES|[LD](?= )|OF|THE|DEL|DELLA|DI|DA|DO)\b/g, " ").replace(/[^A-Z0-9 -]/g, "").replace(/(\d)(TH|ST|ND|RD)\b/g, "$1");
    var words = name.split(/\s+/).filter(Boolean), core = words.filter(function (w, i) { return !KIND[w] && !(SIDE[w] && words.length > 1) || w === "ST" && i < words.length - 1; });
    if (!core.length) core = words.slice(0, 1);
    if (core.length === 1 && /^(\d+[A-Z]?|[A-Z])$/.test(core[0])) { var kind = words.filter(function (w) { return KIND[w]; })[0]; return kind ? words.indexOf(kind) < words.indexOf(core[0]) ? KIND[kind] + " " + core[0] : core[0] + " " + KIND[kind] : core[0]; }
    return core.join(" ").replace(/\b(SAINT|SAINTE)\b/g, "ST");
  }
  var KIND = {}, SIDE = { NORTH: 1, SOUTH: 1, EAST: 1, WEST: 1, N: 1, S: 1, E: 1, W: 1, NE: 1, NW: 1, SE: 1, SW: 1, UPPER: 1, LOWER: 1 };
  ("STREET ST,AVENUE AV,AVE AV,BOULEVARD BD,BLVD BD,ROAD RD,RD RD,DRIVE DR,DR DR,LANE LN,LN LN,COURT CT,CT CT,PLACE PL,PL PL,SQUARE SQ,SQ SQ,TERRACE TER,PARKWAY PKY,PKWY PKY,HIGHWAY HWY,HWY HWY,TURNPIKE TPK,EXPRESSWAY EXP," +
    "FREEWAY FWY,WAY WAY,ROUTE RT,STATE RT,INTERSTATE I,CIRCLE CIR,ALLEY ALY,CRESCENT CR,CLOSE CL,GARDENS GDN,ROW ROW,WALK WLK,ST ST," +
    "RUE R,QUAI Q,PONT PT,ALLEE AL,PASSAGE PAS,COURS CRS,VOIE V,CHEMIN CH,VIA V,VIALE V,CORSO C,PIAZZA P,PIAZZALE P,LUNGOTEVERE L,CALLE C,AVENIDA AV,PASEO P,PLAZA P,CARRER C,CAMINO C,RUA R,PRACA P,STRASSE STR,PLATZ PL,ALLE AL,STRAAT STR,LAAN LN,GRACHT GR,PLEIN PL")
    .split(",").forEach(function (p) { p = p.split(" "); KIND[p[0]] = p[1]; });
  function native(name) { return /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(name); }      /* Chinese, Japanese kana and kanji */
  /* scripts the 8-dot letters have no glyphs for: Greek, Cyrillic, Hebrew, Arabic, Indic, Thai, Hangul. Only kept (as they stand,
     for the browser's own font to draw) when the page asks for them with o.foreign, which is the system-font experiment */
  function foreign(name) { return /[\u0370-\u03ff\u0400-\u052f\u0590-\u06ff\u0900-\u0dff\u0e00-\u0e7f\uac00-\ud7af]/.test(name); }
  /* the word for "street" and its kin, which a small sign can do without, in the scripts above */
  var FOREIGN_WORDS = {};
  ("شارع,طريق,كوبري,كوبرى,ميدان,улица,ул,проспект,переулок,набережная,площадь,бульвар,проезд,шоссе,аллея,ถนน,ซอย,สะพาน,שדרות,רחוב,דרך,כביש,סמטה,οδός,λεωφόρος,πλατεία").split(",").forEach(function (w) { FOREIGN_WORDS[w] = 1; });
  /* a foreign name, made as short as the Latin ones: without the word for the kind of street, then its last two words, then its last */
  function foreignShort(name, room) {
    name = name.replace(/\s*[（(][^）)]*[）)]/g, "").replace(/\s+[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*(\s+[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f0-9.'’\-–—]*)*$/, "").trim();
    var words = name.split(/\s+/).filter(Boolean), core = words.filter(function (w) { return !FOREIGN_WORDS[w.toLowerCase()]; });
    if (!core.length) core = words.slice(0, 1);
    var tries = [core.join(" "), core.slice(-2).join(" "), core[core.length - 1]], most = room || 56;
    for (var i = 0; i < tries.length; i++) if (tries[i] && tries[i].length * 8 <= most + 2) return tries[i];
    return tries[tries.length - 1] || null;
  }
  /* -> the characters to write it with, or null; `letters` gets the dots of each */
  function spell(name, letters, room) {
    if (keepForeign && foreign(name)) return foreignShort(name, room);
    name = short(name); if (!name) return null;
    if (native(name)) {
      var ok = Array.from(name).every(function (c) { var h = letter(c); if (h) letters[c] = h; return h; });
      return ok ? name : null;
    }
    /* four dots a letter: the whole name, or its last word with what kind of street it is, or the last word */
    var words = name.split(" "), last = words[words.length - 1];
    var long = words.slice().sort(function (p, q) { return q.length - p.length; })[0], most = room || 56;
    [name, words.slice(-2).join(" "), last.length > 2 ? last : long, long, long.slice(0, Math.max(4, Math.floor(most / 8) * 2 - 1)) + "."].some(function (w) { name = w; return w.length * 4 <= most; });
    /* each letter by itself, four dots on from the last; and once more lying on its side, for a road that runs down the map */
    var out = "";
    for (var i = 0; i < name.length; i++) {
      var t = TINY[name[i]], key = 0xE000 + ALL.indexOf(name[i]), up = "00", low = ""; if (!t) return null;
      for (var k = 0; k < 5; k++) up += (256 + (+t[k] << 5)).toString(16).slice(1);
      for (var c = 2; c >= 0; c--) { var row = 0; for (k = 0; k < 5; k++) if (+t[k] >> c & 1) row |= 4 << k; low += (256 + row).toString(16).slice(1); }
      letters[String.fromCharCode(key)] = up + "0000"; letters[String.fromCharCode(key + 64)] = low + "0000000000"; out += String.fromCharCode(key);
    }
    return out;
  }
  var ALL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. ";
  function latin(text) { return text.charCodeAt(0) >= 0xE000; }
  function lying(text) { return Array.from(text).map(function (c) { return String.fromCharCode(c.charCodeAt(0) + 64); }).join(""); }

  function dress(g, o, land, marks, world) {
    var n = g.nodes, notes = [], letters = {}; keepForeign = !!o.foreign;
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
      var size = MARK.size(m.what), best = null, d = most * most, f = -1, near = 1e9, x, y, q; if (!size) return false;
      for (y = 0; y < H; y += 2) for (x = 0; x < W; x += 2) { q = land.back(x, y); var e = (q[0] - m.at[0]) * (q[0] - m.at[0]) + (q[1] - m.at[1]) * (q[1] - m.at[1]); if (e < near) { near = e; f = y * W + x; } }
      /* what stands a little way off, over the water, or just off the picture, is still in the view: at its edge */
      var away = near > 30; if (f < 0 || away && !(m.famous && near < 90 * 90 && land.face[f] < 0)) return null;
      if (away) { if (!island) return false; most = 60; }
      var tx = f % W, ty = (f - tx) / W, block = land.face[f];
      for (y = Math.max(1, ty - 50); y < ty + 50; y++) for (x = Math.max(0, tx - 50); x < tx + 50; x++) {
        var cx = x + (size[0] >> 1), cy = y + (size[1] >> 1), e2 = (cx - tx) * (cx - tx) + (cy - ty) * (cy - ty);
        if (e2 < d && cx < W && cy < H && (land.face[cy * W + cx] === block || island) && free(island ? roads : used, x, y, size[0], size[1])) { d = e2; best = [x, y]; }
      }
      if (!best) return false;
      take(best[0] - 1, best[1] - 1, size[0] + 2, size[1] + 2); put.push({ art: m.what, name: m.name, x: best[0], y: best[1], famous: !!m.famous }); return true;
    }
    var lost = []; marks.filter(function (m) { return m.famous; }).forEach(function (m) { if (stand(m, 30) === false && !stand(m, 34, true)) lost.push(m.name); });
    function clear(e) { var q = shopAt(e); return !put.some(function (p) { var s = MARK.size(p.art); return q[0] < p.x + s[0] && p.x < q[0] + q[2] && q[1] < p.y + s[1] && p.y < q[1] + q[3]; }); }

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

    /* the names, each once, where they fit: along one road, or along two that carry the same one */
    var signs = [], words = [], said = {}, missing = {}, written = [];
    function run(e) {
      var best = [e.a, e.b], u = unit(n[e.a], n[e.b]);
      g.edges.forEach(function (x) { if (x === e || x.name !== e.name) return; [[e.b, e.a, 1], [e.a, e.b, -1]].forEach(function (k) { var to = x.a === k[0] ? x.b : x.b === k[0] ? x.a : -1; if (to < 0) return; var v = unit(n[k[0]], n[to]); if ((u[0] * v[0] + u[1] * v[1]) * k[2] > 0.95) best = [k[1], k[0], to]; }); });
      return best;
    }
    g.edges.slice().sort(function (p, q) { return q.rank - p.rank || dist(n[q.a], n[q.b]) - dist(n[p.a], n[p.b]); }).forEach(function (e) {
      if (!e.name || said[e.name]) return;
      var own = {}, way = [e.a, e.b], lean = unit(n[e.a], n[e.b]), most = Math.max(Math.abs(lean[0]), Math.abs(lean[1])), text = spell(e.name, own, dist(n[e.a], n[e.b]) * most - 2);
      if (!text) { missing[e.name] = 1; return; }
      var small = latin(text), room = dist(n[e.a], n[e.b]); if (text.length * 8 > room + 2 && !small || small && /\.$/.test(short(e.name))) { way = run(e); room = dist(n[way[0]], n[way[way.length - 1]]); }
      if (small && way.length < 3) { var two = run(e); if (two.length > 2) { var more = {}, longer = spell(e.name, more, dist(n[two[0]], n[two[2]]) * most - 2); if (longer && longer.length > text.length) { way = two; text = longer; own = more; room = dist(n[two[0]], n[two[2]]); } } }
      if (!small && text.length * 8 > room + 2) { missing[e.name] = 1; return; }
      var pa = n[way[0]], pb = n[way[way.length - 1]], len = dist(pa, pb), ctr = way.length > 2 ? n[way[1]] : [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2], at = [], u = unit(pa, pb), step;
      if (small) { var flatly = Math.abs(u[0]) >= Math.abs(u[1]); step = flatly ? [4, 4 * u[1] / u[0]] : [4 * u[0] / u[1], 4]; }
      else { var f = Math.max(8, Math.min(10, (len - 10) / text.length)); step = [u[0] * f, u[1] * f]; }
      for (var c = 0; c < text.length; c++) { var i = c - (text.length - 1) / 2; at.push([ctr[0] + step[0] * i, ctr[1] + step[1] * i, small ? 3 : 4]); }
      /* two names on one spot are none: the higher road's stays */
      if (at.some(function (p) { return written.some(function (q) { return Math.abs(p[0] - q[0]) < p[2] + q[2] && Math.abs(p[1] - q[1]) < p[2] + q[2]; }); })) { missing[e.name] = 1; return; }
      written = written.concat(at); said[e.name] = 1; for (var k in own) letters[k] = own[k];
      if (small) words.push([flatly ? text : lying(text), Math.round(ctr[0] + (flatly ? 2 : 0)), Math.round(ctr[1] + (flatly ? 0 : 2)), step[0], step[1], e.ave || e.walk ? 1 : 0]); else signs.push([text, way]);
    });
    /* the names on the water, along or down, where nothing covers it */
    var waters = [], rivers = {};
    world.lines.forEach(function (l) { if (l.name) rivers[l.name] = (rivers[l.name] || []).concat(evenly(l.points, 3)); }); world.lakes.forEach(function (l) { rivers[l.name] = rivers[l.name] || [l.at]; });
    function away(name, q) { var d = 1e9, r = rivers[name]; for (var i = 0; i < r.length; i++) { var x = r[i][0] - q[0], y = r[i][1] - q[1]; d = Math.min(d, x * x + y * y); } return Math.sqrt(d); }
    function near(name, q) { var b = { d: 1e9 }; rivers[name].forEach(function (p) { var d = dist(p, q); if (d < b.d) b = { d: d, at: p }; }); return b; }
    /* the longest river first, and each name only where no other river is nearer */
    var all = Object.keys(rivers).sort(function (a, b) { return lengthOf(rivers[b].filter(seenAt)) - lengthOf(rivers[a].filter(seenAt)); });
    function seenAt(p) { return p[0] > 0 && p[1] > 0 && p[0] < W && p[1] < H; }
    all.forEach(function (name) {
      var own = {}, text = spell(name, own), best = null, top = 60; if (!text || waters.length > 2) return;
      (latin(text) ? [[4, 0], [0, 4]] : [[8, 0], [1, 9]]).forEach(function (step) {
        var l = text.length, w = step[0] * (l - 1) + 9, h = step[1] * (l - 1) + 9;
        for (var y = 4; y + h < H; y += 2) for (var x = 1; x + w < W; x += 2) {
          var dry = 0; for (var i = 0; i < l && dry < 7 * l; i++) for (var v = 0; v < 8; v += 2) for (var u = 0; u < 8; u += 2) { var k = (y + i * step[1] + v) * W + x + i * step[0] + u; if (!land.wet[k]) dry += 2; if (roads[k]) dry += 9; }
          if (dry >= l * 6) continue;
          var q = land.back(Math.round(x + w / 2), Math.round(y + h / 2)), d = away(name, q);
          /* along its own water from the first letter to the last: where it ends in a bigger one it only comes near */
          var one = near(name, land.back(Math.min(W - 1, x + 4), y + 4)), end = near(name, land.back(Math.min(W - 1, x + w - 4), Math.min(H - 1, y + h - 4)));
          if (Math.max(one.d, end.d) > 11 || rivers[name].length > 1 && dist(one.at, end.at) < 9) continue;
          var heart = land.back(Math.min(W - 1, Math.round(x + w / 2)), Math.min(H - 1, Math.round(y + h / 2))); if (all.slice(0, all.indexOf(name)).some(function (o) { return away(o, one.at) < 14 || away(o, end.at) < 14 || away(o, heart) < 14; })) continue;
          if (d + dry < top && all.every(function (o) { return o === name || away(o, q) >= d; })) { top = d + dry; best = latin(text) ? [step[0] ? text : lying(text), x + w / 2 + (step[0] ? 1 : -1), y + h / 2 + (step[0] ? -1 : 1), step[0], step[1]] : [text, x + w / 2 - 1, y + h / 2 - 1, step[0], step[1]]; }
        }
      });
      if (best) { waters.push(best); for (var k in own) letters[k] = own[k]; take(Math.round(best[1] - best[3] * text.length / 2) - 5, Math.round(best[2] - best[4] * text.length / 2) - 5, best[3] * text.length + 10, best[4] * text.length + 10); }
    });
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
      w: W, h: H, name: "gen", place: o.place || ["这里", "Here", "", ""], rivers: [], waters: waters, words: words, nodes: n,
      roads: g.edges.map(function (e) { var r = { a: e.a, b: e.b }; if (e.ave) r.ave = 1; else if (e.walk) r.walk = r.path = 1; else if (e.wide) r.wide = 1; else if (e.lane) r.path = 1; var d = deck(e); if (d) r.deck = d; return r; }),
      shops: shops.map(function (e) { return [e.a, e.b]; }), avenues: avenues.map(function (w) { return { nodes: w.nodes }; }), signs: signs,
      start: { from: start.nodes[0], to: start.nodes[1], at: 4, shop: [start.edges[1].a, start.edges[1].b], home: [start.edges[2].a, start.edges[2].b] },
      look: o.look || "new", letters: letters, marks: put, wet: some ? bits(land.wet) : "", green: land.green.some(Boolean) ? bits(land.green) : ""
    };
    ["rival", "rival2", "rival3"].forEach(function (k, i) { map[k] = { from: far[i].a, to: far[i].b }; });
    return { map: map, notes: notes, missing: Object.keys(missing).filter(function (k) { return !said[k]; }), lost: lost, roads: open };
  }

  /* the world in the frame of the map, for one size of it */
  function frame(world, half, off) {
    var s = (BOX.x1 - BOX.x0) / 2 / half, mx = (BOX.x0 + BOX.x1) / 2 - off[0] * s, my = (BOX.y0 + BOX.y1) / 2 - off[1] * s;
    function to(p) { return [mx + p[0] * s, my + p[1] * s]; }
    function area(l) { return l.map(function (a) { return { rings: a.rings.map(function (r) { return r.map(to); }) }; }); }
    var f = { lines: world.lines.map(function (l) { return { name: l.name, points: l.points.map(to) }; }), water: area(world.water), green: area(world.green), lakes: world.lakes.map(function (l) { return { name: l.name, at: to(l.at) }; }), marks: world.marks.map(function (m) { return { what: m.what, name: m.name, famous: m.famous, at: to(m.at) }; }) };
    f.sheets = under.paint(f, W, H);
    return f;
  }

  function once(lines, chosen, half, apart, reach, world) {
    var wet = world.sheets.wet, picked = chosen.map(function (s) { var c = {}; for (var k in s) c[k] = s[k]; c.points = s.points.slice(); return c; });
    var seen = { lines: lines, picked: picked.map(function (s) { return { points: s.points.slice(), rank: s.rank }; }) };
    var g = tidy(meet(picked, reach, wet)), dropped = [], bad, real;
    if (g.edges.length < 6) return null;
    seen.graph = { nodes: g.nodes.map(function (p) { return p.slice(); }), edges: g.edges.map(function (e) { return [e.a, e.b]; }) };
    for (var round = 0; round < 25; round++) {
      real = g.nodes.map(function (p) { return p.slice(); });
      pull(g, shore(g, wet), world.marks); bad = faults(g);
      if (!bad.length) break;
      dropped.push(bad[0].why); g.nodes = real;
      g.edges.splice(g.edges.indexOf(bad[0].edge), 1); tidy(g);
      if (g.edges.length < 6) return null;
    }
    if (bad.length) return null;
    /* the hand-drawn maps have 20 to 30 corners and 31 to 45 roads */
    var nn = g.nodes.length, ne = g.edges.length, bridges = g.edges.filter(function (e) { return e.bridge; }).length, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    real.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var known = world.marks.filter(function (m) { return m.famous && m.at[0] > x0 - 8 && m.at[0] < x1 + 8 && m.at[1] > y0 - 8 && m.at[1] < y1 + 8; }).length;
    var score = -Math.max(0, 22 - nn) - Math.max(0, nn - 25) * 0.9 - Math.max(0, 36 - ne) * 0.6 - dropped.length * 0.4 - (reach > 14 ? 1 : 0);
    /* what a place is known for should be on its map: its river with a bridge or more, its buildings */
    score += Math.min(4, bridges) * 0.8 + (bridges > 1 ? 2 : 0) + Math.min(3, known) * 1.5;
    return { g: g, real: real, world: world, seen: seen, half: half, apart: apart, reach: reach, dropped: dropped, bridges: bridges, score: score };
  }
  function finish(m, o) {
    var g = m.g, land = under(m.real, g.nodes, g.edges, m.world.sheets, W, H), out = dress(g, o, land, m.world.marks, m.world); if (!out) return null;
    /* and no wide empty land: on most of the hand-drawn ones no spot is far from a road. Water and grass are not empty */
    var bare = 0;
    for (var by = 30; by < 170; by += 9) for (var bx = 12; bx < 152; bx += 9) { var i = by * W + bx; if (!land.wet[i] && !g.edges.some(function (e) { return nearest([g.nodes[e.a], g.nodes[e.b]], [bx, by]).d < 20; })) bare += land.green[i] ? 0.4 : 1; }
    /* no block so small that nothing stands in it, and no street that points where it does not */
    var room = {}, small = 0, skew = 0;
    for (var i = 0; i < W * H; i++) if (land.face[i] >= 0) room[land.face[i]] = (room[land.face[i]] || 0) + (out.roads[i] && !land.wet[i] ? 0 : 1);
    Object.keys(room).forEach(function (k) { if (room[k] < 300) small += 1 - room[k] / 300; });
    g.edges.forEach(function (e) { skew += Math.acos(Math.max(-1, Math.min(1, dot(unit(m.real[e.a], m.real[e.b]), unit(g.nodes[e.a], g.nodes[e.b]))))); }); skew /= g.edges.length;
    m.small = small; m.skew = skew;
    m.map = out.map; m.notes = out.notes; m.missing = out.missing; m.lost = out.lost; m.bare = Math.round(bare);
    m.score += -small * 0.9 - skew * 9 - Math.max(0, bare - 2) * 0.15 - (out.map.avenues.length < 2 ? 5 : 0) - out.notes.length * 2 + Math.min(8, out.map.signs.length + out.map.words.length) * 0.2 - out.lost.length * 2;
    return m;
  }
  return function (world, o) {
    if (Array.isArray(world)) world = { streets: world };
    world = { streets: world.streets, lines: world.lines || [], water: world.water || [], green: world.green || [], lakes: world.lakes || [], marks: world.marks || [] };
    o = o || {}; var list = [], tried = [], best = null, turns = {};
    /* each size of the area has its own main streets, and so its own turn */
    function facing(half) {
      var angle = o.north ? 0 : crooked(world.streets, half), key = Math.round(angle * 1000);
      return turns[key] = turns[key] || { angle: angle, world: spun(world, angle) };
    }
    function fits(half) { var a = Math.abs(facing(half).angle); return !o.reach || half * (Math.cos(a) + Math.sin(a)) <= o.reach * 1.06; }
    (o.half ? [o.half] : (o.halves || [450, 600, 800, 1000, 1250, 1600]).filter(fits)).forEach(function (half) { look(half, [0, 0], o.apart ? [o.apart] : [17, 21, 25]); });
    /* the ground is worked out only for those that may win */
    function judge(from, most) { list.slice(from).sort(function (p, q) { return q.score - p.score; }).slice(0, most).forEach(function (m) { m = finish(m, o); if (m) tried.push(m); if (m && (!best || m.score > best.score)) best = m; }); }
    judge(0, 10);
    /* a photographer steps aside before the picture is taken: the best few again, with the middle moved a little */
    var from = list.length;
    tried.slice().sort(function (p, q) { return q.score - p.score; }).slice(0, 2).forEach(function (m) {
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, d = m.half * 0.2; look(m.half, [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)], [m.apart]); }
    });
    judge(from, 12);
    function look(half, off, aparts) {
      var w = facing(half), f = frame(w.world, half, off), lines = cut(w.world.streets, half, off), joined = join(lines);
      aparts.forEach(function (apart) {
        /* the second time a street may run on further than it does, to the next one: more roads, a little less true */
        var chosen = lanes(pick(joined, apart, f.sheets.wet), lines, apart);
        [14, 28].forEach(function (reach) { var m = once(lines, chosen, half, apart, reach, f); if (m) { m.off = off; m.angle = w.angle; if (off[0] || off[1]) m.score -= 0.3; list.push(m); } });
      });
    }
    /* the last word is a rider's: o.ride(map) -> [orders of a wide-awake one, orders of the rival] */
    if (o.ride) {
      tried.sort(function (p, q) { return q.score - p.score; }).slice(0, 4).forEach(function (m) { var r = o.ride(m.map); m.ride = r; m.score -= Math.max(0, 15 - (r[0] - r[1])) * 0.25; });
      best = tried.filter(function (m) { return m.ride; }).sort(function (p, q) { return q.score - p.score; })[0] || best;
    }
    if (best) best.tried = tried;
    return best;
  };
})();
if (typeof module === "object") module.exports = generateMap;
