/* 养鱼 / Fish Tank — the rules without the screen.
   Time is real time: the tank keeps living while the app is closed, in hour-long catch-up steps.
   Nothing dies and there is no score; neglect shows as cloudy water, algae and slow fish.
   Which species there are is not written here: they are the entries of 16-kinds.js (DF.KINDS). */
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
    title: "养鱼",
    open: "看缸", help: "养法", select: "选 · A 确定",
    day: "第 {n} 天", hud: "{d}天 {n}尾", count: "{n} 条", none: "没养",
    lamp: { auto: "自动", on: "开灯", off: "关灯" },
    lampSay: { auto: "灯：白天自动亮", on: "灯：一直开着", off: "灯：关了" },
    feed: "喂食", change: "换水", wipe: "擦缸", arrange: "布景", add: "选鱼",
    fed: "撒了一撮鱼食", tooMuchFood: "先让它们吃完", clear: "水还很清，不用换",
    changed: "换了三分之一的水", wiped: "玻璃擦亮了", clean: "玻璃本来就亮",
    knock: "轻点，会吓着鱼", hint: "点水面，喂一撮食",
    fishTitle: "选鱼", fishFull: "缸里挤不下了", fishApart: "和{name}合不来", done: "好了", more: "下一页",
    grass: "细草", fern: "蕨草", tall: "长叶", removePlant: "拔掉", finish: "完成",
    plantPick: "{name}：点缸底种下", planted: "种好了", removed: "拔掉一株", plantFull: "最多种五株", plantNone: "缸里没有草了",
    howTitle: "养法",
    how: ["点水面喂食，点灯换灯光", "点玻璃，近处的鱼会躲", "水浑了换水，起藻了擦缸", "按真时间长大，不会死", "关掉以后，它们照常过"],
    gotIt: "知道了", tip: "点水面就能喂食",
    away: "你不在的 {dur}", hours: "{n} 小时", days: "{n} 天",
    awayClear: "水还清", awaySame: "水还是有点浑", awayCloudy: "水浑了，鱼也懒了", awayAlgae: "玻璃起了藻", awayGrow: "{name}长大了",
    readErr: "存档读不出来，这次先不存"
  },
  en: {
    title: "FISH TANK",
    open: "TANK", help: "CARE", select: "A SELECT",
    day: "DAY {n}", hud: "D{d} {n} FISH", count: "{n}", none: "0",
    lamp: { auto: "AUTO", on: "ON", off: "OFF" },
    lampSay: { auto: "Lamp: on by day", on: "Lamp: always on", off: "Lamp: off" },
    feed: "FEED", change: "H2O", wipe: "WIPE", arrange: "DECO", add: "FISH",
    fed: "A pinch of food", tooMuchFood: "Let them finish first", clear: "Water is still clear",
    changed: "Changed a third", wiped: "The glass shines", clean: "Glass is clean",
    knock: "Easy, that scares them", hint: "Tap the surface to feed",
    fishTitle: "FISH", fishFull: "No room for more", fishApart: "Not w/ {name}", done: "DONE", more: "NEXT",
    grass: "REED", fern: "FERN", tall: "LEAF", removePlant: "PULL", finish: "DONE",
    plantPick: "{name}: tap the gravel", planted: "Planted", removed: "Pulled one out", plantFull: "Five plants at most", plantNone: "No plants left",
    howTitle: "CARE",
    how: ["Tap the surface to feed", "Tap the hood: lamp", "A knock scares fish near", "Cloudy? Change water", "Algae? Wipe the glass", "They live in real time"],
    gotIt: "GOT IT", tip: "Tap the surface to feed",
    away: "AWAY {dur}", hours: "{n} h", days: "{n} days",
    awayClear: "The water is clear", awaySame: "Water is still cloudy", awayCloudy: "The water clouded", awayAlgae: "Algae on the glass", awayGrow: "{name} grew",
    readErr: "Unreadable save, kept"
  }
}[DF.LANG];

DF.fmt = function (s, v) {
  return String(s).replace(/\{(\w+)\}/g, function (_, k) { return v[k] === undefined ? "" : String(v[k]); });
};
DF.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
DF.rnd = Math.random;

var DAY = 864e5, HOUR = 36e5;
DF.VERSION = 2;            /* the save's format; 1 was the preview's four invented fish */
DF.ROOM = 24;              /* what one tank holds, in the species' room units */
DF.PLANTS = ["grass", "fern", "tall"];
DF.MAX_PLANTS = 5;
DF.MAX_FOOD = 24;
/* A tank has a water, and takes the species that belong in it. There is one so far. */
DF.TANKS = { river: { water: "fresh", temp: 25 } };

DF.kind = function (id) {
  for (var i = 0; i < DF.KINDS.length; i++) if (DF.KINDS[i].id === id) return DF.KINDS[i];
  return null;
};
/* the species this tank can take: its water, and a temperature all of them stand */
DF.kindsFor = function (s) {
  var t = DF.TANKS[s.tank];
  return DF.KINDS.filter(function (k) { return k.water === t.water && t.temp >= k.temp[0] && t.temp <= k.temp[1]; });
};
DF.fishName = function (f) { return DF.kind(f.kind)[DF.LANG]; };
DF.plantName = function (id) { return DF.T[id]; };

