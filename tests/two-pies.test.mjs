// registry/apps/two-pies: the rules (src/model.js) with no DOM, the packed font, and every line of text against the room
// it has on the smallest phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read } from "./helpers.mjs";
import { pack } from "../tools/lopix12-pack.mjs";

const SRC = "registry/apps/two-pies/src/";
const plain = (x) => JSON.parse(JSON.stringify(x));
function load(...files) {
  const ctx = vm.createContext({ atob, PAD: { TONES: ["#1f2a14", "#4a5a32", "#7d8a58", "#a3ad7e"] } });
  for (const f of files) vm.runInContext(read(SRC + f), ctx, { filename: f });
  return ctx;
}
const M = load("model.js").TPModel;
const D = (d) => M.num(d);
const MON = D("2026-12-14");                 /* a Monday */
const PLAN = [["work", 3], ["body", 2], ["family", 2], ["friends", 1], ["hobby", 2]];
function book(from = "2026-10-05") { const s = M.fresh(); M.setPlan(s, D(from), PLAN); return s; }
/* one week of notes: {area: [size, day of the week]...} */
function put(s, mon, o) { for (const [a, list] of Object.entries(o)) for (const [size, d] of list) M.add(s, mon + d, a, size); }

test("two-pies: days are whole numbers, weeks start on Monday, and a day is the player's own calendar day", () => {
  assert.equal(M.str(D("2026-12-26")), "2026-12-26");
  assert.equal(M.dow(D("2026-12-26")), 5);
  assert.equal(M.str(M.monday(D("2026-12-27"))), "2026-12-21");
  assert.equal(M.str(M.monday(D("2027-01-01"))), "2026-12-28");
  assert.equal(M.str(M.today(new Date(2026, 2, 8, 23, 59))), "2026-03-08");
  assert.equal(M.str(M.today(new Date(2026, 2, 9, 0, 1))), "2026-03-09");
});

test("two-pies: a pie counts effort, not notes", () => {
  const s = book();
  put(s, MON, { work: [[1, 0], [1, 1], [1, 2], [1, 3]], family: [[3, 5]] });
  const r = M.week(s, MON);
  assert.deepEqual(plain(r.sum), [4, 0, 4, 0, 0]);
  assert.deepEqual(plain(r.real), [0.5, 0, 0.5, 0, 0]);
  assert.equal(r.n, 5);
});

test("two-pies: a week holds its own seven days and nothing else", () => {
  const s = book();
  M.add(s, MON - 1, "work", 3); M.add(s, MON, "body", 2); M.add(s, MON + 6, "body", 1); M.add(s, MON + 7, "family", 3);
  assert.deepEqual(plain(M.week(s, MON).sum), [0, 3, 0, 0, 0]);
  assert.deepEqual(plain(M.on(s, MON + 6).map((n) => n.a)), ["body"]);
});

test("two-pies: the days a note can be put on: the last seven, so Monday still has yesterday; an older week, that week", () => {
  const now = MON + 7;                                                      /* a Monday */
  assert.deepEqual(plain(M.strip(now, now)), [1, 2, 3, 4, 5, 6, 7].map((d) => MON + d));
  assert.deepEqual(plain(M.strip(now - 6, now)), plain(M.strip(now, now)));
  assert.deepEqual(plain(M.strip(now - 1, now, true)), [0, 1, 2, 3, 4, 5, 6].map((d) => MON + d), "seen from last week's page");
  assert.deepEqual(plain(M.strip(now - 7, now)), [0, 1, 2, 3, 4, 5, 6].map((d) => MON + d));
  const s = book();
  assert.equal(M.oldest(s, now), now - 28, "four weeks back can be filled in, noted or not");
  M.add(s, MON - 70 + 3, "work", 1);
  assert.equal(M.oldest(s, now), MON - 70);
});

