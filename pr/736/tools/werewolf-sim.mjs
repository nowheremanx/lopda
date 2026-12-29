#!/usr/bin/env node
// 狼人杀 / Werewolf balance lab for the six-, nine- and twelve-seat boards (docs/design/werewolf.md). Usage:
//   node tools/werewolf-sim.mjs [--seats 6|9|12] [--games 5000] [--seed 1] [--json]
//   node tools/werewolf-sim.mjs --bluffs [--seats 6|9|12] [--games 4000]  what pretending to be another role is worth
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

/* bluffing (假装, --bluffs): what a false word about one's own card is worth to each side. Here the werewolves look for the gods, not at random:
   once no seer claim is left to kill, their pick lands on a living god with chance NOSE. What is said moves that pick and the votes:
   bite: the chance that the werewolves believe a villager who shows as a god; trust: the chance that the table lets go of a player who, about
   to be voted out, names a god that nobody else claims; harm: the chance that the witch, with nobody better, poisons whoever shows as a god (her own
   card, or a second hunter). Facts a bot cannot know (whom they believe) are these knobs; everything else goes by the rules */
export const NOSE = 0.5;
const god = (s, x) => !!{ seer: 1, witch: 1, hunter: 1, idiot: 1 }[s.roles[x]];
const inn = (s, f) => s.roles.map((r, x) => x).filter((x) => s.alive[x] && f(x));
const flipped = (s, x) => !!(s.flip && s.flip.includes(x));
export function bluff({ nose = NOSE, lure = null, night = false, bite = 0.5, harm = 0, trust = 0.5, wolfOut = false, goodOut = false, fakeSeer = null, godsSpeak = false } = {}) {
  return ({ WW, WWBots }, s, d, a, p, rng) => {
    const z = s.z = s.z || { lure: null, out: {}, day: 0 };
    if (d.kind === "wolf") {
      const k = WWBots.know(s, d.seats[0]);
      const seers = k.order.filter((x) => d.options.includes(x) && !isWolf(s, x));
      /* the claimed seer first; of two, one whose check is false to their own eyes (a werewolf called good) is not the real one */
      if (seers.length) { const ok = seers.filter((x) => !k.claims[x].some((c) => c.wolf !== isWolf(s, c.s))); return { target: oneOf(rng, ok.length ? ok : seers) }; }
      if (z.lure !== null && s.alive[z.lure] && rng() < bite) return { target: z.lure };
      const told = Object.keys(z.out).map(Number).filter((x) => s.alive[x] && !isWolf(s, x) && god(s, x)); /* a god who had to say so */
      if (told.length) return { target: told[0] };
      const g = d.options.filter((x) => god(s, x) && !flipped(s, x)), all = d.options.filter((x) => !isWolf(s, x) && !flipped(s, x));
      return g.length && rng() < nose ? { target: oneOf(rng, g) } : all.length ? { target: oneOf(rng, all) } : undefined;
    }
    if (d.kind === "witch" && harm && d.canPoison && !a.save && a.poison == null && s.day > 1 && z.lure !== null && s.alive[z.lure] && rng() < harm) return { poison: z.lure };
    if (d.kind === "speak" && !d.pk) {
      /* a villager shows as a god (not the seer) from the day `when` says so; one at a time */
      if (night && z.lure === d.seat && s.day > z.day) { z.lure = null; (z.done = z.done || {})[d.seat] = 1; } /* one night, then the truth */
      if (lure && s.roles[d.seat] === "villager" && !(z.done && z.done[d.seat]) && (z.lure === null || !s.alive[z.lure]) && lure(s)) { z.lure = d.seat; z.day = s.day; }
      /* a villager claims the seer on day 1 with a good check on somebody, and takes it back in the next speech (or keeps it). Between three claims
         the true one is harder to tell than between two: the same odds against each false one (the bots' read is for a pair) */
      if (fakeSeer && s.roles[d.seat] === "villager") {
        if (z.read === undefined) z.read = p.read;
        const odds = z.read / (1 - z.read), on = z.fake === undefined && s.day === 1 || z.fake !== d.seat || fakeSeer === "kept";
        p.read = on && z.dilute !== false ? odds / (odds + 2) : z.read;
        if (s.day === 1 && z.fake === undefined) {
          z.fake = d.seat;
          return { text: "", claim: { role: "seer", results: [{ s: oneOf(rng, inn(s, (x) => x !== d.seat)), wolf: false }] } };
        }
        if (z.fake === d.seat && fakeSeer === "back") { z.dilute = false; p.read = z.read; }
        if (z.fake === d.seat && fakeSeer === "back") s.events.forEach((e) => { if (e.s === d.seat && e.claim) delete e.claim; });
      }
      return;
    }
    if (d.kind === "vote" && !d.pk && (wolfOut || goodOut || godsSpeak)) {
      const n = {}; a.votes.forEach((t) => { if (t !== null) n[t] = (n[t] || 0) + 1; });
      const top = +Object.keys(n).sort((x, y) => n[y] - n[x])[0];
      if (!(top >= 0) || z.out[top] || s.events.some((e) => e.s === top && e.claim)) return;
      const wolf = isWolf(s, top), real = god(s, top);
      if (wolf ? !wolfOut : !(real || goodOut)) return;
      z.out[top] = 1;
      /* it names a god; a liar is answered when the real one is in, half of the time (the other half they keep hiding), and then goes out all
         the same, with that god known to the werewolves */
      if (!real && board(s) > 6) { const r = inn(s, (x) => s.roles[x] === "hunter"); if (r.length && rng() < 0.5) { z.out[r[0]] = 1; return; } }
      if (!real && board(s) === 6) { const r = inn(s, (x) => s.roles[x] === "witch"); if (r.length && rng() < 0.5) { z.out[r[0]] = 1; return; } }
      if (rng() >= trust) return;
      const o = d.options.filter((x) => x !== top && !z.out[x]);
      if (!o.length) return;
      const t = hunch(s, o, p, rng);
      return { votes: a.votes.map((v, i) => (v === top && !isWolf(s, i) ? (t === i ? null : t) : v)) };
    }
  };
}
const board = (s) => s.roles.length;
/* as many villagers left as gods, or more, and two at least: a night spent on one of them is a night lost to the werewolves */
const spare = (s) => { const v = inn(s, (x) => s.roles[x] === "villager").length, g = inn(s, (x) => god(s, x)).length; return v >= 2 && v >= g; };
const late = (s) => s.day >= 2;
export const BLUFFS = [
  { id: "nobody-bluffs", zh: "没人伪装，狼一半时候能认出神", o: {} },
  { id: "gods-blend-in", zh: "神也自称平民，狼认不出来（刀人全靠猜）", o: { nose: 0 } },
  { id: "gods-in-the-open", zh: "平民都老实认平民，狼每次都认得出神", o: { nose: 1 } },
  { id: "lure-day-1", zh: "一个平民第一天起装神，狼一半会信", o: { lure: () => true } },
  { id: "lure-day-2", zh: "第二天起", o: { lure: late } },
  { id: "lure-spare", zh: "第二天起，平民比神多或一样多才装", o: { lure: (s) => late(s) && spare(s) } },
  { id: "lure-one-night", zh: "同上，只装一晚，第二天没死就说实话", o: { lure: (s) => late(s) && spare(s), night: true } },
  { id: "lure-spare-sure", zh: "同上，狼一定信", o: { lure: (s) => late(s) && spare(s), bite: 1 } },
  { id: "lure-always-sure", zh: "一直有平民装神，狼一定信", o: { lure: late, bite: 1 } },
  { id: "lure-poisoned", zh: "平民多时才装，但女巫三成会误毒", o: { lure: (s) => late(s) && spare(s), harm: 0.3 } },
  { id: "fake-seer", zh: "平民第一天假跳预言家，第二天收回", o: { fakeSeer: "back" } },
  { id: "fake-seer-kept", zh: "平民假跳预言家，不收回", o: { fakeSeer: "kept" } },
  { id: "truth-saves", zh: "快被投时只有真神报身份，一半人信", o: { godsSpeak: true } },
  { id: "wolf-names-a-god", zh: "快被投的狼也自称神", o: { wolfOut: true } },
  { id: "all-name-a-god", zh: "狼和平民快被投时都自称神", o: { wolfOut: true, goodOut: true } },
  /* what the prompts of 0.11.0 ask for, all of it at once: the gods better hidden, one villager luring while there are villagers to spare, everybody naming a god when voted */
  { id: "everybody", zh: "三样一起：神藏得更好、平民多时挡刀、快被投时谁都自称神", o: { nose: 0.25, lure: (s) => late(s) && spare(s), night: true, harm: 0.1, wolfOut: true, goodOut: true } },
];
export function bluffRate(eng, b, sense, games, seed0 = 1, seats = 6) {
  return planRate(eng, { fn: bluff(b.o) }, sense, games, seed0, seats);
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
  if (process.argv.includes("--bluffs")) {
    const n = arg("--games", 4000), only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
    console.log(`${seats} seats: wolf win rate when somebody bluffs, ${n} games a cell; columns: how often a guess lands on a wolf`);
    console.log("bluff".padEnd(18) + PLAN_SENSE.map((x) => String(x).padStart(6)).join(""));
    for (const b of BLUFFS) if (!only || b.id.includes(only)) console.log(b.id.padEnd(18) + PLAN_SENSE.map((x) => ((100 * bluffRate(eng, b, x, n, seed, seats)).toFixed(0) + "%").padStart(6)).join("") + "   " + b.zh);
    process.exit(0);
  }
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
