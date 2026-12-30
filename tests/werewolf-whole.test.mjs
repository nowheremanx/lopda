// The werewolf app (registry/apps/werewolf): thoughts and speeches are not broken off in mid-sentence, a seat remembers its own words behind a
// long thought, and a hunter's last words stand by the shot. No model here: the answers are written by hand (owner's game of 2026-12-30).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadAI, showcase } from "../tools/werewolf-ai.mjs";

const NAMES = "甲乙丙丁戊己庚辛壬癸子丑".split(""), NINE = ["villager", "wolf", "seer", "witch", "hunter", "villager", "wolf", "villager", "wolf"];
function answers(...list) {
  const asked = [], chat = (req) => { const j = list[Math.min(asked.length, list.length - 1)]; asked.push(req.messages);
    return Object.assign(Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }), { stop() {} }); };
  return { chat, asked, now: (k = 0) => { const t = asked[k].at(-1).content; return t.slice(t.lastIndexOf("NOW:")); } };
}
const line = (say, more = {}) => ({ think: "", say, against: [], claim: null, as: "good", story: "", ...more });
/* day 1, everybody votes for `out`; stops before the first decision of this kind */
function until(ctx, kind, { out = 4, roles = NINE } = {}) {
  const { WW } = ctx, w = WW.newGame({ seed: 1, roles: roles.slice() }), G = { w, names: NAMES.slice(0, roles.length), mem: {}, minds: [], pend: {}, v: 1, level: 0 };
  for (let d = WW.next(w); d.kind !== kind; d = WW.next(w)) {
    const a = d.kind === "wolf" ? { target: 0 } : d.kind === "witch" ? { save: true, poison: null } : d.kind === "seer" ? { target: 0 } : d.kind === "vote" ? { votes: w.roles.map((r, x) => (x === out ? 0 : out)) } : { text: "我先听听。" };
    assert.equal(WW.act(w, a), null);
  }
  return G;
}
async function act(ctx, G, lang, ...list) {
  const m = answers(...list), a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang, chat: m.chat });
  return { a, m, mind: G.minds.at(-1) };
}
const S = "大鹏第一天弃票，今天突然跳预言家，转变突兀。";

test("a thought that runs over what was asked is kept whole; one without end stops at the end of a sentence", async () => {
  for (const [lang, one, ask] of [["zh", S, 160], ["en", "Seat ten kept quiet on day one and now claims the seer. ", 560]]) {
    const ctx = loadAI(), long = one.repeat(Math.ceil(ask * 1.6 / one.length)).trim();
    assert.ok(long.length > ask);
    const { mind, m } = await act(ctx, until(ctx, "speak"), lang, line("我先听。", { think: long }));
    assert.equal(mind.think, long); assert.equal(m.asked.length, 1, "and it is not asked again for it");
    assert.match(m.asked[0][0].content, new RegExp(`at most ${ask} characters, shorter is fine`), "the prompt asks for no more than before");
    const endless = (await act(ctx, until(ctx, "speak"), lang, line("我先听。", { think: one.repeat(60) }))).mind.think;
    assert.ok(endless.length > ask * 2 && /[。.]$/.test(endless) && (one.repeat(60)).startsWith(endless), endless.slice(-20));
  }
});
test("whole(): a sentence end, else a comma and a mark that it broke off; never over the limit, never half a letter", () => {
  const { whole } = loadAI().WWAI;
  assert.equal(whole(S.repeat(3), 60), S.repeat(2)); assert.equal(whole("短的，没有句号", 60), "短的，没有句号");
  assert.equal(whole("他说「我是狼。」" + "啊".repeat(20), 12), "他说「我是狼。」");
  assert.match(whole("铁柱今天跟票，".repeat(20), 40), /^(铁柱今天跟票，)+铁柱今天跟票……$/);
  assert.match(whole("The rate was 3.5 of 9 and the seer says nothing about it at all", 30), /^The rate was 3\.5 of 9.*…$/);
  for (const t of ["啊".repeat(99), "😀".repeat(50), "a".repeat(99)]) { const x = whole(t, 41); assert.ok(x.length <= 41 && /…$/.test(x) && !/[\ud800-\udbff]…/.test(x), x); }
});
test("a speech a little over is said as it is; far over it goes back once, and what comes back is not cut at the number in the prompt", async () => {
  const ctx = loadAI(), a120 = S.repeat(5), a170 = S.repeat(7).slice(0, -S.length) + S, over = S.repeat(12);
  assert.ok(a120.length > 100 && a120.length < 140 && a170.length > 140 && a170.length < 200);
  let r = await act(ctx, until(ctx, "speak"), "zh", line(a120));
  assert.equal(r.a.text, a120); assert.equal(r.m.asked.length, 1); assert.equal(r.a.ai, 1);
  r = await act(ctx, until(ctx, "speak"), "zh", line(a170));
  assert.equal(r.a.text, a170); assert.equal(r.m.asked.length, 2); assert.equal(r.a.ai, 1);
  assert.match(r.m.asked[1].at(-1).content, new RegExp(`"say" is ${a170.length} characters long and may have 100: say the same in fewer whole sentences\\.`));
  r = await act(ctx, until(ctx, "speak"), "zh", line(over));
  assert.ok(r.a.text.length <= 200 && r.a.text.endsWith("。") && over.startsWith(r.a.text));
});
test("a long thought pushes no speech out of the seat's own conversation, which stays as long as it was", async () => {
  const ctx = loadAI(), G = until(ctx, "speak"), say = "Seat ten claimed the seer only after the vote had turned on them. ".repeat(6).trim();
  await act(ctx, G, "en", line(say, { think: "I weigh seat ten against seat three before I say anything. ".repeat(14).trim() }));
  const kept = G.mem[0].msgs.at(-1).content, j = JSON.parse(kept);
  assert.equal(j.say, say); assert.ok(kept.length <= 600 && j.think.length > 40, kept);
});

