/* 单王 / Courier: one thumb, one screen. A swipe turns, a still finger brakes. Everything else happens by riding through it. */
var W = 160, H = 220, TOP = 18, FOOT = 22;
var game = LoGame.create({ width: W, height: H, fill: true, lang: "zh", bands: paintBands });
var T = game.t, INK = 0, DARK = 1, MID = 2, PAPER = 3;
var S = null;                 /* the run and everything that only the screen knows about it */
/* what is kept: the day, the money in the pocket, the bankbook, how far the house is, what these ten days brought so far, whether the
   bike is yours, a year's end not read yet (`last`), whether you have seen the film at the end and whether it is silent, the account of all the days since day `from` (`sum`), how often you were king, the best day, how hot the race is, how many wishes are paid, the last year you read about, and what you bought */
var SAVE = { v: 4, day: 1, cash: 0, book: 0, house: 0, tens: 0, own: false, last: null, sum: { from: 1, orders: 0, km: 0, earned: 0, cut: 0, crashes: 0, doctor: 0 }, wins: 0, best: 0, heat: 0, goal: 0, year: -1, gear: { guard: 0, helmet: 0, motor: 0, box: 0, early: 0, food: 0, mood: 0 }, film: 0, quiet: 0 };
var newer = false;            /* a save from a later version of the game is never written over */
function keep() { if (newer) return; try { game.save("save", SAVE); } catch (e) { /* a full or closed store costs the record, not the ride */ } }

var WORDS = {
  title: T({ zh: "单王", en: "COURIER" }), enter: T({ zh: "进入游戏", en: "Play" }), pitch: T({ zh: "两分钟一局，十年一个人", en: "2-minute rides. A 10-year story." }), read: T({ zh: "知道了", en: "All right" }), does: T({ zh: "路上的变化", en: "What changes" }), go: T({ zh: "滑到底，开骑", en: "Slide to ride" }), keys: T({ zh: "方向键转弯，X / A 刹车", en: "Arrows turn, X / A: brake" }),
  you: T({ zh: "你", en: "YOU" }), day: T({ zh: "第 {n} 天", en: "DAY {n}" }), wave: T({ zh: "一路畅通", en: "OPEN ROAD" }),
  hold: T({ zh: "按住不动是刹车", en: "Hold = brake" }), holdKey: T({ zh: "X / A 是刹车", en: "X / A = brake" }),
  full: T({ zh: "装满了", en: "Full!" }), late: T({ zh: "超时", en: "LATE" }),
  run: T({ zh: "连送", en: "RUN" }), ouch: T({ zh: "哎哟", en: "Ow!" }),
  awe: [T({ zh: "开挂了？", en: "Cheater?!" }), T({ zh: "等等我", en: "Wait up!" })],
  rush: [T({ zh: "平台：限时减 5 分钟", en: "APP: 5 min less per order" }), T({ zh: "平台：限时再减 5 分钟", en: "APP: 5 min less again" })],
  twice: T({ zh: "最后 30 秒，送到就给双倍！", en: "Last 30 s: double pay!" }), dbl: T({ zh: "双倍", en: "x2" }),
  win: T({ zh: "今日单王是你", en: "You are king today" }), king: T({ zh: "第 {n} 次当单王", en: "King {n} times now" }), lose: T({ zh: "今日单王：{n}", en: "King today: {n}" }), tie: T({ zh: "平手，不分单王", en: "A tie. No king today" }),
  ladder: T({ zh: "送满 {n} 单，冲单奖升一档", en: "{n} orders: bonus up!" }), nearly: T({ zh: "再送 {n} 单，冲单奖升一档", en: "{n} more for the bonus" }), wish: T({ zh: "心愿", en: "Wish" }), all: T({ zh: "总账", en: "Total" }), pay: T({ zh: "付 ￥{n}", en: "Pay ${n}" }), back: T({ zh: "接着攒", en: "Keep saving" }), good: T({ zh: "好", en: "Good" }), book: T({ zh: "存折 ￥", en: "Bank $" }), paid: T({ zh: "付了 ￥{n}，还剩 ￥{m}", en: "Paid ${n}. ${m} left" }), wait: T({ zh: "先等房子盖好，{n}/6", en: "House first: {n} of 6" }), 
  ready: T({ zh: "钱够了，点心愿看看", en: "Enough for a wish!" }), more: T({ zh: "单王奖涨到 ￥{n}", en: "King's prize: ${n}" }), love: [T({ zh: "恋人", en: "Love" }), T({ zh: "连送更宽", en: "longer runs" })], cityText: T({ zh: "对手：这次不让你了", en: "Rivals: no mercy now" }),
  unsaved: T({ zh: "今天还没骑完，现在走就白跑了", en: "This day isn't over. Leave now and it won't count" }), home: T({ zh: "回出租房", en: "Go home" }), out: T({ zh: "出门，第 {n} 天", en: "Out to day {n}" }), raise: T({ zh: "房东：单王啊？房租涨 3 块", en: "Landlord: a king? Rent +$3" }), welcome: T({ zh: "点一下就买，早点睡", en: "Tap to buy. Sleep well" }),
  poor: T({ zh: "钱不够", en: "Not enough money" }), top: T({ zh: "已经到顶了", en: "That's all there is" }), max: T({ zh: "满", en: "MAX" }),
  bill: T({ zh: "医药费", en: "Doctor" }), broke: T({ zh: "护栏挡了", en: "Guard gone" }),
  nag: T({ zh: "顾客：15 分钟不到就差评", en: "15 min or it's one star!" }), angry: T({ zh: "顾客：投诉，差评！扣 ￥{n}", en: "One star! They take ${n}" }), point: T({ zh: "顾客：投诉，差评！扣 1 分", en: "One star! A point gone" }),
  cash: T({ zh: "￥", en: "$" }), gold: T({ zh: "平台：金单来了，抢！", en: "APP: GOLD order. Go!" }), off: T({ zh: "平台：太久没送，单没了", en: "APP: too late, it's off" }),
  mine: T({ zh: "金单归我", en: "Gold's mine!" }),
  /* each new day says its one new thing, over the score, while you already ride */
  news: { 2: T({ zh: "骑过去是接，拐开是不接", en: "Ride by = take it" }), 3: T({ zh: "平台：3 个垃圾单换金单", en: "APP: 3 junk = 1 gold" }), 4: T({ zh: "黑气泡是催命鬼，超时倒扣", en: "Black = in a hurry. Fines!" }), hard: T({ zh: "平台：越难送，给得越多", en: "APP: hard doors pay more" }),
    /* a new part of town, on its first day */
    BUND: T({ zh: "四川路桥上没有公交", en: "Third bridge: no bus" }), WUDAOKOU: T({ zh: "校园里只能走路送", en: "Campus: you go in on foot" }), SHIPAI: T({ zh: "村里全是斜巷子", en: "The village: leaning lanes" }), WUJIAO: T({ zh: "五条大路，没有直路", en: "Five roads, none straight" }), JIEFANG: T({ zh: "石阶要走着送", en: "The stairs: on foot" }), ZHUJIANG: T({ zh: "广场和人行桥只能走", en: "Square, footbridge: walk" }),
    XUEYUAN: T({ zh: "大学不让骑进去", en: "No riding on campus" }), HUAQIANG: T({ zh: "华强北路只能走", en: "The market street: walk" }), CHUNXI: T({ zh: "春熙路、太古里只能走", en: "The shop lanes: walk" }), HUBIN: T({ zh: "湖滨路只能走", en: "The lakeside: walk" }), ZHONGLOU: T({ zh: "公交绕着钟楼转", en: "Buses circle the tower" }), WUYI: T({ zh: "坡子街只能走着送", en: "The food streets: walk" }),
    long: T({ zh: "公交换车：加长版", en: "New bus: a long one" }), fast: T({ zh: "公交换车：快线，不等人", en: "New bus: the express" }), pair: T({ zh: "公交：后面还跟着一辆", en: "New bus: they come in twos" }),
    sale: T({ zh: "平台：大促，单多价低", en: "APP: sale! Many, cheap" }), nags: T({ zh: "平台：今天催命鬼多", en: "APP: hurry day" }), rain: T({ zh: "暴雨：单子多，每单加钱", en: "Heavy rain: more, dearer" }), jam: T({ zh: "晚高峰：公交多，单价高", en: "Jam: more buses, more pay" }) },
  /* the shelf at home: a name, what it does, what is said when you buy it */
  shop: {
    guard: [T({ zh: "护栏", en: "Guard" }), T({ zh: "扛一次撞", en: "a free hit" }), T({ zh: "装上了，能扛一下", en: "On. One free hit" })],
    helmet: [T({ zh: "安全帽", en: "Helmet" }), T({ zh: "药费减半", en: "half bills" }), T({ zh: "戴好了，医药费减半", en: "On. Half the doctor" })],
    motor: [T({ zh: "电机", en: "Motor" }), T({ zh: "跑得更快", en: "faster" }), T({ zh: "换好了，快了一点", en: "In. A bit faster" }), T({ zh: "买断了，这车不用再租", en: "It's yours. No more rent" })],
    box: [T({ zh: "后备箱", en: "Box" }), T({ zh: "{a} > {b} 单", en: "{a} > {b} bags" }), T({ zh: "能装 {b} 单了", en: "Room for {b} now" }), T({ zh: "装 {b} 单，平台也多派单", en: "Holds {b}. More orders come" }), T({ zh: "能装 {a} 单", en: "{a} bags" })],
    early: [T({ zh: "闹钟", en: "Alarm" }), T({ zh: "早 3 秒走", en: "3 s sooner" }), T({ zh: "他们还在睡，你先骑", en: "They sleep, you ride" })],
    food: [T({ zh: "吃饭", en: "Dinner" }), T({ zh: "明天有劲", en: "push longer" }), T({ zh: "黄焖鸡，加个蛋", en: "Noodles, with an egg" })],
    mood: [T({ zh: "打赏", en: "Tip" }), T({ zh: "连送更宽", en: "longer runs" }), T({ zh: "主播：谢谢单王的小心心！", en: "Host: thank you, king!" })]
  },
  again: T({ zh: "再来一局", en: "Ride again" }), rest: T({ zh: "歇会儿", en: "Paused" }), on: T({ zh: "接着骑", en: "Keep riding" }),
  cover: T({ zh: "回主菜单", en: "Main menu" }), sure: T({ zh: "真的回主菜单", en: "Yes, main menu" }), lost: T({ zh: "这一局不算了", en: "This ride is lost" })
};

/* the others: a name, which sprites, and what they say */
var WHO = {
  fei: { name: T({ zh: "小飞", en: "FEI" }), art: "2", enter: T({ zh: "这片归我", en: "My turf." }), steal: [T({ zh: "手慢无", en: "Too slow" }), T({ zh: "谢了", en: "Thanks" }), T({ zh: "先走一步", en: "Mine!" })] },
  zhou: { name: T({ zh: "老周", en: "ZHOU" }), art: "3", enter: T({ zh: "慢慢来，稳", en: "Slow is steady" }), steal: [T({ zh: "顺路，顺路", en: "On my way" })] },
  xue: { name: T({ zh: "学霸", en: "XUE" }), art: "4", enter: T({ zh: "我都算过了", en: "I did the math" }), steal: [T({ zh: "果然在这", en: "As computed" })], camp: T({ zh: "下一单在这", en: "Next one: here" }) }
};

