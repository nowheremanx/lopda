// runtime/cardbox.js: the card box's Leitner schedule, today's sitting, and re-imports that match notes by guid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const C = runScript("runtime/cardbox.js", {}).LopdaCardBox;
const plain = (v) => JSON.parse(JSON.stringify(v));

const note = (g, ords, did = "1", m = "10") => ({ g, m, f: [g, g.toUpperCase()], t: [], c: ords.map((o) => [o, did]) });
const DECK = { types: { 10: { name: "Basic", cloze: false, fields: ["Front", "Back"], tmpls: [{ q: "{{Front}}", a: "{{Back}}" }, { q: "{{Back}}", a: "{{Front}}" }] } },
  decks: { 1: "Words", 2: "Words::Verbs", 3: "Other" },
  notes: [note("a", [0, 1]), note("b", [0], "2"), note("c", [0], "3")] };

test("a day turns at 4 in the morning, local time", () => {
  const at = (h, d = 5) => new Date(2026, 11, d, h, 30).getTime();
  assert.equal(C.day(at(3)), C.day(at(23, 4)));
  assert.equal(C.day(at(4)), C.day(at(3)) + 1);
  assert.equal(C.day(at(12, 6)) - C.day(at(12, 5)), 1);
});

test("answers move a card through the five compartments", () => {
  let e = null;
  e = C.answer(e, true, 100); assert.deepEqual(plain(e), [1, 101]);
  e = C.answer(e, true, 101); assert.deepEqual(plain(e), [2, 104]);
  e = C.answer(e, true, 104); assert.deepEqual(plain(e), [3, 111]);
  e = C.answer(e, true, 111); e = C.answer(e, true, 125); assert.deepEqual(plain(e), [5, 155]);
  e = C.answer(e, true, 155); assert.deepEqual(plain(e), [5, 185], "the last compartment keeps it");
  e = C.answer(e, false, 185); assert.deepEqual(plain(e), [1, 186], "forgotten: back to the first");
  assert.deepEqual(plain(C.answer(null, false, 7)), [1, 8]);
});

test("cards are known by guid/ord and filtered by deck with its subdecks", () => {
  const all = C.cards(DECK.notes, DECK.decks, null);
  /* in the chapters' order as the tree shows them (Other, Words, Words::Verbs), the package's order within one */
  assert.deepEqual(plain(all.map((c) => c.k)), ["c/0", "a/0", "a/1", "b/0"]);
  assert.deepEqual(plain(C.cards(DECK.notes, DECK.decks, "Words").map((c) => c.k)), ["a/0", "a/1", "b/0"]);
  assert.deepEqual(plain(C.cards(DECK.notes, DECK.decks, "Words::Verbs").map((c) => c.k)), ["b/0"]);
  assert.deepEqual(plain(C.deckList(DECK)), [{ name: "Other", depth: 0 }, { name: "Words", depth: 0 }, { name: "Words::Verbs", depth: 1 }]);
  /* numbers in chapter names read as numbers */
  assert.deepEqual(plain(C.deckList({ decks: { 1: "NCE::Lesson 10", 2: "NCE::Lesson 2", 3: "NCE::Lesson 1" } }).map((d) => d.name)),
    ["NCE", "NCE::Lesson 1", "NCE::Lesson 2", "NCE::Lesson 10"]);
  assert.deepEqual(plain(C.cards([note("x", [0]), note("y", [0])].map((n, i) => (n.c[0][1] = i + 1, n)), { 1: "L 10", 2: "L 9" }, null).map((c) => c.k)), ["y/0", "x/0"]);
  assert.ok(C.chunkOf("a") >= 0 && C.chunkOf("a") < C.CHUNKS && C.chunkOf("a") === C.chunkOf("a"));
});

