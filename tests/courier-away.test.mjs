// 单王's 去别处骑 in the real app, with a handheld that answers PAD.streets.pick: the way there and back by thumb and by keys, a map
// made on the spot, and above all that the story's save, days and money are the same after a ride elsewhere as before it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT, read, runScript, PHONE_STAGES } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";

const DIR = "registry/apps/courier-king/", clone = (v) => JSON.parse(JSON.stringify(v)), settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const cities = createRequire(import.meta.url)("../sdk/dev-streets.js")(), win = {}; new Function("window", read("runtime/streets.js")).call(win, win);
const font = new Function(read("runtime/streets/letters8.js") + "\nreturn LopdaStreetLetters;")();
const plan = (city, name, more) => { const p = { v: 1, name, reach: 1600, credit: "x", lines: [], lakes: [], marks: [], water: [], green: [], ...cities[city], ...more }; p.letters = (win.LopdaStreets || globalThis.LopdaStreets).letters(p, font); return p; };
/* a story in the middle of everything that could go wrong: a year's end tomorrow, a guard and a dinner bought, savings, wishes */
const STORY = { v: 4, day: 20, cash: 340, book: 1200, house: 1, tens: 900, own: false, last: null, sum: { from: 1, orders: 410, km: 90, earned: 5000, cut: 300, crashes: 4, doctor: 100 }, wins: 7, best: 260, heat: 5, goal: 2, year: 1, gear: { guard: 2, helmet: 1, motor: 2, early: 1, food: 1, mood: 1 }, film: 0, quiet: 0, test: { secs: 20 } };

function start({ w = 331, h = 473, lang = "zh", save = STORY, away = null, streets = async () => null, places = null } = {}) {
  const hands = {}, saves = [], sfx = [], guards = [], asked = [], loads = [], menus = [];
  const pad = { lang, on(t, f) { hands[t] = f; }, off(t) { delete hands[t]; }, isDown: () => false, guard: (x) => guards.push(x), menu: (x) => menus.push(clone(x)), sfx: (s) => sfx.push(s), music: { play() {}, stop() {} }, save: (k, v) => saves.push([k, clone(v)]), load: (k) => { loads.push(k); return Promise.resolve(clone(k === "save" ? save : away)); } };
  if (streets) pad.streets = { places: places || undefined, pick: (o) => { asked.push(clone(o)); return streets(o); } };
  const app = boot(join(ROOT, DIR, "index.html"), { pad, seed: 5, now: 1.8e12, stage: { w, h } }), get = app.ctx.get, S = () => get("S");
  const run = (sec) => { for (let i = 0; i < sec * 60; i++) app.frame(); }, key = (b) => { hands.press(b); app.frame(); app.frame(); hands.release(b); app.frame(); };
  const at = (x, y, dx = 0) => { app.pointerRaw("pointerdown", x, y); app.frame(); for (let i = 1; i < 4; i++) { app.pointerRaw("pointermove", x + dx * i / 3, y); app.frame(); } app.pointerRaw("pointerup", x + dx, y); app.frame(); };
  const tap = (x, y, dx = 0) => { const st = get("game").stage; at((st.x + x) * st.k, (st.y + y) * st.k, dx * st.k); };
  const door = (i) => { if (!get("titleMenu")) run(0.1); const b = get("titleMenu").box(i); at(b.x + b.w / 2, b.y + b.h / 2); };
  const back = () => { app.frame(); hands.back(); app.frame(); };
  return { back, menus, app, get, S, U: get("TRIP").U, hands, saves, sfx, guards, asked, loads, run, key, tap, door, story: () => JSON.stringify(get("SAVE")) };
}
/* one map made by the app itself, used by the tests after it */
let kept = null;

