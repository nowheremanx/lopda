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
    usage: () => Promise.resolve(opts.used || { calls: calls.length, in: calls.length * 1000, out: calls.length * 40 }),
    endGame: (g) => ended.push(g),
  };
  return p;
}
/* the question of a turn: the last message (the record, what the seat knows, the question), or the reason it was sent back */
const lastMsg = (req) => req.messages[req.messages.length - 1].content;
/* a turn sent back once: lo-agents adds the model's answer and the reason after the turn's own user message */
const isRetry = (req) => /^That answer cannot be used/.test(lastMsg(req));
/* the part of the question after NOW: and the word this seat was given */
const asked = (req) => { const t = req.messages[1].content; return t.slice(t.lastIndexOf("NOW:")); };
const wordIn = (req) => /^YOUR WORD: (.+)\.$/m.exec(req.messages[1].content)[1];
/* the marks a private read asks for: f(seat number) -> 0-10 */
const isRead = (req) => /\.m\d+$/.test(req.who);
const seatsToMark = (req) => (asked(req).match(/"(\d)": \["<word>"/g) || []).map((x) => +x[1]);
const marks = (req, f = () => 8) => { const m = {}; seatsToMark(req).forEach((k) => { m[k] = ["某物", f(k)]; }); return m; };
/* a model that always answers legally: a new clue each time, or a vote for the first seat it may vote for */
function smartAi(req) {
  const q = lastMsg(req);
  const may = /You may vote for seats ([\d, ]+)\./.exec(q);
  if (may) return JSON.stringify({ think: "他的描述最含糊", vote: +may[1].split(",")[0], jab: "就你了" });
  if (isRead(req)) return JSON.stringify({ marks: marks(req), near: "旁边", think: "先说得稳一点" });
  return JSON.stringify({ think: "先说得稳一点", say: "常见的东西" + req.who });
}
async function run(app, until, steps = 14000) {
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
/* the setup's rows of keys: 0 the AI's level, 1 how many undercovers; k: which key */
const seg = (app, row, k) => { const rows = app.els.setRows.children.filter((r) => r.children[1] && r.children[1].className === "seg"); click(rows.slice(-2)[row].children[1].children[k]); };
/* your vote: the row of numbered keys at the foot and, under it, the line to type and the key that casts it (the newest children) */
const voteKeys = (app) => app.els.act.children[app.els.act.children.length - 2].children;
const voteRow = (app) => app.els.act.children[app.els.act.children.length - 1].children;
const seatsOf = (app) => app.els.seats.children.slice(-6);
/* over: won, and the AI have had their word after the game (none in the recording) */
const over = (p) => p.saves.game && p.saves.game.phase === "over" && !!p.saves.game.posted;

test("the recorded game plays to the end with no AI line, and the table wins", async () => {
  const p = pad();
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  assert.match(app.els.state.textContent, /看录像/);
  assert.deepEqual(acts(app).slice(0, 3), ["demo", "play", "watch"], "no AI line: the recording first, play and watch there but locked");
  pick(app, "play"); await run(app, () => false, 3);
  assert.equal(app.els.setup.hidden, true, "a locked game does not open");
  pick(app, "demo");
  await run(app, () => /平民赢了/.test(app.els.result.textContent));
  assert.match(app.els.result.textContent, /平民赢了/);
  const seats = app.els.seats.children.slice(-6), out = seats.map((d) => /\bout\b/.test(d.className));
  assert.deepEqual(out, [false, true, false, true, false, false]);
  assert.deepEqual(seats.map((d) => d.children.find((c) => /^word/.test(c.className)).textContent), ["火锅", "火锅", "火锅", "麻辣烫", "火锅", "火锅"]);
  const rows = app.els.log.children.filter((r) => /^msg/.test(r.className));
  const find = (el, cls) => (el.children || []).some((c) => c.className === cls || find(c, cls));
  assert.ok(rows.length > 20 && rows.every((r) => !find(r, "bot")), "every recorded answer passed the checks");
});

test("the recording leaves your own half game alone", async () => {
  const saved = { v: 1, lang: "zh", game: "wx", mode: "watch", pair: ["猫", "狗"], spy: 0, round: 1, phase: "desc", start: 0, turn: 2,
    log: [], votes: {}, winner: null, seats: Array.from({ length: 6 }, (_, i) => ({ name: "A" + i, card: i, av: i, alive: true })) };
  const p = pad({ ai: smartAi, saved });
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  pick(app, "demo");
  await run(app, () => /平民赢了/.test(app.els.result.textContent));
  assert.equal(p.saves.game, undefined, "nothing written over the game you were in");
  const end = app.els.act.children[app.els.act.children.length - 1];
  click(end.children[2]); await run(app, () => false, 3);
  assert.equal(acts(app)[0], "resume");
  assert.equal(p.saves.game, undefined);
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
  assert.match(p.calls[0].messages[0].content, /undercover side wins as soon as the undercover is as many as the others \(one against one\)/);
  assert.ok(p.calls.length >= 12 && p.calls.length <= 80, "calls: " + p.calls.length);
  for (const req of p.calls.filter((r) => !/\.end$/.test(r.who))) {
    const seat = +/^s(\d)\./.exec(req.who)[1] - 1;
    const odd = g.odd.includes(seat), mine = odd ? g.pair[1] : g.pair[0], theirs = odd ? g.pair[0] : g.pair[1];
    const all = req.messages.map((m) => m.content).join("\n");
    assert.equal(wordIn(req), mine, req.who);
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
  assert.ok(ends.every((r) => r.max === 400 && r.quick === true), "a quick call on the middle level");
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
  for (let i = 0; i < 14000 && !over(p); i++) {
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
    } else if (/把谁投出去/.test(app.els.hint.textContent) && act.length) {
      /* a vote: a key with a number and a name for each seat you may vote for, never your own; nothing is cast before one is
         picked; then a jab (too long first, refused) and the key that casts it, which says whom */
      const g = p.saves.game, keys = voteKeys(app), [input, cast] = voteRow(app), me = g.seats.findIndex((s) => s.human);
      const may = g.seats.map((s, i) => i).filter((i) => i !== me && g.seats[i].alive && (!g.pk || g.pk.includes(i)));
      assert.deepEqual(keys.map((k) => k.children.map((c) => String(c.textContent)).join(" ")), may.map((i) => i + 1 + " " + g.seats[i].name));
      assert.equal(cast.disabled, true); (input.listeners.keydown || []).forEach((f) => f({ key: "Enter", preventDefault() {} }));
      assert.match(app.els.hint.textContent, /先选一个人/); assert.equal(p.saves.game.votes[me], undefined);
      click(keys[0]); click(keys[keys.length - 1]);
      assert.deepEqual(keys.map((k) => k.classList.contains("primary")), may.map((x, k) => k === may.length - 1), "one at a time, the last one pressed");
      assert.equal(cast.textContent, "投给 " + g.seats[may[may.length - 1]].name); assert.equal(cast.disabled, false);
      input.value = "这句嘴炮写得实在是太长太长太长了根本放不下啊".repeat(2); click(cast);
      assert.match(app.els.hint.textContent, /32 字以内/);
      input.value = "就是你"; click(cast); voted++;
    } else if (/说说你的看法|你平票了/.test(app.els.hint.textContent) && act.length) {
      /* the discussion: say a view the first time, skip after; a tie: a line for yourself */
      const row = act[act.length - 1];
      if (!talked || /你平票了/.test(app.els.hint.textContent)) { /* pressed three times: said once (a played game had it twice, and the table voted twice over) */
        row.children[0].value = "我觉得有人说得太含糊了"; click(row.children[1]);
        for (let n = 0; n < 12; n++) { await flush(); click(row.children[1]); } talked++; }
      else click(row.children[2]);
    } else if (/你出局了/.test(app.els.hint.textContent) && act.length) {
      const row = act[act.length - 1], input = row.children[0];
      input.value = "冤枉啊"; click(row.children[1]); lastWords++;
    }
  }
  const g = p.saves.game;
  assert.equal(g.phase, "over");
  assert.ok(refused);
  assert.ok(voted > 0, "voted by the keys at the foot");
  assert.ok(talked > 0 && g.log.some((e) => e.k === "talk" && g.seats[e.s].human), "your view is in the discussion");
  assert.ok(g.log.some((e) => e.k === "talk" && !g.seats[e.s].human), "the AI talk too");
  assert.ok(g.log.some((e) => e.k === "vote" && e.s === g.seats.findIndex((s) => s.human) && e.t === "就是你"), "your jab is in the log");
  if (lastWords) assert.ok(g.log.some((e) => e.k === "last" && e.t === "冤枉啊"));
  const me = g.seats.findIndex((s) => s.human);
  assert.ok(g.log.some((e) => e.k === "desc" && e.s === me && e.t === "我每天都会碰到。"));
  const mine = g.log.filter((e) => e.s === me && (e.k === "talk" || e.k === "def")).map((e) => e.k + e.r);
  assert.equal(new Set(mine).size, mine.length, "said once a turn, however often the button is pressed: " + mine);
});

test("a clue with the word is sent back with the reason; said again, the rule bot speaks and is marked", async () => {
  const ai = (req) => {
    if (/You may vote/.test(lastMsg(req)) && !isRetry(req)) return smartAi(req);
    const word = wordIn(req), retry = isRetry(req), seat = +req.who[1];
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
  const A = b.models["Line A / model-a / 1"], B = b.models["Line B / model-b / 1"];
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
  seg(app, 1, 1);
  click(app.els.go);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.equal(g.seats.length, 6);
  assert.equal(g.odd.length, 2);
  const first = p.calls[0].messages[0].content;
  assert.match(first, /6 players, seats 1 to 6/);
  assert.match(first, /two, the undercovers, both hold/);
  assert.match(first, /undercovers still in are as many as the others \(two against two\)/);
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
  /* every question is built afresh (0.16.0): the rules are the same bytes for all six seats, then the public record, only
     ever added to and the same for all, then what this seat alone knows, its own thoughts among them */
  assert.equal(new Set(p.calls.map((r) => r.messages[0].content)).size, 1, "one system message for every seat and turn");
  const rec = (r) => { const t = r.messages[1].content, i = t.indexOf("ONLY YOU KNOW:"); return i < 0 ? "" : t.slice(0, i).trimEnd(); };
  const first = p.calls.filter((r) => !isRetry(r));
  for (let i = 1; i < first.length; i++) assert.ok(rec(first[i]).startsWith(rec(first[i - 1])), first[i].who + " goes on from the record " + first[i - 1].who + " read");
  const seat = +p.calls[0].who[1], d2 = first.find((r) => +r.who[1] === seat && r.who.endsWith(".d2"));
  assert.ok(d2);
  const own = d2.messages[1].content;
  assert.match(own, /YOUR OWN NOTES:[\s\S]*Round 1, your read: 「先说得稳一点」/, "its thoughts of round 1 come back");
  assert.ok(!rec(d2).includes("先说得稳一点") && !rec(d2).includes("他的描述最含糊"), "a thought is never in the record");
  /* the table's state is spelled out each turn */
  assert.match(own, /Round 2\. Still in: seats [\d, ]+\. 1 of these 5 holds the undercover word, 4 the common word\./);
  assert.match(own, /was voted out with the (COMMON|UNDERCOVER) word, so these clues are true of that word:/);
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
  assert.match(sys, /call people by name/);
});

test("the discussion and the suspicion scores: one view each before the vote, scores kept per seat and shown when watching", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q), seat = +req.who[1];
    if (may) return JSON.stringify({ think: "看三号", vote: +may[1].split(",")[0], jab: "" });
    /* seat 3 finds hardly a clue true of its word; the others find only seat 3's wanting */
    if (isRead(req)) return JSON.stringify({ marks: { ...marks(req, (k) => (seat === 3 ? 1 : k === 3 ? 2 : 9)), 9: ["别处", 0] }, near: "隔壁的词", think: "逐个看过" });
    if (/The discussion:/.test(q)) return JSON.stringify({ think: "说说", say: "三号那句有点怪" + req.who });
    return JSON.stringify({ think: "稳", near: "隔壁的词", try: [["常见的东西呀" + req.who, 9, 3, 9], ["大家都见过的" + req.who, 9, 8, 3], ["嗯", 9, 9, 3]] });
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
  /* the read asks for marks, one for each clue of another player; the side and the suspicions are worked out from them */
  const notes = r1.filter((e) => e.k === "note"), d = notes.find((e) => e.s !== 2), odd = notes.find((e) => e.s === 2);
  assert.equal(d.side, "civ"); assert.ok(d.sus[2] > 60, JSON.stringify(d.sus));
  assert.equal(odd.side, "odd", "more clues false of its word than there are undercovers: the other word is its own");
  assert.ok(!(d.s in d.sus) && !(8 in d.sus) && !(8 in d.marks) && Object.keys(d.marks).length === 5);
  assert.ok(p.calls.every((r) => /"marks": \{"\d": \["<word>"/.test(asked(r)) === isRead(r)), "asked for in the read only");
  /* each seat is told what follows from its own marks, in its own notes */
  const talk = (k) => p.calls.find((r) => r.who === "s" + k + ".t1").messages[1].content;
  assert.match(talk(3), /that YOU hold the undercover word: 9\d\. So you are the UNDERCOVER and the others' word is another one \(most likely 「隔壁的词」\)/);
  assert.match(talk(d.s + 1), /Most likely an undercover among the others: seat 3 /);
  assert.ok(p.calls.filter((r) => /\.v1$/.test(r.who)).every((r) => /Go by what follows from your marks/.test(asked(r))));
  /* while watching, the review line lists the scores, the most suspected first */
  const text = (c) => JSON.stringify(c, (k, v) => (k === "parentNode" ? undefined : v));
  const line = app.els.log.children.map(text).find((t) => /怀疑度：/.test(t));
  assert.ok(line && /觉得自己是平民/.test(line), "the suspicions and the side it takes itself for are shown");
  assert.ok(!odd.sus && app.els.log.children.map(text).some((t) => /觉得自己是卧底/.test(t)), "a seat sure of its own side has nobody to suspect");
  /* the clue turn asks for the neighbouring word first; it is kept for the review */
  assert.equal(d.near, "隔壁的词");
  assert.ok(p.calls.filter((r) => /Your clue/.test(lastMsg(r))).every((r) => /"near": "\.\.\."/.test(lastMsg(r)) && /true of both/.test(lastMsg(r))));
  /* of the three clues it thought of, the one true of both words that does not name its own; a rule breaker falls out, with no second call */
  assert.ok(r1.filter((e) => e.k === "desc").every((e) => /^大家都见过的/.test(e.t)));
  assert.ok(!p.calls.some((r) => /\.d1$/.test(r.who) && isRetry(r)));
  assert.ok(app.els.log.children.some((c) => JSON.stringify(c, (k, v) => (k === "parentNode" ? undefined : v)).includes("猜旁边的词：隔壁的词")));
});

test("round 1: three clues from three sides, other ones for the next seat, and not what the table has heard already", async () => {
  const ai = (req) => /"try"/.test(asked(req)) && +req.who[4] === 1
    ? JSON.stringify({ think: "稳", near: "旁边", try: [["守着这里，不能走开", 9, 9, 3], [["手机一直开着", "家里总会问几点回", "第二天有点困", "偶尔会多发点钱", "同事轮流来做", "晚上灯还亮着"][+req.who[1] - 1], 8, 8, 3]] })
    : smartAi(req);
  const p = pad({ ai }), app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  const said = p.saves.game.log.filter((e) => e.k === "desc" && e.r === 1).map((e) => e.t);
  assert.equal(said.filter((t) => /守着/.test(t)).length, 1, said.join(" / "));
  assert.equal(new Set(said).size, 6);
  const sides = p.calls.filter((r) => /\.d1$/.test(r.who)).map((r) => /one from each of these sides \(([^)]+)\)/.exec(lastMsg(r))[1]);
  assert.equal(new Set(sides).size, 6, "every seat is given its own three sides");
  /* the word goes unsaid in the discussion: nearly half of them used to be sent back, most likely for naming it */
  assert.ok(p.calls.filter((r) => /\.t1$/.test(r.who)).every((r) => /For your word say "咱们的词"/.test(lastMsg(r))));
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
  for (let i = 0; i < 14000 && !over(p); i++) {
    app.advance(100); await flush();
    const act = app.els.act.children, h = app.els.hint.textContent;
    if (/轮到你了/.test(h) && act.length) { const r = act[act.length - 1]; r.children[0].value = "好"; click(r.children[1]); assert.match(app.els.hint.textContent, /太短了/); r.children[0].value = "我每天都会碰到。"; click(r.children[1]); }
    else if (/说说你的看法/.test(h) && act.length) click(act[act.length - 1].children[2]);
    else if (/你平票了/.test(h) && act.length) { const r = act[act.length - 1]; r.children[0].value = "我是好人"; click(r.children[1]); }
    else if (/把谁投出去/.test(h) && act.length) { click(voteKeys(app)[0]); click(voteRow(app)[1]); }
    else if (/你出局了，说句遗言/.test(h) && act.length) {
      /* nothing is open yet while you say them: only your own word, no marks, no thoughts, no "you are out" line */
      const r = act[act.length - 1], g = p.saves.game, me = g.seats.findIndex((s) => s.human);
      const other = g.odd.includes(me) ? g.pair[0] : g.pair[1];
      assert.match(app.els.tag.textContent, /你的词：/, "your own word only");
      assert.ok(!app.els.tag.textContent.includes(other));
      assert.ok(!app.els.seats.children.slice(-6).some((d) => d.children.some((c) => c.className === "mark" || c.classList.contains("word"))), "no odd mark, no word");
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
  assert.match(app.els.tag.textContent, /打完了/);
  app.els.seats.children.slice(-6).forEach((d, i) => {
    const w = d.children.find((c) => c.classList.contains("word"));
    assert.equal(w.textContent, g.odd.includes(i) ? g.pair[1] : g.pair[0], "now every seat shows its own word");
    assert.equal(w.classList.contains("odd"), g.odd.includes(i));
  });
  assert.match(app.els.result.textContent, /你在第 1 轮出局/);
});

test("part of your own word is sent back too: two of its characters in a row, in a clue or in the discussion", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "" });
    const word = wordIn(req);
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

test("the AI's level: a private read a round, quick in the middle, with the model's deep thinking on the high one, none on the low one", async () => {
  const ai = (req) => {
    const q = lastMsg(req), may = /You may vote for seats ([\d, ]+)\./.exec(q);
    if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "" });
    if (isRead(req)) return JSON.stringify({ think: "秘密笔记" + req.who, near: "邻词", marks: marks(req) });
    return JSON.stringify({ say: "日常会用到的东西" + req.who });
  };
  for (const level of [null, 2, 0]) {
    const p = pad({ ai });
    const app = bootDom(FILE, { pad: p, seed: 7 });
    await run(app, () => false, 5);
    pick(app, "watch"); await run(app, () => false, 3);
    if (level !== null) seg(app, 0, level);
    assert.match(textOf(app.els.go), level === null ? /中级 · 打四轮约 \d+ 万 token/ : level ? /高级/ : /初级/, "the start key says the level and what it costs");
    click(app.els.go);
    await run(app, () => over(p));
    const g = p.saves.game, m1 = p.calls.filter((r) => /^s\d\.m1$/.test(r.who)), ends = p.calls.filter((r) => /\.end$/.test(r.who));
    assert.equal(g.level, level === null ? 1 : level);
    assert.equal(m1.length, level === 0 ? 0 : 6, "every AI seat thinks once in round 1");
    assert.ok(m1.concat(ends).every((r) => level === 2 ? r.quick === undefined && r.max >= 1500 : r.quick === true && r.max <= 600));
    assert.ok(p.calls.filter((r) => /\.[dtv]\d$/.test(r.who)).every((r) => r.quick === true), "what is said at the table is always quick");
    if (level === 0) { assert.ok(/"sus"/.test(asked(p.calls.find((r) => /\.v1$/.test(r.who)))), "with no read the vote carries the scores"); continue; }
    const r1 = g.log.filter((e) => e.r === 1), talks = r1.filter((e) => e.k === "talk");
    for (const t of talks) { const n = r1[r1.indexOf(t) - 1]; assert.ok(n.k === "note" && n.s === t.s, "a read stands just before its seat's own line"); }
    /* a note is private: no other seat's prompt ever holds it, its own does */
    for (const r of p.calls) {
      const notes = r.messages.map((x) => x.content).join("\n").match(/秘密笔记s(\d)/g) || [];
      assert.ok(notes.every((n) => n === "秘密笔记s" + r.who[1]), r.who + " saw another seat's note");
      if (/\.t1$/.test(r.who)) assert.equal(notes.length, 1, "it speaks with its own read in hand");
    }
    const note = r1.find((e) => e.k === "note");
    assert.match(note.w, /^秘密笔记s\d\.m1$/); assert.equal(note.near, "邻词");
  }
  /* the switch 0.15 kept: deep thinking off is the low level, on is the middle one */
  for (const [deep, level] of [[false, 0], [true, 1]]) {
    const p = pad({ ai, setup: { v: 1, ai: [], deep } });
    const app = bootDom(FILE, { pad: p, seed: 7 });
    await run(app, () => false, 5);
    pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
    await run(app, () => p.saves.game, 50);
    assert.equal(p.saves.game.level, level);
  }
});

/* a chat whose answers come when the test says so: held[k] = {req, answer(), fail(code)} */
function slowPad(hold, opts = {}) {
  const p = pad({ ai: smartAi, ...opts }), chat = p.ai.chat, held = [];
  p.ai.chat = (req) => {
    if (!hold(req)) return chat(req);
    const h = { req }, pr = new Promise((ok, no) => {
      h.answer = () => { const text = smartAi(req); ok({ text, json: JSON.parse(text), usage: { in: 1, out: 1, cached: 0, est: false } }); };
      h.fail = (code) => { const e = new Error(code); e.code = code; no(e); };
    });
    pr.stop = () => h.fail("stopped");
    p.calls.push(req); held.push(h); return pr;
  };
  p.held = held;
  return p;
}

test("the reads run in the background: a seat speaks as soon as its own is there, the table never waits for the slowest", async () => {
  const p = slowPad((req) => /\.m1$/.test(req.who));
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => p.held.length >= 3);
  await run(app, () => false, 100);
  assert.equal(p.held.length, 3, "three at once, as many as the runtime runs for an app");
  const order = p.saves.game.log.filter((e) => e.k === "desc").map((e) => e.s + 1);
  assert.deepEqual(p.held.map((h) => +h.req.who[1]), order.slice(0, 3), "in speaking order");
  /* the table shows one seat at a time: the reads of the others are not on the screen (the owner, 2026-12-25) */
  const blinking = () => [1, 2, 3, 4, 5, 6].filter((k) => app.els["seat" + (k - 1)] && app.els["seat" + (k - 1)].classList.contains("think"));
  assert.deepEqual(blinking(), [order[0]], "dots on the seat whose turn it is, on no other");
  p.held[0].answer();
  await run(app, () => p.saves.game.log.some((e) => e.k === "talk"), 400);
  assert.equal(p.saves.game.log.find((e) => e.k === "talk").s + 1, order[0], "the first seat has spoken while the others still think");
  await run(app, () => blinking().length > 0, 400);
  assert.deepEqual(blinking(), [order[1]], "then on the next one");
  /* a read whose line fails is left out: its seat speaks all the same */
  const at = p.held.length; p.held[1].fail("timeout");
  await run(app, () => p.saves.game.log.filter((e) => e.k === "talk").length > 1, 400);
  const g = p.saves.game;
  assert.equal(g.log.filter((e) => e.k === "talk")[1].s + 1, order[1]);
  assert.ok(!g.log.some((e) => e.k === "note" && e.s + 1 === order[1]));
  for (let i = 0; i < 40 && !over(p); i++) { p.held.slice(1).forEach((h) => h.answer()); await run(app, () => false, 300); }
  assert.ok(at >= 3 && over(p));
});

test("a line that drops stops the game and says so: reconnect asks again, sitting out is told to the table; no rule bot plays", async () => {
  const p = slowPad((req) => /\.d1$/.test(req.who) && p.held.length < 2);
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => p.held.length === 1, 50);
  p.held[0].fail("timeout");
  await run(app, () => /线路断了/.test(app.els.hint.textContent), 20);
  const name = p.saves.game.seats[+p.held[0].req.who[1] - 1].name;
  assert.match(app.els.hint.textContent, new RegExp(name + " 的 AI 线路断了（超时）"));
  const row = () => app.els.act.children[app.els.act.children.length - 1];
  assert.deepEqual(row().children.map((b) => b.textContent), ["重连", "这一轮跳过"]);
  click(row().children[0]);
  await run(app, () => p.held.length === 2, 50);
  assert.equal(p.held[1].req.who, p.held[0].req.who, "the same turn is asked again");
  p.held[1].fail("offline");
  await run(app, () => /连不上/.test(app.els.hint.textContent), 20);
  click(row().children[1]);
  await run(app, () => over(p));
  const g = p.saves.game, s = +p.held[0].req.who[1] - 1, d = g.log.find((e) => e.k === "drop");
  assert.ok(d && d.s === s && d.of === "desc" && d.r === 1);
  assert.ok(!g.log.some((e) => e.bot), "nobody played for it");
  assert.ok(g.log.some((e) => e.k === "talk" && e.s === s && e.r === 1), "only that turn is left out");
  const next = p.calls.find((r) => /\.t1$/.test(r.who));
  assert.ok(next.messages[1].content.includes(name + ": (lost the connection, said nothing)"), "the others are told");
});

