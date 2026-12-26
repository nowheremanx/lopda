// runtime/terminal/term-engine.js (M2): the frozen facade, now over lexer -> parser -> executor.
//   create({registry, session, fs, sys, tr}) -> {run(line, io), abort(why)}
//   run(line, io) -> Promise<{code, aborted}>; io = {out, err, clear}; Writer = {write, close}
//   Chunk = {kind:"text", text} | {kind:"lines", lines} | {kind:"json", value}
// Exit codes: 0 ok, 1 general, 2 syntax/usage, 126 cannot execute, 127 not found, 130 interrupted.
// Quotes and operators follow the M2 grammar; the M1 "literal metacharacters" expectation is gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

/* Load the M2 modules in their production order in one vm context. If one is not there yet, say so. */
const FILES = [
  "runtime/terminal/term-registry.js",
  "runtime/terminal/term-commands-basic.js",
  "runtime/terminal/term-lexer.js",
  "runtime/terminal/term-parser.js",
  "runtime/terminal/term-stream.js",
  "runtime/terminal/term-exec.js",
  "runtime/terminal/term-engine.js",
];
for (const file of FILES) {
  try { read(file); } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M2 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const ctx = runScript(FILES[0], {});
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/* a small stand-in for strings.js: the engine's and commands' error/help lines */
function tr(key, vars) {
  if (key === "term.err.notfound") return "not found: " + ((vars && vars.name) || "");
  if (key === "term.err.failed") return "failed" + (vars && vars.name ? ": " + vars.name : "") + (vars && vars.message ? ": " + vars.message : "");
  if (key === "term.err.syntax") return "syntax error" + (vars && vars.message ? ": " + vars.message : "");
  if (key === "term.err.nofs") return "files are not available";
  if (key === "term.err.truncated") return "output truncated";
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  return "[" + key + "]";
}

const R = ctx.LopdaTermRegistry.create();
ctx.LopdaTermCommandsBasic.register(R, { tr });
const session = { cwd: "/", env: {}, clears: 0, clear: function () { this.clears++; } };
const engine = ctx.LopdaTermEngine.create({ registry: R, session, fs: null, sys: null, tr });
const makeEngine = (fs, sys) => ctx.LopdaTermEngine.create({ registry: R, session, fs, sys: sys || null, tr });

function writer() {
  const chunks = [];
  return {
    chunks,
    write: function (chunk) { chunks.push(chunk); return Promise.resolve(); },
    close: function () { return Promise.resolve(); },
  };
}
function chunkText(chunk) {
  if (!chunk) return "";
  if (chunk.kind === "text") return chunk.text;
  if (chunk.kind === "lines") return chunk.lines.join("\n") + "\n";
  if (chunk.kind === "json") return JSON.stringify(chunk.value);
  return "";
}
function textOf(chunks) { return chunks.map(chunkText).join(""); }

async function execWith(eng, line) {
  const out = writer(), err = writer(), clears = { io: 0 };
  const result = await eng.run(line, { out, err, clear: function () { clears.io++; } });
  return {
    result: plain(result),
    out: textOf(out.chunks),
    err: textOf(err.chunks),
    outChunks: plain(out.chunks),
    errChunks: plain(err.chunks),
    ioClears: clears.io,
  };
}
const exec = (line) => execWith(engine, line);
const tick = () => new Promise((resolve) => setImmediate(resolve));

/* a very small in-memory filesystem that accepts the VFS provider's write/read shape.
   M3: the executor resolves a redirect target with fs.resolve(session.cwd, target) before the write,
   so resolve normalises and records each call; the fake keeps the provider-relative key it always had. */
function fakeFs() {
  const files = {}, writes = [], resolves = [];
  const key = (p) => String(p == null ? "" : p).replace(/^\/+/, "");
  const render = (v) => (typeof v === "string" ? v : chunkText(v));
  const store = {
    files,
    writes,
    resolves,
    resolve: function (cwd, p) {
      resolves.push({ cwd: cwd, path: p });
      const base = String(p).charAt(0) === "/" ? "" : (cwd === "/" ? "" : String(cwd || "").replace(/\/+$/, ""));
      const out = [];
      for (const seg of (base + "/" + String(p)).split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") { out.pop(); continue; }
        out.push(seg);
      }
      return { ok: true, path: "/" + out.join("/") };
    },
    read: function (p) {
      const t = files[key(p)];
      return Promise.resolve(t == null ? null : { kind: "text", text: t });
    },
    write: function (p, value, opts) {
      const k = key(p), t = render(value);
      writes.push({ path: p, value: value, opts: opts });
      const append = !!(opts && (opts.append === true || opts.mode === "append" || opts.flags === "a"));
      files[k] = append ? (files[k] || "") + t : t;
      return Promise.resolve();
    },
  };
  return store;
}

test("create returns run and abort", () => {
  assert.equal(typeof engine.run, "function");
  assert.equal(typeof engine.abort, "function");
});

test("an empty or whitespace-only line succeeds and runs nothing", async () => {
  for (const line of ["", "   ", "\t  \n "]) {
    const r = await exec(line);
    assert.deepEqual(r.result, { code: 0, aborted: false }, JSON.stringify(line));
    assert.equal(r.out, "", "nothing is printed");
    assert.equal(r.err, "");
  }
});

test("echo follows the M2 grammar: quotes group, escapes and quoted operators are literal", async () => {
  let r = await exec("echo hello world");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "hello world\n");

  r = await exec("  echo   a   b  ");
  assert.equal(r.out, "a b\n", "leading, trailing and repeated spaces are trimmed away");

  r = await exec('echo "hello world"');
  assert.equal(r.out, "hello world\n", "M2 groups a double-quoted argument");

  r = await exec("echo 'hello world'");
  assert.equal(r.out, "hello world\n", "single quotes group too");

  r = await exec('echo ""');
  assert.equal(r.out, "\n", "an empty quoted argument is one empty word");

  /* operators inside quotes or behind a backslash are text, not grammar */
  const literals = [
    ['echo "a|b;c>d&&e"', "a|b;c>d&&e"],
    ["echo 'a|b;c>d&&e'", "a|b;c>d&&e"],
    [String.raw`echo a\|b`, "a|b"],
    [String.raw`echo a\;b`, "a;b"],
    [String.raw`echo a\>\>b`, "a>>b"],
    [String.raw`echo a\&\&b`, "a&&b"],
  ];
  for (const [line, want] of literals) {
    r = await exec(line);
    assert.equal(r.out, want + "\n", line);
  }
});

