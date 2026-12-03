// registry/apps/guitar-strum: the lessons, the timeline, the judge and the calibration, with no DOM and no audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../registry/apps/guitar-strum/src/rhythm.js", import.meta.url), "utf8"), ctx);
const R = vm.runInContext("Rhythm", ctx);

test("every level is a bar of 8 or 16 slots with known letters, directions and chords", () => {
  const ids = new Set();
  for (const ls of R.LEVELS) {
    assert.ok(!ids.has(ls.id), `${ls.id}: duplicate id`);
    ids.add(ls.id);
    const bars = ls.test ? ls.from.map((id) => R.lesson(id).bar) : [ls.bar];
    for (const bar of bars) {
      assert.match(bar, /^(?:[DUX-]{8}|[DUX-]{16})$/, ls.id);
      for (let s = 0; s < bar.length; s++) {
        if (bar[s] === "D") assert.equal(s % 2, 0, `${ls.id}: D on an off-beat`);
        if (bar[s] === "U") assert.equal(s % 2, 1, `${ls.id}: U on a beat`);
      }
    }
    for (const ch of ls.chords) assert.ok(R.CHORDS[ch], `${ls.id}: ${ch}`);
    if (ls.chapter <= 3) for (const ch of ls.chords) assert.ok(ch === "Em" || ch === "G", `${ls.id}: ${ch} in chapter ${ls.chapter}`);
  }
  for (const ls of R.LEVELS.filter((l) => l.test)) {
    assert.equal(ls.bar, undefined, `${ls.id}: a test has no bar`);
    assert.ok(ls.from.length === 3 || ls.from.length === 4, `${ls.id}: patterns`);
    for (const id of ls.from) {
      const from = R.lesson(id);
      assert.ok(from, `${ls.id}: ${id} exists`);
      assert.equal(from.chapter, ls.chapter, `${ls.id}: ${id} in the same chapter`);
    }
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

test("LESSONS stays the same array as LEVELS, and the three old ids are aliases", () => {
  assert.equal(R.LESSONS, R.LEVELS);
  assert.equal(R.OLD_IDS.eighths, "1-2");
  assert.equal(R.OLD_IDS.folk, "2-2");
  assert.equal(R.OLD_IDS.chuck, "4-2");
  assert.equal(R.lesson("eighths").id, "1-2");
  assert.equal(R.lesson("folk").id, "2-2");
  assert.equal(R.lesson("chuck").id, "4-2");
});

test("a sixteenth timeline steps 15/bpm, directions by slot, len 16 and the 1 e & a counts", () => {
  const ls = R.lesson("5-1"), tl = R.timeline(ls, 60, 10, 1);
  assert.equal(tl.length, 16);
  assert.equal(tl[1].t - tl[0].t, 15 / 60);
  assert.equal(tl[0].len, 16);
  assert.equal(tl[1].len, 16);
  assert.equal(tl[0].dir, "d");
  assert.equal(tl[1].dir, "u");
  assert.equal(tl[2].dir, "d");
  assert.equal(tl[15].dir, "u");
  assert.equal(tl[0].bar, 0);
  assert.equal(R.count(0, 16), "1");
  assert.equal(R.count(1, 16), "e");
  assert.equal(R.count(2, 16), "&");
  assert.equal(R.count(3, 16), "a");
  assert.equal(R.count(4, 16), "2");
  /* an eighth bar keeps its old 30/bpm */
  const te = R.timeline(R.lesson("folk"), 60, 10, 2);
  assert.equal(te[1].t - te[0].t, 0.5);
  assert.equal(te[0].len, 8);
});

test("sixteenth windows never overlap at 75 or 120 BPM, and the judge uses them", () => {
  for (const bpm of [75, 120]) {
    const w = R.windows(bpm, 16);
    assert.ok(w.good * 2 < 15 / bpm, `${bpm}: good windows overlap`);
    assert.ok(w.perfect <= w.good);
    const notes = R.timeline(R.lesson("5-1"), bpm, 0, 1).filter((n) => n.kind !== "ghost");
    const j = R.judge(notes, bpm);
    assert.equal(j.windows.good, w.good);
    assert.equal(j.windows.perfect, w.perfect);
  }
  assert.equal(R.windows(70).good, 0.09);
  assert.equal(R.windows(70).perfect, 0.045);
});

test("a test's bars change every two bars, never repeat back to back, and a seed is deterministic", () => {
  const t = R.lesson("2-T");
  const bars = R.barsFor(t, 8, 5), again = R.barsFor(t, 8, 5);
  assert.equal(bars.length, 8);
  assert.deepEqual([...bars], [...again]);
  for (let i = 0; i < 8; i += 2) assert.equal(bars[i], bars[i + 1], `bar ${i} and ${i + 1} hold one pattern`);
  for (let i = 2; i < 8; i += 2) assert.notEqual(bars[i], bars[i - 2], `pattern changes at bar ${i}`);
  const patterns = new Set(t.from.map((id) => R.lesson(id).bar));
  for (const bar of bars) assert.ok(patterns.has(bar), `${bar} comes from the test's patterns`);
  assert.equal(new Set(bars).size, 4);
  /* a plain level just repeats its bar */
  assert.deepEqual([...R.barsFor(R.lesson("3-3"), 4, 1)], ["--DU-UDU", "--DU-UDU", "--DU-UDU", "--DU-UDU"]);
});

test("unlocking: only the first level on a fresh save; a test or the last level opens the next chapter", () => {
  const fresh = {};
  assert.equal(R.unlocked(fresh, "1-1"), true);
  assert.equal(R.unlocked(fresh, "1-2"), false);
  assert.equal(R.unlocked(fresh, "2-1"), false);
  assert.equal(R.nextLevel(fresh), "1-1");

  const chapter1 = { "1-1": { stars: 1 }, "1-2": { stars: 1 }, "1-3": { stars: 1 }, "1-4": { stars: 1 } };
  assert.equal(R.unlocked(chapter1, "2-1"), true);
  assert.equal(R.unlocked(chapter1, "2-2"), false);
  assert.equal(R.nextLevel(chapter1), "2-1");

  const chapter2 = { ...chapter1, "2-1": { stars: 1 }, "2-2": { stars: 1 }, "2-3": { stars: 1 }, "2-4": { stars: 1 }, "2-T": { stars: 1 } };
  assert.equal(R.unlocked(chapter2, "3-1"), true);
  assert.equal(R.unlocked(chapter2, "3-2"), false);

  /* a level with its own star stays open even when the one before it has none */
  assert.equal(R.unlocked({ "3-2": { stars: 1 } }, "3-2"), true);
});

test("passed: a run below the pass tempo is not kept, one at it is", () => {
  const l = R.lesson("1-1");
  assert.equal(l.pass, 80);
  assert.equal(R.passed(l, 75, 2), false);
  assert.equal(R.passed(l, 80, 1), true);
  assert.equal(R.passed(l, 85, 0), false);
});

test("mapOldSave moves eighths/folk/chuck and keeps the higher stars on a collision", () => {
  const m = R.mapOldSave({ eighths: { stars: 2, bpm: 70 }, chuck: { stars: 1, bpm: 75 } });
  assert.equal(m.eighths, undefined);
  assert.equal(m.chuck, undefined);
  assert.equal(m.folk, undefined);
  assert.equal(m["1-2"].stars, 2);
  assert.equal(m["1-2"].bpm, 70);
  assert.equal(m["4-2"].stars, 1);
  assert.equal(m["4-2"].bpm, 75);
  assert.deepEqual(Object.keys(m).sort(), ["1-2", "4-2"]);
  const c = R.mapOldSave({ folk: { stars: 3, bpm: 90 }, "2-2": { stars: 1, bpm: 80 }, "1-1": { stars: 1, bpm: 80 } });
  assert.equal(c["2-2"].stars, 3);
  assert.equal(c["1-1"].stars, 1);
});

/* ---- the real-guitar judge (0.2.1) against a simulated microphone ----
   A rough model of what PAD.mic reports while a guitar is strummed: each strum is a pick transient (8 dB over the
   ring, gone in 40 ms) and a ring that decays 15 dB a second; an up stroke is 3 dB softer; a chuck is a short click
   that also stops the ring. The level is the RMS of the last 46 ms, read every 50 ms at a random phase, delivered up
   to 15 ms late, in 1/32 steps of -60..0 dB, and sent only when it changed; the microphone adds 60 ms. The point is
   the owner's rule: a player who plays well must get the stars, and one who misses strums must not. */
function micSim({ notes, bpm, play, seed, latency = 0.06, peakDb = -15 }) {
  const r = R.rand(seed);
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); };
  const strokes = play(notes, gauss, r);             // [{t, kind: "strum"|"mute", up}]
  const amp = (db) => Math.pow(10, db / 20);
  const ring = [];                                    // per stroke: start, peak amp, stop (a chuck stops all before it)
  strokes.forEach((s) => {
    if (s.kind === "mute") { ring.forEach((g) => { if (g.stop > s.t) g.stop = s.t + 0.01; }); ring.push({ t: s.t, a: amp(peakDb - 6), stop: s.t + 0.03, click: true }); }
    else ring.push({ t: s.t, a: amp(peakDb - (s.up ? 3 : 0)), stop: Infinity });
  });
  const power = (t) => {
    let p = Math.pow(amp(-55), 2);
    ring.forEach((g) => {
      if (t < g.t || t > g.stop) return;
      const d = t - g.t;
      const body = g.click ? g.a : g.a * Math.pow(10, -15 * d / 20);
      const trans = g.click ? 0 : g.a * amp(8) * Math.max(0, 1 - d / 0.04);
      p += body * body + trans * trans;
    });
    return p;
  };
  const end = notes[notes.length - 1].t + 1, out = [];
  let last = null;
  for (let t = notes[0].t - 1 + r() * 0.05; t < end; t += 0.05) {
    let p = 0; for (let k = 0; k < 46; k++) p += power(t - latency - k / 1000); p /= 46;
    const db = 10 * Math.log10(p), lv = Math.round(Math.max(0, Math.min(1, (db + 60) / 60)) * 32) / 32;
    if (lv !== last) { out.push({ t: t + r() * 0.015, v: lv }); last = lv; }
  }
  out.sort((a, b) => a.t - b.t);
  const gap = notes[1].t - notes[0].t, L = R.listener(gap), on = [];
  out.forEach((x) => { const o = L.feed(x.t, x.v); if (o !== null) on.push(o); });
  return on;
}
/* the calibration the app does: strum with ten clicks, Rhythm.calibrate's median offset */
function micOffset(seed) {
  const clicks = Array.from({ length: 10 }, (_, i) => 1 + i * 60 / 90);
  const notes = clicks.map((t, i) => ({ t, kind: "strum", slot: 0, bar: i, dir: "d" }));
  const on = micSim({ notes, bpm: 90, seed, play: (ns, g) => ns.map((n) => ({ t: n.t + g() * 0.015, kind: "strum" })) });
  return R.calibrate(clicks, on).offset;
}
const good = (ns, g) => ns.filter((n) => n.kind !== "ghost").map((n) => ({ t: n.t + g() * 0.02, kind: n.kind, up: n.dir === "u" }));

test("mic judge: a good player gets two or three stars on every level, at the start and the pass tempo", () => {
  const off = micOffset(5);
  for (const lv of R.LEVELS) {
    for (const bpm of [lv.bpm, lv.pass]) {
      for (const seed of [1, 2, 3]) {
        const notes = R.timeline(lv, bpm, 2, lv.test ? 8 : 4, seed);
        const on = micSim({ notes, bpm, seed: seed * 7 + bpm, play: good }).map((t) => t - off);
        const s = R.micJudge(notes, on);
        assert.ok(s.stars >= 2, `${lv.id} at ${bpm} seed ${seed}: ${s.hits}/${s.total} extra ${s.extra}`);
      }
    }
  }
});

test("mic judge: missing a quarter of the strums, or strumming every gap too, gets no star", () => {
  const off = micOffset(5);
  const lv = R.lesson("2-2"), notes = R.timeline(lv, 80, 2, 4);
  const sloppy = (ns, g, r) => good(ns, g).filter(() => r() > 0.3);
  const s1 = R.micJudge(notes, micSim({ notes, bpm: 80, seed: 9, play: sloppy }).map((t) => t - off));
  assert.equal(s1.stars, 0, `${s1.hits}/${s1.total}`);
  const all = (ns, g) => ns.map((n) => ({ t: n.t + g() * 0.02, kind: "strum", up: n.dir === "u" }));
  const s2 = R.micJudge(notes, micSim({ notes, bpm: 80, seed: 9, play: all }).map((t) => t - off));
  assert.ok(s2.extra >= 6 && s2.stars === 0, `extra ${s2.extra}, stars ${s2.stars}`);
});

test("mic judge: a steady player a beat-and-a-half off the click gets nothing; a chuck slot is never a miss", () => {
  const lv = R.lesson("4-1"), notes = R.timeline(lv, 70, 2, 4);
  const late = (ns, g) => good(ns, g).map((s) => ({ ...s, t: s.t + 0.2 }));
  const off = micOffset(5);
  assert.equal(R.micJudge(notes, micSim({ notes, bpm: 70, seed: 4, play: late }).map((t) => t - off)).stars, 0);
  const noChuck = (ns, g) => good(ns, g).filter((s) => s.kind !== "mute");
  assert.ok(R.micJudge(notes, micSim({ notes, bpm: 70, seed: 4, play: noChuck }).map((t) => t - off)).stars >= 2);
});
