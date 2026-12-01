// Kana (registry/apps/kana-cards) at the smallest handheld screen, 331x359: the app opens on its
// title menu, a quiz counts
// its own questions instead of the kana's table position, the kana grid says whether it goes on
// beyond its top and bottom edges, and the daily review ends on a tally that fits.
// It also holds the large screen, 386x738: the title canvas fills the stage, the table as wide as the column, and the
// quiz's Left and Right crossing between the two choices of a row.
// Needs Playwright, which the repo does not depend on, so this test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-kana-cards.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/kana-cards";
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

/* the app frame after a load or a reload: at the smallest size, in the right language, on home */
async function appFrame(p, lang) {
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD, null, { timeout: 300 }); frame = f; } catch {} }
    if (!frame) await sleep(50);
  }
  assert.ok(frame, "the app frame loads");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await frame.waitForFunction((want) => document.documentElement.lang === want, lang === "zh" ? "zh-CN" : "en", { timeout: 5000 });
  await frame.waitForFunction(() => document.body.classList.contains("home"), null, { timeout: 5000 });
  return frame;
}

/* one dev-harness page with the app frame at the smallest size; a fresh browser context, so no saved state */
async function open(t, lang, init) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  if (init) await p.addInitScript(init);
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(`${base}/sdk/dev.html?app=${APP}${lang === "zh" ? "&lang=zh" : ""}`, { waitUntil: "load" });
  const frame = await appFrame(p, lang);
  return { p, frame, errors };
}

/* write a save through the harness (the app's frame is sandboxed and cannot touch localStorage) */
async function seed(p, lang, doc) {
  await p.evaluate((state) => {
    localStorage.setItem("lopda-dev:kana-cards", JSON.stringify({ "kana-cards-state": state }));
  }, doc);
  await p.reload({ waitUntil: "load" });
  return appFrame(p, lang);
}

async function pressPad(p, button) {
  await p.locator(`#pad [data-b="${button}"]`).click();
}

async function pickHome(p, frame, index) {
  for (let i = 0; i < 3; i++) await pressPad(p, "up");
  for (let i = 0; i < index; i++) await pressPad(p, "down");
  await pressPad(p, "a");
}

/* the home is a canvas menu; reaching the table is its own step */
async function toTable(p, frame) {
  if (await frame.evaluate(() => document.body.classList.contains("list"))) return;
  await pickHome(p, frame, 1);
  await frame.waitForFunction(() => document.body.classList.contains("list"), null, { timeout: 5000 });
}