test("by thumb: the cover's second door, a place, a map made on the spot, a ride, its result; the story is untouched to the byte", async () => {
  const a = start({ streets: async () => plan("old", "我这里") }); await settle(); a.run(0.3); assert.equal(a.S().phase, "title");
  const before = a.story(), was = a.saves.length; assert.ok(before.includes('"day":20'));
  a.door(1); assert.equal(a.S().phase, "away"); assert.equal(a.get("titleMenu"), null); a.run(0.2); assert.equal(a.asked.length, 0, "nobody is asked before the key is pressed");
  a.tap(80, 204); assert.equal(a.U.mode, "ask"); assert.deepEqual(a.asked, [{ reach: 1600 }]); a.tap(80, 204); assert.equal(a.asked.length, 1, "once");
  await settle(); a.run(0.1); assert.equal(a.S().phase, "ready"); assert.equal(a.S().trip.name, "我这里"); assert.match(a.S().toast.text, /地图做好了/);
  assert.equal(a.S().run.G.map, a.S().trip.map); assert.equal(a.S().run.rivals.length, 3); assert.equal(a.S().run.guard, 0, "the guard stays at home");
  a.tap(30, 195, 110); assert.equal(a.S().phase, "ride"); a.run(1); assert.ok(a.guards.includes("今天还没骑完，现在走就白跑了"));
  a.run(21); assert.equal(a.S().phase, "over"); a.run(2.5); const T = a.S().table.map((r) => r[0]); assert.equal(T[0], "送到"); assert.equal(T[1], "挣了");
  assert.equal(a.U.list.length, 1); assert.equal(a.U.list[0].rides, 1); assert.ok(a.U.list[0].best);
  a.tap(120, 204); assert.equal(a.S().phase, "ready", "again"); assert.ok(a.S().trip); a.back(); assert.equal(a.S().phase, "away"); a.run(0.2);
  a.tap(80, 90); assert.equal(a.S().phase, "ready", "a tap on the lit board rides there"); a.back(); a.run(0.1); a.back(); a.run(0.3); assert.equal(a.S().phase, "title"); assert.equal(a.S().trip, null);
  /* the story: not a byte, not a write */
  assert.equal(a.story(), before); assert.deepEqual(a.saves.slice(was).filter((s) => s[0] !== "away"), []); assert.ok(a.saves.slice(was).length >= 2);
  kept = clone(a.saves.at(-1)[1]); assert.equal(kept.v, 1); assert.ok(JSON.stringify(kept).length < 40000);
  /* and it goes on where it was: home, then day 20 on a drawn map with the guard, dinner and money that were there */
  a.door(0); assert.equal(a.S().phase, "room"); assert.equal(a.S().day, 20); assert.equal(a.S().run.guard, 2); assert.ok(a.get("CK").TOWNS.some((t) => a.get("CK")[t[0]] === a.S().run.G.map));
  a.get("leave")(); a.tap(30, 195, 110); a.run(22); assert.equal(a.S().phase, "over"); const now = JSON.parse(a.story()); assert.equal(now.day, 21); assert.equal(a.saves.at(-1)[0], "save"); assert.ok(now.last, "its year ends as it would have");
});

test("winning or losing, crashing or fined elsewhere never moves the story's money, days, wins or gear", async () => {
  for (const mine of [0, 500]) {
    const a = start({ away: kept }); await settle(); const before = a.story(), was = a.saves.filter((s) => s[0] === "save").length; a.door(1); a.tap(107, 204); assert.equal(a.S().phase, "ready");
    a.tap(30, 195, 110); a.run(3); const R = a.S().run; R.me.earn = mine; R.bills = 75; R.sum.fines = 24; a.get("hear")({ type: "ladder", n: 10 }); assert.ok(!a.S().toast || !/冲单奖/.test(a.S().toast.text), "no prize is promised that nobody pays");
    a.run(20); assert.equal(a.S().phase, "over"); assert.equal(a.S().won, mine > 0); assert.equal(a.story(), before); assert.equal(a.saves.filter((s) => s[0] === "save").length, was);
    const p = a.saves.at(-1)[1].places[0]; assert.equal(p.rides, kept.places[0].rides + 1); assert.ok(mine ? p.heat > kept.places[0].heat : p.heat <= kept.places[0].heat);
  }
});

test("a handheld without street maps has no such door, by touch or by keys, and nothing of it is loaded", async () => {
  const a = start({ streets: null, away: kept }); await settle(); a.run(0.3); const M = a.get("titleMenu"); assert.equal(M.box(1), null); assert.ok(M.box(0)); assert.deepEqual(a.loads, ["save"]);
  a.key("down"); a.key("a"); assert.notEqual(a.S().phase, "away"); assert.equal(a.S().phase, "room");
});

