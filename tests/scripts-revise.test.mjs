// runtime/apps/scripts.js: the 改一改 prompt, the answer checks, and the versions / ask store (docs/design/scripts-revise.md part 1).
// No browser needed: the store runs on an in-memory document fake, the pure helpers on the runtime's own strings.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const plain = (v) => JSON.parse(JSON.stringify(v));
const BASE = "data/users/local/scripts";
const P_ITEMS = (id) => BASE + "/items/" + id;
const P_DATA = (id) => BASE + "/data/" + id;
const P_VERSIONS = (id) => BASE + "/versions/" + id;
const P_ASKS = (id) => BASE + "/asks/" + id;

/* A page element for a headless run: $("…") only ever gets wired up, never drawn. */
function el() {
  return {
    value: "", textContent: "", hidden: false, readOnly: false, disabled: false, files: null,
    style: {}, scrollTop: 0, scrollHeight: 0,
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, querySelector() { return null; },
    appendChild() {}, removeChild() {}, focus() {}, select() {}, click() {},
    setSelectionRange() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; },
  };
}

/* platform.js's document store, in memory; `fail` refuses writes to one path, `ops` records deletes. */
function makeDB() {
  const docs = new Map(), fail = new Set(), ops = [];
  function ref(path) {
    return {
      path, id: path.split("/").pop(),
      get() {
        const rec = docs.get(path);
        return Promise.resolve({
          id: path.split("/").pop(), exists: docs.has(path),
          data() { return rec === undefined ? undefined : JSON.parse(JSON.stringify(rec)); },
        });
      },
      set(v) {
        if (fail.has(path)) return Promise.reject({ code: "unavailable" });
        docs.set(path, JSON.parse(JSON.stringify(v)));
        return Promise.resolve();
      },
      delete() {
        ops.push(path);
        if (fail.has(path)) return Promise.reject({ code: "unavailable" });
        docs.delete(path);
        return Promise.resolve();
      },
      collection(name) { return coll(path + "/" + name); },
    };
  }
  function coll(path) {
    return {
      path, doc(id) { return ref(path + "/" + id); },
      /* the collection's own documents (one segment below it) */
      get() {
        const ids = [...docs.keys()].filter((k) => k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/"));
        return Promise.all(ids.map((k) => ref(k).get())).then((list) => ({ docs: list }));
      },
    };
  }
  return { docs, fail, ops, doc(p) { return ref(p); }, collection(p) { return coll(p); } };
}

function makeLP(ctx, db, $) {
  const S = ctx.LopdaStrings;
  return {
    $,
    S: { db, kv: {} },
    tr: S.t,
    own: (d) => (d == null ? null : JSON.parse(JSON.stringify(d))),
    toast() {}, sfx() {}, show() {}, keepAwake() {},
    /* the built-ins it registers, so a test can call their hooks */
    builtins: [], builtin(o) { this.builtins.push(o); },
    leaveGuards: [], addLeaveGuard(fn) { this.leaveGuards.push(fn); },
    fmt() { return ""; }, pad2(n) { return String(n).padStart(2, "0"); },
    noEmoji: (s) => String(s || ""),
    uid: () => "test",
    /* core.js put(): one write, resolved true when it landed, false when refused */
    put: (ref, data) => ref.set(data).then(() => true, () => false),
  };
}

function boot(lang, db) {
  const ctx = runScript("runtime/strings.js", {
    navigator: { languages: [lang], language: lang },
    document: { addEventListener() {}, createElement() { return el(); }, body: { appendChild() {}, removeChild() {} }, hidden: false },
    setTimeout, clearTimeout, setInterval, clearInterval,
  });
  /* one element per id, like the real page: a test can set a textarea and read it back */
  const page = new Map(), $ = (id) => { if (!page.has(id)) page.set(id, el()); return page.get(id); };
  ctx.LP = makeLP(ctx, db || makeDB(), $);
  /* the trial's pure helpers; the trial itself needs a real page (el() has no clientWidth, so none is started) */
  vm.runInContext(read("runtime/scripttrial.js"), ctx, { filename: "runtime/scripttrial.js" });
  vm.runInContext(read("runtime/menuparts.js"), ctx, { filename: "runtime/menuparts.js" });
  vm.runInContext(read("runtime/apps/scripts.js"), ctx, { filename: "runtime/apps/scripts.js" });
  return ctx;
}

const CODE = '<!doctype html>\n<html><head><title>钟</title></head>\n<body>\n<script>\nvar o={x:1,y:{ask:"{ask}",z:"$&"}};\nfunction f(){ return o.x + o.y.ask.length; }\n</script>\n</body></html>';

/* ---------- revisePrompt ---------- */

test("revisePrompt: the 生成 prompt's own rules, cut at its 我想做的是 line, then code and ask", () => {
  for (const lang of ["zh-CN", "en-US"]) {
    const ctx = boot(lang), t = ctx.LopdaStrings.t, T = ctx.LP.scripts._test;
    const MARK = "\u0001IDEA\u0001";
    const lines = t("scripts.prompt", { idea: MARK }).split("\n");
    const at = lines.findIndex((l) => l.includes(MARK));
    assert.ok(at > 50, "found the idea line");
    const rules = lines.slice(0, at).join("\n").replace(/\s+$/, "");
    const p = T.revisePrompt(CODE, "加一个暂停键 PAUSE-ASK");
    assert.ok(p.startsWith(rules + "\n\n"), lang + ": begins with the 生成 rules");
    assert.ok(!p.includes(MARK), lang + ": the marker is gone");
    assert.ok(!p.includes("\u0001"), lang + ": no private marker is left");
    assert.ok(p.includes(CODE), lang + ": the code appears verbatim");
    assert.ok(p.includes("加一个暂停键 PAUSE-ASK"), lang + ": the ask is there");
    /* the code comes before the ask, in both languages */
    assert.ok(p.indexOf(CODE) < p.indexOf("PAUSE-ASK"), lang + ": code first");
    /* the rules stop before the idea: not the prompt's last-line advice */
    assert.equal(p.split("\n\n")[0], rules.split("\n\n")[0], lang + ": first block is the rules");
  }
});

test("revisePrompt: an ask with braces and a code with braces survive tr() untouched", () => {
  const ctx = boot("zh-CN"), T = ctx.LP.scripts._test;
  const p = T.revisePrompt(CODE, "把 {x} 改名叫 {ask}");
  assert.ok(p.includes(CODE), "every brace of the code is still there");
  assert.ok(p.includes("把 {x} 改名叫 {ask}"), "the ask keeps its braces");
  assert.equal(p.split(CODE).length, 2, "the code appears exactly once");
});

/* ---------- checkRevision ---------- */

const OLD = '<!doctype html>\n<html><head><title>钟</title></head>\n<body>\n<script>\nvar n=0;\nfunction tick(){ n++; }\n</script>\n</body></html>';

test("checkRevision: empty, cut, partial, same each say why; a changed whole file is ok", () => {
  const T = boot("zh-CN").LP.scripts._test;
  assert.deepEqual(plain(T.checkRevision(OLD, "")), { ok: false, why: "empty" });
  assert.deepEqual(plain(T.checkRevision(OLD, "   \n\t ")), { ok: false, why: "empty" });
  assert.deepEqual(plain(T.checkRevision(OLD, "```\n```")), { ok: false, why: "empty" });

  /* the old file was complete, the new one is not */
  assert.deepEqual(plain(T.checkRevision(OLD, OLD.replace(/<\/html>\n?$/, ""))), { ok: false, why: "cut" });

  /* far too short to be the whole file */
  assert.deepEqual(plain(T.checkRevision(OLD, "<!doctype html><html></html>")), { ok: false, why: "partial" });

  /* the lazy "the rest is unchanged" answers */
  const lazy = {
    "其余不变": OLD.replace("</body>", "<!-- 其余不变 -->\n</body>"),
    "其余部分代码同上": OLD.replace("</body>", "<!-- 其余部分代码同上 -->\n</body>"),
    "此处省略": OLD.replace("</body>", "<!-- 此处省略 -->\n</body>"),
    "the rest is unchanged": OLD.replace("</body>", "<!-- the rest is unchanged -->\n</body>"),
    "... existing code": OLD.replace("</body>", "<!-- ... existing code -->\n</body>"),
    "// ...": OLD.replace("</script>", "// ...\n</script>"),
  };
  for (const [why, raw] of Object.entries(lazy)) {
    assert.deepEqual(plain(T.checkRevision(OLD, raw)), { ok: false, why: "partial" }, why);
  }

  assert.deepEqual(plain(T.checkRevision(OLD, OLD + "\n")), { ok: false, why: "same" });

  const revised = OLD.replace("n++", "n+=1");
  const ok = plain(T.checkRevision(OLD, revised));
  assert.equal(ok.ok, true);
  assert.equal(ok.code, revised);
  /* prose and a fence around the answer are cleaned off, not refused */
  const fenced = plain(T.checkRevision(OLD, "Here it is:\n```html\n" + revised + "\n```\nDone."));
  assert.equal(fenced.ok, true);
  assert.equal(fenced.code, revised);
});

/* ---------- the version list limits ---------- */

test("trimVersions: 10 at most, 1,000,000 body characters, dropping from the oldest and keeping the newest", () => {
  const T = boot("zh-CN").LP.scripts._test;
  const v = (n, len) => ({ at: n, name: "n" + n, body: "x".repeat(len), why: "w" + n });

  assert.deepEqual(plain(T.trimVersions([])), []);
  assert.deepEqual(plain(T.trimVersions(null)), []);

  const many = Array.from({ length: 12 }, (_, i) => v(i, 10));
  const ten = plain(T.trimVersions(many));
  assert.equal(ten.length, 10);
  assert.deepEqual(ten.map((x) => x.at), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "newest first, the two oldest gone");

  /* 3 x 400 KB: the third would pass 1 MB and is dropped */
  const big = [v(3, 400000), v(2, 400000), v(1, 400000)];
  assert.deepEqual(plain(T.trimVersions(big)).map((x) => x.at), [3, 2]);

  /* the newest alone is over the limit: it stays */
  assert.deepEqual(plain(T.trimVersions([v(9, 1500000), v(8, 10)])).map((x) => x.at), [9]);

  /* exactly at the limit fits */
  assert.deepEqual(plain(T.trimVersions([v(2, 500000), v(1, 500000)])).map((x) => x.at), [2, 1]);

  /* the bodies being swapped are never dropped: neither the count nor the characters can push them out */
  const kept = [
    { at: 3, name: "n3", body: "a".repeat(400000), why: "" },
    { at: 2, name: "n2", body: "b".repeat(400000), why: "" },
    { at: 1, name: "n1", body: "c".repeat(400000), why: "" },
  ];
  assert.deepEqual(plain(T.trimVersions(kept, [kept[2].body])).map((x) => x.at), [3, 1], "the kept oldest body stays, the middle one goes");
  const all = Array.from({ length: 12 }, (_, i) => ({ at: i, name: "n" + i, body: "b" + i, why: "" }));
  assert.equal(T.trimVersions(all, all.map((x) => x.body)).length, 12, "keep overrides the count cap");
  const huge = [{ at: 2, body: "d".repeat(900000), name: "", why: "" }, { at: 1, body: "e".repeat(700000), name: "", why: "" }];
  assert.deepEqual(plain(T.trimVersions(huge, [huge[1].body])).map((x) => x.at), [2, 1], "keep overrides the character cap");
});

/* ---------- the store ---------- */

test("keepVersions: each version is labelled by what made it: 原版 orig, 手改 edit, the ask", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  /* empty bodies are never added, and nothing is written for them */
  assert.equal(await T.keepVersions("k1", "", "P", "  \n ", "P", "x"), true);
  assert.equal(db.docs.has(P_VERSIONS("k1")), false);
  assert.deepEqual(plain(await T.loadVersions("k1")), []);

  /* the first change: the code going away is the 原版, the new state carries the ask */
  assert.equal(await T.keepVersions("k1", "OLD", "P", "NEW", "P", "加一个暂停键"), true);
  const list = plain(await T.loadVersions("k1"));
  assert.deepEqual(list.map((x) => x.body), ["NEW", "OLD"], "newest first");
  assert.deepEqual(list.map((x) => x.why), ["加一个暂停键", "orig"]);
  assert.deepEqual(list.map((x) => x.name), ["P", "P"]);
  assert.ok(list[0].at > list[1].at, "the new state is newer than the code it replaced");
  assert.ok(list[0].at > 0);

  /* hand-typed code that is not in the list yet is 手改, never 原版 */
  assert.equal(await T.keepVersions("k1", "MANUAL", "P", "MANUAL2", "P", ""), true);
  const more = plain(await T.loadVersions("k1"));
  assert.deepEqual(more.map((x) => x.body), ["MANUAL2", "MANUAL", "NEW", "OLD"]);
  assert.equal(more[1].why, "edit");

  /* switching to a body already in the list adds nothing */
  const before = plain(db.docs.get(P_VERSIONS("k1")));
  assert.equal(await T.keepVersions("k1", "MANUAL2", "P", "OLD", "P", ""), true);
  assert.deepEqual(plain(db.docs.get(P_VERSIONS("k1"))), before, "no row and no write");

  /* an empty script: only the new body, labelled with the ask */
  assert.equal(await T.keepVersions("k2", "", "P", "NEW", "P", "ask"), true);
  assert.deepEqual(plain(await T.loadVersions("k2")).map((x) => [x.body, x.why]), [["NEW", "ask"]]);
});

