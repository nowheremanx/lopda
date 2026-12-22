// runtime/notesask.js: 问问, asking one's own notes (docs/design/notes-ask.md): which notes take part, fact rows and their
// checks, categories, the agent's turns, the cite and number checks, and one whole run against a scripted model.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { runScript } from "./helpers.mjs";

const ctx = runScript("runtime/notetext.js");
vm.runInContext(readFileSync(new URL("../runtime/notesask.js", import.meta.url), "utf8"), ctx, { filename: "runtime/notesask.js" });
const A = ctx.LopdaNotesAsk;
const plain = (v) => JSON.parse(JSON.stringify(v));
const at = (day, h = 21) => new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h).getTime();
const diary = (id, day, body) => ({ id, day, body, created: at(day), updated: at(day) });

test("askable: diaries and own notes; not quotes, app notes, #私密, the trash or empty notes", () => {
  assert.equal(A.askable(diary("a", "2026-12-01", "12月1日\n头疼")), true);
  assert.equal(A.askable({ id: "b", body: "买胶卷\n周六", created: 1 }), true);
  assert.equal(A.askable({ id: "c", body: "《Alice》\n\n「text」", src: "reader" }), false);
  assert.equal(A.askable({ id: "d", body: "《词典》", src: "dict" }), false);
  assert.equal(A.askable({ id: "e", body: "记分\n3:1", src: "app:gomoku" }), false);
  assert.equal(A.askable({ id: "f", body: "心事 #私密\n不说", created: 1 }), false);
  assert.equal(A.askable({ id: "g", body: "secret #Private", created: 1 }), false);
  assert.equal(A.askable({ id: "h", body: "旧的", created: 1, deleted: 5 }), false);
  assert.equal(A.askable({ id: "i", body: "  \n ", created: 1 }), false);
  /* a note is about its diary day, else the day it was made */
  assert.equal(A.dayOf(diary("a", "2026-12-01", "x")), "2026-12-01");
  assert.equal(A.dayOf({ body: "x", created: at("2026-11-30", 9) }), "2026-11-30");
});

test("checkRows: day offsets, times, tones, quotes in the note, categories", () => {
  const n = diary("a", "2026-12-03", "12月3日\n14:30 坐久了腰酸，晚上好点\n昨天头疼得厉害\n还行吧");
  const cats = [{ id: "body", name: "身体" }];
  const rows = plain(A.checkRows([
    { d: 0, t: "14:30", c: "body", w: "腰酸", tone: "bad", q: "坐久了腰酸" },
    { d: -1, t: "", c: "body", w: "头疼", tone: "bad", q: "昨天头疼得厉害" },
    { d: 0, c: "mood", w: "心情", tone: "unclear", q: "还行吧" },              /* unknown category -> other */
    { d: 0, c: "body", w: "编的", tone: "good", q: "睡得很香" },               /* not in the note: dropped */
    { d: 2, c: "body", w: "未来", tone: "good", q: "晚上好点" },               /* a future day: dropped */
    { d: -9, c: "body", w: "太早", tone: "good", q: "晚上好点" },              /* past a week: dropped */
    { d: 0, c: "body", w: "x", tone: "great", q: "晚上好点" },                 /* no such tone: dropped */
    { d: 0, c: "body", w: "重复", tone: "bad", q: "坐久了  腰酸" },            /* the same quote again: once */
  ], n, cats));
  assert.deepEqual(rows, [
    { d: "2026-12-03", t: "14:30", c: "body", w: "腰酸", tone: "bad", q: "坐久了腰酸" },
    { d: "2026-12-02", t: "", c: "body", w: "头疼", tone: "bad", q: "昨天头疼得厉害" },
    { d: "2026-12-03", t: "", c: "other", w: "心情", tone: "unclear", q: "还行吧" },
  ]);
  /* free labels the first time; a long quote keeps its first 40 characters, which are still the writer's words */
  const long = "一二三四五六七八九十".repeat(5);
  const free = plain(A.checkRows([{ d: 0, t: "9:05", c: "睡眠", w: "睡得好", tone: "good", q: long }], diary("b", "2026-12-04", long), null));
  assert.equal(free[0].c, "睡眠");
  assert.equal(free[0].t, "09:05");
  assert.equal([...free[0].q].length, 40);
  assert.deepEqual(plain(A.checkRows("nope", n, cats)), []);
});

test("quotes match without case, width or spaces", () => {
  assert.ok(A.inText("Ran ５ km\nfelt GREAT", "ran 5 km felt great"));
  assert.ok(!A.inText("ran 5 km", "ran 6 km"));
  assert.ok(!A.inText("anything", "  "));
});

