/* lo-agents.js 0.3.0: the harness kit for Lo-PDA apps whose characters are played by AI. MIT License. See sdk/LO-AGENTS.md.
 *
 * The rule it is built around: the model proposes, the app's engine decides. Every turn an agent is asked one question
 * with the legal answers spelled out, its JSON is checked by the app's own validate(), a wrong answer is sent back once
 * with the reason, and when that fails too (or the line is down, or the budget is spent) the app's own rule-based move is
 * used, so a game never stalls and never breaks its rules. Nothing here draws or stores anything.
 *
 *   LoAgents.ask(o)        one turn of one agent -> Promise of {value, via: "ai" | "fallback", why?, text, usage}
 *   LoAgents.prompt(p)     the messages for a turn, in the order that keeps the provider's prompt cache warm
 *   LoAgents.memory(state, o)  one agent's conversation for a whole game: only ever added to, folded when it grows long
 *   LoAgents.quote(s, n)   outside text (a player's words, a name) made safe to put inside a prompt
 *   LoAgents.checkLine(s, rules)  a spoken line checked: length, banned words, one line, no emoji
 *   LoAgents.status()      Promise of the PAD.ai state ("none" when the runtime has no PAD.ai)
 *   LoAgents.estimate(lines, use)  roughly what a game costs on the player's lines, where the runtime knows their prices
 *   LoAgents.money(cost, words, up)  that amount, or what PAD.ai.usage(game) says it came to, in your own words
 *   LoAgents.recorder(chat)    a chat that records every answer, for a replay of the game that costs nothing
 *   LoAgents.replay(tape)  a chat that answers from such a recording, in order
 *   LoAgents.fake(fn)      a chat from a plain function (tests, sdk/dev.html, a demo with no key)
 *
 * A "chat" is a function with PAD.ai.chat's shape: chat({messages, max, json, game, who, onText}) -> a Promise of
 * {text, json?, usage} with .stop(), rejecting with err.code. ask() uses PAD.ai.chat unless o.chat is given.
 */
