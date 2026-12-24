// runtime/studio-harness.js: the skeleton pipeline, the edit loop, rewrites and stop (docs/design/studio.md 12.19.4-6).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { runScript, read } from "./helpers.mjs";

const ctx = runScript("runtime/studio-song.js");
for (const f of ["studio-styles.js", "studio-tools.js", "studio-theory.js", "studio-critic.js", "studio-edit.js", "studio-prompts.js", "studio-ai.js", "studio-score.js", "studio-harness.js"]) {
  vm.runInContext(read("runtime/" + f), ctx, { filename: "runtime/" + f });
}
const S = ctx.LopdaSong, ST = ctx.LopdaStudioStyles, E = ctx.LopdaStudioEdit, H = ctx.LopdaStudioHarness;
const plain = (v) => JSON.parse(JSON.stringify(v));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/* A scripted ask: an array of answers, or a function of (step, messages, index). It records every call and returns a
   promise with .stop(), like studio.js's wrapper around LP.ai.ask. */
function makeAsk(script) {
  const seen = [];
  const ask = (messages) => {
    const system = messages.find((m) => m.role === "system");
    const match = String(system && system.content).match(/TAPE4 STEP: (\w+)/);
    const step = match ? match[1] : "?";
    const index = seen.length;
    const item = typeof script === "function" ? script(step, messages, index) : script[index];
    const entry = { step, messages: plain(messages), answer: item, promise: null };
    seen.push(entry);
    let stopped = false;
    const p = new Promise((resolve, reject) => {
      if (item && item.pending) return;              /* never settles: the test stops the job */
      if (item && item.error) return reject(item.error);
      resolve(typeof item === "string" ? item : JSON.stringify(item));
    });
    p.stop = () => { stopped = true; };
    p.wasStopped = () => stopped;
    entry.promise = p;
    return p;
  };
  ask.seen = seen;
  return ask;
}

