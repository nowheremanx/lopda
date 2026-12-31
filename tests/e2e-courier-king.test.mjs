// 单王 on the handheld itself: an app with "keys" in its manifest takes a keyboard and a controller with no chin pad on the
// screen and no click into the app first, and a mouse has to slide the slider to the end. Needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-courier-king.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm" };
let server, base, browser;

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
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials", "--autoplay-policy=no-user-gesture-required"] });
});
after(async () => { await browser?.close(); server?.close(); });

/* the runtime with one controller the test holds: window.__pad(i, down) */
async function open(t) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  t.after(() => context.close());
  await context.addInitScript(() => {
    if (window !== top) return;
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    const gp = { index: 0, id: "Test Pad", mapping: "standard", connected: true, buttons, axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [gp];
    window.__pad = (i, down) => { buttons[i].pressed = down; buttons[i].value = down ? 1 : 0; };
  });
  const p = await context.newPage();
  await p.goto(`${base}/runtime/?app=courier-king`);
  await p.click("#file-ok");           // it can ask for street maps since 0.18.0, so the store asks once before it installs
  await p.waitForFunction(() => { const f = document.getElementById("run-frame"); return f && !document.getElementById("v-run").hidden; });
  let f = null;
  for (let i = 0; i < 100 && !f; i++) {
    for (const x of p.frames()) if (x !== p.mainFrame() && await x.evaluate(() => typeof S !== "undefined" && S && S.phase === "title" && !!titleMenu).catch(() => false)) f = x;
    if (!f) await p.waitForTimeout(100);
  }
  assert.ok(f, "the game is on its first screen");
  /* the cover: one press goes on to the street */
  await p.waitForFunction(() => window.LP.padOn()); for (let i = 0; i < 20 && await f.evaluate(() => S.phase) === "title"; i++) { await p.keyboard.press("x"); await p.waitForTimeout(150); }
  await f.waitForFunction(() => S.phase === "ready", null, { timeout: 8000 });
  assert.equal(await p.evaluate(() => document.getElementById("gamepad").hidden), true, "no chin pad");
  return { p, f, phase: (want) => f.waitForFunction((w) => S.phase === w, want, { timeout: 8000 }) };
}

test("a keyboard plays it with no click into the game, and HOME takes the keys away again", { skip }, async (t) => {
  const { p, f, phase } = await open(t);
  await p.keyboard.press("ArrowRight"); await phase("ride");
  await p.keyboard.down("x"); await f.waitForFunction(() => S.run.me.braking); await p.keyboard.up("x"); await f.waitForFunction(() => !S.run.me.braking);
  await p.keyboard.press("Enter"); await phase("rest");
  await p.keyboard.press("x"); await phase("ride");
  await p.evaluate(() => window.LP.show("home"));
  assert.equal(await p.evaluate(() => window.LP.padOn()), false);
});

test("an app that an older runtime stored without its keys gets them back from the store's list", { skip }, async (t) => {
  const { p } = await open(t);
  await p.evaluate(async () => {
    const ref = LP.S.refs.apps.doc("courier-king"), d = (await ref.get()).data(); delete d.keys; await ref.set(d);
    LP.S.apps.find((a) => a.id === "courier-king").keys = false; LP.show("home");
  });
  await p.goto(`${base}/runtime/?app=courier-king&again`);
  await p.waitForFunction(() => window.LP && LP.padOn());
  await p.waitForTimeout(1500); await p.keyboard.press("x"); await p.waitForTimeout(500); await p.keyboard.press("ArrowRight");
  let ride = false; for (let i = 0; i < 40 && !ride; i++) { for (const x of p.frames()) ride = ride || await x.evaluate(() => typeof S !== "undefined" && S && S.phase === "ride").catch(() => false); await p.waitForTimeout(100); }
  assert.ok(ride);
});

test("the installed apps read after the store's list get what the list knows too", { skip }, async (t) => {
  const { p } = await open(t);
  await p.waitForFunction(() => LP.S.registry);
  await p.evaluate(async () => {
    LP.show("home");
    const ref = LP.S.refs.apps.doc("courier-king"), d = (await ref.get()).data(); delete d.keys; await ref.set(d);
    LP.refresh("apps");
  });
  await p.waitForFunction(async () => LP.S.apps.find((a) => a.id === "courier-king").keys === true && (await LP.S.refs.apps.doc("courier-king").get()).data().keys === true, null, { timeout: 8000 });
});

test("a controller plays it too", { skip }, async (t) => {
  const { p, f, phase } = await open(t);
  const tap = async (i) => { await p.evaluate((n) => window.__pad(n, true), i); await p.waitForTimeout(80); await p.evaluate((n) => window.__pad(n, false), i); await p.waitForTimeout(80); };
  await p.waitForTimeout(700);
  await tap(0); await phase("ride");
  await p.evaluate(() => window.__pad(1, true)); await f.waitForFunction(() => S.run.me.braking); await p.evaluate(() => window.__pad(1, false));
  await tap(9); await phase("rest");
});

