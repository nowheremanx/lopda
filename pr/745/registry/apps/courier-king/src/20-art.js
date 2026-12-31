/* 单王: the pictures. Small things are rows of tones (0 ink, 1 dark, 2 mid, 3 paper, . clear); the street is painted
   once, from the map's own points and roads, into one big sprite. */
var ART = {}, STREETS = {};
(function () {
  "use strict";
  /* you: a pale helmet with a pennant, a pale box. 小飞: a dark helmet with two horns, a dark box */
  var side = [
    ".......0000..",
    "......033330.",
    "00000.033000.",
    "033330.0330..",
    "0333300111...",
    "03333011110..",
    "0333301101100",
    "0000000110.0.",
    ".00111111100.",
    "0000111110000",
    "0330.000.0330",
    ".00.......00."
  ], back = [
    "...000...",
    "..03330..",
    "..03330..",
    "000000000",
    "033333330",
    "033333330",
    "033333330",
    "033333330",
    "000000000",
    "0.01110.0",
    "...000...",
    "...000...",
    "....0...."
  ], front = [
    "...000...",
    "..03330..",
    ".0333330.",
    ".0000000.",
    "..03330..",
    "000111000",
    "0.01110.0",
    "..01110..",
    "..03330..",
    "..00300..",
    "...000...",
    "...000...",
    "....0...."
  ];
  function dark(rows) { return rows.map(function (r, y) { return r.replace(/3/g, function () { return "1"; }); }); }
  function horns(rows, a, b) { var up = "", n = rows[0].length; for (var i = 0; i < n; i++) up += i === a || i === b ? "0" : "."; return [up].concat(rows); }
  /* 老周's straw hat and 学霸's aerial go on the same dark rider */
  function over(rows, at, hat) { return rows.map(function (r, y) { var h = hat[y]; if (!h) return r; return r.split("").map(function (c, x) { var q = h[x - at]; return q && q !== " " ? q : c; }).join(""); }); }
  function aerial(rows, x) { var n = rows[0].length, dot = "", pole = ""; for (var i = 0; i < n; i++) { dot += i === x ? "3" : Math.abs(i - x) === 1 ? "0" : "."; pole += i === x ? "0" : "."; } return [pole, dot, pole].concat(rows); }
  /* a bright edge. Paper is kept for what is yours: you, the food you may take, the doors you ride to. The street,
     the bus and the others have none of it, so an eye that has lost you finds you by the light alone. */
  function edge(rows) {
    var w = rows[0].length, h = rows.length, out = [];
    function at(x, y) { return x >= 0 && y >= 0 && x < w && y < h && rows[y][x] !== "."; }
    for (var y = -1; y <= h; y++) { var r = ""; for (var x = -1; x <= w; x++) r += at(x, y) ? rows[y][x] : at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? "3" : "."; out.push(r); }
    return out;
  }
  /* another box on the same rider: rows laid over his, from row y down */
  var NONE = ".............";
  function box(rows, y, over) { return rows.map(function (r, i) { var b = over[i - y]; return b ? b + r.slice(b.length) : r; }); }
  var BIKE = ["0000000.........", "0333330..0000...", "0000000.....0...", "0333330....0330.", "0330030....0330.", "0333330.....0...", "00000000....00..", ".0111110....010.", "01111110....0110", "0111111000000110", "0000011111111100", ".000.0000000000.", "03330.....03330.", "03030.....03030.", "03330.....03330.", ".000.......000.."];       /* the app's icon, the same bike */
  ART = LoGame.sprites({
    side: edge(side), back: edge(back), front: edge(front),
    /* the same with another box, by what it holds: a small one, a tall one, and two strapped together */
    sideBox0: edge(box(side, 2, [".....", "00000"])), sideBox2: edge(box(side, 0, ["00000", "03330", "03330"])), sideBox3: edge(box([NONE, NONE].concat(side), 0, ["00000", "03330", "03330", "00000", "03330"])),
    backBox0: edge(back.map(function (r, y) { return y > 2 && y < 9 ? "." + (y === 3 || y === 8 ? "0000000" : "0333330") + "." : r; })), backBox2: edge(box(back, 2, ["000000000", "033333330"])), backBox3: edge(back.slice(0, 2).concat(["000000000", "033333330", "000000000"], back.slice(4))),
    here: ["00000000000", "03333333330", ".033333330.", "..0333330..", "...03330...", "....030....", ".....0....."],
    side3: over(dark(side), 5, ["  0000 ", "00333300", "00000000"]), back3: over(dark(back), 0, ["..00000..", "003333300", "000000000"]), front3: over(dark(front), 0, ["..00000..", "003333300", "000000000"]),
    side4: aerial(dark(side), 9), back4: aerial(dark(back), 4), front4: aerial(dark(front), 4),
    king: ["0..0..0", "00.0.00", "0333330", "0000000"],
    side2: horns(dark(side), 7, 11), back2: horns(dark(back), 2, 6), front2: horns(dark(front).map(function (r, y) { return y === 4 ? "..03330.." : r; }), 2, 6),
    /* on foot, the box on your back; two steps */
    walk: edge(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "..010.0..", "..00.00.."]), walk1: edge(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "...0010..", "...0.00.."]), walk2: dark(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "..010.0..", "..00.00.."]), walk3: dark(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "...0010..", "...0.00.."]),
    down: edge(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]), down2: dark(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]),
    /* an order waiting at a shop */
    order: [
      "..000000000..", ".03333333330.", "0333330333330", "0333303033330", "0333000003330", "0333011103330", "0333011103330", "0333011103330", "0333000003330", "0333333333330", ".03333333330.", "..000333000..", "....03330....", ".....030.....", "......0......"],
    /* the same with its price in it (day two on); junk is dull inside, gold wears a crown */
    price: [
      "..0000000000000..", ".033333333333330.", "03333333333333330", "03333333333333330", "03333333333333330", "03333333333333330", "03333333333333330", "03333333333333330",
      "03333333333333330", "03333333333333330", "03333333333333330", "03333333333333330", ".033333333333330.", "..0000033300000..", "......03330......", ".......030.......", "........0........"],
    junk: [
      "..0000000000000..", ".033333333333330.", "03322222222222330", "03222222222222230", "03222222222222230", "03222222222222230", "03222222222222230", "03222222222222230",
      "03222222222222230", "03222222222222230", "03222222222222230", "03322222222222330", ".033333333333330.", "..0000033300000..", "......03330......", ".......030.......", "........0........"],
    /* 催命鬼: the same bubble, black: the one that will not wait */
    nag: [
      "..3333333333333..", ".300000000000003.", "30000000000000003", "30000000000000003", "30000000000000003", "30000000000000003", "30000000000000003", "30000000000000003",
      "30000000000000003", "30000000000000003", "30000000000000003", "30000000000000003", ".300000000000003.", "..3333000003333..", "......30003......", ".......303.......", "........3........"],
    pip: ["...0...", "..030..", ".03330.", "0333330", ".03330.", "..030..", "...0..."], pip0: ["...1...", "..1.1..", ".1...1.", "1.....1", ".1...1.", "..1.1..", "...1..."],
    /* a door that waits for your food */
    home: edge([
      "..0000000..", ".000000000.", "00000300000", "00003330000", "00033333000", "00333333300", "00033333000", "00033033000", "00033033000", ".000000000.", "..0000000..", "...00000...", "....000....", ".....0....."]),
    bag: ["..0000..", "..0..0..", "00000000", "03333330", "03300330", "03300330", "03333330", "00000000"],
    /* the same two, narrow, for a box that holds eight */
    bag8: [".0000.", ".0..0.", "000000", "033330", "030030", "030030", "033330", "000000"], slot8: ["......", "......", "1.11.1", "......", "1....1", "......", "......", "1.11.1"],
    slot: ["........", "........", ".1.1.1.1", "........", "1......1", "........", "........", "1.1.1.1."],
    star: ["..0..", ".030.", "03330", ".030.", "..0.."],
    puff: [".33.", "3333", "3333", ".33."], puff1: ["33", "33"],
    crown: ["0.....0.....0", "00...000...00", "030.03330.030", "0330333330330", "0333333333330", "0333333333330", "0000000000000", "0303030303030", "0000000000000"],
    /* at home: a helmet, a dinner */
    /* the bike without you, with the box it has */
    bikeBox0: edge(box(BIKE, 0, [".......", "......."])), bike: edge(BIKE), bikeBox2: edge(box(["0000000.........", "0333330........."].concat(BIKE), 2, ["0333330"])), bikeBox3: edge(["0000000.........", "0333330.........", "0000000.........", "0333330.........", "0333330........."].concat(BIKE)),
    helmet: ["....00000....", "..003333300..", ".03333333330.", ".03333333330.", "0333333333330", "0333333330000", "0000000001110", ".........000."],
    food: ["...1..1..1...", "..1..1..1....", ".............", "0000000000000", "0333333333330", ".03333333330.", "..033333330..", "...0000000..."],
    bowl: ["..1.1..", ".1.1...", "0000000", "0333330", ".03330.", "..000.."],
    cup: ["...0...", "..00000", ".03330.", ".03130.", ".03330.", "..000.."],
    bun: ["...0...", "..030..", ".03330.", "0303030", "0333330", ".00000."],
    skewer: ["0......", ".00....", ".030...", "..000..", "...030.", "....000"],
    burger: [".00000.", "0333330", "0000000", "0111110", "0333330", ".00000."],
    fish: [".000..0", "0333000", "0303330", "0333000", ".000..0", "......."]
  });
  /* the bus, seen from above */
  var BUS = [".000000000000000000000000.", "02222222222222222222222210", "02000020000200002000022110", "02222222222222222222222010", "02211122222211122222222010", "02222222222222222222222010", "02000020000200002000022110", "02222222222222222222222210", ".000000000000000000000000."], turned = {};
  /* the bus as it drives in this direction: turned once and kept, in steps of five degrees */
  ART.busTo = function (hx, hy) {
    var n = (Math.round(Math.atan2(hy, hx) * 36 / Math.PI) + 72) % 72, a = n * Math.PI / 36, c = Math.cos(a), s = Math.sin(a), rows = [], x, y;
    if (turned[n]) return turned[n];
    for (y = -14; y <= 14; y++) { var r = ""; for (x = -14; x <= 14; x++) { var u = Math.round(x * c + y * s + 12.5), v = Math.round(y * c - x * s + 4); r += u >= 0 && v >= 0 && u < 26 && v < 9 ? BUS[v][u] : "."; } rows.push(r); }
    return turned[n] = LoGame.sprite(rows);
  };

  /* ---- the streets: one picture for each map. The ground first, then water and lawns, then the roads, and on what is left the
     houses. `used` marks what is taken, so nothing is ever drawn over a road, a river or a landmark. ---- */
  var SIGNS = null, LAND;
  function street(M, build) {
    var W = M.w, H = M.h, px = new Uint8Array(W * H), used = new Uint8Array(W * H), x, y;
    function put(x, y, t) { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = t; }
    function rect(x, y, w, h, t) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) put(x + i, y + j, t); }
    function free(x, y, w, h) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if (y + j >= H || x + i >= W || x + i < 0 || (y + j >= 0 && used[(y + j) * W + x + i])) return false; return true; }
    function take(x, y, w, h) { for (var j = Math.max(0, y); j < Math.min(H, y + h); j++) for (var i = Math.max(0, x); i < Math.min(W, x + w); i++) used[j * W + i] = 1; }
    function tree(x, y) { rect(x + 1, y, 5, 7, 1); rect(x, y + 1, 7, 5, 1); rect(x + 1, y + 1, 3, 2, 2); put(x + 3, y + 7, 0); put(x + 3, y + 8, 0); rect(x + 4, y + 4, 2, 2, 0); }
    /* a tower seen from the street: straight, dark, rows of windows */
    function tower(x, y, w, h) { rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, h - 1, 1); for (var j = y + 3; j < y + h - 1; j += 3) for (var i = x + 2; i < x + w - 2; i += 2) put(i, j, (i * 3 + j) % 4 ? 0 : 2); }
    /* a picture in rows of tones, put down as it stands: a landmark. Nothing on the street is paper, so they stop at tone 2 */
    function stamp(rows, x, y) { rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) if (r[i] !== ".") put(x + i, y + j, +r[i]); }); take(x - 1, y - 1, rows[0].length + 2, rows.length + 2); }
    /* the roads, and the bus's own on to the edge of the picture, where it comes from */
    var lines = M.avenues.map(function (av) { return CK.line(M, av.nodes); });
    var S = M.roads.map(function (e) { var a = M.nodes[e.a], b = M.nodes[e.b]; return { a: a, b: b, half: e.ave ? 9 : e.wide ? 7 : e.path ? 3 : 5, walk: e.walk }; });
    lines.forEach(function (l) { S.push({ a: l.from, b: M.nodes[l.nodes[0]], half: 9 }, { a: l.to, b: M.nodes[l.nodes[l.nodes.length - 1]], half: 9 }); });
    function near(a, b, x, y) {
      var dx = b[0] - a[0], dy = b[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
      t = t < 0 ? 0 : t > 1 ? 1 : t; dx = x - a[0] - t * dx; dy = y - a[1] - t * dy; return Math.sqrt(dx * dx + dy * dy);
    }
    var far = new Float32Array(W * H).fill(99), foot = new Uint8Array(W * H);        /* how far outside a road, and whether it is one for walkers only */
    S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var d = near(s.a, s.b, x, y) - s.half; if (d < far[y * W + x]) far[y * W + x] = d; } });
    S.forEach(function (s) { if (s.walk) for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (near(s.a, s.b, x, y) <= s.half) foot[y * W + x] = 1; });
    S.forEach(function (s) { if (!s.walk) for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (near(s.a, s.b, x, y) <= s.half) foot[y * W + x] = 0; });
    var t = { M: M, W: W, H: H, put: put, rect: rect, tree: tree, tower: tower, stamp: stamp, free: free, take: take };
    build.ground(t);
    (M.lawns || []).forEach(function (q) { rect(q[0], q[1], q[2], q[3], 1); for (y = q[1]; y < q[1] + q[3]; y++) for (x = q[0]; x < q[0] + q[2]; x++) if ((x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0) put(x, y, 0); });
    /* water: dark, with short waves and a bank */
    M.rivers.forEach(function (r) {
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        var d = 99; for (var i = 1; i + 1 < r.length; i++) d = Math.min(d, near(r[i], r[i + 1], x, y)); d -= r[0] / 2;
        if (d > 2) continue; used[y * W + x] = 1; var k = (x + y * 5) % 17; put(x, y, d > 0 ? 1 : y % 3 === 0 && k < 5 ? k === 2 ? 2 : 1 : 0);
      }
    });
    /* a city wall across the picture, notched along its top; the roads go through it */
    if (M.wall) { rect(0, M.wall - 1, W, 5, 0); rect(0, M.wall, W, 3, 2); for (x = 0; x < W; x += 4) rect(x, M.wall - 2, 2, 2, 2); take(0, M.wall - 3, W, 8); }
    if (M.rail) { for (y = 0; y < H; y++) { rect(M.rail - 4, y, 9, 1, 0); put(M.rail - 3, y, 1); put(M.rail + 3, y, 1); if (y % 4 === 0) rect(M.rail - 2, y, 5, 1, 1); } take(M.rail - 5, 0, 11, H); }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x; if (far[i] > 1) continue; used[i] = 1;
      if (far[i] > 0) put(x, y, 0); else put(x, y, foot[i] ? build.steps && y % 3 === 0 ? 0 : !build.steps && ((x + y * 2) % 6 === 0 || (x * 2 + y) % 6 === 3) ? 1 : 2 : 2);
    }
    /* the line runs over the road, on a bridge */
    if (M.rail) for (y = 0; y < H; y++) if (far[y * W + M.rail] <= 0) { put(M.rail - 4, y, 0); put(M.rail + 4, y, 0); if (y % 4 === 0) rect(M.rail - 3, y, 7, 1, 1); }
    /* a dashed middle on the bus's road */
    lines.forEach(function (l) { for (var d = 0; d < l.end; d++) { if (d % 6 > 2 || l.on.some(function (n) { return Math.abs(n - d) < 13; })) continue; var q = l.at(d); put(Math.round(q.x), Math.round(q.y), 1); } });
    build.land(t);
    /* a shop stands above its road, as near as it can: a flat roof, a sign, an awning */
    CK.graph(M).places.filter(function (p) { return p.shop; }).forEach(function (p, i) {
      var w = 17, h = 16, x = Math.round(p.x) - 8, y = Math.round(p.y) - (M.roads[p.id].ave ? 26 : M.roads[p.id].wide ? 24 : 22), what = SIGNS[i % SIGNS.length], j, k;
      for (j = 0; j < h; j++) for (k = 0; k < w; k++) if (y + j >= 0 && !used[(y + j) * W + x + k]) put(x + k, y + j, j === 0 || k === 0 || k === w - 1 || j === h - 1 ? 0 : j === h - 4 || j === h - 3 ? k % 4 === 2 || k % 4 === 3 ? 0 : 1 : 1);
      for (j = 0; j < what.h; j++) for (k = 0; k < what.w; k++) { var v = what.px[j * what.w + k]; if (v < 4 && !used[(y + 4 + j) * W + x + 5 + k]) put(x + 5 + k, y + 4 + j, v === 3 ? 2 : v); }
      take(x - 1, y - 1, w + 2, h + 2);
    });
    build.fill(t);
    return { w: W, h: H, px: px };
  }

  /* ---- what stands in between ---- */
  /* the old quarters: tiled roofs, cut into narrow houses */
  function tiles(t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) t.put(x, y, y % 5 === 0 ? ((x + (y / 5 % 2) * 2) % 4 ? 1 : 0) : y % 5 === 4 ? ((x + ((y - 4) / 5 % 2) * 2) % 4 === 2 ? 0 : 1) : 1); }
  function walls(t) { for (var x = 5; x < t.W; x += 13) for (var y = 0; y < t.H; y++) if (t.free(x, y, 1, 1)) t.put(x, y, 0); }
  function paving(t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) t.put(x, y, (x + y) % 4 === 0 && (x - y + 400) % 4 === 0 ? 0 : 1); }
  /* the new ones: towers wherever one fits, no two alike */
  function towers(t, most) {
    for (var y = 0, n = 0; y < t.H; y += 2) for (var x = 1; x < t.W; x += 2) {
      var w = 8 + (n * 5 + 3) % 5, h = Math.min(most, 12 + (n * 7 + 5) % 9);
      if (t.free(x - 1, y - 1, w + 2, h + 2)) { if (n % 4 === 3) t.tree(x, y); else t.tower(x, y, w, h); t.take(x - 1, y - 1, n % 4 === 3 ? 9 : w + 2, n % 4 === 3 ? 11 : h + 2); n++; }
    }
  }
  function trees(t, list) { list.forEach(function (p) { if (t.free(p[0], p[1], 7, 9)) { t.tree(p[0], p[1]); t.take(p[0], p[1], 7, 9); } }); }
  LAND = {
    loop: ["....00000000000....", "...0222222222220...", "..022222222222220..", "..0222222222222220.", "..0222200002222220.", ".02222000000022222.", ".022220....0222220.", ".022220.....022222.", ".022220.....022220.", "0222200.....022220.", "022220.....0222220.", "022220.....022220..", "022220.....022220..", "0222200000022220...", "0222222222222220...", "022222222222220....", "02222222222220.....", "0000000000000......"],
    vase: ["...00000...", "..0222220..", "..0222220..", "..0222220..", "..0212120..", "..0222220..", "...02220...", "...02120...", "...02220...", "...02120...", "...02220...", "...02120...", "..0222220..", "..0212120..", "..0222220..", "..0212120..", ".022222220.", ".021212120.", ".022222220.", "02222222220", "02222222220", "00000000000"],
    pearl: [".....0.....", ".....0.....", "....020....", "....020....", "...00200...", "...02220...", "...00200...", "....020....", "...00200...", "..0222220..", ".022222220.", ".021212120.", ".022222220.", "..0222220..", "...00000...", "...02120...", "...02120...", "...02120...", "...02120...", "...02120...", "..0021200..", ".022222220.", "02222222220", "02121212120", "02222222220", ".022222220.", "..0000000..", "..02.2.20..", ".020.2.020.", ".020.2.020.", "020..2..020", "00000000000"],
    clock: ["...0...", "..020..", ".02220.", ".02020.", ".02220.", "0000000", "0222220", "0212120", "0222220", "0212120", "0222220", "0212120", "0222220", "0000000"],
    egg: ["......0000000000......", "...0002.2.2.2.2000....", "..02.2.2.2.2.2.2.200..", ".02.2.2.2.2.2.2.2.2.0.", "02.2.2.2.2.2.2.2.2.2.0", "0.2.2.2.2.2.2.2.2.2.20", "02.2.2.2.2.2.2.2.2.2.0", "0.2.2.2.2.2.2.2.2.2.20", "02.2.2.2.2.2.2.2.2.2.0", ".0.2.2.2.2.2.2.2.2.20.", "..002.2.2.2.2.2.2.20..", "....0002.2.2.2.2000...", "......0000000000......"],
    waist: ["....0....", "....0....", "....0....", "....0....", "...020...", "..02220..", ".0222220.", ".0222220.", "..02220..", "..02120..", "...020...", "...020...", "...020...", "...020...", "..02120..", "..02220..", "..02120..", ".0222220.", ".0212120.", "022222220", "021222120", "022222220", "000000000"],
    gate: ["..00000000000..", "0002222222220000", "..01010101010..", "000222222222000", ".0101010101010.", "..02000200020..", "..020.020.020..", "..020.020.020..", "..020.020.020.."],
    stele: ["....0....", "...020...", "..02020..", "..02220..", ".0222220.", ".0200020.", ".0202020.", ".0222220.", "..02220..", "..02120..", "..02120..", "..02120..", "..02120..", "..02120..", ".0222220.", "000000000"],
    train: ["000000", "022220", "020020", "022220", "022220", "021120", "022220", "022220", "021120", "022220", "022220", "020020", "022220", "000000"]
  };

  SIGNS = [ART.bowl, ART.bun, ART.cup, ART.skewer, ART.fish, ART.burger];
  /* a boat on the water */
  var BOAT = ["..00..", ".0220.", "022220", "021120", "021120", "022220", "021120", "022220", ".0000."];

  /* 清华园's old white gate */
  var ARCH = ["......0......", "..000020000..", ".02222222220.", "0000000000000", ".02020202020.", ".02020002020.", ".02020.02020.", ".02020.02020.", ".00000.00000."];
  /* what each picture shows stands where it stands in life: the side of which street, checked on the map */
  /* 国贸: the bent tower north of 光华路, the tall vase south of it, both east of 东三环 */
  STREETS.guomao = street(CK.GUOMAO, { ground: paving, land: function (t) { t.stamp(LAND.loop, 91, 76); t.stamp(LAND.vase, 93, 108); }, fill: function (t) { trees(t, [[4, 4], [22, 4], [40, 4], [58, 4], [94, 4], [112, 4], [130, 4], [148, 4]]); towers(t, 20); } });

  /* 外滩: the clock tower on this bank, the tower with the balls on the other, a boat between */
  STREETS.bund = street(CK.BUND, { ground: tiles, land: function (t) { t.stamp(LAND.pearl, 149, 48); t.stamp(BOAT, 143, 118); t.stamp(LAND.clock, 109, 99); }, fill: function (t) { trees(t, [[4, 4], [21, 4], [55, 4], [66, 4], [96, 4], [104, 4]]); walls(t); } });

  /* 五道口: lawns and trees inside the walls, houses outside, and a train over 成府路 */
  STREETS.wudaokou = street(CK.WUDAOKOU, { ground: tiles, land: function (t) { t.stamp(LAND.train, 87, 78); t.stamp(LAND.train, 87, 36); t.stamp(ARCH, 16, 47); }, fill: function (t) { trees(t, [[16, 32], [17, 72], [28, 80], [16, 88], [114, 33], [138, 34], [115, 74], [138, 72], [116, 84], [138, 84], [116, 110], [138, 112], [116, 147], [138, 146], [4, 4], [22, 4], [40, 4], [58, 4], [98, 4], [116, 4], [134, 4]]); walls(t); } });

  /* 石牌村: roofs, wall to wall, the gate of the village on the big road, and towers where the computers are sold */
  STREETS.shipai = street(CK.SHIPAI, { ground: tiles, land: function (t) { t.stamp(LAND.gate, 57, 62); [[66, 16, 9, 18], [77, 14, 9, 18], [128, 40, 9, 16], [139, 38, 8, 18], [89, 14, 8, 14]].forEach(function (q) { if (t.free(q[0], q[1], q[2], q[3])) { t.tower(q[0], q[1], q[2], q[3]); t.take(q[0], q[1], q[2], q[3]); } }); }, fill: walls });

  /* 五角场: the big egg over a sunken square, in the middle of the ring */
  STREETS.wujiao = street(CK.WUJIAO, {
    ground: function (t) {
      var q = t.M.hub, x, y, d; tiles(t);
      for (y = q[1] - 32; y <= q[1] + 32; y++) for (x = q[0] - 32; x <= q[0] + 32; x++) { d = Math.sqrt((x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1])); if (d < 32) t.put(x, y, (x + y) % 6 === 0 || (x - y + 600) % 6 === 0 ? 0 : 1); }
    },
    land: function (t) { var q = t.M.hub; t.stamp(LAND.egg, q[0] - 11, q[1] - 6); t.take(q[0] - 16, q[1] - 16, 32, 32); }, fill: walls
  });

  /* 洪崖洞, roof over roof, beside its stairs from 沧白路 down to the river road */
  var STILTS = ["......00000......", ".....0222220.....", "...00000000000...", "..020202020202...", ".000000000000000.", "..020202020202...", "00000000000000000", ".0202020202020202", ".0202020202020202", "00000000000000000", "..0..0..0..0..0..", "..0..0..0..0..0.."];
  /* 解放碑: rock in long curved ledges, houses on it, steps cut into the stairs, the monument where the streets meet, and houses on
     stilts over the river */
  STREETS.jiefang = street(CK.JIEFANG, {
    steps: true,
    ground: function (t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) t.put(x, y, Math.round(y + 4 * Math.sin(x / 13) + 2 * Math.sin(x / 5 + y / 30)) % 6 === 0 ? 0 : 1); },
    land: function (t) { t.stamp(LAND.stele, 71, 70); t.stamp(BOAT, 141, 120); t.stamp(STILTS, 32, 44); },
    fill: function (t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) if ((x + Math.floor(y / 22) * 5) % 26 === 5 && t.free(x, y, 1, 1)) t.put(x, y, 0); }
  });

  /* 珠江新城: the long square between the towers, and the tower with the waist across the river */
  STREETS.zhujiang = street(CK.ZHUJIANG, { ground: paving, land: function (t) { t.stamp(LAND.waist, 68, 140); t.tower(62, 68, 9, 18); t.tower(86, 68, 9, 18); t.take(52, 31, 52, 58); }, fill: function (t) { [[55, 32], [94, 33], [56, 44], [92, 44], [58, 146], [82, 148]].forEach(function (p) { t.tree(p[0], p[1]); }); towers(t, 18); } });

  /* 学院路: gates, walls, lawns and lecture halls on both sides */
  var HALL = ["0000000000000", "0222222222220", "0202020202020", "0222222222220", "0202022202020", "0222020222220", "0000020000000"];
  STREETS.xueyuan = street(CK.XUEYUAN, { ground: tiles, land: function (t) {
    [[17, 33], [54, 40], [92, 47], [54, 72], [17, 72], [16, 105], [50, 104], [96, 104], [54, 157]].forEach(function (p) { if (t.free(p[0], p[1], 13, 7)) t.stamp(HALL, p[0], p[1]); }); t.stamp(LAND.gate, 18, 114);
  }, fill: function (t) { trees(t, [[58, 50], [30, 48], [130, 48], [92, 34], [34, 78], [47, 82], [16, 115], [30, 106], [138, 104], [93, 118], [30, 156], [48, 146], [16, 156], [106, 156], [138, 155], [126, 104], [140, 144], [34, 120], [68, 80], [4, 4], [30, 4], [56, 4], [92, 4]]); walls(t); } });

  /* 华强北: towers, and the tallest of them, with its two masts, on the corner of 深南中路 */
  var MASTS = ["..0...0..", "..0...0..", "..0...0..", ".0000000.", ".0222220.", ".0202020.", ".0222220.", ".0202020.", ".0222220.", ".0202020.", ".0222220.", ".0202020.", ".0222220.", "000000000", "022222220", "020202020", "022222220", "000000000"];
  STREETS.huaqiang = street(CK.HUAQIANG, { ground: paving, land: function (t) { t.stamp(MASTS, 70, 100); }, fill: function (t) { towers(t, 18); } });

  /* 春熙路: tiled roofs, and the old temple that the shopping lanes were built round */
  var TEMPLE = ["......0......", ".....020.....", "0..0022200..0", "0002222222000", ".00000000000.", "..020202020..", "..020202020..", ".00000000000."];
  STREETS.chunxi = street(CK.CHUNXI, { ground: tiles, land: function (t) { t.stamp(TEMPLE, 95, 88); [[70, 82, 9, 14], [72, 100, 8, 14]].forEach(function (q) { if (t.free(q[0], q[1], q[2], q[3])) { t.tower(q[0], q[1], q[2], q[3]); t.take(q[0], q[1], q[2], q[3]); } }); }, fill: walls });

  /* 湖滨: the lake with a boat, willows at its edge, and 集贤亭, the pavilion that stands in the water south of 湖滨路 */
  var KIOSK = ["....0....", "...020...", "..02220..", "000000000", "..0...0..", "..0...0..", ".0000000.", "..0...0.."];
  STREETS.hubin = street(CK.HUBIN, { ground: tiles, land: function (t) { t.stamp(BOAT, 5, 58); t.stamp(KIOSK, 5, 119); }, fill: function (t) { trees(t, [[33, 34], [32, 50], [38, 80], [38, 96], [26, 124], [4, 4], [22, 4]]); walls(t); } });

  /* 钟楼: the bell tower in the ring, the drum tower across from it, and the wall */
  var BELL = ["......0......", ".....020.....", "...0022200...", ".00222222200.", "0000000000000", "..020202020..", "0002222222000", "0000000000000", "..020202020..", ".00000000000.", ".02222222220.", ".02220002220.", ".00000000000."];
  STREETS.zhonglou = street(CK.ZHONGLOU, { ground: tiles, land: function (t) { t.stamp(BELL, 74, 92); t.take(68, 86, 25, 25); t.stamp(TEMPLE, 41, 82); }, fill: walls });

  /* 五一广场: the square's lawn, two very tall towers south of it */
  STREETS.wuyi = street(CK.WUYI, { ground: tiles, land: function (t) { t.tower(88, 72, 8, 15); t.take(88, 72, 8, 15); t.tower(98, 68, 7, 19); t.take(98, 68, 7, 19); t.stamp(BOAT, 4, 128); }, fill: function (t) { trees(t, [[88, 33], [97, 41], [4, 4], [22, 4]]); walls(t); } });

  /* 去别处骑: a map made from real streets (12-away.js). Water and grass of any shape come as a bitmap, the bridges are drawn over
     them, and the buildings a place is known by stand where it has them: the game's own pictures by name, or those in CK.AWAY.ART */
  var HAVE = { loop: LAND.loop, vase: LAND.vase, pearl: LAND.pearl, clock: LAND.clock, waist: LAND.waist, gate: LAND.gate, stele: LAND.stele, temple: TEMPLE, bell: BELL, hall: HALL, masts: MASTS, stilts: STILTS, boat: BOAT };
  STREETS.away = function (M) {
    function bit(s, i) { return s ? parseInt(s.charAt(i >> 2), 16) >> 3 - (i & 3) & 1 : 0; }
    return street(M, {
      ground: function (t) {
        (M.look === "old" ? tiles : paving)(t);
        for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) {
          var i = y * t.W + x, w = x + (y >> 2) * 5;
          if (bit(M.wet, i)) {
            var bank = x > 0 && !bit(M.wet, i - 1) || x < t.W - 1 && !bit(M.wet, i + 1) || y > 0 && !bit(M.wet, i - t.W) || y < t.H - 1 && !bit(M.wet, i + t.W);
            /* light, in long waves: the dark water of the drawn maps looks like the dark lane that warns of a bus */
            t.put(x, y, bank ? 0 : w % 10 < 5 ? y % 4 === 0 || y % 4 === 1 && w % 10 % 4 === 0 ? 2 : 1 : y % 4 === 1 ? 2 : 1); t.take(x, y, 1, 1);
          } else if (bit(M.green, i)) t.put(x, y, (x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0 ? 0 : 1);
        }
      },
      land: function (t) {
        /* a bridge: a rail with posts on either side, and a line across where it starts and where it ends */
        M.roads.forEach(function (r) {
          if (!r.deck) return;
          var a = M.nodes[r.a], b = M.nodes[r.b], l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, half = r.ave ? 9 : r.wide ? 7 : r.path ? 3 : 5;
          for (var d = r.deck[0]; d <= r.deck[1]; d += 0.5) [-1, 1].forEach(function (s) { for (var o = 0; o < 3; o += 0.5) t.put(Math.round(a[0] + ux * d - uy * s * (half + o)), Math.round(a[1] + uy * d + ux * s * (half + o)), o < 1 ? 0 : o < 2 ? 2 : Math.floor(d) % 4 < 2 ? 2 : 0); });
          [r.deck[0], r.deck[1]].forEach(function (d) { for (var o = -half + 1; o < half; o += 0.5) if (Math.floor(o + 20) % 2) t.put(Math.round(a[0] + ux * d - uy * o), Math.round(a[1] + uy * d + ux * o), 1); });
        });
        M.marks.forEach(function (m) { var rows = CK.AWAY.ART[m.art] || HAVE[m.art]; if (rows) t.stamp(rows, m.x, m.y); });
      },
      fill: function (t) {
        for (var y = 0; y < t.H - 9; y += 3) for (var x = y % 2; x < t.W - 8; x += 5) if (bit(M.green, y * t.W + x) && bit(M.green, (y + 8) * t.W + x + 6) && t.free(x, y, 7, 9)) { t.tree(x, y); t.take(x - 1, y - 1, 9 + (x * 3 + y) % 5, 11); }
        for (y = 0; y < t.H; y++) for (x = 0; x < t.W; x++) if (bit(M.green, y * t.W + x)) t.take(x, y, 1, 1);
        if (M.look === "old") walls(t); else { towers(t, 20); towers(t, 16); towers(t, 13); }
      }
    });
  };
})();
