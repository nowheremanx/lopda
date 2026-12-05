// runtime/terminal/term-commands-system.js (M5): system and apps.
//   LopdaTermCommandsSystem.register(registry, {tr, LP}) -> adds system and apps
//   system/apps read through ctx.fs (the /system and /apps projections); saves come from LP.appSaves.
// No app source, HTML or secret is printed. Frozen contract: docs/design/terminal-progress.md 11.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILE = "runtime/terminal/term-commands-system.js";
const FILES = ["runtime/terminal/term-commands-common.js", FILE];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M5 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/* the fake native read can be switched to one of the LP.appSaves.read failures */
let SAVE_READ_ERROR = null;
const LP_FAKE = {
  RUNTIME_VERSION: "9.9.9",
  I18N: { lang: "en" },
  S: { db: {}, running: null },
  appSaves: {
    read(id) {
      if (SAVE_READ_ERROR) return Promise.reject(SAVE_READ_ERROR);
      if (id !== "gomoku") return Promise.resolve(null);
      return Promise.resolve({ id: "gomoku", kv: { secret: "KV-SECRET-ZZ" }, schema: 4,
        updated: 1700000000000, bytes: 20, app: { id: "gomoku" }, exists: true });
    },
  },
};
const ctx = runScript(FILES[0], { LP: LP_FAKE });
vm.runInContext(read(FILE), ctx, { filename: FILE });
const CommandsSystem = ctx.LopdaTermCommandsSystem;
if (!CommandsSystem || typeof CommandsSystem.register !== "function") throw new Error("LopdaTermCommandsSystem.register is not exported by " + FILE);