test("two-pies: percents are whole and add up to 100", () => {
  for (const v of [[1 / 3, 1 / 3, 1 / 3], [0.52, 0.06, 0.2, 0.08, 0.14], [0.005, 0.995], [1, 0, 0]])
    assert.equal(M.percents(v).reduce((a, b) => a + b, 0), 100, v.join());
  assert.deepEqual(plain(M.percents([0, 0, 0])), [0, 0, 0]);
});

test("two-pies: the sentence: nothing, too few, close, leaning", () => {
  const s = book();
  assert.equal(M.say(M.week(s, MON)).k, "none");
  M.add(s, MON, "work", 3);
  assert.deepEqual(plain(M.say(M.week(s, MON))), { k: "few", n: 1 });
  put(s, MON, { work: [[2, 0]], body: [[3, 0]], family: [[3, 0]], friends: [[2, 0]], hobby: [[3, 0]] });
  assert.equal(M.say(M.week(s, MON)).k, "even");
  put(s, MON, { work: [[3, 0], [3, 0], [3, 0], [3, 0], [3, 0]] });
  const l = M.say(M.week(s, MON));
  assert.equal(l.k, "lean"); assert.equal(l.over, "work"); assert.equal(l.much, true); assert.notEqual(l.under, "work");
});

const FULL = { work: [[3, 0], [3, 1]], body: [[3, 5]], family: [[3, 6]], friends: [[2, 3]], hobby: [[3, 6]] };

test("two-pies: the hint of a week: few, out with how long and which day, rising, even, short", () => {
  const s = book();
  put(s, MON, { work: [[3, 0]] });
  assert.deepEqual(plain(M.hint(s, MON)), { k: "few", n: 1 });

  const o = book();
  for (const w of [5, 4, 3]) put(o, MON - 7 * w, FULL);
  const { body, ...noBody } = FULL;
  for (const w of [2, 1, 0]) put(o, MON - 7 * w, noBody);
  assert.deepEqual(plain(M.hint(o, MON - 14)), { k: "out", area: "body", weeks: 1, day: 5 });
  assert.deepEqual(plain(M.hint(o, MON)), { k: "out", area: "body", weeks: 3, day: 5 });

  const two = book();
  put(two, MON, { work: [[3, 0], [3, 1]], body: [[2, 2], [2, 3]] });
  assert.equal(M.hint(two, MON).area, "family", "of several left out, the one wanted most, first in the plan");
  assert.equal(M.hint(two, MON).day, -1, "no habit to speak of");

  const up = book();
  put(up, MON - 14, { ...FULL, body: [[1, 5]] }); put(up, MON - 7, { ...FULL, body: [[2, 5]] }); put(up, MON, FULL);
  assert.deepEqual(plain(M.hint(up, MON)), { k: "rising", area: "body" });

  const ev = book(); put(ev, MON, FULL);
  assert.equal(M.hint(ev, MON).k, "even");
  const sh = book(); put(sh, MON, { ...FULL, work: [[3, 0], [3, 1], [3, 2], [3, 3]], body: [[1, 5]] });
  assert.equal(M.hint(sh, MON).k, "short"); assert.equal(M.hint(sh, MON).area, "body");
});

test("two-pies: six weeks over the wish asks about the wish, once, and again only six weeks later", () => {
  const s = book("2026-07-06"), asked = [];
  for (let w = 13; w >= 0; w--) put(s, MON - 7 * w, { ...FULL, work: [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4]] });
  for (let w = 13; w >= 0; w--) if (M.hint(s, MON - 7 * w).k === "plan") asked.push(13 - w + 1);
  assert.deepEqual(asked, [6, 12]);
  /* a week with too few notes breaks the run: it says nothing about the wish */
  const gap = book("2026-07-06");
  for (let w = 7; w >= 0; w--) if (w !== 3) put(gap, MON - 7 * w, { ...FULL, work: [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4]] });
  assert.notEqual(M.hint(gap, MON).k, "plan");
});

