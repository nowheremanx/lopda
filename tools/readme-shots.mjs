// The README's pictures: drives the runtime in Chromium and writes docs/images/.
// Needs Playwright (not a dependency: npm i --no-save playwright, or a global install found through NODE_PATH).
//
//   node tools/readme-shots.mjs [outDir] [--lang=en|zh] [--raw] [--only=camera,notes,calendar,dict,reader,pet,studio,store,games,radio,tuner]
//
// Writes the README's readme-hero.png, readme-builtins.png and readme-apps.png (store covers and frames from
// gallery/media, so run tools/gallery-shots.mjs first when titles change) and the landing page's sprites screens.png,
// builtins.png, apps.png, more.png (four screens each) into outDir, plus contact-sheet.png and film-strip.png
// in English (the prints are the same in both languages). The default outDir is docs/images for English (README.md)
// and docs/images/zh for Chinese (README.zh.md). --raw keeps every single screen in <outDir>/raw/; --only runs some
// parts (a row whose screens are missing is skipped).
//
// The camera is Chromium's fake device fed from tools/readme-scene.mjs (a lake drawn in code), so the photos
// belong to nobody. The clock, Math.random and crypto are fixed as in tests/runtime-shots.mjs, so two runs give
// the same pictures. The cartridge player is never shown with a game: Lo-PDA ships none.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, rm, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, normalize, resolve, dirname, delimiter } from "node:path";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { y4m } from "./readme-scene.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/* Werewolf's staging (WW_FILM, WW_NEXT) lives in gallery/gallery.js, a browser script: read it from there */
const GAL = { window: {} };
vm.runInNewContext(await readFile(join(ROOT, "gallery/gallery.js"), "utf8"), GAL);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8" };

async function loadPlaywright() {
  try { return await import("playwright"); } catch {}
  const dirs = (process.env.NODE_PATH || "").split(delimiter).filter(Boolean).concat(join(dirname(dirname(process.execPath)), "lib", "node_modules"));
  for (const d of dirs) { try { return createRequire(join(d, "x.js"))("playwright"); } catch {} }
  console.error("Playwright is not installed (npm i --no-save playwright)"); process.exit(2);
}

function serve(root) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(root, path.endsWith("/") ? path + "index.html" : path);
    try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

/* in the page before any script: seeded Math.random and crypto, a fixed storage report (as tests/runtime-shots.mjs) */
function initScript() {
  let a = 0x2f6e2b1;
  Math.random = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let c = 0x51ed2701;
  crypto.getRandomValues = function (arr) { for (let i = 0; i < arr.length; i++) { c = (Math.imul(c, 1664525) + 1013904223) >>> 0; arr[i] = c; } return arr; };
  try {
    Object.defineProperty(navigator, "storage", { configurable: true, value: {
      estimate: () => Promise.resolve({ usage: 123456, quota: 1e9 }),
      persisted: () => Promise.resolve(false), persist: () => Promise.resolve(false) } });
  } catch (e) {}
}

const args = process.argv.slice(2);
const LANG = (args.find((a) => a.startsWith("--lang=")) || "--lang=en").slice(7);
if (LANG !== "en" && LANG !== "zh") { console.error("--lang is en or zh"); process.exit(2); }
const OUT = resolve(args.find((a) => !a.startsWith("--")) || join(ROOT, "docs", "images", LANG === "zh" ? "zh" : ""));

