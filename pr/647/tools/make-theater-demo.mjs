#!/usr/bin/env node
// Builds the Theater's sample story, runtime/samples/theater-demo.lostory (docs/design/theater.md, decisions.md section 115):
// the two Ink sources in tools/theater-demo/ compiled with the runtime's own inkjs, the pictures drawn here in code, and all
// of it packed as a stored zip with runtime/zip.js. Everything in it is ours and MIT. Node 20+, no dependencies.
//   node tools/make-theater-demo.mjs            writes the file
//   node tools/make-theater-demo.mjs --check    exits 1 if the file in the repo differs from a fresh build
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "runtime/samples/theater-demo.lostory");
const SRC = join(ROOT, "tools/theater-demo");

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

/* ---------- pictures: grey pixels with alpha, drawn with a few shapes ---------- */
function canvas(w, h, fill) {
  const px = new Uint8Array(w * h * 2);
  for (let i = 0; i < w * h; i++) { px[i * 2] = fill == null ? 0 : fill; px[i * 2 + 1] = fill == null ? 0 : 255; }
  return { w, h, px };
}
function set(c, x, y, g, a = 255) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  c.px[(y * c.w + x) * 2] = g; c.px[(y * c.w + x) * 2 + 1] = a;
}
function rect(c, x, y, w, h, g) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(c, x + i, y + j, g); }
function ellipse(c, cx, cy, rx, ry, g) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) set(c, cx + x, cy + y, g);
}
function png(c) {
  const raw = Buffer.alloc((c.w * 2 + 1) * c.h);
  for (let y = 0; y < c.h; y++) { raw[y * (c.w * 2 + 1)] = 0; Buffer.from(c.px.buffer, y * c.w * 2, c.w * 2).copy(raw, y * (c.w * 2 + 1) + 1); }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, "latin1"); data.copy(out, 8);
    out.writeUInt32BE(neg.crc32(out, 4, 8 + data.length) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.w, 0); ihdr.writeUInt32BE(c.h, 4); ihdr[8] = 8; ihdr[9] = 4; /* grey + alpha */
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
/* a seeded random, so every build is the same file */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* the stop at night: sky, far houses with a few windows lit, a lamp, the stop's sign and shelter, wet road */
function stop() {
  const W = 320, H = 180, c = canvas(W, H, 0), r = rng(7);
  for (let y = 0; y < 120; y++) rect(c, 0, y, W, 1, 18 + Math.round(y * 0.45));
  for (let x = 0; x < W; ) {
    const w = 24 + Math.floor(r() * 30), h = 30 + Math.floor(r() * 40);
    rect(c, x, 120 - h, w - 2, h, 30);
    for (let wy = 120 - h + 6; wy < 114; wy += 10) for (let wx = x + 4; wx < x + w - 8; wx += 8) if (r() < 0.18) rect(c, wx, wy, 4, 5, 200);
    x += w;
  }
  for (let y = 120; y < H; y++) rect(c, 0, y, W, 1, 50 + Math.round((y - 120) * 0.6));
  for (let i = 0; i < 40; i++) rect(c, Math.floor(r() * W), 124 + Math.floor(r() * 50), 6 + Math.floor(r() * 20), 1, 110);
  /* the lamp and its light on the road */
  rect(c, 236, 40, 3, 92, 20); rect(c, 226, 38, 22, 4, 20); ellipse(c, 230, 44, 6, 3, 245);
  for (let y = 46; y < 132; y++) { const half = Math.round((y - 46) * 0.35); for (let x = 230 - half; x <= 230 + half; x++) if ((x + y) % 3 === 0) set(c, x, y, 170); }
  ellipse(c, 232, 150, 34, 8, 150);
  /* the shelter */
  rect(c, 60, 70, 90, 5, 15); rect(c, 64, 75, 3, 58, 15); rect(c, 143, 75, 3, 58, 15); rect(c, 72, 112, 64, 4, 25);
  rect(c, 70, 78, 40, 26, 120); rect(c, 72, 80, 36, 22, 90);
  /* the sign */
  rect(c, 170, 62, 3, 70, 20); ellipse(c, 171, 58, 11, 11, 230); ellipse(c, 171, 58, 7, 7, 40);
  return c;
}
/* inside the bus: seats, poles, windows with streaks and lights going by */
function bus() {
  const W = 320, H = 180, c = canvas(W, H, 70), r = rng(11);
  rect(c, 0, 0, W, 14, 40); rect(c, 0, 14, W, 2, 230);
  for (let i = 0; i < 4; i++) {
    const x = 10 + i * 78;
    rect(c, x, 30, 66, 60, 25);
    for (let k = 0; k < 6; k++) { const sx = x + 4 + Math.floor(r() * 58), sy = 34 + Math.floor(r() * 30); for (let j = 0; j < 14; j++) set(c, sx - Math.floor(j / 3), sy + j, 120); }
    for (let k = 0; k < 3; k++) ellipse(c, x + 8 + Math.floor(r() * 50), 40 + Math.floor(r() * 40), 2 + Math.floor(r() * 3), 1, 220);
    rect(c, x, 90, 66, 3, 160);
  }
  rect(c, 0, 96, W, 84, 95);
  for (let i = 0; i < 4; i++) { const x = 20 + i * 80; rect(c, x, 108, 44, 30, 45); rect(c, x, 98, 44, 12, 55); rect(c, x + 44, 100, 4, 80, 200); }
  rect(c, 0, 160, W, 20, 60);
  return c;
}
/* the driver: a figure from the chest up, a cap, on a clear ground */
function driver() {
  const W = 70, H = 110, c = canvas(W, H, null);
  ellipse(c, 35, 104, 34, 34, 60);             /* shoulders */
  rect(c, 0, 104, W, 6, 60);
  rect(c, 29, 56, 12, 14, 175);                /* neck */
  ellipse(c, 35, 44, 16, 19, 195);             /* face */
  rect(c, 19, 22, 32, 10, 35); rect(c, 15, 31, 40, 4, 35);   /* cap */
  rect(c, 27, 42, 5, 2, 40); rect(c, 39, 42, 5, 2, 40);       /* eyes */
  rect(c, 30, 54, 10, 2, 110);                 /* mouth */
  rect(c, 33, 80, 4, 30, 220);                 /* shirt */
  rect(c, 12, 84, 10, 4, 220);                 /* badge */
  return c;
}

/* drawn small, stored at twice the size: the stage's figures stand up to 200 x 172 */
function twice(c) {
  const o = canvas(c.w * 2, c.h * 2, null);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const i = ((y >> 1) * c.w + (x >> 1)) * 2; set(o, x, y, c.px[i], c.px[i + 1]); }
  return o;
}

export function build() {
  const zh = readFileSync(join(SRC, "story.zh.ink"), "utf8"), en = readFileSync(join(SRC, "story.en.ink"), "utf8");
  const fig = png(twice(driver()));
  const t = new Date(2026, 11, 20, 12, 0, 0).getTime();
  const files = [
    ["story.zh.json", compile(zh, "story.zh.ink")], ["story.en.json", compile(en, "story.en.ink")],
    ["story.zh.ink", zh], ["story.en.ink", en],
    ["pics/stop.png", png(stop())], ["pics/bus.png", png(bus())],
    ["cast/司机.png", fig], ["cast/Driver.png", fig]
  ];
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