test("a vote that drops: the votes that came are kept, only the missing one is asked again, and it can sit out", async () => {
  const p = slowPad((req) => /^s2\.v1$/.test(req.who));
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => p.held.length === 1);
  await run(app, () => false, 20);
  p.held[0].fail("rate");
  await run(app, () => /线路断了/.test(app.els.hint.textContent), 20);
  assert.equal(Object.keys(p.saves.game.votes).length, 5, "five votes are in");
  const votes = () => p.calls.filter((r) => /\.v1$/.test(r.who)).length, n = votes();
  const row = () => app.els.act.children[app.els.act.children.length - 1];
  click(row().children[0]); await run(app, () => p.held.length === 2, 50);
  assert.equal(votes(), n + 1, "one call, not six");
  p.held[1].fail("rate"); await run(app, () => /线路断了/.test(app.els.hint.textContent), 20);
  click(row().children[1]);
  await run(app, () => p.saves.game.round > 1 || over(p) || p.saves.game.phase !== "vote");
  const g = p.saves.game;
  assert.ok(g.log.some((e) => e.k === "drop" && e.of === "vote" && e.s === 1));
  assert.equal(g.log.filter((e) => e.k === "vote" && e.r === 1 && !e.pk).length, 5);
});

test("time to read: nothing new is put on the talk while the reader is further up, an arrow shows, and a tap goes on", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  const clues = () => p.saves.game.log.filter((e) => e.k === "desc").length;
  await run(app, () => clues() === 1, 50);
  /* the next answer is there at once, but the first clue has its time to be read */
  assert.equal(p.calls.filter((r) => /\.d1$/.test(r.who)).length, 1);
  app.advance(400); await flush(); await flush();
  assert.equal(p.calls.filter((r) => /\.d1$/.test(r.who)).length, 2, "the next seat is asked while you read");
  assert.equal(clues(), 1);
  assert.match(app.els.hint.textContent, /点一下对话/);
  click(app.els.log); await flush(); await flush();
  assert.equal(clues(), 2, "a tap goes on");
  /* scrolled up: it waits as long as it takes */
  Object.assign(app.els.log, { scrollHeight: 900, clientHeight: 200, scrollTop: 100 });
  app.els.log.listeners.scroll.forEach((f) => f());
  assert.equal(app.els.more.hidden, false, "the arrow shows");
  await run(app, () => false, 600);
  assert.equal(clues(), 2, "a minute later nothing has moved");
  assert.match(app.els.hint.textContent, /往下刷到底/);
  app.els.log.scrollTop = 700; app.els.log.listeners.scroll.forEach((f) => f());
  await run(app, () => clues() > 2, 30);
  assert.equal(clues(), 3, "back at the end it goes on");
});