test("by keys alone, there and back", async () => {
  const a = start({ away: kept, streets: async () => null }); await settle(); a.run(0.3);
  a.key("down"); a.key("a"); assert.equal(a.S().phase, "away"); a.key("right"); assert.equal(a.U.card, 1); a.key("a"); assert.equal(a.asked.length, 1); await settle(); a.run(0.1); assert.equal(a.U.mode, "list", "left without a place");
  a.key("left"); assert.equal(a.U.card, 0); a.key("a"); assert.equal(a.S().phase, "ready"); a.key("b"); assert.equal(a.S().phase, "away"); a.key("a"); a.key("right"); a.run(0.6); assert.equal(a.S().phase, "ride"); a.run(21); a.run(2.5); assert.equal(a.S().phase, "over");
  a.key("left"); a.key("a"); assert.equal(a.S().phase, "away"); a.key("b"); a.run(0.2); assert.equal(a.S().phase, "title"); a.key("a"); assert.equal(a.S().phase, "room");
});

test("no connection, no streets, too few of them: it says so, and the next look is a wider one", async () => {
  for (const code of ["offline", "empty", "busy"]) {
    const a = start({ streets: async () => { throw Object.assign(new Error("x"), { code }); } }); await settle(); a.door(1); a.tap(80, 204); await settle(); a.run(0.1); assert.equal(a.U.mode, "list"); assert.ok(a.S().toast.text.length > 4); assert.equal(a.saves.filter((s) => s[0] === "away").length, 0);
  }
  const few = [{ kind: "residential", name: "A", points: [[0, 0], [300, 0]] }], a = start({ streets: async (o) => plan("old", "贴的坐标", { reach: o.reach, streets: few }) }); await settle(); a.door(1);
  a.tap(80, 204); await settle(); a.run(0.1); assert.equal(a.U.mode, "few"); a.tap(80, 204); assert.deepEqual(a.asked.map((o) => o.reach), [1600, 3200]); await settle(); a.run(0.1); assert.equal(a.U.mode, "few"); a.tap(80, 204); assert.equal(a.asked[2].reach, 1600, "then another place");
});

test("many places: one at a time on the board, turned by keys, arrows and a finger, round past the world; a save from a later version is left alone", async () => {
  const p = kept.places[0], many = { v: 1, places: Array.from({ length: 12 }, (_, i) => ({ ...p, id: i, name: "北京国贸" + i })) };
  const a = start({ away: many }); await settle(); a.door(1); a.run(0.1); assert.equal(a.U.card, 0); a.tap(150, 90); assert.equal(a.U.card, 1); a.tap(8, 90); a.tap(8, 90); assert.equal(a.U.card, 12, "the world comes before the first");
  a.tap(110, 90, -60); assert.equal(a.U.card, 0, "drawn to the left: the next"); a.tap(50, 90, 60); assert.equal(a.U.card, 12); a.run(0.5); assert.equal(a.U.slide, 0); assert.equal(a.asked.length, 0, "turning picks nothing"); assert.equal(a.S().phase, "away");
  a.key("left"); a.key("left"); a.key("left"); assert.equal(a.U.card, 9); a.run(8); assert.ok(a.U.ride && a.U.ride.x >= 0 && a.U.ride.x <= 160, "somebody rides there"); a.key("a"); assert.equal(a.S().trip.id, 9);
  a.back(); a.run(0.1); a.tap(26, 204); assert.equal(a.U.mode, "ask"); assert.equal(a.asked.length, 1, "the small key asks for a new place at once");
  const b = start({ away: { v: 2, places: [] }, streets: async () => plan("old", "x") }); await settle(); b.door(1); b.tap(80, 204); await settle(); b.run(0.1); assert.equal(b.S().phase, "ready"); assert.equal(b.saves.filter((s) => s[0] === "away").length, 0);
});

