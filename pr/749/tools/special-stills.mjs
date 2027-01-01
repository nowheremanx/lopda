// The pictures on the special projects pages, drawn by the apps' own code: no browser, no screenshots.
//
//   node tools/special-stills.mjs [--look]
//
// special/courier/art/<year>.png     the ten doors of 单王's film (registry/apps/courier-king/src/37-film.js), the picture alone:
//                                    the words over and under it are left out, so one set does for both languages
// special/courier/art/road.png       the same film's ring road at daybreak
// special/courier/art/cover.png      the game's cover art (src/05-cover.js), without its title
// special/floor-market/night-<lang>.png   the Night Market's street on a Saturday night, with the forum people who are out
// --look prints how large each file is. Run it again after a change to the film's doors or the street.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { boot } from "../tests/app-vm.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), LOOK = process.argv.includes("--look");
const PAL = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function chunk(type, data) {
  const b = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(b.length + 8); let c = 0xffffffff;
  for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8);
  out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4); return out;
}
/* four tones, two bits a pixel; k screen dots for each of the app's, so a browser that scales it keeps the edges clean */
function save(file, w, h, k, tone) {
  const row = Math.ceil(w * k / 4) + 1, raw = Buffer.alloc(row * h * k), head = Buffer.alloc(13);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) raw[y * row + 1 + (x >> 2)] |= tone(Math.floor(x / k), Math.floor(y / k)) << (6 - (x & 3) * 2);
  head.writeUInt32BE(w * k, 0); head.writeUInt32BE(h * k, 4); head[8] = 2; head[9] = 3;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", Buffer.from(PAL.flat())), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
  mkdirSync(dirname(join(ROOT, file)), { recursive: true }); writeFileSync(join(ROOT, file), png);
  if (LOOK) console.log(file, `${w * k} x ${h * k}`, png.length + " bytes");
}
/* a piece of a frame the app drew */
const piece = (img, x0, y0) => (x, y) => { const o = ((y + y0) * img.width + x + x0) * 4; return PAL.findIndex((c) => c[0] === img.data[o]); };
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
const pad = (o) => ({ lang: "zh", spec: "lopda/1", TONES: [], load: async () => null, save: async () => {}, remove() {}, on() {}, off() {}, isDown: () => false, guard() {}, exit() {}, setSchema() {}, sfx() {}, ambience() {}, music: { play() {}, stop() {} }, ...o });

/* ---- the film ---- */
{
  const store = { v: 4, day: 129, cash: 900, book: 48210, house: 6, goal: 13, wins: 61, year: 9, film: 1, gear: {}, sum: { from: 1, orders: 2380 } };
  let img = null; const app = boot(join(ROOT, "registry/apps/courier-king/index.html"), { seed: 7, now: 1.8e12, pad: pad({ load: async () => store }), stage: { w: 360, h: 640 }, onPut: (i) => { img = i; } });
  for (let i = 0; i < 30; i++) { app.frame(); await settle(); }
  app.ctx.get("titleDown")(); app.ctx.get("goHome")(); app.frame();
  const FILM = app.ctx.get("FILM"), S = app.ctx.get("S"); Object.assign(app.ctx.get("PIANO"), { ready: () => true, tick() {}, stop() {}, sleep() {}, play() {}, hit: () => true });
  app.ctx.get("film")(false);
  const shot = (name, t) => { FILM.begin(FILM.shots.findIndex((s) => s.name === name), false); for (let i = 0; i < t * 60; i++) app.frame(); };
  const left = () => (img.width - 160) >> 1, top = () => Math.round((img.height - 220) / 2);
  /* the moment of each door: the bag changes hands, or is about to */
  const WHEN = { 2017: 2.45, 2018: 1.9, 2019: 2.45, 2020: 5.6, 2021: 3.4, 2022: 1.9, 2023: 3.2, 2024: 2.45, 2025: 2.45, 2026: 2.45 };
  for (const y in WHEN) { shot(y, WHEN[y]); save(`special/courier/art/${y}.png`, 160, 104, 4, piece(img, left(), top() + 58)); }
  shot("road", 1.6); save("special/courier/art/road.png", 160, 148, 4, piece(img, left(), top() + 14));
  const C = app.ctx.get("COVER"), raw = Buffer.from(C.data, "base64");
  save("special/courier/art/cover.png", C.w, C.h, 3, (x, y) => raw[(y * C.w + x) >> 2] >> ((y * C.w + x) % 4) * 2 & 3);
}

/* ---- the street: in front of a food stall, with whoever is out that night ---- */
for (const lang of ["zh", "en"]) {
  const press = [], release = []; let img = null;
  const roster = createRequire(import.meta.url)("../runtime/roster.js").forApp(JSON.parse(readFileSync(join(ROOT, "registry/roster.json"), "utf8")), "night-market");
  const app = boot(join(ROOT, "registry/apps/night-market/index.html"), { seed: 5, now: Date.UTC(2026, 4, 9, 20, 30), stage: { w: 360, h: 640 }, onPut: (i) => { img = i; },
    pad: pad({ lang, roster, on: (k, f) => (k === "press" ? press : release).push(f), load: async () => ({ v: 1, night: 1, tips: {} }) }) });
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await settle(); } };
  await run(20); press.forEach((f) => f("a")); await run(2); release.forEach((f) => f("a")); await run(300);
  const NM = app.ctx.get("NM"); NM.S.coins = 20;
  /* a walk along both rows, a second and a half at each stop: the street moves on, and the last stop is the picture */
  for (const [row, x] of [[0, 40], [0, 100], [0, 160], [0, 230], [0, 300], [0, 360], [0, 420], [0, 480], [1, 40], [1, 100], [1, 160], [1, 230], [1, 300]]) { const p = NM.streetState().p; p.x = x; p.y = NM.WALK[row].y + 14; await run(90); }
  save(`special/floor-market/night-${lang}.png`, 160, 120, 4, piece(img, 0, 88));
}