function tr(key, vars) {
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  if (key === "term.err.option") return "unknown option: " + ((vars && vars.option) || "");
  if (key === "term.err.nofs") return "filesystem unavailable";
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
  if (key === "term.err.app") return "no such app: " + ((vars && vars.id) || "");
  if (key === "term.err.system") return "system failed: " + ((vars && vars.message) || "");
  if (key === "term.err.savecorrupt") return "damaged save: " + ((vars && vars.id) || "");
  if (key === "term.err.savenewer") return "newer save: " + ((vars && vars.id) || "");
  if (key === "term.err.saverunning") return "app running: " + ((vars && vars.id) || "");
  if (key === "term.err.savewrite") return "write failed (" + ((vars && vars.code) || "") + ")";
  if (key === "term.err.saves") return "saves unavailable";
  if (key === "term.save.nosave") return "no save for " + ((vars && vars.id) || "");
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
CommandsSystem.register(R, { tr: tr, LP: LP_FAKE });

const MANIFEST_NOTES = { id: "notes", name: "Notes", version: "1.0.0", builtin: true, permissions: [],
  html: "<!DOCTYPE html><p>SECRET-HTML-ZZ</p>" };
const MANIFEST_GOMOKU = { id: "gomoku", name: "Gomoku", version: "2.0.0", builtin: false,
  permissions: ["files"], html: "<html>SECRET-HTML-ZZ</html>" };
const INDEX = { v: 1, apps: [MANIFEST_GOMOKU, MANIFEST_NOTES] };

const INFO = "Device:         Lo-PDA\nRuntime:        9.9.9\nLanguage:       en\n";
const VERSION = "9.9.9\n";
const STORAGE = "quota: 1000000\nusage: 250000\npersisted: true\n";

function fakeFs(opts) {
  opts = opts || {};
  const store = {
    "/system/info": { type: "text", text: INFO },
    "/system/version": { type: "text", text: VERSION },
    "/system/storage": { type: "text", text: STORAGE },
    "/apps/index.json": { type: "json", value: INDEX },
    "/apps/gomoku/manifest.json": { type: "json", value: MANIFEST_GOMOKU },
    "/apps/notes/manifest.json": { type: "json", value: MANIFEST_NOTES },
  };
  const E = (code, path) => { const e = new Error(code + ": " + path); e.code = code; e.path = path; return e; };
  return {
    resolve(cwd, p) {
      const base = p.charAt(0) === "/" ? "" : cwd;
      const out = [];
      for (const seg of (base + "/" + p).split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") { out.pop(); continue; }
        out.push(seg);
      }
      return { ok: true, path: "/" + out.join("/") };
    },
    read(p) {
      if (opts.fail && opts.fail[p]) return Promise.reject(opts.fail[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type === "json") return Promise.resolve({ kind: "json", value: n.value });
      return Promise.resolve({ kind: "text", text: n.text });
    },
    stat(p) {
      if (opts.fail && opts.fail[p]) return Promise.reject(opts.fail[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      return Promise.resolve({ name: p.split("/").pop(), path: p, type: "file", size: 0, mtime: 0, readonly: true, provider: "fake" });
    },
    list(p) {
      if (p !== "/apps") return Promise.reject(E("ENOTDIR", p));
      return Promise.resolve(INDEX.apps.map((a) => ({ name: a.id, path: "/apps/" + a.id, type: "dir", size: 0, mtime: 0, readonly: true, provider: "fake" })));
    },
    write() { throw new Error("the system tests never write"); },
    exists(p) { return Promise.resolve(!!store[p]); },
  };
}
const FS = fakeFs();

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
function chunksPretty(chunks) {
  let out = "";
  for (const c of chunks) {
    if (!c) continue;
    if (c.kind === "text") out += c.text;
    else if (c.kind === "lines") out += c.lines.join("\n") + (c.lines.length ? "\n" : "");
    else if (c.kind === "json") out += JSON.stringify(c.value, null, 2);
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
function makeSession() { return { cwd: "/system", env: {}, history: [] }; }
async function run(name, argv, opts) {
  const spec = R.get(name);
  assert.ok(spec && typeof spec.execute === "function", name + " is registered");
  opts = opts || {};
  const out = writer(), err = writer();
  const c = {
    session: opts.session || makeSession(),
    registry: R,
    fs: opts.fs === undefined ? FS : opts.fs,
    stdin: null,
    stdout: out,
    stderr: err,
    signal: { aborted: false, onAbort() {}, abort() {} },
    sys: null,
  };
  const code = await spec.execute(argv, c);
  return { code: code, chunks: plain(out.chunks), out: chunksText(out.chunks),
    pretty: chunksPretty(out.chunks), lines: chunksLines(out.chunks), err: chunksText(err.chunks) };
}
const valueOf = (chunks) => {
  const j = chunks.find((c) => c.kind === "json");
  if (j) return plain(j.value);
  const t = chunks.map((c) => (c.kind === "text" ? c.text : c.kind === "lines" ? c.lines.join("\n") : "")).join("");
  return JSON.parse(t);
};

test("system and apps are registered with summaries and usage", () => {
  for (const name of ["system", "apps"]) {
    const spec = R.get(name);
    assert.ok(spec, name + " is registered");
    assert.equal(spec.summary, "term.cmd." + name + ".summary");
    assert.equal(typeof spec.usage, "string");
  }
});

test("system info, version and storage print the /system text", async () => {
  let r = await run("system", ["info"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, INFO);
  assert.match(r.out, /9\.9\.9/);

  r = await run("system", ["version"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, VERSION);

  r = await run("system", ["storage"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, STORAGE);
});

test("system status reports runtime, storage, language, cwd and the running app", async () => {
  const session = { cwd: "/saves", env: {}, history: [] };
  let r = await run("system", ["status"], { session: session });
  assert.equal(r.code, 0);
  assert.match(r.out, /runtime:\s*9\.9\.9/, "the runtime version");
  assert.match(r.out, /storage:\s*ready/, "storage is available");
  assert.match(r.out, /language:\s*en/, "the UI language");
  assert.match(r.out, /cwd:\s*\/saves/, "the session cwd");
  assert.match(r.out, /running:\s*none/, "nothing is running");

  const was = LP_FAKE.S.running;
  LP_FAKE.S.running = { id: "gomoku" };
  try {
    r = await run("system", ["status"], { session: session });
    assert.match(r.out, /running:\s*gomoku/, "the running app");
  } finally {
    LP_FAKE.S.running = was;
  }
});

test("system without a filesystem or with a bad subcommand fails clearly", async () => {
  let r = await run("system", ["info"], { fs: null });
  assert.equal(r.code, 1);
  assert.match(r.err, /filesystem unavailable/i);

  r = await run("system", []);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);

  r = await run("system", ["bogus"]);
  assert.equal(r.code, 2, "an unknown subcommand is usage");

  const e = new Error("EIO: the device answered badly");
  e.code = "EIO";
  e.path = "/system/info";
  r = await run("system", ["info"], { fs: fakeFs({ fail: { "/system/info": e } }) });
  assert.equal(r.code, 1);
  assert.match(r.err, /EIO/);
  assert.match(r.err, /\/system\/info/);
});

test("apps list prints the id, name, version and whether builtin or installed", async () => {
  const r = await run("apps", ["list"]);
  assert.equal(r.code, 0);
  const lines = r.lines.filter((l) => !/^$/.test(l));
  const gomoku = lines.find((l) => l.includes("gomoku"));
  const notes = lines.find((l) => l.includes("notes"));
  assert.ok(gomoku, "gomoku is listed: " + JSON.stringify(lines));
  assert.ok(gomoku.includes("Gomoku") && gomoku.includes("2.0.0"), "its name and version: " + gomoku);
  assert.match(gomoku, /installed/, "an installed app says so");
  assert.ok(notes, "notes is listed");
  assert.ok(notes.includes("Notes") && notes.includes("1.0.0"), "the built-in's name and version: " + notes);
  assert.match(notes, /builtin/, "a built-in says so");
});

test("apps list --json is the apps array, not the wrapper document", async () => {
  const r = await run("apps", ["list", "--json"]);
  assert.equal(r.code, 0);
  const list = valueOf(r.chunks);
  assert.ok(Array.isArray(list), "a JSON array: " + JSON.stringify(list));
  assert.deepEqual(list.map((a) => a.id).sort(), ["gomoku", "notes"]);
});

test("apps info and inspect show the manifest fields and never the source", async () => {
  let r = await run("apps", ["info", "gomoku"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("gomoku") && r.out.includes("Gomoku") && r.out.includes("2.0.0"));
  assert.match(r.out, /installed/, "the app kind");
  assert.ok(r.out.includes("files"), "the permissions");
  assert.equal(r.out.includes("SECRET-HTML-ZZ"), false, "no HTML in info");

  r = await run("apps", ["inspect", "gomoku"]);
  assert.equal(r.code, 0);
  const manifest = valueOf(r.chunks);
  assert.equal(manifest.id, "gomoku");
  assert.equal(manifest.name, "Gomoku");
  assert.equal(manifest.version, "2.0.0");
  assert.equal(manifest.builtin, false);
  assert.deepEqual(manifest.permissions, ["files"]);
  assert.equal("html" in manifest, false, "inspect has no html field");
  assert.equal(JSON.stringify(manifest).includes("SECRET-HTML-ZZ"), false, "inspect does not leak source");

  r = await run("apps", ["info", "no-such-app"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /no such app/i);
  assert.ok(r.err.includes("no-such-app"));
});

test("apps saves reads the save metadata, or says there is no save", async () => {
  let r = await run("apps", ["saves", "gomoku"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("gomoku"));
  assert.match(r.out, /schema:\s*4/i);
  assert.match(r.out, /updated:\s*1700000000000/);
  assert.match(r.out, /bytes:\s*20/);
  assert.equal(r.out.includes("KV-SECRET-ZZ"), false, "only metadata, never the save data");

  r = await run("apps", ["saves", "notes"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /no save/i);
});

test("apps list --json | json get 0.id returns the first id through the real json command", async () => {
  const order = [
    "runtime/terminal/term-registry.js",
    "runtime/terminal/term-commands-common.js",
    "runtime/terminal/term-commands-system.js",
    "runtime/terminal/term-commands-json.js",
    "runtime/terminal/term-stream.js",
    "runtime/terminal/term-lexer.js",
    "runtime/terminal/term-parser.js",
    "runtime/terminal/term-exec.js",
    "runtime/terminal/term-engine.js",
  ];
  for (const f of order) read(f);
  const c = runScript(order[0], { LP: LP_FAKE });
  for (const f of order.slice(1)) vm.runInContext(read(f), c, { filename: f });
  const reg = c.LopdaTermRegistry.create();
  c.LopdaTermCommandsSystem.register(reg, { tr: tr, LP: LP_FAKE });
  c.LopdaTermCommandsJson.register(reg, { tr: tr });
  const engine = c.LopdaTermEngine.create({ registry: reg, session: { cwd: "/", env: {}, history: [] }, fs: FS, sys: null, tr: tr });
  const out = writer(), err = writer();
  const result = plain(await engine.run("apps list --json | json get 0.id", { out, err, clear() {} }));
  assert.deepEqual(result, { code: 0, aborted: false });
  const j = out.chunks.find((ch) => ch.kind === "json");
  assert.ok(j, "json get emits a json chunk: " + JSON.stringify(out.chunks));
  assert.equal(j.value, "gomoku", "the first id after the sort (gomoku < notes)");
  assert.equal(err.chunks.length, 0);
});

test("apps saves maps each native read failure to its own message", async () => {
  /* a missing document is not an error: it prints the no-save line */
  let r = await run("apps", ["saves", "kana"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /no save/i);

  const cases = [
    ["corrupt", /damaged save/i],
    ["newer", /newer save/i],
    ["running", /app running/i],
    ["readfail", /saves unavailable/i],
    ["weird", /saves unavailable/i],
    ["nodb", /saves unavailable/i],
  ];
  try {
    for (const [code, needle] of cases) {
      SAVE_READ_ERROR = { code: code };
      r = await run("apps", ["saves", "gomoku"]);
      assert.equal(r.code, 1, code + " is a failure");
      assert.match(r.err, needle, code + " has its own message");
      assert.equal(r.err.includes("write failed"), false, code + " is not the write message");
      if (code === "corrupt" || code === "newer" || code === "running") {
        assert.ok(r.err.includes("gomoku"), code + " names the app");
      }
    }
  } finally {
    SAVE_READ_ERROR = null;
  }
});
