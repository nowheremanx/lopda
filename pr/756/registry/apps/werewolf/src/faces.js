/* Werewolf: a seat's face (from Odd Word), 16 x 16 pixels from a seed. MIT.
 * A head with an outline, shoulders, and one of each part picked by the seed: hair, eyes, mouth and an extra
 * (glasses, cheeks, a beard, freckles or nothing). Pure: WW_FACE(seed) -> 256 tone indices (0 ink ... 3 paper, -1 clear).
 */
var WW_FACE = (function () {
  var W = 16;
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function (n) { s = (s * 1103515245 + 12345) >>> 0; return Math.floor((s >>> 8) / 16777216 * n); };
  }
  function inHead(x, y) { var dx = (x - 7.5) / 5, dy = (y - 8.5) / 5.6; return dx * dx + dy * dy <= 1; }
  return function (seed) {
    var r = rng(seed), g = [], x, y;
    for (var i = 0; i < W * W; i++) g.push(-1);
    function set(px, py, t) { if (px >= 0 && px < W && py >= 0 && py < W) g[py * W + px] = t; }
    function get(px, py) { return px >= 0 && px < W && py >= 0 && py < W ? g[py * W + px] : -1; }
    var shirt = r(2) ? 1 : 2, hair = r(3) ? 0 : 1, style = r(7), eyes = r(4), mouth = r(4), extra = r(6);
    /* shoulders */
    for (y = 13; y < 16; y++) for (x = 1; x < 15; x++) {
      var edge = y === 13 ? x > 2 && x < 13 : true;
      if (!edge) continue;
      set(x, y, (y === 13 || x === 1 || x === 14) ? 0 : shirt);
    }
    /* head: paper inside an ink outline */
    for (y = 0; y < W; y++) for (x = 0; x < W; x++) if (inHead(x, y)) set(x, y, 3);
    for (y = 0; y < W; y++) for (x = 0; x < W; x++) {
      if (!inHead(x, y)) continue;
      if (!inHead(x - 1, y) || !inHead(x + 1, y) || !inHead(x, y - 1) || !inHead(x, y + 1)) set(x, y, 0);
    }
    /* hair */
    function cap(rows) { for (y = 0; y < rows; y++) for (x = 0; x < W; x++) if (inHead(x, y) || (inHead(x, y + 1) && y < rows - 1)) set(x, y, hair); }
    if (style === 0) cap(6);                                   /* short */
    else if (style === 1) { cap(7); set(5, 6, 3); set(8, 6, 3); set(11, 6, 3); }  /* fringe */
    else if (style === 2) {                                    /* long */
      cap(6);
      for (y = 6; y < 14; y++) { set(2, y, hair); set(3, y, hair); set(12, y, hair); set(13, y, hair); }
    } else if (style === 3) {                                  /* bun */
      cap(5);
      for (y = 0; y < 3; y++) for (x = 6; x < 10; x++) if (!(y === 0 && (x === 6 || x === 9))) set(x, y, hair);
    } else if (style === 4) {                                  /* cap with a brim */
      cap(5); for (x = 2; x < 15; x++) set(x, 5, 0);
    } else if (style === 5) {                                  /* spikes */
      cap(5); for (x = 3; x < 13; x += 2) set(x, 2, hair);
    }                                                          /* 6: bald, the outline alone */
    /* eyes at y 8 */
    if (eyes === 0) { set(5, 8, 0); set(10, 8, 0); }
    else if (eyes === 1) { set(5, 8, 0); set(5, 9, 0); set(10, 8, 0); set(10, 9, 0); }
    else if (eyes === 2) { set(4, 8, 0); set(5, 8, 0); set(10, 8, 0); set(11, 8, 0); }
    else { set(5, 8, 0); set(10, 8, 0); set(4, 7, 1); set(11, 7, 1); }
    /* mouth at y 11 */
    if (mouth === 0) { set(6, 11, 0); set(7, 11, 0); set(8, 11, 0); set(9, 11, 0); set(5, 10, 0); set(10, 10, 0); }
    else if (mouth === 1) { set(6, 11, 0); set(7, 11, 0); set(8, 11, 0); }
    else if (mouth === 2) { set(7, 11, 0); set(8, 11, 0); set(7, 12, 1); set(8, 12, 1); }
    else { set(7, 11, 0); set(8, 11, 0); set(9, 11, 0); set(10, 10, 0); }
    /* an extra */
    if (extra === 0) {                                          /* glasses */
      for (x = 3; x < 7; x++) { set(x, 7, 0); set(x, 9, 0); set(x + 6, 7, 0); set(x + 6, 9, 0); }
      set(3, 8, 0); set(6, 8, 0); set(9, 8, 0); set(12, 8, 0); set(7, 8, 0); set(8, 8, 0);
    } else if (extra === 1) { set(4, 10, 2); set(11, 10, 2); }  /* cheeks */
    else if (extra === 2) {                                     /* beard */
      for (y = 10; y < 15; y++) for (x = 3; x < 13; x++) if (inHead(x, y) && get(x, y) === 3) set(x, y, 1);
    } else if (extra === 3) { set(4, 10, 1); set(6, 10, 1); set(11, 10, 1); }  /* freckles */
    return g;
  };
})();
