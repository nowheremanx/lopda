// PAD.streets (SPEC.md 6.14, decisions.md section 165), with sdk/examples/street-peek run as ?example=: nothing leaves the
// phone, and the phone is not asked where it is, until the player has said yes and picked a place on the handheld's own page;
// a no, leaving the page and a bad pair of coordinates send nothing; what does go out is tile numbers only, with no cookie and
// the site's origin as the referrer; the app's plan holds no latitude or longitude, and a pasted spot is not named by its
// numbers. Every request to another site is written down and answered here. Needs Playwright, which the repo does not
// depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-streets.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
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
  browser = await launchChromium(pw);
});
after(async () => { await browser?.close(); server?.close(); });

/* one vector tile with one named street across it: just enough Mapbox Vector Tile for runtime/streets.js */
function uvar(n) { const o = []; while (n >= 128) { o.push((n & 127) | 128); n = Math.floor(n / 128); } o.push(n); return Buffer.from(o); }
const field = (f, b) => Buffer.concat([uvar((f << 3) | 2), uvar(b.length), b]);
const zz = (n) => (n << 1) ^ (n >> 31);
function streetTile() {
  const geom = Buffer.concat([9, zz(400), zz(2048), 10, zz(3296), zz(0)].map(uvar));
  const feature = Buffer.concat([field(2, Buffer.concat([0, 0, 1, 1].map(uvar))), field(4, geom)]);
  const layer = Buffer.concat([field(1, Buffer.from("street_labels")), uvar(5 << 3), uvar(4096), field(3, Buffer.from("kind")), field(3, Buffer.from("name")),
    field(4, field(1, Buffer.from("primary"))), field(4, field(1, Buffer.from("建国路"))), field(2, feature)]);
  return field(3, layer);
}
const TILE = streetTile();
/* where the phone says it is: the test looks for these digits in everything that leaves and in what the app gets */
const HERE = { latitude: 39.90871, longitude: 116.46104 };

async function until(what, ok, ms = 10000) {
  for (const end = Date.now() + ms; !(await ok());) {
    assert.ok(Date.now() < end, "still waiting: " + what);
    await new Promise((r) => setTimeout(r, 50));
  }
}
async function phone(t) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 587 }, hasTouch: true, locale: "zh-CN", serviceWorkers: "block" });
  t.after(() => ctx.close());
  const asked = [], errors = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const q = r.request();
    asked.push({ url: q.url(), headers: await q.allHeaders() });
    if (/^https:\/\/vector\.openstreetmap\.org\//.test(q.url()))
      return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/x-protobuf" }, body: TILE });
    return r.fulfill({ status: 404, body: "" });
  });
  /* the phone's location, counted: the handheld may ask only after 我这里 is pressed */
  await ctx.addInitScript((here) => {
    window.__geo = 0;
    const fake = { getCurrentPosition(ok) { window.__geo++; setTimeout(() => ok({ coords: { latitude: here.latitude, longitude: here.longitude, accuracy: 20 } }), 20); },
      watchPosition() { window.__geo++; return 1; }, clearWatch() {} };
    Object.defineProperty(Navigator.prototype, "geolocation", { get: () => fake, configurable: true });
  }, HERE);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/runtime/?example=street-peek", { waitUntil: "load" });
  const f = p.frameLocator("#run-frame");
  await f.locator("#pick:not([disabled])").waitFor();
  const app = () => p.frames().find((x) => x.parentFrame());
  /* PAD.streets.pick() from the app, its answer kept as text: the plan's JSON, "null" or "ERR <code>" */
  const pick = (o) => app().evaluate((o) => { window.__r = null; PAD.streets.pick(o).then((v) => { window.__r = JSON.stringify(v); }, (e) => { window.__r = "ERR " + e.code; }); }, o || null);
  const answer = async () => { await until("the app's answer", async () => (await app().evaluate(() => window.__r)) !== null); return app().evaluate(() => window.__r); };
  const geo = () => p.evaluate(() => window.__geo);
  const page = p.locator("#place-pick:not([hidden])");
  const row = async (r) => { await page.waitFor(); await p.waitForTimeout(450); await p.click(`#place-pick [data-row="${r}"]`); };
  return { p, f, asked, errors, pick, answer, geo, page, row };
}

