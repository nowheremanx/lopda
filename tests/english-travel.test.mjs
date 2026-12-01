// english-travel: the pure play state machine and drill builder on the real unit 4 course, the cards between the
// parts, plus the scenes' acts and the length of every line at the smallest screen. No browser: sdk/lo-learn.js,
// src/course-data.js, src/play.js, src/drill.js, src/scenes.js, src/warmup.js and src/parts.js run in node:vm, and
// the screens are measured with the real lopix12 font (the same way tests/lo-learn.test.mjs gets it).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const read = (...parts) => readFileSync(join(ROOT, ...parts), "utf8");
const SRC = {
  learn: read("sdk", "lo-learn.js"),
  course: read("registry", "apps", "english-travel", "src", "course-data.js"),
  play: read("registry", "apps", "english-travel", "src", "play.js"),
  drill: read("registry", "apps", "english-travel", "src", "drill.js"),
  scenes: read("registry", "apps", "english-travel", "src", "scenes.js"),
  warmup: read("registry", "apps", "english-travel", "src", "warmup.js"),
  parts: read("registry", "apps", "english-travel", "src", "parts.js"),
  coursemap: read("registry", "apps", "english-travel", "src", "coursemap.js"),
  savedoc: read("registry", "apps", "english-travel", "src", "savedoc.js"),
  unittest: read("registry", "apps", "english-travel", "src", "unittest.js")
};
const FONT = JSON.parse(read("sdk", "fonts", "lopix12.json"));
const UNIT_SCENES = readdirSync(join(ROOT, "registry", "apps", "english-travel", "src")).filter((n) => /^scenes-u\d+\.js$/.test(n)).sort();

function context() {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  for (const key of ["learn", "course", "play", "drill", "scenes", "warmup", "parts", "coursemap", "savedoc", "unittest"]) {
    vm.runInContext(SRC[key], ctx, { filename: key + ".js" });
    /* the other units' scene files add to Scenes right after it, in name order, as index.html loads them */
    if (key === "scenes") for (const f of UNIT_SCENES) vm.runInContext(read("registry", "apps", "english-travel", "src", f), ctx, { filename: f });
  }
  return ctx;
}
const C = context();
/* values made inside the vm have that realm's prototypes, which a strict deepEqual refuses */
const plain = (v) => JSON.parse(JSON.stringify(v));
/* a small FNV-1a hash of a picture region: four tones compared by a number, never a whole buffer */
function hashRegion(buf, x0, y0, x1, y1) {
  let h = 2166136261;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    h ^= buf[y * 160 + x];
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const COURSE = plain(C.COURSE);
const Play = C.Play;
const Drill = C.Drill;
const LoLearn = C.LoLearn;
const Scenes = C.Scenes;
const Warmup = C.Warmup;
const Parts = C.Parts;
const CourseMap = C.CourseMap;
const SaveDoc = C.SaveDoc;
const UnitTest = C.UnitTest;
const LESSONS = COURSE.lessons;

/* the same 331 x 359 stage as tests/lo-learn.test.mjs: a 165 x 179 LCD with the real letters */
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
const NAMES = Object.fromEntries(LESSONS.map((l) => [l.id, l.id]));

/* ---------- play: the happy path ---------- */

const actOf = (lesson) => Scenes[lesson.scene].acts;

test("play: every lesson reaches the end by always taking the right answer (and the first free key)", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 11);
    let choices = 0, frees = 0, steps = 0;
    while (!Play.done(state) && steps++ < 600) {
      const cur = Play.current(state);
      assert.ok(cur.act === "" || actOf(lesson).includes(cur.act), lesson.id + ": act " + cur.act + " is in the scene");
      if (cur.kind === "choice") { choices++; Play.answer(state, cur.answer); }
      else if (cur.kind === "free") { frees++; Play.answer(state, 0); }
      else Play.answer(state, 0);
    }
    assert.ok(Play.done(state), lesson.id + " ended");
    assert.equal(Play.current(state).kind, "end");
    assert.ok(choices > 0, lesson.id + " asks something");
    if (lesson.lines.some((l) => l.free)) assert.ok(frees > 0, lesson.id + " has its free screen");
  }
  /* unit 4 is the model; the other units' lessons arrive one unit at a time */
  assert.deepEqual(Object.keys(NAMES).filter((id) => id.startsWith("u4-")).sort(), ["u4-1", "u4-2", "u4-3", "u4-4"]);
  for (const id of Object.keys(NAMES)) assert.match(id, /^u[1-6]-\d+$/, id + " is a unit's lesson");
});

