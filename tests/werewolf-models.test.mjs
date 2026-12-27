// The werewolf app (registry/apps/werewolf) with models that misbehave (docs/design/werewolf.md, 0.10.14). Two rules: a line that
// fails is declared as a drop, whatever the reason, and never played by a rule bot in silence; and a careless model that gets it
// right in the end loses no turn and no speech. The stand-ins are carelessChat in tools/werewolf-ai.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadAI, playAI, carelessChat, HABITS } from "../tools/werewolf-ai.mjs";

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
