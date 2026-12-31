/* Chinese for travel: unit 1's scenes (landing at Pudong: passport control, a SIM card counter, the maglev's
   ticket window, a taxi to the hotel). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96,
   four tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armTo = K.armTo, armBend = K.armBend, ellipse = K.ellipse;

  function pickOf(picks, key, first) { return picks && picks[key] ? picks[key] : first; }

  /* a passport, closed, seen from above: a dark cover, an emblem disc, a line of gold print */
  function passport(p, x, y) {
    p.box(x, y, 14, 18, DARK);
    p.disc(x + 7, y + 7, 3, MID); p.dot(x + 7, y + 7, DARK);
    p.rect(x + 3, y + 13, 8, 1, MID);
  }
  /* a line of "Chinese print": small blocks of strokes, read at a glance as characters, never as words */
  function hanLine(p, x, y, n, c) {
    for (var k = 0; k < n; k++) {
      var bx = x + k * 6, s = (k * 7 + 3) % 4;
      p.rect(bx, y, 5, 1, c); p.rect(bx + 2, y, 1, 5, c);
      if (s === 0) p.rect(bx, y + 4, 5, 1, c);
      if (s === 1) { p.rect(bx, y + 2, 5, 1, c); p.dot(bx, y + 4, c); }
      if (s === 2) { p.rect(bx + 4, y + 1, 1, 4, c); p.rect(bx, y + 4, 3, 1, c); }
      if (s === 3) { p.dot(bx, y + 2, c); p.dot(bx + 4, y + 3, c); }
    }
  }
  /* a phone held up, its screen lit: what is on it is drawn by the caller inside (x+2, y+4, 14, 20) */
  function phone(p, x, y) {
    p.box(x, y, 18, 30, INK);
    p.rect(x + 2, y + 4, 14, 21, PAPER);
    p.rect(x + 7, y + 26, 4, 2, DARK);
  }
  /* signal bars, the way a phone shows it has a network */
  function bars(p, x, y, n) {
    for (var k = 0; k < 4; k++) p.rect(x + k * 3, y + 6 - k * 2, 2, 2 + k * 2, k < n ? INK : MID);
  }
  /* a small person walking past behind a desk */
  function walker(p, x, y, c) {
    p.disc(x, y - 15, 3, c);
    p.rect(x - 3, y - 11, 7, 9, c);
    p.rect(x - 2, y - 2, 2, 4, c); p.rect(x + 1, y - 2, 2, 4, c);
  }
  /* the arrival hall's ceiling: a lattice of light panels, dither between them */
  function hallCeiling(p, h) {
    p.rect(0, 0, 160, h, MID);
    p.dither(0, 0, 160, h, DARK, 4);
    for (var k = 0; k < 6; k++) p.rect(6 + k * 28, 2, 18, 3, PAPER);
    p.rect(0, h, 160, 1, INK);
  }

  /* ---- 1-1 passport control: the booth with its counter number, the officer behind the glass, our side's
     fingerprint pad and the passport; scan puts four fingers on the pad, stamp brings the stamp down ---- */
  var border = {
    acts: ["scan", "stamp"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k, f;
      p.rect(0, 0, 160, 96, PAPER);
      hallCeiling(p, 8);
      p.dither(0, 9, 160, 54, MID, 4);
      /* the overhead sign far behind: a dark board, an arrow and a line of print */
      p.rect(8, 14, 64, 12, DARK); p.frame(8, 14, 64, 12, INK);
      p.line(13, 20, 19, 20, PAPER); p.line(17, 18, 19, 20, PAPER); p.line(17, 22, 19, 20, PAPER);
      hanLine(p, 24, 18, 7, PAPER);
      /* the queue: posts and a belt, two travellers waiting */
      p.rect(4, 36, 2, 20, INK); p.rect(40, 36, 2, 20, INK); p.rect(2, 55, 6, 2, INK); p.rect(38, 55, 6, 2, INK);
      p.rect(6, 38, 34, 2, DARK);
      walker(p, 20, 54, DARK); walker(p, 31, 54, MID);
      /* the booth: its roof with the counter number lit, the officer behind the glass */
      p.rect(96, 4, 64, 62, MID); p.frame(96, 4, 64, 62, INK);
      p.rect(99, 7, 26, 11, INK); p.digits("12", 104, 10, PAPER);
      p.rect(128, 9, 28, 2, DARK); p.rect(128, 13, 20, 2, DARK);
      person(p, x, 36, { hair: "cap", cap: DARK, shirt: DARK }, t, s.talk);
      /* the cap's badge, the collar's two tabs */
      p.rect(x - 1, 25, 3, 3, PAPER); p.dot(x, 26, MID);
      p.rect(x - 8, 55, 4, 3, MID); p.rect(x + 5, 55, 4, 3, MID);
      p.frame(100, 21, 56, 37, INK);
      p.line(103, 55, 112, 26, PAPER); p.line(106, 55, 115, 26, MID);
      p.line(147, 55, 153, 40, PAPER);
      p.rect(100, 21, 56, 1, PAPER);
      /* the counter on our side and the officer's ledge */
      p.rect(92, 64, 68, 4, PAPER); p.frame(91, 63, 70, 6, INK);
      p.rect(92, 68, 68, 28, DARK); p.rect(92, 94, 68, 2, INK);
      p.rect(0, 60, 92, 4, PAPER); p.frame(-1, 59, 93, 6, INK);
      p.rect(0, 64, 92, 32, DARK);
      for (k = 0; k < 6; k++) p.rect(6 + k * 16, 68, 1, 26, MID);
      /* our passport, open on its photo page */
      p.box(8, 46, 26, 14, PAPER); p.rect(21, 46, 1, 14, MID);
      p.box(10, 48, 8, 9, MID); p.disc(14, 51, 2, PAPER);
      p.rect(24, 49, 8, 1, DARK); p.rect(24, 52, 6, 1, MID); p.rect(24, 55, 8, 1, MID);
      /* the fingerprint pad, its small screen and a lamp that blinks while it reads */
      p.box(48, 44, 30, 16, INK); p.rect(51, 47, 16, 10, MID);
      for (k = 0; k < 3; k++) p.rect(53, 49 + k * 3, 12, 1, DARK);
      p.box(69, 47, 6, 6, PAPER);
      p.rect(71, 49, 2, 2, (a === "scan" && Math.floor(t / 300) % 2 === 0) ? INK : MID);
      if (a === "scan") {
        /* our hand, palm down: four fingers on the glass */
        p.rect(30, 38, 18, 7, MID); p.frame(30, 38, 18, 7, INK);
        p.box(46, 36, 20, 10, PAPER);
        for (f = 0; f < 4; f++) p.box(48 + f * 4, 45, 3, 6, PAPER);
      }
      if (a === "stamp") {
        /* the officer's stamp coming down on a page, a fresh mark beside it */
        armTo(p, x - 14, 56, 116, 54, DARK);
        p.box(114, 44, 5, 10, DARK); p.rect(111, 42, 11, 3, INK);
        p.box(102, 54, 22, 9, PAPER);
        p.disc(140, 59, 4, MID); p.disc(140, 59, 3, PAPER); p.disc(140, 59, 1, MID);
        p.rect(132, 54, 1, 9, MID);
      } else restArm(p, x - 20, 63);
      restArm(p, x + 6, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-2 the SIM card counter in the arrival hall: a poster of the card with the day plans, the clerk,
     passport shows our passport in her hand, sim the phone on the counter finding its network ---- */
  var simcard = {
    acts: ["passport", "sim"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 130, k, wx;
      var plan = pickOf(picks, "plan", "");
      p.rect(0, 0, 160, 96, PAPER);
      hallCeiling(p, 8);
      p.dither(0, 9, 160, 54, MID, 4);
      /* people crossing the hall behind */
      for (k = 0; k < 2; k++) { wx = 100 - ((t / 40 + k * 60) % 120); walker(p, wx, 58, k ? MID : DARK); }
      /* the poster: a big SIM card with its chip, and the plans in days below, the one we chose framed */
      p.box(8, 12, 52, 44, PAPER);
      p.rect(14, 16, 22, 15, MID); p.rect(14, 16, 5, 5, PAPER); p.line(14, 20, 18, 16, INK);
      p.frame(14, 16, 22, 15, INK);
      p.box(20, 20, 10, 8, DARK); p.rect(24, 20, 1, 8, MID); p.rect(20, 24, 10, 1, MID);
      hanLine(p, 39, 17, 3, INK); hanLine(p, 39, 25, 3, DARK);
      p.digits("7", 14, 37, INK); p.digits("15", 28, 37, INK); p.digits("30", 44, 37, INK);
      p.rect(12, 44, 44, 1, MID);
      p.digits("85", 13, 47, DARK); p.digits("125", 26, 47, DARK); p.digits("195", 42, 47, DARK);
      if (plan === "7") p.frame(11, 35, 12, 18, INK);
      if (plan === "30") p.frame(41, 35, 16, 18, INK);
      /* the clerk */
      person(p, x, 36, { hair: "long", shirt: DARK, apron: MID }, t, s.talk);
      p.rect(x - 9, 60, 5, 2, PAPER);
      /* the counter, a phone stand and a card reader on it */
      p.rect(0, 64, 160, 4, PAPER); p.frame(-1, 63, 161, 6, INK);
      p.rect(0, 68, 160, 28, DARK); p.rect(0, 94, 160, 2, INK);
      for (k = 0; k < 9; k++) p.rect(8 + k * 18, 72, 1, 20, MID);
      if (a !== "sim") { p.box(70, 52, 10, 12, MID); p.rect(72, 54, 6, 4, PAPER); }
      if (a === "passport") {
        armBend(p, x - 14, 56, 108, 54, 98, 46, MID);
        passport(p, 86, 36);
      } else restArm(p, x - 20, 63);
      if (a === "sim") {
        /* our phone on the counter: the network found, the bars climbing one by one */
        p.box(84, 40, 18, 24, INK); p.rect(86, 43, 14, 17, PAPER);
        bars(p, 88, 45, Math.min(4, 1 + Math.floor(t / 300) % 5));
        p.rect(88, 55, 10, 1, MID);
        /* the tray the old card came out of, beside the phone */
        p.box(66, 58, 14, 6, MID); p.rect(68, 60, 6, 2, PAPER);
      }
      restArm(p, x + 6, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-3 the maglev: the ticket window on the right, the platform through the glass on the left;
     ticket slides the ticket under the window with its price, train brings the long white nose in ---- */
  function maglevTrain(p, nx, y) {
    /* the nose at nx, the body running off to the right edge of the window */
    var k;
    p.rect(nx + 12, y, 200, 18, PAPER);
    for (k = 0; k < 12; k++) p.rect(nx + 12 - k, y + 18 - Math.round(k * 1.4), 1, Math.round(k * 1.4), PAPER);
    p.line(nx, y + 18, nx + 12, y + 1, INK); p.rect(nx + 12, y, 200, 1, INK);
    p.rect(nx, y + 18, 212, 2, INK);
    p.rect(nx + 8, y + 12, 200, 2, DARK);
    p.rect(nx + 6, y + 6, 10, 4, DARK);
    for (k = 0; k < 8; k++) p.rect(nx + 22 + k * 14, y + 5, 9, 5, MID);
  }
  var maglev = {
    acts: ["ticket", "train"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 132, k, nx;
      var trip = pickOf(picks, "trip", "single");
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 6, DARK); p.rect(0, 6, 160, 1, INK);
      /* the station through the big window: a roof of girders, the guideway on its piers, the train */
      p.rect(0, 7, 98, 52, PAPER);
      for (k = 0; k < 6; k++) p.line(k * 18, 7, k * 18 + 10, 20, MID);
      p.rect(0, 20, 98, 1, MID);
      p.rect(0, 44, 98, 4, DARK); p.rect(0, 44, 98, 1, INK);
      for (k = 0; k < 5; k++) p.rect(8 + k * 20, 48, 4, 11, MID);
      if (a === "train") {
        nx = Math.max(6, 98 - Math.floor(t / 6));
        maglevTrain(p, nx, 24);
        /* speed lines behind the nose while it glides in */
        if (nx > 6) for (k = 0; k < 3; k++) p.rect(nx + 20 + k * 9, 21 + k * 7, 10, 1, MID);
        p.rect(98, 7, 62, 52, PAPER);
      }
      p.frame(0, 7, 99, 52, INK);
      p.rect(48, 7, 2, 52, INK);
      /* the ticket office: a wall, the clerk behind her round-topped window */
      p.rect(98, 7, 62, 57, MID); p.dither(98, 7, 62, 57, DARK, 4);
      p.rect(100, 9, 58, 10, INK); hanLine(p, 104, 12, 4, PAPER); p.digits("50", 135, 12, PAPER); p.digits("40", 146, 12, MID);
      p.rect(103, 22, 54, 40, PAPER); p.frame(102, 21, 56, 42, INK);
      person(p, x, 38, { hair: "bun", shirt: DARK, apron: PAPER }, t, s.talk);
      p.line(106, 58, 114, 26, PAPER); p.line(152, 58, 156, 46, PAPER);
      p.rect(118, 56, 28, 6, DARK); p.frame(117, 55, 30, 8, INK);   /* the slot under the glass */
      /* the counter */
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK); p.rect(0, 94, 160, 2, INK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 70, 1, 22, MID);
      if (a === "ticket") {
        /* the ticket through the slot, its price printed big */
        p.box(70, 50, 34, 14, PAPER); p.rect(70, 50, 34, 3, MID);
        p.digits(trip === "return" ? "80" : "40", 74, 56, INK);
        hanLine(p, 84, 56, 3, DARK);
        p.box(104, 54, 6, 6, PAPER);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 1-4 the taxi: from the back seat, the windshield with the road, the meter, the driver turned to us;
     phone holds up our phone with the address, trunk is the car from behind with its boot open, meter lights the
     fare, receipt is the slip from the meter's printer ---- */
  function road(p, x0, y0, w, h, t, still) {
    var off = still ? 0 : Math.floor(t / 80) % 20, k, bx, bh;
    p.rect(x0, y0, w, h, PAPER);
    for (k = -1; k < w / 20 + 1; k++) {
      bx = x0 + k * 20 - off; bh = 8 + ((k + 9) % 3) * 6;
      if (bx + 16 > x0 && bx < x0 + w) {
        var a0 = Math.max(x0, bx), a1 = Math.min(x0 + w, bx + 16);
        p.rect(a0, y0 + h - 8 - bh, a1 - a0, bh, MID);
      }
    }
    p.rect(x0, y0 + h - 8, w, 8, DARK); p.rect(x0, y0 + h - 9, w, 1, INK);
    for (k = 0; k < 3; k++) {
      bx = x0 + 6 + ((k * 22 + (still ? 0 : Math.floor(t / 40))) % (w - 10));
      p.rect(bx, y0 + h - 4, 6, 1, PAPER);
    }
  }
  var taxi = {
    acts: ["phone", "trunk", "meter", "receipt"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 136, k;
      if (a === "trunk") {
        /* outside at the kerb: the taxi from behind, its boot open, our case going in */
        p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 60, MID, 4);
        p.rect(0, 60, 160, 36, DARK); p.rect(0, 60, 160, 1, INK);
        p.box(30, 30, 100, 40, MID); p.rect(46, 18, 68, 14, MID); p.frame(46, 18, 68, 14, INK);
        p.rect(50, 21, 60, 9, PAPER); p.rect(72, 14, 16, 4, PAPER); p.frame(72, 14, 16, 4, INK);
        p.box(34, 46, 12, 6, DARK); p.box(114, 46, 12, 6, DARK);
        p.box(64, 60, 32, 6, PAPER); p.digits("1234", 70, 61, INK);
        p.rect(36, 70, 14, 10, INK); p.rect(110, 70, 14, 10, INK);
        /* the open boot and the case half in */
        p.box(40, 8, 80, 10, DARK);
        p.rect(40, 32, 80, 12, INK);
        p.box(60, 26 + (Math.floor(t / 400) % 2), 30, 18, PAPER); p.rect(72, 22 + (Math.floor(t / 400) % 2), 6, 4, INK);
        p.rect(66, 32, 18, 1, MID);
        /* the driver beside it, lifting */
        person(p, x + 4, 40, { hair: "short", shirt: PAPER }, t, s.talk);
        armTo(p, x - 10, 60, 92, 40, PAPER);
        return;
      }
      p.rect(0, 0, 160, 96, MID); p.dither(0, 0, 160, 96, DARK, 4);
      p.rect(0, 0, 160, 8, INK);
      /* the windshield and the city going by */
      road(p, 8, 10, 112, 36, t, a === "meter" || a === "receipt");
      p.frame(7, 9, 114, 38, INK);
      p.rect(56, 8, 14, 4, INK);
      /* the dashboard and the meter: the fare lights up when we arrive, the printer slot under it */
      p.rect(0, 47, 160, 6, INK); p.rect(0, 53, 120, 12, DARK);
      p.box(40, 50, 34, 14, INK);
      var lit = a === "meter" || a === "receipt";
      p.rect(42, 52, 22, 8, lit ? PAPER : MID);
      p.digits(lit ? "68" : "14", 46, 54, INK);
      p.rect(66, 52, 6, 3, (a === "" && Math.floor(t / 500) % 2) ? PAPER : MID);
      p.rect(46, 61, 22, 1, MID);
      /* the driver, turned round to us */
      person(p, x, 28, { hair: "short", shirt: MID }, t, s.talk);
      p.rect(x - 4, 47, 9, 3, MID);
      if (a === "receipt") {
        /* the slip, torn from the printer and held out */
        armBend(p, x - 14, 54, 112, 60, 96, 52, PAPER);
        p.box(80, 40, 16, 20, PAPER);
        for (k = 0; k < 5; k++) p.rect(82, 43 + k * 3, k % 2 ? 8 : 12, 1, k === 4 ? INK : MID);
      }
      /* the back of the front seat, the headrest, and our phone held up */
      p.rect(0, 74, 160, 22, DARK); p.rect(0, 73, 160, 1, INK);
      p.dither(0, 76, 160, 20, MID, 4);
      p.box(6, 64, 26, 12, MID);
      if (a === "phone") {
        phone(p, 22, 44);
        p.disc(31, 52, 3, INK); p.disc(31, 52, 1, PAPER); p.rect(30, 55, 2, 3, INK);
        hanLine(p, 25, 60, 2, INK); hanLine(p, 25, 66, 2, DARK);
        p.box(18, 70, 8, 8, PAPER); p.box(38, 70, 8, 8, PAPER);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.border = border;
  S.simcard = simcard;
  S.maglev = maglev;
  S.taxi = taxi;
})(Scenes);
