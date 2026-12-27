// The film at the end of 单王 / Courier (registry/apps/courier-king/src/37-film.js) as a video with its own sound: the game's own
// code draws every frame against a manual clock, and its piano (src/34-piano.js) and the runtime's sound chip render what it asked for, sample for sample, so
// nothing drops or stutters however slow the machine is.
//
//   node tools/courier-film.mjs <out.mp4> [--lang=zh|en] [--until=road] [--orders=2380] [--fps=30] [--wav=<file>]
//   node tools/courier-film.mjs <out.mp4> --trailer [--date="2027.01.16 发售"]
//   node tools/courier-film.mjs <out.mp4> --short [--date=...]
//
// --until stops before the shot of that name. --trailer is the cut for people who have not played yet: no account and no cast, but
// four pieces of the real game played by a simple driver, the order that waits, and then the name, one line and where to play it. The
// line under the name says that it can be played now, unless --date gives another. --short is 30 seconds for a social feed, one errand from
// the order to the door: the phone, the real game, the race of ten seconds, one of the ten doors, the name. Its words keep clear of the top
// and the foot of the screen, where such apps put their own keys. 1080 x 1920; the numbers in the count are an
// example. Needs ffmpeg, and Playwright for the sound (npm i --no-save playwright && npx playwright install chromium).
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { boot } from "../tests/app-vm.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), out = args.find((a) => !a.startsWith("--"));
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
if (!out) { console.error("usage: courier-film.mjs <out.mp4> [--lang=zh|en] [--trailer | --short] [--date=...] [--until=<shot>] [--orders=N] [--fps=30]"); process.exit(2); }
const lang = opt("lang", "zh"), fps = +opt("fps", 30), orders = +opt("orders", 2380);

let clock = 0; const heard = [], put = (kind, a) => heard.push({ at: clock, kind, a });
const save = { v: 4, day: 129, cash: 900, book: 48210, house: 6, goal: 13, wins: 61, year: 9, film: 1, gear: {}, sum: { from: 1, orders, km: orders * 4.3, earned: orders * 16.4, cut: orders * 0.98, crashes: 143, doctor: 1430 } };
const pad = { lang, TONES: [], spec: "lopda/1", load: async () => save, save: async () => {}, on() {}, off() {}, isDown: () => false, guard() {}, exit() {},
  sfx: (o) => { if (typeof o === "object") put("sfx", o); }, ambience: (n, l) => put("ambience", [n, l]), music: { play: (s) => put("music", s), stop: () => put("stop") } };
let shot = null;
const app = boot(join(ROOT, "registry/apps/courier-king/index.html"), { seed: 7, now: 1.8e12, pad, stage: { w: 360, h: 640 }, onPut: (img) => { shot = img; } });
for (let i = 0; i < 30; i++) { app.frame(); await new Promise((r) => setImmediate(r)); }
app.ctx.get("titleDown")(); const S = () => app.ctx.get("S"), FILM = app.ctx.get("FILM"); app.ctx.get("goHome")(); app.frame(); heard.length = 0;
/* the piano plays nowhere here: what it is given is written down */
Object.assign(app.ctx.get("PIANO"), { ready: () => true, tick() {}, stop() {}, sleep() {}, play() {}, hit: (o) => { put("hit", o); return true; } });
app.ctx.get("film")(false);
const BAR = FILM.BAR, trailer = args.includes("--trailer"), short = args.includes("--short"), zh = lang === "zh";
const at = (name) => FILM.shots.findIndex((s) => s.name === name);

