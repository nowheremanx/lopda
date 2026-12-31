/* 一缸水 / AQUARIUM — the rules without the screen.
   Time is real time: the tank keeps living while the app is closed, in hour-long catch-up steps.
   Nothing dies and there is no score; neglect shows as cloudy water, algae and slow fish. */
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
    open: "看缸", help: "养法", back: "回封面",
    day: "第 {n} 天", water: "水", clear: "清", cloudy: "浑",
    lampAuto: "灯 自动", lampOn: "灯 开", lampOff: "灯 关",
    feed: "喂食", change: "换水", wipe: "擦缸", arrange: "布景", add: "鱼数",
    pellets: "撒了两粒", tooFull: "水已经很清", wiped: "玻璃亮了",
    noFishToday: "今天添过了", fullTank: "最多 5 条",
    release: "放一尾进缸", chooseFish: "配几条鱼", cancel: "好了",
    grass: "细草", fern: "蕨草", tall: "长叶", removePlant: "移走", done: "完成",
    plantHint: "选草，点缸底种下", plantPick: "{name} · 点缸底种下", planted: "种好了", removed: "拔掉了一株",
    doneArrange: "布景好了", plantFull: "水草放不下了",
    how: ["缸上方撒食，点灯开关", "点玻璃吓鱼，换水擦缸", "布景种草，鱼数随调", "每类最多两条，共五条", "日子按真时间走"],
    gotIt: "知道了",
    menuSound: "过滤器水声", menuLamp: "灯", menuHelp: "养法",
    away: "你不在的 {dur}：{what}",
    awayClear: "水还清，鱼慢悠悠的",
    awayCloudy: "水浑了，鱼也懒了些",
    awayAlgae: "玻璃起了藻",
    awayGrow: "{name}大了些",
    awayNew: "水色没怎么变",
    mins: "{n} 分钟", hours: "{n} 小时", days: "{n} 天",
    readErr: "存档读不出来，这一缸先不写回",
    oldFish: "老鱼", tipFeed: "点缸上方撒食", tipLamp: "点灯盖开关",
    hint: "上方撒食 · 点玻璃吓鱼", knock: "敲了敲玻璃",
    menu: "菜单", fishCount: "{n} 尾", algae: "藻",
    auto: "自动", on: "开", off: "关",
    menuLampMode: "灯光",
    wet: "换水中", clean: "擦缸中", releaseMsg: "入缸了",
    dayOne: "第一天：放了两尾鱼，水很清。",
    dayAdd: "第 {day} 天：来了一尾{name}。",
    dayChange: "第 {day} 天：换了水，{water}。",
    aDay: "过了一天"
  },
  en: {
    open: "TANK", help: "CARE", back: "COVER",
    day: "DAY {n}", water: "WATER", clear: "CLEAR", cloudy: "CLOUDY",
    lampAuto: "LAMP AUTO", lampOn: "LAMP ON", lampOff: "LAMP OFF",
    feed: "FEED", change: "H2O", wipe: "WIPE", arrange: "DECO", add: "FISH",
    pellets: "Two pellets", tooFull: "Water is clear", wiped: "Glass shines",
    noFishToday: "Added today", fullTank: "Max 5 fish",
    release: "Let it in", chooseFish: "HOW MANY", cancel: "DONE",
    grass: "MOSS", fern: "FERN", tall: "LEAF", removePlant: "DIG", done: "DONE",
    plantHint: "Pick a plant, tap gravel", plantPick: "{name} · tap gravel", planted: "Planted", removed: "Pulled one out",
    doneArrange: "Arranged", plantFull: "No room for more",
    how: ["Tap above to feed", "Tap glass to scare", "Tap lamp to switch", "Change, wipe, plant", "Each kind 0-2, max 5", "Time runs for real"],
    gotIt: "GOT IT",
    menuSound: "Filter sound", menuLamp: "Lamp", menuHelp: "Care",
    away: "{dur}: {what}",
    awayClear: "water clear, fish calm",
    awayCloudy: "water clouded",
    awayAlgae: "algae on glass",
    awayGrow: "{name} grew",
    awayNew: "little changed",
    mins: "{n} min", hours: "{n} h", days: "{n} d",
    readErr: "Save unreadable; leaving it untouched",
    oldFish: "Old fish", tipFeed: "Tap above the tank to feed", tipLamp: "Tap lamp to switch",
    hint: "Tap above to feed", knock: "Knocked the glass",
    menu: "MENU", fishCount: "{n} fish", algae: "ALGAE",
    auto: "AUTO", on: "ON", off: "OFF",
    menuLampMode: "LAMP",
    wet: "Changing water", clean: "Wiping", releaseMsg: "In the tank",
    dayOne: "Day 1: two fish, clear water.",
    dayAdd: "Day {day}: a {name} arrived.",
    dayChange: "Day {day}: changed water, {water}.",
    aDay: "A day passed"
  }
}[DF.LANG];

