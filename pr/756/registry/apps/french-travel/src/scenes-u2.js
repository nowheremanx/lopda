/* French for travel: unit 2's scenes (a small hotel's reception: the lift, the board of keys, the counter, and the
   receptionist holding out a key or a towel). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js,
   160 x 96, four tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend, armTo = K.armTo;

  /* a board of keys on hooks: two rows of pale keys, each bow on its hook */
  function keyBoard(p, x, y, w, h) {
    var r, c, hx, hy;
    p.rect(x, y, w, h, MID); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, 3, DARK);
    p.rect(x + 3, y + 3, w - 10, 1, MID);
    for (r = 0; r < 2; r++) for (c = 0; c < 3; c++) {
      hx = x + 7 + c * 12; hy = y + 8 + r * 15;
      p.rect(hx - 2, hy, 5, 1, MID);
      p.disc(hx, hy + 3, 3, PAPER); p.dot(hx, hy + 3, INK);
      p.rect(hx, hy + 6, 1, 7, PAPER);
      p.rect(hx + 1, hy + 10, 2, 1, PAPER);
      p.rect(hx + 1, hy + 12, 1, 1, PAPER);
    }
  }

  /* a big old room key, its bow to the left and its teeth to the right, held out at hand height */
  function bigKey(p, x, y) {
    p.disc(x + 6, y + 4, 6, INK); p.disc(x + 6, y + 4, 4, PAPER); p.disc(x + 6, y + 4, 2, INK);
    p.rect(x + 11, y + 3, 15, 3, MID); p.frame(x + 11, y + 2, 15, 5, INK);
    p.rect(x + 17, y + 7, 3, 4, MID); p.rect(x + 22, y + 7, 2, 3, MID);
    p.rect(x + 11, y + 3, 15, 1, PAPER);
  }

  /* ---- 2-1 the hotel's front desk: a narrow lift, a board of keys, the receptionist with the key or a towel ---- */
  var reception = {
    acts: ["key", "towel"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 136, k, bob = Math.round(Math.sin((t || 0) / 460));
      p.rect(0, 0, 160, 96, PAPER);
      /* the little hotel's wallpaper, and the tiled floor */
      p.dither(0, 0, 160, 74, MID, 4);
      for (k = 0; k < 10; k++) { p.rect(6 + k * 16, 0, 1, 74, MID); p.dot(11 + k * 16, 10, MID); p.dot(11 + k * 16, 30, MID); }
      p.rect(0, 70, 160, 26, MID); p.dither(0, 70, 160, 26, DARK, 4);
      p.rect(0, 70, 160, 1, INK);
      for (k = 0; k < 6; k++) p.rect(4 + k * 10, 74, 6, 1, DARK);
      /* the narrow lift on the left: its two dark doors and the floor light above them */
      p.rect(4, 10, 36, 62, MID); p.frame(3, 9, 38, 64, INK);
      p.rect(15, 3, 16, 6, INK); p.rect(17, 5, 4, 2, PAPER); p.rect(23, 5, 6, 2, DARK);
      p.rect(8, 16, 28, 56, DARK); p.frame(7, 15, 30, 58, INK);
      p.rect(22, 16, 1, 56, INK);
      p.rect(10, 16, 2, 56, MID); p.rect(27, 16, 2, 56, MID);
      p.rect(18, 24, 4, 9, MID); p.frame(17, 23, 6, 11, INK);
      /* the call plate */
      p.box(41, 34, 6, 12, MID); p.rect(43, 37, 2, 2, Math.floor((t || 0) / 900) % 2 ? INK : PAPER);
      /* the board of keys behind the desk, a little framed print above the clerk */
      keyBoard(p, 58, 12, 38, 38);
      p.frame(100, 12, 18, 18, INK); p.rect(101, 13, 16, 16, MID);
      p.rect(102, 14, 14, 8, PAPER); p.dither(102, 14, 14, 8, MID, 4);
      p.rect(102, 22, 14, 5, DARK);
      p.rect(106, 17, 3, 5, INK); p.rect(109, 19, 2, 3, INK);
      p.rect(102, 21, 14, 1, MID);
      /* the receptionist, a paper collar and a mid tie */
      person(p, x, 28, { hair: "short", shirt: DARK }, t, s.talk);
      p.rect(x - 6, 45, 13, 2, PAPER);
      p.rect(x - 1, 47, 3, 8, MID);
      p.rect(x - 10, 53, 5, 3, PAPER);
      /* the desk, its pale top and panelled front */
      p.rect(48, 60, 112, 4, PAPER); p.frame(47, 59, 114, 6, INK);
      p.rect(48, 64, 112, 32, DARK);
      for (k = 0; k < 3; k++) p.rect(54 + k * 36, 68, 30, 24, MID);
      p.dither(48, 64, 112, 5, MID, 4);
      /* the register and the bell on the desk */
      p.box(54, 50, 20, 9, PAPER); p.rect(64, 50, 1, 9, MID);
      p.rect(57, 52, 6, 1, MID); p.rect(66, 52, 5, 1, MID);
      ellipse(p, 86, 57, 7, 3, INK); ellipse(p, 86, 56, 6, 2, PAPER);
      p.rect(86, 52, 1, 3, INK); p.disc(86, 51, 1, INK);
      /* a key held out, or a folded towel */
      if (a === "key") {
        bigKey(p, 88, 32 + bob);
        armBend(p, 122, 52, 114, 46, 110, 40 + bob, DARK);
        restArm(p, 140, 60);
      } else if (a === "towel") {
        p.rect(92, 36 + bob, 25, 15, PAPER); p.frame(91, 35 + bob, 27, 17, INK);
        p.rect(92, 41 + bob, 25, 1, MID); p.rect(92, 45 + bob, 25, 1, MID);
        p.rect(92, 49 + bob, 25, 1, DARK);
        p.dither(94, 43 + bob, 21, 3, MID, 4);
        armTo(p, 122, 52, 119, 44 + bob, DARK);
        restArm(p, 140, 60);
      } else {
        restArm(p, 116, 60); restArm(p, 140, 60);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.reception = reception;
})(Scenes);
