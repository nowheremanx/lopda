// Chinese for Travel (registry/apps/chinese-travel) in the dev harness at the smallest handheld screen,
// 331 x 359: the title opens the path and the phrasebook, the path lists the pinyin start (unit 0) and eating
// (unit 4), the phrasebook draws the pinyin row under each phrase, 4-4 plays through its warm-up, scene, practice
// and photo card, and 4-3's bill is 4-2's order in kuai with no tax and no tip. State is read through window.__ct.
// Needs Playwright, which the repo does not depend on, so this test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-chinese-travel.test.mjs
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

const APP = "registry/apps/chinese-travel";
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
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await frame.waitForFunction(() => window.__ct && window.__ct.state && window.__ct.state().ready, null, { timeout: 5000 });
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

async function seed(p, doc, w = 331, h = 359) {
  await p.evaluate((s) => {
    localStorage.setItem("lopda-dev:chinese-travel", JSON.stringify({ "chinese-travel-state": s }));
  }, doc);
  await p.reload({ waitUntil: "load" });
  return appFrame(p, w, h);
}

const state = (frame) => frame.evaluate(() => window.__ct.state());
const targets = (frame) => frame.evaluate(() => window.__ct.targets());

/* the real course, so a stop's path number is the trip's */
const COURSE_CTX = (() => {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const f of ["sdk/lo-learn.js", "sdk/lo-course.js", APP + "/src/course-data.js", APP + "/src/trip.js"]) {
    vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  return ctx;
})();
const UNITS = COURSE_CTX.LoCourse.map.units(COURSE_CTX.COURSE);
const TRIP_NUMS = [0, 1, 2, 3, 4, 5, 6];      /* app.js's TRIP, the trip's unit order */
const STOPS = COURSE_CTX.LoCourse.map.flat(UNITS, TRIP_NUMS);
const UNIT_NAMES = { 0: "Pinyin basics", 1: "Arrival", 2: "Getting around", 3: "Hotel", 4: "Eating", 5: "Shopping", 6: "Sights & trouble" };
function stopOf(id) {
  const stop = STOPS.find((s) => s.id === id);
  assert.ok(stop, "the course holds the stop " + id);
  return stop;
}
function statusOf(done) {
  const stop = COURSE_CTX.LoCourse.map.firstUnfinished(UNITS, TRIP_NUMS, done);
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
async function showStop(frame, stop) {
  const id = "n" + stop.n;
  const shown = () => frame.evaluate((want) => window.__ct.targets().some((t) => t.id === want), id);
  const sig = () => frame.evaluate(() => window.__ct.targets().map((t) => t.id + "@" + Math.round(t.r.y)).join(","));
  for (const dir of [1, -1]) {
    let last = null;
    for (let k = 0; k < 40 && !(await shown()); k++) {
      const at = await sig();
      if (at === last) break;
      last = at;
      await dragRoad(frame, dir);
      await sleep(70);
    }
    if (await shown()) return;
  }
  assert.fail("the path never showed stop " + id);
}
async function tapStop(frame, stop) {
  await showStop(frame, stop);
  await tapTarget(frame, "n" + stop.n);
}

async function tapTarget(frame, id) {
  await frame.waitForFunction((want) => window.__ct.targets().some((t) => t.id === want), id, { timeout: 5000 });
  await frame.waitForFunction(() => window.__ct.state().mayTap !== false, null, { timeout: 5000 });
  await tapNow(frame, id);
}
async function tapNow(frame, id) {
  await frame.evaluate((want) => {
    const t = window.__ct.targets().find((x) => x.id === want);
    const x = t.r.x + t.r.w / 2, y = t.r.y + t.r.h / 2;
    const el = document.elementFromPoint(x, y);
    if (!el) throw new Error("nothing at " + want);
    const o = { clientX: x, clientY: y, bubbles: true, pointerId: 1 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
  }, id);
}
async function press(frame, p, key) {
  await frame.waitForFunction(() => window.__ct.state().mayTap !== false, null, { timeout: 5000 });
  await p.keyboard.press(key);
}
async function dragUp(frame, x, y0, y1) {
  await frame.evaluate((a) => {
    const c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = (y) => ({ clientX: r.left + a.x, clientY: r.top + y, bubbles: true, pointerId: 3 });
    c.dispatchEvent(new PointerEvent("pointerdown", o(a.y0)));
    for (let k = 1; k <= 5; k++) c.dispatchEvent(new PointerEvent("pointermove", o(a.y0 + (a.y1 - a.y0) * k / 5)));
    c.dispatchEvent(new PointerEvent("pointerup", o(a.y1)));
  }, { x, y0, y1 });
}

/* the title's menu rolls to a small word before it picks it: a tap on the other key moves the menu, the next picks */
async function openFromTitle(frame, id) {
  await tapTarget(frame, id);
  await sleep(200);
  if ((await state(frame)).screen === "title") await tapTarget(frame, id);
  const want = id === "learn" ? "path" : "phrases";
  await frame.waitForFunction((w) => window.__ct.state().screen === w, want, { timeout: 5000 });
}

function insideTargets(list, w, h) {
  for (const x of list) {
    assert.ok(x.r.x >= -1 && x.r.y >= -1 && x.r.x + x.r.w <= w + 1 && x.r.y + x.r.h <= h + 1,
      `${x.id} is inside the ${w} x ${h} screen (${Math.round(x.r.x)}, ${Math.round(x.r.y)}, ${Math.round(x.r.w)}, ${Math.round(x.r.h)})`);
  }
}
function tappableTargets(list, where) {
  for (const x of list) {
    if (x.id === "quit" || x.id === "back" || x.id === "anywhere") continue;
    assert.ok(x.r.h >= 43.5, `${where}: ${x.id} is ${Math.round(x.r.h)} px tall (need 44)`);
  }
}

async function answerRight(frame, s) {
  const ex = s.ex;
  if (s.phase === "fb") { await tapTarget(frame, "next"); return; }
  if (ex.view === "pick") { await tapTarget(frame, "opt" + ex.answer); return; }
  if (ex.view === "fill") {
    const used = [];
    for (const g of ex.gapWords) {
      const i = ex.tiles.findIndex((t, j) => !used.includes(j) && t === g);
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

async function driveWarm(frame, s) {
  for (let i = 0; i < 90; i++) {
    s = await state(frame);
    if (s.step !== "warm") return s;
    if (s.warm.phase === "card") {
      const at = s.warm.at;
      for (let k = 0; k < 6; k++) {
        await sleep(430);
        await tapTarget(frame, "next");
        const now = await state(frame);
        if (now.step !== "warm" || now.warm.phase !== "card" || now.warm.at !== at) break;
      }
    } else {
      assert.equal(s.warm.phase, "match");
      await sleep(430);
      for (let li = 0; li < s.warm.left.length; li++) {
        const ri = s.warm.right.findIndex((r) => r.key === s.warm.left[li].key);
        assert.ok(ri >= 0, "a hanzi key for " + s.warm.left[li].text);
        await tapBoard(frame, "L" + li);
        await tapBoard(frame, "R" + ri);
      }
      await frame.waitForFunction(() => {
        const st = window.__ct.state();
        return st.step === "part" || st.step === "play";
      }, null, { timeout: 5000 });
      return state(frame);
    }
  }
  assert.fail("the warm-up did not reach the scene");
}

async function tapBoard(frame, id) {
  const has = () => frame.evaluate((want) => window.__ct.targets().some((t) => t.id === want), id);
  for (let k = 0; k < 12 && !(await has()); k++) {
    if (k < 6) await dragUp(frame, 80, 150, 110);
    else await dragUp(frame, 80, 110, 150);
    await sleep(60);
  }
  await tapTarget(frame, id);
}

/* play one lesson from its first line to its photo card. opt.onState(s) sees every state before the tap */
async function playToPhoto(frame, w, h, opt = {}) {
  let warmSeen = false;
  for (let i = 0; i < 220; i++) {
    const s = await state(frame);
    assert.equal(s.screen, "run", "the lesson runs");
    if (opt.lesson) assert.equal(s.lesson, opt.lesson, "the lesson is " + opt.lesson);
    const list = await targets(frame);
    insideTargets(list, w, h);
    tappableTargets(list, s.lesson + " " + s.step + " " + s.phase);
    if (s.step === "photo") return s;
    if (opt.onState) await opt.onState(s);
    if (s.step === "part") { await drivePart(frame, s); continue; }
    if (s.step === "warm") { warmSeen = true; await driveWarm(frame, s); continue; }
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
        if (opt.onServe) { await opt.onServe(s, list); continue; }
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
      /* a test may take the screen itself (the "can't listen now" key); true means it did */
      if (opt.onDrill && await opt.onDrill(s, list)) continue;
      await answerRight(frame, s);
      continue;
    }
    assert.fail("the lesson was at " + s.step + " / " + s.phase);
  }
  assert.fail("the lesson did not reach its photo card");
}

/* a save with these lessons done and seen */
const seedDoc = (les, picks = {}) => ({
  v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } },
  prog: { les, goal: { day: "", n: 0 }, log: [] }, picks, seen: les
});

test("chinese-travel: the title, the path's unit 0 and unit 4, and the phrasebook's pinyin row", { skip, timeout: 180000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  const title = await state(frame);
  assert.equal(title.screen, "title", "the app opens on its title");
  const ids = (await targets(frame)).map((x) => x.id);
  assert.deepEqual(ids, ["learn", "phrases"], "two keys side by side");
  for (const x of await targets(frame)) assert.ok(x.r.w >= 44 && x.r.h >= 40, `${x.id} is finger-sized (${x.r.w}x${x.r.h})`);
  const label = await frame.evaluate(() => document.querySelector("canvas.lotitle").getAttribute("aria-label"));
  assert.ok(label.includes("Chinese for Travel") && label.includes("Learn") && label.includes("Phrasebook"), label);
  assert.ok(label.includes(statusOf([])), "the learn status is the first unfinished stop: " + label + " (want " + statusOf([]) + ")");

  /* the path: unit 0's first stone at the top, unit 4's stones further down the road */
  await openFromTitle(frame, "learn");
  assert.equal((await state(frame)).screen, "path");
  const first = stopOf("u0-1"), last = stopOf("u4-4");
  assert.equal(first.unit, 0);
  assert.equal(last.unit, 4);
  await showStop(frame, first);
  assert.ok((await targets(frame)).some((x) => x.id === "n" + first.n), "unit 0's first lesson is on the path");
  await showStop(frame, last);
  assert.ok((await targets(frame)).some((x) => x.id === "n" + last.n), "unit 4's last lesson is on the path");

  /* the phrasebook of a course fully seen: every phrase, with its pinyin row drawn in the phone font */
  const all = ["u0-1", "u0-2", "u0-3", "u0-4", "u4-1", "u4-2", "u4-3", "u4-4"];
  const seen = await seed(p, seedDoc(all));
  await seen.evaluate(() => {
    window.__drawn = [];
    const P = CanvasRenderingContext2D.prototype;
    if (!P.__drawnPatch) {
      const orig = P.fillText;
      P.fillText = function (text) {
        try { window.__drawn.push(String(text)); } catch (e) { /* never break a draw */ }
        return orig.apply(this, arguments);
      };
      P.__drawnPatch = true;
    }
  });
  await openFromTitle(seen, "phrases");
  let s = await state(seen);
  assert.equal(s.screen, "phrases");
  assert.equal(s.phraseCount, 32, "eight lessons, four phrases each");
  assert.equal(s.phraseIds.length, 32);
  assert.equal(s.phraseIds[0], "u0-1.1", "the course's own order, unit 0 first");
  assert.ok(s.phraseMax > 0, "the phrasebook is taller than the screen");
  assert.equal(s.phraseScroll, 0, "it starts at the top");
  await dragUp(seen, 80, 300, 150);
  s = await state(seen);
  assert.ok(s.phraseScroll > 0, "the finger scrolled the phrases (" + s.phraseScroll + ")");
  const drawn = await seen.evaluate(() => window.__drawn.slice());
  const toned = drawn.filter((x) => /[\u0101\u00e1\u01ce\u00e0\u0113\u00e9\u011b\u00e8\u012b\u00ed\u01d0\u00ec\u014d\u00f3\u01d2\u00f2\u016b\u00fa\u01d4\u00f9\u01d6\u01d8\u01da\u01dc]/.test(x));
  assert.ok(toned.length > 0, "the phrasebook drew a pinyin row: " + JSON.stringify(drawn.slice(0, 12)));
  const firstPy = toned.find((x) => /N\u01d0 h\u01ceo/.test(x));
  assert.ok(firstPy, "the first phrase's row is 'Nǐ hǎo!': " + JSON.stringify(toned.slice(0, 6)));
  await press(seen, p, "z");
  await seen.waitForFunction(() => window.__ct.state().screen === "title", null, { timeout: 5000 });
  assert.deepEqual(errors, [], "no page errors");
});

test("chinese-travel: 4-4 plays through to its photo card at 331 x 359", { skip, timeout: 180000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  const les = ["u0-1", "u0-2", "u0-3", "u0-4", "u4-1", "u4-2", "u4-3"];
  const seeded = await seed(p, seedDoc(les));
  await openFromTitle(seeded, "learn");
  await tapStop(seeded, stopOf("u4-4"));
  let opening = await state(seeded);
  assert.deepEqual([opening.step, opening.part, opening.partName, opening.partSub], ["part", "warm", "Warm-up", "Meet 5 words first"]);
  assert.deepEqual(opening.partRow, ["Warm-up", "Scene", "Practice"]);
  const partCards = [];
  const s = await playToPhoto(seeded, 331, 359, {
    lesson: "u4-4",
    onState: (st) => { if (st.step === "part") partCards.push(st.part); }
  });
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "The milk tea shop");
  assert.equal(s.photo.line, "4 new phrases");
  assert.deepEqual(partCards, ["warm", "scene", "practice"], "each part's card came once, in order");
  /* the branch picks were remembered: medium, less sugar, no ice */
  assert.deepEqual(s.picks.u4, { size: "medium", sugar: "less", ice: "none" });
  assert.ok(s.seen.includes("u4-4"));
  assert.ok((await targets(seeded)).some((x) => x.id === "next"), "the photo card has its way back");
  await tapTarget(seeded, "next");
  await seeded.waitForFunction(() => window.__ct.state().screen === "path", null, { timeout: 5000 });
  assert.deepEqual(errors, [], "no page errors");
});

test("chinese-travel: \"can't listen now\" skips the listening question, it does not become a fill", { skip, timeout: 180000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const seeded = await seed(p, seedDoc(["u4-1"]));
  /* a voice that always answers, so the listening question is asked on every machine (CI has no zh voice). PAD is
     frozen, so replace the global with a copy whose say() lists zh and answers */
  await seeded.evaluate(() => {
    const say = function () { return Promise.resolve("done"); };
    say.languages = ["zh"];
    window.PAD = Object.assign({}, PAD, { say: say });
  });
  await openFromTitle(seeded, "learn");
  await tapStop(seeded, stopOf("u4-2"));
  let before = null, after = null, skipped = false;
  const s = await playToPhoto(seeded, 331, 359, {
    lesson: "u4-2",
    onDrill: async (st, list) => {
      if (skipped || !list.some((x) => x.id === "noaudio")) return false;
      skipped = true;
      before = { index: st.index, type: st.type, phase: st.phase };
      await tapTarget(seeded, "noaudio");
      const next = await state(seeded);
      after = { index: next.index, type: next.type, phase: next.phase, step: next.step };
      return true;
    }
  });
  assert.ok(skipped, "the listening question offered its way out");
  assert.ok(after.step === "photo" || after.index > before.index, "the question moved on: " +
    JSON.stringify({ before, after }));
  assert.ok(after.step === "photo" || !(after.phase === "ask" && after.type === "fill"),
    "the skipped question is not asked again as a fill: " + JSON.stringify(after));
  assert.equal(s.phase, "photo", "the lesson still ends on its photo card");
  assert.deepEqual(errors, [], "no page errors");
});

test("chinese-travel: 4-3's bill card is the 4-2 order in kuai, no tax, no tip", { skip, timeout: 180000 }, async (t) => {
  const { p, frame, errors } = await open(t, 331, 359);
  const les = ["u4-1", "u4-2"];
  const seeded = await seed(p, seedDoc(les, { u4: { drink: "可乐", main: "馄饨" } }));
  await openFromTitle(seeded, "learn");
  await tapStop(seeded, stopOf("u4-3"));
  let receipt = null, billTarget = null;
  const s = await playToPhoto(seeded, 331, 359, {
    lesson: "u4-3",
    onState: async (st, list) => {
      if (st.receipt) {
        receipt = st.receipt;
        billTarget = (await targets(seeded)).find((x) => x.id === "receipt");
      }
    }
  });
  assert.ok(receipt, "the bill line shows its card");
  assert.deepEqual(receipt.items, [{ name: "可乐", price: "6 kuai" }, { name: "馄饨", price: "18 kuai" }],
    "4-2's order at the menu's prices, in kuai for an English UI");
  assert.equal(receipt.total, "24 kuai");
  assert.equal(receipt.totalLine, "Total 24 kuai");
  assert.ok(billTarget && billTarget.r.h >= 43.5, "the card is the way on and a finger target");
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "Scanning to pay");
  assert.deepEqual(errors, [], "no page errors");
});
