// A store app that says in its manifest that it sends personal things ("aiSends", SPEC.md 6.12, decisions.md section 156), with
// sdk/examples/ai-diary: nothing leaves before the player has read the app's words and picked a line; the app cannot name another
// line or see the others; no AI and a yes taken back hold; new words ask again; removing the app forgets the pick. The lines are
// fakes that write down every request. Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-ai-sends.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium, goHome, read, readJSON } from "./helpers.mjs";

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
const L2 = { id: "l2", provider: "openrouter", n: 1, key: "sk-or-2222", model: "a/b", visionModel: "", on: true, added: 2 };
const MANIFEST = readJSON("sdk/examples/ai-diary/manifest.json"), CODE = read("sdk/examples/ai-diary/index.html");
const ENTRY = { ...MANIFEST, path: "../sdk/examples/ai-diary/index.html", sha256: createHash("sha256").update(CODE).digest("hex"), bytes: CODE.length };

/* asks from here again and again until ok() resolves to something true. Not p.waitForFunction with an async function: that takes
   the promise itself for a yes and returns at once (issue #723) */
async function until(what, ok, ms = 10000) {
  for (const end = Date.now() + ms; !(await ok());) {
    assert.ok(Date.now() < end, "still waiting: " + what);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/* store: the registry lists the example as a store app; reply(): what a line answers, after an await if it returns a promise */
async function phone(t, { lines = [L1, L2], lang = "zh", w = 375, h = 587, store = null, reply = () => "接住了。" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, locale: lang === "en" ? "en-US" : "zh-CN", serviceWorkers: "block" });
  t.after(() => ctx.close());
  const asked = [], errors = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    asked.push({ host: new URL(r.request().url()).hostname, body: r.request().postData() || "" });
    const text = await reply(asked.length);
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ choices: [{ delta: { content: text } }] }) + "\n\ndata: [DONE]\n\n" }).catch(() => {});
  });
  if (store) await ctx.route(/registry\/index\.json/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ spec: "lopda/1", apps: [store.entry] }) }));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  await p.evaluate((d) => LP.S.db.doc("data/users/local/ai").set(d), { v: 2, next: 9, lines, def: "l1", use: {} });
  const f = p.frameLocator("#run-frame"), sheet = p.locator("#ai-pick:not([hidden])");
  const example = async () => { await p.goto(base + "/runtime/?example=ai-diary", { waitUntil: "load" }); await f.locator("#line", { hasText: "→" }).waitFor(); };
  const pick = async (row) => { await sheet.waitFor(); await p.waitForTimeout(600); await p.click(`#ai-pick [data-row="${row}"]`); await sheet.waitFor({ state: "detached" }).catch(() => {}); };
  /* PAD.ai as the app has it */
  const pad = (fn) => p.frames().find((x) => x.parentFrame()).evaluate(fn);
  const use = () => p.evaluate(() => LP.S.db.doc("data/users/local/ai").get().then((s) => (s.data().use || {})["app:ai-diary"] || null));
  return { p, f, sheet, asked, errors, example, pick, pad, use };
}
const answered = (f, text) => f.locator("#answer", { hasText: text }).waitFor();

test("nothing leaves until the player has read the app's words and picked; then only that line, and the app sees no other", { skip, timeout: 90000 }, async (t) => {
  const { p, f, sheet, asked, errors, example, pick, pad, use } = await phone(t);
  await example();
  assert.equal(await f.locator("#line").innerText(), "AI 线路：还没选 →");
  assert.deepEqual(await pad(() => PAD.ai.lines()), [], "it does not hear of lines the player has not picked for it");
  assert.equal((await pad(() => PAD.ai.status())).state, "ask");
  await f.locator("#day").fill("腰有点酸");
  await f.locator("#ask").click();
  await sheet.waitFor();
  const words = await sheet.innerText();
  for (const s of ["今天一句用哪条线路？", ...Object.values(MANIFEST.aiSends.zh), "作者写的，掌机没法核对", "api.deepseek.com", "openrouter.ai", "不用 AI"]) assert.ok(words.includes(s), s);
  assert.equal(await sheet.locator("li.on").count(), 0, "nothing is picked for the player");
  /* leaving it is a no, and not one that is remembered */
  await p.locator("#ai-pick .softkeys button").last().waitFor();
  await p.keyboard.press("Escape");
  await answered(f, "好，没有发。");
  assert.deepEqual([asked.length, await use()], [0, null]);
  /* its own keys do not reach through the sheet, and it cannot open a second question over it */
  await f.locator("#ask").click();
  await pick("l2");
  await answered(f, "接住了。");
  assert.deepEqual(asked.map((a) => a.host), ["openrouter.ai"]);
  assert.match(asked[0].body, /腰有点酸/);
  assert.equal(await f.locator("#line").innerText(), "发给 OpenRouter →");
  await until("the picked line is stored", async () => ((await use()) || {}).line === "l2");
  await f.locator("#ask").click();
  await p.waitForFunction(() => true);
  for (let i = 0; i < 50 && asked.length < 2; i++) await p.waitForTimeout(50);
  assert.deepEqual([asked.length, asked[1].host, await p.locator("#ai-pick").isHidden()], [2, "openrouter.ai", true], "asked once");
  /* the app cannot go round it */
  const say = (line) => pad(`PAD.ai.chat({messages: [{role: "user", content: "x"}], line: ${JSON.stringify(line)}}).then((r) => r.text, (e) => e.code)`);
  assert.equal(await say("l1"), "noline");
  assert.equal(await say("l2"), "接住了。");
  assert.deepEqual((await pad(() => PAD.ai.lines())).map((l) => [l.id, l.def]), [["l2", true]]);
  assert.ok(asked.every((a) => a.host === "openrouter.ai"));
  /* the line goes: no other stands in, the next press asks */
  await p.evaluate(() => { const st = LP.ai._test.state().st; LopdaAiLines.setOn(st, "l2", false); });
  assert.equal((await pad(() => PAD.ai.status())).state, "ask");
  const n = asked.length;
  await f.locator("#ask").click();
  await sheet.waitFor();
  assert.match(await sheet.innerText(), /用不了了/);
  assert.equal(asked.length, n);
  assert.deepEqual(errors, []);
});

