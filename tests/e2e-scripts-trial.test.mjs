// Scripts: the trial run (runtime/scripttrial.js and runtime/apps/scripts.js, decisions.md section 128) in a real page: what the
// probe sees in good and in broken programs, the one repair by itself, 让 AI 修 on a run's error box, the question before a
// guess. The AI line is a fake DeepSeek. Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-scripts-trial.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, read, launchChromium } from "./helpers.mjs";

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

const AI = { v: 2, next: 2, def: "l1", use: {}, lines: [{ id: "l1", provider: "deepseek", n: 1, key: "sk-deep-1111", model: "", on: true, added: 1 }], key: "", model: "", scoreModel: "" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };

/* a page at a phone's size with the AI line set; answer(text, n) gives the n-th answer to the last message */
async function open(t, answer) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: "zh-CN", hasTouch: true, serviceWorkers: "block" });
  t.after(() => ctx.close());
  const p = await ctx.newPage(), asked = [], errors = [];
  /* the broken programs' own errors reach the page's listener too; anything else is the runtime's */
  p.on("pageerror", (e) => { if (!/(?:startGame|jump) is not defined|SyntaxError: Unexpected token ';'/.test(String(e))) errors.push(String(e)); });
  await p.route("https://api.deepseek.com/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(r.request().postData() || "{}"), last = body.messages[body.messages.length - 1].content;
    asked.push(last);
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: "data: " + JSON.stringify({ model: "m", choices: [{ delta: { content: answer(last, asked.length) } }] }) + "\n\ndata: " +
        JSON.stringify({ choices: [], usage: { prompt_tokens: 5000, completion_tokens: 1000 } }) + "\n\ndata: [DONE]\n\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await p.evaluate((d) => LopdaPlatform.db.doc("data/users/local/ai").set(d), AI);
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai.on("scripts"));
  return { p, asked, errors };
}
const doc = (body, head = "") => `<!doctype html>\n<html><head><title>试</title><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#a3ad7e;color:#1f2a14}body{display:flex;flex-direction:column}main{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden}button{min-height:44px}${head}</style></head>\n<body>\n${body}\n</body></html>`;
const GAME = (extra = "") => doc(`<main id="stage" style="overflow:hidden;position:relative"><canvas id="cv" style="position:absolute;left:0;top:0"></canvas></main>
<script>
var cv=document.getElementById("cv"),g=cv.getContext("2d"),W=180,H=0,K=1,on=false,x=90;
function fit(){var r=document.getElementById("stage").getBoundingClientRect();if(!r.width)return;K=r.width/W;H=Math.ceil(r.height/K);if(cv.height!==H||cv.width!==W){cv.width=W;cv.height=H;cv.style.width=W*K+"px";cv.style.height=H*K+"px";}}
cv.addEventListener("pointerdown",function(e){cv.setPointerCapture(e.pointerId);on=true;${extra}});
cv.addEventListener("pointermove",function(e){x=e.clientX/K;});
function loop(){fit();g.fillStyle="#a3ad7e";g.fillRect(0,0,W,H);g.fillStyle="#1f2a14";g.fillRect(x-10,H-30,20,10);if(!on)g.fillText("点一下开始",60,80);requestAnimationFrame(loop);}
requestAnimationFrame(loop);
<\/script>`);
const TOOL = doc(`<header>清单</header><main id="m"></main><footer><button id="add">加一条</button></footer>
<script>
var n=0,m=document.getElementById("m");function add(){n++;var b=document.createElement("button");b.textContent="第 "+n+" 条";b.style.display="block";m.appendChild(b);PAD.save("n",n);}
for(var i=0;i<20;i++)add();document.getElementById("add").onclick=add;PAD.load("n").then(function(v){document.querySelector("header").textContent="清单 "+v;});
<\/script>`);

const judged = (p, body) => p.evaluate(async (body) => {
  const T = LP.scripts._test, s = { v: 1, id: "probe", name: "p", body, created: 1, updated: 1 };
  T.state.current = s;
  await LopdaPlatform.db.doc("data/users/local/scripts/data/probe").set({ v: 1, kv: { n: 7 }, updated: 1, bytes: 9 });
  LP.show("script-edit");
  const seen = await T.trial(s);
  return seen && LopdaTrial.judge(seen);
}, body);