function planFor(bpm = 80) {
  return {
    card: 1,
    name: "Rain on the tram",
    bpm,
    sections: [
      { id: "intro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
      { id: "verse", chords: [0, 5, 3, 4], groove: "lofi-a", energy: 1, bass: "pulse", melody: true },
      { id: "chorus", chords: [3, 4, 0, 5], groove: "lofi-b", energy: 2, bass: "eighths", melody: true },
      { id: "outro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
    ],
    /* 34 bars at 80 BPM: 102 s; 10 patterns plus a second last bar for the verse and the chorus */
    order: [["intro", 1], ["verse", 2], ["chorus", 2], ["verse", 2], ["chorus", 2], ["outro", 1]],
  };
}

/* a tune that passes the critic: a motif, its repeat with a new ending, a sequence up a step, a held close; the
   chorus has its own rhythm and sits higher, so it is its own */
function melodyAnswer(messages) {
  const user = messages.find((m) => m.role === "user").content;
  const count = Number((/, (\d+) bars?:/.exec(user) || [0, 4])[1]);
  const all = /SECTION: chorus/.test(user) ? [
    [[2, 7, 0.9], [6, 8, 0.8], [11, 6, 0.8]],
    [[0, 5, 0.9], [10, 9, 0.8]],
    { sequence: 1, by: -1 },
    [[0, 6, 0.9], [6, 5, 0.8]],
  ] : [
    [[0, 2, 0.9], [3, 3, 0.7], [4, 4, 0.8], [8, 2, 0.8], [12, 1, 0.7]],
    { repeat: 1, end: [[8, 4, 0.9]] },
    { sequence: 1, by: 1 },
    [[0, 2, 0.9], [6, -2, 0.7], [8, 0, 0.9]],
  ];
  return { bars: all.slice(0, count) };
}

const listenAnswer = { reply: "A rainy little tune at 100 BPM.", calls: [{ tool: "ghost", pattern: 0, amount: 1 }] };

function fullAnswers(plan) {
  return (step, messages) => {
    if (step === "plan") return plan;
    if (step === "melody") return melodyAnswer(messages);
    if (step === "listen") return listenAnswer;
    throw new Error("unexpected step " + step);
  };
}

async function skeletonOnce({ seed, plan = planFor(), stages = [] }) {
  const ask = makeAsk(fullAnswers(plan));
  const job = H.skeleton({
    text: "a rainy night song", ask, rand: ST.seeded(seed), now: 1000,
    onStage: (s) => stages.push(s),
  });
  return { ask, stages, out: await job };
}

/* A provider's prompt cache (OpenRouter, DeepSeek) bills what repeats the start of an earlier request as cached tokens:
   each step's system prompt must be the same whatever the request, its language or the dice, and all of them must begin
   with the same machine description (studio-prompts.js). */
test("prompts: system prompts depend only on the step and share their opening", async () => {
  const systems = {};
  const keep = (ask) => { for (const e of ask.seen) (systems[e.step] ||= new Set()).add(e.messages[0].content); };
  for (const [seed, text] of [[1, "来个骨架"], [7, "a rainy night song"]]) {
    const ask = makeAsk(fullAnswers(planFor()));
    await H.skeleton({ text, ask, rand: ST.seeded(seed), now: 1000 });
    keep(ask);
  }
  for (const [song, text] of [[S.demoSong(0), "副歌更欢快"], [S.demoSong(1000), "more swing"]]) {
    const ask = makeAsk(() => ({ reply: "ok", calls: [], done: true, none: true }));
    await H.edit({ song, text, ask, focus: { screen: "song", pattern: 0 } });
    keep(ask);
  }
  assert.deepEqual(Object.keys(systems).sort(), ["edit", "listen", "melody", "plan"]);
  const all = Object.values(systems).map((set) => { assert.equal(set.size, 1, "one system prompt per step"); return [...set][0]; });
  const opening = all[0].slice(0, all[0].indexOf("TAPE4 STEP:"));
  assert.ok(opening.length > 1000, "the shared machine description comes first");
  for (const sys of all) assert.ok(sys.startsWith(opening + "TAPE4 STEP: "), sys.slice(0, 80));
});

const plainParts = (song) => JSON.parse(JSON.stringify(song.patterns)).map((p) => p.part || "");
test("skeleton: card, plan, laid bars, melodies and a listen-back", async () => {
  const stages = [];
  const { ask, out } = await skeletonOnce({ seed: 1, stages });
  assert.equal(out.draft, true);
  assert.equal(out.reply, listenAnswer.reply);
  assert.ok(out.card && typeof out.card.id === "string");
  assert.equal(out.ops.length, 1);
  assert.equal(out.ops[0].op, "replaceSong");

  assert.equal(S.validate(out.song).error, undefined);
  assert.equal(S.validate(out.ops[0].song).error, undefined);
  assert.equal(out.song.song.length, 34);
  assert.equal(out.song.patterns.length, 12, "ten bars and two second endings");
  assert.equal(out.song.bpm, 80);
  assert.equal(out.song.name, "Rain on the tram");

  const roll = ST.roll(ST.seeded(1));
  assert.equal(out.song.key, roll.key);
  assert.equal(out.song.scale, roll.scale);
  assert.equal(out.song.swing, roll.swing);
  assert.equal(out.song.tape, roll.tape);
  assert.equal(out.song.kit, roll.kit);
  assert.equal(out.card.id, roll.card.id);

  assert.deepEqual(stages.map((s) => s.id), ["plan", "card", "lay", "melody", "melody", "listen"]);
  assert.equal(stages[1].vars.card, roll.card.en);
  assert.equal(stages[1].vars.key, S.NAMES[roll.key]);
  assert.equal(stages[1].vars.scale, roll.scale);
  assert.equal(stages[1].vars.bpm, 80, "the plan's tempo, not the dice's");

  assert.deepEqual(ask.seen.map((s) => s.step), ["plan", "melody", "melody", "listen"], "the critic had nothing to say");
  const melodyUser = ask.seen[1].messages.find((m) => m.role === "user").content;
  assert.match(melodyUser, /SECTION: verse, energy 1 \(0 calm, 2 full\), 4 bars:/);
  assert.match(melodyUser, /bar 1: chord \S+, chord tones \d.*colour \d/);
  assert.match(melodyUser, /RANGE: about -2 to 5\./);
  assert.match(melodyUser, /EXERCISE: rhythm: .+ Shape: .+ Colour: /);
  assert.match(ask.seen[0].messages[1].content, /HARMONY DICE\. Major: \[.*Minor: \[.*Dorian: \[/);
  const exercise = (m) => /EXERCISE: rhythm: (.*?)\. Shape/.exec(m.messages[1].content)[1];
  assert.notEqual(exercise(ask.seen[1]), exercise(ask.seen[2]), "each section is dealt its own");
  assert.match(ask.seen[2].messages.find((m) => m.role === "user").content, /Sections already written[\s\S]*verse:/);
  /* the AI's own notes are in the song: bar 1 of the verse is the answer's first bar */
  assert.deepEqual(JSON.parse(JSON.stringify(out.song.patterns[1].notes.melody.filter((n) => n.vel > 0).map((n) => [n.t / S.STEP, n.deg]))),
    [[0, 2], [3, 3], [4, 4], [8, 2], [12, 1]]);

  /* the sections keep their names on the tape, second endings too (12.28) */
  assert.deepEqual(plainParts(out.song), ["intro", "verse", "verse", "verse", "verse", "chorus", "chorus", "chorus", "chorus", "outro", "verse", "chorus"]);

  /* the second hearing of the verse ends on its own last bar (12.20.10) */
  const chain = out.song.song;
  assert.notEqual(chain[4], chain[8], "the verse's last bar differs the second time");
  assert.equal(chain[1], chain[5], "the verse's first bar is the same");
  for (const p of [1, 2, 3, 4, 5, 6, 7, 8]) assert.ok(out.song.patterns[p].notes.melody.length >= 2, "pattern " + p + " has a melody");
});

test("skeleton: two different seeds draw different keys", async () => {
  const a = await skeletonOnce({ seed: 1 });
  const b = await skeletonOnce({ seed: 2 });
  assert.notEqual(a.out.song.key, b.out.song.key);
  assert.equal(a.out.song.key, ST.roll(ST.seeded(1)).key);
  assert.equal(b.out.song.key, ST.roll(ST.seeded(2)).key);
});

test("skeleton: a too-short plan is sent back with the reason and then fixed", async () => {
  const short = {
    card: 1, name: "too short", bpm: 100,
    sections: [
      { id: "intro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
      { id: "outro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
    ],
    order: [["intro", 1], ["outro", 1]],
  };
  let planCalls = 0;
  const ask = makeAsk((step, messages) => {
    if (step === "plan") return planCalls++ === 0 ? short : planFor();
    if (step === "melody") return melodyAnswer(messages);
    if (step === "listen") return listenAnswer;
    throw new Error("unexpected step " + step);
  });
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  assert.equal(planCalls, 2);
  assert.equal(S.validate(out.song).error, undefined);
  const retry = ask.seen[1].messages;
  assert.equal(retry[retry.length - 2].role, "assistant");
  assert.match(retry[retry.length - 1].content, /That JSON was rejected: the song is \d+ s; add sections so it is 75-150 s/);
});

test("skeleton: the critic sends a scale run back with a teacher's note; the third answer stands; four repeats are refused", async () => {
  let melodyCalls = 0, planCalls = 0;
  const loop = { ...planFor(), order: [["intro", 1], ["verse", 4], ["chorus", 4], ["outro", 1]] };
  const run = { bars: [[[0, 0, 0.8], [2, 1, 0.8], [4, 2, 0.8], [6, 3, 0.8], [8, 4, 0.8], [10, 5, 0.8], [12, 6, 0.8]], { repeat: 1 }, { repeat: 1 }, { repeat: 1 }] };
  const ask = makeAsk((step, messages) => {
    if (step === "plan") return planCalls++ === 0 ? loop : planFor();
    if (step === "melody") { melodyCalls++; return /SECTION: verse/.test(messages[1].content) ? run : melodyAnswer(messages); }
    if (step === "listen") return listenAnswer;
    throw new Error("unexpected step " + step);
  });
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  assert.equal(S.validate(out.song).error, undefined);
  assert.match(ask.seen[1].messages.at(-1).content, /repeats in order must be 1-2;/);
  assert.equal(melodyCalls, 4, "the verse was asked three times (two notes, then it stood), the chorus once");
  const notes = ask.seen.filter((s) => s.step === "melody")[1].messages.at(-1).content;
  assert.match(notes, /a teacher's notes: .*(even notes|climbs or falls by step)/);
  assert.equal(out.song.patterns[1].notes.melody.filter((n) => n.vel > 0).length, 7, "the third answer stands");
});

test("skeleton: an empty answer is a rewrite with the reason 'empty answer'", async () => {
  let planCalls = 0;
  const ask = makeAsk((step, messages) => {
    if (step === "plan") return planCalls++ === 0 ? "" : planFor();
    if (step === "melody") return melodyAnswer(messages);
    if (step === "listen") return listenAnswer;
    throw new Error("unexpected step " + step);
  });
  await H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  assert.equal(planCalls, 2);
  assert.match(ask.seen[1].messages.at(-1).content, /empty answer/);
});

test("skeleton: three unreadable answers reject with unreadable and the stage", async () => {
  const ask = makeAsk(() => "not json");
  const job = H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  await assert.rejects(job, (e) => {
    assert.equal(e.code, "unreadable");
    assert.equal(e.stage, "plan");
    return true;
  });
  assert.equal(ask.seen.length, 3, "the first answer and two rewrites");
});

test("skeleton: stop() stops the current ask and asks nothing more", async () => {
  const ask = makeAsk((step) => (step === "plan" ? { pending: true } : null));
  const job = H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  await tick();
  assert.equal(ask.seen.length, 1);
  job.stop();
  await assert.rejects(job, (e) => e.code === "stopped");
  assert.ok(ask.seen[0].promise.wasStopped(), "the current ask was stopped");
  await tick();
  assert.equal(ask.seen.length, 1, "nothing further is asked");
});

test("skeleton: a wrong key ends the job at once; a dropped line is retried, then the user decides", async () => {
  const now = (f) => f();
  const key = Object.assign(new Error("key"), { code: "key" });
  let ask = makeAsk(() => ({ error: key }));
  await assert.rejects(H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000, later: now }), (e) => e === key);
  assert.equal(ask.seen.length, 1, "no retry for a key the server refused");

  const busy = Object.assign(new Error("busy"), { code: "busy" });
  ask = makeAsk(() => ({ error: busy }));
  const stages = [];
  await assert.rejects(H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000, later: now, onStage: (s) => stages.push(s.id) }), (e) => e === busy);
  assert.equal(ask.seen.length, 1 + H.AUTO_RETRY, "asked again AUTO_RETRY times, then gave up with no one to ask");
  assert.equal(stages.filter((s) => s === "retry").length, H.AUTO_RETRY);

  /* the user says "keep trying": the line comes back and the job finishes from where it was */
  let fails = 5, troubles = 0;
  const answers = fullAnswers(planFor());
  ask = makeAsk((step, messages) => (fails-- > 0 ? { error: Object.assign(new Error("t"), { code: "timeout" }) } : answers(step, messages)));
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000, later: now, onTrouble: () => { troubles++; return Promise.resolve(true); } });
  assert.equal(out.draft, true);
  assert.equal(troubles, 1, "asked the user once, after the automatic retries");

  /* the user says "stop": the job ends with the line's error */
  ask = makeAsk(() => ({ error: busy }));
  await assert.rejects(H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000, later: now, onTrouble: () => Promise.resolve(false) }), (e) => e === busy);
});

