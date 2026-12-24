/* 狼人杀 / Werewolf: the referee. MIT.
 *
 * The one place that says who may know what (the owner, 2026-12-24: "每个人的视角都不一样，我们做一个代码裁判，给予正确的视角").
 * The engine (src/rules.js) holds the whole truth; everybody at the table hears it from here:
 * - WWRef.view(w, i, turn): all that seat i has to go on for a turn of that kind, as data: the public table, what the
 *   rules prove, its count of the werewolves, and its own secrets. src/agents.js only puts it into words, and reads no
 *   card that is not in the view.
 * - WWRef.table(w, me): what the player's screen may show (me: their seat; null when watching, when every card is open).
 *   src/game.js draws from it.
 * - WWRef.look(w, i, q): what seat i may look up in the middle of a turn (the AI level, src/agents.js), from the true record.
 * A new rule about knowledge goes here and nowhere else, and tests/werewolf-referee.test.mjs checks it for every seat: deal
 * the cards a seat cannot see another way, and its view must stay the same to the letter.
 * Data only, no words; it never changes the state. Plain ES5.
 */
var WWRef = (function () {
  "use strict";
  function dead(w) { var a = []; for (var k = 0; k < WW.count(w); k++) if (!w.alive[k]) a.push(k); return a; }
  function isWolf(w, k) { return w.roles[k] === "wolf"; }
  /* may seat i know of event e: a private event names its seats; i -1 is somebody with no seat, who hears only the table */
  function hears(e, i) { return !e.to || e.to.indexOf(i) >= 0; }

  /* the board everyone knows before the cards are dealt: how many of each, never who */
  function board(w) {
    var b = { n: WW.count(w), wolves: 0, gods: 0, villagers: 0, hunter: false, idiot: false };
    w.roles.forEach(function (r) {
      if (r === "wolf") b.wolves++; else if (WW.GODS[r]) b.gods++; else b.villagers++;
      if (r === "hunter") b.hunter = true;
      if (r === "idiot") b.idiot = true;
    });
    return b;
  }

  /* ---------- the public table ---------- */
  function talk(e) { return e.k === "speak" || e.k === "pk" || e.k === "last"; }
  /* every seer claim made aloud with all its checks, in seat order: [{s, checks: [{s, wolf}], d, last}] */
  function claims(w) {
    var by = {};
    w.events.forEach(function (e) {
      if (!talk(e) || !e.claim || !e.claim.results) return;
      var c = by[e.s] = by[e.s] || { s: e.s, map: {}, d: e.d, last: e.k === "last" };
      e.claim.results.forEach(function (r) { c.map[r.s] = r.wolf; });
    });
    return Object.keys(by).map(function (s) {
      var c = by[s];
      return { s: c.s, checks: Object.keys(c.map).map(function (t) { return { s: +t, wolf: c.map[t] }; }), d: c.d, last: c.last };
    });
  }
  /* has seat x claimed the seer aloud, with checks */
  function claimed(w, x) { return w.events.some(function (e) { return e.s === x && e.claim && e.claim.results; }); }
  /* each vote: [{d, pk, by: [{t, from: [seats]}], abstained}] */
  function votes(w) {
    return w.events.filter(function (e) { return e.k === "votes"; }).map(function (e) {
      var by = {}, abst = [];
      (e.voters || []).forEach(function (x) { var t = e.votes[x]; if (t === null) abst.push(x); else (by[t] = by[t] || []).push(x); });
      return { d: e.d, pk: !!e.pk, by: Object.keys(by).map(function (t) { return { t: +t, from: by[t] }; }), abstained: abst };
    });
  }
  /* what the public events prove, by the rules alone. nights: who died in the night; pair: the two of one night, which
     takes the werewolves' kill and the witch's one poison, so every other night's death was a kill, and the werewolves
     cannot kill one of their own. shots: fired in the open; a shot kept is private to the hunter */
  function proven(w) {
    var p = { good: {}, nights: [], pair: null, shots: [], by: {} }, last = null;
    w.events.forEach(function (e) {
      if (e.k === "votes") last = e;
      if (e.k === "out" || e.k === "flip") p.by[e.s] = last.voters.filter(function (x) { return last.votes[x] === e.s; });
      if (e.k === "shot" && !e.to) { p.good[e.s] = 1; p.shots.push({ s: e.s, t: e.t }); }
      if (e.k === "flip") p.good[e.s] = 1;
      if (e.k === "dawn") { p.nights = p.nights.concat(e.dead); if (e.dead.length > 1) p.pair = e.dead.slice(); }
    });
    if (p.pair) p.nights.forEach(function (x) { if (p.pair.indexOf(x) < 0) p.good[x] = 1; });
    return p;
  }

  /* the players seat i of the good side knows for certain, good or a werewolf (i null: the whole table) */
  function certain(w, i) {
    var p = proven(w), c = { good: {}, bad: {} }, x, r = i === null ? "" : w.roles[i];
    for (x in p.good) c.good[x] = 1;
    if (i !== null) c.good[i] = 1;
    if (r === "seer") w.events.forEach(function (e) { if (e.k === "check") (e.wolf ? c.bad : c.good)[e.s] = 1; });
    if (r === "witch") {
      var pz = null;
      w.events.forEach(function (e) { if (e.k === "victim") c.good[e.s] = 1; if (e.k === "witch" && e.poison != null) pz = e.poison; });
      if (w.step === "witch" && w.potions.save && w.night.victim !== null) c.good[w.night.victim] = 1; /* tonight's, as her question says */
      p.nights.forEach(function (y) { if (y !== pz) c.good[y] = 1; }); /* not her poison: the werewolves' kill */
    }
    return c;
  }
  /* how few and how many werewolves can still be in, for what seat i knows for certain (i null: what the whole table can
     say): every way the players out can split into werewolves, gods and villagers that the rules allow, given that the
     game is still on (a werewolf, a god and a villager at least are in). lastV, lastG: could a wrong vote now take the
     last villager, the last god; open: the players in that seat i cannot be sure are good */
  function bounds(w, i) {
    var B = board(w), K = B.wolves, v = B.villagers, g = B.gods, p = proven(w), c = certain(w, i), good = c.good, bad = c.bad, x, r = i === null ? "" : w.roles[i];
    var flip = w.flip || [];
    function god(y) { return flip.indexOf(y) >= 0 || p.shots.some(function (e) { return e.s === y; }) || y === i && !!WW.GODS[r]; }
    var outs = 0, sure = 0, maybe = 0, night = 0, poisoned = 0, godsOut = 0, godsIn = 0, open = [];
    for (x = 0; x < B.n; x++) {
      if (w.alive[x]) { if (god(x)) godsIn++; if (!good[x]) open.push(x); continue; }
      outs++;
      var n0 = p.nights.indexOf(x) >= 0;
      if (good[x]) { if (god(x)) godsOut++; } else if (bad[x]) { sure++; if (n0) poisoned = 1; } else if (n0) night++; else maybe++;
    }
    var b = { lo: K, hi: 0, lastV: false, lastG: false, open: open };
    for (var wo = sure; wo <= Math.min(K - 1, sure + maybe + Math.min(night, 1 - poisoned)); wo++) {
      for (var vo = 0; vo <= Math.min(v - 1, outs - wo - godsOut); vo++) {
        var go = outs - wo - vo;
        if (go > g - Math.max(1, godsIn)) continue;
        b.lo = Math.min(b.lo, K - wo); b.hi = Math.max(b.hi, K - wo);
        if (vo === v - 1) b.lastV = true;
        if (go === g - 1 && !flip.some(function (y) { return w.alive[y]; })) b.lastG = true;
      }
    }
    return b;
  }

  /* ---------- the werewolves' night ---------- */
  /* the players the werewolves attacked who were alive at the next dawn: the witch saved them. Only the werewolves and the
     witch may know, so this is given to a werewolf's view in the turns named there, and to the checks on its speeches */
  function spared(w) {
    var out = [];
    w.events.forEach(function (e, k) {
      if (e.k !== "knife" || e.s === null) return;
      for (var j = k + 1; j < w.events.length; j++) if (w.events[j].k === "dawn") { if (w.events[j].dead.indexOf(e.s) < 0) out.push(e.s); return; }
    });
    return out;
  }
  function wolfView(w, i, turn) {
    var live = WW.alive(w), team = [], v;
    for (var k = 0; k < WW.count(w); k++) if (isWolf(w, k)) team.push(k);
    var nights = proven(w).nights, inW = team.filter(function (x) { return w.alive[x]; }).length, saved = spared(w);
    v = {
      /* a teammate dead at dawn went by the poison, whatever else: the werewolves cannot attack their own */
      mates: team.filter(function (x) { return x !== i; }).map(function (x) { return { s: x, alive: w.alive[x], poisoned: nights.indexOf(x) >= 0 }; }),
      inTeam: inW, others: live.length - inW, mute: live.length - WW.voters(w).length,
      kills: null, saveSpent: null, seers: null, vouched: null
    };
    /* its own kills only where it needs them, choosing the next one and after the game: told by day, it named, or pointedly
       shielded, the player it had attacked, which only the werewolves and the witch can know (0.8.1) */
    if (turn === "kill" || turn === "after") v.kills = w.events.filter(function (e) { return e.k === "knife"; }).map(function (e) {
      return { d: e.d, s: e.s, spared: saved.indexOf(e.s) >= 0 };
    });
    if (turn === "kill") {
      if (saved.length) v.saveSpent = saved[0];
      v.seers = live.filter(function (x) { return !isWolf(w, x) && claimed(w, x); });
    } else if (turn !== "after" && saved.length && claimed(w, i)) v.vouched = saved; /* playing the seer already: the witch can catch that lie */
    return v;
  }

  /* everything seat i has to go on. turn: "kill", "potions", "check", "speech", "last words", "vote", "runoff vote", "shot",
     "after" (the game is over and the cards are open: the caller names them) */
  function view(w, i, turn) {
    var r = w.roles[i], over = !!w.winner, B = board(w);
    var v = { me: i, role: r, board: B, day: w.day, phase: w.phase, turn: turn, over: over, live: WW.alive(w), voters: WW.voters(w), out: dead(w),
      flip: (w.flip || []).slice(), claims: claims(w), votes: votes(w), proven: over ? null : proven(w), count: null, wolf: null, seer: null, witch: null, hunter: null };
    if (!over && r !== "wolf") { v.count = bounds(w, i); v.count.table = bounds(w, null); }
    if (r === "wolf") v.wolf = wolfView(w, i, turn);
    if (r === "seer") v.seer = { checks: w.events.filter(function (e) { return e.k === "check"; }).map(function (e) { return { s: e.s, wolf: e.wolf, d: e.d }; }) };
    if (r === "hunter") v.hunter = { shot: turn === "shot" ? "now" : w.alive[i] ? "ready" : "gone" };
    if (r === "witch") {
      var x = v.witch = { save: null, poison: null, canSave: w.potions.save, canPoison: w.potions.poison, victims: [], trueSeer: null };
      w.events.forEach(function (e) {
        if (e.k === "witch" && e.save) x.save = { s: e.saved, d: e.d };
        if (e.k === "witch" && e.poison != null) x.poison = { s: e.poison, d: e.d };
        /* the werewolves can attack only a player who is not one of them (rules.js next()), so each of these is good */
        if (e.k === "victim" && hears(e, i)) x.victims.push({ s: e.s, d: e.d });
      });
      var sure = x.victims.filter(function (e) { return claimed(w, e.s); });
      if (sure.length === 1) x.trueSeer = sure[0].s;
    }
    return v;
  }

  /* ---------- look-ups ---------- */
  /* how much has been said aloud: with next to nothing on record there is nothing to look up */
  function spoken(w) { return w.events.filter(function (e) { return talk(e) && !e.drop; }).length; }
  /* q: {k: "player", s: [x]} | {k: "votes", s: [x, y]} | {k: "suppose", s: [seats]}; seats that are no seats are the caller's
     to refuse. The first two are the public record. suppose: can all of s be werewolves, by what seat i knows for certain
     (a werewolf knows them all, so it is told what the table could say) */
  function look(w, i, q) {
    var x = q.s[0], y = q.s[1], vs = votes(w);
    function target(v, a) { var t; v.by.forEach(function (b) { if (b.from.indexOf(a) >= 0) t = b.t; }); return t !== undefined ? t : v.abstained.indexOf(a) >= 0 ? null : undefined; }
    if (q.k === "player") return { k: q.k, s: x, alive: w.alive[x],
      said: w.events.filter(function (e) { return talk(e) && e.s === x; }).map(function (e) { return { d: e.d, k: e.k, text: e.text, drop: !!e.drop }; }),
      claim: claims(w).filter(function (c) { return c.s === x; })[0] || null,
      voted: vs.map(function (v) { return { d: v.d, pk: v.pk, t: target(v, x) }; }).filter(function (v) { return v.t !== undefined; }),
      against: vs.map(function (v) { var b = v.by.filter(function (c) { return c.t === x; })[0]; return { d: v.d, pk: v.pk, from: b ? b.from : [] }; }).filter(function (v) { return v.from.length; }) };
    if (q.k === "votes") return { k: q.k, a: x, b: y,
      votes: vs.map(function (v) { return { d: v.d, pk: v.pk, a: target(v, x), b: target(v, y) }; }).filter(function (v) { return v.a !== undefined && v.b !== undefined; }) };
    var K = board(w).wolves, me = isWolf(w, i) ? null : i, c = certain(w, me), p = proven(w), inn = function (a) { return q.s.indexOf(a) >= 0; };
    var out = { k: q.k, s: q.s.slice(), of: K, rest: K - q.s.length, good: q.s.filter(function (a) { return c.good[a]; }), missed: [], nights: [], over: false, from: [], lies: [], votes: [] };
    /* werewolves cannot be killed by their own, and there is one poison: two of the night's dead cannot both be */
    out.nights = q.s.filter(function (a) { return p.nights.indexOf(a) >= 0; });
    for (var k = 0; k < WW.count(w); k++) if (!inn(k) && !c.good[k]) { out.from.push(k); if (c.bad[k]) out.missed.push(k); }
    out.over = out.rest === 0 && !q.s.some(function (a) { return w.alive[a]; });
    out.can = !out.good.length && out.rest >= 0 && out.nights.length < 2 && !out.over && out.from.length >= out.rest && out.missed.length <= out.rest;
    /* the seer claims that would then be false: a listed player called good; with all of them listed, any other called a werewolf */
    claims(w).forEach(function (c2) {
      if (!inn(c2.s) && c2.checks.some(function (t) { return t.wolf ? out.rest === 0 && !inn(t.s) : inn(t.s); })) out.lies.push(c2.s);
    });
    vs.forEach(function (v) {
      var t = q.s.map(function (a) { return { s: a, t: target(v, a) }; }).filter(function (a) { return a.t !== undefined; });
      out.votes.push({ d: v.d, pk: v.pk, list: t });
    });
    return out;
  }

  /* ---------- the player's screen ---------- */
  /* out, with something still to do that must come from what they knew alive: last words, the hunter's shot */
  function due(w, me) {
    return (w.step === "last" && w.queue.indexOf(me) >= 0) || (w.step === "shot" && !!w.shot && w.shot.by === me);
  }
  function table(w, me) {
    var open = me === null || !!w.winner || (!w.alive[me] && !due(w, me));
    var t = { open: open }; /* every card, every night and every thought may show */
    t.card = function (i) { return open || i === me || WW.flipped(w, i) || (isWolf(w, me) && isWolf(w, i)); };
    t.mates = function () { return w.roles.map(function (r, k) { return k; }).filter(function (k) { return me !== null && k !== me && isWolf(w, me) && isWolf(w, k); }); };
    t.hears = function (e) { return open || hears(e, me); };
    /* at night nobody is shown at work */
    t.dark = !open && w.phase === "night";
    /* an AI hunter is deciding the shot; a shot kept is told to nobody, so neither may the asking show */
    t.secretShot = !open && w.step === "shot" && !!w.shot && w.shot.by !== me;
    /* the seats to show at work, of those whose answer is awaited: during a secret shot, whoever would speak next */
    t.busy = function (ids) {
      if (t.dark) return [];
      if (!ids.length || !t.secretShot) return ids;
      var c = JSON.parse(JSON.stringify(w));
      WW.act(c, { target: null });
      var d = WW.next(c);
      return d && d.seat != null && d.seat !== me ? [d.seat] : [];
    };
    /* pretended turns, so that no wait tells who is out or who holds a card: the gods who are out still take their time at
       night (after: the kind of decision just made), */
    t.ghosts = function (after) {
      if (me === null || (after !== "wolf" && after !== "witch")) return 0;
      var gone = function (r) { return w.roles.some(function (x, k) { return x === r && !w.alive[k]; }); };
      return (after === "wolf" && gone("witch") ? 1 : 0) + (gone("seer") ? 1 : 0);
    };
    /* and after a night with a death, you speaking next, a hunter may have been deciding just now, or not */
    t.dawnWait = function () {
      if (open || w.phase !== "day" || !board(w).hunter) return false;
      var nx = WW.next(w), dn = w.events.filter(function (e) { return e.k === "dawn"; }).pop();
      return !!(nx && nx.kind !== "shot" && nx.seat === me && dn && dn.dead.length);
    };
    return t;
  }

  return { view: view, look: look, spoken: spoken, table: table, hears: hears, board: board, proven: proven, bounds: bounds, claimed: claimed, spared: spared };
})();
