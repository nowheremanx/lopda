#!/usr/bin/env node
// Builds the Theater's sample story, runtime/samples/theater-demo.lostory (docs/design/theater.md, decisions.md section 115):
// 雨站 / Rain Station, the store app registry/apps/rain-station told again as Ink. The two Ink sources in tools/theater-demo/
// are compiled with the runtime's own inkjs; the pictures are drawn by the app's own src/scenes.js (run in Node through
// tests/app-vm.mjs), 160 x 90 in the four tones, which the theater shows pixel for pixel at twice the size; its sounds and
// its end song go in as chip files (.mml). All of it is packed as a stored zip with runtime/zip.js. Everything in it is ours
// and MIT. Node 20+, no dependencies.
//   node tools/make-theater-demo.mjs            writes the file
//   node tools/make-theater-demo.mjs --check    exits 1 if the file in the repo differs from a fresh build
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { boot } from "../tests/app-vm.mjs";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "runtime/samples/theater-demo.lostory");
const SRC = join(ROOT, "tools/theater-demo");
const APP = join(ROOT, "registry/apps/rain-station/index.html");

function load(rel, name) {
  const ctx = { console };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(join(ROOT, rel), "utf8"), ctx, { filename: rel });
  return ctx[name];
}
const ink = load("runtime/vendor/inkjs/ink-full.js", "inkjs");
const neg = load("runtime/negative.js", "LopdaNegative");
const zipCtx = { console }; zipCtx.window = zipCtx; vm.createContext(zipCtx);
vm.runInContext(readFileSync(join(ROOT, "runtime/zip.js"), "utf8"), zipCtx);
const Z = zipCtx.LopdaZip;

export function compile(src, name) {
  const c = new ink.Compiler(src);
  let s = null;
  try { s = c.Compile(); } catch (e) { if (!c.errors.length) throw e; }
  if (!s || c.errors.length) throw new Error(name + ": " + c.errors.join("\n"));
  return s.ToJson();
}

/* Every picture the story shows: the app's scene and what the story put in it (src/story.js `at` and `stage`). Open-air
   scenes are drawn dry, because the theater lays its own moving rain over them ("# weather: rain 3"); indoors the rain
   stays painted in the windows. The window's `slide` is how far the platform has slid away once the train moves. */
