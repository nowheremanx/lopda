/* 中年修炼手册 / MidLife: home. The almanac page that opens a day, the living room with the hobbies to pick from,
   the card after a slot, the night's summary, and the book of stars and titles. MIT License. */
(function () {
  /* ---------------- the living room ---------------- */
  /* slot 0-2 sets the light through the window; weather 0 sun, 1 cloud, 2 rain */
  ML.drawRoom = function (g, slot, weather, used) {
    var night = slot >= 2;
    g.rect(0, HUD, 160, 70, MID);
    g.dither(0, HUD, 160, 70, DARK, 1);
    g.rect(0, 70, 160, 14, DARK);                    /* the floor */
    g.rect(0, 70, 160, 1, INK);
    for (var fx = 6; fx < 160; fx += 22) g.rect(fx, 71, 1, 13, INK);
    /* the window: what the day looks like */
    var wx = 100, wy = 20, ww = 40, wh = 30;
    g.rect(wx, wy, ww, wh, night ? INK : PAPER);
    if (night) {
      g.circle(wx + 30, wy + 8, 4, PAPER, true); g.circle(wx + 32, wy + 7, 3, INK, true);
      g.pixel(wx + 6, wy + 5, MID); g.pixel(wx + 14, wy + 11, MID); g.pixel(wx + 21, wy + 4, MID);
    } else if (weather === 0) {
      g.circle(wx + (slot ? 28 : 10), wy + 9, 5, MID, true);
    } else {
      g.circle(wx + 12, wy + 10, 6, MID, true); g.circle(wx + 20, wy + 8, 7, MID, true); g.circle(wx + 28, wy + 11, 5, MID, true);
      g.rect(wx + 6, wy + 11, 28, 5, MID);
    }
    if (weather === 2) for (var r = 0; r < 9; r++) {
      var rx = wx + 3 + ((r * 9 + Math.floor(game.time * 40)) % (ww - 4)), ry = wy + 14 + (r * 5 + Math.floor(game.time * 60)) % 14;
      g.rect(rx, ry, 1, 3, night ? DARK : DARK);
    }
    g.frame(wx - 2, wy - 2, ww + 4, wh + 4, INK); g.frame(wx - 1, wy - 1, ww + 2, wh + 2, DARK);
    g.rect(wx + ww / 2 - 1, wy, 2, wh, INK); g.rect(wx, wy + wh / 2 - 1, ww, 2, INK);
    g.rect(wx - 4, wy + wh + 2, ww + 8, 3, INK);       /* the sill */
    /* the tear-off calendar on the wall: today's number */
    g.rect(14, 22, 22, 26, PAPER); g.frame(13, 21, 24, 28, INK); g.rect(14, 22, 22, 5, INK);
    g.text(String(ML.S.day % 100), 25, 30, { align: "center", color: INK });
    /* the slots left today, three pips on the wall */
    for (var i = 0; i < 3; i++) {
      var px = 50 + i * 9, done = i < used;
      g.circle(px, 26, 3, INK, true);
      g.circle(px, 26, 2, done ? DARK : PAPER, true);
    }
    /* the sofa, a side table and the thermos on it */
    g.rect(40, 52, 50, 20, DARK); g.frame(40, 52, 50, 20, INK);
    g.rect(36, 58, 8, 14, DARK); g.frame(36, 58, 8, 14, INK);
    g.rect(86, 58, 8, 14, DARK); g.frame(86, 58, 8, 14, INK);
    g.rect(44, 60, 20, 6, MID); g.rect(66, 60, 20, 6, MID);
    g.rect(8, 60, 20, 3, INK); g.rect(10, 63, 2, 9, INK); g.rect(24, 63, 2, 9, INK);
    g.rect(15, 52, 5, 8, MID); g.frame(15, 52, 5, 8, INK); g.rect(15, 51, 5, 2, INK);
  };
  function drawMe(g, x) { ML.stand(g, ML.me("street", 0, 0, "calm"), x, 82); }

  /* ---------------- big digits for the almanac page: 3 x 5 cells ---------------- */
  var DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
    "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
  function bigNumber(g, n, cx, y, cell, tone) {
    var s = String(n), w = s.length * 4 * cell - cell, x0 = Math.round(cx - w / 2);
    for (var i = 0; i < s.length; i++) {
      var d = DIG[s.charCodeAt(i) - 48];
      for (var k = 0; k < 15; k++) if (d.charAt(k) === "1") g.rect(x0 + i * 4 * cell + (k % 3) * cell, y + Math.floor(k / 3) * cell, cell, cell, tone);
    }
  }

  /* ---------------- the morning: the almanac page ---------------- */
  var mt = 0;
  game.scene("morning", { name: "morning",
    enter: function () {
      ML.bands = null; ML.floor = INK; mt = 0; view = -1;   /* a new day opens on your own tier */
      ML.leave(function () { game.go("title"); });
      game.ambience(null); sfx("page");
    },
    update: function (dt) {
      mt += dt;
      if (mt > 0.3 && (game.ok() || game.pressed("b"))) {
        ML.S.morning = ML.S.day; ML.save(); sfx("tap"); game.go("home");
      }
    },
    draw: function (g) {
      var S = ML.S, lucky = ML.lucky(S.day), drop = Math.round(Math.max(0, 1 - mt * 4) * -30);
      g.clear(INK);
      g.origin(0, drop);
      g.rect(28, 8, 104, 128, PAPER); g.frame(27, 7, 106, 130, DARK);
      g.rect(28, 8, 104, 14, INK);
      g.text(t("黄历", "ALMANAC"), 80, 9, { align: "center", color: PAPER });
      g.circle(40, 15, 2, DARK, true); g.circle(120, 15, 2, DARK, true);
      bigNumber(g, S.day, 80, 28, S.day > 99 ? 4 : 6, INK);
      g.text(t("第 {n} 天", "Day {n}", { n: S.day }), 80, 62, { align: "center", color: DARK });
      g.rect(36, 77, 88, 1, MID);
      g.text(t("宜", "Do"), 40, 81, { color: INK });
      g.text(lucky ? ML.name(ML.hobby(lucky)) : t("发呆", "nothing"), 58, 81, { color: INK });
      g.text(t("忌", "Skip"), 40, 96, { color: DARK });
      g.text(ML.avoid(S.day), 58, 96, { color: DARK, width: 70 });
      g.rect(36, 111, 88, 1, MID);
      var w = ML.WEATHER[ML.weather(S.day)];
      g.text(t("天气 {w}", "Weather: {w}", { w: t(w[0], w[1]) }), 80, 115, { align: "center", color: DARK });
      g.origin(0, 0);
      if (mt > 0.6 && Math.floor(mt * 2) % 2 === 0) g.text(t("A 开始这一天", "A: start the day"), 80, 138 - 12, { align: "center", color: MID });
    }
  });

  /* ---------------- home: the room and the hobbies ----------------
     sel 0-5 a hobby of the tier on view, -1 the phone on the side table. The tier on view starts at yours;
     SELECT (or a tap on the strip's right end) turns to a lower tier you have passed, whose hobbies still play. */
  var sel = 0, busy = false, view = -1;
  ML.view = function () { if (view < 0 || view > ML.S.tier) view = ML.S.tier; return view; };
  function list() { return ML.inTier(ML.view()); }
  function cell(i) { return { x: 1 + (i % 3) * 53, y: 99 + Math.floor(i / 3) * 22, w: 52, h: 21 }; }
  var PHONE = { x: 16, y: 48, w: 16, h: 14 };
  function tierTab() { var k = ML.view(); return "〈" + t(ML.TIERS[k][0], ML.TIERS[k][1]) + "〉"; }
  function turn() {
    if (ML.S.tier < 1) { sfx("err"); return; }
    view = (ML.view() + 1) % (ML.S.tier + 1); sel = 0; sfx("page");
  }
  async function menu() {
    busy = true;
    var i = await game.choose([t("修炼册", "My book"), ML.S.tier >= 2 ? t("书柜", "The bookcase") : t("藏品架", "The shelf"), t("家庭群", "Family group"), t("怎么玩", "How to play"), t("回到标题", "Title screen")],
      { title: t("菜单", "Menu"), cancel: true });
    busy = false;
    if (i === 0) game.go("book", { from: "home", tier: ML.view() });
    else if (i === 1) game.go("shelf", { from: "home" });
    else if (i === 2) game.go("group");
    else if (i === 3) { busy = true; await ML.help(); busy = false; }
    else if (i === 4) game.go("title");
  }
  async function play(i) {
    if (i < 0) { sfx("ok"); game.go("group"); return; }
    var h = list()[i];
    if (!h) return;
    if (!ML.BUILT[h.id]) {
      busy = true; sfx("err");
      await game.say(t("{h}还在做，下一版就有。", "{h} is still being made: next version.", { h: ML.name(h) }));
      busy = false; return;
    }
    sfx("ok");
    game.go(h.scene);
  }
  function inBox(p, c) { return p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h; }
  game.scene("home", { name: "home",
    enter: function () {
      var S = ML.S;
      ML.bands = null; ML.floor = DARK; busy = false;
      if (S.slot >= 3) { game.go("night", null, { fade: false }); return; }
      if (S.morning !== S.day) { view = S.tier; game.go("morning", null, { fade: false }); return; }
      var ev = ML.event(S.day);
      if (ev && ev.slot === S.slot && S.today.length === S.slot) { game.go("event", ev, { fade: false }); return; }
      if (sel >= list().length) sel = 0;
      ML.leave(function () { if (!busy) game.go("title"); });
      game.ambience(null);
    },
    update: function () {
      if (busy) return;
      var n = list().length, d = game.dir();
      if (sel < 0) {
        if (d.y > 0 || d.x) { sel = 0; sfx("move"); }
      } else {
        if (d.x) { sel = (sel + d.x + n) % n; sfx("move"); }
        if (d.y) { var ns = sel + d.y * 3; if (ns >= 0 && ns < n) { sel = ns; sfx("move"); } else if (ns < 0) { sel = -1; sfx("move"); } }
      }
      if (game.pressed("start")) { sfx("tap"); menu(); return; }
      if (game.pressed("select")) { turn(); return; }
      if (game.pressed("a")) { play(sel); return; }
      if (ML.worldTap()) {
        var p = game.pointer;
        for (var i = 0; i < n; i++) if (inBox(p, cell(i))) { if (i === sel) play(i); else { sel = i; sfx("move"); } return; }
        if (inBox(p, PHONE)) { if (sel === -1) play(-1); else { sel = -1; sfx("move"); } return; }
        if (p.y < HUD) { if (p.x >= 100) turn(); else { sfx("tap"); menu(); } }
      }
    },
    draw: function (g) {
      var S = ML.S, hs = list(), h = hs[sel], lucky = ML.lucky(S.day), unread = ML.unread();
      g.clear(DARK);
      ML.drawRoom(g, S.slot, ML.weather(S.day), S.slot);
      drawPhone(g, unread, sel < 0);
      drawMe(g, 112);
      ML.hud(g, t("第{d}天 · {s}", "Day {d} · {s}", { d: S.day, s: ML.slotName(S.slot) }), tierTab());
      /* the line about the picked hobby, or the phone */
      g.rect(0, 84, 160, 14, INK);
      if (sel < 0) {
        g.text(t("家庭群", "Family group"), 4, 85, { color: PAPER });
        g.text(unread ? t("{n} 条未读", "{n} unread", { n: unread > 99 ? "99+" : unread }) : t("没有新消息", "Nothing new"), 157, 85, { color: unread ? PAPER : MID, align: "right" });
      } else if (ML.BUILT[h.id]) {
        g.text(ML.name(h), 4, 85, { color: PAPER });
        ML.drawStars(g, 4 + g.measure(ML.name(h)) + 4, 88, ML.stars(h.id), true);
        var right = h.id === lucky ? t("今日宜 · 翻倍", "Today: x2") : ML.title(h.id);
        if (right) g.text(right, 157, 85, { color: h.id === lucky ? PAPER : MID, align: "right" });
      } else {
        g.text(ML.name(h), 4, 85, { color: MID });
        g.text(t("下一版开放", "Next version"), 157, 85, { color: DARK, align: "right" });
      }
      /* the grid */
      for (var i = 0; i < hs.length; i++) {
        var c = cell(i), on = i === sel, open = !!ML.BUILT[hs[i].id];
        g.rect(c.x, c.y, c.w, c.h, on ? PAPER : MID);
        if (on) { g.frame(c.x, c.y, c.w, c.h, INK); g.frame(c.x + 1, c.y + 1, c.w - 2, c.h - 2, INK); }
        g.sprite(ML.ICON[hs[i].id], c.x + 4, c.y + 3, open ? null : { color: DARK });
        if (open) ML.drawStars(g, c.x + 24, c.y + 8, ML.stars(hs[i].id));
        else g.sprite(ML.ICON.lock, c.x + 28, c.y + 3, { color: DARK });
        if (hs[i].id === lucky && open) { g.rect(c.x + c.w - 6, c.y + 2, 4, 4, INK); g.pixel(c.x + c.w - 5, c.y + 3, PAPER); }
      }
    }
  });
  /* the phone lying on the side table; its screen lights and a dot blinks over it while there is something unread */
  function drawPhone(g, unread, on) {
    g.rect(21, 57, 8, 3, INK); g.rect(22, 57, 6, 1, unread ? PAPER : DARK);
    if (unread && Math.floor(game.time * 2) % 2 === 0) { g.rect(27, 52, 3, 3, INK); g.pixel(28, 53, PAPER); }
    if (on) g.frame(PHONE.x + 1, PHONE.y + 1, PHONE.w - 2, PHONE.h - 2, Math.floor(game.time * 3) % 2 ? PAPER : INK);
  }

  /* ---------------- a slot that went to something else ---------------- */
  var EV = null, et = 0;
  game.scene("event", { name: "event",
    enter: function (a) { EV = a; EV.at = ML.S.slot; et = 0; ML.bands = null; ML.floor = DARK; ML.leave(function () { done(); }); sfx("page"); },
    update: function (dt) { et += dt; if (et > 0.5 && (game.ok() || game.pressed("b"))) { sfx("tap"); done(); } },
    draw: function (g) {
      var S = ML.S, e = ML.EVENTS[EV.id];
      g.clear(DARK);
      /* the slot it took, not S.slot: done() fills it (the evening's makes it 3) a frame or two before the night comes */
      ML.drawRoom(g, EV.at, ML.weather(S.day), EV.at);
      ML.hud(g, t("第{d}天 · {s}", "Day {d} · {s}", { d: S.day, s: ML.slotName(EV.at) }), "");
      ML.tip(g, [t(e.zh, e.en)].concat(e.lines.map(function (l) { return t(l[0], l[1]); })).concat([t("这个空档没了。", "That slot is gone.")]), 26);
      if (et > 0.6 && Math.floor(et * 2) % 2 === 0) g.text(t("A 继续", "A: next"), 80, 128, { align: "center", color: PAPER, shadow: INK });
    }
  });
  function done() {
    var S = ML.S;
    if (S.today.length === S.slot && S.slot < 3) { ML.useSlot(EV.id, 0); ML.save(); }
    game.go(S.slot >= 3 ? "night" : "home");
  }

  /* ---------------- the card after a slot ---------------- */
  var R = null, rt = 0;
  game.scene("result", { name: "result",
    enter: function (a) {
      R = a; rt = 0; ML.bands = null; ML.floor = DARK; game.ambience(null);
      ML.leave(function () { next(); });
      if (a.after > a.before) game.after(0.4, function () { sfx("star"); });
      else sfx("ok");
    },
    update: function (dt) { rt += dt; if (rt > 0.4 && (game.ok() || game.pressed("b"))) { sfx("tap"); next(); } },
    draw: function (g) {
      var S = ML.S;
      g.clear(DARK);
      ML.drawRoom(g, Math.min(2, S.slot - 1), ML.weather(S.day), S.slot);
      drawMe(g, 112);
      ML.hud(g, t("第{d}天", "Day {d}", { d: S.day }), "");
      var rows = [];
      rows.push({ text: t("{h} · 心得 +{x}", "{h} · +{x} XP", { h: ML.name(R.h), x: R.xp }), tone: INK });
      if (R.lucky) rows.push({ text: t("今天宜{h}，翻倍", "Lucky day: doubled", { h: ML.name(R.h) }), tone: DARK });
      R.lines.forEach(function (l) { g.wrap(l, 124).forEach(function (w) { rows.push({ text: w, tone: DARK }); }); });
      if (R.after > R.before) rows.push({ text: t("新称号：{n}", "New title: {n}", { n: ML.title(R.h.id) }), tone: INK, star: true });
      if (R.shelved) rows.push({ text: t("藏品架上多了一件", "One more thing on the shelf"), tone: DARK });
      var h = rows.length * 13 + 22, top = Math.max(HUD + 4, Math.round(60 - h / 2));
      g.window(10, top, 140, h);
      rows.forEach(function (r, i) { g.text(r.text, 80, top + 5 + i * 13, { align: "center", color: r.tone }); });
      ML.drawStars(g, 72, top + h - 12, ML.stars(R.h.id));
      if (rt > 0.6 && Math.floor(rt * 2) % 2 === 0) g.text(t("A 继续", "A: next"), 80, 130, { align: "center", color: PAPER, shadow: INK });
    }
  });
  function next() { game.go(ML.S.slot >= 3 ? "night" : "home"); }

  /* ---------------- the night: what the day came to ---------------- */
  var nt = 0;
  game.scene("night", { name: "night",
    enter: function () { nt = 0; ML.bands = null; ML.floor = INK; ML.leave(function () { game.go("title"); }); game.ambience(null); sfx("sigh"); },
    update: function (dt) {
      nt += dt;
      if (nt > 0.5 && game.ok()) {
        sfx("tap");
        var rise = ML.canRise(), from = ML.S.tier, end = !rise && ML.S.tier === 4 && ML.missing() === 0 && !ML.S.ended;
        if (rise) ML.S.tier += 1;
        ML.nextDay();
        if (rise) game.go("rise", { from: from }); else if (end) game.go("ending"); else game.go("morning");
      }
    },
    draw: function (g) {
      var S = ML.S, total = 0;
      g.clear(INK);
      ML.drawRoom(g, 2, ML.weather(S.day), 3);
      g.dither(0, HUD, 160, 70, INK, 2);
      ML.hud(g, t("第{d}天 · 晚上", "Day {d} · Night", { d: S.day }), "");
      var top = 22;
      g.window(14, top, 132, 96);
      g.text(t("今天就这样了", "That was today"), 80, top + 5, { align: "center", color: INK });
      for (var i = 0; i < 3; i++) {
        var d = S.today[i], y = top + 22 + i * 14;
        g.text(ML.slotName(i), 22, y, { color: DARK });
        if (d) { g.text(ML.doneName(d.h), 66, y, { color: ML.isEvent(d.h) ? DARK : INK }); if (!ML.isEvent(d.h)) g.text("+" + d.x, 138, y, { color: INK, align: "right" }); total += d.x; }
        else g.text("—", 66, y, { color: MID });
      }
      g.text(ML.riseLine(), 18, top + 66, { align: "center", color: DARK, width: 124 });
      if (nt > 0.8 && Math.floor(nt * 2) % 2 === 0) g.text(t("A 睡觉", "A: sleep"), 80, 128, { align: "center", color: PAPER });
    }
  });

  /* ---------------- the book: every hobby, its stars and title; ← → turns to the other tiers you have reached ---------------- */
  var bookFrom = "home", bookTier = 0;
  game.scene("book", { name: "book",
    enter: function (a) {
      bookFrom = (a && a.from) || "home"; bookTier = clamp(a && a.tier != null ? a.tier : ML.S.tier, 0, ML.S.tier);
      ML.bands = null; ML.floor = DARK;
      ML.leave(function () { game.go(bookFrom); });
    },
    update: function () {
      var d = game.dir().x;
      if (!d && ML.worldTap() && game.pointer.y < HUD) d = game.pointer.x < 80 ? -1 : 1;
      if (d && ML.S.tier > 0) { bookTier = (bookTier + d + ML.S.tier + 1) % (ML.S.tier + 1); sfx("page"); return; }
      if (game.pressed("b") || game.ok()) { sfx("tap"); game.go(bookFrom); }
    },
    draw: function (g) {
      var S = ML.S;
      g.clear(PAPER);
      ML.hud(g, t("修炼册", "My book"), S.tier > 0 ? "〈" + t(ML.TIERS[bookTier][0], ML.TIERS[bookTier][1]) + "〉" : t("第{d}天", "Day {d}", { d: S.day }));
      var y = HUD + 3;
      g.text(t("{t} · 已玩 {n} 次", "{t} · {n} rounds played", { t: t(ML.TIERS[bookTier][0], ML.TIERS[bookTier][1]), n: S.plays }), 4, y, { color: DARK });
      y += 13;
      ML.inTier(bookTier).forEach(function (h) {
        var open = !!ML.BUILT[h.id];
        g.sprite(ML.ICON[h.id], 4, y, open ? null : { color: MID });
        /* open: stars, then the title (or the plain name before the first star); shut: the name and when it comes */
        if (open) { ML.drawStars(g, 24, y + 5, ML.stars(h.id)); g.text(ML.title(h.id) || ML.name(h), 46, y + 2, { color: ML.stars(h.id) ? INK : DARK }); }
        else { g.text(ML.name(h), 24, y + 2, { color: MID }); g.text(t("下一版", "next version"), 157, y + 2, { color: MID, align: "right" }); }
        y += 16;
      });
      g.rect(4, y + 1, 152, 1, MID);
      g.text(bookTier === S.tier ? ML.riseLine() : t("这一级已经过了", "A tier behind you"), 4, y + 4, { align: "center", color: DARK, width: 152 });
    }
  });
  /* what stands between you and the next tier, in one line */
  ML.riseLine = function () {
    var S = ML.S, miss = ML.missing();
    if (S.tier >= ML.topTier()) return t("已经到顶了", "Nowhere higher to go");
    if (miss) return t("还差 {n} 个爱好就突破", "{n} hobbies to the next tier", { n: miss });
    if (!ML.canRise()) return t("藏品架上还有 {n} 件，太多了", "{n} things on the shelf: too many", { n: S.shelf.length });
    return t("今晚睡一觉就突破", "Sleep on it: tomorrow you move up");
  };
})();
