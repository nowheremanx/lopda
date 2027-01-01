/* The algorithms themselves. Each builder runs the real algorithm on the numbers it is given and records a frame
   at every step a learner should see, so the animation is the algorithm, not a drawing of it, and a "try it" question
   is judged against what the algorithm really does next.

   A frame:  { a: [item | null], b: [item | null] | null,   the main row and (merge sort) the buffer row under it
               mk: {index: tag}, bk: {index: tag},          how each box looks: cmp key min best piv done out found
               ptr: [{i, t}],                               a pointer under the main row, labelled t (lo mid hi i j)
               rng: [lo, hi] | null, rng2: [lo, hi] | null, brackets under the row (inclusive)
               say: [key, vars],                            the caption (words.js says it in zh or en)
               c: {cmp, mv},                                comparisons and moves so far
               ask: {kind: "yn" | "tap", q, v, ans, opts} } a question about what happens between this frame and the next
   An item is {v, id}: the id follows a number from box to box, so the drawing can slide it to its new place.

   Pure functions, no PAD and no drawing: tests/algo-see.test.mjs runs them in Node. ES5, like the rest of the app. */
var Algos = (function () {
  "use strict";

  function Rec(vals) {
    this.a = vals.map(function (v, i) { return v === null ? null : { v: v, id: i }; });
    this.b = null;
    this.done = {};
    this.c = { cmp: 0, mv: 0 };
    this.frames = [];
    this.nextId = vals.length;
  }
  /* one frame: the rows as they are now, the sorted boxes marked done unless the step marks them otherwise */
  Rec.prototype.push = function (say, o) {
    var x = o || {}, mk = {}, k;
    for (k in this.done) mk[k] = "done";
    if (x.mk) for (k in x.mk) mk[k] = x.mk[k];
    var f = { a: this.a.slice(), b: this.b ? this.b.slice() : null, mk: mk, bk: x.bk || {}, ptr: x.ptr || [],
      rng: x.rng || null, rng2: x.rng2 || null, say: say, c: { cmp: this.c.cmp, mv: this.c.mv } };
    if (x.ask) f.ask = x.ask;
    if (x.kind) f.kind = x.kind;
    if (x.n !== undefined) f.n = x.n;
    this.frames.push(f);
    return f;
  };
  Rec.prototype.swap = function (i, j) { var t = this.a[i]; this.a[i] = this.a[j]; this.a[j] = t; this.c.mv++; };
  function v(rec, i) { return rec.a[i] ? rec.a[i].v : null; }
  function allDone(rec) { for (var i = 0; i < rec.a.length; i++) rec.done[i] = true; }
  function range(lo, hi, tag, into) { var o = into || {}; for (var i = lo; i <= hi; i++) o[i] = tag; return o; }

  /* ---- unit 0: the largest number, one look at a time ---- */
  function findMax(vals) {
    var r = new Rec(vals), best = 0, n = vals.length, i;
    r.push(["fm.start", { a: v(r, 0) }], { mk: { 0: "best" }, ptr: [{ i: 0, t: "max" }] });
    for (i = 1; i < n; i++) {
      var bigger = v(r, i) > v(r, best);
      r.c.cmp++;
      r.push(["fm.cmp", { a: v(r, i), b: v(r, best) }], { mk: mk2(best, "best", i, "cmp"), ptr: [{ i: best, t: "max" }],
        ask: { kind: "yn", q: "fm.q", v: { a: v(r, i), b: v(r, best) }, ans: bigger ? 0 : 1, opts: ["yes", "no"] } });
      if (bigger) { best = i; r.push(["fm.new", { a: v(r, i) }], { mk: mk2(best, "best"), ptr: [{ i: best, t: "max" }] }); }
      else r.push(["fm.keep", { b: v(r, best) }], { mk: mk2(best, "best"), ptr: [{ i: best, t: "max" }] });
    }
    r.push(["fm.done", { a: v(r, best), n: n - 1 }], { mk: mk2(best, "found"), ptr: [{ i: best, t: "max" }] });
    return r.frames;
  }
  function mk2(i, t, j, u) { var o = {}; o[i] = t; if (j !== undefined) o[j] = u; return o; }

  /* ---- unit 1: an array ---- */
  /* where is a[k]? Questions only: the box and its number light up after each answer */
  function index(vals, asks) {
    var r = new Rec(vals);
    r.push(["arr.start", { n: vals.length, last: vals.length - 1 }], { ptr: [{ i: 0, t: "0" }, { i: vals.length - 1, t: String(vals.length - 1) }] });
    asks.forEach(function (k) {
      r.push(["arr.q", { k: k }], { ask: { kind: "tap", q: "arr.q", v: { k: k }, ans: [k] } });
      r.push(["arr.at", { k: k, a: v(r, k) }], { mk: mk2(k, "found"), ptr: [{ i: k, t: String(k) }] });
    });
    return r.frames;
  }
  /* put x in at p: everything from p on moves one box to the right first (the last box is free) */
  function insertAt(vals, p, x) {
    var r = new Rec(vals.concat([null])), n = r.a.length, j, moved = 0;
    r.push(["ins0.start", { x: x, p: p }], { ptr: [{ i: p, t: String(p) }] });
    for (j = n - 1; j > p; j--) {
      r.a[j] = r.a[j - 1]; r.a[j - 1] = null; r.c.mv++; moved++;
      r.push(["ins0.shift", { a: r.a[j].v }], { mk: mk2(j, "cmp"), ptr: [{ i: p, t: String(p) }] });
    }
    r.a[p] = { v: x, id: r.nextId++ };
    r.push(["ins0.put", { x: x, p: p }], { mk: mk2(p, "found"), ptr: [{ i: p, t: String(p) }] });
    r.push(["ins0.cost", { m: moved }], { mk: mk2(p, "found") });
    return r.frames;
  }

  /* ---- unit 1: searching ---- */
  function linear(vals, x) {
    var r = new Rec(vals), seen = {}, i;
    r.push(["lin.start", { x: x }], {});
    for (i = 0; i < vals.length; i++) {
      r.c.cmp++;
      var mk = {}, k;
      for (k in seen) mk[k] = "out";
      mk[i] = "cmp";
      r.push(["lin.cmp", { a: v(r, i), x: x, i: i }], { mk: mk, ptr: [{ i: i, t: "i" }] });
      if (v(r, i) === x) {
        mk = {}; for (k in seen) mk[k] = "out"; mk[i] = "found";
        r.push(["lin.found", { x: x, i: i, n: r.c.cmp }], { mk: mk, ptr: [{ i: i, t: "i" }] });
        return r.frames;
      }
      seen[i] = true;
    }
    r.push(["lin.none", { x: x, n: r.c.cmp }], { mk: range(0, vals.length - 1, "out") });
    return r.frames;
  }
  /* binary search on sorted numbers: lo and hi close in on x; each look throws half of what is left away */
  function binary(vals, x) {
    var r = new Rec(vals), lo = 0, hi = vals.length - 1, n = vals.length;
    function outside() { var o = {}; for (var i = 0; i < n; i++) if (i < lo || i > hi) o[i] = "out"; return o; }
    r.push(["bs.start", { x: x }], { rng: [lo, hi], ptr: [{ i: lo, t: "lo" }, { i: hi, t: "hi" }] });
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      r.push(["bs.range", { lo: lo, hi: hi }], { mk: outside(), rng: [lo, hi], ptr: [{ i: lo, t: "lo" }, { i: hi, t: "hi" }],
        ask: { kind: "tap", q: "bs.q", v: { lo: lo, hi: hi }, ans: [mid] } });
      r.c.cmp++;
      var at = v(r, mid), mk = outside();
      mk[mid] = "cmp";
      var pt = [{ i: lo, t: "lo" }, { i: mid, t: "mid" }, { i: hi, t: "hi" }];
      if (at === x) {
        mk[mid] = "found";
        r.push(["bs.found", { x: x, i: mid, n: r.c.cmp }], { mk: mk, rng: [lo, hi], ptr: pt });
        return r.frames;
      }
      r.push(["bs.mid", { m: at, x: x, i: mid }], { mk: mk, rng: [lo, hi], ptr: pt,
        ask: { kind: "yn", q: "bs.q2", v: { m: at, x: x }, ans: at < x ? 1 : 0, opts: ["left", "right"] } });
      if (at < x) { lo = mid + 1; r.push(["bs.right", { m: at, x: x }], { mk: outside(), rng: lo <= hi ? [lo, hi] : null, ptr: lo <= hi ? [{ i: lo, t: "lo" }, { i: hi, t: "hi" }] : [] }); }
      else { hi = mid - 1; r.push(["bs.left", { m: at, x: x }], { mk: outside(), rng: lo <= hi ? [lo, hi] : null, ptr: lo <= hi ? [{ i: lo, t: "lo" }, { i: hi, t: "hi" }] : [] }); }
    }
    r.push(["bs.none", { x: x, n: r.c.cmp }], { mk: range(0, n - 1, "out") });
    return r.frames;
  }

  /* ---- unit 2: sorting ---- */
  function bubble(vals) {
    var r = new Rec(vals), n = vals.length, i, j;
    r.push(["bub.start", {}], {});
    for (i = 0; i < n - 1; i++) {
      var swapped = false;
      for (j = 0; j < n - 1 - i; j++) {
        var a = v(r, j), b = v(r, j + 1), big = a > b;
        r.c.cmp++;
        r.push(["bub.cmp", { a: a, b: b }], { mk: mk2(j, "cmp", j + 1, "cmp"),
          ask: { kind: "yn", q: "bub.q", v: { a: a, b: b }, ans: big ? 0 : 1, opts: ["swap", "keep"] } });
        if (big) { r.swap(j, j + 1); swapped = true; r.push(["bub.swap", { a: a, b: b }], { mk: mk2(j, "cmp", j + 1, "cmp") }); }
        else r.push(["bub.keep", { a: a, b: b }], { mk: mk2(j, "cmp", j + 1, "cmp") });
      }
      r.done[n - 1 - i] = true;
      if (!swapped) { allDone(r); r.push(["bub.early", { p: i + 1 }], {}); return r.frames; }
      r.push(["bub.pass", { p: i + 1, a: v(r, n - 1 - i) }], {});
    }
    allDone(r);
    r.push(["bub.done", { c: r.c.cmp, m: r.c.mv }], {});
    return r.frames;
  }
  function selection(vals) {
    var r = new Rec(vals), n = vals.length, i, j;
    r.push(["sel.start", {}], {});
    for (i = 0; i < n - 1; i++) {
      var min = i, low = v(r, i), want = [];
      for (j = i; j < n; j++) if (v(r, j) < low) low = v(r, j);
      for (j = i; j < n; j++) if (v(r, j) === low) want.push(j);
      r.push(["sel.pass", { p: i + 1 }], { mk: range(i, n - 1, "key"), rng: [i, n - 1],
        ask: { kind: "tap", q: "sel.q", v: {}, ans: want, from: i } });
      r.push(["sel.first", { a: v(r, i) }], { mk: mk2(i, "min"), rng: [i, n - 1], ptr: [{ i: i, t: "min" }] });
      for (j = i + 1; j < n; j++) {
        r.c.cmp++;
        var m = {}; m[min] = "min"; m[j] = "cmp";
        r.push(["sel.cmp", { a: v(r, j), b: v(r, min) }], { mk: m, rng: [i, n - 1], ptr: [{ i: min, t: "min" }, { i: j, t: "j" }] });
        if (v(r, j) < v(r, min)) { min = j; r.push(["sel.new", { a: v(r, min) }], { mk: mk2(min, "min"), rng: [i, n - 1], ptr: [{ i: min, t: "min" }] }); }
      }
      if (min !== i) { var a = v(r, min); r.swap(i, min); r.done[i] = true; r.push(["sel.swap", { a: a, i: i }], { mk: mk2(i, "found") }); }
      else { r.done[i] = true; r.push(["sel.stay", { a: v(r, i) }], { mk: mk2(i, "found") }); }
    }
    allDone(r);
    r.push(["sel.done", { c: r.c.cmp, m: r.c.mv }], {});
    return r.frames;
  }
  /* insertion sort as a hand of cards: the new card slides left past every bigger one */
  function insertion(vals) {
    var r = new Rec(vals), n = vals.length, i, j;
    r.done[0] = true;
    r.push(["ins.start", { a: v(r, 0) }], {});
    for (i = 1; i < n; i++) {
      var key = v(r, i), pos = 0;
      for (j = 0; j < i; j++) if (v(r, j) <= key) pos++;
      var mk = range(0, i - 1, "done"); mk[i] = "key";
      r.push(["ins.take", { k: key }], { mk: mk, ptr: [{ i: i, t: "key" }],
        ask: { kind: "tap", q: "ins.q", v: { k: key }, ans: [pos], upto: i } });
      j = i - 1;
      while (j >= 0) {
        r.c.cmp++;
        mk = range(0, i, "done"); mk[j + 1] = "key"; mk[j] = "cmp";
        if (v(r, j) > key) {
          r.push(["ins.cmp", { a: v(r, j), k: key }], { mk: mk, ptr: [{ i: j + 1, t: "key" }] });
          r.swap(j, j + 1);
          mk = range(0, i, "done"); mk[j] = "key";
          r.push(["ins.shift", { a: v(r, j + 1), k: key }], { mk: mk, ptr: [{ i: j, t: "key" }] });
          j--;
        } else {
          r.push(["ins.stop", { a: v(r, j), k: key }], { mk: mk, ptr: [{ i: j + 1, t: "key" }] });
          break;
        }
      }
      if (j < 0) r.push(["ins.front", { k: key }], { mk: mk2(0, "key"), ptr: [{ i: 0, t: "key" }] });
      for (j = 0; j <= i; j++) r.done[j] = true;
    }
    r.push(["ins.done", { c: r.c.cmp, m: r.c.mv }], {});
    return r.frames;
  }
  /* merge sort, top down: halves until one number is left, then two sorted halves merge through the buffer row */
  function merge(vals) {
    var r = new Rec(vals), n = vals.length;
    r.b = vals.map(function () { return null; });
    r.push(["ms.start", { n: n }], {});
    function sort(lo, hi) {           /* hi inclusive */
      if (lo >= hi) return;
      var mid = (lo + hi + 1) >> 1;
      r.push(["ms.split", { l: mid - lo, r: hi - mid + 1 }], { rng: [lo, mid - 1], rng2: [mid, hi] });
      sort(lo, mid - 1);
      sort(mid, hi);
      mergeRun(lo, mid, hi);
    }
    function mergeRun(lo, mid, hi) {
      var i = lo, j = mid, k = lo;
      r.push(["ms.merge", { l: mid - lo, r: hi - mid + 1 }], { rng: [lo, mid - 1], rng2: [mid, hi], mk: range(lo, hi, "key") });
      while (i < mid && j <= hi) {
        var a = v(r, i), b = v(r, j), left = a <= b, mk = range(lo, hi, "key");
        mk[i] = "cmp"; mk[j] = "cmp";
        r.c.cmp++;
        r.push(["ms.cmp", { a: a, b: b }], { mk: mk, rng: [lo, mid - 1], rng2: [mid, hi], ptr: [{ i: i, t: "i" }, { i: j, t: "j" }],
          ask: { kind: "tap", q: "ms.q", v: { a: a, b: b }, ans: [left ? i : j] } });
        var from = left ? i : j;
        r.b[k] = r.a[from]; r.a[from] = null; r.c.mv++;
        var bk = {}; bk[k] = "cmp";
        r.push(["ms.take", { a: r.b[k].v }], { mk: range(lo, hi, "key"), bk: bk, rng: [lo, mid - 1], rng2: [mid, hi] });
        k++;
        if (left) i++; else j++;
      }
      var rest = false;
      while (i < mid) { r.b[k++] = r.a[i]; r.a[i++] = null; r.c.mv++; rest = true; }
      while (j <= hi) { r.b[k++] = r.a[j]; r.a[j++] = null; r.c.mv++; rest = true; }
      if (rest) r.push(["ms.rest", {}], { rng: [lo, mid - 1], rng2: [mid, hi], mk: range(lo, hi, "key") });
      for (k = lo; k <= hi; k++) { r.a[k] = r.b[k]; r.b[k] = null; }
      var whole = lo === 0 && hi === n - 1;
      r.push([whole ? "ms.done" : "ms.back", { n: hi - lo + 1, c: r.c.cmp }], { mk: range(lo, hi, whole ? "done" : "found"), rng: whole ? null : [lo, hi] });
    }
    sort(0, n - 1);
    return r.frames;
  }
  /* quick sort, Lomuto's partition: the last number is the pivot; everything smaller goes to its left */
  function quick(vals) {
    var r = new Rec(vals), n = vals.length;
    r.push(["qs.start", {}], {});
    function sort(lo, hi) {
      if (lo > hi) return;
      if (lo === hi) { r.done[lo] = true; r.push(["qs.one", { a: v(r, lo) }], { mk: mk2(lo, "found") }); return; }
      var p = v(r, hi), i = lo, j;
      r.push(["qs.piv", { p: p }], { mk: mk2(hi, "piv"), rng: [lo, hi], ptr: [{ i: lo, t: "i" }], piv: hi });
      for (j = lo; j < hi; j++) {
        var a = v(r, j), small = a < p, mk = mk2(hi, "piv"), k;
        for (k = lo; k < i; k++) mk[k] = "min";
        mk[j] = "cmp";
        r.c.cmp++;
        r.push(["qs.cmp", { a: a, p: p }], { mk: mk, rng: [lo, hi], ptr: [{ i: i, t: "i" }, { i: j, t: "j" }],
          ask: { kind: "yn", q: "qs.q", v: { a: a, p: p }, ans: small ? 0 : 1, opts: ["small", "big"] } });
        if (small) {
          if (i !== j) r.swap(i, j);
          mk = mk2(hi, "piv"); for (k = lo; k <= i; k++) mk[k] = "min";
          r.push([i !== j ? "qs.left" : "qs.stay", { a: a, p: p }], { mk: mk, rng: [lo, hi], ptr: [{ i: i + 1, t: "i" }] });
          i++;
        } else {
          mk = mk2(hi, "piv"); for (k = lo; k < i; k++) mk[k] = "min";
          r.push(["qs.right", { a: a, p: p }], { mk: mk, rng: [lo, hi], ptr: [{ i: i, t: "i" }] });
        }
      }
      if (i !== hi) r.swap(i, hi);
      r.done[i] = true;
      r.push(["qs.place", { p: p, l: i - lo, r: hi - i }], { mk: mk2(i, "found"), rng: [lo, hi] });
      sort(lo, i - 1);
      sort(i + 1, hi);
    }
    sort(0, n - 1);
    allDone(r);
    r.push(["qs.done", { c: r.c.cmp, m: r.c.mv }], {});
    return r.frames;
  }

  /* ---- unit 0: big O, a race of five step counts as n grows ---- */
  var RACE = [1, 2, 4, 8, 16, 32, 64];
  function steps(kind, n) {
    var lg = Math.max(1, Math.ceil(Math.log(n) / Math.LN2));
    if (kind === 0) return 1;
    if (kind === 1) return n < 2 ? 1 : lg;
    if (kind === 2) return n;
    if (kind === 3) return n < 2 ? 1 : n * lg;
    return n * n;
  }
  function race() {
    return RACE.map(function (n) { return { kind: "race", n: n, a: [], mk: {}, bk: {}, ptr: [], say: ["race.n", { n: n }], c: { cmp: 0, mv: 0 } }; });
  }

  /* ---- the numbers a run starts from (rand is LoLearn.ex.rng or Math.random) ---- */
  function distinct(rand, n, lo, hi) {
    var pool = [], i;
    for (i = lo; i <= hi; i++) pool.push(i);
    for (i = pool.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool.slice(0, n);
  }
  function sorted(rand, n, lo, hi) { return distinct(rand, n, lo, hi).sort(function (a, b) { return a - b; }); }
  /* numbers that are neither sorted nor nearly so: a bubble sort that ends after one pass teaches nothing */
  function shuffled(rand, n, lo, hi) {
    for (var tries = 0; tries < 20; tries++) {
      var a = distinct(rand, n, lo, hi), inv = 0, i, j;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (a[i] > a[j]) inv++;
      if (inv >= n) return a;
    }
    return a;
  }

  /* units 3-7 add their builders here (src/algos2.js): name -> function (spec, rand) -> {frames, vals} */
  var EXTRA = {};

  /* one run for a lesson step: {frames, vals}. spec.algo names the builder; spec.vals pins the numbers (a card's
     picture, a test); otherwise rand picks them */
  function run(spec, rand) {
    var R = rand || Math.random, n = spec.n || 8, vals = spec.vals ? spec.vals.slice() : null, x;
    switch (spec.algo) {
      case "findMax": vals = vals || distinct(R, n, 1, 20); return { frames: findMax(vals), vals: vals };
      case "index":
        vals = vals || distinct(R, n, 1, 20);
        var ks = spec.asks || distinct(R, 3, 0, n - 1);
        return { frames: index(vals, ks), vals: vals };
      case "insertAt":
        vals = vals || distinct(R, n - 1, 1, 20);
        var p = spec.p !== undefined ? spec.p : 1 + Math.floor(R() * (vals.length - 2));
        x = spec.x !== undefined ? spec.x : 21 + Math.floor(R() * 9);
        return { frames: insertAt(vals, p, x), vals: vals };
      case "linear":
        vals = vals || distinct(R, n, 1, 20);
        x = spec.x !== undefined ? spec.x : vals[n - 3 + Math.floor(R() * 3)];
        return { frames: linear(vals, x), vals: vals };
      case "binary":
        vals = vals || sorted(R, n, 1, 30);
        x = spec.x !== undefined ? spec.x : vals[Math.floor(R() * n)];
        return { frames: binary(vals, x), vals: vals };
      case "bubble": vals = vals || shuffled(R, n, 1, 20); return { frames: bubble(vals), vals: vals };
      case "selection": vals = vals || shuffled(R, n, 1, 20); return { frames: selection(vals), vals: vals };
      case "insertion": vals = vals || shuffled(R, n, 1, 20); return { frames: insertion(vals), vals: vals };
      case "merge": vals = vals || shuffled(R, n, 1, 20); return { frames: merge(vals), vals: vals };
      case "quick": vals = vals || shuffled(R, n, 1, 20); return { frames: quick(vals), vals: vals };
      case "race": return { frames: race(), vals: [] };
    }
    if (EXTRA[spec.algo]) return EXTRA[spec.algo](spec, R);
    throw new Error("no algorithm " + spec.algo);
  }

  return { run: run, steps: steps, RACE: RACE, findMax: findMax, index: index, insertAt: insertAt, linear: linear,
    binary: binary, bubble: bubble, selection: selection, insertion: insertion, merge: merge, quick: quick,
    distinct: distinct, shuffled: shuffled, EXTRA: EXTRA };
})();
