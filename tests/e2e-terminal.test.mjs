// 终端 / Terminal (runtime/apps/terminal.js): the M1 shell at the smallest screen, the three commands,
// history, the chin pad, HOME and zh/en. Needs Playwright, which the repo does not depend on, so it skips
// without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-terminal.test.mjs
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
  browser = await launchChromium(pw);
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (p) => p.locator("#term-out").textContent();
const seen = (p, text) => p.waitForFunction((s) => document.getElementById("term-out").textContent.includes(s), text, { timeout: 8000 });
/* the last rendered scrollback row: the prompt row is the one before it, so it can never satisfy an echo check */
const lastLine = (p) => p.locator("#term-out .term-line").last().textContent();

/* the input is a real <input>: fill it, then Enter, as a phone keyboard would */
async function submit(p, line) {
  await p.fill("#term-input", line);
  await p.press("#term-input", "Enter");
}

async function openTerm(t, opts = {}) {
  const { init, ...context } = opts;
  const p = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true, locale: "en-US", ...context });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  if (init) await p.addInitScript(init);
  await p.goto(`${base}/runtime/?app=terminal&debug`, { waitUntil: "load" });
  await p.waitForSelector("#v-terminal:not([hidden])", { timeout: 15000 });
  await p.waitForFunction(() => window.LP && document.getElementById("term-out") &&
    document.getElementById("term-out").textContent.trim().length > 0, null, { timeout: 15000 });
  const key = async (...bs) => {
    for (const b of bs) {
      await p.evaluate((x) => { window.LOPDA_DEBUG.setButton(x, true); window.LOPDA_DEBUG.setButton(x, false); }, b);
      await sleep(80);
    }
  };
  return { p, errors, key };
}

test("terminal: 331 x 359, one scroll region, header/input/Done in view, and the welcome", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const welcome = await page.evaluate(() => {
    const out = document.getElementById("term-out");
    return {
      title: document.getElementById("term-title").textContent.trim(),
      version: document.getElementById("term-version").textContent.trim(),
      text: out.textContent,
      wantTitle: LP.tr("term.title"),
      wantWelcome: LP.tr("term.welcome.title"),
      wantHint: LP.tr("term.welcome.hint"),
      wantPh: document.getElementById("term-input").placeholder,
    };
  });
  assert.equal(welcome.title, welcome.wantTitle, "the header names the program");
  assert.ok(welcome.text.includes(welcome.wantWelcome), "the welcome title is on the scrollback");
  assert.ok(welcome.text.includes(welcome.wantHint), "the welcome hint is on the scrollback");
  assert.ok(welcome.version.length > 0, "the header shows a version");
  assert.equal(welcome.wantPh, await page.evaluate(() => LP.tr("term.input.ph")));

  /* the smallest handheld screen: an iPhone SE in a browser tab (331 x 359 with the chin pad) */
  await page.setViewportSize({ width: 375, height: 587 });
  await page.waitForTimeout(150);
  const small = await page.evaluate(() => {
    const s = document.getElementById("screen"), v = document.getElementById("v-terminal");
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const input = r("term-input"), bar = r("term-bar"), view = v.getBoundingClientRect();
    return {
      screen: [s.clientWidth, s.clientHeight],
      view: { sw: v.scrollWidth, cw: v.clientWidth, sh: v.scrollHeight, ch: v.clientHeight },
      page: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
      inputIn: input.top >= view.top - 1 && input.bottom <= view.bottom + 1 && input.height >= 43.5,
      barIn: bar.top >= view.top - 1 && bar.bottom <= view.bottom + 1 && bar.height > 0,
    };
  });
  assert.deepEqual(small.screen, [331, 359], "the smallest LCD");
  assert.ok(small.view.sw <= small.view.cw + 1, "the view has no sideways scroll");
  assert.ok(small.view.sh <= small.view.ch + 1, "the view itself does not scroll");
  assert.ok(small.page.sw <= small.page.cw + 1, "the page has no sideways scroll");
  assert.ok(small.page.sh <= small.page.ch + 1, "the page has no vertical scroll");
  assert.ok(small.inputIn, "the 44 px input row sits inside the view");
  assert.ok(small.barIn, "the header sits inside the view");
  assert.equal(await page.locator("#term-done").isVisible(), true, "Done is always reachable");
  assert.equal(await page.locator("#term-stop").count(), 1, "the Stop control exists in the input row");
  assert.equal(await page.locator("#term-input").isVisible(), true);
  assert.equal(await page.locator("#term-title").isVisible(), true);

  await page.locator("#screen").screenshot({ path: "/tmp/lopda-terminal-331.png" });

  /* fill the scrollback, then prove #term-out is the only thing that scrolls */
  for (let i = 0; i < 8; i++) await submit(page, "help");
  await page.waitForFunction(() => {
    const o = document.getElementById("term-out");
    return o.scrollHeight > o.clientHeight + 1;
  }, null, { timeout: 8000 });
  const scrolls = await page.evaluate(() => {
    const v = document.getElementById("v-terminal"), list = [];
    for (const e of [v, ...v.querySelectorAll("*")]) {
      if (e.hidden || e.closest("[hidden]") || !e.getClientRects().length) continue;
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) list.push(e.id || e.className || e.nodeName);
    }
    return list;
  });
  assert.ok(scrolls.includes("term-out"), "the output scrolls: " + JSON.stringify(scrolls));
  assert.deepEqual(scrolls.filter((x) => x !== "term-out"), [], "the output is the only scrolling region");
  assert.deepEqual(errors, []);
});

