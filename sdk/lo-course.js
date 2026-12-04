/* lo-course.js 0.5.0: the scene-course player for Lo-PDA learning apps. MIT License. See docs/design/lo-course.md.
 *
 * Nine parts, one file. The first seven take a course's lesson data in and give plain models out, so the same
 * lesson plays the same way in a test and on the phone; art draws a scene's pictures, and app is the whole phone
 * app around them (canvas, title, path, screens, save).
 *
 *   LoCourse.play   one lesson's dialogue: lines, questions, branches, free pads and menus, the serve moment
 *   LoCourse.drill  the exercises around a lesson's dialogue, registered with LoLearn.ex
 *   LoCourse.warm   the warm-up before a scene: teaching cards, then one match board
 *   LoCourse.parts  the card shown between the parts of a lesson
 *   LoCourse.map    the course's map: units, stops, the first unfinished one, a unit's notebook
 *   LoCourse.save   the save document's reader (v1)
 *   LoCourse.quiz   a unit's quiz: ten questions drawn from its lessons' phrases
 *   LoCourse.art    the pens of a code-drawn scene: pen, person, arms, steam, stars, ellipse, the serve layout
 *   LoCourse.app    the flow and the screens of one course: LoCourse.app({course, trip, words, scenes, cover,
 *                   profile, ext, key, testHook})
 *
 * It needs LoLearn (sdk/lo-learn.js) loaded first: the drill registers its exercise types with LoLearn.ex, and
 * every shuffle is LoLearn.ex.rng / LoLearn.ex.shuffle. app also needs lo-learn's views and lo-title's font block.
 *
 * The profile: a course is written in two languages, the one learned (the target) and the one explaining it (the
 * gloss). English travel is target "en", gloss "zh", so a lesson's line is {en, zh} and so is its phrase. A course
 * whose target is written in Han characters adds a third line under the two, the reading (pinyin):
 * LoCourse.profiles.zh is target "zh", gloss "en", reading "py", so a line of the Chinese course is {zh, py, en}.
 * A French course adds profiles.fr (0.4.0): target "fr", gloss "ui" (both glosses, the reader's own one shown), no
 * reading, so a line is {fr, zh, en}. Its words keep an apostrophe and a hyphen inside (s'il, l'addition,
 * Excusez-moi, steak-frites) and a mark alone sticks to the word it belongs to ("C'est loin ?" -> "C'est", "loin ?");
 * accents are kept, so où and ou are different words.
 * LoCourse.profiles.ja (0.5.0) is the Japanese one: target "ja", gloss "ui", reading "ro" (Hepburn romaji), its words from
 * the course's own seg [ja, ro] pairs. profiles.zh and profiles.ja are both made by LoCourse.segProfile(opts), the factory a segmented course
 * uses; profiles.en is the plain English profile.
 * The profile says where those texts live in the data and how the target language is cut, compared and joined:
 *
 *   target, gloss    the field names, e.g. "en" / "zh"; gloss "ui" means both, shown in the UI language (0.3.0)
 *   reading          the field the reading lives in ("py" for a Han course, "" for one without: no reading is drawn)
 *   words(text, src) the words of a target sentence; src is the line or phrase the text came from, whose `seg`
 *                    (the course's own segmentation) gives both the words and their readings
 *   readingOf(word, src) the reading of that word in src's `seg`, else ""
 *   clean(word)      the word without the marks around it
 *   norm(word)       a word cut to what two words are compared by
 *   textKey(text)    a whole text cut to what two texts are compared by
 *   join(tokens)     tiles back into one sentence
 *   wordChar         the characters a word is made of, for a word boundary RegExp ("" for a script with no word
 *                    boundaries: a gap is then found by plain indexOf)
 *   isWord(w)        true for a word that may be a fill's gap
 *   wordOk(w)        true for a word the drill may offer as a tile: no single letters, no numbers
 *   fits             what a build screen and a gloss line hold: {words, chars, gloss}; a "ui" profile may give
 *                    glossBy {zh, en} instead of one gloss number (see "A course for two audiences" below)
 *   limits           what a key, a reading, a hook and a dialogue line hold, for the course's own checker:
 *                    {option, optionPy, hook, line}; profiles.en has {}
 *   say              the language the phone's voice reads the target in
 *   first(text, src) the first word of an already lowercased target text (src's first `seg` word for a Han course)
 *
 *   LoCourse.setup({profile: LoCourse.profiles.en, ext: {pickKey: fn, pickValue: fn}});  // the default: profiles.en and {}
 *   var played = LoCourse.play.start(lesson, picks, seed);
 *
 * LoCourse.profiles.en, zh, fr and ja are the profiles; a course in another language adds its own (segProfile
 * makes a segmented one).
 * `ext` is what one course has that this library must not know:
 *
 *   pickKey(line)             the notebook key a free menu line writes under ("" when the line is not its own),
 *                             with the target text's first word as the fallback
 *   pickValue(line, opt, val) the value a free option stores: the library works it out as the label (a tip), the
 *                             item (a dish) or "", and hands it over; the course may change it (English travel's
 *                             "water" menu row stores "water" although it has no item)
 *   drills                    exercise types the course brings itself, {name: {make(ctx, item), check?(ex, i)}}:
 *                             a lesson's drill list may then ask {type: "tone", ...}, and build makes it through the
 *                             kit's own registry (scored), so a run counts it with the six built-in types, and a
 *                             missed one is asked again at the end (again hands the same item back to make); an
 *                             unknown type is still skipped (see Drill.build)
 *
 * The course data's third line (0.2.0): a line, phrase, option, wrong sentence or teach item may carry `py` (the
 * whole sentence's reading) and `seg` (its words in order, each [text, reading]; punctuation left out); a teach
 * item may carry `hook`, a mnemonic in the reader's own letters ("knee how"). Every object this library hands
 * back then carries what the data has: play.current's `py` and `line.py`, its choices' `py` and — after a
 * mistake — the hint's `hintPy`; a drill's `py` for a target shown big, `options[i].py` when the options are
 * target texts (a heard word's keys too), `tilesPy` for its order and fill tiles (the no-voice fill from a
 * listening question included), and `join: ""` for an order question whose tiles join with no space; a warm
 * card's `py` and `hook`; Drill.phraseText's `py`; and the phrasebook's own pinyin row, which app draws under
 * each phrase that has one. A profile with no `reading` (profiles.en) adds none of them, so an English course's
 * objects and screens stay exactly what they were.
 *
 * A course for two audiences (0.3.0): a profile may say `gloss: "ui"`. Its lines (and phrases, options, wrong
 * sentences, oops lines, reactions and teach items) then carry both glosses, `zh` and `en`, and the reader sees the
 * one of the UI language: setup({profile, ext, lang}) resolves the profile to a shallow copy with `gloss` set to
 * lang ("en", else "zh") and, when the profile's fits has `glossBy` ({zh: 12, en: 40}), `fits.gloss` taken from
 * it. Every module goes on reading P.gloss, so nothing else knows; LoCourse.profile() returns the resolved copy,
 * and app passes its own UI language (PAD.lang "en", else "zh"). A profile without "ui" is used as given (the same
 * object). A teach item's `hook` may then be a pair too, {zh: "阿里嘎多", en: "ah-ree-GAH-toh"}: the card takes
 * the one in the gloss language (a missing or empty one: no hook line); a string hook works as before.
 *
 * app reads a few more hooks for what belongs to one course alone (its prices, bill, receipt and dish names); see
 * its section below. When one is missing the app still works: no receipt, no money line, a plain item label.
 *
 * ES5 on purpose: the file is pasted into an app's script tag with no module loader, like lo-learn and lo-title.
 */
