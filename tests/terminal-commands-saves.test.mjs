// runtime/terminal/term-commands-saves.js (M5): saves list/info/inspect/export and the editing
// working copy (edit, get, set, unset, diff, commit, rollback).
//   LopdaTermCommandsSaves.register(registry, {tr, LP}) -> adds the saves command
//   LP.appSaves.{list,read,write}, LP.saveBlob; state in ctx.session.savesEdit
// The only native write is `commit --yes` through LP.appSaves.write. Frozen contract:
// docs/design/terminal-progress.md 11.3, 11.2 and 4.4.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = ["runtime/terminal/term-commands-common.js", "runtime/terminal/term-commands-saves.js"];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M5 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}

/* ---------- mutable fake native API ---------- */
const STATE = {
  docs: {}, list: [], listError: null, readError: null,
  writeResult: null, writeCalls: [], nextUpdated: 200,
  blobError: null, blobs: [],
};
const LP = {
  RUNTIME_VERSION: "9.9.9",
  I18N: { lang: "en" },
  S: { db: {}, running: null },
  appSaves: {
    list() { return STATE.listError ? Promise.reject(STATE.listError) : Promise.resolve(STATE.list); },
    read(id) { if (STATE.readError) return Promise.reject(STATE.readError); return Promise.resolve(STATE.docs[id] || null); },
    write(id, kv, opts) {
      STATE.writeCalls.push({ id: id, kv: JSON.parse(JSON.stringify(kv)), opts: opts ? JSON.parse(JSON.stringify(opts)) : null });
      if (STATE.writeResult) return Promise.resolve(STATE.writeResult);
      return Promise.resolve({ ok: true, updated: STATE.nextUpdated, bytes: JSON.stringify(kv).length, schema: null });
    },
  },
  saveBlob(blob, name) {
    STATE.blobs.push({ blob: blob, name: name });
    return STATE.blobError ? Promise.reject(STATE.blobError) : Promise.resolve(true);
  },
};

class FakeBlob {
  constructor(parts, opts) {
    this.parts = parts || [];
    this.type = opts && opts.type;
    this.text = this.parts.map((p) => String(p)).join("");
  }
}

const ctx = runScript(FILES[0], { LP: LP, Blob: FakeBlob });
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });
const CommandsSaves = ctx.LopdaTermCommandsSaves;
if (!CommandsSaves || typeof CommandsSaves.register !== "function") throw new Error("LopdaTermCommandsSaves.register is not exported by " + FILES[1]);

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function tr(key, vars) {
  const v = vars || {};
  if (key === "term.err.usage") return "usage: " + (v.usage || "");
  if (key === "term.err.option") return "unknown option: " + (v.option || "");
  if (key === "term.err.jsonpath") return "no such value: " + (v.path || "");
  if (key === "term.err.saveedit") return "no save being edited";
  if (key === "term.err.savemissing") return "no save for " + (v.id || "");
  if (key === "term.err.savecorrupt") return "damaged save: " + (v.id || "");
  if (key === "term.err.savenewer") return "newer save: " + (v.id || "");
  if (key === "term.err.saverunning") return "app running: " + (v.id || "");
  if (key === "term.err.savestale") return "stale save: " + (v.id || "");
  if (key === "term.err.savetobig") return "save too big";
  if (key === "term.err.savewrite") return "write failed (" + (v.code || "") + ")";
  if (key === "term.err.saveinvalid") return "save must be an object";
  if (key === "term.err.saves") return "saves unavailable";
  if (key === "term.err.export") return "export failed: " + (v.code || "");
  if (key === "term.save.warning") return "SAVE WARNING";
  if (key === "term.save.nochanges") return "no changes";
  if (key === "term.save.committed") return "committed " + (v.id || "") + " " + (v.bytes || "");
  if (key === "term.save.rolledback") return "rolled back " + (v.id || "");
  if (key === "term.save.nosave") return "no save for " + (v.id || "");
  if (key === "term.save.exported") return "exported " + (v.name || "");
  if (key === "term.save.set") return "set " + (v.path || "");
  if (key === "term.save.unset") return "removed " + (v.path || "");
  return "[" + key + "]";
}

