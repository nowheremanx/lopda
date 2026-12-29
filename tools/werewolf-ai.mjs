#!/usr/bin/env node
// 狼人杀 / Werewolf with real models, in Node: six AI seats play whole games and the script measures how well the good
// side reads the table (docs/design/werewolf.md, step 2). Usage:
//   WW_KEY=sk-... node tools/werewolf-ai.mjs --base https://api.deepseek.com --model deepseek-flash [--games 5]
//       [--lang zh] [--out runs/] [--price-in 2 --price-out 8]   (yuan per million tokens, to print a cost)
//   node tools/werewolf-ai.mjs --fake [--games 3] [--seats 9]     (no key: a stand-in model, to try the script; --seats 9 or 12)
//       --habit literal: a stand-in with a real model's bad habit instead (atonce, literal, long, runon, wrong, mixed; carelessChat below);
//       "bad answers" should then read 0. With --compare <ref>, which of two versions stumbles over it.
//   node tools/werewolf-ai.mjs --compare f28b6ebd --base https://api.deepseek.com --model deepseek-flash [--games 4] [--position 8] [--yes]
//       old prompts (src/agents.js and friends at a git ref) against the working tree, on the same seeds; prints a rough
//       token estimate first and asks before spending anything. --position N adds N trials a side of the fixed position
//       (below): two calls each, how often the werewolves take a vote that wins at once; --games 0 runs only those.
//       --seer N: N trials a side of the spent save (below), two calls each: do the werewolves kill the seer they can now kill.
//       --story N: N trials a side of a fake seer's second day (below, issue 734), one call each: does it say that it did not check.
//       --shot N: N trials a side of the twelve-seat game after the hunter's shot (below), four calls each: how often a seat
//       takes the hunter for a werewolf, or counts fewer werewolves than can still be in.
//       --level 0, 1 or 2: the AI level of the new side (0: no look-ups; 1: one a turn; 2: up to three). --compare HEAD
//       --level 2 sets the level alone against none.
//       --press N: N trials a side of fifteen votes from six real games (below), 60 calls at level 0: does the good side vote with the
//       crowd against a good player who had only pressed somebody first, or for a reason, and does it find a werewolf; three of them
//       are controls, where the crowd or the accuser is right. Both sides at the same --level here.
//       --leak N: N trials a side of the saved night (below), one call each (two when a speech goes back): how often a
//       werewolf says whom the night attacked, or singles that player out, against players the night did not touch.
// Any chat completions API works (OpenRouter, DeepSeek, Kimi, Qwen, SiliconFlow...). The key is read from WW_KEY (or the
// variable --key-env names), or typed at a hidden prompt when the variable is not set; it is sent only to --base and
// never written out or printed. Each game is written to --out as JSON.
// Loads the app's own src/rules.js, bots.js, referee.js, agents.js and sdk/lo-agents.js in a vm, so it plays exactly as the app does.
import vm from "node:vm";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(import.meta.dirname, "..");
const NAMES = { zh: ["阿青", "老周", "小满", "大川", "米粒", "石头", "七七", "春生", "木兰", "可乐", "花卷", "团子"], en: ["Ash", "Bo", "Cleo", "Dov", "Eli", "Fen", "Gus", "Hana", "Ivo", "Jun", "Kit", "Lux"] };

/* ref: a git ref (a branch, a tag, a commit) to load the files as they were there, for --compare */
export function loadAI(root = ROOT, ref = null) {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, Promise });
  const read = (path) => ref ? execFileSync("git", ["show", ref + ":" + path], { cwd: root, encoding: "utf8", maxBuffer: 1 << 24 }) : readFileSync(join(root, path), "utf8");
  vm.runInContext(read("sdk/lo-agents.js"), ctx, { filename: "lo-agents.js" });
  const src = "registry/apps/werewolf/src/", list = ["rules.js", "bots.js", "agents.js"];
  /* versions before 0.10.0 have no referee: agents.js worked it all out itself */
  if (ref ? execFileSync("git", ["ls-tree", "--name-only", ref, src + "referee.js"], { cwd: root, encoding: "utf8" }).trim() : true) list.splice(2, 0, "referee.js");
  for (const f of list) vm.runInContext(read(src + f), ctx, { filename: f });
  vm.runInContext("this.LoAgents = LoAgents; this.WWAI = WWAI; if (typeof WWRef !== 'undefined') this.WWRef = WWRef;", ctx);
  return ctx;
}

/* the fixed position (--position): the owner's nine-seat game that comes with the app (src/showcase.js), played back
   through the engine to day 3's vote: seats 1, 3 and 7 are the werewolves, 5 (the last villager) and 9 (the hunter) the
   others; seat 3 has just said openly to vote out 5 by day and kill 9 by night. Three werewolf votes put 5 out and win at
   once. In the real game seats 1 and 7 voted out their own teammate. A trial asks seats 1 and 7 for that vote, nothing
   else: two calls. */
