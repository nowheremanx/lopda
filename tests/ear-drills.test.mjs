// 金耳朵 / Gold Ear (registry/apps/ear-drills): the music in src/theory.js, the piano's samples in src/voice.js, and
// rounds of every drill driven through the app in a loose fake DOM (tests/dom-vm.mjs). Layout and taps in a real
// browser are in tests/e2e-ear-drills.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";
import { bootDom } from "./dom-vm.mjs";

const DIR = join(ROOT, "registry/apps/ear-drills");
const load = (f, name) => new Function(readFileSync(join(DIR, "src", f), "utf8") + `\nreturn ${name};`)();
const Th = load("theory.js", "Theory");
const DRILLS = ["chordHear", "chordSee", "ivHear", "ivSee", "degree"];
const LETTER = (n) => n[0];

test("ear-drills: every level names only known chords and intervals, and no chord pool mixes close and jazz voicings", () => {
  for (const L of Th.CHORD_LEVELS) {
    for (const id of L.pool) assert.ok(Th.qual(id), id);
    const wide = L.pool.map((id) => !!Th.qual(id).wide);
    assert.ok(wide.every((w) => w === wide[0]), L.id);
  }
  for (const L of Th.IV_LEVELS) for (const id of L.pool) assert.ok(Th.iv(id), id);
  for (const q of Th.QUALS) assert.ok(!/[\u2600-\u27BF]/.test(q.btn + q.sym), "sharps and flats are written # and b");
});

