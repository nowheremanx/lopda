/* The screens and the clock. One round: the card (10 s), the pitch (60 s), three questions (20 s each), the marks, one line
   to fix, a second go (30 s). The next question is fetched while the player is still answering the last one, so the panel
   never leaves a pause to think in. No sound plays while the player talks: the phone would hear it. */
var LANG = PAD.lang === 'en' ? 'en' : 'zh', T = PD_TEXT[LANG];
var SEC = { card: 10, pitch: 60, answer: 20, again: 30 }, LEAD = 6, CLOSE = 700;
var R = null, view = '', call = null, clock = null, seen = [], games = [], best = 0, last = null, micOk = false;
function $(id) { return document.getElementById(id); }
function fmt(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }); }
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function gong() { PAD.sfx({ wave: 'triangle', from: 330, to: 220, ms: 700, attack: 2, decay: 690, vol: 0.9 }); }

/* ---------- one page at a time: a picture, a scrolling middle, the buttons ---------- */
function page(name, o) {
  view = name;
  $('talk').hidden = true; $('page').hidden = false;
  $('art').hidden = !o.art; if (o.art) PD_ART.put($('art'), o.art);
  var m = $('main'); m.textContent = ''; m.scrollTop = 0;
  (o.body || []).forEach(function (e) { if (e) m.appendChild(e); });
  var f = $('foot'); f.textContent = ''; f.hidden = !(o.buttons && o.buttons.length);
  (o.buttons || []).forEach(function (b, i) {
    if (!b) return;
    var x = el('button', b.main ? 'main' : '', b.text); x.type = 'button';
    x.addEventListener('click', function () { PAD.sfx('tap'); b.act(); });
    f.appendChild(x);
  });
}
function leave(on) {
  if (PAD.guard) PAD.guard(on ? T.keep : null);
  PAD.off('back', home);
  if (view !== 'home') PAD.on('back', home);
}
function stopAll() { if (clock) { clearTimeout(clock); clock = null; } if (call) { call.stop(); call = null; } }

/* ---------- the first screen ---------- */
function home() {
  stopAll(); if (R && R.next && R.next.stop) R.next.stop();
  R = null;
  var ai = el('p', 'note', ''), setup = { text: T.setup, act: function () { PAD.ai.openSettings(); } };
  function show(needs) {
    page('home', { art: PD_ART.panel({}), body: [el('h1', '', T.title), el('p', '', T.intro), el('p', '', T.how), last === null ? null : el('p', 'note', fmt(T.best, { b: best, l: last })), ai, row([[T.mic, tryMic]])],
      buttons: [{ text: T.go, main: true, act: function () { if (micOk) draw(); else tryMic(); } }, { text: T.demo, act: demo }, needs ? setup : null] });
    leave(false);
  }
  show(false);
  LoAgents.status().then(function (s) {
    if (view !== 'home') return;
    var ready = s.state === 'ready' || s.state === 'busy';
    ai.textContent = ready ? T.ai : T.noai;
    if (!ready && PAD.ai && PAD.ai.openSettings) show(true);
  });
}

/* a row of buttons inside the page: [[text, act, main]] */
function row(list) {
  var d = el('div', 'row');
  list.forEach(function (b) { var x = el('button', b[2] ? 'main' : '', b[0]); x.type = 'button'; x.addEventListener('click', function () { PAD.sfx('tap'); b[1](x); }); d.appendChild(x); });
  return d;
}
/* the microphone, once before the first round and any time after: the only page where the player sees what the phone heard.
   Everything stays at the top, above the keyboard. */
function tryMic() {
  stopAll();
  var f = el('textarea', 'mic'), says = el('p', '', T.micHow), timer = 0;
  f.rows = 2; f.spellcheck = false; f.placeholder = T.tapTalk; f.setAttribute('aria-label', T.tapTalk);
  f.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (view !== 'mic' || !PD.squash(f.value)) return;
      var m = PD.match(T.micLine, f.value, LANG);
      says.textContent = m >= 0.8 ? T.micGood : m >= 0.4 ? T.micSome : T.micBad;
      PAD.sfx(m >= 0.8 ? 'ok' : 'miss');
    }, 1200);
  });
  function go() { clearTimeout(timer); f.blur(); if (!micOk) { micOk = true; save(); } draw(); }
  page('mic', { body: [el('p', 'q', T.micLine), f, says, row([[T.go, go, true], [T.micAgain, function () { f.value = ''; says.textContent = T.micHow; f.focus(); }]])] });
  leave(false);
  try { f.focus(); } catch (e) {}
}