test("keepVersions: 10 versions and 1,000,000 characters, but the newest and the bodies being swapped are never dropped", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  let body = "code 0";
  for (let i = 1; i <= 12; i++) {
    const next = "code " + i;
    assert.equal(await T.keepVersions("cap", body, "P", next, "P", "r" + i), true);
    body = next;
  }
  const list = plain(await T.loadVersions("cap"));
  assert.equal(list.length, 10, "10 at most");
  assert.equal(list[0].body, "code 12");
  assert.equal(list[9].body, "code 3");
  assert.equal(list[0].why, "r12");

  /* two huge bodies: both stay in the doc even though together they pass 1,000,000, and the older one no longer fits */
  const bigOld = "a".repeat(700000), bigNew = "b".repeat(700000), gone = "z".repeat(900000);
  db.docs.set(P_VERSIONS("big"), { v: 1, list: [{ at: 1, name: "P", body: gone, why: "old" }] });
  assert.equal(await T.keepVersions("big", bigOld, "P", bigNew, "P", "ask"), true);
  const big = db.docs.get(P_VERSIONS("big")).list;
  assert.equal(big.length, 2, "the two bodies being swapped are never dropped");
  assert.equal(big[0].body, bigNew);
  assert.equal(big[0].why, "ask");
  assert.equal(big[1].body, bigOld);
  assert.equal(big[1].why, "edit");
  assert.ok(!big.some((x) => x.body === gone), "the older version no longer fits");
});

