/* 单王 / Run King: the block, as plain data.
   A road map is a graph: points, and the roads that join two of them. Roads may run at any angle, so a real street map
   can replace this one: give it nodes, roads (ave: cars drive there; path: a park path) and which roads have a shop.
   Everything else (distances, places, lights, traffic, the picture) is worked out from it. Units are world pixels. */
var CK = {};
(function () {
  "use strict";
  /* the top road keeps 25 px of ground above it: a door sign or an order stands 18 px over its road, your arrow 23, and
     neither may slip under the score */
  var XS = [8, 44, 82, 119, 152], YS = [25, 60, 98, 136, 171];
  var nodes = [], roads = [], r, c;
  function at(col, row) { return row * XS.length + col; }
  for (r = 0; r < YS.length; r++) for (c = 0; c < XS.length; c++) nodes.push([XS[c], YS[r]]);
  /* no road here: a long market hall across two blocks (top right), and a school yard (bottom left) */
  var closed = {};
  closed[at(3, 0) + "-" + at(3, 1)] = 1;
  closed[at(1, 3) + "-" + at(1, 4)] = 1;
  for (r = 0; r < YS.length; r++) for (c = 0; c < XS.length; c++) {
    if (c + 1 < XS.length) roads.push({ a: at(c, r), b: at(c + 1, r), ave: r === 2 });
    if (r + 1 < YS.length && !closed[at(c, r) + "-" + at(c, r + 1)]) roads.push({ a: at(c, r), b: at(c, r + 1), ave: c === 2 });
  }
  roads.push({ a: at(0, 1), b: at(1, 2), path: true });    /* the park's path, a short cut */
  roads.push({ a: at(3, 3), b: at(4, 4), path: true });    /* and the canal path */

  CK.MAP = {
    name: "block", w: 160, h: 180, nodes: nodes, roads: roads,
    /* shops stand on the north side of these roads (from, to) */
    shops: [[at(0, 1), at(1, 1)], [at(2, 1), at(3, 1)], [at(3, 2), at(4, 2)], [at(1, 2), at(2, 2)], [at(1, 3), at(2, 3)],
      [at(3, 3), at(4, 3)], [at(2, 4), at(3, 4)], [at(0, 4), at(1, 4)], [at(1, 1), at(2, 1)]],
    /* the two avenues, end to end: where the cars drive */
    avenues: [{ nodes: [at(0, 2), at(1, 2), at(2, 2), at(3, 2), at(4, 2)] }, { nodes: [at(2, 0), at(2, 1), at(2, 2), at(2, 3), at(2, 4)] }],
    /* the run's first seconds: where you stand, which way you look, and an order straight ahead */
    start: { from: at(0, 3), to: at(1, 3), at: 6, shop: [at(1, 3), at(2, 3)], home: [at(2, 3), at(3, 3)] },
    rival: { from: at(4, 0), to: at(3, 0) }, rival2: { from: at(4, 4), to: at(3, 4) }, rival3: { from: at(0, 0), to: at(1, 0) }
  };

  /* 老城区 / the old town: lanes that fork and lean, a river across the middle, and three ways over it. The wide bridge has
     the bus on it; the two footbridges do not, and are out of the way. */
  CK.OLD = (function () {
    var rows = [[25, 8, 44, 80, 114, 152], [54, 8, 28, 56, 80, 104, 134, 152], [82, 8, 26, 52, 80, 108, 134, 152],
      [114, 8, 26, 50, 80, 110, 134, 152], [142, 8, 38, 60, 80, 104, 126, 152], [171, 8, 30, 80, 122, 152]];
    var N = [], id = {}, R = [];
    rows.forEach(function (r, j) { r.slice(1).forEach(function (x, i) { id["abcdef"[j] + i] = N.length; N.push([x, r[0]]); }); });
    function road(list, extra) {
      list.split(" ").forEach(function (p) { p = p.split("-"); var e = { a: id[p[0]], b: id[p[1]] }; for (var k in extra) e[k] = extra[k]; R.push(e); });
    }
    /* along */
    road("a0-a1 a1-a2 a2-a3 a3-a4 b0-b1 b1-b2 b3-b4 b4-b5 b5-b6 c0-c1 c1-c2 c2-c3 c3-c4 c5-c6 d0-d1 d1-d2 d2-d3 d3-d4 d4-d5 e0-e1 e2-e3 e3-e4 e5-e6 f0-f1 f1-f2 f2-f3 f3-f4");
    /* up and down */
    road("a0-b0 a1-b1 a1-b2 a3-b4 a4-b6 b0-c0 b2-c2 b4-c4 b5-c5 b6-c6 d0-e0 d2-e1 d2-e2 d4-e4 d5-e5 d6-e6 e0-f0 e1-f1 e5-f3 e6-f4 d5-d6 c4-c5 b2-b3");
    /* the footbridges, and the street with the bus */
    road("c1-d1 c5-d5", { path: true });
    road("a2-b3 b3-c3 c3-d3 d3-e3 e3-f2", { ave: true });
    function pair(p) { p = p.split("-"); return [id[p[0]], id[p[1]]]; }
    return {
      name: "old", w: 160, h: 180, nodes: N, roads: R, water: [0, 90, 160, 17],
      shops: ["b1-b2", "a3-a4", "c0-c1", "b4-b5", "c3-c4", "e0-e1", "e3-e4", "e5-e6", "f1-f2", "f2-f3"].map(pair),
      avenues: [{ nodes: [id.a2, id.b3, id.c3, id.d3, id.e3, id.f2] }],
      start: { from: id.e0, to: id.e1, at: 4, shop: pair("e0-e1"), home: pair("d2-d3") },
      rival: { from: id.a4, to: id.a3 }, rival2: { from: id.f4, to: id.f3 }, rival3: { from: id.a0, to: id.a1 }
    };
  })();

  /* what the rules need to know about a map */
  CK.graph = function (map) {
    var n = map.nodes.length, D = [], out = [], i, j, k;
    for (i = 0; i < n; i++) { out.push([]); D.push([]); for (j = 0; j < n; j++) D[i].push(i === j ? 0 : 1e9); }
    map.roads.forEach(function (e, id) {
      var p = map.nodes[e.a], q = map.nodes[e.b], len = Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]));
      var ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
      out[e.a].push({ to: e.b, len: len, x: ux, y: uy, ave: !!e.ave, road: id });
      out[e.b].push({ to: e.a, len: len, x: -ux, y: -uy, ave: !!e.ave, road: id });
      D[e.a][e.b] = D[e.b][e.a] = len;
    });
    for (k = 0; k < n; k++) for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
    function exit(a, b) { for (var q = 0; q < out[a].length; q++) if (out[a][q].to === b) return out[a][q]; return null; }
    /* every road's middle is a place: a shop, or a door to deliver to */
    var places = map.roads.map(function (e, id) {
      var x = exit(e.a, e.b), p = map.nodes[e.a];
      return { id: id, a: e.a, b: e.b, at: x.len / 2, len: x.len, x: p[0] + x.x * x.len / 2, y: p[1] + x.y * x.len / 2, shop: false };
    });
    function place(pair) { return places.filter(function (p) { return (p.a === pair[0] && p.b === pair[1]) || (p.a === pair[1] && p.b === pair[0]); })[0]; }
    map.shops.forEach(function (s) { place(s).shop = true; });
    return { map: map, nodes: map.nodes, out: out, D: D, exit: exit, places: places, place: place };
  };
})();
