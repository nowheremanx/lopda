/* lo-course.js 0.1.0: the scene-course player for Lo-PDA learning apps. MIT License. See docs/design/lo-course.md.
 *
 * Seven parts, one file, no DOM and no PAD: a course's lesson data in, plain models out, so the same lesson plays
 * the same way in a test and on the phone.
 *
 *   LoCourse.play   one lesson's dialogue: lines, questions, branches, free pads and menus, the serve moment
 *   LoCourse.drill  the exercises around a lesson's dialogue, registered with LoLearn.ex
 *   LoCourse.warm   the warm-up before a scene: teaching cards, then one match board
 *   LoCourse.parts  the card shown between the parts of a lesson
 *   LoCourse.map    the course's map: units, stops, the first unfinished one, a unit's notebook
 *   LoCourse.save   the save document's reader (v1)
 *   LoCourse.quiz   a unit's quiz: ten questions drawn from its lessons' phrases
 *
 * It needs LoLearn (sdk/lo-learn.js) loaded first: the drill registers its exercise types with LoLearn.ex, and
 * every shuffle is LoLearn.ex.rng / LoLearn.ex.shuffle.
 *
 * The profile: a course is written in two languages, the one learned (the target) and the one explaining it (the
 * gloss). English travel is target "en", gloss "zh", so a lesson's line is {en, zh} and so is its phrase. The
 * profile says where those two texts live in the data and how the target language is cut, compared and joined:
 *
 *   target, gloss    the field names, e.g. "en" / "zh"
 *   words(text)      the words of a target sentence
 *   clean(word)      the word without the marks around it
 *   norm(word)       a word cut to what two words are compared by
 *   textKey(text)    a whole text cut to what two texts are compared by
 *   join(tokens)     tiles back into one sentence
 *   wordChar         the characters a word is made of, for a word boundary RegExp
 *   isWord(w)        true for a word that may be a fill's gap
 *   fits             what a build screen and a gloss line hold: {words, chars, gloss}
 *   say              the language the phone's voice reads the target in
 *   first(text)      the first word of an already lowercased target text
 *
 *   LoCourse.setup({profile: LoCourse.profiles.en, ext: {pickKey: fn}});   // the default: profiles.en and {}
 *   var played = LoCourse.play.start(lesson, picks, seed);
 *
 * LoCourse.profiles.en is the only profile so far; a course in another language adds its own. `ext` is what one
 * course has that this library must not know: today only `pickKey(line)`, the notebook key a free menu line writes
 * under (it returns "" for a line that is not its own), with the target text's first word as the fallback.
 *
 * ES5 on purpose: the file is pasted into an app's script tag with no module loader, like lo-learn and lo-title.
 */
