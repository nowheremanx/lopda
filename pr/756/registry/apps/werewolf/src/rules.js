/* 狼人杀 / Werewolf: the rules engine, six seats, nine or twelve. MIT.
 *
 * The engine of the werewolf app (docs/design/werewolf.md); tools/werewolf-sim.mjs plays it with rule bots, and
 * src/agents.js asks the AI seats.
 *
 * The board: 2 wolves, the seer, the witch, 2 villagers. Nights run wolves, witch, seer. The wolves must attack every
 * night, and may attack one of their own (自刀, since 0.10.0, on every board; no empty kill). The witch has one save
 * and one poison for the game, uses at most one a night, may save herself on the first night only, and is not
 * told the victim once her save is gone. At dawn the dead are named without the cause; only the first night's dead
 * and the voted out leave last words. The day is speeches in seat order, then one vote; a tie has the tied speak
 * again and the others vote between them; a second tie sends nobody out. The side that loses all its wolves, or
 * all its gods (seer and witch) or all its villagers, loses; if both happen at once the good side wins (屠边).
 * Nine seats (WW.newGame({seats: 9})): 3 wolves, the seer, the witch, the hunter, 3 villagers, no sheriff; the hunter
 * is a god, and when the wolves kill him or he is voted out (not when poisoned) he may shoot one player at once, before
 * any last words (the "shot" decision).
 * Twelve seats: 4 wolves, 4 villagers, the seer, the witch, the hunter and the idiot (预女猎白), no sheriff. The idiot voted
 * out turns his card over ("flip") and stays in: he keeps speaking, never votes again and cannot be voted out again;
 * the night's kill, the poison and the hunter's shot take him like anyone. He is a god, and alive until he is really
 * out, so wolves going for the gods must still kill him (https://www.langrensha.net/strategy/2022110302.html). The six-seat board and games saved before the boards play exactly as before.
 *
 * The state is plain JSON. WW.next(s) says what decision the game waits for, WW.act(s, act) applies one (or
 * returns an error code and changes nothing), WW.view(s, seat) is what that seat may know. Plain ES5.
 */
