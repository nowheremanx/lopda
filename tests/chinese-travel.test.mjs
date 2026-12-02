// chinese-travel: the pure play state machine and drill builder on the real course (units 0-6), the tone
// question the course brings (ext.drills), the bill in kuai, the UI's words in both languages, and the pinyin
// every line, key and phrase must carry (profile zh: target zh, gloss en, reading py). No browser:
// sdk/lo-learn.js, sdk/lo-course.js, src/course-data.js, src/trip.js and the scene files run in node:vm.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const APP = "registry/apps/chinese-travel";
const read = (...parts) => readFileSync(join(ROOT, ...parts), "utf8");
const SRC = {
  learn: read("sdk", "lo-learn.js"),
  course: read(APP, "src", "course-data.js"),
  locourse: read("sdk", "lo-course.js"),
  trip: read(APP, "src", "trip.js"),
  scenes: read(APP, "src", "scenes.js"),
  cover: read(APP, "src", "cover.js"),
  app: read(APP, "src", "app.js")
};
const FONT = JSON.parse(read("sdk", "fonts", "lopix12.json"));
const UNIT_SCENES = readdirSync(join(ROOT, APP, "src")).filter((n) => /^scenes-u\d+\.js$/.test(n)).sort();

/* the course's five scripts in a vm, with the hooks LoCourse.app would set up (the app's own call has its test) */
function load(ctx) {
  for (const key of ["learn", "course", "locourse", "trip", "scenes", "cover"]) {
    vm.runInContext(SRC[key], ctx, { filename: key + ".js" });
    if (key === "scenes") for (const f of UNIT_SCENES) vm.runInContext(read(APP, "src", f), ctx, { filename: f });
  }
  return ctx;
}
function context() {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  load(ctx);
  vm.runInContext("LoCourse.setup({ profile: LoCourse.profiles.zh, ext: Trip.ext });", ctx, { filename: "setup.js" });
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

const C = context();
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

test("course: the whole trip, unit 0 before units 1-6, every lesson in its own scene", () => {
  assert.deepEqual(COURSE.units.map((u) => u.unit), [0, 1, 2, 3, 4, 5, 6], "the pinyin start, then the trip");
  assert.deepEqual(COURSE.units.map((u) => u.lessons), [
    ["u0-1", "u0-2", "u0-3", "u0-4"],
    ["u1-1", "u1-2", "u1-3", "u1-4"],
    ["u2-1", "u2-2", "u2-3", "u2-4"],
    ["u3-1", "u3-2", "u3-3"],
    ["u4-1", "u4-2", "u4-3", "u4-4"],
    ["u5-1", "u5-2", "u5-3", "u5-4"],
    ["u6-1", "u6-2", "u6-3", "u6-4"]
  ]);
  const scenes = {
    "u0-1": "park", "u0-2": "lane", "u0-3": "fruit", "u0-4": "corner",
    "u1-1": "border", "u1-2": "simcard", "u1-3": "maglev", "u1-4": "taxi",
    "u2-1": "metro", "u2-2": "pickup", "u2-3": "bund", "u2-4": "railway",
    "u3-1": "lobby", "u3-2": "room", "u3-3": "lobby",
    "u4-1": "breakfast", "u4-2": "xlb", "u4-3": "xlb", "u4-4": "milktea",
    "u5-1": "store", "u5-2": "market", "u5-3": "souvenir", "u5-4": "clothes",
    "u6-1": "gate", "u6-2": "pharmacy", "u6-3": "lostdesk", "u6-4": "police"
  };
  for (const l of LESSONS) {
    assert.equal(l.scene, scenes[l.id], l.id + " plays in its own scene");
    assert.ok(Scenes[l.scene] && typeof Scenes[l.scene].draw === "function", l.scene + " draws");
    /* every act a line names is one the scene can draw */
    for (const line of l.lines) {
      if (line.act) assert.ok(actOf(l).includes(line.act), l.id + " line act " + line.act);
      for (const o of line.options || []) if (o.act) assert.ok(actOf(l).includes(o.act), l.id + " option act " + o.act);
    }
  }
  const titles = {
    "u0-1": "四个声调", "u0-2": "难发的音", "u0-3": "数字和价钱", "u0-4": "救命十句",
    "u1-1": "入境", "u1-2": "买电话卡", "u1-3": "坐磁浮", "u1-4": "打车去酒店",
    "u2-1": "坐地铁", "u2-2": "网约车", "u2-3": "问路去外滩", "u2-4": "高铁去苏州",
    "u3-1": "入住", "u3-2": "找前台帮忙", "u3-3": "退房",
    "u4-1": "早点摊", "u4-2": "小笼包馆点菜", "u4-3": "扫码买单", "u4-4": "奶茶店",
    "u5-1": "便利店", "u5-2": "市场讲价", "u5-3": "买纪念品", "u5-4": "试衣服",
    "u6-1": "景点买票", "u6-2": "药店", "u6-3": "手机丢了", "u6-4": "问警察"
  };
  assert.deepEqual(LESSONS.map((l) => l.id).sort(), Object.keys(scenes).sort(), "every lesson is named here");
  for (const id of Object.keys(titles)) assert.equal(LESSON[id].title.zh, titles[id], id + "'s title");
});

/* ---------- play: every lesson, both walks ---------- */

test("play: every lesson reaches its end by taking the first right answer and the first free key", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 11);
    let choices = 0, frees = 0, serves = 0, steps = 0;
    while (!Play.done(state) && steps++ < 800) {
      const cur = Play.current(state);
      assert.ok(cur.act === "" || actOf(lesson).includes(cur.act), lesson.id + ": act " + cur.act + " is in the scene");
      if (cur.kind === "choice") { choices++; Play.answer(state, cur.answer); }
      else if (cur.kind === "free") { frees++; Play.answer(state, 0); }
      else if (cur.kind === "serve") { serves++; Play.answer(state, 0); }
      else Play.answer(state, 0);
    }
    assert.ok(Play.done(state), lesson.id + " ended");
    assert.equal(Play.current(state).kind, "end");
    assert.ok(choices > 0, lesson.id + " asks something");
    if (lesson.lines.some((l) => l.free)) assert.ok(frees > 0, lesson.id + " has its menu");
    assert.equal(serves, lesson.id === "u4-2" ? 1 : 0, lesson.id + ": the meal's one serve moment");
  }
});

