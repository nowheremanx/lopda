// Android browsers answer a finger held on the chin pad with a menu (print, download, share) unless the page takes the
// contextmenu event. Headless Chromium on a computer sends none for a held touch, so a right click stands in: the same
// event, sent by the browser to whatever is under the point. Skips without Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-long-press.test.mjs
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
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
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
  browser = await launchChromium(pw);
  context = await browser.newContext({ viewport: { width: 412, height: 780 }, serviceWorkers: "block" });
});
after(async () => { await context?.close(); await browser?.close(); server?.close(); });

test("chin pad: a long press opens no browser menu on the cross, a key or a gap between them", { skip, timeout: 60000 }, async (t) => {
  const p = await context.newPage();
  t.after(() => p.close());
  await p.goto(`${base}/runtime/`);
  await p.waitForFunction(() => window.LP && LP.S && LP.S.db && !document.getElementById("v-home").hidden);
  await p.evaluate(() => {
    LP.showPad(true);
    window.__menus = [];
    /* the last to hear it: what the browser goes by */
    window.addEventListener("contextmenu", (e) => __menus.push(e.defaultPrevented));
  });
  /* where to press, as a fraction of the element's box */
  const spots = [
    ["#dpad", 0.5, 0.15], ["#dpad", 0.85, 0.5], ["#dpad", 0.5, 0.85], ["#dpad", 0.15, 0.5],
    ["#dpad", 0.5, 0.5], ["#dpad", 0.05, 0.05],     // the middle of the cross, and a corner outside its arms
    [".pad-mid", 0.02, 0.5],                        // beside START and SELECT
    ['.pk[data-b="a"]', 0.5, 0.5], ['.pk[data-b="b"]', 0.5, 0.5], ['.pk[data-b="start"]', 0.5, 0.5], ['.pk[data-b="select"]', 0.5, 0.5]
  ];
  for (const [sel, fx, fy] of spots) {
    const r = await p.locator(sel).boundingBox();
    await p.evaluate(() => { __menus.length = 0; });
    await p.mouse.click(r.x + r.width * fx, r.y + r.height * fy, { button: "right" });
    assert.deepEqual(await p.evaluate(() => __menus), [true], `${sel} at ${fx}, ${fy}: the browser's menu is stopped`);
  }
});
