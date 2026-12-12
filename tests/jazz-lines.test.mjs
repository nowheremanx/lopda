// registry/apps/jazz-lines: every exercise is fingered so a hand can play it, every bar holds four beats, and the band
// has a voicing and a bass for every bar. No DOM, no audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
for (const f of ["line.js", "chords.js", "lessons.js", "band.js"]) {
  vm.runInContext(fs.readFileSync(new URL("../registry/apps/jazz-lines/src/" + f, import.meta.url), "utf8"), ctx);
}
const { Line, Lessons, Band } = vm.runInContext("({ Line: Line, Lessons: Lessons, Band: Band })", ctx);
const OPEN = [40, 45, 50, 55, 59, 64];

test("note names", () => {
  assert.equal(Line.midi("C4"), 60);
  assert.equal(Line.midi("Ab4"), 68);
  assert.throws(() => Line.solve(["C7"]), /cannot place/);
});

test("two octaves of C major fit one position, no open strings", () => {
  const r = Line.solve("C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5".split(" "));
  assert.equal(r.shifts, 0);
  assert.ok(r.notes.every((n) => n.f > 0));
});

for (const lesson of Lessons) for (const ex of lesson.exercises) {
  test(`${lesson.id}/${ex.id}: playable line, full bars, a band for every bar`, () => {
    const b = Band.make(ex);
    assert.equal(b.beats, ex.bars.length * 4);
    const perBar = new Map();
    for (const n of b.notes) perBar.set(n.bar, (perBar.get(n.bar) || 0) + n.len);
    for (const [bar, beats] of perBar) assert.equal(beats, 4, `bar ${bar + 1}`);
    for (const n of b.notes) {
      if (n.rest) continue;
      assert.equal(OPEN[n.s] + n.f, n.midi, "sounds the written note");
      const off = n.f - n.p;
      assert.ok(n.f === 0 || (off >= -1 && off <= 4), "within the hand's reach");
      assert.ok(n.string >= 1 && n.string <= 6);
    }
    assert.ok(b.shifts <= 2, `shifts ${b.shifts}`);
    assert.equal(b.bars.length, ex.bars.length);
    for (const bar of b.bars) {
      const fr = bar.voicing.frets.filter((f) => f > 0);
      assert.ok(fr.length >= 3, `${bar.chord}: a voicing`);
      assert.ok(Math.max(...fr) - Math.min(...fr) <= 4, `${bar.chord}: a span a hand can hold`);
      assert.ok(bar.bass[0] >= 28 && bar.bass[1] <= 48, `${bar.chord}: bass range`);
    }
    assert.ok(ex.tip.zh && ex.tip.en && ex.zh && ex.en);
  });
}
