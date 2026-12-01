// registry/apps/zhenyao-tower: where a loss goes back to. A new game (新游戏) must not be caught by the save of an older
// run: before this run's first save stone it goes to the title. 继续 resumes from the save on disk, and a stone of this run counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";

const APP = join(ROOT, "registry", "apps", "zhenyao-tower", "index.html");
const KEYS = { up: "ArrowUp", down: "ArrowDown", a: "x", b: "z", start: "Enter" };

/* a game on the title with a save on disk (the one 继续 loads), and a way to press buttons */
async function start() {
  const app = boot(APP);
  const get = app.ctx.get, KE = get("KeyboardEvent"), send = get("dispatchEvent");
  const run = async (n, pad) => {
    for (let i = 0; i < n; i++) {
      if (pad) pad(i);
      app.frame();
      await new Promise((r) => setImmediate(r));
    }
  };
  const tap = async (b) => { send(new KE("keydown", { key: KEYS[b] })); await run(3); send(new KE("keyup", { key: KEYS[b] })); await run(3); };
  await run(5);
  const save = { v: 1, map: "floor1", x: 6, y: 11, face: "up", hero: get("ZT").heroAt(1, 0), flags: { master: 1, entered: {}, opened: {}, beat: {} } };
  get("(lastSave = " + JSON.stringify(save) + "); titleRefresh()");
  return { app, get, run, tap };
}
/* the title menu is present immediately; pick item i */
async function pick(z, i) {
  for (let k = 0; k < i; k++) await z.tap("down");
  await z.tap("a");
}
/* a lost fight, with the hero where he is; A through "眼前一黑" until the scene changes */
async function lose(z) {
  z.get("afterFight({ result: 'lose', key: 'x' })");
  for (let i = 0; i < 40 && z.get("ZT").state().scene === "map"; i++) { await z.tap("a"); await z.run(20); }
  await z.run(120);
}

test("a new game that loses before its first save stone goes to the title, not to an older save", async () => {
  const z = await start();
  await pick(z, 1);                       // the menu lists 继续, 新游戏, 演武
  await z.run(200);
  assert.equal(z.get("ZT").state().map, "town");
  await lose(z);
  assert.equal(z.get("ZT").state().scene, "title");
});

test("继续 resumes the save on disk, and a loss goes back to it", async () => {
  const z = await start();
  await pick(z, 0);
  await z.run(300);
  assert.equal(z.get("ZT").state().map, "floor1");
  /* the hero moves; a loss puts him back at the stone */
  await lose(z);
  const st = z.get("ZT").state();
  assert.equal(st.scene, "map");
  assert.equal(st.map, "floor1");
});

test("a save stone of this run is where a loss goes back to", async () => {
  const z = await start();
  await pick(z, 1);
  await z.run(200);
  /* what a stone does: doSave() writes this run's progress */
  z.get("ZT").goto("road", { entered: true });
  await z.run(120);
  z.get("doSave()");
  assert.equal(z.get("runSave.map"), "road");
  await lose(z);
  const st = z.get("ZT").state();
  assert.equal(st.scene, "map");
  assert.equal(st.map, "road");
});

/* ---------- the field menu (START on a map) ---------- */
async function onRoad() {
  const z = await start();
  await pick(z, 1);
  await z.run(200);
  z.get("ZT").goto("road", { entered: true });
  await z.run(120);
  return z;
}

test("START on a map opens the menu; a pill heals, the count falls, B closes", async () => {
  const z = await onRoad();
  assert.equal(z.get("ZT").state().scene, "map");
  z.get("me.hp = 10");
  const pills = z.get("me.items.pill");
  assert.ok(pills > 0);
  await z.tap("start");
  assert.equal(z.get("fm.kind"), "main");
  await z.tap("a");                       // 物品
  assert.equal(z.get("fm.kind"), "items");
  await z.tap("a");                       // the first item is 回春丹
  assert.equal(z.get("me.hp"), Math.min(z.get("Rules.stats(me.level).maxHp"), 10 + z.get("BATTLE.ITEMS.pill.hp")));
  assert.ok(z.get("me.hp") > 10);
  assert.equal(z.get("me.items.pill"), pills - 1);
  /* full HP: the pill is refused and kept */
  z.get("me.hp = Rules.stats(me.level).maxHp");
  await z.tap("a");
  assert.equal(z.get("me.items.pill"), pills - 1);
  await z.tap("b");
  assert.equal(z.get("fm.kind"), "main");
  await z.tap("b");
  assert.equal(z.get("fm"), null);
});

