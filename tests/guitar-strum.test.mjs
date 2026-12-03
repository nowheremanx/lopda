// registry/apps/guitar-strum: the lessons, the timeline, the judge and the calibration, with no DOM and no audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../registry/apps/guitar-strum/src/rhythm.js", import.meta.url), "utf8"), ctx);
const R = vm.runInContext("Rhythm", ctx);

test("every lesson is a bar of eight slots with known letters and known chords", () => {
  for (const ls of R.LESSONS) {
    assert.match(ls.bar, /^[DUX-]{8}$/, ls.id);
    for (let s = 0; s < 8; s++) {
      const c = ls.bar[s];
      if (c === "D") assert.equal(s % 2, 0, `${ls.id}: D on an off-beat`);
      if (c === "U") assert.equal(s % 2, 1, `${ls.id}: U on a beat`);
    }
    for (const ch of ls.chords) assert.ok(R.CHORDS[ch], `${ls.id}: ${ch}`);
  }
});

test("the timeline puts eighths 30/bpm apart, directions by place", () => {
  const ls = R.lesson("folk"), tl = R.timeline(ls, 60, 10, 2);
  assert.equal(tl.length, 16);
  assert.equal(tl[1].t - tl[0].t, 0.5);
  assert.deepEqual(tl.slice(0, 8).map((n) => n.kind[0] + n.dir).join(" "), "sd gu sd su gd su sd su");
  assert.equal(tl[8].bar, 1);
});

test("the judge: on time, early, late, extra, miss and the wrong kind", () => {
  const ls = R.lesson("chuck"), notes = R.timeline(ls, 60, 0, 1).filter((n) => n.kind !== "ghost");
  const j = R.judge(notes, 60);
  assert.equal(j.tap(0.01, "strum").grade, "perfect");
  assert.equal(j.tap(1.0 - 0.07, "mute").grade, "early");   // the chuck on 2
  assert.equal(j.tap(1.5 + 0.07, "strum").grade, "late");    // the up after it
  assert.equal(j.tap(2.0, "mute").grade, "extra");           // slot 4 is a ghost, nothing to hit
  assert.equal(j.tap(2.5, "mute").grade, "extra");           // a strum slot, the wrong kind
  const missed = j.sweep(10);
  assert.equal(missed.length, notes.length - 3);
  const s = j.summary();
  assert.equal(s.counts.perfect, 1);
  assert.equal(s.extra, 2);
  assert.equal(s.stars, 0);
});

test("a tap is never near two notes, even at 140 BPM", () => {
  const w = R.windows(140);
  assert.ok(w.good * 2 < 30 / 140);
  assert.equal(R.windows(70).good, 0.09);
});

test("a clean run gets three stars only with every direction right", () => {
  const notes = R.timeline(R.lesson("eighths"), 80, 0, 4);
  const j = R.judge(notes, 80);
  notes.forEach((n) => { const r = j.tap(n.t + 0.01, "strum"); j.dir(r.i, n.dir); });
  assert.equal(j.summary().stars, 3);
  const j2 = R.judge(notes, 80);
  notes.forEach((n) => { const r = j2.tap(n.t, "strum"); j2.dir(r.i, "d"); });
  assert.equal(j2.summary().stars, 2);
});

test("calibration takes the median after two warm-up taps", () => {
  const clicks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const taps = [0.3, 1.2, 2.09, 3.1, 4.08, 5.5, 6.1, 7.09];
  const r = R.calibrate(clicks, taps);
  assert.ok(Math.abs(r.offset - 0.09) < 1e-9);
  assert.equal(R.calibrate(clicks, [0, 1, 2]), null);
});

test("the feel: beat 1 strongest, beat 3 next; a demo drifts a little, the player's strokes do not", () => {
  assert.equal(R.feel(0).vol, 1);
  assert.ok(R.feel(4).vol < 1 && R.feel(4).vol > R.feel(2).vol);
  assert.equal(R.feel(3).dt, 0);
  const r = R.rand(7);
  for (let i = 0; i < 200; i++) {
    const f = R.feel(i % 8, r);
    assert.ok(Math.abs(f.dt) <= 0.006 && f.vol > 0.75 && f.vol <= 1.06);
  }
});