DF.fmt = function (s, v) {
  return String(s).replace(/\{(\w+)\}/g, function (_, k) { return v[k] === undefined ? "" : String(v[k]); });
};
DF.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

/* Four original species. depth is a share of the water column; speed is world px per second, kept calm
   so the tank reads as something to watch rather than a race. SIGHT is how far a fish can spot food, in world px. */
DF.SPECIES = [
  { id: "minnow", zh: "细条", en: "minnow", depth: [0.12, 0.46], speed: 12, shy: 0.12, bottom: false },
  { id: "lantern", zh: "小灯", en: "lantern", depth: [0.30, 0.68], speed: 6, shy: 0.04, bottom: false },
  { id: "veil", zh: "长尾", en: "veil", depth: [0.48, 0.84], speed: 5, shy: 0.72, bottom: false },
  { id: "whisker", zh: "须子", en: "whisker", depth: [0.80, 0.96], speed: 7, shy: 0.06, bottom: true }
];
DF.SIGHT = 70;
/* how far a knuckle on the glass carries, in world px: fish beyond this keep their calm */
DF.KNOCK_R = 62;
DF.species = function (id) {
  for (var i = 0; i < DF.SPECIES.length; i++) if (DF.SPECIES[i].id === id) return DF.SPECIES[i];
  return DF.SPECIES[0];
};
DF.PLANT_KINDS = ["grass", "fern", "tall"];
DF.MAX_PLANTS = 5;
DF.MAX_FISH = 5;
DF.MAX_PER_KIND = 2;
DF.plantKind = function (id) {
  return DF.PLANT_KINDS.indexOf(id) >= 0 ? id : "grass";
};
DF.fishName = function (f) {
  var s = DF.species(f.kind), base = DF.LANG === "en" ? s.en : s.zh;
  return f.nick ? base + " " + f.nick : base;
};

var DF_SEED = 9731;
function rnd() { DF_SEED = (DF_SEED * 1664525 + 1013904223) >>> 0; return DF_SEED / 4294967296; }
DF.rnd = rnd;

DF.makeFish = function (kind, now, x, y) {
  var dir = rnd() < 0.5 ? -1 : 1;
  return {
    id: Math.floor(rnd() * 1e9),
    kind: kind, x: x, y: y, vx: dir * 0.04, vy: 0,
    tx: x, ty: y, rest: 0, dirHold: 0, prey: 0,
    dir: dir, age: 0, fed: 0.8, phase: rnd() * 6.28,
    turn: 0.2 + rnd() * 1.2, nick: ""
  };
};

DF.fresh = function (now) {
  var s = {
    v: 1, t: now, born: now, water: 98, algae: 5,
    lamp: "auto", pellets: [], plants: [], fish: [],
    lastAdd: 0, lastChange: 0, lastWipe: 0, days: 1,
    log: []
  };
  s.fish.push(DF.makeFish("minnow", now, 0.36, 0.32));
  s.fish.push(DF.makeFish("veil", now, 0.68, 0.66));
  s.plants = [
    { kind: "grass", x: 0.14, growth: 0.62, phase: 0.4 },
    { kind: "tall", x: 0.80, growth: 0.55, phase: 4.3 }
  ];
  s.log.push(DF.T.dayOne);
  return s;
};

