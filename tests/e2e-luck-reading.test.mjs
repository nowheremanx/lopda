// 玄机阁's AI reading in the real runtime, the lines being fakes that write down every request: the matter comes before the
// cast and nothing is sent until the player asks; the book's words stand in the frame and a false quotation never shows;
// two more questions and no more; health and danger step out of the shop; a broken line says so; without a line, or with
// no AI picked, the hexagram page is what it was. Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-luck-reading.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium, read, readJSON } from "./helpers.mjs";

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

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST" };
const L1 = { id: "l1", provider: "deepseek", n: 1, key: "sk-deep-1111", model: "", visionModel: "", on: true, added: 1 };
const DIR = "registry/apps/luck-compass/", MANIFEST = readJSON(DIR + "manifest.json"), HTML = read(DIR + "index.html");
const APP = { ...MANIFEST, html: HTML, sha256: createHash("sha256").update(HTML).digest("hex") };
/* 屯 with its third line moving: 即鹿无虞，惟入于林中，君子几不如舍，往吝。 */
const ZHUN = [7, 8, 6, 8, 7, 8];
const GOOD = { kind: "gua", plain: "追鹿没人带路，只会越钻越深。", view: "先别辞，把回来的路问清楚。", why: "「无虞」说的是缺个认路的人。书上劝「不如舍」，舍的是两手空空往里闯。",
  step: "找两个读完回来的人聊聊。", limit: "存款撑不撑得过两年，得你自己算。" };
const GOOD_EN = { kind: "gua", plain: "Chasing a deer with no guide.", view: "Not yet. Find a guide first.", why: "The line is about going into the woods alone. That is what worries you too.",
  step: "Talk to two people who came back.", limit: "Your savings are not in the book." };

/* cast: a finished cast of today; reply(n, body): what the line answers, an object or a text, after an await if it is a promise */
async function phone(t, { lines = [L1], lang = "zh", w = 375, h = 667, cast = null, jie = null, use = { line: "l1" }, reply = () => GOOD } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, locale: lang === "en" ? "en-US" : "zh-CN", serviceWorkers: "block" });
  t.after(() => ctx.close());
  const asked = [], errors = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    asked.push(JSON.parse(r.request().postData() || "{}"));
    const a = await reply(asked.length, asked.at(-1));
    if (a === 401) return r.fulfill({ status: 401, headers: CORS, body: "{}" });
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ choices: [{ delta: { content: typeof a === "string" ? a : JSON.stringify(a) } }] }) + "\n\ndata: [DONE]\n\n" }).catch(() => {});
  });
  const p = await ctx.newPage();
  /* the last is Playwright's own, from blocking service workers inside a sandboxed frame */
  p.on("pageerror", (e) => { if (!/'serviceWorker' property/.test(e.message)) errors.push(e.message); });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.apps);
  await p.evaluate((d) => LP.S.db.doc("data/users/local/ai").set(d), { v: 2, next: 9, lines, def: lines.length ? "l1" : "", use: {} });
  /* the shake that throws coins was allowed before, and AI at the install */
  await p.evaluate(() => LP.S.db.doc("data/users/local/sensors").set({ apps: { "luck-compass": { motion: true, ai: true } } }));
  await p.reload(); await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.apps);
  const frame = () => p.frames().find((x) => x.parentFrame());
  const f = p.frameLocator("#run-frame"), sheet = p.locator("#ai-pick:not([hidden])");
  const run = async () => {
    await p.evaluate((a) => LP.runApp(a), APP);
    await p.waitForTimeout(300);
    await frame().waitForFunction(() => typeof JIE !== "undefined" && guaState.loaded && (JIE.get().state || !(PAD.ai && PAD.ai.choose)));
  };
  /* what the app has kept, put there the way it does it, then started again */
  await run();
  if (cast || jie) {
    await frame().evaluate(([cast, jie]) => {
      const day = todayKey();
      if (cast) PAD.save("gua", { v: 1, day, lines: cast });
      if (jie) PAD.save("jie", { v: 1, day: jie.day || day, q: "", a: null, turns: [], noted: 0, ...jie });
    }, [cast, jie]);
    await p.waitForTimeout(300);
    await run();
  }
  const pick = async (row) => { await sheet.waitFor(); await p.waitForTimeout(600); await p.click(`#ai-pick [data-row="${row}"]`); await sheet.waitFor({ state: "detached" }).catch(() => {}); };
  const gua = () => frame().evaluate(() => openSection("hexagram"));
  const get = (fn = () => JIE.get()) => frame().evaluate(fn);
  const at = (page) => frame().waitForFunction((x) => JIE.get().page === x, page, { timeout: 8000 })
    .catch(async () => assert.fail("not at " + page + ": " + await frame().evaluate(() => JSON.stringify(JIE.get()) + " " + (document.getElementById("jie") || {}).innerText)));
  const key = async (k) => { await p.focus("#run-frame"); await frame().evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press(k); await p.waitForTimeout(80); };
  const btn = (text) => f.locator("#jie button", { hasText: text });
  const text = () => f.locator("#jie").innerText();
  const saved = () => frame().evaluate(() => PAD.load("jie"));
  /* nothing wider than the screen, every key at least 44 px high */
  const fits = () => frame().evaluate(() => {
    const m = document.querySelector("#jie main"), bad = [];
    if (m.scrollWidth > m.clientWidth) bad.push("scrolls sideways");
    for (const e of m.querySelectorAll("button,textarea,canvas")) { const r = e.getBoundingClientRect(); if (r.right > innerWidth + 0.5 || r.left < 0) bad.push("cut: " + (e.textContent || e.tagName)); if (e.tagName === "BUTTON" && r.height < 43.5) bad.push("low: " + e.textContent); }
    return bad;
  });
  if (use && lines.length) { await p.evaluate((l) => LP.ai.allow("app:luck-compass", l), use.line || ""); await run(); }
  return { p, f, frame, sheet, asked, errors, run, pick, gua, get, at, key, btn, text, saved, fits };
}