function registry() {
  const map = {};
  return {
    add(spec) { map[spec.name] = spec; return spec; },
    get(name) { return map[name] || null; },
    list() { return Object.keys(map).map((n) => map[n]); },
    names() { return Object.keys(map); },
  };
}
const R = registry();
CommandsSaves.register(R, { tr: tr, LP: LP });

const FS = {
  writes: 0,
  resolve(cwd, p) { return { ok: true, path: p }; },
  read() { return Promise.reject({ code: "ENOENT" }); },
  write() { FS.writes++; return Promise.reject({ code: "EACCES" }); },
};

function chunksText(chunks) {
  let out = "";
  for (const c of chunks) {
    if (!c) continue;
    if (c.kind === "text") out += c.text;
    else if (c.kind === "lines") out += c.lines.join("\n") + (c.lines.length ? "\n" : "");
    else if (c.kind === "json") out += JSON.stringify(c.value);
  }
  return out;
}
function chunksLines(chunks) {
  const out = [];
  for (const c of chunks) {
    if (!c) continue;
    if (c.kind === "lines") out.push(...c.lines);
    else if (c.kind === "text") {
      const parts = c.text.split("\n");
      if (parts.length && parts[parts.length - 1] === "") parts.pop();
      out.push(...parts);
    } else if (c.kind === "json") out.push(JSON.stringify(c.value));
  }
  return out;
}
function writer() {
  const chunks = [];
  return { chunks, write(c) { chunks.push(c); return Promise.resolve(); }, close() { return Promise.resolve(); } };
}
async function run(argv, session) {
  const spec = R.get("saves");
  assert.ok(spec && typeof spec.execute === "function", "saves is registered");
  const out = writer(), err = writer();
  const c = {
    session: session || { cwd: "/", env: {}, history: [] },
    registry: R,
    fs: FS,
    stdin: null,
    stdout: out,
    stderr: err,
    signal: { aborted: false, onAbort() {}, abort() {} },
    sys: null,
    LP: LP,
  };
  const code = await spec.execute(argv, c);
  return { code: code, chunks: plain(out.chunks), out: chunksText(out.chunks), lines: chunksLines(out.chunks), err: chunksText(err.chunks), session: c.session };
}
const jsonValue = (chunks) => {
  const j = chunks.find((c) => c.kind === "json");
  if (j) return plain(j.value);
  return JSON.parse(chunksText(chunks));
};

const KV = { player: { money: 10, items: [{ name: "a" }, { name: "b" }] }, name: "M5", flag: true };
function saveDoc(id, kv, updated, schema) {
  return { id: id, kv: JSON.parse(JSON.stringify(kv)), schema: schema == null ? 2 : schema, updated: updated == null ? 100 : updated,
    bytes: JSON.stringify(kv).length, app: { id: id }, exists: true };
}
function reset() {
  STATE.docs = {};
  STATE.list = [];
  STATE.listError = null;
  STATE.readError = null;
  STATE.writeResult = null;
  STATE.writeCalls = [];
  STATE.nextUpdated = 200;
  STATE.blobError = null;
  STATE.blobs = [];
  FS.writes = 0;
}
const ID = "gomoku";

test("saves is registered with a summary and usage, and refuses without an edit", async () => {
  reset();
  const spec = R.get("saves");
  assert.ok(spec, "saves is registered");
  assert.equal(spec.summary, "term.cmd.saves.summary");
  assert.equal(typeof spec.usage, "string");
  for (const argv of [["get", "a"], ["set", "a", "1"], ["unset", "a"], ["diff"], ["commit"], ["commit", "--yes"], ["rollback"]]) {
    const r = await run(argv);
    assert.equal(r.code, 1, JSON.stringify(argv) + " needs an edit");
    assert.match(r.err, /no save being edited/i, JSON.stringify(argv));
  }
});

