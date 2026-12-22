// registry/apps/odd-word (谁是卧底): the recorded game plays to the end for free; a watch game of six AI and a game
// with you in it run to a winner over a fake PAD.ai; a clue that says the word is refused; the AI never sees another
// seat's word; a game stopped half way is saved and offered again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bootDom } from "./dom-vm.mjs";
import fs from "node:fs";
import vm from "node:vm";

const FILE = "registry/apps/odd-word/index.html";
const flush = () => new Promise((r) => setImmediate(r));

let lastPad = null; /* the pad of the app being booted: one app at a time in these tests */
function pad(opts = {}) {
  const saves = {}, calls = [], ended = [], guards = [], handlers = {};
  const p = {
    lang: opts.lang || "zh", saves, calls, ended, guards, handlers,
    guard: (t) => guards.push(t),
    save: (k, v) => { saves[k] = JSON.parse(JSON.stringify(v)); },
    remove: (k) => { delete saves[k]; },
    load: (k) => Promise.resolve(opts.saved && k === "game" ? opts.saved : opts.setup && k === "setup" ? opts.setup : null),
    sfx() {}, on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); }, off() {}, exit() {},
  };
  lastPad = p;
  if (opts.ai) p.ai = {
    lines: () => Promise.resolve(opts.lines || [{ id: "l1", name: "Line A", model: "model-a", def: true }]),
    status: () => Promise.resolve({ state: "ready", left: { day: 1000000, month: 10000000 } }),
    chat(req) {
      calls.push(req);
      const text = opts.ai(req);
      const pr = Promise.resolve().then(() => {
        const m = /\{[\s\S]*\}/.exec(text);
        return { text, json: m ? JSON.parse(m[0]) : undefined, usage: { in: 1000, out: 40, cached: 0, est: false } };
      });
      pr.stop = () => {};
      return pr;
    },
    usage: () => Promise.resolve({ calls: calls.length, in: calls.length * 1000, out: calls.length * 40 }),
    endGame: (g) => ended.push(g),
  };
  return p;
}
/* the newest message of a turn: the seat's conversation ends with it */
const lastMsg = (req) => req.messages[req.messages.length - 1].content;
/* a turn sent back once: lo-agents adds the model's answer and the reason after the turn's own user message */
const isRetry = (req) => !/^ref\./.test(req.who) && !/^(SINCE YOUR LAST TURN|NOW:)/.test(lastMsg(req));
/* a model that always answers legally: a new clue each time, or a vote for the first seat it may vote for */
function smartAi(req) {
  const q = lastMsg(req);
  const may = /You may vote for seats ([\d, ]+)\./.exec(q);
  if (may) return JSON.stringify({ think: "他的描述最含糊", vote: +may[1].split(",")[0], jab: "就你了" });
  return JSON.stringify({ think: "先说得稳一点", say: "常见的东西" + req.who });
}
async function run(app, until, steps = 3000) {
  for (let i = 0; i < steps && !until(); i++) { app.advance(100); await flush(); }
}
const click = (el) => (el.listeners.click || []).forEach((f) => f({}));
/* a choice on the cover menu, by what it does (the menu is a lo-title canvas, so a test picks by the act behind it) */
const acts = (app) => (app.els.cover.getAttribute("data-acts") || "").split(" ");
const pick = (app, act) => {
  const i = acts(app).indexOf(act), press = (b) => (lastPad.handlers.press || []).forEach((f) => f(b));
  assert.ok(i >= 0, act + " is on the menu");
  for (let k = 0; k < 9; k++) press("up");
  for (let k = 0; k < i; k++) press("down");
  press("a");
};
/* over: won, and the AI have had their word after the game (none in the recording) */
const over = (p) => p.saves.game && p.saves.game.phase === "over" && (p.saves.game.posted || p.saves.game.mode === "demo");

test("the recorded game plays to the end with no AI line, and the table wins", async () => {
  const p = pad();
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  assert.match(app.els.state.textContent, /看录像/);
  assert.deepEqual(acts(app).slice(0, 3), ["demo", "play", "watch"], "no AI line: the recording first, play and watch there but locked");
  pick(app, "play"); await run(app, () => false, 3);
  assert.equal(app.els.setup.hidden, true, "a locked game does not open");
  pick(app, "demo");
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.equal(g.winner, "civ");
  assert.equal(g.seats[1].alive, false);
  assert.equal(g.seats[3].alive, false);
  assert.ok(g.log.every((e) => !e.bot), "every recorded answer passed the checks");
  assert.equal(g.log.filter((e) => e.k === "desc").length, 11);
  assert.match(app.els.result.textContent, /平民赢了/);
});

test("six AI play to a winner; each seat is told only its own word, never whether it is the odd one", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.ok(g.winner === "civ" || g.winner === "spy");
  /* the odd side wins only once it is as many as the others (one against one), or when the rounds run out */
  const oddIn = g.odd.filter((i) => g.seats[i].alive).length, restIn = g.seats.filter((s) => s.alive).length - oddIn;
  if (g.winner === "spy") assert.ok(oddIn >= restIn || g.round >= 8, "odd " + oddIn + " rest " + restIn + " round " + g.round);
  else assert.equal(oddIn, 0);
  /* the prompt says "undercover", never "odd": a model thinking in Chinese read "odd" as 奇数 */
  for (const req of p.calls) for (const m of req.messages) assert.ok(!/\bodd\b/i.test(String(m.content)), "no 'odd' in what " + req.who + " reads");
  assert.match(p.calls[0].messages[0].content, /the undercover side wins as soon as the undercover is as many as the others \(one against one\)/);
  assert.ok(p.calls.length >= 12 && p.calls.length <= 80, "calls: " + p.calls.length);
  for (const req of p.calls.filter((r) => !/\.end$/.test(r.who))) {
    const seat = +/^s(\d)\./.exec(req.who)[1] - 1;
    const odd = g.odd.includes(seat), mine = odd ? g.pair[1] : g.pair[0], theirs = odd ? g.pair[0] : g.pair[1];
    const all = req.messages.map((m) => m.content).join("\n");
    assert.ok(req.messages[0].content.endsWith("YOUR WORD: " + mine + "."), req.who);
    assert.ok(!all.includes(theirs), req.who + " must not see the other word: " + theirs + " in " + all.slice(Math.max(0, all.indexOf(theirs) - 80), all.indexOf(theirs) + 40));
    assert.ok(!/You are (the odd one|the undercover)\.|[Ss]eat \d+ (holds|has) the (odd|undercover)/.test(all), req.who);
    assert.equal(req.game, g.game);
  }
  assert.deepEqual(p.ended, [g.game]);
  await run(app, () => /token/.test(app.els.cost.textContent), 20);
  assert.match(app.els.cost.textContent, /token/);
  /* after the game: the result is said, then every AI thinks it over slowly and says one line, thought kept and shown */
  const ends = p.calls.filter((r) => /\.end$/.test(r.who));
  assert.equal(ends.length, 6, "all six, out or in");
  assert.ok(ends.every((r) => r.max === 1500 && r.quick === undefined), "with the model's own thinking on");
  for (const r of ends) {
    const i = +r.who[1] - 1, odd = g.odd.includes(i), won = (g.winner === "spy") === odd;
    assert.ok(lastMsg(r).includes(g.pair[0]) && lastMsg(r).includes(g.pair[1]), "both words are open now");
    assert.match(lastMsg(r), new RegExp("You " + (odd ? "were the undercover" : "had the common word") + " and your side " + (won ? "won" : "lost")));
  }
  const res = g.log.findIndex((e) => e.k === "sys" && /(赢了|获胜|胜)/.test(e.t)), posts = g.log.filter((e) => e.k === "post");
  assert.equal(posts.length, 6);
  assert.ok(res >= 0 && res < g.log.indexOf(posts[0]), "the result first, then the words after the game");
  assert.ok(posts.every((e) => e.w === "先说得稳一点" && /^常见的东西s\d\.end$/.test(e.t)));
  assert.ok(app.els.log.children.some((row) => row.children && row.children[1] && /感言/.test(row.children[1].children[0].textContent)), "tagged 感言");
});

