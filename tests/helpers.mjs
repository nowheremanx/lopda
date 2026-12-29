// Shared by the tests: repo paths, running the browser scripts in a vm, running the tools.
import { readFileSync, readdirSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

export const ROOT = join(import.meta.dirname, "..");
export const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
export const readJSON = (rel) => JSON.parse(read(rel));
/* every runtime script of ours (core, built-ins in apps/, boot, strings, platform, sw); vendor/ is third-party.
   streets/letters8.js is a lazy-loaded bitmap font cached by the service worker, not a page script;
   tests/streets.test.mjs checks it separately. */
export const RUNTIME_JS = readdirSync(join(ROOT, "runtime"), { recursive: true })
  .map((f) => f.split("\\").join("/")).filter((f) => f.endsWith(".js") && !f.startsWith("vendor/") && f !== "streets/letters8.js")
  .sort().map((f) => "runtime/" + f);

/* run a runtime/sdk script (ES5, browser globals) in a fresh context; returns the context */
export function runScript(rel, globals) {
  const ctx = vm.createContext(Object.assign({ console }, globals));
  if (!("window" in ctx)) ctx.window = ctx;
  vm.runInContext(read(rel), ctx, { filename: rel });
  return ctx;
}

/* tools/check-app.mjs in this process, the same { code, out } as tool("check-app.mjs", ...dirs) without the stderr
   of a process: starting one costs a few seconds of tools/lo-game-lib.mjs setup, and the checker tests made
   about a hundred (CONTRIBUTING.md, "CI time"). Use: const check = await checker(); check(dir) */
export async function checker() {
  const { report } = await import(pathToFileURL(join(ROOT, "tools", "check-app.mjs")).href);
  return (...dirs) => {
    try { return report(dirs); } catch (e) { return { code: 1, out: String((e && e.stack) || e) }; }
  };
}

/* run a tool and capture its output; never throws on a non-zero exit */
export function tool(name, ...args) {
  const r = spawnSync(process.execPath, [join(ROOT, "tools", name), ...args], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

/* a throwaway folder; removed when the test ends */
export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "lopda-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/* copy a folder (an app) into a fresh temp dir under a chosen folder name */
export function copyApp(t, from, name) {
  const dir = join(tempDir(t), name);
  cpSync(join(ROOT, from), dir, { recursive: true });
  return dir;
}

/* A speed limit in a test: the fastest of up to three runs of fn, in ms. CI runs three test files at once on a shared
   machine, so one run's wall time swings two-fold and more (0.44 to 1.07 s for the same code); code that really got
   slower is slow all three times. Stops at the first run under the limit. */
export function fastestMs(limit, fn) {
  let best = Infinity;
  for (let i = 0; i < 3 && !(best < limit); i++) {
    const t0 = performance.now();
    fn();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

/* The app stages a layout must cover (CSS pixels, sdk/UI.md sections 1 and 13): iPhone SE with the chin pad,
   iPhone 14-16 and Pro Max with it, the shortest Safari tab seen (348 x 323), and Pro Max without the pad. */
export const PHONE_STAGES = [[331, 359], [346, 518], [386, 606], [348, 323], [386, 738]];

export const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u;

/* ---------- a quiet Chromium for the browser tests ----------
   Every test that starts Chromium goes through launchChromium (tests/repo.test.mjs checks), so a run on a laptop makes
   no sound. Two parts, both checked on a Mac with `pmset -g assertions` (coreaudiod holds an assertion while the speaker
   is open):
   - --mute-audio and --disable-audio-output: Web Audio, <audio> and named sounds play into a fake output that never
     opens the speaker; AudioContext's clock still runs, element.muted is untouched, and OfflineAudioContext renders as
     before.
   - speechSynthesis talks to the system's speech engine, which neither flag reaches. QUIET_SPEECH stands in for
     speak() and cancel() on SpeechSynthesis.prototype only: the voices stay the real ones, an utterance fires start
     and, after a time that grows with its length, end (cancel fires error "interrupted" / "canceled", as Chromium
     does), but nothing is spoken. A test that replaces window.speechSynthesis with its own stub replaces the whole
     object, so its stub still records every call. */
export const QUIET_ARGS = ["--mute-audio", "--disable-audio-output"];

function QUIET_SPEECH() {
  const P = window.SpeechSynthesis && window.SpeechSynthesis.prototype;
  if (!P || P.__quiet) return;
  const queue = [];
  let cur = null, timer = 0;
  const fire = (u, type, error) => {
    let e;
    try { e = error ? new SpeechSynthesisErrorEvent(type, { utterance: u, error }) : new SpeechSynthesisEvent(type, { utterance: u }); }
    catch { e = new Event(type); if (error) e.error = error; }
    u.dispatchEvent(e);
  };
  const next = () => {
    if (cur || !queue.length) return;
    cur = queue.shift();
    const u = cur, rate = u.rate > 0 ? u.rate : 1;
    timer = setTimeout(() => {
      if (cur !== u) return;
      fire(u, "start");
      timer = setTimeout(() => { if (cur !== u) return; cur = null; fire(u, "end"); next(); },
        Math.max(150, 60 * String(u.text || "").length) / rate);
    }, 0);
  };
  Object.defineProperties(P, {
    __quiet: { value: true },
    speak: { configurable: true, writable: true, value(u) { queue.push(u); next(); } },
    cancel: { configurable: true, writable: true, value() {
      clearTimeout(timer);
      const was = cur, rest = queue.splice(0);
      cur = null;
      if (was) fire(was, "error", "interrupted");
      rest.forEach((u) => fire(u, "error", "canceled"));
    } },
    speaking: { configurable: true, get: () => !!cur },
    pending: { configurable: true, get: () => queue.length > 0 }
  });
}

/* pw.chromium.launch with QUIET_ARGS added to the test's own args; every context and page it opens gets QUIET_SPEECH */
export async function launchChromium(pw, options = {}) {
  const browser = await pw.chromium.launch({ ...options, args: [...QUIET_ARGS, ...(options.args || [])] });
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => { const ctx = await newContext(opts); await ctx.addInitScript(QUIET_SPEECH); return ctx; };
  /* browser.newPage makes its own context, which closes with the page, as Playwright's own newPage does */
  browser.newPage = async (opts) => {
    const ctx = await browser.newContext(opts), page = await ctx.newPage();
    page.on("close", () => ctx.close().catch(() => {}));
    return page;
  };
  return browser;
}

/* HOME, the way a player leaves whatever the program: held, which leaves a quick one too (decisions.md section 143) */
export async function goHome(p) {
  if (await p.evaluate(() => !document.getElementById("v-home").hidden)) { await p.click("#home-key"); return; }
  const r = await p.locator("#home-key").boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
}
