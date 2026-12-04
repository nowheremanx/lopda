// Chords (和弦大全) 1.2.0: the main screen, the picker and the finder at the smallest and largest LCD, a search that
// lands on C#m7b5, turning through voicings, the two orders (in the picker) and the two views, each string played on its
// own, naming a chord from the frets, the progressions it belongs to (连接), and the save.
// The app is plain HTML with no runtime around it here: a fake PAD is injected before the app's own script.
// Needs Playwright, which the repo does not depend on, so the test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-chord-book.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const SMALL = { width: 331, height: 473 };   // the smallest LCD without the chin pad, sdk/UI.md section 1
const LARGE = { width: 386, height: 738 };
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

/* the app's only outside contact: PAD with a save store and a log of the sounds it asked for */
const fakePad = ([lang, saved]) => {
  const handlers = {};
  window.__log = [];
  window.__saves = saved ? { set: saved } : {};
  window.__press = (k) => (handlers.press || []).forEach((fn) => fn(k));
  window.__help = () => (handlers.help || []).forEach((fn) => fn());
  window.__back = () => (handlers.back || []).forEach((fn) => fn());
  window.__backOn = () => (handlers.back || []).length;
  window.PAD = {
    lang,
    sfx(s) { window.__log.push(typeof s === "string" ? s : "custom"); },
    save(k, v) { window.__saves[k] = JSON.parse(JSON.stringify(v)); },
    load(k) { return Promise.resolve(window.__saves[k] == null ? null : window.__saves[k]); },
    on(kind, fn) { (handlers[kind] = handlers[kind] || []).push(fn); },
    off(kind, fn) { if (handlers[kind]) handlers[kind] = handlers[kind].filter((g) => g !== fn); },
    guard() {},
    isDown() { return false; }
  };
};

async function open(t, { size = SMALL, lang = "zh", saved = null } = {}) {
  const context = await browser.newContext({ viewport: size, hasTouch: true });
  const p = await context.newPage();
  t.after(() => context.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(fakePad, [lang, saved]);
  await p.goto(`${base}/registry/apps/chord-book/index.html`);
  await p.waitForFunction(() => document.getElementById("line").textContent.length > 0);
  await p.waitForTimeout(100);
  return { p, errors };
}
async function tap(p, sel) { await (typeof sel === "string" ? p.locator(sel) : sel).tap(); await p.waitForTimeout(80); }
const text = (p, sel) => p.locator(sel).textContent();
/* every visible button sits inside the screen, is 44 px tall or more, and nothing scrolls sideways */
async function fits(p, scope, size, what) {
  const r = await p.evaluate((scope) => {
    const root = document.querySelector(scope);
    const out = { wide: document.documentElement.scrollWidth > innerWidth, bad: [] };
    root.querySelectorAll("button").forEach((b) => {
      const box = b.getBoundingClientRect();
      if (!box.width) return;
      if (box.height < 44) out.bad.push(`${b.id || b.textContent} is ${box.height}px tall`);
      if (box.left < 0 || box.right > innerWidth + 0.5) out.bad.push(`${b.id || b.textContent} is cut at the side`);
    });
    return out;
  }, scope);
  assert.equal(r.wide, false, `${what} at ${size.width}x${size.height}: no sideways scroll`);
  assert.deepEqual(r.bad, [], `${what} at ${size.width}x${size.height}`);
}
async function inside(p, sel, size, what) {
  const b = await p.locator(sel).boundingBox();
  assert.ok(b && b.y >= 0 && b.y + b.height <= size.height + 0.5, `${what}: ${sel} is on screen at ${size.width}x${size.height}`);
}

test("chord-book: opens on C x32010; the box, the notes and the footer fit the smallest and largest screen", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    assert.equal(await text(p, "#cname"), "C");
    assert.match(await text(p, "#line"), /^x32010 · 1 \/ \d+ · 开放$/);
    assert.equal(await text(p, "#tones"), "xCRE3G5CRE3", "one cell per string: x, R, 3, 5, R, 3");
    await fits(p, "body > header", size, "header");
    await fits(p, "body > footer", size, "footer");
    await fits(p, "#tones", size, "the strings");
    for (const sel of ["#pic", "#line", "#tones", "#strum"]) await inside(p, sel, size, "main screen");
    const w = await p.locator("#pic").evaluate((c) => parseInt(c.style.width, 10));
    assert.ok(w >= 208 && w % 104 === 0, `the box is drawn at a whole scale: ${w}px`);
    await tap(p, "#view");
    assert.equal(await p.locator("#pic").evaluate((c) => c.width), 150, "the neck view");
    await inside(p, "#pic", size, "neck view");
    assert.deepEqual(errors, []);
  }
});

test("chord-book: the picture keeps one size through every voicing, the map included; the rows around it do not move", { skip, timeout: 120000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    for (const name of ["C", "Ebmaj7"]) {
      await tap(p, "#chord");
      await p.locator("#q").fill(name);
      await tap(p, "#qgo");
      const n = Number((await text(p, "#line")).match(/ \/ (\d+)/)[1]);
      const seen = new Set();
      for (let i = 0; i < n; i++) {
        for (const map of [false, true]) {
          /* SELECT cycles box -> neck -> map -> improv -> box */
          if (map) await p.evaluate(() => { window.__press("select"); window.__press("select"); });
          const r = await p.evaluate(() => ({
            pic: document.getElementById("pic").style.width,
            line: document.getElementById("line").getBoundingClientRect().height,
            tones: document.getElementById("tones").getBoundingClientRect().height,
            cells: [...document.querySelectorAll("#tones .tone")].map((c) => Math.round(c.getBoundingClientRect().height)).join(",")
          }));
          seen.add(`${r.pic} ${r.line} ${r.tones} ${r.cells.split(",").every((h) => h === "44")}`);
          if (map) await p.evaluate(() => { window.__press("select"); window.__press("select"); });
        }
        await p.evaluate(() => window.__press("right"));
      }
      assert.equal(seen.size, 1, `${name} at ${size.width}x${size.height}: one picture size, row heights and 44 px cells: ${[...seen].join(" | ")}`);
      assert.match([...seen][0], / true$/, "every string cell is 44 px");
    }
    assert.deepEqual(errors, []);
  }
});

test("chord-book: a search lands on C#m7b5; voicings turn, sort and view switch, and all of it is saved", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")));
  await tap(p, "#qgo");
  assert.equal(await text(p, "#msg"), "先输入一个和弦名", "an empty search asks for a name");
  await p.locator("#q").fill("c#m7-5");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#cname"), "C#m7b5");
  assert.equal(await text(p, "#qname"), "半减七");
  assert.match(await text(p, "#line"), /^x4545x · 1 \//);
  await tap(p, "#next");
  assert.match(await text(p, "#line"), /^9x998x · 2 \//);
  await tap(p, "#prev");
  await tap(p, "#prev");
  assert.match(await text(p, "#line"), / · (\d+) \/ \1 · /, "Prev from the first wraps to the last");
  await tap(p, "#next");
  /* the order is a setting in the picker, not a header button */
  assert.equal(await p.locator("#sort").count(), 0);
  await tap(p, "#chord");
  assert.equal(await text(p, "#sortH"), "按法顺序");
  await tap(p, p.locator("#sorts button", { hasText: "按把位" }));
  assert.ok(await p.locator("#sorts button", { hasText: "按把位" }).evaluate((b) => b.classList.contains("sel")));
  await tap(p, "#pback");
  assert.equal(await text(p, "#cname"), "C#m7b5", "Back keeps the chord");
  assert.match(await text(p, "#line"), /^x4545x · /, "the same voicing stays in view when the order changes");
  await tap(p, "#view");
  await p.waitForTimeout(400);
  const s = await p.evaluate(() => window.__saves.set);
  assert.equal(s.v, 1);
  assert.deepEqual(s.cur.root, 1);
  assert.equal(s.cur.q, "m7b5");
  assert.equal(s.sort, "pos");
  assert.equal(s.view, "neck");
  assert.equal(s.recent[0], "C#m7b5");
  /* an unknown name stays in the picker and says so */
  await tap(p, "#chord");
  await p.locator("#q").fill("Cxyz");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#msg"), "这个版本只收 32 种和弦（认不出 Cxyz）");
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")));
  await p.locator("#q").fill("C$&");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#msg"), "这个版本只收 32 种和弦（认不出 C$&）", "a query is text, not a replacement pattern");
  await tap(p, "#pback");
  assert.deepEqual(errors, []);

  /* a second start comes back to the same place */
  const again = await open(t, { saved: s });
  assert.equal(await text(again.p, "#cname"), "C#m7b5");
  await tap(again.p, "#chord");
  assert.ok(await again.p.locator("#sorts button", { hasText: "按把位" }).evaluate((b) => b.classList.contains("sel")));
  await tap(again.p, "#pback");
  assert.equal(await again.p.locator("#pic").evaluate((c) => c.width), 150);
});

test("chord-book: the picker chooses root, quality and bass in one visit; the keys work too", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await fits(p, "#picker", size, "picker");
    await tap(p, p.locator("#roots button", { hasText: /^D$/ }));
    await tap(p, p.locator("#quals button", { hasText: "maj7" }).first());
    await tap(p, p.locator("#basses button", { hasText: /^F#\/Gb$/ }));
    assert.equal(await text(p, "#ptitle"), "Dmaj7/F#");
    await tap(p, "#pok");
    assert.equal(await text(p, "#cname"), "Dmaj7/F#");
    assert.match(await text(p, "#line"), /^\S+ · 1 \//);
    await p.evaluate(() => window.__press("down"));
    assert.equal(await text(p, "#cname"), "Dm7/F#", "Down steps to the next quality, the bass kept");
    await p.evaluate(() => window.__press("start"));
    await p.evaluate(() => window.__press("right"));
    await p.evaluate(() => window.__press("a"));
    assert.equal(await text(p, "#cname"), "Ebm7/F#");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.7: the picker's six groups list the new qualities, and Cmaj9 opens on its own shape", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  assert.deepEqual(await p.locator("#quals h3").allTextContents(),
    ["三和弦", "七和弦", "挂留", "加音、六", "九、十一、十三", "变化属七"]);
  await tap(p, p.locator("#quals button", { hasText: "maj9" }).first());
  assert.equal(await text(p, "#ptitle"), "Cmaj9");
  await tap(p, "#pok");
  assert.equal(await text(p, "#cname"), "Cmaj9");
  assert.equal(await text(p, "#qname"), "大九");
  assert.match(await text(p, "#line"), /^x3243x · 1 \/ /);
  assert.equal(await text(p, "#tones"), "xCRE3B7D9x", "the G is left out: the 9, 7 and 3 are what make the colour");
  /* the improv view knows it: Ionian first, and the 9 still reads last */
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  assert.match(await text(p, "#qname"), /^C Ionian（大调） · 1 \/ 3$/);
  assert.equal(await text(p, "#line"), "R 3 11 5 13 7 9");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.7: the finder names a six-nine and an add11 too", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await p.locator("#q").fill("C6/9");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#cname"), "C6/9");
  assert.match(await text(p, "#line"), /^x32233 · /);
  await tap(p, "#chord");
  await p.locator("#q").fill("Cadd11");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#cname"), "Cadd11");
  assert.match(await text(p, "#line"), /^x32011 · /);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.8: group 5 has four rows; C7b9 and Caug7 open on the right chord and shape", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await fits(p, "#picker", size, "the picker with four altered dominants");
    const group5 = await p.evaluate(() => {
      const h = [...document.querySelectorAll("#quals h3")].find((e) => e.textContent === "变化属七");
      return [...h.nextElementSibling.querySelectorAll("button")].map((b) => b.querySelector("b").textContent);
    });
    assert.deepEqual(group5, ["7#9", "7b9", "7b5", "7#5"], "one row each: aug7 is not a second quality");
    await p.locator("#q").fill("C7b9");
    await tap(p, "#qgo");
    assert.equal(await text(p, "#cname"), "C7b9");
    assert.equal(await text(p, "#qname"), "属七降九");
    assert.match(await text(p, "#line"), /^x32320 · 1 \//);
    /* the same chord under another name: Caug7 is C7#5, and its hand-written shape comes first */
    await tap(p, "#chord");
    await p.locator("#q").fill("Caug7");
    await tap(p, "#qgo");
    assert.equal(await text(p, "#cname"), "C7#5");
    assert.equal(await text(p, "#qname"), "属七升五");
    assert.match(await text(p, "#line"), /^x36350 · 1 \//);
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.9: groups 2, 3 and 4 take the four colours; Cmaj7#11 and C9sus4 open on their shapes", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await fits(p, "#picker", size, "the picker with the four new qualities");
    const groups = await p.evaluate(() => {
      const out = {};
      document.querySelectorAll("#quals h3").forEach((h) => {
        out[h.textContent] = [...h.nextElementSibling.querySelectorAll("button")].map((b) => b.querySelector("b").textContent);
      });
      return out;
    });
    assert.deepEqual(groups["挂留"], ["sus2", "sus4", "7sus4", "9sus4"], "group 2 gains 9sus4");
    assert.deepEqual(groups["加音、六"], ["add9", "6", "m6", "6/9", "add11", "madd9"], "group 3 gains madd9");
    assert.deepEqual(groups["九、十一、十三"], ["9", "m9", "maj9", "13", "m11", "maj7#11", "m13"], "group 4 gains maj7#11 and m13");
    /* the Lydian major 7: x34000 has the #11 on the D string, and the improv view opens on Lydian */
    await p.locator("#q").fill("Cmaj7#11");
    await tap(p, "#qgo");
    assert.equal(await text(p, "#cname"), "Cmaj7#11");
    assert.equal(await text(p, "#qname"), "大七升十一");
    assert.match(await text(p, "#line"), /^x34000 · 1 \//);
    assert.equal(await text(p, "#tones"), "xCRF##11G5B7E3", "C, F# #11, G 5, B 7, E 3");
    await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
    assert.equal(await text(p, "#view"), "即兴");
    assert.equal(await text(p, "#qname"), "C Lydian · 1 / 2");
    assert.equal(await text(p, "#line"), "R 3 #11 5 13 7 9");
    /* back to the box for a search, which keeps the saved view */
    await tap(p, "#view");
    assert.equal(await text(p, "#view"), "框图");
    /* 9sus4, under its shorter name too: x3333x omits the 5th */
    await tap(p, "#chord");
    await p.locator("#q").fill("C9sus");
    await tap(p, "#qgo");
    assert.equal(await text(p, "#cname"), "C9sus4", "9sus reads as the canonical 9sus4");
    assert.equal(await text(p, "#qname"), "属九挂四");
    assert.match(await text(p, "#line"), /^x3333x · 1 \//);
    assert.deepEqual(errors, []);
  }
});

test("chord-book: the finder names the frets, starts from the picked chord and shows the chord it found", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await tap(p, "#tofind");
    assert.ok(await p.locator("#finder").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#fname"), "C");
    assert.equal(await text(p, "#xo"), "x··o·o", "x for a muted string, o for an open one, · for a fretted one");
    await fits(p, "#finder", size, "finder");
    for (const sel of ["#fname", "#fsee", "#xo"]) await inside(p, sel, size, "finder");
    /* the G string at fret 2: x32210 */
    await tap(p, p.locator("#frets button").nth(6 + 3));
    assert.equal(await text(p, "#fname"), "C6");
    assert.match(await text(p, "#falt"), /Am\/C/);
    await tap(p, "#fsee");
    assert.equal(await text(p, "#cname"), "C6");
    assert.match(await text(p, "#line"), /^x32210 · /);
    /* a cluster is no chord, and Show is off; 1.4.7's 13 is named before the third note spoils it */
    await tap(p, "#chord");
    await tap(p, "#tofind");
    await tap(p, p.locator("#frets button").nth(0));
    await tap(p, p.locator("#frets button").nth(1));
    assert.equal(await text(p, "#fname"), "C13/F", "the new thirteenth is named");
    await tap(p, p.locator("#frets button").nth(3));
    assert.equal(await text(p, "#fname"), "不是这一版的 32 种和弦");
    assert.ok(await p.locator("#fsee").isDisabled());
    await tap(p, "#fback");
    assert.equal(await text(p, "#cname"), "C6");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.1: the finder's position moves the shape, and the x/o row names only x and o", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  /* F 133211: every string fretted, so the whole shape can move and stay a chord */
  await tap(p, "#chord");
  await p.locator("#q").fill("F");
  await tap(p, "#qgo");
  await tap(p, "#chord");
  await tap(p, "#tofind");
  assert.equal(await text(p, "#fname"), "F");
  assert.equal(await text(p, "#xo"), "······", "a fretted string is neither x nor o");
  const held = () => p.evaluate(() => {
    const out = {};
    document.querySelectorAll("#frets button").forEach((b, i) => { if (b.classList.contains("sel")) out[i % 6] = b.textContent; });
    return out;
  });
  assert.deepEqual(await held(), { 0: "1", 1: "3", 2: "3", 3: "2", 4: "1", 5: "1" });
  /* + moves the shape up a fret, the five-fret grid with it: F becomes F# 244322, and Listen plays the shifted notes */
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes.slice()); return play(notes, gap, ring); };
  });
  await tap(p, "#fup");
  assert.equal(await text(p, "#fname"), "F#");
  assert.equal(await text(p, "#fpos"), "2 品起");
  assert.deepEqual(await held(), { 0: "2", 1: "4", 2: "4", 3: "3", 4: "2", 5: "2" });
  await tap(p, "#fplay");
  assert.deepEqual(await p.evaluate(() => window.__notes[0]), [42, 49, 54, 58, 61, 66]);
  /* down goes back; down again from fret 1 is refused, because a fretted note would leave the neck */
  await tap(p, "#fdown");
  assert.equal(await text(p, "#fname"), "F");
  await tap(p, "#fdown");
  assert.equal(await text(p, "#fname"), "F", "still F: no note below fret 1");
  assert.equal(await text(p, "#fpos"), "1 品起");
  /* the x/o row: a fretted string mutes, a muted string opens, an open string mutes */
  await tap(p, p.locator("#xo button").nth(0));
  assert.equal(await text(p, "#xo"), "x·····");
  await tap(p, p.locator("#xo button").nth(0));
  assert.equal(await text(p, "#xo"), "o·····");
  await tap(p, p.locator("#xo button").nth(0));
  assert.equal(await text(p, "#xo"), "x·····");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.1: moving an open shape leaves its open and muted strings where they are", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, "#tofind");
  assert.equal(await text(p, "#xo"), "x··o·o");
  /* C x32010 one fret up: the three fretted notes move, the muted low E and the two open strings do not */
  await tap(p, "#fup");
  assert.equal(await text(p, "#fpos"), "2 品起");
  assert.equal(await text(p, "#fname"), "不是这一版的 32 种和弦");
  assert.equal(await text(p, "#xo"), "x··o·o", "still two open strings and a muted one");
  const held = await p.evaluate(() => {
    const out = {};
    document.querySelectorAll("#frets button").forEach((b, i) => { if (b.classList.contains("sel")) out[i % 6] = b.textContent; });
    return out;
  });
  assert.deepEqual(held, { 1: "4", 2: "3", 4: "2" }, "x43020: only the fretted notes moved");
  assert.ok(await p.locator("#fsee").isDisabled(), "an unknown chord cannot be shown");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.1: a found voicing outside the chord's list is shown first as a temporary one", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, "#tofind");
  /* C x32010 with the low E added at fret 5: 532010 is an Am7 the generator does not list */
  await tap(p, p.locator("#frets button").nth(4 * 6 + 0));
  assert.equal(await text(p, "#fname"), "Am7");
  assert.ok(!(await p.locator("#fsee").isDisabled()));
  const found = await p.evaluate(() => Chords.voicings(Chords.parse("Am7")).length);
  await tap(p, "#fsee");
  assert.equal(await text(p, "#cname"), "Am7");
  assert.match(await text(p, "#line"), /^532010 · 1 \/ \d+ · /);
  const n = Number((await text(p, "#line")).match(/ \/ (\d+)/)[1]);
  assert.equal(n, found + 1, "the temporary voicing is added before the chord's own list");
  assert.equal(await text(p, "#tones"), "ARCb3E5Gb7Cb3E5");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.1: with the sound off, a play is silent rather than an error", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, p.locator("#vol button").nth(0));
  assert.equal(await p.evaluate(() => window.Guitar.level()), 0, "the switch is at Off");
  await tap(p, "#pback");
  await p.evaluate(() => { window.__log = []; });
  await tap(p, "#strum");
  await tap(p, p.locator("#tones button").first());
  assert.deepEqual(await p.evaluate(() => window.__log), [], "no err, and nothing else either");
  await tap(p, "#chord");
  await tap(p, "#tofind");
  await p.evaluate(() => { window.__log = []; });
  await tap(p, "#fplay");
  assert.deepEqual(await p.evaluate(() => window.__log), [], "Listen is silent too");
  /* the fourth play path: a progression's Play must return silently, not beep err (playProg) */
  await tap(p, "#fback");
  await tap(p, "#pback");
  await tap(p, "#prog");
  await p.evaluate(() => { window.__log = []; });
  await tap(p, p.locator("#glist .card .gplay").first());
  await p.waitForTimeout(1250);
  assert.deepEqual(await p.evaluate(() => window.__log), [], "a progression with the switch off is silent too");
  assert.deepEqual(errors, []);
});

test("chord-book 1.5.1: a strum and a tap still return true, and play the sounding midi at capo 0 and 2", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__plays = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => {
      const ok = play(notes, gap, ring);
      window.__plays.push({ notes: Array.from(notes), gap, ring: !!ring, ok });
      return ok;
    };
  });
  await tap(p, "#strum");
  await tap(p, p.locator("#tones button").first());
  const zero = await p.evaluate(() => window.__plays);
  assert.equal(zero.length, 2);
  assert.deepEqual(zero[0].notes, [48, 52, 55, 60, 64], "C x32010 at capo 0");
  assert.equal(zero[0].ok, true, "the strum still returns true");
  assert.deepEqual(zero[1].notes, [48], "the first sounding string alone");
  assert.equal(zero[1].ok, true, "the tap still returns true");
  assert.equal(zero[1].ring, true);
  /* the same shape under capo 2 is D, a tone up */
  await p.evaluate(() => { window.__plays = []; });
  await setCapo(p, 2);
  await tap(p, "#strum");
  await tap(p, p.locator("#tones button").first());
  const two = await p.evaluate(() => window.__plays);
  assert.equal(two.length, 2);
  assert.deepEqual(two[0].notes, [50, 54, 57, 62, 66], "the shape at capo 2");
  assert.deepEqual(two[1].notes, [50]);
  assert.ok(two.every((x) => x.ok), "the strum and the tap still return true");
  assert.deepEqual(errors, []);
});

