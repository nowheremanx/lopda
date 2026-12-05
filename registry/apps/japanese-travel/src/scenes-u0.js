/* Japanese for travel: unit 0's scenes (a shrine gate, a taiyaki stall, a street corner). MIT License. ES5.
   Adds to Scenes with the pens of src/scenes.js, 160 x 96, four tones, people on the right half and the key
   thing between rows 24 and 72. No text anywhere: the signs carry lines and marks only. */
(function (S) {
  var K = S.kit, INK = K.INK, DARK = K.DARK, MID = K.MID, PAPER = K.PAPER;
  var person = K.person, restArm = K.restArm, ellipse = K.ellipse, armTo = K.armTo, armBend = K.armBend;

  /* a wrapped sweet held out to the left: a sugar body and a twist of paper at each end */
  function candy(p, x, y) {
    ellipse(p, x, y + 1, 4, 3, MID);
    ellipse(p, x, y, 4, 3, INK);
    ellipse(p, x, y, 3, 2, PAPER);
    p.rect(x - 1, y - 1, 2, 2, MID);
    p.line(x - 4, y, x - 8, y - 2, INK); p.line(x - 4, y, x - 8, y + 2, INK);
    p.line(x + 4, y, x + 8, y - 2, INK); p.line(x + 4, y, x + 8, y + 2, INK);
    p.line(x - 8, y - 2, x - 8, y + 2, INK); p.line(x + 8, y - 2, x + 8, y + 2, INK);
  }

  /* a stone on a path, seen a little from above: an ink rim and a paper top */
  function stone(p, cx, cy, rx, ry) {
    ellipse(p, cx, cy + 1, rx, ry, DARK);
    ellipse(p, cx, cy, rx, ry, INK);
    ellipse(p, cx, cy - 1, rx - 1, Math.max(1, ry - 1), PAPER);
    p.rect(cx - rx + 2, cy - 1, 2, 1, MID);
  }

  /* a tree's canopy: overlapping rounds for an uneven edge, with light coming through the leaves */
  function canopy(p, x, y, r) {
    var k, a, rr;
    for (k = 0; k < 8; k++) {
      a = k * Math.PI / 4;
      p.disc(x + Math.round(Math.cos(a) * r * 0.6), y + Math.round(Math.sin(a) * r * 0.6), Math.round(r * 0.55), DARK);
    }
    p.disc(x, y, r - 1, DARK);
    for (k = 0; k < 20; k++) {
      a = (k * 2.39996) % (Math.PI * 2);
      rr = r * (0.25 + 0.7 * ((k * 7) % 11) / 11);
      p.dot(x + Math.round(Math.cos(a) * rr), y + Math.round(Math.sin(a) * rr), k % 3 ? MID : PAPER);
    }
  }

  /* ---- 0-1 the shrine's gate: a torii, the stone path, the old man with his broom ---- */
  var shrine = {
    acts: ["candy"], fy: 44,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 130, k, j, half;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 30, MID, 4);
      /* the far trees and the shrine's own grove */
      for (k = 0; k < 7; k++) p.disc(k * 26 + 6, 38, 10 + (k % 3) * 3, k % 2 ? DARK : MID);
      p.rect(0, 42, 160, 5, DARK); p.dither(2, 43, 156, 3, MID, 2);
      /* the ground, and the path that opens toward us */
      p.rect(0, 47, 160, 49, PAPER);
      p.dither(0, 84, 160, 12, MID, 4);
      for (j = 0; j < 49; j++) {
        half = 8 + Math.round(j * 0.34);
        p.rect(64 - half, 47 + j, 2 * half + 1, 1, MID);
      }
      for (j = 0; j < 49; j += 7) p.dither(64 - 9 - j, 47 + j, 4, 3, PAPER, 4);
      stone(p, 64, 54, 7, 3); stone(p, 59, 64, 7, 3); stone(p, 68, 74, 8, 3);
      stone(p, 61, 85, 8, 3); stone(p, 67, 94, 7, 3);
      /* two old trees flanking the path */
      p.rect(6, 26, 6, 62, INK); p.line(8, 48, 20, 38, INK); p.line(10, 40, 2, 30, INK);
      canopy(p, 9, 24, 14); canopy(p, 25, 36, 8); canopy(p, 2, 36, 8);
      /* the torii: two feet, two posts, the top beam with its upturned ends, the tie beam and the plaque */
      p.rect(38, 33, 11, 56, MID); p.frame(38, 33, 11, 56, INK);
      p.rect(80, 33, 11, 56, MID); p.frame(80, 33, 11, 56, INK);
      p.rect(36, 84, 15, 6, MID); p.frame(36, 84, 15, 6, INK);
      p.rect(78, 84, 15, 6, MID); p.frame(78, 84, 15, 6, INK);
      p.rect(42, 33, 2, 56, PAPER); p.rect(84, 33, 2, 56, PAPER);
      p.rect(28, 22, 72, 5, INK);
      p.rect(24, 20, 7, 4, INK); p.rect(97, 20, 7, 4, INK);
      p.rect(37, 32, 54, 3, INK);
      p.rect(59, 26, 11, 7, PAPER); p.frame(59, 26, 11, 7, INK);
      p.rect(62, 28, 5, 3, DARK);
      /* a stone lantern on the far side of the path, clear of the old man's arm */
      p.rect(18, 74, 12, 10, MID); p.frame(18, 74, 12, 10, INK);
      p.rect(22, 64, 3, 10, INK);
      p.rect(18, 57, 12, 7, PAPER); p.frame(18, 57, 12, 7, INK);
      p.rect(21, 60, 5, 3, MID);
      p.rect(15, 54, 18, 3, INK); p.rect(20, 51, 8, 3, INK);
      /* the old man, his broom stood in his right hand */
      person(p, x, 36, { hair: "short", shirt: PAPER, apron: MID }, t, s.talk);
      p.rect(x - 9, 54, 19, 2, MID);
      p.line(x + 21, 50, x + 24, 86, INK);
      p.rect(x + 19, 58, 5, 2, DARK);
      for (k = 0; k < 5; k++) p.line(x + 23, 86, x + 13 + k * 5, 95, MID);
      p.rect(x + 20, 82, 9, 2, INK);
      if (a === "candy") {
        armBend(p, x - 14, 57, x - 20, 64, x - 28, 60, PAPER);
        candy(p, x - 36, 60);
        armTo(p, x + 14, 57, x + 21, 58, PAPER);
      } else { armTo(p, x - 14, 57, x - 16, 76, PAPER); armTo(p, x + 14, 57, x + 21, 58, PAPER); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-2 the taiyaki stall: the keeper, the iron mould, the change ---- */
  var taiyaki = {
    acts: ["coin"], fy: 48,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 128, k;
      p.rect(0, 0, 160, 96, PAPER);
      /* the awning: striped cloth with a scalloped hem */
      for (k = 0; k < 8; k++) { p.rect(k * 20, 0, 10, 11, PAPER); p.rect(k * 20 + 10, 0, 10, 11, MID); }
      for (k = 0; k < 16; k++) p.disc(k * 10 + 5, 11, 5, k % 2 ? MID : PAPER);
      p.rect(0, 9, 160, 1, DARK);
      /* the stall's back wall and its menu board */
      p.rect(0, 12, 160, 36, MID); p.dither(2, 13, 156, 34, DARK, 4);
      p.rect(0, 12, 160, 1, INK);
      K.menuBoard(p, 8, 16, 30, 24);
      /* a price tag hung on a nail, lines only */
      p.line(50, 18, 50, 24, INK);
      p.rect(44, 24, 13, 17, PAPER); p.frame(44, 24, 13, 17, INK);
      p.rect(46, 28, 8, 1, MID); p.rect(46, 32, 6, 1, MID); p.rect(46, 36, 9, 1, MID);
      /* the keeper, the counter, the iron mould with three taiyaki in it, a tray of finished ones */
      person(p, x, 36, { hair: "bun", shirt: PAPER, apron: DARK }, t, s.talk);
      K.counterTop(p, 60);
      p.rect(8, 47, 54, 13, DARK); p.frame(8, 47, 54, 13, INK);
      p.rect(10, 49, 50, 2, MID);
      K.fishCake(p, 19, 55, 6, MID, INK);
      K.fishCake(p, 35, 55, 6, MID, INK);
      K.fishCake(p, 51, 55, 6, MID, INK);
      p.rect(68, 54, 34, 5, PAPER); p.frame(68, 54, 34, 5, INK);
      K.fishCake(p, 77, 53, 6, PAPER, INK);
      K.fishCake(p, 92, 53, 6, PAPER, INK);
      if (a === "coin") {
        if (t < 900) p.disc(108, 58, 5, INK), p.disc(108, 57, 4, MID), p.rect(107, 55, 2, 4, PAPER);
        else {
          K.coin(p, 104, 58, 4); K.coin(p, 112, 57, 4); K.coin(p, 108, 54, 4);
        }
        armBend(p, x - 14, 56, x - 20, 62, x - 24, 58, PAPER);
        restArm(p, x + 5, 58);
      } else { restArm(p, x - 20, 58); restArm(p, x + 4, 58); }
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  /* ---- 0-3 the street corner: the station far left, the crossing, a passer-by who points ---- */
  var crossing = {
    acts: ["point"], fy: 46,
    draw: function (g, t, st) {
      var p = S.pen(g), s = st || {}, a = s.act || "", x = 118, k;
      p.rect(0, 0, 160, 96, PAPER);
      p.dither(0, 0, 160, 58, MID, 4);
      /* the station on the far left: a wall, a roof over a dark doorway, steps going down inside it */
      p.rect(0, 18, 50, 42, PAPER);
      p.rect(0, 16, 50, 3, MID); p.rect(0, 15, 50, 1, INK);
      p.rect(4, 28, 42, 5, MID); p.frame(3, 27, 44, 7, INK);
      p.rect(3, 33, 44, 1, INK);
      p.rect(7, 34, 2, 26, INK); p.rect(41, 34, 2, 26, INK);
      /* a small sign on the roof's fascia: a train's front, two windows and a dark skirt */
      p.rect(9, 26, 14, 8, PAPER); p.frame(8, 25, 16, 10, INK);
      p.rect(11, 28, 10, 4, MID); p.rect(12, 29, 3, 2, PAPER); p.rect(17, 29, 3, 2, PAPER);
      p.rect(11, 32, 10, 1, DARK);
      /* the dark doorway and its steps, widening toward the street */
      p.rect(13, 33, 26, 27, DARK); p.frame(12, 32, 28, 29, INK);
      p.rect(15, 33, 22, 2, MID);
      for (k = 0; k < 4; k++) p.rect(25 - 6 - k * 2, 37 + k * 5, 12 + k * 4, 2, k % 2 ? MID : PAPER);
      p.rect(15, 57, 22, 3, MID);
      /* the row of shops across the street, and the taller corner block */
      p.rect(50, 30, 110, 16, MID);
      for (k = 0; k < 6; k++) p.rect(54 + k * 18, 33, 12, 11, PAPER);
      p.rect(50, 29, 110, 1, INK);
      p.rect(114, 10, 26, 36, PAPER); p.rect(140, 6, 20, 40, MID);
      p.rect(113, 9, 48, 2, INK); p.rect(139, 6, 2, 40, INK);
      for (k = 0; k < 2; k++) {
        p.box(118, 14 + k * 14, 8, 9, MID);
        p.box(130, 14 + k * 14, 7, 9, DARK);
        p.box(146, 12 + k * 14, 10, 9, PAPER);
      }
      /* the road, the zebra crossing running across it in bars that narrow toward the horizon */
      p.rect(0, 58, 160, 24, DARK);
      for (k = 0; k < 6; k++) p.rect(72 - 13 - k * 8, 60 + k * 4, 2 * (13 + k * 8), 2, PAPER);
      p.rect(0, 81, 160, 1, INK);
      p.rect(0, 82, 160, 14, PAPER); p.dither(0, 82, 160, 14, MID, 4);
      /* the passer-by, a bag over one shoulder; the finger goes left, at the station */
      person(p, x, 32, { hair: "short", shirt: MID }, t, s.talk);
      p.rect(x - 3, 50, 7, 2, PAPER);
      p.line(x + 8, 50, x + 13, 70, DARK); p.box(x + 8, 64, 10, 9, DARK);
      if (a === "point") {
        armBend(p, x - 14, 52, x - 26, 44, x - 39, 42, MID);
        p.rect(x - 43, 39, 8, 7, PAPER); p.frame(x - 43, 39, 8, 7, INK);
        p.rect(x - 47, 41, 4, 2, PAPER); p.rect(x - 47, 40, 4, 1, INK); p.rect(x - 47, 43, 4, 1, INK);
      } else restArm(p, x - 20, 80);
      restArm(p, x + 4, 80);
    },
    spots: function (show, t) { return K.serveSpots(show, t); }
  };

  S.shrine = shrine;
  S.taiyaki = taiyaki;
  S.crossing = crossing;
})(Scenes);
