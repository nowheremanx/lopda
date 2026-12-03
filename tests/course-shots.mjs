// Screenshot regression for the store app English for Travel (registry/apps/english-travel): proves that a refactor
// of the app or of the course player it will share (sdk/lo-course.js) leaves every screen the learner sees identical.
// Not a node:test file (no *.test.mjs); needs Playwright, which the repo does not depend on.
//
//   node tests/course-shots.mjs capture <repoRoot> <outDir> [--only=<substring>] [--sizes=430x932,...]
//                                                  serve <repoRoot>, drive the app in sdk/dev.html, write one PNG per screen
//   node tests/course-shots.mjs compare <dirA> <dirB>   pixel-compare same-named files; exit 1 on any DIFF/missing
//                                                       (per-channel differences up to 2 count as equal, see TOLERANCE;
//                                                       diff images for differing PNGs go to <dirB>/diff/)
//
// Typical use: capture the tree before the refactor and the tree after into two dirs, then compare them.
// The refactor being checked (docs/design/lo-course.md section 5, step 4) must not change a pixel, a sentence, a
// target id or a save field, so a screenshot tool that never flakes is the cheapest proof of that.
//
// The screens, each at 331 x 359 and 390 x 844 (the smallest handheld stage with the chin pad, and a tall phone):
//   title (lo-title's home), the route, the warm-up's part card, the quit box, a warm-up teaching card, the match
//   board, the scene's kinds (a plain line, a choice, an oops after a wrong choice, the free tip pad, the meal
//   arriving), the practice's five kinds of question the course asks (meaning, english, fill, order, listen; the
//   old course's "reply" is never built), the still/photo card that ends a lesson, the phrasebook, the review's
//   card and its first question, the unit quiz's card, its first question and its badge, and unit 4's free menu.
// A lesson is played through the app's own taps, so the pictures are the ones a learner reaches; the screens that
// need saved progress (the review due, the quiz open, unit 4's menu unlocked) are reached by writing the app's
// save document first, the way tests/e2e-english-travel.test.mjs does, instead of playing everything before them.
//
// Why two runs of the same code give identical files (the hard part of a screenshot tool):
//  - Time: a fake clock is installed before the load and paused on a fixed instant (2026-12-01T09:01:00Z), so
//    Date.now(), new Date(), setTimeout, setInterval and requestAnimationFrame all move only when this script says
//    so. The app draws its scenes from Date.now() and repaints from requestAnimationFrame, and its taps are guarded
//    for 400 ms of clock time: with a real clock every frame and every guard would land somewhere else. Instead each
//    action moves the clock by a fixed amount, so a shot is always at the same instant since the screen appeared.
//    (page.clock.install alone does not pause: the clock keeps following real time — two runs drifted ~100 ms —
//    so the clock is paused, and only clock.runFor moves it.) The time zone is pinned to UTC and the date to
//    2026-12-01, so the "today" of the review and the goal is the same everywhere.
//  - The clock is never moved while waiting for something that arrives on the real clock (the harness posts a key
//    press into the app's frame as a message): a state that is only a message away is waited for in real time, or
//    two runs would take a different number of 50 ms steps to see it.
//  - Math.random is replaced by a seeded generator (addInitScript): the app draws every lesson's shuffle seed from
//    it, so the same option order comes up on every run.
//  - The phone's voice is stubbed with one that always answers "done": a machine with no voices would make the app
//    show its "English speech is unavailable" notice, and a machine with voices would speak, so the screens would
//    differ between computers.
//  - A fresh browser context per session (empty storage), the app save seeded through an init script, one fixed
//    viewport per size, deviceScaleFactor 1, and no service worker.
//  - A picture is taken by the PNG of the app's own iframe only, after the clock has been run on by a fixed 600 ms,
//    so the page around the app (its log, its buttons) can never leak into the diff.

import { createServer } from "node:http";
import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { join, extname, normalize, resolve, dirname, delimiter } from "node:path";
import { createRequire } from "node:module";
import { inflateSync, deflateSync } from "node:zlib";
import { launchChromium } from "./helpers.mjs";

const APP = "registry/apps/english-travel";
/* the smallest stage (sdk/UI.md) and a tall phone; --sizes=430x932,... captures other phones instead */
const sizesArg = process.argv.find((a) => a.indexOf("--sizes=") === 0);
const SIZES = sizesArg ? sizesArg.slice(8).split(",").map((t) => t.split("x").map(Number)) : [[331, 359], [390, 844]];
/* The fixed instant the fake clock starts at: the day the review and the goal are read on, in UTC (the context
   pins the time zone). */
