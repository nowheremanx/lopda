/* 吉他扫弦课 / Guitar Strum: a strumming course in five chapters. The path page, a beat grid for 8 and 16 slots,
   a metronome, a calibration and a scored practice run. Design: docs/design/guitar-strum.md.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var EN = typeof PAD !== "undefined" && PAD.lang === "en";
  function T(zh, en) { return EN ? en : zh; }
  var $ = function (id) { return document.getElementById(id); };
  var INK = "#1f2a14", DARK = "#4a5a32", MID = "#7d8a58", PAPER = "#a3ad7e";

  /* ---- the save: {v:1, cal:{offset, spread}, best:{id:{stars, bpm}}, metro:{...}} ---- */
  var save = { v: 1, cal: null, best: {} };
  function store() { try { PAD.save("strum", save); } catch (e) {} }
  function load() {
    try {
      var p = PAD.load("strum");
      if (p && p.then) p.then(function (v) {
        if (v && v.v === 1) save = v;
        var before = save.best || {};
        /* 0.1.x kept best under "eighths"/"folk"/"chuck"; move those to their new level ids once, and write the
           save back only when something actually changed. */
        var mapped = Rhythm.mapOldSave(before);
        if (JSON.stringify(mapped) !== JSON.stringify(before)) { save.best = mapped; store(); }
        else save.best = mapped;
        home();
      }, function () {});
    } catch (e) {}
  }

  /* ---- screens ---- */
  var screen = "home", cur = null, bpm = 70;
  /* the tempo last used for each level in this session, so coming back to a level keeps the player's choice */
  var sessionBpm = {};
  function show(id) {
    ["home", "learn", "play", "result", "micresult", "cal", "metro"].forEach(function (s) { $(s).classList.toggle("open", s === id); });
    screen = id;
    guard(id === "play" || id === "cal");
  }
  function guard(on) { if (typeof PAD !== "undefined" && typeof PAD.guard === "function") PAD.guard(on ? T("练习中", "Practising") : null); }
  function back() {
    stopRun();
    metroStop();
    /* the microphone must never keep listening behind the learn or home screen */
    if (micOn) micStop();
    if (screen === "play" || screen === "result" || screen === "micresult") learn(cur.id);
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
  function levelBar(ls) { return Rhythm.firstBar(ls); }

  /* ---- home: the path, one headed group per chapter ---- */
  function home() {
    if (micOn) micStop();
    show("home");
    var list = $("lessons"), nextId = Rhythm.nextLevel(save.best);
    list.innerHTML = "";
    Rhythm.CHAPTERS.forEach(function (ch) {
      var levels = Rhythm.LEVELS.filter(function (ls) { return ls.chapter === ch.n; });
      if (!levels.length) return;
      var head = document.createElement("div");
      head.className = "chapter";
      head.textContent = T("第 " + ch.n + " 章 " + ch.zh, "Chapter " + ch.n + " " + ch.en);
      list.appendChild(head);
      levels.forEach(function (ls) {
        var b = document.createElement("button"), best = save.best[ls.id];
        var open = Rhythm.unlocked(save.best, ls.id), isNext = ls.id === nextId;
        b.className = "lesson" + (open ? "" : " locked") + (isNext ? " next" : "");
        b.setAttribute("data-id", ls.id);
        b.disabled = !open;
        /* a test has no bar: show that it is mixed and the ids it mixes; a sixteenth bar gets a smaller font so all
           16 fit one line */
        var sub = ls.test ? T("混合 ", "Mixed ") + ls.from.join(" ") : arrows(ls.bar);
        var subClass = ls.test ? "mix" : ls.bar.length === 16 ? "long" : "";
        b.innerHTML = "<span class=n>" + ls.id + "</span><span class=t><b>" + T(ls.zh, ls.en) + "</b><i class=\"" + subClass +
          "\">" + sub + "</i></span><span class=s>" + (best ? stars(best.stars) + "<br>" + best.bpm + " BPM" : "") + "</span>";
        b.onclick = function () { learn(ls.id); };
        list.appendChild(b);
      });
    });
    var nx = list.querySelector(".lesson.next");
    if (nx && nx.scrollIntoView) nx.scrollIntoView({ block: "center" });
    $("calv").textContent = save.cal ? fmt(save.cal.offset) : T("还没校准", "not yet");
  }
  function fmt(sec) { var ms = Math.round(sec * 1000); return (ms > 0 ? "+" : "") + ms + " ms"; }

  /* ---- the beat grid: 8 slots are one row; 16 slots are two rows of 8 (beats 1-2 then beats 3-4), each cell with
     its count underneath. Cells and counts are built once per bar length, then only repainted while a demo runs. ---- */
  function cellIndex(s, len) { return len === 8 ? s : (s >> 3) * 16 + (s & 7); }
  function numIndex(s, len) { return len === 8 ? 8 + s : (s >> 3) * 16 + 8 + (s & 7); }
  function setupGrid(el, bar) {
    var len = bar.length;
    if (el.getAttribute("data-len") === String(len)) return;
    el.setAttribute("data-len", String(len));
    el.className = len === 16 ? "g16" : "";
    el.innerHTML = "";
    for (var half = 0; half * 8 < len; half++) {
      for (var s = half * 8; s < half * 8 + 8; s++) {
        var a = document.createElement("span");
        a.className = "cell";
        el.appendChild(a);
      }
      for (var n = half * 8; n < half * 8 + 8; n++) {
        var c = document.createElement("span");
        c.className = "num";
        el.appendChild(c);
      }
    }
  }
  function paintGrid(el, lit) {
    var bar = levelBar(cur), len = bar.length, cells = el.children;
    for (var s = 0; s < len; s++) {
      var c = bar.charAt(s), a = cells[cellIndex(s, len)], n = cells[numIndex(s, len)];
      a.className = "cell" + (c === "-" ? " ghost" : "") + (cur.countsOnly ? " big" : "") + (s === lit ? " lit" : "");
      a.textContent = cur.countsOnly ? Rhythm.count(s, len) : c === "X" ? "×" : s % 2 ? "↑" : "↓";
      n.className = "num" + (s === lit ? " lit" : "");
      n.textContent = Rhythm.count(s, len);
    }
  }

  /* ---- learn: the bar on a grid, a demo, the tempo and the pass mark ---- */
  function learn(id) {
    cur = Rhythm.lesson(id);
    /* coming back from a run or a result: the mic is already off; a stray one is put out here */
    if (micOn) micStop();
    if (screen !== "play" && screen !== "result") bpm = sessionBpm[id] || cur.bpm;
    sessionBpm[id] = bpm;
    show("learn");
    $("lname").textContent = T(cur.zh, cur.en);
    var tip = T(cur.tipZh, cur.tipEn);
    if (cur.test) tip += " " + T("混合：", "Mixed: ") + cur.from.join(" ");
    $("tip").textContent = tip;
    $("chords").textContent = cur.chords.join("  ");
    setupGrid($("grid"), levelBar(cur));
    paintGrid($("grid"), -1);
    $("bpm").textContent = bpm;
    $("pass").textContent = T("过关 " + cur.pass + " BPM", "Pass at " + cur.pass + " BPM");
  }
  $("slower").onclick = function () { bpm = Math.max(50, bpm - 5); sessionBpm[cur.id] = bpm; $("bpm").textContent = bpm; };
  $("faster").onclick = function () { bpm = Math.min(140, bpm + 5); sessionBpm[cur.id] = bpm; $("bpm").textContent = bpm; };
  $("demo").onclick = function () { run("demo"); };
  $("go").onclick = function () { if (!save.cal) cal(true); else run("play"); };
  /* the real-guitar mode: the mic answers "on" only after the runtime's own permission dialog */
  $("guitar").onclick = function () {
    if (typeof PAD === "undefined" || !PAD.mic) {
      $("tip").textContent = T("这台设备听不了麦克风。", "No microphone here.");
      return;
    }
    micBegin(function () { if (!save.micCal) micCalStart(); else run("mic"); });
  };

  /* ---- the scheduler: events are put on the audio clock 150 ms ahead, so stopping is immediate ---- */
  var events = [], next = 0, timer = 0, raf = 0, mode = null, notes = [], judged = [], J = null, t0 = 0, endAt = 0, playLen = 8;
  var demoRand = Rhythm.rand(1986);
  /* ---- listening to a real guitar: the mic's coarse level against the same timeline ----
     PAD.mic reports a level 0-1 in 1/32 steps, at most 20 times a second and only when it changed.
     micOn is the hardware's state; micCal / micRun say which screen is listening, so a sound can
     never be fed to a listener that no screen owns. */
  var micOn = false, micLevel = 0, micCal = false, micRun = false, micListen = null;
  var micQuiet = 0, micOnsets = [], micTrace = [], micClicks = [], micTraceFrom = 0, micHeardUntil = 0;
  var calMicMode = false;
  function micStop() {
    micCal = false; micRun = false; micListen = null; micOn = false;
    try { if (typeof PAD !== "undefined" && PAD.mic) PAD.mic.stop(); } catch (e) {}
    /* a context that played with the mic on keeps the iPhone on the earpiece: start the next sound on a new one */
    Guitar.reset();
  }
  function micDenied() {
    micStop();
    var msg = T("没有麦克风权限，可以在设置里打开。", "No microphone. Allow it in Settings.");
    if (screen === "learn") $("tip").textContent = msg;
    else if (screen === "micresult") $("madvice").textContent = msg;
    else $("calres").textContent = msg;
  }
  /* Guitar first (run() and the calibration both need its clock), then the mic's own permission promise. */
  function micBegin(then) {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    try {
      var p = PAD.mic.start();
      /* Opening the mic moves iOS to the phone-call route, which can stop the app's audio clock for a moment
         (decisions.md, 0.24.1-0.24.2: the runtime waits 200 ms and resumes its own). Do the same before listening,
         or a frozen clock would stamp every reading with one time and no strum could ever be heard. */
      var go = function () { micOn = true; setTimeout(function () { Guitar.start(); then(); }, 300); };
      if (p && p.then) p.then(function (v) { if (v === "on") go(); else micDenied(); }, micDenied);
      else if (p === "on") go();
      else micDenied();
    } catch (e) { micDenied(); }
  }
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
      /* the mic run's clicks sit under the player's guitar, so they are softer than the screen mode's */
      if (e.click) Guitar.click(e.t, e.accent, e.vol === undefined ? 0.8 : e.vol);
      else {
        var f = Rhythm.feel(e.slot, demoRand, e.len);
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
     play: one bar counted in, then the level (4 bars) or the chapter test (8 bars) over the click, judged. */
  function run(m) {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    stopRun();
    mode = m;
    var beat = 60 / bpm, bars = m === "demo" ? 2 : (cur.test ? 8 : 4);
    t0 = Guitar.now() + 0.35 + beat * 4;
    notes = Rhythm.timeline(cur, bpm, t0, bars);
    playLen = notes.length ? notes[0].len : 8;
    var list = clicks(t0 - beat * 4, 4 * (bars + 1), bpm);
    if (m === "mic") {
      /* the guitar is the player's own: no strum is scheduled, every click is softer, and the
         count-in bar is also where the room's own level is measured */
      list.forEach(function (e) { e.vol = 0.5; });
      micCal = false;
      micRun = true;
      /* the last level is the bar's first reading: the mic only reports changes, so a steady room sends no more */
      micQuiet = micLevel;
      micOnsets = [];
      micTrace = [];
      micTraceFrom = t0 - beat * 4;
      micListen = Rhythm.listener(playLen === 16 ? 15 / bpm : 30 / bpm);
      micHeardUntil = 0;
    }
    if (m === "demo") list = list.concat(notes.filter(function (n) { return n.kind !== "ghost"; }));
    list.sort(function (a, b) { return a.t - b.t; });
    startSched(list);
    endAt = t0 + bars * 4 * beat;
    if (m === "play" || m === "mic") {
      if (m === "play") {
        judged = notes.filter(function (n) { return n.kind !== "ghost"; });
        J = Rhythm.judge(judged, bpm);
        $("pad").style.display = ""; $("palm").style.display = ""; $("listen").classList.remove("on");
      } else {
        /* the strings and the palm strip belong to the screen mode; here the panel shows what the mic hears */
        J = null; judged = [];
        $("pad").style.display = "none"; $("palm").style.display = "none"; $("listen").classList.add("on");
        $("lvl").style.width = "0%"; $("lword").textContent = "";
      }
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
      var len = notes.length ? notes[0].len : 8;
      var gap = len === 16 ? 15 / bpm : 30 / bpm;
      var slot = t >= t0 && t < endAt ? Math.floor((t - t0) / gap) % len : -1;
      paintGrid($("grid"), slot);
      if (t > endAt + 0.3) { stopRun(); paintGrid($("grid"), -1); return; }
    } else if (mode === "mic") {
      lane(t);
      if (t < t0) $("count").textContent = String(Math.floor((t - (t0 - 4 * beat)) / beat) + 1);
      else $("count").textContent = "";
      /* the panel answers at reading speed, not at frame speed: a strum's word is cleared by its own deadline */
      $("lvl").style.width = Math.round(micLevel * 100) + "%";
      $("lword").textContent = Guitar.now() < micHeardUntil ? T("听到", "Heard") : "";
      if (t > endAt + 0.3) { finishMic(); return; }
    } else {
      J.sweep(Guitar.now() - save.cal.offset).forEach(function (i) { judged[i].done = "miss"; flash(T("漏", "Miss"), ""); combo = 0; });
      lane(t);
      if (t < t0) $("count").textContent = String(Math.floor((t - (t0 - 4 * beat)) / beat) + 1);
      else $("count").textContent = "";
      if (t > endAt + 0.3) { finish(); return; }
    }
    raf = requestAnimationFrame(frame);
  }

  /* ---- the lane: arrows travel right to left and meet the line at x = LINE. A slot keeps 44 css px, so a sixteenth
     bar's notes move twice as fast per second as an eighth bar's (they are half as far apart). ---- */
  var lc = $("lane"), lx = lc.getContext("2d"), LW = 0, LH = 0, LINE = 54, combo = 0;
  function sizeLane() {
    var r = lc.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    LW = r.width; LH = r.height;
    lc.width = Math.round(LW * dpr); lc.height = Math.round(LH * dpr);
    lx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function lane(t) {
    var gap = playLen === 16 ? 15 / bpm : 30 / bpm, px = 44 / gap, mid = LH / 2 - 6;
    lx.fillStyle = MID; lx.fillRect(0, 0, LW, LH);
    lx.fillStyle = INK; lx.fillRect(LINE - 2, 0, 4, LH);
    notes.forEach(function (n) {
      var x = LINE + (n.t - t) * px;
      if (x < -20 || x > LW + 20) return;
      if (n.slot === 0) { lx.fillStyle = DARK; lx.fillRect(Math.round(x - 22), 0, 1, LH); }
      lx.fillStyle = DARK;
      lx.font = "11px monospace"; lx.textAlign = "center";
      lx.fillText(Rhythm.count(n.slot, n.len), x, LH - 4);
      if (n.kind === "ghost") { lx.fillRect(Math.round(x) - 2, mid - 2, 4, 4); return; }
      var done = n.done;
      /* a mic run has no tap grades: a strum the mic heard is shown in the paper tone, like a hit */
      lx.fillStyle = done ? (done === "miss" ? DARK : PAPER) : n.heard ? PAPER : INK;
      /* 1-4 has no arrows: the count itself sits where the stroke would be, as it does on the learn grid */
      if (cur && cur.countsOnly) {
        lx.font = "18px monospace";
        lx.fillText(Rhythm.count(n.slot, n.len), x, mid + 8);
        return;
      }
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
    Guitar.strumAt(Rhythm.voicing(n ? n.chord : "Em"), null, n ? n.dir : "d", kind === "mute", n ? Rhythm.feel(n.slot, null, n.len).vol : 1);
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

  /* ---- the mic's readings: calibration and the real-guitar run ---- */
  /* A reading only comes when the level changed, so the same attack may be two or three readings;
     Rhythm.listener's refractory is what makes it one onset. Every reading is kept for the trace. */
  function markHeard(t) {
    var gap = notes.length > 1 ? notes[1].t - notes[0].t : 0.4, w = Math.min(0.15, gap * 0.45);
    var best = null, bd = Infinity;
    notes.forEach(function (n) {
      if (n.kind !== "strum" || n.heard) return;
      var d = Math.abs(t - n.t);
      if (d <= w && d < bd) { bd = d; best = n; }
    });
    if (best) best.heard = true;
    var s = Rhythm.micJudge(notes, micOnsets);
    if (s) $("bar").style.width = Math.round(100 * s.rate) + "%";
  }
  function micCalStart() {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    stopRun();
    calMicMode = true;
    micCal = false; micRun = false; micListen = null;
    micQuiet = 0; micOnsets = []; micTrace = []; micClicks = [];
    show("cal");
    $("calmsg").textContent = T("先别弹，听 4 下；然后跟着“嗒”在琴上扫 8 下（空弦或 Em 都行）。戴耳机更准。",
      "Listen to 4 clicks, then strum with the next 8 (open strings or Em). Headphones work best.");
    $("calres").textContent = save.micCal ? T("现在：", "Now: ") + fmt(save.micCal.offset) : "";
    $("caltap").style.display = "none";
    $("calmic").style.display = "flex";
    $("callvl").style.width = "0%";
    dots(0);
    $("calgo").style.display = "";
    $("calgo").textContent = T("开始", "Start");
  }
  /* twelve clicks at 90: the first four measure the room (the speaker's own click included), the rest are the strums */
  function micCalGo() {
    if (!Guitar.start()) return;
    $("calgo").style.display = "none";
    micCal = true; micRun = false; micListen = Rhythm.listener(60 / 90);
    micOnsets = []; micTrace = []; micQuiet = micLevel;
    dots(0);
    var beat = 60 / 90, from = Guitar.now() + 0.4;
    micClicks = [];
    for (var i = 0; i < 12; i++) micClicks.push(from + i * beat);
    micTraceFrom = micClicks[0];
    startSched(micClicks.map(function (t, i) { return { t: t, click: true, accent: i === 0, vol: 0.8 }; }));
    setTimeout(micCalEnd, (0.4 + 11 * beat + 0.6) * 1000);
  }
  function micCalEnd() {
    if (!micCal) return;
    micCal = false; micListen = null;
    clearInterval(timer); timer = 0;
    var r = Rhythm.calibrate(micClicks.slice(4), micOnsets);
    $("calgo").style.display = "";
    if (!r) { $("calres").textContent = T("没听清，再来一次。", "Couldn't hear enough. Again."); return; }
    if (r.spread > 0.2) { $("calres").textContent = T("忽快忽慢，再来一次。", "Too uneven. Again."); return; }
    save.micCal = { offset: r.offset, spread: r.spread };
    store();
    $("calres").textContent = T("麦克风延迟 ", "Mic delay ") + fmt(r.offset);
    /* straight into the run, unless the player has already left the calibration screen */
    setTimeout(function () { if (screen === "cal" && !micCal && micOn) run("mic"); }, 900);
  }
  function finishMic() {
    var s = Rhythm.micJudge(notes, micOnsets) ||
      { hits: 0, total: 0, extra: 0, stars: 0, meanMs: 0, worstSlot: -1, rate: 0 };
    stopRun();
    micStop();
    show("micresult");
    $("mstars").textContent = stars(s.stars);
    $("mheard").textContent = T("听到 " + s.hits + " / " + s.total + " 下", "Heard " + s.hits + " of " + s.total);
    $("mextra").style.display = s.extra > 0 ? "" : "none";
    $("mextra").textContent = s.extra > 0 ? T("多了 " + s.extra + " 下", s.extra + " extra") : "";
    var lean = !s.hits ? T("一下都没听到", "Nothing heard") :
      Math.abs(s.meanMs) < 30 ? T("快慢正好", "Right in time") :
      s.meanMs < 0 ? T("偏早 ", "A little early, ") + (-s.meanMs) + " ms" :
      T("偏晚 ", "A little late, ") + s.meanMs + " ms";
    var worst = s.worstSlot >= 0 ? T("“" + Rhythm.count(s.worstSlot, playLen) + "”那一下最常出错。",
      "Most slips on \"" + Rhythm.count(s.worstSlot, playLen) + "\".") : "";
    $("madvice").textContent = lean + T("。", ". ") + worst;

    /* the same save rule as the screen mode: only a starred run at the pass tempo is kept */
    var follow = null, wasOpen = false;
    Rhythm.LEVELS.forEach(function (ls, i) { if (ls.id === cur.id) follow = Rhythm.LEVELS[i + 1] || null; });
    wasOpen = follow ? Rhythm.unlocked(save.best, follow.id) : false;
    var ok = Rhythm.passed(cur, bpm, s.stars);
    if (ok) {
      var b = save.best[cur.id];
      if (!b || s.stars > b.stars || (s.stars === b.stars && bpm > b.bpm)) { save.best[cur.id] = { stars: s.stars, bpm: bpm }; store(); }
    }
    var unlockId = follow && !wasOpen && Rhythm.unlocked(save.best, follow.id) ? follow.id : null;
    $("mpassline").textContent = ok ? (unlockId ? T("解锁 " + unlockId, "Unlocked " + unlockId) : "") :
      (bpm < cur.pass ? T("到 " + cur.pass + " BPM 才算过关", "Counts from " + cur.pass + " BPM") : "");
    $("mnext").style.display = unlockId ? "" : "none";
    $("mfaster").style.display = unlockId ? "none" : "";
    if (unlockId) $("mnext").onclick = function () { learn(unlockId); };
    drawTrace();
  }
  /* the trace: the count-in bar and the run across x, the level up y, a tick per asked strum, a
     shorter tick per chuck, and a square per onset where the judge puts it (already offset-corrected) */
  function drawTrace() {
    var cv = $("mtrace"), ctx = cv.getContext("2d");
    var w = cv.clientWidth || 300, h = cv.clientHeight || 84, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = MID; ctx.fillRect(0, 0, w, h);
    var t1 = micTraceFrom, t2 = endAt;
    if (!(t2 > t1)) t2 = t1 + 1;
    function xof(t) { return (t - t1) / (t2 - t1) * w; }
    var prev = 0, v = 0, i, p, x;
    ctx.fillStyle = DARK;
    for (i = 0; i < micTrace.length; i++) {
      p = micTrace[i];
      if (p.t < t1) continue;
      if (p.t > t2) break;
      x = Math.max(0, Math.min(w, xof(p.t)));
      if (x > prev) { ctx.fillRect(prev, h - v * h, x - prev, v * h); prev = x; }
      v = Math.max(0, Math.min(1, p.v));
    }
    if (prev < w) ctx.fillRect(prev, h - v * h, w - prev, v * h);
    var len = notes.length ? notes[0].len : 8;
    notes.forEach(function (n) {
      var nx = xof(n.t);
      if (nx < 0 || nx > w) return;
      if (n.kind === "strum" && !(len === 16 && n.slot % 2)) {
        ctx.fillStyle = INK;
        ctx.fillRect(Math.round(nx), 0, n.heard ? 3 : 1, h);
      } else if (n.kind === "mute") {
        ctx.fillStyle = DARK;
        ctx.fillRect(Math.round(nx), Math.round(h * 0.45), 1, Math.round(h * 0.55));
      }
    });
    ctx.fillStyle = PAPER;
    micOnsets.forEach(function (t) {
      var ox = xof(t);
      if (ox < 0 || ox > w) return;
      ctx.fillRect(Math.round(ox) - 2, h - 5, 4, 4);
    });
  }
  if (typeof PAD !== "undefined" && PAD.on) PAD.on("sound", function (s) {
    if (!s || typeof s.level !== "number") return;
    micLevel = s.level;
    /* the bars follow every reading, not the frame: the calibration screen has no run loop of its own */
    if (calMicMode) $("callvl").style.width = Math.round(micLevel * 100) + "%";
    if (micRun) $("lvl").style.width = Math.round(micLevel * 100) + "%";
    var t = Guitar.now();
    if (t === null) return;
    if (micCal) {
      if (!micClicks.length || t < micClicks[0] - 0.05) return;
      micTrace.push({ t: t, v: micLevel });
      /* the quiet clicks are fed too, so the listener starts the strums with the room's level as its base */
      var early = t < micClicks[4];
      if (early && micLevel > micQuiet) micQuiet = micLevel;
      var on = micListen ? micListen.feed(t, micLevel) : null;
      if (early) return;
      /* the speaker's click sits at the room's own level (quiet); only a louder strum counts */
      if (on !== null && on >= micClicks[4] && on <= micClicks[11] + 0.3 && micLevel >= micQuiet + 2 / 32) {
        micOnsets.push(on);
        dots(Math.min(micOnsets.length, 8));
      }
    } else if (micRun) {
      if (t < micTraceFrom) return;
      /* the trace is drawn on the timeline's clock, as the onsets are: moved by the mic's calibration */
      micTrace.push({ t: t - (save.micCal ? save.micCal.offset : 0), v: micLevel });
      if (t < t0) { if (micLevel > micQuiet) micQuiet = micLevel; }
      var on2 = micListen ? micListen.feed(t, micLevel) : null;
      if (t < t0 || on2 === null) return;
      if (micLevel < Math.max(micQuiet + 2 / 32, Rhythm.MIC.floor)) return;
      var ct = on2 - (save.micCal ? save.micCal.offset : 0);
      micOnsets.push(ct);
      markHeard(ct);
      micHeardUntil = Guitar.now() + 0.15;
    }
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
    var worst = s.worstSlot >= 0 ? T("“" + Rhythm.count(s.worstSlot, playLen) + "”那一下最常出错。",
      "Most slips on \"" + Rhythm.count(s.worstSlot, playLen) + "\".") : "";
    var dir = s.wrongDir ? T("方向反了 ", "Wrong way ") + s.wrongDir + T(" 次。", " times.") : "";
    $("advice").textContent = lean + T("。", ". ") + worst + dir;
    $("next").textContent = s.stars === 0 ? T("一颗星：八成以上扫中，多扫不超过 2 下。", "One star: 80% hit, 2 extra at most.") :
      s.stars < 3 ? T("再快 5 拍试试，或者再准一点拿下一颗星。", "Try 5 faster, or tighter for the next star.") : T("满星。加速吧。", "Full marks. Speed up.");

    /* Save only a run at the level's pass tempo: below it the stars are shown but nothing is kept, so a fast,
       sloppy run cannot skip the work. A starred level opens the one after it; say so the first time it happens. */
    var idx = -1, follow = null;
    Rhythm.LEVELS.forEach(function (ls, i) { if (ls.id === cur.id) { idx = i; follow = Rhythm.LEVELS[i + 1] || null; } });
    var wasOpen = follow ? Rhythm.unlocked(save.best, follow.id) : false;
    var ok = Rhythm.passed(cur, bpm, s.stars);
    if (ok) {
      var b = save.best[cur.id];
      if (!b || s.stars > b.stars || (s.stars === b.stars && bpm > b.bpm)) { save.best[cur.id] = { stars: s.stars, bpm: bpm }; store(); }
    }
    var unlockId = follow && !wasOpen && Rhythm.unlocked(save.best, follow.id) ? follow.id : null;
    $("passline").textContent = ok ? (unlockId ? T("解锁 " + unlockId, "Unlocked " + unlockId) : "") :
      (bpm < cur.pass ? T("到 " + cur.pass + " BPM 才算过关", "Counts from " + cur.pass + " BPM") : "");
    /* one Next button replaces +5 BPM when this run opened the next level, so the foot stays two buttons at 331 px */
    $("nextlvl").style.display = unlockId ? "" : "none";
    $("faster2").style.display = unlockId ? "none" : "";
    if (unlockId) $("nextlvl").onclick = function () { learn(unlockId); };

    var lat = Guitar.latency();
    $("debug").textContent = T("校准 ", "cal ") + fmt(save.cal.offset) + " · out " + Math.round(lat.out * 1000) +
      " · base " + Math.round(lat.base * 1000) + " ms";
  }
  $("again").onclick = function () { run("play"); };
  $("faster2").onclick = function () { bpm = Math.min(140, bpm + 5); sessionBpm[cur.id] = bpm; run("play"); };
  /* the mic result's foot: the mic was stopped on the way in, so every one of these starts it again */
  $("magain").onclick = function () { micBegin(function () { run("mic"); }); };
  $("mfaster").onclick = function () {
    bpm = Math.min(140, bpm + 5); sessionBpm[cur.id] = bpm;
    micBegin(function () { run("mic"); });
  };
  $("recal").onclick = function () { micBegin(micCalStart); };

  /* ---- calibration: eight clicks at 90, tap with each; the first two are warm-up ---- */
  var calClicks = [], calTaps = [], calOn = false, calThen = false;
  function cal(thenPlay) {
    stopRun();
    calMicMode = false;
    micCal = false; micListen = null;
    calThen = !!thenPlay;
    show("cal");
    $("calmsg").textContent = T("跟着“嗒”在下面点 8 下。练习时戴耳机，就戴着校准。", "Tap with the click 8 times, with the headphones you play in.");
    $("calres").textContent = save.cal ? T("现在：", "Now: ") + fmt(save.cal.offset) : "";
    $("caltap").style.display = "";
    $("calmic").style.display = "none";
    dots(0);
    $("calgo").style.display = "";
    $("calgo").textContent = T("开始", "Start");
  }
  function dots(n) {
    var d = $("dots"); d.innerHTML = "";
    for (var i = 0; i < 8; i++) { var s = document.createElement("span"); if (i < n) s.className = "on"; d.appendChild(s); }
  }
  $("calgo").onclick = function () {
    /* a hidden page puts the mic out; Start brings it back rather than listening to nothing */
    if (calMicMode) { if (micOn) micCalGo(); else micBegin(micCalGo); return; }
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
    /* a hidden page stops everything, the microphone included, and a half-heard run is abandoned */
    if (micOn) micStop();
    if (mode) { stopRun(); if (screen === "play") learn(cur.id); }
    else if (screen === "cal" && calMicMode) { micCal = false; micListen = null; $("calgo").style.display = ""; }
  });

  home();
  load();
})();
