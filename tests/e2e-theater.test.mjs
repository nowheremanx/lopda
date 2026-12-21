// 剧场 / Theater (runtime/apps/theater.js, docs/design/theater.md, decisions.md section 115): the sample story (雨站) on an
// empty shelf, its pictures kept pixel for pixel, playing it on the four-tone stage to the end with its chip songs, the autosave and a save slot, an .ink file of words alone
// read as a book, a compiled story with an unknown tag and a missing picture in the report, and deleting a story.
// Needs Playwright, which the repo does not depend on, so it skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-theater.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium, runScript } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let server, base, browser, tmp;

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
  tmp = await mkdtemp(join(tmpdir(), "lopda-theater-"));
});
after(async () => { await browser?.close(); server?.close(); });
before(async () => { if (!skip) sampleTones.cache = await sampleTones("pics/waiting-4.png"); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TONES = ["31,42,20", "74,90,50", "125,138,88", "163,173,126"];

async function open(t, locale = "zh-CN") {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, locale });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => ctx.close());
  await p.goto(`${base}/runtime/?debug`);
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  const B = (fn, arg) => p.evaluate(fn, arg);
  const launch = async () => {
    await p.evaluate(() => { const b = window.LP.builtins.find((x) => x.id === "theater"); b.open(); });
    await p.waitForFunction(() => window.LOPDA_DEBUG.theater && window.LOPDA_DEBUG.theater.B.loaded && !document.getElementById("v-theater").hidden);
  };
  await launch();
  const page = () => B(() => window.LOPDA_DEBUG.theater.B.page);
  const key = async (...names) => { for (const b of names) { await B((x) => { window.LOPDA_DEBUG.setButton(x, true); window.LOPDA_DEBUG.setButton(x, false); }, b); await sleep(60); } };
  const step = () => B(() => { const r = window.LOPDA_DEBUG.theater.B.run; return r && JSON.parse(JSON.stringify(r.step)); });
  const stories = () => B(() => window.LP.S.db.collection("data/users/local/theater/stories").get().then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data()))));
  const imported = async (file, name) => {
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), key("start")]);
    await chooser.setFiles(file);
    await p.waitForFunction(() => { const b = window.LOPDA_DEBUG.theater.B; return !b.busy && b.page === "story"; }, null, { timeout: 30000 });
    assert.match(await p.locator(".th-title b").textContent(), new RegExp(name));
  };
  return { p, errors, B, launch, page, key, step, stories, imported };
}

/* a picture in the sample, as the theater should keep it: the 160 x 90 palette PNG at twice the size, tone for tone */
async function sampleTones(name) {
  const { inflateSync } = await import("node:zlib");
  const Z = runScript("runtime/zip.js", { TextDecoder, TextEncoder }).LopdaZip, crc32 = runScript("runtime/negative.js").LopdaNegative.crc32;
  const zip = new Uint8Array(await readFile(join(ROOT, "runtime/samples/theater-demo.zip")));
  const png = Buffer.from(await Z.read(zip, Z.list(zip).find((e) => e.name === name), null, crc32));
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20), idat = [];
  for (let o = 8; o < png.length;) { const n = png.readUInt32BE(o), type = png.toString("latin1", o + 4, o + 8); if (type === "IDAT") idat.push(png.subarray(o + 8, o + 8 + n)); if (type === "IEND") break; o += 12 + n; }
  const raw = inflateSync(Buffer.concat(idat)), stride = Math.ceil(w / 4), out = [];
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const sx = x >> 1, sy = y >> 1; out.push((raw[sy * (stride + 1) + 1 + (sx >> 2)] >> (6 - 2 * (sx & 3))) & 3); }
  return out;
}

