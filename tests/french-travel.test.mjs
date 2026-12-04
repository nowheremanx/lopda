// french-travel: the pure play state machine and drill builder on the real course (units 0-6), the free menus'
// notebook keys, the euros and the bill card, the UI's words in both languages, and the gloss that follows the
// reader (profile fr: target fr, gloss ui: the reader's own zh or en). No browser: sdk/lo-learn.js,
// sdk/lo-course.js, src/course-data.js, src/trip.js and the scene files run in node:vm.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const APP = "registry/apps/french-travel";
const read = (...parts) => readFileSync(join(ROOT, ...parts), "utf8");
const SRC = {
  learn: read("sdk", "lo-learn.js"),
  course: read(APP, "src", "course-data.js"),
  locourse: read("sdk", "lo-course.js"),
  scenes: read(APP, "src", "scenes.js"),
  u0: read(APP, "src", "scenes-u0.js"),
  u1: read(APP, "src", "scenes-u1.js"),
  u2: read(APP, "src", "scenes-u2.js"),
  u3: read(APP, "src", "scenes-u3.js"),
  u4: read(APP, "src", "scenes-u4.js"),
  u5: read(APP, "src", "scenes-u5.js"),
  u6: read(APP, "src", "scenes-u6.js"),
  trip: read(APP, "src", "trip.js"),
  cover: read(APP, "src", "cover.js"),
  app: read(APP, "src", "app.js")
};
const FONT = JSON.parse(read("sdk", "fonts", "lopix12.json"));

/* the course's scripts in a vm, with the hooks LoCourse.app would set up (the app's own call has its test).
   The scenes the app loads are src/scenes.js and every unit's file. */
function load(ctx) {
  for (const key of ["learn", "course", "locourse", "scenes", "u0", "u1", "u2", "u3", "u4", "u5", "u6", "trip", "cover"]) {
    vm.runInContext(SRC[key], ctx, { filename: key + ".js" });
  }
  return ctx;
}
function context(lang) {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  load(ctx);
  vm.runInContext("LoCourse.setup({ profile: LoCourse.profiles.fr, ext: Trip.ext, lang: " + JSON.stringify(lang || "zh") + " });", ctx, { filename: "setup.js" });
  return ctx;
}
/* the app's own call: LoCourse.app stands in, so the words and the trip can be read without a screen */
function appCall() {
  const ctx = vm.createContext({ console });
  ctx.window = ctx;
  ctx.PAD = { lang: "en" };
  load(ctx);
  const profiles = ctx.LoCourse.profiles;
  let captured = null;
  ctx.LoCourse = { profiles, app: (opts) => { captured = opts; } };
  vm.runInContext(SRC.app, ctx, { filename: "app.js" });
  return { captured, ctx };
}

const C = context("zh");
const plain = (v) => JSON.parse(JSON.stringify(v));
const COURSE = plain(C.COURSE);
const Play = C.LoCourse.play, Drill = C.LoCourse.drill, LoLearn = C.LoLearn, Scenes = C.Scenes, Trip = C.Trip;
const LESSONS = COURSE.lessons;
const LESSON = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
const actOf = (lesson) => Scenes[lesson.scene].acts;

/* the 331 x 359 stage's LCD: a 165 x 179 surface with the real letters */
function surface(w = 331, h = 359) {
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData() {}
    })
  };
  const ui = LoLearn.ui.create(canvas, { font: FONT });
  ui.fit();
  return ui;
}
const UI = surface();

/* ---------- the course ---------- */

