// runtime/ai.js: the server-sent events split across pieces, the request it sends, the answer streamed in order, the
// failures it names (key, credit, busy, server, offline, timeout, empty, stopped). A fake fetch stands in for OpenRouter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const AI = runScript("runtime/ai.js", { TextDecoder, AbortController, URL }).LopdaAI;
const enc = new TextEncoder();

/* a response whose body arrives in the given pieces; a piece that is null waits until the request is aborted */
function stream(pieces, signal) {
  let i = 0;
  return {
    ok: true, status: 200,
    body: { getReader: () => ({
      read() {
        if (i >= pieces.length) return Promise.resolve({ done: true });
        const p = pieces[i++];
        if (p === null) return new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("aborted"))));
        return Promise.resolve({ done: false, value: enc.encode(p) });
      },
      cancel() {},
    }) },
  };
}
/* objects made inside the script's realm, as plain ones */
function plain(x) { return JSON.parse(JSON.stringify(x)); }
function event(o) { return "data: " + JSON.stringify(o) + "\n\n"; }
function piece(text, model) { return event({ model, choices: [{ delta: { content: text } }] }); }
/* a host whose fetch answers with `answer(url, opts)`; timers are manual unless real is asked for */
function host(answer) {
  const calls = [], timers = [];
  const h = AI.host({
    fetch: (url, opts) => { calls.push({ url, opts }); return answer(url, opts); },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].f = null; },
  });
  return { h, calls, timers };
}

test("lines() joins events split across pieces and skips comments", () => {
  const l = AI.lines();
  assert.deepEqual([...l.push(": OPENROUTER PROCESSING\n\nda")], []);
  assert.deepEqual([...l.push('ta: {"a":1}\r\n\ndata: [DO')], ['{"a":1}']);
  assert.deepEqual([...l.push("NE]\n")], ["[DONE]"]);
});

test("ask() sends one streaming request to OpenRouter with the key, and streams the answer in order", async () => {
  const { h, calls } = host((u, o) => stream([": PROCESSING\n\n", piece("<!doctype ", "x/model-1"), piece("html>").slice(0, 9), piece("html>").slice(9), "data: [DONE]\n\n", piece("never")], o.signal));
  const got = [], models = [];
  const all = await h.ask({ key: "sk-or-test", messages: [{ role: "user", content: "hi" }], onText: (p, a) => got.push([p, a]), onModel: (m) => models.push(m) });
  assert.equal(all, "<!doctype html>");
  assert.deepEqual(got, [["<!doctype ", "<!doctype "], ["html>", "<!doctype html>"]]);
  assert.deepEqual(models, ["x/model-1"]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  const o = calls[0].opts;
  assert.equal(o.method, "POST");
  assert.equal(o.credentials, "omit");
  assert.equal(o.headers.Authorization, "Bearer sk-or-test");
  assert.deepEqual(JSON.parse(o.body), { model: "openrouter/auto", messages: [{ role: "user", content: "hi" }], stream: true,
    stream_options: { include_usage: true } });
});

test("ask() uses the model and the token limit it is given", async () => {
  const { h, calls } = host((u, o) => stream([piece("OK")], o.signal));
  assert.equal(await h.ask({ key: "k", model: "a/b", max: 16, messages: [] }), "OK");
  assert.deepEqual(JSON.parse(calls[0].opts.body), { model: "a/b", messages: [], stream: true, max_tokens: 16,
    stream_options: { include_usage: true } });
});

test("ask() reports the provider's token counts, and Kimi is not sent stream_options", async () => {
  const usage = { prompt_tokens: 120, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 64 } };
  const { h, calls } = host((u, o) => stream([piece("hi"), event({ choices: [], usage }), "data: [DONE]\n\n"], o.signal));
  const got = [];
  assert.equal(await h.ask({ key: "k", temperature: 0.7, messages: [], onUsage: (x) => got.push(x) }), "hi");
  assert.deepEqual(plain(got), [{ in: 120, out: 30, cached: 64 }]);
  assert.equal(JSON.parse(calls[0].opts.body).temperature, 0.7);
  /* DeepSeek's own name for the cache hits */
  assert.deepEqual(plain(AI.usageOf({ prompt_tokens: 10, completion_tokens: 2, prompt_cache_hit_tokens: 8 })), { in: 10, out: 2, cached: 8 });
  assert.deepEqual(plain(AI.usageOf({ prompt_tokens: 10, completion_tokens: 2, cached_tokens: 6 })), { in: 10, out: 2, cached: 6 },
    "Kimi's reference puts cached_tokens at the top of usage");
  /* Kimi: no stream_options sent, a usage inside the choice still read */
  const k = host((u, o) => stream([event({ choices: [{ delta: { content: "ok" }, usage: { prompt_tokens: 5, completion_tokens: 1 } }] })], o.signal));
  const kg = [];
  await k.h.ask({ provider: "kimi", key: "k", messages: [], onUsage: (x) => kg.push(x) });
  assert.equal(JSON.parse(k.calls[0].opts.body).stream_options, undefined);
  assert.deepEqual(plain(kg), [{ in: 5, out: 1, cached: 0 }]);
});

test("ask() without a key fails at once and sends nothing", async () => {
  const { h, calls } = host(() => assert.fail("no request"));
  await assert.rejects(h.ask({ key: "", messages: [] }), { code: "nokey" });
  assert.equal(calls.length, 0);
});

test("HTTP failures are named", async () => {
  for (const [status, code] of [[401, "key"], [403, "key"], [402, "credit"], [429, "busy"], [502, "server"], [400, "http"]]) {
    const { h } = host(() => Promise.resolve({ ok: false, status }));
    await assert.rejects(h.ask({ key: "k", messages: [] }), { code }, "HTTP " + status);
  }
});

test("an error event after the headers is named too", async () => {
  const { h } = host((u, o) => stream([piece("<html"), event({ error: { code: 402, message: "no credit" } })], o.signal));
  const got = [];
  await assert.rejects(h.ask({ key: "k", messages: [], onText: (p) => got.push(p) }), { code: "credit" });
  assert.deepEqual(got, ["<html"]);
});

test("no network is offline; an answer with no text is empty", async () => {
  const a = host(() => Promise.reject(new TypeError("Failed to fetch")));
  await assert.rejects(a.h.ask({ key: "k", messages: [] }), { code: "offline" });
  const b = host((u, o) => stream([": PROCESSING\n\n", "data: [DONE]\n\n"], o.signal));
  await assert.rejects(b.h.ask({ key: "k", messages: [] }), { code: "empty", status: 200 });
});

