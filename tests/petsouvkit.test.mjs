// runtime/petsouvkit.js and the recipe / AI gift parsing in petsim.js: pure, deterministic, validated.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read } from "./helpers.mjs";

const ctx = vm.createContext({ console });
ctx.window = ctx;
for (const f of ["runtime/petstate.js", "runtime/petsouvkit.js", "runtime/petsim.js"]) {
  vm.runInContext(read(f), ctx, { filename: f });
}
const K = ctx.LopdaPetSouvKit, PS = ctx.LopdaPetState, P = ctx.LopdaPet;

test("kit: every base is a clean 16x16 .kdmp grid and its interior box never touches outline or background", () => {
  assert.ok(K.BASE_ORDER.length >= 20);
  for (const id of K.BASE_ORDER) {
    const d = K.BASE_DEFS[id];
    assert.equal(d.grid.length, 16, id);
    for (const r of d.grid) { assert.equal(r.length, 16, `${id} row`); assert.match(r, /^[.kdmp]+$/); }
    for (let y = d.box[1]; y <= d.box[3]; y++) {
      for (let x = d.box[0]; x <= d.box[2]; x++) {
        const ch = d.grid[y][x];
        assert.notEqual(ch, ".", `${id} box background at ${x},${y}`);
        assert.notEqual(ch, "k", `${id} box outline at ${x},${y}`);
      }
    }
  }
});

test("kit: render is deterministic, only four tones, and unknown keys fall back safely", () => {
  const a = K.render({ base: "bottle", wrap: "ribbon", deco: "star", tone: "keep", state: "glow" });
  const b = K.render({ base: "bottle", wrap: "ribbon", deco: "star", tone: "keep", state: "glow" });
  assert.equal(a.px, b.px);
  assert.match(a.px, /^[0-3]{256}$/);
  const junk = K.cleanRecipe({ base: "nonsense-xyz", wrap: 42, deco: "💥", state: "hack", tone: "??" });
  assert.ok(K.BASE_ORDER.includes(junk.base));
  assert.ok(K.WRAP_LIST.includes(junk.wrap));
  assert.ok(K.DECO_LIST.includes(junk.deco));
  assert.ok(K.STATE_LIST.includes(junk.state));
});

test("kit: Chinese and English aliases land on valid enum keys", () => {
  const r = K.cleanRecipe({ base: "玻璃罐", wrap: "丝带", deco: "星星", state: "发芽" });
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { base: "jar", wrap: "ribbon", deco: "star", tone: "keep", state: "sprout" });
});

test("kit: every state template passes petstate.validate and its stage-0 / default frame matches item.px", () => {
  for (const base of K.BASE_ORDER) {
    for (const state of K.STATE_LIST) {
      const r = K.render({ base, wrap: "tag", deco: "flower", state });
      if (state === "none") { assert.equal(r.state, null); continue; }
      assert.ok(r.state, `${base}/${state} has state`);
      const v = PS.validate(r.state, r.px);
      assert.ok(v, `${base}/${state} passes validate`);
      const s0 = PS.stateOf({ px: r.px, state: r.state, grownMs: 0 }, { now: 1000, onShelf: false, weather: "sun", season: "summer", night: false });
      assert.equal(s0.px, r.px, `${base}/${state} default view equals px`);
    }
  }
});

test("kit: sprout grows on shelf time and pauses in the box; weather and glow answer ctx", () => {
  const r = K.render({ base: "pot", deco: "star", state: "sprout" });
  const item = { px: r.px, state: r.state, grownMs: 0, plantedAt: 1000 };
  const at = (grownMs, onShelf, now) => PS.stateOf({ ...item, grownMs }, { now, onShelf, weather: "sun", season: "spring", night: false }).id;
  assert.equal(at(0, true, 1000), "seed");
  assert.equal(at(0, true, 1000 + 25 * 3600000), "sprout");
  assert.equal(at(0, true, 1000 + 49 * 3600000), "bud");
  assert.equal(at(0, true, 1000 + 73 * 3600000), "bloom");
  const banked = { px: r.px, state: r.state, grownMs: 50 * 3600000, plantedAt: null };
  assert.equal(PS.stateOf(banked, { now: 999999999, onShelf: false }).stage, "bud", "in the box time stands still");

  const w = K.render({ base: "bottle", state: "weather" });
  const wx = (weather) => PS.stateOf({ px: w.px, state: w.state }, { weather, night: false, season: "summer" }).id;
  assert.equal(wx("rain"), "rain");
  assert.equal(wx("snow"), "snow");
  assert.equal(wx("sun"), "fine");
  const g = K.render({ base: "lantern", state: "glow" });
  assert.equal(PS.stateOf({ px: g.px, state: g.state }, { night: true }).id, "night");
  assert.equal(PS.stateOf({ px: g.px, state: g.state }, { night: false }).id, "day");
});

