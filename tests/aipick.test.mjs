// The words on the sheet of runtime/apps/aipick.js (decisions.md section 155) against what the programs really send. When one of
// these fails the program's data changed: change the words in strings.js, in both languages, and raise TOLD in ailines.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript, read } from "./helpers.mjs";

const strings = (lang) => { const ctx = runScript("runtime/strings.js", { navigator: { language: lang === "zh" ? "zh-CN" : "en-US" } }); ctx.LopdaStrings.lang = lang; return (k) => ctx.LopdaStrings.t(k); };
const Pet = runScript("runtime/petsim.js", {}).LopdaPet;

/* every line the pet's request may carry, by its label, and where the sheet says so */
const PET = {
  zh: { 你叫: "名字", 性格: "性格", 样子: "样子", 年龄: "年龄", 心情: "心情", 时间: "时间", 季节: "季节", 天气: "房间里的天气", 今天: "节气", 这周主人做过: "你做过哪几类事",
    最近带回过: "最近五件纪念品的名字", 家里架子上正摆着: "墙架上那件", 主人亲口告诉过你: "你跟它说的最近三句原话", 一个词: "单词本里的一个词" },
  en: { "Your name": "its name", Nature: "nature", Form: "looks", Age: "age", Mood: "mood", "Time of day": "time of day", Season: "season", Weather: "room's weather", Today: "solar term", "Owner did this week": "the kinds of things you did",
    "Recent finds": "its last five", "On the shelf at home": "keepsake on its wall shelf", "Owner told you": "the last three things you told it, word for word", "One word": "one word from your word book" },
};
const FULL = (lang) => ({ lang, form: "bookish", age: 9, mood: "calm", hour: 9, season: "autumn", term: "立冬", categories: ["read", "played"], recent: ["a", "b", "c", "d", "e", "f"], word: "snow",
  petName: "芯仔", trait: "lively", shelfName: "灯", taught: ["一", "二", "三"], weather: "rain",
  notes: ["秘密"], diary: "秘密", days: ["秘密"], books: ["秘密"], photos: ["秘密"] });

for (const lang of ["zh", "en"]) test(`the pet's sheet names everything its request carries (${lang})`, () => {
  const out = strings(lang)("aipick.pet.out"), msgs = Pet.aiPrompt(FULL(lang)).messages;
  const lines = msgs[1].content.split("\n"), data = lines.slice(0, lines.findIndex((l) => /^base /.test(l))).map((l) => l.split(/：|: /)[0]);
  assert.deepEqual(data.slice().sort(), Object.keys(PET[lang]).sort(), "a line the sheet does not know about");
  for (const k of data) assert.ok(out.includes(PET[lang][k]), `${k}: "${PET[lang][k]}" is not on the sheet`);
  assert.doesNotMatch(JSON.stringify(msgs), /秘密/, "notes, days, books and photos stay out whatever the caller hands over");
  assert.equal((msgs[1].content.match(/一|二|三/g) || []).length >= 3, true);
});

test("the pet hands its prompt three told sentences and five finds at most", () => {
  const src = read("runtime/apps/pet.js");
  assert.match(src, /taught:\(s\.taught\|\|\[\]\)\.slice\(Math\.max\(0,\(s\.taught\|\|\[\]\)\.length-3\)\)/);
  const c = FULL("zh"); c.taught = ["甲甲", "乙乙", "丙丙", "丁丁"];
  assert.equal((Pet.aiPrompt(c).messages[1].content.match(/「/g) || []).length, 3);
  assert.equal(/最近带回过：(.*)/.exec(Pet.aiPrompt(c).messages[1].content)[1].split("、").length, 5);
});

test("问问's sheet says that other days' notes may go too, and names what stays out", () => {
  const NT = runScript("runtime/notetext.js", {}).LopdaNoteText;
  const NA = runScript("runtime/notesask.js", { LopdaNoteText: NT }).LopdaNotesAsk;
  /* the model may ask for another span or a day by itself: while it can, the sheet says so */
  const sys = read("runtime/notesask.js");
  assert.match(sys, /another span of days/);
  assert.match(strings("zh")("aipick.notes.out"), /所选范围.*自己去翻，那些天的笔记也会发/);
  assert.match(strings("en")("aipick.notes.out"), /range you picked.*those days' notes are then sent too/);
  const n = (o) => NA.askable({ id: "x", body: "今天\n走路", created: 1, updated: 1, ...o });
  assert.equal(n({}), true);
  assert.deepEqual([n({ src: "reader" }), n({ src: "app:zoo" }), n({ body: "事 #私密" }), n({ body: "x #private" }), n({ deleted: 5 })], [false, false, false, false, false]);
  for (const w of ["摘抄", "app 写的笔记", "#私密", "回收站"]) assert.ok(strings("zh")("aipick.notes.not").includes(w), w);
});

test("only 问问 and the pet are asked about, and both have all their words", () => {
  const L = runScript("runtime/ailines.js", {}).LopdaAiLines;
  assert.deepEqual([...L.USES].filter((u) => L.own(u)).sort(), ["notes", "pet"]);
  for (const lang of ["zh", "en"]) for (const u of ["notes", "pet"]) for (const k of ["title", "when", "out", "not", "off"]) {
    const s = strings(lang)(`aipick.${u}.${k}`);
    assert.ok(s && s !== `aipick.${u}.${k}`, `${lang} ${u} ${k}`);
  }
});