test("what you were typing is kept with the game and comes back with it", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  const row = (a) => a.els.act.children[a.els.act.children.length - 1];
  await run(app, () => /轮到你了/.test(app.els.hint.textContent));
  const input = row(app).children[0];
  input.value = "写了一半的描"; (input.listeners.input || []).forEach((f) => f({}));
  app.advance(500);
  assert.equal(p.saves.game.draft.text, "写了一半的描");
  const p2 = pad({ ai: smartAi, saved: JSON.parse(JSON.stringify(p.saves.game)) });
  const app2 = bootDom(FILE, { pad: p2, seed: 3 });
  await run(app2, () => false, 5);
  pick(app2, "resume");
  await run(app2, () => /轮到你了/.test(app2.els.hint.textContent));
  assert.equal(row(app2).children[0].value, "写了一半的描");
});

test("the words streamed while a seat types stop short of any part of its word", async () => {
  const p = pad({ ai: smartAi });
  const chat = p.ai.chat, held = [];
  p.ai.chat = (req) => {
    if (held.length || !/\.t1$/.test(req.who)) return chat(req);
    let answer; const pr = new Promise((ok) => { answer = ok; }); pr.stop = () => {};
    held.push({ req, answer });
    return pr;
  };
  const app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => held.length > 0 && app.els.typingText);
  const req = held[0].req, word = wordIn(req);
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

test("HOME is held in the recording too, and let go on the menu", async () => {
  const p = pad({ ai: smartAi }), app = bootDom(FILE, { pad: p, seed: 4 }), last = () => p.guards[p.guards.length - 1];
  await run(app, () => false, 5);
  assert.ok(!last(), "the menu leaves at a tap");
  pick(app, "demo"); await run(app, () => false, 3);
  assert.match(last(), /回放还开着/);
  click(app.els.stop); click(app.els.sheetBtns.children[app.els.sheetBtns.children.length - 1]);
  assert.equal(last(), null, "back on the menu it is a tap again");
});

test("the export says which version it was played on", () => {
  const v = JSON.parse(fs.readFileSync("registry/apps/odd-word/manifest.json", "utf8")).version;
  assert.ok(fs.readFileSync("registry/apps/odd-word/src/game.js", "utf8").includes('var VERSION = "' + v + '"'));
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
  assert.match(p.guards[p.guards.length - 1], /走了就没了/, "over: held still, there is the review to read");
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
      assert.match(sys, /There is exactly ONE undercover and nobody has a partner/);
      assert.ok(!/partner: cover for/.test(sys));
    } else assert.match(sys, /There are exactly TWO undercovers with the same word/);
    assert.match(now, new RegExp(k + " of these 6 holds? the undercover word, " + (6 - k) + " the common word\\."));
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

test("with the runtime's ⋯ menu the table has no 菜单 key: 说明 shows the rules over the game, 导出 comes when the cards are open", async () => {
  const p = pad({ ai: smartAi }); let rows = null, files = 0; p.menu = (l) => { rows = l.map((x) => x.id + ":" + x.text); };
  p.exportFile = () => { files++; return Promise.resolve("saved"); };
  const app = bootDom(FILE, { pad: p, seed: 3 }), chose = (id) => p.handlers.menu.forEach((f) => f({ id })), help = () => p.handlers.help.forEach((f) => f());
  await run(app, () => false, 5);
  assert.equal(rows, null, "nothing to offer on the cover");
  help(); assert.equal(app.els.rulesPage.hidden, false, "from the cover, the rules page");
  p.handlers.back.forEach((f) => f()); await run(app, () => false, 2);
  pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => /轮到你了/.test(app.els.hint.textContent));
  assert.equal(app.els.stop.hidden, true);
  assert.deepEqual(rows, ["home:回主菜单"], "no export while you still play");
  help();
  assert.equal(app.els.sheet.hidden, false); assert.equal(app.els.sheetRules.hidden, false);
  assert.equal(app.els.sheetTitle.textContent, "规则");
  p.handlers.back.forEach((f) => f()); assert.equal(app.els.sheet.hidden, true);
  chose("home"); await run(app, () => false, 3);
  assert.equal(app.els.menu.hidden, false); assert.deepEqual(rows, []);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go); await run(app, () => false, 3);
  assert.deepEqual(rows, ["export:导出这局", "home:回主菜单"]);
  chose("export"); await flush(); assert.equal(files, 1);
});

