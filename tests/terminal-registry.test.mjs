// runtime/terminal/term-registry.js: the command registry the Terminal engine and every command module share.
// The contract is frozen at docs/design/terminal-progress.md 4.3 / 7.2:
//   LopdaTermRegistry.create() -> {add(spec), get(name), list(), names()}
// A spec is {name, summary, usage, input, output, execute}. Duplicates and malformed specs are refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const raw = runScript("runtime/terminal/term-registry.js", {}).LopdaTermRegistry;
// objects made inside the vm have another realm's prototypes; a JSON round trip lets deepEqual compare them
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function spec(name, extra) {
  return Object.assign({
    name,
    summary: "term.cmd." + name + ".summary",
    usage: name + " [text...]",
    input: null,
    output: "text",
    execute: function () { return Promise.resolve(0); },
  }, extra);
}

test("create returns a fresh registry with add, get, list and names", () => {
  const r = raw.create();
  for (const fn of ["add", "get", "list", "names"]) assert.equal(typeof r[fn], "function", fn);
  assert.deepEqual(plain(r.names()), []);
  assert.deepEqual(plain(r.list()), []);
  assert.ok(!r.get("help"), "an empty registry has no commands");
});

test("add / get / list / names keep insertion order and the spec's fields", () => {
  const r = raw.create();
  const alpha = spec("alpha"), beta = spec("beta", { input: ["text", "lines"], output: "lines", usage: "beta [x]" });
  r.add(alpha);
  r.add(beta);

  const a = r.get("alpha"), b = r.get("beta");
  assert.ok(a && b);
  for (const k of ["name", "summary", "usage", "input", "output"]) assert.equal(a[k], alpha[k], "alpha." + k);
  for (const k of ["name", "summary", "usage", "input", "output"]) assert.equal(b[k], beta[k], "beta." + k);
  assert.equal(a.execute, alpha.execute, "the execute function is kept");
  assert.equal(b.execute, beta.execute);
  assert.deepEqual(plain(a.input), null);

  assert.deepEqual(plain(r.names()), ["alpha", "beta"]);
  const list = r.list();
  assert.equal(list.length, 2);
  assert.deepEqual(plain(list.map((s) => s.name)), ["alpha", "beta"]);
  assert.ok(!r.get("gamma"), "an unknown name is not a command");
});

test("a duplicate name is refused and does not replace the first command", () => {
  const r = raw.create();
  const first = spec("echo");
  r.add(first);
  assert.throws(() => r.add(spec("echo")));
  assert.throws(() => r.add(spec("echo", { execute: function () { return Promise.resolve(1); } })));
  assert.equal(r.list().length, 1);
  assert.equal(r.get("echo").execute, first.execute, "the first spec is still the one registered");
  r.add(spec("clear"));
  assert.deepEqual(plain(r.names()), ["echo", "clear"]);
});

test("malformed specs are refused and leave the registry unchanged", () => {
  const r = raw.create();
  const bad = [
    null,
    undefined,
    "echo",
    42,
    {},
    { name: "" },
    { name: 3, execute: function () {} },
    { name: "noexecute" },
    { name: "badexecute", execute: "run" },
    { name: "nullexecute", execute: null },
  ];
  for (const s of bad) assert.throws(() => r.add(s), undefined, JSON.stringify(s));
  assert.deepEqual(plain(r.names()), []);
  // the registry still works after the refusals
  r.add(spec("echo"));
  assert.deepEqual(plain(r.names()), ["echo"]);
});

test("each create is independent", () => {
  const a = raw.create(), b = raw.create();
  a.add(spec("help"));
  assert.deepEqual(plain(a.names()), ["help"]);
  assert.deepEqual(plain(b.names()), []);
  b.add(spec("clear"));
  assert.deepEqual(plain(a.names()), ["help"]);
  assert.deepEqual(plain(b.names()), ["clear"]);
});