test("saves list prints the rows and --json is the list array", async () => {
  reset();
  STATE.list = [{ id: "gomoku", name: "Gomoku", size: 20, updated: 100, schema: 2, bad: null },
    { id: "kana", name: "Kana", size: 30, updated: 90, schema: null, bad: "corrupt" }];
  let r = await run(["list"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("gomoku") && r.out.includes("Gomoku"));
  assert.ok(r.out.includes("kana") && r.out.includes("Kana"));
  assert.match(r.out, /corrupt/, "a damaged save is marked");

  r = await run(["list", "--json"]);
  assert.equal(r.code, 0);
  assert.deepEqual(jsonValue(r.chunks), STATE.list, "--json is the array of rows");
});

test("saves info is metadata and saves inspect is the whole document", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  let r = await run(["info", ID]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes(ID));
  assert.match(r.out, /schema:\s*2/);
  assert.match(r.out, /updated:\s*100/);
  assert.match(r.out, /bytes:\s*\d+/);
  assert.equal(r.out.includes("M5"), false, "metadata only, no kv");

  r = await run(["inspect", ID]);
  assert.equal(r.code, 0);
  const doc = jsonValue(r.chunks);
  assert.equal(doc.v, 1);
  assert.deepEqual(doc.kv, KV);
  assert.equal(doc.schema, 2);
  assert.equal(doc.updated, 100);
  assert.equal(doc.bytes, STATE.docs[ID].bytes);
  assert.equal(doc.app.id, ID);
  assert.equal("html" in doc, false, "no app source in the document");
});

test("saves info/inspect/edit map a missing, corrupt or newer save to its own message", async () => {
  reset();
  let r = await run(["info", "no-such"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /no save/i);
  assert.ok(r.err.includes("no-such"));

  for (const [code, needle] of [["corrupt", /damaged save/i], ["newer", /newer save/i]]) {
    STATE.readError = { code: code };
    r = await run(["inspect", ID]);
    assert.equal(r.code, 1, code);
    assert.match(r.err, needle, code);
    assert.match(r.err, new RegExp(code === "corrupt" ? "damaged" : "newer"), code);
  }
  STATE.readError = null;

  STATE.listError = { code: "nodb" };
  r = await run(["list"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /saves unavailable|nodb/i);
});

test("saves edit loads base and working, and a second edit replaces the first", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  let r = await run(["edit", ID], s);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes(ID));
  const ed = s.savesEdit;
  assert.ok(ed, "the session keeps the edit");
  assert.equal(ed.id, ID);
  assert.equal(ed.updated, 100);
  assert.deepEqual(plain(ed.base), KV);
  assert.deepEqual(plain(ed.working), KV);

  STATE.docs.kana = saveDoc("kana", { score: 1 });
  r = await run(["edit", "kana"], s);
  assert.equal(r.code, 0);
  assert.equal(s.savesEdit.id, "kana", "a second edit replaces the first");
  assert.deepEqual(plain(s.savesEdit.base), { score: 1 });
});