test("play: every wrong key shows its oops, then the right sentence, then the same choice again", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 23);
    let wrongs = 0, steps = 0;
    while (!Play.done(state) && steps++ < 1200) {
      const cur = Play.current(state);
      if (cur.kind === "choice") {
        const right = cur.choices[cur.answer].text;
        for (let i = 0; i < cur.choices.length; i++) {
          if (cur.choices[i].ok) continue;
          Play.answer(state, i);
          const oops = Play.current(state);
          assert.equal(oops.kind, "oops", lesson.id + ": a wrong key shows the oops");
          assert.ok(oops.zh && oops.en && oops.py, lesson.id + ": the oops is a line in three lines");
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
    assert.ok(wrongs > 0, lesson.id + " has a wrong key to try");
  }
});

test("play: every line, key and phrase the app hands back carries its pinyin", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 31);
    const saw = new Set();
    let steps = 0;
    while (!Play.done(state) && steps++ < 800) {
      const cur = Play.current(state);
      if ((cur.kind === "line" || cur.kind === "oops") && cur.zh) {
        assert.ok(cur.py, lesson.id + ": a line carries its py: " + cur.zh);
        assert.ok(cur.en, lesson.id + ": a line carries its English: " + cur.zh);
        saw.add(cur.kind);
      }
      if (cur.kind === "choice") {
        if (cur.hint) assert.ok(cur.hintPy, lesson.id + ": the hint sentence carries its py");
        cur.choices.forEach((c) => assert.ok(c.py, lesson.id + ": every key carries its py: " + c.text));
      }
      /* lo-course 0.2.0's free screen hands a menu row its label only (the reading is in the course data below) */
      if (cur.kind === "choice") Play.answer(state, cur.answer);
      else Play.answer(state, 0);
    }
    assert.ok(saw.has("line"), lesson.id + " shows lines");
    /* the menu rows' readings are in the course data (the free screen draws the label alone in lo-course 0.2.0) */
    for (const line of lesson.lines) {
      for (const o of line.options || []) {
        assert.ok(o.py, lesson.id + ": the menu key " + o.label + " carries its reading");
        if (o.say) assert.ok(o.sayPy, lesson.id + ": and its sentence " + o.say + " carries its own");
      }
    }
  }
});