/* ---------- one player's page and your own marks (the owner, 2026-12-26: "票人用下方选择按钮，而不是点头像。点头像显示说的话和标记") ---------- */
const textIn = (el) => [String(el.textContent || ""), ...(el.children || []).map(textIn)].join(" ");
/* the fake DOM keeps old children: a page's own rows are those added by the last drawing */
const openPage = (app, i) => { const n = app.els.whoLog ? app.els.whoLog.children.length : 0; click(seatsOf(app)[i]); return app.els.whoLog.children.slice(n).map(textIn).join("\n"); };
const markKey = (app, m) => app.els.whoMarks.children[app.els.whoMarks.children.length - 1].children.find((b) => b.getAttribute("data-v") === "mark-" + m);
const guessOn = (app, i) => { const c = seatsOf(app)[i].children.find((x) => x.classList.contains("guess")); return c ? c.textContent : ""; };
const atVote = (app) => /把谁投出去/.test(app.els.hint.textContent) && app.els.act.children.length > 1;
/* play your own seat plainly up to stop() */
async function playTo(app, p, stop, before = () => {}) {
  for (let i = 0; i < 14000 && !stop(); i++) {
    app.advance(100); await flush();
    const h = app.els.hint.textContent, act = app.els.act.children; if (!act.length || stop()) continue;
    before(); const r = act[act.length - 1];
    if (/轮到你了/.test(h)) { r.children[0].value = "我每天都会碰到" + p.saves.game.round; click(r.children[1]); }
    else if (/说说你的看法/.test(h)) { r.children[0].value = "我再想想看" + p.saves.game.round; click(r.children[1]); }
    else if (/你平票了/.test(h)) { r.children[0].value = "真的不是我"; click(r.children[1]); }
    else if (/把谁投出去/.test(h)) { click(voteKeys(app)[0]); click(voteRow(app)[1]); }
    else if (/说句遗言/.test(h)) { r.children[0].value = "冤枉啊"; click(r.children[1]); }
  }
}