test("kit: food icons are clean 16x16 grids and dailyFoods keeps meal at 0, snack at 1, plus two specials", () => {
  for (const k of Object.keys(K.FOOD_ICONS)) {
    assert.equal(K.FOOD_ICONS[k].length, 16, k);
    for (const r of K.FOOD_ICONS[k]) assert.match(r, /^[.kdmp]{16}$/, k);
  }
  for (let d = 0; d < 40; d++) {
    const key = `2026-0${(d % 9) + 1}-12`;
    const list = P.dailyFoods(1234567, key, "winter", "snow", {});
    assert.equal(list.length, 4);
    assert.deepEqual([list[0].id, list[1].id, list[0].kind, list[1].kind], ["meal", "snack", "meal", "snack"]);
    assert.equal(list[2].kind, "meal");
    assert.equal(list[3].kind, "snack");
    assert.ok(K.FOOD_ICONS[list[2].icon] && K.FOOD_ICONS[list[3].icon]);
  }
  assert.equal(P.favDishOf(12345), P.favDishOf(12345), "fav dish deterministic from birth seed");
});

test("parseAiGift: a recipe answer renders kit pixels, keeps a state template and a note, single language", () => {
  const ans = JSON.stringify({
    base: "瓶子", wrap: "丝带", deco: "星星", state: "glow",
    name: "USB 小灯", line: "我在桥洞下面捡到的旧瓶子。", note: "晚上怕黑的话就看看它。", where: "桥洞下",
    diary: "今天桥下比家里凉快。我看见一只鸟落在电线上，数了三根才数对。"
  });
  const r = P.parseAiGift(ans, { lang: "zh" });
  assert.ok(!r.err, r.err);
  assert.equal(r.ai, true);
  assert.match(r.px, /^[0-3]{256}$/);
  assert.ok(r.state, "recipe carries its validated state template");
  assert.equal(r.name.zh, "USB 小灯", "short Latin token allowed in a Chinese name");
  assert.ok(r.note && r.note.zh.includes("怕黑"));
  assert.ok(r.where && r.where.zh === "桥洞下");
  assert.ok(r.diary && r.diary.zh.includes("电线"));
});

test("parseAiGift: rejects emoji, markup, missing name, blank pixel grid; accepts prose around JSON", () => {
  assert.ok(P.parseAiGift("not json", { lang: "zh" }).err);
  assert.ok(P.parseAiGift(JSON.stringify({ name: "叶😀", line: "一句话。", px: Array(16).fill("0123012301230123") }), { lang: "zh" }).err);
  assert.ok(P.parseAiGift(JSON.stringify({ name: "<b>叶</b>", line: "一句话。", px: Array(16).fill("0123012301230123") }), { lang: "zh" }).err);
  assert.ok(P.parseAiGift(JSON.stringify({ name: "夜灯", line: "一小片光。", px: Array(16).fill("3333333333333333") }), { lang: "zh" }).err, "blank px rejected");
  const wrapped = "好的！这是给你的礼物：\n```json\n" + JSON.stringify({ base: "book", wrap: "twine", deco: "moon", state: "none", name: "旧书签", line: "夹过一整本书。", note: "下次一起看书吧。", where: "窗台", diary: "今天晒了太阳。" }) + "\n```\n喜欢吗？";
  const r = P.parseAiGift(wrapped, { lang: "zh" });
  assert.ok(!r.err, r.err);
  assert.equal(r.name.zh, "旧书签");
  assert.equal(r.state, undefined, "state none is omitted");
  const en = P.parseAiGift(JSON.stringify({ base: "mug", name: "Warm Cup", line: "It kept my paws warm.", note: "For cold days.", where: "doorstep", diary: "Snow on the sill today." }), { lang: "en" });
  assert.ok(!en.err, en.err);
  assert.equal(en.name.en, "Warm Cup");
});

