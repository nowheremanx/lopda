/* English travel: New York's part of the course. MIT License.
   Everything here is this course's own: the menu's prices in cents, New York City's 8.875% sales tax, the check
   (the bill and the tip), the notebook keys the menu's English titles stand for, and the old global names (Play,
   Drill, Warmup, Parts, CourseMap, SaveDoc, UnitTest) that app.js and the tests already use. The course player
   itself is sdk/lo-course.js; this file runs after it and after course-data.js, sets the English profile, and
   hands it the hooks the library must not know: pickKey and pickValue.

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
  function capital(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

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

  /* the notebook key a free menu line writes under, "" for a line that is not the menu's own */
  function pickKey(line) {
    var en = String((line && line.en) || "").toLowerCase();
    return COURSE_OF[en] || "";
  }

  /* the library stores a free option's label or item; this menu's "Water" row has neither, so it stores "water"
     (it was the library's own rule until 0.1.0's ext hook) */
  function pickValue(line, opt, value) {
    if (value === "" && String((opt && opt.label) || "").toLowerCase() === "water") return "water";
    return value;
  }

  /* the course player is the library: tell it this course's two languages and its menu keys */
  LoCourse.setup({ profile: LoCourse.profiles.en, ext: { pickKey: pickKey, pickValue: pickValue } });

  var out = {}, k;
  for (k in LoCourse.play) if (Object.prototype.hasOwnProperty.call(LoCourse.play, k)) out[k] = LoCourse.play[k];
  out.bill = bill;
  out.tipPctOf = tipPctOf;
  out.money = money;
  out.PRICES = PRICES;
  out.TAX = TAX;
  out.pickKey = pickKey;
  out.pickValue = pickValue;
  return out;
})();
var Drill = LoCourse.drill, Warmup = LoCourse.warm, Parts = LoCourse.parts;
var SaveDoc = LoCourse.save, UnitTest = LoCourse.quiz;

/* the library's map, with the tip pad's amount kept to unit 4: the bill 4-3's check is the one on that pad */
var CourseMap = (function () {
  var out = {}, k;
  for (k in LoCourse.map) if (Object.prototype.hasOwnProperty.call(LoCourse.map, k)) out[k] = LoCourse.map[k];
  out.optionSub = function (unit, free, label, tipMoney) {
    if (unit !== 4) return "";
    return LoCourse.map.optionSub(unit, free, label, tipMoney);
  };
  return out;
})();
