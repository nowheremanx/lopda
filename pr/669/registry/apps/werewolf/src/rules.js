/* 狼人杀 / Werewolf: the rules engine for the six-player board. MIT.
 *
 * The engine of the werewolf app (docs/design/werewolf.md); tools/werewolf-sim.mjs plays it with rule bots, and
 * src/agents.js asks the AI seats.
 *
 * The board: 2 wolves, the seer, the witch, 2 villagers. Nights run wolves, witch, seer. The witch has one save
 * and one poison for the game, uses at most one a night, may save herself on the first night only, and is not
 * told the victim once her save is gone. At dawn the dead are named without the cause; only the first night's dead
 * and the voted out leave last words. The day is speeches in seat order, then one vote; a tie has the tied speak
 * again and the others vote between them; a second tie sends nobody out. The side that loses all its wolves, or
 * all its gods (seer and witch) or all its villagers, loses; if both happen at once the good side wins (屠边).
 *
 * The state is plain JSON. WW.next(s) says what decision the game waits for, WW.act(s, act) applies one (or
 * returns an error code and changes nothing), WW.view(s, seat) is what that seat may know. Plain ES5.
 */
(function (root) {
  "use strict";
  var N = 6, MAX_DAYS = 12;
  var BOARD = ["wolf", "wolf", "seer", "witch", "villager", "villager"];
  var GODS = { seer: 1, witch: 1 };

  function rng(s) { /* mulberry32, its state kept in s.r so a saved game goes on the same way */
    s.r = (s.r + 0x6D2B79F5) | 0;
    var t = s.r;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function newGame(o) {
    o = o || {};
    var s = { v: 1, n: N, seed: o.seed >>> 0, r: o.seed | 0, roles: null, alive: [], day: 0, phase: "night",
      step: "wolf", potions: { save: true, poison: true }, night: null, queue: [], tied: null, votes: null,
      events: [], winner: null };
    var roles = (o.roles || BOARD).slice();
    if (!o.roles) for (var i = roles.length - 1; i > 0; i--) { var j = Math.floor(rng(s) * (i + 1)), t = roles[i]; roles[i] = roles[j]; roles[j] = t; }
    s.roles = roles;
    for (var k = 0; k < N; k++) { s.alive.push(true); ev(s, { k: "role", s: k, role: roles[k] }, [k]); }
    ev(s, { k: "mates", seats: seatsOf(s, "wolf", false) }, seatsOf(s, "wolf", false));
    startNight(s);
    return s;
  }

  function ev(s, e, to) { e.d = s.day; e.ph = s.phase; if (to) e.to = to.slice(); s.events.push(e); return e; }
  function seatsOf(s, role, aliveOnly) {
    var a = [];
    for (var i = 0; i < N; i++) if ((!role || s.roles[i] === role) && (!aliveOnly || s.alive[i])) a.push(i);
    return a;
  }
  function alive(s) { return seatsOf(s, null, true); }
  function isWolf(s, i) { return s.roles[i] === "wolf"; }

  function winner(s) {
    var w = 0, g = 0, v = 0;
    for (var i = 0; i < N; i++) if (s.alive[i]) {
      if (s.roles[i] === "wolf") w++; else if (GODS[s.roles[i]]) g++; else v++;
    }
    if (w === 0) return "good";
    if (g === 0 || v === 0) return "wolf";
    return null;
  }

  function startNight(s) {
    s.day++;
    s.phase = "night";
    s.night = { victim: null, saved: false, poison: null, check: null };
    s.step = "wolf";
    if (s.day > MAX_DAYS) return end(s, "draw");
  }

  /* who must decide now, and between what */
  function next(s) {
    if (s.winner) return null;
    var i, live = alive(s);
    if (s.step === "wolf") {
      return { kind: "wolf", seats: seatsOf(s, "wolf", true), options: live.filter(function (x) { return !isWolf(s, x); }) };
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
    if (s.step === "vote") return { kind: "vote", seats: live, options: live, pk: false };
    if (s.step === "pkvote") {
      return { kind: "vote", seats: live.filter(function (x) { return s.tied.indexOf(x) < 0; }), options: s.tied.slice(), pk: true };
    }
    return null;
  }

  /* apply one decision; returns null, or an error code with the state unchanged */
  function act(s, a) {
    var d = next(s);
    if (!d) return "over";
    a = a || {};
    if (d.kind === "wolf") {
      if (d.options.indexOf(a.target) < 0) return "target";
      s.night.victim = a.target;
      ev(s, { k: "knife", s: a.target }, seatsOf(s, "wolf", false));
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
      if (d.options.indexOf(a.target) < 0) return "target";
      s.night.check = a.target;
      ev(s, { k: "check", s: a.target, wolf: isWolf(s, a.target) }, [d.seat]);
      return go(s, "dawn");
    }
    if (d.kind === "last" || d.kind === "speak") {
      var text = String(a.text == null ? "" : a.text);
      var e = { k: d.kind === "last" ? "last" : (d.pk ? "pk" : "speak"), s: d.seat, text: text };
      if (a.claim) e.claim = a.claim;
      if (a.ai) e.ai = 1; /* the seat's model said it: its own conversation holds it already */
      ev(s, e);
      s.queue.shift();
      if (s.queue.length) return null;
      return go(s, d.kind === "last" ? s.afterLast : (d.pk ? "pkvote" : "vote"));
    }
    if (d.kind === "vote") {
      var votes = a.votes || [], tally = {}, top = -1, best = [];
      for (var k = 0; k < d.seats.length; k++) {
        var v = votes[d.seats[k]];
        if (v != null && (d.options.indexOf(v) < 0 || v === d.seats[k])) return "vote";
      }
      var shown = [];
      for (k = 0; k < N; k++) shown.push(null);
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
    s.alive[x] = false;
    ev(s, { k: "out", s: x });
    var w = winner(s);
    if (w) return end(s, w);
    s.queue = [x];
    s.afterLast = "night";
    return go(s, "last");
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

  /* day d starts with the first seat alive at or after seat (d - 1) mod 6, then goes round */
  function speakOrder(s) {
    var start = (s.day - 1) % N, a = [];
    for (var k = 0; k < N; k++) { var x = (start + k) % N; if (s.alive[x]) a.push(x); }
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

  var API = { N: N, MAX_DAYS: MAX_DAYS, BOARD: BOARD, newGame: newGame, next: next, act: act, view: view,
    winner: winner, alive: alive, rng: rng };
  root.WW = API;
})(this);
