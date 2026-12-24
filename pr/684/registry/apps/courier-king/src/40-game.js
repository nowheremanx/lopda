/* 单王: one thumb, one screen. A swipe turns, a still finger brakes. Everything else happens by riding through it. */
var W = 160, H = 204, TOP = 18, FOOT = 22;
var game = LoGame.create({ width: W, height: H, fill: true, lang: "zh", bands: paintBands });
var T = game.t, INK = 0, DARK = 1, MID = 2, PAPER = 3;
var S = null;                 /* the run and everything that only the screen knows about it */
/* what is kept: the day you have reached (1-3), the most orders on each, and whether the last day was won */
var SAVE = { v: 1, day: 1, best: [0, 0, 0], king: false };
var newer = false;            /* a save from a later version of the game is never written over */
function keep() { if (newer) return; try { game.save("save", SAVE); } catch (e) { /* a full or closed store costs the record, not the ride */ } }

var WORDS = {
  title: T({ zh: "单王", en: "RUN KING" }), go: T({ zh: "滑一下，开骑", en: "Swipe to ride" }),
  you: T({ zh: "你", en: "YOU" }), day: T({ zh: "第 {n} 天", en: "DAY {n}" }), wave: T({ zh: "一路绿灯", en: "ALL GREEN" }),
  hold: T({ zh: "按住不动是刹车", en: "Hold still to brake" }),
  full: T({ zh: "装满了", en: "Full!" }), late: T({ zh: "超时", en: "LATE" }),
  run: T({ zh: "连送", en: "RUN" }), ouch: T({ zh: "哎哟", en: "Ow!" }),
  awe: [T({ zh: "开挂了？", en: "Cheater?!" }), T({ zh: "等等我", en: "Wait up!" })],
  rush: [T({ zh: "平台：限时减 5 分钟", en: "APP: 5 min less per order" }), T({ zh: "平台：限时再减 5 分钟", en: "APP: 5 min less again" })],
  win: T({ zh: "今日单王是你", en: "You are Run King" }), king: T({ zh: "整个片区的单王是你", en: "King of the whole block" }), lose: T({ zh: "今日单王：{n}", en: "Run King: {n}" }), next: T({ zh: "去第 {n} 天", en: "On to day {n}" }), tie: T({ zh: "平手，不分单王", en: "A tie. No king today" }),
  best: T({ zh: "连送 {n}  最高 {m}", en: "Run {n}  Best {m}" }),
  tomorrow: T({ zh: "平台：明天的目标 {n} 单", en: "APP: {n} tomorrow, OK?" }),
  again: T({ zh: "再来一局", en: "Ride again" }), rest: T({ zh: "歇会儿", en: "Paused" }), on: T({ zh: "接着骑", en: "Keep riding" })
};

/* the others: a name, which sprites, and what they say */
var WHO = {
  fei: { name: T({ zh: "小飞", en: "FEI" }), art: "2", enter: T({ zh: "这片归我", en: "My turf." }), steal: [T({ zh: "手慢无", en: "Too slow" }), T({ zh: "谢了", en: "Thanks" }), T({ zh: "先走一步", en: "Mine!" })] },
  zhou: { name: T({ zh: "老周", en: "ZHOU" }), art: "3", enter: T({ zh: "慢慢来，稳", en: "Slow is steady" }), steal: [T({ zh: "顺路，顺路", en: "On my way" })] },
  xue: { name: T({ zh: "学霸", en: "XUE" }), art: "4", enter: T({ zh: "我都算过了", en: "I did the math" }), steal: [T({ zh: "果然在这", en: "As computed" })], camp: T({ zh: "下一单在这", en: "Next one: here" }) }
};

