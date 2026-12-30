/* French for travel: unit 3's scenes (inside the bakery, the café terrace, inside the bistro and the bill on the
   table). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones, people on the
   right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend;

  /* a wicker basket, its rim at base: a woven body, the oval rim and a shadow under it */
  function basket(p, cx, base, rx) {
    var j, k;
    ellipse(p, cx, base - 2, rx, 4, INK); ellipse(p, cx, base - 3, rx - 1, 3, DARK);
    p.rect(cx - rx + 2, base - 14, 2 * rx - 3, 11, MID); p.frame(cx - rx + 2, base - 14, 2 * rx - 3, 11, INK);
    for (j = 0; j < 3; j++) p.rect(cx - rx + 3, base - 12 + j * 3, 2 * rx - 5, 1, DARK);
    for (k = 0; k < 6; k++) p.rect(cx - rx + 5 + k * 5, base - 13, 1, 9, DARK);
    ellipse(p, cx, base - 15, rx, 4, INK);
    ellipse(p, cx, base - 16, rx - 1, 3, DARK);
    ellipse(p, cx, base - 16, rx - 3, 2, MID);
  }

  /* a shallow metal tray on the counter: an ink rim, a pale face, a shine at the left */
  function tray(p, cx, base, rx) {
    ellipse(p, cx, base - 3, rx, 5, INK);
    ellipse(p, cx, base - 4, rx - 1, 4, PAPER);
    ellipse(p, cx, base - 5, rx - 4, 3, MID);
    ellipse(p, cx, base - 6, rx - 6, 2, PAPER);
    p.rect(cx - rx + 4, base - 7, 6, 1, PAPER);
  }

  /* a bistro chair: an open back of two posts, rails and bars, the seat and two front legs; the seat at base - 16 */
  function chair(p, x, base) {
    var k;
    p.rect(x - 9, base - 44, 2, 29, INK); p.rect(x + 7, base - 44, 2, 29, INK);
    p.rect(x - 9, base - 44, 19, 2, MID); p.rect(x - 9, base - 44, 18, 1, INK);
    p.rect(x - 8, base - 38, 16, 2, MID);
    p.rect(x - 8, base - 29, 16, 2, MID);
    for (k = 0; k < 4; k++) p.rect(x - 7 + k * 4, base - 36, 1, 6, MID);
    p.rect(x - 10, base - 16, 21, 4, MID); p.frame(x - 10, base - 16, 21, 4, INK);
    p.rect(x - 9, base - 12, 2, 12, INK); p.rect(x + 7, base - 12, 2, 12, INK);
    p.rect(x - 8, base - 12, 15, 2, MID);
  }

  /* a blackboard menu: a wooden frame, chalk lines without words, a chalk tray and a stick */
  function chalkboard(p, x, y, w, h) {
    var k;
    p.rect(x - 2, y - 2, w + 4, h + 4, MID); p.frame(x - 3, y - 3, w + 6, h + 6, INK);
    p.rect(x, y, w, h, INK); p.dither(x, y, w, h, DARK, 4);
    p.rect(x + 4, y + 4, Math.round(w * 0.52), 2, PAPER);
    p.rect(x + 4, y + 8, Math.round(w * 0.34), 1, MID);
    for (k = 0; k < 4; k++) {
      p.rect(x + 4, y + 13 + k * 5, Math.round(w * (0.44 - (k % 2) * 0.1)), 1, PAPER);
      p.rect(x + w - 12, y + 13 + k * 5, 6, 1, MID);
    }
    p.rect(x + 4, y + h - 5, Math.round(w * 0.24), 1, MID);
    p.rect(x - 2, y + h + 2, w + 4, 2, INK);
    p.rect(x + w - 16, y + h + 1, 7, 1, PAPER);
  }

  /* the bistro's cloth, seen from just above: paper with a faint mid check, a dark rim at the foot */
  function checkedCloth(p) {
    var x, y;
    p.rect(0, 0, 160, 96, PAPER);
    for (x = 4; x < 160; x += 20) p.dither(x, 0, 8, 96, MID, 4);
    for (y = 4; y < 96; y += 20) p.dither(0, y, 160, 8, MID, 4);
    p.rect(0, 92, 160, 4, MID); p.rect(0, 91, 160, 1, DARK);
  }

  /* ---- 3-1 inside the bakery: baguettes in their basket, croissants on a tray, the baker and the card reader ---- */
  var bakery = {
    acts: ["card"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 22, MID); p.dither(0, 0, 160, 22, PAPER, 4);
      p.rect(0, 21, 160, 1, DARK);
      /* the shelf behind: round loaves, a price card */
      p.rect(0, 30, 160, 2, DARK);
      for (k = 0; k < 5; k++) {
        p.disc(10 + k * 13, 25, 5, INK); p.disc(10 + k * 13, 25, 4, MID);
        p.line(7 + k * 13, 23, 12 + k * 13, 27, DARK); p.dot(8 + k * 13, 22, PAPER);
      }
      p.box(80, 18, 14, 11, PAPER); p.rect(82, 21, 9, 1, DARK); p.rect(82, 24, 6, 1, MID);
      /* the baker behind the counter */
      person(p, x, 30, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      /* the counter */
      p.rect(0, 66, 160, 4, PAPER); p.frame(-1, 65, 161, 6, INK);
      p.rect(0, 70, 160, 26, DARK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 73, 1, 22, MID);
      p.dither(0, 70, 160, 3, MID, 4);
      /* the baguettes standing in their basket, the croissants on the tray */
      K.baguette(p, 24, 61, 27, -3); K.baguette(p, 33, 61, 30, 1);
      K.baguette(p, 43, 61, 28, -1); K.baguette(p, 52, 61, 25, 3);
      basket(p, 38, 66, 23);
      tray(p, 82, 66, 21);
      K.croissant(p, 74, 58, 6); K.croissant(p, 85, 56, 6); K.croissant(p, 94, 59, 6);
      /* the card reader on the counter when we pay by card */
      if (a === "card") {
        K.terminal(p, 102, 42, 18, 24);
        armBend(p, x - 14, 48, 120, 44, 116, 44, PAPER);
        restArm(p, x + 4, 65);
      } else {
        restArm(p, x - 20, 65); restArm(p, x + 4, 65);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-2 the café terrace: the table and chairs under the awning, the waiter, and the drinks arriving ---- */
  var terrace = {
    acts: ["serve"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 138, k;
      if (a === "serve") { K.marbleTable(p); K.serveDraw(p, s.show || [], t, s.picks); return; }
      p.rect(0, 0, 160, 96, PAPER);
      /* the awning: striped cloth, a scalloped hem, its iron edge */
      for (k = 0; k < 16; k++) { p.rect(k * 10, 0, 10, 13, k % 2 ? MID : PAPER); p.disc(k * 10 + 5, 13, 5, k % 2 ? MID : PAPER); }
      p.rect(0, 11, 160, 1, DARK);
      /* the café's wall and its big window */
      p.rect(0, 13, 160, 45, PAPER); p.dither(0, 13, 160, 45, MID, 4);
      p.rect(6, 18, 46, 28, DARK); p.frame(5, 17, 48, 30, INK);
      p.rect(9, 21, 17, 22, MID); p.rect(29, 21, 20, 22, MID);
      p.line(9, 21, 25, 40, PAPER); p.rect(29, 21, 2, 22, DARK);
      p.rect(0, 56, 160, 2, MID);
      /* a planter at the café's foot, its leaves bobbing */
      p.box(2, 56, 14, 12, MID);
      p.disc(6, 52 + Math.round(Math.sin((t || 0) / 700)), 4, DARK);
      p.disc(13, 51 + Math.round(Math.sin((t || 0) / 900 + 2)), 5, DARK);
      p.disc(9, 49, 4, MID);
      /* the far chair, the table, the two near chairs */
      chair(p, 70, 92);
      ellipse(p, 70, 60, 24, 7, INK);
      ellipse(p, 70, 59, 23, 6, PAPER);
      ellipse(p, 70, 60, 20, 4, MID);
      p.rect(68, 66, 5, 22, INK); p.rect(69, 66, 3, 22, MID);
      ellipse(p, 70, 89, 13, 3, INK); ellipse(p, 70, 88, 12, 2, MID);
      chair(p, 34, 92); chair(p, 106, 92);
      /* the waiter, a cloth over his arm */
      person(p, x, 28, { hair: "short", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(x - 3, 46, 7, 2, PAPER);
      p.box(x - 24, 66, 13, 6, PAPER);
      p.rect(x - 22, 68, 9, 1, MID);
      restArm(p, x - 20, 78); restArm(p, x + 4, 78);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-3 inside the bistro: the blackboard, our table, the waitress with her pad ---- */
  var bistro = {
    acts: ["serve"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 136, k;
      if (a === "serve") { checkedCloth(p); K.serveDraw(p, s.show || [], t, s.picks); return; }
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 58, MID); p.dither(0, 0, 160, 58, PAPER, 4);
      p.rect(0, 58, 160, 8, DARK); p.rect(0, 58, 160, 1, INK); p.dither(0, 59, 160, 7, MID, 4);
      /* the blackboard on the wall, the pendant lamp above the table */
      chalkboard(p, 10, 10, 62, 38);
      var lx = 98 + Math.round(Math.sin((t || 0) / 900));
      p.rect(104, 0, 1, 10, INK); p.rect(lx, 10, 13, 3, INK); p.rect(lx + 3, 13, 7, 2, MID);
      /* the table: a cloth over a round top, a chair at its far side */
      chair(p, 64, 92);
      ellipse(p, 64, 62, 23, 6, INK);
      ellipse(p, 64, 61, 22, 5, PAPER);
      for (k = 0; k < 5; k++) p.rect(46, 62 + k * 4, 37, 1, MID);
      p.rect(42, 62, 3, 22, PAPER); p.rect(84, 62, 3, 22, PAPER); p.frame(41, 61, 46, 24, INK);
      p.rect(62, 68, 5, 22, INK); p.rect(63, 68, 3, 22, MID);
      ellipse(p, 64, 91, 13, 2, INK);
      /* the waitress, her pad and pencil ready */
      person(p, x, 30, { hair: "bun", shirt: DARK, apron: PAPER }, t, s.talk);
      p.rect(x - 3, 48, 7, 2, PAPER);
      p.box(x - 26, 38, 12, 15, PAPER);
      p.rect(x - 24, 41, 8, 1, DARK); p.rect(x - 24, 44, 6, 1, MID); p.rect(x - 24, 47, 7, 1, MID);
      p.line(x - 16, 36, x - 10, 50, INK); p.line(x - 15, 36, x - 9, 50, MID);
      armBend(p, x - 14, 52, x - 20, 46, x - 22, 40, PAPER);
      restArm(p, x + 4, 78);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-4 the bill: the saucer and the folded bill, and the card machine coming in from the right ---- */
  var bill = {
    acts: ["terminal"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", k;
      K.marbleTable(p);
      /* a napkin at the top left, a fork and a knife beside the saucer */
      p.box(4, 6, 26, 14, PAPER); p.rect(6, 9, 22, 1, MID); p.rect(6, 12, 16, 1, MID);
      p.rect(30, 52, 2, 12, MID); p.rect(30, 52, 1, 12, INK);
      for (k = 0; k < 3; k++) p.rect(25 + k * 4, 46, 1, 7, MID);
      p.rect(24, 45, 10, 2, MID); p.rect(24, 45, 10, 1, INK);
      p.rect(102, 46, 2, 18, MID); p.rect(102, 46, 1, 18, INK);
      p.rect(104, 44, 2, 8, MID); p.rect(104, 44, 1, 8, INK);
      /* the saucer and the folded bill */
      ellipse(p, 68, 62, 20, 5, INK);
      ellipse(p, 68, 61, 19, 4, PAPER);
      ellipse(p, 68, 62, 14, 3, MID);
      p.rect(52, 38, 32, 22, PAPER); p.frame(52, 38, 32, 22, INK);
      p.line(52, 49, 83, 49, MID);
      for (k = 0; k < 3; k++) { p.rect(56, 42 + k * 4, 13, 1, DARK); p.rect(74, 42 + k * 4, 5, 1, DARK); }
      p.rect(56, 55, 10, 1, INK); p.rect(74, 54, 7, 2, INK);
      p.rect(52, 38, 5, 5, MID);
      /* the card machine, held in from the right */
      if (a === "terminal") {
        p.rect(120, 34, 40, 32, DARK); p.frame(120, 34, 40, 32, INK);
        p.rect(124, 37, 32, 12, PAPER); p.frame(124, 37, 32, 12, MID);
        p.rect(126, 40, 20, 1, DARK); p.rect(126, 43, 13, 1, MID); p.rect(126, 45, 17, 1, MID);
        for (k = 0; k < 3; k++) p.rect(124 + k * 6, 53, 4, 3, PAPER);
        for (k = 0; k < 3; k++) p.rect(124 + k * 6, 58, 4, 3, MID);
        p.rect(146, 53, 8, 2, MID);
        p.rect(126, 64, 14, 5, MID); p.rect(126, 64, 14, 1, INK);
        p.rect(144, 68, 16, 8, PAPER); p.frame(144, 68, 16, 8, INK);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.bakery = bakery;
  S.terrace = terrace;
  S.bistro = bistro;
  S.bill = bill;
})(Scenes);
