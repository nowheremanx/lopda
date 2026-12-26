set -x
mkdir -p _shots; python3 -m http.server 8086 >/dev/null 2>&1 & sleep 1
cat > /tmp/look.mjs <<'J'
import { createRequire } from "node:module";
const pw = createRequire(process.cwd() + "/x.js")("playwright");
const b = await pw.chromium.launch();
for (const lang of ["zh", "en"]) for (const w of [360, 390, 1280]) {
  const c = await b.newContext({ viewport: { width: w, height: w < 800 ? 844 : 800 }, locale: lang === "zh" ? "zh-CN" : "en-US", deviceScaleFactor: 1 });
  for (const [n, u] of [["landing", ""], ["gallery", "gallery/"], ["werewolf", "gallery/?app=werewolf"], ["events", "events/"], ["special", "special/"]]) {
    if (w === 360 && n !== "landing") continue;
    const p = await c.newPage(); const bad = [];
    p.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); });
    p.on("pageerror", (e) => bad.push(String(e)));
    await p.goto("http://localhost:8086/" + u); await p.waitForTimeout(1500);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const h1 = await p.evaluate(() => { const h = document.querySelector("h1"); return h ? h.innerText + " @" + getComputedStyle(h).fontSize + " h" + h.getBoundingClientRect().height : ""; });
    console.log("LOOK", lang, w, n, "overflow", over, JSON.stringify(h1), bad.join(" | "));
    await p.screenshot({ path: `_shots/${n}-${lang}-${w}.png` });
    if (n === "landing" && w === 390) { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } }); await p.screenshot({ path: `_shots/full-${lang}.png`, fullPage: true }); }
    await p.close();
  }
}
await b.close();
J
node /tmp/look.mjs 2>&1 | tee _shots/log.txt