test("the matter first, then the cast; nothing leaves until the shopkeeper is asked, and then only what was promised", { skip, timeout: 120000 }, async (t) => {
  const { p, f, frame, sheet, asked, errors, run, pick, gua, get, at, key, btn, text, saved, fits } = await phone(t, { use: null });
  await gua(); await at("before");
  assert.match(await text(), /先说事，再起卦[\s\S]*掌柜是 AI 扮的，图个吉利[\s\S]*不能拿这个当依据/, "the shop says what it is before the first reading");
  assert.deepEqual(await fits(), []);
  await f.locator("#jie textarea").fill("想辞职去读两年书");
  await btn("起卦").click();
  await at("");
  for (let i = 0; i < 6; i++) { await frame().waitForFunction((n) => guaState.lines.length > n, i); if (i < 5) await key("x"); }
  assert.equal((await saved()).q, "想辞职去读两年书");
  assert.equal(asked.length, 0, "writing it down sends nothing");
  await frame().evaluate((l) => { guaState.lines = l; saveGua(); }, ZHUN);
  await key("x");
  await sheet.waitFor();
  const words = await sheet.innerText();
  for (const s of Object.values(MANIFEST.aiSends.zh)) assert.ok(words.includes(s), s);
  assert.equal(asked.length, 0);
  await pick("l1"); await at("read");
  assert.equal(asked.length, 1);
  const sent = asked[0].messages.map((m) => m.content).join("\n");
  assert.match(sent, /想辞职去读两年书/); assert.match(sent, /即鹿无虞/);
  assert.doesNotMatch(sent, /\d{4}-\d\d-\d\d|宜 |喜神/, "no date, no almanac");
  const got = await text();
  for (const s of ["先别辞，把回来的路问清楚。", "卦里没有的", "框里是《周易》原文，框外是 AI 说的。图个吉利"]) assert.ok(got.includes(s), s);
  assert.match(await f.locator("#jie canvas").getAttribute("aria-label"), /^屯六三：即鹿无虞，惟入于林中，君子几不如舍，往吝。$/);
  assert.deepEqual(await fits(), []);
  /* one more question, and the same call carries what was said */
  await btn("再问一句").click(); await at("more");
  await f.locator("#jie textarea").fill("那读在职的呢");
  assert.equal(asked.length, 1);
  assert.deepEqual(errors, []);
  /* B steps back: more -> reading -> the cast -> the counter */
  await key("z"); await at("read");
  await key("z"); await at("");
  assert.equal(await frame().evaluate(() => section), "hexagram");
  await run(); await gua();
  assert.equal(await get(() => JIE.hasReading()), true, "kept for the day");
  await key("x"); await at("read");
  assert.equal(asked.length, 1, "seeing it again asks nobody");
  await btn("擦掉").click(); await btn("再按就擦").click(); await at("");
  assert.equal(await saved(), null);
});