const FIXED_TIME = "2026-12-01T09:00:00Z";
/* And the instant it is paused on, 09:01: exactly 60 s later, which is a whole 3750 of the 16 ms steps
   requestAnimationFrame is emulated with, so every run's frames fall on the same instants. */
const CLOCK_AT = Date.parse(FIXED_TIME) + 60000;
const TODAY = "2026-12-01", YESTERDAY = "2026-11-30";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };

/* ES imports ignore NODE_PATH, so a globally installed Playwright is found through require instead: usually it sits
   in a node_modules of a folder above the worktree, or in the tree being photographed (a frozen copy of main may
   carry a linked one, so a capture can run without touching the working tree it compares against) */
async function loadPlaywright(rootArg) {
  try { return await import("playwright"); } catch {}
  const dirs = (process.env.NODE_PATH || "").split(delimiter).filter(Boolean)
    .concat(join(dirname(dirname(process.execPath)), "lib", "node_modules"));
  if (rootArg) {
    for (let d = resolve(rootArg); ; d = dirname(d)) { dirs.push(join(d, "node_modules")); if (dirname(d) === d) break; }
  }
  for (const d of dirs) { try { return createRequire(join(d, "x.js"))("playwright"); } catch {} }
  console.error("Playwright is not installed (npm i --no-save playwright)"); process.exit(2);
}

function serve(root) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(root, path.endsWith("/") ? path + "index.html" : path);
    try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

/* ---------------- page scripts, run before any of the page's own code ---------------- */

/* a seeded Math.random (mulberry32): the app picks each lesson's shuffle seed from it */
function seededRandom() {
  let a = 0x2f6e2b1;
  Math.random = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* One phone voice that always works, and says nothing: the dev harness speaks through runtime/speech.js, which
   wants getVoices() and a real SpeechSynthesisUtterance. Chromium headless has no voices, so the app would ink its
   "English speech is unavailable" notice on the screen, while a laptop with voices would not — the same tree would
   photograph differently on two machines. The events fire from timers, so the fake clock keeps them repeatable. */
function quietVoice() {
  const voices = [{ name: "stub", lang: "en-US", default: true, localService: true, voiceURI: "stub" }];
  const synth = {
    getVoices() { return voices; },
    speak(u) {
      setTimeout(() => { if (u.onstart) u.onstart(); }, 0);
      setTimeout(() => { if (u.onend) u.onend(); }, 60);
    },
    cancel() {}, pause() {}, resume() {},
    paused: false, speaking: false, pending: false, onvoiceschanged: null
  };
  /* an utterance of our own, so assigning a plain voice object (a real one needs the browser's constructor) is
     just a property write, and the events speech.js listens to are ours to fire */
  class Utterance extends EventTarget {
    constructor(text) { super(); this.text = String(text == null ? "" : text); this.lang = ""; this.voice = null; this.volume = 1; }
  }
  try { Object.defineProperty(window, "speechSynthesis", { configurable: true, get: () => synth }); } catch {}
  try { Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: Utterance }); } catch {}
}

/* the app's save, written before its first read; the harness keeps app data in localStorage under one key */
function seedSave(doc) {
  if (!doc) return;
  try { localStorage.setItem("lopda-dev:english-travel", JSON.stringify({ "english-travel-state": doc })); } catch {}
}

/* ---------------- capture ---------------- */

/* The app's own stops, numbered along the whole trip by CourseMap.flat's rule: every lesson of a unit, then the
   unit's quiz when it has two lessons or more. The numbering is read from the course the app ships, because a
   lesson's stone is found by its number ("n14") and a hardcoded number would rot the day a lesson is added. */
async function stopNumbers(root) {
  const src = await readFile(join(root, APP, "src", "course-data.js"), "utf8");
  /* the file is one `var COURSE = {...};`, so running it in a function and returning the name is enough */
  const course = new Function(src + "\nreturn COURSE;")();
  if (!course || !Array.isArray(course.lessons) || !Array.isArray(course.units)) throw new Error(APP + "/src/course-data.js has no COURSE");
  const have = new Set(course.lessons.map((l) => l.id));
  const unitOrder = [1, 2, 3, 4, 5, 6];                /* app.js's TRIP, the trip's unit order */
  const out = {};
  let n = 0;
  for (const u of course.units) {
    if (!u || typeof u.unit !== "number" || unitOrder.indexOf(u.unit) < 0) continue;
    const ids = (Array.isArray(u.lessons) ? u.lessons : []).filter((id) => have.has(id));
    for (const id of ids) out[id] = n++;
    if (ids.length >= 2) out["u" + u.unit + "-test"] = n++;
  }
  return out;
}

