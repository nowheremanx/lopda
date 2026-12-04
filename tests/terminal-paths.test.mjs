// runtime/terminal/term-paths.js (M3): the virtual filesystem's path resolver.
//   LopdaTermPaths.resolve(cwd, path) -> {ok:true, path} | {ok:false, code:"EINVAL", message}
// Absolute and relative paths, `.` / `..` (never above /), repeated slashes, a trailing slash and
// Unicode all normalise; NUL, a non-string and a path over 1024 characters are EINVAL.
// The frozen contract is docs/design/terminal-progress.md 9.2 and 4.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, runScript } from "./helpers.mjs";

const FILE = "runtime/terminal/term-paths.js";
try {
  read(FILE);
} catch (e) {
  if (e && e.code === "ENOENT") throw new Error("M3 module missing: " + FILE + " (the implementer has not landed it yet)");
  throw e;
}
const ctx = runScript(FILE, {});
const P = ctx.LopdaTermPaths;
if (!P || typeof P.resolve !== "function") throw new Error("LopdaTermPaths.resolve is not exported by " + FILE);

function ok(cwd, path, want) {
  let r;
  assert.doesNotThrow(() => { r = P.resolve(cwd, path); }, "resolve(" + JSON.stringify(cwd) + ", " + JSON.stringify(path) + ") threw");
  assert.ok(r && r.ok === true, "resolve(" + JSON.stringify(cwd) + ", " + JSON.stringify(path) + ") should resolve, got " + JSON.stringify(r));
  assert.equal(typeof r.path, "string", "path is a string");
  assert.equal(r.path, want, "resolve(" + JSON.stringify(cwd) + ", " + JSON.stringify(path) + ")");
  assert.equal(r.path.charAt(0), "/", "a resolved path is absolute: " + r.path);
}

function bad(cwd, path) {
  let r;
  assert.doesNotThrow(() => { r = P.resolve(cwd, path); }, "resolve(" + JSON.stringify(cwd) + ", " + JSON.stringify(path) + ") threw instead of answering");
  assert.ok(r && r.ok === false, "resolve(" + JSON.stringify(cwd) + ", " + JSON.stringify(path) + ") should be rejected, got " + JSON.stringify(r));
  assert.equal(r.code, "EINVAL", "a bad path is EINVAL: " + JSON.stringify(path));
  assert.equal(typeof r.message, "string", "the error carries a message");
}

test("absolute paths are taken as they are and normalised", () => {
  ok("/", "/", "/");
  ok("/a", "/", "/");
  ok("/a/b", "/x", "/x");
  ok("/a/b", "/x/y.txt", "/x/y.txt");
  ok("/a/b/c", "/x/../y", "/y");
  ok("/a/b/c", "/x/./y/", "/x/y");
  ok("/a/b/c", "/x//y///z", "/x/y/z");
  ok("/a/b", "/x/../../y", "/y", "above root clamps, even from an absolute path");
});

test("a relative path joins the current directory", () => {
  ok("/", "a", "/a");
  ok("/", "a/b", "/a/b");
  ok("/a", "b", "/a/b");
  ok("/a/b", "c/d.txt", "/a/b/c/d.txt");
  ok("/a/b", "../c", "/a/c");
  ok("/a/b/c", "../../d", "/a/d");
  ok("/system", "info", "/system/info");
});

test(". is the current directory", () => {
  ok("/", ".", "/");
  ok("/a/b", ".", "/a/b");
  ok("/a/b", "./c", "/a/b/c");
  ok("/a/b", ".//c", "/a/b/c");
  ok("/a/b", ".", "/a/b");
});

test(".. never climbs above the virtual root", () => {
  ok("/", "..", "/");
  ok("/a", "..", "/");
  ok("/a/b", "..", "/a");
  ok("/a/b", "../..", "/");
  ok("/a/b", "../../..", "/");
  ok("/", "../..", "/");
  ok("/a", "../../x", "/x", "clamping happens at / and then the rest resolves");
  ok("/a/b", ".././../x", "/x");
  ok("/a/b", "..", "/a");
  ok("/a/b/", "..", "/a");
});

test("repeated slashes collapse", () => {
  ok("/", "//a///b", "/a/b");
  ok("/a", "//b", "/b", "a leading slash still makes the path absolute");
  ok("/", "///", "/");
  ok("/", "//", "/");
  ok("/a//b", "c", "/a/b/c", "the cwd is normalised too");
});

test("a trailing slash is dropped from the normalised path", () => {
  ok("/", "/a/b/", "/a/b");
  ok("/", "/a//", "/a");
  ok("/", "/", "/");
  ok("/a", "b/", "/a/b");
  ok("/", "/a/b/../", "/a");
});

test("an empty path is the current directory", () => {
  /* 9.2 lists exactly NUL, a non-string and over 1024 characters as rejected; an empty path is not
     one of them, and joining nothing to the cwd is the path behaviour a shell shows for it */
  ok("/", "", "/");
  ok("/a/b", "", "/a/b");
  ok("/system", "", "/system");
});

test("Unicode paths survive normalisation unchanged", () => {
  ok("/", "/笔记/日记.md", "/笔记/日记.md");
  ok("/笔记", "旅行.md", "/笔记/旅行.md");
  ok("/用户", "文件 名/ü.txt", "/用户/文件 名/ü.txt");
  ok("/", "/日本語/テスト", "/日本語/テスト");
  const composed = "/café/naïve.txt";
  ok("/", composed, composed);
  /* a combining sequence is kept as typed, not silently rewritten */
  const combining = "/cafe\u0301/x";
  ok("/", combining, combining);
});

test("~ is not expanded", () => {
  ok("/", "~", "/~");
  ok("/home", "~", "/home/~");
  ok("/", "~/x", "/~/x");
});

test("a NUL byte is EINVAL", () => {
  bad("/", "/a\0b");
  bad("/", "\0");
  bad("/", "a\0");
  bad("/a", "b\0c");
  bad("/", "/a/b\0");
});

test("a non-string path is EINVAL", () => {
  for (const value of [null, undefined, 42, 0, true, false, {}, [], ["a"], function () {}, Symbol("x")]) {
    bad("/", value);
  }
});

test("a path over 1024 characters is EINVAL, and 1024 is accepted", () => {
  const atLimit = "/" + "a".repeat(1023);
  assert.equal(atLimit.length, 1024);
  ok("/", atLimit, atLimit, "the limit itself is allowed");

  const overLimit = "/" + "a".repeat(1024);
  assert.equal(overLimit.length, 1025);
  bad("/", overLimit);

  bad("/", "/" + "a/".repeat(1000));
  bad("/anything", "x".repeat(2000));
});

test("the cwd is normalised before the join", () => {
  ok("/a/./b/", "..", "/a");
  ok("/a//b", "../c", "/a/c");
  ok("/", "/a/../b/./c", "/b/c");
});

test("resolving a resolved path is idempotent", () => {
  for (const [cwd, path] of [["/", "a/../b"], ["/a", "../b/./c"], ["/x/y", "/z//w/"]]) {
    const first = P.resolve(cwd, path);
    assert.ok(first.ok, path);
    ok("/", first.path, first.path);
  }
});

test("a failure never carries a path that callers might use", () => {
  const r = P.resolve("/", "/a\0b");
  assert.equal(r.ok, false);
  assert.equal(r.code, "EINVAL");
  assert.equal(r.path, undefined, "a rejected resolve has no path");
});
