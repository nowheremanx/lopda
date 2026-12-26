#!/usr/bin/env node
// Measure the pet's AI gift recipe pipeline against a real chat completions model (or --fake offline).
//   node tools/pet-souv-eval.mjs --fake [--n 12]
//   PET_KEY=sk-... node tools/pet-souv-eval.mjs --base https://api.deepseek.com --model deepseek-flash --n 10 --lang zh --yes
// Key comes from PET_KEY (or --key-env NAME); it is sent only to --base and never printed or written to disk.
// Without --yes no network call is made. Outputs JSON records plus a four-tone contact sheet sheet.png in --out
// so the owner can look at what the model actually made rather than trust a JSON pass count.
import vm from "node:vm";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import zlib from "node:zlib";

const ROOT = join(import.meta.dirname, "..");
function arg(name, def = null) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}
const has = (name) => process.argv.includes(name);

export function loadPetKit(root = ROOT) {
  const ctx = vm.createContext({ console });
  ctx.window = ctx;
  for (const f of ["runtime/petstate.js", "runtime/petsouvkit.js", "runtime/petsim.js"]) {
    vm.runInContext(readFileSync(join(root, f), "utf8"), ctx, { filename: f });
  }
  return ctx;
}

function fakeAnswer(ctx, i, lang) {
  const K = ctx.LopdaPetSouvKit;
  const base = K.BASE_ORDER[i % K.BASE_ORDER.length];
  const wrap = K.WRAP_LIST[i % K.WRAP_LIST.length];
  const deco = K.DECO_LIST[i % K.DECO_LIST.length];
  const state = K.STATE_LIST[i % K.STATE_LIST.length];
  const o = lang === "zh" ? {
    base, wrap, deco, state, name: "小礼物" + i, line: "在路边捡到的第 " + i + " 样东西。",
    note: "今天也想起了你一次。", where: "街角", diary: "今天风从街角过来。我捡到了第 " + i + " 件小东西，拿在手里看了很久。"
  } : {
    base, wrap, deco, state, name: "Small find " + i, line: "Found near the corner on walk " + i + ".",
    note: "Thought of you on the way home.", where: "lane", diary: "Wind at the corner today. Kept a little thing for you."
  };
  /* every fourth fake answer needs one retry, like a real model slipping on format */
  return (i % 4 === 3) ? "sorry, here is my thought process: ..." : JSON.stringify(o);
}

async function chat(opts, messages, max) {
  const url = opts.base.replace(/\/+$/, "") + (/\/chat\/completions$/.test(opts.base) ? "" : "/chat/completions");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + opts.key },
      body: JSON.stringify(Object.assign({ model: opts.model, messages, max_tokens: max, stream: false }, opts.quickBody || {})),
      signal: ctrl.signal
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const m = j.choices && j.choices[0] && j.choices[0].message;
    return { text: (m && m.content) || "", usage: j.usage || null };
  } finally { clearTimeout(timer); }
}

/* minimal four-tone PNG of an array of 16x16 "0"-"3" strings, 8 per row */
export function writeSheet(path, items) {
  const cols = 8, S = 4, pad = 4, cell = 16 * S + pad;
  const rowsN = Math.max(1, Math.ceil(items.length / cols));
  const W = cols * cell + pad, H = rowsN * cell + pad;
  const tone = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]];
  const rgb = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { rgb[i * 3] = 163; rgb[i * 3 + 1] = 173; rgb[i * 3 + 2] = 126; }
  items.forEach((it, idx) => {
    const px = it.px || "", ox = pad + (idx % cols) * cell, oy = pad + Math.floor(idx / cols) * cell;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const t = +(px.charAt(y * 16 + x) || "3"), c = tone[t] || tone[3];
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
        const o = ((oy + y * S + dy) * W + ox + x * S + dx) * 3;
        rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
      }
    }
  });
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, cr]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

