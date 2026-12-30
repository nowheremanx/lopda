/* 单王: riding elsewhere (去别处骑), the screens. From the cover to a list of places, from there to the handheld's own place page
   (PAD.streets.pick), and back with a street plan that is made into a map while one watches. The ride itself is the game's own
   (40-game.js); its result stays with the place. What is kept lies under a key of its own, "away": the story's save is read here
   (how far one is, the testers' short run) and never written. The rules of it are in 12-away.js. */
var TRIP = (function () {
  "use strict";
  var PER = 4, NEW = [4, 191, 152, 26], ELSE = [4, 191, 74, 26], AGAIN = [82, 191, 74, 26], BACKW = [2, 133, 50, 26], NEXT = [108, 133, 50, 26];
  /* the cities of the handheld's list, so that their letters are in this game's own font: 北京国贸 北京前门 上海外滩 ... */
  var CITIES = "北京国贸前门上海外滩陆家嘴广州珠江新城深圳华强北成都春熙路重庆解放碑西安钟楼杭州湖滨南京新街口香港中环东京涩谷纽约曼哈顿中城巴黎西岱岛伦敦威斯敏斯特我这里贴的坐标";
  var SAY = {
    title: { zh: "去别处骑", en: "Ride elsewhere" }, pick: { zh: "选一个地方", en: "Pick a place" }, far: { zh: "看远一点，再选一次", en: "Wider: pick again" }, other: { zh: "换个地方", en: "Elsewhere" },
    intro: [{ zh: "在真的街道上送单：", en: "Deliver on real streets:" }, { zh: "你家门口，或世界任何地方", en: "yours, or any in the world" }, { zh: "每个地方记自己的最好一局", en: "Each place keeps its best" }, { zh: "不进账，也不过日子", en: "No money, no days go by" }],
    credit: { zh: "街道 OpenStreetMap 贡献者", en: "OpenStreetMap contributors" },
    asking: [{ zh: "掌机在问你去哪里", en: "Your handheld asks where" }, { zh: "选好了就回来", en: "Pick there, then come back" }],
    making: { zh: "把真街道变成能骑的路", en: "Making the streets ridable" }, secs: { zh: "{n} 秒", en: "{n} s" }, made: { zh: "地图做好了，用了 {n} 秒", en: "Map made in {n} s" },
    few: [{ zh: "这里的路太少", en: "Too few streets here" }, { zh: "拼不成一张能骑的图", en: "for a map one can ride" }],
    offline: { zh: "连不上地图那边", en: "Can't reach the map host" }, empty: { zh: "那一带几乎没有路", en: "Hardly any streets there" }, busy: { zh: "取得太快了，等一会儿", en: "Too many maps. Wait a bit" }, gone: { zh: "存满 12 个，去掉了 {n}", en: "12 kept. Gone: {n}" },
    today: { zh: "今天", en: "Today" }, kind: { rain: { zh: "暴雨", en: "rain" }, jam: { zh: "晚高峰", en: "jams" }, sale: { zh: "大促", en: "a sale" }, nags: { zh: "催命鬼多", en: "hurry" }, long: { zh: "加长公交", en: "long bus" }, fast: { zh: "公交快线", en: "fast bus" }, pair: { zh: "公交成对", en: "bus pairs" } },
    best: { zh: "最好 {n} 单", en: "Best: {n}" }, never: { zh: "头一回来", en: "First time" }, short: { zh: "{n} 单", en: "{n}" },
    win: { zh: "这一趟，单王是你", en: "You are king of this one" }, lose: { zh: "这一趟，单王是{n}", en: "King of this one: {n}" }, tie: { zh: "平手，不分单王", en: "A tie. No king" },
    done: { zh: "送到", en: "Delivered" }, orders: { zh: "{n} 单", en: "{n}" }, earn: { zh: "挣了", en: "Earned" }, more: { zh: "比第二名多", en: "Ahead by" }, less: { zh: "比第一名少", en: "Behind by" }, chain: { zh: "最长连送", en: "Longest run" }, crash: { zh: "撞车", en: "Crashes" },
    apart: { zh: "这一趟不进账", en: "None of it goes home" }, record: { zh: "这里的新纪录！", en: "A new best here!" }, was: { zh: "这里最好：{n} 单，{m}", en: "Best here: {n}, {m}" },
    hot: { zh: "下一趟，他们骑得更快", en: "Next time they ride faster" }, cool: { zh: "下一趟，他们骑得慢一点", en: "Next time they ease off" }
  };
  function say(k, n, m) { var v = typeof k === "string" ? SAY[k] : k; return T(v).replace("{n}", n).replace("{m}", m); }
  var U = { list: [], at: null, mode: "list", sel: 0, page: 0, job: null, plan: null, raw: null, begun: 0, wide: false, newer: false, turn: 0, pic: null };

  function can() { return typeof PAD !== "undefined" && !!PAD && !!PAD.streets && typeof PAD.streets.pick === "function"; }
  function keep() { if (U.newer) return; try { game.save("away", { v: 1, places: U.list }); } catch (e) { /* a full or closed store costs the record, not the ride */ } }
  function load() {
    if (!can()) return;
    Promise.resolve(game.load("away")).then(function (d) {
      if (d && d.v > 1) { U.newer = true; return; }                  // from a later version of the game: never written over
      var had = U.list; U.list = CK.AWAY.read(d); had.slice().reverse().forEach(function (p) { U.list = CK.AWAY.add(U.list, p).list; });
    }).catch(function () { /* unreadable: an empty list */ });
  }
  function toast(text, t) { S.toast = { text: text, t: t || 2.6 }; }
  function stop() { U.turn++; U.job = U.plan = U.raw = null; }

  /* ---- the list ---- */
  /* from the cover, from the start line and from a result */
  function open() { stop(); titleDown(); first = false; touch = null; U.at = null; fresh(); S.phase = "away"; S.press = -1; U.mode = "list"; U.page = 0; U.sel = U.list.length ? 0 : PER; }
  function back() { if (U.mode === "make") { game.sfx("tap"); open(); return; } if (U.mode === "few") { U.mode = "list"; return; } if (U.mode === "ask") return; stop(); U.at = null; first = true; fresh(); }
  function pages() { return Math.max(1, Math.ceil(U.list.length / PER)); }
  function row(i) { return [4, 20 + i * 28, 152, 27]; }
  function shown() { return U.list.slice(U.page * PER, U.page * PER + PER); }
  function ride(p) { U.list = CK.AWAY.add(U.list, p).list; U.at = p; U.mode = "list"; fresh(); S.phase = "ready"; touch = null; }
  function pick() {
    var turn = ++U.turn, wide = U.wide; U.mode = "ask"; S.press = -1;
    PAD.streets.pick({ reach: wide ? CK.AWAY.FAR : 1600 }).then(function (plan) {
      if (turn !== U.turn) return; U.wide = false;
      if (!plan) { U.mode = "list"; return; }
      make(plan);
    }, function (e) { if (turn !== U.turn) return; U.wide = false; U.mode = "list"; game.sfx("err"); toast(say(e && SAY[e.code] ? e.code : "offline")); });
  }
  /* ---- the making ---- */
  function make(plan) {
    U.plan = plan; U.mode = "make"; U.begun = Date.now(); U.raw = sketch(plan);
    try { U.job = CK.AWAY.job(plan); } catch (e) { U.job = null; U.mode = "few"; }
  }
  /* a step takes up to a tenth of a second on a slow phone; between them the screen is drawn */
  function work() {
    var t = Date.now(), over = false;
    try { do over = U.job.step(); while (!over && Date.now() - t < 14); } catch (e) { U.job.best = null; over = true; }
    if (!over) return;
    var best = U.job.best, name = U.plan.name, took = Math.max(1, Math.round((Date.now() - U.begun) / 1000));
    if (!best) { U.wide = !(U.plan.reach >= CK.AWAY.FAR); stop(); U.mode = "few"; S.press = -1; game.sfx("err"); return; }
    stop();
    /* whoever has hardly ridden yet starts among slower ones */
    var got = CK.AWAY.add(U.list, CK.AWAY.place(name, best.map, SAVE.day < 4 ? -3 : 0)); U.list = got.list; keep();
    game.sfx("win"); ride(got.at); toast(say("made", took), 5); if (got.gone) S.later = [say("gone", called(null, 90, got.gone))];
  }
  /* all the streets there are, small, as they came: what the map is made from */
  function sketch(plan) {
    var w = 144, h = 144, px = new Uint8Array(w * h).fill(MID), reach = plan.reach || 1600, k = w / 2 / reach;
    function dot(x, y, t) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] > t) px[y * w + x] = t; }
    function line(p, t) { for (var i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], n = Math.min(400, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * k) || 1); for (var j = 0; j <= n; j++) dot(w / 2 + (a[0] + (b[0] - a[0]) * j / n) * k, h / 2 + (a[1] + (b[1] - a[1]) * j / n) * k, t); } }
    plan.streets.forEach(function (s) { line(s.points, /^(motorway|trunk|primary|secondary)$/.test(s.kind) ? INK : DARK); });
    return { w: w, h: h, px: px };
  }

  function update() {
    var p = game.pointer, i, hit = -1, go = -1, rows = shown().length;
    if (U.mode === "make") { if (game.pressed("b")) { back(); return; } work(); return; }
    if (U.mode === "ask") return;
    if (p.pressed) S.press = -1;
    /* 0-3 the rows, 4 the key, 5 and 6 the pages */
    if (within(NEW)) hit = PER; else if (U.mode === "list") { for (i = 0; i < rows; i++) if (within(row(i))) hit = i; if (pages() > 1) { if (within(BACKW)) hit = 5; if (within(NEXT)) hit = 6; } }
    if (p.pressed) S.press = hit;
    if (p.released && S.press >= 0) { if (hit === S.press) go = hit; S.press = -1; }
    if (game.pressed("b")) { game.sfx("tap"); back(); return; }
    if (U.mode === "list") {
      if (game.pressed("left")) go = 5; if (game.pressed("right")) go = 6;
      if (game.pressed("up")) { U.sel = U.sel === PER ? Math.max(0, rows - 1) : Math.max(0, U.sel - 1); if (!rows) U.sel = PER; game.sfx("move"); }
      if (game.pressed("down")) { U.sel = U.sel >= rows - 1 ? PER : U.sel + 1; game.sfx("move"); }
    } else U.sel = PER;
    if (game.pressed("a") || game.pressed("start")) go = U.sel;
    if (go < 0) return;
    if (go > PER) { i = LoGame.clamp(U.page + (go === 6 ? 1 : -1), 0, pages() - 1); if (i !== U.page) { U.page = i; U.sel = 0; game.sfx("move"); } return; }
    game.sfx("ok"); if (go === PER) pick(); else ride(shown()[go]);
  }

  /* ---- the ride and what is left of it ---- */
  function date() { var d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function run() { return CK.AWAY.run(U.at, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, date: date(), secs: SAVE.test && SAVE.test.secs }); }
  function street() { if (!U.pic || U.pic.id !== U.at.id) U.pic = { id: U.at.id, street: STREETS.away(U.at.map) }; return U.pic.street; }
  function done() {
    S.won = S.run.won(); S.end = CK.AWAY.done(U.at, S.run); S.lines = 0; S.pick = 0; S.press = -1; S.table = table(); keep();
    BAND.cue((S.won ? SND.won : SND.lost)[BAND.song === SND.last ? 1 : 0], 1, true);
  }
  function yuan(n) { return WORDS.cash + Math.abs(n); }
  function table() {
    var R = S.run, e = S.end.now, a = [[say("done"), say("orders", e.done)], [say("earn"), yuan(R.me.earn)]];
    if (e.lead) a.push([say(e.lead > 0 ? "more" : "less"), yuan(e.lead)]);
    a.push([say("chain"), R.me.best]); if (R.me.crashes) a.push([say("crash"), R.me.crashes]);
    return a;
  }
  function result() {
    var p = game.pointer, all = S.table.length + 1, n = Math.min(all, Math.max(0, Math.floor((S.endT - 0.7) / 0.14)));
    if (n > S.lines) { S.lines = n; game.sfx(n === all ? S.end.better && S.end.was ? "win" : "coin" : "tick"); }
    touch = null; if (S.endT < 0.9) return;
    if (p.pressed) S.press = within(ELSE) ? 1 : within(AGAIN) ? 0 : -1;
    if (game.pressed("left") || game.pressed("right")) { S.pick = 1 - S.pick; game.sfx("move"); }
    var go = p.released && S.press >= 0 && within(S.press ? ELSE : AGAIN) ? S.press : game.pressed("a") || game.pressed("start") ? S.pick : game.pressed("b") ? 1 : -1; if (p.released) S.press = -1;
    if (go < 0) return; game.sfx("tap"); if (go) open(); else ride(U.at);
  }

  /* ---- the pictures ---- */
  /* a place's name, as much of it as fits: without the city after a comma, if it has to be */
  function called(g, room, p) {
    var n = (p || U.at).name, out = n; g = g || game.g; if (g.measure(n) > room) out = n.split(",")[0];
    while (out.length > 1 && g.measure(out) > room) out = out.slice(0, -1); return out;
  }
  /* the letters of the street signs, eight dots high, on a row of the list */
  function small(g, text, x, y, L) {
    var latin = text.charCodeAt(0) >= 0xE000;
    for (var c = 0; c < text.length; c++) { var h = L[text[c]]; if (h) for (var j = 0; j < 8; j++) { var r = parseInt(h.substr(j * 2, 2), 16); for (var i = 0; i < 8; i++) if (r >> 7 - i & 1) g.rect(x + i, y + j, 1, 1, DARK); } x += latin ? 4 : 9; }
    return x;
  }
  function edged(g, b, on, text) { g.rect(b[0], b[1], b[2], b[3], on ? INK : PAPER); g.frame(b[0], b[1], b[2], b[3], INK); g.text(text, b[0] + b[2] / 2, b[1] + 6, { align: "center", color: on ? PAPER : INK }); }
  function head(g, text) { g.rect(0, 0, W, TOP, S.toast ? PAPER : INK); g.text(S.toast ? S.toast.text : text, 80, 2, { align: "center", color: S.toast ? INK : PAPER }); }
  function draw(g) {
    var i, list = shown();
    if (U.mode === "make") { making(g); return; }
    g.rect(0, 0, W, H, MID); head(g, say("title"));
    if (U.mode !== "list") {
      (U.mode === "ask" ? SAY.asking : SAY.few).forEach(function (t, i) { g.text(T(t), 80, 78 + i * 18, { align: "center" }); });
      if (U.mode === "few") edged(g, NEW, S.press === PER || keyed, say(U.wide ? "far" : "other")); return;
    }
    if (!list.length) { g.window(4, 30, 152, 94); SAY.intro.forEach(function (t, i) { g.text(T(t), 80, 40 + i * 19, { align: "center", color: i > 1 ? DARK : INK }); }); }
    list.forEach(function (p, i) {
      var b = row(i), x = 9, on = S.press === i || keyed && U.sel === i, best = p.best ? say("best", p.best.done) : say("never");
      g.rect(b[0], b[1], b[2], b[3], PAPER); g.frame(b[0], b[1], b[2], b[3], on ? INK : DARK); if (on) g.frame(b[0] + 1, b[1] + 1, b[2] - 2, b[3] - 2, INK);
      g.text(called(g, 138 - g.measure(best), p), 9, b[1] + 2); g.text(best, 151, b[1] + 2, { align: "right", color: p.best ? INK : DARK });
      (p.map.first || []).forEach(function (t) { var wide = t.length * (t.charCodeAt(0) >= 0xE000 ? 4 : 9); if (x + wide < 154) x = small(g, t, x, b[1] + 16, p.map.letters || {}) + 6; });
    });
    if (pages() > 1) {
      [[BACKW, -1], [NEXT, 1]].forEach(function (k) { var b = k[0], live = U.page + k[1] >= 0 && U.page + k[1] < pages(), y; if (!live) return; g.rect(b[0], b[1], b[2], b[3], PAPER); g.frame(b[0], b[1], b[2], b[3], INK); for (y = -4; y <= 4; y++) g.rect(b[0] + 24 + k[1] * (2 - Math.abs(y)), b[1] + 13 + y, 2, 1, INK); });
      g.text(U.page + 1 + "/" + pages(), 80, 140, { align: "center" });
    }
    g.text(say("credit"), 80, 169, { align: "center", color: DARK });
    edged(g, NEW, S.press === PER || !list.length || keyed && U.sel === PER, say("pick"));
  }
  /* the streets as they came, then the maps they become, one after another, each better than the last */
  function making(g) {
    var j = U.job, k = j ? j.graph : null, i, s = Math.floor((Date.now() - U.begun) / 1000);
    g.rect(0, 0, W, H, MID); head(g, called(g, 150, { name: U.plan.name }));
    if (!k || j.part < 0.06) g.sprite(U.raw, 8, 26);
    else {
      g.origin(0, 14); k.edges.forEach(function (e) { var a = k.nodes[e.a], b = k.nodes[e.b], up = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]), w = e.rank >= 4 ? 2 : 1; for (i = -w; i <= w; i++) g.line(a[0] + (up ? i : 0), a[1] + (up ? 0 : i), b[0] + (up ? i : 0), b[1] + (up ? 0 : i), INK); });
      k.nodes.forEach(function (n) { g.rect(n[0] - 2, n[1] - 2, 5, 5, INK); g.rect(n[0] - 1, n[1] - 1, 3, 3, PAPER); }); g.origin(0, 0);
    }
    g.rect(0, 186, W, H - 186, INK); g.text(say("making"), 6, 189, { color: PAPER }); 
    g.text(say("secs", s), 154, 204, { align: "right", color: MID });
    g.frame(6, 207, 108, 7, MID); g.rect(8, 209, Math.round(104 * (j ? j.part : 0)), 3, PAPER);
  }
  /* on the card before the start: what today brings, the best run here, and whose streets these are */
  function card(g) {
    var p = U.at; g.text(say("today") + " " + say(SAY.kind[S.run.day.kind]), 26, 90); g.text(p.best ? say("best", p.best.done) : say("never"), 26, 104);
    g.rect(0, 125, W, 15, INK); g.text(say("credit"), 80, 126, { align: "center", color: MID });
  }
  function account(g) {
    if (S.endT < 0.5) return;
    var top = S.run.best(), E = S.end, a = S.table, y = 124;
    g.rect(0, 0, W, H, PAPER); g.rect(0, 0, W, TOP, INK); g.text(S.won ? say("win") : E.now.lead ? say("lose", WHO[top.who].name) : say("tie"), 80, 2, { align: "center", color: PAPER });
    podium(g); g.rect(6, 42, 148, 1, INK);
    a.forEach(function (r, i) { if (i < S.lines) { g.text(r[0], 8, 47 + i * 15); g.text(r[1], 152, 47 + i * 15, { align: "right" }); } });
    if (S.lines > a.length) {
      g.rect(4, y, 152, 16, INK); g.text(say("apart"), 80, y + 1, { align: "center", color: PAPER });
      var b = U.at.best; g.text(E.better && E.was ? say("record") : say("was", b.done, (b.lead < 0 ? "-" : "+") + yuan(b.lead)), 80, y + 21, { align: "center" });
      if (E.step) g.text(say(E.step > 0 ? "hot" : "cool"), 80, y + 37, { align: "center", color: DARK });
    }
    edged(g, ELSE, S.press === 1 || keyed && S.pick === 1, say("other")); edged(g, AGAIN, S.press === 0 || !S.pick && S.endT > 1, WORDS.again);
  }

  return { get at() { return U.at; }, set at(p) { U.at = p; }, U: U, can: can, word: say, cities: CITIES, load: load, open: open, back: back, update: update, draw: draw, run: run, street: street, done: done, result: result, called: called, card: card, account: account };
})();
