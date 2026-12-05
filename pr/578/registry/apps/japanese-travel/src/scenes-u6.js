/* Japanese for travel: unit 6's scenes (the shrine hall, a pharmacy, a police box). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js: 160 x 96, four tones, the person on the right half and the
   thing an act brings between rows 24 and 72, clear of any forearm. No text anywhere: boards and notices
   carry lines only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armTo = K.armTo, ellipse = K.ellipse,
      coin = K.coin, counterTop = K.counterTop;

  /* the board of a shelf, with its dark edge under it */
  function board(p, x, y, w) {
    p.rect(x, y, w, 2, MID); p.rect(x, y + 2, w, 1, INK);
    p.rect(x, y, 2, 2, INK); p.rect(x + w - 2, y, 2, 2, INK);
  }

  /* a shelf of medicine: cartons in the three fills and, now and then, a bottle */
  function shelf(p, x, y, w, n, seed) {
    var step = Math.floor((w - 4) / n), k, bx, tall;
    board(p, x, y, w);
    for (k = 0; k < n; k++) {
      bx = x + 3 + k * step;
      tall = (k + seed) % 3;
      if ((k + seed) % 5 === 4) {
        p.box(bx + 1, y - 10, 5, 10, PAPER);
        p.rect(bx + 1, y - 7, 5, 3, MID);
        p.rect(bx + 2, y - 13, 3, 3, INK);
      } else {
        p.box(bx, y - 8 - tall * 2, 8, 8 + tall * 2, tall === 0 ? DARK : tall === 1 ? MID : PAPER);
        p.rect(bx + 2, y - 7 - tall * 2, 4, 1, tall === 2 ? DARK : PAPER);
      }
    }
  }

  /* a desk phone, its handset on the base, ringing: the arcs come and go every 300 ms */
  function deskPhone(p, x, base, t) {
    var k;
    p.box(x, base - 8, 20, 8, DARK);
    for (k = 0; k < 3; k++) p.rect(x + 3 + k * 5, base - 6, 3, 2, MID);
    p.rect(x + 1, base - 12, 18, 4, INK);
    p.rect(x + 3, base - 12, 4, 2, DARK); p.rect(x + 13, base - 12, 4, 2, DARK);
    p.line(x + 20, base - 5, x + 24, base - 3, INK);
    p.line(x + 20, base - 8, x + 23, base - 10, INK);
    if (Math.floor(t / 300) % 2) return;
    for (k = 0; k < 3; k++) {
      p.line(x + 24, base - 12 + k * 3, x + 28, base - 14 + k * 3, k === 1 ? MID : INK);
      p.line(x - 4, base - 12 + k * 3, x - 8, base - 14 + k * 3, k === 1 ? MID : INK);
    }
  }

  /* a form on the desk: a paper sheet, its ruled lines and a tick */
  function formSheet(p, x, base) {
    p.rect(x, base - 16, 27, 16, PAPER); p.frame(x, base - 16, 27, 16, INK);
    p.rect(x + 3, base - 13, 12, 2, DARK);
    p.rect(x + 3, base - 9, 21, 1, MID);
    p.rect(x + 3, base - 6, 17, 1, MID);
    p.rect(x + 3, base - 3, 20, 1, MID);
    p.rect(x + 20, base - 8, 3, 1, INK); p.rect(x + 22, base - 10, 1, 3, INK);
  }

  /* ---- 6-1 the shrine hall: the offering box, the bell and its thick rope, the roof edge, the worker
     in white; coin drops the offering onto the slats, phone holds out a phone, its screen a frame ---- */
  var hall = {
    acts: ["coin", "phone"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132, k, j;
      p.rect(0, 0, 160, 96, PAPER);
      /* the roof edge: dark tiles over the hall's white wall */
      p.rect(0, 0, 160, 9, DARK);
      for (k = 0; k < 8; k++) p.rect(k * 20 + 2, 2, 14, 2, MID);
      p.rect(0, 9, 160, 2, INK);
      for (k = 0; k < 13; k++) p.rect(5 + k * 12, 11, 3, 3, MID);
      p.dither(0, 14, 160, 3, MID, 4);
      /* the stone floor */
      p.rect(0, 82, 160, 14, MID); p.dither(0, 82, 160, 14, DARK, 4);
      p.rect(0, 82, 160, 1, INK); p.rect(0, 95, 160, 1, INK);
      /* the offering box: a slatted top and a slatted front */
      p.rect(14, 52, 44, 6, MID); p.frame(13, 51, 46, 8, INK);
      for (k = 0; k < 6; k++) p.rect(16 + k * 7, 53, 3, 4, DARK);
      p.rect(14, 58, 44, 24, DARK); p.frame(13, 57, 46, 26, INK);
      for (j = 0; j < 4; j++) p.rect(15, 60 + j * 5, 42, 2, MID);
      p.rect(15, 79, 42, 2, MID);
      /* the bell and its thick rope, hung under the eave */
      p.rect(93, 11, 4, 3, INK);
      ellipse(p, 95, 20, 8, 7, INK); ellipse(p, 95, 19, 7, 6, DARK);
      p.rect(92, 23, 7, 2, MID); p.rect(94, 26, 2, 3, INK);
      p.rect(91, 28, 8, 24, DARK); p.frame(90, 28, 10, 24, INK);
      for (k = 0; k < 6; k++) p.rect(91 + (k % 2) * 4, 30 + k * 4, 3, 1, MID);   /* the twist */
      p.rect(91, 33, 8, 2, PAPER); p.rect(91, 42, 8, 2, PAPER);                  /* its paper ties */
      p.rect(90, 50, 10, 5, MID); p.frame(89, 49, 12, 7, INK);
      /* the worker in white: a dark sash, pale trousers with their pleats */
      person(p, x, 36, { hair: "short", shirt: PAPER }, t, s.talk);
      p.rect(x - 15, 74, 31, 2, DARK);
      for (k = 0; k < 6; k++) p.rect(x - 12 + k * 5, 77, 1, 19, MID);
      if (a === "coin") {
        /* the coin drops for 400 ms, then the offerings lie on the slats */
        if (t < 400) coin(p, 36, 34 + Math.round(t * 0.05), 4);
        else { coin(p, 30, 54, 4); coin(p, 41, 53, 4); }
      } else if (a === "phone") {
        /* a phone held out from the near side, its screen a little frame */
        armTo(p, 58, 95, 70, 62, MID, true);           /* the forearm from below the picture */
        p.rect(64, 26, 23, 34, DARK); p.frame(64, 26, 23, 34, INK);
        p.rect(69, 27, 12, 2, MID);                     /* the earpiece */
        p.rect(67, 31, 17, 20, PAPER);
        p.frame(69, 33, 13, 16, MID);                   /* the little frame on its screen */
        p.rect(65, 56, 5, 2, MID);
        p.box(66, 54, 11, 10, PAPER); p.rect(68, 56, 6, 1, MID); p.rect(68, 58, 3, 1, MID);
      }
      armTo(p, x - 14, 56, x - 16, 78, PAPER);
      armTo(p, x + 14, 56, x + 19, 78, PAPER);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-2 a pharmacy counter: shelves of medicine, the cross sign over it, the pharmacist in a
     white coat; box sets the medicine box on the counter ---- */
  var pharmacy = {
    acts: ["box"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, y = 66, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 12, MID, 4);
      shelf(p, 2, 26, 74, 5, 0);
      shelf(p, 2, 42, 74, 5, 2);
      shelf(p, 2, 58, 54, 4, 1);
      /* the chemist's cross, hung over the counter on a cord */
      p.line(96, 10, 96, 16, INK);
      p.box(84, 16, 26, 20, PAPER);
      p.rect(92, 19, 5, 14, DARK);
      p.rect(87, 23, 15, 5, DARK);
      p.rect(93, 24, 3, 3, MID);
      person(p, x, 36, { hair: "short", shirt: PAPER }, t, s.talk);
      p.rect(x - 4, 56, 9, 2, DARK);                    /* the collar under the coat */
      p.rect(x + 4, 59, 6, 3, DARK);                    /* the badge */
      p.rect(x, 58, 1, 8, MID);                         /* the coat's front edge */
      counterTop(p, y);
      if (a === "box") {
        /* the medicine: a paper carton with its dark band and a small cross */
        p.box(86, 50, 20, 16, PAPER);
        p.rect(86, 57, 20, 4, DARK);
        p.rect(88, 53, 6, 2, MID);
        p.rect(98, 61, 1, 5, DARK); p.rect(96, 63, 5, 1, DARK);
      }
      restArm(p, x - 20, y); restArm(p, x + 4, y);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-3 a police box: the little building with the red lamp over its door on the left, the desk
     inside, the officer in a cap; phone has the desk phone ring, form the form sheet on the desk ---- */
  var koban = {
    acts: ["phone", "form"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the building's roof: dark tiles over the box */
      p.rect(0, 0, 160, 10, DARK);
      for (k = 0; k < 16; k++) p.rect(k * 10 + 1, 2, 6, 2, MID);
      p.rect(0, 10, 160, 2, INK);
      p.dither(0, 12, 160, 3, MID, 4);
      /* the street side: a light wall, the sliding door, the red lamp over it */
      p.rect(0, 15, 54, 67, PAPER);
      p.dither(0, 72, 54, 10, MID, 4);                 /* the shadow at the wall's foot */
      p.rect(52, 15, 2, 69, INK);                      /* the building's corner: inside is to the right */
      p.rect(14, 32, 32, 48, INK);
      p.rect(16, 34, 28, 46, DARK);
      p.rect(16, 44, 9, 36, MID);                      /* one sliding panel, half across */
      p.rect(18, 47, 5, 11, PAPER); p.frame(18, 47, 5, 11, MID);
      p.rect(12, 80, 36, 4, MID); p.frame(11, 79, 38, 6, INK);
      /* the red lamp over the door: dark glass, its bracket, its ribs and its light on the wall */
      p.dither(20, 17, 22, 18, MID, 4);
      p.rect(28, 16, 4, 3, INK);
      p.rect(26, 19, 9, 2, INK);
      ellipse(p, 30, 25, 9, 7, INK); ellipse(p, 30, 24, 8, 6, DARK);
      p.rect(25, 22, 2, 4, MID); p.rect(33, 22, 2, 4, MID);
      p.rect(28, 32, 4, 2, INK);
      /* the office inside: its wall, the notice board */
      p.rect(54, 15, 106, 55, PAPER);
      p.dither(56, 17, 102, 40, MID, 4);
      p.box(60, 19, 26, 17, PAPER);
      p.rect(63, 22, 8, 2, DARK);
      p.rect(63, 26, 18, 1, MID); p.rect(63, 29, 15, 1, MID); p.rect(63, 32, 17, 1, MID);
      /* the officer in the dark uniform, behind the desk */
      person(p, x, 36, { hair: "cap", cap: INK, shirt: DARK }, t, s.talk);
      p.rect(x - 7, 57, 15, 2, PAPER);                  /* the collar */
      p.rect(x - 1, 59, 2, 8, MID);                     /* the tie */
      p.rect(x - 12, 62, 7, 3, PAPER); p.rect(x - 12, 62, 7, 1, INK);   /* the badge */
      /* the desk in front, its top and its light wooden front */
      p.rect(55, 70, 105, 4, PAPER); p.frame(54, 69, 107, 6, INK);
      p.rect(55, 74, 105, 22, MID);
      for (k = 0; k < 6; k++) p.rect(64 + k * 16, 74, 1, 22, DARK);
      p.dither(56, 74, 103, 3, DARK, 4);
      if (a === "phone") deskPhone(p, 78, 70, t);
      else if (a === "form") formSheet(p, 78, 70);
      restArm(p, x - 20, 70); restArm(p, x + 4, 70);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.hall = hall;
  S.pharmacy = pharmacy;
  S.koban = koban;
})(Scenes);