/* ---------- the bill ---------- */

test("bill: the kuai of a set of picks, no tax, no tip, and the house's two before any order", () => {
  assert.deepEqual(plain(Trip.bill({ drink: "茶", main: "小笼包" })), {
    items: [{ key: "drink", item: "茶", kuai: 10 }, { key: "main", item: "小笼包", kuai: 28 }], total: 38
  });
  assert.deepEqual(plain(Trip.bill({ drink: "可乐", main: "馄饨", side: "炒青菜" })), {
    items: [{ key: "drink", item: "可乐", kuai: 6 }, { key: "main", item: "馄饨", kuai: 18 }, { key: "side", item: "炒青菜", kuai: 18 }], total: 42
  });
  assert.deepEqual(plain(Trip.bill({ drink: "茶", main: "葱油拌面" })), {
    items: [{ key: "drink", item: "茶", kuai: 10 }, { key: "main", item: "葱油拌面", kuai: 15 }], total: 25
  });
  /* junk, an unknown dish and a skipped course are not lines on the bill */
  assert.equal(plain(Trip.bill({ drink: "茶", main: "pizza" })).items.length, 1);
  assert.deepEqual(plain(Trip.bill(null)), { items: [], total: 0 });
  assert.deepEqual(plain(Trip.bill({})), { items: [], total: 0 });
  /* 4-3 before 4-2 was played: the house's usual tea and dumplings */
  assert.deepEqual(plain(Trip.DEFAULT_PICKS), { drink: "茶", main: "小笼包" });
  assert.deepEqual(plain(Trip.bill(Trip.unitPicks({}))), plain(Trip.bill(Trip.DEFAULT_PICKS)));
  assert.deepEqual(plain(Trip.bill(Trip.unitPicks({ u4: {} }))), plain(Trip.bill(Trip.DEFAULT_PICKS)));
  assert.deepEqual(plain(Trip.bill(Trip.unitPicks({ u4: { drink: "可乐", main: "小笼包" } }))),
    { items: [{ key: "drink", item: "可乐", kuai: 6 }, { key: "main", item: "小笼包", kuai: 28 }], total: 34 });
  /* the prices the content gives, by the dish's own name */
  assert.deepEqual(plain(Trip.PRICES), { "茶": 10, "可乐": 6, "小笼包": 28, "馄饨": 18, "葱油拌面": 15, "炒青菜": 18 });
  /* every dish 4-2 can order is a dish the scenes can draw and the bill can price */
  for (const line of LESSON["u4-2"].lines) {
    for (const o of line.options || []) {
      if (!o.item) continue;
      assert.ok(Scenes.dishes[o.item], "Scenes.dishes draws " + o.item);
      assert.ok(Trip.PRICES[o.item] > 0, o.item + " has a price");
    }
  }
});

test("money: 块 in the Chinese UI, kuai in the English one", () => {
  assert.equal(Trip.money(10, "zh"), "10 块");
  assert.equal(Trip.money(38, "zh"), "38 块");
  assert.equal(Trip.money(0, "zh"), "0 块");
  assert.equal(Trip.money(10, "en"), "10 kuai");
  assert.equal(Trip.money(38, "en"), "38 kuai");
  assert.equal(Trip.totalText(38, "zh"), "一共 38 块");
  assert.equal(Trip.totalText(38, "en"), "Total 38 kuai");
  /* no language given: the phone decides (zh when there is no PAD, as in this vm) */
  assert.equal(Trip.money(28), "28 块");
  const data = plain(Trip.receiptData({ u4: { drink: "茶", main: "小笼包" } }));
  assert.deepEqual(data.items, [{ name: "茶", price: "10 块" }, { name: "小笼包", price: "28 块" }]);
  assert.equal(data.total, "38 块");
  assert.equal(data.totalLine, "一共 38 块");
});

