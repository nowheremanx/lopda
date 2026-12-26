// runtime/ailines.js: the AI lines' state (decisions.md section 61). The upgrade from the single OpenRouter key (v:1)
// must never lose the key; a newer document is not read; ids are never reused; the line a program gets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const AI = runScript("runtime/ai.js", { TextDecoder, AbortController, URL }).LopdaAI;
const L = runScript("runtime/ailines.js", {}).LopdaAiLines;
const P = AI.PROVIDERS;
const plain = (x) => JSON.parse(JSON.stringify(x));

test("a v1 document with a key becomes line l1 on OpenRouter, the default, with the score model as its vision model", () => {
  const st = L.load({ v: 1, key: "sk-or-abcd", model: "a/b", scoreModel: "x/vision" });
  assert.equal(st.lines.length, 1);
  assert.deepEqual(plain(st.lines[0]), { id: "l1", provider: "openrouter", n: 1, key: "sk-or-abcd", model: "a/b", visionModel: "x/vision", on: true, added: 0 });
  assert.equal(st.def, "l1");
  assert.equal(st.next, 2);
  assert.deepEqual(plain(st.use), {});
  assert.equal(L.modelFor(st, "score", st.lines[0], P, "dflt"), "x/vision");
  const doc = L.toDoc(st);
  assert.equal(doc.v, 2);
  /* the mirror fields: an older runtime still finds its key */
  assert.equal(doc.key, "sk-or-abcd");
  assert.equal(doc.model, "a/b");
  assert.equal(doc.scoreModel, "x/vision");
  /* reading the written document again gives the same state: the upgrade is idempotent */
  assert.deepEqual(plain(L.load(doc)), plain(st));
  assert.deepEqual(plain(L.toDoc(L.load(doc))), plain(doc));
});

test("a v1 document with only a score model makes no line and keeps the choice", () => {
  const st = L.load({ v: 1, key: "", model: "", scoreModel: "x/vision" });
  assert.equal(st.lines.length, 0);
  assert.equal(st.def, "");
  assert.deepEqual(plain(st.use), { score: { line: "", model: "x/vision" } });
  /* adding an OpenRouter line later picks the choice up */
  const l = L.add(st, "openrouter", "sk-or-1", "", 5);
  assert.equal(L.modelFor(st, "score", L.pick(st, "score", P), P, "dflt"), "x/vision");
  assert.equal(L.toDoc(st).scoreModel, "x/vision");
  assert.equal(l.visionModel, "x/vision");
  assert.deepEqual(plain(st.use), {});
  assert.equal(st.def, l.id);
});

test("a v2 document from before the vision field moves use.score.model onto its OpenRouter line", () => {
  const doc = { v: 2, next: 3, def: "l1", use: { score: { line: "l2", model: "x/see" }, pet: { line: "l1", model: "" } },
    lines: [{ id: "l1", provider: "deepseek", n: 1, key: "kd", model: "", on: true, added: 1 },
      { id: "l2", provider: "openrouter", n: 1, key: "ko", model: "", on: true, added: 2 }] };
  const st = L.load(doc);
  assert.equal(st.lines[1].visionModel, "x/see");
  assert.deepEqual(plain(st.use), { score: { line: "l2", model: "" }, pet: { line: "l1", model: "" } });
  assert.equal(st.lines[1].key, "ko");
  /* idempotent */
  assert.deepEqual(plain(L.load(L.toDoc(st))), plain(st));
});

test("vision models: the line's own, else the provider's; edit leaves it alone unless given", () => {
  const st = L.load(null);
  const k = L.add(st, "kimi", "kk", "", 1, "kimi-other");
  assert.equal(L.modelFor(st, "score", k, P, "dflt"), "kimi-other");
  assert.equal(L.modelFor(st, "studio", k, P, "dflt"), "");
  L.edit(st, k.id, "", "text-model");
  assert.equal(k.visionModel, "kimi-other");
  assert.equal(k.key, "kk");
  L.edit(st, k.id, "", "text-model", "");
  assert.equal(L.modelFor(st, "score", k, P, "dflt"), "kimi-k3.1-pro");
  assert.equal(L.modelFor(st, "scripts", k, P, "dflt"), "text-model");
});