var MOODS = ["rain", "jam", "sale", "nags", "long", "fast", "pair"];
var first = true;             /* the cover has not been left yet */
function fresh() {
  /* `trip`: a place elsewhere (39-away.js), or null in the story. A ride there reads the story here and there, and never writes to it */
  var trip = TRIP.at, run = trip ? TRIP.run() : CK.run({ day: SAVE.day, heat: SAVE.heat, gear: SAVE.gear, test: SAVE.test, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  run.begin();
  S = { run: run, phase: titleMenu || first ? "title" : "ready", t: 0, pops: [], puffs: [], toast: null, say: null, show: [run.me].concat(run.rivals).map(face), bump: [0, 0], day: trip ? 0 : SAVE.day, trip: trip, street: trip ? TRIP.street() : STREETS[run.G.map.name], signs: plates(run.G.map), lead: false, chainT: 0, hint: 0, endT: 0,
    slide: { x: 0, held: false, auto: false, hop: 0, step: 0 }, pick: 0 };
}
/* every evening ends in the rented room: the money is counted, and tomorrow's bike is what you make it */
function inRoom(text) { fresh(); S.phase = "room"; S.sel = keyed ? SPOTS : -1; S.toast = { text: text || (canPay() ? WORDS.ready : WORDS.welcome), t: 3 }; if (text && canPay()) S.later = [WORDS.ready]; }
/* from the cover: a first visit goes straight to the street, everyone else home */
function enter() { titleDown(); first = false; touch = null; TRIP.at = null; fresh(); if (SAVE.day > 1 || SAVE.cash || asked) goHome(); }
/* back to the cover, from anywhere. Nothing is written: what the day was before this ride, it still is */
function cover() { FILM.hush(); PIANO.sleep(); BAND.stop(); TRIP.leave(); first = true; touch = null; fresh(); }
/* one step back from the start line: home, or to the cover for whoever has no home yet */
function indoorsOrCover() { game.sfx("tap"); if (S.trip) TRIP.open(); else if (SAVE.day > 1 || SAVE.cash) goHome(); else cover(); }
/* leaving a ride asks once more: the pause opens with the way out picked, and says what it costs */
function askCover() { rest(); if (S.phase === "rest") { S.pick = 2; S.sure = true; game.sfx("move"); } }
/* a new year is read once, on the way in */
function goHome(text) { inRoom(text); turn(0); }
/* what is read on the way in: the year's end line by line, every step of the house it paid for, and the new year. `step`: 0 the
   accounts, 1... the steps of the house */
function turn(step) {
  var L = SAVE.last; S.wishT = 0; S.lines = 0; S.step = step; S.press = -1;
  if (L && step <= L.built.length) { S.phase = step ? "build" : "year"; return; }
  if (L) { SAVE.last = null; keep(); }
  if (CK.year(SAVE.day) > SAVE.year) S.phase = "news"; else indoors();
}
/* through with reading: the room. Whoever finished the story before there was a film sees it now, once */
var asked = false;            /* a cheat wants the film, whatever is paid so far: once, and it counts for nothing */
function indoors() { if (asked) { asked = false; film(false); } else if (!next() && !SAVE.film) film(true); else S.phase = "room"; }
/* `fin`: the story has just ended; otherwise you asked to see it again */
function film(fin) { S.phase = "film"; S.fresh = false; S.press = -1; touch = null; FILM.begin(0, fin); }
/* the film has a sound of its own, which only a real touch or key may wake: any of them, once the end is near. And because the
   handheld's volume does not reach it, the runtime's speaker key stands in the bar while it plays. Everywhere but on the cover the
   runtime's menu has a way back to it */
if (typeof window !== "undefined" && window.addEventListener) ["pointerdown", "pointerup", "keydown"].forEach(function (t) { window.addEventListener(t, function () { if (asked || SAVE.goal >= CK.GOALS.length - 1) PIANO.unlock(); }, true); });
var rows = "";
function speakers() {
  var now = S.phase === "title" ? "" : S.phase === "film" ? "film" : "game"; if (now === rows) return;
  if (typeof PAD === "undefined" || !PAD || typeof PAD.menu !== "function") return;
  var list = now ? [{ id: "cover", text: WORDS.cover }] : []; if (now === "film") list.push({ id: "sound", on: !SAVE.quiet }); PAD.menu(list); rows = now;
  if (speakers.heard) return; speakers.heard = true;
  PAD.on("menu", function (m) { if (m.id === "sound") FILM.sound(m.on); else if (m.id === "cover" && S.phase !== "title") { if (S.phase === "ride" || S.phase === "rest") askCover(); else { game.sfx("tap"); cover(); } } });
}
function seen() { if (!SAVE.film && !next()) { SAVE.film = 1; keep(); } }
function screening() {
  var f = S.film, p = game.pointer, last = !FILM.shots[f.i].bars, was = f.stop;
  FILM.tick(); if (S.film !== f) return; if (last) seen();
  if (last) {
    if (f.t < 1) return; if (p.pressed) S.press = 9;
    if (game.pressed("b")) { game.sfx("tap"); S.phase = "room"; } else if (game.pressed("a") || game.pressed("start") || (p.released && S.press === 9)) { S.press = -1; again(); }
    return;
  }
  if (!was) { if (p.pressed || game.pressed("a") || game.pressed("b") || game.pressed("start")) { S.press = -1; FILM.pause(); } return; }
  if (p.pressed) S.press = inside(FILM_ON) ? 0 : inside(FILM_AGAIN) ? 1 : -1;
  if (game.pressed("up") || game.pressed("down")) { f.pick = 1 - f.pick; game.sfx("move"); }
  var go = game.pressed("a") ? f.pick : game.pressed("start") || game.pressed("b") ? 0 : p.released && S.press >= 0 && inside(S.press ? FILM_AGAIN : FILM_ON) ? S.press : -1;
  if (p.released) S.press = -1; if (go === 1) skip(); else if (go === 0) { game.sfx("tap"); FILM.resume(); }
}
/* out of it: the account of the ten years, which it would have shown */
function skip() { var fin = S.film.first; FILM.hush(); PIANO.sleep(); game.sfx("tap"); seen(); theEnd(fin); }
function again() { leave(); S.toast = { text: WORDS.cityText, t: 3 }; }
/* the names of the streets, small and along them, as on a map: from left to right, or down a road that is steeper than that */
function plates(M) {
  var out = [];
  function name(text, x, y, dx, dy, tone, ave) { for (var i = 0, n = text.length; i < n; i++) out.push({ t: M.letters && M.letters[text[i]] || CK.NAMES[text[i]], x: Math.round(x + (i - (n - 1) / 2) * dx) - 3, y: Math.round(y + (i - (n - 1) / 2) * dy) - 3, tone: tone, ave: ave, back: tone === DARK ? MID : M.rivers.length ? INK : DARK }); }
  M.signs.forEach(function (s) {
    var a = M.nodes[s[1][0]], b = M.nodes[s[1][s[1].length - 1]], x = b[0] - a[0], y = b[1] - a[1], l = Math.sqrt(x * x + y * y), steep = Math.abs(y) > Math.abs(x);
    if ((steep ? y : x) < 0) l = -l;
    var step = Math.max(8, Math.min(10, (Math.abs(l) - 10) / s[0].length)) / l, mid = s[1].length > 2 && s[1].length % 2 ? M.nodes[s[1][s[1].length >> 1]] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    name(s[0], mid[0], mid[1], x * step, y * step, DARK, M.roads.some(function (e) { return (e.ave || e.walk) && s[1].indexOf(e.a) >= 0 && s[1].indexOf(e.b) >= 0; }));
  });
  (M.words || []).forEach(function (w) { name(w[0], w[1], w[2], w[3], w[4], DARK, w[5]); });
  M.waters.forEach(function (w) { name(w[0], w[1], w[2], w[3], w[4], MID); });
  return out;
}
function plate(g, p) {
  if (p.ave || p.tone === MID) g.rect(p.x - 1, p.y - (p.ave ? 0 : 1), 9, p.ave ? 7 : 9, p.back);          /* dashes, slabs, waves and grass stop for a name */
  for (var j = 0; j < 7; j++) { var r = parseInt(p.t.substr(j * 2, 2), 16); for (var i = 0; i < 8; i++) if (r >> (7 - i) & 1) g.rect(p.x + i, p.y + j, 1, 1, p.tone); }
}
/* the wish that is next, whether the money is there, and whether somebody already cheers for you every day */
function next() { return CK.GOALS[SAVE.goal] || null; }
function canPay() { var w = next(); return !!w && SAVE.cash >= w.price && !(w.id === "home" && SAVE.house < CK.HOUSE.length); }
function inLove() { return SAVE.goal >= CK.LOVE ? 1 : 0; }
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
  if (!p.down) touch = null;
  return acted;
}
function swipe(dx, dy) {
  var me = S.run.me, hx = me.hx, hy = me.hy;
  S.run.steer(dx, dy);
  ping();
  if (me.hx !== hx || me.hy !== hy) SND.turn(me.walk);
}
/* ---- the slider that starts the day: the throttle. It opens as far as the thumb goes, and falls shut when let go ---- */
var TRACK = [14, 180, 132, 30], KNOB = 30, RUN = TRACK[2] - KNOB - 4;
/* no thumb but keys: a keyboard, a controller, a remote. The words and the cursors follow whichever was used last */
var keyed = false;
try { keyed = matchMedia("(hover: hover) and (pointer: fine)").matches; } catch (e) { /* no such query: a phone */ }
function who() {
  if (game.pointer.pressed) keyed = false;
  else if (["up", "down", "left", "right", "a", "b", "start", "select"].some(function (b) { return game.pressed(b); })) keyed = true;
}
/* where the finger landed. A quick slide has moved on before the next frame looks, and that part of the way counts too */
var landed = null;
if (typeof document !== "undefined") document.addEventListener("pointerdown", function () { landed = game.pointer.stageX; });
function throttle(dt) {
  var p = game.pointer, L = S.slide, was = L.x;
  if (p.pressed) { L.held = true; L.at = landed === null ? p.stageX : landed; landed = null; L.x0 = L.x; L.gain = LoGame.clamp(RUN / Math.max(1, game.stage.x + W - 10 - L.at), 1, 2.5); L.far = 0; game.sfx("tick"); }
  if (L.held) {
    L.x = LoGame.clamp(L.x0 + (p.stageX - L.at) * L.gain / RUN, 0, 1); L.far = Math.max(L.far, L.x);
    if (!p.down) { L.held = false; if (L.far < 0.06) { L.hop = 0.5; game.sfx("move"); } }
  } else if (L.auto) L.x = Math.min(1, L.x + dt / 0.45);
  else if (game.pressed("right") || game.pressed("a") || game.pressed("start")) { L.auto = true; L.hop = 0; }
  else L.x = Math.max(0, L.x - dt * 3.5);
  if (L.hop > 0) L.hop -= dt;
  /* the engine answers the hand, one note higher for every eighth of the way */
  var step = Math.floor(L.x * 8); if (step > L.step && L.x > was) SND.throttle(L.x); L.step = step;
  if (L.x >= 0.985) setOff();
}
var told = false;             /* that hard doors pay more: said once a visit */
function setOff() {
  var me = S.run.me, D = S.run.day, i, opens = CK.TOWNS.some(function (t) { return t[0] === D.map && t[1] === S.day; });
  var news = [opens ? WORDS.news[D.map] : null, WORDS.news[D.kind || S.day], D.hard && !told ? WORDS.news.hard : null, S.trip && SAVE.day < 4 ? WORDS.news[3] : null].filter(Boolean);
  S.phase = "ride"; S.t = 0; touch = null; S.tune = false;
  if (D.hard) told = true;
  S.toast = news.length ? { text: news.shift(), t: 3.5 } : null; S.later = news;
  SND.engine(); game.shake(1, 0.35); ping();
  for (i = 0; i < 6; i++) S.puffs.push({ x: me.x - me.hx * 7, y: me.y - me.hy * 7, vx: -me.hx * (14 + i * 5) + (i % 3 - 1) * 7, vy: -me.hy * (14 + i * 5) + (i % 3 - 1) * 7, t: 0.35 + i * 0.06 });
}
/* every swipe rings where you are: the eye goes to what the thumb just moved */
function ping() { S.ring = 0.35; }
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
    if (mine) { SND.pick(); pop(e.o.shop.x, e.o.shop.y - 10, "+", { life: 0.5 }); if (e.o.nag) S.toast = { text: WORDS.nag, t: 1.6 }; else if (e.o.tip || e.o.slow) S.toast = { text: T(pick(NOTES[e.o.tip ? "tip" : "slow"])), t: 2.4 }; }
    else if (e.o.gold) { SND.stolen(); speak(e.who, WORDS.mine); }
    else if (e.close) { SND.stolen(); speak(e.who, pick(WHO[e.who].steal)); }
  } else if (e.type === "drop") {
    S.bump[mine ? 0 : 1] = 0.4;
    if (!mine) return;
    if (e.late) { SND.late(); pop(e.o.home.x, e.o.home.y - 22, WORDS.late); return; }
    SND.drop(e.chain); S.chainT = S.run.chain;
    var cash = "+" + WORDS.cash + e.pay, two = S.run.twice;
    if (e.chain > 1) pop(e.o.home.x, e.o.home.y - 22, WORDS.run + " " + e.chain + (S.run.day.price ? " " + cash : ""), { big: e.chain > 2 }); else pop(e.o.home.x, e.o.home.y - 22, two ? WORDS.dbl + " " + cash : cash, { big: two });
    if (e.chain === 4 || e.chain === 8) speak(S.run.best().who, pick(WORDS.awe));
  } else if (e.type === "wave") {
    game.flash(0.08); SND.wave(); S.toast = { text: WORDS.run + " " + e.chain + "  " + WORDS.wave, t: 2 };
  } else if (e.type === "camp") {
    if (!S.say && WHO[e.who].camp) speak(e.who, WHO[e.who].camp, 1.8);
  } else if (e.type === "crash") {
    if (mine) { SND.crash(); game.shake(2, 0.25); S.chainT = 0; } else speak(e.who, WORDS.ouch, 1);
    if (mine && e.bill) pop(e.x, e.y - 14, WORDS.bill + " -" + WORDS.cash + e.bill, { life: 1.4 });
    if (mine) for (var i = 0; i < 6; i++) S.puffs.push({ x: e.x, y: e.y, vx: Math.cos(i) * 26, vy: Math.sin(i * 1.7) * 22, t: 0.5 });
  } else if (e.type === "gold") { S.toast = { text: WORDS.gold, t: 2.2 }; SND.gold(); }
  else if (e.type === "angry") { S.toast = { text: S.run.day.fine ? WORDS.angry.replace("{n}", e.cost) : WORDS.point, t: 2 }; SND.late(); S.chainT = 0; if (e.cost) pop(e.o.home.x, e.o.home.y - 22, "-" + WORDS.cash + e.cost); S.bump[0] = 0.4; }
  else if (e.type === "guard") { SND.brake(); SND.stolen(); game.shake(1, 0.15); pop(e.x, e.y - 14, WORDS.broke); ping(); }
  else if (e.type === "off") { S.toast = { text: WORDS.off, t: 2 }; SND.late(); S.chainT = 0; }
  else if (e.type === "rated") S.rated = 1.2;
  else if (e.type === "ladder") { if (S.trip) return; S.toast = { text: WORDS.ladder.replace("{n}", e.n), t: 1.8 }; game.sfx("coin"); }
  else if (e.type === "bus") SND.bus();
  else if (e.type === "enter") speak(e.who, WHO[e.who].enter, 2.2);
  else if (e.type === "rush") { S.toast = { text: WORDS.rush[Math.min(1, e.third - 1)], t: 2.2 }; SND.rush(); }
  /* the end of the run: every price doubles, the signs say so at once, and the fast song comes in for it */
  else if (e.type === "twice") { S.toast = { text: WORDS.twice, t: 2 }; S.later = null; game.flash(0.08); SND.twice(); SND.lift(BAND.cue(SND.last, 4)); }
  else if (e.type === "full") pop(S.run.me.x, S.run.me.y - 14, WORDS.full);
  else if (e.type === "over") {
    S.phase = "over"; S.endT = 0; S.toast = null;
    if (S.trip) { TRIP.done(); return; }
    /* the day is over whether you won it or not: what is left of the money goes home with you */
    S.won = S.run.won(); S.own = SAVE.own; S.bill = CK.bill(S.run, S.won, { day: S.day, wins: SAVE.wins, goal: SAVE.goal, own: S.own }); S.rent = CK.rent(S.day, SAVE.wins); S.lines = 0;
    SAVE.cash = Math.max(0, SAVE.cash + S.bill.total);
    SAVE.best = Math.max(SAVE.best, S.run.me.earn);
    if (S.won) SAVE.wins++;
    S.raise = CK.rent(S.day, SAVE.wins) > S.rent; SAVE.tens += S.bill.total; CK.count(SAVE.sum, S.run, S.bill);
    if (S.day > 3) SAVE.heat = CK.warmer(SAVE.heat, S.run.me.earn, S.run.best().earn, SAVE.goal >= CK.GOALS.length);
    SAVE.day = S.day + 1; SAVE.gear.guard = S.run.guard; SAVE.gear.food = 0; SAVE.gear.mood = inLove();
    if (S.day % CK.YEAR === 0) yearEnd();
    keep(); BAND.cue((S.won ? SND.won : SND.lost)[BAND.song === SND.last ? 1 : 0], 1, true);
  }
}

