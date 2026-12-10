/* 发条塔 / Cogfall: boot, the save, the shared title screen, and the way scenes swap.
    MIT, like the rest of Cogfall. */
(function () {
  "use strict";

  var CW = window.CW = window.CW || {};
  var game = LoGame.create({ width: 208, height: 240, lang: "zh", fill: true, bands: CW.paintBands });
  var T = game.t;
  document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
  function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }

  var SAVE_V = 1, KEY = "clockwork";
  var MAP_IDS = Object.keys(CLOCK_CONFIG.maps);
  function mapName(id) {
    var map = CLOCK_CONFIG.maps[id] || CLOCK_CONFIG.maps.floor;
    return map.name[game.lang] || map.name.zh;
  }
  function newProgress() {
    var maps = {};
    for (var i = 0; i < MAP_IDS.length; i++) maps[MAP_IDS[i]] = 0;
    return maps;
  }
  var save = {
    v: SAVE_V, run: null,
    best: { floor: 0, endless: 0, maps: newProgress(), stars: newProgress() },
    unlocked: { endless: false, maps: { floor: true } },
    helpSeen: false,
    settings: { speed: 1, fx: "full", rewindUsed: false }
  };
  var canSave = true, saveMsg = null;

  function loadSave() {
    var p = typeof PAD !== "undefined" && PAD;
    if (!p || !p.load) { canSave = false; saveMsg = t("存档读不出", "Save unreadable"); return Promise.resolve(); }
    return p.load(KEY).then(function (v) {
      if (v == null) return;
      if (typeof v !== "object") { canSave = false; saveMsg = t("存档读不出", "Save unreadable"); return; }
      if (v.v == null || typeof v.v !== "number") { canSave = false; saveMsg = t("存档读不出", "Save unreadable"); return; }
      if (v.v > SAVE_V) { canSave = false; saveMsg = t("存档是新的版本，这次不存", "Newer save: not saving"); return; }
      if (v.v !== SAVE_V) { canSave = false; saveMsg = t("存档读不出", "Save unreadable"); return; }
      if (v.run && typeof v.run === "object") save.run = v.run;
      if (v.best && typeof v.best === "object") {
        save.best.floor = Math.max(0, Math.min(TD.wavesFor(CLOCK_CONFIG, "floor").length, v.best.floor | 0));
        save.best.endless = Math.max(0, v.best.endless | 0);
        if (v.best.maps && typeof v.best.maps === "object") {
          for (var i = 0; i < MAP_IDS.length; i++) {
            var id = MAP_IDS[i];
            save.best.maps[id] = Math.max(0, Math.min(TD.wavesFor(CLOCK_CONFIG, id).length, v.best.maps[id] | 0));
          }
        } else {
          save.best.maps.floor = save.best.floor;
        }
        if (v.best.stars && typeof v.best.stars === "object") {
          for (var si = 0; si < MAP_IDS.length; si++) {
            save.best.stars[MAP_IDS[si]] = Math.max(0, Math.min(3, v.best.stars[MAP_IDS[si]] | 0));
          }
        }
      }
      if (v.unlocked && typeof v.unlocked === "object") {
        save.unlocked.endless = !!v.unlocked.endless;
        if (v.unlocked.maps && typeof v.unlocked.maps === "object") {
          for (var mi = 0; mi < MAP_IDS.length; mi++) {
            var mapId = MAP_IDS[mi];
            save.unlocked.maps[mapId] = mapId === "floor" || !!v.unlocked.maps[mapId];
          }
        }
      }
      if (save.unlocked.endless && MAP_IDS.length > 1) save.unlocked.maps[MAP_IDS[1]] = true;
      save.helpSeen = !!v.helpSeen;
      if (v.settings && typeof v.settings === "object") {
        /* ×3 is gone (owner: a wave ended before he could react); a saved 3 loads as 2 */
        save.settings.speed = v.settings.speed === 2 || v.settings.speed === 3 ? 2 : 1;
        save.settings.fx = v.settings.fx === "calm" ? "calm" : "full";
        save.settings.rewindUsed = !!v.settings.rewindUsed;
      }
      if (typeof p.setSchema === "function") p.setSchema(SAVE_V);
    }, function () {
      canSave = false;
      saveMsg = t("存档读不出，这次不存", "Save unreadable: not saving");
    });
  }
  function writeSave() {
    if (!canSave) return;
    var p = typeof PAD !== "undefined" && PAD;
    if (!p || !p.save) return;
    if (typeof p.setSchema === "function") p.setSchema(SAVE_V);
    save.v = SAVE_V;
    try { p.save(KEY, save); } catch (e) {}
  }

  function sfx(name) { CW.sfx(name); }
  function music(name) { CW.music(name); }

  /* the run the play scene is drawing; 30-ui.js keeps it current and waves are saved through here.
     A mid-wave save is the snapshot taken when the wave began, so 继续 restarts that wave, never half of it. */
  function saveRun(snap) {
    if (!snap) return;
    save.run = snap;
    writeSave();
  }
  function clearRun() {
    save.run = null;
    writeSave();
  }
  function startRun(endless, mapId) {
    mapId = CLOCK_CONFIG.maps[mapId] ? mapId : "floor";
    var seed = ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
    CW.state = TD.newRun(CLOCK_CONFIG, mapId, { endless: !!endless, seed: seed });
    CW.waveSnap = TD.snapshot(CW.state);
    CW.loadError = null;
    /* a new run replaces whatever was on the card at once: closing before wave 1 must not continue the old one */
    save.run = CW.waveSnap;
    writeSave();
    if (!endless && CW.startStory) CW.startStory(mapId); else game.go("play");
  }
  function continueRun() {
    var snap = save.run;
    try {
      CW.state = TD.restore(CLOCK_CONFIG, snap, { endless: !!snap.endless });
      CW.waveSnap = TD.snapshot(CW.state);
      CW.loadError = null;
      game.go("play");
    } catch (e) {
      /* the save was readable as a document but not as a run: say so, and never write over it */
      canSave = false;
      saveMsg = t("存档读不出，这次不存", "Save unreadable: not saving");
      CW.loadError = t("存档读不出，这一局不存", "Save unreadable: this run won't save");
      save.run = null;
      startRun(false);
    }
  }
  function toTitle() { game.go("title"); }

  /* stars for a cleared floor: 1, 2 with CLOCK_CONFIG.stars.two lives left, 3 with .three */
  function starsFor(lives) {
    var s = CLOCK_CONFIG.stars;
    return lives >= s.three ? 3 : lives >= s.two ? 2 : 1;
  }

  /* the run ended: record it, open 无尽 on a clear, clear the run, and hand the numbers to the results screen */
  function endRun(kind) {
    var st = CW.state;
    var reached = Math.max(1, Math.min(st ? st.wave + 1 : 0, 9999));
    var endless = !!(st && st.endless);
    var mapId = st && CLOCK_CONFIG.maps[st.mapId] ? st.mapId : "floor";
    var total = TD.wavesFor(CLOCK_CONFIG, mapId).length;
    var record = false, stars = 0;
    if (kind === "won") reached = total;
    if (endless) {
      if (reached > save.best.endless) { save.best.endless = reached; record = true; }
    } else {
      if (reached > save.best.maps[mapId]) { save.best.maps[mapId] = reached; record = true; }
      if (mapId === "floor" && reached > save.best.floor) save.best.floor = reached;
      if (kind === "won") {
        if (save.best.maps[mapId] < total) { save.best.maps[mapId] = total; record = true; }
        if (mapId === "floor") save.best.floor = Math.max(save.best.floor, total);
        stars = starsFor(st ? st.lives : 0);
        if (stars > save.best.stars[mapId]) { save.best.stars[mapId] = stars; record = true; }
        var index = MAP_IDS.indexOf(mapId);
        if (index >= 0 && index + 1 < MAP_IDS.length) save.unlocked.maps[MAP_IDS[index + 1]] = true;
        save.unlocked.endless = true;
      }
    }
    clearRun();
    return {
      win: kind === "won",
      endless: endless,
      mapId: mapId,
      mapName: mapName(mapId),
      bestMap: save.best.maps[mapId],
      stars: stars,
      bestStars: save.best.stars[mapId],
      waves: reached,
      total: total,
      kills: st ? st.stats.kills | 0 : 0,
      leaks: st ? st.stats.leaks | 0 : 0,
      gold: st ? st.gold | 0 : 0,
      time: st ? st.time : 0,
      bestFloor: save.best.floor,
      bestEndless: save.best.endless,
      record: record
    };
  }

  /* ---------------- the title: lo-title over the game canvas ---------------- */
  var titleCanvas = null, titleMenu = null, titleActs = [], titleBusy = false;

  function titleSpec() {
    var items = [], acts = [];
    if (save.run) {
      var w = Math.max(1, (save.run.wave | 0) + 1);
      var runMap = CLOCK_CONFIG.maps[save.run.mapId] ? save.run.mapId : "floor";
      var st = mapName(runMap) + " · " + t("第 {n} 波", "wave {n}", { n: w });
      if (save.run.endless) st = mapName(runMap) + " · " + t("无尽 第 {n} 波", "endless {n}", { n: w });
      items.push({ label: t("继续", "Continue"), status: st });
      acts.push("continue");
    }
    items.push({ label: t("新的一局", "New run") }); acts.push("new");
    if (save.unlocked.endless) {
      items.push({ label: t("无尽", "Endless") }); acts.push("endless");
    } else {
      items.push({ label: t("无尽", "Endless"), locked: true, reason: t("通关一次后开放", "Clear the tower once") });
      acts.push("endless");
    }
    items.push({ label: t("玩法", "How to play") }); acts.push("help");
    return { items: items, acts: acts, note: canSave ? null : (saveMsg || t("存档读不出", "Save unreadable")) };
  }
  function titleRefresh() {
    if (!titleMenu) return;
    var at = titleMenu.index();
    var seen = titleActs[at];
    var spec = titleSpec();
    var next = spec.acts.indexOf(seen);
    titleActs = spec.acts;
    titleMenu.set({ items: spec.items, note: spec.note, index: next >= 0 ? next : Math.min(at, spec.items.length - 1) });
  }
  function titleShow(on) {
    if (!titleCanvas) return;
    titleCanvas.style.display = on ? "block" : "none";
    titleCanvas.style.pointerEvents = on ? "auto" : "none";
  }
  function titleUnmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null; titleActs = [];
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  /* The name is stamped into the cover's own pixels: solid paper letters with a 1-px ink rim, at a whole
     scale, in the dark vault above the clock face (rows 3-34 of the painting; the face starts at row 36).
     lo-title's own title is a paper-to-mid gradient, which at 331x359 left the strokes of 发条塔 hollow.
     Cover tones are lo-title's: 0 paper, 3 ink. */
  var TITLE_TOP = 4, TITLE_BOTTOM = 34;
  function stampTitle(art, text) {
    var F = LoTitle.fontData && LoTitle.fontData();
    if (!F || !F.glyphs) return false;
    var h = F.cell, chars = Array.from(text), gs = [], total = 0, i, x, y;
    for (i = 0; i < chars.length; i++) {
      var src = F.glyphs[chars[i]];
      if (!src) return false;
      var cut = src.indexOf(":"), raw = atob(src.slice(cut + 1)), adv = +src.slice(0, cut), m = new Uint8Array(h * adv);
      for (x = 0; x < h * adv; x++) m[x] = (raw.charCodeAt(x >> 3) >> (7 - (x & 7))) & 1;
      gs.push({ w: adv, m: m });
      total += adv;
    }
    /* the biggest whole scale whose letters, rim included, fit the vault and the picture's width */
    var s = 1;
    while ((s + 1) * h + 2 <= TITLE_BOTTOM - TITLE_TOP && (s + 1) * total + 2 <= art.w - 8) s++;
    var W = total * s + 2, H = h * s + 2, mask = new Uint8Array(W * H), ox = 1;
    for (i = 0; i < gs.length; i++) {
      var g = gs[i];
      for (y = 0; y < h * s; y++) for (x = 0; x < g.w * s; x++)
        if (g.m[Math.floor(y / s) * g.w + Math.floor(x / s)]) mask[(y + 1) * W + ox + x] = 1;
      ox += g.w * s;
    }
    var left = Math.floor((art.w - W) / 2), top = TITLE_TOP + Math.floor((TITLE_BOTTOM - TITLE_TOP - H) / 2);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var on = mask[y * W + x], rim = 0, dx, dy;
      if (!on) for (dy = -1; dy <= 1 && !rim; dy++) for (dx = -1; dx <= 1; dx++) {
        var yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < H && xx >= 0 && xx < W && mask[yy * W + xx]) { rim = 1; break; }
      }
      if (on) art.px[(top + y) * art.w + left + x] = 0;
      else if (rim) art.px[(top + y) * art.w + left + x] = 3;
    }
    return true;
  }
  function titleMount() {
    if (titleMenu || typeof LoTitle === "undefined") return;
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    document.body.appendChild(titleCanvas);
    var spec = titleSpec(), art = ART && ART.coverCard ? ART.coverCard() : { w: 160, h: 160, px: new Uint8Array(160 * 160) };
    var stamped = stampTitle(art, t("发条塔", "COGFALL"));
    titleActs = spec.acts;
    titleBusy = false;
    titleMenu = LoTitle.mount(titleCanvas, {
      layout: "card", menu: "buttons",
      art: art,
      /* lo-title's own title only if the font block is missing */
      title: stamped ? null : { text: t("发条塔", "COGFALL"), y: 3, scale: 2, w: 144 },
      items: spec.items,
      index: 0,
      note: spec.note,
      hint: t("选 · A 确定", "A picks"),
      onMove: function () { sfx("ui"); },
      onPick: function (i) { sfx("tap"); titlePick(i); },
      onLocked: function () { sfx("err"); }
    });
  }
  function titlePick(i) {
    if (titleBusy) return;
    var act = titleActs[i];
    if (!act) return;
    if (act === "help") { game.go("help", { from: "title" }); return; }
    if (act === "endless" && !save.unlocked.endless) { sfx("err"); return; }
    if (act === "continue" && save.run) {
      titleBusy = true;
      titleShow(false);
      continueRun();
      return;
    }
    var endless = act === "endless";
    if (act !== "new" && act !== "endless") return;
    /* only a run in progress is worth a question: a fresh title starts at once */
    if (!save.run) { CW.chooseMap(endless); return; }
    titleBusy = true;
    titleShow(false);
    CW.confirm(t("放弃这一局？", "Abandon this run?"),
      t("开始", "Start"), t("再想想", "Not yet")).then(function (yes) {
      if (yes === 0) { CW.chooseMap(endless); return; }
      titleBusy = false;
      titleShow(true);
      if (titleMenu && titleMenu.redraw) titleMenu.redraw();
    });
  }

  var titleScene = game.scene("title", {
    enter: function () {
      CW.leave(null);
      CW.music("tick");
      titleUnmount();
      titleMount();
    },
    update: function () {
      if (titleBusy || !titleMenu) return;
      var keys = ["up", "down", "left", "right", "a", "start"];
      for (var i = 0; i < keys.length; i++) {
        if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
      }
    },
    draw: function (g) { CW.drawTitleBackdrop(g); },
    exit: titleUnmount
  });

  /* ---------------- ◂, ⋯ (help), visibility, and boot ---------------- */
  function onHelpKey() {
    var top = game.top();
    if (top === titleScene) { sfx("ui"); game.go("help", { from: "title" }); return; }
    if (top === CW.scenes.play && CW.openPause) { CW.openPause(); return; }
    if (top === CW.scenes.pause) { sfx("ui"); game.push("help", { from: "pause" }); }
  }
  function onHidden() {
    if (!document.hidden || !canSave) return;
    var top = game.top();
    if (!CW.state || top === titleScene || top === CW.scenes.results) return;
    var snap = CW.state.phase === "wave" ? (CW.waveSnap || TD.snapshot(CW.state)) : TD.snapshot(CW.state);
    save.run = snap;
    writeSave();
  }

  function boot() {
    try { if (window.ART && ART.init) ART.init(CLOCK_CONFIG); } catch (e) {}
    CW.api = {
      game: game, t: T,
      sfx: sfx, music: music,
      save: save, settings: save.settings,
      canSave: function () { return canSave; },
      writeSave: writeSave,
      saveRun: saveRun,
      startRun: startRun,
      endRun: endRun,
      mapIds: MAP_IDS,
      mapName: mapName,
      toTitle: toTitle,
      helpSeen: function () { save.helpSeen = true; },
      leave: function (fn, guardText) { CW.leave(fn, guardText); }
    };
    CW.install(CW.api);
    if (typeof PAD !== "undefined" && PAD && PAD.on) PAD.on("help", onHelpKey);
    document.addEventListener("visibilitychange", onHidden);

    if (/[?&]artcheck\b/.test(location.search)) {
      game.scene("artcheck", {
        enter: function () { CW.leave(null); },
        draw: function (g) { if (ART && ART.artCheck) ART.artCheck(g, CLOCK_CONFIG, game.time); }
      });
      game.start("artcheck");
      return;
    }
    loadSave().then(function () { game.start("title"); });
  }

  /* what the tests and a developer console can look at */
  CW.dbg = {
    game: game, save: save,
    title: function () { return titleSpec(); },
    titleIndex: function () { return titleMenu ? titleMenu.index() : -1; },
    scene: function () {
      var top = game.top();
      if (top === titleScene) return "title";
      if (top === CW.scenes.mapSelect) return "mapSelect";
      if (top === CW.scenes.story) return "story";
      if (top === CW.scenes.ending) return "ending";
      if (top === CW.scenes.play) return "play";
      if (top === CW.scenes.pause) return "pause";
      if (top === CW.scenes.help) return "help";
      if (top === CW.scenes.results) return "results";
      if (top === CW.scenes.confirm) return "confirm";
      return "other";
    },
    canSave: function () { return canSave; }
  };

  boot();
})();
