// Pet upgrade M0-M3 (docs/design/pet-ai-upgrade.md, decisions.md section 153): AI recipe gifts with one retry, item state
// and first-person notes; the once-a-day call and privacy whitelist; notebook + taught memories; three display spots with
// immediate placement; the little stove and favourite dish; four-tone card export; the home parcel icon. Uses a fake LP.ai,
// never a real network call. Needs Playwright (skipped without it):
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-pet-ai.test.mjs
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

const SW_NOISE = /service worker|ServiceWorker|sw\.js/i;
const PET_TONES = ["31,42,20,255", "74,90,50,255", "125,138,88,255", "163,173,126,255"];

const idb = {
  doc: (p, path) => p.evaluate((path) => new Promise((res, rej) => { const r = indexedDB.open("lopda"); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").get(path); g.onsuccess = () => { r.result.close(); res(g.result ? g.result.data : null); }; }; }), path),
  setDoc: (p, path, data) => p.evaluate(({ path, data }) => new Promise((res, rej) => { const r = indexedDB.open("lopda"); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const tx = r.result.transaction("docs", "readwrite"); tx.objectStore("docs").put({ path, parent: path.slice(0, path.lastIndexOf("/")), data });
      tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; }), { path, data }),
  under: (p, parent) => p.evaluate((parent) => new Promise((res) => { const r = indexedDB.open("lopda");
    r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").index("parent").getAll(parent); g.onsuccess = () => { r.result.close(); res(g.result.map((x) => x.data)); }; }; }), parent),
  underPaths: (p, parent) => p.evaluate((parent) => new Promise((res) => { const r = indexedDB.open("lopda");
    r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").index("parent").getAll(parent); g.onsuccess = () => { r.result.close(); res(g.result.map((x) => ({ path: x.path, data: x.data }))); }; }; }), parent)
};

async function openPage(t, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } }, opts));
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  t.after(() => ctx.close().catch(() => {}));
  return { p, errors };
}
/* 09:00, before the outing hours (10 to 17, tests/petsim.test.mjs): the hour of the day's outing comes from the pet's
   birth to the millisecond, so at 10:00 about one new pet in fifteen walks out during the test, and a room whose pet is
   out opens no souvenir card */
const MORNING = new Date(2026, 11, 25, 9, 0).getTime();
async function boot(p, atMs) {
  if (atMs) await p.clock.install({ time: new Date(atMs) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
}
const openPet = async (p) => {
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG && LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.waitForTimeout(150);
};
const key = async (p, ...bs) => {
  for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(80); }
};
const noScroll = async (p, label) => {
  const m = await p.evaluate(() => {
    const v = document.getElementById("v-pet");
    return { sh: v.scrollHeight, ch: v.clientHeight, sw: v.scrollWidth, cw: v.clientWidth };
  });
  assert.ok(m.sh <= m.ch && m.sw <= m.cw, `${label} fits without view scrolling: ${JSON.stringify(m)}`);
};
const fourTones = async (p) => {
  const bad = await p.evaluate(() => {
    const tones = ["31,42,20,255", "74,90,50,255", "125,138,88,255", "163,173,126,255"], out = new Set();
    document.querySelectorAll("#v-pet canvas").forEach((c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) out.add(`${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3]}`);
    });
    return [...out].filter((x) => !tones.includes(x));
  });
  assert.deepEqual(bad, [], "only four tones on pet canvases");
};

test("pet AI: a recipe gift with one retry makes kit pixels, a state and a note; its diary lands in 小本本; privacy holds", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await openPage(t);
  const start = new Date(2026, 11, 25, 9, 0).getTime();
  const recipeAns = JSON.stringify({
    base: "瓶子", wrap: "丝带", deco: "星星", state: "sprout",
    name: "USB 暖瓶", line: "系着丝带的小瓶子，摆在架子上会慢慢发芽。", note: "今天桥洞下比家里暖和，这个留给你。",
    where: "旧桥洞", diary: "今天桥洞下面的风小很多。我看见一只麻雀站在栏杆上，尾巴一翘一翘的。"
  });

  await p.addInitScript(() => {
    window.__aiCalls = []; window.__answers = [];
    const fake = {
      on: () => true, err: () => "", watch: () => {},
      ask: (o) => {
        window.__aiCalls.push(o);
        let q = [];
        try { q = JSON.parse(localStorage.getItem("__petAiAnswers") || "[]"); } catch (e) {}
        const text = q.length ? q.shift() : "{}";
        try { localStorage.setItem("__petAiAnswers", JSON.stringify(q)); } catch (e) {}
        const pr = Promise.resolve(text); pr.stop = () => {}; return pr;
      }
    };
    let lp;
    Object.defineProperty(window, "LP", {
      configurable: true, get() { return lp; },
      set(v) { lp = v; try { Object.defineProperty(v, "ai", { configurable: true, get() { return fake; }, set() {} }); } catch (e) {} }
    });
  });
  await boot(p, start);
  await idb.setDoc(p, "data/users/local/dict", { order: ["ecdict"], disabled: [], history: [], words: [{ w: "snow", t: Date.now() }] });
  await idb.setDoc(p, "data/users/local/notes/items/secret9", { body: "秘密紫河豚今天来电话", created: Date.now(), updated: Date.now() });
  await idb.setDoc(p, "data/users/local/calendar/days/priv1", { name: "私密纪念日名称", month: 12, day: 26, lunar: false, leap: false });
  await idb.setDoc(p, "data/users/local/reader/books/privbook", { title: "机密书名XYZ", author: "", lang: "zh", chars: 1000, lens: 1, imgs: 0, added: Date.now(), opened: Date.now(), pos: { ch: 0, p: 0, c: 0 }, pct: 5, marks: [] });
  /* a kept-well baby with care 1 on a day whose AI gate is open */
  const egg = await p.evaluate((start) => {
    const P = window.LopdaPet;
    for (let k = 0; k < 400; k++) {
      const s = P.fresh(start - k * 1000, P.rng(31)); s.care = 1;
      if (P.aiSouvenirAllowed(s.born, P.dayKey(start, -new Date(start).getTimezoneOffset()), 1)) { s.last = start; return s; }
    }
    return null;
  }, start);
  assert.ok(egg, "found a birth seed with an open AI gate today");
  await idb.setDoc(p, "data/users/local/pet", egg);
  await idb.setDoc(p, "data/users/local/usage", { counts: { reader: 3 } });
  await p.evaluate((list) => localStorage.setItem("__petAiAnswers", JSON.stringify(list)), ["{\"name\":\"少了一句\"}", recipeAns]);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  await p.evaluate(() => { LOPDA_DEBUG.pet.hatch(); LOPDA_DEBUG.pet.setStats(5, 5); LOPDA_DEBUG.pet.forceOuting(); });
  await p.waitForFunction(() => { const s = LOPDA_DEBUG.pet.save(); return s && s.today && s.today.outPhase === "" && s.today.back === true; }, null, { timeout: 25000 });

  const docs = await idb.under(p, "data/users/local/pet/souvenirs");
  assert.equal(docs.length, 1, "one AI souvenir saved");
  const d = docs[0];
  assert.equal(d.ai, true);
  assert.equal(d.name.zh, "USB 暖瓶", "short Latin token in a Chinese name is allowed");
  assert.ok(d.note && d.note.zh.includes("桥洞下"), "the pet's own note is stored on the gift");
  assert.ok(d.state && Array.isArray(d.state.layers), "AI recipe gift carries an item state template");
  assert.match(d.px, /^[0-3]{256}$/);
  assert.ok(await p.evaluate((doc) => !!window.LopdaPetState.validate(doc.state, doc.px), d), "stored state validates against stored px");

  const calls = await p.evaluate(() => window.__aiCalls);
  assert.equal(calls.length, 2, "first bad answer triggered exactly one retry");
  assert.equal(calls[0].quick, true); assert.equal(calls[0].json, true); assert.equal(calls[0].use, "pet");
  assert.equal(calls[1].messages.length, calls[0].messages.length + 2, "retry appends assistant answer and fix hint");
  for (const c of calls) {
    assert.match(c.messages[1].content, /这周主人做过：.*read/, "both tries say what its owner did since the last request");
    const raw = JSON.stringify(c.messages);
    for (const secret of ["秘密紫河豚", "私密纪念日名称", "机密书名XYZ", "secret9", "privbook"]) assert.ok(!raw.includes(secret), "never leaks " + secret);
  }

  const save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  const aiNotes = save.notes.filter((n) => n.kind === "ai");
  assert.equal(aiNotes.length, 1, "the gift's diary entry went into 小本本");
  assert.ok(aiNotes[0].text.includes("麻雀"));
  const rows = await idb.underPaths(p, "data/users/local/pet/souvenirs");
  const savedId = rows[0].path.split("/").pop();
  assert.equal(aiNotes[0].itemId, savedId, "the diary note links to the gift's document id");

  /* card shows the pet's note and immediate placement; four tones and 331x359 fit */
  await p.evaluate(() => LOPDA_DEBUG.pet.souvShelf(null));
  await p.locator("#pet-keys .sk-start").click();
  await p.locator('#pet-panel .pet-menu[data-sub="box"]').click();
  await key(p, "a");
  assert.match(await p.locator("#pet-panel").innerText(), /桥洞下比家里暖和/);
  await fourTones(p);
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  await noScroll(p, "souvenir card at 331x359");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet AI: a closed mood gate makes no AI call and falls back to the ordinary weekly local roll, never worse than no AI", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet, d = new Date(); d.setHours(9, 0, 0, 0);
    const start = d.getTime(), born = start - 5 * 86400000, s = P.fresh(born, P.rng(77));
    s.stage = "baby"; s.opened = 2; s.name = "芯仔"; s.hunger = 1; s.joy = 1; s.mess = 2; s.care = 0.1;
    for (let i = 0; i < 2000; i++) {
      const t = start + i * 86400000, dt = new Date(t), key = P.dayKey(t, -dt.getTimezoneOffset());
      const o = P.outingToday(s, key);
      if (!o || P.aiSouvenirAllowed(s.born, key, s.care)) continue;
      const seed = (P.daySeed(s.born, key) ^ 0x5bd1e995) >>> 0;
      const local = P.souvenirLocalChance(s) * P.souvenirMood(s.care);
      if (P.rng(seed)() >= local) continue;
      s.last = t; s.lastDay = null; s.boxSeen = 0;
      s.today = { day: key, shown: null, shownYesterday: null, picked: false, pick: null, used: false, rewarded: false, ai: false, out: null, back: false, snacks: 0, pats: 0, played: 0, burp: false, shelf: false, cared: true, outEmpty: false };
      return { save: s, key, hour: o.hour, at: new Date(t).setHours(o.hour, 5, 0, 0) };
    }
    return null;
  });
  assert.ok(plan, "found a day where AI gate fails but the local roll passes");
  await p.addInitScript(() => {
    window.__aiCalls = 0;
    const fake = { on: () => true, err: () => "", watch: () => {}, ask: () => { window.__aiCalls++; return Promise.resolve("{}"); } };
    let lp;
    Object.defineProperty(window, "LP", { configurable: true, get() { return lp; }, set(v) { lp = v; try { Object.defineProperty(v, "ai", { configurable: true, get() { return fake; }, set() {} }); } catch (e) {} } });
  });
  await idb.setDoc(p, "data/users/local/pet", plan.save);
  await p.clock.setSystemTime(new Date(plan.at));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction((hour) => { const s = LOPDA_DEBUG.pet.save(); return s && s.today && s.today.out === hour && s.today.back === false; }, plan.hour, { timeout: 10000 });
  assert.equal(await p.evaluate(() => window.__aiCalls), 0, "no AI call when mood gate closed");
  const docs = await idb.under(p, "data/users/local/pet/souvenirs");
  assert.equal(docs.length, 1, "ordinary built-in roll still brought its souvenir home");
  assert.equal(docs[0].ai, false);
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.save())).today.outSouv !== null, true);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet menu & memory: four START rows by keys, teach a phrase, see it on 状态, forget with SELECT, fits 331x359", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(200);

  await key(p, "start");
  const subs = await p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.getAttribute("data-sub")));
  assert.deepEqual(subs, ["book", "look", "box", "say"]);
  assert.match(await p.locator("#pet-keys .sk-a span").innerText(), /打开/);
  await key(p, "up");   /* wraps to last: say */
  await key(p, "a");
  assert.equal(await p.locator("#pet-say-input").count(), 1);
  await p.locator("#pet-say-input").fill("今天看见小猫在晒太阳");
  await key(p, "a");    /* hardware A saves */
  let save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.taught.length, 1);
  assert.equal(save.taught[0].text, "今天看见小猫在晒太阳");
  assert.ok(save.notes.some((n) => n.kind === "taught"));
  await key(p, "b");    /* say -> START menu on say */
  assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), "say");
  await key(p, "b");
  assert.ok(await p.isHidden("#pet-panel"));

  /* down to look (0 + 1), A opens 状态 with the remembered phrase; SELECT forgets it */
  await key(p, "start", "down", "a");
  assert.match(await p.locator("#pet-panel").innerText(), /晒太阳/);
  await p.locator("#pet-keys .sk-select").click();
  await p.waitForTimeout(120);
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.taught.length, 0, "SELECT forgot the latest taught phrase");
  assert.match(await p.locator("#pet-panel").innerText(), /还没听你说悄悄话/);
  await fourTones(p);

  await key(p, "b");   /* from look back to START menu, cursor still on 状态 */
  assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), "look");

  for (const sub of ["book", "box", "say"]) {
    if (await p.locator('#pet-panel .pet-menu[data-sub="' + sub + '"]').count() === 0) {
      if (!(await p.locator("#pet-panel").isHidden())) await key(p, "b");
      await key(p, "start");
    }
    await p.locator(`#pet-panel .pet-menu[data-sub="${sub}"]`).click();
    await p.waitForTimeout(80);
    await p.setViewportSize({ width: 375, height: 587 });
    await p.waitForTimeout(100);
    await noScroll(p, `${sub} at 331x359`);
    await p.setViewportSize({ width: 390, height: 844 });
  }
  await key(p, "b");   /* say -> START menu on say row */
  assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), "say");
  await key(p, "b");   /* START menu -> room */
  assert.ok(await p.isHidden("#pet-panel"));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet 小本本: entries open, a gift note jumps to its souvenir card and B returns to the notebook entry", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  const packItem = await p.evaluate(() => {
    const e = window.LopdaPetSouv.byId("key");
    const map = { k: "0", d: "1", m: "2", p: "3", ".": "3" };
    return { px: e.grid.map((r) => r.split("").map((c) => map[c]).join("")).join(""), name: { zh: "钥匙", en: "Key" }, line: { zh: "旧钥匙。", en: "Old key." } };
  });
  await idb.setDoc(p, "data/users/local/pet/souvenirs/k1", Object.assign({ at: Date.UTC(2026, 11, 24), day: "2026-12-24", ai: true }, packItem, { note: { zh: "给你留着开门。", en: "To open a door." } }));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  const s = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  s.notes = [{ id: "na1", day: "2026-12-25", kind: "ai", text: "今天出门遇到了一把钥匙，想起你家也有一把。", itemId: "k1" }, { id: "nb1", day: "2026-12-24", kind: "day", text: "昨天晒了太阳。" }];
  await idb.setDoc(p, "data/users/local/pet", s);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);

  await key(p, "start", "a");   /* first row is 小本本 */
  assert.equal(await p.locator(".pet-bookrow").count(), 2);
  await key(p, "a");            /* newest first */
  assert.match(await p.locator("#pet-panel").innerText(), /一把钥匙/);
  await key(p, "a");            /* open linked gift card */
  assert.equal(await p.locator("#pet-panel .pet-souvcv").count(), 1);
  assert.match(await p.locator("#pet-panel").innerText(), /给你留着开门/);
  await key(p, "b");
  assert.match(await p.locator("#pet-panel").innerText(), /一把钥匙/, "B from the gift card came back to the notebook entry");
  await key(p, "b");
  assert.equal(await p.locator(".pet-bookrow").count(), 2, "B again returns to the list");
  await key(p, "b");
  assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), "book", "B from notebook list returns to START menu on 小本本");
  await key(p, "b");
  assert.ok(await p.isHidden("#pet-panel"), "B from START menu returns to the room");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet shelves: three spots, immediate A placement with no confirm page, d-pad slot switch, grow on other spots, reload keeps them", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  const kitData = await p.evaluate(() => {
    const r1 = LopdaPetSouvKit.render({ base: "pot", deco: "star", state: "sprout" });
    const r2 = LopdaPetSouvKit.render({ base: "bottle", wrap: "ribbon", deco: "heart", state: "none" });
    const mk = (r) => ({ name: { zh: "小盆栽", en: "Pot" }, line: { zh: "会长大的。", en: "Grows." }, px: r.px, state: r.state || undefined, at: 1000, day: "2026-12-25", ai: false });
    return [mk(r1), mk(r2)];
  });
  kitData[1].name = { zh: "系绳瓶子", en: "Bottle" };
  kitData[0].at = 1000; kitData[1].at = 2000;
  await idb.setDoc(p, "data/users/local/pet/souvenirs/g1", kitData[0]);
  await idb.setDoc(p, "data/users/local/pet/souvenirs/g2", kitData[1]);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  const spotHash = (x, y) => p.evaluate(([x, y]) => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(x, y, 16, 16).data;
    let h = 0; for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 131) + d[i] + d[i + 1]) | 0; return h;
  }, [x, y]);
  const emptySill = await spotHash(14, 30), emptyLow = await spotHash(118, 34);

  await key(p, "start");
  await p.locator('#pet-panel .pet-menu[data-sub="box"]').click();
  await p.locator('#pet-panel .pet-tile[aria-label^="小盆栽"]').click();
  await key(p, "right");      /* wall -> sill via d-pad */
  await key(p, "a");          /* immediate placement, no confirm */
  await p.waitForTimeout(250);
  let save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.shelves.sill, "g1", "placed on sill at once with A");
  assert.equal(save.shelf, null, "wall shelf untouched");
  assert.equal(await p.locator(".pet-askrow").count(), 0, "no yes/no confirm dialog");
  assert.match(await p.locator("#pet-panel").innerText(), /摆着/);
  const sillWithItem = await spotHash(14, 30);
  assert.notEqual(sillWithItem, emptySill, "windowsill spot changed in the room");

  await p.evaluate(() => LOPDA_DEBUG.pet.souvAge("g1", 26));
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.souvState("g1"))).stage, "sprout", "grow state advances on the windowsill");

  /* move to bookshelf via chip then A: sill cleared, low set, growth clock keeps running without banking */
  await p.locator('#pet-panel .pet-slotbtn[data-slot="low"]').click();
  await key(p, "a");
  await p.waitForTimeout(250);
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.shelves.sill, null, "moved off the sill");
  assert.equal(save.shelves.low, "g1", "moved onto the bookshelf spot");
  assert.notEqual(await spotHash(14, 30), sillWithItem, "sill item pixels are gone from the sill region");
  assert.notEqual(await spotHash(118, 34), emptyLow, "bookshelf spot shows g1");
  const docMid = await idb.doc(p, "data/users/local/pet/souvenirs/g1");
  assert.ok(docMid.plantedAt > 0, "moving between display spots keeps it planted rather than banking time");

  /* place g2 on the windowsill while g1 stays on the bookshelf spot, then reload and verify both persist */
  await key(p, "b");   /* back to the month grid */
  await p.locator('#pet-panel .pet-tile[aria-label^="系绳瓶子"]').click();
  await p.locator('#pet-panel .pet-slotbtn[data-slot="sill"]').click();
  await key(p, "a");
  await p.waitForTimeout(250);
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.shelves.sill, "g2");
  assert.equal(save.shelves.low, "g1");

  for (let i = 0; i < 40; i++) {
    const st = await idb.doc(p, "data/users/local/pet");
    if (st && st.shelves && st.shelves.low === "g1" && st.shelves.sill === "g2") break;
    await p.waitForTimeout(50);
  }
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.shelves.low, "g1", "bookshelf placement survives reload");
  assert.equal(save.shelves.sill, "g2", "windowsill placement survives reload");
  await fourTones(p);

  /* short tap on the sill item in the room opens its card; B goes straight back to the room.
     Wait until the souvenir list itself has loaded from IDB (not just the pet save). */
  await p.waitForFunction(() => !!(window.LOPDA_DEBUG && LOPDA_DEBUG.pet.souvState("g2")));
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.spot())).outing, false, "the pet is at home, so the room takes taps");
  await p.evaluate(() => {
    const cv = document.getElementById("pet-cv"), r = cv.getBoundingClientRect();
    const cx = r.left + 22 * r.width / 162, cy = r.top + 38 * r.height / 120;
    cv.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: cx, clientY: cy }));
    cv.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: cx, clientY: cy }));
  });
  await p.waitForTimeout(150);
  assert.equal(await p.locator("#pet-panel .pet-souvcv").count(), 1, "tapping a shelf item in the room opens its card");
  await key(p, "b");
  assert.ok(await p.isHidden("#pet-panel"), "B from a room-opened card returns to the room");

  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(120);
  await noScroll(p, "room with shelf items at 331x359");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet 小灶与导出: four food rows with icons, favourite dish unlocks and notes, card export via button and SELECT", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => { LOPDA_DEBUG.pet.hatch(); });
  await p.waitForTimeout(200);
  const foods = await p.evaluate(() => LOPDA_DEBUG.pet.foods());
  assert.equal(foods.length, 4);
  const s = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  s.likes = { fav: foods[2], known: false };   /* make today's special meal its favourite */
  await idb.setDoc(p, "data/users/local/pet", s);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(2, 3));
  await p.locator(".pet-ikey").nth(0).click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.equal(await p.locator("#pet-panel .pet-foodrow").count(), 4);
  assert.equal(await p.locator("#pet-panel .pet-foodrow canvas").count(), 4);
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(120);
  await noScroll(p, "food panel at 331x359");
  const heights = await p.$$eval("#pet-panel .pet-foodrow", (l) => l.map((b) => b.getBoundingClientRect().height));
  assert.ok(heights.every((h) => h >= 43.5), "every dish target is at least 44 px: " + heights);
  await p.setViewportSize({ width: 390, height: 844 });
  await key(p, "down", "down", "a");   /* row 2 = today's special meal */
  await p.waitForTimeout(200);
  const afterEat = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.ok(afterEat.hunger > 2 || afterEat.lastMeal > 0, "special meal fed the pet");
  assert.equal(afterEat.likes.known, true, "tasting its favourite unlocked it");
  assert.ok(afterEat.notes.some((n) => n.kind === "food"), "a kitchen note was written to 小本本");

  /* card export through 小卡 button and hardware SELECT, calling LP.saveCanvas once each */
  /* seed one souvenir document so the box is never empty */
  await idb.setDoc(p, "data/users/local/pet/souvenirs/card1", {
    name: { zh: "小石灯", en: "Little lamp" }, line: { zh: "一小块夜光。", en: "A little light." }, note: { zh: "给你照亮。", en: "For you." },
    px: "0123".repeat(64), at: Date.now(), day: "2026-12-25", ai: true
  });
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
  /* install after the final load: core assigns LP.saveCanvas during boot */
  await p.evaluate(() => {
    window.__exports = [];
    LP.saveCanvas = function (cv, name) {
      const d = cv.getContext("2d").getImageData(10, 10, 1, 1).data;
      window.__exports.push({ w: cv.width, h: cv.height, name, border: [d[0], d[1], d[2]] });
      return Promise.resolve({ status: "saved" });
    };
  });
  await key(p, "start");
  await p.locator('#pet-panel .pet-menu[data-sub="box"]').click();
  await key(p, "a");
  await p.waitForSelector("#pet-card-btn");
  await p.locator("#pet-card-btn").click();
  await p.waitForTimeout(200);
  await key(p, "select");
  await p.waitForTimeout(200);
  const ex = await p.evaluate(() => window.__exports);
  assert.ok(ex.length >= 2, "both the button and SELECT exported");
  assert.ok(ex[0].w === 360 && ex[0].h === 520);
  assert.deepEqual(ex[0].border, [31, 42, 20], "card frame is ink #1f2a14");
  assert.match(ex[0].name, /^lopda-pet-card-\d{4}-\d{2}-\d{2}\.png$/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet 主屏抱包裹图标: unseen gift shows parcel icon unless a need speaks; opening box clears it back to face", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await openPet(p);
  await p.evaluate(() => { LOPDA_DEBUG.pet.hatch(); LOPDA_DEBUG.pet.setStats(4, 4); });
  const iconRows = () => p.evaluate(() => LP.builtins.find((b) => b.id === "pet").icon());
  const expected = (key) => p.evaluate((key) => {
    const grid = window.LopdaPetArt.PACKS.chip.homeIcons[key], map = { k: "0", d: "1", m: "2", p: "3", ".": "." };
    return grid.map((r) => r.replace(/[kdmp.]/g, (ch) => map[ch]));
  }, key);

  await goHome(p);
  await p.waitForTimeout(200);
  assert.deepEqual(await iconRows(), await expected("face"), "no unseen gift: ordinary face");

  /* bring a souvenir in without opening the box (debug: save a doc with day today, then trigger refresh) */
  const cur = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  await idb.setDoc(p, "data/users/local/pet/souvenirs/unseen1", {
    name: { zh: "小石子", en: "Pebble" }, line: { zh: "圆的。", en: "Round." }, px: "0123".repeat(64), at: Date.now(), day: cur.today.day || "2026-12-25", ai: false
  });
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForTimeout(600);   /* storage ready loaded souvenirs */
  assert.deepEqual(await iconRows(), await expected("parcel"), "an unseen souvenir turns the home tile into the parcel icon");

  /* hunger need still wins over the parcel */
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(0, 4));
  await p.evaluate(() => { LP.renderHome(); });
  await goHome(p);
  await p.waitForTimeout(200);
  assert.deepEqual(await iconRows(), await expected("need"), "a hungry pet shows need, never hidden by a gift");

  /* opening the box marks seen; after feeding hunger away the face comes back */
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(4, 4));
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.waitForSelector("#v-pet:not([hidden])");
  await key(p, "start");
  await p.locator('#pet-panel .pet-menu[data-sub="box"]').click();
  await p.waitForTimeout(200);
  await goHome(p);
  await p.waitForTimeout(250);
  assert.deepEqual(await iconRows(), await expected("face"), "box opened clears the parcel icon");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet menu hierarchy: B from each START subpage returns to START with cursor on that row", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await openPet(p);
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(200);

  const rows = ["book", "look", "box", "say"];
  for (let i = 0; i < rows.length; i++) {
    await key(p, "start");
    for (let d = 0; d < i; d++) await key(p, "down");
    assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), rows[i]);
    await key(p, "a");
    if (rows[i] === "box") {
      /* seed a gift is not needed for grid; grid B goes straight back to menu on 纪念品箱 */
      assert.ok(await p.locator("#pet-panel .pet-souv-grid, #pet-panel .pet-pempty").count() >= 1);
    }
    if (rows[i] === "say") {
      await p.locator("#pet-say-input").fill("测试一句话");
    }
    await key(p, "b");
    assert.equal(await p.locator("#pet-panel .pet-menu").count(), 4, `${rows[i]} B lands on START menu`);
    assert.equal(await p.locator('#pet-panel .pet-menu.on').getAttribute("data-sub"), rows[i], `cursor stays on ${rows[i]}`);
    await key(p, "b");
    assert.ok(await p.isHidden("#pet-panel"), `second B from menu returns to room for ${rows[i]}`);
  }
  /* food icon from room is a one-level panel: B still returns straight to the room */
  await p.locator(".pet-ikey").nth(0).click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key(p, "b");
  assert.ok(await p.isHidden("#pet-panel"), "food panel from room icon closes directly to room");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* a named adult-to-be with whatever a test needs on top; the day already had its outing, so nothing moves by itself */