test("keepVersions: a damaged list starts over; a newer doc is refused untouched", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  db.docs.set(P_VERSIONS("dmg"), { v: 1, list: "not a list" });
  assert.equal(await T.keepVersions("dmg", "a", "P", "b", "P", "ask"), true);
  assert.deepEqual(plain(await T.loadVersions("dmg")).map((x) => [x.body, x.why]), [["b", "ask"], ["a", "orig"]]);

  db.docs.set(P_VERSIONS("new"), { v: 2, list: [] });
  await assert.rejects(() => T.keepVersions("new", "a", "P", "b", "P", "ask"), (e) => e && e.code === "newer");
  assert.deepEqual(plain(db.docs.get(P_VERSIONS("new"))), { v: 2, list: [] }, "the newer doc was not touched");
});

test("loadVersions: none, unreadable and a newer doc", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  assert.deepEqual(plain(await T.loadVersions("none")), []);
  db.docs.set(P_VERSIONS("bad"), { v: 1 }); /* no list */
  assert.deepEqual(plain(await T.loadVersions("bad")), []);
  db.docs.set(P_VERSIONS("damaged"), { v: 1, list: "not a list" });
  assert.deepEqual(plain(await T.loadVersions("damaged")), [], "a damaged list is nothing to show");
  db.docs.set(P_VERSIONS("new"), { v: 2, list: [{ at: 1, name: "P", body: "x", why: "" }] });
  await assert.rejects(() => T.loadVersions("new"), (e) => e && e.code === "newer");
});

test("replaceBody: both bodies are versions before the script is written", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  const s = { v: 1, id: "s1", name: "P", body: "OLD", created: 1, updated: 1 };
  assert.equal(await T.replaceBody(s, "NEW", "add a pause"), true);
  assert.equal(db.docs.get(P_ITEMS("s1")).body, "NEW", "the script holds the new code");
  assert.equal(db.docs.get(P_ITEMS("s1")).name, "P", "its name is unchanged");
  const list = plain(db.docs.get(P_VERSIONS("s1")).list);
  assert.deepEqual(list.map((x) => x.body), ["NEW", "OLD"], "the new state, then the code it replaced");
  assert.deepEqual(list.map((x) => x.why), ["add a pause", "orig"]);
  assert.deepEqual(list.map((x) => x.name), ["P", "P"]);

  /* a revised file may carry a new <title>: the new name lands in the same write; the code being left
     is already a version (with its ask), so it is not added a second time */
  assert.equal(await T.replaceBody(s, "NEWER", "add a clock", "钟"), true);
  assert.equal(db.docs.get(P_ITEMS("s1")).name, "钟");
  assert.equal(s.name, "钟");
  const list2 = plain(db.docs.get(P_VERSIONS("s1")).list);
  assert.deepEqual(list2.map((x) => x.body), ["NEWER", "NEW", "OLD"]);
  assert.equal(list2[0].name, "钟");
  assert.equal(list2[0].why, "add a clock");
  assert.equal(list2[1].why, "add a pause", "the code being left was already a version");
});

