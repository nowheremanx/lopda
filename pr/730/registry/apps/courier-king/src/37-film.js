/* 单王: the film at the end. Once everybody is home, ten doors go by, one for each year, seen from the side of the one who ordered;
   then you race the clock of one more order, and ride into the morning. It runs by itself: 44 bars of music at 96 beats a minute are its clock, and every shot is a whole number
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
  /* one arm: shoulder, elbow, hand. From the side only the near one shows, unless both have something to do: then the far one goes
     behind the body (`far`), and never two on the same side */
  function arm(g, sx, sy, ex, ey, hx, hy, coat, skin) {
    [[5, I], [3, coat]].forEach(function (q) { stroke(g, sx, sy, ex, ey, q[0], q[1]); stroke(g, ex, ey, hx, hy, q[0], q[1]); });
    hx = Math.round(hx); hy = Math.round(hy); g.rect(hx - 2, hy - 2, 5, 5, I); g.rect(hx - 1, hy - 1, 3, 3, skin);
  }
  function mix(a, b, k) { return a.map(function (v, i) { return v + (b[i] - v) * k; }); }
  /* elbow and hand, counted from the feet, looking right: hanging; a hand held up beside the face */
  var HANG = [-1, -21, -1, -16], UP = [6, -23, 9, -34];
  function bent(g, x, y, f, a, coat, skin, open) { arm(g, x, y - 28, x + a[0] * f, y + a[1], x + a[2] * f, y + a[3], coat, skin); if (!open) return; x = Math.round(x + a[2] * f); y = Math.round(y + a[3]); g.rect(x - 2, y - 4, 5, 3, I); g.rect(x - 1, y - 3, 3, 3, skin); }
  /* `lean`: bends forward; `out`: how far the hand is reached out; `low`: where it is */
  function body(g, x, y, f, o) {
    var coat = o.coat == null ? M : o.coat, legs = o.legs == null ? D : o.legs, lean = o.lean || 0, sit = o.sit, top = y - 33, skin = o.skin == null ? P : o.skin, i;
    if (o.far) arm(g, x + (lean + 3) * f, top + 6, x + (lean + 3 + (o.far.out + 5 - lean) * 0.5) * f, top + 6 + (o.far.low - 6) * 0.5 + 1, x + (8 + o.far.out) * f, top + o.far.low, coat, skin);
    if (!sit) {
      shape(g, [[x - 5, y - 17, 11, 16]], I); g.rect(x - 4, y - 17, 4, 15, legs); g.rect(x + 1, y - 17, 4, 15, legs); g.rect(x, y - 13, 1, 13, I);
      g.rect(x - 6 + (f > 0 ? 1 : 0), y - 2, 6, 2, I); g.rect(x + (f > 0 ? 1 : 0), y - 2, 6, 2, I);
    }
    for (i = 0; i < 17; i++) { var s = Math.round(lean * (17 - i) / 17) * f; g.rect(x - 7 + s, top + i, 15, 1, I); g.rect(x - 6 + s, top + i, 13, 1, coat); if (o.apron && i > 3) g.rect(x - 3 + s, top + i, 8, 1, P); if (o.strip && (i === 9 || i === 10)) g.rect(x - 6 + s, top + i, 13, 1, P); }
    g.rect(x - 7 + lean * f, top, 1, 1, coat === I ? I : I);
    /* the arm */
    if (o.bare) return;
    if (o.out != null) {
      var ax = x + lean * f + f * 2, ay = top + 5, bx = x + f * (8 + o.out), by = top + (o.low == null ? 9 : o.low), n = 14;
      for (i = 0; i <= n; i++) g.rect(ax + (bx - ax) * i / n - 2, ay + (by - ay) * i / n - 2, 5, 5, I);
      for (i = 0; i <= n; i++) g.rect(ax + (bx - ax) * i / n - 1, ay + (by - ay) * i / n - 1, 3, 3, i > n - 3 ? skin : coat);
    } else { g.rect(x + (f > 0 ? -3 : 0), top + 4, 5, 13, I); g.rect(x + (f > 0 ? -2 : 1), top + 4, 3, 11, coat); g.rect(x + (f > 0 ? -2 : 1), top + 14, 3, 2, skin); }
  }
  function man(g, x, y, f, o) { body(g, x, y, f, o); head(g, x + (o.lean || 0) * f, y - 34, f, o); }
  function sack(g, x, y, big) { var w = big ? 13 : 11, h = big ? 14 : 12; g.rect(x - 3, y - 3, 7, 4, I); g.rect(x - 2, y - 2, 5, 3, D); g.rect(x - (w >> 1) - 1, y, w + 2, h + 1, I); g.rect(x - (w >> 1), y + 1, w, h - 1, P); g.rect(x - 2, y + 4, 5, 1, D); g.rect(x - 2, y + 6, 5, 1, D); g.rect(x - 2, y + 8, 3, 1, D); }
  function you(g, x, y, f, o) { man(g, x, y, f, { hair: "helmet", mine: true, skin: M, coat: D, legs: I, strip: true, out: o.still ? null : o.out == null ? 6 : o.out, low: o.low, lean: o.lean, mask: o.mask, smile: o.smile, shut: o.shut, bare: o.noarm }); if (!o.bare) sack(g, x + f * (8 + (o.out == null ? 6 : o.out)), y - 33 + (o.low == null ? 9 : o.low) + 2, o.big); }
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
      g.rect(12, 128, 50, 12, M); g.rect(12, 127, 50, 1, I);
      /* pillow, blanket, then the head drawn over the blanket's near edge so head and body are one shape */
      g.rect(13, 128, 20, 4, I); g.rect(14, 129, 18, 2, P);
      g.rect(26, 124, 30, 7, I); g.rect(27, 125, 28, 5, P);
      g.circle(25, 125, 5, I, true); g.circle(25, 125, 4, P, true);
      g.rect(25, 125, 2, 1, I); g.rect(25, 126, 2, 1, M); g.rect(24, 121, 2, 1, I);
      /* the front bars stay in front, 8 apart: the face and the neck (23..29) sit in the one bay between x=22 and x=30 */
      for (var i = 0; i < 6; i++) g.rect(14 + i * 8, 119, 1, 21, I);
      /* one finger on the lips, and the other hand for the bag */
      hands(g, t, { x: 80, arm: 5, low: 13, at: 2.9, draw: function (x, y, p) {
        /* the near arm does it all: hangs, goes up with one finger to the lips, comes down and takes the bag */
        var up = ease(t, 0.8, 0.3), take = ease(t, 2.6, 0.4), a = mix(mix(HANG, [6, -20, 7, -32], up), [6, -24, 13, -20], take);
        man(g, x, y, 1, { hair: "long", coat: M, legs: M, shut: true, bare: true, smile: p > 0.9 }); bent(g, x, y, 1, a, M, P);
        if (up > 0.9 && take < 0.1) { g.rect(x + 5, y - 39, 3, 6, I); g.rect(x + 6, y - 38, 1, 6, P); }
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
      var gap = Math.round(12 * ease(t, 3.2, 0.5)), down = t > 1.5, x = down ? 104 + Math.round(22 * ease(t, 1.7, 0.9)) : 104, wave = Math.floor(t * 4) % 2;
      if (gap) {
        g.rect(41, 79, gap, 69, P); g.rect(41 + gap, 79, 2, 69, I); for (i = 0; i < 12; i++) g.rect(38 - i * 2, 149 + i, gap + 4 + i, 1, i < 5 ? P : M);
        g.clip(41, PY, gap, PH); man(g, 45, FL, 1, { hair: "short", coat: M, legs: D, mask: true, bare: true }); g.clip(0, PY, W, PH);
        /* the near arm, elbow by the side, and an open hand that just shows in the gap */
        var hi = mix(HANG, UP, ease(t, 3.8, 0.35)); if (t > 4.2) hi[2] += wave * 2; bent(g, 45, FL, 1, hi, M, P, t > 4);
      }
      g.rect(66, 134, 24, 3, I); g.rect(67, 135, 22, 1, P); g.rect(69, 137, 2, 13, I); g.rect(85, 137, 2, 13, I);
      if (down) { sack(g, 78, 121); for (i = 0; i < 3; i++) g.rect(74 + i * 4, 111 - (Math.floor(t * 6) + i * 3) % 6, 1, 3, M); }
      var back = down && t > 4.3; you(g, x, FL, -1, { mask: true, bare: down, noarm: back, out: down ? null : 5, low: 9, still: down });
      if (back) { hi = mix(HANG, UP, ease(t, 4.3, 0.35)); if (t > 4.7) hi[2] += wave * 2; bent(g, x, FL, -1, hi, D, M, t > 4.5); }
    } },
    2021: { news: T0("不许用最严的算法", "Not the harshest algorithm"), say: T0("“腿脚不好，让你久等”", "\"I'm slow. You waited\""), draw: function (g, t) {
      room(g, { wall: M, floor: D, door: D, frame: I });
      /* one chair, a clock, a set with its cover on, and a picture of two */
      g.rect(10, 70, 24, 19, I); g.rect(12, 72, 20, 15, P); g.circle(18, 79, 3, D, true); g.rect(15, 82, 7, 5, D); g.circle(27, 79, 3, I, true); g.rect(24, 82, 7, 5, I);
      g.rect(46, 66, 13, 28, I); g.rect(47, 67, 11, 26, D); g.circle(52, 73, 4, P, true); g.rect(52, 71, 1, 3, I); g.rect(52, 80, 1, 8, P); g.rect(51, 87, 3, 3, P);
      g.rect(6, 128, 40, 22, I); g.rect(7, 129, 38, 20, D); g.rect(12, 106, 28, 22, I); g.rect(14, 108, 20, 17, D); g.rect(15, 109, 7, 3, M); g.rect(36, 110, 2, 2, M); g.rect(36, 114, 2, 2, M); g.rect(11, 103, 30, 4, P); for (var i = 0; i < 8; i++) g.rect(12 + i * 4, 107, 2, 2, P);
      var k = Math.min(1, t / 3), step = Math.floor(k * 6) / 6, x = 52 + Math.round(26 * step), p = ease(t, 3.3, 0.5);
      /* the near hand never lets go of the stick; the far one takes the bag */
      g.rect(x + 15, FL - 19, 2, 20, I); g.rect(x + 13, FL - 20, 5, 2, I); man(g, x, FL, 1, { hair: "grey", coat: D, legs: D, lean: 5, out: 6, low: 16, far: p > 0 ? { out: Math.round(2 + 12 * Math.min(1, p * 2)), low: 9 } : null, smile: t > 3 });
      you(g, 123, FL, -1, { out: Math.round(2 - 2 * p), low: 11, bare: true, smile: t > 3 }); sack(g, Math.round(113 + (x + 22 - 113) * p), FL - 20 - Math.round(2 * p));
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
        /* the near hand keeps the bag, the far one brings the plate */
        var cake = ease(t, 2.8, 0.6);
        if (cake > 0) { var px = x + Math.round(12 * cake); g.rect(px, y - 28, 14, 3, I); g.rect(px + 1, y - 28, 12, 1, P); g.rect(px + 3, y - 35, 9, 7, I); g.rect(px + 4, y - 34, 7, 5, P); g.rect(px + 4, y - 32, 7, 1, D); }
        man(g, x, y, 1, { hair: "long", coat: M, legs: D, out: p > 0 ? 5 : null, low: 12, far: cake > 0 ? { out: Math.round(-4 + 12 * cake), low: 9 } : null, smile: true });
        g.rect(x - 5, y - 50, 11, 5, I); g.rect(x - 4, y - 48, 9, 2, P); g.rect(x - 4, y - 50, 1, 3, P); g.rect(x, y - 50, 1, 3, P); g.rect(x + 4, y - 50, 1, 3, P);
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
      hands(g, t, { x: 84, hair: "short", coat: P, arm: 3, low: 11, smile: true, at: 2 }, { x: 126, low: 9, big: true });
    } },
    2026: { news: T0("超时，不再扣钱", "Late costs no money now"), say: T0("小飞：“哟，怎么是你”", "FEI: \"Oh. It's you!\""), draw: function (g, t) {
      room(g, { wall: D, floor: I, door: M });
      var i; cone(g, 44, 73, 74, M); lampcord(g, 44, 12);
      /* his helmet with the two horns on the wall, his box by the door, a child at his knee */
      g.rect(6, 90, 19, 12, I); g.rect(8, 87, 15, 3, I); g.rect(7, 91, 17, 6, M); g.rect(9, 88, 13, 4, M); g.rect(9, 82, 2, 7, I); g.rect(20, 82, 2, 7, I); g.rect(16, 97, 12, 2, I);
      g.rect(6, 122, 26, 28, I); g.rect(7, 123, 24, 26, M); g.rect(7, 129, 24, 1, I); g.rect(15, 134, 8, 8, D);
      
      /* the child */
      var hop = t > 1.6 && Math.floor(t * 4) % 2 ? 2 : 0; g.origin(0, -hop); g.rect(53, FL - 10, 9, 10, I); g.rect(54, FL - 10, 3, 9, D); g.rect(58, FL - 10, 3, 9, D); g.rect(51, FL - 21, 13, 12, I); g.rect(52, FL - 20, 11, 10, P); g.rect(55, FL - 18, 1, 7, I); g.rect(59, FL - 18, 1, 7, I); g.rect(56, FL - 11, 3, 1, I); head(g, 57, FL - 21, 1, { hair: "short", smile: true }); g.origin(0, 0);
      hands(g, t, { x: 78, hair: "short", coat: M, arm: 5, low: 9, smile: true, at: 2.6 }, { out: 6, low: 9, smile: t > 1.4 });
    } }
  };
  /* ---- you on the road, large. (x, y) is where the back wheel meets the ground; `k`: how large; `a`: the slope, up is positive;
     `rival`: another rider, darker, with a head of their own ---- */
  function stroke(g, x0, y0, x1, y1, w, tone) { var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), h = (w - 1) / 2, i; for (i = 0; i <= n; i++) g.rect(Math.round(x0 + (x1 - x0) * i / n - h), Math.round(y0 + (y1 - y0) * i / n - h), w, w, tone); }
  function rider(g, x, y, k, a, t, o) {
    o = o || {}; var c = Math.cos(a), s = Math.sin(a), coat = o.rival ? I : D, lit = o.rival ? M : P, bob = Math.floor(t * 9) % 2 * 0.6, w = function (n) { return Math.max(1, Math.round(n * k)); };
    function at(p, q) { return [x + (p * c - q * s) * k, y - (p * s + q * c) * k]; }
    function limb(p, q, u, v, n, tone) { var A = at(p, q), B = at(u, v); stroke(g, A[0], A[1], B[0], B[1], w(n), tone); }
    function both(L) { L.forEach(function (l) { limb(l[0], l[1], l[2], l[3], l[4] + 2 / k, o.rim == null ? I : o.rim); }); L.forEach(function (l) { limb.apply(null, l); }); }
    /* the lamp goes ahead */
    if (o.beam) for (var i = 0; i < 46 * k; i++) { var q = at(40 + i / k, 25 - i / k * 0.16); if (q[0] < W) g.dither(Math.round(q[0]), Math.round(q[1] - i * 0.2), 1, Math.round(3 + i * 0.42), P, i < 14 * k ? 2 : 1); }
    [0, 38].forEach(function (p) { var q = at(p, 8), R = Math.round(8 * k), f = t * 26 + p; g.circle(q[0], q[1], R, I, true); g.circle(q[0], q[1], Math.max(1, Math.round(5.4 * k)), M, true); for (var n = 0; n < 2; n++) stroke(g, q[0] - Math.cos(f + n * 1.57) * 5 * k, q[1] - Math.sin(f + n * 1.57) * 5 * k, q[0] + Math.cos(f + n * 1.57) * 5 * k, q[1] + Math.sin(f + n * 1.57) * 5 * k, 1, I); g.circle(q[0], q[1], Math.max(1, Math.round(1.6 * k)), I, true); });
    both([[4, 10, 9, 20, 7, coat], [9, 10, 27, 9, 4, lit], [27, 10, 35, 24, 4, coat], [36, 11, 32, 33, 3, lit], [28, 34, 33, 34, 2, lit], [-1, 22, 13, 22, 3, coat]]);
    limb(-1, 17, 38, 17, 0.01, coat);
    /* the box, the size of a day's work */
    both([[-6, 31, 3, 31, 14, M]]); limb(-12.5, 37, 9.5, 37, 1.4, I); limb(-6, 31, 3, 31, 5, o.rival ? D : P);
    /* the rider leans on the wind */
    var h = bob + (o.tuck ? -3 : 0), f2 = o.tuck ? 4 : 0;
    both([[10, 25, 23, 24, 6, I], [23, 24, 21, 12, 5, I], [20, 11, 26, 11, 3, lit]]);
    both([[10, 27, 18 + f2, 39 + h, 10, coat]]); limb(8, 32, 19 + f2, 31 + h, 1.6, lit); both([[18 + f2, 40 + h, 25 + f2 / 2, 33 + h / 2, 4, coat], [25 + f2 / 2, 33 + h / 2, 31, 35, 4, coat]]);
    var H = at(22 + f2 * 1.4, 50 + h), r2 = 6.5 * k; g.circle(H[0], H[1], Math.round(r2 + 1), I, true); g.circle(H[0], H[1], Math.round(r2), o.rival ? D : P, true); limb(22 + f2 * 1.4, 47.5 + h, 27.5 + f2 * 1.4, 47.5 + h, 5, M); limb(18 + f2 * 1.4, 50.5 + h, 30 + f2 * 1.4, 50.5 + h, 1.2, I);
    if (o.rival === "fei") { limb(18 + f2, 56 + h, 14 + f2, 62 + h, 2.4, lit); limb(23 + f2, 57 + h, 21 + f2, 63 + h, 2.4, lit); }
    if (!o.rival) { limb(17 + f2, 55 + h, 15 + f2, 66 + h, 1, o.day ? I : M); limb(15 + f2, 65 + h, 6 + f2, 63 + h + Math.sin(t * 22) * 1.6, 3, P); }
  }
  /* what goes by at the side of the street. `v`: how far the camera has come, in pixels of the nearest thing */
  function street(g, v, gy) {
    var i, j, k, x, w, h, L = 0; g.rect(0, 14, 160, 148, I);
    [[0.12, 17, 44, 70, D], [0.42, 38, 30, 52, D]].forEach(function (l) {
      var o = v * l[0], a = Math.floor(o / l[1]) - 1;
      for (i = a; i < a + 160 / l[1] + 3; i++) {
        x = Math.round(i * l[1] - o); w = l[1] - 3; h = Math.round(l[2] + hash(i, L + 3) * l[3]); g.rect(x - 1, gy - h - 1, w + 2, h + 1, I); g.rect(x, gy - h, w, h, L ? D : I); if (!L) { g.rect(x, gy - h, w, 1, D); g.rect(x, gy - h, 1, h, D); }
        for (j = gy - h + 4; j < gy - (L ? 20 : 4); j += L ? 7 : 5) for (k = 3; k < w - 3; k += L ? 6 : 4) if (hash(i * 9 + k, j + L) < 0.55) g.rect(x + k, j, L ? 3 : 2, L ? 4 : 2, L ? (hash(j, i + k) < 0.4 ? P : M) : M);
        if (L) { g.rect(x + 2, gy - 18, w - 4, 18, I); g.rect(x + 3, gy - 17, w - 6, 5, hash(i, 8) < 0.5 ? P : M); g.rect(x + 4, gy - 10, w - 8, 10, P); g.rect(x + (w >> 1), gy - 10, 1, 10, I); }
      }
      L++;
    });
    g.rect(0, gy, 160, 162 - gy, D); g.rect(0, gy, 160, 2, M); g.rect(0, gy + 2, 160, 1, I);
    for (i = Math.floor(v / 46); i < (v + 160) / 46; i++) g.rect(Math.round(i * 46 - v), 156, 26, 2, P);
  }
  function near(g, v) { for (var i = Math.floor(v * 1.7 / 210); i < (v * 1.7 + 200) / 210; i++) { var x = Math.round(i * 210 - v * 1.7); g.rect(x, 14, 7, 148, I); g.rect(x + 2, 14, 1, 148, D); } }
  function wind(g, t, n, from, to) { for (var i = 0; i < n; i++) { var y = from + Math.floor(hash(i, 5) * (to - from)), w = 14 + Math.floor(hash(i, 6) * 26), x = 200 - (t * (330 + hash(i, 7) * 200) + hash(i, 8) * 260) % 260; g.rect(Math.round(x), y, w, 1, i % 3 ? M : P); } }
  function car(g, x, y, k, kind) {            /* from behind; y: the ground */
    var w = Math.round((kind ? 25 : 20) * k), h = Math.round((kind ? 26 : 15) * k), r = Math.max(1, Math.round(3 * k)); x = Math.round(x - w / 2); y = Math.round(y);
    g.rect(x - 1, y - h - 1, w + 2, h + 1, I); g.rect(x, y - h, w, h - r, kind ? M : D); g.rect(x + r, y - h + Math.ceil(k * 2), w - r * 2, Math.round(h * 0.34), I); g.rect(x + r + 1, y - h + Math.ceil(k * 3), Math.round(w * 0.3), Math.ceil(k), M);
    g.rect(x + 1, y - Math.round(h * 0.42), Math.ceil(3 * k), Math.ceil(2 * k), P); g.rect(x + w - 1 - Math.ceil(3 * k), y - Math.round(h * 0.42), Math.ceil(3 * k), Math.ceil(2 * k), P); g.rect(x + 1, y - r, Math.ceil(4 * k), r, I); g.rect(x + w - 1 - Math.ceil(4 * k), y - r, Math.ceil(4 * k), r, I);
  }
  /* where you and the cars are, seen from behind you: one passes on the left, the next on the right, 0.8 s apart, and you are already on the other
     side. The road starts above your helmet, so no car comes out from behind you either; the test measures that nothing ever touches */
  var HZ = 54;
  function weave(t) {
    var turn = Math.max(-1, Math.min(1, Math.cos((t + 0.14) / 0.8 * Math.PI) * 1.3)), near = 80 - turn * 22, cars = [];
    for (var i = 4; i >= 0; i--) { var z = 0.98 - (0.3 + i * 0.8 - t) * 0.9, d = z * z; if (z > 0.06 && z < 1.35) cars.push({ x: 80 + (near - 80) * d + (i % 2 ? 0.68 : -0.68) * (4 + d * 112), y: HZ + d * 108, k: 0.12 + d * 2.1, kind: i === 1 || i === 4 ? 1 : 0 }); }
    return { x: 80 + Math.round(turn * 9), y: 166, lean: turn * 0.12, near: near, cars: cars };
  }
  /* the four pictures of the race, a bar each, cut as short as a trailer: beside you, behind you, against the others, and into your lamp */
  var CUTS = [
    function (g, t) { var v = 40 + t * 250; street(g, v, 138); wind(g, t, 9, 60, 132); rider(g, 38 + Math.round(16 * ease(t, 0, 2.5)), 152, 1.35, 0, t, { beam: true, tuck: t > 1.2 }); near(g, v); },
    function (g, t) {
      /* over your shoulder, between the cars: weave() says where everything is */
      var i, y, w = weave(t), hz = HZ, near = w.near, mid = 80, v = t * 1.5; g.rect(0, 14, 160, 148, I);
      for (i = 0; i < 10; i++) { var h = 16 + Math.floor(hash(i, 4) * 26), x = Math.round(mid - 80 + i * 16); g.rect(x, hz - h, 14, h, D); for (y = hz - h + 3; y < hz - 2; y += 4) for (var q = 2; q < 12; q += 4) if (hash(i * 7 + q, y) < 0.6) g.rect(x + q, y, 2, 2, hash(y, i) < 0.4 ? P : M); }
      for (y = hz; y < 162; y++) { var d = (y - hz) / 108, half = 4 + d * 112, c = mid + (near - mid) * d; g.rect(c - half, y, half * 2, 1, D); g.rect(c - half - 1 - d * 3, y, 1 + d * 3, 1, M); g.rect(c + half, y, 1 + d * 3, 1, M); var z = 1 / Math.max(0.04, d) * 0.5 + v * 4; if (z % 1 < 0.5) { g.rect(c - half / 3 - d * 2, y, 1 + d * 3, 1, P); g.rect(c + half / 3 - d * 2, y, 1 + d * 3, 1, P); } }
      function lamps(z, side) { var d = z * z, x = mid + (near - mid) * d + side * (9 + d * 138), y = hz + d * 108, h = 6 + d * 100, w = Math.max(1, Math.round(d * 5)); g.rect(x, y - h, w, h, M); g.rect(x - (side > 0 ? d * 26 : 0), y - h, d * 26 + 1, w, M); g.rect(x - side * d * 24 - d * 4, y - h + w, d * 10 + 1, w, P); }
      for (i = 0; i < 6; i++) { var z = ((i / 6 + v * 0.75) % 1) * 1.1; lamps(z, -1); lamps(z, 1); }
      w.cars.forEach(function (c) { car(g, c.x, c.y, c.k, c.kind); }); behind(g, w.x, w.y, w.lean);
    },
    function (g, t) {
      /* the others: you come from behind, and go by */
      var v = 900 + t * 280, e = ease(t, 0.1, 2.2); street(g, v, 128); rider(g, 96 - Math.round(70 * e), 138, 0.95, 0, t + 0.3, { rival: "zhou" }); rider(g, 86 - Math.round(38 * e), 146, 1.05, 0, t + 0.6, { rival: "fei", tuck: true }); wind(g, t + 1, 8, 50, 124);
      rider(g, -30 + Math.round(108 * e), 157, 1.2, 0, t, { beam: true, tuck: true });
    },
    function (g, t) {
      /* straight at you: the lamp gets larger until there is nothing else, and it is the sun of the next picture */
      var i, k = 0.55 + 1.3 * Math.pow(t / 2.5, 1.8), y = 84 + 40 * k, x = 80 + Math.sin(t * 5) * 7 * k; g.rect(0, 14, 160, 148, I);
      for (i = 0; i < 46; i++) { var a = hash(i, 11) * 6.283, d = (hash(i, 12) + t * 1.7) % 1; d = d * d * 130; stroke(g, 80 + Math.cos(a) * d, 86 + Math.sin(a) * d, 80 + Math.cos(a) * d * 1.22, 86 + Math.sin(a) * d * 1.22, 1 + (d > 70 ? 1 : 0), i % 3 ? D : M); }
      for (i = 1; i < 60; i++) { g.rect(80 - i * 1.5, 100 + i, 1 + i / 20, 1, M); g.rect(80 + i * 1.5, 100 + i, 1 + i / 20, 1, M); }
      ahead(g, x, y, k); var r = 5 * k + 150 * Math.pow(LoGame.clamp((t - 1.75) / 0.72, 0, 1), 2.4), ly = y - 24 * k; g.circle(x, ly, Math.round(r * 1.4 + 1), M, true); g.circle(x, ly, Math.round(r), P, true);
    }
  ];
  function behind(g, x, y, a) {               /* you from the back, leaning into the bend */
    function s(p, q, u, v, w, tone) { stroke(g, x + p + q * a, y - q, x + u + v * a, y - v, w, tone); }
    s(0, 2, 0, 18, 9, I); s(0, 3, 0, 16, 5, D); s(-17, 41, 17, 41, 4, I); s(-15, 41, 15, 41, 2, M);
    s(-11, 26, -7, 12, 9, I); s(11, 26, 7, 12, 9, I); s(0, 38, 0, 58, 25, I); s(0, 38, 0, 58, 23, D); s(-12, 56, -17, 43, 7, I); s(12, 56, 17, 43, 7, I); s(-12, 56, -17, 43, 5, D); s(12, 56, 17, 43, 5, D);
    s(0, 25, 0, 41, 27, I); s(0, 25, 0, 41, 25, M); s(-12, 47, 12, 47, 3, P); s(-7, 32, 7, 32, 8, P); s(-4, 17, 4, 17, 4, P);
    var X = x + 78 * a, Y = y - 78; g.circle(X, Y, 11, I, true); g.circle(X, Y, 10, P, true); g.rect(Math.round(X - 10), Math.round(Y + 4), 21, 3, I); stroke(g, X + 5, Y - 9, X + 5, Y - 23, 1, P); stroke(g, X + 6, Y - 21, X + 15, Y - 20, 4, P);
  }
  function ahead(g, x, y, k) {
    function s(p, q, u, v, w, tone) { stroke(g, x + p * k, y - q * k, x + u * k, y - v * k, Math.max(1, Math.round(w * k)), tone); }
    s(0, 0, 0, 16, 6, M); s(0, 0, 0, 14, 3, I); s(-9, 20, -6, 10, 7, D); s(9, 20, 6, 10, 7, D); s(0, 32, 0, 44, 20, D); s(-10, 45, -15, 33, 5, D); s(10, 45, 15, 33, 5, D); s(-17, 32, 17, 32, 2, M); s(0, 38, 0, 38, 2, P); s(-9, 38, 9, 38, 2, P); s(0, 20, 0, 28, 10, M);
    g.circle(x, y - 57 * k, Math.round(8.5 * k), P, true); s(-5, 53, 5, 53, 5, M); s(-9, 57, 9, 57, 1.6, I); s(3, 65, 3, 73, 1, M); s(4, 73, 11, 72, 3, P);
  }
  /* the race against the clock of one order: ten seconds, and they are ten real ones */
  function race(g, t, end) {
    var i = Math.min(3, Math.floor(t / 2.5)), left = Math.max(0, Math.ceil(end - t - 0.05)); sheet(g, {}); g.clip(0, 14, 160, 148); CUTS[i](g, t - i * 2.5); g.clip();
    g.text(T(C.left), 80, 167, { align: "center", color: M }); bigText(g, "00:" + (left < 10 ? "0" : "") + left, 80, 183, 2, left < 4 && t * 4 % 2 < 1 ? M : P);
  }
  /* the ring road at daybreak: flat, the city behind it in three distances, and who else is on it. It was a country road over hills
     once, and looked like going home for the New Year (the owner) */
  function open(g, t) {
    var v = 60 + t * 74, i, j, k, x, y, h, gy = 141, sun = 66 - t * 1.4; sheet(g, { say: t > 2 ? THEEND.road : null }); g.clip(0, 14, 160, 148);
    g.rect(0, 14, 160, 148, M); g.rect(0, 14, 160, 22, D); for (i = 0; i < 14; i++) g.dither(0, 36 + i, 160, 1, D, i < 5 ? 3 : i < 10 ? 2 : 1); g.dither(0, 70, 160, 12, P, 1); g.dither(0, 82, 160, 40, P, 2);
    for (i = -31; i <= 31; i++) { x = Math.round(Math.sqrt(31 * 31 - i * i)); g.dither(108 - x, Math.round(sun) + i, x * 2 + 1, 1, P, 1); }
    g.circle(108, Math.round(sun), 19, P, true);
    /* far off: towers with cranes among them; nearer: houses, a few of them already up */
    var o = t * 7, a = Math.floor(o / 15) - 1; for (i = a; i < a + 14; i++) { x = Math.round(i * 15 - o); h = 14 + Math.round(hash(i, 41) * 32); g.rect(x, 116 - h, 11 + Math.floor(hash(i, 42) * 5), h, D); if (hash(i, 43) > 0.75) g.rect(x + 5, 110 - h, 1, 6, D); if (hash(i, 44) > 0.86) { g.rect(x + 3, 98 - h, 1, 18, D); g.rect(x - 5, 98 - h, 20, 1, D); } }
    o = t * 20; a = Math.floor(o / 27) - 1; for (i = a; i < a + 9; i++) { x = Math.round(i * 27 - o); h = 12 + Math.round(hash(i, 45) * 20); g.rect(x, 122 - h, 25, h, I); for (j = 125 - h; j < 114; j += 5) for (k = 3; k < 22; k += 5) if (hash(i * 9 + k, j) < 0.28) g.rect(x + k, j, 2, 2, P); }
    /* the other road, up on its pillars, and it is full */
    g.rect(0, 114, 160, 4, I); g.rect(0, 114, 160, 1, D); g.rect(0, 118, 160, 12, D); o = t * 32; for (i = Math.floor(o / 40); i < (o + 170) / 40; i++) g.rect(Math.round(i * 40 - o), 118, 5, 14, I);
    for (i = 0; i < 40; i++) if (hash(i, 21) < ease(t, 1.5, 6)) { x = Math.round((hash(i, 22) * 190 + t * (14 + hash(i, 23) * 8)) % 190 - 15); g.rect(x, 111, 3, 3, I); g.rect(x + 1, 109, 2, 2, I); g.rect(x + 3, 111, 2, 2, P); }
    /* this one: a rail, lamps still lit, the line down the middle */
    g.rect(0, 130, 160, 40, I); g.rect(0, 131, 160, 1, M); for (i = Math.floor(v / 13); i < (v + 170) / 13; i++) g.rect(Math.round(i * 13 - v), 131, 2, 7, D);
    for (i = Math.floor(v / 92); i < (v + 190) / 92; i++) { x = Math.round(i * 92 - v); g.rect(x, 66, 2, 72, I); g.rect(x - 13, 66, 14, 2, I); g.rect(x - 14, 68, 8, 2, P); }
    g.rect(0, gy - 3, 160, 30, D); g.rect(0, gy - 3, 160, 1, M); for (i = Math.floor(v / 40); i < (v + 170) / 40; i++) g.rect(Math.round(i * 40 - v), 155, 22, 2, P);
    function on(p, y, k, r) { if (p > -60 && p < 170) rider(g, p, y, k, 0, t + p, r); }
    on(170 - 21 * t, gy + 1, 0.8, { rival: "zhou" }); on(-96 + 104 * ease(t, 4, 5), gy + 4, 0.86, { rival: "fei" }); on(48, gy + 9, 1, { day: true });
    /* out of the lamp, into the day */
    if (t < 0.5) { i = Math.round(170 * (1 - ease(t, 0, 0.5))); g.circle(108, 64, i, P, true); }
    g.clip();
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
    left: T0("还剩", "Time left"), order: T0("新订单", "New order"), far: T0("3 公里", "3 km"), take: T0("接单", "Take it"), on: T0("接着看", "Go on"), skip: T0("跳过", "Skip"), again: T0("看片尾", "The film"), out: T0("再战都市", "Ride on")
  };
  FILM.doors = DOORS;

  /* ---- the music, all original (MIT). Before the first door nothing but knocks; then single notes on a piano, one more hand at every
     door; it stops in the empty year. The tune begins with three knocks on one note. In B flat for the strangers' doors, a whole step
     higher, in C and with all the strings, when the race begins. Then it leaves the way it came, and ends on one note.
     A bar is [tune, broken chord, bass, how loud each is, 0-15]. A note is the octave, the name and how many eighths; a broken chord is
     eight eighths, or four sixteenths said four times. 34-piano.js plays it; without a context of its own, the chip does */
  var GM = "4g 5d 5g 5b- 5d 5b- 5g 5d", EB = "4e- 4b- 5e- 5g 5b- 5g 5e- 4b-", BB = "4f 4b- 5d 5f 5b- 5f 5d 4b-", F = "4f 4a 5c 5f 5a 5f 5c 4a", CM = "4e- 4g 5c 5e- 5g 5e- 5c 4g";
  var SCORE = [
    [], [],
    [0, "3g 4d 4g 4b- 5d 4b- 4g 4d", 0, [0, 6]], [0, "3e- 3b- 4g 4b- 5d 4b- 4g 3b-", 0, [0, 6]],
    [0, "3b- 4f 4b- 5d 5f 5d 4b- 4f", 0, [0, 6]], [0, "3a 4f 5c 5f 5a 5f 5c 4f", 0, [0, 6]],
    [0, GM, "3g8", [0, 6, 6]], ["r4 5d1 5c1 4b-2", EB, "3e-8", [7, 6, 6]],
    /* 2020 */
    [0, "3c 3g 4e- r r r r r", 0, [0, 6]], [], ["r4 5c2 4b-2", 0, 0, [6]],
    ["4f1 4f1 4f1 4b-1 5d3 5c1", BB, "3b-8", [8, 5, 6]], ["5c1 4b-1 4a1 4f1 4f4", F, "3a8", [8, 5, 6]],
    ["4g1 4g1 4g1 4b-1 5d3 4b-1", GM, "3g8", [8, 5, 7]], ["5c1 4b-1 4g1 4e-1 4g2 4a2", EB, "3e-8", [8, 5, 7]],
    ["4b-1 4b-1 4b-1 5d1 5f3 5d1", BB, "4d4 3b-4", [8, 5, 7]], ["5g1 5f1 5e-1 4b-1 5e-2 5g2", EB, "3e-4 3b-4", [8, 5, 7]],
    ["5f3 5e-1 5d1 5c1 4b-1 5c1", CM, "3c4 3g4", [8, 5, 7]], ["5d2 5c6", F, "3f4 3c4", [8, 5, 7]],
    ["5d1 5d1 5d1 5g1 5b-3 5a1", GM, "3g3 3g1 4d4", [9, 6, 8]], ["5g1 5f1 5e-1 4b-1 5e-4", EB, "3e-3 3e-1 3b-4", [9, 6, 8]],
    ["5c1 r1 5e-1 r1 5g1 r1 5e-1 r1", CM, "3c2 3g2 4c2 3g2", [8, 5, 8]], ["5f1 5e-1 5d1 5c1 4a4", F, "3f2 4c2 3a2 3f2", [8, 5, 8]],
    /* how many */
    ["4g1 4g1 4g1 4b-1 5e-3 5f1", EB, "3e-3 3e-1 3e-3 3e-1", [9, 6, 9]], ["5g4 r4", "4g 5d 5g 5b r r r r", "3g4 r4", [10, 7, 9]],
    /* the race, and the road */
    ["4g1 4g1 4g1 5c1 5e3 5d1", "4e 4g 5c 5e", "3c3 3c1 3g3 3c1", [12, 6, 12]], ["5d1 5c1 4b1 4g1 4g4", "4d 4g 4b 5d", "3b3 3b1 3g4", [12, 6, 12]],
    ["4a1 4a1 4a1 5c1 5e3 5c1", "4e 4a 5c 5e", "3a3 3a1 4e3 3a1", [12, 6, 12]], ["5d1 5c1 4a1 4f1 4a2 4b2", "4f 4a 5c 5f", "3f3 3f1 4c4", [12, 7, 12]],
    ["5c1 5c1 5c1 5e1 5g3 5e1", "4g 5c 5e 5g", "3e3 3e1 4c3 3e1", [13, 7, 12]], ["5a1 5g1 5f1 5c1 5f2 5a2", "4f 4a 5c 5f", "3f3 3f1 4c3 3f1", [13, 7, 12]],
    ["5g3 5f1 5e1 5d1 5c1 5d1", "4g 4b 5d 5g", "3g3 3g1 4d3 3g1", [12, 7, 12]], ["5e3 5d1 4b1 4g+1 4b2", "4e 4g+ 4b 5d", "3g+3 3g+1 4e4", [11, 6, 11]],
    /* the account */
    ["5c3 4b1 4a4", "3a 4e 4a 5c 5e 5c 4a 4e", "3a8", [9, 5, 8]], ["4a2 4g2 4f4", "3f 4c 4f 4a 5c 4a 4f 4c", "3f8", [8, 5, 7]], ["4e1 4g1 5c1 5e1 5g4", "3g 4e 4g 5c 5e 5c 4g 4e", "3g8", [8, 5, 7]], ["5d6 r2", "3g 4d 4g 4b 5d 4b 4g 4d", "3g8", [8, 5, 7]],
    /* who rode */
    ["4a1 4a1 4a1 5c1 5f3 5e1", "3f 4c 4f 4a 5c 4a 4f 4c", "3f8", [8, 5, 7]], ["5e1 5d1 4b1 4g1 4g4", "3e 3b 4e 4g 4b 4g 4e 3b", "3e8", [8, 5, 7]], ["4f1 4f1 4f1 4a1 5d3 5c1", "3d 3a 4d 4f 4a 4f 4d 3a", "3d8", [7, 5, 6]], ["4b2 5c2 5d4", "3g 4d 4g 4b 5d 4b 4g 4d", "3g8", [7, 5, 6]],
    /* thanks */
    ["4g1 4g1 4g1 5c5", "3c 3g 4e 4g 4e 3g 4e 3g", "3c8", [7, 5, 6]], ["r8", "3c 3g 4c 4d 4e r r r", 0, [0, 5]], ["5c8", 0, 0, [5]]
  ];
  var FULL = 25, STRINGS = 11, SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function midi(q) { return 12 * (+q[0] + 1) + SEMI[q[1]] + (q[2] === "+" ? 1 : q[2] === "-" ? -1 : 0); }
  /* the notes for the piano and the strings from bar `from` on, in order: [seconds, instrument, midi, seconds long, 0-1]. `only`: these
     bars, one after the other, for another cut of the film (tools/courier-film.mjs --trailer) */
  FILM.notes = function (from, only) {
    var out = [], e = BAR / 8;
    SCORE.forEach(function (b, i) {
      var place = only ? only.indexOf(i) : i - from; if (place < 0) return; var t0 = place * BAR, v = b[3] || [], full = i >= FULL && i < FULL + 8, x = 0;
      if (b[0]) b[0].split(" ").forEach(function (q) {
        if (q[0] === "r") { x += +q.slice(1) || 1; return; } var n = +q.slice(-1), m = midi(q), loud = v[0] / 13;
        out.push([t0 + x * e, "piano", m, n * e + 0.5, loud * (full ? 0.75 : 0.95)]);
        /* all out: the strings take the tune, most of it an octave down */
        if (full) { out.push([t0 + x * e, "strings", m - 12, n * e, loud]); out.push([t0 + x * e, "strings", m, n * e, loud * 0.45]); }
        else if (i > FULL && i < FULL + 12 || i > 18 && i < FULL) out.push([t0 + x * e, "strings", m - 12, n * e, loud * 0.45]);
        x += n;
      });
      if (b[1]) {
        var a = b[1].split(" "), step = a.length > 4 ? e : e / 2, chord = [];
        /* the pedal holds until the bar is over */
        for (x = 0; x < BAR / step - 0.01; x++) { var q = a[x % a.length]; if (q === "r") continue; out.push([t0 + x * step + hash(i, x) * 0.012, "piano", midi(q), BAR - x * step, v[1] / 13 * (x ? 0.72 + 0.2 * hash(x, i) : 1)]); }
        if (i >= STRINGS && i < 41) { a.forEach(function (q) { if (q === "r") return; var m = 52 + (midi(q) - 52 + 120) % 12; if (chord.indexOf(m) < 0) chord.push(m); }); chord.forEach(function (m) { out.push([t0, "pad", m, BAR, full ? 0.6 : i > FULL ? 0.34 - (i - FULL - 8) * 0.03 : 0.1 + (i - STRINGS) * 0.025]); }); }
      }
      if (b[2]) { x = 0; b[2].split(" ").forEach(function (q) { if (q[0] === "r") { x += +q.slice(1); return; } var n = +q.slice(-1); out.push([t0 + x * e, "cello", midi(q) - (full ? 12 : 0), n * e, v[2] / 13]); if (full) out.push([t0 + x * e, "cello", midi(q), n * e, v[2] / 26]); x += n; }); }
    });
    return out.sort(function (p, q) { return p[0] - q[0]; });
  };
  /* the same for the chip: the tune on the triangle, which is its one soft voice, the rest quietly on the two others */
  var LONG = { 1: "8", 2: "4", 3: "4.", 4: "2", 5: "2&{}8", 6: "2.", 7: "2..", 8: "1" };
  function long(n, name) { return LONG[n].split("{}").join(name); }
  function line(s, v) { return s ? "v" + v + s.split(" ").map(function (q) { if (q[0] === "r") return "r" + long(+q.slice(1) || 1, ""); var name = q.slice(1, -1); return "o" + q[0] + name + long(+q.slice(-1), name); }).join("") : "r1"; }
  function broken(s, v) { if (!s) return "r1"; var a = s.split(" "), n = a.length > 4 ? "8" : "16", one = a.map(function (q) { return q === "r" ? "r" + n : "o" + q[0] + q.slice(1) + n; }).join(""); return "v" + v + (n === "8" ? one : "[" + one + "]4"); }
  FILM.song = function (from) {
    var o = { bpm: 96, tri: "", p1: "@2", p2: "@2" };
    SCORE.slice(from).forEach(function (b) { var v = b[3] || [0, 0, 0]; o.tri += line(b[0], v[0]); o.p1 += broken(b[1], Math.ceil(v[1] / 2)); o.p2 += line(b[2], Math.ceil((v[2] || 0) / 2)); });
    return o;
  };

  /* ---- the noises: a knock, a latch, and one thing from each room ---- */
  var BAR = FILM.BAR = 2.5, KNOCKS = [0.6, 0.92, 1.24];
  function noise(o) { if (!PIANO.hit(o)) game.sfx(o); }
  function hit(from, to, ms, vol, wave) { return function () { noise({ wave: wave || "triangle", from: from, to: to, ms: ms, attack: 2, decay: ms - 4, vol: vol }); }; }
  function knocks(at) { return at.map(function (t) { return [t, function () { hit(165, 90, 100, 0.6)(); hit(520, 200, 40, 0.14, "noise")(); }]; }); }
  function many(from, n, gap, f) { var a = []; for (var i = 0; i < n; i++) a.push([from + i * gap + hash(i, n) * gap * 0.6, f]); return a; }
  /* a heart under the race, two to a beat and a half; and the air of whatever you go by */
  function beats() { var a = [], i; for (i = 0; i < 16; i++) { a.push([i * BAR / 4, hit(105, 52, 130, 0.75)]); a.push([(i + 0.375) * BAR / 4, hit(90, 50, 90, 0.35)]); } return a; }
  var pass = function () { noise({ wave: "noise", from: 300, to: 1100, ms: 420, attack: 190, decay: 220, vol: 0.2 }); };
  var latch = [0.02, hit(520, 180, 60, 0.22, "noise")], rustle = function (t) { return [t, hit(1500, 800, 140, 0.14, "noise")]; };
  var NOISE = {
    knock: knocks(KNOCKS), 2017: [latch, rustle(2.3)].concat(many(0.3, 9, 0.17, hit(1300, 900, 26, 0.16, "noise"))), 2018: [[0.02, hit(420, 160, 50, 0.1, "noise")], rustle(3)],
    2019: [latch, rustle(2.7)].concat(many(0.4, 3, 0.7, hit(500, 850, 260, 0.12, "noise"))), 2020: [[0.02, function () { game.ambience("wind", 0.5); }], [1.5, hit(200, 120, 60, 0.3)], [3.2, hit(380, 160, 60, 0.12, "noise")]],
    2021: [[0, function () { game.ambience(null); }], latch, rustle(3.4)].concat([0, 1, 2, 3, 4, 5].map(function (i) { return [0.3 + i * 0.5, hit(260, 150, 45, 0.3)]; })), 2022: [latch, rustle(2.3)], 2023: [latch, rustle(1.8), [3.3, hit(700, 600, 60, 0.14)]],
    2024: [latch, rustle(2), [0.5, hit(587, 587, 80, 0.1)], [1.75, hit(587, 587, 80, 0.1)], [3, hit(587, 587, 80, 0.1)]], 2025: [latch, rustle(2.1), rustle(2.6)], 2026: [latch, rustle(2.7)],
    count: knocks([3.75, 4.0625, 4.375]), race: beats().concat([[1.1, pass], [2.9, pass], [3.9, pass], [4.6, pass], [6.2, pass], [9.2, hit(700, 200, 700, 0.3, "noise")]]), road: [[0, function () { game.ambience("wind", 0.12); }], [9.7, function () { game.ambience(null); }]], phone: [[0.8, buzz], [3.8, buzz], [6.8, buzz]]
  };
  function buzz() { [0, 0.34].forEach(function (d) { game.after(d, function () { noise({ wave: "triangle", from: 98, to: 98, ms: 260, attack: 8, decay: 50, vol: 0.5, vibrato: { depth: 1, rate: 20 } }); }); }); }

  /* ---- the running order: [name, how many bars, the picture] ---- */
  var SAID = { 2017: 1.3, 2018: 1.2, 2020: 4.2, 2021: 2.9, 2023: 2.3, 2026: 1.5 };
  var ORDER = [["knock", 2, knock]].concat([2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map(function (y) {
    return [y, y === 2020 ? 3 : 2, function (g, t, end) {
      var d = DOORS[y], w, x = DX + DW / 2; sheet(g, { year: y, news: d.news, say: t > (SAID[y] || 1.4) ? d.say : null }); g.clip(0, PY, W, PH); d.draw(g, t);
      /* the picture opens and shuts like the door it is about */
      w = Math.min(ease(t, 0, 0.45), ease(end - t, 0, 0.3)); if (w < 1) { g.rect(0, PY, Math.round(x * (1 - w)), PH, I); x = Math.round(x + (W - x) * w); g.rect(x, PY, W - x, PH, I); }
      g.clip();
    }];
  })).concat([["count", 2, count], ["race", 4, race], ["road", 4, open], ["sum", 4, sum], ["cast", 4, cast], ["to", 3, dedication], ["phone", 0, phone]]);
  var at = 0;
  FILM.shots = ORDER.map(function (o) { var s = { name: String(o[0]), bar: at, bars: o[1], draw: o[2], noise: NOISE[o[0]] || [] }; at += o[1]; return s; }); FILM.bars = at;
  if (at !== SCORE.length) throw new Error("the film and its music are not the same length");

  /* ---- playing it. `state`: which shot, how far into it, whether it is stopped. The clock is the wall's, like the music's ---- */
  var hush = FILM.hush = function () { PIANO.stop(); game.musicStop(); game.ambience(null); };
  FILM.begin = function (i, first) { hush(); S.film = { i: i, t: 0, last: Date.now(), heard: -1, stop: false, pick: 0, first: first, band: null }; };
  FILM.pause = function () { var f = S.film; if (f.stop || !FILM.shots[f.i].bars) return; f.stop = true; f.pick = 0; hush(); game.sfx("tick"); };
  /* the shot starts again, and the music from its bar */
  FILM.resume = function () { FILM.begin(S.film.i, S.film.first); };
  /* the speaker key: off is off for the noises too; on again, the music comes in where the picture is */
  FILM.sound = function (on) { var f = S.film; SAVE.quiet = on ? 0 : 1; keep(); hush(); if (f) f.band = null; };
  /* who plays: the piano as soon as its context runs. If no touch has woken it, the chip, and the shot starts over with it */
  function band(f, s) {
    if (f.band || SAVE.quiet || !s.bars) return;
    if (PIANO.ready()) { f.band = "piano"; PIANO.play(FILM.notes(s.bar), f.t); } else if (f.t > 0.4) { f.band = "chip"; f.t = 0; f.heard = -1; game.music(FILM.song(s.bar), { loop: false }); }
  }
  FILM.tick = function () {
    var f = S.film, now = Date.now(), s = FILM.shots[f.i], d = Math.min(0.25, Math.max(0, now - f.last) / 1000); f.last = now; if (f.stop) return;
    f.t += d; if (s.bars && f.t >= s.bars * BAR) { f.t -= s.bars * BAR; f.i++; f.heard = -1; s = FILM.shots[f.i]; }
    band(f, s); PIANO.tick();
    s.noise.forEach(function (n) { if (n[0] > f.heard && n[0] <= f.t && !SAVE.quiet) n[1](); }); f.heard = f.t;
  };
  FILM.weave = weave;
  FILM.draw = function (g) {
    var f = S.film, s = FILM.shots[f.i]; g.origin(0, 0); g.clip(); s.draw(g, f.t, s.bars * BAR); g.origin(0, 0); g.clip(); if (!f.stop) return;
    g.dither(0, 0, W, H, I, 2); g.origin(0, LOW); g.window(20, 62, 120, 92); g.text(WORDS.rest, 80, 71, { align: "center" }); key(g, REST_ON, T(C.on), !f.pick); key(g, REST_AGAIN, T(C.skip), !!f.pick); g.origin(0, 0);
  };
})();