test("course: units 0-6, every lesson in its own scene, the doc's titles", () => {
  assert.deepEqual(COURSE.units.map((u) => u.unit), [0, 1, 2, 3, 4, 5, 6], "the sounds first, then the trip");
  assert.deepEqual(COURSE.units.map((u) => u.lessons), [
    ["u0-1", "u0-2", "u0-3", "u0-4"],
    ["u1-1", "u1-2", "u1-3"],
    ["u2-1", "u2-2", "u2-3"],
    ["u3-1", "u3-2", "u3-3", "u3-4"],
    ["u4-1", "u4-2", "u4-3"],
    ["u5-1", "u5-2", "u5-3"],
    ["u6-1", "u6-2", "u6-3"]
  ]);
  const scenes = {
    "u0-1": "bakerydoor", "u0-2": "bookstall", "u0-3": "fruitstall", "u0-4": "corner",
    "u1-1": "airport", "u1-2": "ticketdesk", "u1-3": "taxi",
    "u2-1": "reception", "u2-2": "reception", "u2-3": "reception",
    "u3-1": "bakery", "u3-2": "terrace", "u3-3": "bistro", "u3-4": "bill",
    "u4-1": "metro", "u4-2": "street", "u4-3": "station",
    "u5-1": "cheese", "u5-2": "boutique", "u5-3": "souvenirs",
    "u6-1": "museum", "u6-2": "pharmacy", "u6-3": "police"
  };
  const titles = {
    "u0-1": "Bonjour 先说", "u0-2": "怎么读", "u0-3": "数字和价钱", "u0-4": "救命六句",
    "u1-1": "入境", "u1-2": "买车票进城", "u1-3": "出租车",
    "u2-1": "入住", "u2-2": "前台要东西", "u2-3": "退房、寄存行李",
    "u3-1": "面包店", "u3-2": "咖啡馆", "u3-3": "小馆点菜", "u3-4": "买单",
    "u4-1": "地铁", "u4-2": "问路", "u4-3": "坐火车去凡尔赛",
    "u5-1": "市场买奶酪", "u5-2": "买衣服", "u5-3": "纪念品和退税",
    "u6-1": "博物馆买票", "u6-2": "药店", "u6-3": "丢了手机"
  };
  assert.deepEqual(LESSONS.map((l) => l.id), Object.keys(scenes), "every lesson is here");
  for (const l of LESSONS) {
    assert.equal(l.scene, scenes[l.id], l.id + " plays in its own scene");
    assert.ok(Scenes[l.scene] && typeof Scenes[l.scene].draw === "function", l.scene + " draws");
    assert.equal(l.title.zh, titles[l.id], l.id + "'s title");
    /* every act a line names is one the scene can draw */
    for (const line of l.lines) {
      if (line.act) assert.ok(actOf(l).includes(line.act), l.id + " line act " + line.act);
      for (const o of line.options || []) {
        if (o.act) assert.ok(actOf(l).includes(o.act), l.id + " option act " + o.act);
        for (const t of o.then || []) if (t.act) assert.ok(actOf(l).includes(t.act), l.id + " then act " + t.act);
      }
    }
    /* every sentence carries French and both glosses */
    for (const line of l.lines) {
      if (line.who === "scene") continue;
      assert.ok(line.fr && line.zh && line.en, l.id + ": a line in three fields");
      for (const o of line.options || []) assert.ok(o.label && o.zh && o.en, l.id + ": a menu row in three fields");
    }
    for (const t of l.teach) assert.ok(t.fr && t.zh && t.en, l.id + ": a teaching card in three fields");
  }
});

/* ---------- play: every lesson ---------- */

test("play: every lesson of every unit reaches its end in both UI languages", () => {
  let played = 0;
  for (const lang of ["zh", "en"]) {
    const ctx = context(lang);
    const play = ctx.LoCourse.play;
    for (const lesson of plain(ctx.COURSE).lessons) {
      const meta = ctx.Scenes[lesson.scene];
      const state = play.start(lesson, {}, 11);
      let choices = 0, frees = 0, serves = 0, steps = 0;
      while (!play.done(state) && steps++ < 300) {
        const cur = plain(play.current(state));
        assert.ok(cur.act === "" || meta.acts.includes(cur.act), lesson.id + ": act " + cur.act + " is in the scene");
        if (cur.kind === "choice") { choices++; play.answer(state, cur.answer); }
        else if (cur.kind === "free") { frees++; play.answer(state, 0); }
        else if (cur.kind === "serve") { serves++; play.answer(state, 0); }
        else play.answer(state, 0);
      }
      assert.ok(play.done(state), lesson.id + " ended");
      assert.equal(play.current(state).kind, "end");
      if (lesson.unit === 0) assert.ok(choices > 0, lesson.id + " asks a question");
      const menus = lesson.lines.filter((l) => l.free === "menu").length;
      if (menus) assert.ok(frees >= menus, lesson.id + " reached its menu");
      assert.equal(serves, lesson.id === "u3-2" || lesson.id === "u3-3" ? 1 : 0, lesson.id + ": one serve moment");
      played++;
    }
  }
  assert.equal(played, LESSONS.length * 2, "every lesson played in both languages");
});