test("chord-book: English words, the strum plays without an error, the degree map is named", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { lang: "en", size: LARGE });
  assert.equal(await text(p, "#strum"), "Strum");

  assert.equal(await text(p, "#qname"), "major");
  assert.match(await text(p, "#line"), /^x32010 · 1 \/ \d+ · open$/);
  await tap(p, "#strum");
  await tap(p, "#pic");
  assert.equal(await text(p, "#view"), "Box", "a tap on the picture plays a note and leaves the view alone");
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "Neck");
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "Degrees");
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "Improv");
  assert.equal(await text(p, "#qname"), "C Ionian (major) · 1 / 4");
  assert.match(await text(p, "#tones"), /11 is a half step over 3: pass through/);
  assert.match(await text(p, "#tones"), /■ root ● chord ○ tension × avoid/);
  await tap(p, "#chord");
  assert.equal(await text(p, "#tofind"), "Find by frets");
  assert.equal(await text(p, "#sortH"), "Shape order");
  assert.equal(await text(p, "#sorts"), "Common firstBy fret");
  assert.deepEqual(errors, []);
});

test("chord-book: each sounding string is a button with its note and degree that plays that string alone", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  /* Guitar is the app's own global; record what it is asked to play */
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push({ notes, ring: !!ring }); return play(notes, gap, ring); };
  });
  /* C x32010: the low E is muted, then C3 R, E3 3, G3 5, C4 R, E4 3; tapped one after another they ring together */
  assert.equal(await p.locator("#tones .tone").count(), 6);
  const strings = p.locator("#tones button");
  assert.equal(await strings.count(), 5);
  for (let i = 0; i < 5; i++) await tap(p, strings.nth(i));
  assert.deepEqual(await p.evaluate(() => window.__notes), [48, 52, 55, 60, 64].map((m) => ({ notes: [m], ring: true })));
  /* a slash chord's extra bass is marked as the bass: Am/G 3x2210 is G2 bass, A muted, E3 5, A3 R, C4 b3, E4 5 */
  await tap(p, "#chord");
  await p.locator("#q").fill("Am/G");
  await tap(p, "#qgo");
  assert.match(await text(p, "#line"), /^3x2210 · /);
  assert.equal(await text(p, "#tones"), "G低音xE5ARCb3E5");
  await p.evaluate(() => { window.__notes = []; });
  for (let i = 0; i < 5; i++) await tap(p, p.locator("#tones button").nth(i));
  assert.deepEqual(await p.evaluate(() => window.__notes.map((x) => x.notes[0])), [43, 52, 57, 60, 64]);
  assert.deepEqual(errors, []);
});

test("chord-book: the view button cycles box, neck, degree map and improv; in each a tap plays the note under the finger", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push({ notes, ring: !!ring }); return play(notes, gap, ring); };
  });
  /* a place on the picture, in its buffer pixels */
  const at = async (bx, by) => {
    const b = await p.locator("#pic").boundingBox(), w = await p.locator("#pic").evaluate((c) => [c.width, c.height]);
    await p.touchscreen.tap(b.x + (bx + 0.5) * b.width / w[0], b.y + (by + 0.5) * b.height / w[1]);
    await p.waitForTimeout(80);
  };
  const played = async () => { const n = await p.evaluate(() => window.__notes.map((x) => x.notes[0])); await p.evaluate(() => { window.__notes = []; }); return n; };
  /* the box (104 x 104): the A string at fret 3 (C3) where the voicing plays, the high E at fret 1 (F4) where it does not,
     and the open G above the nut */
  assert.equal(await text(p, "#view"), "框图");
  await at(34, 58); await at(90, 24); await at(62, 6);
  assert.deepEqual(await played(), [48, 65, 55]);
  assert.ok((await p.evaluate(() => window.__notes)).every((x) => x.ring !== false));
  /* the neck (150 x 72, low E at the bottom): the low E string at fret 5 (A2), the high E at fret 12 (E5), the open D */
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "指板");
  await at(12 + 4 * 9 + 4, 56); await at(12 + 11 * 9 + 4, 6); await at(5, 36);
  assert.deepEqual(await played(), [45, 76, 50]);
  /* the degree map: same places as the box */
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "度数");
  await at(34, 58); await at(90, 24);
  assert.deepEqual(await played(), [48, 65]);
  /* a swipe still turns the voicing and keeps the view, which is saved; the button and SELECT go round to the box */
  await p.evaluate(() => window.__press("right"));
  await p.waitForTimeout(400);
  assert.match(await text(p, "#line"), /· 2 \/ /);
  assert.equal(await text(p, "#view"), "度数");
  assert.equal(await p.evaluate(() => window.__saves.set.view), "map");
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  /* the improv view is the neck: same places */
  await at(12 + 4 * 9 + 4, 56); await at(5, 36);
  assert.deepEqual(await played(), [45, 50]);
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "框图");
  await p.evaluate(() => window.__press("select"));
  await p.waitForTimeout(80);
  assert.equal(await text(p, "#view"), "指板");
  assert.deepEqual(errors, []);
});

test("chord-book: a 1.2.0 save with the degree map switched on opens on the degree map", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "neck", map: true, vol: 2, recent: [] } });
  assert.equal(await text(p, "#view"), "度数");
  assert.equal(await p.locator("#pic").evaluate((c) => c.width), 104);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.2: an old save's Ammaj7 reads as Am(maj7) in Recent, and only once", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { saved: { v: 1, cur: { root: 9, q: "mmaj7", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, recent: ["Ammaj7", "Am(maj7)", "C"] } });
  assert.equal(await text(p, "#cname"), "Am(maj7)");
  await tap(p, "#chord");
  assert.equal(await text(p, "#recent"), "Am(maj7)C", "the two spellings of one chord are one chip");
  assert.deepEqual(errors, []);
});

test("chord-book: 进行 lists C's progressions, plays one a chord a second, and a chord in it opens on the main screen", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    assert.ok(await p.locator("#progs").isVisible());
    assert.equal(await text(p, "#gtitle"), "C 的和弦进行");
    await fits(p, "#progs", size, "the progressions");
    const card = p.locator("#glist .card").first();
    assert.equal(await card.locator(".chips").textContent(), "CGAmF");
    assert.equal(await card.locator(".chips .me").textContent(), "C");
    assert.equal(await card.locator(".grole").textContent(), "C 在这里是 I");
    assert.ok((await card.locator(".why").textContent()).length > 20, "the why is there");
    assert.deepEqual(errors, []);
  }

  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes); return play(notes, gap, ring); };
  });
  await tap(p, "#prog");
  const card = () => p.locator("#glist .card").first();
  await tap(p, card().locator(".gplay"));
  assert.equal(await card().locator(".gplay").textContent(), "停");
  assert.equal(await card().locator(".chips .sel").textContent(), "C");
  await p.waitForTimeout(1250);
  assert.equal(await card().locator(".chips .sel").textContent(), "G");
  /* the first chord is the voicing in view, C x32010 */
  assert.deepEqual(await p.evaluate(() => window.__notes[0]), [48, 52, 55, 60, 64]);
  await tap(p, card().locator(".gplay"));
  assert.equal(await card().locator(".gplay").textContent(), "听");
  const n = await p.evaluate(() => window.__notes.length);
  await p.waitForTimeout(1200);
  assert.equal(await p.evaluate(() => window.__notes.length), n, "a second tap stops it");

  /* a chord in it opens on the main screen, on the shape it was played with */
  await tap(p, card().locator(".chips button").nth(2));
  assert.ok(!(await p.locator("#progs").isVisible()));
  assert.equal(await text(p, "#cname"), "Am");

  /* the keys: the first arrow shows which card has the focus, A plays it, B closes */
  await tap(p, "#prog");
  assert.equal(await text(p, "#gtitle"), "Am 的和弦进行");
  await p.evaluate(() => { window.__press("down"); window.__press("a"); });
  await p.waitForTimeout(80);
  assert.equal(await p.locator("#glist .card.focus .gplay").textContent(), "停");
  await p.evaluate(() => window.__press("b"));
  await p.waitForTimeout(80);
  assert.ok(!(await p.locator("#progs").isVisible()));
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.2: the twelve-bar blues holds each chord its bars", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await p.locator("#q").fill("C7");
  await tap(p, "#qgo");
  await tap(p, "#prog");
  const card = p.locator("#glist .card").filter({ hasText: "十二小节布鲁斯" }).first();
  assert.equal(await card.locator(".grn").last().textContent(), "小节：4 2 2 1 1 2");
  await p.evaluate(() => {
    window.__strums = 0;
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__strums++; return play(notes, gap, ring); };
  });
  const gplay = card.locator(".gplay");
  await tap(p, gplay);
  /* four bars of I7, a strum a bar: four by 3.5 s, still on I7 */
  await p.waitForTimeout(3500);
  assert.ok(await p.evaluate(() => window.__strums) >= 4, "four bars of I7, one strum a bar");
  assert.equal(await card.locator(".chips .sel").textContent(), "C7");
  /* the fifth bar starts IV7 */
  await p.waitForTimeout(1100);
  assert.ok(await p.evaluate(() => window.__strums) >= 5, "the fifth bar strums");
  assert.equal(await card.locator(".chips .sel").textContent(), "F7");
  await tap(p, gplay);
  const n = await p.evaluate(() => window.__strums);
  await p.waitForTimeout(1200);
  assert.equal(await p.evaluate(() => window.__strums), n, "Stop stops the bars too");
  assert.deepEqual(errors, []);
});

