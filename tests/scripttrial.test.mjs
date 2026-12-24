// runtime/scripttrial.js: the pure half of a script's trial run (decisions.md section 128): what counts as a problem, which ones
// are worth a repair without asking, joining a file that was cut off, and the one question before a guess. The half that runs
// inside the frame is covered in a browser (tests/e2e-scripts-trial.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { runScript, read } from "./helpers.mjs";

const T = runScript("runtime/scripttrial.js", {}).LopdaTrial;
const plain = (v) => JSON.parse(JSON.stringify(v));
const LOOK = { w: 331, h: 473, blank: false, low: [], far: false, over: 0, wide: [] };
const seen = (o) => Object.assign({ errors: [], top: [], look: LOOK, blocked: [] }, o);

test("isCut: a page without its end is cut; a snippet, a whole page and one that only left </html> out are not", () => {
  assert.equal(T.isCut("<!doctype html><html><body><script>var a=1; function f("), true);
  assert.equal(T.isCut("```html\n<!doctype html><body>half"), true);
  assert.equal(T.isCut("<!doctype html><html><body>x</body></html>"), false);
  assert.equal(T.isCut("<!doctype html><title>t</title><script>f();</script>\n```"), false);
  assert.equal(T.isCut("<!doctype html><p>x</p></body>"), false);
  assert.equal(T.isCut("var x = 1;"), false);
  assert.equal(T.isCut(""), false);
});

test("stitch: the rest joins the half; a fence, a repeated tail and a fresh start are handled", () => {
  const whole = "<!doctype html>\n<html><body><script>function draw(){ ctx.fillRect(0,0,W,H); }\ndraw();</script></body></html>";
  const at = whole.indexOf("fillRect") + 4, head = whole.slice(0, at);
  assert.equal(T.stitch(head, whole.slice(at)), whole);
  assert.equal(T.stitch(head, "```html\n" + whole.slice(at)), whole, "a fence is dropped");
  assert.equal(T.stitch(head, whole.slice(at - 30)), whole, "a repeated tail is not doubled");
  assert.equal(T.stitch(head, whole), whole, "an answer that starts over replaces the half");
});

test("judge: nothing wrong is an empty list; faults that make a program useless are worth a repair, layout is only said", () => {
  assert.deepEqual(plain(T.judge(seen())), []);
  const err = plain(T.judge(seen({ errors: [{ msg: "TypeError: a is not a function", src: "a();", stack: "" }, { msg: "TypeError: a is not a function" }] })));
  assert.deepEqual(err.map((p) => [p.kind, p.auto]), [["error", true]], "the same error is told once");
  assert.equal(err[0].src, "a();");
  assert.deepEqual(plain(T.judge(seen({ look: { ...LOOK, blank: true } }))).map((p) => [p.kind, p.auto]), [["blank", true]]);
  assert.deepEqual(plain(T.judge(seen({ look: null }))).map((p) => p.kind), ["hang"], "no answer at all");
  assert.deepEqual(plain(T.judge(seen({ look: { ...LOOK, low: ["button#go「开始」"], far: true } }))).map((p) => [p.kind, p.auto]), [["low", true]], "a key nobody can reach");
  assert.deepEqual(plain(T.judge(seen({ look: { ...LOOK, low: ["canvas"], far: false } }))).map((p) => [p.kind, p.auto]), [["low", false]]);
  assert.deepEqual(plain(T.judge(seen({ look: { ...LOOK, over: 40, wide: ["div.row"] } }))).map((p) => [p.kind, p.auto, p.n]), [["wide", false, 40]]);
  const net = plain(T.judge(seen({ blocked: [{ what: "script-src-elem", url: "https://cdn.example/x.js" }, { what: "font-src", url: "https://f.example/a.woff" }, { what: "script-src", url: "eval" }] })));
  assert.deepEqual(net.map((p) => [p.kind, p.auto]), [["net", true], ["net", false]]);
});

test("judge: what the trial itself causes is not the program's fault", () => {
  for (const msg of ["ResizeObserver loop completed with undelivered notifications.", "Promise: NotAllowedError: play() failed",
    "NotFoundError: Failed to execute 'setPointerCapture' on 'Element'"]) {
    assert.deepEqual(plain(T.judge(seen({ errors: [{ msg }] }))), [], msg);
  }
});

