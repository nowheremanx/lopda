// 单王 / Courier: the riding rules, the first minute, the bus, the balance against 小飞, and the real app
// played with a thumb on phone-sized stages. The rules files have no DOM and run in a vm context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT, runScript, PHONE_STAGES } from "./helpers.mjs";
import { boot, mulberry32 } from "./app-vm.mjs";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const DIR = "registry/apps/courier-king/";
const box = { Math }; vm.createContext(box);
for (const f of ["src/00-map.js", "src/10-rules.js"]) vm.runInContext(readFileSync(join(ROOT, DIR, f), "utf8"), box);
const CK = box.CK, DT = 1 / 60;
const go = (R, sec) => { const log = []; for (let i = 0; i < sec * 60 && !R.over; i++) { R.step(DT); log.push(...R.events.splice(0)); } return log; };
const heading = (m) => [Math.round(m.hx) + 0, Math.round(m.hy) + 0];

const TOWNS = CK.TOWNS.map(([k]) => CK[k]);
test("each map is one connected street plan with shops and doors, and no two ways off a corner look the same", () => {
  for (const M of TOWNS) {
    const G = CK.graph(M);
    for (const row of G.D) for (const d of row) assert.ok(d < 1000, "a point nobody can ride to");
    G.out.forEach((x, i) => {
      assert.ok(x.length >= 2, `${M.name}: point ${i} is a dead end`);
      for (const p of x) for (const q of x) if (p !== q) assert.ok(p.x * q.x + p.y * q.y < 0.93, `${M.name}: two ways at ${M.nodes[i]} that a thumb cannot tell apart`);
      /* and a plain swipe can ask for every road: it lies within 45 degrees of up, down, left or right, nearest of all */
      for (const p of x) assert.ok(Array.from({ length: 72 }, (_, k) => k * Math.PI / 36).some((t) => { const c = (q) => q.x * Math.cos(t) + q.y * Math.sin(t); return c(p) > 0.7 && x.every((q) => q === p || c(q) < c(p) - 0.03); }));
    });
    assert.equal(G.places.filter((p) => p.shop).length, M.shops.length);
    assert.ok(G.places.filter((p) => !p.shop).length > 15);
  }
});

test("the first order is won without a single turn, and before the first bus", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const R = CK.run({ seed, day: 1 }); R.begin();
    const log = go(R, 4);
    assert.ok(log.some((e) => e.type === "drop" && e.who === "me"), `seed ${seed}: no drop in four seconds`);
    assert.ok(!log.some((e) => e.type === "bus" || e.type === "crash"));
    assert.equal(R.him.done, 0);
  }
});

test("a swipe waits for the next corner, turns round at once, and still counts just after a corner", () => {
  let R = CK.run({ seed: 2 }); R.begin();
  R.steer(0.1, -1); assert.deepEqual(heading(R.me), [1, 0], "no turn in the middle of a road");
  go(R, 1.2); assert.deepEqual(heading(R.me), [0, -1], "it turned up at the corner");
  R.steer(0, 1); assert.deepEqual(heading(R.me), [0, 1], "the other way is a U-turn, here and now");
  R = CK.run({ seed: 2 }); R.begin();
  const first = R.me.to; let n = 0;
  while (R.me.from !== first && n++ < 300) R.step(DT);
  go(R, 0.05); R.steer(0, -1);
  assert.deepEqual(heading(R.me), [0, -1], "a moment late is not a miss");
});

test("a still finger stops the bike, at once", () => {
  const R = CK.run({ seed: 3 }); R.begin(); go(R, 2);
  R.me.braking = true; go(R, 0.4); assert.equal(R.me.v, 0);
  const x = R.me.x; go(R, 0.5); assert.equal(R.me.x, x);
  R.me.braking = false; go(R, 0.5); assert.ok(R.me.v > 30);
});

test("one bus at a time, its lane dark for over a second first, and only those who cross it are hit", () => {
  let crashes = 0, buses = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const R = CK.run({ seed, day: 1 + seed % 6 }); R.begin(); let since = 0;
    while (!R.over) {
      R.step(DT);
      for (const e of R.events.splice(0)) {
        if (e.type === "bus") { buses++; since = R.t; const c = R.bus; assert.ok(c.s > 0 ? c.p < 0 : c.p > c.way.end, "it starts out of sight"); }
        if (e.type !== "crash") continue;
        crashes++;
        assert.ok(R.bus && R.t - since > 1.2, `hit ${(R.t - since).toFixed(2)} s after the lane went dark`);
        const m = [R.me, ...R.rivals].find((x) => x.who === e.who);
        assert.ok(Math.abs(m.hx * R.bus.hx + m.hy * R.bus.hy) < 0.8, "hit while riding along the avenue");
      }
    }
  }
  assert.ok(buses / 12 > 15 && buses / 12 < 45, `${buses / 12} buses a run`);
  assert.ok(crashes > 12, `only ${crashes} crashes: the bus means nothing`);
});

/* the balance is measured with a box for five, the one everybody had before it was for sale */
/* a scripted rider who looks at the street every `think` seconds and sleeps through `err` of the corners */
function play(seed, { err, think, day = 1, refuse = false, heat = 0, gear = { box: 1 } }) {
  const R = CK.run({ seed, day, heat, gear }), G = R.G, me = R.me, rnd = mulberry32(seed * 31); R.begin();
  let next = 0, seen = -1, asleep = false; const log = [];
  while (!R.over) {
    if (R.t >= next && me.down <= 0) {
      next = R.t + think;
      let goal = null, least = 1e9;
      for (const o of R.orders) {
        if (o.on ? me.bag.length >= R.size : o.by !== me) continue;
        if (refuse && o.on && o.junk) continue;
        const p = o.on ? o.shop : o.home, d = R.far(me, p) - (o.nag && !o.on ? 40 : 0); if (d < least) { least = d; goal = p; }
      }
      const road = me.from * 100 + me.to; if (road !== seen) { seen = road; asleep = rnd() < err; }
      if (goal && !asleep) {
        const via = (n) => Math.min(G.D[n][goal.a] + goal.at, G.D[n][goal.b] + goal.len - goal.at);
        const here = me.from === goal.a && me.to === goal.b ? goal.at - me.d : me.from === goal.b && me.to === goal.a ? goal.len - goal.at - me.d : null;
        if (here !== null) { if (here < 0) R.steer(-me.hx, -me.hy); }
        else if (via(me.from) + me.d + 14 < via(me.to) + me.len - me.d) R.steer(-me.hx, -me.hy);
        else {
          let way = null, best = 1e9;
          for (const w of G.out[me.to]) {
            if (w.to === me.from) continue;
            const c = me.to === goal.a && w.to === goal.b ? goal.at : me.to === goal.b && w.to === goal.a ? goal.len - goal.at : w.len + via(w.to);
            if (c < best) { best = c; way = w; }
          }
          if (me.d > 8) R.steer(way.x, way.y);
        }
      }
    }
    R.step(DT); log.push(...R.events.splice(0));
  }
  R.log = log; return R;
}
test("小飞 beats a sleepy rider, loses to an awake one, and nobody runs dry", () => {
  const wins = (o) => { let n = 0; for (let s = 1; s <= 8; s++) { const R = play(s, o); if (R.me.done > R.him.done) n++; assert.ok(R.me.done >= 10 && R.him.done >= 10, `${R.me.done} : ${R.him.done}`); } return n; };
  assert.ok(wins({ err: 0.45, think: 0.7 }) <= 5);
  assert.ok(wins({ err: 0.03, think: 0.25 }) >= 7);
});

test("winning makes the next day hotter and losing cools it, and a good rider still wins at the start of the endless days", () => {
  const lead = (day, heat, o) => { let n = 0; for (let s = 1; s <= 24; s++) { const R = play(s, { ...o, day, heat }); n += R.me.earn - R.best().earn; } return n / 24; };
  const casual = { err: 0.2, think: 0.5 }, cold = lead(6, CK.HEAT[0], casual), mild = lead(6, 0, casual), hot = lead(6, CK.HEAT[1], casual);
  assert.ok(lead(1, 0, casual) > 5); assert.ok(mild > hot + 20, `${mild} ${hot}`); assert.ok(cold > -60 && hot < cold - 60, `${cold} ${hot}`);
  assert.ok(lead(6, 0, { err: 0.03, think: 0.25 }) > 20);
});

test("day one pays the same for every order; from day two the price goes by the distance; junk and gold come on day three", () => {
  for (const [day, kinds] of [[1, ""], [2, ""], [3, "gold junk"], [4, "gold junk nag"], [5, "gold junk nag"]]) {
    const seen = new Set(), pays = new Set();
    for (let seed = 1; seed <= 6; seed++) {
      const R = CK.run({ seed, day }); R.begin();
      while (!R.over) { if (R.t > 40 && R.t < 40.02) R.gold += day > 2 ? 1 : 0; R.step(DT); for (const e of R.events.splice(0)) if (e.type === "order" || e.type === "gold") { const o = e.o; if (o.junk) { seen.add("junk"); assert.equal(o.pay, 1); } else if (o.gold) { seen.add("gold"); assert.equal(o.pay, CK.TUNE.gold); } else if (o.nag) { seen.add("nag"); assert.ok(o.pay >= 8); } else pays.add(o.pay); } }
    }
    assert.equal([...seen].sort().join(" "), kinds, `day ${day}`);
    if (day === 1) assert.deepEqual([...pays], [CK.TUNE.pay]); else assert.ok(pays.size > 5 && Math.min(...pays) >= 3 && Math.max(...pays) < CK.TUNE.gold, [...pays].join());
  }
});

