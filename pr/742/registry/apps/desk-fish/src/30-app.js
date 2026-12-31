/* The app: title, tank, small panels, save/load and the runtime's keys and menu. */
(function () {
  var stage = document.getElementById("stage");
  var canvas = document.getElementById("screen");
  var ctx = canvas.getContext("2d", { alpha: false });
  var T = DF.T;
  var S = null, broken = false, screen = "title", panel = null, awayReport = null;
  var menu = null, cursor = 0, soundOn = true, tip = "", tipUntil = 0;
  var arrange = false, plantKind = "grass";
  var MAIN_KEYS = ["feed", "change", "wipe", "arrange", "add"];
  var ARRANGE_KEYS = ["pGrass", "pFern", "pTall", "pRemove", "pDone"];
  var img = null, u32 = null, lastK = 0, lastH = 0;
  var startMs = performance.now(), lastMs = startMs, lastSim = 0, lastSave = 0, lastEat = 0, lastAmb = "";

  function nowSec() { return (performance.now() - startMs) / 1000; }
  function say(s) { tip = s; tipUntil = nowSec() + 3.2; }
  function sfx(o) { try { if (typeof PAD.sfx === "function") PAD.sfx(o); } catch (e) {} }
  function click() { sfx("tap"); }

  function save() {
    if (broken || !S) return;
    S.t = Date.now();
    try { PAD.save("save", S); } catch (e) {}
    lastSave = Date.now();
  }

  /* ---------- audio: only the filter's water, never a tune ---------- */
  function syncAudio() {
    var on = screen === "tank";
    var key = [soundOn, on].join("|");
    if (key === lastAmb) return;
    lastAmb = key;
    try {
      if (PAD.ambience) PAD.ambience(soundOn && on ? "stream" : null, 0.28);
      if (PAD.music) PAD.music.stop();
    } catch (e) {}
  }
  function refreshMenu() {
    if (typeof PAD.menu !== "function" || !S) return;
    PAD.menu([
      { id: "sound", on: soundOn },
      { id: "lamp", text: T.menuLampMode },
      { id: "diary", text: T.menuDiary },
      { id: "help", text: T.menuHelp }
    ]);
  }

  /* ---------- title ---------- */
  function titleNote() {
    if (broken) return T.readErr;
    if (awayReport) return awayReport;
    return T.tipFeed;
  }
  function enterTitle() {
    screen = "title";
    panel = null;
    arrange = false;
    cursor = 0;
    DF.art.pressed = null;
    canvas.style.width = "";
    canvas.style.height = "";
    syncAudio();
    if (typeof PAD.off === "function") PAD.off("back", onBack);
    var items = [{ label: T.open }, { label: T.help }];
    menu = LoTitle.mount(canvas, {
      art: DF.cover,
      title: {
        text: DF.LANG === "en" ? "AQUARIUM" : "一缸水",
        sub: DF.LANG === "en" ? "A DESK TANK" : "桌上的一缸水",
        x: 6, y: 6, w: DF.LANG === "en" ? 148 : 128, scale: 3
      },
      items: items, index: 0,
      note: titleNote(),
      hint: DF.LANG === "en" ? "A SELECT" : "选 · A 确定",
      layout: "card", menu: "buttons", theme: "light",
      onMove: function () { sfx("move"); },
      onPick: function (i) {
        if (i === 0) enterTank();
        else { enterTank(); openHelp(); }
      }
    });
    refreshMenu();
  }
  function enterTank() {
    screen = "tank";
    arrange = false;
    cursor = 0;
    DF.art.pressed = null;
    lastK = 0; lastH = 0;
    if (menu) { menu.destroy(); menu = null; }
    if (typeof PAD.on === "function") { if (typeof PAD.off === "function") PAD.off("back", onBack); PAD.on("back", onBack); }
    syncAudio();
    refreshMenu();
    if (awayReport) { openAway(); awayReport = null; }
  }
  function onBack() {
    if (screen === "title") return;
    if (panel) { panel = null; click(); return; }
    if (arrange) { exitArrange(false); return; }
    enterTitle();
  }
  function openHelp() {
    click();
    panel = { kind: "help", rows: [
      { label: T.how, h: 18 }, { label: T.how2, h: 18 },
      { label: T.how3, h: 18 }, { label: T.how4, h: 18 },
      { label: T.gotIt, h: 18 }
    ], sel: 4 };
  }
  function openAway() {
    var lines = awayReport.split(DF.LANG === "en" ? "; " : "，");
    var rows = [];
    for (var i = 0; i < Math.min(3, lines.length); i++) rows.push({ label: lines[i], h: 18 });
    rows.push({ label: T.gotIt, h: 18 });
    panel = { kind: "away", rows: rows, sel: rows.length - 1 };
  }
  function openAdd() {
    click();
    var rows = DF.SPECIES.map(function (sp) {
      return { label: DF.LANG === "en" ? sp.en : sp.zh, kind: sp.id, dots: DF.countKind(S, sp.id), h: 18 };
    });
    rows.push({ label: T.cancel, h: 18 });
    panel = { kind: "add", rows: rows, sel: 0 };
  }
  function panelBox(L) {
    var h = 31 + panel.rows.length * 18;
    return { x: 12, y: Math.max(2, Math.round((L.deskY - h) / 2)), w: 136, h: h };
  }
  function panelAt(L, x, y) {
    if (!panel) return -1;
    var b = panelBox(L);
    if (x < b.x + 4 || x > b.x + b.w - 4) return -1;
    for (var i = 0; i < panel.rows.length; i++) {
      var ry = b.y + 25 + i * 18;
      if (y >= ry && y < ry + 16) return i;
    }
    return -1;
  }
  function panelPick(i) {
    if (!panel || i < 0) return;
    var row = panel.rows[i];
    if (panel.kind === "add") {
      if (!row.kind) { panel = null; click(); return; }
      var next = (row.dots + 1) % 3; /* 0 -> 1 -> 2 -> 0 */
      var r = DF.setKindCount(S, row.kind, next, Date.now());
      if (r === "full") { sfx("err"); say(T.fullTank); return; }
      row.dots = next;
      sfx(next === 0
        ? { wave: "triangle", from: 440, to: 220, ms: 100, attack: 4, decay: 90, vol: 0.18 }
        : { wave: "triangle", from: 280, to: 520, ms: 120, attack: 4, decay: 110, vol: 0.20 });
      say(T.releaseMsg);
      save();
    } else {
      click();
      panel = null;
    }
  }

  /* ---------- tank actions ---------- */
  function feed(x) {
    if (S.pellets.length >= 12) { sfx("err"); say(T.tooFull); return; }
    var now = Date.now();
    var px = DF.clamp(x, 0.06, 0.94);
    S.pellets.push({ x: px, y: 0.03, vy: 0.085 + DF.rnd() * 0.03, age: 0 });
    S.pellets.push({ x: DF.clamp(px + (DF.rnd() - 0.5) * 0.05, 0.06, 0.94), y: 0.01, vy: 0.085 + DF.rnd() * 0.03, age: 0 });
    S.water = DF.clamp(S.water - 0.45, 5, 100);
    S.anim = { kind: "feed", start: nowSec(), dur: 0.75, x: px };
    sfx({ wave: "triangle", from: 520, to: 240, ms: 110, attack: 4, decay: 100, vol: 0.22 });
    say(T.pellets);
    save();
  }
  function changeWater() {
    if (S.water > 92) { sfx("err"); say(T.tooFull); return; }
    S.water = DF.clamp(S.water + 42, 0, 100);
    S.algae = Math.max(0, S.algae - 20);
    S.pellets = S.pellets.slice(Math.floor(S.pellets.length / 2));
    S.lastChange = Date.now();
    S.anim = { kind: "change", start: nowSec(), dur: 1.6 };
    DF.pushLog(S, DF.fmt(T.dayChange, { day: S.days, water: S.water >= 75 ? T.clear : T.cloudy }));
    sfx({ wave: "noise", from: 420, to: 160, ms: 520, attack: 40, decay: 460, vol: 0.16 });
    save();
  }
  function wipe() {
    S.algae = Math.max(0, S.algae - 45);
    S.lastWipe = Date.now();
    S.anim = { kind: "wipe", start: nowSec(), dur: 1.2 };
    sfx({ wave: "noise", from: 1100, to: 420, ms: 220, attack: 10, decay: 200, vol: 0.14 });
    say(T.wiped);
    save();
  }
  function cycleLamp() {
    S.lamp = S.lamp === "auto" ? "on" : (S.lamp === "on" ? "off" : "auto");
    sfx({ wave: "triangle", from: 600, to: 440, ms: 45, attack: 3, decay: 40, vol: 0.18 });
    say(S.lamp === "auto" ? T.lampAuto : (S.lamp === "on" ? T.lampOn : T.lampOff));
    syncAudio();
    refreshMenu();
    save();
  }
  /* ---------- arranging the water plants ---------- */
  function enterArrange() {
    click();
    arrange = true;
    plantKind = "grass";
    say(DF.fmt(T.plantPick, { name: T.grass }));
  }
  function exitArrange(silent) {
    if (!arrange) return;
    arrange = false;
    DF.art.pressed = null;
    if (!silent) { click(); say(T.doneArrange); }
    save();
  }
  function placePlant(kind, nx) {
    var list = S.plants, near = -1, best = 0.09;
    if (nx == null) {
      /* keyboard placement: take the widest open spot along the gravel */
      if (list.length >= DF.MAX_PLANTS) { sfx("err"); say(T.plantFull); return; }
      var slots = [0.12, 0.24, 0.38, 0.52, 0.66, 0.80, 0.90], room = -1;
      for (var s = 0; s < slots.length; s++) {
        var gap = 1;
        for (var j = 0; j < list.length; j++) gap = Math.min(gap, Math.abs(list[j].x - slots[s]));
        if (gap > room) { room = gap; nx = slots[s]; }
      }
      for (var k = 0; k < list.length; k++) if (Math.abs(list[k].x - nx) < best) { near = k; break; }
    } else {
      for (var i = 0; i < list.length; i++) {
        var d = Math.abs(list[i].x - nx);
        if (d < best) { best = d; near = i; }
      }
    }
    if (near >= 0) {
      list[near].kind = kind;
      list[near].x = nx;
      list[near].growth = Math.max(list[near].growth, 0.5);
    } else {
      if (list.length >= DF.MAX_PLANTS) { sfx("err"); say(T.plantFull); return; }
      list.push({ kind: kind, x: nx, growth: 0.55, phase: DF.rnd() * 6.28 });
    }
    sfx({ wave: "triangle", from: 300, to: 440, ms: 90, attack: 4, decay: 80, vol: 0.16 });
    say(T.planted);
    save();
  }
  function doArrangeKey(id, tapX) {
    var kind = id === "pGrass" ? "grass" : (id === "pFern" ? "fern" : (id === "pTall" ? "tall" : null));
    if (kind) {
      plantKind = kind;
      sfx("move");
      if (tapX === "key") placePlant(kind, null);
      else say(DF.fmt(T.plantPick, { name: T[kind] }));
      return;
    }
    if (id === "pRemove") {
      if (!S.plants.length) { sfx("err"); return; }
      var idx = S.plants.length - 1, best = 999;
      if (tapX != null && tapX !== "key") {
        for (var i = 0; i < S.plants.length; i++) {
          var d = Math.abs(S.plants[i].x - tapX);
          if (d < best) { best = d; idx = i; }
        }
      }
      S.plants.splice(idx, 1);
      sfx({ wave: "triangle", from: 260, to: 120, ms: 120, attack: 4, decay: 110, vol: 0.16 });
      say(T.removed);
      save();
      return;
    }
    if (id === "pDone") exitArrange(false);
  }
  function doKey(id) {
    if (arrange) { doArrangeKey(id, null); return; }
    if (id === "feed") { click(); feed(0.3 + DF.rnd() * 0.4); }
    else if (id === "change") { click(); changeWater(); }
    else if (id === "wipe") { click(); wipe(); }
    else if (id === "arrange") enterArrange();
    else if (id === "add") openAdd();
  }
  function diary() {
    if (!PAD.notes || !S) return;
    PAD.notes.append(T.diaryTitle, DF.diaryLine(S)).then(function (r) {
      sfx(r === "saved" ? "ok" : "err");
      say(r === "saved" ? T.noteSaved : T.noteNo);
    }, function () { sfx("err"); });
  }

  /* ---------- live motion ---------- */
  function stepFish(dt, L) {
    var q = DF.quality(S), speed = 0.35 + q * 0.65;
    for (var i = 0; i < S.fish.length; i++) {
      var f = S.fish[i], sp = DF.species(f.kind);
      var targetX = null, targetY = null, best = 999;
      /* f.x is the tail root, so the head and tail need different room at each pane */
      var grow = DF.fishStage(f) === 1 ? 0.78 : (DF.fishStage(f) === 2 ? 0.90 : 1.0);
      var bl = (sp.id === "lantern" ? 14 : sp.id === "veil" ? 13 : 16) * grow;
      var tl = (sp.id === "veil" ? 11 : 6) * grow;
      var head = (bl + 2) / L.ww, tail = (tl + 2) / L.ww;
      var leftPad = f.dir > 0 ? tail : head;
      var rightPad = f.dir > 0 ? head : tail;
      /* a hungry fish spots any pellet in the tank and dashes at it, mouth first */
      if (f.fed < 0.92) for (var p = 0; p < S.pellets.length; p++) {
        var pe = S.pellets[p], dx = pe.x - f.x, dy = pe.y - f.y, d = dx * dx + dy * dy;
        if (d < best) { best = d; targetX = pe.x; targetY = pe.y; }
      }
      var chasing = targetX !== null;
      if (chasing) {
        var mouthDir = targetX >= f.x ? 1 : -1;
        f.dir = mouthDir;
        leftPad = mouthDir > 0 ? tail : head;
        rightPad = mouthDir > 0 ? head : tail;
        f.turn = 0;
        /* aim the tail root so the mouth, not the belly, meets the pellet */
        var aimX = DF.clamp(targetX - mouthDir * (bl + 1) / L.ww, leftPad, 1 - rightPad);
        var aimY = DF.clamp(targetY - 1 / L.wh, 0.16, 0.86);
        var ddx = aimX - f.x, ddy = aimY - f.y, dd = Math.sqrt(ddx * ddx + ddy * ddy) + 0.001;
        var surge = sp.speed / 100 * 2.4;
        f.vx += ((ddx / dd) * surge - f.vx) * Math.min(1, dt * 6.5);
        f.vy += ((ddy / dd) * surge - f.vy) * Math.min(1, dt * 6.5);
      } else {
        f.turn -= dt;
        if (f.turn <= 0) {
          f.turn = 1.4 + DF.rnd() * 3.6;
          f.vx = (f.vx < 0 ? 1 : -1) * sp.speed / 100 * (0.4 + DF.rnd() * 0.8);
          if (DF.rnd() < 0.35) f.dir = f.vx < 0 ? -1 : 1;
        }
        var mid = (sp.depth[0] + sp.depth[1]) / 2;
        f.vy += ((mid - f.y) * 0.10 - f.vy) * Math.min(1, dt * 1.4);
        f.vy += (DF.rnd() - 0.5) * 0.012;
      }
      /* ease away from the glass before a fin can touch it; shy fish bolt from a tap */
      if (f.x < leftPad + 0.06) f.vx += (0.07 - f.vx) * Math.min(1, dt * 4);
      if (f.x > 1 - rightPad - 0.06) f.vx += (-0.07 - f.vx) * Math.min(1, dt * 4);
      /* a feeding fish leaves its usual depth band and goes after the pellet */
      var yMin = chasing ? 0.14 : sp.depth[0], yMax = chasing ? 0.86 : sp.depth[1];
      if (f.y < yMin + 0.04) f.vy += (0.05 - f.vy) * Math.min(1, dt * 4);
      if (f.y > yMax - 0.04) f.vy += (-0.05 - f.vy) * Math.min(1, dt * 4);
      if (f.bolt > 0) { f.bolt -= dt; f.vx *= 1.02; }
      var vmax = sp.speed / 100 * speed * (chasing ? 2.4 : 1) * (f.fed < 0.25 && !chasing ? 0.6 : 1) * (f.bolt > 0 ? 2.2 : 1);
      f.vx = DF.clamp(f.vx, -vmax, vmax);
      f.vy = DF.clamp(f.vy, -vmax * 0.6, vmax * 0.6);
      f.x = DF.clamp(f.x + f.vx * dt, leftPad, 1 - rightPad);
      f.y = DF.clamp(f.y + f.vy * dt, yMin, yMax);
      if (Math.abs(f.vx) > 0.005 && !chasing) f.dir = f.vx < 0 ? -1 : 1;
      /* eat when the mouth, not the tail root, meets the pellet */
      var mx = f.x + (f.dir > 0 ? 1 : -1) * (bl + 1) / L.ww, my = f.y + 1 / L.wh;
      for (var q2 = S.pellets.length - 1; q2 >= 0; q2--) {
        var e = S.pellets[q2], ex = e.x - mx, ey = (e.y - my) * 1.6;
        if (ex * ex + ey * ey < 0.0022) {
          S.pellets.splice(q2, 1);
          f.fed = Math.min(1, f.fed + 0.26);
          S.water = Math.max(5, S.water - 0.2);
          if (Date.now() - lastEat > 450) {
            lastEat = Date.now();
            sfx({ wave: "triangle", from: 620, to: 480, ms: 55, attack: 3, decay: 50, vol: 0.11 });
          }
        }
      }
    }
    for (var pp = S.pellets.length - 1; pp >= 0; pp--) {
      var pel = S.pellets[pp];
      pel.y += pel.vy * dt;
      pel.x = DF.clamp(pel.x + Math.sin(nowSec() * 2 + pp) * 0.002, 0.04, 0.96);
      if (pel.y > 0.95) { S.pellets.splice(pp, 1); S.water = Math.max(5, S.water - 0.3); }
    }
    if (S.anim && nowSec() - S.anim.start > S.anim.dur) S.anim = null;
  }

  function fitTank() {
    var w = stage.clientWidth || 331, h = stage.clientHeight || 359;
    var k = Math.max(1, Math.min(4, w / 160));
    var H = Math.max(120, Math.ceil(h / k));
    if (k === lastK && H === lastH) return { W: 160, H: H, k: k };
    lastK = k; lastH = H;
    canvas.width = 160;
    canvas.height = H;
    canvas.style.width = (160 * k) + "px";
    canvas.style.height = (H * k) + "px";
    img = ctx.createImageData(160, H);
    u32 = new Uint32Array(img.data.buffer);
    return { W: 160, H: H, k: k };
  }

  function loop(ts) {
    var dt = Math.min(0.1, Math.max(0, (ts - lastMs) / 1000));
    lastMs = ts;
    var now = Date.now();
    if (S && !broken) {
      if (now - lastSim > 900) {
        var report = DF.simulate(S, now);
        lastSim = now;
        if (report) { awayReport = report; if (screen === "tank") { openAway(); awayReport = null; } }
        if (now - lastSave > 60000) save();
      }
    }
    if (screen === "tank" && S) {
      var fit = fitTank();
      stepFish(dt, DF.art.layout(fit.W, fit.H, arrange));
      var fr = DF.art.frame(S, fit.W, fit.H, nowSec(), arrange);
      var px = fr.px;
      var b = panel ? panelBox(fr.L) : null;
      if (panel) {
        DF.art.sheet(px, fit.W, fit.H, fr.L, b,
          panel.kind === "add" ? T.chooseFish : (panel.kind === "help" ? T.menuHelp : T.day + " " + S.days),
          panel.rows);
        if (panel.kind === "add") for (var ri = 0; ri < panel.rows.length; ri++) {
          if (panel.rows[ri].kind) DF.art.miniFish(px, fit.W, fit.H, panel.rows[ri].kind, b.x + b.w - 22, b.y + 25 + ri * 18 + 7);
        }
      }
      /* one live line at the foot of the desk: transient tip, or the armed plant while arranging */
      var line = (tip && nowSec() < tipUntil) ? tip : (arrange && !panel ? DF.fmt(T.plantPick, { name: T[plantKind] }) : "");
      if (line) {
        DF.art.rect(px, fit.W, fit.H, 2, fit.H - 15, fit.W - 4, 14, DF.INK);
        DF.art.text(px, fit.W, fit.H, line, 5, fit.H - 14, DF.PAPER, 1);
      }
      for (var i = 0; i < px.length; i++) u32[i] = DF.RGB32[px[i]];
      ctx.putImageData(img, 0, 0);
    }
    requestAnimationFrame(loop);
  }

  /* ---------- input: touch on the canvas, keys through PAD ---------- */
  function stagePoint(ev) {
    var r = canvas.getBoundingClientRect();
    var L = DF.art.layout(160, canvas.height || 180, arrange);
    return {
      x: (ev.clientX - r.left) / (r.width / 160),
      y: (ev.clientY - r.top) / (r.height / (canvas.height || 180)),
      L: L
    };
  }
  var downAt = null;
  canvas.addEventListener("pointerdown", function (ev) {
    if (screen !== "tank" || !S) return;
    var p = stagePoint(ev);
    downAt = p;
    DF.art.pressed = null;
    if (!panel && !arrange) {
      for (var i = 0; i < p.L.keys.length; i++) {
        var k = p.L.keys[i];
        if (p.x >= k.x && p.x < k.x + k.w && p.y >= k.y && p.y < k.y + k.h) { DF.art.pressed = k.id; break; }
      }
    }
  });
  canvas.addEventListener("pointerup", function (ev) {
    if (screen !== "tank" || !S) return;
    var p = stagePoint(ev), down = downAt;
    downAt = null; DF.art.pressed = null;
    if (!down || Math.abs(p.x - down.x) > 6 || Math.abs(p.y - down.y) > 6) return;
    if (panel) { panelPick(panelAt(p.L, p.x, p.y)); return; }
    for (var i = 0; i < p.L.keys.length; i++) {
      var k = p.L.keys[i];
      if (p.x >= k.x && p.x < k.x + k.w && p.y >= k.y && p.y < k.y + k.h) {
        if (arrange) doArrangeKey(k.id, null);
        else doKey(k.id);
        return;
      }
    }
    if (arrange) {
      if (p.x >= p.L.wx && p.x < p.L.wx + p.L.ww && p.y >= p.L.wy && p.y <= p.L.wy + p.L.wh + 4) {
        placePlant(plantKind, DF.clamp((p.x - p.L.wx) / p.L.ww, 0.07, 0.93));
      }
      return;
    }
    var l = p.L.lamp;
    if (p.x >= l.x && p.x < l.x + l.w && p.y >= l.y && p.y < l.y + l.h) { cycleLamp(); return; }
    if (p.x >= p.L.wx && p.x < p.L.wx + p.L.ww && p.y >= p.L.wy && p.y < p.L.wy + p.L.wh) {
      var fx = (p.x - p.L.wx) / p.L.ww, fy = (p.y - p.L.wy) / p.L.wh;
      /* a tap near a shy fish sends it off */
      for (var j = 0; j < S.fish.length; j++) {
        var f = S.fish[j], sp = DF.species(f.kind);
        if (Math.abs(f.x - fx) < 0.14 && Math.abs(f.y - fy) < 0.18 && DF.rnd() < sp.shy) {
          f.bolt = 1.1; f.vx = (f.x < fx ? -1 : 1) * sp.speed / 80;
        }
      }
      feed(fx);
    }
  });
  canvas.addEventListener("pointercancel", function () { downAt = null; DF.art.pressed = null; });

  function keyPress(b) {
    if (screen === "title") { if (menu) menu.press(b); return; }
    if (panel) {
      if (b === "up") { panel.sel = (panel.sel + panel.rows.length - 1) % panel.rows.length; sfx("move"); }
      else if (b === "down") { panel.sel = (panel.sel + 1) % panel.rows.length; sfx("move"); }
      else if (b === "a" || b === "start") panelPick(panel.sel);
      else if (b === "b") { panel = null; click(); }
      return;
    }
    var keys = arrange ? ARRANGE_KEYS : MAIN_KEYS;
    if (b === "left") { cursor = (cursor + keys.length - 1) % keys.length; sfx("move"); }
    else if (b === "right") { cursor = (cursor + 1) % keys.length; sfx("move"); }
    else if (b === "a" || b === "start") {
      if (b === "start") cycleLamp();
      else if (arrange) doArrangeKey(keys[cursor], "key");
      else doKey(keys[cursor]);
    } else if (b === "b") {
      if (arrange) exitArrange(false);
      else onBack();
    }
  }
  if (typeof PAD.on === "function") {
    PAD.on("press", keyPress);
    PAD.on("help", function () {
      if (screen === "tank") openHelp();
      else if (menu) menu.set({ index: 1 });
    });
    if (typeof PAD.on === "function" && typeof PAD.menu === "function") {
      PAD.on("menu", function (m) {
        if (!S) return;
        if (m.id === "sound") { soundOn = !!m.on; syncAudio(); refreshMenu(); }
        else if (m.id === "lamp") cycleLamp();
        else if (m.id === "diary") diary();
        else if (m.id === "help") { if (screen !== "tank") enterTank(); openHelp(); }
      });
    }
  }

  /* ---------- boot ---------- */
  if (typeof PAD.setSchema === "function") PAD.setSchema(1);
  function boot() {
    var load = PAD.load("save");
    Promise.resolve(load).then(function (raw) {
      var r = DF.read(raw, Date.now());
      if (!r.state) { broken = true; S = DF.fresh(Date.now()); }
      else {
        S = r.state;
        awayReport = DF.simulate(S, Date.now());
        if (S.days > 1 && !S.log.some(function (l) { return l.indexOf("第 " + S.days + " 天") === 0; })) {
          DF.pushLog(S, T.aDay);
        }
      }
      enterTitle();
    }, function () {
      broken = true;
      S = DF.fresh(Date.now());
      enterTitle();
    });
  }
  boot();
  requestAnimationFrame(loop);
})();
