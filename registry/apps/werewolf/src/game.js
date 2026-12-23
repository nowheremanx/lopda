/* 狼人杀 / Werewolf: the screens. MIT.
 *
 * Trial 0.1.0: watch only. Six AI seats play the six-seat board (src/rules.js) and the watcher sees every card, every
 * night move and every seat's thought. src/agents.js asks the models; a turn a model could not play is played by a rule
 * bot (src/bots.js) and marked. The game is saved after every step (PAD.save "game"), so HOME or a locked phone only
 * pauses it. Costs: about 25 to 60 calls a game (docs/design/werewolf.md).
 */
(function () {
  "use strict";
  var LANG = PAD.lang === "en" ? "en" : "zh", T = WW_TEXT[LANG];
  var TONES = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  var NAMES = { zh: ["阿青", "老周", "小满", "大川", "米粒", "石头", "阿树", "小雪", "老马", "七七", "大鹏", "豆豆", "春生", "木兰", "铁柱", "冬瓜"],
    en: ["Ash", "Bo", "Cleo", "Dov", "Eli", "Fen", "Gus", "Hana", "Ivo", "Jun", "Kit", "Lux"] };
  var G = null, saved = null, running = false, live = null, lines = [], pick = "", showThink = true, thinking = {}, aiState = "none";
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function screen(id) { ["menu", "rulesPage", "table"].forEach(function (k) { $(k).hidden = k !== id; }); }
  function store() { if (G) { try { PAD.save("game", G); } catch (e) {} } }

  function newGame() {
    var seed = (Math.random() * 2147483647) | 0, pool = NAMES[LANG].slice(), names = [];
    /* no two names at a table share a letter: 大鹏 and 大川 side by side are easy to mix up, for a model as for a person */
    while (names.length < 6 && pool.length) {
      var n = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      if (LANG === "en" || !names.some(function (m) { return m.split("").some(function (c) { return n.indexOf(c) >= 0; }); })) names.push(n);
    }
    var ids = lines.map(function (l) { return l.id; });
    return { v: 1, lang: LANG, game: "ww" + Date.now().toString(36), w: WW.newGame({ seed: seed }), names: names,
      faces: names.map(function () { return (Math.random() * 1e9) | 0; }), mem: {}, minds: [], tok: [0, 0, 0, 0, 0, 0],
      line: pick === "mix" ? names.map(function (n, k) { return ids.length ? ids[k % ids.length] : ""; }) : names.map(function () { return pick; }) };
  }
  function seatName(i) { return fmt(T.seat, { n: i + 1, name: G.names[i] }); }
  function env() {
    return { lang: LANG, game: G.game,
      line: function (i) { return G.line[i] || undefined; },
      spend: function (i, u) { G.tok[i] += (u["in"] || 0) + (u.out || 0); },
      think: function (i, on) { if (on) thinking[i] = 1; else delete thinking[i]; drawSeats(); drawHint(); },
      retry: function (i, t) { $("hint").textContent = fmt(T.retry, { name: seatName(i), n: t.n, of: t.of }); } };
  }

  /* ---------- the loop: ask, act, save, draw ---------- */
  function run() {
    if (running || !G || G.w.winner) return;
    running = true; drawBar();
    step();
  }
  function step() {
    if (!running) return;
    var d = WW.next(G.w);
    if (!d) { finish(); return; }
    live = WWAI.decide(G, d, env());
    live.then(function (a) {
      live = null;
      if (!running) return;
      var err = WW.act(G.w, a);
      if (err) throw new Error("illegal " + d.kind + ": " + err);
      store(); drawSeats(); drawLog(); drawBar();
      return wait(d.kind === "speak" || d.kind === "last" ? 700 : 350).then(step);
    }).then(null, function (e) {
      live = null; thinking = {};
      if (e && e.code === "stopped") { running = false; drawBar(); drawSeats(); drawHint(); return; }
      running = false; drawBar(); $("hint").textContent = String((e && e.message) || e);
    });
  }
  function pause() {
    running = false;
    if (live && live.stop) live.stop();
    thinking = {}; drawBar(); drawSeats(); drawHint();
  }
  function finish() {
    running = false; store(); drawSeats(); drawLog(); drawBar();
    if (PAD.ai && PAD.ai.endGame) {
      try { PAD.ai.endGame(G.game); } catch (e) {}
      if (PAD.ai.usage) PAD.ai.usage(G.game).then(function (u) {
        $("used").textContent = fmt(T.used, { calls: u.calls, tok: (u["in"] || 0) + (u.out || 0) });
      }, function () {});
    }
  }

  /* ---------- drawing ---------- */
  function avatar(seed, out) {
    var c = document.createElement("canvas"); c.width = c.height = 16;
    var x = c.getContext("2d"), im = x.createImageData(16, 16), g = WW_FACE(seed);
    for (var k = 0; k < g.length; k++) {
      var t = g[k]; if (t < 0) continue;
      if (out && t < 2) t = 2;
      var o = k * 4; im.data[o] = TONES[t][0]; im.data[o + 1] = TONES[t][1]; im.data[o + 2] = TONES[t][2]; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    c.className = "face";
    return c;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function dots() { var s = el("span", "dots"); for (var k = 0; k < 3; k++) s.appendChild(el("span", "", ".")); return s; }
  function drawSeats() {
    var box = $("seats"); box.textContent = "";
    if (!G) return;
    G.names.forEach(function (n, i) {
      var dead = !G.w.alive[i], s = el("div", "seat" + (dead ? " out" : "") + (thinking[i] ? " talk" : ""));
      s.appendChild(avatar(G.faces[i], dead));
      s.appendChild(el("b", "", (i + 1) + " " + n));
      s.appendChild(el("span", "mark" + (G.w.roles[i] === "wolf" ? " wolf" : ""), T.role[G.w.roles[i]]));
      if (thinking[i]) s.appendChild(dots());
      box.appendChild(s);
    });
  }
  function drawBar() {
    if (!G) return;
    var w = G.w;
    $("tag").textContent = w.winner ? T.win[w.winner] : fmt(w.phase === "night" ? T.night : T.day, { d: w.day });
    $("run").textContent = w.winner ? T.newGame : running ? T.pause : T.go;
    $("thinkBtn").textContent = T.think + " " + (showThink ? T.on : T.off);
    drawHint();
  }
  function drawHint() {
    if (!G) return;
    var who = Object.keys(thinking);
    $("hint").textContent = G.w.winner ? "" : who.length ? fmt(T.thinking, { name: who.map(function (k) { return seatName(+k); }).join(" ") }) : running ? "" : T.paused;
    if (G.w.winner) {
      var r = WWAI.readRate(G.w);
      $("result").textContent = T.win[G.w.winner] + " " + (r.votes ? fmt(T.read, { pct: Math.round(100 * r.rate), hit: r.hit, all: r.votes }) : "");
    } else $("result").textContent = "";
  }
  function who(i) { return seatName(i) + "（" + T.roleName[G.w.roles[i]] + "）"; }
  function sysLine(text, cls) { var p = el("p", "sys" + (cls ? " " + cls : ""), text); return p; }
  function bubble(i, head, text) {
    var m = el("div", "msg"), b = el("div", "bub");
    m.appendChild(avatar(G.faces[i], !G.w.alive[i]));
    b.appendChild(el("small", "hd", head));
    b.appendChild(el("span", "", text));
    m.appendChild(b);
    return { row: m, bub: b };
  }
  /* the thoughts behind an event; prefix names the seat where several seats acted (votes, the night) */
  function addMinds(b, ms, prefix) {
    ms.forEach(function (m) {
      var by = prefix ? seatName(m.s) + (LANG === "en" ? ": " : "：") : "";
      if (m.via !== "ai") { b.appendChild(el("small", "why", by + fmt(T.bot, { why: T.why[m.why] || m.why || "" }))); return; }
      if (showThink && m.think) b.appendChild(el("small", "why", by + m.think));
    });
  }
  function claimText(c) {
    return T.claimSeer + c.results.map(function (r) { return fmt(r.wolf ? T.claimWolf : T.claimGood, { n: r.s + 1 }); }).join(LANG === "en" ? ", " : "，");
  }
  function drawLog() {
    var log = $("log"); log.textContent = "";
    if (!G) return;
    var ev = G.w.events, carry = [], byAt = {};
    G.minds.forEach(function (m) { (byAt[m.at] = byAt[m.at] || []).push(m); });
    var lastHead = "";
    ev.forEach(function (e, k) {
      var ms = carry.concat(byAt[k] || []), node = null, b = null;
      carry = [];
      var head = fmt(e.ph === "night" ? T.night : T.day, { d: e.d });
      if (e.k !== "role" && e.k !== "mates" && e.k !== "victim" && head !== lastHead) { log.appendChild(el("h3", "", head)); lastHead = head; }
      if (e.k === "role" || e.k === "mates" || e.k === "victim") { carry = ms; return; }
      if (e.k === "knife") node = sysLine(fmt(T.knife, { who: who(e.s) }), "night");
      else if (e.k === "witch") node = sysLine(e.save ? fmt(T.saved, { who: who(e.saved != null ? e.saved : G.w.events.filter(function (x) { return x.k === "knife" && x.d === e.d; })[0].s) })
        : e.poison != null ? fmt(T.poison, { who: who(e.poison) }) : T.noPotion, "night");
      else if (e.k === "check") node = sysLine(fmt(T.check, { who: who(e.s), res: e.wolf ? T.isWolf : T.isGood }), "night");
      else if (e.k === "dawn") node = sysLine(e.dead.length ? fmt(T.dawnDead, { who: e.dead.map(who).join("、") }) : T.dawnNone);
      else if (e.k === "speak" || e.k === "pk" || e.k === "last") {
        var bb = bubble(e.s, who(e.s) + (e.k === "last" ? " · " + T.lastW : e.k === "pk" ? " · " + T.pkW : ""), e.text);
        if (e.claim) bb.bub.appendChild(el("small", "why claim", claimText(e.claim)));
        node = bb.row; b = bb.bub;
      } else if (e.k === "votes") {
        node = el("div", "votes");
        node.appendChild(el("p", "sys", (e.pk ? T.runoff : T.votes) + (e.voters || []).map(function (x) {
          return (x + 1) + "→" + (e.votes[x] === null ? T.abst : e.votes[x] + 1);
        }).join("  ")));
        b = node;
      } else if (e.k === "tie") node = sysLine(fmt(T.tie, { who: e.seats.map(seatName).join("、") }));
      else if (e.k === "out") node = sysLine(fmt(T.out, { who: who(e.s) }));
      else if (e.k === "nobody") node = sysLine(T.nobody);
      else if (e.k === "end") node = sysLine(T.win[e.winner], "end");
      if (!node) { carry = ms; return; }
      if (ms.length) {
        var box = b || el("div", "minds");
        addMinds(box, ms, e.k !== "speak" && e.k !== "pk" && e.k !== "last");
        if (!b) node = (function (n) { var w = el("div"); w.appendChild(n); w.appendChild(box); return w; })(node);
      }
      log.appendChild(node);
    });
    log.scrollTop = log.scrollHeight;
  }

  /* ---------- menu ---------- */
  function refresh() {
    $("resume").hidden = !saved;
    LoAgents.status().then(function (s) {
      aiState = s.state;
      $("aiNote").textContent = s.state === "none" ? T.noAi : s.state === "ready" ? T.cost : fmt(T.notReady, { why: T.why[s.state] || s.state });
      $("toSettings").hidden = !(PAD.ai && typeof PAD.ai.openSettings === "function" && s.state !== "ready" && s.state !== "none");
      if (s.state === "ready" && PAD.ai && PAD.ai.lines) PAD.ai.lines().then(function (ls) { lines = ls || []; drawLines(); }, function () { lines = []; drawLines(); });
      else { lines = []; drawLines(); }
    });
  }
  function drawLines() {
    var sel = $("lineSel"); sel.textContent = "";
    var opts = [["", T.lineDef]].concat(lines.map(function (l) { return [l.id, l.name + (l.model ? " · " + l.model : "")]; }));
    if (lines.length > 1) opts.push(["mix", T.lineMix]);
    opts.forEach(function (o) { var x = el("option", "", o[1]); x.value = o[0]; sel.appendChild(x); });
    if (!opts.some(function (o) { return o[0] === pick; })) pick = "";
    sel.value = pick;
    $("linePick").hidden = lines.length < 2;
  }
  function openTable() { screen("table"); drawSeats(); drawLog(); drawBar(); }
  function start(g) { G = g; saved = null; thinking = {}; openTable(); store(); run(); }
  function toMenu() { pause(); if (G && !G.w.winner) saved = G; screen("menu"); refresh(); }

  /* ---------- wiring ---------- */
  $("titleH").textContent = T.title; $("sub").textContent = T.sub; $("watch").textContent = T.watch; $("resume").textContent = T.resume;
  $("rulesBtn").textContent = T.rules; $("rulesH").textContent = T.rules; $("rulesP").textContent = T.rulesText; $("rulesBack").textContent = T.back;
  $("lineLabel").textContent = T.line; $("toSettings").textContent = T.toSettings; $("menuBtn").textContent = T.menu;
  $("watch").addEventListener("click", function () { PAD.sfx("tap"); start(newGame()); });
  $("resume").addEventListener("click", function () { PAD.sfx("tap"); if (saved) start(saved); });
  $("rulesBtn").addEventListener("click", function () { screen("rulesPage"); });
  $("rulesBack").addEventListener("click", function () { screen("menu"); });
  $("toSettings").addEventListener("click", function () { if (PAD.ai && PAD.ai.openSettings) PAD.ai.openSettings(); });
  $("lineSel").addEventListener("change", function () { pick = $("lineSel").value; });
  $("run").addEventListener("click", function () {
    PAD.sfx("tap");
    if (G && G.w.winner) { start(newGame()); return; }
    if (running) pause(); else run();
  });
  $("thinkBtn").addEventListener("click", function () { showThink = !showThink; drawBar(); drawLog(); });
  $("menuBtn").addEventListener("click", toMenu);
  document.addEventListener("visibilitychange", function () { if (document.hidden && running) pause(); });
  PAD.on("back", function () {
    if (!$("table").hidden) toMenu();
    else if (!$("rulesPage").hidden) screen("menu");
    else PAD.exit();
  });
  PAD.load("game").then(function (g) {
    if (g && g.v === 1 && g.lang === LANG && g.w && !g.w.winner) saved = g;
    refresh();
  }, function () { refresh(); });
  screen("menu");
})();
