/* Ember Cave: one side-scrolling level, every effect from pixelfx through LoFX. MIT License. Copyright (c) 2026 Haowei Wu.
   The world is 192 x 144; lo-game's fill mode paints the rock above and below it. Each frame the cave is drawn
   into LoFX's tone buffer, the effects and the hero are painted over it in pixelfx's own colours and light, and
   LoFX turns the whole picture back into four tones, which lo-game shows as one sprite. */
(function () {
  "use strict";
  var W = 192, H = 144, T = LEVEL.TILE, X = LoFX.X;
  var GRAV = 900, RUN = 100, JUMP = 330, JUMP_CUT = 120, FALL_MAX = 430, MAXHP = 3;
  var game = LoGame.create({ width: W, height: H, fill: true, lang: "zh", bands: paintBands });
  var t = game.t;
  var S = LoFX.screen(W, H);

  /* ---------- poses: the pixelfx rig with a sword, facing right; body() mirrors them ---------- */
  function pose(o) { var p = { weapon: "sword" }; for (var k in o) p[k] = o[k]; return p; }
  var GUARD = pose({ crouch: 3, fx: 12, fy: -21, bx: 9, by: -21, ffx: 7, fbx: -7, sa: -0.85 });
  var WIND = pose({ x: -6, crouch: 4, lean: -4, fx: -7, fy: -35, sa: -2.65, bx: 9, by: -25, armsFront: true, ffx: 9, fbx: -8 });
  var CUT = pose({ crouch: 2, lean: 3, fx: 16, fy: -37, sa: -1.45, bx: -7, by: -24, ffx: 11, fbx: -10 });
  var DOWN = pose({ x: 2, crouch: 5, lean: 5, fx: 20, fy: -21, sa: 0.62, bx: -9, by: -24, ffx: 13, fbx: -10, toeB: true });
  var JUMPP = pose({ crouch: 1, lean: 2, fx: 10, fy: -28, bx: 5, by: -26, ffx: 7, ffy: -11, fbx: -5, fby: -6, sa: -1.1 });
  var FALLP = pose({ crouch: 0, lean: -2, fx: 9, fy: -31, bx: 3, by: -30, ffx: 5, ffy: -6, fbx: -6, fby: -9, sa: -1.3 });
  var HURT = pose({ x: -4, crouch: 4, lean: -5, fx: 8, fy: -31, bx: -11, by: -27, ffx: 9, ffy: -7, fbx: -6, sa: -2.2 });
  var LAND = pose({ crouch: 8, lean: 5, fx: 13, fy: -10, bx: -6, by: -23, ffx: 11, fbx: -10, sa: 0.3 });
  var AGONY = { turn: 1.15, crouch: 0, fx: -14, fy: -36, bx: 15, by: -36, ffx: -3, fbx: 4 };
  /* running: upright, the sword trailing low behind him, feet and arms swinging against each other */
  var RUNF = [];
  for (var i = 0; i < 8; i++) {
    var ph = i / 8 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
    RUNF.push(pose({
      crouch: 1 + Math.round(Math.abs(c)), lean: 4,
      ffx: Math.round(2 + 7 * s), ffy: Math.round(-3 - Math.max(0, c) * 6),
      fbx: Math.round(1 - 7 * s), fby: Math.round(-3 - Math.max(0, -c) * 6),
      fx: Math.round(6 - 5 * s), fy: -19, bx: Math.round(4 + 5 * s), by: -21, sa: 2.5
    }));
  }
  /* standing: the sword lowered in front */
  var IDLE = pose({ crouch: 2, fx: 9, fy: -19, bx: 7, by: -20, ffx: 5, fbx: -5, sa: 0.5 });
  var IDLE2 = pose({ crouch: 3, fx: 9, fy: -18, bx: 7, by: -19, ffx: 5, fbx: -5, sa: 0.55 });

  /* ---------- sounds ---------- */
  var SND = {
    slash: { wave: "noise", from: 2400, to: 500, ms: 90, attack: 2, decay: 85, vol: 0.45 },
    jump: { wave: "triangle", from: 280, to: 620, ms: 90, attack: 2, decay: 85, vol: 0.5 },
    boom: { wave: "noise", from: 700, to: 50, ms: 700, attack: 4, decay: 690, vol: 0.85 },
    fuse: { wave: "noise", from: 3000, to: 2600, ms: 160, attack: 4, decay: 150, vol: 0.25 },
    roar: { wave: "noise", from: 300, to: 90, ms: 500, attack: 60, decay: 430, vol: 0.5 },
    land: { wave: "noise", from: 400, to: 60, ms: 220, attack: 2, decay: 215, vol: 0.7 }
  };
  function sfx(n) { game.sfx(SND[n] || n); }

  /* ---------- the run ---------- */
  var R;          /* everything about the current run */
  var best = null;
  game.load("best").then(function (v) { if (v && typeof v.time === "number") best = v; }).catch(function () {});

  function fxAt(id, x, y, o) { o = o || {}; o.x = x; o.y = y; return new LoFX.Fx(id, o); }
  function newRun() {
    R = {
      p: { x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: false, coyote: 0, buffer: 0, slashT: 9, slashFx: null, hitSet: null,
           hp: MAXHP, inv: 0, hurtT: 9, landT: 9, runT: 0, hidden: false },
      state: "play", stateT: 0, time: 0, coins: 0, coinsTotal: 0, deaths: 0, stop: 0,
      check: null, toast: null, toastT: 0,
      deco: [], foes: [], items: [], vents: [], barrels: [], fires: [], fx: [], chest: null, bodyFx: null
    };
    var seed = 1;
    LEVEL.things.forEach(function (th) {
      seed++;
      switch (th.ch) {
        case "P": R.p.x = th.x; R.p.y = th.y; R.check = { x: th.x, y: th.y }; break;
        case "T": R.deco.push(fxAt("fire/torch", th.x, th.y, { seed: seed })); break;
        case "d": R.deco.push(fxAt("water/drip", th.x, th.y, { seed: seed, height: th.y - T - 4 })); break;
        case "K": R.fires.push({ x: th.x, y: th.y, fx: fxAt("fire/campfire", th.x, th.y, { seed: seed, height: 16 }), lit: false }); break;
        case "s": R.foes.push({ kind: "slime", x: th.x, y: th.y, dir: -1, fx: fxAt("critters/slime", th.x, th.y, { seed: seed, hop: 12 }) }); break;
        case "b": R.foes.push({ kind: "bat", x: th.x, y: th.y, hx: th.x, hy: th.y, ph: seed, fx: fxAt("critters/bat", th.x, th.y, { seed: seed }) }); break;
        case "c": R.coinsTotal++; R.items.push({ kind: "coin", x: th.x, y: th.y, fx: fxAt("pickups/coin-spin", th.x, th.y, { seed: seed }) }); break;
        case "h": R.items.push({ kind: "heart", x: th.x, y: th.y, fx: fxAt("pickups/heart-pickup", th.x, th.y, { seed: seed }) }); break;
        case "B": R.barrels.push({ x: th.x, y: th.y, lit: false, blown: false, fx: fxAt("explosions/barrel-explosion", th.x, th.y, { seed: seed, held: true }) }); break;
        case "F": R.vents.push({ x: th.x, y: th.y - T, off: R.vents.length * 2.2, fx: fxAt("fire/flame-pillar", th.x, th.y - T, { seed: seed, height: 64 }) }); break;
        case "C": R.chest = { x: th.x, y: th.y, open: false, fw: 0, fx: fxAt("pickups/chest-open", th.x, th.y, { seed: seed, held: true }) }; break;
      }
    });
    R.vents.forEach(function (v) { v.fx.update(v.off); });
  }
  function toast(text) { R.toast = text; R.toastT = 1.6; }

  /* ---------- tiles and the body's box ---------- */
  var BW = 12, BH = 34;
  function hitsRock(x, y) {   /* the box with feet at x, y */
    var x0 = Math.floor((x - BW / 2) / T), x1 = Math.floor((x + BW / 2 - 0.01) / T);
    var y0 = Math.floor((y - BH) / T), y1 = Math.floor((y - 0.01) / T);
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) if (LEVEL.solid(tx, ty)) return true;
    return false;
  }
  function moveX(o, dx) {
    var step = dx > 0 ? 1 : -1, left = Math.abs(dx);
    while (left > 0) {
      var d = Math.min(1, left) * step;
      if (hitsRock(o.x + d, o.y)) { o.vx = 0; return true; }
      o.x += d; left -= 1;
    }
    return false;
  }
  function moveY(o, dy) {
    var step = dy > 0 ? 1 : -1, left = Math.abs(dy);
    while (left > 0) {
      var d = Math.min(1, left) * step;
      if (hitsRock(o.x, o.y + d)) { if (dy > 0) { o.y = Math.round(o.y); return 1; } o.vy = 0; return -1; }
      o.y += d; left -= 1;
    }
    return 0;
  }
  function overlap(a, b) { return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; }
  function pbox() { var p = R.p; return { x0: p.x - BW / 2, x1: p.x + BW / 2, y0: p.y - BH, y1: p.y }; }
  function foeBox(f) {
    if (f.kind === "slime") return { x0: f.x - 10, x1: f.x + 10, y0: f.y - 15, y1: f.y };
    return { x0: f.x - 9, x1: f.x + 9, y0: f.y - 7, y1: f.y + 7 };
  }
  /* the sword's reach in the frames its edge is out: radius 28 against the effect's 42 */
  function slashBox() {
    var p = R.p, f = p.face;
    var a = p.x + f * -8, b = p.x + f * 36;
    return { x0: Math.min(a, b), x1: Math.max(a, b), y0: p.y - 46, y1: p.y - 2 };
  }

  /* ---------- the hero ---------- */
  function hurt(fromX) {
    var p = R.p;
    if (p.inv > 0 || R.state !== "play") return;
    p.hp--; p.inv = 1.3; p.hurtT = 0; R.stop = 0.08;
    p.vx = (p.x < fromX ? -1 : 1) * 130; p.vy = -190; p.ground = false;
    R.bodyFx = fxAt("impacts/hit-flash", p.x, p.y, { flip: p.face < 0, seed: 17 });
    game.shake(3, 0.25); game.sfx("err");
    if (p.hp <= 0) die();
  }
  function die() {
    var p = R.p;
    R.state = "dead"; R.stateT = 0; R.deaths++; p.vx = 0; p.vy = 0;
    R.bodyFx = fxAt("spawn/disintegrate", p.x, p.y, { flip: p.face < 0, seed: 5 + R.deaths });
    sfx("roar"); game.sfx("lose");
  }
  function respawn() {
    var p = R.p, c = R.check;
    p.x = c.x; p.y = c.y; p.vx = 0; p.vy = 0; p.hp = MAXHP; p.inv = 0; p.face = 1; p.slashT = 9; p.slashFx = null;
    R.state = "beam"; R.stateT = 0;
    R.bodyFx = fxAt("spawn/respawn-beam", p.x, p.y, { seed: 12 + R.deaths });
    game.sfx("ok");
  }

  function updateHero(dt) {
    var p = R.p, dir = 0;
    if (game.btn("left")) dir -= 1;
    if (game.btn("right")) dir += 1;
    if (p.hurtT < 0.25) dir = 0;
    var slashing = p.slashT < 0.2 && p.ground;
    var target = dir * RUN * (slashing ? 0.35 : 1);
    var acc = p.ground ? 900 : 600;
    p.vx = LoGame.approach(p.vx, target, acc * dt);
    if (dir && p.slashT > 0.2) p.face = dir;
    /* jump: buffered and with coyote time, cut short when A comes up */
    if (game.pressed("a") || game.pressed("up")) p.buffer = 0.12;
    p.buffer -= dt; p.coyote -= dt;
    if (p.buffer > 0 && (p.ground || p.coyote > 0)) {
      p.vy = -JUMP; p.ground = false; p.coyote = 0; p.buffer = 0; sfx("jump");
    }
    if (p.vy < -JUMP_CUT && !game.btn("a") && !game.btn("up")) p.vy = -JUMP_CUT;
    p.vy = Math.min(FALL_MAX, p.vy + GRAV * dt);
    var vyBefore = p.vy;
    moveX(p, p.vx * dt);
    var hit = moveY(p, p.vy * dt);
    var was = p.ground;
    p.ground = hit === 1;
    if (p.ground) { p.vy = 0; p.coyote = 0.08; }
    if (p.ground && !was) {
      if (vyBefore > 380) {
        p.landT = 0; R.fx.push(fxAt("impacts/heavy-landing", p.x, p.y, { flip: p.face < 0, seed: 14 }));
        game.shake(3, 0.3); sfx("land");
      } else game.sfx("tick");
    }
    /* slash */
    if (game.pressed("b") && p.slashT > 0.3) {
      p.slashT = 0; p.hitSet = []; p.slashFx = null;
    }
    if (p.slashT < 0.05 && p.slashT + dt >= 0.05) {
      p.slashFx = fxAt("melee/sword-slash", p.x, p.y, { flip: p.face < 0, radius: 28, seed: 2 + (R.time * 10 | 0) });
      sfx("slash");
    }
    p.slashT += dt; p.hurtT += dt; p.landT += dt; p.inv -= dt;
    if (Math.abs(p.vx) > 5 && p.ground) p.runT += dt * Math.abs(p.vx) / RUN; else p.runT = 0;
    if (p.slashFx) { p.slashFx.x = p.x; p.slashFx.y = p.y; }
    if (p.slashT >= 0.05 && p.slashT < 0.17) swordHits();
    /* fell into a pit */
    if (p.y > H + 60) {
      p.hp--;
      if (p.hp <= 0) { R.deaths++; game.sfx("lose"); }
      else game.sfx("err");
      respawnKeep();
    }
  }
  function respawnKeep() {
    var hp = R.p.hp;
    respawn();
    if (hp > 0) R.p.hp = hp;
  }
  function swordHits() {
    var box = slashBox(), p = R.p;
    R.foes.forEach(function (f) {
      if (f.dead || p.hitSet.indexOf(f) >= 0 || !overlap(box, foeBox(f))) return;
      p.hitSet.push(f); f.dead = true;
      var y = f.kind === "slime" ? f.y - 8 : f.y;
      R.fx.push(fxAt("impacts/hit-spark", f.x, y + 10, { flip: p.face < 0, height: 10, seed: 4 }));
      R.fx.push(fxAt("spawn/poof", f.x, f.kind === "slime" ? f.y : f.y + 10, { seed: 21 }));
      R.stop = 0.07; game.shake(2, 0.15); game.sfx("hit");
    });
    R.barrels.forEach(function (b) {
      if (b.lit || p.hitSet.indexOf(b) >= 0) return;
      if (!overlap(box, { x0: b.x - 8, x1: b.x + 8, y0: b.y - 22, y1: b.y })) return;
      p.hitSet.push(b); b.lit = true; b.fx.held = false; R.stop = 0.06; game.sfx("hit"); sfx("fuse");
    });
  }

  /* ---------- the cave ---------- */
  function updateWorld(dt) {
    var p = R.p, pb = pbox(), cx = cam();
    function near(x, m) { return x > cx - m && x < cx + W + m; }
    R.deco.forEach(function (d) { if (near(d.x, 60)) d.update(dt); });
    R.fires.forEach(function (f) {
      f.fx.update(dt);
      if (!f.lit && p.x > f.x - 6 && R.state === "play") {
        f.lit = true; R.check = { x: f.x + 14, y: f.y }; game.sfx("ok");
        R.fx.push(fxAt("pickups/collect-burst", f.x, f.y - 10, { seed: 3 }));
        toast(t({ zh: "篝火边歇脚：从这里重来", en: "Campfire: you start here now" }));
      }
    });
    R.foes.forEach(function (f) {
      if (f.dead) return;
      if (!near(f.x, 80)) return;
      f.fx.update(dt);
      if (f.kind === "slime") {
        var nx = f.x + f.dir * 16 * dt;
        var ahead = Math.floor((nx + f.dir * 9) / T), row = Math.floor((f.y - 1) / T);
        if (LEVEL.solid(ahead, row) || !LEVEL.solid(ahead, row + 1)) f.dir = -f.dir; else f.x = nx;
        f.fx.flip = f.dir < 0;
      } else {
        f.ph += dt;
        var dx = p.x - f.x, chase = Math.abs(dx) < 70 && Math.abs(f.x - f.hx) < 110 && R.state === "play";
        var tx = chase ? p.x : f.hx + Math.sin(f.ph * 0.9) * 22, ty = chase ? p.y - 26 : f.hy + Math.sin(f.ph * 2.1) * 7;
        var sp = chase ? 46 : 30;
        f.x = LoGame.approach(f.x, tx, sp * dt);
        f.y = LoGame.approach(f.y, ty, sp * dt);
        f.fx.flip = tx < f.x;
      }
      f.fx.x = f.x; f.fx.y = f.y;
      if (R.state === "play" && overlap(pb, foeBox(f))) hurt(f.x);
    });
    R.items.forEach(function (it) {
      if (it.got) return;
      if (near(it.x, 40)) it.fx.update(dt);
      if (R.state !== "play") return;
      if (!overlap(pb, { x0: it.x - 7, x1: it.x + 7, y0: it.y - 18, y1: it.y - 2 })) return;
      it.got = true;
      R.fx.push(fxAt("pickups/collect-burst", it.x, it.y, { seed: 3 }));
      if (it.kind === "coin") { R.coins++; game.sfx("coin"); }
      else { p.hp = Math.min(MAXHP, p.hp + 1); game.sfx("ok"); toast(t({ zh: "生命 +1", en: "Life +1" })); }
    });
    R.vents.forEach(function (v) {
      v.fx.update(dt);
      if (v.fx.t > 4.4) v.fx.restart();
      var tt = v.fx.t;
      if (R.state === "play" && tt > 0.6 && tt < 2.3 && Math.abs(p.x - v.x) < 9 && p.y > v.y - 70) hurt(v.x);
    });
    R.barrels.forEach(function (b) {
      b.fx.update(dt);
      if (b.lit && !b.blown && b.fx.t >= 0.8) {
        b.blown = true; game.shake(5, 0.5); sfx("boom");
        R.foes.forEach(function (f) {
          if (f.dead || Math.abs(f.x - b.x) > 60 || Math.abs(f.y - b.y) > 70) return;
          f.dead = true; R.fx.push(fxAt("spawn/poof", f.x, f.kind === "slime" ? f.y : f.y + 10, { seed: 22 }));
        });
        if (R.state === "play" && Math.abs(p.x - b.x) < 34 && p.y > b.y - 60) { p.inv = 0; hurt(b.x); }
      }
    });
    var ch = R.chest;
    if (ch) {
      ch.fx.update(dt);
      if (!ch.open && R.state === "play" && Math.abs(p.x - ch.x) < 16 && p.y > ch.y - 20) {
        ch.open = true; ch.fx.held = false; R.toastT = 0; R.state = "win"; R.stateT = 0; p.vx = 0; game.sfx("win");
      }
      if (ch.open) {
        if (ch.fw === 0 && ch.fx.t > 1.3) { ch.fw = 1; R.fx.push(fxAt("explosions/firework-burst", ch.x - 30, ch.y - 70, { seed: 9 })); sfx("boom"); }
        if (ch.fw === 1 && ch.fx.t > 1.9) { ch.fw = 2; R.fx.push(fxAt("explosions/firework-burst", ch.x + 34, ch.y - 80, { seed: 31 })); sfx("boom"); }
      }
    }
    R.fx.forEach(function (e) { e.update(dt); });
    R.fx = R.fx.filter(function (e) { return !e.dead; });
    if (R.bodyFx) { R.bodyFx.x = p.x; R.bodyFx.y = p.y; R.bodyFx.update(dt); if (R.bodyFx.dead) R.bodyFx = null; }
    if (p.slashFx) { p.slashFx.update(dt); if (p.slashFx.dead) p.slashFx = null; }
    if (R.toastT > 0) R.toastT -= dt;
  }

  var camX = 0;
  function cam() { return camX; }
  function updateCam(dt, snap) {
    var p = R.p, want = p.x - W / 2 + p.face * 18;
    want = LoGame.clamp(want, 0, LEVEL.width - W);
    camX = snap ? want : camX + (want - camX) * Math.min(1, dt * 6);
  }

  /* ---------- the play scene ---------- */
  function step(dt) {
    if (R.stop > 0) { R.stop -= dt; return; }
    R.stateT += dt;
    if (R.state === "play") { R.time += dt; updateHero(dt); }
    else if (R.state === "dead") {
      if (R.stateT > 2.2) respawn();
    } else if (R.state === "beam") {
      var p = R.p;
      p.vy = 0;
      if (R.stateT > 1.5) { R.state = "play"; R.stateT = 0; }
    } else if (R.state === "win") {
      if (R.stateT > 3.6) finish();
    }
    updateWorld(dt);
    updateCam(dt, false);
  }
  function finish() {
    var rec = { time: Math.round(R.time * 10) / 10, coins: R.coins, deaths: R.deaths };
    var newBest = !best || rec.time < best.time;
    if (newBest) { best = rec; game.save("best", rec); }
    game.go("results", { rec: rec, newBest: newBest, total: R.coinsTotal });
  }

  /* ---------- drawing ---------- */
  function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return (h ^ (h >>> 16)) >>> 0; }
  function paintWorld(cx) {
    var tones = S.tones, rows = LEVEL.rows;
    for (var y = 0; y < H; y++) {
      var ty = (y / T) | 0, ly = y - ty * T, row = rows[ty];
      for (var x = 0; x < W; x++) {
        var wx = x + cx, tx = (wx / T) | 0, lx = wx - tx * T, ch = row.charAt(tx), v;
        if (ch === "#" || ch === "F") {
          v = 1;
          var up = ty > 0 && !LEVEL.solid(tx, ty - 1), dn = ty < LEVEL.ROWS - 1 && !LEVEL.solid(tx, ty + 1);
          var lf = !LEVEL.solid(tx - 1, ty), rt = !LEVEL.solid(tx + 1, ty);
          if (up && ly === 0) v = 2;
          else if (up && ly === 1) v = (wx & 1) ? 2 : 1;
          else if ((dn && ly === T - 1) || (lf && lx === 0) || (rt && lx === T - 1)) v = 2;
          else if (hash(wx >> 1, y >> 1) % 23 === 0) v = 0;
          else if ((hash(tx, ty) & 7) === 0 && ((lx + ly) & 3) === 0) v = 0;
          if (ch === "F" && lx >= 5 && lx <= 10 && ly < 6) v = ly === 0 ? 2 : 0;
        } else {
          /* the far wall, at half speed: big dark stones in the black */
          var bx = (x + (cx >> 1)), cell = hash((bx / 24) | 0, (y / 24) | 0);
          v = 0;
          if ((cell & 7) === 0) {
            var dx = (bx % 24) - 12, dy = (y % 24) - 12, r = 6 + (cell >>> 4) % 5;
            if (dx * dx + dy * dy * 1.6 < r * r && ((bx + y) & 1)) v = 1;
          }
        }
        tones[y * W + x] = v;
      }
    }
  }
  function visible(x, m) { return x > camX - m && x < camX + W + m; }
  function drawFx(e, layer, m) { if (e && !e.dead && visible(e.x, m || 80)) e.draw(S, layer); }
  function heroPose() {
    var p = R.p;
    if (R.state === "dead") return R.stateT < 0.32 ? AGONY : null;
    if (R.state === "beam") return R.stateT > 1.43 ? IDLE : null;
    if (p.hurtT < 0.3) return HURT;
    var s = p.slashT;
    if (s < 0.05) return WIND;
    if (s < 0.09) return CUT;
    if (s < 0.2) return DOWN;
    if (s < 0.3) return X.lerpPose(DOWN, IDLE, (s - 0.2) / 0.1);
    if (!p.ground) return p.vy < 40 ? JUMPP : FALLP;
    if (p.landT < 0.22) return LAND;
    if (Math.abs(p.vx) > 5) return RUNF[Math.floor(p.runT * 9) % 8];
    return (game.time % 1.6) < 0.8 ? IDLE : IDLE2;
  }
  function drawLayer(layer) {
    R.deco.forEach(function (d) { drawFx(d, layer, 50); });
    R.fires.forEach(function (f) { drawFx(f.fx, layer, 70); });
    R.vents.forEach(function (v) { drawFx(v.fx, layer, 90); });
    R.items.forEach(function (it) { if (!it.got) drawFx(it.fx, layer, 30); });
    if (R.chest) drawFx(R.chest.fx, layer, 90);
    R.barrels.forEach(function (b) { drawFx(b.fx, layer, 150); });
    R.foes.forEach(function (f) { if (!f.dead) drawFx(f.fx, layer, 60); });
  }
  var fresh = false;   /* set by update: a 120 Hz screen draws twice per step, and the second draw reuses the picture */
  function drawScene(g) {
    if (!fresh) { g.sprite(S.sprite, 0, 0); drawHud(g); return; }
    fresh = false;
    var cx = Math.round(camX), p = R.p;
    paintWorld(cx);
    S.begin(cx, 0);
    drawLayer("back");
    var ps = heroPose();
    var blink = p.inv > 0 && R.state === "play" && (Math.floor(game.time * 15) & 1);
    if (ps && !blink) LoFX.body(S, ps, p.x, p.y, p.face < 0);
    drawLayer("front");
    if (R.bodyFx) R.bodyFx.draw(S);
    if (p.slashFx) p.slashFx.draw(S);
    R.fx.forEach(function (e) { drawFx(e, undefined, 150); });
    S.finish();
    g.sprite(S.sprite, 0, 0);
    drawHud(g);
  }
  var HEART = LoGame.sprite([".00.00.", "0330330", "0333330", ".03330.", "..030..", "...0..."]);
  var HEART0 = LoGame.sprite([".00.00.", "0110110", "0111110", ".01110.", "..010..", "...0..."]);
  var COIN = LoGame.sprite([".000.", "03320", "03220", "03220", ".000."]);
  function drawHud(g) {
    g.rect(0, 0, W, 15, g.INK);
    for (var i = 0; i < MAXHP; i++) g.sprite(i < R.p.hp ? HEART : HEART0, 4 + i * 9, 4);
    g.sprite(COIN, 36, 5);
    g.text(R.coins + "/" + R.coinsTotal, 44, 1, { color: g.PAPER });
    g.text(fmt(R.time), W - 4, 1, { color: g.PAPER, align: "right" });
    if (R.toastT > 0) {
      var tw = g.measure(R.toast) + 10;
      g.window(Math.round((W - tw) / 2), 20, tw, 18, { thin: true });
      g.text(R.toast, W / 2, 23, { align: "center" });
    }
  }
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); }

  /* the rock above and below the world: the same cave going on */
  function paintBands(s, st) {
    s.clear(s.INK);
    var top = st.y, bot = st.y + st.worldH;
    if (top > 0) { s.rect(0, 0, st.w, top, s.DARK); s.dither(0, 0, st.w, top - 1, s.INK, 1); s.rect(0, top - 1, st.w, 1, s.MID); }
    if (bot < st.h) { s.rect(0, bot, st.w, st.h - bot, s.DARK); s.dither(0, bot + 2, st.w, st.h - bot - 2, s.INK, 1); }
    if (st.x > 0) {
      s.rect(0, 0, st.x, st.h, s.DARK); s.dither(0, 0, st.x, st.h, s.INK, 2);
      s.rect(st.x + st.worldW, 0, st.w - st.x - st.worldW, st.h, s.DARK); s.dither(st.x + st.worldW, 0, st.w - st.x - st.worldW, st.h, s.INK, 2);
    }
  }

  /* ---------- the runtime's back key (UI.md 8.1) ---------- */
  var backFn = null;
  function onBack() { if (backFn) backFn(); }
  function leave(fn, guardText) {
    if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
    if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
    backFn = fn || null;
    PAD.guard(guardText || null);
  }
  var GUARD_TEXT = { zh: "这一关会从头开始", en: "The level would start over" };
  function toTitle() { pausing = false; game.ambience(null); game.go("title"); }
  function playing() { leave(function () { if (!pausing) pause(); }, t(GUARD_TEXT)); }
  var pausing = false;
  async function pause() {
    if (pausing || R.state === "win") return;
    pausing = true;
    leave(toTitle, t(GUARD_TEXT));
    game.sfx("tap");
    var i = await game.choose([t({ zh: "继续", en: "Resume" }), t({ zh: "重新开始", en: "Restart" }), t({ zh: "回到标题", en: "Title" })],
      { title: t({ zh: "暂停", en: "Paused" }) });
    if (!pausing) return;
    pausing = false;
    if (i === 1) { game.go("play", null, { to: 0 }); return; }
    if (i === 2) { toTitle(); return; }
    playing();
  }

  game.scene("play", {
    enter: function () {
      newRun(); updateCam(0, true); pausing = false; fresh = true;
      playing();
      game.ambience("wind", 0.3);
      R.state = "beam"; R.stateT = 0; R.bodyFx = fxAt("spawn/respawn-beam", R.p.x, R.p.y, { seed: 12 });
    },
    update: function (dt) {
      fresh = true;
      if (game.pressed("start")) { pause(); return; }
      step(dt);
    },
    draw: drawScene
  });

  game.scene("results", {
    enter: function (a) { this.a = a; leave(function () { game.go("title"); }); game.ambience(null); },
    update: function () { if (game.ok() || game.pressed("b")) { game.sfx("tap"); game.go("title"); } },
    draw: function (g) {
      var a = this.a, r = a.rec;
      g.clear(g.INK);
      g.text(t({ zh: "出洞了！", en: "Out of the cave!" }), W / 2, 18, { color: g.PAPER, align: "center" });
      var rows = [
        [t({ zh: "用时", en: "Time" }), fmt(r.time)],
        [t({ zh: "金币", en: "Coins" }), r.coins + " / " + a.total],
        [t({ zh: "倒下", en: "Falls" }), String(r.deaths)],
        [t({ zh: "最快", en: "Best" }), best ? fmt(best.time) : "-"]
      ];
      rows.forEach(function (row, i) {
        g.text(row[0], 44, 46 + i * 16, { color: g.MID });
        g.text(row[1], W - 44, 46 + i * 16, { color: g.PAPER, align: "right" });
      });
      if (a.newBest) g.text(t({ zh: "新纪录", en: "New best" }), W / 2, 112, { color: g.PAPER, align: "center" });
      g.text(t({ zh: "A 回标题", en: "A  title" }), W / 2, 128, { color: g.MID, align: "center" });
    }
  });

  /* ---------- the title: lo-title over a cover painted live by pixelfx ---------- */
  var titleCanvas = null, titleMenu = null, onTitle = false, busy = false;
  var CW = 160, CH = 160;
  var coverS = LoFX.screen(CW, CH);
  var coverFire = fxAt("fire/campfire", 96, 136, { seed: 3, height: 26 });
  var coverTorch = fxAt("fire/torch", 26, 92, { seed: 7 });
  var coverLast = 0;
  coverFire.update(1); coverTorch.update(1);
  function paintCover(px, tt) {
    var dt = Math.min(0.1, Math.max(0, tt - coverLast)); coverLast = tt;
    coverFire.update(dt); coverTorch.update(dt);
    var tones = coverS.tones;
    for (var y = 0; y < CH; y++) for (var x = 0; x < CW; x++) {
      var v = 0;
      if (y >= 136) v = y === 136 ? 2 : (hash(x >> 1, y >> 1) % 7 === 0 ? 0 : 1);
      else if (y < 30 - ((hash(x >> 3, 1) % 9) + (x % 8 < 4 ? 2 : 0))) v = 1;
      else if (((x * 7 + y * 3) % 37) === 0 && y < 120) v = 1;
      tones[y * CW + x] = v;
    }
    coverS.begin(0, 0);
    coverTorch.draw(coverS, "back"); coverFire.draw(coverS, "back");
    LoFX.body(coverS, GUARD, 62, 136, false);
    coverTorch.draw(coverS, "front"); coverFire.draw(coverS, "front");
    coverS.finish();
    for (var j = 0; j < CW * CH; j++) px[j] = 3 - tones[j];   /* lo-title counts from paper */
  }
  function titleMount() {
    if (titleMenu || typeof LoTitle === "undefined") return;
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    document.body.appendChild(titleCanvas);
    var art = { w: CW, h: CH, px: new Uint8Array(CW * CH), fps: 15, focus: 120 };
    art.paint = paintCover;
    paintCover(art.px, 0);
    titleMenu = LoTitle.mount(titleCanvas, {
      layout: "full", theme: "dark", base: "short", menu: "drum",
      art: art,
      title: { text: t({ zh: "余烬洞", en: "EMBER CAVE" }), y: 40 },
      items: [{ label: t({ zh: "开始", en: "Start" }) }, { label: t({ zh: "玩法", en: "How to play" }) }],
      index: 0,
      note: best ? t({ zh: "最快 {t}", en: "Best {t}" }, { t: fmt(best.time) }) : t({ zh: "特效试玩关", en: "An effects test level" }),
      hint: t({ zh: "选 · A 确定", en: "choose · A ok" }),
      onMove: function () { game.sfx("move"); },
      onPick: function (i) { game.sfx("tap"); titlePick(i); }
    });
  }
  function titleShow(on) { if (titleCanvas) { titleCanvas.style.display = on ? "block" : "none"; titleCanvas.style.pointerEvents = on ? "auto" : "none"; } }
  function titleUnmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  async function titlePick(i) {
    if (busy) return;
    busy = true;
    if (i === 0) { onTitle = false; titleUnmount(); busy = false; game.go("play"); return; }
    titleShow(false); onTitle = false;
    await game.say([
      t({ zh: "左右走，A 跳（按久跳得高），B 挥剑。", en: "Left and right to walk, A to jump (hold it to go higher), B to swing." }),
      t({ zh: "史莱姆和蝙蝠一剑就倒。砍桶会炸，快跑开。", en: "Slimes and bats fall to one cut. Cut the barrel, then run: it blows." }),
      t({ zh: "地缝喷火时别站在上面。篝火是存档点。", en: "Keep off the vents while they burn. A campfire is where you start again." }),
      t({ zh: "走到洞底打开宝箱。START 或返回键暂停。", en: "Open the chest at the far end. START or the back key pauses." })
    ]);
    titleShow(true); onTitle = true; busy = false;
    if (titleMenu && titleMenu.redraw) titleMenu.redraw();
  }
  game.scene("title", {
    enter: function () {
      leave(null); busy = false; onTitle = true;
      titleMount(); titleShow(true);
      if (titleMenu && titleMenu.set) titleMenu.set({ note: best ? t({ zh: "最快 {t}", en: "Best {t}" }, { t: fmt(best.time) }) : t({ zh: "特效试玩关", en: "An effects test level" }) });
    },
    update: function () {
      if (!onTitle || !titleMenu || busy) return;
      var keys = ["up", "down", "left", "right", "a", "start"];
      for (var i = 0; i < keys.length; i++) if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
    },
    draw: function (g) { g.clear(g.INK); }
  });

  /* for tests: the run in progress */
  window.EMBER = { game: game, run: function () { return R; }, cam: function () { return camX; }, cover: paintCover, coverSize: [CW, CH] };
  game.start("title");
})();