/* the dev harness's screen is the app's stage: give the app another phone and wait for its fit */
async function setStage(p, frame, w, h) {
  await p.locator("#app").evaluate((el, size) => {
    el.style.width = size[0] + "px"; el.style.height = size[1] + "px"; el.style.flex = "none";
  }, [w, h]);
  await frame.waitForFunction((size) => document.documentElement.clientWidth === size[0] &&
    document.documentElement.clientHeight === size[1], [w, h], { timeout: 5000 });
  /* the fit runs from the observer and from render; one frame is enough */
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function guideBoxes(frame) {
  return frame.evaluate(() => {
    const box = (id) => {
      const el = document.querySelector(id), r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height,
        scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    };
    const root = document.documentElement;
    return { size: [root.clientWidth, root.clientHeight], mode: box("#mode"), guide: box("#guide"), meta: box("#meta") };
  });
}

async function assertGuideRow(frame, where) {
  const lay = await guideBoxes(frame);
  assert.deepEqual(lay.size, [331, 359], `${where}: the app frame is the smallest screen`);
  const { mode, guide, meta } = lay;
  const overlap = !(mode.right <= guide.left || guide.right <= mode.left || mode.bottom <= guide.top || guide.bottom <= mode.top);
  assert.equal(overlap, false, `${where}: the mode label and the key guide do not overlap`);
  assert.ok(guide.left - mode.right >= 7, `${where}: a real gap (${(guide.left - mode.right).toFixed(1)}px) between the label and the help`);
  assert.ok(mode.scrollWidth <= mode.clientWidth, `${where}: the mode label is not cut (${mode.scrollWidth} <= ${mode.clientWidth})`);
  assert.ok(guide.scrollWidth <= guide.clientWidth, `${where}: the key guide is not cut (${guide.scrollWidth} <= ${guide.clientWidth})`);
  assert.ok(mode.left >= meta.left - 0.5 && guide.right <= meta.right + 0.5, `${where}: both stay inside the guide row`);
  assert.ok(mode.top >= 0 && guide.bottom <= 359, `${where}: the guide row is inside the screen`);
}

/* a tap on a lesson target, by its id: the canvas gets the pointer events a finger sends. A tap just after the
   screen changed does not count (lo-learn's 400 ms guard), so the tap waits for the guard, as a learner would. */
async function tapTarget(frame, id) {
  await frame.waitForFunction((want) => window.__kana.targets().some((t) => t.id === want) &&
    (!window.__kana.learn() || window.__kana.learn().mayTap !== false), id, { timeout: 8000 });
  await frame.evaluate((want) => {
    const t = window.__kana.targets().find((x) => x.id === want), c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = { clientX: r.left + t.x + t.w / 2, clientY: r.top + t.y + t.h / 2, bubbles: true, pointerId: 1 };
    c.dispatchEvent(new PointerEvent("pointerdown", o));
    c.dispatchEvent(new PointerEvent("pointerup", o));
  }, id);
}

/* answer the current exercise right, by taps */
async function answerRight(frame) {
  const s = await frame.evaluate(() => window.__kana.learn());
  const ex = s.ex;
  if (s.phase === "fb" || ex.view === "intro") { await tapTarget(frame, "next"); return; }
  if (ex.view === "pick") { await tapTarget(frame, "opt" + ex.answer); return; }
  if (ex.view === "match") {
    for (let i = 0; i < ex.left.length; i++) {
      await tapTarget(frame, "L" + i);
      await tapTarget(frame, "R" + ex.right.findIndex((r) => r.key === ex.left[i].key));
    }
    return;
  }
  const used = [];
  for (const ch of ex.chars) {
    const i = ex.tiles.findIndex((t, k) => t === ch && !used.includes(k));
    used.push(i);
    await tapTarget(frame, "tile" + i);
  }
  await tapTarget(frame, "check");
}

async function playToEnd(frame) {
  for (let i = 0; i < 80; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (s.mode === "done") return s;
    await answerRight(frame);
  }
  throw new Error("the session did not end");
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p2 = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

async function savedDoc(p, test) {
  return p.waitForFunction((src) => {
    const doc = JSON.parse(localStorage.getItem("lopda-dev:kana-cards") || "{}")["kana-cards-state"];
    return doc && new Function("doc", "return " + src)(doc) ? doc : null;
  }, test, { timeout: 5000 }).then((h) => h.jsonValue());
}

test("kana-cards: the home names its choices, and the table's mode label and guide stay separate", { skip, timeout: 90000 }, async (t) => {
  for (const lang of ["en", "zh"]) {
    const { p, frame, errors } = await open(t, lang);
    assert.equal(await frame.textContent("#mode"), lang === "en" ? "Home" : "首页");
    const label = await frame.locator("#home canvas").getAttribute("aria-label");
    assert.ok(label.includes(lang === "en" ? "Learn: Hiragana · Lesson 1" : "学习: 平假名 · 第 1 课"), label);
    await toTable(p, frame);
    assert.equal(await frame.textContent("#mode"), lang === "en" ? "List" : "字表");
    await assertGuideRow(frame, `${lang} list`);
    assert.deepEqual(errors, [], `${lang}: no page errors`);
  }
});

test("kana-cards: the home offers learning and the table; the path holds the review and marks the script with kana due", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, "en");
  const today = daysAgo(0);
  const frame = await seed(p, "en", { v: 4, script: "hira", index: 0, stats: { hira: {}, kata: {} },
    srs: { hira: { 0: [2, daysAgo(-3)] }, kata: { 5: [1, today], 6: [1, today] } },
    days: { last: "", streak: 0 }, newDay: { day: today, hira: 0, kata: 0 },
    les: { hira: [0], kata: [0] }, goal: { day: "", n: 0 }, log: [] });
  const label = await frame.locator("#home canvas").getAttribute("aria-label");
  assert.ok(label.includes("Learn: Hiragana · Lesson 2.") && label.includes("Table: Hiragana"), `two choices (${label})`);
  assert.ok(!label.includes("to review"), "nothing due in hiragana");
  await pressPad(p, "select");
  await p.waitForTimeout(200);
  assert.equal(await frame.textContent("#script"), "Hiragana", "SELECT on home switches nothing hidden");
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  const ids = async () => frame.evaluate(() => window.__kana.targets().map((x) => x.id));
  assert.ok(!(await ids()).includes("review"), "no review key while nothing is due");
  assert.deepEqual(await frame.evaluate(() => window.__kana.learn().path.tabs.map((x) => x.dot)), [false, true], "the katakana tab has a dot");
  await tapTarget(frame, "kata");
  await tapTarget(frame, "review");
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().kind === "review");
  const first = await frame.evaluate(() => window.__kana.learn());
  assert.deepEqual([first.total, first.ex.target], [2, 5], "the review asks the due katakana");
  assert.deepEqual(errors, [], "no page errors");
});

test("kana-cards: the path's tabs switch the road to the other script and remember it", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, "en");
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  const ids = async () => frame.evaluate(() => window.__kana.targets().map((x) => x.id));
  assert.ok((await ids()).includes("kata") && !(await ids()).includes("hira"), "only the other script's tab is a target");
  const tab = await frame.evaluate(() => window.__kana.targets().find((x) => x.id === "kata"));
  assert.ok(tab.w >= 44 && tab.h >= 40, `the tab is finger-sized (${tab.w}x${tab.h})`);
  await tapTarget(frame, "kata");
  await frame.waitForFunction(() => window.__kana.targets().some((x) => x.id === "hira"));
  assert.equal(await frame.evaluate(() => window.__kana.learn().mode), "path", "the road stays on screen");
  await savedDoc(p, "doc.script === 'kata'");
  await tapTarget(frame, "back");
  await frame.waitForFunction(() => document.querySelector("#script").textContent === "Katakana", null, { timeout: 5000 });
  assert.deepEqual(errors, [], "no page errors");
});