/* what the script reads on the screen, and what it writes into the notes, in each language */
const T = {
  zh: { boot: "启动中…", open: "打开", camera: "点阵相机", darkroom: "冲洗店", notes: "记事本", calendar: "万年历", dict: "词典",
        reader: "阅读器", book: "論語", store: "应用商店", pet: "宠物", studio: "四轨机", library: "磁带库", radio: "电波台", tuner: "收音机",
        radioIn: "在湖边吗？", radioOut: "船刚划过去。", puzzle: "拍照拼图", yu: "滥竽充数", rain: "雨站", deck: "失联站", wolf: "狼人杀",
        today: "去湖边拍完了一卷胶卷。船从左边划到右边，正好八张。", earlier: "秋天第一次穿外套。",
        quote: "《論語》\n學而時習之，不亦說乎。#摘抄", todo: "买胶卷\n周六去冲洗店。#待办" },
  en: { boot: "BOOT…", open: "Open", camera: "Camera", darkroom: "Darkroom", notes: "Notes", calendar: "Calendar", dict: "Dict",
        reader: "Reader", book: "Alice", store: "Store", pet: "Pet", studio: "Tape4", library: "Tape library", radio: "Radio", tuner: "Tuner",
        radioIn: "At the lake?", radioOut: "The boat just went by.", puzzle: "SnapTile", yu: "Fake Yu", rain: "Rain Stn", deck: "LostDeck", wolf: "Werewolf",
        today: "Shot a whole roll by the lake. The boat crossed from left to right, eight frames exactly.",
        earlier: "First cold morning. Wore a coat.",
        quote: "Alice\u2019s Adventures in Wonderland\n\u201cCuriouser and curiouser!\u201d cried Alice. #quotes",
        todo: "Buy film\nTake the roll to the darkroom on Saturday. #todo" },
}[LANG];
const RAW = join(OUT, "raw");
/* --demo=n: which demo tape Tape4 shows (0 夜色 / neo-soul, the only one since 1.0.2) */
const DEMO = +((args.find((a) => a.startsWith("--demo=")) || "--demo=0").slice(7));
const KEEP_RAW = args.includes("--raw");

const pw = await loadPlaywright();
await mkdir(RAW, { recursive: true });
const scratch = join(tmpdir(), "lopda-readme-" + process.pid);
await mkdir(scratch, { recursive: true });
const cam = join(scratch, "scene.y4m");
await writeFile(cam, y4m(10));

const server = await serve(ROOT);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ args: [
  "--disable-site-isolation-trials",
  "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${cam}`,
  "--force-color-profile=srgb", "--font-render-hinting=none", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false,
  reducedMotion: "reduce", timezoneId: "Asia/Shanghai", locale: LANG === "zh" ? "zh-CN" : "en-US", serviceWorkers: "block", acceptDownloads: true,
  permissions: ["camera"] });
await ctx.addInitScript(initScript);
const p = await ctx.newPage();
await p.clock.setFixedTime(new Date("2026-10-22T09:41:00+08:00"));
await p.route("https://cdn.jsdelivr.net/**", (r) => r.fulfill({ status: 404, body: "not found" }));
/* the tuner's seeded stations: a quiet WAV stands in for every stream (as tests/e2e-tuner.test.mjs), so no shot reaches a
   broadcaster and none of their programmes is recorded */
const quietWav = (() => { const sr = 8000, n = sr * 60, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); return b; })();
await p.route(/streamtheworld|radiofrance|radioparadise|nhkworld|myalicdn|akamaized/, (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: quietWav }));

const settle = async (ms = 250) => {
  await p.waitForFunction(() => document.getElementById("toast").hidden, null, { timeout: 8000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(ms);
};
/* LCD: where the screen was in each shot (it is shorter while the chin pad shows), for the README's bare screens */
const LCD = {};
const shot = async (name, ms) => { await settle(ms); await p.screenshot({ path: join(RAW, name + ".png"), animations: "disabled", caret: "hide" });
  LCD[name] = await p.evaluate(() => { const r = document.getElementById("screen").getBoundingClientRect(); return { sx: r.x, sy: r.y, sw: r.width, sh: r.height }; });
  console.log("shot", name); };
const download = async (action, name) => {
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }), action()]);
  await d.saveAs(join(RAW, name)); console.log("file", name);
};
const tile = (label) => p.locator("#home .app", { has: p.locator(".label", { hasText: new RegExp("^" + label + "$") }) }).click();
/* HOME is held, not tapped: an app that guards its progress (PAD.guard, runtime 1.9.0) leaves only on a 0.6 s hold */
const home = async () => { const b = await p.locator("#home-key").boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); await p.waitForTimeout(300); };
const key = async (k, n = 1, gap = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(gap); } };

