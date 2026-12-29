// registry/apps/pick-one: the rules (src/model.js) without a DOM, the scene catalogue, and the visual contracts.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read } from "./helpers.mjs";

const SRC = "registry/apps/pick-one/src/";
function load(...files) {
  const ctx = vm.createContext({});
  for (const f of files) vm.runInContext(read(SRC + f), ctx, { filename: f });
  return ctx;
}
const M = load("model.js").POModel;
const WORDS = load("words.js").POWords;
const seeded = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const css = () => { const h = read("registry/apps/pick-one/index.html"); return h.slice(0, h.indexOf("</style>")); };

test("pick-one: options are split, trimmed, deduplicated and capped", () => {
  assert.deepEqual([...M.parseOptions("面\n米饭, 面；汤、\n   ")], ["面", "米饭", "汤"]);
  assert.equal(M.parseOptions("a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z,aa,ab,ac,ad,ae,af,ag,ah,ai,aj").length, 30);
  assert.equal(M.parseOptions("太长".repeat(30)).length, 0);
});

test("pick-one: the local bag gives every option once, then reshuffles without starting on the last pick", () => {
  const options = ["面", "饭", "粉", "汤"];
  let bag = null, got = [];
  for (let i = 0; i < 4; i++) {
    const r = M.draw(options, bag, "", seeded(7 + i));
    got.push(r.pick);
    bag = r.bag;
  }
  assert.deepEqual([...got].sort(), [...options].sort());
  assert.notEqual(M.draw(options, bag, got[3], seeded(43)).pick, got[3]);
  assert.equal(M.draw([], bag, "", seeded(1)), null);
});

test("pick-one: an AI answer is checked before it can reach the screen, including its hint", () => {
  const ok = M.cleanPick({ pick: "一局两人对弈的棋类", hint: "两人 / 半小时" }, []);
  assert.equal(ok.pick, "一局两人对弈的棋类");
  assert.equal(ok.hint, "两人 / 半小时");
  assert.equal(M.cleanPick({ pick: "面", hint: "x".repeat(40) }, []).hint, "");
  assert.equal(M.cleanPick({ pick: "面", hint: 3 }, []).hint, "");
  assert.equal(M.cleanPick({ pick: "   " }, []), null);
  assert.equal(M.cleanPick({ pick: 0 }, []), null);
  assert.equal(M.cleanPick({ pick: "一行\n两行" }, []), null);
  assert.equal(M.cleanPick({ pick: "面😂" }, []), null);
  assert.equal(M.cleanPick({ pick: "x".repeat(37) }, []), null);
  assert.equal(M.cleanPick({ pick: "煲仔饭" }, ["煲仔饭"]), null);
  assert.equal(M.cleanPick({ pick: "Ramen" }, ["ramen"]), null);
  assert.deepEqual(JSON.parse(JSON.stringify(M.extractJson('好：{"pick":"面","hint":"微辣"} 就这样'))), { pick: "面", hint: "微辣" });
  assert.equal(M.extractJson("没有 JSON"), null);
});

test("pick-one: AI sentence splitting returns a clean list of at least two options", () => {
  assert.deepEqual([...M.cleanItems({ items: ["米饭", "面条", " ", "米饭", "披萨"] })], ["米饭", "面条", "披萨"]);
  assert.deepEqual([...M.cleanItems(["a", "b"])], ["a", "b"]);
  assert.equal(M.cleanItems({ items: ["只有一个"] }), null);
  assert.equal(M.cleanItems({ items: ["a", 3, "b😂"] }), null);
  assert.equal(M.cleanItems(null), null);
});

test("pick-one: offline picks avoid the ones already shown this round and wrap around", () => {
  const bank = ["面", "饭", "粉"];
  assert.equal(M.offlinePick(bank, ["面"], 0), "饭");
  assert.equal(M.offlinePick(bank, ["饭", "粉"], 0), "面");
  assert.equal(M.offlinePick(bank, bank, 0), "面");
});

test("pick-one: saves stay additive and a newer schema is never overwritten", () => {
  assert.equal(M.normalize({ v: 2 }), null);
  const s = M.normalize({ v: 1, theme: "paper", lists: [{ id: "l1", name: "午饭", items: ["面"] }], picks: [{ mode: "ai", text: "面", at: 1 }] });
  assert.equal(s.theme, undefined);
  assert.equal(s.lists, undefined);
  assert.equal(s.picks.length, 1);
  assert.equal(M.normalize(null).v, 1);
  M.remember(s.last, "ai:lunch", "面");
  M.remember(s.last, "ai:lunch", "饭");
  assert.deepEqual([...s.last["ai:lunch"]], ["饭", "面"]);
  for (let i = 0; i < 80; i++) M.remember(s.last, "ai:lunch", "p" + i);
  assert.equal(s.last["ai:lunch"].length, 8);
});