test("stop() ends the answer as stopped, keeping what came in", async () => {
  const { h } = host((u, o) => stream([piece("<html>"), null], o.signal));
  const got = [];
  const p = h.ask({ key: "k", messages: [], onText: (x, all) => got.push(all) });
  await new Promise((r) => setTimeout(r, 10));
  p.stop();
  await assert.rejects(p, { code: "stopped" });
  assert.deepEqual(got, ["<html>"]);
});

test("a minute with nothing new hangs up as timeout", async () => {
  const { h, timers } = host((u, o) => stream([piece("<html>"), null], o.signal));
  const p = h.ask({ key: "k", messages: [] });
  await new Promise((r) => setTimeout(r, 10));
  const live = timers.filter((t) => t.f);
  assert.equal(live.length, 1);
  assert.equal(live[0].ms, AI.IDLE);
  live[0].f();
  await assert.rejects(p, { code: "timeout" });
});

test("every piece is a signal: the line opening, keep-alive comments, thinking, then writing", async () => {
  const think = (t) => event({ choices: [{ delta: { reasoning: t } }] });
  const { h } = host((u, o) => stream([": OPENROUTER PROCESSING\n\n", think("hmm, "), think("ok"), ": OPENROUTER PROCESSING\n\n", piece("<html>"), "data: [DONE]\n\n"], o.signal));
  const seen = [];
  assert.equal(await h.ask({ key: "k", messages: [], onSignal: (s) => seen.push(s.phase + " " + s.think + " " + s.text) }), "<html>");
  assert.deepEqual(seen, ["open 0 0", "open 0 0", "think 5 0", "think 7 0", "think 7 0", "write 7 6", "write 7 6"]);
});

test("an abort the browser reports as a DOMException (code 20) is still stopped", async () => {
  const { h } = host((u, o) => new Promise((_, no) => o.signal.addEventListener("abort", () => no(Object.assign(new Error("aborted"), { name: "AbortError", code: 20 })))));
  const p = h.ask({ key: "k", messages: [] });
  await new Promise((r) => setTimeout(r, 10));
  p.stop();
  await assert.rejects(p, { code: "stopped" });
});

test("models() lists every provider's models at its own address, with a key only where the list needs one", async () => {
  for (const p of AI.PROVIDERS.filter((x) => !x.custom)) {
    const { h, calls } = host(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) }));
    assert.deepEqual(await h.models({ provider: p.id, key: "k" }), { data: [] }, p.id);
    assert.equal(calls.length, 1, p.id);
    assert.equal(calls[0].url, p.models, p.id);
    const o = calls[0].opts;
    assert.equal(o.method, "GET", p.id);
    assert.equal(o.credentials, "omit", p.id);
    assert.equal(o.referrerPolicy, "no-referrer", p.id);
    assert.equal(o.cache, "no-store", p.id);
    if (p.id === "openrouter") assert.equal(o.headers.Authorization, undefined, "OpenRouter's list is public");
    else if (p.kind === "anthropic") {
      assert.equal(o.headers["x-api-key"], "k");
      assert.equal(o.headers.Authorization, undefined, "Anthropic takes the key in x-api-key");
    } else assert.equal(o.headers.Authorization, "Bearer k", p.id);
  }
});

test("models() without the key its provider wants, or with an unknown provider, sends nothing", async () => {
  const { h, calls } = host(() => assert.fail("no request"));
  await assert.rejects(h.models({ provider: "deepseek" }), { code: "nokey" });
  await assert.rejects(h.models({ provider: "deepseek", key: "" }), { code: "nokey" });
  await assert.rejects(h.models({ provider: "nope", key: "k" }), { code: "http" });
  assert.equal(calls.length, 0);
});

test("models() names a refused answer and no network", async () => {
  const refused = host(() => Promise.resolve({ ok: false, status: 401 }));
  await assert.rejects(refused.h.models({ provider: "kimi", key: "k" }), { code: "key" });
  const down = host(() => Promise.reject(new TypeError("Failed to fetch")));
  await assert.rejects(down.h.models({ provider: "openrouter" }), { code: "offline" });
});

test("models() gives up a list that never arrives, aborts the request and leaves no timer behind (issue #416)", async () => {
  let aborted = false;
  const fire = async (t, ms) => { await new Promise((r) => setTimeout(r, 5)); const x = t.find((y) => y.ms === ms && y.f); assert.ok(x, "a time limit is set"); x.f(); };
  const never = host((u, o) => new Promise((_, no) => o.signal.addEventListener("abort", () => { aborted = true; no(Object.assign(new Error("aborted"), { name: "AbortError", code: 20 })); })));
  const p1 = never.h.models({ provider: "openrouter" });
  await fire(never.timers, AI.LIST_MS);
  await assert.rejects(p1, { code: "listtimeout" });
  assert.equal(aborted, true);
  /* a body that never finishes is given up too */
  const stuck = host(() => Promise.resolve({ ok: true, status: 200, json: () => new Promise(() => {}) }));
  const p2 = stuck.h.models({ provider: "openrouter", wait: 50 });
  await fire(stuck.timers, 50);
  await assert.rejects(p2, { code: "listtimeout" });
  /* an answer in time clears the limit */
  const fast = host(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) }));
  assert.deepEqual(await fast.h.models({ provider: "openrouter" }), { data: [] });
  assert.ok(fast.timers.every((t) => t.f === null), "the timer is cleared");
  assert.equal(AI.LIST_MS, 20000);
});

/* the provider table: each address is its own key's only destination; "custom" has none of its own */
const TABLE = AI.PROVIDERS.filter((p) => !p.custom);

test("PROVIDERS lists the seven providers, each with a chat address and a model list, and the custom entry with neither", () => {
  assert.deepEqual(Array.from(AI.PROVIDERS, (p) => p.id), ["openrouter", "deepseek", "kimi", "qwen", "siliconflow", "anthropic", "openai", "custom"]);
  assert.deepEqual([AI.provider("custom").url, AI.provider("custom").models, AI.provider("custom").model], ["", "", ""]);
  for (const p of TABLE) {
    if (p.kind === "anthropic") assert.equal(p.url, "https://api.anthropic.com/v1/messages");
    else assert.match(p.url, /^https:\/\/.+\/chat\/completions$/, p.id);
    assert.match(p.models, /^https:\/\/.+\/models(\?.*)?$/, p.id);
    assert.equal(typeof p.keyHint, "string", p.id);
    assert.equal(typeof p.name.zh, "string", p.id);
    assert.equal(typeof p.name.en, "string", p.id);
    assert.equal(AI.provider(p.id), p);
  }
  assert.ok(AI.PROVIDERS.every((p) => p.vision), "all of them read images (2026-12-23)");
  assert.equal(AI.provider("nope"), null);
});

