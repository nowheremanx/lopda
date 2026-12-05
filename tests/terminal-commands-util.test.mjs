// runtime/terminal/term-commands-util.js (M4): date, sleep, count, history, whoami, env, version,
// man and tee. Frozen contract: docs/design/terminal-progress.md 10.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = [
  "runtime/terminal/term-commands-common.js",
  "runtime/terminal/term-stream.js",
  "runtime/terminal/term-commands-util.js",
];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M4 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const LP_FAKE = { I18N: { lang: "en" }, RUNTIME_VERSION: "9.9.9", SND: { vol: 2, uiOn: true } };
const ctx = runScript(FILES[0], { LP: LP_FAKE, setTimeout: setTimeout, clearTimeout: clearTimeout });
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });
const CommandsUtil = ctx.LopdaTermCommandsUtil;
const S = ctx.LopdaTermStream;
if (!CommandsUtil || typeof CommandsUtil.register !== "function") throw new Error("LopdaTermCommandsUtil.register is not exported by " + FILES[2]);
if (!S) throw new Error("LopdaTermStream is not loaded");

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function tr(key, vars) {
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  if (key === "term.err.option") return "unknown option: " + ((vars && vars.option) || "");
  if (key === "term.err.notfound") return "command not found: " + ((vars && vars.name) || "");
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
  if (key === "term.cmd.grep.summary") return "Search text";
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
CommandsUtil.register(R, { tr });
R.add({ name: "grep", summary: "term.cmd.grep.summary", usage: "grep [-i] [-n] [-v] pattern [file...]", input: ["text", "lines"], output: "lines", execute() { return Promise.resolve(0); } });

function fakeFs(tree, opts) {
  opts = opts || {};
  const store = Object.assign({}, tree);
  const writes = [];
  const E = (code, path) => { const e = new Error(code + ": " + path); e.code = code; return e; };
  function resolve(cwd, p) {
    const base = p.charAt(0) === "/" ? "" : cwd;
    const out = [];
    for (const seg of (base + "/" + p).split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") { out.pop(); continue; }
      out.push(seg);
    }
    return { ok: true, path: "/" + out.join("/") };
  }
  return {
    writes: writes,
    resolve: resolve,
    read(p) {
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type !== "file") return Promise.reject(E("EISDIR", p));
      return Promise.resolve({ kind: "text", text: n.text == null ? "" : n.text });
    },
    stat(p) {
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      return Promise.resolve({ name: p.split("/").pop(), path: p, type: n.type, size: String(n.text || "").length, mtime: 0, readonly: false, provider: "fake" });
    },
    list() { return Promise.resolve([]); },
    write(p, value, wopts) {
      if (opts.refuse && opts.refuse[p]) return Promise.reject(opts.refuse[p]);
      writes.push({ path: p, value: value, opts: wopts });
      return Promise.resolve();
    },
    exists(p) { return Promise.resolve(!!store[p]); },
  };
}
const FS = fakeFs({
  "/": { type: "dir" },
  "/a.txt": { type: "file", text: "a\nb\n" },
  "/tmp": { type: "dir" },
});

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
    }
  }
  return out;
}
function writer() {
  const chunks = [];
  return { chunks, write(c) { chunks.push(c); return Promise.resolve(); }, close() { return Promise.resolve(); } };
}
function stdinOf(text) {
  const b = S.buffer(1024 * 1024);
  b.writer.write(S.text(text));
  b.writer.close();
  return b.reader;
}
/* a reader that hands out prepared chunks, one per read, then EOF */
function multiReader(chunks) {
  let i = 0;
  return {
    read() { return Promise.resolve(i < chunks.length ? chunks[i++] : null); },
    close() { return Promise.resolve(); },
    text() { return Promise.resolve(chunks.map((c) => c.text || "").join("")); },
    lines() { return Promise.resolve([]); },
  };
}
/* a stdout writer whose first write is an early close: later writes are never asked for */
function epipeWriter() {
  let first = true;
  const attempts = [];
  return {
    attempts,
    write(c) {
      attempts.push(c);
      if (first) { first = false; return Promise.reject({ code: "EPIPE" }); }
      return Promise.resolve();
    },
    close() { return Promise.resolve(); },
  };
}
function signaller() {
  return {
    aborted: false, handlers: [],
    onAbort(fn) { if (this.aborted) fn(); else this.handlers.push(fn); },
    abort() { if (this.aborted) return; this.aborted = true; this.handlers.splice(0).forEach((f) => { try { f(); } catch (e) {} }); },
  };
}
async function run(name, argv, opts) {
  const spec = R.get(name);
  assert.ok(spec && typeof spec.execute === "function", name + " is registered");
  opts = opts || {};
  const out = opts.stdout || writer(), err = writer();
  const session = { cwd: opts.cwd || "/", env: opts.env || {}, history: opts.history || [] };
  const ctx2 = {
    session: session,
    registry: R,
    fs: opts.fs || FS,
    stdin: opts.stdin || null,
    stdout: out,
    stderr: err,
    signal: opts.signal || signaller(),
    sys: opts.sys || { info: () => ({ runtime: LP_FAKE.RUNTIME_VERSION, lang: LP_FAKE.I18N.lang, storage: {}, builtins: [], apps: [] }), builtins: () => [], apps: () => Promise.resolve([]) },
  };
  const code = await spec.execute(argv, ctx2);
  const chunks = out.chunks || out.attempts || [];
  return {
    code: code,
    chunks: plain(chunks),
    out: chunksText(chunks),
    lines: chunksLines(chunks),
    err: chunksText(err.chunks),
    fs: ctx2.fs,
    session: session,
  };
}