/* ---------- the card ---------- */
function facts(item) {
  var t = item[LANG], box = el('div', 'card'), c = el('canvas', 'item'), d = el('div', 'txt');
  PD_ART.put(c, PD_ART.item(item.id));
  d.appendChild(el('b', '', t.n)); d.appendChild(el('span', 'price', PD.money(item, LANG)));
  box.appendChild(c); box.appendChild(d);
  return [box, el('p', '', T.good + t.good), el('p', '', T.bad + t.bad), el('p', 'note', t.fact)];
}
function draw() {
  stopAll();
  var item = PD.pickItem(seen, Math.random());
  seen = seen.filter(function (x) { return x !== item.id; }).concat(item.id).slice(-(PD_ITEMS.length - 1));
  R = { id: 'g' + Date.now().toString(36), lang: LANG, item: item, sec: SEC.pitch, pitch: '', used: 0, qa: [], bad: [], ai: false, usage: { calls: 0, tok: 0 }, v: null };
  save();
  var r = R, n = SEC.card, tick = el('p', 'note', fmt(T.auto, { n: n }));
  LoAgents.status().then(function (s) { r.ai = s.state === 'ready' || s.state === 'busy'; });
  page('card', { body: [el('p', 'note', T.today)].concat(facts(item), tick), buttons: [{ text: T.start, main: true, act: pitch }] });
  leave(true);
  (function down() { clock = setTimeout(function () { if (R !== r || view !== 'card') return; n--; if (n <= 0) { pitch(); return; } tick.textContent = fmt(T.auto, { n: n }); down(); }, 1000); })();
}

/* ---------- talking: everything sits in the top 230 px, the phone's keyboard covers the rest ---------- */
/* o: {sec, head, sub (a question) | keys, done, art, then(text, seconds)}. The clock starts with the first word, or after LEAD
   seconds without one. The words go into a field nobody can read, not even the player. */
function talk(o) {
  stopAll();
  view = 'talk';
  $('page').hidden = true; $('talk').hidden = false;
  $('who').textContent = o.head; $('ask').textContent = o.sub || ''; $('ask').hidden = !o.sub;
  $('keys').textContent = ''; $('keys').hidden = !o.keys;
  (o.keys || []).forEach(function (k) { $('keys').appendChild(el('span', '', k)); });
  $('done').textContent = o.done; $('done').disabled = false; $('mis').textContent = T.mis; $('mis').hidden = !o.mis;
  $('talk').classList.toggle('asked', !!o.sub);
  PD_ART.put($('stage'), o.art);
  var f = $('words'), r = R, begun = 0, open = Date.now(), over = false;
  f.value = ''; f.disabled = false;
  function paint() {
    var left = begun ? Math.max(0, o.sec - Math.floor((Date.now() - begun) / 1000)) : o.sec, n = PD.count(f.value, LANG);
    $('left').textContent = left; $('heard').textContent = fmt(T.heard, { n: n });
    $('cover').textContent = n ? T.listening : o.sub ? T.tapAnswer : T.tapTalk;
    $('talk').classList.toggle('hot', !!begun && left <= 10 && left % 2 === 0);
    return left;
  }
  function end() {
    if (over) return; over = true;
    var used = begun ? Math.min(o.sec, Math.round((Date.now() - begun) / 1000)) : 0;
    clearTimeout(clock); $('done').disabled = true; $('talk').classList.remove('hot'); $('cover').textContent = T.time;
    f.blur();
    /* dictation hands over its last words a moment after the keyboard goes */
    clock = setTimeout(function () { if (R !== r) return; var text = PD.tidy(f.value, 1500); f.value = ''; f.disabled = true; o.then(text, used); }, CLOSE);
  }
  function step() {
    if (R !== r || over) return;
    if (!begun && (f.value || Date.now() - open >= LEAD * 1000)) begun = Date.now();
    if (paint() <= 0 && begun) { end(); return; }
    clock = setTimeout(step, 200);
  }
  talk.mis = function () { if (over) return; over = true; f.blur(); f.value = ''; o.mis(); };
  talk.end = end; talk.heard = function () { if (!over) { if (!begun && f.value) begun = Date.now(); paint(); } };
  step();
  try { f.focus(); } catch (e) {}
}
function pitch() {
  gong();
  talk({ sec: SEC.pitch, head: R.item[LANG].n + ' · ' + PD.money(R.item, LANG), keys: R.item[LANG].keys, done: T.done, art: PD_ART.panel({}),
    then: function (text, used) {
      R.pitch = text; R.used = used;
      if (PD.thin(text, used, LANG)) thin(); else face();
    } });
}
/* a minute of talking and a handful of words: the panel would ask nonsense, so ask first whose fault it was */
function thin() {
  var r = R;
  page('thin', { art: PD_ART.panel({}), body: [el('p', '', fmt(T.thin, { s: r.used, n: PD.count(r.pitch, LANG) })), r.pitch ? el('p', 'q', mk(r.pitch)) : null, el('p', '', T.thinHow)],
    buttons: [{ text: T.thinAgain, main: true, act: pitch }, { text: T.thinGo, act: face }] });
  leave(true);
}
/* the panel begins: the first question is on the card, the second is being worked out */
function face() { R.qa = [{ who: 'aun', q: '', ask: R.item[LANG].q[0], text: R.item[LANG].q[0], a: '' }]; fetchNext(1); question(0); }

