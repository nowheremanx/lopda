// runtime/terminal/term-commands-fs.js (M3): pwd, cd, ls, cat, stat, file and tree, run directly
// against a fake virtual filesystem and the frozen command context.
//   LopdaTermCommandsFs.register(registry, {tr}) -> adds the seven specs
//   spec.execute(argv, ctx) -> Promise<exit code>; argv excludes the command name
//   ctx = {session:{cwd, env, clear}, registry, fs, stdin, stdout, stderr, signal, sys}
// Exit codes: 0 ok, 1 general/filesystem error, 2 usage. Errors use term.err.fs, usage term.err.usage.
// Frozen contract: docs/design/terminal-progress.md 9.2 / 9.3 and 4.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = ["runtime/terminal/term-registry.js", "runtime/terminal/term-commands-fs.js"];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M3 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const ctx = runScript(FILES[0], {});
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });
const CommandsFs = ctx.LopdaTermCommandsFs;
if (!CommandsFs || typeof CommandsFs.register !== "function") throw new Error("LopdaTermCommandsFs.register is not exported by " + FILES[1]);

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function tr(key, vars) {
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  if (key === "term.err.failed") return "failed: " + ((vars && vars.name) || "") + ": " + ((vars && vars.message) || "");
  return "[" + key + "]";
}

const R = ctx.LopdaTermRegistry.create();
CommandsFs.register(R, { tr });

const TREE = {
  "/": { type: "dir" },
  "/system": { type: "dir" },
  "/system/info": { type: "file", text: "Device: Lo-PDA\nRuntime: 9.9.9\n" },
  "/system/version": { type: "file", text: "9.9.9\n" },
  "/system/config.json": { type: "file", text: '{"runtime":"9.9.9","lang":"en"}' },
  "/system/storage": { type: "file", text: "quota 1 MB\n" },
  "/notes.md": { type: "file", text: "hello note" },
  "/a.txt": { type: "file", text: "one\n" },
  "/b.txt": { type: "file", text: "two\n" },
  "/dir": { type: "dir" },
  "/dir/a.txt": { type: "file", text: "A" },
  "/dir/sub": { type: "dir" },
  "/dir/sub/b.txt": { type: "file", text: "B" },
};

