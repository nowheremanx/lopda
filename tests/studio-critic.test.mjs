// runtime/studio-critic.js: the AI's melody moves and a teacher's notes (docs/design/studio.md 12.20.13).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { runScript, read } from "./helpers.mjs";

const ctx = runScript("runtime/studio-song.js");
for (const f of ["studio-styles.js", "studio-tools.js", "studio-critic.js"]) vm.runInContext(read("runtime/" + f), ctx, { filename: "runtime/" + f });
const S = ctx.LopdaSong, K = ctx.LopdaStudioCritic;
const plain = (v) => JSON.parse(JSON.stringify(v));
const song = (key, scale) => Object.assign(plain(S.newSong(0)), { key, scale });
const C4 = [{ root: 0, q: "maj" }, { root: 5, q: "m" }, { root: 3, q: "maj" }, { root: 4, q: "maj" }];

test("expand: repeat with a new end, sequence, invert and rest develop earlier bars", () => {
  const a = [[0, 2, 0.9], [3, 3, 0.7], [8, 4, 0.8]];
  const r = plain(K.expand([a, { repeat: 1, end: [[8, 1, 0.9]] }, { sequence: 1, by: 2 }, { invert: 1 }, { rest: true }]));
  assert.deepEqual(r.bars[1], [[0, 2, 0.9], [3, 3, 0.7], [8, 1, 0.9]]);
  assert.deepEqual(r.bars[2].map((n) => n[1]), [4, 5, 6]);
  assert.deepEqual(r.bars[3].map((n) => n[1]), [2, 1, 0]);
  assert.deepEqual(r.bars[4], []);
  assert.match(K.expand([{ repeat: 1 }]).error, /earlier bar/);
  assert.match(K.expand([a, { sequence: 1, by: 0 }]).error, /by/);
  assert.match(K.expand([[[4, 1], [2, 2]]]).error, /rising/);
});

test("review: a scale run, a broken chord, even notes, no breath and a narrow line each get a note; a good tune none", () => {
  const s = song(0, "major");
  const good = plain(K.expand([[[0, 2, 0.9], [3, 3, 0.7], [4, 4, 0.8], [8, 2, 0.8], [12, 1, 0.7]], { repeat: 1, end: [[8, 4, 0.9]] }, { sequence: 1, by: 1 }, [[0, 2, 0.9], [6, -2, 0.7], [8, 0, 0.9]]]).bars);
  assert.deepEqual(plain(K.review(s, good, C4, [])), []);
  const run = [[[0, 0, 0.8], [2, 1, 0.8], [4, 2, 0.8], [6, 3, 0.8], [8, 4, 0.8], [10, 5, 0.8], [12, 6, 0.8]]];
  const notes = K.review(s, run, C4, []).join(" | ");
  assert.match(notes, /even notes/);
  assert.match(notes, /by step for six notes/);
  const arp = [[[0, 0, 0.8], [3, 2, 0.8], [4, 4, 0.8], [8, 7, 0.8], [12, 4, 0.8], [14, 2, 0.8]], [[0, 0, 0.8], [3, 2, 0.8], [4, 4, 0.8], [8, 7, 0.8], [12, 4, 0.8], [14, 2, 0.8]]];
  assert.match(K.review(s, arp, C4, []).join(" "), /arpeggiates/);
  assert.match(K.review(s, arp, C4, []).join(" "), /never breathes/);
  assert.match(K.review(s, good, C4, [{ id: "verse", bars: good }]).join(" "), /repeats the verse exactly/);
});

test("fitToChord moves the weighty notes onto the new chord; endOtherWay flips the ending", () => {
  const s = song(0, "major");
  const bar = [[0, 0, 0.9], [4, 1, 0.7], [8, 0, 0.9]];
  const f = plain(K.fitToChord(s, bar, { root: 4, q: "maj" }, -3, 9));
  for (const n of [f[0], f[2]]) assert.ok([7, 11, 2].includes(S.noteMidi(s, "melody", n[1], n[3]) % 12), "on G, B or D");
  assert.equal(f[1][1], 1, "a quick note between stays");
  const home = [[0, 4, 0.9], [8, 7, 0.9]];
  const open = plain(K.endOtherWay(s, home, { root: 0, q: "maj" }));
  assert.notEqual(S.noteMidi(s, "melody", open[1][1], open[1][3]) % 12, 0, "home becomes open");
  const back = plain(K.endOtherWay(s, open, { root: 0, q: "maj" }));
  assert.equal(S.noteMidi(s, "melody", back[1][1], back[1][3]) % 12, 0, "open becomes home");
});

test("expand reads an ornament written where acc goes; a half phrase ending on a held beat breathes", () => {
  const r = plain(K.expand([[[0, 2, 0.8, "vib"], [8, 3, 0.8]]]));
  assert.deepEqual(r.bars[0][0], [0, 2, 0.8, 0, "vib"]);
  const s = song(0, "major");
  const bars = [[[0, 2, 0.8], [3, 3, 0.7], [6, 4, 0.8], [8, 2, 0.8], [10, 1, 0.7]], [[0, 2, 0.8], [3, 3, 0.7], [6, 4, 0.8], [12, 1, 0.8]]];
  assert.doesNotMatch(K.review(s, bars, C4, []).join(" "), /breathes/);
});

