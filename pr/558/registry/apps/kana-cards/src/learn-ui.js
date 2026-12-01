/* 五十音图 / Kana: the lesson screens' pixel parts. MIT License.
   A small kit for learning apps on the handheld: one canvas, the four tones, the lopix12 letters, and the parts a
   lesson is made of (a progress row, prompt cards, choice buttons, word tiles, a matching board, the answer bar,
   the finish card and the path). Nothing here knows about kana: the app hands in text and gets back where each
   part was drawn ("targets"), so taps and the d-pad cursor reach the same things.
   Letters come from lopix12 (13 dots high). An app may hand in a second, larger bitmap font for some letters
   (opts.big, 16 dots high: the kana of DotGothic16, src/kana16.js), drawn wherever those letters appear; a line
   holding one of them is 16 dots high instead of 13 (lineH), and its lopix12 letters sit on the same baseline.
   Fine letters (owner, 2026-11-30: "the kana are still too grainy"): kana, and any text drawn two or more times its
   size, are not blown up dot by dot. They are typed in the phone's own font at the device's resolution and cut to one
   tone (no grey edges), over the LCD picture in present(). The bitmaps stay for measuring. Something drawn over the
   text (the answer bar, the path's bands) hides the part under it with cover(), and the rest stays fine; only the
   dimmed dialog stamps the letters back to dots (flatten), since the dim must show through them.

   The screen is drawn in LCD pixels, each an exact block of device pixels (never stretched by a fraction), at
   the biggest whole size that keeps at least MIN_W x MIN_H LCD pixels: 165 x 179 on a 331 x 359 stage at 3x.
   Everything is written with putImageData (sdk/UI.md: Safari swaps red and blue on the drawImage path).
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var LearnUI = (function () {
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;
  var RGB = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  var MIN_W = 160, MIN_H = 176;
  var LONG = "ー";
  var GLYPHS = {}, BIG = {};

  /* a "width:base64" entry of a bitmap font: h rows of bits, row by row */
  function unpack(entry, h) {
    var parts = entry.split(":"), w = parseInt(parts[0], 10), raw = atob(parts[1]), bits = [];
    for (var b = 0; b < w * h; b++) bits.push((raw.charCodeAt(b >> 3) >> (7 - (b & 7))) & 1);
    return { w: w, h: h, bits: bits };
  }
  /* the big font's glyph for ch, or null when it has none */
  function bigGlyph(big, ch) {
    if (!big || !big.glyphs || !big.glyphs[ch]) return null;
    if (!BIG[ch]) BIG[ch] = unpack(big.glyphs[ch], big.cell || 16);
    return BIG[ch];
  }

  /* ---- letters: lopix12 is "width:base64" per character, 13 rows of bits, row by row ---- */
  function glyph(font, ch) {
    if (GLYPHS[ch]) return GLYPHS[ch];
    var g = null;
    if (ch === LONG) {
      /* the long vowel mark is not in lopix12: one stroke across the middle of a full-width cell */
      g = { w: 12, h: 13, bits: [] };
      for (var i = 0; i < 12 * 13; i++) g.bits.push(Math.floor(i / 12) === 6 && i % 12 >= 1 && i % 12 <= 10 ? 1 : 0);
    } else if (font && font.glyphs && font.glyphs[ch]) {
      g = unpack(font.glyphs[ch], font.cell || 13);
    } else g = { w: 6, h: 13, bits: null };
    GLYPHS[ch] = g;
    return g;
  }

  function create(canvas, opts) {
    var o = opts || {}, font = o.font || null, big = o.big || null;
    var ctx = canvas.getContext("2d");
    var S = { W: 0, H: 0, u: 1, devW: 0, devH: 0, cssW: 0, cssH: 0, buf: null, img: null, px: null, fine: [] };
    var MASKS = {}, scratch = null, scratchCtx = null;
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
      S.fine.forEach(fineOut);
      ctx.putImageData(S.img, 0, 0);
    }

    /* ---- fine letters: one character typed at device resolution, kept as a one-bit mask ---- */
    var KANA_RE = /[\u3040-\u30ff]/, HAN_RE = /[\u3400-\u9fff\uff00-\uffef]/;
    function fineFont(ch, px) {
      /* Japanese faces for kana (and for Latin: the romaji should match the kana), Chinese faces for Chinese */
      var fam = HAN_RE.test(ch) && !KANA_RE.test(ch) ? '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Microsoft YaHei",sans-serif'
        : '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif';
      return "600 " + px + "px " + fam;
    }
    /* a whole line is typed at once, in the phone font's own spacing, centred on the box lopix12 gives it (w x h in
       device pixels): letter by letter in lopix12's cells, the narrow ones (t, i, l) came out spaced and sized unlike the
       rest (owner, 2026-11-30). slack is room on each side the line may spill into; past that it is scaled down. */
    function mask(str, w, h, slack, mid) {
      var key = str + "|" + w + "|" + h + "|" + slack + (mid ? "|m" : "");
      if (MASKS[key]) return MASKS[key];
      if (!scratch) { scratch = document.createElement("canvas"); scratch.width = 8; scratch.height = 8; }
      var cw = w + 2 * slack;
      if (scratch.width < cw || scratch.height < h) { scratch.width = Math.max(scratch.width, cw); scratch.height = Math.max(scratch.height, h); scratchCtx = null; }
      /* read back often: on iPhone a canvas kept on the GPU makes every getImageData a slow trip (the path's first
         drawing stalled) */
      var c = scratchCtx || (scratchCtx = scratch.getContext("2d", { willReadFrequently: true }));
      c.clearRect(0, 0, cw, h);
      /* a kana fills most of its square cell; a Latin letter's cell is a lopix12 cell, whose letters stand about 9 of 13 */
      var kana = KANA_RE.test(str) || HAN_RE.test(str), px = Math.round(h * (kana ? 0.86 : 0.92));
      c.font = fineFont(str, px);
      var tw = c.measureText(str).width;
      if (tw > cw) { px = Math.max(1, Math.floor(px * cw / tw)); c.font = fineFont(str, px); }
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#1f2a14";
      var ty = h / 2 + (kana ? 0 : h * 0.04);
      if (mid) {
        /* a key's label: its ink in the middle of the box. "middle" centres the em box, whose room for capitals and
           descenders left lowercase romaji ("u", "a") sitting low in the match keys (owner, 2026-12-01) */
        c.textBaseline = "alphabetic";
        var mt = c.measureText(str), up = mt.actualBoundingBoxAscent, down = mt.actualBoundingBoxDescent;
        if (isFinite(up) && isFinite(down) && up + down > 0) ty = h / 2 + (up - down) / 2;
        else { c.textBaseline = "middle"; }
      }
      c.fillText(str, cw / 2, ty);
      var d = c.getImageData(0, 0, cw, h).data, bits = new Uint8Array(cw * h);
      for (var i = 0; i < cw * h; i++) bits[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
      MASKS[key] = { w: cw, h: h, bits: bits, ox: slack };
      return MASKS[key];
    }
    function fineOut(f) {
      var u = S.u, x0 = Math.round(f.x * u), y0 = Math.round(f.y * u), slack = Math.round(f.k * u);
      var m = mask(f.str, Math.max(1, Math.round(f.w * u)), Math.max(1, Math.round(f.h * u)), slack, f.mid);
      var col = COLORS[f.t], cuts = (f.cuts || []).map(function (r) {
        return { x0: Math.round(r.x * u), y0: Math.round(r.y * u), x1: Math.round((r.x + r.w) * u), y1: Math.round((r.y + r.h) * u) };
      });
      x0 -= m.ox;
      for (var j = 0; j < m.h; j++) {
        var yy = y0 + j;
        if (yy < 0 || yy >= S.devH) continue;
        for (var i = 0; i < m.w; i++) {
          var xx = x0 + i;
          if (!m.bits[j * m.w + i] || xx < 0 || xx >= S.devW) continue;
          var hidden = false;
          for (var q = 0; q < cuts.length; q++) { var c = cuts[q]; if (xx >= c.x0 && xx < c.x1 && yy >= c.y0 && yy < c.y1) { hidden = true; break; } }
          if (!hidden) S.px[yy * S.devW + xx] = col;
        }
      }
    }
    /* something drawn over a rect hides the fine letters' part under it, and the rest stays fine: a key half under
       the answer bar keeps its smooth letters above the bar */
    function cover(x, y, w, h) {
      S.fine.forEach(function (f) {
        if (f.x - f.k < x + w && f.x + f.w + f.k > x && f.y < y + h && f.y + f.h > y) (f.cuts || (f.cuts = [])).push({ x: x, y: y, w: w, h: h });
      });
    }
    /* the fine letters inside a rect go back to dots, so what is drawn next covers them */
    function flatten(x, y, w, h) {
      var keep = [];
      S.fine.forEach(function (f) {
        if (f.x < x + w && f.x + f.w > x && f.y < y + h && f.y + f.h > y) f.dots.forEach(function (d) { stamp(d.g, d.bx, d.by, f.k, f.t); });
        else keep.push(f);
      });
      S.fine = keep;
    }
    function stamp(g, x, y, k, t) {
      if (g.bits) for (var r = 0; r < g.h; r++) for (var q = 0; q < g.w; q++) if (g.bits[r * g.w + q]) rect(x + q * k, y + r * k, k, k, t);
    }

    /* a pointer event to LCD pixels */
    function point(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (S.devW / r.width) / S.u, y: (e.clientY - r.top) * (S.devH / r.height) / S.u };
    }

    function clear(t) { S.buf.fill(t === undefined ? PAPER : t); S.fine = []; }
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
    /* dither and dot round their place: a typed array ignores a write at a fractional index, so a road dot at a
       scroll of 12.5 simply vanished, and the path's dotted road came and went while a finger dragged it */
    function dither(x, y, w, h, t) {
      var x0 = Math.round(x), y0 = Math.round(y);
      for (var j = Math.max(0, y0); j < Math.min(S.H, y0 + Math.round(h)); j++)
        for (var i = Math.max(0, x0); i < Math.min(S.W, x0 + Math.round(w)); i++) if (((i + j) & 1) === 0) S.buf[j * S.W + i] = t;
    }
    function dot(x, y, t) {
      x = Math.round(x); y = Math.round(y);
      if (x >= 0 && y >= 0 && x < S.W && y < S.H) S.buf[y * S.W + x] = t;
    }

    function letter(ch) { return bigGlyph(big, ch) || glyph(font, ch); }
    function hasBig(str) {
      if (!big) return false;
      var chars = Array.from(String(str));
      for (var i = 0; i < chars.length; i++) if (bigGlyph(big, chars[i])) return true;
      return false;
    }
    /* a line's height at scale s: 13 dots, or 16 when it holds a letter of the big font */
    function lineH(str, s) { return (hasBig(str) ? (big.cell || 16) : 13) * (s || 1); }
    function measure(str, s) {
      var k = s || 1, w = 0, chars = Array.from(String(str));
      chars.forEach(function (ch) { w += (letter(ch).w + 1) * k; });
      return chars.length ? w - k : 0;
    }
    function text(str, x, y, t, s, opts) {
      var k = s || 1, x0 = Math.round(x), cx = x0, tall = hasBig(str), lh = lineH(str, k), dots = [];
      /* fine letters need a document to type in; the tests' fake one has none, and get the dots */
      var fine = typeof document !== "undefined" && !!document.createElement && (k >= 2 || tall) && String(str).trim() !== "";
      Array.from(String(str)).forEach(function (ch) {
        var g = letter(ch);
        /* in a 16-dot line a lopix12 letter drops 2 dots, so its baseline meets the big font's */
        var gy = y + (tall && g.h < (big.cell || 16) ? 2 * k : 0);
        if (fine) dots.push({ g: g, bx: cx, by: gy });
        else stamp(g, cx, gy, k, t);
        cx += (g.w + 1) * k;
      });
      /* the dots are kept for flatten(), which turns the line back into them */
      if (fine) S.fine.push({ str: String(str), x: x0, y: y, w: Math.max(1, cx - k - x0), h: lh, t: t, k: k, dots: dots, mid: !!(opts && opts.mid) });
      return cx;
    }
    function center(str, x, w, y, t, s, opts) { return text(str, x + Math.floor((w - measure(str, s)) / 2), y, t, s, opts); }
    /* would text() type this line in the phone's font (and so place its ink itself)? */
    function isFine(str, s) {
      return typeof document !== "undefined" && !!document.createElement && ((s || 1) >= 2 || hasBig(str)) && String(str).trim() !== "";
    }
    /* the rows a line's dots really ink, top and bottom, in dots from the line's top (null for a blank line) */
    function inkRows(str) {
      var top = 99, bot = -1, tall = hasBig(str);
      Array.from(String(str)).forEach(function (ch) {
        var g = letter(ch), dy = tall && g.h < (big.cell || 16) ? 2 : 0, r, q;
        if (!g.bits) return;
        for (r = 0; r < g.h; r++) for (q = 0; q < g.w; q++) if (g.bits[r * g.w + q]) { top = Math.min(top, r + dy); bot = Math.max(bot, r + dy); break; }
      });
      return bot < 0 ? null : { top: top, bot: bot };
    }
    /* a key's label with its ink in the middle of the face (fh tall from fy) */
    function keyLabel(label, r, fy, fh, t, k) {
      if (isFine(label, k)) { center(label, r.x, r.w, fy + Math.floor((fh - lineH(label, k)) / 2), t, k, { mid: true }); return; }
      var ink = inkRows(label);
      var ty = ink ? fy + Math.round((fh - (ink.bot - ink.top + 1) * k) / 2) - ink.top * k : fy + Math.floor((fh - lineH(label, k)) / 2);
      center(label, r.x, r.w, ty, t, k);
    }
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
        if (label) keyLabel(label, r, r.y, r.h - 2, MID, k);
        if (s.focus) corners(r, DARK);
        return;
      }
      /* an answer that was right is marked like a wrong one, mid face, with a tick in its corner instead of the
         strike (owner, 2026-11-30: an ink face for right was too heavy) */
      var sunk = s.down ? 2 : 0, inkFace = s.primary;
      var fy = r.y + sunk, fh = r.h - 2;
      rect(r.x, fy, r.w, fh + (sunk ? 0 : 2), INK);
      if (!inkFace) rect(r.x + 1, fy + 1, r.w - 2, fh - 2, s.wrong || s.right ? MID : PAPER);
      if (s.right && fh >= 16) icon("check", r.x + r.w - 15, fy + 4, INK);
      if (label) keyLabel(label, r, fy, fh, inkFace ? PAPER : INK, k);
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
      /* a tick, two dots thick, in a 10 x 8 box */
      if (name === "check") for (i = 0; i < 4; i++) { rect(x + i, y + 3 + i, 2, 2, c); rect(x + 3 + i * 2, y + 6 - i * 2, 2, 2, c); rect(x + 4 + i * 2, y + 5 - i * 2, 2, 2, c); }
    }

    /* a pen line through points (LCD pixels): a round nib of radius r stamped every half pixel */
    function pen(pts, r, t) {
      var rr = Math.max(0, r), i, j, k;
      function nib(cx, cy) {
        var x0 = Math.round(cx), y0 = Math.round(cy);
        for (j = -Math.ceil(rr); j <= Math.ceil(rr); j++) for (k = -Math.ceil(rr); k <= Math.ceil(rr); k++) if (j * j + k * k <= rr * rr + 0.5) dot(x0 + k, y0 + j, t);
      }
      if (!pts.length) return;
      nib(pts[0].x, pts[0].y);
      for (i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), n = Math.max(1, Math.ceil(d * 2));
        for (var q = 1; q <= n; q++) nib(a.x + (b.x - a.x) * q / n, a.y + (b.y - a.y) * q / n);
      }
    }
    /* the same line as a row of dots, gap pixels apart: the dotted line a learner traces */
    function dots(pts, r, gap, t) {
      var left = 0, i;
      for (i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), at = left;
        while (at <= d) { pen([{ x: a.x + (b.x - a.x) * (d ? at / d : 0), y: a.y + (b.y - a.y) * (d ? at / d : 0) }], r, t); at += gap; }
        left = at - d;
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
      /* the key stands off the bottom edge, where a thumb going for the phone's own HOME would land; the bar still
         reaches the edge */
      var gap = bottomGap(), h = 52 + gap, y = S.H - h;
      cover(0, y, S.W, h);
      /* right and wrong are the same paper bar (owner, 2026-11-30: the ink bar for right was too heavy); right has a
         plain ink edge and a tick before its word, wrong a dithered edge */
      rect(0, y, S.W, h, PAPER); rect(0, y, S.W, 2, INK);
      if (!ok) dither(0, y + 2, S.W, 2, INK);
      var col = column(), tx = col.x;
      if (ok) { icon("check", tx, y + 8, INK); tx += 16; }
      tx = text(title, tx, y + 6, INK, 1);
      if (line) text(clip(line, col.x + col.w - tx - 6, 1), tx + 6, y + 6, DARK, 1);
      var key = { x: col.x, y: S.H - 26 - gap, w: col.w, h: 22 };
      button(key, keyLabel, { primary: true, focus: focus });
      return key;
    }

    /* how far the keys at the foot of a screen stand off its bottom edge: on a phone the HOME key sits just below,
       and a key flush with the edge sends a hurried thumb out of the app (owner, 2026-11-30) */
    function bottomGap() { return S.H >= 240 ? 18 : 4; }

    /* the content column: the whole width on a phone, never wider than 220 on a big window */
    function column() {
      var w = Math.min(S.W - 6, 220);
      return { x: Math.floor((S.W - w) / 2), w: w };
    }

    /* a box over the dimmed screen with a line or two and a row of keys; returns the keys' rects */
    function dialog(lines, keys, focus) {
      flatten(0, 0, S.W, S.H);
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
      measure: measure, lineH: lineH, text: text, center: center, scaleFor: scaleFor, clip: clip, corners: corners,
      button: button, pips: pips, card: card, icon: icon, flow: flow, pen: pen, dots: dots, stat: stat, week: week, feedback: feedback,
      column: column, dialog: dialog, bottomGap: bottomGap, flatten: flatten, cover: cover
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