test("replaceBody: if the version cannot be written, the script is not touched", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  db.docs.set(P_ITEMS("s2"), { v: 1, id: "s2", name: "P2", body: "OLD2", created: 1, updated: 1 });
  db.fail.add(P_VERSIONS("s2"));
  const s = { v: 1, id: "s2", name: "P2", body: "OLD2", created: 1, updated: 1 };
  assert.equal(await T.replaceBody(s, "NEW2", "x"), false);
  assert.equal(db.docs.get(P_ITEMS("s2")).body, "OLD2", "the stored script still has the old code");
  assert.equal(s.body, "OLD2", "the in-memory script was put back");
  assert.equal(db.docs.has(P_VERSIONS("s2")), false);

  /* a versions doc from a newer runtime is refused the same way */
  db.fail.delete(P_VERSIONS("s2"));
  db.docs.set(P_VERSIONS("s2"), { v: 2, list: [] });
  assert.equal(await T.replaceBody(s, "NEW3", "x"), false);
  assert.equal(db.docs.get(P_ITEMS("s2")).body, "OLD2");
  assert.deepEqual(plain(db.docs.get(P_VERSIONS("s2"))), { v: 2, list: [] }, "the newer doc is left as it was");
});

test("deleteScript: data, versions, ask draft, then the script last", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  db.docs.set(P_DATA("s3"), { v: 1, kv: { n: 1 } });
  db.docs.set(P_VERSIONS("s3"), { v: 1, list: [{ at: 1, name: "P", body: "x", why: "" }] });
  db.docs.set(P_ASKS("s3"), { v: 1, text: "ask", updated: 1 });
  db.docs.set(P_ITEMS("s3"), { v: 1, id: "s3", name: "P", body: "x", created: 1, updated: 1 });
  await T.deleteScript("s3");
  assert.deepEqual(db.ops, [P_DATA("s3"), P_VERSIONS("s3"), P_ASKS("s3"), P_ITEMS("s3")]);
  for (const p of db.ops) assert.equal(db.docs.has(p), false, p + " is gone");
});

test("deleteScript: a failed version delete leaves the script itself in place", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  db.docs.set(P_DATA("s4"), { v: 1, kv: {} });
  db.docs.set(P_ITEMS("s4"), { v: 1, id: "s4", name: "P", body: "x", created: 1, updated: 1 });
  db.fail.add(P_VERSIONS("s4"));
  await assert.rejects(() => T.deleteScript("s4"));
  assert.equal(db.docs.has(P_ITEMS("s4")), true, "the script is still there");
  assert.equal(db.docs.has(P_DATA("s4")), false, "its data went first, as the order says");
});

test("ask drafts: kept per script, cleared when empty or deleted", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test;
  assert.equal(await T.loadAsk("s5"), "", "nothing saved yet");
  assert.equal(await T.saveAskNow("s5", "加一个暂停键"), true);
  assert.equal(db.docs.get(P_ASKS("s5")).text, "加一个暂停键");
  assert.equal(db.docs.get(P_ASKS("s5")).v, 1);
  assert.equal(await T.loadAsk("s5"), "加一个暂停键");
  assert.equal(await T.saveAskNow("s5", ""), true);
  assert.equal(db.docs.has(P_ASKS("s5")), false, "an empty ask clears the draft");
  await T.saveAskNow("s5", "again");
  assert.equal(await T.clearAsk("s5"), true);
  assert.equal(db.docs.has(P_ASKS("s5")), false);
});

/* ---------- the save guard: a revise in flight must not touch the script document ---------- */

test("saveCurrent: while a revise of this script streams, nothing is read from the textarea or written", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const s = { v: 1, id: "s9", name: "P", body: "OLD", created: 1, updated: 1 };
  T.state.current = s;
  $("script-name").value = "P";
  $("script-code").value = "TYPED";
  assert.equal(await T.saveCurrent(true), true, "without a revise the editor's text is saved");
  assert.equal(db.docs.get(P_ITEMS("s9")).body, "TYPED");

  /* the revise starts: the answer streams into the textarea, the script document must not move */
  T.stream.job = { stop() {} }; T.stream.mode = "revise"; T.stream.s = s; T.stream.text = "STREAMING";
  $("script-code").value = "STREAMING";
  $("script-name").value = "renamed";
  assert.equal(T.revising(s), true);
  assert.equal(T.revising({ id: "other" }), false);
  assert.equal(T.revising(null), false);
  assert.equal(await T.saveCurrent(true), true, "the guard reports success without writing");
  assert.equal(db.docs.get(P_ITEMS("s9")).body, "TYPED", "the stored body did not move");
  assert.equal(db.docs.get(P_ITEMS("s9")).name, "P", "nor the stored name");
  assert.equal(s.body, "TYPED", "nor the in-memory body");
  assert.equal(s.name, "P", "nor the in-memory name");

  /* a different script (and the same script once the job is over) saves as always */
  T.stream.job = null; T.stream.mode = "gen"; T.stream.s = null;
  assert.equal(T.revising(s), false);
  $("script-name").value = "P2";
  assert.equal(await T.saveCurrent(true), true);
  assert.equal(db.docs.get(P_ITEMS("s9")).body, "STREAMING");
  assert.equal(db.docs.get(P_ITEMS("s9")).name, "P2");
});

/* ---------- 生成: the job's own script object, and what a stop leaves ---------- */

/* LP.ai, as far as 生成 uses it: one ask at a time, its text pushed by the test, ended by finish() or fail() */
function fakeAI(ctx) {
  const ai = { on: () => true, err: () => "x", watch() {} };
  ai.ask = (o) => {
    let ok, no;
    const job = new Promise((res, rej) => { ok = res; no = rej; });
    job.stop = () => no({ code: "stopped" });
    ai.text = (all) => o.onText(all, all);
    ai.finish = ok; ai.fail = no;
    return job;
  };
  ctx.LP.ai = ai;
  return ai;
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const FULL = '<!doctype html>\n<html><head><title>Clock</title></head>\n<body>\n<script>\nvar n=0;\n</script>\n</body></html>';

test("generate: reopening the script while the AI writes gives the job's object, so saving keeps the whole answer (#405)", async (t) => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, $ = ctx.LP.$, ai = fakeAI(ctx);
  T.generate();
  t.after(() => clearInterval(T.stream.tick));
  const s = T.state.current;
  ai.text("<!doctype html>\n<html><head>");
  /* ◂ while it writes: the half is saved and listed */
  assert.equal(await T.saveCurrent(true), true);
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, "<!doctype html>\n<html><head>");
  T.state.current = null;
  /* tapped again in the list */
  T.openScript(s.id);
  await settle();
  assert.equal(T.state.current, s, "the editor holds the job's own object, not a stored copy");
  ai.finish(FULL);
  await settle(); await settle();
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, FULL, "the finished answer is stored");
  assert.equal($("script-code").value, FULL, "and shown");
  /* 保存并运行 or a later autosave writes the editor back: still the whole answer */
  assert.equal(await T.saveCurrent(true), true);
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, FULL);
});

