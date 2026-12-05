// runtime/strings.js: every Terminal key exists in zh and en, with matching placeholders and no emoji.
// The key list is the frozen M1 contract (docs/design/terminal-progress.md 7.3 and the Coordinator's brief).
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript, EMOJI } from "./helpers.mjs";

function load(language) {
  return runScript("runtime/strings.js", { navigator: { languages: [language], language } }).LopdaStrings;
}
const zh = load("zh-CN"), en = load("en-US");
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/* the UI's own words, the welcome, the input row, the command summaries and the error lines */
const REQUIRED = [
  "app.terminal",
  "term.title",
  "term.welcome.title",
  "term.welcome.version",
  "term.welcome.hint",
  "term.input.ph",
  "term.input.label",
  "term.input.done",
  "term.stop",
  "term.busy",
  "term.help.title",
  "term.cmd.help.summary",
  "term.cmd.clear.summary",
  "term.cmd.echo.summary",
  "term.cmd.pwd.summary",
  "term.cmd.cd.summary",
  "term.cmd.ls.summary",
  "term.cmd.cat.summary",
  "term.cmd.stat.summary",
  "term.cmd.file.summary",
  "term.cmd.tree.summary",
  "term.cmd.head.summary",
  "term.cmd.tail.summary",
  "term.cmd.wc.summary",
  "term.cmd.grep.summary",
  "term.cmd.sort.summary",
  "term.cmd.uniq.summary",
  "term.cmd.find.summary",
  "term.cmd.diff.summary",
  "term.cmd.json.summary",
  "term.cmd.tee.summary",
  "term.cmd.date.summary",
  "term.cmd.sleep.summary",
  "term.cmd.count.summary",
  "term.cmd.history.summary",
  "term.cmd.whoami.summary",
  "term.cmd.env.summary",
  "term.cmd.version.summary",
  "term.cmd.man.summary",
  "term.err.notfound",
  "term.err.failed",
  "term.err.syntax",
  "term.err.nofs",
  "term.err.truncated",
  "term.err.fs",
  "term.err.usage",
  "term.err.option",
  "term.err.json",
  "term.err.jsonpath",
  "term.syntax.newline",
  "term.syntax.squote",
  "term.syntax.dquote",
  "term.syntax.escape",
  "term.syntax.empty",
  "term.syntax.redirect",
  "term.syntax.redirectpipe",
  "term.syntax.separator",
  "term.hold.leave",
  "term.cmd.system.summary",
  "term.cmd.apps.summary",
  "term.cmd.saves.summary",
  "term.save.warning",
  "term.save.nochanges",
  "term.save.committed",
  "term.save.rolledback",
  "term.save.nosave",
  "term.save.exported",
  "term.save.set",
  "term.save.unset",
  "term.err.saveedit",
  "term.err.savemissing",
  "term.err.savecorrupt",
  "term.err.savenewer",
  "term.err.saverunning",
  "term.err.savestale",
  "term.err.savetobig",
  "term.err.savewrite",
  "term.err.saveinvalid",
  "term.err.saves",
  "term.err.export",
  "term.err.app",
  "term.nostore",
];

/* every M3 filesystem command must have its own summary key */
const FS_COMMANDS = ["pwd", "cd", "ls", "cat", "stat", "file", "tree"];
/* every M4 utility must have its own summary key too */
const M4_COMMANDS = ["head", "tail", "wc", "grep", "sort", "uniq", "find", "diff", "json",
  "tee", "date", "sleep", "count", "history", "whoami", "env", "version", "man"];
/* M5: the native system, apps and saves commands */
const M5_COMMANDS = ["system", "apps", "saves"];

test("every Terminal key exists in both languages and is not empty", () => {
  for (const key of REQUIRED) {
    assert.equal(typeof zh.STR.zh[key], "string", "zh " + key);
    assert.equal(typeof zh.STR.en[key], "string", "en " + key);
    assert.ok(zh.STR.zh[key].length > 0, "zh " + key + " is empty");
    assert.ok(zh.STR.en[key].length > 0, "en " + key + " is empty");
  }
});

test("zh and en Terminal keys are the same set, with no stray language left behind", () => {
  const isTerm = (k) => k === "app.terminal" || k.startsWith("term.");
  const zhKeys = Object.keys(zh.STR.zh).filter(isTerm), enKeys = Object.keys(en.STR.en).filter(isTerm);
  assert.deepEqual(enKeys.filter((k) => !zhKeys.includes(k)), [], "missing in zh");
  assert.deepEqual(zhKeys.filter((k) => !enKeys.includes(k)), [], "missing in en");
  assert.ok(zhKeys.length >= REQUIRED.length, "found the Terminal keys");
  assert.deepEqual(REQUIRED.filter((k) => !zhKeys.includes(k)), []);
});

test("English uses no placeholder Chinese does not have", () => {
  for (const key of REQUIRED) {
    const have = vars(zh.STR.zh[key]);
    assert.deepEqual(vars(zh.STR.en[key]).filter((v) => !have.includes(v)), [], key);
  }
});

test("the app name and the command summary keys are real text, not the key itself", () => {
  assert.ok(!/^app\.terminal$/.test(zh.STR.zh["app.terminal"]));
  assert.ok(!/^app\.terminal$/.test(zh.STR.en["app.terminal"]));
  for (const name of ["help", "clear", "echo"].concat(FS_COMMANDS, M4_COMMANDS, M5_COMMANDS)) {
    const key = "term.cmd." + name + ".summary";
    assert.ok(REQUIRED.includes(key), key + " is in the frozen key list");
    for (const lang of ["zh", "en"]) {
      assert.ok(zh.STR[lang][key] !== key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(zh.STR[lang][key]), lang + " " + key + " has emoji");
    }
  }
});

