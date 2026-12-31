/* Japanese for travel: unit 2's scenes (platform, kaminarimon, shinkansen). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js: 160 x 96, four tones, the cast on the right half and the key
   thing between rows 24 and 72. No text anywhere: a sign carries lines and coloured boxes only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armTo = K.armTo, armBend = K.armBend;

  /* the tiled wall of a subway station: a brick grid, a colour band with the station's marks, no letters */
  function tiledWall(p) {
    var k, j;
    p.rect(0, 0, 160, 44, PAPER);
    p.dither(0, 0, 160, 44, MID, 4);
    for (k = 0; k < 6; k++) {
      p.rect(0, k * 8, 160, 1, MID);
      for (j = 0; j < 14; j++) p.rect(3 + j * 12 + (k % 2) * 6, k * 8, 1, 8, MID);
    }
    p.rect(0, 1, 160, 9, DARK);
    for (k = 0; k < 10; k++) {
      p.rect(3 + k * 16, 4, 7, 1, PAPER);
      p.rect(3 + k * 16, 7, 4, 1, MID);
    }
  }

  /* the sign hanging over the platform: a dark board, a header, and three lines, each a boxed colour and
     its row of stops */
  function routeSign(p, x, y, w, h) {
    var k, fill = [PAPER, MID, INK];
    p.box(x, y, w, h, PAPER);
    p.rect(x + 2, y + 2, w - 4, 5, INK);
    p.rect(x + 3, y + 3, w - 26, 1, PAPER); p.rect(x + 3, y + 5, w - 36, 1, MID);
    p.rect(x + 2, y + 8, w - 4, 1, MID);
    for (k = 0; k < 3; k++) {
      p.box(x + 3, y + 11 + k * 4, 4, 4, fill[k]);
      p.rect(x + 10, y + 12 + k * 4, w - 18 - k * 4, 1, DARK);
      p.dot(x + w - 6, y + 13 + k * 4, DARK);
    }
  }

  /* the train at the platform: the body, the window band and two doors slid open on a lit car */
  function train(p) {
    var k, dx, win = [[5, 13], [19, 13], [70, 13], [118, 13], [132, 13], [146, 13]];
    p.rect(-2, 30, 164, 29, PAPER);
    p.frame(-2, 30, 164, 29, INK);
    p.rect(-2, 30, 164, 4, DARK);
    p.rect(-2, 34, 164, 2, MID);
    p.rect(0, 38, 160, 10, DARK);
    for (k = 0; k < 6; k++) {
      p.box(win[k][0], 39, win[k][1], 8, PAPER);
      p.rect(win[k][0] + 1, 40, win[k][1] - 2, 1, MID);
    }
    p.rect(0, 48, 160, 3, PAPER);
    p.rect(0, 51, 160, 4, MID);
    p.rect(0, 55, 160, 1, DARK);
    /* two doors slid open on a dark car, a rail and a lit strip inside */
    for (k = 0; k < 2; k++) {
      dx = k ? 88 : 38;
      p.rect(dx, 36, 26, 25, MID); p.frame(dx, 36, 26, 25, INK);
      p.rect(dx + 2, 38, 22, 21, DARK);
      p.rect(dx + 3, 39, 20, 2, PAPER);
      p.rect(dx + 12, 41, 1, 17, INK);
      p.rect(dx + 3, 54, 20, 4, MID);
    }
  }

  /* a huge paper lantern hung under a beam: the hook, the caps, a dark body with its ribs, and the pale
     panel the gate's name is painted on, left blank because no letters are drawn */
  function gateLantern(p, cx, top, w, h, t) {
    var k, yy, half, cy = top + Math.round(h / 2), hw = Math.round(w / 2);
    p.rect(cx - 2, top - 5, 4, 6, INK);
    p.rect(cx - hw + 3, top, w - 6, 3, INK);
    ellipse(p, cx, cy, hw, Math.round(h / 2), INK);
    ellipse(p, cx, cy, hw - 1, Math.round(h / 2) - 1, DARK);
    for (k = 1; k < 4; k++) {
      yy = top + Math.round(h * k / 4);
      half = Math.round((hw - 2) * Math.sqrt(Math.max(0, 1 - Math.pow((yy - cy) / (h / 2), 2))));
      if (half > 2) p.line(cx - half, yy, cx + half, yy, MID);
    }
    p.rect(cx - 5, top + 9, 10, h - 19, PAPER); p.frame(cx - 5, top + 9, 10, h - 19, INK);
    p.rect(cx - 3, top + 11, 6, 1, MID);
    p.rect(cx - hw + 3, cy - Math.floor(h / 4), 2, Math.floor(h / 2), PAPER);
    p.rect(cx - hw + 3, top + h - 4, w - 6, 4, INK);
  }

  /* ---- 2-1 a subway platform: the wall, the track, the edge line, the sign, the attendant ---- */
  S.platform = {
    acts: ["train"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k;
      tiledWall(p);
      /* the track pit between the wall and the platform: the ballast, the sleepers, two rails */
      p.rect(0, 44, 160, 14, DARK);
      p.dither(0, 44, 160, 14, MID, 4);
      p.rect(0, 44, 160, 1, INK);
      for (k = 0; k < 16; k++) p.rect(3 + k * 10, 46, 4, 12, MID);
      p.rect(0, 49, 160, 1, PAPER); p.rect(0, 55, 160, 1, PAPER);
      /* the train, when it is in */
      if (a === "train") train(p);
      /* the sign hangs in front of the train, so the lines and their colours always show */
      p.rect(16, 0, 2, 5, INK); p.rect(48, 0, 2, 5, INK);
      routeSign(p, 8, 4, 56, 24);
      /* the platform floor and the dotted edge line */
      p.rect(0, 58, 160, 38, PAPER);
      p.dither(0, 66, 160, 26, MID, 4);
      p.rect(0, 58, 160, 7, PAPER); p.frame(-1, 58, 161, 7, INK);
      for (k = 0; k < 40; k++) p.dot(1 + k * 4, 61, MID);
      p.rect(0, 70, 160, 1, MID);
      /* a bench against the wall on the left, so the floor is not an empty field */
      p.rect(8, 78, 38, 3, PAPER); p.frame(7, 77, 40, 5, INK);
      p.rect(8, 82, 38, 6, MID); p.frame(7, 81, 40, 7, INK);
      p.rect(11, 88, 2, 6, INK); p.rect(41, 88, 2, 6, INK);
      /* the attendant by the edge, in a cap */
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      armTo(p, x - 14, 57, x - 16, 78, PAPER);
      armTo(p, x + 14, 57, x + 22, 78, PAPER);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-2 the temple gate: the huge lantern, the crowds far back, the passer-by who points ---- */
  S.kaminarimon = {
    acts: ["point"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 136, k, j;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 50, MID, 4);
      /* the great roof: a dark mass, its tile ends and the upturned corners */
      p.rect(0, 0, 160, 11, DARK);
      for (k = 0; k < 26; k++) p.rect(2 + k * 6, 8, 3, 3, MID);
      p.rect(0, 11, 160, 4, INK);
      p.rect(0, 1, 7, 4, PAPER); p.rect(153, 1, 7, 4, PAPER);
      p.rect(0, 15, 160, 4, DARK); p.rect(0, 15, 160, 1, MID);
      /* the far street under the gate, the crowd small against it */
      p.rect(0, 50, 160, 14, MID);
      p.dither(0, 50, 160, 14, DARK, 4);
      for (k = 0; k < 16; k++) {
        j = 8 + k * 10 + (k % 2) * 3;
        p.disc(j, 51 + (k % 3), 2, DARK);
        p.rect(j - 2, 53 + (k % 3), 5, 7, DARK);
      }
      /* the near ground: flagstones running up to the gate */
      p.rect(0, 64, 160, 32, PAPER);
      p.dither(0, 76, 160, 20, MID, 4);
      p.rect(0, 64, 160, 1, INK);
      p.rect(0, 74, 160, 1, MID); p.rect(0, 86, 160, 1, MID);
      p.rect(30, 64, 1, 10, MID); p.rect(78, 64, 1, 10, MID); p.rect(126, 64, 1, 10, MID);
      p.rect(18, 75, 1, 11, MID); p.rect(60, 75, 1, 11, MID); p.rect(102, 75, 1, 11, MID); p.rect(144, 75, 1, 11, MID);
      p.rect(44, 87, 1, 9, MID); p.rect(118, 87, 1, 9, MID);
      /* the two great pillars on their stone feet */
      for (k = 0; k < 2; k++) {
        j = k ? 102 : 6;
        p.rect(j, 19, 24, 42, MID); p.frame(j, 19, 24, 42, INK);
        p.rect(j + 17, 19, 7, 42, DARK);
        p.rect(j + 4, 20, 2, 41, PAPER);
        p.rect(j - 3, 60, 30, 9, PAPER); p.frame(j - 3, 60, 30, 9, INK);
        p.rect(j - 1, 61, 26, 2, MID);
      }
      /* the lantern hangs from the beam, huge, in the middle of the opening */
      gateLantern(p, 66, 19, 42, 41, t);
      /* the passer-by: a finger to the left, into the gate */
      person(p, x, 34, { hair: "short", shirt: MID }, t, s.talk);
      if (a === "point") {
        armBend(p, x - 14, 55, x - 26, 46, x - 38, 43, MID);
        p.rect(x - 43, 40, 8, 7, PAPER); p.frame(x - 43, 40, 8, 7, INK);
        p.rect(x - 47, 42, 4, 2, PAPER); p.rect(x - 47, 41, 4, 1, INK); p.rect(x - 47, 44, 4, 1, INK);
      } else { armTo(p, x - 14, 55, x - 16, 76, MID); }
      armTo(p, x + 14, 55, x + 21, 78, MID);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-3 the ticket office at the station: the departure board, the glass counter, the clerk ---- */
  S.shinkansen = {
    acts: ["ticket"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k, j, drop = 0;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 8, MID, 4);
      p.rect(0, 0, 160, 4, DARK);
      /* the departure board: a header and rows of lines, every row a time, a place and a platform */
      p.box(6, 8, 88, 44, DARK);
      p.rect(8, 10, 84, 5, PAPER);
      p.rect(10, 11, 30, 1, MID); p.rect(10, 13, 16, 1, MID);
      for (k = 0; k < 6; k++) {
        p.rect(9, 19 + k * 5, 6, 3, k % 2 ? MID : PAPER);
        p.rect(19, 20 + k * 5, 26, 1, MID);
        p.rect(50, 20 + k * 5, 16, 1, MID);
        p.rect(71, 20 + k * 5, 14, 1, PAPER);
      }
      /* a timetable rack on the wall at the board's right, clear of the clerk */
      p.rect(98, 14, 34, 3, MID); p.rect(98, 13, 34, 1, INK);
      for (k = 0; k < 4; k++) {
        p.rect(99 + k * 8, 8, 6, 5, k % 2 ? PAPER : MID);
        p.frame(99 + k * 8, 8, 6, 5, INK);
      }
      /* the clerk, then the counter with its glass front */
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      p.rect(0, 66, 160, 4, PAPER); p.frame(-1, 65, 161, 6, INK);
      p.rect(0, 70, 160, 26, MID);
      p.dither(0, 70, 160, 26, DARK, 4);
      for (k = 0; k < 3; k++) p.line(10 + k * 46, 94, 46 + k * 46, 72, PAPER);
      for (k = 0; k < 4; k++) p.rect(6 + k * 40, 70, 2, 26, INK);
      p.rect(0, 76, 160, 1, MID);
      p.rect(0, 93, 160, 3, INK);
      if (a === "ticket") {
        if (t < 260) drop = 6 - Math.round(6 * t / 260);
        K.ticketSlip(p, 70, 54 + drop, 18, 11);
        K.ticketSlip(p, 88, 56 + drop, 18, 11);
        armBend(p, x - 14, 56, 110, 60, 104, 62, PAPER);
        restArm(p, x + 4, 66);
      } else { restArm(p, x - 20, 66); restArm(p, x + 4, 66); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

})(Scenes);