test("kana-cards: loading does not guess the home's status and an unreadable-save warning replaces the note", { skip, timeout: 90000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.addInitScript(() => {
    window.__kanaPendingLoad = null;
    window.addEventListener("message", (e) => {
      const d = e.data;
      if (!d || !d.pad || d.op !== "load") return;
      window.__kanaPendingLoad = { source: e.source, id: d.i };
      e.stopImmediatePropagation();
    }, true);
  });
  await p.goto(`${base}/sdk/dev.html?app=${APP}`, { waitUntil: "load" });
  const frame = await appFrame(p, "en");
  await p.waitForFunction(() => !!window.__kanaPendingLoad, null, { timeout: 5000 });
  const loading = await frame.evaluate(() => {
    window.__titleBeforeLoad = document.querySelector("#home canvas");
    return window.__titleBeforeLoad.getAttribute("aria-label");
  });
  assert.ok(!loading.includes("Lesson 1"), "no guessed lesson before PAD.load settles");
  assert.ok(!loading.includes("streak 0"), "no guessed default streak before PAD.load settles");

  /* a lesson cannot start from the blank state either */
  await pickHome(p, frame, 0);
  assert.equal(await frame.evaluate(() => document.body.classList.contains("home")), true, "A waits for the save");

  await p.evaluate(() => {
    const pending = window.__kanaPendingLoad;
    pending.source.postMessage({ pad: 1, op: "loaded", i: pending.id, error: "corrupt" }, "*");
    window.__kanaPendingLoad = null;
  });
  await frame.waitForFunction(() => document.querySelector("#home canvas").getAttribute("aria-label").includes("Save can't be read"),
    null, { timeout: 5000 });
  const settled = await frame.evaluate(() => ({
    label: document.querySelector("#home canvas").getAttribute("aria-label"),
    sameCanvas: window.__titleBeforeLoad === document.querySelector("#home canvas")
  }));
  assert.ok(settled.label.includes("Save can't be read"), "the unreadable-save warning occupies the title note");
  assert.equal(settled.sameCanvas, true, "settling the load updates the mounted title instead of remounting it");
  assert.deepEqual(errors, [], "no page errors");
});

test("kana-cards: a whole lesson by taps ends on the finish card, moves the path on and saves", { skip, timeout: 120000 }, async (t) => {
  for (const lang of ["en", "zh"]) {
    const { p, frame, errors } = await open(t, lang);
    await pickHome(p, frame, 0);
    await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
    assert.equal(await frame.evaluate(() => window.__kana.targets().some((x) => x.id === "n1")), true, "the next stone is on the path");
    await tapTarget(frame, "n1");
    assert.equal(await frame.evaluate(() => window.__kana.learn().mode), "path", "a locked stone does not open");
    await tapTarget(frame, "n0");
    await frame.waitForFunction(() => window.__kana.learn().mode === "lesson");
    const size = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
    assert.deepEqual([size.width, size.height], [331, 359], `${lang}: the lesson covers the smallest stage, header and all`);
    assert.equal(await frame.evaluate(() => getComputedStyle(document.querySelector("header")).display), "none");
    const views = new Set();
    for (let i = 0; i < 80; i++) {
      const s = await frame.evaluate(() => window.__kana.learn());
      if (s.mode === "done") break;
      views.add(s.ex.view);
      /* every target is inside the screen and finger-sized */
      const targets = await frame.evaluate(() => window.__kana.targets());
      for (const x of targets) {
        assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.w <= 331.5 && x.y + x.h <= 359.5, `${lang}: ${x.id} inside the screen`);
        if (x.id !== "quit") assert.ok(x.h >= 40, `${lang}: ${x.id} is ${Math.round(x.h)} px tall`);
      }
      await answerRight(frame);
    }
    assert.deepEqual([...views].sort(), ["build", "intro", "match", "pick"], `${lang}: the lesson uses every view`);
    const end = await frame.evaluate(() => window.__kana.learn().end);
    assert.equal(end.stats[0][1], "11/11", `${lang}: every scored answer was right`);
    assert.equal(end.stats[1][1], "5", `${lang}: five new kana`);
    assert.equal(end.week[6], true, `${lang}: today is marked in the week`);
    await tapTarget(frame, "next");
    await frame.waitForFunction(() => window.__kana.learn().mode === "path");
    const saved = await savedDoc(p, "doc.les && doc.les.hira.length === 1");
    assert.equal(saved.v, 4);
    assert.deepEqual(saved.les, { hira: [0], kata: [] });
    assert.deepEqual(Object.keys(saved.srs.hira).sort(), ["0", "1", "2", "3", "4"], `${lang}: the lesson's kana join the review`);
    assert.ok(Object.values(saved.srs.hira).every((e) => e[0] === 1 && e[1] === daysAgo(-1)), `${lang}: due tomorrow`);
    assert.deepEqual(saved.goal, { day: daysAgo(0), n: 1 });
    assert.equal(saved.days.streak, 1);
    await pressPad(p, "b");
    await frame.waitForFunction(() => document.body.classList.contains("home"));
    const label = await frame.locator("#home canvas").getAttribute("aria-label");
    assert.ok(label.includes(lang === "en" ? "Lesson 2" : "第 2 课"), label);
    assert.ok(label.includes(lang === "en" ? "Today 1/1 · streak 1" : "今日 1/1 · 连续 1 天"), label);
    assert.deepEqual(errors, [], `${lang}: no page errors`);
  }
});

