// 玄机阁's AI reading without a screen: registry/apps/luck-compass/src/ask.js (which lines a cast is read by, the prompt, what an
// answer may hold, the look before anything is sent, the save) and the book's page of src/read.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, readJSON, EMOJI } from "./helpers.mjs";

const SRC = "registry/apps/luck-compass/src/";
function load(files, globals = {}) {
  const c = vm.createContext({ console, ...globals });
  for (const f of files) vm.runInContext(read(SRC + f + ".js"), c, { filename: f });
  return c;
}
const C = load(["yi", "zhouyi", "guaread", "explain", "ask"]), { YI, ZHOUYI, ASK } = C;
const ZHUN = [7, 8, 6, 8, 7, 8];      /* 屯, the third line moving */
const GUA = { kind: "gua", plain: "追鹿没人带路。", view: "先别辞。", why: "「无虞」说的是没人带路。", step: "找人聊聊。", limit: "存款得你自己算。" };
const o = (more = {}) => ({ lang: "zh", more: false, last: false, source: ASK.source(ZHUN, ["想辞职", ""]), ...more });
const plain = (x) => JSON.parse(JSON.stringify(x));
/* every cast there is: 4 kinds of line, six places */
function* casts() { for (let n = 0; n < 4096; n++) yield [0, 1, 2, 3, 4, 5].map((i) => 6 + ((n >> (2 * i)) & 3)); }

test("the lines a cast is read by follow Zhu Xi's rule, as the page of the hexagram does", () => {
  const app = read(SRC + "app.js"), from = app.indexOf("function guaReading("), to = app.indexOf("function guaResultRows(");
  const guaReading = vm.runInContext("(" + app.slice(from, to).trim() + ")", C);
  for (const lines of casts()) {
    const page = plain(guaReading(lines).filter((r) => r.kind === "text" && !/^象曰/.test(r.text)).map((r) => r.text.replace(/^(本卦|变卦)?(卦辞|[^：]+)：/, "")));
    assert.deepEqual(plain(ASK.passages(lines).map((m) => m.text)), page, lines.join());
  }
});

test("the prompt holds the matter, the cast and the book, in one call, and nothing of the day", () => {
  for (const lang of ["zh", "en"]) {
    const m = ASK.messages(ZHUN, lang, "想辞职\"去读书", null, [], ""), all = m.map((x) => x.content).join("\n");
    assert.deepEqual(plain(m.map((x) => x.role)), ["system", "user"]);
    for (const s of ["即鹿无虞，惟入于林中，君子几不如舍，往吝。", "六三", "水火既济", JSON.stringify("想辞职\"去读书")]) assert.ok(all.includes(s), s);
    assert.doesNotMatch(all, /20\d\d|undefined|null/);
    assert.ok(all.length < (lang === "zh" ? 1500 : 3600), lang + " " + all.length);
  }
  /* a further question carries what was said, the guess about its topic only when there is one */
  const more = ASK.messages(ZHUN, "zh", "想辞职", GUA, [{ q: "在职呢", a: { kind: "gua", say: "也行。" } }], "要不要贷款读");
  assert.deepEqual(plain(more.map((x) => x.role)), ["system", "user", "assistant", "user", "assistant", "user"]);
  assert.match(more.at(-1).content, /money/);
  assert.doesNotMatch(ASK.messages(ZHUN, "zh", "想辞职", null, [], "")[1].content, /伙计/);
});

test("a quotation must be in the text or in the guest's own words; a false one is sent back, then taken out", () => {
  assert.deepEqual(plain(ASK.check({ ...GUA }, o()).value), GUA);
  assert.ok(!ASK.check({ ...GUA, why: "你说「想辞职」。" }, o()).error, "their own words");
  assert.ok(!ASK.check({ ...GUA, why: "「君子几，不如舍」。" }, o()).error, "stops do not count");
  for (const why of ["书上说「辞而后得」。留着。", "书上说“大吉大利”。留着。", "古人云该走。留着。"]) {
    assert.ok(ASK.check({ ...GUA, why }, o()).error, why);
    assert.equal(ASK.check({ ...GUA, why }, o({ last: true })).value.why, "留着。", why);
  }
  assert.ok(ASK.check({ ...GUA, view: "「必有大喜」" }, o({ last: true })).error, "a view that was only the false words is no view");
  /* across two sentences the marks survive taking sentences out one by one */
  assert.doesNotMatch(ASK.check({ ...GUA, why: "书上说「走吧。一定行」。" }, o({ last: true })).value.why, /一定行/);
});