test("every word fits, in both languages, and the second door has room on every phone", async () => {
  for (const lang of ["zh", "en"]) for (const [w, h] of [...PHONE_STAGES, [331, 473], [346, 650]]) {
    const a = start({ w, h, lang, away: kept }); await settle(); a.run(0.1); const m = a.get("titleMenu"), x = m.box(0), y = m.box(1);
    assert.ok(y.x >= 0 && y.x + y.w <= w && y.y >= x.y + x.h && y.y + y.h <= h, `${lang} ${w}x${h}: ${JSON.stringify([x, y])}`); assert.ok(y.h + 16 >= 36, `${y.h}`);
  }
  for (const lang of ["zh", "en"]) {
    const a = start({ lang }), g = a.get("game").g, T = a.get("TRIP"), wide = (t) => g.measure(t);
    for (const k of ["title", "pick", "far", "other", "credit", "made", "offline", "empty", "busy", "win", "lose", "tie", "apart", "record", "hot", "cool"]) assert.ok(wide(T.word(k, lang === "en" ? "ZHOU" : "老周")) <= 156, `${k}: ${wide(T.word(k, "老周"))}`);
    assert.ok(wide(T.word("from")) <= 132); assert.ok(wide(T.word("fresh")) <= 44); assert.ok(wide(T.word("go")) <= 96);
    a.run(0.3); a.door(1); for (const list of ["intro", "asking", "few"]) for (const l of T.lines(list)) assert.ok(wide(l) <= 132, l); for (const l of T.pins()) assert.ok(wide(l) <= 128, l);
    for (const k of ["cover", "sure", "on", "again"]) assert.ok(wide(a.get("WORDS")[k]) <= 96, k); assert.ok(wide(a.get("WORDS").lost) <= 112);
    assert.ok(wide(T.word("other")) <= 70); assert.ok(wide(T.word("was", 28, "+￥288")) <= 156); assert.ok(wide(T.word("making")) <= 150);
  }
});

test("back is one step towards the cover on every screen, a ride is lost only on a second yes, and nothing is written on the way", async () => {
  const a = start({ away: kept }); await settle(); a.run(0.3); assert.deepEqual(a.menus, [], "the cover needs no way back to itself"); const before = a.story(), was = a.saves.length;
  const at = (phase) => { a.run(0.1); assert.equal(a.S().phase, phase); };
  a.door(0); at("room"); assert.deepEqual(a.menus.at(-1), [{ id: "cover", text: "回主菜单" }]); a.back(); at("title"); assert.deepEqual(a.menus.at(-1), []); a.door(0); a.key("b"); at("title");
  a.door(0); a.get("leave")(); at("ready"); a.back(); at("room"); a.get("leave")(); a.key("b"); at("room"); a.key("start"); at("ready");
  /* riding: a breather, then the question, then the cover; whatever else is pressed takes the question back */
  const ride = () => { a.tap(30, 195, 110); at("ride"); a.run(1); };
  ride(); a.back(); at("rest"); assert.equal(a.S().sure, false); a.back(); at("rest"); assert.equal(a.S().sure, true); a.key("up"); assert.equal(a.S().sure, false); a.key("b"); at("ride");
  a.back(); a.back(); a.tap(80, 100); at("ride"); a.back(); assert.equal(a.S().sure, false, "asked anew every time"); a.back(); a.back(); at("title"); assert.equal(a.guards.at(-1), null); assert.equal(a.get("BAND").song, null, "and it is quiet there");
  /* by thumb, and from the runtime's own menu */
  a.door(0); a.get("leave")(); a.run(0.1); ride(); a.back(); a.run(0.1); a.tap(80, 158); assert.equal(a.S().sure, true); a.tap(80, 158); at("title");
  a.door(0); a.get("leave")(); a.run(0.1); ride(); a.hands.menu({ id: "cover" }); at("rest"); assert.equal(a.S().sure, true, "the menu asks too"); a.key("a"); at("title");
  a.door(0); a.hands.menu({ id: "cover" }); at("title"); a.hands.menu({ id: "cover" }); at("title");
  /* elsewhere: the same, by way of the board */
  a.door(1); a.key("a"); at("ready"); assert.ok(a.S().trip); a.back(); at("away"); a.back(); at("title"); a.door(1); a.key("a"); a.run(0.1); ride(); a.back(); a.back(); a.back(); at("title"); assert.equal(a.S().trip, null);
  assert.equal(a.story(), before); assert.equal(a.saves.length, was, "not one write");
  /* the evening's bill leads home, where the day has been counted once */
  a.door(0); a.get("leave")(); a.run(0.1); ride(); a.run(23); at("over"); assert.equal(JSON.parse(a.story()).day, 21); a.back(); assert.notEqual(a.S().phase, "ready"); const evening = a.story(); a.back(); at("title"); a.door(0); a.run(0.1); assert.equal(a.S().phase, "year", "the year's end is read next time"); assert.equal(a.story(), evening);
});

