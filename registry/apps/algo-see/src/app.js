/* 算法看得见 / Seeing Algorithms: the app. One canvas over the whole stage for every screen after the title (the lesson
   path, a lesson's steps, the finish card, help), drawn with sdk/lo-learn.js's surface; the title is sdk/lo-title.js.

   A lesson is a list of steps (src/lessons.js). The steps that move (play, try) run a real algorithm from
   src/algos.js: a run is a list of frames, and the screen slides each number from its place in one frame to its
   place in the next (src/viz.js). Nothing is lost by leaving: the step a lesson is on is saved, so the runtime's ◂
   goes straight back to the path and HOME needs no hold.

   Saved under KEY: {v: 1, prog: LoLearn.progress document, at: {lessonId: step}, right: {lessonId: [right, asked]}}. */
(function () {
  "use strict";
  var KEY = "algo-see-state";
  var LANG = typeof PAD !== "undefined" && PAD.lang === "en" ? "en" : "zh";
  var TXT = WORDS.UI[LANG];
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;
  var BODY = 11, LH = 13;                    /* body text: rows a line is typed at, rows a line takes */
  var STEP_MS = 950, TRY_MS = 520, SLIDE_MS = 280, TRY_SLIDE_MS = 220;
  function pick2(pair) { return pair[LANG === "en" ? 1 : 0]; }
  function tx(o) { return LANG === "en" ? o.en : o.zh; }
  function fmt(s, v) { return WORDS.fill(s, v); }
  function sfx(n) { try { if (typeof PAD !== "undefined" && PAD.sfx) PAD.sfx(n); } catch (e) {} }

  var LESSONS = COURSE.LESSONS, UNITS = COURSE.UNITS;
  var data = { v: 1, prog: LoLearn.progress.readProgress(null), at: {}, right: {} };
  var loaded = false;

  /* ---- the page ---- */
  var homeEl = document.getElementById("home"), learnEl = document.getElementById("learn");
  var canvas = document.createElement("canvas");
  canvas.className = "learn";
  learnEl.appendChild(canvas);
  var s = LoLearn.ui.create(canvas, {});
  var titleMenu = null, titleCanvas = null;

  /* ---- state ---- */
  var view = "title";             /* title | path | lesson | done | help */
  var helpFrom = "title";
  var targets = [], cur = -1, keys = false, mayTap = LoLearn.ui.guard(0);
  var pathM = { scroll: 0, center: true, blink: true, lockUntil: 0, lockNote: "" };
  var les = null;                 /* the open lesson: {n, step, right, asked, st: state of the current step} */
  var timer = null, flick = LoLearn.ui.fling(), drag = null;
  var helpScroll = 0, helpMax = 0;

  function today() { return LoLearn.srs.dayKey(new Date()); }
  function save() {
    if (!loaded || typeof PAD === "undefined" || !PAD.save) return;
    PAD.save(KEY, { v: 1, prog: data.prog, at: data.at, right: data.right, last: data.last || "" });
  }
  function doneIds() { return data.prog.les || []; }
  function nextLesson() {
    var d = doneIds();
    for (var i = 0; i < LESSONS.length; i++) if (d.indexOf(LESSONS[i].id) < 0) return i;
    return -1;
  }
  /* A lesson opens once the one before it in its unit is done; every unit's first lesson is open from the start,
     so a learner can go straight to the part they want (owner, 2026-12-12). */
  function reachable(n) {
    var d = doneIds();
    return d.indexOf(LESSONS[n].id) >= 0 || n === 0 || LESSONS[n - 1].unit !== LESSONS[n].unit || d.indexOf(LESSONS[n - 1].id) >= 0;
  }
  /* where to go on: the lesson last opened if it is not done, else the one after it, else the first one not done.
     So a learner who jumps ahead carries on from there, not from where the straight run stopped. */
  function nowLesson() {
    var d = doneIds(), j = -1, i;
    for (i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === data.last) j = i;
    if (j >= 0 && d.indexOf(LESSONS[j].id) < 0) return j;
    if (j >= 0 && j + 1 < LESSONS.length && d.indexOf(LESSONS[j + 1].id) < 0) return j + 1;
    return nextLesson();
  }

  /* ---- leaving: the runtime's ◂ is this app's back key everywhere but the title ---- */
  function syncLeave() { LoLearn.leave(view === "title" ? null : back, null); }
  function back() {
    if (view === "help") { view = helpFrom; if (view === "title") showTitle(); else draw(); return; }
    if (view === "lesson") { stopTimer(); save(); openPath(); return; }
    if (view === "done") { openPath(); return; }
    if (view === "path") { showTitle(); return; }
  }

  /* ================= the title ================= */
  function showTitle() {
    stopTimer();
    view = "title";
    document.body.className = "home";
    syncLeave();
    if (typeof LoTitle === "undefined") return;
    var d = doneIds().length, items = [{ label: d ? TXT.resume : TXT.start }];
    var note = fmt(TXT.note, { d: d, n: LESSONS.length });
    if (titleMenu) { titleMenu.set({ items: items, index: 0, note: note }); return; }
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    homeEl.appendChild(titleCanvas);
    titleMenu = LoTitle.mount(titleCanvas, {
      layout: "card", menu: "buttons", theme: "light",
      art: { w: TITLE_COVER.W, h: TITLE_COVER.H, px: TITLE_COVER.pixels() },
      title: { text: TXT.title },
      items: items, index: 0, note: note,
      onMove: function () { sfx("move"); },
      onPick: function () { if (!loaded) return; sfx("tap"); openPath(); }
    });
  }

  /* ================= the path ================= */
  function openPath() {
    stopTimer();
    les = null;
    view = "path";
    pathM.center = true;
    document.body.className = "learn";
    startBlink();
    draw();
  }
  function pathModel() {
    var d = doneIds(), nx = nowLesson(), units = UNITS.map(function (u) { return { name: tx(u), lessons: [] }; });
    LESSONS.forEach(function (l, n) {
      units[l.unit].lessons.push({ n: n, label: String(n + 1), title: tx(l),
        state: n === nx ? "now" : d.indexOf(l.id) >= 0 ? "done" : reachable(n) ? "open" : "lock" });
    });
    /* a tap on a locked stone names the lesson to finish first, in the foot, for a moment */
    var foot = Date.now() < pathM.lockUntil ? pathM.lockNote : fmt(TXT.pathFoot, { d: d.length, n: LESSONS.length });
    return { tabs: [], review: { n: 0, label: "" }, foot: foot, units: units,
      step: 34 + 2 * 10 + 4 };
  }
  function drawPath() {
    pathM.path = pathModel();
    pathM.keys = keys;
    pathM.focus = keys && cur >= 0 && targets[cur] ? targets[cur].id : "";
    var res = LoLearn.views.path(s, pathM, TXT);
    if (pathM.center) {
      pathM.center = false;
      pathM.scroll = Math.max(0, Math.min(res.height - res.view, res.nowY - Math.floor(res.view / 2)));
      res = LoLearn.views.path(s, pathM, TXT);
    }
    pathM.maxScroll = Math.max(0, res.height - res.view);
    /* lo-learn draws an open stone with an ink face, like a done one; here it gets a paper face, like the
       current stone without its tag, so open and done never look alike. Only whole stones are targets, so
       none of these sits under the bands. */
    var open = {};
    pathM.path.units.forEach(function (u) { u.lessons.forEach(function (l) { if (l.state === "open") open["n" + l.n] = l.label; }); });
    res.targets.forEach(function (t) {
      if (open[t.id]) s.button(t.r, open[t.id], { focus: !!pathM.keys && pathM.focus === t.id });
    });
    return res.targets;
  }
  function startBlink() {
    /* the path's blinking START tag, and a flicked list coasting to a stop */
    stopTimer();
    var tick = 0;
    timer = setInterval(function () {
      tick++;
      if (view === "path" && tick % 15 === 0) { pathM.blink = !pathM.blink; draw(); }
      if (flick.moving()) {
        if (view === "path") pathM.scroll = Math.round(flick.step(40, pathM.scroll, pathM.maxScroll || 0));
        if (view === "help") helpScroll = Math.round(flick.step(40, helpScroll, helpMax));
        draw();
      }
    }, 40);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  /* ================= a lesson ================= */
  function openLesson(n) {
    stopTimer();
    var l = LESSONS[n];
    var at = data.at[l.id];
    data.last = l.id;
    les = { n: n, step: isFinite(at) && at > 0 && at < l.steps.length ? at : 0, right: 0, asked: 0 };
    view = "lesson";
    document.body.className = "learn";
    enterStep();
  }
  function lesson() { return LESSONS[les.n]; }
  function stepSpec() { return lesson().steps[les.step]; }
  function enterStep() {
    stopTimer();
    var sp = stepSpec();
    les.st = { t: sp.t };
    if (sp.t === "play") {
      les.st.run = Algos.run(sp);
      /* it waits on its first frame and says what the run will show; play starts it (owner, 2026-12-12) */
      les.st.i = 0; les.st.prev = null; les.st.t0 = 0; les.st.playing = false; les.st.fresh = true; les.st.next = 0;
    } else if (sp.t === "try") {
      newTry(sp);
    } else if (sp.t === "quiz") {
      var order = sp.opts.map(function (o, i) { return i; });
      LoLearn.ex.shuffle(order, Math.random);
      les.st.order = order; les.st.sel = -1; les.st.phase = "ask";
    }
    data.at[lesson().id] = les.step;
    save();
    draw();
  }
  function nextStep() {
    stopTimer();
    if (les.step + 1 >= lesson().steps.length) { finishLesson(); return; }
    les.step++;
    sfx("tap");
    enterStep();
  }
  function finishLesson() {
    var l = lesson();
    data.prog = LoLearn.progress.finishLesson(data.prog, l.id, today());
    delete data.at[l.id];
    data.right[l.id] = [les.right, les.asked];
    save();
    sfx("win");
    view = "done";
    draw();
  }

  /* ---- the frames' clock: one interval while something moves ---- */
  function startTicks() {
    stopTimer();
    timer = setInterval(tick, 40);
  }
  function tick() {
    if (view !== "lesson" || !les || !les.st) { stopTimer(); return; }
    var st = les.st, now = Date.now(), sliding = st.prev && now - st.t0 < slideMs();
    if (st.t === "play") {
      if (st.playing && !sliding && now >= st.next) {
        if (st.i < st.run.frames.length - 1) { advance(st); st.next = now + STEP_MS; sfx("move"); }
        else st.playing = false;
      }
    } else if (st.t === "try") tryTick(st, now, sliding);
    draw();
    if (!st.playing && !sliding && !(st.t === "try" && st.phase === "run") && !(st.t === "try" && st.phase === "ok")) stopTimer();
  }
  function slideMs() { return les && les.st && les.st.t === "try" ? TRY_SLIDE_MS : SLIDE_MS; }
  function advance(st) { st.prev = st.run.frames[st.i]; st.i++; st.t0 = Date.now(); }
  function slideT(st) {
    if (!st.prev) return 1;
    return Math.min(1, (Date.now() - st.t0) / slideMs());
  }

  /* ---- try it: the run plays by itself up to each question ---- */
  function newTry(sp) {
    var st = les.st;
    st.run = Algos.run(sp);
    st.i = 0; st.prev = null; st.t0 = 0; st.asked = 0; st.right = 0; st.marks = [];
    st.phase = "ready"; st.n = sp.ask || 5; st.next = 0; st.pick = -1;
    st.total = Math.min(st.n, st.run.frames.filter(function (f) { return !!f.ask; }).length);
  }
  function tryTick(st, now, sliding) {
    if (st.phase === "ok" && now >= st.next) { st.phase = "run"; st.next = now; }
    if (st.phase !== "run" || sliding || now < st.next) return;
    var f = st.run.frames[st.i];
    if (f.ask && st.asked < st.total && st.askedAt !== st.i) { st.phase = "ask"; st.askedAt = st.i; st.pick = -1; return; }
    if (st.asked >= st.total || st.i >= st.run.frames.length - 1) {
      /* the questions are done: the rest of the run slides straight to its end */
      if (st.i < st.run.frames.length - 1) { st.prev = f; st.i = st.run.frames.length - 1; st.t0 = now; }
      st.phase = "end";
      sfx(st.right === st.total ? "win" : "ok");
      return;
    }
    advance(st);
    st.next = now + TRY_MS;
  }
  function answerTry(choice) {
    var st = les.st, f = st.run.frames[st.i], a = f.ask, ok;
    if (st.phase !== "ask") return;
    if (a.kind === "yn") ok = choice === a.ans;
    else ok = a.ans.indexOf(choice) >= 0;
    st.pick = choice;
    st.asked++; les.asked++;
    st.marks.push(ok);
    if (ok) {
      st.right++; les.right++;
      sfx("ok");
      st.phase = "ok"; st.next = Date.now() + 520;
      advance(st);
      startTicks();
    } else {
      sfx("err");
      st.phase = "fb";
      draw();
    }
  }
  function afterWrong() {
    var st = les.st;
    st.phase = "run";
    advance(st);
    st.next = Date.now() + TRY_MS;
    startTicks();
  }
  function answerText(f) {
    var a = f.ask;
    if (a.ansSay) return WORDS.say(a.ansSay[0], a.ansSay[1], LANG);
    if (a.kind === "yn") return WORDS.opt(a.opts[a.ans], LANG);
    var v = f.a[a.ans[0]];
    return LANG === "en" ? "box " + a.ans[0] + (v ? " (" + v.v + ")" : "") : "第 " + a.ans[0] + " 格" + (v ? "（" + v.v + "）" : "");
  }

  /* ================= drawing ================= */
  function draw() {
    syncLeave();
    if (view === "title") return;
    s.fit();
    var out;
    if (view === "path") out = drawPath();
    else if (view === "done") out = drawDone();
    else if (view === "help") out = drawHelp();
    else out = drawLesson();
    s.present();
    var sig = view + "|" + (les ? les.step + "|" + (les.st && les.st.phase) : "");
    if (sig !== draw.sig) { draw.sig = sig; mayTap = LoLearn.ui.guard(view === "lesson" ? 300 : 200); cur = -1; }
    targets = out || [];
    if (keys && cur < 0) cur = firstKey();
  }
  function firstKey() {
    for (var i = 0; i < targets.length; i++) if (targets[i].prime) return i;
    for (i = 0; i < targets.length; i++) if (!targets[i].skip) return i;
    return -1;
  }
  function focused(id) { return keys && cur >= 0 && targets[cur] && targets[cur].id === id; }

  /* a paragraph in the phone's font: lines no wider than w, typed at BODY rows */
  function para(str, x, y, w, tone, size, center) {
    var sz = size || BODY, lh = sz + 2, lines = s.fineWrap(str, w, sz);
    s.fitBox({ x: x, y: y, w: w, h: lines.length * lh });
    lines.forEach(function (ln, i) {
      var lx = center ? x + Math.max(0, Math.floor((w - s.fineMeasure(ln, sz)) / 2)) : x;
      s.fineText(ln, lx, y + i * lh, tone === undefined ? INK : tone, sz);
    });
    return lines.length * lh;
  }
  function paraH(str, w, size) { var sz = size || BODY; return s.fineWrap(str, w, sz).length * (sz + 2); }
  /* a key whose label is typed in the phone's font (a sentence, a ², a ×), one or two lines */
  function keyFine(r, label, st) {
    s.button(r, "", st);
    var lines = s.fineWrap(label, r.w - 8, BODY).slice(0, 2), lh = BODY + 2;
    var top = r.y + Math.floor((r.h - 2 - lines.length * lh) / 2) + 1;
    s.fitBox(r);
    lines.forEach(function (ln, i) {
      var w = s.fineMeasure(ln, BODY);
      s.fineText(ln, r.x + Math.max(3, Math.floor((r.w - w) / 2)), top + i * lh, st && st.primary ? PAPER : INK, BODY);
    });
  }
  function keyH(label, w) { return Math.max(24, s.fineWrap(label, w - 8, BODY).slice(0, 2).length * (BODY + 2) + 10); }
  /* the answer bar: right or wrong, a line in the phone's font, and the continue key */
  function bar(ok, title, line) {
    var col = s.column(), gap = s.bottomGap(), lines = line ? s.fineWrap(line, col.w, BODY) : [];
    var h = 24 + lines.length * LH + 28 + gap, y = s.H - h;
    s.cover(0, y, s.W, h);
    s.rect(0, y, s.W, h, PAPER); s.rect(0, y, s.W, 2, INK);
    s.fitBox({ x: 0, y: y, w: s.W, h: h });
    if (!ok) s.dither(0, y + 2, s.W, 2, INK);
    var tx0 = col.x;
    if (ok) { s.icon("check", tx0, y + 8, INK); tx0 += 16; }
    s.text(title, tx0, y + 6, INK, 1);
    lines.forEach(function (ln, i) { s.fineText(ln, col.x, y + 22 + i * LH, DARK, BODY); });
    var key = { x: col.x, y: s.H - gap - 24, w: col.w, h: 24 };
    s.button(key, TXT.next, { primary: true, focus: focused("next") });
    return [{ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }];
  }
  function topPips() {
    var col = s.column(), l = lesson();
    s.pips({ x: col.x, y: 8, w: col.w, h: 6 }, l.steps.length, les.step);
    return 20;
  }
  /* the picture's frame: an inked card on the paper, the drawing inside it */
  function panel(r) { s.card(r); return { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 8 }; }

  function drawLesson() {
    var sp = stepSpec();
    s.clear();
    if (sp.t === "card") return drawCard(sp);
    if (sp.t === "play") return drawPlay(sp);
    if (sp.t === "try") return drawTry(sp);
    if (sp.t === "quiz") return drawQuiz(sp);
    if (sp.t === "code") return drawCode(sp);
    return drawSum(sp);
  }
  function footKey(label, primary, id) {
    var col = s.column(), r = { x: col.x, y: s.H - s.bottomGap() - 24, w: col.w, h: 24 };
    s.button(r, label, { primary: primary !== false, focus: focused(id || "next") });
    return { id: id || "next", r: r };
  }

  /* --- a card: picture over a few lines --- */
  var picCache = {};
  function picFrame(p) {
    var key = JSON.stringify(p);
    if (picCache[key]) return picCache[key];
    var run = Algos.run(p), fr = run.frames, k = 0;
    if (p.at === "last") k = fr.length - 1;
    else if (isFinite(p.at)) k = Math.min(fr.length - 1, p.at);
    else if (p.after) {
      var seen = 0;
      for (var i = 0; i < fr.length; i++) if (fr[i].say[0] === p.after) { if (seen === (p.nth || 0)) { k = i; break; } seen++; }
    }
    picCache[key] = fr[k];
    return fr[k];
  }
  function drawCard(sp) {
    var top = topPips(), col = s.column(), foot = 24 + s.bottomGap() + 6;
    var text = tx(sp), size = BODY, th = paraH(text, col.w - 4, size);
    var room = s.H - top - foot - 6;
    /* a long card on the smallest screen types its words a row or two smaller rather than run under the key */
    while (room - th - 8 < 52 && size > BODY - 2) { size--; th = paraH(text, col.w - 4, size); }
    /* the picture takes what the words leave, up to a square on a tall phone */
    var ph = Math.max(40, Math.min(s.H >= 280 ? Math.min(180, col.w) : 110, room - th - 8));
    var block = ph + 8 + th, y = top + Math.max(0, Math.floor((room - block) / 3));
    var inner = panel({ x: col.x, y: y, w: col.w, h: ph });
    if (typeof sp.pic === "string") Viz.pic(s, inner, sp.pic);
    else Viz.draw(s, inner, null, picFrame(sp.pic), 1, sp.pic.mode);
    para(text, col.x + 2, y + ph + 8, col.w - 4, INK, size);
    return [footKey(TXT.next, true), { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }];
  }

  /* --- play: the run, its caption and counters, the controls --- */
  function counters(sp, f) {
    var bits = [];
    (sp.c || []).forEach(function (c) {
      var n = f.c[c] !== undefined ? f.c[c] : c === "cmp" || c === "looks" ? f.c.cmp : f.c.mv;
      bits.push(TXT[c] + " " + n);
    });
    return bits.join("  ");
  }
  /* a key's drawn mark, 9 rows tall, centred on the key's face (the face is r.h - 2 rows, its rule under it) */
  function mark(name, r, t) {
    var cx = r.x + Math.floor(r.w / 2), cy = r.y + Math.floor((r.h - 2) / 2), i;
    if (name === "play") for (i = 0; i < 5; i++) s.rect(cx - 2 + i, cy - 4 + i, 1, 9 - 2 * i, t);
    if (name === "pause") { s.rect(cx - 4, cy - 4, 3, 9, t); s.rect(cx + 1, cy - 4, 3, 9, t); }
    if (name === "step") { for (i = 0; i < 5; i++) s.rect(cx - 4 + i, cy - 4 + i, 1, 9 - 2 * i, t); s.rect(cx + 2, cy - 4, 2, 9, t); }
    if (name === "replay") {
      /* an open ring turning clockwise, its arrowhead at the top */
      var ring = ["..###..", ".#...#.", "#.....#", "#......", "#......", "#.....#", ".#...#.", "..###.."];
      ring.forEach(function (row, j) { for (var q = 0; q < row.length; q++) if (row.charAt(q) === "#") s.rect(cx - 4 + q, cy - 4 + j, 1, 1, t); });
      s.rect(cx + 1, cy - 1, 5, 1, t); s.rect(cx + 2, cy, 3, 1, t); s.rect(cx + 3, cy + 1, 1, 1, t);
    }
  }
  function drawPlay(sp) {
    var st = les.st, top = topPips(), col = s.column(), gap = s.bottomGap();
    var f = st.run.frames[st.i], cap = st.fresh ? tx(sp) : WORDS.say(f.say[0], f.say[1], LANG);
    /* the caption keeps two lines; what the run will show may take three, or a smaller size. The play key is the
       filled one meanwhile, so the words need not say to press it. */
    var capSize = BODY, capLines = Math.max(2, s.fineWrap(cap, col.w - 4, capSize).length);
    while (capLines > 3 && capSize > BODY - 2) { capSize--; capLines = Math.max(2, s.fineWrap(cap, col.w - 4, capSize).length); }
    var capH = capLines * (capSize + 2), cnt = counters(sp, f), cntH = cnt ? 15 : 0;
    var keysY = s.H - gap - 24, vizH = keysY - 6 - cntH - capH - 6 - top;
    var inner = panel({ x: col.x, y: top, w: col.w, h: vizH });
    Viz.draw(s, inner, st.prev, f, slideT(st), sp.mode);
    var y = top + vizH + 5;
    para(cap, col.x + 2, y, col.w - 4, INK, capSize);
    if (cnt) { s.fitBox({ x: col.x, y: y + capH + 1, w: col.w, h: 13 }); s.center(cnt, col.x, col.w, y + capH + 1, DARK, 1); }
    var out = [{ id: "toggle", r: { x: col.x, y: top, w: col.w, h: vizH }, skip: true }];
    var last = st.i >= st.run.frames.length - 1;
    /* the transport: New and Next in words, step and play / pause / replay as drawn marks, as on a tape deck;
       a word like "Replay" ran past a quarter of the smallest screen (owner, 2026-12-11) */
    var toggle = last ? "replay" : st.playing ? "pause" : "play", race = sp.algo === "race";
    var keys2 = race ? [{ id: "one", ic: "step" }, { id: "toggle", ic: toggle }, { id: "next", lb: TXT.next }]
      : [{ id: "new", lb: TXT.newData }, { id: "one", ic: "step" }, { id: "toggle", ic: toggle }, { id: "next", lb: TXT.next }];
    var icW = race ? Math.floor((col.w - 8) / 3) : 28, nWords = race ? 1 : 2, nIcons = 2;
    var wordW = Math.floor((col.w - 4 * (keys2.length - 1) - nIcons * icW) / nWords), x = col.x;
    keys2.forEach(function (k, i) {
      var w = i === keys2.length - 1 ? col.x + col.w - x : k.ic ? icW : wordW, r = { x: x, y: keysY, w: w, h: 24 };
      var st2 = { primary: k.id === "next" ? last : k.id === "toggle" && !last, focus: focused(k.id) };
      if (k.ic) { s.button(r, "", st2); mark(k.ic, r, st2.primary ? PAPER : INK); }
      else s.button(r, k.lb, st2);
      out.push({ id: k.id, r: r, prime: k.id === "toggle" });
      x += w + 4;
    });
    return out;
  }
  function playPress(id) {
    var st = les.st, last = st.i >= st.run.frames.length - 1;
    if (id === "next") { nextStep(); return; }
    if (id === "new") { st.fresh = false; st.run = Algos.run(stepSpec()); st.i = 0; st.prev = null; st.playing = true; st.next = Date.now() + 500; sfx("tap"); startTicks(); return; }
    if (st.fresh && id === "toggle") {
      /* the first play shows the first frame's own words for a whole step before the run moves on */
      st.fresh = false; st.playing = true; st.next = Date.now() + STEP_MS;
      sfx("tap");
      startTicks();
      draw();
      return;
    }
    st.fresh = false;
    if (id === "one") {
      st.playing = false;
      if (!last) { advance(st); sfx("move"); startTicks(); }
      else { st.i = 0; st.prev = null; draw(); }
      return;
    }
    if (id === "toggle") {
      if (last) { st.i = 0; st.prev = null; st.playing = true; st.next = Date.now() + 500; }
      else { st.playing = !st.playing; st.next = Date.now() + 250; }
      sfx("tap");
      startTicks();
      draw();
    }
  }

  /* --- try: the run, a question, the answers --- */
  function drawTry(sp) {
    var st = les.st, top = topPips(), col = s.column(), gap = s.bottomGap(), out = [];
    var f = st.run.frames[st.i], ask = st.phase === "ask" || st.phase === "fb" ? f.ask : null;
    /* the bottom: two answer keys, or a hint line (tap a box), or Start / the score's two keys */
    var bottomH = 24 + gap + 4;
    var line;
    if (st.phase === "ready") line = tx(sp);
    else if (ask) line = WORDS.say(ask.q, ask.v, LANG);
    else if (st.phase === "ok") line = TXT.right;
    else if (st.phase === "end") line = fmt(TXT.score, { r: st.right, n: st.total });
    else line = WORDS.say(f.say[0], f.say[1], LANG);
    var capH = Math.max(2, s.fineWrap(line, col.w - 4, BODY).length) * LH;
    var markH = 10;
    var vizH = s.H - bottomH - capH - markH - 8 - top;
    if (st.phase === "fb") vizH = Math.max(40, vizH);
    var inner = panel({ x: col.x, y: top, w: col.w, h: vizH });
    var g = Viz.draw(s, inner, st.prev, f, slideT(st), sp.mode);
    /* the marks of the answers so far: a filled square for right, a struck one for wrong */
    var my = top + vizH + 3, mw = 8, mx = col.x + Math.floor((col.w - st.total * (mw + 3)) / 2);
    for (var i = 0; i < st.total; i++) {
      var bx = mx + i * (mw + 3);
      if (i < st.marks.length && st.marks[i]) s.rect(bx, my, mw, 6, INK);
      else if (i < st.marks.length) { s.frame(bx, my, mw, 6, INK); s.rect(bx + 1, my + 2, mw - 2, 2, INK); }
      else s.frame(bx, my, mw, 6, MID);
    }
    var cy = my + markH;
    para(line, col.x + 2, cy, col.w - 4, st.phase === "ok" ? INK : INK);
    if (st.phase === "ok") s.icon("check", col.x + col.w - 12, cy + 2, INK);
    var ky = s.H - gap - 24, half = Math.floor((col.w - 4) / 2);
    if (st.phase === "ready") out.push(footKey(TXT.tryStart, true, "start"));
    else if (st.phase === "end") {
      var a = { x: col.x, y: ky, w: half, h: 24 }, b = { x: col.x + half + 4, y: ky, w: col.w - half - 4, h: 24 };
      s.button(a, TXT.tryAgain, { focus: focused("again") }); s.button(b, TXT.next, { primary: true, focus: focused("next") });
      out.push({ id: "again", r: a }, { id: "next", r: b });
    } else if (ask && ask.kind === "yn") {
      ask.opts.forEach(function (o, j) {
        var r = { x: col.x + j * (half + 4), y: ky, w: j ? col.w - half - 4 : half, h: 24 }, st2 = { focus: focused("yn" + j) };
        if (st.phase === "fb") { if (j === ask.ans) st2.right = true; else if (j === st.pick) st2.wrong = true; }
        keyFine(r, WORDS.opt(o, LANG), st2);
        out.push({ id: "yn" + j, r: r });
      });
    } else if (ask && ask.kind === "tap") {
      s.fitBox({ x: col.x, y: ky + 5, w: col.w, h: 13 });
      s.center(TXT[ask.hint] || TXT.tapHint, col.x, col.w, ky + 5, DARK, 1);
      Viz.hits(g, f).forEach(function (h) {
        var k = h.k, cr = h.r;
        if (st.phase === "fb" && ask.ans.indexOf(k) >= 0) s.corners(cr);
        if (st.phase === "fb" && k === st.pick && ask.ans.indexOf(k) < 0) { s.rect(cr.x + 1, cr.y + Math.floor(cr.h / 2), cr.w - 2, 1, INK); }
        if (focused("c" + k)) s.corners(cr, DARK);
        out.push({ id: "c" + k, r: cr });
      });
    }
    if (st.phase === "fb") return bar(false, TXT.wrong, fmt(TXT.answerIs, { a: answerText(f) }));
    return out;
  }
  function tryPress(id) {
    var st = les.st;
    if (id === "start" && st.phase === "ready") { st.phase = "run"; st.next = Date.now() + 300; sfx("tap"); startTicks(); return; }
    if (id === "again") { newTry(stepSpec()); st = les.st; st.phase = "run"; st.next = Date.now() + 300; sfx("tap"); startTicks(); return; }
    if (id === "next" && st.phase === "end") { nextStep(); return; }
    if ((id === "next" || id === "anywhere") && st.phase === "fb") { afterWrong(); return; }
    if (st.phase !== "ask") return;
    if (/^yn\d$/.test(id)) answerTry(Number(id.slice(2)));
    else if (/^c\d+$/.test(id)) answerTry(Number(id.slice(1)));
  }

  /* --- a question with a few answers --- */
  function drawQuiz(sp) {
    var st = les.st, top = topPips(), col = s.column(), gap = s.bottomGap(), out = [];
    var q = tx(sp), opts = st.order.map(function (k) { return pick2(sp.opts[k]); }), room = s.H - top - gap - 4;
    /* the roomy layout first; on a short screen a smaller question and tighter keys, then short answers two a row */
    var qs = 13, kg = 5, qh, hs, keysH, cols = 1;
    function measureQ() {
      qh = paraH(q, col.w - 12, qs);
      hs = opts.map(function (o) { return cols === 2 ? 24 : keyH(o, col.w); });
      keysH = 0;
      hs.forEach(function (h, i) { if (cols === 1 || i % 2 === 0) keysH += h + kg; });
    }
    measureQ();
    if (qh + 14 + 10 + keysH > room) { qs = BODY; kg = 3; measureQ(); }
    if (qh + 14 + 10 + keysH > room && opts.every(function (o) { return s.fineMeasure(o, BODY) <= (col.w - 4) / 2 - 10; })) { cols = 2; measureQ(); }
    /* still too tall (a long question over three long answers on the smallest screen): the question shrinks */
    while (qh + 14 + 10 + keysH > room && qs > BODY - 2) { qs--; measureQ(); }
    var cardH = qh + 14;
    /* from the top: the answer bar then covers as little of the answers as it can */
    var y = top + Math.max(4, Math.min(12, Math.floor((room - cardH - 10 - keysH) / 3)));
    s.card({ x: col.x, y: y, w: col.w, h: cardH });
    para(q, col.x + 6, y + 7, col.w - 12, INK, qs);
    var ky = y + cardH + 10, half = Math.floor((col.w - 4) / 2);
    opts.forEach(function (o, i) {
      var r = cols === 2 ? { x: col.x + (i % 2) * (half + 4), y: ky + Math.floor(i / 2) * (24 + kg), w: i % 2 ? col.w - half - 4 : half, h: 24 }
        : { x: col.x, y: ky, w: col.w, h: hs[i] }, k = st.order[i], st2 = { focus: focused("o" + i) };
      if (st.phase === "fb") { if (k === sp.ans) st2.right = true; else if (i === st.sel) st2.wrong = true; }
      keyFine(r, o, st2);
      out.push({ id: "o" + i, r: r });
      if (cols === 1) ky += hs[i] + kg;
    });
    if (st.phase === "fb") {
      var ok = st.order[st.sel] === sp.ans;
      return bar(ok, ok ? TXT.right : TXT.wrong, pick2(sp.why));
    }
    return out;
  }
  function quizPress(id) {
    var st = les.st, sp = stepSpec();
    if (st.phase === "fb") { if (id === "next" || id === "anywhere") nextStep(); return; }
    if (!/^o\d$/.test(id)) return;
    st.sel = Number(id.slice(1));
    st.phase = "fb";
    les.asked++;
    if (st.order[st.sel] === sp.ans) { les.right++; sfx("ok"); } else sfx("err");
    draw();
  }

  /* --- pseudocode: lopix12 letters, a line each --- */
  function drawCode(sp) {
    var top = topPips(), col = s.column(), foot = 24 + s.bottomGap() + 6;
    /* a line a row of 14, or 13 on a short screen; the title goes before a line would */
    var lines = sp.lines, room = s.H - top - foot, lh = lines.length * 14 + 27 <= room ? 14 : 13;
    var head = lines.length * lh + 27 <= room ? 17 : 0, bodyH = lines.length * lh + 10 + head;
    var y = top + Math.max(0, Math.floor((room - bodyH) / 3));
    if (head) { s.fitBox({ x: col.x, y: y, w: col.w, h: 15 }); s.text(TXT.codeTitle, col.x + 2, y, DARK, 1); }
    var r = { x: col.x, y: y + head, w: col.w, h: lines.length * lh + 10 };
    s.rect(r.x + 2, r.y + 2, r.w, r.h, DARK);
    s.rect(r.x, r.y, r.w, r.h, INK);
    s.fitBox({ x: r.x + 4, y: r.y + 5, w: r.w - 8, h: r.h - 8 });
    lines.forEach(function (ln, i) {
      var t = ln.indexOf("#") >= 0 ? MID : PAPER;
      s.text(s.clip(ln, r.w - 10, 1), r.x + 6, r.y + 5 + i * lh, t, 1);
    });
    return [footKey(TXT.next, true), { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }];
  }

  /* --- the recap: the cost in big type, a few lines --- */
  function drawSum(sp) {
    var top = topPips(), col = s.column(), foot = 24 + s.bottomGap() + 6;
    var bigSize = s.fineMeasure(sp.big, 26) <= col.w - 16 ? 26 : s.fineMeasure(sp.big, 18) <= col.w - 16 ? 18 : 13;
    var text = tx(sp), size = BODY, th = paraH(text, col.w - 12, size);
    var boxH = bigSize + 18, block = 15 + boxH + 10 + th, room = s.H - top - foot - 4;
    /* a long recap on the smallest screen: a smaller cost line first, then the words a row or two smaller,
       so nothing runs under the key */
    while (block > room && (bigSize > 18 || size > BODY - 2)) {
      if (bigSize > 18) bigSize = 18; else { size--; th = paraH(text, col.w - 12, size); }
      boxH = bigSize + 18; block = 15 + boxH + 10 + th;
    }
    var y = top + Math.max(2, Math.floor((s.H - top - foot - block) / 3));
    /* the heading drops the "Recap" word, then the lesson's name, rather than run off the screen */
    var head = TXT.sumTitle + " \u00b7 " + tx(lesson());
    if (s.measure(head, 1) > col.w - 4) head = tx(lesson());
    if (s.measure(head, 1) > col.w - 4) head = TXT.sumTitle;
    s.fitBox({ x: col.x, y: y, w: col.w, h: 15 });
    s.text(head, col.x + 2, y, DARK, 1);
    var r = { x: col.x, y: y + 16, w: col.w, h: boxH };
    s.rect(r.x + 2, r.y + 2, r.w, r.h, DARK);
    s.rect(r.x, r.y, r.w, r.h, INK);
    s.fitBox(r);
    var bw = s.fineMeasure(sp.big, bigSize);
    s.fineText(sp.big, r.x + Math.floor((r.w - bw) / 2), r.y + Math.floor((r.h - bigSize) / 2), PAPER, bigSize);
    para(text, col.x + 6, r.y + r.h + 10, col.w - 12, INK, size);
    return [footKey(les.step + 1 >= lesson().steps.length ? TXT.finish : TXT.next, true), { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true }];
  }

  /* ================= the finish card ================= */
  function drawDone() {
    var l = LESSONS[les.n], nx = nowLesson(), lg = data.prog.log || [];
    var labels = [], t = today();
    for (var i = 6; i >= 0; i--) {
      var d = LoLearn.srs.addDays(t, -i);
      labels.push(TXT.week[new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay()]);
    }
    var m = { keys: keys, focus: keys && targets[cur] ? targets[cur].id : "", end: {
      title: TXT.doneTitle, sub: tx(l),
      stats: [[TXT.doneRight, les.asked ? les.right + "/" + les.asked : "-"], [TXT.doneSteps, String(l.steps.length)],
        [TXT.doneLessons, doneIds().length + "/" + LESSONS.length]],
      week: LoLearn.progress.week(lg, t), weekLabels: labels,
      goal: nx >= 0 ? fmt(TXT.goalNext, { t: tx(LESSONS[nx]) }) : TXT.goalDone } };
    return LoLearn.views.done(s, m, TXT);
  }

  /* ================= help (the runtime's ⋯ menu) ================= */
  var HELP = {
    zh: ["怎么学", "每课几步：先看图，再看算法真的跑一遍，然后你来预测它下一步做什么，最后想一想、看伪代码和小结。",
      "动画", "每段动画先停在开头，说清楚它要演示什么。点画面或三角形的播放键开始和暂停，三角加一竖的键一次走一步，「换数」换一组新的数再跑。放完以后，播放键变成带箭头的圆圈，点它重播。",
      "选课", "每个单元的第一课一开始就打开着，想学哪部分可以直接点进去。学完一课，下一课就打开了。",
      "你来试", "算法跑到要做决定的地方会停下来问你：点答案，或者点一格。每次的数都不一样。",
      "离开", "随时可以离开，下次从同一步接着学。",
      "内容来源", "文字为本 app 原创。课程顺序和讲法参考两本开放教材：Pat Morin《Open Data Structures》(CC BY 2.5) 和 Jeff Erickson《Algorithms》(CC BY 4.0)。",
      "许可", "MIT 许可。"],
    en: ["How it works", "Each lesson has a few steps: a picture, the algorithm running for real, then you predict its next move, a question, the pseudocode and a recap.",
      "Watching", "Each animation waits at its start and says what it will show. Tap the picture or the triangle key to play and pause, the triangle with a bar to go one step, and New for fresh numbers. When the run ends, the play key turns into a ring with an arrow: tap it to watch again.",
      "Choosing", "The first lesson of every unit is open from the start, so you can go straight to the part you want. Finishing a lesson opens the next one.",
      "Trying", "Where the algorithm has a choice to make it stops and asks you: tap an answer, or tap a box. The numbers are new every time.",
      "Leaving", "Leave whenever you like; next time you start at the same step.",
      "Sources", "The words are written for this app. The order of topics and the way they are explained follow two open textbooks: Pat Morin, Open Data Structures (CC BY 2.5), and Jeff Erickson, Algorithms (CC BY 4.0).",
      "Licence", "MIT License."]
  };
  function openHelp() {
    if (view === "help") return;
    helpFrom = view;
    if (view === "lesson") stopTimer();
    if (view === "title") document.body.className = "learn";
    view = "help"; helpScroll = 0;
    if (!timer) startBlink();
    draw();
  }
  function drawHelp() {
    var col = s.column(), list = HELP[LANG], head = 24, y = head + 8 - helpScroll, i;
    s.clear();
    for (i = 0; i < list.length; i += 2) {
      s.fitBox({ x: col.x, y: y, w: col.w, h: 13 });
      s.text(list[i], col.x + 2, y, INK, 1);
      s.rect(col.x + 2, y + 14, s.measure(list[i], 1), 1, MID);
      y += 19;
      y += para(list[i + 1], col.x + 2, y, col.w - 4, DARK) + 12;
    }
    helpMax = Math.max(0, y + helpScroll - s.H + 12);
    s.cover(0, 0, s.W, head);
    s.rect(0, 0, s.W, head, INK);
    var bk = { x: col.x, y: 1, w: 26, h: 22 };
    s.icon("back", bk.x + 4, bk.y + 6, PAPER);
    s.fitBox({ x: col.x + 30, y: 6, w: col.w - 30, h: 13 });
    s.text(TXT.helpTitle, col.x + 30, 6, PAPER, 1);
    return [{ id: "back", r: bk }];
  }

  /* ================= input ================= */
  function press(id) {
    if (!id) return;
    if (view === "path") {
      if (id === "back") { back(); return; }
      if (/^n\d+$/.test(id)) {
        var n = Number(id.slice(1));
        if (reachable(n)) { sfx("tap"); openLesson(n); return; }
        sfx("err");
        pathM.lockNote = fmt(TXT.locked, { t: n });
        pathM.lockUntil = Date.now() + 2500;
        draw();
      }
      return;
    }
    if (view === "help") { if (id === "back") back(); return; }
    if (view === "done") { if (id === "next" || id === "anywhere") openPath(); return; }
    if (view !== "lesson") return;
    var t = les.st.t;
    if (t === "play") return playPress(id === "anywhere" ? "" : id);
    if (t === "try") return tryPress(id);
    if (t === "quiz") return quizPress(id);
    if (id === "next" || id === "anywhere") nextStep();
  }

  canvas.addEventListener("pointerdown", function (e) {
    keys = false;
    flick.stop();
    var p = s.point(e);
    drag = { y0: p.y, y: p.y, moved: false, scroll0: view === "path" ? pathM.scroll : helpScroll, id: e.pointerId };
    flick.down(p.y, Date.now());
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || (view !== "path" && view !== "help")) return;
    var p = s.point(e);
    flick.move(p.y, Date.now());
    if (Math.abs(p.y - drag.y0) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (view === "path") pathM.scroll = Math.round(Math.max(0, Math.min(pathM.maxScroll || 0, drag.scroll0 - (p.y - drag.y0))));
    else helpScroll = Math.round(Math.max(0, Math.min(helpMax, drag.scroll0 - (p.y - drag.y0))));
    draw();
  });
  canvas.addEventListener("pointerup", function (e) {
    if (!drag) return;
    var d = drag, p = s.point(e);
    drag = null;
    if (d.moved) { flick.up(p.y, Date.now()); if (flick.moving() && !timer) startBlink(); return; }
    if (!mayTap()) return;
    var i = LoLearn.ui.hit(targets, p);
    if (i >= 0) press(targets[i].id);
  });
  canvas.addEventListener("pointercancel", function () { drag = null; });

  if (typeof PAD !== "undefined" && PAD.on) {
    PAD.on("press", function (b) {
      if (view === "title") { if (titleMenu && loaded) titleMenu.press(b); return; }
      if (b === "b") { back(); return; }
      if (b === "a" || b === "start") {
        keys = true;
        if (cur >= 0 && targets[cur]) press(targets[cur].id);
        else if (view === "lesson" || view === "done") press("next");
        return;
      }
      if (b === "up" || b === "down" || b === "left" || b === "right") {
        if (view === "path" && !keys) { keys = true; cur = firstKey(); }
        keys = true;
        var i = LoLearn.ui.nav(targets, Math.max(0, cur), b);
        if (i >= 0) cur = i;
        if (view === "path" && targets[cur]) {
          var r = targets[cur].r;
          if (r.y < 30) pathM.scroll = Math.max(0, pathM.scroll - 40);
          if (r.y + r.h > s.H - 30) pathM.scroll = Math.min(pathM.maxScroll || 0, pathM.scroll + 40);
        }
        draw();
      }
    });
    PAD.on("help", openHelp);
  }
  window.addEventListener("resize", function () { if (view !== "title") draw(); });

  /* ---- start: read the save, then the title ---- */
  function start(saved) {
    if (saved && typeof saved === "object") {
      data.prog = LoLearn.progress.readProgress(saved.prog);
      if (saved.at && typeof saved.at === "object") for (var k in saved.at) if (isFinite(saved.at[k])) data.at[k] = Math.floor(saved.at[k]);
      if (saved.right && typeof saved.right === "object") data.right = saved.right;
      if (typeof saved.last === "string") data.last = saved.last;
    }
    loaded = true;
    showTitle();
  }
  showTitle();
  if (typeof PAD !== "undefined" && PAD.load) PAD.load(KEY).then(start, function () { start(null); });
  else start(null);

  /* a read-only window for the tests */
  window.__algo = {
    view: function () { return view; },
    path: function () { return pathModel(); },
    titleBox: function () { return titleMenu ? titleMenu.box(0) : null; },
    lesson: function () { return les ? { n: les.n, step: les.step, t: les.st && les.st.t, phase: les.st && les.st.phase, i: les.st && les.st.i } : null; },
    targets: function () { return targets.map(function (t) { return { id: t.id, r: t.r }; }); },
    u: function () { return { u: s.u, W: s.W, H: s.H, cssW: s.cssW }; },
    open: function (n, step) { openLesson(n); if (step) { les.step = step; enterStep(); } },
    ask: function () { var st = les && les.st; return st && st.run ? st.run.frames[st.i].ask || null : null; },
    press: press,
    /* the target id of the right answer on screen now (try: a key or a box; quiz: a key), or null */
    right: function () {
      var st = les && les.st;
      if (!st) return null;
      if (st.t === "quiz") return "o" + st.order.indexOf(stepSpec().ans);
      if (st.t === "try" && st.phase === "ask") { var a = st.run.frames[st.i].ask; return a.kind === "yn" ? "yn" + a.ans : "c" + a.ans[0]; }
      return null;
    },
    data: function () { return JSON.parse(JSON.stringify(data)); }
  };
})();