/* ---------- the menu's notebook keys ---------- */

test("menus: 饮料/点心/蔬菜 write drink/main/side, and 4-2's serve line lays those three", () => {
  assert.equal(Trip.pickKey({ zh: "饮料", en: "Drinks" }), "drink");
  assert.equal(Trip.pickKey({ zh: "点心", en: "Dumplings & noodles" }), "main");
  assert.equal(Trip.pickKey({ zh: "蔬菜", en: "Greens" }), "side");
  assert.equal(Trip.pickKey({ zh: "账单", en: "Bill" }), "");
  const menus = LESSON["u4-2"].lines.filter((l) => l.free === "menu");
  assert.deepEqual(menus.map((l) => [l.zh, Trip.pickKey(l)]), [["饮料", "drink"], ["点心", "main"], ["蔬菜", "side"]]);
  const serve = LESSON["u4-2"].lines.find((l) => l.who === "scene");
  assert.deepEqual(serve.show, ["drink", "main", "side"]);
  /* an order stores the dish's hanzi under the title's key; a row with no dish stores nothing */
  const state = Play.start(LESSON["u4-2"], {}, 5);
  let steps = 0;
  while (!Play.done(state) && steps++ < 300) {
    const cur = Play.current(state);
    if (cur.kind === "free") {
      const i = cur.options.findIndex((o) => o.label === "可乐");
      if (i >= 0) { Play.answer(state, i); continue; }
    }
    if (cur.kind === "choice") Play.answer(state, cur.answer);
    else Play.answer(state, 0);
  }
  assert.equal(plain(Play.picks(state)).drink, "可乐", "the drink went into the notebook by its hanzi");
  /* the serve moment lays exactly what the notebook ordered */
  const state2 = Play.start(LESSON["u4-2"], {}, 5);
  steps = 0;
  let served = null;
  while (!Play.done(state2) && steps++ < 300) {
    const cur = Play.current(state2);
    if (cur.kind === "serve") { served = plain(cur.show); break; }
    if (cur.kind === "choice") Play.answer(state2, cur.answer);
    else Play.answer(state2, 0);
  }
  assert.deepEqual(served, [{ key: "drink", item: "茶" }, { key: "main", item: "小笼包" }, { key: "side", item: "炒青菜" }],
    "the first row of each menu is on the table");
});

/* ---------- the tone question ---------- */

