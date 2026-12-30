/* French for travel: the scenes, drawn in code into a 160 x 96 buffer of the four tones (0 ink, 1 dark, 2 mid,
   3 paper). MIT License. Each scene: { acts: [...], fy, draw(g, t, st), spots(show, t) }; g = {W, H, buf},
   t = ms since the scene began, st = {talk: true while the person on the right speaks, act: the latest act named
   by a line, or "", show: the dishes on the table for the "serve" act}. fy is the row the smallest screen centres
   its 48-row crop on, so the faces and the key thing stay between rows 24 and 72.
   A dish (café, steak-frites, ...) is drawn by Scenes.dishes[item].draw(p, cx, base, t) inside a w x h box whose
   bottom centre is (cx, base); it carries fr, zh and en for the label. scene.spots(show, t) returns where each dish
   already set down sits, [{i, item, x, y, w, h}] in picture pixels, so the app can make it a target.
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

  /* ---- the pens of a Paris table and a Paris street ---- */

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

  /* a paper bag held out or stood up: a creased body, a folded mouth and a light handle fold */
  function paperBag(p, x, y, w, h) {
    p.rect(x, y + 2, w, h - 2, PAPER); p.frame(x, y + 2, w, h - 2, INK);
    p.rect(x + 1, y + 2, w - 2, 3, MID);
    p.rect(x + 2, y, w - 4, 3, PAPER); p.frame(x + 2, y, w - 4, 3, INK);
    p.line(x + 1, y + 7, x + 1, y + h - 2, MID);
    p.rect(x + 3, y + 9, w - 8, 1, DARK);
    p.rect(x + 3, y + 13, w - 11, 1, MID);
    p.dither(x + 1, y + 5, w - 2, h - 7, MID, 4);
  }

  /* a baguette stood on its end at (x, base): a long tapered loaf, an ink edge, three slashes, a paper cut face;
     lean moves the top to the side, in pixels */
  function baguette(p, x, base, h, lean) {
    var j, half, xx, k;
    for (j = 0; j < h; j++) {
      xx = x + Math.round((lean || 0) * j / h);
      half = j < 2 || j > h - 3 ? 1 : j < h * 0.18 || j > h * 0.82 ? 2 : 3;
      p.rect(xx - half, base - 1 - j, 2 * half + 1, 1, INK);
      p.rect(xx - half + 1, base - 1 - j, 2 * half - 1, 1, MID);
      if (j > h * 0.2 && j < h * 0.8) p.dot(xx - 1, base - 1 - j, PAPER);
    }
    /* the slashes across it */
    for (k = 0; k < 3; k++) {
      j = Math.round(h * (0.30 + k * 0.2));
      xx = x + Math.round((lean || 0) * j / h);
      p.line(xx - 3, base - 1 - j + 1, xx + 2, base - 1 - j - 3, PAPER);
      p.line(xx - 2, base - 1 - j + 1, xx + 3, base - 1 - j - 3, MID);
    }
    /* the cut top, pale */
    xx = x + Math.round((lean || 0));
    p.rect(xx - 1, base - h - 1, 3, 2, PAPER);
  }

  /* a croissant: a solid baked crescent, its horns down, an ink edge and two pale scores */
  function croissant(p, cx, cy, r) {
    var k, t, a, x, y, th;
    for (k = 0; k <= 16; k++) {
      t = k / 16;
      a = Math.PI + t * Math.PI;
      x = cx + Math.round(Math.cos(a) * r);
      y = cy + Math.round(Math.sin(a) * r * 0.75) - 1;
      th = 2 + Math.round((r - 3) * Math.sin(t * Math.PI));
      p.rect(x, y, 1, th, DARK);
      p.dot(x, y, INK); p.dot(x, y + th - 1, INK);
      if (k === 5 || k === 11) p.dot(x, y + 1, MID);
      if (k === 6 || k === 10) p.dot(x, y + 2, PAPER);
    }
  }

  /* a five-euro note held out: an ink border, a mid frame, a round seal and a digit at each end */
  function notePen(p, x, y) {
    var k;
    p.rect(x, y, 20, 10, PAPER); p.frame(x, y, 20, 10, INK);
    p.rect(x + 1, y + 1, 18, 8, MID); p.rect(x + 2, y + 2, 16, 6, PAPER);
    p.disc(x + 10, y + 5, 3, MID); p.disc(x + 10, y + 5, 2, PAPER); p.dot(x + 10, y + 5, MID);
    p.digits("5", x + 3, y + 3, INK); p.digits("5", x + 15, y + 3, INK);
    for (k = 0; k < 3; k++) p.rect(x + 4 + k * 4, y + 7, 2, 1, MID);
  }

  /* a card terminal stood up: a dark body, a pale screen with two lines, a keypad and the paper slot on top */
  function terminal(p, x, y, w, h) {
    var i, j;
    p.rect(x + 2, y - 2, w - 6, 3, DARK); p.frame(x + 2, y - 2, w - 6, 3, INK);
    p.rect(x, y, w, h, DARK); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, Math.round(h * 0.36), PAPER);
    p.frame(x + 2, y + 2, w - 4, Math.round(h * 0.36), MID);
    p.rect(x + 4, y + 4, w - 9, 1, DARK);
    p.rect(x + 4, y + 6, w - 13, 1, MID);
    for (j = 0; j < 2; j++) for (i = 0; i < 3; i++) p.rect(x + 3 + i * 5, y + Math.round(h * 0.5) + j * 4, 3, 2, PAPER);
    p.rect(x + w - 8, y + h - 5, 5, 2, MID);
  }

  /* a bistro table seen from just above: pale marble, a few grey veins, the dark rim at the foot */
  function marbleTable(p) {
    var veins = [[0, 18, 46, 30], [58, 6, 40, 34], [104, 12, 52, 26], [10, 66, 42, 50], [92, 58, 60, 44]];
    p.rect(0, 0, 160, 96, PAPER);
    p.dither(0, 0, 160, 96, MID, 4);
    veins.forEach(function (v, k) {
      p.line(v[0], v[1], v[2], v[3], MID);
      p.line(v[0] + 1, v[1] + 1, v[2] + 1, v[3], MID);
      p.line(v[0] + 2, v[1], v[2] - 2, v[3] - 1, PAPER);
      if (k % 2 === 0) p.line(v[0] + 6, v[1] + 3, v[2] - 8, v[3] + 1, DARK);
    });
    p.rect(0, 90, 160, 6, MID); p.rect(0, 89, 160, 1, DARK); p.rect(0, 94, 160, 2, INK);
  }

  /* ---- the dishes of unit 3's tables, drawn big for the serve close-up ---- */

  var DISHES = {
    "cafe": { fr: "café", zh: "咖啡", en: "coffee", w: 36, h: 34, draw: function (p, cx, base, t) {
      var j, half;
      ellipse(p, cx, base - 3, 15, 4, INK);
      ellipse(p, cx, base - 4, 14, 3, PAPER);
      ellipse(p, cx, base - 5, 11, 2, MID);
      ellipse(p, cx, base - 6, 10, 1, PAPER);
      for (j = 0; j < 11; j++) {
        half = 5 + Math.round(2 * (10 - j) / 10);
        p.rect(cx - half, base - 17 + j, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(cx - half + 1, base - 17 + j, 2 * half - 1, 1, PAPER);
      }
      p.rect(cx + 6, base - 14, 4, 6, INK); p.rect(cx + 7, base - 13, 2, 4, PAPER);
      ellipse(p, cx, base - 17, 7, 2, INK);
      ellipse(p, cx, base - 18, 6, 1, DARK);
      p.rect(cx - 3, base - 19, 6, 1, MID);
      wisp(p, cx - 2, base - 21, t, MID); wisp(p, cx + 3, base - 23, t + 300, MID);
    } },
    "creme": { fr: "crème", zh: "奶咖", en: "coffee with milk", w: 44, h: 34, draw: function (p, cx, base, t) {
      var j, half;
      ellipse(p, cx, base - 3, 18, 4, INK);
      ellipse(p, cx, base - 4, 17, 3, PAPER);
      ellipse(p, cx, base - 5, 13, 2, MID);
      for (j = 0; j < 13; j++) {
        half = 7 + Math.round(4 * (12 - j) / 12);
        p.rect(cx - half, base - 21 + j, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(cx - half + 1, base - 21 + j, 2 * half - 1, 1, PAPER);
      }
      p.rect(cx + 9, base - 17, 4, 8, INK); p.rect(cx + 10, base - 16, 2, 6, PAPER);
      /* the foam: a pale dome, a little coffee round its edge */
      ellipse(p, cx, base - 21, 10, 3, INK);
      ellipse(p, cx, base - 22, 9, 2, PAPER);
      p.dither(cx - 7, base - 23, 15, 2, MID, 2);
      p.rect(cx - 8, base - 21, 4, 1, DARK); p.rect(cx + 5, base - 20, 3, 1, DARK);
      wisp(p, cx - 3, base - 25, t, MID); wisp(p, cx + 4, base - 27, t + 300, MID);
    } },
    "the": { fr: "thé", zh: "茶", en: "tea", w: 40, h: 34, draw: function (p, cx, base, t) {
      ellipse(p, cx - 2, base - 3, 16, 4, INK);
      ellipse(p, cx - 2, base - 4, 15, 3, PAPER);
      /* the pot-like cup: a round belly, a spout, a lid and its knob */
      p.line(cx - 10, base - 17, cx - 15, base - 21, INK);
      p.line(cx - 9, base - 14, cx - 14, base - 18, INK);
      p.rect(cx - 15, base - 21, 3, 3, PAPER); p.frame(cx - 15, base - 21, 3, 3, INK);
      ellipse(p, cx - 2, base - 14, 10, 8, INK);
      ellipse(p, cx - 2, base - 14, 9, 7, PAPER);
      p.dither(cx - 10, base - 16, 17, 3, MID, 4);
      ellipse(p, cx - 2, base - 22, 8, 2, INK);
      ellipse(p, cx - 2, base - 23, 7, 1, PAPER);
      p.disc(cx - 2, base - 25, 2, INK); p.dot(cx - 2, base - 26, MID);
      /* the handle and the tag on its string */
      p.rect(cx + 8, base - 19, 3, 9, INK); p.rect(cx + 11, base - 18, 2, 7, INK);
      p.rect(cx + 9, base - 17, 2, 5, PAPER);
      p.line(cx + 3, base - 23, cx + 10, base - 9, DARK);
      p.box(cx + 8, base - 10, 9, 8, PAPER);
      p.rect(cx + 10, base - 8, 5, 1, DARK); p.rect(cx + 10, base - 6, 3, 1, MID);
      wisp(p, cx - 4, base - 28, t, MID); wisp(p, cx + 2, base - 30, t + 300, MID);
    } },
    "chocolat": { fr: "chocolat chaud", zh: "热巧克力", en: "hot chocolate", w: 38, h: 38, draw: function (p, cx, base, t) {
      var j, half;
      ellipse(p, cx, base - 2, 11, 3, INK);
      ellipse(p, cx, base - 3, 10, 2, PAPER);
      for (j = 0; j < 16; j++) {
        half = 7 + Math.round(1 * j / 15);
        p.rect(cx - half, base - 23 + j, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(cx - half + 1, base - 23 + j, 2 * half - 1, 1, PAPER);
      }
      p.rect(cx + 8, base - 21, 3, 11, INK); p.rect(cx + 11, base - 20, 2, 9, INK); p.rect(cx + 9, base - 19, 2, 7, PAPER);
      p.rect(cx - 7, base - 20, 15, 4, MID);
      ellipse(p, cx, base - 23, 8, 2, INK);
      ellipse(p, cx, base - 24, 7, 1, DARK);
      p.dither(cx - 5, base - 24, 11, 2, MID, 2);
      wisp(p, cx - 3, base - 27, t, MID); wisp(p, cx + 3, base - 29, t + 300, MID);
    } },
    "carafe": { fr: "carafe d'eau", zh: "一壶水", en: "water jug", w: 40, h: 40, draw: function (p, cx, base) {
      var j, half;
      ellipse(p, cx, base - 2, 12, 3, INK);
      ellipse(p, cx, base - 3, 11, 2, PAPER);
      for (j = 0; j < 24; j++) {
        half = 7 + Math.round(3 * j / 23);
        p.rect(cx - half, base - 27 + j, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(cx - half + 1, base - 27 + j, 2 * half - 1, 1, PAPER);
      }
      /* the water, pale under its line */
      for (j = 0; j < 14; j++) {
        half = 8 + Math.round(2 * j / 13);
        p.rect(cx - half + 1, base - 16 + j, 2 * half - 1, 1, MID);
      }
      p.dither(cx - 8, base - 16, 17, 13, PAPER, 4);
      p.rect(cx - 7, base - 17, 15, 1, PAPER);
      /* the neck, the lip and the spout */
      p.rect(cx - 4, base - 32, 9, 6, PAPER); p.frame(cx - 4, base - 32, 9, 6, INK);
      p.rect(cx - 6, base - 35, 13, 3, PAPER); p.frame(cx - 6, base - 35, 13, 3, INK);
      p.line(cx - 6, base - 34, cx - 11, base - 33, INK);
      p.line(cx - 6, base - 33, cx - 10, base - 32, INK);
      p.line(cx - 11, base - 33, cx - 10, base - 32, INK);
      /* the handle */
      p.rect(cx + 9, base - 26, 2, 17, INK); p.rect(cx + 15, base - 25, 2, 15, INK);
      p.rect(cx + 11, base - 25, 4, 2, INK); p.rect(cx + 11, base - 12, 4, 2, INK);
      p.rect(cx + 10, base - 24, 2, 12, PAPER);
      /* a shine down the glass */
      p.rect(cx - 5, base - 24, 1, 8, PAPER);
    } },
    "steak": { fr: "steak-frites", zh: "牛排薯条", en: "steak and fries", w: 48, h: 36, draw: function (p, cx, base) {
      var k;
      dishPlate(p, cx, base, 22, 7);
      /* the steak: a thick dark cut, a paper fat edge and grill marks */
      ellipse(p, cx - 4, base - 15, 13, 7, INK);
      ellipse(p, cx - 4, base - 16, 12, 6, DARK);
      for (k = 0; k < 3; k++) p.line(cx - 13 + k * 6, base - 11, cx - 9 + k * 6, base - 20, MID);
      p.rect(cx - 15, base - 21, 5, 2, PAPER); p.rect(cx - 17, base - 19, 3, 3, PAPER);
      p.rect(cx - 9, base - 22, 3, 1, MID);
      /* the fries, piled at the right of the plate */
      for (k = 0; k < 4; k++) {
        p.rect(cx + 9 + k * 3, base - 21 + (k % 3) * 2, 2, 12 - (k % 3) * 2, MID);
        p.rect(cx + 9 + k * 3, base - 21 + (k % 3) * 2, 1, 12 - (k % 3) * 2, INK);
      }
      p.rect(cx + 8, base - 9, 13, 2, DARK);
      p.dot(cx - 14, base - 22, DARK); p.dot(cx - 12, base - 23, MID);
    } },
    "poulet": { fr: "poulet rôti", zh: "烤鸡", en: "roast chicken", w: 48, h: 36, draw: function (p, cx, base) {
      dishPlate(p, cx, base, 22, 7);
      /* the leg: a fat joint, the bone out to the right in its paper frill */
      ellipse(p, cx - 8, base - 15, 13, 8, INK);
      ellipse(p, cx - 8, base - 16, 12, 7, DARK);
      p.rect(cx - 16, base - 21, 7, 2, MID); p.rect(cx - 12, base - 23, 6, 2, MID);
      p.rect(cx - 18, base - 19, 4, 3, PAPER);
      p.line(cx - 14, base - 9, cx - 6, base - 20, PAPER);
      p.line(cx - 11, base - 8, cx - 3, base - 19, MID);
      /* the bone and the frill around it */
      p.rect(cx + 2, base - 17, 5, 4, PAPER); p.frame(cx + 2, base - 17, 5, 4, INK);
      p.rect(cx + 7, base - 20, 5, 9, PAPER); p.frame(cx + 7, base - 20, 5, 9, INK);
      p.rect(cx + 8, base - 20, 1, 9, MID); p.rect(cx + 10, base - 20, 1, 9, MID);
      p.rect(cx + 12, base - 17, 3, 4, PAPER); p.frame(cx + 12, base - 17, 3, 4, INK);
      p.disc(cx + 15, base - 15, 2, INK); p.dot(cx + 15, base - 15, PAPER);
      p.dot(cx + 16, base - 11, DARK); p.dot(cx + 13, base - 10, MID);
    } },
    "poisson": { fr: "poisson du jour", zh: "今日鱼", en: "fish of the day", w: 48, h: 34, draw: function (p, cx, base) {
      dishPlate(p, cx, base, 22, 6);
      /* the whole fish: a mid body, a paper belly, the tail and a lemon */
      ellipse(p, cx - 3, base - 14, 14, 6, INK);
      ellipse(p, cx - 3, base - 14, 13, 5, MID);
      p.rect(cx - 14, base - 12, 20, 2, PAPER);
      for (var k = 0; k < 3; k++) p.line(cx - 8 + k * 5, base - 17, cx - 6 + k * 5, base - 13, DARK);
      p.disc(cx - 12, base - 16, 2, PAPER); p.dot(cx - 12, base - 16, INK);
      p.line(cx - 8, base - 18, cx - 7, base - 10, DARK);
      p.line(cx + 10, base - 14, cx + 19, base - 18, INK);
      p.line(cx + 10, base - 14, cx + 19, base - 10, INK);
      p.line(cx + 19, base - 18, cx + 19, base - 10, INK);
      p.line(cx + 12, base - 14, cx + 18, base - 17, MID);
      p.line(cx + 12, base - 14, cx + 18, base - 11, MID);
      p.line(cx - 6, base - 20, cx - 2, base - 17, MID);
      /* the lemon, cut: a paper disc with its cross */
      ellipse(p, cx + 12, base - 22, 4, 3, INK);
      ellipse(p, cx + 12, base - 22, 3, 2, PAPER);
      p.rect(cx + 9, base - 22, 7, 1, MID); p.rect(cx + 12, base - 24, 1, 5, MID);
    } },
    "brulee": { fr: "crème brûlée", zh: "焦糖布丁", en: "crème brûlée", w: 40, h: 30, draw: function (p, cx, base) {
      var k;
      ellipse(p, cx, base - 2, 14, 3, INK);
      ellipse(p, cx, base - 3, 13, 2, PAPER);
      /* the fluted ramekin, paper with mid ribs */
      for (k = 0; k < 12; k++) {
        p.rect(cx - 10 + k * 2, base - 16, 2, 12, k % 2 ? PAPER : MID);
      }
      p.rect(cx - 10, base - 4, 21, 2, INK);
      p.frame(cx - 10, base - 16, 21, 12, INK);
      /* the burnt sugar top: dark, two paper shines */
      ellipse(p, cx, base - 16, 11, 3, INK);
      ellipse(p, cx, base - 17, 10, 2, DARK);
      p.rect(cx - 5, base - 19, 4, 1, PAPER); p.dot(cx + 3, base - 18, PAPER); p.dot(cx - 8, base - 17, MID);
    } },
    "mousse": { fr: "mousse au chocolat", zh: "巧克力慕斯", en: "chocolate mousse", w: 38, h: 40, draw: function (p, cx, base) {
      var j, half;
      ellipse(p, cx, base - 2, 11, 3, INK);
      ellipse(p, cx, base - 3, 10, 2, PAPER);
      /* the glass: a tumbler, the mousse dark, a pale cream on top */
      for (j = 0; j < 27; j++) {
        half = 6 + Math.round(2 * (26 - j) / 26);
        p.rect(cx - half, base - 29 + j, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(cx - half + 1, base - 29 + j, 2 * half - 1, 1, j < 17 ? DARK : PAPER);
      }
      p.dither(cx - 5, base - 20, 11, 11, MID, 2);
      p.rect(cx - 6, base - 17, 12, 1, PAPER);
      ellipse(p, cx, base - 28, 7, 3, INK);
      ellipse(p, cx, base - 29, 6, 2, PAPER);
      p.dither(cx - 4, base - 30, 9, 2, MID, 2);
      /* a wafer leaning out of the cream */
      p.line(cx + 2, base - 30, cx + 8, base - 36, INK);
      p.line(cx + 3, base - 30, cx + 9, base - 36, INK);
      p.line(cx + 3, base - 30, cx + 8, base - 34, MID);
      p.dot(cx - 4, base - 31, DARK); p.dot(cx + 1, base - 26, PAPER);
    } },
    "tarte": { fr: "tarte aux pommes", zh: "苹果挞", en: "apple tart", w: 44, h: 34, draw: function (p, cx, base) {
      var j, x0, x1, k;
      dishPlate(p, cx, base, 21, 6);
      /* the slice: crust at the left, the apple fan tapering to the right */
      for (j = 0; j < 14; j++) {
        x0 = cx - 14;
        x1 = cx - 14 + Math.round(27 * j / 13);
        p.rect(x0, base - 23 + j, x1 - x0 + 1, 1, MID);
        p.rect(x0, base - 23 + j, 1, 1, INK);
        p.rect(x1, base - 23 + j, 1, 1, INK);
      }
      p.rect(cx - 14, base - 23, 5, 14, PAPER); p.frame(cx - 14, base - 23, 5, 14, INK);
      for (k = 0; k < 4; k++) p.rect(cx - 14, base - 21 + k * 3, 5, 1, MID);
      /* the apple slices, pale and curved across the wedge */
      for (k = 0; k < 4; k++) {
        p.line(cx - 8 + k * 5, base - 21, cx - 6 + k * 5, base - 10, PAPER);
        p.line(cx - 5 + k * 5, base - 22, cx - 3 + k * 5, base - 10, MID);
      }
      p.rect(cx - 10, base - 24, 14, 1, INK);
      p.dot(cx + 4, base - 13, DARK);
    } }
  };

  /* the serve layout is the library's too, bound to this course's dish table */
  var serve = art.serve(DISHES);
  var serveBoxes = serve.serveBoxes, servePlace = serve.servePlace,
      serveSpots = serve.serveSpots, serveDraw = serve.serveDraw;

  /* the drawing kit for the unit files (src/scenes-u<N>.js): they add their scenes to Scenes with the same
     pens, people and serve layout as unit 3 */
  var kit = {
    INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
    person: person, restArm: restArm, reach: reach, steam: steam, stars: stars, ellipse: ellipse,
    armTo: armTo, armBend: armBend, dishPlate: dishPlate, wisp: wisp, paperBag: paperBag,
    baguette: baguette, croissant: croissant, notePen: notePen, terminal: terminal, marbleTable: marbleTable,
    serveDraw: serveDraw, serveSpots: serveSpots, serveBoxes: serveBoxes
  };
  return { pen: pen, kit: kit, dishes: DISHES, serveSpots: serveSpots };
})();
if (typeof module !== "undefined") module.exports = Scenes;
