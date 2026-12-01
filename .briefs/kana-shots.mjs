#!/usr/bin/env node
/* Deterministic screenshots of the Kana app (registry/apps/kana-cards), for proving a refactor leaves
   its screens alone.

     node tmp-playtest/kana-shots.mjs capture <repoRoot> <outDir>
     node tmp-playtest/kana-shots.mjs compare <dirA> <dirB> <diffDir>

   Every app file is read from <repoRoot> (the static server and the dev harness), so the same script runs
   against another worktree. Chromium is started only through <repoRoot>/tests/helpers.mjs launchChromium:
   it adds the mute flags and a silent stand-in for speechSynthesis, so the owner's Mac stays silent.
   Screens are driven by seeded saves and by the app's own targets (window.__kana), never faked. */
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join, extname, normalize, dirname, basename } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

/* Playwright lives beside this repo, not in it (the repo has no npm dependencies). */
const PLAYWRIGHT = "/Volumes/spare/local/Projects/lopda/node_modules/playwright/index.mjs";
const APP = "registry/apps/kana-cards";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
const SIZES = [[331, 359], [390, 664]];
const sizeName = (w, h) => w + "x" + h;
/* the harness's chin pad sits under the stage and a 390 x 664 stage overflows over it; hide it, so a
   screenshot of the stage region is the app alone. The harness's keyboard still sends the same keys. */
const HARNESS_CSS = "#pad{display:none!important}";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ determinism, injected into every frame */

function initScript() {
  /* mulberry32, seed 1 */
  var a = 1;
  Math.random = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /* a frozen-but-advancing clock: 2026-12-01 09:00 local, advancing with performance.now */
  var RealDate = Date, BASE = new RealDate(2026, 11, 1, 9, 0, 0).getTime(), t0 = performance.now();
  function nowMs() { return BASE + (performance.now() - t0); }
  function FakeDate() {
    if (this instanceof FakeDate) {
      if (arguments.length) return new (Function.prototype.bind.apply(RealDate, [null].concat([].slice.call(arguments))))();
      return new RealDate(nowMs());
    }
    return new RealDate(nowMs()).toString();
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = nowMs;
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  window.Date = FakeDate;
  /* a switch for the app frame's timers: a blinking tag and a voice fallback are animations, not screens.
     The blink timer starts after the switch is on, so the path always shows the "Start" tag. */
  window.__kanaShots = { freeze: false };
  var setI = window.setInterval, setT = window.setTimeout;
  window.setInterval = function (fn, ms) {
    return setI.call(window, function () { if (window.__kanaShots.freeze) return; return fn.apply(this, arguments); }, ms);
  };
  window.setTimeout = function (fn, ms) {
    return setT.call(window, function () { if (window.__kanaShots.freeze) return; return fn.apply(this, arguments); }, ms);
  };
  /* PAD.say.languages lists a Japanese voice in the harness, so a lesson asks one question by ear.
     No voice is faked here: the harness's speech answers "unavailable" when this Chromium has none,
     and the frozen timers of the lesson screens mean the app never even calls it. */
}

/* ------------------------------------------------------------------ server and harness helpers (from tests/e2e-kana-cards.test.mjs) */

async function startServer(repoRoot) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(repoRoot, path.endsWith("/") ? path + "index.html" : path);
    try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function appFrame(p, lang) {
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 15000 });
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD, null, { timeout: 300 }); frame = f; } catch {} }
    if (!frame) await sleep(50);
  }
  if (!frame) throw new Error("the app frame did not load");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await frame.waitForFunction((want) => document.documentElement.lang === want, lang === "zh" ? "zh-CN" : "en", { timeout: 8000 });
  await frame.waitForFunction(() => document.body.classList.contains("home"), null, { timeout: 8000 });
  return frame;
}

/* the save is written through the harness: the sandboxed app cannot touch localStorage */
async function seed(p, lang, doc) {
  await p.evaluate((state) => {
    localStorage.setItem("lopda-dev:kana-cards", JSON.stringify({ "kana-cards-state": state }));
  }, doc);
  await p.reload({ waitUntil: "load" });
  await p.addStyleTag({ content: HARNESS_CSS });
  return appFrame(p, lang);
}

