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
  /* a claim in a person's own words: the AI seats list their checks in a field, a person only says them, and until 0.10.0
     the table's list of seer claims then left the player's out. Read only what is plainly said: the player calls themselves
     the seer (no "if", no "not"), and a check is a seat and a verdict in one breath. No more checks than nights: what does
     not fit is left to the words themselves. null: no claim; results []: a claim whose checks could not be read */
  var DIGIT = { "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12 };
  function heard(w, i, text, names) {
    var t = String(text || ""), n = WW.count(w), max = w.day, zh = /[\u4e00-\u9fff]/.test(t);
    var parts = t.split(/[，,。.；;！!？?、\n]|\band\b/), hyp = /如果|假如|假设|要是|的话|谁|吗|\bif\b|\bwho\b/i, claimed = false, sure = [], flat = [], pend = [], verb = false;
    /* themselves, then only words that may stand before the role: "这边全场唯一预言家" went unread in the owner's nine-seat game
       (2026-12-24), so no seat had the claim on its list, and the table voted out the player he had checked good */
    var SELF = "(?:^|[^你他她号])(?:我|俺|本人|在下|这边|这里)", past = false;
    if (zh) claimed = parts.some(function (c) {
      return !hyp.test(c) && !/不是|别|说我|当我|以为|装/.test(c) && (new RegExp(SELF + "(?:这边|这里|就|才|是|真的?|确实|全场|场上|唯一|的|身份|底牌|拿到?了?|明牌|直接|要|来|起|跳|一?个)*预言家?").test(c) || /^\s*(真)?预言家(是我|在这|在此)/.test(c));
    });
    else claimed = parts.some(function (c) { return !hyp.test(c) && !/\b(not|n't|never|says?|said|thinks?)\b/i.test(c) && /\b(i am|i'm|i’m) (really |actually )?(the |a )?(real |true |only )?seer\b|^\s*(the )?(real |true |only )?seer here\b/i.test(c); });
    /* or a check of their own, told as done: nobody else has one ("我昨晚验了3号，是狼") */
    if (!claimed) past = parts.some(function (c) {
      return !hyp.test(c) && (zh ? new RegExp(SELF + "[^你他她说号]{0,8}(?:查验|验|查)(?:了|到|出|过|的是)").test(c) && !/没|一下|发言|票|记录/.test(c)
        : /\bi (checked|inspected) (seat |player |no\.? ?|#)?\d/i.test(c) && !/\b(vote|votes|speech|words|said|not|never)\b/i.test(c));
    });
    if (!claimed && !past) return null;
    function seatsIn(c) {
      var out = [], m, re = zh ? /(\d{1,2}|十[一二]?|[一二两三四五六七八九])\s*号/g : /\b(?:seat|player|number|no|#)?\s*#?(\d{1,2})\b/gi;
      while ((m = re.exec(c))) { var x = (DIGIT[m[1]] || +m[1]) - 1; if (x >= 0 && x < n && x !== i && out.indexOf(x) < 0) out.push(x); }
      if (!out.length) (names || []).forEach(function (nm, k) { if (k !== i && nm && c.indexOf(nm) >= 0) out.push(k); });
      return out;
    }
    parts.forEach(function (c) {
      if (hyp.test(c) || /像|可能|觉得|怀疑|应该|大概|估计|感觉|所以|说|投|\b(maybe|think|probably|might|suspect|so|says?|said|vote)\b/i.test(c)) { pend = []; verb = false; return; }
      var look = zh ? /验|查|金水/.test(c) : /check|look|saw|inspect/i.test(c), s = seatsIn(c), bad = null;
      if (zh ? /金水|好人|不是狼|非狼/.test(c) : /\b(good|innocent|not a (were)?wolf|clear)\b/i.test(c)) bad = false;
      else if (zh ? /查杀|狼/.test(c) && !/不|没/.test(c) : /\b(were)?wolf\b/i.test(c) && !/\b(not|n't)\b/i.test(c)) bad = true;
      if (!s.length && bad !== null && pend.length) { s = pend; look = verb; }
      if (s.length && bad === null) { pend = s; verb = look; return; }
      if (s.length) s.forEach(function (x) { (look ? sure : flat).push({ s: x, wolf: bad }); });
      pend = [];
    });
    function clean(list) { /* one verdict a seat, or none can be trusted */
      var by = {}, out = [];
      for (var k = 0; k < list.length; k++) { var r = list[k]; if (by[r.s] !== undefined) { if (by[r.s] !== r.wolf) return null; continue; } by[r.s] = r.wolf; out.push(r); }
      return out;
    }
    var all = clean(sure.concat(flat)), some = clean(sure);
    var res = all && all.length <= max ? all : some && some.length <= max ? some : [];
    return claimed || res.length ? { role: "seer", results: res } : null;
  }

  /* the card a person says they hold, read from the words alone: "我是猎人", "本人平民一张", "I'm the witch". Not what is denied, supposed, told of
     others or put in somebody's mouth. The last one said counts ("昨天说是平民，其实我是女巫"). "good" is no card. null: none named */
  var CARD = { "预言家": "seer", "女巫": "witch", "猎人": "hunter", "白痴": "idiot", "平民": "villager", "村民": "villager", "闭眼民": "villager" };
  function card(text) {
    var got = null, before = "";
    String(text || "").split(/[，,。.；;！!？?、：:\n]/).forEach(function (c) {
      var no = /如果|假如|假设|要是|不是|并非|别|当我|以为|怀疑|觉得|认为|猜|说我|像|难道|[你他她谁号]|[吗么]\s*$/, m;
      var self = "(?:我|俺|本人|在下|这边)", mid = "(?:这边|这里|就|才|是|真的?|确实|其实|只|的|一?[个张名把]|虽然?|普通|身份|底牌|底|牌|拿到?了?|明牌|直接|也|跳|认|老实|唯一|闭眼|全场|场上)*";
      if ((m = new RegExp(self + mid + "(预言家|女巫|猎人|白痴|平民|村民)").exec(c) || /^\s*(?:真)?(预言家|女巫|猎人|白痴|平民)(?:是我|在这|在此)/.exec(c)) && !no.test(c)) got = CARD[m[1]];
      else if ((m = /\b(?:i am|i['’]m|i was) (?:really |actually |just |only )*(?:the |a |an )?(?:real |true |plain |simple |ordinary |only )*(seer|witch|hunter|idiot|villager)\b/i.exec(c)) && !/\b(if|not|never|says?|said|thinks?|pretend\w*|as if)\b|n['’]t\b/i.test(before + " " + c.slice(0, m.index))) got = m[1].toLowerCase();
      before = /\b(if|you (say|said|think)|they (say|said|think))\b[^,]*$/i.test(c) ? c : "";
    });
    return got;
  }
  /* who has named a card of their own aloud, in seat order: [{s, said: [{d, r, last}], now}], the same for the whole table. A card the table has
     seen (the hunter's shot, the idiot turned over) says more than words and is left out; so is a seer claim, which has a list of its own */
  function cards(w) {
    var by = {}, seen = proven(w).good, seers = claims(w).map(function (c) { return c.s; });
    w.events.forEach(function (e) {
      if (!talk(e) || e.drop || seen[e.s]) return;
      var r = card(e.text);
      if (!r) return;
      var c = by[e.s] = by[e.s] || { s: e.s, said: [], now: null };
      if (c.now !== r) c.said.push({ d: e.d, r: r, last: e.k === "last" });
      c.now = r;
    });
    return Object.keys(by).map(function (s) { return by[s]; }).filter(function (c) { return c.said.some(function (o) { return o.r !== "seer"; }) || seers.indexOf(c.s) < 0; });
  }

  /* the seer claims held against each other and the record; all public. The owner's second twelve-seat game (2026-12-24): the
     real seer, whom nobody contradicted, was voted out by a table waiting for the accused to answer, and next day the witch
     believed a werewolf whose "check" was the dead seer's own, and who had abstained the day it should have known.
     For each claimant: since / yet: who in the game has had a turn since the claim and who has not; wrong: players called a
     werewolf who are proven good; copied: verdicts another claimant had given aloud before; held: werewolves they must
     have known about on a day they did not say so (their checks taken in the order given, one a night), with their vote.
     only: the one claimant nothing speaks against, when no other claim stands; bad, left, among, gone: what follows if they are real */
  function stories(w) {
    var by = {}, list = [], evs = w.events, p = proven(w), said = {}, vs = {}, K = board(w).wolves;
    evs.forEach(function (e, k) {
      if (e.k === "votes" && !e.pk) vs[e.d] = e;
      if (!talk(e) || !e.claim || !e.claim.results) return;
      var c = by[e.s];
      if (!c) { c = by[e.s] = { s: e.s, d: e.d, at: k, checks: [], copied: [], wrong: [], held: [], since: [], yet: [] }; list.push(c); }
      e.claim.results.forEach(function (r) {
        if (!c.checks.some(function (o) { return o.s === r.s; })) c.checks.push({ s: r.s, wolf: r.wolf });
        var h = said[r.s] = said[r.s] || [];
        if (h.some(function (o) { return o.by !== e.s && o.wolf === r.wolf; }) && !h.some(function (o) { return o.by === e.s; })) c.copied.push(r.s);
        h.push({ by: e.s, wolf: r.wolf });
      });
      if (c.at === k) c.first = e.claim.results.slice();
    });
    list.forEach(function (c) {
      c.checks.forEach(function (r) { if (r.wolf && p.good[r.s]) c.wrong.push(r.s); });
      /* one check a night: only a full list, given late, says what they knew before */
      if (c.first.length === c.d) c.first.forEach(function (r, n) {
        for (var d = n + 1; r.wolf && d < c.d; d++) {
          var spoke = evs.some(function (e) { return e.k === "speak" && e.s === c.s && e.d === d && !e.drop; }), v = vs[d];
          if (spoke && v && v.voters.indexOf(c.s) >= 0 && v.votes[c.s] !== r.s) c.held.push({ s: r.s, d: d, t: v.votes[c.s] });
        }
      });
      for (var x = 0; x < WW.count(w); x++) if (w.alive[x] && x !== c.s) {
        (evs.some(function (e, k) { return k > c.at && talk(e) && e.s === x && !e.drop; }) ? c.since : c.yet).push(x);
      }
      delete c.at; delete c.first;
    });
    var stand = list.filter(function (c) { return !c.wrong.length; }), only = null;
    if (stand.length === 1) {
      var c1 = stand[0], bad = list.filter(function (c) { return c.wrong.length; }).map(function (c) { return c.s; });
      c1.checks.forEach(function (r) { if (r.wolf && bad.indexOf(r.s) < 0) bad.push(r.s); });
      only = { s: c1.s, bad: bad, left: K - bad.length, firm: stand.length < list.length, among: WW.alive(w).filter(function (x) {
        return x !== c1.s && bad.indexOf(x) < 0 && !p.good[x] && !c1.checks.some(function (r) { return r.s === x; });
      }), by: p.by[c1.s] || [] };
      /* gone: the players out who may be among the rest (voted out, or perhaps the poison's); with none, the rest are all in.
         Of the two of one night, when one is a werewolf the other was the attack */
      only.gone = []; only.inn = bad.filter(function (x) { return w.alive[x]; }).length;
      for (var y = 0; y < WW.count(w); y++) if (!w.alive[y] && y !== c1.s && bad.indexOf(y) < 0 && !p.good[y] && p.kills.indexOf(y) < 0 &&
        !c1.checks.some(function (r) { return r.s === y; }) && !(p.pair && p.pair.indexOf(y) >= 0 && p.pair.some(function (z) { return bad.indexOf(z) >= 0; }))) only.gone.push(y);
      if (only.left < 0 || only.left > only.among.length + only.gone.length) only = null;
    }
    return { list: list, only: only };
  }
  /* the seat a speech asks today's vote for, if it says so plainly in its last such words: "投12号", "今天票七七", "vote seat 4".
     What somebody voted before is told far more often than asked for, and in the same words: "4号首日投石头，次日投团子". Read as a
     call to vote for a player already out, it voided four good speeches of the owner's game of 2026-12-25; a witch was voted out for the
     canned line said in her place. So a sentence that has turned to the past stays there until it says today, and what
     another player votes is theirs */
  var PAST = /昨|前天|前两天|首日|次日|当天|那天|第[一二三四五六七八九十\d]+[天轮]|上一?[次轮]|之前|此前|当时|(投|票)(了|过|的)|(又|也|都|就|跟着?)(投|票)|(投|票)\S{1,6}是|不该(投|票)|\b(yesterday|voted|earlier|before|last|day \d+)\b/i;
  var TODAY = /今天|今日|这轮|这一轮|现在|大家|建议|倾向|决定|准备|请|别分|我(就|先|会|要|来)?(投|票|出|压|归)|\b(today|now|let us|let's|everyone|please)\b/i;
  function pledge(w, text, names) {
    var n = WW.count(w), got = null;
    String(text || "").split(/[。.；;！!？?\n]/).forEach(function (sentence) {
      var past = false;
      sentence.split(/[，,、]/).forEach(function (c) {
        if (PAST.test(c)) past = true; else if (TODAY.test(c)) past = false;
        if (past || /不投|不票|别投|别票|先不|暂不|没投|没票|如果|要是|明天|何必|干[嘛吗]|为什么|为何|怎么|凭什么|\b(not|if|tomorrow|don't)\b/i.test(c)) return;
        var m = /(?:投|票)(?:给|掉|出)?\s*(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*号/.exec(c) || /\bvote (?:for |out )?(?:seat |player |no\.? ?)?#?(\d{1,2})\b/i.exec(c), x = m ? (DIGIT[m[1]] || +m[1]) - 1 : -1, at = m ? m.index : 0;
        if (!m) (names || []).forEach(function (nm, k) {
          var r = nm && new RegExp("(?:投|票)(?:给|掉|出)?\\s*" + nm.replace(/[^\w\u4e00-\u9fff]/g, "\\$&")).exec(c);
          if (r) { x = k; at = r.index; }
        });
        if (x < 0 || x >= n) return;
        /* "他投团子", "大鹏投石头": whose vote it is stands right before it */
        var by = c.slice(0, at), other = /(他|她|[你您]|号|人)\s*$/.test(by) || (names || []).some(function (nm) { return nm && by.slice(-nm.length) === nm; });
        if (other && !/请|建议|大家|希望/.test(by)) return;
        got = x;
      });
    });
    return got;
  }
  /* players still in who asked for one vote and gave another that day: [{s, d, said, t}] */
  function turned(w, names) {
    var out = [], ask = {}, gone = {};
    w.events.forEach(function (e) {
      if (e.k === "dawn") e.dead.forEach(function (x) { gone[x] = 1; });
      if (e.k === "out") gone[e.s] = 1;
      if (e.k === "shot" && !e.to && e.t != null) gone[e.t] = 1;
      if (e.k === "dawn") ask = {};
      if (e.k === "speak" && !e.drop) ask[e.s] = pledge(w, e.text, names);
      if (e.k === "votes" && !e.pk) e.voters.forEach(function (x) {
        if (w.alive[x] && ask[x] != null && !gone[ask[x]] && ask[x] !== x && e.votes[x] !== ask[x]) out.push({ s: x, d: e.d, said: ask[x], t: e.votes[x] });
      });
    });
    return out;
  }

  /* the seats a person's own words press: "怀疑 3 号", "投 3 号", "3 号有问题", "I suspect seat 3". Read only what is plainly said, clause by
     clause; the AI seats list theirs in a field (src/agents.js), checked against their words */
  function charged(w, i, text, names) {
    var n = WW.count(w), out = [], t = String(text || ""), zh = /[\u4e00-\u9fff]/.test(t);
    var no = zh ? /不(太|再|会)?(怀疑|投|票)|别投|别票|没(什么|有)?(大)?(问题|毛病)|不是狼|不像狼|好人|金水|如果|谁/ : /\b(not|never|if|trust|good|who)\b|n['’]t\b/i;
    var bad = zh ? /怀疑|可疑|有(点|些)?问题|像狼|是狼|铁狼|查杀|不对劲|(投|票)(给|掉|出|他|她)?/ : /\b(suspect|suspicious|werewolf|wolf|vote (for |out )?)/i;
    t.split(/[，,。.；;！!？?\n]/).forEach(function (c) {
      if (!bad.test(c) || no.test(c) || (zh && /(投|票)(了|过)|(怀疑|投|票|咬|说)(我|你)/.test(c))) return;
      var m, re = zh ? /(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*号/g : /\b(?:seat|player|no\.)?\s*#?(\d{1,2})\b/gi, got = [];
      while ((m = re.exec(c))) got.push((DIGIT[m[1]] || +m[1]) - 1);
      if (!got.length) (names || []).forEach(function (nm, k) { if (nm && c.indexOf(nm) >= 0) got.push(k); });
      if (got.length === 1 && got[0] >= 0 && got[0] < n && got[0] !== i && w.alive[got[0]] && out.indexOf(got[0]) < 0) out.push(got[0]);
    });
    return out;
  }
  /* who pressed whom, day by day, and what became of it; all public. The owner's twelve-seat game (2026-12-24): on three days in a
     row the player put out was a villager who had been the first to question somebody, each time for "steering the talk", and nobody
     saw that one werewolf had opened or joined every one of those cases.
     days: [{d, by: [{t, from: [seats, in the order they spoke]}]}]; top: the most pressed player of today, with two voices or more;
     out: the players put out by a vote, not proven good, with who pressed them that day; again: players in who pressed more than one
     of those, yes and not: the players in who voted for them that day, and who had a vote and did not; led: the dead of the night after who had pressed or voted for them; fell: the night's dead, whom of the
     players in they had pressed or voted for the day before (t; not for a seer claim, whom the werewolves kill for the claim), and who of
     the players in had voted for them (by; words against them say much less, docs/design/werewolf.md, "Finding them") */
  function cases(w) {
    var p = proven(w), days = [], by = {}, last = null, r = { days: days, top: null, out: [], again: [], fell: [] };
    function dayOf(d) { if (!by[d]) { by[d] = { d: d, by: [] }; days.push(by[d]); } return by[d]; }
    w.events.forEach(function (e) {
      if (e.k === "speak" && e.against) e.against.forEach(function (t) {
        var c = dayOf(e.d), x = c.by.filter(function (o) { return o.t === t; })[0];
        if (!x) c.by.push(x = { t: t, from: [] });
        if (x.from.indexOf(e.s) < 0) x.from.push(e.s);
      });
      if (e.k === "out" && !p.good[e.s]) {
        var c1 = by[e.d], o1 = c1 && c1.by.filter(function (o) { return o.t === e.s; })[0];
        r.out.push({ s: e.s, d: e.d, from: o1 ? o1.from.slice() : [], yes: last.voters.filter(function (x) { return w.alive[x] && last.votes[x] === e.s; }), not: last.voters.filter(function (x) { return w.alive[x] && last.votes[x] !== e.s; }), led: [] });
      }
      if (e.k === "votes") last = e;
      if (e.k === "dawn" && e.d > 1) e.dead.forEach(function (x) {
        var c2 = by[e.d - 1], t = [], b = [];
        function add(list, s) { if (w.alive[s] && list.indexOf(s) < 0) list.push(s); }
        if (c2) c2.by.forEach(function (o) { if (o.from.indexOf(x) >= 0) add(t, o.t); });
        w.events.forEach(function (v) {
          if (v.k !== "votes" || v.d !== e.d - 1) return;
          if (v.votes[x] != null) add(t, v.votes[x]);
          v.voters.forEach(function (s) { if (v.votes[s] === x) add(b, s); });
        });
        if (w.events.some(function (v) { return v.s === x && v.claim && v.claim.role === "seer"; })) t = [];
        /* they had been after the player the vote put out that day, and never said they were the seer: if they were, that player was a werewolf */
        r.out.forEach(function (o) {
          if (o.d === e.d - 1 && !p.good[x] && !claimed(w, x) && (o.from.indexOf(x) >= 0 || w.events.some(function (v) { return v.k === "votes" && v.d === o.d && v.votes[x] === o.s; }))) o.led.push(x);
        });
        if (t.length || b.length) r.fell.push({ s: x, d: e.d, t: t, by: b });
      });
    });
    days.forEach(function (c) { c.by.sort(function (a, b) { return b.from.length - a.from.length || a.t - b.t; }); });
    var now = by[w.day];
    if (w.phase === "day" && now) {
      var best = now.by.filter(function (o) { return w.alive[o.t]; });
      if (best.length && best[0].from.length > 1) r.top = best[0];
    }
    if (r.out.length > 1) r.again = WW.alive(w).filter(function (x) {
      return r.out.filter(function (o) { return o.from.indexOf(x) >= 0; }).length > 1;
    });
    return r;
  }

  /* today's speaking order and who could not answer: everyone speaks once a day, so a player accused after their own
     speech says nothing more until the next day, a tie or last words. The seats read that silence as a weak defence (the
     owner's game, 2026-12-24: he was seat 4, called 3 a werewolf, and 8 found 3's reaction "too soft"). unheard: each
     seer claim's "werewolf" on a player still in who has had no turn since */
  function floor(w) {
    var f = { said: [], now: null, next: [], again: w.step === "pkspeak" || w.step === "pkvote", unheard: [] }, evs = w.events;
    if (w.phase !== "day") return null;
    evs.forEach(function (e) { if (e.k === "speak" && e.d === w.day) f.said.push(e.s); });
    if (w.step === "speak" || w.step === "pkspeak") { f.now = w.queue[0]; f.next = w.queue.slice(1); }
    evs.forEach(function (e, k) {
      if (!talk(e) || !e.claim || !e.claim.results) return;
      e.claim.results.forEach(function (r) {
        if (!r.wolf || !w.alive[r.s] || r.s === f.now) return;
        for (var j = k + 1; j < evs.length; j++) if (talk(evs[j]) && evs[j].s === r.s && !evs[j].drop) return;
        if (!f.unheard.some(function (u) { return u.s === r.s && u.by === e.s; })) f.unheard.push({ s: r.s, by: e.s });
      });
    });
    return f;
  }

  /* what the public events prove, by the rules alone. nights: who died in the night; pair: the two of one night, which
     takes the werewolves' kill and the witch's one poison, so every other night's death was a kill (kills). A kill is nearly
     always a good player's, but not proven: the werewolves may attack one of their own, and lose them when nobody saves.
     shots: fired in the open; a shot kept is private to the hunter */
  function proven(w) {
    var p = { good: {}, nights: [], kills: [], pair: null, shots: [], by: {}, quiet: null }, last = null, hit = true;
    w.events.forEach(function (e) {
      if (e.k === "votes") last = e;
      if (e.k === "out" || e.k === "flip") p.by[e.s] = last.voters.filter(function (x) { return last.votes[x] === e.s; });
      if (e.k === "shot" && !e.to) { p.good[e.s] = 1; p.shots.push({ s: e.s, t: e.t }); }
      if (e.k === "flip") p.good[e.s] = 1;
      /* nobody dead: the werewolves have to attack every night, so it was the witch's one save.
         Only a werewolf seat whose line dropped and sat the night out leaves no attack; the table was told of that */
      if (e.k === "knife") hit = e.s !== null;
      if (e.k === "dawn" && !e.dead.length && hit) p.quiet = e.d;
      if (e.k === "dawn") { p.nights = p.nights.concat(e.dead); if (e.dead.length > 1) p.pair = e.dead.slice(); }
    });
    if (p.pair) p.kills = p.nights.filter(function (x) { return p.pair.indexOf(x) < 0; });
    return p;
  }

  /* the players seat i of the good side knows for certain, good or a werewolf (i null: the whole table) */
  function certain(w, i) {
    var p = proven(w), c = { good: {}, bad: {} }, x, r = i === null ? "" : w.roles[i];
    for (x in p.good) c.good[x] = 1;
    if (i !== null) c.good[i] = 1;
    if (r === "seer") w.events.forEach(function (e) { if (e.k === "check") (e.wolf ? c.bad : c.good)[e.s] = 1; });
    return c;
  }
  /* the dead seat i takes for good when it counts: killed by the werewolves' attack, as far as i can tell. Not certain: an
     attack on one of their own that nobody saved. That would only make the werewolves fewer, so the most there can be holds */
  function killed(w, i) {
    var p = proven(w), pz = null;
    if (i === null || w.roles[i] !== "witch") return p.kills;
    w.events.forEach(function (e) { if (e.k === "witch" && e.poison != null) pz = e.poison; });
    return p.nights.filter(function (y) { return y !== pz; });
  }
  /* how few and how many werewolves can still be in, for what seat i knows for certain (i null: what the whole table can
     say): every way the players out can split into werewolves, gods and villagers that the rules allow, given that the
     game is still on (a werewolf, a god and a villager at least are in). lastV, lastG: could a wrong vote now take the
     last villager, the last god; open: the players in that seat i cannot be sure are good. An attack of the werewolves on
     their own that nobody saved is left out (killed()): hi is certain, lo is not quite */
  function bounds(w, i, strict) {
    var B = board(w), K = B.wolves, v = B.villagers, g = B.gods, p = proven(w), c = certain(w, i), good = c.good, bad = c.bad, x, r = i === null ? "" : w.roles[i];
    var flip = w.flip || [];
    if (!strict) killed(w, i).forEach(function (y) { if (!bad[y]) good[y] = 1; });
    function god(y) { return flip.indexOf(y) >= 0 || p.shots.some(function (e) { return e.s === y; }) || y === i && !!WW.GODS[r]; }
    var outs = 0, sure = 0, maybe = 0, night = 0, poisoned = 0, godsOut = 0, godsIn = 0, open = [];
    for (x = 0; x < B.n; x++) {
      if (w.alive[x]) { if (god(x)) godsIn++; if (!good[x]) open.push(x); continue; }
      outs++;
      var n0 = p.nights.indexOf(x) >= 0;
      if (good[x]) { if (god(x)) godsOut++; } else if (bad[x]) { sure++; if (n0) poisoned = 1; } else if (n0) night++; else maybe++;
    }
    var b = { lo: K, hi: 0, lastV: false, lastG: false, open: open };
    for (var wo = sure; wo <= Math.min(K - 1, sure + maybe + (strict ? night : Math.min(night, 1 - poisoned))); wo++) {
      for (var vo = 0; vo <= Math.min(v - 1, outs - wo - godsOut); vo++) {
        var go = outs - wo - vo;
        if (go > g - Math.max(1, godsIn)) continue;
        b.lo = Math.min(b.lo, K - wo); b.hi = Math.max(b.hi, K - wo);
        if (vo === v - 1) b.lastV = true;
        if (go === g - 1 && !flip.some(function (y) { return w.alive[y]; })) b.lastG = true;
      }
    }
    /* more good players dead than the game allows: one of the kills was their own after all */
    return b.hi || strict ? b : bounds(w, i, true);
  }

  /* nobody has claimed the seer though the day is past the first: the same for the whole table (null when somebody has, or on day 1).
     dead: who died after the first night, so with no last words, and is not proven another role: a seer among them took the checks along.
     In the owner's game of 2026-12-25 the seer died so on night 3, and in six days no speech held the word */
  function hushed(w) {
    if (w.day < 2 || claims(w).length) return null;
    var p = proven(w), dead1 = [];
    w.events.forEach(function (e) { if (e.k === "dawn" && e.d > 1) dead1 = dead1.concat(e.dead.filter(function (x) { return !p.good[x]; })); });
    return { days: w.day - 1, dead: dead1 };
  }
  /* what happened in the nights, for the table once every card is open: asked for a closing line, models filled the gaps with a
     guard and a seer claim that never were (the same game) */
  function nights(w) {
    var by = [], cur = null;
    if (!w.winner) return by;
    w.events.forEach(function (e) {
      if (e.ph !== "night") { if (e.k === "dawn") cur = null; return; }
      if (e.k !== "knife" && e.k !== "witch" && e.k !== "check") return;
      if (!cur || cur.d !== e.d) by.push(cur = { d: e.d, hit: null, saved: false, poison: null, check: null });
      if (e.k === "knife") cur.hit = e.s;
      if (e.k === "witch") { cur.saved = !!e.save; if (e.poison != null) cur.poison = e.poison; }
      if (e.k === "check") cur.check = { s: e.s, wolf: e.wolf };
    });
    return by;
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
    function hit(x) { return w.events.some(function (e) { return e.k === "knife" && e.s === x; }); }
    var nights = proven(w).nights, inW = team.filter(function (x) { return w.alive[x]; }).length, saved = spared(w);
    v = {
      /* a teammate dead at dawn went by the poison, or by the team's own attack that the witch did not save */
      mates: team.filter(function (x) { return x !== i; }).map(function (x) { return { s: x, alive: w.alive[x], own: nights.indexOf(x) >= 0 && hit(x), poisoned: nights.indexOf(x) >= 0 && !hit(x) }; }),
      inTeam: inW, others: live.length - inW, mute: live.length - WW.voters(w).length,
      /* with half of the votes or more and all of them on one player, no vote can put a werewolf out: at worst it is a tie, and again
         without the tied players. A werewolf alone with a villager and the flipped idiot gave up a game it had won (2026-12-25) */
      holds: !w.winner && inW >= live.length - inW - (live.length - WW.voters(w).length), alone: WW.voters(w).length === 2,
      hunt: turn === "kill" && w.day > 1 && !claims(w).some(function (c) { return !isWolf(w, c.s); }),
      kills: null, saveSpent: null, seers: null, vouched: null, cured: null, gods: null, bait: null, ruse: false, claimer: null
    };
    /* who claims the seer for them if anybody does, agreed on night 1; when, or whether, is that seat's to judge. gone: they are
       out and never did, so another may */
    w.events.forEach(function (e) {
      if (e.k !== "knife" || e.seer == null) return;
      var c = e.seer, done = claimed(w, c);
      v.claimer = { s: c, done: done, gone: !done && !w.alive[c] };
    });
    /* one of their own, attacked and saved: the whole team knows whose trust the witch's save bought */
    w.events.forEach(function (e) { if (e.k === "knife" && e.s !== null && isWolf(w, e.s) && saved.indexOf(e.s) >= 0) v.bait = { s: e.s, d: e.d }; });
    /* its own kills only where it needs them, choosing the next one and after the game: told by day, it named, or pointedly
       shielded, the player it had attacked, which only the werewolves and the witch can know (0.8.1) */
    if (turn === "kill" || turn === "after") v.kills = w.events.filter(function (e) { return e.k === "knife"; }).map(function (e) {
      return { d: e.d, s: e.s, spared: saved.indexOf(e.s) >= 0 };
    });
    if (turn === "kill") {
      if (saved.length) v.saveSpent = saved[0];
      /* one game in four, a coin of the deal tells the team to think of attacking its own on night 1: asked cold, a model
         does the same thing every game, and a ruse that is always or never played fools nobody */
      v.ruse = w.day === 1 && inW > 1 && (Math.imul(w.seed ^ 0x2c1b3c6d, 0x297a2d39) >>> 24) % 4 === 0;
      v.seers = live.filter(function (x) { return !isWolf(w, x) && claimed(w, x); });
      v.gods = cards(w).filter(function (c) { return w.alive[c.s] && !isWolf(w, c.s) && c.now !== "seer" && WW.GODS[c.now]; }).map(function (c) { return { s: c.s, r: c.now }; });
    } else if (turn !== "after" && saved.length && cards(w).some(function (c) { return c.s === i && c.now === "witch"; })) v.cured = saved; /* it plays the witch, who knows this name */
    else if (turn !== "after" && saved.length && claimed(w, i)) v.vouched = saved; /* playing the seer already: the witch will doubt that check */
    return v;
  }

  /* everything seat i has to go on. turn: "kill", "potions", "check", "speech", "last words", "vote", "runoff vote", "shot",
     "after" (the game is over and the cards are open: the caller names them) */
  function view(w, i, turn) {
    var r = w.roles[i], over = !!w.winner, B = board(w);
    var v = { me: i, role: r, board: B, day: w.day, phase: w.phase, turn: turn, over: over, live: WW.alive(w), voters: WW.voters(w), out: dead(w),
      flip: (w.flip || []).slice(), claims: claims(w), cards: over ? [] : cards(w), hushed: over ? null : hushed(w), nights: over ? nights(w) : null, stories: over ? null : stories(w), votes: votes(w), cases: over ? null : cases(w), floor: turn === "speech" || turn === "vote" || turn === "runoff vote" ? floor(w) : null, proven: over ? null : proven(w), count: null, wolf: null, seer: null, witch: null, hunter: null };
    v.table = over ? null : bounds(w, null); /* the werewolves in as the whole table can count them */
    if (!over && r !== "wolf") { v.count = bounds(w, i); v.count.table = v.table; }
    if (r === "wolf") v.wolf = wolfView(w, i, turn);
    /* the others who say they hold the very card this seat holds: only it knows at once that they do not */
    v.posers = over || r === "wolf" || r === "seer" || r === "villager" ? [] : v.cards.filter(function (c) { return c.s !== i && w.alive[c.s] && c.now === r; }).map(function (c) { return c.s; });
    /* one villager drawing the night's kill away from the gods (挡刀) is worth three to five games in a hundred to the good side at nine and twelve
       (tools/werewolf-sim.mjs --bluffs), as long as villagers can be spared and one does it at a time. Asked cold, a model always does it or never:
       a coin of the deal and the seat picks about one villager. It goes by the seat and what the table knows, so it tells nobody a card */
    v.lure = !over && r === "villager" && turn === "speech" && B.n >= 9 && w.day > 1 && !v.count.lastV && (Math.imul((w.seed + 1) ^ ((i + 1) * 0x9e3779b1 | 0), 0x297a2d39) >>> 20) % B.villagers === 0 &&
      !v.cards.some(function (c) { return c.s !== i && w.alive[c.s] && WW.GODS[c.now]; });
    if (r === "seer") v.seer = { checks: w.events.filter(function (e) { return e.k === "check"; }).map(function (e) { return { s: e.s, wolf: e.wolf, d: e.d }; }),
      /* whoever else claims the seer lies, and the seer alone knows it at once: a check on them is a night lost (the owner's
         game, 2026-12-24). good: still in and proven good to all */
      rivals: v.claims.filter(function (c) { return c.s !== i; }).map(function (c) { return c.s; }),
      good: v.live.filter(function (x) { return v.proven && v.proven.good[x]; }) };
    if (r === "hunter") v.hunter = { shot: turn === "shot" ? "now" : w.alive[i] ? "ready" : "gone" };
    if (r === "witch") {
      var x = v.witch = { save: null, poison: null, canSave: w.potions.save, canPoison: w.potions.poison, victims: [], seers: [] };
      w.events.forEach(function (e) {
        if (e.k === "witch" && e.save) x.save = { s: e.saved, d: e.d };
        if (e.k === "witch" && e.poison != null) x.poison = { s: e.poison, d: e.d };
        /* most likely good, not certainly: the werewolves may attack one of their own to win her save */
        if (e.k === "victim" && hears(e, i)) x.victims.push({ s: e.s, d: e.d });
      });
      x.seers = x.victims.filter(function (e) { return claimed(w, e.s); }).map(function (e) { return e.s; });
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
      cards: ((cards(w).filter(function (c) { return c.s === x; })[0]) || { said: [] }).said,
      unheard: ((floor(w) || {}).unheard || []).filter(function (u) { return u.s === x; }).map(function (u) { return u.by; }),
      voted: vs.map(function (v) { return { d: v.d, pk: v.pk, t: target(v, x) }; }).filter(function (v) { return v.t !== undefined; }),
      against: vs.map(function (v) { var b = v.by.filter(function (c) { return c.t === x; })[0]; return { d: v.d, pk: v.pk, from: b ? b.from : [] }; }).filter(function (v) { return v.from.length; }) };
    if (q.k === "votes") return { k: q.k, a: x, b: y,
      votes: vs.map(function (v) { return { d: v.d, pk: v.pk, a: target(v, x), b: target(v, y) }; }).filter(function (v) { return v.a !== undefined && v.b !== undefined; }) };
    var K = board(w).wolves, me = isWolf(w, i) ? null : i, c = certain(w, me), p = proven(w), inn = function (a) { return q.s.indexOf(a) >= 0; };
    var out = { k: q.k, s: q.s.slice(), of: K, rest: K - q.s.length, good: q.s.filter(function (a) { return c.good[a]; }), missed: [], nights: [], over: false, from: [], lies: [], votes: [] };
    /* there is one poison: two of the night's dead are both werewolves only if one was attacked by their own and not saved */
    out.nights = q.s.filter(function (a) { return p.nights.indexOf(a) >= 0; });
    for (var k = 0; k < WW.count(w); k++) if (!inn(k) && !c.good[k]) { out.from.push(k); if (c.bad[k]) out.missed.push(k); }
    out.over = out.rest === 0 && !q.s.some(function (a) { return w.alive[a]; });
    out.can = !out.good.length && out.rest >= 0 && !out.over && out.from.length >= out.rest && out.missed.length <= out.rest;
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
    /* one player's page: the places in w.events of what the screen may show about seat i, and nothing the talk does not
       show. What they did, and what was done to them: votes for them, a seer's check on them, a claim that named them. A night move counts as
       theirs only by the event's own list of seats, which nobody else hears */
    t.record = function (i) {
      var out = [], gone = false;
      w.events.forEach(function (e, k) {
        if ((e.k === "dawn" && e.dead.indexOf(i) >= 0) || (e.k === "out" && e.s === i) || (e.k === "shot" && e.t === i)) gone = true;
        if (!t.hears(e) || e.k === "role" || e.k === "mates" || e.k === "end" || (e.k === "victim" && open)) return;
        var on = e.s === i || e.t === i || e.saved === i || e.poison === i || (!!e.to && !(gone && e.k === "knife") && e.to.indexOf(i) >= 0); /* the kill's list has the werewolves who are out too */
        if (e.k === "votes") on = e.voters.indexOf(i) >= 0 || e.votes.indexOf(i) >= 0;
        if (e.dead || e.seats || e.tied) on = (e.dead || e.seats || e.tied).indexOf(i) >= 0;
        if (talk(e) && e.claim && e.claim.results) on = on || e.claim.results.some(function (r) { return r.s === i; });
        if (on) out.push(k);
      });
      return out;
    };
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

  return { view: view, card: card, cards: cards, stories: stories, pledge: pledge, charged: charged, cases: cases, turned: turned, claims: claims, look: look, heard: heard, floor: floor, spoken: spoken, table: table, hears: hears, board: board, proven: proven, bounds: bounds, claimed: claimed, spared: spared };
})();