DF.makeFish = function (kind) {
  return { id: 1 + Math.floor(DF.rnd() * 1e9), kind: kind, x: 0.15 + DF.rnd() * 0.7, y: DF.rnd(), dir: DF.rnd() < 0.5 ? -1 : 1, age: 0, fed: 0.6, out: false };
};
/* those in the tank; a fish taken out waits elsewhere, keeps growing and comes back as itself */
DF.living = function (s) { return s.fish.filter(function (f) { return !f.out; }); };
DF.load = function (s) { return DF.living(s).reduce(function (n, f) { return n + DF.kind(f.kind).room; }, 0); };

DF.fresh = function (now) {
  var s = {
    v: DF.VERSION, tank: "river", t: now, born: now, days: 1, water: 98, algae: 4, lamp: "auto",
    food: [], fish: [],
    plants: [{ kind: "grass", x: 0.20, growth: 0.80 }, { kind: "tall", x: 0.86, growth: 0.80 }]
  };
  [["neon", 6], ["betta", 1], ["panda", 3]].forEach(function (g) { DF.setCount(s, g[0], g[1]); });
  return s;
};

function num(v, d, a, b) { return typeof v === "number" && isFinite(v) ? DF.clamp(v, a, b) : d; }
/* the preview's invented fish become the real ones nearest to them; the schoolers bring company */
var OLD = { minnow: ["neon", 6], lantern: ["harlequin", 6], veil: ["betta", 1], whisker: ["panda", 3] };

/* A save survives updates and reinstalls; a newer format is refused, so it is never overwritten. */
DF.read = function (raw, now) {
  if (!raw || typeof raw !== "object") return { state: DF.fresh(now), err: null };
  if (typeof raw.v === "number" && raw.v > DF.VERSION) return { state: null, err: "newer" };
  var s = DF.fresh(now);
  s.t = num(raw.t, now, 0, now + 60000);
  s.born = num(raw.born, s.t, 0, s.t);
  s.water = num(raw.water, 98, 5, 100);
  s.algae = num(raw.algae, 4, 0, 100);
  s.lamp = raw.lamp === "on" || raw.lamp === "off" ? raw.lamp : "auto";
  if (raw.tank && DF.TANKS[raw.tank]) s.tank = raw.tank;
  s.days = DF.dayOf(s, now);
  if (Array.isArray(raw.plants)) s.plants = raw.plants.filter(function (p) { return p && typeof p === "object"; }).slice(0, DF.MAX_PLANTS).map(function (p, i) {
    return { kind: DF.PLANTS.indexOf(p.kind) >= 0 ? p.kind : "grass", x: num(p.x, 0.12 + i * 0.19, 0.05, 0.95), growth: num(p.growth, 0.5, 0.2, 1) };
  });
  if (Array.isArray(raw.fish)) {
    s.fish = [];
    raw.fish.forEach(function (f) {
      if (!f || typeof f !== "object" || s.fish.length >= 200) return;
      var old = OLD[f.kind], id = old ? old[0] : f.kind;
      if (!DF.kind(id)) return;
      /* one old fish stands for its whole new group, so a second of its kind adds nothing */
      var n = !old ? 1 : (DF.count(s, id) ? 0 : old[1]);
      for (var i = 0; i < n; i++) {
        var o = DF.makeFish(id);
        if (!old && f.id > 0) o.id = Math.floor(f.id);
        if (!i && !old) { o.x = num(f.x, o.x, 0, 1); o.y = num(f.y, o.y, 0, 1); }
        o.dir = f.dir < 0 ? -1 : 1;
        o.age = num(f.age, 0, 0, 3650 * DAY);
        o.fed = num(f.fed, 0.6, 0, 1);
        o.out = f.out === true;
        s.fish.push(o);
      }
    });
    DF.fit(s);
  }
  if (Array.isArray(raw.food)) s.food = raw.food.filter(function (p) { return p && typeof p === "object"; }).slice(0, DF.MAX_FOOD).map(function (p) {
    return { x: num(p.x, 0.5, 0.02, 0.98), y: num(p.y, 0, 0, 1), age: num(p.age, 0, 0, HOUR), sway: DF.rnd() * 6 };
  });
  return { state: s, err: null };
};
/* a save may hold more than the tank does (rules change): the last to come wait outside */
DF.fit = function (s) {
  for (var i = s.fish.length - 1; i >= 0 && DF.load(s) > DF.ROOM; i--) s.fish[i].out = true;
};

DF.dayOf = function (s, now) { return Math.max(1, Math.floor((now - s.born) / DAY) + 1); };

DF.lampOn = function (s, at) {
  if (s.lamp !== "auto") return s.lamp === "on";
  var h = new Date(at === undefined ? s.t : at).getHours();
  return h >= 7 && h < 21;
};
DF.quality = function (s) { return DF.clamp(s.water / 100, 0, 1); };
/* full size after ten days in the tank; a newcomer is already a small fish, not a speck. Only time counts. */
DF.size = function (f) { return 0.76 + 0.24 * Math.min(1, f.age / (10 * DAY)); };
DF.grown = function (f) { return f.age >= 10 * DAY ? 2 : (f.age >= 4 * DAY ? 1 : 0); };

