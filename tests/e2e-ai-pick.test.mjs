// The sheet of runtime/apps/aipick.js (decisions.md section 155): 问问 and the pet send what the player wrote, so nothing leaves
// before the player has read what goes and picked a line; no AI is an answer; a line that goes away is asked about again and
// no other line stands in; Settings opens the same sheet; keys, both languages, the smallest screen. The lines are fakes that
// write down every request. Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-ai-pick.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium, goHome } from "./helpers.mjs";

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NOW = new Date(2026, 9, 15, 10, 0);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };
const L1 = { id: "l1", provider: "deepseek", n: 1, key: "sk-deep-1111", model: "", visionModel: "", on: true, added: 1 };
const L2 = { id: "l2", provider: "openrouter", n: 1, key: "sk-or-2222", model: "a/b", visionModel: "", on: true, added: 2 };
const L3 = { id: "l3", provider: "custom", n: 1, key: "sk-r-3333", url: "https://relay.example/v1", model: "m", visionModel: "", on: true, added: 3 };
const doc = (use = {}, lines = [L1, L2, L3]) => ({ v: 2, next: 9, def: "l1", use, lines, key: "", model: "", scoreModel: "" });
const GIFT = JSON.stringify({ base: "bottle", wrap: "ribbon", deco: "star", state: "none", name: "暖瓶", line: "系着丝带的小瓶子。", note: "这个留给你。", where: "旧桥洞", diary: "今天桥洞下面的风小很多。" });

/* a phone with these lines and a named pet whose outing today would ask the AI; asked: every request that left */
async function open(t, ai, { lang = "zh", w = 375, h = 587, sync } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, locale: lang === "en" ? "en-US" : "zh-CN", serviceWorkers: "block" });
  t.after(() => ctx.close());
  const asked = [], errors = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    asked.push({ host: new URL(r.request().url()).hostname, body: r.request().postData() || "" });
    if (sync) await sync();
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ model: "m", choices: [{ delta: { content: GIFT } }] }) + "\n\ndata: [DONE]\n\n" }).catch(() => {});
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.clock.install({ time: NOW });
  await p.goto(`${base}/runtime/?debug`);
  await p.waitForFunction(() => window.LP && LP.S.db);
  await p.evaluate(async ([ai, now]) => {
    const db = LopdaPlatform.db, P = LopdaPet, day = P.dayKey(now, -new Date(now).getTimezoneOffset());
    if (ai) await db.doc("data/users/local/ai").set(ai);
    let s = null;
    for (let k = 0; k < 500 && !s; k++) { const x = P.fresh(now - 5 * 86400000 - k * 1000, P.rng(7)); if (P.aiSouvenirAllowed(x.born, day, 1)) s = x; }
    Object.assign(s, { stage: "baby", name: "芯仔", opened: 2, hunger: 5, joy: 5, care: 1, last: now, lastDay: day, boxSeen: 99, taught: [{ text: "我怕打雷", day }] });
    s.today = { day, shown: null, picked: true, pick: null, used: false, rewarded: false, ai: false, out: null, back: false, snacks: 0, pats: 0, played: 0, burp: false, shelf: false, cared: true };
    await db.doc("data/users/local/pet").set(s);
    await LP.S.refs.notes.doc("d1").set({ body: "10月14日\n腰酸", day: "2026-10-14", created: now, updated: now });
  }, [ai, NOW.getTime()]);
  await boot(p);
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((x) => { LOPDA_DEBUG.setButton(x, true); LOPDA_DEBUG.setButton(x, false); }, b); await sleep(60); } };
  const use = (u) => p.evaluate((u) => LopdaPlatform.db.doc("data/users/local/ai").get().then((s) => (s.data().use || {})[u] || null), u);
  const sheet = () => p.locator("#ai-pick:not([hidden])");
  const enter = async (id) => { await p.evaluate((id) => LP.builtins.find((b) => b.id === id).open(), id); await sleep(100); };
  return { p, asked, errors, key, use, sheet, enter };
}
async function boot(p) {
  await p.reload();
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && document.getElementById("savestate").textContent !== "启动中…");
  await sleep(150);
}
/* the sheet ignores taps for its first half second */
const awake = async (p) => { await p.clock.runFor(700); await sleep(60); };
const outing = async (p) => {
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  for (let i = 0; i < 80; i++) { await p.clock.runFor(500); await sleep(20); if (await p.evaluate(() => { const s = LOPDA_DEBUG.pet.save(); return s.today.back === true && !s.today.outPhase; })) return; }
  assert.fail("the outing never came home");
};
/* nothing sideways, nothing under the soft keys, 44 px rows, words that can be seen */
const looks = (p) => p.evaluate(() => {
  const bad = [], host = document.getElementById("ai-pick"), r = host.getBoundingClientRect(), body = host.querySelector(".ai-pick-body");
  if (body.scrollWidth > body.clientWidth) bad.push("scrolls sideways");
  if (host.querySelector(".softkeys").getBoundingClientRect().bottom > r.bottom + 0.5) bad.push("the keys are cut off");
  for (const li of host.querySelectorAll("li")) if (li.getBoundingClientRect().height < 44) bad.push("a row under 44 px");
  for (const e of host.querySelectorAll("p, li, small")) { let b = e; while (getComputedStyle(b).backgroundColor === "rgba(0, 0, 0, 0)") b = b.parentElement; if (getComputedStyle(e).color === getComputedStyle(b).backgroundColor) bad.push("cannot be seen: " + e.textContent.slice(0, 20)); }
  return bad;
});

