// Playing a part in the werewolf app (registry/apps/werewolf, docs/design/werewolf.md "Playing a part"): what somebody says of their own card is
// read from the words and is the same record for all; what a seat pretends is a note of its own that nobody else gets; the good side never
// fakes the seer; a part is kept, or taken back aloud. No model here: the answers are written by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadAI, playAI, storyPosition } from "../tools/werewolf-ai.mjs";
import { loadEngine, BLUFFS, bluffRate } from "../tools/werewolf-sim.mjs";

const same = (x) => JSON.parse(JSON.stringify(x)), NAMES = "甲乙丙丁戊己庚辛壬癸子丑".split("");
const NINE = ["villager", "wolf", "seer", "witch", "hunter", "villager", "wolf", "villager", "wolf"];
/* a game played by hand up to somebody's speech on day 2: seat 2 attacked and saved, seat 6 voted out, the seer killed. said: {day: {seat: words}} */
function dayTwo(ctx, seat, said = {}, { roles = NINE, seed = 1 } = {}) {
  const { WW } = ctx, w = WW.newGame({ seed, roles: roles.slice() }), G = { w, names: NAMES.slice(0, roles.length), mem: {}, minds: [], pend: {}, v: 1, level: 0 };
  for (let d = WW.next(w); !(d.kind === "speak" && w.day === 2 && d.seat === seat); d = WW.next(w)) {
    let a;
    if (d.kind === "wolf") a = { target: w.day === 1 ? 0 : 2 };
    else if (d.kind === "witch") a = { save: w.day === 1, poison: null };
    else if (d.kind === "seer") a = { target: 0 };
    else if (d.kind === "vote") a = { votes: w.roles.map((r, x) => (x === 5 ? 0 : 5)) };
    else a = { text: (said[w.day] || {})[d.seat] || "我先听听。" };
    assert.equal(WW.act(w, a), null);
  }
  return G;
}
function answers(...list) {
  const asked = [], chat = (req) => { const j = list[Math.min(asked.length, list.length - 1)]; asked.push(req.messages);
    return Object.assign(Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }), { stop() {} }); };
  return { chat, asked, now: (k = 0) => { const t = asked[k].at(-1).content; return t.slice(t.lastIndexOf("NOW:")); } };
}
const line = (say, more = {}) => ({ think: "", say, against: [], claim: null, as: "good", story: "", ...more });
async function speak(ctx, G, ...list) { const m = answers(...list), a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat: m.chat }); return { a, m, mind: G.minds.at(-1) }; }