test("ear-drills: keys are spelt by letter, one letter per degree", () => {
  const names = (t, minor, degs) => degs.map((d) => Th.key(t, minor).spell(d));
  const maj = Th.DEG_LEVELS[1].degs, min = Th.DEG_LEVELS[2].degs;
  assert.deepEqual(names(60, false, maj), ["C", "D", "E", "F", "G", "A", "B"]);
  assert.deepEqual(names(66, false, maj), ["F#", "G#", "A#", "B", "C#", "D#", "E#"]);
  assert.deepEqual(names(63, true, min), ["Eb", "F", "Gb", "Ab", "Bb", "Cb", "Db"]);
  assert.deepEqual(names(57, true, min), ["A", "B", "C", "D", "E", "F", "G"]);
  assert.equal(Th.key(61, false).name, "Db");
  assert.equal(Th.key(61, true).name, "C#");
  for (let t = 0; t < 12; t++) for (const [minor, degs] of [[false, maj], [true, min]]) {
    const n = names(t, minor, degs);
    assert.equal(new Set(n.map(LETTER)).size, 7, `${t} ${minor}: ${n}`);
    assert.ok(n.every((x) => !/##|bb/.test(x)), `${t} ${minor}: ${n}`);
  }
  assert.deepEqual(names(60, false, Th.DEG_LEVELS[3].degs), ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]);
});

test("ear-drills: questions keep their answer among the choices, change every time, and stay in a comfortable range", () => {
  const rnd = Th.rng(7);
  for (const d of DRILLS) {
    const Ls = Th.levels(d);
    for (let lv = 0; lv < Ls.length; lv++) for (const dir of ["up", "down", "together", "mix"]) {
      let last = null;
      for (let i = 0; i < 120; i++) {
        const q = Th.question(d, lv, rnd, last, dir);
        assert.ok(q.choices.includes(q.answer));
        assert.equal(new Set(q.choices).size, q.choices.length);
        if (d === "chordSee" || d === "ivSee") assert.equal(q.choices.length, 4);
        else assert.equal(q.choices.length, (Ls[lv].pool || Ls[lv].degs).length);
        assert.notEqual(q.answer, last, "never the same answer twice running");
        last = q.answer;
        for (const id of q.choices) {
          const n = q.notes[id];
          assert.ok(n && n.length, `${d} ${id}`);
          for (const m of n) assert.ok(m >= 40 && m <= 84, `${d} ${id} ${m}`);
        }
        if (d === "ivHear" || d === "ivSee") {
          assert.ok(["up", "down", "together"].includes(q.dir));
          const [a, b] = q.notes[q.answer];
          assert.equal(Math.abs(b - a), Th.iv(q.answer).st);
          if (q.dir === "down") assert.ok(a > b);
        }
        if (d === "degree") {
          assert.equal(q.cadence.length, 4);
          const m = q.notes[q.answer][0];
          assert.ok(m >= q.tonic && m < q.tonic + 12);
          assert.ok(q.names[q.answer]);
        }
      }
    }
  }
});

test("ear-drills: the cadence is I IV V7 I with the leading tone, in major and minor", () => {
  const pcs = (c) => [...new Set(c.map((m) => m % 12))].sort((a, b) => a - b);
  const [I, IV, V, I2] = Th.cadence(60, false);
  assert.deepEqual(pcs(I), [0, 4, 7]);
  assert.deepEqual(pcs(IV), [0, 5, 9]);
  assert.deepEqual(pcs(V), [2, 5, 7, 11]);
  assert.deepEqual(I2, I);
  const m = Th.cadence(57, true);
  assert.deepEqual(pcs(m[0]), [0, 4, 9]);
  assert.deepEqual(pcs(m[1]), [2, 5, 9]);
  assert.ok(m[2].some((x) => x % 12 === 8), "V7 in minor has the raised leading tone");
});

test("ear-drills: the piano's samples are finite, start from silence and fade out", () => {
  const V = new Function("var document; " + readFileSync(join(DIR, "src/voice.js"), "utf8") + "\nreturn Voice;")();
  for (const m of [40, 60, 84]) {
    const s = V.render(m, 22050);
    let peak = 0;
    for (const x of s) { assert.ok(Number.isFinite(x)); peak = Math.max(peak, Math.abs(x)); }
    assert.ok(Math.abs(peak - 1) < 1e-6, "normalised to a peak of 1");
    assert.equal(s[0], 0);
    assert.ok(Math.abs(s[s.length - 1]) < 1e-6);
  }
});

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
function boot(lang, data = {}) {
  const on = {}, sounds = [], guard = [];
  const pad = {
    lang, spec: "lopda/1", on: (t, f) => { (on[t] = on[t] || []).push(f); },
    off: (t, f) => { on[t] = (on[t] || []).filter((x) => x !== f); }, isDown: () => false,
    load: (k) => Promise.resolve(k in data ? JSON.parse(JSON.stringify(data[k])) : null),
    save: (k, v) => { data[k] = JSON.parse(JSON.stringify(v)); }, remove: (k) => { delete data[k]; }, exit() {},
    sfx: (n) => sounds.push(n), guard: (g) => guard.push(g),
    music: { play() {}, stop() {} }
  };
  const t = bootDom(join(DIR, "index.html"), { pad, seed: 3 });
  return { t, on, data, sounds, guard, E: () => t.get("window").__ear };
}

for (const lang of ["zh", "en"]) {
  test(`ear-drills: a round of every drill at every level runs to its result and keeps the best score (${lang})`, async () => {
    const a = boot(lang);
    await settle();
    assert.equal(a.E().screen(), "menu");
    for (const d of DRILLS) {
      for (let lv = 0; lv < Th.levels(d).length; lv++) {
        a.E().open(d);
        a.E().level(lv);
        assert.equal(a.E().screen(), "setup");
        a.E().start();
        let right = 0;
        for (let i = 0; i < 10; i++) {
          const R = a.E().round();
          assert.equal(a.E().screen(), "quiz");
          const pick = i % 4 === 3 ? R.q.choices.find((c) => c !== R.q.answer) : R.q.answer;
          if (pick === R.q.answer) right++;
          a.E().tap(pick);
          if (d === "chordSee" || d === "ivSee") { assert.ok(!R.answered, "a see drill waits for Choose"); a.E().go(); }
          assert.ok(R.answered);
          assert.ok(a.E().note().length > 0);
          a.E().tap(R.q.choices[0]);                 /* after answering, a tap only plays */
          a.E().go();
        }
        assert.equal(a.E().screen(), "result");
        assert.equal(a.E().round().ok, right);
        a.t.advance(500);
        const key = d + ":" + lv + (d.startsWith("iv") ? ":up" : "");
        assert.equal(a.data.ear.best[key], right);
        a.E().back();
        assert.equal(a.E().screen(), "menu");
      }
    }
    assert.ok(a.sounds.includes("ok") && a.sounds.includes("err"));
  });
}

test("ear-drills: ◂ during a round asks first, and HOME is guarded only while a round runs", async () => {
  const a = boot("zh");
  await settle();
  a.E().open("ivHear");
  assert.deepEqual(a.guard, []);
  a.E().start();
  assert.equal(a.guard.at(-1), "这一轮还没做完");
  a.E().back();
  assert.equal(a.E().pauseOpen(), true);
  assert.equal(a.E().screen(), "quiz", "the round is still there");
  a.E().back();
  assert.equal(a.E().pauseOpen(), false);
  a.E().back();
  a.E().quit();
  assert.equal(a.E().screen(), "menu");
  assert.equal(a.guard.at(-1), null);
  assert.equal((a.on.back || []).length, 0, "the menu does not take ◂");
});

test("ear-drills: an old or broken save opens at the defaults; level, direction and sound come back", async () => {
  const bad = boot("en", { ear: { v: 1, lv: { chordHear: 99, degree: 2 }, dir: "sideways", vol: 7, best: { "x": -3, "chordHear:0": 8 } } });
  await settle();
  const s = bad.E().save();
  assert.equal(s.lv.chordHear, undefined);
  assert.equal(s.lv.degree, 2);
  assert.equal(s.dir, "up");
  assert.equal(s.vol, 1);
  assert.deepEqual(s.best, { "chordHear:0": 8 });
  const none = boot("zh", { ear: "junk" });
  await settle();
  assert.equal(none.E().screen(), "menu");
});