test("the menu shows the status and the hero does not walk while it is open", async () => {
  const z = await onRoad();
  const at = z.get("ZT").state();
  await z.tap("start");
  await z.tap("down");
  await z.tap("a");
  assert.equal(z.get("fm.kind"), "status");
  await z.tap("up");
  const now = z.get("ZT").state();
  assert.deepEqual([now.x, now.y], [at.x, at.y]);
  await z.tap("b");
  await z.tap("b");
  assert.equal(z.get("fm"), null);
});

test("START does nothing during a dialogue", async () => {
  const z = await onRoad();
  z.get("talk([{ say: 'hello' }])");
  await z.run(10);
  const send = z.get("dispatchEvent"), KE = z.get("KeyboardEvent");
  send(new KE("keydown", { key: "Enter" }));    // START is also OK in a dialogue: it turns the page
  await z.run(2);
  send(new KE("keyup", { key: "Enter" }));
  await z.run(30);
  assert.equal(z.get("fm"), null);
  assert.equal(z.get("busy"), false);
});

/* ---------- the key hint at the bottom of a map (A talks, START opens the menu) ---------- */
test("the map's key hint is up on arrival and comes back after standing still, but never under the menu or a dialogue", async () => {
  const z = await onRoad();
  assert.equal(z.get("ZT").state().hint, true, "the hint is up on arrival");
  /* nothing pressed: four seconds and it goes, six and it is back */
  await z.run(6 * 60 + 20);
  assert.equal(z.get("ZT").state().hint, true, "back after standing still");
  /* the field menu takes the bottom of the screen: the hint is not drawn, even if its time is not up */
  await z.tap("start");
  assert.equal(z.get("fm.kind"), "main");
  assert.equal(z.get("ZT").state().hint, false, "input put it away");
  z.get("hintT = 2");
  assert.equal(z.get("ZT").state().hint, false, "the field menu leaves no room for it");
  await z.tap("b");
  assert.equal(z.get("fm"), null);
  /* nor under a dialogue, which is an overlay of its own over the map */
  z.get("talk([{ say: 'hello' }])");
  await z.run(2);
  z.get("hintT = 2");
  assert.equal(z.get("ZT").state().hint, false, "a dialogue leaves no room for it");
});

/* a cutscene seen before: A fast-forwards the motion, but every line of its dialogue is still shown (A also turns the page,
   and a skip that swallowed the dialogue lost the boss's entrance to the first press) */
test("a seen cutscene skips its motion with A but still shows every line: the boss's entrance", async () => {
  const z = await start();
  z.get("ZT").goto("top", { entered: true });
  await z.run(60);
  z.get("Cut").seen["top:boss"] = true;
  const game = z.get("game"), said = [], say = game.say;
  game.say = function (pages, o) { said.push(...pages); return say.call(this, pages, o); };
  z.get("startBoss()");
  const Battle = z.get("Battle");
  let f = 0;
  for (; f < 3000 && game.top() && game.top().enter !== Battle.scene.enter; f++) await z.run(1, () => {
    const KE = z.get("KeyboardEvent"), send = z.get("dispatchEvent");
    send(new KE(f % 6 < 3 ? "keydown" : "keyup", { key: "x" }));
  });
  assert.equal(game.top().enter, Battle.scene.enter, "the fight started");
  const want = z.get("STORY").top.boss.flatMap((p) => p.say);
  assert.deepEqual(said, want, "every line of the entrance was shown, in order");
  assert.ok(said.includes("您没有影子。"));
});

/* the boss's entrance from the roof's boss row; said: every line given to a dialogue box */
async function entrance(z, seen) {
  z.get("ZT").goto("top", { entered: true });
  await z.run(60);
  if (seen) z.get("Cut").seen["top:boss"] = true;
  const game = z.get("game"), said = [], say = game.say;
  game.say = function (pages, o) { said.push(...pages); return say.call(this, pages, o); };
  z.get("startBoss()");
  const inFight = () => game.top() && game.top().enter === z.get("Battle").scene.enter;
  const dialogue = () => game.top() && !game.top().enter && !z.get("Cut").state().asking;
  return { game, said, inFight, dialogue };
}

test("fast-forward: A shows 快进 in a seen cutscene, B takes it away and nothing is skipped", async () => {
  const z = await start();
  const e = await entrance(z, true);
  /* the hero walks to the master before the first line: A once */
  await z.run(10);
  await z.tap("a");
  assert.ok(z.get("Cut").state().hint, "the hint is up");
  assert.equal(z.get("Cut").skipping(), false, "one A does not skip");
  await z.tap("b");
  assert.equal(z.get("Cut").state().hint, false, "B took it away");
  assert.equal(z.get("Cut").skipping(), false);
  /* the hint also goes by itself after two seconds */
  await z.tap("a");
  await z.run(130);
  assert.equal(z.get("Cut").state().hint, false);
});