test("no AI holds until the player changes it from the app's row; a yes taken back stops the call that is out", { skip, timeout: 90000 }, async (t) => {
  let go; const wait = new Promise((r) => { go = r; });
  t.after(() => go("late"));
  const { p, f, sheet, asked, errors, example, pick, pad, use } = await phone(t, { reply: () => wait });
  await example();
  await f.locator("#line").click();
  await pick("off");
  await f.locator("#line", { hasText: "不用 AI" }).waitFor();
  assert.equal(await pad(() => PAD.ai.chat({ messages: [{ role: "user", content: "x" }] }).catch((e) => e.code)), "off", "and no sheet for a call");
  assert.ok(await p.locator("#ai-pick").isHidden());
  await until("no AI is stored before the page loads again", async () => ((await use()) || {}).off === true);
  await example();
  assert.equal(await f.locator("#line").innerText(), "AI 线路：不用 AI →", "kept");
  await f.locator("#line").click();
  await pick("l1");
  await f.locator("#line", { hasText: "DeepSeek" }).waitFor();
  assert.equal(asked.length, 0);
  await f.locator("#day").fill("今天很好");
  await f.locator("#ask").click();
  for (let i = 0; i < 60 && !asked.length; i++) await p.waitForTimeout(50);
  assert.equal(asked.length, 1);
  assert.equal(await p.evaluate(() => LP.ai.allow("app:ai-diary", "")), true);
  await answered(f, "没问成");
  await until("the yes taken back is stored", async () => ((await use()) || {}).off === true);
  await p.waitForTimeout(2500);
  assert.equal(asked.length, 1, "no other try goes out");
  assert.deepEqual(errors, []);
});

test("installed from the store: Settings lists it, new words ask again, its switch and the sheet agree, removing it forgets", { skip, timeout: 120000 }, async (t) => {
  const store = { entry: ENTRY }, { p, f, sheet, asked, errors, pick, pad, use } = await phone(t, { store });
  const install = async () => { await p.evaluate(() => LP.builtins.find((b) => b.id === "store").open()); await p.locator("#store-list .store-item", { hasText: "今天一句" }).locator(".btn").click(); };
  await p.reload(); await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.registry);
  await install();
  await p.click("#file-ok");
  await p.waitForFunction(() => LP.S.apps.some((a) => a.id === "ai-diary" && a.aiSends));
  const setting = async () => { await p.evaluate(() => LP.openAiSettings()); return p.locator('#set-ai-use-links [data-use="app:ai-diary"]'); };
  let row = await setting();
  assert.match(await row.innerText(), /今天一句\s*还没选/);
  await row.click();
  await pick("l1");
  assert.match(await (await setting()).innerText(), /DeepSeek/);
  const run = async () => { await goHome(p); await p.evaluate(() => LP.runApp(LP.S.apps.find((a) => a.id === "ai-diary"))); await f.locator("#line", { hasText: "→" }).waitFor(); };
  await run();
  await f.locator("#day").fill("一句");
  await f.locator("#ask").click();
  await sheet.waitFor({ state: "detached", timeout: 500 }).catch(() => {});
  await answered(f, "接住了。");
  assert.equal(asked.length, 1, "picked in Settings, no question again");
  /* its switch under usage: off is off, and a line picked on the sheet turns it on */
  await goHome(p);
  await p.evaluate(() => { LP.openAiSettings(); document.getElementById("set-ai-usage-open").click(); });
  await p.locator("#set-ai-usage-apps li", { hasText: "今天一句" }).click();
  await p.click("#set-ai-app-on");
  assert.match(await (await setting()).innerText(), /不用 AI/);
  await (await setting()).click();
  await pick("l2");
  assert.match(await (await setting()).innerText(), /OpenRouter/);
  /* allow() only queues its writes (LP.put: the lines' document and the budgets'), so a reload waits until both have landed */
  await until("the line is picked, not off, and both are stored", async () => {
    const u = await use(), b = await p.evaluate(() => LP.S.db.doc("data/users/local/ai-apps").get().then((s) => s.data()));
    return u && u.line === "l2" && !u.off && !((b && b.apps || {})["ai-diary"] || {}).off;
  });
  /* the author says something else now: same code, so nothing to update, and still a new question */
  store.entry = { ...ENTRY, aiSends: { ...ENTRY.aiSends, zh: { ...ENTRY.aiSends.zh, out: "你写的这一句，还有昨天那句。" } } };
  await p.reload(); await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded && LP.S.apps.some((a) => a.aiSends && /昨天/.test(a.aiSends.zh.out)));
  await run();
  assert.equal((await pad(() => PAD.ai.status())).state, "ask");
  await f.locator("#ask").click();
  await sheet.waitFor();
  assert.match(await sheet.innerText(), /改了说明[\s\S]*还有昨天那句/);
  assert.equal(asked.length, 1);
  await pick("l2");
  await answered(f, "接住了。");
  assert.equal(asked[1].host, "openrouter.ai");
  await p.click("#run-more"); await p.click("#run-del"); await p.click("#run-del-wrap .btn:not(.ghost)");
  await until("the pick is forgotten", async () => (await use()) === null);
  assert.deepEqual(errors, []);
});

