/* Japanese for travel: unit 5's scenes (a drugstore, a souvenir shop, a clothes shop). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js: 160 x 96, four tones, the clerk on the right half and the
   thing an act brings on the counter, clear of the forearm resting beside it. No text anywhere: the goods
   carry bands and marks only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armTo = K.armTo, ellipse = K.ellipse,
      counterTop = K.counterTop;

  /* the board of a shelf, with its dark edge under it */
  function board(p, x, y, w) {
    p.rect(x, y, w, 2, MID); p.rect(x, y + 2, w, 1, INK);
    p.rect(x, y, 2, 2, INK); p.rect(x + w - 2, y, 2, 2, INK);
  }

  /* a shelf of small goods: cartons in the three fills and, now and then, a bottle */
  function shelf(p, x, y, w, n, seed) {
    var step = Math.floor((w - 4) / n), k, bx, tall;
    board(p, x, y, w);
    for (k = 0; k < n; k++) {
      bx = x + 3 + k * step;
      tall = (k + seed) % 3;
      if ((k + seed) % 5 === 4) {                    /* a bottle: a body, a label, a cap */
        p.box(bx + 1, y - 10, 5, 10, PAPER);
        p.rect(bx + 1, y - 7, 5, 3, MID);
        p.rect(bx + 2, y - 13, 3, 3, INK);
      } else {
        p.box(bx, y - 8 - tall * 2, 8, 8 + tall * 2, tall === 0 ? DARK : tall === 1 ? MID : PAPER);
        p.rect(bx + 2, y - 7 - tall * 2, 4, 1, tall === 2 ? DARK : PAPER);
      }
    }
  }

  /* folded printed cloths stacked on a shelf: three folds, the top one dotted */
  function folds(p, x, y, w) {
    var i;
    p.rect(x, y - 2, w, 2, PAPER);
    p.rect(x + 1, y - 4, w - 2, 2, MID);
    p.rect(x + 2, y - 6, w - 4, 2, PAPER);
    p.rect(x, y - 6, w, 1, INK); p.rect(x + 1, y - 4, w - 2, 1, INK);
    p.rect(x + 2, y - 2, w - 4, 1, INK); p.rect(x, y - 1, w, 1, INK);
    for (i = 4; i < w - 5; i += 4) p.dot(x + i + 1, y - 5, DARK);
  }

  /* a slipper seen a little from above, its toe at (cx, y) */
  function slipper(p, cx, y) {
    ellipse(p, cx, y, 4, 2, PAPER);
    p.rect(cx - 4, y + 1, 9, 1, INK);                  /* the sole's shadow */
    p.rect(cx - 3, y - 1, 6, 1, MID);                  /* the strap */
  }

  /* a passport laid on the counter: a dark cover, its page block, a globe mark */
  function passportBook(p, x, base) {
    p.rect(x, base - 12, 26, 12, DARK); p.frame(x, base - 12, 26, 12, INK);
    p.rect(x + 2, base - 10, 3, 8, PAPER);             /* the pages */
    p.rect(x + 2, base - 8, 3, 1, MID); p.rect(x + 2, base - 5, 3, 1, MID);
    p.disc(x + 15, base - 7, 4, PAPER);
    p.line(x + 11, base - 7, x + 19, base - 7, MID);
    p.line(x + 15, base - 11, x + 15, base - 3, MID);
    p.rect(x + 8, base - 3, 14, 1, MID);
  }

  /* a sealed see-through bag of goods: narrower at the sealed top, the goods dark inside */
  function sealedBag(p, x, base) {
    var j, inset, h = 23;
    for (j = 0; j < h; j++) {
      inset = Math.round((h - 1 - j) * 0.13);          /* narrower at the top, as a full bag sits */
      p.rect(x + inset, base - h + j, 28 - 2 * inset, 1, PAPER);
      p.dot(x + inset, base - h + j, INK); p.dot(x + 27 - inset, base - h + j, INK);
    }
    p.rect(x + 3, base - h, 22, 3, DARK);              /* the seal */
    p.rect(x + 4, base - 19, 20, 1, MID);              /* the plastic's fold under it */
    p.box(x + 5, base - 14, 10, 13, MID);              /* a carton */
    p.rect(x + 7, base - 11, 6, 1, PAPER); p.rect(x + 7, base - 8, 4, 1, PAPER);
    p.box(x + 16, base - 16, 9, 15, DARK);             /* a dark box */
    p.rect(x + 18, base - 13, 5, 1, MID); p.rect(x + 18, base - 10, 3, 1, MID);
    p.dot(x + 4, base - 17, MID); p.dot(x + 24, base - 18, MID); p.dot(x + 3, base - 6, MID);
  }

  /* a tenugui spread on the counter: a mid cloth, its dot print, one corner turned back */
  function cloth(p, x, y, w, h) {
    var j, i;
    p.rect(x, y, w, h, MID);
    /* an edge that wanders by a pixel, so the cloth does not read as a board */
    for (i = 0; i < w; i++) {
      p.dot(x + i, y + ((i >> 2) % 2), INK);
      p.dot(x + i, y + h - 1 - ((i >> 2) % 2), INK);
    }
    for (j = 0; j < h; j++) {
      p.dot(x + ((j >> 1) % 2), y + j, INK);
      p.dot(x + w - 1 - ((j >> 1) % 2), y + j, INK);
    }
    for (j = 3; j < h - 3; j += 4) {                   /* the print: paper dots, staggered */
      for (i = 4 + ((j >> 2) % 2) * 3; i < w - 4; i += 6) p.dot(x + i, y + j, PAPER);
    }
    for (j = 0; j < 5; j++) p.rect(x, y + h - 1 - j, 5 - j, 1, PAPER);   /* the near corner turned back */
    p.line(x, y + h - 5, x + 4, y + h - 1, INK);
    p.rect(x + 6, y + 1, w - 12, 1, DARK);             /* the woven selvedge */
  }

  /* a gift-wrapped box: paper, a ribbon band each way, a bow on the lid */
  function gift(p, x, base, w, h) {
    var mx = Math.floor(w / 2);
    p.box(x, base - h, w, h, PAPER);
    p.rect(x, base - h + (h >> 1) - 1, w, 2, DARK);
    p.rect(x + mx - 1, base - h, 2, h, DARK);
    p.rect(x + 2, base - h + 2, 4, 1, MID);
    p.disc(x + mx - 3, base - h - 2, 2, DARK);
    p.disc(x + mx + 3, base - h - 2, 2, DARK);
    p.rect(x + mx - 1, base - h - 1, 2, 2, DARK);
  }

  /* a shirt on its hanger or held up: the body, two sleeves, the collar and the buttons */
  function shirt(p, x, y, w, h, c) {
    var mx = Math.floor(w / 2), k;
    p.rect(x, y + 2, w, h - 2, c); p.frame(x, y + 2, w, h - 2, INK);
    p.rect(x - 4, y, 5, 8, c); p.frame(x - 4, y, 5, 8, INK);
    p.rect(x + w - 1, y, 5, 8, c); p.frame(x + w - 1, y, 5, 8, INK);
    p.rect(x + mx - 2, y + 2, 4, 3, PAPER);
    p.rect(x + mx - 3, y + 4, 6, 1, MID);              /* the collar's edge */
    p.rect(x + mx, y + 8, 1, h - 9, MID);
    for (k = 0; k < 3; k++) p.dot(x + mx + 1, y + 10 + k * ((h - 12) >> 1), DARK);
  }

  /* ---- 5-1 a drugstore counter: shelves of boxes and bottles behind, the till at the clerk's
     right hand; passport lays the passport down, bag sets the sealed bag on the counter ---- */
  var drugstore = {
    acts: ["passport", "bag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, y = 66, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 12, MID, 4);
      /* the goods behind, leaving the middle of the counter clear */
      shelf(p, 2, 26, 74, 5, 0);
      shelf(p, 2, 42, 74, 5, 1);
      shelf(p, 2, 58, 56, 4, 2);
      person(p, x, 36, { hair: "short", shirt: PAPER, apron: MID }, t, s.talk);
      counterTop(p, y);
      /* the till, past the right forearm's hand */
      p.box(144, 50, 16, 16, MID);
      p.rect(146, 52, 12, 7, PAPER); p.frame(146, 52, 12, 7, INK);
      p.rect(148, 54, 7, 1, MID); p.rect(148, 56, 4, 1, MID);
      for (k = 0; k < 4; k++) p.rect(146 + (k % 2) * 6, 61 + (k >> 1) * 3, 5, 2, DARK);
      if (a === "passport") passportBook(p, 80, y);
      else if (a === "bag") sealedBag(p, 78, y);
      restArm(p, x - 20, y); restArm(p, x + 4, y);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-2 a souvenir shop counter: shelves of boxes and folded cloths, the clerk; cloth spreads a
     printed tenugui on the counter, wrap sets two gift-wrapped boxes beside it ---- */
  var souvenir = {
    acts: ["cloth", "wrap"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, y = 66, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 12, MID, 4);
      shelf(p, 2, 24, 70, 5, 2);
      board(p, 2, 40, 70);
      for (k = 0; k < 4; k++) folds(p, 6 + k * 17, 40, 14);
      shelf(p, 2, 56, 56, 4, 1);
      person(p, x, 36, { hair: "bun", shirt: MID, apron: DARK }, t, s.talk);
      counterTop(p, y);
      if (a === "cloth") cloth(p, 54, 50, 50, 15);
      else if (a === "wrap") { gift(p, 60, y, 19, 14); gift(p, 83, y, 18, 12); }
      restArm(p, x - 20, y); restArm(p, x + 4, y);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-3 a clothes shop: the rail of shirts on the left, the fitting room with its curtain, the
     clerk; slippers opens the curtain and puts the shop's slippers at the step, shirt holds one up ---- */
  var clothes = {
    acts: ["slippers", "shirt"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 12, MID, 4);
      /* the shop's floor */
      p.rect(0, 70, 160, 26, MID); p.dither(0, 70, 160, 26, DARK, 4);
      p.rect(0, 70, 160, 1, INK);
      /* the rail of shirts */
      p.rect(2, 12, 48, 2, INK);
      p.rect(3, 14, 2, 56, INK); p.rect(47, 14, 2, 56, INK);
      for (k = 0; k < 4; k++) {
        p.line(9 + k * 11, 14, 9 + k * 11, 17, INK);
        shirt(p, 4 + k * 11, 17, 10, 30, k % 2 ? PAPER : MID);
      }
      /* the fitting room: its curtain drawn, or pulled aside with the room open */
      p.rect(52, 8, 42, 2, INK);
      p.rect(52, 10, 2, 60, INK); p.rect(93, 10, 2, 60, INK);
      p.rect(53, 66, 40, 4, MID); p.frame(52, 65, 42, 6, INK);
      if (a === "slippers") {
        p.rect(54, 10, 39, 56, DARK);
        p.dither(56, 12, 36, 52, MID, 4);
        for (k = 0; k < 4; k++) p.rect(54 + k * 3, 10, 2, 56, k % 2 ? PAPER : MID);
        slipper(p, 63, 66); slipper(p, 76, 66);
      } else {
        for (k = 0; k < 8; k++) p.rect(53 + k * 5, 10, 5, 55, k % 2 ? MID : PAPER);
        p.rect(53, 10, 40, 1, INK); p.rect(53, 64, 40, 1, INK);
      }
      person(p, x, 36, { hair: "long", shirt: MID }, t, s.talk);
      if (a === "shirt") {
        /* the shirt held up against the body, a hand at each shoulder */
        shirt(p, x - 12, 51, 24, 21, PAPER);
        p.box(x - 14, 51, 6, 6, PAPER);
        p.box(x + 9, 51, 6, 6, PAPER);
      } else {
        armTo(p, x - 14, 56, x - 16, 74, MID);
        armTo(p, x + 14, 56, x + 18, 74, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.drugstore = drugstore;
  S.souvenir = souvenir;
  S.clothes = clothes;
})(Scenes);