test("play: every wrong option shows its oops, then the right sentence, then the same choice again", () => {
  for (const lesson of LESSONS) {
    const state = Play.start(lesson, {}, 23);
    let wrongs = 0, steps = 0;
    while (!Play.done(state) && steps++ < 800) {
      const cur = Play.current(state);
      if (cur.kind === "choice") {
        const right = cur.choices[cur.answer].text;
        for (let i = 0; i < cur.choices.length; i++) {
          if (cur.choices[i].ok) continue;
          Play.answer(state, i);
          const oops = Play.current(state);
          assert.equal(oops.kind, "oops", lesson.id + ": a wrong key shows the oops");
          assert.ok(oops.en && oops.zh, lesson.id + ": the oops is a line in both languages");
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

/* ---------- play: every free path ---------- */

/* Walk every free key, replaying the path from the start each time (the state is not forked), and return each
   completed run's picks. A free screen's `more` row is another free screen, so this covers Custom tip too. */
function freePaths(lesson, seed = 5) {
  const paths = [];
  const walk = (prefix) => {
    const state = Play.start(lesson, {}, seed);
    let freeAt = 0, steps = 0;
    while (steps++ < 900) {
      const cur = Play.current(state);
      if (cur.kind === "end") { paths.push({ choices: prefix.slice(), picks: plain(Play.picks(state)) }); return; }
      if (cur.kind === "free") {
        if (freeAt >= prefix.length) {
          for (let i = 0; i < cur.options.length; i++) { prefix.push(i); walk(prefix); prefix.pop(); }
          return;
        }
        Play.answer(state, prefix[freeAt++]);
        continue;
      }
      if (cur.kind === "choice") Play.answer(state, cur.answer);
      else Play.answer(state, 0);
    }
    assert.fail(lesson.id + ": a free path did not end: " + JSON.stringify(prefix));
  };
  walk([]);
  return paths;
}

test("play: every free option path ends and writes the expected notebook", () => {
  const expected = { "u4-1": 7, "u4-2": 135, "u4-3": 6, "u4-4": 1 };
  const drinks = ["lemonade", "iced tea", "water"];
  const starters = ["soup of the day", "garlic bread"];
  const mains = ["chicken salad", "burger", "steak"];
  const desserts = ["apple pie", "ice cream"];
  const doneness = ["Medium rare", "Medium", "Well done"];
  const tips = ["$1", "$2", "$3", "$5", "$10", "$20", "No tip"];
  const pctTips = ["15%", "18%", "20%", "25%", "30%", "No tip"];

  for (const lesson of LESSONS) {
    const paths = freePaths(lesson);
    /* unit 4's counts are known by hand; another unit's lesson only has to end on every path */
    if (lesson.unit === 4) assert.equal(paths.length, expected[lesson.id], lesson.id + ": every free path");
    else assert.ok(paths.length >= 1, lesson.id + ": every free path");
    for (const path of paths) {
      const p = path.picks;
      if (lesson.id === "u4-1") assert.ok(tips.includes(p.tip), "u4-1 tip " + p.tip);
      if (lesson.id === "u4-3") assert.ok(pctTips.includes(p.tip), "u4-3 tip " + p.tip);
      if (lesson.id === "u4-2") {
        assert.ok(drinks.includes(p.drink), "drink " + p.drink);
        assert.ok(!p.starter || starters.includes(p.starter), "starter " + p.starter);
        assert.ok(mains.includes(p.main), "main " + p.main);
        assert.ok(!p.dessert || desserts.includes(p.dessert), "dessert " + p.dessert);
        if (p.main === "steak") assert.ok(doneness.includes(p.steak), "steak " + p.steak);
        else assert.equal(p.steak, undefined, "no doneness without the steak");
      }
      if (lesson.id === "u4-4") assert.deepEqual(p, { "meal-where": "here" }, "4-4's branch writes its pick, no free screen");
    }
  }
});

/* ---------- the check ---------- */

test("bill: the 4-2 order, 8.875% tax and a tip on the pre-tax subtotal, checked by hand", () => {
  const cases = [
    /* water, soup, steak, pie: 0 + 700 + 2800 + 800 = 4300; tax 381.625 -> 382; tip 20% = 860 */
    { picks: { drink: "water", starter: "soup of the day", main: "steak", steak: "medium rare", dessert: "apple pie" },
      items: 4, subtotal: 4300, tax: 382, tip: 860, total: 5542, pct: 20 },
    /* lemonade, garlic bread, burger, ice cream: 300 + 600 + 1500 + 700 = 3100; tax 275.125 -> 275; tip 15% = 465 */
    { picks: { drink: "lemonade", starter: "garlic bread", main: "burger", dessert: "ice cream" },
      items: 4, subtotal: 3100, tax: 275, tip: 465, total: 3840, pct: 15 },
    /* iced tea, no starter, chicken salad, no dessert: 1900; tax 168.625 -> 169; tip 18% = 342 */
    { picks: { drink: "iced tea", main: "chicken salad" },
      items: 2, subtotal: 1900, tax: 169, tip: 342, total: 2411, pct: 18 },
    /* 4600; tax 408.25 -> 408; tip 30% = 1380 */
    { picks: { drink: "lemonade", starter: "soup of the day", main: "steak", dessert: "apple pie" },
      items: 4, subtotal: 4600, tax: 408, tip: 1380, total: 6388, pct: 30 },
    /* 2900; tax 257.375 -> 257; tip 25% = 725 */
    { picks: { drink: "water", starter: "garlic bread", main: "chicken salad", dessert: "ice cream" },
      items: 4, subtotal: 2900, tax: 257, tip: 725, total: 3882, pct: 25 }
  ];
  for (const c of cases) {
    const b = plain(Play.bill(c.picks, c.pct));
    assert.equal(b.items.length, c.items);
    assert.equal(b.subtotal, c.subtotal);
    assert.equal(b.tax, c.tax, "tax is 8.875% of the pre-tax subtotal, rounded to the cent");
    assert.equal(b.tip, c.tip, "tip is the percentage of the pre-tax subtotal");
    assert.equal(b.total, c.total);
    assert.equal(b.tipPct, c.pct);
    assert.equal(b.tip, Math.round(b.subtotal * c.pct / 100), "never the tax too");
    assert.equal(b.total, b.subtotal + b.tax + b.tip);
  }
  assert.deepEqual(plain(Play.bill({}, 20)), { items: [], subtotal: 0, tax: 0, tip: 0, total: 0, tipPct: 20 });
  assert.deepEqual(plain(Play.bill(null, 15)), { items: [], subtotal: 0, tax: 0, tip: 0, total: 0, tipPct: 15 }, "junk reads as an empty check");
});

test("bill: after every 4-2 menu path the check is the picked dishes and the tax follows them", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-2");
  const paths = freePaths(lesson);
  assert.equal(paths.length, 135);
  for (const path of paths) {
    const p = path.picks;
    const b = plain(Play.bill(p, 20));
    let subtotal = 0, count = 0;
    for (const key of ["drink", "starter", "main", "dessert"]) {
      if (!p[key]) continue;
      subtotal += Play.PRICES[p[key].toLowerCase()];
      count++;
    }
    assert.equal(b.subtotal, subtotal, JSON.stringify(p));
    assert.equal(b.tax, Math.round(subtotal * 8875 / 100000), JSON.stringify(p));
    assert.equal(b.tip, Math.round(subtotal * 20 / 100), JSON.stringify(p));
    assert.equal(b.total, subtotal + b.tax + b.tip, JSON.stringify(p));
    assert.equal(b.items.length, count, JSON.stringify(p));
    assert.ok(count >= 2 && count <= 4, "a drink and a main at least, the four courses at most");
    /* 4-3's card reader offers these; each is a percentage of the same pre-tax subtotal */
    for (const pct of [15, 18, 20, 25, 30, 0]) {
      const t = plain(Play.bill(p, pct));
      assert.equal(t.tip, Math.round(subtotal * pct / 100), JSON.stringify(p) + " at " + pct + "%");
      assert.equal(t.total, subtotal + t.tax + t.tip, JSON.stringify(p) + " at " + pct + "%");
    }
  }
  /* the labels 4-3's tip screen really has, and the percentage each one means */
  const tip = LESSONS.find((l) => l.id === "u4-3").lines.find((l) => l.free === "tip");
  const labels = [];
  tip.options.forEach((o) => { if (o.more) o.more.forEach((m) => labels.push(m.label)); else labels.push(o.label); });
  assert.deepEqual(labels.slice().sort(), ["15%", "18%", "20%", "25%", "30%", "No tip"].sort());
  for (const label of labels) assert.equal(Play.tipPctOf({ tip: label }), label === "No tip" ? 0 : Number(label.slice(0, -1)), label);
});

test("bill: money formats cents, and a tip pick names its percentage", () => {
  assert.equal(Play.money(450), "$4.50");
  assert.equal(Play.money(0), "$0.00");
  assert.equal(Play.money(5542), "$55.42");
  assert.equal(Play.money(7), "$0.07");
  assert.equal(Play.money(123456), "$1234.56");
  assert.equal(Play.tipPctOf({ tip: "20%" }), 20);
  assert.equal(Play.tipPctOf({ tip: "25%" }), 25);
  assert.equal(Play.tipPctOf({ tip: "No tip" }), 0);
  assert.equal(Play.tipPctOf({ tip: "$10" }), 0, "4-1's dollars are not a percentage");
  assert.equal(Play.tipPctOf({}), 0);
  assert.equal(Play.tipPctOf(null), 0);
});

/* ---------- the play details the app leans on ---------- */

/* run until a free screen with this English title, taking the right answers; returns the state */
function untilFree(state, title) {
  for (let i = 0; i < 200; i++) {
    const cur = Play.current(state);
    assert.ok(cur.kind !== "end", "ran out of lesson before " + title);
    if (cur.kind === "free" && cur.title.en === title) return cur;
    if (cur.kind === "choice") Play.answer(state, cur.answer);
    else Play.answer(state, 0);
  }
  assert.fail("no free screen " + title);
}
function optionIndex(cur, label) {
  const i = cur.options.findIndex((o) => o.label === label);
  assert.ok(i >= 0, "no key " + label + " in " + JSON.stringify(cur.options.map((o) => o.label)));
  return i;
}

test("play: 4-1's Custom tip opens $5/$10/$20, $10 beams (the stars act) and is remembered", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-1");
  const state = Play.start(lesson, {}, 2);
  let cur = untilFree(state, "Add a tip?");
  Play.answer(state, optionIndex(cur, "Custom tip"));
  cur = Play.current(state);
  assert.equal(cur.kind, "free");
  assert.equal(cur.level, 1);
  assert.deepEqual(cur.options.map((o) => o.label), ["$5", "$10", "$20"]);
  Play.answer(state, optionIndex(cur, "$10"));
  cur = Play.current(state);
  assert.equal(cur.kind, "line", "the barista reacts");
  assert.equal(cur.who, "barista");
  assert.equal(cur.act, "stars", "the scene shows the stars");
  assert.deepEqual(plain(Play.picks(state)), { "latte-temp": "hot", "latte-where": "togo", tip: "$10" });

  /* No tip leaves the scene as it was (the machine is still there) and still ends the lesson */
  const second = Play.start(lesson, {}, 2);
  const tip = untilFree(second, "Add a tip?");
  Play.answer(second, optionIndex(tip, "No tip"));
  assert.equal(Play.current(second).act, "machine", "no new act for a plain thank-you");
  assert.deepEqual(plain(Play.picks(second)), { "latte-temp": "hot", "latte-where": "togo", tip: "No tip" });
  while (!Play.done(second)) Play.answer(second, 0);
});

test("play: 4-2's steak inserts the doneness menu before the next line", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-2");
  const state = Play.start(lesson, {}, 4);
  const main = untilFree(state, "Main course");
  Play.answer(state, optionIndex(main, "Steak"));
  let cur = Play.current(state);
  assert.equal(cur.kind, "line");
  assert.equal(cur.who, "you");
  assert.equal(cur.said, true, "the learner says the order");
  assert.equal(cur.en, "I'll have the steak, please.");
  assert.equal(cur.act, "food", "the scene puts the steak on the table");
  Play.answer(state, 0);
  cur = Play.current(state);
  assert.equal(cur.who, "server");
  assert.equal(cur.en, "How would you like your steak?");
  Play.answer(state, 0);
  cur = Play.current(state);
  assert.equal(cur.kind, "free");
  assert.equal(cur.title.en, "Steak");
  Play.answer(state, optionIndex(cur, "Medium rare"));
  cur = Play.current(state);
  assert.equal(cur.en, "Medium rare, please.");
  assert.deepEqual(plain(Play.picks(state)), { drink: "lemonade", starter: "soup of the day", main: "steak", steak: "Medium rare" });
  while (!Play.done(state)) Play.answer(state, 0);
  assert.deepEqual(plain(Play.picks(state)), { drink: "lemonade", starter: "soup of the day", main: "steak", steak: "Medium rare", dessert: "apple pie" },
    "the check keeps the pick");
});

/* ---------- branches and if ---------- */

/* walk to a choice list that holds every one of these sentences, taking the taught answer and the first free key */
function untilChoiceWith(state, texts) {
  for (let i = 0; i < 500; i++) {
    const cur = Play.current(state);
    assert.notEqual(cur.kind, "end", "ran out before the choice with " + texts.join(" / "));
    if (cur.kind === "choice" && texts.every((t) => cur.choices.some((c) => c.text === t))) return cur;
    if (cur.kind === "choice") Play.answer(state, cur.answer);
    else if (cur.kind === "free") Play.answer(state, 0);
    else Play.answer(state, 0);
  }
  assert.fail("no choice with " + texts.join(" / "));
}

test("play: no \"you\" line is said for the learner: every one is a question, a branch or free", () => {
  for (const lesson of LESSONS) {
    lesson.lines.forEach((line, i) => {
      if (line.who !== "you" || line.free) return;
      const choice = (Array.isArray(line.wrong) && line.wrong.length) || (Array.isArray(line.alts) && line.alts.length);
      assert.ok(choice, lesson.id + " line " + i + " is spoken by the learner but is not a choice: " + line.en);
    });
  }
});

test("play: a branch's every right sentence goes on, says its own words and writes its pick", () => {
  const branches = [
    { id: "u4-1", texts: ["Hot, please.", "Iced, please."], pick: "latte-temp", values: ["hot", "iced"] },
    { id: "u4-1", texts: ["To go, please.", "For here, please."], pick: "latte-where", values: ["togo", "here"] },
    { id: "u4-4", texts: ["For here, please.", "To go, please."], pick: "meal-where", values: ["here", "togo"] },
  ];
  for (const b of branches) {
    const lesson = LESSONS.find((l) => l.id === b.id);
    const zhOf = {};
    lesson.lines.forEach((l) => { if (l.en) zhOf[l.en] = l.zh; (l.alts || []).forEach((a) => { zhOf[a.en] = a.zh; }); });
    for (let k = 0; k < b.texts.length; k++) {
      const state = Play.start(lesson, {}, 7);
      const cur = untilChoiceWith(state, b.texts);
      const i = cur.choices.findIndex((c) => c.text === b.texts[k]);
      assert.ok(cur.choices[i].ok, b.texts[k] + " is a right choice");
      Play.answer(state, i);
      const said = Play.current(state);
      assert.equal(said.kind, "line", b.texts[k] + " becomes the learner's line");
      assert.equal(said.who, "you");
      assert.equal(said.said, true);
      assert.equal(said.en, b.texts[k]);
      assert.equal(said.zh, zhOf[b.texts[k]], b.texts[k] + "'s Chinese");
      assert.equal(plain(Play.picks(state))[b.pick], b.values[k], b.texts[k] + " writes " + b.pick);
      /* the whole lesson still ends after this branch */
      let steps = 0;
      while (!Play.done(state) && steps++ < 600) {
        const now = Play.current(state);
        if (now.kind === "choice") Play.answer(state, now.answer);
        else Play.answer(state, 0);
      }
      assert.ok(Play.done(state), b.id + " ended after " + b.texts[k]);
    }
  }
});

test("play: an if line plays only on its branch", () => {
  const lesson = {
    lines: [
      {
        who: "you", en: "Hot, please.", zh: "热的，谢谢。", pick: "temp", value: "hot",
        alts: [{ en: "Iced, please.", zh: "冰的，谢谢。", value: "iced" }],
      },
      { who: "barista", en: "Hot one coming up!", zh: "热的马上来。", if: { temp: "hot" } },
      { who: "barista", en: "Iced one coming up!", zh: "冰的马上来。", if: { temp: "iced" } },
      { who: "barista", en: "Anything else?", zh: "还要别的吗？" },
    ],
  };
  const heard = (iced) => {
    const state = Play.start(lesson, {}, 1), out = [];
    let steps = 0;
    while (!Play.done(state) && steps++ < 50) {
      const cur = Play.current(state);
      if (cur.kind === "choice") {
        Play.answer(state, iced ? cur.choices.findIndex((c) => c.text === "Iced, please.") : cur.answer);
        continue;
      }
      if (cur.kind === "line" && !cur.said) out.push(cur.en);
      Play.answer(state, 0);
    }
    return out;
  };
  assert.deepEqual(heard(false), ["Hot one coming up!", "Anything else?"]);
  assert.deepEqual(heard(true), ["Iced one coming up!", "Anything else?"]);
});

test("serve: 4-1's cup follows the branch; a save without the pick plays the first value", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-1");
  const cupAfter = (text) => {
    const state = Play.start(lesson, {}, 5);
    const cur = untilChoiceWith(state, ["Hot, please.", "Iced, please."]);
    Play.answer(state, cur.choices.findIndex((c) => c.text === text));
    let steps = 0;
    while (steps++ < 200) {
      const now = Play.current(state);
      if (now.kind === "serve") return { show: plain(now.show), picks: plain(Play.picks(state)) };
      if (now.kind === "choice") Play.answer(state, now.answer);
      else Play.answer(state, 0);
    }
    assert.fail("no serve after " + text);
  };
  const iced = cupAfter("Iced, please.");
  assert.deepEqual(iced.show, [{ key: "", item: "iced latte" }], "an iced latte is on the counter");
  assert.equal(iced.picks["latte-temp"], "iced");
  const hot = cupAfter("Hot, please.");
  assert.deepEqual(hot.show, [{ key: "", item: "latte" }], "a hot latte is on the counter");
  assert.equal(hot.picks["latte-temp"], "hot");

  /* an old save has no latte-temp: the first value (hot) is what the scene plays, never the iced branch */
  const old = {
    lines: [
      { who: "scene", act: "serve", show: [
        { item: "latte", if: { "latte-temp": "hot" } },
        { item: "iced latte", if: { "latte-temp": "iced" } },
      ] },
      {
        who: "you", en: "Hot, please.", zh: "热的，谢谢。", pick: "latte-temp", value: "hot",
        alts: [{ en: "Iced, please.", zh: "冰的，谢谢。", value: "iced" }],
      },
    ],
  };
  const state = Play.start(old, {}, 1);
  assert.deepEqual(plain(Play.current(state).show), [{ key: "", item: "latte" }], "the missing pick reads as hot");
});

test("serve: 4-4's tray and bag hold the same three dishes, chosen by meal-where", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-4");
  const three = [
    { key: "", item: "cheeseburger" }, { key: "", item: "fries" }, { key: "", item: "iced tea" }
  ];
  const showAfter = (text) => {
    const state = Play.start(lesson, {}, 5);
    const cur = untilChoiceWith(state, ["For here, please.", "To go, please."]);
    Play.answer(state, cur.choices.findIndex((c) => c.text === text));
    let steps = 0;
    while (steps++ < 200) {
      const now = Play.current(state);
      if (now.kind === "serve") return plain(now.show);
      if (now.kind === "choice") Play.answer(state, now.answer);
      else Play.answer(state, 0);
    }
    assert.fail("no serve after " + text);
  };
  assert.deepEqual(showAfter("For here, please."), three, "the tray, for here");
  assert.deepEqual(showAfter("To go, please."), three, "the same three in the bag, to go");
});

test("play: resolvedPicks puts each branch's first value under the saved picks", () => {
  const u41 = LESSONS.find((l) => l.id === "u4-1");
  const u44 = LESSONS.find((l) => l.id === "u4-4");
  assert.deepEqual(plain(Play.resolvedPicks(Play.start(u41, { tip: "$1" }, 1))),
    { tip: "$1", "latte-temp": "hot", "latte-where": "togo" }, "the taught values fill a save that never answered the branches");
  assert.deepEqual(plain(Play.resolvedPicks(Play.start(u41, { "latte-temp": "iced", "latte-where": "here" }, 1))),
    { "latte-temp": "iced", "latte-where": "here" }, "a saved pick wins over its default");
  assert.deepEqual(plain(Play.resolvedPicks(Play.start(u44, {}, 1))), { "meal-where": "here" });
  assert.deepEqual(plain(Play.picks(Play.start(u44, {}, 1))), {}, "the saved notebook stays empty: only the resolved copy is filled");
});

test("play: the caller's notebook is copied, never changed", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-2");
  const picks = { drink: "water" };
  const state = Play.start(lesson, picks, 9);
  while (!Play.done(state)) {
    const cur = Play.current(state);
    if (cur.kind === "choice") Play.answer(state, cur.answer);
    else if (cur.kind === "free") Play.answer(state, 0);
    else Play.answer(state, 0);
  }
  assert.deepEqual(picks, { drink: "water" }, "the caller's object is untouched");
  assert.notDeepEqual(plain(Play.picks(state)), { drink: "water" }, "the state has its own notebook");
  assert.deepEqual(plain(Play.picks(state)), { drink: "lemonade", starter: "soup of the day", main: "chicken salad", dessert: "apple pie" },
    "the first key of each menu, plus the drink already there");
});

