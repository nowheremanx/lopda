/*
 * lo-streets.js: a real street plan in, a map one can ride round out. MIT License.
 * For apps that use PAD.streets.pick() (SPEC.md 6.14): the plan holds thousands of pieces of street in metres; a game wants two
 * dozen crossings on one small screen, blocks with room between them, streets a thumb can tell apart, and still the place itself.
 * Guide and options: sdk/LO-STREETS.md. The app keeps an empty data-lo-streets block, filled by tools/bundle-app.mjs. It draws nothing and asks for nothing: numbers in, numbers out, the same map every time.
 *
 * What it does, in steps:
 *   0. turn   the place, until its main streets run along and up the screen
 *   1. join   the pieces of the data into long streets
 *   2. pick   the big ones first, and no street close beside one already picked: that drops small streets, the other
 *             carriageway and the side roads in one go
 *   3. meet   find where they cross, and keep only what can be ridden round: no dead ends
 *   4. pull   pull the blocks apart until something fits in between, keeping the lean of every street
 *   5. ground carry the rivers, parks and landmarks along with the streets they lie between
 *   6. dress  the app's part: what stands where. LoStreets writes the names of the streets and of the water for it
 * It tries several sizes of the area, and moves the middle a little, and keeps the best map by a score.
 *
 *   var job = LoStreets.start(plan, options);      // nothing is worked out yet
 *   while (!job.step()) { draw(job.part); }        // a step at a time, up to about 70 ms each: part goes from 0 to 1
 *   job.best                                       // null, or {map, graph, half, angle, bridges, score, ...}
 */
