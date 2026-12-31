/* Save state and the rules that are not drawing. */
var S = null;

function fresh() {
  var ing = {};
  for (var i = 0; i < DATA.ING_ORDER.length; i++) ing[DATA.ING_ORDER[i]] = 0;
  ing.mushroom = 4; ing.rice = 2; ing.greens = 2;
  var unlocked = {};
  for (var d = 0; d < DATA.DISH_ORDER.length; d++) {
    if (DATA.DISHES[DATA.DISH_ORDER[d]].unlock === "base") unlocked[DATA.DISH_ORDER[d]] = true;
  }
  var npc = {};
  for (var n = 0; n < DATA.NPC_ORDER.length; n++) npc[DATA.NPC_ORDER[n]] = 0;
  return {
    v: SAVE_VERSION, phase: "morning", day: 1, money: 80, rep: 1, ap: 2,
    weather: DATA.WEATHER_BY_DAY[0],
    ingredients: ing, menu: [], stock: {}, demand: [], unlocked: unlocked,
    upgrades: {}, npc: npc, staff: null, seen: {}, flags: {},
    stats: { served: 0, lost: 0, earned: 0, tips: 0, days: 0 },
    rentPaid: 0, debt: 0, lastLedger: null
  };
}

/* serviceLive: the evening is being played.  Its changes (money, regulars,
 * flags) stay in memory until finishService writes the whole night at once, so
 * a save never lands half way through an evening (see the service scene). */
var serviceLive = false;
/* The same evening is the one stretch where a stray tap on HOME loses play: from runtime 1.9.0 (SPEC.md 6.10)
 * HOME must be held while it runs, and a tap only shows the hint with this line under it.  The rest of the
 * game saves as it goes, so nothing else is guarded. */
function setServiceLive(on) {
  serviceLive = on;
  if (typeof PAD !== "undefined" && PAD && typeof PAD.guard === "function")
    PAD.guard(on ? game.t({ zh: "今晚的营业会从头再来", en: "This evening would start over" }) : null);
}
function save() { if (bootFailed || serviceLive) return; if (S) game.save(SAVE_KEY, S); }
function seen(id) { return !!(S && S.seen[id]); }
function mark(id) { if (S) { S.seen[id] = 1; save(); } }
function flag(id) { return !!(S && S.flags[id]); }
function setFlag(id, v) { if (S) { S.flags[id] = v == null ? 1 : v; save(); } }