/* ---------- the scenes ---------- */

test("scenes: every act the course names exists and draws in the four tones", () => {
  const want = {
    cafe: ["machine", "hand", "stars"],
    diner: ["menu", "water", "soup", "bread", "food", "dessert", "check", "reader", "sulk", "beam", "frozen"],
    burger: ["order", "tray", "number"]
  };
  for (const [name, acts] of Object.entries(want)) {
    assert.ok(Scenes[name], "scene " + name);
    for (const act of acts) assert.ok(Scenes[name].acts.includes(act), name + " has " + act);
    for (const act of acts) for (const t of [0, 1000]) for (const talk of [null, "you", "server"]) {
      const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
      assert.doesNotThrow(() => Scenes[name].draw(g, t, { talk, act }), name + " " + act + " at " + t);
      for (let i = 0; i < g.buf.length; i++) assert.ok(g.buf[i] >= 0 && g.buf[i] <= 3, name + " " + act + ": byte " + i);
    }
  }
  for (const lesson of LESSONS) {
    for (const line of lesson.lines) {
      if (line.act) assert.ok(Scenes[lesson.scene].acts.includes(line.act), lesson.id + " line act " + line.act);
      for (const o of line.options || []) if (o.act) assert.ok(Scenes[lesson.scene].acts.includes(o.act), lesson.id + " option act " + o.act);
      for (const o of line.options || []) for (const m of o.more || []) if (m.act) assert.ok(Scenes[lesson.scene].acts.includes(m.act));
    }
  }
});

test("path: the English unit signs ('1 Arrival · Soon') fit the 165 px LCD", () => {
  const names = ["1 Arrival · Soon", "2 Transit · Soon", "3 Hotel · Soon", "4 Eating", "5 Shops · Soon", "6 Trouble · Soon"];
  for (const name of names) {
    assert.ok(UI.measure(name, 1) <= UI.column().w - 12, name + " is " + UI.measure(name, 1) + " px");
  }
});

/* ---------- the course's map: whatever units COURSE.units holds ---------- */

/* a fake course built in memory: unit 1 gets two tiny copies of the cafe lesson (so it has a quiz), before the
   real unit 4. Never written to disk: the app must play whatever units its course holds. */
function fakeCourse() {
  const clone = (id) => {
    const l = plain(COURSE.lessons[0]);
    l.id = id;
    l.unit = 1;
    l.title = { zh: "单元一 " + id, en: "Unit one " + id };
    l.phrases = l.phrases.map((p, i) => ({ ...p, id: id + "." + (i + 1) }));
    return l;
  };
  return {
    units: [
      { unit: 1, lessons: ["u1-1", "u1-2"] },
      { unit: 4, lessons: ["u4-1", "u4-2", "u4-3", "u4-4"] }
    ],
    lessons: [clone("u1-1"), clone("u1-2"), ...COURSE.lessons]
  };
}

test("course: unit 4 is four lessons and its quiz, one stop after another", () => {
  const all = plain(CourseMap.units(COURSE));
  const nums = all.map((u) => u.unit);
  assert.ok(nums.includes(4) && nums.every((n) => n >= 1 && n <= 6), "units of the trip, unit 4 among them");
  assert.deepEqual(nums, nums.slice().sort((a, b) => a - b), "in trip order");
  const units = all.filter((u) => u.unit === 4);
  assert.deepEqual(units[0].order, ["u4-1", "u4-2", "u4-3", "u4-4", "u4-test"], "the four lessons, then the quiz");
  assert.equal(units[0].test, "u4-test");
  const stops = plain(CourseMap.flat(units, [1, 2, 3, 4, 5, 6]));
  assert.deepEqual(stops.map((s) => s.n), [0, 1, 2, 3, 4], "five stones, numbered once");
  assert.deepEqual(stops.map((s) => s.no), [1, 2, 3, 4, 0], "the quiz is no lesson number");
});

