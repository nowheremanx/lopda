// runtime/terminal/term-vfs.js (M3): the provider router over the virtual filesystem.
//   LopdaTermVFS.create({providers}) -> {resolve, stat, list, read, write, remove, mkdir, exists, resetTmp}
//   Entry = {name, path, type:"file"|"dir", size, mtime, readonly, provider}
//   Value = Chunk ({kind:"text"|"lines"|"json"})
//   Errors reject {code, message}; a mount is the longest whole-segment prefix and / lists the mounts.
// No real storage is touched: the providers below are small in-memory fakes that record what the
// router asked them to do. Frozen contract: docs/design/terminal-progress.md 9.2 and 4.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = ["runtime/terminal/term-paths.js", "runtime/terminal/term-vfs.js"];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M3 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
const ctx = runScript(FILES[0], {});
vm.runInContext(read(FILES[1]), ctx, { filename: FILES[1] });
const VFS = ctx.LopdaTermVFS;
if (!VFS || typeof VFS.create !== "function") throw new Error("LopdaTermVFS.create is not exported by " + FILES[1]);

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/* ---------- a small in-memory provider ----------
   It accepts either the virtual path ("/saves/x") or a path relative to its mount ("/x"): the
   frozen interfaces do not say which the router hands a provider, and both must keep working. */