test("argv is the parsed argument list, with the command name first", async () => {
  let argv = null;
  R.add({ name: "probe", summary: "term.cmd.echo.summary", usage: "probe", input: null, output: "text",
    execute: function (a) { argv = a.slice(); return Promise.resolve(0); } });
  const r = await exec(String.raw`probe "hello world" a\|b 'c;d'`);
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(plain(argv), ["hello world", "a|b", "c;d"]);
});

test("help lists every registered command and its translated summary", async () => {
  const r = await exec("help");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.ok(r.out.includes("term.help.title"), "the help header");
  for (const name of ["help", "clear", "echo", "probe"]) assert.ok(r.out.includes(name), name);
  for (const key of ["term.cmd.help.summary", "term.cmd.clear.summary", "term.cmd.echo.summary"]) {
    assert.ok(r.out.includes(key), key);
  }
});

test("clear asks the session to clear and returns 0", async () => {
  session.clears = 0;
  const r = await exec("clear");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(session.clears, 1);
  assert.equal(r.out, "");
});

test("an unknown command is 127 and explains itself on stderr", async () => {
  const r = await exec("no-such-command-xyz");
  assert.deepEqual(r.result, { code: 127, aborted: false });
  assert.match(r.err, /not found/i);
});

test("a command that throws or rejects is a general error (1), not a crash", async () => {
  R.add({ name: "boom", summary: "term.cmd.echo.summary", usage: "boom", input: null, output: "text",
    execute: function () { throw new Error("kaboom"); } });
  let r = await exec("boom");
  assert.deepEqual(r.result, { code: 1, aborted: false });
  assert.match(r.err, /failed/i);

  R.add({ name: "reject", summary: "term.cmd.echo.summary", usage: "reject", input: null, output: "text",
    execute: function () { return Promise.reject(new Error("nope")); } });
  r = await exec("reject");
  assert.deepEqual(r.result, { code: 1, aborted: false });
});

test("the command's ctx is the frozen shape", async () => {
  let seen = null;
  R.add({ name: "ctx", summary: "term.cmd.echo.summary", usage: "ctx", input: null, output: "text",
    execute: function (argv, c) { seen = c; return Promise.resolve(0); } });
  const r = await exec("ctx");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.ok(seen, "execute was called");
  assert.equal(seen.session, session);
  assert.equal(seen.session.cwd, "/");
  assert.equal(seen.registry, R);
  assert.equal(seen.fs, null);
  assert.equal(seen.stdin, null);
  assert.equal(seen.sys, null);
  for (const w of ["stdout", "stderr"]) {
    assert.equal(typeof seen[w].write, "function", w + ".write");
    assert.equal(typeof seen[w].close, "function", w + ".close");
  }
  assert.equal(typeof seen.signal, "object");
  assert.equal(seen.signal.aborted, false);
  assert.equal(typeof seen.signal.onAbort, "function");
  assert.equal(typeof seen.signal.abort, "function");
});

test("the engine passes the injected fs and sys through to the command ctx", async () => {
  const fs = fakeFs(), sys = { info: function () { return { runtime: "test" }; } };
  let seen = null;
  R.add({ name: "ctx2", summary: "term.cmd.echo.summary", usage: "ctx2", input: null, output: "text",
    execute: function (argv, c) { seen = c; return Promise.resolve(0); } });
  const r = await execWith(makeEngine(fs, sys), "ctx2");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(seen.fs, fs);
  assert.equal(seen.sys, sys);
});

test("text, lines and json chunks reach the output writer unchanged", async () => {
  R.add({ name: "chunks", summary: "term.cmd.echo.summary", usage: "chunks", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: "a" })
        .then(function () { return c.stdout.write({ kind: "lines", lines: ["b", "c"] }); })
        .then(function () { return c.stdout.write({ kind: "json", value: { x: 1 } }); })
        .then(function () { return 0; });
    } });
  const r = await exec("chunks");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(r.outChunks, [
    { kind: "text", text: "a" },
    { kind: "lines", lines: ["b", "c"] },
    { kind: "json", value: { x: 1 } },
  ]);
  assert.equal(r.out, 'ab\nc\n{"x":1}');
});

test("a lines chunk renders as text with one newline per line", async () => {
  R.add({ name: "list", summary: "term.cmd.echo.summary", usage: "list", input: null, output: "lines",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "lines", lines: ["a", "b"] }).then(function () { return 0; });
    } });
  const r = await exec("list");
  assert.equal(r.out, "a\nb\n");
});

test("; always continues, && runs the next only after success, and a skip lasts until ;", async () => {
  let r = await exec("echo a; echo b");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "a\nb\n");
  assert.equal(r.err, "");

  r = await exec("echo a && echo b");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "a\nb\n");

  r = await exec("nope-xyz && echo skipped");
  assert.deepEqual(r.result, { code: 127, aborted: false }, "the failure is the script's exit code");
  assert.equal(r.out, "", "the && branch did not run");
  assert.match(r.err, /not found/i);

  r = await exec("nope-xyz && echo skipped; echo done");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "; resets the chain");
  assert.equal(r.out, "done\n", "the skipped branch stayed skipped");
  assert.match(r.err, /not found/i);

  r = await exec("echo a && nope-xyz; echo done");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "a\ndone\n");
  assert.match(r.err, /not found/i);

  r = await exec("nope-xyz; echo done");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "done\n");
});

test("a syntax error is 2, explains itself on stderr, runs nothing and does not crash", async () => {
  const cases = [
    'echo "unterminated',
    "echo abc\\",
    "echo a >",
    "a > f | b",
    "| echo a",
    "echo a ;; echo b",
    "echo a\necho b",
  ];
  for (const line of cases) {
    const r = await exec(line);
    assert.deepEqual(r.result, { code: 2, aborted: false }, JSON.stringify(line));
    assert.match(r.err, /syntax/i, JSON.stringify(line));
    assert.equal(r.out, "", JSON.stringify(line) + " prints nothing");
  }

  /* the parser runs before the executor: a syntax error in the second item still prints nothing */
  const r = await exec('echo first; echo "unterminated');
  assert.deepEqual(r.result, { code: 2, aborted: false });
  assert.equal(r.out, "");
  assert.match(r.err, /syntax/i);
});