test("a tap on a face opens that player's page: what they said and the votes, no word, no side, no thought, no vote still open; the vote waits under it", async () => {
  const p = pad({ ai: smartAi }), app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5); pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  await playTo(app, p, () => atVote(app) && p.saves.game.round === 1);
  await run(app, () => Object.keys(p.saves.game.votes).length === 5, 100);
  const g = p.saves.game, me = g.seats.findIndex((s) => s.human), other = g.seats.findIndex((s) => !s.human);
  assert.equal(Object.keys(g.votes).length, 5, "the AI's votes are in, and nobody has been told");
  const [input] = voteRow(app); input.value = "先打一半"; click(voteKeys(app)[1]);
  const calls = p.calls.length, lines = g.log.length, cast = voteRow(app)[1].textContent;
  let page = openPage(app, other);
  assert.equal(app.els.whoPage.hidden, false); assert.equal(app.els.foot.inert, true, "nothing under it can be pressed");
  assert.equal(p.saves.game.votes[me], undefined, "a tap on a face is no vote any more");
  assert.equal(app.els.whoH.textContent, other + 1 + " " + g.seats[other].name); assert.match(app.els.whoSt.textContent, /在场$/);
  assert.ok(seatsOf(app)[other].classList.contains("look") && !seatsOf(app)[other].classList.contains("me"), "its name is turned over; the frame is yours alone");
  g.seats.forEach((s, i) => {
    if (i !== other) page = openPage(app, i);
    for (const e of g.log.filter((e) => e.s === i && ["desc", "talk"].includes(e.k))) assert.ok(page.includes(e.t), "what " + s.name + " said is there");
    for (const e of g.log.filter((e) => e.t && e.s >= 0 && e.s !== i)) assert.ok(!page.includes(e.t), "and nobody else's words");
    const all = page + app.els.whoSt.textContent + app.els.whoH.textContent;
    for (const w of [...g.pair, "投给", "被投", "就你了", "先说得稳一点", "最含糊", "旁边", "怀疑度", "Line A"]) assert.ok(!all.includes(w), s.name + ": " + w);
  });
  await run(app, () => false, 300);
  assert.equal(p.calls.length, calls); assert.equal(p.saves.game.log.length, lines, "the game waits");
  p.handlers.press.forEach((f) => f("b"));
  assert.equal(app.els.whoPage.hidden, true); assert.equal(app.els.foot.inert, false);
  assert.equal(voteRow(app)[0], input); assert.equal(input.value, "先打一半"); assert.equal(voteRow(app)[1].textContent, cast, "the vote picked is still picked");
  click(voteRow(app)[1]); await run(app, () => p.saves.game.log.some((e) => e.k === "vote"), 200);
  const v = p.saves.game.log.filter((e) => e.k === "vote" && e.r === 1);
  assert.ok(v.some((e) => e.s === me && e.t === "先打一半"));
  /* counted: the page has their vote and who voted for them */
  const to = v[0].v; page = openPage(app, to);
  const by = v.filter((e) => e.v === to).map((e) => e.s + 1 + " " + g.seats[e.s].name).join("、");
  assert.ok(page.includes("被投 " + v.filter((e) => e.v === to).length + " 票：" + by), page);
  assert.ok(page.includes("投给 " + g.seats[v.find((e) => e.s === to).v].name));
  p.handlers.back.forEach((f) => f());
  assert.equal(app.els.whoPage.hidden, true, "◂ closes the page"); assert.equal(app.els.sheet.hidden !== false, true, "and not the game");
});