test("the sample story: a case on the empty shelf, played on the stage to the end, the place kept as you go", { skip }, async (t) => {
  const { p, errors, B, launch, page, key, step, stories } = await open(t);
  /* two shelves: the player's own (only the import case yet), then the two samples as empty cases */
  assert.deepEqual(await p.locator(".th-shelfname").allTextContents(), ["我的故事", "示例"]);
  assert.deepEqual(await p.locator(".th-case").allTextContents(), ["+导入故事", "雨站示例", "截获示例"]);
  assert.equal(await p.locator(".th-case.th-ghost").count(), 3);
  /* no pointer until a key moves it: a finger opens the case it taps; the first key only shows the pointer */
  assert.equal(await p.locator(".th-case.on").count(), 0);
  await key("a");
  assert.match(await p.locator(".th-case.on").textContent(), /导入/);
  await key("down");
  assert.match(await p.locator(".th-case.on").textContent(), /雨站/);
  /* the sample shows its cover before it is taken down, read from its own zip */
  await p.waitForFunction(() => document.querySelector(".th-case.th-ghost.on canvas.th-cover"));
  await key("a");
  await p.waitForFunction(() => { const b = window.LOPDA_DEBUG.theater.B; return !b.busy && b.page === "story"; }, null, { timeout: 30000 });
  const [st] = await stories();
  assert.equal(st.title, "雨站");
  assert.deepEqual(st.langs, ["en", "zh"]);
  assert.equal(st.layout, "stage");
  assert.equal(Object.keys(st.pics).length, 28);
  assert.ok(st.pics["pics/outside.zh.png"] && st.pics["pics/outside.en.png"]);
  assert.deepEqual(st.sounds.sort(), ["music/pillar.mml", "sounds/brake.mml", "sounds/buzz.mml", "sounds/horn.mml"]);
  assert.equal(st.meta.zh.title, "雨站"); assert.equal(st.meta.en.title, "Rain Station");
  /* the story's page: its first picture as the cover, one big button to start */
  assert.ok(st.cover && st.pics[st.cover] === "bg", "a cover");
  await p.waitForFunction(() => document.querySelector("canvas.th-hero"));
  assert.match(await p.locator(".th-primary.on").textContent(), /开始/);
  const keys = await B((id) => window.LopdaPlatform.imports.keys(`theater/${id}/`), st.id);
  assert.equal(keys.filter((k) => k.includes("/s/")).length, 2, "both languages kept");
  /* drawn in the four tones already, so kept pixel for pixel at twice the size: no dither */
  const kept = await B((id) => window.LopdaPlatform.imports.get(`theater/${id}/p/bg/pics/waiting-4.png`).then((b) => b.arrayBuffer()).then((a) => Array.from(new Uint8Array(a))), st.id);
  assert.deepEqual(kept.slice(0, 4), [64, 1, 180, 0]);
  assert.ok(kept.slice(4).every((v, i) => v === sampleTones.cache[i]), "the waiting room, tone for tone");
  /* start: the chapter card first, then the first line on the stage */
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  assert.match(await p.locator(".th-card").textContent(), /序章/);
  await key("a");
  assert.equal(await p.locator(".th-card").count(), 0);
  assert.match(await p.locator(".th-box").textContent(), /八月底/);
  /* the stage is drawn in the four tones only */
  const tones = await p.evaluate(() => {
    const c = document.querySelector("canvas.th-stage"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = new Set();
    for (let j = 0; j < d.length; j += 4) s.add(d[j] + "," + d[j + 1] + "," + d[j + 2]);
    return [...s];
  });
  assert.ok(tones.length >= 3 && tones.every((x) => TONES.includes(x)), tones.join(" "));
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.AU.amb), "rain 0.7", "the rain heard outside the station");
  let s;
  for (let i = 0; i < 30; i++) { s = await step(); if (s.type === "choices") break; await key("a"); }
  assert.equal(s.type, "choices");
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.B.run.runner.stage.bg), "pics/waiting-1.png");
  /* none picked at first: going on with A, or a tap on the picture, only points at the first choice and never takes it */
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.B.run.pick), -1);
  assert.equal(await p.locator(".th-opt.on").count(), 0);
  await p.locator("canvas.th-stage").click();
  await sleep(60);
  s = await step();
  assert.equal(s.type, "choices", "still choosing");
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.B.run.pick), 0);
  assert.equal(await p.locator(".th-opt.on").count(), 1);
  await key("down");
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.B.run.pick), 1);
  await key("up");
  /* the choice is autosaved; leaving and coming back offers to go on */
  await B(() => window.LP.show("home")); await sleep(200);
  const auto = await B((id) => window.LP.S.db.doc(`data/users/local/theater/stories/${id}/saves/auto`).get().then((d) => d.exists && d.data()), st.id);
  assert.ok(auto && auto.state, "autosaved");
  await launch();
  /* on the shelf now: its case with the cover, where it stands under the shelf, the other sample still empty */
  await p.waitForFunction(() => document.querySelector(".th-case.on canvas.th-cover"));
  assert.equal(await p.locator(".th-case.th-ghost").count(), 2);
  await p.waitForFunction(() => /接着看/.test(document.querySelector(".th-caption").textContent));
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "story");
  assert.match(await p.locator("#th-root").textContent(), /接着看/);
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  s = await step();
  assert.equal(s.type, "choices", "back at the same choice");
  /* save in slot 1 through START: the pause card over the stage, Resume first */
  await key("start");
  assert.equal(await page(), "menu");
  assert.equal(await p.locator("canvas.th-stage").count(), 1, "the stage stays under the card");
  assert.match(await p.locator(".th-pauselist li.on").textContent(), /继续/);
  await key("down", "a");
  assert.equal(await page(), "slots");
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  const slot = await B((id) => window.LP.S.db.doc(`data/users/local/theater/stories/${id}/saves/s1`).get().then((d) => d.exists), st.id);
  assert.ok(slot);
  /* headphones on: the rain goes quiet; then on to the end, through Mum's texts, to the end song from the pack */
  await key("a");
  await key("a");
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.AU.amb), "rain 0.1", "the rain through headphones");
  let sms = 0;
  for (let i = 0; i < 300; i++) {
    s = await step();
    if (s.type === "end") break;
    if (s.type === "choices") { await key("a"); continue; }
    if (s.sms && !sms++) assert.equal(await p.locator(".th-box.sms").count(), 1);
    await key("a");
  }
  assert.equal(s.type, "end");
  assert.equal(sms, 6, "six texts");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.AU.mood === "@music/pillar.mml", null, { timeout: 5000 });   /* the end song, on the chip */
  const meta = await B((id) => window.LP.S.db.doc(`data/users/local/theater/stories/${id}/saves/meta`).get().then((d) => d.data()), st.id);
  assert.deepEqual(Object.keys(meta.endings), ["三号柱子"]);
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "story");
  assert.equal(await B(() => window.LOPDA_DEBUG.theater.AU.mood), null, "and stops when the story is closed");
  assert.match(await p.locator("#th-root").textContent(), /看过的结局 1 个：三号柱子/);
  assert.deepEqual(errors, []);
});