test("the pet: nothing goes out on the default line; it asks once, goes out all the same, and sends only down the picked line", { skip, timeout: 90000 }, async (t) => {
  const { p, asked, errors, key, use, sheet, enter } = await open(t, doc());
  /* in the background, before anyone was asked: the ordinary day */
  await p.clock.runFor(40000); await sleep(200);
  assert.equal(asked.length, 0);
  await enter("pet");
  await p.clock.runFor(600);
  await sheet().waitFor();
  assert.match(await sheet().textContent(), /你跟它说的最近三句原话.*不发：笔记、日记/);
  assert.deepEqual(await p.$$eval("#ai-pick li", (l) => l.map((x) => x.getAttribute("data-row"))), ["l1", "l2", "l3", "off"]);
  assert.match(await p.textContent('[data-row="l2"]'), /它再转给跑模型的公司/);
  assert.match(await p.textContent('[data-row="l3"]'), /relay\.example（你自己填的地址）/);
  /* a finger already on its way to the room does not pick a line */
  await p.evaluate(() => document.querySelector('#ai-pick [data-row="l1"]').click());
  assert.equal(await use("pet"), null);
  /* B: not now. It does not come back by itself, and the pet goes out without AI */
  await awake(p);
  await key("b");
  assert.equal(await sheet().count(), 0);
  await p.clock.runFor(2000); await sleep(80);
  assert.equal(await sheet().count(), 0);
  assert.equal((await use("pet")).seen, 1);
  if (await p.evaluate(() => !LOPDA_DEBUG.pet.save().today.back)) await outing(p);
  assert.equal(asked.length, 0, "an ordinary outing, and nothing left the phone");
  await goHome(p); await enter("pet"); await p.clock.runFor(1500);
  assert.equal(await sheet().count(), 0, "asked once");

  /* the menu's row says where it stands and opens the sheet; ▼ reads down to the lines, A takes the marked one */
  await key("start");
  assert.match(await p.textContent('#pet-panel [data-sub="ai"]'), /AI 线路.*还没选/);
  await key("up", "a");
  await sheet().waitFor(); await awake(p);
  for (let i = 0; i < 9 && !(await p.locator('#ai-pick li.on[data-row="l2"]').count()); i++) await key("down");
  await key("a");
  assert.deepEqual(await use("pet"), { line: "l2", model: "", to: "openrouter", told: 1 });
  assert.match(await p.textContent('#pet-panel [data-sub="ai"]'), /OpenRouter/);
  await key("b");
  /* tomorrow's outing goes down that line, and only that one */
  await p.clock.setSystemTime(new Date(2026, 9, 16, 10, 0));
  await p.evaluate(() => { const s = LOPDA_DEBUG.pet.save(); s.today = Object.assign({}, s.today, { ai: false, out: null, back: false, outPhase: "" }); LOPDA_DEBUG.pet.setStats(5, 5); });
  for (let d = 16; d < 28 && !asked.length; d++) {
    await p.clock.setSystemTime(new Date(2026, 9, d, 10, 0)); await p.clock.runFor(1000); await sleep(60);
    await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 5));
    if (await p.evaluate(() => !LOPDA_DEBUG.pet.save().today.back)) await outing(p);
  }
  assert.ok(asked.length > 0, "with a picked line the pet uses it");
  assert.deepEqual([...new Set(asked.map((a) => a.host))], ["openrouter.ai"]);
  assert.match(asked[0].body, /我怕打雷/);
  assert.doesNotMatch(asked[0].body, /腰酸/);
  assert.deepEqual(errors, []);
});