function provider(id, mount, tree, opts) {
  opts = opts || {};
  const caps = Object.assign({ read: true, write: false, remove: false, mkdir: false, list: true }, opts.caps || {});
  const fail = opts.fail || {};
  const files = {};
  Object.keys(tree || {}).forEach(function (k) { files[k] = Object.assign({}, tree[k]); });
  const calls = { read: [], write: [], remove: [], mkdir: [], list: [], stat: [] };

  function relOf(p) {
    let s = String(p == null ? "" : p);
    if (mount !== "/" && (s === mount || s.indexOf(mount + "/") === 0)) s = s.slice(mount.length);
    return s.replace(/^\/+/, "").replace(/\/+$/, "");
  }
  /* the virtual path of a provider-relative path; computed from the mount, so it is right whichever
     form the router passes a provider and whichever field the router keeps */
  function fullOf(rel) {
    if (mount === "/") return rel ? "/" + rel : "/";
    return rel ? mount + "/" + rel : mount;
  }
  function nameOf(rel) {
    if (!rel) return mount.split("/").filter(Boolean).pop() || "/";
    return rel.split("/").pop();
  }
  function entryOf(rel) {
    const node = files[rel] || { type: "dir" };
    return {
      name: nameOf(rel),
      path: fullOf(rel),
      type: node.type,
      size: node.type === "file" ? String(node.text == null ? "" : node.text).length : 0,
      mtime: 1700000000000,
      readonly: !caps.write,
      provider: id,
    };
  }
  function missing(rel) {
    const e = new Error("ENOENT: " + (rel ? "/" + rel : mount));
    e.code = "ENOENT";
    return e;
  }
  function err(code, rel) {
    const e = new Error(code + ": " + (rel ? "/" + rel : mount));
    e.code = code;
    return e;
  }
  function rejectIf(capsKey, code, rel) {
    if (fail[capsKey]) return Promise.reject(fail[capsKey]);
    if (!caps[capsKey]) return Promise.reject(err(code, rel));
    return null;
  }
  function parentOf(rel) { const i = rel.lastIndexOf("/"); return i < 0 ? "" : rel.slice(0, i); }
  function checkParent(rel) {
    const parent = parentOf(rel);
    if (!parent) return null;
    const node = files[parent];
    if (!node) return missing(parent);
    if (node.type !== "dir") return err("ENOTDIR", parent);
    return null;
  }

  return {
    id: id,
    mount: mount,
    caps: caps,
    calls: calls,
    files: files,
    relOf: relOf,
    list: function (path) {
      calls.list.push(path);
      const forced = rejectIf("list", "EACCES", relOf(path));
      if (forced) return forced;
      const rel = relOf(path), node = files[rel];
      if (!node) return Promise.reject(fail.stat || missing(rel));
      if (node.type !== "dir") return Promise.reject(err("ENOTDIR", rel));
      const prefix = rel ? rel + "/" : "";
      const names = {};
      Object.keys(files).forEach(function (k) {
        if (k === rel || k.indexOf(prefix) !== 0) return;
        const name = k.slice(prefix.length).split("/")[0];
        if (name) names[name] = true;
      });
      return Promise.resolve(Object.keys(names).sort().map(function (n) {
        return entryOf(prefix + n);
      }));
    },
    read: function (path, options) {
      calls.read.push({ path: path, options: options });
      const rel = relOf(path);
      const forced = rejectIf("read", "EACCES", rel);
      if (forced) return forced;
      const node = files[rel];
      if (!node) return Promise.reject(missing(rel));
      if (node.type !== "file") return Promise.reject(err("EISDIR", rel));
      return Promise.resolve({ kind: "text", text: node.text == null ? "" : node.text });
    },
    stat: function (path) {
      calls.stat.push(path);
      const rel = relOf(path);
      if (fail.stat) return Promise.reject(fail.stat);
      if (!files[rel]) return Promise.reject(missing(rel));
      return Promise.resolve(entryOf(rel));
    },
    write: function (path, value, wopts) {
      calls.write.push({ path: path, value: value, opts: wopts });
      const rel = relOf(path);
      const forced = rejectIf("write", "EACCES", rel);
      if (forced) return forced;
      const parentErr = checkParent(rel);
      if (parentErr) return Promise.reject(parentErr);
      if (files[rel] && files[rel].type === "dir") return Promise.reject(err("EISDIR", rel));
      const text = value == null ? "" : typeof value === "string" ? value
        : value.kind === "text" ? String(value.text == null ? "" : value.text)
          : value.kind === "lines" ? String((value.lines || []).join("\n")) + (value.lines && value.lines.length ? "\n" : "")
            : value.kind === "json" ? JSON.stringify(value.value) : "";
      if (wopts && wopts.append && files[rel]) files[rel].text = String(files[rel].text || "") + text;
      else files[rel] = { type: "file", text: text };
      return Promise.resolve();
    },
    remove: function (path) {
      calls.remove.push(path);
      const rel = relOf(path);
      const forced = rejectIf("remove", "EACCES", rel);
      if (forced) return forced;
      if (!files[rel]) return Promise.reject(missing(rel));
      const prefix = rel ? rel + "/" : "";
      Object.keys(files).forEach(function (k) {
        if (k === rel || (prefix && k.indexOf(prefix) === 0)) delete files[k];
      });
      return Promise.resolve();
    },
    mkdir: function (path) {
      calls.mkdir.push(path);
      const rel = relOf(path);
      const forced = rejectIf("mkdir", "EACCES", rel);
      if (forced) return forced;
      if (files[rel]) return Promise.reject(err("EEXIST", rel));
      const parentErr = checkParent(rel);
      if (parentErr) return Promise.reject(parentErr);
      files[rel] = { type: "dir" };
      return Promise.resolve();
    },
    /* term-providers' tmp is reset between sessions; the router may call either name, so the fake answers both */
    reset: function () {
      Object.keys(files).forEach(function (k) { if (k) delete files[k]; });
      return Promise.resolve();
    },
    resetTmp: function () {
      return this.reset();
    },
    clear: function () {
      return this.reset();
    },
  };
}

function vfsOf(providers) { return VFS.create({ providers: providers }); }

function rejects(fn, code, label) {
  return assert.rejects(fn, function (e) {
    assert.ok(e && typeof e === "object", label + " rejects with an error object");
    assert.equal(e.code, code, label + " is " + code + ", got " + JSON.stringify(e && e.code) + " (" + (e && e.message) + ")");
    assert.equal(typeof e.message, "string", label + " carries a message");
    return true;
  });
}

async function readText(vfs, path) {
  const v = await vfs.read(path);
  assert.ok(v && typeof v === "object", path + " reads as a Chunk");
  if (v.kind === "text") return v.text;
  if (v.kind === "lines") return v.lines.join("\n");
  if (v.kind === "json") return JSON.stringify(v.value);
  assert.fail(path + " read an unknown chunk kind: " + JSON.stringify(v));
}

