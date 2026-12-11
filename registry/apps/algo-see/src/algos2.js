/* Units 3-7: the data structures and the ways of thinking. Each builder runs the real thing and records a frame at
   every step a learner should see, exactly like src/algos.js (read the comment at its top first), and registers in
   Algos.EXTRA so Algos.run finds it.

   The frames here carry a few more fields, each read only by the drawing mode that needs it (src/viz2.js):
     tg: {id: tag}               how an item looks, by item id (the new modes place items by id, not by index)
     ln: [[fromId, toId]]        a linked list's arrows                                   (list)
     nw: {it, at}                a node not in the list yet, drawn under the gap at `at`   (list)
     bu: [[item]]                the hash table's buckets, each a chain                    (hash)
     hand: item                  the number being placed, held at the panel's corner       (tree, hash)
     e: [[i, j, w, tag]]         a graph's edges by node index, weight w or 0               (graph)
     d: {i: text}                a short label by a node: a distance, a count               (graph)
     q: {t, items}               the strip under a graph: the queue, the stack, the order   (graph)
     ret: {id: text}             what a call returned so far                                (calls)
     idx: true                   index numbers over a row of boxes                          (boxes: the DP table)
     ring: true                  the arrow from the last box back to the first              (boxes: the queue)
     tapAll: true                empty boxes can be tapped too                              (boxes: the queue)
     cap: n                      how many calls the stack is drawn for                      (calls)
     board: n                    the side of the chess board, a holding its n x n squares   (board)
   An item may carry src: the id it was copied from, so the drawing starts it where that one was.
   A tap question may carry ansSay: [key, vars], the words for its answer when the learner gets it wrong, and hint, the
   UI word under the picture (default "tap a box").

   Pure functions, no PAD and no drawing; tests/algo-see.test.mjs runs them in Node. ES5. */
