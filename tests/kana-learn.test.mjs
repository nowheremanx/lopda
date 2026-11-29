// Kana (registry/apps/kana-cards) lessons: the pure parts in src/course.js, src/exercises.js and src/lesson.js.
// The app and this test run the same files, with a seeded rng in place of Math.random.
// The screens (src/learn-ui.js, src/learn-views.js) are covered by tests/e2e-kana-cards.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const APP = join(ROOT, "registry/apps/kana-cards");
const ctx = vm.createContext({});
for (const f of ["srs", "course", "exercises", "lesson"]) vm.runInContext(readFileSync(join(APP, "src", f + ".js"), "utf8"), ctx, { filename: f + ".js" });
const { KanaCourse: Course, KanaEx: Ex, KanaLesson: Lesson } = vm.runInContext("({ KanaCourse, KanaEx, KanaLesson })", ctx);
const html = readFileSync(join(APP, "index.html"), "utf8");
const list = (name) => JSON.parse(html.match(new RegExp(`var ${name} = (\\[.*?\\]);`))[1]);
const HIRA = list("HIRA"), KATA = list("KATA"), ROMA = list("ROMA");

function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test("course: every kana is taught once, in table order", () => {
  const all = plain(Course.LESSONS).flatMap((l) => l.kana);
  assert.deepEqual(all, HIRA.map((_, i) => i), "71 kana, each in one lesson");
  assert.equal(Course.lessonCount(), 15);
  assert.equal(Course.unitName(3, "zh"), "浊音");
  assert.equal(Course.unitName(3, "en"), "Voiced");
});

test("course: a word is only asked once every kana in it is taught", () => {
  for (const [script, table] of [["hira", HIRA], ["kata", KATA]]) {
    for (let n = 0; n < Course.lessonCount(); n++) {
      const known = Course.taught(n);
      for (const w of Course.wordsFor(script, n, table)) {
        for (const ch of w.chars) assert.ok(ch === "ー" || known[table.indexOf(ch)], `${w.text} after lesson ${n}`);
        assert.ok(w.zh && w.en, `${w.text} has both meanings`);
      }
    }
    assert.equal(Course.wordsFor(script, 14, table).length, Course.WORDS[script].length, `every ${script} word is spellable by the end`);
  }
  assert.equal(Course.wordsFor("kata", 0, KATA).length, 0, "no loanword fits the first row: the lesson spells sounds instead");
});

test("exercises: four choices, distinct by romaji, with the answer among them", () => {
  const ctx2 = { table: HIRA, roma: ROMA, pool: [51, 56, 57, 52, 53, 58], rng: rng(3) };
  for (const type of ["pick", "reverse", "listen"]) {
    for (const target of [52, 57, 53, 58]) {   /* じ ぢ ず づ share their romaji */
      const ex = Ex.make(type, ctx2, target);
      assert.equal(ex.options.length, 4);
      const romaji = ex.options.map((o) => type === "pick" ? o.text : ROMA[HIRA.indexOf(o.text)]);
      assert.equal(new Set(romaji).size, 4, `${type} ${HIRA[target]}: ${romaji}`);
      assert.equal(Ex.check(ex, ex.answer).ok, true);
      assert.equal(Ex.check(ex, (ex.answer + 1) % 4).ok, false);
      assert.equal(Ex.check(ex, 9).ok, false, "no answer is not right");
    }
  }
});

