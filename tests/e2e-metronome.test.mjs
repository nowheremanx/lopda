// Metronome 1.0.0: one hardware screen at 331 x 359 and 390 x 844 in both languages; the beat and cell steppers, a
// cell toggle, the Triplets preset, playback lighting, and the save dev.html keeps in localStorage. Needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-metronome.test.mjs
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

const APP = "registry/apps/metronome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm" };
let server, base, browser;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try {
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials", "--autoplay-policy=no-user-gesture-required"] });
  if (process.env.SHOTS) await mkdir(process.env.SHOTS, { recursive: true });
});
after(async () => { await browser?.close(); server?.close(); });

/* a fresh context per case: the app starts on DEFAULT, the stage is set to the phone size under test.
   `saveData` seeds PAD storage (dev.html keeps it under lopda-dev:<id> in its own localStorage). */
async function open(t, lang, size, saveData) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => context.close());
  if (saveData) {
    /* the init script runs before dev.html's scripts, so the app's PAD.load already sees the save */
    await context.addInitScript((save) => {
      try { localStorage.setItem("lopda-dev:metronome", JSON.stringify({ beat: save })); } catch (e) {}
    }, saveData);
  }
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=${APP}&lang=${lang}`);
  await p.waitForFunction(() => document.getElementById("log").textContent.includes("loaded registry/apps/metronome"));
  await p.evaluate(({ w, h }) => {
    const s = document.querySelector(".screen");
    s.style.width = w + "px";
    s.style.height = h + "px";
  }, size);
  await sleep(250);
  let frame = null;
  for (let i = 0; i < 60 && !frame; i++) {
    for (const f of p.frames()) {
      if (f === p.mainFrame()) continue;
      try { await f.waitForSelector("#stage", { timeout: 200 }); frame = f; break; } catch {}
    }
    if (!frame) await sleep(100);
  }
  assert.ok(frame, "the app frame loaded");
  return { p, frame, errors };
}

async function shot(frame, name) {
  if (!process.env.SHOTS) return;
  const el = await frame.frameElement();
  await el.screenshot({ path: join(process.env.SHOTS, name + ".png") });
}

/* nothing scrolls and every visible button is inside the frame */
async function fits(frame, what) {
  const r = await frame.evaluate(() => {
    const W = innerWidth, H = innerHeight, out = [];
    document.querySelectorAll("button").forEach((b) => {
      if (!b.offsetParent) return;
      const q = b.getBoundingClientRect();
      if (q.width <= 0 || q.height <= 0) return;
      if (q.left < -0.6 || q.top < -0.6 || q.right > W + 0.6 || q.bottom > H + 0.6) {
        out.push(b.id || b.className || b.textContent);
      }
    });
    return { W, H, out, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      bw: document.body.scrollWidth, bh: document.body.scrollHeight };
  });
  assert.equal(r.out.length, 0, `${what}: every button inside the frame (${r.out.join(", ")})`);
  assert.ok(r.sw <= r.W && r.sh <= r.H, `${what}: the page does not scroll (${r.sw}x${r.sh} in ${r.W}x${r.H})`);
  assert.ok(r.bw <= r.W && r.bh <= r.H, `${what}: the body does not scroll (${r.bw}x${r.bh})`);
}

const SIZES = [
  { w: 331, h: 359 },
  { w: 390, h: 844 }
];

for (const size of SIZES) {
  for (const lang of ["zh", "en"]) {
    const tag = `${lang}-${size.w}x${size.h}`;
    test(`metronome (${tag}): fits, edits beats and cells, presets, plays and saves`, { skip, timeout: 90000 }, async (t) => {
      const { p, frame, errors } = await open(t, lang, size);
      assert.deepEqual(await frame.evaluate(() => [innerWidth, innerHeight]), [size.w, size.h]);

      assert.equal(await frame.locator("#title").textContent(), lang === "en" ? "Beat Grid" : "节拍器");
      assert.equal(await frame.locator("#presets").textContent(), lang === "en" ? "Presets" : "预设");
      assert.equal(await frame.locator("#go").textContent(), lang === "en" ? "Start" : "开始");
      assert.equal(await frame.locator("#dots .dot").count(), 4);
      assert.equal(await frame.locator("#cells .col").count(), 4);
      for (let i = 0; i < 4; i++) assert.equal(await frame.locator(`#cells .col[data-beat="${i}"] .cell`).count(), 1);
      await fits(frame, "start");
      await shot(frame, `${tag}-1-home`);

      /* one more beat, one fewer */
      await frame.locator("#beatsPlus").click();
      assert.equal(await frame.locator("#dots .dot").count(), 5);
      assert.equal(await frame.locator("#cells .col").count(), 5);
      await fits(frame, "+ beat");
      await frame.locator("#beatsMinus").click();
      assert.equal(await frame.locator("#dots .dot").count(), 4);
      assert.equal(await frame.locator("#cells .col").count(), 4);

      /* beat 2 gains a third cell (two rings; the accent dot is cell 0); the others keep one ring */
      await frame.locator('#cellplusrow .cellplus[data-beat="1"]').click();
      assert.equal(await frame.locator('#cells .col[data-beat="1"] .cell').count(), 2);
      assert.equal(await frame.locator('#cells .col[data-beat="0"] .cell').count(), 1);
      assert.equal(await frame.locator('#cells .col[data-beat="2"] .cell').count(), 1);

      /* a cell toggles off and on */
      const cell = frame.locator('#cells .col[data-beat="0"] .cell[data-cell="1"]');
      assert.match(await cell.getAttribute("class"), /\bon\b/);
      await cell.click();
      assert.match(await cell.getAttribute("class"), /\boff\b/);
      await cell.click();
      assert.match(await cell.getAttribute("class"), /\bon\b/);
      await fits(frame, "edited");
      await shot(frame, `${tag}-2-grid`);

      /* presets: a sheet over the whole frame, rows a finger can hit */
      await frame.locator("#presets").click();
      await frame.waitForSelector("#sheet.open");
      const sheet = await frame.evaluate(() => {
        const r = document.getElementById("sheet").getBoundingClientRect();
        const rows = [...document.querySelectorAll("#presetList .preset")];
        return { l: r.left, t: r.top, rt: r.right, b: r.bottom, W: innerWidth, H: innerHeight,
          rows: rows.length, h: rows.length ? Math.min(...rows.map((b) => b.getBoundingClientRect().height)) : 0,
          sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
      });
      assert.ok(Math.abs(sheet.l) < 0.6 && Math.abs(sheet.t) < 0.6 &&
        Math.abs(sheet.rt - sheet.W) < 0.6 && Math.abs(sheet.b - sheet.H) < 0.6, "the sheet covers the frame");
      assert.equal(sheet.rows, 12);
      assert.ok(sheet.h >= 44, `preset rows are at least 44 px tall (got ${sheet.h})`);
      assert.ok(sheet.sw <= sheet.W && sheet.sh <= sheet.H, "the sheet does not scroll the page");
      await shot(frame, `${tag}-3-presets`);
      await frame.locator('.preset[data-id="triplets"]').click();
      await frame.waitForFunction(() => !document.getElementById("sheet").classList.contains("open"));
      assert.equal(await frame.locator("#cells .col").count(), 4);
      for (let i = 0; i < 4; i++) assert.equal(await frame.locator(`#cells .col[data-beat="${i}"] .cell`).count(), 2);
      await fits(frame, "triplets");
      await shot(frame, `${tag}-4-triplets`);

      /* the save follows 300 ms after the last change */
      await sleep(450);
      const saved = await p.evaluate(() => {
        try { return JSON.parse(localStorage.getItem("lopda-dev:metronome") || "null"); } catch { return null; }
      });
      assert.ok(saved && saved.beat, "the beat save is written");
      assert.equal(saved.beat.v, 1);
      assert.equal(saved.beat.bpm, 90);
      assert.equal(saved.beat.beats.length, 4);
      saved.beat.beats.forEach((b) => assert.equal(b.sub.length, 3));

      /* start: a cell (and its beat's dot) lights within 1.5 s; pause: nothing stays lit */
      await frame.locator("#go").click();
      assert.equal(await frame.locator("#go").textContent(), lang === "en" ? "Pause" : "暂停");
      await frame.waitForFunction(() => document.querySelectorAll(".cell.lit").length > 0, null, { timeout: 1500 });
      /* the accent dot marks the beat; it lights on a beat within the next one */
      await frame.waitForFunction(() => document.querySelectorAll(".dot.lit").length > 0, null, { timeout: 1500 });
      assert.equal(await frame.locator(".dot.lit").count(), 1);
      await shot(frame, `${tag}-5-playing`);
      await frame.locator("#go").click();
      await sleep(600);
      assert.equal(await frame.locator(".cell.lit").count(), 0);
      assert.equal(await frame.locator(".dot.lit").count(), 0);
      assert.equal(await frame.locator("#go").textContent(), lang === "en" ? "Start" : "开始");
      await fits(frame, "paused");

      assert.deepEqual(errors, []);
    });
  }
}