function fresh() {
  var run = CK.run({ day: SAVE.day, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  run.begin();
  S = { run: run, phase: "ready", t: 0, pops: [], puffs: [], toast: null, say: null, birds: [], show: [run.me].concat(run.rivals).map(face), bump: [0, 0], day: SAVE.day, lead: false, chainT: 0, hint: 0, endT: 0 };
  S.toast = null;
  [[20, 55], [25, 60], [31, 67], [68, 113], [130, 135], [100, 47]].forEach(function (b) { S.birds.push({ x: b[0], y: b[1], hx: b[0], hy: b[1], fly: 0 }); });
}
function face(m) { return { x: m.x, y: m.y, dir: "right", trail: [] }; }

/* ---- the thumb ---- */
var touch = null;
function thumb(dt) {
  var p = game.pointer, k = game.stage.k || 1;
  if (p.pressed) touch = { x: p.stageX, y: p.stageY, t: 0, steered: false };
  if (!touch) return false;
  touch.t += dt;
  var dx = p.stageX - touch.x, dy = p.stageY - touch.y, far = Math.sqrt(dx * dx + dy * dy) * k, acted = false;
  /* the first 11 px of a swipe steer; later in the same drag it takes a longer, clearly different stretch, so the
     hook at the end of a thumb's arc does not undo the turn */
  if (far > (touch.steered ? 24 : 11)) {
    var turned = !touch.steered || (dx * touch.dx + dy * touch.dy) / (Math.sqrt(dx * dx + dy * dy) || 1) < 0.5;
    if (turned) { swipe(dx, dy); acted = true; var l = Math.sqrt(dx * dx + dy * dy); touch.dx = dx / l; touch.dy = dy / l; }
    touch.x = p.stageX; touch.y = p.stageY; touch.steered = true;
  }
  if (!p.down) {
    /* on the first screen a plain tap sets off too, straight ahead */
    if (S.phase === "ready" && !touch.steered) { swipe(S.run.me.hx, S.run.me.hy); acted = true; }
    touch = null;
  }
  return acted;
}
function swipe(dx, dy) {
  if (S.phase === "ready") { S.phase = "ride"; S.t = 0; S.run.setOff(); game.sfx("ok"); game.music(SND.song); }
  var me = S.run.me, hx = me.hx, hy = me.hy;
  S.run.steer(dx, dy);
  S.mark = { x: dx, y: dy, t: 0.35 };
  if (me.hx !== hx || me.hy !== hy) SND.turn();
}
function keys() {
  var x = (game.pressed("right") ? 1 : 0) - (game.pressed("left") ? 1 : 0), y = (game.pressed("down") ? 1 : 0) - (game.pressed("up") ? 1 : 0);
  if (x || y) { swipe(x, y); return true; }
  return false;
}
function onPauseKey() {
  var p = game.pointer; if (!p.pressed) return false;
  return p.stageX > game.stage.x + W - 26 && p.stageY < game.stage.y + TOP + 6;
}

/* ---- what happened, told in pictures and sound ---- */
function pop(x, y, text, o) { o = o || {}; S.pops.push({ x: x, y: y, text: text, t: 0, life: o.life || 0.9, big: !!o.big }); if (S.pops.length > 6) S.pops.shift(); }
function speak(who, text, sec) { S.say = { who: who, text: text, t: sec || 1.4 }; }
function riders() { return [S.run.me].concat(S.run.rivals); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function hear(e) {
  var mine = e.who === "me";
  if (e.type === "pick") {
    if (mine) { SND.pick(); pop(e.o.shop.x, e.o.shop.y - 10, "+", { life: 0.5 }); }
    else if (e.close) { SND.stolen(); speak(e.who, pick(WHO[e.who].steal)); }
  } else if (e.type === "drop") {
    S.bump[mine ? 0 : 1] = 0.4;
    if (!mine) return;
    if (e.late) { SND.late(); pop(e.o.home.x, e.o.home.y - 12, WORDS.late); return; }
    SND.drop(e.chain); S.chainT = CK.TUNE.chain;
    if (e.chain > 1) pop(e.o.home.x, e.o.home.y - 12, WORDS.run + " " + e.chain, { big: e.chain > 2 }); else pop(e.o.home.x, e.o.home.y - 12, "+1");
    if (e.chain === 4 || e.chain === 8) speak(S.run.best().who, pick(WORDS.awe));
  } else if (e.type === "wave") {
    game.flash(0.08); SND.wave(); S.toast = { text: WORDS.run + " " + e.chain + "  " + WORDS.wave, t: 2 };
  } else if (e.type === "camp") {
    if (!S.say && WHO[e.who].camp) speak(e.who, WHO[e.who].camp, 1.8);
  } else if (e.type === "crash") {
    if (mine) { SND.crash(); game.shake(2, 0.25); S.chainT = 0; } else speak(e.who, WORDS.ouch, 1);
    for (var i = 0; i < 6; i++) S.puffs.push({ x: e.x, y: e.y, vx: Math.cos(i) * 26, vy: Math.sin(i * 1.7) * 22, t: 0.5 });
  } else if (e.type === "enter") speak(e.who, WHO[e.who].enter, 2.2);
  else if (e.type === "rush") { S.toast = { text: WORDS.rush[Math.min(1, e.minute - 1)], t: 2.2 }; SND.rush(); if (e.minute === 2) game.music(faster()); }
  else if (e.type === "full") pop(S.run.me.x, S.run.me.y - 14, WORDS.full);
  else if (e.type === "over") {
    S.phase = "over"; S.endT = 0; game.musicStop(); S.toast = null;
    S.won = S.run.won(); S.first = S.won && S.day === 3 && !SAVE.king;
    SAVE.best[S.day - 1] = Math.max(SAVE.best[S.day - 1], S.run.me.done);
    if (S.won) { if (S.day === 3) SAVE.king = true; else SAVE.day = Math.max(SAVE.day, S.day + 1); }
    keep(); game.sfx(S.won ? "win" : "lose");
  }
}
function faster() { var s = {}; for (var k in SND.song) s[k] = SND.song[k]; s.bpm = 146; return s; }

/* ---- between the rules and the picture ---- */
function follow(f, m, dt) {
  f.x += (m.x - f.x) * 0.5; f.y += (m.y - f.y) * 0.5;       /* rounds a corner off instead of snapping to it */
  if (Math.abs(m.hx) > 0.5) f.dir = m.hx > 0 ? "right" : "left"; else f.dir = m.hy > 0 ? "down" : "up";
  if (m.boost > 0 && m.down <= 0) { if (game.frame % 3 === 0) { f.trail.push({ x: f.x, y: f.y, dir: f.dir }); if (f.trail.length > 3) f.trail.shift(); } }
  else if (f.trail.length && game.frame % 3 === 0) f.trail.shift();
  if (m.v > 58 && game.frame % (m.boost > 0 ? 4 : 9) === 0) S.puffs.push({ x: f.x - m.hx * 6, y: f.y + 3, vx: -m.hx * 12, vy: -m.hy * 12 - 4, t: 0.3 });
}
function alive(dt) {
  S.t += dt;
  S.pops = S.pops.filter(function (p) { p.t += dt; return p.t < p.life; });
  S.puffs = S.puffs.filter(function (p) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.t > 0; });
  if (S.toast && (S.toast.t -= dt) <= 0) S.toast = null;
  if (S.say && (S.say.t -= dt) <= 0) S.say = null;
  if (S.mark && (S.mark.t -= dt) <= 0) S.mark = null;
  if (S.run.wave > 0) S.chainT = CK.TUNE.chain; else if (S.chainT > 0) S.chainT -= dt;
  for (var i = 0; i < 2; i++) if (S.bump[i] > 0) S.bump[i] -= dt;
  /* pigeons mind riders, and come back */
  S.birds.forEach(function (b) {
    S.show.forEach(function (f) { if (b.fly <= 0 && S.phase === "ride" && Math.abs(f.x - b.x) + Math.abs(f.y - b.y) < 13) { b.fly = 3; b.vx = (b.x - f.x) * 4 + 8; b.vy = -34; } });
    if (b.fly > 0) { b.fly -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.fly <= 0) { b.x = b.hx; b.y = b.hy; } }
  });
}

/* ◂ stops for a breather while riding; three minutes are cheap to lose, so HOME leaves at once */
var backFn = null;
function onBack() { if (backFn) backFn(); }
function back(fn) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn;
}
function rest() { if (S.phase === "ride") { S.phase = "rest"; S.run.me.braking = false; touch = null; game.sfx("tick"); } }
if (typeof document !== "undefined") document.addEventListener("visibilitychange", function () { if (document.hidden && S) rest(); });

