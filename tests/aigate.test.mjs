// runtime/aigate.js: the store apps' AI gateway. Requests checked and copied, the JSON in an answer, the ledger and its
// pruning, the budgets (per game, day, month and all apps), the rate limit, and the gate's queue, metering and stops,
// with a fake line standing in for the provider.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const G = runScript("runtime/aigate.js", {}).LopdaAiGate;
const plain = (x) => JSON.parse(JSON.stringify(x));
const NOW = new Date(2026, 11, 21, 12, 0, 0).getTime();
const msg = (content) => ({ messages: [{ role: "user", content }] });

test("clean() keeps only what the gateway knows and refuses the rest", () => {
  const ok = G.clean({ messages: [{ role: "system", content: "rules", name: "x" }, { role: "user", content: "hi" }], max: 50,
    json: true, temperature: 0.4, game: "g7", who: "seat3", model: "gpt-x", url: "https://evil", tools: [{}] });
  assert.equal(ok.ok, true);
  assert.deepEqual(plain(ok.r), { messages: [{ role: "system", content: "rules" }, { role: "user", content: "hi" }],
    max: 50, json: true, game: "g7", who: "seat3", temperature: 0.4 });
  assert.equal(G.clean(msg("x")).r.max, G.LIMITS.defOut);
  for (const bad of [null, {}, { messages: [] }, { messages: [{ role: "tool", content: "x" }] },
    { messages: [{ role: "user", content: [{ type: "image_url" }] }] }, { ...msg("x"), max: 0 },
    { ...msg("x"), temperature: 3 }, { ...msg("x"), game: "a/b" }, { ...msg("x"), who: "" }]) {
    assert.equal(G.clean(bad).code, "bad", JSON.stringify(bad));
  }
  /* a line is named only by its id: never a model, a key or an address */
  assert.equal(G.clean({ ...msg("x"), line: "l3" }).r.line, "l3");
  assert.equal(G.clean({ ...msg("x"), quick: true }).r.quick, true);
  assert.equal(G.clean({ ...msg("x"), quick: "yes" }).r.quick, undefined);
  for (const line of ["", "openrouter", "l", "l3x", "https://evil", 3]) assert.equal(G.clean({ ...msg("x"), line }).code, "bad", String(line));
  assert.equal(G.clean({ ...msg("x"), max: G.LIMITS.maxOut + 1 }).code, "big");
  assert.equal(G.clean(msg("x".repeat(G.LIMITS.inChars + 1))).code, "big");
  assert.equal(G.clean({ messages: Array(G.LIMITS.messages + 1).fill({ role: "user", content: "x" }) }).code, "big");
});

test("estimate() counts CJK a token each and other text four characters a token", () => {
  assert.equal(G.estimate(""), 0);
  assert.equal(G.estimate("abcdefgh"), 2);
  assert.equal(G.estimate("你好abcd"), 3);
  assert.equal(G.estimate(G.messagesText([{ content: "abcd" }, { content: [{ type: "text", text: "efgh" }, { type: "image_url" }] }])), 3);
});

test("extractJson() finds the first whole object in a chatty answer", () => {
  assert.deepEqual(plain(G.extractJson('Sure! ```json\n{"say":"a {b}","n":[1,2]}\n``` done')), { say: "a {b}", n: [1, 2] });
  assert.deepEqual(plain(G.extractJson('{broken {"ok":true}')), { ok: true });
  assert.equal(G.extractJson("no json here"), null);
  assert.equal(G.extractJson('"{"'), null);
});

