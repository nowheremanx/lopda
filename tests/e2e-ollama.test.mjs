// The Ollama row of 添加线路 (decisions.md section 147) in a real page: finding it, ticking models, what the page says when
// Ollama keeps it out, is not there or has no models, which browsers see the row, and a whole Werewolf game with three
// local models taking the seats in turn. A stand-in answers for http://localhost:11434 as Ollama 0.40.26 does, so a real
// one on the machine running the test is never asked. Needs Playwright, which the repo does not depend on:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-ollama.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";
import { fakeChat } from "../tools/werewolf-ai.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
const MODELS = [["qwen3:4b", 2.5e9, "4.0B", ["completion", "tools"]], ["gemma4:latest", 9.6e9, "12B", ["completion", "vision"]], ["llama3.2:3b", 2e9, "3.2B", ["completion"]],
  ["nomic-embed-text:latest", 3e8, "137M", ["embedding"]], ["glm-5:cloud", 300, "", ["completion"]]];
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15";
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
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); server?.close(); });

/* o: {closed: keeps the page out, gone: nobody there, models, room: how many stay in memory} may change while the page runs */
async function open(t, o = {}, context = {}) {
  const p = await browser.newPage({ viewport: { width: 331, height: 359 }, locale: "zh-CN", ...context }), errors = [], seen = [], memory = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  const talk = fakeChat();
  await p.route("http://localhost:11434/**", async (r) => {
    const q = r.request(), path = new URL(q.url()).pathname;
    if (o.gone) return r.abort("connectionrefused");
    /* Ollama sends a bare 403; Playwright lets one without the header through, so another origin is named here */
    if (o.closed) return r.fulfill({ status: 403, headers: { "access-control-allow-origin": "https://elsewhere.example" }, body: "" });
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" };
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers });
    const json = (v, status = 200) => r.fulfill({ status, headers, contentType: "application/json", body: JSON.stringify(v) });
    if (path === "/api/tags") return json({ models: (o.models || MODELS).map(([model, size, parameter_size, capabilities]) => ({ name: model, model, size, details: { parameter_size }, capabilities })) });
    if (path === "/api/ps") return json({ models: memory.map((model) => ({ model })) });
    const b = JSON.parse(q.postData()), full = /:/.test(b.model) ? b.model : b.model + ":latest";
    seen.push(b);
    if (b.model === o.heavy) return json({ error: "model requires more system memory (18.1 GiB) than is available (9.6 GiB)" }, 500);
    const there = memory.indexOf(full);
    if (there < 0) { memory.push(full); if (memory.length > (o.room || 3)) memory.shift(); }
    const text = /1\+1/.test(b.messages[0].content) ? "2" : (await talk({ messages: b.messages })).text;
    return r.fulfill({ status: 200, headers, contentType: "application/x-ndjson", body: JSON.stringify({ model: b.model, message: { role: "assistant", content: text }, done: false }) + "\n" +
      JSON.stringify({ model: b.model, message: { role: "assistant", content: "" }, done: true, load_duration: there < 0 ? 3.2e9 : 2e6, prompt_eval_count: 100, eval_count: 9 }) + "\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.click("#set-ai-open");
  await p.click("#set-ai-add-open");
  const says = (id, re) => p.waitForFunction(([id, s]) => new RegExp(s).test(document.getElementById(id).textContent), [id, re.source], { timeout: 10000 });
  const fits = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 331), "fits 331 px");
  return { p, o, errors, seen, says, fits };
}
const row = '[data-provider="ollama"]';

