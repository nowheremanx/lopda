// The werewolf app's referee (registry/apps/werewolf/src/referee.js): the one place that says who may know what. Whatever a
// seat cannot see is dealt another way here, and its view must not change by a letter; then the look-ups and the levels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadAI, fakeChat } from "../tools/werewolf-ai.mjs";

const same = (x) => JSON.parse(JSON.stringify(x));
const lastMsg = (req) => req.messages[req.messages.length - 1].content;
/* rule-bot games of one board; look(w, d) is called at every decision */
function eachTurn(ctx, seats, seeds, look) {
  const { WW, WWBots } = ctx;
  for (let seed = 1; seed <= seeds; seed++) {
    const w = WW.newGame({ seed, seats }), st = { r: seed * 31 }, rand = () => WW.rng(st), mem = {};
    const P = { seerReveal: 1 + seed % 2, fakeClaim: seed % 2, read: 0.5, save1: seed % 2, poison: 1, sense: 0.4, follow: 1 };
    for (let d = WW.next(w); d; d = WW.next(w)) {
      look(w, d, seed);
      const a = d.kind === "shot" && seed % 2 ? { target: null } : WWBots.decide(w, d, rand, P, mem);
      assert.equal(WW.act(w, a), null);
    }
  }
}
/* the same game as far as seat i can tell, everything else changed: the other cards dealt round, private events of other
   seats rewritten, the potions and tonight's plan altered */
function otherWorld(ctx, w, i, turn) {
  const x = same(w), n = w.roles.length, wolf = w.roles[i] === "wolf";
  const known = (k) => k === i || (wolf && w.roles[k] === "wolf") || (w.flip || []).includes(k) || w.events.some((e) => e.k === "shot" && !e.to && e.s === k);
  const free = [...Array(n).keys()].filter((k) => !known(k)), roles = free.map((k) => w.roles[k]);
  free.forEach((k, j) => { x.roles[k] = roles[(j + turn) % roles.length]; });
  x.events.forEach((e) => {
    if (!e.to || e.to.includes(i)) return;
    if (typeof e.s === "number") e.s = (e.s + 1 + turn) % n;
    if ("wolf" in e) e.wolf = !e.wolf;
    if (e.k === "witch") { e.save = !e.save; e.saved = e.saved === null ? 0 : null; e.poison = e.poison === null ? 1 : null; }
    if (e.k === "role") e.role = "villager";
  });
  if (w.roles[i] !== "witch") { x.potions = { save: !w.potions.save, poison: !w.potions.poison }; if (x.night) x.night = { victim: 0, saved: true, poison: 1, check: 2 }; }
  return x;
}
test("what a seat cannot know never reaches its view, its look-ups or its screen: deal it another way and nothing changes", () => {
  const ctx = loadAI(), { WWRef } = ctx, KINDS = ["kill", "potions", "check", "speech", "last words", "vote", "runoff vote", "shot"];
  let views = 0, changed = 0;
  for (const seats of [6, 9, 12]) eachTurn(ctx, seats, 40, (w, d, seed) => {
    for (let i = 0; i < seats; i++) {
      const x = otherWorld(ctx, w, i, 1 + seed % 3);
      if (JSON.stringify(x.roles) !== JSON.stringify(w.roles)) changed++;
      const kind = KINDS[(seed + i) % KINDS.length];
      assert.deepEqual(same(WWRef.view(x, i, kind)), same(WWRef.view(w, i, kind)), `seat ${i + 1}, ${w.roles[i]}, ${kind}, day ${w.day}`);
      const a = (i + seed) % seats, b = (a + 1) % seats;
      for (const q of [{ k: "player", s: [a] }, { k: "votes", s: [a, b] }, { k: "suppose", s: [a, b] }]) assert.deepEqual(same(WWRef.look(x, i, q)), same(WWRef.look(w, i, q)), `look-up ${q.k} by seat ${i + 1}`);
      const t = WWRef.table(w, i), u = WWRef.table(x, i);
      if (!t.open) {
        for (let k = 0; k < seats; k++) if (t.card(k)) assert.ok(u.card(k) && x.roles[k] === w.roles[k], "a card shown is one the seat knows");
        assert.equal(t.dark, u.dark);
        w.events.forEach((e, k) => assert.equal(t.hears(e), u.hears(x.events[k])));
      }
      views++;
    }
  });
  assert.ok(views > 5000 && changed > views * 0.9, "the other worlds really differ");
});
test("the prompts are written from the referee's view alone: no card, potion or night plan is read where words are put together", () => {
  const src = readFileSync("registry/apps/werewolf/src/agents.js", "utf8");
  const words = src.slice(src.indexOf("function rules(env, G)"), src.indexOf("/* does a piece of speech name seat x"));
  assert.ok(words.length > 10000);
  assert.doesNotMatch(words, /\.roles\b|\.potions\b|\.night\b|\.shot\b(?!s)(?!\])/);
});