test("the pet: a yes taken back while the request is out stops it; no AI sends nothing and stays an answer", { skip, timeout: 60000 }, async (t) => {
  let free; const gate = new Promise((r) => { free = r; });
  const { p, asked, errors, use, sheet, enter } = await open(t, doc({ pet: { line: "l1", model: "", to: "deepseek", told: 1 } }), { sync: () => gate });
  await enter("pet");
  if (!asked.length) await p.evaluate(() => { if (!LOPDA_DEBUG.pet.save().today.ai) LOPDA_DEBUG.pet.forceOuting(); });
  for (let i = 0; i < 40 && !asked.length; i++) { await p.clock.runFor(250); await sleep(30); }
  assert.equal(asked.length, 1);
  await p.evaluate(() => LP.aiPick.open("pet")); await awake(p);
  await p.locator('[data-row="off"]').click();
  assert.deepEqual(await use("pet"), { line: "", model: "", off: true, told: 1 });
  for (let i = 0; i < 80 && !(await p.evaluate(() => LOPDA_DEBUG.pet.save().today.back)); i++) { await p.clock.runFor(500); await sleep(20); }
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.save().today.back), true, "it came home without the answer");
  free(); await sleep(100);
  assert.equal(asked.length, 1);
  await boot(p); await enter("pet"); await p.clock.runFor(1500);
  assert.equal(await sheet().count(), 0, "no AI is an answer: it is not asked again");
  await p.evaluate(() => { document.querySelector("#pet-keys .sk-start").click(); }); await sleep(80);
  assert.match(await p.textContent('#pet-panel [data-sub="ai"]'), /不用 AI/);
  await p.locator('#pet-panel [data-sub="say"]').click();
  assert.match(await p.textContent("#pet-say-ai"), /现在不发给 AI/);
  assert.deepEqual(errors, []);
});

test("a line picked before counts as a suggestion only; a lost line asks again and no other line stands in", { skip, timeout: 60000 }, async (t) => {
  const { p, asked, errors, key, use, sheet, enter } = await open(t, doc({ pet: { line: "l3", model: "" }, notes: { line: "l3", model: "" } }));
  await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/notes-ai").set({ v: 1, cats: [], ok: { "custom:relay.example": 5, deepseek: 5 } }));
  await boot(p);
  await enter("notes"); await p.click("#notes-ask");
  assert.match(await p.textContent(".nask-to"), /还没选/);
  await p.fill("#nask-q", "腰怎么样？"); await p.press("#nask-q", "Enter");
  await sheet().waitFor(); await awake(p);
  assert.match(await p.textContent('[data-row="l3"]'), /以前选的/);
  assert.equal(asked.length, 0, "an old yes, and a line picked before the words could be read, send nothing");
  await p.locator('[data-row="l3"]').click();
  for (let i = 0; i < 40 && !asked.length; i++) { await p.clock.runFor(100); await sleep(30); }
  assert.equal(asked[0].host, "relay.example");
  /* the fake's answer means nothing to 问问: it asks a few more times and stops */
  const busy = () => p.evaluate(() => !!document.querySelector(".nask-a.run") || document.getElementById("nask-send").textContent !== "问");
  for (let i = 0; i < 150 && (await busy()); i++) { await p.clock.runFor(200); await sleep(30); }
  assert.equal(await busy(), false);
  const n = asked.length;
  /* the address changes in Settings: another receiver */
  await p.evaluate(() => { const st = LP.ai._test.state().st; LopdaAiLines.edit(st, "l3", "k2", "m", undefined, "https://other.example/v1"); });
  assert.equal(await p.evaluate(() => LP.ai.state("notes")), "lost");
  assert.equal(await p.evaluate(() => LP.ai.ask({ use: "notes", messages: [{ role: "user", content: "x" }] }).then(() => "sent", (e) => e.code)), "choose");
  await p.evaluate(() => LP.notesAsk.open()); await key("start");
  assert.match(await p.textContent("#nask-sheet"), /AI 线路.*要重新选/);
  await key("up", "down", "down", "down", "a");
  await sheet().waitFor();
  assert.match(await sheet().textContent(), /原来选的线路用不了了/);
  assert.deepEqual(asked.slice(n).map((a) => a.host + a.body.slice(0, 200)), []);
  /* HOME takes the sheet along */
  await goHome(p);
  assert.equal(await sheet().count(), 0);
  assert.equal((await use("notes")).to, "custom:relay.example");
  assert.deepEqual(errors, []);
});

