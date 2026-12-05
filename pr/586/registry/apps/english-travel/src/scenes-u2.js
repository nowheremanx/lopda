/* English travel: unit 2's scenes (subway, bus, cab and street) and the taxi receipt, drawn in code into the
   same 160 x 96 buffer of the four tones as src/scenes.js. MIT License. ES5. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;

  /* a rect cut to a window, so a moving street never spills over its frame */
  function clip(p, x0, y0, x1, y1, x, y, w, h, c) {
    var a = x > x0 ? x : x0, b = y > y0 ? y : y0;
    var e = x + w < x1 ? x + w : x1, f = y + h < y1 ? y + h : y1;
    if (e > a && f > b) p.rect(a, b, e - a, f - b, c);
  }
  /* the street seen through a window: paper sky, mid buildings with paper windows, a dark road, rolling left */
  function movingStreet(p, x0, y0, x1, y1, t, still) {
    var ground = y1 - 7, off = still ? 0 : Math.floor((t || 0) / 95) % 24, i, j, bx, bh, wx, wy;
    clip(p, x0, y0, x1, y1, x0, y0, x1 - x0, y1 - y0, PAPER);
    for (i = -1; i < 7; i++) {
      bx = x0 + i * 24 - off;
      bh = 12 + ((i + 8) % 2) * 7;
      clip(p, x0, y0, x1, y1, bx, ground - bh, 18, bh, MID);
      for (wy = ground - bh + 3; wy < ground - 2; wy += 5)
        for (wx = bx + 3; wx < bx + 15; wx += 5)
          clip(p, x0, y0, x1, y1, wx, wy, 2, 2, PAPER);
    }
    clip(p, x0, y0, x1, y1, x0, ground, x1 - x0, y1 - ground, DARK);
    clip(p, x0, y0, x1, y1, x0, ground - 1, x1 - x0, 1, INK);
  }
  /* the walk signal: a hand means wait, a walking figure means walk */
  function walkSignal(p, x, y, walking, t) {
    p.box(x, y, 12, 20, INK);
    p.rect(x + 2, y + 2, 8, 7, walking ? MID : PAPER);
    p.rect(x + 2, y + 11, 8, 7, walking ? PAPER : MID);
    if (walking) {
      p.rect(x + 5, y + 4, 2, 2, INK);                 /* the head */
      p.line(x + 6, y + 6, x + 6, y + 9, INK);          /* the body */
      p.line(x + 6, y + 9, x + 4, y + 12, INK);         /* one leg */
      p.line(x + 6, y + 9, x + 9, y + 12, INK);         /* the other */
      p.line(x + 6, y + 7, x + 3, y + 8, INK);
      p.line(x + 6, y + 7, x + 9, y + 6, INK);
      if (Math.floor((t || 0) / 420) % 2 === 0) p.dot(x + 9, y + 3, INK);
    } else {
      p.rect(x + 4, y + 3, 4, 5, INK);
      p.rect(x + 3, y + 4, 1, 3, INK);
    }
  }
  /* a taxi's checker strip, as a band of alternating squares */
  function checker(p, x, y, w, c1, c2) {
    for (var i = 0; i * 5 < w; i++) p.rect(x + i * 5, y, 4, 4, i % 2 ? c1 : c2);
  }
  /* the cab's seat, seen from just above, for the receipt close-up */
  function cabSeat(p) {
    p.rect(0, 0, 160, 96, DARK);
    p.dither(0, 0, 160, 96, MID, 4);
    for (var x = 8; x < 160; x += 34) p.rect(x, 0, 1, 96, INK);
    p.rect(0, 47, 160, 2, INK);
    p.rect(0, 49, 160, 1, MID);
    checker(p, 0, 0, 160, PAPER, INK);
    p.rect(0, 4, 160, 1, INK);
  }

  /* ---- 2-1 the subway: the tiled platform, the turnstile and its reader, a rider on the right ---- */
  S.subway = {
    acts: ["tap", "train", "doors"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var pay = picks["pay"] === "card" ? "card" : "phone", i, y;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 54, MID, 4);
      for (i = 0; i < 160; i += 12) p.rect(i, 0, 1, 54, MID);
      for (y = 0; y < 54; y += 9) p.rect(0, y, 160, 1, MID);
      /* the station sign */
      p.box(56, 10, 46, 15, INK);
      p.rect(60, 14, 22, 1, PAPER);
      p.digits("42", 72, 16, PAPER);
      p.disc(60, 22, 2, PAPER); p.disc(66, 22, 2, MID);
      /* the platform */
      p.rect(0, 54, 160, 42, MID);
      p.dither(0, 54, 160, 42, DARK, 4);
      p.rect(0, 54, 160, 1, INK);
      p.rect(0, 59, 160, 1, DARK);
      /* the train, at the wall, once the scene's train act comes */
      if (a === "train" || a === "doors") {
        p.rect(0, 8, 88, 46, INK);
        p.rect(1, 10, 86, 42, DARK);
        [6, 31, 56].forEach(function (wx) {
          p.rect(wx, 15, 19, 14, PAPER);
          p.rect(wx + 1, 16, 17, 12, MID);
          p.rect(wx + 2, 17, 7, 5, PAPER);
        });
        p.rect(0, 36, 88, 3, MID);
        p.rect(0, 43, 88, 2, INK);
        p.disc(81, 47, 2, Math.floor((t || 0) / 320) % 2 === 0 ? PAPER : MID);
        if (a === "doors") {
          p.rect(32, 11, 24, 41, PAPER);
          p.rect(32, 11, 24, 1, INK); p.rect(32, 51, 24, 1, INK);
          p.rect(32, 11, 6, 41, MID); p.rect(50, 11, 6, 41, MID);
          p.rect(37, 15, 1, 34, INK); p.rect(48, 15, 1, 34, INK);
        } else {
          p.rect(38, 12, 1, 40, INK); p.rect(49, 12, 1, 40, INK);
        }
      }
      /* the turnstile: its body, the reader on top, the gate arm */
      p.box(8, 52, 38, 26, DARK);
      p.rect(12, 56, 30, 3, MID);
      p.rect(12, 62, 30, 1, INK);
      p.box(19, 41, 15, 11, INK);
      p.rect(21, 43, 11, 4, MID);
      p.rect(46, 60, 19, 3, PAPER);
      p.rect(44, 58, 2, 8, INK);
      p.disc(34, 46, 2, a === "tap" ? PAPER : MID);
      if (a === "tap") {
        if (pay === "card") {
          p.box(19, 33, 14, 8, PAPER);
          p.rect(20, 35, 12, 2, MID);
          p.rect(20, 39, 8, 1, DARK);
        } else {
          p.box(23, 30, 8, 11, PAPER);
          p.rect(24, 32, 6, 6, MID);
          p.dot(27, 39, INK);
        }
        p.dot(36, 43, PAPER); p.dot(38, 41, PAPER); p.dot(39, 38, PAPER);
      }
      /* the rider, waiting on the right */
      K.person(p, 132, 26, { hair: "long", shirt: MID }, t, s.talk);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-2 the bus: inside at the front, the driver on the right, the street out of the window ---- */
  S.bus = {
    acts: ["tap", "ding", "door"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {}, i;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 96, MID, 4);
      p.rect(0, 72, 160, 24, MID);
      p.dither(0, 72, 160, 24, DARK, 4);
      /* the window and the street rolling past */
      movingStreet(p, 9, 19, 103, 55, t, a === "door");
      p.frame(8, 18, 96, 38, INK);
      p.rect(8, 18, 96, 1, PAPER);
      /* the yellow stop strip above the window, with its pull handle: it blinks once the stop is asked for */
      p.rect(4, 11, 100, 5, INK);
      for (i = 0; i < 12; i++) p.rect(8 + i * 8, 12, 5, 3, a === "ding" && Math.floor((t || 0) / 260) % 2 === 0 ? PAPER : MID);
      p.rect(86, 16, 1, 5, MID); p.box(84, 20, 5, 3, a === "ding" ? INK : DARK);
      /* the driver */
      K.person(p, 134, 24, { hair: "cap", cap: INK, shirt: DARK }, t, s.talk);
      /* the steering wheel and the dashboard */
      p.disc(113, 55, 8, INK); p.disc(113, 55, 6, MID); p.disc(113, 55, 2, INK);
      p.rect(100, 66, 60, 4, INK); p.rect(100, 70, 60, 26, DARK);
      /* the fare reader, in the middle band */
      p.box(34, 54, 16, 18, INK);
      p.rect(36, 56, 12, 6, MID);
      p.rect(36, 64, 12, 2, PAPER);
      p.rect(38, 68, 8, 1, MID);
      if (a === "tap") {
        p.box(31, 47, 12, 8, PAPER);
        p.rect(32, 49, 10, 2, MID);
        p.rect(32, 53, 7, 1, DARK);
        p.dot(47, 51, PAPER);
      }
      /* the seat ahead when sitting, or the pole and a hand when standing */
      if (picks["sit"] === "stand") {
        p.rect(53, 24, 3, 72, DARK);
        p.rect(51, 24, 7, 2, INK);
        /* the stop button on the pole, under the hand */
        p.disc(54, 51, 2, INK);
        p.disc(54, 51, 1, a === "ding" ? PAPER : MID);
        p.box(47, 62, 14, 9, PAPER);
        p.rect(48, 65, 12, 1, MID); p.rect(48, 67, 12, 1, MID);
        p.rect(52, 66, 1, 5, INK);
      } else {
        p.rect(0, 64, 50, 32, DARK);
        p.rect(0, 62, 50, 3, MID);
        p.rect(5, 57, 30, 6, DARK);
        p.rect(7, 58, 26, 1, MID);
        p.rect(2, 66, 46, 2, MID);
        p.rect(42, 48, 3, 16, MID); p.rect(40, 46, 7, 2, INK);
        /* and on the stanchion by the seat */
        p.box(44, 49, 4, 4, INK);
        p.rect(45, 50, 2, 2, a === "ding" ? PAPER : MID);
        p.rect(0, 64, 50, 1, INK);
      }
      /* the back door opens at the stop */
      if (a === "door") {
        p.rect(0, 16, 20, 44, PAPER);
        p.rect(0, 16, 20, 1, INK); p.rect(0, 59, 20, 1, INK); p.rect(18, 16, 2, 44, INK);
        p.rect(3, 54, 14, 5, MID); p.rect(3, 50, 14, 1, DARK);
      }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-3 the yellow cab: the back seat, the driver's head on the right, the meter on the partition ---- */
  S.cab = {
    acts: ["meter", "stop", "beam", "frozen", "serve"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var mood = a === "beam" || a === "frozen" ? a : "", i;
      if (a === "serve") { cabSeat(p); K.serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, MID);
      p.dither(0, 0, 160, 96, DARK, 4);
      checker(p, 0, 0, 100, PAPER, INK);
      p.rect(0, 4, 160, 1, INK);
      /* the side window on the left: glass shut, or open with the wind coming in */
      p.rect(0, 14, 26, 34, PAPER);
      movingStreet(p, 2, 16, 24, 46, t, a === "stop");
      p.frame(0, 13, 27, 36, INK);
      if (picks["window"] === "open") {
        p.rect(0, 34, 26, 13, MID);
        p.rect(0, 34, 26, 1, INK);
        var ph = Math.floor((t || 0) / 70) % 6;
        for (i = 0; i < 3; i++) {
          p.line(1 + ph, 17 + i * 6, 18 + ph, 19 + i * 6, PAPER);
          p.line(3 + ph, 18 + i * 6, 19 + ph, 20 + i * 6, MID);
        }
      } else {
        p.line(4, 44, 18, 18, PAPER);
        p.line(6, 44, 20, 18, MID);
      }
      /* the windshield: the city ahead */
      p.rect(31, 12, 60, 34, PAPER);
      movingStreet(p, 33, 14, 89, 44, t, a === "stop");
      p.frame(30, 11, 62, 36, INK);
      p.rect(56, 8, 10, 4, INK); p.rect(58, 6, 6, 2, DARK);      /* the mirror */
      /* the partition and its small screen, with the meter's fare */
      p.rect(93, 10, 35, 80, INK);
      p.rect(95, 12, 31, 76, DARK);
      p.box(98, 28, 24, 18, INK);
      p.rect(100, 30, 20, 12, a === "meter" || a === "stop" ? PAPER : MID);
      p.digits("18", 102, 32, INK);
      p.dot(110, 36, INK);
      p.digits("40", 112, 32, INK);
      p.rect(100, 44, 20, 1, MID);
      /* the air conditioning: a snowflake on the panel */
      if (picks["window"] === "ac") {
        p.line(86, 52, 94, 60, PAPER); p.line(94, 52, 86, 60, PAPER);
        p.line(90, 50, 90, 62, PAPER); p.dot(87, 57, PAPER); p.dot(93, 55, PAPER);
      }
      /* the driver, turned to us at the stop */
      K.person(p, 137, 24, { hair: "cap", cap: INK, shirt: DARK, mood: mood }, t, s.talk);
      /* the back seat in front of us */
      p.rect(0, 78, 160, 18, MID);
      p.rect(0, 76, 160, 2, INK);
      p.dither(0, 80, 160, 16, DARK, 4);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 2-4 the street: a crosswalk, the walk signal, buildings, a street sign and a passer-by ---- */
  S.street = {
    acts: ["point", "walk"],
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", picks = s.picks || {};
      var go = picks["go"] === "walk" ? "walk" : "far", i;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 60, MID, 4);
      /* the buildings along the back */
      [[0, 22, 26], [28, 16, 30], [60, 26, 22], [84, 20, 18]].forEach(function (b, k) {
        p.rect(b[0], 58 - b[1], b[2], b[1], k % 2 ? MID : DARK);
        p.rect(b[0], 58 - b[1], b[2], 1, INK);
        for (var wy = 44 - b[1]; wy < 54; wy += 7)
          for (var wx = b[0] + 4; wx < b[0] + b[2] - 3; wx += 7) p.rect(wx, wy, 3, 3, PAPER);
      });
      /* the sign with its street number */
      p.rect(100, 14, 24, 3, INK);
      p.box(100, 16, 24, 12, INK);
      p.digits("42", 108, 19, PAPER);
      p.rect(113, 28, 3, 32, DARK);
      /* the sidewalk and the road with the crosswalk */
      p.rect(0, 58, 160, 38, MID);
      p.rect(0, 62, 96, 34, DARK);
      for (i = 0; i < 8; i++) p.rect(6 + i * 11, 66, 6, 26, PAPER);
      p.rect(0, 62, 96, 1, INK);
      p.rect(94, 58, 2, 38, INK);
      /* the walk signal */
      walkSignal(p, 18, 22, a === "walk", t);
      /* the passer-by; the branch shows a pointing arm or a map on the phone */
      K.person(p, 132, 26, { hair: "short", shirt: PAPER }, t, s.talk);
      if (go === "walk") {
        K.reach(p, 118, 102, 52);
        p.box(88, 46, 22, 20, PAPER);
        p.frame(88, 46, 22, 20, INK);
        p.line(91, 62, 97, 54, INK); p.line(97, 54, 103, 58, INK); p.line(103, 58, 107, 50, INK);
        p.disc(97, 54, 1, INK); p.disc(107, 50, 1, INK);
      } else if (a === "point") {
        K.reach(p, 118, 88, 44);
        p.rect(85, 43, 5, 2, PAPER);
      } else {
        K.restArm(p, 118, 66);
      }
      K.restArm(p, 146, 66);
      if (a === "walk") p.dither(0, 88, 96, 8, MID, 2);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- the thing handed over in the cab: a printed receipt, torn at the bottom ---- */
  S.dishes["taxi receipt"] = {
    zh: "出租车小票", w: 40, h: 44, draw: function (p, cx, base) {
      var x = cx - 18, y = base - 42, w = 36, h = 40, i;
      p.rect(x, y, w, h, PAPER);
      p.frame(x, y, w, h, INK);
      p.rect(x + 4, y + 4, 16, 1, INK);
      p.rect(x + 4, y + 8, 26, 1, MID);
      p.rect(x + 4, y + 11, 21, 1, MID);
      p.rect(x + 4, y + 14, 24, 1, MID);
      p.rect(x + 4, y + 19, 26, 1, INK);
      p.digits("18", x + 5, y + 24, INK);
      p.dot(x + 14, y + 28, INK);
      p.digits("40", x + 17, y + 24, INK);
      p.rect(x + 4, y + 32, 20, 1, MID);
      p.rect(x + 4, y + 35, 14, 1, MID);
      /* the torn edge */
      for (i = 0; i < w; i += 4) { p.rect(x + i, y + h - 1, 2, 1, PAPER); p.rect(x + i + 2, y + h - 1, 2, 1, INK); }
    }
  };
})(Scenes);