test("no document, null, garbage: an empty state, nothing thrown", () => {
  for (const d of [null, undefined, "x", 5, [], { v: "?" }, { v: 2, lines: "no" }, { lines: [null, 3, { id: 1 }, { id: "l9" }] }]) {
    const st = L.load(d);
    assert.equal(st.lines.length, 0, JSON.stringify(d));
    assert.equal(st.newer, false);
  }
});

test("a document from a newer Lo-PDA is not read", () => {
  const st = L.load({ v: 3, lines: [{ id: "l1", provider: "deepseek", key: "k" }] });
  assert.equal(st.newer, true);
  assert.equal(st.lines.length, 0);
});

test("a v2 document keeps every line, even one whose provider this runtime does not know, and its extra fields", () => {
  const doc = { v: 2, next: 7, def: "l3", use: { scripts: { line: "l6", model: "" } },
    lines: [{ id: "l3", provider: "deepseek", n: 1, key: "sk-d", model: "", on: true, added: 1, last: { ok: true, at: 2 } },
      { id: "l6", provider: "future-ai", n: 1, key: "sk-f", model: "m", on: true, added: 3, colour: "red" }] };
  const st = L.load(doc);
  assert.equal(st.lines.length, 2);
  assert.equal(st.lines[1].colour, "red");
  assert.equal(st.next, 7);
  /* the unknown line is not usable: scripts falls back to the default */
  assert.equal(L.pick(st, "scripts", P).id, "l3");
  const back = L.toDoc(st);
  assert.deepEqual(plain(back.lines.map((l) => l.id)), ["l3", "l6"]);
  assert.equal(back.key, "");  /* no OpenRouter line: empty mirror */
});

test("next never goes below the highest id, so an id is never reused", () => {
  const st = L.load({ v: 2, next: 1, lines: [{ id: "l4", provider: "kimi", key: "k" }] });
  assert.equal(st.next, 5);
  L.remove(st, "l4");
  assert.equal(L.add(st, "kimi", "k2").id, "l5");
});

test("names: the second key of one provider is \"DeepSeek 2\", fixed when added", () => {
  const st = L.load(null);
  const a = L.add(st, "deepseek", "k1"), b = L.add(st, "deepseek", "k2"), q = L.add(st, "qwen", "k3");
  assert.deepEqual(plain([a, b, q].map((l) => L.name(l, P, "zh"))), ["DeepSeek", "DeepSeek 2", "通义千问"]);
  assert.equal(L.name(q, P, "en"), "Qwen");
  L.remove(st, a.id);
  assert.equal(L.name(b, P, "en"), "DeepSeek 2");
  assert.equal(L.name(L.add(st, "deepseek", "k4"), P, "en"), "DeepSeek 3");
});

test("the first line is the default; turning it off or deleting it moves the default to the first line that is on", () => {
  const st = L.load(null);
  const a = L.add(st, "deepseek", "k1"), b = L.add(st, "kimi", "k2");
  assert.equal(st.def, a.id);
  L.setOn(st, a.id, false);
  assert.equal(st.def, b.id);
  assert.equal(a.key, "k1", "off keeps the key");
  L.setOn(st, b.id, false);
  assert.equal(st.def, "");
  assert.equal(L.pick(st, "scripts", P), null);
  L.setOn(st, a.id, true);
  assert.equal(st.def, a.id);
  L.remove(st, a.id);
  assert.equal(st.def, "");
  assert.equal(st.lines.length, 1);
});

/* every provider in the table reads images today (2026-11-21); the rule is tested with one that cannot */
const BLIND = P.map((p) => (p.id === "deepseek" ? { ...p, vision: false, visionModel: "" } : p));

test("pick: a program's own line, else the default; score needs a line that can see", () => {
  const P = BLIND;
  const st = L.load(null);
  const d = L.add(st, "deepseek", "kd"), o = L.add(st, "openrouter", "ko"), k = L.add(st, "kimi", "kk");
  assert.equal(L.pick(st, "scripts", P).id, d.id);
  /* DeepSeek cannot see: score skips the default to the first line that can */
  assert.equal(L.pick(st, "score", P).id, o.id);
  L.choose(st, "score", k.id);
  assert.equal(L.pick(st, "score", P).id, k.id);
  assert.equal(L.modelFor(st, "score", k, P, "dflt"), "kimi-k3.1-pro");
  L.choose(st, "studio", o.id);
  assert.equal(L.pick(st, "studio", P).id, o.id);
  /* the chosen line turned off: back to the default */
  L.setOn(st, o.id, false);
  assert.equal(L.pick(st, "studio", P).id, d.id);
  /* score chosen on a line that cannot see: not used */
  L.choose(st, "score", d.id);
  assert.equal(L.pick(st, "score", P).id, k.id);
  /* only a DeepSeek line: nothing can read a score */
  const st2 = L.load(null); L.add(st2, "deepseek", "kd");
  assert.equal(L.pick(st2, "score", P), null);
  assert.equal(L.pick(st2, "studio", P).provider, "deepseek");
});