test("saves get/set/unset use dot and bracket paths; set parses JSON or a bare string", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);

  let r = await run(["get", "player.money"], s);
  assert.equal(r.code, 0);
  assert.equal(jsonValue(r.chunks), 10, "a number is a json chunk");

  r = await run(["get", "player.items[1].name"], s);
  assert.equal(r.code, 0);
  assert.equal(jsonValue(r.chunks), "b");

  r = await run(["get", "nope"], s);
  assert.equal(r.code, 1);
  assert.match(r.err, /no such value/i);

  r = await run(["set", "player.money", "25"], s);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("player.money"));
  assert.equal(s.savesEdit.working.player.money, 25);
  assert.equal(s.savesEdit.base.player.money, 10, "the base is untouched");

  r = await run(["set", "name", "hello"], s);
  assert.equal(r.code, 0);
  assert.equal(s.savesEdit.working.name, "hello", "a bare string is a string");

  r = await run(["set", "player.items[0].name", "z"], s);
  assert.equal(r.code, 0);
  assert.equal(s.savesEdit.working.player.items[0].name, "z");

  r = await run(["set", "no.such.path", "1"], s);
  assert.equal(r.code, 1, "v1 does not create keys");
  assert.match(r.err, /no such value/i);

  r = await run(["unset", "flag"], s);
  assert.equal(r.code, 0);
  assert.equal("flag" in s.savesEdit.working, false);

  r = await run(["unset", "player.items[0]"], s);
  assert.equal(r.code, 0);
  assert.deepEqual(plain(s.savesEdit.working.player.items), [{ name: "b" }], "an array index splices");

  r = await run(["unset", "nope"], s);
  assert.equal(r.code, 1);
  assert.match(r.err, /no such value/i);

  r = await run(["get", "player.items[0].name"], s);
  assert.equal(jsonValue(r.chunks), "b", "the array really shifted");
});

test("saves diff shows the change; commit prints the diff and warning but never writes", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);
  await run(["set", "player.money", "25"], s);

  let r = await run(["diff"], s);
  assert.equal(r.code, 0);
  assert.match(r.out, /money/, "the diff mentions the key");
  assert.ok(r.out.includes("10") && r.out.includes("25"), "both values");
  assert.ok(/^[-+]/m.test(r.out), "a diff has - and + lines");

  const before = JSON.stringify(STATE.docs[ID]);
  r = await run(["commit"], s);
  assert.equal(r.code, 0);
  assert.match(r.out, /SAVE WARNING|warning/i, "the warning is printed");
  assert.ok(r.out.includes("25"), "with the pending diff");
  assert.equal(STATE.writeCalls.length, 0, "commit alone never writes");
  assert.equal(JSON.stringify(STATE.docs[ID]), before, "and the document is untouched");

  r = await run(["edit", ID], s);  /* a clean copy */
  r = await run(["commit"], s);
  assert.match(r.out, /no changes/i, "an unchanged save says so");
});

test("saves commit --yes writes the working copy and moves base and updated", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);
  await run(["set", "player.money", "25"], s);
  await run(["unset", "flag"], s);

  const r = await run(["commit", "--yes"], s);
  assert.equal(r.code, 0);
  assert.equal(STATE.writeCalls.length, 1, "exactly one native write");
  const call = STATE.writeCalls[0];
  assert.equal(call.id, ID);
  assert.deepEqual(call.kv, plain(s.savesEdit.working), "the working copy is written");
  assert.deepEqual(call.opts, { expectedUpdated: 100 }, "the edit's updated guards the write");
  assert.equal("schema" in call.opts, false, "the stored schema is left to the native API");
  assert.equal("app" in call.opts, false, "the stored app snapshot is left to the native API");
  assert.match(r.out, /committed/);
  assert.ok(r.out.includes(String(JSON.stringify(call.kv).length)), "the committed size is printed");

  assert.deepEqual(plain(s.savesEdit.base), plain(s.savesEdit.working), "base catches up with the commit");
  assert.equal(s.savesEdit.updated, 200, "the edit moves to the new updated");

  const again = await run(["commit"], s);
  assert.match(again.out, /no changes/i, "nothing left to commit");
  assert.equal(STATE.writeCalls.length, 1);

  await run(["set", "player.money", "30"], s);
  const rb = await run(["rollback"], s);
  assert.equal(rb.code, 0);
  assert.match(rb.out, /rolled back/);
  assert.equal(s.savesEdit.working.player.money, 25, "rollback restores the committed base");
});

