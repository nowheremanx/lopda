/* 吉他扫弦课 / Guitar Strum 0.4.0: a strumming course in six chapters, every level open from the start. A title with
   the owner's cover (lo-title's card), the path page, a beat grid for 4/4's 8 and 16 slots and the 6 of 3/4 and 6/8, play along on your own guitar round and round
   over a soft click, three guitar voices, and an optional scored practice on the screen with its calibration.
   Design: docs/design/guitar-strum.md.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var EN = typeof PAD !== "undefined" && PAD.lang === "en";
  function T(zh, en) { return EN ? en : zh; }
  var $ = function (id) { return document.getElementById(id); };
  var INK = "#1f2a14", DARK = "#4a5a32", MID = "#7d8a58", PAPER = "#a3ad7e";

  /* ---- the save: {v:1, cal:{offset, spread}, best:{id:{stars, bpm}}, tone:0-2}. A save from 0.2.x may also hold the
     metronome's `metro`: 0.3.0 no longer reads it, but it goes back out with the save, never dropped ---- */
  var save = { v: 1, cal: null, best: {}, tone: 0 };
  function store() { try { PAD.save("strum", save); } catch (e) {} }
  function load() {
    try {
      var p = PAD.load("strum");
      if (p && p.then) p.then(function (v) {
        if (v && v.v === 1) save = v;
        if (save.tone !== 1 && save.tone !== 2) save.tone = 0;
        Guitar.setTone(save.tone);
        flipLabel();
        var before = save.best || {};
        /* 0.1.x kept best under "eighths"/"folk"/"chuck"; move those to their new level ids once, and write the
           save back only when something actually changed. */
        var mapped = Rhythm.mapOldSave(before);
        if (JSON.stringify(mapped) !== JSON.stringify(before)) { save.best = mapped; store(); }
        else save.best = mapped;
        if (screen === "home") home();
      }, function () {});
    } catch (e) {}
  }

  /* ---- screens ---- */
  var screen = "title", cur = null, bpm = 70;
  /* the tempo last used for each level in this session, so coming back to a level keeps the player's choice */
  var sessionBpm = {};
  function show(id) {
    ["title", "home", "learn", "play", "result", "cal"].forEach(function (s) { $(s).classList.toggle("open", s === id); });
    screen = id;
    if (id !== "title") titleOff();
    guard(id === "play" || id === "cal");
  }
  function guard(on) { if (typeof PAD !== "undefined" && typeof PAD.guard === "function") PAD.guard(on ? T("练习中", "Practising") : null); }
  function back() {
    stopRun();
    if (screen === "play" || screen === "result") learn(cur.id);
    else if (screen === "learn" || screen === "cal") home();
    else if (screen === "home") title();
    else PAD.exit();
  }
  if (typeof PAD !== "undefined" && PAD.on) PAD.on("back", back);

  function arrows(bar) {
    return bar.split("").map(function (c, s) {
      return c === "-" ? "·" : c === "X" ? "×" : Rhythm.dirAt(c, s) === "d" ? "↓" : "↑";
    }).join("");
  }
  function stars(n) { return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n); }
  function levelBar(ls) { return Rhythm.firstBar(ls); }

  /* the three guitars of guitar.js, in its order: 0 Steel, 1 Nylon, 2 Electric clean */
  var TONES = [["钢弦", "Steel"], ["尼龙", "Nylon"], ["电吉他", "Electric"]];
  function toneName() { var t = TONES[save.tone] || TONES[0]; return T(t[0], t[1]); }

  /* ---- the title (0.4.0): the cover framed on paper with the name over its sky and one Start button under it, the
     card every course and game in the store opens on (sdk/UI.md section 11, lo-title's "card" + "buttons"). Back on
     the path comes here; back here leaves. The menu is made each time the title shows and destroyed when it goes, so
     a hidden canvas keeps no resize listener or frame loop. ---- */
  var titleMenu = null;
  function title() {
    show("title");
    if (titleMenu || typeof LoTitle === "undefined") return;
    titleMenu = LoTitle.mount($("tcv"), {
      layout: "card", menu: "buttons",
      art: { w: STRUM_COVER.W, h: STRUM_COVER.H, px: STRUM_COVER.pixels() },
      title: { text: T("吉他扫弦课", "Strum"), y: 3, scale: 2 },
      items: [{ label: T("开始", "Start") }],
      note: T("六章扫弦，跟着弹", "Six chapters"),
      onPick: function () { home(); }
    });
  }
  function titleOff() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
  }
  /* the chin pad is off, so a keyboard (or a test) reaches the title through keys: Enter, x or space start */
  document.addEventListener("keydown", function (e) {
    if (screen !== "title" || !titleMenu || e.repeat) return;
    if (e.key === "Enter" || e.key === "x" || e.key === " ") { titleMenu.press("a"); e.preventDefault(); }
  });

  /* ---- home: the path, one headed group per chapter. Every level is open (owner, 2026-12-04), so there is no lock
     and no next mark; the foot holds the guitar's voice and the screen practice's calibration ---- */
  /* where the path was left (0.3.2): a row tapped saves the body's scrollTop, and the next render puts it back, so
     coming home from a level or its result lands where the player was. Only the very first open starts at the top. */
  var homeTop = null;
  function home() {
    show("home");
    var list = $("lessons"), body = list.parentNode;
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
        b.className = "lesson";
        b.setAttribute("data-id", ls.id);
        /* a test has no bar: show that it is mixed and the ids it mixes; a sixteenth bar gets a smaller font so all
           16 fit one line; a meter other than 4/4 sits after the name */
        var sub = ls.test ? T("混合 ", "Mixed ") + ls.from.join(" ") : arrows(ls.bar);
        var subClass = ls.test ? "mix" : ls.bar.length === 16 ? "long" : "";
        var meter = Rhythm.meterOf(ls);
        var mt = meter === "4/4" ? "" : "<small class=m>" + meter + "</small>";
        b.innerHTML = "<span class=n>" + ls.id + "</span><span class=t><b>" + T(ls.zh, ls.en) + mt + "</b><i class=\"" + subClass +
          "\">" + sub + "</i></span><span class=s>" + (best ? stars(best.stars) + "<br>" + best.bpm + " BPM" : "") + "</span>";
        b.onclick = function () { homeTop = body.scrollTop; learn(ls.id); };
        list.appendChild(b);
      });
    });
    /* no level is the one to play next, so the path simply opens at the top the first time, then where it was */
    body.scrollTop = homeTop === null ? 0 : homeTop;
    $("calv").textContent = save.cal ? fmt(save.cal.offset) : T("还没校准", "not yet");
    $("tonev").textContent = toneName();
  }
  function fmt(sec) { var ms = Math.round(sec * 1000); return (ms > 0 ? "+" : "") + ms + " ms"; }

  /* ---- the beat grid: 8 slots are one row; 16 slots are two rows of 8 (beats 1-2 then beats 3-4), each cell with
     its count underneath; a 6-slot bar (3/4 or 6/8) is one row of 6. Cells and counts are built once per bar length,
     then only repainted while a demo runs. ---- */
  function cellIndex(s, len) { return len === 16 ? (s >> 3) * 16 + (s & 7) : s; }
  function numIndex(s, len) { return len === 16 ? (s >> 3) * 16 + 8 + (s & 7) : len + s; }
  function setupGrid(el, bar) {
    var len = bar.length, cols = len === 6 ? 6 : 8;
    if (el.getAttribute("data-len") === String(len)) return;
    el.setAttribute("data-len", String(len));
    el.className = len === 16 ? "g16" : len === 6 ? "g6" : "";
    el.innerHTML = "";
    for (var half = 0; half * cols < len; half++) {
      for (var s = half * cols; s < half * cols + cols && s < len; s++) {
        var a = document.createElement("span");
        a.className = "cell";
        el.appendChild(a);
      }
      for (var n = half * cols; n < half * cols + cols && n < len; n++) {
        var c = document.createElement("span");
        c.className = "num";
        el.appendChild(c);
      }
    }
  }
  /* bar defaults to the level's own first bar; play along passes the bar now sounding, which for a chapter test is
     one of the eight of its shuffled run */
  function paintGrid(el, lit, bar) {
    bar = bar || levelBar(cur);
    var len = bar.length, meter = Rhythm.meterOf(cur), cells = el.children;
    for (var s = 0; s < len; s++) {
      var c = bar.charAt(s), a = cells[cellIndex(s, len)], n = cells[numIndex(s, len)];
      var dir = Rhythm.dirAt(c, s) === "d" ? "↓" : "↑";
      a.className = "cell" + (c === "-" ? " ghost" : "") + (cur.countsOnly ? " big" : "") + (s === lit ? " lit" : "");
      a.textContent = cur.countsOnly ? Rhythm.count(s, len, meter) : c === "X" ? "×" : dir;
      n.className = "num" + (s === lit ? " lit" : "");
      n.textContent = Rhythm.count(s, len, meter);
    }
  }

  /* ---- learn: the bar on a grid, a demo, play along with a real guitar, the tempo and the pass mark ---- */
  function learn(id) {
    if (A.on) alongStop();
    cur = Rhythm.lesson(id);
    if (screen !== "play" && screen !== "result") bpm = sessionBpm[id] || cur.bpm;
    sessionBpm[id] = bpm;
    show("learn");
    $("lname").textContent = T(cur.zh, cur.en);
    var tip = T(cur.tipZh, cur.tipEn);
    if (cur.test) tip += " " + T("混合：", "Mixed: ") + cur.from.join(" ");
    $("tip").textContent = tip;
    var meter = Rhythm.meterOf(cur);
    $("chords").textContent = (meter === "4/4" ? "" : meter + " · ") + cur.chords.join("  ");
    setupGrid($("grid"), levelBar(cur));
    paintGrid($("grid"), -1);
    $("bpm").textContent = bpm;
    $("pass").textContent = T("过关 " + cur.pass + " BPM", "Pass at " + cur.pass + " BPM");
    $("along").textContent = T("跟着弹", "Play along");
  }
  $("slower").onclick = function () { bpm = Math.max(50, bpm - 5); sessionBpm[cur.id] = bpm; $("bpm").textContent = bpm; };
  $("faster").onclick = function () { bpm = Math.min(140, bpm + 5); sessionBpm[cur.id] = bpm; $("bpm").textContent = bpm; };
  $("demo").onclick = function () { run("demo"); };
  $("along").onclick = function () { if (A.on) alongStop(); else alongStart(); };
  $("go").onclick = function () { if (!save.cal) cal(true); else run("play"); };

  /* ---- the scheduler: events are put on the audio clock 150 ms ahead, so stopping is immediate ---- */
  var events = [], next = 0, timer = 0, raf = 0, mode = null, notes = [], judged = [], J = null, t0 = 0, endAt = 0, playLen = 8, playMeter = "4/4";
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
        var f = Rhythm.feel(e.slot, demoRand, e.len, e.meter);
        Guitar.strumAt(Rhythm.voicing(e.chord), e.t + f.dt, e.dir, e.kind === "mute", 0.8 * f.vol);
      }
    }
  }
  function stopRun() {
    alongStop();
    clearInterval(timer); timer = 0;
    cancelAnimationFrame(raf); raf = 0;
    mode = null; events = [];
    Guitar.stop();
  }
  /* one click per beat of the meter, the first of each bar accented: 4 in 4/4, 3 in 3/4, 2 in 6/8. `per` is the
     meter's beats a bar (default 4, so an old 4/4 call is unchanged). */
  function clicks(from, beats, bpmv, per) {
    var out = [];
    for (var b = 0; b < beats; b++) out.push({ t: from + b * 60 / bpmv, click: true, accent: b % (per || 4) === 0 });
    return out;
  }

  /* ---- play along: the level's pattern over its chords, round and round with no gap, for a guitar in the room ----
     One bar of clicks counts the tempo in, then bars follow each other until the player stops. Nothing is judged and
     nothing is saved, so PAD.guard stays off (HOME may leave at once). A chapter test shuffles its patterns once
     (barsFor, seed 1) and loops those eight bars; a plain level loops its own bar. */
  var A = { on: false, timer: 0, raf: 0, i: 0, nextBarAt: 0, ev: [], recs: [], bars: null, shown: "" };
  function alongStart() {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    stopRun();
    A.on = true;
    A.i = 0;
    A.ev = [];
    A.recs = [];
    A.shown = "";
    A.bars = cur.test ? Rhythm.barsFor(cur, 8, 1) : null;
    /* the beat is 60/bpm in every meter (6/8's BPM counts the dotted quarter, so its bar is two beats) */
    var beat = 60 / bpm, bpBar = Rhythm.beatsPerBar(cur), barDur = bpBar * beat;
    A.nextBarAt = Guitar.now() + 0.35 + barDur;
    /* the count-in bar, softer than the practice's click: this one sits under a guitar in the room */
    for (var k = 0; k < bpBar; k++) A.ev.push({ t: A.nextBarAt - (bpBar - k) * beat, click: true, accent: k === 0 });
    clearInterval(A.timer);
    A.timer = setInterval(alongPump, 25);
    $("along").textContent = T("停", "Stop");
    A.raf = requestAnimationFrame(alongFrame);
    alongPump();
  }
  function alongStop() {
    if (!A.on) return;
    A.on = false;
    clearInterval(A.timer); A.timer = 0;
    cancelAnimationFrame(A.raf); A.raf = 0;
    A.ev = [];
    A.recs = [];
    A.shown = "";
    Guitar.stop();
    $("along").textContent = T("跟着弹", "Play along");
    /* a test may have been showing another of its bars: put the level's own bar back */
    if (screen === "learn" && cur) { setupGrid($("grid"), levelBar(cur)); paintGrid($("grid"), -1); }
  }
  /* One bar at a time: a bar's events are made just before it starts, so a tempo change made during a bar lands on
     the next bar, and then go on the clock 150 ms ahead like the demo's. Clicks wait in the same queue, so Stop
     silences the count and the pattern at once rather than leaving beats already scheduled. The frame loop reads the
     bar records to know which bar is sounding. */
  function alongPump() {
    var now = Guitar.now(), k, s;
    if (now === null || !A.on) return;
    while (A.nextBarAt < now + 0.15) {
      /* the page stalled (a long frame, a hidden tab that somehow kept its timers): do not dump the missed bars on
         the clock at once, start again from now */
      if (A.nextBarAt < now - 0.2) { A.nextBarAt = now + 0.05; continue; }
      var bar = A.bars ? A.bars[A.i % A.bars.length] : cur.bar;
      var len = bar.length, beat = 60 / bpm, bpBar = Rhythm.beatsPerBar(cur), barDur = bpBar * beat;
      var gap = Rhythm.slotGap(cur, bpm), meter = Rhythm.meterOf(cur);
      for (s = 0; s < len; s++) {
        var c = bar.charAt(s);
        if (c === "-") continue;
        A.ev.push({ t: A.nextBarAt + s * gap, slot: s, len: len, meter: meter, dir: Rhythm.dirAt(c, s),
          kind: c === "X" ? "mute" : "strum", chord: cur.chords[A.i % cur.chords.length] });
      }
      for (k = 0; k < bpBar; k++) A.ev.push({ t: A.nextBarAt + k * beat, click: true, accent: k === 0 });
      A.recs.push({ at: A.nextBarAt, bar: bar, len: len, bpm: bpm, gap: gap, dur: barDur });
      A.nextBarAt += barDur;
      A.i++;
    }
    /* a beat click can fall between two slots, so the queue is put in time order before it is drained */
    A.ev.sort(function (a, b) { return a.t - b.t; });
    while (A.ev.length && A.ev[0].t < now + 0.15) {
      var e = A.ev.shift();
      if (e.t < now - 0.1) continue;
      if (e.click) Guitar.click(e.t, e.accent, 0.5);
      else {
        /* the same hand-made drift as the demo, so it does not sound like a machine */
        var f = Rhythm.feel(e.slot, demoRand, e.len, e.meter);
        Guitar.strumAt(Rhythm.voicing(e.chord), e.t + f.dt, e.dir, e.kind === "mute", 0.8 * f.vol);
      }
    }
    if (A.recs.length > 4) A.recs.splice(0, A.recs.length - 4);
  }
  function alongFrame() {
    if (!A.on) return;
    var t = Guitar.now() - Guitar.latency().out, rec = null, i;
    for (i = 0; i < A.recs.length; i++) if (A.recs[i].at <= t && t < A.recs[i].at + A.recs[i].dur) rec = A.recs[i];
    if (rec) {
      var slot = Math.floor((t - rec.at) / rec.gap);
      if (rec.bar !== A.shown) { A.shown = rec.bar; setupGrid($("grid"), rec.bar); }
      paintGrid($("grid"), slot < rec.len ? slot : -1, rec.bar);
    } else paintGrid($("grid"), -1);
    A.raf = requestAnimationFrame(alongFrame);
  }

  /* demo: one bar counted in, two bars played by the guitar while the grid lights the slot.
     play: one bar counted in, then the level (4 bars) or the chapter test (8 bars) over the click, judged.
     The bar's length and the count-in's beats come from the meter: 4 beats in 4/4, 3 in 3/4, 2 in 6/8. */
  function run(m) {
    if (!Guitar.start()) { $("tip").textContent = T("这台设备放不了声音。", "No sound on this device."); return; }
    stopRun();
    mode = m;
    var beat = 60 / bpm, bpBar = Rhythm.beatsPerBar(cur), barDur = bpBar * beat;
    var bars = m === "demo" ? 2 : (cur.test ? 8 : 4);
    t0 = Guitar.now() + 0.35 + barDur;
    notes = Rhythm.timeline(cur, bpm, t0, bars);
    playLen = notes.length ? notes[0].len : 8;
    playMeter = notes.length ? notes[0].meter : Rhythm.meterOf(cur);
    var list = clicks(t0 - barDur, bpBar * (bars + 1), bpm, bpBar);
    if (m === "demo") list = list.concat(notes.filter(function (n) { return n.kind !== "ghost"; }));
    list.sort(function (a, b) { return a.t - b.t; });
    startSched(list);
    endAt = t0 + bars * barDur;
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
      var len = notes.length ? notes[0].len : 8;
      var gap = notes.length ? notes[0].gap : Rhythm.slotGap(cur, bpm);
      var slot = t >= t0 && t < endAt ? Math.floor((t - t0) / gap) % len : -1;
      paintGrid($("grid"), slot);
      if (t > endAt + 0.3) { stopRun(); paintGrid($("grid"), -1); return; }
    } else {
      J.sweep(Guitar.now() - save.cal.offset).forEach(function (i) { judged[i].done = "miss"; flash(T("漏", "Miss"), ""); combo = 0; });
      lane(t);
      if (t < t0) $("count").textContent = String(Math.floor((t - (t0 - Rhythm.beatsPerBar(cur) * beat)) / beat) + 1);
      else $("count").textContent = "";
      if (t > endAt + 0.3) { finish(); return; }
    }
    raf = requestAnimationFrame(frame);
  }

  /* ---- the lane: arrows travel right to left and meet the line at x = LINE. A slot keeps 44 css px, so a sixteenth
     bar's notes move twice as fast per second as an eighth bar's (they are half as far apart), and a 6/8 bar's slower
     still. ---- */
  var lc = $("lane"), lx = lc.getContext("2d"), LW = 0, LH = 0, LINE = 54, combo = 0;
  function sizeLane() {
    var r = lc.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    LW = r.width; LH = r.height;
    lc.width = Math.round(LW * dpr); lc.height = Math.round(LH * dpr);
    lx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function lane(t) {
    var gap = notes.length ? notes[0].gap : Rhythm.slotGap(cur, bpm), px = 44 / gap, mid = LH / 2 - 6;
    lx.fillStyle = MID; lx.fillRect(0, 0, LW, LH);
    lx.fillStyle = INK; lx.fillRect(LINE - 2, 0, 4, LH);
    notes.forEach(function (n) {
      var x = LINE + (n.t - t) * px;
      if (x < -20 || x > LW + 20) return;
      if (n.slot === 0) { lx.fillStyle = DARK; lx.fillRect(Math.round(x - 22), 0, 1, LH); }
      lx.fillStyle = DARK;
      lx.font = "11px monospace"; lx.textAlign = "center";
      lx.fillText(Rhythm.count(n.slot, n.len, n.meter), x, LH - 4);
      if (n.kind === "ghost") { lx.fillRect(Math.round(x) - 2, mid - 2, 4, 4); return; }
      var done = n.done;
      lx.fillStyle = done ? (done === "miss" ? DARK : PAPER) : INK;
      /* 1-4 has no arrows: the count itself sits where the stroke would be, as it does on the learn grid */
      if (cur && cur.countsOnly) {
        lx.font = "18px monospace";
        lx.fillText(Rhythm.count(n.slot, n.len, n.meter), x, mid + 8);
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
    Guitar.strumAt(Rhythm.voicing(n ? n.chord : "Em"), null, n ? n.dir : "d", kind === "mute", n ? Rhythm.feel(n.slot, null, n.len, n.meter).vol : 1);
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
    if (Math.abs(dy) >= 8) { f.decided = true; J.dir(f.i, (dy > 0) !== !!save.flip ? "d" : "u"); }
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
    var worst = s.worstSlot >= 0 ? T("“" + Rhythm.count(s.worstSlot, playLen, playMeter) + "”那一下最常出错。",
      "Most slips on \"" + Rhythm.count(s.worstSlot, playLen, playMeter) + "\".") : "";
    var dir = s.wrongDir ? T("方向反了 ", "Wrong way ") + s.wrongDir + T(" 次。", " times.") : "";
    $("advice").textContent = lean + T("。", ". ") + worst + dir;
    $("next").textContent = s.stars === 0 ? T("一颗星：八成以上扫中，多扫不超过 2 下。", "One star: 80% hit, 2 extra at most.") :
      s.stars < 3 ? T("再快 5 拍试试，或者再准一点拿下一颗星。", "Try 5 faster, or tighter for the next star.") : T("满星。加速吧。", "Full marks. Speed up.");

    /* Save only a run at the level's pass tempo: below it the stars are shown but nothing is kept, so a fast,
       sloppy run cannot claim the level's work. Every level is open already, so no run opens another. */
    var ok = Rhythm.passed(cur, bpm, s.stars);
    if (ok) {
      var b = save.best[cur.id];
      if (!b || s.stars > b.stars || (s.stars === b.stars && bpm > b.bpm)) { save.best[cur.id] = { stars: s.stars, bpm: bpm }; store(); }
    }
    $("passline").textContent = ok ? "" : (bpm < cur.pass ? T("到 " + cur.pass + " BPM 才算过关", "Counts from " + cur.pass + " BPM") : "");

    var lat = Guitar.latency();
    $("debug").textContent = T("校准 ", "cal ") + fmt(save.cal.offset) + " · out " + Math.round(lat.out * 1000) +
      " · base " + Math.round(lat.base * 1000) + " ms";
  }
  $("again").onclick = function () { run("play"); };
  $("faster2").onclick = function () { bpm = Math.min(140, bpm + 5); sessionBpm[cur.id] = bpm; run("play"); };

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
  /* Which way a swipe strums (owner, 2026-12-04): with the phone held up facing you, a swipe down follows the pick's
     way on a real guitar; laid flat, or seen from the strings' side, some players feel it the other way round. The
     arrows on the grid always mean the stroke (down = towards the floor), only the swipe that makes it flips.
     Kept as save.flip; the keys (ArrowDown / ArrowUp) never flip. */
  function flipLabel() {
    $("flip").textContent = save.flip ? T("上划 = 下扫", "Swipe up = down") : T("下划 = 下扫", "Swipe down = down");
    $("padlbl").textContent = save.flip ? T("往上划 = 下扫 ↓，往下划 = 上扫 ↑", "Swipe up = down ↓, down = up ↑") :
      T("往下划 = 下扫 ↓，往上划 = 上扫 ↑", "Swipe down = down ↓, up = up ↑");
  }
  $("flip").onclick = function () { save.flip = !save.flip; flipLabel(); store(); };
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

  /* ---- the guitar's voice: tap cycles Steel, Nylon, Electric and strums an Em in the new one, so the ear picks the
     guitar it likes; the choice lives in the save ---- */
  $("tonebtn").onclick = function () {
    var n = ((save.tone || 0) + 1) % 3;
    save.tone = n;
    Guitar.setTone(n);
    $("tonev").textContent = toneName();
    store();
    if (Guitar.start()) Guitar.strumAt(Rhythm.voicing("Em"), null, "d", false, 0.8);
  };

  document.querySelectorAll("[data-back]").forEach(function (b) { b.onclick = back; });
  document.querySelectorAll("[data-t]").forEach(function (el) {
    var p = el.getAttribute("data-t").split("|");
    el.textContent = T(p[0], p[1]);
  });
  window.addEventListener("resize", function () { if (screen === "play") sizeLane(); });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    alongStop();
    if (mode) { stopRun(); if (screen === "play") learn(cur.id); }
  });

  flipLabel();
  title();
  load();
})();