test("with you at the table: a clue with your word is refused, your clue and vote go in, the game ends", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  let refused = false, voted = 0, lastWords = 0, talked = 0;
  for (let i = 0; i < 4000 && !over(p); i++) {
    app.advance(100); await flush();
    /* the fake DOM keeps old children when textContent is cleared: the newest controls are at the end */
    const act = app.els.act.children;
    if (/轮到你了/.test(app.els.hint.textContent) && act.length) {
      const g = p.saves.game, me = g.seats.findIndex((s) => s.human), word = g.odd.includes(me) ? g.pair[1] : g.pair[0];
      const row = act[act.length - 1], input = row.children[0], say = row.children[1];
      if (!refused) {
        input.value = "就是" + word + "嘛";
        click(say);
        assert.match(app.els.hint.textContent, /不能说出你的词/);
        refused = true;
      }
      input.value = "我每天都会碰到。";
      click(say);
    } else if (/投票：/.test(app.els.hint.textContent)) {
      /* a vote is a tap on a face: the six newest seats, the pickable ones marked */
      const seats = app.els.seats.children.slice(-6), pick = seats.find((d) => d.classList.contains("pick"));
      if (pick) { assert.ok(!seats.some((d, i) => d.classList.contains("pick") && p.saves.game.seats[i].human)); click(pick); }
    } else if (/^投给 .+？/.test(app.els.hint.textContent) && act.length) {
      /* the second step: a jab (too long first, refused), then the vote button */
      const row = act[act.length - 1], input = row.children[0], cast = row.children[1];
      input.value = "这句嘴炮写得实在是太长太长太长了根本放不下啊"; click(cast);
      assert.match(app.els.hint.textContent, /20 字以内/);
      input.value = "就是你"; click(cast); voted++;
    } else if (/说说你的看法|你平票了/.test(app.els.hint.textContent) && act.length) {
      /* the discussion: say a view the first time, skip after; a tie: a line for yourself */
      const row = act[act.length - 1];
      if (!talked || /你平票了/.test(app.els.hint.textContent)) { row.children[0].value = "我觉得有人说得太含糊了"; click(row.children[1]); talked++; }
      else click(row.children[2]);
    } else if (/你出局了/.test(app.els.hint.textContent) && act.length) {
      const row = act[act.length - 1], input = row.children[0];
      input.value = "冤枉啊"; click(row.children[1]); lastWords++;
    }
  }
  const g = p.saves.game;
  assert.equal(g.phase, "over");
  assert.ok(refused);
  assert.ok(voted > 0, "voted by tapping a face");
  assert.ok(talked > 0 && g.log.some((e) => e.k === "talk" && g.seats[e.s].human), "your view is in the discussion");
  assert.ok(g.log.some((e) => e.k === "talk" && !g.seats[e.s].human), "the AI talk too");
  assert.ok(g.log.some((e) => e.k === "vote" && e.s === g.seats.findIndex((s) => s.human) && e.t === "就是你"), "your jab is in the log");
  if (lastWords) assert.ok(g.log.some((e) => e.k === "last" && e.t === "冤枉啊"));
  const me = g.seats.findIndex((s) => s.human);
  assert.ok(g.log.some((e) => e.k === "desc" && e.s === me && e.t === "我每天都会碰到。"));
});

test("a clue with the word is sent back with the reason; said again, the rule bot speaks and is marked", async () => {
  const ai = (req) => {
    if (/You may vote/.test(lastMsg(req)) && !isRetry(req)) return smartAi(req);
    const word = /YOUR WORD: (.+)\.$/.exec(req.messages[0].content)[1], retry = isRetry(req), seat = +req.who[1];
    return JSON.stringify({ say: !retry || seat % 2 ? "就是" + word : "说点新的" + req.who });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 5 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const retries = p.calls.filter(isRetry);
  assert.ok(retries.length > 0);
  assert.match(lastMsg(retries[0]), /must not contain/);
  const clues = p.saves.game.log.filter((e) => e.k === "desc");
  assert.ok(clues.some((e) => e.bot) && clues.some((e) => !e.bot));
  assert.ok(clues.every((e) => !e.t.includes(p.saves.game.pair[0]) && !e.t.includes(p.saves.game.pair[1])));
});

test("a saved half game is offered again on the menu", async () => {
  const saved = { v: 1, lang: "zh", game: "wx", mode: "watch", pair: ["猫", "狗"], spy: 0, round: 1, phase: "desc", start: 0, turn: 2,
    log: [], votes: {}, winner: null, seats: Array.from({ length: 6 }, (_, i) => ({ name: "A" + i, card: i, av: i, alive: true })) };
  const p = pad({ ai: smartAi, saved });
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  assert.equal(acts(app)[0], "resume", "the saved game leads the menu");
  pick(app, "resume");
  await run(app, () => over(p));
  assert.equal(p.saves.game.game, "wx");
  /* the first two clues of round 1 were given before the save: it went on from seat 3 */
  assert.equal(p.calls[0].who, "s3.d1");
});

test("a tied vote puts nobody out and the next round's prompts still build", async () => {
  /* everyone votes for the next seat along: six different votes, a tie every round */
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (!may) return JSON.stringify({ say: "常见的东西" + req.who });
    const seat = +req.who[1], can = may[1].split(",").map(Number);
    return JSON.stringify({ vote: can.find((n) => n > seat) || can[0], jab: "" });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 11 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.ok(g.log.some((e) => e.k === "tie"));
  /* a first tie: the tied each say one line, then everyone still in votes again between them; a second tie leaves nobody out */
  const pk = g.log.find((e) => e.k === "pk");
  assert.ok(pk && pk.c.length >= 2);
  const at = g.log.indexOf(pk);
  const runoff = g.log.filter((e) => e.k === "vote" && e.pk && e.r === pk.r);
  assert.equal(runoff.length, g.log.filter((e) => e.k === "vote" && !e.pk && e.r === pk.r).length, "everyone still in votes in the runoff");
  assert.ok(runoff.every((e) => pk.c.includes(e.v) && e.v !== e.s));
  const defs = g.log.slice(at).filter((e) => e.k === "def");
  assert.deepEqual(defs.slice(0, pk.c.length).map((e) => e.s).sort(), pk.c.slice().sort(), "each tied player says a line first");
  assert.ok(g.log.indexOf(defs[pk.c.length - 1]) < g.log.indexOf(runoff[0]));
  assert.ok(p.calls.some((r) => /^s\d\.p\d$/.test(r.who) && /You are tied with/.test(lastMsg(r))));
  assert.ok(p.calls.some((r) => /A runoff: seats/.test(lastMsg(r))));
  assert.ok(g.log.some((e) => e.k === "desc" && e.r === 2), "round 2 was played");
  assert.ok(p.calls.some((r) => /^s\d\.d2$/.test(r.who) && r.messages.some((m) => /A tie again: nobody is out/.test(m.content))));
});

test("faces: 16 x 16 in the four tones, an outlined head, and different seeds give different faces", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync("registry/apps/odd-word/src/faces.js", "utf8"), ctx);
  const seen = new Set();
  for (let k = 0; k < 200; k++) {
    const g = ctx.OW_FACE(k * 7919 + 1);
    assert.equal(g.length, 256);
    assert.ok(g.every((t) => t >= -1 && t <= 3 && Number.isInteger(t)));
    assert.equal(g[8 * 16 + 0], -1, "the corners stay clear");
    assert.ok(g.filter((t) => t === 0).length > 20, "an ink outline");
    seen.add(g.join(","));
  }
  assert.ok(seen.size > 150, "faces vary: " + seen.size);
});