test("from day three the money lies where the riding is hard: leaning lanes, many corners, the yard; plain streets keep the small orders", () => {
  /* the score: straight on is easy, a leaning lane is not, and it is hardest where both meet */
  const G = CK.graph(CK.SHIPAI), lean = G.places.filter((p) => CK.SHIPAI.roads[p.id].path && !p.shop), shops = G.places.filter((p) => p.shop);
  const mean = (list) => shops.reduce((n, s) => n + list.reduce((m, h) => m + G.hard(s, h), 0) / list.length, 0) / shops.length;
  const plain = G.places.filter((p) => !p.shop && !lean.includes(p)); assert.ok(mean(lean) > 0.6 && mean(plain) < mean(lean) * 0.75, `${mean(lean)} ${mean(plain)}`);
  const B = CK.graph(CK.GUOMAO), all = B.places.flatMap((a) => B.places.map((b) => B.hard(a, b))); assert.ok(all.reduce((a, b) => a + b, 0) / all.length < 0.45, "the first quarter is the plain one");
  assert.equal(CK.day(2).hard, 0); assert.ok(CK.day(3).hard > 0 && CK.day(9, 10).hard > CK.day(3, 0).hard);
  for (const day of [3, 5, 6, 10]) {
    const easy = [], hard = [];
    for (let seed = 1; seed <= 6; seed++) { const R = CK.run({ seed, day, gear: { box: 1 } }); R.begin(); while (!R.over) { R.step(DT); for (const e of R.events.splice(0)) if (e.type === "order" && !e.o.junk && !e.o.nag) { assert.ok(e.o.pay < CK.TUNE.gold); (e.o.hard ? hard : easy).push(e.o.pay); } } }
    const m = (l) => l.reduce((a, b) => a + b, 0) / l.length;
    assert.ok(hard.length > 20 && easy.length > 20 && m(hard) > m(easy) * 1.4, `day ${day}: ${m(hard)} ${m(easy)}`);
  }
});

test("a big win heats the next day by two, a close one by one, and it cools the same way", () => {
  assert.equal(CK.warmer(4, 200, 100), 6); assert.equal(CK.warmer(4, 105, 100), 5); assert.equal(CK.warmer(4, 100, 100), 3); assert.equal(CK.warmer(4, 50, 100), 2);
  assert.equal(CK.warmer(CK.HEAT[1], 200, 100), CK.HEAT[1]); assert.equal(CK.warmer(CK.HEAT[0], 0, 100), CK.HEAT[0]);
});

test("riding past an order's corner refuses it: it stays, and nothing is lost", () => {
  const R = CK.run({ seed: 4, day: 2 }); R.begin(); R.step(DT);
  const o = R.orders[0]; assert.equal(R.look(), o, "straight ahead: its door shows");
  R.steer(0, -1); go(R, 1.1);
  assert.ok(o.on && !R.me.bag.length); assert.notEqual(R.look(), o);
  assert.equal(CK.run({ seed: 4, day: 1 }).look(), null, "day one shows no door before you have the food");
});

test("three junk orders in time bring a gold one, first seen by you; one never brought is called off and costs a point", () => {
  const R = CK.run({ seed: 4, day: 3 }); R.begin(); R.step(DT);
  const place = (o) => Object.assign({ pay: 1, junk: true, gold: false, id: 900 + R.t, on: false, by: R.me, born: 0, limit: 30, due: R.t + 30 }, o);
  const here = () => R.G.places.find((p) => (p.a === R.me.from && p.b === R.me.to) || (p.b === R.me.from && p.a === R.me.to));
  let gold = null;
  for (let n = 1; n <= 3; n++) {
    const p = here(), o = place({ shop: p, home: p }); R.me.bag.push(o); R.orders.push(o); R.me.x = p.x; R.me.y = p.y;
    R.me.d = R.me.from === p.a ? p.at : p.len - p.at;
    R.step(DT); for (const e of R.events.splice(0)) if (e.type === "gold") gold = e.o;
    assert.equal(R.rating, n % 3);
  }
  while (!gold && R.t < 6) { R.step(DT); for (const e of R.events.splice(0)) if (e.type === "gold") gold = e.o; }
  assert.ok(gold && gold.pay > 10);
  assert.ok(!R.rivals.some((m) => m.goal === gold.shop), "the others have not seen it yet");
  R.rating = 2; const far = R.G.places.find((p) => !p.shop && R.far(R.me, p) > 100), o = place({ shop: far, home: far, due: R.t - CK.TUNE.grace - 1 }), had = R.me.earn;
  R.me.bag.push(o); R.orders.push(o); R.step(DT);
  assert.ok(!R.me.bag.includes(o) && !R.orders.includes(o)); assert.equal(R.rating, 1); assert.equal(R.me.earn, had);
});

test("neither taking everything nor refusing all junk wins every time", () => {
  for (const day of [3, 4]) for (const refuse of [false, true]) {
    let won = 0; for (let s = 1; s <= 10; s++) won += play(s, { err: 0.1, think: 0.35, day, refuse }).won() ? 1 : 0;
    assert.ok(won > 0 && won < 10, `day ${day}, ${refuse ? "no junk" : "everything"}: ${won} of 10`);
  }
});

test("催命鬼 waits for nobody: a miss costs a fine and a point, and the bag is free again", () => {
  const R = CK.run({ seed: 4, day: 4 }); R.begin(); R.step(DT);
  const far = R.G.places.find((p) => !p.shop && R.far(R.me, p) > 100), nag = { pay: 12, nag: true, id: 77, on: false, by: R.me, born: 0, limit: 6, due: R.t + 0.1, shop: far, home: far };
  R.me.bag.push(nag); R.orders.push(nag); R.me.earn = 40; R.rating = 1; const log = go(R, 0.3);
  assert.ok(log.some((e) => e.type === "angry" && e.cost === CK.TUNE.fine)); assert.equal(R.me.earn, 40 - CK.TUNE.fine); assert.equal(R.rating, 0); assert.ok(!R.me.bag.includes(nag));
  /* they are worth the hurry, and can be made: most of those taken arrive */
  let taken = 0, angry = 0; for (let s = 1; s <= 6; s++) { const Q = play(s, { err: 0.03, think: 0.25, day: 8 }); taken += Q.log.filter((e) => e.type === "pick" && e.who === "me" && e.o.nag).length; angry += Q.log.filter((e) => e.type === "angry").length; }
  assert.ok(taken > 20 && angry * 4 < taken && angry > 0, `${angry} of ${taken}`);
});

/* put the bus on top of you */
function crash(gear, day = 2) {
  const R = CK.run({ seed: 1, day, gear }); R.begin(); R.me.earn = 100;
  for (let i = 0; i < 60 * 60 && !R.over; i++) { const c = R.bus; if (c && Math.abs(c.hx * R.me.hx + c.hy * R.me.hy) < 0.3) { c.p = c.way.h ? R.me.x : R.me.y; c.x = R.me.x; c.y = R.me.y; c.way = { ...c.way, line: (c.way.h ? R.me.y : R.me.x) }; R.me.earn = 100; }
    R.step(DT); const e = R.events.splice(0).find((q) => q.type === "guard" || (q.type === "crash" && q.who === "me")); if (e) return { R, e }; }
  assert.fail("no bus came");
}
test("a crash costs the doctor's bill; a helmet halves it; a guard takes the hit and is gone", () => {
  assert.equal(crash({}).e.bill, CK.TUNE.bill); assert.equal(crash({ helmet: 1 }).e.bill, Math.round(CK.TUNE.bill / 2)); assert.equal(crash({}, 1).e.bill, 0, "day one is free");
  const { R, e } = crash({ guard: 2 }); assert.equal(e.type, "guard"); assert.equal(R.guard, 1); assert.equal(R.me.down, 0); assert.equal(R.me.earn, 100);
});

test("a motor is faster, an alarm keeps the others in bed, dinner and the livestream stretch a push and a run", () => {
  const top = (gear) => { const R = CK.run({ seed: 1, day: 2, gear }); R.begin(); let v = 0; for (let i = 0; i < 600; i++) { R.step(DT); if (R.me.boost <= 0) v = Math.max(v, R.me.v); } return v; };
  assert.ok(top({ motor: 4 }) > top({}) * 1.05); assert.ok(CK.TUNE.fast * 1.16 < 85, "still a speed for a thumb");
  const out = (gear) => { const R = CK.run({ seed: 1, day: 2, gear }); R.begin(); return go(R, 20).length && R.rivals.map((m) => m.out); };
  const R = CK.run({ seed: 1, day: 2, gear: { early: 3 } }); R.begin(); go(R, 13); assert.ok(R.rivals.some((m) => !m.out)); assert.ok(out({}).every(Boolean));
  assert.ok(CK.run({ gear: { mood: 1 } }).chain > CK.run({}).chain);
});

