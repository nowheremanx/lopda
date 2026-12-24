#!/usr/bin/env node
// 狼人杀 / Werewolf balance lab for the six-, nine- and twelve-seat boards (docs/design/werewolf.md). Usage:
//   node tools/werewolf-sim.mjs [--seats 6|9|12] [--games 5000] [--seed 1] [--json]
// Loads registry/apps/werewolf/src/rules.js and bots.js in a vm and plays whole games with rule bots under a few
// assumptions about how the players behave. No AI, no dependencies; the tests import playGame from here.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = join(import.meta.dirname, "..");

export function loadEngine(root = ROOT) {
  const ctx = vm.createContext({ console });
  for (const f of ["rules.js", "bots.js"]) {
    vm.runInContext(readFileSync(join(root, "registry/apps/werewolf/src", f), "utf8"), ctx, { filename: f });
  }
  return { WW: ctx.WW, WWBots: ctx.WWBots };
}

function mulberry(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* one whole game; calls counts what would each be one model call with six AI seats (two for the wolves' kill:
   one proposes, the other agrees or changes it) */
export function playGame(eng, seed, params, seats = 6) {
  const { WW, WWBots } = eng;
  const p = { ...WWBots.DEFAULTS, ...params };
  const s = WW.newGame({ seed, seats });
  const rng = mulberry(seed * 7919 + 13), mem = {};
  const calls = { night: 0, speak: 0, last: 0, vote: 0 };
  let guard = 0;
  for (let d = WW.next(s); d; d = WW.next(s)) {
    if (++guard > 500) throw new Error("game did not end, seed " + seed);
    const a = WWBots.decide(s, d, rng, p, mem);
    const err = WW.act(s, a);
    if (err) throw new Error(`bot made an illegal ${d.kind} (${err}), seed ${seed}`);
    if (d.kind === "wolf") calls.night += Math.min(2, d.seats.length);
    else if (d.kind === "witch" || d.kind === "seer" || d.kind === "shot") calls.night++;
    else if (d.kind === "speak") calls.speak++;
    else if (d.kind === "last") calls.last++;
    else if (d.kind === "vote") calls.vote += d.seats.length;
  }
  const dead = s.alive.filter((x) => !x).length;
  return { winner: s.winner, days: s.day, calls, total: calls.night + calls.speak + calls.last + calls.vote, dead, state: s };
}

/* how the players behave: who claims the seer and when; SENSE is how often the day's talk lands on a wolf (the good
   side's reading skill, also its chance to believe the true seer when two claim it); null is votes at random */
export const MODES = [
  { id: "blind", zh: "没人跳预言家", p: { seerReveal: Infinity, fakeClaim: 0 } },
  { id: "seer", zh: "预言家第一天跳，狼不悍跳", p: { seerReveal: 1, fakeClaim: 0 } },
  { id: "fake", zh: "预言家第一天跳，一狼悍跳", p: { seerReveal: 1, fakeClaim: 1 } },
  { id: "fake-late", zh: "狼第一天悍跳，真预言家第二天才跳", p: { seerReveal: 2, fakeClaim: 1 } },
  { id: "fake-nosave", zh: "一狼悍跳，女巫首夜不救", p: { seerReveal: 1, fakeClaim: 1, save1: 0 } },
];
export const SENSE = [null, 0.33, 0.5, 0.67, 0.8];

export function scenario(mode, sense) {
  const p = { ...mode.p, sense };
  if (sense != null) p.read = sense;
  return { id: mode.id + "@" + (sense == null ? "random" : sense), zh: mode.zh, p };
}

export function runScenario(eng, sc, games, seed0 = 1, seats = 6) {
  const r = { id: sc.id, zh: sc.zh, games, wolf: 0, good: 0, draw: 0, days: 0, calls: 0, maxCalls: 0, dayHist: {} };
  for (let g = 0; g < games; g++) {
    const o = playGame(eng, seed0 + g, sc.p, seats);
    r[o.winner]++;
    r.days += o.days;
    r.calls += o.total;
    r.maxCalls = Math.max(r.maxCalls, o.total);
    r.dayHist[o.days] = (r.dayHist[o.days] || 0) + 1;
  }
  r.wolfRate = r.wolf / games;
  r.days /= games;
  r.calls /= games;
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
  const games = arg("--games", 5000), seed = arg("--seed", 1), seats = arg("--seats", 6);
  const eng = loadEngine();
  const rows = [];
  for (const m of MODES) for (const x of SENSE) rows.push({ mode: m, sense: x, r: runScenario(eng, scenario(m, x), games, seed, seats) });
  if (process.argv.includes("--json")) { console.log(JSON.stringify(rows.map((o) => o.r), null, 2)); process.exit(0); }
  console.log(`${seats} seats: wolf win rate, ${games} games a cell; columns: how often the talk lands on a wolf (random = votes at random)`);
  console.log("mode".padEnd(13) + SENSE.map((x) => (x == null ? "random" : String(x)).padStart(8)).join("") + "   days  calls(max)");
  for (const m of MODES) {
    const mine = rows.filter((o) => o.mode === m);
    const mid = mine[2].r;
    console.log(m.id.padEnd(13) + mine.map((o) => (100 * o.r.wolfRate).toFixed(0).padStart(7) + "%").join("") +
      `   ${mid.days.toFixed(2)}  ${mid.calls.toFixed(0)}(${mid.maxCalls})   ${m.zh}`);
  }
  console.log("days and calls are at 0.5");
}