/* the menu's two levels: a select per level, changed as a person would */
function setLevel(app, k, id) {
  const row = app.els.levels.children.filter((c) => c.className === "setrow")[k];
  const sel = row.children[1].children[0];
  sel.value = id;
  (sel.listeners.change || []).forEach((f) => f({}));
}
const textOf = (el) => (el.textContent || "") + (el.children || []).map(textOf).join("");

test("two levels on the menu: the odd ones play on their line, the table on its own; a watch game adds to the model record", async () => {
  const lines = [{ id: "l1", name: "Line A", model: "model-a", def: true }, { id: "l2", name: "Line B", model: "model-b", def: false }];
  const p = pad({ ai: smartAi, lines });
  const app = bootDom(FILE, { pad: p, seed: 9 });
  await run(app, () => false, 5);
  assert.equal(app.els.levels.hidden, false, "two lines: the menu offers the two levels");
  setLevel(app, 0, "l1"); setLevel(app, 1, "l2");
  assert.deepEqual(p.saves.setup.lv, { civ: "l1", odd: "l2" });
  pick(app, "watch");
  await run(app, () => false, 3);
  assert.equal(app.els.setup.hidden, false, "the setup comes first");
  click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  g.seats.forEach((s, i) => assert.equal(s.line, g.odd.includes(i) ? "l2" : "l1"));
  for (const req of p.calls) assert.equal(req.line, g.seats[+req.who[1] - 1].line, req.who);
  const b = p.saves.bench;
  const A = b.models["Line A / model-a"], B = b.models["Line B / model-b"];
  assert.equal(A.games, 5); assert.equal(B.games, 1);
  assert.equal(B.spy.n, 1, "the smarter line played the odd word");
  const end = app.els.act.children[app.els.act.children.length - 1];
  click(end.children[2]); await run(app, () => false, 3);
  assert.equal(app.els.menu.hidden, false, "回菜单 goes back to the cover");
  pick(app, "bench");
  assert.equal(app.els.stats.hidden, false);
  assert.match(app.els.benchNote.textContent, /20 局/);
});

test("with you at the table the seats' lines stay hidden: the line would say who is odd", async () => {
  const lines = [{ id: "l1", name: "Line A", model: "model-a", def: true }, { id: "l2", name: "Line B", model: "model-b", def: false }];
  const p = pad({ ai: smartAi, lines });
  const app = bootDom(FILE, { pad: p, seed: 9 });
  await run(app, () => false, 5);
  setLevel(app, 1, "l2");
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => /轮到你了|投票/.test(app.els.hint.textContent), 2000);
  assert.ok(p.saves.game.seats.some((s) => s.line === "l2"), "the odd seat is on the other line");
  assert.ok(!/Line A|Line B/.test(textOf(app.els.log)), "no line name in the chat while you play");
});

test("the model record counts only finished watch games, once", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync("registry/apps/odd-word/src/bench.js", "utf8"), ctx);
  const B = ctx.OW_BENCH, st = B.empty();
  const seats = Array.from({ length: 6 }, (_, i) => ({ lineName: i % 2 ? "B" : "A", model: "m", tok: 100, alive: true }));
  const log = [{ k: "vote", s: 1, v: 0, r: 1 }, { k: "vote", s: 2, v: 3, r: 1 }, { k: "desc", s: 2, t: "x", bot: 1, r: 1 }];
  const game = { mode: "watch", phase: "over", winner: "civ", spy: 0, seats, log };
  assert.equal(B.record(st, { ...game, mode: "play" }), false, "a person at the table: not counted");
  assert.equal(B.record(st, { ...game, phase: "vote" }), false);
  assert.equal(B.record(st, game), true);
  assert.equal(B.record(st, game), false, "counted once");
  const a = st.models["A / m"], b = st.models["B / m"];
  assert.deepEqual([a.games, a.spy.n, a.spy.won, a.civ.n, a.civ.won], [3, 1, 0, 2, 2]);
  assert.deepEqual([b.votes.n, b.votes.hit], [1, 1]);
  assert.deepEqual([a.votes.n, a.votes.hit, a.turns, a.bot], [1, 0, 2, 1]);
  const rows = B.rows(st);
  assert.equal(rows[0].enough, false);
  assert.equal(rows.find((r) => r.name === "B").hit, 100);
});