test("an .ink of words alone (saved as .txt) is compiled on import and read as a book; HOME must be held while it plays", { skip }, async (t) => {
  const { p, errors, key, step, stories, imported, page } = await open(t, "en-US");
  const file = join(tmp, "garden.ink.txt");   /* how an iPhone saves a downloaded .ink: read as Ink all the same */
  await writeFile(file, ["# title: The Garden", "VAR roses = 0", "You stand at the gate. <i>It creaks.</i>", "* [Go in] -> inside",
    "* [Leave] You leave. # end: Gone", "  -> END", "=== inside ===", "~ roses = 3", "There are {roses} roses.<br>One is red.", "# end: Roses", "-> END"].join("\n"));
  await imported(file, "The Garden");
  const [st] = await stories();
  assert.equal(st.layout, "book");
  assert.deepEqual(st.langs, ["en", "zh"], "a lone story shows in both languages");
  /* Settings (START on the story's page): one size for every story, kept */
  await key("start");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "text");
  await key("right");
  assert.equal(await p.evaluate(() => document.getElementById("th-root").style.getPropertyValue("--th-size")), "19px");
  await sleep(200);
  assert.equal(await p.evaluate(() => window.LP.S.db.doc("data/users/local/theater").get().then((d) => d.data().size)), 2);
  await key("down", "down", "a");   /* the phone's system font */
  assert.match(await p.evaluate(() => document.getElementById("th-root").style.getPropertyValue("--th-font")), /system-ui/);
  await key("b");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "story");
  assert.equal(await p.locator(".th-herotext").count(), 1, "words alone: the title on the case");
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  assert.equal(await p.locator("canvas.th-stage").count(), 0, "no stage for words alone");
  assert.match(await p.locator(".th-book").textContent(), /You stand at the gate/);
  assert.equal(await p.locator(".th-book .em").textContent(), "It creaks.", "<i> is italic, never HTML");
  let s = await step();
  for (let i = 0; i < 4 && s.type !== "choices"; i++) { await key("a"); s = await step(); }
  assert.equal(s.type, "choices");
  await key("a");
  for (let i = 0; i < 8; i++) { s = await step(); if (s.type === "end") break; await key("a"); }
  assert.equal(s.type, "end");
  assert.match(await p.locator(".th-book").textContent(), /There are 3 roses\.One is red\./);
  assert.equal(await p.locator(".th-book br").count() >= 1, true);
  assert.equal(await page(), "play");
  assert.deepEqual(errors, []);
});