test("page: the probe goes in ahead of the program, and only the second try wraps its scripts", () => {
  const ctx = runScript("sdk/pad-shim.js", {});
  const wrap = vm.runInContext("lopdaWrapApp", ctx);
  const html = "<!doctype html>\n<html><head><title>t</title></head><body>\n<script>\nlet a = 1;\n</script>\n<script type=\"module\">x</script></body></html>";
  const doc = T.page(html, wrap, { lang: "zh" }, false);
  assert.ok(doc.indexOf("__lpTell") > 0 && doc.indexOf("__lpTell") < doc.indexOf("let a = 1;"));
  assert.ok(doc.indexOf("lopdaPadShim") < doc.indexOf("__lpTell"), "after the PAD bridge");
  assert.ok(doc.includes("<script>\nlet a = 1;\n</script>"), "the program itself is untouched");
  const top = T.page(html, wrap, { lang: "zh" }, true);
  assert.ok(top.includes("<script>try{\nlet a = 1;\n\n}catch(e){window.__lpTell(e);throw e;}</script>"));
  assert.ok(top.includes('<script type="module">x</script>'));
  /* the line an error names is found again in the program */
  const shift = doc.split("\n").length - html.split("\n").length;
  const line = doc.split("\n").indexOf("let a = 1;") + 1;
  assert.equal(T.lineOf(html, { line }, shift), "let a = 1;");
  assert.equal(T.lineOf(html, { stack: `f@about:srcdoc:${line}:3` }, shift), "let a = 1;");
  assert.equal(T.lineOf(html, {}, shift), "");
  /* a program on one line: the part around the column, not its first 120 characters */
  const long = "x();".repeat(100) + "later();" + "y();".repeat(100);
  assert.match(T.lineOf(long, { stack: "f@about:srcdoc:1:401" }, 0), /later\(\);/);
  assert.equal(T.lineOf(long, { stack: "f@about:srcdoc:1:401" }, 0).length, 120);
  assert.match(T.lineOf(long + "end();", { line: 1, stack: "at f (about:srcdoc:1:805)" }, 0), /end\(\);$/);
  assert.match(T.lineOf(long, { line: 1 }, 0), /^x\(\);/);
});

test("syntax: the engine's own words for a script that cannot be parsed", () => {
  assert.match(T.syntax("<script>var a = ;</script>"), /^SyntaxError: /);
  assert.equal(T.syntax("<script>var a = 1;</script><script type=\"application/json\">{</script>"), "");
});

test("answer: PAD during a trial reads a copy, keeps nothing and refuses the rest", () => {
  const kv = { best: 3 };
  assert.deepEqual(plain(T.answer({ op: "load", k: "best", i: 1 }, kv)), { op: "loaded", i: 1, v: 3 });
  assert.equal(T.answer({ op: "load", k: "none", i: 2 }, kv).v, null);
  assert.equal(T.answer({ op: "save", k: "best", v: 9 }, kv), null);
  assert.equal(kv.best, 9);
  assert.equal(T.answer({ op: "file", kind: "import", i: 3 }, kv).v, null);
  assert.equal(T.answer({ op: "notes", i: 4 }, kv).v, "denied");
  assert.equal(T.answer({ op: "ai", i: 5 }, kv).error, "nokey");
  assert.equal(T.answer({ op: "sfx", name: "ok" }, kv), null);
});

test("vague and question: a few words are asked about, a written idea is not, and only a well-formed question counts", () => {
  for (const s of ["", "一个番茄钟", "做个好玩的游戏", "a snake game"]) assert.equal(T.vague(s), true, s);
  assert.equal(T.vague("一个切水果游戏。手指滑动切开水果，切到炸弹就结束"), false);
  assert.equal(T.vague("A water log with a big glass that fills a step on every tap and a chart"), false);
  assert.deepEqual(plain(T.question('好的：{"q":"怎么操作？","a":["点屏幕","方向键","倾斜","声音"]}')), { q: "怎么操作？", a: ["点屏幕", "方向键", "倾斜"] });
  for (const s of ['{"q":"","a":[]}', '{"q":"x","a":["one"]}', "<!doctype html>", "", "{bad"]) assert.equal(T.question(s), null, s);
});

test("the probe stands alone: it is injected as text", () => {
  const src = read("runtime/scripttrial.js"), body = T.probe.toString();
  assert.ok(src.includes(body));
  assert.doesNotThrow(() => new vm.Script("(" + body + ")"));
  assert.ok(!/<\/script/i.test(body));
});