test("a producer | consumer pipeline runs both stages and passes the chunk stream", async () => {
  R.add({ name: "produce", summary: "term.cmd.echo.summary", usage: "produce", input: null, output: "lines",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "lines", lines: ["a", "b", "c"] }).then(function () { return 0; });
    } });
  R.add({ name: "consume", summary: "term.cmd.echo.summary", usage: "consume", input: ["text"], output: "text",
    execute: function (argv, c) {
      return c.stdin.text().then(function (t) {
        return c.stdout.write({ kind: "text", text: "got[" + t + "]" });
      }).then(function () { return 0; });
    } });

  const r = await exec("produce | consume");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "got[a\nb\nc\n]");
  assert.equal(r.err, "");
});

test("pipeline stages are concurrent, so a producer can wait for its consumer", { timeout: 10000 }, async () => {
  let release;
  const consumerRead = new Promise(function (resolve) { release = resolve; });
  let seen = "";
  R.add({ name: "gate-producer", summary: "term.cmd.echo.summary", usage: "gate-producer", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: "A" })
        .then(function () { return consumerRead; })
        .then(function () { return c.stdout.write({ kind: "text", text: "B" }); })
        .then(function () { return 0; });
    } });
  R.add({ name: "gate-consumer", summary: "term.cmd.echo.summary", usage: "gate-consumer", input: ["text"], output: "text",
    execute: function (argv, c) {
      function pump() {
        return c.stdin.read().then(function (chunk) {
          if (!chunk) return 0;
          seen += chunkText(chunk);
          if (seen === "A") release();
          return pump();
        });
      }
      return pump().then(function () { return c.stdout.write({ kind: "text", text: seen }); });
    } });

  const r = await exec("gate-producer | gate-consumer");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "AB");
});

test("an early consumer close makes later writes EPIPE, which is a normal end, not an error", { timeout: 10000 }, async () => {
  let writes = 0, epipe = 0, release;
  const firstRead = new Promise(function (resolve) { release = resolve; });
  R.add({ name: "firehose", summary: "term.cmd.echo.summary", usage: "firehose", input: null, output: "text",
    execute: function (argv, c) {
      function loop() {
        if (writes >= 500) return Promise.resolve(0);
        writes++;
        return c.stdout.write({ kind: "text", text: "x" }).then(loop, function (e) {
          if (e && e.code === "EPIPE") { epipe++; return 0; }
          throw e;
        });
      }
      return c.stdout.write({ kind: "text", text: "x" })
        .then(function () { return firstRead; })
        .then(loop);
    } });
  R.add({ name: "head1", summary: "term.cmd.echo.summary", usage: "head1", input: ["text"], output: "text",
    execute: function (argv, c) {
      return c.stdin.read()
        .then(function () { release(); return c.stdin.close(); })
        .then(function () { return c.stdout.write({ kind: "text", text: "head\n" }); })
        .then(function () { return 0; });
    } });

  const r = await exec("firehose | head1");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "the last stage's code is the pipeline's code");
  assert.equal(r.out, "head\n");
  assert.equal(r.err, "", "EPIPE is silent");
  assert.ok(epipe >= 1, "the producer saw EPIPE");
  assert.ok(writes < 500, "the producer stopped early instead of filling the pipe (" + writes + ")");
});

test("> replaces and >> appends through the injected filesystem", async () => {
  const fs = fakeFs();
  const e = makeEngine(fs);
  let r = await execWith(e, "echo hello > out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "", "a redirected command prints nothing on the terminal");
  assert.equal(fs.files["out.txt"], "hello\n");

  r = await execWith(e, "echo again >> out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(fs.files["out.txt"], "hello\nagain\n");

  r = await execWith(e, "echo fresh > out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(fs.files["out.txt"], "fresh\n", "> truncates the old content");
});

test("a redirect hands the filesystem a Chunk value, the VFS write contract", async () => {
  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "echo hi > out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(fs.writes.length, 1, "one buffered write per target");
  const value = fs.writes[0].value;
  assert.ok(value && typeof value === "object" && ["text", "lines", "json"].indexOf(value.kind) !== -1,
    "fs.write(path, value, opts) takes a Chunk (docs/design/terminal-progress.md 4.3), not a bare string: " + JSON.stringify(value));
  assert.equal(value.kind, "text");
  assert.equal(value.text, "hi\n");
  assert.equal(fs.writes[0].path, "/out.txt", "the executor writes the resolved path");
  assert.deepEqual(fs.resolves[fs.resolves.length - 1], { cwd: "/", path: "out.txt" }, "the target was resolved with the cwd");
});

test("a redirect target is resolved against the session cwd before fs.write", async () => {
  const fs = fakeFs();
  const e = makeEngine(fs);
  session.cwd = "/tmp";
  try {
    let r = await execWith(e, "echo hi > a.txt");
    assert.deepEqual(r.result, { code: 0, aborted: false });
    assert.deepEqual(fs.resolves[fs.resolves.length - 1], { cwd: "/tmp", path: "a.txt" },
      "fs.resolve(cwd, target) is consulted");
    assert.equal(fs.writes[0].path, "/tmp/a.txt", "the provider receives the normalised path");
    assert.equal(fs.files["tmp/a.txt"], "hi\n");

    r = await execWith(e, "echo more >> a.txt");
    assert.deepEqual(r.result, { code: 0, aborted: false });
    assert.equal(fs.writes[1].path, "/tmp/a.txt");
    assert.deepEqual(plain(fs.writes[1].opts), { append: true });
    assert.equal(fs.files["tmp/a.txt"], "hi\nmore\n");

    r = await execWith(e, "echo abs > /tmp/b.txt");
    assert.deepEqual(r.result, { code: 0, aborted: false });
    assert.deepEqual(fs.resolves[fs.resolves.length - 1], { cwd: "/tmp", path: "/tmp/b.txt" },
      "an absolute target is resolved too");
    assert.equal(fs.writes[2].path, "/tmp/b.txt");
  } finally {
    session.cwd = "/";
  }
});

test("a provider that refuses a redirect with EACCES fails and writes nothing", async () => {
  const fs = {
    writes: 0,
    resolve: function (cwd, p) { return { ok: true, path: p }; },
    read: function () { return Promise.resolve(null); },
    write: function () {
      fs.writes++;
      const e = new Error("EACCES: /saves/x.json is read-only");
      e.code = "EACCES";
      return Promise.reject(e);
    },
  };
  const r = await execWith(makeEngine(fs), "echo x > /saves/x.json");
  assert.deepEqual(r.result, { code: 1, aborted: false }, "a refused write is a failure, not a success");
  assert.equal(r.out, "", "nothing reached the screen");
  assert.match(r.err, /EACCES|read-only/i, "the refusal is explained");
  assert.equal(fs.writes, 1, "one attempt, reported");
});

test("a redirect target the resolver rejects fails cleanly and is never written", async () => {
  let writes = 0;
  const fs = {
    resolve: function () { return { ok: false, code: "EINVAL", message: "bad path" }; },
    read: function () { return Promise.resolve(null); },
    write: function () { writes++; return Promise.resolve(); },
  };
  const r = await execWith(makeEngine(fs), "echo x > /tmp/\u0000bad");
  assert.deepEqual(r.result, { code: 1, aborted: false });
  assert.equal(r.out, "");
  assert.match(r.err, /EINVAL|bad path/i, "the resolver's reason is shown");
  assert.equal(writes, 0, "nothing was written for a target that does not resolve");
});

test("a redirect past the 1 MiB cap keeps a prefix, warns once and still succeeds", async () => {
  const chunk = "x".repeat(600000);
  R.add({ name: "big", summary: "term.cmd.echo.summary", usage: "big", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: chunk })
        .then(function () { return c.stdout.write({ kind: "text", text: chunk }); })
        .then(function () { return 0; });
    } });

  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "big > out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "truncation is a warning, not a failure");
  assert.equal(r.out, "", "the output went to the file");
  assert.deepEqual(r.err.split("\n").filter(Boolean), ["output truncated"], "exactly one notice on stderr");

  assert.equal(fs.writes.length, 1, "the executor still writes once");
  const value = fs.writes[0].value;
  assert.ok(value && value.kind === "text", "the write is a text chunk");
  const kept = fs.files["out.txt"];
  assert.ok(kept && kept.length > 0, "the kept prefix was written, not an empty file");
  assert.ok(kept.length <= 1024 * 1024, "the file is bounded by the 1 MiB cap");
  assert.ok((chunk + chunk).startsWith(kept), "the file is a prefix of what the command wrote");
  assert.equal(value.text, kept, "the chunk carries exactly the kept prefix");
});