test("cleanTaught and cleanNotes strip junk, dedupe, and cap at 12 and 60", () => {
  const taught = [];
  for (let i = 0; i < 20; i++) taught.push({ text: i % 3 === 0 ? "<b>x</b>" : "话" + i, day: "2026-12-25" });
  taught.push({ text: "话19", day: "2026-12-25" });
  const c = P.cleanTaught(taught);
  assert.equal(c.length, 12);
  assert.equal(c[c.length - 1].text, "话19");
  const notes = [];
  for (let i = 0; i < 80; i++) notes.push({ day: "2026-12-25", kind: i % 2 ? "ai" : "bogus", text: "第" + i + "条小日记" });
  notes.push({ day: "bad", kind: "ai", text: "叶😀" });
  const cn = P.cleanNotes(notes);
  assert.equal(cn.length, 60);
  assert.equal(cn[cn.length - 1].text, "第79条小日记");
  assert.equal(cn[cn.length - 1].kind, "ai", "known kind kept");
  assert.equal(cn[0].kind, "day", "unknown kind normalised to day");
});

test("parseAiGift: words the prompt itself gave may come back in Chinese text; other long Latin words may not", () => {
  const gift = (o) => JSON.stringify({ base: "cup", name: "旧茶杯", line: "桥洞下捡到的。", note: "给你。", where: "桥洞下", diary: "今天出门了。", ...o });
  const ctx = { lang: "zh", word: "river", petName: "Bobby", taught: ["我爱吃 pizza"], recent: [], shelfName: "" };
  const r = P.parseAiGift(gift({ line: "杯底刻着 river 这个词。", note: "Bobby 记得你爱吃 pizza。", diary: "River 的声音很轻。" }), { lang: "zh", ctx });
  assert.ok(!r.err, r.err);
  assert.ok(r.note && r.diary, "the note and the diary are kept too");
  assert.ok(P.parseAiGift(gift({ line: "杯底刻着 river 这个词。" }), { lang: "zh" }).err, "without that prompt the word is still refused");
  assert.match(P.parseAiGift(gift({ line: "一个 wonderful 的杯子。" }), { lang: "zh", ctx }).err, /line.*英文/, "and the retry is told what was wrong");
});

test("parseAiGift: English with curly quotes, dashes, an ellipsis or an accent is written plainly, not refused", () => {
  const r = P.parseAiGift(JSON.stringify({ base: "cup", name: "Caf\u00e9 cup", line: "It\u2019s warm \u2014 still\u2026", note: "\u201cFor you.\u201d", where: "bridge arch",
    diary: "I saw a bird. ".repeat(12).trim() }), { lang: "en" });
  assert.ok(!r.err, r.err);
  assert.equal(r.name.en, "Caf\u00e9 cup");
  assert.equal(r.line.en, "It's warm - still...");
  assert.equal(r.note.en, '"For you."');
  assert.ok(r.diary, "a 167-letter diary is inside the limit");
  assert.equal(P.cleanNotes([{ day: "2026-12-25", kind: "ai", text: "a".repeat(180) }]).length, 1, "the notebook holds the longest diary the parser lets through");
});

test("tidyWords: emoji go, the sentence stays; <> cannot become markup; a full 40 characters reach the prompt", () => {
  assert.equal(P.tidyWords("今天好开心\u{1F60A}！ "), "今天好开心！");
  assert.equal(P.tidyWords("爱你<3"), "爱你\uFF1C3");
  assert.equal(P.tidyWords("\u{1F60A}\u2764\uFE0F"), "");
  const long = "今".repeat(40);
  assert.equal(P.cleanTaught([{ text: long, day: "2026-12-25" }]).length, 1);
  assert.ok(P.aiPrompt({ lang: "zh", taught: [long] }).messages[1].content.includes(long), "what is kept is what is sent");
});

test("wrapText: fills the last line, breaks English between words, ends with an ellipsis only when text is left", () => {
  const width = (s) => [...s].reduce((n, c) => n + (c.codePointAt(0) >= 0x2e80 ? 2 : 1), 0);
  const wrap = (s, w, n) => [...P.wrapText(width, s, w, n)];
  assert.deepEqual(wrap("一二三四五六七八九", 8, 3), ["一二三四", "五六七八", "九"]);
  assert.deepEqual(wrap("一二三四五六七八九", 8, 2), ["一二三四", "五六七\u2026"]);
  assert.deepEqual(wrap("一二三四，五六", 8, 2), ["一二三", "四，五六"], "a comma never starts a line");
  assert.deepEqual(wrap("When you cannot sleep", 10, 3), ["When you", "cannot", "sleep"]);
  assert.deepEqual(wrap("supercalifragilistic", 8, 2), ["supercal", "ifragil\u2026"], "a word wider than a line is cut");
  assert.deepEqual(wrap("", 8, 2), []);
  for (const l of wrap("在桥洞下捡到的，拧一下 radio 还会沙沙响，像在说悄悄话。", 14, 9)) assert.ok(width(l) <= 14, l);
});
