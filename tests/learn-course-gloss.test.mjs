// tools/learn-course.mjs for a course for two audiences (gloss "ui", sdk/lo-course.js 0.3.0): the checks any such
// target calls (checkGlossPair, checkHook) and course.json's "gloss". Imported, not run: the tool's main runs only
// as a command. The en and zh courses' own checks are tests/learn-course*.test.mjs, unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir, tool } from "./helpers.mjs";
import { checkGlossPair, checkHook, glossOfMeta, errors } from "../tools/learn-course.mjs";

const ctx = (over = {}) => ({ file: "course/u3-1.json", id: "u3-1", glossPair: true, limits: { hook: 16 }, ...over });
/* the errors one call wrote, and the list emptied for the next */
function take(fn) { errors.length = 0; fn(); return errors.splice(0); }

test("gloss pair: both glosses present passes; each missing or empty one is named", () => {
  assert.deepEqual(take(() => assert.equal(checkGlossPair(ctx(), "lines[0]", { fr: "Merci.", zh: "谢谢。", en: "Thank you." }), true)), []);
  let e = take(() => assert.equal(checkGlossPair(ctx(), "lines[0]", { fr: "Merci.", zh: "谢谢。" }), false));
  assert.equal(e.length, 1);
  assert.match(e[0], /^course\/u3-1\.json: u3-1: lines\[0\]\.en: must be a non-empty string$/);
  e = take(() => checkGlossPair(ctx(), "lines[1].wrong[0].oops", { zh: " ", en: "Sorry?" }));
  assert.match(e[0], /lines\[1\]\.wrong\[0\]\.oops\.zh: must be a non-empty string/);
  e = take(() => checkGlossPair(ctx(), "lines[2]", "Merci"));
  assert.match(e[0], /lines\[2\]: must be an object with zh and en/);
});

test("gloss pair: each side by its own course's rule (lengths, glyphs, two lines of English)", () => {
  let e = take(() => checkGlossPair(ctx(), "lines[0]", { zh: "一".repeat(25), en: "ok" }));
  assert.match(e[0], /lines\[0\]\.zh: 25 characters \(at most 24\)/);
  e = take(() => checkGlossPair(ctx(), "teach[0]", { zh: "一".repeat(13), en: "x".repeat(21) }, true));
  assert.deepEqual(e.map((s) => s.replace(/^.*?: u3-1: /, "")), ["teach[0].zh: 13 characters (at most 12)", "teach[0].en: 21 characters (at most 20)"]);
  e = take(() => checkGlossPair(ctx(), "lines[0]", { zh: "好", en: "A coffee ☕" }));
  assert.match(e[0], /lines\[0\]\.en: missing glyphs: ☕/);
  e = take(() => checkGlossPair(ctx(), "lines[0]", { zh: "好", en: "word ".repeat(11).trim() + " and more words here to spill" }));
  assert.ok(e.some((s) => /lines\[0\]\.en: wraps to \d lines/.test(s)) || e.some((s) => /at most 60/.test(s)), e.join("\n"));
});

test("hook: a string or a {zh, en} pair, each side checked; a pair needs a pair course", () => {
  assert.deepEqual(take(() => checkHook(ctx(), "teach[0].hook", "bohn-ZHOOR")), []);
  assert.deepEqual(take(() => checkHook(ctx(), "teach[0].hook", { zh: "蹦猪", en: "bohn-ZHOOR" })), []);
  assert.deepEqual(take(() => checkHook(ctx(), "teach[0].hook", { en: "mair-SEE" })), [], "one side may be left out");
  assert.deepEqual(take(() => checkHook(ctx(), "teach[0].hook", undefined)), []);
  let e = take(() => checkHook(ctx(), "teach[0].hook", { zh: "", en: "x".repeat(17) }));
  assert.deepEqual(e.map((s) => s.replace(/^.*?: u3-1: /, "")), ["teach[0].hook.zh: must be a non-empty string", "teach[0].hook.en: 17 characters (at most 16)"]);
  e = take(() => checkHook(ctx(), "teach[0].hook", { fr: "x" }));
  assert.match(e[0], /teach\[0\]\.hook\.fr: a hook pair has only zh and en/);
  e = take(() => checkHook(ctx(), "teach[0].hook", {}));
  assert.match(e[0], /teach\[0\]\.hook: a pair needs zh, en or both/);
  e = take(() => checkHook(ctx({ glossPair: false }), "teach[0].hook", { zh: "蹦猪", en: "x" }));
  assert.match(e[0], /teach\[0\]\.hook: must be a non-empty string/, "a one-gloss course's hook is a string");
  e = take(() => checkHook(ctx({ limits: { hook: 4 } }), "teach[0].hook", { en: "abcde" }));
  assert.match(e[0], /5 characters \(at most 4\)/, "the profile's own limit");
});

test("course.json gloss: absent is one gloss, ui is a pair, anything else is an error; never with en or zh", () => {
  assert.equal(take(() => assert.equal(glossOfMeta({ target: "fr" }, "fr"), false)).length, 0);
  assert.equal(take(() => assert.equal(glossOfMeta({ target: "fr", gloss: "ui" }, "fr"), true)).length, 0);
  assert.match(take(() => assert.equal(glossOfMeta({ target: "fr", gloss: ["zh", "en"] }, "fr"), null))[0], /gloss: must be "ui" or left out/);
  assert.match(take(() => assert.equal(glossOfMeta({ target: "zh", gloss: "ui" }, "zh"), null))[0], /"ui" is for a target other than en and zh/);
  assert.match(take(() => glossOfMeta({ target: "en", gloss: "ui" }, "en"))[0], /the en course's gloss/);
});

test("the command: a zh course whose course.json says gloss ui is refused", (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, "course"));
  writeFileSync(join(dir, "course", "course.json"), JSON.stringify({ target: "zh", gloss: "ui" }));
  const r = tool("learn-course.mjs", dir, "--check");
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /course\/course\.json: -: gloss: "ui" is for a target other than en and zh/);
});
