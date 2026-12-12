#!/usr/bin/env node
// The build command for a travel course: reads <appDir>/course/*.json (one lesson each), <appDir>/src/scenes.js
// (the code-drawn scenes, loaded in node:vm) and an optional <appDir>/course/cover.png, checks every rule of
// docs/design/english-travel.md section 2, and only when all of them pass writes <appDir>/src/course-data.js:
//
//   var COURSE = { units: [{ unit: 4, lessons: ["u4-1", "u4-2"] }], lessons: [ ... ] };
//
// (one line, keys sorted: the header comment then the whole document on one line, so two runs over the same
// input write identical bytes and a diff shows the course, not the indentation)
//
// The course's language: <appDir>/course/course.json, a reserved name like ids.json (it is never read as a
// lesson), says {"target": "zh"} for the Chinese course (docs/design/chinese-travel.md) or {"target": "ja",
// "gloss": "ui"} for the Japanese one. Without that file, or with {"target": "en"}, the course is English,
// exactly as before.
//
// A course for two audiences (sdk/lo-course.js 0.3.0, LO-COURSE.md): course.json may add "gloss": "ui" to a target
// other than en and zh ({"target": "fr", "gloss": "ui"}): every gloss-bearing object then carries both `zh` and `en`
// and the app shows the one of the UI language. checkGlossPair and checkHook (exported, for any such target) check
// both glosses and a hook that is a string or a {zh, en} pair. The en and zh courses take no "ui" and are checked
// exactly as before.
//
// A course for two audiences (sdk/lo-course.js 0.3.0, LO-COURSE.md): course.json may add "gloss": "ui" to a target
// other than en and zh ({"target": "fr", "gloss": "ui"}): every gloss-bearing object then carries both `zh` and `en`
// and the app shows the one of the UI language. checkGlossPair and checkHook (exported, for any such target) check
// both glosses and a hook that is a string or a {zh, en} pair. The en and zh courses take no "ui" and are checked
// exactly as before.
//
// A fr course (profiles.fr, sdk/lo-course.js 0.4.0) must say {"target": "fr", "gloss": "ui"}. Its target text lives
// in `fr`; every gloss-bearing object needs both `zh` and `en`, checked by checkGlossPair, and a teach item's hook by
// checkHook. The target gets the English course's text checks (lopix12 glyphs, the two-line fit, a gap word in the
// line, the order fit, menus, ids) but not the 5000-word list; the zh course's pinyin checks do not apply. French
// typography is checked on every target text: ? ! : ; take exactly one ordinary space before them (U+00A0 and
// U+202F are errors), and « » take a space inside. The limits and the word splitter come from profiles.fr in a vm.
//
// A lesson's id is u<unit>-<n> with unit 0-6: unit 0 is the Chinese course's pinyin first step (docs/design/
// chinese-travel.md), and English's units 1-6 are unchanged. A zh course may also (docs/design/… section 3):
//   - write a courtesy line the learner says with no wrong key and no alt (谢谢！, 再见！, 我听不懂。): the app
//     shows it in the learner's own box and the scene goes on (play's "line" phase). An English course's rule
//     stands: a line the learner says is always a choice;
//   - ask its own exercise type in `drill`, {type: "tone", char: "妈"}: the app's ext.drills builds it, the tool
//     only checks that the item names one or two Han characters and no line.
//
// A zh course (target "zh", gloss "en", reading "py" — sdk/lo-course.js profiles.zh) writes every target
// sentence in `zh`, its English in `en` and its pinyin in `py`; the checks are:
//   - every target text has py: a line (and a then line), a wrong sentence and its oops, an alt, a free line's
//     title, a phrase, a teach item, a reaction, and an option that is said (its sayPy beside say; a line's say
//     and an option's say that hold {item} are templates and have no fixed reading); a menu's option also
//     carries `py`, the reading of its label (the key the learner taps);
//   - the Han characters (CJK ideographs; punctuation, digits and letters left out) equal the pinyin syllables,
//     an erhua syllable's r covering the 儿 too (哪儿 = nǎr);
//   - each syllable is a Mandarin syllable from the table below (erhua = a syllable + r), with at most one tone
//     mark, on the right vowel (a, o, e; else the last vowel), or none for the neutral tone; ü is written ü
//     (lü, nü) and u after j q x y;
//   - the pinyin repeats the Han sentence's punctuation in the same order (，。！？：；、 -> , . ! ? : ; , and
//     … -> ...), and every sentence starts with a capital letter;
//   - every character's syllable is a reading that character has in tools/data/zh-readings.json, else a WARNING
//     (printed, the run still passes); a line may settle a polyphone with "read": {"还": "hái"}, and 一 / 不
//     also take their sandhi tones (yī yí yì, bù bú); a neutral tone (no mark: 谢谢 xièxie, 这个 zhège) matches
//     a listed reading with its tone mark taken off, while a toned syllable must match exactly;
//   - the limits come from profiles.zh in sdk/lo-course.js (read there, not copied): a line, phrase, oops,
//     reaction or teach item is at most limits.line Han characters; the taught sentence, the alts and the wrong
//     keys of a scene choice are keys the learner taps, so each is at most limits.sentence Han characters (no
//     limit on its reading, which may wrap to two lines); a menu key at most limits.option with a reading of at
//     most limits.optionPy characters; an order drill's line at most fits.words seg words; and a hook at most
//     limits.hook characters;
//   - the English 5000-word list is not applied: a zh course's English is a gloss.
// The pinyin's own words are the course's words: each space-separated pinyin word takes as many Han characters
// as it has syllables (nǎichá takes 奶茶; 一杯 written "yì bēi" is two words, 一 / yì and 杯 / bēi, while 哪儿 is
// one, nǎr, taking both). Each object that carries py gets `seg`, those [Han word, pinyin] pairs in order, which
// is what the app's tiles, gaps and readings are cut from. Hyphenated words count their parts (yī-èr).
//
// A ja course (target "ja", gloss "ui", reading "ro" — sdk/lo-course.js profiles.ja) writes its target in `ja`,
// its Hepburn romaji in `ro` and its words in an authored `seg` of [ja, ro] pairs; the tool does not generate
// seg here. Each gloss-bearing object also carries both `zh` and `en`, checked by checkGlossPair, and a teach
// item's hook by checkHook. The checks are: `ja` non-empty, no lopix12 glyph check (the phone font draws it); the
// seg words join to the `ja` sentence without its marks; every seg reading is lowercase romaji (a-z, āīūēō, ' or
// a hyphenated compound); `ro` starts with a capital, its letters match the seg readings joined by spaces, and
// its glyphs exist in lopix12 (ō, ū included). The limits come from profiles.ja: a line at most limits.line
// characters without marks, a scene choice's sentence limits.sentence, a menu key limits.option with its ro at
// most limits.optionPy, a hook limits.hook; an order drill's line at most fits.words seg words. A gap is a seg
// word or a run of consecutive seg words. No pinyin syllables, readings table or 5000-word list apply.
//
// A phrase's id is "<lesson id>.<n>" and never changes. <appDir>/course/ids.json remembers every id ever
// handed out (id -> the phrase's own sentence: English, Chinese in a zh course, Japanese in a ja course) and the
// tool only ever
// adds to it. A phrase keeps the recorded id whose
// English equals its own, so moving phrases around is safe. A phrase whose English changed must name the id
// to keep: "keep": "<old id>"; "keep": true is no longer accepted. Anything else gets a new id, one above the
// highest number ever recorded for that lesson. When ids.json is missing, the ids in an existing
// src/course-data.js are merged in first (the ledger file wins on a conflict). Free lines pass through
// unchanged for the app to draw: their option keys may react, carry an item and a say, open `more` levels or
// insert `then` lines (which may hold free lines themselves), and every level is checked.
//
// A scene line is the picture acting, not a sentence: {who: "scene", act: "serve", show: [...]}. `show` names
// the dishes the meal puts on the table, a pick key ("drink", "starter", "main", "dessert") or a literal
// {"item": "<dish>"} from Scenes.dishes (the 4-4 tray). A pick key must be one a menu can fill: a free line's
// option with an item, in this lesson or an earlier one of the same unit. It has no en/zh and is not a drill or
// phrase target; act "serve" belongs to these lines alone (not to a spoken line or an option), and a scene line
// counts as one of the lesson's 4-20 lines, since it is one more tap in the scene.
//
// A line the learner says is always a choice: a question (`wrong`), a branch (`pick`, `value`, `alts`) or a
// free screen (`free`). A branch's `value` and its alts' values are distinct, and any right one goes on with
// picks[pick] = value. A line, and every item of a serve `show`, may carry `if` ({pick: value}): it plays or
// shows only when the notebook holds that value, and the pick must be set by an earlier line of the same lesson.
//
//   - also its tone pair, {type: "pair", say: "糖", words: [{zh: "汤", py: "tāng", en: "soup"}, {zh: "糖", ...}]}: two
//     to four words that differ in tone, one Han character each with a one-syllable py and an English gloss; `say`
//     is one of them (the one the phone says).
//
// Usage: node tools/learn-course.mjs <appDir> [--check]
//   --check   check only, write nothing; exit 1 when src/course-data.js or course/ids.json is not what a run
//             would write.
//
// Exit 0 when every check passes, 1 when one fails, 2 on a usage error. Every error is one line
// "file: lesson id: where: what is wrong" (the scenes file and the cover use "-" for the lesson; a zh course's
// reading warnings use the same shape with "warning:" after the where); the report printed on success has one
// row per lesson. No dates, the clock, or a random order: two runs over the same input write identical bytes.
import { existsSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { gunzipSync, inflateSync } from "node:zlib";
import vm from "node:vm";

const ROOT = join(import.meta.dirname, "..");
const COURSE_HEADER = "/* English travel course data; generated by tools/learn-course.mjs -- do not edit. */\n";
const COURSE_HEADER_ZH = "/* Chinese travel course data; generated by tools/learn-course.mjs -- do not edit. */\n";
const COURSE_HEADER_JA = "/* Japanese travel course data; generated by tools/learn-course.mjs -- do not edit. */\n";
const COURSE_HEADER_FR = "/* French travel course data; generated by tools/learn-course.mjs -- do not edit. */\n";
const TONES = new Set(["31,42,20", "74,90,50", "125,138,88", "163,173,126"]);   /* #1f2a14 #4a5a32 #7d8a58 #a3ad7e */
const DRILL_TYPES = new Set(["meaning", "english", "fill", "order", "listen"]);
/* a zh course's own exercise type (sdk/LO-COURSE.md ext.drills): hear a character, pick its tone. The tool
   cannot build it, so it only checks that the item names the character and no line of the dialogue */
const ZH_DRILL_TYPES = new Set(["tone", "pair"]);
const FREE_NAMES = new Set(["tip", "menu"]);
/* the dishes a scene line may name by pick key; a literal dish is {"item": "<name>"} from Scenes.dishes.
   A zh course's 蔬菜 menu writes "side", the colleague of starter and dessert */
const SHOW_KEYS = new Set(["drink", "starter", "main", "dessert"]);
const SHOW_KEYS_ZH = new Set(["side"]);
function showKeyOk(ctx, s) { return SHOW_KEYS.has(s) || (!!ctx.zh && SHOW_KEYS_ZH.has(s)); }
/* play.js's courseOf: the notebook key a free line's English title stands for */
const COURSE_OF = { "drinks": "drink", "starters": "starter", "main course": "main", "steak": "steak", "desserts": "dessert" };
/* a zh course's menu titles: the app's own ext.pickKey maps these three, and the tool must agree with it */
const COURSE_OF_ZH = { "饮料": "drink", "点心": "main", "蔬菜": "side" };
/* a fr course's menu titles: the app's own ext.pickKey maps these, and the tool must agree with it */
const COURSE_OF_FR = { "boissons": "drink", "entrées": "starter", "plats": "main", "desserts": "dessert" };
function pickKeyOf(line, target) {
  if (target === "zh") {
    const key = COURSE_OF_ZH[String((line && line.zh) || "")];
    if (key) return key;
  }
  if (target === "fr") {
    const fr = String((line && line.fr) || "").toLowerCase();
    if (COURSE_OF_FR[fr]) return COURSE_OF_FR[fr];
    return (fr.split(/\s+/)[0] || "");
  }
  /* a ja course's free line may name its own notebook key ("key"), else it follows the English titles on its `en` */
  if (target === "ja" && line && typeof line.key === "string" && line.key) return line.key;
  const en = String((line && line.en) || "").toLowerCase();
  if (COURSE_OF[en]) return COURSE_OF[en];
  return (en.split(/\s+/)[0] || "");
}
function courseNo(lesson) {
  const m = /-(\d+)$/.exec(String((lesson && lesson.id) || ""));
  return m ? Number(m[1]) : 0;
}
function eachLine(list, fn) {
  (Array.isArray(list) ? list : []).forEach((l) => {
    if (!isObj(l)) return;
    fn(l);
    eachOption(l.options, fn);
  });
}
function eachOption(list, fn) {
  (Array.isArray(list) ? list : []).forEach((o) => {
    if (!isObj(o)) return;
    if (Array.isArray(o.more)) eachOption(o.more, fn);
    if (Array.isArray(o.then)) eachLine(o.then, fn);
  });
}
/* the notebook keys this lesson can hold: a menu line's option with an item, in this lesson or an earlier one of
   the same unit (4-2's order is on 4-3's bill because 4-3 comes later) */
function producedPicks(lessons, lesson, target) {
  const out = new Set(), n = courseNo(lesson);
  if (!isObj(lesson) || lesson.unit === undefined) return out;
  for (const l of lessons) {
    if (!isObj(l) || l.unit !== lesson.unit) continue;
    const ln = courseNo(l);
    if (ln < 1 || ln > n) continue;
    eachLine(l.lines, (line) => {
      const field = target === "ja" ? "en" : target;
      if (line.free === undefined || typeof line[field] !== "string") return;
      const key = pickKeyOf(line, target);
      const opts = Array.isArray(line.options) ? line.options : [];
      if (key && opts.some((o) => isObj(o) && typeof o.item === "string" && o.item)) out.add(key);
    });
  }
  return out;
}
const CAST_NAME = /^[a-z][a-z0-9_-]*$/;
const NUMBER_TOKEN = /^\d+(?:st|nd|rd|th|s)?$/;

/* ---- the word lists: ECDICT's words in commonness order, and its form -> lemma table ---- */
function gzLines(rel) {
  return gunzipSync(readFileSync(join(ROOT, rel))).toString("utf8").split("\n");
}
const WORDS = gzLines("runtime/vendor/ecdict/ecdict.words.gz").filter((w) => w !== "").slice(0, 5000);
const COMMON = new Set(WORDS);
const TOP2000 = new Set(WORDS.slice(0, 2000));
const LEMMA = new Map();
for (const line of gzLines("runtime/vendor/ecdict/ecdict.lemma.gz")) {
  const tab = line.indexOf("\t");
  if (tab < 1) continue;
  /* a few rows name two lemmas ("does  do/doe"); either one makes the word common */
  LEMMA.set(line.slice(0, tab).toLowerCase(), line.slice(tab + 1).toLowerCase().split("/").filter(Boolean));
}
/* ECDICT's words file keeps base forms: it has no "i" at all and no "am"/"are" (only "is" and "were" reach
   "be" through the lemma table). Splitting contractions turns ordinary sentences into them, so they are common. */
const SPLIT_FORMS = new Set(["i", "am", "are"]);

const GLYPHS = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8")).glyphs;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const len = (s) => Array.from(String(s)).length;
/* a sentence's key, as drill.js's textKey: trimmed, spaces folded, lowercased (Chinese has no case) */
const textKey = (s) => String(s === undefined || s === null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase();

/* ---- Chinese, for a course whose course/course.json says {"target": "zh"} ----
   The target sentence lives in `zh`, its English gloss in `en`, its pinyin in `py`. Every pinyin text is
   checked against the syllable table below (tone mark on the right vowel, neutral tone bare), its Han
   characters must add up to its syllables (erhua's r covers the 儿: 哪儿 = nǎr), its punctuation must mirror
   the Han sentence's, and each syllable must be a reading the character has in tools/data/zh-readings.json
   (a warning, not an error; a line may settle a polyphone with "read": {"还": "hái"}).

   The words of a sentence are the pinyin's own: each space-separated pinyin word takes as many Han characters
   as it has syllables (nǎichá takes 奶茶), so 一杯 written "yì bēi" is two words (一 / yì, 杯 / bēi) and 哪儿 is
   one (nǎr, which takes both characters). Those pairs are written to each object's `seg`. */
const HAN = /\p{Unified_Ideograph}/u;
const hanOf = (s) => Array.from(String(s === undefined || s === null ? "" : s)).filter((ch) => HAN.test(ch));

/* Mandarin's syllables without their tone marks: the 409 of the table, erhua being one of them plus r (nǎr),
   and the interjections whose tone sits on the nasal (ń, ǹg, hm) or on ê. */
const ZH_SYLLABLES = new Set(`
a ai an ang ao
ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai
chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er
fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun
ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu long lou lu luan lun luo lü lüe
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nü nüe
o ou
pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai
shuan shuang shui shun shuo si song sou su suan sui sun suo
ta tai tan tang tao te tei teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu
zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo
m n ng hm hng ê
`.trim().split(/\s+/));

/* the four tone marks, as the combining characters they decompose to */
const TONE_MARK = { "\u0304": 1, "\u0301": 2, "\u030C": 3, "\u0300": 4 };
const TONE_RE = /[\u0304\u0301\u030C\u0300]/g;
const TONE_CHAR = ["", "\u0304", "\u0301", "\u030C", "\u0300"];

/* a syllable's base (no tone marks, ü kept), how many marks it has and the letter one sits on */
function syllableBase(raw) {
  const nfd = String(raw).toLowerCase().normalize("NFD");
  let count = 0, at = -1;
  for (let i = 0; i < nfd.length; i++) {
    if (TONE_MARK[nfd[i]] !== undefined) { count++; at = i; }
  }
  const base = nfd.replace(TONE_RE, "").normalize("NFC");
  let bearing = "";
  if (count === 1) {
    /* the letter under the mark: step back over ü's own diaeresis and any other combining mark */
    let j = at - 1;
    while (j >= 0 && /[\u0300-\u036f]/.test(nfd[j]) && TONE_MARK[nfd[j]] === undefined) j--;
    bearing = nfd.slice(j, at).normalize("NFC");
  }
  return { count, tone: count === 1 ? TONE_MARK[nfd[at]] : 0, base, bearing };
}

/* which vowel a tone mark sits on: a, o or e when the syllable has one, else its last vowel; the nasal
   interjections carry it on the m or n, ê on itself */
function toneVowel(base) {
  if (base === "ê") return "ê";
  if (base === "m" || base === "hm") return "m";
  if (base === "n" || base === "ng" || base === "hng") return "n";
  if (base.indexOf("a") >= 0) return "a";
  if (base.indexOf("o") >= 0) return "o";
  if (base.indexOf("e") >= 0) return "e";
  for (let i = base.length - 1; i >= 0; i--) if ("iuü".indexOf(base[i]) >= 0) return base[i];
  return "";
}

/* the syllable with `tone` on `vowel`, for the "write it like this" half of a wrong-mark error */
function toneOn(base, vowel, tone) {
  const nfd = base.normalize("NFD"), v = vowel.normalize("NFD"), at = nfd.indexOf(v);
  if (at < 0 || !tone) return base;
  return (nfd.slice(0, at + v.length) + TONE_CHAR[tone] + nfd.slice(at + v.length)).normalize("NFC");
}

/* a syllable's base if it is Mandarin, else null; erhua is a syllable plus r (nǎr, zhèr) */
function mandarinBase(syllable) {
  const b = syllableBase(syllable).base;
  if (ZH_SYLLABLES.has(b)) return b;
  if (b.length > 1 && b.endsWith("r") && ZH_SYLLABLES.has(b.slice(0, -1))) return b.slice(0, -1);
  return null;
}

/* is the syllable's r the 儿 of an erhua pair? (哪儿 = nǎr takes both characters; ér is the syllable "er") */
function isErhua(syllable) {
  const b = syllableBase(syllable).base;
  return b !== "er" && b.endsWith("r") && ZH_SYLLABLES.has(b.slice(0, -1));
}

/* The syllables of one pinyin word: a word is written joined (nǎichá) and ' or - separate syllables inside it
   (Sānshí'èr, yī-èr). Longest syllable first, stepping back when the rest cannot be read; null when a piece
   is not a Mandarin syllable. An erhua r only ends a word (nǎr, yìdiǎnr): in guórén it is 国 + 人, not guór + én. */
function splitSyllables(word) {
  const w = String(word);
  const walk = (i) => {
    if (i >= w.length) return [];
    for (let n = Math.min(7, w.length - i); n >= 1; n--) {
      const cand = w.slice(i, i + n);
      if (n > 1 && /['’\-]/.test(cand)) continue;
      if (!mandarinBase(cand)) continue;
      let j = i + n;
      while (j < w.length && /['’\-]/.test(w[j])) j++;
      if (isErhua(cand) && j !== w.length) continue;
      const rest = walk(j);
      if (rest) return [cand].concat(rest);
    }
    return null;
  };
  return walk(0);
}

/* a py sentence's words: spaces, with its punctuation set aside */
function pyWords(py) {
  return String(py).replace(/[,\.!\?:;…]/g, " ").split(/\s+/).filter(Boolean);
}

/* the punctuation of the Han sentence and of the pinyin, as the Latin marks the pinyin must repeat (a run of
   ellipsis characters, or of dots, is one "...") */
const HAN_PUNCT = { "，": ",", "、": ",", "。": ".", "．": ".", "！": "!", "？": "?", "：": ":", "；": ";" };
function hanPunct(text) {
  const s = String(text);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "…") { while (s[i + 1] === "…") i++; out += "..."; }
    else if (HAN_PUNCT[ch]) out += HAN_PUNCT[ch];
    else if (",.!?:;".indexOf(ch) >= 0) out += ch;
  }
  return out;
}
function pyPunct(py) {
  const s = String(py);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "…") { while (s[i + 1] === "…") i++; out += "..."; }
    else if (ch === ".") {
      let n = 1;
      while (s[i + 1] === ".") { n++; i++; }
      out += n >= 2 ? "..." : ".";
    } else if (",!?:;".indexOf(ch) >= 0) out += ch;
  }
  return out;
}

/* every sentence's first letter is a capital. A text with no sentence punctuation (. ! ?) is a word or a key,
   not a sentence, so 奶茶's reading "nǎichá" on a teaching card stays lowercase; an ellipsis is a pause, not
   the end of a sentence */
function lowerStarts(py) {
  const s = String(py).replace(/…+/g, " ").replace(/\.{2,}/g, " ");
  if (!/[.!?]/.test(s)) return [];
  const out = [];
  for (const part of s.split(/[.!?]+/).map((x) => x.trim()).filter(Boolean)) {
    const first = Array.from(part).find((ch) => ch.toLowerCase() !== ch.toUpperCase());
    if (first && first === first.toLowerCase() && first !== first.toUpperCase()) out.push(first);
  }
  return out;
}

/* The words of an English text, lowercased, with the contractions split as the design asks:
   can't -> can, not; it's -> it, is; I'll -> i, will; that's -> that, is; let's -> let, us. */
function words(text) {
  let s = String(text).toLowerCase().replace(/\.\.\.|…/g, " ").replace(/[’‘]/g, "'");
  s = s.replace(/\bcan't\b/g, "can not").replace(/\bwon't\b/g, "will not").replace(/\bshan't\b/g, "shall not")
       .replace(/\bcannot\b/g, "can not").replace(/\blet's\b/g, "let us");
  s = s.replace(/([a-z]+)n't\b/g, "$1 not");
  s = s.replace(/'s\b/g, " is").replace(/'ll\b/g, " will").replace(/'re\b/g, " are")
       .replace(/'ve\b/g, " have").replace(/'d\b/g, " would").replace(/'m\b/g, " am");
  return s.split(/[^a-z0-9]+/).filter(Boolean);
}

function commonWord(token, extras) {
  if (NUMBER_TOKEN.test(token)) return true;   /* 42, 4.50's parts, 42nd, 1990s all pass */
  if (COMMON.has(token) || SPLIT_FORMS.has(token) || extras.has(token)) return true;
  const lemmas = LEMMA.get(token);
  if (lemmas && lemmas.some((l) => COMMON.has(l) || SPLIT_FORMS.has(l))) return true;
  /* ECDICT's lemma table misses many -ing forms ("staying"), so try the base: stay, make(e), run(n) */
  if (token.length > 5 && token.endsWith("ing")) {
    const stem = token.slice(0, -3);
    const bases = [stem, stem + "e"];
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) bases.push(stem.slice(0, -1));
    return bases.some((b) => COMMON.has(b) && !b.endsWith("ing"));
  }
  return false;
}

/* ---- the checks ---- */
const errors = [];
const warnings = [];
function fail(file, id, where, what) { errors.push(`${file}: ${id || "-"}: ${where}: ${what}`); }

/* every character of a string must be a lopix12 glyph; "</script" would end the app's inline block */
function checkText(ctx, where, value, max, opts) {
  const o = opts || {};
  if (typeof value !== "string" || value.trim() === "") { fail(ctx.file, ctx.id, where, "must be a non-empty string"); return false; }
  if (max && len(value) > max) fail(ctx.file, ctx.id, where, `${len(value)} characters (at most ${max})`);
  if (/<\/script/i.test(value)) fail(ctx.file, ctx.id, where, 'must not contain "</script"');
  const missing = new Set();
  /* a zh course's Han text is drawn with the phone font, not lopix12: only its English gloss is checked */
  if (o.glyphs !== false) for (const ch of value) if (!GLYPHS[ch]) missing.add(ch);
  if (missing.size) fail(ctx.file, ctx.id, where, "missing glyphs: " + [...missing].sort().join(" "));
  /* a target line shows in a speech box two lines high: it must wrap to two lines of the smallest screen's column */
  if (max && o.wrap !== false && /\.(en|fr)$/.test(where) && !missing.size) {
    const n = wrapCount(value, LINE_W);
    if (n > 2) fail(ctx.file, ctx.id, where, `wraps to ${n} lines at ${LINE_W} px (at most 2)`);
  }
  return true;
}

/* lopix12 widths, as lo-learn measures them: a glyph's width plus a 1 px letter gap between any two glyphs */
const LINE_W = 147;
function glyphW(ch) { const g = GLYPHS[ch]; return g ? +String(g).split(":")[0] : 6; }
function measure(str) { const a = [...str]; return a.length ? a.reduce((n, ch) => n + glyphW(ch) + 1, 0) - 1 : 0; }
function wrapCount(str, w) {
  let lines = 0, cur = "";
  for (const word of str.split(" ")) {
    const t = cur ? cur + " " + word : word;
    if (measure(t) <= w || !cur) cur = t; else { lines++; cur = word; }
  }
  return lines + (cur ? 1 : 0);
}

function checkWords(ctx, where, value, extras) {
  if (ctx.zh || ctx.ja) return;   /* the 5000-word list is English; a zh or ja course's English is a gloss */
  if (typeof value !== "string") return;
  /* a French target collects its words (for the teach cards and a listen drill) but is never asked for the list */
  if (ctx.fr) { for (const token of frWordsOf(ctx, value)) ctx.lessonWords.add(token); return; }
  for (const token of words(value)) {
    ctx.lessonWords.add(token);
    if (!commonWord(token, extras)) {
      fail(ctx.file, ctx.id, where, `"${token}" is outside the 5000 most common words and not in "extra"`);
    }
  }
}

/* ---- the Chinese checks (see the block above `HAN`) ---- */
function warn(file, id, where, what) { warnings.push(`${file}: ${id || "-"}: ${where}: ${what}`); }

/* every syllable of a py sentence: Mandarin, at most one tone mark and on the right vowel; returns how many,
   and how many words could not be read at all (no syllable of them) */
function checkPySyllables(ctx, where, py) {
  let count = 0, failed = 0;
  for (const word of pyWords(py)) {
    const syls = splitSyllables(word);
    if (!syls) {
      let why = `"${word}" is not a Mandarin syllable or a run of them`;
      if (/v/i.test(word)) why += ' (ü is written ü, not v: lü, nü)';
      else if (/^[jqxy]ü/i.test(word)) why += ' (u, not ü, after j q x y: ju, qu, xu, yu)';
      fail(ctx.file, ctx.id, where, why);
      count += 1;
      failed += 1;
      continue;
    }
    for (const syl of syls) {
      count += 1;
      const info = syllableBase(syl);
      if (info.count > 1) {
        fail(ctx.file, ctx.id, where, `"${syl}" has two tone marks`);
        continue;   /* still counted, so the hanzi/syllable check does not report the same text twice */
      }
      const base = mandarinBase(syl);
      if (!base) {
        let why = `"${syl}" is not a Mandarin syllable`;
        if (/v/i.test(info.base)) why += ' (ü is written ü, not v: lü, nü)';
        else if (/^[jqxy]ü/i.test(info.base)) why += ' (u, not ü, after j q x y: ju, qu, xu, yu)';
        fail(ctx.file, ctx.id, where, why);
        continue;
      }
      if (info.count === 1) {
        const want = toneVowel(info.base);
        if (want && info.bearing !== want) {
          fail(ctx.file, ctx.id, where,
            `the tone mark in "${syl}" is on "${info.bearing}", not on "${want}" (write "${toneOn(info.base, want, info.tone)}")`);
        }
      }
    }
  }
  return { count, failed };
}

/* each syllable's Han character must have that reading in tools/data/zh-readings.json (a warning); a line's
   "read": {"还": "hái"} settles a polyphone, and 一 / 不 also take their sandhi tones. A neutral tone (no mark:
   谢谢 xièxie, 这个 zhège, 多少 duōshao) matches a listed reading with its tone mark taken off; a toned
   syllable must match exactly. */
function checkReadings(ctx, where, obj, units) {
  if (!ctx.readings) return;
  const read = isObj(obj.read) ? obj.read : {};
  for (const u of units) {
    if (u.extra) continue;                      /* the 儿 of an erhua pair: the r is its reading */
    const syl = u.syl.toLowerCase();
    if (typeof read[u.ch] === "string" && read[u.ch] === syl) continue;
    if (u.ch === "一" && (syl === "yī" || syl === "yí" || syl === "yì")) continue;
    if (u.ch === "不" && (syl === "bù" || syl === "bú")) continue;
    const known = ctx.readings.get(u.ch);
    if (known && known.indexOf(syl) >= 0) continue;
    const info = syllableBase(syl);
    if (known && info.count === 0 && known.some((r) => syllableBase(r).base === info.base)) continue;
    warn(ctx.file, ctx.id, where,
      `warning: "${syl}" is not a reading of "${u.ch}" in tools/data/zh-readings.json (settle it with "read": {"${u.ch}": "${syl}"})`);
  }
}

/* the words of a Han sentence and its pinyin: each py word's syllables take that many characters, punctuation
   left out (erhua's r takes the 儿 too); null when they do not add up */
function alignSeg(zh, py) {
  const han = hanOf(zh), units = [], seg = [];
  let i = 0;
  for (const word of pyWords(py)) {
    const syls = splitSyllables(word);
    if (!syls) return null;
    let text = "";
    for (const syl of syls) {
      if (i >= han.length) return null;
      const take = isErhua(syl) && han[i] !== "儿" && han[i + 1] === "儿" ? 2 : 1;
      units.push({ ch: han[i], extra: take === 2 ? han[i + 1] : "", syl });
      text += han.slice(i, i + take).join("");
      i += take;
    }
    seg.push([text, word.toLowerCase()]);
  }
  return i === han.length ? { seg, units } : null;
}

/* A target sentence of a zh course: its Han count and its py (a reading, valid syllables, the Han sentence's
   punctuation, a capital at every sentence's start), then the two are aligned and the seg written. `maxPy` is
   the reading's own character limit (an option key's); 0 for none. */
function checkTargetZh(ctx, where, pyWhere, text, obj, pyField, maxHan, maxPy, opts) {
  const o = opts || {};
  if (!checkText(ctx, where, text, 0, { glyphs: false })) return false;
  const han = hanOf(text);
  if (maxHan && han.length > maxHan) fail(ctx.file, ctx.id, where, `${han.length} hanzi (at most ${maxHan})`);
  const py = obj[pyField];
  if (typeof py !== "string" || py.trim() === "") {
    fail(ctx.file, ctx.id, pyWhere, `needs a "${pyField}" reading`);
    return false;
  }
  if (/<\/script/i.test(py)) { fail(ctx.file, ctx.id, pyWhere, 'must not contain "</script"'); return false; }
  if (maxPy && len(py) > maxPy) fail(ctx.file, ctx.id, pyWhere, `${len(py)} characters (at most ${maxPy})`);
  const syl = checkPySyllables(ctx, pyWhere, py);
  const want = hanPunct(text), got = pyPunct(py);
  if (want !== got) {
    fail(ctx.file, ctx.id, pyWhere,
      `the punctuation does not mirror the hanzi: the sentence has "${want || "none"}", the py "${got || "none"}"`);
  }
  for (const first of lowerStarts(py)) {
    fail(ctx.file, ctx.id, pyWhere, `a sentence starts with "${first}" (a sentence's first letter is a capital)`);
  }
  const al = alignSeg(text, py);
  if (!al) {
    /* an unreadable word already says why; its syllable count is not known */
    if (!syl.failed) fail(ctx.file, ctx.id, where, `${han.length} hanzi but ${syl.count} pinyin syllables`);
    return false;
  }
  checkReadings(ctx, pyWhere, obj, al.units);
  /* a say's reading has no pair of its own to write: the option's or line's own seg is what the app cuts */
  if (o.seg !== false) {
    obj.seg = al.seg;
    for (const pair of al.seg) ctx.lessonWords.add(pair[0]);
  }
  return true;
}

/* A key the learner taps in a scene choice is a whole sentence: the profile's limits.sentence Han characters,
   with no limit on its reading (the key's pinyin may wrap to two lines). A course without the field falls back
   to the dialogue line's limit. */
function sentenceLimit(ctx) {
  if (!ctx.limits) return 0;
  const own = ctx.limits.sentence;
  return own ? Math.min(ctx.limits.line || own, own) : ctx.limits.line;
}

/* ---- the Japanese checks (see the ja paragraph in the header) ---- */
/* a seg word's reading: lowercase Hepburn (macrons allowed), an apostrophe, or a hyphenated compound */
const SEG_RO = /^[a-zāīūēō']+(-[a-zāīūēō']+)*$/;
/* a ro's letters for the comparison with the seg readings: lowercase, punctuation and quotes dropped, spaces
   folded (a hyphen inside a word stays) */
function roKey(s) {
  return String(s).toLowerCase().replace(/[.,!?:;…"'“”‘’「」『』]/g, "").replace(/\s+/g, " ").trim();
}
function jaClean(ctx, s) {
  return ctx.profile && typeof ctx.profile.clean === "function" ? ctx.profile.clean(s) : String(s === undefined || s === null ? "" : s);
}

/* A target sentence of a ja course: its ja text (drawn with the phone font, so no lopix12 glyph check), its
   authored seg ([ja, ro] pairs, never generated here) and its `ro` reading. `maxChars` caps the ja text without
   its marks; `maxRo` caps the reading (a menu key's). opts.seg === false checks a say template, which has no seg
   of its own: only the sentence and its reading are checked. */
function checkTargetJa(ctx, where, roWhere, text, obj, maxChars, maxRo, opts) {
  const o = opts || {};
  if (!checkText(ctx, where, text, 0, { glyphs: false })) return false;
  const plain = jaClean(ctx, text);
  if (maxChars && len(plain) > maxChars) {
    fail(ctx.file, ctx.id, where, `${len(plain)} characters without marks (at most ${maxChars})`);
  }
  const seg = obj && obj.seg;
  const segWhere = where.replace(/\.[^.\[\]]+$/, ".seg");
  if (o.seg !== false) {
    if (!Array.isArray(seg) || !seg.length) {
      fail(ctx.file, ctx.id, segWhere, "needs an authored seg of [ja, ro] words");
      return false;
    }
    let joined = "";
    seg.forEach((pair, i) => {
      const w = `${segWhere}[${i}]`;
      if (!Array.isArray(pair) || typeof pair[0] !== "string" || pair[0] === "") {
        fail(ctx.file, ctx.id, w, "must be a [ja, ro] pair");
        return;
      }
      const reading = pair[1];
      if (typeof reading !== "string" || reading === "" || !SEG_RO.test(reading)) {
        fail(ctx.file, ctx.id, w, `the reading must be lowercase romaji (a-z, āīūēō, ' or a hyphenated compound): ${JSON.stringify(reading)}`);
        return;
      }
      const word = jaClean(ctx, pair[0]);
      joined += word;
      ctx.lessonWords.add(word);
    });
    if (joined !== plain) {
      fail(ctx.file, ctx.id, segWhere, `the seg words join to "${joined}", not the sentence's "${plain}" without marks`);
      return false;
    }
  }
  const roField = roWhere.slice(roWhere.lastIndexOf(".") + 1);
  const ro = obj ? obj[roField] : undefined;
  if (typeof ro !== "string" || ro.trim() === "") { fail(ctx.file, ctx.id, roWhere, `needs a "${roField}" reading`); return false; }
  if (/<\/script/i.test(ro)) { fail(ctx.file, ctx.id, roWhere, 'must not contain "</script"'); return false; }
  if (maxRo && len(ro) > maxRo) fail(ctx.file, ctx.id, roWhere, `${len(ro)} characters (at most ${maxRo})`);
  const missing = new Set();
  for (const ch of ro) if (!GLYPHS[ch]) missing.add(ch);
  if (missing.size) fail(ctx.file, ctx.id, roWhere, "missing glyphs: " + [...missing].sort().join(" "));
  const first = Array.from(ro).find((ch) => /[A-Za-zāīūēōĀĪŪĒŌ]/.test(ch));
  if (first && first === first.toLowerCase() && first !== first.toUpperCase()) {
    fail(ctx.file, ctx.id, roWhere, `a sentence starts with "${first}" (a sentence's first letter is a capital)`);
  }
  if (o.seg !== false && Array.isArray(seg)) {
    const want = seg.filter((pair) => Array.isArray(pair) && typeof pair[1] === "string")
      .map((pair) => roKey(pair[1])).join(" ");
    if (roKey(ro) !== want) {
      fail(ctx.file, ctx.id, roWhere, `the ro does not match the seg readings: the seg says "${want}", the ro says "${roKey(ro)}"`);
    }
  }
  return true;
}

/* a free line's say template and an option's own sentence in a ja course: its reading is `sayRo` beside it. A
   template with {item} has no fixed sentence, so only its visible count is checked. */
function checkSayJa(ctx, where, obj, sayField, roField) {
  const say = obj[sayField];
  if (!checkText(ctx, where, say, 0, { glyphs: false })) return;
  const visible = String(say).replace(/\{item\}/g, "");
  if (/\{item\}/.test(say)) {
    const n = len(jaClean(ctx, visible));
    if (ctx.limits && n > ctx.limits.line) fail(ctx.file, ctx.id, where, `${n} characters without {item} (at most ${ctx.limits.line})`);
    return;
  }
  const roWhere = where.replace(/\.[a-z]+$/i, "." + roField);
  checkTargetJa(ctx, where, roWhere, say, obj, ctx.limits && ctx.limits.line, 0, { seg: false });
}

/* a ja gap must be a seg word or a run of consecutive seg words of its line */
function jaGapOk(ctx, obj, g) {
  const seg = obj && obj.seg;
  if (!Array.isArray(seg) || !seg.length) return false;
  const want = jaClean(ctx, g);
  if (!want) return false;
  const words = seg.map((pair) => (Array.isArray(pair) && typeof pair[0] === "string" ? jaClean(ctx, pair[0]) : ""));
  for (let i = 0; i < words.length; i++) {
    let text = "";
    for (let j = i; j < words.length; j++) {
      text += words[j];
      if (text === want) return true;
      if (text.length >= want.length) break;
    }
  }
  return false;
}

/* a zh course's English gloss: drawn in lopix12, two lines at most, no 5000-word list */
function checkGloss(ctx, where, value, max) {
  return checkText(ctx, where, value, max);
}

/* the words of a French target text through the profile's own splitter, each cleaned and lowercased */
function frWordsOf(ctx, text) {
  return ctx.profile.words(text).map((w) => ctx.profile.norm(w)).filter(Boolean);
}
function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/* French typography, checked on a target text: ? ! : ; take exactly one ordinary space before them (a no-break
   space is not one), and « » take a space inside. The error names the file, the lesson line and the text. */
function checkFrenchTypography(ctx, where, text) {
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\u00A0" || ch === "\u202F") {
      const hex = ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0");
      fail(ctx.file, ctx.id, where, `a no-break space (U+${hex}) is not allowed; write an ordinary space: "${s}"`);
    }
  }
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ("?!:;".indexOf(ch) < 0) continue;
    const prev = s[i - 1];
    if (prev === "\u00A0" || prev === "\u202F") continue;   /* already named above */
    if (prev !== " ") fail(ctx.file, ctx.id, where, `"${ch}" needs exactly one ordinary space before it: "${s}"`);
    else if (s[i - 2] === " ") fail(ctx.file, ctx.id, where, `"${ch}" has more than one space before it: "${s}"`);
  }
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "«" && s[i + 1] !== " ") fail(ctx.file, ctx.id, where, `"«" needs a space after it: "${s}"`);
    if (s[i] === "»" && s[i - 1] !== " ") fail(ctx.file, ctx.id, where, `"»" needs a space before it: "${s}"`);
  }
}

/* a French target text: lopix12 glyphs and the two-line fit, the French typography, then its words */
function checkTargetFr(ctx, where, value, max) {
  if (!checkText(ctx, where, value, max)) return false;
  checkFrenchTypography(ctx, where, value);
  return true;
}
function checkTargetFrWords(ctx, where, value, max) {
  if (!checkTargetFr(ctx, where, value, max)) return false;
  for (const token of frWordsOf(ctx, value)) ctx.lessonWords.add(token);
  return true;
}

/* a gap word must sit in the French line as a whole word (the boundary the library's splitGaps uses) */
function literalWordFr(ctx, text, word) {
  if (typeof text !== "string" || typeof word !== "string" || word === "") return false;
  const normText = ctx.profile.textKey(text);
  const needle = escapeRe(ctx.profile.norm(word));
  const wc = ctx.profile.wordChar;
  return new RegExp("(^|[^" + wc + "])" + needle + "(?=[^" + wc + "]|$)").test(normText);
}

/* A course for two audiences (gloss "ui"): the object's two glosses, each by the rule of the course that already
   writes it: the zh one as English travel's Chinese gloss (24 characters, a teach item's 12), the en one as the
   Chinese course's English gloss (60 characters and two lines, a teach item's 20). Both are drawn in lopix12.
   Not tied to a target: the target's own text is the caller's. True when both are there and well formed. */
function checkGlossPair(ctx, where, obj, teach) {
  if (!isObj(obj)) { fail(ctx.file, ctx.id, where, "must be an object with zh and en"); return false; }
  const zhOk = checkText(ctx, `${where}.zh`, obj.zh, teach ? 12 : 24);
  const enOk = checkGloss(ctx, `${where}.en`, obj.en, teach ? 20 : 60);
  return zhOk && enOk;
}

/* a teach item's hook: a string, or for a course for two audiences a pair {zh, en}, each one's own sounds-like
   line (never a translation of the other); every given text non-empty and at most limits.hook characters (16
   without a limit). A pair may leave a side out: that audience then sees no hook. */
function checkHook(ctx, where, hook) {
  const max = (ctx.limits && ctx.limits.hook) || 16;
  function one(w, v) {
    if (typeof v !== "string" || v.trim() === "") { fail(ctx.file, ctx.id, w, "must be a non-empty string"); return; }
    if (len(v) > max) fail(ctx.file, ctx.id, w, `${len(v)} characters (at most ${max})`);
    if (/<\/script/i.test(v)) fail(ctx.file, ctx.id, w, 'must not contain "</script"');
  }
  if (hook === undefined) return;
  if (isObj(hook) && ctx.glossPair) {
    const keys = Object.keys(hook);
    if (!keys.length) { fail(ctx.file, ctx.id, where, "a pair needs zh, en or both"); return; }
    for (const k of keys) {
      if (k !== "zh" && k !== "en") fail(ctx.file, ctx.id, `${where}.${k}`, "a hook pair has only zh and en");
      else one(`${where}.${k}`, hook[k]);
    }
    return;
  }
  one(where, hook);
}

/* course/course.json's optional "gloss": absent for a course with one gloss, "ui" for one with both. "ui" is for a
   target that is neither gloss language. Returns true for a pair course, false for one gloss, null on an error. */
function glossOfMeta(meta, target) {
  if (!isObj(meta) || meta.gloss === undefined) return false;
  if (meta.gloss !== "ui") { fail("course/course.json", "-", "gloss", `must be "ui" or left out (got ${JSON.stringify(meta.gloss)})`); return null; }
  if (target === "en" || target === "zh") { fail("course/course.json", "-", "gloss", `"ui" is for a target other than en and zh (the ${target} course's gloss is the other language)`); return null; }
  return true;
}

/* a free line's say template and an option's own sentence in a zh course: its reading is `sayPy` beside it.
   A template with {item} in it has no fixed sentence, so only its visible Han count is checked. */
function checkSayZh(ctx, where, obj, sayField, pyField) {
  const say = obj[sayField];
  if (!checkText(ctx, where, say, 0, { glyphs: false })) return;
  const visible = String(say).replace(/\{item\}/g, "");
  if (/\{item\}/.test(say)) {
    const han = hanOf(visible).length;
    if (ctx.limits && han > ctx.limits.line) fail(ctx.file, ctx.id, where, `${han} hanzi without {item} (at most ${ctx.limits.line})`);
    return;
  }
  const pyWhere = where.replace(/\.[a-z]+$/i, "." + pyField);
  checkTargetZh(ctx, where, pyWhere, say, obj, pyField, ctx.limits && ctx.limits.line, 0, { seg: false });
}

/* a gap word must sit in the line as a whole word, case-insensitively, with ’ and ' read the same */
function literalWord(text, word) {
  if (typeof text !== "string" || typeof word !== "string" || word === "") return false;
  const norm = (s) => s.toLowerCase().replace(/[’‘]/g, "'");
  const needle = norm(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9'])${needle}([^a-z0-9']|$)`).test(norm(text));
}

const hasItemPlaceholder = (s) => typeof s === "string" && s.indexOf("{item}") !== -1;

/* a say template with {item} needs an item on every key that would speak it and has nothing else to say */
function checkItemFill(ctx, where, options) {
  if (!Array.isArray(options)) return;
  options.forEach((opt, i) => {
    if (!isObj(opt)) return;
    if (opt.say === undefined && opt.more === undefined && opt.item === undefined) {
      fail(ctx.file, ctx.id, `${where}[${i}]`, 'needs an "item": the say template has {item}');
    }
  });
}

function checkCast(ctx) {
  const names = new Set(["you"]);
  if (ctx.lesson.cast === undefined) return names;
  if (!isObj(ctx.lesson.cast)) { fail(ctx.file, ctx.id, "cast", "must be an object of name -> {zh, en}"); return names; }
  for (const name of Object.keys(ctx.lesson.cast)) {
    const where = `cast.${name}`;
    if (!CAST_NAME.test(name)) fail(ctx.file, ctx.id, where, "cast ids must match /^[a-z][a-z0-9_-]*$/");
    /* the id is not drawn but it still travels in course-data.js, so it must be a glyph */
    const missing = new Set();
    for (const ch of name) if (!GLYPHS[ch]) missing.add(ch);
    if (missing.size) fail(ctx.file, ctx.id, where, "missing glyphs: " + [...missing].sort().join(" "));
    if (name === "you") fail(ctx.file, ctx.id, where, '"you" is the learner and cannot be a cast member');
    names.add(name);
    const who = ctx.lesson.cast[name];
    if (!isObj(who)) { fail(ctx.file, ctx.id, where, "must be {zh, en}"); continue; }
    checkText(ctx, `${where}.zh`, who.zh, 0, ctx.zh || ctx.ja ? { glyphs: false } : undefined);
    checkText(ctx, `${where}.en`, who.en);
  }
  return names;
}

function checkExtra(ctx) {
  const extras = new Set();
  const list = ctx.lesson.extra;
  if (list === undefined) return extras;
  if (!Array.isArray(list)) { fail(ctx.file, ctx.id, "extra", "must be an array of words"); return extras; }
  if (list.length > 4) fail(ctx.file, ctx.id, "extra", `${list.length} words (at most 4)`);
  list.forEach((w, i) => {
    if (typeof w !== "string" || w.trim() === "") { fail(ctx.file, ctx.id, `extra[${i}]`, "must be a word"); return; }
    const word = w.trim();
    if (/\s/.test(word)) { fail(ctx.file, ctx.id, `extra[${i}]`, "one word per extra"); return; }
    if (/<\/script/i.test(word)) { fail(ctx.file, ctx.id, `extra[${i}]`, 'must not contain "</script"'); return; }
    const key = word.toLowerCase();
    if (extras.has(key)) fail(ctx.file, ctx.id, `extra[${i}]`, `"${word}" is listed twice`);
    extras.add(key);
  });
  return extras;
}

/* a line's optional act: the scene must have it */
function checkAct(ctx, where, act) {
  if (act === undefined) return;
  if (typeof act !== "string" || act === "") { fail(ctx.file, ctx.id, where, "act must be a non-empty string"); return; }
  if (!ctx.actsValid) return;
  if (!ctx.acts.has(act)) fail(ctx.file, ctx.id, `${where}.act`, `"${act}" is not an act of scene "${ctx.sceneName}"`);
}

/* an `if` ({pick: value}) plays only when the notebook holds that value. The pick must be one an earlier line
   of the same lesson writes, and the value one of its branch's values; a missing pick counts as the first. */
function checkIf(ctx, where, cond) {
  if (cond === undefined) return true;
  if (!isObj(cond) || !Object.keys(cond).length) {
    fail(ctx.file, ctx.id, where, "must be an object of pick -> value");
    return false;
  }
  let ok = true;
  for (const key of Object.keys(cond)) {
    const value = cond[key];
    const w = `${where}.${key}`;
    if (typeof value !== "string" || value.trim() === "") { fail(ctx.file, ctx.id, w, "must be a value"); ok = false; continue; }
    const site = ctx.earlierPicks ? ctx.earlierPicks.get(key) : null;
    if (!site) {
      fail(ctx.file, ctx.id, w, `"${key}" is not a pick set by an earlier line of this lesson`);
      ok = false;
    } else if (!site.values.has(value)) {
      fail(ctx.file, ctx.id, w, `"${value}" is not a value of "${key}" (${[...site.values].join(", ")})`);
      ok = false;
    }
  }
  return ok;
}

/* An aside: a run of lines gated on one pick whose values cover only some of that pick's values (u1-3's "And where
   does your friend live?" plays only for "friend"). The learner's line right after it answers the aside, so it must be
   gated the same way, or every other branch hears an answer to a question nobody asked. A run that covers every value
   (u1-4's train and taxi) is a fork that rejoins, and the shared line after it needs no gate. */
function checkAsides(ctx) {
  const lines = ctx.lines;
  const keyOf = (l) => (isObj(l) && isObj(l.if) && Object.keys(l.if).length === 1 ? Object.keys(l.if)[0] : "");
  for (let i = 0; i < lines.length; i++) {
    const key = keyOf(lines[i]);
    if (!key || lines[i].who === "you" || keyOf(lines[i + 1]) === key) continue;
    let start = i;
    while (start > 0 && keyOf(lines[start - 1]) === key) start--;
    const covered = new Set(lines.slice(start, i + 1).map((l) => l.if[key]));
    const site = ctx.earlierPicks.get(key);
    if (!site || [...site.values].every((v) => covered.has(v))) continue;
    const next = lines[i + 1];
    if (!isObj(next) || next.who !== "you") continue;
    const gate = isObj(next.if) ? next.if[key] : undefined;
    if (gate === undefined || !covered.has(gate)) {
      const shown = [...covered].join(" or ");
      fail(ctx.file, ctx.id, `lines[${i + 1}]`, `answers lines[${i}], which plays only when "${key}" is ${shown}: give it "if": {"${key}": "${[...covered][0]}"}`);
    }
  }
}

/* A branch: the line's own sentence is the first right one, and `alts` are the other right ones. Every one
   writes `value` under `pick`; the values are distinct. Alt English follows the same two-line limit as a line. */
function checkAlts(ctx, where, line, extras) {
  if (line.alts === undefined) return;
  if (line.who !== "you") { fail(ctx.file, ctx.id, `${where}.alts`, 'alts only make sense on a "you" line'); return; }
  const w = `${where}.alts`;
  if (!Array.isArray(line.alts) || !line.alts.length) { fail(ctx.file, ctx.id, w, "must be an array of right choices"); return; }
  if (typeof line.pick !== "string" || line.pick.trim() === "") fail(ctx.file, ctx.id, `${where}.pick`, "must be the notebook key the branch writes");
  else if (showKeyOk(ctx, line.pick) || (ctx.pickKeys && ctx.pickKeys.has(line.pick))) {
    fail(ctx.file, ctx.id, `${where}.pick`, `"${line.pick}" is a menu key; a branch pick needs a lesson-scoped name like latte-temp`);
  }
  const target = ctx.ja ? "ja" : ctx.zh ? "zh" : ctx.fr ? "fr" : "en";
  const keyOf = ctx.fr ? ctx.profile.textKey : textKey;
  const values = new Set(), texts = new Set();
  if (typeof line[target] === "string") texts.add(keyOf(line[target]));
  if (typeof line.value !== "string" || line.value.trim() === "") {
    fail(ctx.file, ctx.id, `${where}.value`, "must be the first right value");
  } else values.add(line.value);
  line.alts.forEach((alt, i) => {
    const aw = `${w}[${i}]`;
    if (!isObj(alt)) { fail(ctx.file, ctx.id, aw, "must be {en, zh, value}"); return; }
    if (ctx.ja) {
      checkTargetJa(ctx, `${aw}.ja`, `${aw}.ro`, alt.ja, alt, sentenceLimit(ctx));
      checkGlossPair(ctx, aw, alt, false);
    } else if (ctx.zh) {
      checkTargetZh(ctx, `${aw}.zh`, `${aw}.py`, alt.zh, alt, "py", sentenceLimit(ctx));
      checkGloss(ctx, `${aw}.en`, alt.en, 60);
    } else if (ctx.fr) {
      checkTargetFrWords(ctx, `${aw}.fr`, alt.fr, 60);
      checkGlossPair(ctx, aw, alt, false);
    } else {
      if (checkText(ctx, `${aw}.en`, alt.en, 60)) checkWords(ctx, `${aw}.en`, alt.en, extras);
      checkText(ctx, `${aw}.zh`, alt.zh, 24);
    }
    if (typeof alt[target] === "string") {
      const key = keyOf(alt[target]);
      if (texts.has(key)) fail(ctx.file, ctx.id, `${aw}.${target}`, `"${alt[target]}" repeats another right sentence in the branch`);
      texts.add(key);
    }
    if (typeof alt.value !== "string" || alt.value.trim() === "") fail(ctx.file, ctx.id, `${aw}.value`, "must be a right value");
    else if (values.has(alt.value)) fail(ctx.file, ctx.id, `${aw}.value`, `"${alt.value}" is used twice in the branch`);
    else values.add(alt.value);
  });
}

/* a free line's say template and an option's own sentence are option keys, so {item} is removed when counting */
function checkSay(ctx, where, value, extras) {
  if (typeof value !== "string" || value.trim() === "") { fail(ctx.file, ctx.id, where, "must be a non-empty string"); return; }
  const visible = value.replace(/\{item\}/g, "");
  if (len(visible) > 40) fail(ctx.file, ctx.id, where, `${len(visible)} characters without {item} (at most 40)`);
  if (/<\/script/i.test(value)) fail(ctx.file, ctx.id, where, 'must not contain "</script"');
  const missing = new Set();
  for (const ch of value) if (!GLYPHS[ch]) missing.add(ch);
  if (missing.size) fail(ctx.file, ctx.id, where, "missing glyphs: " + [...missing].sort().join(" "));
  checkWords(ctx, where, visible, extras);
}

/* a French free line's say template: the same shape as checkSay, its words through the French profile */
function checkSayFr(ctx, where, value) {
  if (typeof value !== "string" || value.trim() === "") { fail(ctx.file, ctx.id, where, "must be a non-empty string"); return; }
  const visible = value.replace(/\{item\}/g, "");
  if (len(visible) > 40) fail(ctx.file, ctx.id, where, `${len(visible)} characters without {item} (at most 40)`);
  if (/<\/script/i.test(value)) fail(ctx.file, ctx.id, where, 'must not contain "</script"');
  const missing = new Set();
  for (const ch of value) if (!GLYPHS[ch]) missing.add(ch);
  if (missing.size) fail(ctx.file, ctx.id, where, "missing glyphs: " + [...missing].sort().join(" "));
  /* the template's own spacing is checked, not the sentence left when {item} is cut out */
  checkFrenchTypography(ctx, where, value);
  for (const token of frWordsOf(ctx, visible)) ctx.lessonWords.add(token);
}

/* the keys of a free screen: 2-6 at every level; `more` opens another level (Custom tip). `menu` says the keys
   are a menu's dishes, whose labels in a zh course carry their reading (py) and the limits of a tapped key. */
function checkOptions(ctx, where, list, extras, kind, menu) {
  if (!Array.isArray(list)) { fail(ctx.file, ctx.id, where, `needs 2-6 ${kind}`); return; }
  if (list.length < 2 || list.length > 6) fail(ctx.file, ctx.id, where, `${list.length} ${kind} (need 2-6)`);
  list.forEach((opt, i) => checkOption(ctx, `${where}[${i}]`, opt, extras, !!menu));
}

/* lines only picked options insert; they are ordinary lines but not top-level ones (no drill or phrase target) */
function checkThen(ctx, where, list, extras) {
  const w = `${where}.then`;
  if (!Array.isArray(list)) { fail(ctx.file, ctx.id, w, "must be an array of lines"); return; }
  if (!list.length) fail(ctx.file, ctx.id, w, "needs at least one line");
  list.forEach((line, i) => checkLineObject(ctx, `${w}[${i}]`, line, extras, null));
}

function checkOption(ctx, where, opt, extras, menu) {
  if (!isObj(opt)) { fail(ctx.file, ctx.id, where, "must be an object with a label"); return; }
  if (ctx.ja) {
    /* a menu's keys are what the learner taps: each carries its ja text, its ro reading and its seg */
    if (menu) {
      checkTargetJa(ctx, `${where}.label`, `${where}.ro`, opt.label, opt,
        ctx.limits && ctx.limits.option, ctx.limits && ctx.limits.optionPy);
    } else {
      const ok = checkText(ctx, `${where}.label`, opt.label, 40, { glyphs: false });
      if (ok && (opt.ro !== undefined || Array.isArray(opt.seg))) {
        checkTargetJa(ctx, `${where}.label`, `${where}.ro`, opt.label, opt,
          ctx.limits && ctx.limits.option, ctx.limits && ctx.limits.optionPy);
      }
    }
  } else if (ctx.zh) {
    /* a menu's keys are what the learner taps: each carries the reading of its label, and its own sentence's
       reading is `sayPy` beside it */
    if (menu) checkTargetZh(ctx, `${where}.label`, `${where}.py`, opt.label, opt, "py",
      ctx.limits && ctx.limits.option, ctx.limits && ctx.limits.optionPy);
    else {
      const ok = checkText(ctx, `${where}.label`, opt.label, 40, { glyphs: false });
      if (ok && opt.py !== undefined) checkTargetZh(ctx, `${where}.label`, `${where}.py`, opt.label, opt, "py",
        ctx.limits && ctx.limits.option, ctx.limits && ctx.limits.optionPy);
    }
  } else if (ctx.fr) {
    checkTargetFrWords(ctx, `${where}.label`, opt.label, 40);
  } else if (checkText(ctx, `${where}.label`, opt.label, 40)) checkWords(ctx, `${where}.label`, opt.label, extras);
  if (opt.item !== undefined && checkText(ctx, `${where}.item`, opt.item, 40, ctx.zh || ctx.ja ? { glyphs: false } : undefined)) {
    checkWords(ctx, `${where}.item`, opt.item, extras);
  }
  if (opt.say !== undefined) {
    if (ctx.zh) checkSayZh(ctx, `${where}.say`, opt, "say", "sayPy");
    else if (ctx.ja) checkSayJa(ctx, `${where}.say`, opt, "say", "sayRo");
    else if (ctx.fr) checkSayFr(ctx, `${where}.say`, opt.say);
    else checkSay(ctx, `${where}.say`, opt.say, extras);
    if (hasItemPlaceholder(opt.say)) {
      if (Array.isArray(opt.more)) checkItemFill(ctx, `${where}.more`, opt.more);
      else if (opt.more === undefined && opt.item === undefined) fail(ctx.file, ctx.id, where, 'needs an "item": its say template has {item}');
    }
  }
  checkAct(ctx, where, opt.act);
  if (opt.act === "serve") fail(ctx.file, ctx.id, `${where}.act`, 'act "serve" is the meal arriving: only a {who: "scene"} line may use it');
  if (opt.react !== undefined) {
    const rw = `${where}.react`;
    if (!isObj(opt.react)) fail(ctx.file, ctx.id, rw, "must be {who, en, zh}");
    else {
      /* the reaction is someone else's line: "you" is never a cast member */
      if (typeof opt.react.who !== "string" || opt.react.who === "you" || !ctx.cast.has(opt.react.who)) {
        fail(ctx.file, ctx.id, `${rw}.who`, `"${opt.react.who}" is not a cast member`);
      }
      if (ctx.ja) {
        checkTargetJa(ctx, `${rw}.ja`, `${rw}.ro`, opt.react.ja, opt.react, ctx.limits && ctx.limits.line);
        checkGlossPair(ctx, rw, opt.react, false);
      } else if (ctx.zh) {
        checkTargetZh(ctx, `${rw}.zh`, `${rw}.py`, opt.react.zh, opt.react, "py", ctx.limits && ctx.limits.line);
        checkGloss(ctx, `${rw}.en`, opt.react.en, 60);
      } else if (ctx.fr) {
        checkTargetFrWords(ctx, `${rw}.fr`, opt.react.fr, 60);
        checkGlossPair(ctx, rw, opt.react, false);
      } else {
        checkText(ctx, `${rw}.en`, opt.react.en, 60);
        checkText(ctx, `${rw}.zh`, opt.react.zh, 24);
        checkWords(ctx, `${rw}.en`, opt.react.en, extras);
      }
    }
  }
  /* a key may open another list (Custom tip) or insert lines (the steak question) instead of reacting */
  if (opt.more !== undefined) checkOptions(ctx, `${where}.more`, opt.more, extras, "more options", menu);
  if (opt.then !== undefined) checkThen(ctx, where, opt.then, extras);
}

/* A free line: no right answer, so it has option keys instead of gap/wrong. Its `say` is the template the
   picked option's item fills; options may react, open `more` levels, or insert `then` lines. */
function checkFreeLine(ctx, where, line, extras) {
  const name = line.free;
  if (typeof name !== "string" || !FREE_NAMES.has(name)) {
    fail(ctx.file, ctx.id, `${where}.free`, 'must be "tip" or "menu"');
  }
  if (line.who !== "you") fail(ctx.file, ctx.id, where, 'a free line must have who "you"');
  if (line.gap !== undefined) fail(ctx.file, ctx.id, where, "a free line has no right answer, so it cannot have gap");
  if (line.wrong !== undefined) fail(ctx.file, ctx.id, where, "a free line has no right answer, so it cannot have wrong");
  if (line.alts !== undefined) fail(ctx.file, ctx.id, where, "a free line has no right answer, so it cannot have alts");
  if (line.pick !== undefined || line.value !== undefined) fail(ctx.file, ctx.id, where, "a free line has no right answer, so it cannot have pick or value");
  if (ctx.ja) {
    checkTargetJa(ctx, `${where}.ja`, `${where}.ro`, line.ja, line, ctx.limits && ctx.limits.line);
    checkGlossPair(ctx, where, line, false);
  } else if (ctx.zh) {
    checkTargetZh(ctx, `${where}.zh`, `${where}.py`, line.zh, line, "py", ctx.limits && ctx.limits.line);
    checkGloss(ctx, `${where}.en`, line.en, 60);
  } else if (ctx.fr) {
    checkTargetFrWords(ctx, `${where}.fr`, line.fr, 60);
    checkGlossPair(ctx, where, line, false);
  } else {
    checkText(ctx, `${where}.en`, line.en, 60);
    checkText(ctx, `${where}.zh`, line.zh, 24);
    checkWords(ctx, `${where}.en`, line.en, extras);
  }
  checkIf(ctx, `${where}.if`, line.if);
  if (line.say !== undefined) {
    if (ctx.zh) checkSayZh(ctx, `${where}.say`, line, "say", "sayPy");
    else if (ctx.ja) checkSayJa(ctx, `${where}.say`, line, "say", "sayRo");
    else if (ctx.fr) checkSayFr(ctx, `${where}.say`, line.say);
    else checkSay(ctx, `${where}.say`, line.say, extras);
  }
  checkOptions(ctx, `${where}.options`, line.options, extras, "options", name === "menu");
  if (hasItemPlaceholder(line.say)) checkItemFill(ctx, `${where}.options`, line.options);
}

/* A scene line is the picture doing something, not a line anyone says:
   {who: "scene", act: "serve", show: ["drink", "starter", "main"]} or, for a lesson with no menu, literal
   dishes: "show": [{"item": "cheeseburger"}, {"item": "fries"}]. The show names what the meal puts on the
   table: a pick key (a dish the learner ordered, left out when they passed on it) or a dish from
   Scenes.dishes. A scene line has no en/zh, no gap/wrong/free and no options, and no drill or phrase may
   point at one; it counts as one of the lesson's lines (one more tap in the scene). */
function checkSceneLine(ctx, where, line, info) {
  if (info) { info.scene = true; info.who = "scene"; }
  const notSentence = ["en", "zh", "free", "gap", "wrong", "say", "options", "pick", "value", "alts"];
  if (ctx.fr) notSentence.push("fr");
  for (const k of notSentence) {
    if (line[k] !== undefined) fail(ctx.file, ctx.id, `${where}.${k}`, "a scene line is not a sentence: it has no " + k);
  }
  checkIf(ctx, `${where}.if`, line.if);
  const show = line.show;
  /* a cutscene: the picture plays one act for a beat and the scene goes on (C1d). It has no show: act "serve"
     is the meal arriving, and always names its dishes */
  if (show === undefined) {
    if (!line.act) fail(ctx.file, ctx.id, `${where}.act`, "a cutscene names the act the picture plays");
    else if (line.act === "serve") fail(ctx.file, ctx.id, `${where}.act`, 'act "serve" is the meal arriving: it lists its show');
    else if (ctx.actsValid && !ctx.acts.has(line.act)) fail(ctx.file, ctx.id, `${where}.act`, `"${line.act}" is not an act of scene "${ctx.sceneName}"`);
    return;
  }
  if (line.act !== "serve") fail(ctx.file, ctx.id, `${where}.act`, 'a scene line\'s act must be "serve" (the meal arrives)');
  else if (ctx.actsValid && !ctx.acts.has("serve")) fail(ctx.file, ctx.id, `${where}.act`, `"serve" is not an act of scene "${ctx.sceneName}"`);
  else if (ctx.actsValid && !ctx.spots) fail(ctx.file, ctx.id, `${where}.act`, `scene "${ctx.sceneName}" has no spots(show, t), so the app cannot place its dishes`);
  if (!Array.isArray(show) || show.length < 1) {
    fail(ctx.file, ctx.id, `${where}.show`, "must be an array of 1-8 dishes");
    return;
  }
  if (show.length > 8) { fail(ctx.file, ctx.id, `${where}.show`, `${show.length} dishes listed (at most 8)`); return; }
  const seen = new Set(), items = [];
  let condsOk = true;
  show.forEach((s, i) => {
    const sw = `${where}.show[${i}]`;
    if (typeof s === "string") {
      if (!showKeyOk(ctx, s)) { fail(ctx.file, ctx.id, sw, `"${s}" is not a pick key (${[...SHOW_KEYS].join(", ")})`); return; }
      if (seen.has(s + "|")) { fail(ctx.file, ctx.id, sw, `"${s}" is listed twice`); return; }
      seen.add(s + "|");
      items.push({ cond: null });
      /* the learner can only carry a dish into this line if a menu earlier in the unit (or this lesson) filled it */
      if (ctx.pickKeys && !ctx.pickKeys.has(s)) {
        fail(ctx.file, ctx.id, sw, `"${s}" is never on the menu here: no free line with an item for it in this lesson or an earlier one of the unit`);
      }
      return;
    }
    if (!isObj(s)) { fail(ctx.file, ctx.id, sw, 'must be a pick key or {"item": "<dish>"}'); return; }
    const keys = Object.keys(s);
    const extra = keys.filter((k) => k !== "item" && k !== "if");
    if (keys.indexOf("item") < 0 || extra.length) { fail(ctx.file, ctx.id, sw, 'must be {"item": "<dish>"} with an optional "if"'); return; }
    if (typeof s.item !== "string" || s.item.trim() === "") { fail(ctx.file, ctx.id, `${sw}.item`, "must be a dish"); return; }
    if (s.if !== undefined && !checkIf(ctx, `${sw}.if`, s.if)) condsOk = false;
    const cond = isObj(s.if) ? s.if : null;
    const dup = s.item + "|" + (cond ? JSON.stringify(cond) : "");
    if (ctx.dishes && !ctx.dishes.has(s.item)) fail(ctx.file, ctx.id, `${sw}.item`, `"${s.item}" is not a dish in src/scenes.js (Scenes.dishes)`);
    else if (seen.has(dup)) fail(ctx.file, ctx.id, sw, `"${s.item}" is listed twice`);
    seen.add(dup);
    items.push({ cond });
  });
  if (!condsOk) return;
  /* at most four dishes lie on the table at once: walk each value of the picks the items read, and count */
  const condKeys = [];
  items.forEach((it) => { if (it.cond) for (const k of Object.keys(it.cond)) if (!condKeys.includes(k)) condKeys.push(k); });
  let combos = [{}];
  for (const k of condKeys) {
    const site = ctx.earlierPicks ? ctx.earlierPicks.get(k) : null;
    const vals = site ? [...site.values] : [undefined];
    const next = [];
    combos.forEach((c) => vals.forEach((v) => { next.push({ ...c, [k]: v }); }));
    combos = next;
  }
  for (const c of combos) {
    let n = 0;
    items.forEach((it) => {
      if (it.cond) {
        for (const k of Object.keys(it.cond)) if (c[k] !== it.cond[k]) return;
      }
      n++;
    });
    if (n < 1) { fail(ctx.file, ctx.id, `${where}.show`, "no dish is shown on one branch"); return; }
    if (n > 4) { fail(ctx.file, ctx.id, `${where}.show`, `${n} dishes at once (need 1-4)`); return; }
  }
}

function checkLineObject(ctx, where, line, extras, info) {
  if (!isObj(line)) { fail(ctx.file, ctx.id, where, "must be an object"); return; }
  checkAct(ctx, where, line.act);
  if (info) {
    info.free = line.free !== undefined;
    info.who = line.who;
    info.hasSay = line.say !== undefined;
    info.scene = line.who === "scene";
    info.hasIf = line.if !== undefined;
  }
  if (line.who === "scene") { checkSceneLine(ctx, where, line, info); return; }
  /* the meal arriving is the picture's own moment, never a line someone says */
  if (line.act === "serve") fail(ctx.file, ctx.id, `${where}.act`, 'act "serve" is the meal arriving: only a {who: "scene"} line may use it');
  if (typeof line.who !== "string" || !ctx.cast.has(line.who)) {
    fail(ctx.file, ctx.id, `${where}.who`, `"${line.who}" is not "you" or a cast member`);
  }
  if (line.free !== undefined) { checkFreeLine(ctx, where, line, extras); return; }

  if (ctx.ja) {
    /* a "you" line with wrong answers or alts is the taught key of a scene choice: the sentence limit */
    const choice = line.who === "you"
      && ((Array.isArray(line.wrong) && line.wrong.length > 0) || (Array.isArray(line.alts) && line.alts.length > 0));
    checkTargetJa(ctx, `${where}.ja`, `${where}.ro`, line.ja, line,
      choice ? sentenceLimit(ctx) : (ctx.limits && ctx.limits.line));
    checkGlossPair(ctx, where, line, false);
  } else if (ctx.zh) {
    /* a "you" line with wrong answers or alts is the taught key of a scene choice: the sentence limit */
    const choice = line.who === "you"
      && ((Array.isArray(line.wrong) && line.wrong.length > 0) || (Array.isArray(line.alts) && line.alts.length > 0));
    checkTargetZh(ctx, `${where}.zh`, `${where}.py`, line.zh, line, "py",
      choice ? sentenceLimit(ctx) : (ctx.limits && ctx.limits.line));
    checkGloss(ctx, `${where}.en`, line.en, 60);
  } else if (ctx.fr) {
    checkTargetFrWords(ctx, `${where}.fr`, line.fr, 60);
    checkGlossPair(ctx, where, line, false);
  } else {
    checkText(ctx, `${where}.en`, line.en, 60);
    checkText(ctx, `${where}.zh`, line.zh, 24);
    checkWords(ctx, `${where}.en`, line.en, extras);
  }
  checkIf(ctx, `${where}.if`, line.if);
  checkAlts(ctx, where, line, extras);
  /* the owner's rule (2026-12-01): a line the learner says is never just said for them. A zh course writes
     courtesy lines the content gives no wrong key for (谢谢！, 再见！, 我听不懂。) as plain learner lines: the
     picture shows them in the learner's box and the scene goes on, and the app plays them (play's "line"). A ja
     course may do the same (はい、さようなら！). */
  if (line.who === "you"
      && !(Array.isArray(line.wrong) && line.wrong.length)
      && !(Array.isArray(line.alts) && line.alts.length)
      && !ctx.zh && !ctx.fr && !ctx.ja) {
    fail(ctx.file, ctx.id, where, "every line the learner says is a choice: add wrong ones or alts");
  }
  /* a line without alts has no branch to write, so pick/value are stray */
  if ((line.pick !== undefined || line.value !== undefined) && !(Array.isArray(line.alts) && line.alts.length)) {
    fail(ctx.file, ctx.id, where, "pick and value need alts: a single right line is a question or a free screen");
  }

  if (line.gap !== undefined) {
    if (!Array.isArray(line.gap)) fail(ctx.file, ctx.id, `${where}.gap`, "must be an array of 1-2 words");
    else {
      if (line.gap.length < 1 || line.gap.length > 2) fail(ctx.file, ctx.id, `${where}.gap`, `${line.gap.length} words (need 1-2)`);
      line.gap.forEach((g, gi) => {
        const gw = `${where}.gap[${gi}]`;
        if (typeof g !== "string" || g.trim() === "") { fail(ctx.file, ctx.id, gw, "must be a word"); return; }
        if (ctx.ja) {
          /* a gap is a seg word, or a run of consecutive seg words of the line (お願い + します) */
          if (!jaGapOk(ctx, line, g.trim())) fail(ctx.file, ctx.id, gw, `"${g}" is not a seg word or a run of consecutive seg words in the line`);
          else if (info) info.hasGap = true;
          return;
        }
        if (ctx.zh) {
          /* a gap is a run of the line's Han characters, as written (少糖 may be within "shǎotáng" or "shǎo táng") */
          if (hanOf(line.zh).join("").indexOf(g.trim()) < 0) fail(ctx.file, ctx.id, gw, `"${g}" does not appear in the line`);
          else if (info) info.hasGap = true;
          return;
        }
        checkText(ctx, gw, g);
        if (ctx.fr) {
          if (!literalWordFr(ctx, line.fr, g)) fail(ctx.file, ctx.id, gw, `"${g}" does not appear as a word in the line`);
          else if (info) info.hasGap = true;
          return;
        }
        checkWords(ctx, gw, g, extras);
        if (!literalWord(line.en, g)) fail(ctx.file, ctx.id, gw, `"${g}" does not appear as a word in the line`);
        else if (info) info.hasGap = true;
      });
    }
  }
  if (line.wrong !== undefined) {
    if (line.who !== "you") fail(ctx.file, ctx.id, `${where}.wrong`, 'wrong choices only make sense on a "you" line');
    if (!Array.isArray(line.wrong)) fail(ctx.file, ctx.id, `${where}.wrong`, "must be an array of 1-2 wrong choices");
    else {
      if (line.wrong.length < 1 || line.wrong.length > 2) fail(ctx.file, ctx.id, `${where}.wrong`, `${line.wrong.length} choices (need 1-2)`);
      line.wrong.forEach((w, wi) => {
        const ww = `${where}.wrong[${wi}]`;
        if (!isObj(w)) { fail(ctx.file, ctx.id, ww, "must be {en, oops}"); return; }
        if (ctx.ja) {
          checkTargetJa(ctx, `${ww}.ja`, `${ww}.ro`, w.ja, w, sentenceLimit(ctx));
          checkGlossPair(ctx, ww, w, false);
        } else if (ctx.zh) {
          checkTargetZh(ctx, `${ww}.zh`, `${ww}.py`, w.zh, w, "py", sentenceLimit(ctx));
          checkGloss(ctx, `${ww}.en`, w.en, 60);
        } else if (ctx.fr) {
          checkTargetFrWords(ctx, `${ww}.fr`, w.fr, 60);
          checkGlossPair(ctx, ww, w, false);
        } else {
          checkText(ctx, `${ww}.en`, w.en, 60);
          checkWords(ctx, `${ww}.en`, w.en, extras);
        }
        if (!isObj(w.oops)) { fail(ctx.file, ctx.id, `${ww}.oops`, "must be {who, en, zh}"); return; }
        if (typeof w.oops.who !== "string" || !ctx.cast.has(w.oops.who)) {
          fail(ctx.file, ctx.id, `${ww}.oops.who`, `"${w.oops.who}" is not "you" or in cast`);
        }
        if (ctx.ja) {
          checkTargetJa(ctx, `${ww}.oops.ja`, `${ww}.oops.ro`, w.oops.ja, w.oops, ctx.limits && ctx.limits.line);
          checkGlossPair(ctx, `${ww}.oops`, w.oops, false);
        } else if (ctx.zh) {
          checkTargetZh(ctx, `${ww}.oops.zh`, `${ww}.oops.py`, w.oops.zh, w.oops, "py", ctx.limits && ctx.limits.line);
          checkGloss(ctx, `${ww}.oops.en`, w.oops.en, 60);
        } else if (ctx.fr) {
          checkTargetFrWords(ctx, `${ww}.oops.fr`, w.oops.fr, 60);
          checkGlossPair(ctx, `${ww}.oops`, w.oops, false);
        } else {
          checkText(ctx, `${ww}.oops.en`, w.oops.en, 60);
          checkText(ctx, `${ww}.oops.zh`, w.oops.zh, 24);
          checkWords(ctx, `${ww}.oops.en`, w.oops.en, extras);
        }
      });
    }
  }
}

function checkLine(ctx, i, extras) {
  const info = { free: false, who: "", hasGap: false, hasSay: false, scene: false };
  ctx.lineInfo.push(info);
  const line = ctx.lesson.lines[i];
  checkLineObject(ctx, `lines[${i}]`, line, extras, info);
  /* an `if` later in this lesson may read the branch this line writes; its first value is the taught one */
  if (isObj(line) && typeof line.pick === "string" && Array.isArray(line.alts) && line.alts.length) {
    if (ctx.picksSeen.has(line.pick)) fail(ctx.file, ctx.id, `lines[${i}].pick`, `"${line.pick}" is already used by lines[${ctx.picksSeen.get(line.pick)}]`);
    else ctx.picksSeen.set(line.pick, i);
    const values = new Set();
    if (typeof line.value === "string") values.add(line.value);
    line.alts.forEach((a) => { if (isObj(a) && typeof a.value === "string") values.add(a.value); });
    ctx.earlierPicks.set(line.pick, { values, index: i });
  }
}

function checkPhrases(ctx, extras) {
  const list = ctx.lesson.phrases;
  if (!Array.isArray(list)) { fail(ctx.file, ctx.id, "phrases", "need 1-4 phrases"); return; }
  if (list.length < 1 || list.length > 4) fail(ctx.file, ctx.id, "phrases", `${list.length} phrases (need 1-4)`);
  list.forEach((p, i) => {
    const where = `phrases[${i}]`;
    if (!isObj(p)) { fail(ctx.file, ctx.id, where, "must be an object with en, zh and line"); return; }
    if (ctx.ja) {
      checkTargetJa(ctx, `${where}.ja`, `${where}.ro`, p.ja, p, ctx.limits && ctx.limits.line);
      checkGlossPair(ctx, where, p, false);
    } else if (ctx.zh) {
      checkTargetZh(ctx, `${where}.zh`, `${where}.py`, p.zh, p, "py", ctx.limits && ctx.limits.line);
      checkGloss(ctx, `${where}.en`, p.en, 60);
    } else if (ctx.fr) {
      checkTargetFrWords(ctx, `${where}.fr`, p.fr, 60);
      checkGlossPair(ctx, where, p, false);
    } else {
      checkText(ctx, `${where}.en`, p.en, 60);
      checkText(ctx, `${where}.zh`, p.zh, 24);
      checkWords(ctx, `${where}.en`, p.en, extras);
    }
    if (!Number.isInteger(p.line) || p.line < 0 || p.line >= ctx.lines.length) {
      fail(ctx.file, ctx.id, `${where}.line`, "must point at one of the lesson's lines");
    } else if (ctx.lineInfo[p.line] && ctx.lineInfo[p.line].scene) {
      fail(ctx.file, ctx.id, `${where}.line`, "points at a scene line; scene lines are not phrase targets");
    } else if (ctx.lineInfo[p.line] && ctx.lineInfo[p.line].free && !ctx.lineInfo[p.line].hasSay) {
      /* a menu line with a say template is where "I'll have the ..., please." comes from; a tip screen is not */
      fail(ctx.file, ctx.id, `${where}.line`, "points at a free line without a say; free lines have no saying to collect");
    } else if (ctx.lineInfo[p.line] && ctx.lineInfo[p.line].hasIf) {
      fail(ctx.file, ctx.id, `${where}.line`, "points at an if line; an if line is not a phrase target");
    }
    if (p.keep === true) {
      fail(ctx.file, ctx.id, `${where}.keep`, 'keep: true is no longer accepted; name the id to keep, e.g. "keep": "u4-1.3"');
    } else if (p.keep !== undefined && (typeof p.keep !== "string" || p.keep === "")) {
      fail(ctx.file, ctx.id, `${where}.keep`, 'keep must name the old id, e.g. "keep": "u4-1.3"');
    }
  });
}

function checkDrill(ctx, wordList) {
  const list = ctx.lesson.drill;
  if (!Array.isArray(list)) { fail(ctx.file, ctx.id, "drill", "must be an array of exercises"); return; }
  if (list.length === 0) fail(ctx.file, ctx.id, "drill", "needs at least one exercise");
  list.forEach((d, i) => {
    const where = `drill[${i}]`;
    if (!isObj(d)) { fail(ctx.file, ctx.id, where, "must be an object with a type"); return; }
    /* choosing what to say next belongs to the scene (owner, 11-30); the practice translates instead */
    if (d.type === "reply") {
      fail(ctx.file, ctx.id, `${where}.type`, '"reply" is gone: pick what you say next in the scene; use "english" (the Chinese of a line, three English lines)');
      return;
    }
    if (!DRILL_TYPES.has(d.type)) {
      /* a course may bring its own exercise type (ext.drills): the Chinese course's tone question */
      if (!ctx.zh || !ZH_DRILL_TYPES.has(d.type)) {
        fail(ctx.file, ctx.id, `${where}.type`, `"${d.type}" is not one of ${[...DRILL_TYPES].join(", ")}`);
        return;
      }
      if (d.type === "pair") {
        /* a tone pair: words that sound alike but for the tone, the phone says one, the learner picks it */
        const ws = Array.isArray(d.words) ? d.words : [];
        if (ws.length < 2 || ws.length > 4) fail(ctx.file, ctx.id, `${where}.words`, "a tone pair names two to four words");
        ws.forEach((w, j) => {
          const ww = `${where}.words[${j}]`;
          if (!isObj(w) || typeof w.zh !== "string" || !/^[\u4e00-\u9fff]$/.test(w.zh)) { fail(ctx.file, ctx.id, `${ww}.zh`, "one Han character"); return; }
          if (typeof w.py !== "string" || !w.py) { fail(ctx.file, ctx.id, `${ww}.py`, "needs its pinyin"); return; }
          if (checkPySyllables(ctx, `${ww}.py`, w.py).count !== 1) fail(ctx.file, ctx.id, `${ww}.py`, "one syllable");
          if (typeof w.en !== "string" || !w.en) fail(ctx.file, ctx.id, `${ww}.en`, "needs its English");
        });
        if (!ws.some((w) => isObj(w) && w.zh === d.say)) fail(ctx.file, ctx.id, `${where}.say`, "must be one of the pair's words");
        if (d.line !== undefined || d.word !== undefined) fail(ctx.file, ctx.id, where, "a tone pair names its own words, not a line or a word");
        return;
      }
      if (typeof d.char !== "string" || !/^[\u4e00-\u9fff]{1,2}$/.test(d.char)) {
        fail(ctx.file, ctx.id, `${where}.char`, 'a tone question needs a "char": one or two Han characters');
      }
      if (d.line !== undefined || d.word !== undefined) {
        fail(ctx.file, ctx.id, where, "a tone question names its own characters, not a line or a word");
      }
      return;
    }
    let lineOk = false;
    if (d.line !== undefined) {
      if (!Number.isInteger(d.line) || d.line < 0 || d.line >= ctx.lines.length) {
        fail(ctx.file, ctx.id, `${where}.line`, "must point at one of the lesson's lines");
      } else if (ctx.lineInfo[d.line] && ctx.lineInfo[d.line].scene) {
        fail(ctx.file, ctx.id, `${where}.line`, "points at a scene line; scene lines are not drill targets");
      } else if (ctx.lineInfo[d.line] && ctx.lineInfo[d.line].free) {
        fail(ctx.file, ctx.id, `${where}.line`, "points at a free line; free lines are not drill targets");
      } else if (ctx.lineInfo[d.line] && ctx.lineInfo[d.line].hasIf) {
        fail(ctx.file, ctx.id, `${where}.line`, "points at an if line; an if line is not a drill target");
      } else lineOk = true;
    } else if (d.type !== "listen") {
      fail(ctx.file, ctx.id, `${where}.line`, `a ${d.type} exercise needs a line`);
    }
    /* the build screen holds about seven tiles at 331 x 359 (src/drill.js buildFits: 7 words, 36 characters); a longer
       line is asked by its own phrase when that phrase fits, as drill.js does, else the drill cannot be finished.
       A zh course counts seg words instead: its profile's fits.words tiles */
    if (d.type === "order" && lineOk) {
      const line = ctx.lesson.lines[d.line] || {};
      const phrases = Array.isArray(ctx.lesson.phrases) ? ctx.lesson.phrases : [];
      if (ctx.zh || ctx.ja) {
        const max = ctx.fits.words;
        const tf = ctx.ja ? "ja" : "zh";
        const own = phrases.find((p) => isObj(p) && p.line === d.line && Array.isArray(p.seg) && !/…|\.\.\./.test(String(p[tf] || "")));
        const count = Array.isArray(line.seg) ? line.seg.length : 0;
        if (!(count > 0 && count <= max) && !(own && own.seg.length <= max)) {
          fail(ctx.file, ctx.id, where, `order is too long for the build screen at 331 x 359: at most ${max} tiles (or a phrase of that line that is): "${line[tf]}"`);
        }
      } else if (ctx.fr) {
        const fits = (t) => { const w = ctx.profile.words(t); return w.length <= ctx.fits.words && ctx.profile.join(w).length <= ctx.fits.chars; };
        const own = phrases.find((p) => isObj(p) && p.line === d.line && typeof p.fr === "string" && p.fr && !/…|\.\.\./.test(p.fr));
        if (!fits(line.fr) && !(own && fits(own.fr))) {
          fail(ctx.file, ctx.id, where, `order is too long for the build screen at 331 x 359: at most ${ctx.fits.words} words and ${ctx.fits.chars} characters (or a phrase of that line that is): "${line.fr}"`);
        }
      } else {
        const fits = (t) => { const w = String(t || "").trim().split(/\s+/); return w.length <= 7 && w.join(" ").length <= 36; };
        const own = phrases.find((p) => isObj(p) && p.line === d.line && typeof p.en === "string" && p.en && !/\.\.\./.test(p.en));
        if (!fits(line.en) && !(own && fits(own.en))) {
          fail(ctx.file, ctx.id, where, `order is too long for the build screen at 331 x 359: at most 7 words and 36 characters (or a phrase of that line that is): "${line.en}"`);
        }
      }
    }
    if (d.type === "fill" && lineOk && !ctx.lineInfo[d.line].hasGap) {
      fail(ctx.file, ctx.id, where, "fill needs a gap on its line");
    }
    /* Chinese -> English: the line and two other sentences of the lesson, with an English AND a Chinese of their
       own (drill.js's englishOptions drops a key whose sentence or meaning repeats one already offered), so the
       app really gets three keys with one right answer */
    if (d.type === "english" && lineOk) {
      const target = ctx.lesson.lines[d.line] || {};
      if (ctx.fr) {
        /* a "ui" course shows one gloss of the two, so both must differ from every other key */
        const tk = ctx.profile.textKey;
        const one = new Set([tk(target.fr)]), twoZh = new Set([tk(target.zh)]), twoEn = new Set([tk(target.en)]);
        let others = 0;
        ctx.lines.forEach((l, li) => {
          if (li === d.line || !isObj(l) || l.free !== undefined) return;
          if (typeof l.fr !== "string" || !l.fr || typeof l.zh !== "string" || !l.zh || typeof l.en !== "string" || !l.en) return;
          const k1 = tk(l.fr), kz = tk(l.zh), ke = tk(l.en);
          if (one.has(k1) || twoZh.has(kz) || twoEn.has(ke)) return;
          one.add(k1); twoZh.add(kz); twoEn.add(ke);
          others += 1;
        });
        if (others < 2) {
          fail(ctx.file, ctx.id, where, `english needs two other lines with a different French and a different zh and en gloss (this lesson has ${others})`);
        }
      } else {
        const tf = ctx.zh ? "zh" : "en", gf = ctx.zh ? "en" : "zh";
        const one = new Set([textKey(target[tf])]), two = new Set([textKey(target[gf])]);
        let others = 0;
        ctx.lines.forEach((l, li) => {
          if (li === d.line || !isObj(l) || l.free !== undefined) return;
          if (typeof l[tf] !== "string" || !l[tf] || typeof l[gf] !== "string" || !l[gf]) return;
          const k1 = textKey(l[tf]), k2 = textKey(l[gf]);
          if (one.has(k1) || two.has(k2)) return;
          one.add(k1); two.add(k2);
          others += 1;
        });
        if (others < 2) {
          fail(ctx.file, ctx.id, where, ctx.zh
            ? `english needs two other lines with a different Chinese and a different English (this lesson has ${others})`
            : `english needs two other lines with a different English and a different Chinese (this lesson has ${others})`);
        }
      }
    }
    if (d.word !== undefined) {
      const ww = `${where}.word`;
      if (typeof d.word !== "string" || d.word.trim() === "" || /\s/.test(d.word)) {
        fail(ctx.file, ctx.id, ww, "must be one word");
      } else if (ctx.zh || ctx.ja) {
        if (!wordList.has(d.word)) fail(ctx.file, ctx.id, ww, `"${d.word}" is not used in the lesson`);
      } else if (ctx.fr) {
        checkText(ctx, ww, d.word);
        const key = ctx.profile.norm(d.word);
        if (!key || !wordList.has(key)) fail(ctx.file, ctx.id, ww, `"${d.word}" is not used in the lesson`);
      } else {
        checkText(ctx, ww, d.word);
        const parts = words(d.word);
        if (!parts.length || !parts.every((p) => wordList.has(p))) fail(ctx.file, ctx.id, ww, `"${d.word}" is not used in the lesson`);
      }
    } else if (d.type === "listen") {
      fail(ctx.file, ctx.id, `${where}.word`, "a listen exercise needs a word from the lesson");
    }
  });
}

function checkTip(ctx) {
  const tip = ctx.lesson.tip;
  if (!isObj(tip)) { fail(ctx.file, ctx.id, "tip", "must be {zh, en, src}"); return; }
  checkText(ctx, "tip.zh", tip.zh, 0, ctx.zh || ctx.ja ? { glyphs: false } : undefined);
  checkText(ctx, "tip.en", tip.en);
  if (typeof tip.src !== "string") { fail(ctx.file, ctx.id, "tip.src", "must be an https link"); return; }
  let ok = false;
  try { const u = new URL(tip.src); ok = u.protocol === "https:" && u.hostname !== ""; } catch {}
  if (!ok) fail(ctx.file, ctx.id, "tip.src", `"${tip.src}" is not an https link`);
}

/* the warm-up before the scene (owner, 11-30: a beginner should not be dropped into the dialogue cold):
   3-6 of the lesson's key words or short phrases, each {en, zh}; every word of each must occur in the lesson.
   A zh course's item is {zh, py, en} with an optional `hook`, the sounds-like line. */
function checkTeach(ctx, extras) {
  const list = ctx.lesson.teach;
  if (!Array.isArray(list) || list.length < 3 || list.length > 6) { fail(ctx.file, ctx.id, "teach", "must be 3-6 items {en, zh}"); return; }
  const seen = new Set();
  list.forEach((it, i) => {
    const where = `teach[${i}]`;
    if (!isObj(it)) { fail(ctx.file, ctx.id, where, "must be {en, zh}"); return; }
    if (ctx.ja) {
      if (!checkTargetJa(ctx, `${where}.ja`, `${where}.ro`, it.ja, it, ctx.limits && ctx.limits.line)) return;
      checkGlossPair(ctx, where, it, true);
      checkHook(ctx, `${where}.hook`, it.hook);
      const key = String(it.ja).toLowerCase();
      if (seen.has(key)) fail(ctx.file, ctx.id, where, `"${it.ja}" is listed twice`);
      seen.add(key);
      return;
    }
    if (ctx.zh) {
      if (!checkTargetZh(ctx, `${where}.zh`, `${where}.py`, it.zh, it, "py", ctx.limits && ctx.limits.line)) return;
      if (!checkText(ctx, `${where}.en`, it.en, 20)) return;
      if (it.hook !== undefined) {
        if (typeof it.hook !== "string" || it.hook.trim() === "") fail(ctx.file, ctx.id, `${where}.hook`, "must be a non-empty string");
        else {
          if (ctx.limits && len(it.hook) > ctx.limits.hook) fail(ctx.file, ctx.id, `${where}.hook`, `${len(it.hook)} characters (at most ${ctx.limits.hook})`);
          if (/<\/script/i.test(it.hook)) fail(ctx.file, ctx.id, `${where}.hook`, 'must not contain "</script"');
        }
      }
      const key = String(it.zh).toLowerCase();
      if (seen.has(key)) fail(ctx.file, ctx.id, where, `"${it.zh}" is listed twice`);
      seen.add(key);
      return;
    }
    if (ctx.fr) {
      if (!checkTargetFr(ctx, `${where}.fr`, it.fr, 20)) return;
      checkGlossPair(ctx, where, it, true);
      checkHook(ctx, `${where}.hook`, it.hook);
      const key = ctx.profile.textKey(it.fr);
      if (seen.has(key)) fail(ctx.file, ctx.id, where, `"${it.fr}" is listed twice`);
      seen.add(key);
      for (const token of frWordsOf(ctx, it.fr)) {
        if (!ctx.lessonWords.has(token)) fail(ctx.file, ctx.id, where, `"${token}" does not occur in the lesson`);
      }
      return;
    }
    if (!checkText(ctx, `${where}.word`, it.en, 20) || !checkText(ctx, `${where}.zh`, it.zh, 12)) return;
    const key = it.en.toLowerCase();
    if (seen.has(key)) fail(ctx.file, ctx.id, where, `"${it.en}" is listed twice`);
    seen.add(key);
    for (const token of words(it.en)) {
      if (!ctx.lessonWords.has(token)) fail(ctx.file, ctx.id, where, `"${token}" does not occur in the lesson`);
      else if (!commonWord(token, extras)) fail(ctx.file, ctx.id, where, `"${token}" is outside the 5000 most common words and not in "extra"`);
    }
  });
}

function checkLesson(ctx, scenes, reportRows) {
  const lesson = ctx.lesson;
  ctx.lines = Array.isArray(lesson.lines) ? lesson.lines : [];
  ctx.lineInfo = [];
  ctx.earlierPicks = new Map();
  ctx.picksSeen = new Map();

  /* id and unit: the Chinese course's unit 0 is its pinyin first step, before the trip's units 1-6 */
  if (typeof lesson.id !== "string") fail(ctx.file, ctx.id, "id", 'must be a string like "u4-1"');
  else {
    const m = lesson.id.match(/^u([0-6])-([1-9]\d*)$/);
    if (!m) fail(ctx.file, ctx.id, "id", `"${lesson.id}" is not u<unit>-<n> with unit 0-6`);
    else if (Number(m[1]) !== lesson.unit) fail(ctx.file, ctx.id, "unit", `the id says unit ${m[1]} but "unit" is ${lesson.unit}`);
  }
  if (!Number.isInteger(lesson.unit) || lesson.unit < 0 || lesson.unit > 6) fail(ctx.file, ctx.id, "unit", "must be an integer 0-6");

  /* title */
  if (!isObj(lesson.title)) fail(ctx.file, ctx.id, "title", "must be {zh, en}");
  else {
    checkText(ctx, "title.zh", lesson.title.zh, 0, ctx.zh || ctx.ja ? { glyphs: false } : undefined);
    checkText(ctx, "title.en", lesson.title.en);
  }

  /* scene: the name must be a key of Scenes, with a draw function and an acts list */
  ctx.acts = new Set();
  ctx.actsValid = false;
  ctx.sceneName = lesson.scene;
  if (typeof lesson.scene !== "string" || lesson.scene === "") fail(ctx.file, ctx.id, "scene", "must be the name of a scene");
  else if (scenes) {
    const meta = Object.prototype.hasOwnProperty.call(scenes, lesson.scene) ? scenes[lesson.scene] : null;
    if (!meta || !isObj(meta)) fail(ctx.file, ctx.id, "scene", `"${lesson.scene}" is not a scene in src/scenes.js`);
    else {
      const info = sceneInfo(ctx.sceneName, meta);
      ctx.acts = info.acts;
      ctx.actsValid = info.actsValid;
      ctx.spots = info.spots;
    }
  }

  ctx.cast = checkCast(ctx);
  const extrasSet = checkExtra(ctx);

  /* lines */
  /* What four written lessons showed: a scene lesson runs to ~14 lines; 4 stays the floor, 20 a sanity ceiling. */
  if (!Array.isArray(lesson.lines)) fail(ctx.file, ctx.id, "lines", "must be an array of 4-20 lines");
  else {
    if (lesson.lines.length < 4 || lesson.lines.length > 20) fail(ctx.file, ctx.id, "lines", `${lesson.lines.length} lines (need 4-20)`);
    lesson.lines.forEach((_, i) => checkLine(ctx, i, extrasSet));
  }
  ctx.lines = ctx.lineInfo.length ? lesson.lines : [];
  checkAsides(ctx);

  checkPhrases(ctx, extrasSet);
  checkTeach(ctx, extrasSet);
  checkDrill(ctx, ctx.lessonWords);
  checkTip(ctx);

  /* the report row */
  if (ctx.zh || ctx.ja) {
    let longest = 0, hooks = 0;
    const field = ctx.ja ? "ja" : "zh";
    for (const line of ctx.lines) {
      if (!isObj(line) || typeof line[field] !== "string") continue;
      const n = ctx.ja ? len(jaClean(ctx, line[field])) : hanOf(line[field]).length;
      longest = Math.max(longest, n);
    }
    if (Array.isArray(lesson.teach)) {
      for (const it of lesson.teach) {
        if (!isObj(it)) continue;
        if (ctx.ja ? it.hook !== undefined : (typeof it.hook === "string" && it.hook)) hooks++;
      }
    }
    reportRows.push({ id: lesson.id, unit: lesson.unit, lines: ctx.lines.length, words: ctx.lessonWords.size, longest, hooks });
    return;
  }
  if (ctx.fr) {
    let longest = 0, hooks = 0;
    for (const line of ctx.lines) if (isObj(line) && typeof line.fr === "string") longest = Math.max(longest, len(line.fr));
    if (Array.isArray(lesson.teach)) for (const it of lesson.teach) if (isObj(it) && it.hook !== undefined && it.hook !== "") hooks++;
    reportRows.push({ id: lesson.id, unit: lesson.unit, lines: ctx.lines.length, words: ctx.lessonWords.size, longest, hooks });
    return;
  }
  let longest = 0;
  for (const line of ctx.lines) if (isObj(line) && typeof line.en === "string") longest = Math.max(longest, len(line.en));
  const outside = [...ctx.lessonWords].filter((w) => !TOP2000.has(w) && !SPLIT_FORMS.has(w) && !NUMBER_TOKEN.test(w)).sort();
  const usedExtra = [...extrasSet].filter((w) => ctx.lessonWords.has(w)).sort();
  reportRows.push({ id: lesson.id, unit: lesson.unit, lines: ctx.lines.length, words: ctx.lessonWords.size, outside, longest, extra: usedExtra });
}

/* ---- scenes: the table is read in the vm too, and each used scene is drawn there under one timeout ---- */
/* ES5, runs in the scenes context; only a JSON string crosses back into this realm */
const SCENE_META_SCRIPT = `(function () {
  if (typeof Scenes === "undefined" || Scenes === null || typeof Scenes !== "object") return JSON.stringify({ error: "no Scenes" });
  var names = Object.keys(Scenes), out = {};
  for (var i = 0; i < names.length; i++) {
    var name = names[i], sc = Scenes[name], draw = false, acts = null, actsValid = false, spots = false;
    try { draw = sc !== null && sc !== undefined && typeof sc.draw === "function"; } catch (e) { draw = false; }
    try { spots = sc !== null && sc !== undefined && typeof sc.spots === "function"; } catch (e) { spots = false; }
    try {
      if (sc !== null && sc !== undefined && typeof sc === "object" && Array.isArray(sc.acts)) {
        acts = []; actsValid = true;
        for (var j = 0; j < sc.acts.length; j++) {
          if (typeof sc.acts[j] !== "string") { actsValid = false; break; }
          acts.push(sc.acts[j]);
        }
        if (!actsValid) acts = null;
      }
    } catch (e) { acts = null; actsValid = false; }
    out[name] = { draw: draw, acts: acts, actsValid: actsValid, spots: spots };
  }
  /* the dishes a scene line may name: Scenes.dishes' keys */
  var dishes = [];
  try { if (Scenes.dishes && typeof Scenes.dishes === "object") dishes = Object.keys(Scenes.dishes).sort(); } catch (e) { dishes = []; }
  return JSON.stringify({ scenes: out, dishes: dishes });
})()`;

const sceneCache = new Map();
function sceneInfo(name, meta) {
  if (sceneCache.has(name)) return sceneCache.get(name);
  const info = { acts: new Set(), actsValid: false, spots: !!meta.spots };
  if (!meta.draw) fail("src/scenes.js", "-", `scene "${name}"`, "has no draw function");
  if (!meta.actsValid || !Array.isArray(meta.acts)) {
    fail("src/scenes.js", "-", `scene "${name}"`, "acts must be an array of strings");
  } else {
    info.actsValid = true;
    for (const a of meta.acts) info.acts.add(a);
  }
  sceneCache.set(name, info);
  return info;
}

/* The whole draw loop runs inside the scenes vm with a timeout: scene code never sees a host object (g and
   its Uint8Array are made in the context), an endless draw is cut off, and only a JSON string comes back.
   A replaced g.buf is read after the call, so it is checked too. The serve act is drawn once with each known
   dish and once with all of them, and its spots() must keep every dish inside the 160 x 96 picture. */
function checkDraw(vmCtx, name, sceneActs, talks, dishes) {
  const acts = [""];
  for (const a of sceneActs) if (typeof a === "string" && !acts.includes(a)) acts.push(a);
  const shows = !dishes || !dishes.length ? [[]] : dishes.map((d) => [d]).concat([dishes.slice()]);
  const job = JSON.stringify({ scene: name, times: [0, 1000], acts, talks, shows });
  const script = `(function (job) {
    var S = Scenes[job.scene], out = [];
    for (var ti = 0; ti < job.times.length; ti++) {
      var t = job.times[ti];
      for (var ai = 0; ai < job.acts.length; ai++) {
        var act = job.acts[ai];
        var showList = act === "serve" ? job.shows : [null];
        for (var qi = 0; qi < job.talks.length; qi++) {
          var talk = job.talks[qi];
          for (var si = 0; si < showList.length; si++) {
            var g = { W: 160, H: 96, buf: new Uint8Array(160 * 96) };
            try {
              S.draw(g, t, { talk: talk, act: act, show: showList[si] });
            } catch (e) {
              var m;
              try { m = e && e.message ? String(e.message) : String(e); } catch (e2) { m = "an error that cannot be printed"; }
              out.push([t, act, talk, m, 0, -1]);
              continue;
            }
            var buf = g.buf;
            if (!buf || typeof buf.length !== "number") {
              out.push([t, act, talk, "draw replaced g.buf", 0, -1]);
              continue;
            }
            var bad = 0, first = -1;
            for (var k = 0; k < buf.length; k++) {
              if (buf[k] > 3) { bad++; if (first < 0) first = k; }
            }
            out.push([t, act, talk, "", bad, first]);
          }
        }
      }
    }
    /* where the dishes sit: each spot is a rect inside the picture, or the app's targets would be nowhere */
    if (job.acts.indexOf("serve") >= 0) {
      if (typeof S.spots !== "function") {
        out.push([4000, "serve", null, "no spots(show, t): the app cannot place the dishes", 0, -1]);
      } else {
        for (var hi = 0; hi < job.shows.length; hi++) {
          var show = job.shows[hi], rects;
          try { rects = S.spots(show, 4000); }
          catch (e) {
            var em;
            try { em = e && e.message ? String(e.message) : String(e); } catch (e2) { em = "an error that cannot be printed"; }
            out.push([4000, "serve", null, "spots threw: " + em, 0, -1]);
            continue;
          }
          if (!rects || typeof rects.length !== "number") { out.push([4000, "serve", null, "spots did not return a list", 0, -1]); continue; }
          for (var ri = 0; ri < rects.length; ri++) {
            var r = rects[ri], why = "";
            if (!r || typeof r.x !== "number" || typeof r.y !== "number" || typeof r.w !== "number" || typeof r.h !== "number") why = "is not a rect";
            else if (r.w <= 0 || r.h <= 0) why = "is empty";
            else if (r.x < 0 || r.y < 0 || r.x + r.w > 160 || r.y + r.h > 96) why = "is outside the 160 x 96 picture";
            if (why) {
              var shown;
              try { shown = JSON.stringify(r); } catch (e) { shown = String(r); }
              out.push([4000, "serve", null, "spots(" + JSON.stringify(show) + ")[" + ri + "] " + why + ": " + shown, 0, -1]);
              break;
            }
          }
        }
      }
    }
    return JSON.stringify(out);
  })(${job})`;

  let rows;
  try {
    rows = JSON.parse(vm.runInContext(script, vmCtx, { filename: "src/scenes.js", timeout: 2000 }));
  } catch (e) {
    const timedOut = e && (e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT" || /timed out/i.test(String(e.message || e)));
    const msg = timedOut ? "draw took longer than 2 s" : "draw check failed: " + (e && e.message ? e.message : e);
    fail("src/scenes.js", "-", `scene "${name}"`, msg);
    return;
  }
  if (!Array.isArray(rows)) { fail("src/scenes.js", "-", `scene "${name}"`, "draw check returned no result"); return; }
  const seen = new Set();
  for (const row of rows) {
    const t = row[0], act = row[1], error = row[3], bad = row[4], first = row[5];
    let msg = "";
    if (error) msg = `act "${act}" at t=${t}: throws (${error})`;
    else if (bad > 0) msg = `act "${act}" at t=${t}: ${bad} bytes outside 0-3 (first at ${first})`;
    if (msg && !seen.has(msg)) { seen.add(msg); fail("src/scenes.js", "-", `scene "${name}"`, msg); }
  }
}

/* ---- the cover: a 160 x 160 PNG in the four tones, fully opaque ---- */
function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(raw, w, h, bpp) {
  const stride = w * bpp, out = Buffer.alloc(stride * h);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    if (pos + 1 + stride > raw.length) throw new Error("the image data is shorter than its size says");
    const filter = raw[pos++], row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[row + x - bpp] : 0;
      const b = y > 0 ? out[row - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[row - stride + x - bpp] : 0;
      const v = raw[pos++];
      let val;
      if (filter === 0) val = v;
      else if (filter === 1) val = v + a;
      else if (filter === 2) val = v + b;
      else if (filter === 3) val = v + ((a + b) >> 1);
      else if (filter === 4) val = v + paeth(a, b, c);
      else throw new Error(`unknown filter ${filter} on row ${y}`);
      out[row + x] = val & 255;
    }
  }
  return out;
}

function checkCover(appDir) {
  const rel = "course/cover.png";
  const file = join(appDir, rel);
  if (!existsSync(file)) return;
  const buf = readFileSync(file);
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  if (buf.length < 8 || SIG.some((b, i) => buf[i] !== b)) { fail(rel, "-", "cover", "not a PNG"); return; }
  let off = 8, ihdr = null, idat = [], ended = false, trns = false;
  while (off + 8 <= buf.length) {
    const size = buf.readUInt32BE(off), type = buf.toString("latin1", off + 4, off + 8);
    if (off + 12 + size > buf.length) { fail(rel, "-", "cover", "the file ends inside a chunk"); return; }
    const data = buf.subarray(off + 8, off + 8 + size);
    if (type === "IHDR") ihdr = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "tRNS") trns = true;
    else if (type === "IEND") { ended = true; break; }
    off += 12 + size;
  }
  if (!ihdr || ihdr.length < 13) { fail(rel, "-", "cover", "no IHDR chunk"); return; }
  if (!ended) { fail(rel, "-", "cover", "no IEND chunk"); return; }
  const w = ihdr.readUInt32BE(0), h = ihdr.readUInt32BE(4), depth = ihdr[8], color = ihdr[9], interlace = ihdr[12];
  /* every header problem at once, then stop before decoding */
  const header = [];
  if (w !== 160 || h !== 160) header.push(`${w} x ${h} (need 160 x 160)`);
  if (depth !== 8) header.push(`${depth}-bit channels (need 8)`);
  if (color !== 2 && color !== 6) header.push(`PNG colour type ${color} (need 2 RGB or 6 RGBA)`);
  if (interlace !== 0) header.push("interlaced PNG (need none)");
  if (trns) header.push("a tRNS chunk makes pixels transparent; the cover must be opaque");
  if (header.length) { for (const msg of header) fail(rel, "-", "cover", msg); return; }
  const bpp = color === 6 ? 4 : 3;
  let px;
  try { px = decodePng(inflateSync(Buffer.concat(idat)), w, h, bpp); } catch (e) { fail(rel, "-", "cover", e.message); return; }
  let bad = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * bpp;
    const rgb = `${px[o]},${px[o + 1]},${px[o + 2]}`;
    if ((bpp === 4 && px[o + 3] !== 255) || !TONES.has(rgb)) bad++;
  }
  if (bad) fail(rel, "-", "cover", `${bad} pixels are not one of the four tones (fully opaque)`);
}

/* ---- phrase ids: "<lesson id>.<n>", remembered forever in course/ids.json (and seeded from course-data) ----
   The ledger records the phrase's own sentence: the target's field (en, zh, fr or ja). */
function loadIds(appDir, field) {
  const rel = "course/ids.json";
  const file = join(appDir, rel);
  const ids = {};
  if (existsSync(file)) {
    let parsed, bad = false;
    try { parsed = JSON.parse(readFileSync(file, "utf8")); } catch (e) { fail(rel, "-", "ids", "is not valid JSON: " + e.message); return null; }
    if (!isObj(parsed)) { fail(rel, "-", "ids", "must be an object of id -> the phrase's text"); return null; }
    for (const id of Object.keys(parsed)) {
      if (typeof parsed[id] !== "string") { fail(rel, "-", "ids", `"${id}" must map to the phrase's text`); bad = true; }
      else ids[id] = parsed[id];
    }
    if (bad) return null;
  }
  /* A missing ledger must not reset every id: an existing course-data still records each phrase's id + text. */
  const dataFile = join(appDir, "src", "course-data.js");
  if (existsSync(dataFile)) {
    const text = readFileSync(dataFile, "utf8");
    const m = text.match(/var\s+COURSE\s*=\s*([\s\S]*);\s*$/);
    let course = null;
    if (m) { try { course = JSON.parse(m[1].trim()); } catch {} }
    if (!isObj(course) || !Array.isArray(course.lessons)) {
      fail("src/course-data.js", "-", "ids", "cannot read the phrase ids from it");
    } else {
      for (const lesson of course.lessons) {
        if (!isObj(lesson) || !Array.isArray(lesson.phrases)) continue;
        for (const p of lesson.phrases) {
          /* the ledger wins on a conflict; course-data only fills the gaps */
          if (isObj(p) && typeof p.id === "string" && typeof p[field] === "string" && ids[p.id] === undefined) ids[p.id] = p[field];
        }
      }
    }
  }
  return ids;
}