await p.goto(base + "/runtime/?debug", { waitUntil: "load" });
await p.waitForFunction(() => window.LopdaPlatform && window.LopdaStrings);
await p.waitForFunction((boot) => document.getElementById("savestate").textContent !== boot, T.boot, { timeout: 8000 });
await p.waitForLoadState("networkidle");
await p.waitForTimeout(800);

const ONLY = (args.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const want = (name) => !ONLY.length || ONLY.includes(name);

/* ---- camera: a roll of 8, shot while the boat crosses the lake, unloaded into the film box ---- */
if (want("camera")) {
await tile(T.camera);
await p.waitForSelector("#cam-load:not([hidden])"); await p.waitForTimeout(700);
await p.click("#roll-count"); await p.click("#roll-count");   /* 12 -> 16 -> 8 */
await p.click("#roll-go");
await p.waitForSelector("#cam-live-tag:not([hidden])", { timeout: 10000 });
await p.waitForTimeout(1500);
await shot("camera");
for (let i = 0; i < 8; i++) {
  await p.click("#cam-shutter");
  await p.waitForFunction(() => document.getElementById("cam-shut").hidden, null, { timeout: 3000 });
  await p.waitForTimeout(330 + i * 37);                       /* the clip loops once a second: a different frame each time */
}
await p.waitForSelector("#cam-menu:not([hidden])");
await p.click("#menu-list li:nth-child(1)");                  /* 取出胶卷 */
await p.waitForSelector("#cam-load:not([hidden])");
await settle(400);

/* ---- darkroom: develop, the colour viewer, the contact sheet and the film strip ---- */
await home(); await tile(T.darkroom);
await p.waitForSelector("#dk-list li.on"); await p.waitForTimeout(300);
await key("x"); await p.waitForSelector("#dk-sheet:not([hidden])");
await key("x");                                               /* 冲洗 */
await p.waitForSelector("#dk-view:not([hidden])", { timeout: 60000 });
await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
await key("ArrowRight", 3);
await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
await shot("darkroom");
/* the print sheet: single, all singles, contact sheet, film strip (darkroom.js) */
await key("Enter"); await p.waitForSelector("#dk-sheet:not([hidden])");
await key("ArrowDown", 2);
await download(() => p.keyboard.press("x"), "contact.png"); await settle(400);
await key("Enter"); await key("ArrowDown", 3);
await download(() => p.keyboard.press("x"), "filmstrip.png"); await settle(400);
await key("z");
await home();
}

/* ---- notes: today's diary, so the calendar has a folded corner on it too ---- */
if (want("notes") || want("calendar")) {
  await p.evaluate((T) => {
    const now = Date.now(), d = (n) => now - n * 864e5, day = (n) => new Date(d(n) + 8 * 36e5).toISOString().slice(0, 10);
    const title = (k) => LopdaNoteText.diaryTitle(k, LP.I18N.lang, LP.tr, window.LopdaLunar);
    const notes = LP.S.refs.notes;
    notes.doc().set({ body: title(day(0)) + "\n" + T.today, day: day(0), created: d(0), updated: d(0) });
    notes.doc().set({ body: title(day(4)) + "\n" + T.earlier, day: day(4), created: d(4), updated: d(4) });
    notes.doc().set({ body: T.quote, src: "reader", created: d(2), updated: d(2) });
    notes.doc().set({ body: T.todo, created: d(1), updated: d(1) });
  }, T);
  await p.evaluate(() => LP.refresh("notes"));
}
if (want("notes")) {
  await home(); await tile(T.notes); await p.waitForTimeout(500);
  await shot("notes");
}
if (want("calendar")) {
  await home(); await tile(T.calendar); await p.locator("#v-cal:not([hidden])").waitFor(); await p.waitForTimeout(500);
  await shot("calendar");
}

/* ---- dictionary: one entry from the built-in ECDICT ---- */
if (want("dict")) {
  await home(); await tile(T.dict); await p.waitForTimeout(800);
  await p.fill("#dict-q", "film"); await p.waitForTimeout(600);
  await p.keyboard.press("Enter"); await p.waitForTimeout(800);
  await shot("dict");
}

/* ---- reader: a sample book (the Analects in Chinese, Alice in English), a few pages in ---- */
if (want("reader")) {
  await home(); await tile(T.reader); await p.waitForSelector("#rd-list .rd-case[data-id]", { timeout: 10000 }); await p.waitForTimeout(500);
  await p.locator("#rd-list .rd-case[data-id]", { hasText: T.book }).first().click();
  await p.waitForSelector("#rd-book:not([hidden])", { timeout: 15000 }); await p.waitForTimeout(800);
  await key("ArrowRight", 3, 400);
  await shot("reader", 800);
}

/* ---- the pet: hatched at once (?debug's LOPDA_DEBUG.pet), named with its default name, a few days old ---- */
if (want("pet")) {
  await home(); await tile(T.pet);
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(400);
  await p.evaluate(() => LOPDA_DEBUG.pet.setDay(5));
  await p.waitForTimeout(400);
  await shot("pet", 600);
}

/* ---- Tape4: a copy of the demo tape (夜色), its melody screen ---- */
if (want("studio")) {
  await home(); await tile(T.studio);
  await p.waitForSelector("#v-studio:not([hidden])"); await p.waitForTimeout(800);
  const skipTour = async () => { const b = p.locator("#v-studio .st-tour-box button:visible", { hasText: /Skip|跳过/ }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(300); } };
  await skipTour();
  /* a copy of a demo tape: menu, the library, the Demo folder, the tape */
  await p.click("#studio-menu"); await p.waitForTimeout(300);
  for (const act of ["tab-m.file", "lib"]) { await p.click(`#studio-sheet [data-act="${act}"]`); await p.waitForTimeout(500); }
  await p.click('#studio-sheet .st-chip[data-folder="demo"]'); await p.waitForTimeout(400);
  await p.locator('#studio-sheet [data-act="template"]').nth(DEMO).click(); await p.waitForTimeout(800);
  await p.click('#studio-screens .st-scr[data-screen="melody"]'); await p.waitForTimeout(400);
  await skipTour();
  await shot("studio", 400);
}

/* ---- store ---- */
if (want("store")) {
  await home(); await tile(T.store);
  await p.waitForSelector("#store-list .store-item", { timeout: 10000 }); await p.waitForTimeout(500);
  await shot("store");
}

/* ---- store apps: install, run, a few presses into play ---- */
const play = async (label, steps) => {
  await home(); await tile(T.store);
  await p.waitForSelector("#store-list .store-item", { timeout: 10000 });
  await p.waitForLoadState("networkidle"); await p.waitForTimeout(800);   /* the list draws again once the index arrives */
  const item = p.locator("#store-list .store-item", { hasText: label }).first();
  await item.scrollIntoViewIfNeeded();
  if ((await item.locator("button").textContent()) !== T.open) {
    await item.locator("button").click();
    /* an app that asks for capabilities is confirmed first (decisions.md section 42): A says yes */
    await p.waitForTimeout(300);
    const ask = p.locator("#file-ask .box button").first();
    if (await ask.count()) await ask.click();
    await p.waitForFunction(([l, open]) => { const li = [...document.querySelectorAll("#store-list .store-item")].find((e) => e.textContent.includes(l)); return li && li.querySelector("button").textContent === open; }, [label, T.open], { timeout: 15000 });
    await settle(300);
  }
  await item.locator("button").click();
  await p.waitForSelector("#v-run:not([hidden])"); await p.waitForTimeout(1500);
  for (const s of steps) {
    if (typeof s === "number") await p.waitForTimeout(s);
    else if (typeof s === "function") await s(p.frameLocator("#run-frame"), p);
    else if (/^[a-z][a-z-]+$/.test(s)) await shot(s, 100);   /* "x" and "ArrowDown" are keys */
    else await key(s, 1, 250);
  }
};
/* "name" takes a screenshot called name; a number waits; a function gets the app's frame; anything else is a key */
const GAMES = [
  [T.puzzle, ["x", 800, "x", 1500, "x", 1500, "x", 2500, "puzzle"]],          /* allow the camera, shoot the lake, use it */
  /* Werewolf: the twelve-seat game that comes with it, at the false seer's claim on day 3, staged as in gallery/gallery.js
     (WW_FILM puts the English one's lines into English); the menu is turned to the replays by the places it lists */
  [T.wolf, [1500, async (f, page) => {
    const app = page.frames().find((x) => x.parentFrame() === page.mainFrame() && x !== page.mainFrame());
    await app.evaluate((c) => { (0, eval)(c); }, GAL.WW_FILM);
    const box = await page.locator("#run-frame").boundingBox(), at = (await f.locator("#cover").getAttribute("data-acts")).split(" ").indexOf("show");
    const press = async (x) => { await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.713); await page.waitForTimeout(500); };
    for (let k = 0; k < at; k++) await press(0.83);
    await press(0.5); await f.locator('[data-v="show1"]').click(); await page.waitForTimeout(400);
    await f.locator('[data-v="rp-pause"]').click();
    await app.evaluate((c) => { (0, eval)(c); }, GAL.WW_NEXT(45)); await page.waitForTimeout(600);
  }, "werewolf"]],
  [T.yu, ["ArrowDown", "x", 800, "x", 8000, "fake-yu"]],                  /* 选曲, the first song, mid-song */
  [T.rain, ["x", 800, "x", 3000, "rain-station"]],
  /* Lost Deck: deck 9, facing its guard down a lit corridor, through the game's own test hooks LD.dbgStart and LD.dbg
     (as gallery/gallery.js stages it); the first-time hints are drawn only after a few seconds */
  [T.deck, [1500, async (f, page) => {
    const app = page.frames().find((x) => x.parentFrame() === page.mainFrame() && x !== page.mainFrame());
    await app.evaluate(() => LD.dbgStart(8)); await page.waitForTimeout(2300);
    await app.evaluate(() => { const w = LD.dbg(), P = w.P; let e = null;
      w.things.forEach((t) => { if (t.kind === "foe" && t.type === "guard" && (!e || Math.hypot(t.x - P.x, t.y - P.y) < Math.hypot(e.x - P.x, e.y - P.y))) e = t; });
      for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, x = e.x + Math.cos(a) * 3.2, y = e.y + Math.sin(a) * 3.2; let ok = true;
        for (let q = 0; q <= 1; q += 0.05) { const px = e.x + (x - e.x) * q, py = e.y + (y - e.y) * q;
          if (w.wallAt(Math.floor(px), Math.floor(py)) || w.wallAt(Math.floor(px + 0.3), Math.floor(py)) || w.wallAt(Math.floor(px - 0.3), Math.floor(py)) ||
              w.wallAt(Math.floor(px), Math.floor(py + 0.3)) || w.wallAt(Math.floor(px), Math.floor(py - 0.3))) { ok = false; break; } }
        if (ok) { P.x = x; P.y = y; P.a = Math.atan2(e.y - y, e.x - x); return; } } });
    await page.waitForTimeout(300);
  }, "lost-deck"]],
];
for (const [label, steps] of GAMES) if (want("games")) await play(label, steps);

