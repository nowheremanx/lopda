/* Lost Deck: the game. Title, deck list, briefing, play, pause map, results, the end.
   The view is the raycaster's tone buffer copied onto lo-game's 160 x 160 screen, with the HUD below it.
   MIT License. */
(function () {
  "use strict";
  var LD = window.LD, R = LD.R;
  /* the 160 x 160 screen is the whole game; on a phone lo-game's fill canvas grows around it (sdk/UI.md 13)
     and paintBands fills the extra stage with the station, never paper */
  var game = LoGame.create({ width: 160, height: 160, lang: "zh", fill: true, bands: paintBands });
  var T = game.t, g = game.g;
  var W = 160, VH = R.VH;

  /* ---------------- the bands around the world ----------------
     Levels, maps, hit tests and the HUD keep the 160 x 160 screen. The rows around it are the station itself:
     a panelled ceiling above, the same deck's plated floor below, and riveted hull at the sides when Safari's
     bars leave a short stage. Both bands use RIB / RIVET / SEAM, so they read as one corridor. */
  var RIB = 36, RIB_X = 14, RIVET = 18, SEAM = 7;

  /* the ceiling: plating, ribs, rivets and recessed strip lights, lit along the lip that frames the world */
  function paintCeiling(s, w, sky) {
    if (!(sky > 0)) return;
    s.rect(0, 0, w, sky, 0);
    var x, y, lx;
    /* seams count up from the lip, mirroring the floor's rows below */
    for (y = sky - 5; y >= 1; y -= SEAM) s.dither(0, y, w, 1, 1, 1);
    /* ribs at the floor's columns */
    for (x = RIB_X; x < w; x += RIB) s.rect(x, 0, 1, Math.max(0, sky - 2), 1);
    /* rivets on the plate rows */
    for (x = 5; x < w; x += RIVET) {
      s.rect(x, 2, 2, 2, 1); s.pixel(x + 1, 2, 2);
      if (sky >= 12) { s.rect(x, sky - 5, 2, 2, 1); s.pixel(x + 1, sky - 5, 2); }
    }
    /* strip lights: a slim row in a shallow band, recessed tubes in a deep one */
    if (sky >= 6) {
      var slim = sky < 16, ly = slim ? 1 : Math.round(sky * 0.3), lw = slim ? 8 : 16, step = slim ? 32 : 48;
      for (x = slim ? 12 : 26; x + lw < w; x += step) {
        if (slim) { s.rect(x, ly, lw, 1, 2); s.pixel(x + 3, ly, 3); continue; }
        s.rect(x, ly, lw, 3, 1);
        s.rect(x + 1, ly + 1, lw - 2, 1, 2);
        for (lx = x + 3; lx < x + lw - 2; lx += 5) s.pixel(lx, ly + 1, 3);
      }
    }
    if (sky > 2) s.rect(0, sky - 2, w, 1, 1);
    s.rect(0, sky - 1, w, 1, 2);          /* the lit lip, like the floor's edge below */
  }

  /* the floor below the screen: plating, seams, rivets, ribs */
  function paintFloor(s, w, ground, floor) {
    if (!(floor > 0)) return;
    var h = s.height, x, y;
    s.rect(0, ground, w, floor, 0);
    s.rect(0, ground, w, 1, 2);
    for (y = ground + 5; y < h; y += SEAM) s.dither(0, y, w, 1, 1, 1);
    for (x = 5; x < w; x += RIVET) { s.rect(x, ground + 2, 2, 2, 1); s.pixel(x + 1, ground + 2, 2); }
    if (floor > 12) for (x = RIB_X; x < w; x += RIB) s.rect(x, ground + 10, 1, floor - 11, 1);
  }

  /* a side band on a stage too short for the world's width: hull plates, not paper */
  function paintHull(s, x0, w, h, left) {
    var x, y, edge = left ? x0 + w - 1 : x0;
    s.rect(x0, 0, w, h, 0);
    s.rect(edge, 0, 1, h, 1);
    for (y = 3; y < h; y += SEAM) s.dither(left ? x0 : x0 + 1, y, Math.max(0, w - 2), 1, 1, 1);
    if (w >= 5) for (y = 5; y < h; y += RIVET) {
      x = left ? x0 + w - 4 : x0 + 2;
      s.rect(x, y, 2, 2, 1); s.pixel(x + 1, y, 2);
    }
    if (w > 3) s.dither(left ? x0 : x0 + w - 1, 0, 1, h, 1, 1);
  }

  function paintBands(s, i) {
    var w = i.w, h = i.h, ground = i.y + i.worldH;
    s.clear(0);
    paintCeiling(s, w, i.y);
    paintFloor(s, w, ground, h - ground);
    if (i.x > 0) paintHull(s, 0, i.x, h, true);
    if (i.x + i.worldW < w) paintHull(s, i.x + i.worldW, w - i.x - i.worldW, h, false);
  }
  document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
  function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }

  /* ---------------- the save ----------------
     {v: 1, unlocked: n, best: {"<deck>": {time, kills, foes, secrets, total, marks: [time, kills, secrets]}}, tips: {}}
     A save from a newer version is never written over; a save that cannot be read is left alone too. */
  var SAVE_V = 1;
  var save = { v: SAVE_V, unlocked: 1, best: {}, tips: {} }, saveOk = false, saveMsg = null;
  function loadSave() {
    return game.load("save").then(function (v) {
      if (v == null) { saveOk = true; return; }
      if (typeof v !== "object" || typeof v.v !== "number") { saveMsg = t("存档格式不对，不保存", "Bad save: not saving"); return; }
      if (v.v > SAVE_V) { saveMsg = t("新版本存档，这次不保存", "Newer save: not saving"); return; }
      save.unlocked = Math.max(1, Math.min(LD.DECKS.length + 1, v.unlocked | 0));
      save.best = {};
      /* keep each record in the shape this version draws; the stored copy is only rewritten after a deck is cleared */
      if (v.best && typeof v.best === "object") Object.keys(v.best).forEach(function (k) {
        var b = v.best[k];
        if (!b || typeof b !== "object" || typeof b.time !== "number") return;
        var m = Array.isArray(b.marks) ? b.marks : [];
        save.best[k] = { time: b.time, kills: +b.kills || 0, foes: +b.foes || 0, secrets: +b.secrets || 0, total: +b.total || 0, marks: [!!m[0], !!m[1], !!m[2]] };
        for (var x in b) if (!(x in save.best[k])) save.best[k][x] = b[x];
      });
      save.tips = v.tips && typeof v.tips === "object" ? v.tips : {};
      saveOk = true;
    }, function () { saveMsg = t("存档读不出，这次不保存", "Load failed: not saving"); });
  }
  function writeSave() {
    if (!saveOk) return;
    game.save("save", { v: SAVE_V, unlocked: save.unlocked, best: save.best, tips: save.tips });
    try { if (typeof PAD !== "undefined" && PAD.setSchema) PAD.setSchema(SAVE_V); } catch (e) {}
  }

  /* ---------------- sounds: soft on purpose, they repeat a lot ---------------- */
  var SFX = {
    rivet: { wave: "noise", from: 2200, to: 400, ms: 90, attack: 1, vol: 0.45 },
    scatter: { wave: "noise", from: 900, to: 90, ms: 230, attack: 1, vol: 0.7 },
    swing: { wave: "triangle", from: 320, to: 140, ms: 90, vol: 0.4 },
    clang: { wave: "square", duty: 1, from: 760, to: 700, ms: 70, vol: 0.3 },
    hit: { wave: "triangle", from: 520, to: 180, ms: 70, vol: 0.5 },
    kill: { wave: "noise", from: 700, to: 60, ms: 280, vol: 0.6 },
    door: { wave: "noise", from: 180, to: 420, ms: 380, attack: 40, vol: 0.3 },
    hurt: { wave: "square", duty: 2, from: 220, to: 80, ms: 170, vol: 0.45 },
    card: { wave: "triangle", from: 660, to: 1320, ms: 180, vol: 0.55 },
    zap: { wave: "triangle", from: 1300, to: 380, ms: 130, vol: 0.32 },
    boom: { wave: "noise", from: 420, to: 30, ms: 650, attack: 2, vol: 0.85 },
    puff: { wave: "noise", from: 260, to: 90, ms: 420, attack: 20, vol: 0.45 },
    wake: { wave: "triangle", from: 180, to: 360, ms: 220, vol: 0.28, vibrato: { depth: 1, rate: 14 } },
    ping: { wave: "triangle", from: 1600, to: 1500, ms: 70, vol: 0.28 },
    lift: { wave: "triangle", from: 200, to: 600, ms: 900, attack: 80, vol: 0.5, vibrato: { depth: 0.4, rate: 5 } },
    shot0: null
  };
  delete SFX.shot0;
  /* the runtime plays at most 20 a second: keep under that with room to spare, the same sound never twice in 60 ms */
  var lastSfx = {}, recent = [];
  function sfx(name) {
    var now = game.time;
    if (lastSfx[name] != null && now - lastSfx[name] < 0.06) return;
    while (recent.length && now - recent[0] > 1) recent.shift();
    if (recent.length >= 15) return;
    recent.push(now);
    lastSfx[name] = now;
    game.sfx(SFX[name] || name);
  }

  /* ---------------- copying the tone buffer onto the screen ---------------- */
  function blit(fb, y0, h) {
    for (var y = 0; y < h; y++) {
      var row = y * W, x = 0;
      while (x < W) {
        var c = fb[row + x], s = x;
        while (x < W && fb[row + x] === c) x++;
        g.rect(s, y0 + y, x - s, 1, c);
      }
    }
  }
  /* a grid sprite into the tone buffer at a whole-number scale */
  function stampFb(fb, s, x0, y0, k, tone) {
    for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) {
      var v = s.px[y * s.w + x]; if (v === 255) continue;
      if (tone != null) v = tone;
      for (var yy = 0; yy < k; yy++) {
        var py = y0 + y * k + yy; if (py < 0 || py >= VH) continue;
        for (var xx = 0; xx < k; xx++) { var px = x0 + x * k + xx; if (px >= 0 && px < W) fb[py * W + px] = v; }
      }
    }
  }

  /* big text: draw it once with the pixel font, read the pixels back, keep them as a bitmap */
  var bigCache = {};
  function bigCacheFor(str) {
    var b = bigCache[str];
    if (!b) {
      var w = Math.ceil(g.measure(str)), h = 14;
      g.rect(0, 0, w + 2, h, 3);
      g.text(str, 0, 0, { color: 0 });
      var px = [];
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (g.get(xx, yy) === 0) px.push(xx, yy);
      b = bigCache[str] = { w: w, px: px };
      g.rect(0, 0, w + 2, h, 3);
    }
    return b;
  }
  function bigText(str, cx, y, k, tone) {
    var b = bigCacheFor(str);
    var x0 = Math.round(cx - b.w * k / 2);
    for (var i = 0; i < b.px.length; i += 2) g.rect(x0 + b.px[i] * k, y + b.px[i + 1] * k, k, k, tone);
  }

  /* the menus share one song: moving between them must not start it again */
  var curSong = null;
  function music(song, o) { if (curSong === song) return; curSong = song; game.music(song, o); }
  function musicStop() { curSong = null; game.musicStop(); }

  var ICON = {};
  Object.keys(LD.ICON).forEach(function (k) { ICON[k] = LoGame.sprite(LD.ICON[k]); });

  /* ---------------- stars, for the title and the lift ---------------- */
  var stars = [];
  for (var si = 0; si < 60; si++) stars.push({ x: Math.random() * 160, y: Math.random() * 160, z: 0.3 + Math.random() * 0.7 });
  function drawStars(dt, speed) {
    g.clear(0);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.y += dt * speed * s.z * 30; if (s.y > 160) { s.y -= 160; s.x = Math.random() * 160; }
      g.pixel(s.x, s.y, s.z > 0.75 ? 3 : s.z > 0.5 ? 2 : 1);
    }
  }
  /* a tap that starts in the world, not in the bands lo-game's fill layout puts around it; the sticky edges would
     otherwise turn a side-band tap into a tap on x 0 / y 0 (lo-game 1.5.0 game.stage) */
  function worldTap() {
    var p = game.pointer, st = game.stage;
    return p.pressed && p.stageX >= st.x && p.stageX < st.x + game.width &&
      p.stageY >= st.y && p.stageY < st.y + game.height;
  }
  /* a tap on a menu row is that row chosen and A pressed (sdk/UI.md section 5); -1 when the tap misses every row */
  function tapRow(y0, step, h, n, x0, x1) {
    var pt = game.pointer;
    if (!worldTap() || pt.x < x0 || pt.x >= x1) return -1;
    var i = Math.floor((pt.y - y0) / step);
    return i >= 0 && i < n && pt.y - y0 - i * step < h ? i : -1;
  }
  function tapped() { return worldTap(); }
  function hint(str, y) { g.text(str, 80, y, { color: 3, align: "center" }); }
  function clock(sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function dname(d) { return T(d.name); }

  /* ---------------- title: the station stays animated behind lo-title's menu ---------------- */
  var titleCanvas = null, titleMenu = null, titleActs = [];
  function titleItems() {
    var n = Math.min(save.unlocked, LD.DECKS.length);
    var items = [{ id: "go", label: save.unlocked > 1 ? t("继续", "Go on") : t("出发", "Start") }];
    if (save.unlocked > 1) items[0].status = t("第{n}层", "deck {n}", { n: n });
    items.push({ id: "decks", label: t("选层", "Decks") });
    items.push({ id: "help", label: t("操作", "Controls") });
    titleActs = items.map(function (item) { return item.id; });
    return items;
  }
  function titleUnmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    titleActs = [];
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  function titleMount() {
    if (titleMenu || typeof LoTitle === "undefined") return;
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    document.body.appendChild(titleCanvas);
    var items = titleItems(), px = new Uint8Array(160 * 160);
    titleMenu = LoTitle.mount(titleCanvas, {
      art: {
        w: 160, h: 160, px: px,
        paint: function (tones) {
          for (var y = 0; y < 160; y++) for (var x = 0; x < 160; x++) tones[y * 160 + x] = 3 - g.get(x, y);
        }
      },
      title: { text: t("失联站", "LOST DECK") },
      items: items,
      index: 0,
      note: saveMsg || undefined,
      hint: t("选 · A 确定", "A picks"),
      onMove: function () { sfx("tick"); },
      onPick: function (i) {
        sfx("ok");
        var act = titleActs[i];
        if (act === "go") startDeck(Math.min(save.unlocked, LD.DECKS.length) - 1);
        else if (act === "decks") game.go("decks");
        else if (act === "help") game.go("help");
      }
    });
  }
  /* ◂ and HOME (runtime 1.9.0, SPEC.md 6.10, UI.md 8.1). leave(fn, guarded) is called by every scene's enter:
     fn is what the runtime's ◂ does on that screen (null on the title, where ◂ closes the app), and guarded holds
     HOME while a deck is played or paused, since a deck is only saved when it is cleared. ◂ during a deck opens the
     pause menu, and ◂ there goes to the title: two presses are meant. Older runtimes have no PAD.guard: nothing here. */
  var backFn = null, guardOn = false;
  function onBack() { if (backFn) backFn(); }
  function leave(fn, guarded) {
    if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
    if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
    backFn = fn || null;
    guarded = !!guarded;
    if (guarded !== guardOn) { guardOn = guarded; PAD.guard(guarded ? t("这一层要从头再打", "This deck would start over") : null); }
  }
  function toTitle() { sfx("tap"); game.go("title"); }
  function toPause() { if (pending || game.top() !== playScene) return; sfx("tap"); overlay(); game.push("pause"); }
  function playing() { leave(toPause, true); }
  var titleScene = game.scene("title", {
    enter: function () { leave(null); music(LD.MUSIC.title); game.ambience(null); titleUnmount(); titleMount(); },
    update: function () {
      if (!titleMenu) return;
      var keys = ["up", "down", "a", "start"];
      for (var i = 0; i < keys.length; i++) if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
    },
    draw: function (gg) {
      drawStars(1 / 60, 0.25);
      /* the station: a ring and a spine, drawn in dark */
      var cx = 80, cy = 62;
      for (var a = 0; a < 64; a++) { var ang = a / 64 * Math.PI * 2; gg.pixel(cx + Math.cos(ang) * 34, cy + Math.sin(ang) * 10, 1); gg.pixel(cx + Math.cos(ang) * 33, cy + Math.sin(ang) * 9.5, 1); }
      gg.rect(cx - 2, cy - 24, 4, 48, 1); gg.rect(cx - 8, cy - 4, 16, 8, 1); gg.rect(cx - 6, cy - 2, 12, 4, 2);
      if (Math.floor(game.time * 1.5) & 1) gg.pixel(cx, cy - 25, 3);
    },
    exit: titleUnmount
  });

  /* ---------------- controls ---------------- */
  game.scene("help", {
    enter: function () { leave(toTitle); },
    update: function () { if (game.pressed("b") || game.pressed("a") || game.pressed("start") || tapped()) { sfx("tap"); game.go("title"); } },
    draw: function () {
      g.clear(3);
      g.text(t("操作", "Controls"), 80, 6, { align: "center" });
      g.rect(8, 22, 144, 1, 0);
      var rows = [
        [t("上 下", "UP DOWN"), t("前进 后退", "walk")],
        [t("左 右", "LEFT RIGHT"), t("转身", "turn")],
        [t("A 按住", "A hold"), t("开火", "fire")],
        [t("B", "B"), t("按开关 读终端", "use, read")],
        [t("B+左右", "B+L/R"), t("横移", "sidestep")],
        [t("SELECT", "SELECT"), t("换武器", "weapon")],
        [t("START", "START"), t("暂停 地图", "pause, map")],
        [t("拖动/点画面", "drag/tap view"), t("转身/开火", "turn/fire")]
      ];
      for (var i = 0; i < rows.length; i++) {
        g.text(rows[i][0], 10, 26 + i * 13);
        g.text(rows[i][1], 150, 26 + i * 13, { align: "right", color: 0 });
      }
      g.text(t("走向门就会开。", "Doors open as you walk in."), 80, 132, { align: "center", color: 0 });
      g.text(t("B 返回", "B back"), 80, 146, { align: "center", color: 0 });
    }
  });

  /* ---------------- deck list ---------------- */
  var deckSel = 0;
  game.scene("decks", {
    enter: function () { leave(toTitle); deckSel = Math.min(save.unlocked, LD.DECKS.length) - 1; music(LD.MUSIC.title); game.ambience(null); },
    update: function () {
      var d = game.dir(), n = LD.DECKS.length;
      if (d.y) { deckSel = (deckSel + d.y + n) % n; sfx("tick"); }
      if (game.pressed("b")) { sfx("tap"); game.go("title"); return; }
      var top = Math.max(0, Math.min(deckSel - 3, n - 7)), hit = tapRow(21, 17, 16, Math.min(7, n - top), 0, 160);
      if (hit >= 0) deckSel = top + hit;
      if (game.pressed("a") || game.pressed("start") || hit >= 0) {
        if (deckSel < save.unlocked) { sfx("ok"); startDeck(deckSel); } else sfx("err");
      }
    },
    draw: function () {
      g.clear(3);
      g.text(t("选层", "Decks"), 6, 4);
      var got = 0;
      Object.keys(save.best).forEach(function (k) { var b = save.best[k]; if (b && b.marks) b.marks.forEach(function (m) { if (m) got++; }); });
      g.text(t("标记 {a}/{b}", "Marks {a}/{b}", { a: got, b: LD.DECKS.length * 3 }), 154, 4, { align: "right", color: 0 });
      g.rect(0, 19, 160, 1, 0);
      var top = Math.max(0, Math.min(deckSel - 3, LD.DECKS.length - 7));
      for (var i = top; i < Math.min(LD.DECKS.length, top + 7); i++) {
        var D = LD.DECKS[i], y = 22 + (i - top) * 17, sel = i === deckSel, open = i < save.unlocked, b = save.best[D.id];
        if (sel) g.rect(0, y - 1, 160, 16, 0);
        var c = sel ? 3 : open ? 0 : 1;
        g.text((i + 1) + " " + (open ? dname(D) : "------"), 6, y + 1, { color: c });
        if (b) {
          for (var m = 0; m < 3; m++) {
            var mx = 122 + m * 10;
            if (b.marks[m]) g.rect(mx, y + 3, 7, 7, c); else g.frame(mx, y + 3, 7, 7, c);
          }
        } else if (open) g.text(t("新", "new"), 154, y + 1, { color: c, align: "right" });
      }
      var D2 = LD.DECKS[deckSel], b2 = save.best[D2.id];
      g.rect(0, 141, 160, 1, 0);
      var line = deckSel >= save.unlocked ? t("先通过上一层", "Clear deck {n} first", { n: deckSel }) :
        b2 ? t("最快 {a}  标准 {b}", "Best {a}  par {b}", { a: clock(b2.time), b: clock(D2.par) }) : t("标准 {b}", "Par {b}", { b: clock(D2.par) });
      g.text(line, 80, 145, { align: "center", color: 0 });
    }
  });

  /* ---------------- briefing ---------------- */
  var deckIdx = 0;
  function startDeck(i) { deckIdx = i; game.go("brief", null, { to: 0 }); }
  game.scene("brief", {
    enter: function () { leave(toTitle); this.t = 0; musicStop(); game.ambience("wind", 0.25); },
    update: function (dt) {
      this.t += dt;
      if (game.pressed("b")) { sfx("tap"); game.go("decks"); return; }
      if (game.pressed("a") || game.pressed("start") || tapped()) {
        var D = LD.DECKS[deckIdx], full = T(D.brief).length;
        if (this.t * 30 < full) { this.t = 99; return; }
        sfx("ok"); game.go("play", null, { to: 0 });
      }
    },
    draw: function () {
      var D = LD.DECKS[deckIdx];
      g.clear(0);
      g.text(t("第{n}层", "DECK {n}", { n: deckIdx + 1 }), 8, 6, { color: 3 });
      g.text(dname(D), 8, 20, { color: 3 });
      /* the goal sits under the name, then the story types out below a rule */
      var y = 36 + g.text(t("目标：", "Goal: ") + T(D.goal), 8, 36, { color: 3, width: 144 });
      g.rect(8, y + 2, 144, 1, 1);
      var txt = T(D.brief), n = Math.min(txt.length, Math.floor(this.t * 30));
      g.text(txt.slice(0, n), 8, y + 7, { color: 3, width: 144 });
      if (n >= txt.length && (Math.floor(this.t * 2) & 1)) g.text(t("A 出发", "A go"), 152, 6, { color: 3, align: "right" });
      if (Math.floor(this.t * 3) & 1 && n < txt.length) g.rect(146, 10, 5, 2, 3);
    }
  });

  /* ---------------- play ---------------- */
  var world = null, toast = null, toastT = 0, bigMsg = null, bigT = 0, bHeld = 0, bMoved = false, pending = null, endT = 0;
  var bArmed = false, aLock = false;
  /* a dialog or menu is about to take the keys: forget the B press that opened it, hold A until it is released */
  function overlay() { bArmed = false; aLock = true; touch = null; }
  function say(msg, sec) { toast = msg; toastT = sec || 2.2; }
  function tip(id, msg) { if (save.tips[id]) return; save.tips[id] = 1; say(msg, 3.2); writeSave(); }
  var GUN_NAME = { wrench: { zh: "扳手", en: "Wrench" }, rivet: { zh: "铆钉枪", en: "Rivet gun" }, scatter: { zh: "散钉枪", en: "Scatter" } };
  var CARD_NAME = [null, { zh: "方块", en: "square" }, { zh: "圆形", en: "circle" }, { zh: "三角", en: "triangle" }];
  var FOE_TIP = {
    crawler: { zh: "爬行机：贴身咬，一钉倒。", en: "Crawler: bites. One rivet does it." },
    spore: { zh: "孢子：靠近会炸，远打。", en: "Spore: bursts near you. Shoot early." },
    sentry: { zh: "哨兵：不动，打光弹，可躲。", en: "Sentry: fixed. Sidestep its bolts." },
    guard: { zh: "警卫机：三连发，绕着打。", en: "Guard: bursts of three. Use cover." },
    node: { zh: "节点：全打掉，盾就没了。", en: "Nodes: break all four to drop the shield." }
  };
  var touch = null;   /* a finger on the view: {x0, last, t, moved} */
  var hooks = {
    door: function () { sfx("door"); },
    locked: function (k) {
      sfx("err");
      if (k === 4) say(t("闸门锁着。找开关，走过去就能拉。", "A shutter. Find its switch and walk into it."));
      else say(t("要{c}门卡。", "Needs the {c} card.", { c: T(CARD_NAME[k]) }));
    },
    flip: function () {
      sfx("lift"); game.shake(1, 0.3);
      var D = LD.DECKS[deckIdx];
      world.M.lit = true;
      if (D.dark) { say(t("电力恢复！灯亮了。", "Power is back! Lights on."), 2.6); game.ambience("wind", 0.18); }
      else say(t("开关拉下，闸门升起。", "Switch thrown: shutters up."), 2.6);
    },
    exit: function () { if (!pending) { pending = "exit"; endT = 0; world.safe = true; sfx("lift"); } },
    secret: function (n, m) { sfx("win"); say(t("暗格 {n}/{m}", "Secret {n}/{m}", { n: n, m: m }), 2.5); },
    terminal: function (i) {
      var D = LD.DECKS[deckIdx], log = D.logs && D.logs[i];
      sfx("tap");
      if (log) { overlay(); game.say(T(log), { name: t("终端", "TERMINAL") }); }
    },
    nothing: function () {},
    swap: function (gname) { sfx("tick"); say(T(GUN_NAME[gname]), 1); },
    empty: function (gname) { sfx("miss"); say(t("没钉了，换{g}", "Out of rivets: {g}", { g: T(GUN_NAME[gname]) }), 1.6); },
    shot: function (gname) { sfx(gname === "wrench" ? "swing" : gname); },
    clang: function () { sfx("clang"); },
    hit: function () { sfx("hit"); },
    kill: function (e) { sfx("kill"); },
    ping: function () { sfx("ping"); tip("shield", t("核心有盾，先打节点。", "Shielded. Break the nodes first.")); },
    boom: function (x, y, gas) { sfx(gas ? "puff" : "boom"); if (!gas) game.shake(2, 0.25); },
    hurt: function (d) { sfx("hurt"); if (d >= 12) game.shake(2, 0.2); },
    dead: function () { if (pending) return; pending = "dead"; endT = 0; musicStop(); },
    pickup: function (it) {
      if (it.kind === "card") { sfx("card"); say(t("拿到{c}门卡", "Got the {c} card", { c: T(CARD_NAME[it.n]) }), 2.4); }
      else if (it.kind === "gun") { sfx("card"); say(t("散钉枪！SELECT 换枪", "Scatter gun! SELECT swaps"), 3); }
      else if (it.kind === "ammo") { sfx("coin"); say(t("铆钉 +{n}", "Rivets +{n}", { n: it.n }), 1.2); }
      else { sfx("coin"); say(t("医疗 +{n}", "Med +{n}", { n: it.n }), 1.2); }
    },
    full: function (it) { if (it.kind === "med") say(t("生命已满", "Health full"), 1.2); else if (it.kind === "ammo") say(t("铆钉已满", "Rivets full"), 1.2); },
    wake: function (e) { sfx("wake"); if (FOE_TIP[e.type]) tip("foe-" + e.type, T(FOE_TIP[e.type])); },
    zap: function () { sfx("zap"); },
    spawn: function () { sfx("puff"); },
    coreDown: function () { pending = "core"; endT = 0; world.safe = true; musicStop(); }
  };

  var playScene = game.scene("play", {
    enter: function () {
      var D = LD.DECKS[deckIdx];
      world = new LD.World(D, hooks);
      playing();
      toast = null; toastT = 0; pending = null; endT = 0; bHeld = 0; bMoved = false; bArmed = false; aLock = true; touch = null;
      bigMsg = t("第{n}层 {name}", "DECK {n} {name}", { n: deckIdx + 1, name: dname(D) }); bigT = 2.2;
      music(D.boss ? LD.MUSIC.boss : LD.MUSIC.deck);
      game.ambience("wind", D.dark ? 0.35 : 0.18);
      if (deckIdx === 0) game.after(2.4, function () { tip("move", t("上下走，左右转，A开火。", "UP/DOWN walk, LEFT/RIGHT turn, A fires.")); });
      if (D.dark) game.after(2.4, function () { if (!world.M.lit) tip("dark", t("停电了，只有手电。找电闸。", "Power is out. Find the switch.")); });
    },
    update: function (dt) {
      if (!world) return;
      toastT -= dt; bigT -= dt;
      if (pending) { endT += dt; world.update(dt * (pending === "dead" ? 0.3 : 1), {}); return this.finish(); }
      if (game.pressed("start")) { sfx("tap"); overlay(); game.push("pause"); return; }
      /* B: a short press uses what is in front; held with LEFT or RIGHT it sidesteps */
      var input = { up: game.btn("up"), down: game.btn("down"), left: game.btn("left"), right: game.btn("right") };
      if (game.pressed("b")) { bHeld = 0; bMoved = false; bArmed = true; }
      if (game.btn("b")) { bHeld += dt; if (input.left || input.right) bMoved = true; input.strafe = true; }
      /* however long B was held, letting it go without having sidestepped uses what is in front */
      if (game.released("b") && bArmed && !bMoved) input.use = true;
      if (!game.btn("b")) bArmed = false;
      /* after a dialog or the pause menu, A fires only once it has been let go */
      if (aLock && !game.btn("a") && !game.pointer.down) aLock = false;
      var pt = game.pointer, touchFire = false;
      if (worldTap() && pt.y < VH) touch = { x0: pt.x, last: pt.x, t: 0, moved: false };
      if (touch) {
        if (pt.down) {
          touch.t += dt;
          if (Math.abs(pt.x - touch.x0) > 4) touch.moved = true;
          if (touch.moved) input.turnBy = (pt.x - touch.last) * 0.012;   /* the width of the view is about a right angle */
          touch.last = pt.x;
          if (!touch.moved && touch.t > 0.25) touchFire = true;
        } else {
          if (!touch.moved && touch.t <= 0.25) touchFire = true;
          touch = null;
        }
      }
      input.fire = !aLock && (game.btn("a") || touchFire);
      input.swap = game.pressed("select");
      world.update(dt, input);
      var P = world.P;
      if (P.hp > 0 && P.hp <= 25) tip("low", t("生命低，找医疗包。", "Low health. Find a med kit."));
      if (deckIdx === 0 && world.time > 12) tip("use", t("B 读终端，推松动墙板。", "B reads terminals, pushes loose panels."));
    },
    finish: function () {
      if (pending === "exit" && endT > 1.0) { pending = null; finishDeck(); }
      else if (pending === "dead" && endT > 1.8) { pending = null; game.go("dead", null, { to: 0 }); }
      else if (pending === "core" && endT > 3.2) { pending = null; finishDeck(); }
      else if (pending === "core" && Math.random() < 0.08) { sfx("boom"); game.shake(3, 0.3); }
    },
    draw: function () {
      if (!world) return;
      var D = LD.DECKS[deckIdx], P = world.P;
      var bob = Math.sin(P.bob) * 1.5 * P.moving;
      var view = { x: P.x, y: P.y, a: P.a, bob: bob * 0.6, fog: D.fog || 0.42, dark: D.dark && !world.M.lit ? D.dark : 0, time: world.time, light: 0 };
      if (P.kick > 0.08 && P.gun !== "wrench") view.light = 0.6;
      R.render(world.M, view, world.sprites());
      var fb = R.fb;
      drawGun(fb, P, bob);
      if (P.gas > 0) gasOverlay(fb, P.gas);
      if (P.hurt > 0) hurtOverlay(fb, P);
      if (pending === "dead") fadeFb(fb, Math.min(1, endT / 1.5));
      if (pending === "exit") fadeFb(fb, Math.min(1, endT / 0.9));
      if (pending === "core") flashFb(fb, endT);
      blit(fb, 0, VH);
      drawHud(P);
      if (toastT > 0 && toast) {
        var lines = g.wrap(toast, 150), w = 0;
        for (var li = 0; li < lines.length; li++) w = Math.max(w, g.measure(lines[li]));
        w = Math.min(158, w + 8);
        g.rect(80 - w / 2, 2, w, lines.length * 13 + 3, 0);
        for (var lj = 0; lj < lines.length; lj++) g.text(lines[lj], 80, 3 + lj * 13, { color: 3, align: "center" });
      }
      if (bigT > 0 && bigMsg) {
        var w2 = Math.min(156, g.measure(bigMsg) + 10);
        g.rect(80 - w2 / 2, 96, w2, 18, 0); g.frame(80 - w2 / 2, 96, w2, 18, 2);
        g.text(bigMsg, 80, 99, { color: 3, align: "center" });
      }
    }
  });

  function drawGun(fb, P, bob) {
    var s = LD.GUN[P.gun], k = 2;
    var kick = P.kick > 0 ? (P.gun === "wrench" ? -10 * Math.sin(P.kick / 0.16 * Math.PI) : 4 * P.kick / 0.16) : 0;
    var x0 = 80 - s.w * k / 2 + Math.round(Math.cos(P.bob * 0.5) * 3 * P.moving) + (P.gun === "wrench" ? 18 : 10);
    var y0 = VH - s.h * k + 4 + Math.round(Math.abs(bob) * 2) + Math.round(kick);
    if (P.kick > 0.06 && P.gun !== "wrench") {
      /* muzzle flash */
      var fx = x0 + (P.gun === "scatter" ? 21 : 25), fy = y0 - 2, r = P.gun === "scatter" ? 10 : 6;
      for (var yy = -r; yy <= r; yy++) for (var xx = -r; xx <= r; xx++) {
        var d = xx * xx + yy * yy; if (d > r * r) continue;
        var py = fy + yy, px = fx + xx; if (py < 0 || py >= VH || px < 0 || px >= W) continue;
        fb[py * W + px] = d < r * r * 0.35 ? 3 : ((xx + yy) & 1) ? 3 : fb[py * W + px];
      }
    }
    stampFb(fb, s, x0, y0, k);
    /* a small sight in the middle: shots go exactly there */
    var cy = VH >> 1, ticks = [[-3, 0], [-2, 0], [2, 0], [3, 0], [0, -3], [0, -2], [0, 2], [0, 3]];
    for (var i = 0; i < ticks.length; i++) {
      var j = (cy + ticks[i][1]) * W + 80 + ticks[i][0];
      fb[j] = fb[j] < 2 ? 3 : 0;   /* light on dark walls, dark on light ones */
    }
  }
  function hurtOverlay(fb, P) {
    var k = P.hurt / 0.35, edge = Math.round(4 + 14 * k), side = P.hurtDir;
    var left = side < -0.4 ? 2 : 1, right = side > 0.4 ? 2 : 1;
    for (var y = 0; y < VH; y++) for (var x = 0; x < W; x++) {
      var e = Math.min(x * right, (W - 1 - x) * left, y * 2, (VH - 1 - y) * 2);
      if (e < edge * 1.6 && ((x + y) & 1)) fb[y * W + x] = 0;
    }
  }
  function gasOverlay(fb, gas) {
    var lvl = Math.min(1, gas / 1.4);
    for (var y = 0; y < VH; y++) for (var x = 0; x < W; x++) {
      if (R.BAYER[(y & 3) * 4 + (x & 3)] < lvl * 0.55) fb[y * W + x] = Math.max(0, Math.min(1, fb[y * W + x]));
    }
  }
  function fadeFb(fb, k) {
    for (var y = 0; y < VH; y++) for (var x = 0; x < W; x++) {
      var v = fb[y * W + x] - Math.floor(k * 3 + R.BAYER[(y & 3) * 4 + (x & 3)]);
      fb[y * W + x] = v < 0 ? 0 : v;
    }
  }
  function flashFb(fb, t2) {
    if (t2 > 2.2) fadeFb(fb, Math.min(1, (t2 - 2.2) / 1));
    else if ((Math.floor(t2 * 12) & 3) === 0) for (var i = 0; i < fb.length; i++) fb[i] = 3 - fb[i];
  }

  function drawHud(P) {
    g.rect(0, VH, W, 160 - VH, 3);
    g.rect(0, VH, W, 1, 0);
    var y1 = VH + 3;
    /* health: icon, number and a bar */
    g.sprite(ICON.hp, 3, y1 + 3);
    g.text(String(P.hp), 13, y1, { color: P.hp <= 25 && (Math.floor(game.time * 4) & 1) ? 1 : 0 });
    g.frame(3, y1 + 15, 44, 5, 0); g.rect(4, y1 + 16, Math.round(42 * P.hp / 100), 3, 0);
    /* rivets */
    g.sprite(ICON.rivet, 54, y1 + 3);
    g.text(P.gun === "wrench" && P.ammo === 0 ? "--" : String(P.ammo), 64, y1);
    g.text(T(GUN_NAME[P.gun]), 54, y1 + 14, { color: 0 });
    /* cards */
    for (var k = 1; k <= 3; k++) {
      var x = 116 + (k - 1) * 14;
      if (world.cards[k]) g.sprite(ICON["card" + k], x, y1 + 2); else g.sprite(ICON.empty, x, y1 + 2);
    }
    g.text(t("敌{a}/{b}", "{a}/{b}", { a: world.kills, b: world.foes }), 157, y1 + 14, { color: 0, align: "right" });
  }

  /* ---------------- pause and the map ---------------- */
  var pauseSel = 0;
  var pauseScene = game.scene("pause", {
    enter: function () { pauseSel = 0; leave(toTitle, true); },
    exit: playing,                         /* back on the deck: ◂ pauses again (a go() to another scene sets its own) */
    update: function () {
      var d = game.dir();
      if (d.y) { pauseSel = (pauseSel + d.y + 3) % 3; sfx("tick"); }
      if (game.pressed("b") || game.pressed("start")) { sfx("tap"); game.pop(); return; }
      var hit = tapRow(87, 13, 13, 3, 0, 96);
      if (hit >= 0) pauseSel = hit;
      if (game.pressed("a") || hit >= 0) {
        sfx("ok");
        if (pauseSel === 0) game.pop();
        else if (pauseSel === 1) { game.pop(); game.go("play", null, { to: 0 }); }
        else { game.pop(); game.go("decks"); }
      }
    },
    draw: function () {
      g.rect(0, 0, 160, VH, 0);
      drawMap(world, 4, 2, 152, 68);
      g.text(T(LD.DECKS[deckIdx].goal), 80, 72, { color: 3, align: "center" });
      var items = [t("继续", "Resume"), t("重来这一层", "Restart deck"), t("选层", "Decks")];
      for (var j = 0; j < 3; j++) {
        var yj = 87 + j * 13, s2 = j === pauseSel;
        if (s2) g.rect(0, yj, 96, 13, 3);
        g.text(items[j], 6, yj, { color: s2 ? 0 : 3 });
      }
      g.text(clock(world.time), 154, 88, { color: 3, align: "right" });
      g.text(t("暗格{a}/{b}", "Sec {a}/{b}", { a: world.secretsFound, b: world.secrets }), 154, 101, { color: 3, align: "right" });
      g.text(t("敌{a}/{b}", "Foe {a}/{b}", { a: world.kills, b: world.foes }), 154, 114, { color: 3, align: "right" });
    }
  });
  function drawMap(Wd, x0, y0, w, h) {
    var M = Wd.M, k = Math.max(2, Math.min(Math.floor(w / M.w), Math.floor(h / M.h), 7));
    var ox = x0 + Math.floor((w - M.w * k) / 2), oy = y0 + Math.floor((h - M.h * k) / 2);
    for (var y = 0; y < M.h; y++) for (var x = 0; x < M.w; x++) {
      var i = y * M.w + x; if (!M.seen[i]) continue;
      var c = M.cells[i], px = ox + x * k, py = oy + y * k;
      if (c === 0) g.rect(px, py, k, k, 1);
      else if (c === 14) { g.rect(px, py, k, k, Wd.cards[4] ? 1 : 2); if (!Wd.cards[4]) for (var s = 0; s < k; s += 2) g.rect(px, py + s, k, 1, 0); }   /* a shutter: stripes */
      else if (c >= 10 && c <= 13) { g.rect(px, py, k, k, 2); if (c > 10 && !Wd.cards[c - 10]) g.rect(px + 1, py + 1, k - 2, k - 2, 0); }
      else if (c === 8) g.rect(px, py, k, k, Wd.cards[4] ? 3 : ((Math.floor(game.time * 3) & 1) ? 3 : 0));   /* the switch blinks until thrown */
      else if (c === 19) g.rect(px, py, k, k, (Math.floor(game.time * 3) & 1) ? 3 : 2);
      else g.rect(px, py, k, k, 2);
    }
    /* floor cells next to seen walls count as seen, so rooms fill in as you look at them */
    var P = Wd.P, cx = ox + P.x * k, cy = oy + P.y * k;
    g.rect(cx - 1, cy - 1, 3, 3, 3);
    g.line(cx, cy, cx + Math.cos(P.a) * k * 1.6, cy + Math.sin(P.a) * k * 1.6, 3);
  }

  /* ---------------- the end of a deck ---------------- */
  var result = null;
  function finishDeck() {
    var D = LD.DECKS[deckIdx];
    var r = { time: world.time, kills: world.kills, foes: world.foes, secrets: world.secretsFound, total: world.secrets };
    r.marks = [r.time <= D.par, r.kills >= r.foes, r.secrets >= r.total];
    var old = save.best[D.id], newBest = !old || r.time < old.time;
    if (old) {
      r.best = { time: Math.min(old.time, r.time), kills: Math.max(old.kills, r.kills), foes: r.foes, secrets: Math.max(old.secrets, r.secrets), total: r.total,
        marks: [old.marks[0] || r.marks[0], old.marks[1] || r.marks[1], old.marks[2] || r.marks[2]] };
    } else r.best = { time: r.time, kills: r.kills, foes: r.foes, secrets: r.secrets, total: r.total, marks: r.marks.slice() };
    r.newBest = newBest && !!old;
    save.best[D.id] = r.best;
    save.unlocked = Math.max(save.unlocked, deckIdx + 2);
    writeSave();
    result = r;
    game.go(D.boss ? "ending" : "results", null, { to: 0 });
  }
  game.scene("results", {
    enter: function () { leave(toTitle); this.t = 0; music(LD.MUSIC.clear, { loop: false }); game.ambience(null); },
    update: function (dt) {
      this.t += dt;
      if (this.t < 0.6) return;
      if (game.pressed("a") || game.pressed("start") || tapped()) { sfx("ok"); if (deckIdx + 1 < LD.DECKS.length) startDeck(deckIdx + 1); else game.go("title"); }
      else if (game.pressed("b")) { sfx("tap"); game.go("decks"); }
    },
    draw: function () {
      var D = LD.DECKS[deckIdx], r = result, k = Math.min(1, this.t / 1.2);
      drawStars(1 / 60, 3);
      g.text(t("第{n}层 通过", "DECK {n} CLEAR", { n: deckIdx + 1 }), 80, 10, { color: 3, align: "center" });
      g.text(dname(D), 80, 24, { color: 3, align: "center" });
      var rows = [
        [t("用时", "Time"), clock(r.time * k), t("标准 {p}", "par {p}", { p: clock(D.par) }), r.marks[0]],
        [t("消灭", "Kills"), Math.round(r.kills * k) + "/" + r.foes, "", r.marks[1]],
        [t("暗格", "Secrets"), Math.round(r.secrets * k) + "/" + r.total, "", r.marks[2]]
      ];
      for (var i = 0; i < 3; i++) {
        var y = 46 + i * 22;
        g.text(rows[i][0], 12, y, { color: 3 });
        g.text(rows[i][1], 108, y, { color: 3, align: "right" });
        if (rows[i][2]) g.text(rows[i][2], 108, y + 11, { color: 3, align: "right" });
        if (this.t > 1.3 + i * 0.25) { if (rows[i][3]) g.rect(132, y + 2, 9, 9, 3); else g.frame(132, y + 2, 9, 9, 2); }
      }
      if (r.newBest && this.t > 2) g.text(t("新纪录", "New best"), 80, 112, { color: 3, align: "center" });
      if (this.t > 1.6) {
        var next = deckIdx + 1 < LD.DECKS.length ? t("A 下一层", "A next deck") : t("A 返回", "A back");
        g.text(next + "   " + t("B 选层", "B decks"), 80, 144, { color: 3, align: "center" });
      }
    }
  });
  game.scene("dead", {
    enter: function () { leave(toTitle); this.t = 0; game.ambience(null); },
    update: function (dt) {
      this.t += dt;
      if (this.t < 0.8) return;
      if (game.pressed("a") || game.pressed("start") || tapped()) { sfx("ok"); game.go("play", null, { to: 0 }); }
      else if (game.pressed("b")) { sfx("tap"); game.go("decks"); }
    },
    draw: function () {
      g.clear(0);
      for (var y = 0; y < 160; y += 2) if (Math.random() < 0.5) g.rect(0, y, 160, 1, 1);
      g.text(t("信号中断", "SIGNAL LOST"), 80, 60, { color: 3, align: "center" });
      g.text(t("第{n}层 {t}", "Deck {n}  {t}", { n: deckIdx + 1, t: clock(world ? world.time : 0) }), 80, 78, { color: 3, align: "center" });
      if (this.t > 0.8) g.text(t("A 再来  B 选层", "A retry  B decks"), 80, 140, { color: 3, align: "center" });
    }
  });
  game.scene("ending", {
    enter: function () { leave(toTitle); this.t = 0; music(LD.MUSIC.title); game.ambience(null); },
    /* the lines come one by one; A, START or B first shows them all, and only then goes back to the title */
    update: function (dt) {
      this.t += dt;
      var lines = LD.ENDING[game.lang] || LD.ENDING.zh, all = (lines.length - 1) / 0.7;
      if (!(game.pressed("a") || game.pressed("start") || game.pressed("b") || tapped())) return;
      if (this.t < all) { this.t = Math.max(this.t, all); return; }
      if (this.t > all + 0.5) { sfx("ok"); game.go("title"); }
    },
    draw: function () {
      drawStars(1 / 60, 0.6);
      var lines = LD.ENDING[game.lang] || LD.ENDING.zh, all = (lines.length - 1) / 0.7;
      /* the whole text fits between the top and the hint at y 146: the gap between lines shrinks when English wraps */
      var LH = g.lineHeight, sum = 0, n = lines.length, i;
      for (i = 0; i < n; i++) sum += g.wrap(lines[i], 150).length * LH;
      var gap = Math.max(0, Math.min(4, Math.floor((142 - sum) / Math.max(1, n - 1))));
      var y = Math.max(1, Math.floor((144 - sum - gap * (n - 1)) / 2));
      var shown = Math.floor(this.t * 0.7);
      for (i = 0; i < Math.min(n, shown + 1); i++) { y += g.text(lines[i], 5, y, { color: 3, align: "center", width: 150 }) + gap; }
      if (this.t > all + 0.5) g.text(t("A 返回", "A back"), 80, 146, { color: 3, align: "center" });
    }
  });

  loadSave().then(function () { game.start("title"); });
  LD.game = game;
  LD.dbg = function () { return world; };   /* for the tests */
  LD.dbgScene = function () { var top = game.top(); return top === playScene ? "play" : top === pauseScene ? "pause" : top === titleScene ? "title" : "other"; };
  LD.dbgStart = function (i) { deckIdx = i; game.go("play", null, { fade: false }); };
})();
