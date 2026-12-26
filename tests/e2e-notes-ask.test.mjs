// 问问 / Ask (runtime/apps/notesask.js, runtime/notesask.js, decisions.md section 120): the bar at the foot of the notes list,
// apart from the search box; the page with no AI line; a first question that reads the notes into rows, makes categories,
// opens the sheet that says what is sent and has the player pick the line before sending (apps/aipick.js), steps, an answer and a cite that opens the day's note; a follow-up that reuses the rows; the
// rows going with a note to the trash; the "notes" line in Settings. The AI line is a fake DeepSeek answering by what it
// is asked. Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-notes-ask.test.mjs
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
const DAY = new Date(2026, 9, 15, 9, 41);   /* Thursday 2026-10-15 */
const AI = { v: 2, next: 2, def: "l1", use: {}, lines: [{ id: "l1", provider: "deepseek", n: 1, key: "sk-deep-1111", model: "", on: true, added: 1 }], key: "", model: "", scoreModel: "" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };
const at = (d, h = 21) => new Date(2026, 9, d, h).getTime();
const NOTES = [
  { id: "d12", body: "10月12日\n坐久了腰酸\n晚上睡得好", day: "2026-10-12", created: at(12), updated: at(12) },
  { id: "d13", body: "10月13日\n腰酸得厉害", day: "2026-10-13", created: at(13), updated: at(13) },
  { id: "q1", body: "《Alice》\n\n「Down the Rabbit-Hole」", src: "reader", created: at(13), updated: at(13) },
  { id: "p1", body: "心事 #私密\n不能说的事", created: at(14), updated: at(14) },
];

/* the fake line: rows for the notes it is sent, two categories, then one count and an answer per question */
async function fakeLine(p) {
  const asked = [];
  await p.route("https://api.deepseek.com/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(r.request().postData() || "{}"), msgs = body.messages || [], sys = msgs[0].content, last = msgs[msgs.length - 1].content;
    let answer;
    if (/turn each note into short fact rows/.test(sys)) {
      asked.push({ kind: "extract", text: last });
      const fixed = /category id from this list/.test(last), out = {};
      for (const m of last.matchAll(/\[(n\d+)\] [\d-]+ \((?:diary|note)\)\n([^[]*)/g)) {
        const rows = [], text = m[2];
        if (text.includes("坐久了腰酸")) rows.push({ d: 0, c: fixed ? "body" : "身体", w: "腰酸", tone: "bad", q: "坐久了腰酸" });
        if (text.includes("腰酸得厉害")) rows.push({ d: 0, c: fixed ? "body" : "身体", w: "腰酸", tone: "bad", q: "腰酸得厉害" });
        if (text.includes("睡得好")) rows.push({ d: 0, c: fixed ? "sleep" : "睡眠", w: "睡得好", tone: "good", q: "晚上睡得好" });
        out[m[1]] = rows;
      }
      answer = JSON.stringify(out);
    } else if (/stable set of categories/.test(sys)) {
      asked.push({ kind: "cats" });
      answer = JSON.stringify({ cats: [{ id: "body", name: "身体", labels: ["身体"] }, { id: "sleep", name: "睡眠", labels: ["睡眠"] }] });
    } else {
      asked.push({ kind: "agent", msgs });
      answer = /^Result:/.test(last)
        ? "{\"do\":\"answer\",\"cites\":[{\"day\":\"2026-10-13\",\"quote\":\"腰酸得厉害\"},{\"day\":\"2026-10-12\",\"quote\":\"编出来的\"}]}\n最近有 2 天腰酸，13 号最重。"
        : "{\"do\":\"count\",\"by\":\"day\",\"cat\":\"body\"}";
    }
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ model: "m", choices: [{ delta: { content: answer } }] }) + "\n\ndata: [DONE]\n\n" });
  });
  return asked;
}