test("a click does not start it; a slide to the end does", { skip }, async (t) => {
  const { p, f, phase } = await open(t);
  const box = await p.locator("#run-frame").boundingBox();
  const at = await f.evaluate(() => { const s = game.stage; return { x: (s.x + 30) * s.k, y: (s.y + 195) * s.k, k: s.k }; });
  await p.mouse.click(box.x + at.x, box.y + at.y); await p.waitForTimeout(800);
  assert.equal(await f.evaluate(() => S.phase), "ready");
  await p.mouse.move(box.x + at.x, box.y + at.y); await p.mouse.down();
  await p.mouse.move(box.x + at.x + 104 * at.k, box.y + at.y, { steps: 12 }); await phase("ride"); await p.mouse.up();
});

test("去别处骑: from the cover to a city on the game's own map, the handheld's small card, and back to a street that was made on the spot; the story's save stays", { skip, timeout: 120000 }, async (t) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, locale: "zh-CN", serviceWorkers: "block" }); t.after(() => context.close());
  const p = await context.newPage(), errors = [], away = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("request", (q) => { if (!q.url().startsWith(base) && /^http/.test(q.url())) away.push(q.url()); });
  await p.goto(`${base}/runtime/?app=courier-king`);
  await p.click("#file-ok");           // it can ask for street maps since 0.18.0, so the store asks once before it installs
  let f = null;
  for (let i = 0; i < 100 && !f; i++) { for (const x of p.frames()) if (x !== p.mainFrame() && await x.evaluate(() => typeof S !== "undefined" && S && S.phase === "title" && !!titleMenu && !!titleMenu.box(1)).catch(() => false)) f = x; if (!f) await p.waitForTimeout(100); }
  assert.ok(f, "the cover has its second door");
  /* the map's host is not asked: a made-up city stands in for what runtime/streets.js would have read */
  await p.addScriptTag({ url: `${base}/sdk/dev-streets.js` });
  await p.evaluate(() => { const c = fakeCities().old; window.LopdaStreets.load = async (o) => ({ v: 1, name: o.name, reach: 1600, credit: "x", lakes: [], green: [], letters: {}, ...c }); });
  const frame = await p.locator("#run-frame").boundingBox(), tap = async (x, y) => { await p.touchscreen.tap(frame.x + x, frame.y + y); };
  const door = await f.evaluate(() => titleMenu.box(1)); await tap(door.x + door.w / 2, door.y + door.h / 2); await f.waitForFunction(() => S.phase === "away");
  await p.waitForFunction(() => LP.S.runMenu.items.some((i) => i.id === "cover"), null, { timeout: 8000 });          // the way back to the cover stands in the runtime's menu
  const story = await f.evaluate(() => JSON.stringify(SAVE)), key = await f.evaluate(() => { const s = game.stage, q = TRIP.spots.guomao; return [(s.x + q[0]) * s.k, (s.y + q[1]) * s.k]; });
  assert.equal(await f.evaluate(() => TRIP.U.mode), "map"); await p.waitForTimeout(150); await tap(key[0], key[1]);
  await f.waitForFunction(() => TRIP.U.spot === "guomao"); await p.waitForTimeout(150); assert.equal(await f.evaluate(() => TRIP.U.mode), "map", "the first tap only says the name"); assert.equal(await p.locator("#place-pick:not([hidden])").count(), 0); await tap(key[0], key[1]);
  await p.locator("#place-pick.small:not([hidden])").waitFor(); assert.equal(await p.locator("#file-ask").count(), 0, "one question"); assert.match(await p.locator("#place-pick").innerText(), /北京国贸/); await p.waitForTimeout(450); await p.click("#place-pick .sk-a");
  await f.waitForFunction(() => TRIP.U.mode === "make"); await f.waitForFunction(() => S.phase === "ready" && !!S.trip, null, { timeout: 90000 });
  assert.equal(await f.evaluate(() => S.trip.name), "北京国贸"); assert.equal(await f.evaluate(() => JSON.stringify(SAVE)), story);
  await p.keyboard.press("ArrowRight"); await f.waitForFunction(() => S.phase === "ride", null, { timeout: 8000 });
  assert.deepEqual(away, []); assert.deepEqual(errors, []);
});

test("a controller picks a city on the map, answers the handheld's card and comes back to the map on a no", { skip }, async (t) => {
  const { p, f, phase } = await open(t);
  const tap = async (i) => { await p.evaluate((n) => window.__pad(n, true), i); await p.waitForTimeout(80); await p.evaluate((n) => window.__pad(n, false), i); await p.waitForTimeout(120); };
  await p.waitForTimeout(500); await f.evaluate(() => TRIP.open()); await phase("away"); assert.equal(await f.evaluate(() => TRIP.U.mode), "map");
  await tap(12); await tap(15); const spot = await f.evaluate(() => TRIP.U.spot), names = await p.evaluate(() => LP.placePick.list()); assert.ok(names.some((n) => n.id === spot), spot);
  await tap(0); await p.locator("#place-pick.small:not([hidden])").waitFor(); assert.ok((await p.locator("#place-pick").innerText()).includes(names.find((n) => n.id === spot).name));
  await p.waitForTimeout(450); await tap(1); await p.locator("#place-pick").waitFor({ state: "hidden" }); await f.waitForFunction(() => TRIP.U.mode === "map"); assert.equal(await f.evaluate(() => S.phase), "away", "the B that closed the card did not leave the map");
});
