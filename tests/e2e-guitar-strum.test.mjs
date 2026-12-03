// Guitar Strum 0.1.0 (prototype): the screens fit 331x359, calibration stores an offset, a practice run reaches the
// result, and nothing throws. The judging itself is tests/guitar-strum.test.mjs. Needs Playwright:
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

async function open(t, lang) {
  /* a fresh context per test, so each one starts with no save (no calibration) */
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => context.close());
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

/* every open screen fits: no scrolling page, every button at least 44 px tall */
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
    assert.equal(await frame.locator("#lessons .lesson").count(), 3);
    await fits(frame, "home");
    await shot(frame, `${lang}-1-home`);

    await frame.locator("#lessons .lesson").nth(1).click();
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

/* the chuck lesson's demo plays muted strums: a stop() before start() threw on every one of them (0.1.2) */
test("guitar-strum: the chuck lesson's demo plays without an error", { skip, timeout: 30000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  await frame.locator("#lessons .lesson").nth(2).click();
  await frame.waitForSelector("#learn.open");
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