test("metronome: a seeded save loads its BPM, beat count, cells and accents", { skip, timeout: 40000 }, async (t) => {
  const save = { v: 1, bpm: 150, beats: [
    { acc: 0, sub: [true, true, true] },
    { acc: 3, sub: [true, true, true] }
  ] };
  const { frame, errors } = await open(t, "zh", { w: 331, h: 359 }, save);
  await frame.waitForFunction(() => document.getElementById("bpmShow").textContent.indexOf("150") === 0);
  assert.equal(await frame.locator("#dots .dot").count(), 2);
  assert.equal(await frame.locator("#cells .col").count(), 2);
  assert.equal(await frame.locator('#cells .col[data-beat="0"] .cell').count(), 2);
  assert.equal(await frame.locator('#cells .col[data-beat="1"] .cell').count(), 2);
  assert.match(await frame.locator('#dots .dot[data-beat="1"]').getAttribute("class"), /\bacc3\b/);
  await fits(frame, "seeded save");
  assert.deepEqual(errors, []);
});

for (const size of SIZES) {
  for (const lang of ["zh", "en"]) {
    const tag = `${lang}-${size.w}x${size.h}`;
    test(`metronome (${tag}): 7x8 column buttons, reset and help`, { skip, timeout: 90000 }, async (t) => {
      const save = { v: 1, bpm: 90, beats: Array.from({ length: 7 }, (_, i) => ({
        acc: i === 0 ? 0 : 1,
        sub: Array(8).fill(true)
      })) };
      const { p, frame, errors } = await open(t, lang, size, save);
      await frame.waitForFunction(() => document.querySelectorAll("#cells .col").length === 7);
      assert.equal(await frame.locator("#dots .dot").count(), 7);
      for (let i = 0; i < 7; i++) {
        assert.equal(await frame.locator(`#cells .col[data-beat="${i}"] .cell`).count(), 7);
      }

      /* the top bar: no Help button of its own (help is in the runtime's menu), Presets inside 331 px */
      const top = await frame.evaluate(() => ({ help: !!document.getElementById("helpBtn"),
        pr: document.getElementById("presets").getBoundingClientRect().right, W: innerWidth }));
      assert.equal(top.help, false, "no Help button on the screen");
      assert.ok(top.pr <= top.W + 0.5, "Presets inside the frame");

      /* the column buttons are real buttons: 28 px tall, max 36 wide, centred, inside */
      const info = await frame.evaluate(() => {
        const W = innerWidth, H = innerHeight;
        const cols = [...document.querySelectorAll(".col")].map((c) => {
          const r = c.getBoundingClientRect();
          return r.left + r.width / 2;
        });
        const btns = [...document.querySelectorAll("#cellminusrow button, #cellplusrow button")].map((b) => {
          const r = b.getBoundingClientRect();
          return { beat: +b.getAttribute("data-beat"), left: r.left, top: r.top, right: r.right,
            bottom: r.bottom, w: r.width, h: r.height };
        });
        const rings = [...document.querySelectorAll("#cells .cell i")].map((i) => i.getBoundingClientRect());
        const dot = document.querySelector('#dots .dot[data-beat="0"] i').getBoundingClientRect();
        const plus = document.getElementById("cellplusrow").getBoundingClientRect();
        return { W, H, cols, btns,
          ringTop: Math.min(...rings.map((r) => r.top)), ringBottom: Math.max(...rings.map((r) => r.bottom)),
          dotBottom: dot.bottom, plusTop: plus.top,
          sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
      });
      assert.equal(info.btns.length, 14);
      for (const b of info.btns) {
        assert.ok(b.h >= 28, `column button ${b.beat} is ${b.h} px tall`);
        assert.ok(b.w <= 36.5, `column button ${b.beat} is ${b.w} px wide`);
        assert.ok(b.left >= -0.5 && b.top >= -0.5 && b.right <= info.W + 0.5 && b.bottom <= info.H + 0.5,
          `column button ${b.beat} is inside the frame`);
        assert.ok(Math.abs((b.left + b.right) / 2 - info.cols[b.beat]) < 1.5,
          `column button ${b.beat} is centred on its column`);
      }
      assert.ok(info.ringTop >= info.dotBottom - 0.5, "the first ring clears the accent dot");
      assert.ok(info.ringBottom <= info.plusTop + 0.5, "the last ring clears the plus row");
      assert.ok(info.sw <= info.W && info.sh <= info.H, "the page does not scroll");
      await fits(frame, "7 beats x 8 cells");
      await shot(frame, `${tag}-6-seven-by-eight`);

      /* change the beat count and the BPM, then play */
      await frame.locator("#beatsMinus").click();
      assert.equal(await frame.locator("#cells .col").count(), 6);
      for (let i = 0; i < 5; i++) await frame.locator("#bpmPlus").click();
      await frame.waitForFunction(() => document.getElementById("bpmShow").textContent.indexOf("95") === 0);
      await frame.locator("#go").click();
      await frame.waitForFunction(() => document.querySelectorAll(".cell.lit").length > 0, null, { timeout: 1500 });

      /* the presets sheet's Reset row, and the dialog */
      await frame.locator("#presets").click();
      await frame.waitForSelector("#sheet.open");
      const resetRect = await frame.evaluate(() => {
        const r = document.getElementById("resetBtn").getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, H: innerHeight, text: document.getElementById("resetBtn").textContent };
      });
      assert.ok(resetRect.top < resetRect.H && resetRect.bottom <= resetRect.H + 0.5, "Reset row visible in the sheet");
      assert.equal(resetRect.text, lang === "en" ? "Reset" : "重置");

      await frame.locator("#resetBtn").click();
      await frame.waitForSelector("#dialog.open");
      const dlg = await frame.evaluate(() => ({
        text: document.getElementById("dlgText").textContent,
        cancel: document.getElementById("dlgCancel").textContent,
        reset: document.getElementById("dlgReset").textContent,
        active: document.activeElement && document.activeElement.id,
        cancelSel: document.getElementById("dlgCancel").classList.contains("sel"),
        resetSel: document.getElementById("dlgReset").classList.contains("sel")
      }));
      assert.equal(dlg.text, lang === "en" ? "Back to the default: 4 beats, eighths, 90 BPM?" : "回到默认：4 拍、八分、90 BPM？");
      assert.equal(dlg.cancel, lang === "en" ? "Cancel" : "取消");
      assert.equal(dlg.reset, lang === "en" ? "Reset" : "重置");
      assert.equal(dlg.active, "dlgCancel", "Cancel focused by default");
      assert.equal(dlg.cancelSel, true);
      assert.equal(dlg.resetSel, false);
      await shot(frame, `${tag}-6b-reset-dialog`);

      /* B closes the dialog, the sheet stays */
      await frame.locator("#dlgCancel").focus();
      await p.keyboard.press("z");
      await frame.waitForFunction(() => !document.getElementById("dialog").classList.contains("open"));
      assert.equal(await frame.locator("#sheet.open").count(), 1, "the sheet stays after B");

      /* the runtime's back also closes the dialog */
      await frame.locator("#resetBtn").click();
      await frame.waitForSelector("#dialog.open");
      await p.locator("#back").click();
      await p.evaluate(() => window.scrollTo(0, 0));
      await frame.waitForFunction(() => !document.getElementById("dialog").classList.contains("open"));
      assert.equal(await frame.locator("#sheet.open").count(), 1, "the sheet stays after back");

      /* Cancel (Enter on the focused Cancel) keeps 6 beats and 95 BPM */
      await frame.locator("#resetBtn").click();
      await frame.waitForSelector("#dialog.open");
      await frame.locator("#dlgCancel").focus();
      await p.keyboard.press("Enter");
      await frame.waitForFunction(() => !document.getElementById("dialog").classList.contains("open"));
      assert.equal(await frame.locator("#sheet.open").count(), 1);
      await frame.locator("#sheetClose").click();
      await frame.waitForFunction(() => !document.getElementById("sheet").classList.contains("open"));
      assert.equal(await frame.locator("#cells .col").count(), 6);
      assert.equal(await frame.locator("#bpmShow").textContent(), "95BPM");

      /* Reset selected with Right, confirmed with Enter: 4 beats, 90 BPM, stopped and saved */
      await frame.locator("#presets").click();
      await frame.waitForSelector("#sheet.open");
      await frame.locator("#resetBtn").click();
      await frame.waitForSelector("#dialog.open");
      await frame.locator("#dlgCancel").focus();
      await p.keyboard.press("ArrowRight");
      assert.equal(await frame.evaluate(() => document.getElementById("dlgReset").classList.contains("sel")), true);
      await p.keyboard.press("Enter");
      await frame.waitForFunction(() => !document.getElementById("dialog").classList.contains("open") &&
        !document.getElementById("sheet").classList.contains("open"));
      assert.equal(await frame.locator("#cells .col").count(), 4);
      assert.equal(await frame.locator("#dots .dot").count(), 4);
      assert.equal(await frame.locator("#bpmShow").textContent(), "90BPM");
      assert.equal(await frame.locator("#go").textContent(), lang === "en" ? "Start" : "开始");
      await sleep(600);
      assert.equal(await frame.locator(".cell.lit").count(), 0);
      assert.equal(await frame.locator(".dot.lit").count(), 0);
      const saved = await p.evaluate(() => {
        try { return JSON.parse(localStorage.getItem("lopda-dev:metronome") || "null"); } catch { return null; }
      });
      assert.ok(saved && saved.beat, "the reset is saved");
      assert.equal(saved.beat.bpm, 90);
      assert.equal(saved.beat.beats.length, 4);
      assert.deepEqual(saved.beat.beats.map((b) => b.sub.length), [2, 2, 2, 2]);
      await shot(frame, `${tag}-7-reset`);

      /* Help: a scrolling page with the real dot styles, closed by its button and by the runtime back */
      /* help comes from the runtime's menu: the dev harness's Help button stands in for it */
      await frame.page().locator("#help").click();
      /* the harness's button sits below a tall frame: bring the frame back into the viewport before tapping in it */
      await (await frame.frameElement()).scrollIntoViewIfNeeded();
      await frame.waitForSelector("#helppage.open");
      const help = await frame.evaluate(() => {
        const body = document.getElementById("helpBody");
        return {
          headings: [...body.querySelectorAll("h3")].map((h) => h.textContent),
          dots: body.querySelectorAll(".legend .dot").length,
          cells: body.querySelectorAll(".legend .cell").length,
          sh: body.scrollHeight, ch: body.clientHeight,
          sw: document.documentElement.scrollWidth, shPage: document.documentElement.scrollHeight,
          W: innerWidth, H: innerHeight,
          close: document.getElementById("helpClose").textContent
        };
      });
      assert.deepEqual(help.headings, lang === "zh" ? ["怎么用", "练什么", "速度", "按键"] : ["How it works", "What to practise", "Tempo", "Keys"]);
      assert.equal(help.dots, 4);
      assert.equal(help.cells, 2);
      assert.equal(help.close, lang === "en" ? "Close" : "关闭");
      assert.ok(help.sw <= help.W && help.shPage <= help.H, "the help page does not scroll the page");
      await shot(frame, `${tag}-8-help-top`);
      if (help.sh > help.ch) {
        const scrolled = await frame.evaluate(() => {
          const b = document.getElementById("helpBody");
          b.scrollTop = b.scrollHeight;
          return b.scrollTop;
        });
        assert.ok(scrolled > 0, "the help body scrolls when needed");
      }
      await shot(frame, `${tag}-8-help`);
      await frame.locator("#helpClose").click();
      await frame.waitForFunction(() => !document.getElementById("helppage").classList.contains("open"));
      /* help comes from the runtime's menu: the dev harness's Help button stands in for it */
      await frame.page().locator("#help").click();
      /* the harness's button sits below a tall frame: bring the frame back into the viewport before tapping in it */
      await (await frame.frameElement()).scrollIntoViewIfNeeded();
      await frame.waitForSelector("#helppage.open");
      await p.locator("#back").click();
      await p.evaluate(() => window.scrollTo(0, 0));
      await frame.waitForFunction(() => !document.getElementById("helppage").classList.contains("open"));

      assert.deepEqual(errors, []);
    });
  }
}

