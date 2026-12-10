// The README's moving hero: readme-hero.png with a short tour playing on the handheld's screen at its left (the home
// screen, a store game, Tape4, a roll developed in colour, the pet), the eight covers beside it staying still.
// Needs ffmpeg on the PATH, and the clips of tools/launch-video.mjs:
//
//   node tools/launch-video.mjs record <work> --lang=en --only=boot,camera,pet,studio,app:fake-yu
//   node tools/launch-video.mjs record <work> --lang=zh --only=boot,camera,pet,studio,app:zhenyao-tower
//   node tools/readme-hero-gif.mjs <work>
//
// Writes docs/images/readme-hero.gif and docs/images/zh/readme-hero.gif (about 1.5 and 1.1 MB). The still PNGs stay:
// the landing page's link preview uses them. The game differs by language because Pagoda's text is Chinese only.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WORK = process.argv[2] ? resolve(process.argv[2]) : null;
if (!WORK) { console.error("usage: readme-hero-gif.mjs <launch-video work dir>"); process.exit(2); }
/* the handheld's place in readme-hero.png (tools/readme-shots.mjs: pad 40, 351 x 760, centred in 844) */
const PHONE = { x: 40, y: 42, w: 351, h: 760 };
/* [clip, from, seconds]: about thirteen seconds in all */
const TOUR = (game) => [["boot", 1.4, 1.6], [game, 0.8, 2.8], ["studio", 0.3, 2.4], ["darkroom", 3.6, 4], ["pet", 0.5, 2.2]];
for (const [lang, game, dir] of [["en", "app-fake-yu", "docs/images"], ["zh", "app-zhenyao-tower", "docs/images/zh"]]) {
  const parts = TOUR(game), clips = join(WORK, "clips-" + lang);
  const missing = parts.map(([c]) => join(clips, c + ".mp4")).filter((f) => !existsSync(f));
  if (missing.length) { console.log("skip", lang + ": no", missing.join(", ")); continue; }
  const inputs = ["-loop", "1", "-i", join(ROOT, dir, "readme-hero.png")];
  for (const [c, from, len] of parts) inputs.push("-ss", String(from), "-t", String(len), "-i", join(clips, c + ".mp4"));
  /* only the screen moves: a palette from what changes, and each frame stores only the rectangle that changed */
  const filter = parts.map((_, i) => `[${i + 1}:v]`).join("") + `concat=n=${parts.length}:v=1,fps=10,scale=${PHONE.w}:${PHONE.h}:flags=lanczos[t];` +
    `[0:v][t]overlay=${PHONE.x}:${PHONE.y}:shortest=1,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];` +
    `[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
  execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, join(ROOT, dir, "readme-hero.gif")], { stdio: "inherit" });
  console.log("wrote", join(dir, "readme-hero.gif"));
}