test("pick-one: both languages carry the 14 core scenes with relevant hints and clean offline banks", () => {
  const zh = WORDS.zh, en = WORDS.en;
  const ids = ["breakfast", "lunch", "dinner", "late", "drink", "groceries", "boardgame", "watch", "relax", "sport", "weekend", "outfit", "chores", "focus"];
  assert.deepEqual([...zh.scenes.map((x) => x.id)], ids);
  assert.deepEqual([...en.scenes.map((x) => x.id)], ids);
  for (const gone of ["music", "read", "trip", "commute", "rain", "tidy", "move", "spend", "health", "date", "gift", "parents", "pet"]) {
    assert.equal(zh.bank[gone], undefined, gone);
    assert.equal(en.bank[gone], undefined, gone);
  }
  for (const lang of [zh, en]) {
    for (const sc of lang.scenes) {
      const bank = lang.bank[sc.id];
      assert.ok(bank && bank.length === 6, sc.id);
      assert.equal(new Set(bank).size, 6, sc.id);
      assert.ok(bank.every((x) => M.plain(x) && x.length <= 36), sc.id);
      assert.ok(M.plain(sc.hint) && sc.hint.length <= 32, sc.id);
      assert.ok(lang.ask(sc.ask, sc.hint, ["x"]).includes(sc.hint));
    }
    const hintOf = (id) => lang.scenes.find((x) => x.id === id).hint;
    assert.doesNotMatch(hintOf("boardgame"), /微辣|spicy/);
    assert.match(hintOf("boardgame"), /人数|players/);
    assert.match(hintOf("lunch"), /口味|flavor/);
    assert.match(hintOf("lunch"), /预算|budget/);
    assert.ok(lang.ask("午饭吃什么？", ["只有一块钱", "不要蛋"], []).includes("只有一块钱"));
    assert.ok(lang.ask("午饭吃什么？", ["只有一块钱", "不要蛋"], []).includes("不要蛋"));
    assert.match(lang.sys, /编造|never invent/i);
    assert.match(lang.sys, /无法同时满足|没有符合全部条件|cannot all be satisfied|no feasible/i);
    assert.match(lang.sys, /一个主要行动|one main action/i);
    assert.match(lang.badPick, /编造|invent/i);
    assert.doesNotMatch(lang.badPick, /\{reason\}/);
    const all = Object.values(lang.bank).flat().join(" | ");
    assert.doesNotMatch(all, /卡坦|狼人|UNO|Catan|werewolf|wand toy|逗猫棒/i);
  }
  for (let i = 0; i < zh.scenes.length; i++) {
    const id = zh.scenes[i].id;
    assert.equal(en.bank[id].length, zh.bank[id].length, id);
  }
});

