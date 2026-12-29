// The werewolf app (registry/apps/werewolf) with models that misbehave (docs/design/werewolf.md, 0.10.14). Two rules: a line that
// fails is declared as a drop, whatever the reason, and never played by a rule bot in silence; and a careless model that gets it
// right in the end loses no turn and no speech. The stand-ins are carelessChat in tools/werewolf-ai.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadAI, playAI, carelessChat, HABITS, storyPosition, storyTrial, showcase } from "../tools/werewolf-ai.mjs";

const NAMES = "甲乙丙丁戊己庚辛壬癸子丑".split("");
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const list = (g, k) => g.minds.filter((m) => m.via === k);

/* ---------- careless models: the gate in front of every change to the prompts ---------- */
for (const habit of [...HABITS, "mixed"]) test(`a table of careless models (${habit}): nothing falls to a rule bot and no speech is lost`, async () => {
  for (const seats of [6, 9, 12]) for (const level of [0, 1, 2]) {
    const ctx = loadAI(), lang = (seats / 3 + level) % 2 ? "en" : "zh", where = `${habit}, ${seats} seats, level ${level}, ${lang}`;
    ctx.level = level;
    const { G, winner } = await playAI(ctx, { seed: seats * 10 + level, seats, lang, chat: carelessChat(habit) });
    assert.ok(winner, where);
    const lost = G.minds.filter((m) => m.via !== "ai");
    assert.deepEqual(lost, [], where + ": a turn was not the model's own");
    assert.ok(!G.w.events.some((e) => e.drop), where + ": a speech was lost");
    const talk = G.w.events.filter((e) => ["speak", "pk", "last"].includes(e.k)), max = (e) => ctx.WWAI.LIM[lang][e.k === "last" ? "last" : "say"];
    assert.ok(talk.length && talk.every((e) => e.text.trim().length > 3 && e.text.length <= max(e)), where + ": every speech says something, inside the limit");
    const sentBack = G.minds.filter((m) => m.wrong), looks = G.minds.reduce((n, m) => n + (m.looks || []).length, 0);
    /* a model that answers at once, or copies the format it is shown, has done nothing wrong: the prompt must let it through the first time */
    if (habit === "atonce" || habit === "literal") assert.deepEqual(sentBack, [], where + ": sent back for following the prompt");
    if (habit === "wrong") assert.ok(sentBack.length > G.minds.length / 3, where + ": the stand-in does get it wrong first");
    if (level && habit !== "atonce") assert.ok(looks > 0, where + ": and does look things up");
  }
});
test("a speech in one long sentence is cut at a comma, not lost; one that breaks a rule on the way is still not said", async () => {
  const ctx = loadAI(), { WW, WWAI } = ctx;
  const speech = async (say) => {
    const w = WW.newGame({ seed: 1, seats: 6, roles: ["wolf", "villager", "seer", "witch", "wolf", "villager"] }), G = { w, names: NAMES.slice(0, 6), mem: {}, minds: [], pend: {} };
    for (let d = WW.next(w); d.kind !== "speak"; d = WW.next(w)) { WW.act(w, d.kind === "wolf" ? { target: 5 } : d.kind === "witch" ? { save: true } : { target: 0 }); }
    const chat = () => { const j = { think: "", say, against: [], claim: null }; return Object.assign(Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }), { stop() {} }); };
    return { a: await WWAI.decide(G, WW.next(w), { lang: "zh", chat }), G };
  };
  const ok = await speech(Array(20).fill("这一轮的票型我还没看明白").join("，"));
  assert.match(ok.a.text, /^这一轮的票型我还没看明白，.*这一轮的票型我还没看明白。$/);
  assert.ok(ok.a.text.length <= 100 && ok.a.text.length > 80 && !ok.a.ai, ok.a.text);
  /* seat 1 is a werewolf: the whole sentence gives up, so nothing of it is said */
  const no = await speech("我认了我就是狼，" + Array(20).fill("这一轮的票型我还没看明白").join("，"));
  assert.equal(no.a.drop, 2);
});