test("DeepSeek reads a score with its own model", () => {
  const st = L.load(null);
  const d = L.add(st, "deepseek", "kd");
  assert.equal(L.pick(st, "score", P).id, d.id);
  assert.equal(L.modelFor(st, "score", d, P, "dflt"), "deepseek-flash");
});

test("deleting a line drops its key, its models and every use entry that named it", () => {
  const st = L.load({ v: 1, key: "sk-or", scoreModel: "x/v" });
  const d = L.add(st, "deepseek", "kd");
  L.choose(st, "scripts", d.id); L.choose(st, "studio", "l1");
  L.remove(st, "l1");
  assert.deepEqual(plain(st.use), { scripts: { line: d.id, model: "" } });
  assert.ok(!JSON.stringify(L.toDoc(st)).includes("sk-or"));
  assert.ok(!JSON.stringify(L.toDoc(st)).includes("x/v"));
  L.remove(st, d.id);
  assert.deepEqual(plain(st.use), {});
});

test("mirror fields follow the first OpenRouter line that is on", () => {
  const st = L.load(null);
  L.add(st, "deepseek", "kd");
  const o1 = L.add(st, "openrouter", "k1", "m1"), o2 = L.add(st, "openrouter", "k2", "m2");
  assert.equal(L.toDoc(st).key, "k1");
  L.setOn(st, o1.id, false);
  assert.deepEqual([L.toDoc(st).key, L.toDoc(st).model], ["k2", "m2"]);
  L.setOn(st, o2.id, false);
  assert.equal(L.toDoc(st).key, "");
});

test("modelFor: the line's model, or empty for the provider default; OpenRouter score uses the line's vision model or the score default", () => {
  const st = L.load(null);
  const o = L.add(st, "openrouter", "k", "a/b");
  assert.equal(L.modelFor(st, "scripts", o, P, "dflt"), "a/b");
  assert.equal(L.modelFor(st, "score", o, P, "dflt"), "dflt");
  L.edit(st, o.id, "", "a/b", "x/v");
  assert.equal(L.modelFor(st, "score", o, P, "dflt"), "x/v");
  assert.equal(L.toDoc(st).scoreModel, "x/v");
  L.edit(st, o.id, "", "a/b", "");
  assert.equal(L.modelFor(st, "score", o, P, "dflt"), "dflt");
  const q = L.add(st, "qwen", "kq", "");
  assert.equal(L.modelFor(st, "pet", q, P, "dflt"), "");
});

test("checkAnswer: a math answer holds the number as a whole number, after a final think tag", () => {
  for (const ok of ["2", "答案是 2。", "**2**", "1+1=2", "Let me think.\n</think >\n答案是 2。"]) assert.equal(L.checkAnswer("math", ok, 2), true, ok);
  for (const bad of ["12", "22", "", "答案是 1。", "2 </think > 12"]) assert.equal(L.checkAnswer("math", bad, 2), false, bad);
});

test("checkAnswer: a letter answer has the letter standalone, case-insensitive", () => {
  for (const ok of ["K", "k.", "The letter is K", "字母是 K"]) assert.equal(L.checkAnswer("letter", ok, "K"), true, ok);
  for (const bad of ["OK", "A", "", "The letter is XK"]) assert.equal(L.checkAnswer("letter", bad, "K"), false, bad);
});

/* the custom line (decisions.md section 122) */
const PC = P, BEFORE = P.filter((p) => !p.custom);