/* ---------- the edit loop ---------- */

function makeEdit(script) {
  const ask = makeAsk(script);
  const original = S.demoSong(1000);
  return { ask, original, job: H.edit({ song: original, text: "make it breathe", ask, focus: { screen: "drums", pattern: 0 } }) };
}

test("edit: read, calls, done; the ops re-apply on the original song", async () => {
  let turn = 0;
  const ask = makeAsk((step) => {
    assert.equal(step, "edit");
    turn++;
    if (turn === 1) return { calls: [{ tool: "read", pattern: 0 }], done: false };
    if (turn === 2) return { calls: [{ tool: "mix", track: "bass", vol: 0.8 }], done: false };
    return { reply: "A little more room for the bass.", calls: [], done: true };
  });
  const original = S.demoSong(1000);
  const stages = [];
  const out = await H.edit({
    song: S.demoSong(1000), text: "make it breathe", ask,
    focus: { screen: "drums", pattern: 0 }, onStage: (s) => stages.push(s),
  });
  assert.equal(out.draft, false);
  assert.equal(out.reply, "A little more room for the bass.");
  assert.equal(S.validate(out.song).error, undefined);
  assert.equal(out.song.tracks.find((t) => t.id === "bass").vol, 0.8);
  assert.equal(out.ops.length, 1);
  assert.equal(out.ops[0].op, "setTrackVolume");

  assert.deepEqual(stages.map((s) => s.id), ["read", "edit", "edit", "check"]);
  assert.equal(stages[1].vars.turn, 2);
  assert.match(ask.seen[1].messages.at(-1).content, /RESULTS\n1 read A: /);
  assert.match(ask.seen[2].messages.at(-1).content, /RESULTS\n1 ok\nCHANGED so far: sound\n\nContinue\./);

  const replay = E.apply(original, out.ops);
  assert.equal(replay.error, undefined);
  assert.deepEqual(plain(replay.song), plain(out.song));
});

