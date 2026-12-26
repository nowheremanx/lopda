/* Two Pies: the screens. One #stage with a page at a time: setup (pick, split), home, week, list, edit, words, help.
   Every tap that changes something saves at once, so leaving loses nothing (quickExit), but for words half typed. */
(function () {
  "use strict";
  var M = TPModel, W = TPWords[PAD.lang === "en" ? "en" : "zh"], X = TPx;
  var KEY = "save", ROOM = 900000;                    /* the runtime drops a save past 1 MB without a word: stop before that */
  var stage = document.getElementById("stage"), S = null, page = "", onB = null, toast = null, toastT = 0;

  /* ---- small helpers ---- */
  function el(tag, cls, kids) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    (kids || []).forEach(function (k) { if (k) e.appendChild(k); });
    return e;
  }
  function T(s, o) { return X.text(s, o); }
  function dots() { return Math.floor(stage.clientWidth / X.K); }
  function key(kids, fn, cls, label) {
    var b = el("button", "key" + (cls ? " " + cls : ""), Array.isArray(kids) ? kids : [T(kids)]);
    b.type = "button";
    if (label || !Array.isArray(kids)) b.setAttribute("aria-label", label || kids);
    b.addEventListener("click", function () { fn(b); });
    if (/\bon\b/.test(b.className)) X.invert(b, true);
    return b;
  }
  function area(id) { return W.area[id] || S.names[id] || "?"; }
  function sfx(n) { PAD.sfx(n); }
  function save() {
    S.v = 1;
    PAD.save(KEY, S);
  }
  function now() { return M.today(); }
  function md(d) { return d.slice(5).replace("-", "/").replace(/^0/, ""); }
  function dayName(n) { var t = now(); return n === t ? W.today : n === t - 1 ? W.yday : n === t - 2 ? W.bday : W.days[M.dow(n)]; }

  /* ---- pages ---- */
  /* show(name, parts, back): one page. back: where B and the runtime's back key go; none on the home and the first setup */
  function show(name, parts, back, step) {
    page = name;
    PAD_guard(null);
    clearTimeout(toastT); toast = null;
    stage.textContent = "";
    stage.className = "p-" + name;
    parts.forEach(function (p) { if (p) stage.appendChild(p); });
    onB = step || back || null;
    listenBack(back);
    cur = null;
    if (kb) keyFocus(false);
  }
  function PAD_guard(t) { if (typeof PAD.guard === "function") PAD.guard(t); }
  var backFn = null;
  function listenBack(fn) {
    if (backFn) PAD.off("back", backFn);
    backFn = fn ? function () { sfx("tap"); fn(); } : null;
    if (backFn) PAD.on("back", backFn);
  }
  function head(t, r) { return el("header", "", [T(t), r ? T(r, { tone: 1 }) : null]); }
  function foot(keys) { return el("footer", "", keys); }

  /* ---- first setup, and changing the wish later ---- */
  var draft = null;                                    /* [[id, parts]] while the wish is being made */
  function pick(first) {
    var ids = draft.map(function (x) { return x[0]; }), line, grid, goOn;
    function tell(t) { line.textContent = ""; line.appendChild(T(t)); }
    function state() {
      var n = draft.length;
      tell(n < M.MIN ? W.pickMore(M.MIN - n) : W.picked(n));
      goOn.classList.toggle("off", n < M.MIN);
    }
    function toggle(id, b) {
      var at = ids.indexOf(id);
      if (at < 0 && ids.length >= M.MAX) { sfx("err"); tell(W.pickMax); return; }
      sfx("tap");
      if (at < 0) { ids.push(id); draft.push([id, 2]); } else { ids.splice(at, 1); draft.splice(at, 1); }
      b.classList.toggle("on", at < 0); b.setAttribute("aria-pressed", String(at < 0));
      X.invert(b, at < 0 || b === cur);
      state();
    }
    line = el("div", "line");
    grid = el("div", "grid", M.PRESETS.concat(Object.keys(S.names)).map(function (id) {
      var on = ids.indexOf(id) >= 0, b = key(area(id), function () { toggle(id, b); }, on ? "on" : "");
      b.setAttribute("aria-pressed", String(on));
      return b;
    }));
    goOn = key(W.next, function () {
      if (draft.length < M.MIN) { sfx("err"); tell(W.pickMore(M.MIN - draft.length)); return; }
      sfx("ok"); split(first);
    }, "big");
    show("pick", [head(W.pickTitle, "1 / 2"),
      el("main", "", [T(W.pickAsk, { max: dots() - 10 }), T(W.pickHow, { tone: 1 }), grid,
        key(W.own, function () { sfx("tap"); own(first); }, "wide"), line]),
      foot([goOn])], first ? null : home);
    state();
  }
  function own(first) {
    var input = field(8, ""), msg = T(W.ownHow, { tone: 1 });
    function done() {
      var t = M.trimName(input.value);
      if (!t) { sfx("err"); typeIn(input); return; }
      var id = null, k;
      M.PRESETS.concat(Object.keys(S.names)).forEach(function (x) { if (area(x) === t) id = x; });
      if (!id) { for (k = 1; S.names["c" + k]; k++) { /* next free */ } id = "c" + k; S.names[id] = t; save(); }
      if (draft.length < M.MAX && !draft.some(function (x) { return x[0] === id; })) draft.push([id, 2]);
      sfx("ok"); pick(first);
    }
    onEnter(input, done);
    show("own", [head(W.ownTitle), el("main", "", [T(W.ownAsk), input, msg]),
      foot([key(W.cancel, function () { sfx("tap"); pick(first); }), key(W.add, done, "on")])], first ? function () { pick(first); } : home, function () { pick(first); });
    typeIn(input);
  }
  function split(first) {
    var cv = el("canvas", "pie"), rows;
    cv.setAttribute("aria-hidden", "true");
    function draw() { X.pie(cv, M.want({ a: draft }), pieR()); }
    function pieR() { return stage.clientHeight < 560 ? 20 : 37; }
    rows = el("div", "split", draft.map(function (x, i) {
      var pips = el("span", "pips"), say = el("span", "sr");
      function pip() {
        pips.textContent = "";
        for (var k = 1; k <= 5; k++) pips.appendChild(el("i", k <= x[1] ? "f" : ""));
        say.textContent = x[1] + " / 5";
      }
      function by(d) {
        if (x[1] + d < 1 || x[1] + d > 5) { sfx("err"); return; }
        x[1] += d; sfx("tick"); pip(); draw();
      }
      pip();
      return el("div", "srow", [X.swatch(i), el("span", "nm", [T(area(x[0]))]), key("-", function () { by(-1); }, "sq", area(x[0]) + " -"), pips, say,
        key("+", function () { by(1); }, "sq", area(x[0]) + " +")]);
    }));
    show("split", [head(W.splitTitle, "2 / 2"), el("main", "", [cv, rows, T(W.splitHow, { tone: 1, max: dots() - 10, mid: true })]),
      foot([key(W.splitDone, function () {
        M.setPlan(S, now(), draft); draft = null; save(); sfx("coin"); home();
      }, "big")])], first ? function () { pick(first); } : home, function () { pick(first); });
    draw();
  }
  function wish() { var p = M.planAt(S, now()); draft = p.a.map(function (x) { return x.slice(); }); pick(false); }

  /* ---- the home: two pies and the areas as keys ---- */
  var shown = null, anim = 0;                           /* the shares the right pie shows now, for the ease to the next */
  function rowsOf(r, tap) {
    var pct = M.percents(r.real), top = Math.max(0.6, Math.max.apply(null, r.real.concat(r.want))), nm = 24;
    r.ids.forEach(function (id) { nm = Math.max(nm, Math.min(50, X.width(area(id)))); });
    return el("div", "rows" + (tap ? "" : " still"), r.ids.map(function (id, i) {
      var name = el("span", "nm", [T(area(id))]), kids = [X.swatch(i), name, X.bar(Math.max(30, dots() - nm - (tap ? 72 : 60)), r.real[i], r.want[i], top),
        el("span", "pc", [T(r.n ? pct[i] + "%" : "-")])];
      name.style.width = nm * X.K + "px";
      return tap ? key(kids, function () { sfx("tap"); tap(id); }, "row", area(id) + " " + pct[i] + "%") : el("div", "row", kids);
    }));
  }
  function sayLine(r) {
    var s = M.say(r);
    return s.k === "none" ? W.none : s.k === "few" ? W.few(s.n) : s.k === "even" ? W.even : W.lean(area(s.over), area(s.under), s.much);
  }
  function pies(r, l1, l2, small) {
    var a = el("canvas", "pie"), b = el("canvas", "pie"), n = X.K,
      box = el("div", "pies", [el("div", "", [T(l1), a]), el("div", "", [T(l2), b])]);
    a.setAttribute("aria-hidden", "true"); b.setAttribute("aria-hidden", "true");
    box.fit = function (room) {
      var rad = Math.max(18, Math.min(small || 60, Math.floor((dots() - 18) / 4) - 1, Math.floor((room / n - 17) / 2) - 1));
      box.r = rad;
      X.pie(a, r.want, rad); X.pie(b, r.real, rad);
    };
    box.draw = function (v) { X.pie(b, v, box.r); };
    return box;
  }
  function home() {
    var r = M.recent(S, now()), box = pies(r, W.want, W.lately), rows = rowsOf(r, sheet), main = el("main", "", [box, el("div", "say", [T(sayLine(r), { max: dots() - 8, mid: true })]), rows]);
    show("home", [main, foot([key(W.thisWeek, function () { sfx("tap"); weekPage(M.monday(now())); }), key(W.list, function () { sfx("tap"); list(); })])], null);
    /* the pies take what the rows leave */
    box.fit(1);
    var room = main.clientHeight - (kidsHeight(main) - box.offsetHeight) - 4;
    box.fit(room);
    /* and on a tall screen the rows take what the pies cannot use */
    var h = Math.min(58, (stage.clientHeight < 520 ? 44 : 46) + 2 * Math.floor((room - box.offsetHeight - 24) / 2 / r.ids.length));
    for (var i = 0; i < rows.children.length; i++) rows.children[i].style.height = h + "px";
    ease(box, r.real);
    if (typeof PAD.menu === "function") PAD.menu([{ id: "plan", text: W.planKey }]);
  }
  function kidsHeight(m) { var h = 0; for (var i = 0; i < m.children.length; i++) { var c = m.children[i], st = getComputedStyle(c); h += c.offsetHeight + parseFloat(st.marginTop) + parseFloat(st.marginBottom); } var s = getComputedStyle(m); return h + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom); }
  function ease(box, to) {
    var from = shown && shown.length === to.length && shown.some(function (x) { return x; }) ? shown : null, t0 = 0, me = ++anim;
    shown = to;
    if (!from || from.join() === to.join() || document.hidden) return;
    box.draw(from);
    (function step(t) {
      if (me !== anim || page !== "home") return;
      if (!t0) t0 = t || 0;
      var k = Math.min(1, ((t || 0) - t0) / 450), e = 1 - Math.pow(1 - k, 3);
      box.draw(to.map(function (x, i) { return from[i] + (x - from[i]) * e; }));
      if (k < 1) requestAnimationFrame(step);
    })(0);
  }

  /* ---- noting: an area, then a size. The day is today unless one of the two days before is tapped ---- */
  function overlay(kids, close) {
    var o = el("div", "over", [el("div", "sheet", kids)]);
    o.addEventListener("click", function (e) { if (e.target === o) { sfx("tap"); close(); } });
    stage.appendChild(o);
    onB = close; listenBack(close);
    if (kb) keyFocus(true);
    return o;
  }
  function sheet(id) {
    hideToast();
    var back = 0, o, days;
    function close() { stage.removeChild(o); onB = null; listenBack(null); if (kb) keyFocus(true); }
    days = [W.today, W.shortDays ? W.days[M.dow(now() - 1)] : W.yday, W.shortDays ? W.days[M.dow(now() - 2)] : W.bday].map(function (t, i) {
      return key(t, function () { sfx("move"); back = i; days.forEach(function (b, j) { setOn(b, j === i); }); }, i ? "" : "on");
    });
    o = overlay([el("div", "shead", [T(W.ask(area(id)), { max: dots() - 40 }), key("×", function () { sfx("tap"); close(); }, "x", W.back)]),
      sizes(0, function (s) {
        if (JSON.stringify(S).length > ROOM) { sfx("err"); close(); say(W.full, []); return; }
        var was = M.recent(S, now()), n = M.add(S, now() - back, id, s), is;
        save(); sfx("ok"); is = M.recent(S, now());
        home(); noted(n, !was.few && M.apart(is) < M.apart(was) - 0.005);
      }), el("div", "seg", days)], close);
  }
  function setOn(b, on) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); X.invert(b, on || b === cur); }
  function sizes(cur, fn) {
    var bs = [1, 2, 3].map(function (s) {
      return key([X.piece(s), T(W.size[s]), el("span", "end", [T(W.sizeHint[s], { tone: 1 })])], function () { fn(s, bs); }, "size" + (s === cur ? " on" : ""), W.size[s] + ", " + W.sizeHint[s]);
    });
    return el("div", "sizes", bs);
  }
  /* after a change: a line where the home's sentence is (a bar over the foot on another page), and two keys, words and
     undo, in place of the foot's own. Nothing is covered, so the next note can follow at once; it goes with the next page,
     or by itself */
  function say(t, keys) {
    hideToast();
    var line = stage.querySelector(".p-home .say"), foot = stage.querySelector("footer"), bar = el("div", "bar", [T(t, { max: dots() - 14, inv: true, mid: true })]), alt = keys.length ? el("footer", "", keys) : null, kids = line ? [].slice.call(line.children) : [];
    bar.setAttribute("role", "status");
    if (line) { kids.forEach(function (k) { line.removeChild(k); }); line.appendChild(bar); } else stage.insertBefore(bar, foot);
    if (alt) { foot.hidden = true; stage.appendChild(alt); }
    toast = { keys: keys, off: function () {
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      kids.forEach(function (k) { line.appendChild(k); });
      if (alt && alt.parentNode) alt.parentNode.removeChild(alt);
      foot.hidden = false;
    } };
    toastT = setTimeout(function () { var had = keys.indexOf(cur) >= 0; hideToast(); if (had && kb) keyFocus(true); }, 12000);
    if (kb) keyFocus(true);
  }
  function hideToast() { clearTimeout(toastT); var t = toast; toast = null; if (t) t.off(); }
  function noted(n, closer) {
    say(W.noted(area(n.a), W.size[n.s], closer), [key(W.write, function () { sfx("tap"); words(n, home); }),
      key(W.undo, function () { M.drop(S, n.i); save(); sfx("miss"); home(); })]);
  }
  function field(max, v) {
    var i = el("input");
    i.type = "text"; i.maxLength = max; i.value = v || ""; i.autocomplete = "off"; i.setAttribute("autocapitalize", "off"); i.setAttribute("enterkeyhint", "done");
    return i;
  }
  /* the keyboard comes up by itself only after a tap: the browser refuses a focus that no touch or key of this page asked for
     (a controller's press comes from the handheld), and says so in the console */
  function typeIn(i) { var u = navigator.userActivation; if (!u || u.isActive) i.focus(); }
  function onEnter(i, fn) { i.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); fn(); } }); }
  function words(n, then) {
    var input = field(M.WORDS, n.w), was = n.w || "";
    function done() { var t = input.value.replace(/\s+/g, " ").trim(); if (t) n.w = t; else delete n.w; save(); sfx("ok"); then(); }
    input.addEventListener("input", function () { PAD_guard(input.value !== was ? W.wordGuard : null); });
    input.setAttribute("aria-label", W.wordAsk);
    onEnter(input, done);
    show("words", [head(W.wordTitle, area(n.a) + " " + md(n.d)), el("main", "", [T(W.wordAsk), input, T(W.wordHow, { tone: 1 })]),
      foot([key(W.cancel, function () { sfx("tap"); then(); }), key(W.done, done, "on")])], home, then);
    typeIn(input);
  }

  /* ---- a week ---- */
  function weekPage(mon) {
    var t = now(), cur = M.monday(t), first = M.firstWeek(S), r = M.week(S, mon), ago = Math.round((cur - mon) / 7),
      over = mon < cur || M.dow(t) === 6, box = null, parts = [], h, tip = [], act = null, w = dots() - 24;
    if (first === null) first = cur;
    if (r.n && (!r.few || !over)) {
      box = pies(r, W.want, ago > 1 ? W.weekN(ago) : ago ? W.week1 : W.week0, stage.clientHeight < 560 ? 24 : 31);
      parts.push(box, rowsOf(r, null), el("div", "tick", [T(W.tick, { tone: 1 }), T(W.notedN(r.n), { tone: 1 })]));
    }
    if (!over) tip = [r.n ? W.open : W.noted0];
    else {
      h = M.hint(S, mon);
      if (h.k === "few") {
        parts.push(el("div", "fewnote", [T(W.fewWeek, { max: w, mid: true })].concat(S.notes.filter(function (n) { var d = M.num(n.d); return d >= mon && d < mon + 7; })
          .sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i; })
          .map(function (n) { return el("div", "fr", [T(W.days[M.dow(M.num(n.d))], { tone: 1 }), T(area(n.a)), el("span", "end", [T(W.size[n.s])])]); }))));
        tip = [W.fewCalm];
      } else if (h.k === "plan") { tip = [W.hPlan(area(h.area), h.over)]; act = key(W.hPlanKey, function () { sfx("tap"); wish(); }); }
      else if (h.k === "out" || h.k === "short") {
        tip = [h.k === "out" ? W.hOut(area(h.area), h.weeks) : W.hShort(area(h.area))];
        /* what to do about it is only said while it can still be done */
        if (ago < 2) tip.push(h.day >= 0 ? W.hDay(area(h.area), W.days[h.day]) : W.hAny(area(h.area)));
      } else tip = [h.k === "rising" ? W.hRise(area(h.area)) : W.hEven];
    }
    /* the line is what the page is for: on a small screen it comes first, where it is seen without scrolling */
    parts[stage.clientHeight < 560 && box ? "unshift" : "push"](el("div", "tip", tip.map(function (s) { return T(s, { max: w, inv: true }); }).concat([act])));
    show("week", [head(ago === 0 ? W.week0 : ago === 1 ? W.week1 : W.weekN(ago), md(M.str(mon)) + "-" + md(M.str(mon + 6))), el("main", "", parts),
      foot([key(W.prev, function () { if (mon <= first) { sfx("err"); return; } sfx("move"); weekPage(mon - 7); }, mon <= first ? "off" : ""),
        mon < cur ? key(W.nxt, function () { sfx("move"); weekPage(mon + 7); }) : key(W.back, function () { sfx("tap"); home(); })])], home);
    if (box) box.fit(400);
  }

  /* ---- the notes ---- */
  function list(limit, keep) {
    var all = M.listed(S), max = limit || 60, main = el("main", ""), last = "", n;
    if (!all.length) main.appendChild(el("div", "say", [T(W.listNone, { tone: 1 })]));
    all.slice(0, max).forEach(function (x) {
      if (x.d !== last) { last = x.d; n = M.num(x.d); main.appendChild(el("div", "day", [T(dayName(n) + " " + md(x.d) + (x.d.slice(0, 4) !== M.str(now()).slice(0, 4) ? " " + x.d.slice(0, 4) : ""), { tone: 1 })])); }
      var pips = el("span", "pips");
      for (var k = 0; k < M.WEIGHT[x.s]; k++) pips.appendChild(el("i", "f"));
      main.appendChild(key([el("span", "nm", [T(area(x.a))]), pips, el("span", "wd", [x.w ? fitText(x.w, dots() - 100) : null]), el("span", "end", [T("→", { tone: 1 })])],
        function () { sfx("tap"); edit(x, max); }, "note", area(x.a) + ", " + W.size[x.s] + (x.w ? ", " + x.w : "")));
    });
    if (all.length > max) main.appendChild(key(W.older, function () { sfx("tap"); var y = main.scrollTop; list(max + 60, y); }, "wide"));
    show("list", [head(W.list, all.length ? W.notedN(all.length) : ""), main, foot([key(W.planKey, function () { sfx("tap"); wish(); }), key(W.back, function () { sfx("tap"); home(); })])], home);
    if (keep) main.scrollTop = keep;
  }
  /* one line of the player's words, cut with a "…" */
  function fitText(s, max) {
    if (!X.has(s) || X.width(s) <= max) return T(s);
    while (s && X.width(s + "…") > max) s = s.slice(0, -1);
    return T(s + "…");
  }
  function edit(n, limit) {
    var t = now(), chips, dayT = el("span", "dt"), later;
    function back() { list(limit); }
    function touch() { save(); }
    function day(d) {
      var k = M.num(n.d) + d;
      if (k > t || k < t - 400) { sfx("err"); return; }
      n.d = M.str(k); touch(); sfx("move"); drawDay();
    }
    function drawDay() { dayT.textContent = ""; dayT.appendChild(T(dayName(M.num(n.d)) + " " + md(n.d))); later.classList.toggle("off", M.num(n.d) >= t); }
    var at = M.ids(M.planAt(S, t));
    if (at.indexOf(n.a) < 0) at = at.concat(n.a);
    chips = at.map(function (id) {
      return key(area(id), function () { n.a = id; touch(); sfx("move"); chips.forEach(function (b, i) { setOn(b, at[i] === id); }); }, id === n.a ? "on" : "");
    });
    later = key("+", function () { day(1); }, "sq", W.editDay + " +");
    show("edit", [head(W.editTitle), el("main", "", [el("div", "grid", chips),
      sizes(n.s, function (s, bs) { n.s = s; touch(); sfx("move"); bs.forEach(function (b, i) { setOn(b, i + 1 === s); }); }),
      el("div", "drow", [T(W.editDay), key("-", function () { day(-1); }, "sq", W.editDay + " -"), dayT, later]),
      key([n.w ? fitText(n.w, dots() - 20) : T(W.wordNone, { tone: 1 })], function () { sfx("tap"); words(n, function () { edit(n, limit); }); }, "wide", n.w || W.wordNone)]),
      foot([key(W.del, function () {
        M.drop(S, n.i); save(); sfx("miss"); list(limit);
        say(W.dropped(area(n.a), W.size[n.s]), [key(W.undo, function () { S.notes.push(n); save(); sfx("ok"); list(limit); })]);
      }), key(W.done, function () { sfx("tap"); back(); }, "on")])], home, back);
    drawDay();
  }

  function help() {
    if (page === "help" || !S || !S.plans.length) return;
    show("help", [head(W.helpTitle), el("main", "", W.help.map(function (h) { return el("section", "", [T(h[0]), T(h[1], { tone: 1, max: dots() - 10 })]); })),
      foot([key(W.back, function () { sfx("tap"); home(); }, "on")])], home);
  }

  /* ---- keys: a keyboard, a controller or a remote walks from key to key by where they are on the screen ---- */
  /* The cursor is the app's own (.cur), not the browser's focus: a controller's press reaches the app as a message, and a
     browser may refuse focus() without a touch or a key in this very page. */
  var kb = false, cur = null;
  function point(b) {
    if (cur && cur !== b) { cur.classList.remove("cur"); if (cur.classList.contains("key") && !cur.classList.contains("on")) X.invert(cur, false); }
    cur = b;
    if (b) { b.classList.add("cur"); if (b.classList.contains("key")) X.invert(b, true); b.scrollIntoView({ block: "nearest" }); }
  }
  function live() {
    var top = stage.querySelector(".over") || stage, a = top.querySelectorAll("button,input"), out = [];
    for (var i = 0; i < a.length; i++) if (a[i].offsetParent !== null ) out.push(a[i]);
    return out;
  }
  function keyFocus(on) {
    if (!kb) return;
    var a = live(), w = null;
    if (!a.length) return;
    a.forEach(function (b) { if (!w && b.classList.contains("on") && b.parentNode.className !== "seg") w = b; });
    if (toast && on) w = toast.keys[0] || w;
    w = stage.querySelector(".over .size") || w;
    point(w && page !== "pick" ? w : a[0]);
  }
  function walk(d) {
    var a = live(), c = cur, i = a.indexOf(c);
    if (!kb || i < 0) { kb = true; keyFocus(true); sfx("move"); return; }
    var q = c.getBoundingClientRect(), best = null, bs = 1e9, x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2;
    a.forEach(function (b) {
      if (b === c) return;
      var r = b.getBoundingClientRect(), bx = (r.left + r.right) / 2, by = (r.top + r.bottom) / 2, along, off;
      if (d === "up" || d === "down") { along = d === "down" ? r.top - q.bottom : q.top - r.bottom; off = x >= r.left && x <= r.right ? 0 : Math.min(Math.abs(x - r.left), Math.abs(x - r.right)); }
      else { along = d === "right" ? r.left - q.right : q.left - r.right; off = y >= r.top && y <= r.bottom ? 0 : Math.abs(by - y) * 6; if (off > q.height * 5) return; }
      if (along < -2) return;
      var s = along * 2 + off + Math.abs(d === "up" || d === "down" ? bx - x : 0) * 0.02;
      if (s < bs) { bs = s; best = b; }
    });
    if (best) { point(best); sfx("move"); return; }
    var m = stage.querySelector("main");
    if (m && (d === "up" || d === "down")) m.scrollTop += d === "down" ? 60 : -60;
  }
  /* a finger puts the cursor away */
  document.addEventListener("pointerdown", function () { if (kb) { kb = false; point(null); } }, true);
  PAD.on("press", function (b) {
    if (b === "up" || b === "down" || b === "left" || b === "right") walk(b);
    else if (b === "a") {
      if (kb && cur && live().indexOf(cur) >= 0) { if (cur.tagName === "INPUT") typeIn(cur); else cur.click(); } else walk("down");
    } else if (b === "b") { if (toast) { sfx("tap"); hideToast(); if (kb) keyFocus(true); } else if (onB) { sfx("tap"); onB(); } }
  });
  PAD.on("help", function () { sfx("tap"); help(); });
  PAD.on("menu", function (m) { if (m.id === "plan" && S && S.plans.length) wish(); });

  /* ---- the stage's size can settle after the start, and a day can end while the app is open ---- */
  var size = "", day = now();
  function fresh() {
    var s = stage.clientWidth + "x" + stage.clientHeight;
    if (!S || !S.plans.length) { size = s; return; }
    if ((s !== size || now() !== day) && page === "home" && !stage.querySelector(".over") && !toast) { size = s; day = now(); home(); }
  }
  addEventListener("resize", fresh);
  setInterval(fresh, 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) fresh(); });

  function stop(t) { show("stop", [el("main", "", [T(t, { max: dots() - 12 })])], null); }
  PAD.load(KEY).then(function (v) {
    size = stage.clientWidth + "x" + stage.clientHeight;
    if (v && v.v > 1) { stop(W.loadNew); return; }
    S = M.clean(v);
    if (typeof PAD.setSchema === "function") PAD.setSchema(1);
    if (!S.plans.length) { draft = M.PRESETS.slice(0, 5).map(function (id, i) { return [id, i ? 2 : 3]; }); pick(true); return; }
    var due = M.due(S, now());
    if (due === null) { home(); return; }
    S.seen = M.str(due); save();
    weekPage(due);
  }, function () { stop(W.loadBad); });
})();