async function seedPet(p, over, souvenirs) {
  const save = await p.evaluate((over) => {
    const P = window.LopdaPet, t = Date.now(), s = P.fresh(t - 5 * 86400000, P.rng(7)), day = P.dayKey(t, -new Date(t).getTimezoneOffset());
    Object.assign(s, { stage: "baby", name: "芯仔", opened: 2, hunger: 4, joy: 4, last: t, lastDay: day, boxSeen: 99 });
    s.today = { day, shown: null, picked: true, pick: null, used: false, rewarded: false, ai: false, out: 9, back: true, snacks: 0, pats: 0, played: 0, burp: false, shelf: false, cared: true };
    return Object.assign(s, over);
  }, over || {});
  await idb.setDoc(p, "data/users/local/pet", save);
  for (const [id, d] of Object.entries(souvenirs || {})) await idb.setDoc(p, "data/users/local/pet/souvenirs/" + id, d);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet(p);
}
const petSave = (p) => p.evaluate(() => LOPDA_DEBUG.pet.save());

test("pet 跟它说一句: says what leaves the phone, keeps a sentence with an emoji, and 忘掉 forgets it everywhere", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  await seedPet(p);
  await p.locator("#pet-keys .sk-start").click();
  await p.locator('#pet-panel .pet-menu[data-sub="say"]').click();
  assert.match(await p.locator("#pet-panel .pet-saynote").innerText(), /现在不发给 AI/, "the page itself says whether the words go to an AI");
  const say = async (text) => { await p.locator("#pet-say-input").fill(text); await p.locator("#pet-say-save").click(); await p.waitForTimeout(80); };
  await say("今天好开心\u{1F60A}");
  await say("我怕打雷");
  assert.equal(await p.locator("#pet-say-input").inputValue(), "", "a kept sentence empties the field");
  await say("\u{1F60A}");
  assert.equal(await p.locator("#pet-say-input").inputValue(), "\u{1F60A}", "what cannot be kept is not thrown away");
  assert.match(await p.locator("#pet-panel .pet-phint").innerText(), /表情/, "and the line says why");
  let s = await petSave(p);
  assert.deepEqual(s.taught.map((x) => x.text), ["今天好开心", "我怕打雷"]);

  /* typing goes on through a change of its hunger: the field under the finger is the same one */
  await p.locator("#pet-say-input").fill("还没打完");
  await p.evaluate(() => { document.getElementById("pet-say-input").__same = true; LOPDA_DEBUG.pet.setStats(2, 2); });
  await p.waitForTimeout(100);
  assert.ok(await p.evaluate(() => document.getElementById("pet-say-input").__same === true), "the field was not rebuilt");
  await key(p, "b");

  /* the older sentence, from its own notebook page */
  await p.locator('#pet-panel .pet-menu[data-sub="book"]').click();
  await p.locator("#pet-panel .pet-bookrow", { hasText: "好开心" }).click();
  await p.locator("#pet-keys .sk-select").click();
  await p.waitForTimeout(80);
  s = await petSave(p);
  assert.deepEqual(s.taught.map((x) => x.text), ["我怕打雷"], "any sentence can go, not only the last");
  assert.ok(!JSON.stringify(s.notes).includes("好开心"), "its notebook line went with it");
  await key(p, "b");
  await p.locator('#pet-panel .pet-menu[data-sub="look"]').click();
  await p.locator("#pet-keys .sk-select").click();
  await p.waitForTimeout(80);
  s = await petSave(p);
  assert.equal(s.taught.length, 0);
  assert.ok(!JSON.stringify(s.notes).includes("打雷"), "忘掉 on 状态 clears the notebook line too");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet 小本本: a full notebook still shows its unread dot", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await boot(p, MORNING);
  const notes = Array.from({ length: 60 }, (_, i) => ({ id: "n" + i, day: "2026-11-" + String(1 + (i % 28)).padStart(2, "0"), kind: "day", text: "第" + i + "条" }));
  await seedPet(p, { notes, bookSeen: 60 });
  await key(p, "start");
  assert.equal(await p.locator('#pet-panel .pet-menu[data-sub="book"] .pet-dot').count(), 1, "today's entry is unread");
  assert.equal((await petSave(p)).notes.length, 60);
  await key(p, "a", "b");
  assert.equal(await p.locator('#pet-panel .pet-menu[data-sub="book"] .pet-dot').count(), 0, "read once it was opened");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

const LONG_ZH = { name: "桥洞边上的小盆栽呀", line: "系着丝带的小盆子，摆在架子上会慢慢发芽开花，你要记得常常来看看它长高了没有。",
  note: "今天桥洞下面比家里暖和，我把它抱回来了，一路都没有松手，你要记得看看它长高没有，好不好呀？我会等你的。", where: "很旧很旧的桥洞" };
const LONG_EN = { name: "A little bridge pot", line: "A small pot tied with ribbon; leave it on the shelf and it will sprout and bloom.",
  note: "It was warmer under the bridge than at home, so I carried it all the way back. Please look at it with me every day.", where: "the old bridge arch" };
async function plantDoc(p, lang, over) {
  const x = lang === "zh" ? LONG_ZH : LONG_EN;
  const pair = (v) => (lang === "zh" ? { zh: v, en: "" } : { zh: "", en: v });
  const r = await p.evaluate(() => { const k = LopdaPetSouvKit.render({ base: "pot", deco: "star", state: "sprout" }); return { px: k.px, state: k.state }; });
  const now = await p.evaluate(() => Date.now());
  return Object.assign({ name: pair(x.name), line: pair(x.line), note: pair(x.note), where: pair(x.where), px: r.px, state: r.state, at: now, day: "2026-12-25", ai: true,
    grownMs: 0, plantedAt: now - 20 * 3600000 }, over);
}

test("pet 陈列: a write that fails leaves the plant on show with its growth, and says so", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await p.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v) {
      if (window.__failSouv && v && /souvenirs/.test(v.path || "")) { this.transaction.abort(); return null; }
      return put.apply(this, arguments);
    };
  });
  await boot(p, MORNING);
  const doc = await plantDoc(p, "zh");
  await seedPet(p, { shelf: "g1" }, { g1: doc });
  await key(p, "start");
  await p.locator('#pet-panel .pet-menu[data-sub="box"]').click();
  await key(p, "a");
  await p.evaluate(() => { window.__failSouv = true; });
  await key(p, "a");
  await p.waitForTimeout(250);
  assert.equal((await petSave(p)).shelf, "g1", "still on the wall shelf");
  assert.match(await p.locator("#pet-panel .pet-phint").innerText(), /没存上/);
  assert.equal((await idb.doc(p, "data/users/local/pet/souvenirs/g1")).plantedAt, doc.plantedAt, "its growing time is untouched");
  await p.evaluate(() => { window.__failSouv = false; });
  await key(p, "a");
  await p.waitForTimeout(250);
  assert.equal((await petSave(p)).shelf, null, "the next press works");
  assert.ok((await idb.doc(p, "data/users/local/pet/souvenirs/g1")).grownMs >= 20 * 3600000, "and banks what it grew");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* What the panel cuts off cannot be seen from the view's own scroll height (.pet-panel hides its overflow): every child's
   box must end inside the panel's padding, and no line box may be squeezed under its own text. */
