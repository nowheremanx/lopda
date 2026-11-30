/* English travel: the title's placeholder cover, 160 x 160 tone indices (0 ink, 1 dark, 2 mid, 3 paper),
   drawn in code because the owner's own picture has not arrived. MIT License.
   A Manhattan skyline at dusk over a street, with a plane: the same rectangles, dithered sky and ink outlines
   as src/scenes.js. The top rows stay calm so lo-title can paint the app's name into them; nothing here touches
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

  function draw() {
    PX.fill(PAPER);
    /* the sky: sparse mid grain over paper, a little denser towards the skyline */
    dither(0, 0, W, 34, MID, 4);
    dither(0, 34, W, 16, MID, 2);
    plane(104, 44);
    /* the far skyline, then the near one; the tower in the middle is the tallest */
    [[0, 58, 14, 26], [14, 54, 12, 30], [26, 62, 16, 22], [42, 56, 12, 28], [54, 68, 12, 16],
     [96, 60, 12, 24], [108, 54, 16, 30], [124, 62, 14, 22], [138, 58, 22, 26]].forEach(function (b) {
      block(b[0], b[1], b[2], b[3], MID, b[0] + b[1]);
    });
    /* the central tower: a stepped crown and a spire */
    rect(67, 48, 26, 66, DARK); frame(67, 48, 26, 66, INK);
    rect(72, 42, 16, 6, DARK); frame(72, 42, 16, 6, INK);
    rect(77, 34, 6, 8, INK); rect(79, 24, 2, 10, INK); dot(80, 22, MID);
    for (var j = 0; j < 6; j++) for (var i = 0; i < 3; i++) rect(71 + i * 8, 54 + j * 9, 2, 3, (i + j) % 3 === 0 ? PAPER : INK);
    /* the near buildings left and right, with a lit window or two */
    block(4, 76, 34, 46, DARK, 3);
    block(44, 84, 22, 38, MID, 8);
    block(112, 80, 44, 42, MID, 5);
    rect(119, 90, 6, 4, PAPER); rect(136, 100, 6, 4, PAPER); rect(13, 92, 8, 4, PAPER);
    street(126);
    taxi(18, 132);
    /* the far kerb under the cab and a few pedestrians in ink */
    rect(0, 148, W, 1, MID);
    [6, 70, 96, 120].forEach(function (px, k) { rect(px, 140 + (k % 2), 3, 8, INK); rect(px - 1, 136 + (k % 2), 5, 4, INK); });
  }

  draw();
  return { W: W, H: H, pixels: function () { draw(); return PX; }, draw: draw };
})();
if (typeof module !== "undefined") module.exports = TITLE_COVER;
