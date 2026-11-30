/* English travel: the title's cover, 160 x 160 tone indices (0 ink, 1 dark, 2 mid, 3 paper),
   drawn in code like src/scenes.js. MIT License.
   A still life (the series' cover rule): a coffee to go, a passport and a subway card on a table, the skyline in
   the window; the same rectangles, dither and ink outlines as src/scenes.js. The top rows stay calm so lo-title can paint the app's name into them; nothing here touches
   the DOM or PAD. ES5 on purpose: the app is inlined into an iframe. */
var TITLE_COVER = (function () {
  var W = 160, H = 160, PX = new Uint8Array(W * H);
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;

  function dot(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) PX[y * W + x] = c; }
  function rect(x, y, w, h, c) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) dot(i, j, c); }
  function frame(x, y, w, h, c) { rect(x, y, w, 1, c); rect(x, y + h - 1, w, 1, c); rect(x, y, 1, h, c); rect(x + w - 1, y, 1, h, c); }
  function dither(x, y, w, h, c, step) {
    for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++)
      if (step === 4 ? (i % 4 === 0 && j % 4 === ((i >> 2) & 1) * 2) : ((i + j) & 1) === 0) dot(i, j, c);
  }
  function line(x0, y0, x1, y1, c) {
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) { dot(x0, y0, c); if (x0 === x1 && y0 === y1) break; var e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }

  /* a skyline block: its face, its outline and a grid of windows (lit ones in paper, the rest in ink) */
  function block(x, y, w, h, face, seed) {
    rect(x, y, w, h, face); frame(x, y, w, h, INK);
    var cols = Math.max(1, Math.floor((w - 4) / 6)), rows = Math.max(1, Math.floor((h - 6) / 8)), i, j;
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var lit = ((seed + i * 7 + j * 11) % 5) === 0;
      rect(x + 3 + i * 6, y + 5 + j * 8, 2, 3, lit ? PAPER : INK);
    }
  }

  /* the plane: fuselage, a swept wing, the tail and two windows, leaving a dotted trail */
  function plane(x, y) {
    var i;
    for (i = 0; i < 16; i++) if ((i % 2) === 0) dot(x - 18 + i, y + 2, MID);
    rect(x, y, 24, 4, INK); frame(x, y, 24, 4, INK);
    rect(x + 20, y - 2, 3, 8, INK);                 /* tail */
    rect(x + 7, y - 4, 9, 4, INK);                 /* far wing */
    rect(x + 5, y + 4, 11, 3, MID); frame(x + 5, y + 4, 11, 3, INK);
    rect(x + 2, y + 1, 1, 2, PAPER);               /* cockpit window */
    for (i = 0; i < 3; i++) rect(x + 8 + i * 4, y + 1, 1, 2, PAPER);
    dot(x - 1, y + 1, MID); dot(x - 2, y + 3, MID);
  }

  /* a yellow cab, in four tones: a paper body, mid glass, ink wheels and roof sign */
  function taxi(x, y) {
    rect(x, y + 4, 42, 11, PAPER); frame(x, y + 4, 42, 11, INK);
    rect(x + 8, y, 24, 5, PAPER); frame(x + 8, y, 24, 5, INK);
    rect(x + 10, y + 1, 8, 3, MID); rect(x + 22, y + 1, 8, 3, MID);
    rect(x + 16, y - 3, 9, 3, INK);                /* roof sign */
    rect(x + 18, y - 2, 5, 1, PAPER);
    rect(x + 4, y + 6, 3, 7, INK); rect(x + 35, y + 6, 3, 7, INK);
    rect(x + 4, y + 13, 34, 2, INK);
    rect(x + 6, y + 15, 7, 5, INK); rect(x + 30, y + 15, 7, 5, INK);
    dot(x + 9, y + 17, MID); dot(x + 33, y + 17, MID);
  }

  /* the street's lamps and a hydrant; the pavement is calm paper over a dithered road */
  function street(y) {
    rect(0, y, W, 3, MID); frame(0, y, W, 3, INK);
    rect(0, y + 3, W, H - y - 3, DARK); dither(0, y + 3, W, H - y - 3, INK, 4);
    for (var x = 0; x < W; x += 2) dot(x, y + 10 + (x % 6 === 0 ? 1 : 0), MID);
    rect(0, H - 3, W, 3, INK);
    /* a lamp on the left and a hydrant on the right */
    rect(134, y - 22, 2, 22, INK); rect(129, y - 24, 12, 2, INK); rect(132, y - 26, 6, 2, PAPER);
    rect(144, y - 8, 6, 8, MID); frame(144, y - 8, 6, 8, INK); rect(145, y - 10, 4, 2, INK);
  }

  function disc(cx, cy, r, c) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.6) dot(cx + i, cy + j, c); }

  /* the series' cover rule (owner, 11-30): a close-up still life, two or three big things on a flat ground,
     the top third calm for the title. Here: a window onto the skyline, and on the table a coffee to go,
     a passport and a subway card */
  function draw() {
    PX.fill(PAPER);
    /* the wall: sparse grain, calm under the title */
    dither(0, 0, W, 98, MID, 4);
    /* the window: a calm sky, the skyline low in it, a small plane */
    var wx = 14, wy = 46, ww = 132, wh = 50;
    rect(wx, wy, ww, wh, PAPER);
    [[0, 24, 14], [14, 30, 10], [24, 18, 16], [40, 34, 10], [50, 26, 12], [62, 12, 10],
     [80, 22, 14], [94, 32, 10], [104, 20, 12], [116, 28, 16]].forEach(function (b) {
      rect(wx + b[0], wy + wh - b[1], b[2], b[1], MID);
    });
    rect(wx + 62, wy + 6, 10, wh - 6, DARK);           /* the tall tower */
    rect(wx + 65, wy + 1, 4, 5, DARK); rect(wx + 66, wy - 4, 2, 5, INK);
    /* a small plane in profile, nose to the left, its trail behind */
    var px = wx + 92, py = wy + 10;
    rect(px, py, 16, 3, INK); rect(px + 13, py - 3, 3, 3, INK); rect(px + 5, py + 3, 6, 2, INK); dot(px - 1, py + 1, INK);
    for (var t = 0; t < 12; t += 2) dot(px + 18 + t, py + 1, MID);
    frame(wx - 2, wy - 2, ww + 4, wh + 4, INK); frame(wx - 1, wy - 1, ww + 2, wh + 2, INK);
    /* the table */
    rect(0, 96, W, 2, INK);
    rect(0, 98, W, 50, MID); dither(0, 120, W, 28, DARK, 4);
    rect(0, 148, W, 2, INK); rect(0, 150, W, 10, DARK);
    /* the passport, lying flat: a dark cover, a globe on it */
    rect(70, 112, 46, 30, DARK); frame(70, 112, 46, 30, INK); rect(71, 142, 46, 2, INK);
    disc(93, 125, 7, MID); disc(93, 125, 5, DARK); rect(86, 125, 15, 1, MID); rect(93, 118, 1, 15, MID);
    rect(82, 135, 22, 2, MID);
    /* the subway card, against the passport */
    rect(116, 122, 32, 20, PAPER); frame(116, 122, 32, 20, INK); rect(117, 142, 32, 2, INK);
    rect(117, 127, 30, 4, MID); rect(120, 134, 12, 2, DARK); rect(138, 134, 6, 4, DARK);
    /* the coffee to go: a paper cup, its sleeve and lid, steam */
    var cx = 24, base = 142;
    rect(cx, base - 36, 30, 36, PAPER); frame(cx, base - 36, 30, 36, INK);
    rect(cx + 1, base - 24, 28, 12, DARK); frame(cx, base - 24, 30, 12, INK);
    rect(cx + 10, base - 20, 10, 4, MID);
    rect(cx - 2, base - 40, 34, 4, INK); rect(cx + 2, base - 43, 26, 3, DARK); frame(cx + 2, base - 43, 26, 3, INK);
    rect(cx + 2, base, 28, 2, INK);
    [[cx + 8, 0], [cx + 16, 3], [cx + 23, 1]].forEach(function (p) {
      for (var k = 0; k < 16; k++) { var x = p[0] + (((k + p[1]) >> 2) & 1); dot(x, base - 46 - k, k < 10 ? DARK : MID); if (k < 6) dot(x + 1, base - 46 - k, DARK); }
    });
  }

  /* lo-title counts its tones the other way round (0 paper ... 3 ink, sdk/LO-TITLE.md), so the picture is handed over
     flipped; drawn as is, the paper wall came out ink and the cover read dark (owner, 2026-11-30) */
  function forTitle() {
    draw();
    var out = new Uint8Array(W * H);
    for (var i = 0; i < out.length; i++) out[i] = 3 - PX[i];
    return out;
  }

  draw();
  return { W: W, H: H, pixels: function () { draw(); return PX; }, forTitle: forTitle, draw: draw };
})();
if (typeof module !== "undefined") module.exports = TITLE_COVER;
