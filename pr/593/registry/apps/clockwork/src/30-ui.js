/* 发条塔 / Cogfall: the screens over the engine. Slot picking, the build sheet, the tower panel,
    pause, help, results and the confirm box; the HUD, the great clock and every particle the
    simulation's events ask for. 30-ui.js never touches the save document directly: 50-game.js does.
   MIT, like the rest of Cogfall. */
(function () {
  "use strict";

  var CW = window.CW = window.CW || {};
  CW.scenes = CW.scenes || {};

  var W = 208, H = 240, PY = 24, PLAY_H = 192, HUD_H = 22, BAR_Y = 216, TS = 16;
  var TOWER_IDS = ["gear", "steam", "pendulum", "bolt"];
  var DEFAULT_SLOT = 21;   /* [2, 9]: by the door at the bottom left, on the first stretch of road */
  function guardText() { return t("这一波会重新开始", "This wave would start over"); }

  var game = null, T = null, api = null;
  var cfg = window.CLOCK_CONFIG;

  function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function easeOut(k) { return 1 - (1 - k) * (1 - k); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function clockText(sec) { var s = Math.max(0, Math.floor(sec || 0)); return Math.floor(s / 60) + ":" + pad2(s % 60); }
  function towerDef(id) { return cfg.towers[id]; }
  function levelOf(def, level) { return def.levels[Math.max(0, Math.min(2, (level | 0) - 1))]; }
  function activeMap() {
    var id = play.state && cfg.maps[play.state.mapId] ? play.state.mapId : "floor";
    return cfg.maps[id] || cfg.maps.floor;
  }
  function mapSlots() { var map = activeMap(); return map && map.slots || []; }
  /* a level that fires several shots shows them (8×2), so level 3's 8 does not read as a drop from 12 */
  function dmgText(L) { return L.shots > 1 ? L.damage + "×" + L.shots : String(L.damage); }

  /* ---------------- ◂ and HOME (SPEC.md 6.10, UI.md 8.1): every scene's enter says what ◂ does here ---------------- */
  var backFn = null, guardOn = null;
  function onBack() { if (backFn) backFn(); }
  CW.leave = function (fn, guardText) {
    if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
    if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
    backFn = fn || null;
    guardText = guardText || null;
    if (guardText !== guardOn) { guardOn = guardText; PAD.guard(guardOn); }
  };

  /* ---------------- sound: AUDIO owns the throttling; this only keeps the calls in one place ---------------- */
  var NAMED_FALLBACK = {
    hit: "hit", kill: "miss", coin: "coin", build: "ok", upgrade: "ok", sell: "coin",
    leak: "lose", wave: "ok", boss: "lose", ui: "tap", gear: "tick", steam: "hit",
    pendulum: "tick", bolt: "hit", win: "win", lose: "lose"
  };
  CW.sfx = function (name) {
    try { if (window.AUDIO && AUDIO.sfx) { AUDIO.sfx(name); return; } } catch (e) {}
    if (game) game.sfx(NAMED_FALLBACK[name] || "tap");
  };
  CW.music = function (name) {
    try {
      if (window.AUDIO && AUDIO.music) {
        if (name == null) AUDIO.stopMusic();
        else AUDIO.music(name);
        return;
      }
    } catch (e) {}
    if (!game) return;
    if (name == null) { if (game.musicStop) game.musicStop(); return; }
    if (window.CLOCK_MUSIC && CLOCK_MUSIC[name] && game.music) game.music(CLOCK_MUSIC[name], { loop: true });
  };

  /* ---------------- the stage around the world: the tower's stone and night, never paper ---------------- */
  CW.paintBands = function (s, st) {
    if (window.ART && typeof ART.bands === "function") { try { ART.bands(s, st); return; } catch (e) {} }
    var w = st.w, h = st.h, worldR = st.x + st.worldW, worldB = st.y + st.worldH, x, y;
    s.clear(s.INK);
    /* stone courses and a few lit rivets: quiet enough that the world stays the subject */
    for (y = 0; y < h; y += 16) s.rect(0, y, w, 1, s.DARK);
    for (x = 8; x < w; x += 16) s.dither(x, 0, 1, h, s.DARK, 1);
    for (x = 5; x < w; x += 14) { s.rect(x, 3, 2, 2, s.DARK); s.pixel(x, 3, s.MID); }
    if (st.y > 0) {
      for (x = 3; x < w; x += 11) s.pixel(x, (x * 7) % Math.max(1, st.y - 2), s.PAPER);
      s.rect(0, st.y - 1, w, 1, s.DARK);
    }
    if (h > worldB) {
      s.rect(0, worldB, w, h - worldB, s.INK);
      s.rect(0, worldB, w, 1, s.DARK);
      for (x = 6; x < w; x += 16) { s.rect(x, worldB + 4, 2, 2, s.DARK); s.pixel(x, worldB + 4, s.MID); }
    }
    if (st.x > 0) {
      s.rect(0, 0, st.x, h, s.INK);
      s.rect(st.x - 1, 0, 1, h, s.DARK);
      for (y = 8; y < h; y += 14) { s.rect(1, y, 2, 6, s.DARK); s.pixel(1, y + 1, s.MID); }
    }
    if (w > worldR) {
      s.rect(worldR, 0, w - worldR, h, s.INK);
      s.rect(worldR, 0, 1, h, s.DARK);
      for (y = 8; y < h; y += 14) { s.rect(w - 2, y, 2, 6, s.DARK); s.pixel(w - 2, y + 1, s.MID); }
    }
  };

  /* ---------------- geometry: where a slot's foot is, and its ring ---------------- */
  /* the clock is a cursor target too: play.sel === CLOCK_SEL; it sits above the top-row slots */
  var CLOCK_SEL = -2, CLOCK_POS = [6.5, -0.6];
  function selPos(i) { return i === CLOCK_SEL ? CLOCK_POS : mapSlots()[i] || [0, 0]; }
  function slotPoint(i) {
    var s = mapSlots()[i] || [0, 0];
    return { x: s[0] * TS + TS / 2, y: PY + s[1] * TS + 11, c: s[0], r: s[1] };
  }
  function towerAt(slot) {
    if (!play.state) return null;
    for (var i = 0; i < play.state.towers.length; i++) if (play.state.towers[i].slot === slot) return play.state.towers[i];
    return null;
  }
  var ringCache = {};
  function ringPoints(r) {
    r = Math.round(r);
    if (ringCache[r]) return ringCache[r];
    var pts = [], x, y;
    var inner = (r - 1) * (r - 1), outer = r * r;
    for (y = -r; y <= r; y++) for (x = -r; x <= r; x++) {
      var d = x * x + y * y;
      if (d <= outer && d >= inner) pts.push(x, y);
    }
    ringCache[r] = pts;
    return pts;
  }
  function drawRing(g, cx, cy, r, tone) {
    if (!(r > 0)) return;
    /* the art pack owns the ring; this dither is only the fallback when ART.ring is missing */
    if (window.ART && typeof ART.ring === "function") {
      try { ART.ring(g, Math.round(cx), Math.round(cy), Math.round(r), tone); return; } catch (e) {}
    }
    var pts = ringPoints(r);
    for (var i = 0; i < pts.length; i += 2) {
      var x = cx + pts[i], y = cy + pts[i + 1];
      if (((x + y) & 1) === 0) g.pixel(x, y, tone);
    }
  }
  function slotAt(px, py) {
    var scale = game.scale || 1;
    var radius = Math.max(9, Math.min(16, 22 / scale));
    var r2 = radius * radius, best = -1, bd = 1e9;
    var slots = mapSlots();
    for (var i = 0; i < slots.length; i++) {
      var p = slotPoint(i), d = (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
      var hit = d <= r2;
      /* a built tower is a big target: its base AND the machine above it open the panel */
      if (!hit && towerAt(i)) {
        var left = p.x - 13, right = p.x + 13, top = p.y - 31, bottom = p.y + 5;
        hit = px >= left && px <= right && py >= top && py <= bottom;
      }
      if (hit && d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function worldTap() {
    var p = game.pointer, st = game.stage;
    return p.pressed && p.stageX >= st.x && p.stageX < st.x + game.width &&
      p.stageY >= st.y && p.stageY < st.y + game.height;
  }

  /* ---------------- particles, coins, rings: a fixed pool, never an allocation storm ---------------- */
  var parts = [], coins = [], pulses = [], muzzles = [], blocks = [], blockAt = {};
  function addPart(x, y, vx, vy, life, tone, kind) {
    if (parts.length >= 160) parts.shift();
    parts.push({ x: x, y: y, vx: vx, vy: vy, t: 0, life: life, tone: tone, kind: kind || "dot" });
  }
  function burst(x, y, n, tone, spread, kind) {
    if (!fxFull()) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = 8 + Math.random() * spread;
      addPart(x, y, Math.cos(a) * v, Math.sin(a) * v - 6, 0.22 + Math.random() * 0.3, tone, kind);
    }
  }
  function addCoin(x, y) {
    if (coins.length >= 24) coins.shift();
    coins.push({ x: x, y: y, t: 0, dur: 0.5 + Math.random() * 0.2 });
  }
  function addPulse(x, y, r) { if (pulses.length > 12) pulses.shift(); pulses.push({ x: x, y: y, r: r, t: 0, dur: 0.42 }); }
  function addMuzzle(x, y, tx, ty, kind) { if (muzzles.length > 16) muzzles.shift(); muzzles.push({ x: x, y: y, tx: tx, ty: ty, kind: kind, t: 0, dur: 0.12 }); }
  function fxFull() { return !api || !api.settings || api.settings.fx !== "calm"; }
  function shake(px, sec) { if (fxFull()) game.shake(px, sec); }
  function flash(sec) { if (fxFull()) game.flash(sec); }

  /* ---------------- the play scene's own state ---------------- */
  var play = {
    state: null, sel: 0, overlay: null, speed: 1,
    banner: null, brief: null, hintT: 0, notice: null, noticeT: 0, toast: null, toastT: 0,
    resultSent: false, hitStop: 0, slowT: 0, slowFlip: 0, waveStartAt: 0,
    bossShakeT: 0, cannonShakeT: 0, crackT: 0, time: 0, previewSlot: -1
  };

  function trackFor(st) {
    var info = TD.waveInfo(st);
    if (info.phase === "won" || info.phase === "lost") return null;
    if (info.phase === "wave") return info.boss ? "hour" : "climb";
    return "tick";
  }
  function firstBoss() {
    if (!play.state) return null;
    for (var i = 0; i < play.state.enemies.length; i++) {
      var e = play.state.enemies[i];
      if (!e.dead && cfg.enemies[e.id] && cfg.enemies[e.id].boss) return e;
    }
    return null;
  }

  /* the short story/hint at a wave where something new arrives; the sim holds while it is open */
  function waveBrief(no, mapId) {
    if (no === 3) return { title: t("第 3 波 · 新设备", "Wave 3 · New gear"), lines: [
      t("钟摆先减速。铁皮兵有甲，弩箭要到第六波。", "Swing slows first. Tin is armoured; the bolt comes at wave 6."),
      t("把钟摆放在转角。", "Put it on a corner.")
    ] };
    if (no === 5) return { title: t("第 5 波 · 第一声钟", "Wave 5 · The first bell"), lines: [
      t("铜铃巨像会摇铃，让附近的塔停摆。", "The Bell Colossus rings: nearby towers stop."),
      t("离它远一点，或用弩箭先点掉它。", "Keep your machines clear, or bolt it down early.")
    ] };
    if (no === 6) return { title: t("第 6 波 · 新设备", "Wave 6 · New gear"), lines: [
      t("弩箭直线穿透，克铁皮。", "The bolt pierces a line; it bites armour."),
      t("双子兵死后会分裂。", "Twins split when they die.")
    ] };
    if (no === 8 && mapId === "gallery") return { title: t("第 8 波 · 齿轮幼兽", "Wave 8 · Gearlings"), lines: [
      t("齿轮幼兽被击破后，会分成两个小齿轮兵。", "Gearlings split into two small twins when broken."),
      t("蒸汽炮能同时拦住它们。", "Steam can catch both at once.")
    ] };
    if (no === 9) return { title: t("第 9 波 · 上油工", "Wave 9 · Oilers"), lines: [
      t("上油工给周围的敌人回血。", "Oilers heal the enemies around them."),
      t("先打上油工，再打铁皮。", "Kill the oilers before the tin.")
    ] };
    if (no === 10) return { title: t("第 10 波 · 第二座巨像", "Wave 10 · The gear colossus"), lines: [
      t("齿轮巨像砸地，塔会停火；它还会召兵。", "The Gear Colossus slams; towers stop and it calls soldiers."),
      t("把爆发留给它。", "Save your burst for it.")
    ] };
    if (no === 12 && mapId === "gallery") return { title: t("第 12 波 · 巡钟将军", "Wave 12 · Clock Marshal"), lines: [
      t("将军会给附近的敌人加速。", "The marshal speeds up nearby enemies."),
      t("先打散队伍，再守住转角。", "Break up the escort before it reaches the turns.")
    ] };
    if (no === 13 && mapId === "escapement") return { title: t("第 13 波 · 秒针虫", "Wave 13 · Secondhand Crawlers"), lines: [
      t("秒针虫受伤后会加速。", "Secondhand crawlers speed up when hurt."),
      t("钟摆能拖住它们。", "A pendulum can hold them back.")
    ] };
    if (no === 15) return { title: t("第 15 波 · 时针", "Wave 15 · The hour hand"), lines: [
      t("时针披着甲：齿轮、钟摆只能擦伤，弩箭能穿甲。", "The Hour Hand is armoured: gears and swings scratch it, bolts pierce."),
      t("钟摆拖住它；它掉到一半会加速，那时拨钟。", "Swings hold it; at half it speeds up: rewind then.")
    ] };
    return null;
  }

  /* ---------------- the build sheet and the tower panel ---------------- */
  function cardRects() {
    return [
      { x: 4, y: 138, w: 98, h: 48 }, { x: 106, y: 138, w: 98, h: 48 },
      { x: 4, y: 190, w: 98, h: 48 }, { x: 106, y: 190, w: 98, h: 48 }
    ];
  }
  function panelRects() {
    return [{ x: 30, y: 108, w: 148, h: 34 }, { x: 30, y: 144, w: 148, h: 34 }];
  }
  function inRect(p, r) { return p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h; }

  function openPause() {
    if (!play.state || game.top() !== CW.scenes.play) return;
    CW.sfx("ui");
    game.push("pause");
  }
  CW.openPause = openPause;

  function overlayInput() {
    var o = play.overlay;
    if (!o) return;
    /* a panel freezes the wave, so START there only calls the next wave; a rewind spent here would wait unseen */
    if (game.pressed("start")) {
      if (TD.waveInfo(play.state).phase === "between") callWaveNow();
      return;
    }
    if (game.pressed("select")) { toggleSpeed(); return; }
    if (game.pressed("b")) { play.overlay = null; CW.sfx("ui"); return; }
    if (o.kind === "build") {
      var moved = false;
      if (game.pressed("left") && (o.card & 1)) { o.card--; moved = true; }
      if (game.pressed("right") && !(o.card & 1)) { o.card++; moved = true; }
      if (game.pressed("up") && o.card >= 2) { o.card -= 2; moved = true; }
      if (game.pressed("down") && o.card < 2) { o.card += 2; moved = true; }
      if (moved) CW.sfx("ui");
      if (game.pressed("a")) tryBuild(o.slot, o.card);
    } else {
      if (game.pressed("up")) { o.row = 0; CW.sfx("ui"); }
      if (game.pressed("down")) { o.row = 1; CW.sfx("ui"); }
      if (game.pressed("a")) {
        if (o.row === 0) tryUpgrade(o.slot); else trySell(o.slot);
      }
    }
    if (worldTap()) {
      var p = game.pointer;
      if (o.kind === "build") {
        var cards = cardRects();
        for (var i = 0; i < cards.length; i++) {
          if (inRect(p, cards[i])) { o.card = i; tryBuild(o.slot, i); return; }
        }
        play.overlay = null; CW.sfx("ui");
      } else {
        var rows = panelRects();
        for (var j = 0; j < rows.length; j++) {
          if (inRect(p, rows[j])) { o.row = j; if (j === 0) tryUpgrade(o.slot); else trySell(o.slot); return; }
        }
        play.overlay = null; CW.sfx("ui");
      }
    }
  }
  function why(r) {
    if (r === "gold") return t("钱不够", "Not enough gold");
    if (r === "locked") return t("还没解锁", "Not unlocked yet");
    if (r === "occupied") return t("这里已经有塔", "A tower stands here");
    if (r === "max") return t("已经满级", "Already level 3");
    if (r === "phase") return t("这一局结束了", "The run is over");
    return t("做不了", "Cannot do that");
  }
  function toast(msg) { play.toast = msg; play.toastT = 1.6; }
  function tryBuild(slot, card) {
    var st = play.state;
    if (!st) return;
    var id = TOWER_IDS[card];
    var r = TD.build(st, slot, id);
    if (r.ok) { play.overlay = null; play.sel = slot; return; }
    CW.sfx("err");
    toast(why(r.reason));
  }
  function tryUpgrade(slot) {
    var st = play.state;
    if (!st) return;
    var r = TD.upgrade(st, slot);
    if (r.ok) { play.overlay = null; play.sel = slot; return; }
    CW.sfx("err");
    toast(why(r.reason));
  }
  function trySell(slot) {
    var st = play.state;
    if (!st) return;
    var r = TD.sell(st, slot);
    if (r.ok) { play.overlay = null; play.sel = slot; return; }
    CW.sfx("err");
    toast(why(r.reason));
  }

  function toggleSpeed() {
    play.speed = play.speed === 1 ? 2 : 1;
    if (api) { api.settings.speed = play.speed; api.writeSave(); }
    CW.sfx("ui");
  }
  function callWaveNow() {
    var st = play.state;
    if (!st) return;
    var info = TD.waveInfo(st);
    if (info.phase === "wave") {
      var r = TD.rewind(st);
      if (r.ok) {
        CW.sfx("rewind");
        play.tip = null;
        /* once the player has found the rewind, the first-wave tip stops for good */
        if (api && !api.settings.rewindUsed) { api.settings.rewindUsed = true; api.writeSave(); }
      } else {
        CW.sfx("err");
        if (r.reason === "used") toast(t("这一波已拨过", "Already rewound this wave"));
      }
      return;
    }
    if (info.phase !== "between") return;
    var bonus = TD.callWave(st);
    if (bonus > 0) {
      for (var i = 0; i < 4; i++) addCoin(104 + i * 4, 52);
    }
  }

  /* ---------------- simulation and events ---------------- */
  function stepOnce() {
    var st = play.state;
    TD.step(st);
    var evs = TD.drainEvents(st);
    for (var i = 0; i < evs.length; i++) onEvent(evs[i]);
  }
  function onEvent(ev) {
    var i;
    switch (ev.type) {
      case "waveStart":
        play.waveStartAt = play.state.time;
        play.hintT = 0;
        play.banner = { text: t("第 {n} 波", "wave {n}", { n: ev.wave }), sub: "", t: 0, dur: 1.8 };
        if (ev.boss) {
          play.banner.sub = t("巨像来了", "a colossus");
          CW.sfx("boss");
        } else CW.sfx("wave");
        if (ev.wave === 3) play.banner.sub = t("新：钟摆", "new: Swing");
        if (ev.wave === 6) play.banner.sub = t("新：弩箭", "new: bolt");
        CW.music(ev.boss ? "hour" : "climb");
        var br = waveBrief(ev.wave, play.state.mapId);
        if (br) play.brief = br;
        /* the rewind is easy to miss: the run's first wave points at the clock, until it has been used once */
        if (!play.tipShown && api && !api.settings.rewindUsed) {
          play.tipShown = true;
          play.tip = { t: -1.8, dur: 3.6 };
        }
        CW.waveSnap = TD.snapshot(play.state);
        if (api) api.saveRun(CW.waveSnap);
        break;
      case "waveClear":
        play.banner = { text: t("清波 +{n}", "clear +{n}", { n: ev.reward }), sub: "", t: 0, dur: 1.6 };
        CW.sfx("coin");
        CW.music("tick");
        CW.waveSnap = TD.snapshot(play.state);
        if (api) api.saveRun(CW.waveSnap);
        break;
      case "call":
        if (ev.bonus > 0) CW.sfx("coin");
        break;
      case "build":
        burst(slotPoint(ev.slot).x, slotPoint(ev.slot).y - 6, 8, 3, 26, "spark");
        addPulse(slotPoint(ev.slot).x, slotPoint(ev.slot).y - 4, levelOf(towerDef(ev.tower), 1).range);
        CW.sfx("build");
        break;
      case "upgrade":
        burst(slotPoint(ev.slot).x, slotPoint(ev.slot).y - 8, 10, 3, 30, "spark");
        addPulse(slotPoint(ev.slot).x, slotPoint(ev.slot).y - 4, levelOf(towerDef(towerAt(ev.slot) ? towerAt(ev.slot).id : "gear"), Math.max(1, ev.level)).range);
        CW.sfx("upgrade");
        break;
      case "sell":
        burst(slotPoint(ev.slot).x, slotPoint(ev.slot).y - 6, 8, 1, 22, "smoke");
        CW.sfx("sell");
        break;
      case "shot":
        addMuzzle(ev.x, ev.y - 10, ev.tx, ev.ty, ev.tower);
        if (ev.tower === "steam") {
          addPart(ev.x, ev.y - 12, (Math.random() - 0.5) * 6, -8, 0.5, 2, "smoke");
          addPart(ev.x + 2, ev.y - 14, (Math.random() - 0.5) * 6, -6, 0.4, 3, "smoke");
          if (play.cannonShakeT <= 0) { shake(1, 0.08); play.cannonShakeT = 0.2; }
        }
        /* flight is silent: the sound budget belongs to the impact, the kill and the coin */
        break;
      case "hit":
        if (ev.blocked) {
          /* armour took most of it: a dull tap, two mid-tone sparks and, at most every 0.8 s per enemy, 挡 */
          for (i = 0; i < 2; i++) {
            addPart(ev.x + (Math.random() * 6 - 3), ev.y - 5, Math.random() * 16 - 8, Math.random() * 8 - 10, 0.12, 1, "spark");
          }
          if (!(blockAt[ev.uid] > play.state.time - 0.8)) {
            blockAt[ev.uid] = play.state.time;
            blocks.push({ x: ev.x, y: ev.y - 14, t: 0 });
            CW.sfx("block");
          }
          break;
        }
        for (i = 0; i < (fxFull() ? 4 : 2); i++) {
          addPart(ev.x + (Math.random() * 8 - 4), ev.y - 5 + (Math.random() * 4 - 2),
            Math.random() * 26 - 13, Math.random() * 18 - 14, 0.14 + Math.random() * 0.12, 3, "spark");
        }
        CW.sfx(ev.kind === "splash" ? "steam" : "hit");
        break;
      case "kill":
        burst(ev.x, ev.y - 5, ev.boss ? 14 : 7, 3, ev.boss ? 40 : 24, "spark");
        addCoin(ev.x, ev.y - 6);
        CW.sfx("kill");
        CW.sfx("coin");
        if (ev.boss) {
          play.slowT = 0.6; play.slowFlip = 0;
          play.hitStop = 0.08;
          shake(3, 0.4);
          for (i = 0; i < 8; i++) addCoin(ev.x + Math.random() * 30 - 15, ev.y + Math.random() * 20 - 10);
          CW.sfx("boss");
        }
        break;
      case "leak":
        shake(3, 0.3);
        flash(0.08);
        play.crackT = 0.8;
        CW.sfx("leak");
        break;
      case "pulse":
        addPulse(ev.x, ev.y, ev.range);
        CW.sfx("pendulum");
        break;
      case "bossAbility":
        addPulse(ev.x, ev.y, ev.radius);
        shake(2, 0.3);
        CW.sfx("boss");
        break;
      case "spawn":
        if (ev.boss) { shake(1, 0.12); CW.sfx("boss"); }
        break;
      case "stun":
        CW.sfx("ui");
        break;
      case "enrage":
        CW.sfx("boss");
        break;
      case "heal":
        burst(ev.x, ev.y - 6, 3, 2, 12, "spark");
        break;
      default:
        break;
    }
  }

  function openResults(kind) {
    if (play.resultSent) return;
    play.resultSent = true;
    var win = kind === "won";
    var data = api.endRun(kind);
    CW.state = null;
    CW.music(null);
    CW.sfx(win ? "win" : "lose");
    if (win && !data.endless) game.go("ending", { data: data }, { to: game.INK });
    else game.go("results", data, { to: game.INK });
  }

  /* ---------------- play: input, update, draw ---------------- */
  function playInput() {
    if (!play.state) return;
    if (game.pressed("select")) { toggleSpeed(); return; }
    /* START calls the wave while the board waits, and pauses once it runs */
    if (game.pressed("start")) {
      if (TD.waveInfo(play.state).phase === "between") callWaveNow(); else openPause();
      return;
    }
    /* A on the clock does what a tap on it does: the wave between waves, the rewind in one */
    if (game.pressed("a") && play.sel === CLOCK_SEL) { callWaveNow(); return; }
    if (game.pressed("a")) {
      var tw = towerAt(play.sel);
      if (tw) { play.overlay = { kind: "tower", slot: play.sel, row: 0 }; CW.sfx("ui"); }
      else { play.overlay = { kind: "build", slot: play.sel, card: 0 }; CW.sfx("ui"); }
      return;
    }
    var dirs = ["left", "right", "up", "down"];
    for (var i = 0; i < dirs.length; i++) {
      if (game.repeat(dirs[i])) { moveSel(dirs[i]); return; }
    }
    if (!worldTap()) return;
    var p = game.pointer;
    /* ×1/×2: a 34-world-px (≈46 CSS at 348) target at the far right, clear of the clock and the row-0 slot */
    if (p.y < 34 && p.x >= 184) { toggleSpeed(); return; }
    if (p.y < 22) {
      if (p.x >= 176) toggleSpeed();
      return;
    }
    if (p.y >= BAR_Y) return;
    /* slots first: the top-row slot's touch area overlaps the clock's, and a tap meant for it must not spend the rewind */
    var slot = slotAt(p.x, p.y);
    var dx = p.x - 104, dy = p.y - 48;
    if (slot < 0 && dx * dx + dy * dy <= 26 * 26) { callWaveNow(); return; }
    if (slot < 0) return;
    play.sel = slot;
    CW.sfx("ui");
    var tower = towerAt(slot);
    if (tower) play.overlay = { kind: "tower", slot: slot, row: 0 };
    else play.overlay = { kind: "build", slot: slot, card: 0 };
  }
  function updateSlotPreview() {
    var p = game.pointer;
    if (p.pressed) {
      play.previewSlot = -1;
      if (!play.overlay && worldTap() && p.y >= 24 && p.y < BAR_Y) {
        play.previewSlot = slotAt(p.x, p.y);
      }
    }
    if (p.released) play.previewSlot = -1;
  }
  function moveSel(dir) {
    var s = selPos(play.sel);
    var best = -1e9, bestScore = 1e9;
    var slots = mapSlots();
    for (var i = CLOCK_SEL; i < slots.length; i++) {
      if (i === -1) continue;
      var q = selPos(i), dc = q[0] - s[0], dr = q[1] - s[1];
      var primary = dir === "left" ? -dc : dir === "right" ? dc : dir === "up" ? -dr : dr;
      if (primary <= 0) continue;
      var lateral = (dir === "left" || dir === "right") ? Math.abs(dr) : Math.abs(dc);
      var score = primary + lateral * 2.4;
      if (primary === 1 && lateral === 0) score -= 0.4;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best !== -1e9 && best !== play.sel) { play.sel = best; CW.sfx("ui"); }
  }

  function playEnter() {
    var st = CW.state;
    if (!st) { api.toTitle(); return; }
    play.state = st;
    play.sel = Math.min(DEFAULT_SLOT, Math.max(0, mapSlots().length - 1));
    play.overlay = null;
    play.previewSlot = -1;
    play.resultSent = false;
    play.hitStop = 0; play.slowT = 0; play.slowFlip = 0;
    play.bossShakeT = 0; play.cannonShakeT = 0; play.crackT = 0;
    play.banner = null; play.brief = null; play.toast = null; play.toastT = 0;
    play.tip = null; play.tipShown = false;
    parts = []; coins = []; pulses = []; muzzles = []; blocks = []; blockAt = {};
    play.speed = api.settings.speed >= 2 ? 2 : 1;
    play.waveStartAt = st.time;
    CW.waveSnap = TD.snapshot(st);
    play.hintT = (st.stats.played < 2) ? 4.5 : 0;
    play.notice = CW.loadError || null;
    play.noticeT = play.notice ? 4.5 : 0;
    CW.loadError = null;
    armPlayBack();
    CW.music(trackFor(st));
  }
  function armPlayBack() { CW.leave(openPause, guardText()); }

  function playUpdate(dt) {
    if (!play.state || play.resultSent) return;
    var st = play.state;
    if (play.brief) {
      if (game.pressed("a") || game.pressed("start") || game.pressed("b") || worldTap()) {
        play.brief = null; CW.sfx("ui");
      }
      return;
    }
    updateSlotPreview();
    play.time += dt;
    if (play.hintT > 0) play.hintT -= dt;
    if (play.noticeT > 0) play.noticeT -= dt;
    if (play.toastT > 0) play.toastT -= dt;
    if (play.banner) { play.banner.t += dt; if (play.banner.t >= play.banner.dur) play.banner = null; }
    if (play.tip && !play.brief && !play.overlay) { play.tip.t += dt; if (play.tip.t >= play.tip.dur) play.tip = null; }
    if (play.crackT > 0) play.crackT -= dt;
    if (play.cannonShakeT > 0) play.cannonShakeT -= dt;

    var info = TD.waveInfo(st);
    if (info.phase === "won") { openResults("won"); return; }
    if (info.phase === "lost") { openResults("lost"); return; }

    /* a sheet or a tower panel is open: the clock, the wave and the enemies hold still until it closes */
    var frozen = !!play.overlay;
    var doStep = !frozen;
    if (doStep && play.hitStop > 0) { play.hitStop -= dt; doStep = false; }
    if (doStep && play.slowT > 0) {
      /* clamp at 0: a slowT left a hair below 0 kept "!play.slowT" false, and with it SELECT's
         speed off for the rest of the run after the first boss fell */
      play.slowT = Math.max(0, play.slowT - dt);
      play.slowFlip = (play.slowFlip + 1) % 2;
      doStep = play.slowFlip === 0;
    }
    if (doStep) {
      var n = (play.slowT <= 0 && play.speed > 1) ? play.speed : 1;
      for (var i = 0; i < n; i++) {
        if (play.resultSent) break;
        stepOnce();
        if (!play.state) break;
        if (play.brief) break;
        var ph = play.state.phase;
        if (ph === "won" || ph === "lost") break;
      }
    }
    if (play.resultSent) return;

    if (play.overlay) overlayInput(); else playInput();

    /* the boss's weight: a small shake for every step it takes */
    if (play.bossShakeT > 0) play.bossShakeT -= dt;
    if (!frozen && firstBoss() && TD.waveInfo(play.state).phase === "wave" && play.bossShakeT <= 0) {
      shake(1, 0.08);
      play.bossShakeT = 0.5;
    }

    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 26 * dt; p.vx *= 0.985;
      if (p.t >= p.life) parts.splice(i, 1);
    }
    for (i = coins.length - 1; i >= 0; i--) { coins[i].t += dt; if (coins[i].t >= coins[i].dur) coins.splice(i, 1); }
    for (i = pulses.length - 1; i >= 0; i--) { pulses[i].t += dt; if (pulses[i].t >= pulses[i].dur) pulses.splice(i, 1); }
    for (i = muzzles.length - 1; i >= 0; i--) { muzzles[i].t += dt; if (muzzles[i].t >= muzzles[i].dur) muzzles.splice(i, 1); }
    for (i = blocks.length - 1; i >= 0; i--) { blocks[i].t += dt; blocks[i].y -= 10 * dt; if (blocks[i].t >= 0.6) blocks.splice(i, 1); }
  }

  var pathLenCache = {}, airPathLenCache = {};
  function pathLength(mapId) {
    mapId = mapId || (play.state && play.state.mapId) || "floor";
    if (pathLenCache[mapId] != null) return pathLenCache[mapId];
    var map = cfg.maps[mapId] || cfg.maps.floor, segs = map.path || [], total = 0;
    for (var i = 0; i < segs.length; i++) {
      total += (Math.abs(segs[i][2] - segs[i][0]) + Math.abs(segs[i][3] - segs[i][1])) * TS;
    }
    /* each segment's delta misses the cell it starts on; the joins add them back */
    pathLenCache[mapId] = total ? total + (segs.length - 1) * TS : 704;
    return pathLenCache[mapId];
  }
  function airPathLength(mapId) {
    mapId = mapId || (play.state && play.state.mapId) || "floor";
    if (airPathLenCache[mapId] != null) return airPathLenCache[mapId];
    var map = cfg.maps[mapId] || cfg.maps.floor, segs = map.air || [], total = 0;
    for (var i = 0; i < segs.length; i++) {
      total += (Math.abs(segs[i][2] - segs[i][0]) + Math.abs(segs[i][3] - segs[i][1])) * TS;
    }
    airPathLenCache[mapId] = total ? total + (segs.length - 1) * TS : pathLength(mapId);
    return airPathLenCache[mapId];
  }
  /* How long this wave should take: its longest spawn run plus that kind's walk down the road.
     The clock's long hand is an estimate, not a timer the simulation reads back. */
  function waveDuration(st) {
    var waves = TD.wavesFor(cfg, st.mapId), written = waves.length, index = st.wave | 0;
    var groups = TD.waveGroups(st, index);
    if (!groups.length) return 30;
    var n = index < written ? 0 : index + 1 - written;
    var spdMul = n > 0 ? 1 + cfg.endless.speed * n : 1;
    var groundLen = pathLength(st.mapId), longest = 0, i;
    for (i = 0; i < groups.length; i++) {
      var g = groups[i], def = cfg.enemies[g.enemy];
      if (!def || !def.speed) continue;
      var len = def.fly ? airPathLength(st.mapId) : groundLen;
      var t = (g.delay || 0) + Math.max(0, (g.count || 1) - 1) * (g.gap || 0) + len / (def.speed * spdMul);
      if (t > longest) longest = t;
    }
    if (n > 0 && n % cfg.endless.bossEvery === 0) {
      var bossSpeed = Infinity;
      ["boss1", "boss2", "boss3"].forEach(function (id) {
        if (cfg.enemies[id] && cfg.enemies[id].speed < bossSpeed) bossSpeed = cfg.enemies[id].speed;
      });
      if (isFinite(bossSpeed)) longest = Math.max(longest, groundLen / (bossSpeed * spdMul) + 1);
    }
    return Math.max(8, longest + 2);
  }
  function clockProgress() {
    var st = play.state;
    if (!st) return 0;
    if (st.phase === "between") {
      var waves = TD.wavesFor(cfg, st.mapId);
      var w = waves[st.wave] || waves[waves.length - 1];
      var gap = (w && w.gap) || cfg.start.waveGap;
      /* the gap winds the hand backwards to 12 (design §3.2) */
      return Math.min(1, Math.max(0, st.nextIn / gap));
    }
    if (st.phase === "wave") {
      var elapsed = Math.max(0, st.time - play.waveStartAt);
      var duration = waveDuration(st);
      var progress = Math.min(1, Math.max(0, elapsed / duration));
      if (st.rewindFor > 0) {
        var rewindSecs = cfg.rewind.secs;
        var rewound = (rewindSecs - st.rewindFor) / rewindSecs;
        /* one whole turn back over the rewind: the hand ends where the wave's time puts it, so it never jumps */
        progress -= rewound;
      }
      return progress;
    }
    return 0;
  }
  function selectedRange() {
    if (!play.state) return 0;
    if (play.overlay) {
      if (play.overlay.kind === "build") {
        var def = towerDef(TOWER_IDS[play.overlay.card]);
        return def ? levelOf(def, 1).range : 0;
      }
      var tw = towerAt(play.overlay.slot);
      return tw ? levelOf(towerDef(tw.id), tw.level).range : 0;
    }
    var at = towerAt(play.sel);
    return at ? levelOf(towerDef(at.id), at.level).range : 0;
  }

  var sparrowWaveCache = {};
  function firstSparrowWave(mapId) {
    if (sparrowWaveCache[mapId] != null) return sparrowWaveCache[mapId];
    var waves = TD.wavesFor(cfg, mapId);
    sparrowWaveCache[mapId] = -1;
    for (var wi = 0; wi < waves.length; wi++) {
      var groups = waves[wi].groups || [];
      for (var gi = 0; gi < groups.length; gi++) {
        if (groups[gi].enemy === "sparrow") { sparrowWaveCache[mapId] = wi; return wi; }
      }
    }
    return sparrowWaveCache[mapId];
  }

  function drawAirRoute(g) {
    var map = activeMap(), segs = map && map.air;
    var firstBird = firstSparrowWave(play.state.mapId);
    if (!segs || firstBird < 0 || play.state.wave < firstBird - 1) return;
    var cells = [], i, j;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i], dx = s[2] === s[0] ? 0 : (s[2] > s[0] ? 1 : -1);
      var dy = s[3] === s[1] ? 0 : (s[3] > s[1] ? 1 : -1);
      var n = Math.max(Math.abs(s[2] - s[0]), Math.abs(s[3] - s[1]));
      for (j = 0; j <= n; j++) {
        var cell = [s[0] + dx * j, s[1] + dy * j];
        if (cells.length) {
          var last = cells[cells.length - 1];
          if (last[0] === cell[0] && last[1] === cell[1]) continue;
        }
        cells.push(cell);
      }
    }
    var carry = 0;
    for (i = 1; i < cells.length; i++) {
      var x0 = cells[i - 1][0] * TS + TS / 2, y0 = PY + cells[i - 1][1] * TS + TS / 2;
      var x1 = cells[i][0] * TS + TS / 2, y1 = PY + cells[i][1] * TS + TS / 2;
      var dx2 = x1 - x0, dy2 = y1 - y0, len = Math.sqrt(dx2 * dx2 + dy2 * dy2);
      var at = carry ? 3.5 - carry : 0;
      for (; at <= len; at += 3.5) g.pixel(Math.round(x0 + dx2 * at / len), Math.round(y0 + dy2 * at / len), 1);
      carry = len - (at - 3.5);
      if (carry < 0 || carry >= 3.5) carry = 0;
    }
  }

  function drawPlay(g) {
    if (!play.state) { CW.drawTitleBackdrop(g); return; }
    var st = play.state, info = TD.waveInfo(st), i;
    g.clear(g.INK);
    g.sprite(ART.floor(st.mapId), 0, PY);
    drawAirRoute(g);
    for (i = 0; i < st.enemies.length; i++) {
      var marshal = st.enemies[i], march = cfg.enemies[marshal.id].march;
      if (!marshal.dead && march) {
        drawRing(g, marshal.x, marshal.y, march.radius, Math.floor(st.time * 2 + marshal.uid) % 2 ? 1 : 2);
      }
    }

    /* the selected slot and the range it would cover, under the actors */
    for (i = 0; i < pulses.length; i++) {
      var pu = pulses[i], k = pu.t / pu.dur;
      drawRing(g, pu.x, pu.y, Math.max(2, pu.r * easeOut(k)), Math.round(k * 2) < 2 ? 3 : 2);
    }
    var focus = play.previewSlot >= 0 ? play.previewSlot : (play.overlay ? play.overlay.slot : play.sel);
    if (focus === CLOCK_SEL) {
      g.circle(104, 48, 26, 3, false);
      g.circle(104, 48, 27, 0, false);
    } else {
      var fp = slotPoint(focus);
      g.circle(fp.x, fp.y, 8, 3, false);
      g.circle(fp.x, fp.y, 9, 0, false);
    }
    var range = selectedRange();
    if (range > 0) drawRing(g, fp.x, fp.y, range, 3);

    ART.clock(g, st, clockProgress(), {});
    /* A small brass charge indicator sits just below the clock's rim. While a wave runs and the charge is
       ready, it blinks once a second and the rim gives a short paper pulse every 2 s: the clock asks to be tapped. */
    var ready = st.rewindReady && info.phase === "wave";
    g.circle(104, 75, 2, !st.rewindReady ? 0 : ready && Math.floor(st.time) % 2 ? 3 : 2, true);
    if (ready && st.time % 2 < 0.35) {
      var pr = st.time % 2 / 0.35;
      g.circle(104, 48, 25 + Math.round(pr * 3), pr < 0.6 ? 3 : 2, false);
    }

    function drawEnemy(en, x, foot) {
      var edef = cfg.enemies[en.id];
      var frame = Math.floor(st.time * 6 + en.uid) % 4;
      ART.enemy(g, en.id, frame, x, foot, {
        flash: en.hitFlash > 0,
        slow: en.slowFor > 0
      });
      if (edef.boss) {
        var bw = 18, bx = Math.round(x - bw / 2), by = Math.round(foot - 30);
        if (en.hp < en.maxHp) {
          g.rect(bx, by, bw, 2, 0);
          g.rect(bx, by, Math.max(1, Math.round(bw * en.hp / en.maxHp)), 2, 3);
        }
      } else if (en.hp < en.maxHp) {
        var w2 = 10, x2 = Math.round(x - w2 / 2), y2 = Math.round(foot - 15);
        g.rect(x2, y2, w2, 2, 0);
        g.rect(x2, y2, Math.max(1, Math.round(w2 * en.hp / en.maxHp)), 2, 3);
      }
      if (en.stunFor > 0) g.dither(Math.round(x) - 4, Math.round(foot) - 2, 9, 2, 2, 2);
    }

    /* Walkers and towers share the ground's foot-line; fliers are composited above them. */
    var list = [];
    for (i = 0; i < st.towers.length; i++) {
      var tw = st.towers[i], tp = slotPoint(tw.slot);
      list.push({ y: tp.y, tower: tw, x: tp.x, foot: tp.y });
    }
    for (i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (e.dead || e.fly) continue;
      list.push({ y: e.y, enemy: e, x: e.x, foot: e.y });
    }
    list.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < list.length; i++) {
      var it = list[i];
      if (it.tower) {
        var t2 = it.tower;
        ART.tower(g, t2.id, t2.level, Math.floor(st.time * 4 + t2.slot), it.x, it.foot, { dim: t2.disabledFor > 0 });
      } else {
        drawEnemy(it.enemy, it.x, it.foot);
      }
    }
    for (i = 0; i < st.enemies.length; i++) {
      var flier = st.enemies[i];
      if (flier.dead || !flier.fly) continue;
      /* A single dark row reads as a small floor shadow, three pixels below flight. */
      for (var shx = -2; shx <= 2; shx++) g.pixel(Math.round(flier.x) + shx, Math.round(flier.y) + 3, 0);
      drawEnemy(flier, flier.x, flier.y);
    }

    for (i = 0; i < st.shots.length; i++) {
      var sh = st.shots[i];
      if (sh.dead) continue;
      var k2 = clamp(sh.t / sh.dur, 0, 1);
      var sx = sh.x + (sh.tx - sh.x) * k2, sy = sh.y + (sh.ty - sh.y) * k2;
      var kind = sh.kind === "splash" ? "cannon" : sh.kind === "pierce" ? "bolt" : "gear";
      ART.shot(g, kind, sx, sy, Math.atan2(sh.ty - sh.y, sh.tx - sh.x), Math.floor(st.time * 20));
    }
    for (i = 0; i < muzzles.length; i++) {
      var m = muzzles[i];
      ART.muzzle(g, m.kind, m.x, m.y, m.tx, m.ty, Math.floor(m.t / 0.04) % 3);
    }
    for (i = 0; i < parts.length; i++) {
      var pt = parts[i];
      if (pt.kind === "spark") ART.fx(g, "spark", Math.floor(pt.t * 30) % 3, pt.x, pt.y, { tone: pt.tone });
      else if (pt.kind === "smoke") ART.fx(g, "smoke", Math.floor(pt.t * 20) % 3, pt.x, pt.y, { tone: pt.tone });
      else g.pixel(pt.x, pt.y, pt.tone);
    }
    for (i = 0; i < blocks.length; i++) {
      var bk = blocks[i], bw = g.measure(t("挡", "block")) + 4;
      g.rect(Math.round(bk.x - bw / 2), Math.round(bk.y) - 1, bw, 13, 0);
      g.text(t("挡", "block"), Math.round(bk.x), Math.round(bk.y), { align: "center", color: 3 });
    }
    for (i = 0; i < coins.length; i++) {
      var c = coins[i], ck = c.t / c.dur;
      var cx = c.x + (128 - c.x) * ck;
      var cy = c.y + (10 - c.y) * ck - Math.sin(ck * Math.PI) * 26;
      ART.fx(g, "coin", Math.floor(c.t * 20) % 3, cx, cy, {});
    }
    if (play.crackT > 0) {
      var f = Math.floor(play.crackT * 20) % 2;
      ART.fx(g, "crack", f, 104, 48, {});
    }

    /* the boss's next trick, telegraphed at the last half second */
    for (i = 0; i < st.enemies.length; i++) {
      var be = st.enemies[i];
      if (be.dead) continue;
      var bd = cfg.enemies[be.id];
      if (bd.boss && bd.ability && be.abilityCd > 0 && be.abilityCd <= 0.5) {
        drawRing(g, be.x, be.y, bd.ability.radius, 2);
      }
    }

    drawHUD(g);
    drawBar(g);
    if (play.brief) { drawBrief(g); return; }
    if (play.hintT > 0 && !play.overlay && !(play.notice && play.noticeT > 0)) drawHint(g);
    if (play.notice && play.noticeT > 0) drawNotice(g);
    drawOverlay(g);
    drawBanner(g);
    if (play.tip && play.tip.t > 0 && !play.overlay) drawTip(g);
    if (play.toast && play.toastT > 0) drawToast(g);
  }

  /* ---------------- HUD, bar, overlays, banners ---------------- */
  function drawHUD(g) {
    var st = play.state, info = TD.waveInfo(st), i;
    g.rect(0, 0, W, HUD_H, 0);
    g.rect(0, HUD_H - 1, W, 1, 2);
    g.text(info.total == null ? t("波 {n}", "wave {n}", { n: info.no })
      : t("波 {n}/{d}", "wave {n}/{d}", { n: info.no, d: info.total }), 4, 3, { color: 3 });
    ART.icon(g, "clock", 82, 7, 3);
    g.text(String(st.lives), 92, 3, { color: 3 });
    ART.icon(g, "coin", 116, 7, 3);
    g.text(String(st.gold), 126, 3, { color: 3 });
    if (play.overlay) g.text(t("暂停", "PAUSED"), 200, 3, { align: "right", color: 3 });
    else g.text("×" + play.speed, 200, 3, { align: "right", color: 3 });
    /* the boss's health, in the 2 px rule under the HUD */
    var boss = firstBoss();
    if (boss) {
      g.rect(0, 22, W, 2, 0);
      g.rect(0, 22, Math.max(1, Math.round(W * clamp(boss.hp / boss.maxHp, 0, 1))), 2, 3);
    }
    if (info.phase === "between" && info.nextIn > 0 && play.hintT <= 0 && !play.overlay) {
      var cd = t("START {n}", "START {n}", { n: Math.ceil(info.nextIn) });
      var cw = g.measure(cd) + 10;
      g.rect(104 - cw / 2, 200, cw, 14, 0);
      g.text(cd, 104, 201, { align: "center", color: 3 });
    }
  }
  function drawBar(g) {
    var st = play.state, i;
    g.rect(0, BAR_Y, W, H - BAR_Y, 0);
    g.rect(0, BAR_Y, W, 1, 2);
    var selectedId = null, tw = towerAt(play.sel);
    if (tw) selectedId = tw.id;
    for (i = 0; i < TOWER_IDS.length; i++) {
      var id = TOWER_IDS[i], def = towerDef(id);
      var x = 4 + i * 50, y = BAR_Y + 2, w = 48, h = 20;
      var locked = st.wave + 1 < def.unlockWave;
      var on = id === selectedId;
      var poor = locked || st.gold < def.cost;
      if (on) g.rect(x, y, w, h, 3); else g.frame(x, y, w, h, 1);
      var col = on ? 0 : 3;
      ART.towerStamp(g, id, x + 3, y + 5, 0.5, { tone: poor ? 1 : (on ? 0 : 3), dither: poor });
      g.text(String(def.cost), x + 16, y + 5, { color: col });
      if (locked) ART.icon(g, "lock", x + 38, y + 6, on ? 0 : 2);
    }
  }
  function drawOverlay(g) {
    var o = play.overlay;
    if (!o) return;
    if (o.kind === "build") drawBuildSheet(g, o);
    else drawTowerPanel(g, o);
  }
  function drawBuildSheet(g, o) {
    var st = play.state, cards = cardRects(), i;
    var cur = towerDef(TOWER_IDS[o.card]);
    g.rect(0, 122, W, 12, 0);
    g.text(T(cur.name) + t("　射程 {r}", "  Range {r}", { r: levelOf(cur, 1).range }), 6, 123, { color: 3 });
    g.text(t("A 建  B 关", "A build  B close"), 202, 123, { align: "right", color: 3 });
    g.rect(0, 134, W, H - 134, 0);
    g.rect(0, 134, W, 1, 2);
    for (i = 0; i < cards.length; i++) {
      var r = cards[i], id = TOWER_IDS[i], def = towerDef(id);
      var locked = st.wave + 1 < def.unlockWave;
      var on = o.card === i;
      var bg = on ? 0 : 3;
      var fg = on ? 3 : 0;
      g.rect(r.x, r.y, r.w, r.h, bg);
      g.frame(r.x, r.y, r.w, r.h, on ? 3 : (locked ? 1 : 0));
      if (on) g.rect(r.x + 1, r.y + 1, 42, 46, 3);
      ART.towerStamp(g, id, r.x + 2, r.y + 2, 2, { tone: locked ? 1 : null });
      g.text(T(def.name), r.x + 45, r.y + 4, { color: fg });
      var role = def.kind === "single" ? t("单体", "Single")
        : def.kind === "splash" ? t("范围", "Splash")
        : def.kind === "pulse" ? t("减速", "Slow") : t("穿透", "Pierce");
      g.text(role, r.x + 45, r.y + 18, { color: fg });
      if (locked) {
        g.text(t("第 {n} 波", "Wave {n}", { n: def.unlockWave }), r.x + 45, r.y + 33, { color: fg });
      } else {
        var poor = st.gold < def.cost;
        ART.icon(g, "coin", r.x + 45, r.y + 34, poor ? 1 : fg);
        g.text(String(def.cost), r.x + 56, r.y + 33, { color: poor ? 1 : fg });
      }
    }
  }
  function drawTowerPanel(g, o) {
    var st = play.state, tw = towerAt(o.slot);
    if (!tw) { play.overlay = null; return; }
    var def = towerDef(tw.id), L = levelOf(def, tw.level);
    var rows = panelRects(), i;
    g.rect(30, 56, 148, 144, 0);
    g.frame(30, 56, 148, 144, 3);
    var special = def.kind === "splash" ? t("范围 {s}", "Splash {s}", { s: L.splash })
      : def.kind === "pulse" ? t("减速 {s}%", "Slow {s}%", { s: Math.round((1 - L.slow) * 100) })
      : def.kind === "pierce" ? t("穿透 {p}", "Pierce {p}", { p: L.pierce }) : "";
    var header = T(def.name) + t(" 第 {n} 级", " Level {n}", { n: tw.level });
    if (special) header += " " + special;
    g.text(header, 35, 62, { color: 3 });
    g.text(t("伤害 {d}  射程 {r}", "Damage {d}  Range {r}", { d: dmgText(L), r: L.range }), 36, 78, { color: 3 });
    var nextLine = tw.level < 3
      ? t("升级后 伤害 {d} 射程 {r}", "Next: Damage {d} Range {r}", { d: dmgText(levelOf(def, tw.level + 1)), r: levelOf(def, tw.level + 1).range })
      : t("已经满级", "Maximum level");
    g.text(nextLine, 31, 92, { color: 3 });
    var upPrice = tw.level < 3 ? def.upgrade[tw.level - 1] : 0;
    var sellValue = Math.floor((def.cost + (tw.level > 1 ? def.upgrade[0] : 0) + (tw.level > 2 ? def.upgrade[1] : 0)) * 0.7);
    var labels = [
      tw.level < 3 ? t("升级", "Upgrade") : t("满级", "Max"),
      t("卖出", "Sell")
    ];
    var values = [tw.level < 3 ? upPrice + "g" : "-", "+" + sellValue + "g"];
    for (i = 0; i < rows.length; i++) {
      var r = rows[i], on = o.row === i;
      g.rect(r.x, r.y, r.w, r.h, on ? 3 : 0);
      g.frame(r.x, r.y, r.w, r.h, on ? 3 : 1);
      g.text(labels[i], r.x + 6, r.y + 10, { color: on ? 0 : 3 });
      g.text(values[i], r.x + r.w - 6, r.y + 10, { align: "right", color: on ? 0 : 3 });
    }
    g.text(t("A 确认   B 关闭", "A choose   B close"), 104, 182, { align: "center", color: 3 });
  }
  function drawBrief(g) {
    var b = play.brief;
    if (!b) return;
    g.dither(0, 0, W, H, 0, 2);
    g.window(10, 62, 188, 124);
    g.text(b.title, 16, 70, { color: 0 });
    var y = 88;
    for (var i = 0; i < b.lines.length; i++) {
      var lines = g.wrap(b.lines[i], 176);
      for (var j = 0; j < lines.length; j++) { g.text(lines[j], 16, y, { color: 0 }); y += 14; }
      y += 2;
    }
    g.text(t("A 开始   B 跳过", "A start   B skip"), 104, 172, { align: "center", color: 0 });
  }
  function drawBanner(g) {
    var b = play.banner;
    if (!b) return;
    var k = clamp(b.t / 0.22, 0, 1), fade = clamp((b.dur - b.t) / 0.3, 0, 1);
    var off = Math.round((1 - easeOut(k)) * W);
    g.rect(0, 92, W, 30, 0);
    g.rect(0, 92, W, 1, 2);
    g.rect(0, 121, W, 1, 2);
    if (fade < 0.5) g.dither(0, 93, W, 28, 0, 2);
    g.text(b.text, 104 - off, 96, { align: "center", color: 3 });
    if (b.sub) g.text(b.sub, 104 + off, 109, { align: "center", color: 3 });
  }
  function drawHint(g) {
    /* the keys ride in the bottom bar for the first seconds: the board, and the door at the bottom of it, stay clear */
    var lines = [t("方向选槽  A建造  START开波", "Arrows, A build, START wave"),
      t("波中点钟或选钟按A：拨钟", "In a wave, clock + A: rewind")];
    g.rect(0, BAR_Y, W, H - BAR_Y, 0);
    g.rect(0, BAR_Y, W, 1, 2);
    g.text(lines[0], 104, BAR_Y + 1, { align: "center", color: 3 });
    g.text(lines[1], 104, BAR_Y + 11, { align: "center", color: 3 });
  }
  function drawNotice(g) {
    if (!play.notice) return;
    var lines = g.wrap(play.notice, W - 16);
    var h = lines.length * 14 + 6;
    g.rect(4, 150, W - 8, h, 0);
    g.frame(4, 150, W - 8, h, 3);
    for (var i = 0; i < lines.length; i++) g.text(lines[i], 8, 153 + i * 14, { color: 3 });
  }
  /* the first-wave tip: a box under the clock with a notch pointing up at it */
  function drawTip(g) {
    var text = t("点钟面：拨钟，敌人慢 3 秒", "Tap the clock: rewind, 3 s slow");
    var w = Math.min(W - 4, g.measure(text) + 10), x = Math.round(104 - w / 2), y = 82;
    g.rect(x, y, w, 15, 0);
    g.frame(x, y, w, 15, 3);
    g.rect(102, 79, 5, 3, 0);
    g.rect(103, 78, 3, 1, 0);
    g.text(text, 104, y + 2, { align: "center", color: 3 });
  }
  function drawToast(g) {
    if (!play.toast) return;
    var w = Math.min(W - 8, g.measure(play.toast) + 10);
    var y = play.overlay ? 124 : 201;
    g.rect(104 - w / 2, y, w, 14, 0);
    g.text(play.toast, 104, y + 1, { align: "center", color: 3 });
  }

  /* ---------------- pause ---------------- */
  var pauseSel = 0;
  function pauseToTitle() {
    saveForPause();
    play.overlay = null;
    api.toTitle();
  }
  function saveForPause() {
    if (!api || !api.canSave() || !play.state) return;
    var snap = play.state.phase === "wave" ? CW.waveSnap : TD.snapshot(play.state);
    if (snap) api.saveRun(snap);
  }
  function pauseEnter() {
    pauseSel = 0;
    CW.leave(pauseToTitle, api.canSave() ? null : guardText());
  }
  function pauseExit() { if (play.state) armPlayBack(); }
  function pauseRows() { return [76, 110, 144, 178]; }
  var PAUSE_ROW_H = 34;
  function pauseUpdate() {
    if (game.pressed("b") || game.pressed("start")) { CW.sfx("ui"); game.pop(); return; }
    if (game.pressed("up")) { pauseSel = (pauseSel + 3) % 4; CW.sfx("ui"); }
    if (game.pressed("down")) { pauseSel = (pauseSel + 1) % 4; CW.sfx("ui"); }
    var hit = -1;
    if (worldTap()) {
      var p = game.pointer;
      if (p.x < 44 || p.x >= 164) return;
      for (var i = 0; i < 4; i++) if (p.y >= pauseRows()[i] && p.y < pauseRows()[i] + PAUSE_ROW_H) hit = i;
      if (hit < 0) return;
      pauseSel = hit;
    }
    if (game.pressed("a") || hit >= 0) {
      CW.sfx("ui");
      if (pauseSel === 0) { game.pop(); return; }
      if (pauseSel === 1) { game.push("help", { from: "pause" }); return; }
      if (pauseSel === 2) {
        var backGuard = api.canSave() ? null : guardText();
        CW.confirm(t("重新开始这一局？", "Start this run over?"), t("重开", "Restart"), t("再想想", "Not yet"), guardText(), function () {
          CW.leave(pauseToTitle, backGuard);
        }).then(function (yes) {
          if (yes === 0) api.startRun(play.state && play.state.endless, play.state && play.state.mapId);
        });
        return;
      }
      pauseToTitle();
    }
  }
  function pauseDraw(g) {
    g.dither(0, 0, W, H, 0, 3);
    g.rect(44, 50, 120, 164, 0);
    g.frame(44, 50, 120, 164, 3);
    g.text(t("暂停", "PAUSED"), 104, 56, { align: "center", color: 3 });
    var items = [t("继续", "Resume"), t("玩法", "How to play"), t("重新开始", "Restart"), t("回标题", "Title")];
    var ys = pauseRows();
    for (var i = 0; i < 4; i++) {
      var y = ys[i], on = i === pauseSel;
      if (on) g.rect(50, y, 108, PAUSE_ROW_H, 3);
      else g.frame(50, y, 108, PAUSE_ROW_H, 1);
      g.text(items[i], 104, y + 11, { align: "center", color: on ? 0 : 3 });
    }
    g.rect(0, 214, W, 18, 0);
    g.text(t("B/START 继续   返回键 标题", "B/START resume   back title"), 104, 218, { align: "center", color: 3 });
  }

  /* ---------------- help ---------------- */
  var helpPage = 0, helpFrom = "title";
  function helpClose() {
    /* UI.md 8.1: a non-main screen's ◂ goes straight to the title, closing whatever is open.
       Only the pause menu's run needs a save first; help opened from the title has no run to write. */
    if (helpFrom === "pause") saveForPause();
    api.toTitle();
  }
  function helpEnter(args) {
    helpPage = 0;
    helpFrom = (args && args.from) || "title";
    if (api && api.helpSeen) api.helpSeen();
    CW.leave(helpClose, null);
  }
  function helpExit() {
    if (helpFrom === "pause" && CW.scenes.pause && game.top() === CW.scenes.pause) {
      CW.leave(pauseToTitle, api.canSave() ? null : guardText());
    }
  }
  function helpUpdate() {
    if (game.pressed("b")) { CW.sfx("ui"); if (helpFrom === "pause") game.pop(); else api.toTitle(); return; }
    if (game.pressed("a") || game.pressed("left") || game.pressed("right")) {
      helpPage = (helpPage + 1) % 2; CW.sfx("ui"); return;
    }
    if (worldTap()) { helpPage = (helpPage + 1) % 2; CW.sfx("ui"); }
  }
  function helpPages() {
    return [
      {
        title: t("塔与经济", "Towers & gold"),
        lines: [
          t("齿轮 20：快速单体，起手便宜。", "Gear 20: fast, single target, cheap first."),
          t("蒸汽炮 35：范围伤害，清群，会震屏。", "Steam 35: splash damage for crowds."),
          t("钟摆 30：减速；三级还能定身。", "Swing 30: slows; level 3 stuns."),
          t("弩箭 40：直线穿透，克制铁皮。", "Bolt 40: pierces a line, good on armor."),
          t("击杀与清波得金币；升级花 80%，卖出退 70%。", "Kills and clears pay gold; upgrades cost 80%, selling returns 70%."),
          t("漏一只灭一格；漏 Boss 灭三格。", "A leak costs one tick; a boss costs three.")
        ]
      },
      {
        title: t("键位与波次", "Keys & waves"),
        lines: [
          t("方向选槽，A 建造或查看。", "Arrows pick; A builds."),
          t("空槽选卡；有塔可升级。", "Empty builds; towers upgrade or sell."),
          t("面板打开时暂停，关上继续。", "Panels pause; closing resumes."),
          t("START 或点钟提前开波，换金币。", "START or the clock calls early for gold."),
          t("波中点钟，或方向键选中钟按 A：拨钟，敌人慢 3 秒，每波一次。", "In a wave, tap the clock or pick it and press A: rewind slows enemies 3 s, once per wave."),
          t("波中 START 或返回键暂停。", "In a wave START or back pauses."),
          t("SELECT 倍速（×1/×2）。", "SELECT speed (×1/×2)."),
          t("第五、十、十五波是 Boss。", "Waves 5, 10, 15 are bosses."),
          t("通关后开无尽：敌人越走越强。", "Clear once for Endless.")
        ]
      }
    ];
  }
  function helpDraw(g) {
    var page = helpPages()[helpPage], i, y = 34;
    g.clear(3);
    g.rect(0, 0, W, 26, 0);
    g.text(page.title, 8, 6, { color: 3 });
    g.text((helpPage + 1) + "/2", 200, 6, { align: "right", color: 3 });
    for (i = 0; i < page.lines.length; i++) {
      var lines = g.wrap(page.lines[i], W - 16);
      for (var j = 0; j < lines.length; j++) { g.text(lines[j], 8, y, { color: 0 }); y += 14; }
      y += 2;
    }
    g.rect(0, 218, W, 22, 0);
    g.text(t("A 翻页   B 返回", "A page   B back"), 104, 222, { align: "center", color: 3 });
  }

  /* ---------------- results ---------------- */
  var resultT = 0, resultData = null;
  function resultsEnter(args) {
    resultData = args || {};
    resultT = 0;
    CW.leave(api.toTitle, null);
    CW.music(null);
  }
  function resultsUpdate(dt) {
    resultT += dt;
    if (resultT < 0.7) return;
    if (game.pressed("a") || game.pressed("start") || (worldTap() && game.pointer.y > 206)) { api.toTitle(); return; }
    if (game.pressed("b")) { api.startRun(!!resultData.endless, resultData.mapId); }
  }
  function resultsDraw(g) {
    var d = resultData || {};
    var win = !!d.win, lines = [], i;
    g.clear(0);
    g.dither(0, 0, W, H, 1, 1);
    ART.clock(g, { lives: win ? 12 : 0 }, win ? (resultT * 1.4) % 1 : 0, { dead: !win });
    var title = win ? t("钟还在走", "THE CLOCK TURNS")
      : d.endless ? t("撑到第 {n} 波", "WAVE {n}", { n: d.waves })
      : t("钟停了", "THE CLOCK STOPPED");
    g.rect(0, 72, W, 16, 0);
    g.text(title, 104, 74, { align: "center", color: 3 });
    lines.push(d.win ? t("通关 {n} 波", "{n} waves cleared", { n: d.total }) : t("到第 {n} 波", "reached wave {n}", { n: d.waves }));
    lines.push(t("击杀 {k}　漏怪 {l}", "kills {k}　leaks {l}", { k: d.kills | 0, l: d.leaks | 0 }));
    lines.push(t("金币 {g}　用时 {t}", "gold {g}　time {t}", { g: d.gold | 0, t: clockText(d.time) }));
    lines.push(t("{map} · 最好 第 {n} 波", "{map} · best wave {n}", { map: d.mapName || "", n: d.endless ? d.bestEndless | 0 : d.bestMap | 0 }));
    for (i = 0; i < lines.length; i++) g.text(lines[i], 104, 96 + i * 15, { align: "center", color: 3 });
    if (d.record && Math.floor(resultT * 3) % 2 === 0) {
      g.rect(54, 160, 100, 16, 3);
      g.text(t("新纪录", "NEW BEST"), 104, 162, { align: "center", color: 0 });
    }
    if (win && !d.endless) drawStars(g, d.stars | 0, 90, 184, 1);
    if (resultT > 0.7) {
      g.text(t("A 回标题", "A title") + "    " + t("B 再来一局", "B again"), 104, 222, { align: "center", color: 3 });
    }
  }

  /* ---------------- confirm ---------------- */
  var confirmSel = 1, confirmData = null;
  function confirmOpen(args) { confirmData = args || {}; confirmSel = 1; }
  function confirmExit() { if (confirmData && confirmData.after) confirmData.after(); }
  function confirmRows() { return [{ x: 40, y: 124, w: 128, h: 34 }, { x: 40, y: 160, w: 128, h: 34 }]; }
  function confirmUpdate() {
    if (game.pressed("b")) { CW.sfx("ui"); game.pop(-1); return; }
    if (game.pressed("left") || game.pressed("right") || game.pressed("up") || game.pressed("down")) {
      confirmSel = 1 - confirmSel; CW.sfx("ui");
    }
    var rows = confirmRows(), hit = -1;
    if (worldTap()) {
      for (var i = 0; i < 2; i++) if (inRect(game.pointer, rows[i])) hit = i;
      if (hit < 0) return;
      confirmSel = hit;
    }
    if (game.pressed("a") || hit >= 0) { CW.sfx("ui"); game.pop(confirmSel); }
  }
  function confirmDraw(g) {
    var d = confirmData || {};
    g.dither(0, 0, W, H, 0, 3);
    g.rect(30, 80, 148, 122, 0);
    g.frame(30, 80, 148, 122, 3);
    var lines = g.wrap(d.text || "", 132), i;
    for (i = 0; i < lines.length && i < 2; i++) g.text(lines[i], 104, 88 + i * 14, { align: "center", color: 3 });
    var labels = [d.yes || t("确定", "Yes"), d.no || t("取消", "No")];
    var rows = confirmRows();
    for (i = 0; i < 2; i++) {
      var on = confirmSel === i;
      g.rect(rows[i].x, rows[i].y, rows[i].w, rows[i].h, on ? 3 : 0);
      g.frame(rows[i].x, rows[i].y, rows[i].w, rows[i].h, on ? 3 : 1);
      g.text(labels[i], 104, rows[i].y + 11, { align: "center", color: on ? 0 : 3 });
    }
  }

  /* three stars in a row from x: earned ones in the icon's own ink and paper, the rest in one dim tone */
  function drawStars(g, n, x, y, dim) {
    for (var i = 0; i < 3; i++) ART.icon(g, "star", x + i * 10, y, i < n ? null : dim);
  }

  /* ---------------- campaign routes: the floor order and its one-at-a-time unlocks ---------------- */
  var mapSelectData = { ids: [], index: 0, endless: false };
  function mapOpen(id) {
    return id === mapSelectData.ids[0] || !!(api.save.unlocked.maps && api.save.unlocked.maps[id]);
  }
  function mapSelectEnter(args) {
    mapSelectData.ids = api.mapIds.slice();
    mapSelectData.endless = !!(args && args.endless);
    mapSelectData.index = 0;
    for (var i = 0; i < mapSelectData.ids.length; i++) {
      if (mapOpen(mapSelectData.ids[i])) mapSelectData.index = i;
    }
    CW.leave(function () { api.toTitle(); }, null);
    CW.music("tick");
  }
  function mapSelectUpdate() {
    var n = mapSelectData.ids.length;
    if (game.pressed("b") || game.pressed("start")) { api.toTitle(); return; }
    if (game.pressed("up") || game.pressed("left")) {
      mapSelectData.index = (mapSelectData.index + n - 1) % n; CW.sfx("ui");
    } else if (game.pressed("down") || game.pressed("right")) {
      mapSelectData.index = (mapSelectData.index + 1) % n; CW.sfx("ui");
    }
    var hit = -1;
    if (worldTap()) {
      for (var i = 0; i < n; i++) {
        var top = 43 + i * 44;
        if (game.pointer.y >= top && game.pointer.y < top + 40) hit = i;
      }
      if (hit < 0) return;
      if (hit !== mapSelectData.index) { mapSelectData.index = hit; CW.sfx("ui"); return; }
    }
    if (game.pressed("a") || hit >= 0) {
      var id = mapSelectData.ids[mapSelectData.index];
      if (!mapOpen(id)) { CW.sfx("err"); return; }
      CW.sfx("ui");
      api.startRun(mapSelectData.endless, id);
    }
  }
  function mapSelectDraw(g) {
    var id = mapSelectData.ids[mapSelectData.index] || "floor";
    var map = cfg.maps[id];
    g.clear(0);
    g.sprite(ART.floor(id), 0, PY);
    g.dither(0, PY, W, PLAY_H, 0, 2);
    g.rect(0, 0, W, 26, 0);
    g.text(mapSelectData.endless ? t("选择无尽路线", "Choose an endless route") : t("修钟：选择楼层", "Repair: choose a floor"), 8, 6, { color: 3 });
    for (var i = 0; i < mapSelectData.ids.length; i++) {
      var mapId = mapSelectData.ids[i], def = cfg.maps[mapId], y = 43 + i * 44;
      var selected = i === mapSelectData.index, unlocked = mapOpen(mapId);
      g.rect(8, y, W - 16, 40, selected ? 3 : 0);
      g.frame(8, y, W - 16, 40, selected ? 0 : 1);
      g.text(t("第 {n} 层 · {map}", "{n}. {map}", { n: i + 1, map: def.name[game.lang] || def.name.zh }),
        16, y + 4, { color: selected ? 0 : 3 });
      var detail = unlocked
        ? (api.save.best.maps[mapId] ? t("最好 第 {n} 波", "Best wave {n}", { n: api.save.best.maps[mapId] }) : t("尚未守过", "Not played yet"))
        : (mapId === "gallery" ? t("先修好主发条", "Fix the mainspring first")
          : t("先修好齿轮传动", "Fix the gear train first"));
      g.text(detail, 16, y + 22, { color: selected ? 1 : 2 });
      if (!unlocked) ART.icon(g, "lock", 183, y + 16, selected ? 0 : 2);
      else drawStars(g, api.save.best.stars[mapId] | 0, 168, y + 5, selected ? 2 : 1);
    }
    g.rect(0, 214, W, 26, 0);
    g.text(t("方向选择  A 进入  B 返回", "Arrows choose  A enter  B back"), 104, 220, { align: "center", color: 3 });
  }

  /* ---------------- the title's quiet backdrop (lo-title covers it) ---------------- */
  CW.drawTitleBackdrop = function (g) {
    g.clear(g.INK);
    if (window.ART) {
      try {
        g.sprite(ART.floor("floor"), 0, PY);
        ART.clock(g, { lives: 12 }, 0.08, {});
      } catch (e) {}
    }
    g.dither(0, 0, W, H, 0, 1);
  };


  /* ---------------- the story before a new run ---------------- */
  var storyPage = 0, storyMapId = "floor";
  function storyPages() {
    if (storyMapId === "gallery") return [
      { title: t("第 2 层 · 齿轮回廊", "2 · Gear Gallery"), lines: [
        t("主发条已上紧，动力送到齿轮回廊。", "The rewound spring sends power into the gear gallery."),
        t("让齿轮重新咬合，动力才能送往擒纵轮。", "Mesh the gears to send power on to the escapement.")
      ] },
      { title: t("巡钟将军", "The Clock Marshal"), lines: [
        t("齿轮幼兽沿旧轨窜来，巡钟将军随军而至。", "Gearlings rush the old track with the Clock Marshal."),
        t("将军会让附近的队伍越走越快。", "The Marshal speeds up nearby enemies.")
      ] },
      { title: t("回廊", "The Gallery"), lines: [
        t("它们要搅乱齿轮，截断送往顶层的动力。", "They aim to jam the gears and cut off the power."),
        t("守住修理进度，让齿轮重新咬合。", "Protect the repair; realign the gear train.")
      ] }
    ];
    if (storyMapId === "escapement") return [
      { title: t("第 3 层 · 擒纵机房", "3 · Escapement Room"), lines: [
        t("动力已抵达顶层，擒纵轮仍然停着。", "Power has reached the top; the escapement is still."),
        t("校好擒纵轮，才能带动表盘和镇上的钟。", "Set it ticking to move the dial and town clocks.")
      ] },
      { title: t("左右夹击", "Two-sided assault"), lines: [
        t("地面兵从右门上来，钟雀从左侧飞来。", "Ground troops enter right; sparrows fly in left."),
        t("第七波两路同时逼近，要两边都防。", "Wave seven attacks from both sides; cover both.")
      ] },
      { title: t("最后的修理", "The final repair"), lines: [
        t("敌人要打乱擒纵轮的节拍，截断最后一程。", "They aim to throw the escapement out of beat."),
        t("守住剩余进度，校好擒纵轮。", "Protect the remaining work; set the escapement.")
      ] }
    ];
    return [
      { title: t("第 1 层 · 钟楼底层", "1 · Clock Floor"), lines: [
        t("钟停了；今夜要从塔底修到塔顶。", "The clock has stopped; tonight we repair it bottom to top."),
        t("先修主发条，再理正齿轮，最后校好擒纵轮。", "First the mainspring, then gears, then the escapement.")
      ] },
      { title: t("锡兵来袭", "Tin soldiers"), lines: [
        t("锡兵正沿楼梯上来，要拆走主发条。", "Tin soldiers climb the stairs to take the mainspring."),
        t("摆好四种守塔装置，别让它们碰到钟心。", "Set the four defenses; keep them from the clock.")
      ] },
      { title: t("十二格", "Twelve Ticks"), lines: [
        t("钟面十二格代表今晚修理的余量。", "The twelve ticks show how much repair remains."),
        t("漏一只敌人少一格，漏一个巨像少三格。", "Each leak costs one; a colossus costs three ticks.")
      ] }
    ];
  }
  function storyEnd() { game.go("play"); }
  function storyEnter(args) {
    storyPage = 0;
    storyMapId = (args && args.mapId) || "floor";
    CW.leave(api.toTitle, null);
    CW.music("tick");
  }
  function storyUpdate() {
    if (game.pressed("b") || game.pressed("select") || game.pressed("start")) { storyEnd(); return; }
    if (game.pressed("a") || worldTap()) {
      if (storyPage < storyPages().length - 1) { storyPage++; CW.sfx("ui"); }
      else storyEnd();
    }
  }
  function storyDraw(g) {
    var pages = storyPages(), pg = pages[storyPage] || pages[0];
    g.clear(0);
    if (window.ART) {
      try { g.sprite(ART.floor(storyMapId), 0, PY); } catch (e) {}
    }
    g.dither(0, PY, W, PLAY_H, 0, 2);
    if (window.ART) {
      try { ART.clock(g, { lives: 12 }, 0.08 + ((game.time * 0.035) % 1), {}); } catch (e) {}
    }
    g.rect(0, 0, W, 22, 0);
    g.rect(0, 21, W, 1, 2);
    g.text(pg.title, 5, 3, { color: 3 });
    g.text((storyPage + 1) + "/" + pages.length, 202, 3, { align: "right", color: 3 });
    g.window(4, 74, W - 8, 136);
    var y = 82;
    for (var i = 0; i < pg.lines.length; i++) {
      var lines = g.wrap(pg.lines[i], W - 20);
      for (var j = 0; j < lines.length; j++) { g.text(lines[j], 8, y, { color: 0 }); y += 14; }
      y += 3;
    }
    g.rect(0, 214, W, 26, 0);
    g.text(t("A 继续   B 跳过", "A next   B skip"), 104, 220, { align: "center", color: 3 });
  }

  /* The short moving-clock interlude is the chapter's final beat before the scorecard. */
  var endingData = null, endingT = 0;
  function endingEnter(args) {
    endingData = (args && args.data) || {};
    endingT = 0;
    CW.leave(function () { game.go("results", endingData); }, null);
    CW.music("hour");
  }
  function endingUpdate(dt) {
    endingT += dt;
    if (endingT < 0.5) return;
    if (game.pressed("a") || game.pressed("start") || worldTap()) { game.go("results", endingData); return; }
    if (game.pressed("b")) { api.toTitle(); }
  }
  function endingDraw(g) {
    var data = endingData || {}, id = data.mapId || "floor", lines;
    if (id === "gallery") lines = [t("错齿的传动轮重新咬合。", "The misaligned gears mesh again."),
      t("动力正送往顶层擒纵机房。", "Power is on its way to the top-floor escapement.")];
    else if (id === "escapement") lines = [t("擒纵轮重新摆动，动力回到表盘。", "The escapement ticks; power reaches the dial again."),
      t("镇上的钟声，终于一座接一座响起。", "Town clocks answer, one by one.")];
    else lines = [t("主发条重新上紧。", "The mainspring is wound again."),
      t("动力正送往二层齿轮传动。", "Power is on its way to the second-floor gear train.")];
    g.clear(0);
    g.dither(0, 0, W, H, 1, 1);
    ART.clock(g, { lives: 12 }, (endingT * 0.16) % 1, {});
    g.rect(0, 73, W, 82, 0);
    g.frame(12, 72, W - 24, 84, 3);
    g.text(t("夜巡记", "NIGHT WATCH"), 104, 82, { align: "center", color: 3 });
    for (var i = 0; i < lines.length; i++) {
      var wrapped = g.wrap(lines[i], W - 24);
      for (var j = 0; j < wrapped.length; j++) g.text(wrapped[j], 12, 108 + i * 20 + j * 13, { color: 3 });
    }
    g.text(t("A 继续", "A continue"), 104, 222, { align: "center", color: 3 });
  }

  /* what the tests read without guessing at private variables */
  CW.playOverlay = function () { return play.overlay; };
  CW.playSel = function () { return play.sel; };
  CW.playBrief = function () { return play.brief; };

  /* ---------------- install: make the scenes, once ---------------- */
  CW.install = function (a) {
    if (game) return;
    api = a; game = a.game; T = a.t;
    CW.game = game;
    CW.confirm = function (text, yes, no, guardText, after) {
      return game.push("confirm", { text: text, yes: yes, no: no, guard: guardText || null, after: after || null });
    };
    CW.chooseMap = function (endless) { game.go("mapSelect", { endless: !!endless }); };
    CW.mapChoices = function () {
      return mapSelectData.ids.map(function (id) { return { id: id, unlocked: mapOpen(id) }; });
    };
    CW.startStory = function (mapId) { game.go("story", { mapId: mapId || "floor" }); };
    CW.scenes.mapSelect = game.scene("mapSelect", {
      enter: mapSelectEnter, update: mapSelectUpdate, draw: mapSelectDraw
    });
    CW.scenes.story = game.scene("story", { enter: storyEnter, update: storyUpdate, draw: storyDraw });
    CW.scenes.ending = game.scene("ending", { enter: endingEnter, update: endingUpdate, draw: endingDraw });
    CW.scenes.play = game.scene("play", { enter: playEnter, update: playUpdate, draw: drawPlay });
    CW.scenes.pause = game.scene("pause", { enter: pauseEnter, exit: pauseExit, update: pauseUpdate, draw: pauseDraw });
    CW.scenes.help = game.scene("help", { enter: helpEnter, exit: helpExit, update: helpUpdate, draw: helpDraw });
    CW.scenes.results = game.scene("results", { enter: resultsEnter, update: resultsUpdate, draw: resultsDraw });
    CW.scenes.confirm = game.scene("confirm", {
      enter: function (args) {
        confirmOpen(args);
        CW.leave(function () { game.pop(-1); }, (args && args.guard) || null);
      },
      exit: confirmExit,
      update: confirmUpdate,
      draw: confirmDraw
    });
  };
})();