async function open(t, { ai = true, notes = NOTES } = {}) {
  /* an iPhone SE: with the chin pad the LCD is 331 x 359, the smallest screen */
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, locale: "zh-CN", serviceWorkers: "block" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => ctx.close());
  const asked = await fakeLine(p);
  await p.clock.install({ time: DAY });
  await p.goto(`${base}/runtime/?debug`);
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(async ([ai, notes]) => {
    if (ai) await LopdaPlatform.db.doc("data/users/local/ai").set(ai);
    for (const n of notes) { const o = Object.assign({}, n); delete o.id; await LP.S.refs.notes.doc(n.id).set(o); }
  }, [ai ? AI : null, notes]);
  await p.reload();
  await p.waitForFunction(() => window.LP && window.LP.ai && window.LP.ai._test.state().loaded && document.getElementById("savestate").textContent !== "启动中…");
  await goHome(p);
  await p.locator("#home .app", { hasText: "记事本" }).click();
  await p.locator("#v-notes:not([hidden])").waitFor();
  await p.waitForFunction(() => LP.S.notes.length > 0);
  await sleep(200);
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((x) => { LOPDA_DEBUG.setButton(x, true); LOPDA_DEBUG.setButton(x, false); }, b); await sleep(80); } };
  const docs = (name) => p.evaluate((n) => LopdaPlatform.db.doc("data/users/local/notes-ai").collection(n).get().then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data()))), name);
  const meta = () => p.evaluate(() => LopdaPlatform.db.doc("data/users/local/notes-ai").get().then((s) => (s.exists ? s.data() : null)));
  return { p, errors, asked, key, docs, meta };
}
/* no sideways scroll, every tap target at least 44 px, on the view now showing */
const fits = (p) => p.evaluate(() => {
  const bad = [], view = [...document.querySelectorAll("#screen > .view")].find((v) => !v.hidden);
  for (const e of [view, ...view.querySelectorAll("*")]) {
    if (e.closest("[hidden]") || !e.getClientRects().length) continue;
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "hidden" && e.clientWidth > 0 && !/^(SPAN|SMALL|MARK|P|B|I)$/.test(e.nodeName)) bad.push("scrolls sideways: " + e.className + " " + e.id);
    if (e.matches("button, input") && e.getBoundingClientRect().height < 43.5) bad.push("under 44 px: " + (e.id || e.className) + " " + e.textContent.slice(0, 20));
  }
  return bad;
});

test("问问: the bar under the list is not the search box; with no AI line it says how to add one", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, key } = await open(t, { ai: false });
  assert.equal(await p.textContent("#notes-ask"), "问问我的笔记…");
  assert.equal(await p.evaluate(() => document.getElementById("notes-ask").classList.contains("off")), true);
  /* typing a question in the search box filters notes, it never asks */
  await p.fill("#notes-q", "腰酸?");
  await sleep(300);
  assert.equal(await p.evaluate(() => document.getElementById("v-notes").hidden), false);
  await p.fill("#notes-q", "");
  await p.locator("#notes-q").blur();
  await sleep(300);
  /* ▼ past the last row lands on the bar; A opens the page */
  const rows = await p.$$eval("#notes-main li", (l) => l.length);
  for (let i = 0; i < rows; i++) await key("down");
  assert.equal(await p.evaluate(() => document.getElementById("notes-ask").classList.contains("on")), true);
  await key("a");
  await p.locator("#v-nask:not([hidden])").waitFor();
  assert.match(await p.textContent("#nask-main"), /先在设置里接一条/);
  assert.equal(await p.evaluate(() => document.getElementById("nask-q").disabled), true);
  assert.deepEqual(await fits(p), []);
  /* the button goes to Settings -> AI 线路, whose back key comes back here */
  await p.click("#nask-main .nask-chip");
  await p.locator("#v-set-ai:not([hidden])").waitFor();
  await p.click("#set-ai-back");
  await p.locator("#v-nask:not([hidden])").waitFor();
  await key("b");
  await p.locator("#v-notes:not([hidden])").waitFor();
  assert.deepEqual(errors, []);
});