test("nothing leaves and the phone is not asked where it is until the player says yes and picks; then tile numbers only", { skip, timeout: 90000 }, async (t) => {
  const { p, asked, errors, pick, answer, geo, page, row } = await phone(t);
  /* the first pick: the runtime's own dialog says what goes and to whom. No: nothing, and the app hears null */
  await pick();
  await p.locator("#file-ask").waitFor();
  assert.match(await p.locator("#file-ask").innerText(), /OpenStreetMap/);
  assert.equal(asked.length, 0, "nothing before the yes"); assert.equal(await geo(), 0);
  await p.click("#file-no");
  assert.equal(await answer(), "null");
  assert.equal(asked.length, 0, "nothing after a no"); assert.equal(await geo(), 0);
  /* yes: the place page, and still nothing goes out while it is only open */
  await pick();
  await p.click("#file-ok");
  await page.waitFor();
  await p.waitForTimeout(600);
  assert.match(await page.innerText(), /OpenStreetMap/, "the page says who gets what");
  assert.equal(asked.length, 0, "an open page sends nothing"); assert.equal(await geo(), 0, "nor asks where the phone is");
  /* a pair of coordinates that does not read sends nothing; leaving the page answers null */
  await row("typed");
  await p.fill("#place-pick input", "not a place");
  await p.press("#place-pick input", "Enter");
  await page.locator(".place-msg").waitFor();
  assert.equal(asked.length, 0, "bad coordinates send nothing");
  await p.click("#place-pick .sk-b");
  assert.equal(await answer(), "null");
  assert.equal(asked.length, 0, "leaving sends nothing"); assert.equal(await geo(), 0);
  /* allowed now: the page opens at once; 我这里 asks the phone, then fetches the tiles round it */
  await pick();
  assert.equal(await p.locator("#file-ask").count(), 0, "asked once per app");
  await row("here");
  const plan = await answer();
  assert.equal(await geo(), 1, "the phone was asked once, after 我这里");
  assert.ok(asked.length > 0, "tiles were asked for");
  for (const a of asked) {
    assert.match(a.url, /^https:\/\/vector\.openstreetmap\.org\/shortbread_v1\/14\/\d+\/\d+\.mvt$/, "only tile numbers: " + a.url);
    assert.ok(!a.headers.cookie, "no cookie");
    assert.ok(!a.headers.referer || a.headers.referer === base + "/", "the referrer is the site's origin at most: " + a.headers.referer);
  }
  assert.ok(!plan.startsWith("ERR"), plan);
  const got = JSON.parse(plan);
  assert.equal(got.name, "我这里");
  assert.ok(got.streets.length > 0);
  for (const digits of ["39.9", "116.4", "39,9", "116,4"]) assert.ok(!plan.includes(digits), "the plan holds no coordinates: " + digits);
  assert.deepEqual(errors, []);
});

test("a pasted spot is fetched and named 贴的坐标, never by its numbers; B stops a fetch that is on its way", { skip, timeout: 90000 }, async (t) => {
  const { p, asked, errors, pick, answer, page, row } = await phone(t);
  await pick();
  await p.click("#file-ok");
  await row("typed");
  await p.fill("#place-pick input", "40.7549, -73.9840");
  await p.press("#place-pick input", "Enter");
  const plan = await answer();
  assert.ok(!plan.startsWith("ERR"), plan);
  assert.equal(JSON.parse(plan).name, "贴的坐标");
  for (const digits of ["40.75", "73.98"]) assert.ok(!plan.includes(digits), "the plan holds no coordinates: " + digits);
  assert.ok(asked.every((a) => /\/14\/\d+\/\d+\.mvt$/.test(a.url)));
  /* a city on a line that never answers: B stops it, the page stays, nothing is handed to the app */
  await p.context().unroute((u) => u.hostname !== "127.0.0.1");
  const hung = [];
  await p.context().route((u) => u.hostname !== "127.0.0.1", (r) => { hung.push(r.request().url()); });
  await pick();
  await row("guomao");
  await until("tiles asked for", async () => hung.length > 0);
  await p.click("#place-pick .sk-b");
  await page.locator(".place-msg", { hasText: "停了" }).waitFor();
  assert.equal(await p.evaluate(() => !!LP.placePick.isOpen()), true, "the page stays after a stop");
  const n = hung.length;
  await p.waitForTimeout(300);
  assert.equal(hung.length, n, "nothing more is asked after the stop");
  await p.click("#place-pick .sk-b");
  assert.equal(await answer(), "null");
  assert.deepEqual(errors, []);
});
