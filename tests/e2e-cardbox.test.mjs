// 卡片盒 / Card Box (runtime/apps/cardbox.js, decisions.md section 103): importing .apkg packages (tests/fixtures/apkg, made
// by Anki itself, content self-made), a sitting with pictures and sounds, re-importing (matched by guid: no duplicates,
// progress kept, missing media filled in), a crashed import's leftovers swept, the free-space check, the big-package
// question, deleting a box, and looking a word up on a card (section 104). Needs Playwright, which the repo does not
// depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-cardbox.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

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
  browser = await launchChromium(pw, { args: ["--autoplay-policy=no-user-gesture-required"] });
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* poll a page check that answers with a Promise (waitForFunction would take the Promise itself as true) */
async function until(p, fn, what) {
  for (let i = 0; i < 100; i++) { if (await p.evaluate(fn)) return; await sleep(100); }
  assert.fail("timed out: " + what);
}
const FIX = (n) => join(ROOT, "tests/fixtures/apkg", n);

async function open(t) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, locale: "zh-CN" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => ctx.close());
  await p.goto(`${base}/runtime/?debug`);
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  /* Card Box never reads every imported Blob to sum sizes */
  await p.evaluate(() => { const I = window.LopdaPlatform.imports, u = I.usage.bind(I); window.__usage = 0; I.usage = (x) => (window.__usage++, u(x)); });
  const launch = async () => {
    await p.locator(".app", { hasText: "卡片盒" }).first().click();
    await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.loaded && !document.getElementById("v-cardbox").hidden);
  };
  await launch();
  const B = (fn, arg) => p.evaluate(fn, arg);
  const page = () => B(() => window.LOPDA_DEBUG.cardbox.B.page);
  const imported = async (file, then = "box") => {
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.evaluate(() => {
      const b = [...document.querySelectorAll("#cb-root button")].find((x) => /导入卡组|重新导入|接着导入/.test(x.textContent));
      b.click();
    })]);
    await chooser.setFiles(FIX(file));
    if (then) await p.waitForFunction((pg) => { const b = window.LOPDA_DEBUG.cardbox.B; return !b.busy && b.page === pg; }, then, { timeout: 20000 });
  };
  const keys = (prefix) => B((x) => Promise.all([window.LopdaPlatform.files.keys(x), window.LopdaPlatform.imports.keys(x)]).then((r) => ({ files: r[0].sort(), imports: r[1].sort() })), prefix);
  const boxes = () => B(() => window.LP.S.db.collection("data/users/local/cardbox/boxes").get().then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data()))));
  const toast = () => B(() => document.getElementById("toast").textContent);
  const key = async (...names) => { for (const b of names) { await B((x) => { window.LOPDA_DEBUG.setButton(x, true); window.LOPDA_DEBUG.setButton(x, false); }, b); await sleep(80); } };
  return { p, errors, launch, page, imported, keys, boxes, toast, key, B };
}

