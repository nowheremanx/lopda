#!/usr/bin/env node
// 问问's quality check (docs/design/notes-ask.md section 8): made-up diaries with known answers, read by a real AI line
// through runtime/notesask.js exactly as the handheld does, then scored. The diaries are all invented; no real
// person's notes go anywhere. The key comes from the environment and never into the repo.
//
//   DEEPSEEK_KEY=sk-... node tools/notes-ask-eval.mjs              DeepSeek's default model
//   NOTES_EVAL_PROVIDER=qwen NOTES_EVAL_KEY=sk-... node tools/notes-ask-eval.mjs --model=qwen3.7-plus
//   node tools/notes-ask-eval.mjs --dry                            a scripted model that knows the answers (plumbing only)
//   --days=45 --seed=7 --runs=2                                   diary length, the made-up diaries' seed, extraction runs
//
// It reports, for each run: recall (known facts found as rows), tone and day accuracy on those, how many rows the
// quote check threw away, category purity (one known topic lands in one category) and, across runs, whether the same
// fact lands in a category of the same name. Then three fixed questions, each answer's cites scored against the truth.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = join(import.meta.dirname, "..");
const arg = (name, def) => { const a = process.argv.find((x) => x.startsWith("--" + name + "=")); return a ? a.split("=")[1] : def; };
const DRY = process.argv.includes("--dry");
const DAYS = +arg("days", 45), SEED = +arg("seed", 7), RUNS = +arg("runs", 2), MODEL = arg("model", "");
const PROVIDER = process.env.NOTES_EVAL_PROVIDER || "deepseek";
const KEY = process.env.NOTES_EVAL_KEY || (PROVIDER === "deepseek" ? process.env.DEEPSEEK_KEY : "") || "";
if (!DRY && !KEY) { console.error("no key: set DEEPSEEK_KEY (or NOTES_EVAL_PROVIDER and NOTES_EVAL_KEY), or run with --dry"); process.exit(2); }

/* the runtime's own scripts, in one context */
const box = vm.createContext({ console, fetch: globalThis.fetch, AbortController, TextDecoder, TextEncoder, setTimeout, clearTimeout });
box.window = box;
for (const f of ["runtime/notetext.js", "runtime/ai.js", "runtime/notesask.js"]) vm.runInContext(readFileSync(join(ROOT, f), "utf8"), box, { filename: f });
const NT = box.LopdaNoteText, NA = box.LopdaNotesAsk, AI = box.LopdaAI.host({ fetch: (u, o) => globalThis.fetch(u, o) });

/* ---------- the made-up diaries ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const POOL = {
  body: { bad: ["腰疼得厉害", "头疼了一下午", "肩膀又酸又沉", "嗓子疼，有点发烧"], good: ["身体挺轻松", "腰终于不疼了", "跑了五公里，腿很舒服"], unclear: ["身体还行吧"] },
  sleep: { bad: ["失眠到三点", "半夜醒了好几次", "睡得很浅，一直做梦"], good: ["睡得很好", "一觉到天亮", "午觉睡得很香"], unclear: ["睡得一般"] },
  work: { bad: ["加班到十点", "开会开到头大", "方案又被打回来了"], good: ["项目顺利上线", "和同事配合得很顺", "早早做完了手头的事"], unclear: ["工作还是老样子"] },
};
const FILL = ["中午吃了面", "下了一点雨", "给家里打了电话", "路上有点堵", "买了一本书"];
function diaries(days, seed) {
  const r = rng(seed), notes = [], truth = [], end = new Date(2026, 9, 31);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const used = {};
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end); d.setDate(d.getDate() - i);
    const day = NT.dayKey(d.getTime());
    if (r() < 0.2) continue;                                   /* a day not written */
    const lines = [(d.getMonth() + 1) + "月" + d.getDate() + "日"];
    for (const cat of ["body", "sleep", "work"]) {
      if (r() < 0.45) continue;
      const tone = r() < 0.45 ? "bad" : r() < 0.85 ? "good" : "unclear";
      let q = pick(POOL[cat][tone]);
      /* every phrase once a day only, so a quote points at one fact */
      if (used[day + q]) continue;
      used[day + q] = true;
      const timed = r() < 0.2, t = timed ? String(9 + Math.floor(r() * 12)).padStart(2, "0") + ":" + String(Math.floor(r() * 6) * 10).padStart(2, "0") : "";
      lines.push((timed ? t + " " : "") + q + "。");
      truth.push({ day, cat, tone, q, t });
    }
    /* some days look back: 昨天… happened the day before */
    if (r() < 0.15 && i < days - 1) {
      const y = new Date(d); y.setDate(y.getDate() - 1);
      const q = "昨天晚上胃不舒服";
      lines.push(q + "。");
      truth.push({ day: NT.dayKey(y.getTime()), cat: "body", tone: "bad", q, back: true });
    }
    lines.push(pick(FILL) + "。");
    notes.push({ id: "n" + day.replace(/-/g, ""), body: lines.join("\n"), day, created: d.getTime() + 21 * 3600000, updated: d.getTime() + 21 * 3600000 });
  }
  return { notes, truth, today: NT.dayKey(end.getTime()) };
}