test("course: a unit's order is its lessons then its quiz, and every unit opens from the start", () => {
  const units = plain(CourseMap.units(fakeCourse()));
  assert.deepEqual(units.map((u) => u.unit), [1, 4]);
  assert.deepEqual(units[0].order, ["u1-1", "u1-2", "u1-test"], "two lessons earn a quiz");
  assert.equal(units[0].test, "u1-test");
  assert.deepEqual(units[1].order, ["u4-1", "u4-2", "u4-3", "u4-4", "u4-test"]);
  /* a one-lesson unit has no quiz (its order is the lesson alone) */
  const solo = plain(CourseMap.units({ units: [{ unit: 2, lessons: ["u4-1"] }], lessons: COURSE.lessons }));
  assert.deepEqual(solo[0].order, ["u4-1"]);
  assert.equal(solo[0].test, "");
  /* every unit is open from the start; each has its own now stone, and its own second lesson waits */
  const done = [];
  for (const u of units) assert.equal(LoLearn.progress.open(u.order, done, u.order[0]), true, "unit " + u.unit + " opens");
  assert.equal(LoLearn.progress.open(units[0].order, done, "u1-2"), false, "u1-2 waits for u1-1");
  assert.equal(LoLearn.progress.open(units[1].order, done, "u4-2"), false, "u4-2 waits for u4-1");
  assert.equal(LoLearn.progress.open(units[1].order, done, "u4-1"), true, "unit 4 opens whatever unit 1 does");
  assert.equal(LoLearn.progress.next(units[0].order, ["u1-1"]), "u1-2");
  assert.equal(LoLearn.progress.next(units[1].order, ["u1-1"]), "u4-1", "each unit has its own now");
});

test("title: the status is the first unfinished stop in trip order, and the quiz stop says the quiz", () => {
  const course = fakeCourse(), units = CourseMap.units(course), nums = [1, 2, 3, 4, 5, 6];
  const name = (s, lang) => s.unit === 1 ? (lang === "zh" ? "1 抵达" : "1 Arrival") : (lang === "zh" ? "4 吃" : "4 Eating");
  const en = { lessonAt: "Lesson {n}", partQuiz: "Unit quiz", allDone: "All done" };
  const zh = { lessonAt: "第 {n} 课", partQuiz: "单元测验", allDone: "全部学完" };
  const status = (done, T, lang) => {
    const s = CourseMap.firstUnfinished(units, nums, done);
    return CourseMap.status(s, T, s ? name(s, lang) : "");
  };
  assert.equal(status([], en, "en"), "1 Arrival · Lesson 1");
  assert.equal(status(["u1-1"], en, "en"), "1 Arrival · Lesson 2");
  assert.equal(status(["u1-1", "u1-2"], en, "en"), "1 Arrival · Unit quiz");
  assert.equal(status(["u1-1", "u1-2", "u1-test"], en, "en"), "4 Eating · Lesson 1", "unit 1 done, unit 4's first lesson");
  assert.equal(status(plain(CourseMap.flat(units, nums)).map((s) => s.id), en, "en"), "All done");
  assert.equal(status([], zh, "zh"), "1 抵达 · 第 1 课");
  assert.equal(status(["u1-1"], zh, "zh"), "1 抵达 · 第 2 课");
  assert.equal(status(["u1-1", "u1-2"], zh, "zh"), "1 抵达 · 单元测验");
  assert.equal(status(plain(CourseMap.flat(units, nums)).map((s) => s.id), zh, "zh"), "全部学完");
});

test("quiz: each unit asks only its own lessons, and its badge names the unit and its lesson count", () => {
  const course = fakeCourse();
  for (const seed of [1, 7]) {
    const q = plain(UnitTest.start(CourseMap.quizCourse(course, 1), seed, "en"));
    assert.ok(q.total > 0, "unit 1's quiz has questions");
    assert.deepEqual([...new Set(q.list.map((x) => x.ex.target.phrase.split(".")[0]))].sort(), ["u1-1", "u1-2"],
      "only unit 1's lessons");
    assert.ok(q.list.every((x) => x.lesson.unit === 1), "every question's lesson is unit 1's");
    const q4 = plain(UnitTest.start(CourseMap.quizCourse(course, 4), seed, "en"));
    assert.equal(q4.total, 10, "unit 4's quiz is still ten questions");
    assert.ok(q4.list.every((x) => x.lesson.unit === 4), "every question's lesson is unit 4's");
  }
  /* the counts in the UI's language: Chinese numerals for Chinese, plain numbers for English */
  assert.equal(CourseMap.numText(2, "zh"), "两");
  assert.equal(CourseMap.numText(3, "zh"), "三");
  assert.equal(CourseMap.numText(4, "zh"), "四");
  assert.equal(CourseMap.numText(4, "en"), "4");
  assert.equal(CourseMap.lessonText("{n}课的词句混在一起考", 2, "zh"), "两课的词句混在一起考");
  assert.equal(CourseMap.lessonText("{n}课的词句混在一起考", 4, "zh"), "四课的词句混在一起考");
  assert.equal(CourseMap.lessonText("Phrases from all {n} lessons", 4, "en"), "Phrases from all 4 lessons");
  assert.equal(CourseMap.lessonText("{n}课的词句都考了一遍", 4, "zh"), "四课的词句都考了一遍");
  /* the badge names the unit, and its sub line the lesson count */
  assert.equal(CourseMap.fmt("Unit {u} passed", { u: 1 }), "Unit 1 passed");
  assert.equal(CourseMap.fmt("单元 {u} 过关", { u: 4 }), "单元 4 过关");
});

test("scene picks: a lesson's art reads its own unit's notebook, never unit 4's", () => {
  const picks = { u1: { "latte-temp": "iced" }, u4: { drink: "iced tea" } };
  assert.deepEqual(plain(CourseMap.picksFor(picks, { unit: 1 })), { "latte-temp": "iced" });
  assert.deepEqual(plain(CourseMap.picksFor(picks, { unit: 4 })), { drink: "iced tea" });
  assert.deepEqual(plain(CourseMap.picksFor(picks, { unit: 9 })), {}, "a unit with no notebook yet");
  assert.deepEqual(plain(CourseMap.picksFor(picks, {})), {});
  assert.deepEqual(plain(CourseMap.picksFor(null, { unit: 1 })), {});
});

test("tip pad: the amount under a percentage is unit 4's bill, so only unit 4 shows it", () => {
  const money = (pct) => "$" + pct + ".00";
  assert.equal(CourseMap.optionSub(4, "tip", "15%", money), "$15.00");
  assert.equal(CourseMap.optionSub(4, "tip", "20%", money), "$20.00");
  assert.equal(CourseMap.optionSub(1, "tip", "15%", money), "", "another unit's tip pad shows the label alone");
  assert.equal(CourseMap.optionSub(4, "menu", "15%", money), "", "a menu row has no amount under it");
  assert.equal(CourseMap.optionSub(4, "tip", "Custom tip", money), "", "only a percentage has an amount");
});


/* ---------- lengths at the smallest screen ---------- *//* Every text the app can draw, with the room it has. A speech box shows two lines of English and two of Chinese
   at 165 x 179; a key shows two. Three wrapped lines is the most a screen region can hold without a scroll, and
   a tip is read on its own card, so it may run to six. */
function allTexts(lesson) {
  const out = [];
  const add = (text, where, max = 3) => { if (typeof text === "string" && text !== "") out.push({ text, where, max }); };
  const optionTexts = (list, where) => {
    (list || []).forEach((o, i) => {
      const w = where + "[" + i + "]";
      add(o.label, w + ".label");
      add(o.item, w + ".item");
      add(o.say, w + ".say");
      if (o.react) { add(o.react.en, w + ".react.en"); add(o.react.zh, w + ".react.zh"); }
      const tpl = o.say;
      if (tpl && o.item) add(tpl.replace(/\{item\}/g, o.item), w + ".say+item");
      optionTexts(o.more, w + ".more");
      (o.then || []).forEach((l, j) => lineTexts(l, w + ".then[" + j + "]"));
    });
  };
  const lineTexts = (l, where) => {
    add(l.en, where + ".en");
    add(l.zh, where + ".zh");
    (l.alts || []).forEach((a, i) => {
      add(a.en, where + ".alts[" + i + "].en");
      add(a.zh, where + ".alts[" + i + "].zh");
    });
    (l.wrong || []).forEach((w, i) => {
      add(w.en, where + ".wrong[" + i + "].en");
      if (w.oops) { add(w.oops.en, where + ".wrong[" + i + "].oops.en", 3); add(w.oops.zh, where + ".wrong[" + i + "].oops.zh", 3); }
    });
    if (l.say) add(l.say, where + ".say");
    optionTexts(l.options, where + ".options");
    (l.then || []).forEach((t, i) => lineTexts(t, where + ".then[" + i + "]"));
  };
  add(lesson.title.zh, lesson.id + ".title.zh");
  add(lesson.title.en, lesson.id + ".title.en");
  lesson.lines.forEach((l, i) => lineTexts(l, lesson.id + ".lines[" + i + "]"));
  lesson.phrases.forEach((p, i) => { add(p.en, lesson.id + ".phrases[" + i + "].en"); add(p.zh, lesson.id + ".phrases[" + i + "].zh"); });
  add(lesson.tip.zh, lesson.id + ".tip.zh", 6);
  add(lesson.tip.en, lesson.id + ".tip.en", 6);
  for (const ex of Drill.build(lesson, 1)) {
    add(ex.big, lesson.id + " drill " + ex.type + ".big");
    if (ex.line) add(ex.line.en, lesson.id + " drill " + ex.type + ".line.en");
    (ex.options || []).forEach((o, i) => add(o.text, lesson.id + " drill " + ex.type + ".opt" + i));
    add(ex.hint, lesson.id + " drill " + ex.type + ".hint");
  }
  return out;
}

test("text: no English or Chinese line needs more than the 165 px screen can show", () => {
  let checked = 0;
  for (const lesson of LESSONS) {
    for (const item of allTexts(lesson)) {
      /* wrap(165) is the screen's width, for the number of lines the screen has room for */
      const wide = Array.from(UI.wrap(item.text, 165));
      assert.ok(wide.length >= 1, item.where + ": wraps to nothing");
      assert.ok(wide.length <= item.max, item.where + ": " + wide.length + " lines at 165 px (at most " + item.max + " fit): " + JSON.stringify(wide));
      /* The width is measured on the column the views really draw in (159 px less 12 px of padding). lo-learn
         0.2.0's wrap() counts a space as its glyph width while text() advances one pixel further, so a line
         returned for a width w can measure a pixel per gap over w; sdk/ is read-only here, so the test asks the
         real column and checks the screen, which is what a learner would see. */
      const narrow = Array.from(UI.wrap(item.text, 147));
      for (const line of narrow) {
        assert.ok(UI.measure(line, 1) <= 165, item.where + ": a line is wider than the screen: " + JSON.stringify(line));
      }
      checked++;
    }
  }
  assert.ok(checked > 150, "every line was measured: " + checked);
});