/* ---- between the rules and the picture ---- */
function follow(f, m, dt) {
  f.x += (m.x - f.x) * 0.5; f.y += (m.y - f.y) * 0.5;       /* rounds a corner off instead of snapping to it */
  if (Math.abs(m.hx) > 0.5) f.dir = m.hx > 0 ? "right" : "left"; else f.dir = m.hy > 0 ? "down" : "up";
  if (m !== S.run.me) return;
  /* the line behind you */
  if (game.frame % 2 === 0 && m.v > 10 && !m.walk) f.trail.push([f.x, f.y]);
  while (f.trail.length > (m.boost > 0 ? 34 : 22) || (f.trail.length && (m.v <= 10 || m.walk))) f.trail.shift();
  if (f.down && m.down <= 0) ping();
  f.down = m.down > 0;
}
function alive(dt) {
  S.t += dt;
  S.pops = S.pops.filter(function (p) { p.t += dt; return p.t < p.life; });
  S.puffs = S.puffs.filter(function (p) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.t > 0; });
  if (S.toast && (S.toast.t -= dt) <= 0) S.toast = S.later && S.later.length ? { text: S.later.shift(), t: 2.6 } : null;
  if (S.say && (S.say.t -= dt) <= 0) S.say = null;
  if (S.ring > 0) S.ring -= dt;
  if (S.rated > 0) S.rated -= dt;
  if (S.run.wave > 0) S.chainT = S.run.chain; else if (S.chainT > 0) S.chainT -= dt;
  for (var i = 0; i < 2; i++) if (S.bump[i] > 0) S.bump[i] -= dt;
}

/* ◂ is always one step towards the cover: a ride stops for a breather first, and the way out of that asks once more; the start line leads
   home, home to the cover. HOME has to be held while a ride is under way (guard) */
var backFn = null;
function onBack() { if (backFn) backFn(); }
function back(fn) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn;
}
/* a day under way is not saved yet: HOME has to be held to leave it. At home, and on the result, everything is kept */
var guarded = false;
function guard() {
  var on = S.phase === "ride" || S.phase === "rest"; if (on === guarded) return; guarded = on;
  if (typeof PAD !== "undefined" && PAD && typeof PAD.guard === "function") PAD.guard(on ? WORDS.unsaved : null);
}
function rest() { if (S.phase === "ride") { S.phase = "rest"; S.pick = 0; S.sure = false; S.run.me.braking = false; touch = null; game.sfx("tick"); } }
if (typeof document !== "undefined") document.addEventListener("visibilitychange", function () { if (document.hidden && S) { rest(); if (S.phase === "film") FILM.pause(); } });

