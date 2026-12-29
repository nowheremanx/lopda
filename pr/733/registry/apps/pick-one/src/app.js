/* Pick One: screens and PAD wiring. One page at a time on #stage; drafts are kept across renders. */
(function () {
  "use strict";
  var M = POModel, W = POWords[PAD.lang === "en" ? "en" : "zh"];
  var stage = document.getElementById("stage");
  var S = M.fresh(), page = "home", tab = "ai", logTab = "decisions", readOnly = false;
  var homeDraft = "", refineDraft = "", mineDraft = "", listNameDraft = "", editingId = "";
  var session = null, aiState = "", statusMsg = "", confirmClear = false, confirmId = "";
  var backFn = null, menuBound = false, offlineSeed = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(text, fn, cls) {
    var b = el("button", "btn" + (cls ? " " + cls : ""), text);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function mini(text, fn, cls, label) {
    var b = el("button", "mini" + (cls ? " " + cls : ""), text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", fn);
    return b;
  }
  function sceneOf(id) {
    for (var i = 0; i < W.scenes.length; i++) if (W.scenes[i].id === id) return W.scenes[i];
    return null;
  }
  function sfx(n) { if (PAD.sfx) PAD.sfx(n); }
  function save() { if (!readOnly) PAD.save("save", M.trim(S)); }
  function canUseAi() { return typeof PAD.ai === "object" && !!PAD.ai && typeof PAD.ai.choose === "function"; }
  function go(p) { page = p; statusMsg = ""; confirmClear = false; confirmId = ""; render(); }
  function flash(msg) { statusMsg = msg; render(); }
  function when(ts) {
    var d = new Date(ts), p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function listById(id) {
    for (var i = 0; i < S.lists.length; i++) if (S.lists[i].id === id) return S.lists[i];
    return null;
  }

  function syncBack() {
    if (typeof PAD.off === "function" && backFn) { PAD.off("back", backFn); backFn = null; }
    if (page !== "home" && typeof PAD.on === "function") {
      backFn = function () {
        if (session && session.call) { try { session.call.stop(); } catch (e) {} session.call = null; }
        session = null;
        go("home");
      };
      PAD.on("back", backFn);
    }
  }
  function syncGuard() {
    if (typeof PAD.guard !== "function") return;
    var busy = (session && session.loading) ||
      (page === "home" && (!!homeDraft || !!mineDraft)) ||
      (page === "proposal" && !!refineDraft);
    PAD.guard(busy ? W.guard : null);
  }
  function syncMenu() {
    if (typeof PAD.menu !== "function") return;
    PAD.menu([{ id: "theme", text: W.theme, on: S.theme === "paper" }, { id: "line", text: W.aiLine }]);
    if (menuBound) return;
    menuBound = true;
    PAD.on("menu", function (m) {
      if (m.id === "theme") {
        S.theme = m.on ? "paper" : "ink";
        save();
        render();
      } else if (m.id === "line") openAiLine();
    });
  }
  function openAiLine() {
    if (canUseAi()) {
      PAD.ai.choose().then(function (st) {
        aiState = (st && st.state) || "";
        if (page === "home") flash("");
        else render();
      }).catch(function () { flash(W.aiErr); });
    } else if (PAD.ai && typeof PAD.ai.openSettings === "function") PAD.ai.openSettings();
  }
  function refreshAi() {
    if (!canUseAi() || typeof PAD.ai.status !== "function") return;
    PAD.ai.status().then(function (st) {
      aiState = (st && st.state) || "";
      render();
    }).catch(function () {});
  }

  /* ---- AI and local draws ---- */
  function offlineProposal(sess, afterErr) {
    var bank = W.bank[sess.scene];
    if (!bank) { session = null; flash(W.aiErr); return; }
    var key = "ai:" + sess.scene;
    var p = M.offlinePick(bank, sess.excluded.concat(S.last[key] || []), offlineSeed++);
    sess.pick = p;
    sess.tags = [];
    sess.offline = true;
    sess.loading = false;
    sess.say = afterErr ? W.aiErr : "";
    sess.excluded.push(p);
    M.remember(S.last, key, p);
    save();
    page = "proposal";
    render();
  }
  function askAi(sess, badAnswer) {
    if (!canUseAi()) { offlineProposal(sess); return; }
    sess.loading = true;
    sess.offline = false;
    sess.say = badAnswer ? W.retrying : W.thinking;
    render();
    var msgs = [
      { role: "system", content: W.sys },
      { role: "user", content: W.ask(sess.question, sess.refinement, sess.excluded) + (badAnswer ? "\n" + W.badPick : "") }
    ];
    var call;
    try {
      call = PAD.ai.chat({
        messages: msgs, max: 120, json: true, quick: true, temperature: 0.9, game: "pickone",
        onRetry: function () { if (session === sess) { sess.say = W.retrying; render(); } }
      });
    } catch (e) { askFail(sess); return; }
    sess.call = call;
    Promise.resolve(call).then(function (r) {
      if (session !== sess) return;
      sess.call = null;
      var raw = r && r.json ? r.json : M.extractJson(r && r.text);
      var ok = M.cleanPick(raw, sess.excluded);
      if (!ok) {
        if (!badAnswer) { askAi(sess, true); return; }
        askFail(sess);
        return;
      }
      sess.pick = ok.pick;
      sess.tags = ok.tags;
      sess.loading = false;
      sess.say = "";
      sess.excluded.push(ok.pick);
      M.remember(S.last, "ai:" + (sess.scene || M.cut(sess.question, 24)), ok.pick);
      save();
      page = "proposal";
      render();
    }).catch(function () {
      if (session !== sess) return;
      askFail(sess);
    });
  }
  function askFail(sess) {
    sess.call = null;
    sess.loading = false;
    if (sess.scene) offlineProposal(sess, true);
    else { session = null; flash(W.aiErr); }
  }
  function startAi(text, sceneId) {
    var q = M.clean(text), sc = sceneId ? sceneOf(sceneId) : null;
    if (!q && !sc) { flash(W.placeholder); return; }
    var blocked = !canUseAi() || aiState === "ask" || aiState === "nokey" || aiState === "off" || aiState === "over";
    if (!sc && blocked) { flash(W.noAi); return; }
    homeDraft = "";
    session = {
      mode: "ai", scene: sc ? sc.id : "", question: sc ? sc.ask : q,
      refinement: "", excluded: [], pick: "", tags: [], offline: false,
      loading: false, say: "", call: null
    };
    if (blocked && sc) { offlineProposal(session); return; }
    go("proposal");
    askAi(session);
  }
  function drawMine(sess) {
    var key = "mine:" + (sess.listId || M.keyOf(sess.options).slice(0, 60));
    var last = (S.last[key] || [])[0] || "";
    var r = M.draw(sess.options, sess.bag, last);
    sess.pick = r.pick;
    sess.bag = r.bag;
    M.remember(S.last, key, r.pick);
    save();
    page = "proposal";
    render();
  }
  function startMine(options, name, id) {
    var list = M.parseOptions(options);
    if (list.length < 2) { flash(W.atLeastTwo); return; }
    mineDraft = "";
    listNameDraft = "";
    editingId = "";
    sfx("tap");
    session = {
      mode: "mine", options: list, name: name || "", listId: id || "",
      bag: null, pick: "", tags: [], excluded: [], offline: false, loading: false, say: ""
    };
    drawMine(session);
  }
  function startMineFromDraft() {
    var list = M.parseOptions(mineDraft);
    if (list.length < 2) { flash(W.atLeastTwo); return; }
    if (list.length >= M.MAX_OPTIONS && !editingId) { flash(W.tooMany); return; }
    var name = M.cut(listNameDraft, 24) || (editingId ? (listById(editingId) || {}).name || "" : "");
    var id = editingId;
    if (name) {
      var existing = id ? listById(id) : null;
      if (existing) { existing.name = name; existing.items = list; }
      else {
        id = "l" + Date.now().toString(36);
        S.lists.unshift({ id: id, name: name, items: list });
      }
      save();
    } else if (id) {
      var old = listById(id);
      if (old) old.items = list;
      save();
    }
    startMine(list, name, id);
  }
  function settle() {
    if (!session || !session.pick || session.loading) return;
    S.picks.unshift({ i: "p" + Date.now().toString(36), mode: session.mode, text: session.pick, at: Date.now() });
    S.picks = S.picks.slice(0, M.MAX_PICKS);
    save();
    sfx("ok");
    go("done");
  }

  /* ---- pages ---- */
  function head() {
    var h = el("header");
    var t = el("h1");
    t.appendChild(el("span", "dot"));
    t.appendChild(document.createTextNode(W.title));
    h.appendChild(t);
    if (page === "home") h.appendChild(mini(W.log, function () { sfx("tap"); go("log"); }));
    else if (typeof PAD.guard !== "function") h.appendChild(mini(W.back, function () { go("home"); }));
    return h;
  }
  function homePage(main, footer) {
    var tabs = el("div", "tabs");
    [W.tabAi, W.tabMine].forEach(function (label, i) {
      var b = el("button", "tab" + (tab === (i ? "mine" : "ai") ? " on" : ""), label);
      b.type = "button";
      b.addEventListener("click", function () { sfx("tap"); tab = i ? "mine" : "ai"; statusMsg = ""; render(); });
      tabs.appendChild(b);
    });
    main.appendChild(el("h2", null, W.question));
    main.appendChild(tabs);

    if (tab === "ai") {
      var inp = el("input");
      inp.type = "text";
      inp.placeholder = W.placeholder;
      inp.value = homeDraft;
      inp.addEventListener("input", function () { homeDraft = inp.value; syncGuard(); });
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) startAi(inp.value, null); });
      main.appendChild(inp);

      var chips = el("div", "chips");
      W.scenes.forEach(function (sc) {
        var c = el("button", "chip", sc.label);
        c.type = "button";
        c.addEventListener("click", function () { sfx("tap"); startAi("", sc.id); });
        chips.appendChild(c);
      });
      main.appendChild(chips);
      main.appendChild(btn(W.pickForMe, function () { startAi(inp.value, null); }, "primary"));
      main.appendChild(el("p", "muted", W.hintOne));

      var blocked = !canUseAi() || aiState === "ask" || aiState === "nokey" || aiState === "off" || aiState === "over";
      if (blocked) {
        main.appendChild(el("p", "note", W.noAi));
        if (PAD.ai && typeof PAD.ai.openSettings === "function") {
          main.appendChild(btn(W.setupAi, function () { openAiLine(); }, "quiet"));
        }
      }
    } else {
      main.appendChild(el("h2", null, W.mineTitle));
      main.appendChild(el("p", "muted", W.mineHint));
      var area = el("textarea");
      area.placeholder = W.minePlaceholder;
      area.value = mineDraft;
      area.addEventListener("input", function () { mineDraft = area.value; syncGuard(); });
      main.appendChild(area);
      var nm = el("input");
      nm.type = "text";
      nm.placeholder = W.listName;
      nm.value = listNameDraft;
      nm.addEventListener("input", function () { listNameDraft = nm.value; });
      main.appendChild(nm);
      main.appendChild(btn(W.startPick, startMineFromDraft, "primary"));
      if (S.lists.length) {
        main.appendChild(el("p", "muted", W.savedLists));
        S.lists.forEach(function (l) {
          var row = el("div", "rowline listrow"), txt = el("div", "txt");
          txt.appendChild(el("span", null, l.name));
          txt.appendChild(el("span", "muted", l.items.length + " / " + M.MAX_OPTIONS));
          row.appendChild(txt);
          row.appendChild(mini(W.draw, function () { sfx("tap"); startMine(l.items, l.name, l.id); }, "primary", W.useList));
          row.appendChild(mini(W.edit, function () {
            sfx("tap"); tab = "mine"; mineDraft = l.items.join("\n"); listNameDraft = l.name; editingId = l.id; render();
          }));
          row.appendChild(mini(W.del, function () {
            if (confirmId === l.id) { S.lists = S.lists.filter(function (x) { return x.id !== l.id; }); confirmId = ""; save(); sfx("tap"); render(); }
            else { confirmId = l.id; render(); }
          }));
          main.appendChild(row);
        });
      }
    }
    footer.appendChild(el("p", "muted", W.keyHome));
  }
  function proposalPage(main, footer) {
    var sess = session;
    if (!sess) { go("home"); return; }
    if (sess.say) main.appendChild(el("p", "note", sess.say));
    main.appendChild(el("h2", null, W.orMaybe));
    var card = el("div", "card"), where = el("div", "where");
    where.appendChild(el("span", "dot"));
    var label = sess.mode === "mine" ? (sess.name || W.tabMine) :
      (sess.scene ? sceneOf(sess.scene).label : M.cut(sess.question, 18));
    where.appendChild(document.createTextNode(label));
    if (sess.offline) where.appendChild(document.createTextNode(" · " + W.offline));
    card.appendChild(where);
    card.appendChild(el("div", "pick", sess.loading ? W.thinking : sess.pick));
    if (!sess.loading && sess.tags && sess.tags.length) {
      var tags = el("div", "tags");
      sess.tags.forEach(function (t) { tags.appendChild(el("span", null, t)); });
      card.appendChild(tags);
    }
    main.appendChild(card);
    if (sess.mode === "ai") {
      var row = el("div", "refine"), ri = el("input");
      ri.type = "text";
      ri.placeholder = W.refinePlaceholder;
      ri.value = refineDraft;
      ri.addEventListener("input", function () { refineDraft = ri.value; syncGuard(); });
      ri.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.isComposing) refine(ri.value);
      });
      row.appendChild(ri);
      row.appendChild(mini(W.refine, function () { refine(ri.value); }, "primary"));
      main.appendChild(row);
    } else {
      main.appendChild(el("p", "muted", sess.name || W.mineHint));
    }
    var okBtn = btn(W.justThis, settle, "primary"), nextBtn = btn(W.another, function () {
      sfx("tap");
      if (sess.loading) return;
      if (sess.mode === "mine") drawMine(sess);
      else if (canUseAi()) askAi(sess);
      else offlineProposal(sess);
    }, "quiet");
    okBtn.disabled = !!sess.loading;
    nextBtn.disabled = !!sess.loading;
    footer.appendChild(okBtn);
    footer.appendChild(nextBtn);
    footer.appendChild(el("p", "muted", W.keyPage));
  }
  function refine(text) {
    var sess = session;
    if (!sess || sess.loading || sess.mode !== "ai") return;
    var v = M.cut(text, 60);
    if (!v) { flash(W.refinePlaceholder); return; }
    refineDraft = "";
    sess.refinement = v;
    sfx("tap");
    go("proposal");
    if (canUseAi()) askAi(sess);
    else offlineProposal(sess);
  }
  function donePage(main, footer) {
    main.appendChild(el("h2", null, W.done));
    var card = el("div", "card"), where = el("div", "where");
    where.appendChild(el("span", "dot"));
    where.appendChild(document.createTextNode(session ? (session.mode === "ai" ? W.aiTag : W.localTag) : ""));
    card.appendChild(where);
    card.appendChild(el("div", "pick", session ? session.pick : ""));
    main.appendChild(card);
    main.appendChild(el("p", "muted", W.noted));
    footer.appendChild(btn(W.pickAnother, function () { session = null; go("home"); }, "primary"));
    footer.appendChild(btn(W.seeLog, function () { sfx("tap"); logTab = "decisions"; go("log"); }, "quiet"));
    footer.appendChild(el("p", "muted", W.keyPage));
  }
  function logPage(main, footer) {
    var tabs = el("div", "tabs");
    [W.tabLog, W.tabLists].forEach(function (label, i) {
      var b = el("button", "tab" + (logTab === (i ? "lists" : "decisions") ? " on" : ""), label);
      b.type = "button";
      b.addEventListener("click", function () { sfx("tap"); logTab = i ? "lists" : "decisions"; render(); });
      tabs.appendChild(b);
    });
    main.appendChild(el("h2", null, W.logTitle));
    main.appendChild(tabs);
    if (logTab === "decisions") {
      if (!S.picks.length) main.appendChild(el("p", "note", W.emptyLog));
      S.picks.forEach(function (p) {
        var row = el("div", "listrow"), txt = el("div", "txt");
        txt.appendChild(el("span", "rowline", p.text));
        txt.appendChild(el("span", "muted", when(p.at) + " · " + (p.mode === "ai" ? W.aiTag : W.localTag)));
        row.appendChild(txt);
        row.appendChild(mini(W.del, function () {
          S.picks = S.picks.filter(function (x) { return x.i !== p.i; });
          save(); sfx("tap"); render();
        }));
        main.appendChild(row);
      });
    } else {
      if (!S.lists.length) main.appendChild(el("p", "note", W.emptyLists));
      S.lists.forEach(function (l) {
        var row = el("div", "listrow"), txt = el("div", "txt");
        txt.appendChild(el("span", "rowline", l.name));
        txt.appendChild(el("span", "muted", l.items.length + " / " + M.MAX_OPTIONS));
        row.appendChild(txt);
        row.appendChild(mini(W.draw, function () { sfx("tap"); startMine(l.items, l.name, l.id); }, "primary", W.useList));
        row.appendChild(mini(W.edit, function () {
          sfx("tap"); tab = "mine"; mineDraft = l.items.join("\n"); listNameDraft = l.name; editingId = l.id; go("home");
        }));
        row.appendChild(mini(W.del, function () {
          if (confirmId === l.id) { S.lists = S.lists.filter(function (x) { return x.id !== l.id; }); confirmId = ""; save(); sfx("tap"); render(); }
          else { confirmId = l.id; render(); }
        }));
        main.appendChild(row);
      });
    }
    if (confirmClear) {
      main.appendChild(el("p", "note", W.confirmClear));
      footer.appendChild(btn(W.cancel, function () { confirmClear = false; render(); }, "primary"));
      footer.appendChild(btn(W.clear, function () {
        S.lists = []; S.picks = []; S.last = {}; confirmClear = false; save(); sfx("tap"); render();
      }, "quiet"));
    } else if (S.picks.length || S.lists.length) {
      footer.appendChild(btn(W.clear, function () { confirmClear = true; render(); }, "quiet"));
    }
    footer.appendChild(el("p", "muted", W.keyPage));
  }
  function helpPage(main, footer) {
    main.appendChild(el("h2", null, W.helpTitle));
    [W.help1, W.help2, W.help3, W.help4].forEach(function (s) { main.appendChild(el("p", "muted", s)); });
    if (PAD.ai && typeof PAD.ai.openSettings === "function") {
      main.appendChild(btn(W.aiLine, function () { openAiLine(); }, "quiet"));
    }
    footer.appendChild(btn(W.back, function () { go("home"); }, "primary"));
  }

  function render() {
    stage.className = S.theme + ((page === "proposal" || page === "done") ? " p-card" : "");
    stage.textContent = "";
    stage.appendChild(head());
    var main = el("main"), footer = el("footer");
    if (statusMsg) main.appendChild(el("p", "note", statusMsg));
    if (page === "home") homePage(main, footer);
    else if (page === "proposal") proposalPage(main, footer);
    else if (page === "done") donePage(main, footer);
    else if (page === "log") logPage(main, footer);
    else helpPage(main, footer);
    stage.appendChild(main);
    stage.appendChild(footer);
    syncBack();
    syncGuard();
    syncMenu();
  }

  if (typeof PAD.on === "function") {
    PAD.on("press", function (b) {
      if (b === "a") {
        var p = stage.querySelector(".btn.primary");
        if (p) p.click();
      } else if (b === "b") {
        if (confirmClear) { confirmClear = false; render(); }
        else if (confirmId) { confirmId = ""; render(); }
        else if (page === "home") { if (tab === "mine") { tab = "ai"; sfx("tap"); render(); } }
        else { if (session && session.call) { try { session.call.stop(); } catch (e) {} session.call = null; } session = null; go("home"); }
      } else if (b === "left" || b === "right") {
        var d = b === "right" ? 1 : -1;
        if (page === "home") { tab = d > 0 ? "mine" : "ai"; sfx("tap"); render(); }
        else if (page === "log") { logTab = d > 0 ? "lists" : "decisions"; sfx("tap"); render(); }
      }
    });
    PAD.on("help", function () { go("help"); });
  }

  PAD.load("save").then(function (d) {
    if (d && d.v > 1) { readOnly = true; statusMsg = W.saveErr; }
    else if (d) S = M.normalize(d) || M.fresh();
  }).catch(function () {
    readOnly = true;
    statusMsg = W.saveErr;
  }).then(function () {
    render();
    refreshAi();
  });
}());
