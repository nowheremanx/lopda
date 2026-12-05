// runtime/terminal/term-providers.js (M3): the seven providers behind the virtual filesystem,
// exercised over a fake LP / S / db so no real storage is read or written.
//   LopdaTermProviders.create({LP, S, db}) -> [Provider]  (system, apps, saves, notes, scripts, users, tmp)
// Frozen contract: docs/design/terminal-progress.md 9.2 / 9.3 and 4.2 (the storage map).
// The checks that matter most: the projections never carry app source or the runtime's secret state,
// deleted notes stay hidden, everything native is read-only, and /tmp is the only writable mount.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = ["runtime/terminal/term-paths.js", "runtime/terminal/term-vfs.js", "runtime/terminal/term-providers.js"];
for (const file of FILES) {
  try {
    read(file);
  } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M3 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}

const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const STORAGE = { quota: 123456789, usage: 2345678, persisted: true };
/* the browser API the providers read; STORAGE is the expected projection of it */
const NAV = {
  storage: {
    estimate: function () { return Promise.resolve({ quota: STORAGE.quota, usage: STORAGE.usage }); },
    persisted: function () { return Promise.resolve(STORAGE.persisted); },
  },
};

function load(navigator) {
  const ctx = runScript(FILES[0], { navigator: navigator });
  for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });
  return ctx;
}

const SETTINGS = { sound: true, volume: 2, ui: true, lang: "en", homeTipDismissed: true, marker: "ZZ-PREFS-SECRET" };

/* one set of fake runtime dependencies: unique ids and markers so a leak is unmistakable */
function deps(over) {
  over = over || {};
  const settings = over.settings || SETTINGS;
  const LP = {
    RUNTIME_VERSION: "9.9.9",
    I18N: { lang: "en" },
    builtins: [
      { id: "notes", label: "app.notes", view: "notes" },
      { id: "settings", label: "app.settings", view: "settings" },
      /* internal views the runtime registers without a label: not programs, so not apps */
      { id: "note", view: "note" },
      { id: "run", view: "run" },
      { id: "script-edit", view: "script-edit" },
      { id: "set-saves", view: "set-saves" },
      { id: "sensors" },
      { id: "snap" },
    ],
    appSaves: {
      list: function () {
        return Promise.resolve([
          { id: "zzapp", name: "ZZ App", installed: true, size: 30, updated: 1700000000000, schema: 2, bad: null, version: "1.0.0" },
        ]);
      },
      read: function (id) {
        if (id !== "zzapp") return Promise.resolve(null);
        return Promise.resolve({
          id: "zzapp",
          kv: { score: 3, marker: "SAVEVALUE-ZZ" },
          schema: 2,
          updated: 1700000000000,
          bytes: 30,
          app: { id: "zzapp", name: "ZZ App" },
          exists: true,
        });
      },
    },
    notes: {
      list: function () {
        return Promise.resolve([
          { id: "n-active", title: "Trip", day: "2026-01-02", updated: 1700000000000, deleted: 0, pinned: false, src: null },
          { id: "n-deleted", title: "Old", day: "2025-12-01", updated: 1699999999000, deleted: 1699999999000, pinned: false, src: null },
        ]);
      },
      read: function (id) {
        if (id === "n-active") {
          return Promise.resolve({ id: "n-active", body: "Trip\n\nNOTE-BODY-ZZ", day: "2026-01-02", updated: 1700000000000, created: 1699999990000, pinned: false, src: null, deleted: 0 });
        }
        if (id === "n-deleted") {
          return Promise.resolve({ id: "n-deleted", body: "Old\n\nTRASHED-BODY-ZZ", day: "2025-12-01", updated: 1699999999000, created: 1699999990000, pinned: false, src: null, deleted: 1699999999000 });
        }
        return Promise.resolve(null);
      },
    },
    scripts: {
      list: function () {
        return Promise.resolve([
          { id: "s-zz", name: "ZZ Script", updated: 1700000000000, bodyLength: 42 },
        ]);
      },
    },
  };
  const S = {
    db: {},
    apps: [
      { id: "gomoku", version: "1.2.3", installed: 1700000000000, updated: 1700000100000, spec: "lopda/1", html: "<!DOCTYPE html><p>SECRET-HTML-ZZ</p>", sha256: "abc" },
      { id: "kana", version: "0.9.0", installed: 1700000000000, updated: 1700000200000, spec: "lopda/1", html: "<html>SECRET-HTML-ZZ</html>", sha256: "def" },
    ],
    kv: { zzapp: { secret: "SECRET-KV-ZZ" } },
  };
  const db = {
    doc: function () {
      return {
        get: function () {
          if (over.settingsMissing) return Promise.resolve({ exists: false });
          return Promise.resolve({ exists: true, data: function () { return Object.assign({}, settings); } });
        },
      };
    },
  };
  return { LP: LP, S: S, db: db };
}