test("generate: a stopped answer is kept on any way out, HOME as well as ◂ (#406)", async (t) => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, $ = ctx.LP.$, ai = fakeAI(ctx);
  T.generate();
  const s = T.state.current;
  ai.text("<!doctype html>\n<html><head><title>Half</title>");
  $("script-code").value = "<!doctype html>\n<html><head><title>Half</title>";
  T.stream.job.stop();
  await settle();
  assert.equal(db.docs.has(P_ITEMS(s.id)), false, "nothing is written while the editor stays open");
  /* HOME: the editor's leave hook */
  assert.equal(await T.flushSource(), true);
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, "<!doctype html>\n<html><head><title>Half</title>");

  /* the editor was already left (HOME) while it wrote: the stop saves what came in at once */
  const db2 = makeDB(), ctx2 = boot("en-US", db2), T2 = ctx2.LP.scripts._test, $2 = ctx2.LP.$, ai2 = fakeAI(ctx2);
  T2.generate();
  const s2 = T2.state.current;
  ai2.text("<!doctype html>\n<html><head><title>Away</title>");
  $2("v-script-edit").hidden = true;
  ai2.fail({ code: "timeout" });
  await settle(); await settle();
  assert.equal(db2.docs.get(P_ITEMS(s2.id)).body, "<!doctype html>\n<html><head><title>Away</title>");
  assert.equal(db2.docs.get(P_ITEMS(s2.id)).name, "Away", "named from its title, like a finished answer");

  /* nothing came in: nothing is made */
  const db3 = makeDB(), ctx3 = boot("en-US", db3), T3 = ctx3.LP.scripts._test, ai3 = fakeAI(ctx3);
  T3.generate();
  const s3 = T3.state.current;
  ai3.fail({ code: "timeout" });
  await settle();
  assert.equal(await T3.flushSource(), true);
  assert.equal(db3.docs.has(P_ITEMS(s3.id)), false);
});

/* ---------- deleting a script: nothing late brings it back (#407, #408, #409) ---------- */

test("deleteScript while it is being written: the job stops and its answer is not stored (#407)", async (t) => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, ai = fakeAI(ctx);
  T.generate();
  t.after(() => clearInterval(T.stream.tick));
  const s = T.state.current;
  ai.text("<!doctype html>\n<html><head><title>Half</title>");
  assert.equal(await T.saveCurrent(true), true);
  assert.equal(db.docs.has(P_ITEMS(s.id)), true, "the half is listed");
  await T.deleteScript(s.id);
  await settle(); await settle();
  assert.equal(db.docs.has(P_ITEMS(s.id)), false, "the stopped job writes nothing back");
  assert.equal(T.stream.job, null, "the job is over");
  /* a finished answer landing late is dropped too */
  const db2 = makeDB(), ctx2 = boot("en-US", db2), T2 = ctx2.LP.scripts._test, ai2 = fakeAI(ctx2);
  T2.generate();
  t.after(() => clearInterval(T2.stream.tick));
  const s2 = T2.state.current;
  ai2.text("<!doctype html>");
  const job = T2.stream.job; job.stop = () => {};   /* a job that cannot be stopped in time */
  await T2.deleteScript(s2.id);
  ai2.finish(FULL);
  await settle(); await settle();
  assert.equal(db2.docs.has(P_ITEMS(s2.id)), false, "the finished answer does not bring it back");
});

test("the menu's leave saves its draft once, never for a script deleted since (#408)", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const revise = ctx.LP.builtins.find((b) => b.id === "script-menu");
  db.docs.set(P_ITEMS("s7"), { v: 1, id: "s7", name: "P", body: "x", created: 1, updated: 1 });
  T.state.askFor = "s7"; $("revise-ask").value = "加一个暂停键";
  revise.leave();
  await settle();
  assert.equal(db.docs.get(P_ASKS("s7")).text, "加一个暂停键", "leaving the page keeps the draft");
  await T.deleteScript("s7");
  assert.equal(db.docs.has(P_ASKS("s7")), false);
  revise.leave(); revise.leave();   /* every later screen change calls every leave hook */
  await settle();
  assert.equal(db.docs.has(P_ASKS("s7")), false, "the deleted script's draft stays gone");
  /* even a stale page pointing at it cannot write it */
  T.state.askFor = "s7"; revise.leave();
  await settle();
  assert.equal(db.docs.has(P_ASKS("s7")), false);
});

test("deleteScript: the script's grants go with it; Settings can name it while it exists (#409)", async () => {
  const db = makeDB(), ctx = boot("en-US", db), T = ctx.LP.scripts._test, revoked = [];
  ctx.LP.sensorGrants = { revoke: (id) => revoked.push(id) };
  db.docs.set(P_ITEMS("s8"), { v: 1, id: "s8", name: "Tuner", body: "x", created: 1, updated: 1 });
  assert.equal(ctx.LP.scripts.exists("s8"), null, "unknown before the library is read");
  await T.listScripts();
  assert.equal(ctx.LP.scripts.nameOf("s8"), "Tuner");
  assert.equal(ctx.LP.scripts.exists("s8"), true);
  await T.deleteScript("s8");
  assert.deepEqual(revoked, ["local:s8"]);
  assert.equal(ctx.LP.scripts.exists("s8"), false);
  assert.equal(ctx.LP.scripts.exists("zz"), false, "a script not in the library is gone");
});

