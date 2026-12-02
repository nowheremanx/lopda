/* Chinese travel: Shanghai's part of the course. MIT License.
   Everything here is this course's own: the menu's prices in kuai, the bill (no tax, no tip), the notebook keys
   its three menu titles stand for, the bill card 4-3 shows, the dish labels of the serve moment, and the tone
   question its first lesson asks (ext.drills, sdk/LO-COURSE.md). The course player itself is sdk/lo-course.js;
   this file runs after course-data.js and hands the library the hooks it must not know.

   The bill: 4-2's menu feeds 4-3's bill. The prices are the menu's, in kuai (docs/design/chinese-travel-content.md):
     Trip.bill(picks)      -> {items: [{key, item, kuai}], total}
     Trip.money(n, lang)   -> "10 块" in the zh UI, "10 kuai" in the en UI
     Trip.PRICES           -> the table; Trip.DEFAULT_PICKS -> what is on the bill before any order
   No tax and no tip: a Shanghai dumpling house charges neither, and 4-3's whole point is that nobody takes a tip. */
var Trip = (function () {
  "use strict";

  /* docs/design/chinese-travel-content.md, 4-2's menu: the dishes are named by their hanzi, as Scenes.dishes has
     them, and the prices are the content's own (in kuai) */
  var PRICES = { "茶": 10, "可乐": 6, "小笼包": 28, "馄饨": 18, "葱油拌面": 15, "炒青菜": 18 };
  var ORDER = ["drink", "main", "side"];
  /* 4-2's menu titles name the notebook keys: 饮料 drinks, 点心 the dumplings and noodles, 蔬菜 the greens */
  var KEYS = { "饮料": "drink", "点心": "main", "蔬菜": "side" };
  var DEFAULT_PICKS = { drink: "茶", main: "小笼包" };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lang() { return (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh"; }

  /* a price in the UI's language: Chinese says 块 when it speaks, never 元 (design section 2) */
  function money(n, l) {
    var k = Math.round(Number(n) || 0);
    return (l || lang()) === "en" ? k + " kuai" : k + " 块";
  }
  /* the bill's last line: what the whole table came to */
  function totalText(n, l) {
    return (l || lang()) === "en" ? "Total " + money(n, l) : "一共 " + money(n, l);
  }

  function bill(picks) {
    var p = isObj(picks) ? picks : {}, items = [], total = 0;
    ORDER.forEach(function (key) {
      var name = p[key];
      if (typeof name !== "string" || name === "") return;
      var kuai = PRICES[name];
      if (kuai === undefined) return;            /* an unknown dish is not a line on the bill */
      items.push({ key: key, item: name, kuai: kuai });
      total += kuai;
    });
    return { items: items, total: total };
  }

  /* a lesson reads its own unit's notebook; before 4-2 was played the bill is the house's usual two */
  function unitPicks(picks) {
    var p = picks && picks.u4;
    if (isObj(p) && (p.drink || p.main || p.side)) return p;
    return DEFAULT_PICKS;
  }

  /* the notebook key a free menu line writes under: "" for a line that is not one of the three menus */
  function pickKey(line) {
    var zh = String((line && line.zh) || "");
    return KEYS[zh] || "";
  }
  /* a menu row with no dish (不用, 不要了) stores nothing: the key it would have written is dropped */
  function pickValue(line, opt, value) { return value; }

  /* 4-3's bill card, drawn with the screen helpers LoCourse.app hands in (scr.fineText is the phone font the
     hanzi need). It is the "bill" line's own card, not every line until the next act. */
  function receiptData(picks) {
    var b = bill(unitPicks(picks)), l = lang();
    return {
      items: b.items.map(function (it) { return { name: it.item, price: money(it.kuai, l) }; }),
      total: money(b.total, l),
      totalLine: totalText(b.total, l)
    };
  }
  function drawReceipt(scr, picks, at) {
    var b = bill(unitPicks(picks)), l = lang(), col = scr.column(), i, o = at || {};
    var rows = b.items.length;
    var h = rows * 15 + 28, y0 = scr.H - 4 - h;
    /* never over the speech box: at the foot when it is clear of the box, else over the picture */
    if (isFinite(o.boxBottom) && y0 < o.boxBottom + 4) y0 = Math.max(28, o.boxTop - 4 - h);
    var card = { x: col.x - 2, y: y0, w: col.w + 4, h: h };
    var x = card.x + 6, w = card.w - 12, y = card.y + 6;
    scr.cover(card.x, card.y, card.w, card.h);
    scr.card(card);
    for (i = 0; i < b.items.length; i++) {
      var it = b.items[i], price = money(it.kuai, l);
      scr.fineText(it.item, x, y, scr.INK, scr.READ.hanzi);
      scr.fineText(price, x + w - Math.ceil(scr.fineMeasure(price, scr.READ.hanzi)), y, scr.INK, scr.READ.hanzi);
      y += 15;
    }
    scr.rect(x, y + 1, w, 1, scr.DARK);
    scr.fineText(totalText(b.total, l), x, y + 4, scr.INK, scr.READ.hanzi);
    return card;
  }

  /* a dish's name on the serve moment's label: hanzi with the reading and the English, the pieces the scene
     table knows (Scenes.dishes[item] = {en, py}) */
  function dishInfo(item) {
    var d = (typeof Scenes !== "undefined" && Scenes.dishes && Scenes.dishes[item]) || {};
    return { zh: String(item || ""), py: d.py || "", en: d.en || "" };
  }
  function dishLabel(item) {
    var d = dishInfo(item);
    if (!d.py) return d.zh;
    return d.zh + " " + d.py + " / " + d.en;
  }
  function dishLines(item) {
    var d = dishInfo(item);
    return [d.py ? d.zh + " " + d.py : d.zh, d.en];
  }

  /* ---------- the tone question (ext.drills) ----------
     The lesson's drill list says {type: "tone", char: "妈"}; the card that taught the character carries its
     reading, and the four keys are that syllable in each tone (mā, má, mǎ, mà). The phone says the character
     through the pick view's autoSay, as a listening question does. */
  var TONE_MARKS = ["", "\u0304", "\u0301", "\u030C", "\u0300"];
  function cardOf(lesson, ch) {
    var list = lesson && lesson.teach;
    for (var i = 0; i < (list || []).length; i++) {
      if (list[i] && String(list[i].zh) === ch) return list[i];
    }
    return null;
  }
  /* the syllable without its tone marks (nǎi -> nai), in NFD so the marks come off */
  function baseOf(py) {
    return String(py || "").toLowerCase().normalize("NFD")
      .replace(/[\u0304\u0301\u030C\u0300]/g, "").normalize("NFC");
  }
  /* the syllable with a tone on the vowel it belongs to: a, o or e when it has one, else the last of i u ü */
  function markOn(base, tone) {
    var nfd = String(base).normalize("NFD"), at = -1, i, vowel = "aoe";
    for (i = 0; i < vowel.length && at < 0; i++) if (nfd.indexOf(vowel[i]) >= 0) at = nfd.indexOf(vowel[i]);
    if (at < 0) for (i = nfd.length - 1; i >= 0; i--) if ("iuü".indexOf(nfd[i]) >= 0) { at = i; break; }
    if (at < 0 || !tone) return base;
    return (nfd.slice(0, at + 1) + TONE_MARKS[tone] + nfd.slice(at + 1)).normalize("NFC");
  }

  var drills = {
    tone: {
      make: function (ctx, item) {
        var char = String((item && item.char) || "");
        var card = cardOf(ctx.lesson, char);
        if (!char || !card || !card.py) return null;
        var base = baseOf(card.py), own = String(card.py).normalize("NFC");
        var options = [1, 2, 3, 4].map(function (n) { return { text: markOn(base, n) }; });
        var answer = 0;
        for (var i = 0; i < options.length; i++) if (options[i].text === own) answer = i;
        return {
          type: "tone", view: "pick", ask: "askTone",
          big: char, say: char, autoSay: true,
          options: options, answer: answer
        };
      },
      check: function (ex, i) {
        return { ok: i === ex.answer && i >= 0 && i < ex.options.length, answer: ex.options[ex.answer].text };
      }
    }
  };

  /* ---------- the tone pair (ext.drills) ----------
     {type: "pair", say: "糖", words: [{zh: "汤", py: "tāng", en: "soup"}, {zh: "糖", py: "táng", en: "sugar"}]}: the
     phone says one word, the keys are the words that differ only in tone, each with its hanzi, its English and its
     pinyin. The ear tells tāng from táng; with no voice the question shows the said word's pinyin instead
     (quietBig), so the tone mark is what the learner reads. */
  drills.pair = {
    make: function (ctx, item) {
      var ws = (item && Array.isArray(item.words)) ? item.words : [];
      var say = String((item && item.say) || ""), answer = -1;
      var options = ws.map(function (w, i) {
        if (String(w.zh) === say) answer = i;
        return { text: String(w.zh) + " " + String(w.en || ""), py: String(w.py || "") };
      });
      if (options.length < 2 || answer < 0) return null;
      return {
        type: "pair", view: "pick", ask: "askHear",
        big: "", say: say, autoSay: true, quietBig: options[answer].py,
        options: options, answer: answer
      };
    },
    check: function (ex, i) {
      return { ok: i === ex.answer && i >= 0 && i < ex.options.length, answer: ex.options[ex.answer].text };
    }
  };

  var ext = {
    pickKey: pickKey,
    pickValue: pickValue,
    receipt: {
      on: function (state) {
        return state.unit === 4 && state.step === "play" && state.lineAct === "bill";
      },
      data: receiptData,
      draw: drawReceipt
    },
    dishLabel: dishLabel,
    dishLines: dishLines,
    drills: drills
  };

  return {
    PRICES: PRICES, ORDER: ORDER, KEYS: KEYS, DEFAULT_PICKS: DEFAULT_PICKS,
    money: money, totalText: totalText, bill: bill, unitPicks: unitPicks,
    pickKey: pickKey, pickValue: pickValue,
    receiptData: receiptData, drawReceipt: drawReceipt,
    dishLabel: dishLabel, dishLines: dishLines, drills: drills, ext: ext
  };
})();
