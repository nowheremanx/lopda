/* Japanese for travel: unit 1's scenes (immigration, icwindow, taxi). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js: 160 x 96, four tones, the cast on the right half and the key
   thing between rows 24 and 72. No text anywhere: a sign carries lines and marks only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armBend = K.armBend;

  /* a framed pane of glass: a mid sheet crossed by three paper glints, so a partition or a counter front
     reads as glass and not as a painted board */
  function glass(p, x, y, w, h) {
    var k, j;
    p.rect(x, y, w, h, MID);
    p.dither(x + 1, y + 1, w - 2, h - 2, DARK, 4);
    /* a broad sheet of light lying across the pane, and the far room faintly behind it */
    for (k = 0; k < 3; k++) {
      for (j = 0; j < h - 4; j++) {
        var xx = x + 6 + k * 9 + Math.round(j * 0.28);
        p.dot(xx, y + 2 + j, PAPER); p.dot(xx + 1, y + 2 + j, PAPER);
      }
    }
    p.frame(x, y, w, h, INK);
  }

  /* an open passport on the counter: the two paper pages, the dark spine, the portrait box on the left page and
     ruled lines on the right; with mark, the entry stamp's ring has landed on the right page */
  function passport(p, cx, base, mark) {
    var top = base - 16;
    p.rect(cx - 16, top, 33, 16, PAPER); p.frame(cx - 16, top, 33, 16, INK);
    p.rect(cx - 1, top, 2, 16, DARK);
    p.box(cx - 13, top + 3, 8, 10, MID);
    p.rect(cx - 12, top + 4, 6, 3, PAPER);
    p.rect(cx - 13, top + 14, 9, 1, MID);
    p.rect(cx + 3, top + 3, 11, 1, MID); p.rect(cx + 3, top + 6, 8, 1, MID); p.rect(cx + 3, top + 9, 12, 1, MID);
    if (mark) { ellipse(p, cx + 10, top + 11, 5, 3, DARK); p.dot(cx + 10, top + 11, PAPER); }
  }

  /* a stamp held up: the knob, the dark handle, and the ink pad whose face is the row y */
  function stampTool(p, x, y) {
    p.rect(x - 3, y - 14, 7, 3, INK);
    p.rect(x - 1, y - 11, 3, 7, DARK);
    p.rect(x - 6, y - 4, 13, 4, INK);
    p.rect(x - 5, y - 1, 11, 1, MID);
  }

  /* an IC card: a paper body, a mid stripe at the top, a dark chip and two ruled lines */
  function icCard(p, x, y) {
    p.rect(x, y, 16, 9, PAPER); p.frame(x, y, 16, 9, INK);
    p.rect(x + 1, y + 1, 14, 2, MID);
    p.rect(x + 3, y + 4, 4, 3, DARK); p.rect(x + 4, y + 5, 2, 1, MID);
    p.rect(x + 9, y + 5, 5, 1, MID); p.rect(x + 9, y + 7, 3, 1, MID);
  }

  /* the view through a car's windscreen: far blocks, the horizon, the road running away and a car ahead */
  function roadView(p, x, y, w, h) {
    var k, j, half, vp = x + Math.round(w / 2);
    p.rect(x, y, w, h, PAPER);
    for (k = 0; k < 8; k++) {
      p.rect(x + k * 18 + 1, y + 3 + (k % 3) * 3, 12, 12 - (k % 3) * 3, MID);
      if (k % 3 === 0) p.rect(x + k * 18 + 3, y + 5, 2, 2, PAPER);
    }
    p.rect(x, y + 14, w, 1, INK);
    for (j = 0; j < h - 15; j++) {
      half = 3 + Math.round(j * 3.1);
      p.rect(vp - half, y + 15 + j, 2 * half, 1, DARK);
    }
    for (j = 0; j < 3; j++) p.rect(vp - 1, y + 17 + j * 5, 2, 2, PAPER);
    /* a car ahead, low in the frame, so the road is not empty */
    p.rect(vp + 4, y + 13, 8, 4, INK);
    p.dot(vp + 5, y + 16, MID); p.dot(vp + 10, y + 16, MID);
  }

  /* one front seat from behind: an ink edge round a dark back, a domed top and two seams */
  function seatBack(p, x, y, w, h) {
    var cx = x + Math.floor(w / 2), k;
    ellipse(p, cx, y + 5, Math.floor(w / 2), 5, INK);
    ellipse(p, cx, y + 5, Math.floor(w / 2) - 1, 4, DARK);
    p.rect(x, y + 5, w, h - 5, DARK);
    p.rect(x, y + h - 1, w, 1, INK);
    for (k = 1; k < 3; k++) p.rect(x + Math.round(w * k / 3), y + 9, 1, h - 11, MID);
  }

  /* ---- 1-1 an airport immigration desk: the glass partition, the counter, the officer ---- */
  S.immigration = {
    acts: ["stamp"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, u, down;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 14, MID, 4);
      /* the far wall's rail, the ceiling band and one strip light */
      p.rect(0, 58, 160, 2, MID); p.rect(0, 57, 160, 1, INK);
      p.rect(0, 0, 160, 4, DARK);
      p.rect(92, 0, 34, 3, PAPER);
      /* the partition stands on the counter at the left, a pass-through gap under its glass */
      glass(p, 4, 15, 64, 35);
      p.rect(3, 15, 2, 51, INK); p.rect(67, 15, 2, 51, INK);
      p.rect(4, 50, 64, 2, INK);
      /* the notice stuck on the glass: lines and boxes only */
      p.rect(10, 19, 16, 20, PAPER); p.frame(10, 19, 16, 20, INK);
      p.rect(12, 22, 11, 1, MID); p.rect(12, 25, 8, 1, MID); p.rect(12, 28, 12, 1, MID);
      p.rect(12, 32, 7, 1, DARK); p.rect(12, 35, 10, 1, MID);
      /* the officer, then the long counter across the front */
      person(p, x, 34, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      K.counterTop(p, 66);
      if (a === "stamp") {
        if (t < 800) {
          u = Math.min(1, t / 320);
          down = Math.round(14 * u);
          passport(p, 88, 66, u >= 1);
          stampTool(p, 97, 42 + down);
          armBend(p, x - 14, 56, 107, 32 + down, 97, 34 + down, PAPER);
        } else {
          /* the passport closed and pushed back across the counter */
          p.rect(82, 54, 20, 12, DARK); p.frame(82, 54, 20, 12, INK);
          p.rect(83, 63, 18, 3, PAPER);
          p.rect(89, 56, 6, 5, MID);
          armBend(p, x - 14, 56, 112, 58, 100, 61, PAPER);
        }
        restArm(p, x + 4, 66);
      } else { restArm(p, x - 20, 66); restArm(p, x + 4, 66); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-2 an airport station's ticket window: the fare board, the tray, the clerk ---- */
  S.icwindow = {
    acts: ["card"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, k, drop = 0;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 10, MID, 4);
      p.rect(0, 0, 160, 4, DARK);
      /* the wall left of the window: the fare board and the clock */
      p.box(6, 12, 42, 30, DARK);
      p.rect(8, 14, 38, 5, PAPER); p.rect(10, 16, 20, 1, MID);
      for (k = 0; k < 4; k++) {
        p.rect(9, 22 + k * 5, 26, 1, MID);
        p.rect(39, 22 + k * 5, 6, 1, PAPER);
        p.dot(37, 22 + k * 5, PAPER);
      }
      p.disc(27, 52, 6, INK); p.disc(27, 52, 5, PAPER);
      p.rect(27, 48, 1, 4, INK); p.line(27, 52, 30, 54, INK); p.dot(27, 52, INK);
      /* the window's dark frame sits on the counter; behind it the office wall and a rack of notices */
      p.box(50, 8, 106, 58, DARK);
      p.rect(54, 12, 98, 54, MID);
      p.dither(54, 12, 98, 54, DARK, 4);
      p.box(58, 24, 50, 12, PAPER);
      for (k = 0; k < 4; k++) {
        p.rect(58 + k * 13, 25, 1, 10, INK);
        p.rect(60 + k * 13, 27, 9, 1, MID); p.rect(60 + k * 13, 30, 6, 1, MID);
      }
      /* the clerk in the window, then the counter and the tray */
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: PAPER, apron: MID }, t, s.talk);
      K.counterTop(p, 66);
      p.rect(78, 59, 32, 8, MID); p.frame(78, 58, 32, 9, INK);
      p.rect(80, 60, 28, 5, DARK);
      p.rect(80, 64, 28, 1, PAPER); p.rect(79, 59, 30, 1, PAPER);
      if (a === "card") {
        if (t < 260) drop = 6 - Math.round(6 * t / 260);
        icCard(p, 88, 55 + drop);
        armBend(p, x - 14, 56, 108, 58, 106, 62, PAPER);
        restArm(p, x + 5, 66);
      } else { restArm(p, x - 20, 66); restArm(p, x + 4, 66); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-3 inside a taxi: the driver ahead right, the door at the far left, the passenger's phone ---- */
  S.taxi = {
    acts: ["door", "phone"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128;
      p.rect(0, 0, 160, 96, MID);
      p.dither(0, 0, 160, 96, DARK, 4);
      /* the roof lining, the rear-view mirror, the windscreen with the road beyond it */
      p.rect(0, 0, 160, 6, DARK); p.rect(0, 5, 160, 1, INK);
      roadView(p, 26, 6, 134, 32);
      p.rect(24, 5, 3, 34, INK); p.rect(24, 5, 136, 2, INK);
      p.rect(80, 5, 2, 5, INK); p.box(82, 8, 16, 6, MID); p.frame(81, 7, 18, 8, INK);
      p.rect(83, 10, 14, 2, PAPER);
      /* the dashboard and the meter on it */
      p.rect(26, 38, 134, 12, DARK); p.rect(26, 38, 134, 1, MID);
      p.box(34, 30, 24, 12, MID); p.frame(33, 29, 26, 14, INK);
      p.rect(36, 32, 20, 7, PAPER); p.rect(38, 34, 8, 1, INK); p.rect(38, 36, 12, 1, MID);
      p.rect(52, 34, 2, 3, INK);
      /* the front passenger seat, on our left, its headrest against the windscreen */
      p.box(42, 30, 34, 18, MID); p.dither(43, 31, 32, 16, DARK, 4); p.frame(42, 30, 34, 18, INK);
      p.rect(50, 47, 3, 6, INK); p.rect(66, 47, 3, 6, INK);
      seatBack(p, 26, 50, 74, 46);
      /* the driver's seat and headrest on the right, the driver's head and shoulders over the seat */
      p.box(114, 9, 32, 20, MID); p.dither(115, 10, 30, 18, DARK, 4); p.frame(114, 9, 32, 20, INK);
      p.rect(122, 29, 3, 8, INK); p.rect(136, 29, 3, 8, INK);
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: MID }, t, s.talk);
      seatBack(p, 102, 52, 58, 44);
      /* the left rear door: shut with its tinted window, or open on the street */
      if (a === "door") {
        /* the door swung out: a bright street through the opening, the door's edge at the far left */
        p.rect(1, 6, 22, 90, PAPER);
        p.rect(2, 14, 13, 26, MID); p.frame(1, 13, 15, 28, INK);
        p.rect(4, 17, 6, 6, PAPER); p.rect(4, 26, 6, 4, PAPER);
        p.rect(19, 12, 4, 32, MID); p.rect(19, 12, 1, 32, INK);
        p.rect(1, 40, 22, 2, INK);
        p.rect(1, 42, 22, 44, PAPER);
        p.rect(1, 58, 22, 1, MID); p.rect(1, 70, 22, 1, MID);
        /* a passer-by on the pavement, small, so the opening is a street and not a window */
        p.dot(13, 46, INK); p.rect(12, 47, 3, 5, DARK);
        p.rect(12, 52, 1, 5, INK); p.rect(14, 52, 1, 5, INK);
        p.rect(9, 44, 1, 14, INK); p.rect(6, 43, 8, 2, INK);
        /* the door itself, swung out: its dark edge and the sliver of its window */
        p.rect(0, 4, 7, 92, DARK); p.rect(6, 4, 1, 92, INK);
        p.rect(1, 14, 4, 28, MID); p.rect(2, 16, 2, 24, PAPER);
        /* the frame and the sill of the opening, so the doorway reads as a doorway */
        p.rect(22, 4, 3, 92, INK);
        p.rect(1, 84, 22, 12, DARK); p.rect(1, 84, 22, 1, INK);
      } else {
        p.rect(0, 6, 24, 90, MID); p.frame(0, 6, 24, 90, INK);
        p.rect(2, 10, 20, 34, DARK); p.frame(1, 9, 22, 36, INK);
        p.dither(3, 12, 18, 30, MID, 4);
        p.rect(3, 26, 18, 1, MID); p.rect(3, 30, 9, 6, PAPER); p.rect(14, 28, 7, 9, MID);
        p.rect(2, 48, 20, 3, PAPER); p.frame(1, 47, 22, 5, INK);
        p.rect(9, 54, 11, 3, DARK); p.rect(10, 54, 9, 1, MID);
        p.rect(2, 72, 20, 3, MID); p.rect(0, 80, 24, 16, DARK); p.rect(0, 80, 24, 1, INK);
      }
      /* the phone the passenger holds up between the seats, its screen a map of lines and a pin */
      if (a === "phone") {
        p.rect(73, 60, 9, 36, MID); p.frame(73, 60, 9, 36, INK);
        p.rect(74, 62, 2, 32, PAPER);
        p.rect(70, 51, 15, 11, PAPER); p.frame(70, 51, 15, 11, INK);
        p.rect(64, 24, 24, 32, DARK); p.frame(64, 24, 24, 32, INK);
        p.rect(66, 27, 20, 24, PAPER);
        p.rect(66, 27, 20, 2, MID);
        p.line(68, 46, 73, 39, INK); p.line(73, 39, 79, 43, INK); p.line(79, 43, 81, 35, INK);
        p.line(68, 33, 76, 33, MID); p.line(68, 42, 71, 42, MID);
        p.disc(80, 33, 3, INK); p.disc(80, 33, 2, PAPER); p.rect(79, 35, 3, 1, INK);
        p.rect(66, 49, 20, 1, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

})(Scenes);
