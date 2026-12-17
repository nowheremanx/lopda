/* 中年修炼手册 / MidLife: nine hobbies that had borrowed a shared mechanic now play their own way: sorting the
   washed dishes into the rack, a cocktail from memory, leaning a motorbike through bends, filling the NAS's disks,
   a net for butterflies, flashing the router while the family needs the internet, untangling 9.9-yuan earbuds,
   the right charger off the drawer's belt and stroking the old phone until it lights. Each round sets R.want, the
   key a player would press now ("hold" and "let" for A held and let go), which the tests' bot follows.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, one = ML.one;
  var ARROWS = ["left", "up", "right", "down"];
  /* an arrow pressed, or a tap on the world read as the side it fell on (from the world's middle at cx, cy) */
  function dirHit(cx, cy) {
    for (var i = 0; i < 4; i++) if (game.pressed(ARROWS[i])) return ARROWS[i];
    if (ML.worldTap()) {
      var p = game.pointer, dx = p.x - (cx || 80), dy = p.y - (cy || 79);
      return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    }
    return null;
  }
  function arrow(g, x, y, d, tone) {   /* a small arrow pointing d, centred on x, y */
    var k, v = d === "up" || d === "down", s = d === "left" || d === "up" ? -1 : 1;
    for (k = 0; k < 5; k++) {
      if (v) g.rect(x - k, y - s * (2 - k), k * 2 + 1, 1, tone); else g.rect(x - s * (2 - k), y - k, 1, k * 2 + 1, tone);
    }
    if (v) g.rect(x - 1, y + s * 2 - (s < 0 ? 0 : 3) + (s < 0 ? 1 : 0), 3, 4, tone); else g.rect(x + s * 2 - (s < 0 ? 0 : 3) + (s < 0 ? 1 : 0), y - 1, 4, 3, tone);
  }
  ML.arrow = arrow;
  function rate(n, goal) { return n >= goal[2] ? 3 : n >= goal[1] ? 2 : 1; }
  function out(id, R, n, goal, lines) {
    var b = ML.S.best; b[id] = Math.max(b[id] || 0, n);
    var r = rate(n, goal);
    return { xp: r, lines: [lines[0]].concat(lines[r]) };
  }

  /* ---------------- 洗碗: the washed things go to their place in the rack; the pot soaks till tomorrow ---------------- */
  var DISH = [["盘子", "Plate", "left"], ["碗", "Bowl", "up"], ["杯子", "Cup", "right"], ["锅", "The pot", "down"]];
  function dishNext(R) { R.k = ML.rnd.next() < 0.16 && R.n > 1 ? 3 : Math.floor(ML.rnd.next() * 3); R.left = Math.max(0.9, 2 - R.n * 0.06); R.fly = 0; }
  function drawDish(g, k, x, y) {
    if (k === 0) { ML.disc(g, x, y, 9, 3, PAPER); ML.ellipse(g, x, y, 9, 3, INK); ML.ellipse(g, x, y, 5, 1, MID); }
    else if (k === 1) { ML.disc(g, x, y - 2, 8, 2, MID); g.rect(x - 7, y - 2, 15, 4, PAPER); ML.disc(g, x, y + 2, 7, 3, PAPER); ML.ellipse(g, x, y - 2, 8, 2, INK); g.rect(x - 8, y - 2, 1, 4, INK); g.rect(x + 8, y - 2, 1, 4, INK); g.rect(x - 3, y + 5, 7, 1, INK); }
    else if (k === 2) { g.rect(x - 5, y - 6, 10, 12, PAPER); g.frame(x - 5, y - 6, 10, 12, INK); g.frame(x + 5, y - 3, 4, 6, INK); }
    else { g.rect(x - 12, y - 4, 24, 10, DARK); g.frame(x - 12, y - 4, 24, 10, INK); g.rect(x - 16, y - 3, 4, 2, INK); g.rect(x + 12, y - 3, 4, 2, INK); g.rect(x - 8, y - 2, 16, 2, INK); }
  }
  ML.round("dishes", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("洗好的放回碗架：盘子左，碗上，杯子右。", "Washed things to the rack: plates left, bowls up, cups right."),
        t("锅放下面泡着，明天再说。A 开始", "The pot soaks below (down). Tomorrow. A to start")];
    },
    start: function (R) { R.n = 0; R.good = 0; R.bad = 0; R.word = ""; R.wt = 0; R.done = [0, 0, 0, 0]; dishNext(R); },
    hud: function (R) { return t("洗碗 · 放对 {n}", "Dishes · {n} right", { n: R.good }); },
    update: function (R, dt) {
      R.wt -= dt;
      if (R.fly > 0) { R.fly -= dt; if (R.fly <= 0) dishNext(R); R.want = null; return; }
      R.want = DISH[R.k][2];
      R.left -= dt;
      var d = dirHit(80, 96);
      if (!d && R.left > 0) return;
      R.n += 1; R.to = d || "none";
      if (d === DISH[R.k][2]) {
        R.good += 1; R.done[R.k] += 1; sfx(R.k === 3 ? "tap" : "ok");
        R.word = R.k === 3 ? t("泡着，明天再说", "Soak it. Tomorrow.") : one([t("放好了", "Put away"), t("叮", "Clink"), t("对", "Right")]);
      } else {
        R.bad += 1; sfx(d ? "err" : "miss");
        R.word = !d ? t("手上的水还在滴", "Still dripping in your hand") : R.k === 3 ? t("锅还油着，先泡上吧", "Still greasy. Soak it.") : t("老婆会重新放一遍", "Your wife will move it later");
      }
      R.wt = 0.9; R.fly = 0.25;
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 50, PAPER, 1);
      /* the rack: plates stand on the left, bowls lie on top, cups hang on the right */
      g.rect(10, 30, 140, 3, INK); g.rect(10, 62, 140, 3, INK); g.rect(10, 30, 3, 35, INK); g.rect(147, 30, 3, 35, INK);
      for (var x = 16; x < 56; x += 6) g.rect(x, 44, 1, 18, INK);
      for (var i = 0; i < Math.min(6, R.done[0]); i++) { g.rect(18 + i * 6, 40, 4, 22, PAPER); g.frame(18 + i * 6, 40, 4, 22, INK); }
      for (i = 0; i < Math.min(4, R.done[1]); i++) { ML.disc(g, 80, 54 - i * 4, 13, 4, PAPER); ML.ellipse(g, 80, 54 - i * 4, 13, 4, INK); }
      for (i = 0; i < Math.min(4, R.done[2]); i++) { g.rect(110 + i * 9, 36, 7, 10, PAPER); g.frame(110 + i * 9, 36, 7, 10, INK); }
      g.text(t("盘", "plate"), 35, 16, { align: "center", color: INK }); g.text(t("碗", "bowl"), 80, 16, { align: "center", color: INK }); g.text(t("杯", "cup"), 125, 16, { align: "center", color: INK });
      /* the sink, with the soaking pots */
      g.rect(30, 112, 100, 20, DARK); g.frame(30, 112, 100, 20, INK); g.rect(34, 116, 92, 4, MID);
      for (i = 0; i < Math.min(3, R.done[3]); i++) { g.rect(40 + i * 28, 118, 20, 8, INK); g.rect(42 + i * 28, 119, 16, 2, MID); }
      if (R.fly <= 0) {
        drawDish(g, R.k, 80, 92);
        g.text(L(DISH[R.k]), 80, 100, { align: "center", color: INK });
        g.rect(60, 108, Math.round(40 * Math.max(0, R.left) / 2), 2, INK);
        arrow(g, 60, 92, "left", DARK); arrow(g, 100, 92, "right", DARK); arrow(g, 80, 78, "up", DARK); arrow(g, 80, 106, "down", DARK);
      } else {
        var f = 1 - R.fly / 0.25, tx = R.to === "left" ? 35 : R.to === "right" ? 125 : 80, ty = R.to === "up" ? 48 : R.to === "down" ? 120 : R.to === "none" ? 92 : 48;
        drawDish(g, R.k, Math.round(80 + (tx - 80) * f), Math.round(92 + (ty - 92) * f));
      }
      if (R.wt > 0) g.text(R.word, 80, 68, { align: "center", color: PAPER, shadow: INK });
    },
    end: function (R) {
      return out("dishes", R, R.good, [10, 18, 26], [t("放对 {n} 件", "{n} put right", { n: R.good }),
        [t("放得乱七八糟。老婆又放了一遍。", "All over the place. Your wife redid it.")],
        [t("基本放对了。锅还在水池里泡着。", "Mostly right. The pot is still soaking.")],
        [t("碗架整整齐齐。锅？明天再说。", "A tidy rack. The pot? Tomorrow.")]]);
    }
  });

  /* ---------------- 调酒: a recipe shown, then hidden; take the bottles in that order ---------------- */
  var BOT = [["金酒", "Gin"], ["朗姆", "Rum"], ["伏特加", "Vodka"], ["汤力水", "Tonic"], ["柠檬汁", "Lemon"], ["糖浆", "Syrup"]];
  var DRINK = [["金汤力", "Gin and tonic"], ["莫吉托", "Mojito"], ["自创一杯", "House special"], ["老板推荐", "The usual"]];
  function mixNext(R) {
    var len = 2 + Math.min(2, R.n), all = [0, 1, 2, 3, 4, 5], r = [];
    for (var i = 0; i < len; i++) r.push(all.splice(Math.floor(ML.rnd.next() * all.length), 1)[0]);
    R.rec = r; R.got = 0; R.show = 1.4 + len * 0.5; R.wait = 0; R.drink = L(DRINK[R.n % DRINK.length]); R.pour = 0;
  }
  ML.round("cocktail", {
    time: 0, floor: INK,
    tip: function () {
      return [t("学调酒。先看配方，记住顺序。", "Mixing drinks. Read the recipe, keep the order."),
        t("配方收起来后，左右选瓶，A 倒。三杯。A 开始", "Then pick the bottles: left, right, A to pour. Three drinks. A to start")];
    },
    start: function (R) { R.n = 0; R.N = 3; R.good = 0; R.c = 0; R.miss = 0; mixNext(R); },
    hud: function (R) { return t("调酒 · 第 {n} 杯", "Cocktail · drink {n}", { n: Math.min(R.N, R.n + 1) }); },
    update: function (R, dt) {
      R.pour = Math.max(0, R.pour - dt);
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) { R.n += 1; if (R.n >= R.N) R.over = true; else mixNext(R); } return; }
      if (R.show > 0) { R.show -= dt; R.want = null; if (ML.hit()) R.show = 0; return; }
      var want = R.rec[R.got];
      R.want = R.c === want ? "a" : (want > R.c ? "right" : "left");
      if (game.pressed("left")) { R.c = (R.c + 5) % 6; sfx("move"); }
      if (game.pressed("right")) { R.c = (R.c + 1) % 6; sfx("move"); }
      var pick = game.pressed("a") ? R.c : -1;
      if (ML.worldTap()) { var p = game.pointer; if (p.y > 70 && p.y < 120) { R.c = Math.max(0, Math.min(5, Math.floor((p.x - 8) / 24))); pick = R.c; } }
      if (pick < 0) return;
      R.pour = 0.4;
      if (pick === want) { R.got += 1; sfx("tap"); if (R.got >= R.rec.length) { R.good += 1; sfx("ok"); ML.pop(one([t("像那么回事", "Looks the part"), t("好喝", "Tasty")]), 80, 52); R.wait = 1.1; R.ok = true; } }
      else { R.miss += 1; sfx("err"); ML.pop(t("顺序错了，这杯倒掉", "Wrong order. Pour it out."), 80, 52); R.wait = 1.1; R.ok = false; }
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(0, 66, 160, 4, INK); g.rect(0, 120, 160, 24, INK); g.rect(0, 120, 160, 2, MID);
      for (var i = 0; i < 6; i++) {
        var x = 20 + i * 24, on = i === R.c && R.show <= 0 && R.wait <= 0, h = 26 + (i % 3) * 4;
        g.rect(x - 5, 116 - h, 10, h, i % 2 ? MID : PAPER); g.rect(x - 2, 112 - h, 4, 5, INK); g.frame(x - 5, 116 - h, 10, h, INK);
        g.rect(x - 4, 104 - h / 2, 8, 6, INK);
        if (on) { arrow(g, x, 76 - (h - 26), "down", PAPER); g.frame(x - 8, 114 - h - 6, 16, h + 10, PAPER); }
      }
      if (R.show <= 0 && R.wait <= 0) g.text(L(BOT[R.c]), Math.max(24, Math.min(136, 20 + R.c * 24)), 124, { align: "center", color: PAPER });
      /* the glass, filling layer by layer */
      g.line(64, HUD + 8, 96, HUD + 8, PAPER); g.line(64, HUD + 8, 80, HUD + 30, PAPER); g.line(96, HUD + 8, 80, HUD + 30, PAPER);
      g.rect(79, HUD + 30, 2, 12, PAPER); g.rect(72, HUD + 42, 16, 2, PAPER);
      for (i = 0; i < R.got; i++) { var yy = HUD + 26 - i * 5, hw = Math.round((HUD + 30 - yy) * 0.7); g.rect(80 - hw, yy, hw * 2, 4, i % 2 ? MID : PAPER); }
      if (R.show > 0) {
        g.window(20, 18, 120, 44);
        g.text(R.drink, 80, 20, { align: "center", color: INK });
        g.text(R.rec.map(function (k) { return L(BOT[k]); }).join(" → "), 80, 36, { align: "center", color: DARK });
        g.rect(40, 54, Math.round(80 * R.show / (1.4 + R.rec.length * 0.5)), 2, INK);
      } else { g.text(R.drink, 3, HUD + 4, { color: PAPER }); g.text(t("第 {n} 步", "Step {n}", { n: R.got + 1 }), 157, HUD + 4, { align: "right", color: MID }); }
    },
    end: function (R) {
      return out("cocktail", R, R.good, [1, 2, 3], [t("调对 {n} 杯", "{n} mixed right", { n: R.good }),
        [t("调了三杯，自己喝了。还是白酒好。", "Three drinks, all yours. Baijiu is better.")],
        [t("有两杯像样。还是白酒好。", "Two decent ones. Baijiu is still better.")],
        [t("三杯都对。朋友夸你。你说还是白酒好。", "All three right. Friends praise you. You say baijiu is better.")]]);
    }
  });

  /* ---------------- 摩托: the road bends; lean the bike so it stays on the line ---------------- */
  ML.round("moto", {
    time: 22, floor: INK,
    tip: function () {
      return [t("周末骑摩托出去。山路弯多。", "A weekend ride. The hill road bends."),
        t("按住左右压弯，跟着路走，别出线。A 开始", "Hold left or right to lean with the road. A to start")];
    },
    start: function (R) { R.lean = 0; R.road = 0; R.bend = 0; R.next = 1.2; R.in = 0; R.out = 0; R.off = 0; R.z = 0; },
    hud: function (R) { return t("摩托 · 稳 {n} 秒", "Ride · {n} s smooth", { n: Math.floor(R.in) }); },
    update: function (R, dt) {
      R.z += dt;
      R.next -= dt;
      if (R.next <= 0) { R.bend = R.bend ? 0 : (ML.rnd.next() < 0.5 ? -1 : 1) * (0.5 + ML.rnd.next() * 0.5); R.next = R.bend ? 1.6 + ML.rnd.next() : 0.8 + ML.rnd.next() * 0.8; }
      R.road += (R.bend - R.road) * Math.min(1, dt * 1.6);
      var d = (game.btn("right") || (game.pointer.down && ML.worldTap(true) && game.pointer.x > 80) ? 1 : 0) - (game.btn("left") || (game.pointer.down && ML.worldTap(true) && game.pointer.x <= 80) ? 1 : 0);
      R.lean = Math.max(-1, Math.min(1, R.lean + d * dt * 2.2 - (d ? 0 : R.lean * dt * 1.5)));
      var err = R.lean - R.road;
      R.want = err < -0.12 ? "right" : err > 0.12 ? "left" : null;
      if (Math.abs(err) < 0.22) R.in += dt;
      else { R.out += dt; if (Math.abs(err) > 0.6 && R.off <= 0) { R.off = 1; sfx("err"); ML.pop(err > 0 ? t("压过了", "Too far in") : t("压不下去", "Not leaning"), 80, 60); } }
      if (R.off > 0) R.off -= dt;
    },
    draw: function (g, R) {
      var tilt = R.lean * 0.35, i, y;
      /* the hills and the horizon tilt with you */
      g.clear(MID);
      for (var x = 0; x < 160; x += 2) {
        var hy = Math.round(56 + (x - 80) * tilt);
        g.rect(x, HUD, 2, Math.max(0, hy - HUD), PAPER);
        g.rect(x, hy, 2, 4 + Math.round(3 * Math.sin(x / 13 + R.z * 0.3)), DARK);
      }
      /* the road runs to the bend's side */
      for (y = 60; y < 144; y += 2) {
        var f = (y - 56) / 88, cx = Math.round(80 + R.road * 70 * (1 - f) * (1 - f) + (y - 100) * tilt * 0.4), hw = Math.round(6 + f * 60);
        g.rect(cx - hw, y, hw * 2, 2, DARK);
        if ((Math.floor(y / 6 + R.z * 12) % 3) === 0) g.rect(cx - 1, y, 2, 2, PAPER);
        g.rect(cx - hw, y, 1, 2, INK); g.rect(cx + hw - 1, y, 1, 2, INK);
      }
      /* the bike from behind, leaning */
      var bx = 80, by = 132, lx = Math.round(R.lean * 10);
      g.line(bx, by, bx + lx, by - 22, INK); g.line(bx + 1, by, bx + lx + 1, by - 22, INK);
      g.rect(bx - 3, by - 4, 7, 6, INK);
      g.line(bx + lx - 9, by - 20, bx + lx + 9, by - 20, INK);
      g.rect(bx + lx - 5, by - 18, 10, 10, DARK); g.frame(bx + lx - 5, by - 18, 10, 10, INK);
      g.circle(bx + Math.round(lx * 1.3), by - 26, 4, INK, true);
      /* where the road wants you: a gauge */
      g.rect(40, 136, 80, 4, INK); g.rect(Math.round(80 + R.road * 36) - 6, 136, 12, 4, PAPER); g.rect(Math.round(80 + R.lean * 36) - 1, 134, 3, 8, PAPER); g.frame(Math.round(80 + R.lean * 36) - 2, 133, 5, 10, INK);
    },
    end: function (R) {
      var s = Math.round(R.in);
      return out("moto", R, s, [8, 13, 17], [t("顺着路骑了 {n} 秒", "{n} s with the road", { n: s }),
        [t("压弯压怂了。回家没敢说。", "Lost your nerve on the bends. Not mentioned at home.")],
        [t("骑了一圈，风很大。", "A loop. Windy.")],
        [t("弯道一个接一个，人车合一。回来在车库擦了半天车。", "Bend after bend, one with the bike. Then polishing it in the garage.")]]);
    }
  });

  /* ---------------- NAS: files come in; each to the left or right disk, and keep both from running out ---------------- */
  var FILES = [["电影", "Films", 5], ["照片", "Photos", 3], ["学习资料", "Study files", 4], ["备份的备份", "Backup of the backup", 6], ["孩子视频", "Kid videos", 4], ["游戏", "Games", 5], ["文档", "Documents", 1], ["音乐", "Music", 2]];
  function nasNext(R) { R.f = FILES[Math.floor(ML.rnd.next() * FILES.length)]; R.fall = 0; }
  ML.round("nas", {
    time: 24, floor: INK,
    tip: function () {
      return [t("NAS 到了，两块硬盘，每块 12T。", "The NAS is here: two disks, 12 TB each."),
        t("文件来了，左右选一块盘放。放不下就得再买盘。A 开始", "Files come in. Left or right disk. Too full and it's another disk. A to start")];
    },
    start: function (R) { R.d = [0, 0]; R.saved = 0; R.tb = 0; R.buy = 0; R.slide = 0; nasNext(R); },
    hud: function (R) { return t("NAS · 存了 {n}T", "NAS · {n} TB kept", { n: R.tb }); },
    update: function (R, dt) {
      if (R.slide > 0) { R.slide -= dt; R.want = null; return; }
      var sz = R.f[2], fit = [R.d[0] + sz <= 12, R.d[1] + sz <= 12];
      R.want = fit[0] && (!fit[1] || R.d[0] >= R.d[1]) ? "left" : fit[1] ? "right" : "left";   /* the fuller disk that still takes it */
      var k = -1, d = dirHit(80, 80);
      if (d === "left") k = 0; else if (d === "right") k = 1;
      if (k < 0) return;
      R.to = k; R.slide = 0.3;
      if (R.d[k] + sz <= 12) { R.d[k] += sz; R.saved += 1; R.tb += sz; sfx(R.d[k] === 12 ? "ok" : "tap"); if (R.d[k] === 12) ML.pop(t("正好装满", "Full to the byte"), k ? 120 : 40, 60); }
      else { R.buy += 1; R.d[k] = sz; sfx("err"); ML.pop(t("放不下，又买了一块", "No room. Another disk."), 80, 60); }
      if (R.d[k] === 12) R.d[k] = 0;   /* a full disk goes on the shelf, a new one in */
      nasNext(R);
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(30, 64, 100, 56, INK); g.rect(32, 66, 96, 52, MID);
      for (var k = 0; k < 2; k++) {
        var x = 38 + k * 46;
        g.rect(x, 70, 38, 46, INK); g.rect(x + 2, 72, 34, 42, PAPER);
        var h = Math.round(42 * R.d[k] / 12);
        g.rect(x + 2, 114 - h, 34, h, R.d[k] >= 10 ? DARK : MID);
        for (var s = 1; s < 12; s++) g.rect(x + 2, 114 - Math.round(42 * s / 12), 3, 1, INK);
        g.text(R.d[k] + "/12T", x + 19, 120, { align: "center", color: PAPER });
        arrow(g, x + 19, 92, k ? "right" : "left", INK);
      }
      g.rect(124, 68, 2, 2, PAPER);
      /* the file on its way */
      var fw = 30 + R.f[2] * 6, fx = 80 - fw / 2, fy = HUD + 14;
      g.window(fx, fy, fw, 30);
      g.text(L(R.f), 80, fy + 2, { align: "center", color: INK });
      g.text(R.f[2] + "T", 80, fy + 15, { align: "center", color: DARK });
      if (R.buy) g.text(t("多买了 {n} 块盘", "{n} extra disks", { n: R.buy }), 80, 132, { align: "center", color: MID });
    },
    end: function (R) {
      return out("nas", R, R.saved, [12, 20, 28], [t("存了 {n} 批，{t}T", "{n} batches, {t} TB", { n: R.saved, t: R.tb }),
        [t("盘又买了一块。资料是一眼没看。", "Another disk bought. Nothing in it watched.")],
        [t("文件都在了。打开过的不到十个。", "All filed. Fewer than ten ever opened.")],
        [t("两块盘码得整整齐齐。学习资料还是没学。", "Two disks packed neatly. The study files, unstudied.")]]);
    }
  });

  /* ---------------- 抓虫: a butterfly flutters; move the net under it and swoop ---------------- */
  ML.round("bugs", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("带孩子去公园抓蝴蝶。孩子在玩手机。", "Butterflies in the park with the kid. The kid is on the phone."),
        t("方向键挪网，A 一扑。也可以直接点蝴蝶。A 开始", "Arrows move the net, A swoops. Or tap the butterfly. A to start")];
    },
    start: function (R) { R.x = 80; R.y = 90; R.bx = 80; R.by = 60; R.vx = 20; R.vy = 0; R.got = 0; R.sw = 0; R.wing = 0; R.tries = 0; },
    hud: function (R) { return t("抓虫 · 抓到 {n}", "Bugs · {n} caught", { n: R.got }); },
    update: function (R, dt) {
      R.wing += dt;
      if (ML.rnd.next() < dt * 2.5) { R.vx = (ML.rnd.next() - 0.5) * 90; R.vy = (ML.rnd.next() - 0.5) * 70; }
      R.bx = Math.max(14, Math.min(146, R.bx + R.vx * dt)); R.by = Math.max(HUD + 14, Math.min(110, R.by + R.vy * dt));
      if (R.bx <= 14 || R.bx >= 146) R.vx = -R.vx; if (R.by <= HUD + 14 || R.by >= 110) R.vy = -R.vy;
      if (R.sw > 0) { R.sw -= dt; R.want = null; return; }
      var sp = 90 * dt;
      if (game.btn("left")) R.x -= sp; if (game.btn("right")) R.x += sp; if (game.btn("up")) R.y -= sp; if (game.btn("down")) R.y += sp;
      R.x = Math.max(10, Math.min(150, R.x)); R.y = Math.max(HUD + 10, Math.min(118, R.y));
      var dx = R.bx - R.x, dy = R.by - R.y, near = Math.abs(dx) < 9 && Math.abs(dy) < 9;
      R.want = near ? "a" : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
      var swoop = game.pressed("a");
      if (ML.worldTap()) { R.x = game.pointer.x; R.y = game.pointer.y; swoop = true; dx = R.bx - R.x; dy = R.by - R.y; }
      if (!swoop) return;
      R.sw = 0.4; R.tries += 1;
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        R.got += 1; sfx("ok"); ML.pop(one([t("抓到了", "Got it"), t("孩子抬头看了一眼", "The kid looked up")]), R.x, R.y - 16);
        R.bx = ML.rnd.next() < 0.5 ? 10 : 150; R.by = HUD + 20 + ML.rnd.next() * 60;
      } else { sfx("miss"); ML.pop(t("扑空", "Missed"), R.x, R.y - 16); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 40, PAPER, 1);
      for (var i = 0; i < 9; i++) { g.rect(i * 19, 112 + (i % 3) * 2, 3, 6, DARK); g.rect(i * 19 + 8, 116, 2, 5, DARK); }
      g.rect(0, 120, 160, 24, DARK);
      /* the butterfly: wings open and shut */
      var bx = Math.round(R.bx), by = Math.round(R.by), w = Math.floor(R.wing * 10) % 2 ? 5 : 2;
      ML.disc(g, bx - 3, by - 2, w, 4, PAPER); ML.disc(g, bx + 3, by - 2, w, 4, PAPER);
      ML.ellipse(g, bx - 3, by - 2, w, 4, INK); ML.ellipse(g, bx + 3, by - 2, w, 4, INK);
      g.rect(bx, by - 5, 1, 8, INK);
      /* the net on its pole from the bottom right */
      var nx = Math.round(R.x), ny = Math.round(R.y + (R.sw > 0 ? 4 : 0));
      g.line(nx + 7, ny + 7, 158, 142, INK); g.line(nx + 8, ny + 7, 159, 142, DARK);
      g.circle(nx, ny, 9, INK, false); g.circle(nx, ny, 8, DARK, false);
      for (var k = -6; k <= 6; k += 3) g.rect(nx + k, ny - 6, 1, 12, DARK);
    },
    end: function (R) {
      return out("bugs", R, R.got, [3, 6, 9], [t("抓到 {n} 只", "{n} caught", { n: R.got }),
        [t("一只没抓着，自己玩得一身汗。", "Hardly one. You sweated, the kid didn't.")],
        [t("抓了几只，拍完照放了。", "A few, photographed, let go.")],
        [t("满满一盒。孩子说“爸你好厉害”，然后接着玩手机。", "A full box. The kid says \"wow\", then back to the phone.")]]);
    }
  });

  /* ---------------- 软路由: hold A to flash; when the family asks why the internet is down, let go and answer (B) ---------------- */
  var ASK = [["老婆：网怎么断了？", "Wife: Is the internet down?"], ["孩子：爸，网课卡了！", "Kid: Dad, my class froze!"], ["妈：电视怎么不动了", "Mum: The TV stopped"], ["老婆：你又在弄那个盒子？", "Wife: The box again?"]];
  ML.round("router", {
    time: 24, floor: INK,
    tip: function () {
      return [t("给软路由刷固件。按住 A 刷，进度满了算一台。", "Flashing the soft router. Hold A; a full bar is one flash."),
        t("家里人问网，松开 A，按 B 回一句“马上好”。A 开始", "When family ask about the net, let go and press B: \"In a minute\". A to start")];
    },
    start: function (R) { R.p = 0; R.done = 0; R.ask = null; R.at = 2.5 + ML.rnd.next() * 2; R.calm = 0; R.angry = 0; R.brick = 0; },
    hud: function (R) { return t("刷好 {n} 台", "{n} flashed", { n: R.done }); },
    update: function (R, dt) {
      var hold = game.btn("a") || (ML.worldTap(true) && game.pointer.y > 50);
      R.brick = Math.max(0, R.brick - dt);
      if (!R.ask) { R.at -= dt; if (R.at <= 0) { R.ask = { q: one(ASK), left: 1.8 }; sfx("err"); } }
      if (R.ask) {
        R.want = hold ? "let" : "b";
        R.ask.left -= dt;
        var said = game.pressed("b") || (ML.worldTap() && game.pointer.y <= 50);
        if (said && !hold) { R.calm += 1; sfx("ok"); ML.pop(t("马上好", "In a minute"), 80, 44); R.ask = null; R.at = 3 + ML.rnd.next() * 3; return; }
        if (R.ask.left <= 0) { R.angry += 1; R.ask = null; R.at = 3 + ML.rnd.next() * 3; R.p = 0; R.brick = 1.2; sfx("lose"); ML.pop(t("电源被拔了。重来。", "Someone pulled the plug. Again."), 80, 70); return; }
        if (hold) { R.p = Math.max(0, R.p - dt * 0.2); return; }   /* flashing while they wait: it slows, and they get crosser */
        return;
      }
      R.want = R.brick > 0 ? null : "hold";
      if (hold && R.brick <= 0) {
        R.p += dt * 0.34;
        if (R.p >= 1) { R.p = 0; R.done += 1; sfx("win"); ML.pop(one([t("刷好了，跑分满了", "Flashed. Benchmarks maxed."), t("又快了 2 毫秒", "2 ms faster")]), 80, 70); }
      }
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.dither(0, HUD, 160, 40, INK, 1);
      /* the little box, its lights, the cable to the laptop */
      g.rect(22, 76, 64, 24, INK); g.rect(24, 78, 60, 20, MID);
      for (var i = 0; i < 4; i++) g.rect(30 + i * 8, 84, 4, 4, R.p > 0 && Math.floor(R.p * 40 + i) % 2 ? PAPER : DARK);
      g.rect(70, 84, 8, 6, INK);
      g.line(78, 88, 104, 100, INK);
      g.rect(100, 88, 46, 28, INK); g.rect(102, 90, 42, 22, R.brick > 0 ? DARK : PAPER); g.rect(96, 116, 54, 4, INK);
      g.text(R.brick > 0 ? "×" : Math.floor(R.p * 100) + "%", 123, 94, { align: "center", color: INK });
      g.rect(20, 124, 120, 6, INK); g.rect(21, 125, Math.round(118 * R.p), 4, PAPER);
      g.text(t("A 按住刷机", "Hold A"), 80, 131, { align: "center", color: MID });
      if (R.ask) {
        g.window(6, HUD + 4, 148, 34);
        g.text(L(R.ask.q), 80, HUD + 6, { align: "center", color: INK });
        g.text(t("B 回：马上好", "B: in a minute"), 80, HUD + 20, { align: "center", color: DARK });
        g.rect(30, HUD + 34, Math.round(100 * R.ask.left / 1.8), 2, INK);
      }
    },
    end: function (R) {
      var n = R.done * 2 + R.calm - R.angry;
      return out("router", R, Math.max(0, n), [6, 10, 14], [t("刷好 {d} 台，回了 {c} 次“马上好”", "{d} flashed, \"in a minute\" {c} times", { d: R.done, c: R.calm }),
        [t("网断了一下午，家里人都知道是你。", "The net was down all afternoon. Everyone knew why.")],
        [t("刷好了。网速快了，家里人没感觉。", "Flashed. Faster, and nobody noticed.")],
        [t("刷好了，家里没人发现网断过。这是最高境界。", "Flashed, and nobody noticed it was ever down. Mastery.")]]);
    }
  });

  /* ---------------- 9.9 包邮耳机: the cable is in knots; each knot comes out with its arrows in order ---------------- */
  ML.round("earbuds", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("9.9 包邮的耳机到了，线已经缠成一团。", "The 9.9-yuan earbuds are here, already in a tangle."),
        t("照着箭头按，一个结一个结解开。按错了结会更紧。A 开始", "Press the arrows in order, knot by knot. A wrong one pulls it tighter. A to start")];
    },
    start: function (R) { R.knot = 0; R.N = 4; R.seq = []; R.at = 0; R.slip = 0; R.shake = 0; R.k = 0; R.mk = function () { var n = 3 + R.knot; R.seq = []; for (var i = 0; i < n; i++) R.seq.push(ARROWS[Math.floor(ML.rnd.next() * 4)]); R.at = 0; }; R.mk(); },
    hud: function (R) { return t("解开 {n} 个结", "{n} knots out", { n: R.knot }); },
    update: function (R, dt) {
      R.shake = Math.max(0, R.shake - dt); R.k += dt;
      if (R.knot >= R.N) { R.over = true; return; }
      R.want = R.seq[R.at];
      var d = dirHit(80, 60);
      if (!d) return;
      if (d === R.seq[R.at]) { R.at += 1; sfx("tick"); if (R.at >= R.seq.length) { R.knot += 1; sfx("ok"); ML.pop(t("解开一个", "One knot out"), 80, 54); if (R.knot < R.N) R.mk(); } }
      else { R.slip += 1; R.at = 0; R.shake = 0.3; sfx("err"); ML.pop(t("更紧了", "Tighter"), 80, 54); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 120, DARK, 1);
      var sx = R.shake > 0 ? Math.round(Math.sin(R.k * 60) * 2) : 0;
      /* the cable: a tangle that loosens knot by knot */
      var left = R.N - R.knot;
      for (var i = 0; i < 40; i++) {
        var a = i * 0.7, rr = 6 + left * 5 + (i % 5);
        g.pixel(Math.round(80 + sx + Math.cos(a) * rr * (1 + (i % 3) * 0.1)), Math.round(64 + Math.sin(a * 1.3) * rr * 0.7), INK);
        g.pixel(Math.round(81 + sx + Math.cos(a + 0.2) * rr), Math.round(64 + Math.sin(a * 1.3 + 0.2) * rr * 0.7), DARK);
      }
      for (i = 0; i < left; i++) g.circle(70 + sx + i * 7, 60 + (i % 2) * 6, 3, INK, true);
      g.line(54, 46, 36, 28, INK); g.circle(34, 26, 4, PAPER, true); g.circle(34, 26, 4, INK, false);
      g.line(106, 46, 124, 28, INK); g.circle(126, 26, 4, PAPER, true); g.circle(126, 26, 4, INK, false);
      g.line(80, 82, 80, 96, INK); g.rect(77, 96, 7, 4, INK);
      /* the arrows to press */
      var n = R.seq.length, x0 = 80 - n * 8;
      g.rect(x0 - 4, 106, n * 16 + 8, 18, INK);
      for (i = 0; i < n; i++) { g.rect(x0 + i * 16 + 1, 108, 14, 14, i < R.at ? MID : PAPER); arrow(g, x0 + i * 16 + 8, 115, R.seq[i], i < R.at ? DARK : INK); }
      g.text(t("第 {k}/{n} 个结", "Knot {k} of {n}", { k: Math.min(R.N, R.knot + 1), n: R.N }), 80, 128, { align: "center", color: PAPER });
    },
    end: function (R) {
      var n = R.knot * 3 - R.slip;
      return out("earbuds", R, Math.max(0, n), [4, 8, 11], [t("解开 {n} 个结", "{n} knots out", { n: R.knot }),
        [t("还是一团。干脆又下单了一副，9.9 包邮。", "Still a ball. You ordered another pair. 9.9, free shipping.")],
        [t("解开了。戴上一听，左耳没声。", "Untangled. Put them in: the left one is silent.")],
        [t("解得干干净净。两边都响！这钱花得值。", "Clean. Both sides work! Money well spent.")]]);
    }
  });

  /* ---------------- 充电头: the phone needs one plug; the drawer's plugs go by on a belt; A takes the one in the frame ---------------- */
  var PLUG = [["C 口", "USB-C"], ["老安卓口", "Micro USB"], ["圆口", "Barrel"], ["扁口", "Flat"]];
  function plugNext(R) { R.need = Math.floor(ML.rnd.next() * 4); }
  function drawPlug(g, k, x, y, tone) {
    g.rect(x - 6, y - 8, 12, 12, tone); g.frame(x - 6, y - 8, 12, 12, INK);
    g.rect(x - 1, y + 4, 2, 6, INK);
    if (k === 0) { g.rect(x - 3, y - 13, 6, 5, INK); g.rect(x - 2, y - 12, 4, 2, MID); }
    else if (k === 1) { g.rect(x - 3, y - 12, 6, 4, INK); g.rect(x - 2, y - 13, 4, 1, INK); }
    else if (k === 2) g.circle(x, y - 11, 3, INK, true);
    else g.rect(x - 4, y - 11, 8, 3, INK);
  }
  ML.round("charger", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("手机要没电了。抽屉里一大堆充电头。", "The phone is dying. The drawer is full of chargers."),
        t("要哪种看手机。对的那个经过框里时按 A。A 开始", "The phone shows which. A when the right one is in the frame. A to start")];
    },
    start: function (R) { R.belt = []; R.off = 0; R.got = 0; R.bad = 0; R.drawer = 23; plugNext(R); for (var i = 0; i < 8; i++) R.belt.push(Math.floor(ML.rnd.next() * 4)); },
    hud: function (R) { return t("配对 {n} 个", "{n} matched", { n: R.got }); },
    update: function (R, dt) {
      R.off += dt * (26 + R.got * 3);
      if (R.off >= 24) { R.off -= 24; R.belt.shift(); R.belt.push(ML.rnd.next() < 0.35 ? R.need : Math.floor(ML.rnd.next() * 4)); }
      var inFrame = -1;
      for (var i = 0; i < R.belt.length; i++) if (Math.abs(160 - (i * 24 - R.off) - 12 - 80) < 8) inFrame = i;
      R.want = inFrame >= 0 && R.belt[inFrame] === R.need ? "a" : null;
      if (!ML.hit()) return;
      if (inFrame >= 0 && R.belt[inFrame] === R.need) { R.got += 1; sfx("ok"); ML.pop(t("充上了", "Charging"), 80, 52); R.belt[inFrame] = -1; plugNext(R); }
      else { R.bad += 1; sfx("err"); ML.pop(inFrame >= 0 && R.belt[inFrame] >= 0 ? t("插不进去", "Doesn't fit") : t("空的", "Nothing there"), 80, 52); }
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the phone and the plug it wants */
      g.rect(62, HUD + 4, 36, 54, INK); g.rect(65, HUD + 8, 30, 42, PAPER);
      g.rect(66, HUD + 10, 8, 4, INK); g.rect(67, HUD + 11, 2, 2, PAPER);
      drawPlug(g, R.need, 80, HUD + 34, MID);
      g.text(L(PLUG[R.need]), 80, HUD + 58, { align: "center", color: INK });
      /* the belt */
      g.rect(0, 96, 160, 30, DARK); g.rect(0, 126, 160, 2, INK);
      for (var i = 0; i < R.belt.length; i++) {
        var x = Math.round(160 - (i * 24 - R.off) - 12);
        if (R.belt[i] >= 0 && x > -10 && x < 170) drawPlug(g, R.belt[i], x, 114, PAPER);
      }
      g.frame(70, 96, 20, 30, PAPER); g.frame(69, 95, 22, 32, INK);
      g.text(t("抽屉里还有 {n} 个", "{n} still in the drawer", { n: R.drawer }), 80, 130, { align: "center", color: DARK });
    },
    end: function (R) {
      var n = R.got * 2 - R.bad;
      return out("charger", R, Math.max(0, n), [6, 11, 16], [t("配上 {n} 个", "{n} matched", { n: R.got }),
        [t("找了半天，用了老婆的。", "In the end you used your wife's.")],
        [t("充上了。抽屉里还有 23 个充电头，一个都舍不得扔。", "Charging. 23 chargers in the drawer, not one thrown out.")],
        [t("一插就对。抽屉里 23 个充电头，你知道每个是哪来的。", "Right first time. 23 in the drawer, and you know where each came from.")]]);
    }
  });

  /* ---------------- 抚摸旧手机: a slow stroke across the old phone, held and let go at the far side; it lights after five ---------------- */
  var SMS = [["妈：天冷，多穿点。", "Mum: It's cold, wrap up."], ["老同学：周末出来喝一杯？", "Old classmate: A drink this weekend?"],
    ["你：到家了。", "You: Home now."], ["话费余额不足，请及时充值。", "Your balance is low. Please top up."], ["她：我也是。", "Her: Me too."]];
  ML.round("oldphone", {
    time: 0, floor: INK,
    tip: function () {
      return [t("抽屉里翻出旧手机。慢慢摸一遍。", "The old phone from the drawer. Stroke it, slowly."),
        t("按住 A，手划过去，到另一头就松开。慢慢来。A 开始", "Hold A to stroke across; let go at the far end. Slowly. A to start")];
    },
    start: function (R) { R.x = 0; R.held = false; R.good = 0; R.slip = 0; R.N = 5; R.lit = 0; R.msg = one(SMS); R.tries = 0; },
    hud: function (R) { return t("旧手机 · {n}/5", "Old phone · {n}/5", { n: R.good }); },
    update: function (R, dt) {
      if (R.lit > 0) { R.lit += dt; R.want = null; if (R.lit > 3 && ML.hit()) R.over = true; if (R.lit > 6) R.over = true; return; }
      var hold = ML.holding();
      if (hold) { R.held = true; R.x += dt * 0.55; if (R.x > 1.15) { R.held = false; R.x = 0; R.slip += 1; R.tries += 1; sfx("miss"); ML.pop(t("滑出去了", "Slid off"), 80, 60); return; } }
      else if (R.held) {
        R.held = false; R.tries += 1;
        if (R.x >= 0.85) { R.good += 1; sfx("tick"); ML.pop(one([t("温的", "Warm"), t("嗯", "Mm")]), 80, 60); if (R.good >= R.N) { R.lit = 0.01; sfx("win"); } }
        else { R.slip += 1; sfx("miss"); ML.pop(t("还没到头", "Not to the end"), 80, 60); }
        R.x = 0;
      }
      R.want = R.x >= 0.92 ? "let" : "hold";
      if (R.tries >= 12 && !R.lit) R.over = true;
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(20, 110, 120, 34, INK);
      /* the old flip phone, open on the table */
      g.rect(56, HUD + 6, 48, 44, INK); g.rect(60, HUD + 10, 40, 32, R.lit ? PAPER : DARK);
      if (R.lit) { var w = g.wrap(L(R.msg), 36); for (var i = 0; i < w.length && i < 2; i++) g.text(w[i], 80, HUD + 14 + i * 13, { align: "center", color: INK }); }
      else for (i = 0; i < R.good; i++) g.rect(64 + i * 7, HUD + 36, 5, 3, MID);
      g.rect(56, HUD + 50, 48, 2, MID);
      g.rect(56, HUD + 52, 48, 44, INK); g.rect(58, HUD + 54, 44, 40, MID);
      for (var r = 0; r < 4; r++) for (var c = 0; c < 3; c++) g.rect(63 + c * 13, HUD + 58 + r * 9, 9, 6, PAPER);
      /* the hand, a thumb's width, moving across */
      var hx = Math.round(40 + Math.min(1.15, R.x) * 80);
      if (!R.lit) { g.rect(hx - 6, 62, 12, 20, R.held ? PAPER : MID); g.frame(hx - 6, 62, 12, 20, INK); g.rect(hx - 4, 58, 8, 5, R.held ? PAPER : MID); g.frame(hx - 4, 58, 8, 5, INK); }
      g.rect(40, 122, 80, 3, DARK); g.rect(108, 120, 12, 7, MID); g.rect(40 + Math.round(Math.min(1, R.x) * 80) - 1, 119, 3, 9, PAPER);
    },
    end: function (R) {
      return out("oldphone", R, R.good, [2, 4, 5], [R.lit ? L(R.msg) : t("摸了 {n} 下", "{n} strokes", { n: R.good }),
        [t("没亮。放回抽屉了。", "It didn't light. Back in the drawer.")],
        [t("屏幕闪了一下，又暗了。", "The screen flickered, then went dark.")],
        [t("亮了。一条旧短信。你看了很久，没有回。", "It lit: an old text. You looked a long while. No reply.")]]);
    }
  });
})();
