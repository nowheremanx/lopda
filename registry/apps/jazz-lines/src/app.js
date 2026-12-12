/* 爵士乐句 / Jazz Lines: the screens. A list of lessons and their exercises; an exercise opens the practice screen:
   the line on notation and tab (or either), and a band that loops under it (comping guitar and bass) so the player
   can play along, or mute the solo and improvise. Saves only the view, the speed and the sound level.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var zh = typeof PAD !== "undefined" && PAD.lang === "zh";
  var T = zh ? {
    title: "爵士乐句", back: "返回", play: "播放", stop: "停止", solo: "Solo 开", soloOff: "Solo 关",
    both: "谱+TAB", tab: "TAB", staff: "五线谱", speed: "速度", silent: "没有声音：手机静音或不支持，画面照常走",
    lesson: "课", bpm: "BPM"
  } : {
    title: "Jazz Lines", back: "Back", play: "Play", stop: "Stop", solo: "Solo on", soloOff: "Solo off",
    both: "Both", tab: "Tab", staff: "Staff", speed: "Speed", silent: "No sound here: the band runs silently",
    lesson: "Lesson", bpm: "BPM"
  };
  var VIEWS = ["both", "tab", "staff"], SPEEDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25];
  var st = { view: "both", speed: 5, solo: true };
  var cur = null, band = null, drawn = null, run = null;
  /* the line and the bass on the nylon-string voice: warmer than steel under a jazz line (owner, 2026-12-12) */
  Guitar.setTone(1);
  var $ = function (id) { return document.getElementById(id); };

  function save() { try { PAD.save("prefs", { v: 1, view: st.view, speed: st.speed }); } catch (e) {} }
  function load() {
    try {
      PAD.load("prefs").then(function (d) {
        if (d && d.v === 1) { if (VIEWS.indexOf(d.view) >= 0) st.view = d.view; if (SPEEDS[d.speed]) st.speed = d.speed; }
        if (band) { render(); labels(); }
      }, function () {});
    } catch (e) {}
  }

  /* home: lessons and their exercises */
  function home() {
    stop();
    $("home").className = "screen open";
    $("practice").className = "screen";
    var body = $("list");
    body.innerHTML = "";
    Lessons.forEach(function (l) {
      var h = document.createElement("h3");
      h.textContent = T.lesson + ": " + (zh ? l.zh : l.en);
      body.appendChild(h);
      l.exercises.forEach(function (ex) {
        var b = document.createElement("button");
        b.className = "row";
        b.textContent = (zh ? ex.zh : ex.en) + "  " + ex.tempo + " " + T.bpm;
        b.addEventListener("click", function () { PAD.sfx("tap"); open(l, ex); });
        body.appendChild(b);
      });
    });
  }

  function open(lesson, ex) {
    cur = { lesson: lesson, ex: ex };
    band = Band.make(ex);
    $("home").className = "screen";
    $("practice").className = "screen open";
    $("ptitle").textContent = (zh ? lesson.zh : lesson.en) + " · " + (zh ? ex.zh : ex.en);
    $("tip").textContent = zh ? ex.tip.zh : ex.tip.en;
    $("note").textContent = "";
    $("sheetwrap").scrollTop = 0;
    render();
    labels();
  }

  function render() {
    if (!band) return;
    var wrap = $("sheetwrap"), cs = getComputedStyle(wrap);
    var w = Math.max(260, wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    drawn = Sheet.draw($("sheet"), band, st.view, w);
  }

  function labels() {
    $("play").textContent = run ? T.stop : T.play;
    $("play").className = run ? "on" : "";
    $("solo").textContent = st.solo ? T.solo : T.soloOff;
    $("solo").className = st.solo ? "" : "on";
    $("view").textContent = T[st.view];
    $("spd").textContent = Math.round(SPEEDS[st.speed] * 100) + "%";
    $("slow").disabled = st.speed === 0;
    $("fast").disabled = st.speed === SPEEDS.length - 1;
  }

  /* the band: events are scheduled 0.2 s ahead on the AudioContext clock, so the beat is steady; the screen follows the
     same clock. With no context (no sound to be had) the page's clock drives the cursor alone. */
  function spb() { return 60 / (cur.ex.tempo * SPEEDS[st.speed]); }

  function play() {
    if (run || !band) return;
    run = { ctx: null, start: 0, next: 0, timer: 0, frame: 0, lit: -1, spb: spb() };
    labels();
    Guitar.clock(function (ctx) {
      if (!run) return;
      run.ctx = ctx;
      if (!ctx) $("note").textContent = T.silent;
      run.start = now() + 0.1;
      run.next = 0;
      run.timer = setInterval(schedule, 40);
      schedule();
      run.frame = requestAnimationFrame(follow);
    });
  }

  function now() { return run && run.ctx ? run.ctx.currentTime : performance.now() / 1000; }

  function schedule() {
    if (!run || !run.ctx) return;
    var horizon = run.ctx.currentTime + 0.2, s = run.spb, total = band.beats;
    while (run.start + run.next * s < horizon) {
      var cycle = Math.floor(run.next / total), base = run.start + cycle * total * s;
      band.notes.forEach(function (n) {
        if (n.rest || !st.solo || cycle * total + n.beat !== run.next) return;
        Guitar.at(n.midi, base + n.beat * s, n.len * s * 0.92, 1.2);
      });
      var inCycle = run.next - cycle * total, bar = band.bars[Math.floor(inCycle / 4)], beat = inCycle % 4;
      if (bar) {
        var t = base + inCycle * s, chord = Chords.midiOf(bar.voicing.frets).filter(function (m) { return m != null && m > 0; });
        /* comping on the piano, the Charleston: a hit on one and a short one on the and of two */
        if (beat === 0) chord.forEach(function (m) { Guitar.keys(m, t, s * 1.3, 0.8); });
        if (beat === 1.5) chord.forEach(function (m) { Guitar.keys(m, t, s * 0.45, 0.6); });
        /* bass: root on one, fifth on three */
        if (beat === 0) Guitar.at(bar.bass[0], t, s * 1.9, 1.6);
        if (beat === 2) Guitar.at(bar.bass[1], t, s * 1.9, 1.6);
      }
      run.next += 0.5;
    }
  }

  function follow() {
    if (!run) return;
    var b = (now() - run.start) / run.spb, idx = -1;
    if (b >= 0) {
      b = b % band.beats;
      for (var i = 0; i < band.notes.length; i++) {
        var n = band.notes[i];
        if (b >= n.beat && b < n.beat + n.len) { idx = i; break; }
      }
    }
    if (idx !== run.lit && drawn) {
      if (run.lit >= 0 && drawn.marks[run.lit]) drawn.marks[run.lit].setAttribute("visibility", "hidden");
      if (idx >= 0 && drawn.marks[idx]) {
        drawn.marks[idx].setAttribute("visibility", "visible");
        var row = Math.floor(band.notes[idx].bar / drawn.perRow), wrap = $("sheetwrap");
        var top = row * drawn.rowH + $("sheet").offsetTop - wrap.offsetTop;
        if (top < wrap.scrollTop || top + drawn.rowH > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = top;
      }
      run.lit = idx;
    }
    run.frame = requestAnimationFrame(follow);
  }

  function stop() {
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    if (drawn && run.lit >= 0 && drawn.marks[run.lit]) drawn.marks[run.lit].setAttribute("visibility", "hidden");
    run = null;
    Guitar.stop();
    labels();
  }

  function restartIfRunning() { if (run) { stop(); play(); } }

  $("play").addEventListener("click", function () { if (run) stop(); else play(); });
  $("solo").addEventListener("click", function () { st.solo = !st.solo; PAD.sfx("tap"); labels(); });
  $("view").addEventListener("click", function () {
    st.view = VIEWS[(VIEWS.indexOf(st.view) + 1) % VIEWS.length];
    PAD.sfx("tap"); save(); render(); labels();
  });
  $("slow").addEventListener("click", function () { if (st.speed > 0) { st.speed--; save(); labels(); restartIfRunning(); } });
  $("fast").addEventListener("click", function () { if (st.speed < SPEEDS.length - 1) { st.speed++; save(); labels(); restartIfRunning(); } });
  $("pback").addEventListener("click", function () { PAD.sfx("tap"); home(); });

  PAD.on("press", function (k) {
    var inPractice = $("practice").className.indexOf("open") >= 0;
    if (k === "a" && inPractice) { if (run) stop(); else play(); }
    if (k === "b" && inPractice) home();
  });
  if (PAD.on && typeof PAD.guard === "function") PAD.on("back", function () {
    if ($("practice").className.indexOf("open") >= 0) home(); else PAD.exit();
  });
  window.addEventListener("resize", function () { render(); });

  $("htitle").textContent = T.title;
  $("pback").textContent = T.back;
  load();
  home();
})();
