// runtime/terminal/term-parser.js (M2): tokens to an AST.
// The frozen contract (docs/design/terminal-progress.md 4.3 / 8.2):
//   LopdaTermParser.parse(tokens) -> {ok:true, ast} | {ok:false, error:{code:"syntax", message, at}}
//   Script   = {type:"script", items:[Pipeline]}
//   Pipeline = {type:"pipeline", sep:null|";"|"&&", calls:[Call]}
//   Call     = {type:"call", argv:[string], redirs:[{op:">"|">>", target:string}]}
// sep is the separator before this pipeline. Empty commands, dangling operators and a missing
// redirection target are syntax errors. Parsing never executes anything.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, runScript } from "./helpers.mjs";

function need(file) {
  try { read(file); } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M2 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
need("runtime/terminal/term-parser.js");
const ctx = runScript("runtime/terminal/term-parser.js", {});
const P = ctx.LopdaTermParser;
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const w = (value, at = 0) => ({ type: "word", value, at });
const o = (value, at = 0) => ({ type: "op", value, at });
const token = (t) => ({ ...t });
const call = (...argv) => ({ type: "call", argv, redirs: [] });
const callR = (argv, redirs) => ({ type: "call", argv, redirs });
const pipeline = (...calls) => ({ type: "pipeline", sep: null, calls });
const script = (...items) => ({ type: "script", items });
const ok = (ast) => ({ ok: true, ast });
const parse = (tokens) => plain(P.parse(tokens.map(token)));
const redir = (op, target) => ({ op, target });

test("create exposes parse", () => {
  assert.equal(typeof P.parse, "function");
});

test("an empty token list is an empty command, a syntax error", () => {
  /* the engine short-circuits a blank line; if tokens ever reach the parser with no word,
     the frozen grammar calls that an empty command (docs/design/terminal-progress.md 4.3). */
  const r = parse([]);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "syntax");
});

test("one call with arguments, including values with spaces and quotes already resolved", () => {
  assert.deepEqual(parse([w("echo")]), ok(script(pipeline(call("echo")))));
  assert.deepEqual(parse([w("echo"), w("hi")]), ok(script(pipeline(call("echo", "hi")))));
  assert.deepEqual(
    parse([w("echo"), w("a"), w("b"), w("c")]),
    ok(script(pipeline(call("echo", "a", "b", "c")))),
  );
  assert.deepEqual(
    parse([w("echo"), w("hello world"), w("it's"), w("")]),
    ok(script(pipeline(call("echo", "hello world", "it's", "")))),
  );
});

test("a pipeline is one item with every call in order", () => {
  assert.deepEqual(
    parse([w("a"), o("|"), w("b")]),
    ok(script(pipeline(call("a"), call("b")))),
  );
  assert.deepEqual(
    parse([w("a"), o("|"), w("b"), o("|"), w("c")]),
    ok(script(pipeline(call("a"), call("b"), call("c")))),
  );
});

test("redirection on a call, including the last call of a pipeline", () => {
  assert.deepEqual(
    parse([w("a"), o(">"), w("f")]),
    ok(script(pipeline(callR(["a"], [redir(">", "f")])))),
  );
  assert.deepEqual(
    parse([w("a"), o(">>"), w("f")]),
    ok(script(pipeline(callR(["a"], [redir(">>", "f")])))),
  );
  assert.deepEqual(
    parse([w("a"), o("|"), w("b"), o(">"), w("f")]),
    ok(script(pipeline(call("a"), callR(["b"], [redir(">", "f")])))),
  );
  assert.deepEqual(
    parse([w("a"), w("x"), o(">"), w("my file")]),
    ok(script(pipeline(callR(["a", "x"], [redir(">", "my file")])))),
  );
});

test("a redirected call followed by a pipe is a syntax error", () => {
  for (const tokens of [
    [w("a"), o(">"), w("f"), o("|"), w("b")],
    [w("a"), o(">>"), w("f"), o("|"), w("b")],
    [w("a"), o(">"), w("f"), o("|")],
  ]) {
    const r = parse(tokens);
    assert.equal(r.ok, false, JSON.stringify(tokens));
    assert.equal(r.error.code, "syntax", JSON.stringify(tokens));
  }
});

test("separators are kept on the pipeline they introduce", () => {
  assert.deepEqual(
    parse([w("a"), o(";"), w("b")]),
    ok(script(pipeline(call("a")), { type: "pipeline", sep: ";", calls: [call("b")] })),
  );
  assert.deepEqual(
    parse([w("a"), o("&&"), w("b")]),
    ok(script(pipeline(call("a")), { type: "pipeline", sep: "&&", calls: [call("b")] })),
  );
  assert.deepEqual(
    parse([w("a"), o(";"), w("b"), o("&&"), w("c"), o(";"), w("d")]),
    ok(script(
      pipeline(call("a")),
      { type: "pipeline", sep: ";", calls: [call("b")] },
      { type: "pipeline", sep: "&&", calls: [call("c")] },
      { type: "pipeline", sep: ";", calls: [call("d")] },
    )),
  );
});

