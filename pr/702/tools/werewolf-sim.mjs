#!/usr/bin/env node
// 狼人杀 / Werewolf balance lab for the six-, nine- and twelve-seat boards (docs/design/werewolf.md). Usage:
//   node tools/werewolf-sim.mjs [--seats 6|9|12] [--games 5000] [--seed 1] [--json]
//   node tools/werewolf-sim.mjs --plans [--seats 6|9|12] [--games 2500]   one role plays differently, all else the same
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
export function playGame(eng, seed, params, seats = 6, plan = null) {
  const { WW, WWBots } = eng;
  const p = { ...WWBots.DEFAULTS, ...params };
  const s = WW.newGame({ seed, seats });
  const rng = mulberry(seed * 7919 + 13), mem = {};
  const calls = { night: 0, speak: 0, last: 0, vote: 0 };
  let guard = 0;
  for (let d = WW.next(s); d; d = WW.next(s)) {
    if (++guard > 500) throw new Error("game did not end, seed " + seed);
    let a = WWBots.decide(s, d, rng, p, mem);
    if (plan) a = plan(eng, s, d, a, p, rng) || a;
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
/* one role's plan against the usual one (the prompts' playbook, src/agents.js, says what won): every bot plays as in "fake"
   and one of them is told otherwise. fn(eng, s, d, a, p, rng) -> another act, or nothing. Where a plan needs a guess at who
   a werewolf is, p.sense says how good it is; the two "finish" plans look at the cards, to see which side is nearer */
const isWolf = (s, x) => s.roles[x] === "wolf";
const oneOf = (rng, l) => l[Math.floor(rng() * l.length)];
function hunch(s, o, p, rng) {
  const w = o.filter((x) => isWolf(s, x)), g = o.filter((x) => !isWolf(s, x));
  return oneOf(rng, w.length && (rng() < p.sense || !g.length) ? w : g);
}
const poisonFrom = (when) => ({ WWBots }, s, d, a, p, rng) => {
  if (d.kind !== "witch" || !d.canPoison || a.save || a.poison != null || !when(s)) return;
  const k = WWBots.know(s, d.seat), o = d.options.filter((x) => !k.open.includes(x));
  return o.length ? { poison: hunch(s, o, p, rng) } : undefined;
};
const finish = (villagers) => ({ WWBots }, s, d, a, p, rng) => {
  if (d.kind !== "wolf") return;
  const k = WWBots.know(s, d.seats[0]);
  if (k.order.some((x) => d.options.includes(x))) return; /* the claimed seer first, either way */
  const o = d.options.filter((x) => !isWolf(s, x) && (s.roles[x] === "villager") === villagers);
  return o.length ? { target: oneOf(rng, o) } : undefined;
};
function trustSaved(whom) {
  return (eng, s, d, a, p, rng) => {
    if (d.kind === "wolf" && s.day === 1 && whom) return { target: whom === "claimer" ? d.own[0] : d.own[d.own.length - 1] };
    if (d.kind !== "vote") return;
    const e = s.events.find((x) => x.k === "witch" && x.save);
    if (!e) return;
    const x = e.saved, votes = a.votes.slice(), real = s.roles.indexOf("seer");
    /* one other target for all of the good side who would have voted for the saved player, unless the real seer checked them */
    if (s.events.some((c) => c.k === "check" && c.s === x && c.wolf) || !s.alive[x]) return;
    const o = d.options.filter((y) => y !== x), t = o.length ? hunch(s, o, p, rng) : null;
    votes.forEach((v, i) => { if (v === x && !isWolf(s, i) && i !== real) votes[i] = t === i ? null : t; });
    return { votes };
  };
}
/* the werewolf who may claim the seer only answers a claim; the real seer claims at once, or hides until there is a reason: a
   werewolf found, a rival claim, or day 2 */
const claimers = (s) => s.events.filter((e) => e.claim).map((e) => e.s);
const answered = (hides) => (eng, s, d, a) => {
  if (d.kind !== "speak" || !a.claim) return;
  const before = claimers(s), seer = s.roles[d.seat] === "seer";
  if (!seer) return before.some((x) => s.roles[x] === "seer") ? undefined : { text: "" };
  if (!hides || s.day >= 2 || before.length || a.claim.results.some((c) => c.wolf && s.alive[c.s])) return;
  return { text: "" };
};
export const PLANS = [
  { id: "usual", zh: "预言家第一天跳，一狼悍跳，女巫首夜救人、只毒认定的狼" },
  { id: "seer-day-2", zh: "预言家第二天才跳", p: { seerReveal: 2 } },
  { id: "answer-only", zh: "狼只在预言家跳了以后才对跳", fn: answered(false) },
  { id: "seer-hides", zh: "同上，预言家没验到狼就先藏一天", fn: answered(true) },
  { id: "no-counter-claim", zh: "狼不悍跳", p: { fakeClaim: 0 } },
  { id: "no-save", zh: "女巫首夜不救", p: { save1: 0 } },
  { id: "no-poison", zh: "女巫一直不用毒", p: { poison: 0 } },
  { id: "poison-night-2", zh: "女巫第二夜起有怀疑就毒", fn: poisonFrom((s) => s.day >= 2) },
  { id: "poison-night-3", zh: "女巫第三夜起有怀疑就毒", fn: poisonFrom((s) => s.day >= 3) },
  { id: "abstain-day-1", zh: "没人悍跳，好人第一天全弃票", p: { fakeClaim: 0 }, fn: (eng, s, d, a) =>
    d.kind === "vote" && s.day === 1 ? { votes: a.votes.map((v, i) => (isWolf(s, i) ? v : null)) } : undefined },
  { id: "spare-seer", zh: "狼夜里不刀跳出来的预言家", fn: ({ WWBots }, s, d, a, p, rng) => {
    if (d.kind !== "wolf") return;
    const k = WWBots.know(s, d.seats[0]), o = d.options.filter((x) => !isWolf(s, x) && !k.order.includes(x) && !k.open.includes(x));
    return o.length ? { target: oneOf(rng, o) } : undefined;
  } },
  { id: "finish-villagers", zh: "刀完预言家专刀平民（看牌）", fn: finish(true) },
  { id: "finish-gods", zh: "刀完预言家专刀神（看牌）", fn: finish(false) },
  /* 自刀: with vouch, the good side leaves whoever the witch saved alone unless a claim it believes says otherwise, as a
     table does once the witch speaks up. "saved" is the same trust with an ordinary first kill, to compare with */
  { id: "saved-trusted", zh: "被女巫救的人大家都信，狼照常刀好人", p: { save1: "chance" }, fn: trustSaved(null) },
  { id: "self-kill", zh: "同上，但狼第一夜刀不跳预言家的自己人", p: { save1: "chance" }, fn: trustSaved("quiet") },
  { id: "self-kill-claim", zh: "同上，但狼第一夜刀要悍跳的那匹", p: { save1: "chance" }, fn: trustSaved("claimer") },
  { id: "hunter-keeps", zh: "猎人从不开枪", min: 9, fn: (eng, s, d) => d.kind === "shot" ? { target: null } : undefined },
  { id: "hunter-guesses", zh: "猎人没把握也开枪", min: 9, fn: (eng, s, d, a, p, rng) => d.kind === "shot" && a.target == null ? { target: hunch(s, d.options, p, rng) } : undefined },
];
export const PLAN_SENSE = [0.4, 0.55, 0.7];
export function planRate(eng, plan, sense, games, seed0 = 1, seats = 6, save = 1) {
  const p = { seerReveal: 1, fakeClaim: 1, sense, read: sense, ...(plan.p || {}) };
  if (p.save1 === "chance") p.save1 = save; /* how often the witch saves on night 1 */
  let wolf = 0;
  for (let g = 0; g < games; g++) if (playGame(eng, seed0 + g, p, seats, plan.fn).winner === "wolf") wolf++;
  return wolf / games;
}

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
  if (process.argv.includes("--plans")) {
    const n = arg("--games", 2500);
    console.log(`${seats} seats: wolf win rate, ${n} games a cell; columns: how often a guess lands on a wolf`);
    console.log("plan".padEnd(18) + PLAN_SENSE.map((x) => String(x).padStart(6)).join(""));
    for (const pl of PLANS) if (seats >= (pl.min || 0)) console.log(pl.id.padEnd(18) + PLAN_SENSE.map((x) => ((100 * planRate(eng, pl, x, n, seed, seats)).toFixed(0) + "%").padStart(6)).join("") + "   " + pl.zh);
    process.exit(0);
  }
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
