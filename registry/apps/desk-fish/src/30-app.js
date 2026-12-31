/* The app: the title, the tank, the paper sheets, save and load, touch and keys. */
(function () {
  var stage = document.getElementById("stage"), canvas = document.getElementById("screen"), ctx = canvas.getContext("2d", { alpha: false });
  var T = DF.T, S = null, broken = false, screen = "title", menu = null, away = null;
  var panel = null, arrange = false, pulling = false, plantKind = "grass", cursor = -1, downKey = -1, soundOn = true, tip = "", tipLeft = 0;
  var L = null, surf = null, img = null, u32 = null, fitted = "", live = [], world = { schools: {}, time: 0 }, anim = null, wiping = null;
  var last = 0, owed = 0, simmed = 0, savedAt = 0, dirty = false, sipped = 0, amb = "";
  var MAIN = [T.feed, T.change, T.wipe, T.arrange, T.add], DECO = [T.grass, T.fern, T.tall, T.removePlant, T.finish];
  var FRAME = 1 / 30;           /* a tank to look at: thirty pictures a second, and a cooler phone */

  function say(line) { tip = line; tipLeft = 2.6; }
  function sfx(o) { try { PAD.sfx(o); } catch (e) {} }
  function tone(from, to, ms, vol) { sfx({ wave: "triangle", from: from, to: to, ms: ms, attack: 4, decay: ms - 8, vol: vol }); }

  /* ---------- the save ---------- */
  function save() {
    dirty = false; savedAt = Date.now();
    if (broken || !S) return;
    if (screen === "tank") DF.minds.store(live, world);
    /* only what the rules need: positions on the glass and halves of animations stay out */
    var o = {}, k;
    for (k in S) o[k] = S[k];
    o.food = S.food.map(function (p) { return { x: p.x, y: p.y, age: p.age + Math.round((p.lived || 0) * 18000) }; });
    try { Promise.resolve(PAD.save("save", o)).catch(function () {}); } catch (e) {}
  }
  function touchSave() { dirty = true; }

  /* ---------- sound: the filter's water, never a tune ---------- */
  function sound() {
    var key = soundOn && screen === "tank" ? "stream" : "";
    if (key === amb) return;
    amb = key;
    try { if (PAD.ambience) PAD.ambience(key || null, 0.28); } catch (e) {}
  }
  function appMenu() { if (typeof PAD.menu === "function") PAD.menu([{ id: "sound", on: soundOn }]); }

  /* ---------- screens ---------- */
  function title() {
    if (screen === "tank" && S) save();
    screen = "title"; panel = null; arrange = false; cursor = -1; tip = ""; fitted = "";
    canvas.style.width = canvas.style.height = "";
    sound();
    if (typeof PAD.off === "function") PAD.off("back", back);
    menu = LoTitle.mount(canvas, {
      art: DF.cover,
      title: { text: T.title, y: 16 },
      items: [{ label: T.open }, { label: T.help }], index: 0,
      note: broken ? T.readErr : (away ? away.title + (DF.LANG === "en" ? ": " : "，") + away.lines[0] : T.tip),
      hint: T.select, layout: "card", menu: "buttons", theme: "light",
      onMove: function () { sfx("move"); },
      onPick: function (i) { sfx("ok"); tank(); if (i) help(); }
    });
    appMenu();
  }
  function tank() {
    if (menu) { menu.destroy(); menu = null; }
    screen = "tank"; fitted = ""; live = []; last = 0;
    if (typeof PAD.on === "function") PAD.on("back", back);
    sound(); appMenu();
    say(broken ? T.readErr : T.hint);
    report();
  }
  function report() {
    if (!away || panel) return;
    panel = { title: away.title, rows: away.lines.map(function (l) { return { label: l }; }), rowH: 34, buttons: [T.gotIt], sel: -1 };
    away = null;
  }
  function help() { panel = { title: T.howTitle, rows: T.how.map(function (l) { return { label: l }; }), rowH: 34, buttons: [T.gotIt], sel: cursor >= 0 ? T.how.length : -1 }; }

  /* the fish sheet: as many species to a page as fit with rows a finger can hit */
  function fishSheet(page) {
    var all = DF.kindsFor(S), per = Math.max(1, Math.floor((L.H - 62 - 40 * L.u) / (42 * L.u))), pages = Math.ceil(all.length / per);
    if (all.length > per) page = (page || 0) % pages; else { per = all.length; page = 0; }
    panel = {
      fish: true, page: page, title: T.fishTitle, pages: pages > 1 ? (page + 1) + "/" + pages : "", rowH: 48,
      rows: all.slice(page * per, page * per + per).map(function (K) {
        var n = DF.count(S, K.id);
        return { label: K[DF.LANG], kind: K.id, value: n ? DF.fmt(T.count, { n: n }) : T.none, dim: !n };
      }),
      buttons: pages > 1 ? [T.more, T.done] : [T.done], sel: panel ? panel.sel : (cursor >= 0 ? 0 : -1)
    };
  }
  function pick(i) {
    if (i < 0) return;
    if (i >= panel.rows.length) {
      sfx("tap");
      if (panel.buttons.length > 1 && i === panel.rows.length) { fishSheet(panel.page + 1); return; }
      close(); return;
    }
    if (!panel.fish) { sfx("tap"); close(); return; }
    var id = panel.rows[i].kind, r = DF.cycle(S, id), page = panel.page;
    if (r.why === "full") say(T.fishFull); else if (r.why === "apart") say(DF.fmt(T.fishApart, { name: r.who[DF.LANG] }));
    if (!r.ok) sfx("err"); else tone(r.n ? 280 : 440, r.n ? 520 : 220, 110, 0.19);
    fishSheet(page);
    settle(); touchSave();
  }
  function close() { panel = null; if (dirty) save(); }
  function back() {
    if (screen === "title") return;
    sfx("tap");
    if (panel) close(); else if (arrange) leaveDeco(); else title();
  }

  /* ---------- what a hand does ---------- */
  function feed(x) {
    if (!DF.feed(S, x)) { sfx("err"); say(T.tooMuchFood); return; }
    anim = { kind: "ring", t: 0, dur: 0.8, x: x * L.W };
    tone(520, 240, 110, 0.2); say(T.fed); touchSave();
  }
  function change() {
    if (!DF.changeWater(S)) { sfx("err"); say(T.clear); return; }
    anim = { kind: "change", t: 0, dur: 4.5 };
    sfx({ wave: "noise", from: 420, to: 160, ms: 900, attack: 60, decay: 800, vol: 0.15 }); say(T.changed); touchSave();
  }
  function wipe() {
    if (wiping) return;
    if (S.algae < 3) { sfx("err"); say(T.clean); return; }
    wiping = { t: 0, dur: 2.0 };
    sfx({ wave: "noise", from: 900, to: 420, ms: 420, attack: 20, decay: 380, vol: 0.12 });
  }
  function lamp() {
    S.lamp = S.lamp === "auto" ? "on" : (S.lamp === "on" ? "off" : "auto");
    tone(600, 440, 45, 0.18); say(T.lampSay[S.lamp]); touchSave();
  }
  function knock(x, y) {
    anim = { kind: "knock", t: 0, dur: 0.5, x: x, y: y };
    sfx({ wave: "noise", from: 200, to: 70, ms: 85, attack: 2, decay: 75, vol: 0.26 });
    tone(300, 130, 55, 0.16);
    if (DF.minds.knock(live, world, x, y)) say(T.knock);
  }
  function deco() { arrange = true; pulling = false; if (cursor >= 0) cursor = 0; sfx("tap"); }
  function leaveDeco() { arrange = false; if (cursor >= 0) cursor = 3; tip = ""; save(); }
  function plant(x) {
    if (DF.plant(S, plantKind, x) === "full") { sfx("err"); say(T.plantFull); return; }
    tone(300, 440, 90, 0.16); say(T.planted); touchSave();
  }
  function pull(x) {
    if (!DF.unplant(S, x)) { sfx("err"); say(T.plantNone); return; }
    tone(260, 120, 120, 0.16); say(T.removed); touchSave();
  }
  function key(i, byKeys) {
    if (!arrange) { [function () { feed(0.3 + DF.rnd() * 0.4); }, change, wipe, deco, function () { sfx("tap"); tipLeft = 0; fishSheet(0); }][i](); return; }
    if (i === 4) { sfx("tap"); leaveDeco(); return; }
    if (i === 3) { if (byKeys) pull(null); else { sfx("tap"); pulling = true; tip = ""; } return; }
    pulling = false; plantKind = DF.PLANTS[i];
    if (byKeys) plant(null); else { sfx("tap"); tip = ""; }
  }

  /* ---------- time ---------- */
  function fit() {
    var r = stage.getBoundingClientRect(), w = r.width || 331, h = r.height || 359, dpr = window.devicePixelRatio || 1, id = w + "x" + h + "x" + dpr;
    if (id === fitted) return;
    fitted = id;
    /* one picture pixel is a whole number of the screen's own, about one CSS pixel wide */
    var K = Math.max(1, Math.floor(w * dpr / 326)), W = Math.ceil(w * dpr / K - 1e-6), H = Math.ceil(h * dpr / K - 1e-6);
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * K / dpr + "px"; canvas.style.height = H * K / dpr + "px";
    img = ctx.createImageData(W, H); u32 = new Uint32Array(img.data.buffer);
    if (live.length) DF.minds.store(live, world);
    L = DF.tank.layout(W, H, dpr / K); surf = DF.pen.surface(W, H, 0);
    world = { W: W, top: L.top, floor: L.floor, stones: L.stones, schools: {}, time: world.time, food: S.food };
    live = []; settle();
    if (panel && panel.fish) fishSheet(panel.page);
  }
  function settle() { live = DF.minds.sync(live, S, world, L.scale); }

  function step(dt) {
    var drop = 0;
    if (anim) {
      anim.t += dt; anim.u = anim.t / anim.dur;
      if (anim.u >= 1) anim = null;
      else if (anim.kind === "change") drop = Math.sin(Math.PI * Math.min(1, anim.u)) * (L.floor - L.top) * 0.13;
    }
    if (wiping) { wiping.t += dt; if (wiping.t >= wiping.dur) { wiping = null; DF.wipe(S); say(T.wiped); touchSave(); } }
    if (tipLeft > 0) tipLeft -= dt;
    world.top = L.top + drop; world.on = DF.lampOn(S, Date.now()); world.quality = DF.quality(S); world.food = S.food;
    for (var i = DF.minds.sink(S.food, world, dt); i > 0; i--) { DF.rot(S); touchSave(); }
    if (DF.minds.step(live, world, dt).ate) {
      touchSave();
      if (world.time - sipped > 0.4) { sipped = world.time; tone(620, 480, 55, 0.1); }
    }
    if (world.gulped) { if (!anim) anim = { kind: "ring", t: 0, u: 0, dur: 0.7, x: world.gulped.x }; world.gulped = null; }
    DF.tank.stir(L, S, live, dt);
  }
  function show() {
    DF.tank.draw(surf, L, { st: S, live: live, on: world.on, t: world.time, top: world.top, anim: anim && anim.u ? anim : null, arrange: arrange, wipe: wiping ? wiping.t / wiping.dur : undefined });
    DF.tank.keys(surf, L, arrange ? DECO : MAIN, downKey, panel ? -1 : cursor);
    /* a sheet has the last word in its own title bar */
    if (panel && panel.fish) panel.note = tipLeft > 0 ? tip : panel.pages;
    if (panel) DF.tank.sheet(surf, L, panel);
    var line = tipLeft > 0 ? tip : (arrange && !panel ? (pulling ? T.removePlant : DF.fmt(T.plantPick, { name: DF.plantName(plantKind) })) : "");
    if (line && !panel) DF.tank.say(surf, L, line);
    var px = surf.px, rgb = DF.RGB32;
    for (var i = 0; i < px.length; i++) u32[i] = rgb[px[i]];
    ctx.putImageData(img, 0, 0);
  }
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!S) return;
    var now = Date.now();
    if (!broken && now - simmed > 1000) {
      simmed = now;
      var r = DF.simulate(S, now);
      if (r) { away = r; if (screen === "tank") { report(); live = []; fitted = ""; } }
    }
    /* what was just done is kept within two seconds, the rest once a minute */
    if (screen === "tank" && now - savedAt > (dirty ? 2000 : 60000)) save();
    if (screen !== "tank") { last = 0; return; }
    if (!last) { last = ts; owed = FRAME; }
    owed += Math.min(0.1, (ts - last) / 1000); last = ts;
    if (owed < FRAME * 0.98) return;
    fit();
    var dt = Math.min(0.1, owed); owed = 0;
    for (var n = dt > 0.05 ? 3 : 1, i = 0; i < n; i++) step(dt / n);
    show();
  }

  /* ---------- touch ---------- */
  function at(ev) { var r = canvas.getBoundingClientRect(); return { x: (ev.clientX - r.left) * canvas.width / (r.width || 1), y: (ev.clientY - r.top) * canvas.height / (r.height || 1) }; }
  function hit(b, p) { return p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h; }
  function keyAt(p) { for (var i = 0; i < 5; i++) if (hit({ x: L.keys[i].x - 2, y: L.keyY, w: L.keys[i].w + 4, h: L.keyH }, p)) return i; return -1; }
  var from = null;
  canvas.addEventListener("pointerdown", function (ev) {
    if (screen !== "tank" || !L) return;
    from = at(ev); cursor = -1;
    if (panel) panel.sel = -1;
    downKey = panel ? -1 : keyAt(from);
  });
  canvas.addEventListener("pointercancel", function () { from = null; downKey = -1; });
  canvas.addEventListener("pointerup", function (ev) {
    var a = from; from = null; downKey = -1;
    if (screen !== "tank" || !a) return;
    var p = at(ev), i;
    if (Math.abs(p.x - a.x) > 14 || Math.abs(p.y - a.y) > 14) return;
    if (panel) {
      var b = DF.tank.sheetBoxes(L, panel);
      for (i = 0; i < b.rows.length; i++) if (hit(b.rows[i], p)) { pick(i); return; }
      for (i = 0; i < b.buttons.length; i++) if (hit(b.buttons[i], p)) { pick(b.rows.length + i); return; }
      if (!hit(b, p)) { sfx("tap"); close(); }
      return;
    }
    i = keyAt(p);
    if (i >= 0) { key(i, false); return; }
    if (arrange) { if (p.y > L.top) { if (pulling) pull(p.x / L.W); else plant(p.x / L.W); } return; }
    if (p.y < L.hood + 10 * L.u) lamp();
    else if (p.y < L.top + 36 * L.u) feed(p.x / L.W);
    else if (p.y < L.keyY) knock(p.x, p.y);
  });

  /* ---------- keys: a keyboard, a controller or a remote ---------- */
  function press(b) {
    if (screen === "title") { if (menu) menu.press(b); return; }
    if (!L) return;
    if (panel) {
      var n = panel.rows.length + panel.buttons.length, first = panel.fish ? 0 : panel.rows.length;
      if (b === "up" || b === "down" || b === "left" || b === "right") {
        sfx("move");
        if (panel.sel < first) panel.sel = first;
        else { panel.sel += b === "up" || b === "left" ? -1 : 1; if (panel.sel < first) panel.sel = n - 1; if (panel.sel >= n) panel.sel = first; }
      } else if (b === "a" || b === "start") pick(panel.sel < 0 ? n - 1 : panel.sel);
      else if (b === "b") back();
      return;
    }
    if (b === "left" || b === "right") { sfx("move"); cursor = cursor < 0 ? 0 : (cursor + (b === "left" ? 4 : 1)) % 5; }
    else if (b === "a") { if (cursor < 0) cursor = 0; else key(cursor, true); }
    else if (b === "start") lamp();
    else if (b === "b") back();
  }
  if (typeof PAD.on === "function") {
    PAD.on("press", press);
    if (typeof PAD.menu === "function") PAD.on("menu", function (m) { if (m.id === "sound") { soundOn = !!m.on; sound(); appMenu(); } });
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden && screen === "tank") save(); });

  /* ---------- start ---------- */
  function begin(raw, failed) {
    var now = Date.now(), r = null;
    if (!failed) try { r = DF.read(raw, now); } catch (e) { r = null; }
    broken = !r || !r.state;
    S = broken ? DF.fresh(now) : r.state;
    if (!broken) away = DF.simulate(S, now);
    simmed = savedAt = now;
    title();
    requestAnimationFrame(loop);
  }
  if (typeof PAD.setSchema === "function") PAD.setSchema(DF.VERSION);
  Promise.resolve(PAD.load("save")).then(function (raw) { begin(raw, false); }, function () { begin(null, true); });
})();