/* ---------- the model ---------- */
function liveAsk(messages, o) {
  return AI.ask({ provider: PROVIDER, key: KEY, model: MODEL, messages, quick: true, temperature: 0.2, max: o.kind === "agent" ? 1600 : 4000, onText: o.onText });
}
/* --dry: answers from the truth, so the plumbing (prompts, checks, scoring) can be run without a key */
function dryModel(world) {
  const byQ = {};
  world.truth.forEach((x) => { byQ[x.q] = x; });
  return (messages, o) => {
    const last = messages[messages.length - 1].content;
    let text;
    if (o.kind === "extract") {
      const fixed = /category id from this list/.test(last), out = {};
      for (const m of last.matchAll(/\[(n\d+)\] ([\d-]+) \((?:diary|note)\)\n([^[]*)/g)) {
        out[m[1]] = Object.keys(byQ).filter((q) => m[3].includes(q)).map((q) => {
          const x = byQ[q];
          return { d: x.back ? -1 : 0, t: x.t || "", c: fixed ? x.cat : { body: "身体", sleep: "睡眠", work: "工作" }[x.cat], w: q.slice(0, 6), tone: x.tone, q };
        });
      }
      text = JSON.stringify(out);
    } else if (o.kind === "cats") {
      text = JSON.stringify({ cats: [{ id: "body", name: "身体", labels: ["身体"] }, { id: "sleep", name: "睡眠", labels: ["睡眠"] }, { id: "work", name: "工作", labels: ["工作"] }] });
    } else if (!/^Result:/.test(last)) {
      text = /没写/.test(last) ? "{\"do\":\"range\",\"from\":\"" + world.from + "\",\"to\":\"" + world.today + "\"}" : /睡/.test(last) ? "{\"do\":\"facts\",\"cat\":\"sleep\"}" : "{\"do\":\"facts\",\"cat\":\"body\",\"tone\":\"bad\"}";
    } else {
      const rows = [...last.matchAll(/^(\S+)(?: \d\d:\d\d)? \w+ \w+ .*「(.+)」$/gm)].slice(0, 6);
      const year = world.today.slice(0, 4);
      const cites = rows.map((m) => ({ day: (m[1].length === 5 ? year + "-" : "") + m[1], quote: m[2] }));
      const empty = (/(\d+) without any note/.exec(last) || [])[1] || "0";
      text = JSON.stringify({ do: "answer", cites }) + "\n" + (/没写/.test(messages.find((x) => x.role === "user").content) ? "有 " + empty + " 天没写。" : "见依据。");
    }
    const p = Promise.resolve(text);
    p.stop = () => {};
    return p;
  };
}

/* ---------- scoring ---------- */
const squash = (s) => NT.fold(String(s)).s.replace(/\s+/g, "");
function score(world, facts, cats) {
  let rows = 0, found = 0, tone = 0, day = 0, back = 0, backOk = 0;
  Object.values(facts).forEach((doc) => { rows += doc.rows.length; });
  const purity = {}, catOf = [];
  world.truth.forEach((x, i) => {
    /* only the rows of the note the fact was written in (the next day's, for 昨天…) */
    const noteDay = x.back ? NA.addDays(x.day, 1) : x.day, doc = facts["n" + noteDay.replace(/-/g, "")];
    const hit = doc && doc.rows.find((r) => squash(r.q).includes(squash(x.q)) || (squash(x.q).includes(squash(r.q)) && squash(r.q).length >= 4));
    catOf[i] = hit ? NA.catName(cats, hit.c) : null;
    if (!hit) return;
    found++;
    if (hit.tone === x.tone) tone++;
    if (hit.d === x.day) day++;
    if (x.back) { back++; if (hit.d === x.day) backOk++; }
    purity[x.cat] = purity[x.cat] || {};
    purity[x.cat][hit.c] = (purity[x.cat][hit.c] || 0) + 1;
  });
  const pure = Object.values(purity).reduce((s, m) => s + Math.max(...Object.values(m)), 0);
  return { truth: world.truth.length, rows, found, tone, day, back, backOk, pure, catOf, cats: (cats || []).map((c) => c.name) };
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "-");

async function main() {
  const world = diaries(DAYS, SEED);
  world.from = NA.span("all", world.today, world.notes).from;
  const ask = DRY ? dryModel(world) : liveAsk;
  console.log(`notes-ask eval: ${DRY ? "dry run (scripted model)" : PROVIDER + (MODEL ? " " + MODEL : " (default model)")}, ${world.notes.length} diaries over ${DAYS} days, ${world.truth.length} known facts, seed ${SEED}`);
  const runs = [];
  let last = null;
  for (let k = 0; k < RUNS; k++) {
    /* a fresh start each run: no rows, no categories, the first question reads everything */
    let given = 0, kept = 0;
    const state = { facts: {}, cats: null };
    const env = {
      ask: (m, o) => {
        const p = ask(m, o);
        if (o.kind === "extract") p.then((t) => { const j = NA.parseJSON(t); if (j) Object.values(j).forEach((v) => { if (Array.isArray(v)) given += v.length; }); }, () => {});
        return p;
      },
      notes: world.notes, facts: state.facts, cats: null, today: world.today, lang: "zh", now: () => 0,
      saveFacts: (id, doc) => { state.facts[id] = doc; kept += doc.rows.length; }, saveCats: (l) => { state.cats = l; },
    };
    const t0 = Date.now();
    const r = await NA.run(env, { q: "这段时间哪些天身体不舒服？", from: world.from, to: world.today });
    const s = score(world, state.facts, state.cats);
    s.dropped = given - kept; s.given = given; s.ms = Date.now() - t0; s.first = r;
    runs.push(s);
    last = { state, r };
    console.log(`\nrun ${k + 1}: ${s.rows} rows from ${s.given} given (${s.dropped} thrown away by the checks), ${Math.round(s.ms / 1000)} s`);
    console.log(`  categories (${s.cats.length}): ${s.cats.join(", ")}`);
    console.log(`  recall ${pct(s.found, s.truth)} (${s.found}/${s.truth}) · tone ${pct(s.tone, s.found)} · day ${pct(s.day, s.found)} · 昨天 ${pct(s.backOk, s.back)} (${s.backOk}/${s.back}) · purity ${pct(s.pure, s.found)}`);
  }
  if (runs.length > 1) {
    let same = 0, both = 0;
    runs[0].catOf.forEach((c, i) => { const d = runs[1].catOf[i]; if (c && d) { both++; if (c === d) same++; } });
    console.log(`\nstability: the same fact in a category of the same name in runs 1 and 2: ${pct(same, both)} (${same}/${both})`);
  }
  /* the questions, on the last run's rows */
  const { state } = last;
  const qs = [
    { q: "这段时间哪些天身体不舒服？", days: new Set(world.truth.filter((x) => x.cat === "body" && x.tone === "bad").map((x) => x.day)) },
    { q: "最近睡得怎么样？哪几天睡得不好？", days: new Set(world.truth.filter((x) => x.cat === "sleep" && x.tone === "bad").map((x) => x.day)) },
    { q: "这段时间有几天没写日记？", empty: NA.spanOf({ notes: world.notes, facts: state.facts, cats: state.cats, today: world.today, range: { from: world.from, to: world.today } }).empty.length },
  ];
  console.log("\nquestions:");
  for (const x of qs) {
    const env = { ask, notes: world.notes, facts: state.facts, cats: state.cats, today: world.today, lang: "zh", now: () => 0 };
    try {
      const r = await NA.run(env, { q: x.q, from: world.from, to: world.today });
      const line = `  ${x.q}\n    ${r.text.replace(/\s+/g, " ").slice(0, 160)}`;
      if (x.days) {
        const ok = r.cites.filter((c) => x.days.has(c.day)).length;
        console.log(`${line}\n    cites on a right day ${ok}/${r.cites.length} · dropped ${r.dropped} · numbers no result gave: ${r.stray.join(", ") || "none"} · ${r.rounds} turns`);
      } else {
        const said = (r.text.match(/\d+/g) || []).map(Number);
        console.log(`${line}\n    days without a note: ${x.empty}; ${said.includes(x.empty) ? "said" : "NOT said"} · numbers no result gave: ${r.stray.join(", ") || "none"} · ${r.rounds} turns`);
      }
    } catch (e) {
      console.log(`  ${x.q}\n    failed: ${e.code || ""} ${e.message}`);
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
