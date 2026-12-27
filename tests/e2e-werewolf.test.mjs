// Werewolf's talk in a real page: while the reader has scrolled up, nothing new is put on the log and an arrow shows there
// is more; at the end it goes on. The board's page fits the smallest screen, 331x359 (sdk/UI.md 1), level keys and all.
// A replay is used, which asks no AI. Needs Playwright, which the repo does not depend on, so the test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-werewolf.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/werewolf";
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
  /* without this flag a sandboxed iframe can render blank in headless Chromium, as tests/e2e.test.mjs notes */
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
});
after(async () => { await context?.close(); await browser?.close(); server?.close(); });

async function open(t) {
  const p = await context.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=zh`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 10000 });
  await p.evaluate(() => { const s = document.querySelector(".screen"); s.style.width = "331px"; s.style.height = "359px"; });
  const app = p.frameLocator("#app");
  await app.locator("#cover[data-acts]").waitFor({ timeout: 10000 });
  return { p, app, errors };
}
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

test("werewolf: the talk waits for a reader who has scrolled up", { skip, timeout: 90000 }, async (t) => {
  const { app, errors } = await open(t), log = app.locator("#log"), more = app.locator("#more"), hint = app.locator("#hint");
  await pick(app, "show");
  await app.locator('[data-v="show0"]').click();
  await app.locator('[data-v="rp-next"]').waitFor({ timeout: 10000 });
  for (let k = 0; k < 14; k++) await app.locator('[data-v="rp-next"]').click();
  /* to the end, a page at a time */
  for (let k = 0; k < 20 && await more.isVisible(); k++) await more.click();
  await more.waitFor({ state: "hidden" });
  assert.ok((await place(log)).top > 100, "the talk is longer than its window");

  await log.evaluate((l) => { l.scrollTop = 0; });
  await more.waitFor({ state: "visible" });
  const box = await more.boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, "the arrow can be tapped");
  const was = await hint.textContent();
  await new Promise((r) => setTimeout(r, 8000)); /* longer than any line is held */
  assert.equal(await hint.textContent(), was, "nothing new while the reader is further up");
  assert.equal((await place(log)).top, 0, "and the page has not moved");

  for (let k = 0; k < 40 && await more.isVisible(); k++) await more.click();
  assert.ok((await place(log)).left <= 16, "the arrow leads to the end");
  for (let k = 0; k < 60 && await hint.textContent() === was; k++) await new Promise((r) => setTimeout(r, 200));
  assert.notEqual(await hint.textContent(), was, "and there the talk goes on");
  assert.deepEqual(errors, []);
});

test("werewolf: the page before a game fits the smallest screen without scrolling: seats, level and the key that starts", { skip, timeout: 60000 }, async (t) => {
  const { app, errors } = await open(t);
  await pick(app, "watch");
  for (const row of [["n6", "n9", "n12"], ["lv0", "lv1", "lv2"]]) {
    const boxes = [];
    for (const v of row) boxes.push(await app.locator(`#boards [data-v="${v}"]`).boundingBox());
    assert.ok(boxes.every((b) => b.height >= 44 && Math.abs(b.y - boxes[0].y) < 1), "one row, 44 px tall");
  }
  const over = await app.locator("#boards").evaluate((el) => el.scrollHeight - el.clientHeight);
  assert.ok(over <= 0, "nothing below the fold: " + over + " px");
  const wide = await app.locator("#boards").evaluate((el) => [el, ...el.querySelectorAll("button")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
  assert.deepEqual(wide, [], "nothing is cut at the side");
  assert.deepEqual(errors, []);
});

test("werewolf: the page of the games that come with the app fits the smallest screen", { skip, timeout: 60000 }, async (t) => {
  const { app, errors } = await open(t);
  await pick(app, "show");
  for (const v of ["show1", "show0"]) assert.ok((await app.locator(`#boards [data-v="${v}"]`).boundingBox()).height >= 44, "44 px tall");
  const over = await app.locator("#boards").evaluate((el) => [el.scrollHeight - el.clientHeight, ...[...el.querySelectorAll("button")].map((x) => x.scrollWidth - x.clientWidth - 1)]);
  assert.ok(over.every((n) => n <= 0), "nothing cut or below the fold: " + over);
  await app.locator('[data-v="show1"]').click();
  await app.locator('[data-v="rp-next"]').waitFor({ timeout: 10000 });
  assert.equal(await app.locator("#seats .seat").count(), 12);
  assert.deepEqual(errors, []);
});