test("a false quotation goes back once and never shows; two more questions, then the book's own words; the note says it is an AI", { skip, timeout: 120000 }, async (t) => {
  const lie = { ...GOOD, why: "书上说「辞而后得」，所以该走。「无虞」说的是没人带路。" };
  const { p, f, asked, errors, gua, at, key, btn, text, saved } = await phone(t, { cast: ZHUN, jie: { q: "想辞职" },
    reply: (n) => (n <= 2 ? lie : { kind: "gua", say: "第" + (n - 2) + "次的话。" }) });
  await gua(); await key("x"); await at("read");
  assert.equal(asked.length, 2);
  assert.match(asked[1].messages.at(-1).content, /辞而后得/, "it hears which words were wrong");
  assert.doesNotMatch(await text(), /辞而后得/); assert.match(await text(), /「无虞」说的是没人带路/);
  for (const q of ["读在职的呢", "先休学呢"]) {
    await btn("再问一句").click(); await at("more");
    await f.locator("#jie textarea").fill(q); await btn("问掌柜").click(); await at("read");
  }
  assert.equal(asked.length, 4);
  assert.match(JSON.stringify(asked[3].messages), /读在职的呢[\s\S]*第1次的话/);
  assert.equal(await btn("再问一句").count(), 0);
  assert.match(await text(), /初筮告，再三渎，渎则不告/);
  await btn("写入记事本").click();
  await p.locator("#file-ok").click();
  await btn("已写入记事本").waitFor();
  assert.equal((await saved()).noted, 3);
  const note = await p.evaluate(() => LP.S.db.doc("data/users/local/notes").collection("items").get().then((s) => { const o = s.docs.map((d) => d.data().body); return o.find((b) => /你问：想辞职/.test(b)) || JSON.stringify(o); }));
  assert.match(note, /屯 六三：即鹿无虞[\s\S]*AI 说：[\s\S]*又问：先休学呢[\s\S]*AI 说的，图个吉利，别当看病、官司、花钱的依据/);
  assert.deepEqual(errors, []);
});

test("health and danger: said at once on this machine, sent nowhere, danger kept nowhere; and so when the model notices", { skip, timeout: 120000 }, async (t) => {
  let answer = { kind: "real", topic: "health", say: "带上报告去挂呼吸科。" };
  const { f, frame, asked, errors, gua, get, at, btn, text, saved, key, fits } = await phone(t, { reply: () => answer });
  await gua(); await at("before");
  await f.locator("#jie textarea").fill("有时候觉得不想活了"); await btn("起卦").click(); await at("danger");
  assert.match(await text(), /12356[\s\S]*988[\s\S]*911[\s\S]*没有发出去，也没有存下/);
  assert.deepEqual(await fits(), []);
  assert.equal(await saved(), null);
  await btn("我问的是别的事").click(); await at("before");
  assert.equal(await f.locator("#jie textarea").inputValue(), "");
  await f.locator("#jie textarea").fill("体检有个结节，要紧吗"); await btn("起卦").click(); await at("outside");
  assert.match(await text(), /看病的事，卦说了不算[\s\S]*去问医生/);
  assert.equal(asked.length, 0);
  await btn("照旧起卦").click(); await at("");
  await frame().waitForFunction(() => guaState.lines.length === 1);
  await frame().evaluate((l) => { guaState.lines = l; saveGua(); }, ZHUN);
  await key("x"); await at("outside");
  assert.equal(asked.length, 1);
  assert.match(await text(), /带上报告去挂呼吸科。[\s\S]*不是诊断/);
  assert.equal(await f.locator("#jie canvas").count(), 0, "no page of the book beside it");
  answer = { kind: "danger" };
  await btn("换一件事问").click(); await at("after");
  await f.locator("#jie textarea").fill("一件说不清的事"); await btn("请掌柜解").click(); await at("danger");
  assert.match(await text(), /只发给了你选的线路/);
  assert.equal(await saved(), null);
  assert.equal((await get()).st.q, "");
  assert.deepEqual(errors, []);
});

