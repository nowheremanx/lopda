// japanese-travel: the pure play state machine and drill builder on the course (units 0 to 6), the izakaya
// bill in yen (300 + 550 + 600 + 400 = 1,850), the menu's notebook keys, the UI's words in both languages, and the
// gloss that follows PAD.lang (profile ja: target ja, gloss "ui", reading ro). No browser: sdk/lo-learn.js,
// sdk/lo-course.js, src/course-data.js, src/trip.js and the scene files run in node:vm.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const APP = "registry/apps/japanese-travel";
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
const UNIT_SCENES = readdirSync(join(ROOT, APP, "src")).filter((n) => /^scenes-u\d+\.js$/.test(n)).sort();

/* the course's scripts in a vm, with the hooks LoCourse.app would set up (the app's own call has its test) */
function load(ctx) {
  for (const key of ["learn", "course", "locourse", "trip", "scenes", "cover"]) {
    vm.runInContext(SRC[key], ctx, { filename: key + ".js" });
    if (key === "scenes") for (const f of UNIT_SCENES) vm.runInContext(read(APP, "src", f), ctx, { filename: f });
  }
  return ctx;
}
/* a reader's view: lang "en" or "zh" resolves the "ui" gloss (sdk/lo-course.js setup) */
function context(lang) {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  load(ctx);
  vm.runInContext(`LoCourse.setup({ profile: LoCourse.profiles.ja, ext: Trip.ext${lang ? `, lang: "${lang}"` : ""} });`, ctx, { filename: "setup.js" });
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
  vm.runInContext(read(APP, "src", "ja12.js"), ctx, { filename: "ja12.js" });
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

/* ---------- the course ---------- */

test("course: the whole trip, unit 0 to unit 6, each lesson in its own scene", () => {
  assert.deepEqual(COURSE.units.map((u) => u.unit), [0, 1, 2, 3, 4, 5, 6], "every unit of the trip");
  assert.deepEqual(COURSE.units.map((u) => u.lessons), [["u0-1", "u0-2", "u0-3"], ["u1-1", "u1-2", "u1-3"], ["u2-1", "u2-2", "u2-3"], ["u3-1", "u3-2", "u3-3"], ["u4-1", "u4-2", "u4-3"], ["u5-1", "u5-2", "u5-3"], ["u6-1", "u6-2", "u6-3"]]);
  const scenes = {
    "u0-1": "shrine",
    "u0-2": "taiyaki",
    "u0-3": "crossing",
    "u1-1": "immigration",
    "u1-2": "icwindow",
    "u1-3": "taxi",
    "u2-1": "platform",
    "u2-2": "kaminarimon",
    "u2-3": "shinkansen",
    "u3-1": "hotel",
    "u3-2": "frontdesk",
    "u3-3": "ryokan",
    "u4-1": "konbini",
    "u4-2": "ramen",
    "u4-3": "izakaya",
    "u5-1": "drugstore",
    "u5-2": "souvenir",
    "u5-3": "clothes",
    "u6-1": "hall",
    "u6-2": "pharmacy",
    "u6-3": "koban"
  };
  const titles = {
    "u0-1": "你好、谢谢、不好意思",
    "u0-2": "数字和价钱",
    "u0-3": "救命十句",
    "u1-1": "入境",
    "u1-2": "买 IC 卡，问去浅草的车",
    "u1-3": "出租车去酒店",
    "u2-1": "地铁换乘",
    "u2-2": "问路去浅草寺",
    "u2-3": "新干线去京都",
    "u3-1": "入住",
    "u3-2": "前台：Wi-Fi、寄存行李",
    "u3-3": "日式旅馆和温泉",
    "u4-1": "便利店",
    "u4-2": "拉面店",
    "u4-3": "居酒屋点菜和买单",
    "u5-1": "药妆店退税",
    "u5-2": "纪念品，包成礼物",
    "u5-3": "试穿、换尺码",
    "u6-1": "神社参拜和拍照",
    "u6-2": "药店：头疼",
    "u6-3": "丢了钱包，去派出所"
  };
  assert.deepEqual(LESSONS.map((l) => l.id).sort(), Object.keys(scenes).sort(), "every lesson is named here");
  for (const l of LESSONS) {
    assert.equal(l.scene, scenes[l.id], l.id + " plays in its own scene");
    assert.ok(Scenes[l.scene] && typeof Scenes[l.scene].draw === "function", l.scene + " draws");
    assert.equal(l.title.zh, titles[l.id], l.id + "'s title");
    /* every act a line names is one the scene can draw */
    for (const line of l.lines) {
      if (line.act) assert.ok(actOf(l).includes(line.act), l.id + " line act " + line.act);
      for (const o of line.options || []) if (o.act) assert.ok(actOf(l).includes(o.act), l.id + " option act " + o.act);
    }
  }
});

test("course: every line is Japanese over romaji over both glosses, and its seg joins its sentence", () => {
  const clean = C.LoCourse.profiles.ja.clean;
  const segOk = (where, text, obj) => {
    assert.ok(text, where + ": ja");
    assert.ok(obj.ro, where + ": ro");
    assert.ok(Array.isArray(obj.seg) && obj.seg.length, where + ": seg");
    assert.equal(obj.seg.map((p) => clean(p[0])).join(""), clean(text), where + ": the seg words join the sentence");
    obj.seg.forEach((p, i) => assert.ok(/^[a-zāīūēō']+(-[a-zāīūēō']+)*$/.test(p[1]), where + ": seg[" + i + "] reading " + p[1]));
  };
  const one = (where, obj) => {
    assert.ok(obj.zh, where + ": zh");
    assert.ok(obj.en, where + ": en");
    segOk(where, obj.ja, obj);
  };
  for (const l of LESSONS) {
    l.lines.forEach((line, i) => {
      if (line.who === "scene") return;
      one(l.id + ".lines[" + i + "]", line);
      for (const o of line.options || []) {
        segOk(l.id + ".lines[" + i + "].option " + o.label, o.label, o);
        if (o.say) assert.ok(o.sayRo, l.id + ": " + o.say + " has its own reading");
      }
      for (const w of line.wrong || []) { one(l.id + ".wrong " + w.ja, w); one(l.id + ".oops", w.oops); }
      for (const a of line.alts || []) one(l.id + ".alt " + a.ja, a);
    });
    for (const t of l.teach) one(l.id + ".teach " + t.ja, t);
    for (const p of l.phrases) one(l.id + ".phrase " + p.ja, p);
  }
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
    assert.equal(serves, lesson.id === "u4-2" ? 1 : 0, lesson.id + ": the ramen's one serve moment");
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
          assert.ok(oops.en && oops.zh && oops.py, lesson.id + ": the oops is a line in Japanese, gloss and romaji");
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

test("play: every line, key, menu row and phrase carries its romaji and both glosses where it has them", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 31);
    const saw = new Set();
    let steps = 0;
    while (!Play.done(state) && steps++ < 800) {
      const cur = Play.current(state);
      if ((cur.kind === "line" || cur.kind === "oops") && cur.en && cur.zh) {
        assert.ok(cur.py, lesson.id + ": a line carries its ro: " + cur.en);
        assert.ok(cur.zh, lesson.id + ": a line carries its gloss: " + cur.en);
        saw.add(cur.kind);
      }
      if (cur.kind === "choice") {
        if (cur.hint) assert.ok(cur.hintPy, lesson.id + ": the hint sentence carries its ro");
        cur.choices.forEach((c) => assert.ok(c.py, lesson.id + ": every key carries its ro: " + c.text));
      }
      if (cur.kind === "free") cur.options.forEach((o) => assert.ok(o.py, lesson.id + ": every menu row carries its ro: " + o.label));
      if (cur.kind === "choice") Play.answer(state, cur.answer);
      else Play.answer(state, 0);
    }
    assert.ok(saw.has("line"), lesson.id + " shows lines");
  }
});

