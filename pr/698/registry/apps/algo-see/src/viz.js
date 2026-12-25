/* The pictures: a frame of src/algos.js drawn on the lo-learn screen (bars or boxes), the slide from one frame to
   the next, the big-O race, and the few still pictures the lesson cards use. Everything is drawn in the four tones
   into the screen's LCD buffer through the surface sdk/lo-learn.js gives (s.rect, s.frame, s.dither, s.text ...).
   Numbers use lopix12 (the app's font block); indices, pointer names and chart labels the phone's font, small and
   typed at the device's resolution, since a second lopix12 line would not fit under a row of eight boxes on the
   smallest screen. */
var Viz = (function () {
  "use strict";
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;

  /* ---- small labels: pointer names, indexes, a chart's names and numbers ----
     Typed in the phone's own font at the device's resolution (lo-learn's fineText), size LCD rows tall, so "max",
     "lo" or "n log n" read as smooth letters, not as blocks of a 3 x 5 bitmap blown up two or three times (owner,
     2026-12-11). y is where a 5-row line used to start: the 7-row box starts a row above it. */
  var SMALL = 7;
  function smallW(s, str, size) { return Math.ceil(s.fineMeasure(String(str), size || SMALL)); }
  function small(s, str, x, y, t, size) {
    var n = size || SMALL;
    s.fineText(String(str), Math.round(x), Math.round(y) - Math.round((n - 5) / 2), t, n);
  }
  /* the biggest size, from max down to 5, at which str is no wider than w */
  function smallFit(s, str, w, max) {
    for (var n = max || SMALL; n > 5; n--) if (smallW(s, str, n) <= w) return n;
    return 5;
  }

  /* ---- where each box of a frame sits ---- */
  /* boxes: square cells with the number inside; bars: columns as tall as the number, the number under them.
     g = {n, cw, gap, x0, rowY, rowH, bY, base, unit} */
  function geom(s, r, f, mode) {
    var n = Math.max(1, f.a.length), gap = n > 9 ? 1 : 2;
    var cw = Math.max(8, Math.min(mode === "bars" ? 18 : 20, Math.floor((r.w - gap * (n - 1)) / n)));
    var x0 = r.x + Math.floor((r.w - (n * cw + (n - 1) * gap)) / 2);
    var g = { n: n, cw: cw, gap: gap, x0: x0, mode: mode };
    var ptrH = 9, two = !!f.b;
    if (mode === "bars") {
      /* the tallest number fills the room above its label; every bar keeps at least 4 rows */
      var max = 1;
      f.a.forEach(function (it) { if (it && it.v > max) max = it.v; });
      g.max = Math.max(max, 20);
      g.base = r.y + r.h - ptrH - 14;         /* the bars stand on this row; their numbers below it */
      g.unit = (g.base - r.y - 4) / g.max;
      g.rowY = r.y; g.rowH = g.base - r.y;
    } else {
      var bh = Math.min(cw, 20);
      var block = two ? bh * 2 + 10 + ptrH : bh + ptrH + 4;
      var top = r.y + Math.max(0, Math.floor((r.h - block) / 2));
      g.rowY = top; g.rowH = bh;
      g.bY = top + bh + 10 + ptrH;
    }
    return g;
  }
  function cellX(g, i) { return g.x0 + i * (g.cw + g.gap); }
  /* the box a tap on index i should hit (whole column, generous for a thumb) */
  function cellRect(g, i) {
    if (g.mode === "bars") return { x: cellX(g, i) - Math.floor(g.gap / 2), y: g.rowY, w: g.cw + g.gap, h: g.base - g.rowY + 14 };
    return { x: cellX(g, i) - Math.floor(g.gap / 2), y: g.rowY - 4, w: g.cw + g.gap, h: g.rowH + 8 };
  }

  /* every item's place in a frame, by id: {x, y, row} */
  function places(g, f) {
    var out = {};
    f.a.forEach(function (it, i) { if (it) out[it.id] = { x: cellX(g, i), y: g.rowY, row: 0, i: i }; });
    if (f.b) f.b.forEach(function (it, i) { if (it) out[it.id] = { x: cellX(g, i), y: g.bY, row: 1, i: i }; });
    return out;
  }

  /* how a box looks for a tag: [face, edge, letters, dithered] */
  var LOOK = {
    "": [PAPER, INK, INK], cmp: [INK, INK, PAPER], key: [DARK, INK, PAPER], piv: [INK, INK, PAPER],
    min: [MID, INK, INK], best: [MID, INK, INK], done: [MID, DARK, INK], found: [INK, INK, PAPER],
    out: [PAPER, MID, MID, true]
  };
  function box(s, x, y, w, h, val, tag, scale) {
    var L = LOOK[tag] || LOOK[""];
    s.rect(x, y, w, h, L[0]);
    if (L[3]) s.dither(x + 1, y + 1, w - 2, h - 2, MID);
    s.frame(x, y, w, h, L[1], tag === "min" || tag === "best" ? 2 : 1);
    var str = String(val), k = scale || 1, tw = s.measure(str, k);
    if (tw <= w - 2) s.text(str, x + Math.floor((w - tw) / 2) + (w - tw) % 2, y + Math.floor((h - 13 * k) / 2) + 1, L[2], k);
    else { var n = smallFit(s, str, w - 1, Math.min(SMALL, h - 2)); small(s, str, x + Math.floor((w - smallW(s, str, n)) / 2), y + Math.floor((h - 5) / 2), L[2], n); }
    if (tag === "found") s.corners({ x: x, y: y, w: w, h: h });
  }
  function bar(s, g, x, y0, val, tag) {
    var h = Math.max(4, Math.round(val * g.unit)), top = g.base - h, w = g.cw;
    var face = { "": DARK, cmp: INK, key: PAPER, piv: INK, min: PAPER, best: PAPER, done: MID, found: INK, out: PAPER }[tag || ""];
    if (face === undefined) face = DARK;
    var lift = y0 - g.rowY;                     /* a bar on its way (the swap's hop) */
    top += lift;
    s.rect(x, top, w, h, face);
    if (tag === "out") { s.dither(x, top, w, h, MID); }
    else if (tag === "key" || tag === "min" || tag === "best") { s.frame(x, top, w, h, INK, tag === "key" ? 1 : 2); if (tag === "key") s.dither(x + 2, top + 2, w - 4, h - 4, MID); }
    else if (tag === "done") s.frame(x, top, w, h, DARK);
    if (tag === "piv") { for (var q = 2; q < h - 1; q += 3) s.rect(x + 2, top + q, w - 4, 1, PAPER); }
    if (tag === "found") s.corners({ x: x, y: top, w: w, h: h });
    /* the number under the bar (it stays put while the bar hops) */
    var str = String(val), tw = s.measure(str, 1), ny = g.base + 1 + lift;
    if (tw <= w + g.gap) s.text(str, x + Math.floor((w - tw) / 2), ny, tag === "out" ? MID : INK, 1);
    else { var n2 = smallFit(s, str, w + g.gap); small(s, str, x + Math.floor((w - smallW(s, str, n2)) / 2), ny + 4, tag === "out" ? MID : INK, n2); }
  }

  /* ---- a frame, or the slide between two frames (t from 0 to 1) ---- */
  function draw(s, r, prev, f, t, mode) {
    if (f.kind === "race") return race(s, r, f, prev && prev.kind === "race" ? prev : null, t);
    var g = geom(s, r, f, mode), pos = places(g, f), old = prev && t < 1 ? places(geom(s, r, prev, mode), prev) : null;
    var e = t < 1 ? ease(t) : 1, i;
    /* the empty boxes first (a hole the merge left, the free box at the end of an array) */
    if (mode !== "bars") {
      f.a.forEach(function (it, k) { if (!it) dashed(s, cellX(g, k), g.rowY, g.cw, g.rowH); });
      if (f.b) f.b.forEach(function (it, k) { if (!it) dashed(s, cellX(g, k), g.bY, g.cw, g.rowH); });
    } else {
      s.rect(g.x0 - 2, g.base, g.n * (g.cw + g.gap) - g.gap + 4, 1, DARK);
    }
    /* the pivot's line across the bars: every bar above it is bigger */
    if (mode === "bars") for (i = 0; i < f.a.length; i++) if (f.mk[i] === "piv" && f.a[i]) {
      var py = g.base - Math.max(4, Math.round(f.a[i].v * g.unit));
      for (var px = g.x0 - 2; px < g.x0 + g.n * (g.cw + g.gap); px += 2) s.dot(px, py, INK);
    }
    /* an item made as a copy of another (it.src) starts where that one was */
    function was(it) { return old ? old[it.id] || (it.src !== undefined ? old[it.src] : null) : null; }
    function at(it) {
      var p = pos[it.id], q = was(it);
      if (!q) return { x: p.x, y: old ? p.y - Math.round((1 - e) * 8) : p.y };
      var dx = p.x - q.x, x = Math.round(q.x + dx * e), y = Math.round(q.y + (p.y - q.y) * e);
      /* two boxes changing places hop over each other: the one going right hops up, the other ducks */
      if (q.row === p.row && dx !== 0) y -= Math.round(Math.sin(Math.PI * e) * Math.min(mode === "bars" ? 6 : 10, Math.abs(dx) / 2)) * (dx > 0 ? 1 : -1) * (mode === "bars" ? 1 : 1);
      return { x: x, y: y };
    }
    /* moving items are drawn last, so they pass over the still ones */
    var still = [], moving = [];
    function collect(list, row, tags) {
      list.forEach(function (it, k) {
        if (!it) return;
        var q = was(it), p = pos[it.id];
        var job = { it: it, tag: tags[k] || "", row: row };
        if (q && (q.x !== p.x || q.y !== p.y)) moving.push(job); else still.push(job);
      });
    }
    collect(f.a, 0, f.mk);
    if (f.b) collect(f.b, 1, f.bk || {});
    still.concat(moving).forEach(function (j) {
      var p = at(j.it);
      if (mode === "bars") bar(s, g, p.x, p.y, j.it.v, j.tag);
      else box(s, p.x, p.y, g.cw, g.rowH, j.it.v, j.tag);
    });
    /* brackets and pointers under the main row */
    var under = mode === "bars" ? g.base + 14 : g.rowY + g.rowH + 2;
    if (f.rng) bracket(s, g, f.rng, under, DARK);
    if (f.rng2) bracket(s, g, f.rng2, under, DARK);
    (f.ptr || []).forEach(function (p) {
      if (p.i < 0 || p.i >= g.n) return;
      var cx = cellX(g, p.i) + Math.floor(g.cw / 2), y = under + (f.rng || f.rng2 ? 2 : 0);
      s.dot(cx, y, INK); s.rect(cx - 1, y + 1, 3, 1, INK);
      small(s, p.t, cx - Math.floor(smallW(s, p.t) / 2), y + 4, INK);
    });
    return g;
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function dashed(s, x, y, w, h) {
    for (var i = 0; i < w; i += 2) { s.dot(x + i, y, MID); s.dot(x + i, y + h - 1, MID); }
    for (var j = 0; j < h; j += 2) { s.dot(x, y + j, MID); s.dot(x + w - 1, y + j, MID); }
  }
  function bracket(s, g, rng, y, t) {
    var x0 = cellX(g, rng[0]), x1 = cellX(g, rng[1]) + g.cw - 1;
    s.rect(x0, y, x1 - x0 + 1, 1, t);
    s.rect(x0, y - 2, 1, 2, t); s.rect(x1, y - 2, 1, 2, t);
  }

  /* ---- the race: five ways to grow, one bar each, for one n ---- */
  var RACE_NAMES = ["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n\u00b2)"];
  var RACE_TONES = [MID, DARK, DARK, INK, INK];
  function race(s, r, f, prev, t) {
    var rows = 5, i, sz = r.h >= 150 ? 10 : 8;
    /* the names in one column, as wide as the widest; the bars share one scale: 64 steps reach the edge, more
       run off it with a torn end and the count written on the bar */
    var nameW = 0;
    RACE_NAMES.forEach(function (nm) { nameW = Math.max(nameW, smallW(s, nm, sz)); });
    nameW += 4;
    var axisH = sz + 3, gap = 3, rh = Math.max(8, Math.min(sz >= 10 ? 22 : 14, Math.floor((r.h - axisH - gap * (rows - 1)) / rows)));
    var top = r.y + Math.max(0, Math.floor((r.h - axisH - rows * rh - gap * (rows - 1)) / 2));
    var x0 = r.x + nameW, room = r.w - nameW - 1, full = 64;
    var e = prev && t < 1 ? ease(t) : 1;
    /* faint lines every quarter of the scale, so a bar's length can be read */
    for (var q = 1; q <= 4; q++) {
      var gx = x0 + Math.round(room * q / 4) - (q === 4 ? 1 : 0);
      for (var gy = top; gy < top + rows * (rh + gap) - gap; gy += 2) s.dot(gx, gy, MID);
    }
    s.rect(x0, top, 1, rows * (rh + gap) - gap, INK);
    for (i = 0; i < rows; i++) {
      var y = top + i * (rh + gap), nm = RACE_NAMES[i], ty = y + Math.floor((rh - sz) / 2);
      s.fineText(nm, r.x + nameW - 4 - smallW(s, nm, sz), ty, INK, sz);
      var now = Algos.steps(i, f.n), was = prev ? Algos.steps(i, prev.n) : now;
      var val = was + (now - was) * e, w = Math.max(1, Math.round(Math.min(1, val / full) * room));
      var bh = rh - 2, by = y + 1;
      s.rect(x0 + 1, by, w, bh, RACE_TONES[i]);
      if (i === 3) s.dither(x0 + 2, by + 1, w - 2, bh - 2, DARK);
      if (val > full) {
        /* past the edge: the bar runs off the screen, with a torn end */
        for (var k = 0; k < bh; k += 2) s.rect(x0 + room - 3 + (k % 4 ? 1 : 0), by + k, 4, 1, PAPER);
      }
      var str = String(Math.round(val)), tw = smallW(s, str, sz);
      if (w + tw + 4 <= room) s.fineText(str, x0 + w + 4, ty, INK, sz);
      else {
        /* the count on the bar itself, on a paper patch so it reads on every tone */
        var px = x0 + room - tw - 8;
        s.rect(px - 2, by + 1, tw + 4, bh - 2, PAPER);
        s.fineText(str, px, ty, INK, sz);
      }
    }
    /* the axis under the bars: n now */
    var ny = top + rows * (rh + gap) - gap + 2, lab = "n = " + f.n;
    s.rect(x0, ny, room, 1, DARK);
    s.fineText(lab, x0 + room - smallW(s, lab, sz), ny + 2, INK, sz);
    return null;
  }

  /* ---- still pictures for the cards ---- */
  function pic(s, r, name) {
    if (name === "recipe") return recipe(s, r);
    if (name === "growth") return growth(s, r);
    if (name === "book") return book(s, r);
    if (name === "hand") return hand(s, r);
    if (name === "split") return split(s, r);
  }
  /* a recipe card: numbered steps, a pot beside it */
  function recipe(s, r) {
    var w = Math.min(84, Math.floor(r.w * 0.55)), h = Math.min(r.h - 4, 72), x = r.x + Math.floor((r.w - w - 44) / 2), y = r.y + Math.floor((r.h - h) / 2);
    s.rect(x + 3, y + 3, w, h, DARK);
    s.rect(x, y, w, h, PAPER); s.frame(x, y, w, h, INK);
    var rows = Math.min(4, Math.floor((h - 8) / 15));
    for (var i = 0; i < rows; i++) {
      var ly = y + 6 + i * 15;
      s.rect(x + 5, ly, 9, 9, INK);
      small(s, String(i + 1), x + 7, ly + 2, PAPER);
      s.rect(x + 18, ly + 2, w - 26 - (i % 2) * 14, 2, DARK);
      s.rect(x + 18, ly + 6, w - 40 + (i % 3) * 6, 1, MID);
    }
    /* the pot */
    var px = x + w + 10, py = y + Math.floor(h / 2) - 4;
    s.rect(px, py, 30, 20, INK); s.rect(px + 2, py + 2, 26, 16, DARK);
    s.rect(px - 4, py + 3, 4, 3, INK); s.rect(px + 30, py + 3, 4, 3, INK);
    s.rect(px - 2, py - 3, 34, 3, INK);
    for (var k = 0; k < 3; k++) for (var j = 0; j < 8; j += 2) s.dot(px + 8 + k * 7 + (j % 4 ? 1 : 0), py - 6 - j, MID);
  }
  /* steps against n: the five growths as true curves for n from 1 to 10, cut at the top; each named at its end */
  function growth(s, r) {
    var names = ["1", "log n", "n", "n log n", "n\u00b2"], tones = [MID, MID, DARK, DARK, INK], sz = r.h >= 150 ? 9 : 7;
    var labW = smallW(s, "n log n", sz) + 3;
    var w = Math.min(r.w - 4 - labW, 120), h = Math.min(r.h - 6 - sz, Math.max(86, Math.round(w * 0.9)));
    var x = r.x + Math.floor((r.w - w - labW) / 2), y = r.y + Math.floor((r.h - h - sz) / 2);
    var N = 10, TOP = 30;
    function lg(n) { return Math.log(n) / Math.LN2; }
    var fns = [function () { return 1; }, function (n) { return lg(n); }, function (n) { return n; },
      function (n) { return n * lg(n); }, function (n) { return n * n; }];
    s.rect(x, y, 1, h, INK); s.rect(x, y + h - 1, w, 1, INK);
    function at(v) { return Math.round(y + h - 2 - Math.min(1, v / TOP) * (h - 3)); }
    var ends = [];
    fns.forEach(function (fn, k) {
      var last = null, endY = null, endX = null;
      for (var i = 0; i < w - 1; i++) {
        var n = 1 + (N - 1) * i / (w - 2), v = fn(n), vy = at(v);
        if (last !== null) { var a = Math.min(last, vy), b = Math.max(last, vy); for (var q = a; q <= b; q++) s.dot(x + 1 + i, q, tones[k]); }
        else s.dot(x + 1 + i, vy, tones[k]);
        if (k >= 3) s.dot(x + 1 + i, vy - 1, tones[k]);
        endX = x + 1 + i; endY = vy; last = vy;
        if (v >= TOP) break;
      }
      ends.push({ k: k, x: endX, y: endY });
    });
    /* the names: by the end of each curve, moved up past any name already there */
    ends.sort(function (p, q) { return q.y - p.y; });
    var put = [];
    ends.forEach(function (p) {
      var nw = smallW(s, names[p.k], sz), lx = p.x + 3;
      if (lx + nw > r.x + r.w) lx = p.x - nw - 2;
      var ly = Math.min(p.y - Math.floor(sz / 2), y + h - sz - 2), moved = true;
      while (moved) {
        moved = false;
        put.forEach(function (o) { if (lx < o.x + o.w && lx + nw > o.x && ly < o.y + sz + 1 && ly + sz + 1 > o.y) { ly = o.y - sz - 1; moved = true; } });
      }
      ly = Math.max(r.y, ly);
      put.push({ x: lx, y: ly, w: nw });
      s.fineText(names[p.k], lx, ly, p.k === 4 ? INK : DARK, sz);
    });
    /* the axis's name, under its far end when the panel has the room */
    if (y + h + 1 + sz <= r.y + r.h) s.fineText("n \u2192", x + w - smallW(s, "n \u2192", sz), y + h + 1, DARK, sz);
  }
  /* an open dictionary, a finger in the middle */
  function book(s, r) {
    var w = Math.min(r.w - 10, 120), h = Math.min(r.h - 8, 70), x = r.x + Math.floor((r.w - w) / 2), y = r.y + Math.floor((r.h - h) / 2);
    var half = Math.floor(w / 2);
    s.rect(x + 2, y + 3, w, h, DARK);
    s.rect(x, y, w, h, PAPER); s.frame(x, y, w, h, INK);
    s.rect(x + half, y, 1, h, INK);
    for (var i = 0; i < 6; i++) {
      s.rect(x + 6, y + 8 + i * 9, half - 12 - (i % 3) * 5, 2, MID);
      s.rect(x + half + 6, y + 8 + i * 9, half - 12 - ((i + 1) % 3) * 5, 2, MID);
    }
    /* page edges thinning out on both sides */
    for (var k = 1; k < 4; k++) { s.rect(x - k * 2, y + k, 1, h - k, DARK); s.rect(x + w - 1 + k * 2, y + k, 1, h - k, DARK); }
    /* the finger pointing at the middle line */
    var fx = x + half + 4, fy = y + h - 22;
    s.rect(fx, fy, 6, 22, INK); s.rect(fx + 1, fy + 1, 4, 20, PAPER);
    s.rect(fx + 6, fy + 10, 10, 12, INK); s.rect(fx + 7, fy + 11, 8, 10, PAPER);
  }
  /* a hand of cards: four in order, one held up above them */
  function hand(s, r) {
    var k = r.h >= 90 && r.w >= 150 ? 1.4 : 1, cw = Math.round(22 * k), ch = Math.round(30 * k), step = Math.round(24 * k);
    var vals = [2, 5, 8, 11], x = r.x + Math.floor((r.w - (3 * step + cw)) / 2), y = r.y + Math.max(Math.round(20 * k), Math.floor((r.h - ch) / 2) + Math.round(8 * k));
    vals.forEach(function (v, i) {
      var cx = x + i * step;
      s.rect(cx, y, cw, ch, INK); s.rect(cx + 1, y + 1, cw - 2, ch - 2, PAPER);
      s.text(String(v), cx + 3, y + 3, INK, 1);
    });
    /* the new card, lifted, with a gap where it will go */
    var nx = x + 2 * step - Math.round(6 * k), ny = y - Math.round(20 * k);
    s.rect(nx + 2, ny + 2, cw, ch, DARK);
    s.rect(nx, ny, cw, ch, INK); s.rect(nx + 1, ny + 1, cw - 2, ch - 2, MID);
    s.text("6", nx + 3, ny + 3, INK, 1);
    for (var q = 0; q < 5; q++) s.dot(nx + cw + 4 + q * 2, ny + 14 + q * 2, INK);
  }
  /* eight boxes halved down to ones */
  function split(s, r) {
    var vals = [7, 2, 9, 4, 3, 8, 6, 1], levels = 4, n = 8;
    var bw = Math.max(10, Math.min(16, Math.floor((r.w - 16) / n))), lh = Math.max(14, Math.min(20, Math.floor(r.h / levels)));
    var top = r.y + Math.floor((r.h - levels * lh) / 2) + 2;
    for (var lv = 0; lv < levels; lv++) {
      var parts = Math.pow(2, lv), size = n / parts, gapBetween = lv === 0 ? 0 : 6, total = n * bw + (parts - 1) * gapBetween;
      var x = r.x + Math.floor((r.w - total) / 2), y = top + lv * lh;
      for (var p = 0; p < parts; p++) for (var k = 0; k < size; k++) {
        var i = p * size + k, bx = x + i * bw + p * gapBetween;
        s.rect(bx, y, bw - 1, lh - 6, lv === levels - 1 ? MID : PAPER);
        s.frame(bx, y, bw - 1, lh - 6, INK);
        small(s, String(vals[i]), bx + Math.floor((bw - 1 - smallW(s, String(vals[i]))) / 2), y + Math.floor((lh - 6 - 5) / 2), INK);
      }
    }
  }

  return { draw: draw, geom: geom, cellRect: cellRect, cellX: cellX, pic: pic, small: small, smallW: smallW, smallFit: smallFit, box: box, ease: ease,
    dashed: dashed, LOOK: LOOK };
})();