/* A fake VFS: absolute paths, the frozen error codes, and a record of what the commands asked for. */
function fakeFs(tree, opts) {
  opts = opts || {};
  const store = Object.assign({}, tree);
  const fail = opts.fail || {};
  const calls = { read: [], stat: [], list: [] };
  const E = (code, path) => { const e = new Error(code + ": " + path); e.code = code; return e; };
  function resolve(cwd, p) {
    if (typeof p !== "string") return { ok: false, code: "EINVAL", message: "path must be a string" };
    if (p.indexOf("\0") >= 0) return { ok: false, code: "EINVAL", message: "NUL in path" };
    if (p.length > 1024) return { ok: false, code: "EINVAL", message: "path too long" };
    const base = p.charAt(0) === "/" ? "" : cwd;
    const out = [];
    for (const seg of (base + "/" + p).split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") { out.pop(); continue; }
      out.push(seg);
    }
    return { ok: true, path: "/" + out.join("/") };
  }
  function entry(p, n) {
    return { name: p === "/" ? "/" : p.split("/").pop(), path: p, type: n.type,
      size: n.type === "file" ? String(n.text == null ? "" : n.text).length : 0,
      mtime: 1700000000000, readonly: false, provider: "fake" };
  }
  const fs = {
    calls: calls,
    resolve: resolve,
    stat: function (p) {
      calls.stat.push(p);
      if (fail.stat && fail.stat[p]) return Promise.reject(fail.stat[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      return Promise.resolve(entry(p, n));
    },
    list: function (p) {
      calls.list.push(p);
      if (fail.list && fail.list[p]) return Promise.reject(fail.list[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type !== "dir") return Promise.reject(E("ENOTDIR", p));
      const prefix = p === "/" ? "/" : p + "/";
      const names = {};
      for (const k of Object.keys(store)) {
        if (k === p || k.indexOf(prefix) !== 0) continue;
        const name = k.slice(prefix.length).split("/")[0];
        if (name) names[name] = true;
      }
      return Promise.resolve(Object.keys(names).sort().map((name) => entry(prefix + name, store[prefix + name])));
    },
    read: function (p) {
      calls.read.push(p);
      if (fail.read && fail.read[p]) return Promise.reject(fail.read[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type !== "file") return Promise.reject(E("EISDIR", p));
      const text = n.text == null ? "" : n.text;
      /* the VFS hands JSON files back as a json chunk (providers, docs/design/terminal-progress.md 9.5) */
      if (/\.json$/.test(p)) {
        try { return Promise.resolve({ kind: "json", value: JSON.parse(text) }); }
        catch (e) { return Promise.resolve({ kind: "text", text: text }); }
      }
      return Promise.resolve({ kind: "text", text: text });
    },
    exists: function (p) { return Promise.resolve(!!store[p]); },
    write: function () { return Promise.reject(E("EACCES", "/")); },
    remove: function () { return Promise.reject(E("EACCES", "/")); },
    mkdir: function () { return Promise.reject(E("EACCES", "/")); },
  };
  return fs;
}
const FS = fakeFs(TREE);

function chunkText(chunk) {
  if (!chunk) return "";
  if (chunk.kind === "text") return chunk.text;
  if (chunk.kind === "lines") return chunk.lines.join("\n") + "\n";
  if (chunk.kind === "json") return JSON.stringify(chunk.value);
  return "";
}
function writer(list) {
  return { write: function (c) { list.push(c); return Promise.resolve(); }, close: function () { return Promise.resolve(); } };
}
async function run(name, argv, opts) {
  opts = opts || {};
  const spec = R.get(name);
  assert.ok(spec && typeof spec.execute === "function", name + " is registered");
  const out = [], err = [];
  const session = { cwd: opts.cwd || "/", env: {}, cleared: 0, clear: function () { this.cleared++; } };
  const fs = opts.fs || FS;
  const ctx2 = {
    session: session, registry: R, fs: fs, stdin: null,
    stdout: writer(out), stderr: writer(err),
    signal: { aborted: false, onAbort: function () {}, abort: function () {} }, sys: null,
  };
  const code = await spec.execute(argv, ctx2);
  return {
    code: code, cwd: session.cwd,
    out: out.map(chunkText).join(""), err: err.map(chunkText).join(""),
    chunks: plain(out), outChunks: plain(out),
  };
}
const words = (s) => s.trim().split(/\s+/).filter(Boolean);
/* ls shows a directory with a trailing slash; the names are what matter, not the decoration */
const listing = (s) => words(s).map((x) => x.replace(/\/$/, "")).sort();

test("register adds pwd, cd, ls, cat, stat, file and tree with a summary and usage", () => {
  const names = ["pwd", "cd", "ls", "cat", "stat", "file", "tree"];
  const listed = R.names ? R.names() : R.list().map((s) => s.name);
  for (const name of names) {
    assert.ok(listed.includes(name), name + " is registered");
    const spec = R.get(name);
    assert.equal(spec.summary, "term.cmd." + name + ".summary", name + " summary key");
    assert.equal(typeof spec.usage, "string", name + " usage");
    assert.ok(spec.usage.length > 0, name + " usage is not empty");
    assert.equal(typeof spec.execute, "function", name + ".execute");
  }
});

test("pwd prints the current directory", async () => {
  let r = await run("pwd", []);
  assert.equal(r.code, 0);
  assert.equal(r.out, "/\n");

  r = await run("pwd", [], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.equal(r.out, "/system\n");
  assert.equal(r.err, "");
});

test("cd changes the session's directory, relative paths included", async () => {
  let r = await run("cd", ["/system"]);
  assert.equal(r.code, 0);
  assert.equal(r.cwd, "/system");
  assert.equal(r.out, "");
  assert.equal(r.err, "");

  r = await run("cd", ["dir"], { cwd: "/" });
  assert.equal(r.code, 0);
  assert.equal(r.cwd, "/dir");

  r = await run("cd", [".."], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.equal(r.cwd, "/");

  r = await run("cd", ["../../.."], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.equal(r.cwd, "/", ".. never climbs above the root");

  /* no argument goes home, as a shell does */
  r = await run("cd", [], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.equal(r.cwd, "/");
});

test("cd refuses a missing path or a file and leaves the cwd alone", async () => {
  let r = await run("cd", ["/nope"], { cwd: "/system" });
  assert.equal(r.code, 1);
  assert.equal(r.cwd, "/system", "the cwd did not move");
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);

  r = await run("cd", ["/system/version"], { cwd: "/" });
  assert.equal(r.code, 1);
  assert.equal(r.cwd, "/");
  assert.match(r.err, /ENOTDIR/);
  assert.match(r.err, /\/system\/version/);
});

test("ls lists a directory, by default the cwd", async () => {
  let r = await run("ls", ["/system"]);
  assert.equal(r.code, 0);
  assert.deepEqual(listing(r.out), ["config.json", "info", "storage", "version"]);

  r = await run("ls", [], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.deepEqual(listing(r.out), ["config.json", "info", "storage", "version"]);

  r = await run("ls", ["/dir"]);
  assert.equal(r.code, 0);
  assert.deepEqual(listing(r.out), ["a.txt", "sub"]);

  r = await run("ls", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);
});

test("cat prints a text file as text, without adding a newline", async () => {
  let r = await run("cat", ["/system/version"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "9.9.9\n");
  assert.equal(r.outChunks[0].kind, "text");

  r = await run("cat", ["/notes.md"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "hello note", "a file without a final newline is printed exactly");
  assert.equal(r.err, "");
});

test("cat prints a JSON file as a json chunk", async () => {
  const r = await run("cat", ["/system/config.json"]);
  assert.equal(r.code, 0);
  assert.equal(r.outChunks.length, 1);
  assert.equal(r.outChunks[0].kind, "json", "JSON is a structured chunk, not text");
  assert.deepEqual(plain(r.outChunks[0].value), { runtime: "9.9.9", lang: "en" });
});

test("cat concatenates several files in order", async () => {
  const r = await run("cat", ["/a.txt", "/b.txt"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "one\ntwo\n");
  assert.deepEqual(FS.calls.read.slice(-2), ["/a.txt", "/b.txt"]);
});

test("cat resolves a relative path against the session cwd", async () => {
  const r = await run("cat", ["version"], { cwd: "/system" });
  assert.equal(r.code, 0);
  assert.equal(r.out, "9.9.9\n");
  assert.equal(FS.calls.read[FS.calls.read.length - 1], "/system/version");
});

test("cat refuses a directory, a missing file and an empty argument list", async () => {
  let r = await run("cat", ["/system"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /EISDIR/);
  assert.match(r.err, /\/system/);

  r = await run("cat", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);

  r = await run("cat", []);
  assert.equal(r.code, 2, "no file is a usage error");
  assert.match(r.err, /usage/i);
  assert.match(r.err, /cat/);
});

test("cat reports a provider failure with its code, not as a missing file", async () => {
  const io = { "/system/version": { code: "EIO", message: "the device answered badly" } };
  const r = await run("cat", ["/system/version"], { fs: fakeFs(TREE, { fail: { read: io } }) });
  assert.equal(r.code, 1);
  assert.match(r.err, /EIO/);
  assert.match(r.err, /\/system\/version/);
  assert.doesNotMatch(r.err, /ENOENT/);
});

test("stat describes a file and a directory", async () => {
  let r = await run("stat", ["/system/version"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /version/, "the name is in the report");
  assert.match(r.out, /file/i, "the type is in the report");
  assert.equal(r.err, "");

  r = await run("stat", ["/system"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /dir/i, "a directory says so");

  r = await run("stat", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);

  r = await run("stat", []);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);
  assert.match(r.err, /stat/);
});

test("file identifies JSON, text and a directory", async () => {
  let r = await run("file", ["/system/config.json"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /json/i);

  r = await run("file", ["/notes.md"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /text/i);

  r = await run("file", ["/dir"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /dir/i);

  r = await run("file", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);

  r = await run("file", []);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);
  assert.match(r.err, /file/);
});

test("tree walks a directory recursively, by default the cwd", async () => {
  let r = await run("tree", ["/dir"]);
  assert.equal(r.code, 0);
  for (const name of ["dir", "a.txt", "sub", "b.txt"]) assert.ok(r.out.includes(name), "the tree shows " + name);
  assert.equal(r.err, "");

  r = await run("tree", [], { cwd: "/system" });
  assert.equal(r.code, 0);
  for (const name of ["info", "version", "storage", "config.json"]) assert.ok(r.out.includes(name), "the tree shows " + name);

  r = await run("tree", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);
});

test("a path the resolver rejects is a filesystem error, not a crash", async () => {
  const r = await run("cat", ["/a\0b"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /EINVAL/);
});
