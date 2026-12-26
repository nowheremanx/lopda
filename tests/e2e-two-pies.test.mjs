// Two Pies in a browser: setting up, noting in two taps, undo, words, the week, changing and deleting a note, a new wish,
// all by keys, and nothing cut off at the phones' sizes in both languages. The rules themselves: tests/two-pies.test.mjs.
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-two-pies.test.mjs
// SHOTS=<dir> also saves a screenshot of each state.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";
const APP = "registry/apps/two-pies";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
let server, base, browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    try {
      const file = join(ROOT, path), body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  if (process.env.SHOTS) await mkdir(process.env.SHOTS, { recursive: true });
});
after(async () => { await browser?.close(); server?.close(); });

/* the phone's clock stands on Wednesday 2026-12-23, noon */
const NOW = new Date(2026, 11, 23, 12).getTime(), DAY = 864e5;
const day = (back) => { const t = new Date(NOW - back * DAY); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const PLAN = [["work", 3], ["body", 2], ["family", 2], ["friends", 1], ["hobby", 2]];
/* four weeks of it: work heavy, the body on Saturdays and then not at all */
function seed(over = {}) {
  const notes = [], add = (back, a, s, w) => notes.push({ i: notes.length + 1, d: day(back), a, s, ...(w ? { w } : {}) });
  for (let k = 4; k >= 1; k--) {
    const m = 2 + 7 * k;                                                   /* that week's Monday, in days back */
    add(m, "work", 3); add(m - 2, "work", 3); add(m - 1, "family", 2, "dinner"); add(m - 3, "friends", 2); add(m - 6, "hobby", 2);
    if (k > 2) { add(m - 5, "body", 2); add(m - 5, "body", 2); }
  }
  add(1, "work", 3); add(0, "family", 1);
  return { v: 1, plans: [{ from: day(30), a: PLAN }], names: {}, notes, next: notes.length + 1, seen: day(9), ...over };
}

async function open(t, { lang = "zh", w = 346, h = 650, save = null, now = NOW } = {}) {
  const context = await browser.newContext({ viewport: { width: 900, height: 900 }, hasTouch: true });
  t.after(() => context.close());
  await context.addInitScript(({ now, save }) => {
    const Real = Date;
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
    if (save && window.top === window) localStorage.setItem("lopda-dev:two-pies", JSON.stringify({ save }));
  }, { now, save });
  const p = await context.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`);
  await p.evaluate(({ w, h }) => { const s = document.querySelector(".screen"); s.style.width = w + "px"; s.style.height = h + "px"; }, { w, h });
  let f = null;
  for (let i = 0; i < 80 && !f; i++) {
    for (const x of p.frames()) if (x !== p.mainFrame() && await x.evaluate(() => !!document.querySelector("#stage footer")).catch(() => false)) f = x;
    if (!f) await sleep(50);
  }
  assert.ok(f, "the app opened");
  await sleep(250);                                                        /* the stage has just got its size */
  const app = {
    p, f, errors,
    page: () => f.evaluate(() => document.getElementById("stage").className.slice(2)),
    /* everything readable on the page: the labels of the pixel texts, and system text */
    text: () => f.evaluate(() => [...document.querySelectorAll("#stage canvas[aria-label], #stage .sys")].filter((e) => e.offsetParent && e.getClientRects().length).map((e) => e.getAttribute("aria-label") || e.textContent).join(" | ")),
    tap: async (label, exact) => {
      const h = await f.evaluateHandle(({ label, exact }) => {
        const top = document.querySelector(".over") || document;
        return [...top.querySelectorAll("button")].find((b) => { const l = b.getAttribute("aria-label") || ""; return b.offsetParent && (exact ? l === label : l.startsWith(label)); });
      }, { label, exact });
      assert.ok(h.asElement(), `a key "${label}" on ${await app.page()}`);
      await h.asElement().scrollIntoViewIfNeeded();
      await h.asElement().click();
      await sleep(60);
    },
    key: async (k) => { await p.keyboard.press(k); await sleep(60); },
    focus: () => f.evaluate(() => (document.querySelector(".cur") || document.body).getAttribute("aria-label")),
    save: async () => { await sleep(350); return p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:two-pies") || "{}").save); },
    shot: async (name) => { if (process.env.SHOTS) await (await p.$("#app")).screenshot({ path: join(process.env.SHOTS, name + ".png") }); },
    /* no sideways scrolling, no key off the screen or under 44 px, no text wider than the key it is in */
    fits: async (what) => {
      const bad = await f.evaluate(() => {
        const out = [], W = innerWidth, m = document.querySelector("main");
        if (document.documentElement.scrollWidth > W || m.scrollWidth > m.clientWidth) out.push("sideways");
        document.querySelectorAll("button").forEach((b) => {
          if (!b.offsetParent) return;
          const r = b.getBoundingClientRect(), n = b.getAttribute("aria-label");
          if (r.left < -0.5 || r.right > W + 0.5 || r.height < 43.5) out.push(`${n} ${r.width}x${r.height}`);
          if (b.scrollWidth > b.clientWidth) out.push(`${n}: its text is cut`);
        });
        const foot = [...document.querySelectorAll("footer")].find((x) => !x.hidden).getBoundingClientRect();
        if (foot.bottom > innerHeight + 0.5) out.push("the foot is off the screen");
        return out;
      });
      assert.deepEqual(bad, [], what);
    }
  };
  t.after(() => assert.deepEqual(errors.filter((e) => !/localStorage/.test(e)), []));
  return app;
}

test("two-pies: set up, then a note in two taps, words, undo", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t);
  assert.equal(await a.page(), "pick");
  await a.tap("学习"); assert.match(await a.text(), /最多五块/, "a sixth is refused, and it says why");
  await a.tap("朋友"); await a.tap("学习"); await a.tap("接着切");
  assert.equal(await a.page(), "split");
  await a.tap("学习 +"); await a.tap("学习 +"); await a.tap("工作 -");
  await a.tap("切好了");
  assert.equal(await a.page(), "home");
  assert.deepEqual((await a.save()).plans, [{ from: "2026-12-23", a: [["work", 2], ["body", 2], ["family", 2], ["hobby", 2], ["study", 4]] }]);
  assert.match(await a.text(), /点一块，记一笔/);
  /* two taps */
  await a.tap("身体"); await a.tap("一块");
  let s = await a.save();
  assert.deepEqual(s.notes, [{ i: 1, d: "2026-12-23", a: "body", s: 2 }]);
  /* done: the page's own keys never went away, and the line on top asks for nothing */
  assert.match(await a.text(), /记下：身体 一块/);
  assert.equal(await a.f.evaluate(() => [...document.querySelectorAll("footer button")].map((b) => b.getAttribute("aria-label")).join()), "记一笔,要做的,按天看");
  await a.shot("noted");
  await a.tap("记下：身体 一块"); assert.equal(await a.page(), "edit"); await a.tap("写一句");
  await a.f.fill("input", "骑车  去河边"); await a.p.keyboard.press("Enter"); await sleep(80);
  assert.equal(await a.page(), "edit"); await a.tap("好了");
  assert.equal(await a.page(), "home", "back where it was noted");
  assert.equal((await a.save()).notes[0].w, "骑车 去河边");
  /* yesterday, then taken back */
  await a.tap("工作"); assert.match(await a.text(), /工作，今天 12\/23/); await a.tap("昨天"); assert.match(await a.text(), /工作，昨天 12\/22/); await a.tap("一大块");
  assert.deepEqual((await a.save()).notes[1], { i: 2, d: "2026-12-22", a: "work", s: 3 });
  await a.tap("记下：工作"); await a.tap("删掉"); assert.equal(await a.page(), "home");
  assert.equal((await a.save()).notes.length, 1);
  /* closing the sheet notes nothing */
  await a.tap("工作"); await a.tap("返回");
  assert.equal((await a.save()).notes.length, 1);
});

test("two-pies: a name of one's own, and going back a step", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t);
  await a.tap("爱好"); await a.tap("+ 自己");
  await a.f.fill("input", "饕餮吉他很长"); await a.tap("加上");
  assert.equal(await a.page(), "pick");
  await a.tap("接着切"); await a.key("z"); assert.equal(await a.page(), "pick", "B is one step back");
  await a.tap("接着切"); await a.tap("切好了");
  const s = await a.save();
  assert.equal(s.names.c1, "饕餮吉他");
  assert.deepEqual(s.plans[0].a[4], ["c1", 2]);
  assert.match(await a.text(), /饕餮吉他/, "a rare character shows in the system font");
  await a.fits("a long name of one's own");
  await a.shot("own-name");
});

test("two-pies: last week opens once by itself; the head walks from week to week; the wish is the left pie", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t, { save: seed({ seen: day(16) }) });
  assert.equal(await a.page(), "home old");
  assert.match(await a.text(), /上一周/);
  assert.match(await a.text(), /身体没排上。连着 2 周了，不急。/);
  assert.match(await a.text(), /身体多半记在周六/);
  await a.shot("review");
  assert.equal((await a.save()).seen, "2026-12-14");
  await a.p.click("#back"); await sleep(80);
  assert.equal(await a.page(), "home", "the handheld's back key goes to this week");
  assert.match(await a.text(), /这一周 \| 12\/21-27/);
  await a.tap("后一周"); assert.match(await a.text(), /这一周/, "there is no week after this one");
  await a.tap("前一周"); assert.match(await a.text(), /12\/14-20/);
  await a.tap("前一周"); assert.match(await a.text(), /12\/7-13/);
  await a.tap("后一周"); await a.tap("后一周"); assert.equal(await a.page(), "home");
  await a.tap("想要"); assert.equal(await a.page(), "pick", "the left pie is the key to the wish");
  /* open again: this week at once */
  const again = await open(t, { save: await a.save() });
  assert.equal(await again.page(), "home");
});

test("two-pies: any day can be noted: from the week, from By day, in an older week; moving all to yesterday leaves today open", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t, { save: seed({ notes: [{ i: 1, d: day(0), a: "work", s: 2 }], next: 2 }) });
  await a.tap("按天看"); assert.equal(await a.page(), "list");
  await a.tap("工作, 一块"); await a.tap("昨天 12/22"); await a.tap("好了");
  assert.deepEqual((await a.save()).notes, [{ i: 1, d: "2026-12-22", a: "work", s: 2 }]);
  /* today is still there, empty, with its plus */
  await a.tap("记一笔，今天 12/23"); assert.match(await a.text(), /记哪一块？ 今天 12\/23/);
  await a.shot("which");
  await a.tap("身体"); await a.tap("一小块");
  assert.equal(await a.page(), "list");
  assert.deepEqual((await a.save()).notes[1], { i: 2, d: "2026-12-23", a: "body", s: 1 });
  await a.shot("by-day");
  await a.tap("记下：身体"); await a.tap("写一句"); await a.f.fill("input", "拉伸"); await a.p.keyboard.press("Enter"); await sleep(80); await a.tap("好了");
  assert.equal(await a.page(), "list"); assert.equal((await a.save()).notes[1].w, "拉伸");
  /* the key for noting on the home asks which part first */
  await a.tap("返回"); await a.tap("记一笔"); await a.tap("家人"); await a.tap("一大块");
  assert.equal((await a.save()).notes[2].d, "2026-12-23");
  /* an older week: its own seven days */
  await a.tap("前一周"); await a.tap("朋友"); await a.tap("周三 12/16"); await a.tap("一块");
  assert.equal((await a.save()).notes[3].d, "2026-12-16");
  assert.equal(await a.page(), "home old", "and it stays there");
  await a.tap("后一周");
  /* a day of last week from this one: the page follows the note */
  await a.tap("朋友"); await a.tap("周六 12/19"); await a.tap("周日 12/20"); await a.tap("一块");
  assert.equal(await a.page(), "home old"); assert.match(await a.text(), /记下：朋友 一块/);
  /* a day that has not come yet is not in the strip; in an older week every day is */
  assert.equal((await a.save()).notes.length, 5);
});

test("two-pies: a note can be moved, resized, deleted and brought back; a new wish leaves old weeks alone", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t, { save: seed() }), n = seed().notes.length;
  await a.tap("按天看");
  await a.tap("家人, 一小块"); assert.equal(await a.page(), "edit");
  await a.tap("爱好"); await a.tap("一大块"); await a.tap("昨天 12/22"); await a.tap("好了");
  let last = (await a.save()).notes.at(-1);
  assert.deepEqual(last, { i: n, d: "2026-12-22", a: "hobby", s: 3 });
  await a.tap("爱好, 一大块"); await a.tap("删掉");
  assert.equal(await a.page(), "list");
  assert.equal((await a.save()).notes.length, n - 1);
  await a.tap("删掉：爱好");
  assert.equal((await a.save()).notes.length, n);
  await a.tap("返回"); await a.tap("想要"); await a.tap("爱好"); await a.tap("接着切"); await a.tap("切好了");
  const s = await a.save();
  assert.equal(s.plans.length, 2);
  assert.equal(s.plans[1].a.length, 4);
  assert.doesNotMatch(await a.text(), /爱好/);
  await a.tap("前一周");
  assert.match(await a.text(), /爱好/, "last week still has the five areas of its time");
});

test("two-pies: what is to do: write it, tick it, take it back, a goal in steps, the neediest area first", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t, { save: seed() }), n = seed().notes.length;
  await a.tap("要做的"); assert.equal(await a.page(), "todo");
  assert.match(await a.text(), /^要做的 \| 最缺的在前 \| 身体 \| 这周还没有/, "the body has had nothing this week and is wanted most");
  await a.tap("加一件，身体"); assert.equal(await a.page(), "thing");
  await a.f.fill("input", "跑步三公里"); await a.tap("好了");
  assert.equal(await a.page(), "todo");
  await a.tap("加一件，身体"); await a.f.fill("input", "拉伸"); await a.tap("常做"); await a.tap("一小块"); await a.tap("好了");
  await a.tap("加一件，爱好"); await a.f.fill("input", "学会弹一首歌"); await a.tap("分几步"); await a.shot("thing-new"); await a.tap("好了");
  assert.equal(await a.page(), "goal", "a goal opens to get its steps");
  for (const x of ["主歌四个和弦", "副歌合上节拍"]) { await a.tap("+ 加一步"); await a.f.fill("input", x); await a.p.keyboard.press("Enter"); await sleep(80); }
  await a.shot("goal");
  await a.tap("返回"); assert.match(await a.text(), /学会弹一首歌 \| 0\/2/); assert.match(await a.text(), /下一步：主歌四个和弦/); assert.doesNotMatch(await a.text(), /副歌/);
  await a.shot("todo");
  assert.deepEqual((await a.save()).todo, [{ i: 1, a: "body", t: "跑步三公里", s: 2 }, { i: 2, a: "body", t: "拉伸", s: 1, r: 1 },
    { i: 3, a: "hobby", t: "学会弹一首歌", steps: [{ i: 4, t: "主歌四个和弦", s: 2 }, { i: 5, t: "副歌合上节拍", s: 2 }] }]);
  /* a tick is a note */
  await a.tap("跑步三公里");
  assert.deepEqual((await a.save()).notes.at(-1), { i: n + 1, d: "2026-12-23", a: "body", s: 2, w: "跑步三公里", t: 1 });
  assert.match(await a.text(), /记下：身体 一块/);
  await a.shot("todo-ticked");
  assert.match(await a.text(), /^要做的 \| 最缺的在前 \| 身体 /, "nothing moves while one is on the page");
  /* and the tick taken back is the note gone; undo brings it again */
  await a.tap("跑步三公里, ✓"); assert.equal((await a.save()).notes.length, n);
  await a.tap("取消：跑步三公里"); assert.equal((await a.save()).notes.length, n + 1);
  /* the next step moves up */
  await a.tap("主歌四个和弦"); assert.match(await a.text(), /1\/2/); assert.match(await a.text(), /下一步：副歌合上节拍/);
  /* from the home: the area's things come before the bare sizes */
  await a.tap("返回"); await a.tap("身体"); assert.match(await a.text(), /拉伸/); assert.match(await a.text(), /或者随手记/);
  await a.shot("sheet-things");
  await a.tap("拉伸, 一小块"); assert.equal(await a.page(), "home");
  assert.deepEqual((await a.save()).notes.at(-1), { i: n + 3, d: "2026-12-23", a: "body", s: 1, w: "拉伸", t: 2 });
  /* done today, so not offered today; yesterday it still is */
  await a.tap("身体"); assert.doesNotMatch(await a.text(), /拉伸/); await a.tap("昨天"); assert.match(await a.text(), /拉伸/); await a.key("z");
  /* deleting the note unticks the thing */
  await a.tap("按天看"); await a.tap("身体, 一块, 跑步三公里"); await a.tap("删掉"); await a.tap("返回"); await a.tap("要做的");
  assert.equal(await a.f.evaluate(() => [...document.querySelectorAll("[role=checkbox]")].map((b) => b.getAttribute("aria-label") + "=" + b.getAttribute("aria-checked")).join()), "跑步三公里=false,拉伸, ✓=true,副歌合上节拍=false");
  /* changing and deleting a thing */
  await a.tap("改, 跑步三公里"); await a.f.fill("input", "跑步五公里"); await a.tap("一大块"); await a.tap("好了"); assert.match(await a.text(), /跑步五公里/);
  await a.tap("改, 跑步五公里"); await a.tap("删掉"); assert.doesNotMatch(await a.text(), /\| 跑步五公里 \|/); await a.tap("删掉：跑步五公里"); assert.equal((await a.save()).todo[0].s, 3);
  /* adding from the sheet comes back to the sheet, with it on offer */
  await a.tap("返回"); await a.tap("家人"); await a.tap("+ 加一件想做的"); await a.f.fill("input", "给家里打电话"); await a.tap("好了");
  assert.equal(await a.f.evaluate(() => !!document.querySelector(".over .item")), true);
  await a.tap("给家里打电话"); assert.equal((await a.save()).notes.at(-1).a, "family");
});

test("two-pies: what is to do by keys, and a long or rare name wraps", { skip, timeout: 60000 }, async (t) => {
  const todo = [{ i: 1, a: "body", t: "沿着河一直骑到桥那头再慢慢骑回来，不赶时间", s: 3, r: 1 }, { i: 2, a: "work", t: "饕餮饕餮饕餮饕餮饕餮饕餮饕餮饕餮饕餮饕餮", s: 1 }];
  const a = await open(t, { w: 331, h: 473, save: seed({ todo }) }), n = seed().notes.length;
  await a.p.focus("#app"); await a.tap("要做的"); await a.fits("long names"); await a.shot("todo-long");
  await a.key("ArrowDown"); assert.match(await a.focus(), /^沿着河/);
  await a.key("ArrowRight"); assert.match(await a.focus(), /^改, 沿着河/); await a.key("ArrowLeft");
  await a.key("x"); assert.equal((await a.save()).notes.length, n + 1);
  await a.key("z"); await a.key("z"); assert.equal(await a.page(), "home", "B puts the line away, then goes back");
});

test("two-pies: a new week starts empty and says who came up short in the last", { skip, timeout: 60000 }, async (t) => {
  const s = seed(); s.notes = s.notes.filter((n) => n.d < day(2)); s.seen = "2026-12-14";
  const a = await open(t, { save: s });
  assert.match(await a.text(), /新的一周。上周身体最少/);
  await a.shot("new-week");
});

test("two-pies: a week over the end of a month has its days in the head, on the smallest screen too", { skip, timeout: 60000 }, async (t) => {
  for (const [lang, want] of [["zh", /这一周 \| 12\/28-1\/3/], ["en", /This week \| 12\/28-3/]]) {
    const a = await open(t, { lang, w: 331, h: 473, save: seed({ seen: "2026-12-21" }), now: NOW + 7 * DAY });
    assert.match(await a.text(), want);
    assert.equal(await a.f.evaluate(() => { const e = document.querySelector(".wt"); return e.scrollWidth <= e.clientWidth; }), true, "nothing cut");
    await a.fits(lang);
  }
});

test("two-pies: every step by keys alone, and B goes back", { skip, timeout: 60000 }, async (t) => {
  const a = await open(t, { save: seed() }), n = seed().notes.length;
  await a.p.focus("#app");
  await a.key("ArrowDown"); assert.match(await a.focus(), /^工作/);
  await a.key("ArrowDown"); assert.match(await a.focus(), /^身体/);
  await a.key("x"); assert.match(await a.focus(), /^一小块/, "the sheet takes the keys");
  await a.key("ArrowDown"); await a.key("ArrowDown"); await a.key("ArrowDown"); assert.equal(await a.focus(), "周日 12/20", "the middle one of seven, right under");
  await a.key("ArrowRight"); assert.equal(await a.focus(), "前天 12/21");
  await a.key("ArrowUp"); assert.match(await a.focus(), /^一大块/);
  await a.key("z"); assert.equal(await a.f.evaluate(() => !!document.querySelector(".over")), false, "B closes it");
  assert.equal((await a.save()).notes.length, n);
  for (let i = 0; i < 8 && await a.focus() !== "要做的"; i++) await a.key("ArrowDown");
  await a.key("ArrowLeft"); assert.equal(await a.focus(), "记一笔");
  await a.key("x"); assert.equal(await a.focus(), "工作", "which part: the first one");
  await a.key("z");
  for (let i = 0; i < 8 && await a.focus() !== "要做的"; i++) await a.key("ArrowDown");
  await a.key("ArrowRight"); assert.equal(await a.focus(), "按天看");
  await a.key("x"); assert.equal(await a.page(), "list");
  await a.shot("keys-list");
  await a.key("z"); assert.equal(await a.page(), "home");
  /* up from the rows: the left pie, then the week's own keys */
  for (let i = 0; i < 6 && await a.focus() !== "想要, 改"; i++) await a.key("ArrowUp");
  assert.equal(await a.focus(), "想要, 改");
  await a.key("ArrowUp"); assert.equal(await a.focus(), "前一周");
  await a.key("x"); assert.equal(await a.page(), "home old");
  await a.key("z"); assert.equal(await a.page(), "home", "B in an older week is back to this one");
  /* the cursor is the app's own: a controller's press is no reason for a browser to allow focus() */
  assert.equal(await a.f.evaluate(() => document.activeElement === document.body), true);
  /* the key under the cursor is ink with paper letters, all of it */
  await a.key("ArrowDown");
  const inv = await a.f.evaluate(() => [...document.querySelector(".cur").querySelectorAll("canvas")].every((c) => c.tp.inv));
  assert.equal(inv, true);
});

test("two-pies: a save that cannot be read or is newer is left alone", { skip, timeout: 60000 }, async (t) => {
  const context = await browser.newContext(); t.after(() => context.close());
  await context.addInitScript(() => { if (window.top === window) localStorage.setItem("lopda-dev:two-pies", JSON.stringify({ save: { v: 2, later: true } })); });
  const p = await context.newPage();
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=zh`); await sleep(900);
  const f = p.frames().find((x) => x !== p.mainFrame());
  assert.match(await f.evaluate(() => document.querySelector("canvas").getAttribute("aria-label")), /请先更新/);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:two-pies")).save), { v: 2, later: true });
});