test("an answer that was under way when the page opened is kept and said once it closes; nobody else is asked meanwhile", async () => {
  const p = slowPad((req) => /\.d1$/.test(req.who)), app = bootDom(FILE, { pad: p, seed: 5 });
  await run(app, () => false, 5); pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => p.held.length === 1, 50);
  click(seatsOf(app)[0]); assert.equal(app.els.whoPage.hidden, false);
  p.held[0].answer(); await run(app, () => false, 200);
  assert.ok(!p.saves.game.log.some((e) => e.k === "desc"), "held"); assert.equal(p.held.length, 1);
  click(seatsOf(app)[0]); assert.equal(app.els.whoPage.hidden, true, "the same face closes it");
  await run(app, () => p.held.length === 2, 200);
  assert.equal(p.saves.game.log.filter((e) => e.k === "desc").length, 1, "said once"); assert.equal(p.held.length, 2, "and the next is asked");
});

test("marks: one tap sets one, another takes its place, the same takes it off; kept with the game, in no prompt and in no export; a side that is told takes its place", async () => {
  const play = async (marking) => {
    const p = pad({ ai: smartAi }); let file = null; p.exportFile = (o) => { file = o.data; return Promise.resolve("saved"); };
    const app = bootDom(FILE, { pad: p, seed: 3 }); let done = 0;
    await run(app, () => false, 5); pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
    await playTo(app, p, () => over(p), () => {
      if (!marking || done++) return;
      const g = p.saves.game, me = g.seats.findIndex((s) => s.human), ai = g.seats.map((s, i) => i).filter((i) => i !== me);
      openPage(app, me); assert.equal(app.els.whoMarks.hidden, true, "none on yourself");
      openPage(app, ai[0]); assert.equal(app.els.whoMarks.hidden, false);
      click(markKey(app, "odd")); assert.equal(guessOn(app, ai[0]), "卧"); assert.equal(p.saves.game.marks[ai[0]], "odd");
      click(markKey(app, "same")); assert.equal(guessOn(app, ai[0]), "同");
      click(markKey(app, "same")); assert.equal(guessOn(app, ai[0]), ""); assert.deepEqual(p.saves.game.marks, {});
      for (const i of [...ai.slice(1), ai[0]]) { openPage(app, i); click(markKey(app, "unsure")); }
      click(app.els.whoBack); assert.equal(app.els.whoPage.hidden, true);
    });
    return { p, app, file: () => file };
  };
  const a = await play(true), b = await play(false), g = a.p.saves.game;
  assert.equal(g.phase, "over");
  assert.deepEqual(a.p.calls.map((r) => r.messages), b.p.calls.map((r) => r.messages), "every prompt is the same, marks or none");
  assert.ok(Object.values(g.marks).every((m) => m === "unsure") && Object.keys(g.marks).length === 5, "kept with the game");
  assert.ok(g.seats.every((s, i) => guessOn(a.app, i) === ""), "the cards are open: the game's own marks only");
  const out = g.log.find((e) => (e.k === "out" || e.k === "odd") && !g.seats[e.s].human);
  const page = openPage(a.app, out.s);
  assert.match(a.app.els.whoSt.textContent, new RegExp("第 " + out.r + " 轮出局，是" + (out.k === "odd" ? "卧底" : "平民") + " · 你标过：可疑"));
  assert.ok(page.includes(out.t));
  assert.equal(a.app.els.whoMarks.hidden, true); click(a.app.els.whoBack);
  click(a.app.els.stop); click(a.app.els.sheetBtns.children.slice(-4).find((x) => x.textContent.startsWith("导出这局"))); await flush();
  assert.ok(a.file()); assert.doesNotMatch(a.file(), /"marks": \{\s*"\d": "/);
  assert.equal(JSON.parse(a.file()).game.marks, undefined); assert.deepEqual(JSON.parse(a.file()).game.log, g.log);
});

test("a saved game comes back with its marks; the faces wait for a finger that is down", async () => {
  const p = pad({ ai: smartAi }), app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5); pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
  await playTo(app, p, () => /轮到你了/.test(app.els.hint.textContent));
  const i = p.saves.game.seats.findIndex((s) => !s.human);
  openPage(app, i); click(markKey(app, "civ")); click(app.els.whoBack);
  const p2 = pad({ ai: smartAi, saved: JSON.parse(JSON.stringify(p.saves.game)) }), app2 = bootDom(FILE, { pad: p2, seed: 3 });
  await run(app2, () => false, 5); pick(app2, "resume"); await run(app2, () => /轮到你了/.test(app2.els.hint.textContent), 200);
  assert.equal(guessOn(app2, i), "平");
  const n = app2.els.seats.children.length;
  app2.els.seats.listeners.pointerdown.forEach((f) => f({}));
  const r = app2.els.act.children[app2.els.act.children.length - 1]; r.children[0].value = "我每天都会碰到"; click(r.children[1]);
  await flush(); assert.equal(app2.els.seats.children.length, n, "not redrawn under the finger");
  click(seatsOf(app2)[i]); assert.equal(app2.els.whoPage.hidden, false); assert.equal(app2.els.whoH.textContent, i + 1 + " " + p2.saves.game.seats[i].name);
});

test("watching, and in the recording, a page has the thoughts and no marks", async () => {
  const p = pad({ ai: smartAi }), app = bootDom(FILE, { pad: p, seed: 4 });
  await run(app, () => false, 5); pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => p.saves.game && p.saves.game.log.some((e) => e.k === "vote"));
  const page = openPage(app, 0);
  assert.match(page, /先说得稳一点/); assert.match(page, /怀疑度/); assert.equal(app.els.whoMarks.hidden, true);
  p.handlers.press.forEach((f) => f("a")); assert.equal(p.saves.game.marks, undefined, "A marks nothing here");
  const h = app.els.whoH.textContent; p.handlers.press.forEach((f) => f("right")); assert.notEqual(app.els.whoH.textContent, h, "right goes on to the next player");
  const q = pad({}), rec = bootDom(FILE, { pad: q, seed: 2 });
  await run(rec, () => false, 5); pick(rec, "demo"); await run(rec, () => /老周 出局/.test(rec.els.log.children.map(textIn).join()));
  const lao = openPage(rec, 1); assert.match(lao, /一个人吃也行/); assert.match(lao, /被投 4 票/); assert.match(rec.els.whoSt.textContent, /第 1 轮出局，是平民/);
  await run(rec, () => false, 200); assert.ok(!/赢了/.test(rec.els.result.textContent));
  click(rec.els.whoBack); await run(rec, () => /平民赢了/.test(rec.els.result.textContent)); assert.match(rec.els.result.textContent, /平民赢了/);
});

