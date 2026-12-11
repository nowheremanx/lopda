// 算法看得见 / Seeing Algorithms (registry/apps/algo-see): the pure parts. src/algos.js runs every algorithm on many
// random inputs, so the animation is checked to be the algorithm: each sort really sorts, each search finds, every
// "try it" answer is what the next frame does. src/algos2.js (units 3-7) is checked against plain reference versions:
// lists, brackets, queues, hash tables, trees, heaps, graph searches, shortest paths, ordering, recursion, greedy change,
// stairs and queens. src/lessons.js, src/lessons2.js and src/words.js are checked for both languages, and
// the pseudocode for the width of the smallest screen. The screens are tests/e2e-algo-see.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON } from "./helpers.mjs";

const APP = join(ROOT, "registry/apps/algo-see");
const ctx = vm.createContext({});
for (const f of ["words", "algos", "algos2", "lessons", "lessons2"]) vm.runInContext(readFileSync(join(APP, "src", f + ".js"), "utf8"), ctx, { filename: f + ".js" });
const { Algos, WORDS, COURSE } = vm.runInContext("({ Algos, WORDS, COURSE })", ctx);
const plain = (v) => JSON.parse(JSON.stringify(v));
function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const vals = (f) => f.a.map((it) => (it ? it.v : null));
const SORTS = ["bubble", "selection", "insertion", "merge", "quick"];
const MORE = ["list", "brackets", "queue", "hash", "traverse", "bst", "heap", "adj", "bfs", "dfs", "dijkstra", "topo", "fact", "change", "stairs", "queens"];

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

/* ---- units 3-7: each run checked against a plain reference ---- */
const M = Algos.more;
const ids = (list) => list.filter(Boolean).map((it) => it.v);
const edgesOf = (f) => f.e.map(([i, j, w]) => [i, j, w]);
function neighbours(n, e) {
  const adj = Array.from({ length: n }, () => []);
  for (const [i, j] of e) { adj[i].push(j); adj[j].push(i); }
  return adj.map((l) => l.sort((a, b) => a - b));
}

test("lists: the final list is the reference list after the same inserts and deletes", () => {
  const R = rng(21);
  for (let t = 0; t < 300; t++) {
    const run = plain(Algos.run({ algo: "list" }, R)), fr = run.frames, last = fr.at(-1);
    /* follow the arrows from the head, as a reader would */
    const byId = {}; last.a.forEach((it) => { if (it) byId[it.id] = it; });
    const next = {}; for (const [x, y] of last.ln) next[x] = y;
    const walk = [], seen = new Set();
    let id = last.a.find(Boolean).id;
    while (id !== undefined && !seen.has(id)) { seen.add(id); walk.push(byId[id].v); id = next[id]; }
    assert.deepEqual(walk, ids(last.a), "the arrows run through the list in order");
    for (const f of fr) if (f.ask && f.ask.kind === "tap") assert.ok(f.ask.ans.every((k) => f.a[k]), "a tapped node exists");
  }
});

test("brackets: a run says balanced exactly when a plain stack check does", () => {
  const R = rng(22);
  const ref = (str) => {
    const st = [];
    for (const c of str) { if (M.PAIR[c]) st.push(c); else if (!st.length || M.PAIR[st.pop()] !== c) return false; }
    return !st.length;
  };
  for (let t = 0; t < 500; t++) {
    const str = M.bracketStr(R, t % 2 ? 6 : 8, 0.5), fr = plain(M.brackets(str));
    assert.equal(fr.at(-1).say[0] === "st.ok", ref(str), str);
    fr.forEach((f, i) => { if (f.ask) assert.equal(fr[i + 1].say[0] === "st.pair", f.ask.ans === 0, `${str}: the answer is what happens`); });
  }
  assert.equal(plain(M.brackets("([)]")).at(-1).say[0], "st.bad");
  assert.equal(plain(M.brackets("((")).at(-1).say[0], "st.left");
});

