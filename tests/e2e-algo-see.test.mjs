// 算法看得见 / Seeing Algorithms (registry/apps/algo-see) in Chromium: the title, the path, whole lessons played with
// real taps (cards, the running animation, "try it" answered right, a quiz, the finish card and the save), and every
// step of every lesson at the smallest stage and the owner's phone in both languages with no error and every key on
// the screen; one lesson of each new kind from units 3-7 is played by taps too. Needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-algo-see.test.mjs
// SHOTS=<dir> saves a screenshot of every step.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/algo-see";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm" };
let server, base, browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try {
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  if (process.env.SHOTS) await mkdir(process.env.SHOTS, { recursive: true });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(t, lang, size) {
  const context = await browser.newContext({ viewport: { width: 500, height: 900 }, deviceScaleFactor: 3, hasTouch: true });
  t.after(() => context.close());
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`);
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("loaded registry/apps/algo-see"));
  await p.evaluate(({ w, h }) => {
    const s = document.querySelector(".screen");
    s.style.width = w + "px";
    s.style.height = h + "px";
  }, size);
  let frame = null;
  for (let i = 0; i < 60 && !frame; i++) {
    for (const f of p.frames()) {
      if (f === p.mainFrame()) continue;
      try { await f.waitForFunction(() => window.__algo && window.__algo.titleBox(), null, { timeout: 200 }); frame = f; break; } catch {}
    }
    if (!frame) await sleep(100);
  }
  assert.ok(frame, "the app frame loaded");
  await sleep(300);
  return { p, frame, errors };
}

/* tap a target of the canvas screen by its id, as a finger would (the LCD rect to CSS pixels) */
async function tap(frame, id) {
  await sleep(330);      /* the screen ignores a tap in its first 300 ms */
  const hit = await frame.evaluate((id) => {
    const t = window.__algo.targets().find((x) => x.id === id), u = window.__algo.u();
    if (!t) return null;
    const k = u.cssW / u.W;
    return { x: (t.r.x + t.r.w / 2) * k, y: (t.r.y + t.r.h / 2) * k };
  }, id);
  assert.ok(hit, `target ${id} is on the screen (${JSON.stringify(await frame.evaluate(() => window.__algo.targets().map((t) => t.id)))})`);
  await frame.locator("canvas.learn").click({ position: hit });
}
const state = (frame) => frame.evaluate(() => window.__algo.lesson());

async function playLesson(frame, n) {
  const steps = await frame.evaluate((n) => COURSE.LESSONS[n].steps.map((s) => s.t), n);
  for (let k = 0; k < steps.length; k++) {
    const st = await state(frame);
    assert.equal(st.step, k, `lesson ${n} is on step ${k}`);
    if (steps[k] === "play") {
      await sleep(700);
      assert.equal((await state(frame)).i, 0, "the animation waits on its first frame, saying what it will show");
      await tap(frame, "toggle");
      await sleep(1300);
      const moved = await state(frame);
      assert.ok(moved.i > 0, "play starts it, and it runs by itself");
      await tap(frame, "toggle");
      const paused = (await state(frame)).i;
      await sleep(1200);
      assert.equal((await state(frame)).i, paused, "paused stays put");
      await tap(frame, "one");
      await sleep(400);
      assert.equal((await state(frame)).i, paused + 1, "one step");
    }
    if (steps[k] === "try") {
      await tap(frame, "start");
      for (let guard = 0; guard < 200; guard++) {
        const s = await state(frame);
        if (s.phase === "end") break;
        if (s.phase === "ask") await tap(frame, await frame.evaluate(() => window.__algo.right()));
        else await sleep(150);
      }
      assert.equal((await state(frame)).phase, "end", "the questions end");
    }
    if (steps[k] === "quiz") await tap(frame, await frame.evaluate(() => window.__algo.right()));
    await tap(frame, "next");
  }
}

for (const lang of ["zh", "en"]) {
  test(`algo-see (${lang}): title, path, a whole lesson by taps, the finish card and the save`, { skip, timeout: 180000 }, async (t) => {
    const { p, frame, errors } = await open(t, lang, { w: 331, h: 359 });
    assert.equal(await frame.evaluate(() => window.__algo.view()), "title");
    const box = await frame.evaluate(() => window.__algo.titleBox());
    await frame.locator("canvas.lotitle").click({ position: { x: box.x + box.w / 2, y: box.y + box.h / 2 } });
    await frame.waitForFunction(() => window.__algo.view() === "path");
    /* a locked stone does not open; each unit's first one does */
    await tap(frame, "n1");
    assert.equal(await frame.evaluate(() => window.__algo.view()), "path", "lesson 2 waits for lesson 1");
    await tap(frame, "n0");
    assert.equal(await frame.evaluate(() => window.__algo.view()), "lesson");
    await playLesson(frame, 0);
    assert.equal(await frame.evaluate(() => window.__algo.view()), "done");
    const d = await frame.evaluate(() => window.__algo.data());
    assert.deepEqual(d.prog.les, ["algo"]);
    assert.equal(d.right.algo[0], d.right.algo[1], "every answer was right");
    await tap(frame, "next");
    assert.equal(await frame.evaluate(() => window.__algo.view()), "path");
    await sleep(300);
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:algo-see") || "{}")["algo-see-state"]);
    assert.deepEqual(saved.prog.les, ["algo"], "the save holds the lesson");
    const now = (path) => path.units.flatMap((u) => u.lessons).find((l) => l.state === "now").n;
    const states = (path) => path.units.flatMap((u) => u.lessons).map((l) => l.state);
    assert.equal(now(await frame.evaluate(() => window.__algo.path())), 1, "finishing lesson 1 opens lesson 2");

    /* a sort with two-way answers, and merge sort's taps on boxes */
    for (const n of [5, 8]) {
      await frame.evaluate((n) => window.__algo.open(n, 0), n);
      await playLesson(frame, n);
      await tap(frame, "next");
    }
    /* after jumping ahead, the path carries on from the lesson after the one just finished */
    const path = await frame.evaluate(() => window.__algo.path());
    assert.equal(now(path), 9, "the lesson after merge sort comes next");
    assert.equal(states(path)[1], "open", "lesson 2 is still open");
    assert.equal(states(path)[6], "open", "the lesson after bubble sort is open");
    assert.equal(states(path)[7], "lock", "insertion sort still waits for selection sort");
    /* leaving a lesson midway keeps its step */
    await frame.evaluate(() => window.__algo.open(4, 0));
    await tap(frame, "next");
    await frame.evaluate(() => window.__algo.press("back"));
    assert.equal(await frame.evaluate(() => window.__algo.view()), "lesson");
    assert.deepEqual(errors, []);
  });

  /* units 3-7 by taps: a list (tap a node), a stack (yes / no), a hash table (tap a bucket), breadth-first search
     (tap a place), getting dressed (yes / no over pictures) and greedy change (tap a coin) */
  test(`algo-see (${lang}): one lesson of each new kind played by taps`, { skip, timeout: 600000 }, async (t) => {
    const { frame, errors } = await open(t, lang, { w: 331, h: 359 });
    const ids = await frame.evaluate(() => COURSE.LESSONS.map((l) => l.id));
    for (const id of ["list", "stack", "hash", "bfs", "topo", "greedy"]) {
      const n = ids.indexOf(id);
      assert.ok(n > 0, id);
      await frame.evaluate((n) => window.__algo.open(n, 0), n);
      await playLesson(frame, n);
      assert.equal(await frame.evaluate(() => window.__algo.view()), "done", id);
      const d = await frame.evaluate(() => window.__algo.data());
      assert.equal(d.right[id][0], d.right[id][1], `${id}: every answer was right`);
      await tap(frame, "next");
    }
    assert.deepEqual(errors, []);
  });

  for (const size of [{ w: 331, h: 359 }, { w: 346, h: 650 }]) {
    test(`algo-see (${lang} ${size.w}x${size.h}): every step of every lesson draws with its keys on the screen`, { skip, timeout: 600000 }, async (t) => {
      const { frame, errors } = await open(t, lang, size);
      const lessons = await frame.evaluate(() => COURSE.LESSONS.map((l) => l.steps.map((s) => s.t)));
      for (let n = 0; n < lessons.length; n++) for (let k = 0; k < lessons[n].length; k++) {
        await frame.evaluate(([n, k]) => window.__algo.open(n, k), [n, k]);
        if (lessons[n][k] === "try") {
          await frame.evaluate(() => window.__algo.press("start"));
          await frame.waitForFunction(() => window.__algo.lesson().phase === "ask", null, { timeout: 15000 });
        }
        if (lessons[n][k] === "play") await sleep(400);
        const r = await frame.evaluate(() => ({ t: window.__algo.targets(), u: window.__algo.u() }));
        assert.ok(r.t.length > 0, `${n}/${k}: something to tap`);
        for (const x of r.t) {
          if (x.id === "anywhere") continue;
          assert.ok(x.r.x >= 0 && x.r.y >= 0 && x.r.x + x.r.w <= r.u.W + 1 && x.r.y + x.r.h <= r.u.H + 1, `${n}/${k}: ${x.id} inside ${r.u.W}x${r.u.H}`);
          if (!/^c\d+$/.test(x.id)) assert.ok(x.r.h >= 20, `${n}/${k}: ${x.id} is a key a thumb can hit`);
        }
        if (process.env.SHOTS) {
          const el = await frame.frameElement();
          await el.screenshot({ path: join(process.env.SHOTS, `${lang}-${size.w}-${n}-${k}.png`) });
        }
      }
      assert.deepEqual(errors, []);
    });
  }
}
