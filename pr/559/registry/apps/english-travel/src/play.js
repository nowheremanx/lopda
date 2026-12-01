/* English travel: one lesson's play, pure and testable. MIT License.
   No DOM, no PAD and no clock: the app draws what current() says and calls answer() with the key the learner
   pressed, so the same lesson plays the same way in a test and on the phone.

   A lesson is one object of COURSE.lessons (src/course-data.js): lines, cast, scene. A line is spoken by a cast
   member or by "you"; a "you" line with `wrong` becomes a question (the right sentence and its wrong ones,
   shuffled), a line with `alts` becomes a branch (the taught sentence and every alternative are right, each with
   its own `value`; a picked one writes `picks[pick]`), a line with `free` ("tip" or "menu") is a pad or a menu
   with no right answer, and an option may react, carry an act, fill a say template, open `more` keys or insert
   `then` lines (the steak's doneness). A line (or a serve item) with `if` ({pick: value}) plays only when the
   notebook holds that value; a missing pick counts as its line's first `value`, so an old save still plays.

   The API (all ES5, one global):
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

   The bill: 4-2's menu feeds 4-3's check. The prices are the menu's, in cents; New York City's sales tax is
   8.875% of the pre-tax subtotal, rounded to the cent, and a tip is a percentage of the pre-tax subtotal too:
     Play.bill(picks, tipPct) -> {items: [{key, name, cents}], subtotal, tax, tip, total, tipPct}
     Play.tipPctOf(picks)     -> the percentage in a "20%" tip pick, else 0
     Play.money(cents)        -> "$4.50"
     Play.PRICES, Play.TAX    -> the table and 8875 (hundred-thousandths of a dollar). */