test("two-pies: a new wish does not change the weeks before it", () => {
  const s = book();
  put(s, MON, FULL);
  M.setPlan(s, MON + 7, [["work", 1], ["body", 1], ["kids", 5]]);
  assert.deepEqual(plain(M.week(s, MON).ids), PLAN.map((x) => x[0]));
  assert.deepEqual(plain(M.week(s, MON + 7).ids), ["work", "body", "kids"]);
  M.setPlan(s, MON + 7, PLAN);
  assert.equal(s.plans.length, 2, "twice in a day is one change");
  /* a day before the first plan: the first plan speaks for it */
  assert.equal(M.planAt(s, MON - 400), s.plans[0]);
});

test("two-pies: last week's review comes once, and not for a week nobody used", () => {
  const s = book(), now = MON + 7 + 2;
  assert.equal(M.due(s, now), null);
  put(s, MON, { work: [[1, 0]] });
  assert.equal(M.due(s, now), MON);
  s.seen = M.str(MON);
  assert.equal(M.due(s, now), null);
  assert.equal(M.due(s, now + 7), null, "the week after was empty");
});

test("two-pies: notes: add, undo, and the notes of a day", () => {
  const s = book();
  const a = M.add(s, MON, "work", 1), b = M.add(s, MON + 1, "body", 2), c = M.add(s, MON, "family", 3, "dinner");
  assert.deepEqual(plain(M.on(s, MON).map((n) => n.i)), [a.i, c.i]);
  M.drop(s, b.i);
  assert.equal(M.find(s, b.i), null);
  assert.equal(s.notes.length, 2);
});

test("two-pies: a damaged or strange save loads what is whole, and a good one comes back as it was", () => {
  assert.deepEqual(plain(M.clean(null)), plain(M.fresh()));
  assert.deepEqual(plain(M.clean("x")), plain(M.fresh()));
  const s = book(); s.names.c1 = "Guitar"; put(s, MON, FULL); M.add(s, MON, "c1", 2, "scales"); s.seen = "2026-12-07";
  assert.deepEqual(plain(M.clean(plain(s))), plain(s));
  const bad = M.clean({ v: 1, seen: 5, names: { c1: "吉他吉他吉他", x: "no", c2: 7 }, plans: [{ from: "2026-13-01", a: PLAN }, { from: "2026-10-05", a: [["work", 3], ["work", 1], ["nope", 2], ["body", 9], ["c1", 2]] }],
    notes: [null, { d: "2026-12-14", a: "work", s: 2 }, { d: "2026-02-30", a: "work", s: 2 }, { d: "2026-12-14", a: "work", s: 4 }, { d: "2026-12-14", a: "gone", s: 1 }] });
  assert.deepEqual(plain(bad.plans), [{ from: "2026-10-05", a: [["work", 3], ["c1", 2]] }]);
  assert.equal(bad.notes.length, 1);
  assert.equal(bad.names.c1, "吉他吉他");
});

test("two-pies: a tick is a note with the size and words written before; without the note there is no tick", () => {
  const s = book(), now = MON + 2;
  const run = M.put(s, { a: "body", t: "Run", s: 2 }), stretch = M.put(s, { a: "body", t: "Stretch", s: 1, r: 1 });
  assert.deepEqual(plain(M.open(s, "body", now).map((x) => x.t)), ["Run", "Stretch"]);
  const n = M.tick(s, "body", run, now), m = M.tick(s, "body", stretch, now);
  assert.deepEqual(plain(n), { i: 1, d: "2026-12-16", a: "body", s: 2, w: "Run", t: run.i });
  assert.equal(M.week(s, MON).sum[1], 3, "both count in the pie");
  assert.deepEqual(plain(M.open(s, "body", now)), []);
  assert.deepEqual(plain(M.open(s, "body", now + 1).map((x) => x.t)), ["Stretch"], "what is done often is there again the next day");
  assert.deepEqual(plain(M.shown(s, "body", now).map((x) => x.t)), ["Run", "Stretch"], "today a done thing still stands there");
  assert.deepEqual(plain(M.shown(s, "body", now + 1).map((x) => x.t)), ["Stretch"]);
  M.drop(s, n.i);
  assert.equal(M.done(s, run.i), false, "the note is gone, so is the tick");
  assert.equal(M.untick(s, stretch.i, now).i, m.i);
  assert.equal(s.notes.length, 0);
});