/* advance the fake clock until the check holds; the page's own timers only run while we advance, so a poll has to
   move the clock itself instead of sleeping */
async function pump(p, check, what, steps = 400) {
  for (let i = 0; i < steps; i++) {
    if (await check()) return;
    await p.clock.runFor(50);
  }
  throw new Error("timed out waiting for " + what);
}

/* The boot is the one part timed by the machine rather than by the fake clock: waiting for it must not move the
   clock, or two runs would begin their first screen at fake times a few pump steps apart (and a 16 ms frame would
   land elsewhere in a scene). Poll on the real clock first and only fall back to moving the fake one if the page
   needs a timer to get there. */
async function boot(p, check, what) {
  for (let i = 0; i < 600; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  await pump(p, check, what);
}

/* one page of the harness: a fresh context (its own storage and clock), the app at a stage size, ready */
async function open(browser, base, seed, size, errors) {
  const [w, h] = size;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1,
    hasTouch: false, locale: "en-US", timezoneId: "UTC", serviceWorkers: "block" });
  /* note: launchChromium installs the quiet real speech on every context first; quietVoice() is added after it, so
     its init script runs later and wins */
  await ctx.addInitScript(seededRandom);
  await ctx.addInitScript(quietVoice);
  await ctx.addInitScript(seedSave, seed);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.clock.install({ time: new Date(FIXED_TIME) });
  /* install() alone leaves the clock following real time, and every round trip of this script would then lengthen
     it a little (two runs drifted by ~100 ms, enough for an animated scene to land a frame apart). pauseAt freezes
     it on a fixed instant: after this only clock.runFor moves time, by exactly the amounts this script asks for. */
  await p.clock.pauseAt(new Date(CLOCK_AT));
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=en`, { waitUntil: "load" });
  await boot(p, () => p.textContent("#log").then((t) => /loaded |load failed/.test(t)), "the harness to load the app");
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD && !!window.__et, null, { timeout: 500 }); frame = f; } catch {} }
    if (!frame) await new Promise((r) => setTimeout(r, 10));
  }
  if (!frame) throw new Error("the app frame never loaded");
  /* the harness's frame is 360 x 560; set it to the stage this run photographs */
  await p.locator("#app").evaluate((el, s) => { el.style.width = s[0] + "px"; el.style.height = s[1] + "px"; el.style.flex = "none"; }, size);
  await boot(p, () => frame.evaluate((s) => document.documentElement.clientWidth === s[0] && document.documentElement.clientHeight === s[1], size),
    `the app stage to be ${w} x ${h}`);
  await boot(p, () => frame.evaluate(() => !!(window.__et && window.__et.state && window.__et.state().ready)), "the app's save");
  /* the app booted at the harness's own 360 x 560 stage. The real resize event waits for a rendering frame, which a
     paused clock never gives, so it is sent by hand; then the title's keys have to be on the stage it now has. */
  await frame.evaluate(() => window.dispatchEvent(new Event("resize")));
  await pump(p, () => frame.evaluate((s) => {
    const t = window.__et.targets();
    return t.length > 0 && t.every((x) => x.r.x >= -1 && x.r.y >= -1 && x.r.x + x.r.w <= s[0] + 1 && x.r.y + x.r.h <= s[1] + 1);
  }, size), `the title's keys to be on the ${w} x ${h} stage`);
  /* the harness's own chin pad (its HTML keys) comes after the screen in the page and is painted over the bottom
     of a stage taller than the harness's 360 x 560 box: it is the harness, not the app, so it must not reach the
     picture */
  await p.evaluate(() => { const pad = document.getElementById("pad"); if (pad) pad.style.display = "none"; });
  const box = await p.locator("#app").boundingBox();     /* the app's own pixels, never the harness around it */
  if (!box || Math.round(box.width) !== w || Math.round(box.height) !== h) throw new Error("unexpected app box " + JSON.stringify(box));
  return { ctx, p, frame, box };
}