test("the ledger counts by day and who, keeps games, prunes old days, and reads back safely", () => {
  const led = G.emptyLedger();
  G.record(led, "app:wolf", { in: 1000, out: 100, cached: 400 }, NOW, "wolf", "g1");
  G.record(led, "app:wolf", { in: 500, out: 50, est: true }, NOW + 1000, "wolf", "g1");
  G.record(led, "scripts", { in: 2000, out: 3000 }, NOW);
  const day = led.days[G.dayKey(NOW)];
  assert.deepEqual(plain(day["app:wolf"]), { calls: 2, in: 1500, out: 150, cached: 400, est: 1 });
  assert.equal(G.gameSpent(led, "wolf", "g1"), 1650);
  assert.equal(G.spentBy(led, "app:wolf", G.monthKey(NOW)), 1650);
  assert.equal(G.appsMonth(led, NOW), 1650);
  const rows = plain(G.rows(led, NOW));
  assert.deepEqual(rows.map((r) => r.who), ["scripts", "app:wolf"]);
  assert.equal(rows[1].month.est, 1);
  assert.equal(G.endGame(led, "wolf", "g1", NOW + 5), true);
  assert.equal(G.endGame(led, "wolf", "g1", NOW + 6), false);
  /* a day past the keep window goes on the next record */
  led.days["2024-01-01"] = { scripts: { calls: 1, in: 1, out: 1, cached: 0, est: 0 } };
  G.record(led, "pet", { in: 1, out: 1 }, NOW);
  assert.equal(led.days["2024-01-01"], undefined);
  /* round trip, and junk dropped */
  const back = G.loadLedger(JSON.parse(JSON.stringify(G.toDoc(led))));
  assert.deepEqual(plain(back), plain(G.toDoc(led)));
  const junk = G.loadLedger({ v: 1, days: { nope: {}, "2026-12-20": { "app:x": { calls: -3, in: "7" } } }, games: [{ app: "x", game: "../" }] });
  assert.deepEqual(plain(junk), { v: 1, days: { "2026-12-20": { "app:x": { calls: 0, in: 0, out: 0, cached: 0, est: 0 } } }, games: [] });
  assert.deepEqual(plain(G.loadLedger({ v: 2, days: { "2026-12-20": {} } })), { v: 1, days: {}, games: [] });
});

test("games are kept to the most recent ones", () => {
  const led = G.emptyLedger();
  for (let i = 0; i < G.KEEP_GAMES + 5; i++) G.record(led, "app:a", { in: 1, out: 1 }, NOW + i, "a", "g" + i);
  assert.equal(led.games.length, G.KEEP_GAMES);
  assert.ok(led.games.some((g) => g.game === "g" + (G.KEEP_GAMES + 4)));
  assert.ok(!led.games.some((g) => g.game === "g0"));
});

test("budgets: defaults, an app's own caps, the all-apps month and the off switch", () => {
  const led = G.emptyLedger(), b = G.loadBudget(null);
  assert.deepEqual(plain(G.limitsFor(b, "wolf")), { off: false, ...G.DEFAULTS });
  assert.equal(G.allow(led, b, "wolf", "g1", 1000, null, NOW), null);
  b.apps.wolf = { day: 5000, game: 3000 };
  G.record(led, "app:wolf", { in: 2500, out: 0 }, NOW, "wolf", "g1");
  assert.equal(G.allow(led, b, "wolf", "g1", 1000, null, NOW), "over");   /* game: 2500 + 1000 > 3000 */
  assert.equal(G.allow(led, b, "wolf", "g2", 1000, null, NOW), null);
  assert.equal(G.allow(led, b, "wolf", "g2", 3000, null, NOW), "over");   /* day: 2500 + 3000 > 5000 */
  /* tokens held by calls in flight count too */
  assert.equal(G.allow(led, b, "wolf", "g2", 1000, { app: { wolf: 2000 }, game: {}, all: 2000 }, NOW), "over");
  /* the all-apps month, shared by every app */
  b.all = 4000;
  G.record(led, "app:other", { in: 1000, out: 0 }, NOW);
  assert.equal(G.allow(led, b, "wolf", "", 600, null, NOW), "over");
  assert.equal(G.left(led, b, "wolf", "", null, NOW).month, 500);
  b.apps.wolf.off = true;
  assert.equal(G.allow(led, b, "wolf", "", 1, null, NOW), "off");
  /* read back: unknown app ids and odd numbers dropped */
  assert.deepEqual(plain(G.loadBudget({ v: 1, all: -1, apps: { "Bad Id": {}, ok1: { day: 3.7, month: "x", off: true } } })),
    { v: 1, all: null, apps: { ok1: { off: true, day: 3 } } });
  assert.deepEqual(plain(G.budgetDoc(G.loadBudget({ v: 1, all: 10, apps: {} }))), { v: 1, apps: {}, all: 10 });
});