test("review: semitone turns and crowded or short ornaments get a note (12.25); a whole-tone turn and one held vib do not", () => {
  const s = song(2, "minor");
  /* D minor: degree 4 is A, 5 Bb, 1 E, 2 F; A Bb A and E F E are the semitone turns of the owner's 2026-11-01 tape */
  const turny = [[[0, 4, 0.8], [3, 5, 0.7], [4, 4, 0.8], [8, 1, 0.8], [10, 2, 0.7], [12, 1, 0.8]], [[0, 4, 0.8, 0, "vib"], [8, 2, 0, 0]]];
  assert.match(K.review(s, turny, C4, []).join(" "), /semitone 2 times/);
  /* G A G is a whole tone: no note */
  const whole = [[[0, 3, 0.8], [3, 4, 0.7], [4, 3, 0.8], [8, 1, 0.8], [12, 2, 0.8]], [[0, 4, 0.8, 0, "vib"], [8, 2, 0, 0]]];
  const ok = K.review(s, whole, C4, []).join(" ");
  assert.doesNotMatch(ok, /semitone/);
  assert.doesNotMatch(ok, /ornament/);
  const crowded = [[[0, 4, 0.8, 0, "vib"], [4, 3, 0.8, 0, "vib"], [8, 2, 0.8]], [[0, 1, 0.8, 0, "slide"], [8, 0, 0.8]]];
  assert.match(K.review(s, crowded, C4, []).join(" "), /3 ornaments in 2 bars/);
  const short = [[[0, 4, 0.8], [2, 3, 0.8, 0, "vib"], [4, 2, 0.8]], [[0, 1, 0.8], [8, 0, 0.8]]];
  assert.match(K.review(s, short, C4, []).join(" "), /short note/);
});

test("review: a tune that only follows the chords, a square rhythm, no leap, a top note in every bar each get a note (12.29)", () => {
  const s = song(0, "major");
  /* the owner's complaint, 2026-12-24: the line walks up and down the chord of each bar, on the eighths, from beat 1 */
  const plainTune = [
    [[0, 0, 0.8], [4, 2, 0.8], [6, 4, 0.8], [8, 2, 0.8]], [[0, 5, 0.8], [4, 7, 0.8], [6, 5, 0.8], [8, 2, 0.8]],
    [[0, 3, 0.8], [4, 5, 0.8], [6, 7, 0.8], [8, 5, 0.8]], [[0, 4, 0.8], [4, 6, 0.8], [6, 4, 0.8], [8, 1, 0.8]],
  ];
  const said = K.review(s, plainTune, C4, [], "verse").join(" | ");
  assert.match(said, /only follows the chords up and down/);
  assert.match(said, /rhythm is square/);
  assert.match(K.review(s, [[[0, 2, 0.8], [3, 3, 0.8], [6, 4, 0.8], [8, 3, 0.8]], [[0, 2, 0.8], [3, 3, 0.8], [6, 4, 0.8], [8, 3, 0.8]],
    [[2, 2, 0.8], [6, 4, 0.8]], [[0, 4, 0.8], [8, 2, 0.8]]], C4, []).join(" "), /only moves by small steps.*highest note comes in every bar/);
});

test("review: a chorus must sit above the verse and have its own rhythm (12.29)", () => {
  const s = song(0, "major");
  const verse = [[[0, 1, 0.8], [3, 2, 0.8], [8, 0, 0.8]], [[2, 1, 0.8], [6, 4, 0.8]]];
  const same = [[[0, 2, 0.8], [3, 1, 0.8], [8, 0, 0.8]], [[2, 0, 0.8], [6, 3, 0.8]]];
  const said = K.review(s, same, C4, [{ id: "verse", bars: verse }], "chorus").join(" | ");
  assert.match(said, /no higher than the verse/);
  assert.match(said, /uses the verse's rhythm/);
  const own = [[[0, 7, 0.8], [6, 5, 0.8]], [[3, 8, 0.8], [10, 6, 0.8]]];
  assert.doesNotMatch(K.review(s, own, C4, [{ id: "verse", bars: verse }], "chorus").join(" "), /verse/);
  assert.doesNotMatch(K.review(s, same, C4, [{ id: "verse", bars: verse }], "bridge").join(" "), /higher than the verse/);
});

test("two chords in a bar: the notes from step 8 are read against the second one (12.29)", () => {
  const s = song(0, "major");
  const pair = { root: 0, q: "maj", then: { root: 4, q: "maj" } };
  const f = plain(K.fitToChord(s, [[0, 0, 0.9], [8, 0, 0.9]], pair, -3, 9));
  assert.equal(f[0][1], 0, "C stays over C");
  assert.ok([7, 11, 2].includes(S.noteMidi(s, "melody", f[1][1], f[1][3]) % 12), "and moves to G, B or D over G");
});
