/* 牧场 / Ranch — the rules without the screen.
   Time is real time: the pasture keeps living while the app is closed, in hour-long catch-up steps.
   Nothing dies and there is no score; neglect shows as thin grass, weeds and a low trough, and the
   animals move slower. Which species there are is not written here: they are the entries of 16-kinds.js (DF.KINDS). */
var DF = (typeof DF !== "undefined" && DF) || {};

DF.PAPER = 0;
DF.MID = 1;
DF.DARK = 2;
DF.INK = 3;
DF.RGB = ["#a3ad7e", "#7d8a58", "#4a5a32", "#1f2a14"];
DF.RGB32 = DF.RGB.map(function (h) {
  var n = parseInt(h.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255)) >>> 0;
});

DF.LANG = (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh";
DF.T = {
  zh: {
    title: "牧场",
    open: "看牧场", help: "养法", select: "选 · A 确定",
    day: "第 {n} 天", hud: "{d}天 {n}头", count: "{n} 头", none: "没养",
    time: { auto: "自动", day: "白天", night: "夜晚" },
    timeSay: { auto: "时辰：跟着天色走", day: "时辰：一直是白天", night: "时辰：天黑了" },
    feed: "喂草", water: "浇水", weed: "除草", arrange: "布景", add: "选畜",
    fed: "撒了一捆干草", tooMuchFood: "先让它们吃完", fullWater: "水草都够，不用浇",
    watered: "浇了水，草更绿了", weeded: "杂草拔干净了", cleanWeeds: "地里没什么杂草",
    clap: "轻点，会吓着它们", hint: "点草地撒草，点篱笆拍一下",
    herdTitle: "选畜", herdFull: "牧场挤不下了", herdApart: "和{name}合不来", done: "好了", more: "下一页",
    flower: "野花", bush: "灌木", haystack: "草垛", removePlant: "拔掉", finish: "完成",
    plantPick: "{name}：点草地种下", planted: "种好了", removed: "拔掉一株", plantFull: "最多种五株", plantNone: "牧场没有布景了",
    howTitle: "养法",
    how: ["点草地撒草，点篱笆会躲", "顶上换时辰，点水槽浇水", "草稀浇水，杂草多除草", "按真时间长大，不会死", "关掉以后，它们照常过"],
    gotIt: "知道了", tip: "点草地就能撒草",
    away: "你不在的 {dur}", hours: "{n} 小时", days: "{n} 天",
    awayLush: "草场还绿着", awaySame: "草场还够吃", awayDry: "草场有点稀了", awayWater: "水槽快见底了", awayWeeds: "地里起了杂草", awayGrow: "{name}长大了",
    readErr: "存档读不出来，这次先不存"
  },
  en: {
    title: "RANCH",
    open: "VISIT", help: "CARE", select: "A SELECT",
    day: "DAY {n}", hud: "D{d} {n} HEAD", count: "{n}", none: "0",
    time: { auto: "AUTO", day: "DAY", night: "NIGHT" },
    timeSay: { auto: "Hours: follow the sky", day: "Hours: always day", night: "Hours: night now" },
    feed: "HAY", water: "WELL", weed: "HOE", arrange: "DECO", add: "HERD",
    fed: "A bundle of hay", tooMuchFood: "Let them finish first", fullWater: "Grass and water are fine",
    watered: "Watered the field", weeded: "Weeds pulled", cleanWeeds: "No weeds to pull",
    clap: "Easy, that spooks them", hint: "Grass: hay. Fence: clap",
    herdTitle: "HERD", herdFull: "No room for more", herdApart: "Foe: {name}", done: "DONE", more: "NEXT",
    flower: "ROSE", bush: "BUSH", haystack: "HAY", removePlant: "PULL", finish: "DONE",
    plantPick: "{name}: tap the grass", planted: "Planted", removed: "Pulled one out", plantFull: "Five at most", plantNone: "Nothing to pull",
    howTitle: "CARE",
    how: ["Grass: hay. Fence: clap", "Top: hours; trough: water", "Dry? Water. Weedy? Pull", "They grow and never die", "They live on while away"],
    gotIt: "GOT IT", tip: "Tap the grass to drop hay",
    away: "AWAY {dur}", hours: "{n} h", days: "{n} days",
    awayLush: "The grass is green", awaySame: "Still enough grass", awayDry: "The grass thinned", awayWater: "The trough is low", awayWeeds: "Weeds came up", awayGrow: "{name} grew",
    readErr: "Unreadable save, kept"
  }
}[DF.LANG];

DF.fmt = function (s, v) {
  return String(s).replace(/\{(\w+)\}/g, function (_, k) { return v[k] === undefined ? "" : String(v[k]); });
};
DF.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
DF.rnd = Math.random;

var DAY = 864e5, HOUR = 36e5;
DF.VERSION = 1;
DF.ROOM = 24;              /* what one pasture holds, in the species' room units */
DF.PLANTS = ["flower", "bush", "haystack"];
DF.MAX_PLANTS = 5;
DF.MAX_FOOD = 24;
/* A pasture has a climate, and takes the species that belong in it. There is one so far. */
DF.PASTURES = { meadow: { climate: "temperate" } };

DF.kind = function (id) {
  for (var i = 0; i < DF.KINDS.length; i++) if (DF.KINDS[i].id === id) return DF.KINDS[i];
  return null;
};
/* the species this pasture can take */
DF.kindsFor = function (s) {
  var p = DF.PASTURES[s.pasture];
  return DF.KINDS.filter(function (k) { return k.pasture === "meadow" || (p && k.pasture === p.climate); });
};
DF.animalName = function (f) { return DF.kind(f.kind)[DF.LANG]; };
DF.plantName = function (id) { return DF.T[id]; };

DF.makeAnimal = function (kind) {
  return { id: 1 + Math.floor(DF.rnd() * 1e9), kind: kind, x: 0.16 + DF.rnd() * 0.68, y: 0.15 + DF.rnd() * 0.7, dir: DF.rnd() < 0.5 ? -1 : 1, age: 0, fed: 0.6, out: false };
};
/* those in the pasture; an animal taken out waits elsewhere, keeps growing and comes back as itself */
DF.living = function (s) { return s.animals.filter(function (f) { return !f.out; }); };
DF.load = function (s) { return DF.living(s).reduce(function (n, f) { return n + DF.kind(f.kind).room; }, 0); };

DF.fresh = function (now) {
  var s = {
    v: DF.VERSION, pasture: "meadow", t: now, born: now, days: 1, grass: 92, water: 96, weeds: 4, time: "auto",
    food: [], animals: [],
    plants: [{ kind: "flower", x: 0.16, growth: 0.80 }, { kind: "bush", x: 0.90, growth: 0.80 }]
  };
  [["cow", 1], ["sheep", 2], ["horse", 1], ["pig", 1], ["chicken", 2], ["duck", 2], ["rabbit", 1], ["dog", 1]].forEach(function (g) { DF.setCount(s, g[0], g[1]); });
  return s;
};

function num(v, d, a, b) { return typeof v === "number" && isFinite(v) ? DF.clamp(v, a, b) : d; }

/* A save survives updates and reinstalls; a newer format is refused, so it is never overwritten. */
DF.read = function (raw, now) {
  if (!raw || typeof raw !== "object") return { state: DF.fresh(now), err: null };
  if (typeof raw.v === "number" && raw.v > DF.VERSION) return { state: null, err: "newer" };
  var s = DF.fresh(now);
  s.t = num(raw.t, now, 0, now + 60000);
  s.born = num(raw.born, s.t, 0, s.t);
  s.grass = num(raw.grass, 92, 5, 100);
  s.water = num(raw.water, 96, 5, 100);
  s.weeds = num(raw.weeds, 4, 0, 100);
  s.time = raw.time === "day" || raw.time === "night" ? raw.time : "auto";
  if (raw.pasture && DF.PASTURES[raw.pasture]) s.pasture = raw.pasture;
  s.days = DF.dayOf(s, now);
  if (Array.isArray(raw.plants)) s.plants = raw.plants.filter(function (p) { return p && typeof p === "object"; }).slice(0, DF.MAX_PLANTS).map(function (p, i) {
    return { kind: DF.PLANTS.indexOf(p.kind) >= 0 ? p.kind : "flower", x: num(p.x, 0.12 + i * 0.19, 0.05, 0.95), growth: num(p.growth, 0.5, 0.2, 1) };
  });
  if (Array.isArray(raw.animals)) {
    s.animals = [];
    raw.animals.forEach(function (f) {
      if (!f || typeof f !== "object" || s.animals.length >= 200) return;
      if (!DF.kind(f.kind)) return;
      var o = DF.makeAnimal(f.kind);
      if (f.id > 0) o.id = Math.floor(f.id);
      o.x = num(f.x, o.x, 0, 1); o.y = num(f.y, o.y, 0, 1);
      o.dir = f.dir < 0 ? -1 : 1;
      o.age = num(f.age, 0, 0, 3650 * DAY);
      o.fed = num(f.fed, 0.6, 0, 1);
      o.out = f.out === true;
      s.animals.push(o);
    });
    DF.fit(s);
  }
  if (Array.isArray(raw.food)) s.food = raw.food.filter(function (p) { return p && typeof p === "object"; }).slice(0, DF.MAX_FOOD).map(function (p) {
    return { x: num(p.x, 0.5, 0.02, 0.98), y: num(p.y, 0.5, 0, 1), age: num(p.age, 0, 0, HOUR), sway: DF.rnd() * 6 };
  });
  return { state: s, err: null };
};
/* a save may hold more than the pasture does (rules change): the last to come wait outside */
DF.fit = function (s) {
  for (var i = s.animals.length - 1; i >= 0 && DF.load(s) > DF.ROOM; i--) s.animals[i].out = true;
};

DF.dayOf = function (s, now) { return Math.max(1, Math.floor((now - s.born) / DAY) + 1); };

/* the hours of the day: "auto" follows the phone's clock (day 6:00-19:00), or the player pins day or night */
DF.dayOn = function (s, at) {
  if (s.time !== "auto") return s.time === "day";
  var h = new Date(at === undefined ? s.t : at).getHours();
  return h >= 6 && h < 19;
};
DF.quality = function (s) { return DF.clamp((s.grass * 0.6 + s.water * 0.4) / 100, 0, 1); };
/* full size after twelve days in the pasture; a newcomer is already a young animal, not a speck. Only time counts. */
DF.size = function (f) { return 0.68 + 0.32 * Math.min(1, f.age / (12 * DAY)); };
DF.grown = function (f) { return f.age >= 12 * DAY ? 2 : (f.age >= 4 * DAY ? 1 : 0); };

/* one tuft of hay left to spoil sprouts this much weed */
var ROT = 0.6;

/* Advance the pasture to `now` in hour slices, so a long absence gets day and night right. Returns the lines to
   show after a long absence, or null. */
DF.simulate = function (s, now) {
  var ms = DF.clamp(now - s.t, 0, 14 * DAY);
  if (now < s.t - 60000) s.t = now;            /* the phone's clock went back: start counting again from here */
  if (ms < 1000) return null;
  var was = { grass: s.grass, water: s.water, weeds: s.weeds, grown: s.animals.map(DF.grown) };
  var home = DF.living(s), load = DF.load(s) / DF.ROOM, i;
  for (var left = ms / HOUR; left > 1e-9;) {
    var h = Math.min(1, left);
    left -= h;
    var on = DF.dayOn(s, now - left * HOUR), full = 0;
    for (i = 0; i < s.animals.length; i++) {
      var f = s.animals[i];
      f.age += h * HOUR;
      f.fed = DF.clamp(f.fed - 0.015 * h, 0, 1);
      if (!f.out && on && s.grass > 15) f.fed = Math.max(f.fed, Math.min(0.88, 0.34 + s.grass * 0.0052));
      if (f.out) f.fed = Math.max(f.fed, 0.6);
      if (!f.out && f.fed > 0.8) full++;
    }
    for (i = s.food.length - 1; i >= 0; i--) {
      s.food[i].age += h * HOUR;
      if (s.food[i].age > 4 * HOUR) { s.food.splice(i, 1); s.weeds = Math.min(100, s.weeds + ROT); }
    }
    /* the field regrows by day, and the herd grazes it down; weeds crowd the grass out */
    s.grass = DF.clamp(s.grass + (0.10 + (on ? 0.06 : 0) - 0.05 * load - 0.006 * s.weeds - 0.004 * full) * h, 5, 100);
    s.water = DF.clamp(s.water + (-0.30 - 0.10 * load - (on ? 0.06 : 0)) * h, 5, 100);
    s.weeds = DF.clamp(s.weeds + ((on ? 0.34 : 0.12) + (s.grass < 40 ? 0.15 : 0)) * h, 0, 100);
    s.plants.forEach(function (p) { p.growth = DF.clamp(p.growth + (on && s.grass > 25 ? 0.0018 : 0.0002) * h, 0.2, 1); });
  }
  s.t = now;
  s.days = DF.dayOf(s, now);
  if (ms < 6 * HOUR) return null;
  var T = DF.T, lines = [];
  lines.push(s.grass >= 60 ? T.awayLush : (was.grass - s.grass > 8 ? T.awayDry : T.awaySame));
  if (s.water < 40 && s.water < was.water - 8) lines.push(T.awayWater);
  if (s.weeds > 25 && s.weeds > was.weeds + 6) lines.push(T.awayWeeds);
  for (i = 0; i < s.animals.length; i++) if (!s.animals[i].out && DF.grown(s.animals[i]) > was.grown[i]) { lines.push(DF.fmt(T.awayGrow, { name: DF.animalName(s.animals[i]) })); break; }
  return { title: DF.fmt(T.away, { dur: ms >= 2 * DAY ? DF.fmt(T.days, { n: Math.round(ms / DAY) }) : DF.fmt(T.hours, { n: Math.round(ms / HOUR) }) }), lines: lines };
};

DF.count = function (s, kind) { return s.animals.filter(function (f) { return f.kind === kind && !f.out; }).length; };

/* Set one species to n animals. Those taken out wait and come back first; only then do new ones join. */
DF.setCount = function (s, kind, n) {
  var here = s.animals.filter(function (f) { return f.kind === kind && !f.out; });
  var away = s.animals.filter(function (f) { return f.kind === kind && f.out; });
  while (here.length > n) here.pop().out = true;
  while (here.length < n) {
    var f = away.shift();
    if (f) f.out = false; else { f = DF.makeAnimal(kind); s.animals.push(f); }
    here.push(f);
  }
};
/* The next group size for a species: "ok", or why it went back to none: "full" | "apart" (with whom).
   A tap always does something, so a full pasture can never lock a species in. */
DF.cycle = function (s, kind) {
  var K = DF.kind(kind), now = DF.count(s, kind), next = 0, i;
  for (i = 0; i < K.steps.length; i++) if (K.steps[i] > now) { next = K.steps[i]; break; }
  if (!next) { DF.setCount(s, kind, 0); return { ok: true, n: 0 }; }
  for (i = 0; i < DF.KINDS.length; i++) {
    var O = DF.KINDS[i];
    if (O !== K && DF.count(s, O.id) && (K.apart.indexOf(O.id) >= 0 || O.apart.indexOf(kind) >= 0)) return { ok: false, why: "apart", who: O, n: now };
  }
  if (DF.load(s) + (next - now) * K.room > DF.ROOM) { DF.setCount(s, kind, 0); return { ok: now > 0, why: "full", n: 0 }; }
  DF.setCount(s, kind, next);
  return { ok: true, n: next };
};

/* a bundle of hay dropped at (x, y), both 0..1 across and into the field */
DF.feed = function (s, x, y) {
  if (s.food.length + 4 > DF.MAX_FOOD) return false;
  for (var i = 0; i < 4; i++) s.food.push({ x: DF.clamp(x + (DF.rnd() - 0.5) * 0.10, 0.03, 0.97), y: DF.clamp(y + (DF.rnd() - 0.5) * 0.10, 0, 1), age: 0, sway: DF.rnd() * 6 });
  return true;
};
DF.rot = function (s) { s.weeds = Math.min(100, s.weeds + ROT); };
/* water the field: the trough fills and the grass greens up */
DF.water = function (s) {
  if (s.water > 94 && s.grass > 94) return false;
  s.water = DF.clamp(s.water + (100 - s.water) / 3 + 10, 0, 100);
  s.grass = DF.clamp(s.grass + 14, 0, 100);
  return true;
};
DF.weed = function (s) {
  if (s.weeds < 3) return false;
  s.weeds = Math.max(0, s.weeds - 60);
  return true;
};
/* plant near x, replacing the plant already there; "full" when there is no room for another */
DF.plant = function (s, kind, x) {
  var near = -1, best = 0.08, i, d;
  if (x === null) {
    /* by keys: the widest gap along the field */
    var gap = -1;
    for (var q = 0.08; q <= 0.92; q += 0.07) {
      d = 1;
      for (i = 0; i < s.plants.length; i++) d = Math.min(d, Math.abs(s.plants[i].x - q));
      if (d > gap + 1e-6) { gap = d; x = q; }
    }
  } else for (i = 0; i < s.plants.length; i++) { d = Math.abs(s.plants[i].x - x); if (d < best) { best = d; near = i; } }
  x = DF.clamp(x, 0.05, 0.95);
  if (near >= 0) { s.plants[near].kind = kind; s.plants[near].x = x; return "ok"; }
  if (s.plants.length >= DF.MAX_PLANTS) return "full";
  s.plants.push({ kind: kind, x: x, growth: 0.5 });
  return "ok";
};
DF.unplant = function (s, x) {
  if (!s.plants.length) return false;
  var at = s.plants.length - 1, best = 9;
  if (x !== null) for (var i = 0; i < s.plants.length; i++) { var d = Math.abs(s.plants[i].x - x); if (d < best) { best = d; at = i; } }
  s.plants.splice(at, 1);
  return true;
};