/* A save survives updates and reinstall; reject a newer schema so we never overwrite it. */
DF.read = function (raw, now) {
  if (!raw || typeof raw !== "object") return { state: DF.fresh(now), err: null };
  if (typeof raw.v === "number" && raw.v > 1) return { state: null, err: "newer" };
  var s = DF.fresh(now);
  s.t = typeof raw.t === "number" && isFinite(raw.t) ? DF.clamp(raw.t, 0, now + 60000) : now;
  s.born = typeof raw.born === "number" && isFinite(raw.born) ? DF.clamp(raw.born, 0, s.t) : s.t - 864e5;
  s.water = typeof raw.water === "number" && isFinite(raw.water) ? DF.clamp(raw.water, 0, 100) : 98;
  s.algae = typeof raw.algae === "number" && isFinite(raw.algae) ? DF.clamp(raw.algae, 0, 100) : 5;
  s.lamp = raw.lamp === "on" || raw.lamp === "off" ? raw.lamp : "auto";
  s.lastAdd = +raw.lastAdd || 0;
  s.lastChange = +raw.lastChange || 0;
  s.lastWipe = +raw.lastWipe || 0;
  s.days = Math.max(1, Math.floor((now - s.born) / 864e5) + 1);
  if (Array.isArray(raw.plants)) {
    /* old saves had no plant x: place them where the fixed slots used to be */
    var slots = [0.11, 0.22, 0.78, 0.89, 0.50, 0.65];
    s.plants = raw.plants.slice(0, DF.MAX_PLANTS).map(function (p, i) {
      var x = p && typeof p.x === "number" && isFinite(p.x) ? DF.clamp(p.x, 0.07, 0.93) : slots[i % slots.length];
      return {
        kind: DF.plantKind(p && p.kind), x: x,
        growth: DF.clamp(+p.growth || 0.3, 0.2, 1), phase: (i + 0.5) * 1.4
      };
    });
  }
  if (Array.isArray(raw.fish)) {
    s.fish = raw.fish.slice(0, DF.MAX_FISH).map(function (f) {
      if (!f || typeof f !== "object") return null;
      var sp = DF.species(f.kind);
      var o = DF.makeFish(sp.id, now, DF.clamp(+f.x || 0.5, 0.05, 0.95), DF.clamp(+f.y || 0.5, 0.05, 0.95));
      o.id = +f.id || o.id;
      o.age = DF.clamp(+f.age || 0, 0, 365 * 864e5);
      o.fed = DF.clamp(typeof f.fed === "number" ? f.fed : 0.8, 0, 1);
      o.phase = +f.phase || o.phase;
      /* cruising targets are optional: an old save without them simply picks one on its first frame */
      var hasTarget = typeof f.tx === "number" && isFinite(f.tx) && typeof f.ty === "number" && isFinite(f.ty);
      o.tx = hasTarget ? DF.clamp(f.tx, 0.04, 0.96) : o.x;
      o.ty = hasTarget ? DF.clamp(f.ty, 0.04, 0.96) : o.y;
      o.turn = hasTarget ? DF.clamp(+f.turn || 2, 0.1, 20) : 0;
      o.rest = 0;
      o.dirHold = 0;
      o.prey = +f.prey > 0 ? +f.prey : 0;
      o.dir = f.dir < 0 ? -1 : 1;
      o.nick = typeof f.nick === "string" ? f.nick.slice(0, 4) : "";
      return o;
    }).filter(Boolean);
  }
  if (!s.fish.length) s.fish = DF.fresh(now).fish;
  if (Array.isArray(raw.pellets)) {
    s.pellets = raw.pellets.slice(0, 24).map(function (p, i) {
      return p && typeof p === "object" ? {
        id: +p.id || (i + 1),
        x: DF.clamp(+p.x || 0.5, 0.04, 0.96), y: DF.clamp(+p.y || 0.1, 0.02, 0.98),
        vy: DF.clamp(+p.vy || 0.08, 0.02, 0.4), age: DF.clamp(+p.age || 0, 0, 7200000)
      } : null;
    }).filter(Boolean);
  }
  s.pelletSeq = +raw.pelletSeq > 0 ? Math.floor(+raw.pelletSeq) : s.pellets.length;
  if (Array.isArray(raw.log)) s.log = raw.log.slice(-12).filter(function (l) { return typeof l === "string"; });
  return { state: s, err: null };
};

DF.lampOn = function (s, timestamp) {
  if (s.lamp === "on") return true;
  if (s.lamp === "off") return false;
  var h = new Date(timestamp == null ? s.t : timestamp).getHours();
  return h >= 7 && h < 21;
};

DF.quality = function (s) { return DF.clamp(s.water / 100, 0, 1); };
DF.fishStage = function (f) {
  /* fry for the first day, young for four days, adult after; poor water slows growing up */
  var d = f.age / 864e5;
  return d < 1 ? 1 : (d < 4 ? 2 : 3);
};