function mount(ctx, d) {
  const providers = ctx.LopdaTermProviders.create(d || deps());
  const vfs = ctx.LopdaTermVFS.create({ providers: providers });
  return { providers: providers, vfs: vfs };
}

function textOf(v, label) {
  assert.ok(v && typeof v === "object", (label || "value") + " is a Chunk");
  if (v.kind === "text") return v.text;
  if (v.kind === "lines") return v.lines.join("\n");
  if (v.kind === "json") return JSON.stringify(v.value);
  assert.fail((label || "value") + " has an unknown chunk kind: " + JSON.stringify(v));
}
function jsonOf(v, label) {
  if (v.kind === "json") return plain(v.value);
  if (v.kind === "lines") return JSON.parse(v.lines.join("\n"));
  return JSON.parse(v.text);
}
/* an index document may be a bare array or {v:1, <kind>:[...]}; the frozen contract names the path,
   not the wrapper, so both are read. The rows are what matters. */
function rowsOf(index, key, label) {
  if (Array.isArray(index)) return index;
  if (index && Array.isArray(index[key])) return index[key];
  for (const k of Object.keys(index || {})) if (Array.isArray(index[k])) return index[k];
  assert.fail((label || key) + " index has no rows: " + JSON.stringify(index));
}
async function rejects(fn, code, label) {
  return assert.rejects(fn, function (e) {
    assert.equal(e && e.code, code, label + " is " + code + ", got " + JSON.stringify(e && e.code) + " (" + (e && e.message) + ")");
    return true;
  });
}

const ROOTS = ["apps", "notes", "saves", "scripts", "system", "tmp", "users"];
const READ_ONLY = ["/system/info", "/system/version", "/system/storage", "/system/config.json",
  "/apps/index.json", "/apps/gomoku/manifest.json", "/saves/index.json", "/saves/zzapp.json",
  "/notes/index.json", "/notes/n-active.md", "/scripts/index.json", "/users/preferences.json"];

test("create returns the seven providers with their mounts and capabilities", () => {
  const ctx = load({});
  const providers = ctx.LopdaTermProviders.create(deps());
  assert.ok(Array.isArray(providers), "an array of providers");
  assert.equal(providers.length, 7);
  const byId = {};
  for (const p of providers) {
    assert.equal(typeof p.id, "string", "provider.id");
    byId[p.id] = p;
  }
  assert.deepEqual(Object.keys(byId).sort(), ROOTS);
  const mounts = { system: "/system", apps: "/apps", saves: "/saves", notes: "/notes", scripts: "/scripts", users: "/users", tmp: "/tmp" };
  for (const id of ROOTS) {
    assert.equal(byId[id].mount, mounts[id], id + " is mounted at " + mounts[id]);
    for (const fn of ["list", "read", "stat", "write", "remove", "mkdir"]) {
      assert.equal(typeof byId[id][fn], "function", id + "." + fn);
    }
    assert.equal(typeof byId[id].caps, "object", id + ".caps");
  }
  assert.equal(byId.tmp.caps.write, true, "/tmp is writable");
  for (const id of ["system", "apps", "saves", "notes", "scripts", "users"]) {
    assert.equal(byId[id].caps.write, false, id + " is read-only");
    assert.equal(byId[id].caps.remove, false, id + " cannot remove");
    assert.equal(byId[id].caps.mkdir, false, id + " cannot mkdir");
  }
});

test("/ lists the seven mounts as directories", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx);
  const entries = [...await vfs.list("/")].map(plain);
  assert.deepEqual(entries.map((e) => e.name).sort(), ROOTS);
  for (const e of entries) assert.equal(e.type, "dir", e.name + " is a directory");
});