test("chord-book: the progressions in English, and a slash chord's place in the canon", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { lang: "en" });
  assert.equal(await text(p, "#prog"), "Progs");
  await tap(p, "#prog");
  assert.equal(await text(p, "#gtitle"), "Progressions with C");
  assert.equal(await p.locator("#glist .card .grole").first().textContent(), "C is I here");
  await tap(p, "#gback");
  await tap(p, "#chord");
  await p.locator("#q").fill("C/E");
  await tap(p, "#qgo");
  await tap(p, "#prog");
  const first = p.locator("#glist .card").first();
  assert.equal(await first.locator(".chips").textContent(), "CG/BAmEm/GFC/EFG");
  assert.equal(await first.locator(".grole").textContent(), "C/E is I6 here");
  assert.deepEqual(errors, []);
});

test("chord-book: the improv view shows the chord's scale by kind; left and right change the scale, a new chord goes back to its default", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#view");
    const neck = await p.locator("#pic").evaluate((c) => c.style.width);
    const rows = async () => p.evaluate(() => ["qname", "line", "tones"].map((id) => document.getElementById(id).getBoundingClientRect().height).join(","));
    const before = await rows();
    await tap(p, "#view"); await tap(p, "#view");
    assert.equal(await text(p, "#view"), "即兴");
    assert.equal(await p.locator("#pic").evaluate((c) => c.width), 150);
    assert.equal(await p.locator("#pic").evaluate((c) => c.style.width), neck, "the same size as the neck view");
    assert.equal(await rows(), before, "the rows around the picture keep their heights");
    await fits(p, "body", size, "the improv view");
    assert.equal(await text(p, "#qname"), "C Ionian（大调） · 1 / 4");
    assert.equal(await text(p, "#line"), "R 3 11 5 13 7 9");
    assert.deepEqual(await p.locator("#line b").allTextContents(), ["R", "3", "5"]);
    assert.deepEqual(await p.locator("#line s").allTextContents(), ["11"]);
    assert.equal(await p.locator("#tones .why2 p").first().textContent(), "大调本身，最稳的选择。11 比 3 高半音，经过就好，别停在上面。");
    assert.equal(await p.locator("#tones .legend").textContent(), "■ 根音 ● 和弦音 ○ 延伸音 × 避免音");
    /* right: the next scale, and the picture slides */
    await p.evaluate(() => window.__press("right"));
    assert.equal(await p.locator("#pwrap .ghost").count(), 1, "the old picture slides out");
    await p.waitForTimeout(400);
    assert.equal(await p.locator("#pwrap .ghost").count(), 0);
    assert.equal(await p.locator("#pic").evaluate((c) => c.style.transform), "");
    assert.equal(await text(p, "#qname"), "C Lydian · 2 / 4");
    assert.equal(await text(p, "#line"), "R 3 #11 5 13 7 9");
    assert.equal(await p.locator("#line s").count(), 0);
    assert.equal(await p.evaluate(() => window.__saves.set.cur.i), 0, "the voicing stays");
    /* the next button and a swipe do the same; left wraps */
    await tap(p, "#next");
    assert.match(await text(p, "#qname"), /大调五声 · 3 \/ 4$/);
    await p.evaluate(() => { window.__press("left"); window.__press("left"); window.__press("left"); });
    await p.waitForTimeout(400);
    assert.match(await text(p, "#qname"), /Mixolydian · 4 \/ 4$/);
    /* another chord starts on its own default */
    await p.evaluate(() => window.__press("down"));
    await p.waitForTimeout(80);
    assert.equal(await text(p, "#cname"), "Cm");
    assert.equal(await text(p, "#qname"), "C Aeolian（自然小调） · 1 / 4");
    assert.deepEqual(await p.locator("#line s").allTextContents(), ["b13"]);
    assert.equal(await p.evaluate(() => window.__saves.set.view), "scale");
    assert.deepEqual(errors, []);
  }
});

test("chord-book: a chord opened from a progression takes its mode from the key; the view is kept on a new start", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "scale", vol: 2, recent: [] } });
  assert.equal(await text(p, "#view"), "即兴");
  await tap(p, "#prog");
  /* the pop four in C: C G Am F; F is IV, so Lydian, the second of a major chord's scales */
  await tap(p, p.locator("#glist .card").first().locator(".chips button").nth(3));
  assert.equal(await text(p, "#cname"), "F");
  assert.equal(await text(p, "#qname"), "F Lydian · 2 / 4");
  assert.match(await p.locator("#tones .why2 p").first().textContent(), /^按 C 大调和这个和弦的音选的。/);
  await p.evaluate(() => window.__press("right"));
  assert.doesNotMatch(await p.locator("#tones .why2 p").first().textContent(), /^按/);
  await p.evaluate(() => window.__press("left"));
  assert.match(await p.locator("#tones .why2 p").first().textContent(), /^按 C 大调和这个和弦的音选的。/);
  /* F's own progressions are in F (and keys where F is not the tonic); C is V in F major: Mixolydian, the fourth */
  await tap(p, "#prog");
  const card = p.locator("#glist .card").filter({ hasText: "F 大调" }).filter({ has: p.locator(".chips button", { hasText: /^C$/ }) }).first();
  await tap(p, card.locator(".chips button", { hasText: /^C$/ }).first());
  assert.equal(await text(p, "#cname"), "C");
  assert.match(await text(p, "#qname"), /^C Mixolydian · 4 \/ 4$/);
  assert.match(await p.locator("#tones .why2 p").first().textContent(), /^按 F 大调和这个和弦的音选的。/);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.3: the x above a muted string plays nothing, an o still plays its open note", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes.slice()); return play(notes, gap, ring); };
  });
  const at = async (bx, by) => {
    const b = await p.locator("#pic").boundingBox(), w = await p.locator("#pic").evaluate((c) => [c.width, c.height]);
    await p.touchscreen.tap(b.x + (bx + 0.5) * b.width / w[0], b.y + (by + 0.5) * b.height / w[1]);
    await p.waitForTimeout(80);
  };
  /* C x32010: the x above the muted low E (x 20, y 6), then the open G and high E */
  await at(20, 6);
  assert.deepEqual(await p.evaluate(() => window.__notes), [], "the x is not an open note");
  await at(20 + 3 * 14, 6);
  assert.deepEqual(await p.evaluate(() => window.__notes.map((x) => x[0])), [55], "the open G plays");
  await at(20 + 5 * 14, 6);
  assert.deepEqual(await p.evaluate(() => window.__notes.map((x) => x[0])), [55, 64], "the open high E plays");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.3: the finder starts from the picker's pending chord, and Back goes there again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^C#\/Db$/ }).first());
  await tap(p, p.locator("#quals button", { hasText: "m7b5" }).first());
  assert.equal(await text(p, "#ptitle"), "C#m7b5");
  await tap(p, "#tofind");
  assert.ok(await p.locator("#finder").evaluate((e) => e.classList.contains("open")));
  assert.equal(await text(p, "#fname"), "C#m7b5", "the finder starts from the picked chord, not the old one");
  assert.equal(await text(p, "#xo"), "x····x");
  const held = await p.evaluate(() => {
    const out = {};
    document.querySelectorAll("#frets button").forEach((b, i) => { if (b.classList.contains("sel")) out[i % 6] = b.textContent; });
    return out;
  });
  assert.deepEqual(held, { 1: "4", 2: "5", 3: "4", 4: "5" }, "the grid is the chord's first voicing x4545x");
  /* B goes back to the picker, on the same chord; its own Back then reaches the main screen */
  await p.evaluate(() => window.__press("b"));
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")));
  assert.equal(await text(p, "#ptitle"), "C#m7b5");
  await p.evaluate(() => window.__press("b"));
  assert.ok(!(await p.locator("#picker").evaluate((e) => e.classList.contains("open"))));
  assert.equal(await text(p, "#cname"), "C#m7b5");
  assert.match(await text(p, "#line"), /^x4545x · 1 \//);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.3: one scale leaves the improv view's Prev and Next off, and they come back in the box", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await p.locator("#q").fill("Edim7");
  await tap(p, "#qgo");
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  assert.equal(await text(p, "#prev"), "上一种音阶");
  assert.equal(await text(p, "#next"), "下一种音阶");
  assert.ok(await p.locator("#prev").isDisabled());
  assert.ok(await p.locator("#next").isDisabled());
  await p.evaluate(() => { window.__log = []; });
  await p.evaluate(() => window.__press("right"));
  assert.deepEqual(await p.evaluate(() => window.__log), [], "a single scale is not an error");
  /* the next view is the box: the old labels and both buttons are back */
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "框图");
  assert.equal(await text(p, "#prev"), "上一个");
  assert.equal(await text(p, "#next"), "下一个");
  assert.equal(await p.locator("#prev").isDisabled(), false);
  assert.equal(await p.locator("#next").isDisabled(), false);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.3: the improv view's clipped why line opens in full, and B closes it", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await p.locator("#q").fill("C7");
    await tap(p, "#qgo");
    await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
    assert.equal(await text(p, "#view"), "即兴");
    const full = await p.locator("#tones .why2 p").first().textContent();
    assert.match(full, /别停在上面/, "the sentence the two lines cut");
    assert.equal(await p.locator("#tones .why2").evaluate((e) => e.getBoundingClientRect().height), 44, "a 44 px tap target");
    await tap(p, p.locator("#tones .why2"));
    assert.ok(await p.locator("#whyfull").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#wtext"), full, "the whole sentence");
    assert.equal(await text(p, "#wlegend"), "■ 根音 ● 和弦音 ○ 延伸音 × 避免音");
    await fits(p, "#whyfull", size, "the why screen");
    /* B closes it; a second tap opens it again and the panel's own Back closes that */
    await p.evaluate(() => window.__press("b"));
    await p.waitForTimeout(80);
    assert.ok(!(await p.locator("#whyfull").evaluate((e) => e.classList.contains("open"))));
    await tap(p, p.locator("#tones .why2"));
    assert.ok(await p.locator("#whyfull").evaluate((e) => e.classList.contains("open")));
    await tap(p, "#wback");
    assert.ok(!(await p.locator("#whyfull").evaluate((e) => e.classList.contains("open"))));
    /* the main screen still works after the overlay: the view button turns */
    await tap(p, "#view");
    assert.equal(await text(p, "#view"), "框图");
    assert.match(await text(p, "#line"), /^x32310 · /);
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.7.0: the picker's 声音 row is the one sound switch, and the save keeps the last level", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    assert.equal(await p.locator("#mute").count(), 0, "the footer has no mute button any more");
    assert.equal(await p.evaluate(() => window.Guitar.level()), 2, "a new start is Mid");
    await tap(p, "#chord");
    assert.ok(await p.locator("#vol button").nth(2).evaluate((b) => b.classList.contains("sel")));
    await tap(p, p.locator("#vol button").nth(0));
    assert.equal(await p.evaluate(() => window.Guitar.level()), 0);
    assert.ok(await p.locator("#vol button").nth(0).evaluate((b) => b.classList.contains("sel")), "Off is the switch");
    await tap(p, p.locator("#vol button").nth(1));
    assert.equal(await p.evaluate(() => window.Guitar.level()), 1);
    await p.waitForTimeout(400);
    const on = await p.evaluate(() => window.__saves.set);
    assert.equal(on.vol, 1);
    assert.equal(on.lastVol, 1, "小 is the last level that made a sound");
    /* off with 小 remembered: a reload comes back quiet, and the row still says 关 */
    await tap(p, p.locator("#vol button").nth(0));
    await p.waitForTimeout(400);
    const off = await p.evaluate(() => window.__saves.set);
    assert.equal(off.vol, 0);
    assert.equal(off.lastVol, 1);
    const again = await open(t, { size, saved: off });
    assert.equal(await again.p.evaluate(() => window.Guitar.level()), 0);
    await tap(again.p, "#chord");
    assert.ok(await again.p.locator("#vol button").nth(0).evaluate((b) => b.classList.contains("sel")), "a reload's row reads 关");
    await tap(again.p, again.p.locator("#vol button").nth(1));
    assert.equal(await again.p.evaluate(() => window.Guitar.level()), 1, "and 小 still makes a sound");
    /* p is still off: a strum from the footer is silent, not an error */
    await tap(p, "#pback");
    await p.evaluate(() => { window.__log = []; });
    await tap(p, "#strum");
    assert.deepEqual(await p.evaluate(() => window.__log), [], "with the sound off a strum is silent");
    assert.deepEqual(again.errors, []);
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.6.1: the tone row takes effect at once, is saved, and falls back to Steel for an old or broken save", { skip, timeout: 60000 }, async (t) => {
  const oldSave = { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, recent: [] };
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    const at = (page, i) => page.locator("#tone button").nth(i).evaluate((b) => b.classList.contains("sel"));
    await tap(p, "#chord");
    await p.evaluate(() => {
      window.__plays = [];
      const play = window.Guitar.play;
      window.Guitar.play = function (notes, gap, ring) { window.__plays.push(notes.slice()); return play.call(window.Guitar, notes, gap, ring); };
    });
    assert.equal(await text(p, "#toneH"), "音色");
    const tones = p.locator("#tone button");
    assert.equal(await tones.count(), 3, "three 44 px tones");
    assert.deepEqual(await tones.allTextContents(), ["钢弦", "尼龙", "电 clean"]);
    assert.ok(await at(p, 0), "Steel is the default");
    await fits(p, "#tone", size, "tone row");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll");

    await tap(p, p.locator("#tone button").nth(1));
    assert.equal(await p.evaluate(() => window.Guitar.tone()), 1, "Nylon at once");
    assert.ok(await at(p, 1));
    assert.deepEqual(await p.evaluate(() => window.__plays[window.__plays.length - 1]),
      [40, 47, 52, 56, 59, 64], "the preview is a full E major: E B E G# B E");
    await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => window.__saves.set.tone), 1, "the saved tone");

    await tap(p, p.locator("#tone button").nth(2));
    assert.equal(await p.evaluate(() => window.Guitar.tone()), 2, "Electric clean at once");
    assert.ok(await at(p, 2));
    await tap(p, "#pback");
    await tap(p, "#chord");
    assert.ok(await at(p, 2), "the picker comes back on Electric clean");
    await p.waitForTimeout(400);
    const s = await p.evaluate(() => window.__saves.set);
    assert.equal(s.tone, 2);

    /* a fresh page with that state still opens on Electric clean */
    const again = await open(t, { size, saved: s });
    await tap(again.p, "#chord");
    assert.equal(await again.p.evaluate(() => window.Guitar.tone()), 2);
    assert.ok(await at(again.p, 2), "a reload keeps the tone");

    /* a save from before 1.6.1 has no tone; only 0, 1 and 2 are believed */
    const old = await open(t, { size, saved: oldSave });
    await tap(old.p, "#chord");
    assert.equal(await old.p.evaluate(() => window.Guitar.tone()), 0, "an old save is Steel");
    assert.ok(await at(old.p, 0));
    const bad = await open(t, { size, saved: { ...oldSave, tone: 7 } });
    await tap(bad.p, "#chord");
    assert.equal(await bad.p.evaluate(() => window.Guitar.tone()), 0, "a tone past 2 is Steel");
    assert.ok(await at(bad.p, 0));

    assert.deepEqual(errors, []);
    assert.deepEqual(again.errors, []);
    assert.deepEqual(old.errors, []);
    assert.deepEqual(bad.errors, []);
  }
});