test("play: every wrong key shows its oops, then the choice again with the right sentence", () => {
  let wrongs = 0;
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 23);
    let steps = 0;
    while (!Play.done(state) && steps++ < 500) {
      const cur = Play.current(state);
      if (cur.kind === "choice") {
        const right = cur.choices[cur.answer].text;
        for (let i = 0; i < cur.choices.length; i++) {
          if (cur.choices[i].ok) continue;
          Play.answer(state, i);
          const oops = Play.current(state);
          assert.equal(oops.kind, "oops", lesson.id + ": a wrong key shows the oops");
          assert.ok(oops.en && oops.zh, lesson.id + ": the oops is a line in French and its gloss");
          assert.ok(oops.who === "you" || lesson.cast[oops.who], lesson.id + ": the oops has a speaker");
          Play.answer(state, 0);
          const back = Play.current(state);
          assert.equal(back.kind, "choice", lesson.id + ": the choice comes back");
          assert.equal(back.hint, right, lesson.id + ": the right sentence is shown with the retry");
          wrongs++;
        }
        Play.answer(state, Play.current(state).answer);
      } else Play.answer(state, 0);
    }
    assert.ok(Play.done(state), lesson.id + " ended after every wrong key");
  }
  assert.ok(wrongs > 0, "the course has wrong keys to try");
});

/* ---------- the gloss follows the reader ---------- */

test("gloss: the French line stays French, the gloss is the UI's own language", () => {
  const en = context("en");
  const s = en.LoCourse.play.start(plain(LESSON["u0-1"]), {}, 1);
  const first = plain(en.LoCourse.play.current(s));
  assert.equal(first.en, "Bonjour !", "the French is the target");
  assert.equal(first.zh, "Hello!", "an English UI gets the English gloss");
  const zh = context("zh");
  const s2 = zh.LoCourse.play.start(plain(LESSON["u0-1"]), {}, 1);
  const firstZh = plain(zh.LoCourse.play.current(s2));
  assert.equal(firstZh.en, "Bonjour !");
  assert.equal(firstZh.zh, "你好！", "a Chinese UI gets the Chinese gloss");
});

test("hooks: a teaching card shows the sounds-like line of the UI's own language", () => {
  const en = context("en");
  let cards = plain(en.LoCourse.warm.start(plain(LESSON["u0-2"]), 5)).cards;
  let paris = cards.find((c) => c.en === "Paris");
  assert.ok(paris, "the Paris card is in the warm-up");
  assert.equal(paris.zh, "Paris", "its gloss is the English side");
  assert.equal(paris.hook, "pa-REE (no s)", "its hook is the English sounds-like line");
  const zh = context("zh");
  cards = plain(zh.LoCourse.warm.start(plain(LESSON["u0-2"]), 5)).cards;
  paris = cards.find((c) => c.en === "Paris");
  assert.equal(paris.zh, "巴黎", "its gloss is the Chinese side");
  assert.equal(paris.hook, "巴黎（s 不读）", "its hook is the Chinese sounds-like line");
});

/* ---------- the menus and the bill ---------- */