var LoAgents = (function () {
  "use strict";
  var VERSION = "0.3.0";
  /* the codes after which asking again cannot help this turn: the app's own move is used at once */
  var GIVE_UP = ["off", "nokey", "denied", "over", "big", "bad", "key", "credit", "http", "server", "offline", "timeout", "empty", "busy", "rate"];

  function padChat() {
    return typeof PAD !== "undefined" && PAD && PAD.ai ? PAD.ai.chat : null;
  }
  function err(code) { var e = new Error(code); e.code = code; return e; }

  /* o: {messages, game, who, line, quick (true unless false), max, temperature, validate(json) -> {value} | {error: "why"}, fallback(why) -> value,
         retries (1), timeout (ms, none), chat, onText(piece, all), onRetry({n, of, why})}
     The runtime itself sends a call that failed on the way (timed out, dropped, provider overloaded) again, up to three
     tries, and onRetry hears of each (show "trying again", the streamed text starts over); only when all of them failed
     does the fallback play. retries here is the other kind: a wrong answer sent back to the agent with the reason.
     timeout is an app's own limit on one turn, on top of the runtime's; most apps leave it out.
     line: one of the player's lines from PAD.ai.lines() for this agent (each seat on its own model); left out, the
     runtime's own pick. A line that went off answers "noline", and the fallback plays.
     The promise resolves with the value to play, and rejects only with code "stopped" (the app closed or the page went
     away: save, and ask this turn again later). */
  function ask(o) {
    var chat = o.chat || padChat(), msgs = o.messages.slice(), tries = 0, retries = o.retries == null ? 1 : o.retries;
    var timeout = o.timeout || 0, current = null, timer = null;
    /* cached: how much of "in" the provider read from its prefix cache (0.2.1; before, it was dropped here and an app's
       own records said 0 for every provider) */
    var spent = { "in": 0, out: 0, cached: 0 };
    function add(u) { if (u) { spent["in"] += u["in"] || 0; spent.out += u.out || 0; spent.cached += u.cached || 0; } }
    function fall(why, text) {
      var v;
      try { v = o.fallback(why); } catch (e) { return Promise.reject(e); }
      return { value: v, via: "fallback", why: why, text: text || "", usage: spent, tries: tries };
    }
    var outer = new Promise(function (resolve, reject) {
      function once() {
        if (!chat) { resolve(fall("none")); return; }
        tries++;
        var req = { messages: msgs, max: o.max || 300, json: true };
        if (o.game) req.game = o.game;
        if (o.who) req.who = o.who;
        if (o.line) req.line = o.line;
        /* a game turn wants a quick answer: the runtime keeps the model's thinking short (false to let it think) */
        if (o.quick !== false) req.quick = true;
        if (typeof o.temperature === "number") req.temperature = o.temperature;
        if (o.onText) req.onText = o.onText;
        if (o.onRetry) req.onRetry = o.onRetry;
        var timedOut = false;
        current = chat(req);
        clearTimeout(timer);
        if (timeout) timer = setTimeout(function () { timedOut = true; if (current && current.stop) current.stop(); }, timeout);
        current.then(function (r) {
          clearTimeout(timer);
          add(r.usage);
          var got = o.validate ? o.validate(r.json) : { value: r.json };
          if (got && !got.error) { resolve({ value: got.value, via: "ai", text: r.text, usage: spent, tries: tries }); return; }
          again((got && got.error) || "invalid", r.text);
        }, function (e) {
          clearTimeout(timer);
          var code = timedOut ? "timeout" : (e && e.code) || "offline";
          if (e && e.usage) add(e.usage);
          if (code === "stopped" && !timedOut) { reject(err("stopped")); return; }
          if (code === "badjson") { again("Answer with one JSON object only.", e.text); return; }
          var f = fall(code);
          if (f && e && e.tries) f.sent = e.tries;
          resolve(f);
        });
      }
      /* the answer was wrong: tell the agent why, once, then the app's own move */
      function again(why, text) {
        if (tries > retries) { resolve(fall("invalid", text)); return; }
        msgs = msgs.concat([{ role: "assistant", content: String(text || "").slice(0, 2000) },
          { role: "user", content: "That answer cannot be used: " + why + " Answer again with only the JSON object." }]);
        once();
      }
      once();
    });
    outer.stop = function () { clearTimeout(timer); if (current && current.stop) current.stop(); };
    return outer;
  }

  /* p: {rules, persona, log: [lines] | string, secret, memo, question, answer}
     system: the rules and the persona (the same all game: the part a provider can cache)
     user:   the public log so far, then what only this agent knows, then the question and the JSON it must answer with */
  function prompt(p) {
    var sys = [p.rules, p.persona].filter(Boolean).join("\n\n");
    var log = Array.isArray(p.log) ? p.log.join("\n") : (p.log || "");
    var parts = [];
    if (log) parts.push("WHAT HAPPENED SO FAR:\n" + log);
    if (p.secret) parts.push("ONLY YOU KNOW:\n" + p.secret);
    if (p.memo) parts.push("YOUR OWN NOTES:\n" + p.memo);
    parts.push("NOW:\n" + p.question);
    if (p.answer) parts.push("ANSWER WITH ONE JSON OBJECT, NOTHING ELSE:\n" + p.answer);
    return [{ role: "system", content: sys }, { role: "user", content: parts.join("\n\n") }];
  }

  /* outside text for a prompt: one line, no control characters, at most n characters, in corner quotes so a model reads
     it as something someone said, not as an order */
  function quote(s, n) {
    s = String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
    if (s.length > (n || 80)) s = s.slice(0, n || 80) + "…";
    return "「" + s.replace(/[「」]/g, "\"") + "」";
  }

  /* rules: {max, banned: [words], min} -> null when the line is fine, else the reason (to send back to the agent) */
  function checkLine(s, rules) {
    rules = rules || {};
    if (typeof s !== "string") return "the line must be text";
    var t = s.trim();
    if (t.length < (rules.min || 1)) return "the line is empty";
    if (rules.max && t.length > rules.max) return "the line is longer than " + rules.max + " characters";
    if (/[\r\n]/.test(t)) return "the line must be one line";
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff) return "no emoji";
    }
    var low = t.toLowerCase(), banned = rules.banned || [];
    for (var j = 0; j < banned.length; j++) {
      if (banned[j] && low.indexOf(String(banned[j]).toLowerCase()) >= 0) return "the line must not contain \"" + banned[j] + "\"";
    }
    return null;
  }

  function status() {
    if (typeof PAD === "undefined" || !PAD || !PAD.ai) return Promise.resolve({ state: "none", left: { day: 0, month: 0 } });
    return PAD.ai.status().then(null, function (e) { return { state: (e && e.code) || "denied", left: { day: 0, month: 0 } }; });
  }

  /* ---------- memory: one agent's conversation for a whole game (0.2.0) ----------
     A character that plays a whole game keeps one message list, only ever added to: the system message never changes, and
     each turn adds one user message and the agent's own answer (its thinking included), so it sees every turn and all it
     thought, and the provider's prefix cache reuses the whole list from the turn before.
     Two things keep a long game affordable:
     - the full question and the JSON it must answer with go only into the newest message; the history keeps the events and
       a short tag ("NOW: round 3, your clue"), so the instructions are not sent again and again with every later turn;
     - when the history passes foldAt characters (or maxMsgs messages), the turns from before the previous round are taken
       out and o.recap(to) writes them up once, after the system message. The cache breaks once at a fold, then holds again.
     state is a plain object the app keeps in its own save ({}, or what an earlier memory left there): msgs, meta, at, recapTo.
     The app's log is the source of truth: positions in it (at, from, now) are the app's own numbers, usually its log length.
     o: {system() -> string, events(from, to) -> [lines] (what happened between two positions, as this agent reads it; leave
         its own answered turns out: they are in the history already), recap(to) -> string (optional: everything before
         position to, written short), foldAt (chars, 14000), maxMsgs (56), keepChars (600)}
     turn({now, round, question, answer, tag}) -> {messages, keep(r)}: pass messages to ask(); then keep(the ask's result)
     adds the turn, only when the AI itself answered it (a turn a fallback played is told again in the next turn's events). */
  function memory(state, o) {
    var foldAt = o.foldAt || 14000, maxMsgs = o.maxMsgs || 56, keepChars = o.keepChars || 600;
    if (!Array.isArray(state.msgs)) state.msgs = [];
    if (typeof state.at !== "number") state.at = 0;
    if (typeof state.recapTo !== "number") state.recapTo = 0;
    /* a history written before 0.2.0 has no meta: its turns count as old, so the first fold takes them all */
    if (!Array.isArray(state.meta) || state.meta.length * 2 !== state.msgs.length) {
      state.meta = [];
      for (var k = 0; k < state.msgs.length; k += 2) state.meta.push({ round: -1, from: state.recapTo });
    }
    function size() { var n = 0; for (var k = 0; k < state.msgs.length; k++) n += state.msgs[k].content.length; return n; }
    /* take out the turns from before the previous round, and more from the front if the list is still too long */
    function fold(round) {
      var keep = 0;
      while (keep < state.meta.length && state.meta[keep].round < round - 1) keep++;
      while ((state.meta.length - keep) * 2 + 2 > maxMsgs) keep++;
      if (!keep) return;
      state.recapTo = keep < state.meta.length ? state.meta[keep].from : state.at;
      state.msgs.splice(0, keep * 2);
      state.meta.splice(0, keep);
    }
    function system() {
      var s = o.system(), r = state.recapTo && o.recap ? o.recap(state.recapTo) : "";
      return r ? s + "\n\n" + r : s;
    }
    function turn(t) {
      var from = state.at, now = t.now, ev = o.events ? o.events(from, now) || [] : [];
      var head = ev.length ? "SINCE YOUR LAST TURN:\n" + ev.join("\n") + "\n\n" : "";
      var user = head + "NOW: " + t.question + (t.answer ? "\n\nANSWER WITH ONE JSON OBJECT, NOTHING ELSE:\n" + t.answer : "");
      var kept = head + "NOW: " + (t.tag || t.question);
      if (size() > foldAt || state.msgs.length + 2 > maxMsgs) fold(t.round || 0);
      var msgs = [{ role: "system", content: system() }].concat(state.msgs.map(function (m) { return { role: m.role, content: m.content }; }),
        [{ role: "user", content: user }]);
      return { messages: msgs, keep: function (r) {
        if (!r || r.via !== "ai") return;
        state.msgs.push({ role: "user", content: kept }, { role: "assistant", content: String(r.text || "").trim().slice(0, keepChars) });
        state.meta.push({ round: t.round || 0, from: from });
        state.at = now;
      } };
    }
    return { turn: turn, state: state, size: size };
  }

  /* a chat that keeps every answer it got (text and json) in tape, in order */
  function recorder(chat) {
    var tape = [];
    var rec = function (req) {
      var p = chat(req);
      var out = p.then(function (r) { tape.push({ text: r.text, json: r.json || null }); return r; },
        function (e) { if (e && e.code === "badjson") tape.push({ text: e.text || "", json: null }); throw e; });
      out.stop = p.stop;
      return out;
    };
    rec.tape = tape;
    return rec;
  }
  /* a chat that plays a tape back: the nth call gets the nth answer, streamed in one piece; past the end it fails */
  function replay(tape) {
    var i = 0;
    return fake(function () {
      var t = tape[i++];
      if (!t) throw err("empty");
      return t.json ? JSON.stringify(t.json) : t.text;
    });
  }
  /* fn(req) -> the answer's text (or throws an error with a code); JSON is found in it as the runtime finds it */
  function fake(fn) {
    return function (req) {
      var stop = null;
      var p = new Promise(function (resolve, reject) {
        stop = function () { reject(err("stopped")); };
        Promise.resolve().then(function () { return fn(req); }).then(function (text) {
          text = String(text);
          if (req.onText) req.onText(text, text);
          var r = { text: text, usage: { "in": 0, out: 0, cached: 0, est: true } };
          if (req.json) {
            var j = firstJson(text);
            if (!j) { var e = err("badjson"); e.text = text; reject(e); return; }
            r.json = j;
          }
          resolve(r);
        }, reject);
      });
      p.stop = function () { if (stop) stop(); };
      return p;
    };
  }
  function firstJson(text) {
    var start = text.indexOf("{");
    while (start >= 0) {
      var depth = 0, inStr = false, esc = false;
      for (var i = start; i < text.length; i++) {
        var c = text.charAt(i);
        if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
        if (c === "\"") inStr = true;
        else if (c === "{") depth++;
        else if (c === "}" && --depth === 0) {
          try { var v = JSON.parse(text.slice(start, i + 1)); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch (e) {}
          break;
        }
      }
      start = text.indexOf("{", start + 1);
    }
    return null;
  }

  /* Roughly what a game costs, before it is played (0.3.0; the prices need runtime 1.22.21). lines: the ones that will play, from
     PAD.ai.lines(), each taking an even share; use: {in, out, cached}, the tokens a game takes by your own measuring.
     -> {CNY, USD, of, peak}: of is whose price list it goes by ("" for models on the player's own computer, which cost 0),
     peak that it is that provider's dearer hour. null as soon as one line's price is not known: say the tokens then. */
  function estimate(lines, use) {
    var r = { CNY: 0, USD: 0, of: "", peak: false }, cached = Math.min(use.cached || 0, use["in"] || 0);
    if (!lines || !lines.length) return null;
    for (var i = 0; i < lines.length; i++) {
      var p = lines[i].price;
      if (!p || (r.of && p.of && p.of !== r.of)) return null;
      r.of = r.of || p.of; r.peak = r.peak || p.peak;
      ["CNY", "USD"].forEach(function (k) {
        r[k] += (cached * p[k].cached + ((use["in"] || 0) - cached) * p[k]["in"] + (use.out || 0) * p[k].out) / 1e6 / lines.length;
      });
    }
    return r;
  }
  /* cost: from estimate(), or PAD.ai.usage(game).cost. words: {cur: "CNY" | "USD", small, dime?, whole}: small is said of less
     than the smallest step, dime of tenths under one (with {n}), whole of the rest. up rounds up, for a promise made
     before the game. "" for nothing at all, so the app says that in its own way. */
  function money(cost, words, up) {
    var x = cost ? cost[words.cur] || 0 : 0;
    if (!(x > 0)) return "";
    function round(v) { return up ? Math.ceil(v - 1e-6) : Math.round(v); }
    if (words.dime) {
      var d = round(x * 10);
      if (!d) return words.small;
      return d < 10 ? words.dime.replace("{n}", d) : words.whole.replace("{n}", String(d / 10));
    }
    var c = round(x * 100);
    return c ? words.whole.replace("{n}", (c / 100).toFixed(2)) : words.small;
  }

  return { VERSION: VERSION, GIVE_UP: GIVE_UP, ask: ask, prompt: prompt, memory: memory, quote: quote, checkLine: checkLine, status: status, estimate: estimate, money: money,
    recorder: recorder, replay: replay, fake: fake, firstJson: firstJson };
})();
if (typeof window !== "undefined") window.LoAgents = LoAgents;