test("/system/info, version and config are a projection that never carries the runtime's secret state", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());

  const version = textOf(await vfs.read("/system/version"), "version");
  assert.match(version, /9\.9\.9/, "the runtime version");

  const versionEntry = plain(await vfs.stat("/system/version"));
  assert.equal(versionEntry.type, "file", "stat /system/version is a file");
  assert.equal(versionEntry.path, "/system/version");

  const info = textOf(await vfs.read("/system/info"), "info");
  assert.ok(info.length > 0, "info has text");
  assert.match(info, /9\.9\.9/, "info names the runtime version");
  assert.match(info, /en|English/i, "info names the language");
  assert.match(info, /Built-in:\s*2\b/, "the built-in count counts labelled programs only");
  assert.ok(!info.includes("SECRET-KV-ZZ"), "info never serialises S.kv");
  assert.ok(!info.includes("SECRET-HTML-ZZ"), "info never carries app source");

  const storage = textOf(await vfs.read("/system/storage"), "storage");
  assert.ok(storage.length > 0, "storage has text");

  const config = jsonOf(await vfs.read("/system/config.json"), "config");
  assert.deepEqual(Object.keys(config).sort(), ["apps", "builtins", "lang", "runtime", "shell", "storage"], "the frozen config keys");
  assert.equal(config.runtime, "9.9.9");
  assert.equal(config.lang, "en");
  assert.deepEqual(config.storage, { quota: STORAGE.quota, usage: STORAGE.usage, persisted: true },
    "storage is the estimate and the persisted flag, raw");
  assert.equal(config.apps, 2, "the installed app count");
  assert.equal(config.builtins, 2, "the built-in count");
  assert.equal(typeof config.shell.version, "string", "the shell version is a string");
  const serialized = JSON.stringify(config);
  assert.ok(!serialized.includes("SECRET-KV-ZZ"), "config never serialises S.kv");
  assert.ok(!serialized.includes("SECRET-HTML-ZZ"), "config never carries app source");
});

test("/system/storage still reads when the browser exposes no storage estimate", async () => {
  const ctx = load({});  /* no navigator.storage at all */
  const { vfs } = mount(ctx);
  assert.ok(textOf(await vfs.read("/system/storage"), "storage").length > 0, "storage reads without navigator.storage");
  const config = jsonOf(await vfs.read("/system/config.json"), "config");
  assert.equal(config.runtime, "9.9.9");
  assert.ok(config.storage && typeof config.storage === "object", "the storage block is still an object");
});

test("/apps is a metadata projection: installed and built-in apps, no html or source", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());
  const index = jsonOf(await vfs.read("/apps/index.json"), "apps index");
  const rows = rowsOf(index, "apps", "apps");
  const ids = rows.map((e) => e.id).filter(Boolean).sort();
  for (const id of ["gomoku", "kana", "notes", "settings"]) assert.ok(ids.includes(id), id + " is listed");
  for (const id of ["note", "run", "script-edit", "set-saves", "sensors", "snap"]) {
    assert.equal(ids.includes(id), false, id + " is an internal view, not an app");
  }
  const serialized = JSON.stringify(rows);
  assert.ok(!serialized.includes("SECRET-HTML-ZZ"), "the index never carries app html");
  assert.ok(!/"html"/.test(serialized), "no html field survives");
  assert.ok(!/"code"/.test(serialized), "no code field survives");
  for (const e of rows) assert.equal(typeof e.id, "string", "every row names its id");

  for (const [id, installed] of [["gomoku", true], ["notes", false]]) {
    const manifest = jsonOf(await vfs.read("/apps/" + id + "/manifest.json"), id + " manifest");
    assert.equal(manifest.id, id, id + " manifest names its app");
    assert.ok(!JSON.stringify(manifest).includes("SECRET-HTML-ZZ"), id + " manifest carries no html");
    assert.ok(!("html" in manifest), id + " manifest has no html");
    if (installed) assert.ok(manifest.version === "1.2.3" || manifest.version == null, "the installed version is projected");
  }
  await rejects(() => vfs.read("/apps/no-such-app/manifest.json"), "ENOENT", "a missing manifest");
});

