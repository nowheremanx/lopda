/* 狼人杀 / Werewolf: rule bots for the balance runs and, later, a seat's fallback when a model's move fails. MIT.
 *
 * A bot decides from WW.view(s, seat) only, never from the hidden roles, with one exception that the runs need:
 * when two players both claim the seer, p.read is the chance that a good bot believes the true one (how well the
 * good side reads a fake claim), and that coin is the only place a bot looks at a role (read null: a fair coin, no
 * look, which is how the app's fallback plays). mem is one object per game.
 *
 * p: seerReveal (the day the seer claims; Infinity never), fakeClaim (chance a wolf counter-claims the seer),
 * read (see above), save1 (chance the witch saves the first night's victim), poison (chance she poisons a wolf she
 * believes in), sense (with no claim to go by, the chance that the talk points the good side at a wolf: one target
 * a vote that the good bots share, a wolf with this chance and a good player otherwise; null votes at random),
 * follow (the chance a good bot votes with that shared target rather than at random).
 */
(function (root) {
  "use strict";
  var WW = root.WW;
  var DEFAULTS = { seerReveal: 1, fakeClaim: 0, read: 0.5, save1: 1, poison: 1, sense: null, follow: 1 };

  function know(s, seat) {
    var k = { seat: seat, role: null, mates: [], checks: [], claims: {}, order: [], victim: null, open: [] };
    WW.view(s, seat).forEach(function (e) {
      if (e.k === "role" && e.s === seat) k.role = e.role;
      else if (e.k === "mates") k.mates = e.seats;
      else if (e.k === "check") k.checks.push({ s: e.s, wolf: e.wolf });
      else if (e.k === "victim") k.victim = e.s;
      else if (e.k === "flip") k.open.push(e.s); /* the idiot, his card open: good for certain */
      else if (e.claim && e.claim.role === "seer") {
        if (!k.claims[e.s]) k.order.push(e.s);
        k.claims[e.s] = e.claim.results || [];
      }
    });
    return k;
  }
  function pick(rng, a) { return a.length ? a[Math.floor(rng() * a.length)] : null; }
  function others(s, seat) { return WW.alive(s).filter(function (x) { return x !== seat; }); }

  /* which seer claim a good bot believes: the only one, or one of two by p.read, decided once a game */
  function trusted(s, k, p, rng, mem) {
    var cl = k.order.filter(function (x) { return x !== k.seat; });
    if (k.role === "seer") return null;
    if (!cl.length) return null;
    if (cl.length === 1) return cl[0];
    var key = k.seat + ":" + cl.join(",");
    if (!(key in mem.trust)) {
      if (p.read == null) mem.trust[key] = pick(rng, cl);
      else {
        var real = cl.filter(function (x) { return s.roles[x] === "seer"; })[0];
        var fake = cl.filter(function (x) { return x !== real; });
        mem.trust[key] = real != null && rng() < p.read ? real : pick(rng, real != null ? fake : cl);
      }
    }
    return mem.trust[key];
  }

  /* who a good bot wants out, most wanted first */
  function suspects(s, k, p, rng, mem) {
    var live = others(s, k.seat), wolves = [], cleared = {};
    k.open.forEach(function (x) { cleared[x] = 1; });
    if (k.role === "seer") {
      k.checks.forEach(function (c) { if (c.wolf) wolves.push(c.s); else cleared[c.s] = 1; });
      k.order.forEach(function (x) { if (x !== k.seat) wolves.push(x); }); /* anyone else claiming the seer lies */
    } else {
      var t = trusted(s, k, p, rng, mem);
      if (t != null) {
        cleared[t] = 1;
        k.claims[t].forEach(function (c) { if (c.wolf) wolves.push(c.s); else cleared[c.s] = 1; });
        k.order.forEach(function (x) { if (x !== t && x !== k.seat) wolves.push(x); });
      }
    }
    var first = wolves.filter(function (x) { return live.indexOf(x) >= 0 && k.open.indexOf(x) < 0; });
    var rest = live.filter(function (x) { return first.indexOf(x) < 0 && !cleared[x]; });
    var last = live.filter(function (x) { return first.indexOf(x) < 0 && rest.indexOf(x) < 0; });
    return { first: first, rest: rest, last: last };
  }

  function wolfTarget(s, k, options, rng, mem, tag) {
    if (mem.wolf[tag] != null && options.indexOf(mem.wolf[tag]) >= 0) return mem.wolf[tag];
    var seers = k.order.filter(function (x) { return options.indexOf(x) >= 0 && k.mates.indexOf(x) < 0; });
    var named = [];
    if (mem.fakeResults) mem.fakeResults.forEach(function (c) { if (c.wolf && options.indexOf(c.s) >= 0) named.push(c.s); });
    /* the idiot with no vote left is the last god to spend a night on */
    var hidden = options.filter(function (x) { return k.open.indexOf(x) < 0; });
    var t = seers.length ? seers[0] : (named.length ? named[0] : pick(rng, hidden.length ? hidden : options));
    mem.wolf[tag] = t;
    return t;
  }

  /* the target the day's talk settles on for the good side, once a vote; p.sense is a stand-in for how well the
     players read each other, so it looks at the roles (the runs need a knob, a real seat never does this) */
  function consensus(s, d, rng, p, mem) {
    if (p.sense == null) return null;
    var tag = (d.pk ? "pk" : "v") + s.day;
    if (!(tag in mem.cons)) {
      var w = d.options.filter(function (x) { return s.roles[x] === "wolf"; });
      var g = d.options.filter(function (x) { return s.roles[x] !== "wolf"; });
      mem.cons[tag] = w.length && (rng() < p.sense || !g.length) ? pick(rng, w) : pick(rng, g);
    }
    return mem.cons[tag];
  }

  function claimFor(s, k, p, rng, mem) {
    if (k.role === "seer" && (s.day >= p.seerReveal || mem.dying)) {
      return { role: "seer", results: k.checks.slice() };
    }
    if (k.role === "wolf" && mem.faker === k.seat) {
      if (mem.fakeDay !== s.day) {
        mem.fakeDay = s.day;
        var named = mem.fakeResults.map(function (c) { return c.s; });
        var real = k.order.filter(function (x) { return x !== k.seat && k.mates.indexOf(x) < 0 && named.indexOf(x) < 0 && s.alive[x]; });
        var good = others(s, k.seat).filter(function (x) { return k.mates.indexOf(x) < 0 && named.indexOf(x) < 0; });
        var t = real.length ? real[0] : pick(rng, good);
        if (t != null) mem.fakeResults.push({ s: t, wolf: true });
      }
      return { role: "seer", results: mem.fakeResults.slice() };
    }
    return null;
  }

  function decide(s, d, rng, p, mem) {
    p = p || DEFAULTS;
    if (mem.faker === undefined) {
      var w = s.roles.map(function (r, i) { return r === "wolf" ? i : -1; }).filter(function (i) { return i >= 0; });
      mem.faker = rng() < p.fakeClaim ? w[0] : null;
      mem.fakeResults = [];
      mem.trust = {};
      mem.wolf = {};
      mem.cons = {};
    }
    var k;
    if (d.kind === "wolf") {
      k = know(s, d.seats[0]);
      /* a bot never attacks its own (tools/werewolf-sim.mjs --plans tries what that is worth) */
      return { target: wolfTarget(s, k, d.options.filter(function (x) { return d.own.indexOf(x) < 0; }), rng, mem, "n" + s.day) };
    }
    if (d.kind === "witch") {
      k = know(s, d.seat);
      if (d.canSave && (s.day === 1 ? rng() < p.save1 : false)) return { save: true };
      if (d.canPoison && s.day > 1 && rng() < p.poison) {
        var sus = suspects(s, k, p, rng, mem).first.filter(function (x) { return d.options.indexOf(x) >= 0; });
        if (sus.length) return { poison: sus[0] };
      }
      return {};
    }
    if (d.kind === "seer") {
      k = know(s, d.seat);
      var done = k.checks.map(function (c) { return c.s; });
      var fresh = d.options.filter(function (x) { return done.indexOf(x) < 0; });
      return { target: pick(rng, fresh.length ? fresh : d.options) };
    }
    if (d.kind === "speak" || d.kind === "last") {
      k = know(s, d.seat);
      mem.dying = d.kind === "last";
      var c = claimFor(s, k, p, rng, mem);
      mem.dying = false;
      return c ? { text: "", claim: c } : { text: "" };
    }
    if (d.kind === "shot") {
      /* the hunter takes the player he most wants out; with nobody to go by, the day's talk (p.sense) or nobody */
      k = know(s, d.seat);
      var su = suspects(s, k, p, rng, mem), f = su.first.filter(function (x) { return d.options.indexOf(x) >= 0; });
      if (f.length) return { target: f[0] };
      var cs = consensus(s, { pk: false, options: d.options }, rng, p, mem);
      if (cs != null && d.options.indexOf(cs) >= 0 && rng() < p.follow) return { target: cs };
      return { target: rng() < 0.5 ? pick(rng, su.rest.filter(function (x) { return d.options.indexOf(x) >= 0; })) : null };
    }
    if (d.kind === "vote") {
      var votes = [];
      for (var i = 0; i < WW.count(s); i++) votes.push(null);
      d.seats.forEach(function (x) {
        var kk = know(s, x), opts = d.options.filter(function (o) { return o !== x; });
        if (!opts.length) return;
        if (kk.role === "wolf") {
          var good = opts.filter(function (o) { return kk.mates.indexOf(o) < 0; });
          votes[x] = good.length ? wolfTarget(s, kk, good, rng, mem, (d.pk ? "pk" : "v") + s.day) : null;
          return;
        }
        var sus = suspects(s, kk, p, rng, mem);
        var f = sus.first.filter(function (o) { return opts.indexOf(o) >= 0; });
        var r = sus.rest.filter(function (o) { return opts.indexOf(o) >= 0; });
        if (f.length) { votes[x] = f[0]; return; }
        var c = consensus(s, d, rng, p, mem);
        if (c != null && c !== x && opts.indexOf(c) >= 0 && sus.last.indexOf(c) < 0 && rng() < p.follow) { votes[x] = c; return; }
        votes[x] = r.length ? pick(rng, r) : pick(rng, opts);
      });
      return { votes: votes };
    }
    return {};
  }

  root.WWBots = { DEFAULTS: DEFAULTS, decide: decide, know: know };
})(this);