const PICS = {
  "outside": ["outside", { rain: 0 }],
  "waiting-1": ["waiting", { dad: "bench", board: true, rain: 2 }],
  "waiting-2": ["waiting", { dad: "bench", board: true, muffle: true, rain: 2 }],
  "waiting-3": ["waiting", { dad: "window", board: true, muffle: true, rain: 2 }],
  "waiting-4": ["waiting", { dad: "crouch", board: true, muffle: true, rain: 2 }],
  "waiting-5": ["waiting", { dad: "stand", board: true, rain: 2 }],
  "waiting-6": ["waiting", { dad: "out", board: true, rain: 2 }],
  "waiting-7": ["waiting", { dad: "out", board: true, zhou: "near", rain: 2 }],
  "waiting-8": ["waiting", { dad: "wet", board: true, zhou: "near", rain: 2 }],
  "waiting-9": ["waiting", { dad: "wet", board: true, zhou: "window", rain: 2 }],
  "platform-1": ["platform", { dad: 2, train: "none", rain: 0 }],
  "platform-2": ["platform", { dad: 1.9, train: "none", rain: 0 }],
  "platform-3": ["platform", { dad: 1.9, train: "light", rain: 0 }],
  "platform-4": ["platform", { dad: 1.9, train: "pass", rain: 0 }],
  "platform-5": ["platform", { dad: 1.9, train: "stop", rain: 0 }],
  "platform-6": ["platform", { dad: 3, train: "stop", rain: 0 }],
  "platform-7": ["platform", { dad: 3, train: "stop", guard: true, rain: 0 }],
  "platform-8": ["platform", { dad: "in", train: "stop", guard: true, rain: 0 }],
  "window-1": ["window", { dad: true, rain: 2 }],
  "window-2": ["window", { dad: true, open: true, rain: 2 }],
  "window-3": ["window", { dad: true, open: true, go: true, rain: 2, slide: 30 }],
  "window-4": ["window", { dad: true, go: true, rain: 2, slide: 30 }],
  "window-5": ["window", { dad: true, open: true, go: true, rain: 2, slide: 56 }],
  "window-6": ["window", { dad: true, go: true, rain: 2, slide: 56 }],
  "berth-1": ["berth", { rain: 1 }],
  "berth-2": ["berth", { phone: true, rain: 1 }],
  "berth-3": ["berth", { rain: 0 }]
};
const PAD_STUB = (lang) => ({
  lang, load: () => Promise.resolve(null), save() {}, remove() {}, on() {}, off() {}, sfx() {}, guard() {},
  music: { play() {}, stop() {} }, ambience() {}, isDown: () => false
});
/* the app, booted in Node in one language; its scenes draw into the game's own surface, the top 88 rows of its 160 x 144 */
function app(lang) {
  const ctx = boot(APP, { pad: PAD_STUB(lang) }).ctx;
  return { game: ctx.get("game"), SCENES: ctx.get("SCENES"), TRAIN_AT: ctx.get("TRAIN_AT"), SOUNDS: ctx.get("SOUNDS"),
    END_SONG: ctx.get("END_SONG"), PIC_H: ctx.get("PIC_H") };
}
/* one picture: 160 x 88 from the app, a row more of its own edge above and below, so 160 x 90, half the stage's 320 x 180 */
function draw(a, scene, st) {
  const g = a.game.g, live = { train: st.train ? a.TRAIN_AT[st.train] : -200, dad: typeof st.dad === "number" ? st.dad : null, moving: false, slide: st.slide || 0 };
  a.game.time = 0.37;   /* a fixed moment: the rain streaks and the tune's notes always land in the same place */
  g.clip(); g.origin(0, 0); g.clear(g.PAPER);
  a.SCENES[scene](g, st, live);
  const W = 160, H = 90, t = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = g.get(x, Math.max(0, Math.min(a.PIC_H - 1, y - 1)));
  return { w: W, h: H, t };
}
/* a 2-bit palette PNG in the four tones: what the theater keeps pixel for pixel */
const TONES = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
function png(p) {
  const stride = Math.ceil(p.w / 4), raw = Buffer.alloc((stride + 1) * p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) raw[y * (stride + 1) + 1 + (x >> 2)] |= p.t[y * p.w + x] << (6 - 2 * (x & 3));
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, "latin1"); data.copy(out, 8);
    out.writeUInt32BE(neg.crc32(out, 4, 8 + data.length) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(p.w, 0); ihdr.writeUInt32BE(p.h, 4); ihdr[8] = 2; ihdr[9] = 3; /* 2 bits, palette */
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("PLTE", Buffer.from(TONES.flat())),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const json = (o) => JSON.stringify(o, null, 1) + "\n";

export function build() {
  const zh = readFileSync(join(SRC, "story.zh.ink"), "utf8"), en = readFileSync(join(SRC, "story.en.ink"), "utf8");
  const a = { zh: app("zh"), en: app("en") };
  const t = new Date(2026, 11, 20, 12, 0, 0).getTime();
  const files = [
    ["story.zh.json", compile(zh, "story.zh.ink")], ["story.en.json", compile(en, "story.en.ink")],
    ["story.zh.ink", zh], ["story.en.ink", en]
  ];
  for (const [name, [scene, st]] of Object.entries(PICS)) {
    /* the station's sign is in words: one picture a language */
    if (scene === "outside") for (const l of ["zh", "en"]) files.push(["pics/" + name + "." + l + ".png", png(draw(a[l], scene, st))]);
    else files.push(["pics/" + name + ".png", png(draw(a.zh, scene, st))]);
  }
  for (const [k, v] of Object.entries(a.zh.SOUNDS)) files.push(["sounds/" + k + ".mml", json(v)]);
  files.push(["music/pillar.mml", json(Object.assign({}, a.zh.END_SONG, { loop: false }))]);
  const entries = files.map(([name, data]) => ({ name, data: typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data), time: t }));
  return Z.write(entries, neg.crc32);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const out = build();
  if (process.argv.includes("--check")) {
    const now = readFileSync(OUT);
    if (Buffer.compare(Buffer.from(out), now)) { console.error("runtime/samples/theater-demo.lostory is not a fresh build"); process.exit(1); }
    console.log("ok");
  } else { writeFileSync(OUT, out); console.log("wrote", OUT, out.length, "bytes"); }
}