test("terminal: help, echo, clear and an unknown command through the input", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);

  await submit(page, "echo hello terminal");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "hello terminal";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "hello terminal", "the echoed line, not the prompt line");

  await submit(page, 'echo "hello world"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "hello world";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "hello world", "M2 groups a quoted argument into one word");

  await submit(page, "help");
  const summary = await page.evaluate(() => [LP.tr("term.cmd.echo.summary"), LP.tr("term.cmd.clear.summary"), LP.tr("term.cmd.help.summary")]);
  await seen(page, summary[0]);
  for (const s of summary) assert.ok((await out(page)).includes(s), "help lists: " + s);
  for (const name of ["help", "clear", "echo"]) assert.ok((await out(page)).includes(name), name + " is listed");

  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  assert.equal((await out(page)).trim(), "", "clear empties the scrollback");

  await submit(page, "no-such-command-xyz");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && /not found/i.test(l[l.length - 1].textContent);
  }, null, { timeout: 8000 });
  assert.match(await lastLine(page), /not found/i);
  assert.deepEqual(errors, []);
});

test("terminal: quoted words, escaped operators, ; and && follow the M2 grammar", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);

  /* quotes and escapes keep an operator or a space as one literal word */
  await submit(page, 'echo "a|b;c>d&&e"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "a|b;c>d&&e";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "a|b;c>d&&e", "quoted operators are text");

  await submit(page, String.raw`echo a\|b`);
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "a|b";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "a|b", "an escaped pipe is text");

  /* ; runs both commands, in order */
  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await submit(page, "echo one; echo two");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length >= 2 && l[l.length - 2].textContent === "one" && l[l.length - 1].textContent === "two";
  }, null, { timeout: 8000 });

  /* && runs the next command after success */
  await submit(page, "echo yes && echo after");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length >= 2 && l[l.length - 2].textContent === "yes" && l[l.length - 1].textContent === "after";
  }, null, { timeout: 8000 });

  /* && skips after a failure, until ; resets the chain */
  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await submit(page, "no-such-command-xyz && echo skipped-line; echo reset-line");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "reset-line";
  }, null, { timeout: 8000 });
  const lines = await page.evaluate(() => [...document.querySelectorAll("#term-out .term-line")].map((e) => e.textContent));
  assert.ok(lines.includes("reset-line"), "the ; branch ran");
  assert.equal(lines.includes("skipped-line"), false, "the && branch was skipped");
  assert.ok(lines.some((x) => /not found/i.test(x)), "the failure still explains itself");
  assert.deepEqual(errors, []);
});

test("terminal: an unterminated quote is a syntax error and the terminal keeps working", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const before = await page.locator("#term-out .term-line").count();
  await submit(page, 'echo "unterminated');
  await page.waitForFunction((n) => document.querySelectorAll("#term-out .term-line").length > n, before, { timeout: 8000 });
  assert.ok((await lastLine(page)).length > 0, "the error has a line on the scrollback");
  assert.equal(await page.locator("#v-terminal").isVisible(), true, "the terminal did not crash");

  await submit(page, "echo recovered");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "recovered";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "recovered", "the next command still runs");
  assert.deepEqual(errors, []);
});

test("terminal: Up and Down walk the command history", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await submit(page, "echo one");
  await seen(page, "one");
  await submit(page, "echo two");
  await seen(page, "two");

  await page.click("#term-input");
  await page.press("#term-input", "ArrowUp");
  assert.equal(await page.inputValue("#term-input"), "echo two", "Up recalls the newest command");
  await page.press("#term-input", "ArrowUp");
  assert.equal(await page.inputValue("#term-input"), "echo one");
  await page.press("#term-input", "ArrowDown");
  assert.equal(await page.inputValue("#term-input"), "echo two", "Down walks back towards the present");
  assert.deepEqual(errors, []);
});