test("chord-book 1.6.1: the tone row in English", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size, lang: "en" });
    await tap(p, "#chord");
    assert.equal(await text(p, "#toneH"), "Tone");
    assert.deepEqual(await p.locator("#tone button").allTextContents(), ["Steel", "Nylon", "Electric"]);
    assert.ok(await p.locator("#tone button").nth(0).evaluate((b) => b.classList.contains("sel")));
    await tap(p, p.locator("#tone button").nth(2));
    assert.equal(await p.evaluate(() => window.Guitar.tone()), 2);
    await fits(p, "#tone", size, "English tone row");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.4: a combination with no voicing is refused, and an old save that held one starts on C", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^Ab\/G#$/ }));
  await tap(p, p.locator("#quals button", { hasText: /^9属九$/ }));
  await tap(p, p.locator("#basses button", { hasText: /^B$/ }));
  assert.equal(await text(p, "#ptitle"), "Ab9/B", "the picker reads the combination");
  await tap(p, "#pok");
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")), "the picker stays open");
  assert.equal(await text(p, "#msg"), "这个和弦没有按法");
  assert.equal(await text(p, "#cname"), "C", "the main screen keeps the chord it had");
  /* the finder is not opened either: the picker is still there, with the same words */
  await tap(p, "#tofind");
  assert.ok(!(await p.locator("#finder").evaluate((e) => e.classList.contains("open"))), "no finder for a chord with no voicing");
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")));
  assert.equal(await text(p, "#msg"), "这个和弦没有按法");
  /* tapping another root clears the sentence and reads the new combination */
  await tap(p, p.locator("#roots button", { hasText: /^C$/ }));
  assert.equal(await text(p, "#msg"), "", "the old refusal does not linger");
  assert.equal(await text(p, "#ptitle"), "C9/B");
  await tap(p, "#pback");
  assert.equal(await text(p, "#cname"), "C");
  /* a typed name takes the same road */
  await tap(p, "#chord");
  await p.locator("#q").fill("Ebm9/G");
  await tap(p, "#qgo");
  assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")));
  assert.equal(await text(p, "#msg"), "这个和弦没有按法");
  assert.equal(await text(p, "#cname"), "C");
  await tap(p, "#pback");

  /* a save from before the guard: Ab9/B was the chord in view; the rest of the save is kept */
  const old = await open(t, { saved: { v: 1, cur: { root: 8, q: "9", bass: 11, i: 0 }, sort: "pos", view: "neck", vol: 1, lastVol: 1, recent: ["Ab9/B", "C"] } });
  assert.equal(await text(old.p, "#cname"), "C", "an old save with no-voicing chord falls back to C");
  assert.match(await text(old.p, "#line"), /^x32010 · /);
  assert.equal(await text(old.p, "#view"), "指板", "the saved view survives");
  assert.equal(await old.p.evaluate(() => window.Guitar.level()), 1, "the saved volume survives");
  await tap(old.p, "#chord");
  assert.ok(await old.p.locator("#sorts button", { hasText: "按把位" }).evaluate((b) => b.classList.contains("sel")), "the saved order survives");
  assert.equal(await text(old.p, "#recent"), "Ab9/BC", "the saved recent chords survive");
  await tap(old.p, "#pback");
  assert.deepEqual(old.errors, []);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.4: a recent chip with no voicing is refused, and ↑ down on the main screen is too", { skip, timeout: 60000 }, async (t) => {
  /* a saved Recent may hold a combination the book cannot voice */
  const rec = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, recent: ["Ab9/B", "C"] } });
  await tap(rec.p, "#chord");
  await tap(rec.p, rec.p.locator("#recent button", { hasText: /^Ab9\/B$/ }));
  assert.ok(await rec.p.locator("#picker").evaluate((e) => e.classList.contains("open")), "the picker stays open");
  assert.equal(await text(rec.p, "#msg"), "这个和弦没有按法");
  assert.equal(await text(rec.p, "#cname"), "C", "the main screen keeps C");
  assert.deepEqual(rec.errors, []);

  /* the main screen's quality step: Eb9/G down is Ebm9/G, which has no voicing; the chord stays, only err sounds */
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^Eb\/D#$/ }));
  await tap(p, p.locator("#quals button", { hasText: /^9属九$/ }));
  await tap(p, p.locator("#basses button", { hasText: /^G$/ }));
  assert.equal(await text(p, "#ptitle"), "Eb9/G");
  await tap(p, "#pok");
  assert.equal(await text(p, "#cname"), "Eb9/G");
  const before = await text(p, "#line");
  await p.evaluate(() => { window.__log = []; window.__press("down"); });
  await p.waitForTimeout(80);
  assert.equal(await text(p, "#cname"), "Eb9/G", "the chord does not change");
  assert.equal(await text(p, "#line"), before, "the voicing line does not change");
  assert.deepEqual(await p.evaluate(() => window.__log), ["err"], "refused with the error sound, no message row on the main screen");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.4: a guessed finder voicing draws no ring-finger barre", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await tap(p, "#tofind");
  /* C x32010 -> x12222: A 1, D 2, G 2, B 2, high E 2 */
  await tap(p, p.locator("#frets button").nth(1));
  await tap(p, p.locator("#frets button").nth(9));
  await tap(p, p.locator("#frets button").nth(10));
  await tap(p, p.locator("#frets button").nth(11));
  assert.equal(await text(p, "#fname"), "F#m7/Bb");
  await tap(p, "#fsee");
  assert.equal(await text(p, "#cname"), "F#m7/Bb");
  /* a temporary shape is fingered by fingerCount: no bar at fret 2 between the B and high E strings */
  const px = await p.locator("#pic").evaluate((c) => Array.from(c.getContext("2d").getImageData(83, 41, 1, 1).data));
  assert.deepEqual(px, [163, 173, 126, 255], "paper, not ink: the guessed shape has no barre");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.5: the picker writes the common enharmonic beside each root and bass; the name stays the book's", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    const roots = ["C", "C#/Db", "D", "Eb/D#", "E", "F", "F#/Gb", "G", "Ab/G#", "A", "Bb/A#", "B"];
    assert.deepEqual(await p.locator("#roots button").allTextContents(), roots, "every root with its common enharmonic");
    await fits(p, "#picker", size, "the picker with enharmonic labels");
    const clipped = await p.evaluate(() => [...document.querySelectorAll("#roots button, #basses button")]
      .filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
    assert.deepEqual(clipped, [], "no label is cut off in its cell");
    /* a tap still selects the pitch class; the title and every name keep the fixed spelling */
    await tap(p, p.locator("#roots button", { hasText: /^C#\/Db$/ }));
    assert.ok(await p.locator("#roots button", { hasText: /^C#\/Db$/ }).evaluate((b) => b.classList.contains("sel")));
    assert.equal(await text(p, "#ptitle"), "C#", "C# major, written the book's way");
    const basses = ["无", "C", "D", "Eb/D#", "E", "F", "F#/Gb", "G", "Ab/G#", "A", "Bb/A#", "B"];
    assert.deepEqual(await p.locator("#basses button").allTextContents(), basses, "the same labels, the root left out");
    await tap(p, p.locator("#basses button", { hasText: /^F#\/Gb$/ }));
    assert.equal(await text(p, "#ptitle"), "C#/F#");
    await tap(p, "#pok");
    assert.equal(await text(p, "#cname"), "C#/F#");
    assert.equal(await text(p, "#qname"), "大三");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.5: 进行 can keep only the cards where the chord is the tonic; the keys walk that list", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    await fits(p, "#progs", size, "the progressions with the filter in the header");
    await fits(p, "#progs header", size, "the progression header");
    const head = await p.evaluate(() => {
      const h = document.querySelector("#progs header");
      return { sw: h.scrollWidth, cw: h.clientWidth, title: document.getElementById("gtitle").getBoundingClientRect().width };
    });
    assert.ok(head.sw <= head.cw + 1, `the header does not scroll sideways at ${size.width}: ${head.sw} / ${head.cw}`);
    assert.ok(head.title > 0, "the title keeps a column of its own");
    assert.equal(await p.locator("#glist .card").count(), 15, "C is in 15 progressions");
    assert.equal(await text(p, "#gfilter"), "主和弦");
    assert.ok(!(await p.locator("#gfilter").evaluate((b) => b.classList.contains("on"))));
    assert.ok(await p.locator("#glist .card", { hasText: "小调终止" }).count() > 0, "the C-as-V card is there");
    /* the list is scrolled, then the filter is turned on: 12 cards, top of the list, the action reads 全部 */
    await p.evaluate(() => { document.getElementById("glist").scrollTop = 400; });
    await tap(p, "#gfilter");
    assert.equal(await p.locator("#glist .card").count(), 12, "12 of them make C the tonic");
    assert.equal(await text(p, "#gfilter"), "全部");
    assert.ok(await p.locator("#gfilter").evaluate((b) => b.classList.contains("on")));
    assert.equal(await p.locator("#glist .card", { hasText: "小调终止" }).count(), 0, "the C-as-V card is gone");
    assert.equal(await p.locator("#glist").evaluate((e) => e.scrollTop), 0, "the filtered list starts at the top");
    await tap(p, "#gfilter");
    assert.equal(await p.locator("#glist .card").count(), 15);
    assert.equal(await text(p, "#gfilter"), "主和弦");
    /* every visit starts with all cards, not the last filter */
    await tap(p, "#gfilter");
    await tap(p, "#gback");
    await tap(p, "#prog");
    assert.equal(await p.locator("#glist .card").count(), 15);
    assert.equal(await text(p, "#gfilter"), "主和弦");
    assert.ok(await p.locator("#gfilter").isVisible(), "the header button is back for a chord with a mix");
    assert.equal(await p.locator("#gfilter").isDisabled(), false);
    await fits(p, "#progs header", size, "the progression header after a filter visit");
    assert.deepEqual(errors, []);
  }

  /* the keyboard focuses and plays the filtered list: up from the first card wraps to the 12th tonic card, not the 15th */
  const { p, errors } = await open(t);
  await tap(p, "#prog");
  await p.evaluate(() => { window.__press("up"); window.__press("up"); });
  await p.waitForTimeout(80);
  assert.equal(await p.locator("#glist .card.focus .ghead b").textContent(), "加了颜色的流行四和弦", "unfiltered, the 15th card has C on V");
  await tap(p, "#gfilter");
  assert.equal(await p.locator("#glist .card.focus").count(), 0, "a toggle clears the focus");
  await p.evaluate(() => { window.__press("up"); window.__press("up"); });
  await p.waitForTimeout(80);
  assert.equal(await p.locator("#glist .card.focus .ghead b").textContent(), "减七经过", "the filtered 12th card, 减七经过");
  await p.evaluate(() => window.__press("a"));
  await p.waitForTimeout(100);
  assert.equal(await p.locator("#glist .card.focus .gplay").textContent(), "停", "A plays the focused card of the filtered list");
  /* a toggle while it plays stops the sequence and clears the focus */
  await tap(p, "#gfilter");
  assert.equal(await p.locator("#glist .gplay", { hasText: /^停$/ }).count(), 0);
  assert.equal(await p.locator("#glist .card.focus").count(), 0);
  assert.deepEqual(errors, []);

  /* English words */
  const en = await open(t, { lang: "en" });
  await tap(en.p, "#prog");
  assert.equal(await text(en.p, "#gfilter"), "Tonic");
  await tap(en.p, "#gfilter");
  assert.equal(await text(en.p, "#gfilter"), "All");
  assert.deepEqual(en.errors, []);

  /* a chord with no tonic card hides the header button, so the filter can never leave an empty screen */
  const b = await open(t);
  await tap(b.p, "#chord");
  await b.p.locator("#q").fill("Bdim");
  await tap(b.p, "#qgo");
  await tap(b.p, "#prog");
  assert.equal(await b.p.locator("#glist .card").count(), 1, "Bdim is vii° of the circle, its one progression");
  assert.ok(!(await b.p.locator("#gfilter").isVisible()), "no filter button in the header");
  assert.ok(await b.p.locator("#gfilter").isDisabled());
  assert.deepEqual(b.errors, []);

  /* every card already tonic (Cmaj7's 2 of 2) is nothing to filter: the button hides, like the zero-tonic case */
  const m = await open(t);
  await tap(m.p, "#chord");
  await m.p.locator("#q").fill("Cmaj7");
  await tap(m.p, "#qgo");
  await tap(m.p, "#prog");
  assert.equal(await m.p.locator("#glist .card").count(), 2, "Cmaj7's two progressions both make it the tonic");
  assert.ok(!(await m.p.locator("#gfilter").isVisible()), "no filter button when every card is tonic");
  assert.ok(await m.p.locator("#gfilter").isDisabled());
  assert.deepEqual(m.errors, []);
});

test("chord-book 1.4.4: a chord opened from a progression keeps the key's spelling, with the book's name beside it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#chord");
  await p.locator("#q").fill("Abdim7");
  await tap(p, "#qgo");
  assert.equal(await text(p, "#cname"), "Abdim7");
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .chips button", { hasText: /^G#dim7$/ }));
  assert.equal(await text(p, "#cname"), "G#dim7", "the key's spelling in the header");
  assert.equal(await text(p, "#qname"), "减七 · Abdim7", "the book's own name in the quality line");
  /* the improv view names the scale's root the key's way too */
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  assert.equal(await text(p, "#cname"), "G#dim7");
  assert.equal(await text(p, "#qname"), "G# 全半减音阶");
  await tap(p, "#view");
  assert.equal(await text(p, "#view"), "框图");
  /* a normal pick clears it */
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^C$/ }));
  await tap(p, p.locator("#quals button", { hasText: "大三" }));
  await tap(p, "#pok");
  assert.equal(await text(p, "#cname"), "C");
  assert.equal(await text(p, "#qname"), "大三", "the alias note is gone");
  assert.deepEqual(errors, []);
});

/* ---------------- the capo (1.4.10, docs/design/chord-book.md 15) ---------------- */

/* pick a capo in the picker, then leave it: the row rebuilds on the way, so each tap finds it afresh */
async function setCapo(p, n) {
  await tap(p, "#chord");
  await tap(p, p.locator("#capo button").nth(n));
  await tap(p, "#pok");
}

test("chord-book 1.4.10: the picker's capo row is 0-12; capo 2 keeps the C shape and sounds D", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await p.evaluate(() => {
      window.__notes = [];
      const play = window.Guitar.play;
      window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes.slice()); return play(notes, gap, ring); };
    });
    await tap(p, "#chord");
    await fits(p, "#picker", size, "the picker with the capo row");
    const cells = p.locator("#capo button");
    assert.equal(await cells.count(), 13, "0 through 12");
    assert.deepEqual(await cells.allTextContents(), Array.from({ length: 13 }, (_, i) => String(i)));
    assert.equal(await text(p, "#capoH"), "变调夹");
    const heights = await p.evaluate(() => [...document.querySelectorAll("#capo button")].map((b) => Math.round(b.getBoundingClientRect().height)));
    assert.ok(heights.every((h) => h >= 44), `every capo cell is 44 px: ${heights}`);
    assert.ok(await cells.first().evaluate((b) => b.classList.contains("sel")), "0 is the capo at first");
    /* a tap takes effect at once: the rows behind the picker already show it */
    await tap(p, cells.nth(2));
    assert.ok(await p.locator("#capo button").nth(2).evaluate((b) => b.classList.contains("sel")));
    assert.equal(await text(p, "#cname"), "C", "the header keeps the shape's name");
    assert.equal(await text(p, "#qname"), "大三", "and the shape's quality");
    const line = await text(p, "#line");
    assert.ok(line.startsWith("x32010 · 变调夹 2 · 实际 D · 1 / "), line);
    assert.ok(await p.locator("#line").evaluate((e) => e.scrollWidth <= e.clientWidth + 1), "the line is not clipped");
    await tap(p, "#pok");
    assert.equal(await text(p, "#tones"), "xDRF#3A5DRF#3", "the real notes, the shape's degrees");
    await p.evaluate(() => { window.__notes = []; });
    for (let i = 0; i < 5; i++) await tap(p, p.locator("#tones button").nth(i));
    assert.deepEqual(await p.evaluate(() => window.__notes.map((n) => n[0])), [50, 54, 57, 62, 66], "each string played at the real pitch");
    /* capo 12 is an octave: the same notes, every pitch twelve higher */
    await setCapo(p, 12);
    assert.equal(await text(p, "#cname"), "C");
    const twelve = await text(p, "#line");
    assert.ok(twelve.startsWith("x32010 · 变调夹 12 · 实际 C · 1 / "), twelve);
    assert.equal(await text(p, "#tones"), "xCRE3G5CRE3", "an octave is the same notes");
    await p.evaluate(() => { window.__notes = []; });
    for (let i = 0; i < 5; i++) await tap(p, p.locator("#tones button").nth(i));
    assert.deepEqual(await p.evaluate(() => window.__notes.map((n) => n[0])), [60, 64, 67, 72, 76], "an octave up");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.4.10: the finder names the sounding chord, and 看这个和弦 comes back under the capo", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await setCapo(p, 2);
  await tap(p, "#chord");
  await tap(p, "#tofind");
  assert.ok(await p.locator("#finder").evaluate((e) => e.classList.contains("open")));
  assert.equal(await text(p, "#fname"), "D", "x32010 under capo 2 sounds D");
  assert.equal(await text(p, "#fpos"), "1 品起 · 变调夹 2");
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes.slice()); return play(notes, gap, ring); };
  });
  await tap(p, "#fplay");
  assert.deepEqual(await p.evaluate(() => window.__notes[0]), [50, 54, 57, 62, 66], "Listen is at the real pitch");
  await tap(p, "#fsee");
  assert.equal(await text(p, "#cname"), "C", "the main screen holds the shape");
  const line = await text(p, "#line");
  assert.ok(line.startsWith("x32010 · 变调夹 2 · 实际 D · 1 / "), line);
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__saves.set.capo), 2, "the capo stays");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.10: 进行 at capo 2 shows D's progressions and plays them a tone up", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await setCapo(p, 2);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = (notes, gap, ring) => { window.__notes.push(notes.slice()); return play(notes, gap, ring); };
  });
  await tap(p, "#prog");
  assert.equal(await text(p, "#gtitle"), "D 的和弦进行 · 变调夹 2");
  assert.deepEqual(await p.evaluate(() => {
    const h = document.querySelector("#progs header");
    return { sw: h.scrollWidth, cw: h.clientWidth, doc: document.documentElement.scrollWidth > innerWidth };
  }).then((r) => [r.sw <= r.cw + 1, r.doc]), [true, false], "the longer capo title wraps instead of pushing the header sideways");
  const card = p.locator("#glist .card").first();
  assert.equal(await card.locator(".chips").textContent(), "DABmG", "the pop four in the real key");
  assert.equal(await card.locator(".grole").textContent(), "D 在这里是 I");
  await tap(p, card.locator(".gplay"));
  assert.deepEqual(await p.evaluate(() => window.__notes[0]), [50, 54, 57, 62, 66], "the shape C at capo 2");
  await tap(p, card.locator(".gplay"));
  /* a chip opens the shape under the capo, its real name in the info line */
  await tap(p, card.locator(".chips button").nth(2));
  assert.ok(!(await p.locator("#progs").isVisible()));
  assert.equal(await text(p, "#cname"), "Am", "Bm is the shape Am under the capo");
  const line = await text(p, "#line");
  assert.ok(line.startsWith("x02210 · 变调夹 2 · 实际 Bm · "), line);
  /* a chord the key writes differently: D major's #I°7 is D#dim7, whose shape is C#dim7; the key's spelling goes in the
     info line's real name, the header and the quality line stay the shape's (15.2) */
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^C$/ }));
  await tap(p, p.locator("#quals button", { hasText: "大三" }).first());
  await tap(p, "#pok");
  await tap(p, "#prog");
  const passing = p.locator("#glist .card").filter({ hasText: "减七经过" }).first();
  await tap(p, passing.locator(".chips button", { hasText: /^D#dim7$/ }));
  assert.equal(await text(p, "#cname"), "C#dim7", "the shape under the capo");
  assert.equal(await text(p, "#qname"), "减七", "the shape's quality, with no book-name suffix");
  assert.match(await text(p, "#line"), /^x4[0-9x]* · 变调夹 2 · 实际 D#dim7 · /);
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.10: the improv view names the real root and marks the capo", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await setCapo(p, 2);
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  assert.equal(await text(p, "#qname"), "D Ionian（大调） · 变调夹 2 · 1 / 4");
  assert.equal(await text(p, "#line"), "R 3 11 5 13 7 9", "the degrees are the shape's, unchanged");
  assert.equal(await p.locator("#tones .legend").textContent(), "■ 根音 ● 和弦音 ○ 延伸音 × 避免音");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.10: the picture is the shape's, pixel for pixel, at capo 0, 2 and 12", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await open(t);
  const pixels = () => p.locator("#pic").evaluate((c) => Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data).join(","));
  const shots = {};
  for (const capo of [0, 2, 12]) {
    if (capo) await setCapo(p, capo);
    /* four taps go round the views and back to the box */
    for (let i = 0; i < 4; i++) {
      const view = await text(p, "#view");
      (shots[view] = shots[view] || {})[capo] = await pixels();
      await tap(p, "#view");
    }
  }
  assert.deepEqual(Object.keys(shots).sort(), ["即兴", "度数", "框图", "指板"].sort());
  for (const view of Object.keys(shots)) {
    assert.equal(shots[view][2], shots[view][0], `${view} at capo 2 looks the same`);
    assert.equal(shots[view][12], shots[view][0], `${view} at capo 12 looks the same`);
  }
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.10: the capo is saved; an old save opens at 0 and a broken one is dropped", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  assert.match(await text(p, "#line"), /^x32010 · 1 \//, "a new save starts at capo 0");
  await setCapo(p, 5);
  assert.ok((await text(p, "#line")).startsWith("x32010 · 变调夹 5 · 实际 F · "));
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__saves.set.capo), 5);
  const s = await p.evaluate(() => window.__saves.set);
  const again = await open(t, { saved: s });
  assert.ok((await text(again.p, "#line")).startsWith("x32010 · 变调夹 5 · 实际 F · "), "the capo comes back");
  await tap(again.p, "#chord");
  assert.ok(await again.p.locator("#capo button").nth(5).evaluate((b) => b.classList.contains("sel")));
  /* an old save has no capo key; a save with one outside 0-12 is not believed */
  const old = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, recent: [] } });
  assert.match(await text(old.p, "#line"), /^x32010 · 1 \//);
  const bad = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, capo: 13, recent: [] } });
  assert.match(await text(bad.p, "#line"), /^x32010 · 1 \//, "a capo past 12 is no capo");
  assert.deepEqual(errors, []);
  assert.deepEqual(old.errors, []);
  assert.deepEqual(bad.errors, []);
  assert.deepEqual(again.errors, []);
});

