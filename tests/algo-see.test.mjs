// 算法看得见 / Seeing Algorithms (registry/apps/algo-see): the pure parts. src/algos.js runs every algorithm on many
// random inputs, so the animation is checked to be the algorithm: each sort really sorts, each search finds, every
// "try it" answer is what the next frame does. src/lessons.js and src/words.js are checked for both languages, and
// the pseudocode for the width of the smallest screen. The screens are tests/e2e-algo-see.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON } from "./helpers.mjs";

const APP = join(ROOT, "registry/apps/algo-see");
const ctx = vm.createContext({});
for (const f of ["words", "algos", "lessons"]) vm.runInContext(readFileSync(join(APP, "src", f + ".js"), "utf8"), ctx, { filename: f + ".js" });
const { Algos, WORDS, COURSE } = vm.runInContext("({ Algos, WORDS, COURSE })", ctx);
const plain = (v) => JSON.parse(JSON.stringify(v));
function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const vals = (f) => f.a.map((it) => (it ? it.v : null));
const SORTS = ["bubble", "selection", "insertion", "merge", "quick"];

test("sorts: every run ends sorted, keeps its numbers, and never shows a number twice", () => {
  const R = rng(7);
  for (const algo of SORTS) for (let t = 0; t < 300; t++) {
    const n = 4 + (t % 6);
    const run = plain(Algos.run({ algo, n }, R)), last = run.frames.at(-1);
    assert.deepEqual(vals(last), [...run.vals].sort((a, b) => a - b), `${algo} sorts ${run.vals}`);
    for (const f of run.frames) {
      const ids = [...f.a, ...(f.b || [])].filter(Boolean).map((it) => it.id);
      assert.equal(new Set(ids).size, ids.length, `${algo}: an id shows once`);
      assert.equal(ids.length, n, `${algo}: no number is lost between frames`);
    }
    assert.ok(Object.values(last.mk).every((t) => t === "done"), `${algo}: the last frame is all sorted`);
  }
});

test("searches: linear and binary find the number, binary in at most log2(n) + 1 looks", () => {
  const R = rng(11);
  for (let t = 0; t < 300; t++) {
    const lin = plain(Algos.run({ algo: "linear" }, R)), lf = lin.frames.at(-1);
    assert.equal(lf.say[0], "lin.found");
    assert.equal(lin.vals[lf.say[1].i], lin.frames[0].say[1].x);
    const bin = plain(Algos.run({ algo: "binary" }, R)), bf = bin.frames.at(-1);
    assert.equal(bf.say[0], "bs.found");
    assert.ok(bf.c.cmp <= Math.floor(Math.log2(8)) + 1);
  }
  const miss = plain(Algos.binary([1, 3, 5, 7, 9, 11, 13, 15], 8)).at(-1);
  assert.equal(miss.say[0], "bs.none");
  assert.equal(plain(Algos.linear([4, 2, 6], 5)).at(-1).say[0], "lin.none");
});

test("try it: every question's answer is what the algorithm does next", () => {
  const R = rng(3);
  const kinds = ["findMax", "index", "binary", ...SORTS];
  for (const algo of kinds) for (let t = 0; t < 200; t++) {
    const fr = plain(Algos.run({ algo }, R)).frames;
    fr.forEach((f, i) => {
      if (!f.ask) return;
      const a = f.ask, next = fr[i + 1];
      assert.ok(next, `${algo}: a question is never on the last frame`);
      if (a.kind === "tap") {
        assert.ok(a.ans.length >= 1 && a.ans.every((k) => k >= 0 && k < f.a.length && f.a[k]), `${algo}: the answer is a box with a number`);
      } else assert.ok(a.ans === 0 || a.ans === 1);
      if (algo === "bubble") assert.equal(next.say[0], a.ans === 0 ? "bub.swap" : "bub.keep");
      if (algo === "quick") assert.equal(next.say[0] === "qs.right", a.ans === 1);
      if (algo === "findMax") assert.equal(next.say[0], a.ans === 0 ? "fm.new" : "fm.keep");
      if (algo === "merge") assert.equal(next.b.filter(Boolean).at(-1).id === f.a[a.ans[0]].id || next.b.some((it) => it && it.id === f.a[a.ans[0]].id), true);
      if (algo === "binary" && a.kind === "tap") assert.ok(next.ptr.some((p) => p.t === "mid" && p.i === a.ans[0]));
      if (algo === "selection") {
        const left = f.a.slice(a.from).map((it) => it.v), min = Math.min(...left);
        assert.ok(a.ans.every((k) => f.a[k].v === min));
      }
      if (algo === "insertion") {
        /* the key ends where the question said: find the frame where its pass ends */
        const id = f.a[f.ptr[0].i].id;
        let j = i + 1;
        while (j < fr.length && !["ins.take", "ins.done"].includes(fr[j].say[0])) j++;
        assert.equal(fr[j].a.findIndex((it) => it && it.id === id), a.ans[0]);
      }
    });
  }
});