test("terminal: the chin pad runs A (submit), B (clear the line) and START (help)", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors, key } = await openTerm(t);

  await page.fill("#term-input", "echo pad-a");
  await key("a");
  await seen(page, "pad-a");

  await page.fill("#term-input", "echo must-not-run");
  await key("b");
  assert.equal(await page.inputValue("#term-input"), "", "B clears the line");
  await page.press("#term-input", "Enter");
  await page.waitForTimeout(150);
  assert.ok(!(await out(page)).includes("must-not-run"), "the cleared line is never run");

  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await key("start");
  await seen(page, "help");
  assert.match(await out(page), /echo/);
  assert.deepEqual(errors, []);
});

test("terminal: Done gives the keyboard back and HOME still works", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.locator("#gamepad").isVisible(), true, "Terminal keeps the chin pad");
  await page.click("#term-input");
  assert.equal(await page.evaluate(() => document.activeElement.id), "term-input");
  assert.equal(await page.locator("#term-done").isVisible(), true);
  await page.click("#term-done");
  assert.notEqual(await page.evaluate(() => document.activeElement.id), "term-input", "the input gives up the focus");
  assert.equal(await page.locator("#home-key").isVisible(), true, "the HOME key is reachable again");
  await page.click("#home-key");
  await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });
  assert.equal(await page.locator("#v-terminal").isVisible(), false);
  assert.equal(await page.locator("#gamepad").isVisible(), false, "HOME puts the chin pad away");
  assert.deepEqual(errors, []);
});