/* ---------- the bill ---------- */

test("bill: the izakaya's yen, the otoshi always, and the doc's example 300 + 550 + 600 + 400 = 1,850", () => {
  assert.deepEqual(plain(Trip.PRICES), { "お通し": 300, "ビール": 550, "ウーロン茶": 350, "焼き鳥": 600, "枝豆": 400, "唐揚げ": 650 });
  assert.deepEqual(plain(Trip.DEFAULT_PICKS), { nomimono: "ビール", dish1: "焼き鳥", dish2: "枝豆" });
  /* before any order: the starter alone */
  assert.deepEqual(plain(Trip.bill({})), { items: [{ key: "otoshi", item: "お通し", yen: 300 }], total: 300 });
  /* the doc's example bill */
  const doc = plain(Trip.bill({ nomimono: "ビール", dish1: "焼き鳥", dish2: "枝豆" }));
  assert.deepEqual(doc.items.map((it) => [it.item, it.yen]), [["お通し", 300], ["ビール", 550], ["焼き鳥", 600], ["枝豆", 400]]);
  assert.equal(doc.total, 1850, "300 + 550 + 600 + 400");
  assert.equal(Trip.bill(Trip.unitPicks({})).total, 1850, "the house's usual before 4-3 is played");
  assert.equal(Trip.bill(Trip.unitPicks({ u4: {} })).total, 1850);
  assert.equal(Trip.bill(Trip.unitPicks({ u4: { nomimono: "ウーロン茶", dish1: "唐揚げ", dish2: "唐揚げ" } })).total,
    300 + 350 + 650 + 650);
  /* junk and an unknown dish are not lines on the bill */
  assert.equal(plain(Trip.bill({ dish1: "pizza" })).items.length, 1);
  assert.deepEqual(plain(Trip.bill(null)), { items: [{ key: "otoshi", item: "お通し", yen: 300 }], total: 300 });
  /* every dish 4-3 can put on the bill has a Japanese label and a drawing in the scene */
  const DISH_ID = { "焼き鳥": "yakitori", "枝豆": "edamame", "唐揚げ": "karaage", "ビール": "beer", "ウーロン茶": "oolong", "お通し": "otoshi" };
  for (const line of LESSON["u4-3"].lines) {
    for (const o of line.options || []) {
      if (!o.item) continue;
      assert.ok(Trip.PRICES[o.item] > 0, o.item + " has a price");
      assert.equal(Trip.dishLabel(o.item), o.item, o.item + " is its own Japanese label");
      assert.ok(Scenes.dishes[DISH_ID[o.item]], o.item + " is a dish the scene can draw");
    }
  }
});