test("import a package, learn a few cards with pictures and sounds, and keep the progress", { skip }, async (t) => {
  const { p, errors, imported, keys, boxes, toast, key, B, page } = await open(t);
  await imported("modern.apkg");
  const bx = await boxes();
  assert.equal(bx.length, 1);
  assert.equal(bx[0].name, "Lo-PDA Test");
  assert.equal(bx[0].notes, 9); assert.equal(bx[0].cards, 14);
  const id = bx[0].id, k = await keys(`cardbox/${id}/`);
  assert.deepEqual(k.files, [`cardbox/${id}/${bx[0].gen}/meta`, `cardbox/${id}/${bx[0].gen}/n0`]);
  assert.equal(k.imports.length, 5, "4 pictures and a sound kept as imported files");
  /* the shelf's total comes from the box document, never from reading every Blob (that froze an iPhone at 10,000 cards) */
  assert.equal(await B(() => window.__usage), 0);
  const real = await B(() => window.LopdaPlatform.imports.all().then((l) => l.reduce((n, x) => n + x.value.size, 0)));
  assert.equal(bx[0].mbytes, real);
  assert.match(await p.locator("#cb-root").textContent().catch(() => ""), /./);
  assert.match(await toast(), /导入了「Lo-PDA Test」：14 张卡/);
  /* the box: 14 new cards, 14 for today (under 20 new a day), the decks to pick from */
  assert.match(await p.locator(".cb-today").textContent(), /今天 14 张/);
  assert.equal(await p.locator(".cb-slot").count(), 6);
  await key("a");
  assert.equal(await page(), "card");
  /* walk the cards until one with a picture: it is dithered into the four tones only */
  let seenPic = false, seenSound = false;
  for (let i = 0; i < 14 && (i < 3 || !(seenPic && seenSound)); i++) {
    await key("a");
    await sleep(300);
    if (await p.locator(".cb-face canvas.cb-pic").count()) {
      seenPic = true;
      const tones = await p.evaluate(() => {
        const c = document.querySelector(".cb-face canvas.cb-pic"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = new Set();
        for (let j = 0; j < d.length; j += 4) s.add(d[j] + "," + d[j + 1] + "," + d[j + 2]);
        return [...s];
      });
      assert.ok(tones.every((x) => ["31,42,20", "74,90,50", "125,138,88", "163,173,126"].includes(x)), tones.join(" "));
    }
    if (await p.locator(".cb-face .cb-sound:not([disabled])").count()) {
      seenSound = true;
      await p.waitForFunction(() => { const a = window.LOPDA_DEBUG.cardbox.AU.el; return a && /^blob:/.test(a.src); });
    }
    await key(i === 0 ? "start" : "a");   /* the first one forgotten, the rest known */
  }
  assert.ok(seenPic && seenSound, "a picture and a sound were shown");
  await sleep(300);   /* the last answer's writes */
  const prog = await B((x) => window.LP.S.db.collection(`data/users/local/cardbox/boxes/${x}/progress`).get().then((q) => q.docs.map((d) => [d.id, d.data()])), id);
  const entries = prog.filter(([n]) => n !== "day").flatMap(([, v]) => Object.values(v.cards));
  assert.ok(entries.length >= 2);
  assert.ok(entries.every((e) => e[0] === 1), "every first answer lands in compartment 1");
  const day = prog.find(([n]) => n === "day")[1];
  assert.equal(day.fresh, entries.length, JSON.stringify(prog));
  /* the card markup is the cleaned one: no attributes but data-m */
  assert.equal(await p.locator(".cb-face [style], .cb-face [onclick], .cb-face script").count(), 0);
  assert.deepEqual(errors, []);
});

test("re-import: the same deck again adds nothing, keeps progress; missing media come back", { skip }, async (t) => {
  const { p, errors, imported, keys, boxes, toast, key, B, page } = await open(t);
  await imported("modern.apkg");
  const [box] = await boxes();
  await key("a"); await key("a"); await key("a"); await sleep(200);   /* one card known */
  const before = await B((x) => window.LP.S.db.collection(`data/users/local/cardbox/boxes/${x}/progress`).get().then((q) => q.docs.length), box.id);
  await key("b");
  assert.equal(await page(), "box");
  /* the same package, then the legacy export of the same notes: matched by guid to this box, nothing added */
  await key("start"); assert.equal(await page(), "menu");
  await imported("modern.apkg");
  assert.match(await toast(), /已经是最新的/);
  await key("b"); await imported("legacy.apkg");
  const all = await boxes();
  assert.equal(all.length, 1, "no second box");
  assert.equal(all[0].notes, 9);
  assert.notEqual(all[0].gen, box.gen, "written under a new gen");
  const k = await keys(`cardbox/${box.id}/`);
  assert.ok(k.files.every((x) => x.includes(`/${all[0].gen}/`)), "the old gen is gone: " + k.files.join(" "));
  const after = await B((x) => window.LP.S.db.collection(`data/users/local/cardbox/boxes/${x}/progress`).get().then((q) => q.docs.length), box.id);
  assert.equal(after, before, "progress untouched");

  /* a restore without imported files: the pictures and sounds are gone */
  await B((x) => window.LopdaPlatform.imports.delPrefix(`cardbox/${x}/`), box.id);
  await key("b"); await p.locator("#cb-root .cb-list button").first().click();
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "box");
  assert.match(await p.locator(".cb-warn").textContent(), /缺 5 个图片和声音.*legacy\.apkg/);
  await key("a");
  for (let i = 0; i < 14; i++) {
    await key("a"); await sleep(150);
    if (await p.locator(".cb-face .cb-missing").count()) break;
    await key("a");
  }
  assert.ok(await p.locator(".cb-face .cb-missing").count(), "a placeholder where the picture was");
  await key("b"); await key("start"); await imported("modern.apkg");
  assert.match(await toast(), /补回图片和声音 5 个/);
  assert.equal((await keys(`cardbox/${box.id}/m/`)).imports.length, 5);
  assert.equal(await p.locator(".cb-warn").count(), 0);
  assert.equal((await boxes()).length, 1);
  assert.deepEqual(errors, []);
});

