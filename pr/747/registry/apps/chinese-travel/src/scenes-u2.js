/* Chinese for travel: unit 2's scenes (getting around Shanghai: the metro, a ride-hailing car, the way to the
   Bund, a fast train to Suzhou). MIT License. ES5. Adds to Scenes with the pens of src/scenes.js, 160 x 96, four
   tones, people on the right half and the key thing between rows 24 and 72. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, armTo = K.armTo, armBend = K.armBend, ellipse = K.ellipse;

  function pickOf(picks, key, first) { return picks && picks[key] ? picks[key] : first; }
  /* a line of print that reads as Chinese at a glance (the same strokes as unit 1's signs) */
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
  function passport(p, x, y) {
    p.box(x, y, 14, 18, DARK);
    p.disc(x + 7, y + 7, 3, MID); p.dot(x + 7, y + 7, DARK);
    p.rect(x + 3, y + 13, 8, 1, MID);
  }
  /* a rect cut to a window, so anything moving past never spills over the frame */
  function clip(p, x0, y0, x1, y1, x, y, w, h, c) {
    var a = Math.max(x, x0), b = Math.max(y, y0), e = Math.min(x + w, x1), f = Math.min(y + h, y1);
    if (e > a && f > b) p.rect(a, b, e - a, f - b, c);
  }

  /* ---- 2-1 the metro: the station hall with the service window, a ticket machine for "machine";
     "train" is inside the carriage (seats, poles, the line map with the next stop blinking), "doors" opens them ---- */
  function carriage(p, t, open) {
    var k, lit;
    p.rect(0, 0, 160, 96, PAPER);
    p.rect(0, 0, 160, 10, MID); p.rect(0, 10, 160, 1, INK);
    for (k = 0; k < 4; k++) p.rect(8 + k * 40, 3, 26, 3, PAPER);
    /* the line map over the doors: stations as dots, ours blinking */
    p.box(8, 14, 84, 12, PAPER);
    p.rect(12, 19, 76, 2, DARK);
    for (k = 0; k < 7; k++) {
      lit = k === 4 && Math.floor(t / 350) % 2 === 0;
      p.disc(14 + k * 12, 20, 2, k === 4 ? (lit ? PAPER : INK) : (k < 4 ? MID : INK));
      if (k === 4) p.disc(14 + k * 12, 20, 3, INK), p.disc(14 + k * 12, 20, 2, lit ? PAPER : DARK);
    }
    /* the doors: shut with their windows, or slid apart onto the platform */
    if (open) {
      p.rect(22, 28, 56, 50, MID); p.dither(22, 28, 56, 50, PAPER, 4);
      p.rect(22, 66, 56, 12, DARK); p.rect(22, 66, 56, 1, INK);
      hanLine(p, 30, 36, 5, INK);
      p.box(8, 28, 14, 50, MID); p.box(78, 28, 14, 50, MID);
    } else {
      p.box(22, 28, 28, 50, MID); p.box(50, 28, 28, 50, MID);
      p.rect(26, 34, 20, 22, PAPER); p.rect(54, 34, 20, 22, PAPER);
      /* the tunnel going by in the door windows */
      for (k = 0; k < 2; k++) {
        var off = Math.floor(t / 25) % 40;
        clip(p, 26, 34, 46, 56, 26 + k * 40 - off + 20, 38, 3, 14, MID);
        clip(p, 54, 34, 74, 56, 54 + k * 40 - off + 20, 38, 3, 14, MID);
      }
    }
    p.frame(21, 27, 58, 52, INK);
    /* a pole and the seats along the wall */
    p.rect(100, 10, 3, 70, INK); p.rect(101, 10, 1, 70, MID);
    p.rect(0, 78, 160, 18, DARK); p.rect(0, 78, 160, 1, INK);
    for (k = 0; k < 8; k++) p.rect(4 + k * 20, 82, 16, 6, MID);
  }
  var metro = {
    acts: ["machine", "train", "doors"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k;
      if (a === "train" || a === "doors") {
        carriage(p, t, a === "doors");
        person(p, x, 36, { hair: "long", shirt: MID }, t, s.talk);
        restArm(p, x - 20, 74); restArm(p, x + 6, 74);
        /* a bag over the shoulder */
        p.line(x + 10, 54, x + 16, 74, INK); p.box(x + 12, 68, 10, 10, DARK);
        return;
      }
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 8, DARK); p.rect(0, 8, 160, 1, INK);
      /* the tiled wall of the hall and the line sign: a round badge with the line's number */
      for (k = 0; k < 20; k++) p.rect(k * 8, 9, 1, 54, MID);
      p.rect(0, 30, 160, 1, MID);
      p.disc(18, 20, 7, INK); p.disc(18, 20, 6, PAPER); p.digits("2", 17, 18, INK);
      hanLine(p, 30, 18, 4, INK);
      /* the ticket machine: a screen, a slot for the card, the tray */
      p.box(8, 32, 30, 32, MID);
      p.rect(11, 35, 24, 14, a === "machine" ? PAPER : DARK);
      if (a === "machine") {
        for (k = 0; k < 6; k++) p.box(13 + (k % 3) * 7, 37 + Math.floor(k / 3) * 6, 6, 5, k === 4 && Math.floor(t / 300) % 2 ? INK : MID);
      }
      p.rect(28, 52, 6, 2, INK); p.rect(12, 56, 12, 4, INK);
      /* the gates further down the hall */
      for (k = 0; k < 3; k++) { p.box(46 + k * 16, 46, 6, 18, DARK); p.rect(52 + k * 16, 52, 10, 2, MID); }
      /* the service window with the staff behind it */
      p.rect(96, 12, 64, 52, MID); p.frame(96, 12, 64, 52, INK);
      p.rect(99, 15, 58, 8, INK); hanLine(p, 104, 17, 4, PAPER);
      p.rect(100, 26, 56, 36, PAPER); p.frame(100, 26, 56, 36, INK);
      person(p, x, 40, { hair: "cap", cap: DARK, shirt: DARK }, t, s.talk);
      p.line(104, 58, 110, 30, PAPER);
      p.rect(0, 64, 160, 4, PAPER); p.frame(-1, 63, 161, 6, INK);
      p.rect(0, 68, 160, 28, DARK); p.rect(0, 94, 160, 2, INK);
      for (k = 0; k < 9; k++) p.rect(8 + k * 18, 72, 1, 20, MID);
      restArm(p, x - 20, 63);
      restArm(p, x + 6, 63);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-2 the ride-hailing car: at the kerb, the car side on with the driver at the open window and our
     phone showing the plate; "door" opens the back door; inside, "air" shows a snowflake or the open window as
     picked, "jam" a row of brake lights, "stop" the street standing still ---- */
  function inside(p, t, still, jam, air) {
    var off = still ? 0 : Math.floor(t / 80) % 20, k, bx;
    p.rect(0, 0, 160, 96, MID); p.dither(0, 0, 160, 96, DARK, 4);
    p.rect(0, 0, 160, 8, INK);
    p.rect(8, 10, 112, 36, PAPER);
    for (k = -1; k < 8; k++) {
      bx = 8 + k * 20 - (jam ? 0 : off);
      clip(p, 8, 10, 120, 46, bx, 22 - (k % 3) * 4, 16, 16 + (k % 3) * 4, MID);
    }
    clip(p, 8, 10, 120, 46, 8, 38, 112, 8, DARK);
    if (jam) {
      /* the cars in front, their brake lights on and off */
      for (k = 0; k < 3; k++) {
        p.box(14 + k * 36, 30, 28, 12, DARK); p.rect(18 + k * 36, 26, 20, 5, DARK);
        p.rect(16 + k * 36, 34, 4, 2, Math.floor(t / 400 + k) % 2 ? PAPER : MID);
        p.rect(36 + k * 36, 34, 4, 2, Math.floor(t / 400 + k) % 2 ? PAPER : MID);
      }
    }
    p.frame(7, 9, 114, 38, INK);
    p.rect(56, 8, 14, 4, INK);
    p.rect(0, 47, 160, 6, INK); p.rect(0, 53, 120, 12, DARK);
    /* the phone on its holder, showing the map */
    p.box(48, 50, 16, 14, INK); p.rect(50, 52, 12, 10, MID); p.line(51, 60, 60, 53, PAPER);
    if (air === "ac") {
      p.line(80, 52, 88, 60, PAPER); p.line(88, 52, 80, 60, PAPER); p.line(84, 50, 84, 62, PAPER);
    } else if (air === "window") {
      var ph = Math.floor(t / 70) % 6;
      for (k = 0; k < 3; k++) p.line(2 + ph, 56 + k * 4, 14 + ph, 58 + k * 4, PAPER);
    }
    p.rect(0, 74, 160, 22, DARK); p.rect(0, 73, 160, 1, INK); p.dither(0, 76, 160, 20, MID, 4);
  }
  var pickup = {
    acts: ["door", "air", "jam", "stop"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 130, k;
      if (a === "air" || a === "jam" || a === "stop") {
        inside(p, t, a === "stop", a === "jam", a === "air" ? pickOf(picks, "air", "ac") : "");
        person(p, x + 4, 28, { hair: "short", shirt: MID }, t, s.talk);
        return;
      }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 50, MID, 4);
      /* the street behind: plane trees and a shop front */
      for (k = 0; k < 3; k++) { p.rect(14 + k * 52, 18, 3, 30, DARK); p.disc(15 + k * 52, 14, 11, MID); p.disc(15 + k * 52, 14, 8, DARK); }
      p.rect(0, 48, 160, 2, INK); p.rect(0, 50, 160, 46, DARK);
      p.rect(0, 50, 160, 6, MID); p.rect(0, 56, 160, 1, INK);
      /* the car side on: the body, the roof and windows, the wheels; the driver at the front window */
      p.box(10, 46, 150, 26, PAPER);
      p.rect(36, 28, 110, 19, PAPER); p.frame(36, 28, 110, 19, INK);
      p.line(36, 28, 26, 46, INK);
      p.rect(40, 31, 48, 14, a === "door" ? DARK : MID);
      p.rect(92, 31, 50, 14, PAPER); p.frame(92, 31, 50, 14, INK);
      p.rect(88, 31, 4, 41, INK);
      p.disc(36, 74, 9, INK); p.disc(36, 74, 4, MID);
      p.disc(134, 74, 9, INK); p.disc(134, 74, 4, MID);
      p.rect(14, 58, 140, 2, MID);
      person(p, x, 30, { hair: "short", shirt: MID }, t, s.talk);
      p.rect(92, 45, 50, 3, INK);
      p.rect(92, 46, 50, 26, PAPER); p.frame(92, 46, 50, 26, INK); p.rect(132, 52, 6, 2, INK);
      /* the road again under the car, over the driver's lower half */
      p.rect(90, 72, 70, 24, DARK); p.rect(10, 72, 150, 1, INK);
      p.disc(134, 74, 9, INK); p.disc(134, 74, 4, MID);
      if (a === "door") {
        /* the back door swung open towards us, its inside in shade */
        p.rect(40, 46, 48, 26, DARK);
        p.box(14, 30, 26, 44, MID); p.rect(18, 34, 18, 12, PAPER); p.rect(30, 54, 6, 2, INK);
      } else {
        p.rect(44, 52, 6, 2, INK);
        /* our phone, held up, showing the plate to match */
        p.box(10, 24, 22, 32, INK); p.rect(12, 27, 18, 24, PAPER);
        p.box(14, 30, 14, 7, MID); p.digits("62", 16, 31, INK);
        hanLine(p, 14, 41, 2, DARK);
        p.rect(14, 47, 14, 2, MID);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-3 on the way to the Bund: a street of old stone buildings opening to the river, a passer-by;
     "point" points ahead and right, "lights" is the evening: the sky ink, the windows lit, the tower across the river */
  var bund = {
    acts: ["point", "lights"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, night = a === "lights", k, j;
      var sky = night ? INK : PAPER, wall = night ? DARK : MID, win = night ? PAPER : DARK;
      p.rect(0, 0, 160, 96, sky);
      if (!night) p.dither(0, 0, 160, 40, MID, 4);
      else for (k = 0; k < 10; k++) p.dot((k * 37) % 160, (k * 13) % 24 + 2, MID);
      /* across the river: the tower, three discs on its legs */
      p.rect(56, 14, 2, 34, night ? MID : DARK);
      p.disc(57, 40, 5, night ? MID : DARK); p.disc(57, 26, 4, night ? MID : DARK); p.disc(57, 16, 2, night ? MID : DARK);
      if (night && Math.floor(t / 400) % 2) { p.dot(57, 40, PAPER); p.dot(57, 26, PAPER); }
      p.rect(64, 30, 10, 18, night ? DARK : MID); p.rect(76, 24, 8, 24, night ? DARK : MID); p.rect(40, 34, 10, 14, night ? DARK : MID);
      /* the river */
      p.rect(0, 48, 160, 6, night ? DARK : MID);
      for (k = 0; k < 6; k++) p.rect((k * 29 + Math.floor(t / 120)) % 160, 50 + (k % 2) * 2, 8, 1, night ? MID : PAPER);
      /* the old buildings on our side: a domed one on the left, a clock tower */
      p.rect(0, 20, 30, 40, wall); p.frame(0, 20, 30, 40, INK);
      ellipse(p, 15, 20, 10, 6, wall); p.rect(14, 10, 2, 4, INK);
      for (j = 0; j < 3; j++) for (k = 0; k < 3; k++) p.rect(4 + k * 9, 26 + j * 10, 4, 6, win);
      p.rect(96, 16, 12, 44, wall); p.frame(96, 16, 12, 44, INK); p.rect(98, 8, 8, 8, wall); p.frame(98, 8, 8, 8, INK);
      p.disc(102, 22, 3, night ? PAPER : PAPER); p.dot(102, 21, INK); p.dot(103, 22, INK);
      for (j = 0; j < 3; j++) p.rect(99, 30 + j * 9, 6, 5, win);
      /* the pavement and a lamp post */
      p.rect(0, 60, 160, 36, night ? DARK : PAPER); p.rect(0, 60, 160, 1, INK);
      p.dither(0, 62, 160, 34, MID, 4);
      p.rect(80, 34, 2, 28, INK); p.box(77, 30, 8, 6, night ? PAPER : MID);
      person(p, x, 38, { hair: "short", shirt: night ? MID : DARK }, t, s.talk);
      if (a === "point") {
        armBend(p, x - 14, 58, x - 30, 50, x - 44, 40, night ? MID : DARK);
        p.box(x - 49, 36, 8, 7, PAPER);
      } else restArm(p, x - 20, 78);
      restArm(p, x + 6, 78);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-4 the railway station: the departures board, the ticket window; "passport" hands it over,
     "ticket" slides the slip with the gate number, "train" is the white train at the platform ---- */
  var railway = {
    acts: ["passport", "ticket", "train"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, x = 132, k;
      var time = pickOf(picks, "time", "10");
      if (a === "train") {
        p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 40, MID, 4);
        p.rect(0, 0, 160, 6, DARK);
        for (k = 0; k < 5; k++) p.rect(10 + k * 34, 6, 3, 30, MID);
        /* the train: a long nose on the left, windows, a stripe, the door open */
        p.rect(22, 30, 140, 30, PAPER); p.frame(22, 30, 140, 30, INK);
        for (k = 0; k < 16; k++) p.rect(22 - k, 60 - Math.round(k * 1.6), 1, Math.round(k * 1.6), PAPER);
        p.line(6, 60, 22, 30, INK);
        p.rect(6, 52, 156, 2, DARK); p.rect(14, 40, 8, 4, DARK);
        for (k = 0; k < 6; k++) p.rect(30 + k * 18, 36, 12, 8, MID);
        p.rect(90, 34, 14, 26, DARK);
        p.rect(0, 60, 160, 4, INK); p.rect(0, 64, 160, 32, MID); p.rect(0, 70, 160, 2, PAPER);
        person(p, x, 40, { hair: "bun", shirt: DARK }, t, s.talk);
        restArm(p, x - 20, 78); restArm(p, x + 6, 78);
        return;
      }
      p.rect(0, 0, 160, 96, PAPER);
      p.rect(0, 0, 160, 6, DARK); p.rect(0, 6, 160, 1, INK);
      /* the departures board: times and gates in rows, the chosen train blinking */
      p.box(6, 10, 86, 40, INK);
      for (k = 0; k < 4; k++) {
        var on = k === (time === "11" ? 2 : 1) && Math.floor(t / 400) % 2 === 0;
        var c = on ? PAPER : MID;
        p.digits(["0930", "1000", "1100", "1230"][k], 10, 14 + k * 9, c);
        hanLine(p, 30, 14 + k * 9, 4, c);
        p.digits(String([3, 7, 7, 12][k]), 78, 14 + k * 9, c);
      }
      /* the ticket window and the clerk */
      p.rect(98, 8, 62, 56, MID); p.dither(98, 8, 62, 56, DARK, 4);
      p.rect(103, 18, 54, 44, PAPER); p.frame(102, 17, 56, 46, INK);
      person(p, x, 38, { hair: "bun", shirt: DARK, apron: PAPER }, t, s.talk);
      p.line(106, 58, 114, 22, PAPER);
      p.rect(118, 56, 28, 6, DARK); p.frame(117, 55, 30, 8, INK);
      p.rect(0, 62, 160, 4, PAPER); p.frame(-1, 61, 161, 6, INK);
      p.rect(0, 66, 160, 30, DARK); p.rect(0, 94, 160, 2, INK);
      for (k = 0; k < 9; k++) p.rect(6 + k * 18, 70, 1, 22, MID);
      if (a === "passport") passport(p, 70, 44);
      if (a === "ticket") {
        p.box(54, 44, 44, 18, PAPER); p.rect(54, 44, 44, 3, MID);
        p.digits(time === "11" ? "1100" : "1000", 58, 50, INK);
        p.box(82, 49, 12, 10, INK); p.digits("7", 87, 52, PAPER);
        passport(p, 30, 46);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.metro = metro;
  S.pickup = pickup;
  S.bund = bund;
  S.railway = railway;
})(Scenes);