test("Settings opens the same sheet: arrows, Enter and Escape; no AI shuts 问问 until the player changes their mind", { skip, timeout: 60000 }, async (t) => {
  const { p, asked, errors, use, sheet, enter } = await open(t, doc({}, [L1]));
  await p.evaluate(() => LP.openAiSettings());
  assert.deepEqual(await p.$$eval("#set-ai-use-links li", (l) => l.map((x) => x.textContent)), ["宠物还没选 ›", "问问（记事本）还没选 ›"], "with one line only the two that ask are listed");
  await p.locator('[data-use="notes"]').click();
  await sheet().waitFor(); await awake(p);
  assert.match(await sheet().textContent(), /那些天的笔记也会发/);
  await p.keyboard.press("Escape");
  assert.equal(await sheet().count(), 0);
  assert.equal(await p.evaluate(() => document.getElementById("v-set-ai").hidden), false, "Escape closed the sheet, not the page under it");
  assert.equal(await use("notes"), null);
  await p.locator('[data-use="notes"]').click(); await awake(p);
  for (let i = 0; i < 9 && !(await p.locator('#ai-pick li.on[data-row="off"]').count()); i++) { await p.keyboard.press("ArrowDown"); await sleep(40); }
  await p.keyboard.press("Enter"); await sleep(60);
  assert.equal(await sheet().count(), 0);
  assert.deepEqual(await use("notes"), { line: "", model: "", off: true, told: 1 });
  assert.match(await p.textContent('[data-use="notes"]'), /不用 AI/);
  await enter("notes"); await p.click("#notes-ask");
  assert.match(await p.textContent("#nask-main"), /你选了不用 AI/);
  assert.equal(await p.evaluate(() => document.getElementById("nask-q").disabled), true);
  await p.locator("#nask-main .nask-chip").click(); await awake(p);
  await p.locator('[data-row="l1"]').click();
  assert.equal(await p.evaluate(() => document.getElementById("nask-q").disabled), false);
  assert.match(await p.textContent(".nask-to"), /问的时候发给 DeepSeek/);
  /* the other programs are as they were */
  assert.deepEqual(await p.evaluate(() => ["scripts", "studio", "score", "apps"].map((u) => LP.ai.line(u).id)), ["l1", "l1", "l1", "l1"]);
  assert.equal(asked.length, 0);
  assert.deepEqual(errors, []);
});

test("no line yet: the pet does not ask, the sheet leads to Settings and comes back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, sheet, enter } = await open(t, null);
  await enter("pet"); await p.clock.runFor(1500);
  assert.equal(await sheet().count(), 0);
  await p.evaluate(() => { document.querySelector("#pet-keys .sk-start").click(); }); await sleep(80);
  assert.equal(await p.locator('#pet-panel [data-sub="ai"]').count(), 0, "no row for someone without a line");
  await p.locator('#pet-panel [data-sub="say"]').click();
  await p.locator("#pet-say-ai").click(); await awake(p);
  assert.deepEqual(await p.$$eval("#ai-pick li", (l) => l.map((x) => x.getAttribute("data-row"))), ["go", "off"]);
  await p.locator('[data-row="go"]').click();
  await p.locator("#v-set-ai:not([hidden])").waitFor();
  await p.evaluate(() => { const st = LP.ai._test.state().st; LopdaAiLines.add(st, "deepseek", "sk-x"); });
  await p.click("#set-ai-back");
  await p.locator("#v-pet:not([hidden])").waitFor();
  await sheet().waitFor();
  assert.equal(await p.locator('#ai-pick [data-row="l1"]').count(), 1);
  assert.deepEqual(errors, []);
});

test("the sheet and the pet's menu fit the smallest screen and the big one, in both languages", { skip, timeout: 90000 }, async (t) => {
  for (const lang of ["zh", "en"]) for (const [w, h] of [[375, 587], [390, 844]]) {
    const { p, errors, sheet, enter } = await open(t, doc(), { lang, w, h });
    for (const u of ["pet", "notes"]) {
      await enter(u === "pet" ? "pet" : "notes");
      if (u === "notes") await p.click("#notes-ask");
      await p.evaluate((u) => { LP.aiPick.close(); LP.aiPick.open(u); }, u);
      await sheet().waitFor();
      assert.deepEqual(await looks(p), [], `${lang} ${w}x${h} ${u}`);
      await p.evaluate(() => LP.aiPick.close());
    }
    await p.evaluate(() => LP.ai.setSeen("pet"));
    await enter("pet"); await p.evaluate(() => document.querySelector("#pet-keys .sk-start").click()); await sleep(80);
    const cut = await p.evaluate(() => { const b = document.getElementById("pet-panel").getBoundingClientRect(); return [...document.querySelectorAll("#pet-panel .pet-menu")].map((e) => e.getBoundingClientRect()).filter((r) => r.bottom > b.bottom + 0.5 || r.height < 43.5).length; });
    assert.equal(cut, 0, `${lang} ${w}x${h}: five rows, none cut off`);
    assert.deepEqual(errors, []);
  }
});
