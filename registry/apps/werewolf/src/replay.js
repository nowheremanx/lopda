/* 狼人杀 / Werewolf: a game as a file, and a file played back. MIT.
 *
 * WWR.pack(G) is what the export writes: the table (names, faces), every card, every event in order, the AI seats'
 * thoughts and their lines after the game. Never a key, a line, a model's whole conversation or the engine's random state.
 * WWR.read(text | object) reads one back for the replay, as Odd Word does: nothing in the file is trusted, every field is
 * copied over by type and range, text only ever as text, and a file that is not a werewolf game is null. The same reader
 * takes a game shipped with the app (an object), so a showcase game needs no other path.
 *
 * WWR.at(r, n) is the table after the first n events of the read game r: who is out, which night or day, the winner;
 * the screen draws it like a game being watched, every card shown. Plain ES5, no DOM.
 */
var WWR = (function () {
  "use strict";
  var N = 6, ROLES = { wolf: 1, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 1 }; /* N: the table read last: six, nine or twelve */
  var KINDS = ["role", "mates", "knife", "victim", "witch", "check", "dawn", "speak", "pk", "last", "votes", "tie", "out", "nobody", "shot", "flip", "end"];
  var MAX_EVENTS = 1500, MAX_TEXT = 600, MAX_THINK = 1400;

  /* models: each seat's model name as the player's line names it (never the line itself or its key), for the share
     picture's "this werewolf is an AI" line; empty where unknown */
  function pack(G, models) {
    var w = G.w, out = { app: "werewolf", v: 1, exported: new Date().toISOString(), version: WWT.VERSION, game: {
      lang: G.lang, level: G.level || 0, mode: G.mode, me: G.me, names: G.names.slice(), faces: G.faces.slice(), roles: w.roles.slice(),
      events: w.events, winner: w.winner || null, minds: G.minds || [], post: G.post || [] } };
    if (models && models.some(Boolean)) out.game.models = models.map(function (m) { return String(m || "").slice(0, 60); });
    /* what went wrong on the way, for whoever reads the file; the replay does not use it */
    if (G.errors && G.errors.length) out.game.errors = G.errors.slice(0, 10);
    return out;
  }

  function fileText(d) {
    var t = String(d == null ? "" : d), c = t.indexOf(",");
    if (!/^data:/.test(t) || c < 0) return t;
    if (!/;base64/.test(t.slice(0, c))) return decodeURIComponent(t.slice(c + 1));
    var bin = atob(t.slice(c + 1)), u = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    return new TextDecoder("utf-8").decode(u);
  }
  function str(x, max) { return typeof x === "string" ? x.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, max) : ""; }
  function seat(x) { return typeof x === "number" && x === Math.floor(x) && x >= 0 && x < N ? x : -1; }
  function seatOrNull(x) { return x === null || x === undefined ? null : seat(x) >= 0 ? x : undefined; }
  function int(x, lo, hi) { x = +x; return x === Math.floor(x) && x >= lo && x <= hi ? x : null; }
  function seatList(a) {
    if (!Array.isArray(a) || a.length > N) return null;
    var out = [];
    for (var k = 0; k < a.length; k++) { var s = seat(a[k]); if (s < 0 || out.indexOf(s) >= 0) return null; out.push(s); }
    return out;
  }

  /* one event, field by field; null drops it */
  function event(e) {
    if (!e || typeof e !== "object" || KINDS.indexOf(e.k) < 0) return null;
    var d = int(e.d, 1, 99), c = { k: e.k, d: d === null ? 1 : d, ph: e.ph === "night" ? "night" : "day" };
    if (e.to !== undefined) { var to = seatList(e.to); if (!to) return null; c.to = to; }
    var s;
    switch (e.k) {
      case "role": s = seat(e.s); if (s < 0 || !ROLES[e.role]) return null; c.s = s; c.role = e.role; break;
      case "mates": c.seats = seatList(e.seats); if (!c.seats) return null; break;
      case "knife": if (e.s === null) { c.s = null; break; } s = seat(e.s); if (s < 0) return null; c.s = s; if (e.seer != null && seat(e.seer) >= 0) c.seer = seat(e.seer); break;
      case "victim": case "out": case "flip": s = seat(e.s); if (s < 0) return null; c.s = s; break;
      case "check": s = seat(e.s); if (s < 0) return null; c.s = s; c.wolf = e.wolf === true; break;
      case "witch":
        c.save = e.save === true; c.saved = seatOrNull(e.saved); c.poison = seatOrNull(e.poison);
        if (c.saved === undefined || c.poison === undefined) return null;
        break;
      case "dawn": c.dead = seatList(e.dead); if (!c.dead) return null; break;
      case "speak": case "pk": case "last":
        s = seat(e.s); if (s < 0) return null; c.s = s; c.text = str(e.text, MAX_TEXT);
        if (e.claim && typeof e.claim === "object" && Array.isArray(e.claim.results)) {
          var res = [];
          e.claim.results.slice(0, N).forEach(function (r) { if (r && seat(r.s) >= 0 && typeof r.wolf === "boolean") res.push({ s: r.s, wolf: r.wolf }); });
          c.claim = { role: "seer", results: res };
        }
        if (e.ai) c.ai = 1;
        if (e.drop) c.drop = e.drop === 2 ? 2 : 1;
        break;
      case "votes":
        if (!Array.isArray(e.votes) || e.votes.length !== N) return null;
        c.votes = e.votes.map(function (v) { return v === null ? null : seat(v) >= 0 ? v : null; });
        c.voters = e.voters === undefined ? c.votes.map(function (v, k) { return k; }).filter(function (k) { return c.votes[k] !== null; }) : seatList(e.voters);
        if (!c.voters) return null;
        if (e.pk) c.pk = true;
        break;
      case "shot": s = seat(e.s); if (s < 0) return null; c.s = s; c.t = seatOrNull(e.t); if (c.t === undefined) return null; break;
      case "tie": c.seats = seatList(e.seats); if (!c.seats) return null; break;
      case "nobody": if (e.tied) { c.tied = seatList(e.tied); if (!c.tied) return null; } break;
      case "end": if (e.winner !== "good" && e.winner !== "wolf") return null; c.winner = e.winner; break;
    }
    return c;
  }

  function read(data) {
    var o = data;
    if (typeof data === "string") { try { o = JSON.parse(fileText(data)); } catch (e) { return null; } }
    var g = o && o.game;
    if (!o || o.app !== "werewolf" || !g || typeof g !== "object") return null;
    if (!Array.isArray(g.names) || [6, 9, 12].indexOf(g.names.length) < 0) return null;
    N = g.names.length;
    if ( !Array.isArray(g.roles) || g.roles.length !== N || !Array.isArray(g.events)) return null;
    var roles = g.roles.slice(0, N);
    if (!roles.every(function (r) { return ROLES[r]; })) return null;
    var events = [];
    g.events.slice(0, MAX_EVENTS).forEach(function (e) { var c = event(e); if (c) events.push(c); });
    var knifeDays = {};
    events.forEach(function (e) { if (e.k === "knife" && e.s != null) knifeDays[e.d] = true; });
    if (events.some(function (e) { return e.k === "witch" && e.save && e.saved == null && !knifeDays[e.d]; })) return null;
    if (!events.some(function (e) { return e.k !== "role" && e.k !== "mates"; })) return null;
    var minds = [];
    if (Array.isArray(g.minds)) g.minds.slice(0, 600).forEach(function (m) {
      if (!m || seat(m.s) < 0) return;
      var at = int(m.at, 0, MAX_EVENTS);
      if (at === null) return;
      var c = { at: at, s: m.s, k: str(m.k, 20), via: ["ai", "human", "kept", "drop", "skip"].indexOf(m.via) >= 0 ? m.via : "fallback" };
      if (m.ph === "night" || m.ph === "day") c.ph = m.ph;
      if (m.think) c.think = str(m.think, MAX_THINK);
      if (ROLES[m.as] || m.as === "good") c.as = m.as; /* the part it played, and its note on it */
      if (c.as && m.story) c.story = str(m.story, 240);
      if (Array.isArray(m.looks)) { /* what the seat looked up first */
        var lk = m.looks.slice(0, 5).map(function (q) { var s = q && ["player", "votes", "suppose"].indexOf(q.k) >= 0 ? seatList(q.s) : null; return s && s.length ? { k: q.k, s: s } : null; }).filter(Boolean);
        if (lk.length) c.looks = lk;
      }
      if (m.why) c.why = str(m.why, 40);
      minds.push(c);
    });
    var post = [];
    if (Array.isArray(g.post)) g.post.slice(0, N).forEach(function (p) {
      if (!p || seat(p.s) < 0) return;
      var t = str(p.text, MAX_TEXT);
      if (t) post.push({ s: p.s, text: t, think: str(p.think, MAX_THINK) });
    });
    var faces = Array.isArray(g.faces) ? g.faces.slice(0, N).map(function (f) { f = +f; return isFinite(f) ? Math.floor(Math.abs(f)) % 1e9 : 0; }) : [];
    while (faces.length < N) faces.push(faces.length * 7919);
    var end = events.filter(function (e) { return e.k === "end"; })[0];
    return { lang: g.lang === "en" ? "en" : "zh", level: int(g.level || 0, 0, 2) || 0, mode: g.mode === "play" ? "play" : "watch", me: g.mode === "play" && seat(g.me) >= 0 ? g.me : -1,
      names: g.names.map(function (n, k) { return str(n, 12) || String(k + 1); }), faces: faces, roles: roles,
      events: events, winner: end ? end.winner : null, minds: minds, post: post,
      models: names0(N).map(function (x, k) { return Array.isArray(g.models) ? str(g.models[k], 60) : ""; }) };
  }
  function names0(n) { var a = []; while (a.length < n) a.push(0); return a; }

  /* the table after the first n events */
  function at(r, n) {
    var alive = r.roles.map(function () { return true; }), phase = "night", day = 1, winner = null, flip = [];
    for (var k = 0; k < n && k < r.events.length; k++) {
      var e = r.events[k];
      day = e.d; phase = e.ph;
      if (e.k === "dawn") e.dead.forEach(function (x) { alive[x] = false; });
      if (e.k === "out") alive[e.s] = false;
      if (e.k === "shot" && e.t !== null) alive[e.t] = false;
      if (e.k === "flip") flip.push(e.s);
      if (e.k === "end") winner = e.winner;
    }
    return { roles: r.roles.slice(), events: r.events.slice(0, n), alive: alive, flip: flip, phase: phase, day: day, winner: winner,
      step: winner ? "end" : "", queue: [], potions: {}, n: r.roles.length };
  }
  /* the events the log draws a line for; the rest go by without a pause */
  function shown(e) { return e.k !== "role" && e.k !== "mates" && e.k !== "victim"; }
  return { pack: pack, read: read, at: at, shown: shown, KINDS: KINDS };
})();