await home();
await p.evaluate(() => { for (let e = document.getElementById("home"); e; e = e.parentElement) e.scrollTop = 0; });   /* a new tile was scrolled into view */
await shot("home");

/* ---- Radio: a short exchange in the link log (text and a 16 x 16 picture of the boat), seeded before it opens ---- */
if (want("radio")) {
  await p.evaluate((T) => {
    const art = [
      "3333333333333333", "3333333033333333", "3333333003333333", "3333333020333333", "3333333022033333", "3333333022203333",
      "3333333022220333", "3333333022222033", "3333333000000003", "3330000000000000", "3333000000000003", "3333300000000033",
      "2222222222222222", "1212121212121212", "2222222222222222", "1111111111111111"].join("");
    const pic = []; for (let i = 0; i < 64; i++) { let b = 0; for (let k = 0; k < 4; k++) b = (b << 2) | +art[i * 4 + k]; pic.push(b); }
    const at = Date.now();
    return LP.S.db.doc("data/users/local/radio").set({ log: [
      { dir: "sys", at: at - 6e5, kind: "open", ms: 20 },
      { dir: "in", at: at - 5.4e5, kind: "text", text: T.radioIn },
      { dir: "out", at: at - 4.8e5, kind: "pic", pic },
      { dir: "out", at: at - 4.6e5, kind: "text", text: T.radioOut },
      { dir: "sys", at: at - 3e5, kind: "close" }] });
  }, T);
  /* The link's session needs a running clock, so the shot is taken in a new tab whose clock starts at the same
     minute and runs. A second handheld in another tab of the same browser talks over ?linkfake's
     BroadcastChannel (runtime/link.js): both press Link. The seeded log is in the shared IndexedDB. */
  const open = async (q) => {
    await q.clock.install({ time: new Date("2026-10-22T09:41:00+08:00") });
    await q.goto(base + "/runtime/?linkfake", { waitUntil: "load" });
    await q.waitForFunction(() => window.LP && LP.builtins && LP.S && LP.S.db);
    await q.waitForTimeout(800);
    await q.evaluate(() => LP.builtins.find((x) => x.id === "radio").open());
    await q.waitForSelector("#v-radio:not([hidden])"); await q.waitForTimeout(400);
  };
  const r = await ctx.newPage(), q = await ctx.newPage();
  await open(r); await open(q);
  await q.click("#radio-menu li:first-child"); await r.click("#radio-menu li:first-child");
  await r.waitForSelector("#radio-page-link:not([hidden])", { timeout: 20000 });
  await r.waitForTimeout(800);
  await r.screenshot({ path: join(RAW, "radio.png"), animations: "disabled", caret: "hide" }); console.log("shot radio");
  await q.close(); await r.close();
}


