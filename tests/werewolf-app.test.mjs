// registry/apps/werewolf (狼人杀 0.1.0, watch only): six AI seats play to a winner over a fake PAD.ai; no seat's prompt
// ever holds another seat's role or night; a broken answer is played by a rule bot; a stopped game is saved and offered
// again; tools/werewolf-ai.mjs plays the same engine with a stand-in model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bootDom } from "./dom-vm.mjs";
import { loadAI, playAI, fakeChat } from "../tools/werewolf-ai.mjs";

const FILE = "registry/apps/werewolf/index.html";
const flush = () => new Promise((r) => setImmediate(r));
const click = (el) => (el.listeners.click || []).forEach((f) => f({}));
/* the fake DOM keeps children but no joined text: gather it */
const text = (el) => (el.textContent || "") + (el.children || []).map(text).join(" ");
async function run(app, until, steps = 4000) { for (let i = 0; i < steps && !until(); i++) { app.advance(100); await flush(); } }

function pad(opts = {}) {
  const saves = {}, calls = [], ended = [], handlers = {};
  const p = {
    lang: "zh", saves, calls, ended, handlers,
    save: (k, v) => { saves[k] = JSON.parse(JSON.stringify(v)); }, remove: (k) => { delete saves[k]; },
    load: (k) => Promise.resolve(k === "game" ? opts.saved || null : null),
    sfx() {}, on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); }, off() {}, exit() {},
    ai: {
      lines: () => Promise.resolve([{ id: "l1", name: "Line A", model: "m", def: true }]),
      status: () => Promise.resolve({ state: "ready", left: { day: 1e6, month: 1e7 } }),
      chat(req) {
        calls.push(req);
        const text = (opts.ai || legal)(req);
        const pr = Promise.resolve().then(() => {
          const m = /\{[\s\S]*\}/.exec(text);
          return { text, json: m ? JSON.parse(m[0]) : undefined, usage: { in: 1000, out: 40, cached: 0 } };
        });
        pr.stop = () => {};
        return pr;
      },
      usage: () => Promise.resolve({ calls: calls.length, in: calls.length * 1000, out: calls.length * 40 }),
      endGame: (g) => ended.push(g),
    },
  };
  return p;
}
const lastMsg = (req) => req.messages[req.messages.length - 1].content;
/* a model that always answers legally: the first seat the question offers */
function legal(req) {
  const q = lastMsg(req), now = q.slice(q.lastIndexOf("NOW:"));
  const m = /(?:pick|check|seats) ([\d, ]+)/.exec(now), seat = m ? parseInt(m[1], 10) : 0;
  return JSON.stringify({ think: "想一想", kill: seat, check: seat, vote: seat, save: /You may save them/.test(now), poison: 0,
    say: /last words/.test(now) ? "我是好人。" : "我先听听。", claim: null });
}

test("a watch game of six AI runs to a winner, every seat hearing only what it may know", async () => {
  const p = pad();
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  click(app.els.watch);
  await run(app, () => p.saves.game && p.saves.game.w.winner);
  await run(app, () => p.ended.length > 0, 50);
  const g = p.saves.game;
  assert.ok(g.w.winner === "good" || g.w.winner === "wolf", "a winner");
  assert.ok(p.calls.length >= 15, "calls " + p.calls.length);
  assert.equal(p.ended.length, 1);
  assert.match(app.els.result.textContent, /赢了/);
  for (const req of p.calls) {
    const seat = +/seat(\d)/.exec(req.who)[1] - 1, role = g.w.roles[seat], sys = req.messages[0].content;
    assert.match(sys, new RegExp("YOU ARE seat " + (seat + 1)));
    const all = req.messages.map((m) => m.content).join("\n");
    for (let k = 0; k < 6; k++) {
      if (k === seat) continue;
      const theirs = g.w.roles[k];
      if (role === "wolf" && theirs === "wolf") continue;
      assert.ok(!all.includes("seat " + (k + 1) + " 「" + g.names[k] + "」 is a WEREWOLF") || role === "seer", "only the seer hears a check");
    }
    assert.equal(/YOUR TEAMMATE/.test(sys), role === "wolf");
    if (role !== "witch") assert.ok(!/werewolves attacked/.test(all), "only the witch hears the victim");
    if (role !== "wolf") assert.ok(!/werewolves chose to kill/.test(all), "only wolves hear their kill");
    if (role !== "seer") assert.ok(!/your check:/.test(all), "only the seer hears checks");
  }
});

test("an answer that breaks a rule goes back once, then a rule bot plays it and the log says so", async () => {
  const p = pad({ ai: (req) => (/kill/.test(lastMsg(req)) ? JSON.stringify({ think: "x", kill: 9 }) : legal(req)) });
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  click(app.els.watch);
  await run(app, () => p.saves.game && p.saves.game.w.day >= 2);
  const g = p.saves.game;
  assert.ok(g.minds.some((m) => m.k === "kill" && m.via === "fallback" && m.why === "invalid"));
  assert.ok(p.calls.some((r) => /cannot be used: kill must be one of seats/.test(lastMsg(r))));
  assert.match(text(app.els.log), /规则机器人代打/);
});