test("on the very first day back leads straight to the cover", async () => {
  const a = start({ save: null }); await settle(); a.run(0.3); a.door(0); a.run(0.1); assert.equal(a.S().phase, "ready"); a.back(); a.run(0.1); assert.equal(a.S().phase, "title");
});

test("the test page still finds its way into the game", () => {
  const html = read(DIR + "index.html"), out = createRequire(import.meta.url)("../experiments/street-game/play.js")(html, kept.places[0].map); assert.ok(out.includes("STREETS.gen=STREETS.away(CK.GEN)"));
});

/* ---- the map one picks from (runtime 1.22.27: the handheld says which places it knows by name) ---- */
const NAMES = createRequire(import.meta.url)("../sdk/dev-streets.js").PLACES, PLACES = (i) => NAMES.map((p) => ({ id: p[0], name: p[i] })), all = { places: PLACES(1) };
const ABROAD = ["shibuya", "midtown", "paris", "london"], HOME = NAMES.map((p) => p[0]).filter((id) => id !== "here" && !ABROAD.includes(id)), HERE = [40, 204], MORE = [120, 204], twice = (a, id) => { const s = a.get("TRIP").spots[id]; a.tap(s[0], s[1]); a.tap(s[0], s[1]); };

test("the handheld's list and the harness's copy of it are the same; the map has every place of it that is in China, where it really is", async () => {
  const str = (lang) => { const c = runScript("runtime/strings.js", { navigator: { language: lang } }); c.LopdaStrings.lang = lang; return (k) => c.LopdaStrings.t(k); }, tz = str("zh"), te = str("en"), src = read("runtime/apps/places.js"), rows = [...src.slice(src.indexOf("var CITIES="), src.indexOf("];", src.indexOf("var CITIES="))).matchAll(/\["([a-z]+)",([-.\d]+),([-.\d]+)\]/g)], ids = rows.map((m) => m[1]);
  assert.deepEqual(NAMES.map((p) => p[0]), ["here", ...ids]); assert.equal(ids.length, 17);
  for (const [id, zh, en] of NAMES) { const k = id === "here" ? "place.here" : "place.c." + id; assert.equal(tz(k), zh); assert.equal(te(k), en); }
  const a = start(all); await settle(); const T = a.get("TRIP"), spots = T.spots; assert.deepEqual(Object.keys(spots).sort(), [...HOME].sort());
  const x = (lon) => 8 + (lon - 90) / 38.4 * 144, y = (lat) => 22 + (46.2 - lat) / 30.36 * 138;
  for (const [, id, lat, lon] of rows) if (spots[id]) assert.ok(Math.hypot(spots[id][2] - x(+lon), spots[id][3] - y(+lat)) < 1.5, id);
  /* no island is forgotten: Taiwan, Hainan, and the small ones far out */
  const land = (lon, lat) => { const i = Math.floor((x(lon) - 8) / 3), j = Math.floor((y(lat) - 22) / 3); return !!(parseInt(T.land[j].charAt(i >> 2), 16) >> 3 - (i & 3) & 1); };
  assert.equal(T.land.length, 46); for (const p of [[121, 24], [120.6, 23], [109.8, 19.2], [112.5, 17.1], [111.7, 16.6], [116.7, 20.7], [123.5, 25.8]]) assert.ok(land(...p), String(p)); for (const p of [[119.3, 24.2], [120, 38.5], [123, 31], [115, 19]]) assert.ok(!land(...p), `sea at ${p}`);
});