export async function runEval(options = {}) {
  const ctx = options.ctx || loadPetKit();
  const lang = options.lang === "en" ? "en" : "zh";
  const n = options.n || 8, outDir = options.out || "pet-souv-runs";
  const fake = !!options.fake, yes = !!options.yes;
  const keyEnv = options.keyEnv || "PET_KEY";
  const key = options.key || process.env[keyEnv] || "";
  if (!fake && (!key || !options.base || !options.model)) throw new Error("need --base, --model and PET_KEY (or --key-env), or use --fake");
  if (!fake && !yes) throw new Error(`would make up to ${2 * n} AI calls to ${options.model}; pass --yes to spend them`);
  mkdirSync(outDir, { recursive: true });

  const samples = [];
  for (let i = 0; i < n; i++) {
    samples.push({
      petName: lang === "zh" ? ["芯仔", "团团", "栗子"][i % 3] : ["Chip", "Dot", "Clover"][i % 3],
      trait: ["lively", "sleepy", "curious"][i % 3], form: "plain", age: 5 + i * 7,
      mood: "happy", hour: 9 + (i % 8), season: ["spring", "summer", "autumn", "winter"][i % 4],
      weather: ["sun", "rain", "snow", "wind"][i % 4], term: i === 1 ? (lang === "zh" ? "冬至" : "Winter solstice") : "",
      categories: i % 2 ? ["read"] : ["took photos"], recent: [], taught: i === 2 ? [lang === "zh" ? "今天加班到很晚" : "worked late today"] : [],
      shelfName: i % 3 === 0 ? (lang === "zh" ? "贝壳" : "Shell") : "", word: "", lang
    });
  }

  let firstOk = 0, secondOk = 0, enumHits = 0, retries = 0, inTok = 0, outTok = 0;
  const out = [], seenPx = new Set();
  const K = ctx.LopdaPetSouvKit;
  for (let i = 0; i < samples.length; i++) {
    const prompt = ctx.LopdaPet.aiPrompt(samples[i]);
    let ans;
    if (fake) ans = { text: fakeAnswer(ctx, i, lang), usage: null };
    else {
      ans = await chat({ base: options.base, model: options.model, key }, prompt.messages, prompt.max);
      if (ans.usage) { inTok += ans.usage.prompt_tokens || 0; outTok += ans.usage.completion_tokens || 0; }
    }
    let r = ctx.LopdaPet.parseAiGift(ans.text, { lang });
    let usedTries = 1;
    if (r.err) {
      retries++;
      if (fake) ans = { text: JSON.stringify({ base: "box", wrap: "ribbon", deco: "star", state: "none", name: lang === "zh" ? "补送的盒子" : "Second box", line: lang === "zh" ? "补上的礼物。" : "A second try.", note: lang === "zh" ? "别介意。" : "Sorry.", where: lang === "zh" ? "路边" : "road", diary: lang === "zh" ? "第二次总算找对了。" : "Got it right the second time." }), usage: null };
      else {
        const p2 = { messages: prompt.messages.concat([{ role: "assistant", content: String(ans.text).slice(0, 900) }, { role: "user", content: ctx.LopdaPet.retryHint(lang, r.err) }]) };
        ans = await chat({ base: options.base, model: options.model, key }, p2.messages, prompt.max);
        if (ans.usage) { inTok += ans.usage.prompt_tokens || 0; outTok += ans.usage.completion_tokens || 0; }
      }
      r = ctx.LopdaPet.parseAiGift(ans.text, { lang });
      usedTries = 2;
    }
    let rawEnum = null;
    try { rawEnum = JSON.parse(String(ans.text).replace(/```json|```/g, "").trim()); } catch (e) {}
    const baseOk = rawEnum && (K.BASE_ORDER.indexOf(rawEnum.base) >= 0);
    if (baseOk) enumHits++;
    const ok = !r.err;
    if (ok && usedTries === 1) firstOk++;
    if (ok && usedTries === 2) secondOk++;
    if (ok) seenPx.add(r.px);
    out.push({ i, ok, tries: ok ? usedTries : 0, rawBaseValid: !!baseOk, err: r.err || "", entry: ok ? r : null });
  }
  writeFileSync(join(outDir, "results.json"), JSON.stringify(out, null, 2));
  writeSheet(join(outDir, "sheet.png"), out.filter((x) => x.ok).map((x) => x.entry));
  const summary = {
    n, lang, fake, firstTryOk: firstOk, retryOk: secondOk, totalOk: firstOk + secondOk,
    retriesFired: retries, exactBaseKeyRate: +(enumHits / n).toFixed(3), distinctPictures: seenPx.size,
    tokens: { in: inTok, out: outTok }, outDir
  };
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  runEval({
    fake: has("--fake"), yes: has("--yes"),
    base: arg("--base"), model: arg("--model"), keyEnv: arg("--key-env", "PET_KEY"),
    n: +(arg("--n", "8")), lang: arg("--lang", "zh"), out: arg("--out", "pet-souv-runs")
  }).catch((e) => { console.error(e.message || e); process.exit(1); });
}
