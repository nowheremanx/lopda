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
  ART = LoGame.sprites({
    side3: over(dark(side), 5, ["  0000 ", "00333300", "00000000"]), back3: over(dark(back), 0, ["..00000..", "003333300", "000000000"]), front3: over(dark(front), 0, ["..00000..", "003333300", "000000000"]),
    side4: aerial(dark(side), 9), back4: aerial(dark(back), 4), front4: aerial(dark(front), 4),
    king: ["0..0..0", "00.0.00", "0333330", "0000000"],
    side: side, back: back, front: front,
    side2: horns(dark(side), 7, 11), back2: horns(dark(back), 2, 6), front2: horns(dark(front).map(function (r, y) { return y === 4 ? "..03330.." : r; }), 2, 6),
    down: ["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."],
    car: [".000000000.", "03330333330", "03300033300", "03300033300", "03300033300", "03330333330", ".000000000."],
    cab: [".000000000.", "01110111110", "01100011100", "01103011100", "01100011100", "01110111110", ".000000000."],
    /* an order waiting at a shop */
    order: [
      "..000000000..", ".03333333330.", "0333330333330", "0333303033330", "0333000003330", "0333011103330", "0333011103330", "0333011103330", "0333000003330", "0333333333330", ".03333333330.", "..000333000..", "....03330....", ".....030.....", "......0......"],
    /* a door that waits for your food */
    home: [
      "..0000000..", ".000000000.", "00000300000", "00003330000", "00033333000", "00333333300", "00033333000", "00033033000", "00033033000", ".000000000.", "..0000000..", "...00000...", "....000....", ".....0....."],
    bag: ["..0000..", "..0..0..", "00000000", "03333330", "03300330", "03300330", "03333330", "00000000"],
    slot: ["........", "........", ".1.1.1.1", "........", "1......1", "........", "........", "1.1.1.1."],
    star: ["..0..", ".030.", "03330", ".030.", "..0.."],
    puff: [".33.", "3333", "3333", ".33."], puff1: ["33", "33"],
    bird: ["0.0", ".0."], bird1: [".0.", "0.0"],
    crown: ["0.....0.....0", "00...000...00", "030.03330.030", "0330333330330", "0333333333330", "0333333333330", "0000000000000", "0303030303030", "0000000000000"],
    thumb: ["...000...", "..03330..", "..03330..", "..03330..", "..0333000", "000333330", "033333330", "033333330", ".03333330", "..033330.", "..000000."],
    bowl: ["..1.1..", ".1.1...", "0000000", "0333330", ".03330.", "..000.."],
    cup: ["...0...", "..00000", ".03330.", ".03130.", ".03330.", "..000.."],
    bun: ["...0...", "..030..", ".03330.", "0303030", "0333330", ".00000."],
    skewer: ["0......", ".00....", ".030...", "..000..", "...030.", "....000"],
    burger: [".00000.", "0333330", "0000000", "0111110", "0333330", ".00000."],
    fish: [".000..0", "0333000", "0303330", "0333000", ".000..0", "......."]
  });
  ART.carUp = LoGame.sprite(rot([".000000000.", "03330333330", "03300033300", "03300033300", "03300033300", "03330333330", ".000000000."]));
  ART.cabUp = LoGame.sprite(rot([".000000000.", "01110111110", "01100011100", "01103011100", "01100011100", "01110111110", ".000000000."]));

  /* ---- the street ---- */
  var M = CK.MAP, W = M.w, H = M.h, px = new Uint8Array(W * H);
  function put(x, y, t) { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = t; }
  function rect(x, y, w, h, t) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) put(x + i, y + j, t); }
  function frame(x, y, w, h, t) { rect(x, y, w, 1, t); rect(x, y + h - 1, w, 1, t); rect(x, y, 1, h, t); rect(x + w - 1, y, 1, h, t); }
  function draw(s, x, y) { for (var j = 0; j < s.h; j++) for (var i = 0; i < s.w; i++) if (s.px[j * s.w + i] < 4) put(x + i, y + j, s.px[j * s.w + i]); }
  function segments() { return M.roads.map(function (e) { var a = M.nodes[e.a], b = M.nodes[e.b]; return { a: a, b: b, half: e.ave ? 9 : e.path ? 3 : 5, path: e.path, ave: e.ave }; }); }
  function away(s, x, y) {
    var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t; dx = x - s.a[0] - t * dx; dy = y - s.a[1] - t * dy;
    return s.path ? Math.sqrt(dx * dx + dy * dy) : Math.max(Math.abs(dx), Math.abs(dy));
  }
  function tree(x, y) { rect(x + 1, y, 5, 7, 1); rect(x, y + 1, 7, 5, 1); rect(x + 1, y + 1, 3, 2, 2); put(x + 3, y + 7, 0); put(x + 3, y + 8, 0); rect(x + 4, y + 4, 2, 2, 0); }
  /* a shop: a flat roof with its sign, a striped awning, a lit window */
  function shop(x, y, w, h, sign) {
    rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, h - 12, 1); rect(x + 2, y + 2, w - 4, 1, 2);
    var cx = x + (w >> 1); rect(cx - 6, y + 2, 12, h - 14, 3); frame(cx - 6, y + 2, 12, h - 14, 0); draw(sign, cx - 3, y + 2 + ((h - 14 - 6) >> 1));
    for (var i = 0; i < w - 2; i++) rect(x + 1 + i, y + h - 11, 1, 4, (i >> 1) % 2 ? 3 : 0);
    rect(x + 1, y + h - 6, w - 2, 5, 3); rect(cx - 2, y + h - 6, 4, 6, 0); rect(x + 3, y + h - 4, 4, 2, 2); rect(x + w - 7, y + h - 4, 4, 2, 2);
  }
  /* flats: a roof with a tank, and rows of windows, some of them lit */
  function flats(x, y, w, h) {
    rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, 7, 2); rect(x + 3, y + 2, 5, 4, 0); rect(x + 4, y + 3, 3, 2, 3); rect(x + w - 7, y + 4, 4, 2, 1);
    rect(x + 1, y + 9, w - 2, h - 10, 1);
    for (var j = y + 10; j < y + h - 4; j += 4) for (var i = x + 2; i < x + w - 3; i += 4) rect(i, j, 2, 2, (i * 7 + j * 5) % 3 ? 3 : 0);
    rect(x + (w >> 1) - 2, y + h - 5, 4, 5, 3);
  }
  var x, y, S = segments();
  rect(0, 0, W, H, 1);
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) if ((x + y) % 4 === 0 && (x - y) % 4 === 0) put(x, y, 0);
  /* the park and the canal under their paths */
  rect(13, 49, 26, 24, 1); for (y = 49; y < 73; y++) for (x = 13; x < 39; x++) if ((x * 5 + y * 3) % 7 === 0) put(x, y, 2);
  rect(124, 125, 23, 25, 1); for (y = 126; y < 149; y++) for (x = 125; x < 146; x++) put(x, y, (x + ((y >> 1) % 2) * 3) % 6 < 2 && y % 2 ? 2 : 0);
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half + 1) put(x, y, 0); });
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half) put(x, y, 2); });
  /* avenues: a dashed middle, and zebras are drawn live with the lights */
  S.forEach(function (s) {
    if (!s.ave) return; var h = s.a[1] === s.b[1], n;
    for (n = (h ? s.a[0] : s.a[1]) + 14; n < (h ? s.b[0] : s.b[1]) - 13; n++) if (n % 6 < 3) put(h ? n : s.a[0], h ? s.a[1] : n, 3);
  });
  shop(15, 16, 23, 21, ART.bowl); shop(51, 16, 20, 21, ART.cup);
  shop(93, 16, 53, 21, ART.fish); flats(51 + 42, 51, 20, 20);
  shop(51, 51, 20, 20, ART.bun); shop(126, 51, 20, 20, ART.skewer);
  flats(15, 93, 23, 20); shop(51, 93, 20, 20, ART.burger); flats(93, 93, 20, 20); shop(126, 93, 20, 20, ART.cup);
  /* the school behind its yard, and the noodle shop at its gate */
  rect(15, 127, 57, 21, 2); frame(15, 127, 57, 21, 0); shop(15, 127, 23, 21, ART.bowl); flats(52, 127, 19, 15);
  frame(40, 131, 10, 14, 3); rect(44, 131, 1, 14, 3);
  shop(93, 127, 20, 21, ART.bun);
  tree(29, 50); tree(31, 59); tree(14, 62); tree(22, 64); rect(17, 51, 1, 1, 3);
  tree(139, 126); tree(125, 141);
  STREET = { w: W, h: H, px: px };
})();