const L = {
  zh: { next: "接着切", split: "切好了", prev: "前一周", now: "后一周", add: "记一笔", list: "按天看", note: "家人, 一小块", body: "身体", size: "一块", undo: "记下：身体 一块", del: "删掉", todo: "要做的", plus: "加一件", change: "改, ", no: "不了" },
  en: { next: "Now cut", split: "Done", prev: "The week before", now: "The week after", add: "Note", list: "By day", note: "Family, sliver", body: "Body", size: "slice", undo: "+ Body, slice", del: "Delete", todo: "To do", plus: "Add, ", change: "Edit, ", no: "Never mind" }
};
/* the English lines are tightest on the narrow screens; the tall ones are run once */
for (const [lang, w, h] of [["zh", 331, 359], ["zh", 331, 473], ["zh", 346, 650], ["zh", 386, 738], ["en", 331, 359], ["en", 331, 473]])
  test(`two-pies (${lang} ${w}x${h}): every page fits`, { skip, timeout: 60000 }, async (t) => {
    const k = L[lang], tag = `${lang}-${w}x${h}-`;
    const n = await open(t, { lang, w, h });
    await n.fits("pick"); await n.shot(tag + "1pick");
    await n.tap(k.next); await n.fits("split"); await n.shot(tag + "2split");
    await n.tap(k.split); await n.fits("an empty home");
    const a = await open(t, { lang, w, h, save: seed() });
    await a.fits("home"); await a.shot(tag + "3home");
    /* on the promised sizes the home needs no scrolling */
    if (h > 400) assert.equal(await a.f.evaluate(() => { const m = document.querySelector("main"); return m.scrollHeight - m.clientHeight <= 1; }), true, "the home fits without scrolling");
    await a.tap(k.body); await a.fits("sheet"); await a.shot(tag + "4sheet");
    await a.tap(k.size); await a.fits("noted"); await a.shot(tag + "5noted");
    await a.tap(k.undo); await a.fits("the note, from the line"); await a.tap(k.del); await a.fits("deleted");
    await a.tap(k.add); await a.fits("which part"); await a.shot(tag + "9which"); await a.key("z");
    await a.tap(k.prev); await a.fits("last week"); await a.shot(tag + "6week"); await a.tap(k.now);
    await a.tap(k.list); await a.fits("list"); await a.shot(tag + "7list");
    await a.tap(k.note); await a.fits("edit"); await a.shot(tag + "8edit"); await a.p.click("#back"); await sleep(60);
    const todo = [{ i: 1, a: "body", t: lang === "zh" ? "跑步三公里" : "Run 3 km", s: 2 }, { i: 2, a: "body", t: lang === "zh" ? "拉伸" : "Stretch", s: 1, r: 1 }, { i: 3, a: "hobby", t: lang === "zh" ? "学会弹一首歌" : "Learn a song", steps: [{ i: 4, t: lang === "zh" ? "副歌合上节拍" : "Chorus in time", s: 2 }] }];
    const b = await open(t, { lang, w, h, save: seed({ todo }) });
    await b.tap(k.body); await b.fits("a sheet with things"); await b.shot(tag + "10things"); await b.key("z");
    await b.tap(k.todo); await b.fits("todo"); await b.shot(tag + "11todo");
    await b.tap(todo[2].t); await b.fits("goal"); await b.shot(tag + "12goal"); await b.key("z");
    await b.tap(k.plus); await b.fits("a new thing"); await b.shot(tag + "13new"); await b.tap(k.no);
    await b.tap(k.change + todo[0].t); await b.fits("an old thing"); await b.shot(tag + "14old");
    await a.p.click("#help"); await sleep(60); await a.fits("help"); assert.equal(await a.page(), "help");
  });
