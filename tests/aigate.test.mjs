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

/* ---- pictures (decisions.md section 127) ---- */
const JPG = "data:image/jpeg;base64,AAAA";
const tones = (w, h, v = 1) => ({ w, h, px: new Uint8Array(w * h).fill(v) });
const pic = (...pictures) => ({ messages: [{ role: "system", content: "rules" }, { role: "user", content: "what is it?", pictures }] });

test("clean() takes pictures an app holds, on a user message, and nothing with an address", () => {
  const ok = G.clean(pic(JPG, tones(128, 112)));
  assert.equal(ok.ok, true);
  assert.equal(ok.r.pictures, 2);
  assert.equal(ok.r.messages[1].pictures.length, 2);
  for (const t of ["png", "webp", "gif", "heic"]) assert.equal(G.clean(pic(`data:image/${t};base64,AAAA`)).ok, true, t);
  for (const p of ["https://example.com/a.jpg", "blob:x", "//x/y.png", "data:image/svg+xml;base64,AAAA", "data:text/html;base64,AAAA", "", null, 5, {},
    { url: "https://example.com/a.jpg" }, { url: JPG, w: 10, h: 10 }, tones(8, 200), { w: 20, h: 20, px: new Uint8Array(3) }, tones(20, 20, 4)]) {
    assert.equal(G.clean(pic(p)).code, "bad", JSON.stringify(p)?.slice(0, 60));
  }
  assert.equal(G.clean(pic(JPG, JPG, JPG, JPG)).ok, true);
  assert.equal(G.clean(pic(JPG, JPG, JPG, JPG, JPG)).code, "big");
  assert.equal(G.clean(pic("data:image/png;base64," + "A".repeat(G.PICTURES.chars))).code, "big");
  assert.equal(G.clean(pic(tones(1100, 20))).code, "big");
  for (const role of ["system", "assistant"]) assert.equal(G.clean({ messages: [{ role, content: "x", pictures: [JPG] }] }).code, "bad", role);
  assert.equal(G.clean({ messages: [{ role: "user", content: "x", pictures: JPG }] }).code, "bad");
  /* an empty list is a call without pictures, as it always was */
  const none = G.clean(pic());
  assert.deepEqual(plain(none.r), plain(G.clean({ messages: [{ role: "system", content: "rules" }, { role: "user", content: "what is it?" }] }).r));
});

test("hasPictures() agrees with clean(): the store never skips its AI question for a call that turns out to have none", () => {
  for (const req of [pic(), pic(JPG), msg("x"), { messages: [{ role: "user", content: "x", pictures: null }] }, {}, null]) {
    const c = G.clean(req);
    assert.equal(G.hasPictures(req), !!(c.ok && c.r.pictures), JSON.stringify(req));
  }
});

test("a picture's size and tokens: 1024 on the long edge, never larger than it is, slivers refused, the estimate not below the providers' own", () => {
  assert.deepEqual(plain(G.fit(4032, 3024)), { w: 1024, h: 768 });
  assert.deepEqual(plain(G.fit(300, 200)), { w: 300, h: 200 });
  assert.equal(G.fit(4000, 40), null);
  assert.equal(G.enlarge(128, 112), 4);
  assert.equal(G.enlarge(256, 224), 2);
  assert.equal(G.enlarge(1024, 20), 1);
  assert.equal(G.pictureTokens(1024, 1024), 37 * 37);
  for (const [w, h] of [[1024, 768], [512, 448], [1024, 1024]]) {
    const patches = Math.ceil(w / 32) * Math.ceil(h / 32);
    assert.ok(G.pictureTokens(w, h) >= patches * 1.2, `${w} x ${h}: OpenAI counts ${patches * 1.2}`);
  }
  assert.equal(G.estimateMessages([{ content: "abcd" }, { content: [{ type: "text", text: "efgh" }, { type: "image_url" }] }]), 3 + G.pictureTokens(1024, 1024));
});