test("menus: the French titles write drink/main/cuisson/dessert, and every row has a value", () => {
  assert.equal(Trip.pickKey({ fr: "Boissons" }), "drink");
  assert.equal(Trip.pickKey({ fr: "Plats" }), "main");
  assert.equal(Trip.pickKey({ fr: "Cuisson" }), "cuisson");
  assert.equal(Trip.pickKey({ fr: "Desserts" }), "dessert");
  assert.equal(Trip.pickKey({ fr: "Bonjour !" }), "");
  const menus = LESSONS.flatMap((l) => l.lines.filter((x) => x.free === "menu"));
  assert.deepEqual(menus.map((l) => [l.fr, Trip.pickKey(l)]),
    [["Boissons", "drink"], ["Plats", "main"], ["Desserts", "dessert"]],
    "3-3's Cuisson menu is a steak row's then: the three top-level menus");
  /* the steak row opens the doneness menu, and every row stores its own value */
  const steak = LESSON["u3-3"].lines.find((l) => l.fr === "Plats").options[0];
  const cuisson = steak.then.find((t) => t.free === "menu");
  assert.equal(Trip.pickKey(cuisson), "cuisson");
  for (const line of menus.concat([cuisson])) {
    for (const o of line.options) {
      assert.equal(o.pick, Trip.pickKey(line), o.label + " writes the menu's key");
      assert.ok(o.value, o.label + " has a value");
      assert.equal(o.item, o.value, o.label + " stores its item as the value");
    }
  }
});

test("bill: a set menu is 22,00 €, the carafe is free, and there is no tax or tip", () => {
  assert.equal(Trip.money(2200), "22,00 €");
  assert.equal(Trip.money(0), "0,00 €");
  assert.equal(Trip.money(250), "2,50 €");
  assert.equal(Trip.totalText(2200, "zh"), "一共 22,00 €");
  assert.equal(Trip.totalText(2200, "en"), "Total 22,00 €");
  const b = plain(Trip.bill({ main: "steak", dessert: "brulee" }));
  assert.deepEqual(b.items, [
    { key: "menu", item: "Menu", cents: 2200 },
    { key: "carafe", item: "Carafe d'eau", cents: 0 }
  ]);
  assert.deepEqual(b.dishes, [{ key: "main", item: "steak" }, { key: "dessert", item: "brulee" }]);
  assert.equal(b.total, 2200);
  assert.deepEqual(plain(Trip.bill(null)).dishes, [], "junk is not a dish");
  assert.deepEqual(plain(Trip.DEFAULT_PICKS), { main: "steak", cuisson: "a-point", dessert: "brulee" });
  assert.deepEqual(plain(Trip.unitPicks({})), plain(Trip.DEFAULT_PICKS));
  assert.deepEqual(plain(Trip.unitPicks({ u3: { main: "poulet", dessert: "tarte" } })), { main: "poulet", dessert: "tarte" });
});

test("receipt: the dishes picked, Menu 22,00 €, Carafe d'eau 0,00 €, total and the note", () => {
  let data = plain(Trip.receiptData({ u3: { main: "steak", cuisson: "a-point", dessert: "tarte" } }));
  assert.deepEqual(data.items, [
    { name: "Menu", price: "22,00 €" },
    { name: "Carafe d'eau", price: "0,00 €" }
  ]);
  assert.deepEqual(data.dishes, [
    { key: "main", fr: "steak-frites", gloss: "牛排薯条" },
    { key: "dessert", fr: "tarte aux pommes", gloss: "苹果挞" }
  ]);
  assert.equal(data.total, "22,00 €");
  assert.equal(data.totalLine, "一共 22,00 €");
  assert.equal(data.note, "服务费已含。");
  /* the bill an English UI reads: the gloss and the note in English */
  C.PAD = { lang: "en" };
  data = plain(Trip.receiptData({ u3: { main: "steak", dessert: "tarte" } }));
  assert.deepEqual(data.dishes.map((d) => d.gloss), ["steak and fries", "apple tart"]);
  assert.equal(data.totalLine, "Total 22,00 €");
  assert.equal(data.note, "Service included.");
  assert.equal(Trip.dishLabel("steak"), "steak-frites / steak and fries");
  assert.deepEqual(plain(Trip.dishLines("steak")), ["steak-frites", "steak and fries"]);
  delete C.PAD;
  assert.equal(Trip.dishLabel("steak"), "steak-frites / 牛排薯条");
  assert.deepEqual(plain(Trip.dishLines("steak")), ["steak-frites", "牛排薯条"]);
});

