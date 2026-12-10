/* Cogfall / 发条塔: the art pack. This is the ONLY file a later artist edits.
   Every visible pixel is here: tower and enemy frames, effects, icons, the great clock's face,
   the battlefield floor and the title cover. 20-art.js only reads these keys; it never hardcodes
   a sprite. MIT, like the rest of Cogfall.

   A sprite entry is { frames: [rows, ...], anchor: [ax, ay] }. A row is a string of "0123."
   (0 ink, 1 dark, 2 mid, 3 paper; "." clear) and every row in a frame has the same length.
   The anchor is the offset from a frame's top-left corner to the point the renderer places:
     towers   bottom-centre of the footprint (the brass slot, at the bottom of the cell)
     enemies  bottom-centre at the feet
     fx       centre
   The clock face is a plain 48 x 48 sprite: ART.clock() adds the ticks, hands and cracks.
   The cover is in lo-title's tone order (0 paper, 1 mid, 2 dark, 3 ink), the reverse of lo-game.

   Everything is drawn at load time from these grids and the small raster helpers below, so a new
   artist can either redraw a grid by hand or keep the helper calls. See README.md. */
var CLOCK_ART = (function () {
  "use strict";

  /* ------------------------------------------------------------------ raster kit */
  function buf(w, h, t) {
    var px = new Uint8Array(w * h);
    if (t != null) px.fill(t);
    else px.fill(255);
    return { w: w, h: h, px: px };
  }
  function put(b, x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
    b.px[y * b.w + x] = c;
  }
  function rect(b, x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    for (var yy = Math.max(0, y); yy < Math.min(b.h, y + h); yy++)
      for (var xx = Math.max(0, x); xx < Math.min(b.w, x + w); xx++) b.px[yy * b.w + xx] = c;
  }
  function outline(b, x, y, w, h, c) {
    rect(b, x, y, w, 1, c); rect(b, x, y + h - 1, w, 1, c);
    rect(b, x, y, 1, h, c); rect(b, x + w - 1, y, 1, h, c);
  }
  function line(b, x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) {
      put(b, x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  function thick(b, x0, y0, x1, y1, c, n) {
    for (var i = -((n || 2) >> 1); i <= ((n || 2) >> 1); i++) {
      line(b, x0 + i, y0, x1 + i, y1, c);
    }
  }
  function disc(b, cx, cy, r, c) {
    for (var y = -r; y <= r; y++) {
      var span = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
      rect(b, cx - span, cy + y, span * 2 + 1, 1, c);
    }
  }
  function ring(b, cx, cy, r, c) {
    for (var a = 0; a < 128; a++) {
      var t = a * Math.PI / 64;
      put(b, cx + Math.cos(t) * r, cy + Math.sin(t) * r, c);
    }
    /* the four pixels the 128 steps can miss on odd radii */
    put(b, cx - r, cy, c); put(b, cx + r, cy, c); put(b, cx, cy - r, c); put(b, cx, cy + r, c);
  }
  function dither(b, x, y, w, h, c, level) {
    level = level == null ? 2 : Math.max(0, Math.min(4, level));
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
      var px = (x + xx) & 1, py = (y + yy) & 1;
      var on = level === 4 || (level === 3 && !(px && py)) || (level === 2 && px === py) ||
        (level === 1 && !px && !py);
      if (on) put(b, x + xx, y + yy, c);
    }
  }
  function stamp(b, rows, ox, oy) {
    for (var y = 0; y < rows.length; y++) for (var x = 0; x < rows[y].length; x++) {
      var c = rows[y].charAt(x);
      if (c !== ".") put(b, ox + x, oy + y, c.charCodeAt(0) - 48);
    }
  }
  function rowsOf(b) {
    var out = [];
    for (var y = 0; y < b.h; y++) {
      var s = "";
      for (var x = 0; x < b.w; x++) {
        var v = b.px[y * b.w + x];
        s += v >= 0 && v <= 3 ? String(v) : ".";
      }
      out.push(s);
    }
    return out;
  }
  function framesOf(w, h, count, draw) {
    var out = [];
    for (var f = 0; f < count; f++) {
      var b = buf(w, h);
      draw(b, f);
      out.push(rowsOf(b));
    }
    return out;
  }
  function hash(x, y, k) {
    var n = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function lv(frames, ax, ay) { return { frames: frames, anchor: [ax, ay] }; }

  /* ------------------------------------------------------------------ shared tower base */
  function pedestal(b, w, h, wide) {
    var x = wide ? 2 : 3, bw = w - x * 2;
    outline(b, x, h - 7, bw, 6, 0);
    rect(b, x + 1, h - 6, bw - 2, 4, 1);
    rect(b, x + 2, h - 6, bw - 4, 1, 2);
    put(b, x + 3, h - 3, 3); put(b, x + bw - 4, h - 3, 3);
    put(b, x + 3, h - 2, 0); put(b, x + bw - 4, h - 2, 0);
  }
  function drawGear(b, cx, cy, r, phase, hot) {
    var i, a;
    /* teeth first, so the wheel's ink rim covers their roots */
    for (i = 0; i < 8; i++) {
      a = phase + i * Math.PI / 4;
      line(b, cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1),
        cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2), 0);
      line(b, cx + Math.cos(a + 0.12) * (r + 1), cy + Math.sin(a + 0.12) * (r + 1),
        cx + Math.cos(a + 0.12) * (r + 2), cy + Math.sin(a + 0.12) * (r + 2), 0);
    }
    disc(b, cx, cy, r, 0);
    disc(b, cx, cy, r - 1, hot ? 3 : 2);
    disc(b, cx, cy, Math.max(1, r - 3), 1);
    for (i = 0; i < 4; i++) {
      a = phase + i * Math.PI / 2;
      line(b, cx + Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5,
        cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3), 2);
    }
    disc(b, cx, cy, 1, 0);
    put(b, cx, cy, 3);
  }
  function drawTowerGear(b, cx, cy, r, phase) {
    /* Six broad square teeth stay legible at handheld scale; the face is brighter than its mount. */
    for (var i = 0; i < 6; i++) {
      var a = phase + i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      for (var depth = 0; depth < 2; depth++) for (var side = -1; side <= 1; side++) {
        put(b, cx + ca * (r + depth) - sa * side, cy + sa * (r + depth) + ca * side, 0);
      }
    }
    disc(b, cx, cy, r, 0);
    disc(b, cx, cy, r - 1, 2);
    disc(b, cx, cy, Math.max(1, r - 3), 2);
    disc(b, cx, cy, 2, 1);
    for (i = 0; i < 4; i++) {
      a = phase + i * Math.PI / 2;
      line(b, cx + Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5,
        cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3), 1);
    }
    put(b, cx, cy, 3);
  }

  /* ------------------------------------------------------------------ towers */
  var gearFrames = [];
  gearFrames[0] = framesOf(20, 22, 4, function (b, f) {
    pedestal(b, 20, 22, false);
    drawTowerGear(b, 10, 9, 6, f * Math.PI / 4);
  });
  gearFrames[1] = framesOf(22, 24, 4, function (b, f) {
    pedestal(b, 22, 24, true);
    drawTowerGear(b, 8, 10, 7, f * Math.PI / 4);
    drawTowerGear(b, 17, 7, 4, -f * Math.PI / 4 + 0.3);
    thick(b, 12, 12, 15, 10, 1, 2);
  });
  gearFrames[2] = framesOf(24, 26, 4, function (b, f) {
    pedestal(b, 24, 26, true);
    drawTowerGear(b, 11, 11, 8, f * Math.PI / 4);
    drawTowerGear(b, 19, 7, 4, -f * Math.PI / 4);
    drawTowerGear(b, 4, 17, 3, f * Math.PI / 4 + 0.4);
    thick(b, 15, 13, 17, 11, 1, 2);
    thick(b, 6, 15, 8, 13, 1, 2);
  });

  var steamFrames = [];
  steamFrames[0] = framesOf(20, 22, 2, function (b, f) {
    pedestal(b, 20, 22, false);
    /* A tall flue and short side barrel keep the steam silhouette apart from the wheel. */
    outline(b, 5, 7, 10, 10, 0);
    rect(b, 6, 8, 8, 7, 1);
    rect(b, 8, 9, 2, 4, 2);
    rect(b, 5, 3, 5, 6, 0); rect(b, 6, 4, 3, 5, 1);
    rect(b, 4, 2, 7, 2, 0); rect(b, 5, 2, 5, 1, 2);
    outline(b, 13, 9, 6, 4, 0);
    rect(b, 14, 10, 4, 2, 1); put(b, 17, 10, 3);
    rect(b, 9, 6, 2, 2, 2);
    put(b, f ? 11 : 12, 5, 3);
  });
  steamFrames[1] = framesOf(22, 24, 2, function (b, f) {
    pedestal(b, 22, 24, true);
    outline(b, 5, 7, 11, 11, 0);
    rect(b, 6, 8, 9, 9, 1);
    rect(b, 8, 10, 3, 4, 2);
    rect(b, 5, 2, 5, 7, 0); rect(b, 6, 3, 3, 6, 1);
    rect(b, 4, 1, 7, 2, 0); rect(b, 5, 1, 5, 1, 2);
    outline(b, 15, 9, 6, 4, 0);
    rect(b, 16, 10, 4, 2, 1); put(b, 19, 10, 3);
    rect(b, 10, 5, 2, 2, 2);
    outline(b, 12, 14, 3, 3, 0); put(b, 13, 15, f ? 3 : 2);
  });
  steamFrames[2] = framesOf(24, 26, 2, function (b, f) {
    pedestal(b, 24, 26, true);
    outline(b, 5, 7, 13, 12, 0);
    rect(b, 6, 8, 11, 10, 1);
    rect(b, 8, 10, 3, 5, 2);
    rect(b, 5, 1, 5, 9, 0); rect(b, 6, 2, 3, 7, 1);
    rect(b, 4, 0, 7, 2, 0); rect(b, 5, 0, 5, 1, 2);
    outline(b, 17, 8, 6, 5, 0);
    rect(b, 18, 9, 4, 3, 1); put(b, 21, 9, 3);
    rect(b, 11, 5, 2, 2, 2);
    outline(b, 14, 14, 3, 4, 0); rect(b, 15, 15, 1, 2, f ? 3 : 2);
  });

  var pendulumFrames = [];
  pendulumFrames[0] = framesOf(20, 22, 4, function (b, f) {
    pedestal(b, 20, 22, false);
    thick(b, 10, 0, 2, 15, 0, 3);
    thick(b, 10, 0, 18, 15, 0, 3);
    line(b, 8, 6, 10, 4, 2); line(b, 10, 4, 12, 6, 2);
    rect(b, 2, 14, 3, 2, 0); rect(b, 15, 14, 3, 2, 0);
    var a = (f - 1.5) * 0.42, px = 10 + Math.sin(a) * 7, py = 1 + Math.cos(a) * 10;
    disc(b, 10, 1, 1, 0); put(b, 10, 1, 3);
    line(b, 10, 1, px, py, 0);
    disc(b, px, py, 3, 0); disc(b, px, py, 2, f & 1 ? 3 : 2); put(b, px, py, 0);
  });
  pendulumFrames[1] = framesOf(22, 24, 4, function (b, f) {
    pedestal(b, 22, 24, true);
    thick(b, 11, 0, 2, 17, 0, 3);
    thick(b, 11, 0, 20, 17, 0, 3);
    line(b, 7, 7, 11, 4, 2); line(b, 11, 4, 15, 7, 2);
    rect(b, 2, 16, 4, 2, 0); rect(b, 16, 16, 4, 2, 0);
    var a = (f - 1.5) * 0.38, px = 11 + Math.sin(a) * 8, py = 1 + Math.cos(a) * 11;
    disc(b, 11, 1, 1, 0); put(b, 11, 1, 3);
    line(b, 11, 1, px, py, 0);
    disc(b, px, py, 4, 0); disc(b, px, py, 3, 2); disc(b, px, py, 1, 1); put(b, px - 1, py - 1, 3);
    line(b, 7, 5, 5, 10, 1); line(b, 5, 10, 6, 12, 0);
    disc(b, 6, 13, 2, 0); disc(b, 6, 13, 1, f & 1 ? 3 : 2);
  });
  pendulumFrames[2] = framesOf(24, 26, 4, function (b, f) {
    pedestal(b, 24, 26, true);
    thick(b, 12, 0, 2, 19, 0, 3);
    thick(b, 12, 0, 22, 19, 0, 3);
    line(b, 7, 7, 12, 4, 2); line(b, 12, 4, 17, 7, 2);
    rect(b, 2, 18, 4, 2, 0); rect(b, 18, 18, 4, 2, 0);
    var a = (f - 1.5) * 0.34, px = 12 + Math.sin(a) * 9, py = 1 + Math.cos(a) * 12;
    disc(b, 12, 1, 1, 0); put(b, 12, 1, 3);
    line(b, 12, 1, px, py, 0);
    disc(b, px, py, 4, 0); disc(b, px, py, 3, 2); disc(b, px, py, 1, 1); put(b, px - 1, py - 1, 3);
    line(b, 8, 5, 6, 11, 1); line(b, 6, 11, 7, 13, 0);
    disc(b, 7, 14, 2, 0); disc(b, 7, 14, 1, f & 1 ? 3 : 2);
    line(b, 16, 5, 18, 11, 1); line(b, 18, 11, 17, 13, 0);
    disc(b, 17, 14, 2, 0); disc(b, 17, 14, 1, f & 1 ? 2 : 3);
  });

  var boltFrames = [];
  boltFrames[0] = framesOf(20, 22, 2, function (b, f) {
    pedestal(b, 20, 22, false);
    outline(b, 8, 11, 4, 5, 0); rect(b, 9, 12, 2, 3, 1);
    thick(b, 1, 5, 5, 3, 0, 2); thick(b, 5, 3, 10, 5, 0, 2);
    thick(b, 10, 5, 14, 3, 0, 2); thick(b, 14, 3, 19, 5, 0, 2);
    line(b, 1, 5, 10, 9, 2); line(b, 19, 5, 10, 9, 2);
    rect(b, 1, 8, 18, 3, 0); rect(b, 2, 9, 16, 1, 1);
    rect(b, 7, 9, 10, 1, 2);
    line(b, 16, 7, 19, 9, 0); line(b, 19, 9, 16, 11, 0);
    line(b, 4, 7, 7, 9, 2); line(b, 4, 11, 7, 9, 2);
    if (f) put(b, 10, 7, 3);
  });
  boltFrames[1] = framesOf(22, 24, 2, function (b, f) {
    pedestal(b, 22, 24, true);
    outline(b, 9, 13, 4, 5, 0); rect(b, 10, 14, 2, 3, 1);
    thick(b, 1, 6, 6, 3, 0, 2); thick(b, 6, 3, 11, 6, 0, 2);
    thick(b, 11, 6, 16, 3, 0, 2); thick(b, 16, 3, 20, 6, 0, 2);
    line(b, 1, 6, 11, 10, 2); line(b, 20, 6, 11, 10, 2);
    rect(b, 1, 9, 20, 3, 0); rect(b, 2, 10, 18, 1, 1);
    rect(b, 7, 10, 11, 1, 2); rect(b, 3, 8, 6, 1, f ? 2 : 1);
    line(b, 18, 8, 21, 10, 0); line(b, 21, 10, 18, 12, 0);
    line(b, 4, 8, 7, 10, 2); line(b, 4, 12, 7, 10, 2);
  });
  boltFrames[2] = framesOf(24, 26, 2, function (b, f) {
    pedestal(b, 24, 26, true);
    outline(b, 10, 15, 4, 5, 0); rect(b, 11, 16, 2, 3, 1);
    thick(b, 1, 7, 6, 3, 0, 2); thick(b, 6, 3, 12, 7, 0, 2);
    thick(b, 12, 7, 18, 3, 0, 2); thick(b, 18, 3, 23, 7, 0, 2);
    line(b, 1, 7, 12, 11, 2); line(b, 23, 7, 12, 11, 2);
    rect(b, 1, 10, 22, 3, 0); rect(b, 2, 11, 20, 1, 1);
    rect(b, 6, 11, 15, 1, 2); rect(b, 3, 9, 7, 1, f ? 2 : 1);
    rect(b, 4, 13, 7, 1, f ? 1 : 2);
    line(b, 21, 9, 23, 11, 0); line(b, 23, 11, 21, 13, 0);
    line(b, 4, 9, 7, 11, 2); line(b, 4, 13, 7, 11, 2);
  });

  var towers = {
    gear: { name: "齿轮", levels: [lv(gearFrames[0], 10, 22), lv(gearFrames[1], 11, 24), lv(gearFrames[2], 12, 26)] },
    steam: { name: "蒸汽炮", levels: [lv(steamFrames[0], 10, 22), lv(steamFrames[1], 11, 24), lv(steamFrames[2], 12, 26)] },
    pendulum: { name: "钟摆", levels: [lv(pendulumFrames[0], 10, 22), lv(pendulumFrames[1], 11, 24), lv(pendulumFrames[2], 12, 26)] },
    bolt: { name: "弩箭", levels: [lv(boltFrames[0], 10, 22), lv(boltFrames[1], 11, 24), lv(boltFrames[2], 12, 26)] }
  };

  /* ------------------------------------------------------------------ enemies (hand grids) */
  var enemies = {
    soldier: {
      frames: [
        ["...0000.....",
          "..000000....",
          "..003300....",
          "..000000....",
          "...0000.....",
          "..000000....",
          ".00000000...",
          "0003003000..",
          "0000000000..",
          ".00000000...",
          "..0....0....",
          "..0....0....",
          ".00....00...",
          "............"],
        ["...0000.....",
          "..000000....",
          "..003300....",
          "..000000....",
          "...0000.....",
          "..000000....",
          ".00000000...",
          "0003003000..",
          "0000000000..",
          ".00000000...",
          "..0....0....",
          ".0......0...",
          ".0......0...",
          "............"],
        ["...0000.....",
          "..00000033..",
          "..00330033..",
          "..000000....",
          "...0000.....",
          "..000000....",
          ".00000000...",
          "0003003000..",
          "0000000000..",
          ".00000000...",
          "..0....0....",
          "..0....0....",
          ".00....00...",
          "............"]
      ],
      anchor: [6, 14]
    },
    spring: {
      frames: [
        ["...0000...",
          "..000000..",
          "..003300..",
          "..000000..",
          "...0000...",
          "..000000..",
          ".00000000.",
          "0.000000.0",
          ".0.0000.0.",
          "..0....0..",
          ".00....00.",
          ".........."],
        ["...0000...",
          "..000000..",
          "..003300..",
          "..000000..",
          "...0000...",
          "..000000..",
          ".00000000.",
          "0.000000.0",
          ".0.0000.0.",
          "..0....0..",
          ".00...00..",
          ".........."]
      ],
      anchor: [5, 12]
    },
    tin: {
      frames: [
        ["...000000.....",
          "..00000000....",
          "..00333300....",
          "..00000000....",
          "...000000.....",
          ".000000000000.",
          "00000000000000",
          "00222222222200",
          "00220000002200",
          "00220000002200",
          "00220000002200",
          "00222222222200",
          "00000000000000",
          ".000000000000.",
          "..0........0..",
          ".00........00."],
        ["...000000.....",
          "..00000000....",
          "..00333300....",
          "..00000000....",
          "...000000.....",
          ".000000000000.",
          "00000000000000",
          "00222222222200",
          "00220000002200",
          "00220000002200",
          "00220000002200",
          "00222222222200",
          "00000000000000",
          ".000000000000.",
          "..0........0..",
          "..00......00.."]
      ],
      anchor: [7, 16]
    },
    twin: {
      frames: [
        ["...00..00...",
          "..00000000..",
          "..00330330..",
          "..00000000..",
          "...00..00...",
          "..00000000..",
          ".0000000000.",
          "000000000000",
          "000003300000",
          "000000000000",
          ".0000000000.",
          "..0......0..",
          "..0......0..",
          ".00......00.",
          "............"],
        ["...00..00...",
          "..00000000..",
          "..00330330..",
          "..00000000..",
          "...00..00...",
          "..00000000..",
          ".0000000000.",
          "000000000000",
          "000003300000",
          "000000000000",
          ".0000000000.",
          "..0......0..",
          ".0........0.",
          ".0........0.",
          "............"]
      ],
      anchor: [6, 15]
    },
    twinling: {
      frames: [
        ["..0000..",
          ".000000.",
          ".003300.",
          ".000000.",
          "..0000..",
          ".000000.",
          "00000000",
          ".000000.",
          "..0..0..",
          ".0....0."],
        ["..0000..",
          ".000000.",
          ".003300.",
          ".000000.",
          "..0000..",
          ".000000.",
          "00000000",
          ".000000.",
          "..0..0..",
          "..0..0.."]
      ],
      anchor: [4, 10]
    },
    oiler: {
      frames: [
        ["...0000.....",
          "..000000....",
          "..003300....",
          "..000000....",
          "...0000.....",
          "..000000....",
          ".000000000..",
          "000000000.00",
          "000000000.30",
          "000000000.00",
          ".00000000.00",
          "..0....0....",
          "..0....0....",
          ".00....00...",
          "............"],
        ["...0000.....",
          "..000000....",
          "..003300....",
          "..000000....",
          "...0000.....",
          "..000000....",
          ".000000000..",
          "000000000.00",
          "000000000.30",
          "000000000.00",
          ".00000000.00",
          "..0....0....",
          ".0......0...",
          ".0......0...",
          "............"]
      ],
      anchor: [6, 15]
    },
    sparrow: {
      /* Side-on bird facing right; a paper wing stays legible where the ink body cannot. */
      frames: [
        [".....00.....", "....0330....", "...003330...", "...22000000.",
          "..0020000003", "000020003002", "..00000000..", "....0..0....",
          "............"],
        ["............", "............", "...00000000.", "...22000000.",
          "..0020000003", "000020003002", "..00000000..", "....0330....",
          "....0000...."]
      ],
      anchor: [6, 9]
    },
    gearling: {
      frames: [
        ["....00....", "...0000...", "..002200..", "...0000...", ".00000000.", "0003303000",
          "0000000000", ".00000000.", "..0....0..", ".00....00."],
        ["....00....", "...0000...", "..002200..", "...0000...", ".00000000.", "0003033000",
          "0000000000", ".00000000.", "..0....0..", "..00..00.."]
      ],
      anchor: [5, 10]
    },
    marshal: {
      frames: [
        [".......00.......", "......0000......", ".....033330.....", "......0000......",
          "....00000000....", "...0003300000...", "...0000000000...", "..000000000000..",
          "..000000000000..", "..000022000000..", "...0000000000...", "....00000000....",
          "....00000000....", "...00..00..00...", "..000..00..000..", "..00...00...00..",
          ".000...00...000.", "................"],
        [".......00.......", "......0000......", ".....033330.....", "......0000......",
          "....00000000....", "...0003300000...", "...0000000000...", "..000000000000..",
          "..000000000000..", "..000000220000..", "...0000000000...", "....00000000....",
          "....00000000....", "...00..00..00...", "..00...00...00..", ".000...00...000.",
          "..00...00...00..", "................"]
      ],
      anchor: [8, 18]
    },
    secondhand: {
      frames: [
        ["....00....", "...0330...", "..000000..", "...0000...", "...0330...", "..000000..",
          ".00000000.", "..000000..", "...0..0...", "..00..00..", ".00....00.", "....00....",
          "...0..0...", "..0....0.."],
        ["....00....", "...0330...", "..000000..", "...0000...", "...0330...", "..000000..",
          ".00000000.", "...0000...", "..0....0..", ".00....00.", "..0....0..", "...00.....",
          "..0..0....", ".0....0..."]
      ],
      anchor: [5, 14]
    }
  };

  function addEnemyReadability(entry) {
    entry.frames = entry.frames.map(function (rows) {
      var grid = rows.map(function (row) { return row.split(""); });
      var w = grid[0].length, top = -1, bottom = -1, left = w, right = -1;
      for (var y = 0; y < grid.length; y++) for (var x = 0; x < w; x++) {
        if (grid[y][x] !== "0") continue;
        if (top < 0) top = y;
        bottom = y;
      }
      if (top >= 0) {
        for (var tx = 0; tx < w; tx++) if (grid[top][tx] === "0") { left = Math.min(left, tx); right = Math.max(right, tx); }
        /* A tiny glint survives against the dark floor while the ink body reads on the road. */
        if (left > 0 && grid[top][left - 1] === ".") grid[top][left - 1] = "3";
        else if (right + 1 < w && grid[top][right + 1] === ".") grid[top][right + 1] = "3";

        var footLeft = w, footRight = -1;
        for (var bx = 0; bx < w; bx++) if (grid[bottom][bx] === "0") {
          footLeft = Math.min(footLeft, bx); footRight = Math.max(footRight, bx);
        }
        if (bottom + 1 < grid.length) {
          if (footLeft > 0 && grid[bottom + 1][footLeft - 1] === ".") grid[bottom + 1][footLeft - 1] = "1";
          if (footRight + 1 < w && grid[bottom + 1][footRight + 1] === ".") grid[bottom + 1][footRight + 1] = "1";
        } else {
          /* A dark foot edge reads as a ground shadow without changing the frame or anchor. */
          if (grid[bottom][footLeft] === "0") grid[bottom][footLeft] = "1";
          if (grid[bottom][footRight] === "0") grid[bottom][footRight] = "1";
        }
      }
      return grid.map(function (row) { return row.join(""); });
    });
  }
  Object.keys(enemies).forEach(function (kind) { addEnemyReadability(enemies[kind]); });

  /* bosses: large, built from the same raster kit so their frames stay exact */
  function boss1Frame(b, f) {
    var bob = f ? 1 : 0;
    /* the bell: a trapezoid with a round shoulder, a clapper and heavy feet */
    rect(b, 7, 9 + bob, 10, 7, 0);
    for (var y = 0; y < 10; y++) {
      var half = 4 + Math.round(y * 0.7);
      rect(b, 12 - half, 12 + bob + y, half * 2, 1, 0);
      if (y > 0) rect(b, 13 - half, 12 + bob + y, half * 2 - 2, 1, 2);
    }
    rect(b, 8, 10 + bob, 8, 1, 3);
    rect(b, 6, 22 + bob, 12, 1, 0);
    disc(b, 12, 24 + bob, 3, 0); disc(b, 12, 24 + bob, 2, 2); put(b, 12, 24 + bob, 1);
    rect(b, 9, 27 + bob, 2, 3, 0); rect(b, 13, 27 + bob, 2, 3, 0);
    rect(b, 8, 29 + bob, 4, 1, 0); rect(b, 12, 29 + bob, 4, 1, 0);
    /* rope and a tiny handle */
    line(b, 7, 15 + bob, 3, 18 + bob, 1);
    line(b, 17, 15 + bob, 21, 18 + bob, 1);
    put(b, 11, 8 + bob, 3); put(b, 12, 8 + bob, 3);
  }
  function boss2Frame(b, f) {
    var spin = f ? 0.4 : 0;
    /* a squat gear golem: a huge toothed wheel for a body, stubby legs, a slit visor */
    rect(b, 10, 24, 3, 7, 0); rect(b, 15, 24, 3, 7, 0);
    rect(b, 9, 30, 5, 2, 0); rect(b, 14, 30, 5, 2, 0);
    drawGear(b, 14, 14, 11, spin, false);
    rect(b, 9, 11, 10, 4, 0); rect(b, 10, 12, 8, 2, 3);
    put(b, 12, 12, 0); put(b, 15, 12, 0);
    rect(b, 8, 17, 12, 1, 1);
    line(b, 5, 8, 2, 4, 0); line(b, 23, 8, 26, 4, 0);
    put(b, 2, 3, 3); put(b, 26, 3, 3);
  }
  function boss3Frame(b, f) {
    var sway = f ? 1 : 0;
    /* the hour hand: a tall body, a clock face, one long arm and a counterweight */
    rect(b, 12, 4, 6, 6, 0); rect(b, 13, 5, 4, 4, 2);
    line(b, 15, 5, 15, 8, 0); line(b, 15, 7, 17, 7, 0);
    rect(b, 13, 10, 4, 13, 0); rect(b, 14, 11, 2, 11, 2);
    rect(b, 10, 12, 3, 8, 0); rect(b, 11, 12, 1, 7, 1);
    rect(b, 17, 12, 3, 8, 0); rect(b, 18, 12, 1, 7, 1);
    line(b, 15, 12, 15 + sway, 23, 3);
    disc(b, 15 + sway, 25 + (f ? 1 : 0), 4, 0); disc(b, 15 + sway, 25 + (f ? 1 : 0), 3, 2);
    put(b, 14 + sway, 24 + (f ? 1 : 0), 3);
    rect(b, 11, 29, 3, 3, 0); rect(b, 16, 29, 3, 3, 0);
    line(b, 15, 13, 4, 21, 0); disc(b, 4, 21, 3, 0); disc(b, 4, 21, 2, 1);
    put(b, 15, 2, 3); put(b, 14, 3, 1);
  }
  enemies.boss1 = { frames: framesOf(24, 32, 2, boss1Frame), anchor: [12, 32] };
  enemies.boss2 = { frames: framesOf(28, 32, 2, boss2Frame), anchor: [14, 32] };
  enemies.boss3 = { frames: framesOf(30, 32, 2, boss3Frame), anchor: [15, 32] };

  /* ------------------------------------------------------------------ effects */
  var fx = {
    spark: { frames: [
      [".0.0.", "0.0.0", ".030.", "0.0.0", ".0.0."],
      ["0...0", ".0.0.", "..3..", ".0.0.", "0...0"],
      [".....", ".0.0.", "..3..", ".0.0.", "....."]
    ], anchor: [2, 2] },
    smoke: { frames: [
      ["..000..", ".03330.", "0333330", "0333330", ".03330.", "..000.."],
      ["..000..", ".03330.", "0333330", "0322230", "0333330", ".00000."],
      ["..000..", "..030..", ".03330.", "0333330", "0322230", "..000.."]
    ], anchor: [3, 3] },
    coin: { frames: [
      ["..0000..", ".033330.", "03311330", "03100130", "03100130", "03311330", ".033330.", "..0000.."],
      ["..0000..", ".033330.", "03111330", "03000130", "03000130", "03111330", ".033330.", "..0000.."],
      ["..0000..", "..0330..", "..0110..", "..0110..", "..0110..", "..0110..", "..0330..", "..0000.."]
    ], anchor: [4, 4] },
    gear: { frames: [
      ["..0000..", ".033330.", "03300330", "03033030", "03033030", "03300330", ".033330.", "..0000.."],
      ["..0000..", ".033330.", "03033030", "03300330", "03300330", "03033030", ".033330.", "..0000.."]
    ], anchor: [4, 4] },
    ball: { frames: [
      ["..000..", ".01110.", "0112110", "0111210", "0112110", ".01110.", "..000.."],
      ["..000..", ".01110.", "0111210", "0112110", "0111210", ".01110.", "..000.."]
    ], anchor: [3, 3] },
    bolt: { frames: [
      ["....000", "...0330", "0003330", "...0330", "....000"],
      ["...0000", "..03330", "0003330", "..03330", "...0000"]
    ], anchor: [3, 2] },
    beam: { frames: [
      ["0000000000000", "0333333333330", "0000000000000"]
    ], anchor: [6, 1] },
    crack: { frames: [
      [".0...0.", "0.0.0.0", ".0.0.0.", "..030..", ".0.0.0.", "0.0.0.0", ".0...0."],
      ["0...0..", ".0.0.0.", "..0.0.0", "...3...", "..0.0.0", ".0.0.0.", "0...0.."]
    ], anchor: [3, 3] },
    muzzle: { frames: [
      ["..0..", ".030.", "00300", ".030.", "..0.."],
      ["0.0.0", ".030.", "03030", ".030.", "0.0.0"],
      ["..0..", "..0..", "00300", "..0..", "..0.."]
    ], anchor: [2, 2] }
  };

  /* ------------------------------------------------------------------ icons (8 x 8) */
  var icons = {
    gear: ["..0000..", ".033330.", "03300330", "03033030", "03033030", "03300330", ".033330.", "..0000.."],
    steam: ["..0000..", ".033330.", "03333330", "03322330", "03333330", "03333330", ".033330.", "..0000.."],
    pendulum: [".000000.", ".033330.", ".030030.", "..0330..", "..0330..", "...00...", "..0330..", "..0000.."],
    bolt: ["..0000..", ".033330.", "03300330", ".033330.", "..0330..", "..0330..", ".033330.", "..0000.."],
    clock: ["..0000..", ".033330.", "03033030", "03033030", ".033330.", "..0330..", "..0330..", "..0000.."],
    coin: ["..0000..", ".033330.", "03311330", "03100130", "03100130", "03311330", ".033330.", "..0000.."],
    star: ["...00...", "..0330..", "00333300", "03333330", ".033330.", ".033330.", "03300330", "000..000"],
    lock: [".000000.", ".033330.", ".030030.", "00000000", "03333330", "03300330", "03300330", "00000000"],
    wave: ["..0...0.", ".0...0..", "0...0...", ".0...0..", "..0...0.", "...0...0", "....0...", ".....0.."],
    skull: ["..0000..", ".033330.", "03033030", "03333330", ".033330.", "..0330..", "..0000..", "........"],
    speed: ["...000..", "..0330..", ".033330.", "03333330", ".033330.", "..0330..", "..0000..", "........"],
    pause: ["..0000..", "..0330..", "..0330..", "..0330..", "..0330..", "..0330..", "..0000..", "........"],
    upgrade: ["...00...", "..0330..", ".033330.", "03333330", "..0330..", "..0330..", "..0000..", "........"],
    sell: ["..0000..", ".033330.", "03300330", ".033330.", "..0330..", "..0330..", "..0000..", "........"],
    sound: ["..0.....", ".00.0...", "000..0..", "000...0.", "000..0..", ".00.0...", "..0.....", "........"]
  };

  /* ------------------------------------------------------------------ the great clock's face
     A 48 x 48 rim and dial with no ticks and no hands: ART.clock() draws those over it.
     The centre is (24,24); ticks live at radius 17-21, the hands inside radius 16. */
  var clockFace = (function () {
    var b = buf(48, 48);
    for (var y = 0; y < 48; y++) for (var x = 0; x < 48; x++) {
      var dx = x + 0.5 - 24, dy = y + 0.5 - 24, d = Math.sqrt(dx * dx + dy * dy);
      var c = 255;
      if (d <= 23) c = 0;
      if (d <= 22) c = 2;
      if (d <= 21) c = 3;
      if (d <= 16) c = 1;
      if (d <= 15) c = 3;
      if (d <= 2) c = 0;
      b.px[y * 48 + x] = c;
    }
    /* four brass bolts, away from the tick positions */
    var bolts = [[13, 13], [35, 13], [13, 35], [35, 35]];
    for (var i = 0; i < bolts.length; i++) {
      disc(b, bolts[i][0], bolts[i][1], 1, 1);
      put(b, bolts[i][0], bolts[i][1], 3);
    }
    /* a faint inner ring, decorative only */
    ring(b, 24, 24, 18, 2);
    return rowsOf(b);
  })();

  /* ------------------------------------------------------------------ the floor */
  var PLAN_PATH = [[0, 11, 11, 11], [11, 10, 11, 8], [10, 8, 1, 8], [1, 7, 1, 5],
    [2, 5, 11, 5], [11, 4, 11, 3], [10, 3, 6, 3]];
  var PLAN_SLOTS = [[8, 0], [10, 0], [4, 1], [8, 2], [10, 2], [12, 2], [5, 3], [0, 4], [2, 4], [7, 4],
    [9, 4], [12, 4], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [10, 6], [12, 6], [0, 8], [12, 8],
    [2, 9], [4, 9], [6, 9], [8, 9], [10, 9], [0, 10], [12, 10]];

  function pathCells(segs) {
    var cells = [], seen = {};
    segs.forEach(function (s) {
      var c = s[0], r = s[1], c1 = s[2], r1 = s[3];
      var dc = c1 === c ? 0 : (c1 > c ? 1 : -1);
      var dr = r1 === r ? 0 : (r1 > r ? 1 : -1);
      for (;;) {
        var k = c + "," + r;
        if (!seen[k]) { seen[k] = true; cells.push([c, r]); }
        if (c === c1 && r === r1) break;
        c += dc; r += dr;
      }
    });
    return cells;
  }

  function paintFloor(px, w, h, map) {
    var b = { w: w, h: h, px: px };
    var path = (map && map.path) || PLAN_PATH;
    var slots = (map && map.slots) || PLAN_SLOTS;
    var cells = pathCells(path), inside = {}, slot = {};
    cells.forEach(function (p) { inside[p[0] + "," + p[1]] = true; });
    slots.forEach(function (s) { slot[s[0] + "," + s[1]] = true; });

    /* Keep the field quiet so the road and towers own the contrast. */
    var variant = map && map.art || "floor";
    px.fill(variant === "gallery" ? 2 : 1);
    /* Broken mortar marks skip road and build cells, rather than forming a busy board grid. */
    for (var r = 0; r < h / 16; r++) for (var c = 0; c < w / 16; c++) {
      if (inside[c + "," + r] || slot[c + "," + r]) continue;
      var mx = c * 16, my = r * 16;
      if ((c * 5 + r * 3) % 7 === 0) rect(b, mx + 3, my + 1, 5, 1, 0);
      if ((c * 2 + r) % 13 === 0) rect(b, mx + 10, my + 15, 3, 1, 0);
      if (hash(c, r, 3) < 0.04) put(b, mx + 4 + Math.floor(hash(c, r, 4) * 8), my + 5 + Math.floor(hash(c, r, 5) * 7), 0);
      if (variant === "gallery" && (c * 5 + r * 7) % 17 === 0) {
        disc(b, mx + 8, my + 8, 4, 0); disc(b, mx + 8, my + 8, 2, 1); put(b, mx + 8, my + 8, 3);
      }
      if (variant === "escapement" && (c * 3 + r * 5) % 13 === 0) {
        rect(b, mx + 3, my + 7, 10, 2, 0); rect(b, mx + 5, my + 5, 2, 6, 2);
        rect(b, mx + 10, my + 5, 2, 6, 2);
      }
    }
    /* Occasional worn brass flecks, only in empty cells. */
    for (var r = 0; r < h / 16; r++) for (var c = 0; c < w / 16; c++) {
      if (inside[c + "," + r] || slot[c + "," + r]) continue;
      if (Math.floor(hash(c, r, 9) * 17) !== 0) continue;
      put(b, c * 16 + 5, r * 16 + 12, 2);
      put(b, c * 16 + 6, r * 16 + 12, 1);
    }

    /* the clock's train: a half-seen gear in the top-left corner */
    disc(b, 21, 18, 15, 0);
    disc(b, 21, 18, 14, 2);
    disc(b, 21, 18, 11, 1);
    for (var i = 0; i < 10; i++) {
      var a = i * Math.PI / 5;
      line(b, 21 + Math.cos(a) * 14, 18 + Math.sin(a) * 14, 21 + Math.cos(a) * 17, 18 + Math.sin(a) * 17, 0);
    }
    disc(b, 21, 18, 2, 0); put(b, 21, 18, 3);

    /* night windows at the top corners, away from the clock */
    [[1, 0], [11, 0]].forEach(function (wpos) {
      if (inside[wpos[0] + "," + wpos[1]] || slot[wpos[0] + "," + wpos[1]]) return;
      var x = wpos[0] * 16, y = wpos[1] * 16;
      rect(b, x + 3, y + 1, 10, 14, 0);
      rect(b, x + 4, y + 2, 8, 12, 3);
      rect(b, x + 5, y + 3, 6, 10, 0);
      for (var i2 = 0; i2 < 5; i2++) put(b, x + 6 + (i2 * 3) % 5, y + 5 + i2, 2);
      rect(b, x + 7, y + 2, 2, 12, 1);
      put(b, x + 13, y + 6, 3); put(b, x + 4, y + 10, 2);
    });

    /* pipes on the outer edges, under the slot rings */
    [0, w - 2].forEach(function (x) {
      rect(b, x, 0, 2, h, 0); rect(b, x, 0, 1, h, 1);
      for (var py = 8; py < h; py += 28) {
        rect(b, x, py, 2, 4, 0); put(b, x, py + 1, 2);
      }
    });

    /* the switchback road: paper, ink edge, a worn centre line, a shadow on the floor */
    cells.forEach(function (p) {
      var x = p[0] * 16, y = p[1] * 16;
      rect(b, x, y, 16, 16, 3);
    });
    cells.forEach(function (p) {
      var x = p[0] * 16, y = p[1] * 16, c = p[0], r = p[1];
      if (!inside[c + "," + (r - 1)]) {
        rect(b, x, y, 16, 1, 0); rect(b, x, y + 1, 16, 1, 2);
        dither(b, x, y - 2, 16, 2, 0, 1);
      }
      if (!inside[c + "," + (r + 1)]) {
        rect(b, x, y + 15, 16, 1, 0); rect(b, x, y + 14, 16, 1, 2);
        dither(b, x, y + 16, 16, 2, 0, 1);
      }
      if (!inside[(c - 1) + "," + r]) {
        rect(b, x, y, 1, 16, 0); rect(b, x + 1, y, 1, 16, 2);
        dither(b, x - 2, y, 2, 16, 0, 1);
      }
      if (!inside[(c + 1) + "," + r]) {
        rect(b, x + 15, y, 1, 16, 0); rect(b, x + 14, y, 1, 16, 2);
        dither(b, x + 16, y, 2, 16, 0, 1);
      }
      /* the centre dashes only run along the road, never across a turn */
      if (inside[c + "," + (r - 1)] || inside[c + "," + (r + 1)]) {
        rect(b, x + 7, y + 3, 2, 3, 2); rect(b, x + 7, y + 10, 2, 3, 2);
      }
      if (inside[(c - 1) + "," + r] || inside[(c + 1) + "," + r]) {
        rect(b, x + 3, y + 7, 3, 2, 2); rect(b, x + 10, y + 7, 3, 2, 2);
      }
    });

    /* brass build slots: a ring around the cell's lower centre, where a tower's foot sits */
    slots.forEach(function (s) {
      var cx = s[0] * 16 + 8, cy = s[1] * 16 + 11;
      disc(b, cx, cy, 6, 0);
      disc(b, cx, cy, 5, 2);
      disc(b, cx, cy, 3, 1);
      ring(b, cx, cy, 4, 2);
      put(b, cx - 5, cy, 2); put(b, cx + 5, cy, 2);
      put(b, cx, cy - 5, 2); put(b, cx, cy + 5, 2);
      put(b, cx, cy, 0);
    });

    /* corner pillars; the bottom-left cell is road, so no pillar there */
    [[0, 0], [w - 16, 0], [w - 16, h - 16]].forEach(function (p) {
      var c = Math.floor(p[0] / 16), r = Math.floor(p[1] / 16);
      if (inside[c + "," + r] || slot[c + "," + r]) return;
      var x = p[0], y = p[1];
      rect(b, x, y, 16, 16, 0);
      rect(b, x + 1, y + 1, 14, 14, 2);
      rect(b, x + 2, y + 2, 12, 12, 1);
      rect(b, x + 4, y + 4, 8, 8, 0);
      rect(b, x + 5, y + 5, 6, 6, 2);
      put(b, x + 2, y + 2, 3); put(b, x + 13, y + 2, 3);
      put(b, x + 2, y + 13, 3); put(b, x + 13, y + 13, 3);
      dither(b, x + 1, y + 14, 14, 2, 0, 2);
    });

    /* the clock recess: the 48 x 48 face is drawn live over this dark seat */
    rect(b, 79, 0, 50, 49, 1);
    rect(b, 80, 0, 48, 47, 1);
    dither(b, 79, 47, 50, 2, 0, 1);
  }

  /* ------------------------------------------------------------------ the title cover
     160 x 240 in lo-title's order: 0 paper, 1 mid, 2 dark, 3 ink. */
  var cover = (function () {
    var W = 160, H = 240, b = buf(W, H, 3);

    /* stars, sparse in the upper two thirds */
    for (var i = 0; i < 90; i++) {
      var sx = Math.floor(hash(i, 1, 4) * W);
      var sy = Math.floor(hash(i, 2, 5) * 150);
      var sr = hash(i, 3, 6);
      put(b, sx, sy, sr > 0.82 ? 0 : sr > 0.45 ? 1 : 2);
      if (sr > 0.94) { put(b, sx + 1, sy, 1); put(b, sx, sy + 1, 1); }
    }

    /* two slow background gears, dark brass against the ink night */
    function coverGear(cx, cy, r, teeth, phase) {
      disc(b, cx, cy, r, 2);
      disc(b, cx, cy, r - 2, 3);
      disc(b, cx, cy, Math.max(2, r - 6), 2);
      disc(b, cx, cy, 2, 3);
      for (var k = 0; k < teeth; k++) {
        var a = phase + k * Math.PI * 2 / teeth;
        line(b, cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1),
          cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3), 2);
      }
      for (k = 0; k < 6; k++) {
        var a2 = phase + k * Math.PI / 3;
        line(b, cx + Math.cos(a2) * 3, cy + Math.sin(a2) * 3,
          cx + Math.cos(a2) * (r - 5), cy + Math.sin(a2) * (r - 5), 2);
      }
    }
    coverGear(26, 48, 24, 12, 0.2);
    coverGear(140, 116, 28, 14, 0.6);
    coverGear(118, 38, 14, 9, 0.1);

    /* the tower: a dark mass with ink edges, windows lit paper */
    rect(b, 34, 118, 92, 122, 2);
    rect(b, 34, 118, 92, 2, 3);
    rect(b, 32, 114, 12, 8, 2); rect(b, 116, 114, 12, 8, 2);
    rect(b, 52, 104, 10, 18, 2); rect(b, 98, 104, 10, 18, 2);
    rect(b, 72, 96, 16, 26, 2);
    rect(b, 74, 94, 12, 4, 3);
    rect(b, 30, 196, 100, 3, 3);
    for (var wx = 0; wx < 3; wx++) {
      var x0 = 44 + wx * 28;
      rect(b, x0, 148, 8, 12, 3);
      rect(b, x0 + 1, 149, 6, 10, 0);
      rect(b, x0 + 3, 149, 2, 10, 1);
      rect(b, x0, 168, 8, 12, 3);
      rect(b, x0 + 1, 169, 6, 10, 1);
      rect(b, x0 + 3, 169, 2, 10, 0);
    }
    rect(b, 34, 198, 92, 42, 2);
    for (var by = 204; by < 240; by += 8) rect(b, 34, by, 92, 1, 3);
    rect(b, 34, 198, 92, 1, 3);

    /* the great clock: ink rim, paper dial, mid inner ring; no hands in the base */
    var CX = 80, CY = 84, R = 46;
    disc(b, CX, CY, R, 3);
    for (var t = 0; t < 12; t++) {
      var ta = t * Math.PI / 6;
      line(b, CX + Math.cos(ta) * (R - 1), CY + Math.sin(ta) * (R - 1),
        CX + Math.cos(ta) * (R + 4), CY + Math.sin(ta) * (R + 4), 3);
    }
    disc(b, CX, CY, R - 4, 1);
    disc(b, CX, CY, R - 6, 0);
    ring(b, CX, CY, R - 13, 1);
    ring(b, CX, CY, R - 14, 2);
    for (t = 0; t < 12; t++) {
      var t2 = t * Math.PI / 6 - Math.PI / 2, r0 = t % 3 ? R - 19 : R - 17, r1 = R - 14;
      line(b, CX + Math.cos(t2) * r0, CY + Math.sin(t2) * r0,
        CX + Math.cos(t2) * r1, CY + Math.sin(t2) * r1, 3);
    }
    disc(b, CX, CY, 2, 3);

    /* the keeper on the tower's top-left balcony, beside the clock, a lantern in hand */
    rect(b, 20, 116, 24, 2, 3);
    disc(b, 30, 101, 6, 3); disc(b, 30, 101, 4, 1); put(b, 31, 100, 0);
    rect(b, 25, 105, 11, 12, 3); rect(b, 26, 106, 9, 10, 1);
    rect(b, 27, 107, 7, 2, 0); rect(b, 28, 111, 2, 4, 3);
    rect(b, 25, 116, 4, 2, 3); rect(b, 32, 116, 4, 2, 3);
    line(b, 27, 109, 20, 113, 1);
    rect(b, 16, 109, 6, 7, 3);
    rect(b, 17, 110, 4, 4, 0);
    dither(b, 13, 106, 12, 13, 1, 1);
    rect(b, 17, 116, 3, 1, 0);

    var base = new Uint8Array(b.px);
    function paint(px, t) {
      px.set(base);
      var bb = { w: W, h: H, px: px };
      /* the long hand crawls; the short hand barely moves */
      var minA = -Math.PI / 2 + (t * 0.07) % (Math.PI * 2);
      var hourA = -Math.PI / 2 + 1.1 + Math.sin(t * 0.02) * 0.03;
      line(bb, CX, CY, CX + Math.cos(hourA) * 23, CY + Math.sin(hourA) * 23, 3);
      line(bb, CX + 1, CY, CX + 1 + Math.cos(hourA) * 22, CY + Math.sin(hourA) * 22, 3);
      line(bb, CX, CY, CX + Math.cos(minA) * 34, CY + Math.sin(minA) * 34, 3);
      line(bb, CX + 1, CY, CX + 1 + Math.cos(minA) * 33, CY + Math.sin(minA) * 33, 3);
      line(bb, CX, CY, CX - Math.cos(minA) * 7, CY - Math.sin(minA) * 7, 3);
      var secA = -Math.PI / 2 + (t * 1.1) % (Math.PI * 2);
      line(bb, CX, CY, CX + Math.cos(secA) * 37, CY + Math.sin(secA) * 37, 1);
      disc(bb, CX, CY, 2, 3); put(bb, CX, CY, 0);
      /* the lantern breathes */
      var glow = Math.sin(t * 3.1) > 0.2 ? 2 : 1;
      put(bb, 18, 111, glow); put(bb, 19, 111, 0); put(bb, 18, 112, 0);
      /* a gear tooth turns in the dark, top left */
      var ga = t * 0.4;
      for (var k = 0; k < 12; k++) {
        var a = ga + k * Math.PI / 6;
        put(bb, 26 + Math.cos(a) * 27, 48 + Math.sin(a) * 27, 2);
        put(bb, 26 + Math.cos(a) * 28, 48 + Math.sin(a) * 28, 2);
      }
      /* dust in the lantern light */
      for (k = 0; k < 3; k++) {
        var dy = 108 + Math.floor((t * 5 + k * 7) % 8);
        put(bb, 12 + Math.floor(hash(k, 7, 8) * 12), dy, 1);
      }
    }

    return { w: W, h: H, px: base, paint: paint, fps: 18 };
  })();

  /* The title card's picture: the owner's painting of the clocktower (keeper, wind-up soldiers on the
     stair, the four towers round the clock at 11:58), drawn in ChatGPT, cut to 160x160 and reduced to the
     four tones by taking the most common tone in each block. Stored as base64, four pixels a byte, low
     bits first, in lo-title's tone order (0 paper .. 3 ink). The full-screen cover above stays for ART.cover(). */
  var COVER_CARD_B64 =
      "/////////////////////////////////////////////////////9///6uq+v////+qqv//r+r///+r6v///6/6//+rqv////+/" +
      "qur///ff//+qqv7///+/qur//6vq////qqr9//+rqv//r6r6////v6qq///X3/+/qqr/////r6r+//+q/v//v/pv+v//v6r+/7+q" +
      "6v////+qqv7/1+//q6rq/////6qq//+/qv///6/+f+r///+q+v//q6r+////r6rq/+vf/6qq/v///6+q+v//q+r///+n///a////" +
      "q+r//6+q+v///7+qqv/X17+qqv7///+rqv7//6v6////l///V////6+q////qur/////qqr+19evqur///+/qur///+q/v///9X/" +
      "/1f///+vqv///6uq/v///6uq+tffq6r6////r6r+//+/qv/////1//9f////v6r+//+/qvr///+uqurX76qqvv///6qq////r6r/" +
      "//9/9cP/f/3///+q+v///6qq////uqqq69eqqr///7+q+v///6/q////f/X//3/9////q/r///+vqv7///qrquvXqvq///+vqv7/" +
      "//+r+v///7/1//9//f///6/q////v6r6///6r6rX16r+v///qqr/////qvr///+f/v//v/r///+vqv////+qqv//+r+q19eq/7//" +
      "v6r6v6r+/6r+////X/3//3/1////v6r+v6r6r6r+//r/qtfX6v+//6uq/r+q+v+q/v///1/9/w9/9f///7+q/q+q/r+q6v/6/6vX" +
      "1/v/v/+q6v//qvq/qv////9f/f/Pf/X/////qv6vqv7/q6r/+v+v1////7+vqvr//6r6r6r//////////////////6v6r6r//6+q" +
      "+vr////f/f+/q6r///+r+q/q/////1/9////1f////+r+q+q////qur7///1V73//6rq////q/qv6v////9f/f///9X/////r+qv" +
      "6v///6uq/v971Ve9/r+q+v///6v6r+r/////V/3////V/////6/qr+r///+vqvq/etVXveq/qv////+v+qv6/////1ddVVV11f//" +
      "//+v6q/6/////6r6q3rVV72qvur/////r/qr+v////9fTVVQwdX/////v+qv+v////+vvqp61Vf9qur/////////////////////" +
      "/////////////////////6uqf9VXvb+q/v////+/qqr6/////6uqqqqq6v////+/qqqq/////7+q+n7VV736q/7/////v6qq+v//" +
      "//+vqqqqqur/////v6qqqv////+/qq9+1Ve9qr++qqr//7+qqvr/////r6+qqurq/////7+qqvr//6mquvqrftVXvar6v6qq/+//" +
      "////////////////////////////6v+qqrqvqn7VV72qqr+qqv+rqqr//////////6qq/v////////+qqur/qqr6qup61f+/vqr+" +
      "////q6qq//////+vquqqqq6qqv//////qqrq////v6r++v9fvf6r/qrq/6+qqv////+vqqqqqqqrqqr6/////6qq6v+rqr/q/3rV" +
      "V73+v76qqv//////////qqqqqquqq6qqqv7/////////qqq++v961Ve9/v+vqqr/////////r6qqqqqrqquqqqrq/////////6uq" +
      "+v//etVXvf7/q6qq/7+u6v//v6qq+v///////6+qqvr//6/6/v+rqqr//3rVV73+/6qqqv//q/r//6uqqv//////////q6qq//+/" +
      "6v//q6qq//961Ve9/r+qqqr//6r+/7+qqv7//6uqqur//7+qqvr/v6r//6uqqvr/etVXvf6vqur//7+q//+vqvr//6uqqqqq+v//" +
      "r6rq//+r/v//q6rq/3rVV73+q6r6//+v6v//qqr//6uq9v//v2r2//+qqv//q/r//6+qqv961Ve9/qqq/v//r/r//6rq/7+q6v/z" +
      "D/xvWf7/q6r6/6/q//+/qqr+etX/v7+qqv/+/6v+/6+q+v+bqv8A8A8A/Jvq/7+q+v+/6v///6qq+vr/X/2rqvq/+v9r/v+rqv+/" +
      "qv0DAPAPAAC/af3/qqr//////+qvqup71Vf9qqr+u+r/p/7/qur/W+oPAADwDwAAwFv1/6uq/v/V/7/qv6qqf9VXvaqq/+///6v+" +
      "v6r6/2f+ADwA8A8AAAB/Vf+/qv7/1f+v+vqqqnrVV72q6v+/qv+r/q+q/n+VDwA8APAPAAAA8Jb9v6r6/9X/q/7qq6p61Ve9qvr/" +
      "v6r/q/+vqv9f+QMA/AAAAAAAAMBf+f+q6v/V/6r/6q+qetVXvar+//+v/6v/q+r/Wz0AAPwDAAAAAAAAvNX/q6r/1b/q/+q/qnrV" +
      "V72q//9/9f+r/6r6/2oPAAD8A8ADAAAAAPBV/6+q/9Wv+v/q/6p61Ve96v/XX/XXq/+q+n/lAwAA8APAAwAAAADAV/2/qv7vq/7/" +
      "6v+retVXvfr/1V/1Vau/qv5f9QAAAPAP8A8AAAAAAF/1v6r+1av//+r/r3rV/7/+/1VVVdX/v6r+Vz0AAADAD/A/AAAAAAB81f+q" +
      "+tXq///q/7/6/1e9//9XVVXVf7+q/1cNAAAAwA/wPwAAAAAAcGX/qvrV+v//6v//e9VX/X/9VVVVVV39qv9VAwAAAMA/8A8AAAAA" +
      "AMBV/6v61f///+r//3/VV/1fVVX1f1VV/ep/1QMAAAAAP/APAAAAAAAAV/2r+tX////q//9+1Vf9f1XV3/9fVf/qf9UAAAAAAD/w" +
      "DwAAAAAAAF/1///V////6v//etVX/f9V9dX/9VX/+l81AAAAAAD/8A8AAAAAAABc9a/6/////+r//3rVV/3/Vf9V/9VXfftfPQAA" +
      "AAAA/PAPAAAAAAAAfNWv+tX////q//961Vf9fVX/Vf/1X1X9Xw0AAAAAAPzzDwAAAAAAAPDXr/rVqqrq6v//etVX/VXV/1d99X9V" +
      "/VcPAAAAAADw8w8AAAAAAAD/77/61f///+r//3rVX31V9f9fffX/Vf1XAwAAAAAA8PMPAAAAAADAV/W/+tX////q//961V/9VfX/" +
      "X/3//1X/WgMAAAAAAPD/DwAAAAAAcPXl//7V/////v//etVX/Vf9//9X8atX/+oAAMA/AADA/w8AAAAAAPBf77/61f///8/8/3rV" +
      "V/1XXf//VdCrX/3lAADw8AAAwP8PAAAAAADA83+/+tX////P/f961Vf9V11Vf9UP51/V9wAAPAADAMD/DwAAAADwwDBzvfr///8P" +
      "fP//etVXfVVVVV01fP1f1TcAAAwADAAA/w8AAAAAfM8AXL361f//8P/P/3rVV31VVVVdDVP9f9U7qvIPAAwAAP8/AAAAABz7w3+9" +
      "+tX/D/9XP/x61Vd9Vf1fXV3f/X/9OqoOAAAMAABP8QAAAAD8q8/+v/rV//D/Bv/zetVX/Vf//199cW1/vSqqDgAAPADAw8MDAAAA" +
      "/K//ar/6/c///wb/z3rVX/1X//9f9X9ddf0qqg4AAMAAwPPfAwAAAOvzz269+s3///8N/z971f//V/3/f9VfXXXVKwAMAADAAMDz" +
      "zwMAAAD/A8P2vfrtAvz/Df///P9ffVX9//VVVf91VSsALAAAAADAw88DAAAAAwPO9cP6/aoK8P///3PVV31V9V/VV9X/f1UrAI8A" +
      "AAAAAE/xAAAAAAPDwvXz+vv+q2oD/P/P1Vf9XfVX9f///V/9JwBDAADAAAD8/wAAAAADw/7Vv/rV3/+/8ywA/9dX/X/VVf3ff/pf" +
      "/aXwAAAAMAAA8A8AAAAA/8P+97361X///wOsqurcV/1/1VX/X/3VX/2mPw8ApDoAAMADAAAAAAAA/3+9+tX/9f8N///r3lf9V1XX" +
      "/1f9VVf99Q88ALAOAADAAwAAwP/////////V/1/f3f//+ddX/VdV/f9X/edV9T9w/ADwAwAAwAMAAMBVVVVV+f//////9f//X3/V" +
      "V/1fX/X/V/33Vf0A1P0ANAAAAMADAADAVVVVVamqqqr+/z/M//B/1V///1/V/1f9f/UPQNX3IA4AAADAAwAAwFVVVVWlqqqq/v8/" +
      "f9P/+vVfvf9/Vf1X/df/AFTV9+ADAAAAwAMAAMD/////////////PHv//3rVV73+f1VV/1+/PwBV9es/AAAAAMADAAAA/Kv+////" +
      "/////3x///961Ve9+l9VVVXV/+tTVf/7AAAAAADAAwAAAMCv+vX3q/6q/s/11ff/etVX/ep/9VVVtV+vV9X/PwAAAAAAwAMAAAAA" +
      "vOr396r/qv7/9f///3rVV72r//9XVfVXtF/9/ycAAAAAAMADAAAAAPCq/7/q/6r+9f/1f/961Vd9rf7/V//t9dfe/39VAAAAAADA" +
      "AwAAAADAq/6f+v+q/vdv1Xf9etVXfbX6/1f//f3X/v//VQ8AAAAAAAAAAAAAYK/6q/7/6//////3/3rVV/3V6v////t93/9f/1c9" +
      "AAAAAAAAAAAAAFy96mr//1dVVVVV1f9/1f//Vqv////7Xd3+9/Ff9QAAAACADgD8AwBX9ar/X1VVVVVVVVVV9f9X/Vqt/v///33f" +
      "/v3zf1UDAAAAoAoArA7wVfX7f1XV////////X3XVV/21tfr////97/9d3/9VPQAAAKAKAPsPfFX/X2X9/2//57/5b/9/1Vf99dXq" +
      "///VVdX5Xc//V9UDAACgCgD4z1fV/1f1/9Vf/dV/9V//etVX/fVXq/9/9VXV6vXX/X9VPwAAoAr8+3xV/f//v/nVX/3Vf/Vf/3XV" +
      "V/31X6//f//////39ff/VfUDAIAKDP9fVf//V1X11V/91X/1X/911Vf9//9fVVVVVVVV///f/39V9Q8AAAz8XP3/v1dV9dVf/dV/" +
      "9V//ddVXfVVVVVVVVVVVVVVV////VVX9///P/H///69XVfXrr//rv/qv/3XVV31VVVVVVdVf/19VVdX//39VWVVVDT/x//+rV/3/" +
      "VVVVVVVVVVV91V/9///////////9//9V9f//X1VVVfVXzf+/qv8DQFVVVVVVVVVVdfVffVVVVVdVVVV1VbXq/1X/////////Asz/" +
      "r/oDAPD////////////1V31VVVVXVVVVdVW1qvpf//////z//w7//6s+APy/qqqqqqqqqqp61Vd9VVVVV1VVVXVVtaqq+v///88/" +
      "//8D/APwA/C/qqqqqqqqqqqqetVXfVVVVVdVVVV1VbWqqqr////PP////7+q+gD8uqqqqqqqqqqqqnrVV31VVVVXVVVVdVW1qqqq" +
      "////z+////+/qj+Av7qqqqqqqqqqqqp61Vd9VVVVV1VVVfVW/b+qqv//z8/v/z8/D9QP6q+6qqr///////+/etVX/f////////9/" +
      "VfX//6r//wPPD/+/76/6APi+uv7//////////3/V//////////+/elX1//+v//8z/8//A7+qOgC+rvr///+qfv2v/v+66le9/f//" +
      "////qvr/////////A/DPf6qqqj4Af72/qv6/qn/9r/r/etVXff2/6v///6rqVfn//////zM//A+gAKAP6H/9v6r+r+p//b/q/3rV" +
      "V339r/r///+q6lX1//////8DXwWrqqqqA/B1/X9V/a/6X/3/qv911Vd9/av+//////9X////APz//181r6qq6gPwdf9/Vf2q/k/9" +
      "/6v+ddVXff2q/////6rqVfX/P//z//8O9AwAAMAAfPX/f1W9qv8P//+v+nXVV3296v////+q6lX1/z//8////v6sqqrqAHz1/39V" +
      "rer/D///v+p11Vf9r+r//+r/qupV9f8///P//w9wr6qq+gB//f///6/6/w////+qddVXfa36//+q/6rqVfX/P//z//8PcAsAAPCq" +
      "X/3/f1Wr/v8P////q3XV/3+t/v//qv6q6lX1/78D8v+v/v+qqqo+AFf//35Vqf//w////6/1/199rf///6/6qupV9QM///D/r/7/" +
      "qqqqDsDX/6/6/+v//8P/////f9VXfe3///+/6qvq///z/P//PwA8/AAAAAzA1/+n+lX7///D////f3XVV339/////+qr+lX188D/" +
      "/K+qvv6qqqoOwNf/Vn9V////w////3911Vd9/f/////rqupV9QPo//+vqr+qqqqqDuD//9p/Vf////P///9/ddVX/f///////6vq" +
      "VfXz/ADDAAA/AAAAAA/A13/pf1X////z/////3/VV339//////+r6lX1M3xVw6qqqqqqquoD4Nd/9X9V////8P////911Vd9/f//" +
      "/wMAvOpV9Q97VQurqqqqqqrqA+DXf/1/Vf////D/////ddVXff3////z/7PqVfX/e1U/qKqqqqqq+gDo/3/9f1X////8/////3XV" +
      "X339////+/+z6lX1/zsAD6+qqqqqmr+q+td//f9V/////P////911f9//f////v/8/////////urqqqqquoDgP7X////////P/z/" +
      "////9f9Xff3////7/7Hqqvr/DwDrq6qqqqo/AKjv13/9/1X//z/8/////3rVV339////+/+x6qr6/w8ADwAAAADADwDq6+tf/f9V" +
      "//8//P////911Vd9/f8P/Pv/seqq+j/+/6+qqqqq+QCg+v/XX/3/Vf//D///////ddVXff3/A/ADALDqqvqv/fejqqqqqr+qqv/X" +
      "91/9/1X//wP1/////3XVV339//Dw///P6ur/r/73n6qqquoDgOr71f9f/f9V////1/////911Vd9/f/w8P8//+r6AwDw8wMAAAA8" +
      "AKD++uvvX/3rVf8DQP3/////ddVXff3/AwD8P6Dqfqqq+v+rqqqqDwCo////6n/96lX/gFXV/////3XV/3/9/wMA/D+g6r+qqvqv" +
      "qqqq6gMA6v/2uup/vfr/P5RVVf/////6/199/f/w8P//v+q/qqr6r6qqqvoAgPr++q/qX636VQ8FVFX9////ddVXff3/8PALQM//" +
      "v6qq+q+qqqr+qqq+/vqr6l+t/lVPAVRV9f///3XVV339/wOw/lsDAwAAAAAAAAAAPACof/3/qupfrf9VQwBUVff///911Vd9/f8D" +
      "vKpaCqiqqqqqqqqqqg8A6H/9var6X+3/VUMAVVX3////ddVXff3//7+qWgtsqqqqqqqqqqoPAPp//a+q7l/9/1VTQFVV9////3XV" +
      "V339//+/qlovfqqqqqqqqqrqAwD6fv2rqutf/f9VU0FVVff///911Vd9/f//vwJUr7Cqqqqqqqqq6gMA+v//qurqv/5/VVdVVdX3" +
      "////etVXff3//z8AQD8wAAAAAAAAAMCqqr6+rqp+1X/9//9fVVXV9////3XVX339/wO8qio/vACqqqoqAIDyAAC+vquqf9Vf/f9V" +
      "X1VV9ff///911V99/f+XvgLg37+qqqqqqqqq+gAA//+q6n/VX/1/VV9VVf39////ddVXff3/Vz0AAO+/qqqqqqqqqvoAAL++qvp/" +
      "1X/9/1V/XdV//f///3XVV339/1cNAABev6qqqqqqqqo6AAC/r6r+f9X///9V//X/X/////911Vf9//+nL/8PXq+qqqqqqqqqOgAA" +
      "/6uq/3/Vl/X/Vf9X/9X////XddVX/QAAAPz//z8AAAAAAAAAADwAAP+q6v9/1f//f1X//1X/////1XrVVz0AAAD8//8zAAAAAAAA" +
      "AAA8AAC/qvr///////9V////////X/V51Vf9VZWq+n/9g6qqqqqqqqrqPwAArKr+/1/VX/X/Vf///////1X9ddVXfVVVqjVw/bOq" +
      "qqqqqqqq6r8AAKyq/79e1V/1/////////3/V/3XVX31VVarKc/2wqqqqqqqqquq/AACwqv+/XtX///9W//////9f9f911f9/VVWl" +
      "+n/9f6qqqqqqqqrqvwAAsOr/v17VX/3/Vv//////Vf/f9f9X/aqqqv5f/f+qqqqqqqqq6r8CAMD6/79e1V9d/Wr/////f9X/13/V" +
      "Vz0AAADwD/w/AAAAAAAAAAC/AgDA+v+/XtVfXdWr/////1f9r95/1Vf9AAAA/A8AAAAAAAAAAAAAvAoAwP//v17VX31V/f////9V" +
      "/6tefdVX/auqqv7/q6qqqqqqqqqqqr4KAAD//6/+/1/9V9X///9f9f+qV3XVV/2rqqr6/6uqqqqqqqqqqqr+qqqq/v+vXtVf/X9V" +
      "/f//V/2v6ld11Vf9l6qq+v+rqqqqqqqqqqqq/ioAAPD/r17VX73+V9X//1X/r/5XddVX/ZeWqur/q6qqqqqqqqqqqv6rAADA/69e" +
      "1V+9+n9V9V/2/6X/33/VV/3////7/6uq+v//v///v/r/qwIAAP+vrtVfvfr/V1V//q/V/9991Vf9AwAAAAAAAAAAAAAAAAAA/K8K" +
      "AAD/r27VX736739V9f+r/f/XddVf/QAAAAAAAAAAAAAAAAAAAPC/CgAA/K9e9V+9+q//V1X/mf//33XV////////////////////" +
      "/////////////////////////////////w==";

  /* plain base64 so the pack needs no atob (the art test runs it in a bare vm) */
  function unbase64(str) {
    var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    var out = [], acc = 0, bits = 0;
    for (var i = 0; i < str.length; i++) {
      var v = abc.indexOf(str.charAt(i));
      if (v < 0) continue; /* "=" padding */
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); }
    }
    return out;
  }

  var coverCard = (function () {
    var W = 160, H = 160, bytes = unbase64(COVER_CARD_B64), px = new Uint8Array(W * H);
    for (var i = 0; i < W * H; i++) px[i] = (bytes[i >> 2] >> ((i & 3) * 2)) & 3;
    return { w: W, h: H, px: px, fps: 1 };
  })();

  /* ------------------------------------------------------------------ the stage around the world
     On a tall phone the world sits in a band of tower stone and night. The UI draws its own simple
     version if this is absent; this keeps every visible pixel in the pack. */
  function paintBands(s, st) {
    var w = st.w, h = st.h, worldR = st.x + st.worldW, worldB = st.y + st.worldH, x, y, i;
    s.clear(s.INK);
    /* stone courses: the same brass-and-ink family as the floor, never paper */
    for (y = 0; y < h; y += 16) s.rect(0, y, w, 1, s.DARK);
    for (x = 0; x < w; x += 32) {
      var off = ((x / 32) & 1) ? 0 : 8;
      for (y = off; y < h; y += 16) s.rect(x, y, 1, 15, s.DARK);
    }
    for (x = 5; x < w; x += 14) for (y = 5; y < h; y += 24) {
      s.pixel(x, y, s.MID);
      s.pixel(x, y + 1, s.INK);
    }
    /* the top band is the night above the clock: stars, and a dark crown */
    if (st.y > 0) {
      s.rect(0, 0, w, st.y, s.INK);
      for (i = 0; i < Math.floor(w * st.y / 420); i++) {
        var sx = (i * 73 + 11) % w, sy = (i * 37 + 5) % Math.max(1, st.y - 2);
        s.pixel(sx, sy, i % 5 ? s.DARK : s.MID);
        if (i % 11 === 0) s.pixel(sx + 1, sy, s.MID);
      }
      s.rect(0, st.y - 3, w, 1, s.DARK);
      s.rect(0, st.y - 2, w, 1, s.MID);
      s.rect(0, st.y - 1, w, 1, s.INK);
    }
    /* the floor below the world: joists and rivets */
    if (h > worldB) {
      s.rect(0, worldB, w, h - worldB, s.INK);
      s.rect(0, worldB, w, 1, s.DARK);
      for (x = 6; x < w; x += 18) {
        s.rect(x, worldB + 4, 3, 2, s.DARK);
        s.pixel(x + 1, worldB + 4, s.MID);
      }
      s.rect(0, worldB + 9, w, 1, s.DARK);
    }
    /* brass pipes down the sides, with a joint every few stones */
    if (st.x > 0) {
      s.rect(0, 0, st.x, h, s.INK);
      s.rect(st.x - 2, 0, 2, h, s.DARK);
      for (y = 10; y < h; y += 26) { s.rect(0, y, 3, 6, s.DARK); s.pixel(1, y + 1, s.MID); }
    }
    if (w > worldR) {
      s.rect(worldR, 0, w - worldR, h, s.INK);
      s.rect(worldR, 0, 2, h, s.DARK);
      for (y = 10; y < h; y += 26) { s.rect(w - 3, y, 3, 6, s.DARK); s.pixel(w - 2, y + 1, s.MID); }
    }
  }

  /* ------------------------------------------------------------------ range / pulse rings
     The UI's range circle, pendulum pulse and boss telegraph all use this: a one-pixel dotted
     ring in the pack's own tones, so no ring geometry is hard-coded in the renderer. */
  function paintRing(g, cx, cy, r, tone) {
    if (!(r > 0)) return;
    var steps = Math.max(24, Math.round(r * 6.2832));
    for (var i = 0; i < steps; i++) {
      var a = i * Math.PI * 2 / steps;
      var x = Math.round(cx + Math.cos(a) * r);
      var y = Math.round(cy + Math.sin(a) * r);
      /* every other pixel: the checkerboard read of the old dithered ring, still 1 px */
      if (((x + y) & 1) === 0) g.pixel(x, y, tone);
    }
  }

  return {
    version: 1,
    towers: towers,
    enemies: enemies,
    fx: fx,
    icons: icons,
    clockFace: clockFace,
    floor: { floor: paintFloor, gallery: paintFloor, escapement: paintFloor },
    cover: cover,
    coverCard: coverCard,
    bands: paintBands,
    ring: paintRing
  };
})();