test("edit: a failing call is reported back and the fixed turn lands", async () => {
  let turn = 0;
  const { ask, original, job } = makeEdit((step, messages) => {
    turn++;
    if (turn === 1) return { calls: [{ tool: "groove", pattern: 0, style: "jazzz" }], done: false };
    assert.ok(messages.some((m) => m.role === "user" && /Fix the failed calls\./.test(m.content)));
    return { reply: "That groove does not exist; here is a ghost instead.", calls: [{ tool: "ghost", pattern: 0, amount: 1 }], done: true };
  });
  const out = await job;
  assert.equal(out.reply, "That groove does not exist; here is a ghost instead.");
  assert.equal(S.validate(out.song).error, undefined);
  assert.match(ask.seen[1].messages.at(-1).content, /RESULTS\n1 error: groove: unknown style 'jazzz'/);
  assert.match(ask.seen[1].messages.at(-1).content, /Fix the failed calls\./);
  const replay = E.apply(original, out.ops);
  assert.deepEqual(plain(replay.song), plain(out.song));
});

test("edit: after MAX_TURNS turns the successful ops are returned with no reply", async () => {
  const ask = makeAsk(() => ({ calls: [{ tool: "mix", track: "bass", vol: 0.8 }], done: false }));
  const out = await H.edit({ song: S.demoSong(1000), text: "keep going", ask });
  assert.equal(ask.seen.length, H.MAX_TURNS);
  assert.equal(out.reply, "");
  assert.equal(out.draft, false);
  assert.equal(out.song.tracks.find((t) => t.id === "bass").vol, 0.8);
  assert.equal(S.validate(out.song).error, undefined);
  assert.equal(out.ops.length, H.MAX_TURNS, "every successful call is kept");
});

test("edit: the scope is held on the calls, not only asked for: another track, another pattern and the tempo are refused", async () => {
  let turn = 0;
  const ask = makeAsk((step, messages) => {
    turn++;
    if (turn === 1) {
      assert.match(messages[1].content, /SCOPE: only patterns 4, 5 \(the chorus\); only the tracks drums, bass\n/);
      assert.match(messages[1].content, /NOTES\nE drums: .*\nF drums: /, "a small scope brings its notes, no turn to read them");
      return { calls: [{ tool: "ghost", pattern: 0, amount: 1 }, { tool: "clear", pattern: 4, track: "melody" }, { tool: "tempo", bpm: 120 }, { tool: "ghost", pattern: 4, amount: 1 }], done: true, reply: "x" };
    }
    return { calls: [], done: true, reply: "ok" };
  });
  const song = S.demoSong(1000);
  const out = await H.edit({ song, text: "鼓别那么死板", ask, scope: { patterns: [4, 5], tracks: ["drums", "bass"], name: "chorus" } });
  const said = ask.seen[1].messages.at(-1).content;
  assert.match(said, /1 error: .*pattern 0 is outside|1 error: /);
  assert.match(said, /Fix the failed calls/);
  const d = E.diff(song, out.song);
  assert.ok(d.tracks.every((t) => t.id === "drums" && t.patterns.every((p) => p === 4)), JSON.stringify(d));
  assert.equal(out.song.bpm, song.bpm);
});

test("edit: one question in the first turn comes back with its options; the answer goes in and it may not ask again", async () => {
  const song = S.demoSong(1000);
  let ask = makeAsk(() => ({ calls: [], done: true, ask: "哪种更满？", options: ["鼓更密", "和弦更厚"] }));
  const q = await H.edit({ song, text: "更满", ask });
  assert.deepEqual(plain([q.ask, q.options, q.ops]), ["哪种更满？", ["鼓更密", "和弦更厚"], []]);
  let turn = 0;
  ask = makeAsk((step, messages) => {
    turn++;
    if (turn === 1) { assert.match(messages[1].content, /You asked: 哪种更满？\nThe user answered: 鼓更密\nDo not ask again\./); return { calls: [], done: true, ask: "再问一次？", options: ["a", "b"] }; }
    return { calls: [{ tool: "ghost", pattern: 0, amount: 1 }], done: true, reply: "ok" };
  });
  const out = await H.edit({ song, text: "更满", ask, answer: { ask: q.ask, text: "鼓更密" } });
  assert.match(ask.seen[1].messages.at(-1).content, /you cannot ask now/);
  assert.ok(out.ops.length);
});