test("pick-one: one flat paper look, no reverse video, and no text under 14 px on a mid band", () => {
  const s = css();
  assert.match(s, /--bg:#a3ad7e;--fg:#1f2a14;--band:#7d8a58/);
  assert.doesNotMatch(s, /#stage\.(ink|paper)/);
  assert.match(s, /\.btn\.primary\{background:var\(--band\);border-color:var\(--fg\)\}/);
  assert.match(s, /\.card\{background:var\(--band\);color:var\(--fg\)/);
  for (const sel of [".muted", ".note", ".card .where", ".tags span"])
    assert.ok(Number(s.match(new RegExp(sel.replaceAll(".", "\\.") + "\\{[^}]*font-size:(\\d+)px"))[1]) >= 14, sel);
});

test("pick-one: loading animates inside the card without shifting anything on screen", () => {
  const s = css(), app = read("registry/apps/pick-one/src/app.js");
  assert.match(s, /\.card \.foot\{height:22px;min-height:22px/);
  assert.match(s, /\.card \.load i\{[^}]*animation:po 1\.2s ease-in-out infinite/);
  assert.match(s, /prefers-reduced-motion/);
  assert.doesNotMatch(s, /\.btn:disabled\{opacity/);
  assert.doesNotMatch(app, /sess\.loading \? W\.thinking : sess\.pick/);
  assert.doesNotMatch(app, /\.disabled = !!sess\.loading/);
});

test("pick-one: touch-first, no duplicate title header, no switching tabs, undo and menu rows", () => {
  const m = JSON.parse(read("registry/apps/pick-one/manifest.json"));
  const app = read("registry/apps/pick-one/src/app.js");
  const s = css();
  assert.equal(m.buttons, undefined);
  assert.equal(m.keys, true);
  assert.doesNotMatch(s, /^header\{/m);
  assert.doesNotMatch(app, /W\.title|W\.keyHome|W\.keyPage|\.tabs/);
  assert.match(app, /PAD\.menu\(\[\{ id: "log", text: W\.logTitle \}, \{ id: "bank", text: W\.bankTitle \}, \{ id: "line", text: W\.aiLine \}\]\)/);
  assert.match(app, /W\.prev/);
  assert.match(s, /\.undoRow\{height:44px;min-height:44px/);
  assert.match(s, /\.undo\.on\{color:var\(--fg\);border-color:var\(--fg\);border-style:solid\}/);
  assert.match(app, /W\.prev/);
  assert.match(app, /W\.splitWithAi/);
  assert.match(m.aiSends.zh.out, /从我的里挑/);
  assert.match(m.aiSends.en.out, /From mine/);
});

test("pick-one: a good AI pick joins that scene's offline pool, filtered, newest first, capped", () => {
  assert.equal(M.goodExtra("番茄鸡蛋面"), true);
  assert.equal(M.goodExtra("没有符合全部条件的可行提议"), false);
  assert.equal(M.goodExtra("No feasible suggestion meets all conditions"), false);
  assert.equal(M.goodExtra("随便"), false);
  assert.equal(M.goodExtra("面或饭"), false);
  assert.equal(M.goodExtra("面？"), false);
  assert.equal(M.goodExtra("面"), true);
  assert.equal(M.goodExtra(""), false);
  assert.equal(M.goodExtra("   "), false);
  assert.equal(M.goodExtra("x".repeat(37)), false);
  assert.equal(M.goodExtra("一行\n两行"), false);
  const base = ["一份鸡肉盖饭"], ex = {};
  assert.equal(M.addExtra(ex, "lunch", "番茄鸡蛋面", base), true);
  assert.equal(M.addExtra(ex, "lunch", "番茄鸡蛋面", base), false);
  assert.equal(M.addExtra(ex, "lunch", "一份鸡肉盖饭", base), false);
  assert.equal(M.addExtra(ex, "lunch", "没有符合全部条件的可行提议", base), false);
  assert.equal(M.addExtra(ex, "lunch", "米饭", base), true);
  assert.deepEqual([...ex.lunch], ["米饭", "番茄鸡蛋面"]);
  for (let i = 0; i < 60; i++) M.addExtra(ex, "lunch", "备选" + i, base);
  assert.equal(ex.lunch.length, M.EXTRA_MAX);
  assert.equal(ex.lunch[0], "备选59");
  assert.equal(ex.lunch.includes("番茄鸡蛋面"), false);
  assert.equal(M.bankOf(["a", "b"], ["b", "c"]).length, 3);
});

test("pick-one: a bank file round-trips through export and import, capped and deduplicated", () => {
  const base = { lunch: ["一份鸡肉盖饭"], watch: ["看一部轻松的喜剧"] };
  const doc = M.exportBank(base, { lunch: ["番茄鸡蛋面"] }, "zh");
  assert.equal(doc.kind, "pick-one-bank");
  assert.deepEqual([...doc.scenes.lunch], ["一份鸡肉盖饭", "番茄鸡蛋面"]);
  const parsed = M.parseBank(JSON.stringify(doc));
  assert.equal(parsed.count, 3);
  const imp = {}, r = M.mergeExtra(imp, parsed, (id) => base[id], 4);
  assert.deepEqual({ added: r.added, skipped: r.skipped, scenes: r.scenes }, { added: 1, skipped: 2, scenes: 1 });
  assert.deepEqual([...imp.lunch], ["番茄鸡蛋面"]);
  assert.equal(imp.watch, undefined);
  const bare = M.parseBank('{"lunch":["米饭","米饭","随便","面或饭",3],"nope":["不存在的场景词"],"watch":["看一部老电影"]}');
  assert.equal(bare.count, 3);
  const r2 = M.mergeExtra(imp, bare, (id) => base[id], 4);
  assert.deepEqual({ added: r2.added, skipped: r2.skipped, scenes: r2.scenes }, { added: 2, skipped: 1, scenes: 2 });
  assert.deepEqual([...imp.lunch], ["番茄鸡蛋面", "米饭"]);
  assert.deepEqual([...imp.watch], ["看一部老电影"]);
  assert.equal(imp.nope, undefined);
  const full = { lunch: ["keep1", "keep2"] };
  const r3 = M.mergeExtra(full, { scenes: { lunch: ["new1", "new2"] } }, () => ["base"], 3);
  assert.deepEqual({ added: r3.added, skipped: r3.skipped }, { added: 1, skipped: 1 });
  assert.deepEqual([...full.lunch], ["keep1", "keep2", "new1"]);
  assert.equal(M.parseBank("not json"), null);
  assert.equal(M.parseBank("{}"), null);
  assert.equal(M.parseBank(JSON.stringify({ scenes: { lunch: ["随便", 3] } })), null);
});

test("pick-one: the open-source dish pack is clean, public domain and adds once", () => {
  const PACK = load("pack.js").POPack;
  const zh = WORDS.zh;
  assert.equal(PACK.license, "Unlicense");
  assert.match(PACK.source, /Anduin2017\/HowToCook/);
  for (const id of Object.keys(PACK.scenes)) {
    assert.ok(zh.bank[id], id);
    const items = PACK.scenes[id];
    assert.ok(items.length >= 8, id);
    assert.ok(items.every((x) => M.goodExtra(x) && x.length <= 16), id);
    assert.equal(new Set(items).size, items.length, id);
    assert.ok(items.every((x) => !zh.bank[id].includes(x)), id);
  }
  assert.doesNotMatch(Object.values(PACK.scenes).flat().join("|"), /酒|啤|莫吉托|金菲士|金汤力|长岛|B52|空气炸锅|微波炉|电饭煲|老干妈/);
  const ex = {};
  const r1 = M.mergeExtra(ex, { scenes: PACK.scenes }, (id) => zh.bank[id], M.EXTRA_MAX);
  assert.ok(r1.added >= 40);
  const r2 = M.mergeExtra(ex, { scenes: PACK.scenes }, (id) => zh.bank[id], M.EXTRA_MAX);
  assert.equal(r2.added, 0);
});

test("pick-one: the player can add scenes of their own, and recent scenes stay ordered and capped", () => {
  const custom = [], taken = WORDS.zh.scenes.map((x) => x.id);
  assert.equal(M.addScene(custom, { id: "lunch", label: "咖啡" }, taken), null);
  assert.equal(M.addScene(custom, { id: "c1", label: "   " }, taken), null);
  const sc = M.addScene(custom, { id: "c1", label: " 咖啡 ", ask: "", hint: "热的 / 少糖" }, taken);
  assert.deepEqual(JSON.parse(JSON.stringify(sc)), { id: "c1", label: "咖啡", ask: "咖啡", hint: "热的 / 少糖" });
  assert.equal(custom.length, 1);
  const bare = M.addScene(custom, { id: "c9", label: "喝茶" }, taken);
  assert.deepEqual(JSON.parse(JSON.stringify(bare)), { id: "c9", label: "喝茶", ask: "喝茶", hint: "" });
  assert.equal(M.addScene(custom, { id: "c1", label: "重复" }, taken), null);
  assert.equal(M.addScene(custom, { id: "c2", label: "x".repeat(17) }, taken), null);
  assert.equal(M.addScene(custom, { id: "c3", label: "咖啡", ask: "x".repeat(80), hint: "y".repeat(40) }, taken).ask.length, 60);
  for (let i = 0; i < 30; i++) M.addScene(custom, { id: "k" + i, label: "场景" + i }, taken);
  assert.equal(custom.length, M.SCENE_MAX);
  const recent = [];
  M.touchRecent(recent, "watch"); M.touchRecent(recent, "lunch"); M.touchRecent(recent, "watch");
  assert.deepEqual([...recent], ["watch", "lunch"]);
  for (let i = 0; i < 20; i++) M.touchRecent(recent, "s" + i);
  assert.equal(recent.length, M.RECENT_MAX);
  assert.equal(recent[0], "s19");
});

test("pick-one: bank import and export cover a scene of the player's own (empty built-in base)", () => {
  const base = { lunch: ["一份鸡肉盖饭"], c1: [] };
  const ex = {};
  const r = M.mergeExtra(ex, { scenes: { c1: ["美式", "拿铁"], lunch: ["一份鸡肉盖饭"], nope: ["无此场景"] } }, (id) => base[id], 4);
  assert.deepEqual({ added: r.added, skipped: r.skipped, scenes: r.scenes }, { added: 2, skipped: 2, scenes: 1 });
  assert.deepEqual([...ex.c1], ["美式", "拿铁"]);
  const doc = M.exportBank(base, ex, "zh");
  assert.deepEqual([...doc.scenes.c1], ["美式", "拿铁"]);
});

test("pick-one: saves keep the scene extras additively and drop junk", () => {
  const s = M.normalize({ v: 1, extra: { lunch: ["番茄鸡蛋面", "番茄鸡蛋面", "随便", 3], Bad_Id: ["x"], watch: "nope" } });
  assert.deepEqual([...s.extra.lunch], ["番茄鸡蛋面"]);
  assert.equal(s.extra.Bad_Id, undefined);
  assert.equal(s.extra.watch, undefined);
  assert.deepEqual(Object.keys(M.fresh().extra), []);
});

test("pick-one: saves keep custom scenes and recent scenes additively and drop junk", () => {
  const s = M.normalize({ v: 1, custom: [
    { id: "c1", label: "咖啡", ask: "喝什么咖啡？", hint: "热的" },
    { id: "c1", label: "重复" },
    { id: "Bad", label: "坏" },
    { id: "c2", label: "" },
    "nope"
  ], recent: ["watch", "watch", "Bad Id", 3, "c1"] });
  assert.deepEqual(JSON.parse(JSON.stringify(s.custom)), [{ id: "c1", label: "咖啡", ask: "喝什么咖啡？", hint: "热的" }]);
  assert.deepEqual([...s.recent], ["watch", "c1"]);
  assert.deepEqual([...M.fresh().custom], []);
  assert.deepEqual([...M.fresh().recent], []);
});

test("pick-one: AI picks feed the scene bank, and the bank page exports, imports and adds the pack", () => {
  const app = read("registry/apps/pick-one/src/app.js");
  const m = JSON.parse(read("registry/apps/pick-one/manifest.json"));
  assert.match(app, /M\.addExtra\(S\.extra, sess\.scene, ok\.pick, W\.bank\[sess\.scene\] \|\| \[\], M\.EXTRA_MAX\)/);
  assert.match(app, /function bankOf\(id\) \{ return M\.bankOf\(W\.bank\[id\], S\.extra && S\.extra\[id\]\); \}/);
  assert.match(app, /var bank = sess\.scene \? bankOf\(sess\.scene\) : null;/);
  assert.match(app, /PAD\.exportFile\(\{ name: "pick-one-bank\.json", type: "application\/json"/);
  assert.match(app, /PAD\.importFile\(\{ accept: \["application\/json", "\.json"\] \}\)/);
  assert.match(app, /M\.mergeExtra\(S\.extra, \{ scenes: POPack\.scenes \}/);
  assert.match(app, /if \(canFiles\(\)\) \{/);
  assert.match(app, /M\.touchRecent\(S\.recent, sc\.id\)/);
  assert.match(app, /var QUICK = \["breakfast", "lunch", "dinner", "late", "drink", "weekend"\], RECENT_CHIPS = 2;/);
  assert.match(app, /M\.addScene\(S\.custom, \{ id: id, label: newLabel, ask: newAsk \}, takenIds\(\), M\.SCENE_MAX\)/);
  assert.match(app, /box\.appendChild\(el\("span", "muted", cap\)\)/);
  assert.match(app, /field\("input", W\.sceneName, newLabel/);
  assert.match(app, /field\("input", W\.sceneAsk, newAsk/);
  assert.match(app, /field\("textarea", W\.sceneItems, newItems/);
  assert.doesNotMatch(app, /newHint|W\.sceneHint|sceneFormHint/);
  assert.doesNotMatch(read("registry/apps/pick-one/src/words.js"), /sceneHint|sceneFormHint/);
  assert.match(app, /function delScene\(id\)/);
  assert.match(app, /allScenes\(\)\.forEach/);
  assert.match(app, /M\.exportBank\(bankBase\(\), S\.extra/);
  assert.deepEqual([...m.permissions], ["ai", "files"]);
});

test("pick-one: proposals keep thinking room and carry all constraints added this round", () => {
  const app = read("registry/apps/pick-one/src/app.js");
  const m = JSON.parse(read("registry/apps/pick-one/manifest.json"));
  assert.match(app, /W\.ask\(sess\.question, sess\.constraints, histPicks\(sess\)\)/);
  assert.match(app, /sess\.constraints\.push\(v\)/);
  assert.match(app, /messages: msgs, max: 160, json: true, temperature: 0\.7, game: "pickone"/);
  assert.doesNotMatch(app, /max: 160, json: true, quick: true/);
  assert.match(m.aiSends.zh.out, /每一句/);
  assert.match(m.aiSends.en.out, /every note/);
});
