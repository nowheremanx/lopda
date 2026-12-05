/*
 * Lo-PDA runtime: the card box's rules (卡片盒 / Card Box, apps/cardbox.js). Pure functions, no DOM, no storage.
 *
 * The schedule is a Leitner box, the paper method of the 1970s: a box with five compartments. Every card starts outside
 * the box (new). A card you knew moves one compartment back, and each compartment waits longer before the card comes
 * up again (1, 3, 7, 14, 30 days); a card you forgot goes back to the first one and comes round again in the same sitting,
 * a few cards later, until you know it once. Two answers only, 忘了 and 记得: nothing to weigh. At most 20 new cards a day
 * for each box. A day turns at 4 in the morning, so a late evening still counts as today.
 *
 * A card is known by its note's guid and its template number (ord): "guid/ord". They stay the same in a newer export of
 * the same deck, so progress and re-imports follow them (decisions.md section 103).
 *   progress: {"guid/ord": [compartment 1-5, due day]}; a card not in it is new
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  var WAIT = [0, 1, 3, 7, 14, 30];   /* days a card waits in compartment 1..5 */
  var NEW_A_DAY = 20, CHUNKS = 16, AGAIN_AFTER = 3;
  var ROLLOVER = 4 * 3600e3;

  /* the day number (days since 1970-01-01 in local time, turning at 4 am) */
  function day(ms) {
    var d = new Date(ms - ROLLOVER);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  }
  function key(guid, ord) { return guid + "/" + ord; }
  /* which of the progress documents keeps a card: a small hash of the guid, so one answer writes a sixteenth */
  function chunkOf(guid) {
    var h = 0, s = String(guid);
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h % CHUNKS;
  }

  /* the progress entry after an answer: known moves one back (the last compartment keeps it), forgotten goes to the first */
  function answer(entry, known, today) {
    var c = entry ? entry[0] : 0;
    c = known ? Math.min(5, c + 1) : 1;
    return [c, today + WAIT[c]];
  }

  /* the cards of a box: [{n: note index, o: ord, d: deck id, k: key}], in the package's order; only: a deck name, its
     subdecks too ("A" takes "A" and "A::B"), or null for all */
  /* chapter names in reading order: "Lesson 2" before "Lesson 10" */
  function byName(a, b) {
    var x = String(a).split(/(\d+)/), y = String(b).split(/(\d+)/);
    for (var i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i] === y[i]) continue;
      if (i % 2) return (+x[i]) - (+y[i]) || (x[i] < y[i] ? -1 : 1);
      return x[i] < y[i] ? -1 : 1;
    }
    return x.length - y.length;
  }
  /* every card (of one chapter and its own chapters, or all), in the chapters' order as the tree shows them, and within
     a chapter in the package's order: that is the order new cards come in */
  function cards(notes, decks, only) {
    var out = [], rank = {};
    Object.keys(decks).map(function (id) { return [id, String(decks[id])]; }).sort(function (a, b) { return byName(a[1].split("::").join("\u0000"), b[1].split("::").join("\u0000")); })
      .forEach(function (d, i) { rank[d[0]] = i; });
    notes.forEach(function (note, n) {
      note.c.forEach(function (c) {
        var name = decks[c[1]] || "";
        if (only && name !== only && name.indexOf(only + "::") !== 0) return;
        out.push({ n: n, o: c[0], d: c[1], k: key(note.g, c[0]), i: out.length });
      });
    });
    out.sort(function (a, b) { return ((rank[a.d] || 0) - (rank[b.d] || 0)) || a.i - b.i; });
    out.forEach(function (c) { delete c.i; });
    return out;
  }

  /* how many cards are where: {fresh, box: [_, c1..c5], due (today, not new), total} */
  function count(list, progress, today) {
    var r = { fresh: 0, box: [0, 0, 0, 0, 0, 0], due: 0, total: list.length };
    list.forEach(function (c) {
      var p = progress[c.k];
      if (!p) { r.fresh++; return; }
      r.box[p[0]]++;
      if (p[1] <= today) r.due++;
    });
    return r;
  }

  /* today's sitting: the cards due (longest waiting first, then the package's order), then new cards up to what is left
     of today's 20. freshToday: how many new cards this box has shown today */
  function plan(list, progress, today, freshToday) {
    var due = [], fresh = [], left = Math.max(0, NEW_A_DAY - (freshToday || 0));
    list.forEach(function (c, i) {
      var p = progress[c.k];
      if (p) { if (p[1] <= today) due.push({ c: c, at: p[1], i: i }); }
      else if (fresh.length < left) fresh.push(c);
    });
    due.sort(function (a, b) { return a.at - b.at || a.i - b.i; });
    return due.map(function (x) { return x.c; }).concat(fresh);
  }

  /* one sitting over a plan: queue() is what is left, current() the card shown. answer(known) -> the progress entry to
     write, or null when the card was one already forgotten this sitting (its place is already set: compartment 1).
     A forgotten card comes back after AGAIN_AFTER others (or at once when none are left) */
  function sitting(list, progress, today) {
    var q = list.slice(), again = {}, done = 0;
    return {
      current: function () { return q[0] || null; },
      peek: function (i) { return q[i] || null; },
      left: function () { return q.length; },
      done: function () { return done; },
      answer: function (known) {
        var c = q.shift(); if (!c) return null;
        var wasAgain = again[c.k], entry = null;
        if (!wasAgain) { entry = answer(progress[c.k], known, today); progress[c.k] = entry; }
        if (known) { delete again[c.k]; done++; }
        else { again[c.k] = true; q.splice(Math.min(AGAIN_AFTER, q.length), 0, c); }
        return entry;
      }
    };
  }

  /* ---------- re-import ---------- */
  /* which kept box a new package belongs to: the one sharing the most notes (by guid), if they share at least half of
     either side. boxes: {id: [guids]} -> id or null */
  function match(boxes, guids) {
    var mine = {}, best = null, bestN = 0;
    guids.forEach(function (g) { mine[g] = true; });
    Object.keys(boxes).forEach(function (id) {
      var theirs = boxes[id], n = 0;
      theirs.forEach(function (g) { if (mine[g]) n++; });
      if (n && (n * 2 >= theirs.length || n * 2 >= guids.length) && n > bestN) { best = id; bestN = n; }
    });
    return best;
  }
  /* a newer or the same package over a kept box: notes it already has stay exactly as they are (their cards, their text,
     so progress keeps meaning the same card); notes it does not have are added at the end, with their note types and
     decks; nothing is removed. -> {deck, added: notes added} */
  function merge(old, add) {
    var have = {}, out = { types: {}, decks: {}, notes: old.notes.slice() }, added = 0, k;
    old.notes.forEach(function (n) { have[n.g] = true; });
    for (k in old.types) out.types[k] = old.types[k];
    for (k in old.decks) out.decks[k] = old.decks[k];
    add.notes.forEach(function (n) {
      if (have[n.g]) return;
      have[n.g] = true; added++;
      out.notes.push(n);
      if (!out.types[n.m] && add.types[n.m]) out.types[n.m] = add.types[n.m];
      n.c.forEach(function (c) { if (!(c[1] in out.decks) && add.decks[c[1]] != null) out.decks[c[1]] = add.decks[c[1]]; });
    });
    return { deck: out, added: added };
  }

  /* the box's name: the one top-level deck the cards are in (Anki's "Default" aside), else the file's name */
  function nameOf(deck, fileName) {
    var tops = {};
    Object.keys(deck.decks).forEach(function (id) { var t = String(deck.decks[id]).split("::")[0]; if (t && t !== "Default") tops[t] = true; });
    var t = Object.keys(tops);
    if (t.length === 1) return t[0];
    return String(fileName || "").replace(/\.(apkg|colpkg)$/i, "") || "Cards";
  }
  /* the decks to pick from inside a box: every name the cards are in, with its parents, sorted, as [{name, depth}] */
  function deckList(deck) {
    var names = {};
    Object.keys(deck.decks).forEach(function (id) {
      var parts = String(deck.decks[id]).split("::");
      for (var i = 1; i <= parts.length; i++) names[parts.slice(0, i).join("::")] = true;
    });
    return Object.keys(names).sort(function (a, b) { return byName(a.split("::").join("\u0000"), b.split("::").join("\u0000")); }).map(function (n) { return { name: n, depth: n.split("::").length - 1 }; });
  }

  root.LopdaCardBox = { WAIT: WAIT, NEW_A_DAY: NEW_A_DAY, CHUNKS: CHUNKS, AGAIN_AFTER: AGAIN_AFTER, day: day, key: key, chunkOf: chunkOf,
    answer: answer, cards: cards, count: count, plan: plan, sitting: sitting, match: match, merge: merge, nameOf: nameOf, deckList: deckList, byName: byName };
})(typeof self !== "undefined" ? self : this);
