/* 单王 / Courier: where the day is ridden, as plain data. Seven real quarters of Beijing, Shanghai, Guangzhou and Chongqing,
   drawn by hand from what everybody there knows: which road meets which, on what side the river and the landmark lie, and what
   the streets are called. They are sketches to play on, not to scale, and no map data was copied into them.
   A road map is a graph: points, and the roads that join two of them. Roads may run at any angle: give it nodes, roads (ave: the
   bus drives there; path: a narrow one; walk: on foot; wide: a main road without a bus) and which roads have a shop. `place` is
   its name and its city, `signs` the names written along the streets (the
   middle, the step from one character to the next, and 2 for a name on water or grass): in Chinese for everyone, as they stand there. Everything else
   (distances, places, traffic, the picture) is worked out from it. Units are world pixels. */
var CK = {};
(function () {
  "use strict";
  /* the top road keeps 25 px of ground above it: a door sign or an order stands 18 px over its road, your arrow 23, and
     neither may slip under the score */
  var XS = [8, 44, 82, 119, 152], YS = [25, 60, 98, 136, 171];
  var nodes = [], roads = [], r, c;
  function at(col, row) { return row * XS.length + col; }
  for (r = 0; r < YS.length; r++) for (c = 0; c < XS.length; c++) nodes.push([XS[c], YS[r]]);
  /* no road here: the tower with the hole in it takes two blocks (top right), and one street stops at the river (bottom left) */
  var closed = {};
  closed[at(3, 0) + "-" + at(3, 1)] = 1;
  closed[at(1, 3) + "-" + at(1, 4)] = 1;
  for (r = 0; r < YS.length; r++) for (c = 0; c < XS.length; c++) {
    if (c + 1 < XS.length) roads.push({ a: at(c, r), b: at(c + 1, r), ave: r === 2 });
    if (r + 1 < YS.length && !closed[at(c, r) + "-" + at(c, r + 1)]) roads.push({ a: at(c, r), b: at(c, r + 1), ave: c === 2 });
  }
  roads.push({ a: at(0, 1), b: at(1, 2), path: true });    /* the way through the park, a short cut */
  roads.push({ a: at(3, 3), b: at(4, 4), path: true });    /* and a footbridge */

  /* 北京 国贸: two wide roads that cross in the middle of everything, and straight streets round them. The first day is here */
  CK.GUOMAO = {
    name: "guomao", place: ["国贸", "Guomao", "北京", "Beijing"], w: 160, h: 180, nodes: nodes, roads: roads, water: [0, 143, 160, 9],
    signs: [["朝阳路", 120, 25], ["光华路", 101, 60], ["建国路", 118, 98], ["东三环", 82, 41, 0, 12], ["西大望路", 152, 117, 0, 12], ["东大桥路", 8, 78, 0, 12]],
    /* shops stand on the north side of these roads (from, to) */
    shops: [[at(0, 1), at(1, 1)], [at(2, 1), at(3, 1)], [at(3, 2), at(4, 2)], [at(1, 2), at(2, 2)], [at(1, 3), at(2, 3)],
      [at(3, 3), at(4, 3)], [at(2, 4), at(3, 4)], [at(0, 4), at(1, 4)], [at(1, 1), at(2, 1)]],
    /* the two avenues, end to end: where the cars drive */
    avenues: [{ nodes: [at(0, 2), at(1, 2), at(2, 2), at(3, 2), at(4, 2)] }, { nodes: [at(2, 0), at(2, 1), at(2, 2), at(2, 3), at(2, 4)] }],
    /* the run's first seconds: where you stand, which way you look, and an order straight ahead */
    start: { from: at(0, 3), to: at(1, 3), at: 6, shop: [at(1, 3), at(2, 3)], home: [at(2, 3), at(3, 3)] },
    rival: { from: at(4, 0), to: at(3, 0) }, rival2: { from: at(4, 4), to: at(3, 4) }, rival3: { from: at(0, 0), to: at(1, 0) }
  };

  /* 上海 外滩: lanes that fork and lean, 苏州河 across the middle with three bridges, and the big river down the side. The bridge
     in the middle has the bus on it; the other two do not, and are out of the way. */
  /* rows of points named a0, a1, ... b0, ... and lists of roads between them */
  function plan(rows) {
    var P = { nodes: [], id: {}, roads: [] };
    rows.forEach(function (r, j) { r.slice(1).forEach(function (x, i) { P.id["abcdef"[j] + i] = P.nodes.length; P.nodes.push([x, r[0]]); }); });
    P.pair = function (p) { return p.split("-").map(function (k) { return P.id[k]; }); };
    P.road = function (list, extra) { list.split(" ").forEach(function (p) { p = P.pair(p); var e = { a: p[0], b: p[1] }; for (var k in extra) e[k] = extra[k]; P.roads.push(e); }); };
    return P;
  }
  CK.BUND = (function () {
    var P = plan([[25, 8, 40, 71, 102, 131], [54, 8, 26, 50, 71, 93, 116, 134], [82, 8, 24, 46, 71, 96, 118, 136],
      [114, 8, 24, 45, 71, 98, 118, 136], [142, 8, 34, 54, 71, 93, 112, 134], [171, 8, 28, 71, 108, 131]]), id = P.id, road = P.road, pair = P.pair, N = P.nodes, R = P.roads;
    /* along */
    road("a0-a1 a1-a2 a2-a3 a3-a4 b0-b1 b1-b2 b3-b4 b4-b5 b5-b6 c0-c1 c1-c2 c2-c3 c3-c4 c5-c6 d0-d1 d1-d2 d2-d3 d3-d4 d4-d5 e0-e1 e2-e3 e3-e4 e5-e6 f0-f1 f1-f2 f2-f3 f3-f4");
    /* up and down */
    road("a0-b0 a1-b1 a1-b2 a3-b4 a4-b6 b0-c0 b2-c2 b4-c4 b5-c5 b6-c6 d0-e0 d2-e1 d2-e2 d4-e4 d5-e5 d6-e6 e0-f0 e1-f1 e5-f3 e6-f4 d5-d6 c4-c5 b2-b3");
    /* the other two bridges, and the street with the bus */
    road("c1-d1 c6-d6", { path: true });
    road("a2-b3 b3-c3 c3-d3 d3-e3 e3-f2", { ave: true });
    return {
      name: "bund", place: ["外滩", "The Bund", "上海", "Shanghai"], w: 160, h: 180, nodes: N, roads: R, water: [0, 90, 160, 17], river: 145,
      signs: [["天潼路", 30, 54], ["北苏州路", 42, 82], ["北京东路", 38, 114], ["南京东路", 74, 142], ["四川路桥", 71, 98, 0, 12], ["中山东一路", 135, 143, 0, 12], ["苏州河", 108, 98, 12, 0, 2], ["黄浦江", 153, 102, 0, 12, 2]],
      shops: ["b1-b2", "a3-a4", "c0-c1", "b4-b5", "c3-c4", "e0-e1", "e3-e4", "e5-e6", "f1-f2", "f2-f3"].map(pair),
      avenues: [{ nodes: [id.a2, id.b3, id.c3, id.d3, id.e3, id.f2] }],
      start: { from: id.e0, to: id.e1, at: 4, shop: pair("e0-e1"), home: pair("d2-d3") },
      rival: { from: id.a4, to: id.a3 }, rival2: { from: id.f4, to: id.f3 }, rival3: { from: id.a0, to: id.a1 }
    };
  })();

  /* 北京 五道口: two universities with the light railway between them. Inside the walls you get off and walk: through is short and
     slow, round is long and quick. A bus runs north and south of them. */
  CK.WUDAOKOU = (function () {
    var P = plan([[25, 8, 44, 116, 152], [58, 8, 44, 80, 116, 152], [98, 8, 44, 80, 116, 152], [138, 8, 44, 80, 116, 152], [171, 8, 58, 104, 152]]), id = P.id, pair = P.pair;
    P.road("a0-a1 a1-a2 a2-a3 e0-e1 e1-e2 e2-e3 a0-b0 a1-b1 a2-b3 a3-b4 d0-e0 d1-e1 d3-e2 d4-e3 b0-c0 c0-d0 b4-c4 c4-d4");
    P.road("b0-b1 b1-b2 b2-b3 b3-b4 d0-d1 d1-d2 d2-d3 d3-d4", { ave: true });
    P.road("c0-c1 c1-c2 c2-c3 c3-c4 b2-c2 c2-d2 b1-c1 c3-d3 c1-d2 b2-c3", { path: true, walk: true });
    return {
      name: "wudaokou", place: ["五道口", "Wudaokou", "北京", "Beijing"], signs: [["清华东路", 80, 58], ["成府路", 62, 138], ["中关村北大街", 8, 98, 0, 12], ["学院路", 152, 98, 0, 12], ["清华", 29, 88, 12, 0, 2], ["北语", 134, 88, 12, 0, 2]], w: 160, h: 180, nodes: P.nodes, roads: P.roads, yard: [13, 68, 134, 60], rail: 98,
      shops: ["a0-a1", "a1-a2", "b0-b1", "b3-b4", "e0-e1", "e1-e2", "e2-e3", "d0-d1", "d3-d4"].map(pair),
      avenues: [{ nodes: [id.b0, id.b1, id.b2, id.b3, id.b4] }, { nodes: [id.d0, id.d1, id.d2, id.d3, id.d4] }],
      start: { from: id.d0, to: id.d1, at: 4, shop: pair("d0-d1"), home: pair("d1-d2") },
      rival: { from: id.a3, to: id.a2 }, rival2: { from: id.e3, to: id.e2 }, rival3: { from: id.a0, to: id.a1 }
    };
  })();

  /* 广州 石牌村: two big roads with the buses, two straight streets, and between them a village the city grew round, whose lanes
     never run true. The straight streets have most of the shops; the doors that pay are inside. */
  CK.SHIPAI = (function () {
    var N = [[8, 25], [40, 25], [80, 25], [118, 25], [152, 25], [8, 64], [36, 50], [80, 66], [112, 52], [152, 66], [8, 98], [48, 95], [82, 101], [122, 95], [152, 98],
      [8, 128], [34, 144], [80, 128], [110, 146], [152, 130], [8, 171], [56, 171], [80, 171], [126, 171], [152, 171]], R = [];
    function id(s) { return "abcde".indexOf(s[0]) * 5 + +s[1]; }
    function pair(s) { return s.split("-").map(id); }
    function road(list, ave) { list.split(" ").forEach(function (s) { var p = pair(s); R.push({ a: p[0], b: p[1], ave: ave }); }); }
    road("a0-a1 a1-a2 a2-a3 a3-a4 e0-e1 e1-e2 e2-e3 e3-e4", true);
    road("b0-b1 b1-b2 b2-b3 b3-b4 d0-d1 d1-d2 d2-d3 d3-d4");
    road("a0-b0 b0-c0 c0-d0 d0-e0 a1-b1 b1-c1 c1-d1 b3-c3 c3-d3 d3-e3 a4-b4 b4-c4 c4-d4 d4-e4");
    road("c0-c1 c1-c2 c2-c3 c3-c4 a2-b2 b2-c2 c2-d2 d2-e2");
    return {
      name: "shipai", place: ["石牌村", "Shipai", "广州", "Guangzhou"], signs: [["天河路", 60, 25], ["黄埔大道", 60, 171], ["石牌西路", 8, 133, 0, 12], ["石牌东路", 152, 98, 0, 12]], w: 160, h: 180, nodes: N, roads: R,
      shops: ["a0-a1", "a2-a3", "a3-a4", "c0-c1", "c3-c4", "e0-e1", "e2-e3", "b1-b2", "d2-d3"].map(pair),
      avenues: [{ nodes: pair("a0-a1-a2-a3-a4") }, { nodes: pair("e0-e1-e2-e3-e4") }],
      start: { from: id("c0"), to: id("c1"), at: 4, shop: pair("c0-c1"), home: pair("c1-c2") },
      rival: { from: id("a4"), to: id("a3") }, rival2: { from: id("e4"), to: id("e3") }, rival3: { from: id("a0"), to: id("a1") }
    };
  })();

  /* 上海 五角场: five main roads run into one ring, with a few lanes between them, and there is no straight way through. The buses
     keep to the two long streets at the sides. */
  CK.WUJIAO = (function () {
    var P = plan([[25, 22, 52, 80, 108, 138], [61, 22, 138], [98, 22, 138], [135, 22, 138], [171, 22, 52, 80, 108, 138]]), id = P.id, pair = P.pair;
    [[114, 98], [104, 122], [80, 132], [56, 122], [46, 98], [56, 74], [80, 64], [104, 74]].forEach(function (p, i) { id["r" + i] = P.nodes.length; P.nodes.push(p); });
    P.road("a0-b0 b0-c0 c0-d0 d0-e0 a4-b1 b1-c1 c1-d1 d1-e4", { ave: true });
    P.road("a0-a1 a1-a2 a2-a3 a3-a4 e0-e1 e1-e2 e2-e3 e3-e4 r0-r1 r1-r2 r2-r3 r3-r4 r4-r5 r5-r6 r6-r7 r7-r0 r5-b0 r5-a1 r7-a3 r3-e1 r1-d1");
    P.road("r4-c0 r0-c1 r6-a2 r3-d0 r1-e3", { wide: true });
    return {
      name: "wujiao", place: ["五角场", "Wujiao", "上海", "Shanghai"], signs: [["淞沪路", 80, 45, 0, 12], ["邯郸路", 35, 98], ["翔殷路", 126, 98], ["四平路", 39, 128.5, 12, -4.6], ["黄兴路", 106, 147, 1, 13], ["政通路", 66, 25]], w: 160, h: 180, nodes: P.nodes, roads: P.roads, hub: [80, 98, 21],
      shops: ["a0-a1", "a1-a2", "a3-a4", "e0-e1", "e2-e3", "e3-e4", "r4-c0", "r0-c1", "r5-r6"].map(pair),
      avenues: [{ nodes: pair("a0-b0-c0-d0-e0") }, { nodes: pair("a4-b1-c1-d1-e4") }],
      start: { from: id.e0, to: id.e1, at: 4, shop: pair("e0-e1"), home: pair("e1-e2") },
      rival: { from: id.a4, to: id.a3 }, rival2: { from: id.e4, to: id.e3 }, rival3: { from: id.a0, to: id.a1 }
    };
  })();

  /* 重庆 解放碑: streets that follow the slope down to the river, ramps that lean from one to the next, and stairs, which are
     straight and near and have to be walked */
  CK.JIEFANG = (function () {
    var N = [], ys = [[25, 25, 25, 25, 25], [66, 58, 65, 56, 63], [98, 98, 98, 98, 98], [132, 139, 131, 138, 131], [171, 171, 171, 171, 171]], xs = [8, 44, 80, 116, 152], P = { nodes: N, id: {}, roads: [] };
    ys.forEach(function (row, j) { row.forEach(function (y, i) { P.id["abcde"[j] + i] = N.length; N.push([xs[i], y]); }); });
    function pair(s) { return s.split("-").map(function (k) { return P.id[k]; }); }
    function road(list, extra) { list.split(" ").forEach(function (s) { var p = pair(s), e = { a: p[0], b: p[1] }; for (var k in extra) e[k] = extra[k]; P.roads.push(e); }); }
    road("c0-c1 c1-c2 c2-c3 c3-c4 e0-e1 e1-e2 e2-e3 e3-e4", { ave: true });
    road("a0-a1 a1-a2 a2-a3 a3-a4 b0-b1 b1-b2 b2-b3 b3-b4 d0-d1 d1-d2 d2-d3 d3-d4 a4-b4 b0-c0 c4-d4 d0-e0 d4-e4 a0-b1 a3-b2 b4-c3 b1-c2 c1-d0 c3-d2 d1-e2 d4-e3");
    road("a2-b2 b3-c3 b1-c1 c2-d2 d1-e1 d3-e3", { path: true, walk: true });
    return {
      name: "jiefang", place: ["解放碑", "Jiefangbei", "重庆", "Chongqing"], signs: [["嘉滨路", 26, 25], ["沧白路", 98, 60, 12, -3], ["五四路", 62, 98], ["八一路", 62, 135, 12, -2.7], ["新华路", 62, 171], ["嘉陵江", 62, 8, 12, 0, 2]], w: 160, h: 180, nodes: N, roads: P.roads,
      shops: ["a0-a1", "a2-a3", "a3-a4", "c0-c1", "c2-c3", "c3-c4", "e0-e1", "e2-e3", "e3-e4", "b2-b3"].map(pair),
      avenues: [{ nodes: pair("c0-c1-c2-c3-c4") }, { nodes: pair("e0-e1-e2-e3-e4") }],
      start: { from: P.id.c0, to: P.id.c1, at: 4, shop: pair("c0-c1"), home: pair("c1-c2") },
      rival: { from: P.id.a4, to: P.id.a3 }, rival2: { from: P.id.e4, to: P.id.e3 }, rival3: { from: P.id.a0, to: P.id.a1 }
    };
  })();

  /* 广州 珠江新城: straight wide streets, a long square in the middle where nobody rides, the river, and three ways over it. The
     one in the middle leads to the tower and is for walkers. */
  CK.ZHUJIANG = (function () {
    var P = plan([[25, 8, 44, 80, 116, 152], [60, 8, 44, 80, 116, 152], [96, 8, 44, 80, 116, 152], [131, 8, 44, 80, 116, 152], [171, 8, 44, 80, 116, 152]]), id = P.id, pair = P.pair;
    [100, 97, 95, 97, 100].forEach(function (y, i) { P.nodes[id["c" + i]][1] = y; });
    P.road("b0-b1 b1-b2 b2-b3 b3-b4 e0-e1 e1-e2 e2-e3 e3-e4", { ave: true });
    P.road("a0-a1 a1-a2 a2-a3 a3-a4 c0-c1 c1-c2 c2-c3 c3-c4 d0-d1 d1-d2 d2-d3 d3-d4 a0-b0 b0-c0 d0-e0 a1-b1 b1-c1 d1-e1 a3-b3 b3-c3 d3-e3 a4-b4 b4-c4 d4-e4 c0-d0 c4-d4");
    P.road("a2-b2 b2-c2 c2-d2 a2-b1 b2-c3", { path: true, walk: true });
    return {
      name: "zhujiang", place: ["珠江新城", "Zhujiang", "广州", "Guangzhou"], signs: [["黄埔大道", 62, 25], ["花城大道", 98, 60], ["临江大道", 98, 96], ["阅江路", 62, 131], ["新港中路", 98, 171], ["广州大道", 8, 150, 0, 12], ["猎德大道", 152, 80, 0, 12], ["珠江", 62, 115, 12, 0, 2]], w: 160, h: 180, nodes: P.nodes, roads: P.roads, water: [0, 107, 160, 15],
      shops: ["a0-a1", "a3-a4", "b0-b1", "b3-b4", "c0-c1", "c3-c4", "d0-d1", "d3-d4", "e0-e1", "e3-e4"].map(pair),
      avenues: [{ nodes: pair("b0-b1").concat([id.b2, id.b3, id.b4]) }, { nodes: [id.e0, id.e1, id.e2, id.e3, id.e4] }],
      start: { from: id.b0, to: id.b1, at: 4, shop: pair("b0-b1"), home: pair("b1-b2") },
      rival: { from: id.a4, to: id.a3 }, rival2: { from: id.e4, to: id.e3 }, rival3: { from: id.a0, to: id.a1 }
    };
  })();

  /* every map, and the first day it can come up */
  CK.TOWNS = [["GUOMAO", 1], ["BUND", 5], ["WUDAOKOU", 6], ["SHIPAI", 10], ["WUJIAO", 13], ["JIEFANG", 16], ["ZHUJIANG", 19]];

  /* what the rules need to know about a map. `cost` is a road's length as a rider feels it: walking takes two and a half times as long */
  CK.graph = function (map) {
    var n = map.nodes.length, D = [], N = [], out = [], i, j, k;
    for (i = 0; i < n; i++) { out.push([]); D.push([]); N.push([]); for (j = 0; j < n; j++) { D[i].push(i === j ? 0 : 1e9); N[i].push(j); } }
    map.roads.forEach(function (e, id) {
      var p = map.nodes[e.a], q = map.nodes[e.b], len = Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]));
      var ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
      var cost = e.walk ? len * 2.5 : len;
      out[e.a].push({ to: e.b, len: len, cost: cost, x: ux, y: uy, ave: !!e.ave, walk: !!e.walk, road: id });
      out[e.b].push({ to: e.a, len: len, cost: cost, x: -ux, y: -uy, ave: !!e.ave, walk: !!e.walk, road: id });
      D[e.a][e.b] = D[e.b][e.a] = cost;
    });
    for (k = 0; k < n; k++) for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; N[i][j] = N[i][k]; }
    function exit(a, b) { for (var q = 0; q < out[a].length; q++) if (out[a][q].to === b) return out[a][q]; return null; }
    /* every road's middle is a place: a shop, or a door to deliver to */
    var places = map.roads.map(function (e, id) {
      var x = exit(e.a, e.b), p = map.nodes[e.a];
      return { id: id, a: e.a, b: e.b, at: x.len / 2, len: x.len, x: p[0] + x.x * x.len / 2, y: p[1] + x.y * x.len / 2, shop: false, walk: !!e.walk };
    });
    function place(pair) { return places.filter(function (p) { return (p.a === pair[0] && p.b === pair[1]) || (p.a === pair[1] && p.b === pair[0]); })[0]; }
    map.shops.forEach(function (s) { place(s).shop = true; });
    /* how hard the way from one place to another is for a thumb, 0 to 1. Up, down and along are easy; every corner costs a little,
       a corner into or out of a leaning lane a lot, and so does a door on one, or in the yard */
    function lean(x) { var a = Math.abs(x.x), b = Math.abs(x.y); return Math.min(1, Math.min(a, b) / Math.max(a, b) / 0.6); }
    var known = {};
    function hard(p, q) {
      var key = p.id + "-" + q.id; if (known[key] != null) return known[key];
      var from = p.a, to = q.a, least = 1e9, sum = 0, was, at, x;
      [p.a, p.b].forEach(function (a) { [q.a, q.b].forEach(function (b) { if (D[a][b] < least) { least = D[a][b]; from = a; to = b; } }); });
      was = exit(from === p.a ? p.b : p.a, from); at = from;
      for (;;) {
        x = at === to ? exit(to, to === q.a ? q.b : q.a) : exit(at, N[at][to]);
        if (x.x * was.x + x.y * was.y < 0.8) sum += 0.1 + 0.28 * Math.max(lean(x), lean(was));
        was = x; if (at === to) break; at = x.to;
      }
      return known[key] = Math.min(1, sum + 0.35 * lean(was) + (q.walk ? 0.4 : 0));
    }
    return { hard: hard, map: map, nodes: map.nodes, out: out, D: D, exit: exit, places: places, place: place };
  };
})();
