/* 夜市 / Night Market: 弹珠台, the marble board. Hold A to pull the spring, let go: the harder the pull, the
   further left the marble comes over the top before it falls through the pins. Left / right give the board a
   knock, twice a marble. Nine slots at the bottom; the narrow one in the middle pays 12. MIT License. */
(function () {
  var L = 18, Rt = 136, TOP = 22, SLOT_Y = 114, BOT = 128, BR = 1.5;
  var VALUES = [2, 0, 3, 1, 12, 1, 3, 0, 2];
  /* the slots' edges: the middle one is narrow, the rest share what is left */
  var MIDW = 8, EDGES = [];
  (function () { var w = (Rt - L - MIDW) / 8, x = L; for (var i = 0; i <= 9; i++) { EDGES.push(x); x += i === 4 ? MIDW : w; } })();
  function slotAt(x) { for (var i = 0; i < 9; i++) if (x < EDGES[i + 1]) return i; return 8; }
  var PINS = [];
  (function () {
    for (var r = 0; r < 9; r++) {
      var y = 32 + r * 9, off = r % 2 ? 6 : 0;
      for (var x = L + 6 + off; x < Rt - 3; x += 12) PINS.push({ x: x, y: y });
    }
    /* two guard pins over the 20 slot make it hard to reach */
    var c = (L + Rt) / 2;
    PINS.push({ x: c - 7, y: SLOT_Y - 5 }); PINS.push({ x: c + 7, y: SLOT_Y - 5 });
  })();

  /* one step of the marble's fall; pure so the tests (and tuning) can run it */
  function step(b, dt, rnd) {
    var n = 4, h = dt / n;
    for (var s = 0; s < n; s++) {
      b.vy += 220 * h;
      b.x += b.vx * h; b.y += b.vy * h;
      for (var i = 0; i < PINS.length; i++) {
        var p = PINS[i], dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), min = BR + 1;
        if (d < min && d > 0.0001) {
          var nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
          b.x = p.x + nx * min; b.y = p.y + ny * min;
          if (dot < 0) {
            b.vx -= 1.55 * dot * nx; b.vy -= 1.55 * dot * ny;
            b.vx += (rnd() - 0.5) * 10;
            b.hit = (b.hit || 0) + 1;
          }
        }
      }
      if (b.x < L + BR) { b.x = L + BR; b.vx = Math.abs(b.vx) * 0.5; }
      if (b.x > Rt - BR) { b.x = Rt - BR; b.vx = -Math.abs(b.vx) * 0.5; }
      if (b.y >= SLOT_Y) {
        /* between the slot walls it only falls */
        if (b.slot == null) b.slot = slotAt(b.x);
        var lo = EDGES[b.slot] + BR, hi = EDGES[b.slot + 1] - BR;
        if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; }
        if (b.y > BOT - BR) { b.y = BOT - BR; b.vy = 0; b.vx *= 0.5; b.rest = true; }
      }
    }
  }
  function dropX(p) { return Rt - 6 - p * (Rt - L - 12); }
  NM.marble = { step: step, dropX: dropX, VALUES: VALUES, PINS: PINS };

  var ball, launch, pull, pulling, left, earned, done, nudges, tipT, wins, flashSlot, knock;

  function setup() {
    ball = null; launch = null; pull = 0; pulling = false; nudges = 2; knock = 0;
    left = NM.rounds.marble(); earned = 0; done = false; wins = []; flashSlot = -1;
  }
  function value(k) { return VALUES[k] * (k === 4 && NM.ev("lucky") ? 2 : 1); }
  function fire() {
    var p = clamp(pull + rand(-0.04, 0.04), 0, 1);
    pulling = false; pull = 0; left--; nudges = 2;
    launch = { t: 0, p: p, x: dropX(p) };
    sfx("spring");
  }
  function settle() {
    var k = ball.slot, v = value(k);
    wins.push(v); flashSlot = k;
    if (v >= 12) { sfx("jackpot"); game.shake(2, 0.3); NM.burst(ball.x, ball.y - 4, 18, PAPER, 70); }
    else if (v > 0) sfx("catch"); else sfx("nope");
    if (v > 0) { earned += v; NM.award(v, ball.x, ball.y - 10); }
    ball = null;
    game.after(0.6, function () { flashSlot = -1; });
    if (left <= 0) game.after(1.0, finish);
  }
  async function finish() {
    if (done) return; done = true;
    var msg = earned ? t("{n} 颗珠子，+{t} 票", "{n} marbles, +{t} tickets", { n: wins.length, t: earned }) : t("一颗也没进分", "No score this time");
    if (await NM.roundOver("marble", msg)) setup();
  }

  function drawBoard(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    var kx = Math.round(knock * 2);
    g.origin(kx, 0);
    g.rect(L - 4, TOP - 6, Rt - L + 30, BOT - TOP + 12, DARK);
    g.frame(L - 4, TOP - 6, Rt - L + 30, BOT - TOP + 12, MID);
    /* the arc over the top and the launch lane on the right */
    for (var a = 0; a <= 32; a++) {
      var ang = Math.PI * (a / 32), x = (L + Rt + 14) / 2 - Math.cos(ang) * (Rt - L + 14) / 2, y = TOP + 6 - Math.sin(ang) * 8;
      g.pixel(Math.round(x), Math.round(y), MID);
    }
    g.rect(Rt + 2, TOP + 4, 1, BOT - TOP - 4, MID);
    for (var i = 0; i < PINS.length; i++) { g.pixel(PINS[i].x, PINS[i].y, PAPER); g.pixel(PINS[i].x, PINS[i].y + 1, MID); }
    for (var k = 0; k <= VALUES.length; k++) g.rect(Math.round(EDGES[k]), SLOT_Y, 1, BOT - SLOT_Y, MID);
    for (var s = 0; s < VALUES.length; s++) {
      var sx = Math.round(EDGES[s]), sw = Math.round(EDGES[s + 1]) - sx;
      if (s === flashSlot && Math.floor(game.time * 12) % 2) g.rect(sx + 1, SLOT_Y, sw - 1, BOT - SLOT_Y, MID);
      if (s === 4) g.dither(sx + 1, SLOT_Y, sw - 1, BOT - SLOT_Y, INK, 1);
    }
    g.rect(L - 4, BOT, Rt - L + 30, 2, MID);
    /* the plunger */
    var py = BOT - 4 + Math.round(pull * 10);
    g.rect(Rt + 6, py, 5, 3, PAPER);
    g.rect(Rt + 8, py + 3, 1, 144 - py, MID);
    for (var c = 0; c < 4; c++) g.rect(Rt + 5, py - 3 - c * 3 + Math.round(pull * c * 2), 7, 1, DARK);
    g.origin(0, 0);
    /* the slot values under the board */
    for (var v = 0; v < VALUES.length; v++) {
      var val = value(v);
      /* the slots beside the narrow middle one put their number at their outer side, so the three never touch */
      var lx = v === 3 ? EDGES[3] + 4 : v === 5 ? EDGES[6] - 4 : (EDGES[v] + EDGES[v + 1]) / 2;
      g.text(String(val), Math.round(lx) + kx, BOT + 2, { align: "center", color: val >= 12 ? PAPER : val ? MID : DARK });
    }
  }
  function drawBall(g) {
    var kx = Math.round(knock * 2), x, y;
    if (launch) {
      var k = launch.t / 0.55;
      if (k < 0.4) { x = Rt + 8; y = LoGame.lerp(BOT - 6, TOP + 6, k / 0.4); }
      else {
        var u = (k - 0.4) / 0.6, cxm = (L + Rt + 14) / 2, rx = (Rt - L + 14) / 2;
        var a0 = 0, a1 = Math.acos(clamp((cxm - launch.x) / rx, -1, 1));
        var ang = LoGame.lerp(a0, a1, u);
        x = cxm + Math.cos(ang) * rx; y = TOP + 5 - Math.sin(ang) * 7;
      }
    } else if (ball) { x = ball.x; y = ball.y; }
    else if (left > 0 && !done) { x = Rt + 8; y = BOT - 6 + Math.round(pull * 10) - 2; }
    else return;
    g.rect(Math.round(x - 1) + kx, Math.round(y - 1), 3, 3, PAPER);
    g.pixel(Math.round(x - 1) + kx, Math.round(y - 1), MID);
  }
  function drawSide(g) {
    for (var i = 0; i < left - (ball || launch ? 0 : 1); i++) g.rect(4, 120 - i * 6, 3, 3, PAPER);
    NM.gauge(g, 151, 30, 4, 60, pull, null);
    for (var n = 0; n < nudges; n++) g.rect(4, 22 + n * 6, 4, 2, ball ? MID : DARK);
  }

  game.scene("marble", {
    enter: function () {
      NM.current = "marble"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("剩下的珠子会作废", "The marbles left would be lost"));
      tipT = NM.S.tips.marble ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      knock = knock * Math.pow(0.001, dt);
      if (Math.abs(knock) < 0.05) knock = 0;
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.marble = 1; NM.save(); } else return; }
      if (launch) {
        launch.t += dt;
        if (launch.t >= 0.55) {
          ball = { x: launch.x, y: TOP + 6, vx: -10 - launch.p * 10, vy: 10 };
          launch = null;
        }
        return;
      }
      if (ball) {
        var before = ball.hit || 0;
        if (nudges > 0 && (game.pressed("left") || game.pressed("right"))) {
          var d = game.pressed("left") ? -1 : 1;
          ball.vx += d * 45; ball.vy -= 15; nudges--; knock = d; sfx("thud"); game.shake(1, 0.08);
        }
        step(ball, dt, function () { return NM.rnd.next(); });
        if ((ball.hit || 0) > before) sfx("pin");
        if (ball.rest) settle();
        return;
      }
      if (NM.busy || done || left <= 0) return;
      var touch = NM.worldTap(true);
      if (game.btn("a") || touch) {
        if (!pulling) { pulling = true; pull = 0; }
        var was = pull;
        pull = Math.min(1, pull + dt / 1.3);
        if (Math.floor(was * 8) !== Math.floor(pull * 8)) sfx("charge");
      } else if (pulling) fire();
    },
    draw: function (g) {
      drawBoard(g);
      drawBall(g);
      drawSide(g);
      NM.fxDraw(g);
      NM.hud(g, t("弹珠", "Marbles") + (NM.ev("lucky") ? " " + t("中间x2", "mid x2") : ""));
      if (tipT > 0) {
        g.window(10, 40, 140, 46);
        g.text(t("按住 A 拉弹簧，松手放", "Hold A to pull, let go"), 80, 46, { align: "center" });
        g.text(t("拉得越满，落得越靠左", "Harder: further left"), 80, 60, { align: "center" });
        g.text(t("←→ 拍台子，每颗两次", "L/R: knock, twice"), 80, 72, { align: "center", color: DARK });
      }
    }
  });
})();