test("no line yet: a press leads over the sheet to Settings and back into the app", { skip, timeout: 60000 }, async (t) => {
  const { p, f, sheet, asked, errors, example, pick } = await phone(t, { lines: [] });
  await example();
  await f.locator("#day").fill("一句"); await p.waitForTimeout(500);
  await f.locator("#ask").click();
  await sheet.waitFor(); await p.waitForTimeout(600);
  await p.click('#ai-pick [data-row="go"]');
  await p.locator("#v-set-ai").waitFor();
  await p.evaluate((l) => { const st = LP.ai._test.state().st; st.lines.push(l); st.def = l.id; }, L1);
  await p.click("#set-ai-back");
  await f.locator("#line", { hasText: "还没选" }).waitFor();
  assert.ok(await p.locator("#ai-pick").isHidden(), "it waits to be asked for");
  await f.locator("#day").fill("一句");
  await f.locator("#ask").click();
  await pick("l1");
  await answered(f, "接住了。");
  assert.equal(asked.length, 1);
  assert.deepEqual(errors, []);
});

test("an app's sheet fits the smallest screen in both languages, and works by keys", { skip, timeout: 60000 }, async (t) => {
  for (const lang of ["zh", "en"]) {
    const { p, f, sheet, errors, example, use } = await phone(t, { lang });
    await example();
    await f.locator("#line").click();
    await sheet.waitFor(); await p.waitForTimeout(600);
    assert.deepEqual(await p.evaluate(() => {
      const bad = [], host = document.getElementById("ai-pick"), body = host.querySelector(".ai-pick-body");
      if (body.scrollWidth > body.clientWidth) bad.push("scrolls sideways");
      if (host.querySelector(".softkeys").getBoundingClientRect().bottom > host.getBoundingClientRect().bottom + 0.5) bad.push("the keys are cut off");
      for (const e of host.querySelectorAll("p, li, small")) { let b = e; while (getComputedStyle(b).backgroundColor === "rgba(0, 0, 0, 0)") b = b.parentElement; if (getComputedStyle(e).color === getComputedStyle(b).backgroundColor) bad.push("cannot be seen: " + e.textContent); }
      return bad;
    }), [], lang);
    /* the focus was in the app's frame: the keys come to the sheet all the same */
    for (let i = 0; i < 6 && !(await sheet.locator("li.on").count()); i++) await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    await sheet.waitFor({ state: "detached" }).catch(() => {});
    for (let i = 0; i < 20 && !(await use()); i++) await p.waitForTimeout(50);
    assert.equal((await use()).line, "l1", lang);
    assert.deepEqual(errors, []);
  }
});

test("dev harness: the select stands in for the sheet, and its words go to the log", { skip, timeout: 60000 }, async (t) => {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  t.after(() => ctx.close());
  const p = await ctx.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${base}/sdk/dev.html?app=sdk/examples/ai-diary&lang=en`, { waitUntil: "load" });
  const f = p.frameLocator("iframe");
  await f.locator("#line", { hasText: "not picked" }).waitFor();
  await f.locator("#day").fill("rain");
  await p.selectOption("#aipickans", "");
  await f.locator("#ask").click();
  await answered(f, "nothing was sent");
  assert.match(await p.locator("#log").innerText(), /Sent: the line you wrote, word for word\./);
  await p.selectOption("#aipickans", "ready");
  await f.locator("#ask").click();
  await answered(f, "(fake AI)");
  await f.locator("#line", { hasText: "Fake A" }).waitFor();
  await p.selectOption("#aipickans", "off");
  await f.locator("#line").click();
  await f.locator("#line", { hasText: "no AI" }).waitFor();
  assert.deepEqual(errors, []);
});
