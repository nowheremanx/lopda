/* Pick One: the rules without the screen (parse, draw, validate, save shape). Pure functions. */
var POModel = (function () {
  "use strict";
  var EMOJI = /[\uD800-\uDFFF\u2600-\u27BF]/;
  var MAX_OPTIONS = 30, MAX_LISTS = 20, MAX_PICKS = 60;

  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function cut(s, n) { s = clean(s); return s.length <= n ? s : s.slice(0, n); }
  function plain(s) { return !!s && !EMOJI.test(s) && !/[\r\n\t]/.test(s); }

  function parseOptions(text) {
    var parts = String(text == null ? "" : text).split(/[\r\n,，、;；]+/), out = [], seen = {};
    for (var i = 0; i < parts.length && out.length < MAX_OPTIONS; i++) {
      var v = clean(parts[i]), k = v.toLowerCase();
      if (!v || v.length > 40 || seen[k]) continue;
      seen[k] = 1;
      out.push(v);
    }
    return out;
  }

  function indices(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    return a;
  }
  function shuffle(a, rand) {
    var r = rand || Math.random, b = a.slice();
    for (var i = b.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = b[i];
      b[i] = b[j]; b[j] = t;
    }
    return b;
  }
  function keyOf(options) { return options.join("\u0001"); }

  /* A shuffle bag: every option comes up once before any repeats, and a new bag never starts with `last`. */
  function draw(options, bag, last, rand) {
    var n = options.length;
    if (!n) return null;
    var k = keyOf(options), ids = bag && bag.key === k ? (bag.ids || []).slice() : [];
    if (!ids.length) {
      ids = shuffle(indices(n), rand);
      if (n > 1 && options[ids[0]] === last) {
        var t = ids[0]; ids[0] = ids[1]; ids[1] = t;
      }
    }
    var pick = options[ids.shift()];
    return { pick: pick, bag: { key: k, ids: ids } };
  }

  function extractJson(text) {
    var s = String(text == null ? "" : text), a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
  }

  /* An answer is a proposal, never a command: one short single line, no repeats from this round. */
  function cleanPick(raw, excluded) {
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.pick !== "string") return null;
    var rp = raw.pick.trim();
    if (!plain(rp) || rp.length > 36) return null;
    var pick = cut(rp, 36);
    if (!pick) return null;
    var ex = (excluded || []).map(function (x) { return String(x).toLowerCase(); });
    if (ex.indexOf(pick.toLowerCase()) >= 0) return null;
    var tags = [];
    if (Array.isArray(raw.tags)) {
      for (var i = 0; i < raw.tags.length && tags.length < 2; i++) {
        if (typeof raw.tags[i] !== "string") continue;
        var rt = raw.tags[i];
        var t = plain(rt) ? cut(rt, 6) : "";
        if (t && tags.indexOf(t) < 0) tags.push(t);
      }
    }
    return { pick: pick, tags: tags };
  }

  function offlinePick(bank, excluded, seed) {
    if (!bank || !bank.length) return null;
    var seen = (excluded || []).map(function (x) { return String(x).toLowerCase(); });
    var avail = bank.filter(function (x) { return seen.indexOf(x.toLowerCase()) < 0; });
    if (!avail.length) avail = bank;
    var i = ((seed || 0) % avail.length + avail.length) % avail.length;
    return avail[i];
  }

  function fresh() { return { v: 1, theme: "ink", lists: [], picks: [], last: {} }; }

  function normalize(d) {
    if (!d || typeof d !== "object") return fresh();
    if (d.v > 1) return null;                       /* never overwrite a newer save */
    var s = fresh();
    s.theme = d.theme === "paper" ? "paper" : "ink";
    if (Array.isArray(d.lists)) {
      for (var i = 0; i < d.lists.length && s.lists.length < MAX_LISTS; i++) {
        var l = d.lists[i];
        if (!l || typeof l !== "object") continue;
        var items = parseOptions(Array.isArray(l.items) ? l.items.join("\n") : "");
        if (items.length) s.lists.push({ id: cut(l.id, 24) || "l" + i, name: cut(l.name, 24), items: items });
      }
    }
    if (Array.isArray(d.picks)) {
      for (var j = 0; j < d.picks.length && s.picks.length < MAX_PICKS; j++) {
        var p = d.picks[j];
        if (!p || typeof p !== "object") continue;
        var t = cut(p.text, 60);
        if (t) s.picks.push({ i: cut(p.i, 24), mode: p.mode === "ai" ? "ai" : "mine", text: t, at: Number(p.at) || 0 });
      }
    }
    if (d.last && typeof d.last === "object") {
      for (var k in d.last) {
        if (!Object.prototype.hasOwnProperty.call(d.last, k) || k.length > 120) continue;
        var arr = Array.isArray(d.last[k]) ? d.last[k] : [];
        s.last[k] = arr.slice(0, 8).map(function (x) { return cut(x, 60); }).filter(Boolean);
      }
    }
    return s;
  }

  function remember(last, key, pick) {
    var a = (last[key] || []).filter(function (x) { return x !== pick; });
    a.unshift(pick);
    last[key] = a.slice(0, 8);
  }

  function trim(s) {
    s.lists = s.lists.slice(0, MAX_LISTS);
    for (var i = 0; i < s.lists.length; i++) s.lists[i].items = s.lists[i].items.slice(0, MAX_OPTIONS);
    s.picks = s.picks.slice(0, MAX_PICKS);
    var keys = Object.keys(s.last);
    if (keys.length > 24) keys.sort(function (a, b) { return s.last[b][0] > s.last[a][0] ? 1 : -1; });
    for (var j = 24; j < keys.length; j++) delete s.last[keys[j]];
    return s;
  }

  return {
    MAX_OPTIONS: MAX_OPTIONS, MAX_LISTS: MAX_LISTS, MAX_PICKS: MAX_PICKS,
    clean: clean, cut: cut, plain: plain, parseOptions: parseOptions, keyOf: keyOf,
    shuffle: shuffle, draw: draw, extractJson: extractJson, cleanPick: cleanPick,
    offlinePick: offlinePick, fresh: fresh, normalize: normalize, remember: remember, trim: trim
  };
}());
