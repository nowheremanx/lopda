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
      { id: "sound", on: soundOn }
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
    say(T.hint);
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
    var rows = T.how.map(function (line) { return { label: line, h: 18 }; });
    panel = { kind: "help", rows: rows, button: T.gotIt, sel: rows.length };
  }
  function openAway() {
    var lines = awayReport.split(DF.LANG === "en" ? "; " : "，");
    var rows = [];
    for (var i = 0; i < Math.min(3, lines.length); i++) rows.push({ label: lines[i], h: 18 });
    panel = { kind: "away", rows: rows, button: T.gotIt, sel: rows.length };
  }
  function openAdd() {
    click();
    var rows = DF.SPECIES.map(function (sp) {
      return { label: DF.LANG === "en" ? sp.en : sp.zh, kind: sp.id, dots: DF.countKind(S, sp.id), h: 18 };
    });
    panel = { kind: "add", rows: rows, button: T.cancel, sel: 0 };
  }
  function panelBox(L) {
    var h = 49 + panel.rows.length * 18;
    return { x: 12, y: Math.max(2, Math.round((L.deskY - h) / 2)), w: 136, h: h };
  }
  /* the centred closing button at the foot of a sheet */
  function panelButtonBox(L) {
    var b = panelBox(L);
    var bw = Math.max(46, DF.art.textWidth(panel.button, 1) + 22), bh = 15;
    return { x: Math.round(b.x + (b.w - bw) / 2), y: b.y + 25 + panel.rows.length * 18 + 4, w: bw, h: bh };
  }
  function panelAt(L, x, y) {
    if (!panel) return -1;
    var b = panelBox(L);
    if (x < b.x + 4 || x > b.x + b.w - 4) return -1;
    for (var i = 0; i < panel.rows.length; i++) {
      var ry = b.y + 25 + i * 18;
      if (y >= ry && y < ry + 16) return i;
    }
    if (panel.button) {
      var bb = panelButtonBox(L);
      if (x >= bb.x - 6 && x <= bb.x + bb.w + 6 && y >= bb.y - 5 && y <= bb.y + bb.h + 5) return panel.rows.length;
    }
    return -1;
  }
  function panelPick(i) {
    if (!panel || i < 0) return;
    /* help and away sheets have nothing to pick: the centred button (or any row) closes them */
    if (panel.kind !== "add" || i >= panel.rows.length) { click(); panel = null; return; }
    var row = panel.rows[i];
    if (panel.kind === "add") {
      var next = (row.dots + 1) % 3; /* 0 -> 1 -> 2 -> 0 */
      var r = DF.setKindCount(S, row.kind, next, Date.now());
      if (r === "full") { sfx("err"); say(T.fullTank); return; }
      row.dots = next;
      sfx(next === 0
        ? { wave: "triangle", from: 440, to: 220, ms: 100, attack: 4, decay: 90, vol: 0.18 }
        : { wave: "triangle", from: 280, to: 520, ms: 120, attack: 4, decay: 110, vol: 0.20 });
      say(T.releaseMsg);
      save();
    }
  }

  /* ---------- tank actions ---------- */
  function feed(x) {
    if (S.pellets.length >= 12) { sfx("err"); say(T.tooFull); return; }
    var now = Date.now();
    var px = DF.clamp(x, 0.06, 0.94);
    S.pelletSeq = (S.pelletSeq || S.pellets.length) + 1;
    S.pellets.push({ id: S.pelletSeq, x: px, y: 0.03, vy: 0.03 + DF.rnd() * 0.012, age: 0 });
    S.pelletSeq += 1;
    S.pellets.push({ id: S.pelletSeq, x: DF.clamp(px + (DF.rnd() - 0.5) * 0.05, 0.06, 0.94), y: 0.01, vy: 0.03 + DF.rnd() * 0.012, age: 0 });
    S.water = DF.clamp(S.water - 0.45, 5, 100);
    S.anim = { kind: "feed", start: nowSec(), dur: 0.75, x: px };
    sfx({ wave: "triangle", from: 520, to: 240, ms: 110, attack: 4, decay: 100, vol: 0.22 });
    say(T.pellets);
    save();
  }
  /* a knuckle on the glass: dull thump, two rings on the pane, every fish darts away from the finger */
  function knock(nx, ny, L) {
    S.anim = { kind: "knock", start: nowSec(), dur: 0.55, x: nx, y: ny };
    sfx({ wave: "noise", from: 200, to: 70, ms: 85, attack: 2, decay: 75, vol: 0.26 });
    sfx({ wave: "triangle", from: 300, to: 130, ms: 55, attack: 1, decay: 50, vol: 0.16 });
    say(T.knock);
    var R = DF.KNOCK_R;
    for (var i = 0; i < S.fish.length; i++) {
      var f = S.fish[i], sp = DF.species(f.kind);
      var dx = (f.x - nx) * L.ww, dy = (f.y - ny) * L.wh;
      var d = Math.sqrt(dx * dx + dy * dy);
      /* the thump only reaches fish close to the knuckle; a fish across the tank never notices */
      if (d > R) continue;
      if (d < 1) {
        /* the knuckle landed right on the fish: send it toward the open middle of the glass */
        dx = f.x < 0.5 ? 10 : -10;
        dy = f.y < 0.5 ? 7 : -7;
        d = Math.sqrt(dx * dx + dy * dy);
      }
      var near = 0.4 + 0.6 * (1 - d / R);
      var push = sp.speed / 100 * 1.8 * near * (1 + sp.shy * 0.4);
      f.vx = (dx / d) * push;
      f.vy = (dy / d) * push * 0.8;
      f.bolt = 1.1 + DF.rnd() * 0.3;
      f.dir = dx < 0 ? -1 : 1;
      f.dirHold = 0.9;
      f.prey = 0;
      f.turn = 0;
    }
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

  /* ---------- live motion ---------- */
  /* pick a fresh cruising target inside the fish's own depth band, mostly ahead of it so it keeps
     gliding one way instead of doubling back; a rest keeps it hovering briefly */
  function pickTarget(f, sp, rest) {
    if (rest) {
      f.tx = f.x; f.ty = f.y; f.rest = 1;
      f.turn = 0.8 + DF.rnd() * 1.8;
      return;
    }
    f.rest = 0;
    var goRight = f.dir > 0;
    /* near a pane, turn around; in open water, rarely change its mind */
    if (f.x > 0.74) goRight = false;
    else if (f.x < 0.26) goRight = true;
    else if (DF.rnd() < 0.14) goRight = !goRight;
    var tx = goRight ? f.x + 0.16 + DF.rnd() * 0.44 : f.x - 0.16 - DF.rnd() * 0.44;
    f.tx = DF.clamp(tx, 0.10, 0.90);
    var lo = sp.depth[0] + 0.03, hi = sp.depth[1] - 0.03;
    if (hi < lo) lo = hi = (sp.depth[0] + sp.depth[1]) / 2;
    f.ty = DF.clamp(lo + DF.rnd() * (hi - lo), 0.16, 0.90);
    f.turn = 9 + DF.rnd() * 9;
  }
  /* turn in place around the body centre: f.x is the tail root, so a fish facing the other way needs
     its anchor shifted by one body reach. The drawn body stays in the same spot while it turns. */
  function faceDir(f, d, reach) {
    if (d === f.dir) return;
    f.x = DF.clamp(f.x + f.dir * reach, 0.03, 0.97);
    f.dir = d;
  }
  function stepFish(dt, L) {
    var q = DF.quality(S), speed = 0.4 + q * 0.6;
    for (var i = 0; i < S.fish.length; i++) {
      var f = S.fish[i], sp = DF.species(f.kind);
      /* f.x is the tail root, so the head and tail need different room at each pane */
      var grow = DF.fishStage(f) === 1 ? 0.78 : (DF.fishStage(f) === 2 ? 0.90 : 1.0);
      var bl = (sp.id === "lantern" ? 14 : sp.id === "veil" ? 13 : 16) * grow;
      var tl = (sp.id === "veil" ? 11 : 6) * grow;
      var head = (bl + 2) / L.ww, tail = (tl + 2) / L.ww, reach = (bl + 1) / L.ww;
      var leftPad = f.dir > 0 ? tail : head;
      var rightPad = f.dir > 0 ? head : tail;
      if (f.dirHold > 0) f.dirHold = Math.max(0, f.dirHold - dt);
      /* a hungry fish only notices a pellet that falls into its field of view: in front of its eye,
         inside a forward cone and within a short reach. Once spotted it remembers the pellet (prey id)
         even if the pellet sinks below its eye line. */
      var hx = f.x + (f.dir > 0 ? 1 : -1) * reach, hy = f.y + 1 / L.wh;
      var prey = null, best = 999;
      if (f.fed < 0.92) {
        if (f.prey) for (var p0 = 0; p0 < S.pellets.length; p0++) if (S.pellets[p0].id === f.prey) { prey = S.pellets[p0]; break; }
        if (!prey && f.bolt <= 0) {
          for (var p = 0; p < S.pellets.length; p++) {
            var pe = S.pellets[p];
            var dxp = (pe.x - hx) * L.ww, dyp = (pe.y - hy) * L.wh;
            if (dxp * f.dir <= 2) continue; /* behind the eye */
            if (Math.abs(dyp) > dxp * 0.8 + 4) continue; /* outside the cone */
            var dd0 = dxp * dxp + dyp * dyp;
            if (dd0 < DF.SIGHT * DF.SIGHT && dd0 < best) { best = dd0; prey = pe; }
          }
        }
      }
      f.prey = prey ? prey.id : 0;
      var chasing = !!prey;
      var baseMax = sp.speed / 100 * speed;
      if (chasing) {
        /* a pellet that ends up behind the tail means the fish overshot: turn around in place and
           come back mouth first, never swim tail-first after it */
        if ((prey.x - f.x) * f.dir < -0.02 && f.dirHold <= 0) {
          faceDir(f, -f.dir, reach);
          f.dirHold = 0.6;
        }
        leftPad = f.dir > 0 ? tail : head;
        rightPad = f.dir > 0 ? head : tail;
        f.turn = 0;
        /* aim the tail root so the mouth, not the belly, meets the pellet; ease in as it gets close */
        var aimX = DF.clamp(prey.x - f.dir * reach, leftPad, 1 - rightPad);
        var aimY = DF.clamp(prey.y - 1 / L.wh, 0.16, 0.86);
        var ddx = aimX - f.x, ddy = aimY - f.y, dd = Math.sqrt(ddx * ddx + ddy * ddy);
        var surge = sp.speed / 100 * 1.8;
        var spd = Math.min(surge, dd * 3.2);
        if (dd > 0.001) {
          f.vx += ((ddx / dd) * spd - f.vx) * Math.min(1, dt * 4);
          f.vy += ((ddy / dd) * spd - f.vy) * Math.min(1, dt * 4);
        } else {
          f.vx += (0 - f.vx) * Math.min(1, dt * 4);
          f.vy += (0 - f.vy) * Math.min(1, dt * 4);
        }
      } else if (f.bolt > 0) {
        /* startled: keep darting away from the knock, no idle steering */
        f.turn = 0;
      } else {
        /* idle cruising: steer for a point inside its own layer and pick a new one on arrival, so a fish
           keeps crossing the glass instead of hovering against a wall or corner */
        f.turn -= dt;
        if (f.turn <= 0 || typeof f.tx !== "number" || typeof f.ty !== "number") pickTarget(f, sp, false);
        /* if the chosen point is behind the fish, turn around in place first and then swim forward */
        if ((f.tx - f.x) * f.dir < -0.02 && f.dirHold <= 0) {
          faceDir(f, -f.dir, reach);
          f.dirHold = 0.6;
          leftPad = f.dir > 0 ? tail : head;
          rightPad = f.dir > 0 ? head : tail;
        }
        var wx = f.tx - f.x, wy2 = f.ty - f.y, wd = Math.sqrt(wx * wx + wy2 * wy2);
        if (!f.rest && wd < 0.05) {
          pickTarget(f, sp, DF.rnd() < 0.22);
          wx = f.tx - f.x; wy2 = f.ty - f.y; wd = Math.sqrt(wx * wx + wy2 * wy2);
        }
        var cruise = sp.speed / 100 * speed * 0.7;
        var cspd = Math.min(cruise, wd * 2.2);
        f.vx += ((wx / (wd + 0.001)) * cspd - f.vx) * Math.min(1, dt * 1.6);
        f.vy += ((wy2 / (wd + 0.001)) * cspd * 0.75 - f.vy) * Math.min(1, dt * 1.2);
      }
      /* ease away from the glass before a fin can touch it */
      if (f.x < leftPad + 0.06) f.vx += (0.035 - f.vx) * Math.min(1, dt * 3);
      if (f.x > 1 - rightPad - 0.06) f.vx += (-0.035 - f.vx) * Math.min(1, dt * 3);
      /* only the top and bottom of the glass are hard limits; a fish outside its depth band eases home */
      if (f.y < 0.18) f.vy += (0.025 - f.vy) * Math.min(1, dt * 3);
      if (f.y > 0.92) f.vy += (-0.025 - f.vy) * Math.min(1, dt * 3);
      if (f.bolt > 0) f.bolt -= dt;
      var vmax = baseMax * (chasing ? 1.8 : 1) * (f.fed < 0.25 && !chasing ? 0.7 : 1) * (f.bolt > 0 ? 1.8 : 1);
      f.vx = DF.clamp(f.vx, -vmax, vmax);
      var vyMax = vmax * (f.bolt > 0 ? 0.8 : 0.65);
      f.vy = DF.clamp(f.vy, -vyMax, vyMax);
      /* turn only when the fish is really swimming the other way, with a pause between turns */
      if (!chasing && f.bolt <= 0 && f.dirHold <= 0) {
        var flipAt = Math.max(0.012, baseMax * 0.35);
        if ((f.dir > 0 && f.vx < -flipAt) || (f.dir < 0 && f.vx > flipAt)) {
          faceDir(f, -f.dir, reach);
          f.dirHold = 0.8;
          leftPad = f.dir > 0 ? tail : head;
          rightPad = f.dir > 0 ? head : tail;
        }
      }
      f.x = DF.clamp(f.x + f.vx * dt, leftPad, 1 - rightPad);
      f.y = DF.clamp(f.y + f.vy * dt, 0.14, 0.96);
      /* eat when the mouth, not the tail root, meets the pellet */
      var mx = f.x + (f.dir > 0 ? 1 : -1) * reach, my = f.y + 1 / L.wh;
      for (var q2 = S.pellets.length - 1; q2 >= 0; q2--) {
        var e = S.pellets[q2], ex = e.x - mx, ey = (e.y - my) * 1.6;
        if (ex * ex + ey * ey < 0.0022) {
          S.pellets.splice(q2, 1);
          f.fed = Math.min(1, f.fed + 0.26);
          f.prey = 0;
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
          panel.rows, panel.button ? { label: panel.button } : null);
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
    /* the glass: a knock sends the fish darting away from the finger */
    if (p.x >= p.L.tx && p.x < p.L.tx + p.L.tw && p.y >= p.L.ty && p.y < p.L.ty + p.L.th) {
      knock(DF.clamp((p.x - p.L.wx) / p.L.ww, 0.05, 0.95), DF.clamp((p.y - p.L.wy) / p.L.wh, 0.05, 0.95), p.L);
      return;
    }
    /* the wall above the tank: sprinkle food in from that spot */
    if (p.x >= p.L.tx && p.x < p.L.tx + p.L.tw && p.y >= p.L.hudY + 15 && p.y < p.L.ty) {
      feed((p.x - p.L.wx) / p.L.ww);
      return;
    }
  });
  canvas.addEventListener("pointercancel", function () { downAt = null; DF.art.pressed = null; });

  function keyPress(b) {
    if (screen === "title") { if (menu) menu.press(b); return; }
    if (panel) {
      var pn = panel.rows.length + (panel.button ? 1 : 0);
      if (b === "up") { panel.sel = (panel.sel + pn - 1) % pn; sfx("move"); }
      else if (b === "down") { panel.sel = (panel.sel + 1) % pn; sfx("move"); }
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
    /* the runtime's menu carries one item only, the filter sound: no lamp or help there. Care stays on
       the cover; the lamp is tapped or switched with START. Not listening to "help" keeps it off that menu. */
    if (typeof PAD.menu === "function") {
      PAD.on("menu", function (m) {
        if (!S) return;
        if (m.id === "sound") { soundOn = !!m.on; syncAudio(); refreshMenu(); }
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