test("create exposes the frozen router, including resetTmp", () => {
  const vfs = vfsOf([provider("tmp", "/tmp", { "": { type: "dir" } }, { caps: { write: true, remove: true, mkdir: true } })]);
  for (const fn of ["resolve", "stat", "list", "read", "write", "remove", "mkdir", "exists", "resetTmp"]) {
    assert.equal(typeof vfs[fn], "function", "vfs." + fn);
  }
});

test("resolve delegates to the path resolver", () => {
  const vfs = vfsOf([provider("tmp", "/tmp", { "": { type: "dir" } })]);
  assert.deepEqual(plain(vfs.resolve("/system", "info")), { ok: true, path: "/system/info" });
  assert.deepEqual(plain(vfs.resolve("/a/b", "../../x")), { ok: true, path: "/x" });
  assert.deepEqual(plain(vfs.resolve("/", "/a//b/")), { ok: true, path: "/a/b" });
  const bad = vfs.resolve("/", "/a\0b");
  assert.equal(bad.ok, false);
  assert.equal(bad.code, "EINVAL");
});

test("/ is a synthetic root that lists the mounts as directories", async () => {
  const vfs = vfsOf([
    provider("saves", "/saves", { "": { type: "dir" } }),
    provider("tmp", "/tmp", { "": { type: "dir" } }, { caps: { write: true, remove: true, mkdir: true } }),
  ]);
  const entries = [...await vfs.list("/")].map(plain);
  assert.deepEqual(entries.map((e) => e.name).sort(), ["saves", "tmp"]);
  for (const e of entries) {
    assert.equal(e.type, "dir", e.name + " is a directory");
    assert.equal(e.path, "/" + e.name);
    assert.notEqual(e.provider, undefined, e.name + " names its provider");
  }
  const st = plain(await vfs.stat("/"));
  assert.equal(st.type, "dir", "the root is a directory");
  assert.equal(st.path, "/");
  assert.equal(await vfs.exists("/"), true);
  await rejects(() => vfs.read("/"), "EISDIR", "read /");
});

test("the longest whole-segment mount routes the path", async () => {
  const saves = provider("saves", "/saves", {
    "": { type: "dir" },
    x: { type: "file", text: "A-X" },
    archive: { type: "file", text: "A-ARCHIVE" },
  });
  const arch = provider("arch", "/saves/arch", {
    "": { type: "dir" },
    x: { type: "file", text: "B-X" },
  });
  const vfs = vfsOf([saves, arch]);

  assert.equal(await readText(vfs, "/saves/x"), "A-X", "the shorter mount");
  assert.equal(await readText(vfs, "/saves/arch/x"), "B-X", "the nested mount wins");
  assert.equal(await readText(vfs, "/saves/archive"), "A-ARCHIVE",
    "/saves/arch does not match /saves/archive: a mount ends at a segment boundary");
  assert.equal((await vfs.stat("/saves/arch")).type, "dir", "the mount root itself belongs to the nested provider");
  await rejects(() => vfs.read("/saves/arch"), "EISDIR", "read the nested mount root");
  await rejects(() => vfs.read("/nope/x"), "ENOENT", "a path under no mount");
  await rejects(() => vfs.stat("/nope"), "ENOENT", "stat a path under no mount");
});

test("stat, list and read answer with the frozen Entry and Chunk shapes", async () => {
  const vfs = vfsOf([
    provider("saves", "/saves", {
      "": { type: "dir" },
      "gomoku.json": { type: "file", text: '{"score":3}' },
      dir: { type: "dir" },
      "dir/a.txt": { type: "file", text: "A" },
    }),
  ]);
  const file = plain(await vfs.stat("/saves/gomoku.json"));
  assert.equal(file.name, "gomoku.json");
  assert.equal(file.path, "/saves/gomoku.json");
  assert.equal(file.type, "file");
  assert.equal(file.size, 11);
  assert.equal(typeof file.mtime, "number");
  assert.equal(typeof file.readonly, "boolean");
  assert.notEqual(file.provider, undefined);

  const dir = plain(await vfs.stat("/saves"));
  assert.equal(dir.type, "dir");
  assert.equal(dir.path, "/saves");
  assert.equal(dir.name, "saves");

  const names = [...await vfs.list("/saves")].map(plain).map((e) => e.name).sort();
  assert.deepEqual(names, ["dir", "gomoku.json"]);
  const sub = [...await vfs.list("/saves/dir")].map(plain);
  assert.deepEqual(sub.map((e) => e.name), ["a.txt"]);
  assert.equal(sub[0].path, "/saves/dir/a.txt", "a listed entry carries its full virtual path");

  assert.deepEqual(plain(await vfs.read("/saves/gomoku.json")), { kind: "text", text: '{"score":3}' });
  assert.equal(await readText(vfs, "/saves/dir/a.txt"), "A");
});