/* ---- the trailer: what the film does not have ---- */
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk/fonts/lopix12.json"), "utf8")), RGB = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
const word = (text) => { const out = []; let x = 0; for (const ch of text) { const [n, b] = FONT.glyphs[ch].split(":"), bits = Buffer.from(b, "base64"); for (let j = 0; j < FONT.cell; j++) for (let i = 0; i < +n; i++) { const q = j * +n + i; if (bits[q >> 3] >> (7 - q % 8) & 1) out.push([x + i, j]); } x += +n; } out.w = x; return out; };
const dot = (d, w, x, y, t) => { const o = (y * w + x) * 4; if (x >= 0 && x < w && o >= 0 && o < d.length) { [d[o], d[o + 1], d[o + 2]] = RGB[t]; d[o + 3] = 255; } };
const write = (d, w, text, y, s, t, rim) => { const p = word(text), x0 = Math.round((w - p.w * s) / 2), all = (dx, dy, c) => p.forEach(([x, q]) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) dot(d, w, x0 + x * s + i + dx, y + q * s + j + dy, c); }); if (rim != null) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i || j) all(i, j, rim); all(0, 0, t); };
const ground = () => { const d = Buffer.alloc(w * h * 4); for (let i = 0; i < d.length; i += 4) { [d[i], d[i + 1], d[i + 2]] = RGB[0]; d[i + 3] = 255; } return d; };
/* half of the street, twice as large, looked at round (x, y) as far as the street goes */
function nearer(c, x, y, pic, top) {
  const d = Buffer.alloc(w * h * 4), W2 = w >> 1, H2 = Math.ceil(h / 2), x0 = Math.round(Math.max(0, Math.min(pic.width - W2, x - W2 / 2))), y0 = Math.round(Math.max(top, Math.min(top + 182 - H2, y + top - H2 / 2)));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = ((y0 + (j >> 1)) * pic.width + x0 + (i >> 1)) * 4; c.copy(d, (j * w + i) * 4, o, o + 4); } return d;
}
/* some seconds of a real lunch hour on one map (a bar, unless `sec` says so), the busiest of it: a driver who takes the nearest thing and
   rarely errs. `low`: on a lower stage, set into the picture so that the caption and the score stay clear of its edges; `close`: twice as
   large, no caption */