test("chord-book 1.4.10: the capo's words in English", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { lang: "en" });
  await tap(p, "#chord");
  assert.equal(await text(p, "#capoH"), "Capo");
  await tap(p, p.locator("#capo button").nth(2));
  await tap(p, "#pok");
  assert.match(await text(p, "#line"), /^x32010 · Capo 2 · sounds D · /);
  await tap(p, "#prog");
  assert.equal(await text(p, "#gtitle"), "Progressions with D · Capo 2");
  assert.deepEqual(await p.evaluate(() => {
    const h = document.querySelector("#progs header");
    return { sw: h.scrollWidth, cw: h.clientWidth, doc: document.documentElement.scrollWidth > innerWidth };
  }).then((r) => [r.sw <= r.cw + 1, r.doc]), [true, false], "the English capo title wraps inside the header");
  await tap(p, "#gback");
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#qname"), "D Ionian (major) · Capo 2 · 1 / 4");
  assert.deepEqual(errors, []);
});

test("chord-book 1.4.10: a temporary finder voicing stays when the capo changes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  /* start the finder on C x32010 (base 1), then move the low E to fret 5: 532010, a shape not in Am7's list */
  await tap(p, "#chord");
  await tap(p, "#tofind");
  await tap(p, p.locator("#frets button").nth(4 * 6 + 0));
  await tap(p, "#fsee");
  assert.match(await text(p, "#line"), /^532010 · 1 \//, "the finder's guessed shape is shown as a temporary first voicing");
  /* changing the capo moves the pitch and the real name, not the hand: the same 532010 stays */
  await setCapo(p, 2);
  assert.match(await text(p, "#line"), /^532010 · 变调夹 2 · 实际 /, "the temporary voicing is still the hand's shape");
  assert.deepEqual(errors, []);
});

/* ---------------- the jazz layer (1.5.0, docs/design/chord-book.md 16) ---------------- */

async function searchChord(p, name) {
  await tap(p, "#chord");
  await p.locator("#q").fill(name);
  await tap(p, "#qgo");
}
async function pickJazz(p) {
  await tap(p, "#chord");
  await tap(p, p.locator("#jbarCells button", { hasText: "爵士" }));
  await tap(p, "#pok");
}
async function pickAll(p) {
  await tap(p, "#chord");
  await tap(p, p.locator("#jbarCells button", { hasText: "全部" }));
  await tap(p, "#pok");
}
const FAM = / · (Shell|Drop 2|Rootless|Drop 3|Triad)$/;

test("chord-book 1.5.0: All is exactly 1.4.10; the 指型 row adds Jazz and the family ends the line", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  assert.match(await text(p, "#line"), /^x32010 · 1 \/ \d+ · 开放$/);
  await searchChord(p, "C7");
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__saves.set.filter), "all", "a new save is all");
  assert.match(await text(p, "#line"), /^x32310 · 1 \/ \d+ · /, "the all list still opens C7 on its open shape");
  const before = await p.evaluate(() => ({
    line: document.getElementById("line").textContent,
    tones: document.getElementById("tones").textContent,
    pic: Array.from(document.getElementById("pic").getContext("2d").getImageData(0, 0, 104, 104).data).join(",")
  }));
  await tap(p, "#chord");
  assert.ok(await p.locator("#jbar").isVisible(), "C7 has jazz shapes: the row shows");
  assert.equal(await text(p, "#jbarH"), "指型");
  assert.deepEqual(await p.locator("#jbarCells button").allTextContents(), ["全部", "爵士"]);
  assert.ok(await p.locator("#jbarCells button", { hasText: "全部" }).evaluate((b) => b.classList.contains("sel")), "All is selected first");
  await fits(p, "#picker", SMALL, "the picker with the 指型 row");
  await tap(p, p.locator("#jbarCells button", { hasText: "爵士" }));
  assert.match(await text(p, "#line"), /^x323xx · 1 \/ 24 · 第 2 把位 · Shell$/, "the main screen behind the picker is already jazz");
  assert.ok(await p.locator("#jbarCells button", { hasText: "爵士" }).evaluate((b) => b.classList.contains("sel")));
  await tap(p, "#pok");
  assert.equal(await text(p, "#line"), "x323xx · 1 / 24 · 第 2 把位 · Shell", "the fifth-string shell comes first");
  await tap(p, "#next");
  await tap(p, "#next");
  await tap(p, "#next");
  assert.equal(await text(p, "#line"), "3323xx · 4 / 24 · 第 2 把位 · Drop 2", "stepping right reaches Drop 2");
  await pickAll(p);
  assert.match(await text(p, "#line"), /^x32310 · 1 \/ \d+ · /, "All opens the default list again");
  assert.ok(!FAM.test(await text(p, "#line")), "no family name in All");
  const after = await p.evaluate(() => ({
    line: document.getElementById("line").textContent,
    tones: document.getElementById("tones").textContent,
    pic: Array.from(document.getElementById("pic").getContext("2d").getImageData(0, 0, 104, 104).data).join(",")
  }));
  assert.deepEqual(after, before, "All looks exactly as it did before the jazz visit");
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__saves.set.filter), "all");
  assert.deepEqual(errors, []);
});

test("chord-book 1.5.0: a chord without jazz shapes hides the row and falls back to All; a saved jazz filter returns with C7", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await searchChord(p, "C5");
  assert.ok(!FAM.test(await text(p, "#line")), "C5 shows its all list, with no family");
  await tap(p, "#chord");
  assert.ok(!(await p.locator("#jbar").isVisible()), "a power chord has no 指型 row");
  await tap(p, "#pback");
  await searchChord(p, "Am/G");
  await tap(p, "#chord");
  assert.ok(!(await p.locator("#jbar").isVisible()), "Am/G has no jazz shape (G is not in Am)");
  await tap(p, "#pback");
  /* turn jazz on C7, then walk to a chord without it: the saved value stays jazz, but the screen uses All */
  await searchChord(p, "C7");
  await pickJazz(p);
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__saves.set.filter), "jazz");
  await searchChord(p, "C5");
  assert.ok(!FAM.test(await text(p, "#line")));
  await tap(p, "#chord");
  assert.ok(!(await p.locator("#jbar").isVisible()));
  await tap(p, "#pback");
  await searchChord(p, "C7");
  await tap(p, "#chord");
  assert.ok(await p.locator("#jbar").isVisible(), "the row comes back with a chord that has jazz shapes");
  assert.ok(await p.locator("#jbarCells button", { hasText: "爵士" }).evaluate((b) => b.classList.contains("sel")), "and still has Jazz selected");
  await tap(p, "#pback");
  assert.match(await text(p, "#line"), /^x323xx · .* · Shell$/, "the screen is jazz again");
  /* a new start on a C5 save whose filter is jazz: All, no row; C7 brings the row and the saved Jazz back */
  const saved = await p.evaluate(() => window.__saves.set);
  saved.cur = { root: 0, q: "5", bass: null, i: 0 };
  const again = await open(t, { saved });
  assert.ok(!FAM.test(await text(again.p, "#line")));
  await tap(again.p, "#chord");
  assert.ok(!(await again.p.locator("#jbar").isVisible()));
  await tap(again.p, "#pback");
  await searchChord(again.p, "C7");
  await tap(again.p, "#chord");
  assert.ok(await again.p.locator("#jbar").isVisible());
  assert.ok(await again.p.locator("#jbarCells button", { hasText: "爵士" }).evaluate((b) => b.classList.contains("sel")));
  assert.deepEqual(errors, []);
  assert.deepEqual(again.errors, []);
});

test("chord-book 1.5.0: a long jazz line gives up the family, then the position, never the frets or capo", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await searchChord(p, "C7");
  await pickJazz(p);
  await tap(p, "#next");
  await tap(p, "#next");
  assert.equal(await text(p, "#line"), "xx(10)9(11)x · 3 / 24 · 第 9 把位 · Shell", "the long line is still one line, in the smaller font");
  assert.ok(await p.locator("#line").evaluate((e) => e.classList.contains("tight")));
  await tap(p, "#next");
  await tap(p, "#next");
  await tap(p, "#next");
  assert.equal(await text(p, "#line"), "x(15)(14)(15)xx · 6 / 24 · 第 14 把位", "the family goes first, the position stays");
  assert.ok(await p.locator("#line").evaluate((e) => e.classList.contains("tight")));
  await setCapo(p, 2);
  const line = await text(p, "#line");
  assert.ok(line.startsWith("x323xx · 变调夹 2 · 实际 D7 · 1 / 24"), line);
  assert.ok(!FAM.test(line), "at 331 the family has already gone");
  assert.ok(!/把位/.test(line), "then the position goes too");
  assert.deepEqual(errors, []);
  /* the same fallback at 386: the family goes, the position still fits; a shorter real name keeps the family */
  const wide = await open(t, { size: LARGE });
  await searchChord(wide.p, "C7");
  await pickJazz(wide.p);
  await setCapo(wide.p, 2);
  const wideLine = await text(wide.p, "#line");
  assert.equal(wideLine, "x323xx · 变调夹 2 · 实际 D7 · 1 / 24 · 第 2 把位");
  await searchChord(wide.p, "C");
  await pickJazz(wide.p);
  await setCapo(wide.p, 2);
  assert.equal(await text(wide.p, "#line"), "xxx010 · 变调夹 2 · 实际 D · 1 / 24 · 开放 · Triad", "a shorter line keeps the family at 386");
  assert.deepEqual(wide.errors, []);
});