test("big O race: the five step counts in order for every n", () => {
  for (const n of Algos.RACE) {
    const c = [0, 1, 2, 3, 4].map((k) => Algos.steps(k, n));
    for (let k = 1; k < 5; k++) assert.ok(c[k] >= c[k - 1], `n=${n}`);
  }
  assert.equal(Algos.steps(4, 8), 64);
  assert.equal(Algos.steps(1, 1024), 10);
});

test("words: every caption, question and answer the algorithms use exists in both languages", () => {
  const R = rng(5), keys = new Set(), opts = new Set();
  for (const algo of ["findMax", "index", "insertAt", "linear", "binary", ...SORTS, "race"]) for (let t = 0; t < 40; t++) {
    for (const f of plain(Algos.run({ algo }, R)).frames) {
      keys.add(f.say[0]);
      if (f.ask) { keys.add(f.ask.q); (f.ask.opts || []).forEach((o) => opts.add(o)); }
    }
  }
  for (const k of keys) {
    const e = WORDS.SAY[k];
    assert.ok(e && e[0] && e[1], `caption ${k}`);
    assert.doesNotMatch(e[0] + e[1], /\{(?!\w+\})/);
  }
  for (const o of opts) assert.ok(WORDS.OPT[o] && WORDS.OPT[o][0] && WORDS.OPT[o][1], `answer ${o}`);
  assert.deepEqual(Object.keys(WORDS.UI.zh).sort(), Object.keys(WORDS.UI.en).sort(), "zh and en have the same UI words");
});

test("lessons: every step is complete in both languages, quizzes have a right answer, pictures resolve", () => {
  const ids = new Set();
  const font = readJSON("sdk/fonts/lopix12.json").glyphs;
  const width = (s) => [...s].reduce((w, c) => w + Number((font[c] || "6:").split(":")[0]) + 1, 0) - 1;
  for (const l of COURSE.LESSONS) {
    assert.ok(!ids.has(l.id), `lesson id ${l.id} once`);
    ids.add(l.id);
    assert.ok(l.zh && l.en && COURSE.UNITS[l.unit], l.id);
    for (const s of l.steps) {
      const where = `${l.id} ${s.t}`;
      if (["card", "sum"].includes(s.t)) assert.ok(s.zh && s.en, where);
      if (s.t === "card") {
        assert.ok(s.zh.length <= 70, `${where}: a card says at most 70 characters (${s.zh.length})`);
        assert.ok(s.en.length <= 170, `${where}: English at most 170 characters (${s.en.length})`);
        if (typeof s.pic === "object") {
          const run = plain(Algos.run(s.pic));
          if (s.pic.after) assert.ok(run.frames.filter((f) => f.say[0] === s.pic.after).length > (s.pic.nth || 0), `${where}: ${s.pic.after}`);
        } else assert.ok(["recipe", "growth", "book", "hand", "split"].includes(s.pic), where);
      }
      if (s.t === "quiz") {
        assert.ok(s.ans >= 0 && s.ans < s.opts.length && s.opts.length >= 2 && s.opts.length <= 4, where);
        assert.ok(s.opts.every((o) => o[0] && o[1]) && s.why[0] && s.why[1], where);
      }
      if (s.t === "code") {
        assert.ok(s.lines.length <= 8, `${where}: at most 8 lines fit the smallest screen`);
        for (const ln of s.lines) {
          assert.match(ln, /^[\x20-\x7e]*$/, `${where}: pseudocode is ASCII (${ln})`);
          assert.ok(width(ln) <= 149, `${where}: "${ln}" fits a 165-dot screen (${width(ln)})`);
        }
      }
      if (s.t === "play" || s.t === "try") assert.doesNotThrow(() => Algos.run(s), where);
      if (s.t === "try") assert.ok(s.zh && s.en && s.ask >= 1, where);
    }
  }
});