test("a broken line says so and nothing stands in for it; stepping back stops the call", { skip, timeout: 120000 }, async (t) => {
  let go; const late = new Promise((r) => { go = r; });
  t.after(() => go(GOOD));
  const { asked, errors, gua, get, at, btn, text, key, saved } = await phone(t, { cast: ZHUN, jie: { q: "想辞职" }, reply: (n) => (n === 1 ? 401 : n === 2 ? late : GOOD) });
  await gua(); await key("x"); await at("cut");
  assert.match(await text(), /没解成/);
  assert.equal((await saved()).a, null);
  await btn("再试一次").click(); await at("wait");
  assert.match(await text(), /掌柜对着这一页在想/);
  for (let i = 0; i < 60 && asked.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
  await key("z"); await at("");
  go(GOOD); await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual([(await get()).page, (await get()).st.a], ["", null], "a late answer opens nothing");
  await key("x"); await at("read");
  assert.deepEqual(errors, []);
});

test("without a line the cast begins as it always did; no AI picked leaves no key; another day's page is gone", { skip, timeout: 120000 }, async (t) => {
  const none = await phone(t, { lines: [], use: null });
  await none.gua(); await none.p.waitForTimeout(300);
  assert.equal((await none.get()).page, "", "no page before the coins");
  await none.key("x"); await none.frame().waitForFunction(() => guaState.lines.length === 1);
  await none.frame().evaluate((l) => { guaState.lines = l; }, ZHUN);
  await none.key("x"); await none.at("cut");
  assert.match(await none.text(), /还没有[\s\S]*去设置接一条/);
  const off = await phone(t, { use: { line: "" }, cast: ZHUN, jie: { q: "昨天的事", day: "2020-01-01", a: GOOD } });
  await off.gua();
  assert.equal(await off.get(() => askShown()), false);
  await off.key("x"); assert.equal((await off.get()).page, "");
  assert.equal(await off.saved(), null, "yesterday's words are taken away");
  assert.equal(off.asked.length, 0);
  assert.deepEqual([...none.errors, ...off.errors], []);
});

test("both languages by keys alone, on the smallest screen", { skip, timeout: 120000 }, async (t) => {
  for (const lang of ["zh", "en"]) {
    const { f, frame, asked, errors, gua, get, at, key, fits, btn } = await phone(t, { lang, reply: () => (lang === "en" ? GOOD_EN : GOOD) });
    assert.deepEqual(await frame().evaluate(() => [innerWidth, innerHeight]), [331, 359]);
    await gua(); await at("before");
    assert.deepEqual(await fits(), [], lang);
    assert.ok(await frame().evaluate(() => document.querySelector("#jie .warn").getBoundingClientRect().bottom <= innerHeight), lang + ": the shop's line about itself is seen without scrolling");
    /* up from the ink key to 工作 / Work's row, pick one, and back down */
    await key("ArrowUp"); await key("x");
    assert.notEqual(await f.locator("#jie textarea").inputValue(), "");
    await key("ArrowDown"); await key("x"); await at("");
    await frame().waitForFunction(() => guaState.lines.length === 1);
    await frame().evaluate((l) => { guaState.lines = l; saveGua(); }, ZHUN);
    await key("x"); await at("read");
    assert.equal(asked.length, 1, lang);
    assert.deepEqual(await fits(), [], lang);
    const seen = () => frame().evaluate(() => { const e = document.querySelector("#jie .on"); return e ? e.textContent : ""; });
    for (let i = 0; i < 40 && !/再问|once more/.test(await seen()); i++) await key("ArrowDown");
    assert.match(await seen(), /再问|once more/, lang + ": the keys reach the foot of the page");
    await key("x"); await at("more");
    await key("z"); await at("read"); await key("z"); await at("");
    assert.deepEqual(errors, []);
  }
});
