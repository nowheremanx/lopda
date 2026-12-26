// Odd Word's table in a real page on the smallest screen, 331x359 (sdk/UI.md 1): the vote is a row of keys at the foot, and a
// tap on a face opens that player's page without touching the vote, the words half typed or the place in the talk. The AI
// is sdk/dev.html's fake one, so the rule bots speak. Needs Playwright, which the repo does not depend on, so the test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-odd-word.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/odd-word";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
let server, base, browser, context;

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
  /* without this flag a sandboxed iframe can render blank in headless Chromium, as tests/e2e.test.mjs notes */
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
});
after(async () => { await context?.close(); await browser?.close(); server?.close(); });

/* the cover is a canvas; walk to a choice with the keys */
async function pick(app, act) {
  const cover = app.locator("#cover");
  const i = (await cover.getAttribute("data-acts")).split(" ").indexOf(act);
  assert.ok(i >= 0, act + " is on the menu");
  await cover.evaluate((el, i) => {
    const key = (key, code) => { for (const type of ["keydown", "keyup"]) el.ownerDocument.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true })); };
    for (let k = 0; k < 9; k++) key("ArrowLeft", "ArrowLeft");
    for (let k = 0; k < i; k++) key("ArrowRight", "ArrowRight");
    key("x", "KeyX");
  }, i);
}
const place = (log) => log.evaluate((l) => ({ top: Math.round(l.scrollTop), left: Math.round(l.scrollHeight - l.scrollTop - l.clientHeight), room: l.clientHeight }));

for (const lang of ["zh", "en"]) test(`odd-word (${lang}): the vote is keys at the foot; a face opens that player's page and leaves the vote as it was`, { skip, timeout: 90000 }, async (t) => {
  const p = await context.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 10000 });
  await p.evaluate(() => { const s = document.querySelector(".screen"); s.style.width = "331px"; s.style.height = "359px"; });
  const app = p.frameLocator("#app"), keys = app.locator('#act [data-v^="vote-"]'), input = app.locator("#act input"), log = app.locator("#log");
  await app.locator("#cover[data-acts]").waitFor({ timeout: 10000 });
  await pick(app, "play"); await app.locator("#go").click();
  for (let k = 0; k < 500 && !(await keys.count()); k++) {
    if (await input.count()) {
      await input.fill(lang === "zh" ? "每天都会碰到的东西" : "I see one nearly every day").catch(() => {});
      await app.locator("#act .row button").first().click({ timeout: 1000 }).catch(() => {});
    } else await log.click({ timeout: 1000, position: { x: 150, y: 3 } }).catch(() => {});
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(await keys.count(), 5, "one key for each of the others");
  /* the harness page itself may have scrolled while the talk was tapped; a click below would scroll it back */
  await keys.nth(3).scrollIntoViewIfNeeded();
  const whole = await app.locator("#table").boundingBox(), cast = app.locator("#act .row button");
  for (let k = 0; k < 5; k++) { const r = await keys.nth(k).boundingBox(); assert.ok(r.width >= 44 && r.height >= 44, `key ${k}: ${r.width} x ${r.height}`); assert.ok(r.x >= whole.x && r.x + r.width <= whole.x + whole.width); }
  assert.equal(await keys.locator("span").evaluateAll((l) => l.every((e) => e.scrollWidth <= e.clientWidth + 1)), true, "the names fit");
  assert.ok((await place(log)).room > 110, "room for the talk above");
  assert.ok((await place(log)).left <= 16, "with its last line in view");
  assert.equal(await cast.isDisabled(), true);
  const before = await keys.nth(3).boundingBox();
  await keys.nth(3).click();
  assert.deepEqual(await keys.nth(3).boundingBox(), before, "nothing moves under the finger");
  await input.fill("abc"); await input.evaluate((e) => e.blur());
  const says = await cast.textContent(), was = await place(log);
  /* a face: the page from under the faces down to the foot, its marks one tap each */
  const at = +(await keys.nth(0).getAttribute("data-v")).slice(5), seat = app.locator("#seat" + at), page = app.locator("#whoPage");
  await seat.click(); await page.waitFor({ state: "visible" });
  assert.equal(await app.locator("#foot").evaluate((e) => e.inert), true, "the vote cannot be pressed under it");
  const s = await app.locator("#seats").boundingBox(), b = await page.boundingBox();
  assert.ok(b.y >= s.y + s.height - 1, "the faces stay in sight"); assert.ok(Math.abs(b.y + b.height - whole.y - whole.height) < 1);
  assert.ok((await app.locator("#whoBack").boundingBox()).height >= 44);
  assert.ok((await app.locator("#whoLog").boundingBox()).height > 110, "room for the record");
  const marks = app.locator("#whoMarks button");
  for (let k = 0; k < 4; k++) { const r = await marks.nth(k).boundingBox(); assert.ok(r.width >= 44 && r.height >= 44); }
  assert.equal(await marks.locator("span").evaluateAll((l) => l.every((e) => e.scrollWidth <= e.clientWidth + 1)), true, "their words fit");
  /* the open page's seat has no frame: the frame is yours */
  const frame = (l) => l.evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).outlineStyle].join(" "));
  assert.equal(await frame(seat), "rgb(163, 173, 126) none"); assert.match(await frame(app.locator(".seat.me")), /^rgb\(31, 42, 20\)/);
  await marks.nth(0).click();
  const g = await seat.locator(".guess").boundingBox(), box = await seat.boundingBox();
  assert.ok(g.x >= box.x && g.x + g.width <= box.x + box.width + 1, "the mark sits on the seat");
  await seat.click(); await page.waitFor({ state: "hidden" });
  assert.equal(await input.inputValue(), "abc"); assert.equal(await cast.textContent(), says); assert.deepEqual(await place(log), was, "the talk stands where it stood");
  /* a face in the talk opens a page too, and does not send the talk on */
  await log.locator(".msg .face").last().click(); await page.waitFor({ state: "visible" });
  await app.locator("#whoBack").click(); await page.waitFor({ state: "hidden" });
  await cast.click(); await keys.first().waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
});
