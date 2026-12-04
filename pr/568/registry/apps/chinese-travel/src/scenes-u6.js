/* Chinese for travel: unit 6's scenes (sights and trouble: Yu Garden's ticket window, a pharmacy, a metro station's
   service desk, a police officer on a street corner). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js,
   160 x 96, four tones, people on the right half and the key thing between rows 24 and 72. Kept lean: the app is
   near its size budget, so these reuse the kit's pens and draw few details. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armBend = K.armBend, ellipse = K.ellipse;

  function pickOf(picks, key, first) { return picks && picks[key] ? picks[key] : first; }
  /* a counter across the foot of the picture, its top at y */
  function counter(p, y) {
    p.rect(0, y, 160, 4, PAPER); p.frame(-1, y - 1, 161, 6, INK);
    p.rect(0, y + 4, 160, 96 - y - 4, DARK); p.rect(0, 94, 160, 2, INK);
  }
  /* our passport lying open on the counter */
  function passport(p, x, y) {
    p.box(x, y, 14, 18, DARK); p.disc(x + 7, y + 7, 3, MID); p.rect(x + 3, y + 13, 8, 1, MID);
  }
  /* a hand coming in from the left edge holding something at (hx, hy) */
  function ourHand(p, hx, hy) {
    p.rect(0, hy - 2, hx - 2, 6, MID); p.frame(-1, hy - 3, hx - 1, 8, INK);
    p.box(hx - 3, hy - 3, 7, 7, PAPER);
  }

  /* ---- 6-1 Yu Garden's gate: a grey tiled roof with up-turned eaves, a round moon gate into the garden, the
     ticket window with the seller behind it. passport lays ours by the window; ticket slides the ticket out;
     in shows the garden through the moon gate, a rock and a willow, as we walk in ---- */
  var gate = {
    acts: ["passport", "ticket", "in"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the white wall and its dark tiled roof, the eaves turned up at both ends */
      p.rect(0, 14, 160, 50, PAPER); p.dither(0, 14, 160, 50, MID, 6);
      p.rect(0, 8, 160, 6, DARK); p.rect(0, 13, 160, 1, INK);
      for (k = 0; k < 160; k += 4) p.rect(k, 8, 1, 5, INK);
      p.line(0, 8, 6, 2, INK); p.line(159, 8, 153, 2, INK); p.rect(6, 2, 148, 1, INK);
      p.rect(6, 3, 148, 5, MID);
      /* the moon gate on the left, a stone rim round it; through it a rock and a willow of the garden, dim from
         out here and bright once we walk in */
      var lit = a === "in";
      p.disc(36, 42, 21, INK); p.disc(36, 42, 20, MID); p.disc(36, 42, 17, INK); p.disc(36, 42, 16, PAPER);
      if (!lit) p.dither(19, 25, 34, 36, DARK, 2);
      p.rect(20, 52, 32, 8, MID);
      p.disc(30, 46, 7, INK); p.disc(30, 46, 6, lit ? MID : DARK); p.dot(28, 44, PAPER); p.dot(32, 48, PAPER); p.dot(31, 43, INK);
      p.rect(44, 28, 2, 24, INK);
      for (k = 0; k < 4; k++) p.line(45, 29, 38 + k * 4, 42 + (k % 2) * 3 + (lit ? Math.round(Math.sin(t / 400 + k)) : 0), DARK);
      p.rect(14, 60, 46, 4, MID);
      /* the ticket window: a frame, the glass, the seller, a slot at the bottom */
      p.box(96, 18, 64, 44, MID); p.rect(100, 22, 56, 36, PAPER); p.dither(100, 22, 56, 36, MID, 3);
      person(p, x, 38, { hair: "short", shirt: DARK }, t, s.talk);
      p.frame(100, 22, 56, 36, INK);
      p.rect(104, 20, 20, 1, INK);
      counter(p, 62);
      p.rect(110, 58, 36, 4, INK);
      if (a === "passport") { ourHand(p, 78, 54); passport(p, 76, 44); }
      else if (a === "ticket") {
        /* the ticket slides out of the slot: a strip with a garden roof stamped on it */
        var out = Math.min(14, Math.floor(t / 60) % 40);
        p.box(116 - out, 54, 26, 10, PAPER); p.line(119 - out, 60, 123 - out, 57, DARK); p.line(123 - out, 57, 127 - out, 60, DARK);
        p.digits("40", 130 - out, 57, INK);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-2 a pharmacy: a lit cross on the wall, shelves of boxes, the pharmacist in a white coat at the counter.
     pills puts a box of medicine and a strip of pills on the counter (a hot water flask joins it, the cliche, when
     she says to drink hot water); bag puts them in a small paper bag ---- */
  var pharmacy = {
    acts: ["pills", "bag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, j, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 62, MID); p.dither(0, 0, 160, 62, PAPER, 4);
      /* the cross sign, blinking slowly like the real ones */
      var lit = Math.floor(t / 700) % 2 === 0;
      p.rect(10, 6, 24, 24, INK); p.rect(19, 9, 6, 18, lit ? PAPER : DARK); p.rect(13, 15, 18, 6, lit ? PAPER : DARK);
      /* the shelves of boxes behind */
      for (j = 0; j < 3; j++) {
        p.rect(40, 18 + j * 14, 66, 2, DARK);
        for (k = 0; k < 7; k++) p.box(42 + k * 9, 9 + j * 14, 7, 9, (k + j) % 3 ? PAPER : DARK);
      }
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: PAPER }, t, s.talk);
      p.rect(x - 2, 58, 1, 38, INK);
      counter(p, 62);
      if (a === "pills") {
        p.box(54, 46, 20, 16, PAPER); p.rect(58, 50, 12, 2, DARK); p.rect(62, 54, 4, 6, MID); p.rect(60, 56, 8, 2, MID);
        p.box(78, 54, 18, 8, MID); for (k = 0; k < 3; k++) p.disc(82 + k * 5, 58, 1, PAPER);
        restArm(p, x - 20, 61);
      } else if (a === "bag") {
        p.box(60, 40, 22, 22, PAPER); p.rect(60, 40, 22, 3, MID); p.line(64, 40, 64, 36, INK); p.line(78, 40, 78, 36, INK);
        p.rect(64, 36, 15, 1, INK); p.rect(69, 48, 4, 8, MID); p.rect(67, 50, 8, 4, MID);
        armBend(p, x - 14, 58, 104, 54, 86, 50, PAPER);
      } else restArm(p, x - 20, 61);
      restArm(p, x + 6, 61);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-3 a metro station's service desk: the line 2 sign, the desk's window, the staff in a cap. search turns
     the shelf of lost things behind her into a lit tray; phone lays a phone the colour we said on the desk; sign
     lays the form and a pen ---- */
  var lostdesk = {
    acts: ["search", "phone", "sign"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 128, k;
      var col = pickOf(picks, "color", "black");
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 62, MID);
      for (k = 0; k < 8; k++) p.rect(k * 20, 0, 1, 62, DARK);
      /* the line sign: a round badge with the 2, an arrow */
      p.rect(0, 4, 160, 12, INK);
      p.disc(14, 10, 5, PAPER); p.digits("2", 13, 8, INK);
      p.rect(24, 9, 14, 2, PAPER); p.line(38, 10, 34, 6, PAPER); p.line(38, 10, 34, 14, PAPER);
      p.rect(48, 8, 40, 1, MID); p.rect(48, 12, 28, 1, MID);
      /* the shelf of lost things: bags, an umbrella, boxes */
      p.box(40, 22, 54, 34, a === "search" ? PAPER : DARK);
      p.rect(40, 38, 54, 2, INK);
      p.box(44, 28, 10, 10, MID); p.box(58, 30, 14, 8, MID); p.line(80, 24, 86, 37, INK); p.box(46, 44, 18, 10, MID);
      p.box(70, 46, 8, 8, a === "search" ? MID : PAPER); p.box(80, 42, 10, 12, MID);
      if (a === "search") p.frame(68, 44, 12, 12, Math.floor(t / 250) % 2 ? INK : PAPER);
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: DARK }, t, s.talk);
      p.rect(x - 4, 56, 2, 4, PAPER); p.rect(x + 3, 56, 2, 4, PAPER);
      counter(p, 62);
      if (a === "phone") {
        p.box(70, 42, 14, 20, col === "white" ? PAPER : INK); p.rect(72, 45, 10, 13, MID); p.rect(75, 59, 4, 1, col === "white" ? MID : DARK);
        armBend(p, x - 14, 58, 104, 54, 86, 52, DARK);
      } else if (a === "sign") {
        p.box(56, 48, 26, 14, PAPER); for (k = 0; k < 3; k++) p.rect(59, 51 + k * 3, 16 - k * 4, 1, MID);
        p.line(64, 60, 70, 57, INK);
        ourHand(p, 72, 60); p.line(72, 56, 84, 44, INK);
        restArm(p, x - 20, 61);
      } else restArm(p, x - 20, 61);
      restArm(p, x + 6, 61);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-4 a street corner: tall buildings, a crossing with its stripes, the officer in a cap. point raises his
     arm up the street, the way to go; map holds a map out to us, our spot and the hotel blinking on it ---- */
  var police = {
    acts: ["point", "map"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, k, wy;
      p.rect(0, 0, 160, 96, PAPER);
      /* the buildings: dark blocks with lit windows */
      for (k = 0; k < 4; k++) {
        var bx = k * 26, bh = 40 + (k % 2) * 14;
        p.rect(bx, 64 - bh, 24, bh, k % 2 ? DARK : MID); p.frame(bx, 64 - bh, 24, bh, INK);
        for (wy = 68 - bh; wy < 60; wy += 6) { p.rect(bx + 4, wy, 4, 3, PAPER); p.rect(bx + 14, wy, 4, 3, (wy + k) % 4 ? PAPER : INK); }
      }
      /* the road and the zebra crossing */
      p.rect(0, 64, 160, 32, DARK); p.rect(0, 64, 160, 1, INK);
      for (k = 0; k < 6; k++) p.rect(8 + k * 14, 74, 8, 18, MID);
      person(p, x, 36, { hair: "cap", cap: INK, shirt: DARK }, t, s.talk);
      p.rect(x - 4, 23, 8, 3, PAPER); p.rect(x - 3, 58, 7, 6, MID); p.frame(x - 3, 58, 7, 6, INK);
      if (a === "point") {
        armBend(p, x - 14, 58, 100, 44, 84, 30, DARK);
        p.line(70, 24, 78, 30, INK); p.line(70, 24, 72, 32, INK);
      } else if (a === "map") {
        var on = Math.floor(t / 300) % 2;
        p.box(60, 32, 46, 32, PAPER);
        p.rect(64, 46, 38, 2, MID); p.rect(80, 34, 2, 28, MID); p.rect(64, 56, 38, 1, MID); p.rect(94, 34, 1, 28, MID);
        p.disc(70, 52, 2, on ? INK : DARK); p.disc(94, 40, 2, on ? DARK : INK); p.rect(93, 35, 3, 2, INK);
        armBend(p, x - 14, 58, 112, 60, 104, 54, DARK);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.gate = gate;
  S.pharmacy = pharmacy;
  S.lostdesk = lostdesk;
  S.police = police;
})(Scenes);
