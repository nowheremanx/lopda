/* English travel: unit 5's scenes, the shops of the trip: a corner store with its cat, a clothes shop with its
   fitting room, a checkout with its card reader, and a street stand selling souvenirs while the cabs go by.
   MIT License. ES5 on purpose. Each scene adds itself to Scenes (src/scenes.js, loaded first) with the same
   kit: 160 x 96 of the four tones, pen primitives only, people on the right half. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;

  /* S, M and L for a size tag: the pen's digits cover numbers only, so the three letters are marks here */
  var LETTER = { s: "111100111001111", m: "101111111101101", l: "100100100100111" };
  function letter(p, ch, x, y, c) {
    var d = LETTER[ch]; if (!d) return;
    for (var i = 0; i < 15; i++) if (d.charAt(i) === "1") p.dot(x + (i % 3), y + Math.floor(i / 3), c);
  }

  /* the four strips of a shirt's shoulder: narrow for a small, wide for a large */
  function sizeOf(picks) {
    return picks && picks["size"] === "small" ? "small" : picks && picks["size"] === "large" ? "large" : "medium";
  }

  /* ---- things drawn at scene size ---- */
  /* a plastic water bottle, 19 px wide and 43 tall, standing at (x, base) */
  function bottle(p, x, base) {
    var j;
    p.rect(x - 9, base - 31, 19, 30, PAPER); p.frame(x - 9, base - 31, 19, 30, INK);
    p.rect(x - 8, base - 26, 17, 23, MID); p.dither(x - 8, base - 26, 17, 23, PAPER, 4);
    p.rect(x - 8, base - 22, 17, 10, PAPER);                       /* the label */
    p.rect(x - 8, base - 22, 17, 1, INK); p.rect(x - 7, base - 20, 8, 1, INK);
    p.rect(x - 7, base - 18, 5, 1, MID); p.rect(x - 7, base - 16, 9, 1, MID);
    p.rect(x - 7, base - 28, 2, 4, PAPER);
    for (j = 0; j < 5; j++) {
      var half = 8 - j;
      p.rect(x - half, base - 32 - j, half * 2 + 1, 1, INK);
      if (half > 3) p.rect(x - half + 1, base - 32 - j, half * 2 - 1, 1, PAPER);
    }
    p.rect(x - 3, base - 39, 7, 4, PAPER); p.rect(x - 3, base - 39, 1, 4, INK); p.rect(x + 3, base - 39, 1, 4, INK);
    p.rect(x - 5, base - 43, 11, 5, MID); p.frame(x - 5, base - 43, 11, 5, INK);
    p.rect(x - 4, base - 42, 9, 1, PAPER);
  }
  /* the same bottle on the counter, 9 x 18 */
  function miniBottle(p, x, base) {
    p.rect(x - 4, base - 15, 9, 15, PAPER); p.frame(x - 4, base - 15, 9, 15, INK);
    p.rect(x - 3, base - 12, 7, 8, MID); p.dither(x - 3, base - 12, 7, 8, PAPER, 4);
    p.rect(x - 3, base - 10, 7, 3, PAPER); p.rect(x - 2, base - 10, 5, 1, INK);
    p.rect(x - 2, base - 18, 5, 4, MID); p.frame(x - 2, base - 18, 5, 4, INK);
  }
  /* a souvenir mug with a skyline print, the handle on the right: 7 px wider than w */
  function mugPen(p, x, base, w) {
    var half = w >> 1, j;
    p.rect(x + half - 2, base - 22, 9, 14, INK);                 /* the handle, behind the body */
    p.rect(x + half, base - 20, 6, 10, PAPER);
    p.rect(x - half, base - 26, w, 26, PAPER);
    p.rect(x - half + 2, base - 19, w - 4, 9, MID); p.dither(x - half + 2, base - 19, w - 4, 9, PAPER, 4);
    for (j = 0; j < 4; j++) {
      var bh = 3 + (j % 2) * 3;
      p.rect(x - half + 3 + j * 5, base - 12 - bh, 3, bh + 1, MID);
    }
    p.rect(x - half + 3, base - 17, 1, 5, MID); p.dot(x - half + 4, base - 18, MID);   /* the torch */
    K.ellipse(p, x, base - 26, half, 3, INK); K.ellipse(p, x, base - 26, half - 1, 2, PAPER);
    K.ellipse(p, x, base - 26, half - 3, 1, MID);
    p.rect(x - half, base - 26, 1, 26, INK); p.rect(x + half - 1, base - 26, 1, 26, INK);
    p.rect(x - half, base - 1, w, 1, INK);
  }
  /* a mug at scene size, 13 x 11 */
  function miniMug(p, x, base) {
    p.rect(x - 5, base - 10, 11, 10, PAPER); p.frame(x - 5, base - 10, 11, 10, INK);
    p.rect(x - 4, base - 8, 9, 2, MID); p.rect(x - 4, base - 4, 9, 2, MID);
    p.rect(x + 6, base - 8, 2, 5, INK);
  }
  /* a shop's paper shopping bag, 25 x 34, standing at (x, base): handles, a cut edge, a print */
  function shoppingBag(p, x, base, w) {
    var half = w >> 1;
    p.rect(x - half + 2, base - 34, 2, 9, PAPER); p.frame(x - half + 2, base - 34, 2, 9, INK);
    p.rect(x + half - 5, base - 34, 2, 9, PAPER); p.frame(x + half - 5, base - 34, 2, 9, INK);
    p.rect(x - half, base - 26, w, 26, PAPER); p.dither(x - half + 1, base - 25, w - 2, 24, MID, 2);
    p.frame(x - half, base - 26, w, 26, INK);
    p.rect(x - half, base - 26, w, 2, MID); p.rect(x - half, base - 26, w, 1, INK);
    p.disc(x, base - 14, 4, MID); p.rect(x - 1, base - 19, 2, 8, PAPER);
    p.rect(x - half + 1, base - 5, w - 2, 4, MID); p.rect(x - half + 1, base - 2, w - 2, 1, INK);
    for (var k = x - half + 2; k < x + half - 2; k += 4) p.rect(k, base - 27, 2, 1, INK);
  }

  /* ---- the corner store: the fridge on the left, the counter with its cat, the clerk on the right ---- */
  function shopWall(p) {
    p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 62, MID, 4);
    p.rect(0, 60, 160, 2, INK);
    for (var x = 4; x < 160; x += 40) p.rect(x, 0, 1, 60, MID);
  }
  function counter(p) {
    p.rect(0, 70, 160, 2, INK); p.rect(0, 72, 160, 24, DARK);
    for (var x = 4; x < 156; x += 26) p.frame(x, 75, 22, 18, MID);
    p.rect(0, 93, 160, 3, INK);
  }
  /* a glass-door fridge: shut, or open with the cold bottles in the light */
  function fridge(p, open, t) {
    p.rect(4, 12, 42, 66, PAPER); p.frame(4, 12, 42, 66, INK);
    p.rect(6, 14, 38, 62, PAPER);
    if (open) {
      p.rect(8, 16, 34, 58, PAPER); p.dither(8, 16, 34, 58, MID, 4);
      p.rect(9, 18, 32, 2, PAPER);
      [24, 40, 56].forEach(function (sy) {
        p.rect(9, sy, 32, 1, INK);
        for (var b = 0; b < 4; b++) {
          p.rect(11 + b * 8, sy - 10, 5, 10, PAPER); p.rect(11 + b * 8, sy - 10, 5, 1, INK);
          p.rect(11 + b * 8, sy - 5, 5, 4, MID);
        }
      });
      p.rect(42, 12, 6, 66, MID); p.rect(44, 12, 1, 66, PAPER);      /* the door, swung open */
      p.frame(42, 12, 6, 66, INK); p.rect(43, 38, 3, 4, INK);
      p.rect(4, 12, 3, 66, MID);
      if (Math.floor(t / 700) % 2 === 0) p.dot(41, 18, MID);
    } else {
      p.rect(8, 16, 34, 58, PAPER);
      [24, 40, 56].forEach(function (sy) {
        p.rect(9, sy, 32, 1, INK);
        for (var b = 0; b < 4; b++) p.rect(11 + b * 8, sy - 10, 5, 9, MID);
      });
      p.dither(8, 16, 34, 58, MID, 4);
      p.rect(38, 36, 3, 18, INK);                                 /* the handle */
      p.frame(8, 16, 34, 58, DARK);
    }
    p.rect(16, 4, 18, 7, MID); p.frame(16, 4, 18, 7, INK); p.rect(18, 6, 14, 3, PAPER);
  }
  /* the shop cat asleep on the counter: breathing, its tail tip flicking, two z's drifting up */
  function cat(p, x, y, t) {
    var br = Math.floor(t / 900) % 2, k, ph, tip = Math.floor(t / 600) % 2;
    K.ellipse(p, x + 2, y - 5 - br, 12, 5 + br, INK);
    K.ellipse(p, x + 2, y - 6 - br, 11, 4 + br, MID);
    p.rect(x - 14, y - 14, 3, 3, INK); p.rect(x - 9, y - 14, 3, 3, INK);          /* the ears */
    p.disc(x - 10, y - 8, 6, INK); p.disc(x - 10, y - 9, 5, PAPER);
    p.rect(x - 13, y - 10, 3, 1, INK); p.rect(x - 8, y - 10, 3, 1, INK);          /* eyes shut */
    p.dot(x - 10, y - 7, INK); p.rect(x - 11, y - 6, 3, 1, INK);
    p.line(x + 11, y - 4, x + 16, y - 2, INK); p.line(x + 16, y - 2, x + 18, tip ? y - 6 : y - 1, INK);
    for (k = 0; k < 2; k++) {
      ph = Math.floor((t / 500 + k * 4) % 8);
      p.dot(x - 21 + k * 3, y - 18 - ph, MID);
    }
  }
  var store = {
    acts: ["counter", "fridge", "bag", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      if (a === "serve") { K.tableCounter(p); K.serveDraw(p, s.show || [], t, picks); return; }
      shopWall(p);
      fridge(p, a === "fridge", t);
      /* a shelf of cans and boxes beside the fridge */
      p.rect(54, 22, 40, 2, INK);
      for (var c = 0; c < 5; c++) { p.box(56 + c * 8, 13, 6, 9, c % 2 ? MID : PAPER); p.rect(57 + c * 8, 15, 4, 1, DARK); }
      p.rect(54, 40, 40, 2, INK);
      for (var d = 0; d < 4; d++) { p.box(58 + d * 9, 30, 7, 10, DARK); p.rect(59 + d * 9, 33, 5, 1, MID); }
      /* the till on the counter, its screen showing the price */
      p.box(56, 52, 20, 16, INK); p.rect(58, 54, 16, 8, MID); p.digits("250", 59, 55, PAPER);
      p.rect(64, 68, 4, 2, INK);
      /* the clerk behind the counter */
      var bx = 132;
      K.person(p, bx, 30, { hair: "bun", shirt: MID, apron: DARK }, t, s.talk);
      p.box(bx - 4, 58, 9, 5, PAPER); p.rect(bx - 2, 60, 5, 1, MID);
      counter(p);
      /* what lies on the counter: the cat, a magazine, and the bottle when it is asked about */
      cat(p, 103, 71, t);
      if (a === "counter") {
        miniBottle(p, 82, 70);
        K.restArm(p, bx - 19, 71);
      } else if (a === "bag") {
        K.reach(p, bx - 14, bx - 42, 50);
        shoppingBag(p, bx - 50, 56, 17);
        K.restArm(p, bx + 14, 71);
      } else {
        p.box(80, 63, 10, 7, PAPER); p.rect(82, 65, 6, 1, MID); p.rect(82, 67, 4, 1, MID);
        K.restArm(p, bx - 19, 71); K.restArm(p, bx + 14, 71);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the clothes shop: the fitting room on the left, the rail and the mirror, the clerk on the right ---- */
  function curtainPanel(p, x, w, top, bottom) {
    var i;
    p.rect(x, top, w, bottom - top, PAPER);
    for (i = 0; i < w; i += 4) { p.rect(x + i, top + 1, 2, bottom - top - 2, MID); p.rect(x + i + 2, top + 1, 1, bottom - top - 2, PAPER); }
    p.rect(x, top, 1, bottom - top, INK); p.rect(x + w - 1, top, 1, bottom - top, INK);
    p.rect(x, bottom - 3, w, 2, DARK); p.rect(x, bottom - 1, w, 1, INK);
    for (i = x + 2; i < x + w - 2; i += 6) p.box(i, top - 5, 4, 5, DARK);
  }
  /* a shirt on the rail: a hanger, shoulders, sleeves and a hem; w is the body's width */
  function shirt(p, x, top, w, main) {
    var half = w >> 1, m = main === undefined ? MID : main;
    p.rect(x - 1, top - 7, 1, 5, INK); p.rect(x - 6, top - 3, 12, 1, INK);   /* the hook and its bar */
    p.rect(x - half - 4, top, w + 8, 4, m); p.frame(x - half - 4, top, w + 8, 4, INK);
    p.rect(x - 2, top, 5, 2, PAPER);
    p.rect(x - half, top + 4, w, 18, m); p.frame(x - half, top + 4, w, 18, INK);
    p.rect(x - 1, top + 5, 1, 16, DARK);
    p.dot(x, top + 9, m === PAPER ? MID : PAPER); p.dot(x, top + 14, m === PAPER ? MID : PAPER);
    p.rect(x - half, top + 21, w, 1, INK);
  }
  /* a shirt seen straight on, hanging in the fitting room: narrow enough for the little room */
  function hangingShirt(p, x, top, w) {
    var half = w >> 1;
    p.rect(x - 1, top - 8, 1, 5, INK); p.rect(x - 5, top - 3, 11, 1, INK);
    p.rect(x - half, top, w, 6, MID); p.frame(x - half, top, w, 6, INK);
    p.rect(x - 2, top, 5, 2, PAPER);
    p.rect(x - half, top + 6, w, 20, MID); p.frame(x - half, top + 6, w, 20, INK);
    p.rect(x - 1, top + 7, 1, 18, DARK);
    p.dot(x, top + 12, PAPER); p.dot(x, top + 17, PAPER);
    p.rect(x - half, top + 25, w, 1, INK);
  }
  /* the body in the mirror: a head over a shirt whose width follows the size */
  function reflection(p, size, t) {
    var w = size === "small" ? 22 : size === "large" ? 34 : 28, half = w >> 1;
    p.rect(76, 30, 9, 5, PAPER);
    p.disc(80, 24, 9, INK); p.disc(80, 25, 8, PAPER);
    p.rect(71, 13, 19, 5, INK); p.rect(70, 16, 3, 9, INK); p.rect(87, 16, 3, 9, INK);   /* the hair */
    p.rect(76, 32, 9, 2, PAPER);
    p.rect(80 - half - 6, 35, 7, 14, MID); p.frame(80 - half - 6, 35, 7, 14, INK);        /* the sleeves */
    p.rect(80 + half - 1, 35, 7, 14, MID); p.frame(80 + half - 1, 35, 7, 14, INK);
    p.rect(80 - half, 33, w, 33, MID); p.frame(80 - half, 33, w, 33, INK);
    p.rect(80 - half + 1, 34, w - 2, 2, PAPER);
    p.line(80 - 4, 33, 80, 39, INK); p.line(80 + 3, 33, 80, 39, INK);                     /* the collar */
    p.dot(80, 45, DARK); p.dot(80, 51, DARK); p.dot(80, 57, DARK);
    p.rect(80 - half, 65, w, 1, INK);
    p.rect(77, 24, 2, 2, INK); p.rect(83, 24, 2, 2, INK);
    p.rect(78, 28, 5, 1, INK);
    if (Math.floor(t / 3200) === 0) p.rect(77, 24, 2, 2, PAPER), p.rect(83, 24, 2, 2, PAPER);
  }
  /* the mirror on its frame, with the size on a tag */
  function mirror(p, size, t) {
    p.rect(48, 2, 64, 74, INK); p.rect(50, 4, 60, 70, PAPER);
    p.dither(50, 4, 60, 70, MID, 4);
    for (var k = 0; k < 3; k++) p.line(52 + k * 20, 74, 66 + k * 20, 4, MID);
    p.rect(52, 6, 16, 2, PAPER);
    reflection(p, size, t);
    p.box(94, 8, 14, 12, PAPER);
    letter(p, size === "small" ? "s" : size === "large" ? "l" : "m", 97, 11, INK);
    p.rect(48, 74, 64, 4, DARK); p.rect(46, 78, 68, 2, INK);
  }
  var clothes = {
    acts: ["curtain", "mirror"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, size = sizeOf(picks);
      var w = size === "small" ? 16 : size === "large" ? 24 : 20;
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 56, MID, 4);
      p.rect(0, 56, 160, 2, INK);
      p.rect(0, 58, 160, 38, MID); p.dither(0, 58, 160, 38, DARK, 4);
      p.rect(0, 93, 160, 3, INK);
      /* the fitting room: the curtain, open on the size being tried on */
      p.rect(1, 8, 48, 2, INK);
      if (a === "curtain") {
        p.rect(12, 10, 22, 64, DARK); p.dither(12, 10, 22, 64, INK, 4);
        p.rect(14, 12, 18, 2, MID);
        hangingShirt(p, 23, 26, w - 2);
        p.rect(16, 62, 24, 3, INK); p.rect(18, 65, 3, 9, MID); p.rect(35, 65, 3, 9, MID);   /* the stool */
        curtainPanel(p, 1, 10, 10, 74);
        curtainPanel(p, 35, 13, 10, 74);
      } else {
        curtainPanel(p, 1, 47, 10, 74);
      }
      if (a === "mirror") {
        mirror(p, size, t);
      } else {
        /* the rail of shirts, and a low table of folded ones */
        p.rect(52, 36, 62, 2, INK);
        for (var r = 0; r < 4; r++) shirt(p, 60 + r * 14, 42, 10, r % 2 ? PAPER : MID);
        p.rect(54, 70, 58, 3, INK); p.rect(54, 73, 58, 10, DARK);
        for (var f = 0; f < 3; f++) { p.box(58 + f * 17, 62, 14, 8, f % 2 ? MID : PAPER); p.rect(59 + f * 17, 64, 12, 1, DARK); }
      }
      /* the clerk, and the low table they rest their hands on */
      var bx = 132;
      K.person(p, bx, 26, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      p.box(bx - 4, 54, 9, 5, MID); p.rect(bx - 2, 56, 5, 1, PAPER);
      p.rect(108, 76, 52, 3, INK); p.rect(108, 79, 52, 17, DARK);
      for (var q = 0; q < 2; q++) { p.box(114 + q * 20, 68, 16, 8, q ? MID : PAPER); p.rect(115 + q * 20, 70, 14, 1, DARK); }
      K.restArm(p, bx - 19, 76); K.restArm(p, bx + 14, 76);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the checkout: the belt, the card reader, the till, the cashier on the right ---- */
  function shelfGoods(p) {
    for (var y = 8; y < 24; y += 16) {
      p.rect(2, y + 12, 94, 2, INK);
      for (var x = 4; x < 96; x += 8) { var h = 6 + ((x + y) % 3) * 2; p.box(x, y + 12 - h, 6, h, x % 16 ? MID : PAPER); p.rect(x + 1, y + 13 - h, 4, 1, DARK); }
    }
  }
  /* the metal counter for the close-up: a calm mid surface, its seams, and a paper band at the front */
  function tableMetal(p) {
    p.rect(0, 0, 160, 96, MID);
    p.rect(0, 26, 160, 1, DARK); p.rect(0, 62, 160, 1, DARK); p.rect(112, 0, 1, 96, DARK);
    [[12, 8], [58, 20], [124, 34], [30, 70], [88, 50]].forEach(function (d) { p.rect(d[0], d[1], 10, 1, PAPER); });
    p.rect(0, 86, 160, 10, PAPER); p.rect(0, 85, 160, 1, INK); p.dither(0, 86, 160, 10, MID, 4);
  }
  var register = {
    acts: ["reader", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, cash = picks["pay"] === "cash";
      if (a === "serve") { tableMetal(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 58, MID, 4);
      shelfGoods(p);
      p.box(92, 2, 28, 11, INK); p.rect(95, 5, 22, 2, MID); p.rect(95, 9, 14, 2, MID);   /* a hanging sign */
      p.line(106, 0, 106, 1, INK);
      /* the cashier behind the counter */
      var bx = 134;
      K.person(p, bx, 26, { hair: "bun", shirt: MID, apron: DARK }, t, s.talk);
      p.box(bx - 4, 54, 10, 5, PAPER); p.rect(bx - 2, 56, 6, 1, DARK);
      /* the counter, with the belt that carries the shirt along it */
      p.rect(0, 64, 160, 2, INK);
      p.rect(0, 66, 160, 27, DARK);
      for (var x = 4; x < 156; x += 26) p.frame(x, 69, 22, 20, MID);
      p.rect(6, 57, 124, 7, MID); p.rect(6, 57, 124, 1, INK); p.rect(6, 63, 124, 1, INK);
      for (var sx = 8 + Math.floor(t / 70) % 9; sx < 128; sx += 9) p.rect(sx, 58, 2, 5, DARK);
      p.box(34, 46, 24, 11, PAPER); p.rect(36, 48, 20, 2, MID); p.rect(36, 51, 20, 1, DARK);
      shoppingBag(p, 72, 64, 19);
      p.box(94, 46, 22, 18, INK); p.rect(96, 48, 18, 6, MID);
      for (var k = 0; k < 3; k++) p.rect(97 + k * 6, 56, 4, 3, PAPER);
      p.rect(102, 62, 4, 2, MID);
      if (a === "reader") {
        if (cash) {
          /* cash: the drawer open, bills and coins on the counter */
          p.rect(86, 44, 34, 9, INK); p.rect(87, 45, 32, 7, PAPER);
          p.rect(89, 46, 14, 4, MID); p.rect(104, 46, 13, 4, PAPER); p.frame(104, 46, 13, 4, DARK);
          p.disc(102, 54, 2, MID); p.disc(109, 55, 2, MID); p.disc(94, 55, 1, MID);
          K.restArm(p, bx - 19, 65); K.restArm(p, bx + 14, 65);
        } else {
          /* card: the reader held out, its light blinking, the amount on its screen */
          p.box(86, 38, 16, 26, INK);
          p.rect(88, 40, 12, 8, MID); p.digits("34", 90, 41, PAPER);
          p.rect(89, 51, 10, 8, DARK);
          for (var g2 = 0; g2 < 3; g2++) p.rect(90, 52 + g2 * 2, 8, 1, MID);
          if (Math.floor(t / 450) % 2 === 0) { p.rect(98, 36, 3, 2, PAPER); p.rect(102, 36, 3, 2, MID); }
          K.reach(p, bx - 14, bx - 30, 46);
          K.restArm(p, bx + 14, 65);
        }
      } else {
        K.restArm(p, bx - 19, 65); K.restArm(p, bx + 14, 65);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the souvenir stand: the shelf of goods, the little statue, a cab going by behind ---- */
  function skyline(p) {
    [[0, 12, 18], [20, 8, 14], [36, 14, 12], [50, 9, 16], [68, 13, 18], [88, 8, 14], [104, 14, 16], [122, 10, 18], [142, 13, 18]].forEach(function (b) {
      var x = b[0], h = b[1], w = b[2];
      p.rect(x, 20 - h, w, h, DARK);
      for (var wy = 23 - h; wy < 18; wy += 5) for (var wx = x + 3; wx < x + w - 3; wx += 5) p.rect(wx, wy, 2, 2, MID);
    });
  }
  /* the yellow cab in four tones: a light body, an ink outline, a checker band and a lit roof sign */
  function cab(p, x, t) {
    p.rect(x - 17, 20, 35, 10, PAPER); p.frame(x - 17, 20, 35, 10, INK);
    p.rect(x - 12, 15, 23, 6, PAPER); p.frame(x - 12, 15, 23, 6, INK);
    p.rect(x - 10, 16, 8, 4, MID); p.rect(x + 1, 16, 8, 4, MID);
    p.rect(x - 4, 12, 9, 3, PAPER); p.frame(x - 4, 12, 9, 3, INK);
    p.rect(x - 14, 25, 29, 2, INK);
    for (var k = 0; k < 5; k++) p.rect(x - 13 + k * 6, 25, 3, 2, k % 2 ? PAPER : MID);
    p.disc(x - 10, 30, 3, INK); p.disc(x - 10, 30, 1, MID); p.disc(x + 10, 30, 3, INK); p.disc(x + 10, 30, 1, MID);
    p.rect(x + 14, 22, 3, 2, PAPER);
    if (Math.floor(t / 900) % 2 === 0) p.rect(x - 3, 13, 7, 1, PAPER);
  }
  var stand = {
    acts: ["show", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      if (a === "serve") { tableStall(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 34, MID, 4);
      skyline(p);
      p.rect(0, 20, 160, 2, INK);
      p.rect(0, 22, 160, 12, MID); p.dither(0, 22, 160, 12, DARK, 2);
      p.rect(0, 30, 160, 4, PAPER); p.rect(0, 31, 160, 1, INK);        /* the kerb */
      cab(p, 10 + Math.floor(t / 45) % 220, t);
      p.rect(0, 34, 160, 62, MID); p.dither(0, 34, 160, 62, DARK, 4);  /* the pavement */
      /* the stall: a striped awning, a shelf of goods, the counter */
      p.rect(0, 34, 160, 3, INK);
      for (var aw = 0; aw < 160; aw += 9) p.rect(aw, 37, 9, 5, (aw / 9) % 2 ? PAPER : MID);
      p.rect(0, 42, 160, 1, INK);
      for (var aw2 = 3; aw2 < 160; aw2 += 9) p.rect(aw2, 43, 4, 3, (aw2 / 9) % 2 ? MID : PAPER);
      p.rect(2, 46, 2, 18, INK); p.rect(101, 46, 2, 18, INK);
      p.rect(4, 46, 100, 2, INK); p.rect(4, 62, 100, 2, INK);
      /* two caps on the shelf, the mugs and postcards on the one below */
      for (var c = 0; c < 2; c++) {
        var cx = 14 + c * 17;
        p.disc(cx, 54, 6, INK); p.disc(cx, 55, 5, MID); p.rect(cx - 8, 55, 17, 2, INK); p.rect(cx + 6, 57, 8, 2, INK);
      }
      for (var m = 0; m < 4; m++) { var mx = 44 + m * 10; p.box(mx, 54, 7, 8, PAPER); p.rect(mx + 1, 55, 5, 1, MID); p.rect(mx + 7, 56, 2, 4, INK); }
      for (var q = 0; q < 3; q++) p.rect(88 + q * 5, 55 - q % 2, 4, 7, q % 2 ? MID : PAPER);
      /* the little statue on the counter, its arm up */
      p.box(120, 60, 11, 3, DARK);
      p.rect(125, 47, 4, 13, MID); p.disc(126, 43, 3, MID);
      p.line(128, 42, 133, 37, MID); p.rect(131, 34, 3, 4, MID);
      /* the counter the seller stands behind, with a mug and a cap on it */
      p.rect(0, 64, 160, 3, INK); p.rect(0, 67, 160, 26, DARK);
      for (var f = 4; f < 156; f += 16) p.rect(f, 68, 12, 24, MID);
      p.rect(0, 91, 160, 2, INK);
      miniMug(p, 80, 63);
      p.disc(96, 61, 5, INK); p.disc(96, 62, 4, MID); p.rect(89, 62, 15, 2, INK);
      p.disc(100, 61, 6, INK); p.disc(100, 62, 5, MID); p.rect(91, 62, 19, 2, INK);
      /* the seller, in a cap */
      var bx = 132;
      K.person(p, bx, 28, { hair: "cap", cap: DARK, shirt: MID }, t, s.talk);
      p.box(bx - 4, 56, 10, 5, PAPER); p.rect(bx - 2, 58, 6, 1, DARK);
      if (a === "show") {
        K.reach(p, bx - 14, bx - 22, 50);
        miniMug(p, bx - 28, 58);
        p.rect(bx - 40, 42, 13, 7, PAPER); p.frame(bx - 40, 42, 13, 7, INK); p.rect(bx - 38, 44, 8, 1, MID);
        p.rect(bx - 34, 49, 1, 2, INK);
      } else {
        K.restArm(p, bx - 19, 66); K.restArm(p, bx + 14, 66);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };
  /* the stall's table for the close-up: a paper cloth with a fine weave, its hem and two seams */
  function tableStall(p) {
    p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 96, MID, 4);
    p.rect(0, 0, 160, 6, MID); p.rect(0, 86, 160, 10, MID); p.rect(0, 85, 160, 1, INK);
    p.rect(0, 0, 160, 1, INK);
    p.rect(18, 0, 1, 96, MID); p.rect(141, 0, 1, 96, MID);
  }

  /* ---- the things the learner is handed (the close-up's items; the name "dishes" is historical) ---- */
  var DISHES = {
    "bottled water": { zh: "瓶装水", w: 44, h: 44, draw: function (p, x, y) { bottle(p, x + 9, y); bottle(p, x - 9, y - 1); } },
    "paper bag": { zh: "纸袋", w: 44, h: 44, draw: function (p, x, y) {
      p.rect(x - 13, y - 38, 5, 11, PAPER); p.frame(x - 13, y - 38, 5, 11, INK);
      p.rect(x + 8, y - 38, 5, 11, PAPER); p.frame(x + 8, y - 38, 5, 11, INK);
      p.rect(x - 18, y - 29, 37, 28, PAPER); p.dither(x - 17, y - 28, 35, 26, MID, 2);
      p.frame(x - 18, y - 29, 37, 28, INK);
      for (var k = x - 17; k < x + 17; k += 4) p.rect(k, y - 30, 2, 1, INK);      /* the cut edge */
      p.rect(x - 17, y - 9, 35, 7, MID); p.dither(x - 16, y - 8, 33, 6, DARK, 4);
      p.rect(x - 17, y - 9, 35, 1, DARK); p.rect(x - 16, y - 3, 33, 1, INK);
      p.rect(x - 8, y - 22, 17, 1, DARK); p.rect(x - 5, y - 20, 11, 1, MID);
    } },
    "receipt": { zh: "小票", w: 40, h: 44, draw: function (p, x, y) {
      p.rect(x - 18, y - 44, 37, 40, PAPER); p.frame(x - 18, y - 44, 37, 40, INK);
      p.rect(x - 18, y - 44, 37, 32, PAPER); p.dither(x - 17, y - 43, 35, 30, MID, 4);
      for (var r = 0; r < 5; r++) { p.rect(x - 14, y - 40 + r * 5, 20, 1, DARK); p.rect(x + 10, y - 40 + r * 5, 5, 1, MID); }
      p.rect(x - 18, y - 11, 37, 1, INK);
      p.digits("34", x + 2, y - 9, INK);
      for (var c = x - 18; c < x + 18; c += 4) { p.rect(c, y - 4, 2, 1, INK); p.dot(c + 2, y - 3, INK); }
      p.rect(x + 15, y - 44, 4, 2, PAPER);
    } },
    "shopping bag": { zh: "购物袋", w: 46, h: 44, draw: function (p, x, y) {
      p.rect(x - 14, y - 43, 4, 14, PAPER); p.frame(x - 14, y - 43, 4, 14, INK);
      p.rect(x + 10, y - 43, 4, 14, PAPER); p.frame(x + 10, y - 43, 4, 14, INK);
      p.rect(x - 19, y - 31, 39, 30, PAPER); p.dither(x - 18, y - 30, 37, 28, MID, 2);
      p.frame(x - 19, y - 31, 39, 30, INK);
      p.rect(x - 18, y - 31, 37, 3, MID); p.rect(x - 18, y - 31, 37, 1, INK);
      p.disc(x, y - 17, 5, MID); p.rect(x - 1, y - 22, 2, 10, PAPER);
      p.rect(x - 18, y - 5, 37, 4, MID); p.rect(x - 18, y - 2, 37, 1, INK);
    } },
    "mug": { zh: "马克杯", w: 42, h: 38, draw: function (p, x, y) { mugPen(p, x - 2, y, 31); } },
    "two mugs": { zh: "两个马克杯", w: 50, h: 38, draw: function (p, x, y) {
      mugPen(p, x + 8, y - 1, 22);
      mugPen(p, x - 12, y, 22);
    } }
  };

  S.store = store;
  S.clothes = clothes;
  S.register = register;
  S.stand = stand;
  for (var k in DISHES) if (Object.prototype.hasOwnProperty.call(DISHES, k)) S.dishes[k] = DISHES[k];
})(Scenes);
