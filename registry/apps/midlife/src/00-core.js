/* 中年修炼手册 / MidLife: the core. A day has three free slots (morning, afternoon, evening); each slot is one
   hobby's small game, which pays 心得 (experience). Stars on a hobby come from its 心得; when every hobby of a
   tier has a star, you move up a tier. MIT License. Copyright (c) 2026 Haowei Wu.
   Everything is drawn on lo-game's 160 x 144 four-tone screen; on a phone the canvas grows around it and the
   extra rows are a dark ceiling above and the floor below (sdk/UI.md 13). */
var ML = {};
var INK = 0, DARK = 1, MID = 2, PAPER = 3;
var HUD = 14;                      /* the top strip of the world: the day, the slot, the tier */
var game = LoGame.create({
  width: 160, height: 144, lang: "zh", fill: true,
  bands: function (s, st) { (ML.bands || roomBands)(s, st); }
});
var T = game.t;
function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }
document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
ML.rnd = LoGame.rng((Date.now() >>> 0) ^ 0x2545f491);
function rand(a, b) { return a + ML.rnd.next() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* ---------------- the bands: a dark ceiling above the world, the floor under it ----------------
   Every pixel every call (LO-GAME.md 2.1). ML.floor is the tone of the scene's ground, so the floor carries on. */
function roomBands(s, st) {
  var ground = st.y + st.worldH;
  s.clear(INK);
  if (s.height > ground) {
    s.rect(0, ground, st.w, s.height - ground, ML.floor == null ? DARK : ML.floor);
    s.dither(0, ground + 2, st.w, s.height - ground - 2, INK, 1);
    s.rect(0, ground, st.w, 1, INK);
  }
}

/* ---------------- the hobbies ----------------
   tier 0 入门 ... 4 神级. scene: the small game's scene, null while it is not built yet (later slices).
   titles: the title each star gives, the first is the beginner's, the third the master's. */
ML.TIERS = [["入门", "Novice"], ["进阶", "Adept"], ["熟练", "Seasoned"], ["高手", "Expert"], ["神级", "Sage"]];
ML.HOBBIES = [
  { id: "fish", tier: 0, zh: "钓鱼", en: "Fishing", scene: "fish",
    titles: [["空军", "Skunked"], ["野钓人", "Wild angler"], ["钓鱼佬", "Old angler"]] },
  { id: "tea", tier: 0, zh: "喝茶", en: "Tea", scene: null,
    titles: [["茶客", "Tea drinker"], ["老茶客", "Tea regular"], ["茶痴", "Tea devotee"]] },
  { id: "foot", tier: 0, zh: "泡脚", en: "Foot soak", scene: "foot",
    titles: [["泡脚新人", "Soak rookie"], ["养生达人", "Wellness fan"], ["足浴宗师", "Soak master"]] },
  { id: "beads", tier: 0, zh: "盘串", en: "Beads", scene: "beads",
    titles: [["手串新手", "Bead rookie"], ["文玩爱好者", "Curio fan"], ["包浆大师", "Patina master"]] },
  { id: "cup", tier: 0, zh: "保温杯", en: "Thermos", scene: null,
    titles: [["养生入门", "Health newbie"], ["杯不离手", "Never without it"], ["枸杞宗师", "Goji master"]] },
  { id: "quit", tier: 0, zh: "戒烟", en: "Quitting", scene: null,
    titles: [["戒烟第一次", "First quit"], ["戒烟专业户", "Serial quitter"], ["真戒了", "Really quit"]] }
];
ML.hobby = function (id) { for (var i = 0; i < ML.HOBBIES.length; i++) if (ML.HOBBIES[i].id === id) return ML.HOBBIES[i]; return null; };
ML.topTier = function () { var k = 0; ML.HOBBIES.forEach(function (h) { k = Math.max(k, h.tier); }); return k; };
ML.inTier = function (k) { return ML.HOBBIES.filter(function (h) { return h.tier === k; }); };
ML.name = function (h) { return t(h.zh, h.en); };
ML.STARS = [3, 9, 18];            /* 心得 for one, two and three stars: three good days, then a week, then a fortnight */
ML.stars = function (id) {
  var x = (ML.S && ML.S.xp[id]) || 0, n = 0;
  for (var i = 0; i < ML.STARS.length; i++) if (x >= ML.STARS[i]) n = i + 1;
  return n;
};
ML.title = function (id) { var n = ML.stars(id), h = ML.hobby(id); return n ? t(h.titles[n - 1][0], h.titles[n - 1][1]) : ""; };
/* the tier's breakthrough: how many of its hobbies still have no star */
ML.missing = function () { return ML.inTier(ML.S.tier).filter(function (h) { return ML.stars(h.id) < 1; }).length; };

/* ---------------- the day: three slots, the almanac, the weather ---------------- */
ML.SLOTS = [["上午", "AM"], ["下午", "PM"], ["晚上", "Evening"]];
ML.slotName = function (k) { return t(ML.SLOTS[k][0], ML.SLOTS[k][1]); };
/* 黄历: each day one hobby you can play is 宜 (its 心得 doubles today) and one small thing is 忌, just for the line */
ML.AVOID = [["熬夜", "staying up"], ["抬杠", "arguing"], ["吃宵夜", "late snacks"], ["看手机到半夜", "phone till 2 am"],
  ["空腹喝茶", "tea on an empty stomach"], ["久坐", "sitting all day"], ["生闷气", "sulking"], ["吹空调睡觉", "sleeping in the AC"]];
ML.lucky = function (day) {
  var open = ML.inTier(ML.S.tier).filter(function (h) { return h.scene; });
  if (!open.length) return null;
  return open[Math.floor(LoGame.rng(day * 131 + 7).next() * open.length)].id;
};
ML.avoid = function (day) { var a = ML.AVOID[Math.floor(LoGame.rng(day * 53 + 3).next() * ML.AVOID.length)]; return t(a[0], a[1]); };
ML.WEATHER = [["晴", "Sunny"], ["多云", "Cloudy"], ["小雨", "Light rain"]];
ML.weather = function (day) { var r = LoGame.rng(day * 97 + 11).next(); return r < 0.5 ? 0 : r < 0.8 ? 1 : 2; };

/* ---------------- the save ----------------
   {v: 1, day, slot: 0-2 the next free slot, today: [{h: hobby id, x: 心得 earned}] done today, morning: the day whose
    morning page was shown, tier: 0-4, xp: {hobby id: 心得}, gloss: the beads' patina 0-100, plays,
    fish: {n: fish caught, kong: rounds with none, big: big ones that got away}, foot: {best: seconds}, beads: {best: rubs}}
   A save that cannot be read, or one from a newer version, is never written over (SPEC.md 8). */
var SAVE_V = 1;
ML.S = null; ML.saveOk = false; ML.saveMsg = null;
function freshSave() {
  return { v: SAVE_V, day: 1, slot: 0, today: [], morning: 0, tier: 0, xp: {}, gloss: 0, plays: 0,
    fish: { n: 0, kong: 0, big: 0 }, foot: { best: 0 }, beads: { best: 0 } };
}
function num(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : null; }
ML.load = function () {
  return game.load("save").then(function (v) {
    if (v == null) { ML.S = freshSave(); ML.saveOk = true; return; }
    if (typeof v !== "object" || typeof v.v !== "number") { ML.S = freshSave(); ML.saveMsg = t("存档格式不对，这次不保存", "Bad save: not saving"); return; }
    if (v.v > SAVE_V) { ML.S = freshSave(); ML.saveMsg = t("新版本的存档，这次不保存", "Newer save: not saving"); return; }
    var S = freshSave();
    ["day", "morning", "plays"].forEach(function (k) { if (num(v[k]) != null) S[k] = Math.floor(v[k]); });
    if (S.day < 1) S.day = 1;
    if (num(v.slot) != null) S.slot = clamp(Math.floor(v.slot), 0, 3);   /* 3: the day is played out, its night comes next */
    if (num(v.tier) != null) S.tier = clamp(Math.floor(v.tier), 0, ML.topTier());   /* only tiers this version has hobbies for */
    if (num(v.gloss) != null) S.gloss = clamp(v.gloss, 0, 100);
    if (v.xp && typeof v.xp === "object") ML.HOBBIES.forEach(function (h) { if (num(v.xp[h.id]) != null) S.xp[h.id] = Math.floor(v.xp[h.id]); });
    if (Array.isArray(v.today)) S.today = v.today.filter(function (d) { return d && ML.hobby(d.h) && num(d.x) != null; }).slice(0, 3)
      .map(function (d) { return { h: d.h, x: Math.floor(d.x) }; });
    if (S.today.length > S.slot) S.today = S.today.slice(0, S.slot);
    ["fish", "foot", "beads"].forEach(function (k) {
      if (v[k] && typeof v[k] === "object") for (var f in S[k]) if (num(v[k][f]) != null) S[k][f] = Math.floor(v[k][f]);
    });
    ML.S = S; ML.saveOk = true;
  }, function () { ML.S = freshSave(); ML.saveMsg = t("存档读不出，这次不保存", "Save unreadable: not saving"); });
};
ML.save = function () {
  if (!ML.saveOk || !ML.S) return;
  game.save("save", ML.S);
  try { if (typeof PAD !== "undefined" && PAD.setSchema) PAD.setSchema(SAVE_V); } catch (e) {}
};

/* ---------------- a slot played: 心得, stars, the next slot ----------------
   lines: what the small game says about the round. Goes to the result card over the room. */
ML.finish = function (id, xp, lines) {
  var S = ML.S, h = ML.hobby(id), before = ML.stars(id), lucky = ML.lucky(S.day) === id;
  if (lucky) xp *= 2;
  S.xp[id] = (S.xp[id] || 0) + xp;
  S.today.push({ h: id, x: xp });
  S.slot = Math.min(3, S.slot + 1); S.plays += 1;
  ML.save();
  game.go("result", { h: h, xp: xp, lucky: lucky, lines: lines || [], before: before, after: ML.stars(id) });
};
/* the day is over: the next one starts with its almanac page */
ML.nextDay = function () {
  var S = ML.S;
  S.day += 1; S.slot = 0; S.today = [];
  ML.save();
};

/* ---------------- particles and pops: small, few, gone in half a second ---------------- */
ML.parts = []; ML.pops = [];
ML.burst = function (x, y, n, tone, speed, grav) {
  for (var i = 0; i < n; i++) {
    var a = rand(0, Math.PI * 2), v = rand(speed * 0.4, speed);
    ML.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: rand(0.3, 0.6), tone: tone, g: grav == null ? 160 : grav });
  }
};
ML.pop = function (text, x, y) { ML.pops.push({ text: text, x: x, y: y, t: 0 }); };
ML.fxUpdate = function (dt) {
  for (var i = ML.parts.length - 1; i >= 0; i--) {
    var p = ML.parts[i];
    p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) ML.parts.splice(i, 1);
  }
  for (var j = ML.pops.length - 1; j >= 0; j--) { ML.pops[j].t += dt; if (ML.pops[j].t > 1.1) ML.pops.splice(j, 1); }
};
ML.fxDraw = function (g) {
  for (var i = 0; i < ML.parts.length; i++) { var p = ML.parts[i]; g.pixel(p.x, p.y, p.tone); }
  for (var j = 0; j < ML.pops.length; j++) {
    var q = ML.pops[j], yy = q.y - Math.min(1, q.t * 2) * 10;
    if (q.t < 0.9 || Math.floor(q.t * 20) % 2) g.text(q.text, q.x, yy, { align: "center", color: PAPER, shadow: INK });
  }
};
ML.fxClear = function () { ML.parts.length = 0; ML.pops.length = 0; };

