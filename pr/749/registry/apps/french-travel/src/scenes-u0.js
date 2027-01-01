/* French for travel: unit 0's scenes (a bakery's shop front, a bouquiniste's box on the Seine, a market fruit
   stall, a street corner). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones,
   people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend, armTo = K.armTo;

  /* a baguette lying on a shelf: a lens-shaped loaf, its ink edge, two pale slashes and a cut end */
  function loaf(p, x, y, len, h) {
    var k, half;
    for (k = 0; k < len; k++) {
      half = Math.round(h * Math.sqrt(Math.max(0, 1 - Math.pow((k - len / 2) / (len / 2), 2))));
      p.rect(x + k, y - half, 1, 2 * half + 1, INK);
      if (half > 0) p.rect(x + k, y - half + 1, 1, 2 * half - 1, MID);
    }
    for (k = 0; k < 2; k++) p.line(x + 6 + k * Math.floor(len / 3), y - 2, x + 9 + k * Math.floor(len / 3), y + 2, PAPER);
    p.rect(x, y - 1, 2, 3, PAPER);
  }

  /* a wrought-iron balcony: a line, its short bars and a lower rail */
  function rail(p, x, y, w) {
    p.rect(x, y, w, 1, INK);
    for (var k = 0; k < w; k += 3) p.rect(x + k, y + 1, 1, 3, DARK);
    p.rect(x, y + 4, w, 1, MID);
  }

  /* a tall Haussmann window: a dark frame, two pale panes and the cross bar */
  function windowBox(p, x, y, w, h, glass) {
    p.box(x, y, w, h, glass);
    p.rect(x + 1, y + 1, 1, h - 2, PAPER);
    p.rect(x + Math.floor(w / 2), y + 1, 1, h - 2, DARK);
    p.rect(x + 1, y + Math.floor(h / 2), w - 2, 1, DARK);
  }

  /* a peach: a dark seam and a paper shine */
  function peach(p, x, y, r) {
    p.disc(x, y + 1, r, DARK);
    p.disc(x, y, r, INK);
    p.disc(x, y - 1, r - 1, MID);
    p.line(x, y - r + 2, x, y + r - 3, DARK);
    p.dot(x - 2, y - 2, PAPER); p.dot(x - 1, y - 3, PAPER);
  }

  /* a wooden crate of peaches: its slatted side; the fruit is heaped above the rim by the scene */
  function crate(p, x, y, w, h) {
    p.rect(x, y, w, h, MID); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, 1, DARK);
    p.rect(x + 2, y + h - 3, w - 4, 1, DARK);
    for (var k = 0; k < 3; k++) p.rect(x + 4 + k * Math.floor(w / 3), y + 3, 1, h - 6, DARK);
  }

  /* a little market scale: a dark platform with a pale top, a post, a dial whose needle swings while it weighs */
  function scale(p, cx, base, t, on) {
    var ang, k;
    p.rect(cx - 17, base - 8, 35, 8, DARK); p.frame(cx - 17, base - 8, 35, 8, INK);
    p.rect(cx - 15, base - 8, 31, 3, MID); p.rect(cx - 17, base - 9, 35, 1, PAPER);
    p.rect(cx - 1, base - 24, 3, 16, INK);
    p.disc(cx, base - 29, 8, INK); p.disc(cx, base - 29, 7, PAPER);
    for (k = 0; k < 5; k++) {
      ang = -Math.PI / 2 + (k - 2) * 0.45;
      p.dot(Math.round(cx + 5 * Math.cos(ang)), Math.round(base - 29 + 5 * Math.sin(ang)), MID);
    }
    ang = -Math.PI / 2 + (on ? Math.sin(t / 240) * 0.7 : 0.28);
    p.line(cx, base - 29, Math.round(cx + 5 * Math.cos(ang)), Math.round(base - 29 + 5 * Math.sin(ang)), INK);
    p.dot(cx, base - 29, DARK);
    p.rect(cx - 14, base - 12, 7, 3, MID); p.rect(cx + 8, base - 12, 7, 3, MID);
  }

  /* ---- 0-1 a Paris bakery from the street: the window of bread, the baker in her doorway, a bag held out ---- */
  var bakerydoor = {
    acts: ["bag"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 126, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the house above the shop: stone courses and a tall window with its rail */
      p.rect(0, 0, 160, 22, MID); p.dither(0, 0, 160, 22, PAPER, 4);
      p.rect(0, 3, 160, 1, DARK); p.rect(0, 15, 160, 1, DARK);
      p.box(12, 4, 26, 14, DARK);
      p.rect(15, 6, 9, 10, PAPER); p.rect(29, 6, 7, 10, PAPER);
      p.rect(18, 6, 3, 10, DARK); p.rect(30, 6, 1, 10, DARK);
      rail(p, 10, 18, 30);
      p.rect(0, 21, 160, 3, INK); p.rect(0, 24, 160, 1, MID);
      /* the shop front: a painted fascia, the display window on the left */
      p.rect(0, 25, 104, 58, DARK);
      p.rect(3, 27, 98, 6, INK);
      p.rect(7, 29, 46, 2, PAPER); p.rect(7, 32, 28, 1, MID);
      p.rect(3, 35, 98, 30, PAPER); p.frame(2, 34, 100, 32, INK);
      /* its shelves of bread and the glass's reflection */
      p.rect(3, 48, 98, 2, MID); p.rect(3, 60, 98, 1, MID);
      loaf(p, 8, 43, 26, 4); loaf(p, 40, 44, 22, 3); loaf(p, 66, 43, 28, 4);
      p.box(8, 50, 12, 9, PAPER); p.rect(10, 52, 8, 1, DARK); p.rect(10, 54, 6, 1, MID);
      K.croissant(p, 30, 55, 5); K.croissant(p, 45, 56, 5);
      p.disc(68, 56, 6, INK); p.disc(68, 56, 5, MID); p.line(64, 54, 71, 58, DARK); p.line(64, 58, 71, 54, DARK);
      p.disc(88, 57, 5, INK); p.disc(88, 57, 4, MID); p.line(85, 55, 90, 58, DARK); p.dot(86, 54, PAPER);
      p.line(6, 37, 24, 46, PAPER);
      /* the open door on the right, and the baker in it */
      p.rect(104, 27, 50, 57, MID);
      p.rect(108, 29, 42, 55, DARK);
      p.rect(104, 27, 3, 57, INK); p.rect(149, 27, 3, 57, INK); p.rect(104, 27, 50, 3, INK);
      p.line(110, 32, 110, 82, MID); p.line(146, 32, 146, 82, MID);
      person(p, x, 32, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(x - 9, 46, 19, 2, MID);
      if (a === "bag") {
        K.paperBag(p, 86, 42, 17, 22);
        armBend(p, x - 14, 52, 110, 50, 102, 44, PAPER);
      } else restArm(p, x - 20, 78);
      restArm(p, x + 4, 78);
      /* the pavement and the step */
      p.rect(0, 84, 160, 12, MID); p.rect(0, 83, 160, 1, INK); p.dither(0, 85, 160, 11, PAPER, 4);
      p.rect(104, 84, 50, 4, PAPER); p.rect(104, 84, 50, 1, INK);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-2 the bouquiniste's box on the Seine's parapet: the river and a bridge's arch behind, a hand pointing ---- */
  var bookstall = {
    acts: ["point"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 134, k, bx, bh, tone;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 10, MID, 4);
      /* the bridge across the left: its deck, its balustrade, one arch and a far bank through it */
      p.rect(0, 12, 100, 8, MID); p.rect(0, 12, 100, 1, INK); p.rect(0, 19, 100, 1, INK);
      for (k = 0; k < 12; k++) { p.rect(3 + k * 8, 8, 2, 4, MID); p.rect(3 + k * 8, 11, 4, 1, MID); }
      p.rect(0, 20, 100, 32, MID);
      p.dither(0, 20, 100, 32, PAPER, 4);
      p.rect(0, 20, 100, 2, DARK);
      for (k = 0; k < 5; k++) p.rect(0, 25 + k * 6, 100, 1, DARK);
      p.disc(34, 52, 22, INK); p.disc(34, 52, 21, DARK); p.disc(34, 52, 19, MID); p.disc(34, 52, 17, PAPER);
      for (k = 0; k < 9; k++) {
        var aa = Math.PI + k * Math.PI / 8;
        p.line(Math.round(34 + 17 * Math.cos(aa)), Math.round(52 + 17 * Math.sin(aa)),
               Math.round(34 + 21 * Math.cos(aa)), Math.round(52 + 21 * Math.sin(aa)), DARK);
      }
      p.rect(33, 29, 3, 3, MID);
      p.rect(20, 46, 13, 6, MID); p.rect(40, 48, 9, 4, MID);
      /* the river and the low far bank on the right */
      p.rect(0, 52, 160, 10, PAPER); p.rect(0, 52, 160, 1, DARK);
      for (k = 0; k < 9; k++) p.rect((4 + k * 18 + Math.floor((t || 0) / 260)) % 160, 55 + (k % 3) * 2, 10, 1, MID);
      p.rect(104, 38, 56, 14, MID); p.rect(104, 38, 56, 1, INK);
      for (k = 0; k < 5; k++) p.rect(108 + k * 11, 41, 6, 8, PAPER);
      p.disc(112, 36, 7, DARK); p.disc(150, 35, 6, MID);
      /* the stone parapet, then the pavement in front */
      p.rect(0, 62, 160, 16, MID); p.rect(0, 62, 160, 1, INK);
      for (k = 0; k < 6; k++) { p.rect(2 + k * 27, 64, 1, 13, DARK); p.rect(2 + k * 27, 70, 24, 1, DARK); }
      p.dither(0, 63, 160, 15, PAPER, 4);
      p.rect(0, 78, 160, 18, PAPER); p.rect(0, 78, 160, 1, DARK); p.dither(0, 79, 160, 17, MID, 4);
      /* the green box on the parapet: the lid open behind it, the books standing in it */
      p.rect(28, 32, 64, 12, MID); p.frame(28, 32, 64, 12, INK);
      p.rect(31, 34, 58, 8, PAPER);
      p.rect(26, 42, 66, 20, DARK); p.frame(26, 42, 66, 20, INK);
      p.rect(28, 44, 62, 16, MID);
      for (k = 0; k < 10; k++) {
        bx = 30 + k * 6; bh = 8 + (k % 4) * 2; tone = [PAPER, MID, DARK][k % 3];
        p.rect(bx, 58 - bh, 5, bh, tone); p.frame(bx, 58 - bh, 5, bh, INK);
        p.rect(bx + 1, 56 - bh, 3, 1, INK);
      }
      p.rect(26, 58, 66, 4, DARK); p.rect(26, 58, 66, 1, PAPER);
      /* the bookseller, a book in hand or a finger pointing down the quay */
      person(p, x, 30, { hair: "cap", cap: DARK, shirt: DARK }, t, s.talk);
      p.rect(x - 3, 48, 7, 2, PAPER);
      if (a === "point") {
        armBend(p, x - 14, 56, x - 26, 48, x - 38, 44, MID);
        p.rect(x - 42, 41, 8, 7, PAPER); p.frame(x - 42, 41, 8, 7, INK);
        p.rect(x - 46, 43, 4, 2, PAPER); p.rect(x - 46, 42, 4, 1, INK); p.rect(x - 46, 45, 4, 1, INK);
        restArm(p, x + 4, 78);
      } else {
        restArm(p, x - 20, 74);
        p.box(x - 24, 63, 13, 9, PAPER);
        p.rect(x - 22, 65, 9, 1, DARK); p.rect(x - 22, 67, 6, 1, MID);
        restArm(p, x + 4, 78);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-3 the fruit stall: crates of peaches, a scale, the seller, and our note held out ---- */
  var fruitstall = {
    acts: ["pay"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 140, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the awning: striped cloth with a scalloped hem */
      for (k = 0; k < 16; k++) { p.rect(k * 10, 0, 10, 12, k % 2 ? MID : PAPER); p.disc(k * 10 + 5, 12, 5, k % 2 ? MID : PAPER); }
      p.rect(0, 10, 160, 1, DARK);
      /* the wall behind, a chalk price board */
      p.rect(0, 12, 160, 50, PAPER); p.dither(0, 12, 160, 50, MID, 4);
      p.rect(6, 16, 34, 20, INK); p.frame(5, 15, 36, 22, DARK);
      p.rect(9, 19, 20, 2, PAPER); p.rect(9, 24, 26, 1, MID); p.digits("4", 10, 28, PAPER);
      /* the seller behind the counter */
      person(p, x, 32, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      /* the counter */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 69, 1, 24, MID);
      p.dither(0, 66, 160, 30, MID, 4);
      /* two crates of peaches, heaped above their rims */
      crate(p, 26, 46, 32, 16);
      peach(p, 30, 43, 5); peach(p, 39, 41, 6); peach(p, 49, 43, 5); peach(p, 35, 47, 5); peach(p, 45, 48, 5);
      crate(p, 62, 46, 32, 16);
      peach(p, 66, 43, 5); peach(p, 75, 41, 6); peach(p, 85, 43, 5); peach(p, 71, 47, 5); peach(p, 81, 48, 5);
      /* the scale on the counter */
      scale(p, 110, 62, t, a === "pay");
      /* the seller's hands */
      if (a === "pay") {
        restArm(p, x - 20, 61);
        restArm(p, x - 3, 58);
        /* our hand in from the left, the note held up */
        K.notePen(p, 5, 44);
        p.rect(14, 52, 7, 7, PAPER); p.frame(14, 52, 7, 7, INK);
        armTo(p, 0, 82, 16, 58, MID, true);
      } else {
        restArm(p, x - 20, 61); restArm(p, x + 4, 61);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-4 the street corner: a Haussmann block, the café's awning far off, a passer-by pointing ---- */
  var corner = {
    acts: ["point"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 14, MID, 4);
      /* the far café on the left: a striped awning over its dark windows, a table and a chair */
      p.rect(0, 24, 48, 54, MID); p.dither(0, 24, 48, 54, PAPER, 4);
      p.rect(0, 23, 48, 2, INK);
      for (k = 0; k < 4; k++) { p.rect(k * 12, 27, 12, 10, k % 2 ? PAPER : DARK); p.disc(k * 12 + 6, 37, 6, k % 2 ? PAPER : DARK); }
      p.rect(0, 26, 48, 1, INK);
      p.rect(3, 42, 42, 26, DARK); p.frame(2, 41, 44, 28, INK);
      p.rect(5, 44, 15, 22, MID); p.rect(24, 44, 18, 22, MID);
      p.rect(6, 46, 13, 1, PAPER); p.rect(25, 46, 16, 1, PAPER);
      p.disc(20, 70, 7, INK); p.disc(20, 69, 6, MID); p.rect(19, 70, 3, 7, INK);
      p.rect(31, 63, 2, 15, INK); p.rect(40, 63, 2, 15, INK); p.rect(30, 61, 13, 3, MID);
      /* the corner block: its zinc roof, two faces, two floors of tall windows behind iron rails */
      p.rect(52, 4, 108, 8, DARK); p.rect(52, 11, 108, 2, INK);
      p.rect(56, 12, 56, 58, MID); p.rect(112, 12, 48, 58, PAPER);
      p.rect(111, 12, 2, 58, INK);
      p.dither(56, 12, 56, 58, PAPER, 4); p.dither(113, 12, 47, 58, MID, 4);
      [20, 44].forEach(function (wy) {
        [62, 82].forEach(function (wx) { windowBox(p, wx, wy, 13, 16, PAPER); });
        [118, 136].forEach(function (wx) { windowBox(p, wx, wy, 15, 16, MID); });
        rail(p, 60, wy + 16, 39); rail(p, 116, wy + 16, 37);
      });
      /* the ground floor's shopfronts, behind the pavement */
      p.rect(56, 68, 104, 10, DARK); p.rect(60, 70, 20, 8, MID); p.rect(84, 70, 24, 8, MID); p.rect(116, 70, 38, 8, MID);
      /* the pavement */
      p.rect(0, 78, 160, 18, MID); p.rect(0, 78, 160, 1, INK); p.dither(0, 79, 160, 17, PAPER, 4);
      for (k = 0; k < 5; k++) p.rect(6 + k * 32, 84, 14, 1, DARK);
      /* the passer-by, her bag over a shoulder and a finger to the left */
      person(p, 124, 34, { hair: "long", shirt: MID }, t, s.talk);
      p.rect(120, 52, 9, 2, PAPER);
      p.line(132, 52, 138, 66, DARK); p.box(134, 62, 10, 9, DARK);
      if (a === "point") {
        armBend(p, 110, 54, 98, 46, 85, 44, MID);
        p.rect(81, 41, 8, 7, PAPER); p.frame(81, 41, 8, 7, INK);
        p.rect(77, 43, 4, 2, PAPER); p.rect(77, 42, 4, 1, INK); p.rect(77, 45, 4, 1, INK);
      } else restArm(p, 104, 76);
      restArm(p, 128, 76);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.bakerydoor = bakerydoor;
  S.bookstall = bookstall;
  S.fruitstall = fruitstall;
  S.corner = corner;
})(Scenes);