test("问问: the first question asks once, reads the notes into rows and categories, steps, answers, and a cite opens that day", { skip, timeout: 90000 }, async (t) => {
  const { p, errors, asked, key, docs, meta } = await open(t);
  assert.equal(await p.evaluate(() => document.getElementById("notes-ask").classList.contains("off")), false);
  /* Notes has a line of its own in Settings -> AI 线路 -> 谁用哪条 */
  assert.ok(await p.evaluate(() => LopdaAiLines.USES.includes("notes") && LP.ai.line("notes") === null), "no line is picked for it yet");
  await p.click("#notes-ask");
  await p.locator("#v-nask:not([hidden])").waitFor();
  assert.equal(await p.textContent("#nask-range"), "最近 30 天 ▾");
  assert.deepEqual(await p.$$eval("#nask-main .nask-sugg .nask-chip", (l) => l.map((x) => x.textContent)), ["这个月哪些天状态好？", "最近常提到什么？", "上周做了什么？"]);
  assert.deepEqual(await fits(p), []);
  await p.fill("#nask-q", "最近腰怎么样？");
  await p.press("#nask-q", "Enter");
  /* what is sent, to whom, and the player's pick */
  await p.locator("#ai-pick:not([hidden])").waitFor();
  assert.match(await p.textContent("#ai-pick"), /所选范围里的笔记和日记正文.*那些天的笔记也会发.*#私密/);
  assert.match(await p.textContent('#ai-pick [data-row="l1"]'), /DeepSeek.*发到 api\.deepseek\.com/);
  await sleep(600);
  await key("a");
  assert.equal(await p.locator("#ai-pick:not([hidden])").count(), 1, "A alone says yes to nothing");
  assert.equal(asked.length, 0, "nothing is sent before the pick");
  /* left without an answer, the question is back in its box */
  await key("b");
  assert.equal(await p.inputValue("#nask-q"), "最近腰怎么样？");
  assert.equal(asked.length, 0);
  await p.press("#nask-q", "Enter");
  await sleep(600);
  await p.locator('#ai-pick [data-row="l1"]').click();
  await p.waitForFunction(() => document.querySelector("#nask-main .nask-cite"), null, { timeout: 20000 });
  /* quotes and #私密 notes were never sent */
  const ext = asked.filter((a) => a.kind === "extract");
  assert.equal(ext.length, 1);
  assert.doesNotMatch(ext[0].text, /Alice|不能说/);
  assert.deepEqual(asked.map((a) => a.kind), ["extract", "cats", "agent", "agent"]);
  assert.equal(await p.textContent("#nask-main .nask-q"), "最近腰怎么样？");
  assert.equal(await p.textContent("#nask-main .nask-a"), "最近有 2 天腰酸，13 号最重。");
  assert.deepEqual(await p.$$eval("#nask-main .nask-cite", (l) => l.map((x) => x.textContent)), ["10/13"]);
  assert.match(await p.textContent("#nask-main .nask-sum"), /看了 2 天 · 核对 1 条/);
  /* the steps unfold from the summary */
  await p.click("#nask-main .nask-sum");
  assert.deepEqual(await p.$$eval("#nask-main .nask-step", (l) => l.map((x) => x.textContent)),
    ["✓ 整理 2 篇笔记", "✓ 分出 2 个类别", "✓ 统计「身体」", "✓ 核对 2 条原话"]);
  /* stored: the categories, the rows of the two diaries, the chat; the pick is in the AI lines' own document */
  const m = await meta();
  assert.deepEqual(m.cats.map((c) => c.id), ["body", "sleep"]);
  assert.deepEqual(await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/ai").get().then((s) => s.data().use.notes)), { line: "l1", model: "", to: "deepseek", told: 1 });
  assert.deepEqual((await docs("facts")).map((d) => d.id).sort(), ["d12", "d13"]);
  const chats = await docs("chats");
  assert.equal(chats.length, 1);
  assert.equal(chats[0].turns[0].a, "最近有 2 天腰酸，13 号最重。");
  assert.deepEqual(await fits(p), []);
  /* a cite opens that day's diary to read; back comes back to the chat */
  await p.click("#nask-main .nask-cite");
  await p.locator("#v-note:not([hidden])").waitFor();
  assert.match(await p.textContent("#note-read"), /腰酸得厉害/);
  await key("b");
  await p.locator("#v-nask:not([hidden])").waitFor();
  assert.equal(await p.locator("#nask-main .nask-turn").count(), 1);
  /* a follow-up: no reading again, the earlier question goes along */
  await p.fill("#nask-q", "那睡得呢？");
  await p.click("#nask-send");
  await p.waitForFunction(() => document.querySelectorAll("#nask-main .nask-cite").length === 2, null, { timeout: 20000 });
  assert.equal(asked.filter((a) => a.kind === "extract").length, 1);
  const follow = asked.filter((a) => a.kind === "agent").at(-2).msgs;
  assert.deepEqual(follow.slice(1).map((x) => x.role), ["user", "assistant", "user"]);
  assert.equal(follow[3].content, "那睡得呢？");
  /* the chats: START -> 记录 lists it; 新对话 starts empty */
  await key("start");
  assert.deepEqual(await p.$$eval("#nask-sheet li span", (l) => l.map((x) => x.textContent)), ["新对话", "范围", "记录", "AI 线路"]);
  /* a sheet is paper over a dark page: its words must not take the page's light colour */
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#nask-sheet .sheet-title, #nask-sheet li")].filter((e) => getComputedStyle(e).color === getComputedStyle(e.classList.contains("on") ? e : e.closest("#nask-sheet")).backgroundColor).map((e) => e.textContent)), []);
  await key("a");
  await p.waitForFunction(() => document.querySelector("#nask-main .nask-sugg"));
  await key("select");
  await p.waitForFunction(() => document.querySelectorAll("#nask-sheet li").length === 1);
  assert.match(await p.textContent("#nask-sheet li"), /最近腰怎么样？/);
  await key("a");
  await p.waitForFunction(() => document.querySelectorAll("#nask-main .nask-turn").length === 2);
  assert.deepEqual(errors, []);
});

test("问问: a note going to the trash takes its rows; the range menu changes the span", { skip, timeout: 90000 }, async (t) => {
  const { p, errors, key, docs } = await open(t);
  await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/notes-ai").set({ v: 1, cats: [{ id: "body", name: "身体", note: "" }], ok: { deepseek: 1 } }));
  await p.evaluate(() => LP.ai.allow("notes", "l1"));
  await p.evaluate(() => LP.notesAsk.open());
  await p.locator("#v-nask:not([hidden])").waitFor();
  await key("start", "down", "a");
  assert.deepEqual(await p.$$eval("#nask-sheet li", (l) => l.map((x) => (x.classList.contains("on") ? "*" : "") + x.textContent)), ["最近 7 天", "*最近 30 天", "今年", "全部"]);
  await key("up", "a");
  assert.equal(await p.textContent("#nask-range"), "最近 7 天 ▾");
  await p.fill("#nask-q", "腰");
  await p.press("#nask-q", "Enter");
  await p.waitForFunction(() => document.querySelector("#nask-main .nask-cite"), null, { timeout: 20000 });
  assert.deepEqual((await docs("facts")).map((d) => d.id).sort(), ["d12", "d13"]);
  /* the 13th to the trash, from its editor's options */
  await key("b");
  await p.locator("#v-notes:not([hidden])").waitFor();
  await p.click("#notes-list li:has-text('10月13日') button");
  await p.locator("#v-note:not([hidden])").waitFor();
  await key("start", "down", "down", "a");
  await p.locator("#v-notes:not([hidden])").waitFor();
  await p.waitForFunction(() => LopdaPlatform.db.doc("data/users/local/notes-ai").collection("facts").get().then((q) => q.docs.length === 1));
  assert.deepEqual((await docs("facts")).map((d) => d.id), ["d12"]);
  assert.deepEqual(errors, []);
});