test("kana-cards: the review asks only due kana, moves their boxes, and keeps what was answered", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, "en");
  const today = daysAgo(0);
  const frame = await seed(p, "en", { v: 4, script: "hira", index: 0, stats: { hira: {}, kata: {} },
    srs: { hira: { 0: [1, today], 1: [1, today], 2: [3, today], 3: [1, daysAgo(-1)] }, kata: {} },
    days: { last: daysAgo(3), streak: 5 }, newDay: { day: today, hira: 0, kata: 0 },
    les: { hira: [0], kata: [] }, goal: { day: "", n: 0 }, log: [] });
  const label = await frame.locator("#home canvas").getAttribute("aria-label");
  assert.ok(label.includes("Learn: Hiragana · Lesson 2 · 3 to review"), label);
  assert.ok(label.includes("streak 0"), "a streak that lapsed long ago is not shown as current");
  await pickHome(p, frame, 0);
  await tapTarget(frame, "review");
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().kind === "review");
  const first = await frame.evaluate(() => window.__kana.learn());
  assert.equal(first.total, 3, "one question per due kana");
  assert.equal(first.ex.target, 0, "oldest first, in table order");
  await answerRight(frame);
  await tapTarget(frame, "next");
  /* a review keeps each answer: ◂ (the dev harness's Back) leaves it, and HOME is never held */
  assert.equal(await p.textContent("#guard"), "guard: off", "a review is not guarded");
  await p.click("#back");
  await tapTarget(frame, "dlg1");
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  assert.equal(await frame.evaluate(() => window.__kana.learn().path.review.n), 2, "a review left half way goes back to the path");
  await tapTarget(frame, "back");
  await frame.waitForFunction(() => document.body.classList.contains("home"));
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("2 to review"),
    "the answered kana left today's review");
  const saved = await savedDoc(p, "doc.srs.hira[0][0] === 2");
  assert.deepEqual(saved.srs.hira[0], [2, daysAgo(-2)], "a right answer moves the box on");
  assert.deepEqual(saved.srs.hira[2], [3, today], "the unanswered kana keep their box");
  assert.equal(saved.days.streak, 5, "half a review is not a finished day");
  assert.deepEqual(errors, []);
});

test("kana-cards: a word is built from tiles, B takes the last one back, and Check waits for a tile", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, "en");
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await tapTarget(frame, "n0");
  for (let i = 0; i < 60; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (s.ex.view === "build" && s.phase === "ask") break;
    await answerRight(frame);
  }
  const s = await frame.evaluate(() => window.__kana.learn());
  assert.equal(s.ex.view, "build");
  const ids = () => frame.evaluate(() => window.__kana.targets().map((x) => x.id));
  assert.ok(!(await ids()).includes("check"), "Check cannot be pressed with nothing placed");
  await tapTarget(frame, "tile0");
  await tapTarget(frame, "tile1");
  assert.deepEqual(await frame.evaluate(() => window.__kana.learn().placed), [0, 1]);
  assert.ok((await ids()).includes("check"));
  await pressPad(p, "b");
  await frame.waitForFunction(() => window.__kana.learn().placed.length === 1, null, { timeout: 5000 });
  assert.deepEqual(await frame.evaluate(() => window.__kana.learn().placed), [0], "B takes the last tile back");
  await tapTarget(frame, "slot0");
  assert.deepEqual(await frame.evaluate(() => window.__kana.learn().placed), [], "a tap on a placed tile takes it back");
  await pressPad(p, "b");
  await frame.waitForFunction(() => window.__kana.targets().some((x) => x.id === "dlg0"));
  await tapTarget(frame, "dlg0");
  assert.equal(await frame.evaluate(() => window.__kana.learn().mode), "lesson", "Stay keeps the lesson");
  assert.deepEqual(errors, []);
});