test("terminal: zh/en follow LP.setLang in the title and the input placeholder", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const read = () => page.evaluate(() => ({
    title: document.getElementById("term-title").textContent,
    ph: document.getElementById("term-input").placeholder,
    wantTitle: LP.tr("term.title"),
    wantPh: LP.tr("term.input.ph"),
  }));

  await page.evaluate(() => LP.setLang("en"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  const en = await read();
  assert.equal(en.title, en.wantTitle);
  assert.equal(en.ph, en.wantPh);

  await page.evaluate(() => LP.setLang("zh"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  const zh = await read();
  assert.equal(zh.title, zh.wantTitle);
  assert.equal(zh.ph, zh.wantPh);
  assert.notEqual(en.title, zh.title, "the title changes with the language");
  assert.notEqual(en.ph, zh.ph, "the placeholder changes with the language");

  /* the Chinese screen words, including the three command summaries help prints */
  assert.equal(await page.locator("#term-title").textContent(), "终端");
  assert.equal(await page.locator("#term-done").textContent(), "完成");
  assert.equal(await page.locator("#term-stop").textContent(), "停止", "Stop is hidden when idle, but it is translated");
  await submit(page, "help");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.includes("显示这份命令列表"), null, { timeout: 8000 });
  const zhHelp = await out(page);
  for (const words of ["命令", "显示这份命令列表", "清空屏幕", "原样打印文字"]) assert.ok(zhHelp.includes(words), "Chinese help has: " + words);

  await page.evaluate(() => LP.setLang("en"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  assert.equal(await page.locator("#term-title").textContent(), "Terminal");
  assert.deepEqual(errors, []);
});

test("terminal: the software keyboard keeps the header and input on the LCD and gives HOME back through Done", { skip, timeout: 60000 }, async (t) => {
  /* the smallest screen: 331 x 359 with the chin pad */
  const { p: page, errors } = await openTerm(t, { viewport: { width: 375, height: 587 } });
  await page.click("#term-input");
  /* let core's focusin fit run first; without a real keyboard it does not add .kb by itself */
  await page.waitForTimeout(150);
  try {
    /* simulate the phone keyboard exactly as core.js does: .kb and --vvh on <html> */
    await page.evaluate(() => {
      document.documentElement.classList.add("kb");
      document.documentElement.style.setProperty("--vvh", "300px");
    });
    const small = await page.evaluate(() => {
      const s = document.getElementById("screen");
      const v = document.getElementById("v-terminal").getBoundingClientRect();
      const bar = document.getElementById("term-bar").getBoundingClientRect();
      const input = document.getElementById("term-input").getBoundingClientRect();
      return {
        screenW: s.clientWidth,
        barIn: bar.top >= v.top - 1 && bar.bottom <= v.bottom + 1,
        inputIn: input.top >= v.top - 1 && input.bottom <= v.bottom + 1,
        page: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
      };
    });
    assert.equal(small.screenW, 331, "the keyboard is simulated on the 331 px LCD");
    assert.ok(small.barIn, "the header stays inside the terminal view while the keyboard is up");
    assert.ok(small.inputIn, "the input row stays inside the terminal view while the keyboard is up");
    assert.ok(small.page.sw <= small.page.cw + 1, "no sideways page scroll with the keyboard up");
    assert.ok(small.page.sh <= small.page.ch + 1, "no vertical page scroll with the keyboard up");
    assert.equal(await page.locator("#home-key").isVisible(), false, "the .kb rule puts HOME behind the keyboard");

    await page.click("#term-done");
    await page.waitForFunction(() => !document.documentElement.classList.contains("kb"), null, { timeout: 8000 });
    assert.equal(await page.locator("#home-key").isVisible(), true, "Done drops the keyboard and brings HOME back");
  } finally {
    await page.evaluate(() => {
      document.documentElement.classList.remove("kb");
      document.documentElement.style.removeProperty("--vvh");
    }).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal: Stop and Done are 44 x 44 CSS px targets", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.locator("#term-done").isVisible(), true);
  const done = await page.locator("#term-done").boundingBox();
  assert.ok(done, "Done has a box");
  assert.ok(done.width >= 43.5 && done.height >= 43.5, `Done is at least 44 x 44: ${done.width} x ${done.height}`);

  /* Stop is hidden while idle by design; this measures the control, it does not enter a busy state */
  try {
    await page.evaluate(() => { const s = document.getElementById("term-stop"); s.hidden = false; s.disabled = false; });
    const stop = await page.locator("#term-stop").boundingBox();
    assert.ok(stop, "Stop has a box once the row shows it");
    assert.ok(stop.width >= 43.5 && stop.height >= 43.5, `Stop is at least 44 x 44: ${stop.width} x ${stop.height}`);
  } finally {
    await page.evaluate(() => { const s = document.getElementById("term-stop"); s.hidden = true; s.disabled = true; }).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal: output is textContent only, so a quoted echo <b>x</b> stays literal", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await submit(page, 'echo "<b>x</b>"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "<b>x</b>";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "<b>x</b>", "the echoed line is the literal tag");
  const out = await page.evaluate(() => ({
    text: document.getElementById("term-out").textContent,
    bold: document.querySelectorAll("#term-out b").length,
  }));
  assert.ok(out.text.includes("<b>x</b>"), "the literal tag is shown as text");
  assert.equal(out.bold, 0, "no <b> element was created in the scrollback");
  assert.deepEqual(errors, []);
});

test("terminal: a Bluetooth keyboard keeps typing after Enter, with no software keyboard up", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("kb")), false, "no software keyboard is simulated");
  await page.click("#term-input");
  await page.fill("#term-input", "echo first");
  await page.press("#term-input", "Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "term-input", "submit keeps the prompt focused without .kb");

  /* no click on the input: a hardware keyboard is still typing into it */
  await page.keyboard.type("echo second");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "second";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "second");
  assert.deepEqual(errors, []);
});

test("terminal: the display strips an emoji from an echoed line", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const face = String.fromCodePoint(0x1F642);
  const before = await page.locator("#term-out .term-line").count();
  await submit(page, "echo " + face);
  /* the prompt row and echo's blank row: both go through the display path */
  await page.waitForFunction((n) => document.querySelectorAll("#term-out .term-line").length >= n + 2, before, { timeout: 8000 });
  assert.ok(!(await out(page)).includes(face), "the display path removes U+1F642");
  assert.equal(await lastLine(page), "", "the emoji-only echo prints a blank line");
  assert.deepEqual(errors, []);
});

test("terminal: without storage it still opens and says storage is unavailable", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t, {
    init: () => { Object.defineProperty(window, "indexedDB", { configurable: true, value: undefined }); },
  });
  await page.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…", null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => !!LP.S.db), false, "the store is unavailable");
  assert.ok((await out(page)).includes(await page.evaluate(() => LP.tr("term.nostore"))), "the welcome says storage is unavailable");
  await submit(page, "echo still works");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "still works";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "still works", "the commands work without storage");
  assert.deepEqual(errors.filter((e) => !/Lo-PDA storage failed/.test(e)), []);
});

/* The 200-entry history cap and the 5,000-line / 1 MiB model cap are code-review concerns:
   filling them in a browser would be slow and prove less than reading the bounds in terminal.js. */

/* M1 has only instant commands, so there is nothing to interrupt. The engine unit test covers abort -> 130. */
test("terminal: Ctrl+C and Escape while a command runs", { skip: skip || "M1 has no command that can be made busy; abort is covered by tests/terminal-engine.test.mjs", timeout: 60000 }, async () => {
  assert.fail("unreachable: there is no busy command in M1");
});