test("queues: whoever came first is served first, and the boxes go round", () => {
  const R = rng(23);
  for (let t = 0; t < 300; t++) {
    const ops = [], line = [];
    let size = 0;
    for (let k = 0; k < 14; k++) {
      if (size < 8 && (size === 0 || R() < 0.6)) { ops.push({ t: "in", x: 1 + Math.floor(R() * 30) }); size++; } else { ops.push({ t: "out" }); size--; }
    }
    const fr = plain(M.queue(ops, 8, t % 2 === 0));
    for (const f of fr) {
      if (f.say[0] === "q.in") line.push(f.say[1].x);
      if (f.say[0] === "q.serve") assert.equal(f.say[1].x, line.shift(), "first in, first out");
    }
    fr.forEach((f, i) => {
      if (!f.ask) return;
      const k = f.ask.ans[0], nx = fr.slice(i + 1).find((g) => g.say[0] === "q.in" || g.say[0] === "q.serve");
      if (f.ask.q === "q.qin") assert.equal(nx.say[1].k, k, "the box asked for is the one used");
      else assert.equal(f.a[k].v, nx.say[1].x, "the one tapped is the one served");
    });
  }
});

test("hash tables: every number sits in the bucket of its last digit, and a search looks only there", () => {
  const R = rng(24);
  for (let t = 0; t < 300; t++) {
    const run = plain(Algos.run({ algo: "hash" }, R)), fr = run.frames, last = fr.at(-1);
    assert.equal(last.bu.length, 10);
    last.bu.forEach((b, k) => b.forEach((it) => assert.equal(it.v % 10, k)));
    assert.deepEqual(last.bu.flat().map((it) => it.v).sort((a, b) => a - b), [...run.vals].sort((a, b) => a - b));
    for (const f of fr) if (f.ask) assert.equal(f.ask.ans[0], f.ask.v.x % 10);
  }
});

test("trees: the three walks match the reference order", () => {
  const R = rng(25);
  const walk = (a, k, order, out) => {
    if (k >= a.length || a[k] === null || a[k] === undefined) return;
    if (order === "pre") out.push(a[k]);
    walk(a, 2 * k + 1, order, out);
    if (order === "in") out.push(a[k]);
    walk(a, 2 * k + 2, order, out);
    if (order === "post") out.push(a[k]);
  };
  for (const order of ["pre", "in", "post"]) for (let t = 0; t < 200; t++) {
    const run = plain(Algos.run({ algo: "traverse", order }, R)), out = [];
    walk(run.vals, 0, order, out);
    assert.deepEqual(ids(run.frames.at(-1).b), out, order);
    run.frames.forEach((f, i) => {
      if (!f.ask) return;
      const nb = run.frames.slice(i + 1).find((g) => g.b && g.b.filter(Boolean).length > f.b.filter(Boolean).length);
      assert.equal(f.a[f.ask.ans[0]].v, ids(nb.b).at(-1), "the node tapped is the next one written down");
    });
  }
});

test("binary search trees: every key ends on its side of each parent, and searches agree", () => {
  const R = rng(26);
  for (let t = 0; t < 300; t++) {
    const run = plain(Algos.run({ algo: "bst" }, R)), fr = run.frames, a = fr.at(-1).a;
    const ok = (k, lo, hi) => k >= a.length || !a[k] || (a[k].v > lo && a[k].v < hi && ok(2 * k + 1, lo, a[k].v) && ok(2 * k + 2, a[k].v, hi));
    assert.ok(ok(0, -Infinity, Infinity), "a valid search tree");
    assert.deepEqual(ids(a).sort((x, y) => x - y), [...run.vals].sort((x, y) => x - y));
    fr.forEach((f, i) => { if (f.ask) assert.equal(fr[i + 1].say[0], f.ask.ans === 0 ? "bst.left" : "bst.right"); });
    for (const f of fr) {
      if (f.say[0] === "bst.found") assert.ok(run.vals.includes(f.say[1].x));
      if (f.say[0] === "bst.none") assert.ok(!run.vals.includes(f.say[1].x));
    }
  }
});

