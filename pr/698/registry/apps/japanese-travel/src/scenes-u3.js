/* Japanese for travel: unit 3's scenes (hotel, frontdesk, ryokan). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js: 160 x 96, four tones, the cast on the right half and the key
   thing between rows 24 and 72. No text anywhere: a card carries lines, a tag its marks only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armTo = K.armTo, armBend = K.armBend;

  /* the key rack behind a hotel desk: a board of pigeonholes, a few keys with their paper tags, and empty
     hooks where guests have taken theirs */
  function keyRack(p, x, y, w, h, empty) {
    var i, j, cx, cy, cols = 4, rows = 3, cw = Math.floor((w - 4) / cols), ch = Math.floor((h - 4) / rows);
    p.box(x, y, w, h, MID);
    p.dither(x + 1, y + 1, w - 2, h - 2, DARK, 4);
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      cx = x + 2 + i * cw; cy = y + 2 + j * ch;
      p.rect(cx, cy, cw - 1, ch - 1, PAPER);
      p.frame(cx, cy, cw - 1, ch - 1, INK);
      p.rect(cx + 1, cy + ch - 3, cw - 2, 1, INK);
      if (empty && (i + j) % 3 === 1) { p.rect(cx + 3, cy + 2, 2, 2, MID); continue; }
      p.rect(cx + 3, cy + 2, 2, 4, INK);
      p.rect(cx + 2, cy + 1, 4, 1, INK);
      p.rect(cx + 7, cy + 3, 4, 3, MID); p.frame(cx + 7, cy + 3, 4, 3, INK);
    }
  }

  /* the wall of a hotel desk: a pale upper wall, a dark rail and a wainscot below */
  function deskWall(p) {
    var k;
    p.rect(0, 0, 160, 96, PAPER);
    p.dither(0, 0, 160, 10, MID, 4);
    p.rect(0, 0, 160, 4, DARK);
    p.rect(0, 47, 160, 3, DARK); p.rect(0, 46, 160, 1, INK);
    p.dither(0, 50, 160, 16, MID, 4);
    for (k = 0; k < 5; k++) p.rect(8 + k * 32, 51, 1, 15, DARK);
  }

  /* a key card: paper, a dark band, a punched hole and two ruled lines */
  function keyCard(p, x, y, w, h) {
    p.rect(x, y, w, h, PAPER); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, 2, DARK);
    p.rect(x + 3, y + h - 4, w - 10, 1, MID);
    p.rect(x + w - 6, y + h - 5, 3, 2, MID);
    p.disc(x + 4, y + 4, 1, MID);
  }

  /* a card on the desk with a heading and lines (a booking, a password slip) */
  function deskCard(p, x, y, w, h) {
    p.rect(x, y, w, h, PAPER); p.frame(x, y, w, h, INK);
    p.rect(x + 2, y + 2, w - 4, 2, MID);
    p.rect(x + 2, y + 5, w - 6, 1, MID);
    p.rect(x + 2, y + 7, w - 9, 1, MID);
    if (h > 8) p.rect(x + 2, y + 9, w - 7, 1, MID);
    p.rect(x + w - 6, y + h - 3, 3, 1, INK);
  }

  /* a claim tag: a stub with a punched hole and two dark marks for its number, no digits */
  function claimTag(p, x, y, w, h) {
    p.rect(x, y, w, h, PAPER); p.frame(x, y, w, h, INK);
    p.disc(x + 3, y + 3, 2, PAPER); p.disc(x + 3, y + 3, 1, INK);
    p.rect(x + 6, y + 3, 5, 2, DARK);
    p.rect(x + 2, y + h - 4, w - 4, 1, MID);
    p.rect(x + w - 4, y + 2, 1, 2, MID);
  }

  /* a phone held out toward someone: a dark body, a paper screen and the hand round its lower edge */
  function heldPhone(p, x, y, w, h) {
    var k;
    /* the guest's arm comes up from the near edge, its hand behind the phone's lower end */
    armTo(p, x + w + 12, 96, x + Math.floor(w / 2) + 6, y + h + 2, MID);
    p.rect(x, y, w, h, DARK); p.frame(x, y, w, h, INK);
    p.rect(x + 3, y + 4, w - 6, h - 11, PAPER);
    p.rect(x + 3, y + 4, w - 6, 2, MID);
    /* the booking on the screen: a heading bar, three lines, one picked out, a tick */
    p.rect(x + 5, y + 9, w - 10, 1, DARK);
    for (k = 0; k < 3; k++) p.rect(x + 5, y + 12 + k * 3, w - 11 - k * 2, 1, MID);
    p.rect(x + 5, y + 21, w - 10, 3, MID); p.dither(x + 5, y + 21, w - 10, 3, PAPER, 2);
    p.line(x + w - 12, y + h - 9, x + w - 10, y + h - 11, INK);
    p.line(x + w - 12, y + h - 9, x + w - 8, y + h - 13, INK);
    p.rect(x + 8, y + h - 3, 8, 2, MID);
  }

  /* ---- 3-1 a hotel front desk: the key rack, the long desk, the receptionist ---- */
  S.hotel = {
    acts: ["phone", "key"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132;
      deskWall(p);
      keyRack(p, 86, 12, 36, 34, false);
      /* a framed picture on the wall, a hill and its moon, no lettering */
      p.box(10, 12, 34, 28, DARK);
      p.rect(12, 14, 30, 24, PAPER);
      ellipse(p, 33, 24, 5, 4, MID);
      p.rect(12, 31, 30, 7, MID); p.dither(12, 31, 30, 7, DARK, 4);
      p.line(12, 31, 26, 21, INK); p.line(26, 21, 42, 31, INK);
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      K.counterTop(p, 66);
      /* the desk bell, at the left of the clerk's hand */
      p.rect(62, 64, 17, 2, INK);
      ellipse(p, 70, 62, 6, 4, MID); p.frame(63, 61, 15, 3, INK);
      p.rect(69, 58, 3, 2, INK); p.rect(68, 57, 5, 1, INK);
      if (a === "key") {
        keyCard(p, 82, 56, 20, 10);
        armBend(p, x - 14, 56, 110, 60, 104, 62, PAPER);
        restArm(p, x + 4, 66);
      } else if (a === "phone") {
        heldPhone(p, 36, 24, 24, 32);
        restArm(p, x - 20, 66); restArm(p, x + 4, 66);
      } else { restArm(p, x - 20, 66); restArm(p, x + 4, 66); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-2 the same desk on the day of leaving: the suitcase at the left, the cards on the desk ---- */
  S.frontdesk = {
    acts: ["card", "tag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 132, k, drop = 0;
      deskWall(p);
      keyRack(p, 86, 12, 36, 34, true);
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      K.counterTop(p, 66);
      /* the suitcase, packed and waiting by the desk */
      p.rect(15, 40, 3, 6, INK); p.rect(31, 40, 3, 6, INK);
      p.rect(16, 37, 17, 3, MID); p.frame(15, 36, 19, 5, INK);
      p.box(8, 43, 32, 51, DARK);
      p.rect(10, 45, 28, 2, MID);
      p.rect(9, 54, 30, 1, INK); p.rect(9, 55, 30, 1, MID);
      p.rect(11, 45, 1, 40, MID); p.rect(36, 45, 1, 40, MID);
      /* a paper label on the case, so it is luggage and not a face */
      p.rect(14, 66, 13, 8, PAPER); p.frame(14, 66, 13, 8, INK);
      p.rect(16, 68, 9, 1, MID); p.rect(16, 70, 6, 1, MID);
      p.rect(12, 57, 5, 2, MID); p.frame(11, 56, 7, 4, INK);
      p.rect(30, 57, 5, 2, MID); p.frame(29, 56, 7, 4, INK);
      p.rect(8, 84, 6, 10, INK); p.rect(34, 84, 6, 10, INK);
      p.disc(13, 94, 2, INK); p.disc(35, 94, 2, INK);
      if (a === "card") {
        if (t < 260) drop = 6 - Math.round(6 * t / 260);
        deskCard(p, 82, 55 + drop, 19, 11);
        armBend(p, x - 14, 56, 108, 60, 100, 62, PAPER);
        restArm(p, x + 4, 66);
      } else if (a === "tag") {
        claimTag(p, 82, 56, 16, 11);
        /* the same tag already tied to the suitcase's handle */
        p.line(32, 40, 40, 47, INK);
        p.rect(40, 46, 13, 9, PAPER); p.frame(40, 46, 13, 9, INK);
        p.disc(42, 49, 1, INK);
        p.rect(44, 49, 5, 2, DARK); p.rect(41, 52, 10, 1, MID);
        armBend(p, x - 14, 56, 108, 60, 100, 62, PAPER);
        restArm(p, x + 4, 66);
      } else { restArm(p, x - 20, 66); restArm(p, x + 4, 66); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 3-3 the Kyoto inn: the genkan step, the paper doors, the landlady in a kimono ---- */
  S.ryokan = {
    acts: ["slippers", "bow"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 134, k, j, m, top, hx;
      p.rect(0, 0, 160, 96, PAPER);
      /* the beam over the door, then the two paper sliding doors and their lattice */
      p.rect(0, 0, 160, 6, DARK); p.rect(0, 5, 160, 1, INK);
      p.rect(4, 6, 106, 60, PAPER); p.frame(4, 6, 106, 60, INK);
      for (k = 0; k < 2; k++) {
        j = k ? 57 : 6;
        p.rect(j, 8, 51, 56, PAPER); p.frame(j, 8, 51, 56, INK);
        p.rect(j, 35, 51, 2, INK);
        for (m = 0; m < 6; m++) p.rect(j + 7 + m * 7, 9, 1, 55, MID);
        for (m = 0; m < 5; m++) p.rect(j + 1, 14 + m * 12, 49, 1, MID);
        p.rect(j + 2, 44, 47, 1, DARK);
      }
      /* the dark wooden wall at the right */
      p.rect(110, 6, 50, 80, DARK);
      p.rect(110, 6, 2, 80, INK); p.rect(110, 6, 50, 1, INK);
      for (k = 1; k < 4; k++) p.rect(110 + k * 12, 8, 1, 76, MID);
      /* the raised wooden floor, its lip, the step's face and the stone below */
      p.rect(0, 66, 160, 8, MID); p.frame(-1, 65, 162, 10, INK);
      for (k = 1; k < 9; k++) p.rect(k * 18, 66, 1, 8, DARK);
      p.rect(0, 74, 160, 12, DARK);
      for (k = 0; k < 11; k++) p.rect(4 + k * 14, 75, 1, 10, MID);
      p.rect(0, 86, 160, 10, PAPER); p.dither(0, 86, 160, 10, MID, 4);
      p.rect(0, 86, 160, 1, INK);
      ellipse(p, 74, 91, 12, 4, MID);
      ellipse(p, 74, 90, 11, 3, PAPER);
      /* the slippers set out on the floor's lip when they are offered */
      if (a === "slippers") {
        for (k = 0; k < 2; k++) {
          j = 74 + k * 16;
          ellipse(p, j, 70, 8, 5, INK);
          ellipse(p, j, 69, 7, 4, PAPER);
          ellipse(p, j + 1, 70, 4, 2, MID);
          p.rect(j - 6, 65, 13, 2, DARK);
          p.rect(j - 6, 65, 13, 1, INK);
        }
      }
      /* the landlady: the kimono's collar and obi, her hands folded when she bows */
      top = a === "bow" ? 62 : 54;
      hx = a === "bow" ? x - 4 : x;
      if (a === "bow") person(p, hx, 44, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      else person(p, hx, 36, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      p.line(hx - 6, top + 1, hx, top + 9, INK);
      p.line(hx + 6, top + 1, hx, top + 9, INK);
      p.rect(hx - 14, top + 12, 29, 5, DARK);
      p.rect(hx - 14, top + 14, 29, 1, MID);
      if (a === "bow") {
        armTo(p, hx - 14, top + 2, hx - 4, top + 8, PAPER, true);
        armTo(p, hx + 14, top + 2, hx + 4, top + 8, PAPER, true);
        p.rect(hx - 5, top + 4, 11, 7, PAPER); p.frame(hx - 5, top + 4, 11, 7, INK);
        p.line(hx, top + 5, hx, top + 9, INK);
      } else if (a === "slippers") {
        armBend(p, hx - 14, 57, hx - 24, 62, hx - 36, 64, PAPER);
        armTo(p, hx + 14, 57, hx + 21, 78, PAPER);
      } else {
        armTo(p, hx - 14, 57, hx - 17, 78, PAPER);
        armTo(p, hx + 14, 57, hx + 22, 78, PAPER);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

})(Scenes);
