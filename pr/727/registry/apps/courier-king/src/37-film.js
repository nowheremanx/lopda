/* 单王: the film at the end. Once everybody is home, ten doors go by, one for each year, seen from the side of the one who ordered;
   the eleventh is your own. It runs by itself: 44 bars of music at 96 beats a minute are its clock, and every shot is a whole number
   of bars, so a pause goes back to the start of the shot and the music with it. The news over each door is that year's in
   36-years.js, shorter; what is said at the doors is made up. Where everything comes from: docs/decisions.md.
   To take the city lights out of the shot that counts your orders: FILM.LIGHTS = false. */
var FILM = { LIGHTS: true };
(function () {
  var I = 0, D = 1, M = 2, P = 3, PY = 58, PH = 104, FL = 150;       /* the picture, and its floor */
  function hash(a, b) { var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
  /* words in big dots: each is set once in a corner of the picture, which is painted over right after */
  var set = {};
  function bigText(g, s, x, y, k, tone) {
    var c = set[s], i, j;
    if (!c) {
      c = set[s] = { w: g.measure(s), on: [] }; var under = []; g.clip();
      for (j = 0; j < 14; j++) for (i = 0; i <= c.w; i++) { under.push(g.get(i, j)); g.rect(i, j, 1, 1, P); }
      g.text(s, 0, 0); for (j = 0; j < 14; j++) for (i = 0; i <= c.w; i++) { if (g.get(i, j) === I) c.on.push([i, j]); g.rect(i, j, 1, 1, under.shift()); }
    }
    x = Math.round(x - c.w * k / 2); c.on.forEach(function (p) { g.rect(x + p[0] * k, y + p[1] * k, k, k, tone); });
  }
  /* the frame of every shot: black, the year and its news over the picture, what is said under it */
  function sheet(g, o) {
    g.rect(0, 0, W, H, I);
    if (o.year) { bigText(g, String(o.year), 80, 8, 2, P); g.text(T(o.news), 80, 39, { align: "center", color: M }); }
    if (o.say) T(o.say).split("\n").forEach(function (s, i) { g.text(s, 80, 170 + i * 15, { align: "center", color: P }); });
  }
  function ease(t, from, sec) { t = LoGame.clamp((t - from) / sec, 0, 1); return t * t * (3 - 2 * t); }
  /* ---- people, about 46 high. x: the middle, y: the floor; f: which way they look ---- */
  function shape(g, pts, tone) { pts.forEach(function (r) { g.rect(r[0], r[1], r[2], r[3], tone); }); }
  function head(g, x, y, f, o) {              /* y: the chin */
    var hair = o.hair, skin = o.skin == null ? P : o.skin;
    shape(g, [[x - 4, y - 11, 9, 12], [x - 5, y - 9, 11, 8]], I);
    shape(g, [[x - 3, y - 10, 7, 10], [x - 4, y - 8, 9, 6]], skin);
    if (f) { g.rect(x + f * 2, y - 6, 1, 2, I); if (!o.shut) { /* the other eye */ g.rect(x + f * 4, y - 6, 1, 2, I); } else { g.rect(x + f * 2 - (f < 0 ? 1 : 0), y - 5, 2, 1, I); g.rect(x + f * 2, y - 6, 1, 1, skin); } g.rect(x + f * 5, y - 4, 1, 2, I); }
    if (o.smile && f) g.rect(x + (f > 0 ? 2 : -3), y - 2, 2, 1, I);
    if (o.mask) { shape(g, [[x + (f > 0 ? 0 : -4), y - 4, 5, 4]], P); g.rect(x + (f > 0 ? -3 : 1), y - 4, 3, 1, D); g.rect(x + (f > 0 ? 0 : -4), y - 4, 5, 1, M); g.rect(x + (f > 0 ? 0 : -4), y - 1, 5, 1, M); }
    var h = o.tone == null ? I : o.tone;
    if (hair === "short") shape(g, [[x - 4, y - 12, 9, 4], [x - (f > 0 ? 5 : -3), y - 11, 3, 6]], h);
    if (hair === "long") shape(g, [[x - 4, y - 12, 9, 4], [x - (f > 0 ? 6 : -3), y - 11, 4, 14]], h);
    if (hair === "bun") { shape(g, [[x - 4, y - 12, 9, 4], [x - (f > 0 ? 5 : -3), y - 11, 3, 6]], h); g.circle(x - f * 6, y - 11, 2, h, true); }
    if (hair === "grey") { shape(g, [[x - 4, y - 12, 9, 4], [x - (f > 0 ? 5 : -3), y - 11, 3, 6]], I); shape(g, [[x - 3, y - 11, 7, 2], [x - (f > 0 ? 4 : -3), y - 10, 2, 4]], M); }
    if (hair === "cap") { shape(g, [[x - 5, y - 14, 11, 6]], I); shape(g, [[x - 4, y - 13, 9, 4]], P); g.rect(x, y - 12, 1, 3, D); g.rect(x - 1, y - 11, 3, 1, D); g.rect(x - (f > 0 ? 5 : -3), y - 9, 3, 5, I); }
    if (hair === "helmet") {
      shape(g, [[x - 5, y - 14, 11, 7], [x - 6, y - 12, 13, 5]], I); shape(g, [[x - 4, y - 13, 9, 5], [x - 5, y - 11, 11, 3]], o.mine ? P : D);
      if (o.mine) { g.rect(x - f * 5, y - 19, 1, 6, I); g.rect(x - f * 5 - (f > 0 ? 5 : -1), y - 19, 5, 3, P); }
      g.rect(x + (f > 0 ? 1 : -6), y - 8, 6, 1, I);
    }
  }
  /* `lean`: bends forward; `out`: how far the hand is reached out; `low`: where it is */
  function body(g, x, y, f, o) {
    var coat = o.coat == null ? M : o.coat, legs = o.legs == null ? D : o.legs, lean = o.lean || 0, sit = o.sit, top = y - 33, i;
    if (!sit) {
      shape(g, [[x - 5, y - 17, 11, 16]], I); g.rect(x - 4, y - 17, 4, 15, legs); g.rect(x + 1, y - 17, 4, 15, legs); g.rect(x, y - 13, 1, 13, I);
      g.rect(x - 6 + (f > 0 ? 1 : 0), y - 2, 6, 2, I); g.rect(x + (f > 0 ? 1 : 0), y - 2, 6, 2, I);
    }
    for (i = 0; i < 17; i++) { var s = Math.round(lean * (17 - i) / 17) * f; g.rect(x - 7 + s, top + i, 15, 1, I); g.rect(x - 6 + s, top + i, 13, 1, coat); if (o.apron && i > 3) g.rect(x - 3 + s, top + i, 8, 1, P); if (o.strip && (i === 9 || i === 10)) g.rect(x - 6 + s, top + i, 13, 1, P); }
    g.rect(x - 7 + lean * f, top, 1, 1, coat === I ? I : I);
    /* the arm */
    if (o.out != null) {
      var ax = x + lean * f + f * 2, ay = top + 5, bx = x + f * (8 + o.out), by = top + (o.low == null ? 9 : o.low), n = 14;
      for (i = 0; i <= n; i++) g.rect(ax + (bx - ax) * i / n - 2, ay + (by - ay) * i / n - 2, 5, 5, I);
      for (i = 0; i <= n; i++) g.rect(ax + (bx - ax) * i / n - 1, ay + (by - ay) * i / n - 1, 3, 3, i > n - 3 ? P : coat);
    } else { g.rect(x + (f > 0 ? -3 : 0), top + 4, 5, 13, I); g.rect(x + (f > 0 ? -2 : 1), top + 4, 3, 11, coat); g.rect(x + (f > 0 ? -2 : 1), top + 14, 3, 2, P); }
  }
  function man(g, x, y, f, o) { body(g, x, y, f, o); head(g, x + (o.lean || 0) * f, y - 34, f, o); }
  function sack(g, x, y, big) { var w = big ? 13 : 11, h = big ? 14 : 12; g.rect(x - 3, y - 3, 7, 4, I); g.rect(x - 2, y - 2, 5, 3, D); g.rect(x - (w >> 1) - 1, y, w + 2, h + 1, I); g.rect(x - (w >> 1), y + 1, w, h - 1, P); g.rect(x - 2, y + 4, 5, 1, D); g.rect(x - 2, y + 6, 5, 1, D); g.rect(x - 2, y + 8, 3, 1, D); }
  function you(g, x, y, f, o) { man(g, x, y, f, { hair: "helmet", mine: true, skin: M, coat: D, legs: I, strip: true, out: o.still ? null : o.out == null ? 6 : o.out, low: o.low, lean: o.lean, mask: o.mask, smile: o.smile, shut: o.shut }); if (!o.bare) sack(g, x + f * (8 + (o.out == null ? 6 : o.out)), y - 33 + (o.low == null ? 9 : o.low) + 2, o.big); }
  /* whoever opens comes from the left, and takes the food out of your hand. `o`: where you stand, how your arm is held, when they take it */
  function hands(g, t, c, o) {
    var k = ease(t, 0.35, 0.8), p = c.keep ? 0 : ease(t, c.at || 2.2, 0.5), x = c.x - Math.round(16 * (1 - k)), step = k > 0 && k < 1 && Math.floor(t * 8) % 2, r = o || {};
    c.out = p > 0 || c.reach ? c.arm : c.rest == null ? null : c.rest;
    if (c.draw) c.draw(x, FL - step, p); else man(g, x, FL - step, 1, c);
    var rx = r.x || 125, out = r.out == null ? 5 : r.out, low = (r.low == null ? 10 : r.low);
    you(g, rx, FL - (r.pant && Math.floor(t * 3) % 2 ? 1 : 0), -1, { out: Math.round(out * (1 - p)), low: Math.round(low + 4 * p), lean: r.lean, mask: r.mask, smile: p > 0.9 || r.smile, bare: true });
    var ax = rx - 8 - out, ay = FL - 33 + low + 2, bx = x + 8 + (c.arm || 0) + (c.lean || 0), by = FL - 33 + (c.low == null ? 9 : c.low) + 2;
    ax = Math.round(ax + (bx - ax) * p); ay = Math.round(ay + (by - ay) * p); sack(g, ax, ay, r.big);
    if (r.med) { g.rect(ax - 4, ay + 3, 9, 9, P); g.rect(ax - 1, ay + 4, 3, 7, I); g.rect(ax - 3, ay + 6, 7, 3, I); }
    return p;
  }

  /* ---- a room seen from inside: the wall, the floor, the open door with the landing behind it ---- */
  var DX = 104, DW = 34, DT = 76;
  function room(g, o) {
    var i, wall = o.wall == null ? M : o.wall, floor = o.floor == null ? D : o.floor;
    g.rect(0, PY, 160, PH, wall); g.rect(0, FL - 2, 160, 14, floor); g.rect(0, FL - 3, 160, 1, I);
    if (o.tiles) for (i = 0; i < 160; i += 13) g.rect(i - 5, FL - 2, 1, 14, I);
    g.rect(DX - 4, DT - 4, DW + 8, FL - DT + 2, I); g.rect(DX - 3, DT - 3, DW + 6, FL - DT, o.frame == null ? D : o.frame); g.rect(DX - 1, DT - 1, DW + 2, FL - DT + 1, I);
    g.rect(DX, DT, DW, FL - DT, o.out == null ? I : o.out);
    /* the landing: its own lamp, and a rail */
    if (!o.bare) { g.rect(DX, FL - 2, DW, 2, D); g.dither(DX, DT, DW, 18, D, 2); g.rect(DX + DW / 2 - 3, DT, 7, 3, M); for (i = 0; i < 5; i++) g.rect(DX + 3 + i * 7, FL - 22, 1, 20, D); g.rect(DX, FL - 23, DW, 1, D); }
    /* the door itself, open into the room, seen on its edge */
    g.rect(DX + DW + 1, DT - 1, 7, FL - DT + 5, I); g.rect(DX + DW + 2, DT, 5, FL - DT + 3, o.door == null ? P : o.door); g.rect(DX + DW + 3, DT + 37, 2, 4, I);
  }
  function lampcord(g, x, len) { g.rect(x, PY, 1, len, I); g.rect(x - 7, PY + len, 15, 1, I); g.rect(x - 6, PY + len - 3, 13, 3, I); g.rect(x - 5, PY + len + 1, 11, 2, P); }
  function cone(g, x, y, h, tone) { for (var i = 0; i < h; i++) g.dither(x - 7 - Math.floor(i * 0.7), y + i, 15 + Math.floor(i * 0.7) * 2, 1, tone, 2); }
  function windowN(g, x, y, w, h, k) { g.rect(x, y, w, h, I); g.rect(x + 2, y + 2, w - 4, h - 4, I); for (var i = 0; i < w - 6; i += 4) for (var j = 0; j < h - 6; j += 4) { if (hash(i + k, j) > 0.62) g.rect(x + 3 + i, y + 3 + j, 2, 2, hash(j, i + k) > 0.6 ? P : M); } g.rect(x + (w >> 1), y, 1, h, D); g.rect(x - 2, y + h, w + 4, 2, I); }
  var DOORS = {
    2017: { news: T0("3 公里，45 分钟送到", "3 km in 45 minutes"), say: T0("“谢谢，今天第一口饭”", "\"First bite of my day\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: M });
      windowN(g, 8, 66, 46, 42, 3); g.rect(64, 66, 14, 14, I); g.circle(71, 73, 5, P, true); g.rect(71, 70, 1, 4, I); g.rect(68, 73, 4, 1, I);
      /* the desk, two screens, one still on */
      g.rect(4, 124, 66, 4, I); g.rect(5, 125, 64, 2, M); g.rect(8, 128, 3, 20, I); g.rect(63, 128, 3, 20, I);
      g.rect(12, 106, 22, 15, I); g.rect(13, 107, 20, 12, P); for (var i = 0; i < 4; i++) g.rect(15, 109 + i * 2, [14, 10, 16, 7][i], 1, D); g.rect(21, 121, 4, 3, I); g.rect(39, 119, 9, 5, I); g.rect(40, 120, 7, 3, M); g.rect(52, 118, 6, 6, I); g.rect(53, 119, 4, 4, P);
      hands(g, t, { x: 82, hair: "short", coat: P, arm: 3, low: 11, smile: t > 2.8 });
    } },
    2018: { news: T0("还是 3 公里，38 分钟", "The same 3 km in 38"), say: T0("“嘘，孩子刚睡着”", "\"Hush, baby's asleep\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: D });
      /* a night light, a crib and what turns over it */
      g.circle(20, 78, 13, M, true); g.circle(20, 78, 6, P, true);
      g.rect(44, PY, 1, 22, I); g.rect(33, 80, 23, 1, I); [[34, 0], [44, 5], [54, 1]].forEach(function (q, i) { g.rect(q[0], 81, 1, 6 + q[1], I); if (i === 1) heart(g, q[0] - 2, 92, P); else g.circle(q[0], 89 + q[1], 2, M, true); });
      g.rect(8, 116, 58, 3, I); g.rect(8, 116, 3, 34, I); g.rect(63, 116, 3, 34, I); g.rect(8, 140, 58, 3, I);
      g.rect(12, 128, 50, 12, M); g.rect(12, 127, 50, 1, I); g.circle(23, 125, 5, I, true); g.circle(23, 125, 4, P, true); g.rect(21, 125, 2, 1, I); g.rect(25, 125, 2, 1, I); g.rect(30, 121, 30, 7, I); g.rect(31, 122, 28, 6, P);
      for (var i = 0; i < 9; i++) g.rect(13 + i * 6, 119, 1, 21, I);
      /* one finger on the lips, and the other hand for the bag */
      hands(g, t, { x: 80, arm: 5, low: 13, at: 2.9, draw: function (x, y, p) {
        var hush = t > 1 && p < 0.5, i; man(g, x, y, 1, { hair: "long", coat: M, legs: M, shut: true, out: p > 0 ? 5 : hush ? undefined : null, low: 13, smile: p > 0.9 }); if (!hush) return;
        for (i = 0; i < 9; i++) g.rect(x - 2 + i, y - 25 - i, 5, 5, I); for (i = 0; i < 9; i++) g.rect(x - 1 + i, y - 24 - i, 3, 3, M); g.rect(x + 6, y - 40, 4, 8, I); g.rect(x + 7, y - 39, 2, 6, P);
      } }, { x: 122, out: 2, low: 12 });
    } },
    2019: { news: T0("电驴要上牌了", "E-bikes get plates"), say: T0("“没电梯，不好意思啊”", "\"Sorry, no lift here\""), draw: function (g, t) {
      room(g, { wall: M, floor: D, tiles: true, door: D, frame: I });
      lampcord(g, 46, 10);
      /* shoes, a calendar, umbrellas; the floor is written on the landing */
      g.rect(6, 122, 40, 28, I); g.rect(7, 123, 38, 26, D); for (var j = 0; j < 2; j++) { g.rect(7, 134 + j * 12, 38, 1, I); for (var i = 0; i < 4; i++) { g.rect(10 + i * 9, 130 + j * 12, 7, 3, i % 2 ? P : I); g.rect(10 + i * 9, 128 + j * 12, 3, 3, i % 2 ? P : I); } }
      g.rect(10, 78, 22, 28, I); g.rect(11, 79, 20, 26, P); g.rect(11, 79, 20, 7, D); for (j = 0; j < 4; j++) for (i = 0; i < 5; i++) g.rect(13 + i * 4, 89 + j * 4, 2, 2, M);
      g.text("6", DX + DW - 9, DT + 4, { color: P });
      hands(g, t, { x: 80, hair: "bun", coat: P, lean: 3, arm: 4, low: 9, smile: true, at: 2.6 }, { out: 4, low: 9, lean: 2, pant: t < 2.6 });
      /* six floors of stairs */
      if (t < 2.6) { i = Math.floor(t * 8) % 8; g.rect(116, FL - 49 + i, 2, 3, P); g.rect(113, FL - 45 + (i + 4) % 8, 2, 2, P); }
    } },
    2020: { news: T0("街上没有人", "Nobody in the streets"), say: T0("“放门口就好。你也小心”", "\"Leave it there.\nStay safe too\""), draw: function (g, t) {
      /* the only door seen from outside, and it stays shut but for a hand's breadth */
      var i; g.rect(0, PY, 160, PH, D); g.rect(0, FL - 2, 160, 14, I); g.rect(0, FL - 14, 160, 1, I); g.dither(0, PY, 160, 12, I, 2);
      for (i = 0; i < 160; i += 20) g.rect(i, FL - 13, 1, 11, I);
      g.rect(34, 72, 48, 76, I); g.rect(37, 75, 42, 73, M); g.rect(40, 78, 36, 70, I); g.rect(41, 79, 34, 69, D);
      g.rect(45, 84, 12, 24, I); g.rect(46, 85, 10, 22, D); g.rect(60, 84, 11, 24, I); g.rect(61, 85, 9, 22, D); g.rect(45, 114, 26, 26, I); g.rect(46, 115, 24, 24, D);
      /* you put it on the stool, step back, and only then does the door open, a hand's breadth */
      var gap = Math.round(9 * ease(t, 3.2, 0.5)), down = t > 1.5, x = down ? 104 + Math.round(22 * ease(t, 1.7, 0.9)) : 104, wave = Math.floor(t * 4) % 2;
      if (gap) {
        g.rect(41, 79, gap, 69, P); g.rect(41 + gap, 79, 2, 69, I); for (i = 0; i < 12; i++) g.rect(38 - i * 2, 149 + i, gap + 4 + i, 1, i < 5 ? P : M);
        g.clip(41, PY, gap, PH); man(g, 45, FL, 1, { hair: "short", coat: M, legs: D, mask: true }); g.clip(0, PY, W, PH);
        if (t > 4) { i = wave * 2; g.rect(48, 103, 9, 5, I); g.rect(49, 104, 7, 3, M); g.rect(55 + i, 99, 5, 8, I); g.rect(56 + i, 100, 3, 6, P); }
      }
      g.rect(66, 134, 24, 3, I); g.rect(67, 135, 22, 1, P); g.rect(69, 137, 2, 13, I); g.rect(85, 137, 2, 13, I);
      if (down) { sack(g, 78, 121); for (i = 0; i < 3; i++) g.rect(74 + i * 4, 111 - (Math.floor(t * 6) + i * 3) % 6, 1, 3, M); }
      you(g, x, FL, -1, { mask: true, bare: down, out: down ? t > 4.4 ? 3 + wave * 2 : null : 5, low: down ? -4 : 9, still: down && t < 4.4 });
    } },
    2021: { news: T0("不许用最严的算法", "Not the harshest algorithm"), say: T0("“腿脚不好，让你久等”", "\"I'm slow. You waited\""), draw: function (g, t) {
      room(g, { wall: M, floor: D, door: D, frame: I });
      /* one chair, a clock, a set with its cover on, and a picture of two */
      g.rect(10, 70, 24, 19, I); g.rect(12, 72, 20, 15, P); g.circle(18, 79, 3, D, true); g.rect(15, 82, 7, 5, D); g.circle(27, 79, 3, I, true); g.rect(24, 82, 7, 5, I);
      g.rect(46, 66, 13, 28, I); g.rect(47, 67, 11, 26, D); g.circle(52, 73, 4, P, true); g.rect(52, 71, 1, 3, I); g.rect(52, 80, 1, 8, P); g.rect(51, 87, 3, 3, P);
      g.rect(6, 128, 40, 22, I); g.rect(7, 129, 38, 20, D); g.rect(12, 106, 28, 22, I); g.rect(14, 108, 20, 17, D); g.rect(15, 109, 7, 3, M); g.rect(36, 110, 2, 2, M); g.rect(36, 114, 2, 2, M); g.rect(11, 103, 30, 4, P); for (var i = 0; i < 8; i++) g.rect(12 + i * 4, 107, 2, 2, P);
      var k = Math.min(1, t / 3), step = Math.floor(k * 6) / 6, x = 52 + Math.round(26 * step), p = ease(t, 3.3, 0.5);
      man(g, x, FL, 1, { hair: "grey", coat: D, legs: D, lean: 5, out: p > 0 ? 7 : 6, low: p > 0 ? 9 : 16, smile: t > 3 }); g.rect(x + (p > 0 ? 6 : 15), FL - 19, 2, 20, I); g.rect(x + (p > 0 ? 4 : 13), FL - 20, 5, 2, I);
      you(g, 123, FL, -1, { out: Math.round(2 - 2 * p), low: 11, bare: true, smile: t > 3 }); sack(g, Math.round(113 + (x + 20 - 113) * p), FL - 20 - Math.round(2 * p));
    } },
    2022: { news: T0("职业伤害保障开始试点", "Injury cover: first trial"), say: T0("“药来了，太好了”", "\"The medicine! Thanks\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: M });
      var i; cone(g, 24, 77, 44, M); lampcord(g, 24, 16);
      /* a bed that has been slept in for days, water, a thermometer */
      g.rect(2, 118, 6, 32, I); g.rect(2, 130, 62, 12, I); g.rect(8, 131, 55, 10, M); g.rect(8, 122, 17, 10, I); g.rect(9, 123, 15, 8, P); g.rect(26, 125, 38, 12, I); g.rect(27, 126, 36, 10, D); for (i = 0; i < 4; i++) g.rect(32 + i * 9, 127 + i % 2, 1, 8, I); g.rect(60, 141, 3, 9, I);
      g.rect(42, 100, 14, 2, I); g.rect(46, 92, 6, 8, I); g.rect(47, 94, 4, 5, P);
      /* a scarf indoors; and what is in the bag this time */
      hands(g, t, { x: 82, arm: 4, low: 12, lean: 2, draw: function (x, y, p) { man(g, x, y, 1, { hair: "short", coat: P, legs: M, mask: true, out: p > 0 ? 4 : null, low: 12, lean: 2, shut: p < 0.5 }); g.rect(x - 7, y - 34, 14, 5, I); g.rect(x - 6, y - 33, 13, 3, M); } }, { mask: true, med: true });
    } },
    2023: { news: T0("一个平台，745 万骑手", "One app: 7.45m riders"), say: T0("“我生日，你也吃一块”", "\"My birthday. Have some\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: M });
      var i, f = Math.floor(t * 6) % 2;
      windowN(g, 8, 66, 30, 32, 9);
      /* light out, candles lit: one chair, one cake */
      g.circle(36, 112, 22, M, true); g.circle(36, 112, 13, M, true); g.rect(8, 128, 56, 4, I); g.rect(9, 129, 54, 2, M); g.rect(13, 132, 3, 18, I); g.rect(56, 132, 3, 18, I);
      g.rect(24, 114, 25, 14, I); g.rect(25, 115, 23, 12, P); g.rect(25, 120, 23, 2, D); for (i = 0; i < 6; i++) g.rect(26 + i * 4, 116, 2, 2, M); for (i = 0; i < 3; i++) { g.rect(29 + i * 7, 107, 2, 7, I); g.rect(29 + i * 7, 104 - (f + i) % 2, 2, 3, P); }
      /* a paper crown; the bag first, and then a plate with a slice comes back */
      hands(g, t, { x: 80, arm: 5, low: 12, at: 1.7, draw: function (x, y, p) {
        var cake = ease(t, 2.8, 0.6), h = Math.round(16 * cake);
        man(g, x, y, 1, { hair: "long", coat: M, legs: D, out: cake > 0 ? Math.round(5 + 3 * cake) : p > 0 ? 5 : null, low: cake > 0 ? 8 : 12, smile: true });
        g.rect(x - 5, y - 50, 11, 5, I); g.rect(x - 4, y - 48, 9, 2, P); g.rect(x - 4, y - 50, 1, 3, P); g.rect(x, y - 50, 1, 3, P); g.rect(x + 4, y - 50, 1, 3, P);
        if (cake > 0) { x += h - 5; g.rect(x + 8, y - 27, 14, 3, I); g.rect(x + 9, y - 27, 12, 1, P); g.rect(x + 11, y - 34, 9, 7, I); g.rect(x + 12, y - 33, 7, 5, P); g.rect(x + 12, y - 31, 7, 1, D); }
      } }, { x: 126, out: 4, smile: t > 2.8 });
    } },
    2024: { news: T0("全国超过一千万骑手", "Over ten million riders"), say: T0("“夜班，就等这一口”", "\"Night shift lives on this\""), draw: function (g, t) {
      room(g, { wall: M, floor: D, tiles: true, door: P, frame: P });
      var i; g.rect(0, 58, 160, 9, I); for (i = 0; i < 3; i++) { g.rect(10 + i * 52, 59, 34, 3, P); }
      /* the desk at the end of the ward, the drip, a clock at three */
      g.rect(32, 72, 15, 15, I); g.rect(33, 73, 13, 13, P); g.rect(39, 74, 1, 6, I); g.rect(39, 79, 5, 1, I);
      g.rect(8, 74, 11, 11, I); g.rect(9, 75, 9, 9, P); g.rect(12, 76, 3, 7, I); g.rect(10, 78, 7, 3, I);
      g.rect(3, 118, 58, 32, I); g.rect(4, 119, 56, 3, P); g.rect(4, 123, 56, 26, D); g.rect(12, 104, 18, 13, I); g.rect(13, 105, 16, 10, D); g.rect(14, 110, 4, 1, P); g.rect(18, 107, 1, 6, P); g.rect(19, 110, 8, 1, P); g.rect(36, 112, 14, 6, I); g.rect(37, 113, 12, 2, P); g.rect(37, 116, 12, 1, P);
      hands(g, t, { x: 80, hair: "cap", coat: P, legs: P, arm: 4, low: 11, smile: true, at: 1.9 }, { x: 124 });
    } },
    2025: { news: T0("外卖大战，一天上亿单", "Delivery war: 100m a day"), say: T0("“0 元的奶茶，辛苦你了”", "\"Free tea. Sorry, friend\""), draw: function (g, t) {
      room(g, { wall: M, floor: D, door: P });
      var i, j; for (i = 0; i < 3; i++) { g.rect(6 + i * 22, 66, 18, 24, I); g.rect(8 + i * 22, 68, 14, 20, P); g.rect(8 + i * 22, 78, 14, 1, M); }
      /* a meeting table that has turned into a wall of cups */
      g.rect(2, 128, 66, 4, I); g.rect(3, 129, 64, 2, P); g.rect(8, 132, 3, 18, I); g.rect(58, 132, 3, 18, I);
      function cup(x, y) { g.rect(x, y, 9, 13, I); g.rect(x + 1, y + 3, 7, 9, P); g.rect(x + 1, y + 1, 7, 1, M); g.rect(x + 5, y - 4, 1, 5, I); g.rect(x + 2, y + 8, 1, 1, I); g.rect(x + 4, y + 9, 1, 1, I); g.rect(x + 6, y + 8, 1, 1, I); g.rect(x + 3, y + 5, 3, 2, D); }
      for (j = 0; j < 3; j++) for (i = 0; i < 6 - j; i++) cup(6 + i * 10 + j * 5, 115 - j * 13);
      sack(g, 121, FL - 12); hands(g, t, { x: 84, hair: "short", coat: P, arm: 3, low: 11, smile: true, at: 2 }, { x: 126, low: 9, big: true });
    } },
    2026: { news: T0("超时，不再扣钱", "Late costs no money now"), say: T0("小飞：“哟，怎么是你”", "FEI: \"Oh. It's you!\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: M });
      var i; cone(g, 44, 73, 74, M); lampcord(g, 44, 12);
      /* his helmet with the two horns on the wall, his box by the door, a child at his knee */
      g.rect(6, 90, 19, 12, I); g.rect(8, 87, 15, 3, I); g.rect(7, 91, 17, 6, M); g.rect(9, 88, 13, 4, M); g.rect(9, 82, 2, 7, I); g.rect(20, 82, 2, 7, I); g.rect(16, 97, 12, 2, I);
      g.rect(6, 122, 26, 28, I); g.rect(7, 123, 24, 26, M); g.rect(7, 129, 24, 1, I); g.rect(15, 134, 8, 8, D);
      
      /* the child */
      var hop = t > 1.6 && Math.floor(t * 4) % 2 ? 2 : 0; g.origin(0, -hop); g.rect(53, FL - 10, 9, 10, I); g.rect(54, FL - 10, 3, 9, D); g.rect(58, FL - 10, 3, 9, D); g.rect(51, FL - 21, 13, 12, I); g.rect(52, FL - 20, 11, 10, P); head(g, 57, FL - 21, 1, { hair: "short", smile: true }); g.origin(0, 0);
      hands(g, t, { x: 78, hair: "short", coat: M, arm: 5, low: 9, smile: true, at: 2.6 }, { out: 6, low: 9, smile: t > 1.4 });
    } }
  };
  /* the last door: from outside, over your shoulder. It is the only one that is opened for you */
  function atHome(g, t, end) {
    var open = ease(t, 0.2, 0.9), walk = ease(t, 1, 1.2), back = Math.round(18 * (1 - ease(t, 0, 1.4)));
    sheet(g, { say: t > 2.6 ? T0("妈：“快进屋，饭好了”", "Mum: \"Come in. Let's eat\"") : null });
    var i, j; g.clip(0, 14, 160, 148);
    /* white tiles at night, brighter near the door */
    for (j = 0; j < 14; j++) for (i = 0; i < 17; i++) { g.rect(i * 10 - 5, 20 + j * 10, 9, 9, Math.abs(i * 10 - 80) < 66 - j ? M : D); }
    g.rect(0, 14, 160, 8, I); g.rect(0, 144, 160, 18, D); g.rect(0, 144, 160, 1, I);
    g.rect(38, 30, 84, 115, I); g.rect(41, 33, 78, 112, D); g.rect(44, 36, 72, 109, P);
    /* the couplet, right side first, and what is written over the door */
    [["回家吃饭", 20], ["出门平安", 124]].forEach(function (q) { g.rect(q[1], 38, 16, 64, I); g.rect(q[1] + 1, 39, 14, 62, D); q[0].split("").forEach(function (c, i) { g.text(c, q[1] + 2, 41 + i * 15, { color: P }); }); });
    /* inside: a table, dishes, steam, a lamp; dad behind it, mum at the door */
    g.rect(80, 36, 1, 10, I); g.rect(73, 46, 15, 3, I); g.rect(75, 49, 11, 2, M);
    g.rect(50, 52, 13, 16, I); g.rect(51, 53, 11, 14, M); g.rect(54, 57, 5, 5, D);
    g.rect(44, 122, 72, 23, M); g.rect(44, 121, 72, 1, D);
    man(g, 95, 137, -1, { hair: "grey", coat: D, legs: D, smile: true, skin: P });
    g.rect(78, 113, 36, 4, I); g.rect(79, 114, 34, 1, M); g.rect(82, 117, 2, 22, I); g.rect(108, 117, 2, 22, I);
    for (i = 0; i < 4; i++) { g.rect(80 + i * 8, 109, 7, 4, I); g.rect(81 + i * 8, 109, 5, 2, M); if (i % 2) g.rect(83 + i * 8, 103 - (Math.floor(t * 6) + i * 2) % 4, 1, 4, D); }
    man(g, 50 + Math.round(12 * walk), 143, 1, { hair: "bun", coat: M, legs: D, apron: true, out: t > 1.4 && t < 4 && Math.floor(t * 3) % 2 ? 0 : 2, low: t > 1.4 && t < 4 ? 0 : 5, smile: true });
    /* the light falls out over the step, and the two of you stand on either side of it, from behind */
    /* the door swings away to the right */
    j = Math.round(72 * (1 - open)); if (j) { g.rect(116 - j, 36, j, 109, D); g.rect(116 - j, 36, 1, 109, I); if (j > 20) { g.rect(121 - j, 42, j - 10, 44, I); g.rect(122 - j, 43, j - 12, 42, D); g.rect(121 - j, 92, j - 10, 46, I); g.rect(122 - j, 93, j - 12, 44, D); g.rect(118 - j, 88, 2, 6, P); } }
    for (i = 0; i < 17; i++) g.rect(44 - i * open, 145 + i, (72 + i * 2) * open, 1, i < 12 ? P : M);
    back2(g, 26, 164 + back, true); back2(g, 134, 164 + back, false);
    /* and shut again behind everybody */
    j = Math.round(80 * (1 - ease(end - t, 0, 0.7))); g.rect(0, 14, j, 148, I); g.rect(W - j, 14, j, 148, I);
    g.clip();
  }
  /* from behind, cut off at the waist by the edge of the picture */
  function back2(g, x, y, mine) {
    g.rect(x - 11, y - 24, 23, 24, I); g.rect(x - 10, y - 23, 21, 23, D); g.rect(x - 10, y - 11, 21, 2, mine ? P : M);
    g.circle(x, y - 32, 9, I, true);
    if (mine) { g.circle(x, y - 33, 8, P, true); g.rect(x - 8, y - 29, 17, 2, I); g.rect(x + 5, y - 49, 1, 10, I); g.rect(x + 6, y - 49, 7, 4, P); }
    else { g.circle(x, y - 33, 7, D, true); g.rect(x - 9, y - 30, 19, 12, I); }
  }

  /* ---- the city from above at night. `lit` 0-1: how many windows are on; `cars` 0-1: how much is on the road ---- */
  function town(g, t, lit, cars, top, bot) {
    var i, j, k, x, y, half, hz = top + Math.round((bot - top) * 0.62);
    g.clip(0, top, 160, bot - top); g.rect(0, top, 160, bot - top, I);
    [[0, 11, 0.55, D], [1, 15, 0.78, D]].forEach(function (L) {
      for (i = -1; i < 160 / L[1] + 1; i++) {
        var w = L[1] - 1 + Math.floor(hash(i, L[0]) * 3), h = Math.round((hz - top) * (L[2] - 0.35 + hash(i, L[0] + 5) * 0.5) * (L[0] ? 0.9 : 1.15)); x = i * L[1] + Math.floor(hash(i, 7) * 3); y = hz - h;
        g.rect(x, y, w, h + 2, I); if (L[0] === 0) g.rect(x + 1, y + 1, w - 2, h, D); else { g.rect(x, y, w, 1, D); g.rect(x, y, 1, h, D); }
        if (hash(i, 31 + L[0]) > 0.8) g.rect(x + (w >> 1), y - 6, 1, 6, D);
        for (j = y + 3; j < hz - 2; j += 4) for (k = x + 2; k < x + w - 2; k += 3) { var q = hash(k * 3 + L[0], j); if (q < lit) g.rect(k, j, 2, 2, hash(j, k) < 0.72 ? P : M); }
      }
    });
    /* the ground, and a road that comes towards you full of single headlights */
    g.rect(0, hz, 160, bot - hz, I); var depth = bot - hz;
    for (y = 0; y < depth; y++) { var q2 = y / depth; half = 4 + q2 * 92; g.rect(80 - half, hz + y, half * 2, 1, D); }
    for (i = 0; i < 260 * cars; i++) {
      var lane = hash(i, 3) * 2 - 1, z = (hash(i, 9) + t * (0.05 + hash(i, 2) * 0.03)) % 1, zz = z * z; y = hz + zz * depth; half = 4 + zz * 92; x = 80 + lane * half * 0.94;
      var s = zz > 0.55 ? 3 : zz > 0.18 ? 2 : 1; g.rect(x, y - s, s, s, P); if (s > 1) { g.rect(x - 1, y, s + 2, 1, M); if (s > 2) { g.rect(x, y - 7, 3, 3, I); g.rect(x - 1, y - 4, 5, 1, I); } }
    }
    g.clip();
  }

  /* ---- the shots that are not doors ---- */
  function knock(g, t) {
    sheet(g, { say: t > 2.2 ? T0("“你好，外卖到了”", "\"Hello, delivery\"") : null });
    KNOCKS.forEach(function (at, i) { var a = t - at; if (a < 0 || a > 1.1) return; g.circle(80, 100, 8 + Math.round(a * 44), a < 0.35 ? P : a < 0.75 ? M : D); if (a < 0.15) g.rect(77, 97, 7, 7, P); });
  }
  /* how many doors it was. An older save has no such number for its first days, or none at all yet: then it says so, or tells the days */
  function count(g, t) {
    var a = SAVE.sum, n = a.orders, k = ease(t, 0.3, 3.1), all = n > 0, say = !all ? C.rode : a.from > 1 ? C.since : C.count;
    sheet(g, {}); if (FILM.LIGHTS) town(g, t, 0.02 + 0.93 * k, 0, 0, 150);
    var y = FILM.LIGHTS ? 0 : -52; g.text(T(say).replace("{n}", a.from), 80, 155 + y, { align: "center", color: M });
    bigText(g, String(Math.round((all ? n : SAVE.day - 1) * k)), 80, 170 + y, 2, P); g.text(T(all ? C.doors : C.days), 80, 201 + y, { align: "center", color: M });
  }
  function wide(g, t) { sheet(g, { say: t > 2 ? THEEND.road : null }); town(g, t, 0.95 - 0.45 * ease(t, 1, 6), 0.1 + 0.9 * ease(t, 0, 5), 14, 162); }
  function sum(g, t) { total(g, Math.floor((t - 0.3) / 0.55), true); }
  function cast(g, t) {
    var y = 226 - Math.round(Math.min(1, t / 7.5) * 212), L = [["side", WORDS.title, WORDS.you], ["side2", WHO.fei.name, T(C.fei)], ["side3", WHO.zhou.name, T(C.zhou)], ["side4", WHO.xue.name, T(C.xue)]];
    sheet(g, {}); g.text(T(C.riders), 80, y, { align: "center", color: M });
    L.forEach(function (r, i) { var s = ART[r[0]], yy = y + 22 + i * 24; g.rect(20, yy - 3, 23, 20, i ? M : D); g.sprite(s, 24, yy + 15 - s.h); g.text(r[1], 52, yy + 1, { color: P }); g.text(r[2], 136, yy + 1, { color: M, align: "right" }); });
    g.rect(24, y + 122, 112, 1, D); C.rest.forEach(function (s, i) { g.text(T(s), 80, y + 130 + i * 17, { align: "center", color: i === C.rest.length - 1 ? P : M }); });
  }
  function dedication(g, t) {
    sheet(g, {}); var out = t > 6.7;
    if (t > 0.3) g.text(T(C.to), 80, 88, { align: "center", color: t < 0.8 || out ? D : M });
    if (t > 2.4) g.text(T(C.warm), 80, 110, { align: "center", color: t < 2.8 || out ? M : P });
  }
  /* after the end: the phone. It waits for you */
  function phone(g, t) {
    sheet(g, {}); if (t < 0.8) return; var buzz = t % 3 > 0.8 && t % 3 < 1.5, x = buzz ? Math.floor(t * 24) % 2 : 0;
    g.origin(x, 0); g.rect(42, 26, 76, 132, D); g.rect(44, 28, 72, 128, I); g.rect(47, 34, 66, 114, M); g.rect(72, 30, 16, 2, D);
    g.rect(50, 60, 60, 52, P); g.rect(50, 60, 60, 15, I); g.text(T(C.order), 80, 61, { align: "center", color: P }); g.text(T(C.far), 80, 79, { align: "center" }); g.text(WORDS.cash + 5, 80, 94, { align: "center" });
    if (buzz) { g.rect(36, 44, 2, 20, M); g.rect(32, 48, 2, 12, D); g.rect(122, 44, 2, 20, M); g.rect(126, 48, 2, 12, D); }
    g.origin(0, 0); g.rect(PAY[0], PAY[1], PAY[2], PAY[3], P); g.text(T(C.take), 80, PAY[1] + 6, { align: "center" });
  }
  var C = FILM.words = {
    count: T0("十年，敲了", "Ten years. You knocked on"), since: T0("从第 {n} 天算起，敲了", "Since day {n}: knocked on"), doors: T0("扇门", "doors"), rode: T0("十年，骑了", "Ten years. You rode for"), days: T0("天", "days"),
    riders: T0("骑手", "Riders"), fei: T0("快", "fast"), zhou: T0("稳", "steady"), xue: T0("算过了", "clever"),
    rest: [T0("主播  房东  爸  妈", "Host, landlord, Mum, Dad"), T0("开门的十个人", "Ten people at ten doors"), T0("十条新闻，都是真的", "All ten news items: real")],
    to: T0("献给送外卖的人", "For the riders"), warm: T0("谢谢，还是热的", "Thanks. It's still hot"),
    order: T0("新订单", "New order"), far: T0("3 公里", "3 km"), take: T0("接单", "Take it"), on: T0("接着看", "Go on"), skip: T0("跳过", "Skip"), again: T0("看片尾", "The film"), out: T0("再战都市", "Ride on")
  };
  FILM.doors = DOORS;

  /* ---- the music, all original (MIT). A moment of nothing but knocks; single notes, one more hand at every door; it stops in the
     empty year; then a tune that begins with three knocks on one note. In B flat for the strangers' doors, a whole step higher, in C
     and with everything playing, when your own door opens. Then it leaves the way it came, and ends on one note.
     A bar is [tune, broken chord, bass, noise, how loud each is]. A note is the octave, the name and how many eighths; the broken
     chords are eight eighths, or four sixteenths said four times */
  var GM = "4g 5d 5g 5b- 5d 5b- 5g 5d", EB = "4e- 4b- 5e- 5g 5b- 5g 5e- 4b-", BB = "4f 4b- 5d 5f 5b- 5f 5d 4b-", F = "4f 4a 5c 5f 5a 5f 5c 4a", CM = "4e- 4g 5c 5e- 5g 5e- 5c 4g";
  var SCORE = [
    [], [],
    [0, "3g 4d 4g 4b- 5d 4b- 4g 4d", 0, 0, [0, 6]], [0, "3e- 3b- 4g 4b- 5d 4b- 4g 3b-", 0, 0, [0, 6]],
    [0, "3b- 4f 4b- 5d 5f 5d 4b- 4f", 0, 0, [0, 6]], [0, "3a 4f 5c 5f 5a 5f 5c 4f", 0, 0, [0, 6]],
    [0, GM, "3g8", 0, [0, 6, 6]], ["r4 5d1 5c1 4b-2", EB, "3e-8", 0, [7, 6, 6]],
    /* 2020 */
    [0, "3c 3g 4e- r r r r r", 0, 0, [0, 6]], [], ["r4 5c2 4b-2", 0, 0, 0, [6]],
    ["4f1 4f1 4f1 4b-1 5d3 5c1", BB, "3b-8", 0, [8, 5, 6]], ["5c1 4b-1 4a1 4f1 4f4", F, "3a8", 0, [8, 5, 6]],
    ["4g1 4g1 4g1 4b-1 5d3 4b-1", GM, "3g8", 0, [8, 5, 7]], ["5c1 4b-1 4g1 4e-1 4g2 4a2", EB, "3e-8", 0, [8, 5, 7]],
    ["4b-1 4b-1 4b-1 5d1 5f3 5d1", BB, "4d4 3b-4", 0, [8, 5, 7]], ["5g1 5f1 5e-1 4b-1 5e-2 5g2", EB, "3e-4 3b-4", 0, [8, 5, 7]],
    ["5f3 5e-1 5d1 5c1 4b-1 5c1", CM, "3c4 3g4", "l8 v2 x r x x r x x r", [8, 5, 7]], ["5d2 5c6", F, "3f4 3c4", "l8 v2 x r x x r x x x", [8, 5, 7]],
    ["5d1 5d1 5d1 5g1 5b-3 5a1", GM, "3g3 3g1 4d4", "l8 v3 x v2 x v4 x v2 x v3 x v2 x v4 x v2 x", [9, 6, 8]], ["5g1 5f1 5e-1 4b-1 5e-4", EB, "3e-3 3e-1 3b-4", "l8 v3 x v2 x v4 x v2 x v3 x v2 x v4 x v2 x", [9, 6, 8]],
    ["5c1 r1 5e-1 r1 5g1 r1 5e-1 r1", CM, "3c2 3g2 4c2 3g2", "l8 v3 x v2 x v4 x v2 x v3 x v2 x v4 x v2 x", [8, 5, 8]], ["5f1 5e-1 5d1 5c1 4a4", F, "3f2 4c2 3a2 3f2", "l8 v3 x v2 x v4 x v2 x v3 x v2 x v4 x v4 x", [8, 5, 8]],
    /* how many */
    ["4g1 4g1 4g1 4b-1 5e-3 5f1", EB, "3e-3 3e-1 3e-3 3e-1", "l16 v1[x]4 v2[x]4 v3[x]4 v4[x]4", [9, 6, 9]], ["5g4 r4", "4g 5d 5g 5b r r r r", "3g4 r4", "l8 v5 X r r r r r r r", [10, 7, 9]],
    /* home */
    ["4g1 4g1 4g1 5c1 5e3 5d1", "o4eg>ce<", "3c3 3c1 3g3 3c1", 1, [12, 6, 12]], ["5d1 5c1 4b1 4g1 4g4", "o4dgb>d<", "3b3 3b1 3g4", 1, [12, 6, 12]],
    ["4a1 4a1 4a1 5c1 5e3 5c1", "o4ea>ce<", "3a3 3a1 4e3 3a1", 1, [12, 6, 12]], ["5d1 5c1 4a1 4f1 4a2 4b2", "o4fa>cf<", "3f3 3f1 4c4", 2, [12, 7, 12]],
    ["5c1 5c1 5c1 5e1 5g3 5e1", "o4g>ceg<", "3e3 3e1 4c3 3e1", 1, [13, 7, 12]], ["5a1 5g1 5f1 5c1 5f2 5a2", "o4a>cfa<", "3f3 3f1 4c3 3f1", 1, [13, 7, 12]],
    ["5g3 5f1 5e1 5d1 5c1 5d1", "o4b>dgb<", "3g3 3g1 4d3 3g1", 1, [12, 7, 12]], ["5e3 5d1 4b1 4g+1 4b2", "o4g+b>de<", "3g+3 3g+1 4e4", "l8 v4 X r v2 x x v3 X r r r", [11, 6, 11]],
    /* the account */
    ["5c3 4b1 4a4", "3a 4e 4a 5c 5e 5c 4a 4e", "3a8", 0, [9, 5, 8]], ["4a2 4g2 4f4", "3f 4c 4f 4a 5c 4a 4f 4c", "3f8", 0, [8, 5, 7]], ["4e1 4g1 5c1 5e1 5g4", "3g 4e 4g 5c 5e 5c 4g 4e", "3g8", 0, [8, 5, 7]], ["5d6 r2", "3g 4d 4g 4b 5d 4b 4g 4d", "3g8", 0, [8, 5, 7]],
    /* who rode */
    ["4a1 4a1 4a1 5c1 5f3 5e1", "3f 4c 4f 4a 5c 4a 4f 4c", "3f8", 0, [8, 5, 7]], ["5e1 5d1 4b1 4g1 4g4", "3e 3b 4e 4g 4b 4g 4e 3b", "3e8", 0, [8, 5, 7]], ["4f1 4f1 4f1 4a1 5d3 5c1", "3d 3a 4d 4f 4a 4f 4d 3a", "3d8", 0, [7, 5, 6]], ["4b2 5c2 5d4", "3g 4d 4g 4b 5d 4b 4g 4d", "3g8", 0, [7, 5, 6]],
    /* thanks */
    ["4g1 4g1 4g1 5c5", "3c 3g 4e 4g 4e 3g 4e 3g", "3c8", 0, [7, 5, 6]], ["r8", "3c 3g 4c 4d 4e r r r", 0, 0, [0, 5]], ["5c8", 0, 0, 0, [5]]
  ];
  var LONG = { 1: "8", 2: "4", 3: "4.", 4: "2", 5: "2&{}8", 6: "2.", 7: "2..", 8: "1" };
  function long(n, name) { return LONG[n].split("{}"); }
  /* a note; one of three eighths or more gives its last away to a softer one, which is how a chip lets go. `v` 0: no softer one */
  function note(q, v) {
    if (q[0] === "r") return "r" + long(+q.slice(1) || 1)[0]; var m = /^(\d)([a-g][+-]?)(\d)$/.exec(q), n = +m[3], out = function (k) { var l = long(k); return m[2] + l[0] + (l.length > 1 ? m[2] + l[1] : ""); };
    return "o" + m[1] + (v && n > 2 ? "v" + v + out(n - 1) + "v" + Math.max(1, v - 4) + m[2] + "8v" + v : out(n));
  }
  function tune(s, v, soft) { return s ? "v" + v + s.split(" ").map(function (q) { return note(q, soft ? v : 0); }).join("") : "r1"; }
  function broken(s, v) {
    if (!s) return "r1"; if (s[0] === "o") return "v" + v + "l16[" + s + "]4";
    return "l16" + s.split(" ").map(function (q) { return q === "r" ? "r8" : "o" + q[0] + "v" + v + q.slice(1) + "v" + (v - 2) + q.slice(1); }).join("");
  }
  var BEAT = ["", "l8v5Xrv2xxv4Xrv2xx", "l8v5Xrv2xxv4Xv3xxx"];
  /* the song from bar `from` on: every bar says everything it needs, so it can start anywhere */
  FILM.song = function (from) {
    var S = SCORE.slice(from), o = { bpm: 96, p1: "@2", p2: "@1", tri: "", noise: "" };
    S.forEach(function (b) { var v = b[4] || [0, 0, 0]; o.p1 += tune(b[0], v[0], true); o.p2 += broken(b[1], v[1]); o.tri += tune(b[2], v[2], true); o.noise += typeof b[3] === "number" ? BEAT[b[3]] || "r1" : b[3] ? b[3].replace(/ /g, "") : "r1"; });
    return o;
  };

  /* ---- the noises: a knock, a latch, and one thing from each room ---- */
  var KNOCKS = [0.6, 0.92, 1.24];
  function hit(from, to, ms, vol, wave) { return function () { game.sfx({ wave: wave || "triangle", from: from, to: to, ms: ms, attack: 2, decay: ms - 4, vol: vol }); }; }
  function knocks(at) { return at.map(function (t) { return [t, function () { hit(170, 95, 90, 0.55)(); hit(900, 300, 40, 0.18, "noise")(); }]; }); }
  function many(from, n, gap, f) { var a = []; for (var i = 0; i < n; i++) a.push([from + i * gap + hash(i, n) * gap * 0.6, f]); return a; }
  var latch = [0.02, hit(520, 180, 60, 0.22, "noise")], rustle = function (t) { return [t, hit(4200, 2400, 130, 0.12, "noise")]; };
  var NOISE = {
    knock: knocks(KNOCKS), 2017: [latch, rustle(2.3)].concat(many(0.3, 9, 0.17, hit(3200, 2600, 24, 0.14, "noise"))), 2018: [[0.02, hit(420, 160, 50, 0.1, "noise")], rustle(3)],
    2019: [latch, rustle(2.7)].concat(many(0.4, 3, 0.7, hit(700, 1300, 260, 0.1, "noise"))), 2020: [[0.02, function () { game.ambience("wind", 0.5); }], [1.5, hit(200, 120, 60, 0.3)], [3.2, hit(380, 160, 60, 0.12, "noise")]],
    2021: [[0, function () { game.ambience(null); }], latch, rustle(3.4)].concat([0, 1, 2, 3, 4, 5].map(function (i) { return [0.3 + i * 0.5, hit(260, 150, 45, 0.3)]; })), 2022: [latch, rustle(2.3)], 2023: [latch, rustle(1.8), [3.3, hit(1900, 1900, 50, 0.12)]],
    2024: [latch, rustle(2), [0.5, hit(988, 988, 70, 0.12)], [1.75, hit(988, 988, 70, 0.12)], [3, hit(988, 988, 70, 0.12)]], 2025: [latch, rustle(2.1), rustle(2.6)], 2026: [latch, rustle(2.7)],
    count: knocks([3.75, 4.0625, 4.375]), home: [[0.1, hit(420, 120, 160, 0.3, "noise")]], phone: [[0.8, buzz], [3.8, buzz], [6.8, buzz]]
  };
  function buzz() { [0, 0.34].forEach(function (d) { game.after(d, function () { game.sfx({ wave: "square", duty: 1, from: 92, to: 92, ms: 260, attack: 6, decay: 40, vol: 0.2, vibrato: { depth: 1, rate: 20 } }); }); }); }

  /* ---- the running order: [name, how many bars, the picture] ---- */
  var SAID = { 2017: 1.3, 2018: 1.2, 2020: 4.2, 2021: 2.9, 2023: 2.3, 2026: 1.5 };
  var ORDER = [["knock", 2, knock]].concat([2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map(function (y) {
    return [y, y === 2020 ? 3 : 2, function (g, t, end) {
      var d = DOORS[y], w, x = DX + DW / 2; sheet(g, { year: y, news: d.news, say: t > (SAID[y] || 1.4) ? d.say : null }); g.clip(0, PY, W, PH); d.draw(g, t);
      /* the picture opens and shuts like the door it is about */
      w = Math.min(ease(t, 0, 0.45), ease(end - t, 0, 0.3)); if (w < 1) { g.rect(0, PY, Math.round(x * (1 - w)), PH, I); x = Math.round(x + (W - x) * w); g.rect(x, PY, W - x, PH, I); }
      g.clip();
    }];
  })).concat([["count", 2, count], ["home", 4, atHome], ["wide", 4, wide], ["sum", 4, sum], ["cast", 4, cast], ["to", 3, dedication], ["phone", 0, phone]]);
  FILM.BAR = 2.5; var at = 0;
  FILM.shots = ORDER.map(function (o) { var s = { name: String(o[0]), bar: at, bars: o[1], draw: o[2], noise: NOISE[o[0]] || [] }; at += o[1]; return s; }); FILM.bars = at;
  if (at !== SCORE.length) throw new Error("the film and its music are not the same length");

  /* ---- playing it. `state`: which shot, how far into it, whether it is stopped. The clock is the wall's, like the music's ---- */
  FILM.begin = function (i, first) {
    var s = FILM.shots[i]; if (!s.bars) game.musicStop(); else game.music(FILM.song(s.bar), { loop: false }); game.ambience(null);
    S.film = { i: i, t: 0, last: Date.now(), heard: 0, stop: false, pick: 0, first: first };
  };
  FILM.pause = function () { var f = S.film; if (f.stop || !FILM.shots[f.i].bars) return; f.stop = true; f.pick = 0; game.musicStop(); game.ambience(null); game.sfx("tick"); };
  /* the shot starts again, and the music from its bar */
  FILM.resume = function () { FILM.begin(S.film.i, S.film.first); };
  FILM.tick = function () {
    var f = S.film, now = Date.now(), s = FILM.shots[f.i], d = Math.min(0.25, Math.max(0, now - f.last) / 1000); f.last = now; if (f.stop) return;
    f.t += d; if (s.bars && f.t >= s.bars * FILM.BAR) { f.t -= s.bars * FILM.BAR; f.i++; f.heard = 0; s = FILM.shots[f.i]; if (s.name === "phone") game.musicStop(); }
    s.noise.forEach(function (n, k) { if (!(f.heard >> k & 1) && f.t >= n[0]) { f.heard |= 1 << k; n[1](); } });
  };
  FILM.draw = function (g) {
    var f = S.film, s = FILM.shots[f.i]; g.origin(0, 0); g.clip(); s.draw(g, f.t, s.bars * FILM.BAR); g.origin(0, 0); g.clip(); if (!f.stop) return;
    g.dither(0, 0, W, H, I, 2); g.origin(0, LOW); g.window(20, 62, 120, 92); g.text(WORDS.rest, 80, 71, { align: "center" }); key(g, REST_ON, T(C.on), !f.pick); key(g, REST_AGAIN, T(C.skip), !!f.pick); g.origin(0, 0);
  };
})();