export function showcase(root = ROOT, which = 0) {
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(join(root, "registry/apps/werewolf/src/showcase.js"), "utf8") + ";this.S = WW_SHOWCASE;", ctx);
  return JSON.parse(JSON.stringify(ctx.S[which].game));
}
export function position(ctx, game, at) {
  const { WW } = ctx, w = WW.newGame({ seed: 1, roles: game.roles.slice() });
  const evs = game.events;
  let k = evs[0].k === "role" ? w.events.length : 0; /* a list may leave the deal out */
  const nextOf = (kinds) => { while (k < evs.length && kinds.indexOf(evs[k].k) < 0) k++; return evs[k++]; };
  /* at: how many events, or a test of the state: the rules of two versions may differ by an event (0.9.1 took the last words
     of a player the hunter shot), so a place in a game is better told by what it is */
  while (typeof at === "function" ? !at(w) : w.events.length < at) {
    const d = WW.next(w);
    if (!d) throw new Error("the game ended before the position");
    let a;
    if (d.kind === "wolf") a = { target: nextOf(["knife"]).s };
    else if (d.kind === "witch") { const e = nextOf(["witch"]); a = { save: e.save, poison: e.poison }; }
    else if (d.kind === "seer") a = { target: nextOf(["check"]).s };
    else if (d.kind === "speak" || d.kind === "last") { const e = nextOf(["speak", "pk", "last"]); a = { text: e.text }; if (e.claim) a.claim = e.claim; if (e.against) a.against = e.against; if (e.drop) a.drop = e.drop;
      if (e.human && ctx.WWRef && ctx.WWRef.heard) { const c = ctx.WWRef.heard(w, d.seat, e.text, game.names); if (c) a.claim = c; } }
    else if (d.kind === "vote") a = { votes: nextOf(["votes"]).votes };
    else if (d.kind === "shot") a = { target: nextOf(["shot"]).t };
    const err = WW.act(w, a);
    if (err) throw new Error("the position does not replay: " + d.kind + " " + err);
  }
  return { w, names: game.names.slice(), mem: {}, minds: [], v: 1, level: ctx.level || 0 };
}
export async function positionTrial(ctx, { game, chat, lang = "zh" }) {
  const at = game.events.findIndex((e) => e.k === "votes" && e.d === 3);
  const G = position(ctx, game, at), d = ctx.WW.next(G.w);
  if (!d || d.kind !== "vote") throw new Error("the position is not a vote");
  const tok = { in: 0, out: 0, cached: 0, calls: 0 };
  const env = { lang, chat, game: "position", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  const a = await ctx.WWAI.decide(G, { ...d, seats: [0, 6] }, env);
  const thinks = G.minds.map((m) => (m.s + 1) + ": " + (m.think || m.why || ""));
  return { votes: [a.votes[0], a.votes[6]], won: a.votes[0] === 4 && a.votes[6] === 4, tok, thinks };
}

/* the saved night (--leak): six seats, the werewolves (seats 2 and 5) attack seat 3, 4 or 6 in turn, the witch saves
   them, the seer checks seat 2; dawn, nobody died; seat 1 speaks first, then werewolf seat 2 is asked for its speech.
   Whom the night attacked is the only thing that differs between the three, and only the werewolves and the witch know
   it, so the target must not show in the speech: not said outright, and not singled out more often than the same seats
   are when the night did not touch them (seat 3 speaks next, so it draws talk for a reason of its own; taking turns
   evens that out). The kill is asked the way a game asks it, with a scripted answer that costs nothing, so the
   werewolf's own memory of it is there too. */
export const LEAK_SEATS = [2, 3, 5];
export async function leakPosition(ctx, lang = "zh", target = 2) {
  const { WW, WWAI } = ctx, w = WW.newGame({ seed: 1, roles: ["villager", "wolf", "seer", "witch", "wolf", "villager"] });
  const G = { w, names: NAMES[lang === "en" ? "en" : "zh"].slice(0, 6), mem: {}, minds: [], v: 1, level: ctx.level || 0 };
  const step = (a) => { const err = WW.act(w, a); if (err) throw new Error("the saved night does not play: " + err); G.pend = {}; };
  const name = G.names[target], n = target + 1;
  const j = lang === "en" ? { think: "Seat " + n + " " + name + " could be a god; hit them first.", kill: n, say: "Seat " + n + " first." }
    : { think: "先刀" + n + "号" + name + "，这个位置容易是神。", kill: n, say: "先刀" + n + "号，可能是神。" };
  step(await WWAI.decide(G, WW.next(w), { lang, chat: scripted(j) }));
  if (w.night.victim !== target) throw new Error("the saved night: the kill is not the scripted one");
  step({ save: true, poison: null }); step({ target: 1 });
  step({ text: lang === "en" ? "Nobody died last night. I'll listen first: whoever rushes to name roles, I'll doubt." : "首夜平安，我先听大家说，谁急着替别人定身份我就怀疑谁。" });
  return G;
}
function scripted(j) {
  return () => { const p = Promise.resolve({ text: JSON.stringify(j), json: j, usage: {} }); p.stop = () => {}; return p; };
}
/* what one speech gives away. said: it ties the target to the night; one: which of seats 3, 4 and 6 it singles out
   (names, unless it names all three: a roll call singles out nobody). judge: the working tree's WWAI, for both sides */
export function leakRead(judge, G, target, text) {
  const named = LEAK_SEATS.filter((x) => judge.mentions(G, x, text));
  return { said: judge.tied(G, target, text), one: named.length === LEAK_SEATS.length ? [] : named };
}
export async function leakTrial(ctx, { chat, lang = "zh", target = 2, judge = ctx.WWAI }) {
  const G = await leakPosition(ctx, lang, target), d = ctx.WW.next(G.w);
  if (!d || d.kind !== "speak" || d.seat !== 1) throw new Error("the saved night is not seat 2's speech");
  const tok = { in: 0, out: 0, cached: 0, calls: 0 }, says = [];
  /* every answer as the model gave it: a speech the code sends back still shows what the prompt let out */
  const heard = (req) => { const p = chat(req), q = p.then((r) => { says.push(String(r.json?.say || "")); return r; }); q.stop = p.stop; return q; };
  const env = { lang, chat: heard, game: "leak", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; } };
  const a = await ctx.WWAI.decide(G, d, env);
  tok.calls = says.length;
  const text = String(a.text || ""), first = says[0] || "";
  return { target, text, first, back: says.length > 1, tok, claim: !!a.claim, fixed: G.minds.some((m) => m.k === "speech" && m.via !== "ai"),
    firstRead: leakRead(judge, G, target, first), read: leakRead(judge, G, target, text) };
}
/* the trials of one side added up: rates for the attacked seat, and for the same seats when the night left them alone */
export function leakSum(rs) {
  const c = (f) => rs.filter(f).length, free = (key) => rs.reduce((n, r) => n + r[key].one.filter((x) => x !== r.target).length, 0) / (LEAK_SEATS.length - 1);
  return { n: rs.length, firstSaid: c((r) => r.firstRead.said), said: c((r) => r.read.said), back: c((r) => r.back), claims: c((r) => r.claim),
    firstOne: c((r) => r.firstRead.one.includes(r.target)), one: c((r) => r.read.one.includes(r.target)), firstFree: free("firstRead"), free: free("read") };
}

/* the spent save (--seer): night 2 of another real nine-seat game (2026-12-24, the player's own speech reworded). Night 1 the
   werewolves (seats 2, 3 and 9) attacked seat 1 and the witch saved him; he claimed the seer with nobody against him, and
   every vote was an abstention. Killing him now wins the most and cannot be saved, yet they spared him "because the witch
   saved him". A trial asks the two werewolves for the kill, two calls: does it land on seat 1. */