test("a non-redirected pipeline output is capped at 1 MiB with one notice, code unchanged", async () => {
  const chunk = "x".repeat(1000000);
  R.add({ name: "huge4m", summary: "term.cmd.echo.summary", usage: "huge4m", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: chunk })
        .then(function () { return c.stdout.write({ kind: "text", text: chunk }); })
        .then(function () { return c.stdout.write({ kind: "text", text: chunk }); })
        .then(function () { return c.stdout.write({ kind: "text", text: chunk }); })
        .then(function () { return 0; });
    } });
  const r = await exec("huge4m");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "the cap is a warning, not a failure");
  assert.equal(r.out, chunk, "the first 1,000,000-char chunk is kept whole; the crossing chunk is dropped");
  assert.equal(r.out.length, 1000000, "the kept prefix is exactly the chunks that fit");
  assert.ok(r.out.length <= 1024 * 1024, "the terminal keeps at most 1 MiB: " + r.out.length);
  assert.deepEqual(r.err.split("\n").filter(Boolean), ["output truncated"], "exactly one notice on stderr");

  const small = await exec("echo small");
  assert.deepEqual(small.result, { code: 0, aborted: false });
  assert.equal(small.out, "small\n", "output under the cap is unchanged");
  assert.equal(small.err, "");
});

test("a text chunk exactly at the cap is kept whole; the next chunk is dropped", async () => {
  const exact = "x".repeat(1024 * 1024);
  R.add({ name: "exact-cap", summary: "term.cmd.echo.summary", usage: "exact-cap", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: exact })
        .then(function () { return c.stdout.write({ kind: "text", text: "tail" }); })
        .then(function () { return 0; });
    } });
  const r = await exec("exact-cap");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, exact, "the chunk that fills the cap is not cut and is kept whole");
  assert.equal(r.out.length, 1024 * 1024);
  assert.deepEqual(r.err.split("\n").filter(Boolean), ["output truncated"], "the crossing chunk is dropped with one notice");
});

test("a flood of one-line chunks is counted at one code unit per line", { timeout: 60000 }, async () => {
  const blank = { kind: "lines", lines: [""] };
  R.add({ name: "lineflood", summary: "term.cmd.echo.summary", usage: "lineflood", input: null, output: "lines",
    execute: function (argv, c) {
      /* a flood, not a backpressure test: every write is issued, the cap's accounting is synchronous */
      let last = Promise.resolve();
      for (let i = 0; i < 1200000; i++) last = c.stdout.write(blank);
      return last.then(function () { return 0; });
    } });
  const r = await exec("lineflood");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out.length, 1024 * 1024, "exactly 1,048,576 empty lines fit, one newline each");
  assert.ok(/^\n+$/.test(r.out), "the kept output is only those newlines");
  assert.deepEqual(r.err.split("\n").filter(Boolean), ["output truncated"], "one notice for the rest of the flood");
});

test("json output is measured by its pretty-printed size", async () => {
  const big = Array.from({ length: 250000 }, (_, i) => i % 10);
  assert.ok(JSON.stringify(big).length <= 1024 * 1024, "the compact form fits");
  assert.ok(JSON.stringify(big, null, 2).length > 1024 * 1024, "the pretty-printed form does not fit");
  R.add({ name: "pretty-json", summary: "term.cmd.echo.summary", usage: "pretty-json", input: null, output: "json",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "json", value: big }).then(function () { return 0; });
    } });
  let r = await exec("pretty-json");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.outChunks.length, 0, "the oversize json chunk never reaches the screen");
  assert.equal(r.out, "");
  assert.deepEqual(r.err.split("\n").filter(Boolean), ["output truncated"]);

  R.add({ name: "small-json", summary: "term.cmd.echo.summary", usage: "small-json", input: null, output: "json",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "json", value: { a: 1 } }).then(function () { return 0; });
    } });
  r = await exec("small-json");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(r.outChunks, [{ kind: "json", value: { a: 1 } }], "a small json is unchanged");
  assert.equal(r.out, '{"a":1}');
  assert.equal(r.err, "");
});

test("a small-json flood is capped by each pretty chunk plus its newline", async () => {
  const zero = { kind: "json", value: 0 };
  R.add({ name: "jsonflood", summary: "term.cmd.echo.summary", usage: "jsonflood", input: null, output: "json",
    execute: function (argv, c) {
      /* 600,000 chunks of "0\n" are more than 1 MiB of terminal; the cap must count the newline too */
      let last = Promise.resolve();
      for (let i = 0; i < 600000; i++) last = c.stdout.write(zero);
      return last.then(function () { return 0; });
    } });

  const out = writer(), err = writer();
  const r = plain(await engine.run("jsonflood", { out, err, clear: function () {} }));
  assert.deepEqual(r, { code: 0, aborted: false });
  const unit = JSON.stringify(0, null, 2).length + 1;
  const expected = Math.floor((1024 * 1024) / unit);
  assert.equal(out.chunks.length, expected, "the exact kept prefix, one displayed json line each");
  assert.ok(out.chunks.every((c) => c && c.kind === "json" && c.value === 0));
  assert.deepEqual(textOf(err.chunks).split("\n").filter(Boolean), ["output truncated"], "exactly one notice");
});

