#!/usr/bin/env node
// 谁是卧底 / Odd Word: whole watch games (six AI) of the app itself, run in Node (decisions.md section 138). Usage:
//   node tools/odd-word-ai.mjs [--games 10] [--level 0|1|2] [--ref <git ref>]      what a game costs and how long it waits,
//                                                                                  with a stand-in model: no key, free
//   OW_KEY=sk-... node tools/odd-word-ai.mjs --base https://api.deepseek.com --model deepseek-flash [--games 4]
//                                                                                  the same games with a real model
//   OW_KEY=... node tools/odd-word-ai.mjs --press 2 --compare <ref> --base ... --model ...
//                                                                                  the AI's judgement: eighteen moments of eleven real games
//                                                                                  (tools/odd-word-press.json), taken up again just before
//                                                                                  the discussion and played to the vote; prints how often
//                                                                                  the table votes for an undercover and whether each seat
//                                                                                  knows its own side. Two trials here.
// --compare <ref> plays the app as it stood at a git ref too, on the same words and seats, and prints both.
// --k 2 two undercovers, --lang en, --yes starts a real run without asking, --out <dir> keeps each game's export.
// The stand-in answers with the lengths of real answers and takes as long (the owner's exported games: 2 s plus 18 ms a
// token written; deep thinking writes 600-2700 tokens more); three calls run at once, as in the runtime's gateway. Its table
// votes a common player out in round 1 and 2 and the undercover in round 4, so every version plays the same length of game.
// Tokens of the stand-in are counted by DeepSeek's rule of thumb (0.6 a Chinese letter, 0.3 any other); "cached" is what a
// prefix cache can reuse: the longest beginning shared with an earlier request. "Waiting" is time in which a call runs and
// the newest line has been on the table long enough to be read; the rest of a game is reading.
// The key is read from OW_KEY and goes only to --base.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bootDom } from "../tests/dom-vm.mjs";
import { httpChat, quickFor } from "./werewolf-ai.mjs";
import { tokens } from "./werewolf-cost.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), APP = "registry/apps/odd-word/index.html";
const LIVE = 3, THINK = [600, 900, 1100, 1400, 1800, 2700];
const flush = () => new Promise((r) => setImmediate(r));

/* the app's page as it stands, or as it stood at a git ref */
export function appFile(ref) {
  if (!ref) return join(ROOT, APP);
  const f = join(mkdtempSync(join(tmpdir(), "odd-word-")), "index.html");
  writeFileSync(f, execFileSync("git", ["show", ref + ":" + APP], { cwd: ROOT, maxBuffer: 1 << 26 }));
  return f;
}

const LINES = { zh: { say: ["早上起来常会碰到它", "家里和外面都用得着", "小时候就见过的东西", "天冷的时候更想要它", "用久了会有点旧", "很多人天天离不开它"],
  think: "大家的描述都像在说我的词，只有一位说得偏了一点，先记下来，看他下一句怎么圆。", talk: "这一轮有人说得太含糊了，我想再听他解释一句。", jab: "说得太虚了吧",
  read: "逐个对：前两位的描述和我的词对得上，第三位那句更像旁边那个词，第四位说得很泛，两边都能用。我多半拿的是大家的词，下一轮重点看第三位怎么补，也留意跟着附和的人。" },
  en: { say: ["You see it in the morning", "Useful at home and outside", "I knew it as a child", "Better on a cold day", "It gets old with use", "Many people need it daily"],
    think: "Everyone seems to describe my word; one of them is a little off, so I will watch how they go on.", talk: "Somebody was too vague this round, I want to hear more.", jab: "Too vague, friend",
    read: "One by one: the first two fit my word, the third sounds more like its neighbour, the fourth could be either. I most likely hold the common word; I will watch the third next round." } };