async function played(map, caption, from, to, { sec = BAR, low, close } = {}) {
  let pic = null, now = 0; const sounds = [], keep = [], marks = [];
  const pad2 = { ...pad, load: async () => ({ v: 4, day: 80, cash: 900, goal: 3, house: 2, year: 9, film: 0, own: true, wins: 20, gear: { motor: 2, helmet: 1 }, sum: { from: 1, orders: 100 }, test: { map } }), sfx: (o) => { if (typeof o === "object") sounds.push([now, { ...o, vol: (o.vol || 0.7) * 0.35 }]); }, ambience() {}, music: { play() {}, stop() {} } };
  const it = boot(join(ROOT, "registry/apps/courier-king/index.html"), { seed: 11, now: 1.8e12, pad: pad2, stage: { w: 360, h: low || close ? 520 : 640 }, onPut: (img) => { pic = img; } });
  for (let i = 0; i < 30; i++) { it.frame(); await new Promise((r) => setImmediate(r)); }
  it.ctx.get("titleDown")(); it.ctx.get("fresh")(); it.frame(); const s = () => it.ctx.get("S"), CK = it.ctx.get("CK"); s().phase = "ready"; it.ctx.get("PIANO").ready = () => false; it.ctx.get("game").flash = () => {}; /* in the hand a white blink is a reward, in a film it is a fault */ s().slide.auto = true;
  for (let n = 0; n < 60 * 20 && s().phase !== "ride"; n++) it.frame(); if (s().phase !== "ride") throw new Error("the engine did not start: " + s().phase);
  const R = s().run, G = R.G, me = R.me; let next = 0, bag = 0, done = 0; const top = it.ctx.get("game").stage.y + it.ctx.get("TOP");
  while (R.t < to && !R.over) {
    if (R.t >= next && !(me.down > 0)) {
      next = R.t + 0.12; let goal = null, least = 1e9;
      for (const o of R.orders) { if (o.on ? me.bag.length >= CK.TUNE.bag : o.by !== me) continue; const p = o.on ? o.shop : o.home, d = R.far(me, p) - (o.nag && !o.on ? 40 : 0); if (d < least) { least = d; goal = p; } }
      if (goal) {
        const via = (n) => Math.min(G.D[n][goal.a] + goal.at, G.D[n][goal.b] + goal.len - goal.at), here = me.from === goal.a && me.to === goal.b ? goal.at - me.d : me.from === goal.b && me.to === goal.a ? goal.len - goal.at - me.d : null;
        if (here !== null) { if (here < 0) R.steer(-me.hx, -me.hy); } else if (via(me.from) + me.d + 14 < via(me.to) + me.len - me.d) R.steer(-me.hx, -me.hy);
        else { let way = null, best = 1e9; for (const w of G.out[me.to]) { if (w.to === me.from) continue; const c = me.to === goal.a && w.to === goal.b ? goal.at : me.to === goal.b && w.to === goal.a ? goal.len - goal.at : w.len + via(w.to); if (c < best) { best = c; way = w; } } if (way && me.d > 8) R.steer(way.x, way.y); }
      }
    }
    now = R.t; it.frame(); it.frame(); if (R.t >= from) keep.push([R.t, Buffer.from(pic.data), me.x, me.y]);
    if (me.bag.length > bag) marks.push([R.t, 1]); if (me.done > done) marks.push([R.t, 2]); bag = me.bag.length; done = me.done;
  }
  let best = from, most = -1; for (let t = from; t < to - sec - 0.1; t += 0.25) { const v = marks.reduce((a, m) => a + (m[0] > t + 0.3 && m[0] < t + sec - 0.4 ? m[1] : 0), 0); if (v > most) { most = v; best = t; } }
  let cut = keep.filter((k) => k[0] >= best).map((k) => k[1]); const w = pic.width;
  /* the camera goes in one line from where you are to where you will be: tied to you, it would jerk at every corner */
  if (close) cut = keep.filter((k) => k[0] >= best).slice(0, Math.ceil(sec * 30) + 1).map((k, i, all) => { const a = all[0], b = all[all.length - 1], q = i / (all.length - 1); return nearer(k[1], a[2] + (b[2] - a[2]) * q, a[3] + (b[3] - a[3]) * q, pic, top); });
  else if (low) cut = cut.slice(0, Math.ceil(sec * 30) + 1).map((c) => { const d = ground(), y0 = 36 * w * 4; c.copy(d, y0, 0, Math.min(c.length, d.length - y0)); write(d, w, caption, 18, 1, 3); return d; });
  else for (const d of cut) { for (let y = 0; y < 31; y++) for (let x = 0; x < w; x++) dot(d, w, x, y, 0); write(d, w, caption, 10, 1, 3); }
  return { sec, frame: (t) => cut[Math.min(cut.length - 1, Math.floor(t * 30))], start: () => sounds.forEach(([t, o]) => { if (t >= best && t < best + sec) heard.push({ at: clock + t - best, kind: "sfx", a: o }); }) };
}
/* the name: the cover, which moves very slowly; then the line, then where. `short`: it comes up out of the dark, the words are there sooner and
   stand higher, and the last note has gone when the picture ends */
