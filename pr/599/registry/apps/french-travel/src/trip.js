/* French travel: Paris's part of the course. MIT License.
   Everything here is this course's own: the set menu's price in euros, the bill (no tax, no tip), the notebook keys
   its four menu titles stand for, the bill card 3-4 shows, and the dish labels of the serve moment. The course
   player itself is sdk/lo-course.js; this file runs after course-data.js and hands the library the hooks it must
   not know (sdk/LO-COURSE.md, "ext").

   The bill: 3-3's menu feeds 3-4's bill (docs/design/french-travel-content.md, unit 3). A bistro's set menu is one
   price for a main and a dessert; the carafe of tap water is free, and service is included:
     Trip.bill(picks)      -> {items: [{key, item, cents}], dishes: [{key, item}], total}
     Trip.money(cents)     -> "22,00 €" (a comma before the centimes, a space before the euro sign)
     Trip.PRICES           -> the table; Trip.DEFAULT_PICKS -> what is on the bill before any order
   No tax and no tip line: 3-4's whole point is that the price already includes service. */
var Trip = (function () {
  "use strict";

  /* the set menu and the carafe, in cents (22,00 €; the carafe is free) */
  var PRICES = { "menu": 2200, "carafe": 0 };
  /* what the bill lists the dishes of, in the order a bistro serves them */
  var ORDER = ["main", "dessert"];
  /* the free menus' French titles name the notebook keys, as tools/learn-course.mjs's COURSE_OF_FR expects */
  var KEYS = { "boissons": "drink", "entrées": "starter", "plats": "main", "desserts": "dessert", "cuisson": "cuisson" };
  /* before 3-3 was played, the house's usual order is on the bill */
  var DEFAULT_PICKS = { main: "steak", cuisson: "a-point", dessert: "brulee" };
  var RECEIPT_NOTE = { zh: "服务费已含。", en: "Service included." };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lang() { return (typeof PAD !== "undefined" && PAD.lang === "en") ? "en" : "zh"; }

  /* euros as France writes them: a comma before the centimes, a space, then the sign */
  function money(cents) {
    var n = Math.round(Number(cents) || 0);
    return Math.floor(n / 100) + "," + ("0" + (n % 100)).slice(-2) + " \u20AC";
  }
  /* the bill's last line: what the whole table came to */
  function totalText(cents, l) {
    return (l || lang()) === "en" ? "Total " + money(cents) : "一共 " + money(cents);
  }

  function bill(picks) {
    var p = isObj(picks) ? picks : {}, dishes = [];
    ORDER.forEach(function (key) {
      var item = p[key];
      if (typeof item !== "string" || item === "") return;
      if (!Scenes.dishes || !Scenes.dishes[item]) return;   /* an unknown dish is not a line on the bill */
      dishes.push({ key: key, item: item });
    });
    var items = [
      { key: "menu", item: "Menu", cents: PRICES.menu },
      { key: "carafe", item: "Carafe d'eau", cents: PRICES.carafe }
    ];
    return { items: items, dishes: dishes, total: PRICES.menu + PRICES.carafe };
  }

  /* a lesson reads its own unit's notebook; before 3-3 was played the bill is the house's usual menu */
  function unitPicks(picks) {
    var p = picks && picks.u3;
    if (isObj(p) && (p.main || p.dessert || p.cuisson)) return p;
    return DEFAULT_PICKS;
  }

  /* the notebook key a free menu line writes under: "" for a line that is not one of the menus */
  function pickKey(line) {
    return KEYS[String((line && line.fr) || "").toLowerCase()] || "";
  }
  /* what a picked row stores: the row's own value (the wrong "un cadeau" stores the café the waiter brings) */
  function pickValue(line, opt, value) {
    return (isObj(opt) && typeof opt.value === "string" && opt.value) ? opt.value : value;
  }

  /* a dish's name and its gloss, from Scenes.dishes: "steak-frites", "牛排薯条" over "steak and fries" */
  function dishInfo(item) {
    var d = (typeof Scenes !== "undefined" && Scenes.dishes && Scenes.dishes[item]) || {};
    return { fr: String(d.fr || item || ""), zh: String(d.zh || ""), en: String(d.en || "") };
  }
  function dishGloss(item) {
    var d = dishInfo(item);
    return (lang() === "en" ? d.en : d.zh) || "";
  }
  function dishLabel(item) {
    var d = dishInfo(item), gloss = dishGloss(item);
    return gloss ? d.fr + " / " + gloss : d.fr;
  }
  function dishLines(item) {
    var d = dishInfo(item), gloss = dishGloss(item);
    return gloss ? [d.fr, gloss] : [d.fr];
  }

  /* 3-4's bill card, drawn with the screen helpers LoCourse.app hands in. It is the "terminal" line's own card
     (the moment the card machine comes to the table), not every line of the lesson. */
  function receiptData(picks) {
    var b = bill(unitPicks(picks)), l = lang();
    return {
      items: b.items.map(function (it) { return { name: it.item, price: money(it.cents) }; }),
      dishes: b.dishes.map(function (d) { return { key: d.key, fr: dishInfo(d.item).fr, gloss: dishGloss(d.item) }; }),
      total: money(b.total),
      totalLine: totalText(b.total, l),
      note: RECEIPT_NOTE[l]
    };
  }
  function drawReceipt(scr, picks, at) {
    var b = bill(unitPicks(picks)), l = lang(), col = scr.column(), o = at || {};
    /* the bill names the dishes as the menu does, in French; the serve moment's label is where the gloss goes */
    var dishes = b.dishes.map(function (d) { return dishInfo(d.item).fr; });
    var rows = 4 + dishes.length;          /* Menu, the dishes, Carafe, Total, the note */
    var h = rows * 13 + 10, y0 = scr.H - 4 - h;
    /* never over the speech box: at the foot when it is clear of the box, else over the picture above it (the
       card's own line is short, so its empty foot can hold the bill when there is no picture room) */
    if (isFinite(o.boxBottom) && y0 < o.boxBottom + 4) {
      if (o.boxTop - 4 - h >= 28) y0 = o.boxTop - 4 - h;
    }
    var card = { x: col.x - 2, y: y0, w: col.w + 4, h: h };
    var x = card.x + 6, w = card.w - 12, y = card.y + 5;
    scr.cover(card.x, card.y, card.w, card.h);
    scr.card(card);
    function moneyRow(name, price) {
      var pw = scr.measure(price, 1);
      scr.text(scr.clip(name, w - pw - 6, 1), x, y, scr.INK, 1);
      scr.text(price, x + w - pw, y, scr.INK, 1);
      y += 13;
    }
    moneyRow(b.items[0].item, money(b.items[0].cents));
    dishes.forEach(function (line) { scr.text(scr.clip(line, w, 1), x, y, scr.DARK, 1); y += 13; });
    moneyRow(b.items[1].item, money(b.items[1].cents));
    scr.rect(x, y + 1, w, 1, scr.DARK);
    y += 4;
    moneyRow("Total", money(b.total));
    scr.center(scr.clip(RECEIPT_NOTE[l], w, 1), x, w, y, scr.DARK, 1);
    return card;
  }

  var ext = {
    pickKey: pickKey,
    pickValue: pickValue,
    receipt: {
      on: function (state) {
        return state.unit === 3 && state.step === "play" && state.lineAct === "terminal";
      },
      data: receiptData,
      draw: drawReceipt
    },
    dishLabel: dishLabel,
    dishLines: dishLines
  };

  return {
    PRICES: PRICES, ORDER: ORDER, KEYS: KEYS, DEFAULT_PICKS: DEFAULT_PICKS, RECEIPT_NOTE: RECEIPT_NOTE,
    money: money, totalText: totalText, bill: bill, unitPicks: unitPicks,
    pickKey: pickKey, pickValue: pickValue,
    receiptData: receiptData, drawReceipt: drawReceipt,
    dishLabel: dishLabel, dishLines: dishLines, ext: ext
  };
})();