test("chord-book 1.5.0: within Jazz, Position order climbs the neck; the picture keeps one size through every shape", { skip, timeout: 120000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await searchChord(p, "C7");
    await pickJazz(p);
    await tap(p, "#chord");
    await tap(p, p.locator("#sorts button", { hasText: "按把位" }));
    await tap(p, "#pback");
    /* the order keeps the shape it was on: walk forward to the first of the sorted list before reading it */
    for (let k = 0; k < 24; k++) {
      if ((await text(p, "#line")).match(/ (\d+) \/ (\d+) /)[1] === "1") break;
      await p.evaluate(() => window.__press("right"));
    }
    const n = Number((await text(p, "#line")).match(/ \/ (\d+) /)[1]);
    const seen = new Set(), pos = [];
    for (let i = 0; i < n; i++) {
      const r = await p.evaluate(() => ({
        token: document.getElementById("line").textContent.split(" · ")[0],
        pic: document.getElementById("pic").style.width,
        line: Math.round(document.getElementById("line").getBoundingClientRect().height),
        tones: Math.round(document.getElementById("tones").getBoundingClientRect().height)
      }));
      pos.push(await p.evaluate((token) => window.Chords.position(window.Chords.fr(token)), r.token));
      seen.add(`${r.pic} ${r.line} ${r.tones}`);
      await p.evaluate(() => window.__press("right"));
    }
    assert.deepEqual(pos, pos.slice().sort((a, b) => a - b), `${size.width}: Position order is not monotonic: ${pos}`);
    assert.equal(seen.size, 1, `${size.width}: one picture size and row heights: ${[...seen]}`);
    await tap(p, "#chord");
    await tap(p, p.locator("#sorts button", { hasText: "常用在前" }));
    await tap(p, "#pback");
    for (let k = 0; k < n; k++) {
      if ((await text(p, "#line")).match(/ (\d+) \/ (\d+) /)[1] === "1") break;
      await p.evaluate(() => window.__press("right"));
    }
    assert.match(await text(p, "#line"), /^x323xx · .* · Shell$/, "Common opens on the hand-written shell again");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.5.0: capo 2 keeps the jazz shape and its picture, and names the real D7", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { size: LARGE });
  await searchChord(p, "C7");
  await pickJazz(p);
  const pixels = () => p.locator("#pic").evaluate((c) => Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data).join(","));
  const before = await pixels();
  await setCapo(p, 2);
  const line = await text(p, "#line");
  assert.ok(line.startsWith("x323xx · 变调夹 2 · 实际 D7 · 1 / 24"), line);
  assert.equal(await pixels(), before, "the picture is the hand's shape, exactly as at capo 0");
  assert.equal(await text(p, "#cname"), "C7", "the header still holds the shape");
  assert.deepEqual(errors, []);
});

test("chord-book 1.5.2: a progression chord can go back to the same list; a real chord change clears it", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#next");
    await tap(p, "#next");
    const origLine = await text(p, "#line");
    await tap(p, "#prog");
    assert.equal(await text(p, "#gtitle"), "C 的和弦进行");
    await tap(p, "#gfilter");
    const filteredText = await text(p, "#gfilter");
    const before = await p.locator("#glist .card").count();
    const scroll = await p.evaluate(() => { var e = document.getElementById("glist"); e.scrollTop = 120; return e.scrollTop; });
    /* a DOM click does not let the test runner scroll the card into view, so the stored scroll is the 120 */
    await p.evaluate(() => document.querySelectorAll("#glist .card")[0].querySelectorAll(".chips button")[1].click());
    assert.equal(await text(p, "#cname"), "G", "the chip opens its chord");
    assert.ok(await p.locator("#back").isVisible(), "a separate way back appears");
    assert.equal(await text(p, "#back"), "返回");
    assert.equal(await text(p, "#prog"), "进行", "and 进行 still opens the new chord's own list");
    assert.ok(await p.locator("#back").evaluate((b) => b.scrollWidth <= b.clientWidth + 1), "the label fits");
    await tap(p, "#back");
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#gtitle"), "C 的和弦进行", "back to C's list, not G's");
    assert.equal(await p.locator("#glist .card").count(), before, "the tonic filter is kept");
    assert.equal(await text(p, "#gfilter"), filteredText);
    assert.equal(await p.evaluate(() => document.getElementById("glist").scrollTop), scroll, "the scroll is kept");
    await tap(p, "#gback");
    assert.equal(await text(p, "#cname"), "C", "closing the list returns to the chord it came from");
    assert.equal(await text(p, "#line"), origLine, "and to the same voicing");
    assert.ok(!(await p.locator("#back").isVisible()), "the way back is gone after it is used");
    /* B is the same back action */
    await tap(p, "#prog");
    await tap(p, p.locator("#glist .card").first().locator(".chips button").nth(1));
    await p.evaluate(() => window.__press("b"));
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#gtitle"), "C 的和弦进行");
    await tap(p, "#gback");
    /* a real chord change drops the back state */
    await tap(p, "#prog");
    await tap(p, p.locator("#glist .card").first().locator(".chips button").nth(1));
    await tap(p, "#chord");
    await p.locator("#q").fill("D");
    await tap(p, "#qgo");
    assert.equal(await text(p, "#cname"), "D");
    assert.ok(!(await p.locator("#back").isVisible()), "a new chord has no old list to return to");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.5.0: All keeps a finder temp when a progression chip opens the same chord", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  /* Em7 at xx2433: mute the A string, set D2 G4 B3 E3 in the finder, then 看这个和弦 */
  await tap(p, "#chord");
  await tap(p, "#tofind");
  await tap(p, p.locator("#xo button").nth(1));
  for (const [s, f] of [[3, 4], [4, 3], [5, 3]]) await tap(p, p.locator("#frets button").nth((f - 1) * 6 + s));
  assert.match(await text(p, "#fname"), /^Em7/);
  await tap(p, "#fsee");
  assert.match(await text(p, "#line"), /^xx2433 · 1 \//, "the finder's temporary shape is first");
  /* the progression's Em7 chip opens the same chord; All must keep the temporary hand, as 1.4.10 did */
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .card").first().locator(".chips button.me"));
  assert.match(await text(p, "#line"), /^xx2433 · 1 \//, "the temporary shape survives the progression jump");
  assert.deepEqual(errors, []);
});

test("chord-book 1.5.0: a rootless finder shape reads Em7, but 看这个和弦 keeps the Cmaj9 it came from", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { size: LARGE });
  await searchChord(p, "Cmaj9");
  await pickJazz(p);
  await tap(p, "#chord");
  await tap(p, "#tofind");
  /* mute every string, go to base 1, then tap xx2433: Cmaj9's rootless shape, whose notes spell Em7 */
  const xo = p.locator("#xo button");
  for (let s = 0; s < 6; s++) for (let k = 0; k < 3; k++) { if ((await xo.nth(s).textContent()) === "x") break; await tap(p, xo.nth(s)); }
  while (!/^1 /.test(await text(p, "#fpos"))) await tap(p, "#fdown");
  for (const [s, f] of [[2, 2], [3, 4], [4, 3], [5, 3]]) await tap(p, p.locator("#frets button").nth((f - 1) * 6 + s));
  assert.equal(await text(p, "#fname"), "Em7", "the same notes name Em7");
  await tap(p, "#fsee");
  assert.equal(await text(p, "#cname"), "Cmaj9", "the chord the finder was opened from keeps its intent");
  assert.match(await text(p, "#line"), /^xx2433 · \d+ \/ 24 · .* · Rootless$/);
  assert.deepEqual(errors, []);
});

test("chord-book 1.5.0: a progression chip under Jazz shows the shape it played, as a temporary first voicing", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { size: LARGE });
  await searchChord(p, "C7");
  await pickJazz(p);
  const held = (await text(p, "#line")).split(" · ")[0];
  await tap(p, "#prog");
  const card = p.locator("#glist .card").first();
  const want = await p.evaluate((held) => {
    /* the card's shapes are chosen together (1.9.1), around the jazz shape in view for C7 */
    const C = window.Chords, r = window.Progs.forChord(C.parse("C7"))[0];
    const lists = r.chords.map((c) => C.voicings(c));
    const anchor = C.jazzVoicings(r.chords[r.at]).find((v) => C.fretText(v.frets) === held);
    const v = window.Progs.pickVoicings(r.chords, lists, r.at, anchor)[1];
    return { name: r.names[1], frets: C.fretText(v.frets) };
  }, held);
  await tap(p, card.locator(".chips button").nth(1));
  assert.equal(await text(p, "#cname"), want.name);
  assert.ok((await text(p, "#line")).startsWith(want.frets + " · 1 / "), `the played shape is first: ${await text(p, "#line")}`);
  assert.ok(!FAM.test(await text(p, "#line")), "a temporary shape has no family name");
  /* switching back to All must not duplicate the temp or change the 24: it is already a normal All shape */
  const tempToken = (await text(p, "#line")).split(" · ")[0];
  await tap(p, "#chord");
  await tap(p, p.locator("#jbarCells button", { hasText: "全部" }));
  await tap(p, "#pok");
  const allLine = await text(p, "#line");
  assert.equal(allLine.match(/ \/ (\d+) /)[1], "24", "All still has 24 distinct shapes");
  await tap(p, "#next");
  const nextToken = (await text(p, "#line")).split(" · ")[0];
  assert.notEqual(nextToken, tempToken, "the temp is not listed twice");
  assert.deepEqual(errors, []);
});

/* ---------------- the shapes overview (1.6.0, #527 part A, docs/design/chord-book.md 18) ---------------- */

