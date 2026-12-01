// English for Travel (registry/apps/english-travel) in the dev harness, at the smallest handheld screen,
// 331 x 359, and at 390 x 844: the title opens the path and the phrasebook, a lesson passes the cards between
// its parts (warm-up, scene, practice), its warm-up (cards then match), 4-1's tip pad and drill reach the photo card,
// 4-2's menu rows and 4-3's receipt and percentage tip are tapped, 4-4 reaches its photo card,
// the unit quiz opens on its own card, asks all four lessons' phrases (a miss asked again), ends on its badge,
// and the review opens on its card and asks due phrases by meaning, english, fill and order. It also watches the
// save (v:2 is never written over, an unreadable save is left alone).
// Unit 4's stones, its quiz and the title's status are found from the real course, so the tests do not care which
// other units COURSE.units holds: a stop's path number is the trip's, and the road is dragged until its stone shows.
// Needs Playwright, which the repo does not depend on, so this test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-english-travel.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import vm from "node:vm";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/english-travel";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
let server, base, browser;

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  /* without this flag, sandboxed iframes render blank in headless Chromium */
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* the app frame after a load at a given stage size; waits for the save to settle so the title has its statuses */
async function appFrame(p, w, h) {
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD, null, { timeout: 300 }); frame = f; } catch {} }
    if (!frame) await sleep(50);
  }
  assert.ok(frame, "the app frame loads");
  await p.locator("#app").evaluate((el, size) => {
    el.style.width = size[0] + "px"; el.style.height = size[1] + "px"; el.style.flex = "none";
  }, [w, h]);
  await frame.waitForFunction((size) => document.documentElement.clientWidth === size[0] &&
    document.documentElement.clientHeight === size[1], [w, h], { timeout: 5000 });
  /* the fit runs from the observer and from render; one frame is enough */
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await frame.waitForFunction(() => window.__et && window.__et.state && window.__et.state().ready, null, { timeout: 5000 });
  return frame;
}