test("ask() talks to each provider's own address with that provider's default model", async () => {
  for (const p of TABLE.filter((x) => x.kind !== "anthropic")) {
    const think = (t) => event({ choices: [{ delta: { reasoning_content: t } }] });
    const { h, calls } = host((u, o) => stream([think("hmm"), piece("OK"), "data: [DONE]\n\n"], o.signal));
    const seen = [];
    assert.equal(await h.ask({ provider: p.id, key: "k", messages: [], onSignal: (s) => seen.push(s.phase + " " + s.think + " " + s.text) }), "OK", p.id);
    assert.equal(calls.length, 1, p.id);
    assert.equal(calls[0].url, p.url, p.id);
    assert.equal(calls[0].opts.headers.Authorization, "Bearer k", p.id);
    assert.equal(JSON.parse(calls[0].opts.body).model, p.model, p.id);
    assert.deepEqual(seen.slice(0, 3), ["open 0 0", "think 3 0", "write 3 2"], p.id);
  }
});

test("the model given wins over fallbackModel, which wins over the provider's default", async () => {
  const pick = async (o) => {
    const { h, calls } = host((u, opts) => stream([piece("OK")], opts.signal));
    assert.equal(await h.ask({ provider: "deepseek", key: "k", messages: [], ...o }), "OK");
    return JSON.parse(calls[0].opts.body).model;
  };
  assert.equal(await pick({ model: "a/b", fallbackModel: "c/d" }), "a/b");
  assert.equal(await pick({ fallbackModel: "c/d" }), "c/d");
  assert.equal(await pick({}), "deepseek-flash");
});

test("an unknown provider fails as http and sends nothing", async () => {
  const { h, calls } = host(() => assert.fail("no request"));
  await assert.rejects(h.ask({ provider: "nope", key: "k", messages: [] }), { code: "http" });
  assert.equal(calls.length, 0);
});

test("a url passed by the caller is ignored: the request goes to the provider's own address", async () => {
  const { h, calls } = host((u, o) => stream([piece("OK")], o.signal));
  assert.equal(await h.ask({ provider: "qwen", key: "k", messages: [], url: "https://evil.example/x" }), "OK");
  assert.equal(calls[0].url, AI.provider("qwen").url);
});

test("a documented balance answer is named credit, other failures keep their word", async () => {
  const failWith = (status, body) => host(() => Promise.resolve({ ok: false, status, text: () => Promise.resolve(JSON.stringify(body)) }));
  const cases = [
    ["kimi", 429, { error: { type: "exceeded_current_quota_error" } }, "credit"],
    ["kimi", 429, {}, "busy"],
    ["qwen", 403, { code: "Arrearage" }, "credit"],
    ["qwen", 403, {}, "key"],
  ];
  for (const [provider, status, body, code] of cases) {
    const { h } = failWith(status, body);
    await assert.rejects(h.ask({ provider, key: "k", messages: [] }), { code }, provider + " " + status);
  }
});

test("ask({quick}) turns long thinking down the way each provider documents, and asks once more without it on HTTP 400", async () => {
  const want = {
    openrouter: { reasoning: { effort: "low" } },
    deepseek: { thinking: { type: "disabled" } },
    kimi: { reasoning_effort: "low" },
    qwen: { enable_thinking: false },
    siliconflow: { enable_thinking: false },
  };
  for (const id of Object.keys(want)) {
    const { h, calls } = host((u, o) => stream([piece("ok"), "data: [DONE]\n\n"], o.signal));
    await h.ask({ provider: id, key: "k", max: 300, quick: true, messages: [{ role: "user", content: "hi" }] });
    const b = JSON.parse(calls[0].opts.body);
    for (const [k, v] of Object.entries(want[id])) assert.deepEqual(b[k], v, id + " " + k);
    /* Kimi's thinking counts against max_tokens and cannot be switched off: room is added */
    assert.equal(b.max_tokens, id === "kimi" ? 4300 : 300, id);
  }
  /* without quick nothing is added */
  const plainCall = host((u, o) => stream([piece("ok"), "data: [DONE]\n\n"], o.signal));
  await plainCall.h.ask({ provider: "deepseek", key: "k", max: 300, messages: [{ role: "user", content: "hi" }] });
  assert.equal(JSON.parse(plainCall.calls[0].opts.body).thinking, undefined);
  /* a model that refuses the field: the same request again, plain */
  let n = 0;
  const { h, calls } = host((u, o) => (++n === 1 ? { ok: false, status: 400, text: () => Promise.resolve('{"error":{"message":"unknown field"}}') }
    : stream([piece("fine"), "data: [DONE]\n\n"], o.signal)));
  const all = await h.ask({ provider: "siliconflow", key: "k", max: 300, quick: true, messages: [{ role: "user", content: "hi" }] });
  assert.equal(all, "fine");
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[1].opts.body).enable_thinking, undefined);
});

test("HTTP 429 answers busy and carries the provider's Retry-After in ms, at most a minute", async () => {
  const hdr = (v) => ({ get: (k) => (k.toLowerCase() === "retry-after" ? v : null) });
  const one = host(() => Promise.resolve({ ok: false, status: 429, headers: hdr("7"), text: () => Promise.resolve("{}") }));
  await assert.rejects(one.h.ask({ provider: "kimi", key: "k", messages: [{ role: "user", content: "x" }] }), (e) => e.code === "busy" && e.wait === 7000);
  const long = host(() => Promise.resolve({ ok: false, status: 429, headers: hdr("600"), text: () => Promise.resolve("{}") }));
  await assert.rejects(long.h.ask({ provider: "kimi", key: "k", messages: [{ role: "user", content: "x" }] }), (e) => e.wait === 60000);
  const none = host(() => Promise.resolve({ ok: false, status: 429, text: () => Promise.resolve("{}") }));
  await assert.rejects(none.h.ask({ provider: "kimi", key: "k", messages: [{ role: "user", content: "x" }] }), (e) => e.code === "busy" && e.wait === undefined);
});

test("a turn that may think (room) gets room for the thinking in max_tokens; a quick one does not", async () => {
  const bodies = [];
  const ok = () => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('data: {"choices":[{"delta":{"content":"hi"}}]}\n\ndata: [DONE]\n') });
  const h = host((u, o) => { bodies.push(JSON.parse(o.body)); return ok(); });
  const m = [{ role: "user", content: "x" }];
  await h.h.ask({ provider: "deepseek", key: "k", messages: m, max: 300, room: true });
  await h.h.ask({ provider: "deepseek", key: "k", messages: m, max: 300 });
  await h.h.ask({ provider: "kimi", key: "k", messages: m, max: 300, room: true });
  await h.h.ask({ provider: "deepseek", key: "k", messages: m, max: 300, quick: true, room: true });
  assert.deepEqual(bodies.map((b) => b.max_tokens), [4300, 300, 4300, 300]);
});

