// 狼人杀 / Werewolf step 1: the six-player rules engine and its rule bots (registry/apps/werewolf/src/, docs/design/werewolf.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadEngine, playGame, MODES, SENSE, scenario } from "../tools/werewolf-sim.mjs";

const eng = loadEngine();
/* the engine runs in a vm, so its arrays come from another realm: compare them as JSON */
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
const { WW } = eng;
const FIXED = ["wolf", "wolf", "seer", "witch", "villager", "villager"];
const none = () => [null, null, null, null, null, null];
const votes = (o) => { const v = none(); for (const k in o) v[+k] = o[k]; return { votes: v }; };
function ok(s, a) { const e = WW.act(s, a); assert.equal(e, null, "act " + JSON.stringify(a) + " -> " + e); }
function talk(s) { for (let d = WW.next(s); d && (d.kind === "speak" || d.kind === "last"); d = WW.next(s)) ok(s, { text: "" }); }

test("the deal is the board, shuffled by the seed, and only wolves learn their mates", () => {
  const a = WW.newGame({ seed: 7 }), b = WW.newGame({ seed: 7 }), c = WW.newGame({ seed: 8 });
  eq([...a.roles].sort(), [...FIXED].sort());
  eq(a.roles, b.roles);
  let differs = false;
  for (let i = 9; i < 40 && !differs; i++) differs = JSON.stringify(WW.newGame({ seed: i }).roles) !== JSON.stringify(c.roles);
  assert.ok(differs);
  for (let seat = 0; seat < 6; seat++) {
    const v = WW.view(a, seat);
    eq(v.filter((e) => e.k === "role").map((e) => e.s), [seat]);
    assert.equal(v.some((e) => e.k === "mates"), a.roles[seat] === "wolf");
  }
});

test("a seat never sees another's night: knives to wolves, the victim to the witch, checks to the seer", () => {
  for (const m of MODES) {
    for (let g = 0; g < 40; g++) {
      const s = playGame(eng, 100 + g, scenario(m, 0.5).p).state;
      for (let seat = 0; seat < 6; seat++) {
        const role = s.roles[seat];
        for (const e of WW.view(s, seat)) {
          if (e.k === "end") continue;
          if (e.k === "role") assert.equal(e.s, seat);
          if (e.k === "knife" || e.k === "mates") assert.equal(role, "wolf");
          if (e.k === "victim" || e.k === "witch") assert.equal(role, "witch");
          if (e.k === "check") assert.equal(role, "seer");
        }
      }
    }
  }
});

test("the first night's dead speak last words; the speeches go round from a seat that moves each day", () => {
  const s = WW.newGame({ roles: FIXED });
  ok(s, { target: 5 });
  ok(s, {});
  ok(s, { target: 0 });
  eq(s.events.filter((e) => e.k === "dawn")[0].dead, [5]);
  eq(WW.next(s), { kind: "last", seat: 5, pk: false });
  ok(s, { text: "bye" });
  const order = [];
  for (let d = WW.next(s); d.kind === "speak"; d = WW.next(s)) { order.push(d.seat); ok(s, { text: "" }); }
  eq(order, [0, 1, 2, 3, 4]);
  ok(s, votes({ 0: 2, 1: 2, 2: 1, 3: 1, 4: 1 }));
  eq(WW.next(s), { kind: "last", seat: 1, pk: false });
  ok(s, { text: "" });
  ok(s, { target: 3 }); /* night 2: the save is unused, but the victim is the witch herself */
  const w = WW.next(s);
  assert.equal(w.victim, 3);
  assert.equal(w.canSave, false, "she may save herself on the first night only");
  ok(s, {});
  ok(s, { target: 4 });
  eq(s.events.filter((e) => e.k === "dawn")[1].dead, [3]);
  assert.equal(WW.next(s).kind, "speak", "no last words after the second night");
  assert.equal(WW.next(s).seat, 2, "day 2 starts at seat 1, out, so the next alive seat");
});