test("inside the campus everyone walks: slow, no push helps, and riding round is worth a thought", () => {
  const R = CK.run({ seed: 3, day: 6, gear: { motor: 4 } }), G = R.G, me = R.me; R.begin();
  const [from, to] = [[129, 64], [130, 102]].map((q) => G.nodes.findIndex((n) => n[0] === q[0] && n[1] === q[1])), x = G.exit(from, to); assert.ok(x.walk);
  me.from = from; me.to = x.to; me.len = x.len; me.hx = x.x; me.hy = x.y; me.d = 8; me.walk = true; me.v = 80; me.boost = 9;
  go(R, 0.5); assert.ok(me.walk && Math.abs(me.v - CK.TUNE.walk) < 1, `${me.v}`); me.braking = true; go(R, 0.3); assert.equal(me.v, 0);
  for (const p of G.places) if (p.walk) assert.ok(!p.shop); assert.ok(G.places.filter((p) => p.walk).length >= 8);
  let foot = 0; for (let s = 1; s <= 4; s++) { const Q = CK.run({ seed: s, day: 6 }); Q.begin(); while (!Q.over) { Q.step(DT); if (Q.rivals.some((m) => m.walk)) foot++; for (const e of Q.events.splice(0)) if (e.type === "order" && e.o.home.walk && !e.o.junk) assert.ok(e.o.pay >= CK.TUNE.legs + 3); } }
  assert.ok(foot > 600, "the others walk too");
});

test("the later buses: long, fast, and two together with a gap to slip through; always the same warning", () => {
  assert.deepEqual([7, 9, 11].map((n) => CK.day(n).kind), ["long", "fast", "pair"]); assert.equal((CK.day(6).buses || []).length, 0); assert.equal(CK.day(40).buses.length, 3);
  const seen = {};
  for (const day of [7, 9, 11, 13]) for (let seed = 1; seed <= 4; seed++) {
    const R = CK.run({ seed, day }); R.begin(); let since = 0, bus = null;
    while (!R.over) { R.step(DT); for (const e of R.events.splice(0)) { if (e.type === "bus") { since = R.t; bus = e.bus; seen[bus.kind] = bus; } if (e.type === "crash") assert.ok(R.t - since > 1.2, `${bus.kind}: ${R.t - since}`); } }
  }
  assert.deepEqual(Object.keys(seen).sort(), ["", "fast", "long", "pair"]); assert.ok(seen.long.len > 40 && seen.fast.v > 140 && seen.pair.gap > 60);
  /* the gap between the two is open for longer than it takes to cross the lane */
  assert.ok((seen.pair.gap - seen.pair.len) / seen.pair.v > 8 / CK.TUNE.slow);
});

test("money over many days: nobody is locked in debt, a casual rider's bike gets better, and it is never bought out in a week", () => {
  const career = (o, seed) => {
    let cash = 0, heat = 0, wins = 0; const g = { guard: 0, helmet: 0, motor: 0, box: 0, early: 0 }, at = [];
    for (let day = 1; day <= 24; day++) {
      for (const w of ["guard", "helmet", "motor", "box", "early"]) { const p = CK.price(w, g[w], day); if (p && cash >= p) { cash -= p; g[w]++; } }
      const R = play(seed * 100 + day, { ...o, day, heat, gear: g }), bill = CK.bill(R, R.won(), { day, wins, goal: 0, own: g.motor > 3 }); g.guard = R.guard;
      if (R.won()) wins++; if (day > 3) heat = CK.warmer(heat, R.me.earn, R.best().earn);
      cash = Math.max(0, cash + bill.total); at.push(g.motor + g.early + g.helmet);
    }
    return { at, wins, cash };
  };
  const good = career({ err: 0.03, think: 0.25 }, 1), casual = career({ err: 0.2, think: 0.5 }, 2), poor = career({ err: 0.4, think: 0.7 }, 3);
  assert.ok(good.at[6] < 8, `everything by day seven: ${good.at}`); assert.ok(casual.at[23] > 3, `${casual.at}`); assert.ok(casual.wins > 5 && casual.wins < 21, `${casual.wins}`); assert.ok(poor.at[23] >= 1, `${poor.at}`);
});

test("the box is gear: it holds what it says, a bigger one brings more orders for everybody, and a year wears it down to five", () => {
  const B = CK.TUNE.boxes; assert.equal(B.join(), "3,5,6,8"); assert.equal(CK.SHOP.box.price.length, B.length - 1);
  B.forEach((n, box) => {
    const R = CK.run({ seed: 4, day: 2, gear: { box } }); assert.equal(R.size, n); R.begin();
    const me = R.me, p = R.G.places.find((q) => q.shop), at = { shop: p, home: R.G.places.find((q) => !q.shop), by: me, on: false, due: 99, limit: 99, born: 0, pay: 5 };
    for (let i = 0; i < n; i++) { me.bag.push({ ...at, id: 100 + i }); }
    /* stand at a shop with an order waiting: it stays there, and the game says why */
    R.orders.length = 0; const o = { ...at, id: 200, on: true, by: null }; R.orders.push(o); Object.assign(me, { from: p.a, to: p.b, d: p.at, v: 0, braking: true }); const x = R.G.exit(p.a, p.b); Object.assign(me, { len: x.len, hx: x.x, hy: x.y });
    let log = go(R, 0.1); assert.ok(o.on && log.some((e) => e.type === "full"), `a box of ${n} took one more`); assert.equal(R.look(), null);
    me.bag.pop(); log = go(R, 0.1); assert.ok(!o.on && me.bag.length === n, `a box of ${n} holds ${n}`);
  });
  /* on the first day all orders pay the same and the box changes nothing but its room; later the app sends more, never only to you */
  assert.equal(CK.run({ day: 1, gear: { box: 3 } }).calls, 0); assert.equal(CK.run({ day: 20, gear: { box: 1 } }).calls, 0, "five orders is the game as it was");
  const day = (box) => { let n = 0, theirs = 0; for (let seed = 1; seed <= 6; seed++) { const R = play(seed, { err: 0.2, think: 0.5, day: 12, gear: { box } }); n += R.log.filter((e) => e.type === "order").length; theirs += R.rivals.reduce((a, m) => a + m.earn, 0); } return [n, theirs]; };
  const five = day(1), eight = day(3); assert.ok(eight[0] > five[0] * 1.2, `${five} ${eight}`); assert.ok(eight[1] > five[1], "the others earn on it too");
  const worn = (box) => { const s = { tens: 100, book: 0, house: 0, gear: { motor: 0, helmet: 0, box } }, L = CK.settle(s); assert.equal(L.box, box); return s.gear.box; };
  assert.equal([0, 1, 2, 3].map(worn).join(), "0,1,1,2");
});

test("a rider from before the box was for sale keeps a box for five; a new one starts with three, and sees every yuan it costs", async () => {
  for (const saved of [{ v: 1, day: 2, best: [9] }, { v: 3, day: 12, cash: 90, gear: { motor: 1 } }, { v: 4, day: 30, cash: 90, gear: {}, year: 2 }, { v: 4, day: 30, cash: 90, year: 2 }]) {
    const { S, app, run } = start(331, 473, "zh", saved); await settle(); run(0.2); assert.equal(app.ctx.get("SAVE").gear.box, 1, JSON.stringify(saved)); app.ctx.get("fresh")(); assert.equal(S().run.size, 5);
  }
  const { S, app, run, heard } = start(331, 473, "zh", { v: 4, day: 3, cash: 1000, wins: 2, gear: { box: 0 }, year: 0 }); await settle(); run(0.2);
  const k = app.ctx.get("SAVE"), st = app.ctx.get("game").stage; assert.equal(k.gear.box, 0);
  const tap = (x, y) => { app.pointerRaw("pointerdown", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); app.pointerRaw("pointerup", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); };
  let cash = 1000; for (const [i, said] of [[0, "能装 5 单了"], [1, "装 6 单，平台也多派单"], [2, "装 8 单，平台也多派单"]]) {
    const cost = CK.SHOP.box.price[i]; tap(120, 125); assert.equal(k.gear.box, i + 1); assert.equal(k.cash, cash -= cost); assert.equal(S().toast.text, said); assert.equal(S().bought.n, cost); assert.equal(heard.saves.at(-1).gear.box, i + 1); run(0.1);
  }
  tap(120, 125); assert.equal(k.gear.box, 3); assert.equal(k.cash, cash); assert.equal(heard.sfx.at(-1), "err");
  for (const lang of ["zh", "en"]) {
    const a = start(331, 473, lang).app, g = a.ctx.get("game").g, things = a.ctx.get("THINGS"), words = a.ctx.get("words");
    for (const w of things) for (let have = 0, n = CK.SHOP[w].price.length; have <= n; have++) {
      const say = words(w, have), price = CK.price(w, have, 95), line = w === "box" && !price ? say[4] : say[1];
      assert.ok(4 + g.measure(line) <= 77 - 2 - 3 * n, `${line} runs into its marks`); assert.ok(4 + g.measure(say[0]) + 4 <= 74 - g.measure(price ? "￥" + price : lang === "zh" ? "满" : "MAX"), `${say[0]} runs into its price`);
      for (const t of say.slice(2, 4)) if (t) assert.ok(g.measure(t) <= 156, t);
    }
  }
  app.ctx.get("fresh")(); assert.equal(S().run.size, 8); assert.equal(start(331, 473).S().run.size, 3, "day one");
  /* the year's end takes a level and says so */
  k.day = 21; app.ctx.get("yearEnd")(); assert.equal(k.gear.box, 2); assert.ok(app.ctx.get("accounts")(k.last).some((r) => r && r[0] === "后备箱旧了一级" && r[1] === "8 > 6"));
  k.gear.box = 1; app.ctx.get("yearEnd")(); assert.equal(k.gear.box, 1); assert.ok(!app.ctx.get("accounts")(k.last).some((r) => r && r[0].startsWith("后备箱")));
});

