import { chromium } from "playwright";
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, locale: "zh-CN" });
const p = await ctx.newPage(); const errs=[]; p.on("pageerror",e=>errs.push(e.message));
await p.goto("http://127.0.0.1:8099/runtime/?debug");
await p.waitForFunction(() => window.LP && window.LP.S.db);
await p.waitForTimeout(3000);
// build a 10,000-note box (2 cards each), 120 chapters, 20,000 media
await p.evaluate(async () => {
  const P = window.LopdaPlatform, id = "big1", gen = "g1", N = 10000, notes = [], decks = {}, media = [];
  for (let u = 1; u <= 4; u++) for (let l = 1; l <= 30; l++) decks[String(u * 100 + l)] = `NCE::Book ${u}::Lesson ${l}`;
  const dids = Object.keys(decks);
  for (let i = 0; i < N; i++) {
    const m1 = `img${i}.jpg`, m2 = `snd${i}.mp3`; media.push(m1, m2);
    notes.push({ g: "g" + i, m: "1", f: [`word ${i} <img src="${m1}">`, `meaning ${i} [sound:${m2}]`], t: [], c: [[0, dids[i % dids.length]], [1, dids[i % dids.length]]] });
  }
  const types = { 1: { name: "Basic", cloze: false, fields: ["Front", "Back"], tmpls: [{ q: "{{Front}}", a: "{{FrontSide}}<hr>{{Back}}" }, { q: "{{Back}}", a: "{{FrontSide}}<hr>{{Front}}" }] } };
  const base = `cardbox/${id}/${gen}/`;
  await P.files.put(base + "meta", { types, decks, media });
  for (let i = 0; i < 10; i++) await P.files.put(base + "n" + i, notes.slice(i * 1000, (i + 1) * 1000));
  for (let i = 0; i < media.length; i += 500) await P.imports.putMany(media.slice(i, i + 500).map((n) => ({ key: `cardbox/${id}/m/${n}`, value: new Blob([new Uint8Array(2000)], { type: "image/jpeg" }) })));
  await window.LP.S.db.doc(`data/users/local/cardbox/boxes/${id}`).set({ v: 1, name: "NCE", file: "nce.apkg", size: 4e8, added: 1, updated: 1, gen, chunks: 10, notes: N, cards: 2 * N });
});
await p.reload(); await p.waitForFunction(() => window.LP && window.LP.S.db);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
await p.evaluate(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); });
let t = Date.now();
await p.locator(".app", { hasText: "卡片盒" }).first().click();
await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.loaded && document.querySelector("#cb-root li"), null, { timeout: 120000 });
console.log("shelf", Date.now() - t, await p.evaluate(() => window.__long.splice(0)));
t = Date.now();
await p.evaluate(() => { window.LOPDA_DEBUG.setButton("a", true); window.LOPDA_DEBUG.setButton("a", false); });
await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "box", null, { timeout: 120000 });
console.log("box", Date.now() - t, await p.evaluate(() => window.__long.splice(0)));
t = Date.now();
await p.evaluate(() => { window.LOPDA_DEBUG.setButton("a", true); window.LOPDA_DEBUG.setButton("a", false); });
await p.waitForFunction(() => window.LOPDA_DEBUG.cardbox.B.page === "card", null, { timeout: 120000 });
console.log("card", Date.now() - t, await p.evaluate(() => window.__long.splice(0)));
t = Date.now();
for (let i=0;i<6;i++) { await p.evaluate(() => { window.LOPDA_DEBUG.setButton("a", true); window.LOPDA_DEBUG.setButton("a", false); }); await p.waitForTimeout(100); }
await p.waitForTimeout(800);
console.log("answers", Date.now() - t, await p.evaluate(() => window.__long.splice(0)), errs);
await b.close();
