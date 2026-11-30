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

  /* ---- the dishes a learner can order: small, recognisable, each in its own box ----
     draw(p, cx, base, t) paints inside [cx - w/2, cx + w/2] x [base - h, base]; the box is what the serve
     moment makes a target, so every pen keeps to it. */
  function plate(p, x, y, w) {
    p.rect(x - w, y - 4, 2 * w + 1, 4, PAPER); p.frame(x - w, y - 4, 2 * w + 1, 4, INK);
    p.rect(x - w + 3, y - 5, 2 * w - 5, 1, PAPER);
  }
  function glass(p, x, y, fill, straw) {
    p.box(x - 4, y - 13, 9, 13, PAPER);
    p.rect(x - 3, y - 11, 7, 9, fill);
    p.rect(x - 4, y - 13, 9, 1, INK); p.rect(x - 4, y - 13, 1, 3, INK); p.rect(x + 4, y - 13, 1, 3, INK);
    if (straw) p.line(x + 2, y - 14, x + 5, y - 20, MID);
  }
  function burgerPen(p, x, y, cheese) {
    p.disc(x, y - 9, 8, INK); p.disc(x, y - 9, 7, MID);              /* the top bun */
    p.rect(x - 8, y - 9, 17, 2, PAPER); p.rect(x - 9, y - 7, 19, 1, INK);
    if (cheese) { p.rect(x - 9, y - 7, 19, 2, PAPER); p.rect(x + 8, y - 6, 3, 2, PAPER); p.rect(x - 10, y - 6, 2, 2, PAPER); }
    p.rect(x - 8, y - 6, 17, 2, MID); p.dither(x - 8, y - 6, 17, 2, PAPER, 2);   /* lettuce */
    p.rect(x - 8, y - 4, 17, 2, INK);                                /* the patty */
    p.box(x - 8, y - 2, 17, 2, MID);                                 /* the bottom bun */
    p.dot(x - 3, y - 13, PAPER); p.dot(x + 3, y - 14, PAPER); p.dot(x + 5, y - 12, PAPER);   /* sesame */
  }
  var DISHES = {
    "lemonade": { zh: "柠檬水", w: 16, h: 22, draw: function (p, x, y) {
      glass(p, x, y, MID, true);
      p.dither(x - 3, y - 10, 7, 7, PAPER, 2); p.disc(x + 5, y - 14, 2, MID); p.dot(x + 5, y - 15, PAPER);
    } },
    "iced tea": { zh: "冰红茶", w: 16, h: 22, draw: function (p, x, y) {
      glass(p, x, y, DARK, true);
      p.rect(x - 2, y - 10, 2, 2, PAPER); p.rect(x + 1, y - 7, 2, 2, PAPER); p.rect(x - 1, y - 5, 2, 2, PAPER);
    } },
    "water": { zh: "白水", w: 12, h: 17, draw: function (p, x, y) {
      glass(p, x, y, MID, false);
      p.rect(x - 3, y - 8, 7, 6, INK); p.dither(x - 3, y - 8, 7, 6, PAPER, 2);
    } },
    "soup of the day": { zh: "例汤", w: 32, h: 17, hot: true, draw: function (p, x, y) {
      p.rect(x - 13, y - 5, 27, 4, PAPER); p.frame(x - 13, y - 5, 27, 4, INK);       /* the saucer */
      p.disc(x, y - 9, 8, INK); p.disc(x, y - 9, 7, PAPER);                          /* the bowl */
      p.rect(x - 7, y - 12, 15, 3, MID); p.dither(x - 6, y - 12, 13, 2, PAPER, 2);   /* the soup */
      p.rect(x - 8, y - 9, 17, 1, INK);
      p.rect(x + 10, y - 15, 1, 7, INK); p.rect(x + 11, y - 16, 2, 1, INK);          /* the spoon */
    } },
    "garlic bread": { zh: "蒜香面包", w: 30, h: 14, draw: function (p, x, y) {
      plate(p, x, y, 13);
      for (var q = 0; q < 3; q++) { p.box(x - 12 + q * 8, y - 10 - (q % 2), 8, 6, MID); p.rect(x - 11 + q * 8, y - 9 - (q % 2), 5, 1, PAPER); }
    } },
    "chicken salad": { zh: "鸡肉沙拉", w: 32, h: 20, draw: function (p, x, y) {
      plate(p, x, y, 14);
      p.disc(x, y - 10, 9, INK); p.disc(x, y - 10, 8, MID);
      p.dither(x - 7, y - 16, 15, 8, DARK, 2);
      p.rect(x - 4, y - 13, 3, 2, PAPER); p.rect(x + 2, y - 14, 3, 2, PAPER); p.rect(x, y - 10, 3, 2, PAPER);
    } },
    "burger": { zh: "汉堡", w: 22, h: 18, draw: function (p, x, y) { burgerPen(p, x, y, false); } },
    "cheeseburger": { zh: "芝士汉堡", w: 24, h: 19, draw: function (p, x, y) { burgerPen(p, x, y, true); } },
    "steak": { zh: "牛排", w: 34, h: 14, hot: true, draw: function (p, x, y) {
      plate(p, x, y, 15);
      p.rect(x - 8, y - 11, 17, 3, INK); p.rect(x - 7, y - 10, 15, 8, DARK); p.rect(x - 6, y - 9, 13, 6, INK);
      p.line(x - 3, y - 8, x + 3, y - 8, MID); p.line(x - 3, y - 6, x + 3, y - 6, MID);
      p.rect(x + 9, y - 9, 2, 3, MID); p.dot(x + 10, y - 10, MID);                 /* a sprig of herb */
    } },
    "apple pie": { zh: "苹果派", w: 30, h: 15, draw: function (p, x, y) {
      plate(p, x, y, 13);
      p.rect(x - 8, y - 10, 16, 6, MID); p.rect(x - 9, y - 9, 18, 4, PAPER); p.frame(x - 9, y - 9, 18, 4, INK);
      p.line(x - 6, y - 9, x - 4, y - 5, MID); p.line(x - 1, y - 9, x + 1, y - 5, MID);
      p.rect(x + 8, y - 6, 3, 2, PAPER);                                         /* a fork */
    } },
    "ice cream": { zh: "冰淇淋", w: 18, h: 22, draw: function (p, x, y) {
      p.box(x - 5, y - 9, 11, 9, PAPER); p.rect(x - 5, y - 9, 11, 1, INK);
      p.rect(x - 4, y - 6, 9, 1, MID); p.rect(x - 4, y - 3, 9, 1, MID);
      p.disc(x - 3, y - 12, 4, MID); p.disc(x + 3, y - 12, 4, MID); p.disc(x, y - 15, 4, MID);
      p.dot(x, y - 18, INK); p.rect(x, y - 19, 1, 2, INK);                       /* the cherry */
      p.line(x + 8, y - 18, x + 6, y - 4, INK);                                  /* the spoon */
    } },
    "fries": { zh: "薯条", w: 18, h: 22, draw: function (p, x, y) {
      for (var k = 0; k < 6; k++) { p.rect(x - 5 + k * 2, y - 20 + (k % 2) * 3, 1, 9, MID); p.dot(x - 5 + k * 2, y - 21 + (k % 2) * 3, INK); }
      p.box(x - 6, y - 10, 13, 10, DARK); p.rect(x - 5, y - 9, 11, 2, PAPER); p.rect(x - 5, y - 5, 11, 1, INK);
      p.dot(x, y - 3, PAPER); p.dot(x + 3, y - 3, PAPER);
    } },
    "latte": { zh: "拿铁", w: 15, h: 17, hot: true, draw: function (p, x, y) {
      p.box(x - 4, y - 12, 9, 12, PAPER); p.rect(x - 3, y - 9, 7, 4, DARK); p.rect(x - 5, y - 14, 11, 2, INK);
      p.dither(x - 4, y - 12, 9, 1, MID, 2);
    } }
  };

  /* the serve moment: the dishes are set down one at a time (0, .65, 1.3, 1.95 s) on the table/counter/tray,
     their box where the app makes each a target; t is ms since the serve began */
  var SERVE_POS = { 1: [80], 2: [58, 102], 3: [42, 80, 118], 4: [30, 66, 100, 132] };
  function servePlace(items, t, base, dx) {
    var list = Array.isArray(items) ? items : [], n = Math.min(4, list.length), pos = SERVE_POS[n] || SERVE_POS[4], out = [];
    var shift = dx || 0;
    for (var i = 0; i < n; i++) {
      var at = i * 650, d = DISHES[list[i]] || { w: 18, h: 12 };
      if (t < at) continue;
      var drop = t < at + 220 ? 5 - Math.round(5 * (t - at) / 220) : 0;   /* lowered onto the table */
      var half = Math.ceil(d.w / 2), cx = Math.max(half + 2, Math.min(158 - half, pos[i] + shift));
      out.push({ i: i, item: list[i], cx: cx, base: base, w: d.w, h: d.h, drop: drop, at: at });
    }
    return out;
  }
  function serveSpots(items, t, base, dx) {
    return servePlace(items, t, base, dx).map(function (d) {
      return { i: d.i, item: d.item, x: d.cx - Math.ceil(d.w / 2) - 2, y: d.base - d.h - d.drop - 2, w: d.w + 4, h: d.h + 4 };
    });
  }
  function serveDraw(p, items, t, base, dx) {
    var placed = servePlace(items, t, base, dx);
    for (var i = 0; i < placed.length; i++) {
      var d = placed[i], def = DISHES[d.item];
      if (def) def.draw(p, d.cx, d.base - d.drop, t);
      else { p.box(d.cx - 8, d.base - 6, 17, 6, PAPER); p.frame(d.cx - 8, d.base - 6, 17, 6, INK); }
      if (def && def.hot && t > d.at + 240) steam(p, d.cx - 2, d.base - d.h - 2 - d.drop, t, MID);
    }
    return placed;
  }
  /* the arm of whoever brings the food, to the plate being set down (if one is); only for a plate well to
     their left, since an arm drawn backwards would look broken */
  function serveArm(p, sx, base, placed, t) {
    for (var i = 0; i < placed.length; i++) {
      var hx = placed[i].cx + Math.round(placed[i].w / 2) + 3;
      if (hx > sx - 22) continue;
      if (placed[i].drop > 0 || t - placed[i].at < 260) {
        reach(p, sx - 14, hx, base - 8 - placed[i].drop);
        return;
      }
    }
  }

  /* a paper cup, base at (x, y) */
  function cup(p, x, y) { p.box(x, y - 11, 8, 11, PAPER); p.rect(x + 1, y - 7, 6, 4, DARK); p.rect(x - 1, y - 13, 10, 2, INK); }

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
      if (s.act === "serve") { serveDraw(p, s.show || [], t, 70); return; }
      if (s.act === "hand") { reach(p, bx - 14, bx - 45, 56); cup(p, bx - 50, 62); steam(p, bx - 49, 47, t); }
      else restArm(p, bx - 19, 71);
      restArm(p, bx + 14, 71);
      p.box(12, 60, 9, 10, PAPER); p.rect(13, 65, 7, 4, MID); p.rect(11, 59, 11, 2, INK);    /* tip jar */
      if (s.act === "machine") { cup(p, 53, 70); steam(p, 54, 54, t); }
    },
    spots: function (show, t) { return serveSpots(show, t, 70); }
  };

  /* ---- 4-2 and 4-3 the restaurant: our table in front, the server standing on the right ---- */
  var diner = {
    acts: ["menu", "water", "soup", "bread", "food", "dessert", "check", "reader", "sulk", "beam", "frozen", "serve"],
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "menu";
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
      /* the meal arrives: the whole table in front, each dish set down in its turn */
      if (a === "serve") {
        p.rect(0, 70, 160, 4, INK); p.rect(0, 74, 160, 22, DARK); p.rect(0, 66, 160, 4, PAPER); p.frame(-1, 66, 161, 8, INK);
        p.dither(2, 76, 156, 18, INK, 4);
        var served = serveDraw(p, s.show || [], t, 68);
        serveArm(p, sx, 68, served, t);
        restArm(p, sx + 14, 71);
        return;
      }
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
    spots: function (show, t) { return serveSpots(show, t, 68); }
  };

  /* ---- 4-4 fast food: the cashier in a cap, a menu board of pictures, the order screen ---- */
  var burger = {
    acts: ["order", "tray", "number", "serve"],
    draw: function (g, t, st) {
      var p = pen(g), s = st || {}, a = s.act || "order";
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
      /* the order comes up: the tray on the counter, its dishes set down one by one */
      if (a === "serve") {
        p.box(30, 68, 118, 6, DARK); p.rect(32, 68, 114, 1, MID);
        var served = serveDraw(p, s.show || [], t, 68, 14);
        serveArm(p, cx, 68, served, t);
        return;
      }
      if (a === "tray" || a === "number") {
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
      restArm(p, cx + 15, 73);
    },
    spots: function (show, t) { return serveSpots(show, t, 68, 14); }
  };

  return { pen: pen, cafe: cafe, diner: diner, burger: burger, dishes: DISHES, serveSpots: serveSpots };
})();
if (typeof module !== "undefined") module.exports = Scenes;