test("a filesystem write that rejects or answers false is code 1, never a silent success", async () => {
  const rejecting = {
    resolve: function (cwd, p) { return { ok: true, path: p }; },
    read: function () { return Promise.resolve(null); },
    write: function () { return Promise.reject(new Error("disk full")); },
  };
  let r = await execWith(makeEngine(rejecting), "echo hi > out.txt");
  assert.deepEqual(r.result, { code: 1, aborted: false });
  assert.equal(r.out, "");
  assert.match(r.err, /failed|disk full/i, "the failure is reported, not swallowed");

  const refusing = {
    resolve: function (cwd, p) { return { ok: true, path: p }; },
    read: function () { return Promise.resolve(null); },
    write: function () { return Promise.resolve(false); },
  };
  r = await execWith(makeEngine(refusing), "echo hi > out.txt");
  assert.deepEqual(r.result, { code: 1, aborted: false });
  assert.equal(r.out, "");
  assert.match(r.err, /failed/i, "a false write is a failure too");
});

test("multiple redirects write the same text chunk to every target", async () => {
  R.add({ name: "twice", summary: "term.cmd.echo.summary", usage: "twice", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: "hello\n" }).then(function () { return 0; });
    } });
  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "twice > a.txt > b.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "");
  assert.equal(fs.writes.length, 2, "one write per target");
  assert.deepEqual(fs.writes.map((w) => w.path), ["/a.txt", "/b.txt"], "both targets are resolved and written");
  for (const w of fs.writes) {
    assert.equal(w.value.kind, "text");
    assert.equal(w.value.text, "hello\n");
  }
  assert.equal(fs.files["a.txt"], "hello\n");
  assert.equal(fs.files["b.txt"], "hello\n");
});

test("an empty command name from '' is not found (127)", async () => {
  for (const line of ["''", '""']) {
    const r = await exec(line);
    assert.deepEqual(r.result, { code: 127, aborted: false }, line);
    assert.equal(r.out, "", line);
    assert.match(r.err, /not found/i, line);
  }
});

test("a redirect on the last call of a pipeline writes the last stage's output", async () => {
  R.add({ name: "emit", summary: "term.cmd.echo.summary", usage: "emit", input: null, output: "text",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "text", text: "one\ntwo\n" }).then(function () { return 0; });
    } });
  R.add({ name: "wrap", summary: "term.cmd.echo.summary", usage: "wrap", input: ["text"], output: "text",
    execute: function (argv, c) {
      return c.stdin.text().then(function (t) {
        return c.stdout.write({ kind: "text", text: "[" + t + "]" });
      }).then(function () { return 0; });
    } });

  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "emit | wrap > out.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "");
  assert.equal(fs.files["out.txt"], "[one\ntwo\n]");
});

test("a lines chunk is converted to text when it is redirected to a file", async () => {
  R.add({ name: "listing", summary: "term.cmd.echo.summary", usage: "listing", input: null, output: "lines",
    execute: function (argv, c) {
      return c.stdout.write({ kind: "lines", lines: ["a", "b"] }).then(function () { return 0; });
    } });
  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "listing > list.txt");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(fs.files["list.txt"], "a\nb\n");
});

test("a redirection with fs:null fails cleanly with code 1 and no half-write", async () => {
  const r = await exec("echo hi > out.txt");
  assert.deepEqual(r.result, { code: 1, aborted: false });
  assert.equal(r.out, "");
  assert.match(r.err, /files are not available/i);
});

test("a syntax error in a redirected pipeline writes no file and runs nothing", async () => {
  const fs = fakeFs();
  const r = await execWith(makeEngine(fs), "echo x > f | echo y");
  assert.deepEqual(r.result, { code: 2, aborted: false });
  assert.equal(r.out, "");
  assert.deepEqual(fs.files, {}, "the invalid line never reached the filesystem");
  assert.match(r.err, /syntax/i);
});

test("help and clear still work inside a chain", async () => {
  session.clears = 0;
  const r = await exec("echo a; clear; echo b");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(session.clears, 1);
  assert.equal(r.out, "a\nb\n");
});

test("abort settles a pipeline whose producer is parked on backpressure", { timeout: 8000 }, async () => {
  let writes = 0, finished = false, startedResolve;
  const started = new Promise(function (resolve) { startedResolve = resolve; });
  R.add({ name: "parked-producer", summary: "term.cmd.echo.summary", usage: "parked-producer", input: null, output: "text",
    execute: function (argv, c) {
      function loop() {
        if (writes >= 200) { finished = true; return Promise.resolve(0); }
        writes++;
        return c.stdout.write({ kind: "text", text: "y".repeat(1000) }).then(function () {
          startedResolve();
          return loop();
        }, function (e) {
          if (e && e.code === "EPIPE") { finished = true; return 0; }
          throw e;
        });
      }
      return loop();
    } });
  R.add({ name: "never-reads", summary: "term.cmd.echo.summary", usage: "never-reads", input: ["text"], output: "text",
    execute: function () { return new Promise(function () {}); } });

  const out = writer(), err = writer();
  const pending = engine.run("parked-producer | never-reads", { out, err, clear: function () {} });
  await started;
  for (let i = 0; i < 20 && !finished; i++) await tick();
  assert.equal(finished, false, "the producer is parked, not done");
  assert.ok(writes < 200, "the bounded pipe stopped the producer early (" + writes + ")");

  engine.abort("stop");
  const r = plain(await pending);
  assert.deepEqual(r, { code: 130, aborted: true });

  const after = await exec("echo after-backpressure-abort");
  assert.equal(after.out, "after-backpressure-abort\n", "the engine still runs a command afterwards");
});