test("empty commands and dangling operators are syntax errors", () => {
  const cases = [
    [o(";"), w("a")],
    [o("&&"), w("a")],
    [o("|"), w("a")],
    [w("a"), o(";")],
    [w("a"), o("&&")],
    [w("a"), o("|")],
    [w("a"), o(";"), o(";"), w("b")],
    [w("a"), o("&&"), o("&&"), w("b")],
    [w("a"), o("|"), o("|"), w("b")],
    [w("a"), o("|"), o(";"), w("b")],
    [w("a"), o(";"), o("|"), w("b")],
    [w("a"), o("&&"), o(";"), w("b")],
  ];
  for (const tokens of cases) {
    const r = parse(tokens);
    assert.equal(r.ok, false, JSON.stringify(tokens));
    assert.equal(r.error.code, "syntax", JSON.stringify(tokens));
    assert.equal(typeof r.error.message, "string", JSON.stringify(tokens));
    assert.ok(r.error.message.length > 0, JSON.stringify(tokens));
    assert.equal(typeof r.error.at, "number", JSON.stringify(tokens));
  }
});

test("a redirection without a target is a syntax error", () => {
  for (const tokens of [
    [w("a"), o(">")],
    [w("a"), o(">>")],
    [w("a"), o(">"), o("|"), w("b")],
    [w("a"), o(">>"), o(";"), w("b")],
    [w("a"), o(">"), o(">"), w("f")],
  ]) {
    const r = parse(tokens);
    assert.equal(r.ok, false, JSON.stringify(tokens));
    assert.equal(r.error.code, "syntax", JSON.stringify(tokens));
  }
});

test("error positions point at the operator that broke the grammar", () => {
  let r = parse([w("a"), o(">", 2)]);
  assert.equal(r.ok, false);
  assert.equal(r.error.at, 2, "> without a target");
  r = parse([w("a"), o(">>", 2)]);
  assert.equal(r.ok, false);
  assert.equal(r.error.at, 2, ">> without a target");
  r = parse([w("a"), o(">", 2), w("f", 4), o("|", 6), w("b", 8)]);
  assert.equal(r.ok, false);
  assert.equal(r.error.at, 6, "a redirect followed by a pipe points at the pipe");
});

test("parsing is pure: tokens are untouched, the same tokens parse twice the same, nothing runs", () => {
  ctx.__ran = 0;
  ctx.probe = function () { ctx.__ran++; };
  const tokens = [w("probe"), o(">"), w("f"), o(";"), w("echo"), w("hi")];
  const before = JSON.stringify(tokens);
  const first = parse(tokens);
  assert.equal(first.ok, true);
  assert.equal(ctx.__ran, 0, "parse did not execute a command");
  assert.equal(JSON.stringify(tokens), before, "parse did not change the tokens");
  assert.deepEqual(parse(tokens), first, "the same tokens give the same AST");
  assert.deepEqual(
    parse([w("probe")]),
    ok(script(pipeline(call("probe")))),
    "a command name is only a word in the AST",
  );
});

test("syntax errors carry a localization key besides code, message and position", () => {
  const cases = [
    [[], "empty"],
    [[o(";"), w("a")], "empty"],
    [[o("&&"), w("a")], "empty"],
    [[o("|"), w("a")], "empty"],
    [[w("a"), o(";")], "empty"],
    [[w("a"), o("&&")], "empty"],
    [[w("a"), o("|")], "empty"],
    [[w("a"), o(";"), o(";"), w("b")], "empty"],
    [[w("a"), o(">")], "redirect"],
    [[w("a"), o(">>")], "redirect"],
    [[w("a"), o(">"), o("|"), w("b")], "redirect"],
    [[w("a"), o(">"), w("f"), o("|"), w("b")], "redirectpipe"],
    [[w("a"), o(">>"), w("f"), o("|"), w("b")], "redirectpipe"],
    /* the only way a token that is neither a separator nor part of a call reaches the
       "expected ; or &&" path: a malformed op. It still pins that message's key. */
    [[w("a"), { type: "op", value: "&", at: 2 }], "separator"],
  ];
  for (const [tokens, key] of cases) {
    const r = parse(tokens);
    assert.equal(r.ok, false, JSON.stringify(tokens));
    assert.equal(r.error.code, "syntax", JSON.stringify(tokens));
    assert.equal(r.error.key, key, JSON.stringify(tokens) + " has key " + key);
    assert.equal(typeof r.error.message, "string", JSON.stringify(tokens));
    assert.ok(r.error.message.length > 0, JSON.stringify(tokens));
    assert.equal(typeof r.error.at, "number", JSON.stringify(tokens));
  }
});
