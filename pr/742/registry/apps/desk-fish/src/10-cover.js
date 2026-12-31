/* The title cover: 160 x 160 tone indices (0 paper, 1 mid, 2 dark, 3 ink).
   A desk lamp over a glass tank at night, drawn pixel by pixel; bubbles and fish animate over a still base.
   The lower third is kept calm for the fog title's menu (sdk/LO-TITLE.md). */
DF.cover = (function () {
  var W = 160, H = 160, P = 0, M = 1, D = 2, I = 3;
  var B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  function rect(b, x, y, w, h, c) {
    var x0 = Math.max(0, x | 0), x1 = Math.min(W, (x + w) | 0), y0 = Math.max(0, y | 0), y1 = Math.min(H, (y + h) | 0);
    for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) b[yy * W + xx] = c;
  }
  function dot(b, x, y, c) { if (x >= 0 && y >= 0 && x < W && y < H) b[y * W + x] = c; }
  function dith(b, x, y, w, h, c0, c1, lv) {
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
      var on = (B8[((y + yy) & 7) * 8 + ((x + xx) & 7)] + 0.5) / 64 < lv;
      dot(b, x + xx, y + yy, on ? c1 : c0);
    }
  }
  function line(b, x0, y0, x1, y1, c) {
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) {
      dot(b, x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  /* a clean 11x5 fish with a forked tail and an eye; 0 paper, 1 mid, 2 dark, 3 ink */
  var FISH_A = [
    "2..00003..",
    "2200000003",
    "2..0000033",
    "2200000003",
    "2..00003.."
  ];
  var FISH_B = [
    "3..00003..",
    "23.0000003",
    "2..0000033",
    "23.0000003",
    "3..00003.."
  ];
  function fish(b, s, x, y, dir) {
    for (var r = 0; r < s.length; r++) for (var c = 0; c < s[r].length; c++) {
      var ch = s[r][c];
      if (ch === ".") continue;
      var xx = dir > 0 ? x + c : x + s[r].length - 1 - c;
      dot(b, xx, y + r, +ch);
    }
    dot(b, dir > 0 ? x + 7 : x + 3, y + 1, I);
  }

  /* still base: wall, window, lamp, tank, water, gravel, plants, desk */
  var base = (function () {
    var b = new Uint8Array(W * H);
    /* wall */
    rect(b, 0, 0, W, 122, P);
    dith(b, 0, 0, W, 44, P, M, 0.10);
    for (var sx = 0; sx < W; sx += 52) rect(b, sx, 0, 1, 122, M);
    rect(b, 0, 118, W, 4, M);
    /* window, upper right, night sky */
    rect(b, 122, 8, 30, 32, I);
    rect(b, 125, 11, 24, 26, I);
    dith(b, 125, 11, 24, 26, I, D, 0.22);
    rect(b, 139, 15, 5, 5, P);
    rect(b, 140, 14, 3, 6, P);
    rect(b, 138, 17, 3, 3, I);
    dot(b, 128, 16, P); dot(b, 132, 28, P); dot(b, 144, 31, P);
    rect(b, 136, 11, 2, 26, P);
    rect(b, 125, 23, 24, 2, P);
    rect(b, 120, 38, 34, 3, D);
    rect(b, 120, 38, 34, 1, P);
    /* a small note pinned to the wall, left of the tank */
    rect(b, 12, 48, 18, 22, M);
    rect(b, 13, 49, 16, 20, P);
    rect(b, 19, 47, 3, 3, I);
    for (var ly = 54; ly < 66; ly += 4) rect(b, 16, ly, 10, 1, M);
    /* wall-mounted swing-arm lamp on the right, leaning over the tank */
    rect(b, 136, 66, 14, 6, I);
    rect(b, 138, 64, 10, 2, D);
    line(b, 140, 66, 124, 53, I);
    line(b, 141, 66, 125, 53, D);
    line(b, 124, 53, 108, 49, I);
    /* light cone over the tank, structured dither */
    for (var cy = 57; cy < 112; cy++) {
      var half = 5 + (cy - 57) * 0.38, cx = 104 - (cy - 57) * 0.14;
      dith(b, Math.round(cx - half), cy, Math.round(half * 2), 1, P, M, 0.26 * (1 - (cy - 57) / 100));
    }
    for (var r = 0; r < 11; r++) {
      var w = 8 + r * 2;
      rect(b, 102 - Math.floor(r / 2), 47 + r, w, 1, r < 2 ? I : D);
      rect(b, 100 - Math.floor(r / 2), 47 + r, 2, 1, I);
    }
    rect(b, 98, 57, 22, 2, P);
    rect(b, 98, 59, 22, 1, I);
    /* tank: ink rim, glass, water */
    var tx = 28, ty = 64, tw = 104, th = 58;
    /* light on desk under tank */
    dith(b, tx - 3, ty + th, tw + 6, 8, P, M, 0.55);
    /* water body */
    rect(b, tx + 2, ty + 4, tw - 4, th - 8, M);
    dith(b, tx + 2, ty + 4, tw - 4, 10, P, M, 0.55);
    dith(b, tx + 2, ty + 22, tw - 4, 24, M, D, 0.45);
    dith(b, tx + 2, ty + 40, tw - 4, 10, D, I, 0.22);
    /* caustic shaft inside the glass */
    for (var wy = ty + 6; wy < ty + 44; wy++) {
      var wx = 62 + (wy - ty - 6) * 0.24, ww = 10 + (wy - ty - 6) * 0.18;
      dith(b, Math.round(wx), wy, Math.round(ww), 1, M, P, 0.55);
    }
    /* waterline */
    for (var x = tx + 3; x < tx + tw - 3; x++) {
      var yw = ty + 5 + Math.round(Math.sin(x * 0.18) * 0.6);
      dot(b, x, yw, P);
      dot(b, x, yw + 1, D);
    }
    /* plants */
    function blade(x, y, h, lean, tone) {
      for (var i = 0; i < h; i++) {
        var xx = Math.round(x + lean * i * i / (h * h) + Math.sin(i * 0.7) * 0.7);
        dot(b, xx, y - i, tone);
        if (i > 3 && i % 4 === 0) dot(b, xx + (lean > 0 ? 1 : -1), y - i, tone);
      }
    }
    blade(42, 110, 22, -5, D);
    blade(45, 111, 16, 4, I);
    blade(48, 110, 26, 3, D);
    blade(50, 111, 14, -3, I);
    blade(114, 110, 18, 4, D);
    blade(118, 111, 24, -4, I);
    blade(121, 110, 15, 3, D);
    /* gravel */
    rect(b, tx + 2, ty + th - 9, tw - 4, 7, D);
    for (var gx = tx + 3; gx < tx + tw - 3; gx++) {
      var hh = (gx * 37 + gx * gx * 13) % 11;
      dot(b, gx, ty + th - 9 + (hh % 3), hh > 7 ? M : I);
      if (hh > 5) dot(b, gx, ty + th - 4, hh > 8 ? P : M);
    }
    rect(b, tx + 70, ty + th - 12, 9, 5, I);
    rect(b, tx + 71, ty + th - 12, 5, 1, M);
    rect(b, tx + 33, ty + th - 11, 6, 3, I);
    /* air tube and stone */
    rect(b, tx + 6, ty + 8, 2, th - 16, I);
    rect(b, tx + 5, ty + th - 12, 6, 4, I);
    rect(b, tx + 6, ty + th - 12, 4, 1, M);
    /* glass frame and reflections */
    rect(b, tx, ty, tw, 3, I);
    rect(b, tx + 2, ty, tw - 4, 1, M);
    rect(b, tx, ty + 3, 2, th - 3, I);
    rect(b, tx + tw - 2, ty + 3, 2, th - 3, I);
    rect(b, tx, ty + th - 2, tw, 3, I);
    rect(b, tx + 1, ty + th - 2, tw - 2, 1, D);
    rect(b, tx + 3, ty + 7, 1, 30, P);
    rect(b, tx + 5, ty + 7, 1, 12, P);
    rect(b, tx + tw - 5, ty + 10, 1, 26, P);
    /* desk: a calm lower third for the title menu (sdk/LO-TITLE.md) */
    rect(b, 0, 122, W, 2, P);
    rect(b, 0, 124, W, 4, D);
    rect(b, 0, 128, W, H - 128, D);
    dith(b, 0, 126, W, 4, D, I, 0.35);
    rect(b, 12, 140, 46, 1, I);
    rect(b, 102, 147, 44, 1, I);
    /* mug on the desk, left */
    rect(b, 10, 112, 11, 10, I);
    rect(b, 11, 113, 9, 8, M);
    rect(b, 12, 113, 7, 2, P);
    rect(b, 21, 114, 3, 5, I);
    rect(b, 21, 115, 2, 3, P);
    /* two books on the right of the desk */
    rect(b, 136, 118, 12, 4, I);
    rect(b, 137, 117, 10, 1, P);
    return b;
  })();

  var art = {
    w: W, h: H,
    px: new Uint8Array(base),
    fps: 18,
    paint: function (px, t) {
      px.set(base);
      /* two fish drifting inside the tank */
      var f1x = 70 + Math.sin(t * 0.55) * 12, f1y = 82 + Math.sin(t * 0.9) * 4;
      var f2x = 96 - Math.sin(t * 0.38 + 1) * 9, f2y = 98 + Math.cos(t * 0.7) * 3;
      fish(px, Math.floor(t * 4) % 2 ? FISH_A : FISH_B, Math.round(f1x), Math.round(f1y), 1);
      fish(px, Math.floor(t * 3 + 1) % 2 ? FISH_A : FISH_B, Math.round(f2x), Math.round(f2y), -1);
      /* bubbles from the airstone */
      for (var i = 0; i < 5; i++) {
        var u = ((t * 0.38 + i * 0.21) % 1);
        var bx = 36 + Math.round(Math.sin(u * 9 + i) * 2), by = Math.round(108 - u * 48);
        dot(px, bx, by, P);
        dot(px, bx - 1, by + 1, D);
      }
      /* steam from the mug */
      for (var s = 0; s < 3; s++) {
        var v = (t * 0.22 + s * 0.34) % 1;
        var sx = 15 + Math.round(Math.sin(v * 7 + s * 2) * 2), sy = Math.round(110 - v * 14);
        dot(px, sx, sy, M);
      }
    }
  };
  return art;
})();