test("Ollama: nothing is asked before the row is pressed; ticked models become lines called by their names, loaded once each", { skip, timeout: 60000 }, async (t) => {
  const { p, seen, says, fits, errors } = await open(t, { room: 2 });
  let asked = 0; p.on("request", (r) => { if (r.url().includes("11434")) asked++; });
  await p.waitForTimeout(200);
  assert.equal(asked, 0);
  await p.click(row);
  await says("set-ai-oll-say", /找到 3 个模型.*另有 1 个云端模型没列出来/);
  assert.deepEqual(await p.$$eval("#set-ai-oll-list li", (l) => l.map((x) => x.dataset.model + " " + x.querySelector("small").textContent)), ["qwen3:4b 4.0B", "gemma4 12B · 能看图", "llama3.2:3b 3.2B"]);
  assert.equal(await p.isDisabled("#set-ai-oll-go"), true, "nothing is ticked for the player");
  for (const m of ["qwen3:4b", "gemma4", "llama3.2:3b"]) await p.click(`[data-model="${m}"]`);
  await p.click('[data-model="llama3.2:3b"]'); await p.click('[data-model="llama3.2:3b"]');
  await fits();
  assert.equal(await p.innerText("#set-ai-oll-go"), "接上 3 个");
  await p.click("#set-ai-oll-go");
  await says("set-ai-oll-note", /内存里同时只留得下 2 个.*最多 3.2 秒左右/);
  assert.match(await p.innerText('[data-model="gemma4"] small'), /通了，载入用了 3.2 秒/);
  assert.equal(await p.isHidden("#set-ai-oll-go"), true, "all of them are connected");
  await fits();
  assert.deepEqual(seen.map((b) => [b.model, b.options.num_ctx, b.think, b.truncate]), [["qwen3:4b", 8192, false, false], ["gemma4", 8192, false, false], ["llama3.2:3b", 8192, false, false]]);
  const lines = await p.evaluate(() => LP.ai.apps.lines());
  assert.deepEqual(lines.map((l) => [l.name, l.model, l.pictures]), [["qwen3:4b", "qwen3:4b", "no"], ["gemma4", "gemma4", "yes"], ["llama3.2:3b", "llama3.2:3b", "no"]]);
  /* one line's page: the model, and neither an address nor a key to fill in */
  await p.click("#set-ai-oll-back"); await p.click("#set-ai-add-back");
  assert.match(await p.locator("#set-ai-lines li small").first().innerText(), /^Ollama · 正常/);
  await p.locator("#set-ai-lines li .set-ai-name").first().click();
  assert.deepEqual([await p.innerText("#set-ai-line-title"), await p.isHidden("#set-ai-key-row"), await p.isHidden("#set-ai-url-row")], ["qwen3:4b", true, true]);
  await p.click("#set-ai-model-pick");
  await p.locator("#set-ai-model-list li", { hasText: "llama3.2" }).waitFor();
  assert.equal(await p.locator("#set-ai-model-list li", { hasText: /embed|cloud/ }).count(), 0);
  /* a line is called by its model, so one model never has two */
  await p.locator("#set-ai-model-list li", { hasText: "llama3.2" }).click();
  await p.click("#set-ai-save");
  await says("set-ai-line-state", /llama3\.2:3b 已经有一条线路了/);
  assert.deepEqual(await p.evaluate(() => LP.ai.apps.lines().map((l) => l.name)), ["qwen3:4b", "gemma4", "llama3.2:3b"]);
  assert.deepEqual(errors, []);
});

test("Ollama: one that is too big says so and stays a line; the rest go on", { skip, timeout: 60000 }, async (t) => {
  const { p, says } = await open(t, { heavy: "gemma4" });
  await p.click(row); await says("set-ai-oll-say", /找到 3/);
  for (const m of ["gemma4", "llama3.2:3b"]) await p.click(`[data-model="${m}"]`);
  await p.click("#set-ai-oll-go");
  await p.locator('[data-model="llama3.2:3b"] small', { hasText: "通了" }).waitFor();
  assert.doesNotMatch(await p.innerText("#set-ai-ollama"), /狼人杀/, "the system's settings speak for no app");
  assert.match(await p.innerText('[data-model="gemma4"] small'), /内存装不下 gemma4/);
  assert.match(await p.innerText('[data-model="llama3.2:3b"] small'), /通了/);
});

test("Ollama: kept out, not running, no models: each says the next step, and coming back to the window looks again", { skip, timeout: 60000 }, async (t) => {
  const { p, o, says, fits } = await open(t, { closed: true });
  await p.click(row);
  await says("set-ai-oll-say", /找到 Ollama 了，它还不让这个网页用/);
  assert.match(await p.innerText("#set-ai-oll-cmd"), /OLLAMA_ORIGINS/);
  assert.ok((await p.textContent("#set-ai-oll-cmd")).includes(base));
  await fits();
  o.closed = false; o.gone = true;
  await p.click("#set-ai-oll-again");
  await says("set-ai-oll-say", /没找到 Ollama/);
  assert.equal(await p.isHidden("#set-ai-oll-copy"), true);
  o.gone = false; o.models = [MODELS[3]];
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await says("set-ai-oll-say", /还没有能聊天的模型/);
  assert.match(await p.innerText("#set-ai-oll-cmd"), /^ollama pull /);
  o.models = MODELS;
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await says("set-ai-oll-say", /找到 3 个模型/);
  assert.equal(await p.isHidden("#set-ai-oll-cmd"), true);
});