const panelFit = (p) => p.evaluate(() => {
  const panel = document.getElementById("pet-panel"), r = panel.getBoundingClientRect(), pad = parseFloat(getComputedStyle(panel).paddingBottom);
  const kids = [...panel.children].map((c) => ({ cls: c.className, h: Math.round(c.getBoundingClientRect().height * 10) / 10, over: Math.round((c.getBoundingClientRect().bottom - (r.bottom - pad)) * 10) / 10 }));
  return { panel: r.height, content: panel.scrollHeight, kids, over: Math.max(...kids.map((k) => k.over)) };
});

for (const lang of ["zh", "en"]) {
  test(`pet 礼物卡片 (${lang}): the fullest card and the longest diary fit the smallest LCD; the keepsake card draws whole lines`, { skip, timeout: 90000 }, async (t) => {
    const { p, errors } = await openPage(t, { locale: lang === "zh" ? "zh-CN" : "en-US", viewport: { width: 375, height: 587 } });
    await p.clock.install({ time: new Date(2026, 11, 25, 10, 0) });
    await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
    const ready = () => p.waitForFunction(() => !["启动中…", "Starting…"].includes(document.getElementById("savestate").textContent) && window.LOPDA_DEBUG && LOPDA_DEBUG.pet);
    await ready();
    const save = await p.evaluate((lang) => {
      const P = window.LopdaPet, t = Date.now(), s = P.fresh(t - 5 * 86400000, P.rng(7)), day = P.dayKey(t, -new Date(t).getTimezoneOffset());
      Object.assign(s, { stage: "baby", name: "Chip", opened: 2, hunger: 4, joy: 4, last: t, lastDay: day, boxSeen: 9, shelf: "g1" });
      s.today = { day, shown: null, picked: true, pick: null, used: false, rewarded: false, ai: false, out: 9, back: true, snacks: 0, pats: 0, played: 0, burp: false, shelf: false, cared: true };
      s.notes = [{ id: "d1", day, kind: "ai", itemId: "g1", text: lang === "zh" ? "今天桥洞下面的风小很多。".repeat(8).slice(0, 90) : "I saw a small bird on the rail today. ".repeat(5).slice(0, 180).trim() }];
      return s;
    }, lang);
    await idb.setDoc(p, "data/users/local/pet", save);
    await idb.setDoc(p, "data/users/local/pet/souvenirs/g1", await plantDoc(p, lang));
    await p.reload({ waitUntil: "networkidle" });
    await ready();
    await p.locator("#home .app", { hasText: lang === "zh" ? "宠物" : "Pet" }).first().click();
    await p.waitForFunction(() => LOPDA_DEBUG.pet.save() && LOPDA_DEBUG.pet.souv("g1"));
    assert.deepEqual(await p.evaluate(() => { const s = document.getElementById("screen"); return [s.clientWidth, s.clientHeight]; }), [331, 359]);

    await key(p, "start", "a", "a");
    const diary = await panelFit(p);
    t.diagnostic(`${lang} diary page: content ${diary.content} of ${diary.panel} px, over by ${diary.over}`);
    const cut = await p.locator("#pet-panel .pet-bookfull").evaluate((e) => e.scrollHeight - e.clientHeight);
    await key(p, "a");
    await p.waitForSelector("#pet-panel .pet-souvcv");
    const card = await panelFit(p);
    t.diagnostic(`${lang} gift card: content ${card.content} of ${card.panel} px, over by ${card.over}: ${JSON.stringify(card.kids)}`);
    const noteCut = await p.locator("#pet-panel .pet-souvnote").evaluate((e) => e.scrollHeight - e.clientHeight);
    assert.ok(noteCut <= 1, "its whole note shows, " + noteCut + " px cut");
    assert.ok(cut <= 1, "the whole diary shows, " + cut + " px cut");
    assert.ok(diary.over <= 0.5, "the diary page ends inside the panel: " + JSON.stringify(diary.kids));
    assert.ok(card.over <= 0.5, "the gift card ends inside the panel: " + JSON.stringify(card.kids));

    /* the exported picture: SELECT acts on release, and no line is a lone leftover */
    await p.evaluate(() => {
      window.__saved = 0; window.__text = [];
      LP.saveCanvas = () => { window.__saved++; return Promise.resolve({ status: "saved" }); };
      const f = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (s) { window.__text.push(String(s)); return f.apply(this, arguments); };
      LOPDA_DEBUG.setButton("select", true);
    });
    assert.equal(await p.evaluate(() => window.__saved), 0, "nothing on the press: a touch may only share on release");
    await p.evaluate(() => LOPDA_DEBUG.setButton("select", false));
    await p.waitForFunction(() => window.__saved === 1);
    const text = await p.evaluate(() => window.__text), x = lang === "zh" ? LONG_ZH : LONG_EN, flat = (s) => s.replace(/[\s\u2026]/g, "");
    assert.equal(text[0], x.name, "the whole name");
    const all = flat(text.join(""));
    assert.ok(all.includes(flat(x.line)), "the whole line: " + JSON.stringify(text));
    assert.ok(all.includes(flat(x.note)), "the whole note: " + JSON.stringify(text));
    assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
  });
}

