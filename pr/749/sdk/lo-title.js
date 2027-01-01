/* lo-title.js 0.3.2: one title screen for every Lo-PDA app. MIT. See sdk/LO-TITLE.md.
 *
 * The fog title: the app's cover picture covers the whole canvas edge to edge, a dithered fog rises from the bottom
 * over its lower third, and the menu stands in the fog as bare words, no boxes. The chosen word is big, painted like
 * a sign: a paper-to-mid gradient, an ink outline and a drop shadow. The words before and after it are small and
 * dim. A move rolls the big word out and the next one in. Under it an ink bar holds one live line (the chosen item's
 * status, a locked item's reason, or the note) and the keys. The app's name may be painted into the sky the same way.
 *
 * Three options change the look: theme "light" flips every tone this file paints (paper ground, ink letters), base
 * decides what stands behind the menu (the fog, a fog that starts lower, a solid band, a framed plate, or nothing),
 * and menu "list" shows every item at once with a cursor instead of the rolling drum.
 *
 * Everything is drawn into one canvas with putImageData, in the four tones, with the lopix12 pixel font (the
 * data-lo-font block that tools/bundle-app.mjs writes after this one calls LoTitle.font). Nothing here touches PAD:
 * the app passes its button presses in with press(), so it keeps one PAD.on("press") of its own.
 *
 *   var menu = LoTitle.mount(canvas, {
 *     art: { w: 156, h: 156, px: tones, paint: function (px, t) {} }, // optional animation; tone indices 0-3
 *     title: { text: "矿工老张", sub: "钩金子", x: 17, y: 6, w: 86, scale: 3 }, // optional: the name, in the sky
 *     items: [{ label: "继续", status: "第 3 关" }, { label: "随机关", locked: true, reason: "通关 30 关后开放" }],
 *     index: 0,                              // the chosen item at first
 *     note: "最高 第 5 关",                   // the bar's line while the chosen item has no status
 *     hint: "选 · A 确定",                    // the keys, after the up / down arrows this file draws
 *     theme: "dark",                         // "dark" (default) | "light"
 *     base: "fog",                           // "fog" (default) | "short" | "band" | "plate" | "none"
 *     menu: "drum",                          // "drum" (default) | "list"
 *     maxScale: 5,                           // optional: the chosen word at most 5 LCD pixels a font pixel
 *     onMove: function (i) {},               // item i is now the chosen one (play a sound here)
 *     onPick: function (i) {},               // A, START or a tap on the chosen word
 *     onLocked: function (i) {}              // the same on a locked item (play "err"); onPick is not called
 *   });
 *   PAD.on("press", function (b) { if (onTitle) menu.press(b); });   // up / down roll, a / start pick
 *   menu.set({ items: [...], index: 1 })     // new items or text (a save was read)
 *   menu.destroy()                           // when the screen goes: remove its listeners and stop its frames
 *
 * The canvas is sized by the app's CSS (give it the whole screen, or the area under a top bar); this file reads its
 * size on mount and on every resize, and forgets it once the canvas leaves the page. An app that mounts a title on
 * a screen it will leave calls destroy() so the resize listener, the pointer listeners and any queued frame go.
 * Touch: a tap on the chosen word picks, a tap on a small word rolls to it (in a list, chooses it), a finger dragged
 * up or down turns a drum menu (a list does not drag).
 */