test("usesPad: aliases, brackets and destructuring still show the pad (#410)", () => {
  const ctx = boot("en-US"), T = ctx.LP.scripts._test;
  for (const code of ["PAD.isDown('a')", "PAD.on('press',f)", "var K=PAD; K.on('press',f)", 'PAD["on"]("release",f)',
    "var {isDown}=PAD", "const b=PAD.BUTTONS", "K.on(`press`,f)"]) assert.equal(T.usesPad(code), true, code);
  for (const code of ["", "PAD.save('k',1)", "addEventListener('keypress',f)", "PAD.sfx('tap')"]) assert.equal(T.usesPad(code), false, code);
});

/* ---------- 新建 then back with nothing written keeps nothing (#411) ---------- */

test("a new script left with no code and its default name is not stored; one with code is", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const items = () => [...db.docs.keys()].filter((k) => k.startsWith(BASE + "/items/"));
  const s = T.newScript(false);
  $("script-name").value = s.name;
  $("script-code").value = "   ";
  assert.equal(T.blankNew(s), true);
  $("script-back").onclick();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(items(), [], "the empty new script left no document");
  assert.equal(T.state.current, null);

  /* a name of its own counts as writing something */
  const named = T.newScript(false);
  $("script-name").value = "番茄";
  $("script-code").value = "";
  assert.equal(T.blankNew(named), false);

  /* code counts too, and once stored the script is no longer new */
  const s2 = T.newScript(false);
  $("script-name").value = s2.name;
  $("script-code").value = "<html>hi</html>";
  assert.equal(T.blankNew(s2), false);
  $("script-back").onclick();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(items(), [P_ITEMS(s2.id)]);
  assert.equal(s2.fresh, false);
  $("script-code").value = "";
  assert.equal(T.blankNew(s2), false, "a stored script emptied by hand is the player's to delete");
});

/* ---------- decisions.md section 128: the half that goes on, the script's past, one question ---------- */

/* an AI that answers from a list, and keeps what it was sent; a string is the answer, an object a failure after `text` */
function listAI(ctx, answers) {
  const ai = { on: () => true, err: () => "x", watch() {}, sent: [] };
  ai.ask = (o) => {
    ai.sent.push(o);
    const a = answers.shift();
    const job = Promise.resolve().then(() => {
      const text = typeof a === "string" ? a : a.text;
      if (text) o.onText && o.onText(text, text);
      if (o.onUsage) o.onUsage({ in: 1000, out: 200, cached: 0 });
      if (typeof a !== "string") throw { code: a.code };
      return text;
    });
    job.stop = () => {};
    return job;
  };
  ctx.LP.ai = ai;
  return ai;
}
const HALF = FULL.slice(0, FULL.indexOf("var n") + 4);

test("generate: an answer cut off halfway is asked for its rest once, joined and stored; the idea and the 原版 are kept", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const ai = listAI(ctx, [HALF, FULL.slice(HALF.length)]);
  T.state.idea = "一个番茄钟，大字显示剩余时间";
  T.generate();
  const s = T.state.current;
  await settle(); await settle();
  assert.equal(ai.sent.length, 2);
  const m = plain(ai.sent[1].messages);
  assert.deepEqual(m.map((x) => x.role), ["user", "assistant", "user"]);
  assert.equal(m[1].content, HALF);
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, FULL);
  const v = plain(db.docs.get(P_VERSIONS(s.id)));
  assert.equal(v.idea, "一个番茄钟，大字显示剩余时间");
  assert.deepEqual(v.list.map((x) => [x.body, x.why]), [[FULL, "orig"]]);
  assert.match($("script-hint").textContent, /写好了/);
  assert.match($("script-hint").textContent, /问了 AI 2 次，用了 2,400 token/);
});

test("generate: still cut after the second call, the half is kept and 接着写 goes on from it", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const ai = listAI(ctx, [HALF.slice(0, 40), HALF.slice(40), FULL.slice(HALF.length)]);
  T.state.idea = "一个钟";
  T.generate();
  const s = T.state.current;
  await settle(); await settle();
  assert.equal(ai.sent.length, 2, "no third call by itself");
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, HALF);
  assert.match($("script-hint").textContent, /没写完/);
  assert.equal($("script-trouble").hidden, false);
  assert.equal($("script-trouble-go").textContent, "接着写");
  T.state.idea = "别的东西";
  T.goTrouble();
  await settle(); await settle();
  assert.equal(ai.sent.length, 3);
  assert.match(ai.sent[2].messages[0].content, /我想做的是：一个钟/, "with the idea it was made from, not the one on the page now");
  assert.equal(ai.sent[2].messages[1].content, HALF);
  assert.equal(db.docs.get(P_ITEMS(s.id)).body, FULL);
  assert.equal($("script-trouble").hidden, true);
});

test("改一改 tells the AI the first idea, the asks behind this very code, and a run's error", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  ctx.lopdaWrapApp = (h) => h;
  const v2 = FULL.replace("var n=0", "var n=1"), v3 = FULL.replace("var n=0", "var n=2"), v4 = FULL.replace("var n=0", "var n=3");
  const ai = listAI(ctx, [FULL, v2, v3, v4]);
  T.state.idea = "一个会响的钟，点一下暂停，再点一下继续走";
  T.generate();
  const s = T.state.current;
  await settle(); await settle();
  const revise = async (ask) => { $("revise-ask").value = ask; T.reviseJob(); await settle(); await settle(); await settle(); };
  await revise("字大一点");
  assert.equal(s.body, v2);
  await revise("加一个暂停键");
  assert.equal(s.body, v3);
  const p = ai.sent[2].messages[0].content;
  assert.match(p, /最初的需求：\n一个会响的钟/);
  assert.match(p, /1\. 字大一点/);
  assert.ok(!p.includes("运行时还有这些问题"));
  /* back to the 原版: what was asked on the way is not part of it any more */
  assert.equal(await T.replaceBody(s, FULL, ""), true);
  $("script-code").value = FULL;
  T.runError(s.id, { msg: "Uncaught TypeError: beep is not a function @9:9" });
  await revise("换个铃声");
  const q = ai.sent[3].messages[0].content;
  assert.ok(!q.includes("字大一点") && !q.includes("加一个暂停键"));
  assert.match(q, /运行时还有这些问题[^]*TypeError: beep is not a function\n/);
  assert.deepEqual(plain(db.docs.get(P_VERSIONS(s.id))).list[0].past, ["换个铃声"]);
});