/* Advance the tank to `now` in hour slices, so a long absence gets day/night light right. */
DF.simulate = function (s, now) {
  var from = s.t || now;
  var ms = DF.clamp(now - from, 0, 14 * 864e5);
  if (ms < 5000) return null;
  var before = { water: s.water, algae: s.algae, grown: null, fish: s.fish.slice() };
  var left = ms / 3600000;
  while (left > 0) {
    var h = Math.min(1, left);
    left -= h;
    var stamp = now - left * 3600000;
    var on = DF.lampOn(s, stamp);
    var n = s.fish.length;
    var cleaners = 0;
    for (var i = 0; i < n; i++) {
      var f = s.fish[i];
      if (DF.species(f.kind).bottom) cleaners++;
      f.age += h * 3600000;
      f.fed = DF.clamp(f.fed - 0.016 * h, 0, 1);
    }
    /* sink and spoil uneaten food */
    for (var p = s.pellets.length - 1; p >= 0; p--) {
      var pe = s.pellets[p];
      pe.age += h * 3600000;
      if (pe.age > 1800000) { s.pellets.splice(p, 1); s.water -= 1.6 * h; }
    }
    var filter = 0.46;
    var dirt = 0.30 * n + (on ? 0 : 0.06);
    var over = 0;
    for (var j = 0; j < n; j++) if (s.fish[j].fed > 0.9) over += 0.08;
    s.water = DF.clamp(s.water + (filter - dirt - over) * h, 5, 100);
    s.algae = DF.clamp(s.algae + ((on ? 0.42 : 0.14) - 0.11 * cleaners) * h, 0, 100);
    for (var k = 0; k < s.plants.length; k++) {
      var pl = s.plants[k];
      pl.growth = DF.clamp(pl.growth + (on && s.water > 32 ? 0.0016 : 0.0002) * h, 0.2, 1);
    }
  }
  s.t = now;
  s.days = Math.max(1, Math.floor((now - s.born) / 864e5) + 1);
  if (ms < 6 * 3600000) return null;
  /* one short line for a long absence */
  var dur = ms >= 2 * 864e5 ? DF.fmt(DF.T.days, { n: Math.round(ms / 864e5) })
    : (ms >= 3600000 ? DF.fmt(DF.T.hours, { n: Math.round(ms / 3600000) })
      : DF.fmt(DF.T.mins, { n: Math.max(6, Math.round(ms / 60000)) }));
  var parts = [];
  if (s.water < before.water - 12) parts.push(DF.T.awayCloudy);
  else parts.push(DF.T.awayClear);
  if (s.algae > before.algae + 18) parts.push(DF.T.awayAlgae);
  for (var q = 0; q < s.fish.length && q < before.fish.length; q++) {
    if (DF.fishStage(s.fish[q]) > DF.fishStage(before.fish[q])) {
      parts.push(DF.fmt(DF.T.awayGrow, { name: DF.fishName(s.fish[q]) }));
      break;
    }
  }
  return DF.fmt(DF.T.away, { dur: dur, what: parts.join(DF.LANG === "en" ? "; " : "，") });
};

DF.localDay = function (ts) {
  var d = new Date(ts);
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
};

DF.pushLog = function (s, line) {
  s.log.push(line);
  if (s.log.length > 12) s.log.shift();
};

DF.countKind = function (s, kind) {
  var n = 0;
  for (var i = 0; i < s.fish.length; i++) if (s.fish[i].kind === kind) n++;
  return n;
};

/* Set one species to 0, 1 or 2 fish; the tank is a composition, not a daily feeder. */
DF.setKindCount = function (s, kind, want, now) {
  want = DF.clamp(Math.round(want), 0, DF.MAX_PER_KIND);
  var have = [];
  for (var i = 0; i < s.fish.length; i++) if (s.fish[i].kind === kind) have.push(s.fish[i]);
  if (want < have.length) {
    for (var j = have.length - 1; j >= want; j--) {
      var idx = s.fish.indexOf(have[j]);
      if (idx >= 0) s.fish.splice(idx, 1);
    }
    return "ok";
  }
  if (want > have.length) {
    if (s.fish.length + (want - have.length) > DF.MAX_FISH) return "full";
    var sp = DF.species(kind);
    var mid = (sp.depth[0] + sp.depth[1]) / 2;
    for (var k = have.length; k < want; k++) {
      var x = 0.30 + DF.rnd() * 0.40 + (k - have.length) * 0.12;
      var f = DF.makeFish(kind, now, DF.clamp(x, 0.15, 0.85), DF.clamp(mid + (DF.rnd() - 0.5) * 0.14, sp.depth[0], sp.depth[1]));
      f.age = 864e5 * 2;
      f.fed = 0.72;
      s.fish.push(f);
    }
    s.lastAdd = now;
    return "ok";
  }
  return "ok";
};