test("two odd ones: both get the odd word, the prompt says so; the table must find both, the odd side wins at parity", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 21 });
  await run(app, () => false, 5);
  pick(app, "watch");
  await run(app, () => false, 3);
  /* the first row of the setup holds the odd-one picker */
  const sel = app.els.setRows.children.slice(-7)[0].children[0].children[0];
  sel.value = "2"; (sel.listeners.change || []).forEach((f) => f({}));
  click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.equal(g.seats.length, 6);
  assert.equal(g.odd.length, 2);
  const first = p.calls[0].messages[0].content;
  assert.match(first, /6 players sit at a table/);
  assert.match(first, /Two players, the undercovers/);
  assert.match(first, /the undercovers still in are as many as the others \(two against two\)/);
  assert.match(first, /cover for them/);
  const odd = g.odd.filter((i) => g.seats[i].alive).length, rest = g.seats.filter((s) => s.alive).length - odd;
  if (g.winner === "civ") assert.equal(odd, 0, "the table wins only when both are out");
  else assert.ok(odd >= rest || g.round >= 6, "odd " + odd + " rest " + rest);
});

test("thoughts: kept with each move, fed back to the same seat, shown while watching and only after the game when you play", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 4 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.ok(g.log.some((e) => e.k === "desc" && e.w === "先说得稳一点"));
  assert.ok(g.log.some((e) => e.k === "vote" && e.w === "他的描述最含糊"));
  /* one conversation per seat, only ever added to (LoAgents.memory): round 2's turn starts with round 1's turns as they
     were sent, its own answers (thoughts included) among them, and the system message never changes. Only the newest
     message carries the full question and the JSON to answer with: in the history it becomes its events and a short tag */
  const seat = +p.calls[0].who[1];
  const mine = p.calls.filter((r) => +r.who[1] === seat && !isRetry(r));
  const d1 = mine.find((r) => r.who.endsWith(".d1")), d2 = mine.find((r) => r.who.endsWith(".d2"));
  assert.ok(d1 && d2);
  const n = d1.messages.length;
  assert.deepEqual(d2.messages.slice(0, n - 1), d1.messages.slice(0, n - 1), "an earlier turn is never changed");
  const was = lastMsg(d1), now = d2.messages[n - 1].content;
  assert.equal(now, was.slice(0, was.indexOf("NOW: ")) + "NOW: Round 1, your clue.", "the history keeps the events and a short tag");
  assert.ok(!d2.messages.slice(1, -1).some((m) => /ANSWER WITH ONE JSON OBJECT/.test(m.content)), "the JSON format only in the newest message");
  assert.ok(d2.messages.some((m) => m.role === "assistant" && m.content.includes("先说得稳一点")));
  assert.ok(d2.messages.some((m) => m.role === "assistant" && m.content.includes("他的描述最含糊")));
  assert.match(lastMsg(d2), /^SINCE YOUR LAST TURN:/);
  /* the table's state is spelled out each turn */
  assert.match(lastMsg(d2), /Round 2 of 8\. Still in: seats [\d, ]+\./);
  assert.match(d2.messages[0].content, /hunt the undercover/);
  const deep = (el) => el.className === "why" || (el.children || []).some(deep);
  assert.ok(app.els.log.children.some(deep));
});

test("a clue someone already said is sent back", async () => {
  const ai = (req) => {
    if (/You may vote/.test(lastMsg(req))) return smartAi(req);
    return JSON.stringify({ say: isRetry(req) ? "换个说法" + req.who : "大家都知道" });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 8 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => (p.saves.game && p.saves.game.round > 1) || over(p));
  const clues = p.saves.game.log.filter((e) => e.k === "desc" && e.r === 1);
  assert.equal(clues.filter((e) => e.t === "大家都知道").length, 1, "only the first one said it");
  assert.ok(p.calls.some((r) => isRetry(r) && /already said/.test(lastMsg(r))));
});

test("while a seat thinks, its bubble blinks at the foot of the chat; the runtime trying again is said on screen", async () => {
  const p = pad({ ai: smartAi });
  const chat = p.ai.chat, held = [];
  p.ai.chat = (req) => {
    if (held.length) return chat(req);
    let answer; const pr = new Promise((ok) => { answer = ok; }); pr.stop = () => {};
    held.push({ req, answer });
    return pr;
  };
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => held.length > 0, 50);
  const row = app.els.log.children.filter((c) => c.id === "typing").pop();
  assert.ok(row, "a typing bubble is in the chat");
  const bub = row.children.find((c) => c.className === "bub");
  const dots = bub.children.find((c) => c.className === "dots");
  assert.equal(dots.children.length, 3);
  assert.equal(typeof held[0].req.onRetry, "function", "the app hears of the runtime's tries");
  held[0].req.onRetry({ n: 2, of: 3, why: "timeout" });
  assert.match(app.els.hint.textContent, /超时.*重试 2\/3/);
  held[0].answer({ text: smartAi(held[0].req), json: JSON.parse(smartAi(held[0].req)), usage: { in: 1, out: 1, cached: 0, est: false } });
  await run(app, () => over(p));
  assert.ok(over(p));
});

test("the word pairs: no word twice, neither word holds the other, English pairs share no word", () => {
  const W = vm.runInNewContext(fs.readFileSync("registry/apps/odd-word/src/words.js", "utf8") + ";OW_WORDS");
  for (const lang of ["zh", "en"]) {
    const seen = new Set();
    assert.ok(W[lang].length >= 60, lang + " has enough pairs");
    for (const [a, b] of W[lang]) {
      assert.ok(a !== b && !a.includes(b) && !b.includes(a), a + " / " + b);
      for (const w of [a, b]) { assert.ok(!seen.has(w), "twice: " + w); seen.add(w); }
      if (lang === "en") assert.ok(!a.split(" ").some((w) => b.split(" ").includes(w)), a + " / " + b);
    }
  }
});

test("your own name: typed on the setup page (three characters at most), a crown in your seat's corner, and the AI are told who sits where", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3);
  const row = app.els.setRows.children.find((r) => r.children[1] && r.children[1].id === "myName");
  assert.ok(row, "the setup has a name box when you play");
  row.children[1].value = "阿梁好人<b>";
  (row.children[1].listeners.change || []).forEach((f) => f({}));
  assert.equal(row.children[1].value, "阿梁好");
  assert.equal(p.saves.setup.me, "阿梁好");
  click(app.els.go);
  const seatCalls = () => p.calls.filter((r) => !/^ref\./.test(r.who));
  for (let i = 0; i < 300 && !seatCalls().length; i++) {
    app.advance(100); await flush();
    const act = app.els.act.children;
    if (/轮到你了/.test(app.els.hint.textContent) && act.length) {
      const r = act[act.length - 1]; r.children[0].value = "我每天都会碰到。"; click(r.children[1]);
    }
  }
  const g = p.saves.game, me = g.seats.findIndex((s) => s.human);
  assert.equal(g.seats[me].name, "阿梁好");
  assert.equal(g.seats.filter((s) => s.name === "阿梁好").length, 1);
  /* the bar keeps its room for your word; your own face wears a crown instead */
  assert.match(app.els.tag.textContent, /你的词：/);
  assert.ok(!/阿梁好/.test(app.els.tag.textContent));
  const seats = app.els.seats.children.slice(-6);
  assert.ok(seats[me].children.some((c) => c.className === "crown"), "your seat has the crown in its corner");
  assert.ok(seats.every((d, k) => k === me || !d.children.some((c) => c.className === "crown")));
  assert.ok(seats.every((d) => d.children[0].className === "face"), "faces stay as they are");
  const sys = seatCalls()[0].messages[0].content;
  assert.match(sys, new RegExp("THE TABLE: .*seat " + (me + 1) + " 「阿梁好」"));
  assert.match(sys, /call them by their name/);
});

