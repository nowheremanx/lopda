/* Chinese for travel: unit 3's scenes (the hotel: the lobby's front desk for checking in and out, our room with
   the phone to the desk and the door). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96,
   four tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armBend = K.armBend, ellipse = K.ellipse, steam = K.steam;

  function pickOf(picks, key, first) { return picks && picks[key] ? picks[key] : first; }
  function passport(p, x, y) {
    p.box(x, y, 14, 18, DARK);
    p.disc(x + 7, y + 7, 3, MID); p.dot(x + 7, y + 7, DARK);
    p.rect(x + 3, y + 13, 8, 1, MID);
  }
  /* a wall clock: a ring, a face, two hands set to the hour h */
  function clock(p, x, y, h) {
    var a = (h % 12) / 12 * Math.PI * 2 - Math.PI / 2;
    p.disc(x, y, 6, INK); p.disc(x, y, 5, PAPER);
    p.line(x, y, x + Math.round(Math.cos(a) * 3), y + Math.round(Math.sin(a) * 3), INK);
    p.line(x, y, x, y - 4, DARK);
  }
  /* a suitcase standing up, its handle out */
  function suitcase(p, x, base) {
    p.rect(x + 6, base - 34, 2, 8, INK); p.rect(x + 14, base - 34, 2, 8, INK); p.rect(x + 6, base - 35, 10, 2, INK);
    p.box(x, base - 26, 22, 24, MID); p.rect(x + 3, base - 22, 16, 1, DARK); p.rect(x + 3, base - 12, 16, 1, DARK);
    p.disc(x + 4, base - 1, 2, INK); p.disc(x + 18, base - 1, 2, INK);
  }

  /* ---- 3-1 and 3-3 the lobby: a stone wall with three clocks, the front desk, the clerk and the desk bell.
     passport lays it on the desk; card holds the key card out; money fans the deposit's notes; bags stands our
     case by the desk; tag hands the numbered bag tag over ---- */
  var lobby = {
    acts: ["passport", "card", "money", "bags", "tag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the stone wall: big slabs, a little dither of grain */
      p.rect(0, 0, 160, 64, MID);
      for (k = 0; k < 5; k++) p.rect(k * 34, 0, 1, 64, DARK);
      p.rect(0, 30, 160, 1, DARK);
      p.dither(0, 0, 160, 64, PAPER, 4);
      /* the clocks of three cities over the desk, and the hotel's round sign */
      clock(p, 14, 14, 10); clock(p, 32, 14, 21); clock(p, 50, 14, 2);
      p.rect(8, 23, 48, 1, DARK);
      p.disc(80, 16, 9, INK); p.disc(80, 16, 7, MID); p.rect(77, 12, 6, 8, PAPER); p.rect(79, 14, 2, 4, INK);
      /* a tall plant in a pot */
      p.box(4, 48, 12, 14, DARK); for (k = 0; k < 4; k++) p.line(10, 48, 2 + k * 5, 32 + (k % 2) * 4, INK);
      p.disc(4, 34, 3, DARK); p.disc(16, 32, 3, DARK); p.disc(10, 30, 3, MID);
      person(p, x, 36, { hair: "long", shirt: DARK, apron: PAPER }, t, s.talk);
      p.rect(x - 9, 56, 5, 2, PAPER);
      /* the desk: a pale top, a dark front with a band */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK); p.rect(0, 74, 160, 2, MID); p.rect(0, 94, 160, 2, INK);
      /* the bell on the desk */
      p.rect(98, 59, 12, 2, INK); ellipse(p, 104, 58, 5, 4, MID); p.dot(104, 53, INK);
      if (a === "passport") passport(p, 70, 44);
      if (a === "card") {
        armBend(p, x - 14, 56, 106, 50, 88, 42, DARK);
        p.box(70, 34, 18, 12, MID); p.rect(72, 37, 6, 2, PAPER); p.digits("806", 72, 40, INK);
      } else if (a === "money") {
        for (k = 0; k < 5; k++) {
          p.box(62 + k * 4, 42 - k, 16, 10, k % 2 ? PAPER : MID);
        }
        p.digits("100", 81, 41, INK);
        restArm(p, x - 20, 61);
      } else if (a === "tag") {
        armBend(p, x - 14, 56, 106, 50, 88, 42, DARK);
        p.line(82, 36, 86, 42, INK);
        p.box(68, 34, 14, 20, PAPER); p.disc(75, 38, 1, INK); p.digits("27", 71, 44, INK);
      } else restArm(p, x - 20, 61);
      if (a === "bags") suitcase(p, 40, 92);
      restArm(p, x + 6, 61);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-2 our room: the bed, the window, a desk with the kettle and the phone. While we phone the desk,
     the clerk shows in a round inset with her headset; kettle puts the kettle on to boil; knock opens the door on
     the housekeeper with water or towels, whichever we asked for ---- */
  var room = {
    acts: ["phone", "kettle", "knock"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, k;
      var need = pickOf(picks, "need", "hot");
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 60, MID); p.dither(0, 0, 160, 60, PAPER, 4);
      /* the window with the city at night, the curtain */
      p.box(6, 8, 40, 30, DARK);
      p.disc(14, 14, 3, PAPER); p.disc(15, 13, 2, DARK);
      for (k = 0; k < 4; k++) {
        var bh = 10 + (k % 3) * 5, bx = 8 + k * 9;
        p.rect(bx, 37 - bh, 7, bh, INK);
        for (var wy = 39 - bh; wy < 36; wy += 3) { p.dot(bx + 2, wy, (wy + k) % 2 ? PAPER : MID); p.dot(bx + 4, wy, (wy + k) % 3 ? MID : PAPER); }
      }
      p.frame(6, 8, 40, 30, INK);
      p.rect(46, 6, 6, 36, DARK); p.frame(46, 6, 6, 36, INK);
      /* the bed: a headboard, the pillows, the white sheet */
      p.box(4, 42, 60, 10, DARK);
      p.rect(0, 52, 70, 20, PAPER); p.frame(-1, 52, 71, 20, INK);
      p.box(8, 48, 22, 8, PAPER); p.box(34, 48, 22, 8, PAPER);
      p.rect(0, 60, 70, 2, MID);
      /* the floor */
      p.rect(0, 72, 160, 24, DARK); p.rect(0, 72, 160, 1, INK);
      p.dither(0, 74, 160, 22, MID, 4);
      /* the desk by the bed: the phone, the kettle, two cups */
      p.rect(70, 56, 30, 3, PAPER); p.frame(69, 55, 32, 5, INK); p.rect(72, 60, 3, 12, INK); p.rect(95, 60, 3, 12, INK);
      p.box(74, 48, 10, 7, DARK); p.rect(76, 46, 6, 2, INK);
      p.box(88, 44, 8, 11, MID); p.rect(86, 46, 2, 4, INK); p.rect(89, 42, 6, 2, INK);
      if (a === "kettle") {
        p.rect(91, 50, 2, 2, Math.floor(t / 300) % 2 ? PAPER : INK);
        steam(p, 88, 40, t, PAPER);
      }
      if (a === "knock") {
        /* the door, open, the housekeeper with what we asked for */
        p.rect(108, 4, 52, 68, DARK); p.frame(108, 4, 52, 68, INK);
        p.rect(112, 8, 48, 64, PAPER); p.dither(112, 8, 48, 64, MID, 4);
        person(p, 134, 34, { hair: "bun", shirt: MID, apron: PAPER }, t, s.talk);
        if (need === "towels") {
          p.box(110, 54, 22, 6, PAPER); p.box(110, 59, 22, 6, MID); p.box(112, 49, 18, 6, PAPER);
        } else {
          p.box(114, 48, 6, 16, MID); p.rect(115, 46, 4, 2, INK); p.box(122, 48, 6, 16, MID); p.rect(123, 46, 4, 2, INK);
          p.rect(115, 54, 4, 4, PAPER); p.rect(123, 54, 4, 4, PAPER);
        }
        p.rect(108, 4, 4, 68, INK);
        return;
      }
      /* the room's door, shut, and the inset with the desk clerk at the other end of the line */
      p.rect(108, 4, 52, 68, DARK); p.frame(108, 4, 52, 68, INK); p.disc(114, 40, 2, MID);
      if (a === "phone" || a === "kettle") {
        /* our receiver off the hook, its cord to the phone */
        p.line(80, 46, 92, 36, INK);
        p.disc(132, 34, 25, INK); p.disc(132, 34, 23, PAPER);
        var g2 = { W: 160, H: 96, buf: new Uint8Array(160 * 96) }, q = S.pen(g2), i, j, dx, dy;
        q.rect(0, 0, 160, 96, MID);
        person(q, 132, 34, { hair: "long", shirt: DARK }, t, s.talk);
        q.rect(118, 24, 3, 12, INK); q.line(120, 36, 126, 41, INK);
        for (j = 10; j < 58; j++) for (i = 108; i < 156; i++) {
          dx = i - 132; dy = j - 34;
          if (dx * dx + dy * dy <= 22 * 22) g.buf[j * 160 + i] = g2.buf[j * 160 + i];
        }
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.lobby = lobby;
  S.room = room;
})(Scenes);