test("exists is true for the root, a mount and a file, and false for a missing path", async () => {
  const vfs = vfsOf([provider("saves", "/saves", { "": { type: "dir" }, x: { type: "file", text: "X" } })]);
  assert.equal(await vfs.exists("/"), true);
  assert.equal(await vfs.exists("/saves"), true);
  assert.equal(await vfs.exists("/saves/x"), true);
  assert.equal(await vfs.exists("/saves/missing"), false, "a missing file is false, not a rejection");
  assert.equal(await vfs.exists("/nope"), false, "a path under no mount is false");
});

test("missing paths and wrong kinds reject with the matching code", async () => {
  const vfs = vfsOf([provider("saves", "/saves", { "": { type: "dir" }, x: { type: "file", text: "X" } })]);
  await rejects(() => vfs.stat("/saves/missing"), "ENOENT", "stat a missing file");
  await rejects(() => vfs.list("/saves/missing"), "ENOENT", "list a missing directory");
  await rejects(() => vfs.read("/saves/missing"), "ENOENT", "read a missing file");
  await rejects(() => vfs.read("/saves"), "EISDIR", "read a directory");
  await rejects(() => vfs.list("/saves/x"), "ENOTDIR", "list a file");
});

test("a read-only provider refuses write, remove and mkdir with EACCES", async () => {
  const saves = provider("saves", "/saves", { "": { type: "dir" }, x: { type: "file", text: "X" } });
  const vfs = vfsOf([saves]);
  await rejects(() => vfs.write("/saves/x", { kind: "text", text: "Y" }), "EACCES", "write a read-only mount");
  await rejects(() => vfs.write("/saves/new", { kind: "text", text: "Y" }), "EACCES", "create in a read-only mount");
  await rejects(() => vfs.remove("/saves/x"), "EACCES", "remove from a read-only mount");
  await rejects(() => vfs.mkdir("/saves/d"), "EACCES", "mkdir in a read-only mount");
  assert.deepEqual(saves.files, { "": { type: "dir" }, x: { type: "file", text: "X" } }, "nothing changed");
});

test("a provider without list refuses list with EACCES", async () => {
  const vfs = vfsOf([provider("saves", "/saves", { "": { type: "dir" } }, { caps: { list: false } })]);
  await rejects(() => vfs.list("/saves"), "EACCES", "list without the capability");
});

test("/tmp is writable: write, append, read, mkdir, list and remove", async () => {
  const tmp = provider("tmp", "/tmp", { "": { type: "dir" } }, { caps: { write: true, remove: true, mkdir: true } });
  const vfs = vfsOf([tmp]);

  assert.equal(await vfs.exists("/tmp/a"), false);
  await vfs.write("/tmp/a", { kind: "text", text: "one" });
  assert.equal(await readText(vfs, "/tmp/a"), "one");
  const st = plain(await vfs.stat("/tmp/a"));
  assert.equal(st.type, "file");
  assert.equal(st.readonly, false, "a writable provider's file is not read-only");

  await vfs.write("/tmp/a", { kind: "text", text: "two" }, { append: true });
  assert.equal(await readText(vfs, "/tmp/a"), "onetwo", "append adds to the end");
  await vfs.write("/tmp/a", { kind: "text", text: "three" });
  assert.equal(await readText(vfs, "/tmp/a"), "three", "a plain write replaces the file");

  await vfs.mkdir("/tmp/d");
  await vfs.write("/tmp/d/f", { kind: "text", text: "F" });
  assert.deepEqual([...await vfs.list("/tmp")].map(plain).map((e) => e.name).sort(), ["a", "d"]);
  assert.equal(await readText(vfs, "/tmp/d/f"), "F");

  await vfs.remove("/tmp/d/f");
  assert.equal(await vfs.exists("/tmp/d/f"), false);
  await vfs.remove("/tmp/d");
  assert.equal(await vfs.exists("/tmp/d"), false);
  await rejects(() => vfs.remove("/tmp/missing"), "ENOENT", "remove a missing file");
});