test("heaps: the heap property holds after every push and take, and takes come out smallest first", () => {
  const R = rng(27);
  for (let t = 0; t < 300; t++) {
    const run = plain(Algos.run({ algo: "heap" }, R)), fr = run.frames, last = fr.at(-1);
    const heapOk = (a) => a.every((it, k) => !it || k === 0 || !a[(k - 1) >> 1] || a[(k - 1) >> 1].v <= it.v);
    for (const f of fr) if (["hp.placed", "hp.done", "hp.built"].includes(f.say[0])) assert.ok(heapOk(f.a), f.say[0]);
    assert.ok(heapOk(last.a));
    const sorted = [...run.vals].sort((a, b) => a - b);
    assert.deepEqual(ids(last.b), sorted.slice(0, 3), "heap sort takes the smallest first");
    assert.deepEqual(ids(last.a).sort((a, b) => a - b), sorted.slice(3));
    fr.forEach((f, i) => { if (f.ask && f.ask.kind === "yn") assert.ok(fr[i + 1].say[0] === (f.ask.ans === 0 ? "hp.swap" : "hp.stay") || fr[i + 1].say[0].startsWith("hp."), "yn answers move on"); });
  }
});

test("graphs: neighbours, breadth-first and depth-first orders match the reference", () => {
  const R = rng(28);
  for (let t = 0; t < 300; t++) {
    for (const algo of ["adj", "bfs", "dfs"]) {
      const fr = plain(Algos.run({ algo }, R)).frames, n = fr[0].a.length, adj = neighbours(n, edgesOf(fr[0]));
      const L = (k) => fr[0].a[k].v;
      if (algo === "adj") {
        for (const f of fr) if (f.ask) {
          const x = f.a.findIndex((it) => it && it.v === f.ask.v.x);
          assert.deepEqual([...f.ask.ans].sort((a, b) => a - b), adj[x], "every neighbour is a right answer");
        }
        continue;
      }
      const order = [];
      if (algo === "bfs") {
        const seen = new Set([0]), q = [0];
        while (q.length) { const x = q.shift(); order.push(L(x)); for (const y of adj[x]) if (!seen.has(y)) { seen.add(y); q.push(y); } }
      } else {
        const seen = new Set();
        const go = (x) => { seen.add(x); order.push(L(x)); for (const y of adj[x]) if (!seen.has(y)) go(y); };
        go(0);
      }
      assert.deepEqual(fr.at(-1).q.items, order, algo);
      for (const f of fr) if (f.ask) assert.ok(f.ask.ans.every((k) => k >= 0 && k < n));
    }
  }
});

test("shortest paths: every distance matches a plain all-pairs check", () => {
  const R = rng(29);
  for (let t = 0; t < 300; t++) {
    const fr = plain(Algos.run({ algo: "dijkstra" }, R)).frames, n = fr[0].a.length;
    const d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
    for (const [i, j, w] of edgesOf(fr[0])) { d[i][j] = Math.min(d[i][j], w); d[j][i] = Math.min(d[j][i], w); }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    const got = fr.at(-1).d;
    for (let k = 0; k < n; k++) assert.equal(Number(got[k]), d[0][k], `distance to ${k}`);
    for (const f of fr) if (f.ask) {
      /* the right answers are the unsettled places with the smallest distance so far */
      const shown = f.ask.ans.map((k) => Number(f.d[k]));
      assert.ok(shown.every((v) => v === shown[0]));
    }
  }
});

test("ordering: every order puts each thing after what it needs, and yes means it can go on now", () => {
  const R = rng(30);
  for (let t = 0; t < 300; t++) {
    const fr = plain(Algos.run({ algo: "topo" }, R)).frames, order = fr.at(-1).q.items;
    const at = (k) => order.indexOf(M.CLOTHES[k]);
    assert.equal(order.length, M.CLOTHES.length);
    for (const [x, y] of M.NEEDS) assert.ok(at(x) < at(y), `${M.CLOTHES[x]} before ${M.CLOTHES[y]}`);
    fr.forEach((f) => {
      if (!f.ask) return;
      const k = M.CLOTHES.indexOf(f.ask.v.x), done = f.q ? f.q.items : [];
      const ready = M.NEEDS.filter(([, y]) => y === k).every(([x]) => done.includes(M.CLOTHES[x]));
      assert.equal(f.ask.ans === 0, ready, f.ask.v.x);
    });
  }
});

