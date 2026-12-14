// course-atlas: one contact sheet per lesson of a lo-course app, every screen the course walk reaches (teach cards,
// the board, every line, a wrong key, the drill, the photo card), at the smallest stage and a tall phone side by
// side, so a person reviews content and pictures, not layout. Problems the fit guard found are listed in red under
// the screen they were on. The sheets are for review only: never commit them.
//   node tools/course-atlas.mjs <app-id> [--out=dir] [--lang=en|zh] [--only=u0-1,u4-2] [--stages=331x359,346x650]
// Needs Playwright (as tests/course-fit.test.mjs does).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChromium } from "../tests/helpers.mjs";
import { serveRepo, walkApp } from "../tests/course-walk.mjs";

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
  const [k, v] = a.slice(2).split("="); return [k, v === undefined ? true : v];
}));
const id = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!id) { console.error("usage: node tools/course-atlas.mjs <app-id> [--out=dir] [--lang=en|zh] [--only=u0-1,...]"); process.exit(2); }
const HOOKS = { "english-travel": "__et", "chinese-travel": "__ct", "french-travel": "__ft", "japanese-travel": "__jt" };
const app = { id, hook: args.hook || HOOKS[id] || "__et" };
const lang = args.lang || "en";
const out = resolve(args.out || join("tmp-atlas", id + "-" + lang));
const only = args.only ? String(args.only).split(",") : null;
const stages = String(args.stages || "331x359,346x650").split(",").map((s) => s.split("x").map(Number));
mkdirSync(out, { recursive: true });

const pw = await import("playwright");
const srv = await serveRepo();
const browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
try {
  /* lesson id -> stage -> [{where, url, problems}] */
  const sheets = new Map(), problems = [];
  for (const [w, h] of stages) {
    const { res, errors } = await walkApp(browser, srv.base, app, w, h, lang, { shots: true, only, scale: 2 });
    if (errors.length) problems.push(`${w}x${h}: page errors: ${errors.join(" | ")}`);
    if (res.log.length) problems.push(`${w}x${h}: walk: ${res.log.join(" | ")}`);
    const say = (pr) => `"${pr.s}" ` + (pr.hidden ? "under a " + pr.hidden : pr.lost ? (pr.lost === "clip" ? "cut short" : pr.lost === "no room" ? "left out" : pr.lost) : "leaves its box by " + pr.over + " px");
    for (const pr of res.problems) problems.push(`${w}x${h} ${pr.where}: ${say(pr)}`);
    res.shots.forEach((s, si) => {
      const m = /^lesson (\S+)/.exec(s.where), key = m ? m[1] : "_screens";
      if (!sheets.has(key)) sheets.set(key, new Map());
      const byStage = sheets.get(key), sk = w + "x" + h;
      if (!byStage.has(sk)) byStage.set(sk, []);
      byStage.get(sk).push({ where: s.where, url: s.url, bad: [...new Set(res.problems.filter((p) => p.shot === si).map(say))] });
    });
  }
  /* every screen with a problem on one sheet of its own, to look at first */
  const flagged = new Map();
  for (const [lesson, byStage] of sheets) for (const [sk, list] of byStage) for (const sh of list) if (sh.bad.length) {
    if (!flagged.has(sk)) flagged.set(sk, []);
    flagged.get(sk).push(Object.assign({}, sh, { where: lesson + " " + sh.where }));
  }
  if (flagged.size) sheets.set("_problems", flagged);
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
  for (const [lesson, byStage] of sheets) {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    let html = `<!doctype html><meta charset="utf-8"><style>body{margin:12px;background:#ddd;font:12px sans-serif}
      h1{font-size:18px;margin:4px 0}h2{font-size:14px;margin:10px 0 4px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}
      figure{margin:0;width:var(--w)}img{width:var(--w);display:block;border:1px solid #999}figcaption{font-size:10px;color:#333;word-break:break-all}
      .bad{color:#c00}</style><h1>${esc(id)} ${esc(lesson)} (${esc(lang)})</h1>`;
    for (const [sk, list] of byStage) {
      const cw = Number(sk.split("x")[0]) > 340 ? 180 : 165;
      html += `<h2>${sk}: ${list.length} screens</h2><div class="row" style="--w:${cw}px">`;
      for (const s of list) {
        html += `<figure><img src="${s.url}"><figcaption>${esc(s.where.replace(/^lesson \S+ /, ""))}` +
          (s.bad.length ? `<div class="bad">${s.bad.map(esc).join("<br>")}</div>` : "") + "</figcaption></figure>";
      }
      html += "</div>";
    }
    await page.setContent(html);
    await page.evaluate(() => Promise.all(Array.from(document.images).map((i) => i.decode())));
    const file = join(out, `${lesson}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
  writeFileSync(join(out, "problems.txt"), problems.join("\n") + "\n");
  console.log(problems.length ? `${problems.length} problems, see ${join(out, "problems.txt")}` : "no fit problems");
} finally {
  await browser.close();
  srv.close();
}