test("by thumb: the first tap says a city's name and asks nothing, the second asks for that city; a no comes back to the map", async () => {
  const a = start(all); await settle(); a.run(0.3); a.door(1); a.run(0.3); assert.equal(a.U.mode, "map", "with no place kept the map is the first thing"); assert.equal(a.U.spot, "", "and names nothing yet"); assert.equal(a.asked.length, 0);
  const T = a.get("TRIP"), spots = T.spots, before = a.story(); let n = 0;
  for (const id of HOME) {
    a.tap(...spots[id].slice(0, 2)); assert.equal(a.U.spot, id); assert.equal(a.U.mode, "map"); assert.equal(a.asked.length, n, "named, not asked for"); a.run(0.4); assert.equal(a.asked.length, n);
    a.tap(...spots[id].slice(0, 2)); assert.deepEqual(a.asked.at(-1), { reach: 1600, place: id }); assert.equal(a.asked.length, ++n); assert.equal(a.U.mode, "ask");
    a.tap(...spots.xian.slice(0, 2)); a.key("a"); a.key("b"); assert.equal(a.U.mode, "ask", "nothing else while the handheld asks"); await settle(); a.run(0.1); assert.equal(a.U.mode, "map"); assert.equal(a.U.spot, id, "still named");
  }
  /* another city takes the name over; the empty map, or a finger that slides or lets go elsewhere, starts nothing */
  a.tap(...spots.xinjiekou.slice(0, 2)); a.tap(...spots.xian.slice(0, 2)); assert.equal(a.U.spot, "xian"); a.tap(20, 40); a.tap(150, 150); assert.equal(a.U.spot, "xian"); a.tap(79, 75, 60); a.tap(79, 75, 90); assert.equal(a.asked.length, n);
  a.tap(...spots.xinjiekou.slice(0, 2)); a.tap(...spots.xinjiekou.slice(0, 2), 26); assert.equal(a.U.spot, "bund", "slid on to"); assert.equal(a.asked.length, n);
  /* its tag and the line under the map are the same second tap */
  const t = T.tag(); a.tap(t[0] + t[2] / 2, t[1] + 6); assert.equal(a.asked.at(-1).place, "bund"); await settle(); a.run(0.1); a.tap(80, 174); assert.equal(a.asked.at(-1).place, "bund"); await settle(); a.run(0.1); assert.equal(a.asked.length, n + 2);
  a.back(); a.run(0.2); assert.equal(a.S().phase, "title"); assert.equal(a.story(), before); a.door(1); a.run(0.3); assert.equal(a.U.spot, "", "afresh"); a.tap(80, 174); assert.equal(a.asked.length, n + 2, "with nothing named the line is no key");
  /* every dot is a thumb's own, and its tag leaves its pin in sight */
  const l = HOME.map((id) => spots[id]); l.forEach((p, i) => { assert.ok(p[0] > 9 && p[0] < 151 && p[1] > 26 && p[1] < 156); l.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 16, `${p} ${q}`)); });
  for (const i of [1, 2]) { const b = start({ lang: i === 1 ? "zh" : "en", places: PLACES(i) }); await settle(); b.run(0.1); b.door(1); b.run(0.1); for (const id of HOME) { b.U.spot = id; const q = b.get("TRIP").tag(), s = spots[id]; assert.ok(q[0] >= 6 && q[0] + q[2] <= 154 && q[1] >= 22 && q[1] + q[3] <= 160, `${id} ${q}`); assert.ok(s[0] + 4 < q[0] || s[0] - 4 > q[0] + q[2] || s[1] < q[1] || s[1] - 14 > q[1] + q[3], `${id} hides its pin: ${q}`); } }
});

test("my own place has a key that goes at once, and so has the handheld's page with the cities abroad and the coordinates", async () => {
  const a = start(all); await settle(); a.run(0.3); a.door(1); a.run(0.3);
  a.tap(...HERE); assert.deepEqual(a.asked, [{ reach: 1600, place: "here" }]); await settle(); a.run(0.1); assert.equal(a.U.mode, "map"); a.tap(...MORE); assert.deepEqual(a.asked.at(-1), { reach: 1600 }); await settle(); a.run(0.1); assert.equal(a.U.mode, "map"); assert.equal(a.asked.length, 2);
  a.tap(...HERE, 80); assert.equal(a.asked.length, 2, "let go of elsewhere"); assert.match(read("runtime/apps/places.js"), /"shibuya".*"midtown".*"paris".*"london"/s);
});