test("leftovers of a killed import are swept; a full phone and a big package are asked about first", { skip }, async (t) => {
  const { p, errors, launch, imported, keys, boxes, toast, B, page } = await open(t);
  await imported("anki2.apkg");
  const [box] = await boxes();
  /* what a page killed mid-import leaves: parts of a box that has no document, and an old gen of a kept box */
  await B((x) => Promise.all([
    window.LopdaPlatform.files.put("cardbox/ghost/g1/meta", { types: {} }),
    window.LopdaPlatform.imports.put("cardbox/ghost/m/a.png", new Blob([new Uint8Array(10)], { type: "image/png" })),
    window.LopdaPlatform.files.put(`cardbox/${x}/oldgen/n0`, [])]), box.id);
  await p.reload(); await p.waitForFunction(() => window.LP && window.LP.S.db);
  await launch();
  await until(p, () => window.LopdaPlatform.files.keys("cardbox/").then((k) => !k.some((x) => /ghost|oldgen/.test(x))), "sweep");
  const k = await keys("cardbox/");
  assert.ok(!k.imports.some((x) => x.includes("ghost")));
  assert.equal(k.imports.length, 5, "the kept box's media stay");
  assert.equal(k.files.length, 2);

  /* not enough room: refused before anything is read */
  await p.evaluate(() => { navigator.storage.estimate = () => Promise.resolve({ quota: 30e6, usage: 29e6 }); });
  await imported("modern.apkg", null);
  await p.waitForFunction(() => /空间不够/.test(document.getElementById("toast").textContent));
  assert.equal((await boxes()).length, 1);
  await p.evaluate(() => { navigator.storage.estimate = () => Promise.resolve({ quota: 1e10, usage: 0 }); });

  /* a big package (the line lowered for the test) is asked about once; B cancels, A goes on */
  await B(() => { window.LOPDA_DEBUG.cardbox.B.big = 1000; });
  await imported("modern.apkg", null);
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "big");
  assert.match(await p.locator(".cb-ask").textContent(), /这个卡组有 58 KB/);
  await B(() => { window.LOPDA_DEBUG.setButton("b", true); window.LOPDA_DEBUG.setButton("b", false); });
  assert.equal(await page(), "shelf");
  assert.equal((await boxes()).length, 1);
  await imported("modern.apkg", null);
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "big");
  await B(() => { window.LOPDA_DEBUG.setButton("a", true); window.LOPDA_DEBUG.setButton("a", false); });
  await p.waitForFunction(() => { const b = window.LOPDA_DEBUG.cardbox.B; return !b.busy && b.page === "box"; });
  /* anki2.apkg and modern.apkg hold the same notes: still one box */
  assert.equal((await boxes()).length, 1);
  assert.match(await toast(), /已经是最新的/);

  /* delete: the box, its progress and all its parts go */
  await B(() => { const s = window.LOPDA_DEBUG.setButton; s("start", true); s("start", false); });
  await B(() => { const s = window.LOPDA_DEBUG.setButton; s("down", true); s("down", false); s("a", true); s("a", false); });
  assert.equal(await page(), "del");
  await B(() => { const s = window.LOPDA_DEBUG.setButton; s("a", true); s("a", false); });
  await until(p, () => window.LopdaPlatform.files.keys("cardbox/").then((k) => !k.length), "files gone");
  await until(p, () => window.LopdaPlatform.imports.keys("cardbox/").then((k) => !k.length), "imports gone");
  assert.deepEqual(await boxes(), []);
  assert.equal(await page(), "shelf");
  assert.deepEqual(errors, [], errors.join("\n"));
});