test("老周 lets the bus go by and only takes what is on his way; 学霸 stands where the next order comes", () => {
  let zhou = 0, fei = 0, camps = 0, right = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const R = CK.run({ seed, day: 3 }); R.begin(); let at = null;
    while (!R.over) {
      R.step(DT);
      for (const e of R.events.splice(0)) {
        if (e.type === "crash") { if (e.who === "zhou") zhou++; if (e.who === "fei") fei++; }
        if (e.type === "camp") { camps++; at = R.next; }
        if (e.type === "order" && at) { if (e.o.shop === at) right++; at = null; }
      }
    }
    const done = (w) => R.rivals.find((m) => m.who === w).done;
    assert.ok(done("zhou") > 3 && done("xue") > 8, `${done("zhou")} ${done("xue")}`);
  }
  assert.ok(zhou * 3 <= fei, `老周 fell ${zhou} times, 小飞 ${fei}`);
  assert.ok(camps > 12 && camps - right <= 6, `${right} of ${camps} waits were right`);
});

test("five drops in a run clear the avenues: no new bus, and the one on the road does not touch you", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const R = CK.run({ seed }); R.begin(); R.step(DT);
    R.me.chain = 4; R.me.lastDrop = 0;
    const log = []; while (!R.me.done && R.t < 4) { R.step(DT); log.push(...R.events.splice(0)); }
    assert.ok(log.some((e) => e.type === "wave")); assert.ok(R.wave > 5);
    const crashes = R.me.crashes, late = []; R.busIn = 0;
    while (R.wave > 0.1) { R.step(DT); late.push(...R.events.splice(0)); }
    assert.ok(!late.some((e) => e.type === "bus")); assert.equal(R.me.crashes, crashes);
    late.length = 0; for (let i = 0; i < 60; i++) { R.step(DT); late.push(...R.events.splice(0)); }
    assert.ok(late.some((e) => e.type === "bus"), "the buses go on afterwards");
  }
});

/* ---- the app itself ---- */
const LoGame = runScript("sdk/lo-game.js").LoGame;
function start(w, h, lang = "zh", saved = null, cover = false) {
  const heard = { sfx: [], songs: [], saves: [] }, hands = {};
  const pad = { lang, on(t, f) { hands[t] = f; }, off() {}, isDown: () => false, guard() {}, sfx: (s) => heard.sfx.push(s), music: { play: (s) => heard.songs.push(s), stop() {} }, save: (k, v) => heard.saves.push(JSON.parse(JSON.stringify(v))), load: () => Promise.resolve(saved) };
  const app = boot(join(ROOT, DIR, "index.html"), { pad, seed: 5, now: 1.8e12, stage: { w, h } });
  const S = () => app.ctx.get("S");
  if (!cover) app.ctx.get("enter")();       /* past the first screen, before the save is read */
  const drag = (x, y, dx, dy) => { app.pointerRaw("pointerdown", x, y); app.frame(); for (let i = 1; i < 4; i++) { app.pointerRaw("pointermove", x + dx * i / 3, y + dy * i / 3); app.frame(); } app.pointerRaw("pointerup", x + dx, y + dy); app.frame(); };
  /* the slider under the street, from the bike on its left to the end */
  const slide = (part = 1) => { const st = app.ctx.get("game").stage; drag((st.x + 30) * st.k, (st.y + 195) * st.k, 100 * part * st.k, 0); };
  /* a key as the runtime sends it, from a keyboard, a controller or a remote */
  const key = (b, frames = 2) => { hands.press(b); for (let i = 0; i < frames; i++) app.frame(); hands.release(b); app.frame(); };
  return { app, hands, S, drag, slide, key, heard, run: (sec) => { for (let i = 0; i < sec * 60; i++) app.frame(); } };
}

test("the app fills every phone, and the slider sets off, only when it is slid to the end", () => {
  for (const [w, h] of [...PHONE_STAGES, [331, 473], [348, 443], [346, 650]]) {
    const { app, S, drag, slide, run } = start(w, h); run(0.2);
    const st = app.ctx.get("game").stage, want = LoGame.fillLayout(w, h, 160, 220);
    assert.equal(st.k, want.k); assert.ok(st.w * st.k >= w - 1e-9 && st.h * st.k >= h - 1e-9);
    assert.equal(S().phase, "ready");
    const tap = (x, y) => drag((st.x + x) * st.k, (st.y + y) * st.k, 0, 0);
    tap(30, 195); tap(130, 195); tap(80, 90); assert.equal(S().phase, "ready", "a tap does not start");
    slide(0.6); assert.ok(S().slide.x > 0.4); assert.equal(S().phase, "ready", "half way does not start"); run(0.6); assert.equal(S().slide.x, 0, "it falls shut");
    drag(w * 0.6, h - 20, 2, -60); assert.equal(S().phase, "ready");
    slide(); assert.equal(S().phase, "ride", `${w}x${h}`); assert.equal(S().run.me.braking, false);
    run(4); assert.equal(S().run.me.done, 1);
  }
});

test("a whole day by keys alone: a keyboard, a controller or a remote", () => {
  const { app, S, key, hands, run, heard } = start(331, 473); run(0.2);
  assert.equal(JSON.parse(readFileSync(join(ROOT, DIR, "manifest.json"), "utf8")).keys, true);
  key("a"); run(0.6); assert.equal(S().phase, "ride"); assert.equal(heard.songs.length, 0, "the engine first"); run(1); assert.equal(heard.songs.length, 1);
  const me = S().run.me; hands.press("b"); run(0.5); assert.ok(me.v < 5, "B or A brakes"); hands.release("b"); run(0.5); assert.ok(me.v > 20);
  const from = [me.hx, me.hy]; for (const b of ["up", "down", "left", "right", "up"]) { key(b); run(1); } assert.notDeepEqual([me.hx, me.hy], from);
  key("start"); assert.equal(S().phase, "rest"); key("a"); assert.equal(S().phase, "ride");
  key("start"); key("down"); key("a"); assert.equal(S().phase, "ready", "the lower key starts over");
  key("right"); run(182); assert.equal(S().phase, "over"); assert.equal(heard.songs.length, 3, "a faster song for the last half minute"); run(1);
  key("a"); assert.equal(S().phase, "news"); run(0.5); key("a"); assert.equal(S().phase, "room"); assert.equal(S().sel, 7, "the way out is picked, not the shelf");
  app.ctx.get("SAVE").cash = 100; key("up"); assert.equal(S().sel, 8, "the wishes stand over it"); key("up"); key("up"); key("up"); assert.equal(S().sel, 1); key("left"); assert.equal(S().sel, 0); key("a"); assert.equal(app.ctx.get("SAVE").gear.guard, 1);
  key("right"); key("down"); assert.equal(S().sel, 3, "the box"); key("down"); key("down"); assert.equal(S().sel, 8); key("left"); assert.equal(S().sel, 6); key("right"); assert.equal(S().sel, 8); key("a"); run(0.5); assert.equal(S().phase, "wish"); key("b"); assert.equal(S().phase, "room"); key("down"); assert.equal(S().sel, 7); key("a"); assert.equal(S().phase, "ready");
});

test("nothing on the top or the bottom road slips under the score or the bag", () => {
  const { app } = start(331, 473), ART = app.ctx.get("ART");
  for (const m of TOWNS) for (const p of CK.graph(m).places) {
    const s = p.shop ? ART.price : ART.home, top = p.y - (p.shop ? 22 : 17);       /* 22: gold, with its crown */
    assert.ok(top >= 1 && p.y - 17 + s.h <= m.h, `the sign at ${p.x}, ${p.y}`); assert.ok(p.x - (p.shop ? 10 : 7) >= 0 && p.x + (p.shop ? 11 : 7) <= m.w, `${m.name} ${p.x}, ${p.y}`);
  }
  const M = CK.GUOMAO;
  for (const n of TOWNS.flatMap((m) => m.nodes)) { assert.ok(n[1] - 22 >= 1, `your arrow at ${n}`); assert.ok(n[1] + 8 <= M.h && n[0] - 7 >= 0 && n[0] + 8 <= M.w, `the bike at ${n}`); }
  /* and on the screen itself: every row of a door sign on the top road is there, under the score */
  let shot = null; const a = boot(join(ROOT, DIR, "index.html"), { seed: 5, now: 1.8e12, stage: { w: 331, h: 473 }, onPut: (img) => { shot = img; } });
  for (let i = 0; i < 5; i++) a.frame();
  const S = a.ctx.get("S"), R = S.run, home = R.G.places.find((p) => p.y === M.nodes[0][1] && !p.shop && p.x < 60), g = a.ctx.get("game");
  S.phase = "ride"; R.orders.push({ id: 99, shop: home, home, on: false, by: R.me, due: 99, limit: 99, born: 0 });
  a.frame();
  let seen = 0; const s = a.ctx.get("ART").home, tone = (v) => ["1f", "4a", "7d", "a3"].map((x) => parseInt(x, 16)).indexOf(v);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[y * s.w + x] < 4 && tone(shot.data[((g.stage.y + 18 + home.y - 17 + y) * shot.width + g.stage.x + home.x - 6 + x) * 4]) === s.px[y * s.w + x]) seen++;
  assert.equal(seen, s.px.filter((v) => v < 4).length, "the whole sign shows");
});