test("readExtract: a fenced answer, a thinking block, a missing note, a broken answer", () => {
  const batch = [diary("a", "2026-12-01", "跑步五公里"), diary("b", "2026-12-02", "加班到十点")];
  const r = plain(A.readExtract("<think>hmm {</think>\n```json\n{\"n1\":[{\"d\":0,\"c\":\"运动\",\"w\":\"跑步\",\"tone\":\"good\",\"q\":\"跑步五公里\"}]}\n```", batch, null));
  assert.deepEqual(Object.keys(r), ["0"]);
  assert.equal(r[0][0].w, "跑步");
  assert.equal(A.readExtract("I could not do it", batch, null), null);
  assert.equal(A.readExtract("{\"n1\":[", batch, null), null);
  /* the batch's notes are numbered from n1, cut to the call size */
  const groups = A.batches([diary("a", "2026-12-01", "x".repeat(4000)), diary("b", "2026-12-02", "y".repeat(3000)), diary("c", "2026-12-03", "z")], 6000);
  assert.deepEqual(plain(groups.map((g) => g.map((n) => n.id))), [["a"], ["b", "c"]]);
  const m = A.extractMessages(groups[1], null, "zh");
  assert.match(m[1].content, /\[n1\] 2026-12-02 \(diary\)\ny+/);
  assert.match(m[1].content, /\[n2\] 2026-12-03/);
  assert.match(m[1].content, /topic label/);
  assert.match(A.extractMessages(groups[1], [{ id: "body", name: "身体", note: "健康" }], "zh")[1].content, /body = 身体 \(健康\)\nother = anything else/);
});

test("readCats: at most 12, ids made safe, labels mapped, the rest goes to other", () => {
  const labels = { 腰酸: 3, 头疼: 2, 加班: 4, 看电影: 1 };
  const c = plain(A.readCats(JSON.stringify({ cats: [
    { id: "body", name: "身体", note: "健康、疼痛", labels: ["腰酸", "头疼", "不在里面"] },
    { id: "Work!", name: "工作", labels: ["加班"] },
    { id: "body", name: "又一个身体", labels: [] },
    { id: "fun", name: "", labels: ["看电影"] },
  ] }), labels));
  assert.deepEqual(c.list.map((x) => x.id), ["body", "c2", "c3"]);
  assert.deepEqual(c.map, { 腰酸: "body", 头疼: "body", 加班: "c2" });
  assert.equal(A.readCats("{\"cats\":[]}", labels), null);
  const many = { cats: Array.from({ length: 15 }, (_, i) => ({ id: "c" + "abcdefghijklmno"[i] + "x", name: "类" + i })) };
  assert.equal(A.readCats(JSON.stringify(many), {}).list.length, 12);
});

test("splitTurn: the action first, the answer streams after it", () => {
  assert.deepEqual(plain(A.splitTurn("")), { act: null, rest: "", open: true });
  assert.deepEqual(plain(A.splitTurn("{\"do\":\"ans")), { act: null, rest: "", open: true });
  assert.deepEqual(plain(A.splitTurn("```json\n{\"do\":\"facts\",\"cat\":\"body\"}\n```")), { act: { do: "facts", cat: "body" }, rest: "", open: false });
  const t = A.splitTurn("{\"do\":\"answer\",\"cites\":[{\"day\":\"2026-12-03\",\"quote\":\"a } b\"}]}\n这个月有 3 天");
  assert.equal(t.act.do, "answer");
  assert.equal(t.rest, "这个月有 3 天");
  assert.equal(A.splitTurn("<think>{\"do\":\"read\"}</think>{\"do\":\"answer\",\"text\":\"都好\"}").rest, "都好");
  assert.deepEqual(plain(A.splitTurn("没有动作的回答")), { act: null, rest: "没有动作的回答", open: false });
});

test("strayNumbers: dates and times do not count; a number no result gave does", () => {
  const known = ["Matching rows: 6, on 4 of the 30 days", "怎么样？"];
  assert.deepEqual(plain(A.strayNumbers("30 天里有 4 天腰酸，12/3 和 12月5日 最重，14:30 前后。", known)), []);
  assert.deepEqual(plain(A.strayNumbers("一共 7 次，占 13%", known)), ["7", "13"]);
  assert.deepEqual(plain(A.strayNumbers("On Dec 3 and 2026-12-05 it hurt 4 times", known)), []);
});