test("the witch: one potion a night, no victim once the save is gone, the poison kills at dawn", () => {
  const s = WW.newGame({ roles: FIXED });
  ok(s, { target: 3 });
  const before = JSON.stringify(s);
  assert.equal(WW.act(s, { save: true, poison: 0 }), "both");
  assert.equal(WW.act(s, { poison: 3 }), "poison", "not herself");
  assert.equal(JSON.stringify(s), before, "a refused act changes nothing");
  assert.equal(WW.next(s).canSave, true, "the first night she may save herself");
  ok(s, { save: true });
  ok(s, { target: 4 });
  eq(s.events.filter((e) => e.k === "dawn")[0].dead, []);
  talk(s);
  ok(s, votes({ 0: 5, 1: 5, 2: 0, 3: 0, 4: 0, 5: 0 }));
  talk(s);
  ok(s, { target: 4 });
  const w = WW.next(s);
  assert.equal(w.victim, null);
  assert.equal(w.canSave, false);
  assert.equal(WW.act(s, { save: true }), "save");
  ok(s, { poison: 1 });
  assert.equal(WW.view(s, 3).filter((e) => e.k === "victim").length, 1, "told the victim only on the night she held the save");
  ok(s, { target: 1 });
  eq(s.events.filter((e) => e.k === "dawn")[1].dead, [1, 4]);
  assert.equal(s.winner, "good", "the last wolf and the second villager die together: the good side wins");
});

test("losing both gods loses at once, with no last words", () => {
  const s = WW.newGame({ roles: FIXED });
  ok(s, { target: 2 });
  ok(s, {});
  ok(s, { target: 0 });
  talk(s);
  ok(s, votes({ 0: 3, 1: 3, 3: 0, 4: 3, 5: 3 }));
  assert.equal(s.winner, "wolf");
  assert.equal(WW.next(s), null);
  assert.equal(WW.act(s, {}), "over");
  eq(s.events.at(-1).roles, FIXED);
});

test("a tie: the tied speak again, the others vote between them, a second tie sends nobody out", () => {
  const s = WW.newGame({ roles: FIXED });
  ok(s, { target: 4 });
  ok(s, { save: true });
  ok(s, { target: 0 });
  talk(s);
  assert.equal(WW.act(s, votes({ 0: 0 })), "vote", "nobody votes for themselves");
  ok(s, votes({ 0: 4, 1: 4, 2: 0, 3: 0 }));
  eq(s.tied, [0, 4]);
  const pk = [];
  for (let d = WW.next(s); d.kind === "speak"; d = WW.next(s)) { assert.equal(d.pk, true); pk.push(d.seat); ok(s, { text: "" }); }
  eq(pk, [0, 4]);
  const v = WW.next(s);
  eq(v.seats, [1, 2, 3, 5]);
  eq(v.options, [0, 4]);
  assert.equal(WW.act(s, votes({ 1: 2 })), "vote", "only the tied can be voted for");
  ok(s, votes({ 1: 4, 2: 0 }));
  assert.ok(s.events.some((e) => e.k === "nobody"));
  assert.equal(s.day, 2);
  assert.equal(WW.next(s).kind, "wolf");
});

test("every mode and reading skill plays thousands of legal games to the end, the same way from a saved state", () => {
  for (const m of MODES) {
    for (const x of SENSE) {
      const p = scenario(m, x).p;
      for (let g = 0; g < 60; g++) {
        const o = playGame(eng, 1000 + g, p);
        assert.ok(o.winner === "wolf" || o.winner === "good", o.winner);
        assert.ok(o.days <= 6, "days " + o.days);
      }
    }
  }
  const s = WW.newGame({ seed: 5 });
  const copy = JSON.parse(JSON.stringify(s));
  ok(s, { target: WW.next(s).options[0] });
  ok(copy, { target: WW.next(copy).options[0] });
  eq(copy, s);
});