/* ---------- the panel's questions ---------- */
function spend(r, x) { if (x && x.usage && x.via) { r.usage.tok += (x.usage['in'] || 0) + (x.usage.out || 0); r.usage.calls += x.tries || 0; } }
/* question n + 1 is worked out while question n is being answered */
function fetchNext(n) {
  var r = R, c = PD.questionCall(r, n), p;
  if (!r.ai || !PD.squash(r.pitch + (n === 2 ? r.qa[0].a : ''))) p = Promise.resolve({ value: c.fallback() });
  else {
    var a = LoAgents.ask(c); r.next = a;
    p = a.then(function (x) { spend(r, x); return x; }, function () { return { value: c.fallback() }; });
  }
  r.ready = p.then(function (x) { r.next = null; var v = x.value; return { who: n === 1 ? 'inv' : 'buy', q: v.q, ask: v.ask, k: v.k, text: (v.q ? fmt(T.you, { q: v.q }) : '') + v.ask, a: '' }; });
}
function question(i) {
  var r = R, x = r.qa[i], mood = {}; mood[x.who] = -1;
  PAD.sfx('hit');
  /* a quote the player never said: that piece is struck out, and another question comes with a fresh clock */
  function mis() { r.bad.push(x.q); x.ask = x.text = PD.spare(r); x.q = ''; x.k = 'bank'; question(i); }
  talk({ mis: x.q ? mis : null, sec: SEC.answer, head: T.judge[x.who] + ' ' + (i + 1) + '/3', sub: x.text, done: T.doneA, art: PD_ART.panel({ on: x.who, talk: true, mood: mood }),
    then: function (text) {
      x.a = text;
      if (i === 2) { judge(); return; }
      waiting(i === 0 ? 'inv' : 'buy');
      r.ready.then(function (nx) {
        if (R !== r) return;
        r.qa.push(nx);
        if (i === 0) fetchNext(2);
        question(i + 1);
      });
    } });
}
function waiting(who) {
  var p = el('p', 'wait', T.wait[who]);
  page('wait', { art: PD_ART.panel(who === 'all' ? { mood: { inv: -1, aun: -1, buy: -1 } } : { on: who }), body: [p] });
  leave(true);
}

