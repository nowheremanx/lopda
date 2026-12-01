/* English travel: the exercises around one lesson's dialogue. MIT License.
   No DOM, no PAD and no clock. It registers six types with LoLearn.ex and turns a lesson's `drill` list into
   exercises; every wrong word and meaning comes from the same lesson, so a question never needs knowledge the
   lesson has not shown. Choosing what to say next is the scene's job, not the practice's: the practice asks the
   Chinese of a line and three English lines instead.

     meaning  a line, three Chinese meanings               view "pick"
     english  a line's Chinese, three English lines of the lesson  view "pick", read aloud on a right answer
     reply    an old course's choice of what you say next  view "reply"; registered only so a save or a script
              written by an older build cannot crash, and never built from lesson.drill (that asks `english` instead)
     fill     the learner's line with 1-2 blanks and four word tiles (the gaps + 2 words from the lesson)  view "fill"
     order    the words of a line, shuffled, to put back   view "build"
     listen   a word heard, four words to choose           view "pick"

   API:
     Drill.build(lesson, seed, lang)   -> one exercise per item of lesson.drill, in order. `lang` picks the cast
                                          names ("zh" by default, "en" for an English UI). `seed` makes every
                                          shuffle repeatable. An old course's `reply` item is asked as `english`
                                          on its own line.
     Drill.review(lesson, phrase, seed, lang, kind) -> one exercise for a phrase in the daily review, built from
                                          its source line (falling back to the phrase's own words when that line is
                                          a free-line title). `kind` is "meaning", "english", "fill" or "order";
                                          without it the seed picks one, and an unusable kind falls back to another.
     Drill.phraseText(lesson, phrase)  -> the {en, zh} sentence a phrase reviews from.
     Drill.again(ex, lesson, seed, lang) -> the same type and target, asked afresh (for a mistake at the end).
     Drill.retry(list, lesson, seed, lang) -> [again() for each exercise in the list].
     Drill.session(lesson, seed, lang) -> a run whose misses are asked once more at the end:
         {current(), answer(ok), done(), count(), index(), misses()}
     Drill.register()                  -> registers the types (done when this file loads).
     Drill.TYPES                       -> the six names.

   `LoLearn.ex.check` reads each exercise: pick types take the option index, fill takes the tile index per gap,
   order takes the tile indices in the learner's order. Each exercise keeps its `target`, so `again` can rebuild
   the same question without keeping the whole course. */
