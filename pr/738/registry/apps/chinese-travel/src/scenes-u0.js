/* Chinese for travel: unit 0's scenes (a Shanghai park, a lane's stone gate, a fruit stall, a street corner).
   MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones, people on the right
   half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armTo = K.armTo, armBend = K.armBend;

  /* a leafy canopy: overlapping rounds for an uneven edge, with light coming through the leaves */
  function canopy(p, x, y, r) {
    var k, a, rr;
    for (k = 0; k < 8; k++) {
      a = k * Math.PI / 4;
      p.disc(x + Math.round(Math.cos(a) * r * 0.6), y + Math.round(Math.sin(a) * r * 0.6), Math.round(r * 0.55), DARK);
    }
    p.disc(x, y, r - 1, DARK);
    for (k = 0; k < 26; k++) {
      a = (k * 2.39996) % (Math.PI * 2);
      rr = r * (0.25 + 0.7 * ((k * 7) % 11) / 11);
      p.dot(x + Math.round(Math.cos(a) * rr), y + Math.round(Math.sin(a) * rr), k % 3 ? MID : PAPER);
    }
  }

  /* a watermelon, and one cut in half beside it */
  function melon(p, x, y, r) {
    ellipse(p, x, y, r, r - 2, INK);
    ellipse(p, x, y - 1, r - 1, r - 3, MID);
    for (var k = -2; k <= 2; k++) {
      p.line(x + k * 4, y - r + 4, x + k * 2, y + r - 3, DARK);
      p.line(x + k * 4 + 1, y - r + 4, x + k * 2 + 1, y + r - 3, DARK);
    }
    p.rect(x - r + 3, y - r + 2, 3, 2, PAPER);
    p.rect(x - 1, y - r, 2, 3, DARK);
  }
  function melonHalf(p, x, y, r) {
    ellipse(p, x, y, r + 1, r + 1, INK);
    ellipse(p, x, y, r, r, MID);
    ellipse(p, x, y, r - 2, r - 2, PAPER);
    p.dot(x - 3, y - 3, INK); p.dot(x + 3, y - 2, INK); p.dot(x, y + 3, INK);
    p.dot(x - 4, y + 2, INK); p.dot(x + 4, y + 3, INK);
  }

  /* a child about four heads tall, the head's centre at (x, y) and the shoes on row y + 40: a round head with a
     fringe, a short-sleeved shirt, shorts, two legs. `give` holds a wrapped candy out to the left; otherwise the
     arms hang. The mouth opens while the child talks. */
  function kid(p, x, y, t, talk, give) {
    var blink = (t % 3100) < 140, open = talk && Math.floor(t / 160) % 2 === 0;
    /* legs and shoes first, the shorts over their tops */
    p.rect(x - 6, y + 26, 5, 12, PAPER); p.frame(x - 6, y + 26, 5, 12, INK);
    p.rect(x + 2, y + 26, 5, 12, PAPER); p.frame(x + 2, y + 26, 5, 12, INK);
    p.rect(x - 8, y + 37, 7, 3, INK); p.rect(x + 2, y + 37, 7, 3, INK);
    p.rect(x - 8, y + 21, 17, 8, DARK); p.frame(x - 8, y + 21, 17, 8, INK);
    p.rect(x, y + 24, 1, 5, INK);
    /* the shirt, its short sleeves, the neck */
    p.rect(x - 9, y + 8, 19, 15, MID); p.frame(x - 9, y + 8, 19, 15, INK);
    p.rect(x - 2, y + 8, 5, 3, PAPER); p.rect(x - 2, y + 11, 5, 1, INK);
    p.rect(x - 12, y + 9, 4, 6, MID); p.frame(x - 12, y + 9, 4, 6, INK);
    p.rect(x + 9, y + 9, 4, 6, MID); p.frame(x + 9, y + 9, 4, 6, INK);
    p.rect(x + 9, y + 15, 4, 7, PAPER); p.frame(x + 9, y + 15, 4, 7, INK);
    if (give) {
      /* the left arm out in front, a candy in the hand: a twist of paper either side of the sweet */
      p.rect(x - 22, y + 11, 11, 4, PAPER); p.frame(x - 22, y + 11, 11, 4, INK);
      ellipse(p, x - 27, y + 12, 4, 3, INK); ellipse(p, x - 27, y + 12, 3, 2, MID);
      p.rect(x - 28, y + 11, 2, 1, PAPER);
      p.line(x - 31, y + 11, x - 34, y + 9, INK); p.line(x - 31, y + 13, x - 34, y + 15, INK);
      p.line(x - 23, y + 11, x - 21, y + 9, INK); p.line(x - 23, y + 13, x - 21, y + 15, INK);
    } else { p.rect(x - 12, y + 15, 4, 7, PAPER); p.frame(x - 12, y + 15, 4, 7, INK); }
    /* the head: round, a fringe cut straight, two eyes, the cheeks */
    p.disc(x, y, 8, INK); p.disc(x, y + 1, 7, PAPER);
    p.rect(x - 8, y - 8, 17, 5, INK); p.rect(x - 8, y - 3, 3, 4, INK); p.rect(x + 6, y - 3, 3, 4, INK);
    p.rect(x - 3, y - 4, 2, 2, INK); p.rect(x + 2, y - 4, 2, 2, INK);
    if (blink) { p.rect(x - 4, y + 1, 3, 1, INK); p.rect(x + 2, y + 1, 3, 1, INK); }
    else { p.rect(x - 3, y, 2, 2, INK); p.rect(x + 2, y, 2, 2, INK); }
    p.rect(x - 6, y + 3, 2, 1, MID); p.rect(x + 5, y + 3, 2, 1, MID);
    if (open) p.rect(x - 1, y + 4, 3, 2, INK);
    else { p.rect(x - 1, y + 5, 3, 1, INK); p.dot(x - 2, y + 4, INK); p.dot(x + 2, y + 4, INK); }
  }

  /* ---- 0-1 the park in the morning: an auntie at her tai chi, a tree, a bench with her tea flask ---- */
  var park = {
    acts: ["tea"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 16, MID, 4);
      /* the park's far edge: a treeline above the path */
      for (k = 0; k < 7; k++) p.disc(k * 24 + 8, 38, 9 + (k % 3) * 3, DARK);
      p.rect(0, 40, 160, 5, DARK);
      p.dither(2, 41, 156, 4, MID, 2);
      /* the ground, its path and the grass in front */
      p.rect(0, 45, 160, 51, PAPER);
      p.rect(0, 45, 160, 1, MID);
      p.dither(0, 82, 160, 14, MID, 4);
      p.rect(0, 81, 160, 1, MID);
      for (k = 0; k < 5; k++) p.rect(6 + k * 30, 86 + (k % 2) * 3, 12, 2, DARK);
      /* the tree on the left, its trunk and two boughs */
      p.rect(29, 28, 5, 68, INK);
      p.line(31, 48, 17, 36, INK); p.line(32, 46, 45, 34, INK);
      canopy(p, 31, 24, 16); canopy(p, 13, 32, 9); canopy(p, 50, 33, 8);
      /* the bench, between the tree and the auntie */
      p.rect(44, 52, 32, 3, PAPER); p.frame(43, 51, 34, 5, INK);
      p.rect(44, 62, 32, 4, PAPER); p.frame(43, 61, 34, 6, INK);
      p.rect(45, 58, 2, 5, INK); p.rect(72, 58, 2, 5, INK);
      p.rect(45, 66, 2, 8, INK); p.rect(72, 66, 2, 8, INK);
      /* her tea flask on the bench, the way park regulars carry one: a tall body, a cap, a band */
      p.rect(64, 37, 7, 15, DARK); p.frame(63, 36, 9, 16, INK);
      p.rect(64, 33, 7, 4, MID); p.frame(63, 32, 9, 5, INK);
      p.rect(64, 42, 7, 2, MID);
      /* the auntie: at her slow form, one hand out in front, one raised; at "tea" she holds a cup of it out to
         you, steam rising */
      var x = 122, sw = Math.sin(t / 900), a = s.act || "";
      person(p, x, 36, { hair: "bun", shirt: MID }, t, s.talk);
      p.rect(x - 3, 54, 7, 2, PAPER);
      if (a === "tea") {
        armTo(p, x - 14, 60, x - 34, 58, MID);
        p.rect(x - 45, 51, 9, 9, PAPER); p.frame(x - 46, 50, 11, 11, INK);
        p.rect(x - 45, 52, 9, 2, MID); p.rect(x - 36, 53, 2, 4, INK);
        K.steam(p, x - 45, 47, t, MID);
        restArm(p, x + 6, 78);
      } else {
        armBend(p, x - 14, 56, x - 26, 48, x - 38 + Math.round(sw * 3), 52, MID);
        armBend(p, x + 14, 56, x + 26, 46, x + 30 - Math.round(sw * 3), 34 - Math.round(sw * 5), MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-2 the lane's stone gate: a kid comes out with a candy ---- */
  var lane = {
    acts: ["candy"], fy: 62,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 108, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 12, MID, 4);
      /* the longtang's far wall, grey brick under its coping */
      K.brick(p, 0, 16, 84, 80);
      p.rect(0, 13, 86, 4, DARK); p.rect(0, 12, 86, 1, INK);
      /* the gate: a stone arch, the courtyard dark inside it, the carved lintel above */
      ellipse(p, 40, 46, 23, 15, INK);
      ellipse(p, 40, 46, 21, 13, PAPER);
      ellipse(p, 40, 46, 17, 10, DARK);
      p.rect(23, 46, 35, 50, DARK);
      p.rect(23, 46, 1, 50, INK); p.rect(57, 46, 1, 50, INK);
      p.rect(32, 52, 15, 44, MID); p.frame(31, 51, 17, 45, INK);
      p.rect(39, 51, 1, 45, INK); p.rect(34, 58, 3, 1, PAPER); p.rect(34, 62, 3, 1, PAPER);
      p.rect(34, 66, 3, 1, PAPER); p.rect(34, 70, 3, 1, PAPER);
      for (k = 0; k < 3; k++) { p.line(44 + k * 2, 54, 47 + k * 2, 54, MID); p.rect(44 + k * 2, 55, 4, 2, k % 2 ? PAPER : MID); }
      p.rect(8, 22, 64, 9, PAPER); p.frame(7, 21, 66, 11, INK);
      p.disc(40, 26, 3, INK); p.dither(38, 24, 4, 4, MID, 2);
      p.rect(13, 25, 10, 1, MID); p.rect(58, 25, 10, 1, MID);
      /* the pediment above the lintel */
      for (k = 0; k < 9; k++) p.rect(40 - k * 4, 13 + k, 8 * k + 1, 1, PAPER);
      p.line(6, 21, 40, 12, INK); p.line(40, 12, 73, 21, INK);
      p.rect(36, 15, 8, 2, MID);
      /* the house on the right, lower, with a lattice window and a plant */
      K.brick(p, 84, 44, 76, 52);
      p.rect(84, 41, 76, 4, DARK); p.rect(84, 40, 76, 1, INK);
      K.laneWindow(p, 128, 48, 28, 22);
      p.box(96, 82, 10, 10, MID); p.frame(95, 81, 12, 12, INK);
      p.disc(101, 78, 5, DARK); p.disc(101, 77, 3, MID);
      /* the step in front of the houses */
      p.rect(0, 88, 160, 8, MID); p.rect(0, 88, 160, 1, INK); p.dither(0, 89, 160, 7, PAPER, 4);
      /* the kid, out of the gate with a candy: a child's size, whole from the hair to the shoes, standing on the
         step (an adult's person() would put the waist below the picture and leave only a head and a neck) */
      kid(p, x, 50, t, s.talk, a === "candy");
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-3 the fruit stall: the owner behind the melons, a scale that weighs ---- */
  var fruit = {
    acts: ["weigh"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, k, ang, nx, ny;
      p.rect(0, 0, 160, 96, PAPER);
      /* the awning: striped cloth with a scalloped hem */
      for (k = 0; k < 8; k++) { p.rect(k * 20, 0, 10, 12, PAPER); p.rect(k * 20 + 10, 0, 10, 12, MID); }
      for (k = 0; k < 16; k++) p.disc(k * 10 + 5, 12, 5, k % 2 ? MID : PAPER);
      p.rect(0, 10, 160, 1, DARK);
      /* the price board, a paper bag on a nail */
      p.rect(8, 20, 34, 20, INK); p.frame(7, 19, 36, 22, DARK);
      p.rect(12, 24, 20, 2, PAPER); p.rect(12, 29, 26, 2, MID); p.digits("5", 12, 33, PAPER);
      p.line(52, 18, 52, 24, INK); p.rect(46, 24, 14, 16, PAPER); p.frame(46, 24, 14, 16, INK);
      p.rect(48, 28, 10, 1, MID); p.rect(48, 32, 7, 1, MID);
      /* the owner behind the counter */
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      /* the stall's counter */
      p.rect(0, 64, 160, 4, PAPER); p.frame(-1, 63, 161, 6, INK);
      p.rect(0, 68, 160, 28, DARK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 71, 1, 22, MID);
      p.dither(0, 68, 160, 2, MID, 4);
      /* the melons, one cut open, a few oranges loose on the counter */
      melon(p, 20, 54, 11);
      melon(p, 46, 55, 10);
      melonHalf(p, 32, 61, 8);
      p.disc(104, 63, 3, DARK); p.disc(104, 62, 2, MID);
      p.disc(111, 64, 3, DARK); p.disc(111, 63, 2, MID);
      p.disc(118, 63, 3, DARK); p.disc(118, 62, 2, MID);
      /* the scale: a platform, a post, a dial whose needle swings while it weighs */
      p.rect(72, 60, 32, 6, MID); p.frame(71, 59, 34, 8, INK); p.rect(72, 60, 32, 2, PAPER);
      p.rect(86, 42, 3, 18, INK);
      p.disc(87, 39, 8, INK); p.disc(87, 39, 7, PAPER);
      for (k = 0; k < 5; k++) {
        ang = -Math.PI / 2 + (k - 2) * 0.45;
        p.dot(Math.round(87 + 6 * Math.cos(ang)), Math.round(39 + 6 * Math.sin(ang)), MID);
      }
      ang = -Math.PI / 2 + (a === "weigh" ? Math.sin(t / 240) * 0.8 : 0.3);
      nx = Math.round(87 + 6 * Math.cos(ang)); ny = Math.round(39 + 6 * Math.sin(ang));
      p.line(87, 39, nx, ny, INK); p.dot(87, 39, DARK);
      p.disc(78, 57, 5, DARK); p.disc(78, 56, 4, MID); p.dot(79, 55, PAPER);
      p.disc(97, 57, 5, DARK); p.disc(97, 56, 4, MID); p.dot(98, 55, PAPER);
      /* the owner's hands */
      if (a === "weigh") { armTo(p, x - 14, 55, 96, 53, PAPER); restArm(p, x + 8, 63); }
      else { restArm(p, x - 20, 63); restArm(p, x + 4, 63); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-4 the street corner: a passer-by points the way ---- */
  var corner = {
    acts: ["point"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 118, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 58, MID, 4);
      /* the far side of the street: a low row of shops */
      p.rect(0, 40, 104, 18, MID); p.rect(0, 40, 104, 1, INK);
      for (k = 0; k < 6; k++) p.rect(4 + k * 18, 44, 12, 9, PAPER);
      p.rect(0, 58, 104, 2, INK);
      /* the corner building, its two faces meeting at an ink edge */
      p.rect(104, 4, 26, 54, MID);
      p.rect(130, 4, 30, 54, PAPER);
      p.rect(103, 3, 58, 3, INK); p.rect(129, 4, 2, 54, INK);
      for (k = 0; k < 2; k++) {
        p.box(107, 10 + k * 20, 8, 11, PAPER);
        p.box(118, 10 + k * 20, 8, 11, PAPER);
        p.box(134, 10 + k * 20, 14, 11, MID);
        p.box(150, 10 + k * 20, 6, 11, MID);
      }
      p.rect(104, 56, 56, 3, DARK);
      /* the road with its crossing, then the pavement in front */
      p.rect(0, 59, 160, 12, DARK);
      for (k = 0; k < 6; k++) p.rect(8 + k * 26, 64, 13, 2, PAPER);
      p.rect(0, 70, 160, 1, INK);
      p.rect(0, 71, 160, 25, PAPER); p.dither(0, 71, 160, 25, MID, 4);
      /* the sign: two boards on a pole, one each way */
      p.rect(33, 18, 3, 54, INK);
      p.rect(29, 71, 11, 2, INK);
      p.rect(36, 24, 24, 10, MID); p.frame(36, 24, 24, 10, INK);
      p.line(60, 24, 66, 29, INK); p.line(66, 29, 60, 34, INK); p.line(60, 34, 60, 24, INK);
      p.rect(39, 27, 16, 2, PAPER); p.rect(39, 31, 10, 1, PAPER);
      p.rect(14, 40, 24, 10, PAPER); p.frame(14, 40, 24, 10, INK);
      p.line(14, 40, 8, 45, INK); p.line(8, 45, 14, 50, INK); p.line(14, 50, 14, 40, INK);
      p.rect(17, 43, 16, 2, DARK); p.rect(17, 47, 10, 1, MID);
      /* a litter bin on the pavement */
      p.box(66, 74, 14, 16, MID); p.rect(66, 74, 14, 2, DARK); p.rect(70, 79, 1, 10, DARK);
      /* the passer-by, with a bag over one shoulder, and a finger to the left */
      person(p, x, 36, { hair: "short", shirt: MID }, t, s.talk);
      p.rect(x - 3, 54, 7, 2, PAPER);
      p.line(x + 8, 54, x + 13, 72, DARK); p.box(x + 8, 66, 10, 9, DARK);
      if (a === "point") {
        armBend(p, x - 14, 56, x - 26, 48, x - 39, 46, MID);
        p.rect(x - 43, 43, 8, 7, PAPER); p.frame(x - 43, 43, 8, 7, INK);
        p.rect(x - 47, 45, 4, 2, PAPER); p.rect(x - 47, 44, 4, 1, INK); p.rect(x - 47, 47, 4, 1, INK);
      } else restArm(p, x - 20, 78);
      restArm(p, x + 4, 78);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.park = park;
  S.lane = lane;
  S.fruit = fruit;
  S.corner = corner;
})(Scenes);