/* ---------- the marks ---------- */
function judge() {
  var r = R;
  if (!r.ai) { self(); return; }
  waiting('all');
  var a = LoAgents.ask(PD.verdictCall(r)); call = a;
  a.then(function (x) {
    call = null; if (R !== r) return; spend(r, x);
    if (!x.value) { failed(x.why); return; }
    r.v = x.value; result(true);
  }, function () { call = null; if (R === r) failed('offline'); });
}
function failed(why) {
  PAD.sfx('err');
  page('fail', { art: PD_ART.panel({}), body: [el('p', '', fmt(T.fail, { w: T.why[why] || T.why.other }))], buttons: [{ text: T.retry, main: true, act: judge }, { text: T.self, act: self }] });
}
/* no AI, or it failed: the player's own words next to four plain questions */
function self() {
  var r = R, picks = {}, body = [el('h2', '', T.selfT), el('p', 'note', T.selfHint)], first = PD.opening(r.pitch, LANG);
  function finish() {
    var v = { by: 'self' }; PD.DIMS.forEach(function (d) { v[d] = { lv: picks[d], q: d === 'open' ? first : '', say: '' }; });
    r.v = v; var w = PD.tipFor(v); v.fix = w ? { q: '', to: T.tip[w], d: w } : null; result(true);
  }
  PD.DIMS.forEach(function (d) {
    body.push(el('h3', '', T.dim[d]));
    if (d === 'open') body.push(el('p', 'q', mk(first || T.nothing)));
    body.push(el('p', '', fmt(T.selfQ[d], { b: r.item[LANG].bad })));
    var row = el('div', 'row');
    T.selfA[d].forEach(function (t, k) {
      var b = el('button', '', t); b.type = 'button';
      b.addEventListener('click', function () {
        PAD.sfx('tick'); picks[d] = k * 2; row.children && [].forEach.call(row.children, function (c) { c.classList.toggle('main', c === b); });
        if (PD.DIMS.every(function (x) { return picks[x] !== undefined; })) finish();
      });
      row.appendChild(b);
    });
    body.push(row);
  });
  body.push(said(r));
  page('self', { body: body });
  leave(true);
}
function mk(s) { return LANG === 'en' ? '\u201c' + s + '\u201d' : '「' + s + '」'; }
function bars(lv) { var s = ''; for (var i = 0; i < 4; i++) s += i < lv ? '■' : '□'; return s; }
function said(r) {
  var box = el('div', 'said');
  box.appendChild(el('h3', '', T.said)); box.appendChild(el('p', '', r.pitch || T.nothing));
  box.appendChild(el('p', 'note', fmt(T.used, { s: r.used, n: PD.count(r.pitch, LANG) })));
  r.qa.forEach(function (x) { box.appendChild(el('p', 'note', T.short[x.who] + (LANG === 'en' ? ': ' : '：') + x.text)); box.appendChild(el('p', '', x.a || T.nothing)); });
  return box;
}
function result(fresh) {
  var r = R, v = r.v, t = PD.total(v), k = PD.rank(t), mark = {}, mood = {}, miss = false, body = [], rows = [], fx = null;
  PD.DIMS.forEach(function (d) { var j = PD.WHO[d]; if (j !== 'all' && v[d]) { mark[j] = v[d].lv; mood[j] = v[d].lv >= 3 ? 1 : v[d].lv <= 1 ? -1 : 0; } if (!v[d]) miss = true; });
  var top = el('div', 'total'); top.appendChild(el('b', '', fmt(v.by === 'self' ? T.selfSum : T.score, { n: t }))); body.push(top);
  body.push(el('p', '', T.rank[k]));
  if (r.demo) body.push(el('p', 'note', T.demoNote));
  if (v.fix) {
    fx = el('div', 'fix'); fx.appendChild(el('h3', '', v.fix.q ? T.fixT : T.dim[v.fix.d || PD.weakest(v)]));
    if (v.fix.q) fx.appendChild(el('p', 'q', T.from + v.fix.q));
    fx.appendChild(el('p', '', (v.fix.q ? T.to : '') + v.fix.to)); body.push(fx);
  }
  PD.DIMS.forEach(function (d) {
    var m = v[d], row = el('div', 'dim'), h = el('p', 'h', '');
    h.appendChild(el('b', '', T.dim[d])); h.appendChild(el('span', 'bar', m ? bars(m.lv) : T.none)); h.appendChild(el('span', 'note', T.short[PD.WHO[d]]));
    row.appendChild(h);
    if (m && m.q) row.appendChild(el('p', 'q', mk(m.q)));
    if (m && m.say) row.appendChild(el('p', '', m.say));
    if (r.second && r.second.d === d) row.appendChild(el('p', 'now', bars(r.second.was) + ' → ' + bars(r.second.lv) + ' ' + (r.second.lv > r.second.was ? T.up : r.second.lv < r.second.was ? T.down : T.same) + (r.second.say ? (LANG === 'en' ? '. ' : '。') + r.second.say : '')));
    rows.push(row); body.push(row);
  });
  if (miss) body.push(el('p', 'note', T.failBits));
  body.push(said(r));
  if (!r.demo) body.push(r.off ? el('p', 'note', T.offDone) : row([[T.off, function (b) { if (r.off) return; r.off = true; dropScore(r); b.disabled = true; b.textContent = T.offDone; }]]));
  if (!r.demo) body.push(el('p', 'note', r.usage.calls ? fmt(T.cost, { c: r.usage.calls, t: r.usage.tok }) : T.costNo));
  page('result', { art: PD_ART.panel({ mark: mark, mood: mood }), body: body, buttons: r.demo ? [{ text: T.go, main: true, act: draw }, { text: T.home, act: home }]
    : [r.second || !PD.canRise(v) ? null : { text: T.again, main: true, act: again }, { text: T.next, main: !!r.second || !PD.canRise(v), act: draw }] });
  leave(false);
  if (fresh) {
    /* the marks land one by one */
    rows.forEach(function (x, i) { x.classList.add('late'); setTimeout(function () { if (R !== r) return; x.classList.remove('late'); if (view === 'result') PAD.sfx('hit'); }, 350 + i * 450); });
    setTimeout(function () { if (R === r && view === 'result') PAD.sfx(k >= 3 ? 'win' : k <= 0 ? 'lose' : 'coin'); }, 350 + rows.length * 450 + 150);
    if (fx) { fx.classList.add('late'); setTimeout(function () { fx.classList.remove('late'); }, 350 + rows.length * 450); }
    if (!r.demo) { keepScore(r, t); if (r.usage.calls && PAD.ai) PAD.ai.endGame(r.id); }
  }
}