/* ---------- a line that fails ---------- */
/* every reason PAD.ai can give (sdk/pad-shim.js); a code added there has to be given words and a place here */
const CODES = [...read("sdk/pad-shim.js").match(/var AI_CODES = \[([^\]]+)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
/* stopped is the app's own doing, badjson is an answer (sent back once), blind needs a picture and this app sends none */
const DROPS = CODES.filter((c) => !["stopped", "badjson", "blind", "nokey", "denied"].includes(c));
const failing = (code) => () => Object.assign(Promise.reject(Object.assign(new Error(code), { code, text: "?" })), { stop() {} });
/* the game played by the stand-in up to the first decision of this kind, which then fails with code */
async function failAt(kind, code, { fresh = false } = {}) {
  const ctx = loadAI(), { WW, WWAI, WWBots } = ctx, w = WW.newGame({ seed: 3, seats: 9 }), G = { w, names: NAMES.slice(0, 9), mem: {}, minds: [], pend: {} };
  let d = WW.next(w), first = !fresh;
  for (; d.kind !== kind; d = WW.next(w)) {
    const a = first ? await WWAI.decide(G, d, { lang: "zh", chat: carelessChat("atonce"), drops: true }) : WWBots.decide(w, d, () => 0.3, WWAI.BOT, {});
    first = false;
    assert.equal(WW.act(w, a), null); G.pend = {};
  }
  let e = null, a = null;
  try { a = await WWAI.decide(G, d, { lang: "zh", chat: failing(code), drops: true }); } catch (x) { e = x; }
  return { G, a, e };
}
test("whatever stops a line is a drop, by day and by night: the game stops, nobody speaks or acts in the seat's place", async () => {
  assert.ok(["rate", "server", "credit", "key", "empty", "http", "offline", "timeout", "busy", "over", "off", "noline"].every((c) => DROPS.includes(c)), DROPS.join());
  for (const code of [...DROPS, "somethingnew"]) for (const kind of ["wolf", "witch", "seer", "speak", "vote", "last"]) {
    const { G, a, e } = await failAt(kind, code), at = code + " at " + kind;
    assert.equal(a, null, at);
    assert.equal(e.code, "drop", at); assert.equal(e.why, code, at);
    assert.ok(G.skip === undefined && Object.keys(G.pend).length === 0, at + ": the turn is still open");
    assert.ok(list(G, "drop").length > 0 && list(G, "drop").every((m) => m.why === code), at);
    assert.equal(list(G, "fallback").length, 0, at);
  }
});
test("with no AI at all the game is a bot game; a line lost after an AI has spoken is a drop, no key and no leave included", async () => {
  for (const code of ["nokey", "denied"]) {
    const none = await failAt("speak", code, { fresh: true });
    assert.equal(none.e, null, code); assert.ok(none.a.text); assert.equal(list(none.G, "fallback").pop().why, code);
    const lost = await failAt("speak", code);
    assert.equal(lost.e.code, "drop", code); assert.equal(lost.e.why, code);
  }
  /* two answers with no JSON in them: the model's fault, not the line's */
  const bad = await failAt("speak", "badjson");
  assert.equal(bad.e, null); assert.equal(bad.a.drop, 2);
});
test("every reason has words in both languages", () => {
  const src = read("registry/apps/werewolf/src/text.js"), rows = [...src.matchAll(/\n\s+why: \{([^}]+)\}/g)].map((m) => m[1]);
  assert.equal(rows.length, 2);
  for (const row of rows) for (const c of [...DROPS, "none", "nokey", "denied", "invalid", "badjson"]) assert.match(row, new RegExp(`\\b${c}: "[^"]+"`), c);
});

/* ---------- a fake seer stays the seer (issue 734) ---------- */
/* a model that gives these answers one after the other; asked holds what it was sent */
function answers(...list) {
  const asked = [], chat = (req) => { const j = list[Math.min(asked.length, list.length - 1)]; asked.push(req.messages);
    return Object.assign(Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }), { stop() {} }); };
  return { chat, asked };
}
const HELD = [{ seat: 6, wolf: true }];
test("a werewolf who has claimed the seer is told its story so far and never to say that it did not check; one who has not, is not", async () => {
  for (const lang of ["zh", "en"]) {
    const ctx = loadAI(), m = answers({ think: "", say: lang === "zh" ? "我是预言家，今天先投8号。" : "I am the seer. Vote for seat 8 today.", against: [8], claim: HELD });
    await ctx.WWAI.decide(storyPosition(ctx, lang), ctx.WW.next(storyPosition(ctx, lang).w), { lang, chat: m.chat });
    assert.equal(m.asked.length, 1, "nothing to send back");
    const all = m.asked[0].map((x) => x.content).join("\n");
    assert.match(all, /A real seer checks somebody EVERY night.*never say or hint that you did not check/);
    assert.match(all, /YOUR SEER STORY as the table has it: seat 6 werewolf, first told on day 1\. It is day 2 and a seer has a check for every night/);
  }
  const ctx = loadAI(), G = storyPosition(ctx);
  assert.doesNotMatch(ctx.WWAI.system(G, 1, { lang: "zh" }), /ONCE YOU HAVE CLAIMED, you are the seer/, "a villager hears nothing of it");
});
test("a fake seer that says it did not check is sent back once, and its checks survive a second answer that leaves them out", async () => {
  const slip = "我是预言家，昨晚没查，因为想再听一轮发言。我建议今天投8号，大家一起走。", ctx = loadAI();
  const m = answers({ think: "", say: slip, against: [8], claim: HELD }, { think: "", say: "我是预言家，6号是狼，昨晚的结果我先不说。今天投8号。", against: [8], claim: null });
  const G = storyPosition(ctx), a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat: m.chat });
  assert.equal(m.asked.length, 2);
  assert.match(m.asked[1].at(-1).content, /a seer checks somebody every night.*Leave your checks in "claim".*"claim": null or \[/s, "the word on it shows the whole format");
  assert.deepEqual(JSON.parse(JSON.stringify(a.claim.results)), [{ s: 5, wolf: true }]);
  assert.match(a.text, /先不说/);
  /* wrong twice: that sentence is not said, the rest and the checks are */
  const b = await storyTrial(loadAI(), { chat: answers({ think: "", say: slip, against: [8], claim: HELD }).chat });
  assert.equal(b.text, "我建议今天投8号，大家一起走。"); assert.equal(b.checks, 1); assert.ok(b.firstSlip && !b.slip);
});
test("what counts as saying so: about oneself and the night, never about others, a named seat or a supposed case", () => {
  const { WWAI } = loadAI(), G = { names: "阿青 老周 小满 大川 米粒 石头 七七 春生 木兰 可乐 花卷 团子".split(" ") };
  for (const t of ["昨晚我忘了验人。", "昨晚没来得及验，今天先听大家的。", "为了多听一轮，我昨晚没验。", "我建议投8号，昨晚没查。", "昨晚和前天我都在验证逻辑，查验时机由我定。", "昨晚我选择不查，想再听听。", "昨晚我没有查验任何人。",
    "3号，我昨晚没查，别问了。", "I am the seer. I didn't check last night because I wanted to listen.", "I skipped my check to hear more.", "I forgot to check."]) assert.ok(WWAI.skipsCheck(G, t), t);
  for (const t of ["预言家不可能没查。", "他不是没查，是不敢报。", "7号我还没验过，今天别急着投。", "我没查到狼。", "你昨晚没查，凭什么说我？", "10号说自己是预言家，昨晚却没查，这说不通。", "如果我没查，我就不会站出来。",
    "昨晚的结果我先不说，免得狼知道刀谁。", "我没验7号，验的是3号。", "你质疑我没查？我查了。", "米粒昨晚没查，太假了。", "真预言家怎么可能没查？", "I didn't check seat 4, I checked seat 6.", "A real seer would never skip a check.",
    "You say I didn't check; I did.", "He didn't check last night."]) assert.ok(!WWAI.skipsCheck(G, t), t);
  for (const g of [showcase(undefined, 0), showcase(undefined, 1), ...Object.values(JSON.parse(read("tools/werewolf-games.json")))]) for (const e of g.events) if (e.text) assert.ok(!WWAI.skipsCheck({ names: g.names }, e.text), "said in a real game: " + e.text);
});
test("a werewolf who is not the seer to the table may speak of nights without a check", async () => {
  const ctx = loadAI(), say = "昨晚没查，这话是10号自己说的，我不信他。", G = storyPosition(ctx);
  G.w.events.forEach((e) => { delete e.claim; }); G.w.events.filter((e) => e.s === 9 && e.k === "speak").forEach((e) => { e.text = "我先听。"; });
  const m = answers({ think: "", say, against: [], claim: null });
  await ctx.WWAI.decide(G, ctx.WW.next(G.w), { lang: "zh", chat: m.chat });
  assert.equal(m.asked.length, 1);
});