/* ---------- the daily review's phrases ---------- */

test("review: every phrase is asked from its source line, by meaning, english, fill or order", () => {
  let asked = 0, fallbacks = 0;
  for (const lesson of LESSONS) {
    for (const phrase of lesson.phrases) {
      const text = plain(Drill.phraseText(lesson, phrase));
      const line = lesson.lines[phrase.line];
      if (line && !line.free) assert.equal(text.en, line.en, phrase.id + ": the line it points at is the sentence");
      else assert.equal(text.en, phrase.en, phrase.id + ": a free-line title falls back to the phrase itself");
      for (const kind of Drill.REVIEW_TYPES) {
        const ex = Drill.review(lesson, phrase, 3, "zh", kind);
        assert.ok(ex, phrase.id + " " + kind + ": an exercise");
        assert.ok(Drill.REVIEW_TYPES.includes(ex.type), phrase.id + " " + kind + ": " + ex.type);
        assert.notEqual(ex.type, "reply", phrase.id + ": a review never asks a reply");
        if (ex.type !== kind) fallbacks++;
        assert.deepEqual(plain(ex.target), { phrase: phrase.id }, phrase.id + ": the target is the phrase");
        assert.equal(ex.review, true);
        assert.deepEqual(plain(LoLearn.ex.check(ex, rightAnswer(ex))).ok, true,
          phrase.id + " " + kind + ": the right answer is right");
        assert.equal(plain(LoLearn.ex.check(ex, wrongAnswer(ex))).ok, false, phrase.id + " " + kind + ": a wrong answer is wrong");
        const again = Drill.again(ex, lesson, 9, "zh");
        assert.ok(again && again.review && again.phrase === phrase.id, phrase.id + ": the retry keeps the phrase");
        assert.equal(again.type, ex.type);
        asked++;
      }
    }
  }
  assert.ok(asked >= 45, "every phrase was asked four ways: " + asked);
  assert.ok(fallbacks >= 1, "the '...,' phrase falls back instead of making an impossible order: " + fallbacks);
  assert.equal(Drill.review(LESSONS[0], null, 1), null, "no phrase, no question");
});

/* ---------- the drill ---------- */