test("two-pies: a goal shows its next step only", () => {
  const s = book(), g = M.put(s, { a: "hobby", t: "A song", steps: [] });
  assert.deepEqual(plain(M.open(s, "hobby", MON)), []);
  assert.equal(M.shown(s, "hobby", MON).length, 1, "a goal with no steps yet can be reached");
  const [a, b] = ["Verse", "Chorus"].map((t) => M.put(s, { t, s: 2 }, g));
  assert.equal(M.open(s, "hobby", MON)[0], a);
  M.tick(s, "hobby", a, MON);
  assert.equal(M.open(s, "hobby", MON)[0], b);
  M.tick(s, "hobby", b, MON + 1);
  assert.equal(M.next(s, g), null);
  assert.equal(M.shown(s, "hobby", MON + 1).length, 1, "finished today");
  assert.equal(M.shown(s, "hobby", MON + 2).length, 0);
  M.tidy(s, MON + 28); assert.equal(s.todo.length, 1);
  M.tidy(s, MON + 30); assert.equal(s.todo.length, 0, "four weeks later it is let go");
  assert.equal(s.notes.length, 2, "its notes stay");
});

test("two-pies: the area most short of its wish this week comes first", () => {
  const s = book();
  assert.deepEqual(plain(M.order(s, MON).map((o) => o.a)), ["work", "body", "family", "hobby", "friends"], "an empty week: by the wish");
  put(s, MON, { work: [[3, 0]], family: [[2, 0]], hobby: [[1, 0]] });
  assert.equal(M.order(s, MON + 1)[0].a, "body");
  assert.equal(M.order(s, MON + 1).at(-1).a, "work");
});

test("two-pies: what is to do comes back from a save, and damage costs one line", () => {
  const s = book(); const x = M.put(s, { a: "body", t: "Run", s: 2, r: 1 }), g = M.put(s, { a: "hobby", t: "Song", steps: [] }); M.put(s, { t: "Verse", s: 1 }, g);
  M.tick(s, "body", x, MON);
  assert.deepEqual(plain(M.clean(plain(s))), plain(s));
  const bad = M.clean({ v: 1, plans: s.plans, notes: [{ d: "2026-12-14", a: "work", s: 2, t: 99 }],
    todo: [null, { i: 1, a: "nope", t: "x", s: 1 }, { i: 2, a: "body", t: "", s: 1 }, { i: 3, a: "body", t: "ok", s: 9 }, { i: 4, a: "body", t: "fine", s: 1 }, { i: 4, a: "body", t: "twice", s: 1 }, { i: 7, a: "hobby", t: "g", steps: [null, { i: 8, t: "s", s: 1 }, { i: 9, t: "t" }] }] });
  assert.deepEqual(plain(bad.todo), [{ i: 4, a: "body", t: "fine", s: 1 }, { i: 7, a: "hobby", t: "g", steps: [{ i: 8, t: "s", s: 1 }] }]);
  assert.equal(bad.notes[0].t, undefined);
  assert.ok(bad.tn > 8);
});

test("two-pies: a name of the player's own fits a row", () => {
  assert.equal(M.trimName("  my   garden plot "), "my garde");
  assert.equal(M.trimName("一二三四五"), "一二三四");
  assert.equal(M.trimName("   "), "");
});

test("two-pies: src/font.js is what tools/lopix12-pack.mjs makes, with its licence", () => {
  const s = read(SRC + "font.js");
  assert.equal(s, pack(), "run node tools/lopix12-pack.mjs and bundle the app again");
  assert.match(s, /SIL OPEN FONT LICENSE/);
  assert.match(read("registry/apps/two-pies/index.html"), /SIL OPEN FONT LICENSE/, "and the notice ships inside the app");
});