function named(sec, w, h, short) {
  const C = app.ctx.get("COVER"), raw = Buffer.from(C.data, "base64"), art = (x, y) => raw[(y * C.w + x) >> 2] >> ((y * C.w + x) % 4) * 2 & 3, title = app.ctx.get("WORDS").title;
  const where = opt("date", zh ? "现在就能玩" : "Play it now"), hook = zh ? "两分钟午高峰，谁是单王？" : "Two minutes. One king.", L = short ? { feet: 176, sky: 34, big: 5, one: BAR / 2, two: BAR, loud: 0.6, at: [5, 24, 38, 52] } : { feet: 206, sky: 26, big: 6, one: BAR, two: 2 * BAR, loud: 1, at: [6, 28, 43, 58] }, feet = L.feet; let big = L.big; while (word(title).w * big > w - 20) big--;
  return { sec, start() {
    const say = (t, i, m, len, v) => [t, i, m, len, v * L.loud]; put("notes", { from: 0, notes: [[36, 0.95], [43, 0.8], [48, 0.9], [55, 0.6], [64, 0.6]].map(([m, v]) => say(0, "piano", m, 6, v)).concat([[52, 0.5], [55, 0.5], [60, 0.5], [67, 0.35]].map(([m, v]) => say(0, "pad", m, 6.5, v)), [say(0, "cello", 36, 7, 0.9)],
      [0, 1, 2, 3].map((i) => say(L.one + i * BAR / 8, "piano", i < 3 ? 67 : 72, i < 3 ? 0.6 : 3, 0.6)), [0, 1, 2, 3].map((i) => say(L.two + i * BAR / 8, "piano", i < 3 ? 79 : 84, i < 3 ? 0.6 : 4, 0.3)), [say(L.two + 3 * BAR / 8, "piano", 48, 4, 0.4), say(L.two + 3 * BAR / 8, "piano", 60, 4, 0.3)]) });
    put("hit", { wave: "triangle", from: 95, to: 38, ms: 700, vol: 0.9 * L.loud });
  }, frame(t) {
    const d = Buffer.alloc(w * h * 4), oy = L.sky - Math.floor(t * 1.4), ox = (C.w - w) >> 1, dim = short ? Math.max(0, 3 - Math.floor(t / 0.1)) : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ay = y + oy, dark = (y - feet + 12) / 12; dot(d, w, x, y, ay < 0 || ay >= C.h || dark > 1 || dark > 0 && ((x * 3 + y * 5) % 8) / 8 < dark ? 0 : Math.max(0, art(x + ox, ay) - dim)); }
    if (!dim) write(d, w, title, 12, big, 0, 3); if (t > L.one) write(d, w, hook, feet + L.at[0], 1, 3);
    if (t > L.two) { write(d, w, where, feet + L.at[1], 1, 3); write(d, w, zh ? "Lo-PDA 平台  网页打开就玩" : "On Lo-PDA, in your browser", feet + L.at[2], 1, 2); write(d, w, "nowheremanx.github.io/lopda", feet + L.at[3], 1, 2); }
    if (!short && t < 0.1) for (let i = 0; i < d.length; i += 4) [d[i], d[i + 1], d[i + 2]] = RGB[3]; return d;
  } };
}
/* the film goes on by itself, and at the end of a shot it may be a frame ahead: that frame belongs to a shot this cut may not have */
const film = (name, sec) => { let last = null; return { sec: sec || FILM.shots[at(name)].bars * BAR, start() { FILM.begin(at(name), false); }, frame() { if (!last || S().film.i === at(name)) last = Buffer.from(shot.data); return Buffer.from(last); } }; };
/* for the short cut: `sec` seconds of a shot from `from` on, higher up in the picture by UP; `over` draws on it */
const UP = 16, piece = (name, sec, from, over) => { const p = film(name, sec), start = p.start, frame = p.frame, full = FILM.shots[at(name)]; p.start = () => { start(); full.bars = Math.max(full.bars && sec / BAR, 0); S().film.t = from; S().film.heard = from - 0.001; }; p.frame = (t) => { const d = ground(); frame().copy(d, 0, UP * w * 4); if (over) over(d, t); return d; }; return p; };
/* the finger comes down on the order at `when` */
const pressed = (when, up) => { const PAY = app.ctx.get("PAY"), top = Math.floor((h - 220) / 2) - up; let hit = false; return (d, t) => { if (t < when) return; if (!hit) { hit = true; put("hit", { wave: "triangle", from: 220, to: 110, ms: 120, vol: 0.9 }); } for (let y = PAY[1]; y < PAY[1] + PAY[3]; y++) for (let x = PAY[0]; x < PAY[0] + PAY[2]; x++) { const o = ((y + top) * w + x) * 4; dot(d, w, x, y + top, y === PAY[1] || y === PAY[1] + PAY[3] - 1 || x === PAY[0] || x === PAY[0] + PAY[2] - 1 || d[o] !== RGB[3][0] ? 3 : 0); } }; };