test("edit: done over an untouched song is sent back unless the model says it meant to change nothing; earlier requests go along", async () => {
  let turn = 0;
  const ask = makeAsk((step, messages) => {
    turn++;
    if (turn === 1) {
      assert.match(messages[1].content, /EARLIER REQUESTS[^\n]*\n- "旋律长一点" -> used: 句尾拉长了\n- "加点弦乐" -> not used\n/);
      return { calls: [], done: true, reply: "改好了" };
    }
    return { calls: [], done: true, none: true, reply: "没有 3/4，改不了" };
  });
  const out = await H.edit({ song: S.demoSong(1000), text: "改成 3/4", ask,
    history: [{ text: "旋律长一点", reply: "句尾拉长了", used: "yes" }, { text: "加点弦乐", used: "no" }] });
  assert.match(ask.seen[1].messages.at(-1).content, /nothing has changed yet/);
  assert.equal(out.reply, "没有 3/4，改不了");
  assert.equal(out.ops.length, 0);
});

test("skeleton: the plan may take another card and another scale for a named mood", async () => {
  const plan = { ...planFor(), card: 2, scale: "dorian" };
  const ask = makeAsk(fullAnswers(plan));
  const out = await H.skeleton({ text: "a rainy night song", ask, rand: ST.seeded(5), now: 1000 });
  const planUser = ask.seen[0].messages.find((m) => m.role === "user").content;
  assert.match(planUser, /CARD 1: [\s\S]*CARD 2: [\s\S]*CARD 3: /);
  const ids = [...planUser.matchAll(/CARD \d+: ([^.]+)\./g)].map((m) => m[1]);
  assert.equal(ids.length, ST.CARDS.length, "every card is offered");
  assert.equal(new Set(ids).size, ids.length, "each card once");
  assert.equal(out.card.en, ids[1]);
  assert.equal(out.song.scale, "dorian");
  const bad = makeAsk((step, messages) => (step === "plan" ? (messages.length > 2 ? planFor() : { ...planFor(), card: 99 }) : fullAnswers(planFor())(step, messages)));
  await H.skeleton({ text: "x", ask: bad, rand: ST.seeded(5), now: 1000 });
  assert.match(bad.seen[1].messages.at(-1).content, new RegExp("card must be 0 \\(your own style\\) or 1-" + ST.CARDS.length));
});

test("skeleton: a section may write its own drums and strum its chords as stabs", async () => {
  const plan = planFor();
  plan.sections[1] = { ...plan.sections[1], groove: undefined, drums: { kick: [[0, 0.9], [8, 0.85]], snare: [[4, 0.8], [12, 0.8]] }, strum: "stabs", bass: "boom" };
  delete plan.sections[1].groove;
  const out = await H.skeleton({ text: "x", ask: makeAsk(fullAnswers(plan)), rand: ST.seeded(3), now: 1000 });
  const verse = out.song.patterns[1].notes;   // intro is pattern 0, the verse starts at 1
  assert.deepEqual(plain(verse.drums.filter((n) => n.key === "kick").map((n) => n.t / S.STEP)), [0, 8]);
  assert.deepEqual(plain(verse.chords.filter((n) => n.vel > 0).map((n) => n.t / S.STEP)), [4, 12]);
  const bad = planFor();
  bad.sections[1] = { ...bad.sections[1], drums: { kick: [[20, 1]] }, strum: "strum" };
  delete bad.sections[1].groove;
  const ask = makeAsk((step, messages) => (step === "plan" ? (messages.length > 2 ? planFor() : bad) : fullAnswers(planFor())(step, messages)));
  await H.skeleton({ text: "x", ask, rand: ST.seeded(3), now: 1000 });
  assert.match(ask.seen[1].messages.at(-1).content, /steps must be 0-15/);
});

test("skeleton: the plan picks the sound, typed and borrowed chords and its own bass; the melody follows a borrowed chord", async () => {
  const plan = { ...planFor(), key: 2, scale: "major", kit: "rock", voices: { chords: "guitar", melody: "bowed" } };
  plan.sections = plan.sections.map((s) => ({ ...s }));
  plan.sections[1].chords = [0, { root: 5, acc: 1, q: "maj" }, { root: 3, q: "m7" }, { root: 4, q: "sus4" }];
  plan.sections[1].bass = [[0, 0.9, "root"], [6, 0.6, "third"], [8, 0.8, "fifth"]];
  const answers = fullAnswers(plan);
  const ask = makeAsk((step, messages) => answers(step, messages));
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(4), now: 1000 });
  const song = out.song;
  assert.equal(song.key, 2);
  assert.equal(song.kit, "rock");
  assert.equal(S.voiceOf(song, "chords"), "guitar");
  assert.equal(S.voiceOf(song, "melody"), "bowed");
  const verse2 = song.patterns[2].notes;            // intro is 0, the verse's second bar is 2
  const ch = verse2.chords.find((n) => n.vel > 0);
  assert.equal(ch.acc, 1);
  assert.equal(ch.q, "maj");
  assert.equal(S.chordName(song, ch.deg, ch.q, ch.acc).name, "C", "bVII of D major is C");
  const bass0 = verse2.bass.find((n) => n.t === 0);
  assert.equal(S.noteMidi(song, "bass", bass0.deg, bass0.acc) % 12, 0, "the bass plays the borrowed chord's root, C");
  /* the melody over the borrowed C chord takes its tones from it: C natural is degree 6 lowered in D major */
  const melodyUser = ask.seen.find((s) => s.step === "melody").messages.find((m) => m.role === "user").content;
  assert.match(melodyUser, /bar 2: chord C, chord tones/);
  const mel = verse2.melody.filter((n) => n.vel > 0);
  const pcs = mel.map((n) => S.noteMidi(song, "melody", n.deg, n.acc) % 12);
  assert.ok(pcs.includes(0) || pcs.includes(4) || pcs.includes(7), "a chord tone of C on the bar's strong beat");
});