test("drill: the tone question asks the four syllables and checks the character's own", () => {
  const lesson = LESSON["u0-1"];
  const tones = plain(Drill.build(lesson, 3)).filter((ex) => ex.type === "tone");
  assert.equal(tones.length, 4, "four tone questions, one per tone (owner 12-02: travel words, not ma ma ma ma)");
  /* 喝 hē, 茶 chá, 好 hǎo, 要 yào: one word the trip uses in each tone */
  const right = { "喝": "hē", "茶": "chá", "好": "hǎo", "要": "yào" };
  const seen = new Set();
  for (const ex of tones) {
    assert.equal(ex.view, "pick", "a tone question is a pick");
    assert.equal(ex.ask, "askTone", "it asks for the tone");
    assert.ok(right[ex.big], "it shows the character: " + ex.big);
    assert.equal(ex.say, ex.big, "the phone says the character");
    assert.equal(ex.autoSay, true, "on show, without a tap");
    assert.equal(ex.options.length, 4);
    /* the same syllable in tones 1 to 4, in tone order */
    const base = right[ex.big].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    assert.deepEqual(ex.options.map((o) => o.text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")), [base, base, base, base]);
    assert.deepEqual(ex.options.map((o) => o.text.normalize("NFD").match(/[\u0304\u0301\u030C\u0300]/)[0]),
      ["\u0304", "\u0301", "\u030C", "\u0300"], "tones 1 to 4 in order");
    assert.equal(ex.options[ex.answer].text, right[ex.big], ex.big + "'s own tone is the right key");
    assert.equal(plain(LoLearn.ex.check(ex, ex.answer)).ok, true);
    assert.equal(plain(LoLearn.ex.check(ex, (ex.answer + 1) % 4)).ok, false);
    const card = lesson.teach.find((t) => t.zh === ex.big);
    assert.ok(card, ex.big + " was a teaching card");
    assert.equal(ex.options[ex.answer].text, card.py, ex.big + "'s right key is its card's reading");
    assert.match(card.en, /^tone [1-4]: /, ex.big + "'s card names its tone, so the match board pairs a word with its tone");
    seen.add(ex.big);
  }
  assert.equal(seen.size, 4, "all four characters were asked");
  const again = Drill.again(tones[0], lesson, 77);
  assert.equal(again.type, "tone");
  assert.equal(again.big, tones[0].big);
  assert.equal(plain(LoLearn.ex.check(again, again.answer)).ok, true);
  /* no 妈 麻 马 骂 and no "hemp" anywhere in the lesson */
  assert.ok(!/[麻骂]|hemp/.test(JSON.stringify(lesson)), "the ma/hemp set is gone");
  assert.deepEqual(lesson.drill.map((d) => d.type), ["tone", "tone", "tone", "tone", "pair", "meaning", "listen"]);
});

test("drill: the tone pair says one of 汤 tāng / 糖 táng and keys each with hanzi, English and pinyin", () => {
  const lesson = LESSON["u0-1"];
  const pair = plain(Drill.build(lesson, 5)).find((ex) => ex.type === "pair");
  assert.ok(pair, "0-1 asks a tone pair");
  assert.equal(pair.view, "pick");
  assert.equal(pair.say, "糖", "the phone says táng");
  assert.equal(pair.big, "", "by ear: the card shows no answer");
  assert.equal(pair.quietBig, "táng", "with no voice, the said word's pinyin");
  assert.deepEqual(pair.options.map((o) => [o.text, o.py]), [["汤 soup", "tāng"], ["糖 sugar", "táng"]]);
  assert.equal(pair.options[pair.answer].py, "táng");
  assert.equal(plain(LoLearn.ex.check(pair, pair.answer)).ok, true);
  assert.equal(plain(LoLearn.ex.check(pair, 1 - pair.answer)).ok, false);
});

test("drill: every key with hanzi carries its pinyin, in every lesson and every seed (one alignment for all)", () => {
  const han = /[\u4e00-\u9fff]/;
  for (const lesson of LESSONS) {
    for (const seed of [1, 2, 3, 5, 8, 13]) {
      for (const ex of plain(Drill.build(lesson, seed))) {
        for (const o of ex.options || []) {
          if (han.test(o.text)) assert.ok(o.py, lesson.id + " " + ex.type + ": the key " + o.text + " shows its pinyin");
        }
        /* a pick's keys are all read or none (a mix lays some keys out centred and some left-aligned) */
        if (ex.view === "pick" && (ex.options || []).some((o) => o.py)) {
          for (const o of ex.options) assert.ok(o.py, lesson.id + " " + ex.type + ": every key has a reading when one has");
        }
        if (Array.isArray(ex.tiles) && ex.tilesPy) {
          ex.tiles.forEach((t, i) => { if (han.test(t)) assert.ok(ex.tilesPy[i], lesson.id + " " + ex.type + ": tile " + t + " has its pinyin"); });
        }
      }
    }
  }
});

/* ---------- the drill ---------- */

function rightAnswer(ex) {
  if (ex.type === "meaning" || ex.type === "english" || ex.type === "listen" || ex.type === "tone" || ex.type === "pair") return ex.answer;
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
      assert.ok(["pick", "reply", "fill", "build"].includes(ex.view), ex.type + " has a view");
      assert.equal(plain(LoLearn.ex.check(ex, rightAnswer(ex))).ok, true, lesson.id + " " + ex.type + ": the right answer is right");
      const bad = ex.type === "fill" || ex.type === "order" ? [] : (rightAnswer(ex) + 1) % ex.options.length;
      assert.equal(plain(LoLearn.ex.check(ex, bad)).ok, false, lesson.id + " " + ex.type + ": a wrong answer is wrong");
      const again = Drill.again(ex, lesson, 17);
      assert.equal(again.type, ex.type);
      assert.equal(plain(LoLearn.ex.check(again, rightAnswer(again))).ok, true, "the retry is right");
    }
    /* a missed question is asked once more at the end */
    const base = list.length;
    const s = Drill.session(lesson, 8);
    const first = s.current();
    s.answer(false);
    let n = 1;
    while (!s.done()) { s.answer(true); n++; }
    assert.equal(n, base + 1, lesson.id + ": one miss comes back once");
    assert.equal(s.misses().length, 1);
    assert.equal(plain(s.misses()[0]).type, first.type);
  }
  for (const type of ["meaning", "english", "fill", "order", "listen", "tone", "pair"]) {
    assert.ok(kinds.has(type), "the course asks a " + type + " question");
  }
});