test("custom: a line keeps its own address, needs address and model to work, and reads pictures with the same model", () => {
  const st = L.load(null);
  const a = L.add(st, "custom", "sk-r", "", 1, undefined, "https://r.example/v1");
  assert.equal(L.usable(a, PC), false, "no model yet");
  assert.equal(L.pick(st, "scripts", PC), null);
  L.edit(st, a.id, "", "gpt-x", undefined, "");
  assert.equal(a.url, "https://r.example/v1", "an empty url leaves it alone");
  assert.equal(L.pick(st, "scripts", PC).id, a.id);
  assert.equal(L.modelFor(st, "score", a, PC, "sol"), "gpt-x");
  L.edit(st, a.id, "sk-2", "gpt-x", undefined, "https://other.example/v1");
  assert.deepEqual([a.url, a.key], ["https://other.example/v1", "sk-2"]);
  const b = L.add(st, "custom", "sk-b", "m", 2, undefined, "https://b.example/v1");
  assert.equal(L.name(b, PC, "zh"), "自定义 2");
  assert.equal(L.usable({ ...b, url: "" }, PC), false, "no address");
  assert.equal(L.usable({ ...b, url: 5 }, PC), false);
});

test("custom: a runtime from before it keeps the line, address and key and sends nothing down it", () => {
  const st = L.load(null);
  L.add(st, "deepseek", "sk-d", "", 1);
  const c = L.add(st, "custom", "sk-r", "m", 2, undefined, "https://r.example/v1");
  L.choose(st, "scripts", c.id); L.setDef(st, c.id);
  /* the older runtime: the same reader, a table without "custom" */
  const old = L.load(plain(L.toDoc(st)));
  assert.equal(L.pick(old, "scripts", BEFORE).provider, "deepseek");
  L.edit(old, "l1", "sk-d2", "");
  const back = L.load(plain(L.toDoc(old)));
  const line = back.lines.find((l) => l.provider === "custom");
  assert.deepEqual([line.url, line.key, line.model], ["https://r.example/v1", "sk-r", "m"]);
  assert.equal(L.pick(back, "scripts", PC).id, c.id, "the newer runtime finds its choice again");
});

test("custom: a model near the player works with no key, a far one does not, and an old key can be dropped", () => {
  const st = L.load(null);
  const a = L.add(st, "custom", "", "qwen3", 1, undefined, "http://localhost:11434/v1");
  assert.ok(L.usable(a, PC, false));
  assert.equal(L.pick(st, "apps", PC), a);
  assert.equal(L.usable({ ...a, url: "https://relay.example/v1" }, PC, false), false);
  assert.equal(L.usable({ ...a, provider: "deepseek" }, PC, false), false, "an address means nothing to a table provider");
  /* the same document read again */
  assert.ok(L.usable(L.load(L.toDoc(st)).lines[0], PC, false));
  const b = L.add(st, "custom", "sk-b", "m", 2, undefined, "https://b.example/v1");
  L.edit(st, b.id, null, "m", undefined, "http://localhost:1234/v1");
  assert.equal(b.key, "", "a key never follows a line to another host");
  L.edit(st, b.id, "", "m2", undefined, "");
  assert.equal(b.url, "http://localhost:1234/v1");
});

test("eyes(): the provider's own vision model can, a typed one is unknown until the line test, and what it found is kept", () => {
  const st = L.load(null);
  const ds = L.add(st, "deepseek", "sk-1", "", 1), own = L.add(st, "custom", "", "qwen3", 1, "", "http://localhost:11434/v1");
  const see = (l) => L.eyes(l, L.modelFor(st, "score", l, P, "dflt"), P);
  assert.equal(see(ds), "yes");
  ds.visionModel = "typed/model";
  assert.equal(see(ds), "maybe");
  assert.equal(see(own), "maybe");
  L.setEyes(st, own.id, "qwen3", false);
  assert.equal(see(own), "no");
  assert.equal(see(L.find(L.load(plain(L.toDoc(st))), own.id)), "no", "written with the line");
  /* another model is another question, and so is the same name at another address */
  L.edit(st, own.id, "", "qwen3-vl");
  assert.equal(see(own), "maybe");
  L.setEyes(st, own.id, "qwen3-vl", true);
  assert.equal(see(own), "yes");
  L.edit(st, own.id, "", "qwen3-vl", undefined, "http://localhost:11434/v1");
  assert.equal(see(own), "yes", "saving the page unchanged keeps it");
  L.edit(st, own.id, "", "qwen3-vl", undefined, "http://localhost:1234/v1");
  assert.equal(see(own), "maybe");
  assert.equal(L.eyes({ provider: "nobody" }, "m", P), "no");
  assert.equal(L.eyes(null, "m", P), "no");
});