/* ---------------- drawing helpers ---------------- */
/* the strip at the top of the world: left words, and right words or a time bar (frac 1 full, 0 empty) */
ML.hud = function (g, left, right, frac) {
  g.rect(0, 0, 160, HUD, INK);
  g.rect(0, HUD - 1, 160, 1, DARK);
  if (left) g.text(left, 3, 1, { color: PAPER });
  if (frac != null) {
    g.rect(116, 4, 40, 6, DARK);
    g.rect(116, 4, Math.round(40 * clamp(frac, 0, 1)), 6, PAPER);
    g.frame(115, 3, 42, 8, MID);
  } else if (right) g.text(right, 157, 1, { color: PAPER, align: "right" });
};
/* a tip: a window as wide as the screen allows, every line wrapped and centred, the last line quieter */
ML.tip = function (g, lines, y) {
  var W = 148, inner = W - 12, rows = [];
  lines.forEach(function (l, i) { g.wrap(l, inner).forEach(function (w) { rows.push({ text: w, last: i === lines.length - 1 }); }); });
  var lh = 13, h = rows.length * lh + 8, top = y == null ? Math.round(78 - h / 2) : y;
  g.window(80 - W / 2, top, W, h);
  rows.forEach(function (r, i) { g.text(r.text, 80, top + 5 + i * lh, { align: "center", color: r.last ? DARK : INK }); });
};
ML.disc = function (g, cx, cy, rx, ry, tone) {
  for (var y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    var f = 1 - (y * y) / (ry * ry); if (f < 0) continue;
    var hw = Math.round(rx * Math.sqrt(f));
    g.rect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1, tone);
  }
};
ML.ellipse = function (g, cx, cy, rx, ry, tone, part) {
  var n = Math.max(16, Math.ceil((rx + ry) * 3));
  for (var i = 0; i < n; i++) {
    var a = i / n * Math.PI * 2, s = Math.sin(a);
    if (part === "back" && s > 0) continue;
    if (part === "front" && s <= 0) continue;
    g.pixel(Math.round(cx + Math.cos(a) * rx), Math.round(cy + s * ry), tone);
  }
};

