/* Chinese for travel: the scenes, drawn in code into a 160 x 96 buffer of the four tones (0 ink, 1 dark, 2 mid,
   3 paper). MIT License. Each scene: { acts: [...], fy, draw(g, t, st), spots(show, t) }; g = {W, H, buf},
   t = ms since the scene began, st = {talk: true while the person on the right speaks, act: the latest act named
   by a line, or "", show: the dishes on the table for the "serve" act}. fy is the row the smallest screen centres
   its 48-row crop on, so the faces and the key thing stay between rows 24 and 72.
   A dish (小笼包, 茶, ...) is drawn by Scenes.dishes[item].draw(p, cx, base, t) inside a w x h box whose bottom
   centre is (cx, base); it carries en and py for the label. scene.spots(show, t) returns where each dish already
   set down sits, [{i, item, x, y, w, h}] in picture pixels, so the app can make it a target.
   People stand on the right half, the important things in the middle band. Only rectangles, lines, discs and
   dither: no images, so a scene costs a few hundred bytes and can move. ES5 on purpose: the app is inlined into
   an iframe. */
var Scenes = (function () {
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;

  /* the pens every scene shares live in the library (LoCourse.art): these names are what the scenes below and
     src/scenes-u<N>.js have always called them by */
  var art = LoCourse.art;
  var pen = art.pen, person = art.person, restArm = art.restArm, reach = art.reach,
      steam = art.steam, stars = art.stars, ellipse = art.ellipse;

  /* ---- the pens of a Chinese table and a Shanghai street ---- */

  /* an arm from the shoulder at (sx, sy) to a hand at (hx, hy): a thin sleeve, a paper fist, a shadow under it.
     With noHand the elbow stops in a plain sleeve, for an arm drawn in two segments */
  function armTo(p, sx, sy, hx, hy, c, noHand) {
    var dx = hx - sx, dy = hy - sy, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)))), k;
    for (k = 0; k <= n; k++) {
      var x = Math.round(sx + dx * k / n), y = Math.round(sy + dy * k / n);
      p.rect(x - 2, y - 3, 5, 1, INK);
      p.rect(x - 2, y - 2, 5, 5, c === undefined ? MID : c);
      p.rect(x - 2, y + 3, 5, 1, DARK);
    }
    if (noHand) return;
    p.rect(hx - 2, hy - 2, 5, 5, PAPER); p.frame(hx - 2, hy - 2, 5, 5, INK);
  }
  /* an arm with an elbow at (ex, ey), so a raised or pointed arm reads as a joint and not a bar */
  function armBend(p, sx, sy, ex, ey, hx, hy, c) {
    armTo(p, sx, sy, ex, ey, c, true);
    armTo(p, ex, ey, hx, hy, c, false);
  }

  /* a plate a little from above, its rim's lowest point at base: an ink rim, a paper face, a mid well */
  function dishPlate(p, cx, base, rx, ry) {
    ellipse(p, cx, base - ry - 1, rx, ry, INK);
    ellipse(p, cx, base - ry - 2, rx - 1, Math.max(1, ry - 1), PAPER);
    ellipse(p, cx, base - ry - 3, Math.max(2, rx - 3), Math.max(1, ry - 2), MID);
    ellipse(p, cx, base - ry - 4, Math.max(1, rx - 4), Math.max(1, ry - 3), PAPER);
  }

  /* a bowl from the side, its saucer at base: the saucer, a foot, the round belly and the rim seen a little from
     above. Returns the row of the soup's surface, where a dish piles its food. */
  function bowlPen(p, cx, base, rx, ry) {
    var cy = base - ry - 4;
    ellipse(p, cx, base - 3, rx + 4, 4, INK);
    ellipse(p, cx, base - 4, rx + 3, 3, PAPER);
    p.rect(cx - 7, base - 7, 15, 5, MID); p.frame(cx - 7, base - 7, 15, 5, INK);
    ellipse(p, cx, cy, rx, ry, INK);
    ellipse(p, cx, cy, rx - 1, ry - 1, PAPER);
    p.rect(cx - rx + 4, cy + 1, 3, 1, MID);
    ellipse(p, cx, cy - ry + 3, rx, 5, INK);
    ellipse(p, cx, cy - ry + 4, rx - 1, 4, MID);
    p.rect(cx - rx + 3, cy - ry + 1, 5, 1, PAPER);
    return cy - ry + 4;
  }

  /* a dumpling: a paper purse, three pleats up to a twisted top, its shadow on the tray */
  function dumpling(p, x, y, r) {
    p.disc(x, y + 1, r, MID);
    p.disc(x, y, r, INK);
    p.disc(x, y - 1, r - 1, PAPER);
    p.rect(x - 2, y - r - 1, 3, 2, PAPER); p.frame(x - 1, y - r - 1, 3, 2, INK);
    p.line(x, y - r + 1, x - r + 1, y, MID);
    p.line(x, y - r + 1, x + r - 1, y, MID);
  }

  /* a bamboo steamer's tray, its lowest rim at base, with the inside in shade where the dumplings go */
  function steamerBody(p, cx, base) {
    var j, half;
    ellipse(p, cx, base - 2, 25, 3, MID);
    for (j = 0; j < 9; j++) {
      half = 23 - Math.round(j / 4);
      p.rect(cx - half, base - 11 + j, 2 * half + 1, 1, INK);
      p.rect(cx - half + 1, base - 11 + j, 2 * half - 1, 1, j % 3 === 0 ? DARK : MID);
    }
    ellipse(p, cx, base - 13, 24, 5, INK);
    ellipse(p, cx, base - 14, 23, 4, MID);
    ellipse(p, cx, base - 14, 21, 3, DARK);
    for (j = 0; j < 4; j++) p.line(cx - 22 + j * 3, base - 17, cx - 16 + j * 3, base - 11, DARK);
  }

  /* the lid off the steamer, tipped as it is lifted: rows of a disc sheared by tip px, the knob and slats on it */
  function lidLifted(p, cx, cy, tip) {
    var j, half, off;
    for (j = -8; j <= 8; j++) {
      half = Math.round(20 * Math.sqrt(1 - (j * j) / 64));
      off = Math.round(tip * (j + 8) / 16);
      p.rect(cx + off - half, cy + j, 2 * half + 1, 1, INK);
      if (half > 1) p.rect(cx + off - half + 1, cy + j, 2 * half - 1, 1, j < 2 ? PAPER : MID);
    }
    for (j = -1; j <= 1; j++) {
      p.line(cx + j * 9 + Math.round(tip * 0.4), cy - 6, cx + j * 9 + Math.round(tip * 0.6), cy + 6, DARK);
    }
    p.rect(cx - 3 + Math.round(tip * 0.6), cy - 11, 7, 4, PAPER);
    p.frame(cx - 3 + Math.round(tip * 0.6), cy - 11, 7, 4, INK);
  }

  /* the steamer's lid stood on its edge against the table: a bamboo disc edge-on, its knob out */
  function lidLean(p, cx, base) {
    ellipse(p, cx, base - 17, 7, 17, INK);
    ellipse(p, cx, base - 17, 6, 16, MID);
    ellipse(p, cx, base - 17, 4, 13, PAPER);
    p.rect(cx - 1, base - 18, 3, 2, MID);
    p.rect(cx - 2, base - 22, 6, 4, PAPER); p.frame(cx - 2, base - 22, 6, 4, INK);
    p.rect(cx - 7, base - 2, 15, 2, INK);
  }

  /* a small teapot: a loop handle, a spout, a squat body on a foot, a lid with a knob */
  function teapotPen(p, cx, base) {
    p.rect(cx + 14, base - 26, 2, 15, INK);
    p.rect(cx + 20, base - 24, 2, 13, INK);
    p.rect(cx + 16, base - 25, 4, 2, MID); p.rect(cx + 16, base - 14, 4, 2, MID);
    p.line(cx - 12, base - 22, cx - 21, base - 29, INK);
    p.line(cx - 12, base - 18, cx - 21, base - 25, INK);
    p.rect(cx - 23, base - 30, 3, 3, PAPER); p.frame(cx - 23, base - 30, 3, 3, INK);
    p.rect(cx - 9, base - 6, 19, 4, MID); p.frame(cx - 9, base - 6, 19, 4, INK);
    ellipse(p, cx, base - 17, 16, 11, INK);
    ellipse(p, cx, base - 17, 15, 10, PAPER);
    p.dither(cx - 12, base - 22, 24, 4, MID, 4);
    p.rect(cx - 12, base - 20, 4, 1, MID);
    ellipse(p, cx, base - 27, 10, 4, INK);
    ellipse(p, cx, base - 27, 9, 3, MID);
    p.disc(cx, base - 30, 2, INK); p.dot(cx, base - 31, MID);
  }

  /* a cola bottle: a dark body, a paper label, a tapered neck and a crown cap */
  function colaPen(p, cx, base) {
    p.rect(cx - 7, base - 22, 15, 22, INK);
    p.rect(cx - 6, base - 21, 13, 19, DARK);
    p.rect(cx - 5, base - 27, 11, 6, INK); p.rect(cx - 4, base - 26, 9, 5, DARK);
    p.rect(cx - 3, base - 32, 7, 5, INK); p.rect(cx - 2, base - 31, 5, 4, DARK);
    p.rect(cx - 4, base - 35, 9, 4, MID); p.frame(cx - 4, base - 35, 9, 4, INK);
    p.rect(cx - 6, base - 16, 13, 9, PAPER);
    p.rect(cx - 6, base - 16, 13, 1, MID); p.rect(cx - 6, base - 8, 13, 1, MID);
    p.rect(cx - 4, base - 14, 9, 2, DARK); p.rect(cx - 4, base - 11, 6, 1, MID);
    p.rect(cx - 6, base - 2, 13, 1, INK);
    p.rect(cx - 5, base - 20, 2, 2, MID);
  }

  /* a payment code on a card: three finder squares and a scatter of modules, the same pixels every time */
  function qrPen(p, x, y, n) {
    p.rect(x, y, n + 2, n + 2, PAPER); p.frame(x, y, n + 2, n + 2, INK);
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var fx = i < 3 ? 0 : i >= n - 3 ? n - 3 : -1, fy = j < 3 ? 0 : j >= n - 3 ? n - 3 : -1;
      if (fx >= 0 && fy >= 0 && !(fx === n - 3 && fy === n - 3)) {
        p.rect(x + 1 + fx, y + 1 + fy, 3, 3, INK);
        p.rect(x + 2 + fx, y + 2 + fy, 1, 1, PAPER);
      } else if ((i * 7 + j * 11 + i * j) % 5 < 2) p.dot(x + 1 + i, y + 1 + j, INK);
    }
  }

  /* a wisp of steam: a broken line that sways as it rises, two pixels then one at the top */
  function wisp(p, x, y, t, c) {
    var col = c === undefined ? PAPER : c, k, yy, xx;
    for (k = 0; k < 11; k++) {
      if (k % 4 === 3) continue;
      yy = y - k;
      xx = x + Math.round(Math.sin((t || 0) / 260 + k * 0.55) * 2);
      p.dot(xx, yy, col);
      p.dot(xx + 1, yy, col);
      if (k < 4) p.dot(xx + 2, yy, col);
      if (k > 6) p.dot(xx + 1, yy, MID);
    }
  }

  /* a brick wall: mid faces, dark joints and a course offset every other row, a little light in the brick */
  function brick(p, x, y, w, h) {
    p.rect(x, y, w, h, MID);
    for (var j = 0; j < h; j += 6) {
      p.rect(x, y + j, w, 1, DARK);
      for (var i = (Math.floor(j / 6) % 2) * 7; i < w; i += 14) p.rect(x + i, y + j + 1, 1, 5, DARK);
    }
    p.dither(x, y, w, h, PAPER, 4);
  }

  /* the window of a lane house: a lattice over grey roofs and a strip of sky */
  function laneWindow(p, x, y, w, h) {
    p.rect(x, y, w, h, PAPER);
    p.dither(x, y, w, Math.floor(h / 2), MID, 2);
    p.rect(x, y + h - 9, w, 9, MID);
    p.rect(x + 3, y + h - 13, 8, 5, DARK); p.rect(x + 17, y + h - 15, 10, 7, DARK);
    p.rect(x + 32, y + h - 12, 7, 4, DARK);
    p.frame(x - 2, y - 2, w + 4, h + 4, INK);
    p.rect(x - 2, y - 2, w + 4, 3, PAPER); p.rect(x - 2, y - 2, w + 4, 1, INK);
    p.rect(x + Math.floor(w / 2) - 1, y - 2, 2, h + 4, INK);
    p.rect(x - 2, y + Math.floor(h / 2) - 1, w + 4, 2, INK);
  }

  /* the tablecloth of the dumpling house, seen from just above: a calm cloth with a faint lattice, a paper edge */
  function tableCloth(p) {
    p.rect(0, 0, 160, 96, PAPER);
    for (var x = 6; x < 160; x += 26) p.dither(x, 0, 6, 96, MID, 4);
    for (var y = 6; y < 96; y += 26) p.dither(0, y, 160, 6, MID, 4);
    p.rect(0, 92, 160, 4, MID); p.rect(0, 91, 160, 1, DARK);
  }

  /* a pan of pan-fried buns on the counter: the iron pan with its handle, the oil, two rows of buns */
  function panPen(p, cx, base) {
    var r, c, x, y;
    ellipse(p, cx, base - 3, 35, 8, INK);
    ellipse(p, cx, base - 4, 33, 7, DARK);
    ellipse(p, cx, base - 5, 30, 5, MID);
    p.rect(cx + 30, base - 8, 10, 3, INK); p.rect(cx + 38, base - 7, 4, 1, MID);
    for (r = 0; r < 2; r++) for (c = 0; c < 4; c++) {
      x = cx - 21 + c * 14 + (r ? 4 : 0);
      y = base - 6 - r * 5;
      p.rect(x - 5, y - 2, 11, 3, DARK);
      ellipse(p, x, y - 4, 5, 4, INK);
      ellipse(p, x, y - 4, 4, 3, PAPER);
      p.rect(x - 5, y - 1, 11, 1, MID);
      p.dot(x - 2, y - 7, MID);
    }
  }

  /* a sealed cup of milk tea: a paper cup, the tea showing, a dome lid and a straw */
  function teaCupPen(p, x, y, h, straw) {
    var j, half;
    for (j = 0; j < h; j++) {
      half = Math.round(4 + 3 * j / h);
      p.rect(x - half, y - h + j, 2 * half + 1, 1, INK);
      p.rect(x - half + 1, y - h + j, 2 * half - 1, 1, PAPER);
      if (j >= Math.floor(h * 0.3)) p.rect(x - half + 2, y - h + j, 2 * half - 3, 1, DARK);
    }
    p.rect(x - 6, y - Math.floor(h * 0.55), 13, 2, MID);
    p.dot(x - 3, y - Math.floor(h * 0.25), PAPER); p.dot(x + 2, y - Math.floor(h * 0.4), PAPER);
    ellipse(p, x, y - h, 7, 3, INK); ellipse(p, x, y - h - 1, 6, 2, PAPER);
    if (straw !== false) { p.line(x + 3, y - h - 1, x + 7, y - h - 12, INK); p.line(x + 4, y - h - 1, x + 8, y - h - 12, MID); }
  }

  var DISHES = {
    "茶": { en: "tea", py: "chá", w: 46, h: 36, draw: function (p, cx, base) {
      dishPlate(p, cx, base, 21, 5);
      teapotPen(p, cx, base - 3);
    } },
    "可乐": { en: "cola", py: "kělè", w: 30, h: 38, draw: function (p, cx, base) {
      colaPen(p, cx, base);
    } },
    "小笼包": { en: "soup dumplings", py: "xiǎolóngbāo", w: 50, h: 34, draw: function (p, cx, base, t) {
      steamerBody(p, cx, base);
      dumpling(p, cx - 11, base - 17, 5);
      dumpling(p, cx + 1, base - 18, 5);
      dumpling(p, cx + 12, base - 16, 5);
      dumpling(p, cx - 5, base - 23, 4);
      dumpling(p, cx + 7, base - 23, 4);
      wisp(p, cx - 6, base - 26, t, MID); wisp(p, cx + 6, base - 28, t + 300, MID);
    } },
    "馄饨": { en: "wontons", py: "húntun", w: 48, h: 38, draw: function (p, cx, base, t) {
      var surf = bowlPen(p, cx, base, 20, 11), k;
      for (k = 0; k < 3; k++) {
        var x = cx - 10 + k * 10, y = surf - 2 - (k % 2);
        p.rect(x - 3, y, 7, 4, PAPER); p.frame(x - 3, y, 7, 4, INK);
        p.line(x - 3, y, x, y - 3, INK); p.line(x, y - 3, x + 3, y, INK);
        p.dot(x, y + 1, MID);
      }
      p.rect(cx - 4, surf + 2, 2, 1, DARK); p.rect(cx + 6, surf + 1, 2, 1, DARK); p.rect(cx + 1, surf + 3, 2, 1, DARK);
      p.line(cx + 13, surf, cx + 20, surf - 12, INK); p.line(cx + 14, surf, cx + 21, surf - 12, PAPER);
      wisp(p, cx - 6, surf - 8, t, MID); wisp(p, cx + 5, surf - 9, t + 300, MID);
    } },
    "葱油拌面": { en: "scallion noodles", py: "cōngyóu bànmiàn", w: 48, h: 38, draw: function (p, cx, base, t) {
      var surf = bowlPen(p, cx, base, 20, 11), k;
      for (k = 0; k < 7; k++) {
        p.rect(cx - 14 + (k % 2) * 2, surf - 2 + k, 26 - (k % 3) * 3, 1, k % 2 ? PAPER : MID);
      }
      p.rect(cx - 9, surf - 1, 10, 1, DARK); p.rect(cx + 2, surf + 1, 9, 1, DARK);
      p.rect(cx - 4, surf + 3, 6, 1, MID);
      p.line(cx - 8, surf - 2, cx - 12, surf - 10, MID); p.line(cx + 3, surf - 2, cx + 1, surf - 11, MID);
      p.dot(cx - 2, surf - 8, DARK); p.dot(cx + 6, surf - 5, DARK);
      wisp(p, cx - 5, surf - 9, t, MID); wisp(p, cx + 6, surf - 10, t + 300, MID);
    } },
    "炒青菜": { en: "stir-fried greens", py: "chǎo qīngcài", w: 48, h: 38, draw: function (p, cx, base) {
      dishPlate(p, cx, base, 22, 6);
      [[-8, -14, 9, 5], [5, -16, 10, 5], [-1, -11, 8, 4], [10, -12, 7, 4]].forEach(function (l) {
        ellipse(p, cx + l[0], base + l[1], l[2], l[3], INK);
        ellipse(p, cx + l[0], base + l[1] - 1, l[2] - 1, l[3] - 1, MID);
        p.line(cx + l[0] - 3, base + l[1], cx + l[0] + 5, base + l[1] + 2, PAPER);
      });
      p.rect(cx - 12, base - 8, 4, 1, PAPER); p.rect(cx + 6, base - 9, 3, 1, PAPER);
      p.rect(cx - 2, base - 7, 3, 1, DARK);
    } }
  };

  /* the serve layout is the library's too, bound to this course's dish table */
  var serve = art.serve(DISHES);
  var serveBoxes = serve.serveBoxes, servePlace = serve.servePlace,
      serveSpots = serve.serveSpots, serveDraw = serve.serveDraw;

  /* ---- 4-1 the breakfast stall in a lane: the auntie at her pan ---- */
  var breakfast = {
    acts: ["qr", "bag"], fy: 48,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 132, k;
      p.rect(0, 0, 160, 96, PAPER);
      brick(p, 0, 0, 160, 44);
      p.rect(0, 44, 160, 3, DARK); p.rect(0, 47, 160, 1, INK);
      /* the stall's board, its prices on the right */
      p.rect(8, 8, 46, 20, INK); p.frame(7, 7, 48, 22, DARK);
      p.rect(12, 12, 24, 2, PAPER); p.rect(12, 17, 32, 2, MID); p.rect(12, 22, 18, 2, MID);
      p.digits("18", 44, 12, PAPER);
      /* the auntie behind the counter, the pan of buns in front of her */
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 69, 1, 24, MID);
      p.dither(0, 66, 160, 3, MID, 4);
      panPen(p, 52, 67);
      wisp(p, 34, 54, t, PAPER); wisp(p, 52, 51, t, PAPER); wisp(p, 70, 54, t, PAPER);
      wisp(p, 43, 50, t + 260, MID); wisp(p, 61, 49, t + 520, MID);
      /* a jar of vinegar on the left, a pot of soy milk by her hand */
      p.box(10, 50, 13, 16, PAPER); p.rect(10, 48, 13, 3, INK); p.rect(13, 54, 7, 7, MID);
      p.box(96, 50, 16, 16, MID); p.rect(95, 48, 18, 3, INK); p.rect(101, 46, 6, 2, INK);
      if (a === "qr") {
        armBend(p, x - 14, 56, 106, 52, 84, 44, PAPER);
        qrPen(p, 62, 34, 18);
      } else if (a === "bag") {
        p.rect(66, 32, 18, 24, PAPER); p.frame(66, 32, 18, 24, INK);
        p.dither(67, 33, 16, 22, MID, 4);
        p.rect(66, 32, 18, 3, MID); p.rect(68, 29, 4, 4, PAPER); p.frame(68, 29, 4, 4, INK);
        p.rect(70, 40, 10, 1, DARK); p.rect(70, 44, 7, 1, MID);
        armBend(p, x - 14, 56, 104, 50, 86, 34, PAPER);
      } else restArm(p, x - 20, 61);
      restArm(p, x + 6, 61);
    },
    spots: function (show, t) { return serveSpots(show, t); }
  };

  /* ---- 4-2 and 4-3 the dumpling house: our table, the waiter, the steamer's lid ---- */
  var xlb = {
    acts: ["menu", "serve", "bill", "qr"], fy: 48,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 132;
      if (a === "serve") { tableCloth(p); serveDraw(p, s.show || [], t, s.picks); return; }
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 30, MID, 4);
      laneWindow(p, 8, 8, 42, 24);
      p.box(56, 6, 22, 24, PAPER);
      p.rect(56, 6, 22, 2, INK); p.rect(60, 11, 14, 1, DARK); p.rect(60, 15, 10, 1, DARK);
      p.rect(59, 21, 16, 1, MID); p.rect(61, 25, 12, 1, MID);
      p.line(104, 0, 104, 12, INK); p.rect(97, 12, 15, 3, DARK); p.rect(94, 15, 21, 2, MID);
      p.dither(92, 17, 25, 2, PAPER, 2);
      /* the waiter and the table, the steamer open in front of him */
      person(p, x, 36, { hair: "short", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(0, 66, 118, 5, PAPER); p.frame(-1, 65, 119, 7, INK);
      p.rect(0, 71, 118, 25, DARK); p.dither(2, 73, 114, 21, MID, 4);
      steamerBody(p, 40, 68);
      dumpling(p, 30, 50, 5); dumpling(p, 40, 49, 5); dumpling(p, 50, 50, 5);
      dumpling(p, 35, 44, 4); dumpling(p, 45, 44, 4);
      wisp(p, 28, 41, t, MID); wisp(p, 50, 41, t + 300, MID);
      if (a === "qr") {
        lidLean(p, 20, 66);
        p.rect(76, 64, 24, 3, INK);
        p.rect(78, 42, 22, 22, PAPER); p.frame(77, 41, 24, 24, INK);
        qrPen(p, 80, 44, 18);
      } else if (a === "menu") {
        lidLean(p, 20, 66);
        armBend(p, x - 14, 56, 104, 54, 98, 46, PAPER);
        p.rect(x - 58, 34, 20, 26, PAPER); p.frame(x - 59, 33, 22, 28, INK);
        p.rect(x - 55, 38, 12, 2, DARK); p.rect(x - 55, 43, 14, 1, MID);
        p.rect(x - 55, 47, 12, 1, MID); p.rect(x - 55, 51, 14, 1, MID); p.rect(x - 55, 55, 9, 1, MID);
      } else if (a === "bill") {
        lidLean(p, 20, 66);
        armBend(p, x - 14, 56, 104, 54, 98, 46, PAPER);
        p.rect(x - 54, 34, 16, 26, PAPER); p.frame(x - 55, 33, 18, 28, INK);
        p.rect(x - 52, 37, 10, 1, DARK); p.rect(x - 52, 41, 12, 1, MID);
        p.rect(x - 52, 45, 8, 1, MID); p.rect(x - 52, 49, 12, 1, MID);
        p.rect(x - 52, 54, 10, 1, DARK);
      } else {
        /* the lid lifted off and held up: the steam comes out of the open steamer */
        lidLifted(p, 88, 38 + Math.round(Math.sin(t / 700)), 5);
        armBend(p, x - 14, 56, x - 16, 42, x - 24, 36, PAPER);
      }
      restArm(p, x + 5, 65);
    },
    spots: function (show, t) { return serveSpots(show, t); }
  };

  /* ---- 4-4 the milk tea counter: the clerk with a shaker, the pickup shelf ---- */
  var milktea = {
    acts: ["ticket", "pickup"], fy: 48,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 128, k;
      var jig = Math.round(Math.sin(t / 110) * 2), lift = Math.floor(t / 220) % 2;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 18, MID, 4);
      /* the menu board: three cups, three prices */
      p.rect(4, 6, 88, 28, INK); p.frame(3, 5, 90, 30, DARK);
      for (k = 0; k < 3; k++) {
        var bx = 10 + k * 28;
        p.box(bx + 5, 10, 9, 13, MID); p.rect(bx + 4, 9, 11, 2, PAPER);
        p.rect(bx + 7, 14, 5, 5, DARK); p.line(bx + 12, 10, bx + 15, 6, PAPER);
        p.digits(["8", "12", "15"][k], bx + 5, 25, PAPER);
      }
      /* the cup sealer and a sleeve of cups on the left of the counter */
      p.box(6, 40, 32, 20, MID); p.rect(9, 43, 26, 2, DARK);
      p.rect(14, 46, 16, 3, INK); p.rect(20, 40, 4, 6, DARK);
      for (k = 0; k < 3; k++) { p.rect(44 + k * 1, 52 - k * 3, 9, 4, PAPER); p.frame(44 + k, 52 - k * 3, 9, 4, INK); }
      /* the clerk */
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      /* the counter */
      p.rect(0, 66, 160, 4, PAPER); p.frame(-1, 65, 161, 6, INK);
      p.rect(0, 70, 160, 26, DARK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 73, 1, 21, MID);
      p.dither(0, 70, 160, 3, MID, 4);
      if (a === "ticket") {
        armBend(p, x - 14, 56, 100, 52, 84, 44, PAPER);
        p.rect(66, 36, 16, 20, PAPER); p.frame(65, 35, 18, 22, INK);
        p.digits("32", 68, 38, INK);
        p.rect(68, 47, 12, 1, MID); p.rect(68, 50, 8, 1, MID);
      } else if (a === "pickup") {
        p.rect(64 - 2, 64, 3, 2, DARK);
        teaCupPen(p, 64 + jig, 65, 19, true);
        p.rect(50, 58, 9, 8, PAPER); p.frame(50, 58, 9, 8, INK); p.rect(51, 60, 7, 3, DARK);
        restArm(p, x - 20, 65);
      } else {
        /* the shaker cup in both hands, shaken: the cup by the counter, the right arm across */
        var cy = 62 + lift, cx2 = x - 24;
        teaCupPen(p, cx2, cy, 19, false);
        p.rect(cx2 - 8, cy - 21, 17, 3, MID); p.frame(cx2 - 8, cy - 21, 17, 3, INK);
        armBend(p, x - 14, 56, cx2 + 14, 58, cx2 - 5, cy - 10, MID);
        armBend(p, x + 14, 56, cx2 + 16, 54, cx2 + 6, cy - 12, MID);
        if (lift) { p.rect(cx2 - 15, cy - 24, 2, 2, DARK); p.rect(cx2 + 13, cy - 24, 2, 2, DARK); }
      }
      restArm(p, x + 2, 65);
    },
    spots: function (show, t) { return serveSpots(show, t); }
  };

  /* the drawing kit for the other units' scene files (src/scenes-u<N>.js): they add their scenes to Scenes
     with the same pens, people and serve layout as unit 4 */
  var kit = {
    INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
    person: person, restArm: restArm, reach: reach, steam: steam, stars: stars, ellipse: ellipse,
    armTo: armTo, armBend: armBend, dishPlate: dishPlate, bowlPen: bowlPen, brick: brick, laneWindow: laneWindow,
    qrPen: qrPen, steamerBody: steamerBody, lidLifted: lidLifted, lidLean: lidLean, dumpling: dumpling, wisp: wisp,
    teaCupPen: teaCupPen, serveDraw: serveDraw, serveSpots: serveSpots
  };
  return { pen: pen, kit: kit, breakfast: breakfast, xlb: xlb, milktea: milktea, dishes: DISHES, serveSpots: serveSpots };
})();
if (typeof module !== "undefined") module.exports = Scenes;