game.scene("street", {
  enter: function () { fresh(); },
  update: function (dt) {
    var R = S.run, me = R.me;
    if (S.phase === "ready") { back(null); R.idle(dt); alive(dt); if (!thumb(dt)) keys(); return; }
    if (S.phase === "ride") {
      back(rest);
      if (onPauseKey() || game.pressed("start")) { rest(); return; }
      thumb(dt); keys();
      var hold = !!(touch && !touch.steered && touch.t > 0.16) || game.btn("b") || game.btn("a");
      if (hold && !me.braking && me.v > 30) SND.brake();
      me.braking = hold; if (hold) S.braked = true;
      R.step(dt); R.events.splice(0).forEach(hear);
      riders().forEach(function (m, i) { follow(S.show[i], m, dt); }); alive(dt);
      var lead = R.won(); if (lead !== S.lead) { S.lead = lead; if (R.t > 8) S.bump[lead ? 0 : 1] = 0.6; }
      return;
    }
    if (S.phase === "rest") {
      back(function () { fresh(); });
      /* a swipe or a tap goes on; the lower key starts over */
      if (thumb(dt)) { S.phase = "ride"; return; }
      if (keys() || game.pressed("start") || game.pressed("a")) { S.phase = "ride"; return; }
      if (game.pointer.released && !touch) { if (inside(REST_AGAIN)) { game.sfx("tap"); fresh(); } else if (inside(REST_ON)) { game.sfx("tap"); S.phase = "ride"; } }
      return;
    }
    S.endT += dt; alive(dt); back(function () { fresh(); });
    /* the press must be a new one: the last swipe of the run may end on the key */
    if (S.endT > 0.9 && game.pointer.pressed) S.armed = true;
    if (S.endT > 1 && (game.pressed("a") || game.pressed("start") || (S.armed && game.pointer.released && inside(OVER_AGAIN)))) { game.sfx("tap"); fresh(); }
    touch = null;
  },
  draw: function (g) { paint(g); }
});
var REST_ON = [30, 92, 100, 24], REST_AGAIN = [30, 122, 100, 24], OVER_AGAIN = [16, 150, 128, 26];
function inside(b) { var x = game.pointer.stageX - game.stage.x, y = game.pointer.stageY - game.stage.y; return x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]; }