test("no word guesser: the button the user presses picks a new song or an edit (decisions.md section 57)", () => {
  /* "请在这首曲子上加和弦和贝斯" went to a new song because it said 曲子 (owner, 2026-11-21) */
  assert.equal(H.wantsNewSong, undefined);
});

test("the edit prompt names the scale's own chords so a model does not guess Cm in A minor", () => {
  const song = JSON.parse(JSON.stringify(S.newSong(0)));
  song.key = 9; song.scale = "minor";
  const text = ctx.LopdaStudioPrompts.chordTable(song);
  assert.match(text, /0 = Am, 1 = Bdim, 2 = C, 3 = Dm, 4 = Em, 5 = F/);
});

test("skeleton: a plan chord off the key is sent back with the chords the key allows", async () => {
  const bad = { ...planFor(), key: 2, scale: "minor" };
  bad.sections = bad.sections.map((s) => ({ ...s }));
  bad.sections[1].chords = [0, { root: 3, acc: 1, q: "maj" }, 3, 4];
  const good = { ...bad, sections: bad.sections.map((s, i) => (i === 1 ? { ...s, chords: [0, 5, 3, 4] } : s)) };
  const answers = fullAnswers(good);
  const ask = makeAsk((step, messages) => (step === "plan" ? (messages.length > 2 ? good : bad) : answers(step, messages)));
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(2), now: 1000 });
  assert.equal(out.draft, true);
  assert.match(ask.seen[1].messages.at(-1).content, /Ab is outside D minor.*use the scale's own chords or one of/);
});

test("skeleton: a bar may hold two chords, and a minor key may use its VII (12.29)", async () => {
  const plan = { ...planFor(), scale: "minor" };
  plan.sections = plan.sections.map((s) => (s.id === "verse" ? { ...s, chords: [0, 6, 5, [3, 4]], strum: "stabs" } : s));
  const { ask, out } = await skeletonOnce({ seed: 1, plan });
  const chords = (p) => plain(out.song.patterns[p].notes.chords.filter((n) => n.vel > 0).map((n) => [n.t / S.STEP, n.deg]));
  assert.deepEqual(chords(2), [[4, 6], [12, 6]], "VII, strummed");
  assert.deepEqual(chords(4), [[0, 3], [8, 4]], "the pair rings, a half bar each");
  const user = ask.seen[1].messages[1].content;
  assert.match(user, /bar 4: chord \S+, .*; from step 8 chord \S+/);
  const bad = { ...planFor(), sections: plan.sections.map((s) => (s.id === "verse" ? { ...s, chords: [[0, 1, 2]] } : s)) };
  const tries = makeAsk((step, messages, i) => (i === 0 ? bad : fullAnswers(planFor())(step, messages)));
  await H.skeleton({ text: "x", ask: tries, rand: ST.seeded(1), now: 1000 });
  assert.match(tries.seen[1].messages.at(-1).content, /a pair \[a,b\] for two in the bar/);
});

test("skeleton: when the rewrites get worse, the best melody that could be played stands (12.29)", async () => {
  const dull = { bars: [[[0, 0, 0.8], [4, 2, 0.8], [8, 4, 0.8]], { repeat: 1 }, { repeat: 1 }, { repeat: 1 }] };
  let verse = 0;
  const ask = makeAsk((step, messages) => {
    if (step !== "melody" || !/SECTION: verse/.test(messages[1].content)) return fullAnswers(planFor())(step, messages);
    verse++;
    return verse === 1 ? dull : { bars: "sorry" };
  });
  const out = await H.skeleton({ text: "x", ask, rand: ST.seeded(1), now: 1000 });
  assert.equal(verse, 3);
  assert.deepEqual(plain(out.song.patterns[1].notes.melody.map((n) => n.deg)), [0, 2, 4]);
});

test("skeleton: a solo piece has no drums and no chord pad; an imitating section gives the bass the motif a bar later", async () => {
  const plan = planFor();
  plan.sections = plan.sections.map((s) => ({ ...s, groove: "none", strum: "none", bass: "alberti" }));
  plan.sections[1].imitate = true;
  const out = await H.skeleton({ text: "x", ask: makeAsk(fullAnswers(plan)), rand: ST.seeded(6), now: 1000 });
  const song = out.song;
  for (let p = 1; p < 10; p++) {               /* pattern 0 has the listen-back's one ghost note */
    assert.equal(song.patterns[p].notes.drums.length, 0, "no drums in pattern " + p);
    assert.equal(song.patterns[p].notes.chords.length, 0, "no chord pad in pattern " + p);
  }
  /* verse is patterns 1-4: bar 1 keeps the broken chords, bars 2-4 carry the imitation of the melody's bar before */
  assert.equal(song.patterns[1].notes.bass.length, 8, "alberti in the first bar");
  const onsets = song.patterns[2].notes.bass.filter((n) => n.vel > 0).map((n) => n.t / S.STEP);
  assert.deepEqual(JSON.parse(JSON.stringify(onsets)).slice(0, 4), [0, 3, 4, 8]);
  assert.equal(S.validate(song).error, undefined);
});

