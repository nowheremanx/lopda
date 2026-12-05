// runtime/terminal/term-commands-text.js (M4): head, tail, wc, grep, sort, uniq, find, diff.
//   LopdaTermCommandsText.register(registry, {tr}) -> adds the eight specs
//   spec.execute(argv, ctx) -> Promise<exit code>; ctx = the frozen command context
// Output is lines for line commands; errors are term.err.usage / term.err.option / term.err.fs.
// Frozen contract: docs/design/terminal-progress.md 10.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = [
  "runtime/terminal/term-commands-common.js",
  "runtime/terminal/term-stream.js",
  "runtime/terminal/term-commands-text.js",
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
const CommandsText = ctx.LopdaTermCommandsText;
const S = ctx.LopdaTermStream;
if (!CommandsText || typeof CommandsText.register !== "function") throw new Error("LopdaTermCommandsText.register is not exported by " + FILES[2]);
if (!S) throw new Error("LopdaTermStream is not loaded");

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function tr(key, vars) {
  if (key === "term.err.usage") return "usage: " + ((vars && vars.usage) || "");
  if (key === "term.err.option") return "unknown option: " + ((vars && vars.option) || "");
  if (key === "term.err.fs") return "file error (" + ((vars && vars.code) || "") + "): " + ((vars && vars.path) || "");
  if (key === "term.err.nofs") return "files are not available";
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
CommandsText.register(R, { tr });

/* ---------- a fake virtual filesystem ---------- */
function fakeFs(tree, opts) {
  opts = opts || {};
  const store = Object.assign({}, tree);
  const fail = opts.fail || {};
  const writes = [];
  const E = (code, path) => { const e = new Error(code + ": " + path); e.code = code; return e; };
  function resolve(cwd, p) {
    if (typeof p !== "string") return { ok: false, code: "EINVAL", message: "path must be a string" };
    if (p.indexOf("\0") >= 0) return { ok: false, code: "EINVAL", message: "NUL in path" };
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
  return {
    writes: writes,
    resolve: resolve,
    stat(p) {
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      return Promise.resolve(entry(p, n));
    },
    list(p) {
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
    read(p) {
      if (fail.read && fail.read[p]) return Promise.reject(fail.read[p]);
      const n = store[p];
      if (!n) return Promise.reject(E("ENOENT", p));
      if (n.type !== "file") return Promise.reject(E("EISDIR", p));
      return Promise.resolve({ kind: "text", text: n.text == null ? "" : n.text });
    },
    write(p, value, wopts) {
      writes.push({ path: p, value: value, opts: wopts });
      return Promise.resolve();
    },
    exists(p) { return Promise.resolve(!!store[p]); },
  };
}

const TREE = {
  "/": { type: "dir" },
  "/a.txt": { type: "file", text: "one 1\n" },
  "/b.txt": { type: "file", text: "two 2\n" },
  "/many.txt": { type: "file", text: Array.from({ length: 15 }, (_, i) => "line" + (i + 1)).join("\n") + "\n" },
  "/dir": { type: "dir" },
  "/dir/a.txt": { type: "file", text: "alpha\n" },
  "/dir/ab.txt": { type: "file", text: "beta\n" },
  "/dir/b.md": { type: "file", text: "gamma\n" },
  "/dir/sub": { type: "dir" },
  "/dir/sub/c.txt": { type: "file", text: "delta\n" },
  "/same1.txt": { type: "file", text: "same\nlines\n" },
  "/same2.txt": { type: "file", text: "same\nlines\n" },
  "/old.txt": { type: "file", text: "same\nold\n" },
  "/new.txt": { type: "file", text: "same\nnew\n" },
};
const FS = fakeFs(TREE);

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
function stdinOf(text) {
  const b = S.buffer(1024 * 1024);
  b.writer.write(S.text(text));
  b.writer.close();
  return b.reader;
}
function ctxWith(o) {
  const signal = { aborted: false, handlers: [], onAbort(fn) { this.handlers.push(fn); }, abort() { this.aborted = true; this.handlers.splice(0).forEach((f) => f()); } };
  return {
    session: { cwd: (o && o.cwd) || "/", env: {}, history: [] },
    registry: R,
    fs: (o && o.fs) || FS,
    stdin: (o && o.stdin) || null,
    stdout: (o && o.stdout) || writer(),
    stderr: (o && o.stderr) || writer(),
    signal: signal,
    sys: null,
  };
}
async function run(name, argv, opts) {
  const spec = R.get(name);
  assert.ok(spec && typeof spec.execute === "function", name + " is registered");
  const c = ctxWith(opts);
  const code = await spec.execute(argv, c);
  return {
    code: code,
    chunks: plain(c.stdout.chunks),
    out: chunksText(c.stdout.chunks),
    lines: chunksLines(c.stdout.chunks),
    err: chunksText(c.stderr.chunks),
    fs: c.fs,
  };
}
const usageOf = (s) => /usage/i.test(s);

test("register adds head, tail, wc, grep, sort, uniq, find and diff", () => {
  for (const name of ["head", "tail", "wc", "grep", "sort", "uniq", "find", "diff"]) {
    const spec = R.get(name);
    assert.ok(spec, name + " is registered");
    assert.equal(spec.summary, "term.cmd." + name + ".summary", name + " summary key");
    assert.equal(typeof spec.usage, "string", name + " usage");
    assert.ok(spec.usage.length > 0, name + " has a usage");
  }
});

test("head shows the first 10 lines by default, and -n N / -N", async () => {
  let r = await run("head", [], { stdin: stdinOf(TREE["/many.txt"].text) });
  assert.equal(r.code, 0);
  assert.equal(r.chunks.length && r.chunks[0].kind, "lines", "head produces lines");
  assert.deepEqual(r.lines, ["line1", "line2", "line3", "line4", "line5", "line6", "line7", "line8", "line9", "line10"]);

  r = await run("head", ["-n", "3"], { stdin: stdinOf(TREE["/many.txt"].text) });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line1", "line2", "line3"]);

  r = await run("head", ["-3"], { stdin: stdinOf(TREE["/many.txt"].text) });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line1", "line2", "line3"], "-N is the short form");

  r = await run("head", ["-n", "2", "/many.txt"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line1", "line2"], "a file argument");

  r = await run("head", [], { stdin: stdinOf("a\nb\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["a", "b"], "fewer than N lines are all kept");

  r = await run("head", []);
  assert.equal(r.code, 2);
  assert.ok(usageOf(r.err), "no input is a usage error");
});

test("head stops reading stdin after N and closes the producer (EPIPE)", { timeout: 8000 }, async () => {
  const p = S.pipe(8);
  let writes = 0, epipe = false;
  const producer = (async function () {
    for (let i = 1; i <= 200; i++) {
      writes++;
      try {
        await p.writer.write({ kind: "lines", lines: ["l" + i] });
      } catch (e) {
        if (e && e.code === "EPIPE") { epipe = true; break; }
        throw e;
      }
    }
    await p.writer.close().catch(function () {});
  })();
  const r = await run("head", ["-n", "2"], { stdin: p.reader });
  await producer;
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["l1", "l2"]);
  assert.equal(epipe, true, "the producer saw EPIPE instead of running to the end");
  assert.ok(writes < 200, "the producer stopped early (" + writes + " writes)");
});

test("tail shows the last lines by default and with -n", async () => {
  let r = await run("tail", [], { stdin: stdinOf(TREE["/many.txt"].text) });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line6", "line7", "line8", "line9", "line10", "line11", "line12", "line13", "line14", "line15"]);

  r = await run("tail", ["-n", "2"], { stdin: stdinOf(TREE["/many.txt"].text) });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line14", "line15"]);

  r = await run("tail", ["-n", "2", "/many.txt"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["line14", "line15"], "a file argument");
});

test("wc counts lines, words and UTF-8 bytes", async () => {
  let r = await run("wc", [], { stdin: stdinOf("a b\nc\n") });
  assert.equal(r.code, 0);
  assert.equal(r.out.trim(), "2 3 6", "lines words bytes");

  r = await run("wc", ["-l"], { stdin: stdinOf("a b\nc\n") });
  assert.equal(r.out.trim(), "2");

  r = await run("wc", ["-w"], { stdin: stdinOf("a b\nc\n") });
  assert.equal(r.out.trim(), "3");

  /* é is two UTF-8 bytes; -c counts bytes, the others count text */
  r = await run("wc", ["-c"], { stdin: stdinOf("é\n") });
  assert.equal(r.out.trim(), "3", "one character plus newline is three UTF-8 bytes");
  r = await run("wc", ["-l"], { stdin: stdinOf("é\n") });
  assert.equal(r.out.trim(), "1");

  r = await run("wc", [], { stdin: stdinOf("你好\n") });
  assert.equal(r.out.trim(), "1 1 7", "two CJK characters are six bytes plus a newline");
});

test("wc adds the file path and a total line for several files", async () => {
  let r = await run("wc", ["/a.txt"]);
  assert.equal(r.code, 0);
  const one = r.lines.length ? r.lines : r.out.trim().split("\n");
  assert.equal(one.length, 1);
  const parts = one[0].trim().split(/\s+/);
  assert.deepEqual(parts.slice(0, 3), ["1", "2", "6"], "L W C");
  assert.equal(parts[parts.length - 1], "/a.txt", "the path is shown");

  r = await run("wc", ["/a.txt", "/b.txt"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /total/, "several files add a total line");
  const totals = r.out.split("\n").filter((l) => /total/.test(l))[0].trim().split(/\s+/);
  assert.deepEqual(totals.slice(0, 3), ["2", "4", "12"], "the total counts both files");
});

test("wc reports a missing file as a filesystem error", async () => {
  const r = await run("wc", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);
});

test("grep matches literal text with -i, -n and -v", async () => {
  let r = await run("grep", ["b"], { stdin: stdinOf("alpha\nbeta\ngamma\nBeta\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["beta"], "a literal substring, case-sensitive");

  r = await run("grep", ["eta"], { stdin: stdinOf("alpha\nbeta\ngamma\nBeta\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["beta", "Beta"], "both cases of the same ending");

  r = await run("grep", ["-i", "beta"], { stdin: stdinOf("alpha\nbeta\nBeta\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["beta", "Beta"], "-i folds case");

  r = await run("grep", ["-v", "alpha"], { stdin: stdinOf("alpha\nbeta\ngamma\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["beta", "gamma"], "-v inverts");

  r = await run("grep", ["-n", "beta"], { stdin: stdinOf("alpha\nbeta\ngamma\n") });
  assert.equal(r.code, 0);
  assert.equal(r.lines.length, 1);
  assert.match(r.lines[0], /^\s*2\b/, "the line number is shown");
  assert.ok(r.lines[0].includes("beta"));
});

test("grep exit codes: a match is 0, none is 1, usage is 2, a provider error is 1", async () => {
  let r = await run("grep", ["nothing-here"], { stdin: stdinOf("alpha\nbeta\n") });
  assert.equal(r.code, 1, "no matching line");
  assert.equal(r.out, "");

  r = await run("grep", [], { stdin: stdinOf("alpha\n") });
  assert.equal(r.code, 2, "no pattern");
  assert.ok(usageOf(r.err));

  r = await run("grep", ["-z", "a"], { stdin: stdinOf("alpha\n") });
  assert.equal(r.code, 2, "an unknown option");
  assert.match(r.err, /-z/);

  /* the global error rule (10.2): provider error -> term.err.fs, exit 1 */
  r = await run("grep", ["alpha", "/nope"]);
  assert.equal(r.code, 1, "a provider error follows the shared filesystem rule");
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);
});

test("grep reads several files and finds a match in any", async () => {
  let r = await run("grep", ["1", "/a.txt", "/b.txt"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("one 1"), "the first file matched");
  assert.equal(r.out.includes("two 2"), false, "the second did not");

  r = await run("grep", ["two", "/a.txt", "/b.txt"]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes("two 2"));
});

test("sort orders lines, with -r and -n", async () => {
  let r = await run("sort", [], { stdin: stdinOf("b\na\nc\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["a", "b", "c"]);

  r = await run("sort", ["-r"], { stdin: stdinOf("b\na\nc\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["c", "b", "a"]);

  r = await run("sort", ["-n"], { stdin: stdinOf("10\n2\n1\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["1", "2", "10"], "-n compares numbers");

  r = await run("sort", [], { stdin: stdinOf("10\n2\n1\n") });
  assert.deepEqual(r.lines, ["1", "10", "2"], "the default is a text sort");
});

test("uniq drops adjacent duplicates, and -c prefixes the count", async () => {
  let r = await run("uniq", [], { stdin: stdinOf("a\na\nb\na\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["a", "b", "a"], "only adjacent duplicates go");

  r = await run("uniq", ["-c"], { stdin: stdinOf("a\na\nb\n") });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["2 a", "1 b"], "the count and a space");
});

test("find walks a directory with *, ? and -type", async () => {
  let r = await run("find", ["/dir", "*"]);
  assert.equal(r.code, 0);
  for (const p of ["/dir/a.txt", "/dir/ab.txt", "/dir/b.md", "/dir/sub", "/dir/sub/c.txt"]) {
    assert.ok(r.lines.includes(p), "find shows " + p);
  }
  assert.ok(r.lines.every((p) => p.charAt(0) === "/"), "paths are absolute");

  r = await run("find", ["/dir", "*.txt"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines.slice().sort(), ["/dir/a.txt", "/dir/ab.txt", "/dir/sub/c.txt"]);

  r = await run("find", ["/dir", "a?.txt"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["/dir/ab.txt"], "? is one character");

  r = await run("find", ["/dir", "*", "-type", "f"]);
  assert.equal(r.code, 0);
  assert.equal(r.lines.includes("/dir/sub"), false, "-type f leaves directories out");
  assert.ok(r.lines.includes("/dir/a.txt"));

  r = await run("find", ["/dir", "*", "-type", "d"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["/dir", "/dir/sub"], "-type d keeps the starting directory and the subdirectory");

  r = await run("find", [], { cwd: "/dir" });
  assert.equal(r.code, 0);
  assert.ok(r.lines.includes("/dir/a.txt"), "the default path is the cwd");

  r = await run("find", ["/nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /ENOENT/);
  assert.match(r.err, /\/nope/);
});

test("find caps its results at 1000 and says so once", async () => {
  const tree = { "/": { type: "dir" }, "/many": { type: "dir" } };
  for (let i = 0; i < 1005; i++) tree["/many/f" + String(i).padStart(4, "0")] = { type: "file", text: "" };
  const fs = fakeFs(tree);
  const r = await run("find", ["/many", "*"], { fs: fs });
  assert.equal(r.code, 0);
  assert.equal(r.lines.length, 1001, "1000 results and one notice");
  assert.equal(r.lines[1000], "...", "the notice is a single ... line");
});

test("diff is 0 for equal files, 1 for different ones and 2 without two files", async () => {
  let r = await run("diff", ["/same1.txt", "/same2.txt"]);
  assert.equal(r.code, 0, "equal files");
  assert.equal(r.out.trim(), "", "nothing to show");

  r = await run("diff", ["/old.txt", "/new.txt"]);
  assert.equal(r.code, 1, "different files");
  assert.ok(r.out.includes("---"), "the old header");
  assert.ok(r.out.includes("+++"), "the new header");
  const lines = r.lines;
  assert.ok(lines.some((l) => l.startsWith("-") && l.includes("old") && !l.startsWith("---")), "the removed line");
  assert.ok(lines.some((l) => l.startsWith("+") && l.includes("new") && !l.startsWith("+++")), "the added line");

  r = await run("diff", ["/same1.txt"]);
  assert.equal(r.code, 2, "one file is a usage error");
  assert.ok(usageOf(r.err));

  r = await run("diff", ["/a.txt", "/nope"]);
  assert.equal(r.code, 1, "a missing file is a failure");
  assert.match(r.err, /ENOENT/);
});

test("diff over 400 lines falls back to a whole-file replacement diff", async () => {
  const n = 401;
  const oldLines = Array.from({ length: n }, (_, i) => "old" + i);
  const newLines = Array.from({ length: n }, (_, i) => "new" + i);
  const tree = {
    "/": { type: "dir" },
    "/big1.txt": { type: "file", text: oldLines.join("\n") + "\n" },
    "/big2.txt": { type: "file", text: newLines.join("\n") + "\n" },
  };
  const r = await run("diff", ["/big1.txt", "/big2.txt"], { fs: fakeFs(tree) });
  assert.equal(r.code, 1, "different files");
  assert.ok(r.lines[0].startsWith("---") && r.lines[0].includes("/big1.txt"), "the old header");
  assert.ok(r.lines[1].startsWith("+++") && r.lines[1].includes("/big2.txt"), "the new header");
  const body = r.lines.slice(2);
  const removed = body.filter((l) => l.startsWith("-"));
  const added = body.filter((l) => l.startsWith("+"));
  assert.equal(removed.length, n, "every old line is removed");
  assert.equal(added.length, n, "every new line is added");
  assert.equal(body.length, 2 * n, "a replacement, not an LCS");
  assert.ok(removed.includes("-old0") && removed.includes("-old400"));
  assert.ok(added.includes("+new0") && added.includes("+new400"));
  assert.equal(body.some((l) => l.startsWith(" ")), false, "nothing is kept in common");
});