/* the taps, keys and waits, all through what the app draws on its canvas (window.__et), never its internals */
function drive(sess, out, prefix, only, names) {
  const { p, frame, box } = sess;
  const st = () => frame.evaluate(() => window.__et.state());
  const tg = () => frame.evaluate(() => window.__et.targets());
  const mayTap = () => frame.evaluate(() => window.__et.state().mayTap !== false);
  /* A change that travels through the harness (a key press is posted to the app's frame) arrives on the real
     clock, a task later. Polling for it while moving the fake clock would take a different number of 50 ms steps
     each run; a short real-time wait first makes the state settle without moving the clock at all. */
  const settleReal = async (fn) => {
    for (let i = 0; i < 10; i++) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 5)); }
    return false;
  };
  const until = async (fn, what, steps = 300) => {
    if (await settleReal(fn)) return;
    for (let i = 0; i < steps; i++) { if (await fn()) return; await p.clock.runFor(50); }
    throw new Error("timed out waiting for " + what);
  };
  const has = async (id) => (await tg()).some((t) => t.id === id);
  /* a tap on a target by its id, the way a finger sends it to the canvas; the 400 ms guard of a fresh screen is
     waited out first (a tap inside it is dropped on purpose) */
  const tapNow = (id) => frame.evaluate((want) => {
    const t = window.__et.targets().find((x) => x.id === want);
    if (!t) throw new Error("no target " + want);
    const x = t.r.x + t.r.w / 2, y = t.r.y + t.r.h / 2;
    const el = document.elementFromPoint(x, y);
    if (!el) throw new Error(`nothing at ${want} (${Math.round(x)},${Math.round(y)}) in a ` +
      `${document.documentElement.clientWidth}x${document.documentElement.clientHeight} stage; targets ` +
      JSON.stringify(window.__et.targets().map((u) => [u.id, Math.round(u.r.x), Math.round(u.r.y), Math.round(u.r.w), Math.round(u.r.h)])));
    const o = { clientX: x, clientY: y, bubbles: true, pointerId: 1 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
  }, id);
  const tap = async (id) => { await until(() => has(id), "target " + id); await until(mayTap, "the guard before " + id); await tapNow(id); await p.clock.runFor(40); };
  const key = async (k) => { await until(mayTap, "the guard before the key " + k); await p.keyboard.press(k); await p.clock.runFor(40); };
  /* a finger drag on the app's canvas; the moves are sent with the clock standing still, so the fling never starts
     (a drag shorter than 24 ms is noise) and the scroll lands on a whole number of pixels */
  const drag = (x, y0, y1) => frame.evaluate((a) => {
    const c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = (y) => ({ clientX: r.left + a.x, clientY: r.top + y, bubbles: true, pointerId: 3 });
    c.dispatchEvent(new PointerEvent("pointerdown", o(a.y0)));
    for (let k = 1; k <= 5; k++) c.dispatchEvent(new PointerEvent("pointermove", o(a.y0 + (a.y1 - a.y0) * k / 5)));
    c.dispatchEvent(new PointerEvent("pointerup", o(a.y1)));
  }, { x, y0, y1 });
  const dragRoad = async (dir) => {
    const r = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
    const mid = Math.round(r.height / 2), half = Math.min(55, Math.round(r.height / 4));
    await drag(Math.round(r.width / 2), dir > 0 ? mid + half : mid - half, dir > 0 ? mid - half : mid + half);
  };
  /* the path opens on the first unfinished stop, so a stone further along the road is dragged into view (down
     first, then up if it was above) */
  const showStop = async (id) => {
    const shown = () => frame.evaluate((want) => window.__et.targets().some((t) => t.id === want), id);
    const sig = () => frame.evaluate(() => window.__et.targets().map((t) => t.id + "@" + Math.round(t.r.y)).join(","));
    for (const dir of [1, -1]) {
      let last = null;
      for (let k = 0; k < 40 && !(await shown()); k++) {
        const at = await sig();
        if (at === last) break;                         /* the road has no more to give this way */
        last = at;
        await dragRoad(dir);
        await p.clock.runFor(70);
      }
      if (await shown()) return;
    }
    throw new Error("the path never showed the target " + id);
  };
  const tapStop = async (id) => { await showStop(id); await tap(id); };
  /* the title's menu rolls to a key before it picks it: a tap on the other key moves the menu, the next picks */
  const openFromTitle = async (id) => {
    for (let i = 0; i < 4; i++) {
      await tap(id);
      if ((await st()).screen !== "title") return;
      await p.clock.runFor(300);
    }
    throw new Error("the title never opened " + id);
  };
  const shot = async (name) => {
    const full = prefix + name;
    if (only && full.indexOf(only) < 0) return;
    await p.clock.runFor(600);                          /* a fixed settle: the blink, the talk beat and the scene */
    await writeFile(join(out, full + ".png"),
      await p.screenshot({ clip: box, animations: "disabled", caret: "hide" }));
    names.push(full);
  };
  /* a warm-up card's continue key; the screen's own 400 ms guard is waited out by tap() */
  const nextWarmCard = () => tap("next");
  /* the warm-up's board: a key taller than the screen scrolls, so a finger drags it until the key is in view; a
     board that fits has every key a target already, and must never be dragged (a drag on a still list is a tap) */
  const tapBoard = async (id) => {
    for (let k = 0; k < 12 && !(await has(id)); k++) {
      const s = await st();
      if (!s.warm || !(s.warm.scrollMax > 0)) break;
      await drag(80, k < 6 ? 150 : 110, k < 6 ? 110 : 150);
      await p.clock.runFor(60);
    }
    await tap(id);
  };
  const warmToMatch = async () => {
    for (let i = 0; i < 30; i++) {
      const s = await st();
      if (s.step !== "warm") throw new Error("left the warm-up before the board");
      if (s.warm.phase === "match") return s;
      await nextWarmCard();
    }
    throw new Error("the warm-up never reached its match board");
  };
  const pairAll = async (s) => {
    for (let li = 0; li < s.warm.left.length; li++) {
      const ri = s.warm.right.findIndex((r) => r.key === s.warm.left[li].key);
      if (ri < 0) throw new Error("no Chinese key for " + s.warm.left[li].text);
      await tapBoard("L" + li);
      await tapBoard("R" + ri);
    }
  };
  /* the card between a lesson's parts */
  const drivePart = () => tap("next");
  /* the warm-up: every teaching card, then the board's pairs; a board already paired waits for its go-on */
  const driveWarm = async (s) => {
    if (s.warm.phase === "match") {
      if (s.warm.matched >= s.warm.left.length) {
        await until(async () => { const n = await st(); return n.step !== "warm" || n.warm.phase !== "match"; }, "the board's go-on");
        return;
      }
      await pairAll(s);
      return;
    }
    await nextWarmCard();
  };
  /* one exercise, answered right (the board's four views: pick, fill, build) */
  const answerRight = async (s) => {
    const ex = s.ex;
    if (s.phase === "fb") { await tap("next"); return; }
    if (ex.view === "pick" || ex.view === "reply") { await tap("opt" + ex.answer); return; }
    const used = [];
    const tiles = ex.view === "fill" ? ex.gapWords : ex.seq;
    for (const w of tiles) {
      const i = ex.tiles.findIndex((t, j) => !used.includes(j) && (ex.view === "fill" ? t.toLowerCase() === w.toLowerCase() : t === w));
      if (i < 0) throw new Error("no tile for " + w);
      used.push(i);
      await tap("tile" + i);
    }
    await tap("check");
  };
  const driveDrill = async (s, onAsk) => {
    if (s.phase === "fb") { await tap("next"); return; }
    if (onAsk) await onAsk(s);
    await answerRight(s);
  };
  return { st, until, tap, key, tapStop, openFromTitle, shot, warmToMatch, pairAll, drivePart, driveWarm, driveDrill };
}