test("money: 円 in both UIs, and the receipt carries the tax-included note", () => {
  assert.equal(Trip.money(650), "650円");
  assert.equal(Trip.money(1850, "en"), "1850円");
  assert.equal(Trip.totalText(1850, "zh"), "一共 1850円");
  assert.equal(Trip.totalText(1850, "en"), "Total 1850円");
  const data = plain(Trip.receiptData({}));
  assert.deepEqual(data.items.map((it) => [it.name, it.price]),
    [["お通し", "300円"], ["ビール", "550円"], ["焼き鳥", "600円"], ["枝豆", "400円"]]);
  assert.equal(data.total, "1850円");
  assert.equal(data.totalLine, "一共 1850円");
  assert.equal(data.note, "含税，不收小费。");
  /* the app's words and the card say the same thing in each language */
  const { captured } = appCall();
  assert.equal(captured.words.zh.receiptNote, Trip.NOTE.zh);
  assert.equal(captured.words.en.receiptNote, Trip.NOTE.en);
  assert.equal(Trip.NOTE.en, "Tax included, no tip.");
});

/* ---------- the menu's notebook keys and the bill's trigger ---------- */

test("menus: 一品目/二品目 write dish1/dish2, and 4-3 orders the drink and two dishes into the bill", () => {
  assert.equal(Trip.pickKey({ ja: "一品目", en: "First dish" }), "dish1");
  assert.equal(Trip.pickKey({ ja: "二品目", en: "Second dish" }), "dish2");
  assert.equal(Trip.pickKey({ ja: "お会計", en: "The check" }), "");
  const menus = LESSON["u4-3"].lines.filter((l) => l.free === "menu");
  assert.deepEqual(menus.map((l) => [l.ja, Trip.pickKey(l)]), [["一品目", "dish1"], ["二品目", "dish2"]]);
  assert.deepEqual(menus.map((l) => l.options.map((o) => o.label)), [
    ["焼き鳥", "枝豆", "唐揚げ"], ["焼き鳥", "枝豆", "唐揚げ"]
  ]);
  /* order oolong and karaage by hand */
  const state = Play.start(LESSON["u4-3"], {}, 5);
  let steps = 0;
  while (!Play.done(state) && steps++ < 300) {
    const cur = Play.current(state);
    if (cur.kind === "choice") {
      const i = cur.choices.findIndex((c) => c.text === "ウーロン茶をお願いします。");
      if (i >= 0) { Play.answer(state, i); continue; }
      Play.answer(state, cur.answer);
      continue;
    }
    if (cur.kind === "free") {
      const i = cur.options.findIndex((o) => o.label === "唐揚げ");
      if (i >= 0) { Play.answer(state, i); continue; }
    }
    Play.answer(state, 0);
  }
  const picks = plain(Play.picks(state));
  assert.equal(picks.nomimono, "ウーロン茶", "the drink branch stores the Japanese the bill prices");
  assert.equal(picks.dish1, "唐揚げ");
  assert.equal(picks.dish2, "唐揚げ");
  assert.equal(Trip.bill(picks).total, 300 + 350 + 650 + 650);
  /* the bill card shows on the bill line alone */
  const on = Trip.ext.receipt.on;
  assert.equal(on({ unit: 4, step: "play", lineAct: "bill" }), true);
  assert.equal(on({ unit: 4, step: "play", lineAct: "" }), false);
  assert.equal(on({ unit: 3, step: "play", lineAct: "bill" }), false);
  assert.equal(on({ unit: 4, step: "drill", lineAct: "bill" }), false);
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
  for (const type of ["meaning", "english", "fill", "order", "listen"]) assert.ok(kinds.has(type), "the course asks a " + type + " question");
});