var Play = (function () {
  /* docs/design/english-travel.md section 5: the dishes 4-2's menu can put on the table, in cents */
  var PRICES = {
    "lemonade": 300, "iced tea": 300, "water": 0,
    "soup of the day": 700, "garlic bread": 600,
    "chicken salad": 1600, "burger": 1500, "steak": 2800,
    "apple pie": 800, "ice cream": 700
  };
  var TAX = 8875;                       /* 8.875% = 8875 / 100000 */
  var ORDER = ["drink", "starter", "main", "dessert"];
  /* the free lines' English titles name the course; the notebook uses these shorter keys */
  var COURSE_OF = { "drinks": "drink", "starters": "starter", "main course": "main", "steak": "steak", "desserts": "dessert" };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function copyPicks(picks) {
    var out = {};
    if (isObj(picks)) for (var k in picks) if (Object.prototype.hasOwnProperty.call(picks, k)) out[k] = picks[k];
    return out;
  }
  function capital(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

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
      if (Object.prototype.hasOwnProperty.call(cond, k) && pickValue(state, k) !== cond[k]) return false;
    }
    return true;
  }

  /* the notebook key a free line writes under, e.g. "Drinks" -> "drink" */
  function courseOf(line) {
    var en = String((line && line.en) || "").toLowerCase();
    if (COURSE_OF[en]) return COURSE_OF[en];
    var first = en.split(/\s+/)[0] || "pick";
    return first;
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
    var key = line && line.free === "tip" ? "tip" : courseOf(line), value = "";
    if (line && line.free === "tip") value = String(opt.label || "");
    else if (opt.item !== undefined) value = String(opt.item);
    else if (String(opt.label || "").toLowerCase() === "water") value = "water";
    if (value) state.picks[key] = value;
    else delete state.picks[key];
  }

  /* the table a scene line puts out: a pick key is the dish the learner ordered (nothing if they passed on it),
     an {item} is a dish the lesson names itself (the cheeseburger meal's tray). An item with `if` is laid only
     when the notebook holds that value (4-1's hot or iced cup, 4-4's tray or bag). */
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
        var list = [{
          text: line.en, ok: true, main: true, oops: null, en: line.en, zh: line.zh,
          pickKey: hasAlts ? line.pick : "", value: hasAlts ? line.value : ""
        }], i;
        if (hasAlts) {
          for (i = 0; i < line.alts.length; i++) {
            var alt = line.alts[i];
            if (!isObj(alt)) continue;
            list.push({
              text: alt.en, ok: true, oops: null, en: alt.en, zh: alt.zh,
              pickKey: line.pick, value: alt.value
            });
          }
        }
        if (Array.isArray(line.wrong)) {
          for (i = 0; i < line.wrong.length; i++) {
            list.push({ text: line.wrong[i].en, ok: false, oops: line.wrong[i].oops || null });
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
        free: fl.free, title: { en: fl.en || "", zh: fl.zh || "" }, say: fl.say || "", level: state.level,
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
      var o = state.oops || { who: "you", en: "", zh: "" };
      return { kind: "oops", who: o.who, act: state.act, talk: o.who !== "you", said: false,
        en: o.en, zh: o.zh, line: { en: o.en, zh: o.zh } };
    }
    var ln = state.line || {};
    return {
      kind: "line", who: ln.who, act: state.act, talk: ln.who !== "you", said: !!ln.said,
      en: ln.en || "", zh: ln.zh || "", line: { en: ln.en || "", zh: ln.zh || "" }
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
        state.line = {
          who: "you", en: picked.en !== undefined ? picked.en : state.line.en,
          zh: picked.zh !== undefined ? picked.zh : state.line.zh, act: state.line.act, said: true
        };
        state.choices = []; state.right = -1; state.hint = ""; state.wrongIndex = -1;
        state.phase = "line";
      } else {
        state.wrongIndex = choice;
        state.hint = state.line.en;
        state.mistakes.push({ line: state.line.en, picked: picked.text });
        state.oops = picked.oops || { who: "you", en: "", zh: "" };
        state.phase = "oops";
      }
      return state;
    }

    if (state.phase === "free") {
      if (!state.options[choice]) return state;
      var opt = state.options[choice];
      if (Array.isArray(opt.more)) {           /* Custom tip opens its second row */
        state.options = opt.more.slice();
        state.level += 1;
        return state;
      }
      if (opt.act) state.act = opt.act;
      storePick(state, state.freeLine, opt);
      var inserted = [], said = composeSay(state.freeLine, opt);
      if (said) inserted.push({ who: "you", en: said, zh: "", said: true, act: opt.act });
      if (opt.react) {
        inserted.push({ who: opt.react.who, en: opt.react.en, zh: opt.react.zh, act: opt.act });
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
    for (k in state.defaults) if (Object.prototype.hasOwnProperty.call(state.defaults, k)) out[k] = state.defaults[k];
    for (k in state.picks) if (Object.prototype.hasOwnProperty.call(state.picks, k)) out[k] = state.picks[k];
    return out;
  }

  /* the check for a set of picks; the tip is a percentage of the pre-tax subtotal, like the tax */
  function bill(picks, tipPct) {
    var p = isObj(picks) ? picks : {}, items = [], subtotal = 0;
    ORDER.forEach(function (key) {
      var raw = p[key];
      if (typeof raw !== "string" || raw === "") return;
      var cents = PRICES[raw.toLowerCase()];
      if (cents === undefined) return;       /* an unknown pick is not a line on the check */
      items.push({ key: key, name: capital(raw), cents: cents });
      subtotal += cents;
    });
    var tax = Math.round(subtotal * TAX / 100000);
    var pct = isFinite(tipPct) ? Math.max(0, Math.min(100, tipPct)) : 0;
    var tip = Math.round(subtotal * pct / 100);
    return { items: items, subtotal: subtotal, tax: tax, tip: tip, total: subtotal + tax + tip, tipPct: pct };
  }

  /* "20%" -> 20; "No tip", "$10" and junk -> 0 */
  function tipPctOf(picks) {
    var m = /^(\d+)%$/.exec(String(isObj(picks) ? picks.tip || "" : ""));
    return m ? Number(m[1]) : 0;
  }

  function money(cents) {
    var n = Math.round(Number(cents) || 0), sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    return sign + "$" + Math.floor(n / 100) + "." + ("0" + (n % 100)).slice(-2);
  }

  return {
    start: start, current: current, answer: answer, done: done, picks: picks, resolvedPicks: resolvedPicks,
    bill: bill, tipPctOf: tipPctOf, money: money, PRICES: PRICES, TAX: TAX
  };
})();
if (typeof module !== "undefined") module.exports = Play;