async function open(t, w = 331, h = 359) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=en`, { waitUntil: "load" });
  const frame = await appFrame(p, w, h);
  return { p, frame, errors };
}

/* write a save through the harness (the app's frame is sandboxed and cannot touch localStorage) */
async function seed(p, doc, w = 331, h = 359) {
  await p.evaluate((state) => {
    localStorage.setItem("lopda-dev:english-travel", JSON.stringify({ "english-travel-state": state }));
  }, doc);
  await p.reload({ waitUntil: "load" });
  return appFrame(p, w, h);
}

const state = (frame) => frame.evaluate(() => window.__et.state());
const targets = (frame) => frame.evaluate(() => window.__et.targets());

/* the real course, so a unit-4 stop is the stone the trip's numbering gives it whatever other units exist:
   every stop is numbered once across the trip, so "n0" is only unit 4's first lesson while unit 4 is first. */
const COURSE_CTX = (() => {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const f of ["sdk/lo-learn.js", "sdk/lo-course.js", APP + "/src/course-data.js", APP + "/src/trip.js"]) {
    vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  return ctx;
})();
const UNITS = COURSE_CTX.CourseMap.units(COURSE_CTX.COURSE);
const TRIP_NUMS = [1, 2, 3, 4, 5, 6];           /* app.js's TRIP, the trip's unit order */
const STOPS = COURSE_CTX.CourseMap.flat(UNITS, TRIP_NUMS);
const UNIT_NAMES = { 1: "Arrival", 2: "Transit", 3: "Hotel", 4: "Eating", 5: "Shops", 6: "Trouble" };
function stopOf(id) {
  const stop = STOPS.find((s) => s.id === id);
  assert.ok(stop, "the course holds the stop " + id);
  return stop;
}
/* the title's status, as the app computes it: the first unfinished stop in trip order */
function statusOf(done) {
  const stop = COURSE_CTX.CourseMap.firstUnfinished(UNITS, TRIP_NUMS, done);
  if (!stop) return "All done";
  return stop.unit + " " + UNIT_NAMES[stop.unit] + " · " + (stop.test ? "Unit quiz" : "Lesson " + stop.no);
}

/* a finger drag up or down the path's road (dir 1: the stones below come into view) */
async function dragRoad(frame, dir) {
  const box = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
  const mid = Math.round(box.height / 2), half = Math.min(55, Math.round(box.height / 4));
  await dragUp(frame, Math.round(box.width / 2),
    dir > 0 ? mid + half : mid - half,
    dir > 0 ? mid - half : mid + half);
}

/* bring a path stone on screen: the path opens on the first unfinished stop, which may be in another unit, so
   drag the road the way a finger does until the stone is wholly in view; if it is not below, look above */
async function showStop(frame, stop) {
  const id = "n" + stop.n;
  const shown = () => frame.evaluate((want) => window.__et.targets().some((t) => t.id === want), id);
  const sig = () => frame.evaluate(() => window.__et.targets().map((t) => t.id + "@" + Math.round(t.r.y)).join(","));
  for (const dir of [1, -1]) {
    let last = null;
    for (let k = 0; k < 40 && !(await shown()); k++) {
      const at = await sig();
      if (at === last) break;           /* the road has no more to give this way */
      last = at;
      await dragRoad(frame, dir);
      await sleep(70);
    }
    if (await shown()) return;
  }
  assert.fail("the path never showed stop " + id);
}

/* tap a stop: drag its stone into view, then tap it */
async function tapStop(frame, stop) {
  await showStop(frame, stop);
  await tapTarget(frame, "n" + stop.n);
}

/* a tap on a target by its id: the canvas under the point gets the pointer events a finger sends. It waits out the
   screen's 400 ms guard first (a tap inside it is dropped on purpose); tapNow() is the raw tap, for a test that
   means to land inside the guard. */
async function tapTarget(frame, id) {
  await frame.waitForFunction((want) => window.__et.targets().some((t) => t.id === want), id, { timeout: 5000 });
  await frame.waitForFunction(() => window.__et.state().mayTap !== false, null, { timeout: 5000 });
  await tapNow(frame, id);
}
async function tapNow(frame, id) {
  await frame.evaluate((want) => {
    const t = window.__et.targets().find((x) => x.id === want);
    const x = t.r.x + t.r.w / 2, y = t.r.y + t.r.h / 2;
    const el = document.elementFromPoint(x, y);
    if (!el) throw new Error("nothing at " + want);
    const o = { clientX: x, clientY: y, bubbles: true, pointerId: 1 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
  }, id);
}
/* a tap at a point, with no wait: a finger that lands the instant the screen changed */
async function tapPoint(frame, x, y) {
  await frame.evaluate((a) => {
    const el = document.elementFromPoint(a.x, a.y);
    if (!el) throw new Error("nothing at " + a.x + "," + a.y);
    const o = { clientX: a.x, clientY: a.y, bubbles: true, pointerId: 1 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
  }, { x, y });
}
/* a keyboard press: the harness forwards it to the app's frame; wait out the guard first, as a finger must */
async function press(frame, p, key) {
  await frame.waitForFunction(() => window.__et.state().mayTap !== false, null, { timeout: 5000 });
  await p.keyboard.press(key);
}

/* the label by a tapped dish: on the screen, never over the tapped dish itself, and never over another dish's centre */
function labelClear(now, W, H) {
  const lb = now.labelBox;
  assert.ok(lb, "the dish's label was drawn");
  assert.ok(lb.x >= 0 && lb.y >= 0 && lb.x + lb.w <= W && lb.y + lb.h <= H, `the label is inside the ${W} x ${H} screen`);
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const b of now.serveBoxes || []) {
    if (b.item === now.dish) {
      assert.ok(!overlaps(lb, b), "the label never covers the tapped dish");
      continue;
    }
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    assert.ok(!(cx >= lb.x && cx <= lb.x + lb.w && cy >= lb.y && cy <= lb.y + lb.h), "the label never covers another dish's centre");
  }
}

/* the title's menu rolls to a small word before it picks it: a tap on the other key moves the menu, the next picks */
async function openFromTitle(frame, id) {
  await tapTarget(frame, id);
  await sleep(200);
  if ((await state(frame)).screen === "title") await tapTarget(frame, id);
  const want = id === "learn" ? "path" : "phrases";
  await frame.waitForFunction((w) => window.__et.state().screen === w, want, { timeout: 5000 });
}

function insideTargets(list, w, h) {
  for (const x of list) {
    assert.ok(x.r.x >= -1 && x.r.y >= -1 && x.r.x + x.r.w <= w + 1 && x.r.y + x.r.h <= h + 1,
      `${x.id} is inside the ${w} x ${h} screen (${Math.round(x.r.x)}, ${Math.round(x.r.y)}, ${Math.round(x.r.w)}, ${Math.round(x.r.h)})`);
  }
}

/* every canvas target but the top bar's quit/back (and the full-screen anywhere) is a 44 css px finger target */
function tappableTargets(list, where) {
  for (const x of list) {
    if (x.id === "quit" || x.id === "back" || x.id === "anywhere") continue;
    assert.ok(x.r.h >= 43.5, `${where}: ${x.id} is ${Math.round(x.r.h)} px tall (need 44)`);
  }
}

/* one exercise, answered right by taps */
async function answerRight(frame, s) {
  const ex = s.ex;
  if (s.phase === "fb") { await tapTarget(frame, "next"); return; }
  if (ex.view === "pick" || ex.view === "reply") { await tapTarget(frame, "opt" + ex.answer); return; }
  if (ex.view === "fill") {
    const used = [];
    for (const g of ex.gapWords) {
      const i = ex.tiles.findIndex((t, j) => !used.includes(j) && t.toLowerCase() === g.toLowerCase());
      assert.ok(i >= 0, "a tile for " + g);
      used.push(i);
      await tapTarget(frame, "tile" + i);
    }
    await tapTarget(frame, "check");
    return;
  }
  if (ex.view === "build") {
    const used = [];
    for (const w of ex.seq) {
      const i = ex.tiles.findIndex((t, j) => !used.includes(j) && t === w);
      assert.ok(i >= 0, "a tile for " + w);
      used.push(i);
      await tapTarget(frame, "tile" + i);
    }
    await tapTarget(frame, "check");
    return;
  }
  assert.fail("unknown view " + ex.view);
}

/* the card between the parts. Its 400 ms guard starts at the repaint, which a slow machine draws late, so a tap
   inside it is dropped on purpose: tap again until the card goes on */
async function drivePart(frame, s) {
  assert.ok(["warm", "scene", "practice", "review", "quiz"].includes(s.part), "a real part card: " + s.part);
  const part = s.part;
  for (let k = 0; k < 6; k++) {
    await sleep(430);
    await tapTarget(frame, "next");
    const now = await state(frame);
    if (now.step !== "part" || now.part !== part) return now;
  }
  return state(frame);
}

/* the warm-up: every card's continue key (after the 400 ms guard), then every English/Chinese pair */
async function driveWarm(frame, s, opt = {}) {
  let cards = 0;
  for (let i = 0; i < 80; i++) {
    s = await state(frame);
    if (s.step !== "warm") return s;
    const list = await targets(frame);
    if (opt.onWarm) await opt.onWarm(s, list);
    if (s.warm.phase === "card") {
      assert.equal(s.warm.at, cards, "the card index follows the cards shown");
      assert.ok(s.warm.at < s.warm.cards);
      cards++;
      /* the warm card's 400 ms guard starts at the repaint, which a slow machine draws late: a tap inside it is
         dropped on purpose, so tap again until the card moves on */
      const at = s.warm.at;
      for (let k = 0; k < 6; k++) {
        await sleep(430);
        await tapTarget(frame, "next");
        const now = await state(frame);
        if (now.step !== "warm" || now.warm.phase !== "card" || now.warm.at !== at) break;
      }
    } else {
      assert.equal(s.warm.phase, "match");
      await sleep(430);                 /* the board's own 400 ms guard, for the Continue double tap */
      for (let li = 0; li < s.warm.left.length; li++) {
        const ri = s.warm.right.findIndex((r) => r.key === s.warm.left[li].key);
        assert.ok(ri >= 0, "a Chinese key for " + s.warm.left[li].text);
        await tapBoard(frame, "L" + li);
        await tapBoard(frame, "R" + ri);
      }
      await frame.waitForFunction(() => {
        const st = window.__et.state();
        return st.step === "part" || st.step === "play";
      }, null, { timeout: 5000 });
      return state(frame);
    }
  }
  assert.fail("the warm-up did not reach the scene");
}

/* a key of the warm-up's match board: a board taller than the screen scrolls, so a finger drags it until the key is
   wholly in view (down the board first, then back up) */
async function tapBoard(frame, id) {
  const has = () => frame.evaluate((want) => window.__et.targets().some((t) => t.id === want), id);
  for (let k = 0; k < 12 && !(await has()); k++) {
    if (k < 6) await dragUp(frame, 80, 150, 110);
    else await dragUp(frame, 80, 110, 150);
    await sleep(60);
  }
  await tapTarget(frame, id);
}

/* the warm cards, up to the match board (with the board's guard waited out) */
async function warmToMatch(frame) {
  for (let i = 0; i < 20; i++) {
    let s = await state(frame);
    if (s.step === "part") { await drivePart(frame, s); continue; }
    assert.equal(s.step, "warm", "still in the warm-up");
    if (s.warm.phase === "match") { await sleep(430); return state(frame); }
    await sleep(430);
    await tapTarget(frame, "next");
  }
  assert.fail("the warm-up did not reach the match board");
}

/* play one lesson from its first line to its photo card. opt.freePick(s) chooses a free key;
   opt.onState(s) sees every state before the tap (receipts, menu rows, ...) */
async function playToPhoto(frame, w, h, opt = {}) {
  let warmSeen = false;
  for (let i = 0; i < 200; i++) {
    const s = await state(frame);
    assert.equal(s.screen, "run", "the lesson runs");
    if (opt.lesson) assert.equal(s.lesson, opt.lesson, "the lesson is " + opt.lesson);
    const list = await targets(frame);
    insideTargets(list, w, h);
    tappableTargets(list, s.lesson + " " + s.step + " " + s.phase);
    if (s.step === "photo") return s;
    if (opt.onState) await opt.onState(s);
    if (s.step === "part") { await drivePart(frame, s); continue; }
    if (s.step === "warm") { warmSeen = true; await driveWarm(frame, s, opt); continue; }
    if (s.step === "play") {
      assert.ok(warmSeen, "the lesson passed through its warm-up before the scene");
      if (s.phase === "line" || s.phase === "oops") { await tapTarget(frame, s.receipt ? "receipt" : "next"); continue; }
      if (s.phase === "choice") {
        const at = opt.choicePick ? opt.choicePick(s) : s.answer;
        assert.ok(at >= 0 && at < s.labels.length, "a right key on the branch " + JSON.stringify(s.labels));
        await tapTarget(frame, "opt" + at);
        continue;
      }
      if (s.phase === "serve") {
        if (opt.onServe) { await opt.onServe(s, list); if (opt.stopAtServe) return await state(frame); continue; }
        await tapTarget(frame, "dish0");
        await sleep(120);
        await tapTarget(frame, "next");
        continue;
      }
      if (s.phase === "free") {
        if (opt.onFree) await opt.onFree(s, list);
        const at = opt.freePick ? opt.freePick(s) : 0;
        assert.ok(at >= 0, "a key for the free screen " + JSON.stringify(s.labels));
        await tapTarget(frame, "opt" + at);
        continue;
      }
    } else if (s.step === "drill") {
      await answerRight(frame, s);
      continue;
    }
    assert.fail("the lesson was at " + s.step + " / " + s.phase);
  }
  assert.fail("the lesson did not reach its photo card");
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p2 = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

async function savedDoc(p, test) {
  return p.waitForFunction((src) => {
    const doc = JSON.parse(localStorage.getItem("lopda-dev:english-travel") || "{}")["english-travel-state"];
    return doc && new Function("doc", "return " + src)(doc) ? doc : null;
  }, test, { timeout: 5000 }).then((h) => h.jsonValue());
}

/* a finger dragged up the phrasebook: down at y0, several moves, up at y1 */
async function dragUp(frame, x, y0, y1) {
  await frame.evaluate((a) => {
    const c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = (y) => ({ clientX: r.left + a.x, clientY: r.top + y, bubbles: true, pointerId: 3 });
    c.dispatchEvent(new PointerEvent("pointerdown", o(a.y0)));
    for (let k = 1; k <= 5; k++) c.dispatchEvent(new PointerEvent("pointermove", o(a.y0 + (a.y1 - a.y0) * k / 5)));
    c.dispatchEvent(new PointerEvent("pointerup", o(a.y1)));
  }, { x, y0, y1 });
}

test("english-travel: the title's two keys, and the phrasebook scrolls and goes back", { skip, timeout: 120000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  const title = await state(frame);
  assert.equal(title.screen, "title", "the app opens on its title");
  const ids = (await targets(frame)).map((x) => x.id);
  assert.deepEqual(ids, ["learn", "phrases"], "two keys side by side");
  for (const x of await targets(frame)) assert.ok(x.r.w >= 44 && x.r.h >= 40, `${x.id} is finger-sized (${x.r.w}x${x.r.h})`);
  const label = await frame.evaluate(() => document.querySelector("canvas.lotitle").getAttribute("aria-label"));
  assert.ok(label.includes("English for Travel") && label.includes("Learn") && label.includes("Phrasebook"), label);
  assert.ok(label.includes(statusOf([])), "the learn status is the first unfinished stop: " + label);

  /* all four lessons seen, so the phrasebook is long enough to scroll */
  const seeded = await seed(p, { v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: [], goal: { day: "", n: 0 }, log: [] }, picks: {},
    seen: ["u4-1", "u4-2", "u4-3", "u4-4"] });
  await openFromTitle(seeded, "phrases");
  let s = await state(seeded);
  assert.deepEqual([s.screen, s.phraseCount, s.phraseIds.length], ["phrases", 15, 15], "four lessons, fifteen phrases");
  assert.ok(s.phraseMax > 0, "the phrasebook is taller than the screen");
  assert.equal(s.phraseScroll, 0, "it starts at the top");
  const p0 = (await targets(seeded)).find((x) => x.id === "p0");
  assert.ok(p0, "the first phrase is a target");
  await dragUp(seeded, 80, 300, 150);
  s = await state(seeded);
  assert.ok(s.phraseScroll > 0, "the finger scrolled the phrases (" + s.phraseScroll + ")");
  assert.equal(s.phraseScroll, Math.round(s.phraseScroll), "the scroll is a whole number, so the lines do not shimmer");
  const p0b = (await targets(seeded)).find((x) => x.id === "p0");
  assert.ok(!p0b || p0b.r.y < p0.r.y, "the first phrase moved up the screen");
  await p.keyboard.press("z");
  await seeded.waitForFunction(() => window.__et.state().screen === "title", null, { timeout: 5000 });
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-1 at 331 x 359: No tip, the drill, the photo card, then the phrasebook lists it", { skip, timeout: 120000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  assert.equal((await state(frame)).screen, "path");
  await tapStop(frame, stopOf("u4-1"));
  let opening = await state(frame);
  assert.deepEqual([opening.step, opening.part, opening.partName, opening.partSub], ["part", "warm", "Warm-up", "Meet 6 words first"],
    "4-1 opens on its warm-up card");
  assert.deepEqual(opening.partRow, ["Warm-up", "Scene", "Practice"], "the row names the three parts");
  assert.deepEqual(opening.partOn, [true, false, false], "the current part is the ink one");
  assert.equal(opening.quitSub, "This lesson won't be saved", "a lesson's quit box is its own text");
  assert.equal(opening.kitQuitSub, "This lesson won't be saved", "and the kit's own dialog too");
  opening = await drivePart(frame, opening);
  assert.deepEqual([opening.step, opening.warm.phase, opening.warm.cards], ["warm", "card", 6], "4-1's six warm cards follow");
  let warmCards = 0, warmMatch = false, served = null;
  const partCards = [["warm", "Warm-up", "Meet 6 words first"]];
  let s = await playToPhoto(frame, 331, 359, {
    lesson: "u4-1",
    onState: (st) => {
      if (st.step === "part") partCards.push([st.part, st.partName, st.partSub]);
      if (st.phase === "serve") served = st.serve;
    },
    onWarm: (st, list) => {
      if (st.warm.phase === "card") {
        warmCards = Math.max(warmCards, st.warm.at + 1);
        if (st.warm.at === 0) assert.ok(!list.some((x) => x.id === "skip"), "a first run has no Skip key");
        if (st.warm.at === 1) assert.ok(!list.some((x) => x.id === "skip"), "Skip is gone after card 0");
      } else {
        warmMatch = true;
        assert.equal(st.warm.matched, 0, "the board starts unpaired");
        assert.equal(st.warm.left.length, 6);
        assert.equal(st.warm.right.length, 6);
      }
    },
    onFree: async (st, list) => {
      if (st.labels.indexOf("No tip") < 0 || st.focus === "opt0") return;
      /* the tip pad: keys tall enough for a label over an amount, "Custom tip" on one line */
      const opts = list.filter((x) => /^opt/.test(x.id));
      assert.equal(opts.length, st.labels.length, "one key per tip option");
      for (const o of opts) assert.ok(o.r.h >= 59.5, `${o.id} is ${Math.round(o.r.h)} css tall (two whole lines)`);
      const ci = st.labels.indexOf("Custom tip");
      assert.ok(ci >= 0, "the pad has its Custom tip key");
      assert.ok(st.keyW - 2 >= st.labelW[ci], `"Custom tip" is ${st.labelW[ci]} px in a ${st.keyW} px key`);
      assert.ok(opts[ci].r.w >= 2 * (st.labelW[ci] + 2), "and the key on screen is that wide");
      assert.equal(st.keys, false, "no cursor is shown at first");
      await press(frame, p, "x");
      await sleep(100);
      const after = await state(frame);
      assert.equal(after.phase, "free", "A only shows the cursor, it does not pick $1");
      assert.equal(after.keys, true);
      assert.equal(after.focus, "opt0");
    },
    freePick: (x) => x.labels.indexOf("No tip")
  });
  assert.equal(warmCards, 6, "all six cards were shown before the scene");
  assert.equal(warmMatch, true, "the match board came after the cards");
  assert.deepEqual(served, ["latte"], "the barista's coffee is on the counter for a tap");
  assert.deepEqual(partCards.map((c) => c[0]), ["warm", "scene", "practice"], "the cards come in order, once each");
  assert.deepEqual(partCards[1], ["scene", "Scene", "Ordering coffee"], "the scene card says the lesson's own title");
  assert.deepEqual(partCards[2], ["practice", "Practice", "Use what you just learned"]);
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "Ordering coffee");
  assert.equal(s.photo.act, "hand", "the photo card shows the room's hand-over, not the dish close-up");
  assert.equal(s.photo.line, "4 new phrases");
  assert.deepEqual(s.picks, { u4: { "latte-temp": "hot", "latte-where": "togo", tip: "No tip" } });
  assert.deepEqual(s.seen, ["u4-1"]);
  const saved = await savedDoc(p, "doc.seen && doc.seen.indexOf('u4-1') >= 0");
  assert.deepEqual(saved.picks, { u4: { "latte-temp": "hot", "latte-where": "togo", tip: "No tip" } });
  assert.equal(saved.srs.boxes["u4-1.1"][0], 1, "the lesson's phrases join the review in box 1");

  await tapTarget(frame, "next");
  await frame.waitForFunction(() => window.__et.state().screen === "path", null, { timeout: 5000 });
  await tapTarget(frame, "back");
  await frame.waitForFunction(() => window.__et.state().screen === "title", null, { timeout: 5000 });
  await openFromTitle(frame, "phrases");
  s = await state(frame);
  assert.deepEqual([s.screen, s.phraseCount], ["phrases", 4], "the lesson's four phrases collect");
  assert.deepEqual(s.phraseIds, ["u4-1.1", "u4-1.2", "u4-1.3", "u4-1.4"]);
  const ids2 = (await targets(frame)).map((x) => x.id);
  assert.ok(["p0", "p1", "p2", "p3"].every((id) => ids2.includes(id)), "one target per phrase");
  await tapTarget(frame, "p0");
  assert.equal((await state(frame)).screen, "phrases", "a tap on a phrase speaks it and stays");
  await tapTarget(frame, "back");
  await frame.waitForFunction(() => window.__et.state().screen === "title", null, { timeout: 5000 });
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: replaying a done lesson offers Skip on the first warm card", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1"], goal: { day: "", n: 0 }, log: [] }, picks: {}, seen: ["u4-1"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  let s = await state(frame);
  assert.equal(s.step, "part", "the warm-up card comes before the cards");
  s = await drivePart(frame, s);
  assert.deepEqual([s.step, s.warm.phase, s.warm.at, s.warm.skip], ["warm", "card", 0, true], "a done lesson may skip its warm-up");
  const skipTarget = (await targets(frame)).find((x) => x.id === "skip");
  assert.ok(skipTarget, "the first card carries Skip");
  assert.ok(skipTarget.r.h >= 43.5, "Skip is a 44 px target");
  /* B on a warm card opens the lesson's own quit dialog, and Stay returns to the card */
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 5000 });
  assert.ok((await targets(frame)).some((x) => x.id === "dlg0"));
  await tapTarget(frame, "dlg0");
  let back = await state(frame);
  assert.deepEqual([back.step, back.dialog, back.warm.at], ["warm", false, 0], "Stay keeps the warm card");
  await sleep(430);
  await tapTarget(frame, "skip");
  s = await state(frame);
  assert.deepEqual([s.step, s.part], ["part", "scene"], "Skip goes past the warm-up to the scene's card");
  s = await drivePart(frame, s);
  assert.deepEqual([s.step, s.lesson, s.phase], ["play", "u4-1", "line"], "and the scene starts after it");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: a wrong warm-up pair flashes, then clears, at 331 x 359", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  let s = await warmToMatch(frame);
  assert.equal(s.warm.matched, 0);
  const wrongAt = s.warm.right.findIndex((r) => r.key !== s.warm.left[0].key);
  await tapTarget(frame, "L0");
  await tapTarget(frame, "R" + wrongAt);
  s = await state(frame);
  assert.equal(s.step, "warm");
  assert.equal(s.warm.phase, "match");
  assert.equal(s.warm.matched, 0, "a wrong pair never matches");
  assert.deepEqual(s.warm.wrong.slice().sort(), ["L0", "R" + wrongAt].sort(), "both wrong keys are marked");
  await sleep(750);
  s = await state(frame);
  assert.deepEqual(s.warm.wrong, [], "the flash clears");
  assert.equal(s.warm.matched, 0);
  assert.equal(s.step, "warm");
  /* a second wrong pair, then quit during its flash: Stay shows a clean board at once */
  const wrongAt2 = s.warm.right.findIndex((r) => r.key !== s.warm.left[1].key);
  await tapTarget(frame, "L1");
  await tapTarget(frame, "R" + wrongAt2);
  assert.equal((await state(frame)).warm.wrong.length, 2);
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 5000 });
  await tapTarget(frame, "dlg0");
  s = await state(frame);
  assert.deepEqual(s.warm.wrong, [], "Stay clears a pending wrong flash");
  assert.equal(s.warm.matched, 0);
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: quit during the go-on, Stay, reaches the scene", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  const s = await warmToMatch(frame);
  for (let li = 0; li < s.warm.left.length; li++) {
    const ri = s.warm.right.findIndex((r) => r.key === s.warm.left[li].key);
    await tapTarget(frame, "L" + li);
    await tapTarget(frame, "R" + ri);
  }
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 1000 });
  const paused = await state(frame);
  assert.equal(paused.step, "warm", "the go-on was still pending");
  await tapTarget(frame, "dlg0");
  let after = await state(frame);
  assert.deepEqual([after.step, after.part], ["part", "scene"], "the go-on shows the scene's card, not the scene");
  after = await drivePart(frame, after);
  assert.equal(after.step, "play");
  assert.equal(after.lesson, "u4-1");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: A alone finishes the warm-up match board", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  await warmToMatch(frame);
  for (let i = 0; i < 200; i++) {
    const s = await state(frame);
    if (s.step === "play") break;
    /* a part card ignores A inside its 400 ms guard; the keys alone still carry the lesson on */
    await sleep(s.step === "part" ? 430 : 30);
    await p.keyboard.press("x");
  }
  await frame.waitForFunction(() => window.__et.state().step === "play", null, { timeout: 5000 });
  assert.equal((await state(frame)).lesson, "u4-1");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: leaving during the warm-up leaves the lesson undone", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  const s0 = await state(frame);
  assert.deepEqual([s0.step, s0.part], ["part", "warm"], "the warm-up card is up");
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 5000 });
  await tapTarget(frame, "dlg1");
  await frame.waitForFunction(() => window.__et.state().screen === "path", null, { timeout: 5000 });
  const s = await state(frame);
  assert.ok(s.prog.indexOf("u4-1") < 0, "the lesson is not finished");
  assert.ok(s.seen.indexOf("u4-1") < 0, "the lesson is not seen");
  assert.equal(s.goal, 0);
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-1 at 390 x 844: Custom tip -> $10, through the drill to the photo card", { skip, timeout: 150000 }, async (t) => {
  const { frame, errors } = await open(t, 390, 844);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-1"));
  const s = await playToPhoto(frame, 390, 844, {
    lesson: "u4-1",
    freePick: (x) => {
      if (x.labels.indexOf("Custom tip") >= 0) return x.labels.indexOf("Custom tip");
      if (x.labels.indexOf("$10") >= 0) return x.labels.indexOf("$10");
      return -1;
    }
  });
  assert.equal(s.phase, "photo");
  assert.deepEqual(s.picks, { u4: { "latte-temp": "hot", "latte-where": "togo", tip: "$10" } }, "the custom tip and the two branches are remembered");
  assert.equal(s.photo.act, "hand", "the photo card is the room, not the dish close-up");
  assert.equal(s.photo.line, "4 new phrases");
  const ids = (await targets(frame)).map((x) => x.id);
  assert.ok(ids.includes("next"), "the photo card has its way back");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-1 Iced + For here reaches an iced latte in the close-up, at 331 x 359 and 390 x 844", { skip, timeout: 400000 }, async (t) => {
  for (const [w, h, lcdW, lcdH] of [[331, 359, 165, 179], [390, 844, 195, 422]]) {
    const { frame, errors } = await open(t, w, h);
    await openFromTitle(frame, "learn");
    await tapStop(frame, stopOf("u4-1"));
    let served = null, label = null, boxes = null;
    const s = await playToPhoto(frame, w, h, {
      lesson: "u4-1",
      stopAtServe: true,
      choicePick: (st) => {
        for (const want of ["Iced, please.", "For here, please."]) {
          const i = st.labels.indexOf(want);
          if (i >= 0) return i;
        }
        return st.answer;
      },
      onServe: async (st, list) => {
        served = st.serve;
        boxes = st.serveBoxes;
        assert.deepEqual(st.serve, ["iced latte"], "an iced latte is on the counter at " + w + " x " + h);
        const dishes = list.filter((x) => /^dish/.test(x.id));
        assert.equal(dishes.length, 1, "one dish target");
        assert.ok(dishes[0].r.w >= 43.5 && dishes[0].r.h >= 43.5, "the cup is a 44 css px target");
        await tapTarget(frame, "dish0");
        await sleep(120);
        const now = await state(frame);
        assert.equal(now.dish, "iced latte");
        label = now.label;
        assert.equal(label, "iced latte / 冰拿铁", "its label at " + w + " x " + h);
        labelClear(now, lcdW, lcdH);
      }
    });
    assert.equal(s.phase, "serve", "the walk stops on the close-up");
    assert.deepEqual(served, ["iced latte"]);
    assert.equal(label, "iced latte / 冰拿铁");
    assert.ok(boxes && boxes.length === 1 && boxes[0].w >= 40, "the cup's close-up box is wide");
    assert.equal(s.picks.u4["latte-temp"], "iced", "Iced is remembered");
    assert.equal(s.picks.u4["latte-where"], "here", "For here is remembered");
    assert.deepEqual(errors, [], "no page errors");
  }
});

test("english-travel: 4-4 To go shows the bag with three targets and labels, at 331 x 359 and 390 x 844", { skip, timeout: 400000 }, async (t) => {
  for (const [w, h, lcdW, lcdH] of [[331, 359, 165, 179], [390, 844, 195, 422]]) {
    const { p, errors } = await open(t, w, h);
    const frame = await seed(p, {
      v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
      prog: { les: ["u4-1", "u4-2", "u4-3"], goal: { day: "", n: 0 }, log: [] }, picks: {},
      seen: ["u4-1", "u4-2", "u4-3"]
    }, w, h);
    await openFromTitle(frame, "learn");
    await tapStop(frame, stopOf("u4-4"));
    const labels = [], widths = [];
    const s = await playToPhoto(frame, w, h, {
      lesson: "u4-4",
      stopAtServe: true,
      choicePick: (st) => {
        const i = st.labels.indexOf("To go, please.");
        return i >= 0 ? i : st.answer;
      },
      onServe: async (st, list) => {
        assert.deepEqual(st.serve, ["cheeseburger", "fries", "iced tea"], "the bag holds the same three dishes");
        widths.push(...(st.serveBoxes || []).map((b) => b.w));
        const dishes = list.filter((x) => /^dish/.test(x.id));
        assert.equal(dishes.length, 3, "three tap targets in the bag at " + w + " x " + h);
        for (const d of dishes) assert.ok(d.r.w >= 43.5 && d.r.h >= 43.5, `${d.id} is a 44 css px target`);
        const want = ["cheeseburger / 芝士汉堡", "fries / 薯条", "iced tea / 冰红茶"];
        for (let i = 0; i < 3; i++) {
          await tapTarget(frame, "dish" + i);
          await sleep(120);
          const now = await state(frame);
          assert.equal(now.dish, st.serve[i]);
          assert.equal(now.label, want[i], "the bag's dish is labelled");
          labelClear(now, lcdW, lcdH);
          labels.push(now.label);
        }
      }
    });
    assert.equal(s.phase, "serve");
    assert.deepEqual(labels, ["cheeseburger / 芝士汉堡", "fries / 薯条", "iced tea / 冰红茶"]);
    assert.deepEqual(widths, [26, 24, 34], "the bag's three boxes, not the tray's");
    assert.equal(s.picks.u4["meal-where"], "togo", "To go is remembered");
    assert.deepEqual(errors, [], "no page errors");
  }
});

test("english-travel: 4-2's menu card gives every dish a 44 px row, at 331 x 359", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1"], goal: { day: "", n: 0 }, log: [] }, picks: {}, seen: ["u4-1"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-2"));
  let menus = 0, rows = 0, served = null, servedLabel = "", servedDish = "";
  const s = await playToPhoto(frame, 331, 359, {
    lesson: "u4-2",
    onServe: async (st) => {
      served = st.serve;
      assert.equal(st.phase, "serve", "the meal arrives on its own screen");
      assert.deepEqual(st.serve, ["iced tea", "soup of the day", "steak"], "the table is what the learner ordered");
      await frame.waitForFunction(() => window.__et.targets().filter((t) => /^dish/.test(t.id)).length === 3, null, { timeout: 5000 });
      const list2 = await targets(frame);
      insideTargets(list2, 331, 359);
      tappableTargets(list2, "serve");
      for (const d of list2.filter((x) => /^dish/.test(x.id))) assert.ok(d.r.h >= 43.5, `${d.id} is a finger target`);
      /* a tapped dish keeps the cursor: A names it again, the d-pad moves on from it */
      await tapTarget(frame, "dish1");
      await frame.waitForFunction(() => window.__et.state().dish === "soup of the day", null, { timeout: 5000 });
      let now = await state(frame);
      assert.deepEqual([now.keys, now.focus, now.label], [true, "dish1", "soup of the day / 例汤"], "the cursor sits on the dish just named");
      labelClear(now, 165, 179);
      for (const b of now.serveBoxes) assert.ok(b.w >= 40, "a dish's box is " + b.w + " LCD px wide, a close-up");
      await press(frame, p, "x");
      await sleep(120);
      now = await state(frame);
      assert.deepEqual([now.dish, now.focus], ["soup of the day", "dish1"], "A names the same dish again");
      await press(frame, p, "ArrowRight");
      await frame.waitForFunction(() => window.__et.state().focus === "dish2", null, { timeout: 5000 });
      await press(frame, p, "x");
      await frame.waitForFunction(() => window.__et.state().dish === "steak", null, { timeout: 5000 });
      now = await state(frame);
      servedDish = now.dish;
      servedLabel = now.label;
      const label = list2.find((x) => x.id === "dish2");
      assert.ok(label, "the dish is still a target while its label shows");
      await tapTarget(frame, "next");
    },
    onFree: async (st, list) => {
      menus++;
      const opts = list.filter((x) => /^opt/.test(x.id));
      assert.equal(opts.length, st.labels.length, "one target per menu row");
      for (const o of opts) assert.ok(o.r.h >= 43.5, `${o.id} is ${Math.round(o.r.h)} px tall on the menu`);
      rows += opts.length;
    },
    freePick: (st) => {
      for (const want of ["Iced tea", "Soup of the day", "Steak", "Medium rare", "Apple pie"]) {
        if (st.labels.indexOf(want) >= 0) return st.labels.indexOf(want);
      }
      return 0;
    }
  });
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "Ordering a meal");
  assert.equal(s.photo.act, "dessert", "the photo card is the last room act, not the meal close-up");
  assert.deepEqual(s.picks, { u4: { drink: "iced tea", starter: "soup of the day", main: "steak", steak: "Medium rare", dessert: "apple pie" } });
  assert.deepEqual(served, ["iced tea", "soup of the day", "steak"], "the serve moment set the picks down");
  assert.equal(servedDish, "steak", "a dish was tapped");
  assert.equal(servedLabel, "steak / 牛排", "the label names it in both languages");
  assert.ok(menus >= 5, "five menu cards were tapped: " + menus);
  assert.ok(rows >= menus * 3, "every row on every menu is a target: " + rows);
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-2's meal arrives at 390 x 844: a tap names the dish, Go on plays the next line", { skip, timeout: 150000 }, async (t) => {
  const { p, errors } = await open(t, 390, 844);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1"], goal: { day: "", n: 0 }, log: [] }, picks: {}, seen: ["u4-1"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-2"));
  let served = null, label = "", dish = "";
  const s = await playToPhoto(frame, 390, 844, {
    lesson: "u4-2",
    onServe: async (st) => {
      served = st.serve;
      await frame.waitForFunction(() => window.__et.targets().filter((t) => /^dish/.test(t.id)).length === 3, null, { timeout: 5000 });
      const list = await targets(frame);
      insideTargets(list, 390, 844);
      tappableTargets(list, "serve");
      /* the close-up: each dish is drawn big and is a 44 px target of its own */
      const glass = list.find((x) => x.id === "dish0");
      assert.ok(glass && glass.r.w >= 43.5 && glass.r.h >= 43.5, "the drink is a 44 px target");
      await tapTarget(frame, "dish1");
      await sleep(120);
      const now = await state(frame);
      dish = now.dish;
      label = now.label;
      labelClear(now, 195, 422);
      /* Go on is the key, not a tap on the picture: START does the same */
      await press(frame, p, "Enter");
      await frame.waitForFunction(() => window.__et.state().phase === "line", null, { timeout: 5000 });
    },
    freePick: () => 0
  });
  assert.equal(s.phase, "photo");
  assert.deepEqual(served, ["lemonade", "soup of the day", "chicken salad"], "the first key of each menu, as the walk picks them");
  assert.equal(dish, "soup of the day");
  assert.equal(label, "soup of the day / 例汤");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-3's receipt, the 18% tip with its amount, then the total, at 331 x 359", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const picks = { u4: { drink: "iced tea", starter: "soup of the day", main: "steak", steak: "Medium rare", dessert: "apple pie" } };
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1", "u4-2"], goal: { day: "", n: 0 }, log: [] }, picks, seen: ["u4-1", "u4-2"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-3"));
  let receipt = null, tipSubs = null, totals = [], tipKeys = null;
  const s = await playToPhoto(frame, 331, 359, {
    lesson: "u4-3",
    onState: (st) => {
      if (st.receipt) receipt = st.receipt;
      if (st.totalLine) totals.push(st.totalLine);
    },
    onFree: (st, list) => {
      if (st.free === "tip" && st.labels.indexOf("18%") >= 0) {
        tipSubs = st.subLabels.slice(0, 3);
        /* every percentage key is tall enough for "15%" over "$4.65", and the amount fits its key */
        if (!tipKeys) tipKeys = list.filter((x) => /^opt/.test(x.id)).map((x) => x.r.h);
        for (let i = 0; i < st.labels.length; i++) {
          if (!st.subLabels[i]) continue;
          assert.ok(st.labelW[i] <= st.keyW - 2, `"${st.labels[i]}" fits its key`);
          assert.ok(st.subLabels[i].length > 0);
        }
      }
    },
    freePick: (st) => st.labels.indexOf("18%")
  });
  assert.ok(receipt, "the check line shows the receipt");
  assert.deepEqual(receipt.items.map((i) => [i.name, i.price]), [
    ["Iced tea", "$3.00"], ["Soup of the day", "$7.00"], ["Steak", "$28.00"], ["Apple pie", "$8.00"]
  ]);
  assert.equal(receipt.subtotal, "$46.00");
  assert.equal(receipt.tax, "$4.08", "8.875% of the pre-tax subtotal");
  assert.ok(receipt.note.includes("8.875%"), receipt.note);
  assert.deepEqual(tipSubs, ["$6.90", "$8.28", "$9.20"], "15, 18 and 20 percent in dollars");
  assert.ok(tipKeys && tipKeys.length >= 5 && tipKeys.every((h) => h >= 59.5), "the tip keys are 30 LCD px tall: " + JSON.stringify(tipKeys));
  assert.ok(totals.includes("Total $58.36"), "the next card carries the total: " + JSON.stringify(totals));
  assert.equal(s.photo.total, "Total $58.36", "and the photo card keeps it");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: 4-4 to its photo card at 331 x 359", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1", "u4-2", "u4-3"], goal: { day: "", n: 0 }, log: [] }, picks: {},
    seen: ["u4-1", "u4-2", "u4-3"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-4"));
  let served = null;
  const s = await playToPhoto(frame, 331, 359, {
    lesson: "u4-4",
    onServe: async (st) => {
      served = st.serve;
      assert.deepEqual(st.serve, ["cheeseburger", "fries", "iced tea"], "the tray is the meal's three dishes");
      await frame.waitForFunction(() => window.__et.targets().filter((t) => /^dish/.test(t.id)).length === 3, null, { timeout: 5000 });
      await tapTarget(frame, "dish1");
      await sleep(120);
      const now = await state(frame);
      assert.equal(now.label, "fries / 薯条", "the fries name themselves");
      await tapTarget(frame, "next");
    }
  });
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "Fast food");
  assert.equal(s.photo.act, "tray", "the photo card is the room, not the dish close-up");
  assert.equal(s.photo.line, "4 new phrases");
  assert.deepEqual(served, ["cheeseburger", "fries", "iced tea"], "4-4's serve showed its tray");
  assert.ok((await targets(frame)).some((x) => x.id === "next"));
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: the unit quiz asks all four lessons' phrases, repeats a miss, and inks the unit sign", { skip, timeout: 150000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1", "u4-2", "u4-3", "u4-4"], goal: { day: "", n: 0 }, log: [] },
    picks: { u4: { drink: "iced tea", starter: "soup of the day", main: "burger", dessert: "apple pie" } },
    seen: ["u4-1", "u4-2", "u4-3", "u4-4"]
  });
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u4-test"));
  let s = await state(frame);
  assert.deepEqual([s.kind, s.step, s.part, s.partName, s.partSub],
    ["test", "part", "quiz", "Unit quiz", "Phrases from all 4 lessons"], "the unit quiz opens on its own card");
  assert.deepEqual(s.partRow, [], "the quiz is not one of a lesson's steps");
  s = await drivePart(frame, s);
  assert.deepEqual([s.step, s.total], ["drill", 10], "ten questions follow the card");
  const kinds = new Set(), lessons = new Set();
  let wrongDone = false, firstTotal = 0, retried = false, rights = 0, fills = 0;
  for (let i = 0; i < 80; i++) {
    s = await state(frame);
    const list = await targets(frame);
    insideTargets(list, 331, 359);
    tappableTargets(list, "unit quiz " + s.phase);
    if (s.step === "done") break;
    assert.equal(s.step, "drill", "the quiz is questions only: no scene, no receipt, no free screen");
    if (!firstTotal) firstTotal = s.total;
    if (s.total > firstTotal) retried = true;
    if (s.phase === "fb") {
      if (s.fb.ok) { rights++; assert.equal(s.fb.line, "", "a right answer's bar repeats nothing"); }
      else assert.ok(s.fb.line, "a miss's bar shows the right answer");
      await tapTarget(frame, "next");
      continue;
    }
    kinds.add(s.ex.type);
    lessons.add(s.ex.target.phrase.split(".")[0]);
    if (s.ex.view === "fill") {
      fills++;
      const gap = list.find((x) => x.id === "gap0");
      assert.ok(s.gapW > 0 && s.gapW <= 56, "the blank is as wide as its answer: " + s.gapW);
      assert.ok(gap && Math.abs(gap.r.w - s.gapW * 2) <= 3, "and the blank on screen is that width");
    }
    if (!wrongDone && s.ex.view === "pick") {
      wrongDone = true;
      const at = s.index, wrong = (s.ex.answer + 1) % s.ex.options.length;
      await tapTarget(frame, "opt" + wrong);
      const after = await state(frame);
      assert.equal(after.phase, "fb");
      assert.equal(after.fb.ok, false);
      assert.ok(after.fb.line, "the right answer is shown after a miss");
      assert.equal(after.index, at + 1, "the miss moves on; it comes back at the end");
      await tapTarget(frame, "next");
      continue;
    }
    await answerRight(frame, s);
  }
  assert.deepEqual([...kinds].sort(), ["english", "fill", "meaning", "order"], "the four kinds of question");
  assert.deepEqual([...lessons].sort(), ["u4-1", "u4-2", "u4-3", "u4-4"], "all four lessons");
  assert.equal(retried, true, "the missed question was asked once more at the end");
  assert.ok(rights >= 10, "every right answer's bar said only \"Right!\": " + rights);
  assert.ok(fills >= 1, "a fill question came up: " + fills);
  assert.equal(s.step, "done", "the quiz ends on its badge card");
  assert.equal(s.end.title, "Unit 4 passed");
  assert.equal(s.end.sub, "All 4 lessons' phrases");
  assert.equal(s.end.stats[0][1], "10/11", "one deliberate miss, then every question right (the miss came back)");
  assert.equal(s.end.stats[1][1], "1", "the streak");
  assert.equal(s.end.goal, "1-day streak");
  await tapTarget(frame, "next");
  await frame.waitForFunction(() => window.__et.state().screen === "path", null, { timeout: 5000 });
  s = await state(frame);
  assert.ok(s.prog.indexOf("u4-test") >= 0, "the quiz is saved in prog");
  assert.ok(s.passed.includes(4), "unit 4's sign is ink (its quiz is passed)");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: the daily goal shows 1/1 once it is met, not 5/1", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const frame = await seed(p, {
    v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1", "u4-2", "u4-3", "u4-4"], goal: { day: daysAgo(0), n: 5 }, log: [] },
    picks: {}, seen: ["u4-1"]
  });
  const label = await frame.evaluate(() => document.querySelector("canvas.lotitle").getAttribute("aria-label"));
  assert.ok(label.includes("Goal 1/1"), "the title's goal is capped: " + label);
  assert.ok(!label.includes("5/1"), "never 5/1");
  await openFromTitle(frame, "learn");
  const s = await state(frame);
  assert.equal(s.foot, "Goal 1/1", "the path's foot is capped");
  assert.equal(s.goalShown, 1);
  assert.equal(s.goal, 5, "the saved count is still 5; only the reading is capped");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: the review opens on its card, asks the due phrases by meaning, english, fill and order, then saves their boxes", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const today = daysAgo(0), yesterday = daysAgo(1), inTwo = daysAgo(-2);
  const frame = await seed(p, {
    v: 1,
    srs: { boxes: { "u4-1.1": [1, today], "u4-1.2": [1, today], "u4-1.3": [1, today], "u4-9.1": [1, today] }, days: { last: yesterday, streak: 3 } },
    prog: { les: ["u4-1"], goal: { day: today, n: 0 }, log: [yesterday] },
    picks: {}, seen: ["u4-1"]
  });
  await openFromTitle(frame, "learn");
  await tapTarget(frame, "review");
  let s = await state(frame);
  assert.deepEqual([s.kind, s.total, s.step, s.part], ["review", 3, "part", "review"], "one question per due phrase, after its card");
  assert.deepEqual([s.partName, s.partSub], ["Review", "3 to review today"], "the card says how much is due");
  assert.deepEqual(s.partRow, [], "the review is not one of the lesson's three steps");
  assert.equal(s.quitSub, "What you answered is kept", "a review's quit box is not the lesson's");
  assert.equal(s.kitQuitSub, "What you answered is kept", "and the kit's own dialog says the same");
  /* the quit box from the card: the same line, and Stay comes back to the card */
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 5000 });
  assert.equal((await state(frame)).quitSub, "What you answered is kept", "the card's quit box keeps the review text");
  assert.equal((await state(frame)).kitQuitSub, "What you answered is kept", "and so does the kit's");
  assert.equal((await state(frame)).dialogSub, "What you answered is kept", "the box the card draws says it too");
  await tapTarget(frame, "dlg0");
  await frame.waitForFunction(() => !window.__et.state().dialog, null, { timeout: 5000 });
  /* the 400 ms guard: the card's Continue and, at once, the last option's place. The question must stay unanswered
     (before the guard the tap answered it and wrote a wrong box into the save). */
  await frame.waitForFunction(() => window.__et.state().mayTap !== false, null, { timeout: 5000 });
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:english-travel") || "{}")["english-travel-state"]);
  const both = await frame.evaluate(() => {
    function tap(rect) {
      const x = rect.x + rect.w / 2, y = rect.y + rect.h / 2;
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      const o = { clientX: x, clientY: y, bubbles: true, pointerId: 1 };
      el.dispatchEvent(new PointerEvent("pointerdown", o));
      el.dispatchEvent(new PointerEvent("pointerup", o));
      return true;
    }
    const next = window.__et.targets().find((t) => t.id === "next");
    if (!next || !tap(next.r)) return "no continue";
    const opts = window.__et.targets().filter((t) => /^opt/.test(t.id));
    if (!opts.length) return "no options";
    return tap(opts[opts.length - 1].r) ? "both" : "no option";
  });
  assert.equal(both, "both", "the card's Continue and the option under the same thumb were both sent");
  s = await state(frame);
  assert.deepEqual([s.step, s.phase, s.index], ["drill", "ask", 0], "the hurried second tap did not answer the first question");
  const raw = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:english-travel") || "{}")["english-travel-state"]);
  assert.deepEqual(raw.srs.boxes, before.srs.boxes, "and nothing was written to the review boxes");
  /* the review's quit box inside the drill too */
  await p.keyboard.press("z");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 5000 });
  assert.equal((await state(frame)).quitSub, "What you answered is kept", "still a review in the drill");
  assert.equal((await state(frame)).kitQuitSub, "What you answered is kept", "the drill's own dialog too");
  await tapTarget(frame, "dlg0");
  await frame.waitForFunction(() => !window.__et.state().dialog, null, { timeout: 5000 });
  s = await state(frame);
  assert.deepEqual([s.step, s.total], ["drill", 3], "the questions follow the card");
  const types = new Set();
  for (let i = 0; i < 40; i++) {
    s = await state(frame);
    insideTargets(await targets(frame), 331, 359);
    if (s.step === "done") break;
    assert.equal(s.step, "drill");
    if (s.phase === "fb") { await tapTarget(frame, "next"); continue; }
    types.add(s.ex.type);
    await answerRight(frame, s);
  }
  assert.deepEqual([...types].sort(), ["english", "fill", "meaning"], "the three kinds of question due today");
  assert.equal(s.step, "done", "the review ends on its done card");
  assert.deepEqual(s.end.stats.map((st) => st[1]), ["3/3", "3", "0"], "all right, every box up, nothing due tomorrow");
  assert.equal(s.end.goal, "4-day streak");

  await tapTarget(frame, "next");
  await frame.waitForFunction(() => window.__et.state().screen === "path", null, { timeout: 5000 });
  s = await state(frame);
  assert.equal(s.due, 0, "today's review is empty");
  assert.equal(s.streak, 4, "the review kept the streak");
  const saved = await savedDoc(p, "doc.srs.boxes['u4-1.1'][0] === 2");
  assert.deepEqual(saved.srs.boxes["u4-1.1"], [2, inTwo], "a right answer moves the box on two days");
  assert.deepEqual(saved.srs.boxes["u4-1.3"], [2, inTwo]);
  assert.deepEqual(saved.srs.days, { last: today, streak: 4 });
  assert.deepEqual(saved.prog.log, [yesterday, today], "the day is logged");
  assert.deepEqual(saved.prog.goal, { day: today, n: 0 }, "a review does not count toward the lesson goal");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: a v:2 save is read but never written over", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const today = daysAgo(0);
  const newer = {
    v: 2,
    srs: { boxes: { "u4-1.1": [1, today] }, days: { last: "", streak: 0 } },
    prog: { les: ["u4-1"], goal: { day: "", n: 0 }, log: [] },
    picks: {}, seen: ["u4-1"], future: "keep me"
  };
  const frame = await seed(p, newer);
  await openFromTitle(frame, "learn");
  await tapTarget(frame, "review");
  let s = await state(frame);
  assert.equal(s.step, "part", "the review's card comes first");
  s = await drivePart(frame, s);
  assert.deepEqual([s.kind, s.total], ["review", 1], "the newer save is still read");
  await answerRight(frame, s);
  await sleep(150);
  const raw = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:english-travel") || "{}")["english-travel-state"]);
  assert.deepEqual(raw, newer, "a v:2 save is never overwritten, even after an answer");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: an unreadable save is never written, and the title says so", { skip, timeout: 90000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.addInitScript(() => {
    window.__etPendingLoad = null;
    window.addEventListener("message", (e) => {
      const d = e.data;
      if (!d || !d.pad || d.op !== "load") return;
      window.__etPendingLoad = { source: e.source, id: d.i };
      e.stopImmediatePropagation();
    }, true);
  });
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=en`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD && !!window.__et, null, { timeout: 300 }); frame = f; } catch {} }
    if (!frame) await sleep(50);
  }
  assert.ok(frame, "the app frame loads");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await frame.waitForFunction(() => document.documentElement.clientWidth === 331 && document.documentElement.clientHeight === 359, null, { timeout: 5000 });
  await p.waitForFunction(() => !!window.__etPendingLoad, null, { timeout: 5000 });
  await p.evaluate(() => {
    const pending = window.__etPendingLoad;
    pending.source.postMessage({ pad: 1, op: "loaded", i: pending.id, error: "corrupt" }, "*");
    window.__etPendingLoad = null;
  });
  await frame.waitForFunction(() => window.__et.state().ready, null, { timeout: 5000 });
  const label = await frame.evaluate(() => document.querySelector("canvas.lotitle").getAttribute("aria-label"));
  assert.ok(label.includes("Save can't be read"), label);
  assert.equal(await p.evaluate(() => localStorage.getItem("lopda-dev:english-travel")), null, "nothing was written");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: leaving a lesson brings the path back to its stone, and a flicked path keeps moving", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  /* unit 4's first lesson: open from the start, and far below the first unfinished stone (unit 1's) */
  const stop = stopOf("u4-1");
  await tapStop(frame, stop);
  let s = await state(frame);
  assert.equal(s.screen, "run", "the lesson started");
  /* the runtime's ◂ is the lesson's way out (lo-learn 0.4.0, SPEC.md 6.10): no cross of its own, HOME held meanwhile */
  assert.ok(!(await targets(frame)).some((x) => x.id === "quit"), "no quit cross under the runtime's ◂");
  await p.waitForFunction(() => !document.getElementById("back").disabled);
  assert.match(await p.textContent("#guard"), /guard: 这一课的进度不会保存|guard: This lesson won't be saved/);
  await frame.waitForFunction(() => window.__et.state().mayTap !== false, null, { timeout: 5000 });
  await p.click("#back");
  await frame.waitForFunction(() => window.__et.state().dialog, null, { timeout: 2000 });
  await tapTarget(frame, "dlg1");
  await frame.waitForFunction(() => window.__et.state().screen === "path", null, { timeout: 5000 });
  const ids = (await targets(frame)).map((x) => x.id);
  assert.ok(ids.includes("n" + stop.n), "the stone of the lesson just left is on screen: " + ids.join(","));
  assert.equal(await p.textContent("#guard"), "guard: off", "the path loses nothing: HOME leaves at once");

  /* a quick flick up: the path goes on scrolling after the finger lifts, then stops */
  await frame.evaluate(() => { window.__flick0 = window.__et.state().pathScroll; });
  s = await state(frame);
  const dir = s.pathScroll > s.pathMax / 2 ? -1 : 1;      /* flick towards the side with more road */
  const released = await frame.evaluate(async (dir) => {
    const c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = (y) => ({ clientX: r.left + r.width / 2, clientY: r.top + y, bubbles: true, pointerId: 5 });
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const y0 = r.height / 2 + dir * 60;
    c.dispatchEvent(new PointerEvent("pointerdown", o(y0)));
    for (let k = 1; k <= 6; k++) { await wait(16); c.dispatchEvent(new PointerEvent("pointermove", o(y0 - dir * 20 * k))); }
    c.dispatchEvent(new PointerEvent("pointerup", o(y0 - dir * 120)));
    return window.__et.state().pathScroll;
  }, dir);
  await frame.waitForFunction(() => !window.__et.state().flinging, null, { timeout: 5000 });
  const rest = (await state(frame)).pathScroll;
  assert.ok(dir > 0 ? rest > released : rest < released, "the path kept moving after the release: " + released + " -> " + rest);
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: after a tap on the match board the board still scrolls, and no cursor points at the answer", { skip, timeout: 90000 }, async (t) => {
  const { frame, errors } = await open(t, 331, 359);
  await openFromTitle(frame, "learn");
  await tapStop(frame, stopOf("u1-1"));
  let s = await warmToMatch(frame);
  assert.ok(s.warm.scrollMax > 0, "u1-1's board is taller than the smallest screen");
  /* the owner's case: tap "check a bag", then drag the board */
  const li = s.warm.left.findIndex((x) => /check a bag/i.test(x.text || x.label || x.en || ""));
  assert.ok(li >= 0, "the board has check a bag: " + JSON.stringify(s.warm.left));
  await tapTarget(frame, "L" + li);
  s = await state(frame);
  assert.equal(s.keys, false, "a tap shows no cursor");
  for (const dir of [1, -1]) {
    const before = (await state(frame)).warm.scroll;
    const box = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
    const mid = Math.round(box.height / 2);
    await dragUp(frame, Math.round(box.width / 2), mid + dir * 60, mid - dir * 60);
    await sleep(100);
    const after = (await state(frame)).warm.scroll;
    assert.ok(dir > 0 ? after > before : after < before, "the board moved with the finger (" + before + " -> " + after + ")");
  }
  assert.deepEqual(errors, [], "no page errors");
});