test("an import that stops halfway keeps what it stored: listed, thrown away on request, or taken up again", { skip }, async (t) => {
  const { p, errors, launch, imported, keys, boxes, toast, B, page } = await open(t);
  /* the page left mid-import: the media are written a batch at a time; the batch holding the third one is cut after the
     first two, as a suspended page's would be */
  const breakAt = (n) => B((x) => {
    const I = window.LopdaPlatform.imports, many = I.putMany.bind(I); let i = 0;
    I.putMany = (list) => {
      if (i + list.length < x) { i += list.length; return many(list); }
      const ok = list.slice(0, x - 1 - i); i = x;
      return many(ok).then(() => Promise.reject({ code: "aborted", message: "aborted" }));
    };
    window.__unbreak = () => { I.putMany = many; };
  }, n);
  await breakAt(3);
  /* straight to the page that goes on or deletes, with the reason and buttons a finger can press */
  await imported("modern.apkg", "pend");
  assert.match(await p.locator("#cb-root").textContent(), /导入失败：aborted/);
  assert.equal(await p.locator("#cb-root .cb-acts button", { hasText: "接着导入" }).count(), 1);
  assert.equal((await boxes()).length, 0);
  assert.equal((await keys("cardbox/")).imports.length, 2, "the two written are kept");
  /* a restart does not sweep them: they are listed first on the shelf */
  await p.reload(); await p.waitForFunction(() => window.LP && window.LP.S.db); await launch();
  await sleep(300);
  assert.equal((await keys("cardbox/")).imports.length, 2);
  assert.match(await p.locator("#cb-root .cb-pend").textContent(), /未完成：modern.apkg/);
  /* thrown away on request, one tap */
  await p.locator("#cb-root .cb-acts button", { hasText: "全部删掉" }).click();
  await until(p, () => window.LopdaPlatform.imports.keys("cardbox/").then((k) => !k.length), "pending media gone");
  assert.equal(await p.locator("#cb-root .cb-pend").count(), 0);
  /* stopped again, then the same file taken up: the stored ones are not written twice, the box is whole */
  await breakAt(4);
  await imported("modern.apkg", "pend");
  await B(() => window.__unbreak());
  await B(() => { const I = window.LopdaPlatform.imports, many = I.putMany.bind(I); window.__puts = []; I.putMany = (list) => { list.forEach((f) => window.__puts.push(f.key)); return many(list); }; });
  await imported("modern.apkg");
  const puts = await B(() => window.__puts);
  assert.equal(puts.length, 2, "only the two missing: " + puts.join(" "));
  const bx = await boxes();
  assert.equal(bx.length, 1); assert.equal(bx[0].cards, 14);
  assert.equal((await keys("cardbox/")).imports.length, 5);
  assert.equal(await B(() => window.LP.S.db.collection("data/users/local/cardbox/pending").get().then((q) => q.docs.length)), 0);
  assert.match(await p.locator(".cb-today").textContent(), /今天 14 张/);
  assert.deepEqual(errors, []);
});

