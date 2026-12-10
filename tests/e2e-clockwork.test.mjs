// 发条塔 / Cogfall: the per-app e2e. The title, a build, a wave, the slot tap, pause, the save
// and continue, and the layout at 331x359 and 348x323 (Safari's shortest stage). Every drawn pixel
// must be one of the four tones. Needs Playwright, which the repo does not depend on, so it skips:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-clockwork.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const APP = "registry/apps/clockwork";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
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

const until = async (p, fn, what) => {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(80); }
  assert.fail("timed out waiting for " + what);
};
const press = async (p, b) => { await p.locator(`#pad [data-b="${b}"]`).click(); await p.waitForTimeout(90); };
const stageSize = (p, w, h) => p.evaluate((s) => {
  const screen = document.querySelector(".screen");
  screen.style.width = s.w + "px"; screen.style.height = s.h + "px";
  const el = document.getElementById("app");
  el.style.width = "100%"; el.style.height = "100%";
}, { w, h });

test("clockwork: title, build, wave, pause and continue at 331x359 and 348x323", { skip, timeout: 40000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 900, height: 900 }, hasTouch: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());

  const frame = () => p.frames().find((x) => x !== p.mainFrame());
  const app = (fn, arg) => frame().evaluate(fn, arg);
  const tones = () => app(() => {
    const TONE = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]];
    let bad = 0, n = 0;
    for (const c of document.querySelectorAll("canvas")) {
      n++;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) {
        if (!TONE.some((q) => q[0] === d[i] && q[1] === d[i + 1] && q[2] === d[i + 2])) bad++;
      }
    }
    return { bad, n };
  });

  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=zh`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 8000 });
  assert.doesNotMatch(await p.locator("#log").innerText(), /load failed/);
  await stageSize(p, 331, 359);
  await until(p, () => app(() => window.CW && CW.dbg && CW.dbg.scene() === "title"), "the title");
  await p.waitForTimeout(300);

  assert.equal(await p.locator("#pad").isVisible(), true, "the chin pad shows: the game needs the D-pad");
  assert.equal(await p.locator("#back").isDisabled(), true, "the title leaves ◂ to the runtime");
  const title = await app(() => {
    const c = document.querySelector("canvas.lotitle");
    const items = CW.dbg.title().items;
    return {
      canvas: c ? [Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)] : null,
      size: [document.documentElement.clientWidth, document.documentElement.clientHeight],
      labels: items.map((i) => i.label), locked: items.filter((i) => i.locked === true).length,
      canvases: document.querySelectorAll("canvas").length
    };
  });
  assert.deepEqual(title.canvas, [331, 359], "the shared title canvas fills the screen");
  assert.deepEqual(title.size, [331, 359]);
  assert.ok(title.labels.includes("新的一局") && title.labels.includes("玩法"));
  assert.equal(title.locked, 1, "无尽 is locked until the tower is cleared");
  assert.equal(title.canvases, 2, "the title canvas over the game canvas");
  let px = await tones();
  assert.equal(px.bad, 0, "the title is four tones");

  await press(p, "a");
  await until(p, () => app(() => CW.dbg.scene() === "mapSelect"), "the map selector");
  await p.waitForTimeout(600); /* let the selector's fade-in finish before navigating */
  assert.deepEqual(await app(() => CW.mapChoices()), [
    { id: "floor", unlocked: true },
    { id: "gallery", unlocked: false },
    { id: "escapement", unlocked: false }
  ], "later floors begin locked");
  await press(p, "down");
  await press(p, "a");
  assert.equal(await app(() => CW.dbg.scene()), "mapSelect", "a locked map cannot start");
  await press(p, "up");
  await press(p, "a");
  await until(p, () => app(() => CW.dbg.scene() === "story"), "the story");
  await p.waitForTimeout(500); /* let the scene's fade finish before the first page turn */
  for (let i = 0; i < 3; i++) { await press(p, "a"); await p.waitForTimeout(160); }
  await until(p, () => app(() => CW.dbg.scene() === "play"), "play");
  await p.waitForTimeout(350);
  assert.match(await p.locator("#guard").innerText(), /这一波会重新开始/, "an unsaved wave holds HOME");
  assert.equal(await p.locator("#back").isDisabled(), false, "play takes ◂");
  assert.deepEqual(await app(() => ({ gold: CW.state.gold, lives: CW.state.lives, phase: CW.state.phase, sel: CW.playSel() })), { gold: 75, lives: 12, phase: "between", sel: 21 });
  await until(p, () => app(() => PAD.load("clockwork").then((v) => v && v.run && v.run.phase === "between")), "the fresh run's first save");

  await press(p, "a");
  await p.waitForTimeout(100);
  assert.equal(await app(() => CW.playOverlay() && CW.playOverlay().kind), "build", "A on an empty slot opens the build sheet");
  await press(p, "a");
  await p.waitForTimeout(150);
  assert.deepEqual(await app(() => ({ towers: CW.state.towers.length, gold: CW.state.gold, slot: CW.state.towers[0] && CW.state.towers[0].slot })), { towers: 1, gold: 55, slot: 21 });

  /* a tap on the built slot opens the same panel the keyboard does */
  const box = await p.locator("#app").boundingBox();
  const spot = await app(() => {
    const st = CW.game.stage;
    return { x: (st.x + 2 * 16 + 8) * st.k, y: (st.y + 24 + 9 * 16 + 11) * st.k };
  });
  await p.mouse.click(box.x + spot.x, box.y + spot.y);
  await p.waitForTimeout(150);
  assert.equal(await app(() => CW.playOverlay() && CW.playOverlay().kind), "tower", "a tap on a slot opens the tower panel");
  await press(p, "b");
  assert.equal(await app(() => CW.playOverlay()), null);

  /* the machine above the base is part of the same target */
  const body = await app(() => {
    const st = CW.game.stage;
    return { x: (st.x + 2 * 16 + 8) * st.k, y: (st.y + 24 + 9 * 16 + 11 - 18) * st.k };
  });
  await p.mouse.click(box.x + body.x, box.y + body.y);
  await p.waitForTimeout(150);
  assert.equal(await app(() => CW.playOverlay() && CW.playOverlay().kind), "tower", "a tap on the tower body opens the panel too");
  await press(p, "b");

  /* between waves START calls the wave */
  await press(p, "start");
  await p.waitForTimeout(400);
  assert.equal(await app(() => CW.dbg.scene()), "play", "START between waves is not the menu");
  assert.deepEqual(await app(() => ({ phase: CW.state.phase, wave: CW.state.wave })), { phase: "wave", wave: 0 });

  /* in a wave the cursor goes up to the clock and A rewinds; START pauses */
  const before = await app(() => CW.playSel());
  for (let i = 0; i < 12 && (await app(() => CW.playSel())) !== -2; i++) await press(p, "up");
  assert.equal(await app(() => CW.playSel()), -2, "up from the board reaches the clock");
  await press(p, "a");
  assert.equal(await app(() => CW.state.rewindReady), false, "A on the clock rewinds");
  assert.equal(await app(() => CW.playOverlay()), null, "A on the clock opens no sheet");
  /* back to the built slot: a tap selects it (and opens its panel, closed again) */
  await p.mouse.click(box.x + spot.x, box.y + spot.y);
  await p.waitForTimeout(150);
  await press(p, "b");
  assert.equal(await app(() => CW.playSel()), before, "a tap brings the cursor back to the slot");
  await press(p, "start");
  await until(p, () => app(() => CW.dbg.scene() === "pause"), "START in a wave pauses");
  await press(p, "a");
  await p.waitForTimeout(150);
  assert.equal(await app(() => CW.dbg.scene()), "play", "the menu's first row is 继续");
  px = await tones();
  assert.equal(px.bad, 0, "the wave is four tones");
  assert.equal(px.n, 1, "the title canvas is gone while playing");

  /* a sheet over a running wave freezes the clock and the enemies until it closes */
  await press(p, "a");
  assert.equal(await app(() => CW.playOverlay() && CW.playOverlay().kind), "tower", "A on the built slot opens the tower panel");
  const frozenAt = await app(() => CW.state.time);
  await p.waitForTimeout(350);
  assert.equal(await app(() => CW.state.time), frozenAt, "the wave holds while the panel is open");
  await press(p, "b");
  await p.waitForTimeout(350);
  assert.ok(await app(() => CW.state.time) > frozenAt, "closing the panel lets the wave run again");

  await p.locator("#back").click();
  await until(p, () => app(() => CW.dbg.scene() === "pause"), "pause");
  assert.match(await p.locator("#guard").innerText(), /off/, "a saved wave does not hold HOME from the pause menu");
  await p.locator("#back").click();
  await until(p, () => app(() => CW.dbg.scene() === "title"), "the title from pause");
  await p.waitForTimeout(500);
  assert.equal(await app(() => CW.dbg.title().items[0].label), "继续", "the wave start is saved");
  assert.match(await app(() => CW.dbg.title().items[0].status), /第 1 波/);
  const saved = await app(async () => {
    const v = await PAD.load("clockwork");
    const info = await PAD.saveInfo();
    return v && { v: v.v, phase: v.run && v.run.phase, wave: v.run && v.run.wave, schema: info && info.schema };
  });
  assert.deepEqual(saved, { v: 1, phase: "wave", wave: 0, schema: 1 });

  await press(p, "a");
  await until(p, () => app(() => CW.dbg.scene() === "play"), "continue");
  assert.deepEqual(await app(() => ({ towers: CW.state.towers.length, phase: CW.state.phase })), { towers: 1, phase: "wave" });

  /* the shortest stage: the world fits by height and the scenery grows wider, never paper */
  await stageSize(p, 348, 323);
  await p.waitForTimeout(350);
  const short = await app(() => {
    const c = document.querySelector("canvas:not(.lotitle)");
    const st = CW.game.stage;
    const r = c.getBoundingClientRect();
    const ctx = c.getContext("2d");
    const corners = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]]
      .map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[0]);
    return {
      size: [document.documentElement.clientWidth, document.documentElement.clientHeight],
      covers: r.width >= document.documentElement.clientWidth - 1 && r.height >= document.documentElement.clientHeight - 1,
      x: st.x, y: st.y, corners
    };
  });
  assert.deepEqual(short.size, [348, 323]);
  assert.equal(short.covers, true, "the canvas covers the short stage");
  assert.ok(short.x > 0 && short.y === 0, "the extra width is side scenery");
  assert.ok(short.corners.every((v) => v !== 163), "no paper corners outside the world");
  px = await tones();
  assert.equal(px.bad, 0, "the short stage is four tones");

  /* the speed target is 34 world px tall (≈46 CSS at 348), clear of the clock and the row-0 slots */
  const box2 = await p.locator("#app").boundingBox();
  const speedSpot = await app(() => {
    const st = CW.game.stage;
    return { x: (st.x + 200) * st.k, y: (st.y + 30) * st.k };
  });
  await p.mouse.click(box2.x + speedSpot.x, box2.y + speedSpot.y);
  await p.waitForTimeout(150);
  assert.equal(await app(() => CW.dbg.save.settings.speed), 2, "the lower part of the speed target works at 348x323");
  await p.mouse.click(box2.x + speedSpot.x, box2.y + speedSpot.y);
  await p.waitForTimeout(100);
  assert.equal(await app(() => CW.dbg.save.settings.speed), 1, "a second tap wraps to ×1 (no ×3)");

  /* a new device/boss wave opens a brief and holds the sim */
  await app(() => { CW.state.wave = 2; CW.state.phase = "between"; CW.state.nextIn = 0.05; });
  await until(p, () => app(() => !!CW.playBrief()), "the wave 3 brief");
  assert.equal(await app(() => CW.state.phase), "wave");
  const briefAt = await app(() => CW.state.time);
  await p.waitForTimeout(250);
  assert.equal(await app(() => CW.state.time), briefAt, "the sim holds under a wave brief");
  await press(p, "a");
  assert.equal(await app(() => CW.playBrief()), null);
  await p.waitForTimeout(250);
  assert.ok(await app(() => CW.state.time) > briefAt, "the wave resumes after the brief");

  /* a clear with no leak earns three stars, kept per floor and shown on the selector */
  const stars = await app(() => {
    CW.state.lives = 12;
    const data = CW.api.endRun("won");
    return { stars: data.stars, best: CW.dbg.save.best.stars.floor, record: data.record };
  });
  assert.deepEqual(stars, { stars: 3, best: 3, record: true });
  await app(() => CW.chooseMap(false));
  await until(p, () => app(() => CW.dbg.scene() === "mapSelect"), "the map selector after a clear");
  await p.waitForTimeout(600);
  px = await tones();
  assert.equal(px.bad, 0, "the selector with stars is four tones");
  if (process.env.CLOCKWORK_SHOT) await p.screenshot({ path: process.env.CLOCKWORK_SHOT });

  assert.deepEqual(errors, [], "no page errors");
});