test("werewolf: after a game export and share are one row, and a tap in the talk picks the line for the picture", { skip, timeout: 60000 }, async (t) => {
  const { app, errors } = await open(t), log = app.locator("#log");
  await pick(app, "show");
  await app.locator('[data-v="show0"]').click();
  await app.locator('[data-v="rp-end"]').waitFor({ timeout: 10000 });
  await app.locator('[data-v="rp-end"]').click();
  await app.locator("#shareBtn").waitFor({ state: "visible", timeout: 10000 });
  await app.locator("#shareBtn").click();
  const [ok, no] = [await app.locator("#pickOk").boundingBox(), await app.locator("#pickNo").boundingBox()];
  assert.ok(ok.height >= 44 && no.height >= 44 && Math.abs(ok.y - no.y) < 1, "two buttons side by side");
  assert.ok((await place(log)).room >= 80, "the talk keeps some room: " + (await place(log)).room);
  const sel = app.locator("#log .pk.sel");
  assert.equal(await sel.count(), 1);
  const seen = await sel.evaluate((e) => { const a = e.getBoundingClientRect(), b = document.getElementById("log").getBoundingClientRect(); return a.top >= b.top - 1 && a.top < b.bottom; });
  assert.ok(seen, "the line picked is in view");
  const was = await sel.textContent(), first = app.locator("#log small.pk").first();
  await first.scrollIntoViewIfNeeded(); await first.click();
  assert.equal(await sel.count(), 1); assert.notEqual(await sel.textContent(), was);
  assert.ok((await first.boundingBox()).height >= 40, "a thought alone can be tapped");
  await app.locator("#pickNo").click();
  assert.equal(await sel.count(), 0);
  assert.equal(await app.locator("#shareBtn").isVisible(), true);
  assert.deepEqual(errors, []);
});

/* the owner, 2026-12-26: a tap on a face for everything that player said and did, and a mark on them */
test("werewolf: a face opens that player's page on the smallest screen, a mark is one tap more, and closing it leaves the talk as it was", { skip, timeout: 90000 }, async (t) => {
  const { app, errors } = await open(t), seat = (i) => app.locator(`#seats .seat[data-seat="${i}"]`), page = app.locator("#whoBox");
  await pick(app, "play");
  await app.locator('#boards [data-v="n12"]').click();
  await app.locator('#boards [data-v="start"]').click();
  const say = app.locator("#say"), any = app.locator("#act .panel button");
  for (let k = 0; k < 400 && !(await say.isVisible()); k++) {
    if (await any.count()) await any.first().click({ timeout: 1000 }).catch(() => {});
    else await app.locator("#log").click({ timeout: 1000 }).catch(() => {});
    if (/赢了|wins?\b/.test(await app.locator("#result").textContent())) await app.locator("#run").click();
    await new Promise((r) => setTimeout(r, 150));
  }
  await say.fill("我觉得三号不对");
  await say.evaluate((e) => e.blur()); /* the phone's keyboard down: with it up the faces make room for the talk */
  const log = app.locator("#log"), was = await place(log);
  /* somebody whose card is not open: not you, no teammate */
  const at = await app.locator("#seats .seat").evaluateAll((s) => s.findIndex((e) => !e.querySelector(".mark")));
  await seat(at).click();
  await page.waitFor({ state: "visible" });
  assert.equal(await say.isVisible() && await app.locator("#foot").evaluate((e) => e.inert), true, "the question cannot be pressed under it");
  const s = await app.locator("#seats").boundingBox(), b = await page.boundingBox(), whole = await app.locator("#table").boundingBox();
  assert.ok(b.y >= s.y + s.height - 1, "the faces stay in sight");
  assert.ok(Math.abs(b.y + b.height - whole.y - whole.height) < 1, "down to the foot");
  assert.ok((await app.locator("#whoBack").boundingBox()).height >= 44);
  const keys = app.locator("#whoMarks button"), n = await keys.count();
  assert.ok(n >= 6);
  for (let k = 0; k < n; k++) { const r = await keys.nth(k).boundingBox(); assert.ok(r.width >= 42 && r.height >= 44, `mark ${k}: ${r.width} x ${r.height}`); assert.ok(r.x >= whole.x && r.x + r.width <= whole.x + whole.width); }
  assert.equal(await keys.locator("span").evaluateAll((l) => l.every((e) => e.scrollWidth <= e.clientWidth + 1)), true, "their words fit");
  assert.ok((await app.locator("#whoLog").boundingBox()).height > 90, "room for the record");
  await keys.nth(1).click();
  const guess = seat(at).locator(".guess"), g = await guess.boundingBox(), box = await seat(at).boundingBox();
  assert.ok(g.x >= box.x && g.x + g.width <= box.x + box.width + 1, "the mark sits on the seat");
  await seat(at).click(); /* the same face closes */
  await page.waitFor({ state: "hidden" });
  assert.equal(await guess.count(), 1, "and the mark stays");
  assert.equal(await say.inputValue(), "我觉得三号不对");
  assert.deepEqual(await place(log), was, "the talk stands where it stood");
  /* a face in the talk opens the same page */
  const f = app.locator("#log .msg .face");
  if (await f.count()) { await f.last().click(); await page.waitFor({ state: "visible" }); await app.locator("#whoBack").click(); await page.waitFor({ state: "hidden" }); }
  assert.deepEqual(errors, []);
});