test("a game stopped half way is saved and offered again", async () => {
  const p = pad();
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  click(app.els.watch);
  await run(app, () => p.saves.game && p.saves.game.w.events.some((e) => e.k === "dawn"));
  click(app.els.menuBtn);
  await run(app, () => false, 10);
  const saved = p.saves.game;
  assert.ok(!saved.w.winner);
  const p2 = pad({ saved });
  const app2 = bootDom(FILE, { pad: p2 });
  await run(app2, () => false, 5);
  assert.equal(app2.els.resume.hidden, false);
  click(app2.els.resume);
  await run(app2, () => p2.saves.game && p2.saves.game.w.winner);
  assert.ok(p2.saves.game.w.winner);
});

test("tools/werewolf-ai.mjs plays the app's engine with a stand-in model and measures the good side's votes", async () => {
  const ctx = loadAI();
  for (let seed = 1; seed <= 4; seed++) {
    const r = await playAI(ctx, { seed, chat: fakeChat() });
    assert.ok(r.winner === "good" || r.winner === "wolf");
    assert.ok(r.tok.calls > 10);
    assert.ok(r.read.votes > 0);
  }
});

/* every call of a game, by seat, from tools/werewolf-ai.mjs with a recording stand-in model */
async function recorded(seed) {
  const ctx = loadAI(), base = fakeChat(), reqs = [];
  const chat = (req) => { reqs.push(req); return base(req); };
  const r = await playAI(ctx, { seed, chat });
  return { G: r.G, reqs };
}
const seatOfReq = (req) => +/seat(\d)/.exec(req.who)[1] - 1;
const allText = (req) => req.messages.map((m) => m.content).join("\n");
const nameOf = (G, x) => "seat " + (x + 1) + " 「" + G.names[x] + "」";

test("the private facts of every night reach their own role in every later turn, and nobody else", async () => {
  let saves = 0, checks = 0, kills = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { G, reqs } = await recorded(seed);
    const w = G.w, ev = w.events;
    /* the event index each request was made at: the requests come in order, so a fact counts from the next request on */
    let at = 0;
    const atOf = reqs.map((req) => {
      const sit = /(?:Night|Day) (\d+)\./.exec(req.messages[req.messages.length - 1].content);
      return sit ? +sit[1] : 0;
    });
    reqs.forEach((req, n) => {
      const i = seatOfReq(req), role = w.roles[i], text = allText(req), day = atOf[n];
      for (const e of ev) {
        if (e.d >= day) continue; /* a night before this day or night (night d comes before day d, so strictly earlier) */
        if (e.k === "witch" && e.save) {
          const line = "used your save on " + nameOf(G, e.saved);
          assert.equal(text.includes(line), role === "witch", `seed ${seed} seat ${i + 1} (${role}) night ${e.d} save`);
          if (role === "witch") { assert.ok(text.includes("Your save: used on night " + e.d + " on " + nameOf(G, e.saved))); saves++; }
        }
        if (e.k === "check") {
          const line = "your check: " + nameOf(G, e.s) + " is " + (e.wolf ? "a WEREWOLF" : "good");
          assert.equal(text.includes(line), role === "seer", `seed ${seed} seat ${i + 1} (${role}) check`);
          if (role === "seer") { assert.ok(text.includes(nameOf(G, e.s) + (e.wolf ? " WEREWOLF" : " good") + " (night " + e.d + ")")); checks++; }
        }
        if (e.k === "knife") {
          const line = "the werewolves chose to kill " + nameOf(G, e.s);
          assert.equal(text.includes(line), role === "wolf", `seed ${seed} seat ${i + 1} (${role}) kill`);
          if (role === "wolf") kills++;
        }
        if (e.k === "victim") assert.equal(text.includes("the werewolves attacked " + nameOf(G, e.s)), role === "witch");
      }
      if (role === "wolf") for (let k = 0; k < 6; k++) if (k !== i && w.roles[k] === "wolf") assert.ok(text.includes("Your teammate: " + nameOf(G, k)));
      if (role !== "wolf") assert.ok(!/YOUR TEAMMATE|Your teammate/.test(text));
    });
  }
  assert.ok(saves > 5 && checks > 5 && kills > 5, `saves ${saves} checks ${checks} kills ${kills}`);
});

test("no two names at a table share a letter", async () => {
  for (let k = 0; k < 40; k++) {
    const p = pad();
    const app = bootDom(FILE, { pad: p });
    await run(app, () => false, 3);
    click(app.els.watch);
    await run(app, () => p.saves.game, 20);
    const names = p.saves.game.names;
    assert.equal(names.length, 6);
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      assert.ok(![...names[a]].some((c) => names[b].includes(c)), names.join(" "));
    }
  }
});
