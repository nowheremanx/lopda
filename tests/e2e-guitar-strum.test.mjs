// Guitar Strum 0.2.0: the path (chapters, locked rows, the next level), the screens fit 331x359, calibration stores an
// offset, a practice run reaches the result, a sixteenth level shows two rows of eight, and nothing throws. The judging
// itself is tests/guitar-strum.test.mjs. Needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-guitar-strum.test.mjs
// SHOTS=<dir> also saves a screenshot of each screen.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/guitar-strum";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm" };
let server, base, browser;

/* the teaching order, used only to seed a save far enough to open a level in a test */
const ORDER = ["1-1", "1-2", "1-3", "1-4", "2-1", "2-2", "2-3", "2-4", "2-T", "3-1", "3-2", "3-3",
  "4-1", "4-2", "4-3", "5-1", "5-2", "5-3", "5-T"];
/* a save with a calibration and one star on every level up to (and including) `through` */
function seeded(through) {
  const best = {};
  for (const id of ORDER) {
    best[id] = { stars: 1, bpm: 70 };
    if (id === through) break;
  }
  return { v: 1, cal: { offset: 0.02, spread: 0.02 }, best, metro: { bpm: 72, beats: 4, sub: false } };
}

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
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials", "--autoplay-policy=no-user-gesture-required"] });
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(t, lang, saveData) {
  /* a fresh context per test, so each one starts with no save (no calibration) unless a test seeds one */
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => context.close());
  if (saveData) {
    /* sdk/dev.html keeps PAD storage under "lopda-dev:<app id>" in its own localStorage; the init script runs before
       dev.html's scripts, so the app's PAD.load already sees the seeded save. Sandboxed frames have no storage: skip. */
    await context.addInitScript((save) => {
      try { localStorage.setItem("lopda-dev:guitar-strum", JSON.stringify({ strum: save })); } catch (e) {}
    }, saveData);
  }
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`);
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("loaded registry/apps/guitar-strum"));
  await p.evaluate(() => { const s = document.querySelector(".screen"); s.style.width = "331px"; s.style.height = "359px"; });
  await sleep(150);
  let frame = null;
  for (let i = 0; i < 60 && !frame; i++) {
    for (const f of p.frames()) {
      if (f === p.mainFrame()) continue;
      try { await f.waitForSelector("#lessons .lesson", { timeout: 200 }); frame = f; break; } catch {}
    }
    if (!frame) await sleep(100);
  }
  assert.ok(frame, "the app frame loaded");
  return { p, frame, errors };
}

async function shot(frame, name) {
  if (!process.env.SHOTS) return;
  const el = await frame.frameElement();
  await el.screenshot({ path: join(process.env.SHOTS, name + ".png") });
}

/* every open screen fits: no scrolling page, every visible button at least 31 px tall */
async function fits(frame, what) {
  const r = await frame.evaluate(() => {
    const open = document.querySelector(".screen.open");
    const small = [...open.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 31);
    return { sw: document.documentElement.scrollWidth, w: innerWidth, small: small.length, id: open.id };
  });
  assert.equal(r.sw, r.w, `${what}: no sideways scroll`);
  assert.equal(r.small, 0, `${what}: buttons big enough`);
}

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): calibrate, learn, practise, result at 331x359`, { skip, timeout: 90000 }, async (t) => {
    const { frame, errors } = await open(t, lang);
    assert.equal(await frame.evaluate(() => innerWidth), 331);
    assert.equal(await frame.locator("#lessons .lesson").count(), 19);
    await fits(frame, "home");
    await shot(frame, `${lang}-1-home`);

    /* a fresh save opens 1-1 only, so that is the level to learn */
    await frame.locator("#lessons .lesson").first().click();
    await frame.waitForSelector("#learn.open");
    assert.equal(await frame.locator("#grid .cell").count(), 8);
    await fits(frame, "learn");
    await frame.locator("#demo").click();
    await sleep(2600);
    await shot(frame, `${lang}-2-learn`);
    assert.ok(await frame.locator("#grid .cell.lit").count() <= 1);

    /* no calibration yet: practise goes to calibration first */
    await frame.locator("#go").click();
    await frame.waitForSelector("#cal.open");
    await fits(frame, "calibration");
    await frame.locator("#calgo").click();
    const tapAt = await frame.locator("#caltap").boundingBox();
    await sleep(400 + 80);
    for (let i = 0; i < 8; i++) {
      await frame.page().touchscreen.tap(tapAt.x + tapAt.width / 2, tapAt.y + tapAt.height / 2);
      await sleep(667);
    }
    await shot(frame, `${lang}-3-calibrate`);
    await frame.waitForSelector("#play.open", { timeout: 8000 });
    await fits(frame, "play");

    /* strum through the run with the keys (ArrowDown / ArrowUp / Space): the result screen comes after it */
    const keys = ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowUp", "ArrowDown", "ArrowUp"];
    for (let i = 0; i < 14; i++) { await frame.page().keyboard.press(keys[i % keys.length]); await sleep(420); }
    await shot(frame, `${lang}-4-play`);
    await frame.waitForSelector("#result.open", { timeout: 25000 });
    await fits(frame, "result");
    assert.match(await frame.locator("#stars").textContent(), /^[★☆]{3}$/);
    assert.match(await frame.locator("#debug").textContent(), /ms/);
    await shot(frame, `${lang}-5-result`);
    assert.deepEqual(errors, []);
  });
}