test("pet AI: a bad answer that comes too late is not asked again: a request cut off halfway is paid for", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await openPage(t);
  await p.addInitScript(() => {
    window.__aiCalls = 0;
    const fake = { on: () => true, err: () => "", watch: () => {}, ask: () => { window.__aiCalls++; const pr = new Promise((r) => { window.__answer = r; }); pr.stop = () => {}; return pr; } };
    let lp;
    Object.defineProperty(window, "LP", { configurable: true, get() { return lp; }, set(v) { lp = v; try { Object.defineProperty(v, "ai", { configurable: true, get() { return fake; }, set() {} }); } catch (e) {} } });
  });
  const start = new Date(2026, 11, 25, 10, 0).getTime();
  await boot(p, start);
  const born = await p.evaluate((t) => {
    const P = window.LopdaPet, key = P.dayKey(t, -new Date(t).getTimezoneOffset());
    for (let b = t - 5 * 86400000, k = 0; k < 400; k++) if (P.aiSouvenirAllowed(b - k * 1000, key, 1)) return b - k * 1000;
    return 0;
  }, start);
  assert.ok(born);
  await seedPet(p, { born, care: 1 });
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForFunction(() => window.__aiCalls === 1);
  await p.clock.runFor(20000);
  await p.evaluate(() => window.__answer("not json"));
  await p.clock.runFor(4000);
  assert.equal(await p.evaluate(() => window.__aiCalls), 1, "ten seconds are too few for a second answer");
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 15000 });
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});
