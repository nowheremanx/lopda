/* 节拍器 / Beat Grid: the screen. One hardware page: the accent dots, one column of cells per beat, and the speed
   bar. The DOM is built here and laid out from the measured stage, so nothing scrolls at 331 x 359.
   The grid rules and the time table are src/beat.js; the sound is src/sound.js.
   docs/design/metronome.md. */
(function () {
  "use strict";
  var PAD = window.PAD || {};
  var lang = PAD.lang === "en" ? "en" : "zh";
  function T(zh, en) { return lang === "en" ? en : zh; }
  function $(id) { return document.getElementById(id); }

  var state = Beat.fix(Beat.DEFAULT);
  var playing = false, timer = 0, raf = 0, origin = 0, schedTo = 0, q = [];
  var litCell = null, litDot = null;
  var sheetOpen = false, helpOpen = false, dialogOpen = false, dialogSel = 0;
  var saveTimer = 0, dirty = false, userChanged = false;
  var cellEls = [], dotEls = [];
  var taps = [];
  var lastKey = 0;

  function clock() {
    var t = Sound.now();
    return t === null ? performance.now() / 1000 : t;
  }

  /* ---- the screen ---- */
  function renderGrid() {
    litCell = null;
    litDot = null;
    cellEls = [];
    dotEls = [];

    var minusRow = $("cellminusrow"), plusRow = $("cellplusrow");
    while (minusRow.firstChild) minusRow.removeChild(minusRow.firstChild);
    while (plusRow.firstChild) plusRow.removeChild(plusRow.firstChild);

    var dots = $("dots");
    while (dots.firstChild) dots.removeChild(dots.firstChild);

    state.beats.forEach(function (b, i) {
      var m = document.createElement("button");
      m.type = "button";
      m.className = "cellminus";
      m.setAttribute("data-beat", i);
      m.textContent = "\u2212";
      m.setAttribute("aria-label", T("第 " + (i + 1) + " 拍少一格", "Beat " + (i + 1) + ": one cell fewer"));
      m.addEventListener("click", function () { removeCell(i); });
      minusRow.appendChild(m);

      var p = document.createElement("button");
      p.type = "button";
      p.className = "cellplus";
      p.setAttribute("data-beat", i);
      p.textContent = "+";
      p.setAttribute("aria-label", T("第 " + (i + 1) + " 拍多一格", "Beat " + (i + 1) + ": one cell more"));
      p.addEventListener("click", function () { addCell(i); });
      plusRow.appendChild(p);

      var d = document.createElement("button");
      d.type = "button";
      d.className = "dot acc" + b.acc;
      d.setAttribute("data-beat", i);
      d.setAttribute("data-acc", b.acc);
      d.setAttribute("aria-label", T("第 " + (i + 1) + " 拍的重音", "Beat " + (i + 1) + " accent"));
      d.appendChild(document.createElement("i"));
      d.addEventListener("click", function () { cycleAccent(i); });
      dots.appendChild(d);
      dotEls.push(d);
    });

    var area = $("cells");
    while (area.firstChild) area.removeChild(area.firstChild);

    state.beats.forEach(function (b, i) {
      var col = document.createElement("div");
      col.className = "col";
      col.setAttribute("data-beat", i);
      cellEls[i] = [];
      b.sub.forEach(function (on, j) {
        /* cell 0 is the accent dot itself: the column draws only the cells inside the beat */
        if (!j) return;
        var c = document.createElement("button");
        c.type = "button";
        c.className = "cell " + (on ? "on" : "off");
        c.setAttribute("data-cell", j);
        c.setAttribute("aria-label", T("第 " + (i + 1) + " 拍第 " + (j + 1) + " 格", "Beat " + (i + 1) + " cell " + (j + 1)));
        c.appendChild(document.createElement("i"));
        c.addEventListener("click", function () { toggleCell(i, j); });
        col.appendChild(c);
        cellEls[i][j] = c;
      });
      area.appendChild(col);
    });

    layout();
  }

  function renderBpm() {
    $("bpmShow").innerHTML = state.bpm + "<small>BPM</small>";
    $("go").textContent = playing ? T("暂停", "Pause") : T("开始", "Start");
  }

  /* the stage's parts are fixed; the cells area is capped and measured, and each column places its own cells and its
     own rings by the time fraction, so a column of eighths and a column of triplets both read correctly at any size */
  function layout() {
    var stage = $("stage");
    var stageH = stage.clientHeight;
    if (!(stageH > 0)) return;
    var cs = window.getComputedStyle(stage);
    var pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    var fixed = $("top").offsetHeight + $("cellminusrow").offsetHeight + $("accrow").offsetHeight +
      $("cellplusrow").offsetHeight + $("speed").offsetHeight;
    var area = $("cells");
    /* the ruler from the accent dot's centre to the cells bottom is capped at 8 x 40 px; the area itself starts a
       little below the dot's centre, so its own height is that span less the dot's offset above it */
    var areaTop = area.getBoundingClientRect().top;
    var dots = $("dots");
    var dr = dots.getBoundingClientRect();
    var dotOffset = (dr.top + dr.height / 2) - areaTop;
    var H = Math.max(80, Math.min(320 + dotOffset, stageH - pad - fixed));
    area.style.height = H + "px";

    var r = area.getBoundingClientRect();
    var w = r.width, h = r.height, n = state.beats.length;
    if (!n || !(w > 0) || !(h > 0)) return;
    var colW = w / n;
    /* fraction 0 is the accent dot's centre; fraction 1 is the bottom of the cells area */
    var dotCenter = (dr.top + dr.height / 2) - r.top;
    var span = h - dotCenter;
    if (!(span > 0)) span = h;
    var i, j;

    for (i = 0; i < n; i++) {
      var col = area.children[i];
      if (!col) continue;
      col.style.left = (i * colW) + "px";
      col.style.width = colW + "px";

      var count = state.beats[i].sub.length;
      var step = span / count;
      var ring = Math.max(10, Math.min(22, step * 0.46));
      var hit = Math.max(20, Math.min(44, step * 0.8));
      /* the top of a cell's tap area may reach into the gap under the accent dot, but not over the dot itself */
      var minTop = dotCenter + 14;
      var cells = col.querySelectorAll(".cell");
      for (j = 0; j < cells.length; j++) {
        /* the DOM holds cells 1..n-1: cell k sits at k/n of the beat */
        var k = j + 1;
        var want = dotCenter + (k / count) * span;
        var center = want;
        if (center < minTop + hit / 2) center = minTop + hit / 2;
        if (center > h - hit / 2) center = h - hit / 2;
        cells[j].style.top = (center - hit / 2) + "px";
        cells[j].style.height = hit + "px";
        var pip = cells[j].firstChild;
        if (pip) pip.style.transform = "translateY(" + (want - center) + "px)";
      }
      col.style.setProperty("--ring", ring + "px");
      col.style.setProperty("--dot", Math.max(4, Math.min(8, step * 0.18)) + "px");
    }

    /* the accent dots share the row evenly; their sizes all follow the widest slot */
    var slot = (dots.clientWidth || w) / n;
    var base = Math.max(12, Math.min(26, slot * 0.62));
    dots.style.setProperty("--a0", base + "px");
    dots.style.setProperty("--a1", (base * 0.82) + "px");
    dots.style.setProperty("--a2", (base * 0.64) + "px");
    dots.style.setProperty("--a3", (base * 0.64) + "px");
  }

  /* ---- edits: every change is rendered at once and the save follows 300 ms later ---- */
  function changed() {
    userChanged = true;
    renderGrid();
    renderBpm();
    scheduleSave();
  }

  function setBpm(v) {
    v = Math.max(Beat.MIN_BPM, Math.min(Beat.MAX_BPM, Math.round(v)));
    if (v === state.bpm) return;
    state.bpm = v;
    userChanged = true;
    renderBpm();
    scheduleSave();
  }
  function stepBpm(d) { setBpm(state.bpm + d); }

  function cycleAccent(i) {
    var b = state.beats[i];
    b.acc = (b.acc + 1) % 4;
    changed();
  }

  function toggleCell(i, j) {
    var b = state.beats[i];
    b.sub[j] = !b.sub[j];
    changed();
  }

  function addBeat() {
    var n = state.beats.length;
    if (n >= Beat.MAX_BEATS) return;
    var last = state.beats[n - 1];
    var cells = last ? last.sub.length : 2, sub = [];
    for (var j = 0; j < cells; j++) sub.push(true);
    state.beats.push({ acc: 1, sub: sub });
    changed();
  }
  function removeBeat() {
    if (state.beats.length <= 1) return;
    state.beats.pop();
    changed();
  }
  function addCell(i) {
    var b = state.beats[i];
    if (b.sub.length >= Beat.MAX_CELLS) return;
    b.sub.push(true);
    changed();
  }
  function removeCell(i) {
    var b = state.beats[i];
    if (b.sub.length <= 1) return;
    b.sub.pop();
    changed();
  }

  function applyPreset(p) {
    state.beats = p.make(state.beats.length);
    changed();
    closeSheet();
  }

  /* ---- save: a change while the player is still tapping waits 300 ms; leaving the page flushes it ---- */
  function scheduleSave() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 300);
  }
  function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!dirty) return;
    dirty = false;
    if (typeof PAD.save === "function") {
      try { PAD.save("beat", state); } catch (e) {}
    }
  }
  function loadSave() {
    if (typeof PAD.load !== "function") return;
    PAD.load("beat").then(function (v) {
      if (userChanged) return;
      var s = Beat.fix(v);
      if (s) {
        state = s;
        renderGrid();
        renderBpm();
      }
    }, function () {});
  }

  /* ---- playing: a 25 ms pump schedules 150 ms ahead on the audio clock; the frame lights what is heard ---- */
  function start() {
    if (playing) return;
    Sound.start();
    playing = true;
    var t = clock();
    origin = t + 0.12;
    schedTo = origin;
    q = [];
    clearLights();
    clearInterval(timer);
    timer = setInterval(pump, 25);
    pump();
    raf = requestAnimationFrame(frame);
    renderBpm();
  }
  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    timer = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    q = [];
    clearLights();
    renderBpm();
  }
  function togglePlay() { if (playing) stop(); else start(); }

  function pump() {
    if (!playing) return;
    var t = Sound.now();
    var now = t === null ? performance.now() / 1000 : t;
    /* a stalled page must not fire a burst of past clicks; join the clock at now */
    if (schedTo < now) schedTo = now;
    var horizon = now + 0.15;
    if (horizon > schedTo) {
      var evs = Beat.schedule(state, origin, schedTo, horizon);
      for (var i = 0; i < evs.length; i++) {
        var e = evs[i];
        Sound.click(e.t, e.kind);
        q.push(e);
      }
      schedTo = horizon;
    }
    if (q.length > 96) q.splice(0, q.length - 96);
  }

  function frame() {
    if (!playing) return;
    var heard = clock() - Sound.latency();
    var best = null;
    for (var i = 0; i < q.length; i++) {
      var e = q[i];
      if (e.t <= heard && heard - e.t < 0.18) best = e;
    }
    light(best);
    raf = requestAnimationFrame(frame);
  }

  function light(e) {
    var cell = null, dot = null;
    if (e) {
      /* cell 0 is the accent dot; the other cells are the sub-cell buttons */
      if (e.cell === 0) dot = dotEls[e.beat] || null;
      else if (cellEls[e.beat] && cellEls[e.beat][e.cell]) cell = cellEls[e.beat][e.cell];
    }
    if (cell === litCell && dot === litDot) return;
    if (litCell) litCell.classList.remove("lit");
    if (litDot) litDot.classList.remove("lit");
    litCell = cell;
    litDot = dot;
    if (cell) cell.classList.add("lit");
    if (dot) dot.classList.add("lit");
  }
  function clearLights() {
    var els = document.querySelectorAll(".cell.lit, .dot.lit");
    for (var i = 0; i < els.length; i++) els[i].classList.remove("lit");
    litCell = null;
    litDot = null;
  }

  /* ---- the presets sheet ---- */
  function buildSheet() {
    var list = $("presetList");
    while (list.firstChild) list.removeChild(list.firstChild);
    Beat.PRESETS.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "preset";
      b.setAttribute("data-id", p.id);
      var name = document.createElement("span");
      name.textContent = T(p.zh, p.en);
      var info = document.createElement("small");
      var made = p.make(state.beats.length);
      info.textContent = made.length + " x " + made[0].sub.length;
      b.appendChild(name);
      b.appendChild(info);
      b.addEventListener("click", function () { applyPreset(p); });
      list.appendChild(b);
    });
  }
  function openSheet() {
    buildSheet();
    $("presetList").scrollTop = 0;
    $("sheet").classList.add("open");
    sheetOpen = true;
  }
  function closeSheet() {
    $("sheet").classList.remove("open");
    sheetOpen = false;
  }

  /* ---- reset: a row at the bottom of the presets sheet, and a two-button confirm ---- */
  function openDialog() {
    if (!sheetOpen) return;
    dialogSel = 0;
    $("dlgText").textContent = T("回到默认：4 拍、八分、90 BPM？", "Back to the default: 4 beats, eighths, 90 BPM?");
    $("dlgCancel").textContent = T("取消", "Cancel");
    $("dlgReset").textContent = T("重置", "Reset");
    $("dialog").classList.add("open");
    dialogOpen = true;
    selectDialog(0);
  }
  function selectDialog(which) {
    dialogSel = which ? 1 : 0;
    $("dlgCancel").classList.toggle("sel", dialogSel === 0);
    $("dlgReset").classList.toggle("sel", dialogSel === 1);
    (dialogSel === 1 ? $("dlgReset") : $("dlgCancel")).focus();
  }
  function closeDialog() {
    $("dialog").classList.remove("open");
    dialogOpen = false;
    if (sheetOpen) $("resetBtn").focus();
  }
  function doReset() {
    stop();
    state = Beat.fix(Beat.DEFAULT);
    taps = [];
    userChanged = true;
    closeDialog();
    closeSheet();
    renderGrid();
    renderBpm();
    dirty = true;
    flushSave();
  }

  /* ---- help: a scrolling page with the words, the keys and the real dot styles. It opens only from the runtime's
     menu (PAD.on("help")), not from a button of our own: the screen stays the instrument (owner, 2026-12-04). ---- */
  function helpHTML() {
    var out = [];
    out.push("<h3>" + T("怎么用", "How it works") + "</h3>");
    out.push("<p>" + T("每一列是一拍。最上面的大圆点是这一拍本身，也是它的重音：点一下，在强、中、弱、不响之间换。",
      "Each column is a beat. The big dot at the top is the beat itself and its accent: tap it to cycle strong, normal, weak and silent.") + "</p>");
    out.push("<p>" + T("下面的圆圈是这一拍里的格子，按时间排下来；点一下把一格打开或关掉。",
      "The rings below are the cells inside the beat, placed by time; tap one to switch it on or off.") + "</p>");
    out.push("<p>" + T("列顶的 − 和列底的 + 改这一拍有几格；重音排两边的 − 和 + 改整首有几拍（1-7）。",
      "− and + on a column change how many cells that beat has; − and + at the ends of the accent row change the beats (1-7).") + "</p>");
    out.push("<div class=\"legend\">");
    out.push("<span class=\"lg\"><span class=\"dot acc0\"><i></i></span><small>" + T("强", "Strong") + "</small></span>");
    out.push("<span class=\"lg\"><span class=\"dot acc1\"><i></i></span><small>" + T("中", "Normal") + "</small></span>");
    out.push("<span class=\"lg\"><span class=\"dot acc2\"><i></i></span><small>" + T("弱", "Weak") + "</small></span>");
    out.push("<span class=\"lg\"><span class=\"dot acc3\"><i></i></span><small>" + T("不响", "Silent") + "</small></span>");
    out.push("<span class=\"lg\"><span class=\"cell on\"><i></i></span><small>" + T("响的格", "On cell") + "</small></span>");
    out.push("<span class=\"lg\"><span class=\"cell off\"><i></i></span><small>" + T("关的格", "Off cell") + "</small></span>");
    out.push("</div>");
    out.push("<h3>" + T("练什么", "What to practise") + "</h3>");
    out.push("<p>" + T("三连音：每拍 3 格；六连音：6 格；切分：关掉中间的一格；shuffle：三连音关掉中间一格；反拍：把拍点本身设成不响。",
      "Triplets: 3 cells per beat. Sextuplets: 6. Syncopation: switch off a cell in the middle. Shuffle: triplets with the middle cell off. Off-beats: make the beat dot silent.") + "</p>");
    out.push("<p>" + T("整拍不响时，细分格照样响。", "When the beat dot is silent, the cells inside still play.") + "</p>");
    out.push("<h3>" + T("速度", "Tempo") + "</h3>");
    out.push("<p>" + T("− / + 按住会连续加减；跟着拍子点数字，可以测出速度。",
      "− / + repeat while held. Tap the number in time to set the tempo.") + "</p>");
    out.push("<h3>" + T("按键", "Keys") + "</h3>");
    out.push("<p>" + T("A 开始 / 暂停；左右 ±1；上下 ±5；START 打开预设。",
      "A start/pause. Left/right ±1. Up/down ±5. START opens presets.") + "</p>");
    return out.join("");
  }
  function openHelp() {
    if (dialogOpen) return;
    closeSheet();
    $("helpBody").innerHTML = helpHTML();
    $("helpBody").scrollTop = 0;
    $("helppage").classList.add("open");
    helpOpen = true;
  }
  function closeHelp() {
    $("helppage").classList.remove("open");
    helpOpen = false;
  }

  /* ---- keys and the chin buttons ---- */
  function holdRepeat(el, d) {
    var hold = 0, rep = 0;
    function end() {
      if (hold) { clearTimeout(hold); hold = 0; }
      if (rep) { clearInterval(rep); rep = 0; }
    }
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      end();
      stepBpm(d);
      hold = setTimeout(function () {
        rep = setInterval(function () { stepBpm(d); }, 70);
      }, 400);
    });
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", end);
    el.addEventListener("blur", end);
    document.addEventListener("visibilitychange", function () { if (document.hidden) end(); });
  }

  function bind() {
    $("go").addEventListener("click", togglePlay);
    $("helpClose").addEventListener("click", closeHelp);
    $("presets").addEventListener("click", openSheet);
    $("sheetClose").addEventListener("click", closeSheet);
    $("resetBtn").addEventListener("click", openDialog);
    $("dlgCancel").addEventListener("click", closeDialog);
    $("dlgReset").addEventListener("click", doReset);
    $("beatsMinus").addEventListener("click", removeBeat);
    $("beatsPlus").addEventListener("click", addBeat);
    holdRepeat($("bpmMinus"), -1);
    holdRepeat($("bpmPlus"), 1);

    /* tapping the number in time sets the tempo; Beat.tapTempo ignores a tap more than 2 s back */
    $("bpmShow").addEventListener("pointerdown", function (e) {
      e.preventDefault();
      var now = typeof e.timeStamp === "number" && e.timeStamp > 0 ? e.timeStamp : performance.now();
      taps.push(now);
      if (taps.length > 5) taps.shift();
      var bpm = Beat.tapTempo(taps);
      if (bpm !== null) setBpm(bpm);
    });

    document.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "Enter" || k === "x" || k === "X" || k === "Escape" || k === "z" || k === "Z" ||
        k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") {
        /* the same key can also reach the runtime's key map in the harness: do not run its PAD press too */
        lastKey = Date.now();
      }
      if (dialogOpen) {
        if (k === "Enter" || k === "x" || k === "X") {
          e.preventDefault();
          if (dialogSel === 1) doReset(); else closeDialog();
        } else if (k === "Escape" || k === "z" || k === "Z") {
          e.preventDefault();
          closeDialog();
        } else if (k === "ArrowLeft" || k === "ArrowUp") {
          e.preventDefault();
          selectDialog(0);
        } else if (k === "ArrowRight" || k === "ArrowDown") {
          e.preventDefault();
          selectDialog(1);
        }
        return;
      }
      if (helpOpen) {
        if (k === "Escape" || k === "z" || k === "Z") {
          e.preventDefault();
          closeHelp();
        } else if (k === "ArrowDown") {
          e.preventDefault();
          $("helpBody").scrollTop += 40;
        } else if (k === "ArrowUp") {
          e.preventDefault();
          $("helpBody").scrollTop -= 40;
        }
        return;
      }
      if (sheetOpen) {
        if (k === "Enter" || k === "x" || k === "X" || k === "Escape" || k === "z" || k === "Z") {
          e.preventDefault();
          closeSheet();
        }
        return;
      }
      if (k === "Enter" || k === "x" || k === "X") {
        e.preventDefault();
        togglePlay();
      } else if (k === "ArrowLeft") {
        e.preventDefault();
        stepBpm(-1);
      } else if (k === "ArrowRight") {
        e.preventDefault();
        stepBpm(1);
      } else if (k === "ArrowUp") {
        e.preventDefault();
        stepBpm(5);
      } else if (k === "ArrowDown") {
        e.preventDefault();
        stepBpm(-5);
      }
    });

    if (typeof PAD.on === "function") {
      PAD.on("press", function (b) {
        /* a key event already handled by the app above must not act again through the runtime's key map */
        if (Date.now() - lastKey < 120) return;
        if (dialogOpen) {
          if (b === "a") {
            if (dialogSel === 1) doReset(); else closeDialog();
          } else if (b === "b") {
            closeDialog();
          } else if (b === "left" || b === "up") {
            selectDialog(0);
          } else if (b === "right" || b === "down") {
            selectDialog(1);
          }
          return;
        }
        if (helpOpen) {
          if (b === "b") closeHelp();
          else if (b === "up") $("helpBody").scrollTop -= 40;
          else if (b === "down") $("helpBody").scrollTop += 40;
          return;
        }
        if (sheetOpen) {
          if (b === "b" || b === "start") closeSheet();
          return;
        }
        if (b === "a") togglePlay();
        else if (b === "left") stepBpm(-1);
        else if (b === "right") stepBpm(1);
        else if (b === "up") stepBpm(5);
        else if (b === "down") stepBpm(-5);
        else if (b === "start") openSheet();
      });
      PAD.on("back", function () {
        if (dialogOpen) closeDialog();
        else if (helpOpen) closeHelp();
        else if (sheetOpen) closeSheet();
        else if (typeof PAD.exit === "function") PAD.exit();
      });
      PAD.on("help", function () {
        if (!dialogOpen) openHelp();
      });
    }

    window.addEventListener("resize", layout);
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(function () { layout(); }).observe($("stage"));
    }
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) return;
      stop();
      flushSave();
    });
    window.addEventListener("pagehide", flushSave);
  }

  function init() {
    $("title").textContent = T("节拍器", "Beat Grid");
    $("presets").textContent = T("预设", "Presets");
    $("beatsMinus").textContent = "\u2212";
    $("beatsPlus").textContent = "+";
    $("beatsMinus").setAttribute("aria-label", T("少一拍", "Fewer beats"));
    $("beatsPlus").setAttribute("aria-label", T("多一拍", "More beats"));
    $("sheetTitle").textContent = T("预设", "Presets");
    $("sheetClose").textContent = T("关闭", "Close");
    $("resetBtn").textContent = T("重置", "Reset");
    $("helpTitle").textContent = T("说明", "Help");
    $("helpClose").textContent = T("关闭", "Close");
    $("bpmMinus").textContent = "\u2212";
    $("bpmPlus").textContent = "+";
    bind();
    renderGrid();
    renderBpm();
    loadSave();
    layout();
    setTimeout(layout, 0);
  }

  init();
})();