test("by keys: the first press names a city, every place and both keys can be reached from any other, and A goes to the lit one", async () => {
  const a = start(all); await settle(); a.run(0.3); a.key("down"); a.key("a"); assert.equal(a.U.mode, "map"); a.key("a"); assert.equal(a.U.spot, HOME[0]); assert.equal(a.asked.length, 0); const ids = [...HOME, "here", "more"], to = {};
  for (const id of ids) to[id] = ["up", "down", "left", "right"].map((k) => { a.U.spot = id; a.key(k); return a.U.spot; });
  for (const from of ids) { const seen = new Set([from]); for (const x of seen) to[x].forEach((y) => seen.add(y)); assert.equal(seen.size, ids.length, `${from}: ${ids.filter((i) => !seen.has(i))}`); }
  a.U.spot = "xian"; a.key("a"); assert.equal(a.asked.at(-1).place, "xian"); await settle(); a.run(0.1); a.U.spot = "here"; a.key("a"); assert.equal(a.asked.at(-1).place, "here"); await settle(); a.run(0.1); a.U.spot = "more"; a.key("start"); assert.deepEqual(a.asked.at(-1), { reach: 1600 }); await settle(); a.run(0.1); a.key("b"); a.run(0.2); assert.equal(a.S().phase, "title");
});

test("with places kept the board comes first, the map one key away and B back again; too few streets asks for the same city wider", async () => {
  const few = [{ kind: "residential", name: "A", points: [[0, 0], [300, 0]] }], a = start({ ...all, away: kept, streets: async (o) => plan("old", "成都春熙路", { reach: o.reach, streets: few }) }); await settle(); a.door(1); a.run(0.1); assert.equal(a.U.mode, "list");
  a.tap(26, 204); assert.equal(a.U.mode, "map"); assert.equal(a.asked.length, 0); a.run(0.1); a.key("b"); assert.equal(a.U.mode, "list"); assert.equal(a.S().phase, "away"); a.tap(26, 204); a.run(0.1);
  twice(a, "chunxi"); await settle(); a.run(0.1); assert.equal(a.U.mode, "few"); a.tap(80, 204); assert.deepEqual(a.asked.at(-1), { reach: 3200, place: "chunxi" }); await settle(); a.run(0.1); assert.equal(a.U.mode, "few"); a.tap(80, 204); assert.equal(a.U.mode, "map", "then another place"); assert.equal(a.asked.length, 2);
  const b = start({ ...all, streets: async () => { throw Object.assign(new Error("x"), { code: "offline" }); } }); await settle(); b.door(1); b.run(0.1); twice(b, "central"); await settle(); b.run(0.1); assert.equal(b.U.mode, "map"); assert.match(b.S().toast.text, /连不上/);
});

test("a city from the map is ridden like any other, and every name fits under the map in both languages", async () => {
  const a = start({ ...all, streets: async () => plan("old", "上海外滩") }), before = JSON.stringify(a.get("SAVE")); await settle(); const story = a.story(), was = a.saves.length; a.door(1); a.run(0.1); twice(a, "bund"); await settle(); a.run(0.1); assert.equal(a.S().phase, "ready"); assert.equal(a.S().trip.name, "上海外滩"); assert.equal(a.story(), story); assert.ok(a.saves.slice(was).every((s) => s[0] === "away")); assert.ok(before);
  for (const lang of ["zh", "en"]) { const b = start({ lang, places: PLACES(lang === "zh" ? 1 : 2) }); await settle(); const g = b.get("game").g, T = b.get("TRIP"); for (const p of NAMES) assert.ok(T.called(g, 148, { name: p[lang === "zh" ? 1 : 2] }).length >= 6 || lang === "zh"); for (const k of ["here", "abroad"]) assert.ok(g.measure(T.word(k)) <= 70, k); for (const k of ["free", "page", "wait", "tap", "twice", "press"]) assert.ok(g.measure(T.word(k)) <= 148, k); }
});

test("the biggest box stays at home too: elsewhere everybody holds five, on the bike and at the foot, and back home it is eight again", async () => {
  const a = start({ away: kept, save: { ...STORY, gear: { ...STORY.gear, box: 3 } } }), art = () => a.get("boxed")("side"); await settle(); const before = a.story(), ART = a.get("ART");
  a.door(1); a.tap(107, 204); assert.equal(a.S().phase, "ready"); assert.ok(a.S().trip); assert.equal(a.S().run.size, 5); assert.equal(a.S().run.calls, 0); assert.equal(art(), ART.side);
  a.back(); a.run(0.1); a.back(); a.run(0.3); a.door(0); assert.equal(a.S().phase, "room"); assert.equal(a.S().run.size, 8); assert.equal(art(), ART.sideBox3); assert.equal(a.story(), before);
});
