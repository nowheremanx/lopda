/* 中年修炼手册 / MidLife: the title (sdk/lo-title.js), the help pages and the start. The cover is drawn at
   start-up with lo-game's own drawing calls and read back as tone indices: a river at dusk, a man on a stool from
   behind, a thermos beside him; the float bobs through lo-title's paint hook. MIT License. */
(function () {
  var titleCanvas = null, titleMenu = null, titleActs = [], busy = false, COVER = null, FLOAT = { x: 112, y: 88 };

  function drawCover(g) {
    g.clear(PAPER);
    /* the low sun and its bands of evening */
    for (var b = 0; b < 5; b++) g.dither(0, 40 + b * 6, 160, 6, MID, b < 2 ? 1 : 2);
    g.circle(52, 58, 10, MID, true); g.circle(52, 58, 8, PAPER, true);
    /* the far bank */
    for (var x = 0; x < 160; x++) {
      var h = 6 + Math.round(4 * Math.sin(x * 0.07) + 2 * Math.sin(x * 0.31 + 2));
      g.rect(x, 70 - h, 1, h, DARK);
    }
    /* the water, the sun's path on it */
    g.rect(0, 70, 160, 50, MID);
    for (var w = 0; w < 10; w++) for (var wx = (w * 17) % 30 - 30; wx < 160; wx += 30) g.rect(wx, 74 + w * 5, 12, 1, DARK);
    for (var s = 0; s < 8; s++) g.rect(46 - s % 3, 74 + s * 5, 12 + (s % 2) * 4, 1, PAPER);
    /* the near bank */
    g.rect(0, 118, 160, 26, DARK);
    g.dither(0, 121, 160, 23, INK, 2);
    for (var gx = 1; gx < 160; gx += 4) g.rect(gx, 116 + (gx % 3), 1, 3, DARK);
    /* the stool, the man from behind, the rod, the thermos */
    g.rect(22, 126, 26, 3, INK); g.rect(24, 129, 2, 12, INK); g.rect(44, 129, 2, 12, INK);
    ML.stand(g, ML.me("full", 1, 0, "calm"), 35, 142);
    g.line(44, 104, 104, 54, INK); g.line(45, 104, 104, 54, INK);
    g.line(104, 54, FLOAT.x, FLOAT.y - 4, DARK);
    g.rect(52, 128, 7, 14, MID); g.frame(52, 128, 7, 14, INK); g.rect(52, 127, 7, 3, INK);
  }
  function buildCover() {
    var g = game.g;
    if (!g) return null;
    drawCover(g);
    var px = new Uint8Array(160 * 144);
    for (var y = 0; y < 144; y++) for (var x = 0; x < 160; x++) { var v = g.get(x, y); px[y * 160 + x] = 3 - (v == null ? 0 : v); }
    g.clear(INK);
    var base = new Uint8Array(px);
    var art = { w: 160, h: 144, px: px, fps: 6 };
    /* the float: a dot of ink on the water that bobs, and now and then dips */
    art.paint = function (p, tm) {
      p.set(base);
      var dip = (tm % 7) > 6.4 ? 2 : Math.round(Math.sin(tm * 2));
      for (var yy = -3; yy < 2; yy++) {
        var y2 = FLOAT.y + yy + dip;
        if (y2 >= FLOAT.y + 1) continue;
        p[y2 * 160 + FLOAT.x] = yy < -1 ? 3 : 0;
      }
    };
    return art;
  }

  function spec() {
    var S = ML.S, items = [], acts = [];
    var go = { label: S && S.plays > 0 ? t("接着修炼", "Carry on") : t("开始修炼", "Begin") };
    if (S && S.plays > 0) go.status = t("第 {d} 天 · {t}", "Day {d} · {t}", { d: S.day, t: t(ML.TIERS[S.tier][0], ML.TIERS[S.tier][1]) });
    items.push(go); acts.push("go");
    items.push({ label: t("修炼册", "My book") }); acts.push("book");
    items.push({ label: t("怎么玩", "How to play") }); acts.push("help");
    var note = ML.saveMsg || t("你现在停在哪一级", "Which tier are you stuck on?");
    return { items: items, acts: acts, note: note };
  }
  function mount() {
    if (titleMenu || typeof LoTitle === "undefined") return;
    if (!COVER) COVER = buildCover();
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    document.body.appendChild(titleCanvas);
    var e = spec(); titleActs = e.acts;
    titleMenu = LoTitle.mount(titleCanvas, {
      layout: "full", theme: "dark", base: "plate", menu: "drum",
      art: COVER, focus: 100,
      title: { text: t("中年修炼手册", "MIDLIFE"), sub: t("钓鱼 喝茶 泡脚，一级一级来", "fishing, tea, foot soaks: one tier at a time"), y: 14 },
      items: e.items, index: 0, note: e.note, hint: t("选 · A 确定", "A picks"),
      onMove: function () { sfx("move"); },
      onPick: function (i) { sfx("tap"); pick(i); }
    });
  }
  function unmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  function show(on) {
    if (!titleCanvas) return;
    titleCanvas.style.display = on ? "block" : "none";
    titleCanvas.style.pointerEvents = on ? "auto" : "none";
  }
  function refresh() { if (titleMenu) { var e = spec(); titleActs = e.acts; titleMenu.set({ items: e.items, note: e.note }); } }
  async function pick(i) {
    if (busy || !ML.S) return;
    var act = titleActs[i];
    if (act === "go") { game.go(ML.S.slot >= 3 ? "night" : ML.S.morning !== ML.S.day ? "morning" : "home"); return; }
    if (act === "book") { game.go("book", { from: "title" }); return; }
    if (act === "help") {
      busy = true; show(false);
      await ML.help();
      busy = false; show(true); if (titleMenu && titleMenu.redraw) titleMenu.redraw();
    }
  }
  ML.help = function () {
    return game.say([
      t("人到中年，一天有三个空档：上午、下午、晚上。", "In midlife a day has three free slots: morning, afternoon, evening."),
      t("每个空档挑一个爱好玩一局，得到心得。心得够了就升星，三星为止。", "Each slot is one round of a hobby, which pays experience. Enough of it earns a star, up to three."),
      t("早上翻黄历：今天宜什么，那个爱好的心得翻倍。", "Each morning the almanac names a hobby: today it pays double."),
      t("一级里每个爱好都有一星，就能突破到下一级。入门、进阶、熟练、高手、神级。", "A star on every hobby of a tier moves you up: Novice, Adept, Seasoned, Expert, Sage."),
      t("有时候空档会被别的事占掉：加班、家长会、逛家居店。", "Sometimes a slot goes to something else: overtime, a school meeting, a furniture shop."),
      t("手机在茶几上：家庭群，回个“收到”就行；红包一秒内要抢。", "The phone on the side table is the family group: a reply will do; grab red envelopes within a second."),
      t("爱好练满三星，藏品架上就多一件东西。", "A hobby at three stars puts one thing on the shelf."),
      t("在家里按 START 打开菜单，SELECT 翻到以前的级别。", "At home START opens the menu; SELECT turns to a tier you have passed."),
      t("这是草稿版：入门级六个爱好都能玩了。", "This is a draft: all six Novice hobbies are playable.")
    ]);
  };

  game.scene("title", { name: "title",
    enter: function () {
      ML.leave(null); ML.bands = null; ML.floor = DARK; busy = false;
      game.ambience(null);
      unmount(); mount(); refresh();
    },
    update: function () {
      if (busy || !titleMenu) return;
      var keys = ["up", "down", "a", "start"];
      for (var i = 0; i < keys.length; i++) if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
    },
    draw: function (g) { g.clear(INK); },
    exit: function () { unmount(); }
  });

  game.start("title");
  ML.load().then(function () { refresh(); });
})();