test("checkCites: only quotes found in that day's notes, or a row's note a day later", () => {
  const notes = [diary("a", "2026-12-03", "坐久了腰酸"), diary("b", "2026-12-04", "昨天头疼得厉害")];
  const facts = { b: { v: 1, rows: [{ d: "2026-12-03", q: "昨天头疼得厉害" }] } };
  const c = plain(A.checkCites([
    { day: "2026-12-03", quote: "坐久了腰酸" },
    { day: "2026-12-03", quote: "昨天头疼得厉害" },
    { day: "2026-12-05", quote: "坐久了腰酸" },
    { day: "2026-12-03", quote: "编出来的" },
    { day: "bad", quote: "x" },
    { day: "2026-12-03", quote: "坐久了 腰酸" },
  ], { notes, facts }));
  assert.deepEqual(c.cites, [{ day: "2026-12-03", quote: "坐久了腰酸", id: "a" }, { day: "2026-12-03", quote: "昨天头疼得厉害", id: "b" }]);
  assert.equal(c.given, 6);
  assert.equal(c.dropped, 4);
});

test("count and facts: code counts; days without notes are listed apart", () => {
  const notes = [diary("a", "2026-12-01", "腰酸"), diary("b", "2026-12-03", "腰酸又来了，睡得好")];
  const facts = {
    a: A.factDoc(notes[0], [{ d: "2026-12-01", t: "", c: "body", w: "腰酸", tone: "bad", q: "腰酸" }]),
    b: A.factDoc(notes[1], [{ d: "2026-12-03", t: "", c: "body", w: "腰酸", tone: "bad", q: "腰酸又来了" }, { d: "2026-12-03", t: "", c: "sleep", w: "睡得好", tone: "good", q: "睡得好" }]),
  };
  const c = { notes, facts, cats: [{ id: "body", name: "身体" }, { id: "sleep", name: "睡眠" }], today: "2026-12-04", range: { from: "2026-12-01", to: "2026-12-04" } };
  const sp = A.spanOf(c);
  assert.deepEqual(plain(sp.empty), ["2026-12-02", "2026-12-04"]);
  assert.match(A.rangeText(c, sp), /4 days, notes on 2 of them, 2 without any note[\s\S]*12-02, 12-04/);
  assert.equal(A.countText(c, sp, { by: "cat" }), "Matching rows: 3, on 2 of the 4 days (2 days have notes, 2 have none).\nbody (身体): 2 rows on 2 days\nsleep (睡眠): 1 rows on 1 days");
  assert.match(A.countText(c, sp, { by: "day", cat: "body", tone: "bad" }), /Matching rows: 2, on 2 of the 4 days[\s\S]*12-01: 1 rows\n12-03: 1 rows/);
  assert.equal(A.factsText(c, sp, { tone: "good" }), "1 rows:\n12-03 sleep good 睡得好 「睡得好」");
  /* a note changed since its rows were made: they no longer count */
  notes[1].body = "改过了";
  assert.equal(A.spanOf(c).rows.length, 1);
});

test("span: 7 days, 30 days, this year, everything (at most 400 days back)", () => {
  assert.deepEqual(plain(A.span("7", "2026-12-22")), { from: "2026-12-16", to: "2026-12-22" });
  assert.deepEqual(plain(A.span("30", "2026-12-22")), { from: "2026-11-23", to: "2026-12-22" });
  assert.deepEqual(plain(A.span("year", "2026-12-22")), { from: "2026-01-01", to: "2026-12-22" });
  assert.deepEqual(plain(A.span("all", "2026-12-22", [diary("a", "2026-06-01", "x")])), { from: "2026-06-01", to: "2026-12-22" });
  assert.deepEqual(plain(A.span("all", "2026-12-22", [diary("a", "2020-06-01", "x")])), { from: "2025-11-17", to: "2026-12-22" });
  assert.deepEqual(plain(A.prune([{ id: "a", at: 1 }, { id: "b", at: 3 }, { id: "c", at: 2 }], 2)), ["a"]);
});

/* a scripted model: each call takes the next reply that fits its kind */
function fakeModel(script) {
  const calls = [];
  const ask = (messages, o) => {
    calls.push({ kind: o.kind, messages: plain(messages) });
    const next = script[o.kind].shift();
    if (next === undefined) return Promise.reject(Object.assign(new Error("no reply"), { code: "http" }));
    if (next instanceof Error) return Promise.reject(next);
    const text = typeof next === "function" ? next(messages) : next;
    if (o.onText) for (let i = 1, prev = 0; i <= 5; i++) { const end = Math.round(text.length * i / 5); o.onText(text.slice(prev, end), text.slice(0, end)); prev = end; }
    const p = Promise.resolve(text);
    p.stop = () => {};
    return p;
  };
  return { ask, calls };
}
function envOf(notes, model, extra = {}) {
  const saved = { facts: {}, cats: null }, streamed = [], stepLog = [];
  const env = Object.assign({
    ask: model.ask, notes, facts: {}, cats: null, today: "2026-12-04", lang: "zh", now: () => 1000,
    saveFacts: (id, doc) => { saved.facts[id] = plain(doc); }, saveCats: (list) => { saved.cats = plain(list); },
    step: (s) => stepLog.push(plain(s)), text: (t) => streamed.push(t),
  }, extra);
  return { env, saved, streamed, stepLog };
}

