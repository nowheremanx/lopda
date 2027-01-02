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
        /* one player's page: the same places in the record, none of them somebody else's night */
        for (let k = 0; k < seats; k++) { const r = t.record(k); assert.deepEqual(same(r), same(u.record(k)), `seat ${k + 1}'s page, seen by seat ${i + 1}`); assert.ok(r.every((at) => t.hears(w.events[at]))); }
      }
      views++;
    }
  });
  assert.ok(views > 5000 && changed > views * 0.9, "the other worlds really differ");
});
test("one player's page holds what they said, their votes and the votes for them, checks and claims about them, and how they went", () => {
  const ctx = loadAI(), { G } = dayTwo(ctx), w = G.w, kinds = (me, i) => same(ctx.WWRef.table(w, me).record(i).map((k) => w.events[k].k + (w.events[k].d || "")));
  /* seat 3, seen by seat 4: spoke, was cleared by seat 11, voted; the seer's real check of them is not seat 4's to know */
  assert.deepEqual(kinds(3, 2), ["speak1", "speak1", "votes1"]);
  assert.deepEqual(kinds(null, 2), ["check1", "speak1", "speak1", "votes1"], "with every card open the check shows");
  assert.deepEqual(kinds(3, 10), ["speak1", "votes1", "dawn2"], "the seer's nights stay the seer's");
  assert.deepEqual(kinds(null, 10), ["check1", "speak1", "votes1", "knife2", "check2", "dawn2"]);
  assert.deepEqual(kinds(3, 4), ["speak1", "votes1", "out1", "last1"], "a werewolf's page says nothing of the attack");
  assert.deepEqual(kinds(7, 4), ["knife1", "speak1", "votes1", "out1", "last1"], "a teammate knows the attack they made together, and not the next one");
  assert.deepEqual(kinds(6, 5), ["victim1", "witch1", "speak1", "votes1"], "the witch sees whom she saved");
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
  assert.match(say(3, "suppose", [1, 10]), /^Nothing certain rules out seats 2, 11 .*Seats 2, 11 died in the night, so that needs the werewolves to have attacked one of their own with nobody saving them: very unlikely/);
  assert.match(say(3, "suppose", [3, 9]), /^No, .*seat 4 is certainly good/, "a player knows their own card");
  assert.doesNotMatch(say(6, "suppose", [5]), /certainly good/, "whom the witch saved may have been attacked by their own");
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
  /* a look-up that names nobody, and one asked for after the looks are spent: each still ends in one legal answer */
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
test("a model that answers at once while a look-up is offered still sees its own answer format (qwen dropped say under LOOK_ASK)", async () => {
  const ctx = loadAI(), { WW, WWAI } = ctx, NAMES = "甲乙丙丁戊己庚辛壬癸子丑".split("");
  for (const [level, lookEvery] of [[1, 3], [2, 4]]) {
    let looks = 0, offeredChecked = false;
    /* a literal template-follower like qwen: it fills only the keys of the last ANSWER WITH ONE JSON OBJECT block; if that
       block is the look-up schema it writes think / look:null / its own seat and never a "say" (the owner's 0.10.12 export).
       Every third/fourth turn with looks offered it looks one player up instead, so both paths run. */
    for (let seed = 1; seed <= 2; seed++) {
      const w = WW.newGame({ seed, seats: 12 }), G = { w, names: NAMES, mem: {}, minds: [], pend: {}, level };
      let curD = null, seq = 0;
      const chat = (req) => {
        const last = lastMsg(req), mark = "ANSWER WITH ONE JSON OBJECT, NOTHING ELSE:\n", tail = last.slice(last.lastIndexOf(mark) + mark.length);
        const firstLine = tail.split("\n")[0], keys = [...firstLine.matchAll(/"(\w+)":/g)].map((m) => m[1]);
        if (last.includes("To look up, answer with")) {
          offeredChecked = true;
          assert.ok(keys.includes("say") || keys.some((k) => ["kill", "save", "check", "vote", "shoot"].includes(k)), "the trailing format is the turn's own answer, keys: " + keys);
          assert.ok(!keys.includes("look"), "the trailing format is not the look-up format: " + firstLine);
        }
        const seat = +/seat(\d+)/.exec(req.who)[1] - 1, n = 12, fresh = !last.startsWith("THE REFEREE:") && !/That answer cannot be used/.test(last);
        const wantLook = fresh && /look-ups? this turn/.test(last) && (++seq % lookEvery === 1);
        let j;
        if (wantLook) j = { think: "核对一下", look: "player", seat: (seat + 2) % n + 1 };
        else {
          j = {};
          for (const k of keys) {
            if (k === "think") j.think = "暂信1号。";
            else if (k === "look") j.look = null;
            else if (k === "seat") j.seat = seat + 1;
            else if (k === "say") j.say = "我暂信1号预言家的判断，重点听后面几位的表态。";
            else if (k === "against") j.against = [];
            else if (k === "claim") j.claim = null;
            else if (k === "kill") j.kill = curD.options[0] + 1;
            else if (k === "save") j.save = false;
            else if (k === "poison") j.poison = "none";
            else if (k === "check") j.check = curD.options[0] + 1;
            else if (k === "vote") j.vote = "abstain";
            else if (k === "shoot") j.shoot = "none";
          }
        }
        const text = JSON.stringify(j), p = Promise.resolve({ text, json: j, usage: {} });
        p.stop = () => {};
        return p;
      };
      for (let d = WW.next(w); d; d = WW.next(w)) {
        curD = d;
        const a = await WWAI.decide(G, d, { lang: "zh", chat });
        assert.equal(WW.act(w, a), null, "legal act for " + d.kind);
        G.pend = {};
      }
      assert.ok(G.w.winner, "game finishes");
      assert.ok(!G.w.events.some((e) => e.drop === 2), "no speech silenced by invalid answers");
      assert.ok(!G.minds.some((m) => m.via === "fallback"), "no turn fell back on invalid answers: " + JSON.stringify(G.minds.filter((m) => m.via === "fallback")));
      for (const m of G.minds) if (m.looks) looks += m.looks.length;
    }
    assert.ok(looks > 0 && offeredChecked, "look-ups still offered and used");
  }
});
test("a speech without a say field is told the field name and format; last-words character limit matches the prompt", async () => {
  const ctx = loadAI(), { WW, WWAI, WWBots } = ctx, { G, act } = dayTwo(ctx);
  assert.match(WWAI.system(G, 0, { lang: "zh" }), /at most 100 characters \(80 in last words\)/);
  assert.match(WWAI.system(G, 0, { lang: "en" }), /at most 400 characters \(320 in last words\)/);
  /* find a regular speech turn (not last words) */
  while (WW.next(G.w) && WW.next(G.w).kind !== "speak") {
    const d = WW.next(G.w), a = WWBots.decide(G.w, d, () => 0.3, WWAI.BOT, {}), r = WW.act(G.w, a);
    if (r) throw new Error(r); G.pend = {};
  }
  let n = 0, seenRetry = "";
  const chat = (req) => {
    n++;
    let j = { think: "想好了", look: null, seat: 3 };
    if (n > 1) { seenRetry = lastMsg(req); j = { think: "想好了", say: "我信1号的查验，今天跟着他归票。" }; }
    const text = JSON.stringify(j), p = Promise.resolve({ text, json: j, usage: {} });
    p.stop = () => {};
    return p;
  };
  const a = await WWAI.decide(G, WW.next(G.w), { lang: "zh", chat });
  assert.equal(n, 2);
  assert.match(seenRetry, /missing "say".*"say": "\.\.\.", "against": \[.*"claim": null or \[/, "every field of the turn, not only say");
  assert.ok(a.text && !a.drop, "the second answer is spoken");
  assert.equal(G.minds[0].via, "ai");
  assert.equal(G.minds[0].wrong.length, 1);
  /* the export keeps 160 characters: enough to see which field was missing */
  assert.match(G.minds[0].wrong[0], /^missing "say": put your spoken words in a string "say"\./);
});
test("a seer whose first answer had no say keeps its check when it answers again with the fields the retry shows", async () => {
  const ctx = loadAI(), { WW, WWAI, WWRef } = ctx, w = WW.newGame({ seed: 1, roles: ["seer", "wolf", "villager", "villager", "wolf", "villager", "witch", "wolf", "hunter", "wolf", "idiot", "villager"] });
  const G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split(""), mem: {}, minds: [], pend: {}, level: 1 };
  /* the first night, up to the seer's own speech: it has checked seat 2, a werewolf */
  for (let d = WW.next(w); d.kind !== "speak" || d.seat !== 0; d = WW.next(w)) {
    assert.equal(WW.act(w, d.kind === "wolf" ? { target: 5 } : d.kind === "witch" ? { save: true } : d.kind === "seer" ? { target: 1 } : { text: "过。" }), null, d.kind);
    G.pend = {};
  }
  const full = { think: "该跳了", say: "我是预言家，昨晚验了2号，是狼人，今天请都投2号。", against: [2], claim: [{ seat: 2, wolf: true }] };
  let n = 0;
  const chat = (req) => {
    /* like the models that copy the format they were shown last: only its fields come back */
    const shown = lastMsg(req).split("That answer cannot be used").pop(), j = {};
    if (!n++) Object.assign(j, { think: "该跳了", look: null, seat: 1 });
    else for (const k of Object.keys(full)) if (shown.includes(`"${k}":`)) j[k] = full[k];
    const text = JSON.stringify(j), p = Promise.resolve({ text, json: j, usage: {} });
    p.stop = () => {};
    return p;
  };
  assert.equal(WW.act(w, await WWAI.decide(G, WW.next(w), { lang: "zh", chat })), null);
  assert.equal(n, 2);
  const mine = WWRef.claims(w).find((c) => c.s === 0);
  assert.ok(mine, "the referee has the seer's claim");
  assert.deepEqual(JSON.parse(JSON.stringify(mine.checks.map((c) => [c.s, c.wolf]))), [[1, true]]);
});
test("a werewolf's speech that counts the werewolves still in as a fact goes back: the table cannot know", async () => {
  /* the owner's twelve-seat game, 2026-12-24: "现在剩6人，3狼3好" from a werewolf, and a villager took the number over */
  const ctx = loadAI(), ask = async (say) => {
    const { G, act } = dayTwo(ctx); let k = 0, seen = "";
    while (G.w.roles[ctx.WW.next(G.w).seat] !== "wolf") act({ text: "过" });
    const n = ctx.WW.alive(G.w).length;
    const chat = (req) => { seen = lastMsg(req); const j = { think: "x", say: k++ ? "我先听着，怀疑6号。" : say(n), claim: null }, p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
    await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat });
    return { k, seen };
  };
  for (const say of [(n) => `现在剩${n}人，2狼${n - 2}好。`, (n) => `两只狼对${n - 2}个好人，都小心。`, (n) => `It is 2 wolves and ${n - 2} good now.`]) {
    const r = await ask(say);
    assert.equal(r.k, 2, say(9)); assert.match(r.seen, /states how many werewolves are still in as a fact/);
  }
  for (const say of [() => "这局一共4只狼，别放过。", () => "3号像狼，6号是好人。"]) assert.equal((await ask(say)).k, 1);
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

test("everyone speaks once a day: a turn says who has spoken, and who was called a werewolf with no turn since", async () => {
  /* the owner's game, 2026-12-24: seat 4 calls 3 a werewolf after 3 has spoken; seat 8 then found 3's reaction "too soft" */
  const ctx = loadAI(), { WW, WWRef } = ctx, w = WW.newGame({ seed: 3, seats: 9 }), base = fakeChat();
  w.roles = ["villager", "villager", "wolf", "seer", "witch", "hunter", "villager", "wolf", "wolf"];
  const G = { w, names: "甲乙丙丁戊己庚辛壬".split(""), mem: {}, minds: [], pend: {} }, act = (a) => { assert.equal(WW.act(w, a), null); G.pend = {}; };
  const turn = async () => { let q = ""; const d = WW.next(w), all = []; await ctx.WWAI.decide(G, d, { lang: "zh", chat: (r) => { all.push(lastMsg(r)); return base(r); } }); q = all; G.pend = {}; return q; };
  act({ target: 0 }); act({ save: true }); act({ target: 2 });
  for (const k of [0, 1, 2]) act({ text: `我是${k + 1}号，过。` });
  act({ text: "我是预言家，3号是狼人", claim: WWRef.heard(w, 3, "我是预言家，3号是狼人", G.names) });
  let q = (await turn())[0];
  assert.match(q, /TODAY'S SPEECHES, one each: seats 1, 2, 3, 4 have spoken and cannot answer anything said after them; now seat 5; still to come: seats 6, 7, 8, 9\./);
  assert.match(q, /Seat 3 has had NO TURN since seat 4 called them a werewolf: they have not failed to answer, they could not, and they get no turn before today's vote\. Do not wait/);
  assert.match(q, /Seer claims: seat 4 \(3 werewolf/, "what the player said counts as a claim, as an AI seat's does");
  assert.match(ctx.WWAI.lookText(G, 4, { k: "player", s: [2] }), /Has had no turn to answer the claim of seat 4 yet\./);
  for (const k of [4, 5, 6, 7, 8]) act({ text: "过。", ...(k === 7 ? { claim: { role: "seer", results: [{ s: 3, wolf: true }] } } : {}) });
  const votes = (await turn()).filter((m) => m.includes("NOW:")); /* not an answer sent back */
  assert.equal(votes.length, 9);
  for (const v of votes) assert.match(v, /went, one each, in this order: seats 1, 2, 3, 4, 5, 6, 7, 8, 9\. Nobody could answer what was said after their own\. Seat 1 had to open the day with nobody heard before: a thin word from them shows nothing\. Seat 3 has had NO TURN since seat 4 .* Seat 4 has had NO TURN since seat 8 /);
  /* a tie between the two: once 3 has spoken again there is nothing left unanswered on 3 */
  act({ votes: [2, 2, 3, 2, 2, 3, 3, 3, null] });
  assert.equal(WW.next(w).pk, true);
  act({ text: "我不是狼。" });
  assert.match((await turn())[0], /, but the tied players, who speak once more\. Now seat 4 speaks again\./);
  assert.deepEqual(same(WWRef.floor(w).unheard), [], "seat 4 is speaking now, seat 3 has answered");
  /* at night and for last words nothing of it is said */
  assert.equal(WWRef.view(w, 0, "last words").floor, null);
});
test("a person's seer claim is read from plain words, and only from plain words", () => {
  const ctx = loadAI(), names = "阿青 老周 小满 大川 米粒 石头 七七 春生 木兰".split(" ");
  const read = (t, day = 1) => { const r = ctx.WWRef.heard({ roles: Array(9).fill("villager"), day }, 3, t, names); return r && r.results.map((x) => (x.wolf ? -1 : 1) * (x.s + 1)); };
  for (const [t, want, day] of [
    ["我是预言家，3号是狼人", [-3]], ["我是预言家，昨晚验了3号，是狼人，大家出3号。", [-3]], ["预言家在此，三号查杀", [-3]], ["我是预言家，小满是狼", [-3]],
    ["我是预言家，第一晚5号金水，昨晚查杀3号", [5, -3], 2], ["我是预言家，3号金水，所以5号是狼人", [3]], ["我是预言家，8号像狼，5号是好人", [5]], ["我是预言家，3号不是狼", [3]],
    ["我是预言家，先不报查验", []], ["我不是预言家，3号是狼人", null], ["4号说我是预言家，3号是狼", null], ["如果我是预言家，3号是狼", null], ["我相信2号是预言家，3号是狼", null], ["我是村民", null],
    ["I'm the seer. I checked 3 and he is a wolf", [-3]], ["I am the seer, seat 5 is good", [5]], ["I'm not the seer, 3 is a wolf", null],
  ]) assert.deepEqual(same(read(t, day)), want, t);
});

test("the seer is told whose check would be a night lost: a rival claim, a player checked before", async () => {
  /* the owner's twelve-seat game, 2026-12-24: he claimed the seer as a werewolf, and the real seer checked him to "make sure" */
  const ctx = loadAI(), { WW } = ctx, w = WW.newGame({ seed: 1, roles: ["idiot", "wolf", "villager", "wolf", "wolf", "villager", "villager", "wolf", "hunter", "seer", "witch", "villager"] });
  const G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split(""), mem: {}, minds: [], pend: {} }, base = fakeChat(), act = (a) => { assert.equal(WW.act(w, a), null); G.pend = {}; };
  const ask = async () => { let q = ""; await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: (r) => { q = q || lastMsg(r); return base(r); } }); G.pend = {}; return q; };
  act({ target: 5 }); act({ save: true });
  assert.doesNotMatch(await ask(), /NOTHING NEW/, "night 1: everybody is unknown");
  act({ target: 6 });
  for (let k = 0; k < 12; k++) {
    const d = WW.next(w);
    act({ text: "过。", ...(d.seat === 9 ? { claim: { role: "seer", results: [{ s: 6, wolf: false }] } } : d.seat === 3 ? { claim: { role: "seer", results: [{ s: 2, wolf: true }] } } : {}) });
  }
  act({ votes: Array(12).fill(null).map((x, k) => (k === 2 ? 3 : 2)) }); act({ text: "冤枉。" });
  act({ target: 11 }); act({});
  const q = await ask();
  assert.match(q, /seat 4 「丁」 also claims the seer\. You are the seer, so that is a lie/);
  assert.match(q, /A CHECK WOULD TELL YOU NOTHING NEW about seat 7 \(checked already\), seat 4 \(claims the seer against you: known to lie\)\. Whose side you do not know: seats 1, 2, 5, 6, 8, 9, 11, 12\./);
  assert.match(q, /Choose one player to check: seats 1, 2, 4, 5/, "the choice stays the seer's");
  /* nobody else is told whose claim is the lie */
  for (const i of [0, 1, 3, 5, 8, 10]) assert.equal(ctx.WWRef.view(w, i, "speech").seer, null);
});

test("a night with nobody dead is the save, and every seat is told so: the werewolves cannot hold a kill back", async () => {
  const ctx = loadAI(), { WW, WWRef } = ctx, base = fakeChat();
  const start = (kill) => { const w = WW.newGame({ seed: 4, seats: 9 }); const wolf = w.roles.indexOf("wolf"), good = w.roles.findIndex((r) => r === "villager"); void wolf;
    assert.equal(WW.act(w, { target: null }), "target", "no empty kill");
    assert.equal(WW.act(w, kill ? { target: good } : { target: null, skip: true }), null); assert.equal(WW.act(w, kill ? { save: true } : {}), null);
    assert.equal(WW.act(w, { target: w.roles.findIndex((r, k) => r !== "seer") }), null); return w; };
  const w = start(true), G = { w, names: "甲乙丙丁戊己庚辛壬".split(""), mem: {}, minds: [] };
  let q = "", sys = "";
  await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: (r) => { q = lastMsg(r); sys = r.messages[0].content; return base(r); } });
  assert.match(sys, /they must, every night/);
  assert.match(q, /PROVEN TO ALL: Nobody died on night 1, so the witch spent her one save that night \(the werewolves must attack every night\): from now on every attack kills\. It is no sign of who anybody is, and the player she saved is not proven good\./);
  assert.match(q, /It is day 1 and little is known: do not guess about the night\./);
  /* a werewolf seat whose line dropped and sat out is the one other way, and then it is not claimed */
  assert.equal(WWRef.proven(start(false)).quiet, null);
});
test("the werewolves may attack one of their own, on every board: saved, the team knows whose trust it bought and nobody else hears of it", async () => {
  /* the owner, 2026-12-24: "统统开放自刀" */
  const ctx = loadAI(), { WW, WWRef } = ctx, base = fakeChat();
  for (const seats of [6, 9, 12]) for (const save of [true, false]) {
    const w = WW.newGame({ seed: 6, seats }), d = WW.next(w), own = d.own[0], G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split("").slice(0, seats), mem: {}, minds: [], pend: {} };
    assert.equal(d.own.join(), w.roles.map((r, k) => k).filter((k) => w.roles[k] === "wolf").join());
    assert.equal(WW.act(w, { target: own }), null); assert.equal(WW.act(w, { save }), null);
    assert.equal(WW.act(w, { target: w.roles.findIndex((r) => r !== "seer" && r !== "wolf") }), null);
    assert.equal(w.alive[own], save);
    w.roles.forEach((r, i) => {
      const v = WWRef.view(w, i, "speech");
      if (r !== "wolf") { assert.equal(v.wolf, null); assert.ok(!v.proven.good[own]); return; }
      assert.deepEqual(same(v.wolf.bait), save ? { s: own, d: 1 } : null);
      if (i !== own) assert.deepEqual(same(v.wolf.mates.find((m) => m.s === own)), { s: own, alive: save, own: !save, poisoned: false });
    });
    while (WW.next(w).kind === "last" || WW.next(w).kind === "speak") {
      const e = WW.next(w); let q = "";
      await ctx.WWAI.decide(G, e, { lang: "zh", chat: (r) => { q = q || lastMsg(r); return base(r); } });
      G.pend = {};
      assert.equal(/THE SAVE BOUGHT TRUST/.test(q), save && w.roles[e.seat] === "wolf", w.roles[e.seat]);
      assert.equal(/most likely good on that night alone/.test(q), w.roles[e.seat] === "witch");
      WW.act(w, { text: "过" });
    }
  }
});
test("the werewolves' prompt offers their own only while the save may still be there, and a coin of the deal says when to try it", async () => {
  const ctx = loadAI(), { WW } = ctx, base = fakeChat();
  let coins = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const w = WW.newGame({ seed, seats: 9 });
    if (ctx.WWRef.view(w, WW.next(w).seats[0], "kill").wolf.ruse) coins++;
  }
  assert.ok(coins > 30 && coins < 70, "about one game in four: " + coins);
  const w = WW.newGame({ seed: 6, seats: 9 }), G = { w, names: "甲乙丙丁戊己庚辛壬".split(""), mem: {}, minds: [], pend: {} }, asked = [];
  const own = WW.next(w).own, pickOwn = (r) => { asked.push(lastMsg(r)); const j = { think: "x", kill: own[1] + 1, say: "自刀" }, p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
  assert.deepEqual(same(await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: pickOwn })), { target: own[1], seer: own[2] }, "and the one who claims the seer is another");
  assert.match(asked[0], /or, for the witch's save and at your own risk, one of you: seats? ?\d|one of you: \d/);
  assert.equal(WW.act(w, { target: own[1] }), null); WW.act(w, { save: true }); WW.act(w, { target: own[0] });
  while (WW.next(w).kind === "speak") WW.act(w, { text: "过" });
  WW.act(w, { votes: Array(9).fill(null) }); G.pend = {}; asked.length = 0;
  const a = await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: pickOwn });
  assert.doesNotMatch(asked[0], /one of you:/);
  assert.ok(!own.includes(a.target), "with the save spent it would only throw a werewolf away: sent back, then the rule bot");
  void base;
});
test("the werewolves agree on night 1 who may claim the seer: every one of them is told by day, and nobody else", async () => {
  /* the owner's twelve-seat game, 2026-12-24: four werewolves each left the claim to another; he: "先商量好" */
  const ctx = loadAI(), { WW, WWRef } = ctx, base = fakeChat();
  for (const seats of [6, 9, 12]) for (const speaks of [true, false]) {
    const w = WW.newGame({ seed: 9, seats }), G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split("").slice(0, seats), mem: {}, minds: [], pend: {} };
    const own = WW.next(w).own, c = own[0], v = w.roles.indexOf("villager"), asked = [];
    const chat = (r) => { asked.push(lastMsg(r)); const j = { think: "x", kill: v + 1, seer: c + 1, say: "先刀他" }, p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
    const a = await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat });
    assert.deepEqual(same(a), { target: v, seer: c });
    assert.match(asked[0], /Agree too who of you will claim the seer if the moment is right/); assert.match(asked[1], /If one of you claims the seer, it is /);
    assert.equal(WW.act(w, a), null); WW.act(w, { save: true }); WW.act(w, { target: v }); G.pend = {};
    const k = w.events.find((e) => e.k === "knife"); assert.equal(k.seer, c); assert.equal(k.to.join(), own.join());
    while (WW.next(w).kind === "speak") {
      const i = WW.next(w).seat, mine = w.roles[i] === "wolf", done = w.events.some((e) => e.k === "speak" && e.s === c); let q = "";
      await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: (r) => { q = q || lastMsg(r); return base(r); } }); G.pend = {};
      const want = !mine ? null : i === c ? /if one of you claims the seer, it is YOU; your teammates will not\. Whether and when is yours to judge/ : !done ? /is the one to claim the seer, if and when they judge it right\. Do not claim it yourself/ : speaks ? /has claimed the seer for you\. Do not claim it yourself/ : /is the one to claim the seer, if and when they judge it right/;
      if (want) assert.match(q, want, `${seats} seats, seat ${i + 1}`); else assert.doesNotMatch(q, /TEAM'S PLAN/);
      assert.equal(WWRef.view(w, i, "speech").wolf === null, !mine);
      WW.act(w, i === c && speaks ? { text: "我是预言家", claim: { role: "seer", results: [{ s: v, wolf: true }] } } : { text: "过" });
    }
  }
  /* out without having claimed: another may */
  const w0 = WW.newGame({ seed: 9, seats: 9 }), o0 = WW.next(w0).own;
  WW.act(w0, { target: w0.roles.indexOf("villager"), seer: o0[0] }); WW.act(w0, { save: true }); WW.act(w0, { target: o0[0] });
  while (WW.next(w0).kind === "speak") WW.act(w0, { text: "过" });
  WW.act(w0, { votes: Array(9).fill(null).map((x, k) => (k === o0[0] ? null : o0[0])) });
  assert.deepEqual(same(WWRef.view(w0, o0[1], "speech").wolf.claimer), { s: o0[0], done: false, gone: true });
  /* said to be nobody, or forgotten: not asked again */
  for (const [seer, want] of [["none", undefined], [undefined, "last"]]) {
    const w = WW.newGame({ seed: 9, seats: 9 }), G = { w, names: "甲乙丙丁戊己庚辛壬".split(""), mem: {}, minds: [], pend: {} }, own = WW.next(w).own; let n = 0;
    const chat = () => { n++; const j = { think: "x", kill: w.roles.indexOf("villager") + 1, seer, say: "" }, p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
    const a = await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat });
    assert.equal(a.seer, want && own[own.length - 1]); assert.equal(n, 2);
  }
});
test("a vote says what an abstention costs, and the poison what waiting costs", async () => {
  /* the owner's twelve-seat game, 2026-12-24: eight abstained and three werewolves voted a villager out; the witch waited until night 4 */
  const ctx = loadAI(), { WW } = ctx, base = fakeChat(), w = WW.newGame({ seed: 8, seats: 12 }), G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split(""), mem: {}, minds: [], pend: {} };
  const ask = async () => { const out = {}; await ctx.WWAI.decide(G, WW.next(w), { lang: "zh", chat: (r) => { const i = +/\d+/.exec(r.who)[0] - 1; out[i] = out[i] || lastMsg(r); return base(r); } }); G.pend = {}; return out; };
  const act = (a) => assert.equal(WW.act(w, a), null), v = w.roles.indexOf("villager"), seer = w.roles.indexOf("seer"), witch = w.roles.indexOf("witch");
  act({ target: v }); assert.doesNotMatch((await ask())[witch], /Waiting is not free/, "night 1 is for the save"); act({ save: true }); act({ target: v });
  while (WW.next(w).kind === "speak") { const q = await ask(), i = WW.next(w).seat; assert.equal(/name the one player you want voted out today/.test(q[i]), i === seer); act({ text: "过" }); }
  const votes = await ask();
  for (const i in votes) assert.equal(/If the good side abstains, their 4 votes decide who goes/.test(votes[i]), w.roles[i] !== "wolf", w.roles[i]);
  act({ votes: Array(12).fill(null) }); act({ target: v });
  assert.match((await ask())[witch], /Waiting is not free: if you are killed tonight the poison is gone/);
});
test("every role has a plan of its own for six, nine and twelve seats, and none names a role that is not at the table", () => {
  const ctx = loadAI(), { WW, WWAI } = ctx, plans = {};
  for (const n of [6, 9, 12]) {
    const w = WW.newGame({ seed: 5, seats: n }), G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split("").slice(0, n), mem: {}, minds: [] };
    w.roles.forEach((r, i) => {
      const s = WWAI.system(G, i, { lang: "zh" }), book = s.slice(s.indexOf("HOW TO PLAY"), s.indexOf("\n\nTHE TABLE"));
      assert.match(book, new RegExp("AT THIS TABLE OF " + { 6: "SIX", 9: "NINE", 12: "TWELVE" }[n]));
      (plans[r] = plans[r] || {})[n] = book.slice(book.indexOf("AT THIS TABLE"));
      if (n === 6) assert.doesNotMatch(s, /hunter|idiot/i);
      if (n === 9) assert.doesNotMatch(s, /idiot/i);
    });
  }
  assert.deepEqual(Object.keys(plans).sort(), ["hunter", "idiot", "seer", "villager", "witch", "wolf"]);
  for (const r in plans) assert.equal(new Set(Object.values(plans[r])).size, Object.keys(plans[r]).length, r);
});