test("kana-cards: an older save keeps its boxes and counts its rows as lessons; a newer save is never written", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await open(t, "en");
  const boxes = {};
  for (let i = 0; i < 10; i++) boxes[i] = [2, "2999-01-01"];
  const frame = await seed(p, "en", { v: 3, script: "hira", index: 4, stats: { hira: { 0: [3, 2] }, kata: {} },
    srs: { hira: boxes, kata: {} }, days: { last: "", streak: 0 }, newDay: { day: "2026-01-01", hira: 8, kata: 0 } });
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("Learn: Hiragana · Lesson 3"),
    "the あ and か rows, all in boxes, count as lessons done");
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await pressPad(p, "b");
  const saved = await savedDoc(p, "doc.v === 4");
  assert.deepEqual(saved.les, { hira: [0, 1], kata: [] });
  assert.deepEqual(saved.srs.hira[9], [2, "2999-01-01"], "the boxes are kept");
  assert.deepEqual(saved.stats.hira[0], [3, 2], "the scores are kept");

  const newer = { v: 5, script: "hira", index: 0, future: true };
  const f2 = await seed(p, "en", newer);
  await pickHome(p, f2, 1);
  await f2.waitForFunction(() => document.body.classList.contains("list"));
  await f2.locator("#reference button[aria-label='い i']").click();
  await f2.waitForFunction(() => document.body.classList.contains("card"));
  await sleep(300);
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:kana-cards"))["kana-cards-state"]);
  assert.deepEqual(after, newer, "a save from a newer version is left alone");
  assert.deepEqual(errors, []);
});

test("kana-cards: the list's edges say there is more above and below", { skip, timeout: 60000 }, async (t) => {
  const { p, frame, errors } = await open(t, "en");
  await toTable(p, frame);
  const cues = () => frame.evaluate(() => {
    const visible = (id) => {
      const el = document.querySelector(id), r = el.getBoundingClientRect();
      return getComputedStyle(el).display !== "none" && r.width > 0 && r.height > 0;
    };
    const ref = document.querySelector("#reference");
    return { top: visible("#cue-top"), bottom: visible("#cue-bottom"), scrollTop: ref.scrollTop, max: ref.scrollHeight - ref.clientHeight };
  });

  let cue = await cues();
  assert.equal(cue.scrollTop, 0, "the list starts at the top");
  assert.ok(cue.max > 0, "the kana grid is taller than the screen");
  assert.equal(cue.top, false, "at the top there is no cue above");
  assert.equal(cue.bottom, true, "the bottom cue says more kana are below");

  await frame.evaluate(() => {
    const ref = document.querySelector("#reference");
    ref.scrollTop = Math.round((ref.scrollHeight - ref.clientHeight) / 2);
  });
  await frame.waitForFunction(() => document.querySelector("#reference").scrollTop > 0);
  await sleep(100);
  cue = await cues();
  assert.equal(cue.top, true, "in the middle the top edge says there is more above");
  assert.equal(cue.bottom, true, "in the middle the bottom edge says there is more below");

  await frame.evaluate(() => {
    const ref = document.querySelector("#reference");
    ref.scrollTop = ref.scrollHeight;
  });
  await frame.waitForFunction(() => {
    const ref = document.querySelector("#reference");
    return ref.scrollTop >= ref.scrollHeight - ref.clientHeight - 1;
  });
  await sleep(100);
  cue = await cues();
  assert.equal(cue.top, true, "at the bottom the top cue stays");
  assert.equal(cue.bottom, false, "at the bottom there is no cue below");
  assert.deepEqual(errors, [], "no page errors");
});

test("kana-cards: the home follows the day while the app stays open", { skip, timeout: 60000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => p.close());
  if (!p.clock || typeof p.clock.install !== "function") { t.skip("this Playwright has no page.clock"); return; }
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  /* a minute before midnight on the 20th */
  await p.clock.install({ time: new Date(2026, 4, 20, 23, 58) });
  await p.clock.resume();
  await p.goto(`${base}/sdk/dev.html?app=${APP}`, { waitUntil: "load" });
  /* あ was learnt today: it is due tomorrow, so the review is empty until midnight */
  await p.evaluate(() => localStorage.setItem("lopda-dev:kana-cards", JSON.stringify({ "kana-cards-state": {
    v: 4, script: "hira", index: 0, stats: { hira: {}, kata: {} }, srs: { hira: { 0: [1, "2026-05-21"] }, kata: {} },
    days: { last: "2026-05-20", streak: 1 }, newDay: { day: "2026-05-20", hira: 0, kata: 0 },
    les: { hira: [], kata: [] }, goal: { day: "2026-05-20", n: 1 }, log: ["2026-05-20"] } })));
  await p.reload({ waitUntil: "load" });
  const frame = await appFrame(p, "en");
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("Learn: Hiragana · Lesson 1"), "nothing due, no review count");
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("Today 1/1"));
  await p.clock.fastForward(5 * 60 * 1000);
  await p.waitForTimeout(300);
  assert.equal(await frame.evaluate(() => new Date().getDate()), 21, "the clock really crossed midnight");
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("Lesson 1 · 1 to review"),
    "the new day brings yesterday's kana back");
  assert.ok((await frame.locator("#home canvas").getAttribute("aria-label")).includes("Today 0/1 · streak 1"),
    "the goal starts over and yesterday's streak still stands");
  assert.deepEqual(errors, []);
});