game.scene("street", {
  enter: function () { fresh(); },
  update: function (dt) {
    var R = S.run, me = R.me;
    who(); guard(); speakers(); BAND.tick();
    if (S.phase === "title") {
      back(null); titleUp();
      ["up", "down", "left", "right", "a", "start"].some(function (b) { if (!titleMenu || !game.pressed(b)) return false; titleMenu.press(b); return true; });
      return;
    }
    if (S.phase === "film") { back(function () { if (S.film.stop) skip(); else if (FILM.shots[S.film.i].bars) FILM.pause(); else S.phase = "room"; }); alive(dt); screening(); return; }
    if (S.phase === "news" || S.phase === "year" || S.phase === "build" || S.phase === "end") { back(S.phase === "end" ? function () { S.phase = "room"; } : cover); alive(dt); reading(); return; }
    if (S.phase === "room") { back(cover); alive(dt); if (game.pressed("b")) { game.sfx("tap"); cover(); return; } room(); return; }
    if (S.phase === "wish") { back(function () { if (S.fresh && !next()) film(true); else if (S.fresh) S.fresh = false; else S.phase = "room"; }); alive(dt); wish(); return; }
    if (S.phase === "away") { back(TRIP.back); alive(dt); TRIP.update(); return; }
    if (S.phase === "ready") { back(indoorsOrCover); alive(dt); if (game.pressed("b")) { indoorsOrCover(); return; } throttle(dt); return; }
    if (S.phase === "ride") {
      back(rest);
      if (onPauseKey() || game.pressed("start")) { rest(); return; }
      /* the engine first, then the band */
      if (!S.tune && S.t > 0.95) { S.tune = true; if (BAND.song === SND.song) BAND.next = null; else BAND.cue(SND.song, 4); }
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
      back(function () { if (S.sure) { game.sfx("tap"); cover(); } else askCover(); });
      /* a swipe or a tap goes on; the second key starts over, the third leads to the cover, on its second press */
      if (thumb(dt)) { S.phase = "ride"; return; }
      var step = (game.pressed("down") ? 1 : 0) - (game.pressed("up") ? 1 : 0), tap = -1; if (step) { S.pick = (S.pick + step + 3) % 3; S.sure = false; game.sfx("move"); }
      if (game.pressed("a")) tap = S.pick; else if (game.pressed("start") || game.pressed("b")) tap = 0;
      else if (game.pressed("left") || game.pressed("right")) { keys(); S.phase = "ride"; return; }
      else if (game.pointer.released && !touch) { tap = inside(REST_ON) ? 0 : inside(REST_AGAIN) ? 1 : inside(REST_OUT) ? 2 : -1; if (tap < 0) S.sure = false; }
      if (tap === 0) { game.sfx("tap"); S.phase = "ride"; } else if (tap === 1) { game.sfx("tap"); fresh(); } else if (tap === 2) { if (S.sure) { game.sfx("tap"); cover(); } else askCover(); }
      return;
    }
    S.endT += dt; alive(dt);
    if (S.trip) { back(TRIP.open); TRIP.result(); return; }
    /* the bill, a line at a time */
    var lines = Math.min(S.bill.inn.length + S.bill.out.length + 1, Math.max(0, Math.floor((S.endT - 0.7) / 0.14))); if (lines > S.lines) { S.lines = lines; game.sfx(lines > S.bill.inn.length + S.bill.out.length ? "coin" : "tick"); }
    var evening = function () { game.sfx("tap"); goHome(S.raise && S.rent ? WORDS.raise : null); }; back(evening);
    /* the press must be a new one: the last swipe of the run may end on the key */
    if (S.endT > 0.9 && game.pointer.pressed) S.armed = true;
    if (S.endT > 1 && (game.pressed("a") || game.pressed("b") || game.pressed("start") || (S.armed && game.pointer.released && within(OVER_AGAIN)))) evening();
    touch = null;
  },
  draw: function (g) { paint(g); }
});
/* the pause and result cards hang this far below their own coordinates, in the middle of the screen */
var LOW = 8;
var REST_ON = [30, 80, 100, 24], REST_AGAIN = [30, 109, 100, 24], REST_OUT = [30, 138, 100, 24], OVER_AGAIN = [4, 194, 152, 23], FILM_ON = [30, 92, 100, 24], FILM_AGAIN = [30, 122, 100, 24];
/* the shelf: seven things, two in a row, and the wishes in the eighth place; a press on one buys it */
var THINGS = ["guard", "helmet", "motor", "box", "early", "food", "mood"], GO = [2, 193, 156, 26], WISHES = [81, 165, 77, 26], PAY = [16, 191, 128, 26], REEL = [4, 191, 74, 26], OUT = [82, 191, 74, 26];
var SPOTS = THINGS.length;       /* the shelf is 0-6, then the way out, then the wishes */
function spot(i) { return i < SPOTS ? tile(i) : i === SPOTS ? GO : WISHES; }
function tile(i) { return [i % 2 ? 81 : 2, 84 + 27 * (i >> 1), 77, 26]; }
/* a thing's words: the box says what it holds now and what the next one would */
function words(what, have) {
  var w = what === "mood" && inLove() ? WORDS.love : WORDS.shop[what], B = CK.TUNE.boxes; if (what !== "box") return w;
  return w.map(function (s) { return s.replace("{a}", B[have]).replace("{b}", B[Math.min(have + 1, B.length - 1)]); });
}
function within(b) { var x = game.pointer.stageX - game.stage.x, y = game.pointer.stageY - game.stage.y; return x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]; }
function buy(what) {
  var have = SAVE.gear[what], price = CK.price(what, have, SAVE.day), said = words(what, have), last = !CK.price(what, have + 1);
  if (!price || price > SAVE.cash) { game.sfx("err"); S.toast = { text: price ? WORDS.poor : WORDS.top, t: 1.2 }; return; }
  SAVE.cash -= price; SAVE.gear[what] = have + 1; if (what === "motor" && last) SAVE.own = true; keep();
  game.sfx("coin"); S.toast = { text: what === "box" ? said[CK.TUNE.calls[have + 1] ? 3 : 2] : said[last && said[3] ? 3 : 2], t: 2 }; S.bought = { what: what, t: 1.1, n: price };
}
function room() {
  var p = game.pointer, i, s = S.sel, go = null;
  if (S.bought && (S.bought.t -= 1 / 60) <= 0) S.bought = null;
  if (p.pressed) for (S.press = -1, i = 0; i < SPOTS + 2; i++) if (within(spot(i))) S.press = i;
  if (p.released && S.press >= 0) { i = S.press; S.press = -1; if (within(spot(i))) go = i; }
  if (game.pressed("start")) go = SPOTS;
  /* the wishes stand right of the last thing, the way out below them both */
  if (game.pressed("right") || game.pressed("left")) s = s < 0 ? 0 : s === SPOTS ? s : s === SPOTS + 1 ? SPOTS - 1 : s === SPOTS - 1 ? SPOTS + 1 : s ^ 1;
  if (game.pressed("down")) s = s < 0 ? 0 : s >= SPOTS - 1 ? SPOTS : s === SPOTS - 2 ? SPOTS + 1 : s + 2;
  if (game.pressed("up")) s = s < 0 ? 0 : s === SPOTS ? SPOTS + 1 : s === SPOTS + 1 ? SPOTS - 2 : Math.max(s % 2, s - 2);
  if (s !== S.sel) { S.sel = s; game.sfx("move"); }
  if (go == null && game.pressed("a")) { if (S.sel < 0) S.sel = SPOTS; else go = S.sel; }
  if (go == null) return;
  if (go === SPOTS) leave(); else if (go > SPOTS && !next()) { game.sfx("tap"); theEnd(false); } else if (go > SPOTS) { game.sfx("tap"); S.phase = "wish"; S.fresh = false; S.press = -1; S.wishT = 0; } else buy(THINGS[go]);
}
/* one wish at a time: its picture, what it costs, and one key. Paid, the picture changes and says what came of it */
function wish() {
  var p = game.pointer, w = next();
  S.wishT += 1 / 60;
  if (p.pressed) S.press = within(PAY) ? 9 : -1;
  var tap = p.released && S.press === 9 && within(PAY); if (p.released) S.press = -1;
  if (game.pressed("b")) { game.sfx("tap"); if (S.fresh && !w) film(true); else if (S.fresh) S.fresh = false; else S.phase = "room"; return; }
  if (S.wishT < 0.3 || !(tap || game.pressed("a") || game.pressed("start"))) return;
  if (S.fresh) { game.sfx("tap"); S.fresh = false; S.wishT = 0; if (!w) film(true); return; }
  if (!canPay()) { game.sfx("tap"); S.phase = "room"; return; }
  SAVE.cash -= w.price; SAVE.goal++; if (inLove()) SAVE.gear.mood = 1; keep();
  S.fresh = true; S.wishT = 0; game.sfx("win"); game.flash(0.08);
}
/* the end of a year: ten days' money becomes a year's savings, the house takes what it needs, and things are a year older. All of
   it is written down in `last`, so the page can be read later, or again */
function yearEnd() {
  var d = SAVE.day, L = CK.settle(SAVE); L.turn = CK.turn(d - 1); L.worn = SAVE.gear.motor; L.food = [CK.price("food", 0, d - 1), CK.price("food", 0, d)]; L.rent = [CK.rent(d - 1, SAVE.wins), CK.rent(d, SAVE.wins)];
  SAVE.last = L;
}
/* its lines: [what, how much, whether it is lost]. A null is the rule between the money and the things */
function accounts(L) {
  var a = [], c = WORDS.cash, Y = YEAREND;
  function row(t, v, out) { a.push([T(t), v, out]); }
  if (L.open) { if (L.moved) row(Y.moved, "+" + c + L.moved); if (L.past) row(Y.past, "+" + c + L.past); }
  else { row(Y.earned, (L.earned < 0 ? "-" : "+") + c + Math.abs(L.earned)); row(Y.times, "x" + CK.SAVES); row(Y.add, "+" + c + L.add); }
  L.built.forEach(function (k) { row(Y[CK.HOUSE[k].id], "-" + c + CK.HOUSE[k].price, true); });
  row(Y.left, c + L.left);
  if (L.open) return a;
  a.push(null);
  if (L.motor) row(Y.motor, L.motor + " > " + L.worn, true); if (L.box > 1) row(Y.box, CK.TUNE.boxes[L.box] + " > " + CK.TUNE.boxes[L.box - 1], true); if (L.helmet) row(Y.helmet, "1 > 0", true);
  if (L.food[1] > L.food[0]) row(Y.food, c + L.food[0] + " > " + L.food[1], true); if (L.rent[1] > L.rent[0]) row(Y.rent, c + L.rent[0] + " > " + L.rent[1], true);
  if (!a[a.length - 1]) a.pop();
  return a;
}
/* the story is over: ten years in ten lines. `fin`: it has just ended; later the same page stands where the wishes stood, and goes on counting */
function theEnd(fin) { S.phase = "end"; S.pick = 0; S.fresh = false; S.fin = fin; S.wishT = 0; S.lines = 0; S.press = -1; }
function whole() {
  var a = SAVE.sum, c = WORDS.cash, Y = THEEND;
  function row(k, v) { return [T(Y[k][0]), T(Y[k][1]).replace("{n}", Math.round(v))]; }
  return [row("days", SAVE.day - 1), row("orders", a.orders), row("km", a.km), row("earned", a.earned), row("cut", a.cut), row("king", SAVE.wins), row("crashes", a.crashes), row("doctor", a.doctor), row("house", CK.HOUSE.slice(0, SAVE.house).reduce(function (n, h) { return n + h.price; }, 0)), row("book", SAVE.book)];
}
/* the pages with one key: the accounts, a step of the house, a new year. The accounts come a line at a time; a press shows the rest first */
function reading() {
  var p = game.pointer, was = S.wishT, all = S.phase === "year" ? accounts(SAVE.last).length : S.phase === "end" ? whole().length + 1 : 0; S.wishT += 1 / 60;
  if (S.lines < all && S.wishT > 0.5 + S.lines * 0.32) { S.lines++; game.sfx(S.lines === all ? "coin" : "tick"); }
  if (S.phase === "build" && was === 0) game.sfx("win");
  if (game.pressed("b")) { game.sfx("tap"); if (S.phase === "end") S.phase = "room"; else cover(); return; }
  /* the account has two keys: the film once more, and the way out */
  var two = S.phase === "end", reel = two && within(REEL); if (two && (game.pressed("left") || game.pressed("right"))) { S.pick = 1 - S.pick; game.sfx("move"); }
  if (p.pressed) S.press = two ? reel ? 8 : within(OUT) ? 9 : -1 : within(PAY) ? 9 : -1;
  var tap = p.released && (S.press === 8 ? reel : S.press === 9 && within(two ? OUT : PAY)), see = two && (tap ? S.press === 8 : S.pick === 1); if (p.released) S.press = -1;
  if (S.wishT < 0.4 || !(tap || game.pressed("a") || game.pressed("start"))) return;
  if (S.lines < all) { S.lines = all; game.sfx("tap"); return; }
  game.sfx("ok");
  if (two) { if (see) film(false); else again(); return; }
  if (S.phase === "news") { SAVE.year = CK.year(SAVE.day); keep(); indoors(); } else turn(S.step + 1);
}
function leave() { game.sfx("ok"); fresh(); touch = null; }
function inside(b) { var x = game.pointer.stageX - game.stage.x, y = game.pointer.stageY - game.stage.y - LOW; return x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]; }

