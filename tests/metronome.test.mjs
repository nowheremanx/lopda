// registry/apps/metronome/src/beat.js: the beat grid's rules, with no DOM and no audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../registry/apps/metronome/src/beat.js", import.meta.url), "utf8"), ctx);
const B = vm.runInContext("Beat", ctx);

const list = (a, fn) => Array.from(a, fn);
const times = (ev) => list(ev, (e) => +e.t.toFixed(6));

test("DEFAULT is a valid 4/4 bar of eighths at 90 BPM, strong first", () => {
  const d = B.fix(B.DEFAULT);
  assert.ok(d, "DEFAULT survives fix()");
  assert.equal(d.v, 1);
  assert.equal(d.bpm, 90);
  assert.equal(d.beats.length, 4);
  assert.deepEqual(list(d.beats, (b) => b.acc), [0, 1, 1, 1]);
  d.beats.forEach((b) => assert.deepEqual(list(b.sub), [true, true]));
  assert.equal(B.barLen(d), 4 * 60 / 90);
});

test("every preset makes a valid state; the fixed ones set their own beat count", () => {
  assert.equal(B.PRESETS.length, 12);
  const ids = new Set();
  for (const p of B.PRESETS) {
    assert.ok(p.id && p.zh && p.en, p.id + " has both names");
    assert.ok(!ids.has(p.id), p.id + " is unique");
    ids.add(p.id);
    for (const n of [1, 4, 7]) {
      const beats = p.make(n);
      const s = B.fix({ v: 1, bpm: 123, beats });
      assert.ok(s, `${p.id} with ${n} beats is valid`);
      assert.equal(s.bpm, 123, `${p.id} never changes the BPM`);
      for (const b of s.beats) assert.ok(b.sub.length >= 1 && b.sub.length <= 8, p.id + " cells 1-8");
      if (!["syncopation", "waltz", "six-eight"].includes(p.id)) {
        assert.equal(s.beats.length, n, `${p.id} keeps the current beat count`);
      }
    }
  }

  const make = (id, n) => B.PRESETS.find((p) => p.id === id).make(n);
  const triplets = make("triplets", 4);
  assert.equal(triplets.length, 4);
  triplets.forEach((b) => assert.deepEqual(list(b.sub), [true, true, true]));
  const shuffle = make("shuffle", 3);
  shuffle.forEach((b) => assert.deepEqual(list(b.sub), [true, false, true]));
  const off8 = make("offbeat-eighths", 4);
  off8.forEach((b) => assert.equal(b.acc, 3, "the beat itself is silent"));
  const sync = make("syncopation", 6);
  assert.deepEqual(list(sync, (b) => b.acc), [0, 3, 3, 1]);
  assert.equal(sync.length, 4);
  const waltz = make("waltz", 6);
  assert.deepEqual(list(waltz, (b) => b.acc), [0, 2, 2]);
  const six8 = make("six-eight", 6);
  assert.deepEqual(list(six8, (b) => b.acc), [0, 1]);
  six8.forEach((b) => assert.deepEqual(list(b.sub), [true, true, true]));
  const off16 = make("offbeat-sixteenths", 2);
  off16.forEach((b) => {
    assert.equal(b.acc, 3);
    assert.deepEqual(list(b.sub), [true, true, false, true]);
  });
  const quarters = make("quarters", 5);
  assert.equal(quarters.length, 5);
  quarters.forEach((b) => assert.deepEqual(list(b.sub), [true]));
});

test("schedule places each beat's cells at its own subdivision (2 then 3 at 60 BPM)", () => {
  const s = { v: 1, bpm: 60, beats: [
    { acc: 0, sub: [true, true] },
    { acc: 1, sub: [true, true, true] }
  ] };
  assert.equal(B.barLen(s), 2);
  const ev = B.schedule(s, 0, 0, 2);
  assert.deepEqual(times(ev), [0, 0.5, 1, 1.333333, 1.666667]);
  assert.deepEqual(list(ev, (e) => e.beat), [0, 0, 1, 1, 1]);
  assert.deepEqual(list(ev, (e) => e.cell), [0, 1, 0, 1, 2]);
  assert.deepEqual(list(ev, (e) => e.kind), ["strong", "sub", "normal", "sub", "sub"]);
});