/* the n in an id of this lesson, or null */
function idNumber(id, lessonId) {
  const prefix = lessonId + ".";
  if (!id.startsWith(prefix)) return null;
  const n = Number(id.slice(prefix.length));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/* a fresh number: one above the highest ever recorded for this lesson, never reusing one */
function nextId(lesson, ids) {
  let max = 0;
  for (const id of Object.keys(ids)) {
    const n = idNumber(id, lesson.id);
    if (n !== null && n > max) max = n;
  }
  let id;
  do { max += 1; id = `${lesson.id}.${max}`; } while (ids[id] !== undefined);
  return id;
}

/* Ids follow the words, not the slot: a moved phrase keeps its recorded id; an edited one must name the id it
   keeps with "keep": "<old id>"; anything else gets the next number this lesson ever had. A phrase's words are its
   target text (en, zh, fr or ja). */
function assignIds(lesson, ids, field) {
  if (!Array.isArray(lesson.phrases)) return [];
  const out = [], claimed = new Map();
  const ledgerIds = Object.keys(ids).filter((id) => idNumber(id, lesson.id) !== null)
    .sort((a, b) => idNumber(a, lesson.id) - idNumber(b, lesson.id));
  lesson.phrases.forEach((p, i) => {
    if (!isObj(p)) { out.push(p); return; }
    const where = `phrases[${i}]`;
    const en = p[field];
    if (p.keep === true) {
      fail(lesson.__file, lesson.id, where, 'keep: true is no longer accepted; name the id to keep, e.g. "keep": "u4-1.3"');
    } else if (p.keep !== undefined && (typeof p.keep !== "string" || p.keep === "")) {
      fail(lesson.__file, lesson.id, where, 'keep must name the old id, e.g. "keep": "u4-1.3"');
    }
    let id;
    /* the recorded id with the same words wins, even when the phrase moved */
    const match = ledgerIds.find((k) => ids[k] === en && !claimed.has(k));
    if (match !== undefined) {
      id = match;
    } else if (typeof p.keep === "string" && p.keep !== "") {
      if (!ledgerIds.includes(p.keep)) {
        fail(lesson.__file, lesson.id, where, `keep names ${p.keep}, which is not recorded for this lesson`);
        id = nextId(lesson, ids);
        ids[id] = en;
      } else {
        id = p.keep;
        ids[id] = en;   /* the id stays; its recorded text follows the edit */
      }
    } else {
      id = nextId(lesson, ids);
      ids[id] = en;
    }
    if (typeof en === "string") {
      if (claimed.has(id)) fail(lesson.__file, lesson.id, where, `id ${id} is also claimed by phrases[${claimed.get(id)}]`);
      else claimed.set(id, i);
    }
    const copy = {};
    for (const k of Object.keys(p).sort()) if (k !== "keep") copy[k] = p[k];
    copy.id = id;
    out.push(copy);
  });
  return out;
}

/* ---- output ---- */
function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v !== null && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortDeep(v[k]);
    return out;
  }
  return v;
}