test("every M3 filesystem command has a distinct, translated summary", () => {
  const seen = {};
  for (const name of FS_COMMANDS) {
    const key = "term.cmd." + name + ".summary";
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.ok(value.length > 0, lang + " " + key + " is empty");
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), [], lang + " " + key + " is a summary, not a template");
    }
    assert.ok(!seen[key], "two commands share the summary key " + key);
    seen[key] = true;
  }
});

test("every M4 utility has a distinct, translated summary", () => {
  const seen = {};
  for (const name of M4_COMMANDS) {
    const key = "term.cmd." + name + ".summary";
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.ok(value.length > 0, lang + " " + key + " is empty");
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), [], lang + " " + key + " is a summary, not a template");
    }
    assert.ok(!seen[key], "two commands share the summary key " + key);
    seen[key] = true;
  }
});

test("the M4 error strings carry their placeholders", () => {
  const spec = {
    "term.err.option": ["option"],
    "term.err.json": ["message"],
    "term.err.jsonpath": ["path"],
  };
  for (const key of Object.keys(spec)) {
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), spec[key], lang + " " + key + " takes " + spec[key].join(", "));
    }
    assert.deepEqual(vars(zh.STR.en[key]), vars(zh.STR.zh[key]), key + " uses the same placeholders in both languages");
  }
  for (const key of ["term.hold.leave"]) {
    for (const lang of ["zh", "en"]) {
      assert.notEqual(zh.STR[lang][key], key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(zh.STR[lang][key]), lang + " " + key + " has emoji");
    }
  }
});

test("the M3 filesystem error and usage strings carry their placeholders", () => {
  const spec = {
    "term.err.fs": ["code", "path"],
    "term.err.usage": ["usage"],
  };
  for (const key of Object.keys(spec)) {
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), spec[key], lang + " " + key + " takes " + spec[key].join(", "));
    }
    assert.deepEqual(vars(zh.STR.en[key]), vars(zh.STR.zh[key]), key + " uses the same placeholders in both languages");
  }
});

test("the M2 error keys are translated and carry their placeholders", () => {
  for (const key of ["term.err.syntax", "term.err.nofs", "term.err.truncated"]) {
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
    }
    assert.deepEqual(vars(zh.STR.en[key]).filter((v) => !vars(zh.STR.zh[key]).includes(v)), [], key);
  }
  assert.deepEqual(vars(zh.STR.zh["term.err.syntax"]), ["message"], "a syntax error names the reason");
});

test("no Terminal string is empty or carries emoji", () => {
  const keys = Object.keys(zh.STR.zh).filter((k) => k === "app.terminal" || k.startsWith("term."));
  for (const key of keys) for (const lang of ["zh", "en"]) {
    const value = zh.STR[lang][key];
    assert.equal(typeof value, "string", lang + " " + key);
    assert.ok(value.length > 0, lang + " " + key + " is empty");
    assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji: " + value);
  }
});

test("every M5 command has a distinct, translated summary", () => {
  const seen = {};
  for (const name of M5_COMMANDS) {
    const key = "term.cmd." + name + ".summary";
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.ok(value.length > 0, lang + " " + key + " is empty");
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), [], lang + " " + key + " is a summary, not a template");
    }
    assert.ok(!seen[key], "two commands share the summary key " + key);
    seen[key] = true;
  }
});

test("the M5 save messages and errors carry exactly their placeholders", () => {
  const spec = {
    "term.err.savemissing": ["id"],
    "term.err.savecorrupt": ["id"],
    "term.err.savenewer": ["id"],
    "term.err.saverunning": ["id"],
    "term.err.savestale": ["id"],
    "term.err.savewrite": ["code"],
    "term.err.export": ["code"],
    "term.err.app": ["id"],
    "term.save.committed": ["bytes", "id"],
    "term.save.rolledback": ["id"],
    "term.save.nosave": ["id"],
    "term.save.exported": ["name"],
    "term.save.set": ["path"],
    "term.save.unset": ["path"],
  };
  const plain = ["term.err.saveedit", "term.err.savetobig", "term.err.saveinvalid", "term.err.saves",
    "term.save.warning", "term.save.nochanges"];
  for (const key of Object.keys(spec)) {
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), spec[key], lang + " " + key + " takes " + spec[key].join(", "));
    }
    assert.deepEqual(vars(zh.STR.en[key]), vars(zh.STR.zh[key]), key + " uses the same placeholders in both languages");
  }
  for (const key of plain) {
    for (const lang of ["zh", "en"]) {
      assert.equal(typeof zh.STR[lang][key], "string", lang + " " + key);
      assert.notEqual(zh.STR[lang][key], key, lang + " " + key + " is translated");
      assert.deepEqual(vars(zh.STR[lang][key]), [], lang + " " + key + " has no placeholders");
    }
  }
});

test("the M8 syntax keys are translated in both languages with no placeholders", () => {
  const keys = ["term.syntax.newline", "term.syntax.squote", "term.syntax.dquote", "term.syntax.escape",
    "term.syntax.empty", "term.syntax.redirect", "term.syntax.redirectpipe", "term.syntax.separator"];
  for (const key of keys) {
    for (const lang of ["zh", "en"]) {
      const value = zh.STR[lang][key];
      assert.equal(typeof value, "string", lang + " " + key);
      assert.ok(value.length > 0, lang + " " + key + " is empty");
      assert.notEqual(value, key, lang + " " + key + " is translated");
      assert.ok(!EMOJI.test(value), lang + " " + key + " has emoji");
      assert.deepEqual(vars(value), [], lang + " " + key + " has no placeholders");
    }
  }
  assert.notDeepEqual(keys.map((k) => zh.STR.zh[k]), keys.map((k) => zh.STR.en[k]), "the two languages differ");
});