test("the street, the bus and the others hold no paper: the bright things are yours", () => {
  const { app } = start(331, 473), ART = app.ctx.get("ART"), bright = (s) => s.px.filter((v) => v === 3).length;
  for (const k of TOWNS.map((m) => m.name)) assert.equal(bright(app.ctx.get("STREETS")[k]), 0, "the street: " + k);
  assert.equal(bright(ART.down2), 0);
  for (let a = 0; a < 6.28; a += 0.1) assert.equal(bright(ART.busTo(Math.cos(a), Math.sin(a))), 0, "the bus, any way it turns");
  for (const t of ["2", "3", "4"]) for (const k of ["side", "back", "front"]) assert.ok(bright(ART[k + t]) <= 9, `${k}${t}: ${bright(ART[k + t])}`);
  for (const k of ["side", "back", "front", "down", "here"]) assert.ok(bright(ART[k]) > 24, `${k}: ${bright(ART[k])}`);
});

test("the pause key stops everything; a swipe rides on", () => {
  const { app, S, drag, slide, run } = start(331, 473); run(0.2); slide(); run(1);
  const st = app.ctx.get("game").stage;
  app.pointerRaw("pointerdown", 325, (st.y + 9) * st.k); app.frame(); app.pointerRaw("pointerup", 325, (st.y + 9) * st.k); run(0.1);
  assert.equal(S().phase, "rest"); const t = S().run.t; run(2); assert.equal(S().run.t, t);
  drag(200, 400, 0, -30); assert.equal(S().phase, "ride"); run(0.5); assert.ok(S().run.t > t);
});

test("two minutes end on the result, then the room, then the next day", () => {
  const { app, S, slide, run, heard } = start(331, 473, "en"); run(0.2); slide();
  run(181.5); assert.equal(S().phase, "over");
  const SND = app.ctx.get("SND"); assert.ok([...SND.won, ...SND.lost].includes(heard.songs.at(-1)), "the run ends on two bars of its own");
  const st = app.ctx.get("game").stage, y = (st.y + 205) * st.k;
  run(1); app.pointerRaw("pointerdown", 160, y); app.frame(); app.pointerRaw("pointerup", 160, y); app.frame();
  assert.equal(S().phase, "news", "the first evening opens with the year"); assert.equal(S().day, 2, "the day passes, won or lost"); run(0.6);
  app.pointerRaw("pointerdown", 80 * st.k, (st.y + 204) * st.k); app.frame(); app.pointerRaw("pointerup", 80 * st.k, (st.y + 204) * st.k); app.frame(); assert.equal(S().phase, "room"); assert.equal(heard.saves.at(-1).year, 0);
  app.pointerRaw("pointerdown", 160, (st.y + 204) * st.k); app.frame(); app.pointerRaw("pointerup", 160, (st.y + 204) * st.k); app.frame();
  assert.equal(S().phase, "ready"); assert.equal(S().run.t, 0);
});

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
test("saves: the days and records of the first two shapes become a day and savings; junk is day one; a newer one is left alone", async () => {
  const cases = [[{ v: 2, day: 4, best: [205, 180, 190, 90], king: true }, 5, 665], [{ v: 2, day: 3, best: [100, 50, 0, 0] }, 3, 150], [{ v: 1, day: 3, best: [31, 9, 9], king: true }, 2, 155], [{ v: 1, day: "?" }, 1, 0], [null, 1, 0], [{ v: 9, day: 2 }, 1, 0],
    [{ v: 3, day: 12, cash: 77, wins: 3, heat: 99, gear: { guard: 9, motor: 2, food: 1 } }, 12, 77], [{ v: 3, day: -4, cash: "x", gear: 5 }, 1, 0]];
  for (const [saved, day, cash] of cases) {
    const { S, app } = start(331, 473, "zh", saved); await settle(); const k = app.ctx.get("SAVE");
    assert.equal(S().day, day); assert.equal(k.cash, cash, JSON.stringify(saved)); assert.equal(k.v, 4); assert.equal(S().phase, day === 12 ? "year" : day > 1 ? "news" : "ready");
    if (day === 12) { assert.equal(k.heat, CK.HEAT[1]); assert.equal(k.gear.guard, 3); assert.equal(S().run.guard, 3); }
  }
  const { slide, run, heard } = start(331, 473, "zh", { v: 9, day: 2 }); await settle(); run(0.2); slide(); run(182); assert.equal(heard.saves.length, 0);
  /* the first visit leaves a save behind before anything is ridden: the Terminal's `cheat` needs one, and every cheat fits it */
  const first = start(331, 473, "zh", null); await settle(); assert.equal(first.heard.saves.length, 1); assert.equal(first.heard.saves[0].day, 1);
  const cheats = runScript("runtime/cheats.js", {}).LopdaCheats; assert.equal(typeof cheats.apply, "function");
  for (const c of JSON.parse(readFileSync(join(ROOT, DIR, "manifest.json"), "utf8")).cheats) {
    const arg = { year: 2021, map: "bund", weather: "rain", secs: 20, house: 3 }[c.id] || 10;
    const res = cheats.apply({ save: JSON.parse(JSON.stringify(first.heard.saves[0])) }, c, c.arg ? arg : undefined); assert.equal(res.ok, true, JSON.stringify(res));
    const back = start(331, 473, "zh", res.kv.save); await settle(); const now = back.app.ctx.get("SAVE");
    if (c.id === "year") { assert.equal(now.day, 41); assert.equal(back.S().phase, "news"); assert.equal(back.S().run.day.year, 4); assert.equal(now.test.year, undefined); }
    else if (c.id === "film") { assert.equal(now.goal, 0); assert.equal(back.heard.saves.at(-1).test.film, undefined); back.run(0.5); if (back.S().phase === "news") back.key("a"); assert.equal(back.S().phase, "film"); back.key("b"); back.key("down"); back.key("a"); assert.equal(back.S().phase, "end"); assert.equal(now.film, 0, "it does not count as seen"); }
    else if (c.id === "map") assert.equal(back.S().run.G.map.name, "bund"); else if (c.id === "weather") assert.equal(back.S().run.day.kind, "rain"); else if (c.id === "secs") assert.equal(back.S().run.left, 20);
    else assert.equal(now[{ day: "day", cash: "cash", wish: "goal", tens: "tens", book: "book", house: "house" }[c.id]], arg);
    if (c.arg && c.arg.type === "choice") for (const v of c.arg.choices) { const at = start(331, 473, "zh", { ...first.heard.saves[0], test: { [c.id === "map" ? "map" : "kind"]: v } }); await settle(); const d = at.S().run; assert.equal(c.id === "map" ? d.G.map.name : d.day.kind || "off", v === "off" && c.id === "map" ? "guomao" : v); }
  }
});

test("the wishes: a roof, a phone, ten suppers for ten thousand, and home once the house stands; and the city again after the end", async () => {
  const n = CK.GOALS.length; assert.equal(CK.GOALS.filter((g) => g.id === "supper").reduce((a, g) => a + g.price, 0), 10000); assert.equal(CK.GOALS.filter((g) => g.id === "supper").length, 10);
  assert.equal(CK.GOALS[CK.LOVE - 1].nth, 10); assert.equal(CK.GOALS[n - 1].id, "home"); assert.equal(CK.fans(0), 0); assert.equal(CK.prize(n), 200);
  for (let i = 0; i < n; i++) assert.ok(CK.prize(i + 1) >= CK.prize(i) && CK.prize(i) <= 200);
  for (const lang of ["zh", "en"]) for (const [w, h] of [[331, 359], [331, 473]]) {
    const { S, app, key, run, heard } = start(w, h, lang, { v: 4, day: 9, cash: 400, wins: 5, gear: {}, year: 0 }); await settle(); run(0.2);
    const k = app.ctx.get("SAVE"), wish = app.ctx.get("WISH");
    S().sel = 8; key("a"); run(0.5); assert.equal(S().phase, "wish");
    for (const t of [...Object.values(wish).flat(), ...app.ctx.get("TALK")].filter(Boolean)) assert.ok(app.ctx.get("game").g.measure(t[lang]) <= 152, t[lang]);
    key("a"); assert.equal(S().phase, "room", "not enough: the key goes back"); assert.equal(k.goal, 0); assert.equal(k.cash, 400);
    k.cash = 40000; key("a"); run(0.5);
    for (let i = 0; i < n; i++) {
      if (CK.GOALS[i].id === "home") { key("a"); assert.equal(S().phase, "room", "no going home before the house stands"); assert.equal(k.goal, i); k.house = 6; key("a"); run(0.5); }
      assert.ok(wish[CK.GOALS[i].id]); const cash = k.cash; key("a"); run(0.5);
      assert.equal(k.goal, i + 1); assert.equal(cash - k.cash, CK.GOALS[i].price); assert.equal(heard.saves.at(-1).goal, i + 1); assert.equal(S().fresh, true);
      key("a"); run(0.5); assert.equal(k.goal, i + 1, "one press pays one"); assert.equal(k.gear.mood, i + 1 >= CK.LOVE ? 1 : 0);
    }
    /* the last one leads to the film; skipped, to the account of all the years, and from there out again, for as long as you like */
    assert.equal(k.cash, 40000 - 13200); assert.equal(S().phase, "film"); assert.equal(k.film, 0); assert.equal(k.goal, n);
    key("b"); assert.equal(S().film.stop, true); key("down"); key("a"); assert.equal(S().phase, "end"); assert.equal(S().fin, true); assert.equal(k.film, 1); assert.equal(heard.saves.at(-1).film, 1);
    const g = app.ctx.get("game").g, E = app.ctx.get("THEEND"); k.sum = { from: 1, orders: 99999, km: 199999, earned: 999999, cut: 99999, crashes: 9999, doctor: 99999 }; k.book = 9999999; k.wins = 9999; k.day = 9999;
    for (const r of app.ctx.get("whole")()) assert.ok(g.measure(r[0]) + g.measure(r[1]) <= 140, r.join(" ")); for (const t of ["title", "since", "road", "home", "you"]) assert.ok(g.measure(E[t][lang]) <= 152, t);
    for (const t of ["again", "out"]) assert.ok(g.measure(app.ctx.get("FILM").words[t][lang]) <= 68, t);
    run(0.5); key("a"); assert.equal(S().phase, "end", "the first press shows all of it"); key("a"); assert.equal(S().phase, "ready"); assert.equal(k.goal, n);
    app.ctx.get("inRoom")(); S().sel = 8; run(0.1); key("a"); assert.equal(S().phase, "end"); assert.equal(S().fin, false); key("b"); assert.equal(S().phase, "room");
    /* the other key on that page plays the film again */
    key("a"); run(0.5); key("a"); key("left"); key("a"); assert.equal(S().phase, "film"); assert.equal(S().film.first, false);
  }
  assert.equal(CK.warmer(0, 100, 99, true), 2); assert.equal(CK.warmer(0, 10, 99, true), -1);
});