/* ---- the picture ---- */
function paint(g) {
  var R = S.run;
  g.clear(INK);
  g.origin(0, TOP); g.clip(0, 0, W, CK.MAP.h);
  g.sprite(STREET, 0, 0);
  R.lights.forEach(function (L) { light(g, L); });
  S.birds.forEach(function (b) { g.sprite(b.fly > 0 || Math.floor(game.time * 2 + b.hx) % 5 === 0 ? ART.bird1 : ART.bird, b.x, b.y); });
  R.cars.forEach(function (c) {
    if (c.hx) g.sprite(c.kind ? ART.cab : ART.car, c.x - 5, c.y - 3, { flip: c.hx < 0 }); else g.sprite(c.kind ? ART.cabUp : ART.carUp, c.x - 3, c.y - 5, { flipY: c.hy > 0 });
  });
  S.puffs.forEach(function (p) { g.sprite(p.t > 0.18 ? ART.puff : ART.puff1, p.x - 2, p.y - 2, { color: PAPER }); });
  marks(g, false);
  riders().map(function (m, i) { return { m: m, f: S.show[i], n: i }; }).filter(function (r) { return !r.n || r.m.out; })
    .sort(function (a, b) { return (a.n ? 0 : 6) + a.f.y - (b.n ? 0 : 6) - b.f.y; }).forEach(function (r) { rider(g, r); });
  marks(g, true);
  if (S.phase === "ride" && S.t < 1.2) tag(g, S.show[0].x, S.show[0].y - 21, WORDS.you);
  riders().forEach(function (m, i) { if (S.say && i && m.who === S.say.who) tag(g, S.show[i].x, S.show[i].y - 23, S.say.text); });
  S.pops.forEach(function (p) {
    var y = p.y - 14 - 12 * Math.min(1, p.t * 3), w = g.measure(p.text), x = LoGame.clamp(p.x - w / 2, 4, W - w - 4);
    g.rect(x - 3, y - (p.big ? 2 : 0), w + 6, p.big ? 17 : 13, INK); g.text(p.text, x, y, { color: PAPER });
  });
  g.origin(0, 0); g.clip();
  hud(g); foot(g);
  if (S.phase === "ready") ready(g);
  if (S.phase === "rest") { shade(g); g.window(20, 62, 120, 92); g.text(WORDS.rest, 80, 71, { align: "center" }); key(g, REST_ON, WORDS.on, true); key(g, REST_AGAIN, WORDS.again, false); }
  if (S.phase === "over") over(g);
}
function tag(g, x, y, s) {
  var w = g.measure(s) + 6; x = LoGame.clamp(Math.round(x - w / 2), 1, W - w - 1); y = Math.max(1, Math.round(y));
  g.window(x, y, w, 15, { thin: true }); g.text(s, x + 3, y + 1);
}
/* a road that crosses the cars shows a bar when they have green, dots when you do */
function light(g, L) {
  var big = L.aves.length > 1, off = big ? 12 : 11;
  S.run.G.out[L.node].forEach(function (x) {
    var go = S.run.go(L, x.x); if (go === null) return;
    var half = x.ave ? 8 : 4, cx = L.x + x.x * off, cy = L.y + x.y * off, i;
    if (Math.abs(x.x) > 0.5) { if (go) for (i = -half; i <= half; i += 3) g.rect(cx, cy + i, 2, 1, PAPER); else g.rect(cx - 1, cy - half, 3, half * 2 + 1, INK); }
    else { if (go) for (i = -half; i <= half; i += 3) g.rect(cx + i, cy, 1, 2, PAPER); else g.rect(cx - half, cy - 1, half * 2 + 1, 3, INK); }
  });
}
function rider(g, r) {
  var m = r.m, f = r.f, tail = r.n ? WHO[m.who].art : "", x = Math.round(f.x), y = Math.round(f.y);
  if (m.down > 0) { g.sprite(ART.down, x - 6, y - 5, { flip: f.dir === "left" }); var k = game.time * 9; g.sprite(ART.star, x - 2 + Math.cos(k) * 8, y - 12 + Math.sin(k) * 2); g.sprite(ART.star, x - 2 - Math.cos(k) * 8, y - 12 - Math.sin(k) * 2); return; }
  if (m.safe > 0 && game.frame % 8 < 3) return;
  f.trail.forEach(function (q, i) { body(g, q.x, q.y, q.dir, tail, { color: i > 1 ? PAPER : DARK }); });
  body(g, x, y - (m.v > 20 && game.frame % 10 < 4 ? 1 : 0), f.dir, tail);
}
function body(g, x, y, dir, tail, o) {
  o = o || {};
  if (dir === "left" || dir === "right") { o.flip = dir === "left"; var s = ART["side" + tail]; g.sprite(s, x - 6, y + 4 - s.h, o); }
  else { var v = ART[(dir === "up" ? "back" : "front") + tail]; g.sprite(v, x - 4, y + 6 - v.h, o); }
}
/* orders at the shops (behind the riders) and the doors you ride to (over them) */
function marks(g, doors) {
  S.run.orders.forEach(function (o) {
    if (o.on && !doors) { var y = o.shop.y - 17 + (Math.floor(game.time * 4 + o.id) % 2); g.sprite(ART.order, o.shop.x - 6, y); }
    if (!o.on && doors && o.by === S.run.me) {
      var left = o.due - S.run.t, hurry = left < 7;
      if (hurry && Math.floor(game.time * 6) % 2) g.sprite(ART.home, o.home.x - 5, o.home.y - 16, { map: [1, 1, 2, 3] }); else g.sprite(ART.home, o.home.x - 5, o.home.y - 16);
    }
  });
}
function clock(sec) { var s = Math.ceil(sec); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + s % 60; }
function hud(g) {
  var R = S.run;
  /* the platform talks over the score for a moment, never over the street */
  if (S.toast) { g.rect(0, 0, W, TOP, PAPER); g.text(S.toast.text, 80, 2, { align: "center" }); return; }
  g.rect(0, 0, W, TOP, INK);
  g.text(WORDS.you + " " + R.me.done, 4, 2 - (S.bump[0] > 0.2 ? 1 : 0), { color: PAPER });
  if (S.phase !== "ready" && R.won()) g.sprite(ART.king, 8 + g.measure(WORDS.you + " " + R.me.done), 6, { color: PAPER });
  var top = R.best(), name = WHO[top.who].name + " " + top.done;
  if (top.done > R.me.done) g.sprite(ART.king, 128 - g.measure(name), 6, { color: PAPER });
  g.text(name, 138, 2 - (S.bump[1] > 0.2 ? 1 : 0), { color: PAPER, align: "right" });
  var last = R.left < 20 && S.phase === "ride" && Math.floor(game.time * 3) % 2;
  if (!last) g.text(clock(R.left), 72, 2, { color: PAPER, align: "center" });
  g.rect(147, 5, 3, 8, PAPER); g.rect(152, 5, 3, 8, PAPER);
}
function foot(g) {
  var y = H - FOOT, R = S.run, i, me = R.me;
  g.rect(0, y, W, FOOT, INK);
  for (i = 0; i < CK.TUNE.bag; i++) {
    var o = me.bag[i], x = 5 + i * 12;
    g.sprite(o ? ART.bag : ART.slot, x, y + 4);
    if (o) { var k = LoGame.clamp((o.due - R.t) / o.limit, 0, 1); g.rect(x, y + 14, 8, 2, DARK); g.rect(x, y + 14, Math.round(8 * k), 2, PAPER); }
  }
  if (R.wave > 0 && S.phase !== "over") {
    /* the bar of a green wave: the street is yours until it runs out */
    g.rect(68, y + 1, 90, 18, Math.floor(game.time * 6) % 2 ? PAPER : MID); g.text(WORDS.wave, 113, y + 2, { align: "center" });
    g.rect(68, y + 17, 90, 3, DARK); g.rect(68, y + 17, Math.round(90 * R.wave / CK.TUNE.wave), 3, PAPER);
  } else if (me.chain > 1 && S.chainT > 0) {
    g.text(WORDS.run + " " + me.chain, 155, y + 2, { color: PAPER, align: "right" });
    g.rect(115, y + 17, 40, 2, DARK); g.rect(115, y + 17, Math.round(40 * S.chainT / CK.TUNE.chain), 2, PAPER);
  } else if (S.phase === "ride" && S.t > 6 && S.t < 60 && !S.braked) g.text(WORDS.hold, 155, y + 4, { color: MID, align: "right" });
}
function shade(g) { g.dither(0, TOP, W, CK.MAP.h, INK, 2); }
function key(g, b, s, on) { g.rect(b[0], b[1], b[2], b[3], on ? INK : PAPER); g.frame(b[0], b[1], b[2], b[3], INK); g.text(s, b[0] + b[2] / 2, b[1] + (b[3] - 13) / 2, { align: "center", color: on ? PAPER : INK }); }
/* big letters: the pixel font, doubled */
var bigCache = {};
function big(g, s, y, tone) {
  var c = bigCache[s], x, j;
  if (!c) {
    var w = g.measure(s); g.rect(0, 0, w + 1, 14, PAPER); g.text(s, 0, 0); c = bigCache[s] = { w: w, on: [] };
    for (j = 0; j < 14; j++) for (x = 0; x < w; x++) if (g.get(x, j) === INK) c.on.push([x, j]);
  }
  return function () { c.on.forEach(function (p) { g.rect(80 - c.w + p[0] * 2, y + p[1] * 2, 2, 2, tone); }); };
}
function ready(g) {
  var ink = big(g, WORDS.title, 33, INK), p, x, R = S.run;
  hud(g);
  g.window(16, 26, 128, 82); ink();
  /* today, and who else rides */
  g.text(WORDS.day.replace("{n}", S.day), 26, 90); R.rivals.forEach(function (m, i) { var s = ART["side" + WHO[m.who].art]; g.sprite(s, 124 - i * 20, 103 - s.h, { flip: true }); });
  /* the whole game in one picture: food, then a door */
  g.sprite(ART.order, 45, 68 + Math.floor(game.time * 3) % 2); for (x = 0; x < 6; x++) g.rect(63 + x * 5 + Math.floor(game.time * 8) % 5, 76, 2, 2, DARK); g.sprite(ART.home, 100, 69);
  /* a thumb that shows the swipe */
  p = (game.time % 1.6) / 1.1; var e = p > 1 ? 1 : 1 - (1 - p) * (1 - p);
  g.window(30, 158, 100, 40);
  g.text(WORDS.go, 80, 162, { align: "center" });
  for (x = 0; x < 5; x++) if (x / 5 < e) g.rect(54 + x * 10, 185, 5, 2, MID);
  if (p < 1.25) g.sprite(ART.thumb, 50 + 48 * e, 180 + (p > 1 ? -2 : 0));
  tag(g, S.show[0].x + 6, S.show[0].y + TOP - 24, WORDS.you);
}
function over(g) {
  if (S.endT < 0.5) return;
  var R = S.run, a = R.me.done, top = R.best(), y = 58 + 8 * (3 - R.rivals.length), most = Math.max(1, a, top.done);
  shade(g);
  g.window(8, 34, 144, 148);
  g.text(S.first ? WORDS.king : S.won ? WORDS.win : a === top.done ? WORDS.tie : WORDS.lose.replace("{n}", WHO[top.who].name), 80, 42, { align: "center" });
  /* everyone who rode, most orders first */
  riders().sort(function (p, q) { return q.done - p.done || (p === R.me ? -1 : 1); }).forEach(function (m, i) {
    var mine = m === R.me, s = ART["side" + (mine ? "" : WHO[m.who].art)];
    if (mine) g.rect(12, y - 1, 136, 16, MID);
    if (!i && a !== top.done) g.sprite(ART.crown, 132, y + 3);
    g.sprite(s, 16, y + 14 - s.h); g.text(mine ? WORDS.you : WHO[m.who].name, 34, y + 1);
    g.rect(68, y + 4, 40, 5, mine ? PAPER : MID); g.rect(68, y + 4, Math.round(40 * m.done / most), 5, INK); g.text(m.done, 113, y + 1);
    y += 16;
  });
  g.text(WORDS.best.replace("{n}", R.me.best).replace("{m}", SAVE.best[S.day - 1]), 80, 124, { align: "center" });
  g.text(WORDS.tomorrow.replace("{n}", most + 5), 80, 136, { align: "center", color: DARK });
  key(g, OVER_AGAIN, S.won && S.day < 3 ? WORDS.next.replace("{n}", S.day + 1) : WORDS.again, S.endT > 1);
}

