/* 玄机阁's pages for the AI reading: writing the matter down, the old book's page while the shopkeeper thinks, the
   reading, one more question, and the pages that step out of the shop (doctor, lawyer, money, danger). HTML, laid over the
   canvas, because they hold what the player types and what a model says, any characters of any length (UI.md, first
   table). The framed page of the book is the exception: its characters are the app's own, so it is drawn in the pixel
   font, in columns, and nothing a model wrote ever goes inside the frame.
   Without PAD.ai.choose (runtime 1.22.24) none of this shows and the hexagram page is what it was.
   app.js makes it once, as JIE, after its game: it uses app.js's game, T, sfx and, only when called, guaState,
   todayKey(), syncMotion(), tossGuaLine(), guaNoteText() and backToCounter().
   MIT License. Copyright (c) 2026 Haowei Wu. */
function makeReading() {
  "use strict";
  var AI = typeof PAD !== "undefined" && PAD.ai && typeof PAD.ai.choose === "function" ? PAD.ai : null;
  var LANG = game.lang === "en" ? "en" : "zh";
  var st = { q: "", a: null, turns: [], noted: 0 }, loaded = false, failed = false, day = "";
  var state = "", line = null;        /* PAD.ai.status().state, and the line the player picked, if any */
  var root = null, main = null, page = "", items = [], sel = -1, area = null, prime = null;
  var turn = null, asked = null, draft = "", eraseArmed = false, noteBusy = false;

  /* ---- the player's line ---- */
  function refresh() {
    if (!AI) return Promise.resolve();
    return AI.status().then(function (s) {
      state = s.state;
      return AI.lines().then(function (l) { line = l[0] || null; });
    }).then(function () { menu(); label(); }, function () { state = ""; line = null; });
  }
  /* no AI picked: nothing about it on the pages, one row in the ⋯ menu to change one's mind */
  function offered() { return !!AI && state !== "" && state !== "off"; }
  function menu() { if (AI && typeof PAD.menu === "function") PAD.menu([{ id: "line", text: T({ zh: "AI 线路", en: "AI line" }) }]); }
  function choose() { if (AI && !turn) AI.choose().then(refresh, function () {}); }
  /* about 1,300 tokens out and 300 back for a reading, measured on the prompt's length, so rounded up */
  function price() {
    var c = line && LoAgents.estimate([line], { "in": 1500, out: 400 });
    if (!c) return "";
    var words = LANG === "en" ? { cur: "USD", small: ", under a cent a reading", whole: ", about ${n} a reading" } :
      { cur: "CNY", small: "，解一次不到一分钱", whole: "，解一次约 {n} 元" };
    return LoAgents.money(c, words, false);
  }
  function lineText() {
    if (line) return T({ zh: "发给 ", en: "Goes to " }) + line.name + price() + " →";
    return T(state === "nokey" ? { zh: "还没有 AI 线路 →", en: "No AI line yet →" } : { zh: "发给谁：点了会先问你 →", en: "Goes to: you will be asked first →" });
  }
  function label() { var b = root && root.querySelector("[data-k=line]"); if (b) b.textContent = lineText(); }

  /* ---- what is kept: today's matter and reading, with today's cast, and nothing of other days ---- */
  function forget() { st = { q: "", a: null, turns: [], noted: 0 }; draft = ""; eraseArmed = false; }
  function save() {
    if (failed || typeof PAD.save !== "function") return;
    try {
      if (!st.q && !st.a) PAD.remove("jie");
      else PAD.save("jie", { v: 1, day: day, q: st.q, a: st.a, turns: st.turns, noted: st.noted });
    } catch (e) {}
  }
  function load() {
    day = todayKey();
    if (!AI || typeof PAD.load !== "function") { loaded = true; return; }
    var r;
    try { r = PAD.load("jie"); } catch (e) { failed = loaded = true; return; }
    Promise.resolve(r).then(function (d) {
      var s = ASK.saved(d, todayKey());
      if (s) st = s;
      else if (d && d.v === 1) { try { PAD.remove("jie"); } catch (e) {} }   /* another day's: the page is taken away */
      loaded = true;
    }, function () { failed = loaded = true; });
    refresh();
  }
  /* midnight, or a new cast: app.js calls this when the day's cast is cleared */
  function newDay() {
    if (day === todayKey()) return;
    day = todayKey();
    if (st.q || st.a) { forget(); save(); }
    if (page) close();
  }

  /* ---- building a page ---- */
  var CSS = "#jie{position:fixed;left:0;top:0;right:0;bottom:0;display:flex;flex-direction:column;background:#a3ad7e;color:#1f2a14;" +
    "font:16px/1.6 ui-monospace,Menlo,'PingFang SC','Noto Sans SC',monospace;-webkit-text-size-adjust:100%;touch-action:manipulation;z-index:5}" +
    "#jie *{box-sizing:border-box}#jie h1{flex:none;margin:0;font-size:16px;line-height:32px;text-align:center;background:#1f2a14;color:#a3ad7e}" +
    "#jie main{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:10px 14px 14px;outline:none}" +
    "#jie p{margin:0 0 10px;overflow-wrap:anywhere}#jie .dim{color:#4a5a32;font-size:13px;line-height:1.5}" +
    "#jie textarea{display:block;width:100%;height:68px;margin:0;padding:6px 10px;border:2px solid #1f2a14;border-radius:0;background:#a3ad7e;color:#1f2a14;font:inherit;line-height:1.5;resize:none;-webkit-user-select:text;user-select:text}" +
    "#jie textarea::placeholder{color:#4a5a32}#jie button{display:block;width:100%;min-height:44px;margin:8px 0 0;padding:4px 6px;border:1px solid #1f2a14;border-radius:0;background:#a3ad7e;color:#1f2a14;font:inherit;line-height:1.3;touch-action:manipulation;cursor:pointer}" +
    "#jie button.ink{background:#1f2a14;color:#a3ad7e;font-weight:700}#jie button.row{border:0;text-align:left;font-size:13px;padding:4px 0;text-decoration:underline;text-underline-offset:4px}#jie p.warn{margin:8px 0 4px}" +
    "#jie button:focus,#jie textarea:focus{outline:none}#jie .on{outline:2px solid #1f2a14;outline-offset:2px}" +
    "#jie .keys{display:flex;gap:6px;margin-top:4px}#jie .keys button{flex:1;margin:0;padding:4px 0}#jie .two{display:flex;gap:8px}#jie .two button:last-child{flex:0 0 38%}" +
    "#jie .ask{border-left:4px solid #1f2a14;padding-left:9px}#jie canvas{display:block;margin:4px auto 10px;image-rendering:pixelated;image-rendering:crisp-edges}" +
    "#jie .view{font-size:19px;line-height:1.45;font-weight:700;margin:12px 0 8px}#jie .step{border:1px solid #1f2a14;padding:8px 10px}#jie .step b{display:block;font-size:13px}" +
    "#jie hr{border:0;border-top:1px dashed #4a5a32;margin:14px 0 10px}#jie .tel b{font-size:19px}#jie .dots{text-align:center;letter-spacing:6px}";

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(tag, cls, text, to) { var e = el(tag, cls, text); (to || main).appendChild(e); return e; }
  function key(text, cls, fn, to, name) {
    var b = add("button", cls, text, to);
    b.type = "button"; if (name) b.setAttribute("data-k", name);
    b.addEventListener("click", function () { fn(b); });
    items.push(b);
    if (cls === "ink") prime = b;
    return b;
  }
  function open(name, title) {
    if (!root) {
      document.head.appendChild(el("style", "", CSS));
      root = el("div"); root.id = "jie";
      document.body.appendChild(root);
    }
    if (page !== name) eraseArmed = false;
    page = name; items = []; sel = -1; area = null; prime = null;
    root.textContent = ""; root.style.display = "flex";
    root.appendChild(el("h1", "", title));
    main = el("main"); root.appendChild(main);
    game.g.clip();
    syncMotion();
  }
  function close() {
    stop();
    if (area) area.blur();
    page = ""; asked = null;
    if (root) { root.textContent = ""; root.style.display = "none"; }
    syncMotion();
  }
  /* the shop's line about itself. Two forms: before anything is asked, and under every reading (and in a note) */
  var WARN = T({ zh: "掌柜是 AI 扮的，图个吉利，别太当真。看病、官司、花钱的事，不能拿这个当依据。",
    en: "The shopkeeper is an AI, here for luck and fun. Never decide health, legal or money matters by it." });
  var UNDER = T({ zh: "框里是《周易》原文，框外是 AI 说的。图个吉利，别当看病、官司、花钱的依据。",
    en: "In the frame: the old book's own words. The rest is AI, just for luck, never a basis for health, legal or money decisions." });

  /* ---- the old book's page ---- */
  var MASKS = {};
  function mask(ch) {
    /* lo-game has the pixel font to itself, so a character is drawn on its screen and read back, like the shop sign */
    if (MASKS[ch]) return MASKS[ch];
    var g = game.g, w = Math.max(1, g.measure(ch)), on = [], x, y;
    g.clip(); g.clear(g.PAPER); g.text(ch, 0, 0, { color: g.INK });
    for (y = 0; y < 13; y++) for (x = 0; x < w; x++) if (g.get(x, y) === g.INK) on.push(x, y);
    return (MASKS[ch] = on);
  }
  /* columns of `per` characters, right to left; a stop is a small mark beside its character, not a cell of its own */
  function columns(lines, per) {
    var cols = [];
    ASK.passages(lines).forEach(function (m) {
      var body = [], i, ch;
      for (i = 0; i < m.text.length; i++) {
        ch = m.text.charAt(i);
        if (/[，。；：、！？]/.test(ch)) { if (body.length) body[body.length - 1].stop = ch === "。" ? 2 : 1; }
        else body.push({ ch: ch, stop: 0 });
      }
      cols.push({ head: (m.gua + m.name).split("") });
      for (i = 0; i < body.length; i += per) cols.push({ body: body.slice(i, i + per) });
    });
    return cols;
  }
  var CELL = 13, COL = 17;
  function layout(lines, width, height) {
    var per = height < 420 ? 5 : 7, cols = columns(lines, per), most = Math.max(2, Math.floor((width - 12) / 2 / COL));
    while (cols.length > most && per < 20) cols = columns(lines, ++per);
    return { cols: cols, per: per, w: cols.length * COL + 6, h: per * CELL + 10 };
  }
  function drawBook(lines) {
    var L = layout(lines, (root.clientWidth || 331) - 28, root.clientHeight || 359), w = L.w, h = L.h, px = new Uint8Array(w * h).fill(3);
    function put(x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; }
    function rect(x, y, rw, rh, c) { for (var j = 0; j < rh; j++) for (var i = 0; i < rw; i++) put(x + i, y + j, c); }
    function word(ch, x, y, c) { var m = mask(ch); for (var i = 0; i < m.length; i += 2) put(x + m[i], y + m[i + 1], c); }
    rect(0, 0, w, 1, 0); rect(0, h - 1, w, 1, 0); rect(0, 0, 1, h, 0); rect(w - 1, 0, 1, h, 0);
    rect(2, 2, w - 4, 1, 1); rect(2, h - 3, w - 4, 1, 1); rect(2, 2, 1, h - 4, 1); rect(w - 3, 2, 1, h - 4, 1);
    L.cols.forEach(function (c, i) {
      var x = w - 3 - (i + 1) * COL;
      if (i) rect(x + COL - 1, 3, 1, h - 6, 2);
      if (c.head) {
        rect(x + 1, 4, COL - 3, c.head.length * CELL + 2, 0);
        c.head.forEach(function (ch, j) { word(ch, x + 2, 5 + j * CELL, 3); });
      } else c.body.forEach(function (b, j) {
        var y = 5 + j * CELL;
        word(b.ch, x + 1, y, 0);
        if (b.stop === 1) rect(x + 14, y + 10, 1, 2, 0);
        else if (b.stop === 2) { rect(x + 13, y + 10, 2, 1, 0); rect(x + 13, y + 12, 2, 1, 0); put(x + 12, y + 11, 0); put(x + 15, y + 11, 0); }
      });
    });
    var cv = add("canvas"), ctx, img, i, t;
    cv.width = w; cv.height = h; cv.style.width = w * 2 + "px"; cv.style.height = h * 2 + "px";
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", ASK.passages(lines).map(function (m) { return m.gua + m.name + "：" + m.text; }).join(" "));
    ctx = cv.getContext("2d"); img = ctx.createImageData(w, h);
    var RGB = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]];
    for (i = 0; i < px.length; i++) { t = RGB[px[i]]; img.data[i * 4] = t[0]; img.data[i * 4 + 1] = t[1]; img.data[i * 4 + 2] = t[2]; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }

  /* ---- writing ---- */
  var CHIPS = [
    { k: { zh: "工作", en: "Work" }, q: { zh: "工作上，我现在该怎么走？", en: "At work, which way should I go now?" } },
    { k: { zh: "感情", en: "Love" }, q: { zh: "感情上，我该留心什么？", en: "In love, what should I mind?" } },
    { k: { zh: "学业", en: "Study" }, q: { zh: "学业上，劲该往哪儿使？", en: "In my studies, where should my effort go?" } },
    { k: { zh: "家里", en: "Home" }, q: { zh: "家里的事，我该怎么处？", en: "At home, how should I handle things?" } },
    { k: { zh: "今天", en: "Today" }, q: { zh: "今天这一天，我该留心什么？", en: "What should I mind today?" } }
  ];
  function field(value, ph) {
    area = add("textarea");
    area.maxLength = ASK.Q_MAX; area.value = value; area.placeholder = ph; area.setAttribute("aria-label", ph);
    area.addEventListener("input", function () { draft = area.value; });
    area.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); area.blur(); } });
    items.push(area);
  }
  function chips() {
    var row = add("div", "keys");
    CHIPS.forEach(function (c) { key(T(c.k), "", function () { draft = area.value = T(c.q); sfx("tap"); }, row); });
  }
  function figure() {
    var p = YI.primary(guaState.lines), c = YI.changed(guaState.lines);
    return LANG === "en" ? p.number + " " + p.short + (c ? ", lines " + YI.changingLines(guaState.lines).join(" ") + ", to " + c.number + " " + c.short : ", no changing line") :
      p.short + (c ? "，动" + ASK.moving(guaState.lines).join("、") + "，变" + c.short : "，没有动爻");
  }
  /* before the cast: the matter first, then the coins. Nothing is sent from here, and an empty page is an answer too */
  function before() {
    open("before", T({ zh: "先说事，再起卦", en: "First the matter, then the cast" }));
    add("p", "", T({ zh: "想问什么？不想写就放在心里。", en: "What is on your mind?" })).style.marginBottom = "4px";
    field(draft || st.q, T({ zh: "比如：要不要换个工作", en: "Write it, or just hold it in mind" }));
    add("p", "dim", T({ zh: "不想打字就点一个", en: "Or pick one" })).style.margin = "6px 0 0";
    chips();
    key(T({ zh: "起卦", en: "Cast" }), "ink", function () { settle(false); });
    add("p", "dim warn", WARN);
    add("p", "dim", T({ zh: "写下的只留在这台机器上，请掌柜解时才发出去。", en: "What you write stays on this device until you ask the shopkeeper." }));
    focusOn(items.indexOf(prime));
  }
  /* after it, for one who kept the matter in mind and now wants a reading */
  function after() {
    open("after", T({ zh: "请掌柜解卦", en: "Ask the shopkeeper" }));
    add("p", "", T({ zh: "起卦时心里想的是什么事？", en: "What did you have in mind when you cast?" })).style.marginBottom = "4px";
    field(draft || st.q, T({ zh: "比如：要不要换个工作", en: "Say: should I change jobs" }));
    add("p", "dim", T({ zh: "不想打字就点一个", en: "Or pick one" })).style.margin = "6px 0 0";
    chips();
    key(T({ zh: "请掌柜解", en: "Ask" }), "ink", function () { settle(false); });
    key(lineText(), "row", function () { sfx("tap"); choose(); }, null, "line");
    add("p", "dim warn", WARN);
    focusOn(items.indexOf(prime));
  }
  function more() {
    draft = "";
    open("more", T({ zh: "再问一句", en: "Ask once more" }));
    add("p", "ask", st.a.kind === "gua" ? st.a.view : st.q);
    field("", T({ zh: "接着刚才的，还想问什么", en: "Going on from that, what else" }));
    key(T({ zh: "问掌柜", en: "Ask" }), "ink", function () {
      var q = ASK.clean(area.value);
      if (!q) { sfx("err"); focusOn(items.indexOf(area)); return; }
      if (ASK.danger(q)) { danger(false); return; }
      send(q);
    });
    key(lineText(), "row", function () { sfx("tap"); choose(); }, null, "line");
    focusOn(items.indexOf(area));
  }
  /* the written matter is looked at on this machine first, wherever it was written */
  function settle(sure) {
    var q = ASK.clean(area ? area.value : draft), pre = guaState.lines.length < 6, topic = ASK.topicOf(q);
    if (ASK.danger(q)) { danger(false); return; }
    if (!q && !pre) { sfx("err"); focusOn(items.indexOf(area)); return; }
    if (topic && !sure) { draft = q; outside(topic, "", pre); return; }
    if (q !== st.q) { st = { q: q, a: null, turns: [], noted: 0 }; save(); }
    draft = "";
    if (pre) { close(); tossGuaLine(); }
    else send("");
  }

  /* ---- asking ---- */
  function stop() { if (turn) { var t = turn; turn = null; t.stop(); } }
  function send(q2) {
    if (turn || !AI) return;
    asked = { q2: q2 };
    wait();
    var tries = 0, words = [st.q, q2].concat(st.turns.map(function (t) { return t.q; }));
    var src = ASK.source(guaState.lines, words), mine;
    mine = turn = LoAgents.ask({
      messages: ASK.messages(guaState.lines, LANG, st.q, st.a, st.turns, q2),
      max: 900, game: "jie-" + day, who: "zhanggui", temperature: 0.8,
      validate: function (j) { return ASK.check(j, { lang: LANG, more: !!q2, source: src, last: ++tries > 1 }); },
      onRetry: function (t) { var d = root.querySelector(".again"); if (d) d.textContent = T({ zh: "线路不稳，第 " + t.n + " 次试", en: "The line is shaky, try " + t.n }); },
      fallback: function () { return null; }
    });
    turn.then(function (r) {
      if (turn !== mine) return;
      turn = null; refresh();
      if (r.via !== "ai") { cut(r.why); return; }
      if (r.value.kind === "danger") { danger(true); return; }
      if (q2) st.turns.push({ q: q2, a: r.value });
      else { st.a = r.value; st.turns = []; st.noted = 0; }
      save(); sfx("ok"); reading(!!q2);
    }, function (e) { if (turn === mine) { turn = null; cut(e && e.code); } });
  }
  function wait() {
    open("wait", T({ zh: "掌柜解卦", en: "The shopkeeper reads" }));
    add("p", "ask", T({ zh: "你问：", en: "You ask: " }) + (asked.q2 || st.q));
    drawBook(guaState.lines);
    var d = add("p", "dots", T({ zh: "掌柜对着这一页在想", en: "Thinking over this page" })); d.style.letterSpacing = "0"; d.setAttribute("role", "status");
    waitBox = add("p", "dots", "□□□"); waitAt = -1;
    add("p", "dim again", T({ zh: "框里是《周易》原文，先看看。", en: "In the frame: the old book's own words." })).style.textAlign = "center";
    main.scrollTop = 0;
  }
  var waitBox = null, waitAt = -1;
  var WHY = {
    denied: { zh: "好，没有发出去。", en: "All right, nothing was sent." },
    off: { zh: "你选了不用 AI，没有发出去。", en: "You picked no AI, so nothing was sent." },
    nokey: { zh: "掌柜要接上 AI 线路才能开口。这台掌机还没有。", en: "The shopkeeper needs an AI line, and this handheld has none yet." },
    over: { zh: "玄机阁的 AI 额度用完了，没解成。在设置的「用量与预算」里能改。", en: "Oracle has used its AI budget. You can change it in Settings, Use and budgets." },
    invalid: { zh: "AI 回了话，可是没按铺子的规矩来，没用上。", en: "The AI answered, but not by the shop's rules, so it was not used." },
    key: { zh: "线路的钥匙不对，没解成。", en: "The line's key was refused." },
    credit: { zh: "线路的余额不够，没解成。", en: "The line is out of credit." },
    rate: { zh: "那边说问得太勤，没解成。过一会儿再试。", en: "The provider says too many requests. Try again later." },
    stopped: { zh: "刚才停下了，没解成。", en: "That was stopped before an answer came." }
  };
  function cut(why) {
    var none = why === "nokey", again = asked;
    open("cut", T({ zh: "没解成", en: "No reading" }));
    sfx("err");
    add("p", "view", T(WHY[why] || { zh: "线路断了，没解成。", en: "The line broke, no reading came." }));
    add("p", "", T({ zh: "卦还在，写的话也还在。原文和铺子自带的解读照样能看。", en: "Your cast and your words are still here, and so are the old text and the shop's own notes." }));
    if (none && typeof AI.openSettings === "function") key(T({ zh: "去设置接一条", en: "Add one in Settings" }), "ink", function () { AI.openSettings(); });
    else if (why === "off" || why === "denied") key(T({ zh: "重新选线路", en: "Pick a line" }), "ink", function () { AI.choose().then(function (s) { return refresh().then(function () { if (page === "cut" && s.state === "ready") send(again ? again.q2 : ""); }); }, function () {}); });
    else if (!none) key(T({ zh: "再试一次", en: "Try again" }), "ink", function () { send(again ? again.q2 : ""); });
    key(T({ zh: "先不解了", en: "Not now" }), "", function () { sfx("tap"); back(); });
    focusOn(0);
  }

  /* ---- reading ---- */
  function say(a) {
    if (a.kind === "real") { add("p", "view", T(OUT[a.topic].head)); add("p", "", a.say); add("p", "step", T(OUT[a.topic].help)); }
    else add("p", "", a.say);
  }
  function reading(last) {
    var a = st.a, left, from = null;
    if (a.kind === "real") { outside(a.topic, a.say, false); return; }
    open("read", T({ zh: "掌柜解卦", en: "The shopkeeper reads" }));
    add("p", "ask", T({ zh: "你问：", en: "You asked: " }) + st.q);
    drawBook(guaState.lines);
    if (a.plain) add("p", "dim", T({ zh: "白话：", en: "In plain words: " }) + a.plain);
    add("p", "view", a.view);
    if (a.why) add("p", "", a.why);
    if (a.step) { var s = add("p", "step"); add("b", "", T({ zh: "这几天可以做", en: "A small thing to do" }), s); s.appendChild(document.createTextNode(a.step)); }
    if (a.limit) add("p", "", T({ zh: "卦里没有的：", en: "Not in the book: " }) + a.limit);
    st.turns.forEach(function (t) {
      from = add("hr");
      add("p", "ask", T({ zh: "你又问：", en: "You asked again: " }) + t.q);
      say(t.a);
    });
    add("p", "dim", UNDER);
    left = ASK.MORE_MAX - st.turns.length;
    if (left > 0) key(T({ zh: "再问一句（还能问" + (left === 2 ? "两" : "一") + "次）", en: "Ask once more (" + left + " left)" }), "ink", function () { sfx("tap"); more(); });
    else add("p", "", T({ zh: "今天这一卦问满了。蒙卦说「" + ASK.enough() + "」。", en: "That is all for this cast. Hexagram 4 itself says so: ask once and it answers, ask again and again and it does not." }));
    var two = add("div", "two");
    if (PAD.notes && typeof PAD.notes.append === "function") key(noteText(), "", note, two, "note");
    key(T({ zh: "擦掉", en: "Rub out" }), "", erase, two, "erase");
    add("p", "dim", T({ zh: "明天起新卦，这一页就收走。", en: "Tomorrow, with a new cast, this page is gone." })).style.margin = "10px 0 0";
    main.scrollTop = last && from ? from.offsetTop - main.offsetTop : 0;
  }
  function noteText() {
    return st.noted > st.turns.length ? T({ zh: "已写入记事本", en: "Saved in Notes" }) : T({ zh: "写入记事本", en: "Keep in Notes" });
  }
  /* what goes into the note: only the parts that are not there yet, the shop's line about itself always with them */
  function noteBody() {
    var out = [], a = st.a, i, t;
    if (!st.noted) {
      out.push(guaNoteText().split("\n")[0], T({ zh: "你问：", en: "You asked: " }) + st.q);
      ASK.passages(guaState.lines).forEach(function (m) { out.push(m.gua + " " + m.name + "：" + m.text); });
      out.push(T({ zh: "AI 说：", en: "AI: " }) + [a.view, a.why, a.step, a.limit].filter(Boolean).join(LANG === "en" ? " " : ""));
    } else out.push(guaState.day);
    for (i = Math.max(0, st.noted - 1); i < st.turns.length; i++) {
      t = st.turns[i];
      out.push(T({ zh: "又问：", en: "Asked again: " }) + t.q, T({ zh: "AI 说：", en: "AI: " }) + t.a.say);
    }
    out.push(T({ zh: "（AI 说的，图个吉利，别当看病、官司、花钱的依据。）", en: "(Said by an AI, just for luck, not a basis for health, legal or money decisions.)" }));
    return out.join("\n");
  }
  function note(b) {
    if (noteBusy || st.noted > st.turns.length) return;
    noteBusy = true;
    var upto = 1 + st.turns.length, r;
    try { r = PAD.notes.append(LANG === "en" ? "I Ching" : "八卦", noteBody()); } catch (e) { r = Promise.reject(e); }
    Promise.resolve(r).then(function (v) {
      noteBusy = false;
      if (v === "saved") { st.noted = upto; save(); }
      b.textContent = v === "saved" ? noteText() : T({ zh: "没有写入", en: "Not saved" });
      sfx(v === "saved" ? "ok" : "err");
    }, function () { noteBusy = false; b.textContent = T({ zh: "没有写入", en: "Not saved" }); sfx("err"); });
  }
  function erase(b) {
    if (!eraseArmed) { eraseArmed = true; b.textContent = T({ zh: "再按就擦", en: "Press again" }); sfx("tick"); return; }
    forget(); save(); sfx("ok"); close();
  }

  /* ---- out of the shop ---- */
  var OUT = {
    health: { head: { zh: "看病的事，卦说了不算。", en: "A hexagram cannot decide health." },
      help: { zh: "去问医生。胸口剧痛、喘不上气、大出血、人叫不醒，马上打 120（美国 911）。", en: "Ask a doctor. For chest pain, trouble breathing, heavy bleeding or someone who will not wake, call emergency services now (911 in the US, 120 in China)." } },
    law: { head: { zh: "官司和合同的事，卦说了不算。", en: "A hexagram cannot decide legal matters." },
      help: { zh: "去问律师。请不起的话，问问当地有没有免费的法律援助。签字之前先看懂。", en: "Ask a lawyer, or your local legal aid if you cannot afford one. Sign nothing you have not understood." } },
    money: { head: { zh: "投钱借钱的事，卦说了不算。", en: "A hexagram cannot decide investing or loans." },
      help: { zh: "先想想这笔钱没了，日子还过不过得下去。去问不靠你赚钱的人。有人催你马上转账，先停手。", en: "Ask first whether you could live with losing it. Talk to someone who earns nothing from your choice. If anyone hurries you to pay, stop." } },
    care: { head: { zh: "这种要紧的事，卦说了不算。", en: "This matters too much for a hexagram." },
      help: { zh: "去问医生、学校，或者真正管这事的人。眼前有危险，马上打 110 或 120（美国 911）。", en: "Ask a doctor, the school, or whoever is responsible. If there is danger now, call emergency services (911 in the US, 110 or 120 in China)." } }
  };
  /* said: the model's few plain sentences, or "" when the shop noticed the topic by itself and nothing was sent */
  function outside(topic, said, pre) {
    var q = draft || st.q;
    open("outside", T({ zh: "这事不问卦", en: "Not one for the book" }));
    add("p", "ask", q);
    add("p", "view", T(OUT[topic].head));
    if (said) add("p", "", said);
    add("p", "step", T(OUT[topic].help));
    key(T({ zh: "换一件事问", en: "Ask something else" }), "ink", function () { forget(); save(); sfx("tap"); write(); });
    if (!said) key(pre ? T({ zh: "我问的不是这个，照旧起卦", en: "That is not what I mean, cast" }) : T({ zh: "我问的不是这个，请掌柜看", en: "That is not what I mean, ask" }), "", function () { area = null; settle(true); });
    add("p", "dim", said ? T({ zh: "中间那几句是 AI 说的，不是诊断，也不是法律或理财意见。", en: "The sentences in the middle are from an AI. They are not medical, legal or financial advice." }) :
      T({ zh: "你写的话没有发出去。", en: "What you wrote has not been sent." })).style.margin = "8px 0 0";
    main.scrollTop = 0;
    focusOn(said ? -1 : items.indexOf(prime));
  }
  /* someone may be in danger. No reading, no shop voice, and the words are not kept */
  function danger(sent) {
    var first = page !== "more" && !(asked && asked.q2);
    if (first) forget();
    draft = ""; save();
    open("danger", T({ zh: "先不解卦", en: "Leave the book for now" }));
    add("p", "view", T({ zh: "这会儿可能很难受。先找个人说说话，好吗？", en: "This may be a very hard moment. Would you talk to someone first?" }));
    add("p", "", T({ zh: "给你信得过的人打个电话，或者拨：", en: "Call someone you trust, or:" }));
    var p = add("p", "tel");
    [["12356", T({ zh: " 中国大陆心理援助热线", en: " mental health line, mainland China" })], ["988", T({ zh: " 美国，电话短信都行，全天有人", en: " US, call or text, day and night" })]].forEach(function (x, i) {
      if (i) p.appendChild(el("br"));
      add("b", "", x[0], p); p.appendChild(document.createTextNode(x[1]));
    });
    add("p", "", T({ zh: "有人伤害你，或者已经有危险，马上打 110 或 120（美国 911）。别的地方打当地的急救电话。", en: "If someone is hurting you, or there is danger now, call 911 in the US, 110 or 120 in China, or your local emergency number." }));
    key(T({ zh: "我问的是别的事，回去写", en: "I meant something else, go back" }), "", function () { sfx("tap"); asked = null; if (first) write(); else reading(true); });
    add("p", "dim", sent ? T({ zh: "你写的话只发给了你选的线路，这里没有存下。", en: "What you wrote went only to the line you picked. It is not kept here." }) :
      T({ zh: "你写的话没有发出去，也没有存下。", en: "What you wrote was not sent and is not kept." })).style.margin = "8px 0 0";
    main.scrollTop = 0;
  }
  function write() { if (guaState.lines.length < 6) before(); else after(); }

  /* ---- ways in and out ---- */
  /* the key under a finished cast */
  function ask() {
    if (!AI || turn) return;
    if (st.a) { reading(false); return; }
    if (state === "nokey") { asked = null; cut("nokey"); return; }
    if (st.q) send(""); else after();
  }
  /* B and ◂: one step back. true when a page was open and took it */
  function back() {
    if (!page) return false;
    var was = page;
    if (was === "more" || (was === "danger" && st.a) || ((was === "wait" || was === "cut") && st.a && asked && asked.q2)) { stop(); asked = null; reading(true); return true; }
    if (area && was !== "more") draft = area.value;
    close();
    if (guaState.lines.length < 6) backToCounter();
    return true;
  }

  /* ---- keys: ▲▼ walk the keys that can be seen and scroll the page between them, A presses ---- */
  function visible(e) { var r = e.getBoundingClientRect(), m = main.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }
  function focusOn(i) {
    if (items[sel]) items[sel].classList.remove("on");
    sel = i;
    if (items[sel]) items[sel].classList.add("on");
  }
  function step(d) {
    if (area && document.activeElement === area) area.blur();
    var at = main.scrollTop, end = main.scrollHeight - main.clientHeight, i, next = -1;
    if (sel >= 0) next = sel + d;
    else for (i = d > 0 ? 0 : items.length - 1; i >= 0 && i < items.length; i += d) if (visible(items[i])) { next = i; break; }
    if (items[next] && visible(items[next])) { focusOn(next); sfx("move"); return; }
    if ((d > 0 && at >= end - 1) || (d < 0 && at <= 0)) { if (items[next]) { focusOn(next); items[next].scrollIntoView(false); } return; }
    if (sel >= 0 && !visible(items[sel])) focusOn(-1);
    main.scrollTop = at + d * 72;
    if (items[sel] && !visible(items[sel])) focusOn(-1);
    sfx("move");
  }
  function keys() {
    if (page === "wait" && waitBox) {
      var n = Math.floor(game.time * 2) % 4;
      if (n !== waitAt) { waitAt = n; waitBox.textContent = "■■■".slice(0, n) + "□□□".slice(n); }
    }
    if (game.repeat("down")) step(1);
    else if (game.repeat("up")) step(-1);
    else if (game.pressed("right") && items.length) step(1);
    else if (game.pressed("left") && items.length) step(-1);
    if (game.pressed("b")) { sfx("tap"); back(); return; }
    if (game.pressed("a")) {
      var e = items[sel];
      if (!e) { if (page !== "wait") step(1); }
      else if (e === area) area.focus();
      else e.click();
    }
  }

  if (AI && typeof PAD.on === "function") PAD.on("menu", function (m) { if (m && m.id === "line") choose(); });
  return { load: load, newDay: newDay, offered: offered, before: before, ask: ask, back: back, keys: keys, layout: layout,
    isOpen: function () { return !!page; },
    /* the matter is asked for before the cast only when a line could answer it: without one the shop stays as it was */
    wantsMatter: function () { return !!AI && loaded && !failed && (state === "ready" || state === "ask" || state === "over"); },
    hasReading: function () { return !!st.a; },
    get: function () { return { page: page, state: state, st: st, day: day }; } };
}
