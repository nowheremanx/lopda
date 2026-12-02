// tools/learn-course.mjs: the learner's answer to an aside (a question only one branch hears) carries that branch's
// `if`. Found on the owner's iPhone (2026-12-01): in u1-3 a learner who said "vacation" was still offered "In
// Brooklyn.", the answer to "And where does your friend live?", which only the "friend" branch is asked.
// Runs the tool on a copy of english-travel, as it is and with that one `if` taken away.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const APP = join(ROOT, "registry", "apps", "english-travel");
const TOOL = join(ROOT, "tools", "learn-course.mjs");

function copyApp(t) {
  const dir = mkdtempSync(join(tmpdir(), "lc-aside-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(APP, "course"), join(dir, "course"), { recursive: true });
  cpSync(join(APP, "src"), join(dir, "src"), { recursive: true });
  return dir;
}
const run = (dir) => spawnSync(process.execPath, [TOOL, dir, "--check"], { encoding: "utf8" });

test("english-travel's asides are all answered inside their branch", (t) => {
  const r = run(copyApp(t));
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("an answer to a one-branch question without that branch's if fails, naming the line and the pick", (t) => {
  const dir = copyApp(t);
  const file = join(dir, "course", "u1-3.json");
  const lesson = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(lesson.lines[9].en, "In Brooklyn.");
  delete lesson.lines[9].if;
  writeFileSync(file, JSON.stringify(lesson, null, 1) + "\n");
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /u1-3: lines\[9\]: answers lines\[8\], which plays only when "purpose" is friend/);
});

test("a fork whose branches cover every value rejoins: the shared line after it needs no if (u1-4)", (t) => {
  const dir = copyApp(t);
  const r = run(dir);
  assert.doesNotMatch(r.stdout + r.stderr, /u1-4: lines\[\d+\]: answers/);
});
