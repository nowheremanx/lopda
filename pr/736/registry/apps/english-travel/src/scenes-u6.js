/* English travel: unit 6's scenes (the pharmacy, the lost-and-found desk, the street corner and the
   phone call), drawn in code into the same 160 x 96 four-tone buffer as unit 4. MIT License. ES5. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;

  function pickOf(picks, key, fallback) {
    return picks && picks[key] ? picks[key] : fallback;
  }

  /* a small brown medicine box on a shelf, 8 wide, its bottom at y */
  function medBox(p, x, y, fill) {
    p.box(x, y - 9, 8, 9, fill);
    p.rect(x + 2, y - 6, 4, 1, fill === DARK ? PAPER : DARK);
    p.rect(x + 2, y - 4, 3, 1, fill === DARK ? MID : MID);
  }

  /* a folded umbrella leaning on the shelf, top at y */
  function umbrella(p, x, y) {
    p.line(x, y, x, y + 24, INK);
    p.rect(x - 2, y + 6, 5, 12, PAPER); p.dither(x - 2, y + 6, 5, 12, DARK, 2);
    p.line(x - 2, y + 6, x, y + 2, INK); p.line(x + 2, y + 6, x, y + 2, INK);
    p.line(x, y + 24, x, y + 27, INK); p.line(x, y + 27, x + 3, y + 27, INK); p.line(x + 3, y + 27, x + 3, y + 25, INK);
  }

  /* a sun hat on the shelf, its brim's centre at (cx, y) */
  function hat(p, cx, y) {
    K.ellipse(p, cx, y, 13, 3, INK); K.ellipse(p, cx, y - 1, 12, 2, PAPER);
    K.ellipse(p, cx, y - 7, 7, 6, INK); K.ellipse(p, cx, y - 8, 6, 5, PAPER);
    p.rect(cx - 6, y - 6, 13, 2, DARK);
  }

  /* a pair of glasses at (cx, y) */
  function glasses(p, cx, y) {
    p.disc(cx - 5, y, 4, INK); p.disc(cx - 5, y, 2, PAPER);
    p.disc(cx + 5, y, 4, INK); p.disc(cx + 5, y, 2, PAPER);
    p.line(cx - 1, y, cx + 1, y, INK); p.line(cx - 9, y - 1, cx - 12, y - 3, INK); p.line(cx + 9, y - 1, cx + 12, y - 3, INK);
  }

  /* a phone handset held at the ear, 5 x 10, top left at (x, y) */
  function handset(p, x, y) {
    p.rect(x, y, 5, 10, INK);
    p.rect(x - 1, y, 3, 3, DARK); p.rect(x + 3, y + 7, 3, 3, DARK);
    p.rect(x + 1, y + 3, 3, 4, MID);
  }

  /* the little arcs a ringing phone gives off, at (x, y), blinking */
  function rings(p, x, y, t, right) {
    if (Math.floor(t / 300) % 2) return;
    var d = right ? 1 : -1;
    p.line(x + d * 4, y - 4, x + d * 7, y - 6, INK);
    p.line(x + d * 5, y, x + d * 9, y, INK);
    p.line(x + d * 4, y + 4, x + d * 7, y + 6, INK);
  }

  /* ---- 6-1 the pharmacy: shelves of boxes, a cross sign, the pharmacist in a white coat ---- */
  var pharmacy = {
    acts: ["shelf", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      /* the medicine, close up: the counter from just above, the box or the drops set down on it */
      if (a === "serve") { K.tableCounter(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 64, MID, 4);
      p.rect(0, 76, 160, 20, MID); p.dither(0, 76, 160, 20, DARK, 4);
      /* three shelves of medicine boxes on the left */
      [26, 44, 62].forEach(function (y) { p.rect(3, y, 74, 2, DARK); p.rect(3, y + 2, 74, 1, INK); });
      for (var r = 0; r < 3; r++) {
        var y0 = 14 + r * 18;
        for (var c = 0; c < 7; c++) medBox(p, 5 + c * 10, y0 + 11, c % 3 === 0 ? DARK : c % 3 === 1 ? MID : PAPER);
      }
      /* the green-cross sign, its cross blinking in two tones */
      p.box(84, 12, 24, 22, PAPER);
      var cross = Math.floor(t / 800) % 2 ? MID : DARK;
      p.rect(94, 16, 4, 14, cross); p.rect(89, 21, 14, 4, cross);
      /* the pharmacist behind the counter, in a white coat */
      K.person(p, 132, 30, { hair: "short", shirt: PAPER }, t, s.talk);
      p.rect(127, 53, 7, 3, DARK); p.rect(129, 52, 3, 1, DARK); p.rect(130, 54, 1, 1, PAPER);  /* the badge */
      /* the till on the left of the counter, its light on */
      p.box(8, 54, 24, 12, DARK); p.rect(11, 57, 18, 5, MID);
      p.rect(22, 58, 6, 1, PAPER);
      p.rect(31, 55, 2, 2, Math.floor(t / 600) % 2 ? PAPER : MID);
      /* the counter across the front */
      p.rect(0, 66, 160, 3, PAPER); p.rect(0, 66, 160, 1, INK);
      p.rect(0, 69, 160, 27, DARK); p.dither(0, 69, 160, 27, INK, 4);
      p.rect(0, 93, 160, 3, INK);
      for (var x = 6; x < 160; x += 34) p.frame(x, 75, 28, 14, MID);
      p.box(48, 60, 20, 6, PAPER); p.rect(51, 62, 14, 1, DARK); p.rect(51, 64, 9, 1, DARK);  /* a leaflet */
      if (a === "shelf") {
        /* the pharmacist reaches to the shelf for a box */
        K.reach(p, 118, 96, 50);
        p.box(90, 43, 11, 9, PAPER); p.rect(92, 46, 5, 1, DARK); p.rect(92, 48, 7, 1, DARK);
      } else {
        K.restArm(p, 113, 67);
      }
      K.restArm(p, 147, 67);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-2 the museum's lost-and-found desk: a shelf of found things, the guard ---- */
  var desk = {
    acts: ["search", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      if (a === "serve") { K.tableCounter(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 64, MID, 4);
      /* the lost-and-found sign: a magnifier on a card */
      p.box(46, 8, 28, 22, PAPER);
      p.disc(57, 17, 5, DARK); p.disc(57, 17, 3, PAPER);
      p.line(61, 21, 66, 26, DARK); p.line(62, 22, 67, 27, DARK);
      /* the shelf and what people left behind */
      p.rect(2, 46, 102, 2, DARK); p.rect(2, 48, 102, 1, INK);
      umbrella(p, 13, 18);
      hat(p, 40, 44);
      glasses(p, 74, 40);
      p.box(88, 32, 13, 13, MID); p.rect(90, 35, 9, 1, PAPER); p.rect(90, 38, 6, 1, PAPER);  /* a box of things */
      /* the guard, and the desk in front */
      K.person(p, 132, 30, { hair: "cap", cap: DARK, shirt: MID }, t, s.talk);
      p.rect(125, 52, 8, 3, PAPER); p.rect(125, 52, 8, 1, INK);  /* the badge */
      p.rect(0, 62, 160, 3, PAPER); p.rect(0, 62, 160, 1, INK);
      p.rect(0, 65, 160, 31, DARK); p.dither(0, 65, 160, 31, INK, 4);
      p.rect(0, 93, 160, 3, INK);
      /* a bell and a clipboard on the desk */
      K.ellipse(p, 22, 60, 6, 5, INK); K.ellipse(p, 22, 60, 5, 4, PAPER);
      p.rect(16, 60, 13, 2, INK); p.rect(18, 59, 9, 1, MID); p.dot(22, 54, INK);
      p.box(40, 53, 20, 9, PAPER); p.rect(43, 55, 14, 1, DARK); p.rect(43, 58, 9, 1, DARK);
      K.restArm(p, 113, 63);
      K.restArm(p, 147, 63);
      if (a === "search") {
        /* the magnifier sweeps along the shelf while the guard looks */
        var mx = 48 + Math.round(Math.sin(t / 620) * 38), my = 36 + Math.round(Math.sin(t / 830) * 6);
        p.disc(mx, my, 6, INK); p.disc(mx, my, 4, PAPER);
        p.line(mx + 4, my + 4, mx + 9, my + 9, INK);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-3 the street corner: the shops behind, the street sign, the officer, your dead phone ---- */
  var corner = {
    acts: ["phone", "point"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var map = pickOf(picks, "ask", "north") === "map";
      p.rect(0, 0, 160, 60, PAPER); p.dither(0, 0, 160, 14, MID, 4);
      /* the buildings across the street, their windows lit */
      p.rect(0, 14, 42, 40, DARK);
      for (var wy = 19; wy < 50; wy += 7) for (var wx = 4; wx < 38; wx += 8) if ((wx + wy) % 3) p.rect(wx, wy, 4, 4, MID);
      p.rect(42, 22, 26, 32, MID);
      for (wy = 27; wy < 50; wy += 7) for (wx = 45; wx < 65; wx += 7) p.rect(wx, wy, 4, 4, PAPER);
      /* the coffee shop on the left, with its awning */
      p.rect(4, 28, 44, 26, PAPER); p.frame(4, 28, 44, 26, INK);
      for (var st2 = 0; st2 < 6; st2++) p.rect(4 + st2 * 8, 28, 4, 5, st2 % 2 ? MID : DARK);
      for (st2 = 0; st2 < 6; st2++) p.rect(4 + st2 * 8, 33, 4, 1, INK);
      p.rect(9, 38, 18, 12, MID); p.dither(9, 38, 18, 12, DARK, 4); p.frame(9, 38, 18, 12, INK);
      p.rect(31, 38, 13, 16, DARK); p.rect(33, 41, 9, 6, MID);
      /* the 47th Street plate on the wall above it */
      p.box(8, 15, 34, 11, PAPER); p.digits("47", 11, 17, DARK);
      p.rect(21, 19, 18, 1, DARK); p.rect(21, 22, 12, 1, DARK);
      /* the sidewalk */
      p.rect(0, 58, 160, 38, MID); p.dither(0, 58, 160, 38, PAPER, 4);
      p.rect(0, 58, 160, 1, INK); p.rect(0, 74, 160, 1, DARK);
      /* the officer in the cap */
      K.person(p, 132, 28, { hair: "cap", cap: INK, shirt: DARK }, t, s.talk);
      p.rect(129, 50, 7, 2, PAPER);                 /* the collar */
      p.rect(124, 55, 8, 3, PAPER); p.rect(124, 55, 8, 1, INK);  /* the badge */
      p.rect(132, 52, 1, 7, MID);                   /* the tie */
      if (a !== "point") { p.box(114, 62, 5, 7, MID); p.box(147, 62, 5, 7, MID); }  /* the hands at his sides */
      /* your phone, held up, its battery dead; it blinks while you show it */
      p.rect(53, 62, 23, 5, MID); p.frame(53, 62, 23, 5, INK);   /* the hand */
      p.box(56, 36, 18, 26, PAPER);
      p.rect(58, 39, 14, 20, MID);
      p.rect(61, 45, 7, 4, PAPER); p.rect(68, 46, 1, 2, PAPER);  /* the battery, empty */
      if (a !== "phone" || Math.floor(t / 650) % 2 === 0) {
        p.line(62, 45, 67, 49, INK); p.line(67, 45, 62, 49, INK);
      }
      p.rect(63, 62, 4, 1, INK);
      if (a === "point") {
        /* the officer points up the block, or draws the way on your map */
        K.reach(p, 118, map ? 104 : 88, 52);
        if (map) {
          p.box(78, 42, 27, 17, PAPER);
          p.dither(80, 44, 23, 13, MID, 2);
          p.line(82, 55, 90, 49, INK); p.line(90, 49, 97, 51, INK);
          p.rect(89, 48, 2, 2, INK);
          p.line(103, 57, 99, 53, INK);
        } else {
          p.line(84, 52, 76, 52, INK); p.line(76, 52, 79, 49, INK); p.line(76, 52, 79, 55, INK);
        }
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 6-4 the phone call: your hotel window on the left, the restaurant host and the book on the right ---- */
  var phone = {
    acts: ["ring", "write"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var party = pickOf(picks, "party", "two") === "four" ? "4" : "2";
      /* your room, with the window and the street */
      p.rect(0, 0, 63, 96, PAPER); p.dither(0, 0, 63, 60, MID, 4);
      K.street(p, 7, 13, 38, 24);
      K.person(p, 27, 46, { hair: "long", shirt: MID }, t, false);
      handset(p, 38, 40);
      p.rect(6, 66, 52, 1, DARK); p.rect(6, 68, 52, 28, MID); p.dither(6, 68, 52, 28, DARK, 4);
      /* the restaurant, with its picture and its hanging lamp */
      p.rect(64, 0, 96, 96, PAPER); p.dither(64, 0, 96, 60, MID, 4);
      p.box(78, 10, 24, 16, DARK); p.line(80, 23, 88, 15, MID); p.line(88, 15, 99, 23, MID);
      p.line(112, 0, 112, 4, INK); p.rect(107, 4, 11, 2, INK); p.rect(105, 6, 15, 3, DARK);
      K.person(p, 128, 30, { hair: "bun", shirt: PAPER }, t, s.talk);
      p.rect(123, 50, 6, 2, DARK);       /* a name badge */
      handset(p, 138, 33);
      /* the desk and the booking book */
      p.rect(64, 64, 96, 3, INK);
      p.rect(64, 67, 96, 29, DARK); p.dither(64, 67, 96, 29, INK, 4);
      p.rect(64, 93, 96, 3, INK);
      p.box(82, 50, 33, 16, PAPER);
      p.line(98, 50, 98, 65, INK);
      p.digits(party, 88, 54, INK);
      p.rect(88, 61, 8, 1, MID);
      p.rect(101, 54, 10, 1, MID); p.rect(101, 57, 8, 1, MID); p.rect(101, 60, 9, 1, MID);
      if (a === "ring") {
        rings(p, 40, 42, t, true);
        rings(p, 139, 36, t, true);
      }
      if (a === "write") {
        K.reach(p, 118, 104, 58);
        p.line(105, 58, 101, 54, INK);
        p.line(104, 57, 101, 54, MID);
      } else {
        K.restArm(p, 143, 65);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* a bottle of pills with a label and a loose tablet (the headache close-up) */
  function pills(p, x, y) {
    p.rect(x - 9, y - 38, 19, 5, DARK); p.frame(x - 9, y - 38, 19, 5, INK);
    p.rect(x - 7, y - 33, 15, 2, MID);                       /* the neck */
    p.rect(x - 14, y - 31, 29, 31, PAPER); p.frame(x - 14, y - 31, 29, 31, INK);
    p.rect(x - 12, y - 26, 25, 17, PAPER); p.frame(x - 12, y - 26, 25, 17, MID);
    p.rect(x - 9, y - 23, 19, 1, DARK); p.rect(x - 9, y - 20, 13, 1, DARK);
    p.rect(x - 5, y - 18, 9, 2, DARK); p.rect(x - 2, y - 21, 2, 8, DARK);
    p.disc(x + 18, y - 4, 4, INK); p.disc(x + 18, y - 4, 3, PAPER); p.line(x + 15, y - 4, x + 21, y - 4, MID);
  }
  /* a round tin of throat drops, two lozenges loose beside it (the sore-throat close-up) */
  function throatDrops(p, x, y) {
    K.ellipse(p, x - 4, y - 3, 15, 2, INK);                  /* the tin's foot */
    p.rect(x - 16, y - 18, 32, 16, PAPER); p.frame(x - 16, y - 18, 32, 16, INK);
    p.rect(x - 16, y - 10, 32, 6, DARK);                     /* the label band */
    p.rect(x - 3, y - 8, 7, 2, PAPER); p.rect(x - 1, y - 11, 2, 7, PAPER);  /* a cross on it */
    K.ellipse(p, x - 4, y - 19, 15, 4, INK);
    K.ellipse(p, x - 4, y - 19, 14, 3, PAPER);
    K.ellipse(p, x - 4, y - 20, 11, 2, MID);
    p.disc(x + 16, y - 6, 4, INK); p.disc(x + 16, y - 6, 3, PAPER); p.line(x + 13, y - 6, x + 19, y - 6, MID);
    p.disc(x + 18, y - 14, 3, INK); p.disc(x + 18, y - 14, 2, PAPER);
  }
  /* a small shoulder bag with a strap and a flap, in the colour the learner said (black = DARK, blue = MID) */
  function bag(p, x, y, picks) {
    var body = pickOf(picks, "bag-color", "black") === "blue" ? MID : DARK;
    p.line(x - 9, y - 26, x - 2, y - 36, INK); p.line(x + 9, y - 26, x + 2, y - 36, INK);
    p.rect(x - 11, y - 26, 23, 3, INK);
    p.rect(x - 18, y - 24, 37, 24, body); p.frame(x - 18, y - 24, 37, 24, INK);
    p.rect(x - 18, y - 24, 37, 8, body === DARK ? MID : DARK); p.frame(x - 18, y - 24, 37, 8, INK);
    p.rect(x - 4, y - 17, 9, 3, body === DARK ? PAPER : DARK);       /* the buckle */
    p.rect(x - 3, y - 16, 7, 1, body === DARK ? DARK : PAPER);
    p.dither(x - 16, y - 13, 33, 11, body === DARK ? MID : PAPER, 4);
  }

  S.pharmacy = pharmacy;
  S.desk = desk;
  S.corner = corner;
  S.phone = phone;
  S.dishes["pills"] = { zh: "药片", w: 46, h: 38, draw: function (p, x, y) { pills(p, x, y); } };
  S.dishes["throat drops"] = { zh: "润喉糖", w: 46, h: 32, draw: function (p, x, y) { throatDrops(p, x, y); } };
  S.dishes["bag"] = { zh: "包", w: 44, h: 38, draw: function (p, x, y, t, picks) { bag(p, x, y, picks); } };
})(Scenes);
