/* English travel: unit 1's scenes (arrival at JFK: check-in, the plane, passport control, into the city).
   MIT License. ES5. Adds to Scenes and Scenes.dishes with the pens and the serve layout of src/scenes.js,
   the way unit 4's cafe, diner and burger are drawn: 160 x 96, four tones, people on the right. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var ellipse = K.ellipse, dishPlate = K.dishPlate;

  /* the notebook's value for a branch, or the branch's first (taught) value when nothing was saved */
  function pickOf(picks, key, first) {
    return picks && picks[key] ? picks[key] : first;
  }
  function blink(t, ms, n) {
    return Math.floor(t / ms + (n || 0)) % 2 === 0;
  }

  /* ---- the small things the close-ups hand over ---- */

  /* 5 x 7 letters, for the seat letter a boarding pass shows */
  var SEAT = {
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"]
  };
  function letter(p, x, y, ch, c) {
    var rows = SEAT[ch] || SEAT.A, j, i;
    for (j = 0; j < rows.length; j++) for (i = 0; i < 5; i++) if (rows[j].charAt(i) === "1") p.rect(x + i, y + j, 1, 1, c);
  }

  /* a boarding pass: the airline band with a little plane, two lines of print, the gate's digits, a barcode,
     and on the tear-off stub the seat letter: A by the window, C on the aisle */
  S.dishes["boarding pass"] = {
    zh: "登机牌", w: 46, h: 30,
    draw: function (p, cx, base, t, picks) {
      var x = cx - 21, y = base - 28, seat = picks && picks.seat === "aisle" ? "C" : "A", j, k;
      p.rect(x, y, 43, 27, PAPER); p.frame(x, y, 43, 27, INK);
      p.rect(x, y, 43, 6, DARK); p.rect(x, y, 43, 1, MID);
      p.rect(x + 4, y + 3, 9, 1, PAPER); p.rect(x + 8, y + 1, 1, 5, PAPER); p.rect(x + 4, y + 1, 1, 3, PAPER); p.dot(x + 13, y + 3, PAPER);
      p.dither(x + 15, y + 2, 12, 3, MID, 2);
      p.rect(x + 3, y + 9, 16, 1, MID);
      p.rect(x + 3, y + 12, 11, 1, MID);
      p.digits("12", x + 3, y + 15, INK);
      p.rect(x + 3, y + 21, 6, 1, MID); p.rect(x + 12, y + 21, 8, 1, MID);
      for (j = y + 8; j < y + 26; j += 3) p.dot(x + 26, j, MID);
      letter(p, x + 30, y + 9, seat, INK);
      p.rect(x + 30, y + 19, 9, 1, MID);
      for (k = 0; k < 7; k++) p.rect(x + 3 + k * 2, base - 6, 1, 4, k % 2 ? INK : MID);
    }
  };

  /* a luggage tag: the loop, the hole, the dark header, a barcode and the flight's digits */
  S.dishes["bag tag"] = {
    zh: "行李牌", w: 38, h: 22,
    draw: function (p, cx, base) {
      var x = cx - 18, y = base - 21, k;
      p.rect(x + 4, y, 5, 5, PAPER); p.frame(x + 4, y, 5, 5, INK);
      p.rect(x, y + 4, 37, 16, PAPER); p.frame(x, y + 4, 37, 16, INK);
      p.rect(x, y + 4, 37, 3, DARK);
      p.disc(x + 6, y + 9, 2, MID); p.disc(x + 6, y + 9, 1, PAPER);
      p.digits("12", x + 2, y + 12, INK);
      for (k = 0; k < 8; k++) p.rect(x + 14 + k * 2, y + 10, 1, 8, k % 2 ? INK : MID);
    }
  };

  /* the plane's chicken tray: rice, a roasted piece with its bone, a sprig */
  S.dishes["chicken"] = {
    zh: "鸡肉", w: 44, h: 38,
    draw: function (p, cx, base) {
      dishPlate(p, cx, base, 20, 6);
      ellipse(p, cx - 9, base - 15, 8, 5, PAPER);
      p.dither(cx - 16, base - 19, 14, 8, MID, 2);
      ellipse(p, cx + 6, base - 16, 9, 6, INK);
      ellipse(p, cx + 6, base - 17, 8, 5, DARK);
      p.rect(cx + 2, base - 19, 5, 1, MID); p.rect(cx + 7, base - 15, 4, 1, MID);
      p.line(cx - 2, base - 23, cx + 3, base - 20, PAPER);
      p.dot(cx + 3, base - 24, PAPER); p.dot(cx - 3, base - 22, PAPER);
      p.line(cx + 14, base - 22, cx + 18, base - 26, MID);
      p.dot(cx + 18, base - 27, MID);
    }
  };

  /* the plane's pasta: a bowl of ribbons with a fork resting on its rim */
  S.dishes["pasta"] = {
    zh: "意面", w: 44, h: 38,
    draw: function (p, cx, base) {
      var k;
      ellipse(p, cx, base - 13, 20, 8, INK);
      ellipse(p, cx, base - 14, 18, 7, PAPER);
      ellipse(p, cx, base - 15, 15, 5, MID);
      for (k = 0; k < 5; k++) {
        p.line(cx - 14 + k * 6, base - 19, cx - 10 + k * 6, base - 11, PAPER);
        p.line(cx - 12 + k * 6, base - 11, cx - 8 + k * 6, base - 19, DARK);
      }
      p.disc(cx + 6, base - 18, 2, DARK);
      p.rect(cx + 13, base - 17, 3, 2, PAPER);
      p.line(cx + 14, base - 16, cx + 19, base - 24, INK);
      p.line(cx + 15, base - 16, cx + 20, base - 24, MID);
      p.rect(cx + 12, base - 18, 1, 3, INK); p.rect(cx + 14, base - 18, 1, 3, INK); p.rect(cx + 16, base - 18, 1, 3, INK);
    }
  };

  /* a clear cup of water on the plane's tray: the water showing through, a few bubbles, a paper rim */
  S.dishes["cup of water"] = {
    zh: "一杯水", w: 38, h: 34,
    draw: function (p, cx, base) {
      var j, half;
      for (j = 0; j < 27; j++) {
        half = 15 + Math.round(3 * j / 26);
        p.rect(cx - half, base - 1 - j, 2 * half + 1, 1, INK);
        if (j > 0) p.rect(cx - half + 1, base - 1 - j, 2 * half - 1, 1, j < 25 ? MID : PAPER);
      }
      p.dither(cx - 17, base - 26, 35, 24, PAPER, 4);
      p.rect(cx - 13, base - 24, 4, 4, PAPER); p.dot(cx + 8, base - 20, PAPER); p.dot(cx + 3, base - 14, PAPER);
      p.dot(cx - 6, base - 11, PAPER); p.dot(cx + 10, base - 9, PAPER);
      p.rect(cx - 15, base - 1, 31, 2, INK);
      ellipse(p, cx, base - 28, 19, 3, INK); ellipse(p, cx, base - 29, 18, 2, PAPER); ellipse(p, cx, base - 29, 16, 1, MID);
    }
  };

  /* a paper cup of orange juice with a flat lid and a straw */
  S.dishes["orange juice"] = {
    zh: "橙汁", w: 38, h: 34,
    draw: function (p, cx, base) {
      var j, half;
      for (j = 0; j < 21; j++) {
        half = 12 + Math.round(6 * j / 20);
        p.rect(cx - half, base - 1 - j, 2 * half + 1, 1, INK);
        if (j > 0) p.rect(cx - half + 1, base - 1 - j, 2 * half - 1, 1, PAPER);
      }
      for (j = 2; j < 13; j++) {
        half = 12 + Math.round(6 * j / 20);
        p.rect(cx - half + 1, base - 1 - j, 2 * half - 1, 1, DARK);
        if (j % 3 === 0 && half > 4) p.dot(cx - half + 4, base - 1 - j, MID);
      }
      p.rect(cx - 17, base - 22, 35, 3, INK); p.rect(cx - 15, base - 22, 31, 1, MID);
      p.line(cx + 4, base - 22, cx + 10, base - 31, INK);
      p.line(cx + 5, base - 22, cx + 11, base - 31, MID);
      p.rect(cx + 9, base - 32, 3, 2, INK);
    }
  };

  /* ---- the close-up tables ---- */

  /* the plane's tray table, from just above: a grey tray with a paper rim and its latch */
  function trayTable(p) {
    p.rect(0, 0, 160, 96, DARK);
    p.rect(3, 3, 154, 90, MID);
    p.dither(3, 3, 154, 90, DARK, 4);
    p.frame(0, 0, 160, 96, INK);
    p.rect(66, 4, 28, 3, PAPER); p.rect(74, 7, 12, 2, INK);
    p.rect(3, 3, 154, 1, PAPER);
  }

  /* ---- the check-in desk ---- */

  function suitcase(p, x, base) {
    var top = base - 28;
    p.rect(x - 11, top + 4, 23, 22, MID); p.frame(x - 11, top + 4, 23, 22, INK);
    p.rect(x - 9, top + 6, 19, 2, PAPER);
    p.line(x - 9, top + 16, x + 9, top + 16, DARK);
    p.rect(x - 6, top + 9, 4, 3, PAPER); p.rect(x - 1, top + 9, 4, 3, DARK);
    p.disc(x - 6, base - 2, 2, INK); p.disc(x + 6, base - 2, 2, INK);
    p.line(x - 5, top + 4, x - 5, top, INK); p.line(x + 5, top + 4, x + 5, top, INK); p.line(x - 5, top, x + 5, top, INK);
  }

  /* the departure board: three flights, three status lights blinking out of step */
  function departures(p, t) {
    var flights = ["12", "27", "48"], r, y;
    p.rect(8, 12, 74, 24, INK); p.frame(7, 11, 76, 26, DARK);
    p.rect(10, 14, 70, 1, MID);
    for (r = 0; r < 3; r++) {
      y = 18 + r * 6;
      p.digits(flights[r], 12, y, MID);
      p.rect(25, y + 1, 14 + (r % 2) * 6, 1, MID);
      p.rect(45, y + 1, 7, 1, PAPER);
      p.rect(76, y - 1, 2, 4, blink(t, 520, r) ? PAPER : DARK);
    }
  }

  var checkin = {
    acts: ["passport", "belt", "desk", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, picks = s.picks || {}, a = s.act || "";
      var oneBag = pickOf(picks, "bags", "one") === "one", bagX = 30, ax = 132, k, mx;
      if (a === "serve") { K.tableCounter(p); K.serveDraw(p, s.show || [], t, picks); return; }

      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 66, MID, 4);
      departures(p, t);

      /* the bag belt on the left: its moving surface, the scale plate, the suitcase waiting on it */
      p.rect(0, 72, 86, 6, INK);
      p.rect(0, 73, 86, 2, MID);
      for (k = 0; k < 6; k++) {
        mx = (k * 16 - Math.floor(t / 60)) % 96;
        if (mx < 0) mx += 96;
        if (mx < 80) p.rect(mx, 73, 7, 2, DARK);
      }
      p.rect(0, 78, 86, 2, INK);
      p.rect(0, 80, 86, 5, MID); p.dither(0, 80, 86, 5, DARK, 2);
      p.rect(4, 68, 44, 4, PAPER); p.frame(3, 67, 46, 6, INK);
      if (a === "belt") bagX = 30 - Math.round(50 * ((t % 4000) / 4000));
      if (oneBag) suitcase(p, bagX, 72);

      /* the agent behind the counter */
      K.person(p, ax, 28, { hair: "short", shirt: PAPER, apron: DARK }, t, s.talk);

      /* the counter, the terminal on it */
      p.rect(86, 64, 74, 4, PAPER); p.frame(85, 63, 76, 6, INK);
      p.rect(86, 68, 74, 28, DARK); p.rect(86, 94, 74, 2, INK);
      for (k = 0; k < 4; k++) p.rect(92 + k * 18, 72, 1, 20, MID);
      p.box(104, 48, 22, 16, INK); p.rect(106, 50, 18, 9, MID); p.digits("23", 108, 52, PAPER);
      p.rect(112, 64, 5, 2, INK);

      if (a === "passport") {
        /* the passport, held out over the belt */
        p.box(72, 48, 17, 11, PAPER); p.rect(72, 48, 6, 11, DARK);
        p.rect(73, 50, 4, 1, MID); p.rect(73, 52, 3, 1, MID);
        p.rect(82, 51, 3, 2, MID); p.rect(82, 55, 2, 2, MID);
        K.reach(p, 118, 90, 50);
      } else {
        K.restArm(p, 96, 68);
        K.restArm(p, 143, 68);
      }
      if (a === "belt" && blink(t, 300)) p.rect(44, 65, 3, 2, DARK);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the cabin ---- */

  /* the window: clouds drifting past by day, the ground coming up when we land */
  function windowView(p, x, y, w, h, t, landing) {
    var k, cx2, rx;
    p.rect(x, y, w, h, MID);
    if (landing) {
      p.rect(x, y, w, 9, PAPER); p.dither(x, y, w, 9, MID, 4);
      p.rect(x, y + 11, w, h - 11, DARK);
      p.rect(x + 2, y + 5, 5, 6, DARK); p.rect(x + 21, y + 3, 8, 8, DARK);
      for (k = 0; k < 3; k++) {
        rx = x + ((k * 13 - Math.floor(t / 40)) % 36 + 36) % 36;
        p.rect(rx, y + 15, 5, 1, PAPER); p.rect(rx + 2, y + 19, 6, 1, MID);
      }
    } else {
      p.dither(x, y, w, 12, PAPER, 2);
      for (k = 0; k < 2; k++) {
        cx2 = x + 2 + ((t / 80 + k * 19) % 26);
        p.disc(cx2, y + 8 + k * 8, 4, PAPER); p.disc(cx2 + 5, y + 8 + k * 8, 3, PAPER);
        p.rect(cx2 - 3, y + 10 + k * 8, 12, 2, PAPER);
      }
    }
    p.frame(x - 1, y - 1, w + 2, h + 2, INK);
    p.rect(x - 1, y - 1, w + 2, 4, MID);
  }

  /* the two meals the cart brings, at scene size, on its tray */
  function miniMeal(p, x, y, meal) {
    p.rect(x - 8, y - 2, 16, 2, DARK);
    if (meal === "pasta") {
      ellipse(p, x, y - 4, 7, 3, INK); ellipse(p, x, y - 5, 6, 2, PAPER); p.dither(x - 5, y - 6, 10, 3, MID, 2);
      p.line(x + 5, y - 7, x + 8, y - 11, INK);
    } else {
      ellipse(p, x - 1, y - 5, 6, 3, INK); ellipse(p, x - 1, y - 6, 5, 2, DARK);
      p.rect(x + 4, y - 6, 4, 2, PAPER); p.dot(x - 3, y - 8, MID);
    }
  }
  /* the two drinks the cart brings, at scene size */
  function miniCup(p, x, y, drink) {
    p.rect(x - 4, y - 8, 9, 8, PAPER); p.frame(x - 4, y - 8, 9, 8, INK);
    if (drink === "juice") p.rect(x - 3, y - 5, 7, 4, DARK);
    else { p.rect(x - 3, y - 5, 7, 4, MID); p.dot(x - 1, y - 6, PAPER); }
  }
  /* the seat-belt sign over the window: dark, and lit while we land */
  function seatBeltSign(p, x, y, lit) {
    var c = lit ? PAPER : MID;
    p.rect(x, y, 28, 10, INK); p.frame(x - 1, y - 1, 30, 12, MID);
    p.rect(x + 6, y + 2, 4, 6, c);           /* the seat's back */
    p.rect(x + 6, y + 8, 8, 2, c);           /* the seat */
    p.line(x + 9, y + 2, x + 15, y + 8, c);  /* the belt across it */
    p.rect(x + 14, y + 7, 3, 2, c);
  }

  /* an arm from the shoulder at (sx, sy) out and up to a hand at (hx, hy) */
  function armTo(p, sx, sy, hx, hy) {
    p.box(hx + 6, hy, sx - hx - 6, 5, MID);
    p.box(sx - 5, hy, 6, sy - hy, MID);
    p.box(hx, hy - 2, 7, 9, PAPER);
  }

  /* the cutscene before the landing: the plane crossing a bright sky, its clouds drifting under it. The beat's own
     clock moves them (lo-course plays an act with no words for about two seconds). */
  function flight(p, t) {
    var c = Math.max(0, t || 0), i, x, y, w, k, drift = Math.round(c / 55) % 220;
    p.rect(0, 0, 160, 96, PAPER);
    p.dither(0, 0, 160, 16, MID, 3);                   /* haze over the high sky */
    p.dither(0, 78, 160, 18, MID, 2);                  /* and under the wing */
    p.disc(136, 15, 9, MID); p.disc(136, 15, 7, PAPER);
    /* three clouds, flat-bottomed heaps of paper over a mid shadow, drifting left */
    for (i = 0; i < 3; i++) {
      x = 24 + i * 54 - drift;
      while (x < -40) x += 220;
      y = 34 + i * 20;
      w = 26 + i * 6;
      ellipse(p, x, y, 13 + i * 3, 4, MID);
      ellipse(p, x - 6, y - 3, 8 + i * 2, 4, PAPER);
      ellipse(p, x + 6, y - 4, 8 + i * 2, 4, PAPER);
      ellipse(p, x, y - 6, 6 + i, 3, PAPER);
    }
    /* the plane, a little higher and further along as the beat plays */
    x = 40 + Math.round(c / 140); y = 46 - Math.round(c / 260);
    p.dither(x - 26, y + 2, 22, 2, MID, 2);            /* its trail */
    p.rect(x, y, 44, 6, INK);                          /* the fuselage */
    p.rect(x + 44, y + 1, 5, 4, INK);                  /* the nose */
    p.rect(x, y + 4, 44, 2, DARK);
    for (k = 8; k < 34; k += 5) p.dot(x + k, y + 2, PAPER);   /* the windows */
    p.rect(x - 7, y - 7, 3, 9, INK); p.rect(x - 4, y - 4, 4, 6, INK);   /* the tail fin */
    p.rect(x + 10, y + 6, 15, 3, MID); p.rect(x + 16, y + 9, 10, 3, MID); p.rect(x + 22, y + 12, 5, 2, MID);
    p.rect(x + 14, y - 2, 11, 2, MID);                 /* the far wing, above the body */
  }

  var plane = {
    acts: ["cart", "blanket", "landing", "flight", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, picks = s.picks || {}, a = s.act || "";
      var meal = pickOf(picks, "meal-plane", "chicken"), drink = pickOf(picks, "drink-plane", "water");
      var b;
      if (a === "flight") { flight(p, t); return; }
      if (a === "serve") { trayTable(p); K.serveDraw(p, s.show || [], t, picks); return; }

      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 30, MID, 4);
      /* the overhead bins */
      p.rect(0, 4, 160, 18, MID); p.rect(0, 21, 160, 2, INK);
      for (b = 4; b < 160; b += 26) { p.frame(b, 7, 22, 11, INK); p.rect(b + 8, 12, 6, 2, PAPER); }
      p.dither(0, 23, 160, 20, MID, 4);

      seatBeltSign(p, 9, 26, a === "landing" && blink(t, 500));
      windowView(p, 6, 40, 40, 26, t, a === "landing");

      /* the aisle floor: out of view on the smallest screen, which crops the bottom */
      p.rect(0, 88, 160, 8, DARK); p.dither(0, 88, 160, 8, MID, 4);

      /* the seat in front, its pocket, its armrest */
      p.box(46, 38, 34, 46, MID);
      p.box(48, 40, 30, 9, PAPER);
      p.rect(48, 52, 30, 1, DARK);
      p.box(52, 62, 22, 13, DARK);
      p.rect(54, 65, 18, 1, MID); p.rect(54, 68, 12, 1, MID);
      p.rect(44, 78, 38, 3, INK);
      p.rect(50, 84, 6, 8, MID); p.rect(70, 84, 6, 8, MID);

      /* the attendant and the cart */
      K.person(p, 142, 34, { hair: "bun", shirt: PAPER, apron: MID }, t, s.talk);
      p.box(88, 50, 36, 28, MID);
      p.rect(88, 58, 36, 1, INK); p.rect(88, 66, 36, 1, INK);
      p.rect(90, 60, 4, 3, PAPER); p.rect(90, 68, 4, 3, PAPER);
      p.rect(88, 78, 36, 4, DARK);
      p.disc(95, 83, 3, INK); p.disc(117, 83, 3, INK);
      p.rect(86, 46, 40, 4, PAPER); p.frame(85, 45, 42, 6, INK);
      /* the tray with the meal and the drink on the cart's top */
      p.rect(90, 36, 32, 10, MID); p.frame(90, 36, 32, 10, INK);
      miniMeal(p, 96, 45, meal);
      miniCup(p, 108, 45, drink);

      if (a === "cart") {
        /* a cup lifted off the cart for the learner */
        p.rect(111, 22, 9, 11, PAPER); p.frame(111, 22, 9, 11, INK);
        p.rect(113, 25, 5, 3, DARK);
        K.steam(p, 115, 20, t);
        armTo(p, 128, 52, 112, 34);
      } else if (a === "blanket") {
        p.box(82, 38, 20, 12, PAPER);
        p.line(82, 42, 101, 42, MID); p.line(82, 46, 101, 46, MID);
        p.rect(87, 38, 1, 12, MID); p.rect(95, 38, 1, 12, MID);
        armTo(p, 128, 52, 104, 40);
      } else {
        K.restArm(p, 127, 60);
      }
      if (a === "landing") {
        /* the tray table stowed for the landing */
        p.rect(50, 54, 26, 2, PAPER); p.rect(55, 56, 3, 3, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- passport control ---- */

  /* a small person walking past in the hall */
  function walker(p, x, y, c) {
    p.disc(x, y - 15, 3, c);
    p.rect(x - 3, y - 11, 7, 9, c);
    p.rect(x - 2, y - 2, 2, 4, c); p.rect(x + 1, y - 2, 2, 4, c);
  }

  var border = {
    acts: ["scan", "stamp"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, picks = s.picks || {}, a = s.act || "";
      var purpose = pickOf(picks, "purpose", "vacation"), w, f;

      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 66, MID, 4);
      /* the queue barrier behind us: two posts and their rope, sagging a little */
      p.rect(3, 10, 2, 18, INK); p.rect(41, 10, 2, 18, INK);
      p.rect(1, 27, 6, 3, INK); p.rect(39, 27, 6, 3, INK);
      p.line(5, 12, 21, 18, MID); p.line(21, 18, 41, 12, MID);
      p.rect(0, 30, 160, 1, MID);

      /* the booth, and the officer behind its glass */
      p.rect(100, 4, 60, 64, MID); p.frame(100, 4, 60, 64, INK);
      p.rect(103, 7, 54, 12, DARK);
      p.rect(106, 9, 20, 2, MID); p.rect(106, 13, 32, 2, MID);
      p.rect(106, 17, 12, 1, MID);
      K.person(p, 130, 36, { hair: "short", shirt: DARK, cap: DARK }, t, s.talk);
      /* the glass: its frame, two shines, the speaking grille */
      p.frame(104, 22, 52, 36, INK);
      p.line(107, 55, 116, 27, PAPER); p.line(110, 55, 119, 27, MID);
      p.line(147, 55, 153, 41, PAPER);
      p.rect(104, 22, 52, 1, PAPER);
      p.rect(118, 49, 16, 3, DARK);
      for (w = 0; w < 4; w++) p.dot(120 + w * 4, 50, MID);
      p.rect(96, 66, 64, 4, PAPER); p.frame(95, 65, 66, 6, INK);
      p.rect(96, 70, 64, 26, DARK); p.rect(96, 94, 64, 2, INK);

      /* the desk on our side: the passport, the arrival slip, the scanner */
      p.rect(0, 60, 96, 4, PAPER); p.frame(-1, 59, 97, 6, INK);
      p.rect(0, 64, 96, 32, DARK);
      for (w = 0; w < 6; w++) p.rect(6 + w * 16, 68, 1, 26, MID);
      p.box(10, 48, 18, 10, PAPER); p.rect(10, 48, 5, 10, DARK);
      p.rect(17, 51, 8, 1, MID); p.rect(17, 54, 6, 1, MID);
      p.box(32, 46, 22, 12, PAPER);
      if (purpose === "friend") {
        p.rect(40, 50, 8, 6, INK); p.line(38, 50, 44, 46, INK); p.line(44, 46, 50, 50, INK); p.rect(43, 53, 2, 3, PAPER);
      } else {
        p.rect(38, 48, 10, 8, INK); p.rect(41, 46, 4, 2, INK); p.rect(40, 50, 1, 4, PAPER); p.rect(45, 50, 1, 4, PAPER);
      }
      p.box(52, 42, 28, 18, INK); p.rect(55, 45, 22, 8, MID);
      p.line(62, 49, 66, 47, PAPER); p.line(66, 47, 70, 49, PAPER); p.line(61, 51, 71, 51, PAPER);
      p.rect(55, 55, 22, 2, DARK);
      p.rect(77, 44, 3, 3, blink(t, 400) ? PAPER : MID);

      if (a === "scan") {
        /* a hand, palm down, four fingers on the scanner's plate */
        p.rect(44, 42, 12, 6, MID); p.rect(42, 41, 3, 8, DARK);
        p.box(56, 40, 20, 9, PAPER);
        for (f = 0; f < 4; f++) p.rect(58 + f * 4, 48, 3, 4, MID);
        p.disc(68, 45, 3, MID); p.disc(68, 45, 2, PAPER);
      }
      if (a === "stamp") {
        p.box(120, 51, 4, 13, DARK);
        p.rect(118, 47, 3, 8, INK); p.rect(115, 51, 9, 3, INK);
        p.box(116, 58, 12, 7, PAPER);
        p.box(132, 56, 18, 10, PAPER); p.rect(132, 56, 5, 10, DARK);
        p.disc(142, 60, 3, MID); p.disc(142, 60, 2, PAPER); p.disc(142, 60, 1, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the information desk ---- */

  function signTile(p, x, y, kind, lit) {
    var c = lit ? INK : MID;
    p.rect(x, y, 30, 18, lit ? PAPER : DARK);
    p.frame(x, y, 30, 18, lit ? INK : MID);
    if (kind === "train") {
      p.rect(x + 6, y + 4, 15, 9, c);
      p.rect(x + 8, y + 6, 4, 4, lit ? PAPER : DARK);
      p.rect(x + 15, y + 6, 4, 4, lit ? PAPER : DARK);
      p.disc(x + 9, y + 14, 2, c); p.disc(x + 18, y + 14, 2, c);
      p.rect(x + 5, y + 14, 17, 1, c);
      p.line(x + 23, y + 3, x + 26, y + 6, c);
    } else {
      p.rect(x + 4, y + 8, 22, 6, c);
      p.rect(x + 8, y + 4, 12, 5, c);
      p.rect(x + 10, y + 5, 3, 3, lit ? PAPER : DARK);
      p.rect(x + 15, y + 5, 3, 3, lit ? PAPER : DARK);
      p.rect(x + 13, y + 1, 6, 2, c);
      p.disc(x + 9, y + 15, 2, c); p.disc(x + 20, y + 15, 2, c);
    }
  }

  var airport = {
    acts: ["map", "point"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, picks = s.picks || {}, a = s.act || "";
      var way = picks && picks.way ? picks.way : "", w, wx, cx = 132;

      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 62, MID, 4);
      p.rect(0, 62, 160, 2, MID);

      /* the sign over the hall: the train on the left, a cab on the right, the chosen one lit */
      p.rect(30, 12, 100, 24, INK); p.frame(29, 11, 102, 26, DARK);
      signTile(p, 36, 15, "train", way === "train");
      signTile(p, 92, 15, "taxi", way === "taxi");
      p.rect(70, 20, 2, 8, MID); p.rect(74, 20, 2, 8, MID);

      /* people walking past, behind the desk */
      for (w = 0; w < 2; w++) {
        wx = 150 - ((t / 34 + w * 78) % 190);
        walker(p, wx, 61, w === 0 ? MID : DARK);
      }

      /* the clerk behind the information desk */
      K.person(p, cx, 30, { hair: "long", shirt: DARK, apron: MID }, t, s.talk);

      /* the desk, the terminal, the map */
      p.rect(0, 64, 160, 4, PAPER); p.frame(-1, 63, 161, 6, INK);
      p.rect(0, 68, 160, 28, DARK); p.rect(0, 94, 160, 2, INK);
      for (w = 0; w < 9; w++) p.rect(8 + w * 18, 72, 1, 20, MID);
      p.box(104, 50, 18, 14, DARK); p.rect(106, 52, 14, 6, MID); p.rect(106, 60, 14, 1, INK);
      if (a !== "point") {
        p.box(24, 48, 46, 16, PAPER);
        p.line(28, 52, 40, 58, MID); p.line(40, 58, 52, 52, MID); p.line(52, 52, 64, 56, MID);
        p.disc(30, 52, 1, INK); p.disc(64, 56, 1, INK);
        p.rect(44, 51, 1, 10, MID); p.rect(56, 51, 1, 10, MID);
      }
      if (a === "point") {
        if (way === "taxi") {
          p.box(cx + 14, 50, 8, 5, MID); p.box(cx + 20, 49, 7, 7, PAPER); p.rect(cx + 26, 51, 2, 2, PAPER);
        } else {
          p.box(cx - 20, 44, 22, 5, MID); p.box(cx - 26, 43, 7, 7, PAPER); p.rect(cx - 29, 45, 2, 2, PAPER);
        }
      } else if (a === "map") {
        /* a finger on the route */
        p.box(58, 50, 7, 7, PAPER); p.box(65, 51, 9, 5, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.checkin = checkin;
  S.plane = plane;
  S.border = border;
  S.airport = airport;
})(Scenes);
