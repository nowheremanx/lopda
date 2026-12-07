/* Japanese travel: Tokyo's part of the course. MIT License.
   Everything here is this course's own: the izakaya's prices in yen, the bill (otoshi, the drink, the two dishes,
   no tip), the notebook keys its two menu titles stand for, the bill card 4-3 shows, and the dish labels of the
   serve moment (ext, sdk/LO-COURSE.md). The course player itself is sdk/lo-course.js; this file runs after
   course-data.js and hands the library the hooks it must not know.

   The bill: 4-3's own drink branch and its two dish menus feed its bill. The prices are the content's
   (docs/design/japanese-travel-content.md, 4-3):
     Trip.bill(picks)      -> {items: [{key, item, yen}], total}
     Trip.money(n, lang)   -> "650円" in either UI (a Japanese price tag says 円)
     Trip.PRICES           -> the table; Trip.DEFAULT_PICKS -> what is on the bill before any order
   The otoshi (a small starter) is always on the bill: the house brings it and charges for it, like a seat fee.
   No tip row: nobody in Japan takes one (the receipt's note says so). */
var Trip = (function () {
  "use strict";

  /* the dishes a pick can name, in the course's Japanese, with 4-3's prices in yen */
  var PRICES = { "お通し": 300, "ビール": 550, "ウーロン茶": 350, "焼き鳥": 600, "枝豆": 400, "唐揚げ": 650 };
  var ORDER = ["nomimono", "dish1", "dish2"];
  var OTOSHI = "お通し";
  /* 4-3's two menu titles name the notebook keys (the player takes one key per free line, so two menus) */
  var KEYS = { "一品目": "dish1", "二品目": "dish2" };
  var DEFAULT_PICKS = { nomimono: "ビール", dish1: "焼き鳥", dish2: "枝豆" };

  /* the receipt's last line, in the UI's language; the app's WORDS.receiptNote says the same, and the test keeps
     them together (the player hands ext.receipt.draw no words table, so the text has to live here too) */
  var NOTE = { zh: "含税，不收小费。", en: "Tax included, no tip." };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lang() { return (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh"; }

  /* a price as a Japanese tag writes it: 650円, never ¥ (lopix12 has no ¥, and the tags say 円) */
  function money(n) {
    var k = Math.round(Number(n) || 0);
    return k + "円";
  }
  /* the bill's last line: what the whole table came to */
  function totalText(n, l) {
    return (l || lang()) === "en" ? "Total " + money(n) : "一共 " + money(n);
  }

  function bill(picks) {
    var p = isObj(picks) ? picks : {}, items = [{ key: "otoshi", item: OTOSHI, yen: PRICES[OTOSHI] }];
    var total = PRICES[OTOSHI];
    ORDER.forEach(function (key) {
      var name = p[key];
      if (typeof name !== "string" || name === "") return;
      var yen = PRICES[name];
      if (yen === undefined) return;            /* an unknown dish is not a line on the bill */
      items.push({ key: key, item: name, yen: yen });
      total += yen;
    });
    return { items: items, total: total };
  }

  /* a lesson reads its own unit's notebook; before 4-3 was played the bill is the house's usual beer and two dishes */
  function unitPicks(picks) {
    var p = picks && picks.u4;
    if (isObj(p) && (p.nomimono || p.dish1 || p.dish2)) return p;
    return DEFAULT_PICKS;
  }

  /* the notebook key a free menu line writes under: "" for a line that is not one of the two dish menus */
  function pickKey(line) {
    var ja = String((line && line.ja) || "");
    return KEYS[ja] || "";
  }
  function pickValue(line, opt, value) { return value; }

  /* 4-3's bill card, drawn with the screen helpers LoCourse.app hands in (scr.fineText is the phone font the
     Japanese needs). It is the "bill" line's own card, not every line until the next act. */
  function receiptData(picks) {
    var b = bill(unitPicks(picks)), l = lang();
    return {
      items: b.items.map(function (it) { return { name: it.item, price: money(it.yen) }; }),
      total: money(b.total),
      totalLine: totalText(b.total, l),
      note: NOTE[l]
    };
  }
  function drawReceipt(scr, picks, at) {
    var b = bill(unitPicks(picks)), l = lang(), col = scr.column(), i, o = at || {};
    var rows = b.items.length;
    /* the card is short on purpose: on the smallest stage it has to lie under the line's speech box, not over it
       (a bill is five rows: otoshi, the drink and two dishes, a total and the note) */
    var h = rows * 10 + 30, y0 = scr.H - 4 - h;
    /* never over the speech box: at the foot when it is clear of the box, else over the picture */
    if (isFinite(o.boxBottom) && y0 < o.boxBottom + 4) y0 = Math.max(28, o.boxTop - 4 - h);
    var card = { x: col.x - 2, y: y0, w: col.w + 4, h: h };
    var x = card.x + 6, w = card.w - 12, y = card.y + 4, size = 10;
    scr.cover(card.x, card.y, card.w, card.h);
    scr.card(card);
    for (i = 0; i < b.items.length; i++) {
      var it = b.items[i], price = money(it.yen);
      scr.fineText(it.item, x, y, scr.INK, size);
      scr.fineText(price, x + w - Math.ceil(scr.fineMeasure(price, size)), y, scr.INK, size);
      y += 10;
    }
    scr.rect(x, y + 1, w, 1, scr.DARK);
    scr.fineText(totalText(b.total, l), x, y + 3, scr.INK, size);
    /* 税込: the note sits under the total, small enough for the card */
    var note = NOTE[l], ns = size, nw = scr.fineMeasure(note, ns);
    if (nw > w && nw > 0) ns = Math.max(7, Math.floor(ns * w / nw));
    nw = scr.fineMeasure(note, ns);
    scr.fineText(note, x + Math.floor((w - nw) / 2), y + 14, scr.DARK, ns);
    return card;
  }

  /* a dish's name on the serve moment's label: the Japanese, from Scenes.dishes' English ids (ramen, yakitori...) or
     from the Japanese the menus store (焼き鳥...) */
  var DISH_JA = {
    ramen: "ラーメン", otoshi: "お通し", beer: "ビール", oolong: "ウーロン茶",
    yakitori: "焼き鳥", edamame: "枝豆", karaage: "唐揚げ"
  };
  var DISH_ID = {
    "ラーメン": "ramen", "お通し": "otoshi", "ビール": "beer", "ウーロン茶": "oolong",
    "焼き鳥": "yakitori", "枝豆": "edamame", "唐揚げ": "karaage"
  };
  function dishLabel(item) {
    var id = DISH_ID[item] || item;
    return DISH_JA[id] || String(item || "");
  }
  function dishLines(item) { return [dishLabel(item)]; }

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
    dishLines: dishLines
  };

  return {
    PRICES: PRICES, ORDER: ORDER, KEYS: KEYS, DEFAULT_PICKS: DEFAULT_PICKS, NOTE: NOTE,
    money: money, totalText: totalText, bill: bill, unitPicks: unitPicks,
    pickKey: pickKey, pickValue: pickValue,
    receiptData: receiptData, drawReceipt: drawReceipt,
    dishLabel: dishLabel, dishLines: dishLines, ext: ext
  };
})();