/* Unit 4's four lessons seen and done, three phrases due today: the phrasebook's full list, the review's card and
   the unit quiz's open stone. `picks` stays empty, so nothing of another run's notebook leaks in. */
const SEED_STUDY = {
  v: 1,
  srs: { boxes: { "u4-1.1": [1, TODAY], "u4-1.2": [1, TODAY], "u4-1.3": [1, TODAY] },
    days: { last: YESTERDAY, streak: 3 } },
  prog: { les: ["u4-1", "u4-2", "u4-3", "u4-4"], goal: { day: TODAY, n: 0 }, log: [YESTERDAY] },
  picks: {},
  seen: ["u4-1", "u4-2", "u4-3", "u4-4"]
};

/* 4-1 done unlocks 4-2, whose scene holds the free menu ("Drinks" and the rest) */
const SEED_MENU = {
  v: 1,
  srs: { boxes: {}, days: { last: "", streak: 0 } },
  prog: { les: ["u4-1"], goal: { day: "", n: 0 }, log: [] },
  picks: {},
  seen: ["u4-1"]
};

/* The three walks. Each lists the screens it writes, so --only can skip a whole walk. */
function sessions(stopN) {
  return [
    {
      seed: null,
      screens: ["01-title", "02-path", "03-part-warm", "04-exit-dialog", "05-warm-card", "06-match",
        "07-scene-line", "08-scene-choice", "09-scene-oops", "10-scene-free-tip", "11-scene-serve",
        "12-practice-meaning", "13-practice-english", "14-practice-fill", "15-practice-order",
        "16-practice-listen", "17-photo"],
      /* 4-1 from a fresh save: every screen of one lesson, played as a learner plays it */
      async run(d) {
        await d.shot("01-title");
        await d.openFromTitle("learn");
        await d.until(async () => (await d.st()).screen === "path", "the path");
        await d.shot("02-path");
        await d.tapStop("n" + stopN["u4-1"]);
        await d.until(async () => (await d.st()).step === "part", "the warm-up's card");
        await d.shot("03-part-warm");
        /* B on the card is the lesson's way out; the box it opens is the learner's one "are you sure?" */
        await d.key("z");
        await d.until(async () => (await d.st()).dialog, "the quit box");
        await d.shot("04-exit-dialog");
        await d.tap("dlg0");                                   /* Stay: the card comes back, nothing is lost */
        await d.tap("next");
        await d.until(async () => (await d.st()).warm && (await d.st()).warm.phase === "card", "a warm-up card");
        await d.shot("05-warm-card");
        await d.warmToMatch();
        await d.shot("06-match");
        const board = await d.st();
        await d.pairAll(board);
        /* the board's go-on shows the scene's card; Continue starts the scene */
        await d.until(async () => (await d.st()).step === "part", "the scene's card");
        await d.drivePart();

        let sawLine = false, sawChoice = false, sawOops = false, sawFree = false;
        for (let i = 0; i < 200; i++) {
          const s = await d.st();
          if (s.step === "part") break;                    /* the scene ended: its practice card is up */
          if (s.step !== "play") throw new Error("4-1 left its scene at " + s.step);
          if (s.phase === "line") {
            if (!sawLine) { sawLine = true; await d.shot("07-scene-line"); }
            await d.tap(s.receipt ? "receipt" : "next");
          } else if (s.phase === "choice") {
            if (!sawChoice) { sawChoice = true; await d.shot("08-scene-choice"); }
            if (!sawOops) {
              /* a wrong key: the other person's puzzled reply is the scene's "oops" moment, then the question
                 comes back with the right sentence as a hint */
              sawOops = true;
              await d.tap("opt" + ((s.answer + 1) % s.options));
              await d.until(async () => (await d.st()).phase === "oops", "the wrong choice's reply");
              await d.shot("09-scene-oops");
              await d.tap("next");
              await d.until(async () => (await d.st()).phase === "choice", "the question again");
              await d.tap("opt" + (await d.st()).answer);
            } else {
              await d.tap("opt" + s.answer);
            }
          } else if (s.phase === "oops") {
            await d.tap("next");
          } else if (s.phase === "free") {
            if (!sawFree) { sawFree = true; await d.shot("10-scene-free-tip"); }   /* 4-1's tip pad */
            const at = s.labels.indexOf("No tip");
            await d.tap("opt" + (at >= 0 ? at : 0));
          } else if (s.phase === "serve") {
            await d.shot("11-scene-serve");                    /* the latte arrives on the counter */
            await d.tap("dish0");                              /* a tap names the dish */
            await d.tap("next");
          } else {
            throw new Error("4-1's scene showed " + s.phase);
          }
        }
        /* the practice: every kind of question the course asks, in the order the lesson lists them */
        const PRACTICE = { meaning: "12-practice-meaning", english: "13-practice-english", fill: "14-practice-fill",
          order: "15-practice-order", listen: "16-practice-listen" };
        const shotType = {};
        for (let i = 0; i < 120; i++) {
          const s = await d.st();
          if (s.step === "part") { await d.drivePart(); continue; }
          if (s.step === "photo") break;
          if (s.step !== "drill") throw new Error("the practice showed " + s.step);
          await d.driveDrill(s, async (ask) => {
            const name = PRACTICE[ask.ex.type];
            if (name && !shotType[ask.ex.type]) { shotType[ask.ex.type] = true; await d.shot(name); }
          });
        }
        await d.shot("17-photo");                              /* the still that finishes the lesson */
      }
    },
    {
      seed: SEED_STUDY,
      screens: ["18-phrasebook", "19-review-card", "20-review-question", "21-quiz-card", "22-quiz-question", "23-quiz-done"],
      /* the phrasebook, the daily review and the unit quiz, from the seeded save */
      async run(d) {
        await d.openFromTitle("phrases");
        await d.until(async () => (await d.st()).screen === "phrases", "the phrasebook");
        await d.shot("18-phrasebook");
        await d.key("z");                                      /* the phrasebook's way back is B */
        await d.until(async () => (await d.st()).screen === "title", "the title");
        await d.openFromTitle("learn");
        await d.until(async () => (await d.st()).screen === "path", "the path");

        /* the review opens on its card, then asks the phrases that are due */
        await d.tap("review");
        await d.until(async () => (await d.st()).kind === "review" && (await d.st()).step === "part", "the review's card");
        await d.shot("19-review-card");
        await d.drivePart();
        await d.until(async () => (await d.st()).step === "drill" && (await d.st()).phase === "ask", "the review's first question");
        await d.shot("20-review-question");
        /* B, then Leave: the review keeps what was answered and the path comes back */
        await d.key("z");
        await d.until(async () => (await d.st()).dialog, "the review's quit box");
        await d.tap("dlg1");
        await d.until(async () => (await d.st()).screen === "path", "the path");

        /* the unit quiz: the unit's own stone, its card, its first question, its badge */
        await d.tapStop("n" + stopN["u4-test"]);
        await d.until(async () => (await d.st()).kind === "test" && (await d.st()).step === "part", "the quiz's card");
        await d.shot("21-quiz-card");
        await d.drivePart();
        await d.until(async () => (await d.st()).step === "drill" && (await d.st()).phase === "ask", "the quiz's first question");
        await d.shot("22-quiz-question");
        for (let i = 0; i < 80; i++) {
          const s = await d.st();
          if (s.step === "done") break;
          if (s.step !== "drill") throw new Error("the quiz showed " + s.step);
          await d.driveDrill(s);
        }
        await d.shot("23-quiz-done");
      }
    },
    {
      seed: SEED_MENU,
      screens: ["24-scene-free-menu"],
      /* 4-2's free menu: the four courses of the meal are picked on a card with no right answer */
      async run(d) {
        await d.openFromTitle("learn");
        await d.until(async () => (await d.st()).screen === "path", "the path");
        await d.tapStop("n" + stopN["u4-2"]);
        for (let i = 0; i < 100; i++) {
          const s = await d.st();
          if (s.step === "part") { await d.drivePart(); continue; }
          if (s.step === "warm") { await d.driveWarm(s); continue; }
          if (s.step !== "play") throw new Error("4-2 left its scene at " + s.step);
          if (s.phase === "free") { await d.shot("24-scene-free-menu"); return; }
          if (s.phase === "choice") { await d.tap("opt" + s.answer); continue; }
          if (s.phase === "oops") { await d.tap("next"); continue; }
          await d.tap(s.receipt ? "receipt" : "next");
        }
        throw new Error("4-2's scene never showed its menu");
      }
    }
  ];
}