(function () {
  "use strict";
  var X = Algos.EXTRA;

  function Run() { this.frames = []; this.c = { cmp: 0, mv: 0 }; this.nid = 0; }
  Run.prototype.item = function (v, src) { var it = { v: v, id: this.nid++ }; if (src !== undefined) it.src = src; return it; };
  /* one frame; f holds the mode's own fields, already copied */
  Run.prototype.push = function (say, f) {
    f.say = say;
    f.c = { cmp: this.c.cmp, mv: this.c.mv };
    if (!f.a) f.a = [];
    if (f.b === undefined) f.b = null;
    if (!f.mk) f.mk = {};
    if (!f.bk) f.bk = {};
    if (!f.ptr) f.ptr = [];
    if (f.rng === undefined) f.rng = null;
    if (f.rng2 === undefined) f.rng2 = null;
    if (!f.ask) delete f.ask;
    this.frames.push(f);
    return f;
  };
  /* a question about what the next frame does, put on the frame already recorded */
  Run.prototype.ask = function (a) { this.frames[this.frames.length - 1].ask = a; };
  function pick(R, list) { return list[Math.floor(R() * list.length)]; }
  function shuffle(R, list) {
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }
  function copyMap(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  /* two numbers as a two-key question: the right one and a near miss, in a random order */
  function twoNums(R, right, wrong) {
    var first = R() < 0.5;
    return { opts: first ? [String(right), String(wrong)] : [String(wrong), String(right)], ans: first ? 0 : 1 };
  }

  /* ================= unit 3: lists, stacks, queues ================= */

  /* a linked list drawn in its own order; an insert drops the new node under the gap and changes two arrows, a delete
     changes one. Then the drawing lines the nodes up again (in memory nothing moved: only arrows changed) */
  function list(vals, ops) {
    var R = new Run(), a = vals.map(function (v) { return R.item(v); }), nw = null;
    function links(extra, drop) {
      var l = [], i;
      for (i = 0; i + 1 < a.length; i++) if (!(drop && a[i].id === drop[0] && a[i + 1].id === drop[1])) l.push([a[i].id, a[i + 1].id]);
      return extra ? l.concat(extra) : l;
    }
    function P(say, o) {
      o = o || {};
      return R.push(say, { a: a.slice(), nw: nw ? { it: nw.it, at: nw.at } : null, ln: o.ln || links(), tg: o.tg || {}, ask: o.ask });
    }
    function walk(k) {
      for (var i = 0; i <= k; i++) {
        R.c.cmp++;
        var tg = {}; tg[a[i].id] = "cmp";
        P([i === 0 ? "ll.head" : "ll.walk", { a: a[i].v, i: i }], { tg: tg });
      }
    }
    P(["ll.start", { n: a.length }]);
    ops.forEach(function (op) {
      var k = op.k, tg;
      if (op.t === "ins") {
        walk(k);
        var it = R.item(op.x);
        nw = { it: it, at: k + 0.5 };
        tg = {}; tg[a[k].id] = "cmp"; tg[it.id] = "key";
        P(["ll.new", { x: op.x, a: a[k].v }], { tg: tg,
          ask: { kind: "tap", q: "ll.qins", v: { x: op.x, a: a[k].v }, ans: [k + 1], ansSay: ["ll.ans", { a: a[k + 1].v }], hint: "tapNode" } });
        R.c.mv++;
        P(["ll.link1", { x: op.x, b: a[k + 1].v }], { tg: tg, ln: links([[it.id, a[k + 1].id]]) });
        R.c.mv++;
        P(["ll.link2", { x: op.x, a: a[k].v }], { tg: tg, ln: links([[a[k].id, it.id], [it.id, a[k + 1].id]], [a[k].id, a[k + 1].id]) });
        a.splice(k + 1, 0, it);
        nw = null;
        tg = {}; tg[it.id] = "found";
        P(["ll.tidy", { x: op.x }], { tg: tg });
      } else {
        walk(k - 1);
        var gone = a[k];
        tg = {}; tg[a[k - 1].id] = "cmp"; tg[gone.id] = "out";
        P(["ll.del", { x: gone.v, a: a[k - 1].v }], { tg: tg,
          ask: { kind: "tap", q: "ll.qdel", v: { x: gone.v }, ans: [k - 1], ansSay: ["ll.ans", { a: a[k - 1].v }], hint: "tapNode" } });
        R.c.mv++;
        P(["ll.skip", { x: gone.v, a: a[k - 1].v, b: a[k + 1].v }], { tg: tg, ln: links([[a[k - 1].id, a[k + 1].id]], [a[k - 1].id, gone.id]) });
        a.splice(k, 1);
        P(["ll.gone", { x: gone.v }]);
      }
    });
    P(["ll.done", { n: a.length, m: R.c.mv }]);
    return R.frames;
  }
  function listOps(R, len, count, pool) {
    var ops = [], n = len;
    for (var t = 0; t < count; t++) {
      var ins = n <= 4 ? true : n >= 7 ? false : R() < 0.55;
      if (ins) { ops.push({ t: "ins", k: Math.floor(R() * (n - 1)), x: pool.pop() }); n++; }
      else { ops.push({ t: "del", k: 1 + Math.floor(R() * (n - 2)) }); n--; }
    }
    return ops;
  }
  X.list = function (sp, R) {
    var pool = Algos.distinct(R, 12, 1, 30), vals = sp.vals || pool.splice(0, sp.n || 5);
    if (sp.vals) pool = pool.filter(function (v) { return vals.indexOf(v) < 0; });
    var ops = sp.ops || listOps(R, vals.length, sp.count || 3, pool);
    return { frames: list(vals, ops), vals: vals };
  };

  /* matching brackets with a stack: an opener is pushed; a closer must match the top, and both go */
  var PAIR = { "(": ")", "[": "]", "{": "}" };
  function brackets(str) {
    var R = new Run(), a = str.split("").map(function (ch) { return R.item(ch); }), b = [];
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), b: b.slice(), tg: o.tg || {}, ask: o.ask }); }
    function tag(list, t) { var o = {}; list.forEach(function (it) { if (it) o[it.id] = t; }); return o; }
    P(["st.start", { n: str.length }]);
    for (var i = 0; i < a.length; i++) {
      var it = a[i], ch = it.v, top = b[b.length - 1];
      if (PAIR[ch]) {
        P(["st.open", { c: ch }], { tg: tag([it], "cmp") });
        b.push(it); a[i] = null; R.c.mv++;
        P(["st.push", { c: ch }], { tg: tag([it], "key") });
        continue;
      }
      var ok = !!top && PAIR[top.v] === ch, t2 = tag([it], "cmp");
      if (top) t2[top.id] = "cmp";
      P([top ? "st.close" : "st.closeE", { c: ch, t: top ? top.v : "" }], { tg: t2,
        ask: { kind: "yn", q: top ? "st.q" : "st.qE", v: { c: ch, t: top ? top.v : "" }, ans: ok ? 0 : 1, opts: ["match", "nomatch"] } });
      R.c.cmp++;
      if (!ok) {
        var bad = tag([it], "out");
        if (top) bad[top.id] = "out";
        P([top ? "st.bad" : "st.badE", { c: ch, t: top ? top.v : "" }], { tg: bad });
        return R.frames;
      }
      b.push(it); a[i] = null;
      P(["st.pair", { c: ch, t: top.v }], { tg: tag([top, it], "found") });
      b.pop(); b.pop(); R.c.mv++;
      P(["st.pop", { c: ch, t: top.v }]);
    }
    if (b.length) P(["st.left", { n: b.length }], { tg: tag(b, "out") });
    else P(["st.ok", { n: str.length }]);
    return R.frames;
  }
  /* a random string of 6 or 8 brackets, at most 3 deep; with chance `bad` one closer (not the first) is the wrong kind */
  function bracketStr(R, len, bad) {
    var open = len / 2, out = [], st = [], kinds = ["(", "[", "{"];
    while (out.length < len) {
      var canOpen = open > 0 && st.length < 3;
      if (canOpen && (st.length === 0 || R() < 0.55)) { var o = pick(R, kinds); st.push(o); out.push(o); open--; }
      else out.push(PAIR[st.pop()]);
    }
    if (R() < bad) {
      var closers = [];
      out.forEach(function (ch, i) { if (!PAIR[ch]) closers.push(i); });
      /* never the first closer, so a try always has a question or two before the bad one */
      var at = pick(R, closers.slice(1)), wrong = [")", "]", "}"].filter(function (c) { return c !== out[at]; });
      out[at] = pick(R, wrong);
    }
    return out.join("");
  }
  X.brackets = function (sp, R) {
    var str = sp.str || bracketStr(R, sp.n || (R() < 0.5 ? 6 : 8), sp.bad === undefined ? 0.4 : sp.bad);
    return { frames: brackets(str), vals: str.split("") };
  };

  /* a queue in a ring of boxes: people join at "in" and leave at "out"; nobody moves, the two marks do, and both wrap
     round to box 0. hide drops the two marks (the try step: the learner keeps track) */
  function queue(ops, cap, hide) {
    var R = new Run(), a = [], front = 0, back = 0, size = 0, i;
    for (i = 0; i < cap; i++) a.push(null);
    function marks() {
      if (hide && size) return [];
      return size ? [{ i: front, t: "out" }, { i: back, t: "in" }] : [{ i: back, t: "in" }];
    }
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), mk: o.mk || {}, ptr: marks(), ring: true, tapAll: true, ask: o.ask }); }
    P(["q.start", { n: cap }]);
    ops.forEach(function (op) {
      var mk = {};
      if (op.t === "in") {
        P(["q.come", { x: op.x }], { ask: { kind: "tap", q: "q.qin", v: { x: op.x }, ans: [back], ansSay: ["q.box", { k: back }] } });
        a[back] = R.item(op.x); mk[back] = "key";
        back = (back + 1) % cap; size++; R.c.mv++;
        P(["q.in", { x: op.x, k: (back + cap - 1) % cap }], { mk: mk });
      } else {
        var who = a[front];
        P(["q.who", {}], { ask: { kind: "tap", q: "q.qout", v: {}, ans: [front], ansSay: ["q.box", { k: front }] } });
        mk[front] = "found";
        P(["q.serve", { x: who.v }], { mk: mk });
        a[front] = null; front = (front + 1) % cap; size--; R.c.cmp++;
        P(["q.left", { x: who.v }]);
      }
    });
    P(["q.done", { n: size }]);
    return R.frames;
  }
  /* joins and leaves: never more than 5 waiting, and enough joins that "in" wraps past the end */
  function queueOps(R, cap) {
    var ops = [], size = 0, ins = 0, outs = 0, pool = Algos.distinct(R, 20, 1, 30);
    while (ins < cap + 2 || outs < 5) {
      var join = size === 0 ? true : size >= 5 ? false : ins >= cap + 2 ? false : R() < 0.55;
      if (join) { ops.push({ t: "in", x: pool.pop() }); size++; ins++; }
      else { ops.push({ t: "out" }); size--; outs++; }
    }
    return ops;
  }
  X.queue = function (sp, R) {
    var cap = sp.n || 8, ops = sp.ops || queueOps(R, cap);
    return { frames: queue(ops, cap, !!sp.hide), vals: [] };
  };

  /* ================= unit 4: a hash table ================= */
  /* ten buckets by the last digit; a bucket that already holds numbers chains the new one under them */
  function hash(keys, finds) {
    var R = new Run(), a = keys.map(function (v) { return R.item(v); }), bu = [], hand = null, i;
    for (i = 0; i < 10; i++) bu.push([]);
    function P(say, o) {
      o = o || {};
      return R.push(say, { a: a.slice(), bu: bu.map(function (c) { return c.slice(); }), hand: hand, tg: o.tg || {}, hb: o.hb === undefined ? -1 : o.hb, ask: o.ask });
    }
    P(["h.start", { n: keys.length }]);
    for (i = 0; i < a.length; i++) {
      var it = a[i], x = it.v, k = x % 10, tg = {};
      tg[it.id] = "cmp";
      P(["h.take", { x: x }], { tg: tg, ask: { kind: "tap", q: "h.q", v: { x: x }, ans: [k], ansSay: ["h.ans", { b: k }], hint: "tapBucket" } });
      bu[k].push(it); a[i] = null; R.c.mv++;
      tg = {}; tg[it.id] = "key";
      P([bu[k].length > 1 ? "h.chain" : "h.put", { x: x, b: k, n: bu[k].length }], { tg: tg, hb: k });
    }
    finds.forEach(function (y) {
      var k = y % 10, tg = {};
      hand = R.item(y);
      tg[hand.id] = "key";
      P(["h.find", { x: y }], { tg: tg, ask: { kind: "tap", q: "h.q", v: { x: y }, ans: [k], ansSay: ["h.ans", { b: k }], hint: "tapBucket" } });
      var chain = bu[k], looks = 0;
      if (!chain.length) { R.c.cmp++; P(["h.empty", { x: y, b: k }], { tg: tg, hb: k }); hand = null; return; }
      for (var j = 0; j < chain.length; j++) {
        R.c.cmp++; looks++;
        var t2 = copyMap(tg); t2[chain[j].id] = "cmp";
        if (chain[j].v === y) {
          t2[chain[j].id] = "found";
          P(["h.found", { x: y, b: k, n: looks }], { tg: t2, hb: k });
          hand = null;
          return;
        }
        P(["h.cmp", { x: y, a: chain[j].v }], { tg: t2, hb: k });
      }
      P(["h.none", { x: y, b: k, n: looks }], { tg: tg, hb: k });
      hand = null;
    });
    P(["h.done", { n: keys.length }]);
    return R.frames;
  }
  /* 7 two-digit numbers with two collisions at least and no chain longer than 3 */
  function hashKeys(R, n) {
    for (var t = 0; t < 200; t++) {
      var ks = Algos.distinct(R, n, 10, 99), cnt = {}, coll = 0, max = 0;
      ks.forEach(function (x) { var k = x % 10; cnt[k] = (cnt[k] || 0) + 1; if (cnt[k] > 1) coll++; max = Math.max(max, cnt[k]); });
      if (coll >= 2 && max <= 3) return ks;
    }
    return [12, 47, 32, 85, 27, 60, 35];
  }
  /* look for one number that is there (at the end of a chain when there is one) and one that is not */
  function hashFinds(R, ks) {
    var cnt = {}, last = {};
    ks.forEach(function (x) { cnt[x % 10] = (cnt[x % 10] || 0) + 1; last[x % 10] = x; });
    var deep = Object.keys(cnt).filter(function (k) { return cnt[k] > 1; });
    var hit = deep.length ? last[pick(R, deep)] : pick(R, ks);
    var miss = null;
    for (var t = 0; t < 100 && miss === null; t++) {
      var y = 10 + Math.floor(R() * 90);
      if (ks.indexOf(y) < 0 && cnt[y % 10]) miss = y;
    }
    return miss === null ? [hit] : [hit, miss];
  }
  X.hash = function (sp, R) {
    var ks = sp.vals || hashKeys(R, sp.n || 7);
    return { frames: hash(ks, sp.finds || hashFinds(R, ks)), vals: ks };
  };

  /* ================= unit 5: trees ================= */
  /* a tree lives in slots like a heap: the children of slot k are 2k+1 and 2k+2 (that is only where it is drawn) */
  function slotsOf(vals) { return vals.map(function (v) { return v; }); }

  /* pre-, in- or post-order: each visit copies the node's number into the row under the tree */
  function traverse(vals, order) {
    var R = new Run(), a = [], b = [], seq = [], i;
    for (i = 0; i < vals.length; i++) a.push(vals[i] === null || vals[i] === undefined ? null : R.item(vals[i]));
    (function walk(k) {
      if (k >= a.length || !a[k]) return;
      if (order === "pre") seq.push(k);
      walk(2 * k + 1);
      if (order === "in") seq.push(k);
      walk(2 * k + 2);
      if (order === "post") seq.push(k);
    })(0);
    for (i = 0; i < seq.length; i++) b.push(null);
    var done = {};
    function P(say, o) {
      o = o || {};
      var tg = {};
      for (var id in done) tg[id] = "done";
      if (o.tg) for (id in o.tg) tg[id] = o.tg[id];
      return R.push(say, { a: a.slice(), b: b.slice(), tg: tg, ask: o.ask });
    }
    P(["tr.start", { o: "@" + order }]);
    seq.forEach(function (k, n) {
      R.ask({ kind: "tap", q: "tr.q", v: {}, ans: [k], ansSay: ["tr.ans", { a: a[k].v }], hint: "tapNode" });
      b[n] = R.item(a[k].v, a[k].id);
      R.c.mv++;
      var tg = {}; tg[a[k].id] = "found";
      P([n === 0 ? "tr.first" : "tr.visit", { a: a[k].v, n: n + 1 }], { tg: tg });
      done[a[k].id] = true;
    });
    P(["tr.done", { o: "@" + order, n: seq.length }]);
    return R.frames;
  }
  /* a random shape of 5 to 7 nodes in three levels; every node's parent is there */
  function treeShape(R, n) {
    for (var t = 0; t < 100; t++) {
      var slots = [0], free = [1, 2];
      while (slots.length < n && free.length) {
        var k = free.splice(Math.floor(R() * free.length), 1)[0];
        slots.push(k);
        if (2 * k + 1 < 7) free.push(2 * k + 1, 2 * k + 2);
      }
      if (slots.length === n) {
        var vals = [null, null, null, null, null, null, null], nums = Algos.distinct(R, n, 1, 20);
        slots.forEach(function (k, i) { vals[k] = nums[i]; });
        while (vals.length && vals[vals.length - 1] === null) vals.pop();
        return vals;
      }
    }
    return [8, 3, 12, 1, 6, null, 15];
  }
  X.traverse = function (sp, R) {
    var vals = sp.vals || treeShape(R, sp.n || 5 + Math.floor(R() * 3));
    return { frames: traverse(slotsOf(vals), sp.order || "pre"), vals: vals };
  };

  /* a binary search tree: each number goes left of a bigger node, right of a smaller one, until it finds a free place */
  function bst(keys, finds) {
    var R = new Run(), a = [], hand = null, i;
    for (i = 0; i < 15; i++) a.push(null);
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), hand: hand, tg: o.tg || {}, ask: o.ask }); }
    function walk(x, put) {
      var k = 0, looks = 0;
      while (a[k]) {
        var v = a[k].v, tg = {};
        tg[a[k].id] = "cmp"; tg[hand.id] = "key";
        if (!put && v === x) { tg[a[k].id] = "found"; R.c.cmp++; looks++; P(["bst.found", { x: x, n: looks }], { tg: tg }); hand = null; return; }
        R.c.cmp++; looks++;
        P(["bst.cmp", { x: x, a: v }], { tg: tg, ask: { kind: "yn", q: "bst.q", v: { x: x, a: v }, ans: x < v ? 0 : 1, opts: ["left", "right"] } });
        k = x < v ? 2 * k + 1 : 2 * k + 2;
        P([x < v ? "bst.left" : "bst.right", { x: x, a: v }], { tg: tg });
      }
      if (put) {
        a[k] = hand; R.c.mv++;
        var t2 = {}; t2[hand.id] = "found";
        hand = null;
        P(["bst.put", { x: x }], { tg: t2 });
      } else { hand = null; P(["bst.none", { x: x, n: looks }]); }
    }
    P(["bst.start", { n: keys.length }]);
    keys.forEach(function (x, n) {
      hand = R.item(x);
      if (n === 0) { a[0] = hand; hand = null; R.c.mv++; var tg = {}; tg[a[0].id] = "found"; P(["bst.root", { x: x }], { tg: tg }); return; }
      var t1 = {}; t1[hand.id] = "key";
      P(["bst.take", { x: x }], { tg: t1 });
      walk(x, true);
    });
    finds.forEach(function (y) {
      hand = R.item(y);
      var t1 = {}; t1[hand.id] = "key";
      P(["bst.find", { x: y }], { tg: t1 });
      walk(y, false);
    });
    return R.frames;
  }
  function height(keys) {
    var a = {}, max = 0;
    keys.forEach(function (x) {
      var k = 0, d = 0;
      while (a[k] !== undefined) { k = x < a[k] ? 2 * k + 1 : 2 * k + 2; d++; }
      a[k] = x; max = Math.max(max, d);
    });
    return max;
  }
  /* an order of insertion whose tree is at most four levels deep, so it fits the screen */
  function bstKeys(R, n) {
    for (var t = 0; t < 300; t++) {
      var ks = Algos.distinct(R, n, 1, 30), h = height(ks);
      if (h <= 3 && h >= 2) return ks;
    }
    return [15, 8, 22, 4, 11, 19, 27];
  }
  X.bst = function (sp, R) {
    var ks = sp.vals || bstKeys(R, sp.n || 7), finds = sp.finds;
    if (!finds) {
      var miss = null;
      for (var t = 0; t < 50 && miss === null; t++) { var y = 1 + Math.floor(R() * 30); if (ks.indexOf(y) < 0) miss = y; }
      finds = [pick(R, ks.slice(1)), miss === null ? 31 : miss];
    }
    return { frames: bst(ks, finds), vals: ks };
  };

  /* a min-heap in 7 slots: every parent is no bigger than its children. A new number climbs while it is smaller than its
     parent; taking the smallest moves the last one to the top, and it sinks while a child is smaller. The numbers taken
     come out in order: that is heap sort */
  function heap(vals, take) {
    var R = new Run(), a = [], b = [], size = 0, i;
    for (i = 0; i < 7; i++) a.push(null);
    for (i = 0; i < take; i++) b.push(null);
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), b: b.slice(), tg: o.tg || {}, ask: o.ask }); }
    function sw(i, j) { var t = a[i]; a[i] = a[j]; a[j] = t; R.c.mv++; }
    function tag(ids, t) { var o = {}; ids.forEach(function (k) { if (a[k]) o[a[k].id] = t; }); return o; }
    P(["hp.start", {}]);
    vals.forEach(function (x) {
      var k = size;
      a[k] = R.item(x); size++;
      P(["hp.add", { x: x }], { tg: tag([k], "key") });
      while (k > 0) {
        var p = (k - 1) >> 1, up = a[k].v < a[p].v, tg = tag([k, p], "cmp");
        R.c.cmp++;
        P(["hp.cmp", { a: a[k].v, p: a[p].v }], { tg: tg, ask: { kind: "yn", q: "hp.q", v: { a: a[k].v, p: a[p].v }, ans: up ? 0 : 1, opts: ["swap", "keep"] } });
        if (!up) { P(["hp.stay", { a: a[k].v, p: a[p].v }], { tg: tag([k], "key") }); break; }
        var av = a[k].v, pv = a[p].v;
        sw(k, p); k = p;
        P([k === 0 ? "hp.top" : "hp.up", { a: av, p: pv }], { tg: tag([k], "key") });
      }
    });
    for (var n = 0; n < take; n++) {
      var top = a[0];
      P(["hp.min", { a: top.v }], { tg: tag([0], "found") });
      b[n] = top; a[0] = null; R.c.mv++;
      P(["hp.out", { a: top.v }]);
      if (size > 1) {
        var last = a[size - 1];
        a[size - 1] = null; a[0] = last; R.c.mv++;
        size--;
        P(["hp.last", { a: last.v }], { tg: tag([0], "key") });
      } else { size--; continue; }
      var k2 = 0;
      while (2 * k2 + 1 < size) {
        var l = 2 * k2 + 1, r = 2 * k2 + 2, m = k2;
        if (a[l].v < a[m].v) m = l;
        if (r < size && a[r].v < a[m].v) m = r;
        R.c.cmp += r < size ? 2 : 1;
        var tg2 = tag(r < size ? [l, r] : [l], "cmp"); tg2[a[k2].id] = "key";
        P(["hp.down", { a: a[k2].v }], { tg: tg2, ask: { kind: "tap", q: "hp.q2", v: { a: a[k2].v }, ans: [m], ansSay: ["tr.ans", { a: a[m].v }], hint: "tapNode" } });
        if (m === k2) { P(["hp.ok", { a: a[k2].v }], { tg: tag([k2], "key") }); break; }
        var kv = a[k2].v, mv = a[m].v;
        sw(k2, m); k2 = m;
        P(["hp.sink", { a: kv, b: mv }], { tg: tag([k2], "key") });
      }
    }
    P(["hp.done", { n: take }]);
    return R.frames;
  }
  X.heap = function (sp, R) {
    var vals = sp.vals || Algos.distinct(R, sp.n || 7, 1, 30);
    return { frames: heap(vals, sp.take === undefined ? 3 : sp.take), vals: vals };
  };

  /* ================= unit 6: graphs ================= */
  /* seven places at fixed spots (fractions of the panel), and the roads that may join them without crossing */
  var SPOTS = [[0.06, 0.1], [0.46, 0.06], [0.92, 0.12], [0.27, 0.5], [0.68, 0.46], [0.06, 0.92], [0.52, 0.92]];
  var ROADS = [[0, 1], [1, 2], [0, 3], [1, 3], [1, 4], [2, 4], [3, 4], [3, 5], [3, 6], [4, 6], [5, 6], [0, 5]];
  var LETTER = "ABCDEFG";
  /* a connected graph: a random tree over the roads, then `extra` more roads; weights 1-9 when asked */
  function graphOf(R, n, extra, weights) {
    var roads = shuffle(R, ROADS.filter(function (e) { return e[0] < n && e[1] < n; }).map(function (e) { return e.slice(); }));
    var root = [], i, edges = [], rest = [];
    for (i = 0; i < n; i++) root.push(i);
    function find(x) { while (root[x] !== x) x = root[x]; return x; }
    roads.forEach(function (e) {
      var p = find(e[0]), q = find(e[1]);
      if (p !== q) { root[p] = q; edges.push(e); } else rest.push(e);
    });
    edges = edges.concat(rest.slice(0, extra));
    edges.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
    return edges.map(function (e) { return [e[0], e[1], weights ? 1 + Math.floor(R() * 9) : 0]; });
  }
  function nbrs(edges, x) {
    var out = [];
    edges.forEach(function (e) { if (e[0] === x) out.push(e[1]); else if (e[1] === x) out.push(e[0]); });
    return out.sort(function (p, q) { return p - q; });
  }
  function names(list) { return list.map(function (k) { return LETTER.charAt(k); }); }
  function G(n, edges) {
    var R = new Run();
    R.n = n; R.edges = edges;
    R.nodes = [];
    for (var i = 0; i < n; i++) R.nodes.push(R.item(LETTER.charAt(i)));
    R.state = { tg: {}, et: {}, d: null, q: null };
    return R;
  }
  /* a graph frame: node tags by index (nt), edge tags by "i-j" (et) */
  function gpush(R, say, o) {
    o = o || {};
    var tg = {}, k;
    for (k in (o.nt || {})) tg[R.nodes[k].id] = o.nt[k];
    var e = R.edges.map(function (x) { var key = Math.min(x[0], x[1]) + "-" + Math.max(x[0], x[1]); return [x[0], x[1], x[2], (o.et || {})[key] || "", !!x[3]]; });
    return R.push(say, { a: R.nodes.slice(), tg: tg, e: e, d: o.d ? copyMap(o.d) : null, q: o.q ? { t: o.q.t, items: o.q.items.slice() } : null,
      spots: o.spots || null, ask: o.ask });
  }
  function ekey(i, j) { return Math.min(i, j) + "-" + Math.max(i, j); }

  /* storing a graph: each place and the list of its neighbours */
  function adj(n, edges, asks) {
    var R = G(n, edges);
    gpush(R, ["g.start", { n: n, m: edges.length }]);
    for (var x = 0; x < n; x++) {
      var nb = nbrs(edges, x), nt = {}, et = {};
      nt[x] = "key";
      gpush(R, ["g.node", { x: LETTER.charAt(x) }], { nt: nt,
        ask: asks.indexOf(x) >= 0 ? { kind: "tap", q: "g.q", v: { x: LETTER.charAt(x) }, ans: nb, ansSay: ["g.any", { l: names(nb) }], hint: "tapNode" } : null });
      nb.forEach(function (y) { nt[y] = "cmp"; et[ekey(x, y)] = "cmp"; R.c.cmp++; });
      gpush(R, ["g.adj", { x: LETTER.charAt(x), l: names(nb) }], { nt: nt, et: et, q: { t: "list", items: [LETTER.charAt(x)].concat(names(nb)) } });
    }
    gpush(R, ["g.done", { n: n, m: edges.length }]);
    return R.frames;
  }
  X.adj = function (sp, R) {
    var n = sp.n || 7, edges = sp.edges || graphOf(R, n, sp.extra === undefined ? 2 : sp.extra, false);
    var asks = sp.asks || shuffle(R, [0, 1, 2, 3, 4, 5, 6].slice(0, n)).slice(0, 4);
    return { frames: adj(n, edges, asks), vals: [] };
  };

  /* breadth first: a queue of places to visit; each visit puts the places it reaches at the back */
  function bfs(n, edges) {
    var R = G(n, edges), seen = { 0: true }, q = [0], order = [], et = {}, nt;
    function tags(cur) {
      var o = {};
      for (var k in seen) o[k] = "key";
      order.forEach(function (k) { o[k] = "done"; });
      if (cur !== undefined) o[cur] = "found";
      return o;
    }
    function strip() { return { t: "queue", items: names(q) }; }
    gpush(R, ["bfs.start", { x: "A" }], { nt: tags(), q: strip() });
    while (q.length) {
      if (q.length > 1) R.ask({ kind: "tap", q: "bfs.q", v: {}, ans: [q[0]], ansSay: ["g.one", { x: LETTER.charAt(q[0]) }], hint: "tapNode" });
      var x = q.shift();
      order.push(x);
      gpush(R, ["bfs.visit", { x: LETTER.charAt(x), n: order.length }], { nt: tags(x), et: et, q: strip() });
      nbrs(edges, x).forEach(function (y) {
        R.c.cmp++;
        if (seen[y]) return;
        seen[y] = true; q.push(y); et[ekey(x, y)] = "tree";
        nt = tags(x); nt[y] = "cmp";
        gpush(R, ["bfs.add", { x: LETTER.charAt(x), y: LETTER.charAt(y) }], { nt: nt, et: et, q: strip() });
      });
    }
    gpush(R, ["bfs.done", { l: names(order) }], { nt: tags(), et: et, q: { t: "order", items: names(order) } });
    return R.frames;
  }
  /* depth first: go to the lowest-lettered new neighbour while there is one; otherwise step back along the path */
  function dfs(n, edges) {
    var R = G(n, edges), seen = { 0: true }, path = [0], order = [0], et = {};
    function tags(cur) {
      var o = {};
      order.forEach(function (k) { o[k] = "done"; });
      path.forEach(function (k) { o[k] = "key"; });
      if (cur !== undefined) o[cur] = "found";
      return o;
    }
    function strip() { return { t: "stack", items: names(path) }; }
    gpush(R, ["dfs.start", { x: "A" }], { nt: tags(0), q: strip() });
    while (path.length) {
      var x = path[path.length - 1], next = -1;
      nbrs(edges, x).forEach(function (y) { if (next < 0 && !seen[y]) next = y; });
      if (next >= 0) {
        R.ask({ kind: "tap", q: "dfs.q", v: {}, ans: [next], ansSay: ["g.one", { x: LETTER.charAt(next) }], hint: "tapNode" });
        seen[next] = true; path.push(next); order.push(next); et[ekey(x, next)] = "tree"; R.c.cmp++;
        gpush(R, ["dfs.go", { x: LETTER.charAt(x), y: LETTER.charAt(next) }], { nt: tags(next), et: et, q: strip() });
      } else {
        path.pop();
        if (path.length) gpush(R, ["dfs.back", { x: LETTER.charAt(x), y: LETTER.charAt(path[path.length - 1]) }], { nt: tags(path[path.length - 1]), et: et, q: strip() });
      }
    }
    gpush(R, ["dfs.done", { l: names(order) }], { nt: tags(), et: et, q: { t: "order", items: names(order) } });
    return R.frames;
  }
  X.bfs = function (sp, R) { var n = sp.n || 7; return { frames: bfs(n, sp.edges || graphOf(R, n, sp.extra === undefined ? 3 : sp.extra, false)), vals: [] }; };
  X.dfs = function (sp, R) { var n = sp.n || 7; return { frames: dfs(n, sp.edges || graphOf(R, n, sp.extra === undefined ? 3 : sp.extra, false)), vals: [] }; };

  /* the shortest road from A to everywhere (Dijkstra): settle the closest unsettled place, then see whether going
     through it makes its neighbours closer */
  function dijkstra(n, edges) {
    var R = G(n, edges), dist = [], done = {}, from = {}, i;
    for (i = 0; i < n; i++) dist.push(i === 0 ? 0 : Infinity);
    function labels() { var d = {}; for (var k = 0; k < n; k++) d[k] = dist[k] === Infinity ? "\u221e" : String(dist[k]); return d; }
    function tags(cur, look) {
      var o = {};
      for (var k in done) o[k] = "done";
      if (look !== undefined) o[look] = "cmp";
      if (cur !== undefined) o[cur] = "found";
      return o;
    }
    function edgeTags(extra) { var o = {}; for (var k in from) o[ekey(Number(k), from[k])] = "tree"; if (extra) o[extra] = "cmp"; return o; }
    function w(x, y) { for (var j = 0; j < edges.length; j++) if (ekey(edges[j][0], edges[j][1]) === ekey(x, y)) return edges[j][2]; return 0; }
    gpush(R, ["dj.start", { x: "A" }], { d: labels(), et: edgeTags() });
    for (;;) {
      var best = Infinity, ans = [];
      for (i = 0; i < n; i++) if (!done[i] && dist[i] < best) best = dist[i];
      if (best === Infinity) break;
      for (i = 0; i < n; i++) if (!done[i] && dist[i] === best) ans.push(i);
      var x = ans[0];
      if (Object.keys(done).length) R.ask({ kind: "tap", q: "dj.q", v: {}, ans: ans, ansSay: ans.length > 1 ? ["g.any", { l: names(ans) }] : ["g.one", { x: LETTER.charAt(x) }], hint: "tapNode" });
      done[x] = true;
      gpush(R, ["dj.pick", { x: LETTER.charAt(x), d: dist[x] }], { nt: tags(x), d: labels(), et: edgeTags() });
      nbrs(edges, x).forEach(function (y) {
        if (done[y]) return;
        var nd = dist[x] + w(x, y), better = nd < dist[y];
        R.c.cmp++;
        if (better) { dist[y] = nd; from[y] = x; }
        gpush(R, [better ? "dj.up" : "dj.keep",
          { x: LETTER.charAt(x), y: LETTER.charAt(y), d: nd, w: w(x, y), o: dist[y] }], { nt: tags(x, y), d: labels(), et: edgeTags(ekey(x, y)) });
      });
    }
    gpush(R, ["dj.done", {}], { nt: tags(), d: labels(), et: edgeTags() });
    return R.frames;
  }
  X.dijkstra = function (sp, R) {
    var n = sp.n || 6;
    return { frames: dijkstra(n, sp.edges || graphOf(R, n, sp.extra === undefined ? 3 : sp.extra, true)), vals: [] };
  };

  /* getting dressed in a right order (Kahn's topological sort): a thing can go on once everything it needs is on */
  var CLOTHES = ["@shirt", "@socks", "@hat", "@pants", "@coat", "@shoes"];
  /* two to a column at most, so each thing can be big enough to read: the hat, which waits for nothing, over the
     pants; the shirt reaches the coat through the pants, so it needs no arrow of its own (it would cross the hat) */
  var CLOTHES_AT = [[0, 0], [0, 1], [0.48, 0], [0.48, 0.62], [1, 0], [1, 1]];
  var NEEDS = [[0, 3], [3, 4], [3, 5], [1, 5]];          /* [before, after] */
  function topo(R0, pickQ) {
    var R = new Run(), n = CLOTHES.length, nodes = CLOTHES.map(function (v) { return R.item(v); }), done = {}, order = [], i;
    R.nodes = nodes;
    function need(k) { var c = 0; NEEDS.forEach(function (e) { if (e[1] === k && !done[e[0]]) c++; }); return c; }
    function labels() { var d = {}; for (var k = 0; k < n; k++) if (!done[k]) d[k] = String(need(k)); return d; }
    function P(say, o) {
      o = o || {};
      var tg = {}, k;
      for (k in done) tg[nodes[k].id] = "done";
      for (k in (o.nt || {})) tg[nodes[k].id] = o.nt[k];
      var e = NEEDS.map(function (x) { return [x[0], x[1], 0, done[x[0]] ? "out" : (o.et === ekey(x[0], x[1]) ? "cmp" : ""), true]; });
      return R.push(say, { a: nodes.slice(), tg: tg, e: e, d: labels(), q: { t: "order", items: order.map(function (k) { return CLOTHES[k]; }) }, spots: CLOTHES_AT, ask: o.ask });
    }
    P(["tp.start", {}]);
    while (order.length < n) {
      var ready = [], wait = [];
      for (i = 0; i < n; i++) if (!done[i]) (need(i) ? wait : ready).push(i);
      var askAbout = pickQ && wait.length && R0() < 0.5 ? pick(R0, wait) : pick(R0, ready);
      var nt = {}; nt[askAbout] = "cmp";
      P(["tp.look", { x: CLOTHES[askAbout] }], { nt: nt,
        ask: { kind: "yn", q: "tp.q", v: { x: CLOTHES[askAbout] }, ans: need(askAbout) ? 1 : 0, opts: ["can", "cannot"] } });
      if (need(askAbout)) {
        var miss = -1;
        NEEDS.forEach(function (e) { if (miss < 0 && e[1] === askAbout && !done[e[0]]) miss = e[0]; });
        nt[miss] = "key";
        P(["tp.wait", { x: CLOTHES[askAbout], y: CLOTHES[miss] }], { nt: nt });
        askAbout = pick(R0, ready);
      } else P(["tp.ready", { x: CLOTHES[askAbout] }], { nt: nt });
      done[askAbout] = true; order.push(askAbout); R.c.mv++;
      nt = {}; nt[askAbout] = "found";
      P(["tp.put", { x: CLOTHES[askAbout], n: order.length }], { nt: nt });
    }
    P(["tp.done", { l: order.map(function (k) { return CLOTHES[k]; }) }]);
    return R.frames;
  }
  X.topo = function (sp, R) { return { frames: topo(R, sp.waits !== false), vals: [] }; };

  /* ================= unit 7: ways of thinking ================= */
  /* recursion: f(n) = n x f(n - 1) and f(1) = 1. Every call waits on the stack for the one above it */
  function fact(n, R0) {
    var R = new Run(), a = [], ret = {}, k;
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), ret: copyMap(ret), cap: n, tg: o.tg || {}, ask: o.ask }); }
    function top(t) { var o = {}; o[a[a.length - 1].id] = t; return o; }
    for (k = n; k >= 1; k--) {
      a.push(R.item("f(" + k + ")"));
      ret[a[a.length - 1].id] = "?";
      R.c.mv++;
      P([k === n ? "rc.first" : k > 1 ? "rc.call" : "rc.base0", { k: k, j: k - 1 }], { tg: top("key") });
    }
    ret[a[a.length - 1].id] = "1";
    P(["rc.base", {}], { tg: top("found") });
    var val = 1;
    for (k = 2; k <= n; k++) {
      var right = k * val, wrong = k + val === right ? right + k : k + val, two = twoNums(R0, right, wrong);
      R.ask({ kind: "yn", q: "rc.q", v: { k: k, j: k - 1, r: val }, ans: two.ans, opts: two.opts });
      var gone = a.pop();
      delete ret[gone.id];
      val = right;
      ret[a[a.length - 1].id] = String(val);
      P(["rc.back", { k: k, j: k - 1, r: val / k, v: val }], { tg: top("found") });
    }
    P(["rc.done", { n: n, v: val }], { tg: top("found") });
    return R.frames;
  }
  X.fact = function (sp, R) { var n = sp.n || 3 + Math.floor(R() * 3); return { frames: fact(n, R), vals: [n] }; };

  /* greedy change: always the biggest coin that still fits */
  function change(coins, x, hint) {
    var R = new Run(), a = coins.map(function (v) { return R.item(v); }), b = [], rem = x, m = 0, k;
    for (k = 0; k < coins.length; k++) b.push(null);
    function P(say, o) {
      o = o || {};
      var mk = {};
      if (hint) for (k = 0; k < coins.length; k++) if (coins[k] > rem) mk[k] = "out";
      if (o.mk) for (k in o.mk) mk[k] = o.mk[k];
      return R.push(say, { a: a.slice(), b: b.slice(), mk: mk, ask: o.ask });
    }
    P(["gr.start", { x: x }]);
    while (rem > 0) {
      var best = -1;
      for (k = 0; k < coins.length; k++) if (coins[k] <= rem) best = k;
      R.c.cmp++;
      R.ask({ kind: "tap", q: "gr.q", v: { r: rem }, ans: [best], ansSay: ["gr.ans", { c: coins[best] }] });
      b[m++] = R.item(coins[best], a[best].id);
      rem -= coins[best]; R.c.mv++;
      var mk = {}; mk[best] = "found";
      P(["gr.take", { c: coins[best], r: rem }], { mk: mk });
    }
    P(["gr.done", { x: x, n: m }]);
    return R.frames;
  }
  var COINS = [1, 2, 5, 10, 20, 50];
  function greedyCount(coins, x) { var n = 0; for (var k = coins.length - 1; k >= 0; k--) while (x >= coins[k]) { x -= coins[k]; n++; } return n; }
  X.change = function (sp, R) {
    var coins = sp.vals || COINS, x = sp.x;
    if (x === undefined) for (var t = 0; t < 100; t++) { x = 11 + Math.floor(R() * 88); if (greedyCount(coins, x) <= coins.length && greedyCount(coins, x) >= 3) break; }
    return { frames: change(coins, x, sp.hint !== false), vals: coins };
  };

  /* dynamic programming: the ways to climb n stairs taking 1 or 2 at a time. ways(i) = ways(i - 1) + ways(i - 2),
     each worked out once and written in the table */
  function stairs(n, R0) {
    var R = new Run(), a = [], i;
    for (i = 0; i <= n; i++) a.push(null);
    function P(say, o) { o = o || {}; return R.push(say, { a: a.slice(), mk: o.mk || {}, ptr: o.ptr || [], idx: true, ask: o.ask }); }
    P(["dp.start", { n: n }]);
    a[0] = R.item(1);
    P(["dp.zero", {}], { mk: { 0: "found" } });
    a[1] = R.item(1);
    P(["dp.one", {}], { mk: { 1: "found" } });
    for (i = 2; i <= n; i++) {
      var p = a[i - 1].v, q = a[i - 2].v, s = p + q, mk = {};
      mk[i - 1] = "cmp"; mk[i - 2] = "cmp";
      R.c.cmp++;
      var two = twoNums(R0, s, p * 2 === s ? s + 1 : p * 2);
      P(["dp.look", { i: i, a: p, b: q, j: i - 1, k: i - 2 }], { mk: mk, ptr: [{ i: i, t: "i" }],
        ask: { kind: "yn", q: "dp.q", v: { i: i }, ans: two.ans, opts: two.opts } });
      a[i] = R.item(s); R.c.mv++;
      mk = {}; mk[i] = "found";
      P(["dp.fill", { i: i, a: p, b: q, s: s }], { mk: mk, ptr: [{ i: i, t: "i" }] });
    }
    P(["dp.done", { n: n, s: a[n].v }], { mk: (function () { var o = {}; o[n] = "found"; return o; })() });
    return R.frames;
  }
  X.stairs = function (sp, R) { var n = sp.n || 5 + Math.floor(R() * 4); return { frames: stairs(n, R), vals: [n] }; };

  /* backtracking: n queens, a row at a time, the first safe square from the left; a row with no safe square takes
     the queen above back and moves it on */
  function queens(n, hint) {
    var R = new Run(), a = [], col = [], r = 0, start = 0, i;
    for (i = 0; i < n * n; i++) a.push(null);
    function hit(rr, cc) {
      for (var q = 0; q < rr; q++) if (col[q] === cc || Math.abs(col[q] - cc) === rr - q) return true;
      return false;
    }
    function P(say, o) {
      o = o || {};
      var mk = {};
      if (hint) for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!a[y * n + x] && y >= r && hit(y, x)) mk[y * n + x] = "out";
      if (o.mk) for (var k in o.mk) mk[k] = o.mk[k];
      return R.push(say, { a: a.slice(), mk: mk, board: n, ask: o.ask });
    }
    P(["qn.start", { n: n }]);
    while (r < n) {
      var placed = false;
      for (var c = start; c < n; c++) {
        var bad = hit(r, c), mk = {};
        mk[r * n + c] = "cmp";
        R.c.cmp++;
        P(["qn.try", { r: r + 1, c: c + 1 }], { mk: mk, ask: { kind: "yn", q: "qn.q", v: { r: r + 1, c: c + 1 }, ans: bad ? 1 : 0, opts: ["safe", "unsafe"] } });
        if (bad) { mk = {}; mk[r * n + c] = "no"; P(["qn.hit", { r: r + 1, c: c + 1 }], { mk: mk }); continue; }
        col[r] = c; a[r * n + c] = R.item("Q"); R.c.mv++;
        r++;
        P(["qn.put", { r: r, c: c + 1 }]);
        placed = true;
        break;
      }
      if (placed) { start = 0; continue; }
      r--;
      if (r < 0) { P(["qn.none", { n: n }]); return R.frames; }
      a[r * n + col[r]] = null; start = col[r] + 1;
      P(["qn.back", { r: r + 1, c: col[r] + 1 }]);
    }
    var all = {};
    for (i = 0; i < n * n; i++) if (a[i]) all[i] = "found";
    P(["qn.done", { n: n }], { mk: all });
    return R.frames;
  }
  X.queens = function (sp, R) { var n = sp.n || (R() < 0.5 ? 4 : 5); return { frames: queens(n, sp.hint !== false), vals: [n] }; };

  Algos.more = { list: list, brackets: brackets, queue: queue, hash: hash, traverse: traverse, bst: bst, heap: heap,
    adj: adj, bfs: bfs, dfs: dfs, dijkstra: dijkstra, topo: topo, fact: fact, change: change, stairs: stairs, queens: queens,
    graphOf: graphOf, SPOTS: SPOTS, CLOTHES: CLOTHES, NEEDS: NEEDS, COINS: COINS, PAIR: PAIR, bracketStr: bracketStr };
})();