test("a run's error: one key repairs it, the version says 修好问题, and the ask draft is left alone", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  ctx.lopdaWrapApp = (h) => h;
  const fixed = FULL.replace("var n=0", "var n=5"), ai = listAI(ctx, [fixed]);
  const s = { v: 1, id: "fx", name: "Clock", body: FULL, created: 1, updated: 1 };
  T.state.current = s; $("script-code").value = FULL; $("script-name").value = "Clock";
  await T.saveAskNow("fx", "以后加个铃声");
  assert.equal(ctx.LP.scripts.canFix("fx"), false, "nothing went wrong yet");
  T.runError("other", { msg: "x" });
  T.runError("fx", { msg: "TypeError: x" });
  assert.equal(ctx.LP.scripts.canFix("fx"), true);
  ctx.LP.scripts.fix("fx");
  await settle(); await settle(); await settle();
  assert.match(ai.sent[0].messages[0].content, /看到这些问题：\n- 出错了：TypeError: x/);
  assert.equal(db.docs.get(P_ITEMS("fx")).body, fixed);
  assert.equal(plain(db.docs.get(P_VERSIONS("fx"))).list[0].why, "fix");
  assert.equal(db.docs.get(P_ASKS("fx")).text, "以后加个铃声");
  assert.equal(ctx.LP.scripts.canFix("fx"), false, "the new code has no known problem");
});

test("a short idea gets one question; no answer in form means the program is written as before", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const ai = listAI(ctx, ["{\"q\":\"\",\"a\":[]}", FULL]);
  T.state.idea = "一个番茄钟";
  T.startIdea();
  await settle(); await settle(); await settle();
  assert.equal(ai.sent.length, 2);
  assert.equal(ai.sent[0].quick, true);
  assert.ok(ai.sent[0].messages[0].content.length < 500, "the question is a small call");
  assert.match(ai.sent[1].messages[0].content, /我想做的是：一个番茄钟/);
  /* a written idea goes straight out */
  const ctx2 = boot("zh-CN", makeDB()), T2 = ctx2.LP.scripts._test, ai2 = listAI(ctx2, [FULL]);
  T2.state.idea = "接雨水的小游戏，手指左右拖水桶，漏掉三滴就结束";
  T2.startIdea();
  await settle(); await settle();
  assert.equal(ai2.sent.length, 1);
  assert.equal(T2.examples().length, 5);
  assert.ok(T2.examples().every((e) => !ctx2.LopdaTrial.vague(e)), "every example is written well enough to need no question");
});

/* ---------- decisions.md section 130: 撤销 / 重做, one door in, a second copy, a version only tried ---------- */

test("versions written in one millisecond, or after the clock went back, still have times of their own", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, late = Date.now() + 1e9;
  db.docs.set(P_VERSIONS("t1"), { v: 1, list: [{ at: late, name: "", body: "A", why: "orig" }] });
  for (const [a, b] of [["A", "B"], ["B2", "C"], ["C", "D"]]) assert.equal(await T.keepVersions("t1", a, "", b, "", "x"), true);
  const at = plain(db.docs.get(P_VERSIONS("t1"))).list.map((v) => v.at);
  assert.equal(new Set(at).size, 5); assert.deepEqual(at, [...at].sort((x, y) => y - x), "newest first");
});

test("undoTarget: back the way the code came; typed code goes back to what it was typed over", () => {
  const T = boot("zh-CN").LP.scripts._test, at = (n, body, from) => ({ at: n, body, name: "", why: "", from });
  const list = [at(4, "D", 2), at(3, "C", 2), at(2, "B", 1), at(1, "A")];
  assert.equal(T.undoTarget(list, "D").body, "B", "D was made from B; C was given up before");
  assert.equal(T.undoTarget(list, "C").body, "B");
  assert.equal(T.undoTarget(list, "B").body, "A");
  assert.equal(T.undoTarget(list, "A"), null, "nothing before the 原版");
  assert.equal(T.undoTarget(list, "typed", "B").body, "B");
  assert.equal(T.undoTarget(list, "typed").body, "D", "not known what it was typed over: the newest");
  assert.equal(T.undoTarget([], "typed"), null);
  /* a list from before the field: the one below it; a version whose origin was trimmed away too */
  assert.equal(T.undoTarget([at(2, "B"), at(1, "A")], "B").body, "A");
  assert.equal(T.undoTarget([at(9, "B", 5), at(1, "A")], "B").body, "A");
});

test("撤销 and 重做 walk the versions, keep what was typed, a name of the player's own, and the save", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const s = { v: 1, id: "u1", name: "钟", body: "ONE", created: 1, updated: 1 };
  db.docs.set(P_DATA("u1"), { v: 1, kv: { n: 7 } });
  T.state.current = s; $("script-name").value = "钟"; $("script-code").value = "ONE";
  assert.equal(await T.undo(), false, "no version yet");
  assert.equal(await T.replaceBody(s, "TWO", "大一点", "大钟"), true); $("script-name").value = "大钟"; await settle();
  assert.equal($("script-undo").disabled, false);
  $("script-code").value = "TWO typed"; s.body = "TWO typed";
  assert.equal(await T.undo(), true);
  assert.equal(s.body, "TWO", "first what was typed since goes");
  assert.equal(db.docs.get(P_ITEMS("u1")).body, "TWO");
  await settle();
  assert.equal(await T.undo(), true);
  assert.equal(s.body, "ONE"); assert.equal(s.name, "钟", "the name that came with the version goes with it");
  await settle();
  assert.equal(await T.undo(), false, "the 原版 is the end");
  assert.equal(await T.redo(), true); assert.equal(s.body, "TWO"); assert.equal(s.name, "大钟"); await settle();
  assert.equal(await T.redo(), true); assert.equal(s.body, "TWO typed", "typed code was kept as a version on the way out"); await settle();
  assert.equal(await T.redo(), false);
  assert.deepEqual(plain(db.docs.get(P_VERSIONS("u1"))).list.map((v) => v.why), ["edit", "大一点", "orig"], "walking adds no rows");
  assert.deepEqual(plain(db.docs.get(P_DATA("u1"))).kv, { n: 7 });
  /* a name given by hand stays */
  $("script-name").value = "我的钟";
  assert.equal(await T.undo(), true); assert.equal(s.body, "TWO"); assert.equal(s.name, "我的钟"); await settle();
  /* a change after 撤销 ends 重做, and its own 撤销 leads back to where it started */
  assert.equal(await T.replaceBody(s, "THREE", "加铃声"), true); await settle();
  assert.equal(await T.redo(), false);
  assert.equal(await T.undo(), true); assert.equal(s.body, "TWO");
});