test("Ollama: a phone has no row; Safari has one where it can connect (http://localhost)", { skip, timeout: 60000 }, async (t) => {
  const phone = await open(t, {}, { userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36" });
  assert.equal(await phone.p.locator(row).count(), 0);
  const mac = await open(t, {}, { userAgent: SAFARI });
  assert.equal(await mac.p.locator(row).getAttribute("aria-disabled"), null);
});

test("Werewolf with three local models in turn: a whole game, every seat on its own model, votes grouped by model", { skip, timeout: 120000 }, async (t) => {
  const { p, seen, says, errors } = await open(t, { room: 1 }, { viewport: { width: 390, height: 844 } });
  await p.click(row); await says("set-ai-oll-say", /找到 3/);
  for (const m of ["qwen3:4b", "gemma4", "llama3.2:3b"]) await p.click(`[data-model="${m}"]`);
  await p.click("#set-ai-oll-go"); await says("set-ai-oll-note", /只留得下 1 个/);
  seen.length = 0;
  const html = await readFile(join(ROOT, "registry/apps/werewolf/index.html"), "utf8");
  await p.evaluate((html) => LP.runApp({ id: "werewolf", name: "狼人杀", version: "t", spec: "lopda/1", permissions: ["ai"], html }), html);
  const app = p.frameLocator("#run-frame"), cover = app.locator("#cover[data-acts]");
  const pick = async (act) => {
    await cover.waitFor();
    const i = (await cover.getAttribute("data-acts")).split(" ").indexOf(act);
    assert.ok(i >= 0, act);
    await cover.evaluate((el, i) => {
      const key = (key, code) => { for (const type of ["keydown", "keyup"]) el.ownerDocument.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true })); };
      for (let k = 0; k < 9; k++) key("ArrowLeft", "ArrowLeft");
      for (let k = 0; k < i; k++) key("ArrowRight", "ArrowRight");
      key("x", "KeyX");
    }, i);
  };
  const ticked = () => app.locator("#lineList button").evaluateAll((l) => l.map((b) => b.getAttribute("aria-checked") + " " + b.textContent));
  await app.locator("#lineList button").nth(2).waitFor({ state: "attached" });
  await pick("lines");
  assert.deepEqual(await ticked(), ["true qwen3:4b默认", "false gemma4", "false llama3.2:3b"], "one line until the player ticks more");
  await app.locator("#lineList button").nth(0).click();
  assert.match((await ticked())[0], /^true/, "one at least stays");
  await app.locator("#lineList button").nth(1).click(); await app.locator("#lineList button").nth(2).click();
  assert.ok((await ticked()).every((x) => /^true/.test(x)));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/lines.png" });
  await app.locator("#linesBack").click();
  await pick("watch");
  await app.locator('[data-v="start"]').click();
  await p.locator("button:visible", { hasText: "允许" }).first().click();
  const kinds = () => seen.map((b) => b.model);
  for (let k = 0; k < 200 && seen.length < 20; k++) await p.waitForTimeout(250);
  assert.ok(seen.length >= 20, "the game goes on: " + seen.length);
  assert.deepEqual([...new Set(kinds())].sort(), ["gemma4", "llama3.2:3b", "qwen3:4b"]);
  await app.locator("#log .hd", { hasText: "· gemma4" }).first().waitFor();
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/table.png" });
  assert.ok(seen.every((b) => b.truncate === false && b.options.num_ctx >= 8192));
  /* the first vote: six seats asked at once, two a model: each model answers both before the next is loaded */
  const votes = seen.filter((b) => /Vote to put one player out/.test(b.messages[b.messages.length - 1].content)).slice(0, 6).map((b) => b.model);
  assert.ok(votes.length >= 4, "a vote was held");
  assert.equal(votes.filter((m, i) => i && m !== votes[i - 1]).length, new Set(votes).size - 1, votes.join(" "));
  assert.deepEqual(errors, []);
});