var LoCourse = (function () {
  var VERSION = "0.1.0";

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

  /* the English course's profile: target "en", gloss "zh", the behaviour this library was born with */
  var EN = {
    target: "en",
    gloss: "zh",
    words: enWords,
    clean: enClean,
    norm: enNorm,
    textKey: enTextKey,
    join: function (tokens) { return tokens.join(" "); },
    wordChar: "A-Za-z0-9'",
    isWord: function (w) { return /^[A-Za-z']{2,}$/.test(w); },
    fits: { words: 7, chars: 36, gloss: 12 },
    say: { lang: "en" },
    /* play's pick fallback: the first word of a target title, already lowercased by the caller */
    first: function (text) { return String(text === undefined || text === null ? "" : text).split(/\s+/)[0] || ""; }
  };
  var profiles = { en: EN };

  /* the profile and the ext every module reads, at call time, through setup() */
  var P = EN;
  var EXT = {};

  function profile() { return P; }

  function setup(opts) {
    var o = opts || {};
    P = isObj(o.profile) ? o.profile : EN;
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
      return P.first(String((line && line[P.target]) || "").toLowerCase()) || "pick";
    }

    /* the option's own sentence, filled from the option's item, or from the line's template */
    function composeSay(line, opt) {
      var tpl = opt && opt.say !== undefined ? opt.say : line && line.say;
      if (typeof tpl !== "string" || tpl === "") return "";
      var item = opt && opt.item !== undefined ? String(opt.item) : "";
      return tpl.replace(/\{item\}/g, item);
    }

    /* what a picked option puts in the unit notebook: a tip's label ("$10", "20%", "No tip") or the dish's name */
    function storePick(state, line, opt) {
      var key = line && line.free === "tip" ? "tip" : pickKey(line), value = "";
      if (line && line.free === "tip") value = String(opt.label || "");
      else if (opt.item !== undefined) value = String(opt.item);
      else if (String(opt.label || "").toLowerCase() === "water") value = "water";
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

    /* the learner's own line: the picked sentence in the profile's two fields, as course data has it */
    function saidLine(t, g, act) {
      var o = { who: "you", act: act, said: true };
      o[P.target] = t;
      o[P.gloss] = g;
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
        /* a scene line is the picture doing something: the meal arrives and waits for the learner */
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
          var list = [taught], i;
          if (hasAlts) {
            for (i = 0; i < line.alts.length; i++) {
              var alt = line.alts[i];
              if (!isObj(alt)) continue;
              var pick = { text: alt[P.target], ok: true, oops: null, pickKey: line.pick, value: alt.value };
              pick[P.target] = alt[P.target];
              pick[P.gloss] = alt[P.gloss];
              list.push(pick);
            }
          }
          if (Array.isArray(line.wrong)) {
            for (i = 0; i < line.wrong.length; i++) {
              list.push({ text: line.wrong[i][P.target], ok: false, oops: line.wrong[i].oops || null });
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
        return {
          kind: "serve", who: "scene", act: state.act, talk: false, said: false,
          show: (state.show || []).map(function (d) { return { key: d.key, item: d.item }; })
        };
      }
      if (state.phase === "free") {
        var fl = state.freeLine || {};
        return {
          kind: "free", who: "you", act: state.act, talk: false, said: false,
          free: fl.free, title: { en: fl[P.target] || "", zh: fl[P.gloss] || "" }, say: fl.say || "",
          level: state.level,
          options: state.options.map(function (o) {
            return { label: o.label, more: Array.isArray(o.more), item: o.item === undefined ? "" : o.item };
          })
        };
      }
      if (state.phase === "choice") {
        return {
          kind: "choice", who: "you", act: state.act, talk: false, said: false,
          line: { en: "", zh: "" }, choices: state.choices.map(function (c) { return { text: c.text, ok: !!c.ok }; }),
          answer: state.right, hint: state.hint, wrong: state.wrongIndex
        };
      }
      if (state.phase === "oops") {
        var o = state.oops || emptyLine();
        return { kind: "oops", who: o.who, act: state.act, talk: o.who !== "you", said: false,
          en: o[P.target], zh: o[P.gloss], line: { en: o[P.target], zh: o[P.gloss] } };
      }
      var ln = state.line || {};
      return {
        kind: "line", who: ln.who, act: state.act, talk: ln.who !== "you", said: !!ln.said,
        en: ln[P.target] || "", zh: ln[P.gloss] || "", line: { en: ln[P.target] || "", zh: ln[P.gloss] || "" }
      };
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
            state.line.act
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

    /* every target text a lesson shows, including free options and the lines they insert */
    function targetTexts(lesson) {
      var out = [];
      function add(v) { if (typeof v === "string" && v) out.push(v); }
      function options(list) {
        if (!Array.isArray(list)) return;
        list.forEach(function (o) {
          if (!isObj(o)) return;
          add(o.label); add(o.item); add(o.say);
          if (isObj(o.react)) add(o.react[P.target]);
          options(o.more);
          if (Array.isArray(o.then)) o.then.forEach(line);
        });
      }
      function line(l) {
        if (!isObj(l)) return;
        add(l[P.target]);
        if (Array.isArray(l.wrong)) l.wrong.forEach(function (w) { if (isObj(w)) { add(w[P.target]); if (isObj(w.oops)) add(w.oops[P.target]); } });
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
        P.words(text).forEach(function (raw) {
          var w = P.clean(raw), key = w.toLowerCase();
          if (!w || w.length < 2 || /^\d/.test(w) || seen[key]) return;
          seen[key] = true;
          out.push(w.toLowerCase());
        });
      });
      return out;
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
       and a reaction or an inserted line is not one of the dialogue's own lines. */
    function targetPairs(lesson) {
      var out = [], list = lines(lesson), i;
      for (i = 0; i < list.length; i++) {
        var l = list[i];
        if (!isObj(l) || l.free || typeof l[P.target] !== "string" || !l[P.target] || typeof l[P.gloss] !== "string" || !l[P.gloss]) continue;
        out.push({ t: l[P.target], g: l[P.gloss] });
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
       line falls back to the phrase's own words, so a review never asks the meaning of a menu heading. */
    function phrasePair(lesson, phrase) {
      var line = lineAt(lesson, phrase && phrase.line);
      if (isObj(line) && !line.free && typeof line[P.target] === "string" && line[P.target]) {
        return {
          t: line[P.target],
          g: typeof line[P.gloss] === "string" && line[P.gloss] ? line[P.gloss] : String((phrase && phrase[P.gloss]) || "")
        };
      }
      return { t: String((phrase && phrase[P.target]) || ""), g: String((phrase && phrase[P.gloss]) || "") };
    }
    /* the {en, zh} sentence a phrase reviews from (the views' contract) */
    function phraseText(lesson, phrase) {
      var pair = phrasePair(lesson, phrase);
      return { en: pair.t, zh: pair.g };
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
        return {
          type: "meaning", view: "pick", target: targetOf(target), ask: "askMeaning",
          big: line[P.target], say: line[P.target], autoSay: true, options: c.options, answer: c.answer
        };
      },

      /* the gloss of a line, three target lines of the same lesson. Silent while the question shows (the target
         sentence would be the answer); the app reads it once the learner is right. */
      english: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line) || {};
        var t = typeof line[P.target] === "string" ? line[P.target] : "", g = typeof line[P.gloss] === "string" ? line[P.gloss] : "";
        var c = targetOptions(ctx, t, g, targetPairs(ctx.lesson));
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
        var c = pickList(ctx, right, shuffle(ctx, wrong), 2);
        return {
          type: "reply", view: "reply", target: targetOf(target),
          line: { name: castName(ctx, prompt.who), en: prompt[P.target], zh: prompt[P.gloss] },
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
        return {
          type: "fill", view: "fill", target: targetOf(target),
          parts: splitGaps(line[P.target], gaps), gapWords: gaps, tiles: tiles,
          hint: line[P.gloss], answer: gaps.join(", ")
        };
      },

      order: function (ctx, target) {
        var line = lineAt(ctx.lesson, target.line), text = line[P.target], gloss = line[P.gloss], seq = P.words(text), i;
        /* a line too long for the smallest build screen ("Excuse me, can we get the check, please?") asks its own
           phrase instead: the phrase is that line's saying, and six words fit */
        if ((!buildFits(seq) || !glossFits(gloss)) && Array.isArray(ctx.lesson.phrases)) {
          for (i = 0; i < ctx.lesson.phrases.length; i++) {
            var p = ctx.lesson.phrases[i];
            if (p && p.line === target.line && typeof p[P.target] === "string" && p[P.target] && !/\.\.\./.test(p[P.target])) {
              /* the phrase's own gloss too: the line's would ask a longer sentence than the tiles build (u3-1's
                 "...and a credit card?") and run past the build card's one line */
              text = p[P.target]; seq = P.words(text);
              if (typeof p[P.gloss] === "string" && p[P.gloss]) gloss = p[P.gloss];
              break;
            }
          }
        }
        return {
          type: "order", view: "build", target: targetOf(target),
          tiles: scrambled(seq, ctx.rng), seq: seq, sentence: P.join(seq),
          en: text, zh: gloss, say: text, answer: P.join(seq)
        };
      },

      listen: function (ctx, target) {
        var word = target.word, key = P.norm(word);
        var pool = lessonWords(ctx.lesson).filter(function (w) { return P.norm(w) !== key; });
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
      var words = P.words(text).map(function (w) { return P.clean(w); }).filter(function (w) { return P.isWord(w); });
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
        return {
          type: "meaning", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          ask: "askMeaning", big: text.t, say: text.t, autoSay: true, options: c.options, answer: c.answer
        };
      },

      english: function (ctx, phrase, text) {
        /* "..." is a template ("I'll have the ..., please."), not a sentence to translate: ask it another way */
        if (!text.t || !text.g || /\.\.\.|…/.test(text.t)) return null;
        var c = targetOptions(ctx, text.t, text.g, targetPairs(ctx.lesson));
        return {
          type: "english", view: "pick", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          ask: "askEnglish", big: text.g, say: text.t, autoSay: false, options: c.options, answer: c.answer
        };
      },

      fill: function (ctx, phrase, text) {
        var gap = gapWord(text.t), i, n = 0;
        if (!gap) return null;
        var pool = lessonWords(ctx.lesson).filter(function (w) { return P.norm(w) !== P.norm(gap); });
        var parts = splitGaps(text.t, [gap]);
        for (i = 0; i < parts.length; i++) if (parts[i] === null) n++;
        if (!n) return null;
        return {
          type: "fill", view: "fill", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          parts: parts, gapWords: [gap], tiles: shuffle(ctx, [gap].concat(shuffle(ctx, pool).slice(0, 2))),
          hint: text.g, answer: gap
        };
      },

      order: function (ctx, phrase, text) {
        /* the line's words are the review's; when they would not fit the build screen, the phrase's own (u1-2's
           "Could I get a blanket?" for "Excuse me, could I get a blanket?") */
        if ((!buildFits(P.words(text.t)) || !glossFits(text.g)) && phrase[P.target] && phrase[P.gloss] && !/\.\.\./.test(phrase[P.target])) {
          text = { t: String(phrase[P.target]), g: String(phrase[P.gloss]) };
        }
        if (!glossFits(text.g)) return null;
        var words = P.words(text.t);
        if (words.length < 3 || !buildFits(words) || /\.\.\./.test(text.t)) return null;
        return {
          type: "order", view: "build", target: reviewTarget(phrase), review: true, phrase: phrase.id,
          tiles: scrambled(words, ctx.rng), seq: words.slice(), sentence: P.join(words),
          en: text.t, zh: text.g, say: text.t, answer: P.join(words)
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
      return { lesson: lesson, rng: LoLearn.ex.rng(isFinite(seed) ? Math.floor(seed) >>> 0 : 0), lang: lang === "en" ? "en" : "zh" };
    }

    function build(lesson, seed, lang) {
      var ctx = context(lesson, seed, lang), list = isObj(lesson) && Array.isArray(lesson.drill) ? lesson.drill : [], out = [];
      list.forEach(function (d) {
        if (!isObj(d) || TYPES.indexOf(d.type) < 0) return;
        /* an old course's reply (the learner picks what to say next) is asked as gloss -> target on its own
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

    /* the lesson's teach pairs that are complete, in teaching order, in the profile's two fields */
    function teachOf(lesson) {
      var out = [];
      (isObj(lesson) && Array.isArray(lesson.teach) ? lesson.teach : []).forEach(function (t) {
        if (isObj(t) && typeof t[P.target] === "string" && t[P.target] && typeof t[P.gloss] === "string" && t[P.gloss]) {
          out.push({ t: t[P.target], g: t[P.gloss] });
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
      var cards = [], left = [], right = [], i, pairs = teachOf(lesson);
      for (i = 0; i < pairs.length; i++) {
        cards.push({ en: pairs[i].t, zh: pairs[i].g });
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
  var save = (function () {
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

  return {
    VERSION: VERSION, profiles: profiles, setup: setup, profile: profile,
    play: play, drill: drill, warm: warm, parts: parts, map: map, save: save, quiz: quiz,
    /* the characters the library itself puts on screen (map.numText's Chinese numerals). The bundler leaves the
       library's code out of the app's font subset and reads this line instead, as it does lo-learn's */
    GLYPHS: "零一两三四五六七八九十"
  };
})();
if (typeof window !== "undefined") window.LoCourse = LoCourse;