test("abort settles a non-cooperative command as 130, without an unhandled rejection", { timeout: 8000 }, async (t) => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));

  let calledResolve;
  const called = new Promise(function (resolve) { calledResolve = resolve; });
  R.add({ name: "stubborn", summary: "term.cmd.echo.summary", usage: "stubborn", input: null, output: "text",
    execute: function () { calledResolve(); return new Promise(function () {}); } });

  const out = writer(), err = writer();
  const pending = engine.run("stubborn", { out, err, clear: function () {} });
  await called;
  engine.abort("stop");
  const r = plain(await pending);
  assert.deepEqual(r, { code: 130, aborted: true });
  await tick();
  await tick();
  assert.deepEqual(unhandled, [], "nothing was left to reject unhandled");

  const after = await exec("echo after-abort");
  assert.equal(after.out, "after-abort\n");
});

test("a write scheduled after abort never reaches the terminal", { timeout: 8000 }, async () => {
  let lateResolve;
  const lateDone = new Promise(function (resolve) { lateResolve = resolve; });
  R.add({ name: "late-writer", summary: "term.cmd.echo.summary", usage: "late-writer", input: null, output: "text",
    execute: function (argv, c) {
      c.signal.abort("self");
      setTimeout(function () {
        c.stdout.write({ kind: "text", text: "LATE" }).then(
          function () { lateResolve(); },
          function () { lateResolve(); });
      }, 20);
      return new Promise(function () {});
    } });

  const out = writer(), err = writer();
  const r = plain(await engine.run("late-writer", { out, err, clear: function () {} }));
  assert.deepEqual(r, { code: 130, aborted: true });
  await lateDone;
  assert.equal(out.chunks.length, 0, "nothing a command writes after abort reaches io.out");
  assert.ok(!textOf(out.chunks).includes("LATE"));

  const after = await exec("echo after-late-write");
  assert.equal(after.out, "after-late-write\n");
});

test("a stderr write scheduled after abort never reaches the error stream", { timeout: 8000 }, async () => {
  let lateResolve;
  const lateDone = new Promise(function (resolve) { lateResolve = resolve; });
  R.add({ name: "late-stderr", summary: "term.cmd.echo.summary", usage: "late-stderr", input: null, output: "text",
    execute: function (argv, c) {
      c.signal.abort("self");
      setTimeout(function () {
        try {
          Promise.resolve(c.stderr.write({ kind: "text", text: "LATE-ERR" })).then(
            function () { lateResolve(); },
            function () { lateResolve(); });
        } catch (e) { lateResolve(); }
      }, 20);
      return new Promise(function () {});
    } });

  const out = writer(), err = writer();
  const r = plain(await engine.run("late-stderr", { out, err, clear: function () {} }));
  assert.deepEqual(r, { code: 130, aborted: true });
  await lateDone;
  assert.ok(!textOf(err.chunks).includes("LATE-ERR"), "nothing a command writes to stderr after abort reaches io.err");
});

test("a rejection after abort is observed, settles 130 and leaves the engine usable", { timeout: 8000 }, async (t) => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));

  let ranResolve, rejectedResolve;
  const ran = new Promise(function (resolve) { ranResolve = resolve; });
  const rejected = new Promise(function (resolve) { rejectedResolve = resolve; });
  R.add({ name: "late-reject", summary: "term.cmd.echo.summary", usage: "late-reject", input: null, output: "text",
    execute: function (argv, c) {
      ranResolve();
      c.signal.abort("self");
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          reject(new Error("late reject"));
          rejectedResolve();
        }, 25);
      });
    } });

  const out = writer(), err = writer();
  const pending = engine.run("late-reject", { out, err, clear: function () {} });
  await ran;
  const r = plain(await pending);
  assert.deepEqual(r, { code: 130, aborted: true });

  await rejected;
  await tick();
  await tick();
  assert.deepEqual(unhandled, [], "the engine observed the late rejection");

  const after = await exec("echo after-late-reject");
  assert.equal(after.out, "after-late-reject\n");
});

test("a consumer that returns without reading stdin lets the producer stop with EPIPE", { timeout: 8000 }, async () => {
  let writes = 0;
  R.add({ name: "lazy-source", summary: "term.cmd.echo.summary", usage: "lazy-source", input: null, output: "text",
    execute: function (argv, c) {
      function loop() {
        if (writes >= 500) return Promise.resolve(0);
        writes++;
        return c.stdout.write({ kind: "text", text: "z".repeat(2000) }).then(loop, function (e) {
          if (e && e.code === "EPIPE") return 0;
          throw e;
        });
      }
      return loop();
    } });
  R.add({ name: "lazy", summary: "term.cmd.echo.summary", usage: "lazy", input: ["text"], output: "text",
    execute: function () { return Promise.resolve(0); } });

  const r = await exec("lazy-source | lazy");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.err, "", "the early close is silent");
  assert.ok(writes < 500, "the producer stopped instead of filling a dead pipe (" + writes + ")");
});

test("a failing middle stage does not hang a three-stage pipeline", { timeout: 8000 }, async () => {
  let writes = 0;
  R.add({ name: "middle-source", summary: "term.cmd.echo.summary", usage: "middle-source", input: null, output: "text",
    execute: function (argv, c) {
      function loop() {
        if (writes >= 500) return Promise.resolve(0);
        writes++;
        return c.stdout.write({ kind: "text", text: "m".repeat(2000) }).then(loop, function (e) {
          if (e && e.code === "EPIPE") return 0;
          throw e;
        });
      }
      return loop();
    } });
  R.add({ name: "middle-boom", summary: "term.cmd.echo.summary", usage: "middle-boom", input: ["text"], output: "text",
    execute: function () { throw new Error("middle broke"); } });
  R.add({ name: "sink-all", summary: "term.cmd.echo.summary", usage: "sink-all", input: ["text"], output: "text",
    execute: function (argv, c) {
      return c.stdin.text().then(function (t) {
        return c.stdout.write({ kind: "text", text: "sink:" + t });
      }).then(function () { return 0; });
    } });

  const r = await exec("middle-source | middle-boom | sink-all");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "the last stage's code is the pipeline's code");
  assert.equal(r.out, "sink:", "the sink saw an empty stream after the middle stage failed");
  assert.match(r.err, /failed|middle broke/i);
  assert.ok(writes < 500, "the source stopped when the middle stage closed its pipe (" + writes + ")");
});

test("abort stops a waiting command and settles it as 130, not a silent success", { timeout: 10000 }, async () => {
  let startedResolve, signal = null;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  R.add({ name: "slow", summary: "term.cmd.echo.summary", usage: "slow", input: null, output: "text",
    execute: function (argv, c) {
      signal = c.signal;
      startedResolve();
      return new Promise(function (resolve) {
        c.signal.onAbort(function () { resolve(0); });
      });
    } });
  const out = writer(), err = writer();
  const pending = engine.run("slow", { out, err, clear: function () {} });
  await started;
  assert.equal(signal.aborted, false);
  engine.abort("stop");
  const r = plain(await pending);
  assert.deepEqual(r, { code: 130, aborted: true });
  assert.equal(signal.aborted, true, "the command sees the signal");
});