var LoTitle = (function () {
  "use strict";
  var VERSION = "0.3.2";
  var CODE = [[0xa3, 0xad, 0x7e], [0x7d, 0x8a, 0x58], [0x4a, 0x5a, 0x32], [0x1f, 0x2a, 0x14]];   /* paper, mid, dark, ink */
  var ROLL_MS = 130, SHAKE_MS = 320, FLASH_MS = 160, REASON_MS = 1500;

  /* ordered dither thresholds, 4 x 4 and 8 x 8 */
  var B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var B8 = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21
  ];
  function dither(x, y, level) { return (B8[(y & 7) * 8 + (x & 7)] + 0.5) / 64 < level; }
  /* value noise for the fog and the ground under the picture: a fixed table, so every start looks the same */
  var NOISE = (function () {
    var a = new Uint8Array(256 * 256), s = 1337;
    for (var i = 0; i < a.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; a[i] = (s >> 16) & 255; }
    return a;
  })();
  function vnoise(x, y) {
    var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    function g(i, j) { return NOISE[((j & 255) << 8) | (i & 255)] / 255; }
    var a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
    var t = a + (b - a) * u, w = c + (d - c) * u;
    return t + (w - t) * v;
  }

  /* ---------- the font: lopix12 glyphs as 1-bit masks, scaled up ---------- */
  var FONT = null, GC = {}, SG = {}, MC = {};
  function font(data) { FONT = data; GC = {}; SG = {}; MC = {}; }
  function cellH() { return FONT ? FONT.cell : 13; }
  function isCJK(ch) { return ch.charCodeAt(0) >= 0x2e80; }
  function hasCJK(s) { return Array.from(String(s)).some(isCJK); }

  /* a glyph of lopix12: "advance:base64 bits", one bit per pixel, row by row */
  function glyph(ch) {
    if (GC[ch]) return GC[ch];
    var h = cellH(), src = FONT && (FONT.glyphs[ch] || FONT.glyphs["?"]), adv, m, i, x, y;
    if (!src) { adv = 6; m = new Uint8Array(h * adv); }
    else {
      var cut = src.indexOf(":"), raw = atob(src.slice(cut + 1));
      adv = +src.slice(0, cut);
      m = new Uint8Array(h * adv);
      for (i = 0; i < h * adv; i++) m[i] = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
      if (ch === "·" && adv > 7) {
        /* the middle dot is a full-width CJK cell in lopix12; a latin cell sits better between two words */
        var nw = 7, nm = new Uint8Array(h * nw), off = Math.round((adv - nw) / 2);
        for (y = 0; y < h; y++) for (x = 0; x < nw; x++) nm[y * nw + x] = m[y * adv + x + off];
        adv = nw; m = nm;
      }
    }
    return (GC[ch] = { w: adv, h: h, m: m });
  }
  /* Scale2x: rounds the diagonals and corners of a 1-bit glyph */
  function scale2x(g) {
    var w = g.w, h = g.h, ow = w * 2, m = g.m, o = new Uint8Array(ow * h * 2);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var P = m[y * w + x];
      var A = y > 0 ? m[(y - 1) * w + x] : 0, B = x < w - 1 ? m[y * w + x + 1] : 0;
      var C = x > 0 ? m[y * w + x - 1] : 0, D = y < h - 1 ? m[(y + 1) * w + x] : 0;
      var e0 = P, e1 = P, e2 = P, e3 = P;
      if (C === A && C !== D && A !== B) e0 = A;
      if (A === B && A !== C && B !== D) e1 = B;
      if (D === C && D !== B && C !== A) e2 = C;
      if (B === D && B !== A && D !== C) e3 = D;
      o[(y * 2) * ow + x * 2] = e0; o[(y * 2) * ow + x * 2 + 1] = e1;
      o[(y * 2 + 1) * ow + x * 2] = e2; o[(y * 2 + 1) * ow + x * 2 + 1] = e3;
    }
    return { w: ow, h: h * 2, m: o };
  }
  function scalePlain(g, n) {
    var w = g.w * n, h = g.h * n, m = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) m[y * w + x] = g.m[Math.floor(y / n) * g.w + Math.floor(x / n)];
    return { w: w, h: h, m: m };
  }
  /* CJK strokes must stay straight, so they are only ever copied; Latin keeps round corners through Scale2x
     (once for an even factor, twice when four divides it) and a plain copy for what is left */
  function glyphAt(ch, scale) {
    var key = ch + "|" + scale;
    if (SG[key]) return SG[key];
    var g = glyph(ch);
    if (scale > 1) {
      if (isCJK(ch)) g = scalePlain(g, scale);
      else {
        var rest = scale;
        if (rest % 4 === 0) { g = scale2x(scale2x(g)); rest /= 4; }
        else if (rest % 2 === 0) { g = scale2x(g); rest /= 2; }
        if (rest > 1) g = scalePlain(g, rest);
      }
    }
    return (SG[key] = g);
  }
  /* a line of text as one mask, with its ink box (top, bot, left, right), so a word is placed by what the eye sees */
  function mask(str, scale, gap) {
    var key = str + "|" + scale + "|" + gap;
    if (MC[key]) return MC[key];
    var chars = Array.from(String(str)), parts = [], total = 0, i, x, y;
    for (i = 0; i < chars.length; i++) { var g = glyphAt(chars[i], scale); parts.push(g); total += g.w + gap; }
    var w = Math.max(1, total - gap), h = cellH() * scale, m = new Uint8Array(w * h), cx = 0;
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      for (y = 0; y < h; y++) for (x = 0; x < p.w; x++) if (p.m[y * p.w + x] && cx + x < w) m[y * w + cx + x] = 1;
      cx += p.w + gap;
    }
    var top = h, bot = -1, left = w, right = -1;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (m[y * w + x]) {
      if (y < top) top = y;
      if (y > bot) bot = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
    if (bot < 0) { top = 0; bot = h - 1; left = 0; right = w - 1; }
    return (MC[key] = { w: w, h: h, m: m, top: top, bot: bot, left: left, right: right });
  }
  /* the widest letter gap (down to none) that keeps the line within maxW device pixels */
  function fitGap(str, scale, gap, maxW, unit) {
    while (gap > 0 && mask(str, scale, gap).w * unit > maxW) gap--;
    return gap;
  }
  /* the one-pixel outline: the mask grown by one pixel, less the mask */
  function ringOf(mk) {
    if (mk.ring) return mk.ring;
    var w = mk.w + 2, h = mk.h + 2, big = new Uint8Array(w * h), ring = new Uint8Array(w * h), x, y;
    for (y = 0; y < mk.h; y++) for (x = 0; x < mk.w; x++) if (mk.m[y * mk.w + x]) big[(y + 1) * w + x + 1] = 1;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (big[y * w + x]) continue;
      if ((x > 0 && big[y * w + x - 1]) || (x < w - 1 && big[y * w + x + 1]) ||
          (y > 0 && big[(y - 1) * w + x]) || (y < h - 1 && big[(y + 1) * w + x])) ring[y * w + x] = 1;
    }
    return (mk.ring = { w: w, h: h, m: ring });
  }

  /* pixel pictures: a padlock (its inside ink), the up / down arrows of the key line and the list's cursor */
  var LOCK = ["..###..", ".#...#.", ".#...#.", "#######", "#..#..#", "#.###.#", "#..#..#", "#.....#", "#######"];
  var ARROWS = ["..#.......#..", ".###......#..", "#####.....#..", "..#.......#..", "..#.....#####", "..#......###.", "..#.......#.."];
  var CURSOR = ["#....", "##...", "###..", "####.", "###..", "##...", "#...."];
  /* the key line's left / right arrows, for buttons that stand side by side or turn in a row */
  var ARROWS_LR = [".............", "..#.......#..", ".##.......##.", "######.######", ".##.......##.", "..#.......#..", "............."];
  var CURSOR_L = CURSOR.map(function (r) { return r.split("").reverse().join(""); });

  function mount(canvas, opts) {
    var o = {}, ready = false, cw = 1, ch = 1, dpr = 1, K = 1, N = 2, F = 1, NF = 2, cropX = 0;
    var bg = null, frame = null, img = null, u32 = null, ctx2d = null, scenePic = null;
    var aw = 0, ah = 0, calm = 0, cropY = 0, S = 4, INK = 0, BIG = 0;
    var stripTop = 0, edge = 1, recY = 0, hintY = 0, inkPrev = 0, slotName = 0, inkNext = 0;
    var fogTop = 0, fogSpan = 1, paintTop = 0, fogAdd = null, dust = null, groundBase = null;
    var softTop = 0, softRamp = 1, clipBot = 0;   /* a word thins out above softTop and hides under the bar */
    var fr = null, menuCx = 0;   /* the picture's own box for the menu (option frame) in device pixels, and the menu's centre */
    var light = false, base = "fog", list = false;   /* which of the three looks this mount draws */
    var card = false, btns = false, turnPitch = 1;   /* layout "card" (the picture framed on paper) and menu "buttons" (boxes in a grid) */
    var pX = 0, pY = 0, pW = 0, pH = 0;   /* where the picture's left and top edges land on the canvas, and its size */
    var st = { pos: 0, from: 0, to: 0, t0: null, dur: ROLL_MS, dir: 1, moving: false, seen: 0,
      flashT0: 0, shakeT0: 0, reasonIdx: -1, reasonTimer: null, drag: null };
    var raf = null, fullNext = true, hits = [], dead = false;
    var visibilityListening = false;
    var animationStart = (typeof performance !== "undefined" && performance.now) ? performance.now() : null, lastPaintAt = null;

    /* every tone this file paints goes through this: a light title is the same screen with paper and ink swapped,
       so the cover keeps its own tones and everything drawn over it flips */
    function ui(t) { return light ? 3 - t : t; }

    function items() { return o.items || []; }
    function hasPaint() { return !!(o.art && typeof o.art.paint === "function"); }
    function hidden() { return hasPaint() && typeof document !== "undefined" && document.hidden; }
    function syncVisibility() {
      if (typeof document === "undefined") return;
      if (ready && hasPaint() && !visibilityListening) {
        document.addEventListener("visibilitychange", onVisibility);
        visibilityListening = true;
      } else if ((!ready || !hasPaint()) && visibilityListening) {
        document.removeEventListener("visibilitychange", onVisibility);
        visibilityListening = false;
      }
    }
    function clampIndex(i) { return Math.max(0, Math.min(items().length - 1, Math.round(i) || 0)); }
    function current() { return st.moving ? st.to : clampIndex(st.pos); }

    function set(p) {
      if (dead) return;
      for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) o[k] = p[k];
      if (p.art !== undefined) lastPaintAt = null;
      if (p.index !== undefined) { st.pos = st.from = st.to = st.seen = clampIndex(p.index); st.moving = false; }
      else if (st.pos > items().length - 1) { st.pos = st.from = st.to = st.seen = clampIndex(st.pos); st.moving = false; }
      if (ready) { syncVisibility(); layout(); fullNext = true; kick(); }
    }

    /* ---------- plotting, in device pixels ---------- */
    function plotMask(buf, mk, x0, y0, unit, toneFn) {
      var m = mk.m, w = mk.w, h = mk.h;
      x0 = Math.round(x0); y0 = Math.round(y0);
      for (var y = 0; y < h; y++) {
        var py0 = y0 + y * unit;
        if (py0 + unit <= 0 || py0 >= ch || (clipBot && py0 >= clipBot)) continue;
        for (var x = 0; x < w; x++) {
          if (!m[y * w + x]) continue;
          var px0 = x0 + x * unit;
          if (px0 + unit <= 0 || px0 >= cw) continue;
          var t = toneFn(x, y);
          if (t < 0) continue;
          /* above softTop a word thins out through the dither, and is gone softRamp above it */
          if (softTop > 0 && py0 < softTop && dither(x, y, (softTop + unit - py0) / softRamp)) continue;
          var xa = Math.max(0, px0), xb = Math.min(cw, px0 + unit), ya = Math.max(0, py0), yb = Math.min(ch, py0 + unit);
          if (clipBot && yb > clipBot) yb = clipBot;
          for (var py = ya; py < yb; py++) buf.fill(t, py * cw + xa, py * cw + xb);
        }
      }
    }
    function flat(t) { return function () { return t; }; }
    function fade(lx, ly, alpha) { return alpha >= 1 || dither(lx, ly, alpha); }
    /* a small pixel picture: "#" in tone, "." in back (or left alone when back is undefined) */
    function picture(buf, rows, x, y, unit, tone, back, alpha) {
      for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
        var t = rows[j][i] === "#" ? tone : back;
        if (t === undefined) continue;
        for (var py = y + j * unit; py < y + (j + 1) * unit; py++) for (var px = x + i * unit; px < x + (i + 1) * unit; px++) {
          if (px < 0 || py < 0 || px >= cw || py >= ch || (clipBot && py >= clipBot)) continue;
          if (alpha < 1 && !dither(px, py, alpha)) continue;
          buf[py * cw + px] = t;
        }
      }
    }
    /* the painted look: a drop shadow, an ink outline, then a fill that turns from the top tone to the lower one
       at seamAt of the letters' height, through three rows of 4 x 4 dither (locked: a tone darker) */
    function sign(buf, mk, x, y, unit, alpha, seamAt, locked) {
      if (alpha > 0.02) {
        plotMask(buf, mk, x + 2 * unit, y + 2 * unit, unit, function (lx, ly) { return fade(lx, ly, alpha) ? ui(3) : -1; });
        plotMask(buf, ringOf(mk), x - unit, y - unit, unit, flat(ui(3)));
      }
      var g0 = mk.top + Math.round((mk.bot - mk.top + 1) * seamAt), g1 = g0 + 3;
      var c1 = ui(locked ? 1 : 0), c2 = ui(locked ? 2 : 1);
      plotMask(buf, mk, x, y, unit, function (lx, ly) {
        if (!fade(lx, ly, alpha)) return -1;
        if (ly < g0) return c1;
        if (ly >= g1) return c2;
        return (B4[(ly & 3) * 4 + (lx & 3)] + 0.5) / 16 < (ly - g0 + 1) / (g1 - g0) ? c2 : c1;
      });
    }

    /* ---------- the layout ----------
       K device pixels per picture pixel, a whole number so the picture never wobbles: as wide as the screen or a
       little wider (cropped evenly at the sides), and as tall as it comes; under it the ground goes on. N is one font
       pixel of the small words (two LCD pixels), F of the big word (one LCD pixel), NF of the bar. */
    function chosenMask(label, sc) { return mask(label, sc, fitGap(label, sc, hasCJK(label) ? 8 : 4, cw - 12 * F, F)); }
    function menuHeight(sc) { return btns ? gridOf().h : list ? listHeight(sc) : 2 * INK + Math.round(11.5 * sc) * F + 8 * N; }
    /* menu "buttons": two boxes a row (one when there is one item), the last one centred when it is alone in its row */
    function gridOf() {
      var n = items().length, cols = n > 1 ? 2 : 1, rows = Math.ceil(n / cols), gap = 3 * N, bh = INK + 8 * N;
      /* more than two: one row that turns left and right (the chosen button in the middle, its neighbours faint at the
         sides), so the menu never takes more than one row from the picture */
      if (n > 2) {
        var widest = 0;
        for (var k = 0; k < n; k++) widest = Math.max(widest, mask(items()[k].label, 1, hasCJK(items()[k].label) ? 2 : 1).w * N);
        return { carousel: true, cols: 1, rows: 1, gap: gap, bh: bh, h: bh,
          bw: Math.round(Math.max(cw * 0.3, Math.min(cw * 0.46, widest + 10 * N))) };
      }
      var bw = cols === 1 ? Math.round(Math.min(cw - 12 * N, Math.max(cw * 0.5, 0))) : Math.round((Math.min(cw - 12 * N, 150 * N) - gap) / 2);
      return { cols: cols, rows: rows, gap: gap, bw: bw, bh: bh, h: rows * bh + (rows - 1) * gap };
    }
    /* a list stacks every item, one row each: the small rows, then the chosen row's bigger box */
    function listHeight(sc) { return Math.max(0, items().length - 1) * (INK + 4 * N) + Math.round(11.5 * sc) * F + 4 * N; }
    function cursorUnit(sc) { return Math.max(N, Math.round(F * sc / 3)); }
    function widestChosen(sc) {
      var its = items(), w = 0;
      for (var i = 0; i < its.length; i++) w = Math.max(w, chosenMask(its[i].label, sc).w * F);
      return w;
    }
    function blockWidth(sc) { return cursorUnit(sc) * 5 + 3 * N + widestChosen(sc); }
    /* the menu stands in the middle between the calm row and the bar when it fits there, else it hangs off the bar */
    function menuStart(sc) {
      /* a plate needs its own margin round the words, so the panel never runs into the bar */
      var pad = base === "plate" ? 6 * N : 0;
      var mh = menuHeight(sc) + 2 * pad, start = stripTop - mh, floor = calm * K;
      if (aw && floor + mh <= stripTop) start = Math.round(floor + (stripTop - floor - mh) / 2);
      return Math.max(0, start) + pad;
    }
    /* the left edge of something w wide, centred on the menu (the screen, or the picture's box for the menu) */
    function centred(w) { return fr ? Math.round(menuCx - w / 2) : Math.round((cw - w) / 2); }
    function fits(sc) {
      var its = items(), i;
      /* a list must also keep its cursor and its widest word inside the screen */
      var room = fr ? fr.x1 - fr.x0 : cw;
      if (btns) return true;
      if (list) return blockWidth(sc) <= room - 8 * N;
      for (i = 0; i < its.length; i++) if (chosenMask(its[i].label, sc).w * F > room - 12 * F) return false;
      return true;
    }
    function layout() {
      var r = canvas.getBoundingClientRect(), art = o.art;
      dpr = window.devicePixelRatio || 1;
      cw = Math.max(8, Math.round(r.width * dpr)); ch = Math.max(8, Math.round(r.height * dpr));
      card = o.layout === "card";
      /* a card stands on paper with ink words unless the app asks for the dark theme; nothing covers its picture */
      light = card ? o.theme !== "dark" : o.theme === "light";
      base = card ? "none" : o.base === "short" || o.base === "band" || o.base === "plate" || o.base === "none" ? o.base : "fog";
      btns = o.menu === "buttons";
      list = o.menu === "list" || btns;   /* buttons are a list laid out as boxes: no roll, every item at once */
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      aw = art ? art.w : 0; ah = art ? art.h : 0;
      var baseCalm = o.calm !== undefined ? o.calm : Math.round(ah * 2 / 3);
      K = aw ? Math.max(1, Math.ceil(cw / aw)) : 1;
      N = Math.max(2, Math.round(2 * dpr)); F = Math.max(1, Math.round(N / 2)); NF = Math.max(2, N - 1);
      cropX = Math.max(0, Math.round((aw * K - cw) / 2));
      var cell = cellH(), inkF = (cell - 1) * NF;
      INK = (cell - 1) * N;
      edge = Math.min(K, Math.max(2, Math.round(3 * dpr)));
      function measure() {
        stripTop = ch - (edge + 2 * inkF + 4 * NF);
        recY = stripTop + edge + NF;
        hintY = recY + inkF + Math.round(1.6 * NF);
        /* the biggest chosen word that fits the width and keeps the menu off the picture's upper 40 percent (a list: 32);
           maxScale caps it, in LCD (CSS) pixels a font pixel; without it the cap is 3 */
        var cap = o.maxScale > 0 ? Math.max(2, Math.floor(o.maxScale * dpr / F)) : Math.max(2, Math.floor(3 * dpr / F)), clear = Math.round(ah * (list ? 0.32 : 0.4)) * K;   /* a list is taller: it may climb a little higher */
        S = 2;
        fr = null; menuCx = Math.round(cw / 2);
        var f = o.frame, sc;
        if (card && aw) {
          /* the card: the picture framed on paper in the biggest whole-pixel size that leaves room for the menu
             under it; picture, gap and menu stand together in the middle of the space above the bar */
          var M = 4 * N, gap = 5 * N;
          for (sc = cap; sc > 2; sc--) if (fits(sc)) { S = sc; break; }
          BIG = Math.round(11.5 * S) * F;
          var mh = menuHeight(S), room = stripTop - 2 * M - mh - gap;
          K = Math.max(1, Math.min(Math.floor((cw - 2 * M) / aw), Math.floor(room / ah)));
          pW = aw * K; pH = ah * K; pX = Math.round((cw - pW) / 2); cropX = 0;
          pY = Math.max(M, Math.round((stripTop - (pH + gap + mh)) / 2));
          inkPrev = pY + pH + gap;
        } else if (aw && f && f.w > 0 && f.h > 0) {
          /* the picture keeps a box for the menu: lift the picture until the box clears the bar, then the menu stands
             in the middle of the box at the biggest size that fits it (a plate fills the box exactly) */
          cropY = Math.max(0, Math.min(ah - 1, Math.ceil(f.y + f.h - stripTop / K) + 1));
          fr = { x0: Math.max(0, f.x * K - cropX), y0: Math.max(0, (f.y - cropY) * K),
            x1: Math.min(cw, (f.x + f.w) * K - cropX), y1: Math.min(stripTop, (f.y + f.h - cropY) * K) };
          menuCx = Math.round((fr.x0 + fr.x1) / 2);
          for (sc = cap; sc > 2; sc--) if (fits(sc) && menuHeight(sc) + 6 * N <= fr.y1 - fr.y0) { S = sc; break; }
          BIG = Math.round(11.5 * S) * F;
          inkPrev = fr.y0 + Math.max(0, Math.round((fr.y1 - fr.y0 - menuHeight(S)) / 2));
        } else {
          for (sc = cap; sc > 2; sc--) if (fits(sc) && menuStart(sc) >= clear) { S = sc; break; }
          BIG = Math.round(11.5 * S) * F;
          inkPrev = menuStart(S);
        }
        if (list) {
          /* the block's top; the chosen row's own place moves with the index, so only the block is fixed */
          slotName = inkPrev;
          inkNext = inkPrev + menuHeight(S);
        } else {
          slotName = inkPrev + INK + 4 * N;
          inkNext = slotName + BIG + 4 * N;
        }
        /* the fog rises a little above the calm part of the picture and is thick before the menu; "short" keeps it
           under the menu, so the picture stays clear further down */
        fogTop = Math.max(0, Math.min(inkPrev - 12 * K, Math.round(calm * 0.84) * K));
        if (base === "short") fogTop = Math.max(fogTop, inkPrev - 8 * K);
        fogSpan = Math.max(1, inkPrev - fogTop);
        /* what a frame repaints: from where a rolling word can still show (it is gone softRamp above softTop) down */
        paintTop = Math.min(ch, Math.max(0, list ? inkPrev - 4 * N : inkPrev - 13 * N));   /* a tiny canvas may leave no room */
      }
      cropY = 0;
      calm = baseCalm;
      measure();
      if (!card) { pX = -cropX; pY = 0; pW = aw * K; pH = ah * K; }
      var focus = art && typeof art.focus === "number" && isFinite(art.focus) ? Math.max(0, Math.min(ah - 1, art.focus)) : null;
      /* only a short screen (the picture taller than the canvas) moves the picture: on a tall one the fog thins out
         far above the menu. The fog stays where it is: calm is kept as a screen row, so moving the picture cannot
         pull the fog up after it */
      if (!fr && focus !== null && ah * K > ch && focus * K > fogTop) cropY = Math.max(0, Math.min(ah - 1, Math.ceil(focus - fogTop / K + 4)));
      cacheFog();
      bg = new Uint8Array(cw * ch);
      frame = new Uint8Array(cw * ch);
      scenePic = aw ? new Uint8Array(aw * (Math.ceil(ch / K) + 1)) : null;
      ctx2d = canvas.getContext("2d");
      img = ctx2d.createImageData(cw, ch);
      u32 = new Uint32Array(img.data.buffer);
      scene();
    }

    /* ---------- the still part: picture, ground, fog, dust, name, bar ---------- */
    function ground(x, y) {
      var d = y - ah, n = vnoise(x * 0.09 + 7, y * 0.11 + 31), t = 3;
      if (d < 2) t = 2;
      else if (d < 34 && n > 0.74) t = 1;
      else if (n > 0.64) t = 2;
      if ((y + Math.round(vnoise(x * 0.05, 3.5) * 7)) % 15 === 0 && d < 40) t = 2;
      return t;
    }
    function fogAt(ax, ay, yd) {
      var t = (yd - fogTop) / fogSpan;
      if (t <= 0) return 0;
      if (t > 1) t = 1;
      var f = Math.pow(t, 0.85) * 0.96;
      f += (vnoise(ax * 0.026, ay * 0.045 + 40) - 0.5) * 0.70;
      f += (vnoise(ax * 0.22 + 90, ay * 0.030 + 12) - 0.5) * 0.30;
      var g = (yd - (inkPrev - 5 * N)) / (5 * N);
      if (g > 0 && f < g) f = g;
      if (t >= 1) {
        /* behind the menu the fog is nearly ink and calm, so the words read */
        var deep = 0.88 + (vnoise(ax * 0.03 + 5, ay * 0.05 + 71) - 0.5) * 0.12;
        var still = Math.max(0, Math.min(1, (yd - (inkPrev - 13 * N)) / (9 * N)));
        return deep + (1 - deep) * still;
      }
      return f < 0 ? 0 : f > 0.96 ? 0.96 : f;
    }
    /* Fog and dust depend on the layout, not on the changing cover pixels. Keep their exact tone steps so
       animated covers only do the per-pixel work needed to apply the new picture. */
    function foggy() { return base === "fog" || base === "short"; }
    function cacheFog() {
      if (!aw) { fogAdd = dust = groundBase = null; return; }
      var rows = Math.ceil(ch / K) + 1, x, y, hs = 2463534242, fog = foggy();
      fogAdd = new Uint8Array(aw * rows);
      dust = new Uint8Array(aw * rows);
      groundBase = new Uint8Array(aw * rows);
      for (y = 0; y < rows; y++) for (x = 0; x < aw; x++) {
        hs ^= hs << 13; hs ^= hs >>> 17; hs ^= hs << 5;
        if (y + cropY >= ah) groundBase[y * aw + x] = ui(ground(x, y + cropY));
        if (!fog) continue;
        var f = fogAt(x, y, y * K + K * 0.5), k = 0;
        if (f > 0) {
          var lv = f * 3;
          k = Math.floor(lv);
          var fr = lv - k, jit = ((hs >>> 8) & 15) - 7;
          if (fr > 0.002 && (B8[(y & 7) * 8 + (x & 7)] + 0.5 + jit) / 64 < fr) k++;
        }
        fogAdd[y * aw + x] = k;
      }
      if (!fog) return;
      var seed = 20261;
      for (var i = 0; i < 30; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        var dx = 6 + (seed >> 16) % Math.max(1, aw - 12);
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        var dy = Math.floor(fogTop / K) + 4 + (seed >> 16) % Math.max(6, Math.floor((inkPrev - fogTop) / K));
        if (dy >= 0 && dy < rows && dx >= 0 && dx < aw) dust[dy * aw + dx] = 1;
      }
    }
    function scene() {
      var x, y, rows = Math.ceil(ch / K) + 1, art = o.art;
      softTop = 0; clipBot = 0;
      if (aw && card) {
        /* paper, a one-font-pixel ink frame, the picture inside it, and the name painted into the picture */
        bg.fill(ui(3));
        for (y = Math.max(0, pY - N); y < Math.min(ch, pY + pH + N); y++) bg.fill(ui(0), y * cw + Math.max(0, pX - N), y * cw + Math.min(cw, pX + pW + N));
        for (y = 0; y < ah; y++) for (x = 0; x < aw; x++) {
          var ct = art.px[y * aw + x] & 3, cx0 = pX + x * K;
          for (var cy = pY + y * K; cy < pY + y * K + K; cy++) if (cy >= 0 && cy < ch) bg.fill(ct, cy * cw + Math.max(0, cx0), cy * cw + Math.min(cw, cx0 + K));
        }
        if (o.title && o.title.text) name(o.title);
      } else if (aw) {
        var pic = scenePic;
        for (y = 0; y < rows; y++) for (x = 0; x < aw; x++) {
          var sourceY = y + cropY;
          var t = sourceY < ah ? art.px[sourceY * aw + x] & 3 : groundBase[y * aw + x];
          /* the fog darkens a dark title and lightens a light one */
          if (light) t = Math.max(0, t - fogAdd[y * aw + x]);
          else t = Math.min(3, t + fogAdd[y * aw + x]);
          if (dust[y * aw + x]) { if (light) { if (t < 2) t = 2; } else if (t > 1) t = 1; }
          pic[y * aw + x] = t;
        }
        for (y = 0; y < rows && y * K < ch; y++) {
          var y1 = Math.min(ch, y * K + K);
          for (x = 0; x < aw; x++) {
            var x0 = Math.max(0, x * K - cropX), x1 = Math.min(cw, x * K - cropX + K);
            if (x1 <= x0) continue;
            for (var py = y * K; py < y1; py++) bg.fill(pic[y * aw + x], py * cw + x0, py * cw + x1);
          }
        }
        if (o.title && o.title.text) name(o.title);
      } else bg.fill(ui(3));
      if (base === "band") band();
      else if (base === "plate") plateArt();
      bar();
    }
    /* the name in the sky, painted like the chosen word: three LCD pixels a font pixel (or title.scale, 1 to 6),
       fewer when it is wider than w; x / y / w in picture pixels (x left out: centred); sub is a second line under it
       at half that size */
    function name(tt) {
      var w = (tt.w || aw - 16) * K, top = pY + (tt.y !== undefined ? tt.y : 6) * K;
      var first = typeof tt.scale === "number" && tt.scale >= 1 && tt.scale <= 6 ? Math.round(tt.scale) : 3;
      function line(str, sc, gap0, y) {
        var unit = F;
        while (sc > 1 && mask(str, sc, 0).w * unit > w) sc--;
        var mk = mask(str, sc, fitGap(str, sc, gap0, w, unit)), inkW = (mk.right - mk.left + 1) * unit;
        var x = tt.x !== undefined ? tt.x * K + pX : card ? pX + Math.round((pW - inkW) / 2) : Math.round((cw - inkW) / 2);
        sign(bg, mk, x - mk.left * unit, y - mk.top * unit, unit, 1, 0.86, false);
        return y + (mk.bot - mk.top + 1) * unit;
      }
      var bottom = line(tt.text, first, hasCJK(tt.text) ? 6 : 2, top);
      if (tt.sub) line(tt.sub, 2, hasCJK(tt.sub) ? 4 : 3, bottom + 8 * F);
    }
    /* base "band": a solid strip under the picture, its top edge a double rule */
    function band() {
      var top = Math.max(0, inkPrev - 5 * N);
      var a = Math.min(stripTop, top + edge), b = Math.min(stripTop, a + edge), c = Math.min(stripTop, b + F);
      bg.fill(ui(3), top * cw, stripTop * cw);
      bg.fill(ui(1), top * cw, a * cw);
      bg.fill(ui(3), a * cw, b * cw);
      bg.fill(ui(1), b * cw, c * cw);
    }
    /* base "plate": a framed panel behind the menu only, its four corners cut so the picture shows through */
    function plateArt() {
      var cn = N, w = Math.min(cw - 8 * N, Math.max(Math.round(cw * 0.6), (list ? blockWidth(S) : widestChosen(S)) + 16 * N));
      var x0 = centred(w), x1 = x0 + w;
      var y0 = Math.max(0, inkPrev - 4 * N), y1 = Math.min(stripTop, (list ? inkNext : inkNext + INK) + 4 * N);
      var y, a, b;
      /* a box the picture keeps for the menu is filled exactly, so the plate sits on the drawn frame */
      if (fr) { x0 = fr.x0; x1 = fr.x1; y0 = fr.y0; y1 = fr.y1; }
      if (x1 <= x0 || y1 - y0 < 3 * cn) return;
      for (y = y0; y < y1; y++) {
        var corner = y < y0 + cn || y >= y1 - cn;
        a = corner ? x0 + cn : x0; b = corner ? x1 - cn : x1;
        if (b > a) bg.fill(ui(3), y * cw + a, y * cw + b);
      }
      /* an inner rule a font pixel wide, inset a font pixel from the panel's edge */
      var f1 = y0 + cn, f2 = y0 + 2 * cn, g1 = y1 - 2 * cn, g2 = y1 - cn;
      for (y = f1; y < f2; y++) bg.fill(ui(1), y * cw + x0 + cn, y * cw + x1 - cn);
      for (y = g1; y < g2; y++) bg.fill(ui(1), y * cw + x0 + cn, y * cw + x1 - cn);
      for (y = f2; y < g1; y++) {
        bg.fill(ui(1), y * cw + x0 + cn, y * cw + x0 + 2 * cn);
        bg.fill(ui(1), y * cw + x1 - 2 * cn, y * cw + x1 - cn);
      }
    }
    /* the bar: ink, its top edge dark with a few mid points, and the keys on its lower line */
    function bar() {
      bg.fill(ui(3), stripTop * cw, ch * cw);
      bg.fill(ui(2), stripTop * cw, (stripTop + edge) * cw);
      for (var x = 0; x < cw; x++) if (dither(x, (stripTop / K) | 0, 0.3)) bg[stripTop * cw + x] = ui(1);
      if (o.hint) {
        /* one item has nothing to choose between: no arrows, only the keys' words */
        var hint = mask(o.hint, 1, fitGap(o.hint, 1, hasCJK(o.hint) ? 2 : 1, cw - 40 * NF, NF)), one = items().length <= 1;
        var aw0 = one ? 0 : 16, hx = Math.round((cw - (aw0 + hint.w) * NF) / 2);
        if (!one) picture(bg, btns ? ARROWS_LR : ARROWS, hx, hintY + Math.round(2.5 * NF), NF, ui(1), undefined, 1);
        plotMask(bg, hint, hx + aw0 * NF, hintY - hint.top * NF, NF, flat(ui(1)));
      }
    }

    /* ---------- the moving part: the menu and the bar's live line ---------- */
    function label(buf, idx, inkTop, alpha, left) {
      var it = items()[idx], mk = mask(it.label, 1, fitGap(it.label, 1, hasCJK(it.label) ? 2 : 1, cw - 10 * N, N));
      var x = left !== undefined ? left - mk.left * N : centred(mk.w * N) - mk.left * N, y = inkTop - mk.top * N;
      /* with nothing behind the menu a small word needs the big word's ring to read on the picture */
      if (base === "none") plotMask(buf, ringOf(mk), x - N, y - N, N, flat(ui(3)));
      plotMask(buf, mk, x + N, y + N, N, function (lx, ly) { return fade(lx, ly, alpha) ? ui(3) : -1; });
      plotMask(buf, mk, x, y, N, function (lx, ly) { return fade(lx, ly, alpha) ? ui(1) : -1; });
      if (it.locked) picture(buf, LOCK, x + (mk.right + 2) * N, inkTop - N, N, ui(1), ui(3), alpha);
      hits.push({ i: idx, x0: x - 4 * N, y0: inkTop - 3 * N, x1: x + mk.w * N + 6 * N, y1: inkTop + INK + 3 * N });
    }
    function chosen(buf, idx, slotY, alpha, flash, xOff, left) {
      var it = items()[idx], mk = chosenMask(it.label, S), inkH = (mk.bot - mk.top + 1) * F;
      var x = left !== undefined ? left - mk.left * F + xOff : centred((mk.right - mk.left + 1) * F) - mk.left * F + xOff;
      var y = slotY + Math.round((BIG - inkH) / 2) - mk.top * F;
      sign(buf, mk, x, y, F, alpha, it.locked ? 0.8 : 0.72, !!it.locked);
      if (flash && alpha > 0.5) {
        /* the pick: the letters flash to paper, with a bar of light under the word */
        plotMask(buf, mk, x, y, F, function (lx, ly) { return dither(lx, ly, 0.6) ? ui(0) : -1; });
        var by = slotY + BIG + 2 * F, x0 = x + mk.left * F - 3 * F, x1 = x0 + (mk.right - mk.left + 1) * F + 6 * F;
        for (var px = Math.max(0, x0); px < Math.min(cw, x1); px++) for (var q = 0; q < 2 * F; q++) {
          var gy = by + q;
          if (gy >= 0 && gy < ch && dither(px, gy, 0.55 - q * 0.2)) buf[gy * cw + px] = ui(0);
        }
      }
      if (it.locked) {
        var lu = Math.max(2, Math.round(inkH * 0.5 / 9));
        picture(buf, LOCK, x + (mk.right + 8) * F, slotY + Math.round((BIG - 9 * lu) / 2), lu, ui(flash ? 0 : 1), ui(3), alpha);
      }
    }
    function menu(buf, t) {
      var n = items().length, shx = 0, flash = false;
      hits = [];
      if (list) { listMenu(buf, t); return; }
      if (!n) return;
      if (st.shakeT0) {
        var sp = (t - st.shakeT0) / SHAKE_MS;
        if (sp >= 1) st.shakeT0 = 0;
        else shx = Math.round(Math.sin(sp * Math.PI * 5) * 3 * F * (1 - sp));
      }
      if (st.flashT0) { if (t - st.flashT0 >= FLASH_MS) st.flashT0 = 0; else flash = true; }
      clipBot = stripTop;
      /* while it rolls toward a higher index ("up") the old word leaves upward and the new one comes from below */
      var pos = st.pos, k = Math.floor(pos), fr = pos - k, up = st.dir >= 0;
      var out = up ? k : k + 1, inc = up ? k + 1 : k, pr = up ? fr : 1 - fr;
      var aOut = pr <= 0.6 ? 1 : Math.max(0, 1 - (pr - 0.6) / 0.3);
      var aInc = pr <= 0.08 ? 0 : Math.min(1, (pr - 0.08) / 0.3);
      var off = cellH() * S * F + 2 * F;
      var yOut = up ? slotName - off * pr : slotName + off * pr;
      var yInc = up ? slotName + off * (1 - pr) : slotName - off * (1 - pr);
      var nearest = clampIndex(pos);
      /* the small words step aside while the big one rolls */
      var la = fr > 0 ? Math.max(0, 1 - 3 * pr) : 1;
      if (la > 0.02) {
        if (nearest > 0) label(buf, nearest - 1, inkPrev, la);
        if (nearest < n - 1) label(buf, nearest + 1, inkNext, la);
      }
      softTop = inkPrev - 6 * N; softRamp = 6 * N;
      if (st.moving || fr > 0) {
        if (aOut > 0.02 && out >= 0 && out < n) chosen(buf, out, yOut, aOut, false, 0);
        if (aInc > 0.02 && inc >= 0 && inc < n) chosen(buf, inc, yInc, aInc, false, 0);
      } else chosen(buf, nearest, slotName, 1, flash, shx);
      softTop = 0;
      clipBot = 0;
      hits.push({ i: nearest, x0: 0, y0: slotName - 2 * F, x1: cw, y1: slotName + BIG + 2 * F });
    }
    /* ---- words in boxes (0.3.2): a word is never left out for want of room. A box grows to hold its own word, and a
       word at the side that is still too long is cut short with three dots ---- */
    function inkW(mk) { return (mk.right - mk.left + 1) * N; }
    /* the least a box may be for this item: its letters set tight, the space round them, and the padlock */
    function tightBox(it, lockW) { return inkW(mask(it.label, 1, 0)) + 4 * N + lockW; }
    /* a word for room device pixels: {mk, w, dots}, whole when it fits, else its first letters and three dots within
       room + spare; null when not even one letter fits */
    function fitWord(text, room, spare) {
      var mk = mask(text, 1, fitGap(text, 1, hasCJK(text) ? 2 : 1, room, N));
      if (inkW(mk) <= room + spare) return { mk: mk, w: inkW(mk), dots: false };
      var chars = Array.from(String(text));
      for (var n = chars.length - 1; n > 0; n--) {
        if (chars[n - 1] === " ") continue;
        mk = mask(chars.slice(0, n).join(""), 1, 0);
        if (inkW(mk) + 7 * N <= room + spare) return { mk: mk, w: inkW(mk) + 7 * N, dots: true };
      }
      return null;
    }
    function drawWord(buf, text, f, cx, y0, bh, tone) {
      /* a cut word stands on the same line as the whole one, so it does not jump as it rolls into the box */
      var all = f.dots ? mask(text, 1, 0) : f.mk, x = Math.round(cx - f.w / 2);
      var y = y0 + Math.round((bh - (all.bot - all.top + 1) * N) / 2) - all.top * N;
      plotMask(buf, f.mk, x - f.mk.left * N, y, N, flat(tone));
      if (f.dots) picture(buf, ["#.#.#"], x + inkW(f.mk) + 2 * N, y + (cellH() - 3) * N, N, tone, undefined, 1);
    }
    /* the widths of one or two boxes: equal, unless a word needs more than its half; then its box takes the room from
       the other one, and the row may come closer to the screen's edges */
    function boxWidths(g) {
      var its = items(), need = [], over = false, i, w = [];
      for (i = 0; i < its.length; i++) {
        need[i] = tightBox(its[i], its[i].locked ? 9 * N : 0);
        if (need[i] > g.bw) { over = true; need[i] += 2 * N; }
        w[i] = g.bw;
      }
      if (!over) return w;
      var gaps = (its.length - 1) * g.gap, most = cw - 6 * N - gaps, sum = its.length * g.bw, need2 = need[0] + (need[1] || 0);
      if (its.length === 1) return [Math.min(most, need[0])];
      sum = Math.min(most, Math.max(sum, need2));
      var big = need[1] > need[0] ? 1 : 0;
      /* both fit: the long one takes what it needs; else the short one keeps its word and the long one is cut */
      w[big] = need2 <= sum ? need[big] : Math.max(Math.round(sum / 2), sum - need[1 - big]);
      w[1 - big] = sum - w[big];
      return w;
    }
    /* menu "buttons": a box per item; the chosen one is ink with paper letters, the others paper boxes with an ink
       rule (on a light card; ui() turns them round on a dark one); a locked one's letters are a tone fainter, with the
       padlock. ui(0) is the words' tone and ui(3) the ground's, the same as the bar */
    function buttons(buf, shx, flash) {
      var its = items(), g = gridOf(), cur = clampIndex(st.pos), i;
      if (g.carousel) { carousel(buf, g, cur, shx, flash); return; }
      /* one or two items, so one row */
      var ws = boxWidths(g), left = centred(ws[0] + (ws.length > 1 ? g.gap + ws[1] : 0));
      for (i = 0; i < its.length; i++) {
        var bw = ws[i], x0 = left + (i ? ws[0] + g.gap : 0) + (i === cur ? shx : 0);
        var y0 = inkPrev, on = i === cur, y;
        for (y = y0; y < y0 + g.bh && y < ch; y++) {
          if (on || y < y0 + N || y >= y0 + g.bh - N) buf.fill(ui(0), y * cw + Math.max(0, x0), y * cw + Math.min(cw, x0 + bw));
          else {
            buf.fill(ui(0), y * cw + Math.max(0, x0), y * cw + Math.max(0, x0 + N));
            buf.fill(ui(0), y * cw + Math.min(cw, x0 + bw - N), y * cw + Math.min(cw, x0 + bw));
          }
        }
        var it = its[i], lockW = it.locked ? 9 * N : 0;
        var tone = on ? (flash ? ui(2) : ui(3)) : ui(0);
        if (it.locked) tone = on ? ui(2) : ui(1);
        var f = fitWord(it.label, bw - 4 * N - lockW, 0);
        if (f) drawWord(buf, it.label, f, x0 + (bw - lockW) / 2, y0, g.bh, tone);
        if (it.locked) picture(buf, LOCK, x0 + Math.round((bw - lockW) / 2 + (f ? f.w / 2 : 0)) + 2 * N, y0 + Math.round((g.bh - 9 * N) / 2), N, on ? ui(2) : ui(1), undefined, 1);
        hits.push({ i: i, x0: x0, y0: y0, x1: x0 + bw, y1: y0 + g.bh });
      }
    }
    /* the one-row turn of more than two buttons: the chosen one boxed in the middle, the one before it faint on the left
       with an arrow, the one after it on the right; a tap on a side turns to that side, a tap in the middle picks */
    function carousel(buf, g, cur, shx, flash) {
      var its = items(), n = its.length, y0 = inkPrev, y, i, pos = st.pos;
      /* the box is the same for every word that fits it; a longer word has a wider one, which grows and shrinks as
         the row turns, and always leaves the arrows their place */
      function boxOf(it) {
        var w = tightBox(it, 0);
        return w <= g.bw ? g.bw : Math.min(cw - 22 * N, w + 2 * N);
      }
      var lo = boxOf(its[Math.floor(pos)]), hi = boxOf(its[Math.ceil(pos)]);
      var bw = Math.round(lo + (hi - lo) * (pos - Math.floor(pos))), bx = centred(bw);
      var pitch = Math.round(cw / 4 + bw / 4 - 3 * N), sideRoom = Math.round((cw - bw) / 2) - 14 * N;
      turnPitch = Math.round(cw / 4 + g.bw / 4 - 3 * N);
      for (y = y0; y < y0 + g.bh && y < ch; y++) buf.fill(ui(0), y * cw + Math.max(0, bx + shx), y * cw + Math.min(cw, bx + shx + bw));
      function word(it, cx, room, spare, tone) {
        var f = fitWord(it.label, room, spare);
        if (!f) return;   /* no room for even one letter: only the arrow */
        /* a word that uses the spare stands a little nearer the box, clear of its arrow */
        if (f.w > room) cx += cx < cw / 2 ? N : -N;
        drawWord(buf, it.label, f, cx, y0, g.bh, tone);
      }
      /* the words slide under a box that stays put: the one inside the box is in paper, the others faint */
      for (i = Math.max(0, Math.floor(pos) - 1); i <= Math.min(n - 1, Math.ceil(pos) + 1); i++) {
        var off = (i - pos) * pitch, inBox = Math.abs(off) < bw / 2, it = its[i];
        if (Math.abs(off) > pitch * 1.5) continue;
        if (inBox) word(it, cw / 2 + off + shx, boxOf(it) - 4 * N, 0, it.locked || flash ? ui(2) : ui(3));
        else word(it, cw / 2 + off, sideRoom, 2 * N, ui(2));
      }
      var ay = y0 + Math.round((g.bh - 7 * N) / 2), side, x0, x1;
      hits.push({ i: cur, x0: bx, y0: y0, x1: bx + bw, y1: y0 + g.bh });
      for (side = -1; side <= 1; side += 2) {
        var j = cur + side;
        if (j < 0 || j >= n) continue;
        x0 = side < 0 ? 2 * N : bx + bw + 4 * N; x1 = side < 0 ? bx - 4 * N : cw - 2 * N;
        picture(buf, side < 0 ? CURSOR_L : CURSOR, side < 0 ? x0 : x1 - 5 * N, ay, N, ui(1), undefined, 1);
        hits.push({ i: j, x0: x0, y0: y0, x1: x1, y1: y0 + g.bh });
      }
    }
    /* menu "list": every item at once, one row each, the chosen one big with a cursor beside it; no rolling */
    function listMenu(buf, t) {
      var its = items(), n = its.length, shx = 0, flash = false;
      hits = [];
      if (!n) return;
      if (st.shakeT0) {
        var sp = (t - st.shakeT0) / SHAKE_MS;
        if (sp >= 1) st.shakeT0 = 0;
        else shx = Math.round(Math.sin(sp * Math.PI * 5) * 3 * F * (1 - sp));
      }
      if (st.flashT0) { if (t - st.flashT0 >= FLASH_MS) st.flashT0 = 0; else flash = true; }
      clipBot = stripTop;
      if (btns) { buttons(buf, shx, flash); clipBot = 0; return; }
      var cur = clampIndex(st.pos), cu = cursorUnit(S), bw = blockWidth(S);
      var bx = centred(bw), wx = bx + cu * 5 + 3 * N;
      var rows = [], y = inkPrev, i;
      for (i = 0; i < n; i++) {
        var h = (i === cur ? BIG : INK) + 4 * N;
        rows.push({ y: y, h: h });
        if (i === cur) chosen(buf, i, y, 1, flash, shx, wx);
        else label(buf, i, y, 1, wx);
        y += h;
      }
      /* the cursor sits left of the chosen word, centred on its ink */
      var mk = chosenMask(its[cur].label, S), inkH = (mk.bot - mk.top + 1) * F;
      var cy = rows[cur].y + Math.round((BIG - inkH) / 2) + Math.round(inkH / 2);
      picture(buf, CURSOR, bx, Math.round(cy - 7 * cu / 2), cu, ui(0), undefined, 1);
      clipBot = 0;
      /* one box per row, wider than the block so a finger has room (the words' own boxes go) */
      var x0 = bx - 6 * N, x1 = bx + bw + 6 * N;
      hits = [];
      for (i = 0; i < n; i++) hits.push({ i: i, x0: x0, y0: rows[i].y, x1: x1, y1: rows[i].y + rows[i].h });
    }
    /* the bar's live line: a locked item's reason (paper, for a moment), the chosen item's status, or the note */
    function liveLine(buf) {
      var its = items(), it = its[clampIndex(st.pos)], text = o.note, tone = 1;
      if (st.reasonIdx >= 0 && its[st.reasonIdx] && its[st.reasonIdx].reason) { text = its[st.reasonIdx].reason; tone = 0; }
      else if (it && it.status) text = it.status;
      if (!text) return;
      text = String(text);
      var mk = mask(text, 1, fitGap(text, 1, hasCJK(text) ? 2 : 1, cw - 8 * NF, NF));
      plotMask(buf, mk, Math.round((cw - mk.w * NF) / 2) - mk.left * NF, recY - mk.top * NF, NF, flat(ui(tone)));
    }

    var COL32 = CODE.map(function (c) { return (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; });
    function render(t, full) {
      var y0 = full ? 0 : paintTop;
      frame.set(bg.subarray(y0 * cw), y0 * cw);
      menu(frame, t);
      liveLine(frame);
      for (var i = y0 * cw, n = cw * ch; i < n; i++) u32[i] = COL32[frame[i]];
      if (full) ctx2d.putImageData(img, 0, 0);
      else ctx2d.putImageData(img, 0, 0, 0, y0, cw, ch - y0);
    }

    /* ---------- time: still covers sleep; animated covers keep their own capped picture clock ---------- */
    function kick() {
      if (!raf && !dead && !hidden()) raf = requestAnimationFrame(tick);
    }
    function onVisibility() {
      if (hidden()) {
        if (raf !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
        raf = null;
      } else { lastPaintAt = null; kick(); }
    }
    function tick(t) {
      raf = null;
      if (dead || canvas.isConnected === false || hidden()) return;
      /* an animation starts on the frame after it was asked for, on the frames' own clock */
      t = t || 1e-3;
      var painted = false;
      if (hasPaint()) {
        if (animationStart === null) animationStart = t;
        var fps = o.art.fps > 0 ? o.art.fps : 30;
        if (lastPaintAt === null || t - lastPaintAt >= 1000 / fps) {
          o.art.paint(o.art.px, Math.max(0, (t - animationStart) / 1000));
          painted = true;
          lastPaintAt = t;
          scene();
          fullNext = true;
        }
      }
      if (st.moving && st.t0 === null) st.t0 = t;
      if (st.flashT0 === -1) st.flashT0 = t;
      if (st.shakeT0 === -1) st.shakeT0 = t;
      if (st.moving) {
        var p = (t - st.t0) / st.dur;
        if (p >= 1) { st.pos = st.to; st.moving = false; }
        else st.pos = st.from + (st.to - st.from) * (1 - Math.pow(1 - p, 3));
      }
      if (hasPaint() && !painted && !st.moving && !st.shakeT0 && !st.flashT0 && !st.drag &&
          !fullNext) {
        kick();
        return;
      }
      render(t, fullNext);
      fullNext = false;
      if (st.moving || st.shakeT0 || st.flashT0 || hasPaint()) kick();
    }

    function moved(i) { if (i !== st.seen) { st.seen = i; if (o.onMove) o.onMove(i); } }
    function rollTo(target) {
      if (!items().length) return false;
      target = clampIndex(target);
      var d = target - current();
      if (d === 0) return false;
      st.from = st.pos; st.to = target; st.dir = d > 0 ? 1 : -1;
      st.t0 = null; st.dur = ROLL_MS * Math.min(1.9, Math.abs(d)); st.moving = true;
      moved(target);
      kick();
      return true;
    }
    /* a list has no roll: the cursor moves at once */
    function jumpTo(target) {
      if (!items().length) return false;
      target = clampIndex(target);
      var d = target - current();
      if (d === 0) return false;
      st.pos = st.from = st.to = target;
      st.dir = d > 0 ? 1 : -1;
      st.t0 = null; st.moving = false;
      moved(target);
      kick();
      return true;
    }
    function pick(i) {
      var it = items()[i];
      if (!it) return;
      if (st.moving) { st.pos = st.to; st.moving = false; }
      if (it.locked) {
        /* a shake, and the reason on the bar for a moment */
        st.shakeT0 = -1;
        st.reasonIdx = i;
        if (st.reasonTimer) clearTimeout(st.reasonTimer);
        st.reasonTimer = setTimeout(function () { st.reasonIdx = -1; st.reasonTimer = null; fullNext = true; kick(); }, REASON_MS);
        kick();
        if (o.onLocked) o.onLocked(i);
        return;
      }
      st.flashT0 = -1;
      kick();
      if (o.onPick) o.onPick(i);
    }
    function press(b) {
      if (dead) return false;
      if (b === "up" || b === "down") {
        var to = current() + (b === "down" ? 1 : -1);
        if (list && !rolls()) jumpTo(to); else rollTo(to);
        return true;
      }
      if (btns && (b === "left" || b === "right")) {
        var lr = current() + (b === "right" ? 1 : -1);
        if (rolls()) rollTo(lr); else jumpTo(lr);
        return true;
      }
      if (b === "a" || b === "start") { pick(current()); return true; }
      return false;
    }

    /* ---------- touch, in the canvas's own pixels ---------- */
    function at(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (cw / r.width), y: (e.clientY - r.top) * (ch / r.height) };
    }
    /* more than two buttons turn in one row; they roll there unless the app asks for roll: false */
    function turning() { return btns && items().length > 2; }
    function rolls() { return turning() && o.roll !== false; }
    function onDown(e) {
      if (!ready) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
      var p = at(e);
      st.drag = { x: p.x, y: p.y, start: current(), moved: false };
    }
    function onMoveP(e) {
      var d = st.drag;
      if (!d) return;
      if (turning()) {
        /* a finger dragged left or right turns the row, like the drum's up and down */
        var dx = at(e).x - d.x;
        if (!d.moved && Math.abs(dx) > 6 * dpr) d.moved = true;
        if (!d.moved) return;
        st.moving = false;
        st.dir = dx < 0 ? 1 : -1;
        st.pos = Math.max(0, Math.min(items().length - 1, d.start - dx / turnPitch));
        moved(clampIndex(st.pos));
        kick();
        return;
      }
      var dy = at(e).y - d.y;
      if (!d.moved && Math.abs(dy) > 6 * dpr) d.moved = true;
      if (!d.moved || list) return;
      st.moving = false;
      st.dir = dy < 0 ? 1 : -1;
      st.pos = Math.max(0, Math.min(items().length - 1, d.start - dy / (BIG * 1.1)));
      moved(clampIndex(st.pos));
      kick();
    }
    function onUp(e) {
      var d = st.drag;
      if (!d) return;
      st.drag = null;
      if (!d.moved) {
        var p = at(e);
        for (var i = 0; i < hits.length; i++) {
          var r = hits[i];
          if (p.x < r.x0 || p.x > r.x1 || p.y < r.y0 || p.y > r.y1) continue;
          if (r.i === current()) pick(r.i); else if (list && !rolls()) jumpTo(r.i); else rollTo(r.i);
          return;
        }
        return;
      }
      if (list && !turning()) return;   /* a list does not drag */
      /* let go: the menu settles on the nearest item */
      var target = clampIndex(st.pos);
      st.from = st.pos; st.to = target; st.dir = target >= st.pos ? 1 : -1;
      st.t0 = null; st.dur = ROLL_MS; st.moving = true;
      moved(target);
      kick();
    }
    function onResize() {
      if (dead) return;
      if (canvas.isConnected === false) { removeEventListener("resize", onResize); return; }
      layout(); fullNext = true; kick();
    }
    function onCancel() { st.drag = null; }
    /* the screen is going: the resize and pointer listeners and any queued frame go with it, and nothing that
       arrives late can draw into a canvas the app has dropped */
    function destroy() {
      if (dead) return;
      dead = true;
      removeEventListener("resize", onResize);
      if (visibilityListening && typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
      visibilityListening = false;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMoveP);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
      raf = null;
      if (st.reasonTimer) { clearTimeout(st.reasonTimer); st.reasonTimer = null; }
      st.drag = null;
    }

    set(opts || {});
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMoveP);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onCancel);
    addEventListener("resize", onResize);
    ready = true;
    syncVisibility();
    /* an animated cover is painted before its first frame too, so the unpainted picture never shows */
    if (hasPaint()) o.art.paint(o.art.px, 0);
    layout();
    render(0, true);
    fullNext = false;
    if (hasPaint()) kick();

    return {
      press: press,
      set: set,
      index: current,
      redraw: function () { if (dead) return; layout(); fullNext = true; kick(); },
      /* where a tap reaches item i on the last frame, in CSS pixels of the canvas, or null when it has no place there
         (a drum shows only the chosen item and its two neighbours); for tests and tutorials that tap the menu */
      box: function (i) {
        for (var k = hits.length - 1; k >= 0; k--) {
          var r = hits[k];
          if (r.i !== i) continue;
          return { x: r.x0 / dpr, y: r.y0 / dpr, w: (r.x1 - r.x0) / dpr, h: (r.y1 - r.y0) / dpr };
        }
        return null;
      },
      destroy: destroy
    };
  }

  /* the font data the app's block handed in, so the app's own canvas screens draw the same letters (0.3.1) */
  function fontData() { return FONT; }
  return { VERSION: VERSION, font: font, fontData: fontData, mount: mount };
})();
if (typeof window !== "undefined") window.LoTitle = LoTitle;
