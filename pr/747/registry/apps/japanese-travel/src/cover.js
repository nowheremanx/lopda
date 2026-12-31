/* Japanese for travel: the title's cover, 160 x 160 tone indices (0 ink, 1 dark, 2 mid, 3 paper), drawn in code
   like src/scenes.js. MIT License.
   A still life (the series' cover rule): a bowl of ramen with its steam on the table, a train ticket and a
   passport beside it, Mount Fuji in the window behind. The top rows stay calm so lo-title can paint the app's
   name into them; nothing here touches the DOM or PAD. No text is drawn. ES5 on purpose: the app is inlined into
   an iframe. */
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

  /* a wisp of steam: a broken line that sways as it rises */
  function wisp(x, y, t, c) {
    for (var k = 0; k < 16; k++) {
      if (k % 5 === 4) continue;
      var yy = y - k, xx = x + Math.round(Math.sin(t / 260 + k * 0.5) * 2);
      dot(xx, yy, c); dot(xx + 1, yy, c);
      if (k < 5) dot(xx + 2, yy, c);
    }
  }

  /* Mount Fuji, its cone cut by the window: a wide base at the window's foot, a peak near its top, and a paper
     snow cap with a jagged lower edge */
  function fuji(cx, base) {
    var j, half, teeth = [-6, -3, 0, 3, 6];
    for (j = 0; j < 40; j++) {
      half = Math.round(j * 0.78);
      rect(cx - half, base - 39 + j, 2 * half + 1, 1, DARK);
    }
    /* the cap: the top rows in paper, so it grows down from the peak */
    for (j = 0; j < 9; j++) {
      half = Math.round(j * 0.78);
      rect(cx - Math.max(0, half - 1), base - 39 + j, 2 * Math.max(0, half - 1) + 1, 1, PAPER);
    }
    /* the cap's lower edge: paper teeth running down the dark slopes, and a few dark notches up into the snow */
    for (j = 0; j < teeth.length; j++) dot(cx + teeth[j], base - 30 + (j % 2), PAPER);
    dot(cx - 3, base - 31, DARK); dot(cx + 1, base - 31, DARK);
  }

  /* the ramen bowl: a deep bowl seen from the side and a little from above, its broth, pork, half an egg, nori,
     noodles, chopsticks across the rim and steam */
  function bowl(cx, base) {
    var rx = 30, ry = 12, cy = base - ry - 18, top = cy + 2, bot = base - 4, y, half, f, k, i;
    /* the curved side, narrowing from the rim to the foot */
    for (y = top; y <= bot; y++) {
      f = (y - top) / Math.max(1, bot - top);
      half = Math.round(8 + (rx - 9) * Math.sqrt(Math.max(0, 1 - f)));
      rect(cx - half, y, 2 * half + 1, 1, PAPER);
      rect(cx - half, y, 1, 1, INK); rect(cx + half, y, 1, 1, INK);
      if (y > top + 2 && y < bot - 2) rect(cx + half - 2, y, 2, 1, MID);
    }
    rect(cx - rx + 2, cy + 9, 2 * rx - 4, 2, MID);
    rect(cx - 7, base - 4, 15, 4, MID); frame(cx - 7, base - 4, 15, 4, INK);
    rect(cx - 4, base - 1, 9, 1, DARK);
    /* the rim and the broth inside it */
    ellipse(cx, cy, rx, ry, INK);
    ellipse(cx, cy, rx - 1, ry - 1, PAPER);
    ellipse(cx, cy + 1, rx - 3, ry - 3, DARK);
    dither(cx - rx + 6, cy + 1, 2 * rx - 12, ry - 3, MID, 4);
    /* the noodles under the toppings */
    for (k = 0; k < 3; k++) for (i = 0; i < 6; i++) {
      rect(cx - 16 + i * 5 + (k % 2), cy - 1 + k * 2, 5, 1, PAPER);
    }
    /* the nori, a slice of pork, half an egg, the scallions */
    rect(cx + rx - 10, cy - ry + 2, 8, 10, DARK); frame(cx + rx - 10, cy - ry + 2, 8, 10, INK);
    rect(cx + rx - 8, cy - ry + 4, 1, 6, MID);
    disc(cx - 11, cy - 1, 6, INK); disc(cx - 11, cy - 2, 5, MID); disc(cx - 12, cy - 3, 2, PAPER);
    disc(cx + 6, cy - 2, 5, INK); disc(cx + 6, cy - 2, 4, PAPER); disc(cx + 6, cy - 2, 2, MID);
    dot(cx - 2, cy - 5, PAPER); dot(cx + 2, cy - 6, PAPER); dot(cx + 13, cy - 4, PAPER);
    /* the chopsticks resting across the rim */
    for (k = 0; k < 2; k++) {
      line(cx - rx - 8, cy + 2 - k * 3, cx + rx + 8, cy - 5 - k * 3, INK);
      line(cx - rx - 8, cy + 3 - k * 3, cx + rx + 8, cy - 4 - k * 3, DARK);
    }
    rect(cx - 6, cy - 7, 5, 1, MID);
    wisp(cx - 9, cy - ry - 1, 0, MID); wisp(cx + 8, cy - ry - 2, 150, MID);
  }

  /* a train ticket: a light paper slip, a punched hole, a dark edge stripe and a tear line before the stub */
  function ticket(x, y) {
    var j;
    rect(x, y, 52, 18, PAPER); frame(x, y, 52, 18, INK);
    rect(x + 2, y + 14, 40, 2, DARK);
    rect(x + 49, y + 2, 2, 14, DARK);
    disc(x + 7, y + 6, 3, INK); disc(x + 7, y + 6, 2, MID);
    rect(x + 13, y + 4, 24, 1, MID); rect(x + 13, y + 7, 18, 1, MID); rect(x + 13, y + 10, 21, 1, MID);
    for (j = 0; j < 18; j += 3) dot(x + 40, y + j, INK);
    rect(x + 44, y + 5, 4, 3, MID); rect(x + 44, y + 10, 3, 2, MID);
  }

  /* the passport on the table: a dark booklet with its ink spine, a paper emblem circle and a ruled line */
  function passport(x, y) {
    rect(x, y, 52, 30, DARK); frame(x - 1, y - 1, 54, 32, INK);
    rect(x, y, 5, 30, INK);
    rect(x + 6, y + 2, 42, 26, DARK); frame(x + 6, y + 2, 42, 26, MID);
    disc(x + 27, y + 12, 6, INK); disc(x + 27, y + 12, 5, PAPER);
    ellipse(x + 27, y + 12, 5, 2, MID); line(x + 27, y + 8, x + 27, y + 16, MID);
    line(x + 18, y + 23, x + 36, y + 23, MID);
    rect(x + 49, y + 3, 4, 23, PAPER); frame(x + 49, y + 3, 4, 23, INK);
    line(x + 51, y + 6, x + 52, y + 6, MID); line(x + 51, y + 11, x + 52, y + 11, MID);
    line(x + 51, y + 16, x + 52, y + 16, MID);
  }

  function draw() {
    PX.fill(PAPER);
    /* the wall: plain under the title, a light grain below it */
    dither(0, 44, W, 60, MID, 4);
    /* the window: a light sky, Fuji low in it, the sill */
    var wx = 86, wy = 50, ww = 66, wh = 48;
    rect(wx, wy, ww, wh, PAPER);
    fuji(wx + 34, wy + wh - 2);
    rect(wx, wy + wh - 8, ww, 8, MID);
    dither(wx, wy + wh - 8, ww, 8, DARK, 4);
    frame(wx - 2, wy - 2, ww + 4, wh + 4, INK);
    frame(wx - 1, wy - 1, ww + 2, wh + 2, PAPER);
    rect(wx - 2, wy - 2, ww + 4, 3, PAPER); rect(wx - 2, wy - 2, ww + 4, 1, INK);
    /* the table */
    rect(0, 104, W, 2, INK);
    rect(0, 106, W, 54, MID);
    dither(0, 128, W, 32, DARK, 4);
    rect(0, 154, W, 2, INK); rect(0, 156, W, 4, DARK);
    /* the bowl of ramen on the left, the passport and the ticket on the right */
    bowl(48, 154);
    passport(94, 104);
    ticket(92, 136);
  }

  /* lo-title counts its tones the other way round (0 paper ... 3 ink, sdk/LO-TITLE.md), so the picture is handed
     over flipped; drawn as is, the paper wall came out ink and the cover read dark */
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