var LoCourse = (function () {
  var VERSION = "0.5.0";
  /* a cutscene's beat: the picture alone, about this long (a tap goes on sooner) */
  var CUT_MS = 2000;

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  /* a text with {name} filled from vars, for the cards and the path's labels */
  function fmt(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) {
      return vars && has(vars, k) ? String(vars[k]) : "";
    });
  }

  /* ---------- the language profile ---------- */

  /* the target text's words: English is split on whitespace */
  function enWords(text) {
    return String(text === undefined || text === null ? "" : text).split(/\s+/).filter(Boolean);
  }
  /* a word without the punctuation around it */
  function enClean(word) {
    return String(word === undefined || word === null ? "" : word)
      .replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "");
  }
  /* a word cut to what two words are compared by: no marks, no case, straight quotes */
  function enNorm(word) { return enClean(word).toLowerCase().replace(/[’‘]/g, "'"); }
  /* a text's key: Chinese has no case and no word shape, so it is only trimmed and folded */
  function enTextKey(text) {
    return String(text === undefined || text === null ? "" : text).replace(/\s+/g, " ").trim().toLowerCase();
  }

  /* the English course's profile: target "en", gloss "zh", the behaviour this library was born with. Joining two
     words with a space is what an order question builds, so it gets no `join` marker; it has no third line. */
  var EN = {
    target: "en",
    gloss: "zh",
    reading: "",
    words: enWords,
    clean: enClean,
    norm: enNorm,
    textKey: enTextKey,
    readingOf: function () { return ""; },
    join: function (tokens) { return tokens.join(" "); },
    wordChar: "A-Za-z0-9'",
    isWord: function (w) { return /^[A-Za-z']{2,}$/.test(w); },
    /* the tiles a fill or a listening question may offer: no single letters, no numbers */
    wordOk: function (w) { return w.length >= 2 && !/^\d/.test(w); },
    fits: { words: 7, chars: 36, gloss: 12 },
    limits: {},
    say: { lang: "en" },
    /* play's pick fallback: the first word of a target title, already lowercased by the caller */
    first: function (text) { return String(text === undefined || text === null ? "" : text).split(/\s+/)[0] || ""; }
  };

  /* ---- a segmented course: the target is cut into the course's own words ----
     The Han course and the Japanese one both write their words in each line's `seg` ([text, reading] pairs) and
     compare two words without the marks around them. segProfile builds a profile from one language's `marks`
     (a global RegExp) and `isWord` rule, so the two share this behaviour and differ only in their characters:
     the words are the course's own segmentation when the line or phrase has one, else one character at a time
     with the marks dropped; a gap of several seg words gets their readings joined with a space. Tiles join with
     no space, and one line holds fewer characters than an English line: a build screen shows five tiles. */
  var ZH_MARKS = /[\s，。！？、；：,.!?;:'"“”‘’「」『』（）()［］\[\]{}《》〈〉【】…—–\-~～·]+/g;
  /* the Japanese course's marks: the Han and Latin marks above. ー (U+30FC, the long vowel) and ・ (U+30FB) are
     never among them: they sit inside katakana words (the "·" ZH_MARKS strips is U+00B7, another character). */
  var JA_MARKS = ZH_MARKS;

  function segProfile(opts) {
    var o = opts || {};
    var marks = o.marks || ZH_MARKS;
    function clean(word) { return String(word === undefined || word === null ? "" : word).replace(marks, ""); }
    function norm(word) { return clean(word).toLowerCase(); }

    function words(text, src) {
      if (src && Array.isArray(src.seg)) {
        return src.seg.map(function (it) { return Array.isArray(it) && typeof it[0] === "string" ? it[0] : ""; })
          .filter(Boolean);
      }
      return Array.from(String(text === undefined || text === null ? "" : text)).filter(function (ch) {
        return clean(ch) !== "";
      });
    }

    /* a word's reading: the second item of its [word, reading] pair in the source's seg, else "" */
    function readingOf(word, src) {
      if (!src || !Array.isArray(src.seg)) return "";
      var w = clean(word), i;
      for (i = 0; i < src.seg.length; i++) {
        var it = src.seg[i];
        if (Array.isArray(it) && clean(it[0]) === w && typeof it[1] === "string") return it[1];
      }
      /* a gap of two seg words (多少钱 = 多少 + 钱): the run of words that spells it, their readings joined */
      for (i = 0; i < src.seg.length; i++) {
        var text = "", reads = [], j;
        for (j = i; j < src.seg.length && text.length < w.length; j++) {
          var sj = src.seg[j];
          if (!Array.isArray(sj) || typeof sj[1] !== "string") break;
          text += clean(sj[0]); reads.push(sj[1]);
          if (text === w && reads.length > 1) return reads.join(" ");
        }
      }
      return "";
    }

    return {
      target: o.target,
      gloss: o.gloss,
      reading: o.reading || "",
      words: words,
      clean: clean,
      norm: norm,
      textKey: norm,
      readingOf: readingOf,
      join: function (tokens) { return tokens.join(""); },
      wordChar: "",
      isWord: o.isWord || function () { return false; },
      /* one word is a tile the drill may offer; a number is not */
      wordOk: function (w) { return w.length >= 1 && !/^\d/.test(w); },
      fits: o.fits || {},
      limits: o.limits || {},
      say: o.say || { lang: "" },
      /* play's pick fallback: the first of the line's own words */
      first: function (text, src) {
        var w = words(text, src);
        return w.length ? String(w[0]) : "";
      }
    };
  }

  /* the Han course's profile: target "zh", gloss "en", the reading in `py` */
  var ZH = segProfile({
    target: "zh",
    gloss: "en",
    reading: "py",
    isWord: function (w) { return /^[\u4e00-\u9fff]+$/.test(String(w)); },
    say: { lang: "zh" },
    fits: { words: 5, chars: 14, gloss: 40 },
    /* what C2's learn-course checks the Chinese course against (design section 3): a menu key is 9 characters
       with a reading of no more than 24; a sentence the learner taps in a scene choice (the taught sentence, an
       alt, a wrong key) is 9 characters and its reading may take two lines; a hook 16, a dialogue line 14.
       `sentence` was measured at the course app's no-pad stage 331 x 473 (sdk/UI.md): three such keys stay whole
       on the first ask and on the after-a-mistake screen there, with their ordinary one-line readings. */
    limits: { option: 9, optionPy: 24, sentence: 9, hook: 16, line: 14 },
    marks: ZH_MARKS
  });

  /* the Japanese course's profile: target "ja", gloss "ui" (both zh and en, as the reader's UI asks), the reading
     in `ro`, Hepburn romaji. Its words are the author's seg [ja, ro] pairs; a word is hiragana, katakana (ー too)
     or a CJK ideograph (々 as well). The limits are provisional until the course-fit gate measures the first
     lessons (docs/design/japanese-travel.md section 3). */
  var JA = segProfile({
    target: "ja",
    gloss: "ui",
    reading: "ro",
    isWord: function (w) { return /^[\u3040-\u30ff\u4e00-\u9fff\u3005]+$/.test(String(w)); },
    say: { lang: "ja" },
    fits: { words: 5, chars: 18, glossBy: { zh: 12, en: 40 } },
    limits: { option: 10, optionPy: 24, sentence: 12, hook: 16, line: 20 },
    marks: JA_MARKS
  });
  /* ---- the French course's profile: target "fr", gloss "ui", no reading ----
     French words split on whitespace, but a mark on its own is not a word: it sticks to the word it follows
     ("C'est loin ?" -> "C'est", "loin ?") or to the one after it when it comes first ("« Bonne" -> one word).
     An apostrophe and a hyphen stay inside a word (s'il, l'addition, Excusez-moi, steak-frites); accents are kept,
     so où and ou are different words. Tiles join with a space, like English's. */
  function frLetterOrDigit(ch) { return /[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153]/.test(ch); }
  function frWords(text) {
    var raw = String(text === undefined || text === null ? "" : text).split(/[\s\u00A0\u202F]+/).filter(Boolean);
    var out = [], i;
    for (i = 0; i < raw.length; i++) {
      var t = raw[i], word = false, j;
      for (j = 0; j < t.length; j++) if (frLetterOrDigit(t.charAt(j))) { word = true; break; }
      if (word) out.push(t);
      else if (out.length) out[out.length - 1] += " " + t;
      else if (i + 1 < raw.length) raw[i + 1] = t + " " + raw[i + 1];
    }
    return out;
  }
  /* a word without the punctuation and spaces around it (an inner ' and - stay) */
  function frClean(word) {
    return String(word === undefined || word === null ? "" : word)
      .replace(/^[^0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153]+|[^0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153]+$/g, "");
  }
  function frNorm(word) { return frClean(word).toLowerCase().replace(/\u2019/g, "'"); }
  /* a text's key: trimmed, runs of spaces (an ordinary one, U+00A0 or U+202F) folded to one, ’ read as ' */
  function frTextKey(text) {
    return String(text === undefined || text === null ? "" : text)
      .replace(/[\s\u00A0\u202F]+/g, " ").trim().toLowerCase().replace(/\u2019/g, "'");
  }
  function frIsWord(w) {
    var s = frClean(w);
    if (!/^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153'\-]+$/.test(s)) return false;
    return s.replace(/[^A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153]/g, "").length >= 2;
  }

  var FR = {
    target: "fr",
    gloss: "ui",
    reading: "",
    words: frWords,
    clean: frClean,
    norm: frNorm,
    textKey: frTextKey,
    readingOf: function () { return ""; },
    join: function (tokens) { return tokens.join(" "); },
    wordChar: "A-Za-z0-9'\u2019\\-\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0152\u0153",
    isWord: frIsWord,
    /* a tile word is 2+ characters and not a number, as English's */
    wordOk: function (w) { return w.length >= 2 && !/^\d/.test(w); },
    fits: { words: 7, chars: 36, glossBy: { zh: 12, en: 40 } },
    limits: { hook: 22 },
    say: { lang: "fr" },
    /* play's pick fallback: the first word, cleaned and lowercased */
    first: function (text) {
      var words = frWords(text);
      return words.length ? frClean(words[0]).toLowerCase() : "";
    }
  };
  var profiles = { en: EN, zh: ZH, fr: FR, ja: JA };

  /* every object of a lesson that carries a `seg` (its words and their readings): the lines and the phrases
     first, in order, then the rest of the lesson walked deep (wrong sentences, oops lines, alts, teach items,
     then lines), so a word's reading is found wherever the lesson spells it */
  function segSources(lesson) {
    var out = [], seen = [];
    function walk(o, depth) {
      if (depth > 8 || o === null || typeof o !== "object") return;
      if (Array.isArray(o)) { o.forEach(function (v) { walk(v, depth + 1); }); return; }
      if (Array.isArray(o.seg) && seen.indexOf(o) < 0) { seen.push(o); out.push(o); }
      for (var k in o) if (has(o, k) && k !== "seg") walk(o[k], depth + 1);
    }
    if (!isObj(lesson)) return out;
    (Array.isArray(lesson.lines) ? lesson.lines : []).forEach(function (l) { if (isObj(l) && Array.isArray(l.seg) && seen.indexOf(l) < 0) { seen.push(l); out.push(l); } });
    (Array.isArray(lesson.phrases) ? lesson.phrases : []).forEach(function (p) { if (isObj(p) && Array.isArray(p.seg) && seen.indexOf(p) < 0) { seen.push(p); out.push(p); } });
    walk(lesson.lines, 0); walk(lesson.teach, 0);
    return out;
  }

  /* the profile and the ext every module reads, at call time, through setup() */
  var P = EN;
  var EXT = {};

  function profile() { return P; }

  /* a "ui" profile as one reader sees it: the gloss in the UI language, the gloss line's fit for that language.
     A shallow copy, so the course's own profile object is never changed and setup can resolve it again. */
  function resolveProfile(prof, lang) {
    if (!isObj(prof) || prof.gloss !== "ui") return prof;
    var out = {}, k, g = lang === "en" ? "en" : "zh";
    for (k in prof) if (has(prof, k)) out[k] = prof[k];
    out.gloss = g;
    if (isObj(prof.fits) && isObj(prof.fits.glossBy) && prof.fits.glossBy[g] !== undefined) {
      var fits = {};
      for (k in prof.fits) if (has(prof.fits, k)) fits[k] = prof.fits[k];
      fits.gloss = prof.fits.glossBy[g];
      out.fits = fits;
    }
    return out;
  }

  /* a teach item's hook: a string as it is, a pair {zh, en} in the gloss language, else none */
  function hookOf(h) {
    if (typeof h === "string") return h;
    if (isObj(h) && typeof h[P.gloss] === "string") return h[P.gloss];
    return "";
  }

  function setup(opts) {
    var o = opts || {};
    P = isObj(o.profile) ? resolveProfile(o.profile, o.lang) : EN;
    EXT = isObj(o.ext) ? o.ext : {};
    return LoCourse;
  }

  /* ---------- LoCourse.play: one lesson's play, pure and testable ----------
     No DOM, no PAD and no clock: the app draws what current() says and calls answer() with the key the learner
     pressed, so the same lesson plays the same way in a test and on the phone.

     A lesson is one object of the course's lessons: lines, cast, scene. A line is spoken by a cast member or by
     "you"; a "you" line with `wrong` becomes a question (the right sentence and its wrong ones, shuffled), a line
     with `alts` becomes a branch (the taught sentence and every alternative are right, each with its own `value`;
     a picked one writes `picks[pick]`), a line with `free` ("tip" or "menu") is a pad or a menu with no right
     answer, and an option may react, carry an act, fill a say template, open `more` keys or insert `then` lines
     (the steak's doneness). A line (or a serve item) with `if` ({pick: value}) plays only when the notebook holds
     that value; a missing pick counts as its line's first `value`, so an old save still plays.

     The API:
       Play.start(lesson, picks, seed)   -> state. `picks` is the unit's notebook so far ({drink, starter, main,
                                            steak, dessert, tip}); it is copied, never changed. `seed` makes the
                                            shuffles repeatable.
       Play.current(state)               -> what to show now:
           { kind: "line",   who, en, zh, line: {en, zh}, act, talk, said }
           { kind: "choice", who: "you", choices: [{text, ok}], answer, hint, wrong, act, talk: false }
           { kind: "oops",   who, en, zh, line: {en, zh}, act, talk: true }
           { kind: "free",   who: "you", free: "tip"|"menu", title: {en, zh}, say, level,
                             options: [{label, more, item}], act }
           { kind: "serve",  act, show: [{key, item}] }   the meal arrives: a scene line
                              {who: "scene", act: "serve", show: [...]} names the table's dishes, a pick key
                              ("drink", "starter", "main", "dessert") or a literal {item}. A pick the learner
                              never made (a "No, thanks") is left out, so `show` is the table as it really is.
           { kind: "end",    act }
          A line, an oops and a choice's keys carry `py` — the speech box's `line.py` and each key's own — when
          the profile has a reading field and the course filled it in; a question's hint keeps its reading in
          `hintPy` once a mistake has shown it.
         `act` is the scene act in force ("" until a line names one), `talk` is true while the other person is
         speaking and `said` marks a sentence the learner has just said (a menu pick or a right answer). The app
         names the speaker from the lesson's cast; a choice's line is empty because the box says "you say".
         `answer` is the index of the right choice and `hint` is the right sentence to show after a mistake.
       Play.answer(state, choice)        -> the same state, moved on. For a line, an oops or the serve moment any
                                            value goes on; for a choice or a free screen it is the option index.
                                            Picking a wrong option shows its `oops` and then the choice again with
                                            `hint` set.
       Play.done(state)                  -> true at the end.
       Play.picks(state)                 -> the unit's notebook now (a copy; store it with the lesson's progress).
       Play.resolvedPicks(state)         -> the notebook the art reads: each branch's first value (Play's default)
                                            under the saved picks, so a scene and resolveShow agree on a missing pick.

     The check itself (prices, tax, tip, the money format) is the course's own: it is not here. `ext.pickKey` is the
     only hook this module has, and the notebook keys of a menu come from it. */
  var play = (function () {
    function copyPicks(picks) {
      var out = {};
      if (isObj(picks)) for (var k in picks) if (has(picks, k)) out[k] = picks[k];
      return out;
    }

    /* every pick a line of the lesson writes, and its first value (the taught sentence's): a save that has no
       value for a pick still plays the first branch, so an old lesson keeps working after the choice is added */
    function buildDefaults(lesson) {
      var out = {};
      if (lesson && Array.isArray(lesson.lines)) {
        for (var i = 0; i < lesson.lines.length; i++) {
          var l = lesson.lines[i];
          if (isObj(l) && typeof l.pick === "string" && typeof l.value === "string" && out[l.pick] === undefined) {
            out[l.pick] = l.value;
          }
        }
      }
      return out;
    }

    function pickValue(state, key) {
      var v = state.picks[key];
      if (typeof v === "string" && v) return v;
      return state.defaults[key];
    }

    /* an `if` names one or more picks and the value each must hold */
    function matchesIf(state, cond) {
      if (!isObj(cond)) return true;
      for (var k in cond) {
        if (has(cond, k) && pickValue(state, k) !== cond[k]) return false;
      }
      return true;
    }

    /* the notebook key a free line writes under: the course's own key through ext.pickKey, else the first word */
    function pickKey(line) {
      if (typeof EXT.pickKey === "function") {
        var k = EXT.pickKey(line);
        if (typeof k === "string" && k) return k;
      }
      return P.first(String((line && line[P.target]) || "").toLowerCase(), line) || "pick";
    }

    /* the option's own sentence, filled from the option's item, or from the line's template */
    function composeSay(line, opt) {
      var tpl = opt && opt.say !== undefined ? opt.say : line && line.say;
      if (typeof tpl !== "string" || tpl === "") return "";
      var item = opt && opt.item !== undefined ? String(opt.item) : "";
      return tpl.replace(/\{item\}/g, item);
    }

    /* what a picked option puts in the unit notebook: a tip's label ("$10", "20%", "No tip") or the dish's name.
       The course may change the value through ext.pickValue (English travel's "water" row has no item). */
    function storePick(state, line, opt) {
      var key = line && line.free === "tip" ? "tip" : pickKey(line), value = "";
      if (line && line.free === "tip") value = String(opt.label || "");
      else if (opt.item !== undefined) value = String(opt.item);
      if (typeof EXT.pickValue === "function") value = EXT.pickValue(line, opt, value);
      if (value) state.picks[key] = value;
      else delete state.picks[key];
    }

    /* the table a scene line puts out: a pick key is the dish the learner ordered (nothing if they passed on it),
       an {item} is a dish the lesson names itself (a tray of the lesson's own). An item with `if` is laid only
       when the notebook holds that value. */
    function resolveShow(show, state) {
      var out = [];
      if (!Array.isArray(show)) return out;
      show.forEach(function (s) {
        if (typeof s === "string") {
          var v = state.picks[s];
          if (typeof v === "string" && v) out.push({ key: s, item: v });
        } else if (isObj(s) && typeof s.item === "string" && s.item) {
          if (s.if !== undefined && !matchesIf(state, s.if)) return;
          out.push({ key: "", item: s.item });
        }
      });
      return out;
    }

    function shuffleFor(state, list) {
      state.used += 1;
      var seed = (state.seed + state.used * 2654435761) >>> 0;
      return LoLearn.ex.shuffle(list, LoLearn.ex.rng(seed));
    }

    /* the learner's own line: the picked sentence in the profile's two fields, as course data has it. `py` is the
       reading the course gave the picked sentence; a profile with no reading field writes no such key */
    function saidLine(t, g, act, py) {
      var o = { who: "you", act: act, said: true };
      o[P.target] = t;
      o[P.gloss] = g;
      if (P.reading && py) o[P.reading] = py;
      return o;
    }
    /* an empty sentence for a wrong key that has no oops of its own */
    function emptyLine() {
      var o = { who: "you" };
      o[P.target] = "";
      o[P.gloss] = "";
      return o;
    }

    /* show the next line in the queue, setting up its phase and its act; a line whose `if` the notebook does not
       match is passed over (it belongs to another branch of the scene) */
    function advance(state) {
      state.line = null; state.choices = []; state.right = -1; state.hint = "";
      state.wrongIndex = -1; state.oops = null; state.freeLine = null; state.options = []; state.level = 0;
      state.show = [];
      while (state.queue.length) {
        var line = state.queue.shift();
        if (isObj(line) && line.if !== undefined && !matchesIf(state, line.if)) continue;
        state.line = line;
        if (line.act) state.act = line.act;
        /* a scene line is the picture doing something: the meal arrives and waits for the learner, or (with no
           show) the picture plays one act for a beat and the scene goes on by itself */
        if (line.who === "scene") {
          state.phase = "serve";
          state.show = resolveShow(line.show, state);
          return;
        }
        if (line.free) {
          state.phase = "free";
          state.freeLine = line;
          state.options = Array.isArray(line.options) ? line.options.slice() : [];
          state.level = 0;
          return;
        }
        var hasAlts = Array.isArray(line.alts) && line.alts.length > 0;
        if (line.who === "you" && ((Array.isArray(line.wrong) && line.wrong.length) || hasAlts)) {
          var taught = {
            text: line[P.target], ok: true, main: true, oops: null,
            pickKey: hasAlts ? line.pick : "", value: hasAlts ? line.value : ""
          };
          taught[P.target] = line[P.target];
          taught[P.gloss] = line[P.gloss];
          if (P.reading && line[P.reading]) taught[P.reading] = line[P.reading];
          var list = [taught], i;
          if (hasAlts) {
            for (i = 0; i < line.alts.length; i++) {
              var alt = line.alts[i];
              if (!isObj(alt)) continue;
              var pick = { text: alt[P.target], ok: true, oops: null, pickKey: line.pick, value: alt.value };
              pick[P.target] = alt[P.target];
              pick[P.gloss] = alt[P.gloss];
              if (P.reading && alt[P.reading]) pick[P.reading] = alt[P.reading];
              list.push(pick);
            }
          }
          if (Array.isArray(line.wrong)) {
            for (i = 0; i < line.wrong.length; i++) {
              var wl = line.wrong[i], bad = { text: wl[P.target], ok: false, oops: wl.oops || null };
              /* a wrong key may carry its own reading too, so the box under it says how it sounds */
              if (P.reading && wl[P.reading]) bad[P.reading] = wl[P.reading];
              list.push(bad);
            }
          }
          state.choices = shuffleFor(state, list);
          state.right = -1;
          /* `answer` names the taught sentence (its first right one), a stable hint for the app and the tests */
          for (i = 0; i < state.choices.length; i++) if (state.choices[i].main) { state.right = i; break; }
          state.phase = "choice";
          return;
        }
        state.phase = "line";
        return;
      }
      state.phase = "end";
    }

    function start(lesson, picks, seed) {
      var s = {
        lesson: lesson || { lines: [] },
        seed: isFinite(seed) ? Math.floor(seed) >>> 0 : 0,
        used: 0,
        queue: lesson && Array.isArray(lesson.lines) ? lesson.lines.slice() : [],
        picks: copyPicks(picks),
        defaults: buildDefaults(lesson),
        phase: "end", line: null, choices: [], right: -1, hint: "", wrongIndex: -1, oops: null,
        freeLine: null, options: [], level: 0, act: "", mistakes: []
      };
      advance(s);
      return s;
    }

    function current(state) {
      if (!state || state.phase === "end") return { kind: "end", act: state ? state.act : "" };
      if (state.phase === "serve") {
        /* a scene line with no `show` is a cutscene: the picture plays its act for a beat, with no speech box and
           nothing to tap but "go on" (the app times it; see LO-COURSE.md) */
        if (state.line && state.line.show === undefined) {
          return { kind: "cut", who: "scene", act: state.act, talk: false, said: false, show: [] };
        }
        return {
          kind: "serve", who: "scene", act: state.act, talk: false, said: false,
          show: (state.show || []).map(function (d) { return { key: d.key, item: d.item }; })
        };
      }
      if (state.phase === "free") {
        var fl = state.freeLine || {};
        return {
          kind: "free", who: "you", act: state.act, talk: false, said: false,
          free: fl.free, title: { en: fl[P.target] || "", zh: fl[P.gloss] || "", py: P.reading && fl[P.reading] ? String(fl[P.reading]) : "" }, say: fl.say || "",
          level: state.level,
          options: state.options.map(function (o) {
            var fo = { label: o.label, more: Array.isArray(o.more), item: o.item === undefined ? "" : o.item };
            /* a menu key's reading (a zh course's 茶 / chá): the key shows it under the label */
            if (P.reading && typeof o[P.reading] === "string" && o[P.reading]) fo.py = o[P.reading];
            return fo;
          })
        };
      }
      if (state.phase === "choice") {
        var ch = {
          kind: "choice", who: "you", act: state.act, talk: false, said: false,
          line: { en: "", zh: "" },
          choices: state.choices.map(function (c) {
            var key = { text: c.text, ok: !!c.ok };
            if (P.reading && c[P.reading]) key.py = c[P.reading];
            return key;
          }),
          answer: state.right, hint: state.hint, wrong: state.wrongIndex
        };
        /* the right sentence the box shows after a mistake ("you say") keeps its reading too */
        if (P.reading && state.hint && state.line && state.line[P.reading]) ch.hintPy = state.line[P.reading];
        return ch;
      }
      if (state.phase === "oops") {
        var o = state.oops || emptyLine();
        var om = { kind: "oops", who: o.who, act: state.act, talk: o.who !== "you", said: false,
          en: o[P.target], zh: o[P.gloss], line: { en: o[P.target], zh: o[P.gloss] } };
        if (P.reading && o[P.reading]) { om.py = o[P.reading]; om.line.py = o[P.reading]; }
        return om;
      }
      var ln = state.line || {};
      var out = {
        kind: "line", who: ln.who, act: state.act, talk: ln.who !== "you", said: !!ln.said,
        en: ln[P.target] || "", zh: ln[P.gloss] || "", line: { en: ln[P.target] || "", zh: ln[P.gloss] || "" }
      };
      if (P.reading && ln[P.reading]) { out.py = ln[P.reading]; out.line.py = ln[P.reading]; }
      return out;
    }

    function answer(state, choice) {
      if (!state || state.phase === "end") return state;
      if (state.phase === "line") { advance(state); return state; }
      if (state.phase === "serve") { advance(state); return state; }
      if (state.phase === "oops") { state.phase = "choice"; state.oops = null; return state; }
      if (typeof choice !== "number" || choice < 0 || choice !== Math.floor(choice)) return state;

      if (state.phase === "choice") {
        if (!state.choices[choice]) return state;
        var picked = state.choices[choice];
        if (picked.ok) {
          /* the picked sentence becomes the learner's line, shown until the next tap; a branch also writes its
             value into the unit notebook (a question writes nothing) */
          if (picked.pickKey) state.picks[picked.pickKey] = picked.value;
          state.line = saidLine(
            picked[P.target] !== undefined ? picked[P.target] : state.line[P.target],
            picked[P.gloss] !== undefined ? picked[P.gloss] : state.line[P.gloss],
            state.line.act,
            picked[P.reading] !== undefined ? picked[P.reading] : state.line[P.reading]
          );
          state.choices = []; state.right = -1; state.hint = ""; state.wrongIndex = -1;
          state.phase = "line";
        } else {
          state.wrongIndex = choice;
          state.hint = state.line[P.target];
          state.mistakes.push({ line: state.line[P.target], picked: picked.text });
          state.oops = picked.oops || emptyLine();
          state.phase = "oops";
        }
        return state;
      }

      if (state.phase === "free") {
        if (!state.options[choice]) return state;
        var opt = state.options[choice];
        if (Array.isArray(opt.more)) {           /* a "Custom tip" opens its second row */
          state.options = opt.more.slice();
          state.level += 1;
          return state;
        }
        if (opt.act) state.act = opt.act;
        storePick(state, state.freeLine, opt);
        var inserted = [], said = composeSay(state.freeLine, opt);
        if (said) inserted.push(saidLine(said, "", opt.act));
        if (opt.react) {
          var react = { who: opt.react.who, act: opt.act };
          react[P.target] = opt.react[P.target];
          react[P.gloss] = opt.react[P.gloss];
          if (P.reading && opt.react[P.reading]) react[P.reading] = opt.react[P.reading];
          inserted.push(react);
        }
        if (Array.isArray(opt.then)) inserted = inserted.concat(opt.then);
        state.queue = inserted.concat(state.queue);
        state.freeLine = null; state.options = []; state.level = 0;
        advance(state);
        return state;
      }
      return state;
    }

    function done(state) { return !state || state.phase === "end"; }
    function picks(state) { return copyPicks(state && state.picks); }
    /* the notebook the drawings read: each branch's first value under what the learner picked, the same defaults
       resolveShow and an `if` use, so a saved pick and the art never disagree */
    function resolvedPicks(state) {
      var out = {}, k;
      if (!state) return out;
      for (k in state.defaults) if (has(state.defaults, k)) out[k] = state.defaults[k];
      for (k in state.picks) if (has(state.picks, k)) out[k] = state.picks[k];
      return out;
    }

    return {
      start: start, current: current, answer: answer, done: done, picks: picks, resolvedPicks: resolvedPicks
    };
  })();

  /* ---------- LoCourse.drill: the exercises around one lesson's dialogue ----------
     No DOM, no PAD and no clock. It registers six types with LoLearn.ex and turns a lesson's `drill` list into
     exercises; every wrong word and meaning comes from the same lesson, so a question never needs knowledge the
     lesson has not shown. Choosing what to say next is the scene's job, not the practice's: the practice asks the
     gloss of a line and three target lines instead.

       meaning  a line, three meanings in the gloss          view "pick"
       english  a line's gloss, three target lines of the lesson  view "pick", read aloud on a right answer
       reply    an old course's choice of what you say next  view "reply"; registered only so a save or a script
                written by an older build cannot crash, and never built from lesson.drill (that asks `english`)
       fill     the learner's line with 1-2 blanks and four word tiles (the gaps + 2 words from the lesson)  view "fill"
       order    the words of a line, shuffled, to put back   view "build"
       listen   a word heard, four words to choose           view "pick"

     A course may bring its own types too (ext.drills, 0.2.0): an item of lesson.drill whose type is not one of the
     six is made by that type's own make(ctx, item) once its `check` is registered with the kit, so a run counts it
     and a miss is asked again at the end (the exercise keeps the drill item, and again hands it back to make with
     a fresh seed). An item of a type nobody knows is still skipped.

     API:
       Drill.build(lesson, seed, lang)   -> one exercise per item of lesson.drill, in order. `lang` picks the cast
                                            names ("zh" by default, "en" for an English UI). `seed` makes every
                                            shuffle repeatable. An old course's `reply` item is asked as `english`
                                            on its own line.
       Drill.review(lesson, phrase, seed, lang, kind) -> one exercise for a phrase in the daily review, built from
                                            its source line (falling back to the phrase's own words when that line is
                                            a free-line title). `kind` is "meaning", "english", "fill" or "order";
                                            without it the seed picks one, and an unusable kind falls back to another.
       Drill.phraseText(lesson, phrase)  -> the {en, zh} sentence a phrase reviews from (`py` when the course has
                                            a reading).
       Drill.again(ex, lesson, seed, lang) -> the same type and target, asked afresh (for a mistake at the end).
                                            A type the course brings (ext.drills) is rebuilt from the drill item
                                            the exercise kept, through the course's own make, with the new seed.
       Drill.retry(list, lesson, seed, lang) -> [again() for each exercise in the list].
       Drill.session(lesson, seed, lang) -> a run whose misses are asked once more at the end:
           {current(), answer(ok), skip(), done(), count(), index(), misses()}  (skip advances without a miss)
       Drill.register()                  -> registers the types (done when this file loads).
       Drill.TYPES                       -> the six names.

     `LoLearn.ex.check` reads each exercise: pick types take the option index, fill takes the tile index per gap,
     order takes the tile indices in the learner's order. Each exercise keeps its `target`, so `again` can rebuild
     the same question without keeping the whole course. When the profile has a reading field, an exercise whose
     big text is the target carries `py`, its target-sentence options carry their own `py`, and its order or fill
     tiles carry `tilesPy` (plus `join: ""` for order when the profile's tiles join with no space). */
  var drill = (function () {
    var TYPES = ["meaning", "english", "reply", "fill", "order", "listen"];
    var REGISTERED = false;

    function lines(lesson) { return isObj(lesson) && Array.isArray(lesson.lines) ? lesson.lines : []; }
    function lineAt(lesson, i) { return lines(lesson)[i]; }
    function shuffle(ctx, list) { return LoLearn.ex.shuffle(list, ctx.rng); }
    function targetOf(target) { return target && target.word !== undefined ? { word: target.word } : { line: target ? target.line : undefined }; }
    function castName(ctx, who) {
      var cast = isObj(ctx.lesson) && isObj(ctx.lesson.cast) ? ctx.lesson.cast[who] : null;
      if (!cast) return who;
      return ctx.lang === "en" ? cast.en : cast.zh;
    }

    /* every target text a lesson shows, including free options and the lines they insert, each with the object it
       came from: that object's `seg` (the course's segmentation) is what the words and their readings come from */
    function targetTexts(lesson) {
      var out = [];
      function add(v, src) { if (typeof v === "string" && v) out.push({ t: v, s: src }); }
      function options(list) {
        if (!Array.isArray(list)) return;
        list.forEach(function (o) {
          if (!isObj(o)) return;
          add(o.label, o); add(o.item, o); add(o.say, o);
          if (isObj(o.react)) add(o.react[P.target], o.react);
          options(o.more);
          if (Array.isArray(o.then)) o.then.forEach(line);
        });
      }
      function line(l) {
        if (!isObj(l)) return;
        add(l[P.target], l);
        if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) { if (isObj(w)) { add(w[P.target], w); if (isObj(w.oops)) add(w.oops[P.target], w.oops); } });
        options(l.options);
        if (Array.isArray(l.then)) l.then.forEach(line);
      }
      lines(lesson).forEach(line);
      return out;
    }

    /* the words of a lesson, once each, for the word tiles and the listening choices */
    function lessonWords(lesson) {
      var seen = {}, out = [];
      targetTexts(lesson).forEach(function (text) {
        P.words(text.t, text.s).forEach(function (raw) {
          var w = P.clean(raw), key = w.toLowerCase();
          if (!w || !P.wordOk(w) || seen[key]) return;
          seen[key] = true;
          out.push(w.toLowerCase());
        });
      });
      return out;
    }

    /* every object a lesson keeps words' readings in: the lines and the phrases first, then every other object
       with a `seg` (a wrong sentence, its oops, an alt, a teach item), so each word a drill offers has its reading:
       the listening keys' words come from all of those (0.2.0: a word only a wrong sentence had showed bare) */
    function readingSources(lesson) { return segSources(lesson); }

    /* a word's reading, from the first of the lesson's own segmentations that has it (a profile with no
       readingOf, or a course with no seg, gives "") */
    function wordPy(ctx, word) {
      var srcs = ctx.srcs || [], i;
      for (i = 0; i < srcs.length; i++) {
        var r = P.readingOf(word, srcs[i]);
        if (r) return r;
      }
      return "";
    }

    /* the reading of a target sentence, out of the pairs the option list was made from */
    function textPy(pairs, text) {
      for (var i = 0; i < pairs.length; i++) if (pairs[i].t === text) return pairs[i].r || "";
      return "";
    }

    /* every gloss line a lesson shows, for the meaning choices */
    function lessonMeanings(lesson) {
      var seen = {}, out = [];
      function add(v) {
        if (typeof v !== "string" || !v) return;
        var key = v.replace(/\s+/g, " ");
        if (seen[key]) return;
        seen[key] = true;
        out.push(v);
      }
      function options(list) {
        if (!Array.isArray(list)) return;
        list.forEach(function (o) {
          if (!isObj(o)) return;
          if (isObj(o.react)) add(o.react[P.gloss]);
          options(o.more);
          if (Array.isArray(o.then)) o.then.forEach(line);
        });
      }
      function line(l) {
        if (!isObj(l)) return;
        /* a free line's gloss is the menu card's title ("Drinks", "Steak"), not a meaning to offer as an answer */
        if (!l.free) add(l[P.gloss]);
        if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) { if (isObj(w) && isObj(w.oops)) add(w.oops[P.gloss]); });
        options(l.options);
        if (Array.isArray(l.then)) l.then.forEach(line);
      }
      lines(lesson).forEach(line);
      return out;
    }

    /* the sentences a lesson's dialogue repeats in both languages, for the gloss-to-target question. Only the
       top-level lines: a free line is a menu card or a pad ("Drinks", "Add a tip?"), not a sentence to translate,
       and a reaction or an inserted line is not one of the dialogue's own lines. `r` is the sentence's reading,
       when the course has one. */
    function targetPairs(lesson) {
      var out = [], list = lines(lesson), i;
      for (i = 0; i < list.length; i++) {
        var l = list[i];
        if (!isObj(l) || l.free || typeof l[P.target] !== "string" || !l[P.target] || typeof l[P.gloss] !== "string" || !l[P.gloss]) continue;
        out.push({ t: l[P.target], g: l[P.gloss], r: P.reading && l[P.reading] ? l[P.reading] : "" });
      }
      return out;
    }

    /* the sentence that means `meaning`, said in the target, and two other sentences of the same lesson that mean
       something else. A wrong key must be plainly wrong (owner): never the same sentence, never one with the same
       gloss, so only one key can be right. */
    function targetOptions(ctx, right, meaning, pairs) {
      var seenTarget = {}, seenGloss = {}, wrong = [];
      seenTarget[P.textKey(right)] = true;
      seenGloss[P.textKey(meaning)] = true;
      pairs.forEach(function (p) {
        var kt = P.textKey(p.t), kg = P.textKey(p.g);
        if (seenTarget[kt] || seenGloss[kg]) return;
        seenTarget[kt] = true;
        seenGloss[kg] = true;
        wrong.push(p.t);
      });
      return pickList(ctx, right, shuffle(ctx, wrong), 2);
    }

    /* the sentence a phrase reviews from. A phrase's `line` is where it appears, but a menu's "I'll have the ..."
       points at the free main-course menu, whose line is the menu's title ("Main course"), not a sentence: such a
       line falls back to the phrase's own words, so a review never asks the meaning of a menu heading. `s` is the
       object the sentence came from (its `seg` gives the words). */
    function phrasePair(lesson, phrase) {
      var line = lineAt(lesson, phrase && phrase.line);
      if (isObj(line) && !line.free && typeof line[P.target] === "string" && line[P.target]) {
        return {
          t: line[P.target],
          g: typeof line[P.gloss] === "string" && line[P.gloss] ? line[P.gloss] : String((phrase && phrase[P.gloss]) || ""),
          s: line
        };
      }
      return { t: String((phrase && phrase[P.target]) || ""), g: String((phrase && phrase[P.gloss]) || ""), s: phrase };
    }
    /* the {en, zh} sentence a phrase reviews from (the views' contract), with its reading when the course has one */
    function phraseText(lesson, phrase) {
      var pair = phrasePair(lesson, phrase);
      var out = { en: pair.t, zh: pair.g };
      if (P.reading && isObj(pair.s) && pair.s[P.reading]) out.py = pair.s[P.reading];
      return out;
    }

    function pickList(ctx, right, wrong, extra) {
      var seen = {}, options = [], i;
      seen[P.textKey(right)] = true;
      options.push({ text: right });
      for (i = 0; i < wrong.length && options.length < extra + 1; i++) {
        var w = wrong[i], key = P.textKey(w);
        if (!w || seen[key]) continue;
        seen[key] = true;
        options.push({ text: w });
      }
      shuffle(ctx, options);
      var answer = -1;
      for (i = 0; i < options.length; i++) if (options[i].text === right) answer = i;
      return { options: options, answer: answer };
    }

    function pickCheck(ex, i) {
      return { ok: i === ex.answer && i >= 0 && i < ex.options.length, answer: ex.options[ex.answer].text };
    }

    /* a sentence with its gap words replaced by nulls, preserving every space and mark */
    function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    function splitGaps(text, gaps) {
      var parts = [], rest = String(text), i;
      for (i = 0; i < gaps.length; i++) {
        var g = gaps[i], m = new RegExp("(^|[^" + P.wordChar + "])" + escapeRe(g) + "(?=[^" + P.wordChar + "]|$)", "i").exec(rest);
        if (!m) { parts.push(rest); rest = ""; continue; }
        var start = m.index + m[1].length;
        parts.push(rest.slice(0, start));
        parts.push(null);
        rest = rest.slice(start + g.length);
      }
      parts.push(rest);
      return parts;
    }

    /* the build screen holds about seven tiles in three rows at 331 x 359; a longer or wider sentence pushes its last
       row under the Check band, where it cannot be tapped (u2-4's nine words did). tools/learn-course.mjs checks the
       same numbers, so an authored order drill always fits. */
    function buildFits(seq) { return seq.length <= P.fits.words && P.join(seq).length <= P.fits.chars; }
    /* with that many tiles the gloss to build from has one line over them: twelve characters at the smallest
       screen (lopix12 is 13 px a character, the column 159 px). A longer one was cut with "..." (owner, 2026-12-01).
       tests/english-travel.test.mjs measures every drawn line with the real letters. */
    function glossFits(gloss) { return Array.from(String(gloss || "")).length <= P.fits.gloss; }

    /* the words of a line, shuffled; never the line's own order (a puzzle should be a puzzle) */
    function scrambled(seq, rng) {
      var tiles = LoLearn.ex.shuffle(seq.slice(), rng), i;
      if (tiles.length > 1 && P.join(tiles) === P.join(seq)) {
        var t = tiles[0]; tiles[0] = tiles[1]; tiles[1] = t;
      }
      return tiles;
    }

    var MAKE = {
      meaning: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line);
        var pool = lessonMeanings(ctx.lesson).filter(function (g) { return g !== line[P.gloss]; });
        var c = pickList(ctx, line[P.gloss], shuffle(ctx, pool), 2);
        var ex = {
          type: "meaning", view: "pick", target: targetOf(target), ask: "askMeaning",
          big: line[P.target], say: line[P.target], autoSay: true, options: c.options, answer: c.answer
        };
        /* the card holds the target sentence, so it holds its reading too */
        if (P.reading && line[P.reading]) ex.py = line[P.reading];
        return ex;
      },

      /* the gloss of a line, three target lines of the same lesson. Silent while the question shows (the target
         sentence would be the answer); the app reads it once the learner is right. The big text here is the gloss,
         so the reading goes on the keys (each is a target sentence), never under the card. */
      english: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line) || {};
        var t = typeof line[P.target] === "string" ? line[P.target] : "", g = typeof line[P.gloss] === "string" ? line[P.gloss] : "";
        var pairs = targetPairs(ctx.lesson);
        var c = targetOptions(ctx, t, g, pairs);
        if (P.reading) c.options.forEach(function (o) { var r = textPy(pairs, o.text); if (r) o.py = r; });
        return {
          type: "english", view: "pick", target: targetOf(target), ask: "askEnglish",
          big: g, say: t, autoSay: false, options: c.options, answer: c.answer
        };
      },

      reply: function (ctx, target) {
        var all = lines(ctx.lesson), prompt = all[target.line], next = all[target.line + 1];
        var right = next ? next[P.target] : "";
        var wrong = [], i;
        if (next && Array.isArray(next.wrong)) next.wrong.forEach(function (w) { if (w && w[P.target]) wrong.push(w[P.target]); });
        for (i = 0; i < all.length; i++) {
          if (i === target.line + 1) continue;
          if (all[i].who === "you" && !all[i].free && all[i][P.target]) wrong.push(all[i][P.target]);
        }
        var c = pickList(ctx, right, shuffle(ctx, wrong), 2), pairs = null;
        if (P.reading) {
          pairs = targetPairs(ctx.lesson);
          c.options.forEach(function (o) { var r = textPy(pairs, o.text); if (r) o.py = r; });
        }
        var box = { name: castName(ctx, prompt.who), en: prompt[P.target], zh: prompt[P.gloss] };
        if (P.reading && prompt[P.reading]) box.py = prompt[P.reading];
        return {
          type: "reply", view: "reply", target: targetOf(target),
          line: box,
          who: prompt.who, say: prompt[P.target], autoSay: true, options: c.options, answer: c.answer
        };
      },

      fill: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line);
        var gaps = Array.isArray(line.gap) ? line.gap.slice() : [];
        var pool = lessonWords(ctx.lesson).filter(function (w) {
          return gaps.every(function (g) { return P.norm(g) !== P.norm(w); });
        });
        var extra = shuffle(ctx, pool).slice(0, 2);
        var tiles = shuffle(ctx, gaps.concat(extra));
        var ex = {
          type: "fill", view: "fill", target: targetOf(target),
          parts: splitGaps(line[P.target], gaps), gapWords: gaps, tiles: tiles,
          hint: line[P.gloss], answer: gaps.join(", ")
        };
        if (P.reading) ex.tilesPy = tiles.map(function (w) { return wordPy(ctx, w); });
        return ex;
      },

      order: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line), src = line;
        var text = line[P.target], gloss = line[P.gloss], seq = P.words(text, src), i;
        /* a line too long for the smallest build screen ("Excuse me, can we get the check, please?") asks its own
           phrase instead: the phrase is that line's saying, and six words fit */
        if ((!buildFits(seq) || !glossFits(gloss)) && Array.isArray(ctx.lesson.phrases)) {
          for (i = 0; i < ctx.lesson.phrases.length; i++) {
            var p = ctx.lesson.phrases[i];
            if (p && p.line === target.line && typeof p[P.target] === "string" && p[P.target] && !/\.\.\./.test(p[P.target])) {
              /* the phrase's own gloss too: the line's would ask a longer sentence than the tiles build (u3-1's
                 "...and a credit card?") and run past the build card's one line */
              text = p[P.target]; src = p; seq = P.words(text, src);
              if (typeof p[P.gloss] === "string" && p[P.gloss]) gloss = p[P.gloss];
              break;
            }
          }
        }
        var tiles = scrambled(seq, ctx.rng);
        var ex = {
          type: "order", view: "build", target: targetOf(target),
          tiles: tiles, seq: seq, sentence: P.join(seq),
          en: text, zh: gloss, say: text, answer: P.join(seq)
        };
        if (P.reading) {
          ex.tilesPy = tiles.map(function (w) { return wordPy(ctx, w); });
          /* the build view joins placed tiles with the profile's own join: the marker says when that is no space */
          if (P.join(["a", "b"]) === "ab") ex.join = "";
        }
        return ex;
      },

      listen: function (ctx, target) {
        var word = target.word, key = P.norm(word);
        var pool = lessonWords(ctx.lesson).filter(function (w) { return P.norm(w) !== key; });
        /* near the word's length first, so a short word is never asked against four long ones */
        pool.sort(function (a, b) { return Math.abs(a.length - word.length) - Math.abs(b.length - word.length); });
        var wrong = shuffle(ctx, pool.slice(0, Math.max(12, 3))).slice(0, 3);
        var c = pickList(ctx, word, shuffle(ctx, wrong), 3);
        /* a heard word's keys are words too: each says how it sounds when the course's seg knows it */
        if (P.reading) c.options.forEach(function (o) { var r = wordPy(ctx, o.text); if (r) o.py = r; });
        return {
          type: "listen", view: "pick", target: targetOf(target), ask: "askHear",
          big: "", say: word, autoSay: true, options: c.options, answer: c.answer
        };
      }
    };

    /* ---------- the daily review: one phrase, one question from its source line ---------- */

    var REVIEW_TYPES = ["meaning", "english", "fill", "order"];

    /* the longest word that can be a gap, so a fill is never "to" or "a" */
    function gapWord(text, src) {
      var words = P.words(text, src).map(function (w) { return P.clean(w); }).filter(function (w) { return P.isWord(w); });
      var best = "";
      words.forEach(function (w) { if (w.length > best.length) best = w; });
      return best;
    }

    function reviewTarget(phrase) { return { phrase: phrase && phrase.id }; }

    var REVIEW_MAKE = {
      meaning: function (ctx, phrase, text) {
        var pool = [];
        (Array.isArray(ctx.lesson.phrases) ? ctx.lesson.phrases : []).forEach(function (p) {
          if (p && p.id !== phrase.id && typeof p[P.gloss] === "string" && p[P.gloss] && p[P.gloss] !== text.g) pool.push(p[P.gloss]);
        });
        lessonMeanings(ctx.lesson).forEach(function (g) { if (g !== text.g) pool.push(g); });
        var c = pickList(ctx, text.g, shuffle(ctx, pool), 2);
        var ex = {
          type: "meaning", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          ask: "askMeaning", big: text.t, say: text.t, autoSay: true, options: c.options, answer: c.answer
        };
        if (P.reading && text.s && text.s[P.reading]) ex.py = text.s[P.reading];
        return ex;
      },

      english: function (ctx, phrase, text) {
        /* "..." is a template ("I'll have the ..., please."), not a sentence to translate: ask it another way */
        if (!text.t || !text.g || /\.\.\.|…/.test(text.t)) return null;
        var pairs = targetPairs(ctx.lesson);
        var c = targetOptions(ctx, text.t, text.g, pairs);
        if (P.reading) c.options.forEach(function (o) { var r = textPy(pairs, o.text); if (r) o.py = r; });
        return {
          type: "english", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          ask: "askEnglish", big: text.g, say: text.t, autoSay: false, options: c.options, answer: c.answer
        };
      },

      fill: function (ctx, phrase, text) {
        var gap = gapWord(text.t, text.s), i, n = 0;
        if (!gap) return null;
        var pool = lessonWords(ctx.lesson).filter(function (w) { return P.norm(w) !== P.norm(gap); });
        var parts = splitGaps(text.t, [gap]);
        for (i = 0; i < parts.length; i++) if (parts[i] === null) n++;
        if (!n) return null;
        var tiles = shuffle(ctx, [gap].concat(shuffle(ctx, pool).slice(0, 2)));
        var ex = {
          type: "fill", view: "fill", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          parts: parts, gapWords: [gap], tiles: tiles,
          hint: text.g, answer: gap
        };
        if (P.reading) ex.tilesPy = tiles.map(function (w) { return wordPy(ctx, w); });
        return ex;
      },

      order: function (ctx, phrase, text) {
        /* the line's words are the review's; when they would not fit the build screen, the phrase's own (u1-2's
           "Could I get a blanket?" for "Excuse me, could I get a blanket?") */
        if ((!buildFits(P.words(text.t, text.s)) || !glossFits(text.g)) && phrase[P.target] && phrase[P.gloss] && !/\.\.\./.test(phrase[P.target])) {
          text = { t: String(phrase[P.target]), g: String(phrase[P.gloss]), s: phrase };
        }
        if (!glossFits(text.g)) return null;
        var words = P.words(text.t, text.s);
        if (words.length < 3 || !buildFits(words) || /\.\.\./.test(text.t)) return null;
        var tiles = scrambled(words, ctx.rng);
        var ex = {
          type: "order", view: "build", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          tiles: tiles, seq: words.slice(), sentence: P.join(words),
          en: text.t, zh: text.g, say: text.t, answer: P.join(words)
        };
        if (P.reading) {
          ex.tilesPy = tiles.map(function (w) { return wordPy(ctx, w); });
          if (P.join(["a", "b"]) === "ab") ex.join = "";
        }
        return ex;
      }
    };

    function phraseOf(lesson, id) {
      var list = isObj(lesson) && Array.isArray(lesson.phrases) ? lesson.phrases : [];
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
      return null;
    }

    /* kind is a request, not a promise: an order question on a "...," phrase or a ten-word line would not fit
       the smallest screen, so such a phrase is asked by fill instead (or meaning when no word can be gapped) */
    function review(lesson, phrase, seed, lang, kind) {
      if (!isObj(lesson) || !isObj(phrase) || !phrase.id || phrase.id === "") return null;
      var ctx = context(lesson, seed, lang), text = phrasePair(lesson, phrase), seq = [], i;
      if (kind && REVIEW_TYPES.indexOf(kind) >= 0) {
        seq = [kind].concat(REVIEW_TYPES.filter(function (t) { return t !== kind; }));
      } else {
        var at = Math.abs(isFinite(seed) ? Math.floor(seed) : 0) % REVIEW_TYPES.length;
        seq = [REVIEW_TYPES[at]].concat(REVIEW_TYPES.filter(function (t) { return t !== REVIEW_TYPES[at]; }));
      }
      for (i = 0; i < seq.length; i++) {
        var ex = REVIEW_MAKE[seq[i]](ctx, phrase, text);
        if (ex) return ex;
      }
      return null;
    }

    function register() {
      if (REGISTERED) return;
      if (typeof LoLearn === "undefined" || !LoLearn || !LoLearn.ex) {
        throw new Error("Drill needs LoLearn: load sdk/lo-learn.js first");
      }
      TYPES.forEach(function (type) {
        LoLearn.ex.register(type, { scored: true, make: MAKE[type], check: CHECK[type] });
      });
      REGISTERED = true;
    }

    function context(lesson, seed, lang) {
      return {
        lesson: lesson, rng: LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0), lang: lang === "en" ? "en" : "zh",
        /* the lesson's own segmentations, for the words' readings: only a course with a reading needs them */
        srcs: P.reading ? readingSources(lesson) : null
      };
    }

    /* the course's own type (ext.drills) under this name, or null: {make(ctx, item), check?(ex, i)} */
    function customDef(type) {
      var defs = isObj(EXT.drills) ? EXT.drills : null;
      var def = defs && typeof type === "string" && has(defs, type) ? defs[type] : null;
      return isObj(def) && typeof def.make === "function" ? def : null;
    }

    /* a type the course brings (ext.drills): registered with the kit the first time a lesson asks it, so its check
       runs in the same session as the six built-in ones. A type no course knows is skipped, as it always was. The
       drill list's own item stays on the exercise, so again() can ask the same question afresh. */
    var EXT_REG = {};
    function custom(ctx, item) {
      var def = customDef(item.type);
      if (!def) return null;
      var check = typeof def.check === "function" ? def.check : pickCheck;
      var seen = EXT_REG[item.type];
      if (!seen || seen.make !== def.make || seen.check !== check) {
        LoLearn.ex.register(item.type, { scored: true, make: def.make, check: check });
        EXT_REG[item.type] = { make: def.make, check: check };
      }
      var ex = def.make(ctx, item);
      if (!isObj(ex)) return null;
      if (!ex.type) ex.type = item.type;
      ex.item = item;
      return ex;
    }

    function build(lesson, seed, lang) {
      var ctx = context(lesson, seed, lang), list = isObj(lesson) && Array.isArray(lesson.drill) ? lesson.drill : [], out = [];
      list.forEach(function (d) {
        if (!isObj(d)) return;
        /* a type the course brings itself (ext.drills) is made by it; one nobody knows is skipped */
        if (TYPES.indexOf(d.type) < 0) {
          var ex = custom(ctx, d);
          if (ex) out.push(ex);
          return;
        }
        /* an old course's reply (the learner picks what to say next) is asked as gloss -> target on its own
           line: the type stays registered, so a script or a save from before the change still runs */
        var type = d.type === "reply" ? "english" : d.type;
        var target = d.type === "listen" ? { word: d.word } : { line: d.line };
        out.push(LoLearn.ex.make(type, ctx, target));
      });
      return out;
    }

    function again(ex, lesson, seed, lang) {
      if (!isObj(ex)) return null;
      /* a type the course brings itself: the same drill item, a fresh seed, through the course's own make */
      if (TYPES.indexOf(ex.type) < 0) {
        if (!customDef(ex.type) || !isObj(ex.item)) return null;
        return custom(context(lesson, seed, lang), ex.item);
      }
      /* a review's question names its phrase, not a drill target: ask the same phrase afresh */
      if (ex.review) {
        var phrase = phraseOf(lesson, ex.target && ex.target.phrase);
        return phrase ? review(lesson, phrase, seed, lang, ex.kind || ex.type) : null;
      }
      if (!isObj(ex.target)) return null;
      return LoLearn.ex.make(ex.type, context(lesson, seed, lang), ex.target);
    }

    function retry(list, lesson, seed, lang) {
      var out = [];
      (Array.isArray(list) ? list : []).forEach(function (ex) {
        var fresh = again(ex, lesson, seed, lang);
        if (fresh) out.push(fresh);
      });
      return out;
    }

    /* one run: the lesson's questions, then the missed ones once more. The second round's misses are not asked
       a third time, so a run always ends. */
    function session(lesson, seed, lang) {
      var list = build(lesson, seed, lang), at = 0, misses = [], second = false;
      /* ok === null is a skip: the question goes without a miss and without a right */
      function advance(ok) {
        if (at >= list.length) return;
        if (ok === false) misses.push(list[at]);
        at += 1;
        if (at >= list.length && !second && misses.length) {
          second = true;
          list = list.concat(retry(misses, lesson, (isFinite(seed) ? seed : 0) + 1, lang));
        }
      }
      return {
        current: function () { return at < list.length ? list[at] : null; },
        answer: function (ok) { advance(ok); },
        skip: function () { advance(null); },
        done: function () { return at >= list.length; },
        count: function () { return list.length; },
        index: function () { return at; },
        misses: function () { return misses.slice(); }
      };
    }

    var CHECK = {
      meaning: pickCheck,
      english: pickCheck,
      reply: pickCheck,
      listen: pickCheck,
      fill: function (ex, filled) {
        var picks2 = Array.isArray(filled) ? filled : [], ok = picks2.length === ex.gapWords.length, i;
        for (i = 0; i < ex.gapWords.length; i++) {
          var ti = picks2[i];
          if (ti === null || ti === undefined || ex.tiles[ti] === undefined || P.norm(ex.tiles[ti]) !== P.norm(ex.gapWords[i])) {
            ok = false;
          }
        }
        return { ok: ok, answer: ex.gapWords.join(", ") };
      },
      order: function (ex, placed) {
        var order = Array.isArray(placed) ? placed : [], text = [], i;
        for (i = 0; i < order.length; i++) {
          if (ex.tiles[order[i]] === undefined) { text = []; break; }
          text.push(ex.tiles[order[i]]);
        }
        return { ok: order.length === ex.tiles.length && P.join(text) === ex.sentence, answer: ex.sentence };
      }
    };

    register();
    return {
      TYPES: TYPES, REVIEW_TYPES: REVIEW_TYPES, build: build, review: review, phraseText: phraseText,
      again: again, retry: retry, session: session, register: register, buildFits: buildFits
    };
  })();

  /* ---------- LoCourse.warm: the warm-up before a scene lesson ----------
     The pure sequence: one teaching card per `lesson.teach` pair, then one match board (the target left in teaching
     order, the gloss right shuffled with the run's seed). No DOM, no PAD and no clock; the app draws the cards and
     the board with lo-learn's views and passes taps back in. */
  var warm = (function () {

    /* the lesson's teach pairs that are complete, in teaching order, in the profile's two fields; `r` is the
       reading and `h` the hook when the course gives them */
    function teachOf(lesson) {
      var out = [];
      (isObj(lesson) && Array.isArray(lesson.teach) ? lesson.teach : []).forEach(function (t) {
        if (isObj(t) && typeof t[P.target] === "string" && t[P.target] && typeof t[P.gloss] === "string" && t[P.gloss]) {
          out.push({
            t: t[P.target], g: t[P.gloss],
            r: P.reading && t[P.reading] ? String(t[P.reading]) : "",
            h: hookOf(t.hook)
          });
        }
      });
      return out;
    }

    function allMatched(w) {
      if (!w || !Array.isArray(w.left) || !w.left.length) return false;
      for (var i = 0; i < w.left.length; i++) if (!w.matched["L" + i]) return false;
      return true;
    }

    function matchedCount(w) {
      var n = 0;
      if (!w || !w.matched) return 0;
      for (var i = 0; i < w.left.length; i++) if (w.matched["L" + i]) n++;
      return n;
    }

    function straight(w) {
      for (var i = 0; i < w.left.length; i++) if (w.right[i] && w.right[i].key === w.left[i].key) return true;
      return false;
    }

    function start(lesson, seed, canSkip) {
      var cards = [], left = [], right = [], i, pairs = teachOf(lesson), card;
      for (i = 0; i < pairs.length; i++) {
        card = { en: pairs[i].t, zh: pairs[i].g };
        /* a card carries the reading and the hook when the course has them (a profile without a reading
           field still shows a hook: the hook is the course's own words, not a reading) */
        if (pairs[i].r) card.py = pairs[i].r;
        if (pairs[i].h) card.hook = pairs[i].h;
        cards.push(card);
        left.push({ key: String(i), text: pairs[i].t });
        right.push({ key: String(i), text: pairs[i].g });
      }
      /* the target side keeps the teaching order; the gloss side is the one to find. With three or more items no
         gloss item may sit straight across from its target: retry the seeded shuffle, then rotate the last
         arrangement by one (the keys are unique, so that always clears every row). */
      var rng = LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0), tries = 0;
      var w = { left: left, right: right };
      do { LoLearn.ex.shuffle(right, rng); } while (cards.length >= 3 && straight(w) && ++tries < 20);
      if (cards.length >= 3 && straight(w)) right.push(right.shift());
      return {
        cards: cards, left: left, right: right,
        at: 0, phase: cards.length ? "card" : "match",
        total: cards.length + 1,
        skip: !!canSkip && cards.length > 0,
        matched: {}, wrong: {}, selL: -1, selR: -1
      };
    }

    function current(w) {
      if (!w) return { kind: "done" };
      if (w.phase === "card") return { kind: "card", card: w.cards[w.at] || null, index: w.at };
      if (w.phase === "match") return { kind: "match" };
      return { kind: "done" };
    }

    function nextCard(w) {
      if (!w || w.phase !== "card") return current(w);
      w.at += 1;
      if (w.at >= w.cards.length) { w.phase = "match"; w.at = w.cards.length; }
      return current(w);
    }

    /* side "L" or "R", index in that column. Returns select / match / wrong / none; a wrong pair is marked
       wrong (and stays selected) until clearWrong() is called by the app's flash timer. */
    function select(w, side, index) {
      if (!w || w.phase !== "match" || (side !== "L" && side !== "R")) return { kind: "none" };
      var list = side === "L" ? w.left : w.right, item = list[index];
      if (!item || w.matched[side + index]) return { kind: "none" };
      if (side === "L") w.selL = index; else w.selR = index;
      if (w.selL < 0 || w.selR < 0) return { kind: "select" };
      var l = w.left[w.selL], r = w.right[w.selR];
      if (l.key === r.key) {
        w.matched["L" + w.selL] = true;
        w.matched["R" + w.selR] = true;
        w.selL = -1; w.selR = -1;
        return { kind: "match", done: allMatched(w) };
      }
      var ids = ["L" + w.selL, "R" + w.selR];
      w.wrong[ids[0]] = true; w.wrong[ids[1]] = true;
      return { kind: "wrong", ids: ids };
    }

    function clearWrong(w) {
      if (!w) return;
      w.wrong = {}; w.selL = -1; w.selR = -1;
    }

    /* the Skip key belongs to the first card of a warm-up the learner may skip, nowhere else */
    function skipAllowed(w) {
      return !!w && !!w.skip && w.phase === "card" && w.at === 0;
    }

    /* only a lesson has a warm-up; a review and the unit checkpoint start at their own step */
    function applies(kind) { return kind === "lesson"; }

    return {
      start: start, current: current, nextCard: nextCard, select: select, clearWrong: clearWrong,
      allMatched: allMatched, matchedCount: matchedCount, skipAllowed: skipAllowed, applies: applies
    };
  })();

  /* ---------- LoCourse.parts: the three parts a lesson runs in, and the cards of the review and the quiz ----------
     The pure model of the card shown before each part: one big part name, the one line under it, and the row of
     parts with the current one marked. No DOM, no PAD and no clock; the app draws the card with LoLearn.ui and
     passes its own words in. */
  var parts = (function () {
    var LESSON = ["warm", "scene", "practice"];

    function isPart(part) { return part === "warm" || part === "scene" || part === "practice" || part === "review" || part === "quiz"; }

    /* T: {partWarm, partScene, partPractice, partReview, partQuiz, partWarmSub, partPracticeSub, partReviewSub,
       partQuizSub}
       opts: {title, teach, due} — the lesson's title in the UI's language, how many words the warm-up teaches and
       how many sentences the review asks today */
    function card(part, T, opts) {
      var o = opts || {};
      if (!isPart(part)) part = "warm";
      /* the review and the unit quiz are not one of the lesson's three steps, so their cards have no row */
      var ids = part === "review" || part === "quiz" ? [] : LESSON.slice();
      function label(id) {
        return id === "warm" ? T.partWarm : id === "scene" ? T.partScene : id === "practice" ? T.partPractice
          : id === "quiz" ? T.partQuiz : T.partReview;
      }
      var sub;
      if (part === "warm") sub = fmt(T.partWarmSub || "", { n: o.teach || 0 });
      else if (part === "scene") sub = String(o.title || "");
      else if (part === "practice") sub = String(T.partPracticeSub || "");
      else if (part === "quiz") sub = String(T.partQuizSub || "");
      else sub = fmt(T.partReviewSub || "", { n: o.due || 0 });
      return {
        part: part, name: label(part), sub: sub,
        parts: ids.map(function (id) { return { id: id, label: label(id), on: id === part }; })
      };
    }

    return { LESSON: LESSON, card: card };
  })();

  /* ---------- LoCourse.map: the course's map ----------
     The app plays whatever units the course holds, each with its own lessons and its own unit quiz. This is the
     pure model of that map: the units (in the course's unit order), a unit's order (its lessons, then its test when
     it has two or more lessons), the trip's flat stops (so a path stone has one number across units), the first
     unfinished stop, the quiz's course, the notebook of one lesson's unit and the tip pad's sub line. No DOM, no
     PAD, no clock and no LoLearn. */
  var map = (function () {

    function testId(unit) { return "u" + unit + "-test"; }

    /* the units the course holds, each {unit, lessons, order, test}; a unit with two or more lessons ends in its
       test, and only the lessons whose objects the course really has are kept */
    function units(course) {
      var byId = {}, lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
      lessons.forEach(function (l) { if (isObj(l) && typeof l.id === "string") byId[l.id] = l; });
      var list = isObj(course) && Array.isArray(course.units) ? course.units : [], out = [];
      list.forEach(function (u) {
        if (!isObj(u) || typeof u.unit !== "number") return;
        var ids = (Array.isArray(u.lessons) ? u.lessons : []).filter(function (id) {
          return typeof id === "string" && !!byId[id];
        });
        var order = ids.slice(), test = "";
        if (ids.length >= 2) { test = testId(u.unit); order.push(test); }
        out.push({ unit: u.unit, lessons: ids, order: order, test: test });
      });
      return out;
    }
    function rec(units, unit) {
      var list = Array.isArray(units) ? units : [];
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].unit === unit) return list[i];
      return null;
    }

    /* the trip's stops, in the trip's unit order: every lesson (no 1..n within its unit) and then the test (no 0),
       each with one number for the whole path, so two units' first stones never share a target */
    function flat(units, tripNums) {
      var out = [], n = 0;
      (Array.isArray(tripNums) ? tripNums : []).forEach(function (unit) {
        var r = rec(units, unit);
        if (!r) return;
        r.lessons.forEach(function (id, i) {
          out.push({ n: n++, unit: unit, id: id, no: i + 1, test: false });
        });
        if (r.test) out.push({ n: n++, unit: unit, id: r.test, no: 0, test: true });
      });
      return out;
    }
    /* the first unfinished stop in trip order: the title's status and the path's way in */
    function firstUnfinished(units, tripNums, done) {
      var stops = flat(units, tripNums), d = Array.isArray(done) ? done : [];
      for (var i = 0; i < stops.length; i++) if (d.indexOf(stops[i].id) < 0) return stops[i];
      return null;
    }
    /* the course a unit's test asks: that unit's lessons only */
    function quizCourse(course, unit) {
      var byId = {}, lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
      lessons.forEach(function (l) { if (isObj(l) && typeof l.id === "string") byId[l.id] = l; });
      var r = rec(units(course), unit), list = [];
      if (r) r.lessons.forEach(function (id) { if (byId[id]) list.push(byId[id]); });
      return { lessons: list };
    }

    /* a lesson count in the UI's language: Chinese numerals for the Chinese app ("三课", "四课") */
    function numText(n, lang) {
      if (lang !== "zh") return String(n);
      var CN = ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
      return n >= 1 && n <= 10 ? CN[n] : String(n);
    }
    function lessonText(template, n, lang) { return fmt(template, { n: numText(n, lang) }); }

    /* the title's status: "1 Arrival · Lesson 2", the quiz's stop by its name, or all done */
    function status(stop, T, name) {
      if (!stop) return T.allDone;
      return name + " · " + (stop.test ? T.partQuiz : fmt(T.lessonAt, { n: stop.no }));
    }

    /* the notebook a lesson's art reads: its own unit's picks, never another unit's */
    function picksFor(picks, lesson) {
      if (!isObj(lesson) || typeof lesson.unit !== "number" || !isObj(picks)) return {};
      var p = picks["u" + lesson.unit];
      return isObj(p) ? p : {};
    }

    /* the money under a tip key: the caller's formatter, and the caller decides which stops have a bill (English
       travel: unit 4's, so another unit's tip pad shows the label alone) */
    function optionSub(unit, free, label, tipMoney) {
      var m = /^(\d+)%$/.exec(String(label || ""));
      if (free !== "tip" || !m || typeof tipMoney !== "function") return "";
      return tipMoney(Number(m[1]));
    }

    return {
      testId: testId, units: units, rec: rec, flat: flat,
      firstUnfinished: firstUnfinished, quizCourse: quizCourse,
      numText: numText, lessonText: lessonText, fmt: fmt, status: status,
      picksFor: picksFor, optionSub: optionSub
    };
  })();

  /* ---------- LoCourse.save: the save document's reader ----------
     No DOM, no PAD and no clock: the app hands in what PAD.load gave it, the course's order and its lesson ids,
     and gets back a clean document plus whether it may ever be written over. Save v1, unchanged. */
  var saveDoc = (function () {
    var V = 1;

    function blank() {
      return {
        srs: { boxes: {}, days: { last: "", streak: 0 } },
        prog: { les: [], goal: { day: "", n: 0 }, log: [] },
        picks: {}, seen: []
      };
    }

    function readSeen(saved, lessonIds) {
      var out = [], allowed = Array.isArray(lessonIds) ? lessonIds : [];
      (Array.isArray(saved) ? saved : []).forEach(function (id) {
        if (typeof id === "string" && allowed.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id);
      });
      return out;
    }

    function readPicks(saved) {
      var out = {};
      if (!isObj(saved)) return out;
      for (var u in saved) {
        if (!has(saved, u) || !/^u\d+$/.test(u) || !isObj(saved[u])) continue;
        var nb = {}, k, n = 0;
        for (k in saved[u]) {
          if (!has(saved[u], k)) continue;
          if (typeof saved[u][k] === "string" && saved[u][k] !== "") { nb[k] = saved[u][k]; n++; }
        }
        if (n) out[u] = nb;
      }
      return out;
    }

    /* the current shape from any save. `failed` is PAD.load's rejection: the caller must not guess or write.
       A save from a newer build is read as far as this one knows and canWrite is false, so it is never written
       over; a save that is not an object (junk) reads as blank and may be written over, as before. */
    function load(saved, failed, order, lessonIds) {
      var out = blank();
      if (failed) return { doc: out, newer: false, unreadable: true, canWrite: false };
      if (!isObj(saved)) return { doc: out, newer: false, unreadable: false, canWrite: true };
      var newer = typeof saved.v === "number" && saved.v > V;
      out.srs = LoLearn.srs.read(saved.srs);
      out.prog = LoLearn.progress.readProgress(saved.prog);
      /* an id this build's course does not have is junk (a dropped lesson would otherwise never stop counting) */
      var ord = Array.isArray(order) ? order : [];
      out.prog.les = out.prog.les.filter(function (id) { return ord.indexOf(id) >= 0; });
      out.picks = readPicks(saved.picks);
      out.seen = readSeen(saved.seen, lessonIds);
      return { doc: out, newer: newer, unreadable: false, canWrite: !newer };
    }

    return { V: V, blank: blank, load: load };
  })();

  /* ---------- LoCourse.quiz: a unit's quiz ----------
     A unit's last stop is not a stitched scene: it is ten questions drawn (seeded) from the four lessons' own
     phrases, each asked by one of the drill's review kinds (english, meaning, fill, order) from the phrase's source
     line, so a question never needs anything those lessons did not show. The kinds take turns, so every one of the
     four is on the quiz, and the four lessons are all asked; a missed question is the app's business (it asks it
     once more at the end). Pure: no DOM, no PAD and no clock, so a seed builds the same quiz. */
  var quiz = (function () {
    var COUNT = 10;                                              /* questions in the quiz */
    var KINDS = ["english", "meaning", "fill", "order"];         /* the drill's review kinds, in turn */

    /* each lesson's phrases, in a seeded order */
    function grouped(course, rng) {
      var out = [];
      var lessons = isObj(course) && Array.isArray(course.lessons) ? course.lessons : [];
      lessons.forEach(function (lesson) {
        if (!isObj(lesson)) return;
        var list = [];
        (Array.isArray(lesson.phrases) ? lesson.phrases : []).forEach(function (p) {
          if (isObj(p) && p.id) list.push({ lesson: lesson, phrase: p });
        });
        out.push(LoLearn.ex.shuffle(list, rng));
      });
      return out;
    }

    /* the phrases the quiz asks: the four lessons take turns, so every one is in it, up to COUNT */
    function pick(groups) {
      var out = [], more = true;
      while (more && out.length < COUNT) {
        more = false;
        groups.forEach(function (list) {
          if (list.length && out.length < COUNT) { out.push(list.shift()); more = true; }
        });
      }
      return out;
    }

    /* the quiz: [{ex, lesson}] in the order it asks them, and the kinds' order */
    function build(course, seed, lang) {
      var rng = LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0);
      var phrases = pick(grouped(course, rng)), order = LoLearn.ex.shuffle(KINDS.slice(), rng), list = [];
      phrases.forEach(function (rec, i) {
        var kind = order[i % order.length];
        var ex = drill.review(rec.lesson, rec.phrase, (isFinite(seed) ? Math.floor(seed) : 0) + i * 13, lang, kind);
        if (ex) list.push({ ex: ex, lesson: rec.lesson });
      });
      return { list: list, total: list.length, kinds: order };
    }

    return { COUNT: COUNT, KINDS: KINDS, build: build, start: build };
  })();

  /* ---------- LoCourse.art: the pens of a code-drawn scene ----------
     A scene is drawn into a 160 x 96 buffer of the four tones (0 ink, 1 dark, 2 mid, 3 paper) with rectangles,
     lines, discs and dithers only. These are the pens every course shares: the buffer's pen, a person from the
     waist up, a resting arm and a reaching one, steam, stars, an ellipse, and the serve moment's layout. The dish
     table itself stays with the course: serve(dishes) takes it and returns the four functions bound to it, so
     4-2's steak and another course's dishes sit down the same way. No DOM and no PAD. */
  var art = (function () {
    var INK = 0, DARK = 1, MID = 2, PAPER = 3;

    function pen(g) {
      function dot(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < g.W && y < g.H) g.buf[y * g.W + x] = c; }
      function rect(x, y, w, h, c) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) dot(i, j, c); }
      function frame(x, y, w, h, c) { rect(x, y, w, 1, c); rect(x, y + h - 1, w, 1, c); rect(x, y, 1, h, c); rect(x + w - 1, y, 1, h, c); }
      function box(x, y, w, h, fill) { rect(x, y, w, h, fill); frame(x, y, w, h, INK); }
      /* step 2: a checkerboard; step 4: a sparse grain */
      function dither(x, y, w, h, c, step) {
        for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++)
          if (step === 4 ? (i % 4 === 0 && j % 4 === ((i >> 2) & 1) * 2) : ((i + j) & 1) === 0) dot(i, j, c);
      }
      function line(x0, y0, x1, y1, c) {
        var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
        for (;;) { dot(x0, y0, c); if (x0 === x1 && y0 === y1) break; var e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      }
      function disc(cx, cy, r, c) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.6) dot(cx + i, cy + j, c); }
      /* digits 3 x 5, for prices and order numbers on screens in the scene */
      var DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
                 "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"];
      function digits(str, x, y, c) {
        String(str).split("").forEach(function (ch, k) {
          var d = DIG[+ch]; if (!d) return;
          for (var i = 0; i < 15; i++) if (d[i] === "1") dot(x + k * 4 + i % 3, y + Math.floor(i / 3), c);
        });
      }
      return { dot: dot, rect: rect, frame: frame, box: box, dither: dither, line: line, disc: disc, digits: digits };
    }

    /* a person from the waist up, head centre at (x, y). o: {hair: "bun" | "short" | "cap" | "long", shirt, apron, cap}
       They blink every few seconds and their mouth moves while they talk. Returns where the shoulders are. */
    function person(p, x, y, o, t, talk) {
      var top = y + 18, shirt = o.shirt === undefined ? MID : o.shirt;
      p.rect(x - 15, top, 31, 96 - top, shirt);
      p.rect(x - 16, top + 2, 1, 96, INK); p.rect(x + 16, top + 2, 1, 96, INK); p.rect(x - 14, top - 1, 29, 1, INK);
      p.rect(x - 15, top, 1, 2, INK); p.rect(x + 15, top, 1, 2, INK);
      if (o.apron !== undefined) {
        p.box(x - 8, top + 3, 17, 96, o.apron);
        p.rect(x - 8, top - 1, 2, 5, o.apron); p.rect(x + 7, top - 1, 2, 5, o.apron);
      }
      p.box(x - 3, y + 11, 7, 8, PAPER);                    /* neck */
      p.disc(x, y, 11, INK); p.disc(x, y + 1, 10, PAPER);   /* head */
      var hair = o.hair || "short";
      if (hair === "cap") {
        p.rect(x - 11, y - 12, 23, 8, o.cap === undefined ? DARK : o.cap); p.frame(x - 11, y - 12, 23, 8, INK);
        p.rect(x - 16, y - 5, 18, 2, INK);                  /* the brim, to the left */
        p.rect(x + 9, y - 4, 3, 4, INK);
      } else {
        p.rect(x - 11, y - 11, 23, 7, INK); p.rect(x - 11, y - 4, 4, 6, INK); p.rect(x + 8, y - 4, 4, 4, INK);
        p.rect(x - 2, y - 5, 6, 2, INK);
        if (hair === "bun") p.rect(x + 9, y - 13, 5, 5, INK);
        if (hair === "long") { p.rect(x - 12, y - 2, 3, 16, INK); p.rect(x + 10, y - 2, 3, 16, INK); }
      }
      /* the face: mood "" (a smile), "beam" (eyes shut in arcs, a wide smile), "sulk" (brows down, mouth turned down),
         "frozen" (a straight mouth that stays still, a drop of sweat) */
      var mood = o.mood || "", blink = (t % 3400) < 140, open = talk && mood !== "frozen" && Math.floor(t / 160) % 2 === 0;
      if (mood === "beam") { [-5, 4].forEach(function (ex) { p.dot(x + ex - 1, y + 1, INK); p.rect(x + ex, y, 2, 1, INK); p.dot(x + ex + 2, y + 1, INK); }); }
      else if (blink && mood !== "frozen") { p.rect(x - 6, y + 1, 4, 1, INK); p.rect(x + 3, y + 1, 4, 1, INK); }
      else { p.rect(x - 5, y, 2, 3, INK); p.rect(x + 4, y, 2, 3, INK); }
      if (mood === "sulk") { p.line(x - 7, y - 3, x - 3, y - 2, INK); p.line(x + 8, y - 3, x + 4, y - 2, INK); }
      if (open) p.rect(x - 1, y + 5, 4, 3, INK);
      else if (mood === "beam") { p.rect(x - 3, y + 5, 7, 2, INK); p.rect(x - 2, y + 7, 5, 1, INK); }
      else if (mood === "sulk") { p.rect(x - 2, y + 6, 5, 1, INK); p.dot(x - 3, y + 7, INK); p.dot(x + 3, y + 7, INK); }
      else if (mood === "frozen") { p.rect(x - 3, y + 6, 7, 1, INK); p.rect(x + 13, y - 1, 2, 3, MID); p.dot(x + 13, y - 2, MID); p.frame(x + 12, y - 1, 4, 4, INK); }
      else { p.rect(x - 2, y + 6, 5, 1, INK); p.dot(x - 3, y + 5, INK); p.dot(x + 3, y + 5, INK); }
      p.rect(x - 8, y + 4, 2, 1, MID); p.rect(x + 7, y + 4, 2, 1, MID);
      return { top: top };
    }

    /* a forearm resting on a surface at y, the hand at hx */
    function restArm(p, hx, y) { p.box(hx, y - 8, 6, 8, MID); p.box(hx - 1, y - 3, 8, 4, PAPER); }
    /* an arm reaching left to (hx, hy) from the shoulder at sx */
    function reach(p, sx, hx, hy) { p.box(hx + 4, hy, sx - hx - 4, 6, MID); p.box(hx, hy - 1, 6, 8, PAPER); }

    function steam(p, x, y, t, c) {
      var col = c === undefined ? PAPER : c;
      for (var k = 0; k < 3; k++) {
        var ph = ((t / 90) + k * 6) % 18;
        var yy = y - ph, xx = x + k * 3 + Math.round(Math.sin((t / 260) + k * 2 + ph / 3) * 1.5);
        if (ph < 15) { p.dot(xx, yy, col); p.dot(xx, yy - 1, col); if (ph < 9) p.dot(xx + 1, yy - 2, col === PAPER ? MID : DARK); }
      }
    }

    /* little stars popping round a head at (x, y): four points that twinkle in turn */
    function stars(p, x, y, t) {
      [[-18, -10], [16, -14], [-14, 6], [19, 2]].forEach(function (d, k) {
        var on = Math.floor(t / 180 + k) % 3, cx = x + d[0], cy = y + d[1];
        if (on === 0) return;
        var r = on === 2 ? 3 : 1;
        p.rect(cx - r, cy, 2 * r + 1, 1, INK); p.rect(cx, cy - r, 1, 2 * r + 1, INK); if (on === 2) p.rect(cx - 1, cy - 1, 3, 3, INK);
      });
    }

    /* ---- the serve moment: a close-up of the table, seen from just above ----
       The whole 160 x 96 picture is the table, and every dish is drawn big, 36-50 px wide. Each dish's box is
       [cx - w/2, cx + w/2] x [base - h, base]; spots(show, t) hands those boxes to the app as targets. The dish
       table is the course's: `w` and `h` size the box, `hot` sends steam up, `draw(p, cx, base, t, picks)` paints. */
    function ellipse(p, cx, cy, rx, ry, c) {
      for (var j = -ry; j <= ry; j++) {
        var k = 1 - (j * j) / (ry * ry);
        if (k < 0) continue;
        var half = Math.round(rx * Math.sqrt(k));
        p.rect(cx - half, cy + j, 2 * half + 1, 1, c);
      }
    }

    /* the serve layout, bound to one course's dish table */
    function serve(dishes) {
      var DISHES = isObj(dishes) ? dishes : {};
      /* where the dishes sit, and when each is set down: 1-3 in a row, 4 as two rows of two, never overlapping */
      var SERVE_GAP = 6;         /* boxes 6 apart; their spots pad 2 each, so the targets keep 2 px between them */
      function serveBoxes(items) {
        var list = (Array.isArray(items) ? items : []).slice(0, 4), rows, out = [], n = 0;
        function width(it) { return (DISHES[it] || { w: 40 }).w; }
        function height(it) { return (DISHES[it] || { h: 30 }).h; }
        var oneRow = 0;
        list.forEach(function (it) { oneRow += width(it); });
        oneRow += SERVE_GAP * Math.max(0, list.length - 1);
        if (list.length <= 3 && oneRow <= 156) rows = [list];
        else { var half = Math.ceil(list.length / 2); rows = [list.slice(0, half), list.slice(half)]; }
        rows.forEach(function (row, r) {
          var total = SERVE_GAP * Math.max(0, row.length - 1), x, base;
          row.forEach(function (it) { total += width(it); });
          x = Math.max(2, Math.floor((160 - total) / 2));
          base = rows.length === 1 ? 84 : r === 0 ? 46 : 94;
          row.forEach(function (it) {
            var w = width(it), h = height(it);
            out.push({ i: n++, item: it, x: x, y: base - h, w: w, h: h, cx: x + Math.floor(w / 2), base: base });
            x += w + SERVE_GAP;
          });
        });
        return out;
      }
      /* the dishes already set down at t (0, .75, 1.5, 2.25 s), each lowered 6 px onto the table */
      function servePlace(items, t) {
        return serveBoxes(items).map(function (b) {
          var land = b.i * 750, drop = 0;
          if (t < land) return null;
          if (t < land + 260) drop = 6 - Math.round(6 * (t - land) / 260);
          return { i: b.i, item: b.item, x: b.x, y: b.y, w: b.w, h: b.h, cx: b.cx, base: b.base, drop: drop, at: land };
        }).filter(Boolean);
      }
      function serveSpots(items, t) {
        return servePlace(items, t).map(function (d) {
          return { i: d.i, item: d.item, x: d.x - 2, y: d.y - d.drop - 2, w: d.w + 4, h: d.h + 4 };
        });
      }
      function serveDraw(p, items, t, picks) {
        var placed = servePlace(items, t);
        for (var i = 0; i < placed.length; i++) {
          var d = placed[i], def = DISHES[d.item];
          if (def) def.draw(p, d.cx, d.base - d.drop, t, picks);
          else { p.box(d.cx - 12, d.base - 10, 25, 10, PAPER); p.frame(d.cx - 12, d.base - 10, 25, 10, INK); }
          if (def && def.hot && t > d.at + 300) steam(p, d.cx - 2, d.y - 2 - d.drop, t, MID);
        }
        return placed;
      }
      return { serveBoxes: serveBoxes, servePlace: servePlace, serveSpots: serveSpots, serveDraw: serveDraw };
    }

    return {
      pen: pen, person: person, restArm: restArm, reach: reach,
      steam: steam, stars: stars, ellipse: ellipse, serve: serve
    };
  })();

  /* ---------- LoCourse.app: one course's flow and screens ----------
     The whole phone app a scene course needs: one canvas over the stage in the four tones, lo-title's card,
     the path, the warm-up, the scene's play, the practice, the photo card, the phrasebook, the daily review,
     a unit's quiz, the quit box and the save. The course hands in its data (course, trip, words), its art
     (scenes, cover), its profile and what only it knows (ext); the app reads its own words from words[lang].
     The body below is english-travel's src/app.js moved here as it was: Play, Drill, Warmup, Parts, CourseMap,
     SaveDoc and UnitTest are this library's modules, and COURSE, TRIP, TXT, Scenes, TITLE_COVER and KEY are the
     caller's objects. It hands the views what the course's data has: a scene's `line.py`, a key's `py`, a pick's
     `ex.py` and its options' `py`, a teaching card's `py` and its hook line (`words[lang].hookLike` fills the
     hook in, "like \"{hook}\""; a course without that word shows the hook bare), and an order or fill's tilesPy.
     Its ext hooks, all optional:
       optionSub(unit, free, label, picks)  the line under a tip key ("" for none)
       totalLine(lessonId, T, picks)   the line to keep after a tip ("" for none)
       receipt {on(state), data(picks), draw(scr, picks)}   the check's card: when, what and how it is drawn
       dishLabel(item), dishLines(item) a dish's name and the lines of its label card
       pickKey(line), pickValue(line, opt, value)            play's notebook hooks (see the header)
       drills                        the course's own exercise types (see the header)
     Without one the app still works: no receipt, no money line, a label that is the item.
     opts.big (0.5.0, optional) is a second bitmap font handed to LoLearn.ui.create as its opts.big: the Japanese
     course's 16-dot DotGothic16 letters lopix12 lacks, ー and kanji like 焼 (src/ja16.js, tools/kana16.mjs --app). A
     line holding one of its letters is typed in the phone's font at every scale, so no letter is ever blank. */
  function app(opts) {
  "use strict";

  /* what the course hands in: its data, its scene art and the hooks only it knows */
  var O = opts || {};
  /* the UI language, read once: a "ui" profile's gloss follows it (see setup) */
  var LANG = (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh";
  setup({ profile: O.profile, ext: O.ext, lang: LANG });
  var Play = play, Drill = drill, Warmup = warm, Parts = parts, CourseMap = map, SaveDoc = saveDoc, UnitTest = quiz;
  var COURSE = O.course, TRIP = O.trip || [];
  var Scenes = O.scenes || {}, TITLE_COVER = O.cover;

  var KEY = O.key || "";
  var SAVE_V = SaveDoc.V;
  var SAY_GAP = 1100;          /* the runtime lets an app speak once a second; a call sooner is never queued */

  /* every word of the app's own chrome; the course's own Chinese lines stay Chinese in either UI (design 1) */
  var TXT = (O.words || {})[LANG] || {};
  var TT = (function () { var t = {}, k; for (k in TXT) if (has(TXT, k)) t[k] = TXT[k]; t.lang = "zh"; return t; })();

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return vars && has(vars, k) ? String(vars[k]) : ""; }); }
  function sfx(name) { if (typeof PAD !== "undefined" && PAD.sfx) PAD.sfx(name); }
  function clamp(n, lo, hi) { return n < lo ? lo : n > hi ? hi : n; }
  function today() { return LoLearn.srs.dayKey(new Date()); }

  /* ---------- the course: whatever units COURSE.units holds, each with its own lessons and quiz ---------- */
  var LESSONS = (typeof COURSE !== "undefined" && COURSE && Array.isArray(COURSE.lessons)) ? COURSE.lessons : [];
  var BY_ID = {};
  LESSONS.forEach(function (l) { if (l && l.id) BY_ID[l.id] = l; });
  var LESSON_IDS = LESSONS.map(function (l) { return l.id; });
  /* every phrase of the course, in course order, and the way back from a review's phrase id */
  var PHRASES = [], PHRASE_OF = {};
  LESSONS.forEach(function (l) {
    (Array.isArray(l.phrases) ? l.phrases : []).forEach(function (p) {
      if (!p || !p.id) return;
      var rec = { lesson: l, phrase: p };
      PHRASES.push(rec);
      PHRASE_OF[p.id] = rec;
    });
  });
  /* the whole trip, unit by unit; a unit without lessons is a sign until its lessons arrive */
  var TRIP_NUMS = TRIP.map(function (u) { return u.n; });
  /* the course's units (each lesson, then its quiz when it has two or more), and the trip's flat stops */
  var UNITS = CourseMap.units(COURSE);
  var STOPS = CourseMap.flat(UNITS, TRIP_NUMS);
  /* the save's order: every stop of every unit, so an old save's ids stay its own */
  var ORDER = [];
  UNITS.forEach(function (u) { u.order.forEach(function (id) { ORDER.push(id); }); });

  function tripOf(n) {
    for (var i = 0; i < TRIP.length; i++) if (TRIP[i].n === n) return TRIP[i];
    return null;
  }
  function unitRec(n) { return CourseMap.rec(UNITS, n); }
  function unitOrder(n) { var r = unitRec(n); return r ? r.order : []; }
  function unitLessons(n) { var r = unitRec(n); return r ? r.lessons : []; }
  function testOf(n) { var r = unitRec(n); return r ? r.test : ""; }
  /* the unit of the lesson being played (or of the quiz being taken), 0 outside a run */
  function runUnit() {
    var l = run && run.playOf ? BY_ID[run.playOf] : null;
    if (l && typeof l.unit === "number") return l.unit;
    return run && typeof run.unit === "number" ? run.unit : 0;
  }
  /* a unit's name on the path and the title ("4 吃" / "4 Eating") */
  function tripName(n) {
    var u = tripOf(n);
    return u ? u.n + " " + (LANG === "en" ? u.en : u.zh) : String(n);
  }

  /* ---------- the save: {v, srs, prog, picks, seen}; junk is dropped, never written before the first read ---------- */
  var data = SaveDoc.blank();
  var loaded = false, settled = false, saveBlocked = false, notice = "";
  var screen = "title";
  var PM = { scroll: 0, blink: true, keys: false, focus: "", center: true, maxScroll: 0, path: null };
  var PB = { scroll: 0, maxScroll: 0, sel: 0, rows: [], total: 0 };
  var titleRow = 0, titleCanvas = null, titleMenu = null, titleSig = "";
  var run = null;
  /* leaving (lo-learn 0.4.0, runtime 1.9.0): the runtime's ◂ is this app's back key on every screen but the title,
     and HOME must be held while a lesson is half done. Then no screen draws a quit cross of its own (two backs a
     finger apart were mixed up; owner, 2026-12-01). On an older runtime nothing changes. */
  var NOQUIT = LoLearn.leave.supported();
  var Views = {};
  Object.keys(LoLearn.views).forEach(function (k) {
    var v = LoLearn.views[k];
    Views[k] = typeof v !== "function" ? v : function (s, m, T) { if (m) m.noQuit = NOQUIT; return v(s, m, T); };
  });
  /* only a lesson or a unit test half done loses anything: a review keeps every answer, a finished one is saved */
  function syncLeave() {
    var busy = screen === "run" && !!run && run.kind !== "review" && run.step !== "done" && run.step !== "photo";
    LoLearn.leave(screen === "title" ? null : onBack, busy ? quitSub() : null);
  }
  function onBack() {
    var t = byTouch;
    onKey("b");
    byTouch = t;
  }
  var scr = null, canvas = null, targets = [], guard = null, guardKey = "";
  var byTouch = false, drag = null, blinkTimer = null, raf = 0, lastPaintAt = 0, warmTimer = null, warmSayTimer = null, drawnDialog = null;

  /* the quit box's second line: a review keeps what was answered, a lesson is not saved. TT is the table the
     kit's views draw from, so its value follows the run too (the app's own dialog calls quitSub()). */
  function quitSub() { return run && run.kind === "review" ? TXT.quitSubR : TXT.quitSub; }
  Object.defineProperty(TT, "quitSub", { get: quitSub, enumerable: true, configurable: true });

  function save() {
    if (!loaded || saveBlocked) return;
    if (typeof PAD === "undefined" || !PAD.save) return;
    PAD.save(KEY, {
      v: SAVE_V,
      srs: { boxes: data.srs.boxes, days: data.srs.days },
      prog: { les: data.prog.les, goal: data.prog.goal, log: data.prog.log },
      picks: data.picks,
      seen: data.seen
    });
  }
  function applyLoad(res) {
    data = res.doc;
    saveBlocked = !res.canWrite;
    loaded = !res.unreadable;
    notice = res.unreadable ? TXT.unreadable : "";
    settled = true;
    render();
  }

  /* ---------- the phone's English voice ----------
     PAD.say speaks once a second and answers "unavailable" to a call inside that second, so the app never calls
     twice inside SAY_GAP and never queues: a line that comes too soon is simply not read. Only two misses in a
     row, each with the gap respected, count as no voice; the session then goes quiet and skips its questions by ear. */
  var lastSay = -1e9, sayMisses = 0, voiceOk = true;
  function voiceApi() {
    return typeof PAD !== "undefined" && !!PAD.say && !!PAD.say.languages && PAD.say.languages.indexOf(P.say.lang) >= 0;
  }
  function hasVoice() { return voiceOk && voiceApi(); }
  function voiceOn() { return hasVoice() && !!run && !run.noAudio; }
  function say(text, asked) {
    if (!text) return false;
    if (!hasVoice()) {
      if (asked && typeof PAD !== "undefined" && !PAD.say) notice = TXT.legacy;
      return false;
    }
    if (!asked && run && run.noAudio) return false;
    var now = Date.now();
    /* never queued: the older line keeps its second; false says the call did not go out */
    if (now - lastSay < SAY_GAP) return false;
    lastSay = now;
    PAD.say(text, P.say).then(function (r) {
      if (r === "unavailable") {
        sayMisses += 1;
        if (sayMisses >= 2) noVoice();
      } else {
        sayMisses = 0;
        voiceOk = true;
      }
    }, function () { sayMisses += 1; });
    return true;
  }
  function noVoice() {
    voiceOk = false;
    notice = TXT.noVoice;
    if (!run) return;
    if (run.step === "drill" && run.phase === "ask") goQuiet();
    else { run.noAudio = true; render(); }
  }
  /* an english question's sentence is read once the learner is right, never while it shows. PAD.say refuses a
     call inside its second, so one timer tries again after the gap — for that answer, and nothing else. */
  var drillSayTimer = null;
  function stopDrillSay() { if (drillSayTimer) { clearTimeout(drillSayTimer); drillSayTimer = null; } }
  function sayAnswer(ex) {
    if (!ex || !ex.say || !voiceOn()) return;
    if (say(ex.say)) { stopDrillSay(); return; }
    var wait = Math.max(80, lastSay + SAY_GAP - Date.now() + 20);
    stopDrillSay();
    drillSayTimer = setTimeout(function () {
      drillSayTimer = null;
      if (!run || run.step !== "drill" || run.phase !== "fb" || run.dialog || run.ex !== ex) return;
      say(ex.say);
    }, wait);
  }

  /* ---------- the scene: a 160 x 96 picture drawn every frame while a scene shows ---------- */
  var PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96) };
  var PEN = { W: 160, H: 96, buf: PIC.px };
  function talkNow() {
    if (!run || run.step !== "play" || !run.moment) return null;
    if (run.moment.talk) return run.moment.who === "you" ? "you" : run.moment.who;
    if (Date.now() < run.talkUntil) return run.talkWho;
    return null;
  }
  function drawPicture(name, act, still, at) {
    var sc = name ? Scenes[name] : null;
    if (!sc) return null;
    /* the serve act keeps its dishes after the moment: the table is still full while the next lines play */
    var show = act === "serve" && run && run.served ? run.served : null;
    var t = at !== undefined ? at : still ? (show ? 6000 : 0) : show ? serveTime() : Math.max(0, Date.now() - (run ? run.sceneT0 : 0));
    PIC.px.fill(3);
    sc.draw(PEN, t, { talk: still ? null : talkNow(), act: act || "", show: show, picks: scenePicks() });
    return PIC;
  }
  /* the notebook the drawings read: Play's first value for every branch under the learner's saved picks of the
     lesson's own unit, so a cup or a bag and resolveShow agree even before the learner has answered in this run */
  function scenePicks() {
    if (run && run.play) return Play.resolvedPicks(run.play);
    return CourseMap.picksFor(data.picks, run && run.playOf ? BY_ID[run.playOf] : null);
  }
  /* ms since the meal started arriving (the serve moment's own clock, not the scene's) */
  function serveTime() { return Math.max(0, Date.now() - (run && run.serveT0 ? run.serveT0 : 0)); }

  /* the play's own progress row: the lines behind us out of the lesson's lines */
  function playTotal() {
    if (run && run.step === "warm" && run.warm) return run.warm.total;
    var l = run && run.playOf ? BY_ID[run.playOf] : null;
    return l ? l.lines.length : 0;
  }
  function playDone() {
    if (run && run.step === "warm" && run.warm) {
      return run.warm.at + (run.warm.phase === "match" && Warmup.allMatched(run.warm) ? 1 : 0);
    }
    var t = playTotal();
    return run && run.play ? clamp(t - run.play.queue.length, 0, t) : 0;
  }

  /* ---------- the check: when the course's own check shows, and what it says ----------
     A price, a tax, a tip, a receipt and a dish's name all belong to the course, never here: every one of them
     goes through the caller's ext, and without the hook the screen simply has no check. */
  function receiptOn() {
    if (!run || !EXT.receipt || typeof EXT.receipt.on !== "function") return false;
    return !!EXT.receipt.on({
      unit: runUnit(), step: run.step,
      lineAct: run.play && run.play.line ? run.play.line.act : ""
    });
  }
  function receiptData() {
    if (!EXT.receipt || typeof EXT.receipt.data !== "function") return null;
    return EXT.receipt.data(data.picks);
  }

  function speakerName(who, lesson) {
    if (who === "you") return TXT.you;
    var cast = lesson && isObj(lesson.cast) ? lesson.cast[who] : null;
    if (!cast) return who || "";
    return LANG === "en" ? (cast.en || cast.zh || who) : (cast.zh || cast.en || who);
  }
  /* the speech box's line: the target, its reading when the course has one, and the gloss */
  function sceneLine(name, cur) {
    var line = { name: name, en: cur.en || "", zh: cur.zh || "" };
    if (P.reading && cur.py) line.py = cur.py;
    return line;
  }
  function localized(title) {
    if (!isObj(title)) return "";
    return LANG === "en" ? (title.en || title.zh || "") : (title.zh || title.en || "");
  }

  /* ---------- one picture band and one speech box for a lesson (kit 0.5.0) ----------
     Every line of a lesson used to work its own picture band out, so the picture changed height and the box and the
     keys moved between two lines of one lesson; on a tall phone the "tap to go on" line sank to the foot. The screens
     a lesson draws with scene() are listed once, LoLearn.views.scenePlan works the band, the box and the keys' row
     out for this screen size, and every one of them draws that. */
  function sceneScreens(lesson) {
    var out = [];
    function text(o) {
      var l = { name: "", en: String(o[P.target] === undefined ? "" : o[P.target]), zh: String(o[P.gloss] === undefined ? "" : o[P.gloss]) };
      if (P.reading && o[P.reading]) l.py = String(o[P.reading]);
      return l;
    }
    function key(o, py) {
      var k = { text: String(o[P.target] === undefined ? "" : o[P.target]) };
      if (P.reading && py) k.py = String(py);
      return k;
    }
    /* the line a learner's pick becomes: the sentence and the gloss the play shows, with its reading when the
       course has one (an alt without a gloss of its own keeps the line's) */
    function said(l, o) {
      var out = { name: "", en: String(l[P.target] === undefined ? "" : l[P.target]), zh: String(l[P.gloss] === undefined ? "" : l[P.gloss]) };
      if (isObj(o)) {
        if (o[P.target] !== undefined) out.en = String(o[P.target]);
        if (o[P.gloss] !== undefined) out.zh = String(o[P.gloss]);
      }
      var py = isObj(o) && o[P.reading] !== undefined ? o[P.reading] : l[P.reading];
      if (P.reading && py) out.py = String(py);
      return out;
    }
    function options(list) {
      (Array.isArray(list) ? list : []).forEach(function (o) {
        if (!isObj(o)) return;
        if (isObj(o.react)) line(o.react);
        options(o.more);
        (Array.isArray(o.then) ? o.then : []).forEach(line);
      });
    }
    function line(l) {
      if (!isObj(l)) return;
      (Array.isArray(l.then) ? l.then : []).forEach(line);
      options(l.options);
      /* the serve moment and a free pad (a menu, the tip) have screens of their own, not scene()'s */
      if (l.who === "scene" || l.free) return;
      var alts = Array.isArray(l.alts) && l.alts.length > 0;
      if (l.who === "you" && (alts || Array.isArray(l.wrong) && l.wrong.length)) {
        /* the learner's turn: the hint line in the box (no gloss) and the keys to answer it with. Every key is
           measured with the reading the screen draws under it (a player hands each choice its `py`), so the plan
           reserves the pinyin rows; with profiles.en there is no reading and nothing changes. */
        var keys = [key(l, l[P.reading])];
        if (alts) l.alts.forEach(function (a) { if (isObj(a)) keys.push(key(a, a[P.reading])); });
        if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) {
          if (!isObj(w)) return;
          keys.push(key(w, w[P.reading]));
          /* a wrong key's reply is a line of its own, shown with no keys */
          if (isObj(w.oops)) out.push({ line: text(w.oops), choices: [] });
        });
        var hint = { name: "", en: String(l[P.target] === undefined ? "" : l[P.target]), zh: "" };
        if (P.reading && l[P.reading]) hint.py = String(l[P.reading]);
        out.push({ line: hint, choices: keys });
        /* and the line the pick becomes, with its gloss: the play shows it as the learner's own sentence, so the
           lesson's one box must hold it as well (C1d: a said sentence and its gloss left the box) */
        out.push({ line: said(l, null), choices: [] });
        if (alts) l.alts.forEach(function (a) { if (isObj(a)) out.push({ line: said(l, a), choices: [] }); });
        return;
      }
      out.push({ line: text(l), choices: [] });
    }
    (lesson && Array.isArray(lesson.lines) ? lesson.lines : []).forEach(line);
    return out;
  }

  /* the plans, one for each lesson and stage size; a new stage (a rotation, a resize) drops them all */
  var LAYOUTS = {};
  function layoutFor(lesson, pic) {
    if (!lesson || !scr) return null;
    var k = "s" + (lesson.id || "") + "|" + scr.W + "x" + scr.H + "|p" + (pic && pic.h ? Math.floor(pic.h) : 0), lay = LAYOUTS[k];
    if (!lay) { lay = LoLearn.views.scenePlan(scr, sceneScreens(lesson), pic); LAYOUTS[k] = lay; }
    return lay;
  }
  /* a reply screen (a drill a course brings) has no picture; its keys are sentences of the lessons the run asks from,
     so one three-key screen of the longest of them sizes its row */
  function replyLayout() {
    if (!scr) return null;
    var ids = (run && run.ids) || [], k = "r" + ids.join(",") + "|" + scr.W + "x" + scr.H, lay = LAYOUTS[k], screens = [];
    if (lay) return lay;
    ids.forEach(function (id) {
      var l = BY_ID[id], own, best = null, kk;
      if (!l) return;
      own = sceneScreens(l);
      screens = screens.concat(own);
      own.forEach(function (sc) { if (!best || sc.line.en.length > best.line.en.length) best = sc; });
      if (!best) return;
      kk = { text: best.line.en };
      if (best.line.py) kk.py = best.line.py;
      screens.push({ line: best.line, choices: [kk, kk, kk] });
    });
    lay = LoLearn.views.scenePlan(scr, screens, null);
    LAYOUTS[k] = lay;
    return lay;
  }

  /* ---------- the lesson run ---------- */
  function startRun(ids, kind) {
    stopBlink();
    run = {
      kind: kind, ids: ids.slice(), at: 0, step: "part", part: "", due: null, seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: ids[0] || "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      serveT0: 0, served: null, serveSel: -1, serveBoxes: null, labelBox: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0 }, total: 0, done: 0, act: "", scene: "", photo: null, totalLine: "",
      warm: null, warmSaid: -1, warmGuard: 0
    };
    screen = "run";
    notice = "";
    /* a new session listens again: a phone that would not speak last time gets a fresh try, and a runtime with
       no PAD.say at all goes straight to reading */
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("warm");
  }
  function stopWarmTimer() { if (warmTimer) { clearTimeout(warmTimer); warmTimer = null; } }
  function stopWarmSayTimer() { if (warmSayTimer) { clearTimeout(warmSayTimer); warmSayTimer = null; } }
  /* the English is said once on show. If PAD.say's once-a-second gap swallowed the call, one timer tries again
     after the gap; a screen change or another card clears it. noAudio means no automatic call at all. */
  function sayWarmCard() {
    if (!run || run.step !== "warm" || !voiceOn()) { stopWarmSayTimer(); return; }
    var c = Warmup.current(run.warm);
    if (c.kind !== "card" || !c.card || run.warmSaid === c.index) { stopWarmSayTimer(); return; }
    if (say(c.card.en)) {
      run.warmSaid = c.index;
      stopWarmSayTimer();
      return;
    }
    var wait = Math.max(80, lastSay + SAY_GAP - Date.now() + 20);
    stopWarmSayTimer();
    warmSayTimer = setTimeout(function () {
      warmSayTimer = null;
      if (!run || run.step !== "warm") return;
      var now = Warmup.current(run.warm);
      if (now.kind !== "card" || !now.card || run.warmSaid === now.index) return;
      sayWarmCard();
    }, wait);
  }
  /* ---------- the card between the parts ----------
     A lesson runs in three parts (warm-up, scene, practice) and the daily review is its own one; before each,
     the app shows a card that names it, says one line about it and marks it in a row of the parts. A tap or A
     goes on, never a clock: the learner decides when the next part starts. */
  function showPart(part) {
    if (!run) return;
    run.step = "part";
    run.part = part;
    run.dialog = false; run.keys = false; run.focus = "";
    stopWarmTimer();
    stopWarmSayTimer();
    stopDrillSay();
    render();
  }
  function partNext() {
    if (!run || run.step !== "part") return;
    sfx("tap");
    if (run.part === "warm") { startWarm(run.ids[0]); return; }
    if (run.part === "scene") { startPlay(run.playOf || run.ids[0]); return; }
    if (run.part === "practice") { startDrill(); return; }
    if (run.part === "review") { beginReview(); return; }
    if (run.part === "quiz") { beginQuiz(); return; }
  }
  /* the card's words: the part's name, its one line, and the row of the lesson's three parts (none for the
     review, which is not one of them). The quiz's line takes the unit's own lesson count. */
  function partText() {
    if (!run || run.part !== "quiz") return TT;
    var t = {}, k;
    for (k in TT) if (has(TT, k)) t[k] = TT[k];
    t.partQuizSub = CourseMap.lessonText(TXT.partQuizSub, unitLessons(run.unit).length, LANG);
    return t;
  }
  function partCard() {
    var lesson = BY_ID[(run && (run.playOf || run.ids[0]))] || null;
    return Parts.card(run ? run.part : "warm", partText(), {
      title: lesson ? localized(lesson.title) : "",
      teach: lesson && Array.isArray(lesson.teach) ? lesson.teach.length : 0,
      due: run && run.due ? run.due.length : 0
    });
  }

  /* a lesson starts with its warm-up: a card per teach item, then one match board, then the scene */
  function startWarm(id) {
    var lesson = BY_ID[id];
    if (!lesson) { leaveRun(); return; }
    run.playOf = id;
    /* only a lesson has a warm-up: reviews and the unit quiz go straight to their own start */
    if (!Warmup.applies(run.kind)) { showPart("scene"); return; }
    run.warm = Warmup.start(lesson, run.seed, data.prog.les.indexOf(id) >= 0);
    if (!run.warm.cards.length) { showPart("scene"); return; }
    run.step = "warm";
    run.total = run.warm.total;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    run.warmSaid = -1;
    stopWarmSayTimer();
    sayWarmCard();
    render();
  }
  function startPlay(id) {
    var lesson = BY_ID[id];
    if (!lesson) { leaveRun(); return; }
    stopWarmTimer();
    stopWarmSayTimer();
    run.step = "play";
    run.warm = null;
    run.playOf = id;
    run.act = "";                 /* every scene starts at the lesson's own first act */
    run.play = Play.start(lesson, data.picks["u" + lesson.unit] || {}, (run.seed + run.at * 37) >>> 0);
    run.sceneT0 = Date.now();
    run.talkUntil = 0; run.talkWho = null;
    run.dialog = false; run.keys = false; run.focus = "";
    syncMoment();
    render();
  }
  /* the moment just changed: what the other person says is read once, and their mouth keeps moving a moment */
  function syncMoment() {
    var cur = Play.current(run.play);
    run.moment = cur;
    run.serveSel = -1;
    run.serveBoxes = null;
    run.labelBox = null;
    /* the photo card keeps the last act that was the room, never the dish close-up */
    if (cur && cur.act && cur.act !== "serve") run.act = cur.act;
    if (cur && cur.kind === "cut") {
      run.cutT0 = Date.now();               /* the beat's own clock: about CUT_MS of picture, a tap goes on sooner */
      run.served = null;
    } else if (cur && cur.kind === "serve") {
      run.serveT0 = Date.now();
      run.served = cur.show.map(function (d) { return d.item; });
    } else if (!cur || cur.act !== "serve") {
      run.served = null;
    }
    if (cur && cur.talk) {
      run.talkUntil = Date.now() + 1200;
      run.talkWho = cur.who;
      if (cur.en) say(cur.en);
    }
  }
  function storePicks() {
    var lesson = BY_ID[run.playOf];
    if (!lesson) return;
    data.picks["u" + lesson.unit] = Play.picks(run.play);
    save();
  }
  function advancePlay(choice) {
    if (!run || run.step !== "play") return;
    var before = run.moment;
    /* a branch's answer is the unit notebook's pick, saved like a menu's (the serve later reads it) */
    var branchPick = before && before.kind === "choice" && run.play.line ? run.play.line.pick : "";
    Play.answer(run.play, choice);
    if (before && before.kind === "free") {
      storePicks();
      /* a tip: the next card carries what was actually paid, tax and tip included, when the course has a check */
      if (before.free === "tip" && typeof EXT.totalLine === "function") {
        var totalLine = EXT.totalLine(run.playOf, TXT, data.picks);
        if (totalLine) run.totalLine = totalLine;
      }
    } else if (branchPick && run.play.line && run.play.line.said) {
      storePicks();
    }
    var next = Play.current(run.play);
    if (next.kind === "end") { endPlay(); return; }
    syncMoment();
    render();
  }
  function endPlay() {
    var lesson = BY_ID[run.playOf];
    var cur = Play.current(run.play);
    /* the photo card shows the room at its last act; a "serve" act there would be the dish close-up */
    if (cur.act && cur.act !== "serve") run.act = cur.act;
    if (lesson) run.scene = lesson.scene;
    storePicks();
    showPart("practice");
  }

  /* ---------- the drill: the lesson's questions, a miss asked once more at the end ---------- */
  function makeSession(pairs, seed) {
    var list = pairs.slice(), at = 0, misses = [], second = false;
    /* ok === null is a skip: no miss, no right; the missing-question round still runs for real misses */
    function advance(ok) {
      if (at >= list.length) return;
      if (ok === false) misses.push(list[at]);
      at += 1;
      if (at >= list.length && !second && misses.length) {
        second = true;
        var extra = [];
        misses.forEach(function (m) {
          var fresh = Drill.again(m.ex, m.lesson, seed + 1, LANG);
          if (fresh) { fresh.redo = true; extra.push({ ex: fresh, lesson: m.lesson }); }
        });
        list = list.concat(extra);
      }
    }
    return {
      pair: function () { return at < list.length ? list[at] : null; },
      answer: function (ok) { advance(ok); },
      skip: function () { advance(null); },
      count: function () { return list.length; },
      index: function () { return at; }
    };
  }
  function startDrill() {
    var seed = run.seed + 101, pairs = [];
    run.ids.forEach(function (id, i) {
      var lesson = BY_ID[id];
      if (!lesson) return;
      Drill.build(lesson, seed + i * 7, LANG).forEach(function (ex) { pairs.push({ ex: ex, lesson: lesson }); });
    });
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0 };
    run.dialog = false;
    stopFrames();
    nextExercise();
  }

  /* ---------- the daily review: one question per phrase due today ---------- */
  /* the review opens on its own card (复习, "today N sentences"), then beginReview builds the questions */
  function startReview() {
    var due = duePhraseIds();
    if (!due.length) { sfx("err"); return; }
    stopBlink();
    stopFrames();
    run = {
      kind: "review", ids: [], at: 0, step: "part", part: "review", due: due,
      seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0, up: 0 }, total: due.length, done: 0, act: "", scene: "", photo: null, end: null
    };
    screen = "run";
    notice = "";
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("review");
  }
  function beginReview() {
    var seed = run.seed, pairs = [];
    (run.due || []).forEach(function (id, i) {
      var rec = PHRASE_OF[id];
      if (!rec) return;
      var kind = Drill.REVIEW_TYPES[i % Drill.REVIEW_TYPES.length];
      var ex = Drill.review(rec.lesson, rec.phrase, seed + i * 13, LANG, kind);
      if (ex) pairs.push({ ex: ex, lesson: rec.lesson });
    });
    if (!pairs.length) { sfx("err"); leaveRun(); return; }
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0, up: 0 };
    run.total = (run.due || []).length;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    stopFrames();
    nextExercise();
  }
  function weekLabels() {
    var out = [], t = today();
    for (var i = 6; i >= 0; i--) {
      var d = LoLearn.srs.addDays(t, -i);
      out.push(TXT.week[new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay()]);
    }
    return out;
  }
  function finishReview() {
    var t = today();
    run.step = "done";
    stopFrames();
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    data.prog.log = LoLearn.progress.logDay(data.prog.log, t);
    var tomorrow = LoLearn.srs.dueList(data.srs.boxes, LoLearn.srs.addDays(t, 1), phraseIds(), 0, 0).due.filter(function (id) {
      return !!PHRASE_OF[id];
    }).length;
    run.end = {
      title: TXT.reviewDone, sub: "",
      stats: [
        [TXT.statRight, (run.res.right || 0) + "/" + ((run.res.right || 0) + (run.res.wrong || 0))],
        [TXT.statUp, String(run.res.up || 0)],
        [TXT.statTomorrow, String(tomorrow)]
      ],
      week: LoLearn.progress.week(data.prog.log, t),
      weekLabels: weekLabels(),
      goal: fmt(TXT.streakDays, { n: data.srs.days.streak })
    };
    sfx("win");
    save();
    render();
  }

  /* ---------- a unit's quiz: ten questions from that unit's lessons' phrases ---------- */
  /* the last stone is not a stitched scene (a coffee shop then a restaurant bill made no sense): it opens on its
     part card, then asks that unit's phrases by english, meaning, fill and order, a miss again at the end */
  function startUnitTest(unit) {
    stopBlink();
    stopFrames();
    run = {
      kind: "test", unit: unit, ids: [], at: 0, step: "part", part: "quiz", due: null, seed: Math.floor(Math.random() * 1e9),
      play: null, playOf: "", sceneT0: 0, moment: null, talkUntil: 0, talkWho: null,
      noAudio: false, dialog: false, keys: false, focus: "",
      drill: null, ex: null, phase: "ask", fb: null, sel: -1, placed: [], filled: [],
      res: { right: 0, wrong: 0 }, total: 0, done: 0, act: "", scene: "", photo: null, end: null,
      totalLine: ""
    };
    screen = "run";
    notice = "";
    voiceOk = true; sayMisses = 0; lastSay = -1e9;
    if (!voiceApi()) run.noAudio = true;
    showPart("quiz");
  }
  function beginQuiz() {
    var seed = run.seed, quiz = UnitTest.start(CourseMap.quizCourse(COURSE, run.unit), seed, LANG), pairs = [];
    (quiz.list || []).forEach(function (q) { if (q && q.ex) pairs.push({ ex: q.ex, lesson: q.lesson }); });
    if (!pairs.length) { sfx("err"); leaveRun(); return; }
    run.drill = makeSession(pairs, seed);
    run.step = "drill";
    run.res = { right: 0, wrong: 0 };
    run.total = pairs.length;
    run.done = 0;
    run.dialog = false; run.keys = false; run.focus = "";
    stopFrames();
    nextExercise();
  }
  function finishUnitTest() {
    var t = today(), unit = run.unit || 4, count = unitLessons(unit).length;
    run.step = "done";
    stopFrames();
    data.prog = LoLearn.progress.finishLesson(data.prog, CourseMap.testId(unit), t);
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    run.end = {
      title: fmt(TXT.badge, { u: unit }), sub: CourseMap.lessonText(TXT.badgeSub, count, LANG),
      stats: [
        [TXT.statRight, (run.res.right || 0) + "/" + ((run.res.right || 0) + (run.res.wrong || 0))],
        [TXT.statStreak, String(data.srs.days.streak)]
      ],
      week: LoLearn.progress.week(data.prog.log, t),
      weekLabels: weekLabels(),
      goal: fmt(TXT.streakDays, { n: data.srs.days.streak })
    };
    sfx("win");
    save();
    render();
  }

  function warmView() {
    var cur = Warmup.current(run.warm), out, m, col;
    if (cur.kind === "card") {
      col = scr.column();
      m = {
        ex: { big: cur.card.en, small: cur.card.zh },
        total: playTotal(), done: playDone(), voice: voiceOn(), keys: run.keys, focus: run.focus,
        dialog: run.dialog
      };
      /* the reading under the big word, and the hook under the small line: a ready string, in the UI's own words
         ("like \"knee how\"" / "像 \"knee how\""), the hook alone when the course has no hookLike word */
      if (cur.card.py) m.ex.py = cur.card.py;
      if (cur.card.hook) m.ex.hook = fmt(TXT.hookLike || "{hook}", { hook: cur.card.hook });
      /* Skip shares the Continue row (lo-learn's intro draws it), so the first card is as tall as the rest */
      if (!run.dialog && Warmup.skipAllowed(run.warm)) m.skip = TXT.skip;
      return Views.intro(scr, m, TT);
    }
    if (cur.kind === "match") {
      var w = run.warm, fm = /^[LR](\d+)$/.exec(run.keys && run.focus || "");
      /* the cursor's row is brought into view (the rows of the last paint; the first paint has none and starts at 0) */
      if (fm && w.rows && w.rows[+fm[1]] && !(drag && drag.moved) && !flick.moving()) {
        var row = w.rows[+fm[1]];
        if (row.y < (w.scroll || 0)) w.scroll = row.y;
        else if (row.y + row.h > (w.scroll || 0) + w.view) w.scroll = row.y + row.h - w.view;
      }
      w.scroll = clamp(Math.round(w.scroll || 0), 0, w.scrollMax || 0);
      m = {
        ex: { left: w.left, right: w.right }, scroll: w.scroll,
        matched: w.matched, wrong: w.wrong, selL: w.selL, selR: w.selR,
        total: playTotal(), done: playDone(), keys: run.keys, focus: run.focus, dialog: run.dialog,
        /* the board takes the screen's height: rows up to 56, the answer bar's room only while it shows (kit 0.5.0) */
        boardFit: true
      };
      out = Views.match(scr, m, TT);
      /* the board may be taller than the screen: a long phrase takes two lines and the board scrolls (kit 0.2.0) */
      w.scrollMax = out.scrollMax || 0; w.rows = out.rows || null; w.view = out.view || 0;
      if (w.scroll > w.scrollMax) { w.scroll = w.scrollMax; return warmView(); }
      return out;
    }
    return [];
  }
  function warmNextCard() {
    if (!run || run.step !== "warm") return;
    stopWarmSayTimer();
    Warmup.nextCard(run.warm);
    run.keys = false; run.focus = ""; run.warmSaid = -1;
    if (run.warm.phase === "match") {
      run.warmGuard = Date.now() + 400;      /* a double tap on the last Continue must not pick a pair */
      stopWarmSayTimer();
    } else sayWarmCard();
    render();
  }
  function warmActivate(id) {
    var cur = Warmup.current(run.warm);
    if (!cur || cur.kind === "done") return;
    if (cur.kind === "card") {
      if (id === "hear") {
        /* with no voice the card itself is just another Continue key */
        if (voiceOn()) {
          stopWarmSayTimer();
          if (say(cur.card.en, true)) run.warmSaid = cur.index;
          else sayWarmCard();
          return;
        }
        id = "next";
      }
      if (id !== "next" && id !== "skip") return;
      if (id === "skip" && !Warmup.skipAllowed(run.warm)) return;
      sfx("tap");
      if (id === "skip") { showPart("scene"); return; }
      warmNextCard();
      return;
    }
    if (cur.kind !== "match") return;
    if (Date.now() < (run.warmGuard || 0)) return;
    if (!id || (id.charAt(0) !== "L" && id.charAt(0) !== "R")) return;
    var side = id.charAt(0), idx = Number(id.slice(1));
    if (!(idx >= 0) || id.length < 2) return;
    var r = Warmup.select(run.warm, side, idx);
    if (r.kind === "none") return;
    /* a cell tapped while partly scrolled out comes fully into view, as the cursor's row does */
    var tw = run.warm, trow = tw.rows && tw.rows[idx];
    if (trow && tw.view) {
      if (trow.y < (tw.scroll || 0)) tw.scroll = trow.y;
      else if (trow.y + trow.h > (tw.scroll || 0) + tw.view) tw.scroll = trow.y + trow.h - tw.view;
    }
    if (r.kind === "match") {
      sfx("ok");
      if (r.done) {
        run.keys = false; run.focus = "";
        render();
        stopWarmTimer();
        warmTimer = setTimeout(function () {
          warmTimer = null;
          if (run && run.step === "warm") showPart("scene");
        }, 450);
      } else {
        warmFocusNext();
        render();
      }
    } else if (r.kind === "wrong") {
      sfx("miss");
      run.keys = false; run.focus = "";
      render();
      stopWarmTimer();
      warmTimer = setTimeout(function () {
        warmTimer = null;
        if (!run || run.step !== "warm") return;
        Warmup.clearWrong(run.warm);
        warmFocusNext();
        render();
      }, 650);
    } else {
      warmFocusNext();
      render();
    }
  }

  /* a question that cannot be answered without hearing: the listen type, or any opened with a word and no text to
     read in its place (the same ones the view gives a "can't listen now" key) */
  function asksByEar(ex) {
    return !!ex && (ex.type === "listen" || (!!ex.autoSay && !ex.big));
  }
  /* the learner says they cannot listen (or the phone has no voice): the session goes quiet and every question by
     ear is skipped, not turned into another question (owner, 2026-12-02: "不方便听就直接跳过") */
  function goQuiet() {
    if (!run) return;
    run.noAudio = true;
    if (run.step === "drill" && run.phase === "ask" && run.drill && asksByEar(run.ex)) {
      stopDrillSay();
      run.drill.skip();
      nextExercise();
      return;
    }
    render();
  }
  function setupAsk() {
    run.phase = "ask"; run.fb = null; run.sel = -1; run.placed = []; run.filled = [];
    var n = 0, i;
    if (run.ex && run.ex.view === "fill") (run.ex.parts || []).forEach(function (p) { if (p === null) n++; });
    for (i = 0; i < n; i++) run.filled.push(null);
    if (run.ex && run.ex.autoSay) say(run.ex.say);
  }
  function nextExercise() {
    stopDrillSay();
    var pair = run.drill ? run.drill.pair() : null;
    /* with no audio a question by ear is not asked: it is skipped, no right and no wrong, and the pips move on */
    while (pair && run.noAudio && asksByEar(pair.ex)) { run.drill.skip(); pair = run.drill.pair(); }
    if (!pair) {
      if (run.kind === "review") finishReview();
      else if (run.kind === "test") finishUnitTest();
      else startPhoto();
      return;
    }
    run.ex = pair.ex;
    run.total = run.drill.count();
    run.done = run.drill.index();
    run.dialog = false; run.keys = false; run.focus = "";
    setupAsk();
    render();
  }
  function checkDrill(answer) {
    if (!run || run.step !== "drill" || run.phase !== "ask" || !run.ex) return;
    var r = LoLearn.ex.check(run.ex, answer);
    if (r.ok) run.res.right++; else run.res.wrong++;
    /* the phrase's box moves on a review's first ask; a mistaken phrase asked again at the end is not counted twice */
    if (run.kind === "review" && run.ex.review && !run.ex.redo) {
      var pid = run.ex.target && run.ex.target.phrase;
      var was = data.srs.boxes[pid] ? data.srs.boxes[pid][0] : 0;
      var nb = LoLearn.srs.applyAnswer(data.srs.boxes[pid] || null, r.ok, today());
      data.srs.boxes[pid] = nb;
      if (r.ok && nb[0] > was) run.res.up = (run.res.up || 0) + 1;
      save();
    }
    run.drill.answer(r.ok);
    run.phase = "fb";
    /* the words of a right answer are on the screen already (the marked key, the built line, the filled gap), so
       the bar says only "Right!"; a miss still shows the right answer */
    run.fb = { ok: r.ok, title: r.ok ? TXT.right : TXT.answer, line: r.ok ? "" : r.answer };
    run.total = run.drill.count();
    run.done = run.drill.index();
    run.focus = "next"; run.keys = false;
    sfx(r.ok ? "ok" : "miss");
    if (r.ok && run.ex.type === "english") sayAnswer(run.ex);
    render();
  }

  /* ---------- the photo card: the scene at its last act, the lesson, the phrases it gave ---------- */
  function startPhoto() {
    var t = today(), count = 0;
    run.step = "photo";
    stopFrames();
    var id = run.ids[0];
    data.prog = LoLearn.progress.finishLesson(data.prog, id, t);
    run.ids.forEach(function (lid) {
      var l = BY_ID[lid];
      if (!l) return;
      if (data.seen.indexOf(lid) < 0) data.seen.push(lid);
      (l.phrases || []).forEach(function (p) {
        if (p && p.id && !data.srs.boxes[p.id]) data.srs.boxes[p.id] = [1, LoLearn.srs.addDays(t, 1)];
        count++;
      });
    });
    data.srs.days = LoLearn.srs.streakAfter(data.srs.days, t);
    var first = BY_ID[run.ids[0]] || { title: {} };
    run.photo = {
      scene: run.scene || first.scene,
      act: run.act,
      title: localized(first.title),
      sub: typeof first.unit === "number" ? tripName(first.unit) : "",
      line: fmt(TXT.phrasesN, { n: count }),
      total: run.totalLine || ""
    };
    sfx("win");
    save();
    render();
  }

  /* ---------- screens drawn by the app itself ---------- */
  function topBar(out, total, done) {
    var col = scr.column(), q = { x: col.x, y: 2, w: 22, h: 22 };
    if (NOQUIT) { scr.pips({ x: col.x, y: 10, w: col.w, h: 6 }, total, done); return; }
    scr.icon("x", q.x + 6, q.y + 6, scr.DARK);
    out.push({ id: "quit", r: q });
    scr.pips({ x: col.x + 28, y: 10, w: col.w - 28, h: 6 }, total, done);
  }
  function withDialog(m, out) {
    if (!m.dialog) return out;
    /* the lines the app's own quit box draws (the drill's comes from the kit's views, TT.quitSub) */
    drawnDialog = [TXT.quitQ, quitSub()];
    var keys = scr.dialog(drawnDialog,
      [{ label: TXT.stay, primary: true }, { label: TXT.quit }],
      m.keys ? (m.focus === "dlg1" ? 1 : 0) : -1);
    return [{ id: "dlg0", r: keys[0] }, { id: "dlg1", r: keys[1] }];
  }
  function focusOn(m, id) { return !!m.keys && m.focus === id; }
  /* the box the next line is drawn into, for the kit's fit guard (tests only; a no-op otherwise) */
  function fitBox(r) { if (scr && scr.fitBox) scr.fitBox(r); }

  /* a free line is a tablet (tip) or a menu card over the scene's lower half: no right answer, at least 22 LCD px
     a key (44 css px at the smallest stage). When a menu's rows do not fit one to a row, it uses two columns; when
     even that needs more room than the picture leaves, the picture band shrinks (to nothing), never the keys. */
  function freeOptions(cur) {
    var unit = runUnit();
    return (cur.options || []).map(function (o) {
      var label = String(o.label || "");
      /* the money under a percentage is the course's own check (4-2's order); without the hook, the label alone */
      var sub = typeof EXT.optionSub === "function" ? EXT.optionSub(unit, cur.free, label, data.picks) : "";
      var fo = { label: label, sub: sub, more: !!o.more };
      if (o.py) fo.py = String(o.py);
      return fo;
    });
  }
  function chunk(list, n) {
    var out = [], i;
    for (i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
    return out;
  }
  function freeLayout(cur, opts) {
    var col = scr.column(), top = 28, gap = cur.free === "tip" ? 4 : 5;
    var title = cur.title.en || cur.title.zh || "", sub = cur.title.zh || "";
    /* a zh course's menu title carries its reading: "yǐnliào · Drinks" under 饮料 */
    var subs = sub ? [sub] : [];
    if (cur.title.py) {
      var one = cur.title.py + (sub ? " \u00b7 " + sub : "");
      subs = scr.measure(one, 1) <= col.w - 16 ? [one] : [cur.title.py].concat(sub ? [sub] : []);
    }
    var tsMax = Math.min(2, scr.scaleFor(title, col.w - 4, 2));
    /* a tip key shows a label over its amount ("15%" over "$4.65"): 30 px, two whole lines */
    var minKH = cur.free === "tip" ? 30 : 22;
    /* a key with a reading is two lines, the label and its pinyin, and never goes to two columns' half width */
    var readKeys = opts.some(function (o) { return !!o.py; });
    if (readKeys) minKH = 30;
    var start = Math.min(96, Math.max(0, Math.floor((scr.H - top) * 0.42)));
    var pics = [], p, pi;
    for (p = start; p > 0; p -= 6) pics.push(p);
    pics.push(0);
    var fallback = null;
    for (pi = 0; pi < pics.length; pi++) {
      p = pics[pi];
      var tabY = top + p - Math.floor(p / 2), tab = { x: col.x - 2, y: tabY, w: col.w + 4, h: scr.H - 4 - tabY };
      if (tab.h < 40) continue;
      var x = tab.x + 6, w = tab.w - 12, room = tab.h - 12;
      /* five tip keys in two columns need their 30 px even on the smallest screen: the picture goes first, then
         the title drops one scale */
      var tss = cur.free === "tip" && tsMax > 1 ? [tsMax, tsMax - 1] : [tsMax];
      for (var ti = 0; ti < tss.length; ti++) {
        var ts = tss[ti];
        var blockTitle = 13 * ts + (subs.length ? 17 + 13 * (subs.length - 1) : 0) + 6;
        var colsList = cur.free === "tip" ? [2] : [1, 2];
        for (var ci = 0; ci < colsList.length; ci++) {
          var rows = chunk(opts, colsList[ci]);
          var avail = Math.floor((room - blockTitle - gap * (rows.length - 1)) / Math.max(1, rows.length));
          /* a menu label too wide for a half-width key ("Soup of the day") wraps onto two lines, never "Soup of t..."
             so in two columns such a menu needs keys tall enough for two lines */
          var needKH = minKH;
          if (cur.free !== "tip" && colsList[ci] === 2 && opts.some(function (o) {
            return scr.measure(o.label || "", 1) > Math.floor((w - gap) / 2) - 6;
          })) needKH = 30;
          /* a key with a reading in half the width: its label and its pinyin must each fit on one line */
          if (readKeys && colsList[ci] === 2 && opts.some(function (o) {
            var half = Math.floor((w - gap) / 2) - 12;
            return scr.fineMeasure(o.label || "", scr.READ.hanzi) > half || scr.fineMeasure(o.py || "", scr.READ.py) > half;
          })) continue;
          if (avail >= needKH) {
            return { picH: p, tab: tab, x: x, w: w, ts: ts, title: title, sub: sub, subs: subs, rows: rows,
              kh: Math.min(30, avail), gap: gap, blockTitle: blockTitle };
          }
          if (!fallback) fallback = { picH: p, tab: tab, x: x, w: w, ts: ts, title: title, sub: sub, subs: subs, rows: rows,
            kh: minKH, gap: gap, blockTitle: blockTitle };
        }
      }
    }
    /* keys with a reading that fit none of those (a three-dish menu with long pinyin on the smallest stage): no
       picture, the title at scale 1 over one line (pinyin and English when they fit, else the English), and keys
       of 26 rows, the least a label over its reading holds. Every key stays on the screen. */
    if (readKeys) {
      var tab0 = { x: col.x - 2, y: top, w: col.w + 4, h: scr.H - 4 - top }, w0 = tab0.w - 12;
      var one0 = subs.length > 1 ? (scr.measure(subs.join(" \u00b7 "), 1) <= w0 ? [subs.join(" \u00b7 ")] : [sub || subs[0]]) : subs;
      var bt0 = 13 + (one0.length ? 17 : 0) + 6;
      var cols0 = [1, 2], c0;
      for (c0 = 0; c0 < cols0.length; c0++) {
        var rows0 = chunk(opts, cols0[c0]);
        if (cols0[c0] === 2 && opts.some(function (o) {
          var half = Math.floor((w0 - gap) / 2) - 12;
          return scr.fineMeasure(o.label || "", scr.READ.hanzi) > half || scr.fineMeasure(o.py || "", scr.READ.py) > half;
        })) continue;
        var av0 = Math.floor((tab0.h - 12 - bt0 - gap * (rows0.length - 1)) / Math.max(1, rows0.length));
        if (av0 >= 26) {
          return { picH: 0, tab: tab0, x: tab0.x + 6, w: w0, ts: 1, title: title, sub: sub, subs: one0, rows: rows0,
            kh: Math.min(30, av0), gap: gap, blockTitle: bt0 };
        }
      }
    }
    return fallback;
  }
  function freeKey(r, o, idx, tip) {
    var f = focusOn(run, "opt" + idx), lines, ty;
    if (tip) {
      /* a tip key uses nearly all its width, so "Custom tip" sits on one line */
      var w = r.w - 2;
      scr.button(r, "", { focus: f });
      if (o.sub) {
        ty = r.y + Math.max(0, Math.floor((r.h - 25) / 2));
        scr.center(scr.clip(o.label, w, 1), r.x, r.w, ty, scr.INK, 1);
        scr.center(scr.clip(o.sub, w, 1), r.x, r.w, ty + 12, scr.DARK, 1);
      } else {
        lines = scr.wrap(o.label, w, 1).slice(0, 2);
        ty = r.y + Math.max(0, Math.floor((r.h - 13 * lines.length) / 2));
        lines.forEach(function (l, i) { scr.center(scr.clip(l, w, 1), r.x, r.w, ty + i * 13, scr.INK, 1); });
      }
    } else if (o.py) {
      /* the label over its reading, left-aligned as every key with a reading is (lo-learn's pick and scene keys) */
      var RD = LoLearn.ui.READ;
      scr.button(r, "", { focus: f });
      ty = r.y + Math.max(0, Math.floor((r.h - 2 - RD.hanzi - RD.py) / 2));
      scr.fineText(o.label, r.x + 6, ty, scr.INK, RD.hanzi);
      scr.fineText(o.py, r.x + 6, ty + RD.hanzi, scr.DARK, RD.py);
    } else if (scr.measure(o.label || "", 1) <= r.w - 6 || r.h < 30) {
      scr.button(r, scr.clip(o.label, r.w - 6, 1), { focus: f });
    } else {
      /* a long menu label in a tall key: two whole lines */
      scr.button(r, "", { focus: f });
      lines = scr.wrap(o.label, r.w - 6, 1).slice(0, 2);
      ty = r.y + Math.max(0, Math.floor((r.h - 2 - 13 * lines.length) / 2));
      lines.forEach(function (l, i) { scr.center(scr.clip(l, r.w - 6, 1), r.x, r.w, ty + i * 13, scr.INK, 1); });
    }
    if (f) scr.corners(r);
  }
  function freeView() {
    var out = [], cur = run.moment, top = 28;
    scr.clear();
    topBar(out, playTotal(), playDone());
    var lay = freeLayout(cur, freeOptions(cur));
    if (!lay) return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
    if (lay.picH > 0) {
      var pic = drawPicture((BY_ID[run.playOf] || {}).scene, cur.act, false);
      scr.image(Math.floor((scr.W - 160) / 2), top, pic, { y: Math.floor((96 - lay.picH) / 2), h: lay.picH });
      scr.rect(0, top + lay.picH, scr.W, 1, scr.INK);
    }
    scr.card(lay.tab);
    var x = lay.x, w = lay.w, gap = lay.gap;
    var blockH = lay.blockTitle + lay.rows.length * lay.kh + gap * (lay.rows.length - 1);
    var y = lay.tab.y + Math.max(6, Math.floor((lay.tab.h - blockH) / 2));
    scr.center(scr.clip(lay.title, w - 4, 1), x, w, y, scr.INK, lay.ts);
    y += 13 * lay.ts;
    if (lay.subs && lay.subs.length) {
      lay.subs.forEach(function (t, i) { scr.center(scr.clip(t, w, 1), x, w, y + 2 + i * 13, scr.DARK, 1); });
      y += 17 + 13 * (lay.subs.length - 1);
    }
    y += 6;
    var idx = 0;
    lay.rows.forEach(function (row) {
      var kw = Math.floor((w - gap * (row.length - 1)) / Math.max(1, row.length));
      if (idx === 0) run.freeKeyW = kw;
      row.forEach(function (o, j) {
        var r = { x: x + j * (kw + gap), y: y, w: kw, h: lay.kh };
        freeKey(r, o, idx, cur.free === "tip");
        out.push({ id: "opt" + idx, r: r });
        idx++;
      });
      y += lay.kh + gap;
    });
    run.freeKeyH = lay.kh;
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }

  /* the meal arrives: the scene picture on its own (no speech box), a target on every dish already set down, a
     tap naming one and saying its English. The Go on key (or START) moves the scene on; B or the quit cross
     opens the lesson's quit box, as everywhere. */
  function dishLabel(item) {
    if (typeof EXT.dishLabel === "function") return EXT.dishLabel(item);
    return String(item || "");
  }
  /* the label by the tapped dish: above, below or beside it, inside the screen, never over the dish itself
     and never over another dish's centre */
  function labelCovers(box, self, boxes) {
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.i === self.i) continue;
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) return true;
    }
    return false;
  }
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }
  function drawDishLabel(s, boxes, key) {
    var text = dishLabel(s.item), maxW = Math.min(scr.W - 6, 152);
    var one = scr.measure(text, 1) <= maxW - 8;
    var lines = one ? [text] : (typeof EXT.dishLines === "function" ? EXT.dishLines(s.item) : [s.item]);
    var w = 8, i;
    for (i = 0; i < lines.length; i++) w = Math.max(w, scr.measure(lines[i], 1) + 8);
    w = Math.min(maxW, w);
    var h = lines.length * 13 + 4;
    var x = clamp(Math.round(s.x + s.w / 2 - w / 2), 1, Math.max(1, scr.W - 1 - w));
    var top = 26, bottom = Math.max(26, key.y - 4 - h), box = null;
    var midY = s.y + Math.round((s.h - h) / 2);
    /* above, below, right, left: the first that fits the screen and covers neither this dish nor another's centre */
    var tries = [
      { x: x, y: s.y - h - 3 }, { x: x, y: s.y + s.h + 3 },
      { x: s.x + s.w + 3, y: midY }, { x: s.x - w - 3, y: midY }
    ];
    for (i = 0; i < tries.length && !box; i++) {
      var b = {
        x: clamp(Math.round(tries[i].x), 1, Math.max(1, scr.W - 1 - w)),
        y: clamp(Math.round(tries[i].y), top, bottom), w: w, h: h
      };
      if (!labelCovers(b, s, boxes) && !rectsOverlap(b, s)) box = b;
    }
    if (!box) {
      for (i = 0; i < tries.length && !box; i++) {
        var c = {
          x: clamp(Math.round(tries[i].x), 1, Math.max(1, scr.W - 1 - w)),
          y: clamp(Math.round(tries[i].y), top, bottom), w: w, h: h
        };
        if (!rectsOverlap(c, s)) box = c;
      }
    }
    if (!box) box = { x: x, y: clamp(Math.round(s.y - h - 3), top, bottom), w: w, h: h };
    scr.card(box);
    for (i = 0; i < lines.length; i++) scr.center(scr.clip(lines[i], w - 8, 1), box.x, w, box.y + 3 + i * 13, scr.INK, 1);
    return box;
  }
  function serveView() {
    var out = [], cur = run.moment, scene = (BY_ID[run.playOf] || {}).scene, col = scr.column();
    scr.clear();
    topBar(out, playTotal(), playDone());
    var items = (cur && cur.show ? cur.show : []).map(function (d) { return d.item; });
    var t = serveTime();
    var pic = drawPicture(scene, "serve", false, t);
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    var py = 28 + Math.max(0, Math.floor((key.y - 8 - 28 - 96 - 17) / 2));
    var ix = Math.floor((scr.W - 160) / 2);
    if (pic) {
      scr.image(ix, py, pic);
      scr.frame(ix - 2, py - 2, 164, 100, scr.INK, 1);
      scr.center(scr.clip(TXT.serveHint, col.w, 1), col.x, col.w, py + 96 + 6, scr.DARK, 1);
    }
    var sc = scene ? Scenes[scene] : null;
    var spots = sc && sc.spots ? sc.spots(items, t, scenePicks()) : [];
    var boxes = spots.map(function (sp) { return { i: sp.i, item: sp.item, x: ix + sp.x, y: py + sp.y, w: sp.w, h: sp.h }; });
    run.serveBoxes = boxes;
    run.labelBox = null;
    boxes.forEach(function (s) {
      /* the dish's own drawing is big now; the target keeps its box and stays on the screen */
      var r = { x: s.x, y: s.y, w: Math.max(22, s.w), h: Math.max(22, s.h) };
      r.x = Math.round(r.x - (r.w - s.w) / 2); r.y = Math.round(r.y - (r.h - s.h) / 2);
      r.x = clamp(r.x, 1, Math.max(1, scr.W - 1 - r.w));
      r.y = clamp(r.y, 22, Math.max(22, scr.H - 1 - r.h));
      if (run.serveSel === s.i) {
        scr.corners({ x: Math.round(s.x) + 2, y: Math.round(s.y) + 2, w: Math.max(4, Math.round(s.w) - 4), h: Math.max(4, Math.round(s.h) - 4) });
        run.labelBox = drawDishLabel(s, boxes, key);
      }
      out.push({ id: "dish" + s.i, r: r });
    });
    scr.button(key, TXT.goOn, { primary: true, focus: focusOn(run, "next") });
    out.push({ id: "next", r: key });
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }
  /* a dish was tapped (or A was pressed on it): name it and say its English, once. The cursor stays on that
     dish, so A names it again and the d-pad moves on from there. */
  function pickDish(i) {
    var cur = run.moment;
    if (!cur || cur.kind !== "serve" || !cur.show || !cur.show[i]) return;
    run.serveSel = i;
    run.keys = true; run.focus = "dish" + i;
    sfx("tap");
    say(cur.show[i].item, true);
    render();
  }

  /* a cutscene: one act of the scene's picture on its own, no speech box, nothing to answer; the learner may tap
     for the next line at once, and the app's own clock (CUT_MS) carries on by itself. The library knows nothing
     about the act: the course's scene draws it. */
  function cutView() {
    var out = [], cur = run.moment || {};
    scr.clear();
    topBar(out, playTotal(), playDone());
    var pic = drawPicture((BY_ID[run.playOf] || {}).scene, cur.act, false, Math.max(0, Date.now() - (run.cutT0 || 0)));
    if (pic) {
      var ix = Math.floor((scr.W - 160) / 2), y = 28 + Math.max(0, Math.floor((scr.H - 32 - 96) / 2));
      scr.image(ix, y, pic);
      scr.frame(ix - 2, y - 2, 164, 100, scr.INK, 1);
    }
    /* a tap anywhere (or A) goes on; nothing else is on the screen */
    out.push({ id: "anywhere", r: { x: 0, y: 0, w: scr.W, h: scr.H }, skip: true });
    return out;
  }
  function photoView() {
    var p = run.photo || {}, out = [], col = scr.column();
    scr.clear();
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    var ts = Math.min(2, scr.scaleFor(p.title || "", col.w - 6, 2));
    /* a title too long for one row at scale 1 takes two, never an ellipsis */
    var tLines = ts > 1 || scr.measure(p.title || "", 1) <= col.w ? [p.title || ""] : scr.wrap(p.title || "", col.w, 1).slice(0, 2);
    var titleH = 13 * ts * tLines.length, subH = p.sub ? 17 : 0, lineH = 17 + (p.total ? 17 : 0);
    var chrome = titleH + subH + 6 + 8 + lineH;
    var ph = Math.max(0, Math.min(96, key.y - 14 - chrome));
    var blockH = chrome + ph;
    var y = Math.max(6, Math.min(key.y - 8 - blockH, Math.floor((scr.H - blockH) / 3)));
    tLines.forEach(function (l, i) { scr.center(scr.clip(l, col.w, 1), col.x, col.w, y + i * 13, scr.INK, ts); });
    y += titleH;
    if (p.sub) { scr.center(scr.clip(p.sub, col.w, 1), col.x, col.w, y + 2, scr.DARK, 1); y += subH; }
    y += 6;
    var pic = drawPicture(p.scene, p.act, true);
    if (pic && ph > 0) {
      var ix = Math.floor((scr.W - 160) / 2), sh = Math.min(ph, 96);
      scr.image(ix, y, pic, { y: Math.floor((96 - sh) / 2), h: sh });
      scr.frame(ix - 2, y - 2, 164, sh + 4, scr.INK, 1);
    }
    y += ph + 8;
    scr.center(scr.clip(p.line || "", col.w, 1), col.x, col.w, y, scr.INK, 1);
    if (p.total) { y += 17; scr.center(scr.clip(p.total, col.w, 1), col.x, col.w, y, scr.DARK, 1); }
    var f = focusOn({ keys: run.keys, focus: run.focus }, "next");
    scr.button(key, TXT.toPath, { primary: true, focus: f });
    out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: scr.W, h: scr.H }, skip: true });
    return out;
  }

  /* the card between the parts, drawn here in the four tones: the part's name big, its one line under it, the
     row of parts with the current one on ink, and the Continue key at the foot (a tap anywhere goes on too).
     The quit cross is the lesson screens' own, so a thumb can leave a part card as well. */
  function partView() {
    var out = [], col = scr.column(), p = partCard();
    scr.clear();
    var q = { x: col.x, y: 2, w: 22, h: 22 }, top = 28;
    if (!NOQUIT) scr.icon("x", q.x + 6, q.y + 6, scr.DARK);
    var key = { x: col.x, y: scr.H - scr.bottomGap() - 22, w: col.w, h: 22 };
    /* the part's one line is typed in the phone font ({fine: true} below), so it is wrapped in that font too */
    var lines = scr.fineWrap(p.sub, col.w - 16, scr.READ.hanzi).slice(0, 2);
    var k = Math.max(2, scr.scaleFor(p.name, col.w - 10, 4));
    var rowH = 17, hasRow = p.parts.length > 0;
    var total = 13 * k + 8 + lines.length * 13 + (hasRow ? 14 + rowH : 0);
    var y = top + Math.max(0, Math.floor((key.y - 8 - top - total) / 2));
    fitBox({ x: col.x, y: top, w: col.w, h: Math.max(1, key.y - 8 - top) });
    scr.center(p.name, col.x, col.w, y, scr.INK, k);
    y += 13 * k + 8;
    lines.forEach(function (l, i) {
      scr.center(scr.fineClip(l, col.w - 12, scr.READ.hanzi), col.x, col.w, y + i * 13, scr.DARK, 1, { fine: true });
    });
    y += lines.length * 13 + (hasRow ? 14 : 0);
    /* the row of parts: each a word, the current one on an ink bar */
    var rowGap = 6;
    var widths = p.parts.map(function (c) { return scr.measure(c.label, 1) + (c.on ? 4 : 0); });
    var widest = 0;
    widths.forEach(function (w) { widest += w; });
    widest += rowGap * (p.parts.length - 1);
    var x = col.x + Math.max(0, Math.floor((col.w - widest) / 2));
    p.parts.forEach(function (c, i) {
      if (c.on) {
        scr.rect(x, y, widths[i], rowH, scr.INK);
        scr.center(c.label, x, widths[i], y + 2, scr.PAPER, 1);
      } else scr.center(c.label, x, widths[i], y + 2, scr.DARK, 1);
      x += widths[i] + rowGap;
    });
    scr.button(key, TXT.next, { primary: true, focus: focusOn({ keys: run.keys, focus: run.focus }, "next") });
    if (!NOQUIT) out.push({ id: "quit", r: q });
    out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: scr.W, h: scr.H }, skip: true });
    return withDialog({ dialog: run.dialog, keys: run.keys, focus: run.focus }, out);
  }

  function drillView() {
    var ex = run.ex;
    if (!ex) return [];
    var m = {
      ex: ex, total: run.total, done: run.done, phase: run.phase, fb: run.fb,
      sel: run.sel, answer: typeof ex.answer === "number" ? ex.answer : -1,
      focus: run.keys ? run.focus : "", keys: run.keys, dialog: run.dialog,
      voice: voiceOn(), placed: run.placed, filled: run.filled
    };
    if (ex.view === "fill") {
      m.parts = ex.parts; m.tiles = ex.tiles; m.ask = TXT.askFill;
      /* a Han course's tiles are two lines: the word and its reading, as the build screen's are */
      if (ex.tilesPy) m.tilesPy = ex.tilesPy;
      /* the blank is as wide as its answer, so a word and the mark right after it ("the ___, please?") sit
         together instead of the mark floating past a fixed-width box */
      var gw = 0;
      (ex.gapWords || []).forEach(function (w) { gw = Math.max(gw, scr.measure(String(w), 1)); });
      if (gw) m.gapW = gw + 4;
      run.gapW = m.gapW || 0;
      return Views.fill(scr, m, TT);
    }
    if (ex.view === "build") return Views.build(scr, m, TT);
    if (ex.view === "reply") {
      m.line = ex.line || { name: "", en: ex.say || "", zh: "" };
      m.choices = ex.options || [];
      m.layout = replyLayout();
      return Views.reply(scr, m, TT);
    }
    /* a question by ear shows its way out as a key (lo-learn 0.5.0 m.earKey): it turns the run's listening
       questions into reading ones, so it is the listening step's skip */
    m.earKey = true;
    return Views.pick(scr, m, TT);
  }

  /* ---------- the path ---------- */
  function phraseIds() {
    var out = [];
    LESSONS.forEach(function (l) {
      (l.phrases || []).forEach(function (p) { if (p && p.id) out.push(p.id); });
    });
    return out;
  }
  /* a lesson reached the phrasebook once it is seen or finished; a phrase already in a box (an older save,
     or one whose seen list was pruned) counts too, so a learner never loses a phrase they have met */
  function lessonSeen(l) {
    if (!l) return false;
    if (data.seen.indexOf(l.id) >= 0 || data.prog.les.indexOf(l.id) >= 0) return true;
    return (l.phrases || []).some(function (p) { return p && p.id && data.srs.boxes[p.id]; });
  }
  function seenPhraseCount() {
    var n = 0;
    LESSONS.forEach(function (l) { if (lessonSeen(l)) n += (l.phrases || []).length; });
    return n;
  }
  function duePhraseIds() {
    return LoLearn.srs.dueList(data.srs.boxes, today(), phraseIds(), 0, 0).due.filter(function (id) {
      return !!PHRASE_OF[id];
    });
  }
  function dueCount() { return duePhraseIds().length; }
  /* the day's goal as the foot shows it: once it is met it stays 1/1, not 5/1 */
  function goalShown(t) {
    return Math.min(LoLearn.progress.goalToday(data.prog.goal, t), LoLearn.progress.GOAL);
  }
  function pathModel() {
    var done = data.prog.les, t = today(), due = dueCount(), units = [], si = 0;
    var streak = LoLearn.srs.liveStreak(data.srs.days, t), capW = scr.column().w - 12, capMax = 0;
    TRIP.forEach(function (u) {
      var name = tripName(u.n), rec = unitRec(u.n), lessons = [];
      if (rec && rec.lessons.length) {
        /* every unit is open from the start: its own next stone is its "now" */
        var nx = LoLearn.progress.next(rec.order, done);
        rec.order.forEach(function (id) {
          var stop = STOPS[si++], lesson = BY_ID[id];
          var state = done.indexOf(id) >= 0 ? "done" : id === nx ? "now" : "lock";
          /* the lesson's own name under its stone, so the road says what each one is (owner, 2026-12-02) */
          var cap = id === rec.test ? TXT.partQuiz : (lesson ? localized(lesson.title) : "");
          if (cap) capMax = Math.max(capMax, scr.fineWrap(cap, capW, 10).length);
          lessons.push({ n: stop ? stop.n : si - 1, id: id, label: id === rec.test ? TXT.unitTest : String(rec.lessons.indexOf(id) + 1), state: state, title: cap });
        });
      } else {
        /* a unit still to come says so when its sign has room; a long name keeps its words and the empty road
           under it says the rest */
        var soon = name + " · " + TXT.soon;
        if (scr.measure(soon, 1) <= scr.column().w - 12) name = soon;
      }
      name = scr.clip(name, scr.column().w - 12, 1);
      units.push({ name: name, lessons: lessons });
    });
    return {
      /* the streak is the top band's chip (a tab that is on is a label, not a target); today's goal and the
         review key share the foot, so all three fit 165 px */
      tabs: [{ id: "days", label: fmt(TXT.daysTab, { n: streak }), on: true }],
      review: { n: due, label: due ? fmt(TXT.reviewBtn, { n: due }) : TXT.reviewNone },
      foot: notice || fmt(TXT.goalFoot, { n: goalShown(t), g: LoLearn.progress.GOAL }),
      /* a stone's step grows to hold its name; lo-learn's path and this app's anchor/sign agree on it */
      step: 34 + (capMax ? capMax * 10 + 4 : 0),
      units: units
    };
  }
  /* a unit's sign turns ink once its own quiz is passed; the road's own drawing has no unit state,
     so the sign is painted again over it at the same place */
  function unitPassed(n) {
    var t = testOf(n);
    return !!t && data.prog.les.indexOf(t) >= 0;
  }
  function unitBadge() {
    var has = false, i, t;
    for (i = 0; i < TRIP.length; i++) {
      t = testOf(TRIP[i].n);
      if (!t) continue;
      if (!unitPassed(TRIP[i].n)) return false;
      has = true;
    }
    return has;
  }
  function drawUnitSign() {
    var col = scr.column(), head = 24, foot = 24, y = head + 6 - PM.scroll, i;
    var step = (PM.path && PM.path.step) || 34;
    for (i = 0; i < TRIP.length; i++) {
      var u = TRIP[i], count = unitOrder(u.n).length;
      if (count && unitPassed(u.n) && y >= head + 1 && y + 15 <= scr.H - foot) {
        var name = tripName(u.n);
        var nw = scr.measure(name, 1) + 10, cx = col.x + Math.floor(col.w / 2);
        scr.rect(cx - Math.floor(nw / 2), y, nw, 15, scr.INK);
        scr.center(name, col.x, col.w, y + 1, scr.PAPER, 1);
      }
      y += 22 + count * step + 6;
    }
  }
  /* the y of a stone on the road as path() lays it out (the head included), for the first look at the path:
     the title's first unfinished stop is the one in the middle */
  function pathAnchor(model, n) {
    var head = 24, y = head + 6, i, j, ls;
    for (i = 0; i < model.units.length; i++) {
      y += 22;
      ls = model.units[i].lessons;
      for (j = 0; j < ls.length; j++) {
        if (ls[j].n === n) return y - head;
        y += model.step || 34;
      }
      y += 6;
    }
    return 0;
  }
  /* ---------- the title: lo-title's card, the cover, and two keys ---------- */
  function titleItems() {
    var out = [{ label: TXT.learn }, { label: TXT.phrasebook }];
    if (settled) {
      var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les);
      out[0].status = CourseMap.status(first, TT, first ? tripName(first.unit) : "");
      out[1].status = fmt(TXT.phrCount, { n: seenPhraseCount() });
    }
    return out;
  }
  function titleNote() {
    if (!settled) return "";
    if (notice) return notice;
    return fmt(TXT.goalFoot, { n: goalShown(today()), g: LoLearn.progress.GOAL }) +
      " · " + fmt(TXT.daysTab, { n: LoLearn.srs.liveStreak(data.srs.days, today()) });
  }
  function titleLabel(items, note) {
    return TXT.title + ". " + items.map(function (it) { return it.label + (it.status ? ": " + it.status : ""); }).join(". ") + (note ? ". " + note : "");
  }
  function titlePick(i) {
    if (!settled) return;
    titleRow = i;
    sfx("tap");
    if (i === 0) openPath(); else openPhrasebook();
  }
  function titleSync() {
    if (typeof LoTitle === "undefined") return;
    var items = titleItems(), note = titleNote(), sig = JSON.stringify(items) + "|" + note;
    if (!titleCanvas || !titleMenu) {
      titleCanvas = document.createElement("canvas");
      titleCanvas.className = "lotitle";
      titleCanvas.style.width = "100%";
      titleCanvas.style.height = "100%";
      titleCanvas.setAttribute("aria-label", titleLabel(items, note));
      document.getElementById("stage").appendChild(titleCanvas);
      var art = TITLE_COVER ? { w: TITLE_COVER.W, h: TITLE_COVER.H, px: TITLE_COVER.forTitle() } : null;
      titleMenu = LoTitle.mount(titleCanvas, {
        layout: "card", menu: "buttons", theme: "light",
        art: art,
        title: { text: TXT.title },
        items: items,
        index: titleRow,
        note: note,
        onMove: function (i) { titleRow = i; sfx("move"); },
        onPick: function (i) { titlePick(i); }
      });
      titleSig = sig;
      return;
    }
    if (sig !== titleSig) {
      titleMenu.set({ items: items, note: note, index: titleRow });
      titleCanvas.setAttribute("aria-label", titleLabel(items, note));
      titleSig = sig;
    }
  }
  function titleUnmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    titleSig = "";
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  /* the two menu boxes in page pixels, so a test taps what a finger taps */
  function titleTargets() {
    if (!titleCanvas || !titleMenu) return [];
    var r = titleCanvas.getBoundingClientRect(), ids = ["learn", "phrases"], out = [];
    for (var i = 0; i < ids.length; i++) {
      var b = titleMenu.box(i);
      if (b) out.push({ id: ids[i], r: { x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h } });
    }
    return out;
  }
  function openTitle() {
    stopFrames();
    stopBlink();
    run = null;
    screen = "title";
    render();
  }

  /* ---------- the phrasebook: the seen lessons' phrases, a tap says one ---------- */
  /* grouped by unit, in trip order, as the path groups its stones */
  function phraseGroups() {
    var out = [];
    TRIP.forEach(function (u) {
      var rec = unitRec(u.n), phrases = [];
      if (!rec) return;
      rec.lessons.forEach(function (id) {
        var l = BY_ID[id];
        if (!l || !lessonSeen(l)) return;
        (l.phrases || []).filter(function (p) { return p && p.id; }).forEach(function (p) { phrases.push(p); });
      });
      if (phrases.length) out.push({ unit: u, phrases: phrases });
    });
    return out;
  }
  /* the pinyin row's size on this surface: lo-learn 0.5.0's LoLearn.ui.READ (a reading line is smaller than a
     text line). An English course's readings are "" and none of this is drawn. */
  function pySize() { return LoLearn.ui && LoLearn.ui.READ ? LoLearn.ui.READ.py : 10; }

  /* a phrase's reading: its own, else its source line's when that line is the same sentence */
  function phrasePy(p) {
    if (!P.reading || !isObj(p)) return "";
    if (typeof p[P.reading] === "string" && p[P.reading]) return p[P.reading];
    var rec = PHRASE_OF[p.id], lines = rec && isObj(rec.lesson) && Array.isArray(rec.lesson.lines) ? rec.lesson.lines : [];
    var line = lines[p.line];
    if (isObj(line) && typeof line[P.reading] === "string" && line[P.reading] &&
        String(line[P.target] || "") === String(p[P.target] || "")) return line[P.reading];
    return "";
  }
  function phrasebookRows() {
    var col = scr.column(), tw = col.w - 12, rows = [], list = [], y = 0, n = 0, PY = pySize();
    phraseGroups().forEach(function (g) {
      rows.push({ kind: "head", y: y, h: 18, text: tripName(g.unit.n) });
      y += 18;
      g.phrases.forEach(function (p) {
        var en = scr.wrap(String(p[P.target] || ""), tw, 1), zh = scr.wrap(String(p[P.gloss] || ""), tw, 1);
        /* the reading under the target line: the phone font at READ.py, wrapped to the same column. A course
           without one (an English course) leaves pyH 0 and the row exactly as it always was. */
        var py = P.reading ? phrasePy(p) : "", pyL = py ? scr.fineWrap(py, tw, PY) : [];
        var pyH = pyL.length ? pyL.length * PY + 1 : 0;
        var h = 4 + Math.max(1, en.length) * 13 + pyH + (zh.length ? 3 + zh.length * 13 : 0) + 4;
        rows.push({ kind: "phrase", y: y, h: h, p: p, en: en, zh: zh, py: pyL, pyH: pyH, i: n });
        list.push(p);
        y += h + 4;
        n++;
      });
      y += 4;
    });
    return { rows: rows, list: list, total: y, count: n };
  }
  function phrasebookView() {
    var col = scr.column(), head = 24, top = head + 4, bot = scr.H - 4;
    var model = phrasebookRows();
    PB.rows = model.rows; PB.list = model.list; PB.total = model.total; PB.count = model.count;
    PB.maxScroll = Math.max(0, model.total - (bot - top));
    PB.scroll = clamp(Math.round(PB.scroll), 0, PB.maxScroll);
    if (PB.sel >= model.count) PB.sel = Math.max(0, model.count - 1);
    scr.clear();
    var out = [];
    if (!model.count) {
      scr.center(scr.clip(TXT.phrEmpty, col.w, 1), col.x, col.w, Math.floor((scr.H - 13) / 2), scr.DARK, 1);
    } else {
      var oy = top - PB.scroll;
      model.rows.forEach(function (row) {
        var y = oy + row.y;
        if (y + row.h < top || y > bot) return;
        if (row.kind === "head") {
          if (y + 13 > top && y < bot) scr.text(scr.clip(row.text, col.w, 1), col.x, y + 2, scr.DARK, 1);
          if (y + 16 >= top && y + 16 < bot) scr.rect(col.x, y + 16, col.w, 1, scr.MID);
          return;
        }
        scr.card({ x: col.x, y: y, w: col.w, h: row.h });
        var ty = y + 4, i, PY = pySize(), enH = Math.max(1, row.en.length) * 13;
        for (i = 0; i < row.en.length; i++) {
          if (ty + i * 13 + 13 > top && ty + i * 13 < bot) scr.text(scr.clip(row.en[i], col.w - 12, 1), col.x + 6, ty + i * 13, scr.INK, 1);
        }
        for (i = 0; i < row.py.length; i++) {
          var pyy = ty + enH + 1 + i * PY;
          if (pyy + PY > top && pyy < bot) scr.fineText(row.py[i], col.x + 6, pyy, scr.DARK, PY);
        }
        var zy = ty + enH + row.pyH + 3;
        for (i = 0; i < row.zh.length; i++) {
          if (zy + i * 13 + 13 > top && zy + i * 13 < bot) scr.text(scr.clip(row.zh[i], col.w - 12, 1), col.x + 6, zy + i * 13, scr.DARK, 1);
        }
        if (row.i === PB.sel) scr.rect(col.x + 3, y + 4, 2, Math.max(2, row.h - 8), scr.INK);
        var a = Math.max(top, y), b = Math.min(bot, y + row.h);
        if (b > a) out.push({ id: "p" + row.i, r: { x: col.x, y: a, w: col.w, h: b - a } });
      });
    }
    /* the head band over any card that scrolled up under it (and over the pinyin the fine layer drew there) */
    scr.cover(0, 0, scr.W, head);
    scr.rect(0, 0, scr.W, head, scr.INK);
    var back = { x: col.x, y: 1, w: 26, h: 22 };
    scr.icon("back", back.x + 4, back.y + 6, scr.PAPER);
    fitBox({ x: col.x + 28, y: 0, w: Math.max(1, col.w - 28), h: 22 });
    scr.center(scr.clip(TXT.phrasebook, Math.max(1, col.w - 30), 1), col.x + 28, Math.max(1, col.w - 28), 6, scr.PAPER, 1);
    out.unshift({ id: "back", r: back });
    return out;
  }
  function phraseRowAt(i) {
    for (var k = 0; k < PB.rows.length; k++) if (PB.rows[k].kind === "phrase" && PB.rows[k].i === i) return PB.rows[k];
    return null;
  }
  function phraseEnsureVisible() {
    var row = phraseRowAt(PB.sel), top = 28, vis = scr.H - 4 - top;
    if (!row) return;
    if (row.y < PB.scroll) PB.scroll = row.y;
    else if (row.y + row.h > PB.scroll + vis) PB.scroll = row.y + row.h - vis;
    PB.scroll = clamp(Math.round(PB.scroll), 0, PB.maxScroll);
  }
  function phraseSpeak(i) {
    var p = PB.list && PB.list[i];
    if (p && p[P.target]) say(String(p[P.target]), true);
  }
  function openPhrasebook() {
    stopFrames();
    stopBlink();
    titleUnmount();
    run = null;
    screen = "phrases";
    PB.scroll = 0; PB.sel = 0; PB.maxScroll = 0;
    render();
  }

  function drawScreen() {
    if (screen === "title") return [];
    if (screen === "phrases") return phrasebookView();
    if (screen === "path") {
      PM.path = pathModel();
      var res = Views.path(scr, PM, TT);
      if (PM.center) {
        /* first look: the first unfinished stop in trip order is in the middle. Every stone done means there is
           no current one, so the last one is used as the anchor (marked for one draw, its own geometry read,
           then put back). */
        PM.center = false;
        var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les), bi;
        for (bi = 0; PM.back && bi < STOPS.length; bi++) if (STOPS[bi].id === PM.back) { first = STOPS[bi]; break; }
        PM.back = "";
        var anchor = first ? pathAnchor(PM.path, first.n) : 0, mark = null, u, ls;
        if (!anchor) {
          for (u = PM.path.units.length - 1; u >= 0 && !mark; u--) {
            ls = PM.path.units[u].lessons;
            if (ls.length) mark = ls[ls.length - 1];
          }
          if (mark) {
            mark.state = "now";
            anchor = Views.path(scr, PM, TT).nowY;
            mark.state = "done";
          }
        }
        PM.scroll = Math.max(0, Math.min(res.height - res.view, anchor - Math.floor(res.view / 2)));
        res = Views.path(scr, PM, TT);
      }
      PM.maxScroll = Math.max(0, res.height - res.view);
      drawUnitSign();
      return res.targets;
    }
    if (!run) return [];
    if (run.step === "part") return partView();
    if (run.step === "warm") return warmView();
    if (run.step === "play") {
      var cur = run.moment;
      if (cur && cur.kind === "free") return freeView();
      if (cur && cur.kind === "serve") return serveView();
      if (cur && cur.kind === "cut") return cutView();
      if (!cur || cur.kind === "end") return [];
      var lesson = BY_ID[run.playOf] || { cast: {} }, col = scr.column();
      /* the check line's receipt is the content: the picture under it would only be covered, and a short stage
         needs the room (a packed screen's box otherwise sits under the bill) */
      var receiptNow = receiptOn(), pic = drawPicture(lesson.scene, cur.act, false);
      var m = {
        pic: pic,
        line: { name: "", en: "", zh: "" }, choices: [], voice: false,
        total: playTotal(), done: playDone(), phase: "ask", fb: null, sel: -1, answer: -1,
        focus: run.keys ? run.focus : "", keys: run.keys, dialog: run.dialog
      };
      /* one picture band and one speech box for every line of this lesson (kit 0.5.0) */
      m.layout = layoutFor(BY_ID[run.playOf], pic);
      /* a check line with no band at all (a small stage) gives its picture up to the bill: the box would otherwise
         sit under the card, and the picture would be covered anyway. A tall stage keeps its picture; the bill lies at
         the foot under the box. */
      if (receiptNow && (!m.layout || !m.layout.band)) m.pic = null;
      if (cur.kind === "choice") {
        m.line = { name: TXT.youSay, en: cur.hint || "", zh: "" };
        if (P.reading && cur.hintPy) m.line.py = cur.hintPy;
        m.choices = cur.choices;
      } else if (cur.kind === "oops") {
        m.line = sceneLine(speakerName(cur.who, lesson), cur);
        m.voice = voiceOn() && cur.who !== "you";
      } else {
        m.line = sceneLine(speakerName(cur.who, lesson), cur);
        m.voice = voiceOn() && cur.who !== "you";
      }
      var out = Views.scene(scr, m, TT);
      fitBox({ x: col.x, y: 0, w: col.w, h: scr.H });
      if (receiptNow && EXT.receipt && typeof EXT.receipt.draw === "function") {
        /* the speech box, so a receipt never lies over the line being said: under it when there is room, else over
           the picture above it */
        var said = null;
        out.forEach(function (t) { if (t.id === "next" && !said) said = t.r; });
        out.push({ id: "receipt", r: EXT.receipt.draw(scr, data.picks, said ? { boxTop: said.y, boxBottom: said.y + said.h } : {}) });
      }
      fitBox({ x: col.x, y: 0, w: col.w, h: scr.H });
      /* the hint and the lesson's name stand right under the box, never at the foot of a tall stage. The box's own
         bottom is used, so a screen that packed itself (a short stage's picture back in place) keeps them under it. */
      if (!m.choices.length && scr.H >= 250) {
        var saidBox = null;
        out.forEach(function (t) { if (t.id === "next" && !saidBox) saidBox = t.r; });
        var ty = saidBox ? saidBox.y + saidBox.h + 6 : (m.layout ? m.layout.keysY : scr.H - 34);
        /* the lesson's name is on the path and the part card before the scene; under "tap to go on" only the
           course's own line (a bill's total) belongs, never the name repeated on every line (owner, 2026-12-02) */
        var under = run.totalLine || "", ul = under ? (scr.measure(under, 1) <= col.w ? [under] : scr.wrap(under, col.w, 1).slice(0, 2)) : [];
        if (ul.length > 1 && ty + 19 + 13 * ul.length > scr.H) ul = ul.slice(0, 1);
        ul.forEach(function (l, i) { scr.center(scr.clip(l, col.w, 1), col.x, col.w, ty + 19 + i * 13, scr.INK, 1); });
        scr.center(TXT.tapOn, col.x, col.w, ty, scr.DARK, 1);
      } else if (!m.choices.length && run.totalLine) {
        scr.center(scr.clip(run.totalLine, col.w, 1), col.x, col.w, scr.H - 20, scr.DARK, 1);
      }
      return out;
    }
    if (run.step === "drill") return drillView();
    if (run.step === "done") return Views.done(scr, { end: run.end, keys: run.keys, focus: run.focus }, TT);
    if (run.step === "photo") return photoView();
    return [];
  }

  /* ---------- drawing and the frame loop ---------- */
  /* every key at least 22 LCD pixels tall (44 css at the smallest stage), even when a view drew it smaller:
     the hit box may stand a little taller than the face. The top bar's own keys are left as they are drawn. */
  function padTargets(list) {
    var out = [], i, t, r, cy;
    for (i = 0; i < list.length; i++) {
      t = list[i]; r = { x: t.r.x, y: t.r.y, w: t.r.w, h: t.r.h };
      if (t.id !== "quit" && t.id !== "back" && t.id !== "anywhere" && r.h < 22) {
        cy = r.y + r.h / 2;
        r.y = Math.round(cy - 11);
        if (r.y < 0) r.y = 0;
        if (r.y + 22 > scr.H) r.y = scr.H - 22;
        r.h = 22;
      }
      out.push({ id: t.id, r: r, skip: t.skip });
    }
    return out;
  }
  function paint() {
    if (!scr) return;
    /* a cutscene's beat ends by itself: the frames keep coming, and this is where the picture's time runs out */
    if (run && run.step === "play" && !run.dialog && run.moment && run.moment.kind === "cut" && Date.now() - (run.cutT0 || 0) >= CUT_MS) {
      advancePlay(0);
      return;
    }
    syncLeave();
    if (screen === "title") { titleSync(); targets = []; return; }
    if (titleCanvas || titleMenu) titleUnmount();
    var changed = scr.fit();
    if (changed) {
      if (screen === "path") PM.center = true;
      LAYOUTS = {};                  /* another LCD grid: the lessons' picture bands and boxes are worked out again */
    }
    targets = padTargets(drawScreen());
    scr.present();
    armGuard();
  }
  /* what the screen is showing, for the 400 ms guard: it changes when the step, the part, the question, its
     scene line, the serve moment, the phase (ask/fb) or the quit box really changes — and never when a tile
     is placed, a word picked or a dish named, so those leave the next tap alone. A line of dialogue is not a new
     screen (tapping through the scene stays quick); a choice, a menu or the meal arriving is. */
  function screenKey() {
    if (screen === "title") return "title";
    if (screen === "phrases") return "phrases";
    if (screen === "path") return "path";
    if (!run) return "run";
    var key = run.step + "|" + (run.part || "") + "|" + (run.dialog ? "dlg" : "-");
    if (run.step === "drill") key += "|" + (run.drill ? run.drill.index() : 0) + "|" + run.phase;
    else if (run.step === "play") key += "|" + (run.moment ? run.moment.kind : "") + (run.moment && run.moment.kind === "serve" ? "|" + playDone() : "");
    else if (run.step === "warm" && run.warm) key += "|" + run.warm.phase + "|" + run.warm.at;
    return key;
  }
  function armGuard() {
    var key = screenKey();
    if (key === guardKey && guard) return;
    guardKey = key;
    guard = LoLearn.ui.guard(400);
  }
  /* a screen changed: repaint, and let armGuard start the 400 ms quiet only when it really is another screen
     (LoLearn.ui.guard) */
  function render() {
    paint();
    if (wantsFrames()) startFrames(); else stopFrames();
  }
  function wantsFrames() {
    return screen === "run" && !!run && run.step === "play" && !run.dialog;
  }
  function startFrames() {
    if (raf || !wantsFrames()) return;
    lastPaintAt = 0;
    raf = requestAnimationFrame(frame);
  }
  function stopFrames() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function frame(now) {
    raf = 0;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!wantsFrames()) return;
    if (now - lastPaintAt >= 80) { lastPaintAt = now; paint(); }
    if (wantsFrames()) raf = requestAnimationFrame(frame);
  }
  function startBlink() {
    if (blinkTimer) return;
    blinkTimer = setInterval(function () {
      if (screen !== "path" || (typeof document !== "undefined" && document.hidden)) { stopBlink(); return; }
      PM.blink = !PM.blink;
      paint();
    }, 600);
  }
  function stopBlink() { if (blinkTimer) { clearInterval(blinkTimer); blinkTimer = null; } }
  /* back: the stop just played or left, so the path opens where the learner was (owner, 2026-12-01: it jumped to
     the first unfinished stone, often another unit); from the title it opens at the first unfinished one */
  function openPath(back) {
    titleUnmount();
    PM.center = true; PM.scroll = 0; PM.keys = false; PM.focus = ""; PM.back = back || "";
    screen = "path";
    run = null;
    stopFrames();
    startBlink();
    render();
  }

  /* ---------- what a target does ---------- */
  /* the next key on the match board: the first unmatched English; after a left pick the right that belongs to
     it; after a right pick the left that belongs to it; after a match the next unmatched English */
  function warmDefaultId() {
    var w = run && run.warm, i, j, key;
    if (!w || w.phase !== "match") return "";
    if (w.selL >= 0 && w.selR < 0) {
      key = w.left[w.selL].key;
      for (j = 0; j < w.right.length; j++) if (!w.matched["R" + j] && w.right[j].key === key) return "R" + j;
    }
    if (w.selR >= 0 && w.selL < 0) {
      key = w.right[w.selR].key;
      for (i = 0; i < w.left.length; i++) if (!w.matched["L" + i] && w.left[i].key === key) return "L" + i;
    }
    for (i = 0; i < w.left.length; i++) if (!w.matched["L" + i]) return "L" + i;
    return "";
  }
  /* the cursor moves on only for a player on the keys. After a tap it sat on the right half of the pair (a hint
     the finger never asked for), and since the board keeps the cursor's row in view, every drag snapped back to it:
     the board could not be scrolled (owner, 2026-12-01, u1-1's "check a bag") */
  function warmFocusNext() {
    if (byTouch) { run.focus = ""; run.keys = false; return; }
    run.focus = warmDefaultId();
    run.keys = !!run.focus;
  }
  function warmWrongPending() {
    if (!run || !run.warm || !run.warm.wrong) return false;
    for (var k in run.warm.wrong) if (has(run.warm.wrong, k)) return true;
    return false;
  }
  function defaultId() {
    if (screen === "path") {
      var first = CourseMap.firstUnfinished(UNITS, TRIP_NUMS, data.prog.les);
      return first ? "n" + first.n : "";
    }
    if (!run) return "";
    if (run.dialog) return "dlg0";
    if (run.step === "part") return "next";
    if (run.step === "done") return "next";
    if (run.step === "photo") return "next";
    if (run.step === "warm") {
      return Warmup.current(run.warm).kind === "match" ? warmDefaultId() : "next";
    }
    if (run.step === "play") {
      var k = run.moment && run.moment.kind;
      if (k === "serve") return run.moment.show && run.moment.show.length ? "dish0" : "next";
      return k === "choice" || k === "free" ? "opt0" : "next";
    }
    if (run.phase === "fb") return "next";
    if (run.ex && run.ex.view === "build") return run.placed.length ? "check" : "tile0";
    if (run.ex && run.ex.view === "fill") {
      return run.filled.length && run.filled.indexOf(null) < 0 ? "check" : "tile0";
    }
    return "opt0";
  }
  function focusIndex() {
    var want = screen === "path" ? PM.focus : (run ? run.focus : "");
    for (var i = 0; i < targets.length; i++) if (targets[i].id === want) return i;
    return -1;
  }
  function pathActivate(id) {
    if (id === "back") { sfx("tap"); openTitle(); return; }
    if (id === "review") { startReview(); return; }
    if (id.indexOf("n") !== 0) return;             /* a tab is a label for now */
    var n = Number(id.slice(1)), stop = STOPS[n], rec = stop ? unitRec(stop.unit) : null;
    if (!stop || !rec || rec.order.indexOf(stop.id) < 0) return;
    if (!LoLearn.progress.open(rec.order, data.prog.les, stop.id)) { sfx("err"); return; }
    sfx("tap");
    if (stop.test) startUnitTest(stop.unit);
    else startRun([stop.id], "lesson");
  }
  function playActivate(id) {
    var cur = run.moment;
    if (!cur) return;
    if (id === "hear") { if (cur.en) say(cur.en, true); return; }
    if (id === "receipt") { sfx("tap"); advancePlay(0); return; }
    if (cur.kind === "serve") {
      if (id.indexOf("dish") === 0) { var di = Number(id.slice(4)); if (di >= 0) pickDish(di); return; }
      if (id === "next") { sfx("tap"); advancePlay(0); }
      return;
    }
    if (cur.kind === "choice" || cur.kind === "free") {
      if (id.indexOf("opt") !== 0) return;
      var k = Number(id.slice(3));
      var n = cur.kind === "choice" ? cur.choices.length : cur.options.length;
      if (k < 0 || k >= n) return;
      sfx("tap");
      advancePlay(k);
      return;
    }
    if (id === "next") { sfx("tap"); advancePlay(0); }
  }
  function drillActivate(id) {
    var ex = run.ex;
    if (id === "hear") { if (ex && ex.say) say(ex.say, true); return; }
    if (id === "noaudio") { if (run.phase === "ask") { sfx("tap"); goQuiet(); } return; }
    if (id === "next") { if (run.phase === "fb") nextExercise(); return; }
    if (run.phase !== "ask" || !ex) return;
    if (id.indexOf("opt") === 0 && (ex.view === "pick" || ex.view === "reply")) {
      var k = Number(id.slice(3));
      if (!(k >= 0 && k < ex.options.length)) return;
      run.sel = k; run.keys = false;
      checkDrill(k);
      return;
    }
    if (ex.view === "fill") {
      if (id.indexOf("tile") === 0) {
        var t = Number(id.slice(4));
        if (!(t >= 0 && t < ex.tiles.length) || run.filled.indexOf(t) >= 0) return;
        var at = run.filled.indexOf(null);
        if (at < 0) return;
        run.filled[at] = t; sfx("tap"); render();
        return;
      }
      if (id.indexOf("gap") === 0) {
        var g = Number(id.slice(3));
        if (g >= 0 && g < run.filled.length) { run.filled[g] = null; sfx("tick"); render(); }
        return;
      }
      if (id === "check") {
        if (!run.filled.length || run.filled.indexOf(null) >= 0) { sfx("err"); return; }
        checkDrill(run.filled.slice());
        return;
      }
    }
    if (ex.view === "build") {
      if (id.indexOf("tile") === 0) {
        var b = Number(id.slice(4));
        if (!(b >= 0 && b < ex.tiles.length) || run.placed.indexOf(b) >= 0) return;
        run.placed.push(b); sfx("tap"); render();
        return;
      }
      if (id.indexOf("slot") === 0) {
        var s = Number(id.slice(4));
        if (s >= 0 && s < run.placed.length) { run.placed.splice(s, 1); sfx("tick"); render(); }
        return;
      }
      if (id === "check") {
        if (!run.placed.length) { sfx("err"); return; }
        checkDrill(run.placed.slice());
      }
    }
  }
  /* the path stone of the run being left: a lesson's own, a unit quiz's; a review has none */
  function runStop() {
    if (!run) return "";
    if (run.kind === "test") return CourseMap.testId(run.unit || 4);
    if (run.kind === "lesson" && run.ids && run.ids.length) return run.ids[0];
    return "";
  }
  function leaveRun() {
    var back = runStop();
    stopWarmTimer();
    stopDrillSay();
    stopFrames();
    openPath(back);
  }
  function activate(id) {
    if (!settled || !id) return;
    if (id === "anywhere") id = "next";
    /* a hurried tap after the screen changed must not answer the next question or skip a card; the quit key is
       always open, since leaving is never an accident the guard should stop */
    if (id !== "quit" && guard && !guard()) return;
    if (screen === "title") {
      if (id === "learn") titlePick(0); else if (id === "phrases") titlePick(1);
      return;
    }
    if (screen === "phrases") {
      if (id === "back") { sfx("tap"); openTitle(); return; }
      if (id.indexOf("p") === 0) {
        var pi = Number(id.slice(1));
        if (!(pi >= 0 && pi < PB.count)) return;
        PB.sel = pi;
        phraseSpeak(pi);
        render();
      }
      return;
    }
    if (screen === "path") { pathActivate(id); return; }
    if (!run) return;
    if (id === "quit") {
      stopWarmTimer();
      stopWarmSayTimer();
      if (run.step === "warm" && run.warm && Warmup.current(run.warm).kind === "match") Warmup.clearWrong(run.warm);
      run.dialog = true; run.keys = false; run.focus = "dlg0";
      render();
      return;
    }
    if (run.dialog) {
      if (id === "dlg0") {
        run.dialog = false; run.focus = "";
        if (run.step === "warm" && run.warm) {
          var wc = Warmup.current(run.warm);
          if (wc.kind === "match") {
            if (Warmup.allMatched(run.warm)) { showPart("scene"); return; }
            warmFocusNext();
            render();
            return;
          }
          if (wc.kind === "card") sayWarmCard();
        }
        render();
      } else if (id === "dlg1") { leaveRun(); }
      return;
    }
    if (run.step === "warm") { warmActivate(id); return; }
    if (run.step === "part") { partNext(); return; }
    if (run.step === "play") { playActivate(id); return; }
    if (run.step === "drill") { drillActivate(id); return; }
    if (run.step === "done" && id === "next") { sfx("tap"); leaveRun(); return; }
    if (run.step === "photo" && id === "next") { sfx("tap"); leaveRun(); }
  }

  /* ---------- touch first, then the keys; both read the same targets ---------- */
  function pointerDown(e) {
    if (!settled || !scr) return;
    byTouch = true;
    stopFling();                                   /* a finger on a moving list stops it, as on a phone */
    var board = warmBoard(), p = scr.point(e);
    drag = {
      p: p, scroll: board ? board.scroll || 0 : screen === "phrases" ? PB.scroll : PM.scroll, moved: false
    };
    flick.down(p.y, Date.now());
  }
  /* ---------- the fling: a list let go while moving keeps going and slows down (owner, 2026-12-01: the path
     stopped dead under the finger). LoLearn.ui.fling keeps the finger's speed and its decay; this drives the
     frames for whichever list the finger moved. ---------- */
  var flick = LoLearn.ui.fling(), flickRun = 0;
  /* the scroll a drag or a fling moves: the warm-up board, the phrasebook or the path, read and written alike */
  function scrollBox() {
    var board = warmBoard();
    if (board) return { get: function () { return board.scroll || 0; }, set: function (v) { board.scroll = clamp(Math.round(v), 0, board.scrollMax); }, max: function () { return board.scrollMax; } };
    if (screen === "phrases") return { get: function () { return PB.scroll; }, set: function (v) { PB.scroll = clamp(Math.round(v), 0, PB.maxScroll); }, max: function () { return PB.maxScroll; } };
    if (screen === "path") return { get: function () { return PM.scroll; }, set: function (v) { PM.scroll = clamp(Math.round(v), 0, PM.maxScroll); }, max: function () { return PM.maxScroll; } };
    return null;
  }
  function startFling() {
    var box = scrollBox();
    if (!box || !flick.moving()) { flick.stop(); return; }
    var where = screen, pos = box.get(), t0 = Date.now(), me = ++flickRun;
    var tick = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (f) { return setTimeout(f, 16); };
    function step() {
      if (me !== flickRun || screen !== where || !flick.moving()) return;
      var now = Date.now();
      pos = flick.step(now - t0, pos, box.max());
      t0 = now;
      box.set(pos);
      paint();
      if (flick.moving()) tick(step);
    }
    tick(step);
  }
  function stopFling() { flick.stop(); flickRun++; }
  /* the warm-up's match board when it can scroll, else null */
  function warmBoard() {
    if (screen !== "run" || !run || run.step !== "warm" || run.dialog || !run.warm || !run.warm.scrollMax) return null;
    return Warmup.current(run.warm).kind === "match" ? run.warm : null;
  }
  function pointerMove(e) {
    var board = warmBoard();
    if (!drag || (screen !== "path" && screen !== "phrases" && !board)) return;
    var py = scr.point(e).y, dy = py - drag.p.y;
    flick.move(py, Date.now());
    if (Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) {
      if (board) board.scroll = clamp(Math.round(drag.scroll - dy), 0, board.scrollMax);
      else if (screen === "phrases") PB.scroll = clamp(Math.round(drag.scroll - dy), 0, PB.maxScroll);
      else PM.scroll = clamp(Math.round(drag.scroll - dy), 0, PM.maxScroll);
      paint();
    }
  }
  function pointerUp(e) {
    var d = drag;
    drag = null;
    if (!d || !scr) return;
    if (d.moved) {
      flick.up(scr.point(e).y, Date.now());
      startFling();
      return;
    }
    var i = LoLearn.ui.hit(targets, scr.point(e));
    if (i >= 0) activate(targets[i].id);
    else paint();
  }
  function onKey(button) {
    if (!settled) return;
    byTouch = false;
    stopFling();
    var dir = button === "up" || button === "down" || button === "left" || button === "right";
    if (screen === "title") { if (titleMenu) titleMenu.press(button); return; }
    if (screen === "phrases") {
      if (button === "up" || button === "down") {
        PB.sel = clamp(PB.sel + (button === "up" ? -1 : 1), 0, Math.max(0, PB.count - 1));
        phraseEnsureVisible();
        paint();
        return;
      }
      if (button === "a" || button === "start") { if (guard && !guard()) return; phraseSpeak(PB.sel); return; }
      if (button === "b") { openTitle(); return; }
      return;
    }
    if (screen === "path") {
      if (button === "up" || button === "down") {
        PM.scroll = clamp(PM.scroll + (button === "up" ? -34 : 34), 0, PM.maxScroll);
        paint();
        return;
      }
      if (dir) {
        PM.keys = true;
        var at = focusIndex();
        var i = LoLearn.ui.nav(targets, Math.max(0, at), button);
        if (targets[i]) PM.focus = targets[i].id;
        paint();
        return;
      }
      if (button === "a" || button === "start") { var d = defaultId(); if (d) activate(d); return; }
      if (button === "b") { openTitle(); return; }
      return;
    }
    if (!run) return;
    if (dir) {
      run.keys = true;
      var cur = focusIndex();
      var ni = LoLearn.ui.nav(targets, Math.max(0, cur), button);
      if (targets[ni]) run.focus = targets[ni].id;
      paint();
      return;
    }
    if (button === "a") {
      var d = run.focus || defaultId();
      /* the guard covers A as well as a tap; the quit key is the one A never is */
      if (guard && !guard()) return;
      /* the first A shows the cursor on the first option; it never picks it by surprise */
      if (!run.keys && d && (d.indexOf("opt") === 0 || d.indexOf("tile") === 0 || d.charAt(0) === "L" || d.charAt(0) === "R")) {
        run.keys = true; run.focus = d; paint(); return;
      }
      activate(d);
      return;
    }
    if (button === "b") {
      if (run.dialog) { activate("dlg0"); return; }
      if (run.step === "photo" || run.step === "done") { leaveRun(); return; }
      if (run.phase === "ask" && run.ex && run.ex.view === "build" && run.placed.length) {
        run.placed.pop(); sfx("tick"); render(); return;
      }
      activate("quit");
      return;
    }
    if (button === "start") {
      if (run.step === "photo" || run.step === "done") { activate("next"); return; }
      if (run.phase === "fb") { activate("next"); return; }
      if (run.step === "drill" && run.ex) {
        if (run.ex.view === "build" && run.placed.length) { activate("check"); return; }
        if (run.ex.view === "fill" && run.filled.length && run.filled.indexOf(null) < 0) { activate("check"); return; }
      }
      if (run.step === "play" && run.moment && (run.moment.kind === "line" || run.moment.kind === "oops" || run.moment.kind === "serve")) { activate("next"); return; }
      var d2 = defaultId(); if (d2) activate(d2);
    }
  }

  /* ---------- for the e2e: where the targets are and what the app is doing ---------- */
  function cssTargets() {
    if (screen === "title") return titleTargets();
    if (!scr || !canvas) return [];
    var r = canvas.getBoundingClientRect();
    var k = scr.u * (scr.cssW / scr.devW);
    return targets.map(function (t) {
      var o = { id: t.id, r: { x: r.left + t.r.x * k, y: r.top + t.r.y * k, w: t.r.w * k, h: t.r.h * k } };
      if (t.partial) o.partial = true;
      return o;
    });
  }
  function summary() {
    var out = {
      screen: screen, lesson: "", kind: "", step: "", phase: "", index: 0, total: 0,
      free: "", options: 0, noAudio: false, dialog: false, voice: hasVoice(), ready: settled,
      phraseCount: seenPhraseCount(), phraseScroll: PB.scroll, phraseMax: PB.maxScroll,
      pathScroll: PM.scroll, pathMax: PM.maxScroll, flinging: flick.moving(),
      phraseIds: screen === "phrases" && PB.list ? PB.list.map(function (p) { return p.id; }) : [],
      prog: data.prog.les.slice(), seen: data.seen.slice(), due: dueCount(), unitBadge: unitBadge(),
      passed: TRIP.filter(function (u) { return unitPassed(u.n); }).map(function (u) { return u.n; }),
      goal: LoLearn.progress.goalToday(data.prog.goal, today()),
      goalShown: goalShown(today()),
      streak: LoLearn.srs.liveStreak(data.srs.days, today()),
      picks: data.picks, mayTap: !guard || guard(), quitSub: quitSub(), kitQuitSub: TT.quitSub,
      dialogSub: drawnDialog ? drawnDialog[1] : ""
    };
    if (run) {
      out.kind = run.kind;
      out.unit = runUnit();
      out.keys = !!run.keys; out.focus = run.focus || "";
      out.step = run.step;
      out.lesson = run.playOf || "";
      out.part = run.part || "";
      out.noAudio = !!run.noAudio;
      out.dialog = !!run.dialog;
      out.keys = !!run.keys;
      out.focus = run.focus || "";
      out.totalLine = run.totalLine || "";
      out.index = run.at;
      out.total = run.ids.length;
      if (run.step === "part") {
        var pc = partCard();
        out.phase = run.part;
        out.total = run.due ? run.due.length : run.ids.length;
        out.partName = pc.name;
        out.partSub = pc.sub;
        out.partRow = pc.parts.map(function (c) { return c.label; });
        out.partOn = pc.parts.map(function (c) { return c.on; });
      } else if (run.step === "warm" && run.warm) {
        var wc = Warmup.current(run.warm);
        out.phase = wc.kind;
        out.index = run.warm.at;
        out.total = run.warm.total;
        out.warm = {
          phase: run.warm.phase, at: run.warm.at, cards: run.warm.cards.length, total: run.warm.total,
          matched: Warmup.matchedCount(run.warm), skip: !!run.warm.skip,
          wrong: Object.keys(run.warm.wrong), left: run.warm.left, right: run.warm.right,
          scroll: run.warm.scroll || 0, scrollMax: run.warm.scrollMax || 0
        };
      } else if (run.step === "play" && run.moment) {
        var c = run.moment;
        out.phase = c.kind;
        out.free = c.free || "";
        out.options = (c.kind === "choice" ? c.choices : c.kind === "free" ? c.options : []).length;
        out.answer = c.kind === "choice" ? c.answer : -1;
        out.labels = (c.kind === "choice" ? c.choices.map(function (x) { return x.text; })
          : c.kind === "free" ? c.options.map(function (x) { return x.label; }) : []);
        if (c.kind === "free") {
          out.subLabels = freeOptions(c).map(function (o) { return o.sub; });
          out.keyW = run.freeKeyW || 0;
          out.keyH = run.freeKeyH || 0;
          out.labelW = (c.options || []).map(function (o) { return scr.measure(String(o.label || ""), 1); });
        }
        if (c.kind === "serve") {
          out.serve = c.show.map(function (d) { return d.item; });
          out.serveKeys = c.show.map(function (d) { return d.key; });
          out.dish = run.serveSel >= 0 && c.show[run.serveSel] ? c.show[run.serveSel].item : "";
          out.label = out.dish ? dishLabel(out.dish) : "";
          out.serveBoxes = run.serveBoxes || null;
          out.labelBox = run.labelBox || null;
        }
        out.level = c.level || 0;
      } else if (run.step === "drill") {
        out.phase = run.phase;
        out.type = run.ex ? run.ex.type : "";
        out.ex = run.ex;
        out.fb = run.fb;
        out.gapW = run.gapW || 0;
        out.index = run.drill ? run.drill.index() : 0;
        out.total = run.drill ? run.drill.count() : 0;
        out.placed = run.placed.slice();
        out.filled = run.filled.slice();
      } else if (run.step === "photo") { out.phase = "photo"; out.photo = run.photo; }
      else if (run.step === "done") { out.phase = "done"; out.end = run.end; }
      if (run.step === "play") out.receipt = receiptOn() ? receiptData() : null;
    }
    if (screen === "path" && scr) out.foot = pathModel().foot;
    return out;
  }

  /* ---------- boot ---------- */
  canvas = document.createElement("canvas");
  canvas.className = "learn";
  document.getElementById("stage").appendChild(canvas);
  scr = LoLearn.ui.create(canvas, { font: (typeof LoTitle !== "undefined" && LoTitle.fontData) ? LoTitle.fontData() : null,
    big: O.big || null });
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", function () { drag = null; });

  function relayout() {
    if (!scr || !settled) return;
    LAYOUTS = {};                    /* another stage size: the lessons' picture bands and boxes are worked out again */
    paint();
    if (screen === "path") startBlink();
  }
  window.addEventListener("resize", relayout);
  if (typeof window.ResizeObserver === "function") new window.ResizeObserver(relayout).observe(document.documentElement);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") {
      stopFrames(); stopBlink(); stopWarmTimer(); stopWarmSayTimer(); stopDrillSay();
      return;
    }
    if (run && run.step === "warm" && run.warm) {
      var wc = Warmup.current(run.warm);
      if (wc.kind === "match") {
        if (Warmup.allMatched(run.warm)) { showPart("scene"); return; }
        if (warmWrongPending()) { Warmup.clearWrong(run.warm); warmFocusNext(); }
      } else if (wc.kind === "card") sayWarmCard();
    }
    relayout();
    if (wantsFrames()) { paint(); startFrames(); }
  });
  if (typeof PAD !== "undefined" && PAD.on) PAD.on("press", onKey);
  else document.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k.indexOf("Arrow") === 0) { e.preventDefault(); onKey(k.slice(5).toLowerCase()); }
    else if (k === "x" || k === "X") { e.preventDefault(); onKey("a"); }
    else if (k === "z" || k === "Z") { e.preventDefault(); onKey("b"); }
    else if (k === "Enter") { e.preventDefault(); onKey("start"); }
  }, false);
  document.documentElement.lang = LANG === "en" ? "en" : "zh-CN";

  window[O.testHook || "__et"] = { targets: cssTargets, state: summary };

  render();
  if (typeof PAD !== "undefined" && PAD.load) {
    PAD.load(KEY).then(function (saved) {
      applyLoad(SaveDoc.load(saved, false, ORDER, LESSON_IDS));
    }, function () {
      applyLoad(SaveDoc.load(null, true, ORDER, LESSON_IDS));
    });
  } else {
    loaded = true; settled = true; render();
  }
  }

  return {
    VERSION: VERSION, CUT_MS: CUT_MS, profiles: profiles, segProfile: segProfile, setup: setup, profile: profile,
    play: play, drill: drill, warm: warm, parts: parts, map: map, save: saveDoc, quiz: quiz, art: art, app: app,
    /* the characters the library itself puts on screen (map.numText's Chinese numerals). The bundler leaves the
       library's code out of the app's font subset and reads this line instead, as it does lo-learn's */
    GLYPHS: "零一两三四五六七八九十"
  };
})();
if (typeof window !== "undefined") window.LoCourse = LoCourse;
