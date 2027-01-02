/* English travel: unit 3's scenes (the hotel lobby and a room) and the things handed over there (a key card,
   towels, a pillow, a bag tag), drawn in code into the same 160 x 96 buffer of the four tones as src/scenes.js.
   MIT License. ES5. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;

  /* the room number the key card carries: a high floor gets 1204, a low one 304 */
  function roomOf(picks) { return picks && picks.floor === "low" ? "304" : "1204"; }

  /* a key card in a paper sleeve, small enough for a hand (19 x 13) */
  function keySmall(p, x, y, picks) {
    p.box(x, y, 19, 13, PAPER);
    p.rect(x + 1, y + 1, 17, 3, MID);
    p.digits(roomOf(picks), x + 2, y + 7, INK);
  }
  /* the claim ticket in the clerk's hand: a bag tag with its number and a hole */
  function tagSmall(p, x, y) {
    p.box(x, y, 16, 11, PAPER);
    p.rect(x + 1, y + 1, 14, 2, MID);
    p.digits("27", x + 3, y + 5, INK);
    p.disc(x + 2, y + 1, 1, INK);
  }
  /* a suitcase standing on the floor, its handle up: 26 wide, 27 tall */
  function suitcase(p, x, y, c) {
    p.rect(x, y - 24, 26, 24, c === undefined ? DARK : c);
    p.frame(x, y - 24, 26, 24, INK);
    p.rect(x + 3, y - 21, 20, 2, MID);
    p.rect(x + 8, y - 27, 10, 4, INK); p.rect(x + 10, y - 26, 6, 2, MID);
    p.rect(x + 4, y - 18, 3, 3, PAPER); p.rect(x + 19, y - 18, 3, 3, PAPER);
    p.rect(x + 2, y - 8, 22, 1, INK);
  }
  /* the bed's close-up for the room's serve: a calm sheet, the blanket's edge at the bottom */
  function tableBed(p) {
    p.rect(0, 0, 160, 96, PAPER);
    p.dither(0, 0, 160, 72, MID, 4);
    p.rect(0, 72, 160, 24, MID);
    p.rect(0, 72, 160, 1, INK);
    p.rect(0, 84, 160, 1, DARK);
    p.dither(0, 76, 160, 8, DARK, 2);
    p.rect(0, 92, 160, 4, DARK); p.rect(0, 91, 160, 1, INK);
  }

  /* ---- the lobby: the front desk, the clerk on the right, the key rack, the bell, a window ---- */
  S.lobby = {
    acts: ["card", "bags", "tag", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var smile = picks.stay === "bed";
      if (a === "serve") { K.tableCounter(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 60, MID, 4);
      p.rect(0, 60, 160, 1, INK);
      /* the window with the street, and a framed picture beside it */
      K.street(p, 6, 12, 34, 28);
      p.box(50, 12, 22, 16, DARK);
      p.line(53, 26, 59, 18, PAPER); p.line(59, 18, 68, 26, PAPER);
      /* the key card rack behind the desk, with a little light that blinks */
      p.box(74, 36, 32, 22, DARK);
      p.rect(76, 38, 28, 18, MID);
      for (var r = 0; r < 2; r++) for (var c = 0; c < 4; c++) {
        p.rect(77 + c * 7, 39 + r * 8, 5, 6, PAPER);
        p.rect(78 + c * 7, 40 + r * 8, 3, 1, DARK);
      }
      if (Math.floor((t || 0) / 700) % 2 === 0) p.dot(104, 38, PAPER);
      /* the clerk behind the desk; a very good stay earns a beam and stars */
      var bx = 132;
      K.person(p, bx, 30, { hair: "bun", shirt: PAPER, apron: DARK, mood: smile ? "beam" : "" }, t, s.talk);
      if (smile) K.stars(p, bx, 30, t);
      /* the desk in front: an ink edge, a dark front with a mid grain */
      p.rect(0, 62, 160, 3, INK);
      p.rect(0, 65, 160, 31, DARK);
      p.dither(0, 68, 160, 28, MID, 4);
      p.rect(0, 65, 160, 1, MID);
      /* the bell on the counter, in the middle band */
      K.ellipse(p, 62, 58, 7, 3, INK); K.ellipse(p, 62, 57, 6, 2, MID);
      p.rect(60, 53, 5, 2, INK); p.dot(62, 52, PAPER);
      /* the suitcases by the desk: one, and a second once the bags come down */
      suitcase(p, 8, 94);
      if (a === "bags") suitcase(p, 34, 94, MID);
      /* the clerk's hands: a key card, a tag, or resting on the desk */
      if (a === "card") {
        K.reach(p, bx - 14, 80, 52);
        keySmall(p, 71, 46, picks);
      } else if (a === "tag") {
        K.reach(p, bx - 14, 80, 52);
        tagSmall(p, 72, 47);
      } else {
        K.restArm(p, bx - 19, 63);
      }
      K.restArm(p, bx + 14, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the room: the bed and the bedside phone, the door on the right, the housekeeper at the knock ---- */
  S.room = {
    acts: ["phone", "knock", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var pillow = picks.need === "pillow";
      if (a === "serve") { tableBed(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 64, MID, 4);
      p.rect(0, 64, 160, 1, INK);
      p.rect(0, 64, 160, 32, MID);
      p.dither(0, 66, 160, 30, DARK, 4);
      /* the window at the left, its curtain swaying a little */
      K.street(p, 8, 12, 32, 26);
      var sway = Math.round(Math.sin((t || 0) / 620) * 2);
      p.rect(2, 9, 4, 34, DARK); p.rect(4 + sway, 9, 2, 34, MID);
      p.rect(42, 9, 3, 34, DARK);
      /* a small framed picture */
      p.box(52, 14, 18, 12, DARK); p.rect(54, 16, 14, 8, MID);
      /* the bed on the left */
      p.rect(2, 36, 8, 40, DARK); p.frame(2, 36, 8, 40, INK);
      p.rect(10, 52, 58, 16, PAPER); p.frame(10, 52, 58, 16, INK);
      p.rect(10, 62, 58, 6, MID); p.dither(11, 63, 56, 5, DARK, 2);
      p.rect(14, 44, 24, 9, PAPER); p.frame(14, 44, 24, 9, INK); p.rect(16, 46, 20, 2, MID);
      p.rect(10, 68, 4, 26, DARK); p.rect(64, 68, 4, 26, DARK);
      /* the bedside table in the middle, with the phone */
      p.rect(76, 58, 30, 3, INK); p.rect(78, 61, 26, 33, DARK);
      p.rect(80, 63, 22, 2, MID);
      /* the phone: the handset lifts and a light blinks while the call is on */
      if (a === "phone") {
        p.box(79, 48, 18, 9, INK); p.rect(81, 50, 14, 4, MID);
        for (var kx = 0; kx < 3; kx++) for (var ky = 0; ky < 2; ky++) p.dot(83 + kx * 4, 51 + ky * 2, PAPER);
        p.box(79, 43, 15, 4, PAPER); p.frame(79, 43, 15, 4, INK);
        p.line(94, 45, 97, 41, INK);
        var on = Math.floor((t || 0) / 360) % 2 === 0;
        p.rect(97, 39, 2, 1, on ? PAPER : MID);
        p.line(100, 38, 103, 35, on ? PAPER : MID);
        p.line(100, 41, 104, 41, on ? PAPER : MID);
        p.line(100, 44, 103, 47, on ? PAPER : MID);
      } else {
        p.box(80, 49, 17, 8, INK); p.rect(82, 51, 13, 3, MID);
        p.box(80, 45, 13, 4, PAPER); p.frame(80, 45, 13, 4, INK);
        p.rect(96, 46, 1, 5, INK);
        if (Math.floor((t || 0) / 900) % 2 === 0) p.dot(98, 46, PAPER);
      }
      /* the door on the right: shut, or open for the housekeeper */
      if (a === "knock") {
        p.rect(112, 12, 48, 80, PAPER);
        p.rect(112, 12, 48, 1, INK); p.rect(112, 91, 48, 1, INK);
        p.rect(112, 12, 3, 80, INK); p.rect(157, 12, 3, 80, INK);
        p.rect(118, 15, 36, 2, DARK);
        K.person(p, 136, 30, { hair: "long", shirt: MID }, t, s.talk);
        K.reach(p, 122, 106, 58);
        if (pillow) {
          K.ellipse(p, 104, 55, 9, 6, INK);
          K.ellipse(p, 104, 56, 8, 5, PAPER);
          K.ellipse(p, 104, 57, 6, 3, MID);
        } else {
          p.box(96, 51, 17, 10, PAPER); p.frame(96, 51, 17, 10, INK);
          p.rect(97, 53, 15, 1, MID); p.rect(97, 56, 15, 1, MID); p.rect(97, 58, 15, 1, MID);
        }
        p.rect(0, 92, 160, 4, DARK);
      } else {
        p.rect(116, 14, 40, 78, DARK);
        p.frame(116, 14, 40, 78, INK);
        p.rect(120, 18, 32, 30, MID); p.rect(120, 52, 32, 36, MID);
        p.dither(120, 18, 32, 30, DARK, 4);
        p.disc(148, 56, 2, PAPER);
        p.rect(135, 21, 3, 3, INK); p.rect(136, 22, 1, 1, PAPER);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- what the clerk or the housekeeper hands over, in the serve close-up ---- */
  S.dishes["key card"] = {
    zh: "房卡", w: 48, h: 32,
    draw: function (p, cx, base, t, picks) {
      var x = cx - 18;
      /* the card itself, standing out of the sleeve */
      p.rect(x, base - 32, 36, 14, PAPER); p.frame(x, base - 32, 36, 14, INK);
      p.rect(x + 3, base - 29, 12, 2, MID);
      p.rect(x + 3, base - 25, 22, 1, DARK);
      p.disc(x + 29, base - 27, 2, MID);
      /* the sleeve, with the room number */
      p.box(cx - 22, base - 22, 44, 22, PAPER);
      p.rect(cx - 22, base - 22, 44, 4, MID);
      p.rect(cx - 21, base - 21, 42, 1, PAPER);
      p.digits(roomOf(picks), cx - 8, base - 14, INK);
      p.disc(cx - 16, base - 11, 2, DARK);
      p.rect(cx - 17, base - 10, 3, 4, DARK);
    }
  };
  S.dishes["towels"] = {
    zh: "毛巾", w: 48, h: 34,
    draw: function (p, cx, base) {
      for (var i = 0; i < 3; i++) {
        var y = base - 10 - i * 8, half = 20 - i * 2;
        p.box(cx - half, y - 8, half * 2, 8, PAPER);
        p.rect(cx - half + 2, y - 6, half * 2 - 4, 1, MID);
        p.rect(cx - half + 2, y - 3, half * 2 - 4, 1, MID);
      }
      p.rect(cx - 18, base - 32, 36, 1, MID);
    }
  };
  S.dishes["pillow"] = {
    zh: "枕头", w: 48, h: 32,
    draw: function (p, cx, base) {
      K.ellipse(p, cx, base - 14, 23, 13, INK);
      K.ellipse(p, cx, base - 15, 22, 12, PAPER);
      K.ellipse(p, cx, base - 16, 19, 9, MID);
      p.dither(cx - 18, base - 20, 36, 9, PAPER, 4);
      p.line(cx - 18, base - 8, cx + 18, base - 8, DARK);
      p.dot(cx - 10, base - 18, PAPER); p.dot(cx + 8, base - 12, PAPER);
      p.rect(cx - 20, base - 25, 4, 6, MID); p.rect(cx + 16, base - 25, 4, 6, MID);
    }
  };
  S.dishes["claim tag"] = {
    zh: "寄存牌", w: 40, h: 44,
    draw: function (p, cx, base) {
      var x = cx - 19, y = base - 38;
      p.rect(x, y, 38, 36, PAPER); p.frame(x, y, 38, 36, INK);
      p.rect(x + 3, y + 3, 22, 2, INK);
      p.rect(x + 3, y + 8, 30, 1, MID);
      p.rect(x + 3, y + 11, 26, 1, MID);
      p.rect(x + 3, y + 16, 30, 1, INK);
      p.digits("27", x + 12, y + 21, INK);
      p.rect(x + 3, y + 30, 20, 1, MID);
      /* the punched hole and its short string */
      p.disc(cx, y - 3, 3, INK); p.disc(cx, y - 3, 2, MID);
      p.line(cx + 2, y - 3, cx + 10, y + 1, INK);
      p.line(cx + 3, y - 2, cx + 11, y + 2, DARK);
    }
  };
})(Scenes);
