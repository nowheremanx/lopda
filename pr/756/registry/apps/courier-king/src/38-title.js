/* 单王: the first screen. The cover from edge to edge, the name in the sky, and one big way in: a lit sign over the street that
   shines on the wet road. Under it, small, the way to other places (39-away.js), on a handheld that has street maps. It is a picture in the cover's own pixels, each a whole number of the screen's. The street
   underneath waits; what comes after it is decided in 40-game.js (enter). */
var titleCanvas = null, titleMenu = null;
function titleUp() {
  if (titleMenu) return;
  var FEET = 228, n = COVER.w * COVER.h, raw = atob(COVER.data), art = new Uint8Array(n), i;
  for (i = 0; i < n; i++) art[i] = raw.charCodeAt(i >> 2) >> (i % 4) * 2 & 3;
  var cv = titleCanvas = document.createElement("canvas"), ctx, img, W, H, back, px, ox, oy, B = null, E = null, pick = 0, born = Date.now(), down = 0, last = -1, gone = false, note = titleNote(), ratio = 1;
  var RGB = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  cv.className = "lotitle"; document.body.appendChild(cv); ctx = cv.getContext("2d");
  function put(x, y, t) { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = t; }
  /* words, as a list of dots: one font dot is `s` pixels. Each letter is set once in a corner of the game's own picture, which is
     painted anew before anybody sees it, and read back from there */
  function dots(text) {
    var out = [], x = 0, g = game.g; g.origin(0, 0); g.clip();
    for (var i = 0; i < text.length; i++) {
      var adv = g.measure(text[i]); g.rect(0, 0, 14, 14, PAPER); g.text(text[i], 0, 0, { color: INK });
      for (var q = 0; q < 14; q++) for (var k = 0; k < adv; k++) if (g.get(k, q) === INK) out.push([x + k, q]);
      x += adv;
    }
    out.w = x; var top = 99, end = 0; out.forEach(function (d) { top = Math.min(top, d[1]); end = Math.max(end, d[1] + 1); }); out.top = top; out.h = end - top; return out;
  }
  function word(d, x, y, s, t) { d.forEach(function (p) { for (var j = 0; j < s; j++) for (var i = 0; i < s; i++) put(x + p[0] * s + i, y + (p[1] - d.top) * s + j, t); }); }
  /* the same with a rim round it */
  function rimmed(d, x, y, s, t, rim, r) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) word(d, x + i, y + j, s, rim); word(d, x, y, s, t); }
  function lines(text) { var all = dots(text); if (all.w <= W - 12) return [all]; return text.split(". ").map(function (s, i, a) { return dots(i + 1 < a.length ? s + "." : s); }); }
  /* inside a box with round corners */
  function round(x, y, w, h, r) { var dx = Math.max(r - x - 0.5, x + 0.5 - (w - r), 0), dy = Math.max(r - y - 0.5, y + 0.5 - (h - r), 0); return x >= 0 && y >= 0 && x < w && y < h && dx * dx + dy * dy <= r * r; }

  /* everything that stands still */
  function lay() {
    cv.style.width = cv.style.height = ""; var box = cv.getBoundingClientRect(); ratio = window.devicePixelRatio || 1;
    var dw = Math.max(1, Math.round((box.width || 320) * ratio)), dh = Math.max(1, Math.round((box.height || 440) * ratio)), u = Math.max(1, Math.ceil(dw / COVER.w));
    /* a low screen: the picture would lose its sky and then its rider, so it is drawn smaller and the street goes on at the sides */
    while (u > 1 && (dh / u < 200 || dh / u < 250 && dw / (u - 1) <= 280)) u--;
    W = Math.ceil(dw / u); H = Math.ceil(dh / u); cv.width = W; cv.height = H; cv.style.width = W * u / ratio + "px"; cv.style.height = H * u / ratio + "px";
    img = ctx.createImageData(W, H); px = back = new Uint8Array(W * H);
    var away = TRIP.can(), text = lines(note), under = text.length * 13 + 6 + (away ? 30 : 0), name = dots(WORDS.title);
    ox = (COVER.w - W) >> 1; oy = Math.max(0, FEET + 12 - (H - 40 - under - 8));
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var ax = x + ox, ay = y + oy; if (ax < 0) ax = -1 - ax; if (ax >= COVER.w) ax = 2 * COVER.w - 1 - ax; ax = Math.max(0, Math.min(COVER.w - 1, ax));
      while (ay >= COVER.h) ay -= 48; put(x, y, art[ay * COVER.w + ax]);
    }
    /* the name: as large as the sky lets it be */
    var sky = 100 - oy, s = 6; while (s > 2 && (name.w * s > W * 0.88 || name.h * s > sky)) s--;
    var nx = (W - name.w * s) >> 1, ny = Math.max(6, Math.round((sky - name.h * s) / 2)), fat = /[A-Z]/.test(WORDS.title) ? s >> 1 : 0;       /* Latin letters are thin beside Chinese ones */
    rimmed(name, nx, ny, s, 0, 3, 2); if (fat) { rimmed(name, nx + fat, ny, s, 0, 3, 2); word(name, nx, ny, s, 0); }
    /* the sign: between the kerb and the bottom, a little above the middle */
    var feet = FEET + 8 - oy, bw = Math.min(W - 24, 172), bh = 38, by = feet + Math.max(2, Math.round((H - feet - bh - under - 4) * 0.42));
    B = { x: (W - bw) >> 1, y: by, w: bw, h: bh, label: dots(WORDS.enter) };
    B.text = text;
    /* the other way in: a dark plate at the very bottom */
    E = null; if (away) { var ed = dots(TRIP.word("title")), ew = ed.w + 34; E = { x: (W - ew) >> 1, y: Math.min(H - 27, B.y + bh + 13 + text.length * 14 + 5), w: ew, h: 23, label: ed }; } else pick = 0;
    last = -1;
  }

  function paint() {
    var t = (Date.now() - born) / 1000, x, y, d = B.label, s = d.w * 2 > B.w - 56 ? 1 : 2, press = down === 1 ? 3 : 0;
    px = new Uint8Array(back);
    /* the wet road moves a little, and carries the light of the sign */
    var road = Math.max(0, 236 - oy);
    for (y = road; y < H; y++) { var by = y - B.y; if (by > -2 && by < B.h) continue; d = Math.round(Math.sin(t * 1.6 + y * 0.9) * 1.2); if (d) for (x = 2; x < W - 2; x++) px[y * W + x] = back[y * W + x + d]; }
    d = B.label;
    for (y = 0; y < 10; y++) { var wave = Math.sin(t * 2 + y * 1.7) * 4, half = B.w / 2 - 6 - y * 4 + wave; for (x = Math.ceil(-half); x < half; x++) if ((x * 7 + y * 13 + Math.floor(t * 3)) % 9 < 6 - y / 2) put((W >> 1) + x, B.y + B.h + 3 + y, y < 3 ? 2 : 1); }
    /* its shadow, its side, its face */
    for (y = -2; y < B.h + 6; y++) for (x = -2; x < B.w + 2; x++) if (round(x + 2, y + 2, B.w + 4, B.h + 6, 14)) put(B.x + x, B.y + y, 0);
    for (y = 0; y < B.h + 2; y++) for (x = 0; x < B.w; x++) if (round(x, y, B.w, B.h + 2, 12)) put(B.x + x, B.y + y, 2);
    var fh = B.h - 3, sweep = (t % 4) * 150 - 60;
    for (y = 0; y < fh; y++) for (x = 0; x < B.w; x++) if (round(x, y, B.w, fh, 12)) {
      var tone = 3, edge = !round(x - 3, y - 3, B.w - 6, fh - 6, 9) && round(x - 2, y - 2, B.w - 4, fh - 4, 10);
      if (edge) tone = 1; else if (Math.abs(x + y - sweep) < 5 && (x + y) % 2) tone = 2;
      put(B.x + x, B.y + y + press, tone);
    }
    /* you, on the way in, and the way */
    var bike = ART.side, big = d.w * s + bike.w * 2 + 34 <= B.w ? 2 : 1, wide = bike.w * big, roll = Math.floor(t * 4) % 2, tw = d.w * s, all = wide + 8 + tw + 8 + 11, at = B.x + ((B.w - all) >> 1), mid = B.y + press + (fh >> 1);
    for (y = 0; y < bike.h * big; y++) for (x = 0; x < wide; x++) { var u = Math.floor(x / big), v = Math.floor(y / big), c = bike.px[v * bike.w + u]; if (c < 3 || c === 3 && u > 0 && v > 0 && u < bike.w - 1 && v < bike.h - 1) put(at + x, mid - (bike.h * big >> 1) + y - roll, c); }
    word(d, at + wide + 8, mid - (d.h * s >> 1), s, 0);
    for (var k = 0; k < 2; k++) for (y = -5; y <= 5; y++) for (x = 0; x < 2; x++) put(at + all - 11 + k * 6 + 5 - Math.abs(y) + x, mid + y, Math.floor(t * 3) % 3 === k ? 2 : 0);
    B.text.forEach(function (d, i) { rimmed(d, (W - d.w) >> 1, B.y + B.h + 13 + i * 14, 1, 3, 0, 1); });
    if (E) {
      for (y = -1; y < E.h + 1; y++) for (x = -1; x < E.w + 1; x++) if (round(x + 1, y + 1, E.w + 2, E.h + 2, 9)) put(E.x + x, E.y + y, pick ? 3 : 1);
      for (y = 0; y < E.h; y++) for (x = 0; x < E.w; x++) if (round(x, y, E.w, E.h, 8)) put(E.x + x, E.y + y, down === 2 ? 1 : 0);
      word(E.label, E.x + 12, E.y + ((E.h - E.label.h) >> 1), 1, 3);
      for (y = -3; y <= 3; y++) for (x = 0; x < 2; x++) put(E.x + E.w - 14 + 3 - Math.abs(y) + x, E.y + (E.h >> 1) + y, 2);
    }
    for (i = 0; i < W * H; i++) { var q = RGB[px[i]], o = i * 4; img.data[o] = q[0]; img.data[o + 1] = q[1]; img.data[o + 2] = q[2]; img.data[o + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  /* twelve pictures a second are plenty for a street at rest */
  function loop() { if (gone) return; requestAnimationFrame(loop); var now = Math.floor((Date.now() - born) / 83); if (now !== last && !document.hidden) { last = now; paint(); } }
  function inside(e) { var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * W / (r.width || W), y = (e.clientY - r.top) * H / (r.height || H); return x >= B.x - 4 && y >= B.y - 4 && x < B.x + B.w + 4 && y < B.y + B.h + 8 ? 1 : E && x >= E.x - 8 && y >= E.y - 2 && x < E.x + E.w + 8 && y < E.y + E.h + 6 ? 2 : 0; }
  function go(which) { game.sfx("ok"); if (which === 2) TRIP.open(); else enter(); }
  function onDown(e) { if (gone) return; down = inside(e); last = -1; }
  function onUp(e) { var was = down; down = 0; last = -1; if (was && inside(e) === was) go(was); }
  function off() { down = 0; last = -1; }
  cv.addEventListener("pointerdown", onDown); cv.addEventListener("pointerup", onUp); cv.addEventListener("pointercancel", off); window.addEventListener("resize", lay);
  titleMenu = {
    set: function (o) { note = o.note; lay(); }, press: function (b) { if (b === "a" || b === "start") go(pick ? 2 : 1); else if (E) { pick = b === "up" || b === "left" ? 0 : 1; last = -1; game.sfx("move"); } },
    /* 0: the way in, 1: the other places, or null where there is none */
    box: function (i) { var q = i ? E : B, r = cv.getBoundingClientRect(), k = (r.width || W) / W; return q && { x: q.x * k, y: q.y * k, w: q.w * k, h: q.h * k }; },
    destroy: function () { gone = true; window.removeEventListener("resize", lay); }
  };
  lay(); paint(); loop();
}
function titleNote() { return SAVE.day > 1 ? CK.FIRST + CK.year(SAVE.day) + "  " + WORDS.day.replace("{n}", SAVE.day) + "  " + WORDS.cash + SAVE.cash : WORDS.pitch; }
function titleDown() {
  if (titleMenu) titleMenu.destroy();
  if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
  titleMenu = titleCanvas = null;
}