test("guitar-strum: a fresh save opens only 1-1, marked next; a locked row does nothing and the path scrolls", { skip, timeout: 40000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  assert.equal(await frame.locator("#lessons .lesson").count(), 19);
  assert.equal(await frame.locator("#lessons .lesson:not([disabled])").count(), 1, "only one open level");
  const first = frame.locator('#lessons .lesson[data-id="1-1"]');
  assert.match(await first.getAttribute("class"), /\bnext\b/, "1-1 is marked next");
  const locked = frame.locator('#lessons .lesson[data-id="2-1"]');
  assert.match(await locked.getAttribute("class"), /\blocked\b/);
  assert.equal(await locked.isDisabled(), true);
  /* a disabled button ignores even a programmatic click: the path stays, no learn screen opens */
  await locked.evaluate((el) => el.click());
  await sleep(200);
  assert.equal(await frame.locator("#home.open").count(), 1);
  assert.equal(await frame.locator("#learn.open").count(), 0);

  const path = await frame.evaluate(() => {
    const body = document.querySelector("#home .body");
    const hs = [...document.querySelectorAll("#lessons .lesson")].map((b) => b.getBoundingClientRect().height);
    return { scrollH: body.scrollHeight, clientH: body.clientHeight, minH: Math.min(...hs) };
  });
  assert.ok(path.scrollH > path.clientH, "the path scrolls");
  assert.ok(path.minH >= 44, `every row is at least 44 px tall (got ${path.minH})`);
  assert.deepEqual(errors, []);
});

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): 5-1 shows a sixteenth grid in two rows and its practice run reaches the result`, { skip, timeout: 90000 }, async (t) => {
    /* stars through 4-3 open 5-1, the first level of chapter 5 */
    const { frame, errors } = await open(t, lang, seeded("4-3"));
    await frame.waitForFunction(() => {
      const b = document.querySelector('#lessons .lesson[data-id="5-1"]');
      return b && b.classList.contains("next");
    });
    assert.ok(await frame.evaluate(() => document.querySelector("#home .body").scrollTop) > 0, "the path scrolled to the next level");
    await frame.locator('#lessons .lesson[data-id="5-1"]').click();
    await frame.waitForSelector("#learn.open");
    assert.equal(await frame.locator("#grid .cell").count(), 16);
    const rows = await frame.evaluate(() => {
      const tops = [...document.querySelectorAll("#grid .cell")].map((c) => Math.round(c.getBoundingClientRect().top));
      return [...new Set(tops)].length;
    });
    assert.equal(rows, 2, "sixteenths are two rows of eight");
    assert.equal((await frame.locator("#grid .num").allTextContents()).slice(0, 4).join(" "), "1 e & a");
    await fits(frame, "learn 16");
    await shot(frame, `${lang}-7-learn16`);

    /* up to the pass tempo, then one run: 4 bars of sixteenths, no taps, straight to the result */
    for (let i = 0; i < 4; i++) await frame.locator("#faster").click();
    assert.match(await frame.locator("#pass").textContent(), /70/);
    await frame.locator("#go").click();
    await frame.waitForSelector("#play.open");
    await fits(frame, "play 16");
    await frame.waitForSelector("#result.open", { timeout: 45000 });
    await fits(frame, "result 16");
    assert.match(await frame.locator("#stars").textContent(), /^[★☆]{3}$/);
    await shot(frame, `${lang}-8-result16`);
    assert.deepEqual(errors, []);
  });
}

/* the chuck lesson's demo plays muted strums: a stop() before start() threw on every one of them (0.1.2).
   4-2 is now the folk chuck; a starred 4-1 opens it. */
test("guitar-strum: the chuck lesson's demo plays without an error", { skip, timeout: 30000 }, async (t) => {
  const { frame, errors } = await open(t, "zh", seeded("4-1"));
  await frame.locator('#lessons .lesson[data-id="4-2"]').click();
  await frame.waitForSelector("#learn.open");
  assert.equal(await frame.locator("#pass").textContent(), "过关 90 BPM");
  await frame.locator("#demo").click();
  await sleep(5000);
  assert.deepEqual(errors, []);
});

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): the metronome fits 331x359, ticks, steps and keeps its tempo`, { skip, timeout: 40000 }, async (t) => {
    const { frame, errors } = await open(t, lang);
    await frame.locator("#metrobtn").click();
    await frame.waitForSelector("#metro.open");
    await fits(frame, "metronome");
    assert.match(await frame.locator("#mbpm").textContent(), /^72/);
    await frame.locator("#mup").click();
    assert.match(await frame.locator("#mbpm").textContent(), /^73/);
    await frame.locator('#mbeats [data-b="3"]').click();
    assert.equal(await frame.locator("#mdots span").count(), 3);
    await frame.locator("#mgo").click();
    await frame.waitForSelector("#mdots span.lit", { timeout: 4000 });
    await shot(frame, `${lang}-6-metronome`);
    /* every button is inside the frame: nothing cut off at the bottom */
    const low = await frame.evaluate(() => Math.max(...[...document.querySelectorAll("#metro button")].map((b) => b.getBoundingClientRect().bottom)));
    assert.ok(low <= 359, `lowest button at ${low}`);
    await frame.locator("#mgo").click();
    assert.equal(await frame.locator("#mdots span.lit").count(), 0);
    assert.deepEqual(errors, []);
  });
}