/* ---------- the second go ---------- */
function again() {
  var r = R, d = PD.weakest(r.v), v = r.v;
  page('again', { body: [el('h2', '', fmt(T.againT, { d: T.dim[d] })), v.fix && v.fix.q ? el('p', 'q', T.from + v.fix.q) : null, v.fix ? el('p', '', (v.fix.q ? T.to : '') + v.fix.to) : null, v.by === 'ai' ? el('p', '', T.tip[d]) : null],
    buttons: [{ text: T.start, main: true, act: function () {
      gong();
      talk({ sec: SEC.again, head: fmt(T.againT, { d: T.dim[d] }), keys: r.item[LANG].keys, done: T.done, art: PD_ART.panel({ on: PD.WHO[d] }), then: function (text) { second(r, d, text); } });
    } }] });
  leave(false);
}
function second(r, d, text) {
  var was = r.v[d] ? r.v[d].lv : 0;
  function set(lv, say) { r.second = { d: d, was: was, lv: lv, say: say || '', text: text }; result(false); PAD.sfx(lv > was ? 'win' : 'miss'); }
  if (r.v.by !== 'ai') {
    var row = el('div', 'row');
    T.selfA[d].forEach(function (t, k) { var b = el('button', '', t); b.type = 'button'; b.addEventListener('click', function () { set(k * 2); }); row.appendChild(b); });
    page('self2', { body: [el('h2', '', T.dim[d]), el('p', 'q', mk(text || T.nothing)), el('p', '', fmt(T.selfQ[d], { b: r.item[LANG].bad })), row] });
    return;
  }
  waiting('all');
  var a = LoAgents.ask(PD.againCall(r, d, text)); call = a;
  a.then(function (x) {
    call = null; if (R !== r) return; spend(r, x);
    if (x.value) set(x.value.lv, x.value.say); else result(false);
    if (PAD.ai) PAD.ai.endGame(r.id);
  }, function () { call = null; if (R === r) result(false); });
}

/* ---------- the example, the save ---------- */
function demo() {
  var d = PD_DEMO[LANG], item = PD_ITEMS.filter(function (p) { return p.id === d.item; })[0], v = { by: 'demo' }, k;
  for (k in d.v) v[k] = d.v[k];
  R = { id: 'demo', demo: true, lang: LANG, item: item, pitch: d.pitch, used: d.sec, usage: { calls: 0, tok: 0 }, v: v,
    qa: d.qa.map(function (x) { return { who: x.who, q: x.q, ask: x.ask, text: (x.q ? fmt(T.you, { q: x.q }) : '') + x.ask, a: x.a }; }) };
  result(true);
}
/* the phone heard it wrong: the round leaves the record as if it had not been played */
function dropScore(r) { if (r.kept) { games = r.kept.games; best = r.kept.best; last = r.kept.last; save(); } }
function keepScore(r, t) {
  r.kept = { games: games.slice(), best: best, last: last };
  last = t; best = Math.max(best, t);
  games.push({ p: r.item.id, at: Date.now(), t: t, by: r.v.by, k: PD.RUBRIC, lv: PD.DIMS.map(function (d) { return r.v[d] ? r.v[d].lv : null; }) });
  games = games.slice(-20); save();
}
function save() { PAD.save({ v: 1, seen: seen, games: games, best: best, mic: micOk }); }

$('words').addEventListener('input', function () { if (talk.heard) talk.heard(); });
$('mis').addEventListener('click', function () { PAD.sfx('tap'); if (talk.mis) talk.mis(); });
$('done').addEventListener('click', function () { PAD.sfx('tap'); talk.end(); });
PAD.load().then(function (d) {
  if (d && d.v === 1) { seen = d.seen || []; games = d.games || []; best = d.best || 0; micOk = !!d.mic; last = games.length ? games[games.length - 1].t : null; }
  home();
}, home);
