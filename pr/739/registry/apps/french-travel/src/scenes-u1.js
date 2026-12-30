/* French for travel: unit 1's scenes (the border booth at the airport, a station ticket desk and the back seat of a
   taxi). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones, people on the right
   half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armBend = K.armBend, armTo = K.armTo;

  /* a passport lying open on the counter: a dark spine, a pale cover, a round emblem and a barcode */
  function passport(p, x, y) {
    var k;
    p.rect(x, y, 31, 18, PAPER); p.frame(x, y, 31, 18, INK);
    p.rect(x + 1, y + 1, 6, 16, DARK);
    p.disc(x + 18, y + 8, 5, INK); p.disc(x + 18, y + 8, 4, PAPER); p.disc(x + 18, y + 8, 2, MID);
    p.rect(x + 25, y + 3, 4, 1, MID); p.rect(x + 25, y + 6, 4, 1, MID); p.rect(x + 25, y + 9, 4, 1, MID);
    for (k = 0; k < 4; k++) p.rect(x + 9 + k * 2, y + 14, 1, 3, k % 2 ? INK : MID);
  }

  /* the border stamp: a wooden knob, its neck and the inked head, its face at `base` */
  function stamp(p, x, base) {
    p.rect(x - 10, base - 15, 21, 5, INK);
    p.rect(x - 7, base - 14, 15, 1, MID);
    p.rect(x - 10, base - 10, 21, 1, DARK);
    p.rect(x - 5, base - 10, 11, 7, DARK); p.frame(x - 5, base - 10, 11, 7, INK);
    p.rect(x - 10, base - 4, 21, 6, MID); p.frame(x - 10, base - 4, 21, 6, INK);
    p.rect(x - 6, base, 13, 1, INK);
  }

  /* ---- 1-1 the border booth: the queue's rope, the glass, the officer, and the stamp coming down ---- */
  var airport = {
    acts: ["stamp"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 126, k, down;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 60, MID, 4);
      /* the hall's ceiling, its lights, and a notice on the left wall */
      p.rect(0, 0, 160, 8, DARK); p.rect(0, 8, 160, 1, INK);
      p.rect(14, 3, 16, 2, PAPER); p.rect(58, 3, 16, 2, MID); p.rect(112, 3, 16, 2, PAPER);
      p.box(10, 14, 26, 18, PAPER);
      p.rect(12, 16, 22, 2, DARK); p.rect(12, 20, 16, 1, MID); p.rect(12, 23, 20, 1, MID);
      p.rect(12, 27, 12, 1, MID); p.disc(31, 28, 2, MID);
      /* the queue's posts and their sagging rope, behind us */
      p.rect(4, 36, 2, 22, INK); p.rect(32, 36, 2, 22, INK);
      p.rect(2, 56, 6, 2, MID); p.rect(30, 56, 6, 2, MID);
      p.line(6, 38, 19, 43, MID); p.line(19, 43, 32, 38, MID);
      /* the booth: a dark header and the officer in its glass */
      p.rect(94, 10, 66, 72, MID); p.dither(94, 10, 66, 72, PAPER, 4);
      p.frame(93, 9, 68, 74, INK);
      p.rect(98, 13, 58, 9, INK);
      p.rect(101, 15, 24, 2, MID); p.rect(101, 19, 14, 1, MID);
      p.dot(150, 17, Math.floor(t / 700) % 2 ? PAPER : MID);
      person(p, x, 36, { hair: "cap", cap: INK, shirt: DARK }, t, s.talk);
      p.rect(x - 6, 53, 13, 2, PAPER);
      p.rect(x - 14, 55, 9, 2, PAPER); p.rect(x + 6, 55, 9, 2, PAPER);
      p.rect(x - 2, 56, 5, 4, MID);
      /* the glass, its shine and the speaking grille */
      p.frame(99, 22, 56, 38, INK);
      p.rect(100, 23, 54, 1, PAPER);
      p.line(102, 58, 111, 28, PAPER); p.line(105, 58, 114, 28, MID);
      p.line(150, 56, 154, 42, PAPER);
      p.rect(103, 53, 17, 4, DARK);
      for (k = 0; k < 4; k++) p.rect(105 + k * 4, 54, 2, 1, MID);
      /* the counter, its pale top and dark front */
      p.rect(0, 60, 160, 4, PAPER); p.frame(-1, 59, 161, 6, INK);
      p.rect(0, 64, 160, 32, DARK);
      p.dither(0, 64, 160, 5, MID, 4);
      for (k = 0; k < 9; k++) p.rect(8 + k * 18, 68, 1, 26, MID);
      /* our passport, and the stamp's descent on it */
      passport(p, 40, 42);
      if (a === "stamp") {
        down = Math.floor(t / 460) % 2 === 0;
        stamp(p, 56, down ? 42 : 22);
        if (down) {
          p.disc(51, 45, 3, INK); p.disc(51, 45, 2, MID);
          p.line(69, 39, 73, 34, INK); p.line(73, 41, 78, 37, INK);
        }
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-2 the ticket counter: the line map, the clerk behind the counter, a travel card held up ---- */
  var ticketdesk = {
    acts: ["card"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 134, k, hy;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      p.rect(0, 0, 160, 5, DARK); p.rect(0, 5, 160, 1, INK);
      /* the line map: a dark board with two lines and their stations */
      p.rect(6, 12, 80, 38, INK); p.frame(5, 11, 82, 40, DARK);
      p.rect(8, 14, 76, 4, DARK); p.rect(10, 15, 22, 2, MID);
      p.rect(12, 24, 68, 1, PAPER);
      for (k = 0; k < 6; k++) p.rect(14 + k * 12, 23, 2, 3, PAPER);
      p.line(12, 44, 80, 32, MID);
      for (k = 0; k < 5; k++) p.rect(15 + k * 15, 42 - k * 3, 2, 2, MID);
      p.disc(50, 24, 4, PAPER); p.disc(50, 24, 2, INK);
      p.disc(56, 36, 3, PAPER); p.dot(56, 36, MID);
      /* the station clock */
      p.disc(104, 24, 11, INK); p.disc(104, 24, 9, PAPER);
      p.line(104, 24, 104, 18, INK); p.line(104, 24, 109, 26, INK);
      p.dot(104, 24, DARK);
      p.rect(96, 13, 2, 1, MID); p.rect(110, 13, 2, 1, MID); p.rect(96, 34, 2, 1, MID); p.rect(110, 34, 2, 1, MID);
      /* the clerk in a dark waistcoat */
      person(p, x, 30, { hair: "long", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(x - 6, 47, 13, 2, PAPER);
      p.rect(x - 1, 49, 3, 9, MID);
      p.rect(x - 8, 58, 5, 3, PAPER);
      /* the counter, the ticket printer and a ticket already printed */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 8; k++) p.rect(4 + k * 20, 70, 17, 24, k % 2 ? MID : DARK);
      p.rect(60, 44, 24, 19, DARK); p.frame(59, 43, 26, 21, INK);
      p.rect(62, 46, 20, 8, PAPER); p.rect(64, 48, 12, 1, MID); p.rect(64, 50, 16, 1, MID);
      for (k = 0; k < 3; k++) p.rect(62 + k * 7, 56, 5, 3, k % 2 ? MID : PAPER);
      p.rect(62, 60, 8, 2, PAPER);
      /* the travel card, held up, bobbing a little with her talk */
      if (a === "card") {
        hy = 48 + Math.round(Math.sin((t || 0) / 480));
        p.rect(91, hy - 10, 14, 9, PAPER); p.frame(90, hy - 11, 16, 11, INK);
        p.rect(92, hy - 9, 5, 5, MID); p.disc(97, hy - 6, 2, PAPER); p.dot(97, hy - 6, INK);
        p.rect(92, hy - 3, 10, 1, DARK);
        armBend(p, 120, 54, 112, 50, 106, hy, PAPER);
        restArm(p, 138, 62);
      } else {
        restArm(p, 118, 62); restArm(p, 138, 62);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-3 the back seat of a taxi: the driver, the mirror, and Paris sliding past the windscreen ---- */
  var taxi = {
    acts: ["phone"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 138, k, hy;
      p.rect(0, 0, 160, 96, DARK);
      p.rect(0, 0, 160, 6, MID); p.rect(0, 6, 160, 1, INK);
      /* the side window beyond the driver */
      p.rect(150, 12, 10, 32, PAPER); p.frame(149, 11, 12, 34, INK);
      p.rect(150, 12, 10, 10, MID); p.rect(151, 22, 8, 1, INK);
      /* the windscreen, and the street through it */
      p.rect(0, 8, 112, 54, PAPER);
      p.dither(0, 8, 112, 10, MID, 4);
      p.rect(0, 18, 112, 1, MID);
      p.rect(0, 19, 112, 25, MID); p.dither(0, 19, 112, 25, PAPER, 4);
      for (k = 0; k < 7; k++) {
        p.box(4 + k * 16, 22, 9, 12, PAPER);
        p.rect(8 + k * 16, 22, 1, 12, DARK);
        p.rect(4 + k * 16, 27, 9, 1, DARK);
      }
      p.rect(0, 34, 112, 1, INK);
      for (k = 0; k < 12; k++) p.rect(2 + k * 9, 35, 1, 2, INK);
      p.rect(0, 37, 112, 1, MID);
      p.rect(0, 38, 30, 7, DARK);
      for (k = 0; k < 5; k++) p.rect(2 + k * 6, 38, 3, 3, k % 2 ? PAPER : MID);
      /* the pavement, the kerb and the road with its crossing */
      p.rect(0, 44, 112, 4, MID);
      p.rect(0, 48, 112, 14, DARK);
      for (k = 0; k < 6; k++) p.rect(4 + k * 18, 50, 10, 11, PAPER);
      p.rect(58, 46, 2, 4, INK); p.disc(59, 45, 2, INK);
      /* the frame, the A-pillar and the mirror */
      p.frame(0, 7, 112, 55, INK);
      p.rect(110, 7, 8, 64, INK); p.rect(111, 9, 5, 58, DARK);
      p.rect(56, 0, 2, 8, INK); p.rect(90, 0, 2, 8, INK);
      p.rect(50, 7, 52, 14, INK); p.frame(49, 6, 54, 16, INK);
      p.rect(52, 9, 48, 10, PAPER);
      p.rect(52, 15, 48, 3, MID);
      p.rect(54, 9, 18, 3, MID); p.rect(76, 10, 20, 2, MID);
      p.rect(58, 13, 12, 4, DARK); p.rect(60, 11, 8, 3, DARK);
      p.rect(61, 12, 2, 2, PAPER); p.rect(65, 12, 2, 2, PAPER);
      p.dot(60, 17, INK); p.dot(68, 17, INK);
      p.rect(58, 17, 12, 1, MID);
      p.dither(52, 16, 48, 3, MID, 4);
      /* the driver, a scarf at his collar */
      person(p, x, 24, { hair: "short", shirt: DARK }, t, s.talk);
      p.rect(x - 8, 42, 17, 3, MID); p.rect(x - 4, 45, 8, 2, MID);
      /* the dashboard, its dial and a vent */
      p.rect(0, 62, 160, 4, MID); p.rect(0, 62, 160, 1, INK);
      p.rect(0, 66, 160, 12, MID); p.rect(0, 66, 160, 1, INK);
      p.rect(0, 77, 160, 1, INK);
      p.disc(86, 70, 5, INK); p.disc(86, 70, 4, PAPER); p.line(86, 70, 89, 67, DARK);
      p.rect(64, 70, 8, 3, DARK); p.rect(70, 71, 2, 1, INK);
      p.rect(108, 67, 16, 2, DARK); p.rect(110, 70, 12, 1, MID);
      p.rect(0, 78, 160, 18, MID); p.rect(0, 78, 160, 1, INK);
      p.dither(0, 79, 160, 17, DARK, 4);
      p.rect(4, 84, 46, 1, DARK);
      /* the learner's phone comes up from the left, a pin on its map */
      if (a === "phone") {
        hy = 57 + Math.round(Math.sin((t || 0) / 420));
        armTo(p, 0, 84, 23, hy, MID, true);
        p.rect(18, 26, 20, 30, INK);
        p.rect(21, 30, 14, 20, PAPER);
        p.rect(21, 30, 14, 2, MID);
        p.rect(21, 37, 14, 1, MID); p.rect(27, 32, 1, 18, MID);
        p.line(22, 47, 26, 42, INK); p.line(26, 42, 25, 38, INK);
        p.disc(26, 36, 3, DARK); p.dot(26, 36, PAPER);
        p.rect(25, 39, 3, 1, DARK); p.rect(26, 40, 1, 2, DARK);
        p.rect(24, 52, 8, 2, MID);
        p.rect(27, 27, 2, 1, MID);
        /* the fist round the phone's foot, fingers on its edge */
        p.rect(19, hy - 4, 10, 9, PAPER); p.frame(18, hy - 5, 12, 11, INK);
        p.rect(19, hy - 3, 2, 1, DARK); p.rect(19, hy, 2, 1, DARK); p.rect(19, hy + 3, 2, 1, DARK);
      } else {
        restArm(p, 11, 80);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.airport = airport;
  S.ticketdesk = ticketdesk;
  S.taxi = taxi;
})(Scenes);