test("/apps rejects type errors for files and directories", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());
  await rejects(() => vfs.list("/apps/notes/manifest.json"), "ENOTDIR", "list a manifest file");
  await rejects(() => vfs.list("/apps/index.json"), "ENOTDIR", "list the index file");
  await rejects(() => vfs.read("/apps/notes"), "EISDIR", "read an app directory");
  await rejects(() => vfs.read("/apps"), "EISDIR", "read /apps");
});

test("/saves lists metadata and reads one save as JSON, never another app's source", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());

  const index = jsonOf(await vfs.read("/saves/index.json"), "saves index");
  const rows = rowsOf(index, "saves", "saves");
  assert.ok(rows.some((e) => e.id === "zzapp"), "the seeded save is listed");
  const indexText = JSON.stringify(rows);
  assert.ok(!indexText.includes("SAVEVALUE-ZZ"), "the index is metadata: it does not carry the save's data");
  assert.ok(!indexText.includes("SECRET-KV-ZZ"), "the index never serialises S.kv");

  const value = await vfs.read("/saves/zzapp.json");
  const saveText = textOf(value, "save");
  assert.ok(saveText.includes("SAVEVALUE-ZZ"), "the save file carries its kv");
  assert.ok(!saveText.includes("SECRET-HTML-ZZ"), "the save file carries no app source");

  await rejects(() => vfs.read("/saves/no-such-save.json"), "ENOENT", "a missing save");
  await rejects(() => vfs.read("/saves/no-such-save"), "ENOENT", "a save without the .json name");
});

test("/notes hides trashed notes and reads a note as text", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());

  const index = jsonOf(await vfs.read("/notes/index.json"), "notes index");
  const rows = rowsOf(index, "notes", "notes");
  const ids = rows.map((e) => e.id);
  assert.ok(ids.includes("n-active"), "a live note is listed");
  assert.equal(ids.includes("n-deleted"), false, "a trashed note is not listed");

  const body = textOf(await vfs.read("/notes/n-active.md"), "note");
  assert.ok(body.includes("NOTE-BODY-ZZ"), "the note file is its markdown body");

  await rejects(() => vfs.read("/notes/n-deleted.md"), "ENOENT", "a trashed note is unreadable");
  await rejects(() => vfs.read("/notes/no-such-note.md"), "ENOENT", "a missing note");
});

test("/scripts is metadata only: no script body is exposed", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());

  const index = jsonOf(await vfs.read("/scripts/index.json"), "scripts index");
  const rows = rowsOf(index, "scripts", "scripts");
  const row = rows.find((e) => e.id === "s-zz");
  assert.ok(row, "the seeded script is listed");
  assert.equal(row.name, "ZZ Script");
  assert.equal(row.bodyLength, 42, "the body length is metadata");
  assert.equal("body" in row, false, "the body is not exposed");
  assert.equal("html" in row, false, "the code is not exposed");

  await rejects(() => vfs.read("/scripts/s-zz"), "ENOENT", "a script is not a file");
  await rejects(() => vfs.read("/scripts/s-zz.json"), "ENOENT", "a script has no JSON file in v1");
});

test("/users/preferences.json projects the settings document and stays read-only", async () => {
  const ctx = load(NAV);
  const d = deps();
  const { vfs } = mount(ctx, d);

  const prefs = jsonOf(await vfs.read("/users/preferences.json"), "preferences");
  assert.equal(typeof prefs, "object");
  const allowed = ["sound", "volume", "ui", "lang", "homeTipDismissed"];
  assert.deepEqual(Object.keys(prefs).filter((k) => !allowed.includes(k)), [], "only the known settings fields");
  assert.equal("marker" in prefs, false, "an unknown settings field is not exposed");
  assert.ok(!JSON.stringify(prefs).includes("ZZ-PREFS-SECRET"), "the settings document is projected, not copied wholesale");
  assert.equal(prefs.sound, true);
  assert.equal(prefs.volume, 2);
  assert.equal(prefs.ui, true);
  assert.equal(prefs.lang, "en");

  await rejects(() => vfs.write("/users/preferences.json", { kind: "json", value: { lang: "zh" } }), "EACCES", "write the settings projection");
  const again = jsonOf(await vfs.read("/users/preferences.json"), "preferences again");
  assert.deepEqual(again, plain(prefs), "the settings document did not change");
});