test("a year ends every ten days: the bankbook, the house and what has worn out are written down, line by line, and add up", async () => {
  assert.equal(CK.HOUSE.reduce((a, h) => a + h.price, 0), 300000); assert.equal(CK.HOUSE.length, 6);
  const s = { tens: 2500, book: 0, house: 0, gear: { motor: 3, helmet: 1, early: 2 } }, L = CK.settle(s);
  assert.equal(L.add, 37500); assert.equal(JSON.stringify(L.built), "[0]"); assert.equal(s.book, 27500); assert.equal(s.house, 1); assert.equal(s.tens, 0); assert.equal(JSON.stringify(s.gear), JSON.stringify({ motor: 2, helmet: 0, early: 2 }));
  assert.equal(CK.settle({ tens: -90, book: 5, house: 6, gear: { motor: 0, helmet: 0 } }).left, 5);
  assert.equal(CK.price("food", 0, 1), 15); assert.equal(CK.price("food", 0, 95), 25); assert.equal(CK.price("motor", 0, 95), CK.price("motor", 0, 1));
  for (const lang of ["zh", "en"]) {
    const { S, app, slide, run, key, heard } = start(331, 359, lang, { v: 4, day: 10, cash: 100, wins: 9, tens: 2600, year: 0, gear: { motor: 4, helmet: 1 }, own: true, test: { secs: 5 } }); await settle(); run(0.3);
    const k = app.ctx.get("SAVE"), g = app.ctx.get("game").g; key("start"); assert.equal(S().phase, "ready"); run(0.2); slide(); run(7); assert.equal(S().phase, "over");
    const day = S().bill.total, last = heard.saves.at(-1).last, add = Math.round((2600 + day) * 15 / 100) * 100; assert.equal(last.earned, 2600 + day); assert.equal(last.add, add);
    assert.equal(k.gear.motor, 3); assert.equal(k.gear.helmet, 0); assert.equal(k.own, true); key("a"); assert.equal(S().phase, "year"); run(0.45); assert.equal(S().lines, 0);
    const rows = app.ctx.get("accounts")(last).filter(Boolean); for (const r of rows) assert.ok(g.measure(r[0]) + g.measure(r[1]) <= 140, r.join(" "));
    key("a"); assert.equal(S().phase, "year", "the first press shows all of it"); key("a");
    for (let i = 0; i < last.built.length; i++) { assert.equal(S().phase, "build"); assert.equal(S().step, i + 1); run(0.5); key("a"); }
    assert.equal(S().phase, "news"); assert.equal(k.last, null); run(0.5); key("a"); assert.equal(S().phase, "room"); assert.equal(k.year, 1); assert.equal(k.book + CK.HOUSE.slice(0, k.house).reduce((a, h) => a + h.price, 0), add);
    /* put down before it was read: the page is there next time, and nothing is counted twice */
    const again = start(331, 359, lang, { ...heard.saves.find((x) => x.last), test: null }); await settle(); assert.equal(again.S().phase, "year"); assert.equal(again.app.ctx.get("SAVE").book, last.left);
    const Y = app.ctx.get("YEAREND"); for (const t of Object.values(Y)) assert.ok(g.measure(t[lang]) <= 152, t[lang]);
  }
});

test("every day goes into the account of all the days, once", async () => {
  const { S, app, slide, run, heard } = start(331, 473, "zh", { v: 4, day: 20, cash: 100, wins: 2, year: 1, gear: {}, sum: { from: 1, orders: 500, km: 1500.5, earned: 6000, cut: 300, crashes: 8, doctor: 90 } }); await settle(); app.ctx.get("fresh")(); run(0.2); slide(); run(182);
  const a = heard.saves.at(-1).sum, B = S().bill, me = S().run.me; assert.equal(S().phase, "over"); assert.equal(a.orders, 500 + me.done); assert.equal(a.crashes, 8 + me.crashes); assert.equal(a.earned, 6000 + B.inn.reduce((x, r) => x + r.n, 0)); assert.ok(a.km > 1501);
  let km = 0; for (let seed = 1; seed < 9; seed++) km += play(seed, { err: 0.1, think: 0.35, day: 9 }).me.px * 0.015 / 8; assert.ok(km > 50 && km < 130, `${km} km a day`);
  const old = start(331, 473, "zh", { v: 4, day: 33, gear: {}, year: 3 }); await settle(); assert.equal(old.app.ctx.get("SAVE").sum.from, 33);
});

test("a save from before the bankbook: the steps of the house stay paid, the years ridden count, and the page says where the money went", async () => {
  const { S, app, run, heard } = start(331, 473, "zh", { v: 3, day: 63, cash: 41000, wins: 30, goal: 14, year: 6, gear: { motor: 4 } }); await settle(); run(0.2); const k = app.ctx.get("SAVE");
  assert.equal(S().phase, "year"); assert.equal(k.cash, 3000); assert.equal(k.goal, CK.LOVE); assert.equal(k.own, true);
  assert.equal(k.last.moved, 38000); assert.equal(k.last.past, 6 * 36000 - 40000); assert.equal(k.book + CK.HOUSE.slice(0, k.house).reduce((a, h) => a + h.price, 0), 38000 + 6 * 36000); assert.equal(k.last.from, 2);
  assert.equal(heard.saves.length, 1); assert.equal(heard.saves[0].v, 4); assert.equal(heard.saves[0].house, k.house);
  const done = start(331, 473, "zh", { v: 3, day: 140, cash: 500, goal: 19, year: 9, gear: {} }); await settle(); assert.equal(done.app.ctx.get("SAVE").goal, CK.GOALS.length); assert.equal(done.app.ctx.get("SAVE").house, 6);
});

test("the room: a press buys once, what you cannot pay stays on the shelf, and the day's money comes home less the rent", async () => {
  const { S, app, slide, run, heard } = start(331, 473, "zh", { v: 4, day: 3, cash: 150, wins: 2, gear: {}, year: 0 }); await settle(); run(0.2);
  const st = app.ctx.get("game").stage, k = app.ctx.get("SAVE"), tap = (x, y) => { app.pointerRaw("pointerdown", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); app.pointerRaw("pointerup", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); };
  tap(40, 100); assert.equal(k.gear.guard, 1); assert.equal(k.cash, 125); tap(120, 100); assert.equal(k.gear.helmet, 1); assert.equal(k.cash, 5);
  tap(40, 135); assert.equal(k.gear.motor, 0); assert.equal(k.cash, 5); assert.equal(heard.saves.length, 2); assert.equal(heard.saves.at(-1).cash, 5);
  tap(105, 204); assert.equal(S().phase, "ready"); assert.equal(S().run.guard, 1); run(0.2); slide(); run(1);
  S().run.me.earn = 999; S().run.sum.pay = 999; run(181); assert.equal(S().phase, "over");
  const s = heard.saves.at(-1); assert.equal(s.day, 4); assert.equal(s.wins, 3); assert.equal(s.cash, 5 + S().bill.total); assert.ok(S().bill.inn.some((r) => r.id === "prize" && r.n === CK.prize(0)) && S().bill.out.some((r) => r.id === "room" && r.n === CK.rent(3, 2))); assert.equal(s.gear.guard, S().run.guard);
});

test("both songs parse, every channel of one is as long as the others, and they loop after 32 and 24 bars", () => {
  const { app } = start(331, 473), chip = runScript("runtime/chip.js", {}).LopdaChip;
  const SND = app.ctx.get("SND"), all = [["song", 32, SND.song], ["last", 24, SND.last], ...["won", "lost"].flatMap((k) => SND[k].map((s, i) => [k + i, 2, s]))];
  for (const [name, bars, song] of all) {
    const whole = chip.parse(song); assert.equal(whole.error, undefined, whole.error);
    assert.ok(song.p1.length + song.p2.length + song.tri.length + song.noise.length <= 8192);
    for (const ch of ["p1", "p2", "tri", "noise"]) {
      const r = chip.parse({ bpm: 120, [ch]: song[ch] });
      assert.ok(Math.abs(r.song.beats - bars * 4) < 1e-6, `${name} ${ch}: ${r.song.beats / 4} bars`);
    }
    if (bars === 2) { assert.equal(song.bpm, SND[/0$/.test(name) ? "song" : "last"].bpm); continue; }
    /* it goes round for ever: the last bar is as busy as any, with no rest longer than an eighth in the bass */
    const end = (bars - 1) * 4, bass = whole.song.events.filter((e) => e.ch === "tri" && e.t >= end); let at = end;
    for (const e of bass) { assert.ok(e.t - at < 0.26, `${name}: the bass stops at beat ${at - end}`); at = Math.max(at, e.t + e.d); } assert.ok(bars * 4 - at < 0.26);
  }
});