function pictureGate(over) {
  const led = G.emptyLedger(), asks = [], opened = [];
  const env = Object.assign({
    now: () => NOW, ledger: () => led, budget: () => G.loadBudget(null), changed: () => {},
    sees: () => null,
    pictures: (list) => { opened.push(list); return Promise.resolve(list.map((p, i) => ({ url: "data:image/jpeg;base64,R" + i, w: 1024, h: 768 }))); },
    ask(q) { let done, no; const p = new Promise((a, b) => { done = a; no = b; }); p.stop = () => {}; asks.push({ q, done, no }); return p; },
  }, over);
  return { gate: G.gate(env), led, asks, opened };
}
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test("the gate opens the pictures, asks the player with them, and only then sends them, before the words, for the vision model", async () => {
  const s = pictureGate(), shown = [];
  let yes;
  const p = s.gate.chat("wolf", pic(JPG, tones(128, 112)), null, null, (ready) => { shown.push(ready); return new Promise((r) => { yes = r; }); });
  await settle();
  assert.equal(s.asks.length, 0, "nothing goes out while the question is up");
  assert.equal(shown[0].length, 2);
  assert.equal(s.gate.busy(), 1);
  yes(true);
  await settle();
  const q = s.asks[0].q;
  assert.equal(q.pictures, true);
  assert.deepEqual(plain(q.messages), [{ role: "system", content: "rules" }, { role: "user", content: [
    { type: "image_url", image_url: { url: "data:image/jpeg;base64,R0" } }, { type: "image_url", image_url: { url: "data:image/jpeg;base64,R1" } },
    { type: "text", text: "what is it?" }] }]);
  assert.equal(s.gate.held().all, G.estimate("rules\nwhat is it?\n") + 2 * G.pictureTokens(1024, 768) + G.LIMITS.defOut, "the budget holds the pictures too");
  s.asks[0].done("a cat");
  const r = await p;
  assert.equal(r.text, "a cat");
  assert.equal(r.usage.in, G.estimate("rules\nwhat is it?\n") + 2 * G.pictureTokens(1024, 768), "no counts from the provider: pictures are in the estimate");
  assert.equal(s.led.days[G.dayKey(NOW)]["app:wolf"].in, r.usage.in);
});

test("no pictures leave without a yes: refused, nobody to ask, stopped or closed while asking, a blind line, a spent budget", async () => {
  let s = pictureGate();
  await assert.rejects(s.gate.chat("a", pic(JPG), null, null, () => Promise.resolve(false)), { code: "denied" });
  await assert.rejects(s.gate.chat("a", pic(JPG)), { code: "denied" });
  await assert.rejects(s.gate.chat("a", pic(JPG), null, null, () => Promise.resolve("yes")), { code: "denied" });
  let yes;
  const ask = () => new Promise((r) => { yes = r; });
  const p = s.gate.chat("a", pic(JPG), null, null, ask), stopped = assert.rejects(p, { code: "stopped" });
  await settle(); p.stop(); yes(true); await stopped;
  const c = s.gate.chat("a", pic(JPG), null, null, ask), closed = assert.rejects(c, { code: "stopped" });
  await settle(); s.gate.stopApp("a"); yes(true); await closed; await settle();
  assert.equal(s.asks.length, 0);
  assert.equal(s.gate.busy(), 0);
  assert.deepEqual(plain(s.led.days), {}, "nothing was metered");

  s = pictureGate({ sees: () => "blind" });
  let asked = 0;
  await assert.rejects(s.gate.chat("a", pic(JPG), null, null, () => { asked++; return Promise.resolve(true); }), { code: "blind" });
  assert.equal(s.opened.length, 0, "a line that cannot see: the picture is not even opened");
  s = pictureGate({ budget: () => G.loadBudget({ v: 1, apps: { wolf: { day: 500 } } }) });
  await assert.rejects(s.gate.chat("wolf", pic(JPG), null, null, () => { asked++; return Promise.resolve(true); }), { code: "over" });
  assert.equal(asked, 0, "the player is not asked about a call that would be refused anyway");
  s = pictureGate({ pictures: () => { const e = new Error("bad"); e.code = "bad"; return Promise.reject(e); } });
  await assert.rejects(s.gate.chat("a", pic(JPG), null, null, () => Promise.resolve(true)), { code: "bad" });
});

