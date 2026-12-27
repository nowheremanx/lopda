// The gallery's built-ins: their short films and covers, cut out of the clips tools/launch-video.mjs records, and their
// home-screen icons. Needs ffmpeg on the PATH, and Playwright for the icons.
//
//   node tools/launch-video.mjs record <work> --lang=en --only=camera,pet,studio,reader,tuner,cardbox,theater
//   node tools/launch-video.mjs record <work> --lang=zh --only=camera,pet,studio,reader,tuner,cardbox,theater
//   node tools/gallery-builtins.mjs <work> [--only=<id>,<id>]
//
// For each entry of LOPDA_GALLERY_BUILTINS in gallery/gallery.js: the part [from, from + len] of
// <work>/clips-<lang>/<clip>.mp4, cropped to the LCD (launch-video writes where it was into <clip>.json), becomes
// gallery/media/builtin/<id>/<lang>.mp4, and the frame at "cover" becomes <lang>-1.png. Both languages.
// The icons, as the home screen draws them, go into gallery/builtin-icons.js.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, normalize, resolve, dirname, delimiter } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const WORK = args[0] && !args[0].startsWith("--") ? resolve(args[0]) : null;
if (!WORK) { console.error("usage: gallery-builtins.mjs <launch-video work dir> [--only=<id>,...]"); process.exit(2); }
const ONLY = ((args.find((a) => a.startsWith("--only=")) || "").slice(7)).split(",").filter(Boolean);
const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: "inherit" });

const box = { window: {} };
vm.runInNewContext(await readFile(join(ROOT, "gallery/gallery.js"), "utf8"), box);
const ALL = box.window.LOPDA_GALLERY_BUILTINS || [];
const list = ALL.filter((e) => !ONLY.length || ONLY.includes(e.id));

for (const e of list) for (const lang of ["en", "zh"]) {
  const mp4 = join(WORK, "clips-" + lang, e.clip + ".mp4"), info = join(WORK, "clips-" + lang, e.clip + ".json");
  if (!existsSync(mp4) || !existsSync(info)) { console.log(`skip ${e.id} ${lang}: no ${e.clip} clip`); continue; }
  const { lcd, dpr } = JSON.parse(await readFile(info, "utf8"));
  /* whole device pixels, even sizes for yuv420p */
  const even = (v) => Math.round(v * dpr / 2) * 2, crop = `crop=${even(lcd.w)}:${even(lcd.h)}:${even(lcd.x)}:${even(lcd.y)}`;
  const out = join(ROOT, "gallery/media/builtin", e.id); await mkdir(out, { recursive: true });
  ff("-ss", String(e.from), "-t", String(e.len), "-i", mp4, "-vf", crop + ",fps=30,format=yuv420p",
    "-c:v", "libx264", "-crf", "30", "-preset", "slow", "-tune", "animation", "-movflags", "+faststart", "-an", join(out, lang + ".mp4"));
  /* the cover in a palette of its own: the LCD is four tones (the clip's compression adds a few more), so a small palette
     keeps it sharp at a fraction of the size; "colors" raises it for the darkroom's colour print */
  ff("-ss", String(e.cover), "-i", mp4, "-vf", `${crop},split[a][b];[a]palettegen=max_colors=${e.colors || 32}:stats_mode=single[p];[b][p]paletteuse=dither=none`,
    "-frames:v", "1", join(out, lang + "-1.png"));
  console.log(`${e.id} ${lang}`);
}

/* the icons: each built-in's own, from a running handheld (LP.builtins; a function draws the pet's as it is now) */
async function loadPlaywright() {
  try { return await import("playwright"); } catch {}
  const dirs = (process.env.NODE_PATH || "").split(delimiter).filter(Boolean).concat(join(dirname(dirname(process.execPath)), "lib", "node_modules"));
  for (const d of dirs) { try { return createRequire(join(d, "x.js"))("playwright"); } catch {} }
  return null;
}
const pw = await loadPlaywright();
if (!pw) { console.log("no Playwright: icons not written"); process.exit(0); }
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
  try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await pw.chromium.launch();
const p = await browser.newPage();
await p.route("https://**", (r) => r.fulfill({ status: 404, body: "" }));
await p.goto(`http://127.0.0.1:${server.address().port}/runtime/`, { waitUntil: "load" });
await p.waitForFunction(() => window.LP && LP.builtins && LP.builtins.length > 5);
const icons = await p.evaluate((ids) => {
  const out = {};
  /* the camera and the darkroom share a card: the darkroom's icon stands for both */
  for (const b of LP.builtins) if (ids.includes(b.id)) { try { const r = typeof b.icon === "function" ? b.icon() : b.icon; if (Array.isArray(r)) out[b.id] = r; } catch (e) {} }
  return out;
}, ALL.map((e) => e.id));
await browser.close(); server.close();
const ids = ALL.map((e) => e.id).filter((id) => icons[id]);
await writeFile(join(ROOT, "gallery/builtin-icons.js"), "/* Generated by tools/gallery-builtins.mjs: the built-ins' 16 x 16 home-screen icons (0-3 the four tones, . none). */\n" +
  "window.LOPDA_GALLERY_BUILTIN_ICONS = {\n" + ids.map((id) => "  " + JSON.stringify(id) + ": " + JSON.stringify(icons[id])).join(",\n") + "\n};\n");
console.log("icons:", ids.join(" "));