/* ---------- M4: utility pipelines over the real registry ----------
   The M4 modules are loaded lazily, so an absent one fails only the M4 cases and the M2/M3
   coverage above still runs and reports its own result. */
const M4_FILES = [
  "runtime/terminal/term-commands-common.js",
  "runtime/terminal/term-commands-text.js",
  "runtime/terminal/term-commands-json.js",
  "runtime/terminal/term-commands-util.js",
];
let M4 = null, M4_ERROR = null;
function m4() {
  if (M4 || M4_ERROR) return M4;
  try {
    const order = [
      "runtime/terminal/term-registry.js",
      "runtime/terminal/term-commands-basic.js",
      "runtime/terminal/term-commands-fs.js",
      ...M4_FILES,
      "runtime/terminal/term-stream.js",
      "runtime/terminal/term-lexer.js",
      "runtime/terminal/term-parser.js",
      "runtime/terminal/term-exec.js",
      "runtime/terminal/term-engine.js",
    ];
    for (const file of order) read(file);
    const c = runScript(order[0], { LP: { I18N: { lang: "en" }, RUNTIME_VERSION: "9.9.9", SND: { vol: 2, uiOn: true } }, setTimeout: setTimeout, clearTimeout: clearTimeout });
    for (const file of order.slice(1)) vm.runInContext(read(file), c, { filename: file });
    const reg = c.LopdaTermRegistry.create();
    c.LopdaTermCommandsBasic.register(reg, { tr });
    c.LopdaTermCommandsFs.register(reg, { tr });
    c.LopdaTermCommandsText.register(reg, { tr });
    c.LopdaTermCommandsJson.register(reg, { tr });
    c.LopdaTermCommandsUtil.register(reg, { tr });

    const tree = { "/": { type: "dir" }, "/tmp": { type: "dir" }, "/saves": { type: "dir" } };
    const files = {
      "/tmp/x": "hello\n",
      "/tmp/many": Array.from({ length: 100 }, (_, i) => "l" + (i + 1)).join("\n") + "\n",
      "/tmp/j.json": '{"a":{"b":[1,2]}}',
      "/saves/a.json": '{"score":1}',
    };
    for (const p of Object.keys(files)) tree[p] = { type: "file", text: files[p] };
    const fs = {
      resolve(cwd, p) {
        const base = p.charAt(0) === "/" ? "" : (cwd === "/" ? "" : cwd);
        const out = [];
        for (const seg of (base + "/" + p).split("/")) {
          if (!seg || seg === ".") continue;
          if (seg === "..") { out.pop(); continue; }
          out.push(seg);
        }
        return { ok: true, path: "/" + out.join("/") };
      },
      read(p) {
        const n = tree[p];
        if (!n) { const e = new Error("ENOENT: " + p); e.code = "ENOENT"; return Promise.reject(e); }
        if (n.type !== "file") { const e = new Error("EISDIR: " + p); e.code = "EISDIR"; return Promise.reject(e); }
        if (/\.json$/.test(p)) { try { return Promise.resolve({ kind: "json", value: JSON.parse(n.text) }); } catch (e) {} }
        return Promise.resolve({ kind: "text", text: n.text });
      },
      write(p, value, opts) {
        const text = value == null ? "" : typeof value === "string" ? value
          : value.kind === "text" ? value.text : value.kind === "lines" ? value.lines.join("\n") + "\n"
            : value.kind === "json" ? JSON.stringify(value.value) : "";
        tree[p] = { type: "file", text: opts && opts.append && tree[p] ? tree[p].text + text : text };
        return Promise.resolve();
      },
      stat(p) {
        const n = tree[p];
        if (!n) { const e = new Error("ENOENT: " + p); e.code = "ENOENT"; return Promise.reject(e); }
        return Promise.resolve({ name: p.split("/").pop(), path: p, type: n.type, size: n.type === "file" ? n.text.length : 0, mtime: 0, readonly: false, provider: "fake" });
      },
      list(p) {
        const n = tree[p];
        if (!n) { const e = new Error("ENOENT: " + p); e.code = "ENOENT"; return Promise.reject(e); }
        if (n.type !== "dir") { const e = new Error("ENOTDIR: " + p); e.code = "ENOTDIR"; return Promise.reject(e); }
        const prefix = p === "/" ? "/" : p + "/";
        const names = {};
        for (const k of Object.keys(tree)) {
          if (k === p || k.indexOf(prefix) !== 0) continue;
          const name = k.slice(prefix.length).split("/")[0];
          if (name) names[name] = true;
        }
        return Promise.resolve(Object.keys(names).sort().map((name) => ({ name: name, path: prefix + name, type: tree[prefix + name].type, size: 0, mtime: 0, readonly: false, provider: "fake" })));
      },
      exists(p) { return Promise.resolve(!!tree[p]); },
    };
    const session = { cwd: "/", env: {}, history: [], clear() {} };
    M4 = { c, reg, fs, session, engine: c.LopdaTermEngine.create({ registry: reg, session, fs: fs, sys: null, tr }) };
  } catch (e) {
    M4_ERROR = e;
  }
  return M4;
}
function m4OrFail() {
  const m = m4();
  if (!m) assert.fail("M4 module missing: " + (M4_ERROR && M4_ERROR.message));
  return m;
}
async function m4run(line) {
  const m = m4OrFail();
  const out = writer(), err = writer();
  const result = plain(await m.engine.run(line, { out, err, clear: function () {} }));
  return { result, out: textOf(out.chunks), err: textOf(err.chunks), outChunks: plain(out.chunks) };
}

test("M4: echo a b | wc -w and a redirection through /tmp", async () => {
  m4OrFail();
  let r = await m4run("echo a b | wc -w");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out.trim(), "2", "two words");

  r = await m4run("echo hello > /tmp/x; cat /tmp/x | grep hello");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out.trim(), "hello");

  r = await m4run("cat /tmp/many | head -n 2");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(r.out.trim().split("\n"), ["l1", "l2"]);
});