const REASON = "辛附和丑，理由空洞，还急着推我出局，我射他。";
async function shot(ctx, { think = REASON, t = 8 } = {}) {
  const G = until(ctx, "shot"), r = await act(ctx, G, "zh", { think, shoot: t });
  assert.equal(ctx.WW.act(G.w, r.a), null); assert.equal(ctx.WW.next(G.w).kind, "last");
  return G;
}
test("the hunter's last words are asked for with the shot and the reason it had, and nobody is told the card", async () => {
  const ctx = loadAI(), G = await shot(ctx), { m, a } = await act(ctx, G, "zh", line("我是猎人，我带走8号，因为他理由空洞还急着推我。下一个看2号。"));
  assert.equal(m.asked.length, 1); assert.match(a.text, /带走8号/);
  assert.match(m.now(), /Your shot took seat 8 「辛」 with you\. You chose them on purpose; nobody has been told their card, you neither, and nothing has shown the shot to be wrong\. So stand by it/);
  assert.ok(m.now().includes("What you thought when you shot, for you alone: 「" + REASON + "」"));
  assert.match(m.asked[0].at(-1).content, /You \(seat 5 「戊」\) were the hunter and shot seat 8 「辛」, who is out\./);
  assert.doesNotMatch(m.now(), /seat 8[^.]*(is|was) (a |the )?(werewolf|villager|good)/i);
  /* the same words whatever the card was */
  const wolf = NINE.slice(); wolf[7] = "wolf"; wolf[8] = "villager";
  const G2 = until(ctx, "shot", { roles: wolf }); ctx.WW.act(G2.w, (await act(ctx, G2, "zh", { think: REASON, shoot: 8 })).a);
  assert.equal((await act(ctx, G2, "zh", line("我带走8号。"))).m.now(), m.now());
});
test("the reason is the hunter's own: no other seat hears it, and the table is told the shot proves nothing either way", async () => {
  const ctx = loadAI(), { WW } = ctx, G = await shot(ctx);
  assert.equal(WW.act(G.w, (await act(ctx, G, "zh", line("我带走8号，下一个看2号。"))).a), null);
  let n = 0;
  for (let d = WW.next(G.w); d && G.w.day < 3 && n < 30; d = WW.next(G.w)) {
    const o = (d.options || [0]).filter((x) => x !== d.seat), pick = o[0] + 1, m = answers({ ...line("我先听听。"), kill: pick, check: pick, vote: "abstain", shoot: "none", save: false, poison: "none" });
    const a = await ctx.WWAI.decide(G, d, { lang: "zh", chat: m.chat }); G.pend = {};
    for (const q of m.asked) { const all = q.map((x) => x.content).join("\n"); assert.ok(!all.includes(REASON)); if (d.kind === "speak") { n++; assert.match(all, /nobody has seen that card, so it proves neither that the shot hit a werewolf nor that it was a mistake/); } }
    assert.equal(WW.act(G.w, a), null);
  }
  assert.ok(n > 3);
});
test("last words that call the shot a mistake go back once with the reason why; said again, that sentence is left out", async () => {
  const ctx = loadAI(), slip = "我是猎人，被九票投出。辛是被我误射的，抱歉。投我的人中必有狼。", good = "我是猎人，带走8号是因为他急着推我。投我的人中必有狼。";
  let r = await act(ctx, await shot(ctx), "zh", line(slip), line(good));
  assert.equal(r.a.text, good); assert.equal(r.m.asked.length, 2);
  assert.match(r.m.asked[1].at(-1).content, /calls your own shot a mistake, and nothing has shown that it was/);
  r = await act(ctx, await shot(ctx), "zh", line(slip));
  assert.equal(r.a.text, "我是猎人，被九票投出。投我的人中必有狼。");
});
test("a hunter who shot the idiot with the card open may say sorry, and one who kept the shot is asked as before", async () => {
  const ctx = loadAI(), { WW } = ctx, roles = ["villager", "wolf", "idiot", "witch", "hunter", "seer", "wolf", "villager", "wolf", "wolf", "villager", "villager"], G = until(ctx, "vote", { roles });
  WW.act(G.w, { votes: roles.map((r, x) => (x === 2 ? 0 : 2)) });
  for (let d = WW.next(G.w); d.kind !== "shot"; d = WW.next(G.w)) WW.act(G.w, d.kind === "wolf" ? { target: 0 } : d.kind === "witch" ? { save: false, poison: null } : d.kind === "seer" ? { target: 1 } : d.kind === "vote" ? { votes: roles.map((r, x) => (x === 4 ? 1 : x === 2 || !G.w.alive[x] ? null : 4)) } : { text: "过。" });
  WW.act(G.w, (await act(ctx, G, "zh", { think: "", shoot: 3 })).a);
  const say = "我是猎人，3号是我误射的，抱歉。", r = await act(ctx, G, "zh", line(say));
  assert.match(r.m.now(), /The table knows that player to be good, so own the shot in a few words/); assert.equal(r.a.text, say);
  const K = until(ctx, "shot"); WW.act(K.w, (await act(ctx, K, "zh", { think: "没把握。", shoot: "none" })).a);
  const k = await act(ctx, K, "zh", line("我是好人，看票型。"));
  assert.match(k.m.now(), /You are out\. Say your last words\. If you claim/); assert.doesNotMatch(k.m.now(), /Your shot took/);
});
test("what counts as calling the shot a mistake", () => {
  const { disowns } = loadAI().WWAI;
  for (const t of ["可乐是被我误射的，抱歉。", "我不小心走火了。", "我带错人了，对不起。", "可能是我射错了。", "我误杀了11号。", "I shot seat 11 by mistake.", "I accidentally shot seat 11.", "My shot was a mistake."]) assert.ok(disowns(t), t);
  for (const t of ["我没有带错人。", "这一枪不是误射。", "如果我带错了，请替我找出狼。", "你们误杀了猎人。", "大家投错了人。", "他们把我误杀了。", "我带走11号，他理由空洞。", "I shot seat 11 because he pushed the vote.", "It was not a mistake that I shot seat 11.", "You made a mistake voting for me."]) assert.ok(!disowns(t), t);
  const kept = Object.values(JSON.parse(readFileSync(new URL("../tools/werewolf-games.json", import.meta.url), "utf8")));
  for (const g of [showcase(undefined, 0), showcase(undefined, 1), ...kept]) for (const e of g.events) if (e.text) assert.ok(!disowns(e.text), "said in a real game: " + e.text);
});