/* the frame says "you", so whoever's page is open has the name inked instead (the owner, 2026-12-26); and a replay's bar is one line of words */
test("werewolf: in a replay the page's head goes under the faces, which do not move, and the picked face has no frame", { skip, timeout: 60000 }, async (t) => {
  const { app, errors } = await open(t), seat = app.locator('#seats .seat[data-seat="2"]');
  await pick(app, "show");
  await app.locator('[data-v="show0"]').click();
  await app.locator('[data-v="rp-next"]').waitFor({ timeout: 10000 });
  const was = await seat.boundingBox(), look = (e) => { const s = getComputedStyle(e), b = getComputedStyle(e.querySelector("b")); return [s.borderTopColor, s.outlineStyle, b.backgroundColor]; };
  const plain = await seat.evaluate(look);
  await seat.tap();
  await app.locator("#whoBox").waitFor({ state: "visible" });
  assert.deepEqual(await seat.boundingBox(), was);
  const now = await seat.evaluate(look);
  assert.equal(now[0], plain[0], "no frame"); assert.equal(now[1], "none"); assert.equal(now[2], "rgb(31, 42, 20)", "the name inked");
  const s = await app.locator("#seats").boundingBox(), h = await app.locator("#whoBar").boundingBox(), k = await app.locator("#whoBack").boundingBox(), b = await app.locator("#whoBox").boundingBox();
  assert.ok(k.height >= 44 && k.y >= h.y && k.y + k.height <= h.y + h.height + 1);
  assert.ok(h.y >= s.y + s.height - 1 && b.y >= h.y + h.height - 1, "faces, head, record, one under the other");
  await app.locator("#whoBack").click(); await app.locator("#whoBox").waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
});

