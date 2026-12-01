/* English travel: the scenes, drawn in code into a 160 x 96 buffer of the four tones (0 ink, 1 dark, 2 mid, 3 paper).
   MIT License. Each scene: { acts: [...], draw(g, t, st), spots(show, t) }; g = {W, H, buf}, t = ms since the
   scene began, st = {talk: true while the person on the right speaks, act: the latest act named by a line, or "",
   show: the dish items on the table for the "serve" act}. A dish ("cheeseburger", "steak", ...) is drawn by
   Scenes.dishes[item].draw(p, cx, base, t) inside a w x h box with its bottom centre at (cx, base), and
   Scenes.dishes[item].zh names it for the label; scene.spots(show, t) returns where each dish already set down
   sits, [{i, item, x, y, w, h}] in picture pixels, so the app can make it a target.
   Only rectangles, lines, discs and dither: no images, so a scene costs a few hundred bytes and can move.
   People stand on the right half and the important things sit in the middle band: the smallest screen
   crops 12 pixels from the top and the bottom. ES5 on purpose: the app is inlined into an iframe. */
var Scenes = (function () {
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;

  function pen(g) {
    function dot(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < g.W && y < g.H) g.buf[y * g.W + x] = c; }
    function rect(x, y, w, h, c) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) dot(i, j, c); }
    function frame(x, y, w, h, c) { rect(x, y, w, 1, c); rect(x, y + h - 1, w, 1, c); rect(x, y, 1, h, c); rect(x + w - 1, y, 1, h, c); }
    function box(x, y, w, h, fill) { rect(x, y, w, h, fill); frame(x, y, w, h, INK); }
    /* step 2: a checkerboard; step 4: a sparse grain */
    function dither(x, y, w, h, c, step) {
      for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++)
        if (step === 4 ? (i % 4 === 0 && j % 4 === ((i >> 2) & 1) * 2) : ((i + j) & 1) === 0) dot(i, j, c);
    }
    function line(x0, y0, x1, y1, c) {
      var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
      for (;;) { dot(x0, y0, c); if (x0 === x1 && y0 === y1) break; var e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    }
    function disc(cx, cy, r, c) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.6) dot(cx + i, cy + j, c); }
    /* digits 3 x 5, for prices and order numbers on screens in the scene */
    var DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
               "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"];
    function digits(str, x, y, c) {
      String(str).split("").forEach(function (ch, k) {
        var d = DIG[+ch]; if (!d) return;
        for (var i = 0; i < 15; i++) if (d[i] === "1") dot(x + k * 4 + i % 3, y + Math.floor(i / 3), c);
      });
    }
    return { dot: dot, rect: rect, frame: frame, box: box, dither: dither, line: line, disc: disc, digits: digits };
  }

  /* a person from the waist up, head centre at (x, y). o: {hair: "bun" | "short" | "cap" | "long", shirt, apron, cap}
     They blink every few seconds and their mouth moves while they talk. Returns where the shoulders are. */
  function person(p, x, y, o, t, talk) {
    var top = y + 18, shirt = o.shirt === undefined ? MID : o.shirt;
    p.rect(x - 15, top, 31, 96 - top, shirt);
    p.rect(x - 16, top + 2, 1, 96, INK); p.rect(x + 16, top + 2, 1, 96, INK); p.rect(x - 14, top - 1, 29, 1, INK);
    p.rect(x - 15, top, 1, 2, INK); p.rect(x + 15, top, 1, 2, INK);
    if (o.apron !== undefined) {
      p.box(x - 8, top + 3, 17, 96, o.apron);
      p.rect(x - 8, top - 1, 2, 5, o.apron); p.rect(x + 7, top - 1, 2, 5, o.apron);
    }
    p.box(x - 3, y + 11, 7, 8, PAPER);                    /* neck */
    p.disc(x, y, 11, INK); p.disc(x, y + 1, 10, PAPER);   /* head */
    var hair = o.hair || "short";
    if (hair === "cap") {
      p.rect(x - 11, y - 12, 23, 8, o.cap === undefined ? DARK : o.cap); p.frame(x - 11, y - 12, 23, 8, INK);
      p.rect(x - 16, y - 5, 18, 2, INK);                  /* the brim, to the left */
      p.rect(x + 9, y - 4, 3, 4, INK);
    } else {
      p.rect(x - 11, y - 11, 23, 7, INK); p.rect(x - 11, y - 4, 4, 6, INK); p.rect(x + 8, y - 4, 4, 4, INK);
      p.rect(x - 2, y - 5, 6, 2, INK);
      if (hair === "bun") p.rect(x + 9, y - 13, 5, 5, INK);
      if (hair === "long") { p.rect(x - 12, y - 2, 3, 16, INK); p.rect(x + 10, y - 2, 3, 16, INK); }
    }
    /* the face: mood "" (a smile), "beam" (eyes shut in arcs, a wide smile), "sulk" (brows down, mouth turned down),
       "frozen" (a straight mouth that stays still, a drop of sweat) */
    var mood = o.mood || "", blink = (t % 3400) < 140, open = talk && mood !== "frozen" && Math.floor(t / 160) % 2 === 0;
    if (mood === "beam") { [-5, 4].forEach(function (ex) { p.dot(x + ex - 1, y + 1, INK); p.rect(x + ex, y, 2, 1, INK); p.dot(x + ex + 2, y + 1, INK); }); }
    else if (blink && mood !== "frozen") { p.rect(x - 6, y + 1, 4, 1, INK); p.rect(x + 3, y + 1, 4, 1, INK); }
    else { p.rect(x - 5, y, 2, 3, INK); p.rect(x + 4, y, 2, 3, INK); }
    if (mood === "sulk") { p.line(x - 7, y - 3, x - 3, y - 2, INK); p.line(x + 8, y - 3, x + 4, y - 2, INK); }
    if (open) p.rect(x - 1, y + 5, 4, 3, INK);
    else if (mood === "beam") { p.rect(x - 3, y + 5, 7, 2, INK); p.rect(x - 2, y + 7, 5, 1, INK); }
    else if (mood === "sulk") { p.rect(x - 2, y + 6, 5, 1, INK); p.dot(x - 3, y + 7, INK); p.dot(x + 3, y + 7, INK); }
    else if (mood === "frozen") { p.rect(x - 3, y + 6, 7, 1, INK); p.rect(x + 13, y - 1, 2, 3, MID); p.dot(x + 13, y - 2, MID); p.frame(x + 12, y - 1, 4, 4, INK); }
    else { p.rect(x - 2, y + 6, 5, 1, INK); p.dot(x - 3, y + 5, INK); p.dot(x + 3, y + 5, INK); }
    p.rect(x - 8, y + 4, 2, 1, MID); p.rect(x + 7, y + 4, 2, 1, MID);
    return { top: top };
  }

  /* a forearm resting on a surface at y, the hand at hx */
  function restArm(p, hx, y) { p.box(hx, y - 8, 6, 8, MID); p.box(hx - 1, y - 3, 8, 4, PAPER); }
  /* an arm reaching left to (hx, hy) from the shoulder at sx */
  function reach(p, sx, hx, hy) { p.box(hx + 4, hy, sx - hx - 4, 6, MID); p.box(hx, hy - 1, 6, 8, PAPER); }

  function steam(p, x, y, t, c) {
    var col = c === undefined ? PAPER : c;
    for (var k = 0; k < 3; k++) {
      var ph = ((t / 90) + k * 6) % 18;
      var yy = y - ph, xx = x + k * 3 + Math.round(Math.sin((t / 260) + k * 2 + ph / 3) * 1.5);
      if (ph < 15) { p.dot(xx, yy, col); p.dot(xx, yy - 1, col); if (ph < 9) p.dot(xx + 1, yy - 2, col === PAPER ? MID : DARK); }
    }
  }

  /* little stars popping round a head at (x, y): four points that twinkle in turn */
  function stars(p, x, y, t) {
    [[-18, -10], [16, -14], [-14, 6], [19, 2]].forEach(function (d, k) {
      var on = Math.floor(t / 180 + k) % 3, cx = x + d[0], cy = y + d[1];
      if (on === 0) return;
      var r = on === 2 ? 3 : 1;
      p.rect(cx - r, cy, 2 * r + 1, 1, INK); p.rect(cx, cy - r, 1, 2 * r + 1, INK); if (on === 2) p.rect(cx - 1, cy - 1, 3, 3, INK);
    });
  }

  /* ---- the serve moment: a close-up of the table, seen from just above ----
     The whole 160 x 96 picture is the table (the diner's checked cloth, the burger place's tray, the cafe's
     counter), and every dish is drawn big, 36-50 px wide, so a learner can see what arrived. Each dish's box is
     [cx - w/2, cx + w/2] x [base - h, base]; spots(show, t) hands those boxes to the app as targets. */
  function ellipse(p, cx, cy, rx, ry, c) {
    for (var j = -ry; j <= ry; j++) {
      var k = 1 - (j * j) / (ry * ry);
      if (k < 0) continue;
      var half = Math.round(rx * Math.sqrt(k));
      p.rect(cx - half, cy + j, 2 * half + 1, 1, c);
    }
  }
  /* a plate a little from above, its rim's lowest point at base: an ink rim, a paper face, a mid well */
  function dishPlate(p, cx, base, rx, ry) {
    ellipse(p, cx, base - ry - 1, rx, ry, INK);
    ellipse(p, cx, base - ry - 2, rx - 1, Math.max(1, ry - 1), PAPER);
    ellipse(p, cx, base - ry - 3, Math.max(2, rx - 3), Math.max(1, ry - 2), MID);
    ellipse(p, cx, base - ry - 4, Math.max(1, rx - 4), Math.max(1, ry - 3), PAPER);
  }
  /* a tall glass a little from above: the drink, ice cubes and a straw */
  function tumbler(p, x, y, fill, lemon) {
    p.rect(x - 16, y - 30, 33, 28, PAPER);
    p.rect(x - 15, y - 28, 31, 25, fill); p.dither(x - 15, y - 28, 31, 25, PAPER, 4);
    p.rect(x - 16, y - 2, 33, 2, INK);                                   /* the base */
    p.rect(x - 17, y - 32, 2, 31, INK); p.rect(x + 16, y - 32, 2, 31, INK);
    p.rect(x - 10, y - 27, 7, 6, PAPER); p.rect(x + 3, y - 23, 7, 6, PAPER); p.rect(x - 4, y - 17, 7, 6, PAPER);
    ellipse(p, x, y - 34, 18, 4, INK); ellipse(p, x, y - 34, 17, 3, PAPER); ellipse(p, x, y - 34, 16, 2, MID);
    p.line(x + 6, y - 34, x + 12, y - 41, DARK); p.line(x + 7, y - 34, x + 13, y - 41, DARK);
    if (lemon) { p.disc(x + 14, y - 35, 5, INK); p.disc(x + 14, y - 35, 4, MID); p.rect(x + 11, y - 35, 7, 1, PAPER); }
  }
  /* a high burger: a plate, lettuce, the patty and a sesame bun */
  function burgerPen(p, x, y, cheese) {
    dishPlate(p, x, y, 19, 5);
    ellipse(p, x, y - 12, 15, 3, MID);
    ellipse(p, x, y - 14, 15, 3, INK);
    ellipse(p, x, y - 16, 14, 4, DARK);
    ellipse(p, x, y - 17, 16, 4, PAPER); p.dither(x - 16, y - 18, 33, 4, MID, 2);
    if (cheese) {
      p.rect(x - 19, y - 19, 38, 3, PAPER); p.rect(x - 20, y - 18, 3, 3, PAPER); p.rect(x + 18, y - 18, 3, 3, PAPER);
      p.line(x - 19, y - 19, x + 18, y - 19, MID);
    }
    ellipse(p, x, y - 26, 15, 9, INK); ellipse(p, x, y - 27, 14, 8, MID);
    p.dot(x - 7, y - 30, PAPER); p.dot(x, y - 33, PAPER); p.dot(x + 6, y - 30, PAPER); p.dot(x + 10, y - 26, PAPER);
  }
  /* a takeaway cup on the counter: a tapered paper body in a kraft sleeve, a lid that oversails it with a
     sip hole, and three wisps of steam from the hole (owner 2026-11-30: it was a small cup in a wide box).
     The box keeps the 44 px height of the other dishes, so the diner's two-row table still fits four */
  function latteCup(p, x, y, t) {
    var j, half, k, ph, sx, sy;
    for (j = 0; j < 28; j++) {
      half = 15 + Math.round(4 * j / 27);
      p.rect(x - half, y - 1 - j, 2 * half + 1, 1, INK);
      if (j > 0) p.rect(x - half + 1, y - 1 - j, 2 * half - 1, 1, PAPER);
    }
    for (j = 10; j <= 21; j++) {
      half = 15 + Math.round(4 * j / 27);
      p.rect(x - half + 1, y - 1 - j, 2 * half - 1, 1, j === 10 || j === 21 ? MID : DARK);
    }
    p.disc(x, y - 16, 2, PAPER); p.line(x - 1, y - 17, x + 1, y - 15, MID);       /* the sleeve's bean */
    p.rect(x - 21, y - 32, 43, 5, INK); p.rect(x - 20, y - 31, 41, 1, MID);
    ellipse(p, x, y - 33, 22, 4, INK); ellipse(p, x, y - 34, 21, 3, PAPER);
    ellipse(p, x, y - 34, 15, 2, MID);
    p.rect(x + 3, y - 36, 7, 2, INK); p.rect(x + 4, y - 36, 5, 1, DARK);          /* the sip hole */
    for (k = 0; k < 3; k++) {
      ph = Math.floor(((t || 0) / 170 + k * 3) % 6);       /* 0-5, so the top wisp stays inside the box */
      sx = x + 3 + k * 3 + Math.round(Math.sin((t || 0) / 340 + k * 2 + ph));
      sy = y - 38 - ph;
      p.dot(sx, sy, PAPER); p.dot(sx, sy - 1, PAPER);
      if (ph < 4) p.dot(sx, sy - 2, PAPER);
      if (ph < 2) p.dot(sx + 1, sy - 3, PAPER);
    }
  }
  /* a hot latte in a mug on a saucer, seen a little from above, with steam (4-1's "for here") */
  function hotHere(p, x, y, t) {
    var j, k, ph, sx, sy;
    ellipse(p, x, y - 3, 22, 3, INK); ellipse(p, x, y - 4, 21, 2, PAPER);
    for (j = 0; j < 24; j++) {
      var half = 14 + Math.round(2 * j / 23);
      p.rect(x - half, y - 8 - j, 2 * half + 1, 1, INK);
      if (j > 0) p.rect(x - half + 1, y - 8 - j, 2 * half - 1, 1, PAPER);
    }
    p.rect(x - 13, y - 14, 27, 1, MID);
    p.disc(x, y - 20, 2, MID); p.rect(x - 1, y - 21, 1, 3, MID);
    p.line(x + 15, y - 25, x + 21, y - 21, INK); p.line(x + 21, y - 21, x + 21, y - 14, INK); p.line(x + 21, y - 14, x + 15, y - 11, INK);
    p.line(x + 15, y - 23, x + 19, y - 20, MID); p.line(x + 19, y - 20, x + 19, y - 15, MID); p.line(x + 19, y - 15, x + 15, y - 13, MID);
    ellipse(p, x, y - 31, 17, 3, INK); ellipse(p, x, y - 32, 16, 2, DARK);
    for (k = 0; k < 3; k++) {
      ph = Math.floor(((t || 0) / 220 + k * 4) % 5);
      sx = x - 3 + k * 3 + Math.round(Math.sin((t || 0) / 300 + k * 2));
      sy = y - 34 - ph;
      p.dot(sx, sy, PAPER); if (ph < 3) p.dot(sx, sy - 1, PAPER); if (ph < 1) p.dot(sx + 1, sy - 2, PAPER);
    }
  }
  /* an iced latte to go: a clear tapered cup, coffee under milk, ice cubes, a dome lid and a straw */
  function icedTogo(p, x, y, t) {
    var j, half;
    for (j = 0; j < 25; j++) {
      half = 15 + Math.round(3 * j / 24);
      p.rect(x - half, y - 2 - j, 2 * half + 1, 1, INK);
      if (j > 0) p.rect(x - half + 1, y - 2 - j, 2 * half - 1, 1, j < 13 ? DARK : PAPER);
    }
    p.rect(x - 16, y - 1, 33, 1, INK);
    for (j = -12; j <= 12; j++) p.dot(x + j, y - 15 + (Math.abs(j) % 3 === 0 ? 1 : 0), MID);
    p.box(x - 9, y - 11, 6, 6, PAPER); p.box(x + 1, y - 20, 6, 6, MID); p.box(x - 4, y - 6, 5, 5, MID);
    p.rect(x - 19, y - 28, 39, 2, INK);
    ellipse(p, x, y - 31, 18, 4, INK); ellipse(p, x, y - 32, 17, 3, PAPER); ellipse(p, x, y - 32, 13, 1, MID);
    p.line(x + 5, y - 34, x + 12, y - 42, INK); p.line(x + 6, y - 34, x + 13, y - 42, MID);
  }
  /* an iced latte for here: a tall glass with the two layers, ice cubes and a straw, no lid */
  function icedHere(p, x, y, t) {
    p.rect(x - 17, y - 30, 35, 29, INK);
    p.rect(x - 16, y - 29, 33, 27, PAPER);
    p.rect(x - 15, y - 14, 31, 10, DARK);
    p.rect(x - 15, y - 24, 31, 10, PAPER); p.dither(x - 15, y - 24, 31, 10, MID, 4);
    p.rect(x - 15, y - 15, 31, 1, MID);
    p.box(x - 10, y - 21, 6, 6, MID); p.box(x + 2, y - 11, 6, 6, PAPER); p.box(x - 3, y - 6, 5, 5, MID);
    p.rect(x - 16, y - 2, 33, 2, INK);
    ellipse(p, x, y - 30, 17, 3, INK); ellipse(p, x, y - 31, 16, 2, PAPER); ellipse(p, x, y - 31, 13, 1, MID);
    p.line(x + 6, y - 32, x + 12, y - 41, INK); p.line(x + 7, y - 32, x + 13, y - 41, MID);
  }
  /* the app hands in the resolved notebook (each branch's first value under the saved picks); the art reads the
     value it holds, and only a notebook missing entirely falls back to the taught first value (to go) */
  function cupWhere(picks) {
    return picks && picks["latte-where"] ? picks["latte-where"] : "togo";
  }
  /* a cup for the close-up: the item says hot or iced, the notebook says here or to go */
  function latteDish(p, x, y, t, iced, picks) {
    var where = cupWhere(picks);
    if (iced) { if (where === "here") icedHere(p, x, y, t); else icedTogo(p, x, y, t); }
    else if (where === "here") hotHere(p, x, y, t);
    else latteCup(p, x, y, t);
  }
  /* the little cup the barista hands over: the same branch, at scene size, left edge at x (8-13 px wide) */
  function cupFor(p, x, y, t, iced, where) {
    if (iced) {
      if (where === "here") {
        p.rect(x, y - 10, 9, 10, PAPER); p.frame(x, y - 10, 9, 10, INK);
        p.rect(x + 1, y - 4, 7, 3, DARK); p.dot(x + 3, y - 7, MID); p.dot(x + 6, y - 5, MID);
        p.line(x + 6, y - 10, x + 9, y - 14, INK);
      } else {
        p.rect(x + 1, y - 9, 7, 9, PAPER); p.frame(x + 1, y - 9, 7, 9, INK);
        p.rect(x + 2, y - 4, 5, 3, DARK);
        ellipse(p, x + 4, y - 10, 4, 2, INK); p.line(x + 6, y - 11, x + 9, y - 15, INK);
      }
    } else if (where === "here") {
      p.box(x, y - 9, 9, 9, PAPER);
      p.rect(x + 9, y - 7, 2, 4, INK);
      p.rect(x - 2, y - 1, 13, 2, PAPER); p.rect(x - 2, y, 13, 1, INK);
      p.dot(x + 4, y - 12, MID);
    } else {
      p.box(x, y - 11, 8, 11, PAPER); p.rect(x + 1, y - 7, 6, 4, DARK); p.rect(x - 1, y - 13, 10, 2, INK);
    }
  }

  var DISHES = {
    "lemonade": { zh: "柠檬水", w: 46, h: 44, draw: function (p, x, y) { tumbler(p, x, y, MID, true); } },
    "iced tea": { zh: "冰红茶", w: 46, h: 44, draw: function (p, x, y) { tumbler(p, x, y, DARK, false); } },
    "water": { zh: "白水", w: 40, h: 38, draw: function (p, x, y) {
      p.rect(x - 18, y - 32, 37, 32, PAPER); p.frame(x - 18, y - 32, 37, 32, INK);
      p.rect(x - 16, y - 29, 33, 27, MID); p.dither(x - 16, y - 29, 33, 27, PAPER, 4);
      p.rect(x - 14, y - 26, 4, 4, PAPER); p.dot(x + 7, y - 21, PAPER); p.dot(x + 2, y - 15, PAPER);
      ellipse(p, x, y - 32, 18, 3, INK); ellipse(p, x, y - 33, 17, 2, PAPER);
    } },
    "soup of the day": { zh: "例汤", w: 46, h: 40, hot: true, draw: function (p, x, y) {
      /* a bowl from the side on its saucer, so it reads as a bowl and not a plate: the saucer, the bowl's round
         belly, the soup's surface at the rim with a few croutons, the spoon standing in it */
      ellipse(p, x, y - 4, 22, 4, INK); ellipse(p, x, y - 5, 21, 3, PAPER); ellipse(p, x, y - 5, 14, 2, MID);
      p.rect(x - 7, y - 9, 15, 3, INK);                                   /* the foot */
      for (var j = 0; j < 14; j++) {
        var half = Math.round(18 * Math.sqrt(1 - (j * j) / (14 * 14)));
        p.rect(x - half, y - 9 - (14 - j) + 0, 2 * half + 1, 1, INK);
        if (half > 1) p.rect(x - half + 1, y - 9 - (14 - j), 2 * half - 1, 1, j > 9 ? MID : PAPER);
      }
      p.rect(x - 13, y - 18, 3, 1, MID); p.rect(x - 15, y - 16, 2, 1, MID); /* a shine on the belly */
      ellipse(p, x, y - 23, 18, 4, INK); ellipse(p, x, y - 23, 17, 3, PAPER);
      ellipse(p, x, y - 23, 15, 2, DARK); p.dither(x - 14, y - 24, 29, 3, MID, 2);
      p.rect(x - 7, y - 24, 3, 2, PAPER); p.rect(x + 4, y - 23, 3, 2, PAPER); p.rect(x - 1, y - 22, 2, 1, PAPER);
      /* the spoon: its handle out of the soup, up and to the right */
      p.line(x + 8, y - 24, x + 17, y - 37, INK); p.line(x + 9, y - 24, x + 18, y - 37, INK); p.line(x + 10, y - 24, x + 19, y - 37, MID);
    } },
    "garlic bread": { zh: "蒜香面包", w: 46, h: 32, draw: function (p, x, y) {
      dishPlate(p, x, y, 21, 6);
      for (var q = 0; q < 3; q++) {
        var bx = x - 15 + q * 10, by = y - 14 - (q % 2) * 3;
        p.box(bx, by, 13, 9, MID); p.rect(bx + 1, by + 1, 11, 2, PAPER);
        p.dot(bx + 3, by + 4, PAPER); p.dot(bx + 8, by + 5, PAPER);
      }
    } },
    "chicken salad": { zh: "鸡肉沙拉", w: 48, h: 36, draw: function (p, x, y) {
      dishPlate(p, x, y, 23, 7);
      ellipse(p, x, y - 14, 16, 8, DARK); p.dither(x - 13, y - 20, 27, 12, MID, 2);
      p.rect(x - 8, y - 19, 4, 3, PAPER); p.rect(x + 2, y - 20, 4, 3, PAPER); p.rect(x - 2, y - 15, 4, 3, PAPER); p.rect(x + 8, y - 16, 4, 3, PAPER);
      p.disc(x - 13, y - 15, 2, INK); p.disc(x + 13, y - 17, 2, INK);
    } },
    "burger": { zh: "汉堡", w: 42, h: 40, draw: function (p, x, y) { burgerPen(p, x, y, false); } },
    "cheeseburger": { zh: "芝士汉堡", w: 44, h: 42, draw: function (p, x, y) { burgerPen(p, x, y, true); } },
    "steak": { zh: "牛排", w: 48, h: 36, hot: true, draw: function (p, x, y) {
      dishPlate(p, x, y, 23, 8);
      /* the steak: a thick dark cut with paper grill marks across it and a fat edge, then a sprig and the side */
      ellipse(p, x - 4, y - 15, 15, 8, INK); ellipse(p, x - 4, y - 16, 13, 6, DARK);
      for (var g = 0; g < 4; g++) p.line(x - 14 + g * 6, y - 11, x - 8 + g * 6, y - 21, MID);
      p.rect(x - 15, y - 20, 6, 2, PAPER); p.rect(x - 17, y - 18, 3, 3, PAPER);
      p.line(x - 6, y - 24, x - 2, y - 21, INK); p.dot(x - 5, y - 25, INK); p.dot(x - 2, y - 25, INK); p.dot(x - 7, y - 22, INK);
      /* the side: mashed potato and three beans */
      ellipse(p, x + 15, y - 12, 6, 4, INK); ellipse(p, x + 15, y - 13, 5, 3, PAPER); p.dot(x + 14, y - 14, MID); p.dot(x + 17, y - 12, MID);
      p.line(x + 9, y - 6, x + 20, y - 7, DARK); p.line(x + 9, y - 5, x + 19, y - 6, INK);
    } },
    "apple pie": { zh: "苹果派", w: 46, h: 32, draw: function (p, x, y) {
      dishPlate(p, x, y, 21, 6);
      p.rect(x - 10, y - 18, 18, 3, PAPER); p.rect(x - 11, y - 15, 20, 6, MID); p.rect(x - 11, y - 9, 20, 2, DARK);
      p.rect(x - 11, y - 18, 20, 1, INK);
      p.line(x - 7, y - 18, x - 7, y - 10, INK); p.line(x - 2, y - 18, x - 2, y - 10, INK); p.line(x + 3, y - 18, x + 3, y - 10, INK);
      p.line(x - 10, y - 14, x + 8, y - 14, INK);
      p.rect(x + 12, y - 13, 7, 2, PAPER); p.rect(x + 16, y - 15, 2, 6, PAPER);
    } },
    "ice cream": { zh: "冰淇淋", w: 42, h: 40, draw: function (p, x, y) {
      ellipse(p, x, y - 2, 10, 2, INK); p.rect(x - 2, y - 8, 5, 6, PAPER); p.rect(x - 2, y - 8, 5, 1, INK);
      ellipse(p, x, y - 12, 19, 6, INK); ellipse(p, x, y - 13, 18, 5, PAPER);
      ellipse(p, x, y - 15, 16, 5, MID);
      p.disc(x - 8, y - 20, 5, MID); p.disc(x + 8, y - 20, 5, MID); p.disc(x, y - 23, 5, MID);
      p.rect(x - 9, y - 23, 3, 1, PAPER); p.rect(x + 5, y - 22, 3, 1, PAPER);
      p.disc(x, y - 28, 2, INK);
      p.line(x + 16, y - 30, x + 12, y - 14, INK); p.rect(x + 14, y - 31, 3, 3, INK);
    } },
    "fries": { zh: "薯条", w: 40, h: 42, draw: function (p, x, y) {
      for (var k = 0; k < 9; k++) {
        var fx = x - 15 + k * 4 - (k % 2), fy = y - 38 + (k % 3) * 3;
        p.rect(fx, fy, 3, 18, MID); p.rect(fx, fy, 1, 18, INK); p.dot(fx + 1, fy - 1, INK);
      }
      p.rect(x - 16, y - 21, 33, 3, INK);
      p.rect(x - 16, y - 18, 33, 16, DARK);
      p.rect(x - 15, y - 16, 31, 2, PAPER);
      p.rect(x - 15, y - 11, 31, 1, INK); p.dot(x - 4, y - 7, PAPER); p.dot(x + 5, y - 5, PAPER);
      p.rect(x - 16, y - 2, 33, 1, INK);
    } },
    "latte": { zh: "拿铁", w: 46, h: 44, draw: function (p, x, y, t, picks) { latteDish(p, x, y, t, false, picks); } },
    "iced latte": { zh: "冰拿铁", w: 46, h: 44, draw: function (p, x, y, t, picks) { latteDish(p, x, y, t, true, picks); } }
  };

  /* the place, seen from just above: the diner's checked cloth, the burger place's tray, the cafe's counter */
  function tableDiner(p) {
    /* a calm cloth: paper with a faint mid check, so the dishes on it stand out (owner, 2026-11-30: the bold
       check fought with the food) */
    p.rect(0, 0, 160, 96, PAPER);
    for (var x = 4; x < 160; x += 20) p.dither(x, 0, 8, 96, MID, 4);
    for (var y = 4; y < 96; y += 20) p.dither(0, y, 160, 8, MID, 4);
    p.rect(0, 92, 160, 4, MID); p.rect(0, 91, 160, 1, DARK);
  }
  function tableBurger(p) {
    p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 96, MID, 4);
    p.rect(4, 3, 152, 90, INK); p.rect(7, 6, 146, 84, MID);
    p.rect(10, 9, 140, 78, INK); p.rect(12, 11, 136, 74, PAPER);
    p.dither(12, 11, 136, 74, MID, 4);
    p.rect(5, 4, 150, 2, PAPER); p.rect(151, 4, 3, 88, PAPER);
  }
  function tableCafe(p) {
    /* a calm wooden counter (owner 2026-11-30: the striped counter swallowed the cup): mid planks, two seams,
       a few light grain streaks and a folded napkin at the left */
    p.rect(0, 0, 160, 96, MID);
    p.rect(0, 38, 160, 1, DARK);
    p.rect(0, 74, 160, 1, DARK);
    p.rect(108, 39, 1, 35, DARK);                                       /* the short joint of the two planks */
    [[10, 12, 14], [48, 8, 9], [120, 26, 12], [22, 58, 11], [130, 56, 10], [70, 88, 13]].forEach(function (g) {
      p.rect(g[0], g[1], g[2], 1, PAPER);
    });
    p.rect(0, 92, 160, 4, DARK); p.rect(0, 91, 160, 1, INK);
    /* the napkin, folded: paper with an ink edge, the lower-right fold a shade darker under its crease */
    p.rect(10, 68, 22, 15, PAPER); p.frame(10, 68, 22, 15, INK);
    for (var ny = 0; ny < 15; ny++) {
      var nl = Math.round(22 * ny / 14);
      p.dither(32 - nl, 68 + ny, nl, 1, MID, 2);
    }
    p.line(10, 68, 31, 82, MID); p.line(11, 68, 31, 81, INK);
  }
  /* 4-4's to-go close-up: the same calm counter, with nothing else on it */
  function tableCounter(p) {
    p.rect(0, 0, 160, 96, MID);
    p.rect(0, 38, 160, 1, DARK);
    p.rect(0, 74, 160, 1, DARK);
    p.rect(108, 39, 1, 35, DARK);
    [[10, 12, 14], [48, 8, 9], [120, 26, 12], [22, 58, 11], [130, 56, 10], [70, 88, 13]].forEach(function (g) {
      p.rect(g[0], g[1], g[2], 1, PAPER);
    });
    p.rect(0, 92, 160, 4, DARK); p.rect(0, 91, 160, 1, INK);
  }

  /* where the dishes sit, and when each is set down: 1-3 in a row, 4 as two rows of two, never overlapping */
  var SERVE_GAP = 6;             /* boxes 6 apart; their spots pad 2 each, so the targets keep 2 px between them */
  function serveBoxes(items) {
    var list = (Array.isArray(items) ? items : []).slice(0, 4), rows, out = [], n = 0;
    function width(it) { return (DISHES[it] || { w: 40 }).w; }
    function height(it) { return (DISHES[it] || { h: 30 }).h; }
    var oneRow = 0;
    list.forEach(function (it) { oneRow += width(it); });
    oneRow += SERVE_GAP * Math.max(0, list.length - 1);
    if (list.length <= 3 && oneRow <= 156) rows = [list];
    else { var half = Math.ceil(list.length / 2); rows = [list.slice(0, half), list.slice(half)]; }
    rows.forEach(function (row, r) {
      var total = SERVE_GAP * Math.max(0, row.length - 1), x, base;
      row.forEach(function (it) { total += width(it); });
      x = Math.max(2, Math.floor((160 - total) / 2));
      base = rows.length === 1 ? 84 : r === 0 ? 46 : 94;
      row.forEach(function (it) {
        var w = width(it), h = height(it);
        out.push({ i: n++, item: it, x: x, y: base - h, w: w, h: h, cx: x + Math.floor(w / 2), base: base });
        x += w + SERVE_GAP;
      });
    });
    return out;
  }
  /* the dishes already set down at t (0, .75, 1.5, 2.25 s), each lowered 6 px onto the table */
  function servePlace(items, t) {
    return serveBoxes(items).map(function (b) {
      var land = b.i * 750, drop = 0;
      if (t < land) return null;
      if (t < land + 260) drop = 6 - Math.round(6 * (t - land) / 260);
      return { i: b.i, item: b.item, x: b.x, y: b.y, w: b.w, h: b.h, cx: b.cx, base: b.base, drop: drop, at: land };
    }).filter(Boolean);
  }
  function serveSpots(items, t) {
    return servePlace(items, t).map(function (d) {
      return { i: d.i, item: d.item, x: d.x - 2, y: d.y - d.drop - 2, w: d.w + 4, h: d.h + 4 };
    });
  }
  function serveDraw(p, items, t, picks) {
    var placed = servePlace(items, t);
    for (var i = 0; i < placed.length; i++) {
      var d = placed[i], def = DISHES[d.item];
      if (def) def.draw(p, d.cx, d.base - d.drop, t, picks);
      else { p.box(d.cx - 12, d.base - 10, 25, 10, PAPER); p.frame(d.cx - 12, d.base - 10, 25, 10, INK); }
      if (def && def.hot && t > d.at + 300) steam(p, d.cx - 2, d.y - 2 - d.drop, t, MID);
    }
    return placed;
  }
  /* 4-4 to go: a tall paper bag standing on the counter, a wrapped burger and the fries peeking out of its
     crinkled open mouth, and the iced tea in a tall to-go cup beside it. The three boxes are the app's tap
     targets, each on a visible part: the burger and fries above the bag's front edge, the tea to the right. */
  function bagSpots(show) {
    var boxes = [
      { x: 18, y: 10, w: 26, h: 24 },
      { x: 44, y: 10, w: 24, h: 24 },
      { x: 94, y: 36, w: 34, h: 48 }
    ];
    return (Array.isArray(show) ? show : []).map(function (item, i) {
      var b = boxes[i] || { x: 8 + i * 48, y: 30, w: 40, h: 44 };
      return { i: i, item: item, x: b.x, y: b.y, w: b.w, h: b.h };
    });
  }
  /* the tea beside the bag: a tall, narrow to-go cup: one paper body, tea and ice showing, a sleeve, a flat
     lid and a straw */
  function liddedTea(p, x, y, t) {
    var j, half;
    for (j = 0; j < 30; j++) {
      half = 9 + Math.round(2 * j / 29);
      p.rect(x - half, y - 2 - j, 2 * half + 1, 1, INK);
      if (j > 0) p.rect(x - half + 1, y - 2 - j, 2 * half - 1, 1, PAPER);
    }
    for (j = 0; j < 14; j++) {
      half = 9 + Math.round(2 * j / 29);
      p.rect(x - half + 2, y - 2 - j, 2 * half - 3, 1, DARK);
    }
    p.box(x - 6, y - 9, 4, 4, PAPER); p.box(x + 1, y - 12, 4, 4, MID); p.box(x - 3, y - 5, 3, 3, MID);
    p.rect(x - 10, y - 20, 21, 7, DARK); p.rect(x - 11, y - 20, 23, 1, INK); p.rect(x - 11, y - 14, 23, 1, INK);
    p.disc(x, y - 17, 2, PAPER);
    p.rect(x - 13, y - 34, 27, 4, INK); p.rect(x - 12, y - 34, 25, 1, MID); ellipse(p, x, y - 35, 13, 2, PAPER);
    p.line(x + 4, y - 36, x + 8, y - 44, INK); p.line(x + 5, y - 36, x + 9, y - 44, MID);
    p.rect(x - 10, y - 1, 21, 1, INK);
  }
  /* a paper-wrapped round burger, a fold gathered at the top */
  function wrappedBurger(p, x, y) {
    ellipse(p, x, y - 15, 14, 13, INK);
    ellipse(p, x, y - 16, 13, 12, PAPER);
    p.line(x - 11, y - 13, x + 10, y - 19, INK); p.line(x - 10, y - 10, x + 11, y - 16, MID);
    p.line(x - 6, y - 27, x - 1, y - 33, INK); p.line(x - 1, y - 33, x + 4, y - 27, INK);
    p.line(x - 1, y - 33, x + 1, y - 26, MID);
    p.dot(x + 7, y - 24, MID); p.dot(x - 8, y - 20, MID);
  }
  /* the fries standing out of the bag, in their carton's lip */
  function bagFries(p, x, y) {
    for (var k = 0; k < 8; k++) {
      var fx = x - 12 + k * 3 + (k % 2), fy = y - 34 + (k % 3) * 2;
      p.rect(fx, fy, 2, 20, MID); p.rect(fx, fy, 1, 20, INK);
    }
    p.rect(x - 15, y - 15, 31, 3, INK); p.rect(x - 14, y - 12, 29, 10, DARK);
    p.rect(x - 14, y - 12, 29, 1, PAPER); p.dither(x - 13, y - 9, 27, 6, MID, 2);
  }
  /* a kraft bag's cut edge: small paper teeth along y, from x0 to x1 */
  function teeth(p, x0, x1, y) {
    for (var x = x0; x < x1; x += 4) { p.rect(x, y - 1, 2, 1, INK); p.dot(x + 2, y, INK); }
  }
  /* a paper bag standing open (owner 2026-12-01: the dark box did not read as a bag): a light kraft front with
     a cut, toothed top edge, the side gusset in shade with its folded-in V at the top, the flat bottom's fold,
     and the bag's dark inside showing behind the food. Drawn back wall, food, then the front over the food. */
  function paperBag(p, x, y, w, h, gw, inside) {
    var top = y - h;
    /* the back wall's inside, a little higher than the front edge */
    p.rect(x + 2, top - 6, w - 4, 7, DARK); p.frame(x + 2, top - 6, w - 4, 7, INK);
    teeth(p, x + 2, x + w - 2, top - 6);
    if (inside) inside();
    /* the front panel: light kraft (paper over a mid dither, apart from the counter), a light streak at its left, the bottom's fold two thirds down */
    p.rect(x, top, w - gw, h, PAPER); p.dither(x + 1, top + 1, w - gw - 2, h - 2, MID, 2);
    p.rect(x + 2, top + 3, 1, h - 6, PAPER);
    p.rect(x + 1, y - 8, w - gw - 2, 7, MID); p.dither(x + 1, y - 7, w - gw - 2, 6, DARK, 4);
    p.rect(x + 1, y - 8, w - gw - 2, 1, DARK);
    teeth(p, x, x + w - gw, top);
    /* the gusset: in shade, its centre crease, the V where it folds in at the top */
    p.rect(x + w - gw - 1, top, gw + 1, h, MID); p.frame(x + w - gw - 1, top, gw + 1, h, INK);
    p.dither(x + w - gw, top + 1, gw - 1, h - 2, DARK, 4);
    var cx = x + w - gw - 1 + Math.floor(gw / 2);
    p.line(x + w - gw - 1, top, cx, top + gw, INK); p.line(cx, top + gw, x + w - 1, top, INK);
    p.rect(cx, top + gw, 1, h - gw - 1, MID);
  }
  function bagDraw(p, items, t) {
    var list = Array.isArray(items) ? items : [];
    paperBag(p, 20, 84, 50, 48, 10, function () {
      if (list[0] !== undefined) wrappedBurger(p, 33, 44);
      if (list[1] !== undefined) bagFries(p, 52, 41);
    });
    if (list[2] !== undefined) liddedTea(p, 108, 84, t);
  }
  /* the bag on the counter, for 4-4's last act and photo card when it is to go: the same bag, small, food out of
     the mouth, the lidded tea beside it */
  function bagCounter(p) {
    paperBag(p, 52, 72, 28, 24, 6, function () {
      p.rect(56, 40, 9, 9, PAPER); p.frame(56, 40, 9, 9, INK); p.line(57, 43, 63, 42, MID);
      for (var k = 0; k < 4; k++) p.rect(67 + k * 2, 38 + (k % 2) * 2, 1, 9, MID);
      p.rect(66, 45, 9, 3, INK);
    });
    p.box(92, 52, 8, 16, PAPER); p.rect(93, 58, 6, 6, DARK); p.rect(90, 50, 12, 3, INK); p.line(99, 49, 102, 43, INK);
  }

  /* a window with a calm street behind it */
  function street(p, x, y, w, h) {
    p.rect(x, y, w, h, MID); p.dither(x, y, w, Math.floor(h * 0.55), PAPER, 2);
    p.rect(x, y + h - 10, w, 10, DARK);
    p.rect(x + 4, y + h - 18, 6, 8, DARK); p.rect(x + w - 14, y + h - 22, 9, 12, DARK);
    p.frame(x - 1, y - 1, w + 2, h + 2, INK); p.rect(x + Math.floor(w / 2) - 1, y - 1, 2, h + 2, INK); p.rect(x - 1, y + Math.floor(h / 2) - 1, w + 2, 2, INK);
  }

  /* ---- 4-1 the coffee shop: the barista behind the counter ---- */
  var cafe = {
    acts: ["machine", "hand", "stars", "serve"],
    draw: function (g, t, st) {
      var p = pen(g), s = st || {};
      var picks = s.picks || {}, iced = picks["latte-temp"] === "iced", where = cupWhere(picks);
      /* the meal, close up: the counter from just above, the cup set down on it */
      if (s.act === "serve") { tableCafe(p); serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 70, MID, 4);
      street(p, 4, 10, 30, 32);
      p.line(57, 0, 57, 5, INK); p.rect(51, 5, 13, 4, INK); p.rect(49, 9, 17, 1, INK); p.dither(47, 10, 21, 3, PAPER, 2);
      p.rect(76, 4, 38, 26, INK); p.frame(75, 3, 40, 28, DARK);
      for (var r = 0; r < 4; r++) { p.rect(80, 9 + r * 5, 13 + (r % 2) * 4, 1, MID); p.rect(101, 9 + r * 5, 9, 1, PAPER); }
      p.rect(40, 34, 32, 2, DARK);
      for (var c = 0; c < 4; c++) p.box(42 + c * 8, 28, 6, 6, PAPER);
      p.box(42, 46, 30, 24, DARK); p.rect(42, 46, 30, 3, INK);
      p.rect(47, 52, 4, 3, INK); p.rect(62, 52, 4, 3, INK); p.rect(54, 50, 6, 4, MID); p.rect(48, 55, 2, 3, INK); p.rect(63, 55, 2, 3, INK);
      var bx = 136;
      person(p, bx, 32, { hair: "bun", apron: DARK, mood: s.act === "stars" ? "beam" : "" }, t, s.talk);
      if (s.act === "stars") stars(p, bx, 32, t);
      p.box(bx - 4, 60, 9, 5, MID);                         /* apron pocket */
      p.rect(0, 70, 160, 3, INK); p.rect(0, 73, 160, 23, DARK);
      for (var x = 4; x < 160; x += 26) p.frame(x, 76, 22, 16, MID);
      p.rect(0, 93, 160, 3, INK);
      if (s.act === "hand") {
        reach(p, bx - 14, bx - 45, 56);
        cupFor(p, bx - 50, 62, t, iced, where);
        if (!iced) steam(p, bx - 49, 47, t);
      }
      else restArm(p, bx - 19, 71);
      restArm(p, bx + 14, 71);
      p.box(12, 60, 9, 10, PAPER); p.rect(13, 65, 7, 4, MID); p.rect(11, 59, 11, 2, INK);    /* tip jar */
      if (s.act === "machine") { cupFor(p, 53, 70, t, iced, where); if (!iced) steam(p, 54, 54, t); }
    },
    spots: function (show, t) { return serveSpots(show, t); }
  };

  /* ---- 4-2 and 4-3 the restaurant: our table in front, the server standing on the right ---- */
  var diner = {
    acts: ["menu", "water", "soup", "bread", "food", "dessert", "check", "reader", "sulk", "beam", "frozen", "serve"],
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "menu", picks = s.picks || {};
      /* the meal, close up: the checked cloth from just above, the dishes set down on it */
      if (a === "serve") { tableDiner(p); serveDraw(p, s.show || [], t, picks); return; }
      p.rect(0, 0, 160, 96, PAPER); p.dither(0, 0, 160, 56, MID, 4);
      /* wainscot and a booth along the back wall */
      p.rect(0, 50, 160, 2, INK); p.rect(0, 52, 160, 44, MID);
      for (var x = 2; x < 160; x += 10) p.rect(x, 54, 1, 40, DARK);
      street(p, 6, 8, 44, 30);
      /* a framed picture and two hanging lamps */
      p.box(64, 10, 22, 16, DARK); p.line(66, 23, 74, 15, PAPER); p.line(74, 15, 84, 23, PAPER);
      [30, 100].forEach(function (lx) { p.line(lx, 0, lx, 3, INK); p.rect(lx - 3, 3, 7, 2, INK); p.rect(lx - 5, 5, 11, 3, INK); p.dither(lx - 7, 8, 15, 3, PAPER, 2); });
      /* the server */
      var sx = 132, hy = 30;
      var mood = a === "sulk" || a === "beam" || a === "frozen" ? a : "";
      person(p, sx, hy, { hair: "short", shirt: PAPER, apron: INK, mood: mood }, t, s.talk);
      /* the table in front: its top, its edge, the things on it */
      p.rect(0, 70, 112, 4, INK); p.rect(0, 74, 112, 22, DARK); p.rect(0, 66, 112, 4, PAPER); p.frame(-1, 66, 113, 8, INK);
      p.dither(2, 76, 108, 18, INK, 4);
      if (a === "menu") { p.box(20, 56, 22, 12, PAPER); p.rect(23, 59, 10, 1, DARK); p.rect(23, 62, 14, 1, DARK); }
      if (a !== "menu") {   /* a glass of water stays once it came */
        p.box(70, 54, 8, 13, PAPER); p.rect(71, 59, 6, 7, MID); p.dot(73, 57, PAPER);
      }
      if (a === "soup") {
        p.rect(22, 63, 30, 5, PAPER); p.frame(22, 63, 30, 5, INK); p.box(27, 56, 20, 8, PAPER); p.rect(28, 57, 18, 3, MID); steam(p, 33, 52, t);
      }
      if (a === "bread") {
        p.rect(22, 64, 30, 4, PAPER); p.frame(22, 64, 30, 4, INK);
        for (var q = 0; q < 3; q++) { p.box(25 + q * 8, 58 - (q % 2), 8, 6, MID); p.rect(26 + q * 8, 59 - (q % 2), 6, 1, PAPER); }
      }
      if (a === "dessert") {
        p.rect(26, 64, 24, 4, PAPER); p.frame(26, 64, 24, 4, INK);
        p.box(30, 56, 16, 8, MID); p.line(30, 56, 46, 56, INK); for (var v = 32; v < 45; v += 3) p.dot(v, 59, PAPER); p.rect(44, 52, 4, 4, PAPER); p.frame(44, 52, 4, 4, INK);
      }
      if (a === "food") {
        /* a plate of salad: a rim, greens in two tones, a few bits of chicken */
        p.rect(20, 63, 40, 5, PAPER); p.frame(20, 63, 40, 5, INK); p.rect(24, 62, 32, 1, INK);
        p.disc(40, 59, 9, INK); p.disc(40, 59, 8, MID); p.rect(29, 63, 22, 1, MID);
        p.dither(33, 52, 15, 9, DARK, 2);
        p.rect(35, 55, 3, 2, PAPER); p.rect(42, 54, 3, 2, PAPER); p.rect(39, 58, 3, 2, PAPER); p.rect(45, 58, 2, 2, PAPER);
        p.box(63, 60, 2, 8, PAPER); p.rect(66, 58, 1, 10, INK);   /* fork and knife */
      }
      if (a === "check" || a === "sulk" || a === "beam" || a === "frozen") { p.box(36, 60, 18, 8, INK); p.rect(40, 62, 10, 1, MID); }
      /* the server's hands: a notepad while taking the order, the card reader at the end */
      if (a === "beam") stars(p, sx, hy, t);
      if (a === "reader") {
        reach(p, sx - 14, sx - 40, 52);
        p.box(sx - 46, 44, 12, 18, INK); p.rect(sx - 44, 46, 8, 5, MID);
        p.digits("15", sx - 44, 53, PAPER); p.digits("20", sx - 44, 58, MID);
      } else {
        p.box(sx - 24, 56, 9, 12, PAPER); p.rect(sx - 22, 59, 5, 1, DARK); p.rect(sx - 22, 62, 5, 1, DARK);
        p.box(sx - 18, 60, 7, 6, PAPER);
        var pen8 = a === "menu" && s.talk ? Math.floor(t / 200) % 2 : 0;   /* the pen moves while they take the order */
        p.line(sx - 14, 62 - pen8, sx - 19, 58 - pen8, INK);
      }
    },
    spots: function (show, t) { return serveSpots(show, t); }
  };

  /* ---- 4-4 fast food: the cashier in a cap, a menu board of pictures, the order screen ---- */
  var burger = {
    acts: ["order", "tray", "number", "serve"],
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "order", picks = s.picks || {}, togo = picks["meal-where"] === "togo";
      /* the meal, close up: the tray from just above, or the counter with a paper bag when it is to go */
      if (a === "serve") {
        if (togo) { tableCounter(p); bagDraw(p, s.show || [], t); }
        else { tableBurger(p); serveDraw(p, s.show || [], t, picks); }
        return;
      }
      p.rect(0, 0, 160, 96, PAPER);
      /* the menu board: three lit boxes with a burger, fries and a cup, prices as digits */
      p.rect(0, 0, 160, 30, INK);
      [[6, "burger"], [42, "fries"], [78, "cup"]].forEach(function (m) {
        var bx = m[0]; p.rect(bx, 3, 32, 24, DARK); p.frame(bx, 3, 32, 24, MID);
        if (m[1] === "burger") { p.rect(bx + 8, 9, 16, 4, MID); p.rect(bx + 7, 13, 18, 2, PAPER); p.rect(bx + 7, 15, 18, 2, INK); p.rect(bx + 8, 17, 16, 3, MID); }
        if (m[1] === "fries") { for (var f = 0; f < 5; f++) p.rect(bx + 10 + f * 2, 8 + (f % 2) * 2, 1, 6, PAPER); p.rect(bx + 9, 13, 12, 8, MID); }
        if (m[1] === "cup") { p.rect(bx + 11, 9, 10, 12, MID); p.rect(bx + 10, 8, 12, 2, PAPER); p.line(bx + 17, 8, bx + 19, 4, PAPER); }
        p.digits(m[1] === "burger" ? "6" : m[1] === "fries" ? "3" : "2", bx + 26, 20, PAPER);
      });
      /* the order number screen, its number blinking when the order is ready */
      p.rect(118, 4, 38, 22, DARK); p.frame(118, 4, 38, 22, MID);
      p.rect(122, 8, 30, 1, MID);
      if (a !== "number" || Math.floor(t / 400) % 2 === 0) p.digits("52", 130, 13, a === "number" ? PAPER : MID);
      p.rect(0, 30, 160, 2, DARK); p.dither(0, 32, 160, 40, MID, 4);
      /* a drinks machine on the left, cups stacked on it */
      p.box(6, 40, 34, 32, DARK); p.rect(9, 43, 28, 8, MID);
      for (var n = 0; n < 3; n++) { p.rect(11 + n * 9, 51, 5, 4, INK); p.rect(13 + n * 9, 55, 1, 2, INK); }
      p.rect(9, 64, 28, 2, INK);
      for (var u = 0; u < 3; u++) p.box(12 + u * 2, 32 - u * 3 + 6, 10, 4, PAPER);
      /* the cashier */
      var cx = 118;
      person(p, cx, 46, { hair: "cap", cap: DARK, shirt: DARK }, t, s.talk);
      p.rect(cx - 3, 70, 7, 3, PAPER);                        /* a name badge */
      /* the till on the counter, facing them */
      p.box(140, 60, 18, 12, INK); p.rect(142, 62, 14, 5, MID); p.rect(150, 72, 4, 2, INK);
      /* the counter */
      p.rect(0, 72, 160, 3, INK); p.rect(0, 75, 160, 21, MID); p.dither(0, 75, 160, 21, DARK, 2); p.rect(0, 93, 160, 3, INK);
      restArm(p, cx - 22, 73);
      if (a === "tray" || a === "number") {
        if (togo) {
          bagCounter(p);
        } else {
          p.box(46, 68, 52, 5, DARK);                          /* the tray */
          /* the burger: bun, lettuce, patty, bun */
          p.disc(60, 60, 8, INK); p.disc(60, 60, 7, MID); p.rect(52, 60, 17, 9, PAPER);
          p.rect(52, 60, 17, 2, INK); p.rect(51, 62, 19, 2, PAPER); p.dither(51, 62, 19, 2, MID, 2); p.rect(52, 64, 17, 2, INK); p.box(52, 66, 17, 3, MID);
          p.dot(57, 56, PAPER); p.dot(62, 55, PAPER); p.dot(64, 58, PAPER);
          /* the fries in their box */
          for (var k = 0; k < 6; k++) p.rect(74 + k * 2, 55 + (k % 2) * 2, 1, 7, PAPER);
          p.box(72, 61, 14, 8, MID); p.rect(72, 61, 14, 1, INK);
          /* the drink */
          p.box(88, 56, 9, 13, PAPER); p.rect(89, 60, 7, 4, DARK); p.rect(87, 54, 11, 2, INK); p.line(93, 53, 96, 47, INK);
        }
      }
      restArm(p, cx + 15, 73);
    },
    spots: function (show, t, picks) { return picks && picks["meal-where"] === "togo" ? bagSpots(show) : serveSpots(show, t); }
  };

  /* the drawing kit for the other units' scene files (src/scenes-u<N>.js): they add their scenes and their
     close-up things to Scenes and Scenes.dishes with the same pens, people and serve layout as unit 4 */
  var kit = {
    INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
    person: person, restArm: restArm, reach: reach, steam: steam, stars: stars, ellipse: ellipse,
    dishPlate: dishPlate, tumbler: tumbler, street: street, tableCounter: tableCounter,
    serveDraw: serveDraw, serveSpots: serveSpots
  };
  return { pen: pen, kit: kit, cafe: cafe, diner: diner, burger: burger, dishes: DISHES, serveSpots: serveSpots };
})();
if (typeof module !== "undefined") module.exports = Scenes;
