// registry/apps/guitar-strum: the lessons, the timeline, the judge and the calibration, with no DOM and no audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../registry/apps/guitar-strum/src/rhythm.js", import.meta.url), "utf8"), ctx);
const R = vm.runInContext("Rhythm", ctx);

test("every level is a bar of 6, 8 or 16 slots with known letters, directions and chords", () => {
  const ids = new Set();
  for (const ls of R.LEVELS) {
    assert.ok(!ids.has(ls.id), `${ls.id}: duplicate id`);
    ids.add(ls.id);
    const bars = ls.test ? ls.from.map((id) => R.lesson(id).bar) : [ls.bar];
    for (const bar of bars) {
      assert.match(bar, /^(?:[DUX-]{6}|[DUX-]{8}|[DUX-]{16})$/, ls.id);
      /* a 4/4 letter's place says its direction; 3/4 and 6/8 are six-slot bars whose letters say it themselves */
      if (R.meterOf(ls) === "4/4") {
        for (let s = 0; s < bar.length; s++) {
          if (bar[s] === "D") assert.equal(s % 2, 0, `${ls.id}: D on an off-beat`);
          if (bar[s] === "U") assert.equal(s % 2, 1, `${ls.id}: U on a beat`);
        }
      } else {
        assert.equal(bar.length, 6, `${ls.id}: a three-beat meter is six eighths`);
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

test("chapter 6 is the threes: 3/4 and 6/8, six slots a bar", () => {
  const ch = R.CHAPTERS.find((c) => c.n === 6);
  assert.deepEqual({ n: ch.n, zh: ch.zh, en: ch.en }, { n: 6, zh: "三拍子", en: "Threes" });
  assert.equal(R.CHAPTERS[R.CHAPTERS.length - 1], ch, "the threes come last");
  const six = R.LEVELS.filter((ls) => ls.chapter === 6);
  assert.deepEqual([...six.map((ls) => ls.id)], ["6-1", "6-2", "6-3", "6-4"]);
  assert.deepEqual([...six.map((ls) => [ls.meter, ls.bar, ls.bpm, ls.pass])],
    [["3/4", "D-D-D-", 80, 110], ["3/4", "D-DUDU", 80, 110], ["6/8", "DDUDDU", 50, 70], ["6/8", "D-UD-U", 50, 70]]);
  for (const ls of six) {
    assert.match(ls.bar, /^[DUX-]{6}$/, ls.id);
    assert.equal(R.meterOf(ls), ls.meter, ls.id);
    assert.equal(ls.chords.length, 4, ls.id);
    const tl = R.timeline(ls, ls.bpm, 0, 2);
    assert.equal(tl.length, 12, ls.id);
    for (const n of tl) {
      assert.equal(n.len, 6, ls.id);
      assert.equal(n.meter, ls.meter, ls.id);
      assert.equal(n.gap, R.slotGap(ls, ls.bpm), ls.id);
    }
  }
});

test("3/4: six eighths over three beats, 30/bpm apart, counted 1 & 2 & 3 &", () => {
  const waltz = R.lesson("6-2");
  assert.equal(R.meterOf(waltz), "3/4");
  assert.equal(R.slotGap(waltz, 80), 30 / 80);
  assert.equal(R.beatSlots(waltz), 2);
  assert.equal(R.beatsPerBar(waltz), 3);
  const tl = R.timeline(waltz, 80, 0, 2);
  assert.equal(tl[1].t, 30 / 80);
  assert.equal(tl[0].gap, 30 / 80);
  assert.equal(tl[6].bar, 1);
  assert.equal(tl[6].t, 6 * (30 / 80), "the next bar starts a bar later, not a beat later");
  assert.deepEqual([...tl.slice(0, 6).map((n) => n.kind + ":" + n.dir)],
    ["strum:d", "ghost:u", "strum:d", "strum:u", "strum:d", "strum:u"]);
  assert.deepEqual([...Array(6)].map((_, s) => R.count(s, 6, "3/4")), ["1", "&", "2", "&", "3", "&"]);
  /* three downs: D on 0, 2, 4 and the hand passes on the others */
  const downs = R.timeline(R.lesson("6-1"), 80, 0, 1);
  assert.deepEqual([...downs.map((n) => n.kind + ":" + n.dir)],
    ["strum:d", "ghost:u", "strum:d", "ghost:u", "strum:d", "ghost:u"]);
});

test("6/8: six eighths over two dotted quarters, 20/bpm apart, D on slot 1 is down, counted 1..6", () => {
  const six8 = R.lesson("6-3");
  assert.equal(R.slotGap(six8, 60), 20 / 60);
  assert.equal(R.beatSlots(six8), 3);
  assert.equal(R.beatsPerBar(six8), 2);
  const tl = R.timeline(six8, 50, 0, 2);
  assert.equal(tl[1].t, 20 / 50);
  assert.equal(tl[0].gap, 20 / 50);
  assert.equal(tl[6].t, 6 * (20 / 50), "a 6/8 bar is two beats of 60/bpm");
  /* D D U D D U: the letters rule, so slot 1 (an "off" slot) is still a down stroke */
  assert.deepEqual([...tl.slice(0, 6).map((n) => n.dir)], ["d", "d", "u", "d", "d", "u"]);
  assert.deepEqual([...tl.slice(0, 6).map((n) => n.kind)], ["strum", "strum", "strum", "strum", "strum", "strum"]);
  assert.deepEqual([...Array(6)].map((_, s) => R.count(s, 6, "6/8")), ["1", "2", "3", "4", "5", "6"]);
  /* the ballad: the second eighth of each group is a gap */
  const ballad = R.timeline(R.lesson("6-4"), 50, 0, 1);
  assert.deepEqual([...ballad.map((n) => n.kind + ":" + n.dir)],
    ["strum:d", "ghost:u", "strum:u", "strum:d", "ghost:d", "strum:u"]);
});

test("6/8 windows at 70 BPM never overlap, and the judge takes them from the notes' own gap", () => {
  const w = R.windows(70, 6, "6/8");
  assert.ok(w.good * 2 < 20 / 70, "one tap can never be near two notes");
  assert.ok(w.perfect <= w.good);
  const notes = R.timeline(R.lesson("6-3"), 70, 0, 2).filter((n) => n.kind !== "ghost");
  const j = R.judge(notes, 70);
  assert.equal(j.windows.good, w.good);
  assert.equal(j.windows.perfect, w.perfect);
  /* 3/4 too: 30/bpm, the eighth bar's gap */
  assert.deepEqual(R.windows(80, 6, "3/4"), R.windows(80, 8));
});

test("the feel of the threes: 3/4 leans on 1 then 2 and 3; 6/8 leans on 1 and a little on 4", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => R.feel(s, null, 6, "3/4").vol), [1, 0.84, 0.86, 0.84, 0.86, 0.84]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => R.feel(s, null, 6, "6/8").vol), [1, 0.84, 0.84, 0.94, 0.84, 0.84]);
  /* no meter means 4/4, exactly as before */
  assert.equal(R.feel(0).vol, 1);
  assert.equal(R.feel(4).vol, 0.94);
});

test("a 4/4 timeline keeps its old times and strokes, hard-coded", () => {
  const tl = R.timeline(R.lesson("2-2"), 70, 0, 2);
  assert.equal(tl.length, 16);
  assert.equal(tl[0].t, 0);
  assert.ok(Math.abs(tl[1].t - 0.42857142857142855) < 1e-12, `eighth gap, got ${tl[1].t}`);
  assert.ok(Math.abs(tl[8].t - 3.4285714285714284) < 1e-12, `bar two, got ${tl[8].t}`);
  assert.deepEqual([tl[0].len, tl[0].meter, tl[0].gap, tl[0].bar], [8, "4/4", 30 / 70, 0]);
  assert.deepEqual([...tl.slice(0, 8).map((n) => [n.slot, n.dir, n.kind[0]])],
    [[0, "d", "s"], [1, "u", "g"], [2, "d", "s"], [3, "u", "s"], [4, "d", "g"], [5, "u", "s"], [6, "d", "s"], [7, "u", "s"]]);
  assert.equal(tl[8].bar, 1);
  /* the sixteenths keep 15/bpm, and the judge the windows of that gap */
  const t16 = R.timeline(R.lesson("5-1"), 60, 0, 1);
  assert.equal(t16[1].t, 15 / 60);
  assert.equal(t16[0].gap, 15 / 60);
  assert.equal(t16[0].len, 16);
  assert.deepEqual(R.judge(t16, 60).windows, R.windows(60, 16));
  /* an eighth run's judge is unchanged by the gap field: same numbers as windows(bpm, 8) */
  assert.deepEqual(R.judge(tl.filter((n) => n.kind !== "ghost"), 70).windows, R.windows(70, 8));
});