/* the owner, 2026-12-26: the rules without leaving the game, from the "..." at the top right. In the handheld itself: that menu is the runtime's */
test("werewolf: the handheld's own menu opens the rules over a game, and closing them leaves the talk and the half-typed words as they were", { skip, timeout: 90000 }, async (t) => {
  const p = await context.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/runtime/?app=werewolf`, { waitUntil: "load" });
  await p.getByRole("button", { name: /^(安装|Install)$/ }).click({ timeout: 15000 }); /* it asks for the AI line and files */
  const app = p.frameLocator("#run-frame");
  await app.locator("#cover[data-acts]").waitFor({ timeout: 20000 });
  /* no AI line here, so rule bots hold the other seats */
  await pick(app, "play");
  await app.locator('#boards [data-v="n6"]').click();
  await app.locator('#boards [data-v="start"]').click();
  /* on to your own speech, answering whatever the night or a vote asks, and starting again if you do not live to speak */
  const say = app.locator("#say"), any = app.locator("#act .panel button");
  for (let k = 0; k < 300 && !(await say.isVisible()); k++) {
    if (await any.count()) await any.first().click({ timeout: 1000 }).catch(() => {});
    else await app.locator("#log").click({ timeout: 1000 }).catch(() => {});
    if (/赢了|wins?\b/.test(await app.locator("#result").textContent())) await app.locator("#run").click();
    await new Promise((r) => setTimeout(r, 150));
  }
  await say.fill("我觉得三号不对");
  const log = app.locator("#log"), rules = app.locator("#rulesPage"), was = await place(log), lines = await log.textContent();
  await p.click("#run-more"); await p.click("#run-help");
  await rules.waitFor({ state: "visible" });
  assert.match(await app.locator("#rulesP").textContent(), /^(6 人|Six)/);
  const [r, b] = [await rules.boundingBox(), await p.locator("#run-frame").boundingBox()];
  assert.ok(Math.abs(r.width - b.width) < 6 && Math.abs(r.height - b.height) < 6, "over the whole screen");
  assert.ok((await app.locator("#rulesBack").boundingBox()).height >= 44);
  assert.equal(await say.evaluate((e) => document.activeElement === e), false, "the phone's keyboard goes");
  await app.locator("#rulesBack").click();
  await rules.waitFor({ state: "hidden" });
  assert.equal(await say.inputValue(), "我觉得三号不对");
  assert.equal(await log.textContent(), lines);
  assert.deepEqual(await place(log), was, "the talk stands where it stood");
  assert.equal(await p.locator("#v-run").isVisible(), true);
  assert.deepEqual(errors, []);
});

/* the whole way from the provider's answer to the table: an account with no money left (HTTP 402) is said at the table, and no rule bot
   speaks for the seat (0.10.14). The six cards are open here, so the seat is named by night too. */
test("werewolf on the handheld: a line out of credit stops the game and says so", { skip, timeout: 90000 }, async (t) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "zh-CN", serviceWorkers: "block" });
  t.after(() => ctx.close());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };
  let asked = 0;
  await ctx.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    asked++;
    await r.fulfill({ status: 402, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ error: { message: "Insufficient Balance" } }) });
  });
  const p = await ctx.newPage();
  await p.goto(`${base}/runtime/`, { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.apps);
  await p.evaluate(async () => {
    await LP.S.db.doc("data/users/local/ai").set({ v: 2, next: 2, def: "l1", use: {}, lines: [{ id: "l1", provider: "deepseek", n: 1, key: "sk-test", model: "", on: true, added: 1 }] });
    await LP.S.db.doc("data/users/local/sensors").set({ apps: { werewolf: { ai: true } } });
  });
  await p.reload(); await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.apps);
  const manifest = JSON.parse(await readFile(join(ROOT, APP, "manifest.json"), "utf8")), html = await readFile(join(ROOT, APP, "index.html"), "utf8");
  await p.evaluate((a) => LP.runApp(a), { ...manifest, html, sha256: createHash("sha256").update(html).digest("hex") });
  const app = p.frameLocator("#run-frame"), act = app.locator("#act");
  await app.locator("#cover[data-acts]").waitFor({ timeout: 20000 });
  await pick(app, "watch");
  await app.locator('#boards [data-v="n6"]').click();
  await app.locator('#boards [data-v="start"]').click();
  await act.getByText("的 AI 线路断了（账户余额不足）").waitFor({ timeout: 20000 });
  assert.equal(asked, 1, "no money is not asked for twice, and nobody plays on");
  /* the first werewolf sits out: the other is asked alone, and dropped in its turn */
  await act.locator('[data-v="sitout"]').click();
  await act.getByText("的 AI 线路断了（账户余额不足）").waitFor({ timeout: 20000 });
  assert.equal(asked, 2);
  /* it sits out too: nobody is killed, the night goes on, and the talk says who was not there */
  await act.locator('[data-v="sitout"]').click();
  await app.locator("#log").getByText("断线，这一轮跳过").first().waitFor({ timeout: 20000 });
});