test("writing or creating under a missing or file parent is ENOENT / ENOTDIR", async () => {
  const tmp = provider("tmp", "/tmp", { "": { type: "dir" }, file: { type: "file", text: "F" } },
    { caps: { write: true, remove: true, mkdir: true } });
  const vfs = vfsOf([tmp]);
  await rejects(() => vfs.write("/tmp/nope/a", { kind: "text", text: "x" }), "ENOENT", "write under a missing directory");
  await rejects(() => vfs.write("/tmp/file/a", { kind: "text", text: "x" }), "ENOTDIR", "write under a file");
  await rejects(() => vfs.mkdir("/tmp/nope/d"), "ENOENT", "mkdir under a missing directory");
  await rejects(() => vfs.mkdir("/tmp/file"), "EEXIST", "mkdir where a file is");
});

test("a provider's own error code is passed through, not turned into ENOENT", async () => {
  const io = provider("saves", "/saves", { "": { type: "dir" }, x: { type: "file", text: "X" } });
  io.read = function () { return Promise.reject({ code: "EIO", message: "the device answered badly" }); };
  const vfs = vfsOf([io]);
  await rejects(() => vfs.read("/saves/x"), "EIO", "a provider EIO");
});

test("a provider that throws unexpectedly rejects cleanly, not with a hang", async () => {
  const io = provider("saves", "/saves", { "": { type: "dir" }, x: { type: "file", text: "X" } });
  io.read = function () { throw new Error("boom"); };
  const vfs = vfsOf([io]);
  /* the frozen error shape asks for a code; the contract does not say the router must synthesise one
     for a provider bug, so accept either the router's EIO or the provider's own failure */
  await assert.rejects(async () => vfs.read("/saves/x"), function (e) {
    assert.ok(e && typeof e === "object", "rejects with an object");
    assert.ok(e.code === "EIO" || /boom/.test(String(e.message)), "an uncoded failure is EIO or the provider's message, got " + JSON.stringify(e && e.code));
    return true;
  });
});

test("resetTmp empties the temporary store and leaves it usable", async () => {
  const tmp = provider("tmp", "/tmp", { "": { type: "dir" } }, { caps: { write: true, remove: true, mkdir: true } });
  const vfs = vfsOf([tmp]);
  await vfs.write("/tmp/a", { kind: "text", text: "one" });
  await vfs.write("/tmp/b", { kind: "text", text: "two" });
  await vfs.mkdir("/tmp/d");
  assert.equal(await vfs.exists("/tmp/a"), true);

  await vfs.resetTmp();
  assert.equal(await vfs.exists("/tmp/a"), false, "a file is gone after resetTmp");
  assert.equal(await vfs.exists("/tmp/b"), false);
  assert.equal(await vfs.exists("/tmp/d"), false);
  assert.deepEqual([...await vfs.list("/tmp")].map(plain), [], "the temporary store is empty");

  await vfs.write("/tmp/a", { kind: "text", text: "again" });
  assert.equal(await readText(vfs, "/tmp/a"), "again", "the temp store still works after a reset");
});

test("a lines or json chunk written to /tmp keeps its text content", async () => {
  const tmp = provider("tmp", "/tmp", { "": { type: "dir" } }, { caps: { write: true, remove: true, mkdir: true } });
  const vfs = vfsOf([tmp]);
  await vfs.write("/tmp/lines", { kind: "lines", lines: ["a", "b"] });
  assert.equal(await readText(vfs, "/tmp/lines"), "a\nb\n");
  await vfs.write("/tmp/json", { kind: "json", value: { x: 1 } });
  assert.equal(await readText(vfs, "/tmp/json"), '{"x":1}');
});