test("a compiled story, found by its content: an unknown tag and a missing picture under About; deleting it takes its parts", { skip }, async (t) => {
  const { p, errors, B, key, stories, imported, page } = await open(t, "en-US");
  const json = await B(() => window.LOPDA_DEBUG.theater.ink().then((ink) => {
    const c = new ink.Compiler(["# title: Odd", "# bg: pics/none.png", "# CLASS: fancy", "# mood: grim", "Hello.", "# mood: grim", "Bye.", "-> END"].join("\n"));
    return c.Compile().ToJson();
  }));
  const file = join(tmp, "odd.txt");   /* compiled JSON under another name: known by what is in it */
  await writeFile(file, json);
  await imported(file, "Odd");
  assert.match(await p.locator("#th-root").textContent(), /compatibility notes; see About/);
  /* About: the story's facts, the compatibility folded until opened, delete at the bottom */
  await key("down", "right");
  assert.match(await p.locator(".th-sec.on").textContent(), /About/);
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "about");
  assert.match(await p.locator(".th-facts").textContent(), /Fileodd\.(txt|json)/);
  assert.equal(await p.locator(".th-report").count(), 0);
  await key("a");
  const rep = await p.locator(".th-report").textContent();
  assert.match(rep, /mood×2/);
  assert.match(rep, /pics\/none\.png/);
  const [st] = await stories();
  await key("down");
  assert.match(await p.locator(".th-delbtn.on").textContent(), /Delete/);
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "del");
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "shelf");
  assert.equal((await stories()).length, 0);
  assert.deepEqual(await B((id) => window.LopdaPlatform.imports.keys(`theater/${id}/`), st.id), []);
  assert.deepEqual(errors, []);
});

test("a pack's own songs: one at a time, the first never doubled, all quiet after HOME", { skip }, async (t) => {
  const { p, errors, B, key, imported } = await open(t, "en-US");
  /* count every <audio> the theater starts and which are still playing */
  await p.evaluate(() => {
    const Real = window.Audio; window.__audio = [];
    window.Audio = function (src) { const a = new Real(src); window.__audio.push(a); return a; };
  });
  const wav = (hz) => {   /* a second of a quiet tone, 8 kHz mono 16-bit */
    const n = 8000, b = Buffer.alloc(44 + n * 2);
    b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(800 * Math.sin(2 * Math.PI * hz * i / 8000)), 44 + i * 2);
    return [...b];
  };
  const zip = await B(([a, b]) => window.LOPDA_DEBUG.theater.ink().then((ink) => {
    const json = new ink.Compiler(["# title: Songs", "# music: one.wav", "First.", "Second.", "# music: two.wav", "Third.", "# music: off", "Fourth.", "-> END"].join("\n")).Compile().ToJson();
    const z = window.LopdaZip.write([{ name: "story.json", data: json }, { name: "one.wav", data: new Uint8Array(a) }, { name: "two.wav", data: new Uint8Array(b) }], window.LopdaNegative.crc32);
    return [...z];
  }), [wav(440), wav(660)]);
  const file = join(tmp, "songs.zip");
  await writeFile(file, Buffer.from(zip));
  await imported(file, "Songs");
  const playing = () => B(() => window.__audio.filter((a) => !a.paused).map((a) => a.src));
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  await p.waitForFunction(() => window.__audio.some((a) => !a.paused));
  await sleep(300);
  assert.equal((await playing()).length, 1, "the first song once");
  const first = (await playing())[0];
  await key("a", "a");
  await p.waitForFunction((f) => window.__audio.some((a) => !a.paused && a.src !== f), first);
  await sleep(300);
  assert.equal((await playing()).length, 1, "the second song in place of the first");
  await key("a");
  await sleep(300);
  assert.equal((await playing()).length, 0, "music: off");
  await B(() => window.LP.show("home")); await sleep(200);
  assert.equal((await playing()).length, 0);
  assert.deepEqual(errors, []);
});

