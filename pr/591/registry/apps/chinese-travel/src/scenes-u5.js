/* Chinese for travel: unit 5's scenes (shopping: a corner shop, a market stall, a tea and silk shop by Yu Garden,
   a clothes shop's fitting room). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four
   tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armBend = K.armBend, ellipse = K.ellipse, steam = K.steam;

  function pickOf(picks, key, first) { return picks && picks[key] ? picks[key] : first; }
  /* a counter across the foot of the picture, its top at y */
  function counter(p, y) {
    p.rect(0, y, 160, 4, PAPER); p.frame(-1, y - 1, 161, 6, INK);
    p.rect(0, y + 4, 160, 96 - y - 4, DARK); p.rect(0, 94, 160, 2, INK);
    for (var k = 0; k < 9; k++) p.rect(6 + k * 18, y + 8, 1, 92 - y - 8, MID);
  }
  /* a water bottle standing at (x, base) */
  function bottle(p, x, base) {
    p.box(x, base - 14, 6, 14, PAPER); p.rect(x + 1, base - 16, 4, 2, INK); p.rect(x, base - 9, 6, 3, MID);
  }
  /* a steamed bun on a paper square: a dome with the pleats on top */
  function bun(p, x, y) {
    ellipse(p, x, y, 6, 4, INK); ellipse(p, x, y - 1, 5, 3, PAPER);
    p.dot(x, y - 4, INK); p.line(x, y - 4, x - 2, y - 2, MID); p.line(x, y - 4, x + 2, y - 2, MID);
  }

  /* ---- 5-1 the corner shop: shelves of snacks, the drinks fridge, the clerk at the till with a steamer of buns
     and a pot of tea eggs; fridge lights the fridge with the water; counter lays our things by the till (the bun or
     the egg as picked); bag puts them in a bag when we took one ---- */
  var store = {
    acts: ["fridge", "counter", "bag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 132, k, j;
      var food = pickOf(picks, "food", "bun"), bag = pickOf(picks, "bag", "no");
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 6, MID); p.rect(0, 6, 160, 1, INK);
      /* the fridge on the left: glass doors, rows of bottles, lit when we look */
      p.box(4, 10, 48, 52, a === "fridge" ? PAPER : MID);
      p.rect(27, 10, 2, 52, INK);
      for (j = 0; j < 3; j++) {
        p.rect(6, 26 + j * 16, 44, 1, DARK);
        for (k = 0; k < 6; k++) bottle(p, 8 + k * 7 + (k > 2 ? 3 : 0), 26 + j * 16);
      }
      if (a === "fridge") { p.line(8, 58, 18, 14, PAPER); p.frame(4, 10, 48, 52, INK); p.rect(6, 8, 44, 2, PAPER); }
      /* shelves of packets in the middle */
      for (j = 0; j < 3; j++) {
        p.rect(58, 22 + j * 14, 40, 2, DARK);
        for (k = 0; k < 5; k++) p.box(60 + k * 8, 13 + j * 14, 6, 9, (k + j) % 2 ? MID : PAPER);
      }
      person(p, x, 36, { hair: "short", shirt: MID, apron: DARK }, t, s.talk);
      counter(p, 62);
      /* the steamer of buns and the pot of tea eggs on the counter */
      p.box(100, 48, 22, 14, MID); p.rect(100, 48, 22, 3, PAPER); p.rect(102, 52, 18, 8, PAPER);
      bun(p, 106, 58); bun(p, 116, 58);
      steam(p, 106, 46, t, MID);
      p.box(78, 52, 16, 10, INK); ellipse(p, 86, 52, 8, 2, DARK); p.disc(83, 52, 2, MID); p.disc(89, 52, 2, MID);
      if (a === "counter" || a === "bag") {
        /* the till's scanner beam, our water and food on the counter */
        p.box(60, 54, 14, 8, DARK); p.rect(62, 52, 10, 2, a === "counter" && Math.floor(t / 200) % 2 ? PAPER : MID);
        if (a === "bag" && bag === "yes") {
          p.box(34, 40, 22, 22, PAPER); p.rect(38, 36, 2, 5, INK); p.rect(50, 36, 2, 5, INK); p.rect(38, 36, 14, 1, INK);
          p.rect(36, 46, 18, 1, MID);
        } else {
          bottle(p, 36, 62);
          if (food === "egg") { ellipse(p, 50, 58, 4, 3, INK); ellipse(p, 50, 58, 3, 2, DARK); p.line(48, 57, 52, 59, MID); }
          else bun(p, 50, 60);
        }
      }
      restArm(p, x - 20, 61); restArm(p, x + 6, 61);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-2 a market stall: an awning, bags hung on a rack, the vendor; walk shows us turning to go (the stall
     slides right), bag has the vendor holding the bag out ---- */
  function handbag(p, x, y, c) {
    p.box(x, y + 6, 16, 12, c); p.line(x + 3, y + 6, x + 5, y, INK); p.line(x + 13, y + 6, x + 11, y, INK); p.rect(x + 5, y, 7, 1, INK);
    p.rect(x + 6, y + 9, 4, 2, PAPER);
  }
  var market = {
    acts: ["walk", "bag"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k;
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 60, MID, 4);
      /* the next stalls down the lane */
      for (k = 0; k < 3; k++) { p.rect(4 + k * 30, 22, 26, 38, k % 2 ? MID : DARK); p.frame(4 + k * 30, 22, 26, 38, INK); }
      /* our stall's awning: stripes and a scalloped edge */
      for (k = 0; k < 16; k++) p.rect(k * 10, 0, 10, 12, k % 2 ? PAPER : DARK);
      for (k = 0; k < 16; k++) p.disc(5 + k * 10, 12, 4, k % 2 ? PAPER : DARK);
      p.rect(0, 0, 160, 1, INK);
      /* the rack of bags */
      p.rect(10, 22, 80, 2, INK);
      handbag(p, 14, 24, MID); handbag(p, 34, 24, DARK); handbag(p, 54, 24, PAPER); handbag(p, 74, 24, MID);
      handbag(p, 24, 44, PAPER); handbag(p, 44, 44, MID); handbag(p, 64, 44, DARK);
      person(p, x, 36, { hair: "bun", shirt: MID }, t, s.talk);
      counter(p, 64);
      /* a calculator on the table, the price on its screen */
      p.box(96, 50, 16, 14, INK); p.rect(98, 52, 12, 5, PAPER);
      p.digits(a === "bag" ? "150" : "300", 98, 52, INK);
      for (k = 0; k < 6; k++) p.rect(98 + (k % 3) * 4, 58 + Math.floor(k / 3) * 3, 3, 2, MID);
      if (a === "bag") {
        armBend(p, x - 14, 56, 104, 44, 88, 40, MID);
        handbag(p, 72, 30, DARK);
      } else restArm(p, x - 20, 63);
      if (a === "walk") {
        /* our back as we turn to go, in the near corner */
        p.disc(26, 70, 10, INK); p.disc(26, 70, 9, DARK);
        p.rect(12, 80, 30, 16, MID); p.frame(12, 80, 30, 16, INK);
      }
      restArm(p, x + 6, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-3 a tea and silk shop by Yu Garden: a carved window, tins of tea on shelves, scarves on a pole; taste
     pours a small cup; scarf holds a scarf out; wrap ties the chosen gift in paper and a ribbon ---- */
  var souvenir = {
    acts: ["taste", "scarf", "wrap"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 132, k, j;
      var gift = pickOf(picks, "gift", "tea");
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 62, MID); p.dither(0, 0, 160, 62, DARK, 4);
      /* the carved round window */
      p.disc(26, 26, 18, INK); p.disc(26, 26, 16, PAPER);
      for (k = -12; k <= 12; k += 6) { p.rect(10, 26 + k, 32, 1, DARK); p.rect(26 + k, 10, 1, 32, DARK); }
      p.disc(26, 26, 5, PAPER); p.disc(26, 26, 4, MID);
      /* the shelves of tea tins */
      for (j = 0; j < 2; j++) {
        p.rect(50, 24 + j * 16, 48, 2, INK);
        for (k = 0; k < 5; k++) { p.box(52 + k * 9, 14 + j * 16, 7, 10, (k + j) % 2 ? PAPER : DARK); p.rect(52 + k * 9, 17 + j * 16, 7, 2, MID); }
      }
      /* scarves hanging from a pole */
      p.rect(50, 44, 50, 1, INK);
      for (k = 0; k < 4; k++) { p.rect(54 + k * 12, 45, 7, 16, k % 2 ? PAPER : DARK); p.frame(54 + k * 12, 45, 7, 16, INK); }
      person(p, x, 36, { hair: "long", shirt: PAPER, apron: DARK }, t, s.talk);
      counter(p, 64);
      if (a === "taste") {
        /* a little teapot pouring into a cup */
        ellipse(p, 96, 56, 7, 6, DARK); p.rect(94, 49, 4, 2, INK); p.line(89, 53, 84, 50, DARK);
        p.box(76, 56, 8, 7, PAPER); p.rect(77, 57, 6, 2, MID);
        if (Math.floor(t / 300) % 2) p.line(84, 51, 80, 56, MID);
        steam(p, 79, 54, t, PAPER);
        restArm(p, x - 20, 63);
      } else if (a === "scarf") {
        armBend(p, x - 14, 56, 108, 46, 94, 38, PAPER);
        for (k = 0; k < 4; k++) p.rect(80 + k * 3, 38 + k * 2, 12, 2, k % 2 ? PAPER : MID);
        p.rect(86, 46, 4, 18, MID); p.frame(85, 36, 14, 29, INK);
      } else if (a === "wrap") {
        /* the gift in paper, a ribbon tied in a bow */
        p.box(70, 44, gift === "scarf" ? 30 : 20, 18, PAPER);
        p.rect(70 + (gift === "scarf" ? 14 : 9), 44, 2, 18, DARK); p.rect(70, 52, gift === "scarf" ? 30 : 20, 2, DARK);
        ellipse(p, 75 + (gift === "scarf" ? 10 : 5), 42, 3, 2, DARK); ellipse(p, 82 + (gift === "scarf" ? 10 : 5), 42, 3, 2, DARK);
        restArm(p, x - 20, 63);
      } else restArm(p, x - 20, 63);
      restArm(p, x + 6, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 5-4 a clothes shop: a rail of shirts, the fitting room's curtain, the mirror; curtain draws the curtain,
     mirror shows us in the mirror in the shirt (too small, too big, or as it is), swap hands another shirt over ---- */
  function shirt(p, x, y, w, c) {
    p.rect(x, y, w, 18, c); p.frame(x, y, w, 18, INK);
    p.rect(x - 4, y, 5, 8, c); p.frame(x - 4, y, 5, 8, INK);
    p.rect(x + w - 1, y, 5, 8, c); p.frame(x + w - 1, y, 5, 8, INK);
    p.rect(x + Math.floor(w / 2) - 2, y, 4, 3, PAPER);
  }
  var clothes = {
    acts: ["curtain", "mirror", "swap"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 132, k;
      var fit = pickOf(picks, "fit", "");
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 70, MID, 4);
      p.rect(0, 70, 160, 26, MID); p.rect(0, 70, 160, 1, INK); p.dither(0, 72, 160, 24, DARK, 4);
      /* the rail of shirts */
      p.rect(4, 12, 46, 2, INK); p.rect(4, 12, 2, 58, INK); p.rect(48, 12, 2, 58, INK);
      for (k = 0; k < 4; k++) { p.line(12 + k * 10, 14, 12 + k * 10, 18, INK); p.rect(8 + k * 10, 18, 9, 30, k % 2 ? PAPER : DARK); p.frame(8 + k * 10, 18, 9, 30, INK); }
      /* the fitting room: its curtain open or drawn */
      p.rect(56, 6, 40, 2, INK);
      if (a === "curtain") {
        for (k = 0; k < 8; k++) p.rect(56 + k * 5, 8, 5, 62, k % 2 ? MID : PAPER);
        p.frame(56, 8, 40, 62, INK);
      } else {
        p.rect(56, 8, 8, 62, MID); p.frame(56, 8, 8, 62, INK); p.rect(64, 8, 32, 62, DARK);
      }
      if (a === "mirror") {
        /* the mirror, and us in it in the shirt */
        p.box(66, 10, 28, 58, PAPER); p.line(68, 30, 76, 14, MID);
        p.disc(80, 26, 6, INK); p.disc(80, 27, 5, PAPER);
        var w = fit === "small" ? 12 : fit === "big" ? 22 : 16;
        shirt(p, 80 - Math.floor(w / 2), 34, w, MID);
        if (fit === "small") { p.rect(74, 52, 12, 3, PAPER); p.frame(74, 52, 12, 3, INK); }
        if (fit === "big") { p.rect(69, 52, 22, 4, MID); p.frame(69, 52, 22, 4, INK); }
      }
      person(p, x, 36, { hair: "bun", shirt: DARK }, t, s.talk);
      if (a === "swap") {
        armBend(p, x - 14, 60, 112, 52, 100, 44, DARK);
        shirt(p, 92, 36, fit === "big" ? 12 : 20, PAPER);
      } else restArm(p, x - 20, 78);
      restArm(p, x + 6, 78);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.store = store;
  S.market = market;
  S.souvenir = souvenir;
  S.clothes = clothes;
})(Scenes);