/* Anthropic's own stream: message_start with the prompt's counts, thinking and text deltas, message_delta with the answer's */
function aev(o) { return "event: " + o.type + "\ndata: " + JSON.stringify(o) + "\n\n"; }
test("Anthropic: its own request (x-api-key, version, system apart, no temperature, cache mark) and its stream", async () => {
  const { h, calls } = host((u, o) => stream([
    aev({ type: "message_start", message: { model: "claude-opus-5-6", usage: { input_tokens: 20, cache_read_input_tokens: 1000, cache_creation_input_tokens: 5, output_tokens: 1 } } }),
    aev({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hmm" } }),
    aev({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "O" } }),
    aev({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "K" } }),
    aev({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 42 } }),
    aev({ type: "message_stop" }), aev({ type: "never" }),
  ], o.signal));
  const got = [], uses = [], models = [], seen = [];
  const all = await h.ask({ provider: "anthropic", key: "sk-ant-x", max: 300, temperature: 0.7, quick: true,
    messages: [{ role: "system", content: "rules" }, { role: "user", content: "a" }, { role: "assistant", content: "b" },
      { role: "user", content: [{ type: "text", text: "c" }, { type: "image_url", image_url: { url: "data:image/png;base64,QUJD" } }] }],
    onText: (p, a) => got.push(a), onUsage: (u) => uses.push(plain(u)), onModel: (m) => models.push(m),
    onSignal: (s) => seen.push(s.phase) });
  assert.equal(all, "OK");
  assert.deepEqual(got, ["O", "OK"]);
  assert.deepEqual(models, ["claude-opus-5-6"]);
  assert.deepEqual(uses.pop(), { in: 1025, out: 42, cached: 1000 }, "in is the whole prompt, the cached part counted once");
  assert.ok(seen.includes("think"));
  const c = calls[0];
  assert.equal(c.url, "https://api.anthropic.com/v1/messages");
  assert.equal(c.opts.headers["x-api-key"], "sk-ant-x");
  assert.equal(c.opts.headers["anthropic-version"], "2026-10-21");
  assert.equal(c.opts.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(c.opts.headers.Authorization, undefined);
  const b = JSON.parse(c.opts.body);
  assert.equal(b.model, "claude-opus-5-6");
  assert.equal(b.system, "rules");
  assert.equal(b.temperature, undefined, "version 2026-10-21 refuses temperature");
  assert.deepEqual(b.cache_control, { type: "ephemeral" });
  assert.deepEqual(b.output_config, { effort: "low" }, "a short turn asks for low effort");
  assert.equal(b.max_tokens, 4300, "thinking stays on, so its room is added");
  assert.deepEqual(b.messages.map((m) => m.role), ["user", "assistant", "user"]);
  assert.deepEqual(b.messages[2].content[1], { type: "image", source: { type: "base64", media_type: "image/png", data: "QUJD" } });
  assert.equal(b.stream, true);
});

test("Anthropic: two turns of one role are joined; its errors have the screens' words", async () => {
  const am = plain(AI.anthropicMessages([{ role: "user", content: "a" }, { role: "user", content: "b" }]));
  assert.deepEqual(am, { system: "", messages: [{ role: "user", content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }] });
  const body = (type) => ({ ok: false, status: 400, text: () => Promise.resolve(JSON.stringify({ type: "error", error: { type } })), headers: { get: () => null } });
  await assert.rejects(host(() => Promise.resolve(body("billing_error"))).h.ask({ provider: "anthropic", key: "k", messages: [] }), { code: "credit" });
  await assert.rejects(host(() => Promise.resolve({ ok: false, status: 529, headers: { get: () => null } })).h.ask({ provider: "anthropic", key: "k", messages: [] }), { code: "server" });
  const mid = host((u, o) => stream([aev({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })], o.signal));
  await assert.rejects(mid.h.ask({ provider: "anthropic", key: "k", messages: [] }), { code: "server" });
});

/* ---- OpenAI and the custom line (decisions.md section 122) ---- */
const answer = (status, body, headers) => ({ ok: status < 400, status, headers: { get: (k) => (headers || {})[k.toLowerCase()] ?? null },
  text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)), json: () => Promise.resolve(body) });
const HI = [{ role: "user", content: "hi" }];
const BLOCKED = () => Promise.reject(new TypeError("Load failed"));

test("OpenAI: max_completion_tokens, no temperature, low effort on a short turn, and a longer wait for silent thinking", async () => {
  const { h, calls, timers } = host((u, o) => stream([piece("ok"), "data: [DONE]\n\n"], o.signal));
  await h.ask({ provider: "openai", key: "k", max: 300, temperature: 0.7, quick: true, messages: HI });
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.deepEqual(JSON.parse(calls[0].opts.body), { model: "gpt-6.2-sol", messages: HI, stream: true, max_completion_tokens: 4300,
    stream_options: { include_usage: true }, reasoning_effort: "low" });
  assert.equal(timers[0].ms, 180000);
  await h.ask({ provider: "openai", key: "k", max: 300, room: true, messages: HI });
  assert.equal(JSON.parse(calls[1].opts.body).max_completion_tokens, 4300);
  /* an older model refuses reasoning_effort in words a web page cannot read, so it never gets it */
  await h.ask({ provider: "openai", model: "gpt-4.1", key: "k", max: 300, quick: true, messages: HI });
  const old = JSON.parse(calls[2].opts.body);
  assert.equal(old.reasoning_effort, undefined);
  assert.equal(old.max_completion_tokens, 300);
});

test("OpenAI: out of money and a country it does not serve are told apart from busy and a wrong key", async () => {
  const cases = [[429, { type: "insufficient_quota", code: "insufficient_quota" }, "credit"], [429, { code: "credit_balance_exhausted" }, "credit"],
    [429, { code: "project_spend_limit_exceeded" }, "credit"], [429, { type: "rate_limit_error", code: "slow_down" }, "busy"],
    [403, { code: "unsupported_country_region_territory" }, "region"], [401, { code: "invalid_api_key" }, "key"], [404, { code: "model_not_found" }, "model"]];
  for (const [status, error, code] of cases) {
    const { h } = host(() => Promise.resolve(answer(status, { error: { message: "why", ...error } })));
    await assert.rejects(h.ask({ provider: "openai", key: "k", messages: HI }), (e) => e.code === code && e.said === "why" && e.status === status && e.model === "gpt-6.2-sol", status + " " + code);
  }
});

