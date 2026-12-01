/* 五十音图 / Kana: the lesson screens, laid out with src/learn-ui.js. MIT License.
   One function per screen. Each draws the whole screen from a plain model and returns its targets,
   [{ id, r: {x, y, w, h} }], so a tap (LearnUI.hit) and a key (LearnUI.nav) reach the same parts.
   Touch first: the parts are finger-sized, the cursor corners show only after a key was pressed (m.keys).
   Nothing here knows about kana or scoring; the app passes the words in T and the state in m.

   Model fields every lesson screen reads: total, done (the progress row), phase ("ask" | "fb"), fb {ok, title, line},
   focus (a target id), keys, dialog (the quit box is open).
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var LearnViews = (function () {
  var BAR = 52;   /* the answer bar's height (LearnUI feedback) */

  function topBar(s, m, out) {
    var col = s.column(), q = { x: col.x, y: 2, w: 22, h: 22 };
    s.icon("x", q.x + 6, q.y + 6, s.DARK);
    out.push({ id: "quit", r: q });
    s.pips({ x: col.x + 28, y: 10, w: col.w - 28, h: 6 }, m.total, m.done);
  }

  /* the area left for the exercise: under the top bar, above the bottom keys (and above the bar on a tall screen) */
  function body(s, keyRow) {
    var col = s.column(), top = 28, gap = s.bottomGap(), bottom = s.H - (keyRow ? 30 + gap : 4);
    if (s.H >= 250) bottom = Math.min(bottom, s.H - BAR - gap - 4);
    return { x: col.x, y: top, w: col.w, h: bottom - top };
  }

  function ask(s, a, line) {
    s.text(s.clip(line, a.w, 1), a.x, a.y, s.DARK, 1);
    return 17;
  }

  /* a card with one big line (the largest scale that fits) and an optional small line under it */
  function bigCard(s, r, big, small, hear) {
    s.card(r);
    /* a short card keeps the big line big and tucks the small line into its corner */
    /* lh: the big line's height at scale 1, 13 dots of lopix12 or 16 of the kana font */
    var lh = big ? s.lineH(big, 1) : 13;
    var tuck = small && big && Math.floor((r.h - 26) / lh) < 2 && Math.floor((r.h - 8) / lh) >= 2;
    var smallH = small && !tuck ? 18 : 0, k = Math.max(1, Math.min(s.scaleFor(big, r.w - 12 - (tuck ? 2 * s.measure(small, 1) : 0), 7), Math.floor((r.h - 8 - smallH) / lh)));
    var bh = big ? lh * k : 0, y = r.y + Math.floor((r.h - bh - smallH) / 2);
    if (big) s.center(big, r.x, r.w, y, s.INK, k);
    if (small && tuck) s.text(small, r.x + r.w - 5 - s.measure(small, 1), r.y + r.h - 16, s.DARK, 1);
    else if (small) s.center(small, r.x, r.w, y + bh + 4, s.DARK, 1);
    if (hear) s.icon("speaker", r.x + r.w - 17, r.y + 5, s.DARK);
  }

  function finish(s, m, T, out) {
    if (m.phase === "fb") {
      var key = s.feedback(m.fb.ok, m.fb.title, m.fb.line, T.next, m.keys && m.focus === "next");
      /* while the bar is up only the bar answers, and a tap anywhere on the screen goes on (the key is the d-pad's) */
      out.length = 0;
      /* the screen first: a tap finds the last part under it, so the key wins where it is */
      out.push({ id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }, { id: "next", r: key });
    }
    if (m.dialog) {
      var keys = s.dialog([T.quitQ, T.quitSub], [{ label: T.stay, primary: true }, { label: T.quit }], m.keys ? (m.focus === "dlg1" ? 1 : 0) : -1);
      out.length = 0;
      out.push({ id: "dlg0", r: keys[0] }, { id: "dlg1", r: keys[1] });
    }
    return out;
  }

  /* the size of a key's label: twice when it fits; kana, typed in the phone's font, may take any size between, in
     quarter steps, as long as the letter (about 0.86 of its 16-dot cell) stays inside the key */
  function keyScale(s, text, bw, bh) {
    if (s.lineH(text, 1) === 13) return s.measure(text, 2) <= bw - 8 && bh >= 28 ? 2 : 1;
    var k = Math.min(2, Math.floor((bh - 8) / (16 * 0.86) * 4) / 4);
    while (k > 1 && s.measure(text, k) > bw - 8) k -= 0.25;
    return Math.max(1, k);
  }

  function focusOn(m, id) { return !!m.keys && m.focus === id; }

  /* a new kana: big, with its romaji, a speaker; continue at the bottom */
  function intro(s, m, T) {
    var out = [];
    s.clear();
    topBar(s, m, out);
    var a = body(s, true);
    a.y += ask(s, a, T.newKana); a.h -= 17;
    var r = { x: a.x, y: a.y, w: a.w, h: a.h - 4 };
    bigCard(s, r, m.ex.big, m.ex.small, m.voice);
    out.push({ id: "hear", r: r });
    var key = { x: a.x, y: s.H - 26 - s.bottomGap(), w: a.w, h: 22 };
    s.button(key, T.next, { primary: true, focus: focusOn(m, "next") });
    out.push({ id: "next", r: key });
    /* a tap anywhere off the card goes on too; first in the list, so every other part wins over it */
    out.unshift({ id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
    if (focusOn(m, "hear")) s.corners(r);
    return finish(s, m, T, out);
  }

  /* a prompt card and four answers in a 2 x 2 grid; the answer bar after a pick */
  function pick(s, m, T) {
    var out = [], ex = m.ex;
    s.clear();
    topBar(s, m, out);
    var a = body(s, false);
    a.y += ask(s, a, T[ex.ask] || ""); a.h -= 17;
    var bh = s.H >= 240 ? 44 : 36, gap = 6, gridH = bh * 2 + gap;
    var r = { x: a.x, y: a.y, w: a.w, h: Math.max(30, a.h - gridH - 8) };
    bigCard(s, r, ex.big, "", !!ex.autoSay && m.voice);
    /* a question by ear has a way out under "tap to hear", for a quiet room or a voice that will not speak: it and
       the rest of the session's heard questions are asked by romaji instead (owner, 2026-11-30) */
    var noEar = !ex.big && ex.autoSay && m.voice && m.phase !== "fb" && r.h >= 40;
    if (!ex.big) s.center(T.hearWord, r.x, r.w, r.y + Math.floor((r.h - 13) / 2) - (noEar ? 7 : 0), s.INK, 1);
    if (ex.autoSay) out.push({ id: "hear", r: r });
    if (noEar) {
      var nw = s.measure(T.noEar, 1) + 12, nb = { x: r.x + Math.floor((r.w - nw) / 2), y: r.y + r.h - 22, w: nw, h: 20 };
      s.center(T.noEar, nb.x, nb.w, nb.y + 3, s.DARK, 1);
      s.rect(nb.x + 6, nb.y + 15, nw - 12, 1, s.DARK);
      out.push({ id: "noear", r: nb });
    }
    var gy = a.y + a.h - gridH, bw = Math.floor((a.w - gap) / 2);
    ex.options.forEach(function (o, i) {
      var b = { x: a.x + (i % 2) * (bw + gap), y: gy + Math.floor(i / 2) * (bh + gap), w: bw, h: bh };
      var st = { scale: keyScale(s, o.text, bw, bh), focus: focusOn(m, "opt" + i) };
      if (m.phase === "fb") { if (i === ex.answer) st.right = true; else if (i === m.sel) st.wrong = true; }
      s.button(b, o.text, st);
      out.push({ id: "opt" + i, r: b });
    });
    if (focusOn(m, "hear")) s.corners(r);
    return finish(s, m, T, out);
  }

  /* two columns to pair up; a pair found turns into a dithered blank, a wrong one is struck out for a moment */
  function match(s, m, T) {
    var out = [], ex = m.ex, n = ex.left.length;
    s.clear();
    topBar(s, m, out);
    var a = body(s, false);
    a.y += ask(s, a, T.askMatch); a.h -= 17;
    var gap = 6, bh = Math.min(44, Math.floor((a.h - gap * (n - 1)) / n)), bw = Math.floor((a.w - 10) / 2);
    var y0 = a.y + Math.floor((a.h - (bh * n + gap * (n - 1))) / 2);
    ["L", "R"].forEach(function (side, c) {
      var list = c ? ex.right : ex.left;
      list.forEach(function (o, i) {
        var b = { x: a.x + c * (bw + 10), y: y0 + i * (bh + gap), w: bw, h: bh }, id = side + i;
        var done = m.matched && m.matched[id], st = { scale: keyScale(s, o.text, bw, bh), focus: focusOn(m, id) };
        if (done) st.off = true;
        else if (m.wrong && m.wrong[id]) st.wrong = true;
        else if (m.selL === i && !c || m.selR === i && c) st.primary = true;
        s.button(b, done ? "" : o.text, st);
        if (!done) out.push({ id: id, r: b });
      });
    });
    return finish(s, m, T, out);
  }

  /* a word's meaning and romaji, the answer line, the bank of tiles, and the check key */
  function build(s, m, T) {
    var out = [], ex = m.ex, placed = m.placed || [];
    s.clear();
    topBar(s, m, out);
    var a = body(s, true);
    /* on the shortest screen the card says enough: the line asking is left out to give the meaning its size */
    if (s.H >= 220) { a.y += ask(s, a, ex.zh ? T.askBuild : T.askSeq); a.h -= 17; }
    /* big tiles when the screen is tall enough for the bank to take two rows */
    var k = s.W >= 250 || s.H >= 280 ? 2 : 1, lh = s.lineH(ex.tiles.join(""), 1), tw = lh * k + 12 - (lh - 12) * 1, th = lh * k + (s.H >= 220 ? 13 : 9) - (lh - 13), gap = 3;
    var perRow = Math.max(1, Math.floor((a.w + gap) / (tw + gap))), bankRows = Math.ceil(ex.tiles.length / perRow);
    var lineRows = Math.max(1, Math.ceil(Math.max(placed.length, ex.chars.length) / perRow));
    var rest = lineRows * (th + gap) + 8 + bankRows * (th + gap) + 6;
    /* the prompt: the meaning big when it fits, the romaji small under it */
    var meaning = ex.zh ? (T.lang === "en" ? ex.en : ex.zh) : "", cardH = Math.max(30, Math.min(s.H >= 280 ? 84 : 64, a.h - rest - 6));
    /* on a tall screen the block sits a third of the way down instead of hanging under the top bar */
    a.y += Math.max(0, Math.floor((a.h - cardH - 6 - rest) / 3));
    var r = { x: a.x, y: a.y, w: a.w, h: cardH };
    bigCard(s, r, meaning || ex.romaji, meaning ? ex.romaji : "", false);
    /* the answer line: what was placed, on a ruled line */
    var lineY = r.y + r.h + 6, slots = s.flow(placed.map(function () { return ""; }), { x: a.x, y: lineY, w: a.w }, tw, th, gap);
    s.rect(a.x, lineY + lineRows * (th + gap), a.w, 1, s.INK);
    placed.forEach(function (ti, j) {
      var st = { focus: focusOn(m, "slot" + j), scale: k };
      if (m.phase === "fb") { if (m.fb.ok) st.right = true; else st.wrong = true; }
      s.button(slots[j], ex.tiles[ti], st);
      if (m.phase !== "fb") out.push({ id: "slot" + j, r: slots[j] });
    });
    /* the bank: a used tile leaves its dithered place behind, so the others never move */
    var bankY = lineY + lineRows * (th + gap) + 6, tiles = s.flow(ex.tiles, { x: a.x, y: bankY, w: a.w }, tw, th, gap);
    ex.tiles.forEach(function (ch, i) {
      var used = placed.indexOf(i) >= 0;
      s.button(tiles[i], used ? "" : ch, { off: used, scale: k, focus: focusOn(m, "tile" + i) });
      if (!used) out.push({ id: "tile" + i, r: tiles[i] });
    });
    var key = { x: a.x, y: s.H - 26 - s.bottomGap(), w: a.w, h: 22 };
    s.button(key, T.check, { primary: placed.length > 0, off: !placed.length, focus: focusOn(m, "check") });
    if (placed.length) out.push({ id: "check", r: key });
    return finish(s, m, T, out);
  }

  /* the end of a lesson or review: a title, three numbers, the week and a continue key.
     m.end: { title, sub, stats: [[label, value] x3], week: [7 flags], weekLabels: [7], goal } */
  function done(s, m, T) {
    var out = [], e = m.end, col = s.column();
    s.clear();
    var y = Math.max(6, Math.floor((s.H - 176) / 3));
    s.center(e.title, col.x, col.w, y, s.INK, 2); y += 30;
    if (e.sub) { s.center(s.clip(e.sub, col.w, 1), col.x, col.w, y, s.DARK, 1); y += 20; }
    var bw = Math.floor((col.w - 8) / 3), bh = s.H >= 240 ? 48 : 38;
    e.stats.forEach(function (st, i) { s.stat({ x: col.x + i * (bw + 4), y: y, w: bw, h: bh }, st[0], st[1]); });
    y += bh + 8;
    var cw = Math.min(14, Math.floor((col.w - 12) / 7)), ww = 7 * (cw + 2) - 2;
    s.week(col.x + Math.floor((col.w - ww) / 2), y, e.week, e.weekLabels, cw); y += cw + 8;
    if (e.goal) s.center(s.clip(e.goal, col.w, 1), col.x, col.w, y, s.INK, 1);
    var key = { x: col.x, y: s.H - 26 - s.bottomGap(), w: col.w, h: 22 };
    s.button(key, T.next, { primary: true, focus: focusOn(m, "next") });
    out.push({ id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }, { id: "next", r: key });
    return out;
  }

  /* the path: the lessons as stones on a winding road, unit by unit, scrolled by m.scroll.
     m.path: { tabs: [{ id, label, on, dot }], foot, review: { n, label }, units: [{ name, lessons: [{ n, label, state: "done" | "now" | "open" | "lock" }] }] },
     m.blink: the current stone's tag shows on even ticks. Returns { targets, height (the road's full height), nowY (the current stone's place on it), view (the height shown) }. */
  function path(s, m, T) {
    var out = [], p = m.path, col = s.column(), head = 24, foot = 24, cx = col.x + Math.floor(col.w / 2);
    var nowY = 0, y = head + 6 - (m.scroll || 0), sway = [0, -26, 0, 26], stoneW = 30, stoneH = 26, step = 34, i = 0;
    s.clear();
    p.units.forEach(function (u) {
      /* the unit's sign across the road */
      s.rect(col.x, y + 4, col.w, 1, s.MID);
      var nw = s.measure(u.name, 1) + 10;
      s.rect(cx - Math.floor(nw / 2), y, nw, 15, s.PAPER);
      s.center(u.name, col.x, col.w, y + 1, s.DARK, 1);
      y += 22;
      u.lessons.forEach(function (l) {
        var x = cx + sway[i % 4] - Math.floor(stoneW / 2), r = { x: x, y: y, w: stoneW, h: stoneH };
        /* the dotted road to the next stone */
        var nx = cx + sway[(i + 1) % 4];
        for (var t = 3; t < 8; t++) s.dot(Math.round(cx + sway[i % 4] + (nx - cx - sway[i % 4]) * t / 10), y + stoneH + Math.round((step - stoneH) * t / 10) - 1, s.DARK);
        if (l.state === "lock") { s.frame(r.x, r.y, r.w, r.h - 2, s.MID); s.dither(r.x + 1, r.y + 1, r.w - 2, r.h - 4, s.MID); s.center(l.label, r.x, r.w, r.y + Math.floor((r.h - 2 - s.lineH(l.label, 1)) / 2), s.MID, 1); }
        else if (l.state === "now") {
          nowY = y + (m.scroll || 0) - head;
          s.button(r, l.label, { focus: true });
          var tag = T.start, tw = s.measure(tag, 1) + 8, tx = sway[i % 4] > 0 ? r.x - tw - 6 : r.x + r.w + 6;
          if (m.blink) { s.rect(tx, r.y + 4, tw, 16, s.INK); s.text(tag, tx + 4, r.y + 6, s.PAPER, 1); }
        } else s.button(r, l.label, { primary: true, focus: focusOn(m, "n" + l.n) });
        if (r.y + r.h > head && r.y < s.H - foot) out.push({ id: "n" + l.n, r: r });
        y += step; i++;
      });
      y += 6;
    });
    var height = y + (m.scroll || 0) - head + foot;
    /* stones scrolled under the bands hide there, and keep their fine letters where they show */
    s.cover(0, 0, s.W, head); s.cover(0, s.H - foot, s.W, foot);
    /* the bands over the road: the back key and the two scripts' tabs on top, today's goal and the streak below */
    s.rect(0, 0, s.W, head, s.INK);
    var back = { x: col.x, y: 1, w: 26, h: 22 };
    s.text("←", back.x + 4, 6, s.PAPER, 1);
    /* the two scripts as tabs: the one shown is a paper tab, a tap on the other switches the road */
    var tw = Math.floor((col.w - 32) / 2), tabs = [];
    p.tabs.forEach(function (t, k) {
      var r = { x: col.x + 30 + k * (tw + 2), y: 2, w: tw, h: head - 2 };
      if (t.on) { s.rect(r.x, r.y, r.w, r.h, s.PAPER); s.center(s.clip(t.label, r.w - 4, 1), r.x, r.w, 6, s.INK, 1); }
      else {
        s.frame(r.x, r.y + 1, r.w, r.h - 3, s.MID);
        if (focusOn(m, t.id)) s.frame(r.x + 1, r.y + 2, r.w - 2, r.h - 5, s.PAPER);
        s.center(s.clip(t.label, r.w - 4, 1), r.x, r.w, 6, s.PAPER, 1);
        tabs.push({ id: t.id, r: r, skip: true });
      }
      /* kana due in that script: a small square in the tab's corner */
      if (t.dot) s.rect(r.x + r.w - 5, r.y + 3, 3, 3, t.on ? s.INK : s.PAPER);
    });
    out.unshift.apply(out, [{ id: "back", r: back, skip: true }].concat(tabs));
    s.rect(0, s.H - foot, s.W, foot, s.DARK);
    /* the review key at the right of the bottom band, faint when nothing is due; today's goal and the streak beside it */
    var rw = s.measure(p.review.label, 1) + 12, rr = { x: col.x + col.w - rw, y: s.H - foot + 2, w: rw, h: foot - 3 };
    if (p.review.n) { s.rect(rr.x, rr.y, rr.w, rr.h, s.PAPER); s.center(p.review.label, rr.x, rr.w, rr.y + 4, s.INK, 1); }
    else s.center(p.review.label, rr.x, rr.w, rr.y + 4, s.MID, 1);
    if (p.review.n) out.push({ id: "review", r: rr });
    s.text(s.clip(p.foot, col.w - rw - 4, 1), col.x, s.H - foot + 6, s.PAPER, 1);
    return { targets: out, height: height, nowY: nowY, view: s.H - head - foot };
  }

  /* writing a kana (描红), in three steps: watch the strokes drawn in order, trace them over the dotted line, write
     the kana alone. m.tr: { step: 0 | 1 | 2, roma, model: [{pts}] (the 100 x 100 box of src/strokes.js),
     done (strokes finished), drawn: [[{x, y}]] (the learner's strokes, box units), cur (the stroke under the finger),
     anim: { i, frac } (watching: the stroke growing and how far), hint (the line over the box), show (a stroke to
     point out after a miss, or -1) }.
     The writing box comes back as the target "box" (skip: the d-pad never lands on it); a finger in it draws. */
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
      s.pen([p], r, s.INK); s.pen([p], r - 2, s.PAPER);
    }
    if (tr.step === 0) {
      /* watching: the whole kana faint, the strokes drawn over it one by one */
      tr.model.forEach(function (st) { s.dots(px(st.pts), small, gap, s.MID); });
      tr.model.forEach(function (st, i) {
        if (i < tr.anim.i) s.pen(px(st.pts), nib, s.INK);
        else if (i === tr.anim.i) s.pen(px(KanaTrace.part(st.pts, tr.anim.frac)), nib, s.INK);
      });
      if (tr.anim.i < tr.model.length) number(tr.anim.i, s.INK);
    } else if (tr.step === 1) {
      /* tracing: the dotted kana, the strokes already traced in ink, the next one darker with its start marked */
      tr.model.forEach(function (st, i) {
        if (i < tr.done) s.pen(px(st.pts), nib, s.INK);
        else s.dots(px(st.pts), small, gap, i === tr.done ? s.DARK : s.MID);
      });
      if (tr.done < tr.model.length && !tr.cur) { start(tr.done); number(tr.done, s.INK); }
    } else {
      /* writing alone: only the learner's strokes; after a miss, the stroke that was wrong shows dotted */
      if (tr.show >= 0 && tr.model[tr.show]) { s.dots(px(tr.model[tr.show].pts), small, gap, s.DARK); start(tr.show); number(tr.show, s.INK); }
    }
    (tr.drawn || []).forEach(function (pts) { s.pen(px(pts), nib, s.INK); });
    if (tr.cur) s.pen(px(tr.cur), nib, s.INK);
    out.push({ id: "box", r: b, skip: true });
    /* the keys under the box */
    var keys = tr.step === 0 ? [{ id: "replay", label: T.again }, { id: "go", label: T.toTrace, primary: true }]
      : tr.step === 1 ? [{ id: "clear", label: T.redo }, { id: "step0", label: T.showOrder }]
      : [{ id: "clear", label: T.redo }, { id: "step0", label: T.showOrder }];
    var kw = Math.floor((col.w - 6) / 2);
    keys.forEach(function (key, i) {
      var r = { x: col.x + i * (kw + 6), y: s.H - 26 - s.bottomGap(), w: kw, h: 22 };
      s.button(r, key.label, { primary: key.primary, focus: focusOn(m, key.id === "step0" ? "order" : key.id) });
      out.push({ id: key.id === "step0" ? "order" : key.id, r: r });
    });
    return { targets: finish(s, m, T, out), box: b, scale: k, origin: { x: ox, y: oy } };
  }

  return { BAR: BAR, intro: intro, pick: pick, match: match, build: build, done: done, path: path, trace: trace };
})();