/* the stand-in: what it answers by the app's own state g */
function standIn(req, g, n) {
  const L = LINES[g.lang], i = +/^s(\d)/.exec(req.who)[1] - 1, kind = /\.([a-z]+)/.exec(req.who)[1], q = req.messages[req.messages.length - 1].content;
  const j = { think: L.think }, asked = q.slice(q.lastIndexOf("ANSWER WITH ONE JSON"));
  if (/"near"/.test(asked)) j.near = "旁边的词";
  if (/"side"/.test(asked)) j.side = "common";
  if (/"marks"/.test(asked)) { j.marks = {}; (asked.match(/"(\d)": \["<word>"/g) || []).forEach((x) => { j.marks[x[1]] = ["某个词", 5 + (+x[1] % 4), 2 + (+x[1] % 5)]; }); }
  if (/"sus"/.test(asked)) { j.sus = {}; (asked.match(/"(\d)": 0-100/g) || []).forEach((x) => { j.sus[x[1]] = 10 * (+x[1]); }); }
  if (kind === "v") {
    const can = /You may vote for seats ([\d, ]+)/.exec(q)[1].split(",").map(Number), odd = g.odd.map((x) => x + 1);
    const want = g.round >= 4 ? can.filter((s) => odd.includes(s)) : g.round === 3 ? [] : can.filter((s) => !odd.includes(s));
    /* round 3: a tie all round, then a tie again */
    j.vote = want.length ? (want[0] === i + 1 ? want[1] || want[0] : want[0]) : can.find((s) => s > i + 1) || can[0]; j.jab = L.jab;
  } else if (kind === "m") j.think = L.read;
  else j.say = kind === "d" ? L.say[(n * 5 + i) % 6] + "，" + "一二三四五六七八九十"[g.round] + "分" + "甲乙丙丁戊己"[i] : L.talk;
  if (g.lang === "en" && kind === "d") j.say = L.say[(n * 5 + i) % 6] + " " + "abcdef"[i] + g.round;
  if (/"try"/.test(asked)) { j.try = [[j.say, 8, 7, 4], ["换一句说的话" + j.say.slice(-2), 8, 6, 5], ["再换一句说的话" + j.say.slice(-2), 7, 6, 5]]; j.table = "某个词"; delete j.say; }
  return JSON.stringify(j);
}

/* the moments --press takes up again: a real game's public record up to the last clue of a round, everyone an AI */
export function pressStates(level = 1, root = ROOT) {
  const games = JSON.parse(readFileSync(join(root, "tools/odd-word-press.json"), "utf8")), out = [];
  for (const g of games) for (const r of g.rounds) {
    let end = 0; g.log.forEach((e, i) => { if (e.k === "desc" && e.r === r) end = i + 1; });
    const log = g.log.slice(0, end), gone = new Set(log.filter((e) => e.k === "out" || e.k === "odd").map((e) => e.s));
    out.push({ v: 1, lang: "zh", game: "press", mode: "watch", pair: g.pair, odd: g.odd, round: r, phase: "talk", start: g.start, turn: 0, log, votes: {}, winner: null, level,
      seats: g.names.map((name, i) => ({ name, card: g.cards[i], av: 1000 + i, alive: !gone.has(i), tok: 0, line: "l1", lineName: "Line", model: "model" })) });
  }
  return out;
}
/* what a moment came to: the table's votes on an undercover, and the side each seat took itself for in its private read */
export function pressScore(g, r) {
  const s = { hit: 0, votes: 0, knew: 0, odd: 0, lost: 0, civ: 0, tie: 0 }, now = g.log.filter((e) => e.r === r), n = {};
  now.forEach((e) => {
    const odd = g.odd.includes(e.s);
    if (e.k === "vote" && !e.pk) { n[e.v] = (n[e.v] || 0) + 1; if (!odd && !e.bot) { s.votes++; if (g.odd.includes(e.v)) s.hit++; } }
    if (e.k === "note") { if (odd) { s.odd++; if (e.side === "odd") s.knew++; } else { s.civ++; if (e.side === "odd") s.lost++; } }
  });
  const top = Math.max(0, ...Object.values(n)), first = Object.keys(n).filter((k) => n[k] === top);
  s.caught = first.length === 1 && g.odd.includes(+first[0]) ? 1 : 0;
  return s;
}

/* one watch game; chat null: the stand-in on a clock of its own; else a real chat (PAD.ai.chat's shape) */
export async function playGame(file, { seed = 1, level = 1, k = 1, lang = "zh", chat = null, from = null }) {
  const saves = {}, calls = [], live = [], queue = [], seen = [];
  let clock = 0, shownAt = 0, shownN = 0, readMs = 0, wait = 0, n = 0;
  const setup = { v: 1, ai: [], k, level, deep: level > 0 };
  function start(c) {
    live.push(c); c.at = clock;
    const g = saves.game;
    if (chat) {
      const t0 = Date.now();
      c.call = chat(c.req);
      c.call.then((r) => done(c, r, null, Date.now() - t0), (e) => done(c, null, e, Date.now() - t0));
      return;
    }
    const text = standIn(c.req, g, n), all = c.req.messages.map((m) => m.role + ":" + m.content).join("\n");
    let common = 0;
    for (const b of seen) { let x = 0; const m = Math.min(b.length, all.length); while (x < m && b.charCodeAt(x) === all.charCodeAt(x)) x++; common = Math.max(common, x); }
    seen.push(all);
    const extra = c.req.quick ? 0 : THINK[calls.length % THINK.length], out = tokens(text) + extra;
    c.due = clock + 2000 + 18 * out;
    c.r = { text, json: JSON.parse(text), usage: { in: Math.round(tokens(all)), out: Math.round(out), cached: Math.round(tokens(all.slice(0, common))) } };
  }
  function done(c, r, e, ms) {
    live.splice(live.indexOf(c), 1);
    const u = (r && r.usage) || (e && e.usage) || {};
    calls.push({ who: c.req.who, in: u.in || 0, out: u.out || 0, cached: u.cached || 0, ms, bad: e ? e.code : "" });
    if (e) c.rej(e); else c.res(r);
    pump();
  }
  function pump() { while (queue.length && live.length < LIVE) start(queue.shift()); }
  const pad = {
    lang, save: (key, v) => { saves[key] = JSON.parse(JSON.stringify(v)); }, remove: (key) => { delete saves[key]; },
    load: (key) => Promise.resolve(key === "setup" ? setup : key === "game" && from ? JSON.parse(JSON.stringify(from)) : null), sfx() {}, on() {}, off() {}, exit() {}, guard() {},
    ai: {
      lines: () => Promise.resolve([{ id: "l1", name: "Line", model: "model", def: true }]),
      status: () => Promise.resolve({ state: "ready", left: { day: 1e7, month: 1e8 } }),
      chat(req) {
        const c = { req }, p = new Promise((a, b) => { c.res = a; c.rej = b; });
        p.stop = () => { const e = new Error("stopped"); e.code = "stopped"; if (c.call && c.call.stop) c.call.stop(); c.rej(e); };
        queue.push(c); pump(); return p;
      },
      usage: () => Promise.resolve({ calls: calls.length, in: 0, out: 0 }), endGame() {},
    },
  };
  const on = [];
  pad.on = (ev, f) => { if (ev === "press") on.push(f); };
  const app = bootDom(file, { pad, seed }), press = (b) => on.forEach((f) => f(b));
  for (let x = 0; x < 5; x++) { app.advance(20); await flush(); }
  /* the menu: 全 AI 观战, then the start key */
  const at = (app.els.cover.getAttribute("data-acts") || "").split(" ").indexOf(from ? "resume" : "watch");
  if (at < 0) throw new Error("the watch choice is not on the menu");
  for (let x = 0; x < 9; x++) press("up");
  for (let x = 0; x < at; x++) press("down");
  press("a");
  for (let x = 0; x < 3; x++) { app.advance(20); await flush(); }
  if (!from) (app.els.go.listeners.click || []).forEach((f) => f({}));
  const voted = (g) => g.log.some((e) => e.k === "vote" && e.r === from.round);
  const over = () => from ? saves.game && voted(saves.game) : saves.game && saves.game.phase === "over" && saves.game.posted;
  const readOf = (g) => {
    let ms = 0;
    for (const e of g.log.slice(shownN)) if (e.k !== "note") ms += e.s < 0 || e.k === "out" || e.k === "odd" ? 1300 : (e.k === "vote" ? 400 : 800) + ((e.t || "").length + (e.w || "").length / 2) * (lang === "en" ? 35 : 110);
    return Math.min(ms, 9000);
  };
  let ended = 0;
  while (!over()) {
    app.advance(50); clock += 50;
    if (!chat) for (const c of live.slice()) if (clock >= c.due) done(c, c.r, null, c.due - c.at);
    await flush();
    if (chat) await new Promise((r) => setTimeout(r, 50));
    const g = saves.game;
    if (g && g.log.length !== shownN) { readMs = readOf(g); shownN = g.log.length; shownAt = clock; n++; }
    if (g && g.phase === "over" && !ended) ended = clock;
    if (!ended && live.length && clock > shownAt + readMs) wait += 50;
    if (clock > 4 * 3600e3) throw new Error("the game did not end");
  }
  return { game: saves.game, calls, wait, ms: ended || clock };
}

export function numbers(rs) {
  const mean = (f) => rs.reduce((t, r) => t + f(r), 0) / (rs.length || 1), sum = (r, k) => r.calls.reduce((t, c) => t + c[k], 0);
  let hit = 0, votes = 0, bots = 0;
  rs.forEach(({ game: g }) => g.log.forEach((e) => {
    if (e.bot) bots++;
    if (e.k === "vote" && !g.odd.includes(e.s) && !e.bot) { votes++; if (g.odd.includes(e.v)) hit++; }
  }));
  const by = {};
  rs.forEach((r) => r.calls.forEach((c) => { const k = /\.([a-z]+)/.exec(c.who)[1], b = by[k] = by[k] || { n: 0, in: 0, out: 0 }; b.n++; b.in += c.in; b.out += c.out; }));
  return { games: rs.length, calls: mean((r) => r.calls.length), in: mean((r) => sum(r, "in")), out: mean((r) => sum(r, "out")), cached: mean((r) => sum(r, "cached")),
    wait: mean((r) => r.wait) / 1000, ms: mean((r) => r.ms) / 1000, rounds: mean((r) => r.game.round), civ: rs.filter((r) => r.game.winner === "civ").length, hit, votes, bots, by };
}
const NAMES = { d: "clue", m: "private read", t: "discussion", p: "tied line", v: "vote", l: "last words", end: "after the game" };
function show(name, s) {
  const k = (x) => (x / 1000).toFixed(x < 1e5 ? 1 : 0) + "k";
  console.log(`${name}: ${s.calls.toFixed(0)} calls, ${k(s.in + s.out)} tokens a game (${k(s.in)} read, of them ${k(s.cached)} cached; ${k(s.out)} written); ` +
    `waiting ${s.wait.toFixed(0)} s of ${(s.ms / 60).toFixed(1)} min; ${s.rounds.toFixed(1)} rounds`);
  console.log(`   table wins ${s.civ}/${s.games}; table votes on an undercover ${s.hit}/${s.votes}${s.votes ? " (" + Math.round(100 * s.hit / s.votes) + "%)" : ""}; rule bot lines ${s.bots}`);
  console.log("   " + Object.keys(s.by).map((x) => `${NAMES[x] || x} ${(s.by[x].n / s.games).toFixed(0)} x ${Math.round((s.by[x].in + s.by[x].out) / s.by[x].n)}`).join(", "));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const key = process.env.OW_KEY, base = arg("--base", ""), model = arg("--model", ""), real = !!(key && base && model), compare = arg("--compare", null);
  if ((base || model) && !real) { console.error("a real run needs OW_KEY in the environment, --base and --model"); process.exit(1); }
  const games = +arg("--games", real ? 4 : 10), level = +arg("--level", 1), k = +arg("--k", 1), lang = arg("--lang", "zh"), out = arg("--out", ""), ref = arg("--ref", null);
  const press = +arg("--press", 0);
  const sets = (compare ? [[compare, appFile(compare)]] : []).concat([[(ref || "working tree") + " level " + level, appFile(ref)]]);
  if (press) {
    const spots = pressStates(level), tok = (r) => r.calls.reduce((t, c) => t + c.in + c.out, 0);
    if (real && !process.argv.includes("--yes")) {
      let t = 0; for (const [, f] of sets) for (const s of spots) t += tok(await playGame(f, { from: s, level })) * press;
      console.log(`${spots.length} moments x ${press} x ${sets.length}: about ${Math.round(t * 1.3 / 1000)}k tokens on ${model}. Run it again with --yes to start.`); process.exit(0);
    }
    const kept = [];
    for (const [name, f] of sets) {
      const all = []; let t = 0;
      for (let n = 0; n < press; n++) {
        /* four moments at a time, so a run takes minutes */
        const todo = spots.map((s, i) => [s, i]);
        await Promise.all([0, 1, 2, 3].map(async () => {
          while (todo.length) {
            const [s, i] = todo.shift();
            try {
              const r = await playGame(f, { from: s, level, seed: 5 + n * 31 + i, chat: real ? httpChat({ base, key, model }) : null });
              all.push(pressScore(r.game, s.round)); t += tok(r); kept.push({ name, moment: i, trial: n, game: r.game });
            } catch (e) { console.log(`${name}: moment ${i + 1} failed (${e.message})`); }
          }
        }));
      }
      const sum = (x) => all.reduce((a, b) => a + b[x], 0), of = (a, b) => `${sum(a)}/${sum(b)}` + (sum(b) ? ` (${Math.round(100 * sum(a) / sum(b))}%)` : "");
      console.log(`${name}: the table's votes on an undercover ${of("hit", "votes")}; most votes on an undercover in ${sum("caught")}/${all.length} moments; ` +
        `undercovers who knew ${of("knew", "odd")}; common players who took themselves for one ${of("lost", "civ")}; ${Math.round(t / 1000)}k tokens`);
    }
    const f = join(out || mkdtempSync(join(tmpdir(), "odd-word-press-")), "odd-word-press-result.json");
    if (out) mkdirSync(out, { recursive: true });
    writeFileSync(f, JSON.stringify(kept)); console.log("Every line and thought: " + f);
    process.exit(0);
  }
  if (real) {
    let t = 0;
    for (const [, f] of sets) { const s = numbers([await playGame(f, { level, k, lang })]); t += (s.in + s.out) * games; }
    console.log(`About ${Math.round(t / 1000)}k tokens on ${model} at ${base} (quick turns add ${JSON.stringify(quickFor(base).extra)}).`);
    if (!process.argv.includes("--yes")) { console.log("Run it again with --yes to start."); process.exit(0); }
  }
  for (const [name, f] of sets) {
    const rs = [];
    for (let g = 1; g <= games; g++) {
      const r = await playGame(f, { seed: g * 7 + 3, level, k, lang, chat: real ? httpChat({ base, key, model }) : null });
      rs.push(r);
      if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, name.replace(/\W+/g, "-") + "-" + g + ".json"), JSON.stringify({ app: "odd-word", exported: new Date().toISOString(), game: r.game }, null, 1)); }
      if (real) console.log(`${name} game ${g}: ${r.game.winner}, ${r.game.pair.join(" / ")}, round ${r.game.round}`);
    }
    show(name, numbers(rs));
  }
}