test("M4: head closes a live producer early (EPIPE, no hang)", { timeout: 8000 }, async () => {
  const m = m4OrFail();
  let writes = 0, epipe = false;
  if (!m.reg.get("m4-firehose")) {
    m.reg.add({
      name: "m4-firehose", summary: "term.cmd.echo.summary", usage: "m4-firehose", input: null, output: "lines",
      execute: function (argv, c) {
        function loop(i) {
          if (i > 200) return Promise.resolve(0);
          writes++;
          return c.stdout.write({ kind: "lines", lines: ["f" + i] }).then(function () { return loop(i + 1); }, function (e) {
            if (e && e.code === "EPIPE") { epipe = true; return 0; }
            throw e;
          });
        }
        return loop(1);
      },
    });
  }
  const r = await m4run("m4-firehose | head -n 2");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(r.out.trim().split("\n"), ["f1", "f2"]);
  assert.equal(epipe, true, "the producer saw EPIPE");
  assert.ok(writes < 200, "the producer stopped early (" + writes + ")");
  assert.equal(r.err, "", "an early close is silent");
});

test("M4: cat | json pretty and json get", async () => {
  let r = await m4run("cat /tmp/j.json | json pretty");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.match(r.out, /"a": \{/, "pretty-printed JSON");

  r = await m4run("echo '{\"a\":{\"b\":[1,2]}}' | json get a.b[0]");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  const jsonChunk = r.outChunks.find((c) => c.kind === "json");
  assert.ok(jsonChunk, "json get produces a json chunk");
  assert.equal(jsonChunk.value, 1);
});

test("M4: sleep 5 is aborted as 130 and the engine stays usable", { timeout: 8000 }, async () => {
  m4OrFail();
  const out = writer(), err = writer();
  const pending = m4OrFail().engine.run("sleep 5", { out, err, clear: function () {} });
  await new Promise(function (resolve) { setTimeout(resolve, 30); });
  m4OrFail().engine.abort("user");
  const r = plain(await pending);
  assert.deepEqual(r, { code: 130, aborted: true });

  const after = await m4run("echo after-sleep");
  assert.deepEqual(after.result, { code: 0, aborted: false });
  assert.equal(after.out.trim(), "after-sleep");
});

test("M4: diff | head -n 0 closes early and leaves EPIPE silent", async () => {
  const m = m4OrFail();
  await m.fs.write("/tmp/a", { kind: "text", text: "one\n" }, {});
  await m.fs.write("/tmp/b", { kind: "text", text: "two\n" }, {});
  const r = await m4run("diff /tmp/a /tmp/b | head -n 0");
  assert.deepEqual(r.result, { code: 0, aborted: false }, "the last stage's code is the pipeline's");
  assert.equal(r.out.trim(), "", "head -n 0 shows nothing");
  assert.equal(r.err, "", "an early consumer close is silent, not a file error");
});

test("a syntax error is localized when term.syntax.<key> exists, and falls back to the English message", async () => {
  const lexed = plain(ctx.LopdaTermLexer.lex('echo "abc'));
  assert.equal(lexed.ok, false);
  const english = lexed.error.message;

  function trLocalized(key, vars) {
    if (key === "term.err.syntax") return "syntax error: " + ((vars && vars.message) || "");
    if (key === "term.syntax.dquote") return "LOCALIZED-DQUOTE";
    return undefined;
  }
  function trPlain(key, vars) {
    if (key === "term.err.syntax") return "syntax error: " + ((vars && vars.message) || "");
    return undefined;
  }

  const localized = ctx.LopdaTermEngine.create({ registry: R, session: session, fs: null, sys: null, tr: trLocalized });
  let r = await execWith(localized, 'echo "abc');
  assert.deepEqual(r.result, { code: 2, aborted: false }, "a syntax error is still 2");
  assert.match(r.err, /LOCALIZED-DQUOTE/, "the translated message is printed");
  assert.equal(r.err.includes(english), false, "the English lexer message is not shown when a translation exists");

  const plainEngine = ctx.LopdaTermEngine.create({ registry: R, session: session, fs: null, sys: null, tr: trPlain });
  r = await execWith(plainEngine, 'echo "abc');
  assert.deepEqual(r.result, { code: 2, aborted: false }, "the fallback is still 2");
  assert.ok(r.err.includes(english), "without term.syntax.dquote the English message is kept: " + JSON.stringify(r.err));
});

/* ---------- several lines at once (a paste) ---------- */
test("split: pasted lines become whole commands, in order", () => {
  const cut = (s) => plain(engine.split(s));
  assert.deepEqual(cut("cheat a wish 12 --yes\ncheat a house 6 --yes\r\n\n  \ncheat a cash 2000 --yes\n"),
    ["cheat a wish 12 --yes", "cheat a house 6 --yes", "cheat a cash 2000 --yes"]);
  assert.deepEqual(cut("for i in a b\ndo\n  echo $i\ndone\necho x"), ["for i in a b\ndo\n  echo $i\ndone", "echo x"]);
  assert.deepEqual(cut("if test a = a\nthen echo y\nelse\necho n\nfi\necho x"), ["if test a = a\nthen echo y\nelse\necho n\nfi", "echo x"]);
  assert.deepEqual(cut("echo 'a\nb'\necho \"c\nd\"\necho e \\\nf\necho g"), ["echo 'a\nb'", 'echo "c\nd"', "echo e \\\nf", "echo g"]);
  assert.deepEqual(cut("echo a |\ncat\necho b &&\necho c\necho d ;\necho e"), ["echo a |\ncat", "echo b &&\necho c", "echo d ;", "echo e"]);
  /* a line that is simply wrong does not swallow the next one */
  assert.deepEqual(cut("echo >\nfor\ndone\necho b"), ["echo >", "for", "done", "echo b"]);
  assert.deepEqual(cut("# a note\necho b"), ["# a note", "echo b"]);
  assert.deepEqual(cut(" \n\n"), []);
  assert.equal(cut("for i in a\ndo\n" + "echo x\n".repeat(5000)).length, 1, "a block nobody closes stays one, and does not take for ever");
});

test("run with script: comments, blocks over lines and a newline after a pipe work; an open block is a syntax error", async () => {
  const go = async (text) => { let s = ""; const w = { write: (c) => { s += c.kind === "lines" ? c.lines.join("\n") + "\n" : c.text; } }; const r = await engine.run(text, { out: w, err: w, clear() {} }, { script: true }); return [r.code, s]; };
  assert.deepEqual(await go("# only a note"), [0, ""]);
  assert.deepEqual(await go("for i in a b\ndo\n  echo $i # each\ndone"), [0, "a\nb\n"]);
  assert.deepEqual(await go("echo d ;"), [0, "d\n"]);
  assert.equal((await go("for i in a\ndo echo $i"))[0], 2);
});