test("the discussion and the suspicion scores: one view each before the vote, scores kept per seat and shown when watching", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q), seat = +req.who[1];
    const sus = {}; for (let k = 1; k <= 6; k++) if (k !== seat) sus[k] = k === 3 ? 90 : 10;
    if (may) return JSON.stringify({ think: "看三号", sus, vote: +may[1].split(",")[0], jab: "" });
    if (/The discussion:/.test(q)) return JSON.stringify({ think: "说说", sus, say: "三号那句有点怪" + req.who });
    return JSON.stringify({ think: "稳", near: "隔壁的词", sus: { ...sus, 9: 50, 2: "abc" }, say: "常见的东西呀" + req.who });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  const r1 = g.log.filter((e) => e.r === 1);
  const lastDesc = r1.map((e) => e.k).lastIndexOf("desc"), firstTalk = r1.findIndex((e) => e.k === "talk"), firstVote = r1.findIndex((e) => e.k === "vote");
  assert.ok(lastDesc < firstTalk && firstTalk < firstVote, "clues, then the discussion, then the vote");
  assert.equal(r1.filter((e) => e.k === "talk").length, 6);
  /* scores are by seat index, only for other seats in play, numbers only */
  const d = r1.find((e) => e.k === "desc" && e.s !== 2);
  assert.equal(d.sus[2], 90);
  assert.ok(!(d.s in d.sus) && !(8 in d.sus) && Object.values(d.sus).every((v) => typeof v === "number"));
  assert.ok(p.calls.every((r) => /"sus": \{"\d": 0-100/.test(lastMsg(r)) || /voted out, and you had the common word|The game is over/.test(lastMsg(r))));
  /* the seat sees its own scores again in its conversation */
  const later = p.calls.find((r) => r.who === "s1.t1");
  assert.ok(later.messages.some((m) => m.role === "assistant" && /"sus"/.test(m.content)));
  /* while watching, the review line lists the scores, the most suspected first */
  const line = app.els.log.children.map((c) => JSON.stringify(c, (k, v) => (k === "parentNode" ? undefined : v))).find((t) => /怀疑度：/.test(t));
  assert.ok(line, "the suspicion line is shown");
  /* the clue turn asks for the neighbouring word first; it is kept for the review */
  assert.equal(d.near, "隔壁的词");
  assert.ok(p.calls.filter((r) => /Your clue/.test(lastMsg(r))).every((r) => /"near": "\.\.\."/.test(lastMsg(r)) && /true of BOTH/.test(lastMsg(r))));
  assert.ok(app.els.log.children.some((c) => JSON.stringify(c, (k, v) => (k === "parentNode" ? undefined : v)).includes("猜旁边的词：隔壁的词")));
});

test("a clue too short is sent back; your going out says so, opens the words and is noted in the result", async () => {
  let p;
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) {
      /* everyone votes for you while you are in */
      const can = may[1].split(",").map(Number), me = p.saves.game.seats.findIndex((x) => x.human) + 1;
      return JSON.stringify({ vote: can.includes(me) ? me : can[0], jab: "" });
    }
    if (/Your clue/.test(q) && !isRetry(req)) return JSON.stringify({ say: "嗯" });
    return JSON.stringify({ say: "日常会用到的" + req.who });
  };
  p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 3 });
  let lastTried = false;
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  for (let i = 0; i < 4000 && !over(p); i++) {
    app.advance(100); await flush();
    const act = app.els.act.children, h = app.els.hint.textContent;
    if (/轮到你了/.test(h) && act.length) { const r = act[act.length - 1]; r.children[0].value = "好"; click(r.children[1]); assert.match(app.els.hint.textContent, /太短了/); r.children[0].value = "我每天都会碰到。"; click(r.children[1]); }
    else if (/说说你的看法/.test(h) && act.length) click(act[act.length - 1].children[2]);
    else if (/你平票了/.test(h) && act.length) { const r = act[act.length - 1]; r.children[0].value = "我是好人"; click(r.children[1]); }
    else if (/投票：/.test(h)) { const pick = app.els.seats.children.slice(-6).find((d) => d.classList.contains("pick")); if (pick) click(pick); }
    else if (/^投给 .+？/.test(h) && act.length) click(act[act.length - 1].children[1]);
    else if (/你出局了，说句遗言/.test(h) && act.length) {
      /* nothing is open yet while you say them: only your own word, no marks, no thoughts, no "you are out" line */
      const r = act[act.length - 1], g = p.saves.game, me = g.seats.findIndex((s) => s.human);
      const other = g.odd.includes(me) ? g.pair[0] : g.pair[1];
      assert.match(app.els.tag.textContent, /你的词：/, "your own word only");
      assert.ok(!app.els.tag.textContent.includes(other));
      assert.ok(!app.els.seats.children.slice(-6).some((d) => d.children.some((c) => c.className === "mark")), "no odd mark");
      assert.ok(!g.log.some((e) => e.k === "sys" && /你出局了。/.test(e.t)), "the reveal waits for the last words");
      /* the other word is refused too (said by chance it would spoil it for the table), then the last words are skipped */
      r.children[0].value = "快投" + other + "那位"; click(r.children[1]);
      assert.match(app.els.hint.textContent, /两个都不能说/); lastTried = true;
      click(r.children[2]);
    }
  }
  assert.ok(lastTried, "your last words were asked for");
  const g = p.saves.game;
  const retry = p.calls.find((r) => isRetry(r) && /Your clue/.test(r.messages[r.messages.length - 3].content));
  assert.ok(retry && /too short: at least 5 characters/.test(lastMsg(retry)));
  const me = g.seats.findIndex((s) => s.human);
  assert.equal(g.seats[me].alive, false, "the table voted you out");
  assert.equal(g.seats[me].outAt, 1);
  const outLine = g.log.findIndex((e) => e.k === "sys" && /你出局了。接下来看 AI 打完/.test(e.t));
  assert.ok(outLine >= 0 || g.phase === "over");
  if (outLine >= 0) assert.ok(g.log.slice(0, outLine).some((e) => e.k === "out" && e.s === me), "said after you go out and leave your words");
  assert.match(app.els.tag.textContent, /平民的词：/, "now the words are open");
  assert.match(app.els.result.textContent, /你在第 1 轮出局/);
});