/* the large screen: the art doubles and the column widens, without stretching the picture */
test("kana-cards: 386 x 738 gives the title canvas the stage and the table the width", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, "en");
  await setStage(p, frame, 386, 738);

  const home = await frame.evaluate(() => {
    const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { w: r.width, h: r.height }; };
    const root = getComputedStyle(document.documentElement);
    return {
      title: box("#home canvas"), column: box("#home"),
      content: root.getPropertyValue("--content").trim()
    };
  });
  assert.equal(home.content, "362px");
  assert.deepEqual([home.title.w, home.title.h], [home.column.w, home.column.h], "the title fills its content area");
  assert.deepEqual([home.column.w, home.column.h], [386, 738], "home title covers the stage with no header");

  const fits = await frame.evaluate(() => {
    const root = document.documentElement, main = document.querySelector("main");
    return { page: Math.max(root.scrollHeight, document.body.scrollHeight), h: root.clientHeight,
      main: [main.scrollHeight, main.clientHeight] };
  });
  assert.ok(fits.page <= 738, `the page does not scroll (${fits.page} of ${fits.h})`);
  assert.ok(fits.main[0] <= fits.main[1] + 1, `the home stays inside main (${fits.main.join(" / ")})`);

  await toTable(p, frame);
  const table = await frame.evaluate(() => {
    const wrap = document.querySelector("#refwrap").getBoundingClientRect();
    const cell = document.querySelector("#reference button").getBoundingClientRect();
    const ref = document.querySelector("#reference");
    return { wrap: wrap.width, cell: cell.height, cellW: cell.width, grid: [ref.scrollWidth, ref.clientWidth],
      row: getComputedStyle(document.documentElement).getPropertyValue("--row").trim() };
  });
  assert.equal(table.wrap, 362, "the table uses the wide column");
  assert.ok(table.cell >= 56 && table.cellW > 56, `the cells grew with it (${table.cellW} x ${table.cell})`);
  assert.equal(table.grid[0], table.grid[1], "no horizontal scrolling");
  assert.equal(table.row, "48px");

  await p.locator('#pad [data-b="b"]').click();
  await frame.waitForFunction(() => document.body.classList.contains("home"));
  /* a lesson's canvas covers the whole stage, and its answers are finger-sized */
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await pressPad(p, "a");
  await frame.waitForFunction(() => window.__kana.learn().mode === "lesson");
  const canvas = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
  assert.deepEqual([canvas.width, canvas.height], [386, 738], "the lesson canvas covers the stage");
  await tapTarget(frame, "next"); await tapTarget(frame, "next");
  const opts = (await frame.evaluate(() => window.__kana.targets())).filter((x) => /^opt/.test(x.id));
  assert.equal(opts.length, 4);
  assert.ok(opts.every((o) => o.h >= 70 && o.w >= 150), `the answers grew with the screen (${opts.map((o) => Math.round(o.w) + "x" + Math.round(o.h))})`);
  assert.ok(!(await frame.evaluate(() => window.__kana.targets())).some((x) => x.id === "quit"), "no quit cross under the runtime's ◂");
  assert.match(await p.textContent("#guard"), /^guard: (这一课的进度不会保存|This lesson won't be saved)$/, "a lesson half done is guarded");
  await p.click("#back"); await tapTarget(frame, "dlg1");
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await p.locator('#pad [data-b="b"]').click();
  await frame.waitForFunction(() => document.body.classList.contains("home"));
  await setStage(p, frame, 331, 359);
  const small = await frame.evaluate(() => {
    const r = document.querySelector("#home canvas").getBoundingClientRect();
    return { width: r.width, height: r.height, home: document.querySelector("#home").getBoundingClientRect().toJSON() };
  });
  assert.deepEqual([small.width, small.height], [small.home.width, small.home.height], "the smallest title fills the content area too");
  assert.deepEqual(errors, []);
});


/* a finger drawing one line on the writing box: pts in the box's 100 x 100 units, k and d move and scale it */
async function drawStroke(frame, pts, k = 1, dx = 0, dy = 0) {
  await frame.evaluate((a) => {
    const b = window.__kana.box(), c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const ev = (type, q) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7,
      clientX: r.left + b.x + (50 + (q.x - 50) * a.k + a.dx) * b.unit, clientY: r.top + b.y + (50 + (q.y - 50) * a.k + a.dy) * b.unit }));
    ev("pointerdown", a.pts[0]);
    for (const q of a.pts.slice(1)) ev("pointermove", q);
    ev("pointerup", a.pts[a.pts.length - 1]);
  }, { pts, k, dx, dy });
}