/* ---- Tuner: the dial turned one station on from the first and switched on; it stops again before HOME ---- */
if (want("tuner")) {
  await home(); await tile(T.tuner);
  await p.waitForFunction(() => window.LOPDA_DEBUG.tuner && window.LOPDA_DEBUG.tuner.T.loaded && document.querySelectorAll("#tn-scale .tn-mark").length > 0);
  const press = (b) => p.evaluate((x) => { window.LOPDA_DEBUG.setButton(x, true); window.LOPDA_DEBUG.setButton(x, false); }, b);
  await press("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.tuner.E.state === "playing", null, { timeout: 15000 });
  await press("right");
  await p.waitForTimeout(1500);
  await p.waitForFunction(() => window.LOPDA_DEBUG.tuner.E.state === "playing", null, { timeout: 15000 });
  await shot("tuner", 800);
  await press("a"); await p.waitForTimeout(300);
  await home();
}

/* ---- the README's pictures: four screens side by side, and the darkroom's own prints as they are ---- */
const ROWS = {
  "screens.png": ["home", "camera", "darkroom", "puzzle"],
  "builtins.png": ["notes", "calendar", "dict", "reader"],
  "apps.png": ["lost-deck", "fake-yu", "werewolf", "store"],
  "more.png": ["pet", "studio", "tuner", "radio"],
};
for (const [file, names] of Object.entries(ROWS)) {
  if (!names.every((n) => existsSync(join(RAW, n + ".png")))) { console.log("skip", file); continue; }
  const pngs = await Promise.all(names.map((n) => readFile(join(RAW, n + ".png"), "base64")));
  const out = await p.evaluate(async (list) => {
    const bmps = await Promise.all(list.map(async (s) => createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob())));
    const c = new OffscreenCanvas(bmps.reduce((w, b) => w + b.width, 0), bmps[0].height), g = c.getContext("2d");
    let x = 0; for (const b of bmps) { g.drawImage(b, x, 0); x += b.width; }
    const buf = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
    let s = ""; for (const v of buf) s += String.fromCharCode(v); return btoa(s);
  }, pngs);
  await writeFile(join(OUT, file), Buffer.from(out, "base64")); console.log("wrote", file);
}
/* ---- the README's own pictures (2026-11-29): lighter than the four-phone rows above, which stay for the landing page's
   sprites. readme-hero.png: the handheld on its home screen beside eight store covers (gallery/media/<id>/<lang>-1.png,
   the box art tools/gallery-shots.mjs films); readme-builtins.png: six built-ins as bare screens, no case;
   readme-apps.png: four store apps mid-play, frames taken from the gallery's films with ffmpeg (skipped without it).
   All on the landing page's paper, each picture in an ink bezel. ---- */