/* ---- above and below the street: roofs under the sky, and your own handlebar with a speedometer ---- */
function paintBands(s, st) {
  var i, y, w = st.w, top = st.y, foot = st.y + st.worldH, room = st.h - foot, v = S && S.phase === "ride" ? S.run.me.v : 0;
  s.clear(INK);
  if (st.x > 0) { for (i = 0; i < st.h; i += 6) { s.rect(st.x - 4, i, 1, 3, DARK); s.rect(st.x + st.worldW + 3, i, 1, 3, DARK); } }
  if (top > 6) {
    for (i = 0; i < w; i += 11) { var h = Math.min(top - 2, 6 + (i * i * 5 + i * 3) % 19); s.rect(i, top - h, 10, h, DARK); for (y = top - h + 3; y < top - 2; y += 4) { if ((i + y) % 3) s.rect(i + 2, y, 2, 2, MID); if ((i * 3 + y) % 4) s.rect(i + 6, y, 2, 2, MID); } }
    s.rect(0, top - 1, w, 1, INK);
  }
  if (room > 22) {
    var cx = w >> 1, cy = foot + Math.min(26, room - 6), a;
    s.rect(cx - 62, cy - 3, 124, 6, DARK); s.rect(cx - 74, cy - 5, 26, 10, MID); s.rect(cx + 48, cy - 5, 26, 10, MID);
    for (i = 0; i < 6; i++) { s.rect(cx - 72 + i * 4, cy - 5, 1, 10, INK); s.rect(cx + 51 + i * 4, cy - 5, 1, 10, INK); }
    s.circle(cx, cy, 17, PAPER, true); s.circle(cx, cy, 17, INK); s.circle(cx, cy, 15, DARK);
    for (i = 0; i <= 8; i++) { a = Math.PI * (0.85 + 1.3 * i / 8); s.pixel(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, INK); }
    a = Math.PI * (0.85 + 1.3 * Math.min(1, v / 100)); s.line(cx, cy, cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, INK); s.rect(cx - 1, cy - 1, 3, 3, INK);
    if (room > 60) { s.rect(cx - 3, cy + 17, 6, room, DARK); }
  }
}
game.start("street");
/* the days come back from the last visit; a run already under way keeps its own */
Promise.resolve(game.load("save")).then(function (d) {
  if (d && d.v > 1) newer = true;
  if (!d || d.v !== 1) return;
  SAVE.day = LoGame.clamp(Math.floor(d.day) || 1, 1, 3); SAVE.king = !!d.king;
  if (Array.isArray(d.best)) SAVE.best = [0, 1, 2].map(function (i) { return Math.max(0, Math.floor(d.best[i]) || 0); });
  if (S.phase === "ready" && S.day !== SAVE.day) fresh();
}).catch(function () { /* an unreadable save: day one, and it is written over at the next result */ });
