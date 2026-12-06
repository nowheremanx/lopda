// runtime/terminal/term-commands-basic.js: the first three commands (help, clear, echo) and their summaries.
// Loads runtime/strings.js, the registry and the command module in one vm, then runs each command against the
// frozen ctx shape (docs/design/terminal-progress.md 4.3 / 7.2) with capture writers.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript, EMOJI } from "./helpers.mjs";

const ctx = runScript("runtime/strings.js", { navigator: { languages: ["en-US"], language: "en-US" } });
vm.runInContext(read("runtime/terminal/term-registry.js"), ctx, { filename: "runtime/terminal/term-registry.js" });
vm.runInContext(read("runtime/terminal/term-commands-basic.js"), ctx, { filename: "runtime/terminal/term-commands-basic.js" });
const S = ctx.LopdaStrings;
const R = ctx.LopdaTermRegistry.create();
ctx.LopdaTermCommandsBasic.register(R, { tr: (key, vars) => S.t(key, vars) });

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const names = () => plain(R.names()).sort();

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
function context() {
  const stdout = writer(), stderr = writer(), calls = { clear: 0 };
  const session = { cwd: "/", env: {}, clear: function () { calls.clear++; } };
  const aborts = [];
  const signal = {
    aborted: false,
    onAbort: function (fn) { aborts.push(fn); },
    abort: function () { signal.aborted = true; aborts.forEach((fn) => fn()); },
  };
  return { ctx: { session, registry: R, fs: null, stdin: null, stdout, stderr, signal, sys: null }, stdout, stderr, calls, session };
}
async function run(name, argv) {
  const c = context();
  const code = await R.get(name).execute(argv, c.ctx);
  return { code, out: textOf(c.stdout.chunks), err: textOf(c.stderr.chunks), chunks: c.stdout.chunks, calls: c.calls };
}

test("the three basic commands are registered", () => {
  assert.deepEqual(names(), ["clear", "echo", "help"]);
  for (const name of ["help", "clear", "echo"]) {
    const spec = R.get(name);
    assert.equal(spec.name, name);
    assert.equal(typeof spec.execute, "function");
    assert.equal(spec.output, "text");
    assert.equal(typeof spec.usage, "string");
    assert.ok(spec.usage.length > 0, name + " has a usage line");
  }
});

test("echo joins its arguments with spaces and ends the line; no arguments write a blank line", async () => {
  let r = await run("echo", ["hello", "world"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "hello world\n");
  assert.equal(r.chunks.length, 1);
  assert.equal(r.chunks[0].kind, "text");

  r = await run("echo", []);
  assert.equal(r.code, 0);
  assert.equal(r.out, "\n");

  r = await run("echo", ["one"]);
  assert.equal(r.out, "one\n");
  r = await run("echo", ['"hello', 'world"']);
  assert.equal(r.out, '"hello world"\n', "M1 keeps the quotes as literal characters");
});

test("clear asks the session to clear the scrollback and succeeds", async () => {
  const r = await run("clear", []);
  assert.equal(r.code, 0);
  assert.equal(r.calls.clear, 1);
  assert.equal(r.out, "", "clear writes nothing");
  assert.equal(r.err, "");
});

test("help writes a header and every registered command's name and summary", async () => {
  /* a command registered later must be listed too: help reads the registry */
  R.add({ name: "probe", summary: "term.cmd.echo.summary", usage: "probe", input: null, output: "text",
    execute: function () { return Promise.resolve(0); } });
  const r = await run("help", []);
  assert.equal(r.code, 0);
  assert.equal(r.err, "");
  assert.ok(r.out.includes(S.t("term.help.title")), "the help header");
  for (const name of ["help", "clear", "echo", "probe"]) assert.ok(r.out.includes(name), name + " is listed");
  for (const key of ["term.cmd.help.summary", "term.cmd.clear.summary", "term.cmd.echo.summary"]) {
    assert.ok(r.out.includes(S.t(key)), key + " is printed");
  }
  assert.equal(r.chunks.some((c) => c.kind === "json"), false);
  assert.ok(!EMOJI.test(r.out), "help output has no emoji");
});

test("every registered command's summary key exists in zh and en", () => {
  for (const spec of R.list()) {
    assert.equal(typeof spec.summary, "string", spec.name + " has a summary key");
    assert.ok(spec.summary.length, spec.name + " summary key is not empty");
    assert.equal(typeof S.STR.zh[spec.summary], "string", "zh " + spec.summary);
    assert.equal(typeof S.STR.en[spec.summary], "string", "en " + spec.summary);
    assert.ok(S.STR.zh[spec.summary].length && S.STR.en[spec.summary].length);
  }
});

test("help lists the commands sorted by name", async () => {
  const r = await run("help", []);
  assert.equal(r.code, 0);
  const lines = r.out.split("\n").filter(Boolean);
  assert.equal(lines[0], S.t("term.help.title"), "the header comes first");
  const rows = lines.slice(1).map((line) => line.split("  ")[0]);
  assert.deepEqual(rows, names(), "every command, in the registry's sorted order");
  assert.ok(rows.indexOf("clear") < rows.indexOf("echo"), "clear before echo");
  assert.ok(rows.indexOf("echo") < rows.indexOf("help"), "echo before help");
});

test("help <command> shows its name, localized summary and usage", async () => {
  const spec = R.get("echo");
  const r = await run("help", ["echo"]);
  assert.equal(r.code, 0);
  assert.equal(r.err, "");
  assert.ok(r.out.includes("echo"), "the name");
  assert.ok(r.out.includes(S.t(spec.summary)), "the summary");
  assert.ok(r.out.includes(spec.usage), "the usage line");
});

test("help with an unknown command is not found and exits 1", async () => {
  const r = await run("help", ["no-such-command"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /not found/i);
  assert.ok(r.err.includes("no-such-command"));
  assert.equal(r.out, "", "nothing is printed on stdout");
});

test("help with too many arguments is a usage error", async () => {
  const r = await run("help", ["echo", "extra"]);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);
  assert.ok(r.err.includes(R.get("help").usage), "the usage line");
});