test("a call without pictures never touches the picture path", async () => {
  const s = pictureGate({ sees: () => { throw new Error("sees"); }, pictures: () => { throw new Error("pictures"); } });
  const p = s.gate.chat("a", msg("hi"), null, null, () => { throw new Error("consent"); });
  assert.equal(s.asks.length, 1, "it goes out at once");
  assert.equal(s.asks[0].q.pictures, undefined);
  assert.deepEqual(plain(s.asks[0].q.messages), [{ role: "user", content: "hi" }]);
  s.asks[0].done("ok");
  assert.equal((await p).text, "ok");
});

test("gate: models on the player's own computer take turns by model; lines elsewhere do not wait for them", async () => {
  const { gate, asks } = setup();
  /* setup() has no near(): the order is as it was */
  ["l1", "l2", "l1"].forEach((line) => gate.chat("x", { ...msg("hi"), line }));
  assert.deepEqual(asks.map((a) => a.q.line), ["l1", "l2", "l1"]);

  const led = G.emptyLedger(), b = G.loadBudget(null), out = [];
  const g = G.gate({ now: () => NOW, ledger: () => led, budget: () => b, near: (l) => l !== "l9",
    ask(q) { let done; const p = new Promise((r) => { done = () => r("ok"); }); p.stop = () => {}; out.push({ line: q.line, done }); return p; } });
  const all = ["l1", "l2", "l3", "l1", "l2", "l3", "l9", "l1", "l2", "l3"].map((line) => g.chat("x", { ...msg("hi"), line }));
  assert.deepEqual(out.map((o) => o.line), ["l1", "l1", "l9"], "one model at a time, the line elsewhere beside it");
  for (let i = 0; i < all.length; i++) { out[i].done(); await flush(); }
  await Promise.all(all);
  assert.deepEqual(out.map((o) => o.line).filter((l) => l !== "l9"), ["l1", "l1", "l1", "l2", "l2", "l2", "l3", "l3", "l3"]);
});

test("a game's total keeps what came from the cache and what it cost, only while every call's price was known", async () => {
  const led = G.emptyLedger(), P = { of: "DeepSeek", CNY: { cached: 0.02, in: 1, out: 4 }, USD: { cached: 0.003, in: 0.15, out: 0.6 } };
  const free = { of: "", CNY: { cached: 0, in: 0, out: 0 }, USD: { cached: 0, in: 0, out: 0 } };
  const g = G.gate({ now: () => NOW, ledger: () => led, budget: () => G.loadBudget(null), price: (r) => (r.line === "l9" ? null : r.line === "l2" ? free : P),
    ask(q) { q.onUsage({ in: 100000, out: 10000, cached: 50000 }); const p = Promise.resolve("ok"); p.stop = () => {}; return p; } });
  await g.chat("wolf", { ...msg("a"), game: "g1" });
  await g.chat("wolf", { ...msg("a"), game: "g1", line: "l2" });
  const u = plain(G.gameUse(led, "wolf", "g1"));
  assert.deepEqual([u.calls, u.in, u.out, u.cached, u.est, u.cost.of], [2, 200000, 20000, 100000, 0, "DeepSeek"]);
  assert.ok(Math.abs(u.cost.CNY - 0.091) < 1e-9 && Math.abs(u.cost.USD - 0.01365) < 1e-9, JSON.stringify(u.cost));
  /* kept over a reload, to the last hundredth of a cent */
  assert.deepEqual(plain(G.gameUse(G.loadLedger(plain(G.toDoc(led))), "wolf", "g1")), u);
  /* one call at an unknown price: a sum would be short, so there is none, and none comes back later */
  await g.chat("wolf", { ...msg("a"), game: "g1", line: "l9" });
  await g.chat("wolf", { ...msg("a"), game: "g1" });
  const v = G.gameUse(led, "wolf", "g1");
  assert.deepEqual([v.calls, v.cached, v.cost], [4, 200000, undefined]);
  /* all on the player's own computer: a cost, and it is nothing */
  await g.chat("wolf", { ...msg("a"), game: "g2", line: "l2" });
  assert.deepEqual(plain(G.gameUse(led, "wolf", "g2").cost), { CNY: 0, USD: 0, of: "" });
  /* a game begun under an older runtime has no such counts, and what comes after must not pass for the whole */
  const old = G.loadLedger({ v: 1, days: {}, games: [{ app: "wolf", game: "g3", start: NOW, last: NOW, calls: 5, in: 9000, out: 100 }] });
  G.record(old, "app:wolf", { in: 1000, out: 10, cached: 900, est: false, cost: { CNY: 1, USD: 1, of: "DeepSeek" } }, NOW, "wolf", "g3");
  assert.deepEqual(plain(G.gameUse(old, "wolf", "g3")), { calls: 6, in: 10000, out: 110 });
  assert.deepEqual(plain(G.gameUse(old, "wolf", "none")), { calls: 0, in: 0, out: 0 });
});