async function pressPad(p, button) {
  const KEY = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", a: "x", b: "z", start: "Enter", select: "Shift" };
  await p.keyboard.press(KEY[button]);
  await sleep(30);
}

async function pickHome(p, frame, index) {
  for (let i = 0; i < 3; i++) await pressPad(p, "up");
  for (let i = 0; i < index; i++) await pressPad(p, "down");
  await pressPad(p, "a");
  await sleep(60);
}

async function setStage(p, frame, w, h) {
  await p.locator("#app").evaluate((el, size) => {
    el.style.width = size[0] + "px"; el.style.height = size[1] + "px"; el.style.flex = "none";
  }, [w, h]);
  await frame.waitForFunction((size) => document.documentElement.clientWidth === size[0] &&
    document.documentElement.clientHeight === size[1], [w, h], { timeout: 8000 });
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/* a tap on a lesson target, by its id: the canvas gets the pointer events a finger sends. The kit's 400 ms guard
   ignores a tap just after the screen changed, so the tap waits for it, as a learner would. */
async function tapTarget(frame, id) {
  await frame.waitForFunction((want) => window.__kana.targets().some((t) => t.id === want) &&
    (!window.__kana.learn() || window.__kana.learn().mayTap !== false), id, { timeout: 8000 });
  await frame.evaluate((want) => {
    const t = window.__kana.targets().find((x) => x.id === want), c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = { clientX: r.left + t.x + t.w / 2, clientY: r.top + t.y + t.h / 2, bubbles: true, pointerId: 1 };
    c.dispatchEvent(new PointerEvent("pointerdown", o));
    c.dispatchEvent(new PointerEvent("pointerup", o));
  }, id);
  await sleep(30);
}

async function answerRight(frame) {
  const s = await frame.evaluate(() => window.__kana.learn());
  const ex = s.ex;
  if (s.phase === "fb" || ex.view === "intro") { await tapTarget(frame, "next"); return; }
  if (ex.view === "pick") { await tapTarget(frame, "opt" + ex.answer); return; }
  if (ex.view === "match") {
    for (let i = 0; i < ex.left.length; i++) {
      await tapTarget(frame, "L" + i);
      await tapTarget(frame, "R" + ex.right.findIndex((r) => r.key === ex.left[i].key));
    }
    return;
  }
  const used = [];
  for (const ch of ex.chars) {
    const i = ex.tiles.findIndex((t, k) => t === ch && !used.includes(k));
    used.push(i);
    await tapTarget(frame, "tile" + i);
  }
  await tapTarget(frame, "check");
}

async function advanceUntil(frame, pred) {
  for (let i = 0; i < 60; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (!s) throw new Error("no lesson state");
    if (s.mode === "done") throw new Error("the session ended before the wanted screen");
    if (pred(s)) return s;
    await answerRight(frame);
  }
  throw new Error("never reached the wanted screen");
}

async function playToEnd(frame) {
  for (let i = 0; i < 120; i++) {
    const s = await frame.evaluate(() => window.__kana.learn());
    if (s.mode === "done") return s;
    await answerRight(frame);
  }
  throw new Error("the session did not end");
}

async function waitLearn(frame, src, arg) {
  await frame.waitForFunction(src, arg, { timeout: 10000 });
}

async function toPath(p, frame) {
  await pickHome(p, frame, 0);
  await waitLearn(frame, () => window.__kana.learn() && window.__kana.learn().mode === "path");
}

async function startLesson(p, frame, n) {
  await toPath(p, frame);
  await tapTarget(frame, "n" + (n || 0));
  await waitLearn(frame, () => window.__kana.learn() && window.__kana.learn().mode === "lesson");
}

async function toTable(p, frame) {
  if (await frame.evaluate(() => document.body.classList.contains("list"))) return;
  await pickHome(p, frame, 1);
  await frame.waitForFunction(() => document.body.classList.contains("list"), null, { timeout: 8000 });
}

async function openTrace(p, frame) {
  await toTable(p, frame);
  await frame.locator('#reference button[aria-label="あ a"]').click();
  await frame.waitForFunction(() => document.body.classList.contains("card"), null, { timeout: 8000 });
  await frame.locator("#write").click();
  await waitLearn(frame, () => window.__kana.learn() && window.__kana.learn().mode === "trace" &&
    window.__kana.learn().trace.step === 0);
}

async function freeze(frame, on) {
  await frame.evaluate((v) => { if (window.__kanaShots) window.__kanaShots.freeze = v; }, on);
}

/* the daily review's seed: three kana due today (0, 1 and a box-3 2), one due tomorrow */
const REVIEW_SEED = { v: 4, script: "hira", index: 0, stats: { hira: {}, kata: {} },
  srs: { hira: { 0: [1, "2026-12-01"], 1: [1, "2026-12-01"], 2: [3, "2026-12-01"], 3: [1, "2026-12-02"] }, kata: {} },
  days: { last: "2026-11-28", streak: 5 }, newDay: { day: "2026-12-01", hira: 0, kata: 0 },
  les: { hira: [0], kata: [] }, goal: { day: "", n: 0 }, log: [] };

/* ------------------------------------------------------------------ the screens */

/* trace screens keep the timers running: the stroke-order film is the screen */
const SCREENS = [
  { name: "home", lang: "zh", reach: async () => {} },
  { name: "table", lang: "zh", reach: async ({ p, frame }) => { await toTable(p, frame); } },
  { name: "card", lang: "zh", reach: async ({ p, frame }) => {
    await toTable(p, frame);
    await frame.locator('#reference button[aria-label="あ a"]').click();
    await frame.waitForFunction(() => document.body.classList.contains("card"), null, { timeout: 8000 });
  } },
  { name: "path-hira", lang: "zh", reach: async ({ p, frame }) => { await toPath(p, frame); } },
  { name: "path-kata", lang: "zh", reach: async ({ p, frame }) => {
    await toPath(p, frame);
    await tapTarget(frame, "kata");
    await waitLearn(frame, () => window.__kana.learn() && window.__kana.learn().mode === "path" &&
      window.__kana.targets().some((t) => t.id === "hira"));
  } },
  { name: "lesson-intro", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.phase === "ask" && s.ex.view === "intro"; });
  } },
  { name: "lesson-pick", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.view === "pick");
  } },
  { name: "lesson-listen", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.type === "listen");
  } },
  { name: "lesson-listen-noaudio", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.type === "listen");
    await tapTarget(frame, "noaudio");
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.phase === "ask" && s.ex.ask === "askKana" &&
      !!s.ex.big && !s.ex.autoSay; });
  } },
  { name: "lesson-match", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.view === "match");
  } },
  { name: "lesson-build", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.view === "build");
  } },
  { name: "answer-right", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    const s = await advanceUntil(frame, (st) => st.mode === "lesson" && st.phase === "ask" && st.ex.view === "pick");
    await tapTarget(frame, "opt" + s.ex.answer);
    await waitLearn(frame, () => { const st = window.__kana.learn(); return st.phase === "fb" && st.fb && st.fb.ok === true; });
  } },
  { name: "answer-wrong", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    const s = await advanceUntil(frame, (st) => st.mode === "lesson" && st.phase === "ask" && st.ex.view === "pick");
    const wrong = s.ex.options.findIndex((o, i) => i !== s.ex.answer);
    await tapTarget(frame, "opt" + wrong);
    await waitLearn(frame, () => { const st = window.__kana.learn(); return st.phase === "fb" && st.fb && st.fb.ok === false; });
  } },
  { name: "quit-dialog", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.phase === "ask" && s.ex.view === "intro"; });
    await tapTarget(frame, "quit");
    await frame.waitForFunction(() => window.__kana.targets().some((t) => t.id === "dlg0"), null, { timeout: 8000 });
  } },
  { name: "lesson-done", lang: "zh", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await playToEnd(frame);
  } },
  { name: "review-done", lang: "zh", seed: REVIEW_SEED, reach: async ({ p, frame }) => {
    await toPath(p, frame);
    await tapTarget(frame, "review");
    await waitLearn(frame, () => window.__kana.learn() && window.__kana.learn().kind === "review" &&
      window.__kana.learn().mode === "lesson");
    await playToEnd(frame);
  } },
  { name: "trace-watch", lang: "zh", live: true, reach: async ({ p, frame }) => {
    await openTrace(p, frame);
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.trace.anim === s.trace.strokes; });
  } },
  { name: "trace-trace", lang: "zh", live: true, reach: async ({ p, frame }) => {
    await openTrace(p, frame);
    await tapTarget(frame, "go");
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.trace.step === 1 && s.phase === "ask"; });
  } },
  { name: "trace-write", lang: "zh", live: true, reach: async ({ p, frame }) => {
    await openTrace(p, frame);
    await tapTarget(frame, "go");
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.trace.step === 1 && s.phase === "ask"; });
    await tapTarget(frame, "step2");
    await waitLearn(frame, () => { const s = window.__kana.learn(); return s.trace.step === 2 && s.phase === "ask"; });
  } },
  { name: "home-en", lang: "en", reach: async () => {} },
  { name: "lesson-build-en", lang: "en", reach: async ({ p, frame }) => {
    await startLesson(p, frame, 0);
    await advanceUntil(frame, (s) => s.mode === "lesson" && s.phase === "ask" && s.ex.view === "build");
  } }
];

