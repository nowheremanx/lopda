/* 狼人杀 / Werewolf: the screens. MIT.
 *
 * Two ways to play: "play", where you hold one seat dealt at random and five AI hold the rest, and "watch", six AI with
 * every card shown. The engine (src/rules.js) decides everything; src/agents.js asks the models and, for your seat,
 * this file's own panel. While you play you see only what your role may know: your own night, public events, nobody's
 * role or thought; at night no seat is shown thinking, and a night with a dead god lasts about as long as one without.
 * Once you are out, or the game is over, every card, night move and thought is shown. The game is saved after every
 * step and every answer (PAD.save "game"), so HOME or a locked phone only pauses it. Costs: docs/design/werewolf.md.
 */
(function () {
  "use strict";
  var LANG = PAD.lang === "en" ? "en" : "zh", T = WW_TEXT[LANG], L = WWAI.LIM[LANG];
  var TONES = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  /* no name with a number in it: a model took 七七 for seat 7 (the owner, 2026-12-30) */
  var NAMES = { zh: ["阿青", "老周", "小满", "大川", "米粒", "石头", "阿树", "小雪", "老马", "芝麻", "大鹏", "豆豆", "春生", "木兰", "铁柱", "冬瓜", "可乐", "花卷", "团子", "阿福"],
    en: ["Ash", "Bo", "Cleo", "Dov", "Eli", "Fen", "Gus", "Hana", "Ivo", "Jun", "Kit", "Lux", "Moe", "Nia", "Otto"] };
  var SEATS = 6, LEVEL = 0, G = null, saved = null, running = false, live = null, lines = [], seated = [], showThink = true, thinking = {}, aiState = "none";
  var asking = null, lastKind = "", posting = null, dropped = null, draftTimer = null; /* the player's open question: {i, kind, ctx, resolve, reject} */
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); };
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var PAGES = ["menu", "linesPage", "seatsPage", "table"];
  function screen(id) {
    PAGES.forEach(function (k) { $(k).hidden = k !== id; });
    if (id !== "table") closeWho();
    sound();
    if (id !== "menu" && cover) { cover.destroy(); cover = null; }
    if (id === "menu") drawCover();
    hold(); menuRows();
  }
  /* HOME wants a hold while a game is on the table, and after it until it is exported, for a finished game is not kept
     (the owner, 2026-12-24); the menu, its pages and a replay lose nothing */
  var held = null;
  function hold() {
    if (typeof PAD.guard !== "function") return;
    var t = $("table").hidden || !G || replaying() ? null : !G.w.winner ? T.holdGame : canExport() && !G.kept ? T.holdEnd : null;
    if (t !== held) { held = t; PAD.guard(t); }
  }
  /* an error anywhere on the page is kept with the game it happened in, for the export (src/trace.js) */
  WWT.on(function (e) {
    if (!G || replaying()) return;
    e.at = G.w.events.length;
    if (!G.errors) G.errors = [];
    if (G.errors.length < 10) { G.errors.push(e); store(); }
  });
  function store() { if (G && G.mode !== "replay") { try { PAD.save("game", G); } catch (e) {} } }

  function newGame(mode) {
    var N = SEATS, seed = (Math.random() * 2147483647) | 0, pool = NAMES[LANG].slice(), names = [];
    /* no two names at a table share a letter: 大鹏 and 大川 side by side are easy to mix up, for a model as for a person */
    while (names.length < N && pool.length) {
      var n = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      if (LANG === "en" || !names.some(function (m) { return m.split("").some(function (c) { return n.indexOf(c) >= 0; }); })) names.push(n);
    }
    var ids = atTable().map(function (l) { return l.id; });
    return { v: 1, lang: LANG, level: LEVEL, mode: mode, me: mode === "play" ? Math.floor(Math.random() * N) : -1,
      game: "ww" + Date.now().toString(36), w: WW.newGame({ seed: seed, seats: N }), names: names,
      faces: names.map(function () { return (Math.random() * 1e9) | 0; }), mem: {}, minds: [], pend: {}, tok: names.map(function () { return 0; }),
      line: names.map(function (n, k) { return ids.length ? ids[k % ids.length] : ""; }) };
  }
  /* the lines that sit at the table, ticked on the lines page and kept in "lines"; until any is ticked, and once every
     ticked one is gone, the player's default line alone, so no second line is ever spent unasked */
  function atTable() {
    var on = lines.filter(function (l) { return seated.indexOf(l.id) >= 0; });
    return on.length ? on : lines.filter(function (l) { return l.def; }).concat(lines).slice(0, 1);
  }
  /* several models at one table: each talks under its own model's name, where the cards are open anyway */
  function mixedTable() {
    var seen = {}, n = 0;
    G.names.forEach(function (x, i) { var m = i === G.me ? "" : modelOf(i); if (m && !seen[m]) { seen[m] = 1; n++; } });
    return n > 1;
  }
  function playing() { return G && G.mode === "play"; }
  function replaying() { return !!(G && G.mode === "replay"); }
  /* what your screen may show is the referee's word (src/referee.js table()): everything when watching, when the game is over
     or when you are out with nothing left to say (the owner, 2026-12-23) */
  function eye() { return WWRef.table(G.w, playing() ? G.me : null); }
  function reveal() { return eye().open; }
  function seatName(i) { return fmt(T.seat, { n: i + 1, name: G.names[i] }) + (i === G.me ? T.youMark : ""); }
  function env() {
    return { lang: LANG, game: G.game,
      line: function (i) { return G.line[i] || undefined; },
      spend: function (i, u) { G.tok[i] += (u["in"] || 0) + (u.out || 0); },
      think: function (i, on) { if (on) thinking[i] = 1; else delete thinking[i]; drawSeats(); drawHint(); },
      retry: function (i, t) { if (eye().busy([i])[0] === i) $("hint").textContent = fmt(T.retry, { name: seatName(i), n: t.n, of: t.of }); },
      saved: store, drops: true,
      human: function (i) { return playing() && i === G.me; },
      ask: humanAsk };
  }
  /* the night's music: on from dusk to dawn while the game runs on the table, the same whatever happens in the dark */
  function sound() {
    var on = replaying() ? RP && !RP.paused : running;
    WWS.night(!!(G && on && !G.w.winner && G.w.phase === "night" && !$("table").hidden));
  }
  /* the effects, only on what the whole table sees in the events one step added */
  function effects(from, wasNight) {
    var evs = G.w.events, i, e;
    if (!wasNight && G.w.phase === "night" && !G.w.winner) WWS.play("night");
    for (i = from; i < evs.length; i++) {
      e = evs[i];
      if (e.to) continue;
      if (e.k === "dawn") { WWS.play("dawn"); if (e.dead.length) WWS.play("death", 1.0); }
      else if (e.k === "out" || (e.k === "shot" && e.t !== null)) WWS.play("death");
      else if (e.k === "flip" || e.k === "end") WWS.play("reveal", 0.6);
    }
  }

  /* ---------- time to read ----------
     A fast model talked faster than the owner could read (2026-12-24). What the table just heard stays the newest thing
     on it for as long as it takes to read; the next seat thinks meanwhile, so the wait is only what is left of it. A tap
     on the log ends it. Only what your own seat hears counts, or the pause would tell of the rest. */
  var reading = null, readBy = 0, turnNo = 0; /* readBy: when the time to read is up, for a game or a replay */
  function readTime(e) {
    if (!eye().hears(e) || (playing() && e.s === G.me && e.k !== "check")) return 0;
    if (e.k === "speak" || e.k === "pk" || e.k === "last") {
      var n = (e.text || "").length, at = G.w.events.indexOf(e);
      if (showThink && reveal()) G.minds.forEach(function (m) { if (m.at === at && m.think) n += m.think.length * 0.6; });
      return Math.min(14000, 900 + n * (LANG === "en" ? 45 : 150));
    }
    if (e.k === "votes") return 1200 + 200 * (e.voters || []).length;
    return e.k === "dawn" || e.k === "out" || e.k === "flip" || e.k === "shot" || e.k === "check" ? 1500 : 0;
  }
  function startReading(from) {
    var ms = 0, r = { over: false };
    for (var k = from; k < G.w.events.length; k++) ms += readTime(G.w.events[k]);
    r.end = function () { if (r.over) return; r.over = true; if (reading === r) { readBy = 0; readCheck(); } };
    reading = r; readBy = Date.now() + Math.min(ms, 16000);
    if (ms) setTimeout(r.end, Math.min(ms, 16000)); else r.end();
  }
  /* The talk also waits for the reader's own scrolling (the owner, 2026-12-24: "如果玩家还在看，就停止输出，出现一个小箭头……刷到底的时候，event才继续"):
     while the log is not at its end nothing new is put on it, by a game or a replay, and an arrow shows there is more.
     follow: the log is at its end; settle: it has only just got there, a moment for the line that came into view */
  var follow = true, settle = 0, gate = null, logOf = null, logN = 0, logOpen = false;
  function atEnd() { var l = $("log"); return !(l.scrollHeight - l.scrollTop - l.clientHeight > 16); }
  function toEnd() { var l = $("log"); l.scrollTop = l.scrollHeight; }
  function ready() { return follow && !settle && !covered() && (!reading || reading.over); }
  /* the next answer, held until what is on the table has been read */
  function whenRead(a) {
    if (ready()) return a;
    return new Promise(function (res) { gate = function () { res(a); }; drawHint(); });
  }
  function readCheck() {
    if (!ready()) return;
    if (gate) { var g = gate; gate = null; drawHint(); g(); }
    else if (RP && RP.held && !RP.paused && replaying()) replayNext();
  }
  function scrolled() {
    readBack();
    var now = atEnd();
    if (now === follow) return;
    follow = now;
    clearTimeout(settle); settle = 0;
    if (now) settle = setTimeout(function () { settle = 0; readCheck(); }, 1000);
    drawHint();
  }
  /* a tap on the talk, or A: down a page while there is more, then on to the next line */
  function readOn() {
    if (!G || picking) return; /* a tap picks a line now */
    if (!follow) { pageBy(1); return; }
    clearTimeout(settle); settle = 0;
    if (reading) reading.end();
    readCheck();
  }
  function pageBy(n) { var l = $("log"); if (n < 0) hand = Date.now(); l.scrollTop += n * Math.max(60, l.clientHeight - 40); scrolled(); }
  /* Looking back over the talk while a question waits for you (the owner, 2026-12-24: "聊天记录只能看到一两句话……输入框是不是可以
     临时缩小"): scrolling up folds the panel into one bar with its question on it, a tap on the bar opens it again, and the
     talk stays where it was read. Only a hand on the talk folds it, never the log moving by itself (the keyboard, a new line).
     Folding answers nothing and touches nothing in the panel: it is only out of sight. */
  var hand = 0, lastTop = 0, folded = false;
  function readBack() {
    var l = $("log"), up = l.scrollTop < lastTop;
    lastTop = l.scrollTop;
    if (up && asking && !folded && Date.now() - hand < 800 && l.scrollHeight - l.scrollTop - l.clientHeight > 24 &&
      $("table").getAttribute("data-typing") !== "1") fold(true);
  }
  function fold(on) {
    if (on === folded) return;
    folded = on;
    $("act").className = on ? "fold" : "";
    if (!on && follow) toEnd(); else follow = atEnd(); /* folding, the reader has just left the end; the talk grew, so it may be in view */
    lastTop = $("log").scrollTop;
    $("more").hidden = follow;
  }

  /* ---------- the rules, over whatever is on the screen ----------
     From the cover's menu, or from the runtime's ⋯ menu (说明 / Help) at any moment of a game (the owner, 2026-12-26: "右上角要有
     玩法提示，不然每次都要退出来才看得到"). It lies over the table instead of taking its place, so a half-typed speech, an open question,
     the place in the talk and the night's music are all as they were left. The game waits under it: an answer already asked for is kept
     until the page closes, and no further seat is asked. Then the line that was being read gets the rest of its time. */
  var helpOpen = false, readLeft = 0, back = null;
  /* the rules, or one player's page (below): the game waits under either */
  function covered() { return helpOpen || whoAt !== null; }
  function layOver() {
    var say = $("say");
    if (!covered()) readLeft = Math.max(0, readBy - Date.now());
    if (say && say.blur) say.blur(); /* the phone's keyboard goes */
  }
  function liftOff() {
    if (covered()) return;
    if (follow && !$("table").hidden) { clearTimeout(settle); settle = setTimeout(function () { settle = 0; readCheck(); }, Math.max(1200, readLeft)); }
    if (back) { var b = back; back = null; b(); }
  }
  function openHelp() {
    if (helpOpen) return;
    var n = !$("table").hidden && G ? G.names.length : 0;
    layOver(); helpOpen = true;
    /* at a table only its own rules; twelve seats play by the nine seats' rules and a little more */
    $("rulesP").textContent = (n === 6 ? [T.rulesText] : n === 9 ? [T.rulesText9] : n === 12 ? [T.rulesText12, T.rulesText9] : [T.rulesText, T.rulesText9, T.rulesText12])
      .map(function (t) { return t.replace(/。(?=.)/g, "。\n· ").replace(/\. (?=[A-Z])/g, ".\n· "); }).concat(T.whoTip).join("\n\n"); /* a sentence a line: in a game one looks a thing up */
    $("rulesPage").hidden = false; $("rulesBox").scrollTop = 0;
    PAGES.forEach(function (k) { $(k).inert = true; }); /* Tab and Enter must not reach a vote under the page */
  }
  function closeHelp() {
    if (!helpOpen) return;
    helpOpen = false;
    $("rulesPage").hidden = true;
    PAGES.forEach(function (k) { $(k).inert = false; });
    liftOff();
  }
  /* nothing new is asked for while the page is open */
  function whenBack() { return covered() ? new Promise(function (res) { back = res; }) : Promise.resolve(); }

  /* ---------- one player's page ----------
     A tap on a face, at the top or in the talk (the owner, 2026-12-26: "点头像可以审视所有event，然后方便做标记"): what that player said, how they
     voted and who voted for them, how they went, by the referee's word (WWRef.table().record), so it shows nothing the talk does not. The
     seats stay in sight above it: a tap on another face goes on to that player, on the same face closes. It lies over the talk and the
     question as the rules do, and asks no AI.
     The marks are the player's own guesses, G.marks {seat: mark}: kept with the game, in no prompt and in no export. A card the game
     shows takes the mark's place. */
  var whoAt = null, whoLast = null, UNDER = ["bar", "logBox", "foot"];
  function openWho(i) {
    if (!G || picking || helpOpen || $("table").hidden) return;
    if (i === whoAt) { closeWho(); return; }
    layOver();
    whoAt = whoLast = i;
    UNDER.forEach(function (k) { $(k).inert = true; });
    $("whoPage").hidden = false;
    drawSeats(); drawWho(); placeWho();
    $("whoLog").scrollTop = $("whoLog").scrollHeight; /* the latest in view, as in the talk */
  }
  function closeWho() {
    if (whoAt === null) return;
    whoAt = null;
    UNDER.forEach(function (k) { $(k).inert = false; });
    $("whoPage").hidden = true;
    drawSeats(); liftOff();
  }
  /* its head over the bar, the rest from under the seats down. In a replay the bar is one line of words, too low for a key: there the
     head goes under the seats, which stay where the finger found them */
  function placeWho() {
    var s = $("seats"), foot = s.offsetTop + s.offsetHeight, low = s.offsetTop < 48;
    $("whoPage").className = low ? "low" : "";
    $("whoBar").style.top = (low ? foot : 0) + "px";
    $("whoBar").style.height = (low ? 56 : s.offsetTop) + "px";
    $("whoBox").style.top = foot + (low ? 56 : 0) + "px";
  }
  /* left and right with no page open: whoever was looked at last, or spoke last */
  function whoKey(by) {
    var n = G.names.length, i = whoAt, last = G.w.events.filter(isTalk).pop();
    PAD.sfx("move");
    openWho(i !== null ? (i + by + n) % n : whoLast !== null && whoLast < n ? whoLast : last ? last.s : 0);
  }
  /* a werewolf knows its own, so it guesses at roles; everybody else at sides first */
  function marksFor(i) {
    if (!playing() || eye().card(i)) return [];
    var b = WWRef.board(G.w), gods = ["seer", "witch"].concat(b.hunter ? "hunter" : [], b.idiot ? "idiot" : []);
    return G.w.roles[G.me] === "wolf" ? gods.concat("villager", "odd") : ["wolf", "good", "odd"].concat(gods);
  }
  function markOf(i) { return (G.marks && T.marks[G.marks[i]] && G.marks[i]) || ""; }
  function setMark(i, m) {
    if (!G.marks) G.marks = {};
    if (!m || G.marks[i] === m) delete G.marks[i]; else G.marks[i] = m;
    PAD.sfx("tick"); store(); drawSeats(); drawMarks();
  }
  function drawMarks() {
    var box = $("whoMarks"), i = whoAt, list = marksFor(i);
    box.textContent = ""; box.hidden = !list.length;
    if (!list.length) return;
    box.appendChild(el("p", "", T.whoMarks));
    var row = el("div", "marks");
    list.forEach(function (m) {
      var on = markOf(i) === m, b = el("button", on ? "primary" : "");
      b.type = "button"; b.setAttribute("data-v", "mark-" + m); b.setAttribute("aria-pressed", on ? "true" : "false");
      b.appendChild(el("b", "", T.marks[m][0])); b.appendChild(el("span", "", T.marks[m][1]));
      b.addEventListener("click", function () { setMark(i, m); });
      row.appendChild(b);
    });
    box.appendChild(row);
  }
  function drawWho() {
    if (whoAt === null) return;
    var i = whoAt, t = eye(), rec = t.record(i), log = $("whoLog"), lastHead = "", carry = [], went = null, had = markOf(i);
    $("whoFace").textContent = ""; $("whoFace").appendChild(avatar(G.faces[i], !G.w.alive[i]));
    $("whoH").textContent = who(i);
    log.textContent = "";
    function put(node, h) {
      if (h !== lastHead) { log.appendChild(el("h3", "", h)); lastHead = h; }
      log.appendChild(node);
    }
    G.w.events.forEach(function (e, k) {
      var mine = G.minds.filter(function (m) { return m.at === k && m.s === i; }), ms = carry.concat(t.open ? mine : []), node = null, box = null;
      carry = [];
      mine.forEach(function (m) { if (m.via === "skip" && (t.open || (m.ph !== "night" && m.k !== "shot"))) put(sysLine(fmt(T.sat, { who: seatName(i) })), head(e)); });
      if (rec.indexOf(k) >= 0) {
        if ((e.k === "dawn" && e.dead.indexOf(i) >= 0) || (e.k === "out" && e.s === i) || (e.k === "shot" && e.t === i)) went = head(e);
        if (isTalk(e) && e.s === i) {
          node = box = el("div", "bub");
          if (e.k !== "speak") node.appendChild(el("small", "hd", e.k === "last" ? T.lastW : T.pkW));
          node.appendChild(el("span", "", saidText(e)));
          if (e.claim) node.appendChild(el("small", "why claim", claimText(e.claim)));
        } else if (isTalk(e)) {
          var r = e.claim.results.filter(function (x) { return x.s === i; })[0];
          node = sysLine(fmt(T.whoClaim, { who: who(e.s), n: i + 1, res: r.wolf ? T.isWolf : T.isGood }));
        } else if (e.k === "votes") {
          var by = e.voters.filter(function (x) { return e.votes[x] === i; }), say = [];
          if (e.voters.indexOf(i) >= 0) say.push(e.votes[i] === null ? T.abst : fmt(T.whoVote, { who: who(e.votes[i]) }));
          if (by.length) say.push(fmt(T.whoGot, { n: by.length, by: by.map(function (x) { return x + 1; }).join(" ") }));
          node = sysLine((e.pk ? T.runoff : T.votes) + say.join(" · "), "cast");
        } else node = eventLine(e);
        put(node, head(e));
      } else if (e.k === "victim") { carry = ms; return; } /* the witch's thought belongs to what she did next */
      if (ms.length) {
        var own = box || el("div", "minds");
        addMinds(own, ms, false, e, "");
        if (!box) put(own, head(e));
      }
    });
    if (G.w.winner && G.post) G.post.forEach(function (p) {
      if (p.s !== i) return;
      var b = el("div", "bub"); b.appendChild(el("span", "", p.text));
      if (showThink && p.think) b.appendChild(el("small", "why", p.think));
      put(b, T.postW);
    });
    if (!lastHead) log.appendChild(sysLine(T.whoNone));
    $("whoSt").textContent = (went ? fmt(T.whoOut, { when: went }) : T.whoIn) + (had && t.card(i) ? " · " + fmt(T.whoMine, { x: T.marks[had][1] }) : "");
    drawMarks();
  }

  /* your own act: you are done reading, and see what comes of it */
  function caughtUp() { follow = true; clearTimeout(settle); settle = 0; if (reading) reading.end(); toEnd(); $("more").hidden = true; }

  /* ---------- the loop: ask, act, save, draw ---------- */
  function run() {
    if (running || !G || G.w.winner) return;
    if (dropped) { dropped = null; clearAct(); }
    running = true; turnNo++; drawBar();
    step();
  }
  function step() {
    if (!running) return;
    var d = WW.next(G.w);
    if (!d) { finish(); return; }
    var before = eye(), wasNight = G.w.phase === "night", skip = before.ghosts(d.kind), wasHidden = playing() && !before.open, from = G.w.events.length, mine = turnNo;
    if (d.kind === "vote" && lastKind !== "vote") WWS.play("vote");
    lastKind = d.kind;
    WWT.note("step " + d.kind + (d.seat != null && !(playing() && G.w.phase === "night") ? " seat " + (d.seat + 1) : ""));
    live = WWAI.decide(G, d, env());
    live.then(whenRead).then(function (a) {
      if (mine !== turnNo) return; /* paused, or left, meanwhile: the answers are kept and asked for again */
      live = null;
      var err = WW.act(G.w, a);
      if (err) throw new Error("illegal " + d.kind + ": " + err);
      G.pend = {};
      if (wasNight) sound(); /* day breaks: the music stops before the dawn is heard */
      effects(from, wasNight);
      store(); drawSeats(); drawLog(); drawBar();
      startReading(from);
      if (wasHidden && reveal() && !G.w.winner) $("hint").textContent = T.youOut;
      var pause = d.kind === "speak" || d.kind === "last" ? 700 : 350;
      if (wasNight && eye().dawnWait()) pause += 2500 + Math.floor(Math.random() * 3500);
      if (wasNight && skip && !G.w.winner) for (var k = 0; k < skip; k++) pause += 2500 + Math.floor(Math.random() * 3500);
      return wait(pause).then(whenBack).then(function () { if (mine === turnNo) step(); });
    }).then(null, function (e) {
      if (mine !== turnNo) return;
      var cur = live;
      live = null; thinking = {}; closeAsk();
      if (e && e.code === "stopped") { running = false; drawBar(); drawSeats(); drawHint(); return; }
      /* a seat's line dropped: the game stops and says so; the player picks reconnect or let it sit this turn out */
      if (e && e.code === "drop") {
        if (cur && cur.stop) cur.stop();
        running = false; dropped = { key: e.key, seat: e.seat, why: e.why, night: G.w.phase === "night", hid: eye().secretShot };
        store(); drawBar(); drawSeats(); drawLog(); drawHint(); drawDrop();
        return;
      }
      WWT.error("step", (e && e.message) || e, e && e.stack);
      running = false; drawBar(); $("hint").textContent = String((e && e.message) || e);
    });
  }
  function pause() {
    running = false; turnNo++; reading = null; gate = null;
    if (live && live.stop) live.stop();
    thinking = {}; closeAsk(); drawBar(); drawSeats(); drawHint();
  }
  function finish() {
    running = false; store(); drawSeats(); drawLog(); drawBar();
    afterWords();
    usedLine();
  }

  /* after the game: each AI seat's one line to the table (src/agents.js after()); the result is already on the screen, so
     a slow or failed call only means fewer lines, and the whole wait is cut at a minute and a half */
  function afterWords() {
    if (!G || G.post) return;
    if (!PAD.ai || aiState === "none") { endAi(G); return; }
    var g = G, seats = WWAI.afterSeats(g.w, g.mode === "play" ? g.me : -1);
    var job = WWAI.after(g, env(), seats), timer = setTimeout(function () { if (job.stop) job.stop(); }, 90000);
    posting = job; drawHint();
    job.then(function (lines) {
      clearTimeout(timer); posting = null; endAi(g);
      if (G !== g) return;
      g.post = lines; store(); drawLog(); drawWho(); drawHint(); usedLine();
    });
  }
  function endAi(g) { if (PAD.ai && PAD.ai.endGame) { try { PAD.ai.endGame(g.game); } catch (e) {} } }
  function stopPosting() { if (posting) { var p = posting; posting = null; if (p.stop) p.stop(); } }
  function usedLine() {
    if (!G || !PAD.ai || !PAD.ai.usage) return;
    var g = G;
    PAD.ai.usage(g.game).then(function (u) {
      if (G === g && g.w.winner) { usage = u; footLine(); }
    }, function () {});
  }

  /* ---------- your turns ---------- */
  function humanAsk(i, kind, ctx) {
    var res, rej, p = new Promise(function (a, b) { res = a; rej = b; });
    /* answered once: a second Enter or a late tap on an answered panel must not close the next question */
    var me = { i: i, kind: kind, ctx: ctx, resolve: function (v) { if (asking !== me) return; asking = null; clearAct(); caughtUp(); res(v); }, reject: rej };
    asking = me;
    drawAct(); drawHint();
    PAD.sfx("tick");
    p.stop = function () { var e = new Error("stopped"); e.code = "stopped"; if (asking) { asking = null; clearAct(); } rej(e); };
    return p;
  }
  function closeAsk() { if (asking) { var a = asking; asking = null; var e = new Error("stopped"); e.code = "stopped"; a.reject(e); } clearAct(); }
  function clearAct() {
    $("act").textContent = ""; $("act").setAttribute("data-open", "0"); $("act").className = ""; $("foot").className = "";
    $("table").setAttribute("data-typing", "0"); folded = false;
  }
  function btn(text, v, cls, fn) {
    var b = el("button", cls || "", text);
    b.type = "button"; b.setAttribute("data-v", String(v));
    b.addEventListener("click", function () { PAD.sfx("tap"); fn(); });
    return b;
  }
  function seatRow(opts, fn, extra) {
    var row = el("div", "row");
    if (extra) extra.className = "extra";
    opts.forEach(function (x) { row.appendChild(btn((x + 1) + " " + G.names[x], x, "seatbtn", function () { fn(x); })); });
    if (extra) row.appendChild(extra);
    return row;
  }
  function drawAct() {
    clearAct();
    if (!asking) return;
    /* one panel a question, so a stale button from an answered one is never there to press */
    var box = el("div", "panel");
    $("act").appendChild(box);
    $("act").setAttribute("data-open", "1");
    $("foot").className = "asking";
    var a = asking, c = a.ctx, k = a.kind;
    if (k === "kill") {
      box.appendChild(el("p", "q", c.proposal ? fmt(T.askKillProp, { who: seatName(c.proposal.by), t: seatName(c.proposal.t) }) + (c.proposal.say ? " " + LoAgents.quote(c.proposal.say, 80) : "") : T.askKill));
      if (c.proposal && c.proposal.seer != null) box.appendChild(el("p", "q", fmt(c.proposal.seer === G.me ? T.planMe : T.planSeer, { who: seatName(c.proposal.seer) })));
      var own = c.own || [], sure = null;
      box.appendChild(seatRow(c.options.filter(function (x) { return own.indexOf(x) < 0; }), function (x) { a.resolve({ t: x, say: "" }); }));
      /* their own on a line apart and with a second press: a slip there costs a werewolf */
      var ownQ = el("p", "q", T.askOwn);
      box.appendChild(ownQ);
      box.appendChild(seatRow(c.options.filter(function (x) { return own.indexOf(x) >= 0; }), function (x) {
        if (sure === x) { a.resolve({ t: x, say: "" }); return; }
        sure = x; ownQ.textContent = fmt(T.askOwnSure, { who: seatName(x) });
      }));
    } else if (k === "potions") {
      box.appendChild(el("p", "q", c.victim !== null ? fmt(T.askVictim, { who: seatName(c.victim) }) : T.askNoVictim));
      var row = el("div", "row");
      if (c.canSave) row.appendChild(btn(T.saveBtn, "save", "primary", function () { a.resolve({ save: true, poison: null }); }));
      row.appendChild(btn(T.noneBtn, "none", "", function () { a.resolve({ save: false, poison: null }); }));
      box.appendChild(row);
      if (c.canPoison) {
        box.appendChild(el("p", "q", T.askPoison));
        box.appendChild(seatRow(c.options, function (x) { a.resolve({ save: false, poison: x }); }));
      }
    } else if (k === "check") {
      box.appendChild(el("p", "q", T.askCheck));
      box.appendChild(seatRow(c.options, function (x) { a.resolve({ t: x }); }));
    } else if (k === "speech" || k === "last words") {
      /* an ordinary speech needs no line of its own: the empty box says it is your turn */
      if (k === "last words" || c.pk) box.appendChild(el("p", "q", k === "last words" ? T.askLast : T.askPk));
      var team = k === "speech" && G.w.day === 1 && G.w.roles[G.me] === "wolf" ? WWRef.view(G.w, G.me, k).wolf.claimer : null;
      if (team && !team.done) box.appendChild(el("p", "q", fmt(team.s === G.me ? T.planMe : T.planSeer, { who: seatName(team.s) })));
      var line = el("div", "row sayrow"), inp = el("input"), dkey = G.w.events.length + ":" + k;
      inp.id = "say"; inp.type = "text"; inp.maxLength = c.max || L.say; inp.placeholder = k === "last words" || c.pk ? T.sayHint : T.askSpeak;
      /* what you were typing comes back after a pause or a trip away, in the same question only (the owner, 2026-12-24) */
      if (G.draft && G.draft.key === dkey) inp.value = G.draft.text;
      inp.addEventListener("input", function () {
        G.draft = { key: dkey, text: String(inp.value || "").slice(0, 400) };
        clearTimeout(draftTimer); draftTimer = setTimeout(store, 300);
        keyName(); sayBack();
      });
      /* with the phone's keyboard up there is hardly a line of talk left: the bar and the seats make room (the style sheet) */
      inp.addEventListener("focus", function () { fold(false); $("table").setAttribute("data-typing", "1"); });
      inp.addEventListener("blur", function () { $("table").setAttribute("data-typing", "0"); });
      /* the keyboard, or iOS dictation, may still hold the box: let go of it first and take it off the page a moment later
         (the owner had dictated the speech the error came after, 2026-12-24). Until then the words stay in the draft, so
         a pause in between loses nothing */
      var sent = false, say = function (t) {
        if (sent) return;
        sent = true;
        clearTimeout(draftTimer);
        inp.readOnly = true; if (inp.blur) inp.blur();
        setTimeout(function () { if (asking !== a) return; G.draft = null; a.resolve({ text: t, claim: WWRef.heard(G.w, G.me, t, G.names), against: k === "speech" ? WWRef.charged(G.w, G.me, t, G.names) : null }); }, 60);
      };
      var send = function () {
        var t = String(inp.value || "").replace(/[\r\n]+/g, " ").trim().slice(0, c.max || L.say);
        if (LoAgents.checkLine(t, { max: c.max || L.say })) t = T.pass; else { G.draft = { key: dkey, text: t }; store(); }
        say(t);
      };
      inp.addEventListener("keydown", function (e) { 
        /* Enter that picks a word in a Chinese keyboard is not "send"; Safari sends it with keyCode 229 after the word is in */
        if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) send();
      });
      line.appendChild(inp);
      /* one key: an empty box passes, words are said. Two keys, one of them a row of its own, took the talk's room */
      var key = btn("", "pass", "", send);
      var keyName = function () {
        var full = !!String(inp.value || "").trim();
        key.textContent = full ? T.sayBtn : T.passBtn; key.className = full ? "primary" : ""; key.setAttribute("data-v", full ? "say" : "pass");
      };
      keyName();
      /* a seer claim in your own words is read by code (WWRef.heard), and what it reads is what every seat gets: shown while you type, so that
         a claim it missed can be said another way (the owner's was, 2026-12-24) */
      var note = el("p", "q", ""), sayBack = function () {
        var t = String(inp.value || ""), h = /预言家|查|验|金水|\bseer\b|\bcheck/i.test(t) ? WWRef.heard(G.w, G.me, t, G.names) : null, card = h ? null : WWRef.card(t);
        /* any other card you say you hold goes on the same record, true or not */
        var s = h ? T.heardClaim + claimText(h) : /预言家|\bseer\b/i.test(t) && (!card || card === "seer") ? T.heardNone : card ? T.heardClaim + fmt(T.heardCard, { role: T.roleName[card] }) : "";
        if (note.textContent === s) return;
        note.textContent = s; note.hidden = !s;
        if (follow) toEnd();
      };
      note.hidden = true; box.appendChild(note); sayBack();
      line.appendChild(key);
      box.appendChild(line);
    } else if (k === "shot") {
      box.appendChild(el("p", "q", T.askShot));
      box.appendChild(seatRow(c.options, function (x) { a.resolve({ t: x }); }, btn(T.keepShot, "none", "", function () { a.resolve({ t: null }); })));
    } else if (k === "vote" || k === "runoff vote") {
      box.appendChild(el("p", "q", k === "runoff vote" ? T.askRunoff : T.askVote));
      box.appendChild(seatRow(c.options, function (x) { a.resolve({ t: x }); }, btn(T.abstainBtn, "abstain", "", function () { a.resolve({ t: null }); })));
    }
    /* the bar it folds into; your speech is one row already, so there only the lines above the row go */
    if (k !== "speech" && k !== "last words") {
      var bar = btn("", "unfold", "foldbar", function () { fold(false); });
      bar.appendChild(el("span", "", box.children[0].textContent)); bar.appendChild(el("i"));
      box.appendChild(bar);
    }
    if (follow) toEnd(); /* the panel took its height from the talk */
    lastTop = $("log").scrollTop;
  }

  /* a dropped line: at night the seat is not named unless every card is shown, so a drop never tells a role */
  function dropLine(d) {
    var why = T.why[d.why] || d.why;
    if (d.hid && !reveal()) return fmt(T.dropHid, { why: why });
    return d.night && !reveal() ? fmt(T.dropNight, { why: why }) : fmt(T.dropSeat, { who: seatName(d.seat), why: why });
  }
  function drawDrop() {
    if (!dropped) return;
    clearAct();
    var box = el("div", "panel");
    $("act").appendChild(box); $("act").setAttribute("data-open", "1");
    box.appendChild(el("p", "q", dropLine(dropped) + " " + T.dropAsk));
    var row = el("div", "row");
    row.appendChild(btn(T.reconnect, "reconnect", "primary", function () { dropped = null; clearAct(); run(); }));
    row.appendChild(btn(T.sitOut, "sitout", "", function () {
      if (!G.skip) G.skip = {};
      G.skip[dropped.key] = dropped.why;
      dropped = null; clearAct(); store(); run();
    }));
    box.appendChild(row);
    $("hint").textContent = "";
    if (follow) toEnd();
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
  /* a finger on a face while an AI starts or stops thinking: the faces are drawn anew only once it is up, or the tap is lost */
  var touching = false, stale = false;
  function touchEnd() { touching = false; if (stale) setTimeout(function () { if (stale) drawSeats(); }, 0); }
  function drawSeats() {
    if (touching) { stale = true; return; }
    stale = false;
    var box = $("seats"), f = document.activeElement, at = f && f.parentNode === box ? f.getAttribute("data-seat") : null;
    box.textContent = "";
    if (!G) return;
    var N = G.names.length, size = N > 9 ? "twelve" : N > 6 ? "nine" : "";
    box.className = size; $("table").className = size;
    var t = eye(), busy = t.busy(Object.keys(thinking).map(Number));
    G.names.forEach(function (n, i) {
      var dead = !G.w.alive[i], talk = busy.indexOf(i) >= 0;
      var s = el("button", "seat" + (dead ? " out" : "") + (talk ? " talk" : "") + (i === G.me ? " me" : "") + (i === whoAt ? " look" : "")), guess = playing() && !t.card(i) && markOf(i);
      s.type = "button"; s.setAttribute("data-seat", String(i));
      s.setAttribute("aria-label", fmt(T.whoSee, { who: who(i) }) + (guess ? ", " + fmt(T.whoMine, { x: T.marks[guess][1] }) : ""));
      s.addEventListener("click", function () { touching = false; PAD.sfx("tap"); openWho(i); });
      s.appendChild(avatar(G.faces[i], dead));
      /* twelve sit six to a row: no space after the number, one letter for the role, or a small phone cuts them */
      s.appendChild(el("b", "", (i + 1) + (N > 9 ? "" : " ") + n));
      if (t.card(i)) s.appendChild(el("span", "mark" + (G.w.roles[i] === "wolf" ? " wolf" : ""), (N > 9 && T.role12[G.w.roles[i]]) || T.role[G.w.roles[i]]));
      if (guess) s.appendChild(el("span", "guess", T.marks[guess][0]));
      if (talk) s.appendChild(dots());
      box.appendChild(s);
      if (at === String(i)) s.focus();
    });
  }
  /* what is not pressed every round lies in the runtime's ⋯ menu (PAD.menu, runtime 1.22.20; the owner, 2026-12-26), and the
     sound is its speaker key: the bar keeps the day and 暂停. An older runtime has no PAD.menu, and the bar its four keys. */
  var MENU = typeof PAD.menu === "function", rowsNow = "";
  function menuRows() {
    if (!MENU) return;
    var rows = [{ id: "sound", on: WWS.on() }];
    if (G && !$("table").hidden) {
      if (reveal()) rows.push({ id: "think", text: T.think, on: showThink });
      if (canExport() && !G.w.winner) rows.push({ id: "export", text: T.exportBtn });
      rows.push({ id: "home", text: T.home });
    }
    var s = JSON.stringify(rows);
    if (s !== rowsNow) { rowsNow = s; PAD.menu(rows); }
  }
  function setSound(on) { WWS.set(on); try { PAD.save("sound", { on: WWS.on() }); } catch (e) {} menuRows(); drawBar(); }
  function setThink(on) { showThink = on; drawBar(); drawLog(); drawWho(); }
  function drawBar() {
    hold(); menuRows();
    if (!G) return;
    var w = G.w;
    $("tag").textContent = w.winner ? T.win[w.winner] : fmt(w.phase === "night" ? T.night : T.day, { d: w.day });
    $("run").textContent = w.winner ? T.newGame : running ? T.pause : T.go;
    $("run").hidden = replaying();
    $("exportBtn").hidden = !!picking || !canExport() || (MENU && !G.w.winner); /* over: beside the picture; before, a row in the ⋯ */
    $("shareBtn").hidden = !!picking || !canShare();
    $("pickOk").hidden = $("pickNo").hidden = !picking;
    $("act").hidden = $("result").hidden = !!picking; /* the talk gets their room */
    $("thinkBtn").textContent = T.think + T.gap + (showThink ? T.on : T.off);
    $("thinkBtn").hidden = MENU || !reveal();
    $("soundBtn").textContent = T.sound + T.gap + (WWS.on() ? T.on : T.off);
    sound();
    drawHint();
  }
  function drawHint() {
    if (!G) return;
    var t = eye(), who = t.busy(Object.keys(thinking).map(Number)), h = "";
    if (picking) h = T.pickLine;
    else if (replaying() && RP) h = RP.at < RP.r.events.length ? fmt(T.replayAt, { n: RP.lines, m: RP.total }) : T.replayDone;
    else if (G.w.winner) h = posting ? T.posting : "";
    else if (asking) h = ""; /* the panel says it */
    else if (!follow && running) h = T.readDown;
    else if (gate && !t.dark) h = T.tapNext;
    else if (t.dark) h = running ? T.nightFalls : T.paused;
    else if (who.length) h = fmt(T.thinking, { name: who.map(function (k) { return seatName(k); }).join(" ") });
    else if (!running) h = T.paused;
    $("hint").textContent = h;
    if (G.w.winner) {
      var r = WWAI.readRate(G.w);
      $("result").textContent = T.win[G.w.winner] + " " + (playing() ? fmt(T.youWere, { role: T.roleName[G.w.roles[G.me]] }) + " " : "") +
        (r.votes ? fmt(T.read, { pct: Math.round(100 * r.rate), hit: r.hit, all: r.votes }) : "");
    } else $("result").textContent = "";
    footLine();
    $("more").hidden = follow;
    if (follow) toEnd(); /* a line more or less at the foot moves the log's end */
  }
  function who(i) { return seatName(i) + (eye().card(i) ? fmt(T.inBrackets, { x: T.roleName[G.w.roles[i]] }) : ""); }
  function sysLine(text, cls) { return el("p", "sys" + (cls ? " " + cls : ""), text); }
  function bubble(i, head, text) {
    var m = el("div", "msg" + (i === G.me ? " mine" : "")), b = el("div", "bub");
    var f = avatar(G.faces[i], !G.w.alive[i]);
    f.addEventListener("click", function (e) { if (picking) return; if (e.stopPropagation) e.stopPropagation(); PAD.sfx("tap"); openWho(i); });
    m.appendChild(f);
    b.appendChild(el("small", "hd", head + (i !== G.me && reveal() && mixedTable() ? " · " + modelOf(i) : "")));
    b.appendChild(el("span", "", text));
    m.appendChild(b);
    return { row: m, bub: b };
  }
  /* the thoughts behind an event; prefix names the seat where several seats acted (votes, the night) */
  /* what can be shared as a picture: item(el, {...}) marks it while the log is drawn; it does something only while the
     player picks a line (picking, below) */
  var picking = null, items = [];
  function pickable(node, it) {
    if (!G.w.winner) return;
    it.node = node; it.cls = node.className + (node.className ? " " : "") + "pk"; it.role = G.w.roles[it.s];
    node.className = it.cls;
    items.push(it);
    node.addEventListener("click", function () { if (picking) { PAD.sfx("move"); picking = it.key; markPick(); } });
  }
  function markPick() {
    items.forEach(function (it) { it.node.className = it.cls + (picking === it.key ? " sel" : ""); });
  }
  function picked() { return items.filter(function (it) { return it.key === picking; })[0] || null; }
  function addMinds(b, ms, prefix, e, did) {
    ms.forEach(function (m) {
      var by = prefix ? seatName(m.s) + (LANG === "en" ? ": " : "：") : "";
      if (m.via === "human" || m.via === "kept" || m.via === "skip") return; /* the player's own; a sit-out has its own line */
      if (m.via === "drop") { b.appendChild(el("small", "why", by + fmt(T.dropMind, { why: T.why[m.why] || m.why || "" }))); return; }
      if (m.via !== "ai" && (m.k === "speech" || m.k === "runoff speech" || m.k === "last words") && m.why === "invalid") return; /* the speech itself says so */
      if (m.via !== "ai") { b.appendChild(el("small", "why", by + fmt(T.bot, { why: T.why[m.why] || m.why || "" }))); return; }
      if (m.looks && m.looks.length) b.appendChild(el("small", "why", by + T.looked + m.looks.map(lookedAt).join(LANG === "en" ? "; " : "；")));
      var pt = playsPart(m);
      if (pt) b.appendChild(el("small", "why part", by + pt));
      if (showThink && m.think) {
        var t = el("small", "why", by + m.think);
        b.appendChild(t);
        /* a thought behind a vote or a night's move: the picture says what came of it */
        if (prefix && e) pickable(t, { key: "m" + m.at + ":" + m.s + ":" + m.k, s: m.s, plain: true, label: T.shareDid, think: m.think, when: head(e),
          text: e.k === "votes" ? (e.votes[m.s] == null ? T.abst : fmt(T.didVote, { who: who(e.votes[m.s]) })) : did });
      }
    });
  }
  /* the part a seat started to play with this speech, or gave up: only where it changes, or every line of a villager's would carry it */
  function playsPart(m) {
    if (!m.as || !showThink) return "";
    var was = "good", role = G.w.roles[m.s], now = m.as === role ? "good" : m.as;
    G.minds.some(function (o) { if (o === m) return true; if (o.s === m.s && o.as) was = o.as === role ? "good" : o.as; return false; });
    if (now === was) return "";
    return now === "good" ? T.partOff : fmt(T.partOn, { role: T.roleName[now] }) + (m.story ? (LANG === "en" ? ": " : "：") + m.story : "");
  }
  function head(e) { return fmt(e.ph === "night" ? T.night : T.day, { d: e.d }); }
  /* what a seat looked up before it answered (the AI level) */
  function lookedAt(q) {
    var who = q.s.map(function (x) { return fmt(T.seat, { n: x + 1, name: G.names[x] }); });
    return fmt(T["look_" + q.k], { who: who.join(LANG === "en" ? ", " : "、") });
  }
  /* twelve votes read by who got them, the most first: "3 ← 1 2 4 · 5 ← 6 · 弃票 7 8" */
  function tally(e) {
    var by = {}, abst = [];
    (e.voters || []).forEach(function (x) { var t = e.votes[x]; if (t === null) abst.push(x + 1); else (by[t] = by[t] || []).push(x + 1); });
    var out = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length || a - b; }).map(function (t) { return (+t + 1) + " ← " + by[t].join(" "); });
    if (abst.length) out.push(T.abst + " " + abst.join(" "));
    return out.join(" · ");
  }
  function claimText(c) {
    return T.claimSeer + (c.results.map(function (r) { return fmt(r.wolf ? T.claimWolf : T.claimGood, { n: r.s + 1 }); }).join(LANG === "en" ? ", " : "，") || T.claimNone);
  }
  function isTalk(e) { return e.k === "speak" || e.k === "pk" || e.k === "last"; }
  function saidText(e) { return e.drop === 2 ? T.mutedSay : e.drop ? T.droppedSay : e.text || ""; }
  /* an event that is neither talk nor a vote, in one line, for the talk and for one player's page */
  function eventLine(e) {
    if (e.k === "knife") return sysLine(e.s === null ? T.knifeNone : fmt(T.knife, { who: who(e.s) }) + (e.seer != null ? " " + fmt(T.planSeer, { who: who(e.seer) }) : ""), "night");
    if (e.k === "victim") return sysLine(fmt(T.victimMine, { who: who(e.s) }), "night");
    if (e.k === "witch") return sysLine(e.save ? fmt(T.saved, { who: who(e.saved != null ? e.saved : G.w.events.filter(function (x) { return x.k === "knife" && x.d === e.d; })[0].s) })
      : e.poison != null ? fmt(T.poison, { who: who(e.poison) }) : T.noPotion, "night");
    if (e.k === "check") return sysLine(fmt(T.check, { who: who(e.s), res: e.wolf ? T.isWolf : T.isGood }), "night");
    if (e.k === "dawn") return sysLine(e.dead.length ? fmt(T.dawnDead, { who: e.dead.map(who).join("、") }) : T.dawnNone);
    if (e.k === "tie") return sysLine(fmt(T.tie, { who: e.seats.map(seatName).join("、") }));
    if (e.k === "out") return sysLine(fmt(T.out, { who: who(e.s) }));
    if (e.k === "flip") return sysLine(fmt(T.flip, { who: seatName(e.s) }) + (e.s === G.me ? " " + T.flipMine : ""));
    if (e.k === "nobody") return sysLine(e.tied ? fmt(T.nobodyLeft, { who: e.tied.map(seatName).join("、") }) : T.nobody);
    if (e.k === "shot") return sysLine(e.t === null ? fmt(T.shotKeep, { who: who(e.s) }) : fmt(T.shotHit, { who: who(e.s), t: who(e.t) }));
    if (e.k === "end") return sysLine(T.win[e.winner], "end");
    return null;
  }
  function drawLog() {
    var log = $("log"), was = log.scrollTop;
    log.textContent = ""; items = [];
    if (!G) return;
    var n0 = log.children.length;
    var ev = G.w.events, carry = [], byAt = {}, sees = eye(), all = sees.open, me = G.me;
    if (all) G.minds.forEach(function (m) { (byAt[m.at] = byAt[m.at] || []).push(m); });
    if (playing()) {
      var mates = sees.mates().map(function (k) { return k + 1; });
      log.appendChild(sysLine(fmt(T.yourRole, { role: T.roleName[G.w.roles[me]] }) + (mates.length ? " " + fmt(T.yourMate, { n: mates.join("、") }) : ""), "me"));
    }
    var lastHead = "", sat = {};
    /* a seat that sat a turn out after its line dropped is said at the table, whatever else is hidden (at night with no
       seat named unless every card is shown) */
    G.minds.forEach(function (m) { if (m.via === "skip") (sat[m.at] = sat[m.at] || []).push(m); });
    ev.forEach(function (e, k) {
      (sat[k] || []).forEach(function (m) {
        log.appendChild(sysLine(m.k === "shot" && !all ? T.satHid : m.ph === "night" && !all ? T.satNight : fmt(T.sat, { who: seatName(m.s) }), m.ph === "night" ? "night" : ""));
      });
      var ms = carry.concat(byAt[k] || []), node = null, b = null;
      carry = [];
      if (!sees.hears(e)) { carry = ms; return; } /* someone else's night */
      if (e.k === "role" || e.k === "mates" || (e.k === "victim" && all)) { carry = ms; return; }
      var h = head(e);
      if (h !== lastHead) { log.appendChild(el("h3", "", h)); lastHead = h; }
      if (isTalk(e)) {
        var bb = bubble(e.s, who(e.s) + (e.k === "last" ? " · " + T.lastW : e.k === "pk" ? " · " + T.pkW : ""), saidText(e));
        if (e.claim) bb.bub.appendChild(el("small", "why claim", claimText(e.claim)));
        node = bb.row; b = bb.bub;
        var mind = G.minds.filter(function (m) { return m.at === k && m.s === e.s && m.via !== "human"; })[0];
        if (!e.drop && e.text && (!mind || mind.via === "ai")) pickable(b, { key: "e" + k, s: e.s, text: e.text, think: mind && mind.think || "", human: !mind, when: h,
          label: e.k === "last" ? T.lastW : T.shareSaid });
      } else if (e.k === "votes") {
        node = el("div", "votes");
        node.appendChild(el("p", "sys", (e.pk ? T.runoff : T.votes) + (G.names.length > 9 ? tally(e) : (e.voters || []).map(function (x) {
          return (x + 1) + "→" + (e.votes[x] === null ? T.abst : e.votes[x] + 1);
        }).join("  "))));
        b = node;
      } else node = eventLine(e);
      if (!node) { carry = ms; return; }
      if (ms.length) {
        var box = b || el("div", "minds");
        addMinds(box, ms, e.k !== "speak" && e.k !== "pk" && e.k !== "last", e, node.textContent);
        if (!b) node = (function (n) { var w = el("div"); w.appendChild(n); w.appendChild(box); return w; })(node);
      }
      log.appendChild(node);
    });
    /* after the game, each AI's line to the table */
    if (G.w.winner && G.post) G.post.forEach(function (p) {
      var bb = bubble(p.s, who(p.s) + " · " + T.postW, p.text);
      if (showThink && p.think) bb.bub.appendChild(el("small", "why", p.think));
      pickable(bb.bub, { key: "p" + p.s, s: p.s, text: p.text, think: p.think || "", when: T.postW, label: T.postW });
      log.appendChild(bb.row);
    });
    if (picking) markPick();
    /* where to stand: a reader further up stays there; at the end, the new lines come into view, from their first one when
       they are taller than the log */
    var fresh = logOf !== G || logOpen !== all, first = log.children[n0 + logN], top = first ? first.offsetTop - log.children[n0].offsetTop : NaN;
    logN = log.children.length - n0; logOf = G; logOpen = all;
    if (fresh) follow = true;
    if (!follow) log.scrollTop = was;
    else {
      toEnd();
      if (!fresh && top < log.scrollTop) log.scrollTop = top;
      follow = atEnd();
    }
    $("more").hidden = follow;
  }

  /* ---------- menu ----------
     The cover framed on paper with the choices as a row of buttons under it (lo-title's card), as in 谁是卧底; the title
     sits in the night sky at the left, clear of the moon. With no AI line the games still start: rule bots play. */
  var cover = null, coverActs = [];
  function drawCover() {
    if ($("menu").hidden) return;
    var items = [], acts = [], ready = aiState === "ready";
    function add(label, act, more) { var it = { label: label }; for (var k in more || {}) it[k] = more[k]; items.push(it); acts.push(act); }
    /* short labels, two or three letters, so the chosen one and its neighbours read whole on a small phone (decisions.md
       section 123); the line under the menu says what each one does */
    if (saved) add(T.mResume, "resume", { status: fmt(T.resumeNote, { at: fmt(saved.w.phase === "night" ? T.night : T.day, { d: saved.w.day }) }) });
    if (!ready && PAD.ai && typeof PAD.ai.openSettings === "function" && aiState !== "none") add(T.mSetup, "setup", { status: T.setupNote });
    add(T.mPlay, "play", { status: T.playNote });
    add(T.mWatch, "watch", { status: T.watchNote });
    if (typeof WW_SHOWCASE !== "undefined" && WW_SHOWCASE.length) add(T.mShow, "show", { status: T.showNote });
    if (typeof PAD.importFile === "function") add(T.mLoad, "load", { status: T.loadNote });
    add(T.mLines, "lines", { status: T.linesNote });
    add(T.rules, "rules");
    coverActs = acts;
    $("cover").setAttribute("data-acts", acts.join(" ")); /* what each place in the menu does, for tests and a reader */
    var note = coverMsg || (ready || aiState === "none" ? T.coverNote : T.setupNote);
    $("cover").setAttribute("data-note", note);
    if (cover) { cover.set({ items: items, index: Math.min(cover.index(), items.length - 1), note: note }); return; }
    cover = LoTitle.mount($("cover"), {
      layout: "card", menu: "buttons", art: WW_COVER,
      title: { text: T.title, x: 6, y: 5, scale: 3 },
      items: items, index: 0, note: note, hint: T.pickHint,
      onMove: function () { PAD.sfx("move"); },
      onLocked: function () { PAD.sfx("err"); },
      onPick: function (i) { pickMenu(coverActs[i]); }
    });
  }
  function pickMenu(act) {
    PAD.sfx("tap"); coverMsg = "";
    if (act === "resume") { if (saved) start(saved); }
    else if (act === "play" || act === "watch") boards(act);
    else if (act === "setup") { if (PAD.ai && PAD.ai.openSettings) PAD.ai.openSettings(); }
    else if (act === "lines") screen("linesPage");
    else if (act === "rules") openHelp();
    else if (act === "load") loadGame();
    else if (act === "show") shows();
  }
  /* the page between the menu and the table: how many play, how strong the AI is, and one key that starts and says both, with
     what it costs. Until 0.10.0's last preview the boards were cards that started the game at a tap, and the level a thin row
     above them: the owner played two games without ever seeing it (2026-12-24). The last choices are already chosen, so A or
     one tap still starts it */
  var BOARDS = [6, 9, 12], boardMode = "", boardSel = 6, boardRow = 0;
  function boards(mode) {
    boardMode = mode; boardSel = SEATS; boardRow = 0;
    $("seatsH").textContent = mode === "play" ? T.mPlay : T.watchH;
    drawBoards(); screen("seatsPage");
  }
  function drawBoards() {
    var box = $("boards"); box.textContent = "";
    function row(k, title, list, sel, name, sub, id, note, choose) {
      box.appendChild(el("p", "pickH" + (k === boardRow ? " on" : ""), title));
      var r = el("div", "lv");
      list.forEach(function (x) {
        var b = btn("", id + x, x === sel ? "primary" : "", function () { boardRow = k; choose(x); drawBoards(); });
        b.setAttribute("aria-pressed", x === sel ? "true" : "false");
        b.appendChild(el("b", "", name(x))); b.appendChild(el("span", "", sub(x)));
        r.appendChild(b);
      });
      box.appendChild(r);
      box.appendChild(el("p", "line", note));
    }
    row(0, T.seatsH, BOARDS, boardSel, function (n) { return T["board" + n]; }, function (n) { return T["boardLen" + n]; }, "n", T["boardRoles" + boardSel], function (n) { boardSel = n; });
    /* how strong the AI is: how often a seat may ask the referee for the record before it answers (src/agents.js LOOKS) */
    row(1, T.levelH, [0, 1, 2], LEVEL, function (k) { return T.levels[k]; }, function (k) { return T.levelLooks[k]; }, "lv", T.levelNotes[LEVEL], function (k) { LEVEL = k; });
    var go = btn("", "start", "primary go", startBoard), ai = aiState === "ready";
    go.appendChild(el("b", "", T.seatsGo));
    go.appendChild(el("span", "", ai ? fmt(T.goWith, { n: T["board" + boardSel], l: T.levels[LEVEL], t: T.costs[LEVEL][boardSel] }) : T.setupNote));
    var c = ai ? costAhead(atTable(), T.costs[LEVEL][boardSel] * (LANG === "en" ? 1000 : 10000), 0.05) : "";
    if (c) go.appendChild(el("span", "", c));
    box.appendChild(go);
  }
  /* what it costs, in money: before a game from the runtime's prices for the lines at the table and what a game takes
     (tools/werewolf-cost.mjs; half of what is read counted as cached: real games had 47% and 52%), rounded up; after it from
     the runtime's own count. Nothing is said where the price is not known (decisions.md section 152) */
  function ofWhom(of) { return LANG === "en" ? " " + (of ? of + "'s " : "list ") : of ? " " + of + " " : ""; }
  function costAhead(at, tokens, written) {
    var out = tokens * written, c = LoAgents.estimate(at, { "in": tokens - out, cached: (tokens - out) / 2, out: out }), m = LoAgents.money(c, T.cash, true);
    return !c ? "" : m ? fmt(c.peak ? T.byPeak : T.byPrice, { of: ofWhom(c.of), m: m }) : T.byFree;
  }
  function tokenWords(n) { return n < 10000 ? String(n) : LANG === "en" ? Math.round(n / 1000) + "k" : (n / 10000).toFixed(1).replace(".0", "") + " 万"; }
  function usedWords(line, u) {
    var m = LoAgents.money(u.cost, T.cash), all = u["in"] || 0;
    return fmt(line, { calls: u.calls, tok: tokenWords(all + (u.out || 0)),
      hit: u.cached > 0 && all ? fmt(T.usedHit, { p: Math.round(u.cached * 100 / all) }) : "",
      cost: !u.cost || !u.calls ? "" : m ? fmt(T.usedPrice, { of: ofWhom(u.cost.of), m: m }) : T.usedFree });
  }
  function startBoard() {
    SEATS = boardSel;
    try { PAD.save("seats", { n: SEATS, level: LEVEL }); } catch (e) {}
    start(newGame(boardMode));
  }
  /* the games that come with the app, the newest first: a tap or A plays one back */
  var showSel = 0;
  function shows() { boardMode = "show"; showSel = 0; $("seatsH").textContent = T.showsH; drawShows(); screen("seatsPage"); }
  function drawShows() {
    var box = $("boards"); box.textContent = "";
    box.appendChild(el("p", "line", T.showsLine));
    for (var k = WW_SHOWCASE.length - 1; k >= 0; k--) (function (k) {
      var on = WW_SHOWCASE.length - 1 - k === showSel, b = btn("", "show" + k, on ? "primary go" : "go", function () { playShow(k); });
      b.appendChild(el("b", "", T.shows[k][0])); b.appendChild(el("span", "", T.shows[k][1]));
      box.appendChild(b);
    })(k);
  }
  function playShow(k) { var r = WWR.read(WW_SHOWCASE[k]); if (r) replay(r); }
  function showKey(b) {
    var n = WW_SHOWCASE.length;
    if (b === "up" || b === "down") { PAD.sfx("move"); showSel = (showSel + (b === "up" ? n - 1 : 1)) % n; drawShows(); }
    else if (b === "a" || b === "start") { PAD.sfx("tap"); playShow(n - 1 - showSel); }
    else if (b === "b") screen("menu");
  }
  function boardKey(b) {
    if (boardMode === "show") { showKey(b); return; }
    var by = b === "left" ? 2 : 1;
    if (b === "up" || b === "down") { PAD.sfx("move"); boardRow = 1 - boardRow; drawBoards(); }
    else if (b === "left" || b === "right") {
      PAD.sfx("move");
      if (boardRow) LEVEL = (LEVEL + by) % 3; else boardSel = BOARDS[(BOARDS.indexOf(boardSel) + by) % 3];
      drawBoards();
    }
    else if (b === "a" || b === "start") { PAD.sfx("tap"); startBoard(); }
    else if (b === "b") screen("menu");
  }
  /* the foot of the table: the AI's level all game long, and what the game used once it is over */
  var usage = null;
  function footLine() {
    $("used").textContent = !G || RP ? "" : (aiState === "ready" && !asking ? fmt(T.levelNow, { l: T.levels[G.level || 0] }) : "") + (usage && G.w.winner ? " " + usedWords(T.used, usage) : "");
  }
  function refresh() {
    LoAgents.status().then(function (s) {
      aiState = s.state;
      $("aiNote").textContent = s.state === "none" ? T.noAi : s.state === "ready" ? T.cost : fmt(T.notReady, { why: T.why[s.state] || s.state });
      $("toSettings").hidden = !(PAD.ai && typeof PAD.ai.openSettings === "function" && s.state !== "none");
      if (s.state === "ready" && PAD.ai && PAD.ai.lines) PAD.ai.lines().then(function (ls) { lines = ls || []; drawLines(); drawCover(); }, function () { lines = []; drawLines(); drawCover(); });
      else { lines = []; drawLines(); drawCover(); }
    });
  }
  function drawLines() {
    var box = $("lineList"), on = atTable(); box.textContent = "";
    lines.forEach(function (l) {
      var yes = on.indexOf(l) >= 0, b = btn("", "line-" + l.id, yes ? "primary" : "", function () { toggleLine(l.id); });
      b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", yes ? "true" : "false");
      b.appendChild(el("i", yes ? "tick on" : "tick", ""));
      b.appendChild(el("span", "", l.name + (l.model && l.model !== l.name ? " · " + l.model : "")));
      if (l.def) b.appendChild(el("small", "", T.lineDef));
      box.appendChild(b);
    });
    $("linePick").hidden = lines.length < 2;
  }
  /* one at least stays */
  function toggleLine(id) {
    var on = atTable().map(function (l) { return l.id; }), at = on.indexOf(id);
    if (at < 0) on.push(id); else if (on.length > 1) on.splice(at, 1); else return;
    seated = on;
    try { PAD.save("lines", { on: seated }); } catch (e) {}
    drawLines();
    var b = $("lineList").querySelector('[data-v="line-' + id + '"]'); if (b) b.focus();
  }
  function openTable() { logOf = null; whoLast = null; clearTimeout(settle); settle = 0; screen("table"); drawSeats(); drawLog(); drawBar(); clearAct(); }
  function start(g) {
    stopPosting();
    G = g; if (!G.pend) G.pend = {}; if (G.mode == null) { G.mode = "watch"; G.me = -1; } saved = null; thinking = {}; lastKind = "";
    usage = null; footLine(); /* the last game's tokens are not this one's (the owner saw them under a new game, 2026-12-23) */
    openTable(); store();
    if (G.w.events.every(function (e) { return e.k === "role" || e.k === "mates"; })) WWS.play("night");
    run();
  }
  function toMenu() {
    endPick();
    dropped = null;
    /* a replay keeps nothing and leaves a saved half game alone */
    if (replaying()) { stopReplay(); G = null; WWS.night(false); screen("menu"); refresh(); return; }
    pause(); saved = G && !G.w.winner ? G : saved; screen("menu"); refresh();
  }

  /* ---------- export and replay (src/replay.js), as in 谁是卧底 ----------
     The export is the whole game with every card, so in your own game it waits until the cards are shown to you
     (reveal()); a watched game can go any time. The replay plays the events back one line at a time, every card and
     thought shown, the night's music and the effects as in a game; it stores nothing and calls no AI. */
  function canExport() { return typeof PAD.exportFile === "function" && !!G && !replaying() && reveal() && G.w.events.length > 2; }
  function exportGame() {
    if (!canExport()) return;
    PAD.exportFile({ name: "werewolf-" + G.game + ".json", type: "application/json", data: JSON.stringify(WWR.pack(G, G.names.map(function (n, i) { return modelOf(i); })), null, 1) })
      .then(function (r) { if (r !== "saved") return; if (G) G.kept = 1; hold(); $("hint").textContent = T.exported; }, function () { $("hint").textContent = T.exportFail; });
  }
  /* the share picture (src/share.js): once the game is over and every card is shown, also at the end of a replay; one
     line a werewolf said and what it thought, picked by rules, no AI call; saved through the runtime's own dialog */
  function canShare() {
    return typeof PAD.exportFile === "function" && !!G && !!G.w.winner && !!WWP.choose(G);
  }
  /* the model a seat played with: the player's line for it (the default line where none was picked), its model name only */
  function modelOf(i) {
    if (replaying()) return (G.models || [])[i] || "";
    var id = G.line && G.line[i], l = lines.filter(function (x) { return id ? x.id === id : x.def; })[0];
    return (l && l.model) || "";
  }
  /* sharing starts with the line the rules would take, inked in the log; a tap takes another, the game's or the after-game
     words, or a thought behind a vote or a night's move ("玩家能不能指定分享某一句话和心理活动", the owner, 2026-12-24) */
  function startPick() {
    if (!canShare()) return;
    var c = WWP.choose(G);
    follow = false;
    if (!showThink) showThink = true;
    drawBar(); drawLog();
    picking = "e" + c.k;
    $("log").className = "picking";
    markPick(); showPick(); drawBar(); drawHint();
  }
  function endPick() { if (!picking) return; picking = null; $("log").className = ""; markPick(); if (G) { drawBar(); drawHint(); } }
  function showPick() {
    var it = picked(), l = $("log");
    if (it && it.node.getBoundingClientRect) l.scrollTop += it.node.getBoundingClientRect().top - l.getBoundingClientRect().top - 24;
  }
  function movePick(n) {
    var i = items.map(function (x) { return x.key; }).indexOf(picking) + n;
    if (i >= 0 && i < items.length) { picking = items[i].key; PAD.sfx("move"); markPick(); showPick(); }
  }
  function sharePicture() {
    var it = picked();
    if (!canShare() || !it) return;
    var pick = { s: it.s, role: it.role, text: it.text, think: it.think, when: it.when, label: it.label, plain: it.plain, human: it.human, model: it.human ? "" : modelOf(it.s) };
    endPick();
    var c = WWP.draw(G, pick, T), data = c && c.toDataURL ? c.toDataURL("image/png") : "";
    if (!data) { $("hint").textContent = T.exportFail; return; }
    PAD.exportFile({ name: "werewolf-" + G.game + ".png", type: "image/png", data: data })
      .then(function (r) { if (r === "saved") $("hint").textContent = T.shared; }, function () { $("hint").textContent = T.exportFail; });
  }
  var RP = null, coverMsg = "";
  function loadGame() {
    if (typeof PAD.importFile !== "function") return;
    PAD.importFile({ accept: ["application/json", ".json"] }).then(function (f) {
      if (!f) return;
      var r = WWR.read(f.data);
      if (!r) { coverMsg = T.loadBad; PAD.sfx("err"); drawCover(); return; }
      replay(r);
    }, function () { coverMsg = T.loadBad; PAD.sfx("err"); drawCover(); });
  }
  function replay(r) {
    endPick(); stopReplay(); stopPosting(); pause();
    RP = { r: r, at: 0, paused: false, timer: null, lines: 0, total: r.events.filter(WWR.shown).length };
    G = { v: 1, lang: r.lang, mode: "replay", me: -1, game: "replay", names: r.names, faces: r.faces, minds: r.minds, models: r.models || [],
      post: null, w: WWR.at(r, 0), mem: {}, pend: {}, tok: r.names.map(function () { return 0; }), line: [] };
    thinking = {}; coverMsg = "";
    $("used").textContent = ""; $("result").textContent = "";
    openTable(); PAD.sfx("ok");
    replayNext();
  }
  function stopReplay() { if (RP) { clearTimeout(RP.timer); RP.paused = true; } }
  /* one event onto the table, with the sound a game would make there */
  function replayStep() {
    var e = RP.r.events[RP.at], was = G.w.phase;
    RP.at++;
    G.w = WWR.at(RP.r, RP.at);
    if (WWR.shown(e)) RP.lines++;
    if (was === "night" && G.w.phase !== "night") sound(); /* day breaks: the music stops before the dawn is heard */
    if (e.ph === "night" && was !== "night" && e.k !== "role" && e.k !== "mates") WWS.play("night");
    if (e.k === "dawn") { WWS.play("dawn"); if (e.dead.length) WWS.play("death", 1.0); }
    else if (e.k === "votes" && RP.r.events[RP.at - 2] && RP.r.events[RP.at - 2].k !== "votes") WWS.play("vote");
    else if (e.k === "out" || (e.k === "shot" && e.t !== null)) WWS.play("death");
    else if (e.k === "flip") WWS.play("reveal", 0.6);
    else if (e.k === "end") { WWS.play("reveal", 0.6); G.post = RP.r.post; }
    return e;
  }
  function readMs(e) {
    var n = (e.text || "").length + (G.minds.filter(function (m) { return m.at === RP.at - 1 && m.think; }).length ? 40 : 0);
    return Math.max(900, Math.min(6000, 700 + n * (LANG === "en" ? 45 : 140)));
  }
  function replayNext() {
    if (!RP || RP.paused || !replaying()) return;
    RP.held = false;
    var e = null;
    while (RP.at < RP.r.events.length) { e = replayStep(); if (WWR.shown(e)) break; }
    drawSeats(); drawLog(); drawBar(); replayButtons();
    if (RP.at >= RP.r.events.length) { replayEnd(); return; }
    readBy = Date.now() + readMs(e);
    RP.timer = setTimeout(function () { if (ready()) replayNext(); else RP.held = true; }, readMs(e));
  }
  function replayEnd() {
    RP.paused = true; clearTimeout(RP.timer);
    G.post = RP.r.post;
    drawSeats(); drawLog(); drawBar(); replayButtons();
  }
  function replayButtons() {
    var a = $("act"); a.textContent = ""; a.setAttribute("data-open", "replay");
    var row = el("div", "row"), done = RP.at >= RP.r.events.length;
    if (!done) {
      row.appendChild(btn(RP.paused ? T.go : T.pause, "rp-pause", "primary", function () {
        RP.paused = !RP.paused; if (RP.paused) clearTimeout(RP.timer); drawBar(); replayButtons(); if (!RP.paused) replayNext();
      }));
      row.appendChild(btn(T.nextLine, "rp-next", "", function () {
        clearTimeout(RP.timer); var was = RP.paused; RP.paused = false; caughtUp(); replayNext(); if (RP.at < RP.r.events.length && was) { RP.paused = true; clearTimeout(RP.timer); drawBar(); replayButtons(); }
      }));
      row.appendChild(btn(T.toEnd, "rp-end", "", function () {
        clearTimeout(RP.timer); while (RP.at < RP.r.events.length) replayStep(); caughtUp(); WWS.night(false); replayEnd();
      }));
    } else {
      row.appendChild(btn(T.replayAgain, "rp-again", "primary", function () { replay(RP.r); }));
      row.appendChild(btn(T.menu, "rp-menu", "", toMenu));
    }
    a.appendChild(row);
  }

  /* ---------- wiring ---------- */
  $("rulesH").textContent = T.rules; $("rulesBack").textContent = T.back;
  $("linesH").textContent = T.linesBtn; $("linesBack").textContent = T.back;
  $("lineLabel").textContent = T.line; $("toSettings").textContent = T.toSettings; $("menuBtn").textContent = T.menu;
  $("bar").className = "bar " + LANG;
  $("rulesBack").addEventListener("click", closeHelp);
  $("whoBack").textContent = T.back; $("whoBack").addEventListener("click", function () { PAD.sfx("tap"); closeWho(); });
  $("seats").addEventListener("pointerdown", function () { touching = true; });
  ["pointerup", "pointercancel"].forEach(function (k) { window.addEventListener(k, touchEnd); });
  $("seatsBack").textContent = T.back;
  $("seatsBack").addEventListener("click", function () { screen("menu"); });
  $("linesBack").addEventListener("click", function () { screen("menu"); });
  $("toSettings").addEventListener("click", function () { if (PAD.ai && PAD.ai.openSettings) PAD.ai.openSettings(); });
  $("run").addEventListener("click", function () {
    PAD.sfx("tap");
    if (G && G.w.winner) { start(newGame(G.mode || "watch")); return; }
    if (running) pause(); else run();
  });
  $("thinkBtn").addEventListener("click", function () { setThink(!showThink); });
  $("soundBtn").addEventListener("click", function () { setSound(!WWS.on()); });
  $("soundBtn").hidden = $("menuBtn").hidden = MENU;
  PAD.load("seats").then(function (v) { if (v && BOARDS.indexOf(v.n) >= 0) SEATS = v.n; if (v && T.levels[v.level]) LEVEL = v.level; }, function () {});
  PAD.load("lines").then(function (v) { if (v && Array.isArray(v.on)) { seated = v.on.filter(function (x) { return typeof x === "string"; }); drawLines(); } }, function () {});
  PAD.load("sound").then(function (v) { if (v && v.on === false) { WWS.set(false); menuRows(); drawBar(); } }, function () {});
  $("menuBtn").addEventListener("click", toMenu);
  $("log").addEventListener("click", readOn);
  $("hint").addEventListener("click", readOn);
  $("log").addEventListener("scroll", scrolled);
  ["touchstart", "touchmove", "wheel"].forEach(function (k) { $("log").addEventListener(k, function () { hand = Date.now(); }, { passive: true }); });
  $("more").addEventListener("click", function () { PAD.sfx("tap"); pageBy(1); });
  $("more").setAttribute("aria-label", T.readDown);
  window.addEventListener("resize", function () { if (follow) toEnd(); if (whoAt !== null) placeWho(); }); /* the keyboard, or a turned phone */
  $("exportBtn").textContent = T.exportBtn;
  $("shareBtn").textContent = T.shareBtn;
  $("shareBtn").addEventListener("click", function () { PAD.sfx("tap"); startPick(); });
  $("pickOk").textContent = T.pickOk; $("pickNo").textContent = T.back;
  $("pickOk").addEventListener("click", function () { PAD.sfx("tap"); sharePicture(); });
  $("pickNo").addEventListener("click", function () { PAD.sfx("tap"); endPick(); });
  $("exportBtn").addEventListener("click", function () { PAD.sfx("tap"); exportGame(); });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    store(); /* a half-typed speech too */
    if (running) pause();
    if (replaying() && RP && !RP.paused) { RP.paused = true; clearTimeout(RP.timer); drawBar(); replayButtons(); }
  });
  PAD.on("help", openHelp);
  PAD.on("menu", function (m) {
    if (m.id === "sound") setSound(m.on);
    else if (m.id === "think") setThink(m.on);
    else if (m.id === "export" && canExport()) exportGame();
    else if (m.id === "home" && !$("table").hidden) { closeHelp(); PAD.sfx("tap"); toMenu(); }
  });
  PAD.on("press", function (b) {
    if (helpOpen) { if (b === "b") closeHelp(); else if (b === "up" || b === "down") $("rulesBox").scrollTop += (b === "up" ? -1 : 1) * 120; }
    else if (whoAt !== null) {
      if (b === "b") closeWho();
      else if (b === "left" || b === "right") whoKey(b === "left" ? -1 : 1);
      else if (b === "up" || b === "down") $("whoLog").scrollTop += (b === "up" ? -1 : 1) * 120;
      else if (b === "a") { var ms = marksFor(whoAt); if (ms.length) setMark(whoAt, ms[ms.indexOf(markOf(whoAt)) + 1]); } /* one mark after another, then none */
    }
    else if (cover && !$("menu").hidden) cover.press(b);
    else if (!$("seatsPage").hidden) boardKey(b);
    else if (picking) { if (b === "up") movePick(-1); else if (b === "down") movePick(1); else if (b === "a") sharePicture(); else if (b === "b") endPick(); }
    else if (!$("table").hidden && !(document.activeElement && document.activeElement.id === "say")) {
      if (b === "up") pageBy(-1); else if (b === "down") pageBy(1); else if (b === "a") readOn(); else if (b === "left" || b === "right") whoKey(0);
    }
  });
  PAD.on("back", function () {
    if (helpOpen) closeHelp();
    else if (whoAt !== null) closeWho();
    else if (picking) endPick();
    else if (!$("table").hidden) toMenu();
    else if (!$("linesPage").hidden || !$("seatsPage").hidden) screen("menu");
    else PAD.exit();
  });
  PAD.load("game").then(function (g) {
    if (g && g.v === 1 && g.lang === LANG && g.w && !g.w.winner) saved = g;
    refresh();
  }, function () { refresh(); });
  screen("menu");
})();
