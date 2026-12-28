/* A real street plan in, a map for 单王 out: the plan of registry/apps/courier-king/src/00-map.js, made without a hand.

   What the hand did there, in steps:
     1. join   the pieces of the data into long streets
     2. pick   the big ones first, and no street close beside one already picked: that drops small streets, the other
               carriageway and the side roads in one go
     3. meet   find where they cross, and keep only what can be ridden round: no dead ends
     4. pull   pull the blocks apart until a shop fits in and a thumb can ride them, keeping the lean of every street
     5. dress  choose shops, two bus roads, names, and where everyone starts

   generateMap(streets, o) -> { map, seen: what each step left, score, notes }
   streets: [{ kind, name, points: [[x, y], ...] }] in metres from the middle, y down. o.half: half the width of the area in
   metres; without it several are tried and the best map is kept. o.reach: how far the data goes, in metres. o.glyphs: the characters the game can write. */
var generateMap = (function () {
  "use strict";
  var W = 160, H = 180, BOX = { x0: 8, y0: 25, x1: 152, y1: 170 };
  var RANK = { motorway: 6, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1.5, pedestrian: 1.5 };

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

  /* ---- 0. a city whose grid lies crooked is turned until its streets run up and along the screen, as a thumb likes them;
     one with no clear grid stays as it is ---- */
  function crooked(streets) {
    var x = 0, y = 0, all = 0;
    streets.forEach(function (l) {
      if (!RANK[l.kind]) return;
      for (var i = 1; i < l.points.length; i++) {
        var a = l.points[i - 1], b = l.points[i], len = dist(a, b) * RANK[l.kind], t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 4;
        x += Math.cos(t) * len; y += Math.sin(t) * len; all += len;
      }
    });
    var angle = Math.atan2(y, x) / 4;
    return Math.hypot(x, y) / (all || 1) > 0.45 && Math.abs(angle) > 0.12 ? angle : 0;
  }
  function turned(streets, angle) {
    if (!angle) return streets;
    var c = Math.cos(-angle), s = Math.sin(-angle);
    return streets.map(function (l) { return { kind: l.kind, name: l.name, points: l.points.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }) }; });
  }

  /* ---- cut to the area, in world units ---- */
  function cut(streets, half) {
    var s = (BOX.x1 - BOX.x0) / 2 / half, mx = (BOX.x0 + BOX.x1) / 2, my = (BOX.y0 + BOX.y1) / 2, out = [];
    streets.forEach(function (l) {
      if (!RANK[l.kind]) return;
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
    for (i = 0; i < ends.length; i++) for (j = i + 1; j < ends.length; j++) {
      var a = ends[i], b = ends[j];
      if (a.line === b.line || Math.abs(a.at[0] - b.at[0]) > 2.2 || dist(a.at, b.at) > 2.2) continue;
      var straight = -dot(a.out, b.out), same = lines[a.line].name && lines[a.line].name === lines[b.line].name;
      if (straight < 0.8) continue;
      pairs.push({ i: i, j: j, good: straight + (same ? 0.3 : 0) - Math.abs(lines[a.line].rank - lines[b.line].rank) * 0.1 - dist(a.at, b.at) * 0.05 });
    }
    var mate = ends.map(function () { return -1; });
    pairs.sort(function (p, q) { return q.good - p.good; }).forEach(function (p) { if (mate[p.i] < 0 && mate[p.j] < 0) { mate[p.i] = p.j; mate[p.j] = p.i; } });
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

  /* ---- 2. pick ---- */
  function pick(streets, apart) {
    var picked = [];
    streets.sort(function (a, b) { return b.rank * 22 + Math.min(150, b.long) - a.rank * 22 - Math.min(150, a.long); }).forEach(function (s) {
      if (s.long < 24) return;
      /* the stretches of it that no street beside it already serves */
      var p = evenly(s.points, 2), run = [], runs = [];
      p.forEach(function (q, i) {
        var close = picked.filter(function (o) { return q[0] > o.box[0] - apart && q[0] < o.box[2] + apart && q[1] > o.box[1] - apart && q[1] < o.box[3] + apart; });
        var u = unit(p[Math.max(0, i - 3)], p[Math.min(p.length - 1, i + 3)]);
        var beside = close.some(function (o) { var n = nearest(o.points, q); return n.d < apart && (Math.abs(dot(n.dir, u)) > 0.75 || n.d < 4 && Math.abs(dot(n.dir, u)) > 0.5); });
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

  /* ---- 3. meet ---- */
  function meet(picked, reach) {
    /* a loose end goes on to the street it nearly touches */
    picked.forEach(function (s) {
      [0, 1].forEach(function (end) {
        var p = s.points, q = end ? p[p.length - 1] : p[0], back = end ? p[Math.max(0, p.length - 5)] : p[Math.min(p.length - 1, 4)], u = unit(back, q), best = null;
        picked.forEach(function (o) {
          if (o === s) return;
          var n = nearest(o.points, q); if (n.d < 0.01) return;
          if (n.d <= reach && (n.d < 5 || dot(unit(q, n.at), u) > 0.3) && (!best || n.d < best.d)) best = n;
        });
        if (best) { var more = [best.at[0] + (best.at[0] - q[0]) / best.d * 0.4, best.at[1] + (best.at[1] - q[1]) / best.d * 0.4]; if (end) p.push(more); else p.unshift(more); }
      });
    });
    var hits = picked.map(function () { return []; }), nodes = [];
    function node(q) {
      var best = -1, d = 9;                                     // crossings of a big junction are one crossing
      nodes.forEach(function (n, i) { var e = dist(n.at, q); if (e < d) { d = e; best = i; } });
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
      if (dist(g.nodes[p], g.nodes[q]) > 62) continue;
      g.edges.splice(g.edges.indexOf(at[1]), 1); at[0].a = p; at[0].b = q; at[0].name = at[0].name || at[1].name;
    }
    var used = {}, to = {}, nodes = []; g.edges.forEach(function (e) { used[e.a] = used[e.b] = 1; });
    g.nodes.forEach(function (n, i) { if (used[i]) { to[i] = nodes.length; nodes.push(n); } });
    g.nodes = nodes; g.edges.forEach(function (e) { e.a = to[e.a]; e.b = to[e.b]; });
    return g;
  }
  function linked(g, p, q) { return g.edges.some(function (e) { return e.a === p && e.b === q || e.a === q && e.b === p; }); }

  /* ---- 4. pull ---- */
  function pull(g) {
    var n = g.nodes, first = n.map(function (p) { return p.slice(); });
    var want = g.edges.map(function (e) {
      var dx = first[e.b][0] - first[e.a][0], dy = first[e.b][1] - first[e.a][1], l = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
      var axis = Math.round(a / (Math.PI / 2)) * Math.PI / 2, off = a - axis;
      if (Math.abs(off) < 0.3) a = axis + off * 0.4;            // nearly straight up or along: nearly as easy for the thumb
      l = Math.max(33, Math.min(50, l));
      return [Math.cos(a) * l, Math.sin(a) * l];
    });
    function fit(how) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      n.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      n.forEach(function (p) {
        p[0] += (BOX.x0 + (p[0] - x0) / (x1 - x0 || 1) * (BOX.x1 - BOX.x0) - p[0]) * how;
        p[1] += (BOX.y0 + (p[1] - y0) / (y1 - y0 || 1) * (BOX.y1 - BOX.y0) - p[1]) * how;
      });
    }
    fit(1);
    for (var round = 0; round < 700; round++) {
      var k = round < 500 ? 0.12 : 0.05;
      g.edges.forEach(function (e, i) {
        var a = n[e.a], b = n[e.b], ex = want[i][0] - (b[0] - a[0]), ey = want[i][1] - (b[1] - a[1]);
        a[0] -= ex * k; a[1] -= ey * k; b[0] += ex * k; b[1] += ey * k;
      });
      for (var i = 0; i < n.length; i++) for (var j = i + 1; j < n.length; j++) {
        var dx = n[j][0] - n[i][0], dy = n[j][1] - n[i][1], d = Math.hypot(dx, dy) || 0.1; if (d >= 30) continue;
        var f = (30 - d) * 0.3 / d; n[i][0] -= dx * f; n[i][1] -= dy * f; n[j][0] += dx * f; n[j][1] += dy * f;
      }
      g.edges.forEach(function (e) {                            // nobody lives on somebody else's road
        for (var i = 0; i < n.length; i++) {
          if (i === e.a || i === e.b) continue;
          var m = nearest([n[e.a], n[e.b]], n[i]); if (m.d >= 23 || m.d < 1e-6) continue;
          var ux = (n[i][0] - m.at[0]) / m.d, uy = (n[i][1] - m.at[1]) / m.d, f = (23 - m.d) * 0.22;
          n[i][0] += ux * f; n[i][1] += uy * f; n[e.a][0] -= ux * f / 2; n[e.a][1] -= uy * f / 2; n[e.b][0] -= ux * f / 2; n[e.b][1] -= uy * f / 2;
        }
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

  /* ---- 5. dress ---- */
  function dress(g, o) {
    var n = g.nodes, notes = [];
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
    var along = through(true), down = through(false), avenues = [along[0], down[0]].filter(function (w) { return w && w.nodes.length > 2; });
    avenues.forEach(function (w) { w.edges.forEach(function (e) { e.ave = true; }); });
    var ranks = g.edges.filter(function (e) { return !e.ave; }).map(function (e) { return e.rank; }).sort(function (p, q) { return q - p; }), broad = ranks[Math.floor(ranks.length / 5)] || 9;
    g.edges.forEach(function (e) { if (!e.ave && !e.walk && e.rank >= broad && e.rank >= 4) e.wide = true; });

    /* a first order that needs no corner: three roads in a row, the shop on the second, the door on the third */
    var start = null;
    along.concat(down).some(function (w) {
      var quiet = !w.edges[0].ave;
      for (var i = 0; i + 2 < w.edges.length; i++) if (quiet && flat(w.edges[i + 1])) {
        var u = unit(n[w.nodes[i]], n[w.nodes[i + 1]]), v = unit(n[w.nodes[i + 1]], n[w.nodes[i + 2]]), x = unit(n[w.nodes[i + 2]], n[w.nodes[i + 3]]);
        if (dot(u, v) > 0.9 && dot(v, x) > 0.9) { start = { nodes: w.nodes.slice(i, i + 4), edges: w.edges.slice(i, i + 3) }; return true; }
      }
      return false;
    });
    if (!start) { var w = along.filter(function (w) { return w.edges.length > 2; })[0] || down.filter(function (w) { return w.edges.length > 2; })[0]; if (w) { start = { nodes: w.nodes.slice(0, 4), edges: w.edges.slice(0, 3) }; notes.push("the first order lies on a bus road"); } }
    if (!start) return null;

    /* shops on level roads, as far from each other as they go; a quarter of all the roads */
    var shops = [start.edges[1]], most = Math.max(7, Math.round(g.edges.length * 0.27));
    var level = g.edges.filter(function (e) { return flat(e) && !e.walk && e !== start.edges[2] && dist(n[e.a], n[e.b]) >= 26 && mid(e)[1] >= 24; });
    while (shops.length < most) {
      var best = null, top = 20;
      level.forEach(function (e) { if (shops.indexOf(e) >= 0) return; var d = Math.min.apply(null, shops.map(function (s) { return dist(mid(s), mid(e)); })); if (d > top) { top = d; best = e; } });
      if (!best) break; shops.push(best);
    }
    /* names the game has the characters for, each once, where they fit */
    var signs = [], said = {}, missing = {};
    g.edges.slice().sort(function (p, q) { return q.rank - p.rank || dist(n[q.a], n[q.b]) - dist(n[p.a], n[p.b]); }).forEach(function (e) {
      if (!e.name || said[e.name]) return;
      var chars = Array.from(e.name);
      if (o.glyphs && chars.some(function (c) { return o.glyphs.indexOf(c) < 0; })) { missing[e.name] = 1; return; }
      if (chars.length * 8 > dist(n[e.a], n[e.b]) + 2) return;
      said[e.name] = 1; signs.push([e.name, [e.a, e.b]]);
    });
    /* the others wait at the far corners */
    var from = n[start.nodes[0]], far = [];
    while (far.length < 3) {
      var pickOne = null, reach = -1;
      g.edges.forEach(function (e) { if (far.indexOf(e) >= 0 || start.edges.indexOf(e) >= 0) return; var d = Math.min.apply(null, [dist(from, mid(e))].concat(far.map(function (f) { return dist(mid(f), mid(e)); }))); if (d > reach) { reach = d; pickOne = e; } });
      far.push(pickOne || g.edges[0]);
    }
    var map = {
      w: W, h: H, name: "gen", place: o.place || ["这里", "Here", "", ""], rivers: [], waters: [], nodes: n,
      roads: g.edges.map(function (e) { var r = { a: e.a, b: e.b }; if (e.ave) r.ave = 1; else if (e.walk) r.walk = 1; else if (e.wide) r.wide = 1; return r; }),
      shops: shops.map(function (e) { return [e.a, e.b]; }), avenues: avenues.map(function (w) { return { nodes: w.nodes }; }), signs: signs,
      start: { from: start.nodes[0], to: start.nodes[1], at: 4, shop: [start.edges[1].a, start.edges[1].b], home: [start.edges[2].a, start.edges[2].b] }
    };
    ["rival", "rival2", "rival3"].forEach(function (k, i) { map[k] = { from: far[i].a, to: far[i].b }; });
    return { map: map, notes: notes, missing: Object.keys(missing) };
  }

  function once(streets, half, apart, reach, o) {
    var lines = cut(streets, half), joined = join(lines), picked = pick(joined, apart);
    var seen = { lines: lines, picked: picked.map(function (s) { return { points: s.points.slice(), rank: s.rank }; }) };
    var g = tidy(meet(picked, reach)), dropped = [], bad;
    if (g.edges.length < 6) return null;
    seen.graph = { nodes: g.nodes.map(function (p) { return p.slice(); }), edges: g.edges.map(function (e) { return [e.a, e.b]; }) };
    for (var round = 0; round < 25; round++) {
      var real = g.nodes.map(function (p) { return p.slice(); });
      pull(g); bad = faults(g);
      if (!bad.length) break;
      dropped.push(bad[0].why); g.nodes = real;
      g.edges.splice(g.edges.indexOf(bad[0].edge), 1); tidy(g);
      if (g.edges.length < 6) return null;
    }
    if (bad.length) return null;
    var out = dress(g, o); if (!out) return null;
    /* the hand-drawn maps have 20 to 30 corners and 31 to 45 roads */
    var nn = g.nodes.length, ne = g.edges.length;
    /* and leave no quarter of the screen bare: sixteen squares, each with a road in it */
    var full = {}, bare;
    g.edges.forEach(function (e) { evenly([g.nodes[e.a], g.nodes[e.b]], 4).forEach(function (p) { full[Math.min(3, Math.floor((p[0] - 8) / 36.1)) + "," + Math.min(3, Math.floor((p[1] - 25) / 36.3))] = 1; }); });
    bare = 16 - Object.keys(full).length;
    out.score = -bare * 1.2 - Math.max(0, 22 - nn) - Math.max(0, nn - 27) - Math.max(0, 34 - ne) * 0.6 - dropped.length * 0.4 - (reach > 14 ? 1 : 0) - (out.map.avenues.length < 2 ? 5 : 0) - out.notes.length * 2 + Math.min(8, out.map.signs.length) * 0.3;
    out.seen = seen; out.half = half; out.apart = apart; out.reach = reach; out.dropped = dropped;
    return out;
  }
  return function (streets, o) {
    o = o || {}; var best = null, angle = crooked(streets);
    streets = turned(streets, angle);
    (o.half ? [o.half] : [450, 600, 800, 1000, 1250, 1600].filter(function (h) { return !o.reach || h * (angle ? 1.4 : 1) <= o.reach; })).forEach(function (half) {
      (o.apart ? [o.apart] : [17, 21, 25]).forEach(function (apart) {
        /* the second time a street may run on further than it does, to the next one: more roads, a little less true */
        [14, 28].forEach(function (reach) { var m = once(streets, half, apart, reach, o); if (m && (!best || m.score > best.score)) best = m; });
      });
    });
    if (best) best.angle = angle;
    return best;
  };
})();
if (typeof module === "object") module.exports = generateMap;