test("an import is cancelled halfway: what it stored is kept, one key throws it away", { skip }, async (t) => {
  const { p, errors, imported, keys, boxes, toast, B, page } = await open(t);
  /* the first batch's write waits until the test lets it go, so the import page is up with its 取消 key */
  await B(() => {
    const I = window.LopdaPlatform.imports, many = I.putMany.bind(I);
    window.__go = null;
    I.putMany = (list) => new Promise((r) => { window.__go = r; }).then(() => many(list));
  });
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.evaluate(() => {
    const b = [...document.querySelectorAll("#cb-root button")].find((x) => /导入卡组/.test(x.textContent));
    b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); b.click();
  })]);
  await chooser.setFiles(FIX("modern.apkg"));
  await until(p, () => !!window.__go, "first batch");
  assert.equal(await page(), "import");
  await B(() => { const s = window.LOPDA_DEBUG.setButton; s("b", true); s("b", false); });
  assert.match(await p.locator("#cb-root").textContent(), /正在停下/);
  await B(() => window.__go());
  await until(p, () => window.LOPDA_DEBUG.cardbox.B.page === "pend", "pend page: " );
  assert.match(await p.locator("#cb-root").textContent(), /取消了/);
  assert.equal((await boxes()).length, 0);
  assert.ok((await keys("cardbox/")).imports.length > 0, "the stored batch is kept");
  await B(() => { const s = window.LOPDA_DEBUG.setButton; s("start", true); s("start", false); });
  await until(p, () => window.LopdaPlatform.imports.keys("cardbox/").then((k) => !k.length), "cancelled media gone");
  assert.equal(await page(), "shelf");
  assert.deepEqual(errors, []);
});

test("the day's new cards used up: 10 more on request; HOME must be held while a card is up", { skip }, async (t) => {
  const { p, errors, imported, boxes, key, B, page } = await open(t);
  await imported("modern.apkg");
  const [box] = await boxes();
  /* 20 new cards already shown today */
  await B((id) => {
    const D = window.LopdaCardBox.day(Date.now()), B = window.LOPDA_DEBUG.cardbox.B;
    B.cur.day = { day: D, fresh: 20 };
    return window.LP.S.db.doc(`data/users/local/cardbox/boxes/${id}/progress/day`).set({ day: D, fresh: 20 });
  }, box.id);
  await key("b"); await key("a");   /* back to the shelf and in again: the box page reads the day anew */
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "box");
  assert.match(await p.locator(".cb-today").textContent(), /再学 10 张/);
  await key("a");
  assert.equal(await page(), "card");
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.sit.left()), 10);
  const day = await B((id) => window.LP.S.db.doc(`data/users/local/cardbox/boxes/${id}/progress/day`).get().then((d) => d.data()), box.id);
  assert.equal(day.extra, 10);
  /* no second row of answer buttons: the soft keys carry them */
  assert.equal(await p.locator("#cb-root .cb-answer").count(), 0);
  /* a tap on HOME only tells to hold it */
  await p.locator("#home-key").click();
  await sleep(200);
  assert.equal(await p.locator("#v-cardbox").isHidden(), false);
  assert.match(await p.locator("#toast").textContent(), /按住 HOME/);
  assert.deepEqual(errors, []);
});

/* decisions.md section 104: a word on a card looked up through LP.dict, as in the reader; the card, its answer and the
   progress are left alone */
