/* Pick One: the rules without the screen (parse, draw, validate, save shape). Pure functions. */
var POModel = (function () {
  "use strict";
  var EMOJI = /[\uD800-\uDFFF\u2600-\u27BF]/;
  var MAX_OPTIONS = 30, MAX_PICKS = 60, EXTRA_MAX = 40, SCENE_MAX = 20, RECENT_MAX = 8;
  /* An extra offline pick (an AI suggestion kept for a scene, or an imported line) must be one plain,
     actionable line: not a refusal, not a question, not "this or that", not a shrug. */
  var REFUSE = /没有符合|没有可行|没有找到|找不到|无法满足|无法找到|无法推荐|不能同时满足|没有同时|no feasible|no suggestion|cannot satisfy|can't satisfy|cannot find|no option|nothing fits|not possible/i;
  var MULTI = /或者|或|\bor\b|\s\/\s/i;
  var VAGUE = /^(随便|都行|都可以|无所谓|不知道|看你|你定|whatever|anything|anything works|up to you|i don'?t know|either|any)[。.!！?？]*$/i;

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

  /* An answer is a proposal, never a command: one short single line, no repeats from this round,
     plus a short follow-up hint relevant to the question. */
  function cleanPick(raw, excluded) {
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.pick !== "string") return null;
    var rp = raw.pick.trim();
    if (!plain(rp) || rp.length > 36) return null;
    var pick = cut(rp, 36);
    if (!pick) return null;
    var ex = (excluded || []).map(function (x) { return String(x).toLowerCase(); });
    if (ex.indexOf(pick.toLowerCase()) >= 0) return null;
    var hint = "";
    if (typeof raw.hint === "string" && plain(raw.hint.trim()) && raw.hint.trim().length <= 32)
      hint = cut(raw.hint, 32);
    return { pick: pick, hint: hint };
  }

  /* AI sentence splitting: a cleaned list of two or more concrete options. */
  function cleanItems(raw) {
    var arr = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? raw.items : null);
    if (!Array.isArray(arr)) return null;
    var out = [], seen = {};
    for (var i = 0; i < arr.length && out.length < MAX_OPTIONS; i++) {
      if (typeof arr[i] !== "string") continue;
      var s = arr[i].trim();
      if (!plain(s) || s.length > 40) continue;
      var k = s.toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1;
      out.push(s);
    }
    return out.length >= 2 ? out : null;
  }

  function offlinePick(bank, excluded, seed) {
    if (!bank || !bank.length) return null;
    var seen = (excluded || []).map(function (x) { return String(x).toLowerCase(); });
    var avail = bank.filter(function (x) { return seen.indexOf(x.toLowerCase()) < 0; });
    if (!avail.length) avail = bank;
    var i = ((seed || 0) % avail.length + avail.length) % avail.length;
    return avail[i];
  }

  function extraKey(x) { return String(x).toLowerCase(); }
  function inList(list, v) {
    var k = extraKey(v), a = list || [];
    for (var i = 0; i < a.length; i++) if (extraKey(a[i]) === k) return true;
    return false;
  }
  function goodExtra(s) {
    if (typeof s !== "string") return false;
    var raw = s.trim();
    if (!plain(raw)) return false;
    var v = clean(raw);
    if (!v || v.length > 36) return false;
    if (/[?？]$/.test(v) || REFUSE.test(v) || MULTI.test(v) || VAGUE.test(v)) return false;
    return true;
  }
  /* AI suggestion for a scene: kept at the front of that scene's extras, newest first, capped. */
  function addExtra(extra, id, pick, base, max) {
    if (!extra || typeof extra !== "object" || typeof id !== "string" || !id) return false;
    if (!goodExtra(pick)) return false;
    var v = clean(pick), cur = Array.isArray(extra[id]) ? extra[id].slice() : [];
    if (inList(cur, v) || inList(base, v)) return false;
    cur.unshift(v);
    extra[id] = cur.slice(0, max || EXTRA_MAX);
    return true;
  }
  function bankOf(base, extra) {
    var out = (base || []).slice(), ex = extra || [];
    for (var i = 0; i < ex.length; i++) if (!inList(out, ex[i])) out.push(ex[i]);
    return out;
  }
  /* A bank file: {scenes:{<scene id>: [line, ...]}} (our export, an open list, or a bare map). */
  function parseBank(input) {
    var raw = input;
    if (typeof input === "string") {
      var s = input.trim();
      if (!s) return null;
      try { raw = JSON.parse(s); } catch (e) { return null; }
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var map = raw.scenes && typeof raw.scenes === "object" && !Array.isArray(raw.scenes) ? raw.scenes
      : (raw.bank && typeof raw.bank === "object" && !Array.isArray(raw.bank) ? raw.bank : raw);
    var out = {}, count = 0;
    for (var id in map) {
      if (!Object.prototype.hasOwnProperty.call(map, id) || !/^[a-z][a-z0-9-]{0,23}$/.test(id)) continue;
      if (!Array.isArray(map[id])) continue;
      var arr = map[id], list = [];
      for (var i = 0; i < arr.length && list.length < 200; i++) {
        if (!goodExtra(arr[i])) continue;
        var v = clean(arr[i]);
        if (inList(list, v)) continue;
        list.push(v);
      }
      if (list.length) { out[id] = list; count += list.length; }
    }
    return count ? { scenes: out, count: count } : null;
  }
  /* Import: only fills up to the cap (never evicts what is already kept), skips what is known.
     baseOf(id) returns the built-in picks for a known scene (an empty array for a scene of the player's own),
     or null / undefined for an id this app does not know. */
  function mergeExtra(extra, parsed, baseOf, max) {
    var res = { added: 0, skipped: 0, scenes: 0 };
    if (!extra || typeof extra !== "object" || !parsed || !parsed.scenes) return res;
    var lim = max || EXTRA_MAX;
    for (var id in parsed.scenes) {
      if (!Object.prototype.hasOwnProperty.call(parsed.scenes, id)) continue;
      var base = typeof baseOf === "function" ? baseOf(id) : null, items = parsed.scenes[id] || [];
      if (!Array.isArray(base)) { res.skipped += items.length; continue; }
      var cur = Array.isArray(extra[id]) ? extra[id].slice() : [], touched = 0;
      for (var i = 0; i < items.length; i++) {
        var v = clean(items[i]);
        if (!goodExtra(v) || inList(cur, v) || inList(base, v) || cur.length >= lim) { res.skipped++; continue; }
        cur.push(v); res.added++; touched++;
      }
      if (touched) { extra[id] = cur; res.scenes++; }
    }
    return res;
  }
  /* Export: the whole usable bank per scene (built-in plus extras), so the file stands on its own. */
  function exportBank(base, extra, lang) {
    var scenes = {}, ids = Object.keys(base || {});
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], list = (base[id] || []).slice();
      var ex = extra && Array.isArray(extra[id]) ? extra[id] : [];
      for (var j = 0; j < ex.length; j++) if (!inList(list, ex[j])) list.push(clean(ex[j]));
      scenes[id] = list;
    }
    return { v: 1, kind: "pick-one-bank", lang: lang === "en" ? "en" : "zh", scenes: scenes };
  }

  /* A scene of the player's own: a name (1-16 chars), the question put to the AI (defaults to the name), an optional
     follow-up example (at most 32 chars). The id is made by the app and has the same shape as the built-in ids. */
  function cleanScene(raw, id) {
    if (!raw || typeof raw !== "object") return null;
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]{0,23}$/.test(id)) return null;
    if (typeof raw.label !== "string") return null;
    var label = clean(raw.label);
    if (!plain(label) || label.length < 1 || label.length > 16) return null;
    var ask = typeof raw.ask === "string" ? clean(raw.ask) : "";
    if (!plain(ask)) ask = "";
    ask = ask ? cut(ask, 60) : label;
    var hint = typeof raw.hint === "string" ? clean(raw.hint) : "";
    if (!plain(hint)) hint = "";
    hint = hint ? cut(hint, 32) : "";
    return { id: id, label: label, ask: ask, hint: hint };
  }
  function addScene(custom, raw, taken, max) {
    if (!Array.isArray(custom) || !raw || typeof raw !== "object") return null;
    if (custom.length >= (max || SCENE_MAX)) return null;
    var sc = cleanScene(raw, raw.id);
    if (!sc) return null;
    var tk = taken || [];
    for (var i = 0; i < tk.length; i++) if (tk[i] === sc.id) return null;
    for (var j = 0; j < custom.length; j++) if (custom[j].id === sc.id) return null;
    custom.push(sc);
    return sc;
  }
  /* Recently used scenes: most recent first, once each, at most RECENT_MAX. */
  function touchRecent(recent, id, max) {
    if (!Array.isArray(recent) || typeof id !== "string" || !id) return recent || [];
    var k = recent.indexOf(id);
    if (k >= 0) recent.splice(k, 1);
    recent.unshift(id);
    var lim = max || RECENT_MAX;
    if (recent.length > lim) recent.length = lim;
    return recent;
  }

  function fresh() { return { v: 1, picks: [], last: {}, extra: {}, custom: [], recent: [] }; }

  function normalize(d) {
    if (!d || typeof d !== "object") return fresh();
    if (d.v > 1) return null;                       /* never overwrite a newer save */
    var s = fresh();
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
    if (d.extra && typeof d.extra === "object") {
      for (var eid in d.extra) {
        if (!Object.prototype.hasOwnProperty.call(d.extra, eid) || !/^[a-z][a-z0-9-]{0,23}$/.test(eid)) continue;
        var ea = Array.isArray(d.extra[eid]) ? d.extra[eid] : [], el = [];
        for (var m = 0; m < ea.length && el.length < EXTRA_MAX; m++) {
          if (!goodExtra(ea[m])) continue;
          var ev = cut(ea[m], 36);
          if (!inList(el, ev)) el.push(ev);
        }
        if (el.length) s.extra[eid] = el;
      }
    }
    if (Array.isArray(d.custom)) {
      for (var ci = 0; ci < d.custom.length && s.custom.length < SCENE_MAX; ci++) {
        var cr = d.custom[ci], cs = cr && typeof cr === "object" ? cleanScene(cr, cr.id) : null;
        if (!cs) continue;
        var dup = false;
        for (var cj = 0; cj < s.custom.length; cj++) if (s.custom[cj].id === cs.id) dup = true;
        if (!dup) s.custom.push(cs);
      }
    }
    if (Array.isArray(d.recent)) {
      for (var ri = 0; ri < d.recent.length && s.recent.length < RECENT_MAX; ri++) {
        var rid = d.recent[ri];
        if (typeof rid === "string" && /^[a-z][a-z0-9-]{0,23}$/.test(rid) && s.recent.indexOf(rid) < 0) s.recent.push(rid);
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
    s.picks = s.picks.slice(0, MAX_PICKS);
    var keys = Object.keys(s.last);
    if (keys.length > 24) keys.sort(function (a, b) { return s.last[b][0] > s.last[a][0] ? 1 : -1; });
    for (var j = 24; j < keys.length; j++) delete s.last[keys[j]];
    return s;
  }

  return {
    MAX_OPTIONS: MAX_OPTIONS, MAX_PICKS: MAX_PICKS, EXTRA_MAX: EXTRA_MAX, SCENE_MAX: SCENE_MAX, RECENT_MAX: RECENT_MAX,
    clean: clean, cut: cut, plain: plain, parseOptions: parseOptions, keyOf: keyOf,
    shuffle: shuffle, draw: draw, extractJson: extractJson, cleanPick: cleanPick,
    cleanItems: cleanItems, offlinePick: offlinePick, fresh: fresh, normalize: normalize,
    remember: remember, trim: trim,
    goodExtra: goodExtra, addExtra: addExtra, bankOf: bankOf, parseBank: parseBank,
    mergeExtra: mergeExtra, exportBank: exportBank,
    cleanScene: cleanScene, addScene: addScene, touchRecent: touchRecent
  };
}());