function ing(id) { return S.ingredients[id] || 0; }
function addIng(id, n) {
  S.ingredients[id] = Math.max(0, (S.ingredients[id] || 0) + n);
}
function takeIng(id, n) {
  if ((S.ingredients[id] || 0) < n) return false;
  S.ingredients[id] -= n;
  return true;
}
function mainIng(id) {
  var need = DATA.DISHES[id].need;
  for (var k in need) if (Object.prototype.hasOwnProperty.call(need, k)) return k;
  return null;
}
function maxPortions(id) {
  var need = DATA.DISHES[id].need, n = 5;
  for (var k in need) if (Object.prototype.hasOwnProperty.call(need, k)) {
    n = Math.min(n, Math.floor((S.ingredients[k] || 0) / need[k]));
  }
  return Math.max(0, n);
}
function canCookPlan(plan) {
  var used = {};
  for (var id in plan) if (Object.prototype.hasOwnProperty.call(plan, id) && plan[id] > 0) {
    var need = DATA.DISHES[id].need;
    for (var k in need) if (Object.prototype.hasOwnProperty.call(need, k)) {
      used[k] = (used[k] || 0) + need[k] * plan[id];
    }
  }
  for (var u in used) if (Object.prototype.hasOwnProperty.call(used, u) && used[u] > (S.ingredients[u] || 0)) return false;
  return true;
}
function cookPlan(plan) {
  var kinds = 0;
  for (var kk in plan) if (Object.prototype.hasOwnProperty.call(plan, kk) && plan[kk] > 0) kinds++;
  if (kinds > 4) return false;
  if (!canCookPlan(plan)) return false;
  for (var id in plan) if (Object.prototype.hasOwnProperty.call(plan, id) && plan[id] > 0) {
    var need = DATA.DISHES[id].need;
    for (var k in need) if (Object.prototype.hasOwnProperty.call(need, k)) takeIng(k, need[k] * plan[id]);
  }
  S.menu = [];
  S.stock = {};
  for (var id2 in plan) if (Object.prototype.hasOwnProperty.call(plan, id2) && plan[id2] > 0) {
    S.menu.push(id2);
    S.stock[id2] = plan[id2];
  }
  S.menu.sort(function (a, b) { return DATA.DISH_ORDER.indexOf(a) - DATA.DISH_ORDER.indexOf(b); });
  save();
  return true;
}
function stockOf(id) { return (S.stock && S.stock[id]) || 0; }
function stockTotal() {
  var n = 0;
  for (var id in S.stock) if (Object.prototype.hasOwnProperty.call(S.stock, id)) n += S.stock[id];
  return n;
}
function useStock(id) {
  if (!S.stock[id] || S.stock[id] <= 0) return false;
  S.stock[id]--;
  if (S.stock[id] <= 0) delete S.stock[id];
  return true;
}
function menuDishes() { return S.menu.slice(); }
function addRep(n) { S.rep = Math.max(0, S.rep + n); save(); }
function addMoney(n) { S.money = Math.max(0, S.money + n); save(); }
function addNpc(id, n) { S.npc[id] = Math.max(0, Math.min(5, (S.npc[id] || 0) + n)); save(); }
function hasUpgrade(id) { return !!(S.upgrades && S.upgrades[id]); }
function canBuy(id) {
  var u = DATA.UPGRADES[id];
  return !hasUpgrade(id) && S.money >= u.cost && S.rep >= u.rep;
}
function buyUpgrade(id) {
  if (!canBuy(id)) return false;
  S.money -= DATA.UPGRADES[id].cost;
  S.upgrades[id] = true;
  if (id === "stove") { unlockDish("grilled_fish"); unlockDish("pork"); }
  save();
  return true;
}
function unlockDish(id) { if (S && DATA.DISHES[id]) { S.unlocked[id] = true; save(); } }
function unlockedDishes() { return DATA.DISH_ORDER.filter(function (id) { return S.unlocked[id]; }); }
function hasHelper() { return availableHelpers().length > 0; }
function availableHelpers() {
  return DATA.NPC_ORDER.filter(function (id) { return id !== "po" && (S.npc[id] || 0) >= 3; });
}
function helperName() {
  return S.staff ? DATA.NPCS[S.staff].name : "";
}
function dayWeather(day) { return DATA.WEATHER_BY_DAY[Math.min(DATA.WEATHER_BY_DAY.length, Math.max(1, day)) - 1]; }
function rentFor(day) { return DATA.RENT[day] || 0; }
function startDay(day) {
  MORNING_SEL = 0;
  S.day = day;
  S.phase = "morning";
  S.weather = dayWeather(day);
  S.ap = 2;
  S.demand = makeDemand(serveCount(), S.weather);
  S.menu = [];
  S.stock = {};
  S.staff = null;
  S.flags.prepared = false;
  S.flags.opened = false;
  S.flags.forest = false;
  S.stats.days++;
  save();
}
function endDay() {
  // carry nothing except money, people and upgrades
  S.menu = [];
  S.stock = {};
  save();
}
/* The seventh morning's story adds a third action (src/58-event.js). */
function apMax() { return S && S.day === 7 ? 3 : 2; }
/* The morning's guest line counts who will really come.  On the seventh night
 * the three feast guests come on top of the walk-ins, and a walk-in never eats
 * a feast dish (dishPool in src/55-service.js): with only the three feast
 * dishes cooked, no walk-in has anything to order and none comes. */
function guestLine() {
  var today = demandText(S.day === 7 ? 2 : 3) || "随意";
  if (S.day !== 7) return "客 " + serveCount() + " 位　想吃 " + today;
  if (S.flags.prepared && !dishPool().length) return "宴客 3 位　路人没有可点的菜";
  return "宴客 3 + 路人 " + serveCount() + " 位　想吃 " + today;
}
function serveCount() {
  var base = 4 + DATA.WEATHER[S.weather].customers + Math.floor(S.rep / 3);
  return Math.max(3, Math.min(9, base));
}

/* A day's cravings are fixed in the morning, so the player can plan the menu
 * around the forecast instead of guessing after the door opens. */
function makeDemand(n, weather) {
  var C = DATA.CRAVING, w = {}, total = 0, i, k;
  for (i = 0; i < C.kinds.length; i++) {
    k = C.kinds[i];
    w[k] = (C.base[k] || 0) + ((C.weather[weather] && C.weather[weather][k]) || 0);
    total += w[k];
  }
  var out = [];
  for (i = 0; i < n; i++) {
    var r = Math.random() * total, pick = C.kinds[0];
    for (var j = 0; j < C.kinds.length; j++) {
      r -= w[C.kinds[j]];
      if (r <= 0) { pick = C.kinds[j]; break; }
    }
    out.push(pick);
  }
  return out;
}
function demandCounts() {
  var c = {}, list = S && S.demand ? S.demand : [];
  for (var i = 0; i < list.length; i++) c[list[i]] = (c[list[i]] || 0) + 1;
  return c;
}
function demandText(max) {
  var c = demandCounts(), arr = [];
  for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) arr.push([k, c[k]]);
  arr.sort(function (a, b) { return b[1] - a[1]; });
  return arr.slice(0, max || 3).map(function (e) {
    return (DATA.KIND_NAME[e[0]] || e[0]) + e[1];
  }).join(" ");
}
function tableCount() { return 4; }
function totalDishes() { return unlockedDishes().length; }
function storySeen(id) { return !!S.seen[id]; }
