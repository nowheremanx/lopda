// 单王 / Run King: the riding rules, the first minute, the bus, the balance against 小飞, and the real app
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

test("each map is one connected street plan with shops and doors, and no two ways off a corner look the same", () => {
  for (const M of [CK.MAP, CK.OLD]) {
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
    const R = CK.run({ seed, day: 1 + seed % 4 }); R.begin(); let since = 0;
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

/* a scripted rider who looks at the street every `think` seconds and sleeps through `err` of the corners */
function play(seed, { err, think, day = 1, refuse = false }) {
  const R = CK.run({ seed, day }), G = R.G, me = R.me, rnd = mulberry32(seed * 31); R.begin();
  let next = 0, seen = -1, asleep = false;
  while (!R.over) {
    if (R.t >= next && me.down <= 0) {
      next = R.t + think;
      let goal = null, least = 1e9;
      for (const o of R.orders) {
        if (o.on ? me.bag.length >= CK.TUNE.bag : o.by !== me) continue;
        if (refuse && o.on && o.junk) continue;
        const p = o.on ? o.shop : o.home, d = R.far(me, p); if (d < least) { least = d; goal = p; }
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
    R.step(DT); R.events.length = 0;
  }
  return R;
}
test("小飞 beats a sleepy rider, loses to an awake one, and nobody runs dry", () => {
  const wins = (o) => { let n = 0; for (let s = 1; s <= 8; s++) { const R = play(s, o); if (R.me.done > R.him.done) n++; assert.ok(R.me.done >= 15 && R.him.done >= 15, `${R.me.done} : ${R.him.done}`); } return n; };
  assert.ok(wins({ err: 0.45, think: 0.7 }) <= 5);
  assert.ok(wins({ err: 0.03, think: 0.25 }) >= 7);
});

test("the days get harder, up to a last one that a good rider still wins", () => {
  const lead = (day, o) => { let n = 0; for (let s = 1; s <= 8; s++) { const R = play(s, { ...o, day }); n += R.me.earn - R.best().earn; } return n / 8; };
  const casual = { err: 0.2, think: 0.5 }, [one, two, three, four] = [1, 2, 3, 4].map((d) => lead(d, casual));
  assert.ok(one > 5 && two > -5 && three < one && four < two, `${one} ${two} ${three} ${four}`);
  assert.ok(four < 10 && four > -60, `day four ${four}`);
  assert.ok(lead(4, { err: 0.03, think: 0.25 }) > 20);
});

test("day one pays the same for every order; from day two the price goes by the distance; junk and gold come on day three", () => {
  for (const [day, kinds] of [[1, ""], [2, ""], [3, "gold junk"], [4, "gold junk"]]) {
    const seen = new Set(), pays = new Set();
    for (let seed = 1; seed <= 6; seed++) {
      const R = CK.run({ seed, day }); R.begin();
      while (!R.over) { if (R.t > 40 && R.t < 40.02) R.gold += day > 2 ? 1 : 0; R.step(DT); for (const e of R.events.splice(0)) if (e.type === "order" || e.type === "gold") { const o = e.o; if (o.junk) { seen.add("junk"); assert.equal(o.pay, 1); } else if (o.gold) { seen.add("gold"); assert.equal(o.pay, CK.TUNE.gold); } else pays.add(o.pay); } }
    }
    assert.equal([...seen].sort().join(" "), kinds, `day ${day}`);
    if (day === 1) assert.deepEqual([...pays], [5]); else assert.ok(pays.size > 5 && Math.min(...pays) >= 3 && Math.max(...pays) <= 14, [...pays].join());
  }
});

test("riding past an order's corner refuses it: it stays, and nothing is lost", () => {
  const R = CK.run({ seed: 4, day: 2 }); R.begin(); R.step(DT);
  const o = R.orders[0]; assert.equal(R.look(), o, "straight ahead: its door shows");
  R.steer(0, -1); go(R, 1.6);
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
function start(w, h, lang = "zh", saved = null) {
  const heard = { sfx: [], songs: [], saves: [] };
  const pad = { lang, on() {}, off() {}, isDown: () => false, guard() {}, sfx: (s) => heard.sfx.push(s), music: { play: (s) => heard.songs.push(s), stop() {} }, save: (k, v) => heard.saves.push(JSON.parse(JSON.stringify(v))), load: () => Promise.resolve(saved) };
  const app = boot(join(ROOT, DIR, "index.html"), { pad, seed: 5, now: 1.8e12, stage: { w, h } });
  const S = () => app.ctx.get("S");
  const drag = (x, y, dx, dy) => { app.pointerRaw("pointerdown", x, y); app.frame(); for (let i = 1; i < 4; i++) { app.pointerRaw("pointermove", x + dx * i / 3, y + dy * i / 3); app.frame(); } app.pointerRaw("pointerup", x + dx, y + dy); app.frame(); };
  return { app, S, drag, heard, run: (sec) => { for (let i = 0; i < sec * 60; i++) app.frame(); } };
}

test("the app fills every phone, and a swipe anywhere, under the street too, sets off", () => {
  for (const [w, h] of [...PHONE_STAGES, [331, 473], [348, 443], [346, 650]]) {
    const { app, S, drag, run } = start(w, h); run(0.2);
    const st = app.ctx.get("game").stage, want = LoGame.fillLayout(w, h, 160, 220);
    assert.equal(st.k, want.k); assert.ok(st.w * st.k >= w - 1e-9 && st.h * st.k >= h - 1e-9);
    assert.equal(S().phase, "ready");
    drag(w * 0.6, h - 20, 30, 2); assert.equal(S().phase, "ride", `${w}x${h}`);
    run(4); assert.equal(S().run.me.done, 1);
  }
});

test("nothing on the top or the bottom road slips under the score or the bag", () => {
  const { app } = start(331, 473), ART = app.ctx.get("ART");
  for (const m of [CK.OLD, CK.MAP]) for (const p of CK.graph(m).places) {
    const s = p.shop ? ART.price : ART.home, top = p.y - (p.shop ? 22 : 17);       /* 22: gold, with its crown */
    assert.ok(top >= 1 && p.y - 17 + s.h <= m.h, `the sign at ${p.x}, ${p.y}`); assert.ok(p.x - (p.shop ? 10 : 7) >= 0 && p.x + (p.shop ? 11 : 7) <= m.w, `${m.name} ${p.x}, ${p.y}`);
  }
  const M = CK.MAP;
  for (const n of [...M.nodes, ...CK.OLD.nodes]) { assert.ok(n[1] - 22 >= 1, `your arrow at ${n}`); assert.ok(n[1] + 8 <= M.h && n[0] - 7 >= 0 && n[0] + 8 <= M.w, `the bike at ${n}`); }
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
  for (const k of ["block", "old"]) assert.equal(bright(app.ctx.get("STREETS")[k]), 0, "the street: " + k);
  for (const k of ["bus", "busUp", "down2"]) assert.equal(bright(ART[k]), 0, k);
  for (const t of ["2", "3", "4"]) for (const k of ["side", "back", "front"]) assert.ok(bright(ART[k + t]) <= 9, `${k}${t}: ${bright(ART[k + t])}`);
  for (const k of ["side", "back", "front", "down", "here"]) assert.ok(bright(ART[k]) > 24, `${k}: ${bright(ART[k])}`);
});

test("the pause key stops everything; a swipe rides on", () => {
  const { app, S, drag, run } = start(331, 473); run(0.2); drag(200, 400, 30, 0); run(1);
  const st = app.ctx.get("game").stage;
  app.pointerRaw("pointerdown", 325, (st.y + 9) * st.k); app.frame(); app.pointerRaw("pointerup", 325, (st.y + 9) * st.k); run(0.1);
  assert.equal(S().phase, "rest"); const t = S().run.t; run(2); assert.equal(S().run.t, t);
  drag(200, 400, 0, -30); assert.equal(S().phase, "ride"); run(0.5); assert.ok(S().run.t > t);
});

test("three minutes end on the result, and one press rides again", () => {
  const { app, S, drag, run, heard } = start(331, 473, "en"); run(0.2); drag(200, 400, 30, 0);
  run(181.5); assert.equal(S().phase, "over");
  assert.ok(heard.sfx.includes("win") || heard.sfx.includes("lose"));
  const st = app.ctx.get("game").stage, y = (st.y + 172) * st.k;
  run(1); app.pointerRaw("pointerdown", 160, y); app.frame(); app.pointerRaw("pointerup", 160, y); app.frame();
  assert.equal(S().phase, "ready"); assert.equal(S().run.t, 0);
});

test("the day comes back, a win opens the next one, and junk in the save is day one", async () => {
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
  for (const [saved, day] of [[{ v: 2, day: 4, best: [9, 9, 9, 9] }, 4], [{ v: 2, day: 77, best: "x" }, 4], [{ v: 1, day: 3, best: [31, 9, 9], king: true }, 2], [{ v: 1, day: 1, best: [12, 0, 0] }, 1], [{ v: 1, day: "?" }, 1], [null, 1], [{ v: 9, day: 2 }, 1]]) {
    const { S, app } = start(331, 473, "zh", saved); await settle(); assert.equal(S().day, day); assert.equal(S().run.rivals.length, Math.min(3, day));
    /* the first saves counted orders; day one is the same day, so its record becomes money */
    if (saved && saved.v === 1 && saved.day === 3) { const k = app.ctx.get("SAVE"); assert.deepEqual([...k.best], [155, 0, 0, 0]); assert.equal(k.king, false); }
  }
  /* a tap on the line with the day goes round the days you have reached; anywhere else sets off */
  { const { S, app, run } = start(331, 473, "zh", { v: 2, day: 3, best: [] }); await settle(); run(0.2);
    const st = app.ctx.get("game").stage, tap = (x, y) => { app.pointerRaw("pointerdown", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); app.pointerRaw("pointerup", (st.x + x) * st.k, (st.y + y) * st.k); app.frame(); };
    tap(40, 96); assert.equal(S().day, 1); tap(40, 96); assert.equal(S().day, 2); assert.equal(S().phase, "ready"); tap(80, 190); assert.equal(S().phase, "ride"); assert.equal(S().day, 2); }
  { const { drag, run, heard } = start(331, 473, "zh", { v: 9, day: 2 }); await settle(); run(0.2); drag(200, 400, 30, 0); run(182); assert.equal(heard.saves.length, 0, "a newer version's save is left alone"); }
  const { S, app, drag, run, heard } = start(331, 473); await settle(); run(0.2); drag(200, 400, 30, 0); run(1);
  S().run.me.earn = 999; run(181);
  assert.equal(S().phase, "over"); assert.equal(heard.saves.at(-1).day, 2); assert.ok(heard.saves.at(-1).best[0] >= 999);
  const st = app.ctx.get("game").stage, y = (st.y + 172) * st.k;
  run(1); app.pointerRaw("pointerdown", 160, y); app.frame(); app.pointerRaw("pointerup", 160, y); app.frame();
  assert.equal(S().day, 2); assert.equal(S().phase, "ready");
});

test("the song parses, and its channels are eight bars each", () => {
  const { app } = start(331, 473), chip = runScript("runtime/chip.js", {}).LopdaChip, song = app.ctx.get("SND").song;
  const whole = chip.parse(song); assert.equal(whole.error, undefined, whole.error);
  for (const ch of ["p1", "p2", "tri", "noise"]) {
    const r = chip.parse({ bpm: 120, [ch]: song[ch] });
    assert.ok(Math.abs(r.song.beats - 32) < 1e-6, `${ch}: ${r.song.beats / 4} bars`);
  }
});