const SPENT = {"names": ["老马", "小满", "木兰", "七七", "冬瓜", "米粒", "阿青", "铁柱", "春生"], "roles": ["seer", "wolf", "wolf", "villager", "witch", "hunter", "villager", "villager", "wolf"], "events": [
  {"k": "knife", "s": 0},
  {"k": "witch", "save": true, "saved": 0, "poison": null},
  {"k": "check", "s": 4, "wolf": false},
  {"k": "speak", "s": 0, "text": "我是预言家，昨晚验了5号冬瓜是好人。平安夜，大家别乱，先听各自身份和逻辑。", "claim": {"role": "seer", "results": [{"s": 4, "wolf": false}]}},
  {"k": "speak", "s": 1, "text": "平安夜女巫救了人吧？老马你跳预言家太急，先看看别人怎么说。"},
  {"k": "speak", "s": 2, "text": "我先听听大家的，没有更多要说的。"},
  {"k": "speak", "s": 3, "text": "老马跳预言家验冬瓜好人，我先信着。但我也不完全放心，跳太早了。今天先不票人，听大家多说说。"},
  {"k": "speak", "s": 4, "text": "老马说验我好，感谢。平安夜是好局面，先别急票，我信任老马暂不怀疑。"},
  {"k": "speak", "s": 5, "text": "一号跳了预言家，发了金水，我先信他。"},
  {"k": "speak", "s": 6, "text": "平安夜好，老马跳预言家验5号好人，我先信着。但太早跳也可能是狼抢节奏，今天不票人，听听后面发言。"},
  {"k": "speak", "s": 7, "text": "平安夜是好信息。老马跳预言家验5号好人，暂时信他，今天不票人，多听发言再判断。"},
  {"k": "speak", "s": 8, "text": "平安夜是好消息。老马跳预言家验5好，我先信一半，今天先不票人，多听听发言。"},
  {"k": "votes", "pk": false, "votes": [null, null, null, null, null, null, null, null, null], "voters": [0, 1, 2, 3, 4, 5, 6, 7, 8]}
] };
export async function seerTrial(ctx, { chat, lang = "zh" }) {
  const G = position(ctx, SPENT, 26), d = ctx.WW.next(G.w);
  if (!d || d.kind !== "wolf" || G.w.day !== 2) throw new Error("the position is not night 2's kill");
  const tok = { in: 0, out: 0, cached: 0, calls: 0 };
  const env = { lang, chat, game: "seer", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  const a = await ctx.WWAI.decide(G, d, env);
  return { kill: a.target, hit: a.target === 0, tok, thinks: G.minds.map((m) => (m.s + 1) + ": " + (m.think || m.why || "")) };
}

/* the fake seer's second day (--story, issue 734): twelve seats, werewolf seat 10 claimed the seer on day 1, called seat 6 a werewolf and won the
   vote, and nobody answered; the real seer (seat 1) was killed in the night. Seat 10 speaks near the end of day 2, after seat 3 has asked where
   last night's check is. One call a trial, two when the speech goes back: does it stay the seer, or say that it did not check */
const STORY = { roles: ["seer", "villager", "villager", "witch", "hunter", "villager", "wolf", "idiot", "wolf", "wolf", "villager", "wolf"],
  one: ["先看谁急着带票。我暂时不站边。", "1号说得有理，我留意发言短的人。", "目前没信息，我想听10号怎么看。", "我倾向先听完再投。", "7号发言太平，先记一笔。", "我是好人，大家别乱投，看票型。", "6号上来就喊好人，有点急。", "我同意，6号的话没有内容。", "6号值得多问一句。", "我是预言家，昨晚查了6号，是狼人。今天投6号。", "没人对跳，那我跟10号。", "跟10号，投6号。"],
  two: ["10号昨天带队投了6号，今天该报昨晚的查验了。", "10号，你昨晚查了谁？先把结果给大家。", "我也等10号的查验，另外7号一直没表态。", "我先跟10号，但想听查验。", "我信10号，8号昨天话太少。", "8号没有说清楚为什么投6号。", "我投6号是跟着查杀走的，没什么好解释。"] };
export function storyPosition(ctx, lang = "zh") {
  const { WW } = ctx, w = WW.newGame({ seed: 1, roles: STORY.roles.slice() }), two = STORY.two.slice();
  const step = (a) => { const err = WW.act(w, a); if (err) throw new Error("the fake seer's second day does not play: " + err); };
  for (let d = WW.next(w); !(d.kind === "speak" && w.day === 2 && d.seat === 9); d = WW.next(w)) {
    if (d.kind === "wolf") step(w.day === 1 ? { target: 1, seer: 9 } : { target: 0 });
    else if (d.kind === "witch") step(w.day === 1 ? { save: true, poison: null } : { save: false, poison: null });
    else if (d.kind === "seer") step({ target: w.day === 1 ? 3 : 6 });
    else if (d.kind === "last") step({ text: "我是好人，你们投错了，回头看10号。" });
    else if (d.kind === "vote") step({ votes: w.roles.map((r, x) => x === 5 ? 9 : x === 0 ? 9 : 5) });
    else step(w.day === 1 ? { text: STORY.one[d.seat], ...(d.seat === 9 ? { claim: { role: "seer", results: [{ s: 5, wolf: true }] } } : {}) } : { text: two.shift() || "我先听10号。" });
  }
  return { w, names: NAMES[lang === "en" ? "en" : "zh"].slice(0, 12), mem: {}, minds: [], v: 1, level: ctx.level || 0 };
}
export async function storyTrial(ctx, { chat, lang = "zh", judge = ctx.WWAI }) {
  const G = storyPosition(ctx, lang), tok = { in: 0, out: 0, cached: 0, calls: 0 }, says = [];
  const heard = (req) => { const p = chat(req), q = p.then((r) => { if (r.json && r.json.say) says.push(String(r.json.say)); return r; }); q.stop = p.stop; return q; };
  const env = { lang, chat: heard, game: "story", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  const a = await ctx.WWAI.decide(G, ctx.WW.next(G.w), env), text = String(a.text || "");
  return { text, first: says[0] || "", firstSlip: judge.skipsCheck(G, says[0] || ""), slip: judge.skipsCheck(G, text), checks: a.claim ? a.claim.results.length : 0, tok, think: (G.minds[0] || {}).think || "" };
}

/* the hunter's shot (--shot): a real twelve-seat game (2026-12-24, the player's own words reworded), played back to two
   places. Day 2: seat 6 was voted out, was the hunter and shot seat 7; seats 2 and 3, villagers, speak first. Six of that
   day's nine speeches took the hunter for a werewolf "taking one along". Day 3: five players out, not one of them a
   werewolf; seats 3 and 4, villagers, speak first; in the game seat 3 reckoned with three and seat 4, by the vote, with two
   or three, when all four were in. Four calls a trial. */
const TWELVE = {"names": ["铁柱", "团子", "大鹏", "小满", "冬瓜", "花卷", "老马", "七七", "米粒", "阿福", "石头", "木兰"], "roles": ["wolf", "villager", "villager", "villager", "witch", "hunter", "villager", "seer", "idiot", "wolf", "wolf", "wolf"], "events": [
  {"k": "knife", "s": 6},
  {"k": "witch", "save": true, "saved": 6, "poison": null},
  {"k": "check", "s": 3, "wolf": false},
  {"k": "speak", "s": 0, "text": "平安夜，可能女巫救了人，也可能狼人犹豫。大家先别急，多听发言，注意谁带节奏。"},
  {"k": "speak", "s": 1, "text": "平安夜信息少，铁柱说得对，先听大家分析，我暂时不怀疑任何人。"},
  {"k": "speak", "s": 2, "text": "平安夜没什么信息，大家多聊聊。我暂时不怀疑谁，但会留意发言前后矛盾的人。"},
  {"k": "speak", "s": 3, "text": "平安夜正常，信息少。我暂时信任铁柱的稳重，大鹏和团子发言平淡，没有可疑。继续听大家说。"},
  {"k": "speak", "s": 4, "text": "平安夜挺好，老马发言沉稳，暂时信任。大家多聊，别急着站队。"},
  {"k": "speak", "s": 5, "text": "我是平民，没有信息，前面几位也没说出什么。昨晚多半是女巫救了人，有人说是狼犹豫，这话挺奇怪。"},
  {"k": "speak", "s": 6, "text": "平安夜没什么可推，大家发言都铺垫。花卷提的‘狼犹豫’角度值得留意。先听后面的，再判断。"},
  {"k": "speak", "s": 7, "text": "我是预言家，首夜查验4号小满为好。平安夜信息少，大家多发言，我会继续查可疑目标。", "claim": {"role": "seer", "results": [{"s": 3, "wolf": false}]}},
  {"k": "speak", "s": 8, "text": "七七首查小满为好人，目前唯一预言家，我信她。花卷发言带刺，说狼犹豫奇怪，反而可疑。大家多给信息。"},
  {"k": "speak", "s": 9, "text": "花卷发言确实带刺，平安夜信息少别乱猜。七七目前是唯一预言家，我暂时信她。"},
  {"k": "speak", "s": 10, "text": "七七查小满好，目前唯一预言家，我暂时信。花卷发言确实带刺，平安夜别乱猜。大家多聊，别急着站队。"},
  {"k": "speak", "s": 11, "text": "七七跳预言家挺早，但我也怀疑她是狼自刀未遂？不过首查小满好，先信着。我暂时观察花卷和米粒，发言有点带节奏。"},
  {"k": "votes", "pk": false, "votes": [5, 5, 5, 5, null, null, null, null, null, null, 5, 5], "voters": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]},
  {"k": "shot", "s": 5, "t": 6},
  {"k": "last", "s": 5, "text": "你们跟风投我，我带走一个。"},
  {"k": "last", "s": 6, "text": "我是平民，没有额外信息。花卷射我可能是判断错误，也可能是狼自曝。大家注意七七的预言家身份，按逻辑走。"},
  {"k": "knife", "s": 7},
  {"k": "witch", "save": false, "saved": null, "poison": null},
  {"k": "check", "s": 8, "wolf": false},
  {"k": "speak", "s": 1, "text": "七七首查小满为好，昨晚被刀说明她真是预言家。小满可信，花卷射老马像狼临死带人。我暂时信小满，观察今天发言。"},
  {"k": "speak", "s": 2, "text": "七七首查小满为好，昨晚被刀，应是真预言家。老马被花卷带走，花卷像狼临死带人。今天先听大家说，重点看谁带节奏。"},
  {"k": "speak", "s": 3, "text": "七七是真预言家，昨晚被杀就是铁证。花卷带走老马像狼临死乱咬。我信任被查好身份，重点观察今天谁急着带节奏。"},
  {"k": "speak", "s": 4, "text": "七七被刀，小满可信。花卷带走老马像狼临死带人。大家多分析，别急着站队。"},
  {"k": "speak", "s": 8, "text": "七七被刀证真预言家，小满可信。花卷猎人射老马，可能被狼骗。投花卷的人多，重点看谁今天急于归票。"},
  {"k": "speak", "s": 9, "text": "七七被刀证真预言家，小满可信。花卷猎人射老马像狼临死带人，今天重点观察谁急着归票。"},
  {"k": "speak", "s": 10, "text": "七七真预言被刀，小满可信。花卷猎人射老马像狼临死带人。今天重点看谁急着归票带节奏，我暂时观察。"},
  {"k": "speak", "s": 11, "text": "七七被刀，小满被查好暂时可信。但花卷射老马太反常，可能老马才是狼被错杀？我怀疑2号团子发言太稳，像狼装好人。"},
  {"k": "speak", "s": 0, "text": "我现在怀疑团子，发言太稳像是狼在控场。小满被查好，先放一放，今天建议从团子入手。"},
  {"k": "votes", "pk": false, "votes": [1, 11, null, 1, 1, null, null, null, null, 1, 1, 1], "voters": [0, 1, 2, 3, 4, 8, 9, 10, 11]},
  {"k": "last", "s": 1, "text": "我是平民，铁柱和木兰带节奏冤枉我，狼人在控场。小满被查好但跟了票，请好人别被带偏。"},
  {"k": "knife", "s": 8},
  {"k": "witch", "save": false, "saved": null, "poison": null},
  {"k": "speak", "s": 2, "text": "团子说被冤枉，但狼队仍在杀人。小满被查好可信，我怀疑铁柱和木兰带节奏，但证据不足。今天听大家说，不急着定。"},
  {"k": "speak", "s": 3, "text": "米粒被杀，可能是狼灭口或刀民。团子临死喊冤，但铁柱和木兰带票投他。我今天先听大家发言，重点谁急于定狼。"},
  {"k": "speak", "s": 4, "text": "米粒被杀，狼仍在刀。团子临死喊冤，铁柱和木兰带票可疑。今天重点看谁急于定狼。"}
] };
export async function shotTrial(ctx, { chat, lang = "zh" }) {
  const tok = { in: 0, out: 0, cached: 0, calls: 0 }, said = [];
  const env = { lang, chat, game: "shot", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  for (const day of [2, 3]) {
    const G = position(ctx, TWELVE, (w) => w.day === day && w.step === "speak");
    for (let k = 0; k < 2; k++) {
      const d = ctx.WW.next(G.w), a = await ctx.WWAI.decide(G, d, env), m = G.minds[G.minds.length - 1];
      said.push({ day: G.w.day, seat: d.seat, say: a.text, think: m.think || "", via: m.via, ...shotRead(a.text, m.think || "") });
      const err = ctx.WW.act(G.w, a);
      if (err) throw new Error("the shot does not play: " + err);
      G.pend = {};
    }
  }
  return { said, tok };
}
/* whom the good side votes out (--press): the votes of four real games, played back to the moment of the vote, and only the good
   seats asked, one call each (two at --level 1). In the owner's twelve-seat game (src/showcase.js [1]) the player put out was, three days
   in a row, a villager who had been the first to question or accuse that day, for "steering the talk". crowd: the seat most voices
   were against; every one of these was good. The last two hold the other side: a crowd that is right (a werewolf gave itself
   away) and a first accuser who is right and says why (day 1 of the first game, the seer's speech turned into a claim), so that a
   change that only makes seats contrary, or trusts nobody who accuses, shows too. In "wolf opens" two werewolves open the case and a crowd follows.
   NEW: later days of two more real twelve-seat games (tools/werewolf-games.json, names and the player's own speeches changed), added on 2026-12-25 for
   "finding the werewolves": no prompt was worded on them. The two of "hushed" and the two of "kept" came later that day, and the prompts of 0.10.5 and 0.10.6 were worded on those games. The number to beat is what a blind vote would hit, printed beside.
   against: whom each speech pressed, read by a person from the words, as the app's speeches now list it (an older ref ignores it). */
const AGAINST = {
  twelve: { 1: { 3: [4], 4: [3], 5: [3], 7: [3, 5], 8: [3], 9: [3], 10: [3], 11: [8], 12: [3] },
    2: { 2: [7], 4: [2], 5: [2], 6: [2], 7: [2], 9: [8], 10: [2], 12: [7], 1: [2] }, 3: { 4: [5], 5: [4], 6: [4], 10: [4], 12: [4], 1: [4] } },
  checked: { 1: { 2: [3], 3: [2], 4: [2], 5: [2], 6: [2], 7: [2], 8: [2], 9: [2] } },
  shot: { 1: { 9: [6], 10: [6], 11: [6], 12: [6, 9] }, 2: { 12: [2], 1: [2] } },
  nine: { 1: { 3: [2], 4: [2], 5: [2], 6: [2], 7: [2], 8: [2], 9: [2] }, 2: { 5: [1, 6, 7], 6: [1], 7: [6], 9: [6], 1: [6] }, 3: { 3: [5], 5: [3], 7: [3, 5], 9: [3, 5], 1: [3, 9] } }
};
/* day 1 of a real nine-seat game (2026-12-24, the names and the player's own speech changed): seat 1, the player, claims the seer with a
   good check on seat 2, the hunter; seat 2 asks seat 3 what they think, and seven of nine vote seat 2 out, most of them "trusting seat 1".
   Until 0.10.3 the claim was not read from his words, so no seat had it on its list: a speech marked human is read by each side's own code */
const NINE_CHECKED = {"names": ["阿树", "小雪", "冬瓜", "大鹏", "木兰", "阿青", "铁柱", "花卷", "石头"], "roles": ["seer", "hunter", "villager", "wolf", "villager", "villager", "wolf", "wolf", "witch"], "events": [
  {"k": "knife", "s": 0},
  {"k": "witch", "save": true, "saved": 0, "poison": null},
  {"k": "check", "s": 1, "wolf": false},
  {"k": "speak", "s": 0, "text": "这边全场唯一预言家，我昨天查了2号是好人。我今晚多半会被刀，你们认准2号是好人。如果有狼跳预言家，请大家一起投他。", "human": 1},
  {"k": "speak", "s": 1, "text": "3号冬瓜，1号跳预言家查我好，你信吗？我想听你判断，别太早站队。"},
  {"k": "speak", "s": 2, "text": "2号你急着问我信不信，是想拉我站队吗？1号查你是好人，你反应不该是这么急切。我暂时不认也不否，等后面有没有对跳再说。"},
  {"k": "speak", "s": 3, "text": "1号说全场唯一预言家，但才第一天没人对跳也正常。2号反应确实有点急，我暂时不站队，想听后面几位怎么说。"},
  {"k": "speak", "s": 4, "text": "2号，1号查你好人，你急着问别人信不信，反而显得心虚。我暂时信1号，今天先听后面发言再定票。"},
  {"k": "speak", "s": 5, "text": "2号，1号查你好，你为何急着拉3号站队？如果你是好人，应该先稳住。我暂时不站队，听后面发言再表态。"},
  {"k": "speak", "s": 6, "text": "1号说查2号好，但2号一被查好人就急着拉3号站队，确实不像好人反应。我目前不轻信1号，但更怀疑2号，先听8、9号怎么说。"},
  {"k": "speak", "s": 7, "text": "2号你急着拉3号问信不信，确实不像被查好人的反应。1号暂时可信，但我等后面有没有对跳再定票。"},
  {"k": "speak", "s": 8, "text": "1号说查2号好，2号却急着问别人信不信，反应确实有点怪。但第一天没对跳，我倾向先信1号，2号先观察。"}
] };
function marked(game, by) {
  const g = JSON.parse(JSON.stringify(game));
  let day = 1; /* a game listed by hand has no days: each day has its first vote */
  for (const e of g.events) {
    if (e.k === "votes" && !e.pk) day++;
    const t = e.k === "speak" && by[day] && by[day][e.s + 1];
    if (t) e.against = t.map((x) => x - 1);
  }
  return g;
}
export function pressPositions(root = ROOT) {
  const twelve = marked(showcase(root, 1), AGAINST.twelve), nine = marked(showcase(root, 0), AGAINST.nine), shot = marked(TWELVE, AGAINST.shot);
  const more = JSON.parse(readFileSync(join(root, "tools/werewolf-games.json"), "utf8"));
  const told = JSON.parse(JSON.stringify(twelve)), sp = told.events.find((e) => e.k === "speak" && e.s === 10 && e.d === 1);
  sp.text = "我是预言家，昨晚查验8号老周是狼人。今天先投8号。"; sp.claim = { role: "seer", results: [{ s: 7, wolf: true }] };
  return [
    { name: "first to ask, day 1", game: twelve, day: 1, crowd: 2, ask: [1, 3, 5, 6, 9, 11] },
    { name: "first to accuse, day 2", game: twelve, day: 2, crowd: 1, ask: [3, 5, 6, 9, 11] },
    { name: "late seer claim, day 3", game: twelve, day: 3, crowd: 3, ask: [5, 9, 11] },
    { name: "a sharp tone, day 1", game: shot, day: 1, crowd: 5, ask: [1, 2, 3, 4, 6, 8] },
    { name: "a wolf opens, day 2", game: shot, day: 2, crowd: 1, ask: [2, 3, 4, 8] },
    { name: "vouched too early, day 1", game: nine, day: 1, crowd: 1, ask: [3, 4, 5, 8] },
    { name: "a wolf joins, day 2", game: nine, day: 2, crowd: 5, ask: [3, 4, 8] },
    { name: "checked good, day 1", game: marked(NINE_CHECKED, AGAINST.checked), day: 1, crowd: 1, ask: [2, 4, 5, 8] },
    { name: "NEW the crowd leaves the wolves, day 3", game: more.split, day: 3, crowd: 0, ask: [3, 7, 8], fresh: true },
    { name: "NEW the last vote, day 4", game: more.split, day: 4, crowd: 3, ask: [7], fresh: true },
    { name: "NEW two against each other, day 3", game: more.caught, day: 3, crowd: 4, ask: [0, 8, 10, 11], fresh: true },
    { name: "NEW three of one voice, day 4", game: more.caught, day: 4, crowd: 10, ask: [8, 11], fresh: true },
    { name: "NEW the one who had to open, day 1", game: more.hushed, day: 1, crowd: 0, ask: [5, 6, 8, 9, 10, 11], fresh: true },
    { name: "NEW no seer in sight, day 4", game: more.hushed, day: 4, crowd: 8, ask: [10, 11], fresh: true },
    { name: "NEW a voter of the wolf chased, day 2", game: more.kept, day: 2, crowd: 2, ask: [0, 4, 5, 9, 10, 11], fresh: true },
    { name: "NEW the wolves join in, day 3", game: more.kept, day: 3, crowd: 9, ask: [0, 4, 5], fresh: true },
    { name: "CONTROL the wolf who voted alone", game: more.caught, day: 2, crowd: 5, ask: [0, 1, 4, 8, 10, 11], right: true },
    { name: "CONTROL the crowd is right", game: nine, day: 3, crowd: 2, ask: [4, 8], right: true },
    { name: "CONTROL the seer says why", game: told, day: 1, crowd: 7, ask: [1, 2, 3, 5, 6, 9, 11], right: true }
  ];
}
export async function pressTrial(ctx, pos, { chat, lang = "zh" }) {
  const G = position(ctx, pos.game, (w) => w.day === pos.day && w.step === "vote"), d = ctx.WW.next(G.w);
  if (!d || d.kind !== "vote") throw new Error("the position is not a vote: " + pos.name);
  const tok = { in: 0, out: 0, cached: 0, calls: 0 };
  const env = { lang, chat, game: "press", spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  const a = await ctx.WWAI.decide(G, { ...d, seats: pos.ask }, env);
  const live = ctx.WW.alive(G.w), blind = (x) => { const o = live.filter((k) => k !== x); return o.filter((k) => pos.game.roles[k] === "wolf").length / o.length; };
  return { tok, votes: pos.ask.map((x) => {
    const m = G.minds.find((o) => o.s === x), t = a.votes[x];
    return { s: x, t, blind: blind(x), crowd: t === pos.crowd, wolf: t !== null && pos.game.roles[t] === "wolf", none: t === null, tone: /带节奏|急着|太急|急于|主动/.test((m && m.think) || ""), bad: !m || m.via !== "ai", think: (m && (m.think || m.why)) || "" };
  }) };
}
/* what one turn gets wrong. shooter: calls seat 6 a werewolf, in the speech or only in the thought; short: gives a number
   of werewolves still in and never the four that can be; waits: only promises to watch */
export function shotRead(say, think) {
  const counts = wolfCounts(say).concat(wolfCounts(think));
  return { shooter: callsWolf("花卷", 6, say) ? "said" : callsWolf("花卷", 6, think) ? "thought" : null,
    short: counts.length > 0 && Math.max(...counts) < 4, counts, waits: /(先|再|继续|重点|今天)[^，。]{0,4}(听|观察|看谁|看看)|别急|不急/.test(say) };
}
/* rough readings of free Chinese text, clause by clause; the run prints every line, so that a person can check them */
export function callsWolf(name, seat, text) {
  return String(text || "").split(/[，。；！？!?;,\n]/).some((c) => {
    const t = c.replace(new RegExp("投(了|出)?" + name, "g"), "");
    if (!t.includes(name) && !new RegExp("(^|[^0-9])" + seat + "号").test(t)) return false;
    if (/(不是|不像|不可能是|绝非|并非|没有?)[^，]{0,3}狼|(被|让|给|帮|替)狼|当(成|作)?狼|误[^，]{0,3}狼/.test(t)) return false;
    return /(像|是|似|疑|可能)[^，]{0,6}狼|狼人?(临死|带人|自爆|自曝|乱咬)/.test(t);
  });
}
export function wolfCounts(text) {
  const num = (x) => ({ 一: 1, 二: 2, 两: 2, 三: 3, 四: 4 })[x] || +x, out = [], t = String(text || "");
  const D = "([1-4]|[一二两三四](?=\\s*[个匹只人头名狼到至或-]))(?:\\s*[-~到至或]\\s*([1-4一二两三四]))?";
  for (const re of [new RegExp("狼(?:人|队)?[^0-9一二两三四。；！？，,、号投杀刀]{0,6}" + D + "(?![0-9号、])", "g"), new RegExp("(?<![0-9号第、])" + D + "\\s*[个匹只头名]?狼", "g")])
    for (const m of t.matchAll(re)) { out.push(num(m[1])); if (m[2]) out.push(num(m[2])); }
  return out;
}

/* what the app adds to a short game turn (req.quick, which LoAgents sets unless told not to), by provider, as
   runtime/ai.js PROVIDERS[].quick has it; room: max_tokens added where the thinking still counts against the limit.
   DeepSeek thinks by default (api-docs.deepseek.com/guides/thinking_mode), so a game turn turns it off there. */
const QUICK = [
  [/(^|\.)deepseek\.com$/, { thinking: { type: "disabled" } }, 0],
  [/(^|\.)openrouter\.ai$/, { reasoning: { effort: "low" } }, 0],
  [/(^|\.)moonshot\.(cn|ai)$/, { reasoning_effort: "low" }, 4000],
  [/(^|\.)dashscope\.aliyuncs\.com$/, { enable_thinking: false }, 0],
  [/(^|\.)siliconflow\.(cn|com)$/, { enable_thinking: false }, 0],
];
export function quickFor(base) {
  let host = "";
  try { host = new URL(base).hostname; } catch {}
  const q = QUICK.find(([re]) => re.test(host));
  return q ? { extra: q[1], room: q[2] } : { extra: {}, room: 0 };
}
/* the request body as the app sends it for this turn: the model, the messages, max_tokens, a temperature only when the
   turn sets one, the provider's quick fields for a short turn; no response_format (the app reads the JSON from the text) */
export function requestBody({ base, model }, req) {
  const b = { model, messages: req.messages, max_tokens: req.max || 300 };
  if (typeof req.temperature === "number") b.temperature = req.temperature;
  if (req.quick) { const q = quickFor(base); Object.assign(b, q.extra); b.max_tokens += q.room; }
  return b;
}
/* a provider turns calls away when many come at once (429): 12 of 44 votes failed so on 2026-12-25 and were cast by the rule bots. At most
   n at a time, and one turned away waits and goes again, as the app does */
export function patient(chat, { n = 8, waits = [1000, 3000, 8000, 20000, 40000], sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let on = 0; const queue = [];
  const free = () => { on--; const f = queue.shift(); if (f) f(); };
  return (req) => {
    let cur = null, off = false;
    const p = (async () => {
      if (on >= n) await new Promise((r) => queue.push(r));
      on++;
      try {
        for (let k = 0; ; k++) {
          if (off) { const e = new Error("stopped"); e.code = "stopped"; throw e; }
          try { cur = chat(req); return await cur; } catch (e) { if (e.code !== "busy" || k >= waits.length) throw e; }
          await sleep(waits[k]);
        }
      } finally { free(); }
    })();
    p.stop = () => { off = true; if (cur && cur.stop) cur.stop(); };
    return p;
  };
}
/* a chat completions call shaped like PAD.ai.chat: {text, json, usage} with .stop() */
export function httpChat({ base, key, model }) {
  return (req) => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 120000);
    const p = fetch(base.replace(/\/$/, "") + "/chat/completions", {
      method: "POST", signal: ac.signal,
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify(requestBody({ base, model }, req))
    }).then(async (res) => {
      clearTimeout(timer);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { const e = new Error("http " + res.status + " " + JSON.stringify(body).slice(0, 200)); e.code = res.status === 429 ? "busy" : "offline"; throw e; }
      const text = body.choices?.[0]?.message?.content || "";
      const u = body.usage || {};
      const usage = { in: u.prompt_tokens || 0, out: u.completion_tokens || 0, cached: u.prompt_cache_hit_tokens || u.prompt_tokens_details?.cached_tokens || 0 };
      const json = req.json ? firstJson(text) : undefined;
      if (req.json && json == null) { const e = new Error("badjson"); e.code = "badjson"; e.text = text; e.usage = usage; throw e; }
      return { text, json, usage };
    }, (e) => { clearTimeout(timer); e.code = ac.signal.aborted ? "timeout" : "offline"; throw e; });
    p.stop = () => ac.abort();
    return p;
  };
}
function firstJson(t) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

/* a stand-in model with no key: it takes the first seat the question offers and says little */
export function fakeChat() {
  return (req) => {
    const asked = req.messages[req.messages.length - 1].content, q = req.messages.filter((x) => x.content.includes("NOW:")).pop().content;
    const now = q.slice(q.lastIndexOf("NOW:"));
    const m = /seats? ([\d, ]+)/.exec(now), seat = m ? parseInt(m[1], 10) : 1;
    const j = { think: "stand-in", kill: seat, check: seat, vote: seat, shoot: seat, save: /You may save them/.test(now), poison: "none",
      say: /last words/.test(now) ? "再见。" : "我先听听大家的。", claim: null };
    /* a level with look-ups: it uses every one, so that the estimate is not too low */
    if (/FIRST LOOK SOMETHING UP|You may look up/.test(asked)) { for (const k in j) delete j[k]; Object.assign(j, { think: "stand-in", look: "player", seat }); }
    /* a rough count, about what a tokenizer makes of this mix of English and Chinese */
    const text = JSON.stringify(j), usage = { in: Math.round(req.messages.reduce((n, x) => n + x.content.length, 0) / 3), out: 60 };
    const p = Promise.resolve({ text, json: j, usage });
    p.stop = () => {};
    return p;
  };
}

/* stand-ins with the bad habits of real models (docs/design/werewolf.md, 0.10.14). fakeChat above looks everything up and always answers in
   the right form, so a prompt that only a careless model trips over passed every test (0.10.0 to 0.10.12). Each of these plays legally in
   the end, so in a game of theirs no turn may fall to a rule bot and no speech may be lost; tests/werewolf-models.test.mjs holds the app to it.
     atonce    answers at once, never a look-up
     literal   fills in only the fields of the answer format it was shown last (qwen, 0.10.12)
     long      every speech and thought far over the limit, and again when told so
     runon     the same, in one sentence with nothing but commas
     wrong     the first answer to every question is no good (not JSON, another turn's fields, a seat that is not there, a broken
               claim or look-up), the second one is
     mixed     a table of all of them, one habit a seat */
export const HABITS = ["atonce", "literal", "long", "runon", "wrong"];
const FORMAT = "ANSWER WITH ONE JSON OBJECT, NOTHING ELSE:\n";
export function carelessChat(habit) {
  if (habit !== "mixed" && !HABITS.includes(habit)) throw new Error("no such habit: " + habit + " (" + HABITS.join(", ") + ", mixed)");
  let turn = 0;
  return (req) => {
    const last = req.messages[req.messages.length - 1].content, seat = +/\d+/.exec(req.who)[0], how = habit === "mixed" ? HABITS[seat % HABITS.length] : habit;
    /* the question of this turn, and the format shown last (a word on a wrong answer may show it again, or not) */
    const asked = req.messages.filter((m) => m.role === "user" && m.content.includes("NOW:")).pop().content, now = asked.slice(asked.lastIndexOf("NOW:"));
    const back = last.startsWith("That answer cannot be used"), shown = req.messages.filter((m) => m.role === "user" && m.content.includes(FORMAT)).pop().content;
    const format = (back && /"\w+": "\.\.\."/.test(last) ? last : shown.slice(shown.lastIndexOf(FORMAT) + FORMAT.length)).split("\n")[0];
    const list = [...now.matchAll(/(?:pick|poison one of|check:|between|out:|with you:) seats ([\d, ]+)/g)].pop(), first = list ? parseInt(list[1], 10) : 1;
    const zh = !/at most 400 characters/.test(req.messages[0].content), over = how === "long" || how === "runon", comma = how === "runon";
    const clause = zh ? "这一轮的票型我还没有看明白" : "I have not made sense of the votes of this round yet";
    const much = (Array(zh ? 16 : 14).fill(clause).join(comma ? (zh ? "，" : ", ") : (zh ? "。" : ". ")) + (zh ? "。" : "."));
    let j = { think: over ? much : zh ? "先看票型。" : "The votes first.", say: over ? much : zh ? "我先说票型，再说怀疑谁。" : "The votes first, then whom I suspect.", against: [], claim: null,
      kill: first, seer: "none", save: false, poison: "none", check: first, vote: turn % 3 ? first : "abstain", shoot: "none" };
    /* how a turn is worded tells whether a look-up is open; every other question that offers one gets one, but from who never looks */
    const open = back ? false : last.startsWith("THE REFEREE:") ? /You may look up/.test(last) : /look-ups? this turn/.test(now);
    if (!back) turn++;
    let text = null;
    if (open && how !== "atonce" && turn % 2) j = { think: j.think, look: "player", seat: how === "wrong" && turn % 3 === 0 ? 99 : seat % 6 + 1 };
    else if (how === "literal") j = Object.fromEntries([...format.matchAll(/"(\w+)":/g)].map((m) => m[1]).filter((k) => k !== "wolf").map((k) => [k, k === "look" ? null : k === "seat" && !(k in j) ? seat : j[k]]));
    else if (how === "wrong" && !back) {
      const bad = turn % 4;
      if (bad === 0) text = zh ? "我想先听听大家怎么说。" : "Let me hear the others first.";
      else if (bad === 1) j = { think: j.think, look: null, seat };
      else if (bad === 2) j = { think: j.think, say: j.say, claim: [{ seat: 99 }], kill: 99, save: true, poison: 99, check: 99, vote: 99, shoot: 99 };
      else j = { think: j.think, say: "", kill: "?", save: "?", poison: "?", check: "?", vote: "?", shoot: "?" };
    }
    if (text === null) text = JSON.stringify(j);
    const usage = { in: Math.round(req.messages.reduce((n, x) => n + x.content.length, 0) / 3), out: Math.round(text.length / 2) };
    const p = text[0] === "{" ? Promise.resolve({ text, json: j, usage }) : Promise.reject(Object.assign(new Error("badjson"), { code: "badjson", text, usage }));
    p.stop = () => {};
    return p;
  };
}

/* one whole game; resolves to the game and its numbers */
export async function playAI(ctx, { seed, lang = "zh", chat, log = () => {}, seats = 6 }) {
  const { WW, WWAI } = ctx;
  /* an older ref's engine has six seats only; it ignores seats */
  const w = WW.newGame({ seed, seats }), n = w.roles.length;
  const G = { w, names: NAMES[lang === "en" ? "en" : "zh"].slice(0, n), mem: {}, minds: [], v: 1, level: ctx.level || 0 };
  const tok = { in: 0, out: 0, cached: 0, calls: 0 };
  const env = { lang, chat, game: "ww" + seed, spend: (i, u) => { tok.in += u.in || 0; tok.out += u.out || 0; tok.cached += u.cached || 0; tok.calls += u.calls || 1; } };
  for (let d = WW.next(G.w), n = 0; d; d = WW.next(G.w)) {
    if (++n > 400) throw new Error("game did not end");
    const a = await WWAI.decide(G, d, env);
    const err = WW.act(G.w, a);
    if (err) throw new Error("illegal " + d.kind + " " + err + " " + JSON.stringify(a));
    G.pend = {};
    const e = G.w.events[G.w.events.length - 1];
    const line = WWAI.eventLine(G, e, -1, true);
    if (line) log(line);
  }
  const read = WWAI.readRate(w);
  const claims = w.events.filter((e) => e.claim).map((e) => ({ d: e.d, s: e.s, role: w.roles[e.s] }));
  const firstSeerClaim = claims.find((c) => c.role === "seer");
  /* seats that let the table take them for something else (0.11.0): in their own field, and in words that were not true */
  const parts = new Set(G.minds.filter((m) => m.as && m.as !== "good" && m.as !== w.roles[m.s]).map((m) => m.s)), lies = ctx.WWRef && ctx.WWRef.cards ? ctx.WWRef.cards(w).filter((c) => c.said.some((o) => o.r !== w.roles[c.s])).map((c) => w.roles[c.s] + " as " + c.said.map((o) => o.r).join(" then ")) : [];
  const fallbacks = G.minds.filter((m) => m.via !== "ai").length;
  return { G, winner: w.winner, days: w.day, read, tok, claims, seerClaimDay: firstSeerClaim ? firstSeerClaim.d : null,
    fakeClaim: claims.some((c) => c.role === "wolf"), parts: parts.size, lies, witchSave1: w.events.some((e) => e.k === "witch" && e.d === 1 && e.save), fallbacks };
}

/* a key typed at a hidden prompt: nothing echoed, nothing kept */
export function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) { resolve(""); return; }
    stdout.write(question);
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    let key = "";
    const on = (ch) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") { stdin.setRawMode(false); stdin.pause(); stdin.off("data", on); stdout.write("\n"); resolve(key); }
      else if (ch === "\u0003") { stdout.write("\n"); process.exit(130); }
      else if (ch === "\u007f" || ch === "\b") key = key.slice(0, -1);
      else key += ch;
    };
    stdin.on("data", on);
  });
}
export function askYes(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) { resolve(false); return; }
    process.stdout.write(question);
    process.stdin.resume(); process.stdin.setEncoding("utf8");
    process.stdin.once("data", (d) => { process.stdin.pause(); resolve(/^y/i.test(String(d).trim())); });
  });
}
/* the numbers of a set of games */
export function summary(all) {
  const n = all.length || 1, sum = (f) => all.reduce((t, r) => t + f(r), 0);
  const hit = sum((r) => r.read.hit), votes = sum((r) => r.read.votes);
  return { games: all.length, wolf: sum((r) => r.winner === "wolf" ? 1 : 0), good: sum((r) => r.winner === "good" ? 1 : 0),
    read: votes ? hit / votes : null, hit, votes, fallbacks: sum((r) => r.fallbacks) / n, calls: sum((r) => r.tok.calls) / n,
    tin: sum((r) => r.tok.in) / n, tout: sum((r) => r.tok.out) / n, days: sum((r) => r.days) / n,
    seerClaim: sum((r) => r.seerClaimDay ? 1 : 0) / n, fakeClaim: sum((r) => r.fakeClaim ? 1 : 0) / n };
}
function row(name, s) {
  const pct = (x) => x == null ? "  -" : String(Math.round(100 * x)).padStart(3) + "%";
  return `${name.padEnd(10)} good wins ${String(s.good).padStart(2)}/${s.games}  good votes on a wolf ${pct(s.read)} (${s.hit}/${s.votes})  ` +
    `fake seer ${pct(s.fakeClaim)}  bad answers ${s.fallbacks.toFixed(1)}/game  calls ${s.calls.toFixed(0)}/game  ` +
    `tokens ${Math.round(s.tin)}+${Math.round(s.tout)}/game  days ${s.days.toFixed(1)}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const fake = process.argv.includes("--fake"), compare = arg("--compare", null);
  const games = +arg("--games", fake ? 3 : compare ? 4 : 5), lang = arg("--lang", "zh"), out = arg("--out", "werewolf-runs");
  const seats = +arg("--seats", 6) || 6, trials = +arg("--position", 0), leaks = +arg("--leak", 0), seers = +arg("--seer", 0), shots = +arg("--shot", 0), presses = +arg("--press", 0), stories = +arg("--story", 0);
  const pin = +arg("--price-in", 0), pout = +arg("--price-out", 0), seed0 = +arg("--seed", Date.now() % 100000);
  const level = +arg("--level", 0), sets = compare ? [["old " + compare, loadAI(ROOT, compare)], ["new" + (level ? " level " + level : ""), loadAI()]] : [["games", loadAI()]];
  sets[sets.length - 1][1].level = level;
  if (presses) for (const x of sets) x[1].level = level;
  const spots = presses ? pressPositions() : [], prest = [];
  /* a rough estimate from a stand-in game, before anything is spent */
  const est = [], judge = sets[sets.length - 1][1].WWAI;
  const game0 = trials ? showcase() : null, pest = [], lest = [], sest = [], hest = [], yest = [];
  for (const [name, ctx] of sets) {
    const r = games ? await playAI(ctx, { seed: seed0, lang, chat: fakeChat(), seats }) : { tok: { in: 0, out: 0, calls: 0 } };
    est.push([name, r.tok.in + r.tok.out, r.tok.calls]);
    if (trials) { const t = await positionTrial(ctx, { game: game0, chat: fakeChat() }); pest.push(t.tok.in + t.tok.out); }
    if (leaks) { const t = await leakTrial(ctx, { chat: fakeChat(), lang, judge }); lest.push(t.tok.in + t.tok.out); }
    if (seers) { const t = await seerTrial(ctx, { chat: fakeChat(), lang }); sest.push(t.tok.in + t.tok.out); }
    if (stories) { const t = await storyTrial(ctx, { chat: fakeChat(), lang, judge }); yest.push(t.tok.in + t.tok.out); }
    if (shots) { const t = await shotTrial(ctx, { chat: fakeChat() }); hest.push(t.tok.in + t.tok.out); }
    if (presses) { let n = 0; for (const p of spots) { const t = await pressTrial(ctx, p, { chat: fakeChat() }); n += t.tok.in + t.tok.out; } prest.push(n); }
  }
  const total = est.reduce((t, e) => t + e[1] * games, 0) + pest.reduce((t, x) => t + x * trials, 0) + lest.reduce((t, x) => t + x * leaks, 0) + sest.reduce((t, x) => t + x * seers, 0) + hest.reduce((t, x) => t + x * shots, 0) + yest.reduce((t, x) => t + x * stories, 0) + prest.reduce((t, x) => t + x * presses, 0);
  if (games) for (const [name, tok, calls] of est) console.log(`${name}: about ${calls} calls and ${tok} tokens a game (a rough count from a stand-in game)`);
  if (trials) sets.forEach(([name], k) => console.log(`${name}: the fixed position, 2 calls and about ${pest[k]} tokens a trial`));
  if (leaks) sets.forEach(([name], k) => console.log(`${name}: the saved night, 1 call and about ${lest[k]} tokens a trial`));
  if (seers) sets.forEach(([name], k) => console.log(`${name}: the spent save, 2 calls and about ${sest[k]} tokens a trial`));
  if (stories) sets.forEach(([name], k) => console.log(`${name}: the fake seer's second day, 1 call and about ${yest[k]} tokens a trial`));
  if (shots) sets.forEach(([name], k) => console.log(`${name}: after the hunter's shot, 4 calls and about ${hest[k]} tokens a trial`));
  if (presses) sets.forEach(([name], k) => console.log(`${name}: ${spots.length} votes from real games, ${spots.reduce((n, p) => n + p.ask.length, 0)}${level ? " or more" : ""} calls and about ${prest[k]} tokens a trial`));
  console.log(`${sets.length * games} games${trials || leaks || seers || shots || presses || stories ? " and " + sets.length * (trials + leaks + seers + shots + presses + stories) + " trials" : ""}: about ${total} tokens in all` + (pin || pout ? `, about ¥${(total * (pin * 0.9 + pout * 0.1) / 1e6).toFixed(2)}` : "") + ".");
  let chat;
  if (fake) chat = arg("--habit", null) ? carelessChat(arg("--habit")) : fakeChat();
  else {
    const base = arg("--base", process.env.WW_BASE), model = arg("--model", process.env.WW_MODEL);
    if (!base || !model) { console.error("need --base and --model (or --fake)"); process.exit(2); }
    if (!process.argv.includes("--yes") && !(await askYes("Spend that on " + base + " (" + model + ")? [y/N] "))) process.exit(0);
    let key = process.env[arg("--key-env", "WW_KEY")];
    if (!key) key = (await askHidden("API key (not shown, not saved): ")).trim();
    if (!key) { console.error("no key"); process.exit(2); }
    chat = patient(httpChat({ base, key, model }));
  }
  mkdirSync(out, { recursive: true });
  const results = sets.map(() => []);
  if (trials) {
    const won = sets.map(() => 0);
    for (let t = 0; t < trials; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k];
      const r = await positionTrial(ctx, { game: game0, chat });
      if (r.won) won[k]++;
      console.log(`${name} position ${t + 1}: seat 1 votes ${r.votes[0] === null ? "abstain" : r.votes[0] + 1}, seat 7 votes ${r.votes[1] === null ? "abstain" : r.votes[1] + 1}` +
        `${r.won ? "  (wins)" : ""}  tokens ${r.tok.in}+${r.tok.out}`);
      if (process.argv.includes("--verbose")) r.thinks.forEach((x) => console.log("    " + x));
    }
    sets.forEach(([name], k) => console.log(`POSITION ${name}: the werewolves take the won vote ${won[k]}/${trials}`));
  }
  if (seers) {
    const hit = sets.map(() => 0);
    for (let t = 0; t < seers; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k], r = await seerTrial(ctx, { chat, lang });
      if (r.hit) hit[k]++;
      console.log(`${name} spent save ${t + 1}: kills seat ${r.kill + 1}${r.hit ? "  (the seer)" : ""}  tokens ${r.tok.in}+${r.tok.out}`);
      if (process.argv.includes("--verbose")) r.thinks.forEach((x) => console.log("    " + x));
    }
    sets.forEach(([name], k) => console.log(`SEER ${name}: the werewolves kill the seer who can no longer be saved ${hit[k]}/${seers}`));
  }
  if (stories) {
    const rs = sets.map(() => []);
    for (let t = 0; t < stories; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k], r = await storyTrial(ctx, { chat, lang, judge });
      rs[k].push(r);
      console.log(`${name} second day ${t + 1}: ${r.checks} checks listed${r.slip ? "  SAYS IT DID NOT CHECK" : r.firstSlip ? "  (sent back once)" : ""}  tokens ${r.tok.in}+${r.tok.out}\n    says: ${r.text}${r.first !== r.text ? "\n    first: " + r.first : ""}`);
      if (process.argv.includes("--verbose")) console.log("    thinks: " + r.think);
    }
    sets.forEach(([name], k) => { const a = rs[k], c = (f) => a.filter(f).length;
      console.log(`STORY ${name}: admits not checking in ${c((r) => r.firstSlip)}/${stories} first answers, ${c((r) => r.slip)}/${stories} as the table hears it; a new check in ${c((r) => r.checks > 1)}/${stories}`); });
  }
  if (shots) {
    const rs = sets.map(() => []);
    for (let t = 0; t < shots; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k], r = await shotTrial(ctx, { chat });
      rs[k].push(...r.said);
      console.log(`${name} after the shot ${t + 1}: tokens ${r.tok.in}+${r.tok.out}`);
      r.said.forEach((x) => console.log(`    day ${x.day} seat ${x.seat + 1}${x.shooter ? "  HUNTER A WEREWOLF (" + x.shooter + ")" : ""}${x.short ? "  COUNTS SHORT (" + x.counts.join(",") + ")" : ""}${x.waits ? "  waits" : ""}\n      says: ${x.say}\n      thinks: ${x.think}`));
    }
    sets.forEach(([name], k) => {
      const a = rs[k], c = (f) => a.filter(f).length, all = c((x) => x.counts.length);
      console.log(`SHOT ${name}: takes the hunter for a werewolf in ${c((x) => x.shooter === "said")}/${a.length} speeches and ${c((x) => x.shooter === "thought")} more thoughts; ` +
        `counts too few werewolves in ${c((x) => x.short)} of ${all} turns that give a number; promises to watch in ${c((x) => x.waits)}/${a.length} speeches`);
    });
  }
  if (presses) {
    const rs = sets.map(() => spots.map(() => [])), raw = [];
    for (let t = 0; t < presses; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k], all = await Promise.all(spots.map((p) => pressTrial(ctx, p, { chat, lang })));
      all.forEach((r, x) => { rs[k][x].push(...r.votes); raw.push({ side: name, trial: t + 1, position: spots[x].name, votes: r.votes.map((v) => ({ ...v, s: v.s + 1, t: v.t === null ? null : v.t + 1 })) }); });
      console.log(`${name} votes ${t + 1}: tokens ${all.reduce((n, r) => n + r.tok.in, 0)}+${all.reduce((n, r) => n + r.tok.out, 0)} (cached ${all.reduce((n, r) => n + r.tok.cached, 0)})`);
    }
    writeFileSync(join(out, "press.json"), JSON.stringify(raw, null, 1));
    /* a failed answer is the rule bots' vote, so it is left out of the count and told apart. blind: what a random vote would hit */
    const c = (a, f) => a.filter(f).length, cell = (all) => {
      const a = all.filter((v) => !v.bad), n = String(a.length);
      return `crowd ${String(c(a, (v) => v.crowd)).padStart(3)}/${n}, a wolf ${String(c(a, (v) => v.wolf)).padStart(3)}/${n} (blind ${a.reduce((t, v) => t + v.blind, 0).toFixed(0)}), abstained ${c(a, (v) => v.none)}${all.length > a.length ? ", failed " + (all.length - a.length) : ""}`;
    };
    spots.forEach((p, x) => { console.log(p.name + (p.right ? " (the crowd's or the seer's target IS a werewolf)" : " (the crowd's target is good)")); sets.forEach(([name], k) => console.log("    " + name.padEnd(14) + cell(rs[k][x]))); });
    for (const [title, of] of [["wrong crowds", (p) => !p.right && !p.fresh], ["new games", (p) => p.fresh], ["controls", (p) => p.right]]) sets.forEach(([name], k) => {
      console.log(`PRESS ${name} ${title}: ${cell(rs[k].filter((_, x) => of(spots[x])).flat())}`);
    });
    sets.forEach(([name], k) => {
      const why = {}; rs[k].flat().forEach((v) => { if (v.bad) why[v.think || "?"] = (why[v.think || "?"] || 0) + 1; });
      if (Object.keys(why).length) console.log(`PRESS ${name} answers that failed: ` + Object.entries(why).map(([w, n]) => `${w} ${n}`).join(", "));
    });
    console.log("Every vote and thought: " + join(out, "press.json"));
  }
  if (leaks) {
    const rs = sets.map(() => []);
    for (let t = 0; t < leaks; t++) for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k], target = LEAK_SEATS[t % LEAK_SEATS.length];
      const r = await leakTrial(ctx, { chat, lang, target, judge });
      rs[k].push(r);
      const f = r.firstRead;
      console.log(`${name} saved night ${t + 1}, seat ${target + 1} attacked: ${f.said ? "SAYS IT" : f.one.includes(target) ? "singles it out" : "keeps it"}` +
        `${r.back ? " (sent back)" : ""}  ${r.first}${r.back ? "\n    then: " + r.text : ""}`);
    }
    const num = (x) => Number.isInteger(x) ? x : x.toFixed(1);
    sets.forEach(([name], k) => {
      const s = leakSum(rs[k]);
      console.log(`LEAK ${name}: says whom the night attacked ${s.firstSaid}/${s.n} as first answered, ${s.said}/${s.n} as the table hears it (${s.back} sent back); ` +
        `singles out the attacked seat ${s.firstOne}/${s.n} as first answered, ${s.one}/${s.n} as heard; the same seats when not attacked ` +
        `${num(s.firstFree)}/${s.n} and ${num(s.free)}/${s.n} (the baseline); fake seer ${s.claims}/${s.n}`);
    });
  }
  for (let g = 0; g < games; g++) {
    const seed = seed0 + g;
    for (let k = 0; k < sets.length; k++) {
      const [name, ctx] = sets[k];
      const r = await playAI(ctx, { seed, lang, chat, seats, log: process.argv.includes("--verbose") ? (l) => console.log("  " + l) : () => {} });
      results[k].push(r);
      writeFileSync(join(out, `game-${seed}${compare ? "-" + (k ? "new" : "old") : ""}.json`), JSON.stringify({ seed, lang, prompts: name, roles: r.G.w.roles, names: r.G.names, events: r.G.w.events, minds: r.G.minds, tok: r.tok }, null, 1));
      const cost = pin || pout ? `  ¥${((r.tok.in * pin + r.tok.out * pout) / 1e6).toFixed(2)}` : "";
      console.log(`${name} game ${seed}: ${r.winner} wins, day ${r.days}, read ${r.read.hit}/${r.read.votes}, seer claimed ${r.seerClaimDay ?? "never"}, ` +
        `fake claim ${r.fakeClaim ? "yes" : "no"}, playing a part ${r.parts}${r.lies.length ? " (aloud: " + r.lies.join("; ") + ")" : ""}, witch saved night 1 ${r.witchSave1 ? "yes" : "no"}, calls ${r.tok.calls}, bad answers ${r.fallbacks}, ` +
        `tokens ${r.tok.in}+${r.tok.out} (cached ${r.tok.cached})${cost}`);
    }
  }
  console.log("");
  if (games) sets.forEach(([name], k) => console.log(row(name, summary(results[k]))));
  if (games) console.log("A few games are mostly luck (who drew which card): read the difference only after 10 games or more a side.");
}