const PAPER = "#e9ebdf", INK = "#1f2a14";
const HERO_COVERS = ["werewolf", "lost-deck", "fake-yu", "kana-cards", "luck-compass", "clockwork", "string-tuner", "zhenyao-tower"];
const BUILTINS = ["notes", "calendar", "dict", "reader", "pet", "studio"];
/* [app, second of its gallery film]: a werewolf claims to be the seer, a fight, kana matched by finger, the needle on a string */
const PLAYING = [["werewolf", 14], ["lost-deck", 1.2], ["kana-cards", 1.8], ["string-tuner", 1.8]];
const galleryPng = (id, lang) => join(ROOT, "gallery/media", id, lang + "-1.png");
/* draw: [{png (base64), sx, sy, sw, sh (source; null for all), x, y, w, h (where), bezel}] on a w x h paper */
const compose = (w, h, draw) => p.evaluate(async ([w, h, draw, PAPER, INK]) => {
  const c = new OffscreenCanvas(w, h), g = c.getContext("2d");
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high";
  for (const d of draw) {
    const b = await createImageBitmap(await (await fetch("data:image/png;base64," + d.png)).blob());
    const sx = d.sx || 0, sy = d.sy || 0, sw = d.sw || b.width, sh = d.sh || b.height;
    if (d.bezel) { g.fillStyle = INK; g.beginPath(); g.roundRect(d.x - d.bezel, d.y - d.bezel, d.w + 2 * d.bezel, d.h + 2 * d.bezel, d.bezel * 1.2); g.fill(); }
    /* a screen taller than the slot keeps its middle; one shorter is centred on its own corner colour */
    const k = Math.min(d.w / sw, d.h / sh), dw = sw * k, dh = sh * k;
    if (dh < d.h - 1 || dw < d.w - 1) { const t = new OffscreenCanvas(1, 1).getContext("2d"); t.drawImage(b, sx, sy, 1, 1, 0, 0, 1, 1);
      const px = t.getImageData(0, 0, 1, 1).data; g.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`; g.fillRect(d.x, d.y, d.w, d.h); }
    g.drawImage(b, sx, sy, sw, sh, d.x + (d.w - dw) / 2, d.y + (d.h - dh) / 2, dw, dh);
  }
  const buf = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
  let s = ""; for (const v of buf) s += String.fromCharCode(v); return btoa(s);
}, [w, h, draw, PAPER, INK]);
const b64 = (f) => readFile(f, "base64");
{
  const W = 1560, H = 844, pad = 40, bz = 8;
  if (existsSync(join(RAW, "home.png")) && HERO_COVERS.every((id) => existsSync(galleryPng(id, LANG)))) {
    const draw = [{ png: await b64(join(RAW, "home.png")), x: pad, y: (H - 760) / 2, w: 351, h: 760 }];
    const x0 = pad + 351 + 56, gap = 28, cw = Math.floor((W - pad - x0 - 3 * gap) / 4), ch = Math.round(cw * 1036 / 692);
    const y0 = Math.round((H - 2 * ch - gap) / 2);
    for (let i = 0; i < HERO_COVERS.length; i++) draw.push({ png: await b64(galleryPng(HERO_COVERS[i], LANG)), sw: 692, sh: 1036,
      x: x0 + (i % 4) * (cw + gap), y: y0 + Math.floor(i / 4) * (ch + gap), w: cw, h: ch, bezel: bz });
    await writeFile(join(OUT, "readme-hero.png"), Buffer.from(await compose(W, H, draw), "base64")); console.log("wrote readme-hero.png");
  }
  if (BUILTINS.every((n) => LCD[n])) {
    /* one height for all: the screen with the chin pad showing; a taller one (Tape4 has no pad) keeps its top */
    const lcd = LCD[BUILTINS[0]], gap = 30, cw = Math.floor((W - 2 * pad - 5 * gap) / 6), ch = Math.round(cw * lcd.sh / lcd.sw), HB = ch + 2 * pad;
    const draw = [];
    for (let i = 0; i < BUILTINS.length; i++) { const r = LCD[BUILTINS[i]], cut = Math.max(0, r.sh - lcd.sh * r.sw / lcd.sw);
      draw.push({ png: await b64(join(RAW, BUILTINS[i] + ".png")), sx: r.sx, sy: r.sy, sw: r.sw, sh: r.sh - cut, x: pad + i * (cw + gap), y: pad, w: cw, h: ch, bezel: bz }); }
    await writeFile(join(OUT, "readme-builtins.png"), Buffer.from(await compose(W, HB, draw), "base64")); console.log("wrote readme-builtins.png");
  }
  let ffmpeg = true; try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { ffmpeg = false; }
  if (ffmpeg && PLAYING.every(([id]) => existsSync(join(ROOT, "gallery/media", id, LANG + ".mp4")))) {
    const gap = 40, cw = Math.floor((W - 2 * pad - 3 * gap) / 4) - 60, ch = Math.round(cw * 1036 / 692), HB = ch + 2 * pad;
    const x0 = Math.round((W - 4 * cw - 3 * gap) / 2), draw = [];
    for (let i = 0; i < PLAYING.length; i++) {
      const [id, t] = PLAYING[i], f = join(scratch, id + ".png");
      execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", join(ROOT, "gallery/media", id, LANG + ".mp4"), "-frames:v", "1", f]);
      draw.push({ png: await b64(f), x: x0 + i * (cw + gap), y: pad, w: cw, h: ch, bezel: bz });
    }
    await writeFile(join(OUT, "readme-apps.png"), Buffer.from(await compose(W, HB, draw), "base64")); console.log("wrote readme-apps.png");
  }
}

/* the prints at the size the README shows them (the darkroom writes them at 2x and 3x) */
if (LANG === "en") for (const [from, to, w, h] of [["contact.png", "contact-sheet.png", 720, 960], ["filmstrip.png", "film-strip.png", 1212, 160]]) {
  if (!existsSync(join(RAW, from))) continue;
  const out = await p.evaluate(async ([png, w, h]) => {
    const b = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob());
    const c = new OffscreenCanvas(w, h), g = c.getContext("2d");
    g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, w, h);
    const buf = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
    let s = ""; for (const v of buf) s += String.fromCharCode(v); return btoa(s);
  }, [await readFile(join(RAW, from), "base64"), w, h]);
  await writeFile(join(OUT, to), Buffer.from(out, "base64")); console.log("wrote", to);
}

await browser.close(); server.close();
await rm(scratch, { recursive: true, force: true });
if (!KEEP_RAW) await rm(RAW, { recursive: true, force: true });