test("drill: the answers are drawn with the course's pinyin (order tiles, an English key's sentence)", () => {
  for (const lesson of LESSONS) {
    for (const ex of Drill.build(lesson, 5)) {
      if (ex.type === "order") {
        assert.equal(ex.tiles.length, ex.tilesPy.length, lesson.id + ": one reading a tile");
        ex.tiles.forEach((t, i) => assert.ok(ex.tilesPy[i], lesson.id + ": the tile " + t + " has its reading"));
        assert.equal(ex.join, "", lesson.id + ": Chinese tiles join with no space");
      }
      if (ex.type === "english") {
        ex.options.forEach((o) => assert.ok(o.py, lesson.id + ": every key's sentence carries its reading: " + o.text));
      }
      if (ex.type === "meaning") {
        assert.ok(ex.py, lesson.id + ": the prompt sentence carries its reading");
        ex.options.forEach((o) => assert.equal(o.py, undefined, lesson.id + ": a meaning key is a gloss, not a sentence"));
      }
    }
  }
});

/* ---------- the phrases ---------- */

test("phrases: every phrase asks from its line, in three lines, and the review builds it four ways", () => {
  let asked = 0;
  for (const lesson of LESSONS) {
    for (const phrase of lesson.phrases) {
      const text = plain(Drill.phraseText(lesson, phrase));
      assert.ok(text.en && text.zh && text.py, phrase.id + ": a phrase is hanzi, pinyin and English");
      assert.equal(text.en, lesson.lines[phrase.line].zh, phrase.id + ": the line it points at is the sentence");
      for (const kind of Drill.REVIEW_TYPES) {
        const ex = Drill.review(lesson, phrase, 3, "zh", kind);
        assert.ok(ex, phrase.id + " " + kind + ": an exercise");
        assert.equal(plain(LoLearn.ex.check(ex, rightAnswer(ex))).ok, true, phrase.id + " " + kind + ": right");
        const bad = ex.type === "fill" || ex.type === "order" ? [] : (rightAnswer(ex) + 1) % ex.options.length;
        assert.equal(plain(LoLearn.ex.check(ex, bad)).ok, false, phrase.id + " " + kind + ": wrong");
        assert.deepEqual(plain(ex.target), { phrase: phrase.id });
        asked++;
      }
    }
  }
  assert.ok(asked >= 100, "every phrase was asked four ways: " + asked);
});

/* ---------- the app's own words and its call ---------- */

test("app: the call names a Chinese course, the save key and the whole trip", () => {
  const { captured } = appCall();
  assert.ok(captured, "the app calls LoCourse.app");
  assert.equal(captured.key, "chinese-travel-state", "the save key never changes once released");
  assert.equal(captured.testHook, "__ct", "the e2e reads window.__ct");
  assert.equal(captured.profile.target, "zh", "the learned language is Chinese");
  assert.equal(captured.profile.gloss, "en");
  assert.equal(captured.profile.reading, "py");
  assert.deepEqual(plain(captured.course).lessons.map((l) => l.id), LESSONS.map((l) => l.id), "the course data");
  assert.ok(captured.ext && captured.ext.receipt && captured.ext.drills && captured.ext.drills.tone, "the hooks come from src/trip.js");
  assert.deepEqual(plain(captured.trip).map((u) => u.n), [0, 1, 2, 3, 4, 5, 6], "the whole trip, unit 0 first");
  assert.deepEqual(plain(captured.trip).map((u) => u.en), ["Pinyin basics", "Arrival", "Getting around", "Hotel", "Eating", "Shopping", "Sights & trouble"]);
  assert.deepEqual(plain(captured.trip).map((u) => u.zh), ["拼音打底", "落地", "出行", "酒店", "吃", "买", "景点和麻烦"]);
});