var Drill = (function () {
  var TYPES = ["meaning", "english", "reply", "fill", "order", "listen"];
  var REGISTERED = false;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lines(lesson) { return isObj(lesson) && Array.isArray(lesson.lines) ? lesson.lines : []; }
  function lineAt(lesson, i) { return lines(lesson)[i]; }
  function wordsOf(text) { return String(text === undefined || text === null ? "" : text).split(/\s+/).filter(Boolean); }
  function clean(word) {
    return String(word === undefined || word === null ? "" : word)
      .replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "");
  }
  function norm(word) { return clean(word).toLowerCase().replace(/[’‘]/g, "'"); }
  /* any text's key: Chinese has no case and no word shape, so it is only trimmed and folded */
  function textKey(text) { return String(text === undefined || text === null ? "" : text).replace(/\s+/g, " ").trim().toLowerCase(); }
  function shuffle(ctx, list) { return LoLearn.ex.shuffle(list, ctx.rng); }
  function targetOf(target) { return target && target.word !== undefined ? { word: target.word } : { line: target ? target.line : undefined }; }
  function castName(ctx, who) {
    var cast = isObj(ctx.lesson) && isObj(ctx.lesson.cast) ? ctx.lesson.cast[who] : null;
    if (!cast) return who;
    return ctx.lang === "en" ? cast.en : cast.zh;
  }

  /* every English text a lesson shows, including free options and the lines they insert */
  function englishTexts(lesson) {
    var out = [];
    function add(v) { if (typeof v === "string" && v) out.push(v); }
    function options(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (o) {
        if (!isObj(o)) return;
        add(o.label); add(o.item); add(o.say);
        if (isObj(o.react)) add(o.react.en);
        options(o.more);
        if (Array.isArray(o.then)) o.then.forEach(line);
      });
    }
    function line(l) {
      if (!isObj(l)) return;
      add(l.en);
      if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) { if (isObj(w)) { add(w.en); if (isObj(w.oops)) add(w.oops.en); } });
      options(l.options);
      if (Array.isArray(l.then)) l.then.forEach(line);
    }
    lines(lesson).forEach(line);
    return out;
  }

  /* the words of a lesson, once each, for the word tiles and the listening choices */
  function lessonWords(lesson) {
    var seen = {}, out = [];
    englishTexts(lesson).forEach(function (text) {
      wordsOf(text).forEach(function (raw) {
        var w = clean(raw), key = w.toLowerCase();
        if (!w || w.length < 2 || /^\d/.test(w) || seen[key]) return;
        seen[key] = true;
        out.push(w.toLowerCase());
      });
    });
    return out;
  }

  /* every Chinese line a lesson shows, for the meaning choices */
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
        if (isObj(o.react)) add(o.react.zh);
        options(o.more);
        if (Array.isArray(o.then)) o.then.forEach(line);
      });
    }
    function line(l) {
      if (!isObj(l)) return;
      /* a free line's zh is the menu card's title ("Drinks", "Steak"), not a meaning to offer as an answer */
      if (!l.free) add(l.zh);
      if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) { if (isObj(w) && isObj(w.oops)) add(w.oops.zh); });
      options(l.options);
      if (Array.isArray(l.then)) l.then.forEach(line);
    }
    lines(lesson).forEach(line);
    return out;
  }

  /* the sentences a lesson's dialogue repeats in both languages, for the Chinese-to-English question. Only the
     top-level lines: a free line is a menu card or a pad ("Drinks", "Add a tip?"), not a sentence to translate,
     and a reaction or an inserted line is not one of the dialogue's own lines. */
  function englishPairs(lesson) {
    var out = [], list = lines(lesson), i;
    for (i = 0; i < list.length; i++) {
      var l = list[i];
      if (!isObj(l) || l.free || typeof l.en !== "string" || !l.en || typeof l.zh !== "string" || !l.zh) continue;
      out.push({ en: l.en, zh: l.zh });
    }
    return out;
  }

  /* the sentence that means `meaning`, said in English, and two other sentences of the same lesson that mean
     something else. A wrong key must be plainly wrong (owner): never the same sentence, never one with the same
     Chinese, so only one key can be right. */
  function englishOptions(ctx, right, meaning, pairs) {
    var seenEn = {}, seenZh = {}, wrong = [];
    seenEn[textKey(right)] = true;
    seenZh[textKey(meaning)] = true;
    pairs.forEach(function (p) {
      var ke = textKey(p.en), kz = textKey(p.zh);
      if (seenEn[ke] || seenZh[kz]) return;
      seenEn[ke] = true;
      seenZh[kz] = true;
      wrong.push(p.en);
    });
    return pickList(ctx, right, shuffle(ctx, wrong), 2);
  }

  /* the sentence a phrase reviews from. A phrase's `line` is where it appears, but 4-2's "I'll have the ..."
     points at the free main-course menu, whose line is the menu's title ("Main course"), not a sentence: such a
     line falls back to the phrase's own words, so a review never asks the meaning of a menu heading. */
  function phraseText(lesson, phrase) {
    var line = lineAt(lesson, phrase && phrase.line);
    if (isObj(line) && !line.free && typeof line.en === "string" && line.en) {
      return { en: line.en, zh: typeof line.zh === "string" && line.zh ? line.zh : String((phrase && phrase.zh) || "") };
    }
    return { en: String((phrase && phrase.en) || ""), zh: String((phrase && phrase.zh) || "") };
  }

  function pickList(ctx, right, wrong, extra) {
    var seen = {}, options = [], i;
    seen[textKey(right)] = true;
    options.push({ text: right });
    for (i = 0; i < wrong.length && options.length < extra + 1; i++) {
      var w = wrong[i], key = textKey(w);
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
      var g = gaps[i], m = new RegExp("(^|[^A-Za-z0-9'])" + escapeRe(g) + "(?=[^A-Za-z0-9']|$)", "i").exec(rest);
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
  var BUILD_WORDS = 7, BUILD_CHARS = 36;
  function buildFits(seq) { return seq.length <= BUILD_WORDS && seq.join(" ").length <= BUILD_CHARS; }
  /* with that many tiles the Chinese to build from has one line over them: twelve characters at the smallest
     screen (lopix12 is 13 px a character, the column 159 px). A longer one was cut with "..." (owner, 2026-12-01).
     tests/english-travel.test.mjs measures every drawn line with the real letters. */
  var BUILD_ZH = 12;
  function zhFits(zh) { return Array.from(String(zh || "")).length <= BUILD_ZH; }

  /* the words of a line, shuffled; never the line's own order (a puzzle should be a puzzle) */
  function scrambled(seq, rng) {
    var tiles = LoLearn.ex.shuffle(seq.slice(), rng), i;
    if (tiles.length > 1 && tiles.join(" ") === seq.join(" ")) {
      var t = tiles[0]; tiles[0] = tiles[1]; tiles[1] = t;
    }
    return tiles;
  }

  var MAKE = {
    meaning: function (ctx, target) {
      var line = lineAt(ctx.lesson, target.line);
      var pool = lessonMeanings(ctx.lesson).filter(function (zh) { return zh !== line.zh; });
      var c = pickList(ctx, line.zh, shuffle(ctx, pool), 2);
      return {
        type: "meaning", view: "pick", target: targetOf(target), ask: "askMeaning",
        big: line.en, say: line.en, autoSay: true, options: c.options, answer: c.answer
      };
    },

    /* the Chinese of a line, three English lines of the same lesson. Silent while the question shows (the
       English would be the answer); the app reads the sentence once the learner is right. */
    english: function (ctx, target) {
      var line = lineAt(ctx.lesson, target.line) || {};
      var en = typeof line.en === "string" ? line.en : "", zh = typeof line.zh === "string" ? line.zh : "";
      var c = englishOptions(ctx, en, zh, englishPairs(ctx.lesson));
      return {
        type: "english", view: "pick", target: targetOf(target), ask: "askEnglish",
        big: zh, say: en, autoSay: false, options: c.options, answer: c.answer
      };
    },

    reply: function (ctx, target) {
      var all = lines(ctx.lesson), prompt = all[target.line], next = all[target.line + 1];
      var right = next ? next.en : "";
      var wrong = [], i;
      if (next && Array.isArray(next.wrong)) next.wrong.forEach(function (w) { if (w && w.en) wrong.push(w.en); });
      for (i = 0; i < all.length; i++) {
        if (i === target.line + 1) continue;
        if (all[i].who === "you" && !all[i].free && all[i].en) wrong.push(all[i].en);
      }
      var c = pickList(ctx, right, shuffle(ctx, wrong), 2);
      return {
        type: "reply", view: "reply", target: targetOf(target),
        line: { name: castName(ctx, prompt.who), en: prompt.en, zh: prompt.zh },
        who: prompt.who, say: prompt.en, autoSay: true, options: c.options, answer: c.answer
      };
    },

    fill: function (ctx, target) {
      var line = lineAt(ctx.lesson, target.line);
      var gaps = Array.isArray(line.gap) ? line.gap.slice() : [];
      var pool = lessonWords(ctx.lesson).filter(function (w) {
        return gaps.every(function (g) { return norm(g) !== norm(w); });
      });
      var extra = shuffle(ctx, pool).slice(0, 2);
      var tiles = shuffle(ctx, gaps.concat(extra));
      return {
        type: "fill", view: "fill", target: targetOf(target),
        parts: splitGaps(line.en, gaps), gapWords: gaps, tiles: tiles,
        hint: line.zh, answer: gaps.join(", ")
      };
    },

    order: function (ctx, target) {
      var line = lineAt(ctx.lesson, target.line), text = line.en, zh = line.zh, seq = wordsOf(text), i;
      /* a line too long for the smallest build screen (4-3's "Excuse me, can we get the check, please?")
         asks its own phrase instead: the phrase is that line's saying, and six words fit */
      if ((!buildFits(seq) || !zhFits(zh)) && Array.isArray(ctx.lesson.phrases)) {
        for (i = 0; i < ctx.lesson.phrases.length; i++) {
          var p = ctx.lesson.phrases[i];
          if (p && p.line === target.line && typeof p.en === "string" && p.en && !/\.\.\./.test(p.en)) {
            /* the phrase's own Chinese too: the line's would ask a longer sentence than the tiles build (u3-1's
               "...and a credit card?") and run past the build card's one line */
            text = p.en; seq = wordsOf(text); if (typeof p.zh === "string" && p.zh) zh = p.zh; break;
          }
        }
      }
      return {
        type: "order", view: "build", target: targetOf(target),
        tiles: scrambled(seq, ctx.rng), seq: seq, sentence: seq.join(" "),
        en: text, zh: zh, say: text, answer: seq.join(" ")
      };
    },

    listen: function (ctx, target) {
      var word = target.word, key = norm(word);
      var pool = lessonWords(ctx.lesson).filter(function (w) { return norm(w) !== key; });
      /* near the word's length first, so a short word is never asked against four long ones */
      pool.sort(function (a, b) { return Math.abs(a.length - word.length) - Math.abs(b.length - word.length); });
      var wrong = shuffle(ctx, pool.slice(0, Math.max(12, 3))).slice(0, 3);
      var c = pickList(ctx, word, shuffle(ctx, wrong), 3);
      return {
        type: "listen", view: "pick", target: targetOf(target), ask: "askHear",
        big: "", say: word, autoSay: true, options: c.options, answer: c.answer
      };
    }
  };

  /* ---------- the daily review: one phrase, one question from its source line ---------- */

  var REVIEW_TYPES = ["meaning", "english", "fill", "order"];

  /* the longest word that can be a gap, so a fill is never "to" or "a" */
  function gapWord(text) {
    var words = wordsOf(text).map(clean).filter(function (w) { return /^[A-Za-z']{2,}$/.test(w); });
    var best = "";
    words.forEach(function (w) { if (w.length > best.length) best = w; });
    return best;
  }

  function reviewTarget(phrase) { return { phrase: phrase && phrase.id }; }

  var REVIEW_MAKE = {
    meaning: function (ctx, phrase, text) {
      var pool = [];
      (Array.isArray(ctx.lesson.phrases) ? ctx.lesson.phrases : []).forEach(function (p) {
        if (p && p.id !== phrase.id && typeof p.zh === "string" && p.zh && p.zh !== text.zh) pool.push(p.zh);
      });
      lessonMeanings(ctx.lesson).forEach(function (zh) { if (zh !== text.zh) pool.push(zh); });
      var c = pickList(ctx, text.zh, shuffle(ctx, pool), 2);
      return {
        type: "meaning", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
        ask: "askMeaning", big: text.en, say: text.en, autoSay: true, options: c.options, answer: c.answer
      };
    },

    english: function (ctx, phrase, text) {
      /* "..." is a template ("I'll have the ..., please."), not a sentence to translate: ask it another way */
      if (!text.en || !text.zh || /\.\.\.|…/.test(text.en)) return null;
      var c = englishOptions(ctx, text.en, text.zh, englishPairs(ctx.lesson));
      return {
        type: "english", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
        ask: "askEnglish", big: text.zh, say: text.en, autoSay: false, options: c.options, answer: c.answer
      };
    },

    fill: function (ctx, phrase, text) {
      var gap = gapWord(text.en), i, n = 0;
      if (!gap) return null;
      var pool = lessonWords(ctx.lesson).filter(function (w) { return norm(w) !== norm(gap); });
      var parts = splitGaps(text.en, [gap]);
      for (i = 0; i < parts.length; i++) if (parts[i] === null) n++;
      if (!n) return null;
      return {
        type: "fill", view: "fill", target: reviewTarget(phrase), review: true, phrase: phrase.id,
        parts: parts, gapWords: [gap], tiles: shuffle(ctx, [gap].concat(shuffle(ctx, pool).slice(0, 2))),
        hint: text.zh, answer: gap
      };
    },

    order: function (ctx, phrase, text) {
      /* the line's words are the review's; when they would not fit the build screen, the phrase's own (u1-2's
         "Could I get a blanket?" for "Excuse me, could I get a blanket?") */
      if ((!buildFits(wordsOf(text.en)) || !zhFits(text.zh)) && phrase.en && phrase.zh && !/\.\.\./.test(phrase.en)) {
        text = { en: String(phrase.en), zh: String(phrase.zh) };
      }
      if (!zhFits(text.zh)) return null;
      var words = wordsOf(text.en);
      if (words.length < 3 || !buildFits(words) || /\.\.\./.test(text.en)) return null;
      return {
        type: "order", view: "build", target: reviewTarget(phrase), review: true, phrase: phrase.id,
        tiles: scrambled(words, ctx.rng), seq: words.slice(), sentence: words.join(" "),
        en: text.en, zh: text.zh, say: text.en, answer: words.join(" ")
      };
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
    var ctx = context(lesson, seed, lang), text = phraseText(lesson, phrase), seq = [], i;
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
    return { lesson: lesson, rng: LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0), lang: lang === "en" ? "en" : "zh" };
  }

  function build(lesson, seed, lang) {
    var ctx = context(lesson, seed, lang), list = isObj(lesson) && Array.isArray(lesson.drill) ? lesson.drill : [], out = [];
    list.forEach(function (d) {
      if (!isObj(d) || TYPES.indexOf(d.type) < 0) return;
      /* an old course's reply (the learner picks what to say next) is asked as Chinese -> English on its own
         line: the type stays registered, so a script or a save from before the change still runs */
      var type = d.type === "reply" ? "english" : d.type;
      var target = d.type === "listen" ? { word: d.word } : { line: d.line };
      out.push(LoLearn.ex.make(type, ctx, target));
    });
    return out;
  }

  function again(ex, lesson, seed, lang) {
    if (!isObj(ex) || TYPES.indexOf(ex.type) < 0) return null;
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
    return {
      current: function () { return at < list.length ? list[at] : null; },
      answer: function (ok) {
        if (at >= list.length) return;
        if (!ok) misses.push(list[at]);
        at += 1;
        if (at >= list.length && !second && misses.length) {
          second = true;
          list = list.concat(retry(misses, lesson, (isFinite(seed) ? seed : 0) + 1, lang));
        }
      },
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
        if (ti === null || ti === undefined || ex.tiles[ti] === undefined || norm(ex.tiles[ti]) !== norm(ex.gapWords[i])) {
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
      return { ok: order.length === ex.tiles.length && text.join(" ") === ex.sentence, answer: ex.sentence };
    }
  };

  register();
  return {
    TYPES: TYPES, REVIEW_TYPES: REVIEW_TYPES, build: build, review: review, phraseText: phraseText,
    again: again, retry: retry, session: session, register: register, buildFits: buildFits
  };
})();
if (typeof module !== "undefined") module.exports = Drill;
