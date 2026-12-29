#!/usr/bin/env node
// 狼人杀 / Werewolf: what a game costs and how long you wait, without a key (docs/design/werewolf.md). Usage:
//   node tools/werewolf-cost.mjs [--games 60] [--seats 6,9,12] [--sec 5] [--level 0|1|2] [--ref <git ref>]
// Plays whole games with the app's own prompts (src/agents.js) where the rule bots pick the moves and the answers are as
// long as real ones (his nine-seat game that comes with the app: a speech 40 letters, a thought 64, in Chinese). Tokens
// are counted by DeepSeek's rule of thumb (0.6 a Chinese letter, 0.3 any other; api-docs.deepseek.com/quick_start/token_usage);
// "cached" is what a prefix cache can reuse: the longest beginning shared with an earlier request of the game.
// Waiting: one seat is yours. Calls one after another add up, votes run together and count as one; --sec is one call.
// --level is the AI level (src/agents.js LOOKS), every look-up used: an upper estimate; a vote then waits for its slowest seat.
// The lines after the game (WWAI.afterSeats) are counted too.
import { loadAI } from "./werewolf-ai.mjs";
import { pathToFileURL } from "node:url";

const NAMES = "阿青 老周 小满 大川 米粒 石头 七七 春生 木兰 豆包 阿福 静静".split(" ");
const SAY = "我觉得这一轮的票型不太对，先听后面的人怎么说，我现在更怀疑一直跟票的那个位置，大家别分票。", THINK = "先确认已知的事：谁报了查验、谁死了、票投给了谁。再看谁在护着谁。目前最可疑的是一直跟票的人，但还没有实据，先表态，看下一轮的反应。";
export function tokens(t) { const han = (t.match(/[\u2e80-\uffef]/g) || []).length; return han * 0.6 + (t.length - han) * 0.3; }