test("kana-cards: writing a kana: watch the order, trace the dots, write it alone, and the card says it can be written", { skip, timeout: 90000 }, async (t) => {
  for (const lang of ["en", "zh"]) {
    const { p, frame, errors } = await open(t, lang);
    await toTable(p, frame);
    /* ぞ: the plain そ plus the two voicing strokes */
    await frame.locator('#reference button[aria-label="ぞ zo"]').click();
    await frame.waitForFunction(() => document.body.classList.contains("card"));
    await frame.locator("#write").click();
    await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "trace");
    let s = (await frame.evaluate(() => window.__kana.learn())).trace;
    assert.deepEqual([s.ch, s.step, s.strokes], ["ぞ", 0, 3], `${lang}: the writing screen opens on the stroke order`);
    const size = await frame.evaluate(() => document.querySelector("canvas.learn").getBoundingClientRect().toJSON());
    assert.deepEqual([size.width, size.height], [331, 359], `${lang}: the writing screen covers the stage`);
    const targets = await frame.evaluate(() => window.__kana.targets());
    for (const x of targets) assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.w <= 331.5 && x.y + x.h <= 359.5, `${lang}: ${x.id} inside the screen`);
    const box = targets.find((x) => x.id === "box");
    assert.ok(box.w >= 200, `${lang}: the writing box is ${Math.round(box.w)} px wide`);
    /* the film draws every stroke and stops */
    await frame.waitForFunction(() => window.__kana.learn().trace.anim === 3, null, { timeout: 8000 });

    await tapTarget(frame, "go");
    const strokes = await frame.evaluate(() => window.__kana.strokes("ぞ"));
    await drawStroke(frame, strokes[0]);
    s = (await frame.evaluate(() => window.__kana.learn())).trace;
    assert.equal(s.done, 1, `${lang}: the first stroke over the dots counts`);
    await drawStroke(frame, strokes[1].slice().reverse());
    s = (await frame.evaluate(() => window.__kana.learn())).trace;
    assert.equal(s.done, 1, `${lang}: a stroke drawn the wrong way round does not`);
    assert.equal(s.hint, lang === "en" ? "Wrong way: start at the ring" : "反了：从圆圈那头起笔");
    await drawStroke(frame, strokes[1].map((q) => ({ x: q.x + 40, y: q.y + 40 })));
    assert.equal((await frame.evaluate(() => window.__kana.learn())).trace.done, 1, `${lang}: nor one far from its dots`);
    await drawStroke(frame, strokes[1]);
    await drawStroke(frame, strokes[2]);
    let l = await frame.evaluate(() => window.__kana.learn());
    assert.equal(l.phase, "fb", `${lang}: three strokes traced`);
    assert.equal(l.fb.ok, true);

    await tapTarget(frame, "next");
    l = await frame.evaluate(() => window.__kana.learn());
    assert.deepEqual([l.trace.step, l.phase], [2, "ask"], `${lang}: then it is written alone`);
    /* the voicing strokes before the kana: two strokes in the wrong order */
    await drawStroke(frame, strokes[1], 0.7, 4, 6);
    await drawStroke(frame, strokes[0], 0.7, 4, 6);
    await drawStroke(frame, strokes[2], 0.7, 4, 6);
    l = await frame.evaluate(() => window.__kana.learn());
    assert.deepEqual([l.phase, l.fb.ok], ["fb", false], `${lang}: the wrong order is caught`);
    await tapTarget(frame, "next");
    /* smaller and off-centre, but every stroke in order and the right way round */
    for (const st of strokes) await drawStroke(frame, st, 0.7, 4, 6);
    l = await frame.evaluate(() => window.__kana.learn());
    assert.deepEqual([l.phase, l.fb.ok], ["fb", true], `${lang}: written right`);
    const saved = await savedDoc(p, "doc.wr && doc.wr.hira.length === 1");
    assert.equal(saved.v, 4, `${lang}: the save stays v4`);
    assert.deepEqual(saved.wr, { hira: [55], kata: [] }, `${lang}: ぞ is remembered as written`);

    /* the key goes on to the next kana of the table */
    await tapTarget(frame, "next");
    await frame.waitForFunction(() => window.__kana.learn().trace.ch === "だ");
    await tapTarget(frame, "quit");
    await frame.waitForFunction(() => document.body.classList.contains("card"));
    assert.equal(await frame.locator("#kana").textContent(), "だ");
    await frame.locator("#prev").click();
    const rate = await frame.locator("#rate").textContent();
    assert.ok(rate.endsWith(lang === "en" ? " · can write" : " · 会写"), `${lang}: the card says so: ${rate}`);
    assert.deepEqual(errors, [], `${lang}: no page errors`);
  }
});