test("bill: 3-3's picks reach 3-4's bill, and the total is the menu's 22 €", () => {
  const lesson = plain(LESSON["u3-3"]);
  const state = Play.start(lesson, {}, 7);
  let steps = 0;
  while (!Play.done(state) && steps++ < 60) {
    const cur = Play.current(state);
    if (cur.kind === "free") {
      const want = cur.title.en === "Cuisson" ? "à point"
        : cur.title.en === "Desserts" ? "une tarte aux pommes" : "le steak-frites";
      const at = cur.options.findIndex((o) => o.label === want);
      assert.ok(at >= 0, "a row for " + want);
      Play.answer(state, at);
      continue;
    }
    if (cur.kind === "choice") { Play.answer(state, cur.answer); continue; }
    Play.answer(state, 0);
  }
  assert.ok(Play.done(state), "3-3 played to its end");
  const picks = plain(Play.picks(state));
  assert.deepEqual(picks, { main: "steak", cuisson: "a-point", dessert: "tarte" });
  const data = plain(Trip.receiptData({ u3: picks }));
  assert.deepEqual(data.dishes.map((d) => d.fr), ["steak-frites", "tarte aux pommes"]);
  assert.equal(data.total, "22,00 €", "the set menu's price covers main and dessert");
  /* a menu row with no doneness (the chicken) leaves no cuisson in the notebook */
  const chicken = Play.start(plain(LESSON["u3-3"]), {}, 3);
  steps = 0;
  while (!Play.done(chicken) && steps++ < 60) {
    const cur = Play.current(chicken);
    if (cur.kind === "free") {
      const at = cur.title.en === "Desserts" ? 1 : cur.options.findIndex((o) => o.label === "le poulet rôti");
      Play.answer(chicken, at);
      continue;
    }
    Play.answer(chicken, cur.kind === "choice" ? cur.answer : 0);
  }
  assert.deepEqual(plain(Play.picks(chicken)), { main: "poulet", dessert: "mousse" });
  assert.deepEqual(plain(Trip.receiptData({ u3: Play.picks(chicken) })).dishes.map((d) => d.fr), ["poulet rôti", "mousse au chocolat"]);
});

/* ---------- the drill ---------- */

function rightAnswer(ex) {
  if (ex.type === "meaning" || ex.type === "english" || ex.type === "listen") return ex.answer;
  if (ex.type === "fill") {
    const used = new Set();
    return ex.gapWords.map((g) => {
      const i = ex.tiles.findIndex((t, j) => !used.has(j) && t === g);
      assert.ok(i >= 0, "a tile for " + g);
      used.add(i);
      return i;
    });
  }
  if (ex.type === "order") {
    const used = new Set();
    return ex.seq.map((w) => {
      const i = ex.tiles.findIndex((t, j) => !used.has(j) && t === w);
      assert.ok(i >= 0, "a tile for " + w);
      used.add(i);
      return i;
    });
  }
  assert.fail("unknown type " + ex.type);
}