test("one song hands over to the next on a bar line, and the run ends on the beat", () => {
  const { app, S, slide, run } = start(331, 473); app.ctx.get("SAVE").test = { map: "", kind: "", secs: 30 }; app.ctx.get("fresh")(); run(0.2); slide();
  const BAND = app.ctx.get("BAND"), SND = app.ctx.get("SND"), seen = []; let was = null, t = 0;
  for (let i = 0; i < 34 * 60; i++) { t = BAND.t; app.frame(); if (BAND.song !== was) { seen.push([was, t]); was = BAND.song; } }
  assert.equal(S().phase, "over"); assert.equal(seen.length, 3); assert.equal(seen[1][0], SND.song); assert.equal(seen[2][0], SND.last);
  const off = (sec, len) => { const x = (sec + 1 / 60) / len; return Math.abs(x - Math.round(x)) * len; };
  assert.ok(off(seen[1][1], 240 / 160) < 0.03, "a bar"); assert.ok(off(seen[2][1], 60 / 172) < 0.03, "a beat");
});

test("the maps take turns: a new one opens its own day, all come once in a round, and never the same two days running", () => {
  for (const [k, day] of CK.TOWNS) { assert.equal(CK.town(day), k); }
  for (let n = 5; n < 400; n++) assert.notEqual(CK.town(n), CK.town(n - 1), `day ${n}`);
  for (let n = 29; n < 300; n += CK.TOWNS.length) assert.equal(new Set(CK.TOWNS.map((_, i) => CK.town(n + i))).size, CK.TOWNS.length);
});

test("HOME has to be held only while a day is under way", () => {
  const { app, S, slide, run, key } = start(331, 473), said = []; app.ctx.get("PAD").guard = (t) => said.push(t);
  run(0.3); assert.equal(said.length, 0); slide(); run(1); assert.equal(said.length, 1); assert.ok(said[0] && said[0].length <= 60);
  key("start"); assert.equal(S().phase, "rest"); run(0.5); assert.equal(said.length, 1); key("a"); run(181); assert.equal(S().phase, "over"); run(0.2); assert.deepEqual(said.slice(1), [null]);
});

test("the evening's bill adds up to what you rode for, line by line, and takes about a third of it", () => {
  let gross = 0, taken = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const day = 1 + seed * 4, R = play(seed, { err: 0.1, think: 0.35, day }), s = R.sum, won = R.won(), B = CK.bill(R, won, { day, wins: 9, goal: 1, own: false });
    assert.equal(s.pay - s.late + s.tips - s.fines - R.bills, R.me.earn, "the score and the bill are the same money");
    assert.equal(B.total, B.inn.reduce((a, r) => a + r.n, 0) - B.out.reduce((a, r) => a + r.n, 0)); for (const r of [...B.inn, ...B.out]) assert.ok(r.n > 0 && Number.isInteger(r.n), JSON.stringify(r));
    for (const id of ["cut", "bike", "insure", "room"]) assert.ok(B.out.some((r) => r.id === id), id); assert.equal(B.inn.some((r) => r.id === "prize"), won);
    gross += s.pay + s.tips; taken += B.out.reduce((a, r) => a + r.n, 0);
    const mine = CK.bill(R, won, { day, wins: 9, goal: 1, own: true }); assert.ok(mine.total > B.total, "a bike of your own is not rented");
  }
  assert.ok(taken / gross > 0.25 && taken / gross < 0.5, `${taken / gross}`);
  assert.equal(CK.ladder(9).won, 0); assert.equal(CK.ladder(17).won, 59); assert.equal(CK.ladder(99).next, null);
});

test("the last half minute pays double, by the price on the sign, for everyone; tips and fines stay as they are, and the bill says what it brought", () => {
  assert.equal(CK.TUNE.time, 120);
  let extra = 0, others = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const day = 2 + seed * 3, R = play(seed, { err: 0.1, think: 0.35, day }), at = R.log.findIndex((e) => e.type === "twice"), drops = (l) => l.filter((e) => e.type === "drop");
    assert.equal(R.log.filter((e) => e.type === "twice").length, 1); assert.ok(R.twice);
    for (const e of drops(R.log.slice(0, at))) assert.equal(e.pay, (e.late && R.day.fine ? Math.floor(e.o.pay / 2) : e.o.pay) + e.tip);
    for (const e of drops(R.log.slice(at))) { assert.equal(e.pay, (e.late && R.day.fine ? e.o.pay : e.o.pay * 2) + e.tip); if (e.who !== "me") others++; }
    const mine = drops(R.log.slice(at)).filter((e) => e.who === "me").reduce((a, e) => a + e.o.pay, 0), B = CK.bill(R, false, { day, wins: 0, goal: 0 }), row = B.inn.find((r) => r.id === "twice");
    assert.equal(R.sum.twice, mine); assert.equal(row ? row.n : 0, mine); assert.equal(B.inn.find((r) => r.id === "pay").n + mine, R.sum.pay); extra += mine;
  }
  assert.ok(extra / 12 > 20 && others > 12, `${extra / 12}, ${others}`);
  /* it starts with half a minute on the clock, and what is on the street then says the new price */
  const R = CK.run({ seed: 3, day: 5 }); R.begin(); while (!R.twice) { const o = R.orders[0]; if (o) assert.equal(R.price(o), o.pay); R.step(DT); }
  assert.ok(Math.abs(R.left - 30) < 0.05); assert.ok(R.orders.length); for (const o of R.orders) assert.equal(R.price(o), o.pay * 2);
});

test("the double half minute can turn a day, and a lead still counts for more than being behind", () => {
  let lead = 0, kept = 0, behind = 0, won = 0, changes = 0; const n = 120;
  for (let seed = 1; seed <= n; seed++) {
    const run = CK.run; let at = null, was = null;
    CK.run = (o) => { const R = run(o), step = R.step; R.step = (dt) => { step(dt); if (R.left > 30) return; const top = [R.me, ...R.rivals].reduce((a, m) => m.earn > a.earn ? m : a); if (at === null) at = R.won(); if (was && top !== was && top.earn > was.earn) changes++; if (!was || top.earn > was.earn) was = top; }; return R; };
    let R; try { R = play(seed, { err: 0.2, think: 0.5, day: 7 + seed % 40, heat: -4, gear: { motor: 2 } }); } finally { CK.run = run; }
    if (at) { lead++; if (R.won()) kept++; } else { behind++; if (R.won()) won++; }
  }
  assert.ok(changes / n > 1.2, `${changes / n} changes`); assert.ok(kept / lead > won / behind + 0.15, `${kept}/${lead} ${won}/${behind}`); assert.ok(won > 0 && kept < lead);
});

test("the app says so: a line, a sound, the fast song, the new price on every sign, and the seconds lit up; it all fits the smallest screen", () => {
  for (const lang of ["zh", "en"]) {
    const { app, S, slide, run, heard } = start(331, 359, lang); run(0.2); slide(); run(89); assert.equal(S().run.twice, false); assert.equal(heard.songs.length, 1); run(1.2);
    const W = app.ctx.get("WORDS"), g = app.ctx.get("game").g; assert.equal(S().run.twice, true); assert.equal(S().toast.text, W.twice); assert.ok(g.measure(W.twice) <= 158, `${g.measure(W.twice)}`);
    run(2.5); assert.equal(heard.songs.length, 2, "the fast song"); assert.equal(heard.songs[1], app.ctx.get("SND").last);
    /* a rich day and any name: the lit seconds stay clear of both */
    const R = S().run; R.rivals = Object.keys(app.ctx.get("WHO")).map((who) => ({ who, earn: 0 }));
    for (const m of R.rivals) for (const [mine, his] of [[999, 998], [998, 999]]) { for (const q of R.rivals) q.earn = 0; R.me.earn = mine; m.earn = his; const [a, b] = app.ctx.get("scores")(g); assert.ok(b - a >= 16, `${m.who} ${b - a}`); }
  }
});

test("ten years: each opens on its day and changes the work; from 2026 being late costs no money", () => {
  assert.equal(CK.YEARS.length, 10); assert.equal(CK.year(1), 0); assert.equal(CK.year(CK.YEAR), 0); assert.equal(CK.year(CK.YEAR + 1), 1); assert.equal(CK.year(9999), 9);
  const at = (y) => CK.day(y * CK.YEAR + 9, 0), day = (y) => { let n = y * CK.YEAR + 1; while (CK.day(n).kind) n++; return CK.day(n); };
  assert.ok(day(1).time < day(0).time || day(0).time === 1); assert.ok(at(3).bus[0] > at(2).bus[0] * 1.9); assert.ok(day(8).price > day(7).price && day(9).price < day(8).price); assert.equal(day(5).cover, 0.5); assert.equal(day(8).fine, true); assert.equal(day(9).fine, false);
  let late = 0; for (let s = 1; s <= 10; s++) { const R = play(s, { err: 0.4, think: 0.7, day: 9 * CK.YEAR + 4 + s }); late += R.sum.nLate + R.sum.nFines; assert.equal(R.sum.late + R.sum.fines, 0); } assert.ok(late > 5);
  const { app } = start(331, 473), g = app.ctx.get("game").g, Y = app.ctx.get("YEARS"), N = app.ctx.get("NOTES"), B = app.ctx.get("BILL"); assert.equal(Y.length, 10);
  for (const lang of ["zh", "en"]) {
    for (const t of [...Y.flatMap((y) => [...y.news, y.does]), ...N.tip, ...N.slow]) assert.ok(g.measure(t[lang]) <= 156, `${t[lang]} ${g.measure(t[lang])}`);
    for (const t of Object.values(B)) assert.ok(g.measure(t[lang].replace("{n}", "42")) <= 112, t[lang]);
    for (const m of TOWNS) { assert.ok(g.measure(m.place[lang === "zh" ? 0 : 1]) * 2 <= 124, m.place[1]); for (const p of app.ctx.get("plates")(m)) assert.ok(p.t && p.x >= 0 && p.y >= 0 && p.x + 7 <= m.w && p.y + 7 <= m.h, `${m.name} ${p.x}, ${p.y}`); }
  }
});

