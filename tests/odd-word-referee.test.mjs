// registry/apps/odd-word/src/referee.js: what a seat, and the screen, may know. The hidden cards dealt another way change
// not a letter of what a seat is told; the facts are right for the votes and sides that were public; the screen opens the
// cards when you watch, after your last words, or at the end, never before.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["sdk/lo-agents.js", "registry/apps/odd-word/src/referee.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx);
const R = vm.runInContext("OWRef", ctx);

/* six seats, round 2: seat 6 went out common in round 1; the discussion of round 2 is under way */
function game(over = {}) {
  const names = ["豆豆", "老周", "阿珂", "大壮", "小满", "糖糖"];
  return { v: 1, mode: "play", pair: ["马蜂", "蜜蜂"], odd: [0], round: 2, phase: "talk", start: 0, turn: 2, votes: {},
    seats: names.map((name, i) => ({ name, card: 0, human: i === 3, alive: i !== 5 })),
    log: [
      { r: 1, k: "sys", s: -1, t: "第 1 轮" },
      ...names.map((n, i) => ({ r: 1, k: "desc", s: i, t: "描述" + i, w: "心里话" + i, near: "邻词" + i, sus: { 1: 90 } })),
      { r: 1, k: "talk", s: 1, t: "糖糖有点怪" },
      ...[5, 5, 5, 0, 5, 0].map((v, s) => ({ r: 1, k: "vote", s, v, t: "嘴炮", w: "心里话票" + s })),
      { r: 1, k: "out", s: 5, t: "糖糖 出局，是平民。" }, { r: 1, k: "last", s: 5, t: "冤枉" },
      ...[1, 2, 3, 4, 0].map((i) => ({ r: 2, k: "desc", s: i, t: "再描述" + i })),
      { r: 2, k: "note", s: 1, t: "", w: "秘密" }, { r: 2, k: "talk", s: 1, t: "豆豆你说清楚" }, { r: 2, k: "drop", s: 2, t: "", of: "talk", why: "timeout" },
    ], ...over };
}
const order = [1, 2, 3, 4, 0];

test("no hidden card reaches the record or the facts: dealt another way, every letter is the same", () => {
  const a = game();
  for (const deal of [{ odd: [1] }, { odd: [4] }, { odd: [2], pair: ["咖啡", "奶茶"] }]) {
    const b = game(deal);
    assert.equal(R.record(b), R.record(a));
    for (let i = 0; i < 5; i++) for (const kind of ["clue", "read", "talk", "vote", "def"]) assert.deepEqual([...R.facts(b, i, kind, order)], [...R.facts(a, i, kind, order)]);
  }
  const all = R.record(a) + [0, 1, 2, 3, 4].map((i) => R.facts(a, i, "talk", order).join("\n")).join("\n");
  for (const w of ["马蜂", "蜜蜂", "心里话", "邻词", "秘密"]) assert.ok(!all.includes(w), w);
});

test("the facts: the count, whose side was told and their clues, votes against it, who could not speak yet, who named you, what a wrong vote costs", () => {
  const f = R.facts(game(), 0, "talk", order).join("\n");
  assert.match(f, /Still in: seats 1, 2, 3, 4, 5\. 1 of these 5 holds the undercover word, 4 the common word\./);
  assert.match(f, /seat 6 「糖糖」 was voted out with the COMMON word, so these clues are true of that word: 「描述5」\./);
  assert.match(f, /It does not say by itself which word is yours/);
  assert.match(f, /Voted for players who turned out common: seat 1, seat 2, seat 3, seat 5\./);
  assert.match(f, /Spoken in this part: seats 2, 3\. Still to speak, so their silence means nothing: seats 4, 5\./);
  assert.match(f, /Named you this round: seat 2\./);
  assert.match(f, /the game goes on with 3 common and 1 undercover\. If the undercover is voted out now, the others win at once\./);
  /* nobody has spoken; the last to speak */
  assert.match(R.facts(game({ round: 3 }), 1, "clue", order).join("\n"), /You speak first this round/);
});

test("what a wrong vote costs, by the game's own rule for the end", () => {
  const with_ = (alive, odd, k) => R.stakes(game({ odd, seats: game().seats.map((s, i) => ({ ...s, alive: alive.includes(i) })),
    log: k ? [{ r: 1, k: "odd", s: 5, t: "" }] : [] }));
  assert.match(with_([0, 1, 2], [0]), /WINS AT ONCE/, "three in, one undercover");
  assert.match(with_([0, 1, 2, 3], [0]), /goes on with 2 common and 1 undercover/);
  assert.match(with_([0, 1, 2, 3, 4], [0, 1]), /WINS AT ONCE.*one more is still in/, "five in, two undercovers");
  assert.match(with_([0, 1, 2, 3], [0, 5], 1), /goes on with 2 common and 1 undercover.*the last undercover/);
});

test("the screen: your own game opens the cards after your last words or at the end, a watched one from the start", () => {
  const open = (o) => R.open(game(o)), seats = (alive) => game().seats.map((s, i) => (i === 3 ? { ...s, alive } : s));
  assert.equal(open({}), false);
  assert.equal(R.card(game(), 0), null);
  assert.equal(R.card(game(), 3), null, "your own word is in the bar, not on the seats");
  assert.equal(open({ seats: seats(false), phase: "last", lastSeat: 3 }), false, "your last words come first");
  assert.equal(open({ seats: seats(false), phase: "desc" }), true);
  assert.equal(open({ phase: "over" }), true);
  assert.equal(open({ mode: "watch" }), true);
  const g = game({ mode: "watch" });
  assert.deepEqual({ ...R.card(g, 0) }, { word: "蜜蜂", odd: true });
  assert.deepEqual({ ...R.card(g, 1) }, { word: "马蜂", odd: false });
});

test("a player's page: what they said and the votes for them; the hidden cards, the thoughts and the votes still being cast change nothing", () => {
  const a = game(), cast = game({ phase: "vote", votes: { 0: { v: 1, t: "嘴炮", w: "心里话" }, 2: { v: 1, t: "" } }, marks: { 1: "odd" }, read: { 0: { r: 2, v: { w: "秘密" } } } });
  for (let i = 0; i < 6; i++) {
    const want = [...R.page(a, i)], es = want.map((k) => a.log[k]);
    assert.ok(es.length && es.every((e) => e.k !== "note" && e.k !== "pass" && (e.s === i || (e.k === "vote" && e.v === i))));
    assert.equal(es.filter((e) => e.k === "desc").length, i === 5 ? 1 : 2);
    for (const deal of [game({ odd: [1] }), game({ odd: [4], pair: ["咖啡", "奶茶"] }), cast]) assert.deepEqual([...R.page(deal, i)], want);
  }
  assert.equal(R.page(a, 5).filter((k) => a.log[k].k === "vote" && a.log[k].v === 5).length, 4);
  assert.ok([...R.page(game({ mode: "watch" }), 1)].some((k) => a.log[k].k === "note"), "with the cards open the private read is on it");
  assert.equal(R.told(a, 0), null); assert.deepEqual({ ...R.told(a, 5) }, { r: 1, odd: false });
});