test("app: every word of the UI in both languages, and every key english-travel's UI has", () => {
  const { captured } = appCall();
  const zh = Object.keys(captured.words.zh).sort(), en = Object.keys(captured.words.en).sort();
  assert.deepEqual(zh, en, "both languages have the same keys");
  assert.ok(zh.includes("hookLike"), "the sounds-like line has its word");
  for (const lang of ["zh", "en"]) {
    for (const k of zh) assert.ok(typeof captured.words[lang][k] !== "undefined", lang + "." + k + " is there");
  }
  assert.equal(captured.words.en.title, "Chinese for Travel");
  assert.equal(captured.words.zh.title, "中文·旅游篇");
  assert.equal(captured.words.en.hookLike, 'like "{hook}"');
  assert.equal(captured.words.zh.hookLike, '像 "{hook}"');
  assert.equal(captured.words.en.askEnglish, "Choose the Chinese");
  assert.equal(captured.words.zh.askEnglish, "选出它的中文");
  assert.equal(captured.words.en.askMatch, "Match the pairs");
  assert.equal(captured.words.zh.askMatch, "把中文和英文配对");
  assert.equal(captured.words.en.askTone, "Pick its tone");
  assert.equal(captured.words.zh.askTone, "听一听，选声调");
  /* the English course's UI keys are all here: this course is its sibling screen for screen */
  const src = read("registry", "apps", "english-travel", "src", "app.js");
  const m = /var WORDS = \{[\s\S]*?\n  \};/.exec(src);
  assert.ok(m, "english-travel's WORDS is in its source");
  const enWords = vm.runInNewContext(m[0] + "\nWORDS;");
  for (const k of Object.keys(enWords.zh)) assert.ok(Object.prototype.hasOwnProperty.call(captured.words.zh, k), "the Chinese UI keeps the key " + k);
  for (const k of Object.keys(enWords.en)) assert.ok(Object.prototype.hasOwnProperty.call(captured.words.en, k), "and its English " + k);
});

/* ---------- lengths at the smallest screen ---------- */

test("text: no line, key or reading runs off the 165 x 179 LCD", () => {
  let n = 0;
  const wide = (t, py) => {
    const han = Array.from(UI.fineWrap(t, 147, UI.READ.hanzi));
    assert.ok(han.length >= 1 && han.length <= 3, JSON.stringify(t) + ": " + han.length + " hanzi lines");
    const lines = Array.from(UI.fineWrap(py, 147, UI.READ.py));
    assert.ok(lines.length >= 1 && lines.length <= 2, JSON.stringify(py) + ": " + lines.length + " pinyin lines");
    n++;
  };
  for (const lesson of LESSONS) {
    for (const line of lesson.lines) {
      if (line.zh) wide(line.zh, line.py);
      for (const w of line.wrong || []) { wide(w.zh, w.py); wide(w.oops.zh, w.oops.py); }
      for (const a of line.alts || []) wide(a.zh, a.py);
      for (const o of line.options || []) { wide(o.label, o.py); if (o.say) wide(o.say, o.sayPy); }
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
      assert.doesNotThrow(() => meta.draw(g, t, { talk: null, act, show: act === "serve" ? ["茶", "小笼包"] : null }), lesson.scene + " " + act);
      for (let i = 0; i < g.buf.length; i++) assert.ok(g.buf[i] >= 0 && g.buf[i] <= 3, lesson.scene + " " + act + ": byte " + i);
    }
  }
});