export async function costGame(ctx, { seed, seats, level = 0 }) {
  const { WW, WWAI, WWBots } = ctx, w = WW.newGame({ seed, seats }), n = w.roles.length;
  const G = { w, names: NAMES.slice(0, n), mem: {}, minds: [], v: 1, level };
  /* half the games a werewolf counter-claims the seer; the good side reads the table at 0.6, about an even game */
  const P = { seerReveal: 1, fakeClaim: seed % 2, read: 0.6, save1: 1, poison: 1, sense: 0.6, follow: 1 };
  const st = { r: seed * 7919 + 13 }, rand = () => WW.rng(st), mem = {}, me = seed % n;
  const out = { calls: 0, tin: 0, tout: 0, cached: 0, max: 0, by: {}, gaps: [], days: 0, steps: 0 }, last = {};
  let plan = null, wait = 0;
  const chat = (req) => {
    const i = +/seat(\d+)/.exec(req.who)[1] - 1, d = plan.d || { kind: "after" }, a = plan.a || {}, all = req.messages.map((m) => m.role + ":" + m.content).join("\n");
    const j = { think: THINK };
    if (d.kind === "wolf") { j.kill = a.target + 1; j.say = "先刀他，这个位置像神。"; }
    else if (d.kind === "witch") { j.save = !!a.save; j.poison = a.poison == null ? "none" : a.poison + 1; }
    else if (d.kind === "seer") j.check = a.target + 1;
    else if (d.kind === "vote") j.vote = a.votes[i] == null ? "abstain" : a.votes[i] + 1;
    else if (d.kind === "shot") j.shoot = a.target == null ? "none" : a.target + 1;
    else {
      /* two or three seats a day draw most of the talk, as in his games */
      const inn = WW.alive(w).filter((k) => k !== i), t = inn[(w.day * 5 + (i % 4 ? 0 : 1 + i % 3)) % inn.length];
      j.say = `我怀疑${t + 1}号。` + SAY.slice(9); j.against = [t + 1]; j.claim = a.claim ? a.claim.results.map((c) => ({ seat: c.s + 1, wolf: c.wolf })) : null;
      /* about one speech in three plays a part, with a note on it (0.11.0) */
      if (WWAI.part) { j.as = (i + w.day) % 3 ? "good" : "villager"; j.story = (i + w.day) % 3 ? "" : "说过自己是平民，被票到再改口报真身份。"; }
    }
    const asked = req.messages[req.messages.length - 1].content, x = (i + 1 + out.calls) % n, y = (x + 1) % n;
    if (/FIRST LOOK SOMETHING UP|You may look up/.test(asked)) {
      for (const k in j) delete j[k];
      Object.assign(j, { think: "我记不清他昨天投了谁。" }, out.calls % 3 === 2 ? { look: "suppose", wolves: [x + 1, y + 1] } : out.calls % 3 ? { look: "votes", seats: [x + 1, y + 1] } : { look: "player", seat: x + 1 });
    }
    const text = JSON.stringify(j), tin = tokens(all), tout = tokens(text);
    let common = 0;
    for (const k in last) { const b = last[k]; let c = 0; const m = Math.min(b.length, all.length); while (c < m && b.charCodeAt(c) === all.charCodeAt(c)) c++; common = Math.max(common, c); }
    last[i] = all;
    out.calls++; out.tin += tin; out.tout += tout; out.cached += tokens(all.slice(0, common)); out.max = Math.max(out.max, tin);
    out.by[d.kind] = (out.by[d.kind] || 0) + tin + tout;
    const p = Promise.resolve({ text, json: j, usage: {} }); p.stop = () => {}; return p;
  };
  for (let d = WW.next(w); d; d = WW.next(w)) {
    plan = { d, a: WWBots.decide(w, d, rand, P, mem) };
    const mine = d.seats ? d.seats.includes(me) : d.seat === me, was = out.calls, deep = d.kind === "vote" ? 1 + (WWAI.LOOKS && ctx.WWRef.spoken(w) >= 3 ? WWAI.LOOKS[level] : 0) : 1;
    /* a vote is asked of everyone at once, so your own is not behind the others' */
    if (mine) { out.gaps.push(d.kind === "wolf" ? wait + 1 : wait); wait = 0; }
    const a = await WWAI.decide(G, d, { lang: "zh", chat, game: "cost" });
    if (d.kind === "vote" || mine) wait += d.kind === "vote" ? deep : 0; else if (w.alive[me]) wait += out.calls - was;
    out.steps += d.kind === "vote" ? deep : out.calls - was;
    const err = WW.act(w, a);
    if (err) throw new Error(d.kind + " " + err);
    G.pend = {};
  }
  plan = {};
  await WWAI.after(G, { lang: "zh", chat, game: "cost" }, WWAI.afterSeats ? WWAI.afterSeats(w, -1) : w.roles.map((r, k) => k));
  out.days = w.day;
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const games = +arg("--games", 60), sec = +arg("--sec", 5), ctx = loadAI(undefined, arg("--ref", null));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), k = (x) => (x / 1000).toFixed(0) + "k";
  const at = (a, q) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))];
  for (const seats of String(arg("--seats", "6,9,12")).split(",").map(Number)) {
    const rs = [];
    for (let g = 1; g <= games; g++) rs.push(await costGame(ctx, { seed: g, seats, level: +arg("--level", 0) }));
    const tot = rs.map((r) => r.tin + r.tout), gaps = rs.flatMap((r) => r.gaps), top = rs.map((r) => Math.max(0, ...r.gaps));
    const by = {}; rs.forEach((r) => { for (const x in r.by) by[x] = (by[x] || 0) + r.by[x] / games; });
    console.log(`${seats} seats: ${mean(rs.map((r) => r.calls)).toFixed(0)} calls (9 in 10 games under ${at(rs.map((r) => r.calls), 0.9)}), tokens ${k(mean(tot))} ` +
      `(9 in 10 under ${k(at(tot, 0.9))}), of them ${k(mean(rs.map((r) => r.cached)))} reusable from the cache and ${k(mean(rs.map((r) => r.tout)))} written; ` +
      `biggest call ${k(mean(rs.map((r) => r.max)))}; ${mean(rs.map((r) => r.days)).toFixed(1)} days`);
    console.log(`   by kind: ${Object.keys(by).map((x) => x + " " + k(by[x])).join(", ")}`);
    console.log(`   between your turns: ${Math.round(mean(gaps) * sec)} s on average, the longest in a game ${Math.round(mean(top) * sec)} s (${at(top, 0.9)} calls in a row, 9 in 10 games under ${at(top, 0.9) * sec} s), at ${sec} s a call; ` +
      `a whole game ${Math.round(mean(rs.map((r) => r.steps)) * sec / 60)} min of answers`);
  }
}