test("schedule crosses bar boundaries and keeps the window half-open", () => {
  const s = { v: 1, bpm: 60, beats: [
    { acc: 0, sub: [true, true] },
    { acc: 1, sub: [true, true, true] }
  ] };
  const ev = B.schedule(s, 0, 1.8, 4.2);
  assert.deepEqual(times(ev), [2, 2.5, 3, 3.333333, 3.666667, 4]);
  assert.deepEqual(list(ev, (e) => e.beat), [0, 0, 1, 1, 1, 0]);
  assert.deepEqual(list(ev, (e) => e.cell), [0, 1, 0, 1, 2, 0]);

  /* a window that starts exactly on a bar boundary belongs to the bar that starts there */
  const at = B.schedule(s, 0, 2, 4);
  assert.deepEqual(times(at), [2, 2.5, 3, 3.333333, 3.666667]);
  assert.equal(at[0].kind, "strong");
  /* and the end of the window is excluded */
  assert.ok(!times(B.schedule(s, 0, 0, 2)).includes(2));
});

test("a silent accent skips cell 0 but keeps the beat's other cells; off cells are skipped", () => {
  const silent = { v: 1, bpm: 60, beats: [{ acc: 3, sub: [true, true, true] }] };
  const ev = B.schedule(silent, 0, 0, 1);
  assert.deepEqual(list(ev, (e) => e.cell), [1, 2]);
  assert.ok(ev.every((e) => e.kind === "sub"));

  const off = { v: 1, bpm: 60, beats: [{ acc: 0, sub: [true, false, true] }] };
  const ev2 = B.schedule(off, 0, 0, 1);
  assert.deepEqual(list(ev2, (e) => e.cell), [0, 2]);
  assert.deepEqual(list(ev2, (e) => e.kind), ["strong", "sub"]);

  const kinds = { v: 1, bpm: 60, beats: [
    { acc: 0, sub: [true] }, { acc: 1, sub: [true] }, { acc: 2, sub: [true] }, { acc: 3, sub: [true] }
  ] };
  const ev3 = B.schedule(kinds, 0, 0, 4);
  assert.deepEqual(list(ev3, (e) => e.kind), ["strong", "normal", "weak"]);
  assert.deepEqual(list(ev3, (e) => e.beat), [0, 1, 2]);
});

test("fix clamps numbers, trims extra beats and cells, and rejects bad shapes", () => {
  const hi = B.fix({ v: 1, bpm: 999, beats: [{ acc: 9, sub: Array(10).fill(true) }] });
  assert.equal(hi.bpm, 300);
  assert.equal(hi.beats[0].acc, 3);
  assert.equal(hi.beats[0].sub.length, 8);
  assert.equal(B.fix({ v: 1, bpm: 5, beats: [{ acc: -2, sub: [true] }] }).bpm, 30);
  assert.equal(B.fix({ v: 1, bpm: 90, beats: [{ acc: -2, sub: [true] }] }).beats[0].acc, 0);
  assert.equal(B.fix({ v: 1, bpm: 90, beats: Array(9).fill({ acc: 1, sub: [true] }) }).beats.length, 7);
  assert.equal(B.fix({ v: 1, bpm: 90.6, beats: [{ acc: 1.6, sub: [true] }] }).bpm, 91);
  assert.equal(B.fix({ v: 1, bpm: 90.6, beats: [{ acc: 1.6, sub: [true] }] }).beats[0].acc, 2);

  for (const bad of [
    null, undefined, {}, [], "beat",
    { v: 2, bpm: 90, beats: [{ acc: 0, sub: [true] }] },
    { v: 1, bpm: "90", beats: [{ acc: 0, sub: [true] }] },
    { v: 1, bpm: 90, beats: [] },
    { v: 1, bpm: 90, beats: [{ acc: 0, sub: [] }] },
    { v: 1, bpm: 90, beats: [{ acc: 0, sub: [1] }] },
    { v: 1, bpm: 90, beats: [null] }
  ]) assert.equal(B.fix(bad), null, JSON.stringify(bad));
});

test("tapTempo averages the last up to five taps under 2 s apart", () => {
  assert.equal(B.tapTempo([]), null);
  assert.equal(B.tapTempo([1000]), null);
  assert.equal(B.tapTempo([0, 500, 1000]), 120);
  assert.equal(B.tapTempo([0, 501, 1002, 1503, 2004]), 120);
  /* a gap of 2 s or more starts a new count */
  assert.equal(B.tapTempo([0, 500, 3000]), null);
  assert.equal(B.tapTempo([0, 500, 3000, 3500]), 120);
  /* the last five taps, not six: (500, 1000, 1500, 2000, 2250) is 137 BPM */
  assert.equal(B.tapTempo([0, 500, 1000, 1500, 2000, 2250]), 137);
  /* rounded, and clamped to the metronome's range */
  assert.equal(B.tapTempo([0, 499, 998]), 120);
  assert.equal(B.tapTempo([0, 100, 200]), 300);
  assert.equal(B.tapTempo([0, 2000, 4000]), null);
});