/* ---- the Ollama page (decisions.md section 147) ---- */
test("ollama lines are called by their model, numbered apart from the custom ones, and found again", () => {
  const st = L.load(null), url = "http://localhost:11434/v1";
  const a = L.add(st, "custom", "", "qwen3:4b", 1, "", url, "ollama"), b = L.add(st, "custom", "", "gemma4", 2, "", url, "ollama"), c = L.add(st, "custom", "sk", "m", 3, "", "https://r.example/v1");
  assert.deepEqual([a, b].map((l) => L.name(l, PC, "zh")), ["qwen3:4b", "gemma4"]);
  assert.equal(c.n, 1, "the first custom line is still the first");
  assert.equal(L.lineTo(st, url, "gemma4:latest"), b);
  assert.equal(L.lineTo(st, url, "qwen3"), null, "another tag is another model");
  assert.equal(L.load(L.toDoc(st)).lines[0].via, "ollama");
  /* the same line moved to another address by hand is a plain custom line */
  L.edit(st, b.id, "", "gemma4", undefined, "http://localhost:1234/v1");
  assert.equal(b.via, undefined);
});

test("the row in 添加线路: none on phones and tablets, a word about Chrome where the browser cannot reach http, a row elsewhere", () => {
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ", IP = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
  const row = (ua, o) => L.ollamaRow({ ua, touch: 0, https: true, webkit: false, ...o });
  assert.equal(row(IP, { webkit: true, touch: 5 }), "");
  assert.equal(row(MAC, { webkit: true, touch: 5 }), "", "an iPad says it is a Mac");
  assert.equal(row("Mozilla/5.0 (Linux; Android 16) Chrome/160.0 Mobile"), "");
  assert.equal(row(MAC, { webkit: true }), "no");
  assert.equal(row(MAC, { webkit: true, https: false }), "yes", "from http://localhost Safari connects");
  assert.equal(row(MAC + "Chrome/160.0"), "yes");
  assert.equal(row("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/160.0", { touch: 10 }), "yes", "a touch laptop is a computer");
});