function rightAnswer(ex) {
  if (ex.type === "meaning" || ex.type === "english" || ex.type === "reply" || ex.type === "listen") return ex.answer;
  if (ex.type === "fill") {
    const used = new Set();
    return ex.gapWords.map((g) => {
      const i = ex.tiles.findIndex((t, j) => !used.has(j) && t.toLowerCase() === g.toLowerCase());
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
function wrongAnswer(ex) {
  if (ex.type === "meaning" || ex.type === "english" || ex.type === "reply" || ex.type === "listen") return (ex.answer + 1) % ex.options.length;
  if (ex.type === "fill") return [];
  if (ex.type === "order") {
    const right = rightAnswer(ex);
    return right.length > 1 ? right.slice().reverse() : [];
  }
  assert.fail("unknown type " + ex.type);
}

/* every English word and Chinese meaning the lesson holds, for the "same lesson" checks */
function lessonZh(lesson) {
  const out = new Set();
  const walk = (l) => {
    if (typeof l.zh === "string") out.add(l.zh);
    (l.alts || []).forEach((a) => { if (a.zh) out.add(a.zh); });
    (l.wrong || []).forEach((w) => { if (w.oops && w.oops.zh) out.add(w.oops.zh); });
    (l.options || []).forEach((o) => {
      if (o.react && o.react.zh) out.add(o.react.zh);
      walk({ options: o.more || [], then: o.then || [] });
    });
    (l.then || []).forEach(walk);
  };
  lesson.lines.forEach(walk);
  return out;
}
function lessonEnWords(lesson) {
  const out = new Set();
  const collect = (text) => String(text || "").split(/\s+/).forEach((raw) => {
    const w = raw.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "").toLowerCase();
    if (w) out.add(w);
  });
  const options = (list) => (list || []).forEach((o) => {
    collect(o.label); collect(o.item); collect(o.say);
    if (o.react) collect(o.react.en);
    options(o.more);
    (o.then || []).forEach(line);
  });
  const line = (l) => {
    collect(l.en);
    (l.alts || []).forEach((a) => collect(a.en));
    (l.wrong || []).forEach((w) => { collect(w.en); if (w.oops) collect(w.oops.en); });
    options(l.options);
    (l.then || []).forEach(line);
  };
  lesson.lines.forEach(line);
  return out;
}

test("drill: every lesson builds every question, and each type checks a right and a wrong answer", () => {
  const seen = new Set();
  for (const lesson of LESSONS) {
    const list = Drill.build(lesson, 3);
    assert.equal(list.length, lesson.drill.length, lesson.id + ": one question per drill item");
    for (const ex of list) {
      seen.add(ex.type);
      assert.ok(["pick", "reply", "fill", "build"].includes(ex.view), ex.type + " has a view");
      assert.notEqual(ex.type, "reply", lesson.id + ": choosing what to say next is the scene's job, not the drill's");
      const right = rightAnswer(ex);
      const good = plain(LoLearn.ex.check(ex, right));
      assert.equal(good.ok, true, lesson.id + " " + ex.type + ": the right answer is right");
      const bad = plain(LoLearn.ex.check(ex, wrongAnswer(ex)));
      assert.equal(bad.ok, false, lesson.id + " " + ex.type + ": a wrong answer is wrong");
      assert.ok(LoLearn.ex.scored(ex), ex.type + " is scored");

      if (ex.type === "meaning") {
        const zh = lessonZh(lesson);
        ex.options.forEach((o) => assert.ok(zh.has(o.text), "a meaning from the same lesson: " + o.text));
      }
      if (ex.type === "english") {
        /* the Chinese of a line, three English lines of the same lesson; the wrong ones never mean the same */
        const line = lesson.lines[ex.target.line];
        assert.equal(ex.big, line.zh, lesson.id + ": the prompt is the line's Chinese");
        assert.equal(ex.autoSay, false, lesson.id + ": the English is not read while the question shows");
        assert.equal(ex.say, line.en, lesson.id + ": the right answer is the line's English");
        assert.equal(ex.options.length, 3, lesson.id + ": three English lines");
        assert.equal(ex.options[ex.answer].text, line.en);
        const pairs = lesson.lines.filter((l) => !l.free && l.en && l.zh);
        const en = new Set(pairs.map((l) => l.en));
        const zh = new Set(pairs.map((l) => l.zh));
        ex.options.forEach((o, i) => {
          assert.ok(en.has(o.text), "an English line from the same lesson: " + o.text);
          if (i !== ex.answer) assert.notEqual(o.text, line.en, "no option repeats the right sentence");
        });
        const said = new Set(ex.options.map((o) => o.text));
        assert.equal(said.size, ex.options.length, lesson.id + ": no duplicate keys");
        ex.options.forEach((o, i) => {
          if (i === ex.answer) return;
          const other = pairs.find((l) => l.en === o.text);
          assert.ok(!other || other.zh !== line.zh, "a wrong key never means the same: " + o.text);
          assert.ok(zh.has(other.zh), "and it is a meaning the lesson has");
        });
      }
      if (ex.type === "fill" || ex.type === "listen") {
        const words = lessonEnWords(lesson);
        ex.tiles && ex.tiles.forEach((t) => assert.ok(words.has(t.toLowerCase()), "a tile from the lesson: " + t));
        ex.options && ex.options.forEach((o) => assert.ok(words.has(o.text.toLowerCase()), "a word from the lesson: " + o.text));
      }
      /* a fresh ask keeps the type and target and is still answerable */
      const again = Drill.again(ex, lesson, 17);
      assert.equal(again.type, ex.type);
      assert.deepEqual(plain(again.target), plain(ex.target));
      assert.equal(plain(LoLearn.ex.check(again, rightAnswer(again))).ok, true, "the retry is right");
    }
  }
  assert.deepEqual([...seen].sort(), ["english", "fill", "listen", "meaning", "order"]);
  /* every lesson asks Chinese -> English, and every lesson keeps a fill or an order (a hand-written sentence) */
  for (const lesson of LESSONS) {
    const list = Drill.build(lesson, 3);
    assert.ok(list.some((ex) => ex.type === "english"), lesson.id + ": asks Chinese -> English");
    assert.ok(list.some((ex) => ex.type === "fill" || ex.type === "order"), lesson.id + ": keeps a fill or an order");
    assert.ok(list.length >= 6 && list.length <= 7, lesson.id + ": 6-7 questions (" + list.length + ")");
    assert.ok(!list.some((ex) => ex.type === "reply"), lesson.id + ": never a reply");
  }
  /* an old course file's reply item is asked as english on its own line, and the type stays registered for a
     save or a script written before the change */
  const legacy = { ...LESSONS[0], id: "legacy", drill: [{ type: "reply", line: 1 }] };
  const mapped = Drill.build(legacy, 3);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].type, "english", "a reply item builds english");
  assert.deepEqual(plain(mapped[0].target), { line: 1 });
  assert.equal(mapped[0].big, LESSONS[0].lines[1].zh, "on the same line");
  assert.ok(Drill.TYPES.includes("reply"), "reply stays registered so an old exercise cannot crash a run");
  const old = LoLearn.ex.make("reply", { lesson: LESSONS[0], rng: LoLearn.ex.rng(1), lang: "zh" }, { line: 4 });
  assert.equal(old.type, "reply", "an old reply can still be built");
  assert.equal(plain(LoLearn.ex.check(old, old.answer)).ok, true);
  const oldAgain = Drill.again(old, LESSONS[0], 1);
  assert.equal(oldAgain.type, "reply", "and again() asks the old type again without throwing");
  /* 4-3's order question is eight words in the dialogue, too long for the smallest build screen:
     it asks the line's own phrase ("Can we get the check, please?"), which fits */
  const u43 = LESSONS.find((l) => l.id === "u4-3");
  const orderEx = Drill.build(u43, 8).find((ex) => ex.type === "order");
  assert.equal(orderEx.sentence, "Can we get the check, please?");
  assert.ok(orderEx.seq.length <= 7);
});

test("drill: the session asks the missed questions once more at the end, then ends", () => {
  for (const lesson of LESSONS) {
    const base = Drill.build(lesson, 8).length;
    const allRight = Drill.session(lesson, 8);
    let n = 0;
    while (!allRight.done()) { allRight.answer(true); n++; }
    assert.equal(n, base, lesson.id + ": a clean run asks each question once");
    assert.equal(allRight.count(), base);

    const s = Drill.session(lesson, 8);
    const first = s.current();
    s.answer(false);
    const types = [first.type];
    while (!s.done()) { types.push(s.current().type); s.answer(true); }
    assert.equal(types.length, base + 1, lesson.id + ": one miss comes back once");
    assert.equal(types[types.length - 1], first.type, lesson.id + ": the retry is the missed question");
    assert.equal(s.count(), base + 1);
    assert.equal(s.misses().length, 1);
  }
});

/* ---------- the save reader ---------- */

test("save reader: junk is dropped, a newer save is never written, an unreadable load is blank", () => {
  const order = LESSONS.map((l) => l.id).concat(["u4-test"]);
  const ids = LESSONS.map((l) => l.id);
  const junk = SaveDoc.load({
    v: 1,
    srs: { boxes: { "u4-1.1": [1, "2026-11-30"], nope: ["x"], "u4-1.2": [9, "2026-02-31"] }, days: { last: "bad", streak: "x" } },
    prog: { les: [1, "u4-1", "ghost", "u4-test", "u4-1"], goal: { day: "2026-02-31", n: -1 }, log: ["2026-13-01", "2026-11-30", "2026-11-30"] },
    picks: { u4: { drink: "water", bad: 3, tip: "20%" }, x: { drink: "water" }, u5: "no" },
    seen: ["u4-1", "ghost", 1, "u4-1"]
  }, false, order, ids);
  assert.equal(junk.newer, false);
  assert.equal(junk.unreadable, false);
  assert.equal(junk.canWrite, true);
  const doc = plain(junk.doc);
  assert.deepEqual(doc.srs.boxes, { "u4-1.1": [1, "2026-11-30"] });
  assert.deepEqual(doc.srs.days, { last: "", streak: 0 });
  assert.deepEqual(doc.prog.les, ["u4-1", "u4-test"]);
  assert.deepEqual(doc.prog.goal, { day: "", n: 0 });
  assert.deepEqual(doc.prog.log, ["2026-11-30"]);
  assert.deepEqual(doc.picks, { u4: { drink: "water", tip: "20%" } });
  assert.deepEqual(doc.seen, ["u4-1"]);

  /* v:2 is read as far as this build knows, but canWrite false means save() never overwrites it */
  const newer = SaveDoc.load({ v: 2, srs: { boxes: { "u4-1.1": [2, "2026-12-01"] } }, prog: { les: ["u4-1"] }, picks: {}, seen: ["u4-1"] },
    false, order, ids);
  assert.equal(newer.newer, true);
  assert.equal(newer.canWrite, false, "a newer save is never written over");
  assert.deepEqual(plain(newer.doc.prog.les), ["u4-1"], "it is still read");

  const failed = SaveDoc.load({ v: 1, picks: { u4: { drink: "water" } } }, true, order, ids);
  assert.equal(failed.unreadable, true);
  assert.equal(failed.canWrite, false, "a load that failed is never written over");
  assert.deepEqual(plain(failed.doc), plain(SaveDoc.blank()));

  for (const junkValue of [null, undefined, "text", 4, []]) {
    const r = SaveDoc.load(junkValue, false, order, ids);
    assert.equal(r.newer, false);
    assert.equal(r.canWrite, true);
    assert.deepEqual(plain(r.doc), plain(SaveDoc.blank()));
  }
  assert.equal(SaveDoc.V, 1);
});

/* ---------- the warm-up ---------- */

test("warm-up: every lesson's teach items are cards, then one match board, then the scene", () => {
  for (const lesson of LESSONS) {
    assert.ok(lesson.teach.length >= 3 && lesson.teach.length <= 6, lesson.id + ": " + lesson.teach.length + " teach items");
    const w = Warmup.start(lesson, 11, false);
    assert.deepEqual(plain(w.cards), plain(lesson.teach), lesson.id + ": one card per teach item");
    assert.equal(w.total, lesson.teach.length + 1, lesson.id + ": the cards plus the match board");
    assert.equal(w.skip, false);
    assert.equal(w.phase, "card");
    assert.equal(Warmup.current(w).kind, "card");
    assert.deepEqual(plain(w.left.map((x) => x.text)), lesson.teach.map((t) => t.en), lesson.id + ": English keeps teaching order");
    assert.deepEqual(plain(w.right.map((x) => x.key)).sort(), plain(w.left.map((x) => x.key)).sort());
    if (w.left.length >= 3) {
      for (let i = 0; i < w.left.length; i++) {
        assert.notEqual(w.right[i].key, w.left[i].key, lesson.id + ": no Chinese sits straight across from its English on row " + i);
      }
    }

    const again = Warmup.start(lesson, 11, true);
    assert.deepEqual(plain(again.right), plain(w.right), lesson.id + ": the seed shuffles the Chinese the same way");
    assert.equal(again.skip, true, lesson.id + ": a done lesson may skip");
    assert.equal(Warmup.skipAllowed(w), false, lesson.id + ": no Skip on a first run");
    assert.equal(Warmup.skipAllowed(again), true, lesson.id + ": Skip is on the first card of a replay");
    assert.equal(Warmup.applies("lesson"), true);
    assert.equal(Warmup.applies("review"), false);
    assert.equal(Warmup.applies("test"), false);

    for (let i = 0; i < lesson.teach.length; i++) {
      assert.equal(Warmup.current(w).kind, "card");
      Warmup.nextCard(w);
    }
    assert.equal(w.phase, "match");
    assert.equal(w.at, lesson.teach.length);
    assert.equal(Warmup.current(w).kind, "match");
    Warmup.nextCard(again);
    assert.equal(Warmup.skipAllowed(again), false, lesson.id + ": Skip is gone after the first card");

    const wrongAt = w.right.findIndex((r) => r.key !== w.left[0].key);
    assert.equal(Warmup.select(w, "L", 0).kind, "select");
    assert.equal(Warmup.select(w, "R", wrongAt).kind, "wrong", lesson.id + ": a wrong pair is marked");
    assert.equal(Warmup.matchedCount(w), 0);
    Warmup.clearWrong(w);
    assert.equal(w.selL, -1);
    assert.equal(w.selR, -1);

    for (let i = 0; i < w.left.length; i++) {
      const j = w.right.findIndex((r) => r.key === w.left[i].key);
      assert.equal(Warmup.select(w, "L", i).kind, "select");
      assert.equal(Warmup.select(w, "R", j).kind, "match", lesson.id + ": pair " + i + " matches");
    }
    assert.ok(Warmup.allMatched(w));
    assert.equal(Warmup.matchedCount(w), w.left.length);
  }
  const none = Warmup.start({ teach: [] }, 1, true);
  assert.equal(none.phase, "match");
  assert.equal(none.total, 1);
  assert.equal(none.skip, false, "nothing to skip when there are no cards");
});

/* ---------- the card between the parts ---------- */

test("parts: a lesson's cards run warm-up, scene, practice, with the lesson's own title on the scene", () => {
  const T = {
    partWarm: "Warm-up", partScene: "Scene", partPractice: "Practice", partReview: "Review", partQuiz: "Unit quiz",
    partWarmSub: "Meet {n} words first", partPracticeSub: "Use what you just learned",
    partReviewSub: "{n} to review today", partQuizSub: "Phrases from all four lessons"
  };
  const ZH = {
    partWarm: "热身", partScene: "场景", partPractice: "练习", partReview: "复习", partQuiz: "单元测验",
    partWarmSub: "先认识 {n} 个词", partPracticeSub: "把刚学的词句再用一遍", partReviewSub: "今天有 {n} 句要复习",
    partQuizSub: "四课的词句混在一起考"
  };
  assert.deepEqual(plain(Parts.LESSON), ["warm", "scene", "practice"]);
  for (const lesson of LESSONS) {
    const cards = plain(Parts.LESSON).map((part) => plain(Parts.card(part, T, { title: lesson.title.en, teach: lesson.teach.length })));
    assert.deepEqual(cards.map((c) => c.name), ["Warm-up", "Scene", "Practice"], lesson.id + ": the order of the parts");
    assert.equal(cards[0].sub, "Meet " + lesson.teach.length + " words first");
    assert.equal(cards[1].sub, lesson.title.en, lesson.id + ": the scene card says the lesson's own title");
    assert.equal(cards[2].sub, "Use what you just learned");
    cards.forEach((c, i) => {
      assert.deepEqual(c.parts.map((p) => p.id), ["warm", "scene", "practice"]);
      assert.deepEqual(c.parts.map((p) => p.on), [i === 0, i === 1, i === 2], lesson.id + ": only the current part is ink");
      assert.deepEqual(c.parts.map((p) => p.label), ["Warm-up", "Scene", "Practice"]);
    });
    const zh = plain(Parts.LESSON).map((part) => plain(Parts.card(part, ZH, { title: lesson.title.zh, teach: lesson.teach.length })));
    assert.deepEqual(zh.map((c) => c.name), ["热身", "场景", "练习"]);
    assert.equal(zh[0].sub, "先认识 " + lesson.teach.length + " 个词");
    assert.equal(zh[1].sub, lesson.title.zh);
  }
  const review = plain(Parts.card("review", T, { due: 3 }));
  assert.equal(review.name, "Review");
  assert.equal(review.sub, "3 to review today");
  assert.deepEqual(review.parts, [], "the review is not one of the lesson's three steps: no row");
  const reviewZh = plain(Parts.card("review", ZH, { due: 3 }));
  assert.equal(reviewZh.name, "复习");
  assert.equal(reviewZh.sub, "今天有 3 句要复习");
  /* the unit quiz's card: its own name and line, also without a row */
  const quiz = plain(Parts.card("quiz", T, {}));
  assert.equal(quiz.name, "Unit quiz");
  assert.equal(quiz.sub, "Phrases from all four lessons");
  assert.deepEqual(quiz.parts, [], "the quiz is not one of a lesson's steps");
  const quizZh = plain(Parts.card("quiz", ZH, {}));
  assert.equal(quizZh.name, "单元测验");
  assert.equal(quizZh.sub, "四课的词句混在一起考");
  assert.equal(plain(Parts.card("nope", T, {})).name, "Warm-up", "an unknown part falls back to the first");
});

/* ---------- the meal arrives ---------- */

/* walk a lesson to its serve moment, taking the right answer and the free keys `choices` names in order;
   returns the moment and the one before it */
function untilServe(lesson, choices, seed = 5) {
  const state = Play.start(lesson, {}, seed);
  let freeAt = 0, steps = 0, prev = null;
  while (steps++ < 900) {
    const cur = Play.current(state);
    if (cur.kind === "end") assert.fail(lesson.id + ": no serve moment");
    if (cur.kind === "serve") return { state, cur, prev };
    prev = cur;
    if (cur.kind === "free") { Play.answer(state, choices[freeAt] === undefined ? 0 : choices[freeAt]); freeAt++; continue; }
    if (cur.kind === "choice") { Play.answer(state, cur.answer); continue; }
    Play.answer(state, 0);
  }
  assert.fail(lesson.id + ": the walk did not end");
}

test("serve: 4-2 puts exactly the ordered dishes on the table, on every menu path", () => {
  const lesson = LESSONS.find((l) => l.id === "u4-2");
  const paths = freePaths(lesson);
  assert.equal(paths.length, 135);
  const sizes = new Set();
  for (const path of paths) {
    const { state, cur } = untilServe(lesson, path.choices);
    assert.equal(cur.act, "serve");
    const want = ["drink", "starter", "main"]
      .filter((k) => path.picks[k])
      .map((k) => ({ key: k, item: path.picks[k] }));
    assert.deepEqual(plain(cur.show), want, "the table of " + JSON.stringify(path.picks));
    sizes.add(want.length);
    /* the meal is the middle of the scene, not its end: the server asks how it is next */
    Play.answer(state, 0);
    const next = Play.current(state);
    assert.equal(next.kind, "line");
    assert.equal(next.en, "How is everything?");
    assert.equal(next.act, "serve", "the table stays laid while the question plays");
  }
  assert.deepEqual([...sizes].sort(), [2, 3], "a starter can be passed on: two or three dishes");
});

test("serve: 4-4's tray, 4-1's coffee, and the moment comes where the brief puts it", () => {
  const u44 = LESSONS.find((l) => l.id === "u4-4");
  const tray = untilServe(u44, []);
  assert.deepEqual(plain(tray.cur.show), [
    { key: "", item: "cheeseburger" }, { key: "", item: "fries" }, { key: "", item: "iced tea" }
  ], "the tray is the meal's own three dishes");
  assert.equal(tray.prev.en, "Number fifty-two!", "the tray comes up when the number is called");
  Play.answer(tray.state, 0);
  const take = Play.current(tray.state);
  assert.equal(take.kind, "choice", "then the learner picks the tray up");
  assert.ok(take.choices.some((c) => c.text === "That's me. Thanks!"));

  const u41 = LESSONS.find((l) => l.id === "u4-1");
  const cup = untilServe(u41, []);
  assert.deepEqual(plain(cup.cur.show), [{ key: "", item: "latte" }], "the coffee the barista just handed over");
  assert.equal(cup.prev.en, "Here you go, Lin!", "after the hand-over line");
  Play.answer(cup.state, 0);
  const thanks = Play.current(cup.state);
  assert.equal(thanks.kind, "choice", "and before the learner says thanks");
  assert.ok(thanks.choices.some((c) => c.text === "Thanks!"));
});

test("serve: every dish is drawn in the four tones inside its box, and every ordered dish has one", () => {
  const dishes = Object.keys(Scenes.dishes);
  /* unit 4's dishes are all there; other units add their own small objects (a boarding pass, a receipt) */
  for (const item of [
    "apple pie", "burger", "cheeseburger", "chicken salad", "fries", "garlic bread", "ice cream",
    "iced latte", "iced tea", "latte", "lemonade", "soup of the day", "steak", "water"
  ]) assert.ok(dishes.includes(item), item + ": a dish unit 4's menus and trays can name");
  for (const item of dishes) {
    const d = Scenes.dishes[item];
    assert.ok(typeof d.zh === "string" && d.zh.length > 0, item + " has a Chinese name");
    /* the pen keeps to the w x h box the app makes the dish's spot from */
    const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
    g.buf.fill(3);
    d.draw(Scenes.pen(g), 80, 68, 2000);
    let x0 = 999, x1 = -1, y0 = 999, y1 = -1;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 160; x++) {
      if (g.buf[y * 160 + x] === 3) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    assert.ok(x1 >= x0 && y1 >= y0, item + " draws something");
    assert.ok(x0 >= 80 - Math.ceil(d.w / 2) && x1 <= 80 + Math.floor(d.w / 2), item + " stays in its width");
    assert.ok(y0 >= 68 - d.h && y1 <= 68, item + " stays in its height");
    /* drawn big enough to see: 36 px or more across, the serve moment is a close-up */
    assert.ok(d.w >= 36, item + "'s box is " + d.w + " px wide (need 36)");
    assert.ok(x1 - x0 + 1 >= 36, item + " is drawn " + (x1 - x0 + 1) + " px wide (need 36)");
    /* the label the app shows under a tap fits: one line, or the English over the Chinese */
    const one = UI.measure(item + " / " + d.zh, 1);
    if (one > 144) {
      assert.ok(UI.measure(item, 1) <= 144, item + "'s English line fits the label");
      assert.ok(UI.measure(d.zh, 1) <= 144, item + "'s Chinese line fits the label");
    }
  }
  /* every dish the 4-2 menus can order is drawn */
  for (const path of freePaths(LESSONS.find((l) => l.id === "u4-2"))) {
    for (const k of ["drink", "starter", "main", "dessert"]) {
      if (path.picks[k]) assert.ok(Scenes.dishes[path.picks[k]], "4-2 can order " + path.picks[k] + ", so it needs a drawing");
    }
  }
  /* every serve scene sets each dish down inside the picture, and the plates arrive one by one */
  for (const scene of ["cafe", "diner", "burger"]) {
    assert.ok(Scenes[scene].acts.includes("serve"), scene + " has a serve act");
    for (const item of dishes) {
      const spots = plain(Scenes[scene].spots([item], 4000));
      assert.equal(spots.length, 1, scene + " places " + item);
      const s = spots[0];
      assert.equal(s.item, item);
      assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= 160 && s.y + s.h <= 96, scene + " places " + item + " inside the picture");
      const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
      assert.doesNotThrow(() => Scenes[scene].draw(g, 4000, { act: "serve", show: [item] }), scene + " draws " + item);
      for (let i = 0; i < g.buf.length; i++) assert.ok(g.buf[i] <= 3, scene + " " + item + ": byte " + i);
    }
    const three = dishes.slice(0, 3);
    assert.equal(plain(Scenes[scene].spots(three, 0)).length, 1, scene + ": the first plate is down at once");
    assert.equal(plain(Scenes[scene].spots(three, 3000)).length, 3, scene + ": all three are down by three seconds");
    assert.equal(plain(Scenes[scene].spots([], 4000)).length, 0, scene + ": an empty table is no targets");
  }
});

