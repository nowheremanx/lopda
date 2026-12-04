// Lo-PDA spike: import .apkg files through spikes/anki/index.html in headless Chromium, then load the page again and read
// the decks back from lopda-files. Prints time and the browser's memory (sum of RSS of all Chromium processes, sampled
// every 50 ms from /proc; Linux only) for the streaming reader and the "unzip everything" imitation (?naive).
//   python3 -m http.server 8086 &          (repo root)
//   node spikes/anki/measure.mjs spikes/anki/fixtures/modern.apkg /tmp/big.apkg
// Desktop Chromium numbers are a guide only: iPhone Safari is the target that matters (see REPORT.md).
// Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { basename } from "node:path";
import { launchChromium } from "../../tests/helpers.mjs";

const URL = process.env.SPIKE_URL || "http://localhost:8086/spikes/anki/";
const pw = await import("playwright");

/* MB per Chromium process type (browser, renderer, gpu-process, utility = storage and network) */
function rssByType() {
  const out = {};
  for (const pid of readdirSync("/proc").filter((d) => /^\d+$/.test(d))) {
    try {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8");
      if (!/chrom/i.test(cmd)) continue;
      const type = (/--type=([a-z-]+)/.exec(cmd) || [, "browser"])[1];
      const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
      if (m) out[type] = (out[type] || 0) + m[1] / 1024;
    } catch { /* gone */ }
  }
  return out;
}
function rssMB() {
  let kb = 0;
  for (const pid of readdirSync("/proc").filter((d) => /^\d+$/.test(d))) {
    try {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8");
      if (!/chrom/i.test(cmd)) continue;
      const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
      if (m) kb += +m[1];
    } catch { /* gone */ }
  }
  return kb / 1024;
}

const rows = [];
for (const naive of [false, true]) {
  for (const file of process.argv.slice(2).filter(existsSync)) {
    /* a fresh browser per run, so one run's garbage is not the next run's baseline */
    const browser = await launchChromium(pw), ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(URL + (naive ? "?naive" : ""));
    await page.click("#clear"); await page.waitForTimeout(300);
    const base = rssMB(); let peak = base; const baseT = rssByType(), peakT = { ...baseT };
    const timer = setInterval(() => {
      peak = Math.max(peak, rssMB());
      for (const [k, v] of Object.entries(rssByType())) peakT[k] = Math.max(peakT[k] || 0, v);
    }, 50);
    await page.setInputFiles("#file", file);
    await page.waitForFunction(() => window.SPIKE_RESULT || window.SPIKE_ERROR, null, { timeout: 300000 });
    clearInterval(timer);
    const r = await page.evaluate(() => window.SPIKE_RESULT || { error: window.SPIKE_ERROR });
    /* persistence: a fresh page reads the deck and its pictures back from lopda-files */
    const again = await ctx.newPage();
    await again.goto(URL); await again.click("#reload");
    await again.waitForFunction(() => window.SPIKE_SHOWN != null, null, { timeout: 60000 });
    const shown = await again.evaluate(() => ({ cards: window.SPIKE_SHOWN, imgs: [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length }));
    /* the sound plays from lopda-files (a real click, as a tap on the phone) */
    if (await again.$("button.play")) {
      await again.click("button.play");
      await again.waitForFunction(() => window.SPIKE_PLAYED, null, { timeout: 10000 }).catch(() => {});
      shown.played = await again.evaluate(() => window.SPIKE_PLAYED || "no");
    }
    rows.push({ file: basename(file), mode: naive ? "naive" : "stream", size_MB: +(readFileSync(file).length / 1048576).toFixed(1), ...r,
      base_MB: Math.round(base), peak_MB: Math.round(peak), delta_MB: Math.round(peak - base), readback: shown,
      by_type: Object.entries(peakT).map(([k, v]) => `${k} +${Math.round(v - (baseT[k] || 0))}`).join(", ") });
    await again.click("#clear"); await again.waitForTimeout(300);
    await browser.close();
  }
}
console.table(rows.map(({ readback, prefix, by_type, ...r }) => ({ ...r, readback: `${readback.cards} cards, ${readback.imgs} imgs, sound ${readback.played || "-"}` })));
for (const r of rows) console.log(r.file, r.mode, "peak growth by process:", r.by_type);