test("fast-forward: never in a cutscene seen for the first time", async () => {
  const z = await start();
  await entrance(z, false);
  await z.run(10);
  await z.tap("a");
  assert.equal(z.get("Cut").state().hint, false);
});

test("START skips a cutscene seen for the first time, after asking; B goes back to the same line", async () => {
  const z = await start();
  const e = await entrance(z, false);
  for (let i = 0; i < 600 && !e.dialogue(); i++) await z.run(1);
  assert.ok(e.dialogue(), "the first line is open");
  const lines = e.said.length;
  await z.tap("start");
  assert.ok(z.get("Cut").state().asking, "START asks first");
  await z.run(30);
  assert.equal(e.said.length, lines, "the cutscene waits while it asks");
  await z.tap("b");
  assert.equal(z.get("Cut").state().asking, false);
  assert.ok(e.dialogue(), "B goes back to the line that was open");
  assert.equal(e.said.length, lines, "START did not turn the page");
  await z.tap("start");
  await z.tap("a");
  for (let i = 0; i < 300 && !e.inFight(); i++) await z.run(1);
  assert.ok(e.inFight(), "skipped to the fight, as if the whole entrance had been watched");
  assert.equal(e.said.length, lines, "no line was shown after the skip");
  assert.equal(z.get("Battle").S().b.foes[0].id, "mirage");
});

test("START skips the ending to the credits, the same end as watching it", async () => {
  const z = await start();
  z.get("ZT").goto("ending");
  await z.run(30);
  await z.tap("start");
  await z.tap("a");
  for (let i = 0; i < 300 && z.get("ZT").state().scene !== "credits"; i++) await z.run(1);
  const st = z.get("ZT").state();
  assert.equal(st.scene, "credits");
  assert.ok(st.cleared || st.credits || st.ended, "the game counts as cleared");
});

/* ---------- #458: saves that cannot be read are kept, never written over ---------- */
/* a fake PAD whose load answers with `answer(key)`; every write is recorded */
function padWith(answer) {
  const writes = [], listeners = {};
  const pad = {
    lang: "zh",
    save(k, v) { writes.push([k, v]); },
    load(k) { return answer(k); },
    remove() {}, sfx() {}, ambience() {},
    music: { play() {}, stop() {} },
    on(t, fn) { (listeners[t] ||= []).push(fn); }, off() {}, isDown() { return false; }
  };
  return { pad, writes, listeners };
}
async function titleWith(answer) {
  const { pad, writes, listeners } = padWith(answer);
  const app = boot(APP, { pad });
  const get = app.ctx.get;
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await new Promise((r) => setImmediate(r)); } };
  await run(5);
  const items = get("titleItems")().map((it) => it.label);
  return { get, run, writes, items };
}

test("a save the runtime cannot read leaves the title without 新游戏 and nothing is written", async () => {
  const z = await titleWith(() => Promise.reject({ code: "corrupt" }));
  assert.equal(z.get("saveLocked"), "corrupt");
  assert.deepEqual(z.items, ["演武", "听曲"]);
  assert.ok(!z.items.includes("新游戏"));
  /* even a save stone or a cutscene's end writes nothing */
  z.get("writeSeen()");
  assert.equal(z.writes.length, 0);
});

test("a progress save from a newer version is kept: no 继续, no new game, no writes", async () => {
  const z = await titleWith((k) => Promise.resolve(k === "progress" ? { v: 2, map: "top" } : null));
  assert.equal(z.get("saveLocked"), "newer");
  assert.equal(z.get("lastSave"), null);
  assert.deepEqual(z.items, ["演武", "听曲"]);
  z.get("writeSeen()");
  assert.equal(z.writes.length, 0);
});

test("a readable save still offers 继续 and 新游戏, and 继续 says the floor", async () => {
  const z = await titleWith((k) => Promise.resolve(k === "progress"
    ? { v: 1, map: "floor1", x: 6, y: 11, face: "up", hero: { lv: 1 }, flags: { master: 1, entered: {}, opened: {}, beat: {} } } : null));
  assert.equal(z.get("saveLocked"), null);
  assert.deepEqual(z.items, ["继续", "新游戏", "演武", "听曲"]);
  assert.equal(z.get("titleItems()")[0].status, "第 1 层");
  /* the roof is the map's own name, not a third numbered floor */
  assert.equal(z.get("titleFloor('floor2')"), "第 2 层");
  assert.equal(z.get("titleFloor('top')"), "塔顶");
  assert.equal(z.get("titleFloor('town')"), "小镇");
});