/* a twelve-seat day 2 to look things up in: seats 2 and 3 voted alike, seat 11 claimed the seer, 2 and 11 died in one night */
function dayTwo(ctx) {
  const { WW } = ctx, w = WW.newGame({ seed: 1, roles: ["idiot", "wolf", "villager", "villager", "wolf", "villager", "witch", "wolf", "hunter", "wolf", "seer", "villager"] });
  const G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split(""), mem: {}, minds: [], pend: {} }, act = (a) => { assert.equal(WW.act(w, a), null); G.pend = {}; };
  act({ target: 5 }); act({ save: true }); act({ target: 2 });
  for (let k = 0; k < 12; k++) act(k === 10 ? { text: "我是预言家，3号是好人。", claim: { role: "seer", results: [{ s: 2, wolf: false }] } } : { text: `我是${k + 1}号，先听。` });
  act({ votes: [4, 10, 4, 4, null, 4, 4, 5, 4, 10, 4, 4] }); act({ text: "冤枉。" });
  act({ target: 10 }); act({ poison: 1 }); act({ target: 1 });
  return { G, act };
}
test("the look-ups say what the record says, and nothing that is only likely", () => {
  const ctx = loadAI(), { G } = dayTwo(ctx), say = (i, k, s) => ctx.WWAI.lookText(G, i, { k, s });
  assert.match(say(2, "player", [10]), /^seat 11 「子」 \(out\)\. Day 1: 「我是预言家，3号是好人。」 Claimed the seer: seat 3 good\. Votes: day 1 voted for seat 5\. Voted for by: day 1 seats 2, 10\.$/);
  assert.match(say(2, "votes", [1, 9]), /day 1, seat 2 voted for seat 11, seat 10 voted for seat 11\. The same player in 1 of 1 vote\./);
  assert.match(say(3, "suppose", [1, 9]), /^Nothing certain rules out seats 2, 10 as werewolves \(that does not make it so\)\. 2 more werewolves are then among seats 1, 3, 5, 6, 7, 8, 9, 11, 12, in or out\./);
  assert.match(say(3, "suppose", [2, 9]), /The seer claim of seat 11 would be false/);
  assert.match(say(3, "suppose", [1, 10]), /^No, .*seats 2, 11 died in the night, and at most one/);
  assert.match(say(3, "suppose", [3, 9]), /^No, .*seat 4 is certainly good/, "a player knows their own card");
  assert.match(say(6, "suppose", [5]), /^No, .*seat 6 is certainly good/, "the witch knows whom she saved");
  assert.doesNotMatch(say(3, "suppose", [5]), /certainly good/, "and nobody else does");
  assert.match(say(3, "suppose", [4, 5, 7, 8, 9]), /only 4 werewolves/);
  assert.doesNotMatch(say(4, "suppose", [6]), /certainly good/, "a werewolf is told what the table could say, not what it knows");
});
test("the AI level is the number of look-ups a turn: none, one, up to three; the answer counts whenever it comes", async () => {
  const ctx = loadAI(), base = fakeChat();
  for (const [level, calls] of [[0, 1], [1, 2], [2, 4]]) {
    const { G } = dayTwo(ctx), reqs = [];
    G.level = level;
    const chat = (req) => {
      reqs.push(req);
      if (!/FIRST LOOK SOMETHING UP|You may look up/.test(lastMsg(req))) return base(req);
      const j = { think: "记不清了", look: "player", seat: 1 + reqs.length }, p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: { in: 10, out: 1 } });
      p.stop = () => {}; return p;
    };
    const a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat });
    assert.ok(a.text);
    assert.equal(reqs.length, calls);
    if (!level) { assert.equal(G.minds[0].looks, undefined); assert.doesNotMatch(lastMsg(reqs[0]), /LOOK/); continue; }
    assert.match(lastMsg(reqs[0]), level === 1 ? /You have one look-up this turn/ : /You have 3 look-ups this turn/);
    assert.match(lastMsg(reqs[calls - 1]), /^THE REFEREE: seat \d+ .*\n\nAnswer now\.\nANSWER WITH ONE JSON OBJECT, NOTHING ELSE:\n\{"think": "\.\.\.", "say"/s);
    assert.equal(G.minds[0].looks.length, level === 1 ? 1 : 3);
    assert.ok(!JSON.stringify(G.mem).includes("THE REFEREE"), "a look-up is not kept in the conversation");
  }
  /* answered at once, a look-up that names nobody, and one asked for too often: each still ends in one legal answer */
  const { G } = dayTwo(ctx); G.level = 1;
  let n = 0;
  const odd = (req) => { n++; const j = { think: "", look: "player", seat: 99 }; if (n > 2) return base(req); const p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
  const a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat: odd });
  assert.ok(a.text && n === 3, "no look-up left: sent back once, then answered");
  /* nothing to look up on night 1 */
  const w = ctx.WW.newGame({ seed: 2 }), H = { w, names: "甲乙丙丁戊己".split(""), mem: {}, minds: [], level: 2 }, asked = [];
  await ctx.WWAI.decide(H, ctx.WW.next(w), { lang: "zh", chat: (req) => { asked.push(lastMsg(req)); return base(req); } });
  assert.doesNotMatch(asked.join(), /LOOK/);
});
test("a stop between a look-up and the answer sends nothing more", async () => {
  const ctx = loadAI(), { G } = dayTwo(ctx);
  G.level = 2;
  let n = 0, job = null;
  const chat = () => { n++; const j = { look: "player", seat: 3 }, p = new Promise((r) => setTimeout(() => r({ text: JSON.stringify(j), json: j, usage: {} }), 5)); p.stop = () => {}; return p; };
  job = ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat });
  job.stop();
  await assert.rejects(job, (e) => e.code === "stopped");
  assert.equal(n, 1);
});