/* a browser-free measure: 331 px is 165 dots; a page's text has 10 px of padding on each side */
test("two-pies: both languages have every line, in letters the packed font holds, and the short ones fit the smallest phone", () => {
  const ctx = load("font.js", "words.js", "px.js"), { TPWords: W, TPx: X } = ctx;
  assert.deepEqual(Object.keys(W.zh).filter((k) => !(k in W.en)), []);
  assert.deepEqual(Object.keys(W.en).filter((k) => !(k in W.zh)), []);
  for (const lang of ["zh", "en"]) {
    const w = W[lang], areas = M.PRESETS.map((id) => w.area[id]), long = areas.reduce((a, b) => (X.width(b) > X.width(a) ? b : a));
    const own = lang === "zh" ? "一二三四" : long;
    const check = (s, room, what) => { assert.ok(X.has(s), `${lang} ${what}: a letter is missing in "${s}"`); assert.ok(X.width(s) <= room, `${lang} ${what}: "${s}" is ${X.width(s)} of ${room}`); };
    assert.equal(areas.filter(Boolean).length, M.PRESETS.length);
    for (const a of areas) check(a, 50, "area");
    check(w.noted(own, w.size[3]) + w.change, 151, "noted"); check(w.dropped(own, w.size[3]) + w.undo, 151, "dropped"); check(w.full, 151, "full");
    for (const d of [w.today, w.yday, w.bday, ...w.days].filter(Boolean)) { check(w.ask(long, d + " 12/26"), 133, "ask"); check(w.which + " " + d + " 12/26", 133, "which"); }
    for (const d of w.dow) check(d, 17, "dow");
    check(w.want + w.change, 64, "the left pie's key"); check(w.week0 + "12/28-3", 105, "the head"); check(w.week1 + "12/28-3", 103, "the head");
    check(w.carry(long), 157, "carry"); check(w.even, 157, "even"); check(w.none, 157, "none"); check(w.few(3), 157, "few");
    if (lang === "zh") check(w.lean("工作", "身体", true), 157, "lean"); else check(w.lean("Work", "Family", true), 157, "lean");
    for (const k of ["noteKey", "todo", "list"]) check(w[k], 41, k);
    for (const k of w.kinds) check(k, 43, "kind");
    check(w.todo + w.todoOrder, 145, "todo"); check(long + w.sumLess, 104, "an area's head"); check(w.thingSize, 155, "thingSize"); check(w.addThing, 140, "addThing");
    for (const k of ["back", "done", "undo", "del", "cancel", "add", "got", "gotThen"]) check(w[k], 70, k);
    for (const k of ["next", "splitDone", "own", "hPlanKey"]) check(w[k], 140, k);
    for (const s of [1, 2, 3]) check(w.size[s] + w.sizeHint[s], 165 - 8 - 12 - 27 - 14, "size " + s);
    const flat = (v) => (typeof v === "string" ? [v] : typeof v === "function" ? [v(own, w.days[5], true), v(own, 3, false)] : v && typeof v === "object" ? Object.values(v).flatMap(flat) : []);
    for (const s of flat(w)) assert.ok(X.has(s), `${lang}: a letter of "${s}" is missing in the packed font`);
  }
});

test("two-pies: text breaks between words and never starts a line with a full stop", () => {
  const X = load("font.js", "px.js").TPx;
  assert.deepEqual(plain(X.wrap("Keep a sliver of next week", 80)), ["Keep a sliver", "of next week"]);
  for (const l of plain(X.wrap("工作连着六周都比想要的多。也许是当初的份定得不合适？", 96))) {
    assert.ok(X.width(l) <= 108, l); assert.doesNotMatch(l, /^[。？，]/);
  }
  assert.ok(X.has("骑车去河边 café 100%"));
  assert.ok(!X.has("饕餮"));
});
