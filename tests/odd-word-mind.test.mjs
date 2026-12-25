// Odd Word: what follows from an AI player's own marks (registry/apps/odd-word/src/mind.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const ctx = vm.createContext({});
vm.runInContext(readFileSync(new URL("../registry/apps/odd-word/src/mind.js", import.meta.url), "utf8"), ctx);
const M = ctx.OWMind, near = (a, b, e = 0.02) => Math.abs(a - b) < e;

test("the rainbow game: seat 1 held 晚霞 and the rest 彩虹; plain marks settle both sides", () => {
  /* 2 红橙黄绿青蓝紫, 3 像一座跨天的桥, 4 雨后常常能看见它, 5 雨后天边出现的一道彩色光带, 6 弯弯的，七种颜色: not true of 晚霞 */
  const odd = M.odds({ n: 6, k: 1, me: 0, marks: { 1: [2], 2: [0], 3: [3], 4: [3], 5: [0] } });
  assert.ok(odd.me > 0.95); assert.equal(M.side(odd.me), "odd");
  /* a common seat: 傍晚天空常常出现它 is a stretch for 彩虹; the bridge and the band of light are true of it */
  const civ = M.odds({ n: 6, k: 1, me: 3, marks: { 0: [3], 1: [10], 2: [8], 4: [10], 5: [10] } });
  assert.equal(M.side(civ.me), "civ");
  assert.ok(civ.by[0] > 0.5 && civ.by[2] < 0.2 && civ.by[4] < 0.2);
  assert.ok(near(civ.me + Object.values(civ.by).reduce((a, b) => a + b, 0), 1), "one undercover: the chances add up to one");
});

test("no marks: everyone alike; two undercovers: a partner stands out; a side that was told is certain", () => {
  const none = M.odds({ n: 6, k: 1, me: 2, marks: {} });
  assert.ok(near(none.me, 1 / 6) && near(none.by[0], 1 / 6));
  const two = M.odds({ n: 6, k: 2, me: 1, marks: { 0: [2], 2: [3], 3: [2], 4: [9], 5: [2] } });
  assert.ok(two.me > 0.8 && two.by[4] > 0.6 && two.by[0] < 0.2);
  /* a player told to be common whose clues are false of your word: the undercover is you */
  const told = M.odds({ n: 6, k: 1, me: 0, marks: { 1: [1, 2] }, told: { 1: "civ" } });
  assert.equal(told.by[1], 0); assert.ok(told.me > 0.7);
  const out = M.odds({ n: 6, k: 2, me: 0, marks: { 1: [9] }, told: { 1: "odd" } });
  assert.equal(out.by[1], 1);
});

test("marks out of an answer: arrays, bare numbers or objects, the asked seats only; too few is no answer", () => {
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(M.marksOf({ marks: { 1: ["彩虹", 10], 2: 3, 3: { word: "桥", mark: "7" }, 9: 1 } }, [0, 1, 2])), { 0: 10, 1: 3, 2: 7 });
  assert.equal(M.marksOf({ marks: { 1: 5 } }, [0, 1, 2]), null);
  assert.equal(M.marksOf({}, [0]), null);
});

test("the clue said: true of both words and not naming yours; an answer with one plain clue still works", () => {
  const pick = (j) => M.pickClue(M.tries(j)).say;
  assert.equal(pick({ try: [["弯弯的七种颜色", 10, 1, 10], ["看见了会停下来拍张照", 9, 9, 3], ["天上有时会有", 9, 9, 1]] }), "看见了会停下来拍张照");
  assert.equal(pick({ try: [["像桥", 9, 2, 6], { say: "很多人会抬头看", mine: 8, other: 8, gives: 2 }] }), "很多人会抬头看");
  assert.equal(pick({ say: "常见的东西" }), "常见的东西");
  assert.equal(M.pickClue(M.tries({ think: "x" })), null);
  /* what the table has heard already counts against a clue, though never enough to say one that is not true of your own word */
  const list = [{ say: "守着，不能走开", mine: 9, other: 8, gives: 4, echo: 3 }, { say: "手机要一直开着", mine: 8, other: 7, gives: 3, echo: 0 }];
  assert.equal(M.pickClue(list).say, "手机要一直开着");
  assert.equal(M.pickClue([list[0], { say: "很好吃", mine: 1, other: 1, gives: 1, echo: 0 }]).say, "守着，不能走开");
});

test("a broad clue is no evidence: 值班 / 加班, round 1 (a played game, 2026-12-25)", () => {
  /* seat 5 said 「工作，没办法」, broad and true of 值班; seat 6, the undercover, 「时间不够用」. Two of four turned on seat 5 for being vague. */
  const o = M.odds({ n: 6, k: 1, me: 0, marks: { 1: [10], 2: [10], 3: [10], 4: [7], 5: [4] } });
  assert.ok(o.by[5] > 2 * o.by[4], JSON.stringify(o)); assert.equal(M.side(o.me), "civ");
});

test("two marks a clue: what only your word fits tells a friend, a broad clue tells nothing (闹钟 / 计时器, a played game, 2026-12-25)", () => {
  /* 小林 (seat 2) after round 2. Seat 1, the undercover: 「时间到了就响」, 「有机械的，有手机的，也有电子的」. Seat 5 said nearly as little.
     The others spoke of the morning. With one mark all of them had 7 to 10 and the table voted out three of its own. */
  const marks = { 0: [[10, 2], [8, 3]], 2: [[10, 6], [10, 7]], 3: [[10, 9], [8, 3]], 4: [[9, 4], [7, 1]], 5: [[8, 6]] }, told = { 5: "civ" };
  const o = M.odds({ n: 6, k: 1, me: 1, marks, told }), by = Object.keys(o.by).map(Number).filter((s) => !(s in told)).sort((a, b) => o.by[b] - o.by[a]);
  assert.equal(M.side(o.me), "civ");
  assert.equal(by[0], 0, JSON.stringify(o)); assert.equal(by[1], 4);
  assert.ok(o.by[0] > 1.8 * o.by[2] && o.by[0] > 1.8 * o.by[3], JSON.stringify(o));
  /* from the undercover's chair the same clues are not true of 计时器, and only it holds that word */
  const me = M.odds({ n: 6, k: 1, me: 0, marks: { 1: [[3, 0]], 2: [[5, 1]], 3: [[2, 0]], 4: [[7, 1]], 5: [[2, 0]] } });
  assert.equal(M.side(me.me), "odd");
});

test("one stray clue does not turn a seat against itself (充电宝 / 充电器, a played game, 2026-12-25)", () => {
  /* 小北, one of the table: 「没饭吃的时候，它就是我的救星」 got a 0, its player went out as one of the table, and 小北 took itself for an undercover */
  const o = M.odds({ n: 6, k: 2, me: 5, marks: { 0: [[10, 6]], 1: [[10, 5]], 2: [[8, 2]], 3: [[0, 0]], 4: [[6, 1]] }, told: { 3: "civ" } });
  assert.notEqual(M.side(o.me), "odd", JSON.stringify(o));
});

test("marks read from an answer: two numbers after the word, one, or none", () => {
  assert.equal(JSON.stringify(M.marksOf({ marks: { 1: ["闹钟", 10, 2], 2: ["钟表", "7", "3"], 3: ["闹铃", 8], 4: 6 } }, [0, 1, 2, 3])), '{"0":[10,2],"1":[7,3],"2":8,"3":6}');
});