test("limiter() lets 60 calls a minute through per app, and says how long the next one waits", () => {
  const ok = G.limiter();
  assert.equal(G.LIMITS.perMinute, 60);
  for (let i = 0; i < G.LIMITS.perMinute; i++) assert.equal(ok("a", NOW + i), true);
  assert.equal(ok.wait("a", NOW + 100), 60000 - 100);
  assert.equal(ok.wait("b", NOW + 100), 0);
  assert.equal(ok("a", NOW + 100), false);
  assert.equal(ok("b", NOW + 100), true);
  assert.equal(ok("a", NOW + 61000), true);
});

/* a gate over a fake line: each ask() waits until the test answers it */
function setup(budget) {
  const led = G.emptyLedger(), b = G.loadBudget(budget || null), asks = [], timers = [];
  let changed = 0, t = NOW;
  const gate = G.gate({
    now: () => t, ledger: () => led, budget: () => b, changed: () => changed++,
    later(fn, ms) { timers.push({ fn, at: t + ms }); return timers.length; },
    ask(q) {
      let res, rej;
      const p = new Promise((a, r) => { res = a; rej = r; });
      const call = { q, stopped: false,
        answer(text, usage) { if (usage) q.onUsage(usage); if (text) q.onText(text, text); res(text); },
        fail(code) { const e = new Error(code); e.code = code; rej(e); } };
      p.stop = () => { call.stopped = true; call.fail("stopped"); };
      asks.push(call);
      return p;
    },
  });
  return { gate, led, b, asks, changes: () => changed,
    tick: (ms) => { t += ms; timers.splice(0).forEach((x) => { if (x.at <= t) x.fn(); else timers.push(x); }); } };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

test("the gate sends the cleaned request, streams the text and meters the provider's counts", async () => {
  const s = setup();
  const pieces = [];
  const p = s.gate.chat("wolf", { ...msg("hello"), max: 80, temperature: 0.2, game: "g1", model: "x" }, (piece) => pieces.push(piece));
  assert.equal(s.asks.length, 1);
  const q = s.asks[0].q;
  assert.deepEqual(plain({ messages: q.messages, max: q.max, temperature: q.temperature }), { ...msg("hello"), max: 80, temperature: 0.2 });
  assert.equal(q.model, undefined);
  assert.equal(q.line, undefined);
  s.gate.chat("wolf", { ...msg("again"), line: "l2" });
  assert.equal(s.asks[1].q.line, "l2", "the player's line the app named goes to ask(), which checks it");
  s.gate.chat("wolf", { ...msg("quick one"), quick: true });
  assert.equal(s.asks[2].q.quick, true);
  s.asks[0].answer("hi there", { in: 900, out: 12, cached: 300 });
  const r = await p;
  assert.deepEqual(plain(r), { text: "hi there", usage: { in: 900, out: 12, cached: 300, est: false } });
  assert.deepEqual(pieces, ["hi there"]);
  assert.equal(G.gameSpent(s.led, "wolf", "g1"), 912);
  assert.equal(s.changes(), 1);
});

test("without the provider's counts the call is estimated; json answers are parsed or fail as badjson", async () => {
  const s = setup();
  const p1 = s.gate.chat("wolf", { ...msg("abcdefgh"), json: true });
  s.asks[0].answer('ok: {"vote":3}');
  const r1 = await p1;
  assert.deepEqual(plain(r1.json), { vote: 3 });
  assert.deepEqual(plain(r1.usage), { in: 3, out: 4, cached: 0, est: true });
  const p2 = s.gate.chat("wolf", { ...msg("x"), json: true });
  s.asks[1].answer("no json, sorry", { in: 5, out: 4 });
  await assert.rejects(p2, (e) => e.code === "badjson" && e.text === "no json, sorry" && e.usage.in === 5);
  assert.equal(s.led.days[G.dayKey(NOW)]["app:wolf"].calls, 2);
});

test("a failure before any text costs nothing; the budget is checked before anything goes out", async () => {
  const s = setup({ v: 1, apps: { wolf: { day: 100 } } });
  await assert.rejects(s.gate.chat("wolf", { ...msg("x"), max: 200 }), { code: "over" });
  assert.equal(s.asks.length, 0);
  const p = s.gate.chat("wolf", { ...msg("x"), max: 50 });
  s.asks[0].fail("credit");
  await assert.rejects(p, { code: "credit" });
  assert.deepEqual(plain(s.led.days), {});
  s.b.apps.wolf.off = true;
  await assert.rejects(s.gate.chat("wolf", msg("x")), { code: "off" });
  await assert.rejects(s.gate.chat("wolf", { messages: "nope" }), { code: "bad" });
});

test("three calls per app and four in all go out at once; the rest wait their turn", async () => {
  const s = setup();
  const ps = [];
  for (let i = 0; i < 5; i++) ps.push(s.gate.chat("a", msg("a" + i)));
  ps.push(s.gate.chat("b", msg("b0")), s.gate.chat("b", msg("b1")));
  assert.deepEqual(s.asks.map((c) => c.q.messages[0].content), ["a0", "a1", "a2", "b0"]);
  s.asks[0].answer("done");
  await flush();
  assert.deepEqual(s.asks.map((c) => c.q.messages[0].content), ["a0", "a1", "a2", "b0", "a3"]);
  assert.equal(s.gate.busy(), 6);
});

test("stop() takes a queued call out, and stopApp() ends every call of one app", async () => {
  const s = setup();
  const ps = [];
  for (let i = 0; i < 4; i++) ps.push(s.gate.chat("a", msg("a" + i)));
  ps[3].stop();
  await assert.rejects(ps[3], { code: "stopped" });
  const other = s.gate.chat("b", msg("b"));
  s.gate.stopApp("a");
  for (let i = 0; i < 3; i++) await assert.rejects(ps[i], { code: "stopped" });
  assert.ok(s.asks.slice(0, 3).every((c) => c.stopped));
  assert.equal(s.gate.busy(), 1);
  s.asks[3].answer("fine");
  assert.equal((await other).text, "fine");
  assert.deepEqual(plain(s.gate.held()), { app: { a: 0, b: 0 }, game: {}, all: 0 });
});

test("over 60 calls a minute, a call waits its turn instead of failing", async () => {
  const s = setup();
  for (let i = 0; i < G.LIMITS.perMinute; i++) {
    const p = s.gate.chat("a", msg("x"));
    await flush();
    s.asks[i].answer("ok");
    await p;
  }
  const late = s.gate.chat("a", msg("x"));
  await flush();
  assert.equal(s.asks.length, G.LIMITS.perMinute, "held back");
  assert.equal(s.gate.busy(), 1, "queued, not refused");
  s.tick(61000);
  assert.equal(s.asks.length, G.LIMITS.perMinute + 1, "it went out when the minute passed");
  s.asks[s.asks.length - 1].answer("again");
  assert.equal((await late).text, "again");
});

test("a call that failed on the way goes again by itself, up to three tries; the app hears each try", async () => {
  const s = setup();
  const seen = [], pieces = [];
  const p = s.gate.chat("wolf", { ...msg("x"), game: "g1" }, (piece) => pieces.push(piece), (t) => seen.push(t));
  s.asks[0].q.onText("half", "half");
  s.asks[0].fail("timeout");
  await flush();
  assert.deepEqual(seen.map(plain), [{ n: 2, of: 3, why: "timeout" }]);
  assert.equal(s.asks.length, 1, "it waits a moment before the next try");
  assert.equal(s.gate.busy(), 1, "a call waiting to try again still counts as busy");
  s.tick(G.RETRY_WAIT[0]);
  assert.equal(s.asks.length, 2);
  assert.deepEqual(plain(s.asks[1].q.messages), plain(s.asks[0].q.messages));
  s.asks[1].answer("whole", { in: 10, out: 2 });
  const r = await p;
  assert.equal(r.text, "whole");
  assert.equal(s.led.days[G.dayKey(NOW)]["app:wolf"].calls, 2, "both tries are metered: the first one's text was paid for");

  const p2 = s.gate.chat("wolf", msg("y"), null, (t) => seen.push(t));
  const done2 = assert.rejects(p2, (e) => e.code === "empty" && e.tries === 3);
  s.asks[2].fail("server"); await flush(); s.tick(G.RETRY_WAIT[0]);
  s.asks[3].fail("offline"); await flush(); s.tick(G.RETRY_WAIT[1]);
  s.asks[4].fail("empty"); await flush();
  await done2;
  assert.deepEqual(seen.slice(1).map((t) => t.n), [2, 3]);
  assert.equal(s.asks.length, 5, "three tries and no more");
});

test("the gate does not retry what another try cannot fix, and a stop ends a call waiting to try again", async () => {
  const s = setup();
  const seen = [];
  const p = s.gate.chat("wolf", msg("x"), null, (t) => seen.push(t));
  s.asks[0].fail("key");
  await assert.rejects(p, (e) => e.code === "key" && e.tries === 1);
  assert.equal(seen.length, 0);
  const p2 = s.gate.chat("wolf", msg("y"));
  const done2 = assert.rejects(p2, { code: "stopped" });
  s.asks[1].fail("timeout"); await flush();
  p2.stop();
  await done2;
  s.tick(G.RETRY_WAIT[0]);
  assert.equal(s.asks.length, 2, "a stopped call does not go out again");
  const p3 = s.gate.chat("wolf", msg("z"));
  const done3 = assert.rejects(p3, { code: "stopped" });
  s.asks[2].fail("busy"); await flush();
  s.gate.stopApp("wolf");
  await done3;
  assert.equal(s.gate.busy(), 0);
});

test("the provider's too-many-requests: code rate, a longer wait or its Retry-After, then one call at a time on that line", async () => {
  const s = setup();
  const seen = [];
  const a = s.gate.chat("wolf", { ...msg("a"), line: "l1" }, null, (t) => seen.push(t));
  const b = s.gate.chat("wolf", { ...msg("b"), line: "l1" });
  const c = s.gate.chat("wolf", { ...msg("c"), line: "l2" });
  assert.equal(s.asks.length, 3);
  /* the line answers busy (HTTP 429) */
  s.asks[0].fail("busy");
  await flush();
  assert.deepEqual(seen.map((t) => t.why), ["rate"]);
  s.tick(G.RATE_WAIT[0] - 1);
  assert.equal(s.asks.length, 3, "a rate try waits longer than a dropped line");
  s.tick(1);
  assert.equal(s.asks.length, 3, "l1 still has a call out: the retry waits for it");
  s.asks[1].answer("b done");
  await b; await flush();
  assert.equal(s.asks.length, 4);
  assert.equal(s.asks[3].q.messages[0].content, "a");
  /* the other line is not held back */
  s.gate.chat("wolf", { ...msg("d"), line: "l2" });
  assert.equal(s.asks.length, 5);
  s.asks[3].answer("a done"); s.asks[2].answer("c done");
  assert.equal((await a).text, "a done");
  await c;
  /* while l1 cools down, its calls also keep a gap between starts */
  s.gate.chat("wolf", { ...msg("e"), line: "l1" });
  await flush();
  assert.equal(s.asks.length, 5, "e waits for the gap after a's start");
  s.tick(G.RATE_GAP);
  assert.equal(s.asks.length, 6);
  assert.equal(s.asks[5].q.messages[0].content, "e");
});

test("a Retry-After longer than the usual wait is kept, and the last failure says rate", async () => {
  const led = G.emptyLedger(), b = G.loadBudget(null), asks = [], timers = [];
  let t = NOW;
  const gate = G.gate({
    now: () => t, ledger: () => led, budget: () => b, changed: () => {},
    later(fn, ms) { timers.push({ fn, at: t + ms }); return timers.length; },
    ask(q) { const e = new Error("busy"); e.code = "busy"; e.wait = 20000; const p = Promise.reject(e); p.stop = () => {}; asks.push(q); return p; },
  });
  const tick = (ms) => { t += ms; timers.splice(0).forEach((x) => { if (x.at <= t) x.fn(); else timers.push(x); }); };
  const p = gate.chat("wolf", msg("x"));
  const done = assert.rejects(p, (e) => e.code === "rate" && e.tries === 3);
  await flush();
  tick(G.RATE_WAIT[0]);
  assert.equal(asks.length, 1, "waits as long as the provider asked");
  tick(20000 - G.RATE_WAIT[0]);
  await flush();
  assert.equal(asks.length, 2);
  tick(G.RATE_WAIT[1]); await flush();
  await done;
});