test("the line that lets the page in, per system, and never with anything but an origin in it", () => {
  const at = "https://nowheremanx.github.io";
  assert.equal(L.ollamaLetIn("mac", at), 'launchctl setenv OLLAMA_ORIGINS "' + at + '"');
  assert.equal(L.ollamaLetIn("win", at), 'setx OLLAMA_ORIGINS "' + at + '"');
  assert.match(L.ollamaLetIn("linux", at), /Environment="OLLAMA_ORIGINS=https:\/\/nowheremanx\.github\.io"\\n' \| sudo tee .*lopda\.conf/);
  for (const bad of ['https://x.example" & del', "https://x.example/$(id)", "null", ""]) assert.equal(L.ollamaLetIn("mac", bad), "", bad);
  assert.deepEqual(["Windows NT 10.0", "(Macintosh; Intel Mac OS X 10_15_7)", "(X11; Linux x86_64)"].map(L.ollamaOs), ["win", "mac", "linux"]);
});

/* ---- 问问 and the pet send the player's own words (decisions.md section 155) ---- */
const own = () => { const st = L.load(null); return { st, a: L.add(st, "deepseek", "ka"), b: L.add(st, "kimi", "kb") }; };

test("own words: no line until the player has been told and picked one; the default never stands in", () => {
  const { st, a, b } = own();
  for (const u of ["notes", "pet"]) {
    assert.ok(L.own(u));
    assert.equal(L.choice(st, u, P).state, "ask");
    assert.equal(L.pick(st, u, P), null);
    assert.equal(L.choose(st, u, a.id), null, "the plain way of choosing is not a yes");
    assert.equal(L.pick(st, u, P), null);
  }
  for (const u of L.USES.filter((x) => !L.own(x))) assert.equal(L.pick(st, u, P).id, a.id, u + " follows the default as before");
  L.allow(st, "pet", b.id);
  assert.deepEqual([L.choice(st, "pet", P).state, L.pick(st, "pet", P).id], ["ready", b.id]);
  assert.equal(L.pick(st, "notes", P), null, "a yes to one is not a yes to the other");
  L.setDef(st, b.id); L.setDef(st, a.id);
  assert.equal(L.pick(st, "pet", P).id, b.id);
  assert.equal(L.allow(st, "pet", "l99"), null);
  assert.equal(L.allow(st, "scripts", a.id), null);
  assert.equal(L.choice(L.load(null), "pet", P).state, "none");
});

test("own words: a line picked before the player was told is asked about, and so is an old yes to other words", () => {
  const { st, a } = own(), doc = plain(L.toDoc(st));
  doc.use = { pet: { line: a.id, model: "" }, notes: { line: a.id, model: "", to: "deepseek", told: L.TOLD + 1 } };
  const back = L.load(doc);
  for (const u of ["pet", "notes"]) assert.deepEqual([L.choice(back, u, P).state, L.pick(back, u, P)], ["ask", null], u);
});

test("own words: turned off, deleted or pointed at another host, the program has no line and takes no other", () => {
  const { st, a, b } = own();
  L.allow(st, "pet", a.id); L.setSeen(st, "pet");
  L.setOn(st, a.id, false);
  assert.deepEqual([L.choice(st, "pet", P).state, L.pick(st, "pet", P)], ["lost", null]);
  assert.equal(L.seen(st, "pet"), false, "its sheet may open by itself once more");
  L.setOn(st, a.id, true);
  assert.equal(L.pick(st, "pet", P).id, a.id, "the same line back on is the line they said yes to");
  L.remove(st, a.id);
  const back = L.load(plain(L.toDoc(st)));
  assert.deepEqual([L.choice(back, "pet", P).state, L.pick(back, "pet", P)], ["lost", null]);
  L.remove(back, b.id);
  assert.equal(L.choice(back, "pet", P).state, "none");

  const s2 = L.load(null), c = L.add(s2, "custom", "k", "m", 1, undefined, "https://one.example/v1");
  L.allow(s2, "notes", c.id);
  assert.equal(L.pick(s2, "notes", PC).id, c.id);
  L.edit(s2, c.id, "", "m2", undefined, "https://one.example/v2");
  assert.equal(L.pick(s2, "notes", PC).id, c.id, "another model or path at the same host is the same receiver");
  L.edit(s2, c.id, "k2", "m2", undefined, "https://two.example/v1");
  assert.deepEqual([L.choice(s2, "notes", PC).state, L.pick(s2, "notes", PC)], ["lost", null]);
});

test("own words: no AI is an answer too; it is stored, and an older runtime's document only ever asks again", () => {
  const { st, a } = own();
  L.allow(st, "notes", ""); L.allow(st, "pet", a.id);
  const back = L.load(plain(L.toDoc(st)));
  assert.equal(L.choice(back, "notes", P).state, "off");
  assert.equal(L.pick(back, "pet", P).id, a.id);
  /* a runtime from before keeps line and model only */
  const old = plain(L.toDoc(st));
  for (const k in old.use) old.use[k] = { line: old.use[k].line, model: old.use[k].model };
  const again = L.load(old);
  assert.deepEqual(["notes", "pet"].map((u) => L.choice(again, u, P).state), ["ask", "ask"]);
  assert.equal(L.seen(again, "pet"), false);
});

/* ---- a store app that says it sends personal things (decisions.md section 156) ---- */
test("a store app of its own: its words are part of the yes, no AI outlives new words, uninstalled it is forgotten", () => {
  const { st, a, b } = own(), use = "app:two-pies", W = '["when","out","not"]';
  assert.ok(L.own(use));
  assert.ok(!L.own("apps"), "the other store apps share the default as before");
  assert.deepEqual([L.choice(st, use, P, W).state, L.pick(st, use, P, W)], ["ask", null]);
  L.allow(st, use, b.id, W);
  assert.equal(L.pick(st, use, P, W).id, b.id);
  const back = L.load(plain(L.toDoc(st)));
  assert.equal(L.pick(back, use, P, W).id, b.id, "kept");
  assert.deepEqual([L.choice(back, use, P, W + "!").state, L.pick(back, use, P, W + "!")], ["ask", null], "other words, another question");
  assert.equal(L.pick(back, use, P), null, "a caller that forgets the words gets no line");
  assert.equal(L.pick(back, "apps", P).id, a.id);
  L.setOn(back, b.id, false);
  assert.deepEqual([L.choice(back, use, P, W).state, L.pick(back, use, P, W)], ["lost", null]);
  L.allow(back, use, "", W);
  assert.deepEqual([W, W + "!"].map((w) => L.choice(back, use, P, w).state), ["off", "off"]);
  assert.equal(L.forget(back, use), true);
  assert.equal(L.choice(back, use, P, W).state, "ask");
  assert.equal(L.forget(back, use), false);
});