test("voted out: the pages stay closed until your last words are said, then the words, the thoughts and the export open, and marks stop", async () => {
  let p = null;
  const ai = (req) => {
    const may = /You may vote for seats ([\d, ]+)\./.exec(lastMsg(req)), g = p.saves.game, me = g ? g.seats.findIndex((s) => s.human) + 1 : 0;
    if (may && may[1].split(",").map(Number).includes(me)) return JSON.stringify({ think: "他的描述最含糊", vote: me, jab: "就你了" });
    return smartAi(req);
  };
  for (const seed of [2, 3, 4]) { /* a seat with the common word leaves words behind; one with the odd word ends the game at once */
    p = pad({ ai }); const app = bootDom(FILE, { pad: p, seed });
    await run(app, () => false, 5); pick(app, "play"); await run(app, () => false, 3); click(app.els.go);
    await playTo(app, p, () => over(p) || /说句遗言/.test(app.els.hint.textContent));
    const g = p.saves.game, me = g.seats.findIndex((s) => s.human); if (g.phase === "over") continue;
    assert.equal(g.seats[me].alive, false);
    const input = voteRow(app)[0]; input.value = "我还没说完";
    for (let i = 0; i < 6; i++) {
      const all = openPage(app, i) + app.els.whoSt.textContent;
      for (const w of [...g.pair, "先说得稳一点", "最含糊", "怀疑度"]) assert.ok(!all.includes(w), w);
      if (i === me) assert.match(app.els.whoSt.textContent, /第 1 轮出局，是平民/);
    }
    click(app.els.whoBack); assert.equal(input.value, "我还没说完");
    click(voteRow(app)[1]); await run(app, () => p.saves.game.round === 2, 300);
    const i = g.seats.findIndex((s) => !s.human);
    assert.match(openPage(app, i), /先说得稳一点/); assert.equal(app.els.whoMarks.hidden, true);
    return;
  }
  assert.fail("no seed had you out with the common word");
});