test("skeleton: card 0 is the request's own style: no card is forced, the stage shows the plan's style name", async () => {
  const plan = { ...planFor(), card: 0, style: "古典", scale: "minor", voices: { melody: "bowed" } };
  const stages = [];
  const out = await H.skeleton({ text: "写一首古典乐", ask: makeAsk(fullAnswers(plan)), rand: ST.seeded(7), now: 1000, onStage: (s) => stages.push(s) });
  assert.equal(out.card.id, "own");
  assert.equal(stages.find((s) => s.id === "card").vars.card, "古典");
  assert.equal(out.song.scale, "minor");
  assert.equal(out.song.swing, 0.5, "no card's swing");
  const noStyle = makeAsk((step, messages) => (step === "plan" ? (messages.length > 2 ? plan : { ...plan, style: "" }) : fullAnswers(plan)(step, messages)));
  await H.skeleton({ text: "x", ask: noStyle, rand: ST.seeded(7), now: 1000 });
  assert.match(noStyle.seen[1].messages.at(-1).content, /with card 0 write style/);
});

/* ---------- score reading ---------- */

function tinyScore(beats = ["1234", "12", "1", "0"]) {
  return { title: "小练习", key: "C", capo: 0, meter: "4/4", bpm: 96, bars: [{ chords: ["C"], beats }] };
}

test("readScore: a good score becomes a song", async () => {
  const stages = [], ask = makeAsk([tinyScore()]);
  const out = await H.readScore({ text: "1=C\nC | 1234 12 1 0", ask, now: 1000, onStage: (s) => stages.push(s) });
  assert.equal(S.validate(out.song).error, undefined);
  assert.equal(out.song.name, "小练习");
  assert.equal(out.bars, 1);
  assert.deepEqual(plain(out.lost), []);
  assert.deepEqual(stages.map((s) => [s.id, s.n]), [["score", undefined]]);
  assert.equal(ask.seen[0].step, "score");
});

test("readScore: strict error asks once more with a 1-based bar and beat", async () => {
  const bad = tinyScore(["1234", "12345", "1", "0"]), stages = [];
  const ask = makeAsk([bad, tinyScore()]);
  const out = await H.readScore({ text: "1=C", ask, now: 1000, onStage: (s) => stages.push(s) });
  assert.equal(S.validate(out.song).error, undefined);
  assert.equal(ask.seen.length, 2);
  assert.match(ask.seen[1].messages.at(-1).content, /bar 1 beat 2/);
  assert.deepEqual(stages.map((s) => [s.id, s.n]), [["score", undefined], ["score", 2]]);
});

test("readScore: two invalid objects fall back to lenient beats and retain lost codes", async () => {
  const bad = tinyScore(["1234", "12345", "1", "0"]);
  const out = await H.readScore({ text: "own exercise", ask: makeAsk([bad, bad]), now: 1000 });
  assert.equal(S.validate(out.song).error, undefined);
  assert.ok(plain(out.lost).includes("beat:1.2"));
  assert.equal(out.bars, 1);
});

test("readScore: two garbage answers reject as unreadable", async () => {
  const ask = makeAsk(["no object", "still not JSON"]);
  await assert.rejects(H.readScore({ text: "score", ask, now: 1000 }), (e) => e.code === "unreadable");
  assert.equal(ask.seen.length, 2);
});

test("readScore: stop stops an ask that never resolves", async () => {
  const ask = makeAsk(() => ({ pending: true }));
  const job = H.readScore({ text: "score", ask, now: 1000 });
  await tick();
  assert.equal(ask.seen.length, 1);
  job.stop();
  await assert.rejects(job, (e) => e.code === "stopped");
  assert.ok(ask.seen[0].promise.wasStopped());
});

test("readScore: a garbage retry falls back to the first usable score object", async () => {
  const bad = tinyScore(["1234", "12345", "1", "0"]);
  const out = await H.readScore({ text: "score", ask: makeAsk([bad, "not JSON"]), now: 1000 });
  assert.equal(S.validate(out.song).error, undefined);
  assert.ok(plain(out.lost).includes("beat:1.2"));
});