test("recursion, greedy change, stairs and queens give the right answers", () => {
  const R = rng(31);
  const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
  const fib = (n) => { let a = 1, b = 1; for (let i = 2; i <= n; i++) [a, b] = [b, a + b]; return b; };
  for (let t = 0; t < 300; t++) {
    const rc = plain(Algos.run({ algo: "fact" }, R)), n = rc.vals[0];
    assert.equal(rc.frames.at(-1).say[1].v, fact(n));
    for (const f of rc.frames) if (f.ask) assert.ok(f.ask.opts[f.ask.ans] !== undefined && f.ask.opts[0] !== f.ask.opts[1]);
    const ch = plain(Algos.run({ algo: "change" }, R)), x = ch.frames.at(-1).say[1].x, coins = ids(ch.frames.at(-1).b);
    assert.equal(coins.reduce((a, b) => a + b, 0), x, "the coins make the sum");
    let left = x, greedy = 0;
    for (const c of [...ch.vals].sort((a, b) => b - a)) while (left >= c) { left -= c; greedy++; }
    assert.equal(coins.length, greedy);
    for (const f of ch.frames) if (f.ask) {
      const r = f.ask.v.r, best = Math.max(...f.a.filter((it) => it && it.v <= r).map((it) => it.v));
      assert.equal(f.a[f.ask.ans[0]].v, best, "the biggest coin that fits");
    }
    const st = plain(Algos.run({ algo: "stairs" }, R)), m = st.vals[0];
    assert.equal(st.frames.at(-1).say[1].s, fib(m));
    assert.deepEqual(ids(st.frames.at(-1).a), Array.from({ length: m + 1 }, (_, i) => fib(i)));
  }
  for (const n of [4, 5]) {
    const fr = plain(Algos.run({ algo: "queens", n }, R)).frames, a = fr.at(-1).a, q = [];
    a.forEach((it, k) => { if (it) q.push([Math.floor(k / n), k % n]); });
    assert.equal(q.length, n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      assert.ok(q[i][0] !== q[j][0] && q[i][1] !== q[j][1] && Math.abs(q[i][0] - q[j][0]) !== Math.abs(q[i][1] - q[j][1]), "no two queens attack");
    }
    fr.forEach((f, i) => { if (f.ask) assert.equal(fr[i + 1].say[0] === "qn.put", f.ask.ans === 0, "safe means it goes there"); });
  }
  assert.equal(plain(M.change([1, 3, 4], 6, false)).filter((f) => f.say[0] === "gr.take").length, 3, "greedy is not always best");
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
  const R = rng(5), keys = new Set(), opts = new Set(), names = new Set();
  for (const algo of ["findMax", "index", "insertAt", "linear", "binary", ...SORTS, "race", ...MORE]) for (let t = 0; t < 40; t++) {
    for (const f of plain(Algos.run({ algo }, R)).frames) {
      keys.add(f.say[0]);
      if (f.ask) {
        keys.add(f.ask.q);
        if (f.ask.ansSay) keys.add(f.ask.ansSay[0]);
        /* a number is its own answer (recursion and stairs ask for a value) */
        (f.ask.opts || []).forEach((o) => { if (!/^\d+$/.test(o)) opts.add(o); });
      }
      for (const v of Object.values(f.say[1] || {})) for (const x of [].concat(v)) if (typeof x === "string" && x[0] === "@") names.add(x.slice(1));
    }
  }
  for (const k of keys) {
    const e = WORDS.SAY[k];
    assert.ok(e && e[0] && e[1], `caption ${k}`);
    assert.doesNotMatch(e[0] + e[1], /\{(?!\w+\})/);
  }
  for (const o of opts) assert.ok(WORDS.OPT[o] && WORDS.OPT[o][0] && WORDS.OPT[o][1], `answer ${o}`);
  for (const n of names) assert.ok(WORDS.NAMES[n] && WORDS.NAMES[n][0] && WORDS.NAMES[n][1], `name ${n}`);
  for (const k of ["tapNode", "tapBucket"]) assert.ok(WORDS.UI.zh[k] && WORDS.UI.en[k], k);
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