/* ---- the picture ---- */
function paint(g) {
  var R = S.run;
  g.clear(INK);
  if (S.phase === "room") { home(g); return; }
  if (S.phase === "wish") { wishes(g); return; }
  if (S.phase === "news") { page(g); return; }
  if (S.phase === "year") { ledger(g); return; }
  if (S.phase === "build") { built(g); return; }
  if (S.phase === "end") { total(g, S.lines); return; }
  if (S.phase === "film") { FILM.draw(g); return; }
  if (S.phase === "away") { TRIP.draw(g); return; }
  g.origin(0, TOP); g.clip(0, 0, W, CK.GUOMAO.h);
  g.sprite(S.street, 0, 0);
  S.signs.forEach(function (p) { plate(g, p); });
  bus(g, R.bus);
  if (R.day.kind === "rain") for (var i = 0; i < 30; i++) g.rect((i * 37 + 200 - Math.floor(game.time * 30 + i * 7) % 160) % 160, (i * 53 + Math.floor(game.time * 200)) % 180, 1, 4, i % 3 ? DARK : MID);
  S.puffs.forEach(function (p) { g.sprite(p.t > 0.18 ? ART.puff : ART.puff1, p.x - 2, p.y - 2, { color: PAPER }); });
  marks(g, false); look(g);
  riders().map(function (m, i) { return { m: m, f: S.show[i], n: i }; }).filter(function (r) { return !r.n || r.m.out; })
    .sort(function (a, b) { return (a.n ? 0 : 6) + a.f.y - (b.n ? 0 : 6) - b.f.y; }).forEach(function (r) { rider(g, r); });
  marks(g, true);
  if (S.phase === "ride" && S.t < 1.2) tag(g, S.show[0].x, S.show[0].y - 36, WORDS.you, true);
  riders().forEach(function (m, i) { if (S.say && i && m.who === S.say.who) tag(g, S.show[i].x, S.show[i].y - 23, S.say.text); });
  S.pops.forEach(function (p) {
    var y = Math.max(2, p.y - 14 - 8 * Math.min(1, p.t * 3)), w = g.measure(p.text), x = LoGame.clamp(p.x - w / 2, 4, W - w - 4);
    g.rect(x - 3, y - (p.big ? 2 : 0), w + 6, p.big ? 17 : 13, INK); g.text(p.text, x, y, { color: PAPER });
  });
  /* the arrow over your head goes over everything on the street */
  if (S.run.me.down <= 0) g.sprite(ART.here, S.show[0].x - 5, Math.max(1, S.show[0].y - 22) + (Math.floor(game.time * 4) % 2));
  g.origin(0, 0); g.clip();
  hud(g); foot(g);
  if (S.phase === "ready") ready(g);
  if (S.phase === "rest") { shade(g); g.origin(0, LOW); g.window(20, 51, 120, 120); g.text(S.sure ? WORDS.lost : WORDS.rest, 80, 60, { align: "center" }); key(g, REST_ON, WORDS.on, !S.pick); key(g, REST_AGAIN, WORDS.again, S.pick === 1); key(g, REST_OUT, S.sure ? WORDS.sure : WORDS.cover, S.pick === 2); }
  if (S.phase === "over") { if (S.trip) TRIP.account(g); else over(g); }
}
function tag(g, x, y, s, mine) {
  var w = g.measure(s) + 6; x = LoGame.clamp(Math.round(x - w / 2), 1, W - w - 1); y = Math.max(1, Math.round(y));
  /* what the others say stays dark; only your own label is bright */
  if (mine) { g.window(x, y, w, 15, { thin: true }); g.text(s, x + 3, y + 1); } else { g.rect(x, y, w, 14, INK); g.text(s, x + 3, y + 1, { color: MID }); }
}
/* a bus owns its lane before you see it: the lane goes dark from its nose to the end of the road, arrows running ahead */
function bus(g, c) {
  if (!c) return;
  if (c.gap) lane(g, c, c.p - c.s * (c.gap - c.len / 2), c.p - c.s * c.len / 2);
  lane(g, c, c.p + c.s * c.len / 2, c.s > 0 ? c.way.end : 0);
  coach(g, c, c.p); if (c.gap) coach(g, c, c.p - c.s * c.gap);
}
/* dark road from one point of the lane to another, with the arrows; the express has its arrows closer and faster */
function lane(g, c, nose, till) {
  var way = c.way, end = way.end, from = Math.max(0, Math.min(nose, till)), to = Math.min(end, Math.max(nose, till)), quick = c.kind === "fast", gap = quick ? 8 : 14, i, n, k, q;
  if (to <= from) return;
  function place(d) { var q = way.at(d), hx = q.hx * c.s, hy = q.hy * c.s; return { x: q.x - 5 * hy, y: q.y + 5 * hx, hx: hx, hy: hy }; }
  for (i = from; i < to; i += 2) { q = place(i); var flat = Math.abs(q.hx) > 0.99, up = Math.abs(q.hy) > 0.99; if (flat) g.rect(Math.round(q.x), Math.round(q.y) - 4, 2, 9, INK); else if (up) g.rect(Math.round(q.x) - 4, Math.round(q.y), 9, 2, INK); else { g.rect(Math.round(q.x) - 2, Math.round(q.y) - 4, 5, 9, INK); g.rect(Math.round(q.x) - 4, Math.round(q.y) - 2, 9, 5, INK); } }
  for (i = (Math.floor(game.time * (quick ? 110 : 60)) % gap) - gap; i < end + gap; i += gap) {
    n = c.s > 0 ? i : end - i; if (n < from + 2 || n > to - 2) continue;
    q = place(n); for (k = -2; k < 3; k++) { var a = Math.abs(k); g.rect(Math.round(q.x - q.hx * a - q.hy * k), Math.round(q.y - q.hy * a + q.hx * k), Math.abs(q.hx) >= Math.abs(q.hy) ? 2 : 1, Math.abs(q.hx) >= Math.abs(q.hy) ? 1 : 2, MID); }
  }
}
function coach(g, c, p) {
  var parts = c.len > 40 ? [p - c.s * 13, p + c.s * 13] : [p], tone = c.kind === "fast" ? { map: [0, 2, 1, 3] } : {};
  parts.forEach(function (d) { var q = c.way.at(d), hx = q.hx * c.s, hy = q.hy * c.s; g.sprite(ART.busTo(hx, hy), Math.round(q.x - 5 * hy) - 14, Math.round(q.y + 5 * hx) - 14, { map: tone.map }); });
}
function rider(g, r) {
  var m = r.m, f = r.f, tail = r.n ? WHO[m.who].art : "", x = Math.round(f.x), y = Math.round(f.y - (m.lift || 0));      /* up on a bridge */
  if (m.down > 0) {
    g.sprite(r.n ? ART.down2 : ART.down, x - 6, y - 5, { flip: f.dir === "left" });
    if (!r.n) { var k = game.time * 9; g.sprite(ART.star, x - 2 + Math.cos(k) * 8, y - 12 + Math.sin(k) * 2); g.sprite(ART.star, x - 2 - Math.cos(k) * 8, y - 12 - Math.sin(k) * 2); }
    return;
  }
  if (m.walk) { var foot = m.v > 5 && Math.floor(game.time * 5) % 2, w = ART[(r.n ? ["walk2", "walk3"] : ["walk", "walk1"])[foot ? 1 : 0]]; if (r.n || !(m.safe > 0 && game.frame % 8 < 3)) g.sprite(w, x - (w.w >> 1), y + 5 - w.h); return; }
  if (r.n) { body(g, x, y, f.dir, tail); return; }
  f.trail.forEach(function (q, i) { var n = f.trail.length - i, w = m.boost > 0 ? (n < 16 ? 3 : 2) : n < 8 ? 2 : 1; g.rect(q[0] - (w >> 1), q[1] + 2 - (w >> 1), w, w, PAPER); });
  if (S.ring > 0) { var q = 1 - S.ring / 0.35; g.circle(x, y, 7 + q * 12, PAPER); g.circle(x, y, 6 + q * 12, INK); }
  if (S.run.guard > 0) { var gx = Math.round(x + m.hx * 9), gy = Math.round(y + m.hy * 9), up = Math.abs(m.hx) > 0.5; g.rect(gx - (up ? 1 : 5), gy - (up ? 5 : 1), up ? 3 : 11, up ? 9 : 3, INK); g.rect(gx - (up ? 0 : 4), gy - (up ? 4 : 0), up ? 1 : 9, up ? 7 : 1, PAPER); }
  if (!(m.safe > 0 && game.frame % 8 < 3)) body(g, x, y - (m.v > 20 && game.frame % 10 < 4 ? 1 : 0), f.dir, tail);
}
/* you, with the box your bike has; elsewhere everyone rides the same one */
function boxed(k) { return ART[k + "Box" + (S.trip ? 1 : SAVE.gear.box)] || ART[k]; }
function body(g, x, y, dir, tail) {
  var side = dir === "left" || dir === "right", k = side ? "side" : dir === "up" ? "back" : "front", s = tail ? ART[k + tail] : boxed(k), e = tail ? 0 : 1;   /* yours is an edge larger */
  if (side) g.sprite(s, x - 6 - e, y + 4 + e - s.h, { flip: dir === "left" }); else g.sprite(s, x - 4 - e, y + 6 + e - s.h);
}
/* orders at the shops (behind the riders) and the doors you ride to (over them) */
function marks(g, doors) {
  S.run.orders.forEach(function (o) {
    if (o.on && !doors) {
      var y = o.shop.y - 17 + (Math.floor(game.time * 4 + o.id) % 2);
      if (!S.run.day.price) g.sprite(ART.order, o.shop.x - 6, y); else bubble(g, o, Math.round(o.shop.x), y);
    }
    if (!o.on && doors && o.by === S.run.me) {
      var left = o.due - S.run.t, hurry = left < (S.run.day.price ? 4 : 7);
      /* one who will not wait: a bar over the door, running out */
      if (o.nag) { var bx = LoGame.clamp(o.home.x, 10, W - 11); g.rect(bx - 9, o.home.y - 23, 19, 5, INK); g.rect(bx - 8, o.home.y - 22, Math.round(17 * LoGame.clamp(left / o.limit, 0, 1)), 3, PAPER); hurry = true; }
      if (hurry && Math.floor(game.time * 6) % 2) g.sprite(ART.home, o.home.x - 6, o.home.y - 17, { map: [1, 1, 2, 3] }); else g.sprite(ART.home, o.home.x - 6, o.home.y - 17);
    }
  });
}
function bubble(g, o, x, y) {
  g.sprite(o.junk ? ART.junk : o.nag ? ART.nag : ART.price, x - 8, y - 2); g.text(S.run.price(o), x + 1, y - 1, { align: "center", color: o.nag ? PAPER : INK });
  if (o.gold) { g.sprite(ART.king, x - 3, y - 5, { color: Math.floor(game.time * 5) % 2 ? PAPER : MID }); if (Math.floor(game.time * 5) % 2) g.frame(x - 10, y - 4, 21, 17, PAPER); }
}
/* the order just ahead shows where it wants to go: dots running to its door. Only ever one, and only while you head for it */
function look(g) {
  var o = S.phase === "ride" ? S.run.look() : null; if (!o) return;
  var ax = o.shop.x, ay = o.shop.y - 8, bx = o.home.x, by = o.home.y - 10, l = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), n;
  for (n = 10 + Math.floor(game.time * 40) % 8; n < l - 6; n += 8) { var x = Math.round(ax + (bx - ax) * n / l), y = Math.round(ay + (by - ay) * n / l); g.rect(x - 1, y - 1, 4, 4, INK); g.rect(x, y, 2, 2, PAPER); }
  g.sprite(ART.home, o.home.x - 6, o.home.y - 17, { map: [2, 1, 2, 3] });
}
function clock(sec) { var s = Math.ceil(sec); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + s % 60; }
/* what the two scores and the crown leave free between them; two long names leave room for the seconds alone */
function scores(g) {
  var R = S.run, top = R.best();
  return [4 + g.measure(WORDS.you + " " + R.me.earn) + (R.won() ? 9 : 0), 138 - g.measure(WHO[top.who].name + " " + top.earn) - (top.earn > R.me.earn ? 9 : 0)];
}
function hud(g) {
  var R = S.run;
  /* the platform talks over the score for a moment, never over the street */
  if (S.toast) { g.rect(0, 0, W, TOP, PAPER); g.text(S.toast.text, 80, 2, { align: "center" }); return; }
  g.rect(0, 0, W, TOP, INK);
  g.text(WORDS.you + " " + R.me.earn, 4, 2 - (S.bump[0] > 0.2 ? 1 : 0), { color: PAPER });
  if (S.phase !== "ready" && R.won()) g.sprite(ART.king, 6 + g.measure(WORDS.you + " " + R.me.earn), 6, { color: PAPER });
  var top = R.best(), name = WHO[top.who].name + " " + top.earn;
  if (top.earn > R.me.earn) g.sprite(ART.king, 131 - g.measure(name), 6, { color: PAPER });
  g.text(name, 138, 2 - (S.bump[1] > 0.2 ? 1 : 0), { color: PAPER, align: "right" });
  var last = R.left < 20 && S.phase === "ride" && Math.floor(game.time * 3) % 2;
  var mid = S.phase !== "ready" && R.won() ? Math.max(71, 28 + g.measure(WORDS.you + " " + R.me.earn)) : 71;
  /* the double half minute: the clock lights up, and only counts seconds */
  if (R.twice && S.phase !== "over") {
    var gap = scores(g), w = gap[1] - gap[0] > 30 ? 30 : 16; mid = (gap[0] + gap[1]) >> 1;
    g.rect(mid - w / 2, 2, w, 14, last ? MID : PAPER); if (w > 16) g.text("x2", mid - 13, 2); g.text(Math.ceil(R.left), mid + w / 2 - 1, 2, { align: "right" });
  }
  else if (!last) g.text(clock(R.left), mid, 2, { color: PAPER, align: "center" });
  g.rect(147, 5, 3, 8, PAPER); g.rect(152, 5, 3, 8, PAPER);
}
function foot(g) {
  var y = H - FOOT, R = S.run, i, me = R.me;
  g.rect(0, y, W, FOOT, INK);
  /* the box, a place for each order it holds; the bigger it is, the closer they stand */
  var n = R.size, thin = n > 6, wide = thin ? 6 : 8;
  for (i = 0; i < n; i++) {
    var o = me.bag[i], x = thin ? 3 + i * 8 : 5 + i * (n > 5 ? 10 : 12);
    g.sprite(ART[(o ? "bag" : "slot") + (thin ? 8 : "")], x, y + 4, o && o.junk ? { map: [0, 1, 2, 2] } : undefined);
    if (o) { var k = LoGame.clamp((o.due - R.t) / o.limit, 0, 1); g.rect(x, y + 14, wide, 2, DARK); g.rect(x, y + 14, Math.round(wide * k), 2, PAPER); }
  }
  /* the platform's rating: three junk orders fill it, and a gold one comes */
  if (R.day.junk) for (i = 0; i < CK.TUNE.full; i++) g.sprite(i < R.rating || (S.rated > 0 && Math.floor(game.time * 8) % 2) ? ART.pip : ART.pip0, 68 + i * 9, y + 5);
  if (R.wave > 0 && S.phase !== "over") {
    /* the bar of an open road: the street is yours until it runs out */
    g.rect(95, y + 1, 65, 18, Math.floor(game.time * 6) % 2 ? PAPER : MID); g.text(WORDS.wave, 128, y + 2, { align: "center" });
    g.rect(95, y + 17, 65, 3, DARK); g.rect(95, y + 17, Math.round(65 * R.wave / CK.TUNE.wave), 3, PAPER);
  } else if (me.chain > 1 && S.chainT > 0) {
    g.text(WORDS.run + " " + me.chain, 155, y + 2, { color: PAPER, align: "right" });
    g.rect(115, y + 17, 40, 2, DARK); g.rect(115, y + 17, Math.round(40 * S.chainT / S.run.chain), 2, PAPER);
  } else if (S.phase === "ride" && S.t > 6 && S.t < 60 && !S.braked && !R.day.junk) g.text(keyed ? WORDS.holdKey : WORDS.hold, 155, y + 4, { color: MID, align: "right" });
}
function shade(g) { g.dither(0, TOP, W, CK.GUOMAO.h, INK, 2); }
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
  var x, R = S.run, at = R.G.map.place, long = S.trip && g.measure(TRIP.called(g, 120)) > 60, ink = long ? function () { g.text(TRIP.called(g, 120), 80, 40, { align: "center" }); } : big(g, S.trip ? S.trip.name : T({ zh: at[0], en: at[1] }), 33, INK);
  hud(g);
  g.window(16, 26, 128, 96); ink();
  /* today, and who else rides */
  if (S.trip) TRIP.card(g); else { g.text(CK.FIRST + R.day.year + "  " + WORDS.day.replace("{n}", S.day), 26, 90); g.text(T({ zh: at[2], en: at[3] }), 26, 104); }
  R.rivals.forEach(function (m, i) { var s = ART["side" + WHO[m.who].art]; g.sprite(s, 124 - i * 17, 118 - s.h, { flip: true }); });
  /* the whole game in one picture: food, then a door */
  var bob = Math.floor(game.time * 3) % 2;
  if (!R.day.price) g.sprite(ART.order, 45, 68 + bob); else if (!R.day.junk) bubble(g, { pay: 8 }, 51, 68 + bob); else { bubble(g, { pay: 1, junk: true }, 34, 68 + bob); if (R.day.nag && Math.floor(game.time) % 2) bubble(g, { pay: 12, nag: true }, 54, 68 + bob); else bubble(g, { pay: 20, gold: true }, 54, 68 + bob); }
  for (x = 0; x < 6; x++) g.rect(63 + x * 5 + Math.floor(game.time * 8) % 5, 76, 2, 2, DARK); g.sprite(ART.home, 99, 68);
  slider(g);
  if (keyed && !(S.trip && S.toast)) { g.rect(0, 0, W, TOP, PAPER); g.text(WORDS.keys, 80, 2, { align: "center" }); }
  tag(g, S.show[0].x + 6, S.show[0].y + TOP - 36, WORDS.you, true);
}
function slider(g) {
  var L = S.slide, t = TRACK, shut = !L.held && !L.auto && L.x === 0, i, x;
  /* left alone, the bike tugs at the lead now and then; a tap gets the same answer, stronger */
  var hop = L.hop > 0 ? Math.abs(Math.sin(L.hop * Math.PI * 4)) * 14 * L.hop * 2 : shut && game.time % 2.4 < 0.4 ? Math.sin(game.time % 2.4 / 0.4 * Math.PI) * 5 : 0;
  var kx = t[0] + 2 + Math.round(L.x * RUN + hop), end = t[0] + t[2] - 2;
  g.window(t[0] - 4, t[1] - 4, t[2] + 8, t[3] + 8);
  g.rect(t[0], t[1], t[2], t[3], INK); g.rect(t[0] + 1, t[1] + 1, t[2] - 2, t[3] - 2, DARK);
  /* the road ahead of the bike runs to the end; behind it the throttle is open */
  g.clip(kx + KNOB, t[1] + 1, Math.max(0, end - kx - KNOB), t[3] - 2);
  g.text(WORDS.go, (t[0] + KNOB + end - 10) / 2, t[1] + 9, { align: "center", color: PAPER });
  for (i = 0; i < 3; i++) for (x = 0; x < 5; x++) g.rect(end - 17 + i * 5 + (x < 3 ? x : 4 - x), t[1] + 11 + x * 2, 2, 2, Math.floor(game.time * 6) % 4 === i ? PAPER : MID);
  g.clip(t[0] + 1, t[1] + 1, Math.max(0, kx - t[0] - 1), t[3] - 2);
  g.rect(t[0] + 1, t[1] + 1, t[2], t[3], MID);
  for (x = t[0] - 8 - Math.floor(game.time * 60) % 8; x < kx; x += 8) g.rect(x + 8, t[1] + 9 + (x & 8 ? 0 : 9), 5, 2, DARK);
  g.clip();
  var shiver = L.x > 0.05 ? Math.floor(game.time * 24) % 2 : 0, b = ART.bike;
  g.rect(kx, t[1] + 2, KNOB, t[3] - 4, PAPER); g.frame(kx, t[1] + 2, KNOB, t[3] - 4, INK);
  g.sprite(b, kx + (KNOB - b.w >> 1), t[1] + 2 + (t[3] - 4 - b.h >> 1) - shiver);
}
/* everyone who rode, most money first */
function podium(g) {
  riders().sort(function (p, q) { return q.earn - p.earn || (p === S.run.me ? -1 : 1); }).forEach(function (m, i, list) {
    var mine = m === S.run.me, s = mine ? boxed("side") : ART["side" + WHO[m.who].art], w = 38, x = 80 - list.length * w / 2 + i * w;
    if (mine) g.rect(x, 20, w, 21, MID);
    g.sprite(s, x + 2, 39 - s.h); g.text(m.earn, x + w - 2, 27, { align: "right" }); if (!i && S.run.me.earn !== S.run.best().earn) g.sprite(ART.king, x + w - 11, 22);
  });
}
/* the evening's bill: who was king, then every line of the day, what came in and what went out, and what is left */
function over(g) {
  if (S.endT < 0.5) return;
  var R = S.run, a = R.me.earn, top = R.best(), B = S.bill, all = B.inn.concat(B.out), full = all.length > 10, step = full ? 12 : Math.min(14, Math.floor(125 / all.length)), y = full ? 42 : 45;      /* eleven lines, on a day that had everything */
  g.rect(0, 0, W, H, PAPER);
  g.rect(0, 0, W, TOP, INK); g.text(S.won && SAVE.wins % 5 === 0 ? WORDS.king.replace("{n}", SAVE.wins) : S.won ? WORDS.win : a === top.earn ? WORDS.tie : WORDS.lose.replace("{n}", WHO[top.who].name), 80, 2, { align: "center", color: PAPER });
  podium(g);
  g.rect(6, 42, 148, 1, INK);
  all.forEach(function (r, i) {
    if (i >= S.lines) return;
    var out = i >= B.inn.length, t = T(BILL[r.id === "bike" && S.own ? "own" : r.id]).replace("{n}", r.k), at = y + i * step + (out ? 2 : 0);
    if (i === B.inn.length) for (var k = 6; k < 154; k += 4) g.rect(k, at - 1, 2, 1, INK);
    g.text(t, 8, at, { color: out ? DARK : INK }); g.text((out ? "-" : "+") + r.n, 152, at, { align: "right", color: out ? DARK : INK });
  });
  if (S.lines > all.length) { g.rect(4, full ? 177 : 174, 152, 16, INK); g.text(T(B.total < 0 ? BILL.minus : BILL.total), 9, full ? 178 : 175, { color: PAPER }); g.text(WORDS.cash + Math.abs(B.total), 151, full ? 178 : 175, { align: "right", color: PAPER }); }
  key(g, OVER_AGAIN, WORDS.home, S.endT > 1);
}
/* the year's end, like the evening's bill: ten days, what a year of them puts by, what the house took, what is left; then what is older or dearer */
function ledger(g) {
  var L = SAVE.last, all = accounts(L), step = Math.min(15, Math.floor(150 / all.length)), y = 26;
  g.rect(0, 0, W, H, PAPER); g.rect(0, 0, W, TOP, INK);
  g.text(L.open ? T(YEAREND.open) : L.turn < CK.YEARS.length ? T(YEAREND.title).replace("{n}", CK.FIRST + L.turn) : T(YEAREND.again), 80, 2, { align: "center", color: PAPER });
  all.forEach(function (r, i) {
    var at = y + i * step, k; if (i >= S.lines) return;
    if (!r) { for (k = 6; k < 154; k += 4) g.rect(k, at + 6, 2, 1, INK); return; }
    var sum = r[0] === T(YEAREND.add) || r[0] === T(YEAREND.left); if (sum) g.rect(4, at - 1, 152, step, MID);
    g.text(r[0], 8, at, { color: r[2] ? DARK : INK }); g.text(r[1], 152, at, { align: "right", color: r[2] ? DARK : INK });
  });
  key(g, PAY, L.built.length ? T(YEAREND.see) : WORDS.read, S.lines >= all.length);
}
/* the account of all the years, and the two of you at the gate become one line under it */
/* `lines` of it so far; `bare`: inside the film, with nothing to press */
function total(g, lines, bare) {
  var all = whole(), i, y;
  g.rect(0, 0, W, H, PAPER); g.rect(0, 0, W, TOP, INK); g.text(T(SAVE.sum.from > 1 ? THEEND.since : THEEND.title).replace("{n}", SAVE.sum.from), 80, 2, { align: "center", color: PAPER });
  for (i = 0; i < all.length && i < lines; i++) { y = bare ? 26 + i * 18 : 22 + i * 13; if (i % 2 === 0) g.rect(4, y - (bare ? 2 : 0), 152, bare ? 18 : 13, MID); g.text(all[i][0], 8, y); g.text(all[i][1], 152, y, { align: "right" }); }
  if (bare) return;
  if (lines > all.length) { g.text(T(THEEND.road), 80, 157, { align: "center" }); g.text(T(S.fin ? THEEND.home : THEEND.you), 80, 172, { align: "center" }); }
  key(g, REEL, T(FILM.words.again), S.pick === 1); key(g, OUT, T(FILM.words.out), !S.pick && lines > all.length);
}
/* one step of the house, as it stands now */
function built(g) {
  var L = SAVE.last, k = L.built[S.step - 1], h = CK.HOUSE[k], t = WISH[h.id];
  g.clip(0, SCENE.y, W, SCENE.h); country(g, SAVE.goal, k + 1, false); g.clip();
  g.rect(0, 0, W, TOP, INK); g.text(T(YEAREND.paid).replace("{n}", h.price), 80, 2, { align: "center", color: PAPER });
  g.rect(0, 126, W, 94, PAPER); g.rect(0, 126, W, 1, INK);
  g.text(T(t[0]), 80, 135, { align: "center" }); g.text(T(t[2]), 80, 151, { align: "center", color: DARK });
  for (var i = 0; i < CK.HOUSE.length; i++) g.rect(41 + i * 13, 173, 11, 5, i <= k ? INK : MID);
  key(g, PAY, WORDS.good, true);
}
/* a year begins: its number, what happened, and what that does to your day */
function page(g) {
  var n = CK.year(SAVE.day), Y = YEARS[n], ink, i, x;
  g.rect(0, 0, W, H, PAPER); ink = big(g, String(CK.FIRST + n), 30, INK); g.rect(0, 0, W, H, PAPER); ink();
  g.rect(0, 0, W, TOP, INK); g.text(WORDS.day.replace("{n}", SAVE.day), 80, 2, { align: "center", color: PAPER });
  g.rect(10, 64, 140, 2, INK); g.rect(10, 67, 140, 1, INK);
  Y.news.forEach(function (t, i) { g.text(T(t), 80, 76 + i * 16, { align: "center" }); });
  g.rect(10, 113, 140, 1, INK);
  g.text(WORDS.does, 80, 119, { align: "center", color: DARK }); g.text(T(Y.does), 80, 134, { align: "center" });
  /* the road goes on */
  g.rect(0, 174, W, 9, MID); g.rect(0, 174, W, 1, INK); g.rect(0, 183, W, 1, INK); for (i = 0; i < 11; i++) g.rect(i * 16 - Math.floor(game.time * 40) % 16, 178, 7, 1, DARK);
  x = 72; g.sprite(ART.side, x, 178 - ART.side.h - Math.floor(game.time * 8) % 2);
  key(g, PAY, WORDS.read, keyed || S.press === 9);
}
/* one breath is a pixel of blanket */
function you(g, up) {
  var x, h, glow = Math.floor(game.time * 1.7) % 4 ? PAPER : MID, hill = [6, 8, 9, 9, 9, 9, 8, 8, 7, 7, 7, 7, 7, 8, 9, 10, 10, 9, 8, 7, 6, 6, 7, 7, 6];
  /* the head, face up: hair on the pillow, a nose, an eye on the phone */
  g.circle(16, 52, 5, INK, true); g.circle(16, 52, 4, PAPER, true); g.rect(12, 50, 3, 6, INK); g.rect(13, 48, 3, 2, INK); g.rect(18, 46, 2, 2, INK); g.rect(18, 47, 1, 1, PAPER); g.rect(17, 50, 2, 1, INK);
  /* the blanket: chest, knees, feet, and its turned-down edge */
  for (x = 0; x < hill.length; x++) { h = hill[x] + (x > 1 && x < 9 ? up : 0); g.rect(22 + x, 57 - h, 1, h, INK); if (x && x < hill.length - 1) g.rect(22 + x, 58 - h, 1, h - 2, x < 4 ? PAPER : (x + 57 - h) % 6 === 0 ? DARK : MID); }
  /* an arm out of it, and the phone over the face */
  for (x = 0; x < 9; x++) g.rect(25 - (x >> 1), 49 - up - x, 4, 2, INK);
  for (x = 0; x < 9; x++) g.rect(26 - (x >> 1), 49 - up - x, 2, 1, PAPER);
  g.rect(16, 34, 8, 11, INK); g.rect(17, 35, 6, 8, glow); g.rect(19, 43, 2, 1, MID);
}
/* the rented room: one bulb, a bed, a table, and the bike indoors because outside it would be gone by morning */
function home(g) {
  var i, G = SAVE.gear, x, y;
  g.rect(0, 0, W, TOP, S.toast ? PAPER : INK);
  if (S.toast) g.text(S.toast.text, 80, 2, { align: "center" });
  else { g.text(WORDS.day.replace("{n}", S.day), 4, 2, { color: PAPER }); if (SAVE.wins) { x = 66; g.sprite(ART.king, x, 6, { color: PAPER }); g.text(SAVE.wins, x + 11, 2, { color: PAPER }); } g.text(WORDS.cash + SAVE.cash, 156, 2, { align: "right", color: PAPER }); }
  /* wall and floor */
  g.rect(0, 18, W, 48, DARK); g.rect(0, 66, W, 18, MID); g.rect(0, 65, W, 1, INK); for (x = 9; x < W; x += 22) g.rect(x, 66, 1, 18, DARK);
  /* the window: other people's lights */
  g.rect(56, 23, 34, 24, INK); g.rect(58, 25, 30, 20, INK); for (i = 0; i < 14; i++) { x = 59 + (i * 11) % 28; y = 32 + (i * 7) % 12; g.rect(x, y, 2, 2, (i * 5 + Math.floor(game.time / 3)) % 4 ? DARK : MID); } g.rect(80, 27, 3, 3, MID); g.rect(72, 25, 1, 20, DARK); g.rect(54, 47, 38, 2, INK);
  /* the bulb, the only paper that is not yours */
  g.rect(99, 18, 1, 6, INK); g.rect(97, 24, 5, 3, INK); g.rect(97, 27, 5, 4, PAPER); g.rect(98, 31, 3, 1, PAPER);
  /* the bed, and you in it, as long as the bed: a head on the pillow, the blanket over the rest, and the phone held up */
  g.rect(3, 56, 46, 6, INK); g.rect(4, 57, 44, 4, MID); g.rect(3, 62, 46, 10, INK); g.rect(4, 63, 44, 7, DARK); g.rect(5, 52, 10, 5, INK); g.rect(6, 53, 8, 3, MID); g.rect(5, 72, 3, 5, INK); g.rect(44, 72, 3, 5, INK);
  you(g, Math.floor(game.time * 0.8) % 2);
  /* the hearts you send the livestream; the table, with dinner and a mug */
  if (G.mood) { y = Math.floor(game.time * 9) % 12; g.rect(27, 40 - y, 2, 2, PAPER); g.rect(31, 36 - (y + 5) % 12, 2, 2, PAPER); }
  g.rect(56, 62, 34, 3, INK); g.rect(58, 65, 3, 13, INK); g.rect(85, 65, 3, 13, INK);
  if (G.food) g.sprite(ART.food, 56, 54);
  g.rect(76, 56, 7, 7, INK); g.rect(77, 57, 5, 5, MID); g.rect(83, 58, 2, 3, INK);
  /* the bike, twice its size, with what you put on it */
  var b = boxed("bike"), high = 81 - b.h * 2; for (y = 0; y < b.h; y++) for (x = 0; x < b.w; x++) { i = b.px[y * b.w + x]; if (i < 4) g.rect(106 + x * 2, high + y * 2, 2, 2, i); }
  if (G.helmet) g.sprite(ART.helmet, 109, high - 5); if (G.guard) { g.rect(142, 62, 4, 16, INK); g.rect(143, 63, 2, 14, PAPER); }
  /* the shelf */
  THINGS.forEach(function (w, i) {
    var t = tile(i), have = G[w], price = CK.price(w, have, SAVE.day), can = price && price <= SAVE.cash, lit = S.bought && S.bought.t > 0.7 && S.bought.what === w, say = words(w, have), n = CK.SHOP[w].price.length, k;
    g.rect(t[0], t[1], t[2], t[3], lit || can ? PAPER : MID); g.frame(t[0], t[1], t[2], t[3], S.sel === i || S.press === i ? INK : DARK); if (S.sel === i) g.frame(t[0] + 1, t[1] + 1, t[2] - 2, t[3] - 2, INK);
    g.text(say[0], t[0] + 4, t[1] + 1); g.text(price ? WORDS.cash + price : WORDS.max, t[0] + t[2] - 3, t[1] + 1, { align: "right", color: can || !price ? INK : DARK });
    g.text(w === "box" && !price ? say[4] : say[1], t[0] + 4, t[1] + 12, { color: DARK });
    for (k = 0; k < n; k++) { g.rect(t[0] + t[2] - 2 - 3 * (n - k), t[1] + 16, 2, 7, k < have ? INK : lit || can ? MID : DARK); }
  });
  /* what it cost comes off the shelf */
  if (S.bought) { var b2 = tile(THINGS.indexOf(S.bought.what)), off = "-" + WORDS.cash + S.bought.n, wide = g.measure(off) + 6; y = b2[1] + 9 - Math.round((1.1 - S.bought.t) * 12); g.rect(b2[0] + b2[2] - wide - 2, y, wide, 15, INK); g.text(off, b2[0] + b2[2] - 5, y + 1, { align: "right", color: PAPER }); }
  /* the wish that is next, with a bar that fills; bright once the money is there */
  var w = next(), can = canPay();
  g.rect(WISHES[0], WISHES[1], WISHES[2], WISHES[3], can && Math.floor(game.time * 2) % 4 ? PAPER : MID); edge(g, WISHES, SPOTS + 1);
  g.text(w ? WORDS.wish : WORDS.all, WISHES[0] + 38, WISHES[1] + 3, { align: "center" }); g.rect(WISHES[0] + 6, WISHES[1] + 18, 65, 3, DARK); g.rect(WISHES[0] + 6, WISHES[1] + 18, w ? Math.floor(65 * Math.min(1, SAVE.cash / w.price)) : 65, 3, INK);
  g.rect(GO[0], GO[1], GO[2], GO[3], PAPER); edge(g, GO, SPOTS);
  g.text(WORDS.out.replace("{n}", S.day), 80, GO[1] + 6, { align: "center" });
}
function edge(g, b, i) { g.frame(b[0], b[1], b[2], b[3], INK); if (S.sel === i || S.press === i) g.frame(b[0] + 2, b[1] + 2, b[2] - 4, b[3] - 4, INK); }
function wishes(g) {
  var n = SAVE.goal, w = S.fresh ? CK.GOALS[n - 1] : next(), t = WISH[w ? w.id : "all"], have = w ? Math.min(1, SAVE.cash / w.price) : 1, wait = w && !S.fresh && w.id === "home" && SAVE.house < CK.HOUSE.length;
  scene(g, n, S.fresh, SAVE.house);
  g.rect(0, 0, W, TOP, INK); g.text(WORDS.book + SAVE.book, 4, 2, { color: PAPER }); g.text(WORDS.cash + SAVE.cash, 156, 2, { align: "right", color: PAPER });
  g.rect(0, 126, W, 94, PAPER); g.rect(0, 126, W, 1, INK);
  g.text(T(t[0]).replace("{n}", w ? w.nth : ""), 80, 131, { align: "center" });
  g.text(wait ? WORDS.wait.replace("{n}", SAVE.house) : T(S.fresh ? w.nth ? TALK[w.nth - 1] : t[2] : t[1]), 80, 146, { align: "center", color: S.fresh ? INK : DARK });
  if (S.fresh) {
    g.text(WORDS.paid.replace("{n}", w.price).replace("{m}", SAVE.cash), 80, 161, { align: "center", color: DARK });
    if (CK.prize(n) > CK.prize(n - 1)) g.text(WORDS.more.replace("{n}", CK.prize(n)), 80, 175, { align: "center", color: DARK });
  } else if (w) { g.frame(16, 163, 128, 7, INK); g.rect(18, 165, Math.floor(124 * have), 3, INK); g.text(WORDS.cash + SAVE.cash + " / " + w.price, 80, 173, { align: "center" }); }
  g.rect(PAY[0], PAY[1], PAY[2], PAY[3], S.fresh || canPay() || !w ? PAPER : MID); g.frame(PAY[0], PAY[1], PAY[2], PAY[3], INK); if (S.press === 9 || keyed) g.frame(PAY[0] + 2, PAY[1] + 2, PAY[2] - 4, PAY[3] - 4, INK);
  g.text(S.fresh || !w ? WORDS.good : canPay() ? WORDS.pay.replace("{n}", w.price) : WORDS.back, 80, PAY[1] + 6, { align: "center" });
}

