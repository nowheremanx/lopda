/* 五十音图 / Kana: the writing screen (描红), drawn with the shared learning kit's surface (sdk/lo-learn.js).
   This is the one kana screen lo-learn has no view for: watching the strokes drawn in order, tracing them over the
   dotted line, and writing the kana alone. It keeps kana's own look pixel for pixel: the pen and the dotted line are
   kana's brush (lo-learn draws no freehand line), and the keys stay where kana puts them.
   The writing box comes back as the target "box" (skip: the d-pad never lands on it); a finger in it draws.
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var KanaTraceView = (function () {
  /* a pen line through points (LCD pixels): a round nib of radius r stamped every half pixel */
  function pen(s, pts, r, t) {
    var rr = Math.max(0, r), i, j, k;
    function nib(cx, cy) {
      var x0 = Math.round(cx), y0 = Math.round(cy);
      for (j = -Math.ceil(rr); j <= Math.ceil(rr); j++) for (k = -Math.ceil(rr); k <= Math.ceil(rr); k++) if (j * j + k * k <= rr * rr + 0.5) s.dot(x0 + k, y0 + j, t);
    }
    if (!pts.length) return;
    nib(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), n = Math.max(1, Math.ceil(d * 2));
      for (var q = 1; q <= n; q++) nib(a.x + (b.x - a.x) * q / n, a.y + (b.y - a.y) * q / n);
    }
  }
  /* the same line as a row of dots, gap pixels apart: the dotted line a learner traces */
  function dots(s, pts, r, gap, t) {
    var left = 0, i;
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), at = left;
      while (at <= d) { pen(s, [{ x: a.x + (b.x - a.x) * (d ? at / d : 0), y: a.y + (b.y - a.y) * (d ? at / d : 0) }], r, t); at += gap; }
      left = at - d;
    }
  }

  function focusOn(m, id) { return !!m.keys && m.focus === id; }

  /* the answer bar and the quit box, as lo-learn's views finish a screen: the bar and the box take every target */
  function finish(s, m, T, out) {
    if (m.phase === "fb") {
      var key = s.feedback(m.fb.ok, m.fb.title || "", m.fb.line || "", T.next || "", m.keys && m.focus === "next");
      out.length = 0;
      out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
    }
    if (m.dialog) {
      var keys = s.dialog([T.quitQ || "", T.quitSub || ""], [{ label: T.stay || "", primary: true }, { label: T.quit || "" }], m.keys ? (m.focus === "dlg1" ? 1 : 0) : -1);
      out.length = 0;
      out.push({ id: "dlg0", r: keys[0] }, { id: "dlg1", r: keys[1] });
    }
    return out;
  }

  /* writing a kana (描红), in three steps: watch the strokes drawn in order, trace them over the dotted line, write
     the kana alone. m.tr: { step: 0 | 1 | 2, roma, model: [{pts}] (the 100 x 100 box of src/strokes.js),
     done (strokes finished), drawn: [[{x, y}]] (the learner's strokes, box units), cur (the stroke under the finger),
     anim: { i, frac } (watching: the stroke growing and how far), hint (the line over the box), show (a stroke to
     point out after a miss, or -1) }. */
  function trace(s, m, T) {
    var out = [], tr = m.tr, col = s.column();
    s.clear();
    var q = { x: col.x, y: 2, w: 22, h: 22 };
    s.icon("x", q.x + 6, q.y + 6, s.DARK);
    out.push({ id: "quit", r: q });
    /* the three steps as tabs; the romaji at the right end */
    var rw = s.measure(tr.roma, 1) + 6, tw = Math.floor((col.w - 26 - rw - 4) / 3);
    [T.stepWatch, T.stepTrace, T.stepWrite].forEach(function (label, i) {
      var r = { x: col.x + 26 + i * (tw + 2), y: 3, w: tw, h: 20 };
      if (tr.step === i) { s.rect(r.x, r.y, r.w, r.h, s.INK); s.center(s.clip(label, r.w - 2, 1), r.x, r.w, r.y + 4, s.PAPER, 1); }
      else { s.frame(r.x, r.y, r.w, r.h, s.DARK); s.center(s.clip(label, r.w - 2, 1), r.x, r.w, r.y + 4, s.DARK, 1); }
      if (focusOn(m, "step" + i)) s.corners(r);
      out.push({ id: "step" + i, r: r });
    });
    s.text(tr.roma, col.x + col.w - rw + 6, 7, s.DARK, 1);
    s.text(s.clip(tr.hint || "", col.w, 1), col.x, 27, tr.miss ? s.INK : s.DARK, 1);
    /* the box: as big as the screen allows, square, with the cross of a copybook square */
    var top = 43, bottom = s.H - 30 - s.bottomGap(), size = Math.max(40, Math.min(col.w, bottom - top));
    var b = { x: col.x + Math.floor((col.w - size) / 2), y: top, w: size, h: size };
    s.frame(b.x, b.y, b.w, b.h, s.DARK);
    for (var d = 2; d < size - 2; d += 4) { s.dot(b.x + Math.floor(size / 2), b.y + d, s.MID); s.dot(b.x + d, b.y + Math.floor(size / 2), s.MID); }
    var k = (size - 8) / 100, ox = b.x + 4, oy = b.y + 4;
    function px(pts) { return pts.map(function (p) { return { x: ox + p.x * k, y: oy + p.y * k }; }); }
    /* the pen about as thick as a brush pen in a copybook square; the dots of the dotted line nearly as thick, close enough to read as one line */
    var nib = Math.max(1, Math.round(size / 44)), small = nib, gap = nib * 3 + 1;
    function number(i, t) {
      var p = px([tr.model[i].pts[0]])[0], label = String(i + 1);
      var nx = Math.round(p.x - s.measure(label, 1) - 3), ny = Math.round(p.y - 14);
      s.rect(nx - 1, ny, s.measure(label, 1) + 2, 13, s.PAPER);
      s.text(label, nx, ny, t, 1);
    }
    function start(i) {
      var p = px([tr.model[i].pts[0]])[0], r = nib + 3;
      pen(s, [p], r, s.INK); pen(s, [p], r - 2, s.PAPER);
    }
    if (tr.step === 0) {
      /* watching: the whole kana faint, the strokes drawn over it one by one */
      tr.model.forEach(function (st) { dots(s, px(st.pts), small, gap, s.MID); });
      tr.model.forEach(function (st, i) {
        if (i < tr.anim.i) pen(s, px(st.pts), nib, s.INK);
        else if (i === tr.anim.i) pen(s, px(KanaTrace.part(st.pts, tr.anim.frac)), nib, s.INK);
      });
      if (tr.anim.i < tr.model.length) number(tr.anim.i, s.INK);
    } else if (tr.step === 1) {
      /* tracing: the dotted kana, the strokes already traced in ink, the next one darker with its start marked */
      tr.model.forEach(function (st, i) {
        if (i < tr.done) pen(s, px(st.pts), nib, s.INK);
        else dots(s, px(st.pts), small, gap, i === tr.done ? s.DARK : s.MID);
      });
      if (tr.done < tr.model.length && !tr.cur) { start(tr.done); number(tr.done, s.INK); }
    } else {
      /* writing alone: only the learner's strokes; after a miss, the stroke that was wrong shows dotted */
      if (tr.show >= 0 && tr.model[tr.show]) { dots(s, px(tr.model[tr.show].pts), small, gap, s.DARK); start(tr.show); number(tr.show, s.INK); }
    }
    (tr.drawn || []).forEach(function (pts) { pen(s, px(pts), nib, s.INK); });
    if (tr.cur) pen(s, px(tr.cur), nib, s.INK);
    out.push({ id: "box", r: b, skip: true });
    /* the keys under the box, on the same line as lo-learn's keys and its answer bar's key (H - bottomGap - 22) */
    var keys = tr.step === 0 ? [{ id: "replay", label: T.again }, { id: "go", label: T.toTrace, primary: true }]
      : tr.step === 1 ? [{ id: "clear", label: T.redo }, { id: "step0", label: T.showOrder }]
      : [{ id: "clear", label: T.redo }, { id: "step0", label: T.showOrder }];
    var kw = Math.floor((col.w - 6) / 2);
    keys.forEach(function (key, i) {
      var r = { x: col.x + i * (kw + 6), y: s.H - s.bottomGap() - 22, w: kw, h: 22 };
      s.button(r, key.label, { primary: key.primary, focus: focusOn(m, key.id === "step0" ? "order" : key.id) });
      out.push({ id: key.id === "step0" ? "order" : key.id, r: r });
    });
    return { targets: finish(s, m, T, out), box: b, scale: k, origin: { x: ox, y: oy } };
  }

  return { trace: trace };
})();
