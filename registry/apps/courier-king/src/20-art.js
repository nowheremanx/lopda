/* 单王: the pictures. Small things are rows of tones (0 ink, 1 dark, 2 mid, 3 paper, . clear); the street is painted
   once, from the map's own points and roads, into one big sprite. */
var ART = {}, STREETS = {};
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
    /* on foot, the box on your back; two steps */
    walk: edge(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "..010.0..", "..00.00.."]), walk1: edge(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "...0010..", "...0.00.."]), walk2: dark(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "..010.0..", "..00.00.."]), walk3: dark(["...000...", "..03330..", "..03330..", "000000000", "033333330", "033333330", "033333330", "000000000", "..01110..", "...0010..", "...0.00.."]),
    down: edge(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]), down2: dark(["...........00", "..00......020", ".0220.00.0220", ".02200330000.", "0.00033301110", "0333003011110", "0333301111000", ".0000000000.."]),
    /* the bus, seen from above */
    bus: [".000000000000000000000000.", "02222222222222222222222210", "02000020000200002000022110", "02222222222222222222222010", "02211122222211122222222010", "02222222222222222222222010", "02000020000200002000022110", "02222222222222222222222210", ".000000000000000000000000."],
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
    slot: ["........", "........", ".1.1.1.1", "........", "1......1", "........", "........", "1.1.1.1."],
    star: ["..0..", ".030.", "03330", ".030.", "..0.."],
    puff: [".33.", "3333", "3333", ".33."], puff1: ["33", "33"],
    crown: ["0.....0.....0", "00...000...00", "030.03330.030", "0330333330330", "0333333333330", "0333333333330", "0000000000000", "0303030303030", "0000000000000"],
    /* at home: you without the helmet, the bike without you, a helmet, a dinner */
    bike: edge(["0000000.........", "0333330..0000...", "0000000.....0...", "0333330....0330.", "0330030....0330.", "0333330.....0...", "00000000....00..", ".0111110....010.", "01111110....0110", "0111111000000110", "0000011111111100", ".000.0000000000.", "03330.....03330.", "03030.....03030.", "03330.....03330.", ".000.......000.."]),       /* the app's icon, the same bike */
    helmet: ["....00000....", "..003333300..", ".03333333330.", ".03333333330.", "0333333333330", "0333333330000", "0000000001110", ".........000."],
    food: ["...1..1..1...", "..1..1..1....", ".............", "0000000000000", "0333333333330", ".03333333330.", "..033333330..", "...0000000..."],
    bowl: ["..1.1..", ".1.1...", "0000000", "0333330", ".03330.", "..000.."],
    cup: ["...0...", "..00000", ".03330.", ".03130.", ".03330.", "..000.."],
    bun: ["...0...", "..030..", ".03330.", "0303030", "0333330", ".00000."],
    skewer: ["0......", ".00....", ".030...", "..000..", "...030.", "....000"],
    burger: [".00000.", "0333330", "0000000", "0111110", "0333330", ".00000."],
    fish: [".000..0", "0333000", "0303330", "0333000", ".000..0", "......."]
  });
  ART.busUp = LoGame.sprite(rot([".000000000000000000000000.", "02222222222222222222222210", "02000020000200002000022110", "02222222222222222222222010", "02211122222211122222222010", "02222222222222222222222010", "02000020000200002000022110", "02222222222222222222222210", ".000000000000000000000000."]));

  /* ---- the streets: one picture for each map ---- */
  function street(M, build) {
  var W = M.w, H = M.h, px = new Uint8Array(W * H);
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
    return M.roads.map(function (e) { var a = M.nodes[e.a], b = M.nodes[e.b]; return { a: a, b: b, half: e.ave ? 9 : e.wide ? 7 : e.path ? 3 : 5, path: e.path, walk: e.walk, ave: e.ave, lean: a[0] !== b[0] && a[1] !== b[1] }; }).concat(ends);
  }
  function away(s, x, y) {
    var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t; dx = x - s.a[0] - t * dx; dy = y - s.a[1] - t * dy;
    return s.path || s.lean ? Math.sqrt(dx * dx + dy * dy) : Math.max(Math.abs(dx), Math.abs(dy));
  }
  function tree(x, y) { rect(x + 1, y, 5, 7, 1); rect(x, y + 1, 7, 5, 1); rect(x + 1, y + 1, 3, 2, 2); put(x + 3, y + 7, 0); put(x + 3, y + 8, 0); rect(x + 4, y + 4, 2, 2, 0); }
  /* a shop: a flat roof with its sign, and an awning */
  function sign(s, x, y) { draw({ w: s.w, h: s.h, px: s.px.map(function (v) { return v === 3 ? 2 : v; }) }, x, y); }
  function shop(x, y, w, h, what) {
    rect(x, y, w, h, 0); rect(x + 1, y + 1, w - 2, h - 2, 1);
    var cx = x + (w >> 1); sign(what, cx - 3, y + 5);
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
  var tools = { M: M, W: W, H: H, S: S, px: px, put: put, rect: rect, frame: frame, tree: tree, shop: shop, flats: flats, sign: sign, away: away };
  build.under(tools);
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half + 1) put(x, y, 0); });
  S.forEach(function (s) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= s.half) put(x, y, 2); });
  build.north(tools);
  for (y = 0; y < 20; y++) for (x = 0; x < W; x++) if (S.some(function (s) { return away(s, x, y) <= s.half; })) put(x, y, 2);
  /* a way on foot is paved with slabs */
  S.forEach(function (s) { if (s.walk) for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (away(s, x, y) <= 3 && px[y * W + x] === 2 && !S.some(function (q) { return !q.walk && away(q, x, y) <= q.half; }) && ((x + y * 2) % 6 === 0 || (x * 2 + y) % 6 === 3)) put(x, y, 1); });
  /* avenues: a dashed middle */
  S.forEach(function (s) {
    if (!s.ave) return; var h = s.a[1] === s.b[1], n;
    for (n = (h ? s.a[0] : s.a[1]) + 14; n < (h ? s.b[0] : s.b[1]) - 13; n++) if (n % 6 < 3) put(h ? n : s.a[0], h ? s.a[1] : n, 1);
  });
  build.over(tools);
  return { w: W, h: H, px: px };
  }

  /* a picture in rows of tones, put down as it stands: a landmark. Nothing on the street is paper, so they stop at tone 2 */
  function stamp(t, rows, x, y) { rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) if (r[i] !== ".") t.put(x + i, y + j, +r[i]); }); }
  /* a river: dark, with short waves. `side`: it runs down the picture */
  function river(t, x, y, w, h, side) {
    t.rect(x - (side ? 2 : 0), y - (side ? 0 : 2), w + (side ? 2 : 0), h + (side ? 0 : 4), 1); t.rect(x, y, w, h, 0);
    for (var j = y + 2; j < y + h - 1; j += 3) for (var i = x; i < x + w; i++) { var k = (i + j * 5) % 17; if (k < 5) t.put(i, j, k === 2 ? 2 : 1); }
  }
  /* a tower seen from the street: straight, dark, rows of windows */
  function tower(t, x, y, w, h) { t.rect(x, y, w, h, 0); t.rect(x + 1, y + 1, w - 2, h - 1, 1); for (var j = y + 3; j < y + h - 1; j += 3) for (var i = x + 2; i < x + w - 2; i += 2) t.put(i, j, (i * 3 + j) % 4 ? 0 : 2); }
  var LAND = {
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

  /* 国贸: the two wide roads, the tower with the hole and the tall vase east of them, a park, and the little river in the south */
  STREETS.guomao = street(CK.GUOMAO, {
    under: function (t) {
      var x, y, q = t.M.water;
      t.rect(13, 65, 26, 24, 1); for (y = 65; y < 89; y++) for (x = 13; x < 39; x++) if ((x * 5 + y * 3) % 7 === 0) t.put(x, y, 2);
      river(t, q[0], q[1], q[2], q[3]);
    },
    north: function (t) {
      /* the ground north of the top road: a low wall and a row of trees, kept dark, for the signs to stand against */
      t.rect(0, 17, t.W, 1, 0); for (var x = 6; x < t.W; x += 19) if (Math.abs(x + 3 - 82) > 14) t.tree(x, 4);
    },
    over: function (t) {
      var shop = t.shop, flats = t.flats, tree = t.tree;
      shop(15, 32, 23, 21, ART.bowl); shop(51, 32, 20, 21, ART.cup);
      shop(93, 34, 20, 19, ART.fish); stamp(t, LAND.loop, 122, 33);
      stamp(t, LAND.vase, 97, 66); shop(51, 67, 20, 20, ART.bun); shop(126, 67, 20, 20, ART.skewer);
      flats(15, 109, 23, 20); shop(51, 109, 20, 20, ART.burger); tower(t, 93, 106, 9, 23); tower(t, 103, 110, 10, 19); shop(126, 109, 20, 20, ART.cup);
      booth(t, 15, 155, ART.bowl); booth(t, 93, 155, ART.bun);
      tree(29, 66); tree(31, 75); tree(14, 78); tree(22, 80);
    }
  });
  function booth(t, x, y, what) { t.rect(x, y, 20, 10, 0); t.rect(x + 1, y + 1, 18, 8, 1); t.sign(what, x + 7, y + 2); }

  /* the older quarters: whatever is not a lane is roof. Every block is tiled and cut into narrow houses; the shops are the ones
     with a sign. All of it follows from the map, so another map would need no drawing. */
  function tiles(t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) t.put(x, y, y % 5 === 0 ? ((x + (y / 5 % 2) * 2) % 4 ? 1 : 0) : y % 5 === 4 ? ((x + ((y - 4) / 5 % 2) * 2) % 4 === 2 ? 0 : 1) : 1); }
  function trees(t, till) { t.rect(0, 17, till || t.W, 1, 0); for (var x = 3; x < (till || t.W); x += 17) if (!t.S.some(function (s) { return t.away(s, x + 3, 6) <= s.half + 5; })) t.tree(x, 4); }
  /* walls between the houses, but not where `open` says there are none; then the shops with their signs */
  function houses(t, open) {
    var M = t.M, road = new Uint8Array(t.W * t.H), x, y, signs = [ART.bowl, ART.bun, ART.cup, ART.skewer, ART.fish, ART.burger];
    for (y = 0; y < t.H; y++) for (x = 0; x < t.W; x++) if (t.S.some(function (s) { return t.away(s, x, y) <= s.half + 1; })) road[y * t.W + x] = 1;
    for (x = 5; x < t.W; x += 13) for (y = 20; y < t.H; y++) if (!open(x, y) && !road[y * t.W + x]) t.put(x, y, 0);
    CK.graph(M).places.filter(function (p) { return p.shop; }).forEach(function (p, i) {
      var x = Math.round(p.x) - 8, y = Math.round(p.y) - (M.roads[p.id].ave ? 26 : 22), w = 17, h = 16;
      for (var j = 0; j < h; j++) for (var k = 0; k < w; k++) if (y + j >= 0 && !road[(y + j) * t.W + x + k]) t.put(x + k, y + j, j === 0 || k === 0 || k === w - 1 || j === h - 1 ? 0 : 1);
      t.sign(signs[i % signs.length], x + 5, y + 4);
      for (k = 2; k < w - 2; k += 4) t.rect(x + k, y + h - 4, 2, 2, 0);
    });
    return road;
  }
  /* 外滩: 苏州河 across, the big river down the side with a boat on it, the clock tower on this bank and the tower with the balls on the other */
  STREETS.bund = street(CK.BUND, {
    under: function (t) { var q = t.M.water; tiles(t); river(t, q[0], q[1], q[2], q[3]); river(t, t.M.river, 0, t.W - t.M.river, t.H, true); },
    north: function (t) { trees(t, t.M.river - 8); },
    over: function (t) {
      var q = t.M.water, r = t.M.river; houses(t, function (x, y) { return x > r - 4 || y >= q[1] - 2 && y <= q[1] + q[3] + 1; });
      stamp(t, LAND.pearl, 148, 30); stamp(t, LAND.clock, 122, 122);
      stamp(t, ["..00..", ".0220.", "022220", "021120", "021120", "022220", "021120", "022220", ".0000."], 149, 146);
    }
  });

  /* 石牌村: roofs, wall to wall, and the gate of the village on the big road */
  STREETS.shipai = street(CK.SHIPAI, { under: tiles, north: trees, over: function (t) { houses(t, function () { return false; }); stamp(t, LAND.gate, 54, 36); tower(t, 127, 36, 9, 16); tower(t, 137, 38, 9, 17); } });

  /* 五角场: the big egg over a sunken square, in the middle of the ring */
  STREETS.wujiao = street(CK.WUJIAO, {
    under: function (t) {
      var q = t.M.hub, x, y, d;
      tiles(t);
      for (y = q[1] - 32; y <= q[1] + 32; y++) for (x = q[0] - 32; x <= q[0] + 32; x++) { d = Math.sqrt((x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1])); if (d < 32) t.put(x, y, (x + y) % 6 === 0 || (x - y + 600) % 6 === 0 ? 0 : 1); }
    },
    north: trees,
    over: function (t) {
      var q = t.M.hub; houses(t, function (x, y) { return (x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1]) < 1000; });
      t.rect(q[0] - 9, q[1] - 5, 18, 11, 1); stamp(t, LAND.egg, q[0] - 11, q[1] - 6);
      [[62, 86], [91, 86], [62, 108], [91, 108]].forEach(function (p) { t.tree(p[0], p[1] - 4); });
    }
  });

  /* 解放碑: rock in long curved ledges, houses on it, steps cut into the stairs; the monument at the top, the river at the bottom of
     the cliff, which is north, and houses on stilts between the two */
  STREETS.jiefang = street(CK.JIEFANG, {
    under: function (t) { for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) { var k = Math.round(y + 4 * Math.sin(x / 13) + 2 * Math.sin(x / 5 + y / 30)); t.put(x, y, k % 6 === 0 ? 0 : 1); } river(t, 0, 0, t.W, 15); },
    north: function () { },
    over: function (t) {
      t.S.forEach(function (s) { if (s.walk) for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) if (t.away(s, x, y) <= 3 && !t.S.some(function (q) { return !q.walk && t.away(q, x, y) <= q.half; })) t.put(x, y, y % 3 === 0 ? 0 : 2); });
      houses(t, function (x, y) { return y < 20 || (x + Math.floor(y / 22) * 5) % 26 !== 5; });
      stamp(t, LAND.stele, 89, 110);
      /* the stilt houses, one roof over the other */
      for (var i = 0; i < 3; i++) { var x = 50 + i * 3, y = 33 + i * 6; t.rect(x, y, 24 - i * 3, 2, 0); t.rect(x + 1, y + 2, 22 - i * 3, 4, 1); for (var k = x + 2; k < x + 22 - i * 3; k += 3) t.put(k, y + 3, 2); t.put(x - 1, y - 1, 0); t.put(x + 24 - i * 3, y - 1, 0); }
    }
  });

  /* 五道口: lawns and trees inside the walls, houses outside, and the light railway on its bridge between the two universities */
  STREETS.wudaokou = street(CK.WUDAOKOU, {
    under: function (t) {
      var q = t.M.yard, x, y;
      tiles(t); t.rect(q[0], q[1], q[2], q[3], 1);
      for (y = q[1]; y < q[1] + q[3]; y++) for (x = q[0]; x < q[0] + q[2]; x++) if ((x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0) t.put(x, y, 0);
      /* the line: two rails over dark ground */
      t.rect(t.M.rail - 4, 0, 9, t.H, 0); for (y = 0; y < t.H; y++) { t.put(t.M.rail - 3, y, 1); t.put(t.M.rail + 3, y, 1); if (y % 4 === 0) t.rect(t.M.rail - 2, y, 5, 1, 1); }
    },
    north: trees,
    over: function (t) {
      var q = t.M.yard, rail = t.M.rail, road = houses(t, function (x, y) { return Math.abs(x - rail) < 6 || y >= q[1] - 2 && y <= q[1] + q[3] + 1; });
      [[20, 74], [30, 80], [18, 110], [28, 118], [55, 74], [130, 78], [138, 112], [126, 118], [58, 100], [66, 78], [134, 72]].forEach(function (p) {
        for (var y = p[1] - 1; y < p[1] + 10; y++) for (var x = p[0] - 1; x < p[0] + 8; x++) if (road[y * t.W + x]) return;
        t.tree(p[0], p[1]);
      });
      stamp(t, LAND.train, rail - 3, 66); stamp(t, LAND.train, rail - 3, 34);
    }
  });

  /* 珠江新城: the long square with a tower on each side, the river, and the tower with the waist on the other bank */
  STREETS.zhujiang = street(CK.ZHUJIANG, {
    under: function (t) {
      var q = t.M.water, x, y;
      tiles(t); t.rect(50, 32, 60, 62, 1); for (y = 32; y < 94; y++) for (x = 50; x < 110; x++) if ((x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0) t.put(x, y, 0);
      river(t, q[0], q[1], q[2], q[3]);
    },
    north: trees,
    over: function (t) {
      var q = t.M.water; houses(t, function (x, y) { return y >= q[1] - 2 && y <= q[1] + q[3] + 1 || x > 48 && x < 112 && y > 30 && y < 95 || x > 48 && x < 112 && y > 135; });
      tower(t, 53, 70, 9, 20); tower(t, 102, 67, 8, 15); [[56, 34], [98, 34], [88, 40], [66, 72]].forEach(function (p) { t.tree(p[0], p[1]); });
      t.rect(50, 137, 60, 24, 1); stamp(t, LAND.waist, 76, 138); t.tree(60, 146); t.tree(95, 146);
    }
  });
})();
