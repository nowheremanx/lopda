// The film at the end of 单王 / Courier (registry/apps/courier-king/src/37-film.js) as a video with its own sound: the game's own
// code draws every frame against a manual clock, and the runtime's sound chip renders what it asked for, sample for sample, so
// nothing drops or stutters however slow the machine is.
//
//   node tools/courier-film.mjs <out.mp4> [--lang=zh|en] [--until=home] [--orders=2380] [--fps=30] [--wav=<file>]
//
// --until stops before the shot of that name (home keeps the ending to itself: for a public cut). 1080 x 1920; the numbers in the
// account are an example. Needs ffmpeg, and Playwright for the sound (npm i --no-save playwright && npx playwright install chromium).
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { boot } from "../tests/app-vm.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), out = args.find((a) => !a.startsWith("--"));
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
if (!out) { console.error("usage: courier-film.mjs <out.mp4> [--lang=zh|en] [--until=<shot>] [--orders=N] [--fps=30]"); process.exit(2); }
const lang = opt("lang", "zh"), fps = +opt("fps", 30), orders = +opt("orders", 2380);

let clock = 0; const heard = [], put = (kind, a) => heard.push({ at: clock, kind, a });
const save = { v: 4, day: 129, cash: 900, book: 48210, house: 6, goal: 13, wins: 61, year: 9, film: 1, gear: {}, sum: { from: 1, orders, km: orders * 4.3, earned: orders * 16.4, cut: orders * 0.98, crashes: 143, doctor: 1430 } };
const pad = { lang, TONES: [], spec: "lopda/1", load: async () => save, save: async () => {}, on() {}, off() {}, isDown: () => false, guard() {}, exit() {},
  sfx: (o) => { if (typeof o === "object") put("sfx", o); }, ambience: (n, l) => put("ambience", [n, l]), music: { play: (s) => put("music", s), stop: () => put("stop") } };
let shot = null;
const app = boot(join(ROOT, "registry/apps/courier-king/index.html"), { seed: 7, now: 1.8e12, pad, stage: { w: 360, h: 640 }, onPut: (img) => { shot = img; } });
for (let i = 0; i < 30; i++) { app.frame(); await new Promise((r) => setImmediate(r)); }
app.ctx.get("titleDown")(); const S = () => app.ctx.get("S"), FILM = app.ctx.get("FILM"); app.ctx.get("goHome")(); app.frame(); heard.length = 0;
app.ctx.get("film")(false);
const stop = opt("until", "phone"), end = FILM.shots.findIndex((s) => s.name === stop);
if (end < 1) { console.error("no shot called " + stop + ": " + FILM.shots.map((s) => s.name).join(" ")); process.exit(2); }
const secs = FILM.shots[end].bar * FILM.BAR, dir = mkdtempSync(join(tmpdir(), "courier-film-")), silent = join(dir, "v.mp4"), wav = opt("wav", join(dir, "a.wav"));
app.frame(); const w = shot.width, h = shot.height, k = Math.floor(Math.min(1080 / w, 1920 / h));
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(fps), "-i", "-",
  "-vf", `scale=${w * k}:${h * k}:flags=neighbor,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:0x1f2a14,format=yuv420p`, "-c:v", "libx264", "-crf", "14", "-preset", "medium", silent], { stdio: ["pipe", "inherit", "inherit"] });
/* two or more game frames a picture: the clock moves by exactly a 60th */
const step = Math.round(60 / fps);
for (let i = 0; i < secs * fps; i++) { for (let j = 0; j < step; j++) { app.frame(); clock += 1 / 60; } if (S().film.i >= end) break; if (!ff.stdin.write(Buffer.from(shot.data))) await new Promise((r) => ff.stdin.once("drain", r)); }
ff.stdin.end(); await new Promise((r) => ff.on("close", r));

/* the sound: the same chip, on a clock that does not have to wait */
const pw = await import("playwright"), browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ["--no-sandbox", "--headless", "--no-zygote"] } : {});
const page = await browser.newPage(); await page.addScriptTag({ content: readFileSync(join(ROOT, "runtime/chip.js"), "utf8") });
const pcm = await page.evaluate(async ({ heard, secs }) => {
  const C = window.LopdaChip, rate = 44100, ctx = new OfflineAudioContext(1, Math.ceil((secs + 0.5) * rate), rate), chip = C.create(ctx, ctx.destination, { offline: true }), errors = [];
  const todo = heard.filter((e) => e.at < secs); let last = 3; for (const e of todo) last = e.q = Math.max(last + 1, Math.floor(e.at * rate / 128));
  /* the context stops at every moment something was asked for, the ask is made, and it goes on */
  for (const e of todo) ctx.suspend(e.q * 128 / rate).then(() => {
    if (e.kind === "music") { const r = C.parse(e.a); if (r.error) errors.push(r.error); else { chip.play(r.song, { loop: false }); chip.pump(secs + 1); } }
    if (e.kind === "sfx") chip.sfx(C.sfxParams(e.a));
    if (e.kind === "ambience") { const a = C.ambienceParams(e.a[0], e.a[1]); chip.ambience(a.name, a.level); chip.pump(secs + 1); }
    ctx.resume();
  });
  const buf = await ctx.startRendering(); if (errors.length) throw new Error(errors.join("; "));
  const d = buf.getChannelData(0), out = new Int16Array(d.length); let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < d.length; i++) out[i] = d[i] / Math.max(peak, 0.01) * 29000; let s = ""; const b = new Uint8Array(out.buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return { b: btoa(s), peak };
}, { heard, secs });
await browser.close();
const data = Buffer.from(pcm.b, "base64"), head = Buffer.alloc(44); head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(88200, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
writeFileSync(wav, Buffer.concat([head, data]));
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(secs), "-movflags", "+faststart", out], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });
console.log(`${out}: ${secs} s, ${heard.length} sounds, peak ${pcm.peak.toFixed(2)}`);
