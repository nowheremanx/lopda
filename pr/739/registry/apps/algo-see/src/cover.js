/* The title's cover, drawn in code: 160 x 160 tone indices for sdk/lo-title.js (0 paper, 1 mid, 2 dark, 3 ink).
   A row of bars on a shelf, two of them changing places under an arc, a magnifying glass over the row and a small
   tree on the wall: sorting, searching and structure. The top rows stay calm for the name (sdk/LO-TITLE.md). */
var TITLE_COVER = (function () {
  "use strict";
  var W = 160, H = 160;
  function pixels() {
    var px = new Uint8Array(W * H), x, y;
    function rect(x0, y0, w, h, t) {
      for (var j = Math.max(0, y0); j < Math.min(H, y0 + h); j++) for (var i = Math.max(0, x0); i < Math.min(W, x0 + w); i++) px[j * W + i] = t;
    }
    function dot(i, j, t) { if (i >= 0 && j >= 0 && i < W && j < H) px[j * W + i] = t; }
    function frame(x0, y0, w, h, t) { rect(x0, y0, w, 1, t); rect(x0, y0 + h - 1, w, 1, t); rect(x0, y0, 1, h, t); rect(x0 + w - 1, y0, 1, h, t); }
    function line(x0, y0, x1, y1, t) {
      var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (var k = 0; k <= n; k++) dot(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), t);
    }
    function disc(cx, cy, r, t) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r) dot(cx + i, cy + j, t); }
    function ring(cx, cy, r, w, t) {
      for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) { var d = i * i + j * j; if (d <= r * r && d > (r - w) * (r - w)) dot(cx + i, cy + j, t); }
    }

    /* the wall: a light dither in the lower half, a shelf line */
    for (y = 60; y < 132; y++) for (x = 0; x < W; x++) if ((x + y) % 4 === 0 && y > 76) px[y * W + x] = 1;
    rect(0, 132, W, 3, 3);
    rect(0, 135, W, 25, 2);
    for (y = 136; y < 160; y += 3) for (x = (y % 6) ? 0 : 3; x < W; x += 6) dot(x, y, 1);

    /* the tree on the wall, top right */
    var nodes = [[124, 66], [108, 84], [140, 84], [100, 102], [116, 102]];
    [[0, 1], [0, 2], [1, 3], [1, 4]].forEach(function (e) { line(nodes[e[0]][0], nodes[e[0]][1], nodes[e[1]][0], nodes[e[1]][1], 2); });
    nodes.forEach(function (n, i) { disc(n[0], n[1], 5, 3); disc(n[0], n[1], 3, i === 0 ? 2 : 0); });

    /* eight bars, sorted but for the two in the middle that are trading places */
    var hs = [14, 22, 30, 54, 38, 46, 62, 70], bw = 11, gap = 3, x0 = 12;
    hs.forEach(function (h, i) {
      var bx = x0 + i * (bw + gap), lift = i === 3 ? 10 : i === 4 ? -4 : 0, top = 132 - h - lift;
      rect(bx + 2, top + 2, bw, h, 3);
      rect(bx, top, bw, h, i === 3 || i === 4 ? 3 : 2);
      if (i === 3) for (var q = 2; q < h - 1; q += 3) rect(bx + 2, top + q, bw - 4, 1, 0);
      if (i < 3) rect(bx, top, bw, h, 1), frame(bx, top, bw, h, 3);
    });
    /* the arc over the swap, with an arrow head at each end */
    var ax0 = x0 + 3 * (bw + gap) + 5, ax1 = x0 + 4 * (bw + gap) + 5, top0 = 132 - 54 - 10 - 6;
    for (var k = 0; k <= 20; k++) {
      var t = k / 20, ax = Math.round(ax0 + (ax1 - ax0) * t), ay = Math.round(top0 - Math.sin(Math.PI * t) * 12);
      dot(ax, ay, 3); dot(ax, ay - 1, 3);
    }
    line(ax1, top0 + 1, ax1 - 3, top0 - 3, 3); line(ax1, top0 + 1, ax1 + 3, top0 - 3, 3);
    line(ax0, top0 + 1, ax0 - 3, top0 - 3, 3); line(ax0, top0 + 1, ax0 + 3, top0 - 3, 3);

    /* the magnifying glass leaning on the shelf, over the tall bars */
    ring(128, 112, 14, 3, 3);
    for (var j2 = -10; j2 <= 10; j2++) for (var i2 = -10; i2 <= 10; i2++) if (i2 * i2 + j2 * j2 <= 100 && (i2 + j2) % 3 === 0) dot(128 + i2, 112 + j2, 0);
    for (k = 0; k < 14; k++) rect(138 + k, 122 + k, 4, 3, 3);
    return px;
  }
  return { W: W, H: H, pixels: pixels };
})();
