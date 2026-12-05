/* French for travel: unit 6's scenes (a museum ticket desk, a pharmacy counter with its cross, and a police
   station's front desk). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones,
   people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend;

  /* a tall arched window: a stone surround, a dark pane, its muntins and a pale shine */
  function arch(p, x, y, w, h) {
    var cx = x + Math.floor(w / 2), r = Math.floor(w / 2), k;
    p.disc(cx, y + r, r + 3, INK); p.rect(x - 3, y + r, w + 6, h - r, INK);
    p.disc(cx, y + r, r + 2, MID); p.rect(x - 2, y + r, w + 4, h - r, MID);
    p.disc(cx, y + r, r, DARK); p.rect(x, y + r, w, h - r, DARK);
    p.dither(x, y + r, w, h - r, INK, 4);
    p.line(x + 4, y + h - 3, cx - 2, y + 7, MID);
    p.line(x + 7, y + h - 3, cx + 1, y + 7, MID);
    p.rect(cx, y + 2, 1, h - 4, MID);
    for (k = 0; k < 3; k++) p.rect(x, y + r + 6 + k * 8, w, 1, MID);
    p.rect(x - 4, y + h, w + 8, 3, MID); p.rect(x - 4, y + h, w + 8, 1, INK);
  }

  /* a fluted stone column with its cap and foot */
  function column(p, x, top, base) {
    p.rect(x, top, 9, base - top, MID); p.frame(x, top, 9, base - top, INK);
    p.rect(x - 2, top, 13, 3, MID); p.rect(x - 2, top, 13, 1, INK);
    p.rect(x - 2, base - 3, 13, 3, MID); p.rect(x - 2, base - 3, 13, 1, INK);
    p.rect(x + 2, top + 4, 1, base - top - 7, PAPER);
    p.rect(x + 5, top + 4, 1, base - top - 7, DARK);
  }

  /* a small medicine box on a shelf, its foot at y */
  function medBox(p, x, y, h, tone) {
    p.box(x, y - h, 7, h, tone);
    p.rect(x + 1, y - h + 3, 5, 1, tone === DARK ? PAPER : DARK);
    p.rect(x + 1, y - h + 5, 3, 1, MID);
    p.dot(x + 5, y - h + 2, PAPER);
  }

  /* ---- 6-1 the museum's ticket desk: tall arched windows, stone columns, the clerk with a stack of tickets ---- */
  var museum = {
    acts: [], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, x = 134, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      for (k = 0; k < 6; k++) p.rect(0, 6 + k * 10, 160, 1, MID);
      arch(p, 10, 8, 30, 44);
      arch(p, 54, 8, 30, 44);
      column(p, 42, 4, 62);
      column(p, 86, 4, 62);
      /* the velvet rope that keeps the queue in order */
      p.rect(100, 32, 3, 30, INK); p.disc(101, 31, 3, INK);
      p.rect(116, 32, 3, 30, INK); p.disc(117, 31, 3, INK);
      p.line(102, 38, 109, 42, MID); p.line(109, 42, 116, 38, MID);
      /* the clerk, glasses and a dark waistcoat */
      person(p, x, 30, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      p.rect(x - 6, 47, 13, 2, PAPER);
      p.disc(x - 6, 30, 3, INK); p.disc(x - 6, 30, 2, PAPER);
      p.disc(x + 6, 30, 3, INK); p.disc(x + 6, 30, 2, PAPER);
      p.rect(x - 3, 30, 7, 1, INK);
      p.rect(x - 11, 54, 6, 4, PAPER); p.dot(x - 8, 55, INK);
      /* the desk, its pale top and dark front */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 4; k++) p.rect(6 + k * 38, 70, 30, 24, MID);
      p.dither(0, 66, 160, 5, MID, 4);
      /* the stack of tickets and a guidebook */
      for (k = 0; k < 4; k++) p.rect(18 + k, 53 + k * 2, 26, 2, k % 2 ? MID : PAPER);
      p.box(56, 50, 22, 12, PAPER); p.rect(58, 52, 18, 1, DARK); p.rect(58, 55, 13, 1, MID);
      p.rect(56, 50, 4, 12, MID);
      restArm(p, 114, 62); restArm(p, 142, 62);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-2 the pharmacy: the cross in the window, shelves of boxes, the pharmacist behind the counter ---- */
  var pharmacy = {
    acts: [], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, x = 140, k, r, c;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      /* the shop window on the left, and the street beyond it */
      p.rect(6, 10, 52, 44, MID); p.frame(5, 9, 54, 46, INK);
      p.rect(8, 12, 48, 40, PAPER);
      p.rect(8, 12, 48, 12, MID); p.dither(8, 12, 48, 12, PAPER, 4);
      p.rect(8, 30, 30, 14, MID); p.rect(42, 26, 14, 18, DARK);
      for (k = 0; k < 4; k++) p.rect(11 + k * 8, 33, 4, 4, PAPER);
      p.rect(50, 14, 2, 2, PAPER);
      p.rect(32, 10, 2, 44, MID); p.rect(6, 30, 52, 1, MID);
      p.line(12, 46, 26, 20, PAPER); p.line(14, 46, 28, 20, MID);
      /* the cross sign hanging outside the window */
      p.rect(24, 16, 20, 20, INK); p.frame(23, 15, 22, 22, MID);
      p.rect(32, 18, 5, 16, PAPER); p.rect(27, 23, 15, 5, PAPER);
      p.dither(25, 17, 3, 3, MID, 2);
      p.rect(42, 14, 1, 5, INK);
      /* the shelves of small boxes on the right of the window */
      for (k = 0; k < 3; k++) { p.rect(64, 20 + k * 13, 56, 2, DARK); p.rect(64, 22 + k * 13, 56, 1, INK); }
      for (r = 0; r < 3; r++) for (c = 0; c < 6; c++)
        medBox(p, 66 + c * 9, 19 + r * 13, 5 + ((r + c) % 3) * 2, [PAPER, MID, DARK][(r + c) % 3]);
      /* the pharmacist in a pale coat */
      person(p, x, 28, { hair: "short", shirt: PAPER }, t, s.talk);
      p.rect(x - 6, 45, 13, 2, MID);
      p.rect(x - 2, 47, 5, 8, MID);
      p.rect(x - 11, 54, 6, 4, DARK); p.dot(x - 8, 55, PAPER);
      p.rect(x + 6, 56, 6, 1, MID); p.rect(x + 6, 58, 4, 1, MID);
      /* the counter and what stands on it */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 5; k++) p.rect(4 + k * 31, 70, 24, 24, MID);
      p.dither(0, 66, 160, 5, MID, 4);
      p.box(12, 48, 26, 14, DARK); p.rect(15, 50, 20, 6, MID);
      p.rect(24, 52, 6, 1, PAPER); p.rect(30, 58, 6, 2, INK);
      /* a mortar and pestle, and a leaflet */
      ellipse(p, 84, 58, 9, 4, INK); ellipse(p, 84, 57, 8, 3, PAPER);
      p.rect(76, 52, 7, 5, MID); p.frame(75, 51, 9, 7, INK);
      p.line(88, 57, 96, 48, INK); p.line(89, 57, 97, 48, MID);
      p.box(56, 54, 18, 8, PAPER); p.rect(58, 56, 12, 1, MID); p.rect(58, 58, 8, 1, MID);
      restArm(p, 120, 62); restArm(p, 146, 62);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-3 the police station: the notice board, the clock, the officer and her slip of paper ---- */
  var police = {
    acts: ["write"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 136, k, nx;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      p.rect(0, 0, 160, 5, DARK); p.rect(0, 5, 160, 1, INK);
      /* the notice board of pinned papers */
      p.rect(8, 12, 48, 36, MID); p.frame(7, 11, 50, 38, INK);
      p.rect(10, 14, 44, 32, DARK);
      p.box(12, 17, 16, 14, PAPER); p.rect(14, 19, 12, 1, MID); p.rect(14, 22, 9, 1, MID); p.rect(14, 25, 11, 1, MID);
      p.box(31, 16, 19, 17, PAPER); p.rect(33, 18, 15, 1, MID); p.rect(33, 21, 11, 1, MID); p.rect(33, 24, 13, 1, MID);
      p.box(13, 34, 20, 9, PAPER); p.rect(15, 36, 14, 1, MID); p.rect(15, 38, 8, 1, MID);
      p.box(36, 35, 14, 8, PAPER); p.rect(38, 37, 9, 1, MID);
      p.dot(20, 16, INK); p.dot(40, 15, INK); p.dot(23, 33, INK); p.dot(43, 34, INK);
      /* the station clock */
      p.disc(80, 24, 11, INK); p.disc(80, 24, 9, PAPER);
      p.line(80, 24, 80, 17, INK); p.line(80, 24, 85, 27, INK); p.dot(80, 24, DARK);
      p.dot(80, 14, MID); p.dot(90, 24, MID); p.dot(80, 34, MID); p.dot(70, 24, MID);
      /* the officer, her collar and badge */
      person(p, x, 28, { hair: "cap", cap: MID, shirt: DARK }, t, s.talk);
      p.rect(x - 6, 45, 13, 2, PAPER);
      p.rect(x - 12, 53, 7, 4, PAPER); p.dot(x - 9, 54, INK);
      p.rect(x + 6, 53, 6, 2, PAPER);
      /* the desk, its pale top and dark front */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK);
      for (k = 0; k < 4; k++) p.rect(4 + k * 39, 70, 32, 24, MID);
      p.dither(0, 66, 160, 5, MID, 4);
      /* the form, a pen pot and the telephone */
      p.box(78, 52, 26, 10, PAPER); p.rect(81, 54, 20, 1, MID); p.rect(81, 57, 14, 1, MID);
      p.rect(55, 52, 9, 10, MID); p.frame(54, 51, 11, 12, INK); p.rect(57, 50, 2, 3, INK); p.rect(61, 50, 2, 4, INK);
      p.rect(66, 54, 10, 8, DARK); p.frame(65, 53, 12, 10, INK);
      p.rect(67, 55, 8, 3, MID); p.rect(67, 59, 8, 1, PAPER);
      if (a === "write") {
        nx = 102 + Math.round(Math.sin((t || 0) / 300));
        armBend(p, 122, 52, 116, 50, 108, 55, DARK);
        p.line(108, 55, nx, 57, INK); p.rect(nx, 57, 2, 1, INK);
        p.rect(86, 59, 10, 1, MID);
        restArm(p, 142, 62);
      } else {
        restArm(p, 114, 62); restArm(p, 142, 62);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.museum = museum;
  S.pharmacy = pharmacy;
  S.police = police;
})(Scenes);
