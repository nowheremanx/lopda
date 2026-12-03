/* 吉他扫弦课 / Guitar Strum, prototype: three lessons, a calibration and a scored practice run. The point of this
   version is to find out on a real iPhone whether tapping and swiping in time can be judged fairly (touch latency,
   the speaker, Bluetooth). Design: docs/design/guitar-strum.md.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var EN = typeof PAD !== "undefined" && PAD.lang === "en";
  function T(zh, en) { return EN ? en : zh; }
  var $ = function (id) { return document.getElementById(id); };
  var INK = "#1f2a14", DARK = "#4a5a32", MID = "#7d8a58", PAPER = "#a3ad7e";

  /* ---- the save: {v:1, cal:{offset, spread}, best:{id:{stars, bpm}}} ---- */
  var save = { v: 1, cal: null, best: {} };
  function store() { try { PAD.save("strum", save); } catch (e) {} }
  function load() {
    try {
      var p = PAD.load("strum");
      if (p && p.then) p.then(function (v) { if (v && v.v === 1) save = v; save.best = save.best || {}; home(); }, function () {});
    } catch (e) {}
  }

  /* ---- screens ---- */
  var screen = "home", cur = null, bpm = 70;
  function show(id) {
    ["home", "learn", "play", "result", "cal", "metro"].forEach(function (s) { $(s).classList.toggle("open", s === id); });
    screen = id;
    guard(id === "play" || id === "cal");
  }
  function guard(on) { if (typeof PAD !== "undefined" && typeof PAD.guard === "function") PAD.guard(on ? T("练习中", "Practising") : null); }
  function back() {
    stopRun();
    metroStop();
    if (screen === "play" || screen === "result") learn(cur.id);
    else if (screen === "learn" || screen === "cal" || screen === "metro") home();
    else PAD.exit();
  }
  if (typeof PAD !== "undefined" && PAD.on) PAD.on("back", back);

  function arrows(bar) {
    return bar.split("").map(function (c, s) {
      return c === "-" ? "·" : c === "X" ? "×" : s % 2 ? "↑" : "↓";
    }).join("");
  }
  function stars(n) { return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n); }

  function home() {
    show("home");
    var list = $("lessons");
    list.innerHTML = "";
    Rhythm.LESSONS.forEach(function (ls, i) {
      var b = document.createElement("button"), best = save.best[ls.id];
      b.className = "lesson";
      b.innerHTML = "<span class=n>" + (i + 1) + "</span><span class=t><b>" + T(ls.zh, ls.en) + "</b><i>" + arrows(ls.bar) +
        "</i></span><span class=s>" + (best ? stars(best.stars) + "<br>" + best.bpm : "") + "</span>";
      b.onclick = function () { learn(ls.id); };
      list.appendChild(b);
    });
    $("calv").textContent = save.cal ? fmt(save.cal.offset) : T("还没校准", "not yet");
  }
  function fmt(sec) { var ms = Math.round(sec * 1000); return (ms > 0 ? "+" : "") + ms + " ms"; }

  /* ---- learn: the bar on a grid, a demo, the tempo ---- */
  function learn(id) {
    cur = Rhythm.lesson(id);
    if (screen !== "play" && screen !== "result") bpm = (save.best[id] && save.best[id].bpm) || cur.bpm;
    show("learn");
    $("lname").textContent = T(cur.zh, cur.en);
    $("tip").textContent = T(cur.tipZh, cur.tipEn);
    $("chords").textContent = cur.chords.join("  ");
    grid($("grid"), -1);
    $("bpm").textContent = bpm;
  }
  function grid(el, lit) {
    if (!el.children.length) {
      for (var s = 0; s < 16; s++) el.appendChild(document.createElement("span"));
    }
    var cells = el.children;
    for (var i = 0; i < 8; i++) {
      var c = cur.bar.charAt(i), a = cells[i], n = cells[i + 8];
      a.className = "cell" + (c === "-" ? " ghost" : "") + (i === lit ? " lit" : "");
      a.textContent = c === "X" ? "×" : i % 2 ? "↑" : "↓";
      n.className = "num" + (i === lit ? " lit" : "");
      n.textContent = Rhythm.count(i);
    }
  }
  $("slower").onclick = function () { bpm = Math.max(50, bpm - 5); $("bpm").textContent = bpm; };
  $("faster").onclick = function () { bpm = Math.min(140, bpm + 5); $("bpm").textContent = bpm; };
  $("demo").onclick = function () { run("demo"); };
  $("go").onclick = function () { if (!save.cal) cal(true); else run("play"); };

  /* ---- the scheduler: events are put on the audio clock 150 ms ahead, so stopping is immediate ---- */
  var events = [], next = 0, timer = 0, raf = 0, mode = null, notes = [], judged = [], J = null, t0 = 0, endAt = 0;
  var demoRand = Rhythm.rand(1986);
  function startSched(list) {
    events = list; next = 0;
    clearInterval(timer);
    timer = setInterval(pump, 25);
    pump();
  }
  function pump() {
    var now = Guitar.now();
    if (now === null) return;
    while (next < events.length && events[next].t < now + 0.15) {
      var e = events[next++];
      if (e.click) Guitar.click(e.t, e.accent, 0.8);
      else {
        var f = Rhythm.feel(e.slot, demoRand);
        Guitar.strumAt(Rhythm.voicing(e.chord), e.t + f.dt, e.dir, e.kind === "mute", 0.8 * f.vol);
      }
    }
  }
  function stopRun() {
    clearInterval(timer); timer = 0;
    cancelAnimationFrame(raf); raf = 0;
    mode = null; events = [];
    Guitar.stop();
  }
  function clicks(from, beats, bpmv) {
    var out = [];
    for (var b = 0; b < beats; b++) out.push({ t: from + b * 60 / bpmv, click: true, accent: b % 4 === 0 });
    return out;
  }

  /* demo: one bar counted in, two bars played by the guitar while the grid lights the slot.
     play: one bar counted in, four bars the player strums over the click, judged. */
  function run(m) {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    stopRun();
    mode = m;
    var beat = 60 / bpm, bars = m === "demo" ? 2 : 4;
    t0 = Guitar.now() + 0.35 + beat * 4;
    notes = Rhythm.timeline(cur, bpm, t0, bars);
    var list = clicks(t0 - beat * 4, 4 * (bars + 1), bpm);
    if (m === "demo") list = list.concat(notes.filter(function (n) { return n.kind !== "ghost"; }));
    list.sort(function (a, b) { return a.t - b.t; });
    startSched(list);
    endAt = t0 + bars * 4 * beat;
    if (m === "play") {
      judged = notes.filter(function (n) { return n.kind !== "ghost"; });
      J = Rhythm.judge(judged, bpm);
      show("play");
      $("pname").textContent = T(cur.zh, cur.en) + " · " + bpm;
      flash("", "");
      sizeLane();
    }
    raf = requestAnimationFrame(frame);
  }
  /* what the player sees runs `offset` behind the audio clock: an arrow meets the line when a tap on time lands */
  function vis() { return Guitar.now() - (mode === "play" && save.cal ? save.cal.offset : Guitar.latency().out); }

  function frame() {
    if (!mode) return;
    var t = vis(), beat = 60 / bpm;
    if (mode === "demo") {
      var slot = t >= t0 && t < endAt ? Math.floor((t - t0) / (beat / 2)) % 8 : -1;
      grid($("grid"), slot);
      if (t > endAt + 0.3) { stopRun(); grid($("grid"), -1); return; }
    } else {
      J.sweep(Guitar.now() - save.cal.offset).forEach(function (i) { judged[i].done = "miss"; flash(T("漏", "Miss"), ""); combo = 0; });
      lane(t);
      if (t < t0) $("count").textContent = String(Math.floor((t - (t0 - 4 * beat)) / beat) + 1);
      else $("count").textContent = "";
      if (t > endAt + 0.3) { finish(); return; }
    }
    raf = requestAnimationFrame(frame);
  }

  /* ---- the lane: arrows travel right to left and meet the line at x = LINE ---- */
  var lc = $("lane"), lx = lc.getContext("2d"), LW = 0, LH = 0, LINE = 54, combo = 0;
  function sizeLane() {
    var r = lc.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    LW = r.width; LH = r.height;
    lc.width = Math.round(LW * dpr); lc.height = Math.round(LH * dpr);
    lx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function lane(t) {
    var px = 44 / (30 / bpm), mid = LH / 2 - 6;
    lx.fillStyle = MID; lx.fillRect(0, 0, LW, LH);
    lx.fillStyle = INK; lx.fillRect(LINE - 2, 0, 4, LH);
    notes.forEach(function (n) {
      var x = LINE + (n.t - t) * px;
      if (x < -20 || x > LW + 20) return;
      if (n.slot === 0) { lx.fillStyle = DARK; lx.fillRect(Math.round(x - 22), 0, 1, LH); }
      lx.fillStyle = DARK;
      lx.font = "11px monospace"; lx.textAlign = "center";
      lx.fillText(Rhythm.count(n.slot), x, LH - 4);
      if (n.kind === "ghost") { lx.fillRect(Math.round(x) - 2, mid - 2, 4, 4); return; }
      var done = n.done;
      lx.fillStyle = done ? (done === "miss" ? DARK : PAPER) : INK;
      if (n.kind === "mute") cross(x, mid); else arrow(x, mid, n.dir);
    });
  }
  function arrow(x, y, d) {
    var s = d === "d" ? 1 : -1;
    lx.fillRect(Math.round(x) - 2, y - 14, 4, 22);
    lx.beginPath();
    lx.moveTo(x - 9, y + s * 4); lx.lineTo(x + 9, y + s * 4); lx.lineTo(x, y + s * 16);
    lx.closePath(); lx.fill();
  }
  function cross(x, y) {
    lx.save(); lx.translate(x, y); lx.rotate(Math.PI / 4);
    lx.fillRect(-2, -12, 4, 24); lx.fillRect(-12, -2, 24, 4);
    lx.restore();
  }

  function flash(word, sub) {
    $("judge").textContent = word;
    $("jsub").textContent = sub;
  }

  /* ---- input: the strings pad (swipe down or up) and the palm strip (a chuck) ---- */
  /* a touch's moment on the audio clock: the event's own time, not the time this code got round to it */
  function tapTime(e) {
    var lag = (performance.now() - e.timeStamp) / 1000;
    if (!(lag >= 0 && lag < 0.2)) lag = 0;
    return Guitar.now() - lag;
  }
  var fingers = {};
  function nearest(t) {
    var best = null;
    notes.forEach(function (n) { if (n.kind !== "ghost" && (!best || Math.abs(n.t - t) < Math.abs(best.t - t))) best = n; });
    return best;
  }
  function hit(t, kind, finger) {
    var ct = t - (save.cal ? save.cal.offset : 0), n = nearest(ct), r = J.tap(ct, kind);
    /* the guitar answers at once, with the chord and direction of the nearest slot (the swipe's own direction is not
       known yet when the finger lands) */
    Guitar.strumAt(Rhythm.voicing(n ? n.chord : "Em"), null, n ? n.dir : "d", kind === "mute", n ? Rhythm.feel(n.slot).vol : 1);
    if (r.i !== undefined) judged[r.i].done = r.grade;
    if (r.grade === "perfect") { combo++; flash(T("准", "On time"), combo > 2 ? T("连击 ", "Streak ") + combo : ""); }
    else if (r.grade === "early" || r.grade === "late") {
      combo = 0;
      flash(r.grade === "early" ? T("早", "Early") : T("晚", "Late"), Math.abs(Math.round(r.dt * 1000)) + " ms");
    } else { combo = 0; flash(T("多扫了", "Extra"), ""); }
    if (finger) finger.i = r.i;
    progress();
  }
  function progress() {
    var s = J.summary(), done = s.counts.perfect + s.counts.early + s.counts.late;
    $("bar").style.width = Math.round(100 * done / s.total) + "%";
  }
  $("pad").addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (mode !== "play") return;
    var f = { y: e.clientY, decided: false, i: undefined };
    fingers[e.pointerId] = f;
    hit(tapTime(e), "strum", f);
  });
  $("pad").addEventListener("pointermove", function (e) {
    var f = fingers[e.pointerId];
    if (!f || f.decided) return;
    var dy = e.clientY - f.y;
    if (Math.abs(dy) >= 8) { f.decided = true; J.dir(f.i, dy > 0 ? "d" : "u"); }
  });
  function lift(e) { delete fingers[e.pointerId]; }
  $("pad").addEventListener("pointerup", lift);
  $("pad").addEventListener("pointercancel", lift);
  $("palm").addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (mode === "play") hit(tapTime(e), "mute", null);
  });
  /* keys, for a keyboard or a test: down and up arrows strum, space chucks */
  document.addEventListener("keydown", function (e) {
    if (e.repeat) return;
    if (screen === "cal" && calOn && (e.key === " " || e.key === "Enter")) { calTap(Guitar.now()); e.preventDefault(); return; }
    if (mode !== "play") return;
    var t = Guitar.now();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      var f = {};
      hit(t, "strum", f);
      J.dir(f.i, e.key === "ArrowDown" ? "d" : "u");
      e.preventDefault();
    } else if (e.key === " " || e.key === "x") { hit(t, "mute", null); e.preventDefault(); }
  });

  /* ---- result ---- */
  function finish() {
    var s = J.summary();
    stopRun();
    show("result");
    $("stars").textContent = stars(s.stars);
    $("rate").textContent = Math.round(s.rate * 100) + "%";
    $("cP").textContent = s.counts.perfect; $("cE").textContent = s.counts.early; $("cL").textContent = s.counts.late;
    $("cM").textContent = s.counts.miss; $("cX").textContent = s.extra;
    var hits = s.counts.perfect + s.counts.early + s.counts.late;
    var lean = !hits ? T("一下都没扫中", "No strum landed") : Math.abs(s.meanMs) < 12 ? T("快慢正好", "Right in time") :
      s.meanMs < 0 ? T("偏早，平均 ", "A little early, on average ") + (-s.meanMs) + " ms" :
      T("偏晚，平均 ", "A little late, on average ") + s.meanMs + " ms";
    var worst = s.worstSlot >= 0 ? T("“" + Rhythm.count(s.worstSlot) + "”那一下最常出错。", "Most slips on \"" + Rhythm.count(s.worstSlot) + "\".") : "";
    var dir = s.wrongDir ? T("方向反了 ", "Wrong way ") + s.wrongDir + T(" 次。", " times.") : "";
    $("advice").textContent = lean + "。" + worst + dir;
    $("next").textContent = s.stars === 0 ? T("一颗星：八成以上扫中，多扫不超过 2 下。", "One star: 80% hit, 2 extra at most.") :
      s.stars < 3 ? T("再快 5 拍试试，或者再准一点拿下一颗星。", "Try 5 faster, or tighter for the next star.") : T("满星。加速吧。", "Full marks. Speed up.");
    var lat = Guitar.latency();
    $("debug").textContent = T("校准 ", "cal ") + fmt(save.cal.offset) + " · out " + Math.round(lat.out * 1000) +
      " · base " + Math.round(lat.base * 1000) + " ms";
    var b = save.best[cur.id];
    if (s.stars && (!b || s.stars > b.stars || (s.stars === b.stars && bpm > b.bpm))) { save.best[cur.id] = { stars: s.stars, bpm: bpm }; store(); }
  }
  $("again").onclick = function () { run("play"); };
  $("faster2").onclick = function () { bpm = Math.min(140, bpm + 5); run("play"); };

  /* ---- calibration: eight clicks at 90, tap with each; the first two are warm-up ---- */
  var calClicks = [], calTaps = [], calOn = false, calThen = false;
  function cal(thenPlay) {
    stopRun();
    calThen = !!thenPlay;
    show("cal");
    $("calmsg").textContent = T("跟着“嗒”在下面点 8 下。练习时戴耳机，就戴着校准。", "Tap with the click 8 times, with the headphones you play in.");
    $("calres").textContent = save.cal ? T("现在：", "Now: ") + fmt(save.cal.offset) : "";
    dots(0);
    $("calgo").style.display = "";
  }
  function dots(n) {
    var d = $("dots"); d.innerHTML = "";
    for (var i = 0; i < 8; i++) { var s = document.createElement("span"); if (i < n) s.className = "on"; d.appendChild(s); }
  }
  $("calgo").onclick = function () {
    if (!Guitar.start()) return;
    $("calgo").style.display = "none";
    calTaps = []; calOn = true;
    var beat = 60 / 90, from = Guitar.now() + 0.4;
    calClicks = [];
    for (var i = 0; i < 10; i++) calClicks.push(from + i * beat);
    startSched(calClicks.map(function (t, i) { return { t: t, click: true, accent: i === 0 }; }));
    setTimeout(calEnd, (0.4 + 10 * beat + 0.5) * 1000);
  };
  function calTap(t) {
    if (!calOn || calTaps.length >= 8) return;
    calTaps.push(t);
    dots(calTaps.length);
  }
  $("caltap").addEventListener("pointerdown", function (e) { e.preventDefault(); calTap(tapTime(e)); });
  function calEnd() {
    if (!calOn) return;
    calOn = false;
    clearInterval(timer);
    var r = Rhythm.calibrate(calClicks, calTaps);
    $("calgo").style.display = "";
    if (!r) { $("calres").textContent = T("点得太少，再来一次。", "Too few taps. Again."); return; }
    if (r.spread > 0.15) { $("calres").textContent = T("忽快忽慢，再来一次。", "Too uneven. Again."); return; }
    save.cal = { offset: r.offset, spread: r.spread };
    store();
    $("calres").textContent = T("你的手机：", "Your phone: ") + fmt(r.offset) + (r.offset > 0.15 ? T("（像是蓝牙耳机）", " (Bluetooth?)") : "");
    if (calThen) setTimeout(function () { if (screen === "cal") run("play"); }, 900);
  }
  $("calbtn").onclick = function () { cal(false); };

  /* ---- the metronome: a plain click for free practice, the same soft tick as the lessons ----
     BPM 40-220, 2, 3, 4 or 6 beats with the first one higher, eighths as a quieter tick between beats; tapping the
     number four times in time sets the tempo. Kept in the save as metro {bpm, beats, sub}. */
  var M = { on: false, timer: 0, raf: 0, next: 0, n: 0, q: [], taps: [] };
  function mset() { return save.metro || (save.metro = { bpm: 72, beats: 4, sub: false }); }
  function metroOpen() {
    stopRun();
    show("metro");
    metroDraw();
  }
  function metroDraw() {
    var m = mset(), d = $("mdots");
    $("mbpm").innerHTML = m.bpm + "<small>BPM</small>";
    [].forEach.call($("mbeats").querySelectorAll("[data-b]"), function (b) { b.classList.toggle("sel", +b.getAttribute("data-b") === m.beats); });
    $("msub").classList.toggle("sel", !!m.sub);
    $("mgo").textContent = M.on ? T("停", "Stop") : T("开始", "Start");
    if (d.children.length !== m.beats) {
      d.innerHTML = "";
      for (var i = 0; i < m.beats; i++) d.appendChild(document.createElement("span"));
    }
  }
  function metroStart() {
    if (!Guitar.start()) return;
    M.on = true; M.n = 0; M.q = [];
    M.next = Guitar.now() + 0.12;
    clearInterval(M.timer);
    M.timer = setInterval(metroPump, 25);
    metroPump();
    M.raf = requestAnimationFrame(metroFrame);
    metroDraw();
  }
  function metroStop() {
    if (!M.on) return;
    M.on = false;
    clearInterval(M.timer); M.timer = 0;
    cancelAnimationFrame(M.raf); M.raf = 0;
    [].forEach.call($("mdots").children, function (c) { c.classList.remove("lit"); });
    metroDraw();
  }
  /* the tempo and the beats are read at every tick, so a change while it runs takes effect on the next one */
  function metroPump() {
    var now = Guitar.now(), m = mset();
    if (now === null) return;
    while (M.next < now + 0.15) {
      var per = m.sub ? 2 : 1, k = M.n % (m.beats * per), onBeat = k % per === 0, beat = Math.floor(k / per);
      if (onBeat) Guitar.click(M.next, beat === 0, 0.8);
      else Guitar.click(M.next, false, 0.35);
      if (onBeat) M.q.push({ t: M.next, beat: beat });
      M.n++;
      M.next += 60 / m.bpm / per;
    }
    if (M.q.length > 16) M.q.splice(0, M.q.length - 16);
  }
  function metroFrame() {
    if (!M.on) return;
    var t = Guitar.now() - Guitar.latency().out, lit = -1;
    M.q.forEach(function (e) { if (e.t <= t && t - e.t < 0.15) lit = e.beat; });
    [].forEach.call($("mdots").children, function (c, i) { c.classList.toggle("lit", i === lit); });
    M.raf = requestAnimationFrame(metroFrame);
  }
  function metroBpm(v) {
    var m = mset();
    m.bpm = Math.max(40, Math.min(220, Math.round(v)));
    metroDraw();
  }
  /* - and + step by one; held, they keep stepping */
  function stepper(el, d) {
    var hold = 0, rep = 0;
    function end() { clearTimeout(hold); clearInterval(rep); store(); }
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      metroBpm(mset().bpm + d);
      hold = setTimeout(function () { rep = setInterval(function () { metroBpm(mset().bpm + d); }, 70); }, 400);
    });
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", end);
  }
  stepper($("mdown"), -1);
  stepper($("mup"), 1);
  /* tap tempo: the mean gap of the last taps less than 2 s apart, from the second tap on */
  $("mbpm").addEventListener("pointerdown", function (e) {
    var now = e.timeStamp || performance.now();
    M.taps = M.taps.filter(function (t) { return now - t < 2000 * 4; });
    if (M.taps.length && now - M.taps[M.taps.length - 1] > 2000) M.taps = [];
    M.taps.push(now);
    if (M.taps.length > 5) M.taps.shift();
    if (M.taps.length >= 2) {
      metroBpm(60000 * (M.taps.length - 1) / (M.taps[M.taps.length - 1] - M.taps[0]));
      store();
    }
  });
  [].forEach.call($("mbeats").querySelectorAll("[data-b]"), function (b) {
    b.onclick = function () { mset().beats = +b.getAttribute("data-b"); M.n = 0; metroDraw(); store(); };
  });
  $("msub").onclick = function () { var m = mset(); m.sub = !m.sub; M.n = 0; metroDraw(); store(); };
  $("mgo").onclick = function () { if (M.on) metroStop(); else metroStart(); };
  $("metrobtn").onclick = metroOpen;

  document.querySelectorAll("[data-back]").forEach(function (b) { b.onclick = back; });
  document.querySelectorAll("[data-t]").forEach(function (el) {
    var p = el.getAttribute("data-t").split("|");
    el.textContent = T(p[0], p[1]);
  });
  window.addEventListener("resize", function () { if (screen === "play") sizeLane(); });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    metroStop();
    if (mode) { stopRun(); if (screen === "play") learn(cur.id); }
  });

  home();
  load();
})();
