/* French for travel: unit 5's scenes (a market cheese stall, a clothes shop and a souvenir counter). MIT License.
   ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones, people on the right half and the key
   thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend;

  /* a wheel of cheese seen on its face: an ink edge, a mid rind, a pale paste and a few holes */
  function wheel(p, cx, cy, r) {
    p.disc(cx, cy, r, INK);
    p.disc(cx, cy, r - 1, DARK);
    p.disc(cx, cy, r - 4, MID);
    p.disc(cx, cy, r - 6, PAPER);
    p.disc(cx - 3, cy - 2, 2, MID); p.disc(cx + 4, cy + 3, 1, MID);
    p.dot(cx - 6, cy + 4, MID); p.dot(cx + 5, cy - 5, MID);
    p.line(cx - r + 3, cy - 2, cx - r + 5, cy + 3, PAPER);
  }

  /* a cut wedge standing on the board, its point up, the rind down its left slant */
  function wedge(p, cx, base, w, h) {
    var j, rw;
    for (j = 0; j < h; j++) {
      rw = Math.round(w * (j + 1) / h);
      p.rect(cx - Math.round(rw / 2), base - j, rw, 1, INK);
    }
    for (j = 1; j < h - 1; j++) {
      rw = Math.round(w * (j + 1) / h) - 2;
      if (rw > 0) p.rect(cx - Math.round(rw / 2), base - j, rw, 1, PAPER);
    }
    p.line(cx - Math.round(w / 2) + 1, base, cx, base - h + 2, DARK);
    p.dot(cx + 2, base - 7, MID); p.dot(cx - 2, base - 3, MID);
  }

  /* a jumper on a hanger, its shoulders at y */
  function jumper(p, x, y, w, h, tone, band) {
    var cx = x + Math.floor(w / 2), k;
    p.line(cx, y - 6, cx + 2, y - 4, INK); p.line(cx, y - 6, cx, y - 3, INK);
    p.line(cx, y - 3, x + 2, y + 1, INK); p.line(cx, y - 3, x + w - 2, y + 1, INK);
    p.rect(x + 2, y + 1, w - 3, 1, INK);
    p.rect(x, y + 2, w, h - 2, tone); p.frame(x, y + 2, w, h - 2, INK);
    p.rect(x - 3, y + 4, 3, h - 10, tone); p.frame(x - 3, y + 4, 3, h - 10, INK);
    p.rect(x + w, y + 4, 3, h - 10, tone); p.frame(x + w, y + 4, 3, h - 10, INK);
    p.rect(cx - 2, y + 2, 4, 2, INK);
    p.rect(x, y + 7, w, 2, band);
    p.rect(x, y + h - 4, w, 2, band);
    p.rect(x + 1, y + 10, 1, h - 15, DARK);
  }

  /* a little iron tower of the kind sold on every stand, drawn as lattice lines and three decks */
  function tower(p, cx, base, h) {
    var w = Math.round(h * 0.42), f, y, hw;
    for (f = 0; f < 3; f++) {
      y = base - Math.round(h * (0.24 + f * 0.25));
      hw = Math.round(w * (1 - (0.24 + f * 0.25)));
      p.rect(cx - hw - 1, y, 2 * hw + 3, 2, INK);
    }
    p.line(cx - w, base, cx - 1, base - h, INK);
    p.line(cx + w, base, cx + 1, base - h, INK);
    p.line(cx - w + 1, base, cx - 2, base - h + 3, MID);
    p.line(cx - w + 3, base - 2, cx, base - Math.round(h * 0.25), INK);
    p.line(cx + w - 3, base - 2, cx, base - Math.round(h * 0.25), INK);
    p.line(cx - Math.round(w * 0.55), base - Math.round(h * 0.5), cx + Math.round(w * 0.55), base - Math.round(h * 0.5), INK);
    p.rect(cx - 1, base - h - 3, 2, 4, INK);
    p.dot(cx, base - h - 4, INK);
  }

  /* a postcard on the rack: a pale card with a little scene, held by its corner */
  function postcard(p, x, y, kind) {
    p.box(x, y, 9, 11, PAPER);
    if (kind === 0) {
      p.rect(x + 1, y + 6, 7, 4, MID);
      p.line(x + 4, y + 5, x + 4, y + 1, DARK); p.line(x + 3, y + 4, x + 5, y + 4, DARK);
    } else if (kind === 1) {
      p.disc(x + 4, y + 4, 2, MID);
      p.rect(x + 1, y + 6, 7, 3, DARK);
    } else {
      p.rect(x + 1, y + 2, 3, 7, MID); p.rect(x + 5, y + 4, 3, 5, DARK);
    }
    p.dot(x + 8, y + 1, INK);
  }

  /* ---- 5-1 the cheese stall: wheels, a cut wedge, and the seller's taste on a knife ---- */
  var cheese = {
    acts: ["taste"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 140, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the awning and its scalloped hem */
      for (k = 0; k < 20; k++) {
        p.rect(k * 8, 0, 8, 10, k % 2 ? MID : PAPER);
        p.disc(k * 8 + 4, 10, 4, k % 2 ? MID : PAPER);
      }
      p.rect(0, 0, 160, 1, INK); p.rect(0, 9, 160, 1, DARK);
      /* the stall's dark boards, with a shelf behind the wheels */
      p.rect(0, 10, 160, 48, MID); p.dither(0, 10, 160, 48, PAPER, 4);
      for (k = 0; k < 6; k++) p.rect(0, 13 + k * 8, 160, 1, DARK);
      p.rect(2, 10, 3, 48, INK); p.rect(155, 10, 3, 48, INK);
      p.rect(4, 18, 36, 2, DARK);
      for (k = 0; k < 3; k++) { p.disc(11 + k * 12, 15, 4, INK); p.disc(11 + k * 12, 15, 3, MID); }
      /* the counter, its pale top and dark front */
      p.rect(0, 58, 160, 4, PAPER); p.frame(-1, 57, 161, 6, INK);
      p.rect(0, 62, 160, 34, DARK);
      for (k = 0; k < 9; k++) p.rect(4 + k * 18, 66, 1, 28, MID);
      p.dither(0, 62, 160, 5, MID, 4);
      /* the big wheels and the cut wedge */
      wheel(p, 28, 40, 17);
      wheel(p, 56, 45, 12);
      wedge(p, 76, 57, 20, 16);
      /* the seller in a white cap and apron, with a taste on her knife */
      person(p, x, 30, { hair: "cap", cap: PAPER, shirt: DARK, apron: PAPER }, t, s.talk);
      p.rect(x - 8, 47, 17, 2, MID);
      p.rect(x - 2, 49, 5, 5, PAPER);
      if (a === "taste") {
        armBend(p, 126, 56, 118, 50, 110, 46, DARK);
        p.line(108, 47, 92, 38, INK); p.line(108, 48, 92, 39, INK);
        p.rect(94, 36, 10, 4, PAPER); p.frame(93, 35, 12, 6, INK);
        p.rect(96, 37, 5, 2, MID);
        p.rect(90, 37, 4, 3, MID); p.rect(90, 37, 4, 1, PAPER);
        restArm(p, 144, 58);
      } else {
        restArm(p, 116, 58); restArm(p, 144, 58);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-2 the clothes shop: the fitting room's curtain, a rail of jumpers, the assistant with her tape ---- */
  var boutique = {
    acts: [], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, x = 138, k, bottom;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 70, MID, 4);
      for (k = 0; k < 5; k++) p.rect(0, 14 + k * 12, 160, 1, MID);
      /* the floor and its skirting */
      p.rect(0, 70, 160, 26, MID); p.rect(0, 70, 160, 1, INK);
      p.dither(0, 71, 160, 25, DARK, 4);
      for (k = 0; k < 6; k++) p.rect(6 + k * 28, 76, 18, 1, PAPER);
      /* the fitting room on the left: a frame, a mirror and the curtain half drawn */
      p.frame(1, 9, 46, 62, INK);
      p.rect(3, 11, 42, 58, PAPER); p.dither(3, 11, 42, 58, MID, 4);
      p.rect(28, 18, 15, 32, INK); p.rect(30, 20, 11, 28, MID); p.dither(30, 20, 11, 28, PAPER, 4);
      p.line(31, 46, 38, 22, PAPER);
      p.box(4, 30, 7, 4, MID); p.dot(7, 32, DARK);
      p.rect(3, 8, 42, 2, INK);
      for (k = 0; k < 8; k++) {
        bottom = 68 - (k % 2);
        p.rect(4 + k * 3, 12, 2, bottom - 12, k % 2 ? MID : DARK);
        p.rect(5 + k * 3, 12, 1, bottom - 12, k % 2 ? DARK : MID);
      }
      p.rect(4, 40, 23, 2, INK);
      p.disc(27, 42, 3, MID);
      p.rect(5, 66, 22, 2, DARK);
      /* the rail of jumpers */
      p.rect(50, 24, 70, 2, INK);
      p.rect(50, 24, 2, 46, INK); p.rect(118, 24, 2, 46, INK);
      jumper(p, 58, 30, 14, 26, PAPER, MID);
      jumper(p, 76, 30, 14, 26, MID, DARK);
      jumper(p, 94, 30, 14, 26, DARK, PAPER);
      jumper(p, 110, 30, 12, 24, PAPER, DARK);
      /* the low table of folded jumpers */
      p.rect(56, 64, 60, 3, INK); p.rect(58, 67, 2, 29, DARK); p.rect(112, 67, 2, 29, DARK);
      for (k = 0; k < 3; k++) {
        p.box(60 + k * 19, 57, 16, 7, k % 2 ? MID : PAPER);
        p.rect(61 + k * 19, 59, 14, 1, DARK);
      }
      /* the assistant, a tape round her neck */
      person(p, x, 28, { hair: "long", shirt: PAPER, apron: MID }, t, s.talk);
      p.rect(x - 6, 45, 13, 2, MID);
      p.line(x - 5, 47, x - 7, 62, PAPER); p.line(x + 5, 47, x + 7, 62, PAPER);
      p.rect(x - 8, 60, 3, 2, PAPER); p.rect(x + 6, 60, 3, 2, PAPER);
      p.rect(x - 6, 51, 2, 1, DARK); p.rect(x + 5, 53, 2, 1, DARK);
      p.rect(x - 6, 45, 13, 1, INK);
      restArm(p, 116, 84); restArm(p, 144, 84);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-3 the souvenir counter: postcards, two little towers, and the gift wrapped with a ribbon ---- */
  var souvenirs = {
    acts: ["wrap"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 138, k, r, c;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      p.rect(0, 0, 160, 6, DARK); p.rect(0, 6, 160, 1, INK);
      /* the postcard rack on the left */
      p.rect(18, 18, 2, 44, INK); p.disc(19, 17, 2, INK);
      for (r = 0; r < 3; r++) for (c = 0; c < 3; c++) postcard(p, 4 + c * 11, 24 + r * 13, (r + c) % 3);
      /* a shelf of snow globes and a mug behind */
      p.rect(44, 32, 132, 2, DARK);
      for (k = 0; k < 3; k++) {
        p.disc(52 + k * 14, 26, 5, INK); p.disc(52 + k * 14, 26, 4, PAPER);
        p.disc(51 + k * 14, 27, 2, MID);
        p.rect(47 + k * 14, 31, 10, 2, INK);
      }
      p.box(96, 20, 9, 12, PAPER); p.rect(98, 22, 5, 1, MID); p.rect(105, 23, 2, 4, INK);
      /* the counter, its pale top and dark front */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      p.dither(0, 66, 160, 5, MID, 4);
      for (k = 0; k < 8; k++) p.rect(4 + k * 20, 70, 16, 26, k % 2 ? MID : DARK);
      /* two little towers for sale */
      tower(p, 50, 62, 34);
      tower(p, 72, 62, 24);
      /* the seller */
      person(p, x, 28, { hair: "bun", shirt: MID, apron: DARK }, t, s.talk);
      p.rect(x - 6, 45, 13, 2, PAPER);
      p.rect(x - 8, 53, 5, 3, PAPER);
      /* the wrapped gift on the counter */
      if (a === "wrap") {
        p.box(88, 42, 25, 20, PAPER);
        p.rect(95, 42, 6, 20, MID); p.rect(95, 42, 1, 20, INK); p.rect(100, 42, 1, 20, INK);
        p.rect(88, 48, 25, 4, MID); p.rect(88, 48, 25, 1, INK); p.rect(88, 51, 25, 1, INK);
        p.disc(93, 39, 3, MID); p.disc(101, 39, 3, MID); p.disc(97, 40, 2, INK);
        p.rect(93, 41, 4, 1, MID); p.rect(99, 41, 4, 1, MID);
        p.dot(97, 39, PAPER);
        restArm(p, 118, 62); restArm(p, 144, 62);
      } else {
        restArm(p, 118, 62); restArm(p, 144, 62);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.cheese = cheese;
  S.boutique = boutique;
  S.souvenirs = souvenirs;
})(Scenes);
