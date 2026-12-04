// runtime/terminal/term-stream.js (M2): the chunks, the capture buffer and the bounded pipe.
// The frozen contract (docs/design/terminal-progress.md 4.3 / 8.2):
//   Chunk  = {kind:"text", text} | {kind:"lines", lines:[string]} | {kind:"json", value}
//   Writer = {write(chunk) -> Promise, close() -> Promise}
//   Reader = {read() -> Promise<Chunk|null>, close() -> Promise,
//             text() -> Promise<string>, lines() -> Promise<string[]>, json() -> Promise<any>}
//   LopdaTermStream.text(str), .lines(arr), .json(value)
//   LopdaTermStream.buffer(capBytes) -> {writer, reader, size, truncated}
//   LopdaTermStream.pipe(highWater) -> {writer, reader}
// reader.close() makes later writes reject {code:"EPIPE"}.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, runScript } from "./helpers.mjs";

function need(file) {
  try { read(file); } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M2 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
need("runtime/terminal/term-stream.js");
const ctx = runScript("runtime/terminal/term-stream.js", {});
const S = ctx.LopdaTermStream;
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/* size and truncated may be plain values or getters; both readings are accepted */
const value = (v) => (typeof v === "function" ? v() : v);
const tick = () => new Promise((resolve) => setImmediate(resolve));
const text = (t) => S.text(t);
const lines = (a) => S.lines(a);
const json = (v) => S.json(v);

function buffer(cap) {
  const b = S.buffer(cap);
  assert.equal(typeof b.writer.write, "function");
  assert.equal(typeof b.writer.close, "function");
  assert.equal(typeof b.reader.read, "function");
  assert.equal(typeof b.reader.close, "function");
  return b;
}
function pipe(highWater) {
  const p = S.pipe(highWater);
  assert.equal(typeof p.writer.write, "function");
  assert.equal(typeof p.writer.close, "function");
  assert.equal(typeof p.reader.read, "function");
  assert.equal(typeof p.reader.close, "function");
  return p;
}

test("text, lines and json make the three chunk kinds", () => {
  assert.deepEqual(plain(S.text("hi")), { kind: "text", text: "hi" });
  assert.deepEqual(plain(S.lines(["a", "b"])), { kind: "lines", lines: ["a", "b"] });
  assert.deepEqual(plain(S.json({ a: 1 })), { kind: "json", value: { a: 1 } });
  assert.deepEqual(plain(S.json(null)), { kind: "json", value: null });
  assert.deepEqual(plain(S.text("")), { kind: "text", text: "" });
});

test("a buffer keeps the chunk order and ends at EOF", async () => {
  const b = buffer(64);
  await b.writer.write(text("a"));
  await b.writer.write(lines(["b", "c"]));
  await b.writer.write(json({ d: 4 }));
  await b.writer.close();

  assert.deepEqual(plain(await b.reader.read()), { kind: "text", text: "a" });
  assert.deepEqual(plain(await b.reader.read()), { kind: "lines", lines: ["b", "c"] });
  assert.deepEqual(plain(await b.reader.read()), { kind: "json", value: { d: 4 } });
  assert.equal(await b.reader.read(), null, "a closed, drained buffer is at EOF");
});

test("buffer text() joins the text chunks and counts its size", async () => {
  const b = buffer(64);
  await b.writer.write(text("ab"));
  await b.writer.write(text("cd"));
  await b.writer.close();
  assert.equal(await b.reader.text(), "abcd");
  assert.equal(value(b.size), 4);
  assert.equal(!!value(b.truncated), false);
});

test("buffer lines() splits text and text() renders a lines chunk with newlines", async () => {
  const a = buffer(64);
  await a.writer.write(text("one\ntwo"));
  await a.writer.close();
  assert.deepEqual(plain(await a.reader.lines()), ["one", "two"]);

  const b = buffer(64);
  await b.writer.write(lines(["x", "y"]));
  await b.writer.close();
  assert.equal(await b.reader.text(), "x\ny\n");
});

test("buffer json() reads a json chunk without a stringify cycle, and parses text JSON", async () => {
  const a = buffer(64);
  await a.writer.write(json({ a: 1, b: [2] }));
  await a.writer.close();
  assert.deepEqual(plain(await a.reader.json()), { a: 1, b: [2] });

  const b = buffer(64);
  await b.writer.write(text('{"c":3}'));
  await b.writer.close();
  assert.deepEqual(plain(await b.reader.json()), { c: 3 });
});

test("a buffer cap bounds the bytes it keeps and reports truncation", async () => {
  const b = buffer(8);
  await b.writer.write(text("abc"));
  await b.writer.write(text("defgh"));
  await b.writer.write(text("ij"));
  await b.writer.close();
  assert.ok(value(b.size) <= 8, "size stays under the cap: " + value(b.size));
  assert.equal(!!value(b.truncated), true, "the overflow is reported");
  assert.equal(await b.reader.text(), "abcdefgh", "the first 8 bytes are kept");
});

test("a pipe passes a chunk through and its writer closes the stream", async () => {
  const p = pipe(64);
  await p.writer.write(text("hello"));
  assert.deepEqual(plain(await p.reader.read()), { kind: "text", text: "hello" });
  await p.writer.close();
  assert.equal(await p.reader.read(), null);
});

test("a pipe writer parks at highWater until the reader takes data, in order", { timeout: 10000 }, async () => {
  const p = pipe(8);
  const total = 100;
  const pending = [];
  for (let i = 0; i < total; i++) pending.push(p.writer.write(text("abcd")));

  let settled = 0;
  for (const q of pending) q.then(() => settled++, () => settled++);
  await tick();
  await tick();
  assert.ok(settled < total, "the writer is parked with a bounded buffer (settled " + settled + "/" + total + ")");

  let got = "";
  for (let guard = 0; got.length < total * 4 && guard < total * 4; guard++) {
    const chunk = await p.reader.read();
    assert.ok(chunk, "the pipe still has data at read " + guard);
    got += chunk.text;
    await tick();
  }
  assert.equal(got, "abcd".repeat(total), "every write arrived, in order");
  await Promise.all(pending);
  await p.writer.close();
  assert.equal(await p.reader.read(), null);
});

test("reader.close() makes later writes reject EPIPE", async () => {
  const p = pipe(64);
  await p.writer.write(text("a"));
  await p.reader.close();
  await assert.rejects(p.writer.write(text("b")), (e) => e && e.code === "EPIPE", "the write rejects EPIPE");

  const b = buffer(64);
  await b.writer.write(text("a"));
  await b.reader.close();
  await assert.rejects(b.writer.write(text("b")), (e) => e && e.code === "EPIPE", "a buffer reader too");
});

test("closing a pipe while writers are parked settles them with EPIPE, not a hang", { timeout: 10000 }, async () => {
  const p = pipe(8);
  const pending = [];
  for (let i = 0; i < 50; i++) pending.push(p.writer.write(text("abcd")));
  await tick();
  await tick();
  await p.reader.close();

  const results = await Promise.allSettled(pending);
  assert.ok(results.some((r) => r.status === "rejected"), "at least one parked write was released by the close");
  for (const r of results) {
    if (r.status === "rejected") assert.equal(r.reason && r.reason.code, "EPIPE");
  }
});
