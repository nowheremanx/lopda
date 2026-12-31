/* For sdk/dev.html (MIT): three made-up cities, the stand-in for PAD.streets.pick() when no network is wanted. They have
   only the shape of the real thing (two carriageways, side roads, small streets, a crooked old town); no map data was copied.
   A copy of experiments/street-game/fake-cities.js, kept here so the harness does not depend on an experiment. */
function fakeCities() {
  "use strict";
  var seed = 7; function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
  function bend(a, b, wobble) {
    var p = [], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 90)), i;
    for (i = 0; i <= n; i++) p.push([a[0] + (b[0] - a[0]) * i / n + (i && i < n ? (rnd() - 0.5) * wobble : 0), a[1] + (b[1] - a[1]) * i / n + (i && i < n ? (rnd() - 0.5) * wobble : 0)]);
    return p;
  }
  /* cut into pieces, as the data comes */
  function add(out, kind, name, p) { for (var i = 0; i + 1 < p.length; i += 2) out.push({ kind: kind, name: name, points: p.slice(i, i + 3) }); }
  function road(out, kind, name, a, b, gap, wobble) {
    var l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, p = bend(a, b, wobble || 0);
    (gap ? [-gap / 2, gap / 2] : [0]).forEach(function (g) { var q = p.map(function (c) { return [c[0] + nx * g, c[1] + ny * g]; }); if (g > 0) q.reverse(); add(out, kind, name, q); });
  }
  var big = [], grid = [], old = [], i, a, b;
  /* wide blocks, a ring road with side roads, small streets inside */
  [["trunk", "东三环", 0, 34], ["trunk", "东三环", 10, 90], ["primary", "西大望路", 1150, 26], ["secondary", "金桐东路", 430, 0], ["tertiary", "光华路", 760, 0], ["secondary", "东大桥路", -760, 18], ["primary", "建国门外大街", -1700, 30]].forEach(function (r) { road(big, r[0], r[1], [r[2] - 40, -2000], [r[2] + 30, 2000], r[3], 14); });
  [["primary", "朝阳路", -1000, 28], ["secondary", "光华路", -470, 12], ["primary", "建国路", 40, 40], ["primary", "建国路", 50, 95], ["trunk", "通惠河北路", 620, 30], ["secondary", "广庄路", 1300, 14], ["primary", "朝阳北路", -1650, 24]].forEach(function (r) { road(big, r[0], r[1], [-2200, r[2] + 20], [2200, r[2] - 15], r[3], 16); });
  for (i = 0; i < 60; i++) { a = (rnd() - 0.5) * 3200; b = (rnd() - 0.5) * 3000; if (rnd() < 0.5) road(big, "residential", "小街" + i, [a, b], [a + 260 + rnd() * 200, b + rnd() * 30], 0, 10); else road(big, "residential", "小巷" + i, [a, b], [a + rnd() * 30, b + 240 + rnd() * 200], 0, 10); }
  /* a tight turned grid with one road across it */
  var C = Math.cos(0.5), S = Math.sin(0.5); function turn(x, y) { return [x * C - y * S, x * S + y * C]; }
  for (i = -12; i <= 12; i++) road(grid, i % 4 ? "secondary" : "primary", "Avenue " + (i + 13), turn(i * 270, -2600), turn(i * 270, 2600), 0, 0);
  for (i = -34; i <= 34; i++) road(grid, i % 8 ? "residential" : "primary", "Street " + (i + 35), turn(-3000, i * 80), turn(3000, i * 80), 0, 0);
  road(grid, "secondary", "Broadway", turn(500, -2600), turn(-600, 2600), 0, 30);
  /* an old town: rings and spokes, nothing straight */
  for (i = 0; i < 11; i++) { a = i * Math.PI * 2 / 11 + rnd() * 0.25; road(old, i % 3 ? "tertiary" : "primary", "Spoke " + i, [Math.cos(a) * 60, Math.sin(a) * 60], [Math.cos(a + 0.2) * 1900, Math.sin(a + 0.2) * 1900], i % 3 ? 0 : 18, 60); }
  [140, 330, 560, 820, 1150, 1500].forEach(function (r, k) { var p = []; for (var t = 0; t <= 40; t++) { var w = t * Math.PI / 20; p.push([Math.cos(w) * r * (1 + 0.08 * Math.sin(3 * w + k)), Math.sin(w) * r * (1 + 0.06 * Math.cos(2 * w + k))]); } add(old, k % 2 ? "secondary" : "residential", "Ring " + k, p); });
  for (i = 0; i < 70; i++) { a = rnd() * 6.28; b = 200 + rnd() * 1200; road(old, "residential", "Lane " + i, [Math.cos(a) * b, Math.sin(a) * b], [Math.cos(a) * b + (rnd() - 0.5) * 420, Math.sin(a) * b + (rnd() - 0.5) * 420], 0, 30); }
  /* a canal and two parks for the first; for the old town a wide river that bends, with a road on either bank */
  function band(at, wide, bend) { var up = [], low = []; for (var x = -2400; x <= 2400; x += 100) { var y = at + bend * Math.sin(x / 700); up.push([x, y - wide / 2]); low.unshift([x, y + wide / 2]); } return up.concat(low); }
  function middle(at, bend) { var p = []; for (var x = -2400; x <= 2400; x += 100) p.push([x, at + bend * Math.sin(x / 700)]); return p; }
  [-85, 85].forEach(function (d) { add(old, "primary", d < 0 ? "Quai Nord" : "Quai Sud", middle(230 + d, 90)); });
  function park(x, y, w, h) { return { rings: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]] }; }
  return {
    big: { streets: big, lines: [{ name: "通惠河", points: middle(960, 20) }], water: [{ rings: [band(960, 34, 20)] }], green: [park(460, -960, 420, 440), park(-700, 80, 330, 330)], lakes: [],
      marks: [{ what: "loop", name: "A", at: [250, -600], famous: true }, { what: "vase", name: "B", at: [230, -200], famous: true }, { what: "station", name: "C", at: [-60, 90] }, { what: "museum", name: "D", at: [700, 300] }, { what: "temple", name: "E", at: [-1000, -700] }] },
    grid: { streets: grid, green: [{ rings: [[turn(270, 240), turn(540, 240), turn(540, 640), turn(270, 640)]] }], marks: [{ what: "spire", name: "F", at: turn(130, -100), famous: true }] },
    old: { streets: old, lines: [{ name: "La Seine", points: middle(230, 90) }], water: [{ rings: [band(230, 130, 90)] }], marks: [{ what: "twins", name: "G", at: [120, 380], famous: true }, { what: "church", name: "H", at: [-200, -200] }] }
  };
}
/* PAD.streets.places as the handheld gives it (runtime/apps/places.js, names from runtime/strings.js): [id, 中文, English] */
fakeCities.PLACES = [["here", "我这里", "Where I am"], ["guomao", "北京国贸", "Guomao, Beijing"], ["qianmen", "北京前门", "Qianmen, Beijing"], ["bund", "上海外滩", "The Bund, Shanghai"],
  ["lujiazui", "上海陆家嘴", "Lujiazui, Shanghai"], ["zhujiang", "广州珠江新城", "Zhujiang New Town, Guangzhou"], ["huaqiang", "深圳华强北", "Huaqiangbei, Shenzhen"], ["chunxi", "成都春熙路", "Chunxi Road, Chengdu"],
  ["jiefangbei", "重庆解放碑", "Jiefangbei, Chongqing"], ["xian", "西安钟楼", "Bell Tower, Xi'an"], ["hubin", "杭州湖滨", "Hubin, Hangzhou"], ["xinjiekou", "南京新街口", "Xinjiekou, Nanjing"],
  ["central", "香港中环", "Central, Hong Kong"], ["taipei", "中国台北西门町", "Ximending, Taipei"], ["shibuya", "东京涩谷", "Shibuya, Tokyo"], ["midtown", "纽约曼哈顿中城", "Midtown, New York"], ["paris", "巴黎西岱岛", "Île de la Cité, Paris"], ["london", "伦敦威斯敏斯特", "Westminster, London"]];
if (typeof module === "object") module.exports = fakeCities;
