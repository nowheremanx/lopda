/* 单王: the pictures. Small things are rows of tones (0 ink, 1 dark, 2 mid, 3 paper, . clear); the street is painted
   once, from the map's own points and roads, into one big sprite. */
var ART = {}, STREET;
(function () {
  "use strict";
  function rot(rows) { var out = []; for (var x = 0; x < rows[0].length; x++) { var s = ""; for (var y = rows.length - 1; y >= 0; y--) s += rows[y][x]; out.push(s); } return out; }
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
  ART = LoGame.sprites({
    side: edge(side), back: edge(back), front: edge(front),
    here: ["00000000000", "03333333330", ".033333330.", "..0333330..", "...03330...", "....030....", ".....0....."],
    side3: over(dark(side), 5, ["  0000 ", "00333300", "00000000"]), back3: over(dark(back), 0, ["..00000..", "003333300", "000000000"]), front3: over(dark(front), 0, ["..00000..", "003333300", "000000000"]),
    side4: aerial(dark(side), 9), back4: aerial(dark(back), 4), front4: aerial(dark(front), 4),
    king: ["0..0..0", "00.0.00", "0333330", "0000000"],
    side2: horns(dark(side), 7, 11), back2: horns(dark(back), 2, 6), front2: horns(dark(front).map(function (r, y) { return y === 4 ? "..03330.." : r; }), 2, 6),
    down: edge(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]), down2: dark(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]),
    /* the bus, seen from above */
    bus: [".000000000000000000000000.", "02222222222222222222222210", "02000020000200002000022110", "02222222222222222222222010", "02211122222211122222222010", "02222222222222222222222010", "02000020000200002000022110", "02222222222222222222222210", ".000000000000000000000000."],
    /* an order waiting at a shop */
    order: [
      "..000000000..", ".03333333330.", "0333330333330", "0333303033330", "0333000003330", "0333011103330", "0333011103330", "0333011103330", "0333000003330", "0333333333330", ".03333333330.", "..000333000..", "....03330....", ".....030.....", "......0......"],
    /* a door that waits for your food */
    home: edge([
      "..0000000..", ".000000000.", "00000300000", "00003330000", "00033333000", "00333333300", "00033333000", "00033033000", "00033033000", ".000000000.", "..0000000..", "...00000...", "....000....", ".....0....."]),
    bag: ["..0000..", "..0..0..", "00000000", "03333330", "03300330", "03300330", "03333330", "00000000"],
    slot: ["........", "........", ".1.1.1.1", "........", "1......1", "........", "........", "1.1.1.1."],
    star: ["..0..", ".030.", "03330", ".030.", "..0.."],
    puff: [".33.", "3333", "3333", ".33."], puff1: ["33", "33"],
    crown: ["0.....0.....0", "00...000...00", "030.03330.030", "0330333330330", "0333333333330", "0333333333330", "0000000000000", "0303030303030", "0000000000000"],
    thumb: ["...000...", "..03330..", "..03330..", "..03330..", "..0333000", "000333330", "033333330", "033333330", ".03333330", "..033330.", "..000000."],
    bowl: ["..1.1..", ".1.1...", "0000000", "0333330", ".03330.", "..000.."],
    cup: ["...0...", "..00000", ".03330.", ".03130.", ".03330.", "..000.."],
    bun: ["...0...", "..030..", ".03330.", "0303030", "0333330", ".00000."],
    skewer: ["0......", ".00....", ".030...", "..000..", "...030.", "....000"],
    burger: [".00000.", "0333330", "0000000", "0111110", "0333330", ".00000."],
    fish: [".000..0", "0333000", "0303330", "0333000", ".000..0", "......."]
  });
  ART.busUp = LoGame.sprite(rot([".000000000000000000000000.", "02222222222222222222222210", "02000020000200002000022110", "02222222222222222222222010", "02211122222211122222222010", "02222222222222222222222010", "02000020000200002000022110", "02222222222222222222222210", ".000000000000000000000000."]));

  /* ---- the street ---- */
  var M = CK.MAP, W = M.w, H = M.h, px = new Uint8Array(W * H);
  function put(x, y, t) { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = t; }
  function rect(x, y, w, h, t) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) put(x + i, y + j, t); }
  function frame(x, y, w, h, t) { rect(x, y, w, 1, t); rect(x, y + h - 1, w, 1, t); rect(x, y, 1, h, t); rect(x + w - 1, y, 1, h, t); }
  function draw(s, x, y) { for (var j = 0; j < s.h; j++) for (var i = 0; i < s.w; i++) if (s.px[j * s.w + i] < 4) put(x + i, y + j, s.px[j * s.w + i]); }
  /* the roads, and the avenues on to the edge of the picture, where the bus comes from */
  function segments() {
    var ends = [];
    M.avenues.forEach(function (av) {
      var a = M.nodes[av.nodes[0]], b = M.nodes[av.nodes[av.nodes.length - 1]], flat = a[1] === b[1];
      ends.push({ a: flat ? [0, a[1]] : [a[0], 0], b: a, half: 9 }, { a: b, b: flat ? [W, b[1]] : [b[0], H], half: 9 });
    });
    return M.roads.map(function (e) { var a = M.nodes[e.a], b = M.nodes[e.b]; return { a: a, b: b, half: e.ave ? 9 : e.path ? 3 : 5, path: e.path, ave: e.ave }; }).concat(ends);
  }
  function away(s, x, y) {
    var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t; dx = x - s.a[0] - t * dx; dy = y - s.a[1] - t * dy;
    return s.path ? Math.sqrt(dx * dx + dy * dy) : Math.max(Math.abs(dx), Math.abs(dy));
  }
  function tree(x, y) { rect(x + 1, y, 5, 7, 1); rect(x, y + 1, 7, 5, 1); rect(x + 1, y + 1, 3, 2, 2); put(x + 3, y + 7, 0); put(x + 3, y + 8, 0); rect(x + 4, y + 4, 2, 2, 0); }
  /* a shop: a flat roof with its sign, and an awning */
  function shop(x, y, w, h, sign) {
    rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, h - 2, 1);
    var cx = x + (w >> 1); draw({ w: sign.w, h: sign.h, px: sign.px.map(function (v) { return v === 3 ? 2 : v; }) }, cx - 3, y + 5);
    rect(x + 1, y + h - 7, w - 2, 1, 0); for (var i = 2; i < w - 2; i += 4) rect(x + i, y + h - 6, 2, 3, 0);
  }
  /* flats: a roof with a tank, and two rows of dark windows */
  function flats(x, y, w, h) {
    rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, h - 2, 1); rect(x + 4, y + 3, 5, 4, 0); rect(x + 1, y + 9, w - 2, 1, 0);
    for (var i = x + 3; i < x + w - 3; i += 5) rect(i, y + 12, 2, 2, 0);
  }
  var x, y, S = segments();
  rect(0, 0, W, H, 1);
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) if ((x + y) % 4 === 0 && (x - y) % 4 === 0) put(x, y, 0);
  /* the park and the canal under their paths */
  rect(13, 65, 26, 24, 1); for (y = 65; y < 89; y++) for (x = 13; x < 39; x++) if ((x * 5 + y * 3) % 7 === 0) put(x, y, 2);
  rect(124, 141, 23, 25, 1); for (y = 142; y < 165; y++) for (x = 125; x < 146; x++) put(x, y, (x + ((y >> 1) % 2) * 3) % 6 < 2 && y % 2 ? 2 : 0);
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half + 1) put(x, y, 0); });
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half) put(x, y, 2); });
  /* the ground north of the top road: a low wall and a row of trees, kept dark, for the signs to stand against */
  rect(0, 17, W, 1, 0); for (x = 6; x < W; x += 19) if (Math.abs(x + 3 - 82) > 14) tree(x, 4);
  for (y = 0; y < 20; y++) for (x = 0; x < W; x++) if (S.some(function (s) { return away(s, x, y) <= s.half; })) put(x, y, 2);
  /* avenues: a dashed middle */
  S.forEach(function (s) {
    if (!s.ave) return; var h = s.a[1] === s.b[1], n;
    for (n = (h ? s.a[0] : s.a[1]) + 14; n < (h ? s.b[0] : s.b[1]) - 13; n++) if (n % 6 < 3) put(h ? n : s.a[0], h ? s.a[1] : n, 1);
  });
  shop(15, 32, 23, 21, ART.bowl); shop(51, 32, 20, 21, ART.cup);
  shop(93, 32, 53, 21, ART.fish); flats(51 + 42, 67, 20, 20);
  shop(51, 67, 20, 20, ART.bun); shop(126, 67, 20, 20, ART.skewer);
  flats(15, 109, 23, 20); shop(51, 109, 20, 20, ART.burger); flats(93, 109, 20, 20); shop(126, 109, 20, 20, ART.cup);
  /* the school behind its yard, and the noodle shop at its gate */
  rect(15, 143, 57, 21, 2); frame(15, 143, 57, 21, 0); shop(15, 143, 23, 21, ART.bowl); flats(52, 143, 19, 15);
  frame(40, 147, 10, 14, 1); rect(44, 147, 1, 14, 1);
  shop(93, 143, 20, 21, ART.bun);
  tree(29, 66); tree(31, 75); tree(14, 78); tree(22, 80);
  tree(139, 142); tree(125, 157);
  STREET = { w: W, h: H, px: px };
})();