test("look a word up on a card: long press or ▼ selects, A opens the entry, START keeps it in the word book", { skip }, async (t) => {
  const { p, errors, imported, boxes, key, B, page } = await open(t);
  await imported("modern.apkg");
  const [box] = await boxes();
  await key("a");
  assert.equal(await page(), "card");
  const front = (await p.locator(".cb-face").innerText()).trim();
  const progress = () => B((id) => window.LP.S.db.collection(`data/users/local/cardbox/boxes/${id}/progress`).get().then((q) => q.docs.length), box.id);
  const before = await progress();
  /* ▼: the cursor on the first word, the soft keys the selection's */
  await key("down");
  assert.equal(await B(() => !!window.LOPDA_DEBUG.cardbox.SEL.s), true);
  assert.equal(await p.locator(".cb-face mark").count(), 1);
  assert.match(await p.locator("#cb-keys").textContent(), /查词/);
  /* A let go: the entry in the lower half */
  await B(() => { window.LOPDA_DEBUG.setButton("a", true); window.LOPDA_DEBUG.setButton("a", false); });
  await p.waitForFunction(() => { const d = window.LOPDA_DEBUG.cardbox.LOOK.def; return d && d.results; }, null, { timeout: 15000 });
  const def = await B(() => { const d = window.LOPDA_DEBUG.cardbox.LOOK.def; return { word: d.word, n: d.results.length }; });
  assert.ok(front.toLowerCase().includes(def.word.toLowerCase()), `${def.word} is on the card "${front}"`);
  assert.equal(await p.locator("#cb-def").isHidden(), false);
  if (def.n) {
    /* START: into the shared word book, and out again */
    await key("start");
    assert.equal(await B((w) => window.LP.dict.inBook(w), def.word), true);
    await key("start");
    assert.equal(await B((w) => window.LP.dict.inBook(w), def.word), false);
  }
  /* B: back to the selection; B again: the card as it was, not turned, nothing answered */
  await key("b");
  assert.equal(await p.locator("#cb-def").isHidden(), true);
  assert.equal(await B(() => !!window.LOPDA_DEBUG.cardbox.SEL.s), true);
  await key("b");
  assert.equal(await B(() => !!window.LOPDA_DEBUG.cardbox.SEL.s), false);
  assert.equal(await page(), "card");
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.side), "q");
  assert.equal(await p.locator(".cb-face mark").count(), 0);
  /* a long press on the word: selected, and the click after it does not turn the card */
  const r = await p.evaluate(() => {
    const f = document.querySelector(".cb-face"), w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode()) && !/\w/.test(n.data));
    const m = /\w+/.exec(n.data), rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
    const b = rg.getClientRects()[0]; return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  await p.mouse.move(r.x, r.y); await p.mouse.down(); await sleep(700); await p.mouse.up();
  await sleep(150);
  assert.equal(await B(() => !!window.LOPDA_DEBUG.cardbox.SEL.s), true);
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.side), "q");
  /* a tap puts the selection away; the next tap turns the card */
  await p.mouse.click(r.x, r.y); await sleep(150);
  assert.equal(await B(() => !!window.LOPDA_DEBUG.cardbox.SEL.s), false);
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.side), "q");
  await p.mouse.click(r.x, r.y); await sleep(150);
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.side), "a");
  assert.equal(await progress(), before, "looking up wrote no progress");
  assert.deepEqual(errors, []);
});

/* decisions.md section 105: the sample deck on an empty shelf, imported like any package; deleted, it is offered again */
test("the sample deck: one tap on an empty shelf, an ordinary box with pictures, offered again once deleted", { skip }, async (t) => {
  const { p, errors, boxes, keys, B, page, key } = await open(t);
  assert.equal(await p.locator("#cb-root button", { hasText: "试试示例卡组" }).count(), 1);
  await key("down");   /* the d-pad reaches it too: import, then the sample */
  assert.equal(await B(() => window.LOPDA_DEBUG.cardbox.B.pick), 1);
  await key("a");
  await p.waitForFunction(() => { const b = window.LOPDA_DEBUG.cardbox.B; return !b.busy && b.page === "box"; }, null, { timeout: 20000 });
  const [box] = await boxes();
  assert.equal(box.file, "cardbox-sample.apkg");
  assert.ok(box.cards >= 60, `${box.cards} cards`);
  assert.equal((await keys(`cardbox/${box.id}/m/`)).imports.length, 6);
  assert.match(box.name, /旅行英语示例/);
  /* fixed guids, so a later version of the file merges into this box */
  const notes = await B((x) => window.LopdaPlatform.files.get(`cardbox/${x.id}/${x.gen}/n0`), box);
  assert.ok(notes.every((n) => /^lopda-sample\//.test(n.g)), notes.slice(0, 3).map((n) => n.g).join(" "));
  /* a picture on the back of a word card, in the four tones */
  await key("a");
  assert.equal(await page(), "card");
  let pic = false;
  for (let i = 0; i < 12 && !pic; i++) {
    await key("a"); await sleep(300);
    pic = (await p.locator(".cb-face canvas.cb-pic").count()) > 0;
    await key("a");
  }
  assert.ok(pic, "a scene picture was shown");
  /* deleted: the shelf offers it again */
  await key("b"); await key("start");
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "menu");
  await key("down", "a");
  assert.equal(await page(), "del");
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "shelf");
  assert.equal(await p.locator("#cb-root button", { hasText: "试试示例卡组" }).count(), 1);
  assert.deepEqual(errors, []);
});