test("register adds date, sleep, count, history, whoami, env, version, man and tee", () => {
  for (const name of ["date", "sleep", "count", "history", "whoami", "env", "version", "man", "tee"]) {
    const spec = R.get(name);
    assert.ok(spec, name + " is registered");
    assert.equal(spec.summary, "term.cmd." + name + ".summary", name + " summary key");
    assert.equal(typeof spec.usage, "string", name + " usage");
    assert.ok(spec.usage.length > 0, name + " has a usage");
  }
});

test("date prints a local YYYY-MM-DD HH:MM:SS", async () => {
  const r = await run("date", []);
  assert.equal(r.code, 0);
  assert.match(r.out, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\n?$/, "the date shape: " + JSON.stringify(r.out));
});

test("sleep waits, and an abort settles it as 130", { timeout: 4000 }, async () => {
  let r = await run("sleep", ["0.01"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "");

  const sig = signaller();
  const pending = run("sleep", ["5"], { signal: sig });
  setTimeout(() => sig.abort(), 20);
  r = await pending;
  assert.equal(r.code, 130, "an aborted sleep is 130, not a normal success");

  r = await run("sleep", []);
  assert.equal(r.code, 2, "no seconds is usage");
  assert.match(r.err, /usage/i);

  r = await run("sleep", ["nope"]);
  assert.equal(r.code, 2, "a non-number is usage");
});

test("count prints the number of lines", async () => {
  let r = await run("count", [], { stdin: stdinOf("a\nb\nc\n") });
  assert.equal(r.code, 0);
  assert.equal(r.out.trim(), "3");

  r = await run("count", [], { stdin: stdinOf("no newline at the end") });
  assert.equal(r.out.trim(), "1");

  r = await run("count", ["/a.txt"]);
  assert.equal(r.out.trim(), "2", "a file argument");

  r = await run("count", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
});

test("history prints the session's commands, numbered from 1 and oldest first", async () => {
  const r = await run("history", [], { history: ["echo one", "ls /", "cat /a.txt"] });
  assert.equal(r.code, 0);
  assert.equal(r.lines.length, 3);
  assert.match(r.lines[0], /^\s*1\s+echo one$/);
  assert.match(r.lines[1], /^\s*2\s+ls \/$/);
  assert.match(r.lines[2], /^\s*3\s+cat \/a\.txt$/);
});

test("whoami says player", async () => {
  const r = await run("whoami", []);
  assert.equal(r.code, 0);
  assert.equal(r.out, "player\n");
});

test("env prints PWD, LANG and the session's variables in sorted order", async () => {
  const r = await run("env", [], { cwd: "/tmp", env: { ZZ: "last", AA: "first" } });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["PWD=/tmp", "LANG=en", "AA=first", "ZZ=last"]);
});

test("version prints the runtime version", async () => {
  const r = await run("version", []);
  assert.equal(r.code, 0);
  assert.equal(r.out, "Lo-PDA 9.9.9\n");
});

test("man explains a known command and refuses an unknown one", async () => {
  let r = await run("man", ["grep"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("grep"), "the name");
  assert.ok(r.out.includes("Search text"), "the translated summary");
  assert.ok(r.out.includes("grep [-i] [-n] [-v] pattern [file...]"), "the usage");

  r = await run("man", ["no-such-command"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /not found/i);
  assert.ok(r.err.includes("no-such-command"));

  r = await run("man", []);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);
});

test("tee writes stdin to stdout and to a writable file, with -a for append", async () => {
  let r = await run("tee", ["/tmp/out"], { stdin: stdinOf("hello\n") });
  assert.equal(r.code, 0);
  assert.equal(r.out, "hello\n", "stdout still gets the text");
  let writes = r.fs.writes;
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, "/tmp/out");
  assert.equal(writes[0].value.text, "hello\n");
  assert.deepEqual(plain(writes[0].opts), { append: false });

  r = await run("tee", ["-a", "/tmp/out"], { stdin: stdinOf("more\n") });
  assert.equal(r.code, 0);
  writes = r.fs.writes;
  assert.deepEqual(plain(writes[writes.length - 1].opts), { append: true }, "-a appends");

  r = await run("tee", [], { stdin: stdinOf("screen only\n") });
  assert.equal(r.code, 0);
  assert.equal(r.out, "screen only\n", "no file is still a copy to stdout");
});

test("tee refuses a native mount but still writes stdout", async () => {
  const e = new Error("EACCES: /saves/x.json is read-only");
  e.code = "EACCES";
  const fs = fakeFs({ "/": { type: "dir" } }, { refuse: { "/saves/x.json": e } });
  const r = await run("tee", ["/saves/x.json"], { stdin: stdinOf("hello\n"), fs: fs });
  assert.equal(r.code, 1, "a refused file is a failure");
  assert.equal(r.out, "hello\n", "the screen copy was not lost");
  assert.match(r.err, /EACCES|read-only/i);
});

test("an unknown tee option is term.err.option and 2", async () => {
  const r = await run("tee", ["-z", "/tmp/out"], { stdin: stdinOf("x") });
  assert.equal(r.code, 2);
  assert.match(r.err, /-z/);
});

test("tee without stdin is usage and writes nothing, even with a file", async () => {
  /* the review finding: tee is a copy command, so nothing to copy is a usage error, not touch */
  for (const argv of [["/tmp/out"], []]) {
    const fs = fakeFs({ "/": { type: "dir" }, "/tmp": { type: "dir" } });
    const r = await run("tee", argv, { fs: fs });
    assert.equal(r.code, 2, JSON.stringify(argv) + " is usage");
    assert.ok(/usage/i.test(r.err), "the usage line is shown");
    assert.equal(r.out, "", "nothing reached the screen");
    assert.equal(fs.writes.length, 0, "nothing was written: " + JSON.stringify(fs.writes));
  }
});

test("tee reports a persistent target failure once, not once per chunk", async () => {
  const e = new Error("EACCES: /tmp/out is read-only");
  e.code = "EACCES";
  const fs = fakeFs({ "/": { type: "dir" }, "/tmp": { type: "dir" } }, { refuse: { "/tmp/out": e } });
  const r = await run("tee", ["/tmp/out"], {
    fs: fs,
    stdin: multiReader([{ kind: "text", text: "one\n" }, { kind: "text", text: "two\n" }]),
  });
  assert.equal(r.code, 1, "the file failure is still a failure");
  assert.equal(r.out, "one\ntwo\n", "both chunks reached stdout");
  const lines = r.err.split("\n").filter((l) => /file error/i.test(l));
  assert.equal(lines.length, 1, "one notice for a target that keeps failing: " + JSON.stringify(r.err));
  assert.match(lines[0], /EACCES|read-only/i);
});

test("tee keeps copying to files when stdout closes early, silently", async () => {
  const fs = fakeFs({ "/": { type: "dir" }, "/tmp": { type: "dir" } });
  const out = epipeWriter();
  const r = await run("tee", ["/tmp/out"], {
    fs: fs,
    stdin: multiReader([{ kind: "text", text: "one\n" }, { kind: "text", text: "two\n" }]),
    stdout: out,
  });
  assert.equal(r.code, 0, "an early stdout close is not the command's failure");
  assert.equal(r.err, "", "and it is silent");
  assert.equal(out.attempts.length, 1, "the closed stdout is not written again");
  assert.deepEqual(fs.writes.map((w) => w.value.text), ["one\n", "two\n"], "both chunks reached the file");
});