/* ---- above and below the street: roofs under the sky, and your own handlebar with a speedometer ---- */
function paintBands(s, st) {
  var i, y, w = st.w, top = st.y, foot = st.y + st.worldH, room = st.h - foot, v = S && S.phase === "ride" ? S.run.me.v : 0;
  s.clear(INK); if (S && S.phase === "film") return;       /* the lights are out */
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
/* money that comes into the book in one go, and what the house makes of it at once */
function opened(moved, past) {
  var L = { open: 1, moved: moved, past: past, built: [], from: SAVE.house }; SAVE.book += moved + past;
  while (SAVE.house < CK.HOUSE.length && SAVE.book >= CK.HOUSE[SAVE.house].price) { SAVE.book -= CK.HOUSE[SAVE.house].price; L.built.push(SAVE.house++); }
  L.left = SAVE.book; return L;
}
game.start("street"); TRIP.load();
/* the days come back from the last visit; a run already under way keeps its own */
Promise.resolve(game.load("save")).then(function (d) {
  /* the first visit leaves a save behind at once: a backup, or a command in the Terminal, then finds one to work on */
  if (!d) { keep(); return; }
  if (!(d.v >= 1)) return;
  if (d.v > 4) { newer = true; return; }
  function n(v, top) { return LoGame.clamp(Math.floor(v) || 0, 0, top); }
  /* until 0.19.0 every box held five and was not for sale: whoever rode then keeps that one, paid */
  var older = !d.gear || d.gear.box == null; SAVE.gear.box = 1;
  SAVE.sum.from = SAVE.day = Math.max(1, n(d.day, 99999));
  if (d.v > 3 && d.sum) ["from", "orders", "km", "earned", "cut", "crashes", "doctor"].forEach(function (k) { SAVE.sum[k] = LoGame.clamp(+d.sum[k] || 0, k === "from" ? 1 : 0, 1e9); });
  if (d.v < 3) {
    /* the two shapes before there was money to keep: best days, in orders and then in yuan. They become the first savings */
    var best = (Array.isArray(d.best) ? d.best : []).map(function (v, i) { return d.v > 1 ? n(v, 999) : i ? 0 : n(v, 99) * 5; });       /* an order paid 5 then */
    SAVE.day = d.v === 1 ? (d.day > 1 ? 2 : 1) : LoGame.clamp(Math.floor(d.day) || 1, 1, 4) + (d.king ? 1 : 0);
    best.forEach(function (v) { SAVE.cash += v; SAVE.best = Math.max(SAVE.best, v); });
  } else {
    SAVE.day = Math.max(1, n(d.day, 99999)); SAVE.cash = n(d.cash, 9999999); SAVE.wins = n(d.wins, 99999); SAVE.best = n(d.best, 99999); SAVE.goal = n(d.goal, d.v > 3 ? CK.GOALS.length : 19); SAVE.year = typeof d.year === "number" ? LoGame.clamp(Math.floor(d.year), -1, CK.YEARS.length - 1) : -1; SAVE.heat = LoGame.clamp(Math.floor(d.heat) || 0, CK.HEAT[0], CK.HEAT[1]);
    THINGS.forEach(function (w) { SAVE.gear[w] = n(d.gear && d.gear[w], CK.SHOP[w].price.length); });
    if (older) SAVE.gear.box = 1;
    if (d.v > 3) {
      SAVE.book = n(d.book, 9999999); SAVE.house = n(d.house, CK.HOUSE.length); SAVE.tens = LoGame.clamp(Math.floor(d.tens) || 0, -99999, 99999); SAVE.own = !!d.own;
      var L = d.last; if (L && Array.isArray(L.built) && L.built.every(function (k) { return CK.HOUSE[k]; }) && (L.open || L.food && L.rent)) SAVE.last = L;
    } else {
      /* before there was a bankbook the house was the last six wishes, and all the money was in one pocket: the steps stay paid,
         what is too much for a pocket goes into the book, and so do the years already ridden. The page says so */
      SAVE.own = SAVE.gear.motor >= 4; SAVE.tens = 250 * ((SAVE.day - 1) % CK.YEAR);
      if (SAVE.goal > CK.LOVE) { SAVE.house = Math.min(CK.HOUSE.length, SAVE.goal - CK.LOVE); SAVE.goal = SAVE.goal > 18 ? CK.GOALS.length : CK.LOVE; }
      var spent = CK.HOUSE.slice(0, SAVE.house).reduce(function (a, h) { return a + h.price; }, 0), moved = SAVE.cash > 6000 ? SAVE.cash - 3000 : 0, past = Math.max(0, 36000 * CK.turn(SAVE.day) - spent);
      if (moved || past) { SAVE.cash -= moved; SAVE.last = opened(moved, past); }
      keep();       /* in the new shape at once: the Terminal works on what is stored */
    }
    if (inLove()) SAVE.gear.mood = 1; SAVE.film = d.film ? 1 : 0; SAVE.quiet = d.quiet ? 1 : 0;
    /* what a cheat set: it holds until it is set back to off */
    var q = d.test || {}, map = String(q.map).toUpperCase();
    SAVE.test = { map: CK.TOWNS.some(function (t) { return t[0] === map; }) ? map : "", kind: MOODS.indexOf(q.kind) >= 0 ? q.kind : "", secs: q.secs >= 5 && q.secs < CK.TUNE.time ? Math.floor(q.secs) : 0 };
    if (q.film) { asked = true; keep(); }
    if (q.year >= CK.FIRST && q.year < CK.FIRST + CK.YEARS.length) { SAVE.day = (Math.floor(q.year) - CK.FIRST) * CK.YEAR + 1; SAVE.year = Math.floor(q.year) - CK.FIRST - 1; SAVE.tens = SAVE.book = SAVE.house = 0; opened(0, 36000 * (SAVE.year + 1)); SAVE.last = null; keep(); }
  }
  if (titleMenu) titleMenu.set({ note: titleNote() });
  if (S.trip) return;           /* already riding elsewhere */
  if (S.phase === "ready" && (SAVE.day > 1 || SAVE.cash || asked)) goHome(); else if (S.phase === "ready" && SAVE.test) fresh();
}).catch(function () { /* an unreadable save: day one, and it is written over at the next result */ });