/* the owner's second twelve-seat game (2026-12-24), its shape: seat 6, the seer, calls 5 a werewolf and nobody answers; the table
   waits for 5, abstains and votes 6 out; 5 is poisoned; 7 claims the seer with 6's check and one on 11, the hunter */
function secondGame(ctx) {
  const { WW, WWRef } = ctx, V = "villager", W = "wolf";
  const w = WW.newGame({ seed: 1, roles: [V, V, V, V, W, "seer", W, "witch", "idiot", W, "hunter", W] });
  const G = { w, names: "甲乙丙丁戊己庚辛壬癸子丑".split(""), mem: {}, minds: [], pend: {} };
  const act = (a) => { assert.equal(WW.act(w, a), null); G.pend = {}; };
  const says = (o = {}) => { while (WW.next(w).kind === "speak") act(o[WW.next(w).seat] || { text: "过。" }); };
  act({ target: 2 }); act({ save: true }); act({ target: 4 });
  const steps = {
    day1: () => says({ 5: { text: "5号是狼", claim: { role: "seer", results: [{ s: 4, wolf: true }] } } }),
    night2: () => { act({ votes: [5, 4, null, 4, 5, 4, null, null, 5, null, null, 5] }); act({ text: "5号是狼" }); act({ target: 2 }); act({ poison: 4 }); },
    day2: () => says({ 3: { text: "今天先投9号" }, 6: { text: "今天票子", claim: { role: "seer", results: [{ s: 4, wolf: true }, { s: 10, wolf: true }] } } }),
    day3: () => { act({ votes: [10, 6, null, 6, null, null, 10, 10, 6, 10, 6, 10] }); act({ target: 6 }); act({ text: "过。" }); act({ target: 1 }); act({}); }
  };
  return { w, G, act, says, steps, WWRef };
}
test("a seer claim nobody answers, a check copied from it, and one proven false are tried against the record", async () => {
  const ctx = loadAI(), { w, G, says, act, steps, WWRef } = secondGame(ctx), base = fakeChat();
  const ask = async () => { const all = []; await ctx.WWAI.decide(G, ctx.WW.next(w), { lang: "zh", chat: (r) => { all.push(lastMsg(r)); return base(r); } }); G.pend = {}; G.mem = {}; return all.filter((m) => m.includes("NOW:"))[0]; };
  steps.day1();
  let q = await ask();
  assert.match(q, /Seat 6's claim stands ALONE: were it false, the real seer would have reason to answer it; of the players in, seats 7, 8, 9, 10, 11, 12 have spoken since and none did; seats 1, 2, 3, 4, 5 have had no turn since\. A seer who finds a werewolf says so at once/);
  assert.match(q, /Seat 5 has had NO TURN since seat 6 .* they get no turn before today's vote\. Do not wait to hear them/);
  steps.night2(); steps.day2();
  q = await ask();
  assert.match(q, /Seat 7's verdict on seat 5 had already been given aloud by another seer claim: repeating it proves nothing\. If seat 7's checks are true, they knew on day 1 that seat 5 was a werewolf; that day they did not say so, and abstained/);
  assert.doesNotMatch(q, /ALONE|PROVEN FALSE|If seat 6 was/, "two claims stand: neither is taken for real");
  steps.day3();
  assert.deepEqual(same(WWRef.stories(w).only), { s: 5, bad: [6, 4], left: 2, firm: true, among: [0, 3, 7, 8, 9, 11], by: [0, 4, 8, 11], gone: [], inn: 0 });
  q = await ask();
  assert.match(q, /Seat 7's seer claim is PROVEN FALSE: it called seat 11 a werewolf, now proven good/);
  assert.match(q, /If seat 6 was the real seer, seats 7, 5 are werewolves and exactly 2 more are among seats 1, 4, 8, 9, 10, 12; of these, seats 1, 9, 12 voted seat 6 out/);
  assert.match(q, /seat 4 on day 2 asked for seat 9, voted 7/);
  assert.match(q, /By the one seer claim still standing it is 2: reckon with that/);
  assert.doesNotMatch(q, /Reckon with 4/);
});
test("a speech that asks for a vote on a player who is out goes back, and a vote asked for is read only when plainly said", async () => {
  const ctx = loadAI(), { w, G, steps } = secondGame(ctx), names = G.names, P = (t) => ctx.WWRef.pledge(w, t, names);
  assert.equal(P("我信春生。今天票戊，别分票。"), 4);
  assert.equal(P("先投9号，别分票了"), 8);
  assert.equal(P("我投十二号。"), 11);
  assert.equal(P("I trust 3. Vote seat 4 today."), 3);
  for (const t of ["昨天投了9号", "别投9号", "9号昨天投过6号", "1号首日投己，两票都落在好人身上", "如果投9号就输了", "先听大家说", "I voted for seat 4 yesterday"]) assert.equal(P(t), null, t);
  steps.day1(); steps.night2();
  const base = fakeChat(), asked = [];
  const d = await ctx.WWAI.decide(G, ctx.WW.next(w), { lang: "zh", chat: (r) => { asked.push(lastMsg(r)); return asked.length === 1 ? Object.assign(Promise.resolve({ text: "{}", json: { think: "", say: "今天票5号。", claim: null }, usage: {} }), { stop() {} }) : base(r); } });
  assert.equal(asked.length, 2);
  assert.match(asked[1], /asks for a vote on seat 5, who is out of the game\. Still in: seats 1, 2, 4, 7, 8, 9, 10, 11, 12/);
  assert.ok(d.text);
});

/* the owner's twelve-seat game (2026-12-24): on three days in a row the player voted out was a villager who had been the first to question or
   accuse that day, for "steering the talk", and nobody looked at who had opened or joined those cases */
test("who pressed whom is told to every seat in the same words: who opened a case, how many voices can be werewolves', what became of the last ones", async () => {
  const { pressPositions, position } = await import("../tools/werewolf-ai.mjs");
  const ctx = loadAI(), pos = pressPositions(), now = async (p, day, seat) => {
    const G = position(ctx, p.game, (w) => w.day === day && w.step === "vote"), d = ctx.WW.next(G.w);
    let got = "";
    await ctx.WWAI.decide(G, { ...d, seats: [seat] }, { lang: "zh", chat: (q) => { got = got || lastMsg(q); return fakeChat()(q); } });
    return got.slice(got.lastIndexOf("NOW:"));
  };
  const pressed = (t) => /WHO PRESSED WHOM.*?(?= TODAY'S SPEECHES)/.exec(t)[0];
  const d1 = await now(pos[0], 1, 5), d2 = await now(pos[1], 2, 5), d3 = await now(pos[2], 3, 11);
  assert.match(d1, /today: seat 3 <- 4,5,7,8,9,10,12; seat 4 <- 3; seat 5 <- 7; seat 8 <- 11\. Seat 3 has the most voices against them today, 7; up to 4 of those can be werewolves'/);
  assert.match(d2, /If all 4 werewolves are still in, seat 3, voted out, was good and the case against them was wrong/);
  assert.match(d2, /WHOM THE NIGHT TOOK, and the day before: seat 11 \(night 2\) had pressed or voted for seat 8\./);
  assert.match(d3, /So one of the two is a werewolf: seat 4 if the claim is true, seat 1 if it is false\. Judge the claim first/);
  assert.match(d3, /seat 9 did not vote for seat 2/, "who kept out of a wrong vote, when they are the few");
  assert.match(d3, /seats 3, 2, voted out, were good and the cases against them were wrong; of the players in, seats 4, 5, 10 pressed more than one/);
  /* a claim by the last to speak: that nobody objects is no support, and what its checks say of an earlier day stands beside it */
  assert.match(d3, /Seat 1's claim stands ALONE: .*; but nobody has had a turn since, so that nobody objects shows nothing yet\. A seer who finds a werewolf has every reason to say so at once\. If the claim is true, seats 5, 12 are good: nobody can trust seat 1 and vote for them as well\. If seat 1's checks are true, they knew on day 2 that seat 4 was a werewolf; that day they did not say so, and voted for seat 2/);
  assert.doesNotMatch(d3, /that the claim came early is nothing against it/);
  /* the same words for a werewolf, a villager and the witch; only the good side is asked to weigh two */
  for (const seat of [0, 3, 6]) assert.equal(pressed(await now(pos[1], 2, seat)), pressed(d2));
  assert.match(d2, /weigh two players, not only the one most voices are against/);
  assert.doesNotMatch(await now(pos[1], 2, 0), /weigh two players/);
  /* a player proven good is not among the "if", and a real seer's early claim is still called no sign of a lie */
  assert.doesNotMatch(await now(pos[4], 2, 2), /seat 6, voted out, was good/);
  assert.match(await now(pos.find((p) => /seer says why/.test(p.name)), 1, 1), /that the claim came early is nothing against it/);
  /* the seer with a werewolf nobody has heard of */
  const seer = await now(pos[0], 1, 10);
  assert.match(seer, /Nobody has heard from you that seat 8 is a werewolf/);
  assert.match(seer, /A vote of yours for anybody but seat 8 is one the werewolves gain/);
  const told = await now(pos[8], 1, 10);
  assert.doesNotMatch(told, /Nobody has heard from you/);
  for (const p of pos) for (const i of p.ask) assert.notEqual(p.game.roles[i], "wolf", p.name + ": only the good side is asked");
  for (const p of pos) assert.equal(p.game.roles[p.crowd] === "wolf", !!p.right, p.name);
});
test("whom a speech presses: the model's list only as far as its words bear it out, and a person's only when plainly said", async () => {
  const ctx = loadAI(), { WW, WWAI, WWRef } = ctx, w = WW.newGame({ seed: 1, seats: 6 });
  const names = ["阿青", "老周", "小满", "大川", "米粒", "石头"], G = { w, names, mem: {}, minds: [], pend: {} };
  for (let d = WW.next(w); d.kind !== "speak"; d = WW.next(w)) assert.equal(WW.act(w, d.kind === "witch" ? { save: true } : { target: d.options.find((x) => w.roles[x] !== "wolf") }), null);
  const d = WW.next(w), i = d.seat, o = [0, 1, 2, 3, 4, 5].filter((x) => x !== i);
  const say = async (text, against) => {
    G.pend = {}; G.mem = {};
    const j = { think: "x", say: text, against, claim: null };
    return same((await WWAI.decide(G, d, { lang: "zh", chat: () => { const p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; } })).against || []);
  };
  const n = (x) => x + 1;
  assert.deepEqual(await say(`我怀疑${n(o[0])}号。`, [n(o[0]), n(o[1])]), [o[0]], "a seat the words do not name is left out");
  assert.deepEqual(await say(`${names[o[1]]}你昨晚听到什么了？`, [n(o[1])]), [o[1]], "a question to a player by name");
  assert.deepEqual(await say(`今天投${n(o[2])}号。`, []), [o[2]], "a vote asked for aloud counts, listed or not");
  assert.deepEqual(await say("先听听。", undefined), [], "a model that leaves the field out loses nothing");
  assert.deepEqual(await say(`我怀疑${n(i)}号说的那个人。`, [n(i), 0, 99, "x"]), [], "not itself, and no seat that is not there");
  const me = (t) => same(WWRef.charged(w, i, t, names));
  assert.deepEqual(me(`我怀疑${n(o[0])}号，今天投${n(o[0])}号`), [o[0]]);
  assert.deepEqual(me(`${names[o[1]]}有问题`), [o[1]]);
  assert.deepEqual(me(`I suspect seat ${n(o[2])}, vote ${n(o[2])}`), [o[2]]);
  for (const t of [`${n(o[0])}号没有问题`, `不投${n(o[0])}号`, `如果${n(o[0])}号是狼`, `${n(o[0])}号昨天投了${n(o[1])}号`, `${n(o[0])}号怀疑我`, `你们谁怀疑${n(o[0])}号`, `I don't suspect seat ${n(o[0])}`, "先听大家说"]) assert.deepEqual(me(t), [], t);
});

/* the owner's nine-seat game (2026-12-24): "这边全场唯一预言家，我昨天查了2号是好人" was not read as a claim, so no seat had it on its list, and
   seven of nine voted out the player he had checked good */
test("a claim said the way people say it is read, talk about the seer is not, and a vote against a checked player is called what it is", async () => {
  const { pressPositions, position } = await import("../tools/werewolf-ai.mjs");
  const ctx = loadAI(), { WWRef } = ctx, w = ctx.WW.newGame({ seed: 1, seats: 9 }), names = "甲乙丙丁戊己庚辛壬".split("");
  const me = (t) => { const c = WWRef.heard(w, 0, t, names); return c && c.results.map((r) => (r.s + 1) + (r.wolf ? "w" : "g")).join(","); };
  for (const [t, want] of [["这边全场唯一预言家，我昨天查了2号是好人", "2g"], ["这边预言家，2号金水", "2g"], ["本人预言家，验了4号查杀", "4w"], ["我直接跳预言家，3号金水", "3g"],
    ["昨晚我验了3号，是狼", "3w"], ["我就是全场唯一的预言家", ""], ["Seer here, seat 2 is good", "2g"], ["I checked seat 4: good", "4g"]]) assert.equal(me(t), want, t);
  for (const t of ["预言家也已经验过两轮了", "我觉得1号是预言家", "我信预言家，2号是好人", "1号说他查了2号是好人", "如果我是预言家我会查2号", "我要是预言家，早跳了", "你们说我是预言家", "我不是预言家",
    "我跟预言家走，投3号", "我查了一下3号的发言，像狼", "我没有查过人", "I think the seer is seat 3", "I checked seat 3's votes, looks like a wolf"]) assert.equal(me(t), null, t);
  const p = pressPositions().find((x) => /checked good/.test(x.name)), G = position(ctx, p.game, (x) => x.step === "vote"), d = ctx.WW.next(G.w), got = {};
  await ctx.WWAI.decide(G, d, { lang: "zh", chat: (q) => { got[q.who] = got[q.who] || lastMsg(q); return fakeChat()(q); } });
  assert.match(got.seat3, /Seer claims: seat 1 \(2 good; /);
  assert.match(got.seat3, /If the claim is true, seat 2 is good: nobody can trust seat 1 and vote for that player as well/);
  assert.match(got.seat2, /Seat 1 called you good, and you know that is true/);
  assert.doesNotMatch(got.seat3, /called you/);
  assert.doesNotMatch(got.seat4, /called you good/, "a werewolf is told nothing about itself");
});

/* "finding the werewolves" (2026-12-25): the night's dead are the werewolves' choice, so whom they had been after and who had voted for them is told */
test("the night's dead: whom they were after, who had voted for them; a dead seer claim's own votes are left out", async () => {
  const { pressPositions, position } = await import("../tools/werewolf-ai.mjs"), ctx = loadAI(), at = (name) => {
    const p = pressPositions().find((x) => x.name.includes(name)); return same(ctx.WWRef.cases(position(ctx, p.game, (w) => w.day === p.day && w.step === "vote").w));
  };
  const last = at("three of one voice");
  assert.deepEqual(last.fell.find((o) => o.s === 4), { s: 4, d: 4, t: [2], by: [2, 7, 9] }, "seat 5 was after seat 3, and seats 3, 8 and 10 had voted for them: three werewolves");
  assert.equal(last.fell.some((o) => o.s === 6), false, "nobody still in had voted for the seer, and whom she was after is not why she died");
  const four = last.out.find((o) => o.s === 3);
  assert.deepEqual(four.yes, [2, 9]);
  assert.deepEqual(four.not, [7, 8, 10, 11]);
  const p = pressPositions().find((x) => x.name.includes("three of one voice")), G = position(ctx, p.game, (w) => w.day === 4 && w.step === "vote");
  let got = "";
  await ctx.WWAI.decide(G, { ...ctx.WW.next(G.w), seats: [8] }, { lang: "zh", chat: (q) => { got = got || lastMsg(q); return fakeChat()(q); } });
  assert.match(got, /of the players in, only seats 3, 10 voted for seat 4/);
  assert.match(got, /seat 5 \(night 4\) had pressed or voted for seat 3; had been voted for by seats 3, 8, 10/);
});
test("--press asks at most eight at a time, and one turned away goes again", async () => {
  const { patient } = await import("../tools/werewolf-ai.mjs");
  let on = 0, top = 0, calls = 0; const seen = {};
  const chat = patient(async (q) => {
    calls++; on++; top = Math.max(top, on); await new Promise((r) => setTimeout(r, 1)); on--;
    if (!seen[q.n]) { seen[q.n] = 1; const e = new Error("http 429"); e.code = "busy"; throw e; }
    return { text: String(q.n) };
  }, { sleep: async () => {} });
  const all = await Promise.all(Array.from({ length: 30 }, (_, n) => chat({ n })));
  assert.deepEqual(all.map((r) => r.text), Array.from({ length: 30 }, (_, n) => String(n)));
  assert.equal(calls, 60);
  assert.equal(top, 8);
  const no = patient(async () => { const e = new Error("http 401"); e.code = "offline"; throw e; }, { sleep: async () => {} });
  await assert.rejects(no({}), /401/);
});

/* the owner's twelve-seat game of 2026-12-25 (tools/werewolf-games.json, "hushed"): four good speeches were voided and a canned line said in
   their place, a werewolf gave up a game it had won, nobody ever looked for the seer, and the closing lines remembered a guard */
const storedGame = (name) => JSON.parse(readFileSync(new URL("../tools/werewolf-games.json", import.meta.url), "utf8"))[name];
const answer = (json) => Object.assign(Promise.resolve({ text: JSON.stringify(json), json, usage: {} }), { stop() {} });
async function hushedAt(at, game = "hushed") {
  const { position } = await import("../tools/werewolf-ai.mjs");
  const ctx = loadAI(), G = position(ctx, storedGame(game), at);
  return { ctx, G, w: G.w, d: ctx.WW.next(G.w) };
}
const nowOf = (t) => t.slice(t.lastIndexOf("NOW:"));
async function asks(ctx, G, d, reply) {
  const asked = [], base = fakeChat();
  const a = await ctx.WWAI.decide(G, d, { lang: "zh", chat: (q) => { asked.push(lastMsg(q)); return (reply && reply(q, asked.length)) || base(q); } });
  return { a, asked };
}

test("what somebody voted before is no call to vote today, so a speech about it is not sent back", async () => {
  const { ctx, G, w, d } = await hushedAt((x) => x.day === 3 && x.step === "speak" && x.queue[0] === 7), P = (t) => ctx.WWRef.pledge(w, t, G.names);
  for (const t of ["4号首日投春生，次日投阿青，路线最乱。", "4号木兰，你首日投春生、次日投阿青，每次都跟票。", "他投春生又投阿青", "我不该投小雪，今天想听10号", "我投小雪是跟着6号", "昨天投小雪的人里有狼，5号跟得最顺"]) assert.equal(P(t), null, t);
  assert.equal(P("木兰投春生又投阿青，我投木兰。"), 3);
  assert.equal(P("首日投春生的有4、5、9，今天我倾向投8号。"), 7);
  assert.equal(P("昨天投错了。今天请大家投4号"), 3);
  const say = "我首日弃票是因为信息太少，昨天投小雪是她没方向。木兰次日投阿青，阿青当晚就死了。今天我压木兰。";
  const { a, asked } = await asks(ctx, G, d, () => answer({ think: "", say, claim: null, against: [4] }));
  assert.equal(asked.length, 1, "taken as it is");
  assert.equal(a.text, say);
});
test("a speech wrong twice is said without the wrong sentence; with nothing left the seat is silent, and the table hears it is a fault", async () => {
  const at = (x) => x.day === 3 && x.step === "speak" && x.queue[0] === 7;
  let { ctx, G, d } = await hushedAt(at);
  const r = await asks(ctx, G, d, () => answer({ think: "", say: "木兰昨天的票最怪。今天大家投6号。", claim: "none" }));
  assert.equal(r.asked.length, 2);
  assert.equal(r.a.text, "木兰昨天的票最怪。");
  assert.ok(!r.a.ai, "the seat reads in the events what was left of its words");
  assert.match(G.minds.at(-1).wrong[0], /asks for a vote on seat 6, who is out/);
  ({ ctx, G, d } = await hushedAt(at));
  const m = await asks(ctx, G, d, () => answer({ talk: "?" }));
  assert.deepEqual(same(m.a), { text: "", drop: 2 });
  assert.ok(G.minds.at(-1).raw && G.minds.at(-1).wrong.length === 2, "the export says why");
  assert.equal(ctx.WW.act(G.w, m.a), null);
  G.pend = {};
  const next = await asks(ctx, G, ctx.WW.next(G.w));
  assert.match(next.asked[0], /seat 8 「七七」 could not get a word out \(a technical fault\) and said nothing: it was no choice of theirs and shows nothing about them/);
  ({ ctx, G, d } = await hushedAt(at));
  const long = "木兰的票一直跟着大流走。".repeat(20), cut = await asks(ctx, G, d, () => answer({ think: "", say: long, claim: null }));
  assert.ok(cut.a.text.length <= 200 && cut.a.text.length > 180 && cut.a.text.endsWith("。"), "too long twice: cut at a sentence");
});
test("a werewolf alone with a villager and the open idiot is told no vote can put it out, may not give up, and the tie ends the day", async () => {
  const { ctx, G, w, d } = await hushedAt((x) => x.day === 5 && x.step === "speak" && x.queue[0] === 3);
  const lines = ["我认了，今天就这样。11号的话没有依据。", "好吧我是孤狼。11号的话没有依据。"];
  const { a, asked } = await asks(ctx, G, d, (q, n) => answer({ think: "", say: lines[n - 1], claim: null }));
  assert.match(nowOf(asked[0]), /one of whom \(the idiot\) has no vote, in a runoff either\. NO|one of whom \(the idiot\) has no vote, in a runoff either\. Your votes equal the others': NO VOTE CAN PUT A WEREWOLF OUT NOW if you vote for one of them\. At worst it is a tie, nobody else has a vote to break it, and nobody is out/);
  assert.match(asked[1], /gives up or admits that you are a werewolf/);
  assert.equal(a.text, "11号的话没有依据。");
  const say = async (t) => { const p = await hushedAt((x) => x.day === 4 && x.step === "speak" && x.queue[0] === 3); return (await asks(p.ctx, p.G, p.d, (q, n) => n === 1 && answer({ think: "", say: t, claim: null }))).asked.length; };
  for (const t of ["如果我是狼，我何必投阿青？今天压9号。", "9号说我是狼，没有依据。", "狼在9号和11号里，我和小满的票只是巧合。"]) assert.equal(await say(t), t.includes("我和小满") ? 2 : 1, t);
  assert.equal(await say("狼只剩我和小满了，随你们投。"), 2, "a teammate named");
  assert.equal(ctx.WW.act(w, { text: "过。" }), null);
  assert.equal(ctx.WW.act(w, { votes: w.roles.map((r, x) => (x === 3 ? 10 : x === 10 ? 3 : null)) }), null);
  assert.deepEqual(same(w.events.at(-1)).tied, [3, 10], "no second round of speeches with nobody to vote");
  assert.equal(w.phase, "night");
});
test("nobody has claimed the seer: every seat is told the same, the seer what is lost with it, the werewolves to look for it", async () => {
  let p = await hushedAt((x) => x.day === 4 && x.step === "vote");
  const { asked } = await asks(p.ctx, p.G, p.d), said = asked.filter((t) => /Vote to put/.test(t)).map((t) => /NOBODY HAS CLAIMED THE SEER.*?werewolves are listening\./.exec(nowOf(t))[0]);
  assert.equal(said.length, 5);
  assert.equal(new Set(said).size, 1);
  assert.match(said[0], /in 3 days: the real one is hiding, or died in the night with the checks unsaid: seats 7, 3, 6, 10 had no last words/);
  p = await hushedAt((x) => x.day === 2 && x.step === "speak" && x.queue[0] === 5);
  assert.match(nowOf((await asks(p.ctx, p.G, p.d)).asked[0]), /Nobody has heard that you found seats 10, 9 good either\. You have no last words if you die tonight, and all of it is lost with you: claim today/);
  p = await hushedAt((x) => x.day === 3 && x.step === "wolf");
  assert.match(nowOf((await asks(p.ctx, p.G, p.d)).asked[0]), /FIND THE SEER: none of the others has claimed it/);
  p = await hushedAt((x) => x.day === 1 && x.step === "wolf");
  assert.doesNotMatch(nowOf((await asks(p.ctx, p.G, p.d)).asked[0]), /FIND THE SEER/, "nothing has been said on night 1");
  p = await hushedAt((x) => x.day === 2 && x.step === "speak" && x.queue[0] === 5);
  assert.equal(p.ctx.WW.act(p.w, { text: "我是预言家，10号好人。", claim: { role: "seer", results: [{ s: 9, wolf: false }] } }), null);
  p.G.pend = {};
  assert.doesNotMatch(nowOf((await asks(p.ctx, p.G, p.ctx.WW.next(p.w))).asked[0]), /NOBODY HAS CLAIMED/);
});
test("whoever opens day 1 is asked for no suspicion, and the others hear that they had nothing to go on", async () => {
  let p = await hushedAt((x) => x.day === 1 && x.step === "speak" && x.queue[0] === 0);
  const first = nowOf((await asks(p.ctx, p.G, p.d)).asked[0]);
  assert.match(first, /You open the day and nobody has said a word yet, so nobody can have looked suspicious/);
  assert.doesNotMatch(first, /who has sounded least/);
  p = await hushedAt((x) => x.day === 1 && x.step === "speak" && x.queue[0] === 1);
  assert.match(nowOf((await asks(p.ctx, p.G, p.d)).asked[0]), /Seat 1 had to open the day with nobody heard before: a thin word from them shows nothing\. Who has not spoken yet has done nothing to be suspected of\./);
});
test("a role this game does not have goes back, and the closing lines get the true cards and nights", async () => {
  let p = await hushedAt((x) => x.day === 3 && x.step === "speak" && x.queue[0] === 8);
  const r = await asks(p.ctx, p.G, p.d, () => answer({ think: "", say: "昨晚守卫没守住。今天我压木兰。", claim: null }));
  assert.match(r.asked[1], /there is no 守卫 in this game/);
  assert.equal(r.a.text, "今天我压木兰。");
  p = await hushedAt((x) => x.day === 3 && x.step === "speak" && x.queue[0] === 8);
  assert.equal((await asks(p.ctx, p.G, p.d, () => answer({ think: "", say: "这局没有守卫，别乱猜。", claim: null }))).asked.length, 1, "saying there is none is true");
  p = await hushedAt((x) => x.day === 6 && x.step === "wolf");
  assert.equal(p.ctx.WW.act(p.w, { target: 10 }), null);
  assert.equal(p.w.winner, "wolf");
  p.G.pend = {};
  let q = "";
  const post = await p.ctx.WWAI.after(p.G, { lang: "zh", chat: (x) => { q = q || lastMsg(x); return answer({ think: "刀了真守卫阿青。票型骗过了所有人。", say: "我们刀了守卫。木兰藏到了最后。" }); } }, [4]);
  assert.match(q, /seat 6 「阿青」 预言家/);
  assert.match(q, /seat 9 「冬瓜」 白痴/);
  assert.match(q, /night 3: the werewolves attacked seat 6; the witch poisoned seat 3; the seer found seat 3 a werewolf/);
  assert.match(q, /Nobody ever claimed the seer/);
  assert.deepEqual(same(post), [{ s: 4, text: "木兰藏到了最后。", think: "票型骗过了所有人。" }]);
});

/* the owner's next twelve-seat game (2026-12-25, "kept"): the seer found a werewolf on night 1 and only "suspected" it, six good votes put it out,
   three werewolves and two others abstained, and the table then chased one of the six, the witch */
test("a seer with a werewolf nobody has heard of is asked to claim it, whatever the day; without one the choice stays open", async () => {
  let p = await hushedAt((x) => x.day === 1 && x.step === "speak" && x.queue[0] === 8, "kept");
  let q = nowOf((await asks(p.ctx, p.G, p.d)).asked[0]);
  assert.match(q, /Your speech\. You found seat 8 to be a werewolf and nobody at the table knows it\. Claim the seer now, with your checks in "claim", and ask everybody to vote for seat 8 today/);
  assert.doesNotMatch(q, /If you are not going to claim the seer|Claiming or hidden/);
  assert.equal(p.ctx.WW.act(p.w, { text: "我是预言家，8号是狼，今天投8号。", claim: { role: "seer", results: [{ s: 7, wolf: true }] } }), null);
  p = await hushedAt((x) => x.day === 2 && x.step === "speak" && x.queue[0] === 5); /* the other game's seer has two good checks */
  q = nowOf((await asks(p.ctx, p.G, p.d)).asked[0]);
  assert.match(q, /Claiming or hidden, name the one player you want voted out today/);
  assert.doesNotMatch(q, /You found seat/);
});
test("a vote is read both ways, in the same words for every seat: if a werewolf went out, whoever did not vote for it comes first", async () => {
  let p = await hushedAt((x) => x.day === 2 && x.step === "vote", "kept");
  const lines = (await asks(p.ctx, p.G, p.d)).asked.filter((t) => /Vote to put/.test(t)).map((t) => /If all 4 werewolves are still in.*?(?=TODAY'S SPEECHES)/.exec(nowOf(t))[0]);
  assert.equal(lines.length, 10);
  assert.equal(new Set(lines).size, 1);
  assert.match(lines[0], /seat 8, voted out, was good and the case against them was wrong/);
  assert.match(lines[0], /IF A VOTE WAS RIGHT, for a werewolf seldom votes its own out: if seat 8 was a werewolf \(and they were, if seat 9, killed the night after, was the seer: they had been after seat 8\), look first at seats 1, 2, 4, 7, 12, who did not vote for them, and last at seats 3, 5, 6, 10, 11, who did\./);
  assert.doesNotMatch(lines[0], /Abstained in every vote/, "one vote is no habit");
  p = await hushedAt((x) => x.day === 3 && x.step === "vote", "kept");
  assert.match(nowOf((await asks(p.ctx, p.G, p.d)).asked[0]), /Abstained in every vote so far: seats 2, 4, 7\./);
  assert.match(p.ctx.WWAI.lookText(p.G, 0, { k: "votes", s: [1, 3] }), /The same player in 0 of 2 votes; both abstained in 2\./);
  /* a dead player who had claimed the seer is judged by the claim, not by this guess */
  p = await hushedAt((x) => x.day === 1 && x.step === "speak" && x.queue[0] === 8, "kept");
  const { WW, WWRef } = p.ctx;
  assert.equal(WW.act(p.w, { text: "我是预言家，8号是狼。", claim: { role: "seer", results: [{ s: 7, wolf: true }] } }), null);
  for (let k = 0; k < 3; k++) assert.equal(WW.act(p.w, { text: "投8号。" }), null);
  assert.equal(WW.act(p.w, { votes: p.w.roles.map((r, x) => (x === 7 ? 8 : r === "wolf" ? null : 7)) }), null);
  assert.equal(WW.act(p.w, { text: "再见。" }), null);
  assert.equal(WW.act(p.w, { target: 8 }), null);
  assert.equal(WW.act(p.w, { save: false, poison: null }), null);
  assert.equal(WW.act(p.w, { target: 1 }), null);
  assert.deepEqual(same(WWRef.cases(p.w).out[0].led), []);
});

/* the owner's twelve-seat game on 0.10.6 (2026-12-25): the witch said "老马被救是好事" on day 1 without a claim and was voted out for it */
test("a witch who has not said who she is does not let out whom she saved; with the claim, or in last words, it is hers to say", async () => {
  const at = (x) => x.day === 1 && x.step === "speak" && x.queue[0] === 2, tell = async (say, where = at) => {
    const p = await hushedAt(where, "kept");
    return { ...await asks(p.ctx, p.G, p.d, (q, n) => answer({ think: "", say: n === 1 ? say : "我先看投票。", claim: null })), p };
  };
  for (const t of ["首夜平安，冬瓜被救是好事，但别因此认定谁。", "4号没死，说明不了什么。", "昨晚我救了人，大家别慌。", "我手里还有毒药，狼别太急。", "如果我是女巫，也不会乱说。冬瓜被救说明不了什么。"]) {
    const r = await tell(t);
    assert.equal(r.asked.length, 2, t);
    assert.match(r.asked[1], /lets out what only the witch can know/);
    assert.equal(r.a.text, "我先看投票。");
  }
  for (const t of ["我是女巫，首夜救了冬瓜，今天别投我。", "首夜平安，女巫救了人，4号你怎么看？", "如果我救了人，我不会现在说。", "首夜没死人，救药用掉了。"]) assert.equal((await tell(t)).asked.length, 1, t);
  /* once said, it stays hers; a werewolf's slip is judged as before */
  const day2 = (x) => x.day === 2 && x.step === "speak" && x.queue[0] === 2, p = await hushedAt(day2, "kept");
  p.w.events.find((e) => e.k === "speak" && e.s === 2 && e.d === 1).text = "我是女巫。";
  assert.equal((await asks(p.ctx, p.G, p.d, () => answer({ think: "", say: "冬瓜是我救的，我信他。", claim: null }))).asked.length, 1);
  assert.equal((await tell("冬瓜是首夜被救的人，我信他。", day2)).asked.length, 2, "not on day 2 either, unsaid");
  assert.equal((await tell("首夜救的是冬瓜，怀疑5号。", (x) => x.day === 2 && x.step === "last" && x.queue[0] === 2)).asked.length, 1, "last words");
  /* a saved player killed on a later night: that they were attacked is known to all, that they were saved is not */
  const q = await hushedAt((x) => x.day === 3 && x.step === "speak", "kept"), T = (t) => q.ctx.WWAI.tied(q.G, 8, t);
  assert.equal(T("老马昨晚被刀了，他很可能是预言家。"), false);
  assert.equal(T("老马首夜被救过。"), true);
});
test("a werewolf who votes along with seat 10, 11 or 12 is not read as naming its teammate in seat 1 or 2", async () => {
  /* issue 753: "我和10号" was read as "我和1号", "11号和我" as "1号和我" */
  const ctx = loadAI(), tries = async (say, names = "甲乙丙丁戊己庚辛壬癸子丑".split("")) => {
    const w = ctx.WW.newGame({ seed: 1, roles: ["wolf", "wolf", "wolf", "wolf", "seer", "witch", "hunter", "idiot", "villager", "villager", "villager", "villager"] });
    const G = { w, names, mem: {}, minds: [], pend: {} }, act = (a) => { assert.equal(ctx.WW.act(w, a), null); G.pend = {}; };
    act({ target: 8 }); act({ save: true }); act({ target: 9 });
    while (ctx.WW.next(w).seat !== 2) act({ text: "过。" });
    let k = 0, back = "";
    const chat = (q) => { if (k++) back = lastMsg(q); return answer({ think: "x", say: k > 1 ? "我先听大家的。" : say, claim: null }); };
    await ctx.WWAI.decide(G, ctx.WW.next(w), { lang: "zh", chat });
    return { k, back };
  };
  for (const say of ["1号说得对，我和10号都投8号，8号是狼。", "1号说得对，我跟12号一样，都觉得8号是狼。", "1号说得对，11号和我都投8号，8号是狼。", "2号说得对，12号和我都投8号，8号是狼。"]) {
    const r = await tries(say);
    assert.equal(r.k, 1, say + " " + r.back.slice(-300));
  }
  for (const say of ["我和1号都是狼。", "1号和我是队友，8号是狼。", "我和 2 号都是狼。", "你们猜对了，2号和我是狼。", "甲和我都是狼。"]) {
    const r = await tries(say);
    assert.equal(r.k, 2, say); assert.match(r.back, /ties you to seat [12] as werewolves/);
  }
  const en = await tries("Ash and I are werewolves.", ["Ash", "Bo", "Cy", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo", "Kit", "Lou"]);
  assert.match(en.back, /ties you to seat 1 as werewolves/);
});
test("a game that reaches the last day is a draw: nobody is told that a side won", async () => {
  /* issue 751: a draw was told to every seat as the werewolves' win, on a night that was never played */
  const ctx = loadAI(), { WW } = ctx, w = WW.newGame({ seed: 1, roles: ["villager", "wolf", "seer", "witch", "villager", "wolf"] });
  while (!w.winner) {
    const d = WW.next(w);
    assert.equal(WW.act(w, d.kind === "wolf" ? { target: null, skip: true } : d.kind === "witch" ? {} : d.kind === "seer" ? { target: d.options[0] } : d.kind === "vote" ? { votes: w.roles.map(() => null) } : { text: "过。" }), null, d.kind);
  }
  assert.deepEqual([w.winner, w.day, w.phase, w.events[w.events.length - 1].d], ["draw", 12, "day", 12], "the end belongs to the last day, no night 13 is begun");
  const G = { w, names: "甲乙丙丁戊己".split(""), mem: {}, minds: [], pend: {} }, asked = [];
  const post = await ctx.WWAI.after(G, { lang: "zh", chat: (q) => { asked.push(lastMsg(q)); return answer({ think: "平了。", say: "谁也没赢。" }); } }, [0, 1, 2, 3, 4, 5]);
  assert.equal(post.length, 6);
  for (const q of asked) {
    assert.match(q, /The game is over on day 12: a draw, neither side won\./);
    assert.doesNotMatch(q, /werewolves won|good side won|your side|[Nn]ight 13/);
  }
});