test("the second sample, words alone in two languages: its licence and content note under About, read as a page", { skip }, async (t) => {
  const { p, errors, B, key, stories, page } = await open(t, "en-US");
  /* a record from the first previews, taken down as .lostory, is the sample: no empty case beside it, the sample's own name */
  await B(() => { window.LOPDA_DEBUG.theater.B.stories.legacy = { v: 1, title: "雨站", file: "theater-demo.lostory", langs: ["zh"], pics: {}, added: 1 }; });
  await key("down");   /* shows the pointer, on the import case */
  assert.deepEqual(await p.locator(".th-case").allTextContents(), ["+Import", "Rain Station", "The InterceptSample"]);
  await key("down", "right");
  assert.match(await p.locator(".th-case.on").textContent(), /The Intercept/);
  assert.match(await p.locator(".th-caption").textContent(), /sample/);
  /* two taps while the zip comes take it down once */
  await p.evaluate(() => { const c = document.querySelector(".th-case.on"); c.click(); c.click(); });
  await p.waitForFunction(() => { const b = window.LOPDA_DEBUG.theater.B; return !b.busy && b.page === "story"; }, null, { timeout: 60000 });
  const all = await stories();
  assert.equal(all.length, 1, "taken down once");
  const [st] = all;
  assert.equal(st.layout, "book");
  assert.deepEqual(st.langs, ["en", "zh"]);
  assert.equal(st.meta.zh.title, "截获");
  assert.equal(st.title, "The Intercept");
  assert.equal(st.cover, null);
  await key("down", "right", "a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "about");
  assert.match(await p.locator(".th-facts").textContent(), /inkle/);
  assert.match(await p.locator(".th-warn").textContent(), /1940s/);
  assert.match(await p.locator(".th-fold").textContent(), /all understood/);
  await key("b");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "story");
  await key("up", "a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  assert.match(await p.locator(".th-book").textContent(), /They are keeping me waiting/);
  assert.equal(await page(), "play");
  assert.deepEqual(errors, []);
});

test("a text names its sender, and a fade darkens the stage a step at a time, slow or quick, in the four tones", { skip }, async (t) => {
  const { p, errors, key, step, imported } = await open(t);
  const file = join(tmp, "fades.ink");
  await writeFile(file, ["# title: 淡出", "# show: 安娜 left", "安娜：你好。", "到了没 # sms: 妈", "天黑了。 # fade: slow out",
    "一片黑。", "# fade: in", "又亮了。", "-> END"].join("\n"));
  await imported(file, "淡出");
  await key("a");
  await p.waitForFunction(() => window.LOPDA_DEBUG.theater.B.page === "play");
  /* how many pixels of the stage are in each tone, ink first; nothing else may be there */
  const tones = () => p.evaluate((T) => {
    const c = document.querySelector("canvas.th-stage"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, n = [0, 0, 0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { const k = T.indexOf(d[i] + "," + d[i + 1] + "," + d[i + 2]); n[k < 0 ? 4 : k]++; }
    return n;
  }, TONES);
  const ALL = 320 * 180;
  assert.equal((await step()).who, "安娜");
  await key("a");
  assert.equal((await step()).who, "妈");
  assert.equal(await p.locator(".th-box.sms .th-who").textContent(), "妈", "the sender above the bubble");
  assert.deepEqual(await tones(), [0, 0, 0, ALL, 0], "an empty stage is paper");
  await key("a");
  await sleep(350);
  const mid = await tones();
  assert.equal(mid[4], 0, "four tones only, halfway too");
  assert.ok(mid[3] < ALL && mid[0] < ALL, "halfway through a slow fade: neither paper nor black (" + mid + ")");
  await sleep(1500);
  assert.deepEqual(await tones(), [ALL, 0, 0, 0, 0], "black at the end");
  await key("a");
  assert.deepEqual(await tones(), [ALL, 0, 0, 0, 0], "and black on the next line");
  await key("a");
  assert.equal((await step()).text, "又亮了。");
  await sleep(700);
  assert.deepEqual(await tones(), [0, 0, 0, ALL, 0], "back to paper");
  assert.deepEqual(errors, []);
});
