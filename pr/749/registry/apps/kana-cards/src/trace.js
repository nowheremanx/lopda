/* 五十音图 / Kana: writing a kana, the rules with no screen. MIT License.
   The strokes of a kana (src/strokes.js) as smooth lines, and the judge of a stroke the learner drew: is it the
   right stroke, drawn the right way round, about where it belongs. No DOM, no PAD and no clock, so the app and the
   tests run this same copy. Every line here is in the 100 x 100 box of src/strokes.js.

   Two ways of judging (decisions.md section 86):
   - tracing over the dotted line: each stroke at once, where it is drawn (the box is the guide);
   - writing alone: the whole kana once its last stroke is down, after moving and scaling it onto the model, since
     a kana written freehand is rarely the size or in the place of the model. Stroke count, order, direction and
     rough place count; beauty does not.
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var KanaTrace = (function () {
  var N = 24;            /* points a stroke is resampled to before two strokes are compared */
  var TRACE_TOL = 13;    /* tracing: how far, on average, a stroke may stray from the dotted one */
  var TRACE_START = 22;  /* tracing: how far from the numbered dot it may start */
  var FREE_TOL = 17;     /* writing alone: the same, after the kana was moved and scaled onto the model */
  var MIN_LEN = 3;       /* a touch shorter than this is a tap, not a stroke */

  /* the voiced kana and the plain kana each is written on: two short strokes (dakuten) or a ring (handakuten) */
  var DAKU = "がぎぐげござじずぜぞだぢづでどばびぶべぼガギグゲゴザジズゼゾダヂヅデドバビブベボ";
  var HANDAKU = "ぱぴぷぺぽパピプペポ";
  var DAKU_STROKES = ["76 6 80 12 82 18", "86 2 90 8 92 14"];

  /* a ring drawn the way a pen goes round, starting at its top and going left (counter-clockwise on the page) */
  function ring(cx, cy, r) {
    var out = [];
    for (var i = 0; i <= 16; i++) {
      var a = -Math.PI / 2 - i * Math.PI * 2 / 16;
      out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    return out;
  }

  function parse(str) {
    var n = String(str).trim().split(/\s+/).map(Number), out = [];
    for (var i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i], y: n[i + 1] });
    return out;
  }

  /* Catmull-Rom through the points, a corner wherever a point is given twice */
  function smooth(p, steps) {
    var k = steps || 6, i;
    for (i = 1; i < p.length; i++) {
      if (p[i].x === p[i - 1].x && p[i].y === p[i - 1].y) return smooth(p.slice(0, i), k).concat(smooth(p.slice(i), k).slice(1));
    }
    if (p.length < 3) return p.slice();
    var out = [];
    for (i = 0; i < p.length - 1; i++) {
      var p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
      for (var s = 0; s < k; s++) {
        var t = s / k, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    out.push(p[p.length - 1]);
    return out;
  }

  /* the strokes of ch, each { pts: [{x, y}...] (smooth), loop: true for the ring, which may go either way round };
     null for a character with no strokes here */
  function strokes(ch, data) {
    var src = data || (typeof KanaStrokes !== "undefined" ? KanaStrokes : {});
    var base = ch, extra = [];
    if (DAKU.indexOf(ch) >= 0) { base = String.fromCharCode(ch.charCodeAt(0) - 1); extra = DAKU_STROKES.map(function (s) { return { pts: smooth(parse(s)) }; }); }
    else if (HANDAKU.indexOf(ch) >= 0) { base = String.fromCharCode(ch.charCodeAt(0) - 2); extra = [{ pts: parse(ring(86, 11, 7).join(" ")), loop: true }]; }
    if (!src[base]) return null;
    return src[base].map(function (s) { return { pts: smooth(parse(s)) }; }).concat(extra);
  }

  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function length(pts) { var l = 0; for (var i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]); return l; }

  /* n points evenly spaced along the line */
  function resample(pts, n) {
    var count = n || N;
    if (!pts.length) return [];
    var total = length(pts), out = [{ x: pts[0].x, y: pts[0].y }];
    if (total === 0) { while (out.length < count) out.push({ x: pts[0].x, y: pts[0].y }); return out; }
    /* walk the line; each time a step's length is covered, drop a point there and measure the next step from it */
    var step = total / (count - 1), walked = 0, prev = pts[0], i = 1;
    while (out.length < count - 1 && i < pts.length) {
      var d = dist(prev, pts[i]);
      if (d > 0 && walked + d >= step) {
        var t = (step - walked) / d, q = { x: prev.x + (pts[i].x - prev.x) * t, y: prev.y + (pts[i].y - prev.y) * t };
        out.push(q); prev = q; walked = 0;
      } else { walked += d; prev = pts[i]; i++; }
    }
    while (out.length < count) out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    return out;
  }

  /* the mean distance between two resampled lines, point by point */
  function meanDist(a, b) {
    var s = 0;
    for (var i = 0; i < a.length; i++) s += dist(a[i], b[i]);
    return s / a.length;
  }

  /* how one drawn stroke compares with one model stroke: { off (mean distance), back (the same, reversed),
     start (distance between the two starts) } */
  function compare(drawn, model) {
    var a = resample(drawn), b = resample(model.pts);
    return { off: meanDist(a, b), back: meanDist(a.slice().reverse(), b), start: dist(a[0], b[0]) };
  }

  /* tracing: the drawn stroke against the stroke that is due.
     -> { ok, why: "" | "short" (a tap) | "back" (the right line the wrong way round) | "off" (not this line) } */
  function judgeTrace(drawn, model) {
    if (length(drawn) < MIN_LEN) return { ok: false, why: "short" };
    var c = compare(drawn, model);
    if (!model.loop && c.back + 1 < c.off && c.back <= TRACE_TOL) return { ok: false, why: "back" };
    if (c.off > TRACE_TOL || (!model.loop && c.start > TRACE_START)) return { ok: false, why: "off" };
    return { ok: true, why: "" };
  }

  function bounds(lines) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    lines.forEach(function (pts) { pts.forEach(function (p) { b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y); }); });
    return b;
  }

  /* writing alone: all the drawn strokes against the model, once there are as many.
     The drawing is moved and scaled (the same in both directions) so its box sits on the model's box, then each
     stroke is judged like a traced one, a little looser.
     -> { ok, n (the first wrong stroke, counted from 1, or 0), why: "" | "count" | "back" | "off" } */
  function judgeFree(drawn, model) {
    if (drawn.length !== model.length) return { ok: false, n: 0, why: "count" };
    var bd = bounds(drawn), bm = bounds(model.map(function (m) { return m.pts; }));
    var sd = Math.max(bd.x1 - bd.x0, bd.y1 - bd.y0, 1), sm = Math.max(bm.x1 - bm.x0, bm.y1 - bm.y0, 1), k = sm / sd;
    var cdx = (bd.x0 + bd.x1) / 2, cdy = (bd.y0 + bd.y1) / 2, cmx = (bm.x0 + bm.x1) / 2, cmy = (bm.y0 + bm.y1) / 2;
    for (var i = 0; i < model.length; i++) {
      var moved = drawn[i].map(function (p) { return { x: cmx + (p.x - cdx) * k, y: cmy + (p.y - cdy) * k }; });
      var c = compare(moved, model[i]);
      if (!model[i].loop && c.back + 1 < c.off && c.back <= FREE_TOL) return { ok: false, n: i + 1, why: "back" };
      if (c.off > FREE_TOL) return { ok: false, n: i + 1, why: "off" };
    }
    return { ok: true, n: 0, why: "" };
  }

  /* the first part of a line, frac of its length (0-1): the stroke-order film draws a stroke growing */
  function part(pts, frac) {
    if (frac >= 1) return pts.slice();
    var total = length(pts) * Math.max(0, frac), out = [pts[0]], walked = 0;
    for (var i = 1; i < pts.length; i++) {
      var d = dist(pts[i - 1], pts[i]);
      if (walked + d >= total) {
        var t = d ? (total - walked) / d : 0;
        out.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t });
        return out;
      }
      walked += d; out.push(pts[i]);
    }
    return out;
  }

  return { strokes: strokes, smooth: smooth, parse: parse, resample: resample, length: length, compare: compare,
    judgeTrace: judgeTrace, judgeFree: judgeFree, part: part, MIN_LEN: MIN_LEN, DAKU: DAKU, HANDAKU: HANDAKU };
})();