const stop = opt("until", "phone"), end = at(stop);
if (end < 1) { console.error("no shot called " + stop + ": " + FILM.shots.map((s) => s.name).join(" ")); process.exit(2); }
app.frame(); const w = shot.width, h = shot.height, k = Math.floor(Math.min(1080 / w, 1920 / h));
/* what is shown, one after the other; and the bars of the song that go with it */
const plan = []; let song = null, swell = null;
if (short) {
  /* one errand, in twelve bars: 30 s. The music comes in quietly under the phone, is at its loudest in the race, stops for the three knocks,
     which are the first three notes of the tune, and goes out under the name */
  const half = BAR / 2, rows = 58 + Math.floor((h - 220) / 2) - UP;
  plan.push(piece("phone", half, 0.8, pressed(0.7, UP)), await played("bund", "", 25, 80, { sec: half, close: true }),
    await played("guomao", zh ? "真实城市，手绘街区" : "Real cities, drawn by hand", 20, 60, { low: true }), await played("huaqiang", zh ? "最后 30 秒，双倍" : "Last 30 seconds pay double", 91, 118, { low: true }),
    piece("race", 4 * BAR, 0), piece("knock", half, 0.6, (d, t) => { if (t > 0.35) write(d, w, zh ? "“你好，外卖到了”" : "\"Hello, delivery\"", rows + 112, 1, 3); }),
    /* no year and no news over this door: there is one of them, and nobody has been told of ten */
    piece("2022", 3 * half, 0, (d, t) => {
      for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) dot(d, w, x, y, 0);
      /* and when the bag changes hands, the two of them twice as large in the same window, from the knees up */
      if (t > 1.95) { const c = Buffer.from(d); for (let y = 0; y < 104; y++) for (let x = 0; x < w; x++) { const o = ((rows + 32 + (y >> 1)) * w + 64 + (x >> 1)) * 4; c.copy(d, ((rows + y) * w + x) * 4, o, o + 4); } }
    }), named(3 * BAR, w, h, true));
  song = [21, 22, 24, 25, 26, 27, 28, 41, 34]; swell = [0.5, 0.75, 0.9, 1, 1, 1, 1, 0.9, 0.95];
} else if (trailer) {
  const cap = zh ? ["真实城市，手绘街区", "一根拇指，抢单、抢路", "三个对手，各有脾气", "最后 30 秒，双倍"] : ["Real cities, drawn by hand", "One thumb. Grab the order", "Three rivals, three tempers", "Last 30 seconds pay double"];
  for (const s of FILM.shots.slice(0, at("road"))) plan.push(film(s.name));
  for (const [i, m, a, b] of [[0, "guomao", 20, 60], [1, "chunxi", 25, 65], [2, "bund", 40, 80], [3, "huaqiang", 91, 118]]) plan.push(await played(m, cap[i], a, b));
  const take = film("phone", 2 * BAR), draw = take.frame, press = pressed(4, 0); take.frame = (t) => { const d = draw(); press(d, t); return d; };
  plan.push(film("road"), film("to"), take, named(4 * BAR, w, h)); song = [...Array(37).keys()].concat([41, 42, 43]);
} else for (const s of FILM.shots.slice(0, end)) plan.push(film(s.name));
const secs = plan.reduce((a, p) => a + p.sec, 0), dir = mkdtempSync(join(tmpdir(), "courier-film-")), silent = join(dir, "v.mp4"), wav = opt("wav", join(dir, "a.wav"));
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(fps), "-i", "-",
  "-vf", `scale=${w * k}:${h * k}:flags=neighbor,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:0x1f2a14,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-preset", "medium", silent], { stdio: ["pipe", "inherit", "inherit"] });
/* two or more game frames a picture: the clock moves by exactly a 60th. The song is one piece, whatever is cut to it */
const step = Math.round(60 / fps);
let base = 0; heard.length = 0; put("notes", { notes: FILM.notes(0, song).map((n) => { const v = swell ? swell[Math.min(swell.length - 1, Math.floor(n[0] / BAR + 0.001))] : 1; return n.slice(0, 4).concat(n[4] * v); }), from: 0 });
for (const p of plan) {
  clock = base; p.start(); const n = Math.round((base + p.sec) * fps) - Math.round(base * fps); /* half a bar is not a whole number of pictures */
  for (let i = 0; i < n; i++) { clock = base + i / fps; for (let j = 0; j < step; j++) { app.frame(); clock += 1 / 60; } if (!ff.stdin.write(p.frame(i / fps))) await new Promise((r) => ff.stdin.once("drain", r)); }
  base += p.sec;
}
ff.stdin.end(); await new Promise((r) => ff.on("close", r));

/* the sound: the same chip, on a clock that does not have to wait */
const pw = await import("playwright"), browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ["--no-sandbox", "--headless", "--no-zygote"] } : {});
const page = await browser.newPage(); await page.addScriptTag({ content: readFileSync(join(ROOT, "runtime/chip.js"), "utf8") }); await page.addScriptTag({ content: readFileSync(join(ROOT, "registry/apps/courier-king/src/34-piano.js"), "utf8") });
const pcm = await page.evaluate(async ({ heard, secs, fade }) => {
  const C = window.LopdaChip, rate = 44100, ctx = new OfflineAudioContext(1, Math.ceil((secs + 0.5) * rate), rate), chip = C.create(ctx, ctx.destination, { offline: true }), errors = [];
  const vol = ctx.createGain(); vol.gain.setValueAtTime(0.8, 0); if (fade) { vol.gain.setValueAtTime(0.8, secs - fade); vol.gain.linearRampToValueAtTime(0, secs - 0.03); } vol.connect(ctx.destination); const room = PIANO.rig(ctx, vol);
  for (const e of heard) { if (e.kind === "notes") for (const n of e.a.notes) { const t = e.at + 0.06 - e.a.from; if (t + n[0] < secs) PIANO.strike(room, t, n); } if (e.kind === "hit" && e.at < secs) PIANO.noise(room, e.at, e.a); }
  const todo = heard.filter((e) => e.at < secs && e.kind !== "notes" && e.kind !== "hit").sort((a, b) => a.at - b.at); let last = 3; for (const e of todo) last = e.q = Math.max(last + 1, Math.floor(e.at * rate / 128));
  /* the context stops at every moment something was asked for, the ask is made, and it goes on */
  for (const e of todo) ctx.suspend(e.q * 128 / rate).then(() => {
    if (e.kind === "music") { const r = C.parse(e.a); if (r.error) errors.push(r.error); else { chip.play(r.song, { loop: false }); chip.pump(secs + 1); } }
    if (e.kind === "sfx") chip.sfx(C.sfxParams(e.a));
    if (e.kind === "ambience") { const a = C.ambienceParams(e.a[0], e.a[1]); chip.ambience(a.name, a.level); chip.pump(secs + 1); }
    ctx.resume();
  });
  const buf = await ctx.startRendering(); if (errors.length) throw new Error(errors.join("; "));
  const d = buf.getChannelData(0), out = new Int16Array(d.length); let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
  /* the loudest few moments are rounded off, so that they do not hold the rest down */
  for (let i = 0; i < d.length; i++) out[i] = Math.tanh(d[i] / 0.7) * 31000; let s = ""; const b = new Uint8Array(out.buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return { b: btoa(s), peak };
}, { heard, secs, fade: short ? 1.8 : 0 });
await browser.close();
const data = Buffer.from(pcm.b, "base64"), head = Buffer.alloc(44); head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(88200, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
writeFileSync(wav, Buffer.concat([head, data]));
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(secs), "-movflags", "+faststart", out], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });
console.log(`${out}: ${secs} s, ${heard.length} sounds, peak ${pcm.peak.toFixed(2)}`);