test("part of your own word is sent back too: two of its characters in a row, in a clue or in the discussion", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "" });
    const word = /YOUR WORD: (.+)\.$/.exec(req.messages[0].content)[1];
    if (/The discussion:/.test(q) && !isRetry(req)) return JSON.stringify({ say: "我觉得和" + word.slice(0, 2) + "差得远" });
    return JSON.stringify({ say: "日常会用到的东西" + req.who });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 4 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  const back = p.calls.filter((r) => isRetry(r) && /^s\d\.t\d$/.test(r.who));
  assert.ok(back.length > 0, "the discussion line with part of the word went back");
  assert.match(lastMsg(back[0]), /must not contain/);
  const ok = (t, w) => ![...Array(Math.max(0, w.length - 1)).keys()].some((k) => t.includes(w.substr(k, 2)));
  for (const e of g.log.filter((x) => x.k === "talk" || x.k === "desc")) {
    const w = g.odd.includes(e.s) ? g.pair[1] : g.pair[0];
    assert.ok(w.length < 2 || ok(e.t, w), e.t + " / " + w);
  }
  assert.match(p.calls[0].messages[0].content, /any two of its characters in a row/);
});

test("deep thinking after the clues: every AI thinks once, slowly, in private; the setup can turn it off", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "" });
    if (/take a moment to think this round over/.test(q)) return JSON.stringify({ think: "秘密笔记" + req.who, near: "邻词", sus: { 1: 10 } });
    return JSON.stringify({ say: "日常会用到的东西" + req.who });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.equal(g.deep, true, "on by default");
  const m1 = p.calls.filter((r) => /^s\d\.m1$/.test(r.who));
  assert.equal(m1.length, 6, "every AI seat thinks once in round 1");
  assert.ok(m1.every((r) => r.quick === undefined && r.max === 1500), "with the model's own thinking on");
  const r1 = g.log.filter((e) => e.r === 1);
  const lastDesc = r1.map((e) => e.k).lastIndexOf("desc"), firstNote = r1.findIndex((e) => e.k === "note"), firstTalk = r1.findIndex((e) => e.k === "talk");
  assert.ok(lastDesc < firstNote && firstNote < firstTalk, "after the clues, before the discussion");
  /* a note is private: no other seat's prompt ever holds it, its own conversation does */
  for (const r of p.calls) {
    const seat = r.who[1];
    const notes = r.messages.map((x) => x.content).join("\n").match(/秘密笔记s(\d)/g) || [];
    assert.ok(notes.every((n) => n === "秘密笔记s" + seat), r.who + " saw another seat's note");
  }
  const note = r1.find((e) => e.k === "note");
  assert.match(note.w, /^秘密笔记s\d\.m1$/);
  assert.equal(note.near, "邻词");
  /* turned off in the setup: no thinking turn at all */
  const p2 = pad({ ai });
  const app2 = bootDom(FILE, { pad: p2, seed: 7 });
  await run(app2, () => false, 5);
  pick(app2, "watch"); await run(app2, () => false, 3);
  const sel = app2.els.setRows.children.find((r) => r.children[1] && r.children[1].children && r.children[1].children[0] &&
    r.children[1].children[0].children && r.children[1].children[0].children.some((o) => o.value === "off"));
  const s2 = sel.children[1].children[0];
  s2.value = "off"; (s2.listeners.change || []).forEach((f) => f({}));
  click(app2.els.go);
  await run(app2, () => over(p2));
  assert.equal(p2.saves.game.deep, false);
  assert.ok(!p2.calls.some((r) => /\.m\d$/.test(r.who)));
});

test("the words streamed while a seat types stop short of any part of its word", async () => {
  const p = pad({ ai: smartAi });
  const chat = p.ai.chat, held = [];
  p.ai.chat = (req) => {
    if (held.length) return chat(req);
    let answer; const pr = new Promise((ok) => { answer = ok; }); pr.stop = () => {};
    held.push({ req, answer });
    return pr;
  };
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => held.length > 0, 50);
  const req = held[0].req, word = /YOUR WORD: (.+)\.$/.exec(req.messages[0].content)[1];
  /* the fake page finds an element by id in its own table: the typing line is app.els.typingText */
  const shown = () => app.els.typingText.textContent.trim();
  const head = '{"think":"x","say":"';
  req.onText("", head + "我觉得");
  assert.equal(shown(), "我觉得");
  req.onText("", head + "我觉得" + word[0]);
  assert.equal(shown(), "我觉得", "a first character that may start a piece of the word waits");
  req.onText("", head + "我觉得" + word + "很好");
  assert.equal(shown(), "我觉得", "the word and all after it stay hidden");
  req.onText("", head + "像" + word.slice(word.length - 2) + "吗");
  assert.equal(shown(), "像", "two of its characters in a row stay hidden too");
  req.onText("", head + "换个说法");
  assert.equal(shown(), "换个说法", "the next try starts over");
  held[0].answer({ text: smartAi(req), json: JSON.parse(smartAi(req)), usage: { in: 1, out: 1, cached: 0, est: false } });
  await run(app, () => over(p));
  assert.ok(over(p));
});

test("an AI clue that names another player is sent back: the clue part only describes the word", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "" });
    if (/Your clue/.test(q)) {
      const other = /THE TABLE: seat 1 「([^」]+)」/.exec(req.messages[0].content)[1];
      return JSON.stringify({ say: req.who[1] === "2" ? other + "你这话我听着可疑" : "日常常见的东西" + req.who });
    }
    if (isRetry(req)) return JSON.stringify({ say: "日常常见的东西" + req.who + "又一句" });
    return JSON.stringify({ say: "说点别的" + req.who });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 5 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const back = p.calls.find((r) => r.who === "s2.d1" && isRetry(r));
  assert.ok(back && /no names and no judging other players/.test(lastMsg(back)), "sent back with the reason");
  assert.ok(!p.saves.game.log.some((e) => e.k === "desc" && /可疑/.test(e.t)));
});

