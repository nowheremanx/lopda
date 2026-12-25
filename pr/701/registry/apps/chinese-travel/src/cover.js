/* Chinese for travel: the title's cover, 160 x 160 tone indices (0 ink, 1 dark, 2 mid, 3 paper), drawn in code
   like src/scenes.js. MIT License.
   A still life (the series' cover rule): a bamboo steamer of xiaolongbao with its steam, chopsticks and a passport
   on the table, the Oriental Pearl in the window behind. The top rows stay calm so lo-title can paint the app's
   name into them; nothing here touches the DOM or PAD. ES5 on purpose: the app is inlined into an iframe. */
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

  /* the Oriental Pearl: two wedges for its legs, the shaft, the two spheres and the antenna */
  function pearl(x, base) {
    var i;
    for (i = 0; i < 14; i++) {
      rect(x - 17 + i, base - 2 - i, 5, 2, DARK);
      rect(x + 12 - i, base - 2 - i, 5, 2, DARK);
    }
    rect(x - 4, base - 32, 9, 18, DARK);
    disc(x, base - 17, 9, DARK);
    disc(x - 3, base - 20, 3, MID);
    rect(x - 3, base - 38, 7, 8, DARK);
    disc(x, base - 36, 6, DARK);
    disc(x - 1, base - 38, 2, MID);
    rect(x - 1, base - 47, 2, 11, DARK);
    disc(x, base - 48, 1, DARK);
  }

  /* a dumpling: a paper purse, a few pleats up to a twisted top, its shadow on the tray */
  function dumpling(x, y, r) {
    disc(x, y + 1, r, MID);
    disc(x, y, r, INK);
    disc(x, y - 1, r - 1, PAPER);
    rect(x - 2, y - r - 1, 3, 2, PAPER); frame(x - 1, y - r - 1, 3, 2, INK);
    line(x, y - r, x - r + 2, y, MID); line(x, y - r, x + r - 2, y, MID); line(x, y - r, x, y, MID);
  }

  /* the bamboo steamer with its lid off: the woven tray, the dumplings in it and the steam going up */
  function steamer(cx, base) {
    var j, half, k;
    ellipse(cx, base - 2, 36, 5, MID);
    for (j = 0; j < 12; j++) {
      half = 33 - Math.round(j / 4);
      rect(cx - half, base - 14 + j, 2 * half + 1, 1, INK);
      rect(cx - half + 1, base - 14 + j, 2 * half - 1, 1, j % 3 === 0 ? DARK : MID);
    }
    ellipse(cx, base - 16, 34, 7, INK);
    ellipse(cx, base - 17, 33, 6, MID);
    ellipse(cx, base - 17, 30, 4, DARK);
    for (j = 0; j < 5; j++) line(cx - 28 + j * 4, base - 22, cx - 22 + j * 4, base - 14, DARK);
    dumpling(cx - 15, base - 25, 7);
    dumpling(cx + 2, base - 26, 7);
    dumpling(cx + 18, base - 24, 7);
    dumpling(cx - 6, base - 33, 6);
    dumpling(cx + 10, base - 34, 6);
    for (k = 0; k < 3; k++) {
      var sx = cx - 12 + k * 13, ph;
      for (ph = 0; ph < 18; ph += 4) {
        dot(sx + (ph % 8 ? 1 : 0), base - 44 - ph, ph < 6 ? PAPER : MID);
        dot(sx + (ph % 8 ? 1 : 0), base - 45 - ph, MID);
      }
    }
  }

  /* the passport, lying flat: a dark cover with its spine, a paper page edge, a globe and a line under it */
  function passport(x, y) {
    rect(x, y, 50, 26, DARK); frame(x - 1, y - 1, 52, 28, INK);
    rect(x, y, 4, 26, INK);
    rect(x + 5, y + 2, 44, 22, DARK); frame(x + 5, y + 2, 44, 22, MID);
    disc(x + 27, y + 11, 7, MID); disc(x + 27, y + 11, 6, DARK);
    rect(x + 20, y + 11, 15, 1, MID); rect(x + 27, y + 4, 1, 15, MID);
    ellipse(x + 27, y + 11, 7, 3, MID);
    rect(x + 20, y + 20, 15, 1, MID);
    /* the pages peeking out at the fore edge */
    rect(x + 49, y + 3, 4, 20, PAPER); frame(x + 49, y + 3, 4, 20, INK);
    line(x + 51, y + 6, x + 52, y + 6, MID); line(x + 51, y + 10, x + 52, y + 10, MID);
    line(x + 51, y + 14, x + 52, y + 14, MID);
  }

  function draw() {
    var k;
    PX.fill(PAPER);
    /* the wall: plain under the title, a light grain below it */
    dither(0, 40, W, 66, MID, 4);
    /* the window: a calm sky, the skyline and the tower low in it */
    var wx = 92, wy = 52, ww = 60, wh = 46;
    rect(wx, wy, ww, wh, PAPER);
    dither(wx, wy + 2, ww, 10, MID, 4);
    rect(wx + 4, wy + wh - 9, 9, 9, MID); rect(wx + 15, wy + wh - 13, 11, 13, MID);
    rect(wx + 46, wy + wh - 11, 11, 11, MID);
    rect(wx + 46, wy + wh - 18, 2, 8, MID);
    pearl(wx + 30, wy + wh - 1);
    frame(wx - 2, wy - 2, ww + 4, wh + 4, INK);
    frame(wx - 1, wy - 1, ww + 2, wh + 2, PAPER);
    rect(wx - 2, wy + 18, ww + 4, 2, INK);
    /* the table */
    rect(0, 102, W, 2, INK);
    rect(0, 104, W, 56, MID);
    dither(0, 126, W, 30, DARK, 4);
    rect(0, 154, W, 2, INK); rect(0, 156, W, 4, DARK);
    /* the steamer and its steam on the left */
    steamer(46, 152);
    /* the passport on the right, the chopsticks in front of it */
    passport(96, 106);
    /* the chopsticks: two sticks lying together, a dark edge under each, a rest at their left */
    for (k = 0; k < 2; k++) {
      for (var q = 0; q < 68; q++) {
        var ty = 141 + k * 5 - Math.round(q * 7 / 67);
        dot(84 + q, ty, INK);
        dot(84 + q, ty + 1, DARK);
        if (q < 6) dot(84 + q, ty - 1, INK);
      }
    }
    rect(80, 138, 6, 12, MID); frame(80, 138, 6, 12, INK);      /* the chopstick rest */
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