test("the card a person names is read from plain words about themselves, not from what is denied, supposed or told of others", () => {
  const { WWRef } = loadAI();
  for (const [t, r] of [["我是猎人，谁投我我带谁。", "hunter"], ["本人平民一张。", "villager"], ["我虽平民，但看得清楚。", "villager"], ["昨天说是平民，其实我是女巫。", "witch"], ["我底牌女巫。", "witch"], ["我跳猎人。", "hunter"], ["猎人是我。", "hunter"],
    ["我是平民，不是女巫。", "villager"], ["我不是女巫。", null], ["如果我是猎人，我早说了。", null], ["你说我是女巫？", null], ["3号说自己是猎人。", null], ["我怀疑4号是猎人。", null], ["我是好人。", null], ["女巫别毒我。", null], ["我信7号是真预言家。", null],
    ["I'm the witch.", "witch"], ["I am just a plain villager.", "villager"], ["If I'm the hunter, I'd shoot.", null], ["I am not the hunter.", null], ["You say I'm the witch.", null]]) assert.equal(WWRef.card(t), r, t);
});
test("what was said of one's own card is one record for the whole table, a change and two of one kind included, and no proof", async () => {
  const ctx = loadAI(), said = { 1: { 0: "我是平民，大家看票型。", 4: "我是平民。" }, 2: { 1: "我是猎人，别投我。", 4: "昨天说平民是藏身份，其实我是猎人。" } }, want = /Said of their own card, their word and no proof: seat 1 villager \(day 1\); seat 2 hunter \(day 2\); seat 5 villager \(day 1\), then hunter \(day 2\)\. Seats 2, 5 all say hunter and there is one\./;
  const G = dayTwo(ctx, 7, said), { m } = await speak(ctx, G, line("我先看2号和5号谁是真猎人。", { against: [2] }));
  assert.match(m.now(), want);
  assert.deepEqual(same(ctx.WWRef.view(G.w, 6, "vote").cards), same(ctx.WWRef.view(G.w, 7, "vote").cards));
  assert.match(ctx.WWAI.lookText(G, 7, { k: "player", s: [4] }), /Said of their own card: villager \(day 1\), then hunter \(day 2\)\./);
});
test("the part a seat plays is its own: told to it again every turn, in no other seat's prompt, in no public event", async () => {
  const ctx = loadAI(), { WW, WWAI } = ctx, MARK = "暗号青石板";
  const w = WW.newGame({ seed: 4, seats: 9 }), G = { w, names: NAMES.slice(0, 9), mem: {}, minds: [], pend: {}, v: 1, level: 0 }, seen = {};
  const chat = (req) => {
    const i = +/\d+/.exec(req.who)[0], text = req.messages.map((x) => x.content).join("\n"), d = WW.next(w), opts = (d.options || [0]).filter((x) => x !== i - 1), pick = opts[(i + w.day) % opts.length] + 1;
    (seen[i] = seen[i] || []).push(text);
    const j = { think: "", kill: pick, save: false, poison: "none", check: pick, vote: pick, shoot: "none", say: "我说完了，看票。", against: [], claim: null, as: "villager", story: MARK + i + "号" };
    return Object.assign(Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }), { stop() {} });
  };
  for (let d = WW.next(w); d && w.day < 4; d = WW.next(w)) { const a = await WWAI.decide(G, d, { lang: "zh", chat }); assert.equal(WW.act(w, a), null); G.pend = {}; }
  let own = 0;
  for (const i in seen) for (const t of seen[i]) for (let k = 1; k <= 9; k++) if (t.includes(MARK + k + "号")) { assert.equal(k, +i, `seat ${i} was told seat ${k}'s part`); own++; }
  assert.ok(own > 10, "and each seat does hear its own");
  assert.doesNotMatch(JSON.stringify(w.events), new RegExp(MARK));
  /* a villager who passes for a villager plays no part, and keeps no note */
  G.minds.filter((m) => m.as).forEach((m) => assert.equal(!!m.story, w.roles[m.s] !== "villager", "seat " + (m.s + 1)));
  assert.ok(seen[w.roles.indexOf("wolf") + 1].some((t) => /THE PART YOU PLAY, known to you alone: you want to pass for a villager \(since day 1\); you are a werewolf\./.test(t)));
});
test("a part is kept, or taken back with a word about it; a silent change goes back once", async () => {
  const ctx = loadAI(), said = { 1: { 1: "我是猎人，别投我。" } };
  let r = await speak(ctx, dayTwo(ctx, 1, said), line("我是女巫，今天投8号。"), line("我是猎人，今天投8号。"));
  assert.equal(r.m.asked.length, 2); assert.match(r.m.asked[1].at(-1).content, /you told the table on day 1 that you are the hunter, and this speech says you are the witch without a word about it/); assert.match(r.a.text, /猎人/);
  assert.match(r.m.now(), /THE PART YOU PLAY, known to you alone: the table heard from you that you are the hunter \(day 1\); you are a werewolf\. Every word has to fit it\./);
  /* a god who hid as a villager comes out: with a word about it at once, without one after being asked */
  r = await speak(ctx, dayTwo(ctx, 4, { 1: { 4: "我是平民。" } }), line("昨天说平民是藏身份，我是猎人。"));
  assert.equal(r.m.asked.length, 1);
  r = await speak(ctx, dayTwo(ctx, 4, { 1: { 4: "我是平民。" } }), line("我是猎人。今天投2号。"), line("昨天是藏身份，我是猎人。今天投2号。"));
  assert.match(r.m.asked[1].at(-1).content, /Say that you hid it, and why/);
  /* twice without it: the truth is said all the same, and so are a seer's checks */
  r = await speak(ctx, dayTwo(ctx, 4, { 1: { 4: "我是平民。" } }), line("我是猎人。今天投2号。"));
  assert.equal(r.a.text, "我是猎人。今天投2号。");
  /* a werewolf that had claimed the seer cannot become a villager */
  const G = dayTwo(ctx, 1, { 1: { 1: "我是预言家，6号是狼。" } }); G.w.events.find((e) => e.s === 1 && e.k === "speak").claim = { role: "seer", results: [{ s: 5, wolf: true }] };
  r = await speak(ctx, G, line("我是平民。今天投8号。"));
  assert.match(r.m.asked[1].at(-1).content, /on day 1 that you are the seer, and this speech says you are a villager.*Keep to what you said/); assert.equal(r.a.text, "今天投8号。");
});
test("no good player pretends to be the seer: it goes back, and a claim that comes along with it is dropped; a werewolf may", async () => {
  const ctx = loadAI(), claim = [{ seat: 2, wolf: true }];
  let r = await speak(ctx, dayTwo(ctx, 7), line("我是预言家，2号是狼。今天投2号。", { claim, as: "seer" }), line("我怀疑2号。今天投2号。", { claim }));
  assert.match(r.m.asked[1].at(-1).content, /you are not the seer, and no good player pretends to be/); assert.equal(r.a.claim, undefined);
  r = await speak(ctx, dayTwo(ctx, 7), line("我是预言家，2号是狼。今天投2号。", { claim }));
  assert.equal(r.a.text, "今天投2号。", "said twice: only what holds is said"); assert.equal(r.a.claim, undefined);
  r = await speak(ctx, dayTwo(ctx, 1), line("我是预言家，8号是狼。今天投8号。", { claim: [{ seat: 8, wolf: true }] }));
  assert.equal(r.m.asked.length, 1); assert.equal(r.a.claim.results.length, 1);
});
test("a villager may be asked to draw the night's kill: only a villager, from day 2, at nine and twelve, one at a time, never the last one", () => {
  const ctx = loadAI(), { WW, WWRef } = ctx, per = [];
  for (const seats of [6, 9, 12]) for (let seed = 1; seed <= 150; seed++) {
    const w = WW.newGame({ seed, seats }), vs = [...w.roles.keys()].filter((x) => w.roles[x] === "villager");
    for (let i = 0; i < seats; i++) assert.ok(!WWRef.view(w, i, "speech").lure, "day 1");
    w.day = 2; w.phase = "day"; w.step = "speak"; w.queue = [];
    let n = 0;
    for (let i = 0; i < seats; i++) if (WWRef.view(w, i, "speech").lure) { n++; assert.equal(w.roles[i], "villager"); assert.ok(seats > 6); assert.ok(!WWRef.view(w, i, "vote").lure); }
    if (seats > 6) per.push(n);
    /* somebody already shows as a god: one is enough */
    w.events.push({ k: "speak", s: vs[0], d: 2, ph: "day", text: "我是女巫。" });
    vs.slice(1).forEach((i) => assert.ok(!WWRef.view(w, i, "speech").lure));
  }
  const mean = per.reduce((a, b) => a + b, 0) / per.length;
  assert.ok(mean > 0.75 && mean < 1.3, "about one villager a game: " + mean);
});
test("a good player with a part hears when to stop: in last words, and once the night a villager was to draw is over", async () => {
  const ctx = loadAI(), G = dayTwo(ctx, 7, { 1: { 7: "我是女巫。" } });
  const { m } = await speak(ctx, G, line("我说过是女巫，其实我是平民，替神挡刀。"));
  assert.match(m.now(), /the table heard from you that you are the witch \(day 1\); you are a villager\..*TIME FOR THE TRUTH/);
  /* a god who passes for a villager may go on */
  const h = await speak(ctx, dayTwo(ctx, 4, { 1: { 4: "我是平民。" } }), line("我还是那句话，看票。", { as: "villager" }));
  assert.match(h.m.now(), /you are the hunter\. Keep to it, or take it back openly/); assert.doesNotMatch(h.m.now(), /TIME FOR THE TRUTH/);
  /* last words */
  const w = G.w; w.step = "last"; w.queue = [7]; w.afterLast = "night"; G.pend = {};
  assert.match((await speak(ctx, G, line("我是平民，替神挡刀。"))).m.now(), /You are out and gain nothing by it now: tell the table what you really are/);
});
test("whoever holds the card hears of the others who name it; the werewolves are told a god's word may be bait; a werewolf playing the witch may say whom she saved", async () => {
  const ctx = loadAI(), said = { 1: { 0: "我是女巫。" } }, G = dayTwo(ctx, 3, said);
  let r = await speak(ctx, G, line("我先看票。"));
  assert.match(r.m.now(), /Seat 1 also says witch, and you are the witch\..*do not poison for that alone/);
  assert.doesNotMatch((await speak(ctx, dayTwo(ctx, 4, said), line("我先看票。"))).m.now(), /also says witch/, "nobody else is told");
  assert.deepEqual(same(ctx.WWRef.view(G.w, 1, "kill").wolf.gods), [{ s: 0, r: "witch" }]);
  /* seat 1 was attacked and saved on night 1: from any other werewolf a slip, from one who plays the witch her own story */
  const slip = "1号首夜被救过，我信1号。今天投8号。";
  r = await speak(ctx, dayTwo(ctx, 1), line(slip), line("今天投8号。"));
  assert.equal(r.m.asked.length, 2);
  r = await speak(ctx, dayTwo(ctx, 1, { 1: { 1: "我是女巫，先不说救了谁。" } }), line(slip));
  assert.equal(r.m.asked.length, 1); assert.match(r.m.now(), /FOR YOUR WITCH STORY: on the night nobody died the witch saved seat 1/);
});
test("an answer with no part, or a nonsense one, is as good as any: nothing goes back for it", async () => {
  const ctx = loadAI();
  for (const more of [{ as: undefined, story: undefined }, { as: 7, story: { a: 1 } }, { as: "守卫" }, { as: null }]) {
    const { m, mind } = await speak(ctx, dayTwo(ctx, 7), line("今天投2号。", more));
    assert.equal(m.asked.length, 1); assert.equal(mind.as, "good"); assert.equal(mind.story, undefined);
  }
  const { mind } = await speak(ctx, dayTwo(ctx, 7), line("今天投2号。", { as: "猎人", story: "枪留给2号。" }));
  assert.equal(mind.as, "hunter"); assert.equal(mind.story, "枪留给2号。");
});
test("at six seats no prompt names a hunter or an idiot to pretend to be", () => {
  const ctx = loadAI(), w = ctx.WW.newGame({ seed: 1, seats: 6 }), G = { w, names: NAMES.slice(0, 6), minds: [], mem: {} };
  for (let i = 0; i < 6; i++) assert.doesNotMatch(ctx.WWAI.system(G, i, { lang: "zh" }), /hunter|idiot|undefined/i);
  assert.match(ctx.WWAI.system(storyPosition(ctx), 1, { lang: "zh" }), /take you for the witch, the hunter or the idiot, by a hint/);
});
test("between rule bots: hiding which card is a god's is worth most, a villager drawing the kill helps while villagers can be spared (--bluffs)", () => {
  const eng = loadEngine(), rate = (id, n = 12) => bluffRate(eng, BLUFFS.find((b) => b.id === id), 0.55, 1200, 1, n);
  const usual = rate("nobody-bluffs");
  assert.ok(rate("gods-in-the-open") > usual + 0.02); assert.ok(rate("gods-blend-in") < usual - 0.02); assert.ok(rate("lure-spare") < usual - 0.02);
});