test("today's plan: due cards, longest waiting first, then at most 20 new a day", () => {
  const notes = Array.from({ length: 30 }, (_, i) => note("n" + i, [0]));
  const list = C.cards(notes, { 1: "D" }, null);
  const progress = { "n5/0": [2, 50], "n3/0": [1, 48], "n7/0": [3, 60] };
  const p = C.plan(list, progress, 55, 0);
  assert.deepEqual(plain(p.slice(0, 2).map((c) => c.k)), ["n3/0", "n5/0"]);
  assert.equal(p.length, 2 + 20);
  assert.ok(!p.some((c) => c.k === "n7/0"), "not due yet");
  assert.equal(C.plan(list, progress, 55, 15).length, 2 + 5);
  assert.equal(C.plan(list, progress, 55, 25).length, 2);
  assert.deepEqual(plain(C.count(list, progress, 55)), { fresh: 27, box: [0, 1, 1, 1, 0, 0], due: 2, total: 30 });
});

test("a sitting brings a forgotten card back a few cards later until it is known once", () => {
  const list = C.cards(Array.from({ length: 6 }, (_, i) => note("s" + i, [0])), { 1: "D" }, null);
  const progress = {}, s = C.sitting(list, progress, 10), seen = [];
  assert.deepEqual(plain(s.answer(false)), [1, 11]);   /* s0 forgotten */
  while (s.current()) { seen.push(s.current().k); s.answer(true); }
  assert.deepEqual(seen, ["s1/0", "s2/0", "s3/0", "s0/0", "s4/0", "s5/0"]);
  assert.deepEqual(plain(progress["s0/0"]), [1, 11], "known again in the sitting: stays in the first compartment");
  assert.deepEqual(plain(progress["s1/0"]), [1, 11]);
  assert.equal(s.done(), 6);
  /* the last card forgotten comes straight back */
  const p2 = {}, s2 = C.sitting(list.slice(0, 1), p2, 10);
  s2.answer(false); assert.equal(s2.current().k, "s0/0"); s2.answer(false); assert.equal(s2.answer(true), null); assert.equal(s2.left(), 0);
});

test("re-import: matched by guid, notes kept, new ones added, nothing duplicated", () => {
  const boxes = { x: ["a", "b", "c"], y: ["q", "r"] };
  assert.equal(C.match(boxes, ["a", "b", "c"]), "x");
  assert.equal(C.match(boxes, ["a", "b", "c", "d", "e"]), "x", "a newer export with more notes");
  assert.equal(C.match(boxes, ["c", "z1", "z2", "z3", "z4"]), null, "one shared note is not the same deck");
  assert.equal(C.match(boxes, ["new"]), null);
  assert.equal(C.match({}, ["a"]), null);

  const newer = { types: { 10: DECK.types[10], 11: { name: "Cloze", cloze: true, fields: ["Text"], tmpls: [{ q: "{{cloze:Text}}", a: "" }] } },
    decks: { 1: "Words", 4: "Words::New" },
    notes: [{ ...note("a", [0, 1]), f: ["changed", "text"] }, note("d", [0], "4", "11"), note("b", [0], "2")] };
  const r = C.merge(DECK, newer);
  assert.equal(r.added, 1);
  assert.deepEqual(plain(r.deck.notes.map((n) => n.g)), ["a", "b", "c", "d"]);
  assert.deepEqual(plain(r.deck.notes[0].f), ["a", "A"], "a note it has stays as it was");
  assert.equal(r.deck.types[11].name, "Cloze");
  assert.equal(r.deck.decks[4], "Words::New");
  assert.equal(r.deck.decks[2], "Words::Verbs");
  /* the same package again adds nothing */
  assert.equal(C.merge(r.deck, newer).added, 0);
  assert.equal(C.merge(r.deck, newer).deck.notes.length, 4);
  assert.equal(DECK.notes.length, 3, "the kept deck is not changed in place");
});

test("a box is named after its one top-level deck, else the file", () => {
  assert.equal(C.nameOf({ decks: { 1: "JLPT N5::Verbs", 2: "JLPT N5", 3: "Default" } }, "x.apkg"), "JLPT N5");
  assert.equal(C.nameOf({ decks: { 1: "A", 2: "B" } }, "My Deck.apkg"), "My Deck");
  assert.equal(C.nameOf({ decks: {} }, ""), "Cards");
});