var LoStreets = (function () {
  "use strict";
  var VERSION = "0.1.0";

  var W = 160, H = 180, BOX = { x0: 8, y0: 25, x1: 152, y1: 170 }, sizeOf = null, FONT = {};      /* of the map being made: step() sets them */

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
    if (known.length) faces(first, g.edges).blocks.forEach(function (ring) {
      var shape = ring.map(function (i) { return first[i]; });
      known.forEach(function (m) {
        if (!within(shape, m.at[0], m.at[1])) return; var size = sizeOf(m.what); if (!size) return;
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

  /* what is still wrong with it, the roads to blame first */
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

  /* ---- 5. ground: which block of the street graph a pixel lies in, where that pixel is in the real world, and so what is there:
     water, grass, a landmark. The streets were pulled out of their real places, so everything between them has to go with them.
     Inside a block the way back is by mean value coordinates (Floater 2003), which run on without a break from one block to the
     next: a river that crosses three real streets crosses the same three here, and those are the bridges.
     landUnder(real, now, edges, sheets, W, H) -> { back(x, y) -> [x, y] in the frame of `real`, face: Int16Array, wet, green: Uint8Array } ---- */
  var DOTS = 2, RIM = 24;                                          // the world as a picture: two dots to a pixel, and this much round the frame

  /* polygons and lines in the frame of the map as a bitmap */
  function paint(world, W, H) {
    var w = (W + 2 * RIM) * DOTS, h = (H + 2 * RIM) * DOTS;
    function sheet() { return new Uint8Array(w * h); }
    function fill(px, rings) {
      var low = 1e9, high = -1e9; rings.forEach(function (r) { r.forEach(function (p) { low = Math.min(low, p[1]); high = Math.max(high, p[1]); }); });
      for (var y = Math.max(0, Math.floor((low + RIM) * DOTS)); y < Math.min(h, Math.ceil((high + RIM) * DOTS)); y++) {
        var v = (y + 0.5) / DOTS - RIM, cuts = [];
        rings.forEach(function (r) { for (var i = 0; i < r.length; i++) { var a = r[i], b = r[(i + 1) % r.length]; if (a[1] <= v !== b[1] <= v) cuts.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } });
        cuts.sort(function (p, q) { return p - q; });
        for (var i = 0; i + 1 < cuts.length; i += 2) for (var x = Math.max(0, Math.round((cuts[i] + RIM) * DOTS)); x < Math.min(w, Math.round((cuts[i + 1] + RIM) * DOTS)); x++) px[y * w + x] = 1;
      }
    }
    function stroke(px, p, half) {
      for (var i = 1; i < p.length; i++) {
        var n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * DOTS) + 1;
        for (var k = 0; k <= n; k++) {
          var cx = (p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n + RIM) * DOTS, cy = (p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n + RIM) * DOTS, r = half * DOTS;
          for (var y = Math.floor(cy - r); y <= cy + r; y++) for (var x = Math.floor(cx - r); x <= cx + r; x++) if (x >= 0 && y >= 0 && x < w && y < h && (x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy) <= r * r) px[y * w + x] = 1;
        }
      }
    }
    var wet = sheet(), run = sheet(), green = sheet();
    world.green.forEach(function (g) { fill(green, g.rings); });
    world.water.forEach(function (g) { fill(wet, g.rings); });
    world.lines.forEach(function (l) { stroke(wet, l.points, 0.6); stroke(run, l.points, 0.6); });
    function ask(px) { return function (x, y) { var i = Math.floor((x + RIM) * DOTS), j = Math.floor((y + RIM) * DOTS); return i >= 0 && j >= 0 && i < w && j < h ? px[j * w + i] : 0; }; }
    return { wet: ask(wet), run: ask(run), green: ask(green) };
  }

  /* the blocks between the streets, each as the ring of its corners */
  function faces(now, edges) {
    var out = now.map(function () { return []; }), done = {}, list = [];
    edges.forEach(function (e) { out[e.a].push(e.b); out[e.b].push(e.a); });
    out.forEach(function (o, i) { o.sort(function (p, q) { return Math.atan2(now[p][1] - now[i][1], now[p][0] - now[i][0]) - Math.atan2(now[q][1] - now[i][1], now[q][0] - now[i][0]); }); });
    edges.forEach(function (e) {
      [[e.a, e.b], [e.b, e.a]].forEach(function (h) {
        var a = h[0], b = h[1], ring = [];
        while (!done[a + ">" + b]) { done[a + ">" + b] = 1; ring.push(a); var o = out[b], c = o[(o.indexOf(a) + 1) % o.length]; a = b; b = c; }
        if (ring.length) list.push(ring);
      });
    });
    function area(r) { var s = 0; r.forEach(function (p, i) { var q = r[(i + 1) % r.length]; s += now[p][0] * now[q][1] - now[q][0] * now[p][1]; }); return s / 2; }
    /* the outside is the one ring that runs the other way round, and round everything */
    list.sort(function (p, q) { return Math.abs(area(q)) - Math.abs(area(p)); });
    var sign = area(list[0]) > 0;
    return { round: list[0], blocks: list.slice(1).filter(function (r) { return r.length > 2 && area(r) > 0 !== sign; }) };
  }
  function within(ring, x, y) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; }

  function mean(ring, to, x, y) {
    var n = ring.length, r = [], w = 0, ox = 0, oy = 0, half = [], i;
    for (i = 0; i < n; i++) { r.push([ring[i][0] - x, ring[i][1] - y, 0]); r[i][2] = Math.sqrt(r[i][0] * r[i][0] + r[i][1] * r[i][1]); if (r[i][2] < 1e-6) return to[i]; }
    for (i = 0; i < n; i++) {
      var a = r[i], b = r[(i + 1) % n], cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1];
      if (Math.abs(cross) < 1e-6 && dot <= 0) { var t = a[2] / (a[2] + b[2]), p = to[i], q = to[(i + 1) % n]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
      half.push(cross ? (a[2] * b[2] - dot) / cross : 0);     // the tangent of half the angle between them
    }
    for (i = 0; i < n; i++) { var k = (half[(i + n - 1) % n] + half[i]) / r[i][2]; w += k; ox += to[i][0] * k; oy += to[i][1] * k; }
    return [ox / w, oy / w];
  }

  function landUnder(real, now, edges, sheets, W, H) {
    var F = faces(now, edges), face = new Int16Array(W * H).fill(-1), wet = new Uint8Array(W * H), green = new Uint8Array(W * H), bx = new Float32Array(W * H), by = new Float32Array(W * H);
    function at(list) { return function (r) { return r.map(function (i) { return list[i]; }); }; }
    var here = F.blocks.map(at(now)), there = F.blocks.map(at(real)), round = F.round, x, y;
    /* outside: as far from the nearest street as it is really, by the scale of the whole */
    function spread(l, k) { var a = 1e9, b = -1e9; l.forEach(function (p) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); }); return b - a || 1; }
    var sx = spread(real, 0) / spread(now, 0), sy = spread(real, 1) / spread(now, 1);
    function outside(x, y) {
      var best = 1e9, out = null;
      for (var i = 0; i < round.length; i++) {
        var a = round[i], b = round[(i + 1) % round.length], p = now[a], q = now[b], dx = q[0] - p[0], dy = q[1] - p[1];
        var t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), ex = x - p[0] - dx * t, ey = y - p[1] - dy * t, d = ex * ex + ey * ey;
        if (d < best) { best = d; out = [real[a][0] + (real[b][0] - real[a][0]) * t + ex * sx, real[a][1] + (real[b][1] - real[a][1]) * t + ey * sy]; }
      }
      return out;
    }
    here.forEach(function (ring, f) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; ring.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      for (var y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, y1); y++) for (var x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, x1); x++) if (within(ring, x + 0.5, y + 0.5)) face[y * W + x] = f;
    });
    var thin = [];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x, f = face[i], p = f >= 0 ? mean(here[f], there[f], x + 0.5, y + 0.5) : outside(x + 0.5, y + 0.5);
      bx[i] = p[0]; by[i] = p[1]; if (sheets.wet(p[0], p[1])) wet[i] = 1; if (sheets.green(p[0], p[1])) green[i] = 1; if (sheets.run(p[0], p[1])) thin.push(i);
    }
    /* a river is never thinner than one can see */
    thin.forEach(function (i) { var cx = i % W, cy = (i - cx) / W; for (var v = -4; v <= 4; v++) for (var u = -4; u <= 4; u++) if (u * u + v * v <= 18 && cx + u >= 0 && cx + u < W && cy + v >= 0 && cy + v < H) wet[(cy + v) * W + cx + u] = 1; });
    return { back: function (x, y) { var i = y * W + x; return [bx[i], by[i]]; }, face: face, wet: wet, green: green, W: W, H: H };
  }

  /* a name in letters the game can write, eight dots each: Chinese as it stands, Latin in a small hand, two letters to a square */
  var TINY = { A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247",
    0: "75557", 1: "26227", 2: "61247", 3: "61216", 4: "55711", 5: "74616", 6: "34757", 7: "71222", 8: "75757", 9: "75716", "-": "00700", ".": "00002", " ": "00000" };
  function short(name) {
    if (/[\u4e00-\u9fff]/.test(name)) return name.replace(/(.{2,3})门(内|外)大街$/, function (m, a, b) { return a.charAt(0) + b + "大街"; }).replace(/^(.{2,4}路).{2,}段$/, "$1");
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
  /* -> the characters to write it with, or null; `letters` gets the dots of each */
  function spell(name, letters, room) {
    name = short(name); if (!name) return null;
    if (/[\u4e00-\u9fff]/.test(name)) {
      var ok = Array.from(name).every(function (c) { var h = FONT[c]; if (h) letters[c] = h; return h; });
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
  function lying(text) { return Array.from(text).map(function (c) { return String.fromCharCode(c.charCodeAt(0) + 64); }).join(""); }  /* The names of the streets, for a map whose edges have a `name`, a `rank` and, if the app says so, `ave` or `walk` (a name on
     those stands on a plate). -> { signs: [[text, corners it is written between]], words: [[text, x, y, dx, dy, plate]] (Latin
     letters, each four dots on from the last), letters: the dots of every character used, first: the texts, biggest street
     first, missing: the names that fit nowhere } */
  function streetNames(g) {
    var letters = {};
    /* the names, each once, where they fit: along one road, or along two that carry the same one */
    var n = g.nodes, signs = [], words = [], said = {}, missing = {}, written = [], first = [];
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
      written = written.concat(at); said[e.name] = 1; first.push(text); for (var k in own) letters[k] = own[k];
      if (small) words.push([flatly ? text : lying(text), Math.round(ctr[0] + (flatly ? 2 : 0)), Math.round(ctr[1] + (flatly ? 0 : 2)), step[0], step[1], e.ave || e.walk ? 1 : 0]); else signs.push([text, way]);
    });
    return { signs: signs, words: words, letters: letters, first: first, missing: Object.keys(missing).filter(function (k) { return !said[k]; }) };
  }
  /* The names on the water, along or down, where nothing covers it: [[text, x, y, dx, dy]]. `roads`: one byte a pixel, 1 where no
     letter may stand; take(x, y, w, h) hears of the room each one uses; the dots go into `letters` */
  function waterNames(land, world, roads, take, letters) {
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
    return waters;
  }

  /* the world in the frame of the map, for one size of it */
  function frame(world, half, off) {
    var s = (BOX.x1 - BOX.x0) / 2 / half, mx = (BOX.x0 + BOX.x1) / 2 - off[0] * s, my = (BOX.y0 + BOX.y1) / 2 - off[1] * s;
    function to(p) { return [mx + p[0] * s, my + p[1] * s]; }
    function area(l) { return l.map(function (a) { return { rings: a.rings.map(function (r) { return r.map(to); }) }; }); }
    var f = { lines: world.lines.map(function (l) { return { name: l.name, points: l.points.map(to) }; }), water: area(world.water), green: area(world.green), lakes: world.lakes.map(function (l) { return { name: l.name, at: to(l.at) }; }), marks: world.marks.map(function (m) { return { what: m.what, name: m.name, famous: m.famous, at: to(m.at) }; }) };
    f.sheets = paint(f, W, H);
    return f;
  }

  /* one try: the streets that were chosen meet, and are pulled apart until nothing is wrong with them. A round takes some 40 ms,
     and a hard place wants many, so each round is a step of its own */
  function begin(chosen, half, apart, reach, world) {
    var picked = chosen.map(function (s) { var c = {}; for (var k in s) c[k] = s[k]; c.points = s.points.slice(); return c; });
    var g = tidy(meet(picked, reach, world.sheets.wet));
    return g.edges.length < 6 ? null : { g: g, real: null, world: world, half: half, apart: apart, reach: reach, dropped: [], bridges: 0, score: 0, rounds: 0 };
  }
  /* -> "more", "no" or "yes" */
  function round(m, o) {
    var g = m.g, world = m.world, real = m.real = g.nodes.map(function (p) { return p.slice(); });
    pull(g, shore(g, world.sheets.wet), world.marks); var bad = faults(g);
    if (bad.length) {
      m.dropped.push(bad[0].why); g.nodes = real;
      g.edges.splice(g.edges.indexOf(bad[0].edge), 1); tidy(g);
      return g.edges.length < 6 || ++m.rounds > 24 ? "no" : "more";
    }
    /* as many corners and roads as the app asks for */
    var nn = g.nodes.length, ne = g.edges.length, bridges = m.bridges = g.edges.filter(function (e) { return e.bridge; }).length, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    real.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var known = world.marks.filter(function (m) { return m.famous && m.at[0] > x0 - 8 && m.at[0] < x1 + 8 && m.at[1] > y0 - 8 && m.at[1] < y1 + 8; }).length;
    var score = -Math.max(0, o.corners[0] - nn) - Math.max(0, nn - o.corners[1]) * 0.9 - Math.max(0, o.roads - ne) * 0.6 - m.dropped.length * 0.4 - (m.reach > 14 ? 1 : 0);
    /* what a place is known for should be on its map: its river with a bridge or more, its buildings */
    score += Math.min(4, bridges) * 0.8 + (bridges > 1 ? 2 : 0) + Math.min(3, known) * 1.5;
    m.score = score; return "yes";
  }
  function finish(m, o) {
    var g = m.g, land = landUnder(m.real, g.nodes, g.edges, m.world.sheets, W, H);
    var out = o.dress({ g: g, land: land, world: m.world, marks: m.world.marks, W: W, H: H, half: m.half, streetNames: streetNames, waterNames: waterNames, nearest: nearest, unit: unit, dist: dist, dot: dot });
    if (!out) return null;
    /* and no wide empty land: no spot far from a road. Water and grass are not empty */
    var bare = 0, i;
    for (var by = 30; by < H - 10; by += 9) for (var bx = 12; bx < W - 8; bx += 9) { i = by * W + bx; if (!land.wet[i] && !g.edges.some(function (e) { return nearest([g.nodes[e.a], g.nodes[e.b]], [bx, by]).d < 20; })) bare += land.green[i] ? 0.4 : 1; }
    /* no block so small that nothing stands in it, and no street that points where it does not */
    var room = {}, small = 0, skew = 0;
    for (i = 0; i < W * H; i++) if (land.face[i] >= 0) room[land.face[i]] = (room[land.face[i]] || 0) + (out.roads[i] && !land.wet[i] ? 0 : 1);
    Object.keys(room).forEach(function (k) { if (room[k] < 300) small += 1 - room[k] / 300; });
    g.edges.forEach(function (e) { skew += Math.acos(Math.max(-1, Math.min(1, dot(unit(m.real[e.a], m.real[e.b]), unit(g.nodes[e.a], g.nodes[e.b]))))); }); skew /= g.edges.length;
    m.map = out.map; m.out = out; m.graph = g; m.small = small; m.skew = skew; m.bare = Math.round(bare);
    m.score += -small * 0.9 - skew * 9 - Math.max(0, bare - 2) * 0.15 + (out.score || 0);
    return m;
  }

  /* one map to be made, in steps short enough to draw in between. See the head of this file and sdk/LO-STREETS.md for `o` */
  function start(plan, o) {
    if (!o || typeof o.dress !== "function") throw new Error("LoStreets.start needs a dress function");
    var given = o; o = {}; for (var k in given) o[k] = given[k];
    o.corners = o.corners || [22, 25]; o.roads = o.roads || 36; o.apart = o.apart || [17, 21, 25];
    var box = o.box || { x0: 8, y0: 25, x1: 152, y1: 170 }, w = o.w || 160, h = o.h || 180, size = o.size || function () { return null; };
    var world = { streets: plan.streets || [], lines: plan.lines || [], water: plan.water || [], green: plan.green || [], lakes: plan.lakes || [], marks: (plan.marks || []).filter(function (m) { return size(m.what); }) };
    var reach = o.reach === undefined ? plan.reach : o.reach, list = [], tried = [], turns = {}, todo = [], done = 0, all = 1;
    /* `todo`: what is left of this stage. One that answers true wants another turn */
    var job = { part: 0, best: null, graph: null, step: step };
    /* each size of the area has its own main streets, and so its own turn */
    function facing(half) {
      var angle = o.north ? 0 : crooked(world.streets, half), key = Math.round(angle * 1000);
      return turns[key] = turns[key] || { angle: angle, world: spun(world, angle) };
    }
    function fits(half) { var a = Math.abs(facing(half).angle); return !reach || half * (Math.cos(a) + Math.sin(a)) <= reach * 1.06; }
    function byScore(p, q) { return q.score - p.score; }
    /* one size and one middle: what the streets are in it, then every way to thin them out */
    function look(half, off, aparts) {
      var f, lines, joined, face, wants = [];
      wants.push(function () { face = facing(half); f = frame(face.world, half, off); });
      wants.push(function () { lines = cut(face.world.streets, half, off); joined = join(lines); });
      aparts.forEach(function (apart) {
        var chosen;
        wants.push(function () { chosen = lanes(pick(joined, apart, f.sheets.wet), lines, apart); });
        /* the second time a street may run on further than it does, to the next one: more roads, a little less true */
        [14, 28].forEach(function (reach) { var m; wants.push(function () {
          if (!m) return !!(m = begin(chosen, half, apart, reach, f));
          var how = round(m, o); if (how === "more") return true; if (how === "no") return false;
          m.off = off; m.angle = face.angle; if (off[0] || off[1]) m.score -= 0.3; list.push(m);
          if (!job.graph || m.score > job.graph.score) job.graph = { score: m.score, nodes: m.g.nodes, edges: m.g.edges };
          return false;
        }); });
      });
      return wants;
    }
    /* the ground is worked out only for those that may win */
    function judge(from, most) {
      return list.slice(from).sort(byScore).slice(0, most).map(function (m) { return function () { m = finish(m, o); if (!m) return; tried.push(m); if (!job.best || m.score > job.best.score) { job.best = m; job.graph = { score: 1e9, nodes: m.g.nodes, edges: m.g.edges }; } }; });
    }
    function add(steps) { todo = todo.concat(steps); }
    /* the whole of it, stage by stage: a stage is known only when the one before it is done */
    var moved = 0, stages = [
      function () { (o.halves || [450, 600, 800, 1000, 1250, 1600]).filter(fits).forEach(function (half) { add(look(half, [0, 0], o.apart)); }); },
      function () { add(judge(0, 10)); },
      /* a photographer steps aside before the picture is taken: the best few again, with the middle moved a little */
      function () {
        moved = list.length;
        tried.slice().sort(byScore).slice(0, 2).forEach(function (m) {
          for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, d = m.half * 0.2; add(look(m.half, [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)], [m.apart])); }
        });
      },
      function () { add(judge(moved, 12)); },
      /* the last word is a rider's, if the app has one: o.ride(map) -> how much worse it is, 0 for a good one */
      function () {
        if (!o.ride || !tried.length) return;
        var some = tried.sort(byScore).slice(0, 4);
        add(some.map(function (m) { return function () { m.score -= o.ride(m.map); m.rode = true; }; }));
        add([function () { job.best = some.slice().sort(byScore)[0]; }]);
      }
    ], SHARE = [0.4, 0.15, 0.25, 0.15, 0.05], stage = -1;
    /* -> true once there is nothing left to do */
    function step() {
      W = w; H = h; BOX = box; sizeOf = size; FONT = plan.letters || {};
      if (!todo.length) { if (stage + 1 >= stages.length) { job.part = 1; return true; } stages[++stage](); done = 0; all = Math.max(1, todo.length); return false; }
      if (todo[0]() === true) return false;                      // not through with it yet
      todo.shift(); done++;
      job.part = SHARE.slice(0, stage).reduce(function (a, b) { return a + b; }, 0) + SHARE[stage] * done / all;
      return false;
    }
    return job;
  }

  return { VERSION: VERSION, start: start };
})();
if (typeof window !== "undefined") window.LoStreets = LoStreets;
