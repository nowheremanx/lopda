/* What the game's own test asks of a map (tests/courier-king.test.mjs), and how a scripted rider does on it. */
function judgeMap(CK, M, quick) {
  "use strict";
  var wrong = [], G = CK.graph(M), i;
  G.D.forEach(function (row) { row.forEach(function (d) { if (d >= 1000) wrong.push("a point nobody can ride to"); }); });
  G.out.forEach(function (x, i) {
    if (x.length < 2) wrong.push("dead end at " + M.nodes[i]);
    x.forEach(function (p) {
      x.forEach(function (q) { if (p !== q && p.x * q.x + p.y * q.y >= 0.93) wrong.push("two ways that look the same at " + M.nodes[i]); });
      var ok = false;
      for (var k = 0; k < 72 && !ok; k++) { var t = k * Math.PI / 36, c = function (q) { return q.x * Math.cos(t) + q.y * Math.sin(t); }; ok = c(p) > 0.7 && x.every(function (q) { return q === p || c(q) < c(p) - 0.03; }); }
      if (!ok) wrong.push("no swipe for a road at " + M.nodes[i]);
    });
  });
  M.nodes.forEach(function (n) { if (n[1] - 22 < 1 || n[1] + 8 > M.h || n[0] - 7 < 0 || n[0] + 8 > M.w) wrong.push("off the picture: " + n); });
  G.places.forEach(function (p) { if (p.y - (p.shop ? 22 : 17) < 1 || p.x - (p.shop ? 10 : 7) < 0 || p.x + (p.shop ? 11 : 7) > M.w) wrong.push("a sign off the picture"); });
  var shops = G.places.filter(function (p) { return p.shop; }).length;
  if (shops !== M.shops.length) wrong.push("a shop twice");
  if (G.places.length - shops <= 15) wrong.push("too few doors: " + (G.places.length - shops));

  /* rides: the game takes its map by name, so this one stands in for the first */
  var kept = CK.GUOMAO, crashes = 0; CK.GUOMAO = M;
  function ride(seed, err, think, day) {
    var rnd = (function (a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(seed * 31);
    var R = CK.run({ seed: seed, day: day, heat: 0, gear: { box: 1 } }), G = R.G, me = R.me, next = 0, seen = -1, asleep = false; R.begin();
    while (!R.over) {
      if (R.t >= next && me.down <= 0) {
        next = R.t + think; var goal = null, least = 1e9;
        R.orders.forEach(function (o) { if (o.on ? me.bag.length >= R.size : o.by !== me) return; var p = o.on ? o.shop : o.home, d = R.far(me, p); if (d < least) { least = d; goal = p; } });
        var road = me.from * 100 + me.to; if (road !== seen) { seen = road; asleep = rnd() < err; }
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
      R.step(1 / 60); R.events.splice(0).forEach(function (e) { if (e.type === "crash" && e.who === "me") crashes++; });
    }
    return [R.me.done, R.him.done];
  }
  function mean(err, think) { var a = 0, b = 0; for (i = 1; i <= 6; i++) { var r = ride(i, err, think, 1); a += r[0]; b += r[1]; } return (a / 6).toFixed(0) + ":" + (b / 6).toFixed(0); }
  var awake, sleepy;
  try { awake = mean(0.03, 0.25); sleepy = quick ? "" : mean(0.45, 0.7); } catch (e) { wrong.push("the ride broke: " + e.message); }
  CK.GUOMAO = kept;
  return { wrong: wrong, nodes: M.nodes.length, roads: M.roads.length, shops: shops, doors: G.places.length - shops, awake: awake, sleepy: sleepy, crashes: crashes };
}
if (typeof module === "object") module.exports = judgeMap;
