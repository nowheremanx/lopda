/* French for travel: the title's cover, 160 x 160 tone indices (0 ink, 1 dark, 2 mid, 3 paper), drawn in code
   like src/scenes.js. MIT License.
   A still life (the series' cover rule): a baguette, a small coffee and a passport on a café table, the Eiffel
   Tower's silhouette in the window behind. The top rows stay calm so lo-title can paint the app's name into them;
   nothing here touches the DOM or PAD. ES5 on purpose: the app is inlined into an iframe. */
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
  function disc(cx, cy, r, c) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.6) dot(cx + i, cy + j, c); }
  function ellipse(cx, cy, rx, ry, c) {
    for (var j = -ry; j <= ry; j++) {
      var k = 1 - (j * j) / (ry * ry);
      if (k < 0) continue;
      var half = Math.round(rx * Math.sqrt(k));
      rect(cx - half, cy + j, 2 * half + 1, 1, c);
    }
  }

  /* the Eiffel Tower, a plain lattice outline: two legs joined by an arch, two platforms, the shaft and spire */
  function eiffel(x, base) {
    var j, half, y;
    for (j = 0; j < 18; j++) {
      y = base - j;
      half = 6 + Math.round(8 * (17 - j) / 17);
      rect(x - half, y, 3, 1, DARK);
      rect(x + half - 2, y, 3, 1, DARK);
      if (j % 4 === 2) {
        line(x - half, y, x + half, y, MID);
        line(x - half + 2, y + 2, x + half - 2, y + 2, MID);
      }
    }
    /* the arch under the first platform */
    for (j = -7; j <= 7; j++) dot(x + j, base - 5 + Math.round(j * j / 19), MID);
    rect(x - 10, base - 21, 20, 3, DARK);
    rect(x - 11, base - 22, 22, 1, MID);
    /* the shaft, then the second platform and the spire */
    for (j = 0; j < 10; j++) {
      y = base - 21 - j;
      half = 4 - Math.round(2 * j / 9);
      rect(x - half, y, 2 * half + 1, 1, DARK);
      if (j % 4 === 1) line(x - half, y, x + half, y, MID);
    }
    rect(x - 6, base - 32, 13, 2, DARK);
    rect(x - 3, base - 37, 7, 5, DARK);
    rect(x - 1, base - 41, 3, 4, DARK);
    dot(x, base - 42, DARK);
  }

  /* the skyline low in the window: a row of roofs, the river's quay behind the tower */
  function skyline(wx, wy, ww, wh) {
    var i;
    for (i = 0; i < 9; i++) {
      var bw = 6 + (i % 3) * 3, bh = 4 + (i % 4) * 3;
      rect(wx + 3 + i * 8, wy + wh - 4 - bh, bw, bh, MID);
    }
    rect(wx + 2, wy + wh - 5, ww - 4, 2, DARK);
    rect(wx, wy + wh - 3, ww, 3, MID);
    dither(wx, wy + wh - 3, ww, 3, PAPER, 2);
  }

  /* the passport, lying flat: a dark cover, its spine, the globe and the pale page edge */
  function passport(x, y) {
    rect(x, y, 48, 28, DARK); frame(x - 1, y - 1, 50, 30, INK);
    rect(x, y, 4, 28, INK);
    rect(x + 5, y + 2, 42, 24, DARK); frame(x + 5, y + 2, 42, 24, MID);
    disc(x + 26, y + 12, 7, MID); disc(x + 26, y + 12, 6, DARK);
    rect(x + 19, y + 12, 15, 1, MID); rect(x + 26, y + 5, 1, 15, MID);
    ellipse(x + 26, y + 12, 7, 3, MID);
    rect(x + 19, y + 21, 15, 1, MID);
    rect(x + 47, y + 3, 4, 20, PAPER); frame(x + 47, y + 3, 4, 20, INK);
    line(x + 49, y + 6, x + 50, y + 6, MID); line(x + 49, y + 10, x + 50, y + 10, MID);
    line(x + 49, y + 14, x + 50, y + 14, MID);
  }

  /* the baguette on the table, before the passport: a pale loaf, its ink outline, four slashes */
  function baguette() {
    var k, x, y, half;
    for (k = 0; k <= 88; k++) {
      x = 56 + k;
      y = 152 - Math.round(k * 0.09);
      half = k < 8 || k > 80 ? 1 : k < 16 || k > 72 ? 2 : 3;
      rect(x, y - half, 1, 2 * half + 1, INK);
      rect(x, y - half + 1, 1, 2 * half - 1, PAPER);
      if (k > 8 && k < 80) dot(x, y + half - 1, MID);
    }
    [[16, 3], [36, -3], [56, 3], [72, -3]].forEach(function (s) {
      var bx = 56 + s[0], by = 152 - Math.round(s[0] * 0.09);
      line(bx - 1, by + 2, bx + 3, by - 3, MID);
      line(bx, by + 3, bx + 4, by - 2, PAPER);
    });
    rect(57, 150, 4, 2, PAPER);
  }

  /* the espresso cup on its saucer, steam going up */
  function cup(cx, base) {
    var j, half;
    ellipse(cx, base - 4, 21, 5, INK);
    ellipse(cx, base - 5, 20, 4, PAPER);
    ellipse(cx, base - 6, 15, 3, MID);
    ellipse(cx, base - 7, 14, 2, PAPER);
    for (j = 0; j < 14; j++) {
      half = 7 + Math.round(3 * (13 - j) / 13);
      rect(cx - half, base - 23 + j, 2 * half + 1, 1, INK);
      if (half > 1) rect(cx - half + 1, base - 23 + j, 2 * half - 1, 1, PAPER);
    }
    p_ring(cx + 9, base - 19, 4, 9);
    ellipse(cx, base - 23, 9, 3, INK);
    ellipse(cx, base - 24, 8, 2, DARK);
    rect(cx - 4, base - 25, 8, 1, MID);
    [[cx - 4, 0], [cx + 3, 4]].forEach(function (p, k) {
      for (var q = 0; q < 20; q++) {
        if (q % 5 === 3) continue;
        var xx = p[0] + (((q + p[1]) >> 2) & 1), yy = base - 28 - q;
        dot(xx, yy, q < 12 ? DARK : MID);
        if (q < 7) dot(xx + 1, yy, DARK);
      }
    });
  }
  /* a cup handle: a mid ring with a paper hole */
  function p_ring(x, y, w, h) {
    rect(x, y, 3, h, INK); rect(x + w, y + 1, 2, h - 2, INK);
    rect(x + 1, y + 1, 2, h - 2, PAPER);
    rect(x + 3, y + 2, w - 1, h - 4, PAPER);
    rect(x, y, w, 1, INK); rect(x, y + h - 1, w, 1, INK);
  }

  function draw() {
    var wx = 80, wy = 52, ww = 74, wh = 46;
    PX.fill(PAPER);
    /* the wall: calm under the title, a light grain below it */
    dither(0, 36, W, 64, MID, 4);
    /* the window onto Paris */
    rect(wx, wy, ww, wh, PAPER);
    dither(wx + 2, wy + 2, ww - 4, 10, MID, 4);
    skyline(wx, wy, ww, wh);
    eiffel(wx + 38, wy + wh - 3);
    frame(wx - 2, wy - 2, ww + 4, wh + 4, INK);
    frame(wx - 1, wy - 1, ww + 2, wh + 2, PAPER);
    rect(wx - 3, wy + wh + 2, ww + 6, 3, MID); rect(wx - 3, wy + wh + 2, ww + 6, 1, INK);
    /* the table */
    rect(0, 100, W, 2, INK);
    rect(0, 102, W, 58, MID);
    dither(0, 126, W, 34, DARK, 4);
    rect(0, 154, W, 2, INK); rect(0, 156, W, 4, DARK);
    /* the passport, the cup and the baguette in front of them */
    passport(94, 104);
    cup(38, 150);
    baguette();
  }

  /* lo-title counts its tones the other way round (0 paper ... 3 ink, sdk/LO-TITLE.md), so the picture is handed
     over flipped; drawn as is, the paper wall came out ink and the cover read dark (owner, 2026-11-30) */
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