function buildCourse(lessons, header) {
  const ordered = [...lessons].sort((a, b) => {
    if (a.unit !== b.unit) return a.unit - b.unit;
    const na = Number((a.id.match(/-(\d+)$/) || [])[1] || 0), nb = Number((b.id.match(/-(\d+)$/) || [])[1] || 0);
    return na !== nb ? na - nb : String(a.id).localeCompare(String(b.id));
  });
  const units = [];
  for (const lesson of ordered) {
    let unit = units[units.length - 1];
    if (!unit || unit.unit !== lesson.unit) { unit = { unit: lesson.unit, lessons: [] }; units.push(unit); }
    unit.lessons.push(lesson.id);
  }
  const out = { units, lessons: ordered.map((l) => { const c = { ...l }; delete c.__file; return c; }) };
  if (/<\/script/i.test(JSON.stringify(out))) return null;
  /* one line, so a diff of the generated file is a diff of the course, not of its indentation */
  return header + "var COURSE = " + JSON.stringify(sortDeep(out)) + ";\n";
}

function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}`;
  try { writeFileSync(tmp, text); renameSync(tmp, file); }
  catch (e) { try { unlinkSync(tmp); } catch {} throw e; }
}

function printReport(rows, target) {
  /* course order: unit, then the number in the id */
  const ordered = [...rows].sort((a, b) => (a.unit - b.unit) || String(a.id).localeCompare(String(b.id), "en", { numeric: true }));
  const cols = target === "zh" || target === "fr" || target === "ja" ? [
    ["lesson", (r) => r.id],
    ["lines", (r) => String(r.lines)],
    ["words", (r) => String(r.words)],
    ["longest", (r) => String(r.longest)],
    ["hooks", (r) => String(r.hooks)],
  ] : [
    ["lesson", (r) => r.id],
    ["lines", (r) => String(r.lines)],
    ["words", (r) => String(r.words)],
    ["outside 2000", (r) => r.outside.join(", ") || "-"],
    ["longest", (r) => String(r.longest)],
    ["extra", (r) => r.extra.join(", ") || "-"],
  ];
  const width = cols.map(([head], ci) => Math.max(head.length, ...ordered.map((r) => cols[ci][1](r).length), 0));
  const row = (cells) => cells.map((c, ci) => c.padEnd(width[ci])).join("  ").trimEnd();
  console.log(row(cols.map(([head]) => head)));
  console.log(row(width.map((w) => "-".repeat(w))));
  for (const r of ordered) console.log(row(cols.map(([, get]) => get(r))));
}

/* A profile's limits, fits and word rules come from sdk/lo-course.js itself (it needs lo-learn first), read in a
   vm: the numbers and the splitter are not copied here. Functions stay in the vm's realm, callable from the tool. */
function loadProfile(name) {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const lib of ["lo-learn.js", "lo-course.js"]) {
    const file = join(ROOT, "sdk", lib);
    if (!existsSync(file)) throw new Error(`sdk/${lib} is missing`);
    vm.runInContext(readFileSync(file, "utf8"), ctx, { filename: "sdk/" + lib, timeout: 2000 });
  }
  const profile = vm.runInContext(
    `(function () { var p = LoCourse.profiles.${name}; return { limits: p.limits, fits: p.fits, words: p.words,
      clean: p.clean, norm: p.norm, textKey: p.textKey, join: p.join, wordChar: p.wordChar,
      isWord: p.isWord, wordOk: p.wordOk, say: p.say }; })()`,
    ctx, { timeout: 2000 });
  if (!isObj(profile) || !isObj(profile.limits) || !isObj(profile.fits) || typeof profile.words !== "function") {
    throw new Error(`profiles.${name} has no limits, fits or words`);
  }
  return profile;
}
function loadZhProfile() { return loadProfile("zh"); }

/* tools/data/zh-readings.json: a character's readings, space-separated in one long string per character */
function loadReadings() {
  const rel = "tools/data/zh-readings.json";
  const file = join(ROOT, rel);
  if (!existsSync(file)) {
    fail(rel, "-", "readings", "is missing (run tools/gen-zh-readings.mjs <path to Unihan_Readings.txt>)");
    return null;
  }
  let parsed;
  try { parsed = JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { fail(rel, "-", "readings", "is not valid JSON: " + e.message); return null; }
  if (!isObj(parsed)) { fail(rel, "-", "readings", "must be an object of character -> readings"); return null; }
  const out = new Map();
  for (const ch of Object.keys(parsed)) {
    if (typeof parsed[ch] !== "string") { fail(rel, "-", "readings", `"${ch}" must map to its readings as one string`); continue; }
    out.set(ch, parsed[ch].split(/\s+/).filter(Boolean));
  }
  return out;
}

/* ---- main ---- */
function main(argv) {
  const check = argv.includes("--check");
  const dirs = argv.filter((a) => !a.startsWith("--"));
  const unknown = argv.filter((a) => a.startsWith("--") && a !== "--check");
  if (unknown.length || dirs.length !== 1) {
    console.error("usage: node tools/learn-course.mjs <appDir> [--check]");
    return 2;
  }
  const appDir = dirs[0];
  if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
    console.error(`${appDir}: -: app: not a directory`);
    return 1;
  }
  const courseDir = join(appDir, "course");
  if (!existsSync(courseDir) || !statSync(courseDir).isDirectory()) {
    console.error("course: -: course: no course/ folder");
    return 1;
  }

  /* course/course.json names the language; without it the course is English */
  let target = "en", pair = false;
  const metaFile = join(courseDir, "course.json");
  if (existsSync(metaFile)) {
    let meta;
    try { meta = JSON.parse(readFileSync(metaFile, "utf8")); }
    catch (e) { fail("course/course.json", "-", "json", e.message); }
    if (meta !== undefined) {
      if (!isObj(meta)) fail("course/course.json", "-", "course", 'must be an object like {"target": "zh"}');
      else if (meta.target === undefined) fail("course/course.json", "-", "target", 'must be "en", "zh", "fr" or "ja"');
      else if (meta.target !== "en" && meta.target !== "zh" && meta.target !== "fr" && meta.target !== "ja") fail("course/course.json", "-", "target", `"${meta.target}" is not a language this tool knows (en, zh, fr, ja)`);
      else {
        target = meta.target;
        pair = glossOfMeta(meta, target);
        /* a fr course has two audiences in its glosses: it must say so */
        if (target === "fr" && pair === false) fail("course/course.json", "-", "gloss", 'a fr course needs "gloss": "ui"');
          if (target === "ja" && pair === false) fail("course/course.json", "-", "gloss", 'the ja course needs "gloss": "ui"');
      }
    }
  }
  const zh = target === "zh", fr = target === "fr", ja = target === "ja";
  let profile = null, readings = null;
  if (zh) {
    try { profile = loadProfile("zh"); }
    catch (e) { fail("sdk/lo-course.js", "-", "profiles.zh", e && e.message ? e.message : String(e)); }
    readings = loadReadings();
    /* without the profile or the reading table a zh course cannot be checked at all */
    if (!profile || !readings) {
      for (const e of errors) console.error(e);
      return 1;
    }
  } else if (fr) {
    try { profile = loadProfile("fr"); }
    catch (e) { fail("sdk/lo-course.js", "-", "profiles.fr", e && e.message ? e.message : String(e)); }
    if (!profile) {
      for (const e of errors) console.error(e);
      return 1;
    }
  } else if (ja) {
    try { profile = loadProfile("ja"); }
    catch (e) { fail("sdk/lo-course.js", "-", "profiles.ja", e && e.message ? e.message : String(e)); }
    if (!profile) {
      for (const e of errors) console.error(e);
      return 1;
    }
  }

  /* every lesson file except ids.json (the id ledger) and course.json (the course's own name) */
  const files = readdirSync(courseDir).filter((f) => f.endsWith(".json") && f !== "ids.json" && f !== "course.json")
    .filter((f) => { try { return statSync(join(courseDir, f)).isFile(); } catch { return false; } }).sort();
  const lessons = [];
  const seenIds = new Map();
  for (const file of files) {
    const rel = `course/${file}`;
    let lesson;
    try { lesson = JSON.parse(readFileSync(join(courseDir, file), "utf8")); }
    catch (e) { fail(rel, "-", "json", e.message); continue; }
    if (!isObj(lesson)) { fail(rel, "-", "lesson", "must be a JSON object"); continue; }
    lesson.__file = rel;
    const id = typeof lesson.id === "string" ? lesson.id : "-";
    if (seenIds.has(lesson.id)) fail(rel, id, "id", `"${lesson.id}" is already used by ${seenIds.get(lesson.id)}`);
    else if (typeof lesson.id === "string") seenIds.set(lesson.id, rel);
    lessons.push(lesson);
  }
  if (!files.length) fail("course", "-", "course", "no lesson JSON files");

  /* scenes.js runs in a vm; it is ES5 and sets a global Scenes */
  const scenesRel = "src/scenes.js";
  let sceneCtx = null, scenes = null, dishes = [];
  if (!existsSync(join(appDir, scenesRel))) fail(scenesRel, "-", "scene", "file is missing");
  else {
    sceneCtx = vm.createContext({});
    try {
      /* a course's scenes are drawn with the shared pens (sdk/lo-course.js LoCourse.art, which needs lo-learn) */
      const sdk = join(ROOT, "sdk");
      for (const lib of ["lo-learn.js", "lo-course.js"]) {
        const file = join(sdk, lib);
        if (existsSync(file)) vm.runInContext(readFileSync(file, "utf8"), sceneCtx, { filename: "sdk/" + lib, timeout: 2000 });
      }
      vm.runInContext(readFileSync(join(appDir, scenesRel), "utf8"), sceneCtx, { filename: scenesRel, timeout: 2000 });
      /* each unit may keep its scenes in src/scenes-u<N>.js, run after scenes.js in name order (index.html loads them the same way) */
      for (const f of readdirSync(join(appDir, "src")).filter((n) => /^scenes-u\d+\.js$/.test(n)).sort()) {
        vm.runInContext(readFileSync(join(appDir, "src", f), "utf8"), sceneCtx, { filename: "src/" + f, timeout: 2000 });
      }
      const meta = JSON.parse(vm.runInContext(SCENE_META_SCRIPT, sceneCtx, { filename: scenesRel, timeout: 2000 }));
      if (isObj(meta) && isObj(meta.scenes)) { scenes = meta.scenes; dishes = Array.isArray(meta.dishes) ? meta.dishes : []; }
      else fail(scenesRel, "-", "scene", "does not define a Scenes object");
    } catch (e) {
      const timedOut = e && (e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT" || /timed out/i.test(String(e.message || e)));
      fail(scenesRel, "-", "scene", timedOut ? "reading Scenes took longer than 2 s" : "does not run: " + (e && e.message ? e.message : e));
    }
  }

  const ids = loadIds(appDir, target);
  const reportRows = [];
  for (const lesson of lessons) {
    const ctx = {
      file: lesson.__file, id: typeof lesson.id === "string" ? lesson.id : "-", lesson,
      cast: new Set(["you"]), acts: new Set(), actsValid: false, spots: false, sceneName: lesson.scene,
      lessonWords: new Set(), lines: [], lineInfo: [], dishes: new Set(dishes),
      pickKeys: producedPicks(lessons, lesson, target),
      zh, fr, ja, glossPair: pair === true,
      profile, limits: profile && profile.limits, fits: profile && profile.fits, readings,
    };
    checkLesson(ctx, scenes, reportRows);
  }
  /* each scene that a lesson used is drawn in the vm at both times, every act and each talk id */
  if (scenes && sceneCtx) {
    const used = new Set(lessons.map((l) => l.scene).filter((s) => typeof s === "string"));
    const talksByScene = new Map();
    for (const lesson of lessons) {
      if (typeof lesson.scene !== "string") continue;
      const set = talksByScene.get(lesson.scene) || new Set(["you"]);
      if (isObj(lesson.cast)) for (const who of Object.keys(lesson.cast)) set.add(who);
      talksByScene.set(lesson.scene, set);
    }
    for (const name of [...used].sort()) {
      const meta = scenes[name];
      if (!meta || !meta.draw) continue;
      const talks = [null, ...[...(talksByScene.get(name) || new Set(["you"]))].sort()];
      checkDraw(sceneCtx, name, Array.isArray(meta.acts) ? meta.acts : [], talks, dishes);
    }
  }
  checkCover(appDir);

  /* ids are only handed out when everything else is sound; a failed run never grows the ledger */
  if (!errors.length && ids) {
    for (const lesson of lessons) {
      const out = assignIds(lesson, ids, target);
      if (Array.isArray(lesson.phrases)) lesson.phrases = out;
    }
  }

  if (errors.length) {
    for (const w of warnings) console.error(w);
    for (const e of errors) console.error(e);
    return 1;
  }
  for (const w of warnings) console.error(w);

  const code = buildCourse(lessons, zh ? COURSE_HEADER_ZH : fr ? COURSE_HEADER_FR : ja ? COURSE_HEADER_JA : COURSE_HEADER);
  if (code === null) {
    console.error("course: -: output: a text contains \"</script\"");
    return 1;
  }
  /* the ledger as it would be written now; --check compares it too */
  const idsFile = join(courseDir, "ids.json");
  const idsText = JSON.stringify(sortDeep(ids), null, 2) + "\n";
  const idsOld = existsSync(idsFile) ? readFileSync(idsFile, "utf8") : null;

  if (check) {
    printReport(reportRows, target);
    let stale = false;
    const dataFile = join(appDir, "src", "course-data.js");
    if (!existsSync(dataFile)) { console.error("check: src/course-data.js does not exist (run the tool)"); stale = true; }
    else if (readFileSync(dataFile, "utf8") !== code) { console.error("check: src/course-data.js is out of date (run the tool)"); stale = true; }
    if (idsOld !== idsText) { console.error("check: course/ids.json is out of date (run the tool)"); stale = true; }
    if (stale) return 1;
    console.log("check: src/course-data.js is up to date");
    return 0;
  }

  /* write the ledger first, then the course; both through a temp name so a failure leaves no half file */
  let idsWritten = false;
  try {
    if (idsOld !== idsText) { writeAtomic(idsFile, idsText); idsWritten = true; }
    writeAtomic(join(appDir, "src", "course-data.js"), code);
  } catch (e) {
    console.error(`course: -: write: ${e.message}`);
    return 1;
  }
  printReport(reportRows, target);
  console.log(`wrote src/course-data.js${idsWritten ? " and course/ids.json" : ""}`);
  return 0;
}

/* the gloss-pair checks, for tests and for a target's own checks; `errors` is the list they write to */
export { checkGlossPair, checkHook, glossOfMeta, errors };

/* run as a command, not when a test imports the checks. process.exit would drop a long error list still in the
   stdout/stderr pipe */
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