/* one lump of food left to rot costs this much water */
var ROT = 0.5;

/* Advance the tank to `now` in hour slices, so a long absence gets day and night light right. Returns the lines to
   show after a long absence, or null. */
DF.simulate = function (s, now) {
  var ms = DF.clamp(now - s.t, 0, 14 * DAY);
  if (now < s.t - 60000) s.t = now;            /* the phone's clock went back: start counting again from here */
  if (ms < 1000) return null;
  var was = { water: s.water, algae: s.algae, grown: s.fish.map(DF.grown) };
  var home = DF.living(s), load = DF.load(s) / DF.ROOM, cleaners = 0, i;
  home.forEach(function (f) { if (DF.kind(f.kind).eats === "algae") cleaners++; });
  for (var left = ms / HOUR; left > 1e-9;) {
    var h = Math.min(1, left);
    left -= h;
    var on = DF.lampOn(s, now - left * HOUR), full = 0;
    for (i = 0; i < s.fish.length; i++) {
      var f = s.fish[i];
      f.age += h * HOUR;
      f.fed = f.out || DF.kind(f.kind).eats === "algae" && s.algae > 2 ? Math.max(f.fed, 0.6) : DF.clamp(f.fed - 0.016 * h, 0, 1);
      if (!f.out && f.fed > 0.9) full++;
    }
    for (i = s.food.length - 1; i >= 0; i--) {
      s.food[i].age += h * HOUR;
      if (s.food[i].age > HOUR / 2) { s.food.splice(i, 1); s.water -= ROT; }
    }
    /* the filter just keeps up with two fifths of a full tank */
    s.water = DF.clamp(s.water + (0.46 - 1.1 * load - 0.03 * full - (on ? 0 : 0.04)) * h, 5, 100);
    s.algae = DF.clamp(s.algae + ((on ? 0.42 : 0.14) - 0.11 * cleaners) * h, 0, 100);
    s.plants.forEach(function (p) { p.growth = DF.clamp(p.growth + (on && s.water > 32 ? 0.0016 : 0.0002) * h, 0.2, 1); });
  }
  s.t = now;
  s.days = DF.dayOf(s, now);
  if (ms < 6 * HOUR) return null;
  var T = DF.T, lines = [];
  lines.push(s.water >= 60 ? T.awayClear : (was.water - s.water > 8 ? T.awayCloudy : T.awaySame));
  if (s.algae > 25 && s.algae > was.algae + 6) lines.push(T.awayAlgae);
  for (i = 0; i < s.fish.length; i++) if (!s.fish[i].out && DF.grown(s.fish[i]) > was.grown[i]) { lines.push(DF.fmt(T.awayGrow, { name: DF.fishName(s.fish[i]) })); break; }
  return { title: DF.fmt(T.away, { dur: ms >= 2 * DAY ? DF.fmt(T.days, { n: Math.round(ms / DAY) }) : DF.fmt(T.hours, { n: Math.round(ms / HOUR) }) }), lines: lines };
};

DF.count = function (s, kind) { return s.fish.filter(function (f) { return f.kind === kind && !f.out; }).length; };

/* Set one species to n fish. Those taken out wait and come back first; only then do new ones join. */
DF.setCount = function (s, kind, n) {
  var here = s.fish.filter(function (f) { return f.kind === kind && !f.out; });
  var away = s.fish.filter(function (f) { return f.kind === kind && f.out; });
  while (here.length > n) here.pop().out = true;
  while (here.length < n) {
    var f = away.shift();
    if (f) f.out = false; else { f = DF.makeFish(kind); s.fish.push(f); }
    here.push(f);
  }
};
/* The next group size for a species: "ok", or why it went back to none: "full" | "apart" (with whom).
   A tap always does something, so a full tank can never lock a species in. */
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

DF.feed = function (s, x) {
  if (s.food.length + 4 > DF.MAX_FOOD) return false;
  for (var i = 0; i < 4; i++) s.food.push({ x: DF.clamp(x + (DF.rnd() - 0.5) * 0.12, 0.03, 0.97), y: 0, age: 0, sway: DF.rnd() * 6, wait: 0.4 + i * 0.5 + DF.rnd() * 0.8 });
  return true;
};
DF.rot = function (s) { s.water = Math.max(5, s.water - ROT); };
DF.changeWater = function (s) {
  if (s.water > 92) return false;
  s.water = DF.clamp(s.water + (100 - s.water) / 3 + 12, 0, 100);   /* a third fresh, and the dirt siphoned off the gravel */
  s.algae = Math.max(0, s.algae - 8);
  return true;
};
DF.wipe = function (s) {
  if (s.algae < 3) return false;
  s.algae = Math.max(0, s.algae - 60);
  return true;
};
/* plant near x, replacing the plant already there; "full" when there is no room for another */
DF.plant = function (s, kind, x) {
  var near = -1, best = 0.08, i, d;
  if (x === null) {
    /* by keys: the widest gap along the gravel */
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