test("the referee reads your lines: a rule's own words come back, an ok or a failure lets the line through", async () => {
  const refs = [];
  let refFails = false;
  const ai = (req) => {
    if (/^ref\./.test(req.who)) {
      refs.push(req);
      if (refFails) throw Object.assign(new Error("down"), { code: "server" });
      return JSON.stringify({ rule: /谐音梗/.test(lastMsg(req)) ? "sound" : /别管我/.test(lastMsg(req)) ? "judge" : "ok" });
    }
    return smartAi(req);
  };
  const p = pad({ ai });
  const chat = p.ai.chat;
  p.ai.chat = (req) => { try { return chat(req); } catch (e) { const pr = Promise.reject(e); pr.stop = () => {}; return pr; } };
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  let done = false, other = "";
  for (let i = 0; i < 2000 && !done; i++) {
    app.advance(100); await flush();
    const act = app.els.act.children;
    if (/轮到你了/.test(app.els.hint.textContent) && act.length) {
      const g = p.saves.game, me = g.seats.findIndex((s) => s.human), r = act[act.length - 1];
      other = g.seats.find((s, j) => j !== me).name;
      /* a name: the program sends it back before any referee */
      r.children[0].value = other + "说得不对吧我觉得"; click(r.children[1]);
      assert.match(app.els.hint.textContent, /描述只说你的词/);
      assert.equal(refs.length, 0, "no referee for what the program already caught");
      /* the referee's ruling, in the rule's own words */
      r.children[0].value = "这是一个谐音梗的东西"; click(r.children[1]);
      assert.match(app.els.hint.textContent, /裁判在看/);
      await run(app, () => !/裁判在看/.test(app.els.hint.textContent), 50);
      assert.match(app.els.hint.textContent, /裁判：这句用了你的词的谐音或拼音/);
      assert.equal(refs.length, 1);
      const sys = refs[0].messages[0].content, user = lastMsg(refs[0]);
      assert.equal(refs[0].messages.length, 2, "no conversation: the same system prompt every time");
      assert.ok(!/谐音梗/.test(sys) && !g.pair.some((w) => sys.includes(w)), "the system prompt holds no game's words");
      const mine = g.odd.includes(me) ? g.pair[1] : g.pair[0], theirs = g.odd.includes(me) ? g.pair[0] : g.pair[1];
      assert.ok(user.includes(mine) && !user.includes(theirs), "the referee knows your word, never the other one");
      assert.equal(refs[0].quick, true);
      /* an ok lets it through */
      r.children[0].value = "我每天都会碰到。"; click(r.children[1]);
      await run(app, () => p.saves.game.log.some((e) => e.k === "desc" && e.s === me), 50);
      done = true;
    }
  }
  assert.ok(done, "you gave a clue");
  /* a referee that fails lets your line through */
  refFails = true;
  let talked = false;
  for (let i = 0; i < 2000 && !talked; i++) {
    app.advance(100); await flush();
    const act = app.els.act.children;
    if (/说说你的看法/.test(app.els.hint.textContent) && act.length) {
      const r = act[act.length - 1]; r.children[0].value = "有人说得太含糊了"; click(r.children[1]);
      await run(app, () => p.saves.game.log.some((e) => e.k === "talk" && p.saves.game.seats[e.s].human), 100);
      talked = true;
    }
  }
  assert.ok(talked, "you were asked for a view");
  assert.ok(p.saves.game.log.some((e) => e.k === "talk" && e.t === "有人说得太含糊了"), "the referee failing let your view through");
});

test("a game on: HOME must be held, the menu button and the back key open a menu over the table, and it ends with a review", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 4 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => false, 3);
  assert.equal(p.guards[p.guards.length - 1], "这局存着，回来接着打", "while the game is on, HOME is held to leave");
  assert.equal(app.els.stop.textContent, "菜单");
  const labels = () => app.els.sheetBtns.children.slice(-4).map((b) => b.textContent);
  click(app.els.stop);
  assert.equal(app.els.sheet.hidden, false);
  assert.deepEqual(labels().slice(-3), ["继续", "规则", "回主菜单（这局存着）"]);
  click(app.els.sheetBtns.children[app.els.sheetBtns.children.length - 2]);
  assert.equal(app.els.sheetRules.hidden, false, "the rules open inside the menu");
  click(app.els.sheetBtns.children[app.els.sheetBtns.children.length - 3]);
  assert.equal(app.els.sheet.hidden, true, "继续 closes it and the game goes on");
  p.handlers.back.forEach((f) => f());
  assert.equal(app.els.sheet.hidden, false, "the back key opens the menu too");
  p.handlers.back.forEach((f) => f());
  assert.equal(app.els.sheet.hidden, true, "and closes it");
  await run(app, () => over(p));
  assert.equal(p.guards[p.guards.length - 1], null, "over: HOME leaves at a tap again");
  const row = app.els.act.children[app.els.act.children.length - 1];
  assert.equal(row.className, "row end");
  assert.deepEqual(row.children.map((b) => b.textContent), ["再来一局", "回顾", "回菜单"]);
  click(row.children[1]);
  assert.ok(app.els.table.classList.contains("review"), "回顾 folds the result and the faces away");
  const row2 = app.els.act.children[app.els.act.children.length - 1];
  assert.equal(row2.children[1].textContent, "结果");
  click(row2.children[1]);
  assert.ok(!app.els.table.classList.contains("review"));
});

test("the cover menu: every choice is on it in order, the lines and the rules open pages of their own, the back key comes back", async () => {
  const p = pad({ ai: smartAi });
  let left = 0; p.exit = () => { left++; };
  const app = bootDom(FILE, { pad: p, seed: 2 });
  await run(app, () => false, 5);
  assert.deepEqual(acts(app), ["play", "watch", "demo", "lines", "bench", "rules"]);
  pick(app, "lines");
  assert.equal(app.els.linesPage.hidden, false); assert.equal(app.els.menu.hidden, true);
  p.handlers.back.forEach((f) => f()); await run(app, () => false, 2);
  assert.equal(app.els.menu.hidden, false, "back from the lines page");
  pick(app, "rules");
  assert.equal(app.els.rulesPage.hidden, false);
  assert.ok(app.els.rulesP.textContent.length > 20, "the rules are written out");
  click(app.els.rulesBack); await run(app, () => false, 2);
  assert.equal(app.els.menu.hidden, false, "the page's own back button too");
  p.handlers.back.forEach((f) => f());
  assert.equal(left, 1, "back on the cover leaves the app");
});

test("a call the runtime stopped (the page went away) shows 断开了 with 继续, and 继续 asks that turn again", async () => {
  let stopOnce = true;
  const p = pad({ ai: smartAi });
  const chat = p.ai.chat;
  p.ai.chat = (req) => {
    if (stopOnce) { stopOnce = false; const e = new Error("stopped"); e.code = "stopped"; const pr = Promise.reject(e); pr.stop = () => {}; return pr; }
    return chat(req);
  };
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => /断开了/.test(app.els.hint.textContent), 50);
  assert.match(app.els.hint.textContent, /断开了/);
  const act = app.els.act.children, cont = act.find((b) => b.textContent === "继续");
  assert.ok(cont, "a 继续 button");
  const n = p.calls.length;
  click(cont); await run(app, () => p.calls.length > n, 50);
  assert.ok(p.calls.length > n, "the turn is asked again");
});

