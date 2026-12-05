/* Japanese for travel: the scenes, drawn in code into a 160 x 96 buffer of the four tones (0 ink, 1 dark,
   2 mid, 3 paper). MIT License. Each scene: { acts: [...], fy, draw(g, t, st), spots(show, t) }; g = {W, H,
   buf}, t = ms since the scene began, st = {talk: true while the person on the right speaks, act: the latest
   act named by a line, or "", show: the dishes on the table for the serve act}. fy is the row the smallest
   screen centres its 48-row crop on, so the faces and the key thing stay between rows 24 and 72.
   A dish (ラーメン, ビール, ...) is drawn by Scenes.dishes[item].draw(p, cx, base, t) inside a w x h box whose
   bottom centre is (cx, base); it carries en and zh for the label. scene.spots(show, t) returns where each
   dish already set down sits, [{i, item, x, y, w, h}] in picture pixels, so the app can make it a target.
   People stand on the right half, the important things in the middle band. Only rectangles, lines, discs and
   dither: no images, so a scene costs a few hundred bytes and can move. ES5 on purpose: the app is inlined
   into an iframe. No text is drawn anywhere: no marks, no signs, no digits. */
var Scenes = (function () {
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;

  /* the pens every scene shares live in the library (LoCourse.art): these names are what the scenes below and
     src/scenes-u0.js have always called them by */
  var art = LoCourse.art;
  var pen = art.pen, person = art.person, restArm = art.restArm, reach = art.reach,
      steam = art.steam, stars = art.stars, ellipse = art.ellipse;

  /* ---- the pens of a Japanese street and table ---- */

  /* an arm from the shoulder at (sx, sy) to a hand at (hx, hy): a thin sleeve, a paper fist, a shadow under it.
     With noHand the elbow stops in a plain sleeve, for an arm drawn in two segments */
  function armTo(p, sx, sy, hx, hy, c, noHand) {
    var dx = hx - sx, dy = hy - sy, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)))), k, pts = [];
    for (k = 0; k <= n; k++) pts.push([Math.round(sx + dx * k / n), Math.round(sy + dy * k / n)]);
    /* the outline of the whole sleeve first, then its fill: drawn step by step, a steep arm kept each step's ink
       edge and came out as a striped ink pole (owner, 2026-12-04: "the arms look odd") */
    pts.forEach(function (q) { p.rect(q[0] - 3, q[1] - 3, 7, 7, INK); });
    pts.forEach(function (q) { p.rect(q[0] - 2, q[1] - 2, 5, 5, c === undefined ? MID : c); });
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

  /* a deep ramen bowl seen from the side and a little from above: the rim's ink ellipse, the broth inside it,
     the curved side narrowing to a small foot. With empty the broth and the toppings are left out, so the same
     pen draws the bowl before and after the meal. Returns the row where the steam starts. */
  function ramenBowl(p, cx, base, rx, ry, empty) {
    var cy = base - ry - 18, top = cy + 2, bot = base - 4, y, half, f, k, i;
    /* the side: paper, its two ink edges, a little shade on the right, the belly band */
    for (y = top; y <= bot; y++) {
      f = (y - top) / Math.max(1, bot - top);
      half = Math.round(8 + (rx - 9) * Math.sqrt(Math.max(0, 1 - f)));
      p.rect(cx - half, y, 2 * half + 1, 1, PAPER);
      p.rect(cx - half, y, 1, 1, INK); p.rect(cx + half, y, 1, 1, INK);
      if (y > top + 2 && y < bot - 2) p.rect(cx + half - 2, y, 2, 1, MID);
    }
    p.rect(cx - rx + 2, cy + 8, 2 * rx - 4, 1, MID);
    p.rect(cx - 7, base - 4, 15, 4, MID); p.frame(cx - 7, base - 4, 15, 4, INK);
    p.rect(cx - 4, base - 1, 9, 1, DARK);
    /* the rim and the broth */
    ellipse(p, cx, cy, rx, ry, INK);
    ellipse(p, cx, cy, rx - 1, ry - 1, PAPER);
    if (empty) {
      ellipse(p, cx, cy + 1, rx - 3, Math.max(1, ry - 3), PAPER);
      p.dither(cx - 9, cy + 1, 18, 2, MID, 4);
      p.rect(cx - 2, cy + 3, 2, 1, DARK);
      /* the chopsticks laid across the rim of the empty bowl */
      p.line(cx - rx - 2, cy - 4, cx + rx + 4, cy - 9, INK);
      p.line(cx - rx - 2, cy - 6, cx + rx + 4, cy - 11, INK);
      p.rect(cx - 6, cy - 8, 4, 1, MID);
      return cy - ry + 1;
    }
    ellipse(p, cx, cy + 1, rx - 3, Math.max(1, ry - 3), DARK);
    p.dither(cx - rx + 6, cy + 1, 2 * rx - 12, Math.max(1, ry - 3), MID, 4);
    /* the noodles under the toppings */
    for (k = 0; k < 3; k++) for (i = 0; i < 5; i++) {
      p.rect(cx - 12 + i * 5 + (k % 2), cy - 1 + k * 2, 5, 1, PAPER);
    }
    /* the nori, a slice of pork, half an egg, the scallions */
    p.rect(cx + rx - 10, cy - ry + 1, 7, 9, DARK); p.frame(cx + rx - 10, cy - ry + 1, 7, 9, INK);
    p.rect(cx + rx - 8, cy - ry + 3, 1, 5, MID);
    p.disc(cx - 9, cy - 1, 5, INK); p.disc(cx - 9, cy - 2, 4, MID); p.disc(cx - 10, cy - 3, 2, PAPER);
    p.disc(cx + 6, cy - 2, 4, INK); p.disc(cx + 6, cy - 2, 3, PAPER); p.disc(cx + 6, cy - 2, 2, MID);
    p.dot(cx - 2, cy - 4, PAPER); p.dot(cx + 2, cy - 5, PAPER); p.dot(cx + 12, cy - 3, PAPER);
    p.dot(cx - 14, cy - 2, PAPER);
    return cy - ry + 1;
  }

  /* a wisp of steam that sways as it rises: two pixels, then one at the top */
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

  /* a taiyaki: a fish-shaped cake, its tail a filled fan, a top fin, an eye, two grill marks */
  function fishCake(p, x, y, s, body, line) {
    var j, half;
    ellipse(p, x, y, s + 2, Math.max(2, Math.round(s * 0.62)), line);
    ellipse(p, x, y, s, Math.max(1, Math.round(s * 0.62) - 1), body);
    for (j = 0; j < 4; j++) {
      half = j;
      p.rect(x + s + 1 + j, y - half, 1, 2 * half + 1, line);
    }
    p.rect(x + s, y - 1, 1, 3, body);
    p.line(x - 2, y - Math.round(s * 0.62), x + 2, y - Math.round(s * 0.62) - 2, line);
    p.dot(x - s + 2, y - 1, line);
    if (body === PAPER) { p.line(x - 2, y - 3, x + 1, y - 3, DARK); p.line(x + 2, y - 1, x + 5, y - 1, DARK); }
  }

  /* the counter of a shop: a paper top, an ink edge, a dark front with its posts and a light grain */
  function counterTop(p, y) {
    var k;
    p.rect(0, y, 160, 4, PAPER); p.frame(-1, y - 1, 161, 6, INK);
    p.rect(0, y + 4, 160, 96 - y - 4, DARK);
    for (k = 0; k < 9; k++) p.rect(6 + k * 18, y + 7, 1, 96 - y - 7, MID);
    p.dither(0, y + 4, 160, 3, MID, 4);
  }

  /* a noren curtain over a shop's door: a rod and three short panels, the middle one with a round mark */
  function noren(p, x, y, w, h) {
    var k, pw = Math.floor((w - 4) / 3);
    p.rect(x - 2, y, w + 4, 2, INK);
    for (k = 0; k < 3; k++) {
      p.rect(x + k * (pw + 2), y + 2, pw, h, PAPER);
      p.rect(x + k * (pw + 2), y + h + 1, pw, 1, INK);
      p.rect(x + k * (pw + 2), y + 2, 1, h, MID);
      p.rect(x + k * (pw + 2) + pw - 1, y + 2, 1, h, MID);
    }
    p.disc(x + Math.floor(w / 2), y + 2 + Math.floor(h / 2), 4, INK);
    p.disc(x + Math.floor(w / 2), y + 2 + Math.floor(h / 2), 3, MID);
  }

  /* a paper lantern under a beam: a cord, two caps, a body of dark paper and its ribs, a paper glint. It sways
     a little with the clock */
  function lantern(p, cx, top, w, h, t) {
    var k, yy, half, cy;
    cx += Math.round(Math.sin((t || 0) / 900 + cx * 0.2));
    cy = top + Math.floor(h / 2);
    p.line(cx, 0, cx, top, INK);
    p.rect(cx - 3, top - 2, 7, 3, INK);
    ellipse(p, cx, cy, w, Math.floor(h / 2), INK);
    ellipse(p, cx, cy, w - 1, Math.floor(h / 2) - 1, DARK);
    for (k = 1; k < 5; k++) {
      yy = top + Math.round(h * k / 5);
      half = Math.round((w - 2) * Math.sqrt(Math.max(0, 1 - Math.pow((yy - cy) / (h / 2), 2))));
      if (half > 1) p.line(cx - half, yy, cx + half, yy, MID);
    }
    p.rect(cx - 2, top + h - 1, 5, 2, INK);
    p.rect(cx - w + 3, cy - Math.floor(h / 3), 2, Math.floor(h * 0.5), PAPER);
  }

  /* a ticket machine, small at the door: a sign, two columns of keys, a slot at the foot */
  function machineFar(p, x, y) {
    var i, j;
    p.rect(x, y, 22, 24, MID); p.frame(x, y, 22, 24, INK);
    p.rect(x + 2, y + 2, 18, 5, PAPER); p.frame(x + 2, y + 2, 18, 5, INK);
    p.rect(x + 4, y + 3, 10, 1, MID); p.rect(x + 4, y + 5, 13, 1, MID);
    for (j = 0; j < 3; j++) for (i = 0; i < 2; i++) {
      p.rect(x + 3 + i * 9, y + 9 + j * 4, 7, 2, DARK); p.frame(x + 3 + i * 9, y + 9 + j * 4, 7, 2, INK);
    }
    p.rect(x + 3, y + 21, 16, 2, INK);
  }

  /* the same machine close up: a sign panel, a grid of keys with the top-left one lit, a slot and the tray */
  function machineNear(p, x, y, w, h, lit) {
    var sy = Math.round(h * 0.22), cols = 4, rows = 5, cw = Math.floor((w - 6) / cols),
        chh = Math.max(6, Math.floor((h - sy - 16) / rows)), i, j, bx, by;
    p.rect(x + 2, y + 2, w, h, MID); p.frame(x + 2, y + 2, w, h, INK);
    p.rect(x + 4, y + 4, w - 4, sy, PAPER); p.frame(x + 4, y + 4, w - 4, sy, INK);
    p.rect(x + 6, y + 4 + Math.round(sy * 0.3), w - 12, 1, MID);
    p.rect(x + 6, y + 4 + Math.round(sy * 0.65), w - 20, 1, MID);
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      bx = x + 4 + i * cw; by = y + sy + 8 + j * chh;
      p.rect(bx, by, cw - 2, chh - 2, (lit && i === 0 && j === 0) ? PAPER : DARK);
      p.frame(bx, by, cw - 2, chh - 2, INK);
      if (lit && i === 0 && j === 0) { p.dither(bx + 1, by + 1, cw - 3, chh - 3, MID, 4); p.frame(bx - 1, by - 1, cw, chh, MID); }
    }
    p.rect(x + 4, y + h - 9, w - 8, 2, INK);
    p.rect(x + 5, y + h - 7, w - 10, 4, PAPER); p.frame(x + 5, y + h - 7, w - 10, 4, INK);
  }

  /* a ticket slip: a paper stub with a ruled line, a tear line and a corner folded back */
  function ticketSlip(p, x, y, w, h) {
    p.rect(x, y, w, h, PAPER); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, 2, DARK);
    p.rect(x + 2, y + 6, w - 7, 1, MID);
    p.rect(x + 2, y + 9, w - 5, 1, MID);
    p.rect(x + 2, y + h - 5, 2, 2, INK);
    p.line(x + w - 4, y + h, x + w, y + h - 4, INK);
    p.line(x + w - 1, y + h - 7, x + w - 7, y + h - 1, MID);
  }

  /* a boxed meal: a dark tray with a paper lid, two sections showing and a band round it */
  function bento(p, cx, base) {
    var x = cx - 13, y = base - 13;
    p.rect(x, y, 27, 14, INK);
    p.rect(x + 1, y + 1, 25, 12, PAPER);
    p.rect(x + 1, y + 1, 25, 3, DARK);
    p.rect(x + 2, y + 5, 11, 7, MID); p.rect(x + 15, y + 5, 10, 7, DARK);
    p.rect(x + 3, y + 6, 5, 3, PAPER); p.dot(x + 19, y + 8, PAPER); p.dot(x + 22, y + 7, MID);
    p.rect(x + 1, y + 1, 25, 1, INK);
  }

  /* a rice ball: a paper triangle, a dark band of nori at its foot, a sesame dot */
  function onigiri(p, cx, base) {
    var y = base - 12, k;
    for (k = 0; k < 12; k++) p.rect(cx - k, y + k, 2 * k + 1, 1, k === 0 ? INK : PAPER);
    p.line(cx - 11, y + 11, cx + 11, y + 11, INK);
    p.rect(cx - 6, y + 6, 13, 6, DARK);
    p.dot(cx - 2, y + 2, MID); p.dot(cx + 3, y + 3, MID); p.dot(cx + 1, y + 5, MID);
  }

  /* a small bag on the counter: a paper sack with two handles, a folded side and a crease */
  function bagPen(p, cx, base) {
    p.rect(cx - 10, base - 16, 21, 16, PAPER); p.frame(cx - 10, base - 16, 21, 16, INK);
    p.dither(cx - 9, base - 15, 19, 14, MID, 4);
    p.rect(cx - 11, base - 17, 23, 3, MID); p.frame(cx - 11, base - 17, 23, 3, INK);
    p.line(cx - 6, base - 17, cx - 4, base - 22, INK); p.line(cx - 4, base - 22, cx + 4, base - 22, INK);
    p.line(cx + 4, base - 22, cx + 6, base - 17, INK);
    p.rect(cx - 8, base - 12, 1, 11, MID);
  }

  /* a coin: a dark rim, a mid face, a paper hole (a five-yen coin), the way a counter's change reads */
  function coin(p, x, y, r) {
    p.disc(x, y + 1, r, MID);
    p.disc(x, y, r, INK);
    p.disc(x, y - 1, r - 1, MID);
    p.rect(x - 1, y - 3, 2, 4, PAPER);
    p.dot(x - r + 2, y - 1, PAPER);
  }

  /* the menu board of a stall: a dark board, a few rows of paper lines and a fish mark, no lettering */
  function menuBoard(p, x, y, w, h) {
    p.rect(x, y, w, h, INK); p.frame(x - 1, y - 1, w + 2, h + 2, DARK);
    p.rect(x + 3, y + 3, w - 9, 2, PAPER);
    p.rect(x + 3, y + 8, w - 6, 1, MID);
    p.rect(x + 3, y + 12, w - 8, 1, MID);
    fishCake(p, x + Math.floor(w / 2), y + h - 5, 5, MID, PAPER);
  }

  var DISHES = {
    ramen: { en: "ramen", zh: "拉面", w: 48, h: 40, draw: function (p, cx, base, t) {
      var top = ramenBowl(p, cx, base, 20, 8, false);
      wisp(p, cx - 6, top - 3, t, MID); wisp(p, cx + 6, top - 4, t + 300, MID);
    } },
    otoshi: { en: "starter dish", zh: "小菜", w: 36, h: 24, draw: function (p, cx, base) {
      dishPlate(p, cx, base, 15, 4);
      ellipse(p, cx, base - 9, 9, 4, INK);
      ellipse(p, cx, base - 10, 8, 3, MID);
      p.rect(cx - 7, base - 11, 5, 2, PAPER); p.rect(cx, base - 12, 6, 2, PAPER);
      p.dot(cx - 4, base - 10, DARK); p.dot(cx + 4, base - 9, DARK); p.dot(cx, base - 12, DARK);
    } },
    beer: { en: "beer", zh: "啤酒", w: 30, h: 36, draw: function (p, cx, base) {
      ellipse(p, cx, base - 2, 13, 3, MID);
      p.rect(cx - 8, base - 24, 16, 21, MID); p.frame(cx - 8, base - 24, 16, 21, INK);
      p.dither(cx - 7, base - 15, 14, 11, DARK, 4);
      p.rect(cx - 9, base - 29, 18, 6, PAPER); p.frame(cx - 9, base - 29, 18, 6, INK);
      p.rect(cx - 9, base - 29, 18, 2, PAPER); p.rect(cx - 9, base - 28, 18, 1, MID);
      p.rect(cx + 8, base - 20, 4, 9, PAPER); p.frame(cx + 8, base - 20, 4, 9, INK);
      p.rect(cx + 9, base - 19, 2, 7, MID);
      p.dot(cx - 4, base - 8, PAPER); p.dot(cx + 1, base - 12, PAPER); p.dot(cx + 4, base - 5, PAPER);
      p.rect(cx - 6, base - 23, 2, 17, PAPER);
    } },
    oolong: { en: "oolong tea", zh: "乌龙茶", w: 30, h: 34, draw: function (p, cx, base) {
      ellipse(p, cx, base - 2, 12, 3, INK); ellipse(p, cx, base - 3, 11, 2, MID);
      p.rect(cx - 6, base - 22, 13, 19, PAPER); p.frame(cx - 6, base - 22, 13, 19, INK);
      p.rect(cx - 5, base - 14, 11, 11, MID);
      p.dither(cx - 5, base - 14, 11, 11, DARK, 4);
      ellipse(p, cx, base - 22, 7, 3, PAPER); p.frame(cx - 6, base - 22, 13, 3, INK);
      p.rect(cx - 5, base - 20, 2, 5, PAPER); p.rect(cx - 5, base - 13, 2, 6, PAPER);
      p.rect(cx + 2, base - 28, 2, 7, MID);
    } },
    yakitori: { en: "yakitori", zh: "烤鸡串", w: 44, h: 30, draw: function (p, cx, base) {
      var k, x, y;
      dishPlate(p, cx, base, 20, 5);
      for (k = 0; k < 2; k++) {
        x = cx - 16 + k * 9; y = base - 8 + k * 2;
        p.line(x - 4, y + 3, x + 26, y - 11, INK);
        p.rect(x + 2, y - 1, 2, 3, INK);
        [0, 1, 2].forEach(function (n) {
          p.rect(x + 4 + n * 7, y - 2 - n * 3, 6, 5, INK);
          p.rect(x + 5 + n * 7, y - 3 - n * 3, 4, 3, DARK);
          p.rect(x + 5 + n * 7, y - 3 - n * 3, 2, 1, MID);
        });
      }
    } },
    edamame: { en: "edamame", zh: "毛豆", w: 38, h: 28, draw: function (p, cx, base) {
      var k, a, x, y;
      ellipse(p, cx, base - 3, 15, 4, INK);
      ellipse(p, cx, base - 4, 14, 3, PAPER);
      ellipse(p, cx, base - 9, 14, 7, INK);
      ellipse(p, cx, base - 10, 13, 6, MID);
      for (k = 0; k < 7; k++) {
        a = k * 0.9;
        x = cx + Math.round(Math.cos(a) * 7); y = base - 10 + Math.round(Math.sin(a) * 3);
        p.rect(x - 2, y - 1, 5, 3, INK); p.rect(x - 1, y - 1, 3, 2, PAPER); p.dot(x, y, MID);
      }
      p.rect(cx - 15, base - 2, 3, 2, MID); p.rect(cx + 12, base - 2, 3, 2, MID);
    } },
    karaage: { en: "fried chicken", zh: "炸鸡块", w: 42, h: 28, draw: function (p, cx, base) {
      var bits = [[-10, -8, 5], [-2, -10, 5], [7, -8, 5], [1, -5, 4], [-8, -4, 4], [10, -4, 3]];
      dishPlate(p, cx, base, 20, 5);
      bits.forEach(function (b) {
        p.disc(cx + b[0], base + b[1], b[2], INK);
        p.disc(cx + b[0], base + b[1] - 1, b[2] - 1, DARK);
        p.dot(cx + b[0] - 1, base + b[1] - 2, MID);
      });
      p.rect(cx + 11, base - 7, 5, 4, PAPER); p.line(cx + 11, base - 7, cx + 15, base - 4, MID);
    } }
  };

  /* the serve layout is the library's too, bound to this course's dish table */
  var serve = art.serve(DISHES);
  var serveBoxes = serve.serveBoxes, servePlace = serve.servePlace,
      serveSpots = serve.serveSpots, serveDraw = serve.serveDraw;

  /* the show the art is handed: [{key, item}] in play, dish names in the checker and in spots() */
  function serveItems(show) {
    var out = [], i, it, alias = {
      drink: "beer", starter: "otoshi", main: "yakitori",
      "ビール": "beer", "ウーロン茶": "oolong", "焼き鳥": "yakitori", "枝豆": "edamame",
      "唐揚げ": "karaage", "お通し": "otoshi", "ラーメン": "ramen",
      "啤酒": "beer", "乌龙茶": "oolong", "拉面": "ramen", "小菜": "otoshi",
      "烤鸡串": "yakitori", "毛豆": "edamame", "炸鸡块": "karaage"
    };
    for (i = 0; i < (show || []).length; i++) {
      it = show[i];
      if (it && typeof it === "object") it = typeof it.item === "string" ? it.item : typeof it.key === "string" ? it.key : "";
      if (typeof it !== "string" || !it) continue;
      if (alias[it]) it = alias[it];
      if (DISHES[it]) out.push(it);
    }
    return out;
  }

  /* ---- 4-1 the convenience store: the counter, the microwave behind, the clerk ---- */
  var konbini = {
    acts: ["counter", "heat", "bag"], fy: 46,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 131, k, j, bx, lit = a === "heat" && t < 900;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 18, MID, 4);
      /* the shelves on the left: three rows of goods, their cartons a mix of the tones */
      for (j = 0; j < 3; j++) {
        p.rect(3, 12 + j * 14, 56, 2, MID);
        p.rect(3, 14 + j * 14, 56, 1, INK);
        for (k = 0; k < 7; k++) {
          bx = 5 + k * 8;
          p.rect(bx, 5 + j * 14, 6, 7, (k + j) % 3 === 0 ? DARK : (k + j) % 3 === 1 ? PAPER : MID);
          p.frame(bx, 5 + j * 14, 6, 7, INK);
          p.rect(bx + 1, 7 + j * 14, 4, 1, (k + j) % 3 === 1 ? MID : PAPER);
        }
      }
      /* the back shelf and the microwave, its window warm while it runs */
      p.rect(64, 34, 62, 6, MID); p.rect(64, 33, 62, 1, INK);
      p.rect(86, 18, 29, 16, MID); p.frame(86, 18, 29, 16, INK);
      p.rect(88, 20, 19, 12, a === "heat" && lit ? PAPER : DARK); p.frame(88, 20, 19, 12, INK);
      if (a === "heat" && lit) {
        p.dither(89, 21, 17, 10, MID, 2);
        p.rect(89, 25, 17, 1, MID);
      } else { p.rect(95, 22, 6, 3, MID); p.rect(95, 28, 4, 2, MID); }
      p.rect(109, 21, 4, 2, DARK); p.rect(109, 25, 4, 2, DARK); p.rect(109, 29, 3, 2, DARK);
      if (a === "heat" && lit) { p.line(90, 16, 95, 13, MID); p.line(105, 16, 101, 13, MID); }
      /* a drinks cooler at the far left of the back wall */
      p.rect(64, 12, 22, 40, MID); p.frame(64, 12, 22, 40, INK);
      for (k = 0; k < 3; k++) { p.rect(66 + k * 7, 15, 5, 12, PAPER); p.rect(66 + k * 7, 31, 5, 10, PAPER); }
      /* the clerk, the register on the counter at their right hand: the arm that serves reaches left, so it
         never passes through the register (owner, 2026-12-04) */
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      counterTop(p, 66);
      p.rect(143, 52, 17, 14, MID); p.frame(143, 52, 17, 14, INK);
      p.rect(145, 54, 13, 7, PAPER); p.frame(145, 54, 13, 7, INK);
      p.rect(147, 56, 7, 1, MID); p.rect(147, 58, 4, 1, MID);
      for (k = 0; k < 3; k++) p.rect(145 + k * 4, 62, 3, 2, DARK);
      if (a === "counter") {
        var drop = t < 260 ? 6 - Math.round(6 * t / 260) : 0;
        bento(p, 58, 66 - drop); onigiri(p, 78, 66 - drop);
        armBend(p, x - 14, 56, x - 28, 54, x - 40, 58, PAPER);
        restArm(p, x + 5, 64);
      } else if (a === "heat") {
        /* the window is lit while it runs; then the meal is back on the counter, steaming */
        if (t < 900) { armBend(p, x - 14, 56, x - 22, 46, x - 26, 36, PAPER); }
        else {
          bento(p, 58, 66); onigiri(p, 78, 66);
          wisp(p, 56, 50, t, MID); wisp(p, 68, 48, t + 260, MID);
          armBend(p, x - 14, 56, x - 28, 54, x - 40, 58, PAPER);
        }
        restArm(p, x + 5, 64);
      } else if (a === "bag") {
        bagPen(p, 84, 65);
        armBend(p, x - 14, 56, x - 28, 52, x - 38, 48, PAPER);
        restArm(p, x + 5, 64);
      } else restArm(p, x - 20, 64);
      if (a !== "counter" && a !== "heat" && a !== "bag") restArm(p, x + 4, 64);
    },
    spots: function (show, t) { return serveSpots(serveItems(show), t); }
  };

  /* ---- 4-2 the ramen shop: the ticket machine by the door, the cook at the counter ---- */
  var ramen = {
    acts: ["machine", "ticket", "serve", "empty"], fy: 48,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 132, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 22, MID, 4);
      /* the doorway on the left, its dark opening and a paper curtain */
      p.rect(4, 26, 28, 42, DARK); p.frame(3, 25, 30, 44, INK);
      for (k = 0; k < 4; k++) p.rect(6 + k * 6, 28, 5, 8, MID);
      /* the noren over the counter, the bowl mark in the middle */
      noren(p, 62, 22, 66, 16);
      p.rect(46, 20, 96, 2, INK);
      /* the ticket machine by the door, small until its act */
      machineFar(p, 36, 44);
      /* the cook and the counter */
      person(p, x, 34, { hair: "cap", cap: PAPER, shirt: PAPER, apron: DARK }, t, s.talk);
      counterTop(p, 66);
      /* a row of bowls on the shelf behind the counter, a pot of broth */
      p.rect(82, 57, 42, 2, MID); p.rect(82, 56, 42, 1, INK);
      for (k = 0; k < 4; k++) { p.rect(84 + k * 10, 53, 8, 3, PAPER); p.frame(84 + k * 10, 53, 8, 3, INK); }
      p.rect(120, 50, 12, 8, MID); p.frame(120, 50, 12, 8, INK); p.rect(122, 48, 8, 2, INK);
      if (a === "machine") {
        machineNear(p, 10, 22, 62, 68, true);
        restArm(p, x - 20, 64); restArm(p, x + 4, 64);
      } else if (a === "ticket") {
        ticketSlip(p, 80, 54, 15, 11);
        armBend(p, x - 14, 56, 106, 54, 96, 57, PAPER);
        restArm(p, x + 5, 64);
      } else if (a === "serve" || a === "empty") {
        var base = 68, top = ramenBowl(p, 60, base, 18, 7, a === "empty");
        if (a === "serve") {
          wisp(p, 54, top - 2, t, MID); wisp(p, 66, top - 3, t + 300, MID);
          armBend(p, x - 14, 56, 100, 52, 84, 48, PAPER);
        }
        restArm(p, x + 5, 64);
      } else {
        restArm(p, x - 20, 64); restArm(p, x + 4, 64);
      }
    },
    spots: function (show, t) { return serveSpots(serveItems(show), t); }
  };

  /* ---- 4-3 the izakaya: the lanterns, the counter, the server ---- */
  var izakaya = {
    acts: ["otoshi", "serve", "bill"], fy: 46,
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "", x = 132, k;
      if (a === "serve") {
        /* the table close up, a dark wooden board with its grain; the dishes sit on it, big */
        p.rect(0, 0, 160, 96, MID);
        p.dither(0, 0, 160, 96, DARK, 4);
        for (k = 0; k < 6; k++) p.rect(0, 6 + k * 17, 160, 1, DARK);
        p.rect(0, 0, 160, 3, INK); p.rect(0, 93, 160, 3, INK);
        serveDraw(p, serveItems(s.show), t, s.picks);
        return;
      }
      p.rect(0, 0, 160, 96, DARK);
      p.dither(0, 0, 160, 64, MID, 4);
      /* the beams and the lanterns */
      p.rect(0, 12, 160, 3, INK);
      p.rect(112, 0, 4, 64, INK);
      lantern(p, 28, 8, 12, 24, t);
      lantern(p, 66, 14, 11, 22, t);
      lantern(p, 98, 9, 10, 20, t);
      /* the shelf of bottles behind the counter */
      p.rect(2, 46, 106, 3, MID); p.rect(2, 45, 106, 1, INK);
      for (k = 0; k < 7; k++) {
        p.rect(8 + k * 14, 34 + (k % 2) * 2, 6, 12, k % 2 ? PAPER : MID);
        p.frame(8 + k * 14, 34 + (k % 2) * 2, 6, 12, INK);
        p.rect(10 + k * 14, 31 + (k % 2) * 2, 2, 4, INK);
      }
      /* the server */
      person(p, x, 36, { hair: "short", shirt: PAPER, apron: DARK }, t, s.talk);
      counterTop(p, 64);
      if (a === "otoshi") {
        DISHES.otoshi.draw(p, 70, 63, t);
        armBend(p, x - 14, 56, 104, 54, 90, 58, PAPER);
        restArm(p, x + 5, 62);
      } else if (a === "bill") {
        /* the bill on a small tray: a paper slip, a fold, three ruled lines and a dark total rule */
        p.rect(62, 60, 34, 5, MID); p.frame(62, 60, 34, 5, INK);
        p.rect(64, 58, 30, 2, PAPER); p.frame(64, 58, 30, 2, INK);
        p.rect(70, 42, 18, 17, PAPER); p.frame(70, 42, 18, 17, INK);
        p.rect(72, 44, 9, 2, DARK);
        p.rect(72, 48, 14, 1, MID); p.rect(72, 51, 11, 1, MID); p.rect(72, 54, 14, 1, MID);
        p.rect(72, 57, 14, 1, INK);
        p.line(86, 59, 88, 57, INK);
        armBend(p, x - 14, 56, 106, 54, 90, 51, PAPER);
        restArm(p, x + 5, 62);
      } else {
        restArm(p, x - 20, 62); restArm(p, x + 4, 62);
      }
    },
    spots: function (show, t) { return serveSpots(serveItems(show), t); }
  };

  /* the drawing kit for the other units' scene files (src/scenes-u0.js): they add their scenes to Scenes
     with the same pens, people and serve layout as unit 4 */
  var kit = {
    INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
    person: person, restArm: restArm, reach: reach, steam: steam, stars: stars, ellipse: ellipse,
    armTo: armTo, armBend: armBend, dishPlate: dishPlate, ramenBowl: ramenBowl, wisp: wisp,
    fishCake: fishCake, counterTop: counterTop, noren: noren, lantern: lantern,
    machineFar: machineFar, machineNear: machineNear, ticketSlip: ticketSlip,
    bento: bento, onigiri: onigiri, bagPen: bagPen, coin: coin, menuBoard: menuBoard,
    serveDraw: serveDraw, serveSpots: serveSpots
  };
  return {
    pen: pen, kit: kit, konbini: konbini, ramen: ramen, izakaya: izakaya,
    dishes: DISHES, serveSpots: serveSpots
  };
})();
if (typeof module !== "undefined") module.exports = Scenes;