/* ---------------- sounds: soft, they repeat a lot ---------------- */
ML.SFX = {
  cast: { wave: "noise", from: 1400, to: 400, ms: 240, attack: 40, vol: 0.28 },
  plop: { wave: "triangle", from: 500, to: 180, ms: 90, vol: 0.35 },
  nibble: { wave: "triangle", from: 900, to: 800, ms: 30, vol: 0.15 },
  bite: { wave: "noise", from: 700, to: 200, ms: 200, attack: 5, vol: 0.32 },
  reel: { wave: "square", duty: 1, from: 300, to: 340, ms: 40, vol: 0.12 },
  catch: { wave: "triangle", from: 520, to: 1040, ms: 180, vol: 0.4 },
  miss: { wave: "triangle", from: 400, to: 220, ms: 180, vol: 0.3 },
  pour: { wave: "noise", from: 900, to: 700, ms: 110, attack: 10, vol: 0.12 },
  hot: { wave: "square", duty: 1, from: 880, to: 1320, ms: 160, vol: 0.25, vibrato: { depth: 0.6, rate: 16 } },
  sigh: { wave: "triangle", from: 300, to: 220, ms: 400, attack: 80, vol: 0.2 },
  click: { wave: "triangle", from: 1700, to: 1500, ms: 25, vol: 0.18 },
  slip: { wave: "triangle", from: 900, to: 300, ms: 140, vol: 0.25 },
  spark: { wave: "noise", from: 3000, to: 1500, ms: 90, attack: 1, vol: 0.3 },
  star: { wave: "triangle", from: 660, to: 1320, ms: 260, vol: 0.45 },
  page: { wave: "noise", from: 2000, to: 800, ms: 120, attack: 20, vol: 0.18 }
};
var padSfx = game.sfx;
game.sfx = function (s) { padSfx(typeof s === "string" && ML.SFX[s] ? ML.SFX[s] : s); };
function sfx(id) { game.sfx(id); }

/* ---------------- ◂ and HOME (UI.md 8.1, LO-GAME.md 5) ---------------- */
var backFn = null;
function onBack() { if (backFn) backFn(); }
ML.leave = function (fn, guardText) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn || null;
  PAD.guard(guardText || null);
};
/* a press that starts on the scenery is not a tap on the world (LO-GAME.md 2.1) */
ML.worldTap = function (held) {
  var p = game.pointer, st = game.stage;
  return (held ? p.down : p.pressed) &&
    p.stageX >= st.x && p.stageX < st.x + game.width && p.stageY >= st.y && p.stageY < st.y + game.height;
};
/* the small games' common frame: a tip to read first (A starts), a timer, then the result.
   ◂ during a round goes back home and the slot stays free. */
ML.ready = function () { return game.pressed("a") || game.pressed("start") || ML.worldTap(); };
ML.quitRound = function () { ML.fxClear(); game.ambience(null); game.go("home"); };
