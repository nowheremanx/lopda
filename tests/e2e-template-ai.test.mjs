// sdk/template-ai in the dev harness: a whole game against the harness's fake AI, another against a model server on this
// computer (as Ollama answers), and the smallest screen.
// Needs Playwright, which the repo does not depend on, so the test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-template-ai.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
let server, base, browser;
before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    try { res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }); res.end(await readFile(join(ROOT, path))); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(t, query) {
  const p = await browser.newPage({ viewport: { width: 800, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=sdk/template-ai&${query}`, { waitUntil: "load" });
  const f = p.frameLocator("#app");
  await f.locator("#go").waitFor();
  return { p, f, errors };
}
async function say(f, words, key) {
  await f.locator("#words").fill(words);
  if (key) await f.locator("#words").press(key); else await f.locator("#send").click();
  await f.locator("#log .me", { hasText: words.trim() }).last().waitFor();
  await f.locator(".wait").waitFor({ state: "detached" });
}

test("a whole game on the fake AI: its answers have the shape the game asks for", { skip, timeout: 60000 }, async (t) => {
  const { p, f, errors } = await open(t, "lang=en");
  assert.equal(await p.locator("#aibox").isVisible(), true, "the AI box shows for an app that asks for AI");
  await f.getByText("Zhou is played by your own AI").waitFor();
  await f.locator("#go").click();
  for (let i = 0; i < 6 && await f.locator("#talk").isVisible(); i++) await say(f, "sentence " + i, i % 2 ? "Enter" : "");
  await f.getByText(/This game: \d+ AI calls, \d+ tokens/).waitFor();
  const log = await f.locator("#log").innerText();
  assert.match(log, /Zhou: \(fake AI\)/);
  assert.doesNotMatch(log, /slipped/);
  assert.deepEqual(errors, []);
});

test("a model on this computer: found from the link, asked by the game, and a closed door is explained", { skip, timeout: 60000 }, async (t) => {
  const seen = [];
  const model = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; }).on("end", () => {
      const cors = { "access-control-allow-origin": req.headers.origin || "*", "access-control-allow-headers": "content-type" };
      if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
      if (req.method === "GET") { res.writeHead(200, { ...cors, "content-type": "application/json" }); return res.end('{"data":[{"id":"small"},{"id":"qwen3"}]}'); }
      seen.push(JSON.parse(body));
      res.writeHead(200, { ...cors, "content-type": "text/event-stream" });
      const text = '<think>{"trust": 0}</think>{"say": "Cold night.", "trust": 9, "touched": true}';
      res.end("data: " + JSON.stringify({ choices: [{ delta: { content: text } }], usage: { prompt_tokens: 300, completion_tokens: 20 } }) + "\n\ndata: [DONE]\n\n");
    });
  });
  await new Promise((r) => model.listen(0, "127.0.0.1", r));
  t.after(() => { model.closeAllConnections(); model.close(); });
  const { p, f, errors } = await open(t, `lang=en&ai=localhost:${model.address().port}&model=qwen3`);
  await p.locator("#aistate", { hasText: "real answers" }).waitFor();
  await f.locator("#go").click();
  await say(f, "Good evening");
  await say(f, "Are you cold?");
  await say(f, "Do you like cats?");
  await f.getByText("the cat walks out").waitFor();
  await f.getByText("This game: 3 AI calls, 960 tokens.").waitFor();
  assert.equal(seen.length, 3);
  assert.equal(seen[0].model, "qwen3");
  assert.equal(seen[0].reasoning_effort, "none");
  /* a far address is not for this page, and one nobody listens on says so */
  await p.fill("#aiurl", "https://api.example.com/v1");
  await p.click("#aiconnect");
  assert.match(await p.locator("#aihelp").innerText(), /Only a model on this computer/);
  await p.fill("#aiurl", "localhost:9");
  await p.click("#aiconnect");
  await p.locator("#aihelp", { hasText: "nothing answers there" }).waitFor();
  assert.deepEqual(errors, []);
});

test("331 x 473, the smallest screen: nothing sticks out, the talk scrolls, every button is a thumb high", { skip, timeout: 60000 }, async (t) => {
  for (const lang of ["zh", "en"]) {
    const { p, f } = await open(t, "lang=" + lang);
    await p.evaluate(() => { const a = document.getElementById("app"); a.style.width = "331px"; a.style.height = "473px"; });
    const look = () => f.locator("body").evaluate(() => ({ wide: document.documentElement.scrollWidth, tall: document.body.scrollHeight,
      log: document.getElementById("log").clientHeight, low: [...document.querySelectorAll("button,input")].filter((b) => b.offsetParent && b.offsetHeight < 44).length,
      out: [...document.querySelectorAll("button,input,canvas")].filter((b) => b.offsetParent && (b.getBoundingClientRect().right > 331 || b.getBoundingClientRect().bottom > 473)).length }));
    for (const step of ["first", "play"]) {
      if (step === "play") { await f.locator("#go").click(); await say(f, lang === "zh" ? "您好，".repeat(20) : "please ".repeat(11)); }
      const v = await look();
      assert.deepEqual([v.wide <= 331, v.tall <= 473, v.low, v.out], [true, true, 0, 0], lang + " " + step + " " + JSON.stringify(v));
      assert.ok(v.log >= 180, "room to read: " + v.log);
    }
  }
});