test("chord-book 1.6.0: a four-chord card's 指法 shows four boxes; a cell opens its chord and 返回 restores the card", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    const card = p.locator("#glist .card").first();
    assert.equal(await card.locator(".chips").textContent(), "CGAmF", "the pop four");
    assert.equal(await card.locator(".gshapes").textContent(), "练习");
    const rows = await p.evaluate(() => [...document.querySelectorAll("#glist .grow")].map((r) => r.scrollWidth <= r.clientWidth + 1));
    assert.ok(rows.every(Boolean), `the role text and both buttons fit their row at ${size.width}x${size.height}`);
    const count = await p.locator("#glist .card").count();
    await tap(p, card.locator(".gshapes"));
    assert.ok(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#stitle"), "练习");
    assert.equal(await p.locator("#sbody .scell").count(), 4);
    assert.equal(await p.locator("#sbody .scell canvas").count(), 4, "one box per chord");
    assert.equal(await p.locator("#sbody .scell .sname").first().textContent(), "C");
    assert.equal(await p.locator("#sbody .scell .srn").first().textContent(), "I");
    assert.equal(await p.locator("#sbody .scell .sfret").first().textContent(), "x32010");
    await fits(p, "#progshapes", size, "the shapes overview");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll");
    const body = await p.evaluate(() => { const b = document.getElementById("sbody"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
    assert.ok(body.sh <= body.ch + 1, `four cells fit at ${size.width}x${size.height}: ${body.sh} / ${body.ch}`);
    /* move the card list under the overview so the restored scroll is a real one, not 0 */
    const scroll = await p.evaluate(() => { const g = document.getElementById("glist"); g.scrollTop = 120; return g.scrollTop; });
    assert.ok(scroll > 0, "the card list has somewhere to scroll");
    await tap(p, p.locator("#sbody .scell").first());
    assert.ok(!(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open"))));
    assert.equal(await text(p, "#cname"), "C");
    assert.ok((await text(p, "#line")).startsWith("x32010 ·"), await text(p, "#line"));
    assert.ok(await p.locator("#back").isVisible(), "the way back to the card list appears");
    await tap(p, "#back");
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")));
    assert.equal(await p.locator("#glist .card").count(), count, "the same cards");
    assert.equal(await p.evaluate(() => document.getElementById("glist").scrollTop), scroll, "the same scroll");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.6.0: the overview's box is the voicing 听 plays", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#prog");
  await p.evaluate(() => {
    window.__plays = [];
    const play = window.Guitar.play;
    window.Guitar.play = function (notes, gap, ring) { window.__plays.push(notes.slice()); return play.call(window.Guitar, notes, gap, ring); };
  });
  const card = () => p.locator("#glist .card").first();
  await tap(p, card().locator(".gplay"));
  await p.waitForTimeout(80);
  const first = await p.evaluate(() => window.__plays[0]);
  assert.ok(Array.isArray(first) && first.length, "Play strums the card's first chord");
  await tap(p, card().locator(".gplay"));
  await tap(p, card().locator(".gshapes"));
  await tap(p, p.locator("#sbody .scell").first());
  await p.evaluate(() => { window.__plays = []; });
  await tap(p, "#strum");
  await p.waitForTimeout(120);
  assert.deepEqual(await p.evaluate(() => window.__plays[window.__plays.length - 1]), first, "the same voicingFor, note for note");
  assert.deepEqual(errors, []);
});

test("chord-book 1.6.0: the eight-chord 卡农 card scrolls; 返回 closes the overview", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#prog");
  const canon = p.locator("#glist .card").filter({ hasText: "卡农进行" }).first();
  await tap(p, canon.locator(".gshapes"));
  assert.ok(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open")));
  assert.equal(await p.locator("#sbody .scell").count(), 8);
  const box = await p.evaluate(() => { const b = document.getElementById("sbody"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
  assert.ok(box.sh > box.ch, `the eight-chord card scrolls: ${box.sh} / ${box.ch}`);
  await p.evaluate(() => { const b = document.getElementById("sbody"); b.scrollTop = b.scrollHeight; });
  await p.waitForTimeout(80);
  const last = await p.evaluate(() => {
    const b = document.getElementById("sbody").getBoundingClientRect();
    const cells = document.querySelectorAll("#sbody .scell");
    const r = cells[cells.length - 1].getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, btop: b.top, bbottom: b.bottom };
  });
  assert.ok(last.top >= last.btop - 0.5 && last.bottom <= last.bbottom + 0.5, "the last cell is fully inside the body");
  await tap(p, "#sback");
  assert.ok(!(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open"))));
  assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")), "the progressions are still behind it");
  assert.deepEqual(errors, []);
});

test("chord-book 1.6.0: B closes the overview first, then the progressions", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
  await p.evaluate(() => window.__press("b"));
  assert.ok(!(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open"))), "the overview closes");
  assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")), "the card list stays");
  await p.evaluate(() => window.__press("b"));
  assert.ok(!(await p.locator("#progs").evaluate((e) => e.classList.contains("open"))), "a second B closes the card list");
  assert.deepEqual(errors, []);
});

test("chord-book 1.6.0: capo 2 shows the same x32010 shape in the overview and opens it as the real D", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await setCapo(p, 2);
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
  assert.ok((await text(p, "#sbody .ssub")).includes("变调夹 2"), await text(p, "#sbody .ssub"));
  assert.equal(await text(p, "#sbody .scell.me .sfret"), "x32010", "the hand below the capo, not the sounding D");
  await tap(p, p.locator("#sbody .scell.me"));
  const line = await text(p, "#line");
  assert.ok(line.startsWith("x32010 ·"), line);
  assert.ok(line.includes("变调夹 2 · 实际 D"), line);
  assert.deepEqual(errors, []);
});

test("chord-book 1.6.0: under Jazz the overview's cell is the shape the card plays", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await searchChord(p, "C7");
  await pickJazz(p);
  const token = (await text(p, "#line")).split(" · ")[0];
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
  assert.equal(await text(p, "#sbody .scell.me .sfret"), token, "the jazz/temporary shape the card's Play uses");
  assert.deepEqual(errors, []);
});

test("chord-book 1.6.0: the shapes overview in English", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { lang: "en" });
  await tap(p, "#prog");
  const card = p.locator("#glist .card").first();
  assert.equal(await card.locator(".gshapes").textContent(), "Practice");
  await tap(p, card.locator(".gshapes"));
  assert.equal(await text(p, "#stitle"), "Practice");
  assert.ok((await text(p, "#sbody .ssub")).includes("C major"), await text(p, "#sbody .ssub"));
  assert.deepEqual(errors, []);
});

/* ---------------- the real-world notes (1.6.2, #529, docs/design/chord-book.md 20) ---------------- */

test("chord-book 1.6.2: a card's 现实用法 opens 场景 / 感觉 / 怎么弹, and B or 返回 goes back to the same cards", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    const card = p.locator("#glist .card").first();
    const why = await card.locator(".why").textContent();
    const chips = await card.locator(".chips").textContent();
    const play = await card.locator(".gplay").textContent();
    const count = await p.locator("#glist .card").count();
    const use = card.locator(".guse");
    assert.ok(await use.isVisible(), "the In use button is under the why");
    assert.equal(await use.textContent(), "现实用法");
    const box = await use.boundingBox();
    assert.ok(box.height >= 44, `the In use button is a 44 px target: ${box.height}`);
    const width = await p.evaluate(() => {
      const b = document.querySelector("#glist .card .guse").getBoundingClientRect();
      const c = document.querySelector("#glist .card").getBoundingClientRect();
      return { b: b.width, c: c.width };
    });
    assert.ok(width.b >= width.c - 1, "the button is as wide as the card");
    const scroll = await p.evaluate(() => {
      const g = document.getElementById("glist");
      g.scrollTop = 100;
      document.querySelector("#glist .card .guse").click();
      return g.scrollTop;
    });
    assert.ok(scroll > 0, "the card list has somewhere to scroll");
    assert.ok(await p.locator("#inuse").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#ititle"), "流行四和弦 · C 大调");
    assert.deepEqual(await p.locator("#ibody h3").allTextContents(), ["场景", "感觉", "怎么弹"]);
    const ps = await p.locator("#ibody p").allTextContents();
    assert.equal(ps.length, 3, "one paragraph a section");
    for (const s of ps) assert.ok(s.trim().length > 10, `a non-empty section: ${s}`);
    await fits(p, "#inuse", size, "in use");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll");
    const body = await p.evaluate(() => {
      const b = document.getElementById("ibody");
      return { sh: b.scrollHeight, ch: b.clientHeight, oy: getComputedStyle(b).overflowY };
    });
    assert.equal(body.oy, "auto", "the page scrolls when its text needs it");
    if (body.sh > body.ch + 1) {
      await p.evaluate(() => { const b = document.getElementById("ibody"); b.scrollTop = b.scrollHeight; });
      await p.waitForTimeout(80);
      const last = await p.evaluate(() => {
        const b = document.getElementById("ibody").getBoundingClientRect();
        const ps = document.querySelectorAll("#ibody p");
        const r = ps[ps.length - 1].getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, btop: b.top, bbottom: b.bottom };
      });
      assert.ok(last.top >= last.btop - 0.5 && last.bottom <= last.bbottom + 0.5, "the last section is reachable");
    }
    /* the page is a scroller: text taller than the screen can be scrolled to its end (no card is this long today) */
    const tall = await p.evaluate(() => {
      const b = document.getElementById("ibody");
      const d = document.createElement("div");
      d.style.height = "900px";
      b.appendChild(d);
      const sh = b.scrollHeight, ch = b.clientHeight;
      b.scrollTop = b.scrollHeight;
      const r = d.getBoundingClientRect(), br = b.getBoundingClientRect();
      const seen = r.bottom <= br.bottom + 0.5;
      b.scrollTop = 0; d.remove();
      return { sh, ch, seen };
    });
    assert.ok(tall.sh > tall.ch, `the body is taller than the screen: ${tall.sh} / ${tall.ch}`);
    assert.ok(tall.seen, "and it scrolls to the end");
    /* while it is open the other keys do nothing: no focus, no play, no stop */
    await p.evaluate(() => { window.__press("down"); window.__press("a"); window.__press("right"); });
    await p.waitForTimeout(80);
    assert.ok(await p.locator("#inuse").evaluate((e) => e.classList.contains("open")), "the page stays");
    assert.equal(await p.locator("#glist .card.focus").count(), 0, "no card is focused behind it");
    assert.equal(await card.locator(".gplay").textContent(), play, "nothing started playing");
    /* B closes the notes first, the card list stays, and a second B closes the list */
    await p.evaluate(() => window.__press("b"));
    await p.waitForTimeout(80);
    assert.ok(!(await p.locator("#inuse").evaluate((e) => e.classList.contains("open"))), "B closes the notes");
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")), "the cards stay behind");
    assert.equal(await p.locator("#glist .card").count(), count, "the same cards");
    assert.equal(await card.locator(".why").textContent(), why, "the card's why is unchanged");
    assert.equal(await card.locator(".chips").textContent(), chips, "its chords are unchanged");
    assert.equal(await card.locator(".gplay").textContent(), play, "its Play button is unchanged");
    assert.equal(await p.evaluate(() => document.getElementById("glist").scrollTop), scroll, "the same scroll");
    await p.evaluate(() => window.__press("b"));
    assert.ok(!(await p.locator("#progs").evaluate((e) => e.classList.contains("open"))), "a second B closes the cards");
    /* 返回 does the same */
    await tap(p, "#prog");
    await tap(p, p.locator("#glist .card").first().locator(".guse"));
    await tap(p, "#iback");
    assert.ok(!(await p.locator("#inuse").evaluate((e) => e.classList.contains("open"))), "返回 closes the notes");
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")), "and returns to the cards");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.6.2: the real-world notes in English", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { lang: "en", size });
    await tap(p, "#prog");
    const card = p.locator("#glist .card").first();
    assert.equal(await card.locator(".guse").textContent(), "In use");
    await tap(p, card.locator(".guse"));
    assert.equal(await text(p, "#ititle"), "Pop four · C major");
    assert.deepEqual(await p.locator("#ibody h3").allTextContents(), ["Where", "Feel", "How"]);
    const ps = await p.locator("#ibody p").allTextContents();
    assert.equal(ps.length, 3);
    for (const s of ps) assert.ok(s.trim().length > 10, `a non-empty section: ${s}`);
    await fits(p, "#inuse", size, "English in use");
    await p.evaluate(() => window.__press("b"));
    assert.ok(await p.locator("#progs").evaluate((e) => e.classList.contains("open")), "B returns to the cards");
    assert.deepEqual(errors, []);
  }
});

/* ---------------- the help screen (1.5.3, docs/design/chord-book.md 17) ---------------- */

test("chord-book 1.5.3: the picker's 说明 row opens ten scrolling sections; B and 返回 go back to the picker", { skip, timeout: 60000 }, async (t) => {
  const terms = ["框图", "指板", "度数", "即兴", "常用", "把位", "开放", "延伸音", "避免音", "Shell", "Drop 2", "Rootless",
    "主和弦", "按钮在进行一屏的头部", "变调夹", "实际", "临时按法", "键盘", "扫弦", "分解", "静音", "练习", "节拍器", "音色", "现实用法", "滑过"];
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    assert.ok(await p.locator("#phelp").isVisible(), "the last row of the picker is the help button");
    assert.ok((await p.locator("#phelp").boundingBox()).height >= 44, "the help row is a 44 px target");
    await fits(p, "#picker", size, "picker with the help row");
    await tap(p, "#phelp");
    assert.ok(await p.locator("#help").evaluate((e) => e.classList.contains("open")));
    assert.equal(await text(p, "#htitle"), "说明");
    assert.equal(await p.locator("#hbody .hsec").count(), 10, "ten short sections");
    await fits(p, "#help", size, "help");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll");
    const box = await p.evaluate(() => {
      const b = document.getElementById("hbody");
      return { sh: b.scrollHeight, ch: b.clientHeight };
    });
    assert.ok(box.sh > box.ch, "the help page scrolls");
    await p.evaluate(() => { const b = document.getElementById("hbody"); b.scrollTop = b.scrollHeight; });
    await p.waitForTimeout(80);
    const last = await p.evaluate(() => {
      const b = document.getElementById("hbody").getBoundingClientRect();
      const secs = document.querySelectorAll("#hbody .hsec");
      const r = secs[secs.length - 1].getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, btop: b.top, bbottom: b.bottom };
    });
    assert.ok(last.top >= last.btop - 0.5 && last.bottom <= last.bbottom + 0.5, "the last section is fully inside the body");
    const all = await text(p, "#hbody");
    for (const term of terms) assert.ok(all.includes(term), `the help names ${term}`);
    /* B closes the help first; the picker is still there, and a second B closes it */
    await p.evaluate(() => window.__press("b"));
    await p.waitForTimeout(80);
    assert.ok(!(await p.locator("#help").evaluate((e) => e.classList.contains("open"))), "B closes the help");
    assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")), "the picker stays open behind it");
    await p.evaluate(() => window.__press("b"));
    assert.ok(!(await p.locator("#picker").evaluate((e) => e.classList.contains("open"))), "a second B closes the picker");
    /* 返回 does the same */
    await tap(p, "#chord");
    await tap(p, "#phelp");
    await tap(p, "#hback");
    assert.ok(!(await p.locator("#help").evaluate((e) => e.classList.contains("open"))), "返回 closes the help");
    assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")), "and returns to the picker");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.5.3: the help screen in English", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { lang: "en", size });
    await tap(p, "#chord");
    await tap(p, "#phelp");
    assert.equal(await text(p, "#htitle"), "Help");
    await fits(p, "#help", size, "English help");
    const all = await text(p, "#hbody");
    for (const term of ["Reading the picture", "Tonic", "the button sits in the progressions header", "Temporary shape", "Rootless", "Tone", "In use", "Keyboard"]) assert.ok(all.includes(term), term);
    assert.deepEqual(errors, []);
  }
});

/* ---------------- the keyboard for the bass row and the finder grid (1.6.4) ---------------- */

test("chord-book 1.6.4: SELECT aims the picker's arrows at the root or the bass row", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    const focused = (sel) => p.locator(sel).evaluate((e) => e.classList.contains("pickfocus"));
    assert.equal(await focused("#roots"), true, "the picker opens on the root row");
    assert.equal(await focused("#basses"), false);
    await p.evaluate(() => window.__press("select"));
    assert.equal(await focused("#roots"), false, "SELECT moves the frame to the bass row");
    assert.equal(await focused("#basses"), true);
    /* the bass row: 无 then every pitch class but the root, so the first step right is C# */
    await p.evaluate(() => window.__press("right"));
    assert.equal(await text(p, "#ptitle"), "C/C#");
    assert.equal(await p.locator("#basses .sel").textContent(), "C#/Db");
    await fits(p, "#picker", size, "picker with the bass focus");
    await p.evaluate(() => window.__press("select"));
    assert.equal(await focused("#roots"), true, "SELECT goes back to the root row");
    await p.evaluate(() => window.__press("right"));
    assert.equal(await text(p, "#ptitle"), "C#", "the root step is the old one; the bass that equals it is cleared");
    assert.equal(await p.locator("#roots .sel").textContent(), "C#/Db");
    /* the bass row wraps: 无 <- B */
    await p.evaluate(() => window.__press("select"));
    await p.evaluate(() => window.__press("left"));
    assert.equal(await text(p, "#ptitle"), "C#/B", "a step left from 无 wraps to B");
    assert.equal(await p.locator("#basses .sel").textContent(), "B");
    /* up and down are the quality in either focus, and the bass stays */
    await p.evaluate(() => window.__press("up"));
    assert.notEqual(await text(p, "#ptitle"), "C#/B");
    assert.match(await text(p, "#ptitle"), /\/B$/);
    assert.equal(await p.locator("#basses .sel").textContent(), "B");
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.6.4: SELECT puts a cursor on the finder; arrows move it, A changes the cell, B leaves it", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#chord");
    await tap(p, "#tofind");
    assert.ok(await p.locator("#finder").evaluate((e) => e.classList.contains("open")));
    await p.evaluate(() => window.__press("select"));
    assert.equal(await p.locator("#xo button.cursor").count(), 1, "the cursor starts on the first x / o");
    assert.equal(await p.locator("#xo button").first().evaluate((b) => b.classList.contains("cursor")), true);
    /* C's x on the low E becomes o */
    await p.evaluate(() => window.__press("a"));
    assert.equal(await p.locator("#xo button").first().textContent(), "o");
    /* right to the A string, down to the first fret of the grid, A: fret 1 */
    await p.evaluate(() => { window.__press("right"); window.__press("down"); window.__press("a"); });
    const cell = p.locator("#frets button").nth(1);
    assert.equal(await cell.textContent(), "1");
    assert.equal(await cell.evaluate((b) => b.classList.contains("sel")), true, "the cell is held");
    assert.equal(await cell.evaluate((b) => b.classList.contains("cursor")), true, "and the cursor sits on it");
    await fits(p, "#finder", size, "finder with the cursor");
    /* B leaves the cursor but stays; a second B closes the finder and returns to the picker */
    await p.evaluate(() => window.__press("b"));
    assert.equal(await p.locator("#xo button.cursor, #frets button.cursor").count(), 0);
    assert.ok(await p.locator("#finder").evaluate((e) => e.classList.contains("open")));
    assert.equal(await p.locator("#xo button").first().textContent(), "o", "the edit is still there");
    /* with no cursor, ← / → still move the whole shape's base */
    await p.evaluate(() => window.__press("right"));
    assert.ok((await text(p, "#fpos")).startsWith("2 品起"), "the base moves without a cursor");
    await p.evaluate(() => window.__press("left"));
    assert.ok((await text(p, "#fpos")).startsWith("1 品起"), "and moves back");
    await p.evaluate(() => window.__press("b"));
    assert.ok(!(await p.locator("#finder").evaluate((e) => e.classList.contains("open"))));
    assert.ok(await p.locator("#picker").evaluate((e) => e.classList.contains("open")), "the finder came from the picker");
    /* START on the cursor shows the chord */
    await tap(p, "#tofind");
    await p.evaluate(() => { window.__press("select"); window.__press("a"); window.__press("start"); });
    assert.ok(!(await p.locator("#finder").evaluate((e) => e.classList.contains("open"))));
    assert.equal(await text(p, "#cname"), "C/E", "the open low E is the bass");
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.6.4: the progressions are 进行 in Chinese and Progs in English", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const zh = await open(t, { size });
    await tap(zh.p, "#prog");
    assert.equal(await text(zh.p, "#prog"), "进行");
    assert.equal(await text(zh.p, "#gtitle"), "C 的和弦进行");
    assert.deepEqual(zh.errors, []);
    const en = await open(t, { lang: "en", size });
    await tap(en.p, "#prog");
    assert.equal(await text(en.p, "#prog"), "Progs");
    assert.equal(await text(en.p, "#gtitle"), "Progressions with C");
    assert.deepEqual(en.errors, []);
  }
});

test("chord-book 1.6.4: a hidden page stops a progression and its card says 听 again", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    const card = p.locator("#glist .card").first();
    await tap(p, card.locator(".gplay"));
    assert.equal(await card.locator(".gplay").textContent(), "停");
    assert.equal(await card.locator(".chips button.sel").count(), 1, "the sounding chip is filled");
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.waitForTimeout(120);
    assert.equal(await card.locator(".gplay").textContent(), "听", "the card is ready to play again");
    assert.equal(await card.locator(".chips button.sel").count(), 0, "no chip is left filled");
    assert.equal(await card.locator(".chips button.me").count(), 1, "the chord it came from is still underlined");
    assert.equal(await card.locator(".chips button.me").evaluate((b) => b.classList.contains("sel")), false);
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.waitForTimeout(1100);
    assert.equal(await card.locator(".gplay").textContent(), "听", "the 1 s timer really was cleared");
    assert.equal(await card.locator(".chips button.sel").count(), 0, "and does not restart after a bar");
    assert.deepEqual(errors, []);
  }
});