test("run: the first question reads the notes, makes categories, counts, answers, and checks the answer", async () => {
  const notes = [
    diary("a", "2026-12-01", "12月1日\n坐久了腰酸"),
    diary("b", "2026-12-03", "12月3日\n腰又酸了，跑步五公里"),
    { id: "q", body: "《Alice》\n\n「text」", src: "reader", created: at("2026-12-02") },
    diary("p", "2026-12-02", "#私密 不告诉别人"),
  ];
  const model = fakeModel({
    extract: [(m) => {
      assert.doesNotMatch(m[1].content, /Alice|私密/, "quotes and #私密 notes are never sent");
      return JSON.stringify({
        n1: [{ d: 0, c: "腰", w: "腰酸", tone: "bad", q: "坐久了腰酸" }],
        n2: [{ d: 0, c: "腰", w: "腰酸", tone: "bad", q: "腰又酸了" }, { d: 0, c: "运动", w: "跑步", tone: "good", q: "跑步五公里" }],
      });
    }],
    cats: [JSON.stringify({ cats: [{ id: "body", name: "身体", labels: ["腰"] }, { id: "sport", name: "运动", labels: ["运动"] }] })],
    agent: [
      (m) => { assert.match(m[0].content, /Categories: body = 身体, sport = 运动, other/); assert.match(m[0].content, /notes on 2 of them, 2 without/); return "{\"do\":\"count\",\"by\":\"day\",\"cat\":\"body\"}"; },
      (m) => { assert.match(m.at(-1).content, /^Result:\nMatching rows: 2, on 2 of the 4 days/); return "{\"do\":\"answer\",\"cites\":[{\"day\":\"2026-12-01\",\"quote\":\"坐久了腰酸\"},{\"day\":\"2026-12-02\",\"quote\":\"编的\"}]}\n4 天里有 2 天腰酸，另有 2 天没记。一共 9 次。"; },
    ],
  });
  const { env, saved, streamed, stepLog } = envOf(notes, model);
  const r = plain(await A.run(env, { q: "这几天腰怎么样？", from: "2026-12-01", to: "2026-12-04" }));
  assert.equal(r.text, "4 天里有 2 天腰酸，另有 2 天没记。一共 9 次。");
  assert.deepEqual(r.cites, [{ day: "2026-12-01", quote: "坐久了腰酸", id: "a" }]);
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.stray, ["9"], "9 came from no count");
  assert.equal(r.warn, "");
  assert.equal(r.seen, 2); assert.equal(r.empty, 2);
  assert.deepEqual(saved.cats, [{ id: "body", name: "身体", note: "" }, { id: "sport", name: "运动", note: "" }]);
  assert.deepEqual(Object.keys(saved.facts).sort(), ["a", "b"]);
  assert.deepEqual(saved.facts.b.rows.map((x) => x.c), ["body", "sport"]);
  assert.equal(streamed.at(-1), r.text);
  assert.ok(streamed.some((t) => t.length && t.length < r.text.length), "the answer arrives in pieces");
  assert.deepEqual(stepLog.at(-1).map((s) => [s.k, s.done]), [["extract", true], ["cats", true], ["count", true], ["check", true]]);
  assert.equal(stepLog.at(-1)[0].got, 2);
  assert.deepEqual(model.calls.map((c) => c.kind), ["extract", "cats", "agent", "agent"]);
});