test("drill: every lesson builds every question, and each one checks a right and a wrong answer", () => {
  const kinds = new Set();
  for (const lesson of LESSONS) {
    const list = Drill.build(lesson, 3);
    list.forEach((ex) => kinds.add(ex.type));
    assert.equal(list.length, lesson.drill.length, lesson.id + ": one question per drill item");
    for (const ex of list) {
      assert.ok(["pick", "fill", "build"].includes(ex.view), ex.type + " has a view");
      assert.equal(plain(LoLearn.ex.check(ex, rightAnswer(ex))).ok, true, lesson.id + " " + ex.type + ": the right answer is right");
      const bad = ex.type === "fill" || ex.type === "order" ? [] : (rightAnswer(ex) + 1) % ex.options.length;
      assert.equal(plain(LoLearn.ex.check(ex, bad)).ok, false, lesson.id + " " + ex.type + ": a wrong answer is wrong");
      const again = Drill.again(ex, lesson, 17);
      assert.equal(again.type, ex.type);
      assert.equal(plain(LoLearn.ex.check(again, rightAnswer(again))).ok, true, "the retry is right");
    }
  }
  for (const type of ["meaning", "english", "fill", "order", "listen"]) {
    assert.ok(kinds.has(type), "the course asks a " + type + " question");
  }
});

/* ---------- the phrases ---------- */

test("phrases: every phrase asks from its line, in French and its gloss", () => {
  let asked = 0;
  for (const lesson of LESSONS) {
    for (const phrase of lesson.phrases) {
      const text = plain(Drill.phraseText(lesson, phrase));
      assert.ok(text.en && text.zh, phrase.id + ": a phrase is French and a gloss");
      assert.equal(text.en, lesson.lines[phrase.line].fr, phrase.id + ": the line it points at is the sentence");
      for (const kind of Drill.REVIEW_TYPES) {
        const ex = Drill.review(lesson, phrase, 3, "zh", kind);
        assert.ok(ex, phrase.id + " " + kind + ": an exercise");
        assert.equal(plain(LoLearn.ex.check(ex, rightAnswer(ex))).ok, true, phrase.id + " " + kind + ": right");
        const bad = ex.type === "fill" || ex.type === "order" ? [] : (rightAnswer(ex) + 1) % ex.options.length;
        assert.equal(plain(LoLearn.ex.check(ex, bad)).ok, false, phrase.id + " " + kind + ": wrong");
        asked++;
      }
    }
  }
  assert.ok(asked >= 100, "every phrase was asked four ways: " + asked);
});

/* ---------- the app's own words and its call ---------- */

test("app: the call names a French course, the save key and the whole trip", () => {
  const { captured } = appCall();
  assert.ok(captured, "the app calls LoCourse.app");
  assert.equal(captured.key, "french-travel-state", "the save key never changes once released");
  assert.equal(captured.testHook, "__ft", "the e2e reads window.__ft");
  assert.equal(captured.profile.target, "fr", "the learned language is French");
  assert.equal(captured.profile.gloss, "ui", "the gloss is the reader's own language");
  assert.deepEqual(plain(captured.course).lessons.map((l) => l.id), LESSONS.map((l) => l.id), "the course data");
  assert.ok(captured.ext && captured.ext.receipt, "the hooks come from src/trip.js");
  assert.deepEqual(plain(captured.trip).map((u) => u.n), [0, 1, 2, 3, 4, 5, 6], "the whole trip, unit 0 first");
  assert.deepEqual(plain(captured.trip).map((u) => u.en), ["French basics", "Arrival", "Hotel", "Eating", "Getting around", "Shopping", "Sights & trouble"]);
  assert.deepEqual(plain(captured.trip).map((u) => u.zh), ["法语打底", "抵达", "酒店", "吃", "出行", "买", "景点和麻烦"]);
});

