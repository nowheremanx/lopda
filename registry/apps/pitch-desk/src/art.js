/* Pictures in four tones: the goods (48 x 48) from short drawing lists, and the panel of three behind its desk. Every pixel is
   written with putImageData. A list is "op args tone" joined by ";": r x y w h, e cx cy rx ry (filled), l x0 y0 x1 y1. */
var PD_ART = (function () {
  'use strict';
  var TONE = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]];
  function sheet(w, h, tone) {
    var px = new Uint8Array(w * h), i;
    for (i = 0; i < px.length; i++) px[i] = tone;
    function dot(x, y, k) { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = k; }
    var s = { w: w, h: h, px: px, dot: dot,
      r: function (x, y, a, b, k) { for (var j = y; j < y + b; j++) for (var i = x; i < x + a; i++) dot(i, j, k); },
      e: function (cx, cy, rx, ry, k) {
        for (var j = -ry; j <= ry; j++) for (var i = -rx; i <= rx; i++)
          if (i * i * ry * ry + j * j * rx * rx <= rx * rx * ry * ry + rx * ry) dot(cx + i, cy + j, k);
      },
      l: function (x0, y0, x1, y1, k) {
        var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy, n = 0;
        while (n++ < 400) { dot(x0, y0, k); if (x0 === x1 && y0 === y1) break; var t = 2 * e; if (t > -dy) { e -= dy; x0 += sx; } if (t < dx) { e += dx; y0 += sy; } }
      },
      list: function (text, ox, oy) {
        text.split(';').forEach(function (c) {
          var a = c.trim().split(' '), n = a.slice(1).map(Number);
          n[0] += ox || 0; n[1] += oy || 0;
          if (a[0] === 'l') { n[2] += ox || 0; n[3] += oy || 0; }
          s[a[0]].apply(null, n);
        });
        return s;
      } };
    return s;
  }
  function put(canvas, s) {
    var c = canvas.getContext('2d'), im, i;
    canvas.width = s.w; canvas.height = s.h;
    im = c.createImageData(s.w, s.h);
    for (i = 0; i < s.px.length; i++) { var t = TONE[s.px[i]]; im.data[i * 4] = t[0]; im.data[i * 4 + 1] = t[1]; im.data[i * 4 + 2] = t[2]; im.data[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
  }
  function item(id) {
    var s = sheet(48, 48, 3), it = PD_ITEMS.filter(function (p) { return p.id === id; })[0];
    return it ? s.list(it.art) : s;
  }

  /* the three, each 44 wide, drawn from the desk up. mood: -1 sour, 0 waiting, 1 pleased; talk: the mouth is open */
  var FACE = {
    /* the investor: dark glasses, slicked hair, a tie */
    inv: 'r 6 38 32 14 0;r 19 38 6 14 3;l 21 40 21 50 0;l 22 40 22 50 0;r 20 39 4 3 0;r 18 33 8 6 2;e 22 23 11 13 3;e 22 13 12 6 0;r 10 13 4 9 0;r 31 13 3 7 0;r 12 20 9 6 0;r 24 20 9 6 0;r 20 21 5 2 0;r 14 21 3 1 2;r 26 21 3 1 2',
    /* the buyer: thin hair, round glasses, a pencil behind the ear */
    buy: 'r 5 39 34 13 2;r 17 39 10 5 3;l 17 39 22 46 0;l 27 39 22 46 0;r 18 34 8 6 2;e 22 23 12 13 3;l 11 14 33 14 1;l 13 12 31 12 1;l 16 10 28 10 1;r 9 16 2 9 1;r 34 16 2 9 1;e 17 23 5 5 0;e 17 23 4 4 3;e 28 23 5 5 0;e 28 23 4 4 3;r 22 22 2 1 0;r 17 22 2 3 0;r 27 22 2 3 0;l 34 13 40 20 0;l 35 13 41 20 0',
    /* the stickler: a cloud of curls, a string of beads */
    aun: 'r 5 39 34 13 0;r 17 34 10 6 2;e 22 14 15 10 0;e 9 20 5 7 0;e 35 20 5 7 0;e 22 24 11 12 3;e 14 13 4 3 1;e 22 9 4 3 1;e 30 13 4 3 1;r 16 21 3 3 0;r 26 21 3 3 0;e 14 41 1 1 3;e 18 43 1 1 3;e 22 44 1 1 3;e 26 43 1 1 3;e 30 41 1 1 3'
  };
  var BROW = {
    inv: { '-1': 'l 12 17 20 19 0;l 25 19 33 17 0', 0: 'l 12 18 20 18 0;l 25 18 33 18 0', 1: 'l 12 17 20 16 0;l 25 16 33 17 0' },
    buy: { '-1': 'l 13 15 20 18 0;l 25 18 32 15 0', 0: 'l 13 16 20 16 0;l 25 16 32 16 0', 1: 'l 13 16 20 14 0;l 25 14 32 16 0' },
    aun: { '-1': 'l 14 17 20 20 0;l 25 20 31 17 0', 0: 'l 14 18 20 18 0;l 25 18 31 18 0', 1: 'l 14 18 20 16 0;l 25 16 31 18 0' }
  };
  function mouth(s, x, y, mood, talk) {
    if (talk) { s.e(x, y, 4, 3, 0); s.r(x - 2, y + 1, 5, 1, 2); return; }
    s.r(x - 3, y, 7, 1, 0);
    if (mood) { s.dot(x - 4, y - mood, 0); s.dot(x + 4, y - mood, 0); }
  }
  /* o: {on: who has the floor, talk, mood: {inv, buy, aun}, mark: {inv: 0-4 ...}} -> 150 x 60 */
  function panel(o) {
    var s = sheet(150, 60, 1), who = ['inv', 'aun', 'buy'], i, k;
    o = o || {};
    for (i = 0; i < 150; i += 6) s.r(i, 0, 1, 50, 0);                               /* the curtain */
    for (i = 0; i < 3; i++) {
      var id = who[i], x = 3 + i * 50, m = (o.mood || {})[id] || 0, up = o.on === id ? 0 : 3;
      if (o.on === id) { for (k = 0; k < 52; k++) s.r(x + 10 - (k >> 2), k, 24 + (k >> 1), 1, 2); }   /* the light on whoever speaks */
      s.list(FACE[id], x, up);
      s.list(BROW[id][m], x, up);
      mouth(s, x + 22, 31 + up, m, o.talk && o.on === id);
    }
    s.r(0, 50, 150, 10, 1); s.r(0, 50, 150, 2, 0); s.r(0, 52, 150, 1, 2);            /* the desk */
    if (o.mark) for (i = 0; i < 3; i++) if (o.mark[who[i]] !== undefined) {
      var bx = 3 + i * 50 + 10;
      s.r(bx - 1, 39, 26, 17, 0); s.r(bx, 40, 24, 15, 3);
      for (k = 0; k < 4; k++) { s.r(bx + 2 + k * 5 + (k > 1 ? 1 : 0), 44, 4, 7, 0); if (k >= o.mark[who[i]]) s.r(bx + 3 + k * 5 + (k > 1 ? 1 : 0), 45, 2, 5, 3); }
    }
    return s;
  }
  return { put: put, item: item, panel: panel, TONE: TONE };
})();
