// runtime/terminal/term-commands-json.js (M4): json pretty / json get.
//   LopdaTermCommandsJson.register(registry, {tr}) -> adds the json spec
// Errors: term.err.json (invalid input, 1) and term.err.jsonpath (bad path, 1); usage is 2.
// Frozen contract: docs/design/terminal-progress.md 10.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = [
  "runtime/terminal/term-commands-common.js",
  "runtime/terminal/term-stream.js",
  "runtime/terminal/term-commands-json.js",
];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M4 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const ctx = runScript(FILES[0], {});
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });
const CommandsJson = ctx.LopdaTermCommandsJson;
const S = ctx.LopdaTermStream;
if (!CommandsJson || typeof CommandsJson.register !== "function") throw new Error("LopdaTermCommandsJson.register is not exported by " + FILES[2]);
if (!S) throw new Error("LopdaTermStream is not loaded");

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function tr(key, vars) {
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  if (key === "term.err.json") return "invalid JSON: " + ((vars && vars.message) || "");
  if (key === "term.err.jsonpath") return "no such value: " + ((vars && vars.path) || "");
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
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
CommandsJson.register(R, { tr });

function fakeFs(tree) {
  const store = Object.assign({}, tree);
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
    resolve: resolve,
    read(p) {
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type !== "file") return Promise.reject(E("EISDIR", p));
      /* a real provider hands a saved JSON document back as a json chunk; a text file stays text */
      if (p === "/data.json") return Promise.resolve({ kind: "json", value: JSON.parse(n.text) });
      return Promise.resolve({ kind: "text", text: n.text });
    },
    stat(p) {
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      return Promise.resolve({ name: p.split("/").pop(), path: p, type: n.type, size: String(n.text || "").length, mtime: 0, readonly: true, provider: "fake" });
    },
    list() { return Promise.resolve([]); },
    write() { return Promise.reject(E("EACCES", "/")); },
    exists(p) { return Promise.resolve(!!store[p]); },
  };
}
const FS = fakeFs({
  "/": { type: "dir" },
  "/data.json": { type: "file", text: '{"a":{"b":[{"c":"x"}]},"id":7}' },
  "/bad.json": { type: "file", text: "{not json" },
  "/plain.txt": { type: "file", text: '{"id":9}' },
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
async function run(name, argv, opts) {
  const spec = R.get(name);
  assert.ok(spec && typeof spec.execute === "function", name + " is registered");
  opts = opts || {};
  const out = writer(), err = writer();
  const c = {
    session: { cwd: "/", env: {}, history: [] },
    registry: R,
    fs: opts.fs || FS,
    stdin: opts.stdin || null,
    stdout: out,
    stderr: err,
    signal: { aborted: false, onAbort() {}, abort() {} },
    sys: null,
  };
  const code = await spec.execute(argv, c);
  return { code: code, chunks: plain(out.chunks), out: chunksText(out.chunks), err: chunksText(err.chunks) };
}

test("json is registered with a summary and usage", () => {
  const spec = R.get("json");
  assert.ok(spec, "json is registered");
  assert.equal(spec.summary, "term.cmd.json.summary");
  assert.equal(typeof spec.usage, "string");
});

test("json pretty prints two-space indented text from stdin", async () => {
  const r = await run("json", ["pretty"], { stdin: stdinOf('{"a":1,"b":[2,3]}') });
  assert.equal(r.code, 0);
  assert.equal(r.out, '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}\n');
});

test("json pretty reads a JSON file", async () => {
  const r = await run("json", ["pretty", "/data.json"]);
  assert.equal(r.code, 0);
  assert.equal(r.out, JSON.stringify({ a: { b: [{ c: "x" }] }, id: 7 }, null, 2) + "\n");
});

test("json pretty rejects invalid JSON with term.err.json and exit 1", async () => {
  let r = await run("json", ["pretty"], { stdin: stdinOf("{not json") });
  assert.equal(r.code, 1);
  assert.equal(r.out, "");
  assert.match(r.err, /invalid JSON/i);

  r = await run("json", ["pretty", "/bad.json"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /invalid JSON/i);
});

test("json get extracts 0.id and a.b[0].c as a json chunk", async () => {
  let r = await run("json", ["get", "id"], { stdin: stdinOf('{"id":7,"name":"x"}') });
  assert.equal(r.code, 0);
  assert.equal(r.chunks.length, 1);
  assert.equal(r.chunks[0].kind, "json", "the selected value is structured");
  assert.equal(r.chunks[0].value, 7);

  r = await run("json", ["get", "a.b[0].c", "/data.json"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.chunks[0], { kind: "json", value: "x" });

  r = await run("json", ["get", "0.id"], { stdin: stdinOf('[{"id":7},{"id":8}]') });
  assert.equal(r.code, 0);
  assert.equal(r.chunks[0].value, 7, "an array index");

  r = await run("json", ["get", "b[1]"], { stdin: stdinOf('{"b":[10,20]}') });
  assert.equal(r.code, 0);
  assert.equal(r.chunks[0].value, 20);
});

test("json get on a missing path is term.err.jsonpath and exit 1", async () => {
  for (const path of ["nope", "a.b[9]", "a.b[0].nope"]) {
    const r = await run("json", ["get", path], { stdin: stdinOf('{"a":{"b":[{"c":1}]}}') });
    assert.equal(r.code, 1, path);
    assert.equal(r.out, "", path + " prints nothing");
    assert.match(r.err, /no such value/i, path);
    assert.ok(r.err.includes(path), path + " is named in the error");
  }
});

test("json usage: no subcommand, an unknown one, or a missing path is 2", async () => {
  let r = await run("json", []);
  assert.equal(r.code, 2);
  assert.match(r.err, /usage/i);

  r = await run("json", ["frobnicate"], { stdin: stdinOf("{}") });
  assert.equal(r.code, 2);

  r = await run("json", ["get"], { stdin: stdinOf("{}") });
  assert.equal(r.code, 2);

  r = await run("json", ["pretty"], {});
  assert.equal(r.code, 2, "no stdin and no file is a usage error");
});
