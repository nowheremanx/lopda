// registry/apps/odd-word (谁是卧底): the recorded game plays to the end for free; a watch game of six AI and a game
// with you in it run to a winner over a fake PAD.ai; a clue that says the word is refused; the AI never sees another
// seat's word; a game stopped half way is saved and offered again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bootDom } from "./dom-vm.mjs";

const FILE = "registry/apps/odd-word/index.html";
const flush = () => new Promise((r) => setImmediate(r));

function pad(opts = {}) {
  const saves = {}, calls = [], ended = [];
  const p = {
    lang: opts.lang || "zh", saves, calls, ended,
    save: (k, v) => { saves[k] = JSON.parse(JSON.stringify(v)); },
    remove: (k) => { delete saves[k]; },
    load: (k) => Promise.resolve(opts.saved && k === "game" ? opts.saved : null),
    sfx() {}, on() {}, off() {}, exit() {},
  };
  if (opts.ai) p.ai = {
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
/* a model that always answers legally: a clue, or a vote for the first seat it may vote for */
function smartAi(req) {
  const q = req.messages[1].content;
  const may = /You may vote for seats ([\d, ]+)\./.exec(q);
  if (may) return JSON.stringify({ vote: +may[1].split(",")[0], jab: "就你了" });
  return JSON.stringify({ say: "很常见的东西。" });
}
async function run(app, until, steps = 3000) {
  for (let i = 0; i < steps && !until(); i++) { app.advance(100); await flush(); }
}
const click = (el) => (el.listeners.click || []).forEach((f) => f({}));
const over = (p) => p.saves.game && p.saves.game.phase === "over";

test("the recorded game plays to the end with no AI line, and the table wins", async () => {
  const p = pad();
  const app = bootDom(FILE, { pad: p });
  await run(app, () => false, 5);
  assert.match(app.els.state.textContent, /看录像/);
  assert.equal(app.els.play.disabled, true);
  click(app.els.demo);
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
  click(app.els.watch);
  await run(app, () => over(p));
  const g = p.saves.game;
  assert.ok(g.winner === "civ" || g.winner === "spy");
  assert.ok(p.calls.length >= 12 && p.calls.length <= 80, "calls: " + p.calls.length);
  for (const req of p.calls) {
    const seat = +/^s(\d)\./.exec(req.who)[1] - 1;
    const mine = seat === g.spy ? g.pair[1] : g.pair[0], theirs = seat === g.spy ? g.pair[0] : g.pair[1];
    const all = req.messages.map((m) => m.content).join("\n");
    assert.ok(all.includes("Your word: " + mine + "."), req.who);
    assert.ok(!all.includes(theirs), req.who + " must not see the other word");
    assert.ok(!/You are the odd one\.|seat \d+ (holds|has) the odd/i.test(all), req.who);
    assert.equal(req.game, g.game);
  }
  assert.deepEqual(p.ended, [g.game]);
  await run(app, () => /token/.test(app.els.cost.textContent), 20);
  assert.match(app.els.cost.textContent, /token/);
});

test("with you at the table: a clue with your word is refused, your clue and vote go in, the game ends", async () => {
  const p = pad({ ai: smartAi });
  const app = bootDom(FILE, { pad: p, seed: 3 });
  await run(app, () => false, 5);
  click(app.els.play);
  let refused = false;
  for (let i = 0; i < 4000 && !over(p); i++) {
    app.advance(100); await flush();
    /* the fake DOM keeps old children when textContent is cleared: the newest controls are at the end */
    const act = app.els.act.children;
    if (/轮到你了/.test(app.els.hint.textContent) && act.length) {
      const g = p.saves.game, me = g.seats.findIndex((s) => s.human), word = me === g.spy ? g.pair[1] : g.pair[0];
      const input = act[act.length - 2].children[0], say = act[act.length - 1];
      if (!refused) {
        input.value = "就是" + word + "嘛";
        click(say);
        assert.match(app.els.hint.textContent, /不能说出你的词/);
        refused = true;
      }
      input.value = "我每天都会碰到。";
      click(say);
    } else if (/投票：/.test(app.els.hint.textContent) && act.length && act[act.length - 1].children.length) {
      click(act[act.length - 1].children[0]);
    }
  }
  const g = p.saves.game;
  assert.equal(g.phase, "over");
  assert.ok(refused);
  const me = g.seats.findIndex((s) => s.human);
  assert.ok(g.log.some((e) => e.k === "desc" && e.s === me && e.t === "我每天都会碰到。"));
});

test("a clue with the word is sent back with the reason; said again, the rule bot speaks and is marked", async () => {
  const ai = (req) => {
    const q = req.messages[1].content;
    if (/You may vote/.test(q)) return smartAi(req);
    const word = /Your word: (.+)\./.exec(q)[1], retry = req.messages.length > 2, seat = +req.who[1];
    return JSON.stringify({ say: !retry || seat % 2 ? "就是" + word : "很常见的东西。" });
  };
  const p = pad({ ai });
  const app = bootDom(FILE, { pad: p, seed: 5 });
  await run(app, () => false, 5);
  click(app.els.watch);
  await run(app, () => over(p));
  const retries = p.calls.filter((r) => r.messages.length > 2);
  assert.ok(retries.length > 0);
  assert.match(retries[0].messages[3].content, /must not contain/);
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
  assert.equal(app.els.resume.hidden, false);
  click(app.els.resume);
  await run(app, () => over(p));
  assert.equal(p.saves.game.game, "wx");
  /* the first two clues of round 1 were given before the save: it went on from seat 3 */
  assert.equal(p.calls[0].who, "s3.d1");
});