test("the rule bots only read their own view, apart from the two marked knobs", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("registry/apps/werewolf/src/bots.js", "utf8");
  const peeks = src.split("\n").filter((l) => /s\.roles\[/.test(l));
  assert.ok(peeks.length <= 5, peeks.join("\n"));
  for (const l of peeks) assert.ok(/real|wolf"|r === "wolf"|w = d\.options|g = d\.options/.test(l), l);
});

/* ---------- nine seats: 3 wolves, seer, witch, hunter, 3 villagers (docs/design/werewolf.md) ---------- */
const NINE = ["wolf", "wolf", "wolf", "seer", "witch", "hunter", "villager", "villager", "villager"];
const none9 = () => Array(9).fill(null);
const votes9 = (o) => { const v = none9(); for (const k in o) v[+k] = o[k]; return { votes: v }; };
const fixed9 = (roles = NINE) => WW.newGame({ seed: 1, roles });
/* to the first decision of the given kind, the rest passed with nothing done */
function nightOf(s, wolfTarget, witch = {}, check = 8) {
  ok(s, { target: wolfTarget }); ok(s, witch); if (WW.next(s) && WW.next(s).kind === "seer") ok(s, { target: check });
}
test("nine seats: the board is dealt by the seed, the hunter is a god, a six-seat game is untouched", () => {
  const a = WW.newGame({ seed: 3, seats: 9 });
  eq([...a.roles].sort(), [...NINE].sort());
  assert.equal(a.n, 9);
  assert.equal(WW.newGame({ seed: 3 }).n, 6, "six seats by default");
  eq(WW.newGame({ seed: 3 }).roles, WW.newGame({ seed: 3, seats: 6 }).roles);
  /* a game saved before the boards (n: 6, no board) plays on */
  const old = WW.newGame({ seed: 4 }); delete old.board;
  assert.ok(WW.next(old));
});
test("nine seats: the hunter killed in the night shoots at dawn before last words, and the one shot has none", () => {
  const s = fixed9();
  nightOf(s, 5); /* wolves kill the hunter, seat 6; the witch does nothing */
  let d = WW.next(s);
  assert.equal(d.kind, "shot"); assert.equal(d.seat, 5);
  assert.ok(!d.options.includes(5));
  ok(s, { target: 0 }); /* takes seat 1, a wolf */
  const shotE = s.events.filter((e) => e.k === "shot")[0];
  eq({ s: shotE.s, t: shotE.t }, { s: 5, t: 0 });
  assert.equal(s.alive[0], false);
  d = WW.next(s); assert.equal(d.kind, "last"); assert.equal(d.seat, 5);
  ok(s, { text: "" });
  d = WW.next(s); assert.equal(d.kind, "speak", "the one shot has no last words"); assert.notEqual(d.seat, 0);
});
test("nine seats: a poisoned hunter has no shot; a voted-out hunter shoots, then says last words, the one shot does not", () => {
  const s = fixed9();
  nightOf(s, 6, { poison: 5 }); /* wolves kill seat 7, the witch poisons the hunter */
  assert.notEqual(WW.next(s).kind, "shot");
  assert.ok(!s.events.some((e) => e.k === "shot"));
  const t = fixed9();
  nightOf(t, 6, { save: true }); talk(t);
  ok(t, votes9({ 0: 5, 1: 5, 2: 5, 3: 5, 4: 5, 6: 5, 7: 5, 8: 5 }));
  assert.equal(WW.next(t).kind, "shot");
  ok(t, { target: 1 });
  assert.equal(WW.next(t).seat, 5); ok(t, { text: "" });
  assert.equal(t.phase, "night");
  /* he may also keep his shot */
  const u = fixed9();
  nightOf(u, 5); ok(u, { target: null });
  const kept = u.events.filter((e) => e.k === "shot")[0];
  assert.equal(kept.t, null);
  for (let i = 0; i < 9; i++) assert.equal(WW.view(u, i).some((e) => e.k === "shot"), i === 5, "a shot kept is told to the hunter alone");
  assert.ok(WW.view(t, 0).some((e) => e.k === "shot"), "a shot fired is told to all");
  assert.equal(u.alive.filter((x) => !x).length, 1);
});
test("nine seats: a shot that takes the last wolf ends the game for the good side; the bots play whole games legally", () => {
  const s = fixed9(["wolf", "seer", "witch", "hunter", "villager", "villager", "villager", "villager", "villager"]);
  nightOf(s, 3, {}, 0); /* one wolf only here: the hunter shoots it */
  ok(s, { target: 0 });
  assert.equal(s.winner, "good");
  for (const m of MODES) for (let g = 0; g < 60; g++) {
    const r = playGame(eng, 500 + g, scenario(m, 0.5).p, 9);
    assert.ok(r.winner === "wolf" || r.winner === "good" || r.winner === "draw");
    for (let seat = 0; seat < 9; seat++) for (const e of WW.view(r.state, seat)) {
      if (e.k === "knife" || e.k === "mates") assert.equal(r.state.roles[seat], "wolf");
      if (e.k === "victim" || e.k === "witch") assert.equal(r.state.roles[seat], "witch");
    }
  }
});

/* ---------- twelve seats: the idiot (docs/design/werewolf.md) ---------- */
const B12 = ["wolf", "wolf", "wolf", "wolf", "seer", "witch", "hunter", "idiot", "villager", "villager", "villager", "villager"];
const all12 = (s, t) => { const v = Array(12).fill(null), d = WW.next(s); d.seats.forEach((x) => { if (x !== t && d.options.includes(t)) v[x] = t; }); return { votes: v }; };
function night12(s, target, witch = {}, check = 0) {
  ok(s, { target });
  if (WW.next(s) && WW.next(s).kind === "witch") ok(s, witch);
  if (WW.next(s) && WW.next(s).kind === "seer") ok(s, { target: check });
}
test("twelve seats: the idiot voted out turns his card over and stays, speaks, and neither votes nor is voted on again", () => {
  eq([...WW.newGame({ seed: 5, seats: 12 }).roles].sort(), [...B12].sort());
  const s = WW.newGame({ seed: 1, roles: B12 });
  night12(s, 8, { save: true }); talk(s);
  ok(s, all12(s, 7));
  assert.equal(s.events.filter((e) => e.k === "flip")[0].s, 7);
  assert.ok(!s.events.some((e) => e.k === "out"));
  assert.ok(s.alive[7]);
  assert.equal(WW.next(s).kind, "wolf", "no last words: he is still in, and the night comes");
  assert.ok(WW.next(s).options.includes(7), "the night can still take him");
  night12(s, 8);
  const spoke = [];
  for (let d = WW.next(s); d.kind !== "vote"; d = WW.next(s)) { spoke.push(d.seat); ok(s, { text: "" }); }
  assert.ok(spoke.includes(7));
  const d = WW.next(s);
  assert.ok(!d.seats.includes(7) && !d.options.includes(7));
  const v = Array(12).fill(null); v[0] = 7;
  assert.equal(WW.act(s, { votes: v }), "vote", "a vote on him is refused");
  /* a tie: he does not vote in the runoff either */
  const t = Array(12).fill(null); t[0] = 9; t[1] = 0;
  ok(s, { votes: t }); talk(s);
  eq(WW.next(s).options, [0, 9]);
  assert.ok(!WW.next(s).seats.includes(7));
});
test("twelve seats: the idiot at night, shot or poisoned is out like anyone, and with his card open is still a god to kill", () => {
  const s = WW.newGame({ seed: 1, roles: B12 });
  night12(s, 7);
  assert.ok(!s.alive[7] && !s.events.some((e) => e.k === "flip"));
  const p = WW.newGame({ seed: 1, roles: B12 });
  night12(p, 6, { poison: 7 }); ok(p, { target: null });
  assert.ok(!p.alive[7]);
  const h = WW.newGame({ seed: 1, roles: B12 });
  night12(h, 6); ok(h, { target: 7 });
  assert.ok(!h.alive[7] && !h.events.some((e) => e.k === "flip"));
  /* the other three gods out, the idiot's card open: not over until he is killed */
  const g = WW.newGame({ seed: 1, roles: B12 });
  night12(g, 4, {}, 0); talk(g); ok(g, all12(g, 7));
  night12(g, 5); talk(g); ok(g, all12(g, 6)); ok(g, { target: null }); talk(g);
  assert.equal(g.winner, null);
  ok(g, { target: 7 });
  assert.equal(g.winner, "wolf");
});
test("twelve seats: the bots play whole games legally in every mode, two kill calls a night, and nobody sees another's night", () => {
  for (const m of MODES) for (let g = 0; g < 60; g++) {
    const r = playGame(eng, 900 + g, scenario(m, 0.5).p, 12);
    assert.ok(["wolf", "good", "draw"].includes(r.winner));
    for (const e of r.state.events) if (e.k === "votes") for (const f of r.state.events) if (f.k === "flip" && f.d < e.d) assert.ok(!e.voters.includes(f.s) && !e.votes.includes(f.s));
    for (let seat = 0; seat < 12; seat++) for (const e of WW.view(r.state, seat)) {
      if (e.k === "knife" || e.k === "mates") assert.equal(r.state.roles[seat], "wolf");
      if (e.k === "victim" || e.k === "witch") assert.equal(r.state.roles[seat], "witch");
    }
  }
});

test("what the prompts advise is what wins between rule bots, on every board (tools/werewolf-sim.mjs --plans)", async () => {
  const { loadEngine: load, planRate, PLANS } = await import("../tools/werewolf-sim.mjs");
  const e2 = load(), by = Object.fromEntries(PLANS.map((p) => [p.id, p]));
  for (const seats of [6, 9, 12]) {
    const wolf = (id) => planRate(e2, by[id], 0.55, 1000, 1, seats), usual = wolf("usual");
    assert.ok(wolf("seer-day-2") > usual + 0.05, seats + ": the seer never leaves a rival claim unanswered");
    assert.ok(planRate(e2, by["seer-hides"], 0.55, 2000, 1, seats) < planRate(e2, by["answer-only"], 0.55, 2000, 1, seats) + 0.02, seats + ": with no claim against them the seer may hide a day");
    assert.ok(wolf("no-counter-claim") < usual - 0.05, seats + ": a werewolf claims against the seer");
    assert.ok(wolf("abstain-day-1") > wolf("no-counter-claim") + 0.1, seats + ": a guess is better than an empty vote");
    assert.ok(wolf("no-save") > usual + 0.03, seats + ": the witch saves on night 1");
    assert.ok(wolf("no-poison") > usual + 0.03 && wolf("poison-night-2") < usual, seats + ": the poison is used, and early");
    assert.ok(wolf("finish-gods") > wolf("finish-villagers"), seats + ": after the seer, the gods are nearer than the villagers");
    /* 自刀, once the table trusts whom the witch saved: worth it while she nearly always saves, not when she saves half the time */
    const self = (id, save) => planRate(e2, by[id], 0.55, 1000, 1, seats, save), plain = self("saved-trusted", 1);
    assert.ok(self("self-kill", 1) > plain + 0.05 && self("self-kill", 1) > self("self-kill-claim", 1), seats + ": a quiet werewolf, not the one who claims the seer");
    assert.ok(self("self-kill", 0.5) < self("saved-trusted", 0.5), seats + ": a witch who saves half the time makes it a loss");
  }
});