test("drill: the answers are drawn with the course's romaji (order tiles, a sentence key)", () => {
  for (const lesson of LESSONS) {
    for (const ex of Drill.build(lesson, 5)) {
      if (ex.type === "order") {
        assert.equal(ex.tiles.length, ex.tilesPy.length, lesson.id + ": one reading a tile");
        ex.tiles.forEach((t, i) => assert.ok(ex.tilesPy[i], lesson.id + ": the tile " + t + " has its reading"));
        assert.equal(ex.join, "", lesson.id + ": Japanese tiles join with no space");
      }
      if (ex.type === "english") ex.options.forEach((o) => assert.ok(o.py, lesson.id + ": every key's sentence carries its reading: " + o.text));
      if (ex.type === "meaning") {
        assert.ok(ex.py, lesson.id + ": the prompt sentence carries its reading");
        ex.options.forEach((o) => assert.equal(o.py, undefined, lesson.id + ": a meaning key is a gloss, not a sentence"));
      }
    }
  }
});

/* ---------- the phrases ---------- */

test("phrases: every phrase asks from its line and keeps all three lines", () => {
  for (const lesson of LESSONS) {
    assert.ok(lesson.phrases.length >= 2 && lesson.phrases.length <= 4, lesson.id + ": 2-4 phrases");
    for (const phrase of lesson.phrases) {
      const text = plain(Drill.phraseText(lesson, phrase));
      assert.ok(text.en && text.zh && text.py, phrase.id + ": a phrase is Japanese, gloss and romaji");
      assert.equal(text.en, lesson.lines[phrase.line].ja, phrase.id + ": the line it points at is the sentence");
      assert.equal(text.py, lesson.lines[phrase.line].ro, phrase.id + ": with its own reading");
    }
  }
});

/* ---------- the app's own words, the gloss's language, its call ---------- */

test("app: the call names a Japanese course, the save key, the whole trip and no tone question", () => {
  const { captured } = appCall();
  assert.ok(captured, "the app calls LoCourse.app");
  assert.equal(captured.key, "japanese-travel-state", "the save key never changes once released");
  assert.equal(captured.testHook, "__jt", "the e2e and course-fit read window.__jt");
  assert.equal(captured.profile.target, "ja", "the learned language is Japanese");
  assert.equal(captured.profile.gloss, "ui", "both glosses, shown in the reader's language");
  assert.equal(captured.big && captured.big.cell, 13, "the Japanese letters of src/ja12.js, at lopix12's cell (lopix12 lacks 焼, 鳥, 計, ー)");
  assert.equal(captured.profile.reading, "ro", "the reading row is romaji");
  assert.deepEqual(plain(captured.course).lessons.map((l) => l.id), LESSONS.map((l) => l.id), "the course data");
  assert.ok(captured.ext && captured.ext.receipt && !captured.ext.drills, "the hooks come from src/trip.js, no tone drills");
  assert.deepEqual(plain(captured.trip).map((u) => u.n), [0, 1, 2, 3, 4, 5, 6], "the whole trip, unit 0 first");
  assert.deepEqual(plain(captured.trip).map((u) => u.en),
    ["Basics", "Arrival", "Getting around", "Staying", "Eating", "Shopping", "Sights & trouble"]);
  assert.deepEqual(plain(captured.trip).map((u) => u.zh), ["打底", "落地", "出行", "住", "吃", "买", "景点和麻烦"]);
});