/* ---------- what a game costs (decisions.md section 152) ---------- */
const FLASH = { of: "DeepSeek", at: "2026-12-25", peak: false, CNY: { cached: 0.02, in: 1, out: 4 }, USD: { cached: 0.003, in: 0.15, out: 0.6 } };
const HERE = { of: "", at: "", peak: false, CNY: { cached: 0, in: 0, out: 0 }, USD: { cached: 0, in: 0, out: 0 } };
test("the start key says about how much money, the undercover's own line counted in; the end what came from the cache", async () => {
  const L = (id, price) => ({ id, name: id, model: "m" + id, def: id === "l1", price });
  const say = async (lines, setup, lang) => {
    const p = pad({ ai: smartAi, lines, setup, lang }), app = bootDom(FILE, { pad: p, seed: 7 });
    await run(app, () => false, 5);
    pick(app, "watch"); await run(app, () => false, 3);
    seg(app, 0, 0);
    return textOf(app.els.go);
  };
  assert.match(await say([L("l1", FLASH)]), /初级 · 打四轮约 18 万 token\s*按 DeepSeek 官方价约 2 毛钱$/);
  assert.match(await say([L("l1", FLASH)], null, "en"), /about \$0\.02 at DeepSeek's prices$/);
  assert.match(await say([L("l1", HERE)]), /自己电脑上的模型，不花钱$/);
  assert.match(await say([L("l1", FLASH), L("l2", null)]), /官方价约 2 毛钱$/, "a line that does not play does not matter");
  assert.match(await say([L("l1", FLASH), L("l2", null)], { v: 1, ai: [], lv: { civ: "", odd: "l2" } }), /18 万 token$/, "the undercover's line has no known price");
  const used = { calls: 70, in: 220000, out: 7000, cached: 119000, est: 0, cost: { CNY: 0.131, USD: 0.02, of: "DeepSeek" } };
  const p = pad({ ai: smartAi, used }), app = bootDom(FILE, { pad: p, seed: 7 });
  await run(app, () => false, 5);
  pick(app, "watch"); await run(app, () => false, 3); click(app.els.go);
  await run(app, () => over(p));
  await run(app, () => /token/.test(app.els.cost.textContent), 200);
  assert.equal(app.els.cost.textContent, "这一局用了 70 次 AI，22.7 万 token，54% 命中缓存，按 DeepSeek 官方价约 1 毛钱。");
});