test("scenes: 4-1's four cups follow both picks, are all different, and stay in the 46 x 44 box", () => {
  const variants = [
    ["hot", "togo", "latte"], ["hot", "here", "latte"],
    ["iced", "togo", "iced latte"], ["iced", "here", "iced latte"]
  ];
  const hashes = new Set(), handHashes = new Set();
  for (const [temp, where, item] of variants) {
    const picks = { "latte-temp": temp, "latte-where": where };
    const d = Scenes.dishes[item];
    const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
    g.buf.fill(3);
    d.draw(Scenes.pen(g), 80, 68, 2000, picks);
    let x0 = 999, x1 = -1, y0 = 999, y1 = -1;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 160; x++) {
      const v = g.buf[y * 160 + x];
      assert.ok(v >= 0 && v <= 3, item + " " + temp + "/" + where + ": byte " + v);
      if (v === 3) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    assert.ok(x1 >= x0 && y1 >= y0, item + " " + temp + "/" + where + " draws something");
    assert.ok(x0 >= 80 - Math.ceil(d.w / 2) && x1 <= 80 + Math.floor(d.w / 2), item + " " + temp + "/" + where + " stays in its width");
    assert.ok(y0 >= 68 - d.h && y1 <= 68, item + " " + temp + "/" + where + " stays in its height");
    hashes.add(hashRegion(g.buf, x0, y0, x1, y1));

    /* the hand-over's little cup (at 86, 62 in the cafe) follows the same two picks */
    const h = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
    Scenes.cafe.draw(h, 1000, { act: "hand", talk: null, show: null, picks });
    handHashes.add(hashRegion(h.buf, 80, 42, 104, 64));
  }
  assert.equal(hashes.size, 4, "four different cups in the close-up");
  assert.equal(handHashes.size, 4, "four different cups in the barista's hand");
});

test("scenes: 4-4 to go is a bag with the three dishes; here is the tray, on the counter and close up", () => {
  const show = ["cheeseburger", "fries", "iced tea"];
  const togo = { "meal-where": "togo" }, here = { "meal-where": "here" };
  const shot = (act, picks) => {
    const g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
    Scenes.burger.draw(g, 4000, { act, talk: null, show: act === "serve" ? show : null, picks });
    for (let i = 0; i < g.buf.length; i++) assert.ok(g.buf[i] >= 0 && g.buf[i] <= 3, act + ": byte " + i);
    return hashRegion(g.buf, 0, 0, 159, 95);
  };
  assert.notEqual(shot("serve", togo), shot("serve", here), "the bag and the tray are different pictures");
  assert.notEqual(shot("tray", togo), shot("tray", here), "the room shows the bag for to go too");
  assert.notEqual(shot("number", togo), shot("number", here), "the number screen follows the branch too");

  const spots = plain(Scenes.burger.spots(show, 4000, togo));
  assert.equal(spots.length, 3, "three tap targets in the bag");
  for (let i = 0; i < spots.length; i++) {
    const a = spots[i];
    assert.equal(a.item, show[i], "the spots keep the order");
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 160 && a.y + a.h <= 96, a.item + " is inside the picture");
    assert.ok(a.w >= 22 && a.h >= 22, a.item + "'s spot is " + a.w + " x " + a.h);
    for (let j = i + 1; j < spots.length; j++) {
      const b = spots[j];
      assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), a.item + " and " + b.item + " do not overlap");
    }
  }
});