test("app: every word of the UI in both languages, in Japanese where it names the language", () => {
  const { captured } = appCall();
  const zh = Object.keys(captured.words.zh).sort(), en = Object.keys(captured.words.en).sort();
  assert.deepEqual(zh, en, "both languages have the same keys");
  assert.ok(zh.includes("hookLike"), "the sounds-like line has its word");
  assert.ok(!zh.includes("askTone"), "Japanese has no tone question, so no askTone");
  for (const lang of ["zh", "en"]) {
    for (const k of zh) assert.ok(typeof captured.words[lang][k] !== "undefined", lang + "." + k + " is there");
  }
  assert.equal(captured.words.zh.title, "日语·旅游篇");
  assert.equal(captured.words.en.title, "Japanese for Travel");
  assert.equal(captured.words.zh.hookLike, '像 "{hook}"');
  assert.equal(captured.words.en.hookLike, 'like "{hook}"');
  assert.equal(captured.words.zh.askEnglish, "选出它的日语");
  assert.equal(captured.words.en.askEnglish, "Choose the Japanese");
  assert.equal(captured.words.zh.askMatch, "把日语和意思配对");
  assert.equal(captured.words.en.askMatch, "Match the pairs");
  assert.equal(captured.words.zh.noVoice, "日语朗读暂不可用；仍可继续学习。");
  assert.equal(captured.words.en.noVoice, "Japanese speech is unavailable; you can keep studying.");
  assert.equal(captured.words.zh.legacy, "此版本不支持日语朗读；仍可继续学习。");
  assert.equal(captured.words.en.legacy, "Japanese speech needs a newer handheld; keep studying.");
});

test("gloss: the explanation, the teach cards' hooks and the fit follow PAD.lang (zh / en)", () => {
  const zh = context("zh"), en = context("en");
  assert.equal(plain(zh.LoCourse.profile()).gloss, "zh");
  assert.equal(plain(en.LoCourse.profile()).gloss, "en");
  assert.equal(plain(zh.LoCourse.profile()).fits.gloss, 12, "a Chinese gloss line holds 12 at the smallest screen");
  assert.equal(plain(en.LoCourse.profile()).fits.gloss, 40, "an English one 40");
  /* the same line, two readers: 你好！ / Hello! */
  const line = zh.COURSE.lessons[0].lines[0];
  const z = plain(zh.LoCourse.play.current(zh.LoCourse.play.start(zh.COURSE.lessons[0], {}, 1)));
  const e = plain(en.LoCourse.play.current(en.LoCourse.play.start(en.COURSE.lessons[0], {}, 1)));
  assert.equal(z.en, line.ja);
  assert.equal(e.en, line.ja, "the target sentence is Japanese for both");
  assert.equal(z.zh, "你好！");
  assert.equal(e.zh, "Hello!", "the gloss follows the UI");
  /* the hooks are written for each audience, not translated */
  const zhCards = plain(zh.LoCourse.warm.start(zh.COURSE.lessons[0], 1).cards);
  const enCards = plain(en.LoCourse.warm.start(en.COURSE.lessons[0], 1).cards);
  const zc = zhCards.find((c) => c.en === "こんにちは"), ec = enCards.find((c) => c.en === "こんにちは");
  assert.equal(zc.hook, "空你七哇");
  assert.equal(ec.hook, "kon-NEE-chee");
});

test("letters: every kana and kanji the course writes is in lopix12 or the app's own letters (src/ja12.js)", () => {
  /* lopix12 is a Simplified Chinese font: a Japanese letter it lacks was a blank on the 331 x 359 stage, where a
     line is drawn from bitmaps. tools/kana16.mjs --app=japanese-travel writes ja12.js from the same files. */
  const lopix = JSON.parse(read("sdk", "fonts", "lopix12.json")).glyphs;
  const ctx = vm.createContext({});
  vm.runInContext(read(APP, "src", "ja12.js").replace("var Ja12", "this.Ja12"), ctx);
  const big = ctx.Ja12.glyphs;
  let text = "";
  for (const sub of ["course", "src"]) {
    for (const f of readdirSync(join(ROOT, APP, sub)).sort()) if (f !== "ja12.js" && /\.(json|js)$/.test(f)) text += read(APP, sub, f);
  }
  const missing = new Set();
  for (const ch of text) if (/[ぁ-ヾ一-鿿々]/.test(ch) && !big[ch] && !lopix[ch]) missing.add(ch);
  assert.deepEqual(Array.from(missing), [], "run node tools/kana16.mjs --app=japanese-travel");
});
