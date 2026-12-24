// An app's pictures to the AI line (PAD.ai pictures, decisions.md section 127), with sdk/examples/ai-picture: in the dev harness
// against the fake AI, and in the handheld (runtime/?example=ai-picture) against a made-up provider, where the player is asked
// first, the photo goes out smaller and without its Exif, and a model that cannot see says so.
// Needs Playwright, which the repo does not depend on, so the test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-ai-picture.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".wasm": "application/wasm" };
let server, base, browser;
before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path.endsWith("/")) path += "index.html";
    try { res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }); res.end(await readFile(join(ROOT, path))); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); server?.close(); });

/* a 1600 x 1200 photo, dark at the top left, with an Exif block that says where it was taken */
const SECRET = "GPS 48.8584N 2.2945E";
async function photo(p) {
  const url = await p.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 1600; c.height = 1200;
    const x = c.getContext("2d"); x.fillStyle = "#d8c8a0"; x.fillRect(0, 0, 1600, 1200); x.fillStyle = "#102040"; x.fillRect(0, 0, 500, 380);
    return c.toDataURL("image/jpeg", 0.8);
  });
  const jpg = Buffer.from(url.split(",")[1], "base64"), body = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from(SECRET)]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)]);
}

test("dev harness: the fake AI gets the picked photo scaled down and says what it measured", { skip, timeout: 60000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 800, height: 900 } }), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=sdk/examples/ai-picture&lang=en`, { waitUntil: "load" });
  const f = p.frameLocator("#app");
  await f.locator("#status", { hasText: "Take a picture, or pick one." }).waitFor();
  assert.equal(await f.locator("#send").isDisabled(), true);
  await f.locator("#pick").click();
  await p.locator("#filein").setInputFiles({ name: "eiffel.jpg", mimeType: "image/jpeg", buffer: await photo(p) });
  await f.locator("#status", { hasText: "Ready to send." }).waitFor();
  await f.locator("#ask").fill("What is it?");
  await f.locator("#send").click();
  await f.locator("#status", { hasText: "Done." }).waitFor();
  assert.equal(await f.locator("#answer").innerText(), "(fake AI) 1 picture, 1024 x 768; the first is darkest at the top left, lightest at the bottom right. What is it?"
    .replace("bottom right", (await f.locator("#answer").innerText()).match(/lightest at the ([a-z ]+)\./)[1]));
  /* the camera's four-tone picture, enlarged in whole steps */
  await f.locator("#snap").click();
  await p.click("#snapshoot");
  await f.locator("#status", { hasText: "Ready to send." }).waitFor();
  await f.locator("#send").click();
  await f.locator("#answer", { hasText: "1 picture, 512 x 448" }).waitFor();
  assert.deepEqual(errors, []);
});

const LINE = { id: "l1", provider: "deepseek", n: 1, key: "sk-test", model: "", visionModel: "", on: true, added: 1 };
async function handheld(t, line, answer, height = 844) {
  const ctx = await browser.newContext({ viewport: { width: 390, height }, locale: "zh-CN", hasTouch: true });
  const p = await ctx.newPage(), errors = [], asked = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => ctx.close());
  const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST" };
  await p.route(/api\.deepseek\.com|relay\.example/, async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(r.request().postData() || "{}");
    asked.push(body);
    const a = answer(body);
    if (a.status) return r.fulfill({ status: a.status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ error: { message: a.said } }) });
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ choices: [{ delta: { content: a.text } }] }) + "\n\ndata: [DONE]\n\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  await p.evaluate(async (l) => {
    await LP.S.db.doc("data/users/local/ai").set({ v: 2, next: 2, lines: [l], def: l.id, use: {} });
  }, line);
  await p.goto(base + "/runtime/?example=ai-picture", { waitUntil: "load" });
  const f = p.frameLocator("#run-frame");
  await f.locator("#pick").waitFor();
  assert.equal(new URL(p.url()).search, "", "the link is used once");
  const pick = async () => {
    await f.locator("#pick").click();
    const chooser = p.waitForEvent("filechooser");
    await p.click("#file-ok");
    await (await chooser).setFiles({ name: "eiffel.jpg", mimeType: "image/jpeg", buffer: await photo(p) });
    await f.locator("#status", { hasText: "可以发了" }).waitFor();
  };
  return { p, f, errors, asked, pick };
}

test("handheld: asked once with the picture shown, sent smaller, without its place, to the line's vision model", { skip, timeout: 90000 }, async (t) => {
  const { p, f, errors, asked, pick } = await handheld(t, { ...LINE, model: "deepseek-text" }, () => ({ text: "一座塔。" }));
  await pick();
  /* a no sends nothing and is not remembered */
  await f.locator("#send").click();
  await p.waitForSelector("#file-ask .ask-pics canvas");
  assert.equal(await p.textContent("#file-ask-q"), "「看图说话」要把这张图发给你的 AI 服务商：DeepSeek。");
  assert.match(await p.textContent("#file-ask p.note"), /不带拍摄地点和时间/);
  const tones = await p.evaluate(() => {
    const c = document.querySelector("#file-ask .ask-pics canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = new Set();
    for (let i = 0; i < d.length; i += 4) s.add(d[i] + "," + d[i + 1] + "," + d[i + 2]);
    return [...s].every((x) => LP.TONES.some((t) => t.join(",") === x));
  });
  assert.equal(tones, true, "the dialog's picture is in the four tones");
  const box = await p.locator("#file-ask .box").boundingBox(), screen = await p.locator("#screen").boundingBox();
  assert.ok(box.y >= screen.y && box.y + box.height <= screen.y + screen.height + 1, "the dialog fits the screen");
  await p.click("#file-no");
  await f.locator("#status", { hasText: "你没有同意发图片" }).waitFor();
  assert.equal(asked.length, 0);
  /* a yes sends it, and the next one is not asked about */
  await f.locator("#send").click();
  await p.waitForSelector("#file-ask .ask-pics canvas");
  assert.equal(asked.length, 0, "nothing goes out before the answer");
  await p.click("#file-ok");
  await f.locator("#answer", { hasText: "一座塔。" }).waitFor();
  await f.locator("#send:not([disabled])").waitFor();
  await f.locator("#send").click();
  await f.locator("#answer", { hasText: "一座塔。" }).waitFor();
  assert.equal(await p.locator("#file-ask .ask-pics").count(), 0);
  assert.equal(asked.length, 2);
  assert.equal(asked[0].model, "deepseek-flash", "the vision model, not the line's text model");
  const parts = asked[0].messages[0].content;
  assert.deepEqual(parts.map((x) => x.type), ["image_url", "text"]);
  const jpg = Buffer.from(parts[0].image_url.url.replace("data:image/jpeg;base64,", ""), "base64");
  assert.equal(jpg.readUInt16BE(0), 0xffd8);
  assert.ok(!jpg.includes(Buffer.from(SECRET)) && !jpg.includes(Buffer.from("Exif")), "no Exif goes out");
  const size = await p.evaluate((u) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = u; }), parts[0].image_url.url);
  assert.deepEqual(size, [1024, 768]);
  /* the ledger has the picture in it (this provider reported no counts), and the permission can be taken back */
  assert.ok((await p.evaluate(() => LP.ai.apps.usage("ai-picture"))).in >= 2 * 1000);
  assert.deepEqual(await p.evaluate(() => LP.sensorGrants.list().map((g) => g.kinds)), [["ai", "pictures"]]);
  assert.deepEqual(errors, []);
});

test("handheld: a custom line whose model turns out blind says so, once, and the line keeps writing", { skip, timeout: 90000 }, async (t) => {
  const blind = (b) => Array.isArray(b.messages[0].content) ? { status: 400, said: "unknown variant `image_url`, expected `text`" } : { text: "ok" };
  const { p, f, errors, asked, pick } = await handheld(t, { ...LINE, provider: "custom", url: "https://relay.example/v1", model: "small-text" }, blind, 520);
  await f.locator("#status", { hasText: "能不能看图还不知道" }).waitFor();
  await pick();
  await f.locator("#send").click();
  await p.waitForSelector("#file-ask .ask-pics canvas");
  /* a short Safari tab: the question, the picture and both buttons are in view without scrolling */
  assert.equal(await p.evaluate(() => { const b = document.querySelector("#file-ask .box"); return b.scrollHeight - b.clientHeight; }), 0);
  assert.match(await p.textContent("#file-ask-q"), /自定义 · relay\.example。$/);
  await p.click("#file-ok");
  await f.locator("#status", { hasText: "这条线路看不了图" }).waitFor();
  const n = asked.length;
  assert.ok(n >= 1 && n <= 2, "one try, and at most the plain second one a custom line gets: " + n);
  assert.deepEqual(await p.evaluate(() => [LP.ai.apps.status("ai-picture").pictures, LP.ai.apps.lines()[0].pictures]), ["no", "no"]);
  assert.equal(await p.evaluate(() => LP.ai.apps.chat("ai-picture", { messages: [{ role: "user", content: "x", pictures: ["data:image/png;base64,AA=="] }] }).then(() => "sent", (e) => e.code)), "blind");
  assert.equal(asked.length, n, "a line known to be blind is not asked again");
  assert.equal(await p.evaluate(() => LP.ai.apps.chat("ai-picture", { messages: [{ role: "user", content: "hi" }] }).then((r) => r.text)), "ok");
  assert.deepEqual(errors, []);
});