test("the cover comes first: one way in, to the street on the first visit and home after that", async () => {
  for (const [saved, phase] of [[null, "ready"], [{ v: 3, day: 3, cash: 40, gear: {}, year: 0 }, "room"], [{ v: 4, day: 25, cash: 40, gear: {}, year: 0 }, "news"]]) {
    const { S, app, key, run } = start(331, 473, "zh", saved, true); await settle(); run(0.3); assert.equal(S().phase, "title"); assert.ok(app.ctx.get("titleMenu"));
    key("a"); assert.equal(S().phase, phase); assert.equal(app.ctx.get("titleMenu"), null); run(0.3); assert.equal(S().phase, phase);
  }
  const { S, app, run } = start(331, 473, "en", null, true); await settle(); run(0.3); const b = app.ctx.get("titleMenu").box(0);
  app.pointerRaw("pointerdown", b.x + b.w / 2, b.y + b.h / 2); app.frame(); app.pointerRaw("pointerup", b.x + b.w / 2, b.y + b.h / 2); run(0.2); assert.equal(S().phase, "ready");
});

test("the film at the end: a song and pictures of the same length that run by themselves, and stop, go on and skip by touch, keys and the back key", async () => {
  const chip = runScript("runtime/chip.js", {}).LopdaChip, done = { v: 4, day: 141, cash: 10, wins: 60, goal: 13, house: 6, year: 9, gear: {}, sum: { from: 1, orders: 2380 } };
  for (const lang of ["zh", "en"]) for (const [w, h] of [[331, 359], [331, 473]]) {
    /* a save that finished the story before there was a film sees it on the way in */
    const { S, app, key, run, heard } = start(w, h, lang, done); await settle(); run(0.1); const F = app.ctx.get("FILM"), g = app.ctx.get("game").g, k = app.ctx.get("SAVE"), song = chip.parse(F.song(0));
    assert.equal(S().phase, "film"); assert.equal(song.error, undefined); assert.equal(song.song.seconds, F.bars * F.BAR); assert.equal(F.bars, 44);
    for (const c of ["p1", "p2", "tri"]) assert.equal(chip.parse({ bpm: 96, [c]: F.song(0)[c] }).song.beats, 176, c + ": every bar is four beats");
    for (const s of F.shots.filter((s) => s.bars)) { const one = chip.parse(F.song(s.bar)); assert.equal(one.error, undefined); assert.equal(one.song.beats, (44 - s.bar) * 4); }
    for (const d of Object.values(F.doors)) for (const t of [d.news, d.say]) for (const row of t[lang].split("\n")) assert.ok(g.measure(row) <= 158, row);
    for (const t of [F.words.count, F.words.rode, F.words.left, F.words.to, F.words.warm, F.words.take, ...F.words.rest]) assert.ok(g.measure(t[lang]) <= 156, t[lang]); assert.ok(g.measure(F.words.since[lang].replace("{n}", 9999)) <= 158);
    /* every shot, from one end to the other */
    for (const s of F.shots.filter((s) => s.bars)) for (let t = 0; t < s.bars * F.BAR; t += 0.4) { S().film.i = F.shots.indexOf(s); S().film.t = t; S().film.heard = -1; F.draw(g); }
    if (h === 359) continue;
    /* no touch has woken the piano here, so after a moment the chip plays, and the picture waits for it */
    F.begin(0, true); const songs = heard.songs.length + 1; run(5.6); assert.equal(F.shots[S().film.i].name, "2017"); assert.equal(heard.songs.length, songs, "one song all the way");
    /* a finger stops it, and what goes on is the shot from its start, with the music from there */
    const st = app.ctx.get("game").stage, tap = (x, y) => { app.pointerRaw("pointerdown", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); app.pointerRaw("pointerup", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); };
    run(2); tap(80, 100); assert.equal(S().film.stop, true); const at = S().film.t; run(3); assert.equal(S().film.t, at);
    tap(80, 112); assert.equal(S().film.stop, false); assert.ok(S().film.t < 0.2); assert.equal(F.shots[S().film.i].name, "2017"); run(0.5); assert.equal(chip.parse(heard.songs.at(-1)).song.beats, 42 * 4);
    key("start"); assert.equal(S().film.stop, true); key("start"); assert.equal(S().film.stop, false);
    /* to the end without a hand on it: the phone waits, and takes you back to the street */
    assert.equal(k.film, 0); run(107); assert.equal(F.shots[S().film.i].name, "phone"); assert.equal(k.film, 1); run(20); assert.equal(S().phase, "film"); tap(80, 200); assert.equal(S().phase, "ready");
    /* once: the next evening is an ordinary one; and with a finger again, skipped */
    app.ctx.get("goHome")(); assert.equal(S().phase, "room"); app.ctx.get("film")(false); run(1); tap(80, 100); tap(80, 142); assert.equal(S().phase, "end"); assert.equal(S().fin, false);
    tap(40, 204); assert.equal(S().phase, "end", "too soon"); run(0.5); tap(40, 204); run(0.1); tap(40, 204); assert.equal(S().phase, "film");
    /* a save that counts since some later day says so, and one with nothing counted tells the days */
    /* with its context awake the piano gets the same song: in order, inside the film, nothing shrill; and a pause picks it up from that bar */
    const P = app.ctx.get("PIANO"), all = F.notes(0), last = F.bars * F.BAR, given = []; let quiet = 0;
    all.forEach((n, i) => { assert.ok(n[0] >= 0 && n[0] < last && n[3] > 0 && n[4] > 0 && n[4] < 1.2 && n[2] > 23 && n[2] <= 83, JSON.stringify(n)); if (i) assert.ok(n[0] >= all[i - 1][0]); });
    assert.ok(all.some((n) => n[1] === "strings") && all.some((n) => n[1] === "cello")); assert.ok(F.notes(25).length < all.length); assert.ok(F.notes(0, [25, 26]).every((n) => n[0] < 5));
    Object.assign(P, { ready: () => true, play: (n, from) => given.push([n.length, from]), stop: () => quiet++, tick() {}, hit: () => true });
    const chips = heard.songs.length; F.begin(F.shots.findIndex((s) => s.name === "race"), false); S().phase = "film"; run(0.5); assert.equal(given.length, 1); assert.equal(given[0][0], F.notes(25).length); assert.equal(heard.songs.length, chips, "never both");
    const q = quiet; F.sound(false); assert.ok(quiet > q); assert.equal(k.quiet, 1); run(0.5); assert.equal(given.length, 1); F.sound(true); run(0.2); assert.equal(given.length, 2); assert.ok(given[1][1] > 0.9, "where the picture is"); assert.equal(k.quiet, 0);
    F.begin(F.shots.findIndex((s) => s.name === "count"), true); for (const sum of [{ from: 90, orders: 300 }, { from: 141, orders: 0 }]) { Object.assign(k.sum, sum); run(0.5); }
  }
});

test("in the race of the film you never touch a car: not the helmet, its propeller, the arms or the box, on any frame", () => {
  const F = start(331, 473).app.ctx.get("FILM"); let seen = 0, near = 99;
  /* rows of the screen, half the width of what is drawn there, how much of the lean it gets, and how far right it sits */
  const parts = [[65, 71, 6, 101, 11], [76, 100, 11.5, 78, 0], [101, 115, 20, 56, 0], [115, 141, 20, 40, 0], [141, 162, 14, 22, 0]];
  for (let t = 0; t < 2.5; t += 1 / 60) {
    const m = F.weave(t);
    for (const c of m.cars) for (const [top, foot, half, high, off] of parts) {
      const w = (c.kind ? 25 : 20) * c.k + 2, h = (c.kind ? 26 : 15) * c.k; if (c.y < top || c.y - h > foot || c.y < 57) continue;
      const at = m.x + high * m.lean + off, gap = Math.abs(c.x - at) - half - w / 2; seen++; near = Math.min(near, gap); assert.ok(gap > 0, `${t.toFixed(2)} s: ${gap.toFixed(1)} at row ${top}`);
    }
  }
  assert.ok(seen > 200); assert.ok(near < 6, "close enough to be a race");
});

test("a step, a corner and a delivery are round and low: nothing of them above 800 Hz, and no square wave", () => {
  const { app, heard } = start(331, 473), SND = app.ctx.get("SND"), n = heard.sfx.length; SND.turn(true); SND.turn(false); SND.pick(); SND.brake(); for (let i = 1; i < 12; i++) SND.drop(i);
  for (const o of heard.sfx.slice(n)) { assert.notEqual(o.wave, "square"); assert.ok(o.wave === "noise" ? o.from <= 900 : Math.max(o.from, o.to) <= 800, JSON.stringify(o)); assert.ok(o.attack >= 6); }
});