async function capture(rootArg, outArg, only) {
  const root = resolve(rootArg), out = resolve(outArg);
  const pw = await loadPlaywright(root);
  const stopN = await stopNumbers(root);
  for (const id of ["u4-1", "u4-2", "u4-test"]) if (stopN[id] === undefined) throw new Error("the course has no stop " + id);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const started = Date.now();
  /* without --disable-site-isolation-trials, sandboxed iframes render blank in headless Chromium */
  const browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials", "--force-color-profile=srgb", "--font-render-hinting=none"] });
  const errors = [];
  const names = [];
  try {
    for (const size of SIZES) {
      const prefix = "w" + size[0] + "-";
      for (const s of sessions(stopN)) {
        if (only && !s.screens.some((n) => (prefix + n).indexOf(only) >= 0)) continue;
        const sess = await open(browser, base, s.seed, size, errors);
        try {
          const d = drive(sess, out, prefix, only, names);
          const before = names.length;
          await s.run(d);
          const made = names.length - before;
          if (!only && made !== s.screens.length) throw new Error(`${prefix}: ${made} of the ${s.screens.length} screens were written`);
          console.log(`${prefix}${s.screens[0]}..${s.screens[s.screens.length - 1]}: ${made} shot(s)`);
        } finally { await sess.ctx.close(); }
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`captured ${names.length} files into ${out} in ${Math.round((Date.now() - started) / 1000)} s`);
  /* informational only: the sandboxed app frame logs a service-worker complaint on some Chromium builds */
  const seen = new Map();
  for (const e of errors) seen.set(e, (seen.get(e) || 0) + 1);
  for (const [e, n] of seen) console.log(`page error x${n}: ${e.slice(0, 160)}`);
}

/* ---------------- compare ----------------
   A PNG is decoded here, with node:zlib, not in a browser: the comparison then needs no Playwright at all, so a
   refactor's screenshots can be checked on a machine that only has Node. Chromium writes 8-bit, non-interlaced,
   RGB or RGBA pictures, which is all this decodes; anything else fails loudly instead of comparing wrongly. */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }

function decodePNG(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8, w = 0, h = 0, depth = 0, color = 0, interlace = 0;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; color = data[9]; interlace = data[12]; }
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[color];
  if (depth !== 8 || interlace !== 0 || !channels) throw new Error(`PNG ${w}x${h}: unsupported depth ${depth}, colour type ${color}, interlace ${interlace}`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * channels, px = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {                       /* the four PNG filters, 8-bit samples */
      const a = i >= channels ? line[i - channels] : 0, b = prev[i], c = i >= channels ? prev[i - channels] : 0;
      if (filter === 1) line[i] = (line[i] + a) & 255;
      else if (filter === 2) line[i] = (line[i] + b) & 255;
      else if (filter === 3) line[i] = (line[i] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        line[i] = (line[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      } else if (filter !== 0) throw new Error("PNG filter " + filter);
    }
    for (let x = 0; x < w; x++) {
      const i = x * channels, o = (y * w + x) * 4;
      if (channels >= 3) { px[o] = line[i]; px[o + 1] = line[i + 1]; px[o + 2] = line[i + 2]; px[o + 3] = channels === 4 ? line[i + 3] : 255; }
      else { px[o] = px[o + 1] = px[o + 2] = line[i]; px[o + 3] = channels === 2 ? line[i + 1] : 255; }
    }
    prev = line;
  }
  return { w, h, px };
}

/* a red-on-grey diff image, only written for a file that differs */
function encodePNG(w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/* Chromium's software rasteriser very rarely lands one pixel one level off (e.g. 26,28,24 vs 26,29,25 in a
   panel corner) between identical runs. Real changes move a pixel by a whole tone (30+ levels), so a
   per-channel difference of up to 2 counts as the same pixel. */
const TOLERANCE = 2;
async function compare(aArg, bArg) {
  const A = resolve(aArg), B = resolve(bArg);
  const list = async (d) => (await readdir(d, { withFileTypes: true })).filter((e) => e.isFile() && e.name.endsWith(".png")).map((e) => e.name);
  const [la, lb] = await Promise.all([list(A), list(B)]);
  const all = [...new Set([...la, ...lb])].sort();
  await rm(join(B, "diff"), { recursive: true, force: true });
  let bad = 0;
  for (const name of all) {
    if (!la.includes(name)) { console.log(`${name}: MISSING in ${aArg}`); bad++; continue; }
    if (!lb.includes(name)) { console.log(`${name}: MISSING in ${bArg}`); bad++; continue; }
    const [x, y] = await Promise.all([readFile(join(A, name)), readFile(join(B, name))]);
    const p = decodePNG(x), q = decodePNG(y);
    if (p.w !== q.w || p.h !== q.h) { console.log(`${name}: DIFF size ${p.w}x${p.h} vs ${q.w}x${q.h}`); bad++; continue; }
    let n = 0, first = null;
    const diff = Buffer.alloc(p.px.length);
    for (let i = 0; i < p.px.length; i += 4) {
      const d = Math.max(Math.abs(p.px[i] - q.px[i]), Math.abs(p.px[i + 1] - q.px[i + 1]), Math.abs(p.px[i + 2] - q.px[i + 2]), Math.abs(p.px[i + 3] - q.px[i + 3])) > TOLERANCE;
      if (d) { n++; if (!first) first = [((i / 4) % p.w), Math.floor(i / 4 / p.w)]; diff.set([255, 0, 0, 255], i); }
      else { const g = (q.px[i] >> 2) + 150; diff.set([g, g, g, 255], i); }
    }
    if (!n) { console.log(`${name}: same`); continue; }
    await mkdir(join(B, "diff"), { recursive: true });
    await writeFile(join(B, "diff", name), encodePNG(p.w, p.h, diff));
    console.log(`${name}: DIFF ${n} pixels (first at ${first[0]},${first[1]}; diff/${name})`);
    bad++;
  }
  console.log(bad ? `${bad} of ${all.length} files differ` : `all ${all.length} files same`);
  process.exit(bad ? 1 : 0);
}

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.indexOf("--only=") === 0);
const only = onlyArg ? onlyArg.slice("--only=".length) : "";
const [cmd, a, b] = args.filter((x) => x.indexOf("--only=") !== 0 && x.indexOf("--sizes=") !== 0);
if (cmd === "capture" && a && b) await capture(a, b, only);
else if (cmd === "compare" && a && b) await compare(a, b);
else { console.error("usage: node tests/course-shots.mjs capture <repoRoot> <outDir> [--only=<substring>] [--sizes=WxH,...] | compare <dirA> <dirB>"); process.exit(2); }