test("every AI is told how many undercovers there are, as a rule and each turn; with one, nobody has a partner", async () => {
  for (const k of [1, 2]) {
    const p = pad({ ai: smartAi, setup: { v: 1, ai: [], k } });
    const app = bootDom(FILE, { pad: p, seed: 5 });
    await run(app, () => false, 5);
    pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
    await run(app, () => p.calls.length > 0, 50);
    const sys = p.calls[0].messages[0].content, now = lastMsg(p.calls[0]);
    assert.equal(p.saves.game.odd.length, k);
    if (k === 1) {
      assert.match(sys, /There is exactly ONE undercover in this game\. Nobody has a partner or a team/);
      assert.ok(!/partner: cover for/.test(sys));
    } else assert.match(sys, /There are exactly TWO undercovers in this game, and they hold the same word/);
    assert.match(now, new RegExp("Undercovers in this game: " + k + ", still in: " + k + "\\."));
  }
});

test("in a game you play, the export waits until you are out or the game is over: it holds both words and who is odd", async () => {
  const p = pad({ ai: smartAi });
  p.exportFile = () => Promise.resolve("saved");
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => /轮到你了/.test(app.els.hint.textContent));
  click(app.els.stop);
  const labels = () => app.els.sheetBtns.children.slice(-4).map((b) => b.textContent);
  assert.ok(labels().length > 0, "the menu is open");
  assert.ok(!labels().some((t) => t.startsWith("导出这局")), "no export while you still play: " + labels().join(" / "));
});

test("an exported game loads back and plays again line by line; nothing is stored, no AI is called, a bad file is refused", async () => {
  let exported = null, next = null;
  const p = pad({ ai: smartAi });
  p.exportFile = (o) => { exported = o; return Promise.resolve("saved"); };
  p.importFile = () => Promise.resolve(next);
  const app = bootDom(FILE, { pad: p, seed: 6 });
  await run(app, () => false, 5);
  assert.ok(acts(app).includes("load"), "the cover offers 载入复盘 when files can be imported");
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  click(app.els.stop);
  const items = app.els.sheetBtns.children.slice(-4);
  click(items.find((b) => b.textContent.startsWith("导出这局"))); await flush();
  assert.ok(exported && JSON.parse(exported.data).game.log.length > 10);
  const end = app.els.act.children[app.els.act.children.length - 1];
  click(end.children[2]); await run(app, () => false, 3);
  const game = JSON.parse(exported.data).game, calls = p.calls.length;
  p.saves.game = { kept: 1 };
  /* as base64, the way some phones hand a .json back */
  next = { name: "x.json", type: "", data: "data:application/json;base64," + Buffer.from(exported.data, "utf8").toString("base64") };
  pick(app, "load"); await flush(); await flush();
  assert.equal(app.els.table.hidden, false, "the table opens");
  assert.match(app.els.hint.textContent, new RegExp("复盘：第 1 / " + game.log.length + " 句"));
  assert.ok(app.els.seats.children.slice(-6).every((d) => !d.classList.contains("out")), "everyone is in at the start");
  app.advance(1000); app.advance(5000); await flush();
  assert.match(app.els.hint.textContent, /复盘：第 [23] \//, "it moves on by itself");
  const row = app.els.act.children[app.els.act.children.length - 1];
  assert.deepEqual(row.children.map((b) => b.textContent), ["暂停", "下一句", "看结局"]);
  click(row.children[0]);
  const at = app.els.hint.textContent; app.advance(20000); await flush();
  assert.equal(app.els.hint.textContent, at, "paused");
  click(app.els.act.children[app.els.act.children.length - 1].children[1]);
  assert.notEqual(app.els.hint.textContent, at, "下一句 shows one more even while paused");
  click(app.els.act.children[app.els.act.children.length - 1].children[2]);
  assert.match(app.els.result.textContent, /赢了/);
  assert.match(app.els.words.textContent, new RegExp(game.pair[0]));
  const outs = game.seats.map((s, i) => s.alive ? -1 : i).filter((i) => i >= 0);
  outs.forEach((i) => assert.ok(app.els.seats.children.slice(-game.seats.length)[i].classList.contains("out")));
  const endRow = app.els.act.children[app.els.act.children.length - 1];
  assert.deepEqual(endRow.children.map((b) => b.textContent), ["从头再看", "回顾", "回菜单"]);
  assert.equal(p.calls.length, calls, "no AI");
  assert.deepEqual(p.saves.game, { kept: 1 }, "the saved game is left alone");
  click(endRow.children[2]); await run(app, () => false, 3);
  assert.deepEqual(p.saves.game, { kept: 1 }, "going back keeps it too");
  assert.equal(app.els.menu.hidden, false);
  /* not an export of this app, or broken: refused, the cover stays */
  for (const bad of ['{"app":"other","game":{}}', "not json", JSON.stringify({ app: "odd-word", game: { seats: [], log: [], pair: [], odd: [] } })]) {
    next = { name: "x.json", type: "application/json", data: bad };
    pick(app, "load"); await flush(); await flush();
    assert.equal(app.els.menu.hidden, false, bad);
  }
  /* out-of-range fields are cleaned, not trusted */
  const g2 = JSON.parse(exported.data);
  g2.game.seats[0].card = 999; g2.game.log.push({ r: 1, k: "desc", s: 42, t: "x" }, { r: 1, k: "evil", s: 0, t: "x" });
  next = { name: "x.json", type: "application/json", data: JSON.stringify(g2) };
  pick(app, "load"); await flush(); await flush();
  assert.equal(app.els.table.hidden, false);
  assert.match(app.els.hint.textContent, new RegExp("/ " + game.log.length + " 句"), "the two bad lines are dropped");
});

test("no AI line yet: 接 AI 线路 leads the cover and opens the handheld's AI page; the lines page has the same way in", async () => {
  let opened = 0;
  const p = pad({ ai: smartAi });
  p.ai.status = () => Promise.resolve({ state: "nokey", left: { day: 0, month: 0 } });
  p.ai.openSettings = () => { opened++; };
  const app = bootDom(FILE, { pad: p, seed: 2 });
  await run(app, () => false, 5);
  assert.deepEqual(acts(app).slice(0, 4), ["setup", "demo", "play", "watch"], "the way to fix it first, then the recording");
  pick(app, "setup");
  assert.equal(opened, 1, "PAD.ai.openSettings is called");
  pick(app, "lines");
  assert.equal(app.els.toAiSettings.hidden, false);
  click(app.els.toAiSettings);
  assert.equal(opened, 2);
  /* ready: no set-up item on the cover; an older runtime without openSettings: none either */
  const p2 = pad({ ai: smartAi });
  const app2 = bootDom(FILE, { pad: p2, seed: 2 });
  await run(app2, () => false, 5);
  assert.ok(!acts(app2).includes("setup"));
  const p3 = pad({ ai: smartAi });
  p3.ai.status = () => Promise.resolve({ state: "nokey", left: { day: 0, month: 0 } });
  const app3 = bootDom(FILE, { pad: p3, seed: 2 });
  await run(app3, () => false, 5);
  assert.ok(!acts(app3).includes("setup"), "no openSettings, no item");
  assert.equal(acts(app3)[0], "demo");
});