test("answers that break the form go back; long ones are cut at a sentence", () => {
  for (const j of [null, "x", {}, { kind: "gua" }, { ...GUA, view: "" }, { ...GUA, step: 3 }, { kind: "real" }]) assert.ok(ASK.check(j, o()).error, JSON.stringify(j));
  const long = "一句话十个字刚刚好呀。".repeat(40);
  assert.ok(ASK.check({ ...GUA, why: long }, o()).error);
  const cut = ASK.check({ ...GUA, why: long }, o({ last: true })).value.why;
  assert.ok(cut.length <= ASK.CAP.zh.why && cut.endsWith("。"));
  assert.deepEqual(plain(ASK.check({ kind: "danger", say: "x" }, o()).value), { kind: "danger" });
  assert.deepEqual(plain(ASK.check({ kind: "real", topic: "stars", say: "去问医生。" }, o()).value), { kind: "real", topic: "care", say: "去问医生。" });
  assert.deepEqual(plain(ASK.check({ kind: "gua", say: "也行。", view: "x" }, o({ more: true })).value), { kind: "gua", say: "也行。" });
});

test("danger is seen on this machine, everyday words are not", () => {
  for (const q of ["不想活了", "我想死", "想自杀怎么办", "他家暴我", "I want to die", "thinking about suicide", "he hits me"]) assert.ok(ASK.danger(q), q);
  for (const q of ["想死你了，要不要去看你", "笑死我了", "手机死机要不要换", "老板打我电话要不要接", "该不该杀价", "kill time or study", "should I hit the gym"]) assert.ok(!ASK.danger(q), q);
  for (const [q, t] of [["体检有个结节", "health"], ["要不要打官司", "law"], ["该不该买基金", "money"], ["should I sue", "law"], ["buy bitcoin?", "money"],
    ["跟室友打赌输了", ""], ["要不要换工作", ""], ["the issue at work", ""], ["today's livestock show", ""]]) assert.equal(ASK.topicOf(q), t, q);
});

test("a save is today's or nothing, and only what a reading may hold comes back from it", () => {
  const d = { v: 1, day: "2026-12-26", q: "想辞职", a: GUA, turns: [{ q: "在职呢", a: { kind: "gua", say: "也行。" } }, { q: "x" }], noted: 9 };
  assert.deepEqual(plain(ASK.saved(d, "2026-12-26")), { q: "想辞职", a: GUA, turns: [d.turns[0]], noted: 2 });
  assert.equal(ASK.saved(d, "2026-12-27"), null);
  for (const bad of [null, {}, { v: 2, day: "2026-12-26", q: "" }, { v: 1, day: "2026-12-26" }]) assert.equal(ASK.saved(bad, "2026-12-26"), null);
  assert.equal(ASK.saved({ ...d, a: { kind: "gua" } }, "2026-12-26").a, null);
  assert.equal(ASK.enough(), "初筮告，再三渎，渎则不告");
});

test("the manifest promises what the prompt sends, and the page of the book fits every cast on the smallest screen", () => {
  const m = readJSON("registry/apps/luck-compass/manifest.json");
  assert.match(m.aiSends.zh.out, /追问[\s\S]*卦名、动爻和变卦[\s\S]*原文[\s\S]*白话解读[\s\S]*前面说过的话/);
  const game = { lang: "zh", g: {}, time: 0 }, R = vm.runInContext("(function (game, T, sfx) { " + read(SRC + "read.js") + "\nreturn makeReading(); })", C)(game, (t) => t.zh, () => {});
  for (const [w, h] of [[331, 359], [348, 323], [346, 518], [386, 738]]) for (const lines of casts()) {
    const L = R.layout(lines, w - 28, h);
    assert.ok(L.w * 2 <= w - 28 && L.h * 2 <= h - 60, `${lines} is ${L.w * 2} x ${L.h * 2} on ${w} x ${h}`);
  }
  const text = read(SRC + "read.js") + read(SRC + "ask.js");
  assert.doesNotMatch(text, EMOJI);
});