test("the trial: good programs pass, each broken one is told by what is wrong, and the save is never touched", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t, () => "");
  assert.deepEqual(await judged(p, GAME()), [], "a canvas game with a title");
  assert.deepEqual(await judged(p, TOOL), [], "a tool with a long list that scrolls");
  assert.deepEqual(await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/scripts/data/probe").get().then((s) => s.data().kv)), { n: 7 }, "PAD.save went to a copy");

  const tap = await judged(p, GAME("startGame();"));
  assert.deepEqual(tap.map((x) => [x.kind, x.auto]), [["error", true]], JSON.stringify(tap));
  assert.match(tap[0].msg, /startGame is not defined/);
  assert.match(tap[0].src, /pointerdown/, "with the line it points at");
  const pad = await judged(p, doc("<main>按 A</main><script>PAD.on('press',function(b){if(b==='a')jump();});<\/script>"));
  assert.match(pad[0].msg, /jump is not defined/, "the chin keys are pressed too");
  const syn = await judged(p, doc("<main id='m'>x</main><script>var a = ;<\/script>"));
  assert.match(syn[0].msg, /SyntaxError/);
  assert.deepEqual((await judged(p, doc("<main id='m'></main><canvas id='c' width='160' height='144'></canvas><script>var g=document.getElementById('c').getContext('2d');<\/script>"))).map((x) => x.kind), ["blank"]);
  const low = await judged(p, doc("<div style='height:900px;flex:none'>高</div><button id='go'>开始</button>"));
  assert.deepEqual(low.map((x) => [x.kind, x.auto]), [["low", true]], JSON.stringify(low));
  assert.match(low[0].what, /button#go「开始」/);
  const wide = await judged(p, doc("<main style='overflow:hidden'></main><div id='row' style='width:520px;flex:none'>太宽</div>"));
  assert.deepEqual(wide.map((x) => [x.kind, x.auto]), [["wide", false]], JSON.stringify(wide));
  const net = await judged(p, doc("<main>x</main><script src='https://cdn.example.com/lib.js'><\/script>"));
  assert.deepEqual(net.map((x) => [x.kind, x.auto, x.url]), [["net", true, "https://cdn.example.com/lib.js"]], JSON.stringify(net));
  assert.deepEqual(errors, []);
});

test("the trial asks for no repair of programs known to work", { skip, timeout: 120000 }, async (t) => {
  const { p } = await open(t, () => "");
  await p.waitForFunction(() => !!window.LopdaScriptTemplates);
  assert.deepEqual((await judged(p, await p.evaluate(() => LopdaScriptTemplates.pomodoro))).filter((x) => x.auto), [], "the Pomodoro");
  for (const id of ["calculator", "paint", "metronome", "whack-a-mole", "tilt-maze", "lost-deck", "kana-cards", "klotski"]) {
    const list = await judged(p, read(`registry/apps/${id}/index.html`));
    assert.deepEqual(list.filter((x) => x.auto), [], id);
  }
});

test("生成: a program that throws is repaired once by itself, and the calls and tokens are told", { skip, timeout: 60000 }, async (t) => {
  const { p, asked, errors } = await open(t, (last) => (/看到这些问题/.test(last) ? GAME() : GAME("startGame();")));
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  await p.click("#idea-example");
  assert.match(await p.inputValue("#scripts-idea"), /下班倒计时/);
  await p.click("#idea-copy");
  await p.waitForFunction(() => /修好了（用时 0:0\d）。 试跑没发现问题/.test(document.getElementById("script-hint").textContent), null, { timeout: 30000 });
  assert.equal(asked.length, 2, "the program, then one repair");
  assert.match(asked[1], /startGame is not defined/);
  assert.match(asked[1], /最初的需求：\n下班倒计时/);
  assert.match(await p.locator("#script-hint").innerText(), /问了 AI 2 次，用了 12,000 token/);
  assert.equal(await p.inputValue("#script-code"), GAME());
  assert.equal(await p.locator("#script-trouble").isVisible(), false);
  assert.equal(await p.locator("#script-trial").isVisible(), false);
  assert.match(await p.locator("#script-sub").innerText(), /试跑没问题/);
  await p.click("#script-menu");
  assert.match(await p.locator(".script-disk .foot").innerText(), /改过 1 次 · 试跑没问题/);
  await p.locator("#script-page .mn-tile", { hasText: "版本" }).click();
  await p.waitForFunction(() => document.querySelectorAll("#versions-list li").length === 2);
  assert.equal(await p.locator("#versions-list .t").first().innerText(), "修好问题");
  assert.match(await p.locator("#versions-list .d").first().innerText(), /现在用的 · AI 自己修的/);
  /* 撤销 in the editor takes the repair back, 重做 in the menu brings it again */
  await p.click("#versions-back");
  await p.click("#script-bar .mn-x");
  await p.click("#script-undo");
  await p.waitForFunction(() => /startGame/.test(document.getElementById("script-code").value));
  await p.click("#script-menu");
  await p.click('#script-bar [data-act="tab-edit"]');
  await p.locator("#script-page .mn-btn", { hasText: "重做" }).click();
  await p.waitForFunction(() => !/startGame/.test(document.getElementById("script-code").value));
  assert.deepEqual(errors, []);
});

test("a repair that does not help stops there: the strip says what is wrong and offers one more", { skip, timeout: 60000 }, async (t) => {
  let n = 0;
  const { p, asked } = await open(t, () => GAME(`startGame(${++n});`));
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  await p.click("#idea-example");
  await p.click("#idea-copy");
  await p.waitForFunction(() => /修过一次，试跑还有问题/.test(document.getElementById("script-hint").textContent), null, { timeout: 30000 });
  assert.equal(asked.length, 2, "no third call by itself");
  assert.match(await p.locator("#script-trouble-msg").innerText(), /出错了：.*startGame is not defined/);
  /* everything on the editor stays on the screen */
  const fits = await p.evaluate(() => { const v = document.getElementById("v-script-edit").getBoundingClientRect();
    return ["script-trouble-go", "script-paste", "script-run", "script-hint"].every((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.bottom <= v.bottom + 1 && r.right <= v.right + 1; }); });
  assert.equal(fits, true);
  await p.click("#script-trouble-go");
  await p.waitForFunction(() => document.getElementById("script-code").value.includes("startGame(3)"), null, { timeout: 30000 });
  assert.equal(asked.length, 3);
});