test("kana-cards: after an answer a tap anywhere goes on, but not one landing straight after the answer; the key stands off the bottom edge", { skip, timeout: 60000 }, async (t) => {
  const { p, frame, errors } = await open(t, "zh");
  await setStage(p, frame, 386, 560);
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await tapTarget(frame, "n0");
  await frame.waitForFunction(() => window.__kana.learn().mode === "lesson");
  /* the intro's key leaves room under it for a thumb */
  const key = (await frame.evaluate(() => window.__kana.targets())).find((x) => x.id === "next");
  assert.ok(560 - (key.y + key.h) >= 30, `the key ends ${Math.round(560 - key.y - key.h)} px above the edge`);
  /* a tap on the empty middle of the screen, off every part */
  const tapEmpty = () => frame.evaluate(() => {
    const c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect(), o = { clientX: r.left + 4, clientY: r.top + 60, bubbles: true, pointerId: 1 };
    c.dispatchEvent(new PointerEvent("pointerdown", o)); c.dispatchEvent(new PointerEvent("pointerup", o));
  });
  for (let i = 0; i < 6; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (s.ex.view === "pick" && s.phase === "ask") break;
    await answerRight(frame);
  }
  const before = await frame.evaluate(() => window.__kana.learn());
  assert.equal(before.ex.view, "pick");
  await answerRight(frame);
  await tapEmpty();
  assert.equal((await frame.evaluate(() => window.__kana.learn())).phase, "fb", "a tap right after the answer is not a second press");
  await new Promise((r) => setTimeout(r, 450));
  await tapEmpty();
  const after = await frame.evaluate(() => window.__kana.learn());
  assert.deepEqual([after.pos, after.phase], [before.pos + 1, "ask"], "a later tap anywhere goes on");
  assert.deepEqual(errors, []);
});

/* a Japanese voice on every machine: a Linux runner has none, so PAD.say answers "unavailable", and after two misses the
   lesson asks by romaji on its own, before the 400 ms after a screen change (kana 2.2) lets a tap count. The voice is
   only listed; QUIET_SPEECH (tests/helpers.mjs) still keeps the machine silent. */
function JA_VOICE() {
  const P = window.SpeechSynthesis && window.SpeechSynthesis.prototype;
  if (!P) return;
  const real = P.getVoices;
  const ja = { name: "Test ja", lang: "ja-JP", voiceURI: "test-ja", localService: true, default: false };
  Object.defineProperty(P, "getVoices", { configurable: true, writable: true, value() {
    const list = real.call(this) || [];
    return list.some((v) => /^ja/i.test(v.lang)) ? list : list.concat([ja]);
  } });
  /* an utterance takes only a real SpeechSynthesisVoice: this one is kept as a plain value */
  const U = window.SpeechSynthesisUtterance && window.SpeechSynthesisUtterance.prototype;
  const store = new WeakMap();
  if (U) Object.defineProperty(U, "voice", { configurable: true, get() { return store.get(this) || null; }, set(v) { store.set(this, v); } });
}

test("kana-cards: a question by ear can be turned off for the session, and it is asked by romaji instead", { skip, timeout: 60000 }, async (t) => {
  const { p, frame, errors } = await open(t, "en", JA_VOICE);
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await tapTarget(frame, "n0");
  await frame.waitForFunction(() => window.__kana.learn().mode === "lesson");
  for (let i = 0; i < 6; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (s.ex.view === "pick" && s.phase === "ask") break;
    await answerRight(frame);
  }
  /* the first lesson asks nothing by ear yet: make this question one, as the course's later lessons do, and draw it */
  await frame.evaluate(() => { const ex = window.__kana.learn().ex; ex.type = "listen"; ex.big = ""; ex.autoSay = true; ex.ask = "askHear"; });
  await setStage(p, frame, 331, 360);
  await setStage(p, frame, 331, 359);
  await tapTarget(frame, "noaudio");
  const s = await frame.evaluate(() => window.__kana.learn());
  assert.equal(s.ex.ask, "askKana", "the question now asks for the kana of a romaji");
  assert.ok(s.ex.big && !s.ex.autoSay, "the card shows the romaji and does not speak");
  assert.equal(await frame.evaluate(() => window.__kana.targets().some((x) => x.id === "noaudio" || x.id === "hear")), false, "nothing to hear any more");
  assert.deepEqual(errors, []);
});

test("kana-cards: A on a lesson's first card goes on, as a tap anywhere does, and never opens the quit box", { skip, timeout: 90000 }, async (t) => {
  const { p, frame, errors } = await open(t, "zh");
  await pickHome(p, frame, 0);
  await frame.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await tapTarget(frame, "n0");
  await frame.waitForFunction(() => window.__kana.learn().mode === "lesson");
  const first = await frame.evaluate(() => ({ pos: window.__kana.learn().pos, view: window.__kana.learn().ex.view }));
  assert.equal(first.view, "intro", "the first lesson opens on a new kana's card");
  /* A waits out the quiet after a screen change, as a tap does */
  await frame.waitForFunction(() => window.__kana.learn().mayTap, null, { timeout: 5000 });
  /* lo-learn lists the "anywhere" target last and the quit key first: A with no corners shown must still go on */
  await pressPad(p, "a");
  await frame.waitForFunction((pos) => window.__kana.learn().pos !== pos, first.pos, { timeout: 5000 });
  assert.equal(await frame.evaluate(() => window.__kana.targets().some((x) => /^dlg/.test(x.id))), false, "no quit box");
  assert.deepEqual(errors, []);
});
