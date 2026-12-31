/* 五十音图 / Kana: the exercises, made and checked, with no DOM, no PAD and no clock. MIT License.
   Each type is one entry of TYPES: make(ctx, target) builds an exercise, check(ex, answer) says whether an answer is
   right and what the right one was. An exercise names the view that shows it ("intro", "pick", "match" or "build"),
   so the screen code (src/learn-ui.js) knows four layouts and nothing about kana. A new type is one more entry here.
   ctx: { table: the script's kana, roma: their romaji, pool: kana indices the learner knows, rng: () -> [0, 1) }.
   Random choices all go through ctx.rng, so a seeded rng gives the tests the same lesson every time.
   ES5 on purpose: the app is inlined into an iframe with no module loader. */
var KanaEx = (function () {
  var LONG = "ー";

  function shuffle(list, rng) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = list[i];
      list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  /* up to n kana from the pool (then the whole table) whose romaji differ from the target's and from each other:
     じ and ぢ both read ji, so they never stand side by side as two choices */
  function distractors(ctx, target, n, avoid) {
    var seen = {}, picked = [], i, from;
    seen[ctx.roma[target]] = true;
    (avoid || []).forEach(function (k) { seen[ctx.roma[k]] = true; });
    var sources = [shuffle((ctx.pool || []).slice(), ctx.rng), shuffle(ctx.table.map(function (_, k) { return k; }), ctx.rng)];
    for (var s = 0; s < sources.length && picked.length < n; s++) {
      from = sources[s];
      for (i = 0; i < from.length && picked.length < n; i++) {
        var k = from[i];
        if (seen[ctx.roma[k]]) continue;
        seen[ctx.roma[k]] = true; picked.push(k);
      }
    }
    return picked;
  }

  /* four kana around the target, in a random order; the answer is where the target landed */
  function choices(ctx, target) {
    var ks = shuffle([target].concat(distractors(ctx, target, 3)), ctx.rng);
    return { ks: ks, answer: ks.indexOf(target) };
  }

  /* a word's romaji: ー is written "-", as a phone's kana keyboard types it */
  function romaOf(ctx, chars) {
    var at = {};
    ctx.table.forEach(function (ch, i) { at[ch] = i; });
    return chars.map(function (ch) { return ch === LONG ? "-" : (ch in at ? ctx.roma[at[ch]] : "?"); }).join("");
  }

  function pickCheck(ex, i) {
    var ok = ex.options[i] !== undefined && ex.options[i].text === ex.options[ex.answer].text;
    return { ok: ok, answer: ex.options[ex.answer].text };
  }

  var TYPES = {
    /* a new kana: shown with its romaji, heard, nothing to answer */
    intro: {
      scored: false,
      make: function (ctx, target) {
        return { type: "intro", view: "intro", target: target, big: ctx.table[target], small: ctx.roma[target], say: ctx.table[target] };
      },
      check: function () { return { ok: true, answer: "" }; }
    },
    /* kana -> romaji */
    pick: {
      scored: true,
      make: function (ctx, target) {
        var c = choices(ctx, target);
        return { type: "pick", view: "pick", ask: "askRoma", target: target, big: ctx.table[target], say: ctx.table[target],
          options: c.ks.map(function (k) { return { text: ctx.roma[k] }; }), answer: c.answer };
      },
      check: pickCheck
    },
    /* romaji -> kana */
    reverse: {
      scored: true,
      make: function (ctx, target) {
        var c = choices(ctx, target);
        return { type: "reverse", view: "pick", ask: "askKana", target: target, big: ctx.roma[target], say: ctx.table[target],
          options: c.ks.map(function (k) { return { text: ctx.table[k] }; }), answer: c.answer };
      },
      check: pickCheck
    },
    /* the phone's Japanese voice -> kana; only made when the phone has one (ctx.voice) */
    listen: {
      scored: true,
      needsVoice: true,
      make: function (ctx, target) {
        var c = choices(ctx, target);
        return { type: "listen", view: "pick", ask: "askHear", target: target, big: "", say: ctx.table[target], autoSay: true,
          options: c.ks.map(function (k) { return { text: ctx.table[k] }; }), answer: c.answer };
      },
      check: pickCheck
    },
    /* up to four kana and their romaji in two shuffled columns; target is a list of kana here */
    match: {
      scored: true,
      make: function (ctx, targets) {
        var ks = targets.slice(0, 4);
        /* two kana with the same romaji would make two right pairs: keep the first of each */
        var seen = {};
        ks = ks.filter(function (k) { if (seen[ctx.roma[k]]) return false; seen[ctx.roma[k]] = true; return true; });
        var left = shuffle(ks.slice(), ctx.rng), right = shuffle(ks.slice(), ctx.rng);
        return { type: "match", view: "match", target: ks[0], targets: ks,
          left: left.map(function (k) { return { text: ctx.table[k], key: k }; }),
          right: right.map(function (k) { return { text: ctx.roma[k], key: k }; }) };
      },
      /* one pair: is left i the same kana as right j */
      pair: function (ex, i, j) { return !!ex.left[i] && !!ex.right[j] && ex.left[i].key === ex.right[j].key; },
      /* the whole board counts as right only when no wrong pair was tried */
      check: function (ex, mistakes) { return { ok: !mistakes, answer: "" }; }
    },
    /* spell a word (or, before any word is spellable, a few new kana) from a bank of tiles; target is
       { chars, zh, en } or { chars } */
    build: {
      scored: true,
      make: function (ctx, word) {
        var chars = word.chars.slice(), at = {}, inWord = [];
        ctx.table.forEach(function (ch, i) { at[ch] = i; });
        chars.forEach(function (ch) { if (ch in at) inWord.push(at[ch]); });
        var extra = distractors(ctx, inWord[0], chars.length > 2 ? 3 : 2, inWord).map(function (k) { return ctx.table[k]; });
        var tiles = shuffle(chars.concat(extra), ctx.rng);
        return { type: "build", view: "build", target: inWord[0], word: chars.join(""), chars: chars,
          zh: word.zh || "", en: word.en || "", romaji: romaOf(ctx, chars), say: chars.join(""), tiles: tiles };
      },
      /* placed: the tile indices in the order the learner put them; two tiles with the same kana are interchangeable */
      check: function (ex, placed) {
        var text = (placed || []).map(function (i) { return ex.tiles[i]; }).join("");
        return { ok: text === ex.word, answer: ex.word };
      }
    }
  };

  function make(type, ctx, target) { return TYPES[type].make(ctx, target); }
  function check(ex, answer) { return TYPES[ex.type].check(ex, answer); }
  function scored(ex) { return !!TYPES[ex.type].scored; }

  return { TYPES: TYPES, make: make, check: check, scored: scored, shuffle: shuffle, romaOf: romaOf };
})();
