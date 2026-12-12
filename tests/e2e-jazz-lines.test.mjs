// Jazz Lines 0.1.0: the list opens an exercise, the line is drawn on staff and tab and switches between both, tab and
// staff, Play runs the band (the cursor moves) and Stop ends it, B goes back. Every screen fits 331x359 in zh and en.
// The fingering and the band are tests/jazz-lines.test.mjs. Needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-jazz-lines.test.mjs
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

const APP = "registry/apps/jazz-lines";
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
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => context.close());
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`);
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("loaded registry/apps/jazz-lines"));
  await p.evaluate(() => { const s = document.querySelector(".screen"); s.style.width = "331px"; s.style.height = "359px"; });
  await sleep(150);
  let frame = null;
  for (let i = 0; i < 60 && !frame; i++) {
    for (const f of p.frames()) {
      if (f === p.mainFrame()) continue;
      try { await f.waitForSelector("#home.open .row", { timeout: 200 }); frame = f; break; } catch {}
    }
    if (!frame) await sleep(100);
  }
  assert.ok(frame, "the app frame loaded");
  return { p, frame, errors };
}

async function shot(frame, name) {
  if (!process.env.SHOTS) return;
  await (await frame.frameElement()).screenshot({ path: join(process.env.SHOTS, name + ".png") });
}

/* nothing sticks out sideways and every button is at least 44 px tall */
async function fits(frame, what) {
  const bad = await frame.evaluate(() => {
    const out = [], w = document.documentElement.clientWidth;
    document.querySelectorAll(".screen.open button, .screen.open svg").forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width && r.right > w + 0.5) out.push(e.id || e.tagName + " wide");
      if (e.tagName === "BUTTON" && r.height && r.height < 44) out.push(e.id + " short");
    });
    return out;
  });
  assert.deepEqual(bad, [], what);
}

for (const lang of ["zh", "en"]) {
  test(`${lang}: list, exercise, views, play and back`, { skip }, async (t) => {
    const { frame, errors } = await open(t, lang);
    await fits(frame, "home");
    await shot(frame, lang + "-home");
    await frame.locator("#home .row").nth(1).click();
    await frame.waitForSelector("#practice.open #sheet text");
    const tab = await frame.evaluate(() => [...document.querySelectorAll("#sheet text")].map((e) => e.textContent));
    assert.ok(tab.includes("T") && tab.includes("12"), "tab numbers are drawn");
    assert.ok(tab.includes("Dm7") && tab.includes("G7"), "chord names are drawn");
    assert.ok(await frame.locator("#sheet ellipse").count() >= 26, "noteheads are drawn");
    await fits(frame, "practice");
    await shot(frame, lang + "-both");
    await frame.click("#view");
    assert.equal(await frame.locator("#sheet ellipse").count(), 0, "tab only");
    await shot(frame, lang + "-tab");
    await frame.click("#view");
    assert.equal(await frame.evaluate(() => [...document.querySelectorAll("#sheet text")].some((e) => e.textContent === "T")), false, "staff only");
    await shot(frame, lang + "-staff");
    await frame.click("#view");
    await frame.click("#play");
    await frame.waitForFunction(() => [...document.querySelectorAll("#sheet rect")].some((r) => r.getAttribute("visibility") === "visible"), null, { timeout: 5000 });
    await shot(frame, lang + "-playing");
    await frame.click("#play");
    await sleep(100);
    assert.equal(await frame.evaluate(() => [...document.querySelectorAll("#sheet rect")].some((r) => r.getAttribute("visibility") === "visible")), false, "stopped");
    await frame.click("#fast");
    assert.equal(await frame.textContent("#spd"), "110%");
    await frame.click("#pback");
    await frame.waitForSelector("#home.open");
    assert.deepEqual(errors, []);
  });
}
