/* Two Pies: the rules, with no DOM. Shares, weeks, the one hint of a week.
   A save: {v: 1, plans: [{from: "2026-12-26", a: [["work", 3], ...]}], names: {c1: "Guitar"},
            notes: [{i: 1, d: "2026-12-26", a: "work", s: 2, w: "a few words"}], next: 2, seen: "2026-12-21"}
   A plan is what the player wants from a day on: 3 to 5 areas, each 1 to 5 parts. Old weeks keep the plan of their time. */
var TPModel = (function () {
  "use strict";
  var PRESETS = ["work", "body", "family", "friends", "hobby", "study", "kids", "partner", "home", "money", "alone", "rest"];
  var WEIGHT = [0, 1, 2, 4];            /* a small piece, a piece, a big piece: effort, not the number of notes */
  var FEW = 4;                          /* under this many notes a week says nothing about you */
  var MIN = 3, MAX = 5, NAME = 8, WORDS = 40;

  /* ---- days: "2026-12-26" and whole numbers since 1970, never a time zone in between ---- */
  function num(d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5; }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function str(n) { var t = new Date(n * 864e5); return t.getUTCFullYear() + "-" + p2(t.getUTCMonth() + 1) + "-" + p2(t.getUTCDate()); }
  function today(t) { t = t || new Date(); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5; }
  function dow(n) { return ((n + 3) % 7 + 7) % 7; }          /* 0 = Monday */
  function monday(n) { return n - dow(n); }

  /* ---- the save ---- */
  function fresh() { return { v: 1, plans: [], names: {}, notes: [], next: 1, seen: "" }; }
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  function okDay(d) { return typeof d === "string" && DAY.test(d) && str(num(d)) === d; }
  /* what a loaded value holds that this build can use; anything odd is left out, one line at a time */
  function clean(s) {
    var o = fresh();
    if (!s || typeof s !== "object") return o;
    if (s.names && typeof s.names === "object") Object.keys(s.names).forEach(function (k) {
      if (/^c\d+$/.test(k) && typeof s.names[k] === "string" && s.names[k]) o.names[k] = trimName(s.names[k]);
    });
    function known(id) { return PRESETS.indexOf(id) >= 0 || !!o.names[id]; }
    (Array.isArray(s.plans) ? s.plans : []).forEach(function (p) {
      if (!p || !okDay(p.from) || !Array.isArray(p.a)) return;
      var seen = {}, a = p.a.filter(function (x) {
        var ok = Array.isArray(x) && known(x[0]) && !seen[x[0]] && x[1] >= 1 && x[1] <= 5 && x[1] === Math.floor(x[1]);
        if (ok) seen[x[0]] = 1;
        return ok;
      }).slice(0, MAX).map(function (x) { return [x[0], x[1]]; });
      if (a.length) o.plans.push({ from: p.from, a: a });
    });
    o.plans.sort(function (x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; });
    var max = 0;
    (Array.isArray(s.notes) ? s.notes : []).forEach(function (n) {
      if (!n || !okDay(n.d) || !known(n.a) || !WEIGHT[n.s]) return;
      var m = { i: ++max, d: n.d, a: n.a, s: n.s };
      if (typeof n.w === "string" && n.w) m.w = n.w.slice(0, WORDS);
      o.notes.push(m);
    });
    o.next = max + 1;
    if (okDay(s.seen)) o.seen = s.seen;
    return o;
  }
  /* a name's width: a Chinese character counts two; 8 is what a row has room for */
  function wide(c) { return c.charCodeAt(0) > 0x2e7f ? 2 : 1; }
  function trimName(t) {
    var out = "", n = 0;
    t = String(t).replace(/\s+/g, " ").replace(/^ | $/g, "");
    for (var i = 0; i < t.length; i++) { n += wide(t[i]); if (n > NAME) break; out += t[i]; }
    return out.replace(/ $/, "");
  }

  /* ---- plans ---- */
  function planAt(s, n) {
    var d = str(n), p = s.plans[0] || null;
    s.plans.forEach(function (x) { if (x.from <= d) p = x; });
    return p;
  }
  function setPlan(s, n, a) {
    var d = str(n);
    /* the first plan speaks for every day before it too: notes may be put on the days before */
    s.plans = s.plans.filter(function (p) { return p.from < d; });
    s.plans.push({ from: d, a: a.map(function (x) { return [x[0], x[1]]; }) });
  }
  function ids(plan) { return plan.a.map(function (x) { return x[0]; }); }
  function want(plan) { return norm(plan.a.map(function (x) { return x[1]; })); }
  function norm(v) {
    var t = v.reduce(function (a, b) { return a + b; }, 0);
    return v.map(function (x) { return t ? x / t : 0; });
  }

  /* ---- notes ---- */
  function add(s, day, area, size, words) {
    var n = { i: s.next++, d: str(day), a: area, s: size };
    if (words) n.w = words;
    s.notes.push(n);
    return n;
  }
  function find(s, i) { for (var k = s.notes.length - 1; k >= 0; k--) if (s.notes[k].i === i) return s.notes[k]; return null; }
  function drop(s, i) { var n = find(s, i); if (n) s.notes.splice(s.notes.indexOf(n), 1); return n; }
  /* the notes of one day, in the order they were made */
  function on(s, n) { var d = str(n); return s.notes.filter(function (x) { return x.d === d; }).sort(function (x, y) { return x.i - y.i; }); }
  /* the seven days a note may be put on, seen from day n: on this week's pages the last seven up to today (so on a Monday
     yesterday is still there), on an older week's pages that week, Monday to Sunday */
  function strip(n, now, old) {
    var a = !old && now - n < 7 ? now - 6 : monday(n), out = [];
    for (var i = 0; i < 7; i++) out.push(a + i);
    return out;
  }
  /* how far back one can go: the first week with a note, and four weeks before this one in any case, to fill in */
  function oldest(s, now) { var f = firstWeek(s), m = monday(now) - 28; return f === null ? m : Math.min(f, m); }

  /* shares over the notes of some days */
  function count(s, plan, from, to) {
    var a = ids(plan), v = a.map(function () { return 0; }), n = 0;
    s.notes.forEach(function (x) {
      var d = num(x.d), k = a.indexOf(x.a);
      if (d < from || d > to || k < 0) return;
      v[k] += WEIGHT[x.s]; n++;
    });
    return { ids: a, want: want(plan), sum: v, real: norm(v), n: n };
  }
  /* a week's pie: that week and nothing else, against the plan of that time. The app knows no other time than a week. */
  function week(s, mon) {
    var r = count(s, planAt(s, mon + 6), mon, mon + 6);
    r.few = r.n < FEW; r.mon = mon;
    return r;
  }
  function firstWeek(s) {
    var m = null;
    s.notes.forEach(function (x) { if (m === null || x.d < m) m = x.d; });
    return m === null ? null : monday(num(m));
  }

  /* whole percents that add up to 100 */
  function percents(v) {
    var f = v.map(function (x) { return Math.floor(x * 100 + 1e-9); }), left = 100 - f.reduce(function (a, b) { return a + b; }, 0);
    if (!v.some(function (x) { return x > 0; })) return f;
    v.map(function (x, i) { return [x * 100 - f[i], i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; })
      .slice(0, left).forEach(function (x) { f[x[1]]++; });
    return f;
  }
  /* how far two pies are apart: 0 the same, 1 nothing in common */
  function apart(r) { return r.real.reduce(function (t, x, i) { return t + Math.abs(x - r.want[i]); }, 0) / 2; }

  /* what the pies say in one line: {k: "none" | "few" | "even" | "lean", over, under, much} */
  function say(r) {
    if (!r.n) return { k: "none" };
    if (r.few) return { k: "few", n: r.n };
    var o = 0, u = 0;
    r.real.forEach(function (x, i) {
      if (x - r.want[i] > r.real[o] - r.want[o] + 1e-9) o = i;
      if (x - r.want[i] < r.real[u] - r.want[u] - 1e-9) u = i;
    });
    if (apart(r) < 0.1) return { k: "even" };
    return { k: "lean", over: r.ids[o], under: r.ids[u], much: r.real[o] - r.want[o] >= 0.18 };
  }

  /* the weekday an area mostly falls on, over twelve weeks: at least three notes, at least half of them that day */
  function habit(s, area, to) {
    var c = [0, 0, 0, 0, 0, 0, 0], n = 0;
    s.notes.forEach(function (x) { var d = num(x.d); if (x.a === area && d <= to && d > to - 84) { c[dow(d)]++; n++; } });
    var b = 0;
    c.forEach(function (x, i) { if (x > c[b]) b = i; });
    return n >= 3 && c[b] * 2 >= n ? b : -1;
  }
  /* The one hint of a week that is over, by rule. First one that holds:
     few     too little was noted to say anything
     plan    one area over (or under) for six weeks, or twelve, and so on: perhaps the wish is what is off, not the week
     out     an area with nothing this week; weeks: how many in a row; day: when it mostly happens, -1 unknown
     rising  an area that was short and has grown three weeks running
     even    the two pies are close
     short   the area furthest under */
  function hint(s, mon) {
    var r = week(s, mon), i, w;
    if (r.few) return { k: "few", n: r.n };
    /* the weeks before, as long as they were noted enough and had the same areas */
    var back = [r];
    for (i = 1; i < 53; i++) {
      w = week(s, mon - 7 * i);
      if (w.few || w.ids.join() !== r.ids.join()) break;
      back.push(w);
    }
    /* said in the sixth week of such a run and every sixth after it, not every week from then on */
    for (i = 0; i < r.ids.length; i++) {
      var up = run(back, function (x) { return x.real[i] - x.want[i] >= 0.15; }), down = run(back, function (x) { return x.real[i] <= x.want[i] * 0.5; });
      if (up && up % 6 === 0 || down && down % 6 === 0) return { k: "plan", area: r.ids[i], over: !!up };
    }
    var out = -1;
    r.sum.forEach(function (x, j) { if (!x && (out < 0 || r.want[j] > r.want[out])) out = j; });
    if (out >= 0) {
      return { k: "out", area: r.ids[out], weeks: run(back, function (x) { return !x.sum[out]; }), day: habit(s, r.ids[out], mon + 6) };
    }
    if (back.length >= 3) for (i = 0; i < r.ids.length; i++)
      if (back[2].real[i] < r.want[i] && back[1].real[i] > back[2].real[i] && r.real[i] > back[1].real[i] && r.real[i] - back[2].real[i] >= 0.08)
        return { k: "rising", area: r.ids[i] };
    var line = say(r);
    if (line.k === "even") return line;
    return { k: "short", area: line.under, day: habit(s, line.under, mon + 6) };
  }
  function run(a, ok) { for (var k = 0; k < a.length && ok(a[k]); k++) { /* count */ } return k; }
  /* last week's review opens by itself once, on the first start after it ended, and only if that week was used */
  function due(s, now) {
    var last = monday(now) - 7;
    return s.seen < str(last) && s.notes.length > 0 && week(s, last).n > 0 ? last : null;
  }

  return { PRESETS: PRESETS, WEIGHT: WEIGHT, FEW: FEW, MIN: MIN, MAX: MAX, NAME: NAME, WORDS: WORDS, num: num, str: str, today: today, dow: dow, monday: monday,
    fresh: fresh, clean: clean, trimName: trimName, planAt: planAt, setPlan: setPlan, ids: ids, want: want, add: add, find: find, drop: drop,
    on: on, strip: strip, oldest: oldest, week: week, firstWeek: firstWeek, percents: percents, apart: apart, say: say, habit: habit, hint: hint, due: due };
})();