test("the title menu is ready at once and stops at its ends", async () => {
  const z = await start();
  assert.equal(z.get("titleMenu.index()"), 0);
  await z.tap("up");
  assert.equal(z.get("titleMenu.index()"), 0, "Up at 继续 stays there");
  await z.tap("down");
  assert.equal(z.get("titleMenu.index()"), 1, "Down moves to 新游戏");
});

test("START picks a row on the title menu", async () => {
  const z = await start();
  await z.tap("down");                    // 新游戏
  await z.tap("start");
  await z.run(200);
  assert.equal(z.get("ZT").state().map, "town");
});

test("A picks the selected title item", async () => {
  const z = await start();
  await z.tap("a");
  await z.run(200);
  assert.equal(z.get("ZT").state().map, "floor1");
});

test("the title is shown during save reads, with save-dependent choices locked", async () => {
  let releaseSeen;
  const seen = new Promise((resolve) => { releaseSeen = resolve; });
  const { pad } = padWith((k) => k === "seen" ? seen : Promise.resolve(null));
  const app = boot(APP, { pad });
  const get = app.ctx.get;
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await new Promise((r) => setImmediate(r)); } };
  await run(5);
  assert.equal(get("savesReady"), false);
  assert.ok(get("titleMenu"), "the title menu is mounted immediately");
  assert.equal(get("titleItems()")[0].reason, "读取中…");
  assert.equal(get("titleItems()")[1].reason, "读取中…");
  releaseSeen(null);
  await run(5);
  assert.equal(get("savesReady"), true);
  assert.equal(get("titleItems()")[0].label, "新游戏", "the list updates when both loads have settled");
});

/* B is intentionally inert; the shared menu owns selection and refuses locked items. */
test("the title menu ignores B and locked 听曲 stays on the title", async () => {
  const z = await start();
  const title = z.get("titleMenu");
  assert.ok(title);
  const at = title.index();
  await z.tap("b");
  assert.equal(title.index(), at);
  for (let i = 0; i < 3; i++) await z.tap("down");
  await z.tap("a");                       // locked: it does not open the music room
  assert.equal(z.get("where"), "title");
  assert.equal(z.get("titleMenu"), title);
  assert.equal(title.index(), 3);
});

/* ---------- the mis-tap guard (runtime 1.9.0, SPEC.md 6.10) ----------
   Progress is only written at a stone, so HOME must be held while the run has moved on from it, and not otherwise. */
test("HOME is guarded only while there is progress since the last save stone", async () => {
  const z = await start();
  const calls = [];
  const backs = [];
  globalThis.PAD = { guard: (t) => { calls.push(t); }, on: (t, f) => { if (t === "back") backs.push(f); },
    off: (t, f) => { if (t === "back") backs.splice(backs.indexOf(f), 1); } };
  try {
    const guard = () => (calls.length ? calls[calls.length - 1] : null);
    await z.run(40);
    assert.equal(guard(), null, "the title is never guarded");
    await pick(z, 0);                     // 继续: the hero stands on the stone he saved at
    await z.run(300);
    assert.equal(z.get("ZT").state().map, "floor1");
    assert.equal(guard(), null, "a continue that has not moved yet loses nothing");
    z.get("hero.c += 1");                 // a step away from the stone
    await z.run(40);
    assert.match(guard(), /上次存档后的进度会丢|Progress since the last save/);
    z.get("doSave()");                    // what a stone does
    await z.run(40);
    assert.equal(guard(), null, "a save stone ends the guard at once");
    z.get("me.gold = (me.gold || 0) + 5");
    await z.run(40);
    assert.ok(guard(), "a change to the hero counts as progress");
    /* ◂ (UI.md 8.1): the field menu while progress would be lost, then the title, where ◂ closes the app */
    assert.equal(backs.length, 1, "a map takes ◂");
    backs[0]();
    await z.run(5);
    assert.equal(z.get("fm.kind"), "main", "◂ opens the field menu first");
    backs[0]();
    await z.run(120);
    assert.equal(z.get("ZT").state().scene, "title", "◂ in the field menu goes to the title");
    assert.equal(backs.length, 0, "on the title ◂ closes the app");
    assert.equal(guard(), null);
  } finally { delete globalThis.PAD; }
});