(function (root) {
  "use strict";
  var N = 6, MAX_DAYS = 12;
  var BOARD = ["wolf", "wolf", "seer", "witch", "villager", "villager"];
  /* the boards by seat count: six (the first board), and nine, the standard 预女猎 (3 wolves, 3 villagers, the seer,
     the witch and the hunter; no sheriff), docs/design/werewolf.md */
  var BOARDS = { 6: BOARD, 9: ["wolf", "wolf", "wolf", "seer", "witch", "hunter", "villager", "villager", "villager"],
    12: ["wolf", "wolf", "wolf", "wolf", "seer", "witch", "hunter", "idiot", "villager", "villager", "villager", "villager"] };
  var GODS = { seer: 1, witch: 1, hunter: 1, idiot: 1 };

  function rng(s) { /* mulberry32, its state kept in s.r so a saved game goes on the same way */
    s.r = (s.r + 0x6D2B79F5) | 0;
    var t = s.r;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function newGame(o) {
    o = o || {};
    var roles = (o.roles || BOARDS[o.seats] || BOARD).slice();
    var s = { v: 1, n: roles.length, seed: o.seed >>> 0, r: o.seed | 0, roles: null, alive: [], day: 0, phase: "night",
      step: "wolf", potions: { save: true, poison: true }, night: null, queue: [], tied: null, votes: null,
      events: [], winner: null };
    if (!o.roles) for (var i = roles.length - 1; i > 0; i--) { var j = Math.floor(rng(s) * (i + 1)), t = roles[i]; roles[i] = roles[j]; roles[j] = t; }
    s.roles = roles;
    for (var k = 0; k < s.n; k++) { s.alive.push(true); ev(s, { k: "role", s: k, role: roles[k] }, [k]); }
    ev(s, { k: "mates", seats: seatsOf(s, "wolf", false) }, seatsOf(s, "wolf", false));
    startNight(s);
    return s;
  }

  function ev(s, e, to) { e.d = s.day; e.ph = s.phase; if (to) e.to = to.slice(); s.events.push(e); return e; }
  function seatsOf(s, role, aliveOnly) {
    var a = [];
    for (var i = 0; i < count(s); i++) if ((!role || s.roles[i] === role) && (!aliveOnly || s.alive[i])) a.push(i);
    return a;
  }
  function alive(s) { return seatsOf(s, null, true); }
  function count(s) { return s.n || s.roles.length; } /* a game saved before the boards has n: 6 */
  /* the idiot who was voted out and turned his card over: in, but with no vote, and never voted on again */
  function flipped(s, i) { return !!(s.flip && s.flip.indexOf(i) >= 0); }
  function voters(s) { return alive(s).filter(function (x) { return !flipped(s, x); }); }
  function isWolf(s, i) { return s.roles[i] === "wolf"; }

  function winner(s) {
    var w = 0, g = 0, v = 0;
    for (var i = 0; i < count(s); i++) if (s.alive[i]) {
      if (s.roles[i] === "wolf") w++; else if (GODS[s.roles[i]]) g++; else v++;
    }
    if (w === 0) return "good";
    if (g === 0 || v === 0) return "wolf";
    return null;
  }

  function startNight(s) {
    if (s.day >= MAX_DAYS) return end(s, "draw"); /* on the last day itself: no night 13 is begun (issue 751) */
    s.day++;
    s.phase = "night";
    s.night = { victim: null, saved: false, poison: null, check: null };
    s.step = "wolf";
  }

  /* who must decide now, and between what */
  function next(s) {
    if (s.winner) return null;
    var i, live = alive(s);
    if (s.step === "wolf") {
      return { kind: "wolf", seats: seatsOf(s, "wolf", true), options: live, own: seatsOf(s, "wolf", true) };
    }
    if (s.step === "witch") {
      i = seatsOf(s, "witch", true)[0];
      var victim = s.potions.save ? s.night.victim : null;
      return { kind: "witch", seat: i, victim: victim,
        canSave: !!(s.potions.save && victim !== null && (victim !== i || s.day === 1)),
        canPoison: s.potions.poison, options: s.potions.poison ? live.filter(function (x) { return x !== i; }) : [] };
    }
    if (s.step === "seer") {
      i = seatsOf(s, "seer", true)[0];
      return { kind: "seer", seat: i, options: live.filter(function (x) { return x !== i; }) };
    }
    if (s.step === "last" || s.step === "speak" || s.step === "pkspeak") {
      return { kind: s.step === "last" ? "last" : "speak", seat: s.queue[0], pk: s.step === "pkspeak" };
    }
    if (s.step === "shot") return { kind: "shot", seat: s.shot.by, options: live.filter(function (x) { return x !== s.shot.by; }) };
    if (s.step === "vote") return { kind: "vote", seats: voters(s), options: voters(s), pk: false };
    if (s.step === "pkvote") {
      return { kind: "vote", seats: voters(s).filter(function (x) { return s.tied.indexOf(x) < 0; }), options: s.tied.slice(), pk: true };
    }
    return null;
  }

  /* apply one decision; returns null, or an error code with the state unchanged */
  function act(s, a) {
    var d = next(s);
    if (!d) return "over";
    a = a || {};
    if (d.kind === "wolf") {
      /* a.skip: every werewolf's line dropped and the player let them sit out: no kill tonight */
      if (!(a.skip && a.target === null) && d.options.indexOf(a.target) < 0) return "target";
      s.night.victim = a.target;
      var kn = ev(s, { k: "knife", s: a.target }, seatsOf(s, "wolf", false));
      /* on night 1 they may also agree which of them claims the seer by day: only the wolves hear it */
      if (s.day === 1 && typeof a.seer === "number" && d.own.indexOf(a.seer) >= 0) kn.seer = a.seer;
      return go(s, "witch");
    }
    if (d.kind === "witch") {
      var poison = a.poison == null ? null : a.poison;
      if (a.save && !d.canSave) return "save";
      if (poison !== null && (!d.canPoison || d.options.indexOf(poison) < 0)) return "poison";
      if (a.save && poison !== null) return "both";
      if (d.victim !== null) ev(s, { k: "victim", s: d.victim }, [d.seat]);
      if (a.save) { s.potions.save = false; s.night.saved = true; }
      if (poison !== null) { s.potions.poison = false; s.night.poison = poison; }
      ev(s, { k: "witch", save: !!a.save, saved: a.save ? d.victim : null, poison: poison }, [d.seat]);
      return go(s, "seer");
    }
    if (d.kind === "seer") {
      if (a.skip && a.target === null) return go(s, "dawn"); /* the seer's line dropped: no check tonight */
      if (d.options.indexOf(a.target) < 0) return "target";
      s.night.check = a.target;
      ev(s, { k: "check", s: a.target, wolf: isWolf(s, a.target) }, [d.seat]);
      return go(s, "dawn");
    }
    if (d.kind === "last" || d.kind === "speak") {
      var text = String(a.text == null ? "" : a.text);
      var e = { k: d.kind === "last" ? "last" : (d.pk ? "pk" : "speak"), s: d.seat, text: text };
      if (a.claim) e.claim = a.claim;
      if (a.against && a.against.length) e.against = a.against.slice(); /* whom the speech presses, as the words say it */
      if (a.ai) e.ai = 1; /* the seat's model said it: its own conversation holds it already */
      if (a.drop) e.drop = a.drop === 2 ? 2 : 1; /* 1: the seat's line dropped and it sat this turn out; 2: its answers could not be used */
      ev(s, e);
      s.queue.shift();
      if (s.queue.length) return null;
      return go(s, d.kind === "last" ? s.afterLast : (d.pk ? "pkvote" : "vote"));
    }
    if (d.kind === "shot") {
      var t = a.target == null ? null : a.target;
      if (t !== null && d.options.indexOf(t) < 0) return "target";
      return shot(s, t);
    }
    if (d.kind === "vote") {
      var votes = a.votes || [], tally = {}, top = -1, best = [];
      for (var k = 0; k < d.seats.length; k++) {
        var v = votes[d.seats[k]];
        if (v != null && (d.options.indexOf(v) < 0 || v === d.seats[k])) return "vote";
      }
      var shown = [];
      for (k = 0; k < count(s); k++) shown.push(null);
      d.seats.forEach(function (x) {
        var t = votes[x] == null ? null : votes[x];
        shown[x] = t;
        if (t !== null) tally[t] = (tally[t] || 0) + 1;
      });
      for (var t in tally) {
        if (tally[t] > top) { top = tally[t]; best = [+t]; } else if (tally[t] === top) best.push(+t);
      }
      best.sort(function (x, y) { return x - y; });
      ev(s, { k: "votes", pk: d.pk, votes: shown, voters: d.seats.slice() });
      if (best.length === 1) return voteOut(s, best[0]);
      /* a tie with nobody left to break it (the tied do not vote again, a flipped idiot never does) ends the day at once */
      if (!d.pk && best.length > 1 && !voters(s).some(function (x) { return best.indexOf(x) < 0; })) {
        ev(s, { k: "nobody", tied: best });
        return go(s, "night");
      }
      if (!d.pk && best.length > 1) {
        s.tied = best;
        ev(s, { k: "tie", seats: best });
        s.queue = best.slice();
        return go(s, "pkspeak");
      }
      ev(s, { k: "nobody" });
      return go(s, "night");
    }
    return "kind";
  }

  function voteOut(s, x) {
    if (s.roles[x] === "idiot" && !flipped(s, x)) { /* he stays, his card open: no last words, the night comes */
      s.flip = (s.flip || []).concat([x]);
      ev(s, { k: "flip", s: x });
      return go(s, "night");
    }
    s.alive[x] = false;
    ev(s, { k: "out", s: x });
    var w = winner(s);
    if (w) return end(s, w);
    if (s.roles[x] === "hunter") { s.shot = { by: x, then: "out" }; s.step = "shot"; return null; }
    s.queue = [x];
    s.afterLast = "night";
    return go(s, "last");
  }
  /* the hunter's shot, right after his death is told (at dawn, or voted out), before any last words: he may take one
     player with him, or not; one the witch poisoned has no shot. The one he shoots dies when he did: in the day they
     have last words, at night only on the first night (docs/design/werewolf.md, the nine-seat rules) */
  function shot(s, t) {
    var sh = s.shot;
    s.shot = null;
    /* a shot kept is told to nobody: only a shot fired shows who the hunter was (the owner's game, 2026-12-24: the table
       was told, and every seat then knew the hunter killed in the night) */
    ev(s, { k: "shot", s: sh.by, t: t }, t === null ? [sh.by] : null);
    if (t !== null) {
      s.alive[t] = false;
      var w = winner(s);
      if (w) return end(s, w);
    }
    if (sh.then === "out") {
      s.queue = [sh.by];
      s.afterLast = "night";
      return go(s, "last");
    }
    return dayStarts(s, sh.dead);
  }

  function go(s, step) {
    s.step = step;
    if (step === "witch" && !seatsOf(s, "witch", true).length) return go(s, "seer");
    if (step === "seer" && !seatsOf(s, "seer", true).length) return go(s, "dawn");
    if (step === "dawn") return dawn(s);
    if (step === "night") { s.tied = null; startNight(s); return null; }
    if (step === "speak" && s.speakers) { /* after the first night's last words */
      s.queue = s.speakers.filter(function (x) { return s.alive[x]; });
      s.speakers = null;
    }
    return null;
  }

  function dawn(s) {
    var dead = [], n = s.night;
    if (n.victim !== null && !n.saved) dead.push(n.victim);
    if (n.poison !== null && dead.indexOf(n.poison) < 0) dead.push(n.poison);
    dead.sort(function (x, y) { return x - y; });
    s.phase = "day";
    dead.forEach(function (x) { s.alive[x] = false; });
    ev(s, { k: "dawn", dead: dead });
    var w = winner(s);
    if (w) return end(s, w);
    for (var k = 0; k < dead.length; k++) if (s.roles[dead[k]] === "hunter" && n.poison !== dead[k]) {
      s.shot = { by: dead[k], then: "dawn", dead: dead };
      s.step = "shot";
      return null;
    }
    return dayStarts(s, dead);
  }
  /* last words for the first night's dead, then the speeches */
  function dayStarts(s, dead) {
    var order = speakOrder(s);
    if (s.day === 1 && dead.length) {
      s.queue = dead.slice();
      s.afterLast = "speak";
      s.speakers = order;
      s.step = "last";
      return null;
    }
    s.queue = order;
    s.step = "speak";
    return null;
  }

  /* day d starts with the first seat alive at or after seat (d - 1) mod n, then goes round */
  function speakOrder(s) {
    var n = count(s), start = (s.day - 1) % n, a = [];
    for (var k = 0; k < n; k++) { var x = (start + k) % n; if (s.alive[x]) a.push(x); }
    return a;
  }

  function end(s, w) {
    s.winner = w;
    s.step = "end";
    ev(s, { k: "end", winner: w, roles: s.roles.slice() });
    return null;
  }

  /* what one seat may know: its own role, its night events, everything public */
  function view(s, seat) {
    return s.events.filter(function (e) { return !e.to || e.to.indexOf(seat) >= 0; });
  }

  var API = { N: N, MAX_DAYS: MAX_DAYS, BOARD: BOARD, BOARDS: BOARDS, GODS: GODS, newGame: newGame, next: next, act: act, view: view,
    winner: winner, alive: alive, rng: rng, count: count,
    flipped: flipped, voters: voters };
  root.WW = API;
})(this);