test("readScore: an invalid key gets an actionable retry hint and rejects twice", async () => {
  const invalid = { ...tinyScore(), key: "C major" }, ask = makeAsk([invalid, invalid]);
  await assert.rejects(H.readScore({ text: "score", ask, now: 1000 }), (e) => e.code === "unreadable");
  assert.match(ask.seen[1].messages.at(-1).content, /1= key as a note name.*G.*Bb.*F#m/);
});

test("readScore: score pictures are passed as OpenRouter image messages", async () => {
  const images = ["data:image/jpeg;base64,one", "data:image/jpeg;base64,two"];
  const ask = makeAsk([tinyScore()]);
  await H.readScore({ text: "caption", images, ask, now: 1000 });
  const content = ask.seen[0].messages.find((m) => m.role === "user").content;
  assert.ok(Array.isArray(content));
  assert.equal(content[0].type, "text");
  assert.match(content[0].text, /pictures are pages.*in order/i);
  assert.deepEqual(plain(content.slice(1)), images.map((url) => ({ type: "image_url", image_url: { url } })));
});

test("score prompt names chords from an accompaniment staff when none are printed", () => {
  const system = ctx.LopdaStudioPrompts.score({ text: "" })[0].content;
  assert.match(system, /No chord names printed, but an accompaniment staff/);
  assert.match(system, /left hand/);
  assert.match(system, /melody from the top staff only/);
  assert.doesNotMatch(system, /use \[\] when none/, "an empty chord list only when nothing is played under the melody");
});

test("score prompt warns about TAB fret numbers and octave dots", () => {
  const system = ctx.LopdaStudioPrompts.score({ text: "" })[0].content;
  assert.match(system, /fret numbers/i);
  assert.match(system, /octave/i);
  assert.match(system, /above or below/i);
});

test("score prompt: no notes sends nothing new; notes add the fields and the user's words", () => {
  const P = ctx.LopdaStudioPrompts;
  const plainMsgs = plain(P.score({ text: "x" }));
  assert.deepEqual(plain(P.score({ text: "x", note: "  " })), plainMsgs);
  assert.doesNotMatch(plainMsgs[0].content, /NOTES|- shift:|- pick:/);
  const withNote = plain(P.score({ text: "x", images: ["data:image/jpeg;base64,AA"], note: "夹 3 品，分解和弦" }));
  assert.match(withNote[0].content, /shift/);
  assert.match(withNote[0].content, /pick/);
  assert.match(withNote[1].content[0].text, /NOTES: 夹 3 品，分解和弦$/);
});

test("readScore: notes reach the prompt and turn on the note fields", async () => {
  const answer = JSON.stringify({ key: "C", meter: "4/4", shift: 2, accomp: "arpeggio", pick: "R5838583",
    bars: [{ chords: ["C"], beats: ["1", "2", "3", "4"] }] });
  const ask = makeAsk([answer]);
  const out = await H.readScore({ text: "1=C", note: "up a whole tone, broken chords", ask, now: 1000 });
  assert.equal(out.song.key, 2);
  assert.deepEqual(plain(out.lost).slice(0, 2), ["note:shift:+2", "note:arp"]);
  const none = await H.readScore({ text: "1=C", ask: makeAsk([answer]), now: 1000 });
  assert.equal(none.song.key, 0);
  assert.deepEqual(plain(none.lost), []);
});

test("12.31 skeleton: the chords the request names are handed over, asked for once, and played; a still piece is left still", async () => {
  const plan = {
    card: 0, style: "ambient", name: "Two lights", bpm: 60, still: true, key: 6, scale: "mixolydian", kit: "soft", voices: { chords: "strings" },
    sections: [
      { id: "verse", chords: ["F#6/9", "E69"], groove: "none", energy: 0, bass: "whole", melody: true },
      { id: "bridge", chords: ["E6/9", "F#maj9"], groove: "none", energy: 0, bass: "whole", melody: false },
    ],
    order: [["verse", 4], ["bridge", 2], ["verse", 4]],
  };
  const wrong = plain(plan);
  wrong.sections[0].chords = [0, 4]; wrong.sections[1].chords = [0];
  const still = { bars: [[[0, 1, 0.6]], { rest: true }] };
  const ask = makeAsk((step, messages, i) => step === "plan" ? (i ? plan : wrong) : step === "melody" ? still : { reply: "ok", calls: [] });
  const r = await H.skeleton({ ask, text: "F#69 - E69 \u6765\u56de\u7684\u6c1b\u56f4\u97f3\u4e50", rand: ST.seeded(3), now: 1 });
  const user = ask.seen[0].messages.find((m) => m.role === "user").content;
  assert.match(user, /CHORDS THE REQUEST NAMES: F#6\/9, E6\/9/);
  assert.match(user, /key 6 mixolydian/);
  assert.match(ask.seen[1].messages.at(-1).content, /leaves out F#6\/9, E6\/9/);
  assert.equal(ask.seen.length, 4, "plan, plan again, one melody that the critic lets stand, the listen-back");
  assert.match(ask.seen[2].messages.at(-1).content, /STILL PIECE/);
  const names = r.song.song.map((p) => { const n = r.song.patterns[p].notes.chords[0]; return S.chordName(r.song, n.deg, n.q, n.acc).name; });
  assert.equal(names.slice(0, 4).join(" "), "F#6/9 E6/9 F#6/9 E6/9");
  assert.equal(r.song.song.length, 20, "80 seconds at 60 BPM, no second ending added");
  for (const p of r.song.patterns) assert.equal(p.notes.drums.length, 0, "no fill either");

  /* words read as chords by mistake must not block a song: the second answer without them stands */
  const ask2 = makeAsk((step, messages) => step === "plan" ? planFor() : step === "melody" ? melodyAnswer(messages) : { reply: "ok", calls: [] });
  await H.skeleton({ ask: ask2, text: "Gm7b5 please", rand: ST.seeded(3), now: 1 });
  assert.equal(ask2.seen.filter((x) => x.step === "plan").length, 2);
});

test("12.31 edit: a chord by name goes in, and the one the user asked for is not refused for its key", async () => {
  const song = S.newSong(1);
  const calls = [{ tool: "chords", pattern: 0, roots: ["C#maj9"] }];
  const ok = await H.edit({ ask: makeAsk([{ calls, done: true, reply: "done" }]), song, text: "\u7b2c\u4e00\u8282\u6362\u6210 C#maj9" });
  const n = ok.song.patterns[0].notes.chords[0];
  assert.equal(S.chordName(ok.song, n.deg, n.q, n.acc).name, "C#maj9");
});