test("a real run's error: 让 AI 修 on the error box goes back to the editor and repairs", { skip, timeout: 60000 }, async (t) => {
  const BAD = doc("<main><button id='b' style='width:100%'>按</button></main><script>document.getElementById('b').onclick=function(){ later(); };<\/script>");
  const { p, asked } = await open(t, () => BAD.replace("later();", "this.textContent='好';"));
  await p.evaluate(async (body) => {
    await LopdaPlatform.db.doc("data/users/local/scripts/items/sbad").set({ v: 1, id: "sbad", name: "坏的", body, created: 1, updated: 1 });
    LP.show("scripts");
  }, BAD);
  await p.locator("#scripts-list .lib-open", { hasText: "坏的" }).click();
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.click("#script-run");
  await p.waitForFunction(() => !document.getElementById("v-run").hidden);
  await p.frameLocator("#run-frame").locator("#b").click();
  await p.waitForFunction(() => !document.getElementById("run-err").hidden);
  assert.equal(await p.locator("#run-err-fix").innerText(), "让 AI 修");
  assert.match(await p.locator("#run-err-msg").innerText(), /^ReferenceError: later is not defined\s+第 4 行$/, "the script's own line, and no stack");
  await p.click("#run-err-fix");
  await p.waitForFunction(() => /修好了/.test(document.getElementById("script-hint").textContent), null, { timeout: 30000 });
  assert.equal(asked.length, 1);
  assert.match(asked[0], /later is not defined/);
  assert.match(asked[0], /出错的那一行：.*later\(\)/);
});

test("a few words get one question with answers to tap; the answer joins the idea", { skip, timeout: 60000 }, async (t) => {
  const { p, asked } = await open(t, (last, n) => (n === 1 ? '{"q":"怎么控制小鸟？","a":["点屏幕飞","按 A 键飞","倾斜手机"]}' : GAME()));
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  await p.fill("#scripts-idea", "小鸟游戏");
  assert.equal(await p.locator("#idea-example").isVisible(), false, "no example over the player's own words");
  await p.click("#idea-copy");
  await p.waitForSelector("#idea-q:not([hidden])");
  assert.deepEqual(await p.locator("#idea-q-list button").allInnerTexts(), ["点屏幕飞", "按 A 键飞", "倾斜手机"]);
  await p.locator("#idea-q-list button").first().click();
  await p.waitForFunction(() => /写好了/.test(document.getElementById("script-hint").textContent), null, { timeout: 30000 });
  assert.equal(asked.length, 2);
  assert.match(asked[1], /我想做的是：小鸟游戏\n怎么控制小鸟？ 点屏幕飞/);
});

test("HOME leaves the library, an open and a running script only when held; ◂ out of a run stays a tap", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, () => GAME());
  const at = (v) => p.waitForFunction((v) => !document.getElementById("v-" + v).hidden, v);
  const hold = async () => {
    const r = await p.locator("#home-key").boundingBox();
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
  };
  const hint = (line) => p.waitForFunction((l) => document.getElementById("toast").textContent === "按住 HOME 离开\n" + l, line);
  const edit = async () => { await p.evaluate(() => LP.show("scripts")); await p.locator("#scripts-list .lib-open").first().click(); await at("script-edit"); };
  await p.evaluate(() => LP.show("scripts")); await at("scripts");
  await p.click("#home-key"); await p.waitForFunction(() => document.getElementById("toast").textContent === "按住 HOME 离开");
  assert.equal(await p.isHidden("#v-scripts"), false, "nothing to lose in the library: the hint has no line, the hold is the same");
  await hold(); await at("home");
  await edit();
  await p.click("#home-key"); await hint("写到哪里都已存好");
  assert.equal(await p.isHidden("#v-script-edit"), false, "a tap stays");
  await p.click("#script-menu"); await at("script-menu");
  await hold(); await at("home");
  await edit(); await p.click("#script-run"); await at("run");
  await p.click("#home-key"); await hint("没存下的进度会丢");
  assert.equal(await p.isHidden("#v-run"), false);
  await p.click("#run-back"); await at("script-edit");
  await p.click("#script-run"); await at("run");
  /* a script that says nothing would be lost: held all the same, with no line (decisions.md section 143) */
  await p.evaluate(() => { LP.S.runGuard = null; });
  await p.waitForFunction(() => document.getElementById("toast").hidden);
  await p.click("#home-key"); await p.waitForFunction(() => document.getElementById("toast").textContent === "按住 HOME 离开");
  assert.equal(await p.isHidden("#v-run"), false);
  await hold(); await at("home");
  assert.deepEqual(errors, []);
});