test("serve: one to four dishes always fit the close-up, never overlapping and inside the picture", () => {
  const dishes = Object.keys(Scenes.dishes);
  let combos = 0;
  function check(show) {
    combos++;
    const spots = plain(Scenes.diner.spots(show, 4000));
    assert.equal(spots.length, show.length, JSON.stringify(show) + ": one spot a dish");
    for (let i = 0; i < spots.length; i++) {
      const a = spots[i];
      assert.equal(a.item, show[i], "the spots keep the order");
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 160 && a.y + a.h <= 96,
        JSON.stringify(show) + ": " + a.item + " at " + a.x + "," + a.y + " is inside the picture");
      assert.ok(a.w >= 40 && a.h >= 24, JSON.stringify(show) + ": " + a.item + "'s spot is " + a.w + " x " + a.h);
      for (let j = i + 1; j < spots.length; j++) {
        const b = spots[j];
        assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
          JSON.stringify(show) + ": " + a.item + " and " + b.item + " do not overlap");
      }
    }
  }
  for (const a of dishes) check([a]);
  for (const a of dishes) for (const b of dishes) if (a !== b) check([a, b]);
  for (const a of dishes) for (const b of dishes) for (const c of dishes) if (a !== b && b !== c && a !== c) check([a, b, c]);
  for (const a of dishes) for (const b of dishes) for (const c of dishes) for (const d of dishes) {
    if (new Set([a, b, c, d]).size === 4) check([a, b, c, d]);
  }
  assert.ok(combos > 9000, "every 1-4 dish arrangement was laid out: " + combos);
  /* the four-item table is two rows of two, the back row wholly above the front one */
  const four = plain(Scenes.diner.spots(["lemonade", "garlic bread", "chicken salad", "apple pie"], 4000));
  assert.ok(four[0].y + four[0].h <= four[2].y && four[1].y + four[1].h <= four[3].y, "four dishes sit in two rows");
});

/* ---------- the unit 4 quiz ---------- */

test("unit quiz: ten questions from unit 4's four lessons, every kind of the drill", () => {
  for (const seed of [1, 7, 99, 123456]) {
    const quiz = plain(UnitTest.start(CourseMap.quizCourse(COURSE, 4), seed, "zh"));
    assert.equal(quiz.total, 10, "ten questions (seed " + seed + ")");
    assert.equal(quiz.list.length, 10);
    const kinds = new Set(), lessons = new Set(), ids = new Set();
    quiz.list.forEach((q) => {
      assert.equal(q.ex.review, true, "a review's question");
      assert.ok(Drill.REVIEW_TYPES.includes(q.ex.type), "a drill kind: " + q.ex.type);
      assert.ok(q.ex.target && q.ex.target.phrase, "it names the phrase it asks");
      const lessonId = q.ex.target.phrase.split(".")[0];
      assert.equal(q.lesson.id, lessonId, "the lesson is the phrase's");
      assert.ok(q.lesson.phrases.some((p) => p.id === q.ex.target.phrase), "the phrase is that lesson's");
      assert.equal(plain(LoLearn.ex.check(q.ex, rightAnswer(q.ex))).ok, true, q.ex.type + ": the right answer is right");
      assert.equal(plain(LoLearn.ex.check(q.ex, wrongAnswer(q.ex))).ok, false, q.ex.type + ": a wrong answer is wrong");
      kinds.add(q.ex.type); lessons.add(lessonId); ids.add(q.ex.target.phrase);
    });
    assert.deepEqual([...kinds].sort(), ["english", "fill", "meaning", "order"], "one of each kind");
    assert.deepEqual([...lessons].sort(), ["u4-1", "u4-2", "u4-3", "u4-4"], "all four lessons");
    assert.equal(ids.size, 10, "ten different phrases");
  }
  /* one seed, one quiz; another seed, another one */
  const a = plain(UnitTest.start(CourseMap.quizCourse(COURSE, 4), 7, "zh")).list.map((q) => q.ex.target.phrase + ":" + q.ex.type);
  const b = plain(UnitTest.start(CourseMap.quizCourse(COURSE, 4), 7, "zh")).list.map((q) => q.ex.target.phrase + ":" + q.ex.type);
  assert.deepEqual(a, b, "the same seed builds the same quiz");
  const c = plain(UnitTest.start(CourseMap.quizCourse(COURSE, 4), 8, "zh")).list.map((q) => q.ex.target.phrase + ":" + q.ex.type);
  assert.notDeepEqual(a, c, "another seed builds another one");
  /* a missed question can be asked again: `again` rebuilds the same phrase's question */
  plain(UnitTest.start(CourseMap.quizCourse(COURSE, 4), 7, "zh")).list.forEach((q) => {
    const again = Drill.again(q.ex, q.lesson, 9, "zh");
    assert.ok(again && again.review, "a quiz question is a review question");
    assert.equal(again.target.phrase, q.ex.target.phrase);
    assert.equal(plain(LoLearn.ex.check(again, rightAnswer(again))).ok, true);
  });
});

/* ---------- the other units' scene files ride in the bundle right after scenes.js ---------- */
test("scenes: every src/scenes-u<N>.js is a script of index.html, after scenes.js and before the course data", () => {
  const html = read("registry", "apps", "english-travel", "index.html");
  const at = (f) => html.indexOf('data-src="src/' + f + '"');
  let last = at("scenes.js");
  assert.ok(last >= 0, "scenes.js is in index.html");
  for (const f of UNIT_SCENES) {
    const i = at(f);
    assert.ok(i > last, f + " is in index.html after the one before it");
    last = i;
  }
  assert.ok(at("course-data.js") > last, "the course data comes after every scene file");
});

/* ---------- the build screen: every order question fits 331 x 359 (u2-4's nine words did not) ---------- */
test("drill: every order question of every lesson, review and unit quiz fits the build screen", () => {
  for (const lesson of COURSE.lessons) {
    for (let seed = 1; seed <= 3; seed++) {
      for (const ex of plain(Drill.build(lesson, seed, "zh")).filter((e) => e.type === "order")) {
        assert.ok(ex.tiles.length <= 7 && ex.sentence.length <= 36, lesson.id + " order: " + ex.sentence);
      }
    }
    for (const p of lesson.phrases || []) {
      const ex = plain(Drill.review(lesson, p, 7, "zh", "order"));
      if (ex && ex.type === "order") assert.ok(ex.tiles.length <= 7 && ex.sentence.length <= 36, p.id + " review: " + ex.sentence);
    }
  }
});

/* ---------- every drill screen, drawn with the real letters at the smallest stage ---------- */

/* The drill views draw each exercise's words with text()/center(). A spy surface records every string they draw
   at the 331 x 359 stage (165 x 179 LCD, the real lopix12 letters) and the test checks each one lies inside the
   screen and was not clipped with "…". u3-1's build card once showed the whole line's Chinese (可以看一下您的证件
   和信用卡吗？) on one line past both edges, for tiles that built only "Can I see your ID?". */
function drawnTexts(ex) {
  const seen = [];
  const spy = Object.assign(Object.create(Object.getPrototypeOf(UI)), UI);
  spy.text = (str, x, y, t, s, o) => { seen.push({ str: String(str), x: Math.round(x), k: s || 1 }); return UI.text(str, x, y, t, s, o); };
  spy.center = (str, x, w, y, t, s, o) => spy.text(str, x + Math.floor((w - UI.measure(str, s)) / 2), y, t, s, o);
  const m = {
    ex, total: 8, done: 2, phase: "ask", fb: null, sel: -1, answer: typeof ex.answer === "number" ? ex.answer : -1,
    focus: "", keys: false, dialog: false, voice: true, placed: [], filled: []
  };
  if (ex.view === "fill") {
    m.parts = ex.parts; m.tiles = ex.tiles; m.ask = "填上缺的词";
    let gw = 0;
    (ex.gapWords || []).forEach((w) => { gw = Math.max(gw, UI.measure(String(w), 1)); });
    if (gw) m.gapW = gw + 4;
    LoLearn.views.fill(spy, m, {});
  } else if (ex.view === "build") seen.targets = LoLearn.views.build(spy, m, {});
  else LoLearn.views.pick(spy, m, {});
  return seen;
}

test("drill: every exercise's words fit the smallest screen, none cut, in both languages", () => {
  let checked = 0;
  const exercises = [];
  for (const lang of ["zh", "en"]) {
    for (const lesson of LESSONS) {
      for (const seed of [1, 2, 3]) Drill.build(lesson, seed, lang).forEach((ex) => exercises.push([lesson.id + " " + lang, ex]));
      for (const p of lesson.phrases) for (const kind of Drill.REVIEW_TYPES) {
        const ex = Drill.review(lesson, p, 5, lang, kind);
        if (ex) exercises.push([p.id + " review " + lang, ex]);
      }
    }
  }
  for (const [where, ex] of exercises) {
    const drawn = drawnTexts(ex);
    if (drawn.targets) {
      /* a two-line prompt shrinks the tiles; the view lists only a tile that lies above the Check key (u2-4's ninth
         word did not), so every tile must be a target */
      const tiles = drawn.targets.filter((t) => /^tile/.test(t.id));
      assert.equal(tiles.length, ex.tiles.length, where + " " + ex.sentence + ": every tile can be tapped");
    }
    for (const d of drawn) {
      const w = UI.measure(d.str, d.k);
      assert.ok(!/…/.test(d.str), where + " " + ex.type + ": cut text " + JSON.stringify(d.str));
      assert.ok(d.x >= 0 && d.x + w <= UI.W, where + " " + ex.type + ": " + JSON.stringify(d.str) + " runs off the " + UI.W + " px screen (x " + d.x + ", " + w + " px)");
      checked++;
    }
  }
  assert.ok(checked > 1000, "checked " + checked + " drawn lines");
});

test("drill: an order question that falls back to its phrase asks that phrase's Chinese", () => {
  const lesson = LESSONS.find((l) => l.id === "u3-1");
  const ex = Drill.build(lesson, 1, "zh").find((e) => e.type === "order");
  assert.equal(ex.sentence, "Can I see your ID?");
  assert.equal(ex.zh, "可以看一下您的证件吗？");
});