test("saves commit --yes maps every native refusal and keeps the working copy", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);
  await run(["set", "player.money", "40"], s);

  const cases = [["running", /app running/i], ["stale", /stale save/i], ["too_big", /too big/i],
    ["writefail", /write failed/i], ["missing", /no save/i], ["nodb", /saves unavailable/i]];
  for (const [code, needle] of cases) {
    STATE.writeResult = { ok: false, code: code };
    const r = await run(["commit", "--yes"], s);
    assert.equal(r.code, 1, code);
    assert.match(r.err, needle, code);
    assert.equal(s.savesEdit.working.player.money, 40, code + " leaves the working copy");
    assert.equal(s.savesEdit.base.player.money, 10, code + " leaves the base");
    assert.equal(s.savesEdit.updated, 100, code + " leaves updated");
  }
  const still = await run(["get", "player.money"], s);
  assert.equal(jsonValue(still.chunks), 40, "the pending value is still there");
});

test("saves export hands LP.saveBlob a re-importable document with the frozen name", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const r = await run(["export", ID]);
  assert.equal(r.code, 0);
  assert.equal(STATE.blobs.length, 1);
  const { blob, name } = STATE.blobs[0];
  assert.equal(name, "lopda-save-" + ID + ".json", "the frozen filename");
  assert.match(r.out, /exported/);
  assert.ok(r.out.includes(name));
  const doc = JSON.parse(blob.text);
  assert.equal(doc.v, 1);
  assert.deepEqual(doc.kv, KV);
  assert.equal(doc.schema, 2);
  assert.equal(doc.updated, 100);
  assert.equal(doc.bytes, STATE.docs[ID].bytes);
  assert.equal(doc.app.id, ID);
  assert.equal("html" in doc, false, "no app source in an exported save");

  STATE.blobError = { code: "declined" };
  const bad = await run(["export", ID]);
  assert.equal(bad.code, 1);
  assert.match(bad.err, /export failed/i);
  assert.match(bad.err, /declined/);
});

test("saves never writes through the filesystem", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  for (const argv of [["list"], ["info", ID], ["inspect", ID], ["export", ID], ["edit", ID], ["get", "player.money"], ["diff"], ["commit"], ["commit", "--yes"], ["rollback"]]) {
    await run(argv, s);
  }
  assert.equal(FS.writes, 0, "only LP.appSaves.write may change a save");
});

test("saves commit --yes with no changes prints no changes and writes nothing", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);
  await run(["set", "player.money", "25"], s);

  let r = await run(["commit", "--yes"], s);
  assert.equal(r.code, 0, "the first commit succeeds");
  assert.equal(STATE.writeCalls.length, 1);
  assert.equal(s.savesEdit.updated, 200);

  /* if a second write slipped through it would move to this timestamp */
  STATE.nextUpdated = 999;
  const writes = STATE.writeCalls.length;
  r = await run(["commit", "--yes"], s);
  assert.equal(r.code, 0, "a no-change commit is not an error");
  assert.match(r.out, /no changes/i, "it says there is nothing to commit");
  assert.equal(r.out.includes("committed"), false, "and claims no new commit");
  assert.equal(STATE.writeCalls.length, writes, "no native write is made");
  assert.equal(s.savesEdit.updated, 200, "the edit's timestamp did not move");
});

test("saves get/set/unset refuse prototype keys and array meta keys", async () => {
  reset();
  STATE.docs[ID] = saveDoc(ID, KV);
  const s = { cwd: "/", env: {}, history: [] };
  await run(["edit", ID], s);

  const paths = ["__proto__", "prototype", "constructor",
    "player.__proto__", "player.constructor", "player.prototype",
    "player.items.length", "player.items.map", "player.items[0].__proto__"];
  for (const path of paths) {
    for (const argv of [["get", path], ["set", path, "1"], ["unset", path]]) {
      const r = await run(argv, s);
      assert.equal(r.code, 1, JSON.stringify(argv) + " is refused");
      assert.match(r.err, /no such value/i, JSON.stringify(argv));
    }
  }

  assert.deepEqual(plain(s.savesEdit.working), KV, "the working copy was never touched");
  assert.equal(s.savesEdit.working.player.items.length, 2, "the array keeps its size");
  assert.equal(Object.prototype.polluted, undefined, "no prototype pollution");
});