test("/users/preferences.json answers with the effective defaults on a fresh device", async () => {
  const ctx = load(NAV);
  /* no settings document yet, as on a device that has never written one */
  const { vfs } = mount(ctx, deps({ settingsMissing: true }));

  const prefs = jsonOf(await vfs.read("/users/preferences.json"), "preferences");
  assert.deepEqual(prefs, { sound: true, volume: 2, ui: true, lang: "en", homeTipDismissed: false },
    "an absent settings document reads as the effective defaults, not ENOENT");
  assert.deepEqual(Object.keys(prefs).sort(), ["homeTipDismissed", "lang", "sound", "ui", "volume"],
    "exactly the five preferences");
  assert.equal("marker" in prefs, false, "no unknown field appears in the defaults");

  await rejects(() => vfs.write("/users/preferences.json", { kind: "json", value: { lang: "zh" } }), "EACCES",
    "preferences are read-only on a fresh device too");
});

test("/users/preferences.json fills only the missing fields from the defaults", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps({ settings: { volume: 3 } }));

  const prefs = jsonOf(await vfs.read("/users/preferences.json"), "preferences");
  assert.deepEqual(prefs, { sound: true, volume: 3, ui: true, lang: "en", homeTipDismissed: false },
    "the stored value wins, the rest fall back to the defaults");
});

test("every native mount refuses a write with EACCES and nothing is created", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());
  for (const path of READ_ONLY) {
    await rejects(() => vfs.write(path, { kind: "text", text: "x" }), "EACCES", "write " + path);
    await rejects(() => vfs.remove(path), "EACCES", "remove " + path);
  }
  assert.equal(await vfs.exists("/saves/zzapp.json"), true, "the seeded save still exists");
  assert.equal(await vfs.exists("/notes/n-active.md"), true, "the live note still exists");
});

test("/tmp is the writable mount: write, append, read and reset", async () => {
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());

  await vfs.write("/tmp/a", { kind: "text", text: "one\n" });
  assert.equal(textOf(await vfs.read("/tmp/a"), "tmp a"), "one\n");
  await vfs.write("/tmp/a", { kind: "text", text: "two\n" }, { append: true });
  assert.equal(textOf(await vfs.read("/tmp/a"), "tmp a"), "one\ntwo\n");
  await vfs.mkdir("/tmp/d");
  await vfs.write("/tmp/d/b", { kind: "text", text: "B" });
  assert.equal(textOf(await vfs.read("/tmp/d/b"), "tmp b"), "B");
  assert.deepEqual([...await vfs.list("/tmp")].map(plain).map((e) => e.name).sort(), ["a", "d"]);
  await vfs.remove("/tmp/d/b");
  assert.equal(await vfs.exists("/tmp/d/b"), false);

  await vfs.resetTmp();
  assert.equal(await vfs.exists("/tmp/a"), false, "resetTmp empties the temporary store");
  assert.equal(await vfs.exists("/tmp/d"), false);
  assert.equal(await vfs.exists("/tmp/new"), false);
  await vfs.write("/tmp/new", { kind: "text", text: "still works" });
  assert.equal(textOf(await vfs.read("/tmp/new"), "tmp new"), "still works");
});

test("/tmp is capped: a flood of 1 MiB files is refused or cut before 24 MiB", async () => {
  /* The frozen contract says /tmp is capped but does not name the number. The test therefore only pins
     that a cap exists: a generous 24 MiB of accepted text would mean there is none. */
  const ctx = load(NAV);
  const { vfs } = mount(ctx, deps());
  const CHUNK = 1024 * 1024;
  let accepted = 0, capped = false;
  for (let i = 0; i < 24 && !capped; i++) {
    const text = "x".repeat(CHUNK);
    let res;
    try {
      res = await vfs.write("/tmp/flood-" + i, { kind: "text", text: text });
    } catch (e) {
      capped = true;
      assert.equal(typeof e.code, "string", "a full /tmp rejects with a code: " + JSON.stringify(e && e.code));
      break;
    }
    if (res === false) { capped = true; break; }
    let back;
    try {
      back = textOf(await vfs.read("/tmp/flood-" + i), "flood " + i);
    } catch (e) {
      capped = true;
      break;
    }
    if (back.length < text.length) capped = true;
    accepted += back.length;
  }
  assert.ok(capped, "the temporary store is capped; " + (accepted / CHUNK) + " MiB were accepted without a refusal");
  await vfs.resetTmp();
});
