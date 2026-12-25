/* 单王 / Courier: where the day is ridden, as plain data. Thirteen real quarters of nine cities.
   Each was drawn by hand with a street map (openstreetmap.org) open beside it: which streets there are, in what order, which of
   them meet, how they lean and on what side the river lies are as they are there. Distances are not: blocks are pulled apart
   until a shop fits in and a thumb can ride them, and small streets are left out. No map data was copied into this file.
   A road map is a graph: points, and the roads that join two of them. Roads may run at any angle: give it nodes, roads (ave: the
   bus drives there; path: a narrow one; walk: on foot; wide: a main road without a bus) and which roads have a shop. `place` is
   its name and its city; `signs` the names on the streets, each with the two points it is written between, in Chinese for
   everyone, as they stand there; `waters` the names on the water (x, y, step to the next character). `rivers` are bands of
   water: a width and the points they run through. Everything else (distances, places, traffic, the picture) is worked out from
   it. Units are world pixels. The top road keeps 25 px of ground above it, so that a door sign, an order or your arrow never
   slips under the score. */
var CK = {};
(function () {
  "use strict";
  /* points by name, one row of text for a street: "a0 8,25 a1 44,25" */
  function plan(points) {
    var P = { nodes: [], id: {}, roads: [] }, w = points.trim().split(/\s+/);
    for (var i = 0; i < w.length; i += 2) { P.id[w[i]] = P.nodes.length; P.nodes.push(w[i + 1].split(",").map(Number)); }
    P.pair = function (p) { return p.split("-").map(function (k) { return P.id[k]; }); };
    /* a street: the points it runs through */
    P.road = function (list, extra) { list.split(" ").forEach(function (s) { s = P.pair(s); for (var i = 0; i + 1 < s.length; i++) { var e = { a: s[i], b: s[i + 1] }; for (var k in extra) e[k] = extra[k]; P.roads.push(e); } }); };
    P.map = function (o) {
      o.w = 160; o.h = 180; o.nodes = P.nodes; o.roads = P.roads; o.shops = o.shops.split(" ").map(P.pair);
      o.avenues = o.bus.map(function (b) { return { nodes: P.pair(b) }; });
      o.signs = o.signs.map(function (s) { return [s[0], P.pair(s[1])]; });
      var st = o.start, way = P.pair(st[0]); o.start = { from: way[0], to: way[1], at: 4, shop: st[2] ? P.pair(st[2]) : way, home: P.pair(st[1]) };
      ["rival", "rival2", "rival3"].forEach(function (k, i) { var r = P.pair(o.rivals[i]); o[k] = { from: r[0], to: r[1] }; });
      return o;
    };
    return P;
  }
  var AVE = { ave: true }, WIDE = { wide: true }, PATH = { path: true }, WALK = { path: true, walk: true };

  /* 北京 国贸: 建国路 and 东三环 cross in the middle of everything, 光华路 runs along, and 朝阳路 comes down across them at a slant.
     东三环 is where two of them change their name: west of it they are 朝阳门外大街 and 建国门外大街, 朝外 and 建外 for short.
     The first day is here */
  CK.GUOMAO = (function () {
    var P = plan("a0 8,25 a2 80,25 a3 116,25 a4 152,25  b0 8,48 b1 44,53 b2 80,60 b3 116,70 b4 152,74  c0 8,103 c1 44,103 c2 80,102 c3 116,102 c4 152,102 " +
      "d0 8,136 d1 44,136 d2 80,136 d3 116,136 d4 152,136  e0 8,169 e1 44,168 e2 80,167 e3 116,165 e4 152,163");
    P.road("a0-a2-a3-a4 c0-c1-c2-c3-c4 a0-b0-c0-d0-e0 b1-c1-d1-e1 a3-b3-c3-d3-e3 a4-b4-c4-d4-e4"); P.road("b0-b1-b2-b3-b4 e0-e1-e2-e3-e4", WIDE);
    P.road("d0-d1-d2-d3-d4 a2-b2-c2-d2-e2", AVE);
    return P.map({
      name: "guomao", place: ["国贸", "Guomao", "北京", "Beijing"], rivers: [[12, [0, 184], [60, 183], [110, 181], [160, 177]]],
      signs: [["朝阳北路", "a2-a3"], ["朝外大街", "b0-b1"], ["朝阳路", "b3-b4"], ["光华路", "c0-c1"], ["建外大街", "d0-d1"], ["建国路", "d2-d3"], ["东三环", "b2-c2"], ["东大桥路", "b0-c0"], ["金桐东路", "b1-c1"], ["西大望路", "c4-d4"], ["通惠河北路", "e0-e1"]], waters: [],
      shops: "b1-b2 c0-c1 c1-c2 c3-c4 d0-d1 d1-d2 d3-d4 e1-e2 e2-e3 e3-e4", bus: ["d0-d1-d2-d3-d4", "a2-b2-c2-d2-e2"],
      start: ["c0-c1", "c2-c3", "c1-c2"], rivals: ["a4-a3", "e4-e3", "a0-a2"]
    });
  })();

  /* 上海 外滩: 苏州河 across the top with its four bridges, 黄浦江 down the side, 中山东一路 bending with it, and streets that climb a
     little on their way to the water. 南京东路 is for walkers west of 河南中路 */
  CK.BUND = (function () {
    var P = plan("a0 8,29 a1 45,26 a2 82,25 a3 122,25  b0 8,76 b1 49,70 b2 86,66 b3 122,64  c0 8,107 c5 32,103 c1 55,99 c2 92,94 c3 124,91 " +
      "d0 8,139 d5 36,136 d1 61,132 d2 98,126 d3 128,121  e0 8,171 e5 40,170 e1 66,167 e2 104,161 e3 137,153");
    P.road("a0-a1-a2-a3 b0-b1-b2-b3 c1-c2-c3 d0-d5-d1-d2-d3 e0-e5-e1-e2-e3 a0-b0-c0-d0-e0 a2-b2-c2-d2-e2 c5-d5-e5"); P.road("c0-c5-c1", WALK);
    P.road("a1-b1-c1-d1-e1 a3-b3-c3-d3-e3", AVE);
    return P.map({
      name: "bund", place: ["外滩", "The Bund", "上海", "Shanghai"], rivers: [[13, [-4, 57], [30, 51], [62, 45], [100, 43], [140, 45]], [25, [147, -4], [147, 60], [148, 95], [153, 125], [164, 155], [172, 180]]],
      signs: [["天潼路", "a0-a1"], ["北京东路", "b1-b2"], ["南京东路", "c1-c2"], ["福州路", "d1-d2"], ["延安东路", "e1-e2"], ["福建中路", "b0-c0"], ["河南中路", "b1-c1"], ["四川中路", "c2-d2"], ["中山东一路", "b3-c3-d3"]],
      waters: [["苏州河", 101, 43, 8, 0], ["黄浦江", 144, 84, 1, 10]],
      shops: "a0-a1 a1-a2 a2-a3 b0-b1 b1-b2 c1-c2 c2-c3 d1-d2 e0-e5 e1-e2 e2-e3", bus: ["a1-b1-c1-d1-e1", "a3-b3-c3-d3-e3"],
      start: ["e0-e5", "e5-e1"], rivals: ["a3-a2", "e3-e2", "a0-a1"]
    });
  })();

  /* 北京 五道口: the light railway comes down the middle, 成府路 passes under it, 双清路 cuts the corner. 清华 is west of the line, 北语
     and 地大 east of it: inside their walls you get off and walk */
  CK.WUDAOKOU = (function () {
    var P = plan("a0 8,25 a2 72,25 a3 106,25 a5 152,25  b0 8,62 b1 44,64 b2 72,66 b3 106,66 b4 129,64 b5 152,64  c0 8,104 c1 40,104 c2 72,103 c3 107,102 c4 130,102 c5 152,101 " +
      "d0 8,137 d1 41,137 d2 73,137 d3 109,136 d4 130,136 d5 152,136  e0 8,170 e1 42,170 e2 75,169 e3 111,168 e5 152,166");
    P.road("a2-a3-a5 a2-b2-c2 a3-b3-c3-d3-e3 a0-b0-c0-d0-e0 c1-d1-e1 c1-b1-a2 b2-b3 d0-d1 d1-d2-d3 c2-d2-e2"); P.road("e0-e1-e2-e3-e5", WIDE);
    P.road("c0-c1-c2-c3-c4-c5 a5-b5-c5-d5-e5", AVE); P.road("a0-a2 b0-b1 b3-b4-b5 b4-c4 c4-d4 d3-d4-d5", WALK);
    return P.map({
      name: "wudaokou", place: ["五道口", "Wudaokou", "北京", "Beijing"], rivers: [], rail: 90, lawns: [[14, 31, 24, 66], [113, 33, 34, 62], [115, 108, 32, 52]],
      signs: [["清华东路", "a3-a5"], ["成府路", "c0-c1"], ["成府路", "c2-c3"], ["北四环", "e1-e2"], ["中关村北大街", "b0-c0"], ["中关村东路", "d1-e1"], ["双清路", "c1-b1"], ["荷清路", "a2-b2"], ["王庄路", "b3-c3"], ["学院路", "b5-c5"]],
      waters: [["清华", 26, 41, 9, 0], ["北语", 129, 48, 9, 0], ["地大", 142, 112, 0, 10]],
      shops: "a2-a3 a3-a5 b2-b3 c0-c1 c1-c2 c2-c3 d0-d1 e0-e1 e1-e2 e2-e3 e3-e5", bus: ["c0-c1-c2-c3-c4-c5", "a5-b5-c5-d5-e5"],
      start: ["c0-c1", "c1-c2"], rivals: ["a5-a3", "e5-e3", "a0-b0"]
    });
  })();

  /* 广州 石牌村: 天河路 climbs to the north east, 黄埔大道 sinks to the south east, 石牌西路 and 石牌东路 hold the village between them,
     and inside it no lane runs true */
  CK.SHIPAI = (function () {
    var P = plan("a0 8,25 a1 46,25  b0 8,68 b1 48,55 b2 80,44 b3 112,31 b4 152,25  w1 49,82 w2 50,116  x1 113,61 x2 115,92 x3 117,127  c0 8,110 c4 152,86 d4 152,127 " +
      "v1 78,72 v3 72,101 v4 95,107 v5 82,133 v2 96,84  e0 8,152 e1 51,155 e2 85,159 e3 119,163 e4 152,168");
    P.road("a0-a1 a0-b0-c0-e0 a1-b1-w1-w2-e1 b3-x1-x2-x3-e3 c0-w2 b4-c4-d4-e4 x2-c4 x3-d4");
    P.road("b2-v1 w1-v1 v1-v2 v2-x1 v1-v3 v3-w2 v3-v4 v2-v4 v4-x2 v3-v5 v4-v5 v5-x3 v5-e2", PATH);
    P.road("b0-b1-b2-b3-b4 e0-e1-e2-e3-e4", AVE);
    return P.map({
      name: "shipai", place: ["石牌村", "Shipai", "广州", "Guangzhou"], rivers: [],
      signs: [["天河路", "b0-b1"], ["中山大道", "b3-b4"], ["黄埔大道", "e0-e1"], ["天河东路", "b0-c0"], ["石牌西路", "w1-w2"], ["石牌东路", "x2-x3"]], waters: [],
      shops: "a0-a1 b0-b1 b1-b2 b2-b3 b3-b4 c0-w2 x2-c4 x3-d4 e0-e1 e1-e2 e3-e4 v3-v4", bus: ["b0-b1-b2-b3-b4", "e0-e1-e2-e3-e4"],
      start: ["c0-w2", "w2-v3"], rivals: ["b4-b3", "e4-e3", "a0-a1"]
    });
  })();

  /* 上海 五角场: five big roads run into one ring, and 国定路 goes round the outside. No bus gets through without the ring */
  CK.WUJIAO = (function () {
    var P = plan("t0 8,40 t1 53,32 t2 90,28 t3 124,25 t4 152,25  r0 64,58 r1 88,60 r2 104,78 r3 101,102 r4 86,119 r5 61,118 r6 44,99 r7 46,75 " +
      "x1 128,66 x2 152,55  o1 131,97 o2 152,91 o3 152,130 o4 131,130  g0 13,109 g1 46,147 g2 97,150  s0 8,146 s1 36,171 s2 106,171 s3 152,171");
    P.road("t0-t1-t2-t3-t4-x2 r0-r1-r2 r3-r4-r5 r6-r7-r0 t2-r1 t3-x1-o1-o2 x2-o2-o3-s3 o1-o4-o3 o4-g2-g1-g0-t0 g0-s0-s1-s2-s3");
    P.road("g0-r6", WIDE); P.road("t1-r0 r5-g1-s1 r5-r6 s2-g2-r4 r3-r2-x1-x2", AVE);
    P.roads.forEach(function (e) { var n = [e.a, e.b], k = P.pair("r0-r7-r6-r5"), q = P.pair("r4-r3"); if (k.indexOf(n[0]) >= 0 && k.indexOf(n[1]) >= 0 || q.indexOf(n[0]) >= 0 && q.indexOf(n[1]) >= 0) e.ave = true; });
    return P.map({
      name: "wujiao", place: ["五角场", "Wujiao", "上海", "Shanghai"], rivers: [], hub: [75, 89, 16],
      signs: [["政通路", "t0-t1"], ["淞沪路", "t1-r0"], ["国和路", "t3-x1"], ["翔殷路", "x1-x2"], ["邯郸路", "g0-r6"], ["四平路", "r5-g1"], ["黄兴路", "r4-g2"], ["国定路", "g0-g1"], ["国定路", "g1-g2"], ["安波路", "o1-o2"]], waters: [],
      shops: "t0-t1 t1-t2 t2-t3 t3-t4 g0-r6 o1-o2 o4-o3 g1-g2 s1-s2 s2-s3 g2-o4", bus: ["t1-r0-r7-r6-r5-g1-s1", "s2-g2-r4-r3-r2-x1-x2"],
      start: ["g1-g2", "g2-o4"], rivals: ["t4-t3", "s3-s2", "t0-t1"]
    });
  })();

  /* 重庆 解放碑: a point of land between two rivers, 嘉陵江 above and 长江 below. Every long street climbs to 朝天门 at its tip; what
     crosses them is short and steep, and part of it is stairs */
  CK.JIEFANG = (function () {
    var P = plan("a0 8,42 a1 52,37 a2 96,29 a3 140,25  b0 22,68 b1 72,56 b2 98,59 b3 127,66  c0 55,84 c2 84,96 c3 39,107  d0 26,134 d1 61,121 " +
      "e0 59,157 e1 97,126 e2 121,97  g0 87,171 g1 124,136 g2 146,98 g3 152,60  w1 8,98 w2 8,165");
    P.road("a0-b0 a2-b2 b0-b1-a2 b0-c0-c2 c3-c0-b1-b2-b3 d0-c3-d1 b0-w1-d0 d0-w2 d1-e0 e0-g0 a3-g3 w1-w2 a0-a1-a2-a3"); P.road("g0-g1-g2-g3", WIDE);
    P.road("a1-b1 c2-e1 e1-g1 e2-g2 b0-c3", WALK); P.road("d0-d1-c2-b2-a3 w2-e0-e1-e2-b3-a3", AVE);
    return P.map({
      name: "jiefang", place: ["解放碑", "Jiefangbei", "重庆", "Chongqing"], rivers: [[26, [-6, 18], [50, 13], [100, 5], [140, -2]], [30, [175, 52], [170, 100], [146, 144], [108, 183]]],
      signs: [["嘉滨路", "a0-a1"], ["临江路", "b0-b1"], ["沧白路", "b1-a2"], ["民族路", "c0-b1"], ["邹容路", "c0-c2"], ["新华路", "d1-c2"], ["新华路", "b2-a3"], ["中华路", "c3-d1"], ["民权路", "d0-c3"], ["解放东路", "e0-e1"], ["陕西路", "b3-a3"], ["长滨路", "g0-g1"]],
      waters: [["嘉陵江", 40, 15, 10, -2], ["长江", 142, 151, -7, 10]],
      shops: "a0-a1 a1-a2 a2-a3 c0-c2 d0-d1 d1-c2 c2-b2 w2-e0 e0-e1 g0-g1", bus: ["d0-d1-c2-b2-a3", "w2-e0-e1-e2-b3-a3"],
      start: ["d0-d1", "d1-c2"], rivals: ["a3-a2", "g0-e0", "a0-a1"]
    });
  })();

  /* 广州 珠江新城: 花城广场 is the long square in the middle, where nobody rides; south of 临江大道 lies 珠江, with a bridge at either
     side and one between them for walkers, and the tower stands on the other bank */
  CK.ZHUJIANG = (function () {
    var P = plan("a0 8,25 a1 48,26 a2 78,27 a3 108,28 a4 152,30  b0 8,58 b1 48,59 b2 78,60 b3 108,61 b4 152,64  c0 8,91 c1 48,92 c2 78,93 c3 108,95 c4 152,99 " +
      "d0 8,138 d1 44,134 d2 100,131 d4 152,137  e0 8,171 e1 48,171 e2 100,171 e4 152,171");
    P.road("a0-a1-a2-a3-a4 c0-c1-c2-c3-c4 d0-d1-d2-d4 e0-e1-e2-e4 a1-b1-c1 a3-b3-c3 d2-e2"); P.road("a4-b4-c4-d4-e4", WIDE);
    P.road("a0-b0-c0-d0-e0 b0-b1-b2-b3-b4", AVE); P.road("a2-b2-c2 c1-d1 a1-b2 b2-c3 d1-e1", WALK);
    return P.map({
      name: "zhujiang", place: ["珠江新城", "Zhujiang", "广州", "Guangzhou"], rivers: [[18, [-4, 114], [50, 112], [100, 112], [164, 119]]], lawns: [[54, 32, 48, 22], [54, 65, 48, 22]],
      signs: [["黄埔大道", "a0-a1"], ["花城大道", "b0-b1"], ["临江大道", "c0-c1"], ["阅江西路", "d2-d4"], ["新港中路", "e2-e4"], ["广州大道", "b0-c0"], ["冼村路", "a3-b3"], ["猎德大道", "b4-c4"]],
      waters: [["珠江", 96, 112, 14, 0]],
      shops: "a0-a1 a3-a4 b0-b1 b3-b4 c0-c1 c3-c4 d0-d1 d2-d4 e0-e1 e2-e4", bus: ["a0-b0-c0-d0-e0", "b0-b1-b2-b3-b4"],
      start: ["b0-b1", "b1-c1"], rivals: ["a4-a3", "e4-e2", "a0-a1"]
    });
  })();

  /* 北京 学院路: one road and the universities on both sides of it: 林大 and 农大, 矿大 and 北语, 地大 and 北科, 北航 and 北医. No
     rider gets through a gate: inside you walk. North of 清华东路 it is called 学清路 */
  CK.XUEYUAN = (function () {
    var P = plan("a0 8,25 a1 43,25 a2 78,25 a3 115,25 a4 152,25  b0 8,60 b1 43,60 b2 79,60 b3 115,59 b4 152,59  c0 8,98 c1 44,98 c2 80,97 c3 116,96 c4 152,95 " +
      "d0 8,135 d1 44,134 d2 81,134 d3 117,133 d4 152,133  e0 8,171 e1 45,171 e2 83,171 e3 118,171 e4 152,171");
    P.road("a0-a1-a2-a3-a4 c0-c1-c2-c3-c4 e0-e1-e2-e3-e4 a0-b0-c0-d0-e0 a4-b4-c4-d4-e4 b3-c3"); P.road("d0-d1-d2-d3-d4", WIDE);
    P.road("a2-b2-c2-d2-e2 b0-b1-b2-b3-b4", AVE); P.road("a1-b1-c1-d1-e1 a3-b3 c3-d3-e3", WALK);
    return P.map({
      name: "xueyuan", place: ["学院路", "Xueyuan", "北京", "Beijing"], rivers: [[6, [116, -6], [138, 12], [164, 44]]],
      lawns: [[14, 31, 55, 19], [89, 31, 57, 19], [14, 70, 55, 22], [14, 104, 57, 23], [91, 103, 55, 23], [14, 142, 57, 23], [92, 141, 54, 24]],
      signs: [["学清路", "a2-b2"], ["清华东路", "b0-b1"], ["成府路", "c0-c1"], ["志新路", "c3-c4"], ["北四环", "d0-d1"], ["知春路", "e0-e1"], ["北土城西路", "e2-e4"], ["学院路", "b2-c2"], ["学院路", "c2-d2"], ["王庄路", "b0-c0"], ["花园路", "d4-e4"]],
      waters: [["林大", 25, 41, 9, 0], ["农大", 98, 41, 9, 0], ["矿大", 25, 81, 9, 0], ["北语", 60, 81, 9, 0], ["地大", 60, 115, 9, 0], ["北科", 99, 115, 9, 0], ["北航", 60, 149, 9, 0], ["北医", 100, 149, 9, 0]],
      shops: "a0-a1 a1-a2 a2-a3 a3-a4 b3-b4 c2-c3 c3-c4 e0-e1 e3-e4 d3-d4", bus: ["a2-b2-c2-d2-e2", "b0-b1-b2-b3-b4"],
      start: ["c2-c3", "c3-c4"], rivals: ["a4-a3", "e4-e3", "a0-a1"]
    });
  })();

  /* 深圳 华强北: straight streets full of counters, 深南中路 below them, and 华强北路 itself, where only walkers go */
  CK.HUAQIANG = (function () {
    var P = plan("a0 8,25 a2 60,25 a3 88,25 a4 121,25 a5 152,25  b0 8,58 b2 60,58 b3 88,58 b4 121,58 b5 152,57  c0 8,91 c1 34,91 c2 60,91 c3 89,90 c4 121,90 c5 152,90 " +
      "d0 8,131 d1 34,130 d2 61,130 d3 89,130 d4 121,129 d5 152,128  e0 8,171 e2 61,166 e3 89,166 e4 119,164 e5 152,158");
    P.road("a0-a2-a3-a4-a5 b0-b2-b3-b4-b5 c0-c1-c2-c3-c4-c5 e0-e2-e3-e4-e5 a0-b0-c0-d0-e0 c1-d1 a3-b3-c3-d3-e3 a4-b4-c4 d4-e4 d2-e2");
    P.road("a2-b2-c2-d2 c4-d4", WALK); P.road("d0-d1-d2-d3-d4-d5 a5-b5-c5-d5-e5", AVE);
    return P.map({
      name: "huaqiang", place: ["华强北", "Huaqiang", "深圳", "Shenzhen"], rivers: [],
      signs: [["红荔路", "a0-a2"], ["振兴路", "b0-b2"], ["振华路", "c3-c4"], ["深南中路", "d3-d4"], ["福华路", "e0-e2"], ["南园路", "e3-e4"], ["华富路", "b0-c0"], ["中航路", "c1-d1"], ["华强北路", "b2-c2"], ["华发北路", "b3-c3"], ["上步中路", "b5-c5"], ["华强南路", "d2-e2"]], waters: [],
      shops: "a0-a2 a3-a4 a4-a5 b0-b2 b2-b3 b3-b4 c0-c1 c3-c4 d0-d1 d3-d4 e0-e2 e3-e4", bus: ["d0-d1-d2-d3-d4-d5", "a5-b5-c5-d5-e5"],
      start: ["c0-c1", "c1-c2"], rivals: ["a5-a4", "e5-e4", "a0-a2"]
    });
  })();

  /* 成都 春熙路: the old town lies askew, and so does everything in it. 春熙路 and 太古里 are for walkers, 府河 bends past in the east */
  CK.CHUNXI = (function () {
    var P = plan("a0 8,30 a1 40,27 a2 84,25 h0 115,33 a3 150,45  b0 8,61 b1 35,62 b2 66,69 b3 90,76 b4 115,83 b5 152,95  m0 31,87 n0 59,95 t0 88,104 k0 112,110 " +
      "c0 8,101 c1 29,109 c2 52,118 c3 85,130 c4 110,138 c5 152,148  g0 8,135 f1 43,145 d1 36,171 d2 78,171 d3 105,171 d4 152,171");
    P.road("a0-a1-a2 a0-b0-c0-g0-f1 a1-b1 a2-h0-a3 h0-b4 a3-b5-c5 b3-t0-c3-d2 b4-k0-c4-d3 d1-d2-d3-d4-c5 c0-c1-c2-c3-c4-c5"); P.road("b1-m0-c1 m0-n0 t0-k0", WALK);
    P.road("a2-b2-n0-c2-f1-d1 b0-b1-b2-b3-b4-b5", AVE);
    return P.map({
      name: "chunxi", place: ["春熙路", "Chunxi Rd", "成都", "Chengdu"], rivers: [[10, [163, -4], [149, 30], [134, 88], [132, 116], [129, 144], [124, 186]]],
      signs: [["总府路", "b0-b1"], ["大慈寺路", "b4-b5"], ["红星路", "a2-b2"], ["红星路", "f1-d1"], ["春熙路", "b1-m0-c1"], ["东大街", "c2-c3"], ["东大街", "c4-c5"], ["纱帽街", "b3-t0-c3"], ["武成大街", "a2-h0"]], waters: [["府河", 139, 66, -2, 10]],
      shops: "a0-a1 a1-a2 h0-a3 b2-b3 b3-b4 c0-c1 c2-c3 c3-c4 g0-f1 d1-d2 d2-d3 d3-d4", bus: ["a2-b2-n0-c2-f1-d1", "b0-b1-b2-b3-b4-b5"],
      start: ["g0-f1", "f1-d1"], rivals: ["a3-h0", "d3-d2", "a0-a1"]
    });
  })();

  /* 杭州 湖滨: 西湖 in the west, 湖滨路 along it for walkers, 南山路 round its corner, and 延安路 and 中河路 straight through the town */
  CK.HUBIN = (function () {
    var P = plan("a0 10,25 a1 50,25 a2 86,26 a3 113,27 a4 151,28  b0 25,70 b1 51,70 b2 81,69 b3 114,68 b4 151,71  c0 28,111 c1 53,112 c2 80,110 c3 116,109 c4 152,111 " +
      "d0 17,141 d1 54,142 d2 81,142 d3 117,140 d4 152,141  e0 9,171 e1 55,171 e2 82,171 e3 119,171 e4 152,171");
    P.road("b0-b1-b2-b3-b4 c0-c1-c2-c3-c4 d0-d1-d2-d3-d4 e0-e1-e2-e3-e4 a0-b0 a2-b2-c2-d2-e2 c0-d0-e0 a4-b4-c4-d4-e4"); P.road("b0-c0", WALK); P.road("a3-b3-c3-d3-e3", WIDE);
    P.road("a1-b1-c1-d1-e1 a0-a1-a2-a3-a4", AVE);
    return P.map({
      name: "hubin", place: ["湖滨", "Hubin", "杭州", "Hangzhou"], rivers: [[44, [-16, 34], [-6, 70], [-3, 112], [-14, 142], [-22, 184]], [4, [122, -4], [125, 90], [130, 184]]],
      signs: [["庆春路", "a1-a2"], ["平海路", "b1-b2"], ["解放路", "c2-c3"], ["开元路", "d1-d2"], ["西湖大道", "e1-e2"], ["湖滨路", "b0-c0"], ["南山路", "c0-d0"], ["延安路", "b1-c1"], ["浣纱路", "b2-c2"], ["中河中路", "b3-c3"]],
      waters: [["西湖", 8, 84, 0, 11]],
      shops: "a0-a1 a1-a2 a3-a4 b1-b2 b2-b3 c1-c2 c3-c4 d1-d2 d3-d4 e0-e1 e1-e2 e3-e4", bus: ["a1-b1-c1-d1-e1", "a0-a1-a2-a3-a4"],
      start: ["d0-d1", "d1-d2"], rivals: ["a4-a3", "e4-e3", "a0-a1"]
    });
  })();

  /* 西安 钟楼: four big streets meet round the bell tower, inside the wall. The lanes behind the drum tower are for walkers, and the way
     south goes out through 永宁门 */
  CK.ZHONGLOU = (function () {
    var P = plan("a0 8,25 a1 35,25 a2 80,25 a3 124,25 a4 152,25  b0 8,57 b1 35,57 h0 58,58 b2 80,55 b3 124,55 b4 152,55  n0 80,79 w0 60,98 s0 80,117 e9 100,98  c0 8,98 c1 35,98 c3 125,98 c4 152,98 " +
      "d0 8,143 d1 36,143 d2 80,142 d3 125,142 d4 152,142  e0 8,171 e1 37,171 e2 80,171 e3 125,171 e4 152,171");
    P.road("a0-a1-a2-a3-a4 b0-b1 h0-b2-b3-b4 a0-b0-c0-d0-e0 a1-b1-c1-d1-e1 a3-b3-c3-d3-e3 a4-b4-c4-d4-e4 d0-d1-d2-d3-d4"); P.road("e0-e1-e2-e3-e4", WIDE);
    P.road("b1-h0-w0", WALK); P.road("a2-b2-n0-w0-s0-d2-e2 c0-c1-w0 s0-e9-c3-c4 e9-n0", AVE);
    return P.map({
      name: "zhonglou", place: ["钟楼", "Bell Tower", "西安", "Xi'an"], rivers: [[2, [-4, 160], [164, 160]]], wall: 153, hub: [80, 98],
      signs: [["莲湖路", "a1-a2"], ["西五路", "a2-a3"], ["西新街", "b2-b3"], ["西大街", "c0-c1"], ["东大街", "c3-c4"], ["南院门", "d1-d2"], ["东木头市", "d2-d3"], ["环城南路", "e2-e3"], ["北大街", "a2-b2"], ["南大街", "s0-d2"], ["北院门", "h0-w0"], ["端履门", "c3-d3"], ["解放路", "b4-c4"], ["和平路", "c4-d4"]], waters: [],
      shops: "a0-a1 a1-a2 a2-a3 a3-a4 b0-b1 b2-b3 c0-c1 c3-c4 d0-d1 d1-d2 d2-d3 d3-d4", bus: ["a2-b2-n0-w0-s0-d2-e2", "c0-c1-w0-s0-e9-c3-c4"],
      start: ["d0-d1", "d1-d2"], rivals: ["a4-a3", "e4-e3", "a0-a1"]
    });
  })();

  /* 长沙 五一广场: 湘江 in the west with the bridge that 五一大道 crosses it on, and south of 解放西路 the walkers' streets, 太平街, 坡子街
     and 黄兴南路 */
  CK.WUYI = (function () {
    var P = plan("a0 29,25 a1 80,25 a2 115,27 a3 147,30  b0 24,60 b1 47,60 b2 80,61 b3 115,62 b4 151,64  c0 22,92 c1 47,92 c2 81,93 c3 114,95 c4 152,98 " +
      "p0 22,116 p1 47,117 p2 81,119  d0 24,141 d1 48,141 d2 81,143 d3 113,146 d4 152,153  e0 27,171 e2 82,171 e3 112,171");
    P.road("a0-a1-a2-a3 c0-c1-c2-c3-c4 p0-p1 d0-d1-d2-d3-d4 e0-e2-e3-d4 a1-b2-c2 c1-p1-d1"); P.road("a0-b0-c0-p0-d0-e0 a3-b4-c4-d4", WIDE);
    P.road("b1-c1 p1-p2 c2-p2-d2-e2", WALK); P.road("b0-b1-b2-b3-b4 a2-b3-c3-d3-e3", AVE);
    return P.map({
      name: "wuyi", place: ["五一广场", "Wuyi Sq", "长沙", "Changsha"], rivers: [[26, [6, -4], [2, 60], [0, 100], [1, 140], [4, 184]]], lawns: [[87, 32, 18, 19]],
      signs: [["中山路", "a2-a3"], ["五一大道", "b3-b4"], ["解放西路", "c1-c2"], ["坡子街", "p1-p2"], ["人民西路", "d3-d4"], ["西湖路", "e0-e2"], ["湘江中路", "b0-c0"], ["太平街", "b1-c1"], ["黄兴中路", "a1-b2"], ["黄兴南路", "c2-p2-d2"], ["蔡锷中路", "b3-c3"], ["芙蓉中路", "b4-c4"]],
      waters: [["湘江", 7, 90, 0, 11]],
      shops: "a0-a1 a1-a2 a2-a3 b1-b2 b3-b4 c0-c1 c1-c2 c2-c3 c3-c4 d1-d2 d2-d3 d3-d4 e0-e2", bus: ["b0-b1-b2-b3-b4", "a2-b3-c3-d3-e3"],
      start: ["e0-e2", "e2-e3"], rivals: ["a3-a2", "e3-d4", "a0-a1"]
    });
  })();

  /* every map, and the first day it can come up */
  CK.TOWNS = [["GUOMAO", 1], ["BUND", 5], ["WUDAOKOU", 6], ["SHIPAI", 10], ["HUAQIANG", 12], ["CHUNXI", 14], ["HUBIN", 16], ["JIEFANG", 18], ["XUEYUAN", 20], ["WUJIAO", 22], ["ZHONGLOU", 24], ["WUYI", 26], ["ZHUJIANG", 28]];

  /* the line a bus drives: through its points from one edge of the picture to the other, with the corners rounded off. `at` gives
     the place and the direction so many pixels along it, `on` how far along each of its points lies */
  CK.line = function (map, list) {
    var p = list.map(function (i) { return map.nodes[i]; }), pts = [], S = [0], i, k;
    function unit(a, b) { var x = b[0] - a[0], y = b[1] - a[1], l = Math.sqrt(x * x + y * y); return [x / l, y / l, l]; }
    function out(a, b) { var u = unit(b, a), q = [a[0], a[1]]; while (q[0] > 0 && q[1] > 0 && q[0] < map.w && q[1] < map.h) { q[0] += u[0]; q[1] += u[1]; } return q; }
    p = [out(p[0], p[1])].concat(p, [out(p[p.length - 1], p[p.length - 2])]);
    pts.push(p[0]);
    for (i = 1; i + 1 < p.length; i++) {
      var a = unit(p[i], p[i - 1]), b = unit(p[i], p[i + 1]);
      if (a[0] * b[0] + a[1] * b[1] < -0.999) { pts.push(p[i]); continue; }
      for (k = 0; k <= 6; k++) { var t = k / 6, u = (1 - t) * (1 - t) * 8, v = t * t * 8; pts.push([p[i][0] + a[0] * u + b[0] * v, p[i][1] + a[1] * u + b[1] * v]); }
    }
    pts.push(p[p.length - 1]);
    for (i = 1; i < pts.length; i++) S.push(S[i - 1] + unit(pts[i - 1], pts[i])[2]);
    function at(d) {
      for (var i = 1; i < pts.length - 1 && S[i] <= d; i++) ;
      var u = unit(pts[i - 1], pts[i]), e = d - S[i - 1]; return { x: pts[i - 1][0] + u[0] * e, y: pts[i - 1][1] + u[1] * e, hx: u[0], hy: u[1] };
    }
    var end = S[S.length - 1], on = list.map(function (n) {
      var q = map.nodes[n], best = 1e9, d = 0; for (var e = 0; e <= end; e++) { var z = at(e), l = (z.x - q[0]) * (z.x - q[0]) + (z.y - q[1]) * (z.y - q[1]); if (l < best) { best = l; d = e; } } return d;
    });
    return { nodes: list, at: at, on: on, end: end, from: p[0], to: p[p.length - 1] };
  };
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