test("run: stored rows are used again; a changed note is read again with the fixed categories", async () => {
  const notes = [diary("a", "2026-12-01", "坐久了腰酸"), diary("b", "2026-12-03", "睡得好")];
  const cats = [{ id: "body", name: "身体" }, { id: "sleep", name: "睡眠" }];
  const facts = { a: A.factDoc(notes[0], [{ d: "2026-12-01", t: "", c: "body", w: "腰酸", tone: "bad", q: "坐久了腰酸" }]),
    b: A.factDoc({ body: "old text" }, []) };
  const model = fakeModel({
    extract: [(m) => { assert.match(m[1].content, /sleep = 睡眠/); assert.doesNotMatch(m[1].content, /腰酸/); return "{\"n1\":[{\"d\":0,\"c\":\"sleep\",\"w\":\"睡得好\",\"tone\":\"good\",\"q\":\"睡得好\"}]}"; }],
    agent: ["{\"do\":\"answer\",\"cites\":[{\"day\":\"2026-12-03\",\"quote\":\"睡得好\"}]}\n睡得不错。"],
  });
  const { env, saved } = envOf(notes, model, { facts, cats });
  const r = await A.run(env, { q: "睡得怎么样", from: "2026-11-30", to: "2026-12-04", history: [{ q: "上一问", a: "上一答" }] });
  assert.equal(r.text, "睡得不错。");
  assert.deepEqual(Object.keys(saved.facts), ["b"]);
  assert.equal(saved.cats, null, "the categories stay as they are");
  const agent = model.calls.find((c) => c.kind === "agent").messages;
  assert.deepEqual(plain(agent.slice(1)).map((m) => m.role + ":" + m.content.split("\n").at(-1)), ["user:上一问", "assistant:上一答", "user:睡得怎么样"]);
});

test("run: a range action reads another span; a broken turn is asked again; the last round must answer", async () => {
  const notes = [diary("a", "2026-10-01", "国庆出去玩"), diary("b", "2026-12-03", "上班")];
  const cats = [{ id: "trip", name: "出行" }];
  const model = fakeModel({
    extract: [
      "{\"n1\":[]}",
      "{\"n1\":[{\"d\":0,\"c\":\"trip\",\"w\":\"出去玩\",\"tone\":\"good\",\"q\":\"国庆出去玩\"}]}",
    ],
    agent: [
      "我想先看看",          /* no action: asked again once */
      "{\"do\":\"range\",\"from\":\"2026-10-01\",\"to\":\"2026-10-07\"}",
      "{\"do\":\"grep\",\"q\":\"玩\"}",
      "{\"do\":\"read\",\"day\":\"2026-10-01\"}",
      "{\"do\":\"facts\"}",
      (m) => { assert.match(m.at(-1).content, /last action/); return "{\"do\":\"facts\"}"; },
    ],
  });
  const { env } = envOf(notes, model, { cats });
  const r = await A.run(env, { q: "国庆干嘛了", from: "2026-11-05", to: "2026-12-04" });
  assert.equal(r.rounds, 6);
  assert.deepEqual(plain(r.range), { from: "2026-10-01", to: "2026-10-07" });
  const results = model.calls.filter((c) => c.kind === "agent").at(-1).messages.filter((m) => /^Result:/.test(m.content)).map((m) => m.content.split("\n")[1]);
  assert.match(results[0], /^Span 2026-10-01 to 2026-10-07: 7 days, notes on 1/);
  assert.match(results[1], /^1 notes mention "玩"/);
  assert.equal(results[2], "2026-10-01:");
  assert.equal(results[3], "1 rows:");
});

test("run: the line failing is the answer; a stop ends it", async () => {
  const notes = [diary("a", "2026-12-01", "坐久了腰酸")];
  const nokey = Object.assign(new Error("nokey"), { code: "nokey" });
  const { env } = envOf(notes, fakeModel({ extract: [nokey, nokey] }));
  await assert.rejects(A.run(env, { q: "?", from: "2026-12-01", to: "2026-12-04" }), (e) => e.code === "nokey");
  let release;
  const slow = { ask: () => { const p = new Promise((res) => { release = res; }); p.stop = () => release("{}"); return p; } };
  const run = A.run(envOf(notes, slow).env, { q: "?", from: "2026-12-01", to: "2026-12-04" });
  await new Promise((r) => setTimeout(r, 0));
  run.stop();
  await assert.rejects(run, (e) => e.code === "stopped");
});

test("run: no categories this time still answers, and keeps nothing so the next question tries again", async () => {
  const notes = [diary("a", "2026-12-01", "坐久了腰酸")];
  const model = fakeModel({
    extract: ["{\"n1\":[{\"d\":0,\"c\":\"腰\",\"w\":\"腰酸\",\"tone\":\"bad\",\"q\":\"坐久了腰酸\"}]}"],
    cats: ["nonsense", "{\"cats\":[]}"],
    agent: [(m) => { assert.match(m[0].content, /free labels/); return "{\"do\":\"answer\",\"cites\":[{\"day\":\"2026-12-01\",\"quote\":\"坐久了腰酸\"}]}\n腰酸。"; }],
  });
  const { env, saved } = envOf(notes, model);
  const r = await A.run(env, { q: "腰", from: "2026-12-01", to: "2026-12-04" });
  assert.equal(r.cites.length, 1);
  assert.deepEqual(saved.facts, {});
  assert.equal(saved.cats, null);
});