test("import: a new script by default; 换掉 only from an open script, and its old code is a version first", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const items = () => [...db.docs.keys()].filter((k) => k.startsWith(BASE + "/items/")).length;
  /* from the library there is nothing to choose */
  T.openImport("scripts"); T.got("看这个：\n```html\n" + FULL + "\n```", "clock.html"); await settle(); await settle();
  assert.equal(items(), 1);
  assert.equal(T.state.current.name, "Clock"); assert.equal(T.state.current.body, FULL);
  /* from the menu of a script with code: both keys, nothing written yet */
  const s = T.state.current, NEW = FULL.replace("Clock", "Snake");
  T.openImport("script-menu"); T.got(NEW, "snake.html"); await settle();
  assert.equal(T.state.got.name, "Snake"); assert.equal(s.body, FULL); assert.equal(items(), 1);
  T.importOver(); await settle(); await settle();
  assert.equal(s.body, NEW); assert.equal(s.name, "Clock", "the script keeps its name");
  assert.deepEqual(plain(db.docs.get(P_VERSIONS(s.id))).list.map((v) => [v.body, v.why]), [[NEW, "paste"], [FULL, "orig"]]);
  /* a file with nothing in it is refused */
  T.openImport("scripts"); T.got("   ", "x.html"); await settle();
  assert.equal(items(), 1);
});

test("opening the menu and going back changes nothing: the time in the library stays; new code moves it", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, $ = ctx.LP.$;
  const doc = { v: 1, id: "t1", name: "钟", body: FULL, created: 5, updated: 5 };
  db.docs.set(P_ITEMS("t1"), doc);
  T.state.list = [plain(doc)];
  T.state.current = plain(doc); $("script-name").value = "钟"; $("script-code").value = FULL;
  $("script-back").onclick(); await settle();
  assert.equal(db.docs.get(P_ITEMS("t1")).updated, 5);
  T.state.current = plain(doc); $("script-name").value = "钟"; $("script-code").value = FULL + " ";
  $("script-back").onclick(); await settle();
  assert.ok(db.docs.get(P_ITEMS("t1")).updated > 5);
});

test("HOME is held while a script is open, not in the library or on an empty import page; ◂ never", () => {
  const ctx = boot("zh-CN"), T = ctx.LP.scripts._test, $ = ctx.LP.$, tr = ctx.LP.tr, guard = ctx.LP.leaveGuards[0];
  const VIEWS = ["scripts", "script-idea", "script-edit", "script-menu", "script-versions", "script-import"];
  const on = (v) => { VIEWS.forEach((x) => { $("v-" + x).hidden = x !== v; }); return guard("home"); };
  assert.equal(ctx.LP.leaveGuards.length, 1);
  for (const v of ["scripts", "script-idea", "script-import"]) assert.equal(on(v), null, v);
  for (const v of ["script-edit", "script-menu", "script-versions"]) { assert.equal(on(v), tr("scripts.guard"), v); assert.equal(guard("back"), null, v); }
  T.state.got = { code: FULL }; assert.equal(on("script-import"), tr("scripts.guard.paste"), "code waiting to go in");
});

test("a copy has the code and nothing else", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test;
  ctx.LP.uid = () => "copy";
  db.docs.set(P_DATA("c1"), { v: 1, kv: { n: 1 } });
  const c = await T.duplicate({ id: "c1", name: "钟", body: FULL });
  assert.notEqual(c.id, "c1"); assert.equal(c.name, "钟 副本");
  assert.equal(db.docs.get(P_ITEMS(c.id)).body, FULL);
  assert.equal(db.docs.has(P_DATA(c.id)), false); assert.equal(db.docs.has(P_VERSIONS(c.id)), false);
});

test("a version run only to try it: a copy of the save goes in and nothing comes out", async () => {
  const db = makeDB(), ctx = boot("zh-CN", db), T = ctx.LP.scripts._test, P = ctx.LP.scripts;
  T.state.tryKv = { n: 7 };
  assert.deepEqual(plain(await P.loadData("~try")), { n: 7 });
  assert.equal(await P.saveData("~try", { n: 9 }), true);
  assert.equal(await P.setSchema("~try", 3), true);
  assert.equal(await P.info("~try"), null);
  assert.equal(P.exists("~try"), false, "what it was allowed is dropped by Settings");
  assert.equal(db.docs.size, 0);
});

test("a run's error says the script's own line", () => {
  const ctx = boot("zh-CN"), T = ctx.LP.scripts._test;
  ctx.lopdaWrapApp = (h) => "a\nb\nc\n" + h;
  T.state.current = { v: 1, id: "ln", name: "x", body: FULL };
  assert.equal(ctx.LP.scripts.runError("ln", { msg: "TypeError: x", line: 8, stack: "" }), 5);
  assert.equal(ctx.LP.scripts.runError("ln", { msg: "TypeError: x", line: 2, stack: "" }), 0, "a line of the wrapper is not the script's");
  assert.equal(ctx.LP.scripts.runError("other", { msg: "TypeError: x", line: 8 }), 0);
});

test("when: today and yesterday in words", () => {
  const T = boot("zh-CN").LP.scripts._test, n = new Date();
  assert.equal(T.when(new Date(n.getFullYear(), n.getMonth(), n.getDate(), 2, 5).getTime()), "今天 02:05");
  assert.equal(T.when(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 23, 59).getTime()), "昨天 23:59");
  assert.equal(T.when(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 2, 12, 0).getTime()), "");
});
