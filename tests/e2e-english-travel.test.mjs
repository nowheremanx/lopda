// English for Travel (registry/apps/english-travel) in the dev harness, at the smallest handheld screen,
// 331 x 359, and at 390 x 844: the title opens the path and the phrasebook, a whole lesson 4-1 is played to
// its photo card by taps (No tip, then Custom tip -> $10), the phrasebook lists the lesson's phrases and
// scrolls under a finger, and the daily review asks due phrases by meaning, fill and order and saves their boxes.
// Needs Playwright, which the repo does not depend on, so this test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-english-travel.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT } from "./helpers.mjs";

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
  browser = await pw.chromium.launch({ args: ["--disable-site-isolation-trials"] });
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

/* a tap on a target by its id: the canvas under the point gets the pointer events a finger sends */
async function tapTarget(frame, id) {
  await frame.waitForFunction((want) => window.__et.targets().some((t) => t.id === want), id, { timeout: 5000 });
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

/* play 4-1 from its first line to its photo card; freePick(names) picks one of a free screen's labels */
async function playToPhoto(frame, w, h, freePick) {
  for (let i = 0; i < 120; i++) {
    const s = await state(frame);
    assert.deepEqual([s.screen, s.lesson], ["run", "u4-1"], "the lesson runs");
    insideTargets(await targets(frame), w, h);
    if (s.step === "photo") return s;
    if (s.step === "play") {
      if (s.phase === "line" || s.phase === "oops") { await tapTarget(frame, "next"); continue; }
      if (s.phase === "choice") { await tapTarget(frame, "opt" + s.answer); continue; }
      if (s.phase === "free") {
        const at = freePick(s.labels);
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
  await tapTarget(frame, "n0");
  let s = await playToPhoto(frame, 331, 359, (labels) => labels.indexOf("No tip"));
  assert.equal(s.phase, "photo");
  assert.equal(s.photo.title, "Ordering coffee");
  assert.equal(s.photo.line, "4 new phrases");
  assert.deepEqual(s.picks, { u4: { tip: "No tip" } });
  assert.deepEqual(s.seen, ["u4-1"]);
  const saved = await savedDoc(p, "doc.seen && doc.seen.indexOf('u4-1') >= 0");
  assert.deepEqual(saved.picks, { u4: { tip: "No tip" } });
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

test("english-travel: 4-1 at 390 x 844: Custom tip -> $10, through the drill to the photo card", { skip, timeout: 150000 }, async (t) => {
  const { frame, errors } = await open(t, 390, 844);
  await openFromTitle(frame, "learn");
  await tapTarget(frame, "n0");
  const s = await playToPhoto(frame, 390, 844, (labels) => {
    if (labels.indexOf("Custom tip") >= 0) return labels.indexOf("Custom tip");
    if (labels.indexOf("$10") >= 0) return labels.indexOf("$10");
    return -1;
  });
  assert.equal(s.phase, "photo");
  assert.deepEqual(s.picks, { u4: { tip: "$10" } }, "the custom tip is remembered");
  assert.equal(s.photo.line, "4 new phrases");
  const ids = (await targets(frame)).map((x) => x.id);
  assert.ok(ids.includes("next"), "the photo card has its way back");
  assert.deepEqual(errors, [], "no page errors");
});

test("english-travel: the review asks the due phrases by meaning, fill and order, then saves their boxes", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, 331, 359);
  const today = daysAgo(0), yesterday = daysAgo(1), inTwo = daysAgo(-2);
  const frame = await seed(p, {
    v: 1,
    srs: { boxes: { "u4-1.1": [1, today], "u4-1.2": [1, today], "u4-1.3": [1, today] }, days: { last: yesterday, streak: 3 } },
    prog: { les: ["u4-1"], goal: { day: today, n: 0 }, log: [yesterday] },
    picks: {}, seen: ["u4-1"]
  });
  await openFromTitle(frame, "learn");
  await tapTarget(frame, "review");
  let s = await state(frame);
  assert.deepEqual([s.kind, s.total], ["review", 3], "one question per due phrase");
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
  assert.deepEqual([...types].sort(), ["fill", "meaning", "order"], "the three kinds of question");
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