/* ---- what an app says it sends (manifest aiSends, SPEC.md 6.12, decisions.md section 156) ---- */
test("aiSends: read with care, never dropped; the checker says what is wrong", () => {
  const ok = { zh: { when: "点了才发。", out: "这一句。", not: "日期。" }, en: { when: "On a press.", out: "the line.", not: "the date." } };
  assert.equal(G.sendsWhy(ok), "");
  assert.deepEqual(plain(G.sends(ok)), ok);
  for (const none of [undefined, null, false]) assert.equal(G.sends(none), null);
  /* an app that declares anything is a declared one: badly said is not unsaid */
  for (const odd of [true, "x", [], {}, { zh: 1 }]) { assert.ok(G.sends(odd), JSON.stringify(odd)); assert.ok(G.words(G.sends(odd)).length > 2); assert.ok(G.sendsWhy(odd)); }
  assert.equal(G.sends({ zh: ok.zh }).en.out, "这一句。", "a missing language reads the other");
  assert.equal(G.sends({ en: { ...ok.en, out: "x".repeat(900) } }).en.out.length, 400);
  assert.equal(G.words(null), "");
  assert.notEqual(G.words(G.sends(ok)), G.words(G.sends({ ...ok, en: { ...ok.en, not: "the date" } })), "any word counts");
  const bad = (f) => { const x = plain(ok); f(x); return G.sendsWhy(x); };
  assert.match(bad((x) => delete x.en), /en is missing/);
  assert.match(bad((x) => delete x.zh.not), /zh\.not is missing/);
  assert.match(bad((x) => (x.zh.when = "长".repeat(121))), /too long \(121 of 120/);
  assert.match(bad((x) => (x.en.off = "no")), /unknown/);
  assert.match(bad((x) => (x.fr = {})), /unknown/);
});

test("the way out knows whose call it is, on every try", async () => {
  const seen = [], led = G.emptyLedger(), bud = G.loadBudget(null);
  const g = G.gate({ now: () => 1e12, ledger: () => led, budget: () => bud, later: (fn) => setTimeout(fn, 0),
    ask: (q) => { seen.push(q.app); return seen.length < 2 ? Promise.reject(Object.assign(new Error("x"), { code: "offline" })) : Promise.resolve("hi"); } });
  assert.equal((await g.chat("two-pies", { messages: [{ role: "user", content: "x" }], app: "other" })).text, "hi");
  assert.deepEqual(seen, ["two-pies", "two-pies"]);
});