/* ------------------------------------------------------------------ capture */

async function capture(repoRoot, outDir) {
  const t0 = Date.now();
  const { server, base } = await startServer(repoRoot);
  const pw = await import(PLAYWRIGHT);
  const helpers = await import(pathToFileURL(join(repoRoot, "tests", "helpers.mjs")).href);
  /* the one launch this script may make: launchChromium adds the mute flags and the quiet speech */
  const browser = await helpers.launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  const targetsAll = {};
  const skipped = [];
  const errors = [];
  try {
    for (const [w, h] of SIZES) {
      for (const sc of SCREENS) {
        const key = `${sizeName(w, h)}/${sc.name}`;
        let p = null;
        try {
          p = await browser.newPage({ viewport: { width: 900, height: 1000 }, hasTouch: true });
          p.on("pageerror", (e) => errors.push(`${key}: pageerror ${e.message}`));
          p.on("console", (m) => { if (m.type() === "error") errors.push(`${key}: console ${m.text()}`); });
          await p.addInitScript(initScript);
          const url = `${base}/sdk/dev.html?app=${APP}&lang=${sc.lang}`;
          await p.goto(url, { waitUntil: "load" });
          await p.addStyleTag({ content: HARNESS_CSS });
          let frame = await appFrame(p, sc.lang);
          if (sc.seed) frame = await seed(p, sc.lang, sc.seed);
          /* the home's aria label carries the table's script only once PAD.load has settled */
          await frame.waitForFunction(() => {
            const c = document.querySelector("#home canvas");
            return !!c && /平假名|片假名|Hiragana|Katakana/.test(c.getAttribute("aria-label") || "");
          }, null, { timeout: 10000 });
          await setStage(p, frame, w, h);
          /* a lesson screen: stop the blink tick and the voice fallback timers before any of them starts.
             A trace screen keeps its timers, since the stroke-order film is the screen. */
          if (!sc.live) await freeze(frame, true);
          await sc.reach({ p, frame });
          await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await sleep(400);   /* the lesson screens redraw on a frame of their own after a tap */
          const targets = await frame.evaluate(() => window.__kana.targets());
          targetsAll[key] = targets.map((t) => ({ id: t.id, x: Math.round(t.x * 100) / 100, y: Math.round(t.y * 100) / 100,
            w: Math.round(t.w * 100) / 100, h: Math.round(t.h * 100) / 100 }));
          await p.evaluate(() => scrollTo(0, 0));
          const box = await p.locator("#app").boundingBox();
          if (!box) throw new Error("the app stage has no box");
          const file = join(outDir, sizeName(w, h), sc.name + ".png");
          await mkdir(dirname(file), { recursive: true });
          await p.screenshot({ path: file, clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
          console.log(`captured ${key}`);
        } catch (e) {
          skipped.push({ key, reason: e && e.message ? e.message : String(e) });
          console.log(`SKIPPED ${key}: ${e && e.message ? e.message : e}`);
        } finally {
          if (p) await p.close().catch(() => {});
        }
      }
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "targets.json"), JSON.stringify(targetsAll, null, 2));
  if (errors.length) {
    console.log("\npage errors (not fatal):");
    for (const e of errors) console.log("  " + e);
  }
  console.log(`\n${Object.keys(targetsAll).length} screens captured, ${skipped.length} skipped, ` +
    `${SCREENS.length * SIZES.length} attempted in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const s of skipped) console.log(`skipped ${s.key}: ${s.reason}`);
}

/* ------------------------------------------------------------------ compare */

async function walkPngs(dir) {
  const out = [];
  async function walk(d, rel) {
    let entries;
    try { entries = await readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) await walk(join(d, e.name), rel ? rel + "/" + e.name : e.name);
      else if (/\.png$/i.test(e.name)) out.push(rel ? rel + "/" + e.name : e.name);
    }
  }
  await walk(dir, "");
  return out.sort();
}

async function readTargets(dir) {
  try { return JSON.parse(await readFile(join(dir, "targets.json"), "utf8")); } catch { return null; }
}

function rectEq(a, b) { return a && b && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 &&
  Math.abs(a.w - b.w) < 0.01 && Math.abs(a.h - b.h) < 0.01; }

/* how targets.json differs for one screen: the ids, or the rects of the ids that are the same */
function targetChange(ta, tb) {
  if (!ta && !tb) return "";
  const A = ta || [], B = tb || [];
  const aIds = A.map((t) => t.id), bIds = B.map((t) => t.id);
  if (aIds.join("|") !== bIds.join("|")) {
    return `ids ${aIds.length ? aIds.join(",") : "—"} -> ${bIds.length ? bIds.join(",") : "—"}`;
  }
  const moved = A.filter((t, i) => !rectEq(t, B[i])).map((t) => t.id);
  return moved.length ? "rects " + moved.join(",") : "";
}

async function compare(dirA, dirB, diffDir) {
  const t0 = Date.now();
  const pngs = await walkPngs(dirA);
  const ta = await readTargets(dirA), tb = await readTargets(dirB);
  const targetKeys = [...new Set([...Object.keys(ta || {}), ...Object.keys(tb || {})])].sort();
  const pw = await import(PLAYWRIGHT);
  /* compare has no repoRoot: this script's own repo holds the helpers (and they are app-independent) */
  const helpers = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "tests", "helpers.mjs")).href);
  const browser = await helpers.launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const rows = [];
  try {
    for (const rel of pngs) {
      const [size] = rel.split("/");
      const screen = basename(rel, ".png");
      const key = size + "/" + screen;
      let row = { screen, size, diff: "-", bbox: "-", target: "" };
      const fileA = join(dirA, rel), fileB = join(dirB, rel);
      let bufA, bufB;
      try { bufA = await readFile(fileA); } catch (e) { row.diff = "no A"; rows.push(row); continue; }
      try { bufB = await readFile(fileB); } catch (e) { row.diff = "missing in B"; rows.push(row); continue; }
      if (Buffer.compare(bufA, bufB) === 0) {
        row.diff = "0";
      } else {
        const res = await page.evaluate(async ({ a, b }) => {
          function load(src) {
            return new Promise((res, rej) => {
              const img = new Image();
              img.onload = () => res(img);
              img.onerror = () => rej(new Error("cannot decode a png"));
              img.src = "data:image/png;base64," + src;
            });
          }
          const ia = await load(a), ib = await load(b);
          const wa = ia.naturalWidth, ha = ia.naturalHeight, wb = ib.naturalWidth, hb = ib.naturalHeight;
          const W = Math.max(wa, wb), H = Math.max(ha, hb);
          function pixels(img, w, h) {
            const c = document.createElement("canvas"); c.width = w; c.height = h;
            const x = c.getContext("2d", { willReadFrequently: true });
            x.fillStyle = "#ffffff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0);
            return x.getImageData(0, 0, w, h).data;
          }
          const pa = pixels(ia, W, H), pb = pixels(ib, W, H);
          let count = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const i = (y * W + x) * 4;
              if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2] || pa[i + 3] !== pb[i + 3]) {
                count++;
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
              }
            }
          }
          /* before | after | diff, red where the pixels differ */
          const out = document.createElement("canvas"); out.width = W * 3; out.height = H;
          const o = out.getContext("2d");
          o.fillStyle = "#ffffff"; o.fillRect(0, 0, W * 3, H);
          o.drawImage(ia, 0, 0); o.drawImage(ib, W, 0);
          o.fillStyle = "#ffffff"; o.fillRect(W * 2, 0, W, H);
          const pd = o.getImageData(W * 2, 0, W, H);
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const i = (y * W + x) * 4;
              if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2] || pa[i + 3] !== pb[i + 3]) {
                pd.data[i] = 255; pd.data[i + 1] = 0; pd.data[i + 2] = 0; pd.data[i + 3] = 255;
              }
            }
          }
          o.putImageData(pd, W * 2, 0);
          return { count, x0, y0, x1, y1, w: W, h: H, png: out.toDataURL("image/png") };
        }, { a: bufA.toString("base64"), b: bufB.toString("base64") });
        row.diff = String(res.count);
        row.bbox = res.count ? `${res.x0},${res.y0} ${res.x1},${res.y1}` : "-";
        if (res.count) {
          const out = join(diffDir, rel);
          await mkdir(dirname(out), { recursive: true });
          await writeFile(out, Buffer.from(res.png.replace(/^data:image\/png;base64,/, ""), "base64"));
        }
      }
      row.target = targetChange(ta && ta[key], tb && tb[key]);
      rows.push(row);
    }
    /* screens with targets but no png */
    for (const key of targetKeys) {
      if (pngs.some((rel) => rel.replace(/\.png$/i, "") === key)) continue;
      const [size, ...rest] = key.split("/");
      rows.push({ screen: rest.join("/"), size, diff: "no png", bbox: "-", target: targetChange(ta && ta[key], tb && tb[key]) });
    }
  } finally {
    await browser.close().catch(() => {});
  }
  const wScreen = Math.max(6, ...rows.map((r) => r.screen.length));
  console.log(["SCREEN".padEnd(wScreen), "SIZE".padEnd(8), "DIFF PX".padStart(8), "BBOX".padEnd(22), "TARGET CHANGES"].join("  "));
  console.log(["-".repeat(wScreen), "-".repeat(8), "-".repeat(8), "-".repeat(22), "-".repeat(14)].join("  "));
  for (const r of rows) {
    console.log([r.screen.padEnd(wScreen), r.size.padEnd(8), r.diff.padStart(8), r.bbox.padEnd(22), r.target].join("  "));
  }
  const diffs = rows.filter((r) => r.diff !== "0" && r.diff !== "-" && r.diff !== "no png").length;
  console.log(`\n${pngs.length} png compared, ${diffs} with differing pixels, ${rows.filter((r) => r.target).length} with target changes, ` +
    `${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

/* ------------------------------------------------------------------ main */

const mode = process.argv[2];
try {
  if (mode === "capture") {
    if (!process.argv[3] || !process.argv[4]) throw new Error("usage: kana-shots.mjs capture <repoRoot> <outDir>");
    await capture(process.argv[3], process.argv[4]);
  } else if (mode === "compare") {
    if (!process.argv[3] || !process.argv[4] || !process.argv[5]) throw new Error("usage: kana-shots.mjs compare <dirA> <dirB> <diffDir>");
    await compare(process.argv[3], process.argv[4], process.argv[5]);
  } else {
    console.log("usage: kana-shots.mjs capture <repoRoot> <outDir> | compare <dirA> <dirB> <diffDir>");
  }
} catch (e) {
  console.error(e && e.stack ? e.stack : String(e));
}
process.exitCode = 0;   /* a difference is a result, not a failure */
