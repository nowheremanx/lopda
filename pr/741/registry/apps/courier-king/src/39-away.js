/* 单王: riding elsewhere (去别处骑), the screens. From the cover to a lit board by the road, which shows one
   place at a time as it is ridden there, or a map of China where a new one is to be picked. Pressed, that map fills the screen: a tap on a
   city says its name, a second one asks for it by its id (PAD.streets.pick({place})), and the handheld only wants a yes on a small card of
   its own. One key under the map asks for the player's own streets; the other opens the handheld's whole page, with the cities abroad and
   a line for coordinates, which a handheld before 1.22.27 always shows. Back comes a street plan that is made into a map while one
   watches. The ride itself is the game's own (40-game.js); its result stays with the place. What is kept lies under a key of its own, "away": the story's save is read here
   (how far one is, the testers' short run) and never written. The rules of it are in 12-away.js. */
var TRIP = (function () {
  "use strict";
  var WIDE = [4, 191, 152, 26], GOES = [56, 191, 102, 26], NEW = [2, 191, 50, 26], ELSE = [4, 191, 74, 26], AGAIN = [82, 191, 74, 26];
  /* the board: its lit part, and where a finger turns it to the next one */
  var B = { x: 14, y: 40, w: 132, h: 85 }, BOARD = [12, 22, 136, 134], LEFT = [0, 22, 24, 134], RIGHT = [136, 22, 24, 134];
  /* China and what lies round it, from 90 to 128 degrees east and 46 down to 16 north, a dot for 0.8 by 0.66 of a degree, a row in hex, plotted by hand.
     Land and islands, and in RIVERS the two long ones and Qinghai Lake; no border is drawn and no land is named */
  var LAND = ["ffffffffffff", "ffffffffffff", "ffffffffffff", "ffffffffffff", "ffffffffffff", "ffffffffffff", "ffffffffffff", "ffffffffffff", "fffffffffcff", "fffffffff9ff", "ffffffffe18e", "ffffffffe00f", "fffffffff00f", "ffffffffff87", "ffffffffff03", "fffffffffc03", "fffffffff807", "fffffffff802", "fffffffffc00", "fffffffffc04", "fffffffffe00", "ffffffffff00", "ffffffffff00", "fffffffffe00", "ffffffffff00", "ffffffffff00", "ffffffffff00", "fffffffffe00", "fffffffffc00", "fffffffffc01", "fffffffff840", "fffffffff800", "fffffffff100", "ffffffffe300", "ffffffffc200", "ffffffff8200", "3ffffff80000", "1ffffee00000", "1ffffc404000", "0ffff8000000", "0ffff0c00000", "07fff1c00000", "07fff0000300", "07fff8000300", "07fffc180300", "03fffe000700"];
  var RIVERS = ["000000000000", "000000000000", "000000000000", "000000000000", "000000000000", "000000000000", "000000000000", "000000000000", "000007c00000", "000008200000", "000008400000", "000008400000", "000008400000", "000810403000", "00042040c000", "0007c0410000", "018800420000", "0074007c0000", "700e00000000", "0e0000000000", "018000000000", "004000001c00", "002000001300", "002001e26000", "001006158000", "001018080000", "001020000000", "001040000000", "000980000000", "000e00000000"];
  /* the cities of the handheld's list, so that their letters are in this game's own font: 北京国贸 北京前门 上海外滩 ... */
  var CITIES = "北京国贸前门上海外滩陆家嘴广州珠江新城深圳华强北成都春熙路重庆解放碑西安钟楼杭州湖滨南京新街口香港中环中国台北西门町东京涩谷纽约曼哈顿中城巴黎西岱岛伦敦威斯敏斯特我这里贴的坐标Îé";
  /* where each place of the handheld's list stands on the screen, and where it really is: neighbours are pulled apart until a thumb can tell
     them, a thin line leading home. Places of the list that are not here (Tokyo, Paris) are on the handheld's own page, behind MORE */
  var SPOTS = { qianmen: [98, 47, 107, 51], guomao: [117, 51, 107, 51], xian: [79, 75, 79, 76], xinjiekou: [109, 83, 116, 86], bund: [135, 82, 126, 90], lujiazui: [146, 95, 126, 90], hubin: [128, 104, 121, 94], taipei: [135, 121, 126, 118], jiefangbei: [73, 104, 70, 98], chunxi: [58, 92, 61, 93], zhujiang: [97, 117, 95, 127], huaqiang: [110, 133, 98, 130], central: [95, 143, 99, 131] };
  var MAP = [4, 20, 152, 140], NAME = [4, 160, 152, 27], HERE = [4, 191, 74, 26], MORE = [82, 191, 74, 26], REACH = 15;
  var PINS = [[{ zh: "你家门口", en: "Your own street" }]].concat([["bund", "上海外滩", "The Bund, Shanghai"], ["qianmen", "北京前门", "Qianmen, Beijing"], ["chunxi", "成都春熙路", "Chunxi Rd, Chengdu"], ["central", "香港中环", "Central, Hong Kong"], ["xian", "西安钟楼", "Bell Tower, Xi'an"], ["hubin", "杭州湖滨", "Hubin, Hangzhou"], ["zhujiang", "广州珠江新城", "Zhujiang, Guangzhou"], ["jiefangbei", "重庆解放碑", "Jiefangbei, Chongqing"]].map(function (p) { var s = SPOTS[p[0]]; return [{ zh: p[1], en: p[2] }, (s[2] - 8) / 3, (s[3] - 22) / 3]; }));
  var SAY = {
    title: { zh: "去别处骑", en: "Ride elsewhere" }, pick: { zh: "选一个地方", en: "Pick a place" }, far: { zh: "看远一点，再选一次", en: "Wider: pick again" }, other: { zh: "换个地方", en: "Elsewhere" },
    here: { zh: "我这里", en: "Where I am" }, abroad: { zh: "国外、坐标", en: "More places" }, page: { zh: "国外的城市，或者贴坐标", en: "Abroad, or coordinates" }, tap: { zh: "点一座城市", en: "Tap a city" }, twice: { zh: "再点一下，去取街道图", en: "Tap again to go there" }, press: { zh: "按 A 去取街道图", en: "Press A to go there" }, free: { zh: "不进账，也不过日子", en: "No pay, no days spent" }, wait: { zh: "掌机在问你", en: "Your handheld asks" },
    go: { zh: "骑这里", en: "Ride here" }, fresh: { zh: "新地方", en: "New" },
    intro: [{ zh: "在真的街道上送单", en: "Deliver on real streets" }, { zh: "不进账，也不过日子", en: "No pay, no days spent" }],
    from: { zh: "街道 OpenStreetMap", en: "Map: OpenStreetMap" }, credit: { zh: "街道 OpenStreetMap 贡献者", en: "OpenStreetMap contributors" },
    asking: [{ zh: "掌机在问你去哪里", en: "Your handheld asks" }, { zh: "选好了就回来", en: "where. Pick it there" }],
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
  /* `card`: which place the board shows, the newest first; behind the last of them comes the map. `spot`: the place named on the map, "" before the first tap */
  var U = { list: [], at: null, spot: "", held: "", lit: false, home: "list", want: null, since: 0, mode: "list", card: 0, slide: 0, from: null, job: null, plan: null, raw: null, begun: 0, wide: false, newer: false, turn: 0, pics: {}, ride: null };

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

  /* ---- the board ---- */
  /* from the cover, from the start line and from a result */
  function open() { stop(); titleDown(); first = false; touch = null; U.at = null; fresh(); S.phase = "away"; S.press = -1; U.mode = "list"; U.card = 0; U.slide = 0; U.ride = null; U.spot = ""; if (!U.list.length && places()) world(); }
  /* one step back: from the making and from what went wrong to the board, from the board to the cover */
  function back() { if (U.mode === "ask") return; game.sfx("tap"); if (U.mode === "make") open(); else if (U.mode === "few") { U.mode = "list"; if (U.home === "map") world(); } else if (U.mode === "map" && U.list.length) U.mode = "list"; else cover(); }
  function leave() { stop(); U.at = null; U.mode = "list"; }
  /* the place on the board, or undefined for the map */
  function shown() { return U.mode === "list" ? U.list[U.card] : undefined; }
  function turn(d) { var n = U.list.length + 1; if (n < 2) return; U.from = shown() || null; U.card = (U.card + d + n) % n; U.slide = d; U.ride = null; game.sfx("move"); }
  function ride(p) { U.list = CK.AWAY.add(U.list, p).list; U.at = p; U.mode = "list"; fresh(); S.phase = "ready"; touch = null; }
  /* the places the handheld knows by name and this map has a dot for; null on one that shows its own page every time */
  function places() { var l = can() && PAD.streets.places; l = Array.isArray(l) ? l.filter(function (p) { return p && SPOTS.hasOwnProperty(p.id); }) : []; return l.length ? l : null; }
  function named(id) { var l = places() || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].name; return ""; }
  function world() { U.mode = "map"; U.held = ""; U.since = game.time; S.press = -1; }
  /* a new place: from the map, or, after too few streets, the same one again and wider */
  function pick() { if (U.wide) ask(U.want); else if (places()) world(); else ask(null); }
  function ask(id) {
    var turn = ++U.turn, wide = U.wide, o = { reach: wide ? CK.AWAY.FAR : 1600 }, home = U.mode === "map" || U.mode === "few" && U.home === "map" ? "map" : "list"; if (id) o.place = id;
    U.home = home; U.want = id; U.mode = "ask"; S.press = -1;
    PAD.streets.pick(o).then(function (plan) {
      if (turn !== U.turn) return; U.wide = false;
      if (!plan) { U.mode = home; return; }
      make(plan);
    }, function (e) { if (turn !== U.turn) return; U.wide = false; U.mode = home; game.sfx("err"); toast(say(e && SAY[e.code] ? e.code : "offline")); });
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
    if (!best) { U.wide = !(U.plan.reach >= CK.AWAY.FAR); var raw = U.raw; U.plain = name; stop(); U.raw = raw; U.mode = "few"; S.press = -1; game.sfx("err"); return; }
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
    var p = game.pointer, place = shown(), many = U.mode === "list" && U.list.length > 0, hit = -1, go = -1;
    if (U.mode === "make") { if (game.pressed("b")) { back(); return; } work(); return; }
    if (U.mode === "map") { choose(); return; }
    if (U.slide) U.slide = Math.abs(U.slide) < 0.02 ? 0 : U.slide * 0.72;
    if (place) wander(place);
    if (U.mode === "ask") return;
    /* 0 the key, or the board itself; 1 a new place; 2 and 3 turn the board, as a finger drawn across it does */
    if (place ? within(GOES) : within(WIDE)) hit = 0; else if (place && within(NEW)) hit = 1; else if (many && within(LEFT)) hit = 2; else if (many && within(RIGHT)) hit = 3; else if (within(BOARD)) hit = 0;
    if (p.pressed) { S.press = hit; U.down = p.stageX; }
    var far = p.stageX - U.down;
    if (p.released && S.press >= 0) { if (many && S.touched && Math.abs(far) > 24) go = far < 0 ? 3 : 2; else if (hit === S.press) go = hit; S.press = -1; }
    if (p.pressed) S.touched = within(BOARD) || hit > 1;
    if (game.pressed("b")) { back(); return; }
    if (many && game.pressed("left")) go = 2; if (many && game.pressed("right")) go = 3;
    if (game.pressed("a") || game.pressed("start")) go = 0;
    if (go < 0) return;
    if (go > 1) { turn(go === 3 ? 1 : -1); return; }
    game.sfx("ok"); if (go || !place) pick(); else ride(place);
  }
  /* ---- the map one picks from: a first tap says a city's name, a second goes there. The two keys under it go at once ---- */
  function middle(b) { return [b[0] + b[2] / 2, b[1] + b[3] / 2]; }
  function at(id) { return id === "here" ? middle(HERE) : id === "more" ? middle(MORE) : SPOTS[id]; }
  function go(id) { game.sfx("ok"); U.spot = id; ask(id === "more" ? null : id); }
  /* the name of the city one is on, on a tag beside its pin: above it, or wherever it hides the fewest others */
  function tag() {
    var s = SPOTS[U.spot], g = game.g, text, w, best = null, least = 99; if (!s) return null;
    text = called(g, 108, { name: named(U.spot).split(",")[0] }); w = Math.ceil(g.measure(text)) + 9;
    [[s[0] - w / 2, s[1] - 31], [s[0] - w / 2, s[1] + 6], [s[0] - w - 8, s[1] - 12], [s[0] + 8, s[1] - 12]].forEach(function (c, i) {
      var b = [Math.round(LoGame.clamp(c[0], 8, 152 - w)), Math.round(LoGame.clamp(c[1], 23, 142)), w, 16], over = i / 10;
      if (s[0] + 6 > b[0] && s[0] - 6 < b[0] + w && s[1] + 2 > b[1] && s[1] - 15 < b[1] + 16) over += 9;          // its own pin
      places().forEach(function (p) { var q = SPOTS[p.id]; if (p.id !== U.spot && q[0] > b[0] - 5 && q[0] < b[0] + w + 5 && q[1] > b[1] - 5 && q[1] < b[1] + 21) over++; });
      if (over < least) { least = over; best = b; }
    });
    best.push(text); return best;
  }
  /* the city under a finger, "" for none: its dot, or for the one that is named its tag too */
  function under() {
    var x = game.pointer.stageX - game.stage.x, y = game.pointer.stageY - game.stage.y, best = "", far = REACH * REACH, t = tag();
    if (within(MAP)) places().forEach(function (p) { var s = SPOTS[p.id], d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y); if (d < far) { far = d; best = p.id; } });
    return t && within(t) && far > 49 ? U.spot : best;
  }
  /* with keys: the nearest one that way, sideways counting for more; the first press only names the first city */
  function step(dx, dy) {
    if (!U.spot) { U.spot = places()[0].id; game.sfx("move"); return; }
    var a = at(U.spot), best = null, cost = 1e9;
    places().map(function (p) { return p.id; }).concat("here", "more").forEach(function (id) { var b = at(id), x = b[0] - a[0], y = b[1] - a[1], on = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx), c = on + off * 2; if (id !== U.spot && on > 0 && off <= on * 2.5 && c < cost) { cost = c; best = id; } });
    if (best) { U.spot = best; game.sfx("move"); } else game.sfx("tick");
  }
  function choose() {
    var p = game.pointer, hit = within(HERE) ? 1 : within(MORE) ? 2 : SPOTS[U.spot] && within(NAME) ? 0 : -1, id;
    /* `lit`: it was named already when the finger came down. A finger that slides on names the next one, and lets go of nothing */
    if (p.pressed) { S.press = hit; id = under(); U.held = id; U.lit = !!id && id === U.spot; if (id && !U.lit) { U.spot = id; game.sfx("move"); } }
    else if (U.held && p.down) { id = under(); if (id && id !== U.spot) { U.spot = id; U.lit = false; game.sfx("move"); } }
    if (p.released) {
      var yes = U.held ? U.lit && under() === U.spot : S.press >= 0 && hit === S.press, key = U.held ? 0 : S.press; U.held = ""; S.press = -1;
      if (yes) { go(key === 1 ? "here" : key === 2 ? "more" : U.spot); return; }
    }
    if (game.pressed("b")) { back(); return; }
    if (game.pressed("left")) step(-1, 0); if (game.pressed("right")) step(1, 0); if (game.pressed("up")) step(0, -1); if (game.pressed("down")) step(0, 1);
    if (game.pressed("a") || game.pressed("start")) { if (U.spot) go(U.spot); else step(0, 0); }
  }
  /* somebody rides about on the board, wherever the roads go, and the picture goes along */
  function wander(place) {
    var M = place.map, r = U.ride, n, a, b, l;
    if (!r || r.id !== place.id) { n = M.nodes[M.roads[0].a]; r = U.ride = { id: place.id, at: M.roads[0].a, to: M.roads[0].b, d: 0, x: n[0], y: n[1], dir: "right", cx: null }; }
    a = M.nodes[r.at]; b = M.nodes[r.to]; l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1; r.d += 0.55;
    if (r.d >= l) {
      var ways = M.roads.filter(function (e) { return (e.a === r.to || e.b === r.to) && !e.walk && e.a + e.b - r.to !== r.at; }).map(function (e) { return e.a + e.b - r.to; }), was = r.at;
      r.at = r.to; r.to = ways.length ? ways[Math.floor(Math.random() * ways.length)] : was; r.d = 0; a = b; b = M.nodes[r.to];
      l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1;
    }
    var hx = (b[0] - a[0]) / l, hy = (b[1] - a[1]) / l; r.x = a[0] + hx * r.d; r.y = a[1] + hy * r.d; r.dir = Math.abs(hx) > 0.5 ? hx > 0 ? "right" : "left" : hy > 0 ? "down" : "up";
    var cx = LoGame.clamp(r.x - B.w / 2, 0, M.w - B.w), cy = LoGame.clamp(r.y - B.h / 2, 0, M.h - B.h); if (r.cx === null) { r.cx = cx; r.cy = cy; } r.cx += (cx - r.cx) * 0.06; r.cy += (cy - r.cy) * 0.06;
  }

  /* ---- the ride and what is left of it ---- */
  function date() { var d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function run() { return CK.AWAY.run(U.at, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, date: date(), secs: SAVE.test && SAVE.test.secs }); }
  /* a place's picture and the names on it, painted once */
  function pic(p) { return U.pics[p.id] || (U.pics[p.id] = { street: STREETS.away(p.map), signs: plates(p.map) }); }
  function street() { return pic(U.at).street; }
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
  function edged(g, b, on, text) { g.rect(b[0], b[1], b[2], b[3], on ? INK : PAPER); g.frame(b[0], b[1], b[2], b[3], INK); g.text(text, b[0] + b[2] / 2, b[1] + 6, { align: "center", color: on ? PAPER : INK }); }
  function head(g, text) { g.rect(0, 0, W, TOP, S.toast ? PAPER : INK); g.text(S.toast ? S.toast.text : text, 80, 2, { align: "center", color: S.toast ? INK : PAPER }); }
  /* a road at night, and a lit board beside it: what it shows, its name above, two lines below */
  function draw(g) {
    var i, x, h, place = shown(), n = U.list.length + 1, t = game.time, off = Math.round(U.slide * B.w);
    if (U.mode === "make") { making(g); return; }
    if (U.mode === "map" || U.mode === "ask" && U.home === "map") { atlas(g); return; }
    g.rect(0, 0, W, H, DARK);
    for (i = 0; i < 12; i++) { h = 26 + (i * i * 7 + i * 11) % 38; x = i * 14 - 3; g.rect(x, 164 - h, 13, h, INK); for (var y = 164 - h + 4; y < 158; y += 6) for (var k = 0; k < 3; k++) if ((i * 5 + y * 3 + k * 7 + Math.floor(t / 4 + i)) % 5 === 0) g.rect(x + 2 + k * 4, y, 2, 2, MID); }
    head(g, say("title")); if (!S.toast && U.mode === "list" && n > 1) g.text(U.card + 1 + "/" + n, 155, 2, { align: "right", color: MID });
    /* the road goes by, and you wait at the board */
    g.rect(0, 164, W, 24, MID); g.rect(0, 164, W, 1, INK); for (i = 0; i < 6; i++) g.rect(i * 32 + 6, 176, 14, 1, DARK); g.rect(0, 188, W, H - 188, INK);
    g.rect(32, 156, 5, 11, INK); g.rect(123, 156, 5, 11, INK); g.rect(29, 166, 11, 2, INK); g.rect(120, 166, 11, 2, INK);
    g.sprite(ART.side, 73, 184 - ART.side.h - (Math.floor(t * 8) % 2));
    /* the board, a rim of light round it */
    g.rect(BOARD[0] - 2, BOARD[1] - 2, BOARD[2] + 4, BOARD[3] + 4, MID); g.rect(BOARD[0] - 1, BOARD[1] - 1, BOARD[2] + 2, BOARD[3] + 2, INK);
    g.rect(B.x, B.y + B.h + 1, B.w, 29, PAPER);
    var pin = PINS[Math.floor(t / 1.8) % PINS.length], name = place ? called(g, 128, place) : U.mode === "few" && U.plain ? called(g, 128, { name: U.plain }) : T(pin[0]);
    g.text(name, 80, BOARD[1] + 2, { align: "center", color: PAPER });
    g.clip(B.x, B.y, B.w, B.h); show(g, place, off, pin); if (off) show(g, U.from, off - (off > 0 ? B.w : -B.w), pin); g.clip();
    if (place) {
      var best = place.best ? say("best", place.best.done) : say("never"), kind = say(SAY.kind[CK.AWAY.kind(place, date())]);
      if (g.measure(best + kind + say("today")) < 108) kind = say("today") + " " + kind;
      g.text(best, 18, 127); g.text(kind, 142, 127, { align: "right" }); g.text(say("from"), 80, 141, { align: "center", color: DARK });
    } else (U.mode === "ask" ? SAY.asking : U.mode === "few" ? SAY.few : SAY.intro).forEach(function (l, i) { g.text(T(l), 80, 127 + i * 14, { align: "center", color: i ? DARK : INK }); });
    if (U.mode === "list" && n > 1) [[5, -1, 2], [155, 1, 3]].forEach(function (a) { var q = Math.floor(t * 2) % 2; g.circle(a[0], 82, 9, INK, true); for (i = -5; i <= 5; i++) g.rect(a[0] + a[1] * (3 - Math.abs(i) + q), 82 + i, 2, 1, S.press === a[2] ? MID : PAPER); });
    if (U.mode === "ask") return;
    if (place) { lit(g, GOES, S.press === 0, say("go")); edged(g, NEW, S.press === 1, say("fresh")); } else lit(g, WIDE, S.press === 0, say(U.mode === "few" ? U.wide ? "far" : "other" : "pick"));
  }
  /* what is on the board, `off` pixels from its place: a street with somebody riding on it, or the map with a pin */
  function show(g, place, off, pin) {
    var x0 = B.x + off, i, j, r = U.ride;
    if (place) {
      var c = pic(place), at = r && r.id === place.id ? r : null, cx = at ? Math.round(at.cx) : 14, cy = at ? Math.round(at.cy) : 47;
      g.origin(x0 - cx, B.y - cy); g.sprite(c.street, 0, 0); c.signs.forEach(function (p) { plate(g, p); }); if (at) body(g, Math.round(at.x), Math.round(at.y), at.dir, ""); g.origin(0, 0); return;
    }
    g.rect(x0, B.y, B.w, B.h, INK);
    if (U.mode === "few" && U.raw) { g.rect(x0, B.y, B.w, B.h, MID); g.sprite(U.raw, x0 - 6, B.y - 30); return; }
    land(g, x0 + 18, B.y - 3, 2);
    PINS.forEach(function (p, k) { if (k) g.rect(x0 + 18 + Math.round(p[1] * 2), B.y - 3 + Math.round(p[2] * 2), 2, 2, MID); });
    if (pin === PINS[0]) { g.sprite(ART.home, x0 + 60, B.y + 36 + Math.floor(game.time * 3) % 2); g.circle(x0 + 66, B.y + 43, 14 + Math.floor(game.time * 3) % 3 * 5, MID); return; }        /* nobody knows where that is */
    i = x0 + 18 + Math.round(pin[1] * 2); j = B.y - 3 + Math.round(pin[2] * 2); var fall = game.time % 1.8, y = j - Math.round(Math.max(0, 0.25 - fall) * 60);
    if (fall > 0.25) g.circle(i, j + 1, Math.min(12, (fall - 0.25) * 14), fall > 0.9 ? DARK : MID);
    g.circle(i, y - 7, 4, PAPER, true); g.rect(i - 1, y - 4, 3, 3, PAPER); g.rect(i, y - 1, 1, 2, PAPER); g.rect(i - 1, y - 8, 3, 3, INK);
  }
  /* the map's dots, [column, row, tone], read once: the shore lighter than the land, the rivers left dark */
  var DOTS = null;
  function dot(rows, i, j) { return j < 0 || j >= LAND.length || i < 0 || i > 47 || !!(parseInt((rows[j] || "000000000000").charAt(i >> 2), 16) >> 3 - (i & 3) & 1); }
  function read() {
    DOTS = []; for (var j = 0; j < LAND.length; j++) for (var i = 0; i < 48; i++) if (dot(LAND, i, j) && !dot(RIVERS, i, j)) DOTS.push([i, j, dot(LAND, i - 1, j) && dot(LAND, i + 1, j) && dot(LAND, i, j - 1) && dot(LAND, i, j + 1) ? DARK : MID]);
  }
  /* the map with its first dot at x, y and a dot every `k` pixels */
  function land(g, x, y, k) { if (!DOTS) read(); DOTS.forEach(function (d) { g.rect(x + d[0] * k, y + d[1] * k, k - 1, k - 1, d[2]); }); }
  /* the board from close by: the map, a pin and a name on the city one is on, what is known of it, and the two keys */
  function atlas(g) {
    var t = game.time, k = Math.min(1, (t - U.since) / 0.18), h = Math.round(168 * k), s = U.spot, p = SPOTS[s], l = tag(), had = null, i, best;
    g.rect(0, 0, W, H, INK); head(g, say(U.mode === "ask" ? "wait" : "pick"));
    g.clip(0, 104 - (h >> 1), W, h); g.rect(2, 20, 156, 168, MID); g.rect(3, 21, 154, 166, INK); land(g, 8, 22, 3);
    places().forEach(function (q) { var a = SPOTS[q.id]; if (Math.abs(a[0] - a[2]) + Math.abs(a[1] - a[3]) > 5) { g.line(a[0], a[1], a[2], a[3], INK); g.line(a[0], a[1], a[2], a[3], q.id === s ? PAPER : MID); g.rect(a[2], a[3], 2, 2, MID); } });
    places().forEach(function (q) { var a = SPOTS[q.id]; if (q.id !== s) { g.rect(a[0] - 3, a[1] - 3, 7, 7, INK); g.rect(a[0] - 2, a[1] - 2, 5, 5, PAPER); } });
    if (p) {
      i = Math.floor(t * 12) % 14; if (i < 11) g.circle(p[0], p[1], 2 + i, i < 7 ? PAPER : MID);
      g.circle(p[0], p[1] - 9, 5, INK, true); g.circle(p[0], p[1] - 9, 4, PAPER, true); g.rect(p[0] - 1, p[1] - 6, 3, 4, PAPER); g.rect(p[0], p[1] - 2, 1, 3, PAPER); g.rect(p[0] - 1, p[1] - 10, 3, 3, INK);
      g.rect(l[0] - 1, l[1] - 1, l[2] + 2, l[3] + 2, INK); g.rect(l[0], l[1], l[2], l[3], PAPER); g.text(l[4], l[0] + 5, l[1] + 2);
    }
    var name = p ? named(s) : say(s === "here" ? PINS[0][0] : s === "more" ? "page" : "tap");
    g.rect(NAME[0], NAME[1], NAME[2], NAME[3], S.press === 0 ? MID : PAPER); U.list.forEach(function (q) { if (p && q.name === name && q.best && !had) had = q; });
    if (had) { best = say("best", had.best.done); g.text(called(g, 142 - g.measure(best), { name: name }), 8, 160); g.text(best, 152, 160, { align: "right", color: DARK }); } else g.text(called(g, 148, { name: name }), 80, 160, { align: "center" });
    g.text(say(!s ? "free" : p && !keyed ? "twice" : "press"), 80, 173, { align: "center", color: DARK });
    g.clip();
    edged(g, HERE, S.press === 1 || s === "here", say("here")); edged(g, MORE, S.press === 2 || s === "more", say("abroad"));
  }
  /* the key that leads on, lit like the sign on the cover */
  function lit(g, b, on, text) {
    var sweep = game.time % 3 * 90 - 40, x, y; g.rect(b[0], b[1], b[2], b[3], MID); g.rect(b[0], b[1] + (on ? 2 : 0), b[2], b[3] - 3, PAPER);
    if (!on) for (y = 0; y < b[3] - 3; y++) for (x = Math.max(0, Math.floor(sweep - y)); x < sweep - y + 6; x++) if (x < b[2] && (x + y) % 2) g.rect(b[0] + x, b[1] + y, 1, 1, MID);
    g.text(text, b[0] + b[2] / 2, b[1] + (on ? 7 : 5), { align: "center" });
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

  return { get at() { return U.at; }, set at(p) { U.at = p; }, U: U, leave: leave, can: can, word: say, lines: function (k) { return SAY[k].map(function (l) { return T(l); }); }, pins: function () { return PINS.map(function (p) { return T(p[0]); }); }, cities: CITIES, spots: SPOTS, land: LAND, tag: tag, places: places, load: load, open: open, back: back, update: update, draw: draw, run: run, street: street, done: done, result: result, called: called, card: card, account: account };
})();
