// runtime/terminal/term-engine.js: the frozen M1/M2 facade the Terminal UI calls.
//   LopdaTermEngine.create({registry, session, fs, sys, tr}) -> {run(line, io), abort(why)}
//   run(line, io) -> Promise<{code, aborted}>; io = {out, err, clear}; Writer = {write(chunk), close()}.
// M1 trims, splits on whitespace (quotes and shell metacharacters are literal), looks the command up and runs it.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const ctx = runScript("runtime/terminal/term-registry.js", {});
for (const file of ["runtime/terminal/term-commands-basic.js", "runtime/terminal/term-engine.js"]) {
  vm.runInContext(read(file), ctx, { filename: file });
}
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/* a small stand-in for strings.js: enough for the engine's and commands' error/help lines */
function tr(key, vars) {
  if (key === "term.err.notfound") return "not found: " + ((vars && vars.name) || "");
  if (key === "term.err.failed") return "failed" + (vars && vars.name ? ": " + vars.name : "");
  return "[" + key + "]";
}

const R = ctx.LopdaTermRegistry.create();
ctx.LopdaTermCommandsBasic.register(R, { tr });
const session = { cwd: "/", env: {}, clears: 0, clear: function () { this.clears++; } };
const engine = ctx.LopdaTermEngine.create({ registry: R, session, fs: null, sys: null, tr });

function writer() {
  const chunks = [];
  return {
    chunks,
    write: function (chunk) { chunks.push(chunk); return Promise.resolve(); },
    close: function () { return Promise.resolve(); },
  };
}
function textOf(chunks) {
  let out = "";
  for (const c of chunks) {
    if (!c) continue;
    if (c.kind === "text") out += c.text;
    else if (c.kind === "lines") out += c.lines.join("\n") + "\n";
    else if (c.kind === "json") out += JSON.stringify(c.value);
  }
  return out;
}
async function exec(line) {
  const out = writer(), err = writer(), clears = { io: 0 };
  const result = await engine.run(line, { out, err, clear: function () { clears.io++; } });
  return { result: plain(result), out: textOf(out.chunks), err: textOf(err.chunks), outChunks: plain(out.chunks), errChunks: plain(err.chunks) };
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

test("echo runs through the registry: split on whitespace, quotes and metacharacters literal", async () => {
  let r = await exec("echo hello world");
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.equal(r.out, "hello world\n");

  r = await exec("  echo   a   b  ");
  assert.equal(r.out, "a b\n", "leading, trailing and repeated spaces are trimmed away");

  r = await exec('echo "hello world"');
  assert.equal(r.out, '"hello world"\n', "M1 keeps both quote characters as text");

  for (const literal of ["a|b", "a;b", "a&&b", "a>b", 'a"b"c']) {
    r = await exec("echo " + literal);
    assert.equal(r.out, literal + "\n", literal + " is literal in M1");
  }

  /* argv is the whitespace split, with the command name first */
  let argv = null;
  R.add({ name: "probe", summary: "term.cmd.echo.summary", usage: "probe", input: null, output: "text",
    execute: function (a) { argv = a.slice(); return Promise.resolve(0); } });
  r = await exec('probe "hello world" a|b;c>d');
  assert.deepEqual(r.result, { code: 0, aborted: false });
  assert.deepEqual(plain(argv), ['"hello', 'world"', "a|b;c>d"]);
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
