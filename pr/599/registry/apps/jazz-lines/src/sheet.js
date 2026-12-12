/* 爵士乐句 / Jazz Lines: the line on standard notation, on tab, or both, drawn as SVG in the four tones. Guitar is
   written an octave above how it sounds, as in every guitar book. Bars wrap to the width; each note gets a column
   marker the app lights while it plays. Black keys are spelled as flats (the lessons are in flat keys and C).
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Sheet = (function () {
  "use strict";
  var INK = "#1f2a14", DARK = "#4a5a32", MID = "#7d8a58", PAPER = "#a3ad7e";
  var NS = "http://www.w3.org/2000/svg";
  /* pitch class -> [letter index C=0..B=6, accidental -1 | 0] */
  var SPELL = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  var LS = 7, TS = 9;                 /* staff and tab line spacing */
  var E4 = 4 * 7 + 2;                 /* the diatonic step of the staff's bottom line */

  function el(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name), k;
    for (k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function stepOf(written) {
    var sp = SPELL[written % 12];
    return { step: (Math.floor(written / 12) - 1) * 7 + sp[0], acc: sp[1] };
  }

  /* band: from Band.make. view: "both" | "tab" | "staff". width: px. Returns {svg, marks: [rect per note]}. */
  function draw(svg, band, view, width) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var showStaff = view !== "tab", showTab = view !== "staff";
    var left = 40, right = 6, perRow = Math.max(1, Math.floor((width - left - right) / 150));
    var barW = (width - left - right) / perRow, pad = 12, beatW = (barW - 2 * pad) / 4;
    var staffH = showStaff ? 34 + 4 * LS + 26 : 0, tabH = showTab ? 5 * TS + 18 : 0, rowH = 16 + staffH + tabH + 10;
    var rows = Math.ceil(band.bars.length / perRow), marks = [];
    svg.setAttribute("width", width);
    svg.setAttribute("height", rows * rowH);
    svg.setAttribute("viewBox", "0 0 " + width + " " + rows * rowH);
    el("rect", { x: 0, y: 0, width: width, height: rows * rowH, fill: PAPER }, svg);

    var layers = { marks: el("g", {}, svg), lines: el("g", { stroke: INK, "stroke-width": 1 }, svg), ink: el("g", { fill: INK }, svg) };

    for (var r = 0; r < rows; r++) {
      var y0 = r * rowH, staffTop = y0 + 16 + 34, tabTop = y0 + 16 + staffH + 8;
      var x0 = left, x1 = left + Math.min(perRow, band.bars.length - r * perRow) * barW;
      if (showStaff) {
        for (var i = 0; i < 5; i++) el("line", { x1: x0 - 36, x2: x1, y1: staffTop + i * LS, y2: staffTop + i * LS }, layers.lines);
        el("text", { x: x0 - 37, y: staffTop + 4 * LS + 5, "font-size": 38, "font-family": "serif" }, layers.ink, "𝄞");
        if (r === 0) {
          el("text", { x: x0 - 8, y: staffTop + LS * 2 - 1, "font-size": 13, "font-weight": "bold", "font-family": "serif", "text-anchor": "middle" }, layers.ink, "4");
          el("text", { x: x0 - 8, y: staffTop + LS * 4 - 1, "font-size": 13, "font-weight": "bold", "font-family": "serif", "text-anchor": "middle" }, layers.ink, "4");
        }
        vbar(x0 - 36, staffTop, staffTop + 4 * LS);
      }
      if (showTab) {
        for (i = 0; i < 6; i++) el("line", { x1: x0 - 36, x2: x1, y1: tabTop + i * TS, y2: tabTop + i * TS }, layers.lines);
        ["T", "A", "B"].forEach(function (c, k) {
          el("text", { x: x0 - 26, y: tabTop + 13 + k * 13, "font-size": 11, "font-weight": "bold", "text-anchor": "middle", "font-family": "monospace" }, layers.ink, c);
        });
        vbar(x0 - 36, tabTop, tabTop + 5 * TS);
      }
      for (var c = 0; c < perRow && r * perRow + c < band.bars.length; c++) {
        var bx = x0 + (c + 1) * barW;
        var last = r * perRow + c === band.bars.length - 1;
        if (showStaff) vbar(bx, staffTop, staffTop + 4 * LS, last);
        if (showTab) vbar(bx, tabTop, tabTop + 5 * TS, last);
        el("text", { x: x0 + c * barW + pad - 4, y: y0 + 14, "font-size": 13, "font-weight": "bold", "font-family": "monospace" }, layers.ink, band.bars[r * perRow + c].chord);
      }
    }

    function vbar(x, ya, yb, end) {
      el("line", { x1: x, x2: x, y1: ya, y2: yb }, layers.lines);
      if (end) el("rect", { x: x - 3, y: ya, width: 3, height: yb - ya }, layers.ink);
    }

    var accSeen = {};
    band.notes.forEach(function (n, idx) {
      var b = n.bar, r = Math.floor(b / perRow), c = b % perRow, y0 = r * rowH;
      var staffTop = y0 + 16 + 34, tabTop = y0 + 16 + staffH + 8;
      var x = left + c * barW + pad + (n.beat - b * 4) * beatW + 4;
      if (!accSeen[b]) accSeen[b] = {};
      var top = showStaff ? staffTop - 30 : tabTop - 6, bottom = showTab ? tabTop + 5 * TS + 6 : staffTop + 4 * LS + 24;
      marks[idx] = el("rect", { x: x - 7, y: top, width: 14, height: bottom - top, fill: MID, visibility: "hidden" }, layers.marks);
      if (showStaff) staffNote(n, x, staffTop, accSeen[b]);
      if (showTab && !n.rest) {
        var ty = tabTop + (n.string - 1) * TS, label = String(n.f);
        el("rect", { x: x - (label.length > 1 ? 7 : 4), y: ty - 6, width: label.length > 1 ? 14 : 8, height: 12, fill: PAPER }, layers.ink);
        el("text", { x: x, y: ty + 4, "font-size": 11, "text-anchor": "middle", "font-family": "monospace", "font-weight": "bold" }, layers.ink, label);
      }
    });

    function staffNote(n, x, top, seen) {
      var bottomLine = top + 4 * LS, ink = layers.ink;
      if (n.rest) { rest(n.dur, x, top); return; }
      var w = stepOf(n.midi + 12), y = bottomLine - (w.step - E4) * LS / 2;
      /* ledger lines */
      for (var s = E4 - 2; s >= w.step; s -= 2) el("line", { x1: x - 7, x2: x + 7, y1: bottomLine - (s - E4) * LS / 2, y2: bottomLine - (s - E4) * LS / 2, stroke: INK }, ink);
      for (s = E4 + 10; s <= w.step; s += 2) el("line", { x1: x - 7, x2: x + 7, y1: bottomLine - (s - E4) * LS / 2, y2: bottomLine - (s - E4) * LS / 2, stroke: INK }, ink);
      /* accidentals, remembered to the end of the bar */
      var had = seen[w.step] || 0;
      if (w.acc !== had) {
        if (w.acc === -1) el("text", { x: x - 11, y: y + 4, "font-size": 13, "font-family": "serif", "text-anchor": "middle" }, ink, "b");
        else el("path", { d: "M" + (x - 12) + " " + (y - 6) + "v10M" + (x - 8) + " " + (y - 3) + "v10M" + (x - 12) + " " + (y - 1) + "l4 -1M" + (x - 12) + " " + (y + 4) + "l4 -1", stroke: INK, fill: "none" }, ink);
        seen[w.step] = w.acc;
      }
      var open = n.dur <= 2;
      el("ellipse", { cx: x, cy: y, rx: 4.2, ry: 3, transform: "rotate(-20 " + x + " " + y + ")", fill: open ? PAPER : INK, stroke: INK, "stroke-width": open ? 1.4 : 0 }, ink);
      if (n.dot) el("circle", { cx: x + 7, cy: y - 1, r: 1.3 }, ink);
      if (n.dur >= 2) {
        var up = w.step < E4 + 4, sx = up ? x + 3.8 : x - 3.8, sy = up ? y - 22 : y + 22;
        el("line", { x1: sx, x2: sx, y1: y, y2: sy, stroke: INK, "stroke-width": 1.2 }, ink);
        if (n.dur >= 8) el("path", { d: "M" + sx + " " + sy + (up ? "q2 6 7 9q-3 -4 -7 -5" : "q2 -6 7 -9q-3 4 -7 5"), fill: INK }, ink);
      }
    }

    function rest(dur, x, top) {
      var ink = layers.ink;
      if (dur === 1) el("rect", { x: x - 5, y: top + LS, width: 10, height: 4 }, ink);
      else if (dur === 2) el("rect", { x: x - 5, y: top + 2 * LS - 4, width: 10, height: 4 }, ink);
      else if (dur === 4) el("path", { d: "M" + (x - 2) + " " + (top + 6) + "l5 6l-4 5l5 6q-6 -2 -4 4", stroke: INK, fill: "none", "stroke-width": 1.6 }, ink);
      else el("path", { d: "M" + (x + 3) + " " + (top + 11) + "l-4 13M" + (x + 3) + " " + (top + 11) + "q-3 3 -6 0", stroke: INK, fill: "none", "stroke-width": 1.4 }, ink);
    }

    return { marks: marks, rowH: rowH, perRow: perRow };
  }

  return { draw: draw };
})();