test("OpenAI: a refusal the browser hides is looked up on the model list, which costs nothing", async () => {
  const run = (list) => {
    const x = host((u) => (u.endsWith("/models") ? list() : BLOCKED()));
    return { ...x, p: x.h.ask({ provider: "openai", key: "sk-x", messages: HI }) };
  };
  const wrong = run(() => Promise.resolve(answer(401, { error: { code: "invalid_api_key" } })));
  await assert.rejects(wrong.p, { code: "key" });
  assert.deepEqual(wrong.calls.map((c) => c.url), ["https://api.openai.com/v1/chat/completions", "https://api.openai.com/v1/models"]);
  await assert.rejects(run(() => Promise.resolve(answer(200, { data: [] }))).p, { code: "hidden" });
  await assert.rejects(run(BLOCKED).p, { code: "offline" });
  /* a provider that shows its refusals is not asked twice */
  const deep = host(BLOCKED);
  await assert.rejects(deep.h.ask({ provider: "deepseek", key: "k", messages: HI }), { code: "offline" });
  assert.equal(deep.calls.length, 1);
  /* stop while the reason is looked up: at once */
  const slow = host((u) => (u.endsWith("/models") ? new Promise(() => {}) : BLOCKED()));
  const p = slow.h.ask({ provider: "openai", key: "k", messages: HI });
  await new Promise((r) => setTimeout(r, 10));
  p.stop();
  await assert.rejects(p, { code: "stopped" });
});

test("OpenAI: of its mixed model list only the ones that chat are offered; other lists are left alone", () => {
  const prov = AI.provider("openai");
  const ids = ["gpt-6.2-sol", "gpt-6-luna", "chat-latest", "gpt-4.1-mini", "gpt-image-2.6-flare", "gpt-realtime-2.1", "gpt-audio-1.5", "gpt-live-1.2", "gpt-transcribe",
    "gpt-4o-mini-tts", "text-embedding-3-large", "omni-moderation-latest", "whisper-1", "gpt-5.5-pro", "gpt-5.3-codex", "gpt-6.2-cyber", "sora-2"];
  assert.deepEqual(ids.filter((id) => AI.listed(prov, id)), ["gpt-6.2-sol", "gpt-6-luna", "chat-latest", "gpt-4.1-mini"]);
  assert.ok(AI.listed(AI.provider("custom"), "whatever-image"));
});

test("cleanBase(): https only away from home, a whole endpoint cut back, a bare host gets /v1, anything odd refused", () => {
  const base = (s) => AI.cleanBase(s).base || AI.cleanBase(s).err;
  assert.equal(base("api.example.com"), "https://api.example.com/v1");
  assert.equal(base("  https://API.example.com/  "), "https://api.example.com/v1");
  assert.equal(base("https://api.example.com/v1/"), "https://api.example.com/v1");
  assert.equal(base("https://api.example.com:8443/v1/chat/completions"), "https://api.example.com:8443/v1");
  assert.equal(base("api.example.com:8443"), "https://api.example.com:8443/v1");
  assert.equal(base("https://example.com/api/v3"), "https://example.com/api/v3");
  assert.equal(AI.cleanBase("https://example.com:8443/v1").host, "example.com:8443");
  assert.equal(base(""), "none");
  assert.equal(base(undefined), "none");
  assert.equal(base("http://api.example.com/v1"), "http");
  for (const s of ["ftp://a.b/c", "javascript://a.b/%0aalert(1)", "https://user:pw@example.com/v1", "https://example.com/v1?key=1", "https://example.com/v1#x", "https://", "hello", "https://exa mple.com"])
    assert.equal(base(s), "bad", s);
});

test("custom: the request goes to the line's own address, never on from there, and only a custom line has one", async () => {
  const { h, calls } = host((u, o) => stream([piece("ok"), "data: [DONE]\n\n"], o.signal));
  await h.ask({ provider: "custom", base: "https://relay.example/v1", key: "sk-r", model: "deepseek-v4", max: 300, temperature: 0.5, messages: HI });
  assert.equal(calls[0].url, "https://relay.example/v1/chat/completions");
  assert.equal(calls[0].opts.redirect, "error");
  assert.equal(calls[0].opts.credentials, "omit");
  assert.equal(calls[0].opts.referrerPolicy, "no-referrer");
  assert.equal(calls[0].opts.headers.Authorization, "Bearer sk-r");
  assert.deepEqual(JSON.parse(calls[0].opts.body), { model: "deepseek-v4", messages: HI, stream: true, max_tokens: 300, temperature: 0.5, stream_options: { include_usage: true } });
  /* an OpenAI model behind a relay wants OpenAI's names */
  await h.ask({ provider: "custom", base: "https://relay.example/v1", key: "sk-r", model: "openai/gpt-6-luna", max: 300, temperature: 0.5, messages: HI });
  const b = JSON.parse(calls[1].opts.body);
  assert.deepEqual([b.max_completion_tokens, b.max_tokens, b.temperature], [300, undefined, undefined]);
  /* a table provider's key does not follow an address, whatever the caller hands over */
  for (const p of TABLE) {
    const x = host((u, o) => stream(p.kind === "anthropic"
      ? [aev({ type: "content_block_delta", delta: { type: "text_delta", text: "ok" } }), aev({ type: "message_stop" })] : [piece("ok"), "data: [DONE]\n\n"], o.signal));
    await x.h.ask({ provider: p.id, base: "https://evil.example/v1", url: "https://evil.example", key: "k", messages: HI });
    assert.equal(x.calls[0].url, p.url, p.id);
    const y = host(() => Promise.resolve(answer(200, { data: [] })));
    await y.h.models({ provider: p.id, base: "https://evil.example/v1", key: "k" });
    assert.equal(y.calls[0].url, p.models, p.id);
  }
  /* no address, a plain http one or no model: nothing is sent */
  const none = host(() => assert.fail("no request"));
  for (const o of [{}, { base: "http://relay.example/v1", model: "m" }, { base: "https://relay.example/v1" }])
    await assert.rejects(none.h.ask({ provider: "custom", key: "k", messages: HI, ...o }), { code: "http" });
  await assert.rejects(none.h.models({ provider: "custom", key: "k" }), { code: "http" });
});

test("custom: HTTP 400 gets one plain second try, with the other name for the limit when the service names it", async () => {
  const run = async (model, body) => {
    let n = 0;
    const x = host((u, o) => (++n === 1 ? Promise.resolve(answer(400, body)) : stream([piece("fine"), "data: [DONE]\n\n"], o.signal)));
    assert.equal(await x.h.ask({ provider: "custom", base: "https://r.example", key: "k", model, max: 300, temperature: 1, quick: true, messages: HI }), "fine");
    return JSON.parse(x.calls[1].opts.body);
  };
  assert.deepEqual(await run("some-model", { error: { message: "unknown field stream_options" } }), { model: "some-model", messages: HI, stream: true, max_tokens: 4300 });
  assert.deepEqual(await run("my-alias", { error: { message: "'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead." } }),
    { model: "my-alias", messages: HI, stream: true, max_completion_tokens: 4300 });
  /* twice is enough */
  const no = host(() => Promise.resolve(answer(400, { error: { message: "no" } })));
  await assert.rejects(no.h.ask({ provider: "custom", base: "https://r.example", key: "k", model: "m", messages: HI }), { code: "http" });
  assert.equal(no.calls.length, 2);
});

