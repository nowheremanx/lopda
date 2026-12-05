/* French for travel: unit 4's scenes (a metro platform under its tiled vault, a square's arcade and trees, and a
   train platform with its board, ticket machine and double-decker). MIT License. ES5. Adds to Scenes with the pens
   of src/scenes.js, 160 x 96, four tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend;

  /* the tiled vault of a metro station: pale courses under a curved, shadowed crown */
  function vault(p) {
    var x, h, k;
    p.rect(0, 0, 160, 44, PAPER);
    for (x = 0; x < 160; x++) {
      h = 2 + Math.round(12 * Math.pow((x - 80) / 80, 2));
      p.rect(x, 0, 1, h, MID);
      p.dot(x, h, INK);
    }
    for (k = 0; k < 5; k++) p.rect(0, 16 + k * 6, 160, 1, MID);
    for (k = 0; k < 26; k++) p.rect(2 + k * 6, 13, 1, 31, MID);
    p.rect(0, 38, 160, 4, DARK); p.rect(0, 38, 160, 1, PAPER);
  }

  /* a poster in a frame: a pale sheet with an abstract sun and two bands */
  function poster(p, x, y, w, h) {
    p.frame(x - 2, y - 2, w + 4, h + 4, INK);
    p.rect(x, y, w, h, PAPER);
    p.disc(x + w - 8, y + 8, 5, MID); p.disc(x + w - 8, y + 8, 3, PAPER);
    p.rect(x, y + h - 12, w, 4, MID);
    p.rect(x, y + h - 8, w, 3, DARK);
    p.rect(x + 3, y + h - 12, 8, 2, PAPER);
  }

  /* a little bin on the platform: a dark drum with a pale rim */
  function bin(p, x, base) {
    ellipse(p, x + 6, base - 16, 6, 2, INK);
    p.rect(x, base - 16, 13, 14, DARK); p.frame(x - 1, base - 17, 15, 16, INK);
    p.rect(x + 1, base - 13, 11, 1, MID); p.rect(x + 1, base - 8, 11, 1, MID);
    p.rect(x + 4, base - 4, 5, 2, INK);
  }

  /* ---- 4-1 the metro platform: the tunnel, the line sign, the track edge and the agent on duty ---- */
  var metro = {
    acts: [], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, x = 136, k;
      p.rect(0, 0, 160, 96, PAPER);
      vault(p);
      /* the tunnel mouth at the left, with a lamp deep inside */
      p.disc(10, 28, 11, MID); p.rect(0, 28, 22, 30, MID);
      p.disc(10, 28, 9, INK); p.rect(1, 28, 19, 30, INK);
      p.dither(2, 30, 17, 28, DARK, 4);
      p.dot(8, 36, Math.floor((t || 0) / 620) % 2 ? PAPER : MID);
      /* a poster and the hanging line sign */
      poster(p, 30, 12, 24, 24);
      p.rect(76, 0, 2, 8, INK); p.rect(98, 0, 2, 8, INK);
      p.rect(68, 8, 50, 18, INK); p.frame(67, 7, 52, 20, DARK);
      p.rect(71, 10, 44, 2, MID);
      p.disc(76, 18, 4, PAPER); p.disc(76, 18, 3, MID);
      p.rect(84, 17, 28, 1, PAPER);
      for (k = 0; k < 4; k++) p.rect(86 + k * 7, 16, 1, 3, PAPER);
      p.rect(71, 22, 20, 1, MID);
      p.dot(112, 12, Math.floor((t || 0) / 700) % 2 ? PAPER : MID);
      /* the track, its rails, and the platform's pale edge */
      p.rect(0, 44, 160, 14, INK);
      p.rect(0, 48, 160, 1, MID); p.rect(0, 53, 160, 1, MID);
      for (k = 0; k < 20; k++) p.rect(2 + k * 8, 50, 4, 1, DARK);
      p.rect(0, 57, 160, 1, INK);
      p.rect(0, 58, 160, 4, PAPER);
      for (k = 0; k < 10; k++) p.rect(3 + k * 16, 59, 9, 2, INK);
      /* the platform floor */
      p.rect(0, 62, 160, 34, MID); p.dither(0, 62, 160, 34, DARK, 4);
      p.rect(0, 62, 160, 1, INK);
      for (k = 0; k < 7; k++) p.rect(4 + k * 24, 66, 20, 1, PAPER);
      bin(p, 22, 78);
      /* the agent, his paddle up to hold the platform */
      person(p, x, 30, { hair: "cap", cap: INK, shirt: MID, apron: DARK }, t, s.talk);
      p.rect(x - 6, 47, 13, 2, PAPER);
      p.rect(x - 2, 49, 5, 6, MID);
      p.rect(x - 12, 54, 7, 4, PAPER); p.dot(x - 9, 55, INK);
      armBend(p, 122, 52, 114, 48, 108, 49, MID);
      p.rect(108, 48, 3, 9, INK);
      p.disc(102, 46, 7, INK); p.disc(102, 46, 6, PAPER); p.disc(102, 46, 3, MID);
      restArm(p, 146, 76);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 4-2 the square's corner: an arcade of arches, a row of trees, and a passer-by pointing the way ---- */
  var street = {
    acts: ["point"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 18, MID, 4);
      p.rect(0, 16, 160, 1, MID);
      /* the arcade: a stone front, its cornice, three arches and their columns */
      p.rect(52, 16, 108, 54, MID); p.dither(52, 16, 108, 54, PAPER, 4);
      p.rect(52, 15, 108, 4, DARK); p.rect(52, 19, 108, 1, INK);
      for (k = 0; k < 4; k++) p.rect(56, 23 + k * 4, 100, 1, MID);
      [72, 104, 136].forEach(function (acx) {
        p.disc(acx, 42, 17, PAPER); p.rect(acx - 17, 42, 35, 28, PAPER);
        p.disc(acx, 42, 15, INK); p.rect(acx - 15, 42, 31, 28, INK);
        p.disc(acx, 42, 13, DARK); p.rect(acx - 13, 42, 27, 28, DARK);
        p.dither(acx - 13, 42, 27, 28, INK, 4);
        /* the joints of the arch stones, and the keystone */
        [0, 1, 2, 3, 4].forEach(function (j) {
          var ang = Math.PI + (j + 1) * Math.PI / 6;
          p.line(Math.round(acx + 13 * Math.cos(ang)), Math.round(42 + 13 * Math.sin(ang)),
                 Math.round(acx + 16 * Math.cos(ang)), Math.round(42 + 16 * Math.sin(ang)), INK);
        });
        p.rect(acx - 2, 25, 5, 5, PAPER); p.frame(acx - 2, 25, 5, 5, INK);
      });
      [85, 117, 149].forEach(function (colx) {
        p.rect(colx, 38, 7, 32, MID); p.frame(colx, 38, 7, 32, INK);
        p.rect(colx - 1, 36, 9, 3, MID); p.rect(colx - 1, 36, 9, 1, INK);
        p.rect(colx + 2, 41, 1, 26, DARK);
      });
      for (k = 0; k < 3; k++) { p.rect(64 + k * 32, 22, 16, 9, DARK); p.rect(65 + k * 32, 23, 14, 7, MID); }
      /* the trees along the left of the square */
      [[16, 44], [40, 34]].forEach(function (tr, i) {
        var tx = tr[0], top = tr[1];
        p.rect(tx - 1, 46, 3, 28, INK);
        p.line(tx, 52, tx - 9, 40, INK); p.line(tx, 50, tx + 8, 34, INK);
        p.disc(tx - 10, top + 8, 9 + i, DARK);
        p.disc(tx + 8, top + 4, 9, DARK);
        p.disc(tx - 2, top - 2, 10, DARK);
        p.disc(tx - 9, top + 4, 7, MID);
        p.disc(tx + 7, top + 1, 7, MID);
        p.disc(tx - 1, top - 4, 6, MID);
        p.dither(tx - 12, top + 2, 22, 8, PAPER, 4);
        p.rect(tx - 7, 72, 15, 3, INK); p.rect(tx - 5, 72, 11, 3, DARK);
      });
      /* the pavement */
      p.rect(0, 70, 160, 26, MID); p.rect(0, 70, 160, 1, INK);
      p.dither(0, 71, 160, 25, PAPER, 4);
      for (k = 0; k < 6; k++) p.rect(4 + k * 28, 78, 18, 1, DARK);
      p.rect(0, 88, 160, 1, DARK);
      /* the passer-by in a flat cap and a moustache */
      person(p, x, 34, { hair: "short", shirt: MID }, t, s.talk);
      ellipse(p, x - 1, 21, 10, 4, DARK);
      p.rect(x - 13, 23, 23, 2, DARK); p.rect(x - 13, 25, 23, 1, INK);
      p.rect(x - 8, 22, 16, 1, MID);
      p.line(x - 6, 38, x - 1, 37, INK); p.line(x + 6, 38, x + 1, 37, INK);
      p.rect(x - 7, 51, 15, 2, PAPER);
      if (a === "point") {
        armBend(p, 118, 54, 104, 48, 94, 46, MID);
        p.rect(84, 44, 7, 2, PAPER); p.rect(84, 43, 7, 1, INK); p.rect(84, 46, 7, 1, INK);
        p.rect(88, 42, 4, 1, PAPER); p.rect(92, 47, 2, 1, PAPER);
        restArm(p, 146, 76);
      } else {
        restArm(p, 112, 76); restArm(p, 146, 76);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 4-3 the train platform: the ticket machine, the board, the double-decker and the station agent ---- */
  var station = {
    acts: [], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, x = 138, k, r;
      p.rect(0, 0, 160, 96, PAPER);
      /* the shed's roof: pale glass under dark girders */
      p.dither(0, 0, 160, 8, MID, 4);
      p.rect(0, 8, 160, 2, INK);
      for (k = 0; k < 5; k++) { p.line(k * 40, 0, 10 + k * 40, 8, DARK); p.line(k * 40 + 10, 0, k * 40, 8, DARK); }
      /* the departures board, its three lines and their status lights */
      p.rect(62, 4, 2, 5, INK); p.rect(94, 4, 2, 5, INK);
      p.rect(46, 9, 64, 15, INK); p.frame(45, 8, 66, 17, DARK);
      for (r = 0; r < 3; r++) {
        p.rect(48, 11 + r * 4, 22, 1, MID);
        p.rect(74, 11 + r * 4, 11, 1, MID);
        p.rect(90, 11 + r * 4, 8, 1, PAPER);
        p.rect(102, 10 + r * 4, 2, 2, Math.floor((t || 0) / 500 + r) % 2 ? PAPER : DARK);
      }
      /* the double-decker far back: two rows of windows, a door and its livery band */
      p.rect(20, 26, 140, 30, DARK);
      p.rect(20, 26, 140, 2, MID); p.rect(20, 28, 140, 1, INK);
      for (k = 0; k < 9; k++) {
        p.rect(26 + k * 15, 31, 10, 5, PAPER); p.frame(25 + k * 15, 30, 12, 7, MID);
        if (k === 1 || k === 5 || k === 7) { p.disc(30 + k * 15, 34, 2, INK); p.rect(27 + k * 15, 35, 7, 1, MID); }
      }
      p.rect(20, 37, 140, 3, MID); p.rect(20, 37, 140, 1, INK);
      for (k = 0; k < 9; k++) {
        p.rect(26 + k * 15, 43, 10, 7, PAPER); p.frame(25 + k * 15, 42, 12, 9, MID);
        p.rect(30 + k * 15, 45, 4, 4, MID);
      }
      p.rect(20, 50, 140, 2, INK);
      p.rect(20, 52, 140, 4, MID); p.rect(20, 52, 140, 1, DARK);
      /* the door, with its two windows */
      p.rect(72, 30, 20, 22, MID); p.frame(71, 29, 22, 24, INK);
      p.rect(75, 32, 6, 5, PAPER); p.rect(83, 32, 6, 5, PAPER);
      p.rect(74, 42, 16, 7, PAPER);
      p.rect(81, 29, 1, 23, INK);
      p.rect(70, 51, 24, 1, INK);
      for (k = 0; k < 4; k++) p.rect(24 + k * 38, 56, 6, 2, INK);
      /* the platform: its pale warning band and the paved floor */
      p.rect(0, 58, 160, 4, PAPER); p.frame(-1, 57, 162, 6, INK);
      for (k = 0; k < 11; k++) p.rect(2 + k * 15, 59, 9, 2, INK);
      p.rect(0, 62, 160, 34, MID); p.dither(0, 62, 160, 34, DARK, 4);
      for (k = 0; k < 6; k++) p.rect(4 + k * 28, 68, 20, 1, PAPER);
      /* the ticket machine on the left */
      p.rect(4, 24, 28, 54, DARK); p.frame(3, 23, 30, 56, INK);
      p.rect(6, 26, 24, 4, MID);
      p.rect(7, 32, 22, 13, PAPER); p.frame(6, 31, 24, 15, MID);
      p.rect(9, 34, 12, 1, MID); p.rect(9, 37, 16, 1, MID);
      p.line(10, 42, 16, 38, INK); p.line(16, 38, 21, 40, INK); p.dot(21, 40, INK);
      for (k = 0; k < 6; k++) p.rect(8 + (k % 3) * 7, 48 + Math.floor(k / 3) * 5, 5, 3, k % 2 ? MID : PAPER);
      p.rect(8, 60, 20, 2, INK); p.rect(10, 64, 12, 5, PAPER);
      p.rect(8, 70, 20, 2, MID);
      p.rect(7, 74, 22, 3, INK);
      /* the station agent, in a pale shirt under a dark vest */
      person(p, x, 30, { hair: "cap", cap: MID, shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(x - 6, 47, 13, 2, MID);
      p.rect(x - 2, 49, 4, 6, MID);
      p.rect(x - 11, 54, 7, 4, PAPER); p.dot(x - 8, 55, INK);
      restArm(p, 126, 74); restArm(p, 148, 74);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.metro = metro;
  S.street = street;
  S.station = station;
})(Scenes);
