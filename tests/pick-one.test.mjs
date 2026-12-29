// registry/apps/pick-one: the rules (src/model.js) without a DOM, and the two languages' scenes.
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
  const next = M.draw(options, bag, got[3], seeded(43));
  assert.notEqual(next.pick, got[3]);
  assert.equal(M.draw([], bag, "", seeded(1)), null);
});

test("pick-one: an AI answer is checked before it can reach the screen", () => {
  assert.equal(M.cleanPick({ pick: "煲仔饭", tags: ["暖", "微辣"] }, []).pick, "煲仔饭");
  assert.equal(M.cleanPick({ pick: "煲仔饭", tags: ["暖", "微辣"] }, []).tags.length, 2);
  assert.equal(M.cleanPick({ pick: "煲仔饭", tags: ["a", "b", "c"] }, []).tags.length, 2);
  assert.equal(M.cleanPick({ pick: "   " }, []), null);
  assert.equal(M.cleanPick({ pick: 0 }, []), null);
  assert.equal(M.cleanPick({ pick: "面", tags: [3] }, []).tags.length, 0);
  assert.equal(M.cleanPick({ pick: "一行\n两行" }, []), null);
  assert.equal(M.cleanPick({ pick: "面😂" }, []), null);
  assert.equal(M.cleanPick({ pick: "x".repeat(37) }, []), null);
  assert.equal(M.cleanPick({ pick: "煲仔饭" }, ["煲仔饭"]), null);
  assert.equal(M.cleanPick({ pick: "Ramen" }, ["ramen"]), null);
  assert.deepEqual(JSON.parse(JSON.stringify(M.extractJson('好：{"pick":"面","tags":[]} 就这样'))), { pick: "面", tags: [] });
  assert.equal(M.extractJson("没有 JSON"), null);
});

test("pick-one: offline picks avoid the ones already shown this round and wrap around", () => {
  const bank = ["面", "饭", "粉"];
  assert.equal(M.offlinePick(bank, ["面"], 0), "饭");
  assert.equal(M.offlinePick(bank, ["饭", "粉"], 0), "面");
  assert.equal(M.offlinePick(bank, bank, 0), "面");
});

test("pick-one: saves stay additive and a newer schema is never overwritten", () => {
  assert.equal(M.normalize({ v: 2 }), null);
  const s = M.normalize({ v: 1, theme: "paper", lists: [{ id: "l1", name: "午饭", items: ["面", "饭"] }] });
  assert.equal(s.theme, undefined);             /* an old theme field is ignored, never written back */
  assert.equal(s.lists.length, 1);
  assert.equal(M.normalize(null).v, 1);
  M.remember(s.last, "ai:lunch", "面");
  M.remember(s.last, "ai:lunch", "饭");
  assert.deepEqual([...s.last["ai:lunch"]], ["饭", "面"]);
  for (let i = 0; i < 80; i++) M.remember(s.last, "ai:lunch", "p" + i);
  assert.equal(s.last["ai:lunch"].length, 8);
});

test("pick-one: both languages carry the same six scenes and clean offline suggestions", () => {
  const zh = WORDS.zh, en = WORDS.en;
  assert.equal(zh.scenes.length, 6);
  assert.deepEqual(en.scenes.map((x) => x.id), zh.scenes.map((x) => x.id));
  for (const lang of [zh, en]) {
    for (const sc of lang.scenes) {
      const bank = lang.bank[sc.id];
      assert.ok(bank && bank.length >= 8, sc.id);
      assert.ok(bank.every((x) => M.plain(x) && x.length <= 36), sc.id);
    }
    assert.ok(lang.ask("午饭吃什么？", "微辣", ["面"]).includes("微辣"));
    assert.ok(lang.ask("午饭吃什么？", "", ["面"]).includes("面"));
    assert.equal(lang.theme, undefined);
  }
});

test("pick-one: one flat paper look, no reverse video, and no text under 14 px on a mid band", () => {
  const html = read("registry/apps/pick-one/index.html");
  const css = html.slice(0, html.indexOf("</style>"));
  assert.match(css, /--bg:#a3ad7e;--fg:#1f2a14;--band:#7d8a58/);
  assert.doesNotMatch(css, /#stage\.(ink|paper)/);
  assert.match(css, /\.btn\.primary\{background:var\(--band\);border-color:var\(--fg\)\}/);
  assert.match(css, /\.tab\.on\{background:var\(--band\)/);
  assert.match(css, /\.card\{background:var\(--band\);color:var\(--fg\)/);
  for (const sel of [".muted", ".note", ".card .where", ".tags span"])
    assert.ok(Number(css.match(new RegExp(sel.replaceAll(".", "\\.") + "\\{[^}]*font-size:(\\d+)px"))[1]) >= 14, sel);
  assert.equal(M.fresh().theme, undefined);
});

test("pick-one: loading animates inside the card without shifting anything on screen", () => {
  const html = read("registry/apps/pick-one/index.html");
  const css = html.slice(0, html.indexOf("</style>"));
  const app = read("registry/apps/pick-one/src/app.js");
  assert.match(css, /\.card \.foot\{height:22px;min-height:22px/);
  assert.match(css, /\.card \.load i\{[^}]*animation:po 1\.2s ease-in-out infinite/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /\.btn:disabled\{opacity/);
  assert.doesNotMatch(app, /if \(sess\.say\) main\.appendChild/);
  assert.doesNotMatch(app, /sess\.loading \? W\.thinking : sess\.pick/);
  assert.doesNotMatch(app, /\.disabled = !!sess\.loading/);
});

test("pick-one: touch-first with no chin D-pad and no on-screen key legend", () => {
  const m = JSON.parse(read("registry/apps/pick-one/manifest.json"));
  const app = read("registry/apps/pick-one/src/app.js");
  assert.equal(m.buttons, undefined);
  assert.equal(m.keys, true);
  assert.doesNotMatch(app, /W\.keyHome|W\.keyPage/);
});