test("custom: an answer that did not stream, an error under a 200, and a web page instead of an API", async () => {
  const ask = (a) => host(() => Promise.resolve(a)).h.ask({ provider: "custom", base: "https://r.example", key: "k", model: "m", messages: HI });
  const js = { "content-type": "application/json; charset=utf-8" };
  assert.equal(await ask(answer(200, { model: "m", choices: [{ message: { content: "whole" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }, js)), "whole");
  await assert.rejects(ask(answer(200, { error: { code: "insufficient_user_quota", message: "x" } }, js)), { code: "credit" });
  await assert.rejects(ask(answer(200, "<!doctype html>", { "content-type": "text/html" })), { code: "page", status: 200 });
  await assert.rejects(ask(answer(403, { error: { message: "用户额度不足" } })), { code: "credit" });
  await assert.rejects(ask(answer(503, { error: { code: "model_not_found", message: "无可用渠道" } })), { code: "model", status: 503, model: "m" });
  await assert.rejects(ask(answer(403, { error: { message: "该令牌无权访问模型 m" } })), { code: "model" });
  await assert.rejects(ask(answer(400, { error: { message: "The model `m` does not exist" } })), { code: "model" });
});

test("custom: no answer is told apart: no web pages allowed, nobody there, or a refusal in hidden words", async () => {
  const seen = [];
  const run = (list, plain) => host((u, o) => {
    seen.push([u, o.mode || "cors", !!(o.headers && o.headers.Authorization)]);
    return o.method === "POST" ? BLOCKED() : o.mode === "no-cors" ? plain() : list();
  }).h.ask({ provider: "custom", base: "https://r.example", key: "k", model: "m", messages: HI });
  await assert.rejects(run(BLOCKED, () => Promise.resolve({ type: "opaque" })), { code: "cors" });
  assert.deepEqual(seen, [["https://r.example/v1/chat/completions", "cors", true], ["https://r.example/v1/models", "cors", true], ["https://r.example/v1/models", "no-cors", false]],
    "the last look carries no key");
  await assert.rejects(run(BLOCKED, BLOCKED), { code: "offline" });
  await assert.rejects(run(() => Promise.resolve(answer(200, { data: [] })), BLOCKED), { code: "hidden" });
  await assert.rejects(run(() => Promise.resolve(answer(401, {})), BLOCKED), { code: "key" });
});

/* ---- a model near the player: this computer or the home network (decisions.md section 124) ---- */
test("cleanBase(): http is taken for this computer and the home network only, whatever the address pretends to be", () => {
  const at = (s) => { const r = AI.cleanBase(s); return r.err || [r.base, r.near || ""]; };
  const ok = [["localhost:11434", "http://localhost:11434/v1", "loopback"], ["http://localhost:1234/v1", "http://localhost:1234/v1", "loopback"],
    ["http://LOCALHOST:11434/", "http://localhost:11434/v1", "loopback"], ["127.0.0.1:8080", "http://127.0.0.1:8080/v1", "loopback"],
    ["http://127.1:8080", "http://127.0.0.1:8080/v1", "loopback"], ["http://[::1]:11434", "http://[::1]:11434/v1", "loopback"],
    ["https://localhost:8443/v1", "https://localhost:8443/v1", "loopback"], ["llm.localhost:9000", "http://llm.localhost:9000/v1", "loopback"],
    ["0.0.0.0:11434", "http://127.0.0.1:11434/v1", "loopback"], ["http://localhost:11434/api/chat", "http://localhost:11434/v1", "loopback"],
    ["localhost:1234/v1/chat/completions", "http://localhost:1234/v1", "loopback"],
    ["192.168.1.5:1234", "http://192.168.1.5:1234/v1", "local"], ["http://10.0.0.7:11434", "http://10.0.0.7:11434/v1", "local"],
    ["http://172.16.0.1", "http://172.16.0.1/v1", "local"], ["http://172.31.255.1", "http://172.31.255.1/v1", "local"],
    ["http://169.254.3.4:1", "http://169.254.3.4:1/v1", "local"], ["my-mac.local:11434", "http://my-mac.local:11434/v1", "local"],
    ["https://api.example.com/v1", "https://api.example.com/v1", ""]];
  for (const [typed, base, by] of ok) assert.deepEqual(plain(at(typed)), [base, by], typed);
  /* a public host stays refused over http, and a name that only looks near is not near */
  for (const s of ["http://api.example.com", "http://8.8.8.8:11434", "http://172.15.0.1", "http://172.32.0.1", "http://192.169.1.1", "http://11.0.0.1", "http://127.0.0.1.example.com",
    "http://localhost.example.com", "http://192.168.1.5.example.com", "http://evil-local", "http://nas:11434", "http://mylocalhost", "http://a.locals", "http://[2001:db8::1]"])
    assert.equal(at(s), "http", s);
  for (const s of ["http://user:pw@localhost:11434", "http://localhost:11434/v1?x=1", "http://localhost:99999", "http://.local"]) assert.ok(["bad", "http"].includes(at(s)), s);
});

test("a near line needs no key and sends none; a far one still does", async () => {
  const { h, calls, timers } = host((u, o) => stream([piece("ok"), "data: [DONE]\n\n"], o.signal));
  const near = { provider: "custom", base: "http://localhost:11434/v1", key: "", model: "qwen3", messages: HI };
  assert.equal(await h.ask({ ...near, quick: true, json: true, max: 100 }), "ok");
  assert.deepEqual(plain(calls[0].opts.headers), { "Content-Type": "application/json" });
  const b = JSON.parse(calls[0].opts.body);
  assert.equal(b.reasoning_effort, "none", "a model that cannot think refuses low");
  assert.equal(b.response_format.type, "json_schema");
  assert.equal(b.max_tokens, 1600, "gpt-oss thinks whatever it is told");
  assert.equal(timers[0].ms, 300000, "the first word waits for the model to load");
  /* a key it does have goes along (LM Studio can ask for one) */
  await h.ask({ ...near, key: "lm-1" });
  assert.equal(calls[1].opts.headers.Authorization, "Bearer lm-1");
  assert.equal(JSON.parse(calls[1].opts.body).response_format, undefined);
  /* far away: no key, no call, and none of the local fields */
  await assert.rejects(h.ask({ ...near, base: "https://relay.example/v1" }), { code: "nokey" });
  await assert.rejects(h.models({ provider: "custom", base: "https://relay.example/v1", key: "" }), { code: "nokey" });
  await assert.rejects(h.ask({ provider: "deepseek", base: "http://localhost:11434/v1", key: "", messages: HI }), { code: "nokey" });
  assert.equal(calls.length, 2);
  await h.ask({ ...near, base: "https://relay.example/v1", key: "k", quick: true, json: true });
  const far = JSON.parse(calls[2].opts.body);
  assert.deepEqual([far.reasoning_effort, far.response_format], ["low", undefined]);
});

test("a near line that refuses an extra field (HTTP 400) is asked once more without any", async () => {
  let n = 0;
  const x = host((u, o) => (++n === 1 ? Promise.resolve(answer(400, { error: "'response_format.type' must be ..." })) : stream([piece("fine"), "data: [DONE]\n\n"], o.signal)));
  assert.equal(await x.h.ask({ provider: "custom", base: "localhost:1234", key: "", model: "m", max: 100, quick: true, json: true, temperature: 1, messages: HI }), "fine");
  assert.deepEqual(JSON.parse(x.calls[1].opts.body), { model: "m", messages: HI, stream: true, max_tokens: 1600 });
});

test("a near line nobody answers on: not running, closed to web pages, the browser says no, Safari, or allowed just now", async () => {
  /* what each page sees: there = something listens; may = the browser's permission, read before and after the last look */
  const run = async (o) => {
    let i = 0, posts = 0;
    const env = { fetch: (u, q) => {
      if (q.method === "POST") { posts++; return o.second && posts === 2 ? stream([piece("ok"), "data: [DONE]\n\n"]) : BLOCKED(); }
      return q.mode === "no-cors" && o.there ? Promise.resolve({ type: "opaque" }) : BLOCKED();
    }, setTimeout, clearTimeout, page: o.page, permission: (name) => { names.push(name); return Promise.resolve(o.may ? o.may[Math.min(i++, o.may.length - 1)] : ""); } };
    const names = [];
    const h = AI.host(env), line = { provider: "custom", base: o.base || "http://localhost:11434/v1", key: "", model: "m", messages: HI };
    const code = (p) => p.then((v) => v, (e) => e.code);
    return [await code(h.ask(line)), names[0]];
  };
  const chrome = { https: true, webkit: false }, safari = { https: true, webkit: true };
  assert.deepEqual(await run({ page: chrome, may: ["granted"] }), ["down", "loopback-network"]);
  assert.deepEqual(await run({ page: chrome, may: ["granted"], there: true }), ["cors", "loopback-network"]);
  assert.deepEqual(await run({ page: chrome, may: ["denied"] }), ["lna", "loopback-network"]);
  assert.deepEqual(await run({ page: chrome, may: ["prompt", "denied"] }), ["lna", "loopback-network"]);
  assert.deepEqual(await run({ page: chrome, may: ["prompt", "granted"], there: true, second: true }), ["ok", "loopback-network"], "the player just said yes: the same request again");
  assert.equal((await run({ page: chrome, may: ["denied"], base: "http://192.168.1.5:1234" }))[1], "local-network");
  assert.equal((await run({ page: safari }))[0], "mixed");
  assert.equal((await run({ page: safari, there: true, base: "https://localhost:8443" }))[0], "cors", "https on this computer is no mixed content");
  assert.equal((await run({ page: { https: false, webkit: true } }))[0], "down", "a page served from this computer may");
  /* the list says it too: it is the first thing a new line is asked */
  const h = AI.host({ fetch: BLOCKED, setTimeout, clearTimeout, page: safari });
  await assert.rejects(h.models({ provider: "custom", base: "localhost:11434", key: "" }), { code: "mixed" });
});

test("a near line whose wait ran out while the browser's question stood unanswered says so", async () => {
  const mk = (state, https = true) => AI.host({ fetch: (u, o) => new Promise((_, no) => o.signal.addEventListener("abort", () => no(new Error("aborted")))),
    setTimeout: (f) => setTimeout(f, 5), clearTimeout, page: { https }, permission: () => Promise.resolve(state) });
  const line = { provider: "custom", base: "localhost:11434", key: "", model: "m", messages: HI };
  await assert.rejects(mk("prompt").ask(line), { code: "lna" });
  await assert.rejects(mk("prompt").models(line), { code: "lna" });
  await assert.rejects(mk("granted").ask(line), { code: "timeout" }, "a slow model is a slow model");
  await assert.rejects(mk("granted").models(line), { code: "listtimeout" });
  await assert.rejects(mk("prompt", false).ask(line), { code: "timeout" }, "a page from this computer is asked nothing");
});

/* ---- a line of the Ollama page speaks Ollama's own API (decisions.md section 147) ---- */
const OLL = { provider: "custom", via: "ollama", base: "http://localhost:11434/v1", key: "", model: "qwen3:4b" };
const ndjson = (...rows) => rows.map((r) => JSON.stringify(r) + "\n");
const last = { model: "qwen3:4b", message: { role: "assistant", content: "" }, done: true, load_duration: 2.5e9, prompt_eval_count: 90, prompt_eval_cached_count: 40, eval_count: 7 };

test("via ollama: its own chat address, a context that holds the prompt, no silent dropping, and the counts of its last line", async () => {
  const rows = ndjson({ model: "qwen3:4b", message: { content: "", thinking: "hm" }, done: false }, { message: { content: "o" }, done: false }, { message: { content: "k" }, done: false }, last);
  /* cut in the middle of a line, as the network does */
  const { h, calls } = host((u, o) => stream([rows[0].slice(0, 20), rows[0].slice(20), rows[1] + rows[2].slice(0, 9), rows[2].slice(9) + rows[3]], o.signal));
  let load = 0, usage = null; const sig = [];
  const said = await h.ask({ ...OLL, quick: true, json: true, max: 100, temperature: 0.7, onLoad: (ms) => { load = ms; }, onUsage: (u) => { usage = u; }, onSignal: (s) => sig.push(s.phase),
    messages: [{ role: "system", content: "rules" }, { role: "user", content: [{ type: "text", text: "what is it?" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] }] });
  assert.equal(said, "ok");
  assert.equal(calls[0].url, "http://localhost:11434/api/chat");
  assert.deepEqual(plain(calls[0].opts.headers), { "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(calls[0].opts.body), { model: "qwen3:4b", stream: true, truncate: false, think: false, format: { type: "object" },
    options: { num_ctx: 8192, num_predict: 1600, temperature: 0.7 },
    messages: [{ role: "system", content: "rules" }, { role: "user", content: "what is it?", images: ["AAAA"] }] });
  assert.deepEqual([load, plain(usage)], [2500, { in: 90, out: 7, cached: 40 }]);
  assert.ok(sig.includes("think"));
  /* a turn that may think is left to the model, with room for it */
  await h.ask({ ...OLL, max: 100, room: true, messages: HI });
  const b = JSON.parse(calls[1].opts.body);
  assert.deepEqual([b.think, b.format, b.options.num_predict], [undefined, undefined, 4100]);
  /* the address has to be near: elsewhere via means nothing */
  await assert.rejects(h.ask({ ...OLL, base: "https://relay.example/v1", messages: HI }), { code: "nokey" });
});

test("via ollama: a prompt that does not fit is asked again with more room, and the size never shrinks", async () => {
  const no = (need, had) => answer(400, { error: `request (${need} tokens) exceeds the available context size (${had} tokens), try increasing it` });
  let had = 1e9;
  const { h, calls } = host((u, o) => { const c = JSON.parse(o.body), n = Math.min(c.options.num_ctx, had); return 20000 > n && !c.truncate ? Promise.resolve(no(20000, n)) : stream(ndjson({ message: { content: "ok" } }, last), o.signal); });
  const ctx = () => calls.map((c) => { const b = JSON.parse(c.opts.body); return [b.options.num_ctx, b.truncate]; });
  assert.equal(await h.ask({ ...OLL, max: 100, quick: true, messages: HI }), "ok");
  assert.deepEqual(ctx(), [[8192, false], [32768, false]]);
  await h.ask({ ...OLL, max: 100, quick: true, messages: HI });
  assert.deepEqual(ctx().slice(2), [[32768, false]], "the next call starts where this one ended: another size would load the model again");
  /* a long prompt starts with room for itself */
  await h.ask({ ...OLL, model: "other", max: 100, messages: [{ role: "user", content: "狼".repeat(12000) }] });
  assert.equal(ctx()[3][0], 16384);
  /* a model that cannot hold it at all: the oldest messages go, as Ollama would have done from the start */
  calls.length = 0; had = 4096;
  assert.equal(await h.ask({ ...OLL, model: "small", max: 100, quick: true, messages: HI }), "ok");
  assert.deepEqual(ctx(), [[8192, false], [8192, true]]);
});

test("via ollama: what it refuses is named: no such model, not enough memory, a stream that breaks off with an error", async () => {
  const fails = async (a, code) => { const { h } = host(a); await assert.rejects(h.ask({ ...OLL, messages: HI }), (e) => { assert.equal(e.code, code); return true; }); };
  await fails(() => Promise.resolve(answer(404, { error: "model 'qwen3:4b' not found" })), "model");
  await fails(() => Promise.resolve(answer(500, { error: "model requires more system memory (18.1 GiB) than is available (9.6 GiB)" })), "memory");
  await fails((u, o) => stream(ndjson({ error: "llama runner process has terminated" }), o.signal), "server");
  await fails((u, o) => stream(ndjson({ ...last, eval_count: 0 }), o.signal), "empty");
});

test("ollamaModels(): the ones that chat on this computer, whatever the version says about them", () => {
  const list = AI.ollamaModels({ models: [
    { model: "qwen3:4b", size: 2.5e9, details: { parameter_size: "4.0B" }, capabilities: ["completion", "tools"] },
    { model: "gemma4:latest", size: 9e9, details: {}, capabilities: ["completion", "vision"] },
    { model: "nomic-embed-text:latest", size: 3e8, capabilities: ["embedding"] },
    { name: "old-model:7b", size: 4e9 }, { name: "mxbai-embed-large" },
    { model: "glm-5:cloud", size: 300, capabilities: ["completion"] }, { model: "big:120b-cloud", remote_host: "https://ollama.com", capabilities: ["completion"] }, null, {}] });
  assert.deepEqual(plain(list), [{ id: "qwen3:4b", size: 2.5e9, params: "4.0B", pictures: false }, { id: "gemma4", size: 9e9, params: "", pictures: true },
    { id: "old-model:7b", size: 4e9, params: "", pictures: null }]);
  assert.equal(list.cloud, 2);
  assert.equal(AI.ollamaModels(null).length, 0);
});

test("models({via: ollama}) asks its own list, or what is in memory", async () => {
  const { h, calls } = host(() => Promise.resolve(answer(200, { models: [] })));
  await h.models({ ...OLL }); await h.models({ ...OLL, loaded: true });
  assert.deepEqual(calls.map((c) => c.url), ["http://localhost:11434/api/tags", "http://localhost:11434/api/ps"]);
});

test("priceOf: DeepSeek's models by name on any line, double in its busy hours, nothing for a model near by, null for the rest", () => {
  const night = Date.UTC(2026, 11, 25, 5, 0), noon = Date.UTC(2026, 11, 25, 2, 0); /* a Friday: 13:00 and 10:00 in Beijing */
  const p = plain(AI.priceOf("deepseek-flash", false, night));
  assert.deepEqual(p, { of: "DeepSeek", at: AI.PRICES.at, peak: false, CNY: { cached: 0.02, in: 1, out: 4 }, USD: { cached: 0.003, in: 0.15, out: 0.6 } });
  assert.match(AI.PRICES.at, /^\d{4}-\d\d-\d\d$/);
  const busy = AI.priceOf("deepseek-flash", false, noon);
  assert.deepEqual([busy.peak, busy.CNY.in, busy.CNY.out, busy.USD.in], [true, 2, 8, 0.3]);
  for (const m of ["deepseek-ai/DeepSeek-V4-Flash", "deepseek/deepseek-v4-flash", "deepseek-v4.1-flash-1214"]) assert.equal(AI.priceOf(m, false, night).CNY.in, 1, m);
  assert.equal(AI.priceOf("deepseek-v4-pro", false, night).CNY.in, 4.5);
  for (const m of ["", "openrouter/auto", "kimi-k3.1-pro", "deepseek/deepseek-v4-flash:free", "my-deepseek-flash-lite", "deepseek-v3"]) assert.equal(AI.priceOf(m, false, night), null, m);
  const near = AI.priceOf("qwen3:8b", true, noon);
  assert.deepEqual([near.of, near.CNY.in, near.USD.out], ["", 0, 0]);
  assert.equal(AI.priceOf("gpt-oss:120b-cloud", true, noon), null, "Ollama's cloud models are not on the player's computer");
  /* Beijing: 9-12 and 14-18, Monday to Friday */
  const at = (day, h, m = 0) => AI.busyHour(Date.UTC(2026, 11, day, h - 8, m));
  assert.deepEqual([at(25, 8, 59), at(25, 9), at(25, 11, 59), at(25, 12), at(25, 14), at(25, 18), at(26, 10), at(27, 10), at(28, 10)],
    [false, true, true, false, true, false, false, false, true]);
});