test("exercises: a match board pairs each kana with its own romaji only", () => {
  const ex = Ex.make("match", { table: HIRA, roma: ROMA, pool: [], rng: rng(5) }, [0, 1, 2, 3]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
    assert.equal(Ex.TYPES.match.pair(ex, i, j), ex.left[i].key === ex.right[j].key);
  assert.equal(Ex.check(ex, 0).ok, true);
  assert.equal(Ex.check(ex, 1).ok, false, "one wrong pair tried makes the board a miss");
  const same = Ex.make("match", { table: HIRA, roma: ROMA, pool: [], rng: rng(5) }, [52, 57, 0]);
  assert.equal(same.left.length, 2, "じ and ぢ never both sit on one board");
});

test("exercises: a word bank holds the word's tiles and a few others, and only the word's order is right", () => {
  const ctx2 = { table: KATA, roma: ROMA, pool: Object.keys(Course.taught(14)).map(Number), rng: rng(7) };
  const ex = Ex.make("build", ctx2, { chars: ["ケ", "ー", "キ"], zh: "蛋糕", en: "cake" });
  assert.equal(ex.romaji, "ke-ki", "the long mark is typed as -");
  assert.equal(ex.tiles.length, 6);
  for (const ch of ["ケ", "ー", "キ"]) assert.ok(ex.tiles.includes(ch));
  const order = ["ケ", "ー", "キ"].map((ch) => ex.tiles.indexOf(ch));
  assert.equal(Ex.check(ex, order).ok, true);
  assert.equal(Ex.check(ex, order.slice().reverse()).ok, false);
  assert.equal(Ex.check(ex, order.slice(0, 2)).ok, false);
  const extra = ex.tiles.filter((ch) => !["ケ", "ー", "キ"].includes(ch));
  assert.ok(extra.every((ch) => !["ke", "ki"].includes(ROMA[KATA.indexOf(ch)])), "no extra tile sounds like one of the word's");
});

test("lesson: a row's lesson shows each new kana before asking it, and ends with two words", () => {
  for (let n = 0; n < Course.lessonCount(); n++) {
    for (const voice of [false, true]) {
      const q = Lesson.build(n, HIRA, ROMA, rng(n + 1), voice);
      const shown = new Set();
      for (const ex of q) {
        if (ex.type === "intro") { shown.add(ex.target); continue; }
        const asks = ex.type === "match" ? ex.targets : ex.type === "build" ? [] : [ex.target];
        for (const k of asks) if (Course.lesson(n).kana.includes(k)) assert.ok(shown.has(k), `lesson ${n}: ${HIRA[k]} asked before it was shown`);
      }
      assert.equal(q.filter((e) => e.type === "match").length, 1, `lesson ${n}: one board`);
      assert.equal(q.filter((e) => e.type === "build").length, 2, `lesson ${n}: two words`);
      assert.equal(q.some((e) => e.type === "listen"), voice, `lesson ${n}: listening only with a voice`);
      assert.ok(q.length >= 12 && q.length <= 16, `lesson ${n}: a short session (${q.length})`);
    }
  }
});

test("lesson: the same seed gives the same lesson", () => {
  assert.deepEqual(plain(Lesson.build(4, KATA, ROMA, rng(9), true)), plain(Lesson.build(4, KATA, ROMA, rng(9), true)));
});

test("lesson: a review asks each due kana once, alternating directions", () => {
  const q = Lesson.review([3, 1, 7], HIRA, ROMA, [0, 1, 2, 3, 4, 5, 6, 7], rng(2), false);
  assert.deepEqual(q.map((e) => [e.type, e.target]), [["pick", 3], ["reverse", 1], ["pick", 7]]);
  const again = Lesson.again(q[1], HIRA, ROMA, [0, 1, 2], rng(4), false);
  assert.deepEqual([again.type, again.target], ["reverse", 1], "a miss comes back as the same question, asked afresh");
});

test("progress: an older save counts rows already in boxes as lessons, and junk is dropped", () => {
  const boxes = {};
  for (let i = 0; i < 5; i++) boxes[i] = [2, "2026-01-01"];
  for (let i = 10; i < 15; i++) boxes[i] = [1, "2026-01-01"];
  boxes[5] = [1, "2026-01-01"];
  const old = Lesson.readProgress({ v: 3 }, { hira: boxes, kata: {} });
  assert.deepEqual(plain(old.les), { hira: [0, 2], kata: [] }, "あ and さ rows are done, the half か row is not");
  assert.equal(Lesson.next(old.les.hira), 1, "the path offers the first row not done");
  const junk = Lesson.readProgress({ v: 4, les: { hira: [2, 2, -1, 99, "x", 0], kata: "no" }, goal: { day: "bad", n: 3 }, log: ["2026-01-02", 7] }, {});
  assert.deepEqual(plain(junk), { les: { hira: [0, 2], kata: [] }, goal: { day: "", n: 0 }, log: ["2026-01-02"] });
});

test("progress: finishing a lesson marks it, counts the goal, logs the day and boxes its kana", () => {
  let prog = Lesson.readProgress({ v: 4, les: { hira: [], kata: [] } }, {});
  prog = Lesson.finishLesson(prog, "hira", 0, "2026-03-01");
  assert.deepEqual(plain(prog), { les: { hira: [0], kata: [] }, goal: { day: "2026-03-01", n: 1 }, log: ["2026-03-01"] });
  prog = Lesson.finishLesson(prog, "hira", 0, "2026-03-01");
  assert.deepEqual(plain(prog.les.hira), [0], "a lesson taken again is not added twice");
  assert.equal(Lesson.goalToday(prog.goal, "2026-03-01"), 2);
  assert.equal(Lesson.goalToday(prog.goal, "2026-03-02"), 0, "the goal starts over the next day");
  assert.equal(Lesson.open(prog.les.hira, 0), true, "a done lesson opens again");
  assert.equal(Lesson.open(prog.les.hira, 1), true, "the next one opens");
  assert.equal(Lesson.open(prog.les.hira, 2), false, "later ones are locked");
  const boxes = Lesson.enter({ 1: [4, "2026-03-09"] }, [0, 1], "2026-03-01");
  assert.deepEqual(plain(boxes), { 0: [1, "2026-03-02"], 1: [4, "2026-03-09"] }, "new kana start in box 1; a known one keeps its box");
  assert.deepEqual(plain(Lesson.week(["2026-02-23", "2026-02-28", "2026-03-01"], "2026-03-01")), [true, false, false, false, false, true, true]);
});
