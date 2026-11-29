/* 五十音图 / Kana: the lesson screens' pixel parts. MIT License.
   A small kit for learning apps on the handheld: one canvas, the four tones, the lopix12 letters, and the parts a
   lesson is made of (a progress row, prompt cards, choice buttons, word tiles, a matching board, the answer bar,
   the finish card and the path). Nothing here knows about kana: the app hands in text and gets back where each
   part was drawn ("targets"), so taps and the d-pad cursor reach the same things.

   The screen is drawn in LCD pixels, each an exact block of device pixels (never stretched by a fraction), at
   the biggest whole size that keeps at least MIN_W x MIN_H LCD pixels: 165 x 179 on a 331 x 359 stage at 3x.
   Everything is written with putImageData (sdk/UI.md: Safari swaps red and blue on the drawImage path).
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var LearnUI = (function () {
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;
  var RGB = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  var MIN_W = 160, MIN_H = 176;
  var LONG = "ー";
  var GLYPHS = {};

  /* ---- letters: lopix12 is "width:base64" per character, 13 rows of bits, row by row ---- */
  function glyph(font, ch) {
    if (GLYPHS[ch]) return GLYPHS[ch];
    var g = null;
    if (ch === LONG) {
      /* the long vowel mark is not in lopix12: one stroke across the middle of a full-width cell */
      g = { w: 12, h: 13, bits: [] };
      for (var i = 0; i < 12 * 13; i++) g.bits.push(Math.floor(i / 12) === 6 && i % 12 >= 1 && i % 12 <= 10 ? 1 : 0);
    } else if (font && font.glyphs && font.glyphs[ch]) {
      var parts = font.glyphs[ch].split(":"), w = parseInt(parts[0], 10), h = font.cell || 13;
      var raw = atob(parts[1]), bits = [];
      for (var b = 0; b < w * h; b++) bits.push((raw.charCodeAt(b >> 3) >> (7 - (b & 7))) & 1);
      g = { w: w, h: h, bits: bits };
    } else g = { w: 6, h: 13, bits: null };
    GLYPHS[ch] = g;
    return g;
  }

  function create(canvas, opts) {
    var o = opts || {}, font = o.font || null;
    var ctx = canvas.getContext("2d");
    var S = { W: 0, H: 0, u: 1, devW: 0, devH: 0, cssW: 0, cssH: 0, buf: null, img: null, px: null };
    var COLORS = RGB.map(function (c) { return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; });

    /* size the canvas to its box; true when the LCD grid changed and everything must be drawn again */
    function fit() {
      var box = (canvas.parentNode || canvas).getBoundingClientRect();
      var dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
      var devW = Math.max(1, Math.round(box.width * dpr)), devH = Math.max(1, Math.round(box.height * dpr));
      if (devW === S.devW && devH === S.devH) return false;
      var u = Math.max(1, Math.floor(Math.min(devW / MIN_W, devH / MIN_H)));
      S.u = u; S.devW = devW; S.devH = devH; S.cssW = box.width; S.cssH = box.height;
      S.W = Math.floor(devW / u); S.H = Math.floor(devH / u);
      canvas.width = devW; canvas.height = devH;
      /* the CSS size is the box's own, unrounded: a rounded width leaves a line of the page showing */
      canvas.style.width = box.width + "px"; canvas.style.height = box.height + "px";
      S.buf = new Uint8Array(S.W * S.H);
      S.img = ctx.createImageData(devW, devH);
      S.px = new Uint32Array(S.img.data.buffer);
      return true;
    }

    /* the LCD pixels out to the device pixels; the last column and row take up the few device pixels left over */
    function present() {
      if (!S.img) return;
      var W = S.W, u = S.u, row = new Uint32Array(S.devW), y, x, ly;
      for (ly = 0; ly < S.H; ly++) {
        for (x = 0; x < S.devW; x++) row[x] = COLORS[S.buf[ly * W + Math.min(W - 1, Math.floor(x / u))]];
        var y0 = ly * u, y1 = ly === S.H - 1 ? S.devH : y0 + u;
        for (y = y0; y < y1; y++) S.px.set(row, y * S.devW);
      }
      ctx.putImageData(S.img, 0, 0);
    }

    /* a pointer event to LCD pixels */
    function point(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (S.devW / r.width) / S.u, y: (e.clientY - r.top) * (S.devH / r.height) / S.u };
    }

    function clear(t) { S.buf.fill(t === undefined ? PAPER : t); }
    function rect(x, y, w, h, t) {
      var x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
      var x1 = Math.min(S.W, Math.floor(x + w)), y1 = Math.min(S.H, Math.floor(y + h));
      for (var j = y0; j < y1; j++) S.buf.fill(t, j * S.W + x0, j * S.W + Math.max(x0, x1));
    }
    function frame(x, y, w, h, t, th) {
      var k = th || 1;
      rect(x, y, w, k, t); rect(x, y + h - k, w, k, t); rect(x, y, k, h, t); rect(x + w - k, y, k, h, t);
    }
    /* every other pixel: the LCD's grey without a fifth tone */
    function dither(x, y, w, h, t) {
      for (var j = Math.max(0, y); j < Math.min(S.H, y + h); j++)
        for (var i = Math.max(0, x); i < Math.min(S.W, x + w); i++) if (((i + j) & 1) === 0) S.buf[j * S.W + i] = t;
    }
    function dot(x, y, t) { if (x >= 0 && y >= 0 && x < S.W && y < S.H) S.buf[y * S.W + x] = t; }

    function measure(str, s) {
      var k = s || 1, w = 0, chars = Array.from(String(str));
      chars.forEach(function (ch) { w += (glyph(font, ch).w + 1) * k; });
      return chars.length ? w - k : 0;
    }
    function text(str, x, y, t, s) {
      var k = s || 1, cx = Math.round(x);
      Array.from(String(str)).forEach(function (ch) {
        var g = glyph(font, ch);
        if (g.bits) for (var r = 0; r < g.h; r++) for (var q = 0; q < g.w; q++) if (g.bits[r * g.w + q]) rect(cx + q * k, y + r * k, k, k, t);
        cx += (g.w + 1) * k;
      });
      return cx;
    }
    function center(str, x, w, y, t, s) { text(str, x + Math.floor((w - measure(str, s)) / 2), y, t, s); }
    /* the biggest whole scale (up to max) at which str fits in w */
    function scaleFor(str, w, max) {
      for (var k = max; k > 1; k--) if (measure(str, k) <= w) return k;
      return 1;
    }
    /* the first part of str that fits in w, with "…" when it was cut */
    function clip(str, w, s) {
      if (measure(str, s) <= w) return str;
      var chars = Array.from(String(str));
      while (chars.length && measure(chars.join("") + "…", s) > w) chars.pop();
      return chars.join("") + "…";
    }

    /* ---- parts ---- */

    /* the cursor: four ink corners just outside a part, like a viewfinder's */
    function corners(r, t) {
      var x0 = r.x - 3, y0 = r.y - 3, x1 = r.x + r.w + 2, y1 = r.y + r.h + 2, n = 4, c = t === undefined ? INK : t;
      rect(x0, y0, n, 1, c); rect(x0, y0, 1, n, c);
      rect(x1 - n + 1, y0, n, 1, c); rect(x1, y0, 1, n, c);
      rect(x0, y1, n, 1, c); rect(x0, y1 - n + 1, 1, n, c);
      rect(x1 - n + 1, y1, n, 1, c); rect(x1, y1 - n + 1, 1, n, c);
    }

    /* a pressable key: an ink outline and a 2-pixel ink edge under the face, like the handheld's own rubber keys.
       st: { focus, primary (ink face), off (dithered, cannot be pressed), down (sunk), right (ink), wrong (struck
       out), scale } */
    function button(r, label, st) {
      var s = st || {}, k = s.scale || 1;
      if (s.off) {
        frame(r.x, r.y, r.w, r.h - 2, MID);
        dither(r.x + 1, r.y + 1, r.w - 2, r.h - 4, MID);
        if (label) center(label, r.x, r.w, r.y + Math.floor((r.h - 2 - 13 * k) / 2), MID, k);
        if (s.focus) corners(r, DARK);
        return;
      }
      var sunk = s.down ? 2 : 0, inkFace = s.primary || s.right;
      var fy = r.y + sunk, fh = r.h - 2;
      rect(r.x, fy, r.w, fh + (sunk ? 0 : 2), INK);
      if (!inkFace) rect(r.x + 1, fy + 1, r.w - 2, fh - 2, s.wrong ? MID : PAPER);
      var ty = fy + Math.floor((fh - 13 * k) / 2) + 1;
      if (label) center(label, r.x, r.w, ty, inkFace ? PAPER : INK, k);
      if (s.wrong) rect(r.x + 3, fy + Math.floor(fh / 2), r.w - 6, 1, INK);
      if (s.focus) corners(r);
    }

    /* the lesson's progress: one cell per exercise, ink when done */
    function pips(r, total, done) {
      var n = Math.max(1, total), gap = 1, w = Math.floor((r.w - gap * (n - 1)) / n);
      if (w < 3) {
        /* too many to count: one bar */
        frame(r.x, r.y, r.w, r.h, INK);
        rect(r.x + 1, r.y + 1, Math.round((r.w - 2) * Math.min(done, n) / n), r.h - 2, INK);
        return;
      }
      var x = r.x + Math.floor((r.w - (w * n + gap * (n - 1))) / 2);
      for (var i = 0; i < n; i++) {
        if (i < done) rect(x, r.y, w, r.h, INK);
        else { frame(x, r.y, w, r.h, DARK); }
        x += w + gap;
      }
    }

    /* a card: a 2-pixel ink border round paper */
    function card(r, t) {
      rect(r.x, r.y, r.w, r.h, t === undefined ? PAPER : t);
      frame(r.x, r.y, r.w, r.h, INK, 2);
    }

    /* small marks, drawn rather than typed: the quit cross and the speaker */
    function icon(name, x, y, t) {
      var c = t === undefined ? INK : t, i;
      if (name === "x") for (i = 0; i < 9; i++) { dot(x + i, y + i, c); dot(x + i + 1, y + i, c); dot(x + 8 - i, y + i, c); dot(x + 9 - i, y + i, c); }
      if (name === "speaker") {
        rect(x, y + 3, 3, 5, c); rect(x + 3, y + 2, 1, 7, c); rect(x + 4, y + 1, 1, 9, c); rect(x + 5, y, 1, 11, c);
        rect(x + 8, y + 3, 1, 5, c); rect(x + 10, y + 1, 1, 9, c);
      }
    }

    /* tiles laid left to right, wrapping, centred on each row; returns each tile's rect */
    function flow(labels, area, tileW, tileH, gap) {
      var out = [], perRow = Math.max(1, Math.floor((area.w + gap) / (tileW + gap)));
      var rows = Math.ceil(labels.length / perRow);
      for (var r = 0; r < rows; r++) {
        var n = Math.min(perRow, labels.length - r * perRow), x = area.x + Math.floor((area.w - (n * tileW + (n - 1) * gap)) / 2);
        for (var i = 0; i < n; i++) out.push({ x: x + i * (tileW + gap), y: area.y + r * (tileH + gap), w: tileW, h: tileH });
      }
      return out;
    }

    /* a framed number with its label on an ink strip */
    function stat(r, label, value) {
      rect(r.x, r.y, r.w, r.h, INK);
      center(clip(label, r.w - 4, 1), r.x, r.w, r.y + 2, PAPER, 1);
      rect(r.x + 2, r.y + 17, r.w - 4, r.h - 19, PAPER);
      var k = measure(value, 2) <= r.w - 6 && r.h >= 47 ? 2 : 1;
      center(value, r.x, r.w, r.y + 17 + Math.floor((r.h - 19 - 13 * k) / 2) + 1, INK, k);
    }

    /* seven days, oldest first: ink squares for the days a session was finished */
    function week(x, y, flags, labels, size) {
      var w = size || 14;
      flags.forEach(function (on, i) {
        var bx = x + i * (w + 2);
        if (on) { rect(bx, y, w, w + 2, INK); center(labels[i], bx, w, y + 2, PAPER, 1); }
        else { frame(bx, y, w, w + 2, MID); center(labels[i], bx, w, y + 2, MID, 1); }
      });
      return 7 * (w + 2) - 2;
    }

    /* the answer bar: rises over the bottom of the screen after a check. Right is ink with paper letters, wrong is
       paper under a dithered ink edge, so the two read apart at a glance. Returns the continue key's rect. */
    function feedback(ok, title, line, keyLabel, focus) {
      var h = 52, y = S.H - h;
      if (ok) rect(0, y, S.W, h, INK);
      else { rect(0, y, S.W, h, PAPER); rect(0, y, S.W, 2, INK); dither(0, y + 2, S.W, 2, INK); }
      var col = column(), fg = ok ? PAPER : INK;
      var tx = text(title, col.x, y + 6, fg, 1);
      if (line) text(clip(line, col.x + col.w - tx - 6, 1), tx + 6, y + 6, ok ? MID : DARK, 1);
      var key = { x: col.x, y: S.H - 26, w: col.w, h: 22 };
      if (ok) { rect(key.x, key.y, key.w, key.h - 2, PAPER); frame(key.x, key.y, key.w, key.h - 2, PAPER); center(keyLabel, key.x, key.w, key.y + 4, INK, 1); if (focus) corners(key, PAPER); }
      else button(key, keyLabel, { primary: true, focus: focus });
      return key;
    }

    /* the content column: the whole width on a phone, never wider than 220 on a big window */
    function column() {
      var w = Math.min(S.W - 6, 220);
      return { x: Math.floor((S.W - w) / 2), w: w };
    }

    /* a box over the dimmed screen with a line or two and a row of keys; returns the keys' rects */
    function dialog(lines, keys, focus) {
      dither(0, 0, S.W, S.H, MID);
      var col = column(), w = Math.min(col.w, 150), h = 22 + lines.length * 15 + 24, x = Math.floor((S.W - w) / 2), y = Math.floor((S.H - h) / 2);
      card({ x: x, y: y, w: w, h: h });
      lines.forEach(function (l, i) { center(clip(l, w - 8, 1), x, w, y + 8 + i * 15, INK, 1); });
      var kw = Math.floor((w - 12 - 4 * (keys.length - 1)) / keys.length), out = [];
      keys.forEach(function (k, i) {
        var r = { x: x + 6 + i * (kw + 4), y: y + h - 28, w: kw, h: 22 };
        button(r, k.label, { primary: k.primary, focus: focus === i });
        out.push(r);
      });
      return out;
    }

    return {
      INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
      get W() { return S.W; }, get H() { return S.H; }, get u() { return S.u; },
      get devW() { return S.devW; }, get cssW() { return S.cssW; },
      fit: fit, present: present, point: point, clear: clear, rect: rect, frame: frame, dither: dither, dot: dot,
      measure: measure, text: text, center: center, scaleFor: scaleFor, clip: clip, corners: corners,
      button: button, pips: pips, card: card, icon: icon, flow: flow, stat: stat, week: week, feedback: feedback,
      column: column, dialog: dialog
    };
  }

  /* the target the d-pad reaches from cur in dir: the nearest one that way, a sideways step costing double */
  function nav(targets, cur, dir) {
    var from = targets[cur];
    if (!from) return targets.length ? 0 : -1;
    var fx = from.r.x + from.r.w / 2, fy = from.r.y + from.r.h / 2, best = cur, score = Infinity;
    targets.forEach(function (t, i) {
      if (i === cur || t.skip) return;
      var dx = t.r.x + t.r.w / 2 - fx, dy = t.r.y + t.r.h / 2 - fy;
      var main = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
      var side = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      if (main <= 0.5) return;
      var sc = main + side * 2;
      if (sc < score) { score = sc; best = i; }
    });
    return best;
  }

  /* the target under an LCD point, a little forgiving at the edges */
  function hit(targets, p) {
    for (var i = targets.length - 1; i >= 0; i--) {
      var r = targets[i].r;
      if (p.x >= r.x - 2 && p.x < r.x + r.w + 2 && p.y >= r.y - 2 && p.y < r.y + r.h + 2) return i;
    }
    return -1;
  }

  return { INK: INK, DARK: DARK, MID: MID, PAPER: PAPER, MIN_W: MIN_W, MIN_H: MIN_H, create: create, nav: nav, hit: hit };
})();