test("app: every word of the UI in both languages, and every key CN Trip's UI has", () => {
  const { captured } = appCall();
  const zh = Object.keys(captured.words.zh).sort(), en = Object.keys(captured.words.en).sort();
  assert.deepEqual(zh, en, "both languages have the same keys");
  assert.ok(zh.includes("hookLike"), "the sounds-like line has its word");
  assert.ok(!zh.includes("askTone"), "a French course asks no tone");
  assert.equal(captured.words.en.title, "French for Travel");
  assert.equal(captured.words.zh.title, "法语·旅游篇");
  assert.equal(captured.words.en.hookLike, 'like "{hook}"');
  assert.equal(captured.words.zh.hookLike, '像 "{hook}"');
  assert.equal(captured.words.en.askEnglish, "Choose the French");
  assert.equal(captured.words.zh.askEnglish, "选出它的法语");
  assert.equal(captured.words.en.askMatch, "Match the pairs");
  assert.equal(captured.words.zh.askMatch, "把法语和意思配对");
  assert.equal(captured.words.en.noVoice, "French speech is unavailable; you can keep studying.");
  assert.equal(captured.words.zh.noVoice, "法语朗读暂不可用；仍可继续学习。");
  assert.equal(captured.words.en.legacy, "French speech needs a newer handheld; keep studying.");
  assert.equal(captured.words.zh.legacy, "此版本不支持法语朗读；仍可继续学习。");
  assert.equal(captured.words.en.receiptNote, "Service included.");
  assert.equal(captured.words.zh.receiptNote, "服务费已含。");
  assert.equal(captured.words.en.receiptNote, Trip.RECEIPT_NOTE.en, "the bill card's note and the UI's word agree");
  assert.equal(captured.words.zh.receiptNote, Trip.RECEIPT_NOTE.zh);
  /* CN Trip's UI keys are all here but its tone question */
  const src = read("registry", "apps", "chinese-travel", "src", "app.js");
  const m = /var WORDS = \{[\s\S]*?\n  \};/.exec(src);
  assert.ok(m, "chinese-travel's WORDS is in its source");
  const cnWords = vm.runInNewContext(m[0] + "\nWORDS;");
  for (const k of Object.keys(cnWords.zh)) {
    if (k === "askTone") continue;
    assert.ok(Object.prototype.hasOwnProperty.call(captured.words.zh, k), "the French UI keeps the key " + k);
    assert.ok(Object.prototype.hasOwnProperty.call(captured.words.en, k), "and its English " + k);
  }
});

/* ---------- lengths at the smallest screen ---------- */

test("text: no French line, gloss or menu row runs off the 165 x 179 LCD", () => {
  let n = 0;
  const wide = (t) => {
    const lines = Array.from(UI.wrap(t, 147, 1));
    assert.ok(lines.length >= 1 && lines.length <= 2, JSON.stringify(t) + ": " + lines.length + " lines at 147 px");
    n++;
  };
  for (const lesson of LESSONS) {
    for (const line of lesson.lines) {
      if (line.fr) wide(line.fr);
      if (line.zh) wide(line.zh);
      if (line.en) wide(line.en);
      for (const w of line.wrong || []) { wide(w.fr); wide(w.zh); wide(w.en); wide(w.oops.fr); wide(w.oops.zh); wide(w.oops.en); }
      for (const o of line.options || []) {
        wide(o.label);
        if (o.say) wide(o.say);
        for (const t of o.then || []) {
          if (t.fr) { wide(t.fr); wide(t.zh); wide(t.en); }
          for (const oo of t.options || []) { wide(oo.label); if (oo.say) wide(oo.say); if (oo.react) { wide(oo.react.fr); wide(oo.react.zh); wide(oo.react.en); } }
        }
        if (o.react) { wide(o.react.fr); wide(o.react.zh); wide(o.react.en); }
      }
    }
  }
  assert.ok(n > 80, "checked " + n + " texts");
});

/* ---------- the scenes draw, in four tones ---------- */

test("scenes: every used scene and act draws in four tones at two times", () => {
  for (const lesson of LESSONS) {
    const meta = Scenes[lesson.scene];
    for (const act of ["", ...meta.acts]) for (const t of [0, 1000]) {
      const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
      const show = act === "serve" ? ["steak", "tarte"] : null;
      assert.doesNotThrow(() => meta.draw(g, t, { talk: null, act, show }), lesson.scene + " " + act);
      for (let i = 0; i < g.buf.length; i++) assert.ok(g.buf[i] >= 0 && g.buf[i] <= 3, lesson.scene + " " + act + ": byte " + i);
    }
  }
});