/* ---------------- the footer and the swipe strum (1.7.0, docs/design/chord-book.md 3.1) ---------------- */

const PAD_SIZE = { width: 331, height: 359 };   // the smallest LCD with the chin pad, sdk/UI.md section 1
const FOOTER = "#prev,#arp,#strum,#next";

test("chord-book 1.7.0: the footer is 上一个 / 分解 / 扫弦 / 下一个, with no mute, at 331 wide and 359 tall", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, PAD_SIZE]) {
    const { p, errors } = await open(t, { size });
    assert.deepEqual(await p.locator("body > footer button").allTextContents(), ["上一个", "分解", "扫弦", "下一个"], "the four footer buttons, in order");
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("body > footer button")].map((b) => b.id)),
      ["prev", "arp", "strum", "next"]);
    assert.equal(await p.locator("#mute").count(), 0, "the mute button is gone");
    assert.equal(await p.locator("#strum").getAttribute("title"), null, "the strum button keeps no tooltip");
    await fits(p, "body > footer", size, "the footer");
    const w = await p.evaluate(() => [...document.querySelectorAll("body > footer button")].map((b) => Math.round(b.getBoundingClientRect().width)));
    assert.ok(w.every((x) => x >= 44), `every footer button is at least 44 px wide, still 44 px tall: ${w}`);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("body > footer button")].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)),
      [], "no label is cut off in its button");
    for (const sel of FOOTER.split(",")) await inside(p, sel, size, "the footer");
    /* the improv view renames only the two steps; the two plays stay where they are */
    await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
    assert.equal(await text(p, "#view"), "即兴");
    assert.deepEqual(await p.locator("body > footer button").allTextContents(), ["上一种音阶", "分解", "扫弦", "下一种音阶"]);
    await fits(p, "body > footer", size, "the improv footer");
    assert.deepEqual(errors, []);
  }
  const en = await open(t, { lang: "en", size: PAD_SIZE });
  assert.deepEqual(await en.p.locator("body > footer button").allTextContents(), ["Prev", "Arpeggio", "Strum", "Next"]);
  await fits(en.p, "body > footer", PAD_SIZE, "the English footer");
  const cut = (page) => page.evaluate(() => [...document.querySelectorAll("body > footer button")]
    .filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  assert.deepEqual(await cut(en.p), [], "Arpeggio fits its button at 331");
  await tap(en.p, "#view"); await tap(en.p, "#view"); await tap(en.p, "#view");
  assert.deepEqual(await en.p.locator("body > footer button").allTextContents(), ["Prev scale", "Arpeggio", "Strum", "Next scale"]);
  assert.deepEqual(await cut(en.p), [], "and so do the two scale labels");
  assert.deepEqual(en.errors, []);
});

test("chord-book 1.7.0: #arp plays an arpeggio and #strum a strum, in every view, and a long press is no longer the arpeggio", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__plays = [];
    const play = window.Guitar.play;
    window.Guitar.play = function (notes, gap, ring) { window.__plays.push({ notes: notes.slice(), gap, ring: !!ring }); return play.call(window.Guitar, notes, gap, ring); };
  });
  await tap(p, "#arp");
  await tap(p, "#strum");
  assert.deepEqual(await p.evaluate(() => window.__plays), [
    { notes: [48, 52, 55, 60, 64], gap: 0.18, ring: false },
    { notes: [48, 52, 55, 60, 64], gap: 0.012, ring: false }
  ], "Arpeggio one string after another, Strum all at once");
  /* a press held past the old 0.4 s is a plain click now: the button never renames itself */
  await p.evaluate(() => { window.__plays = []; });
  const b = await p.locator("#strum").boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(600);
  assert.equal(await text(p, "#strum"), "扫弦", "the word does not change while the button is held");
  assert.deepEqual(await p.evaluate(() => window.__plays), [], "and nothing sounds before release");
  await p.mouse.up();
  await p.waitForTimeout(80);
  assert.deepEqual(await p.evaluate(() => window.__plays.map((x) => x.gap)), [0.012], "the long press is a strum");
  /* the improv view has its own row, but both buttons still play the voicing in view */
  await tap(p, "#view"); await tap(p, "#view"); await tap(p, "#view");
  assert.equal(await text(p, "#view"), "即兴");
  await p.evaluate(() => { window.__plays = []; });
  await tap(p, "#arp");
  await tap(p, "#strum");
  assert.deepEqual(await p.evaluate(() => window.__plays.map((x) => x.gap)), [0.18, 0.012], "both work in the improv view");
  assert.deepEqual(errors, []);
});

test("chord-book 1.7.0: a finger across the string row strums it, one string a cell, the x silent", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = function (notes, gap, ring) { window.__notes.push({ notes: notes.slice(), gap, ring: !!ring }); return play.call(window.Guitar, notes, gap, ring); };
  });
  const box = await p.locator("#tones").boundingBox();
  const y = box.y + box.height / 2;
  /* C x32010: left to right is a down strum, the muted low E silent, each sounding string played once as its cell is entered */
  await p.mouse.move(box.x + 1, y);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width - 1, y, { steps: 30 });
  await p.mouse.up();
  await p.waitForTimeout(80);
  const down = await p.evaluate(() => window.__notes);
  assert.deepEqual(down.map((x) => x.notes), [[48], [52], [55], [60], [64]], "C3, E3, G3, C4, E4: none twice, the x nothing");
  assert.ok(down.every((x) => x.ring && x.gap === 0), "each one rings like a tapped string");
  assert.deepEqual(await p.evaluate(() => window.__log.filter((s) => s === "tap")), [], "no tap sound per string");
  /* right to left is an up strum: the same strings backwards */
  await p.evaluate(() => { window.__notes = []; });
  await p.mouse.move(box.x + box.width - 1, y);
  await p.mouse.down();
  await p.mouse.move(box.x + 1, y, { steps: 30 });
  await p.mouse.up();
  await p.waitForTimeout(80);
  assert.deepEqual(await p.evaluate(() => window.__notes.map((x) => x.notes[0])), [64, 60, 55, 52, 48], "up the strings");
  /* a finger that drifts up or down still counts: only the x of the touch is read */
  await p.evaluate(() => { window.__notes = []; });
  await p.mouse.move(box.x + 1, y - 14);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width / 2, y + 14, { steps: 20 });
  await p.mouse.up();
  await p.waitForTimeout(80);
  const drift = await p.evaluate(() => window.__notes.map((x) => x.notes[0]));
  assert.ok(drift.length >= 2 && drift.join() === [48, 52, 55, 60].slice(0, drift.length).join(), `a drifting finger strums in order: ${drift}`);
  assert.deepEqual(errors, []);
});

test("chord-book 1.7.0: a tap on one string plays it once, the keyboard's click too", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await p.evaluate(() => {
    window.__notes = [];
    const play = window.Guitar.play;
    window.Guitar.play = function (notes, gap, ring) { window.__notes.push({ notes: notes.slice(), gap, ring: !!ring }); return play.call(window.Guitar, notes, gap, ring); };
  });
  await tap(p, p.locator("#tones button").nth(2));
  assert.deepEqual(await p.evaluate(() => window.__notes), [{ notes: [55], gap: 0, ring: true }], "one string, once, still ringing");
  /* the x cell stays silent */
  await tap(p, p.locator("#tones .tone.mute"));
  assert.equal(await p.evaluate(() => window.__notes.length), 1, "the muted string plays nothing");
  /* a keyboard click (detail 0) plays the focused cell, exactly once: the pointer handler does not see it */
  await p.evaluate(() => { window.__notes = []; });
  await p.locator("#tones button").nth(0).focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(80);
  assert.deepEqual(await p.evaluate(() => window.__notes.map((x) => x.notes[0])), [48]);
  assert.deepEqual(errors, []);
});

test("chord-book 1.7.0: the string row spells each note from the chord's root letter", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  await searchChord(p, "F#");
  assert.equal(await text(p, "#tones"), "F#RC#5F#RA#3C#5F#R", "F# major's third is A#, not Bb");
  await searchChord(p, "Bbm");
  assert.match(await text(p, "#tones"), /Db/, "Bb minor's third is Db, not C#");
  assert.doesNotMatch(await text(p, "#tones"), /C#/);
  /* under a capo the names are the sounding notes, spelled from the sounding root: C shape at capo 2 sounds D */
  await searchChord(p, "C");
  await setCapo(p, 2);
  assert.equal(await text(p, "#tones"), "xDRF#3A5DRF#3", "D major: D F# A");
  assert.deepEqual(errors, []);
});

test("chord-book 1.7.0: the runtime's 说明 opens the help screen over the main screen and the picker, B closes it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  const shown = () => p.evaluate(() => document.getElementById("help").classList.contains("open"));
  assert.equal(await p.evaluate(() => typeof window.__help), "function");
  await p.evaluate(() => window.__help());
  assert.equal(await shown(), true, "from the main screen");
  await p.evaluate(() => window.__press("b"));
  assert.equal(await shown(), false, "B closes it");
  await tap(p, "#chord");
  await p.evaluate(() => window.__help());
  assert.equal(await shown(), true, "over the picker too");
  await tap(p, "#hback");
  assert.equal(await shown(), false);
  assert.equal(await p.evaluate(() => document.getElementById("picker").classList.contains("open")), true, "back where it was");
  assert.deepEqual(errors, []);
});

test("chord-book 1.8.0: ◂ closes every page over the chord at once; on the chord page it is left to the runtime (UI.md 8.1)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t);
  const isOpen = (sel) => p.locator(sel).evaluate((e) => e.classList.contains("open"));
  assert.equal(await p.evaluate(() => window.__backOn()), 0, "the chord page does not take ◂: it closes the app");
  /* picker -> finder (from the picker) -> ◂: straight to the chord page, not back to the picker */
  await tap(p, "#chord");
  await tap(p, p.locator("#roots button", { hasText: /^C#\/Db$/ }).first());
  await tap(p, "#tofind");
  assert.ok(await isOpen("#finder"));
  assert.equal(await p.evaluate(() => window.__backOn()), 1);
  await p.evaluate(() => window.__back());
  await p.waitForTimeout(80);
  assert.ok(!(await isOpen("#finder")), "the finder closed");
  assert.ok(!(await isOpen("#picker")), "and the picker under it");
  assert.equal(await p.evaluate(() => window.__backOn()), 0);
  /* progressions -> a card's notes -> ◂ */
  await tap(p, "#prog");
  assert.ok(await isOpen("#progs"));
  await p.evaluate(() => window.__back());
  await p.waitForTimeout(80);
  assert.ok(!(await isOpen("#progs")), "the progressions closed");
  /* help from the run bar -> ◂ */
  await p.evaluate(() => window.__help());
  assert.ok(await isOpen("#help"));
  await p.evaluate(() => window.__back());
  await p.waitForTimeout(80);
  assert.ok(!(await isOpen("#help")));
  assert.equal(await p.evaluate(() => window.__backOn()), 0);
  assert.deepEqual(errors, []);
});

/* ---------------- the practice page's metronome (1.9.0, docs/design/chord-book.md 22) ---------------- */

test("chord-book 1.9.0: the practice page counts a bar in, lights the card's chords bar by bar, and stops", { skip, timeout: 60000 }, async (t) => {
  for (const size of [SMALL, LARGE]) {
    const { p, errors } = await open(t, { size });
    await tap(p, "#prog");
    await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
    await fits(p, "#progshapes", size, "the practice page with its metronome");
    assert.equal(await text(p, "#mgo"), "开始");
    assert.equal(await text(p, "#mbpm b"), "72", "a first visit is 72");
    assert.equal(await p.locator("#mbeats i.on").count(), 0, "no beat while stopped");
    /* a bar of count-in at 160 is 1.5 s; the first chord comes after it */
    for (let k = 0; k < 40; k++) await p.evaluate(() => window.__press("right"));
    assert.equal(await text(p, "#mbpm b"), "160", "+ stops at the top mark");
    await tap(p, "#mgo");
    assert.equal(await text(p, "#mgo"), "停");
    await p.waitForFunction(() => /^预备 [1-4]$/.test(document.getElementById("mlap").textContent));
    assert.ok(await p.locator("#sbody .scell").first().evaluate((e) => e.classList.contains("now")), "the count-in frames the first chord to hold");
    assert.equal(await p.locator("#sbody .scell.next").count(), 0, "no dashed next during the count-in");
    await p.waitForFunction(() => document.getElementById("mlap").textContent === "预备 1", null, { timeout: 3000 });
    await p.waitForFunction(() => document.getElementById("mlap").textContent === "第 1 遍", null, { timeout: 4000 });
    assert.ok(await p.locator("#sbody .scell").nth(0).evaluate((e) => e.classList.contains("now")));
    assert.ok(await p.locator("#sbody .scell").nth(1).evaluate((e) => e.classList.contains("next")));
    assert.equal(await p.locator("#mbeats i.on").count(), 1, "one square for the beat");
    /* the second chord after one bar (1.5 s at 160) */
    await p.waitForFunction(() => document.querySelectorAll("#sbody .scell")[1].classList.contains("now"), null, { timeout: 4000 });
    /* while it runs a tap on a cell plays it and stays on the page */
    await tap(p, p.locator("#sbody .scell").nth(2));
    assert.ok(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open")), "a tap while running does not leave");
    await tap(p, "#mgo");
    assert.equal(await text(p, "#mgo"), "开始");
    assert.equal(await p.locator("#sbody .scell.now").count(), 0);
    assert.equal(await p.locator("#mbeats i.on").count(), 0);
    await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => window.__saves.set.bpm), 160, "the tempo is saved");
    /* stopped, a tap opens the chord as before */
    await tap(p, p.locator("#sbody .scell").first());
    assert.ok(!(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open"))));
    assert.deepEqual(errors, []);
  }
});

test("chord-book 1.9.0: a hidden page or Back stops the metronome; the saved tempo comes back; English labels", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await open(t, { saved: { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, bpm: 96 } });
  await tap(p, "#prog");
  await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
  assert.equal(await text(p, "#mbpm b"), "96");
  await p.evaluate(() => window.__press("left"));
  assert.equal(await text(p, "#mbpm b"), "92", "- steps down one mark");
  await p.evaluate(() => window.__press("a"));
  await p.waitForFunction(() => document.getElementById("mgo").textContent === "停");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.equal(await text(p, "#mgo"), "开始", "a hidden page stops it");
  assert.equal(await text(p, "#mlap"), "");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForTimeout(800);
  assert.equal(await text(p, "#mlap"), "", "and it does not start again by itself");
  await p.evaluate(() => window.__press("a"));
  await p.waitForFunction(() => document.getElementById("mgo").textContent === "停");
  await p.evaluate(() => window.__press("b"));
  assert.ok(!(await p.locator("#progshapes").evaluate((e) => e.classList.contains("open"))), "B leaves the page");
  await tap(p, p.locator("#glist .card").first().locator(".gshapes"));
  assert.equal(await text(p, "#mgo"), "开始", "and the metronome stopped with it");
  assert.deepEqual(errors, []);
  const en = await open(t, { lang: "en" });
  await tap(en.p, "#prog");
  await tap(en.p, en.p.locator("#glist .card").first().locator(".gshapes"));
  assert.equal(await text(en.p, "#mgo"), "Start");
  assert.equal(await text(en.p, "#mbpm span"), "BPM");
  assert.deepEqual(en.errors, []);
});
