// Guitar Strum 0.3.0: every level open from the start, play along with a real guitar (the grid follows the bar, the
// tempo can change mid-run, Stop ends it), three guitar voices kept in the save, and the optional screen practice with
// its calibration and its result. Every screen fits 331x359 in zh and en. The judging itself is
// tests/guitar-strum.test.mjs. Needs Playwright:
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

/* a save with a calibration only: the screen practice then starts at once, and no stars are needed to open a level */
function calibrated() {
  return { v: 1, cal: { offset: 0.02, spread: 0.02 }, best: {} };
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
  /* a fresh context per test, so each one starts with no save unless a test seeds one */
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

/* every open screen fits the 331x359 frame: no sideways scroll, every button tall enough, and every button outside a
   scrolling body (the top bar and the foot, so nothing is cut off at an edge) inside the frame. The top bar's 32 px
   buttons keep their exception on height, as before. */
async function fits(frame, what) {
  const r = await frame.evaluate(() => {
    const open = document.querySelector(".screen.open");
    const box = open.getBoundingClientRect();
    const vis = [...open.querySelectorAll("button")].filter((b) => b.offsetParent);
    const rect = (b) => b.getBoundingClientRect();
    const small = vis.filter((b) => rect(b).height < 31);
    const out = vis.filter((b) => !b.closest(".body")).filter((b) => {
      const q = rect(b);
      return q.left < -0.5 || q.top < -0.5 || q.right > box.width + 0.5 || q.bottom > box.height + 0.5;
    });
    return { sw: document.documentElement.scrollWidth, w: innerWidth, small: small.length, out: out.length, id: open.id };
  });
  assert.equal(r.sw, r.w, `${what}: no sideways scroll`);
  assert.equal(r.small, 0, `${what}: buttons big enough`);
  assert.equal(r.out, 0, `${what}: buttons inside the frame`);
}

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): calibrate, learn, practise, result at 331x359`, { skip, timeout: 90000 }, async (t) => {
    const { frame, errors } = await open(t, lang);
    assert.equal(await frame.evaluate(() => innerWidth), 331);
    assert.equal(await frame.locator("#lessons .lesson").count(), 19);
    await fits(frame, "home");
    await shot(frame, `${lang}-1-home`);

    /* every level is open, so the first row is just the first level */
    await frame.locator("#lessons .lesson").first().click();
    await frame.waitForSelector("#learn.open");
    assert.equal(await frame.locator("#grid .cell").count(), 8);
    await fits(frame, "learn");
    /* the three foot buttons of 0.3.0: listen, play along (main), on screen */
    assert.equal(await frame.locator("#learn .foot button").count(), 3);
    assert.match(await frame.locator("#along").getAttribute("class"), /\bmain\b/);
    assert.match(await frame.locator("#alongnote").textContent(), lang === "zh" ? /真吉他/ : /your own guitar/);
    await frame.locator("#demo").click();
    await sleep(2600);
    await shot(frame, `${lang}-2-learn`);
    assert.ok(await frame.locator("#grid .cell.lit").count() <= 1);

    /* no calibration yet: the screen practice goes to calibration first */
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
    /* no level opens another now: the foot is Again and +5 BPM, with no Next button */
    assert.equal(await frame.locator("#result .foot button").count(), 2);
    assert.equal(await frame.locator("#nextlvl").count(), 0);
    assert.doesNotMatch(await frame.locator("#passline").textContent(), /解锁|Unlocked/);
    await shot(frame, `${lang}-5-result`);
    assert.deepEqual(errors, []);
  });
}

test("guitar-strum: every row is open, the path opens at the top, and 3-3 opens on a fresh save", { skip, timeout: 40000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  assert.equal(await frame.locator("#lessons .lesson").count(), 19);
  assert.equal(await frame.locator("#lessons .lesson:not([disabled])").count(), 19, "every level is open");
  assert.equal(await frame.locator("#lessons .lesson.locked").count(), 0, "no locked row");
  assert.equal(await frame.locator("#lessons .lesson.next").count(), 0, "no next mark");

  const path = await frame.evaluate(() => {
    const body = document.querySelector("#home .body");
    const hs = [...document.querySelectorAll("#lessons .lesson")].map((b) => b.getBoundingClientRect().height);
    return { scrollH: body.scrollHeight, clientH: body.clientHeight, minH: Math.min(...hs), top: body.scrollTop };
  });
  assert.equal(path.top, 0, "the path opens at the top");
  assert.ok(path.scrollH > path.clientH, "the path scrolls");
  assert.ok(path.minH >= 44, `every row is at least 44 px tall (got ${path.minH})`);

  /* 3-3 is chapter 3 with no star before it: a fresh save is enough */
  await frame.locator('#lessons .lesson[data-id="3-3"]').click();
  await frame.waitForSelector("#learn.open");
  assert.equal((await frame.locator("#lname").textContent()).trim(), "跨小节");
  assert.equal(await frame.locator("#bpm").textContent(), "70");
  await fits(frame, "learn 3-3");
  await frame.locator("#learn .top [data-back]").click();
  await frame.waitForSelector("#home.open");
  assert.equal(await frame.evaluate(() => document.querySelector("#home .body").scrollTop), 0, "home comes back at the top");
  assert.deepEqual(errors, []);
});

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): play along loops, lights the grid, takes a tempo change and stops`, { skip, timeout: 60000 }, async (t) => {
    const { frame, errors } = await open(t, lang);
    const playWord = lang === "zh" ? "跟着弹" : "Play along", stopWord = lang === "zh" ? "停" : "Stop";
    await frame.locator('#lessons .lesson[data-id="1-1"]').click();
    await frame.waitForSelector("#learn.open");
    await fits(frame, "learn along");
    assert.equal((await frame.locator("#along").textContent()).trim(), playWord);

    await frame.locator("#along").click();
    assert.equal((await frame.locator("#along").textContent()).trim(), stopWord, "the button says Stop while it plays");
    /* a bar of clicks comes first (4 s at 60), then the bar sounds and the grid lights its slot */
    await frame.waitForSelector("#grid .cell.lit", { timeout: 10000 });
    assert.equal(await frame.locator("#grid .cell.lit").count(), 1);
    await sleep(2000);
    assert.equal(await frame.locator("#grid .cell.lit").count(), 1, "still lighting 2 s later");
    await shot(frame, `${lang}-6-along`);

    /* the tempo works while it plays: the next bar picks the new one up */
    assert.equal(await frame.locator("#bpm").textContent(), "60");
    await frame.locator("#faster").click();
    assert.equal(await frame.locator("#bpm").textContent(), "65");
    assert.equal((await frame.locator("#along").textContent()).trim(), stopWord);

    await frame.locator("#along").click();
    assert.equal((await frame.locator("#along").textContent()).trim(), playWord);
    await sleep(600);
    assert.equal(await frame.locator("#grid .cell.lit").count(), 0, "no cell lit after stop");
    assert.deepEqual(errors, []);
  });
}

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): 5-1 shows a sixteenth grid in two rows and its practice run reaches the result`, { skip, timeout: 90000 }, async (t) => {
    /* no stars are needed to open 5-1 now; the calibration in the seed lets the screen practice start at once */
    const { frame, errors } = await open(t, lang, calibrated());
    await frame.waitForFunction(() => document.getElementById("calv").textContent.includes("ms"));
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
   4-2 is the folk chuck, open like every level now. */
test("guitar-strum: the chuck lesson's demo plays without an error", { skip, timeout: 30000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  await frame.locator('#lessons .lesson[data-id="4-2"]').click();
  await frame.waitForSelector("#learn.open");
  assert.equal(await frame.locator("#pass").textContent(), "过关 90 BPM");
  await frame.locator("#demo").click();
  await sleep(5000);
  assert.deepEqual(errors, []);
});

for (const lang of ["zh", "en"]) {
  test(`guitar-strum (${lang}): the tone button cycles the three voices and keeps the choice`, { skip, timeout: 40000 }, async (t) => {
    const { p, frame, errors } = await open(t, lang);
    const names = lang === "zh" ? ["钢弦", "尼龙", "电吉他"] : ["Steel", "Nylon", "Electric"];
    const label = async () => (await frame.locator("#tonev").textContent()).trim();
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:guitar-strum") || "{}"));
    await fits(frame, "home tone");
    assert.equal(await label(), names[0], "a fresh save starts on steel");
    for (let i = 1; i <= 3; i++) {
      await frame.locator("#tonebtn").click();
      await sleep(250);
      assert.equal(await label(), names[i % 3], `tap ${i}: the name follows`);
      const s = await store();
      assert.equal(s.strum.tone, i % 3, `tap ${i}: the tone is saved`);
      assert.equal(s.strum.v, 1);
    }
    await shot(frame, `${lang}-9-tone`);
    assert.deepEqual(errors, []);
  });
}

/* an old 0.2.x save: its metronome must survive, its tone must be applied at load, and its stars still show */
test("guitar-strum: an old save's tone loads and its metronome is never written away", { skip, timeout: 40000 }, async (t) => {
  const metro = { bpm: 72, beats: 4, sub: false };
  const { p, frame, errors } = await open(t, "zh", { v: 1, cal: { offset: 0.02, spread: 0.02 },
    best: { "1-1": { stars: 2, bpm: 90 } }, tone: 2, metro });
  await frame.waitForFunction(() => document.getElementById("tonev").textContent === "电吉他");
  assert.match(await frame.locator('#lessons .lesson[data-id="1-1"] .s').textContent(), /★★/);
  await frame.locator("#tonebtn").click();
  await sleep(250);
  const s = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:guitar-strum") || "{}"));
  assert.equal(s.strum.tone, 0);
  assert.deepEqual(s.strum.metro, metro, "the old metronome document stays");
  assert.deepEqual(s.strum.best["1-1"], { stars: 2, bpm: 90 });
  assert.deepEqual(errors, []);
});

/* the swipe direction switch on the calibration screen (0.3.1): it flips the label and is saved */
test("guitar-strum: the swipe direction switch flips and is saved", { skip, timeout: 40000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  await frame.locator("#calbtn").click();
  await frame.waitForSelector("#cal.open");
  assert.match(await frame.locator("#flip").textContent(), /下划/);
  await frame.locator("#flip").click();
  assert.match(await frame.locator("#flip").textContent(), /上划 = 下扫/);
  assert.match(await frame.locator("#padlbl").textContent(), /往上划 = 下扫/);
  await fits(frame, "calibration with the switch");
  const low = await frame.evaluate(() => Math.max(...[...document.querySelectorAll("#cal button")].map((b) => b.getBoundingClientRect().bottom)));
  assert.ok(low <= 359, `lowest button at ${low}`);
  await sleep(500);
  const saved = await frame.page().evaluate(() => Object.entries(localStorage).map(([k, v]) => v).join(" "));
  assert.match(saved, /"flip":true/);
  assert.deepEqual(errors, []);
});
