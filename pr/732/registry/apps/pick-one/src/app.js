/* Pick One: screens and PAD wiring. Touch first, no chin D-pad, flat paper LCD. */
(function () {
  "use strict";
  var M = POModel, W = POWords[PAD.lang === "en" ? "en" : "zh"];
  var stage = document.getElementById("stage");
  var S = M.fresh(), page = "home", readOnly = false;
  var homeDraft = "", mineDraft = "", refineDraft = "", splitNote = "";
  var session = null, aiState = "", statusMsg = "", confirmClear = false;
  var backFn = null, menuBound = false, offlineSeed = 0, bankNote = "", bankBusy = false;
  var delSceneId = "", newLabel = "", newAsk = "", newItems = "";
  /* Six fixed chips; two more slots on the home screen go to the scenes used most recently. */
  var QUICK = ["breakfast", "lunch", "dinner", "late", "drink", "weekend"], RECENT_CHIPS = 2;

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
  function customOf(id) {
    var a = S.custom || [];
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  /* The player's own scenes; an id that collides with a built-in scene is ignored (the built-in one wins). */
  function customScenes() {
    var out = [];
    (S.custom || []).forEach(function (sc) { if (!sceneOfBuiltin(sc.id)) out.push(sc); });
    return out;
  }
  function sceneOfBuiltin(id) {
    for (var i = 0; i < W.scenes.length; i++) if (W.scenes[i].id === id) return W.scenes[i];
    return null;
  }
  function sceneOf(id) { return sceneOfBuiltin(id) || customOf(id); }
  function allScenes() { return W.scenes.concat(customScenes()); }
  function takenIds() { return allScenes().map(function (sc) { return sc.id; }); }
  function sfx(n) { if (PAD.sfx) PAD.sfx(n); }
  /* Offline pool for a scene: built-in picks plus what the AI left there and what the player imported. */
  function bankOf(id) { return M.bankOf(W.bank[id], S.extra && S.extra[id]); }
  /* Built-in picks per scene id; a scene of the player's own has an empty built-in list. */
  function bankBase() {
    var m = {};
    W.scenes.forEach(function (sc) { m[sc.id] = W.bank[sc.id] || []; });
    customScenes().forEach(function (sc) { m[sc.id] = []; });
    return m;
  }
  function extraCount() {
    var n = 0;
    for (var id in S.extra) if (Object.prototype.hasOwnProperty.call(S.extra, id) && sceneOf(id)) n += S.extra[id].length;
    return n;
  }
  function builtinCount() {
    var n = 0;
    for (var i = 0; i < W.scenes.length; i++) n += (W.bank[W.scenes[i].id] || []).length;
    return n;
  }
  function canFiles() { return typeof PAD.exportFile === "function" && typeof PAD.importFile === "function"; }
  function fill(s, map) {
    for (var k in map) if (Object.prototype.hasOwnProperty.call(map, k)) s = s.split("{" + k + "}").join(map[k]);
    return s;
  }
  function save() { if (!readOnly) PAD.save("save", M.trim(S)); }
  function canUseAi() { return typeof PAD.ai === "object" && !!PAD.ai && typeof PAD.ai.choose === "function"; }
  /* "ask" is not blocked: the runtime shows the aiSends sheet on the first chat() from a tap (SPEC 6.12). */
  function aiBlocked() { return !canUseAi() || aiState === "nokey" || aiState === "off" || aiState === "over"; }
  function go(p) { page = p; statusMsg = ""; bankNote = ""; confirmClear = false; delSceneId = ""; render(); }
  function flash(msg) { statusMsg = msg; render(); }
  function when(ts) {
    var d = new Date(ts), p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function histPicks(sess) {
    return sess.history.map(function (h) { return h.pick; });
  }
  function defaultHint(sess) {
    var sc = sess.scene ? sceneOf(sess.scene) : null;
    return sc && sc.hint ? sc.hint : W.genericHint;
  }
  function recordPick(sess, entry) {
    sess.history = sess.history.slice(0, sess.cursor + 1);
    sess.history.push(entry);
    sess.cursor = sess.history.length - 1;
    sess.pick = entry.pick;
    sess.hint = entry.hint || defaultHint(sess);
    sess.offline = !!entry.offline;
    sess.say = entry.say || "";
  }
  function restore(sess) {
    var e = sess.history[sess.cursor];
    if (!e) return;
    sess.pick = e.pick;
    sess.hint = e.hint || defaultHint(sess);
    sess.offline = !!e.offline;
    sess.say = "";
  }

  function backTarget() { return page === "sceneNew" ? "scenes" : "home"; }
  function syncBack() {
    if (typeof PAD.off === "function" && backFn) { PAD.off("back", backFn); backFn = null; }
    if (page !== "home" && typeof PAD.on === "function") {
      backFn = function () {
        if (session && session.call) { try { session.call.stop(); } catch (e) {} session.call = null; }
        session = null;
        go(backTarget());
      };
      PAD.on("back", backFn);
    }
  }
  function syncGuard() {
    if (typeof PAD.guard !== "function") return;
    var busy = (session && session.loading) ||
      (page === "home" && !!homeDraft) ||
      (page === "mine" && !!mineDraft) ||
      (page === "proposal" && !!refineDraft) ||
      (page === "sceneNew" && !!(newLabel || newAsk || newItems));
    PAD.guard(busy ? W.guard : null);
  }
  function syncMenu() {
    if (typeof PAD.menu !== "function") return;
    PAD.menu([{ id: "log", text: W.logTitle }, { id: "bank", text: W.bankTitle }, { id: "line", text: W.aiLine }]);
    if (menuBound) return;
    menuBound = true;
    PAD.on("menu", function (m) {
      if (m.id === "log") { sfx("tap"); go("log"); }
      else if (m.id === "bank") { sfx("tap"); go("bank"); }
      else if (m.id === "line") openAiLine();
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
    var bank = sess.scene ? bankOf(sess.scene) : null;
    if (!bank || !bank.length) { session = null; flash(sess.scene && !W.bank[sess.scene] ? W.noBank : W.aiErr); return; }
    var key = "ai:" + sess.scene;
    var avoid = histPicks(sess).concat(S.last[key] || []);
    var p = M.offlinePick(bank, avoid, offlineSeed++);
    var sc = sceneOf(sess.scene);
    recordPick(sess, {
      pick: p, hint: sc ? sc.hint : W.genericHint, offline: true,
      say: afterErr ? W.aiErr : ""
    });
    M.remember(S.last, key, p);
    save();
    page = "proposal";
    render();
  }
  function askAi(sess, badAnswer) {
    if (aiBlocked()) { offlineProposal(sess); return; }
    sess.loading = true;
    sess.say = badAnswer ? W.retrying : W.thinking;
    render();
    var msgs = [
      { role: "system", content: W.sys },
      { role: "user", content: W.ask(sess.question, sess.constraints, histPicks(sess)) + (badAnswer ? "\n" + W.badPick : "") }
    ];
    var call;
    try {
      /* No quick: budget and quantity constraints need the model's thinking room (SPEC 6.12). */
      call = PAD.ai.chat({
        messages: msgs, max: 160, json: true, temperature: 0.7, game: "pickone",
        onRetry: function () { if (session === sess) { sess.say = W.retrying; render(); } }
      });
    } catch (e) { askFail(sess); return; }
    sess.call = call;
    Promise.resolve(call).then(function (r) {
      if (session !== sess) return;
      sess.call = null;
      var raw = r && r.json ? r.json : M.extractJson(r && r.text);
      var ok = M.cleanPick(raw, histPicks(sess));
      if (!ok) {
        if (!badAnswer) { askAi(sess, true); return; }
        askFail(sess);
        return;
      }
      sess.loading = false;
      recordPick(sess, {
        pick: ok.pick, hint: ok.hint || defaultHint(sess), offline: false,
        say: ""
      });
      /* A good AI proposal for a scene is kept in that scene's offline pool, so it still works without a line. */
      if (sess.scene) M.addExtra(S.extra, sess.scene, ok.pick, W.bank[sess.scene] || [], M.EXTRA_MAX);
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
    var blocked = aiBlocked();
    if (!sc && blocked) { flash(W.noAi); return; }
    homeDraft = "";
    /* A scene that was just used takes one of the two recent chip slots on the home screen. */
    if (sc) { M.touchRecent(S.recent, sc.id); save(); }
    session = {
      mode: "ai", scene: sc ? sc.id : "", question: sc ? sc.ask : q,
      constraints: [], history: [], cursor: -1, pick: "", hint: "",
      offline: false, loading: false, say: "", call: null
    };
    if (blocked) { offlineProposal(session); return; }
    go("proposal");
    askAi(session);
  }
  function drawMine(sess) {
    var key = "mine:" + M.keyOf(sess.options).slice(0, 60);
    var last = (S.last[key] || [])[0] || "";
    var r = M.draw(sess.options, sess.bag, last);
    sess.bag = r.bag;
    recordPick(sess, { pick: r.pick, hint: "", offline: false, say: "" });
    M.remember(S.last, key, r.pick);
    save();
    page = "proposal";
    render();
  }
  function startMine(text) {
    var list = M.parseOptions(text);
    if (list.length < 2) { flash(W.atLeastTwo); return; }
    mineDraft = "";
    splitNote = "";
    sfx("tap");
    session = {
      mode: "mine", options: list, bag: null, history: [], cursor: -1,
      pick: "", hint: "", offline: false, loading: false, say: "", call: null
    };
    drawMine(session);
  }
  function splitWithAi() {
    var text = M.clean(mineDraft);
    if (!text) { flash(W.minePlaceholder); return; }
    if (aiBlocked()) { flash(W.noAi); return; }
    splitNote = W.thinking;
    render();
    var call;
    try {
      call = PAD.ai.chat({
        messages: [{ role: "system", content: W.splitSys }, { role: "user", content: text }],
        max: 300, json: true, quick: true, temperature: 0.2, game: "pickone"
      });
    } catch (e) { splitNote = W.splitFail; render(); return; }
    Promise.resolve(call).then(function (r) {
      var items = M.cleanItems(r && r.json ? r.json : M.extractJson(r && r.text));
      if (!items) { splitNote = W.splitFail; render(); return; }
      mineDraft = items.join("\n");
      splitNote = W.splitDone.replace("{n}", items.length);
      render();
    }).catch(function () { splitNote = W.splitFail; render(); });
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
  function heading(text) {
    var h = el("h2"), dot = el("span", "dot");
    h.appendChild(dot);
    h.appendChild(document.createTextNode(text));
    return h;
  }
  function homePage(main, footer) {
    main.appendChild(heading(W.question));
    var inp = el("input");
    inp.type = "text";
    inp.placeholder = W.placeholder;
    inp.value = homeDraft;
    inp.addEventListener("input", function () { homeDraft = inp.value; syncGuard(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) startAi(inp.value, null); });
    main.appendChild(inp);
    main.appendChild(btn(W.pickForMe, function () { startAi(inp.value, null); }, "primary"));

    var chips = el("div", "chips");
    function chipFor(sc) {
      var c = el("button", "chip", sc.label);
      c.type = "button";
      c.addEventListener("click", function () { sfx("tap"); startAi("", sc.id); });
      chips.appendChild(c);
    }
    QUICK.forEach(function (id) { var sc = sceneOf(id); if (sc) chipFor(sc); });
    /* Two slots for the most recently used scenes that are not already among the fixed chips. */
    var recentShown = 0;
    for (var ri = 0; ri < (S.recent || []).length && recentShown < RECENT_CHIPS; ri++) {
      var rid = S.recent[ri], rsc = sceneOf(rid);
      if (!rsc || QUICK.indexOf(rid) >= 0) continue;
      chipFor(rsc); recentShown++;
    }
    var more = el("button", "chip", W.moreScenes);
    more.type = "button";
    more.addEventListener("click", function () { sfx("tap"); go("scenes"); });
    chips.appendChild(more);
    main.appendChild(chips);
    main.appendChild(el("p", "muted", W.hintOne));

    if (aiBlocked()) {
      main.appendChild(el("p", "note", W.noAi));
      if (PAD.ai && typeof PAD.ai.openSettings === "function")
        main.appendChild(btn(W.setupAi, function () { openAiLine(); }, "quiet"));
    }
    main.appendChild(btn(W.mineEntry, function () { sfx("tap"); go("mine"); }, "quiet"));
  }
  function sceneRowButton(sc) {
    var row = el("button", "sceneRow");
    row.type = "button";
    row.appendChild(el("span", "nm", sc.label));
    row.appendChild(el("span", "muted", sc.ask));
    row.addEventListener("click", function () { sfx("tap"); startAi("", sc.id); });
    return row;
  }
  function scenesPage(main, footer) {
    main.appendChild(heading(W.sceneTitle));
    W.scenes.forEach(function (sc) { main.appendChild(sceneRowButton(sc)); });
    /* The player's own scenes, each with a two-tap delete beside it. */
    customScenes().forEach(function (sc) {
      var row = el("div", "listrow");
      row.appendChild(sceneRowButton(sc));
      var armed = delSceneId === sc.id;
      row.appendChild(mini(armed ? W.sceneDelOk : W.del, function (e) { if (e && e.stopPropagation) e.stopPropagation(); delScene(sc.id); }, armed ? "primary" : ""));
      main.appendChild(row);
    });
    var rowBtns = el("div", "btnrow");
    rowBtns.appendChild(btn("＋ " + W.sceneNew, function () { sfx("tap"); go("sceneNew"); }, "primary"));
    rowBtns.appendChild(btn(W.back, function () { go("home"); }, "quiet"));
    footer.appendChild(rowBtns);
  }
  function delScene(id) {
    if (!customOf(id)) return;
    if (delSceneId !== id) { delSceneId = id; sfx("tap"); render(); return; }
    delSceneId = "";
    S.custom = (S.custom || []).filter(function (x) { return x.id !== id; });
    if (S.extra) delete S.extra[id];
    S.recent = (S.recent || []).filter(function (x) { return x !== id; });
    if (S.last) delete S.last["ai:" + id];
    save(); sfx("ok"); render();
  }
  function sceneNewPage(main, footer) {
    main.appendChild(heading(W.sceneNew));
    /* Three fields, each with its own visible caption: the name, the question sent to the AI, the offline picks. */
    function field(tag, cap, value, ph, set) {
      var box = el("div", "fld");
      box.appendChild(el("span", "muted", cap));
      var e = el(tag);
      if (tag === "input") e.type = "text";
      else e.style.minHeight = "76px";
      e.placeholder = ph;
      e.value = value;
      e.setAttribute("aria-label", cap);
      e.addEventListener("input", function () { set(e.value); syncGuard(); });
      box.appendChild(e);
      main.appendChild(box);
      return e;
    }
    field("input", W.sceneName, newLabel, W.sceneNamePh, function (v) { newLabel = v; });
    field("input", W.sceneAsk, newAsk, W.sceneAskPh, function (v) { newAsk = v; });
    field("textarea", W.sceneItems, newItems, W.sceneItemsPh, function (v) { newItems = v; });
    main.appendChild(btn(W.sceneSave, saveScene, "primary"));
    footer.appendChild(btn(W.back, function () { go("scenes"); }, "quiet"));
  }
  function saveScene() {
    if (!M.clean(newLabel)) { flash(W.sceneNeedName); return; }
    var id = "c" + Date.now().toString(36);
    while (sceneOf(id)) id += "x";
    var sc = M.addScene(S.custom, { id: id, label: newLabel, ask: newAsk }, takenIds(), M.SCENE_MAX);
    if (!sc) { flash(S.custom.length >= M.SCENE_MAX ? W.sceneFull : W.sceneNeedName); return; }
    /* Optional offline picks, one per line or comma-separated; only the ones that pass goodExtra are kept. */
    var items = M.parseOptions(newItems);
    for (var i = 0; i < items.length; i++) M.addExtra(S.extra, id, items[i], [], M.EXTRA_MAX);
    newLabel = newAsk = newItems = "";
    save(); sfx("ok");
    go("scenes");
    flash(fill(W.sceneAdded, { name: sc.label }));
  }
  function proposalPage(main, footer) {
    var sess = session;
    if (!sess) { go("home"); return; }
    main.appendChild(el("h2", null, W.orMaybe));
    var card = el("div", "card"), where = el("div", "where");
    where.appendChild(el("span", "dot"));
    var label = sess.mode === "mine" ? W.mineEntry :
      (sess.scene ? sceneOf(sess.scene).label : M.cut(sess.question, 18));
    where.appendChild(document.createTextNode(label));
    where.appendChild(el("span", "sp"));
    var load = el("span", "load" + (sess.loading ? "" : " off"));
    load.appendChild(el("i"));
    load.appendChild(el("i"));
    load.appendChild(el("i"));
    where.appendChild(load);
    card.appendChild(where);
    card.appendChild(el("div", "pick", sess.pick));
    var foot = el("div", "foot");
    foot.appendChild(el("div", "tags"));
    foot.appendChild(el("span", "status", sess.loading ? W.thinking : (sess.say || (sess.offline ? W.offline : ""))));
    card.appendChild(foot);
    main.appendChild(card);

    if (sess.mode === "ai") {
      var row = el("div", "refine"), ri = el("input");
      ri.type = "text";
      ri.placeholder = W.refinePrefix + (sess.hint || defaultHint(sess));
      ri.value = refineDraft;
      ri.addEventListener("input", function () { refineDraft = ri.value; syncGuard(); });
      ri.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) refine(ri.value); });
      row.appendChild(ri);
      row.appendChild(mini(W.refine, function () { refine(ri.value); }, "primary"));
      main.appendChild(row);
    } else {
      main.appendChild(el("p", "muted", W.mineHint));
    }

    /* Undo is rare: a fixed-height quiet strip above the footer, never taking half a button row. */
    var undoRow = el("div", "undoRow"), prev = el("button", "undo" + (sess.cursor > 0 ? " on" : ""), "← " + W.prev);
    prev.type = "button";
    prev.addEventListener("click", function () {
      if (sess.loading || sess.cursor <= 0) return;
      sfx("tap");
      sess.cursor--;
      restore(sess);
      render();
    });
    undoRow.appendChild(prev);
    main.appendChild(undoRow);

    /* "Another" is pressed several times per decision; "That's one" ends it once. */
    footer.appendChild(btn(W.another, function () {
      sfx("tap");
      if (sess.loading) return;
      if (sess.mode === "mine") drawMine(sess);
      else askAi(sess);
    }, "primary"));
    footer.appendChild(btn(W.justThis, settle, "quiet"));
  }
  function refine(text) {
    var sess = session;
    if (!sess || sess.loading || sess.mode !== "ai") return;
    var v = M.cut(text, 60);
    if (!v) return;
    refineDraft = "";
    if (sess.constraints.indexOf(v) < 0) sess.constraints.push(v);
    if (sess.constraints.length > 5) sess.constraints.shift();
    sfx("tap");
    go("proposal");
    askAi(sess);
  }
  function donePage(main, footer) {
    main.appendChild(el("h2", null, W.done));
    var card = el("div", "card"), where = el("div", "where");
    where.appendChild(el("span", "dot"));
    where.appendChild(document.createTextNode(session ? (session.mode === "ai" ? W.aiTag : W.localTag) : ""));
    where.appendChild(el("span", "sp"));
    card.appendChild(where);
    card.appendChild(el("div", "pick", session ? session.pick : ""));
    var foot = el("div", "foot");
    foot.appendChild(el("div", "tags"));
    card.appendChild(foot);
    main.appendChild(card);
    main.appendChild(el("p", "muted", W.noted));
    footer.appendChild(btn(W.pickAnother, function () { session = null; go("home"); }, "primary"));
    footer.appendChild(btn(W.seeLog, function () { sfx("tap"); go("log"); }, "quiet"));
  }
  function minePage(main, footer) {
    main.appendChild(heading(W.mineTitle));
    var area = el("textarea");
    area.placeholder = W.minePlaceholder;
    area.value = mineDraft;
    area.addEventListener("input", function () { mineDraft = area.value; syncGuard(); });
    main.appendChild(area);
    main.appendChild(el("p", "muted", W.mineHint));
    if (!aiBlocked()) main.appendChild(btn(W.splitWithAi, splitWithAi, "quiet"));
    if (splitNote) main.appendChild(el("p", "note", splitNote));
    main.appendChild(btn(W.startPick, function () { startMine(area.value); }, "primary"));
  }
  /* ---- word bank: AI picks kept for scenes, open-source dish pack, import / export ---- */
  function exportBank() {
    if (bankBusy || !canFiles()) return;
    bankBusy = true; bankNote = "";
    var p;
    try {
      var doc = M.exportBank(bankBase(), S.extra, PAD.lang === "en" ? "en" : "zh");
      p = PAD.exportFile({ name: "pick-one-bank.json", type: "application/json", data: JSON.stringify(doc, null, 1) });
    } catch (e) { bankBusy = false; bankNote = W.bankFail; render(); return; }
    Promise.resolve(p).then(function (r) {
      bankBusy = false;
      bankNote = r === "saved" ? W.bankSaved : "";
      if (page === "bank") render();
    }, function () { bankBusy = false; bankNote = W.bankFail; if (page === "bank") render(); });
  }
  function importBank() {
    if (bankBusy || !canFiles()) return;
    bankBusy = true; bankNote = "";
    var p;
    try { p = PAD.importFile({ accept: ["application/json", ".json"] }); }
    catch (e) { bankBusy = false; bankNote = W.bankFail; render(); return; }
    Promise.resolve(p).then(function (f) {
      bankBusy = false;
      if (!f) { if (page === "bank") render(); return; }
      var parsed = M.parseBank(f.data);
      if (!parsed) { bankNote = W.bankBad; if (page === "bank") render(); return; }
      var base = bankBase();
      var r = M.mergeExtra(S.extra, parsed, function (id) { return base[id]; }, M.EXTRA_MAX);
      if (r.added) { save(); sfx("ok"); }
      bankNote = r.added
        ? fill(W.bankDone, { n: r.added, m: r.scenes }) + (r.skipped ? (PAD.lang === "en" ? " · " : "，") + fill(W.bankSkip, { k: r.skipped }) : "")
        : W.bankNone;
      if (page === "bank") render();
    }, function () { bankBusy = false; bankNote = W.bankFail; if (page === "bank") render(); });
  }
  function addPack() {
    if (bankBusy || typeof POPack !== "object" || !POPack || !POPack.scenes) return;
    var r = M.mergeExtra(S.extra, { scenes: POPack.scenes }, function (id) { return W.bank[id]; }, M.EXTRA_MAX);
    if (r.added) { save(); sfx("ok"); } else sfx("tap");
    bankNote = r.added ? fill(W.packDone, { n: r.added }) : W.packNone;
    render();
  }
  function bankPage(main, footer) {
    main.appendChild(heading(W.bankTitle));
    main.appendChild(el("p", "muted", fill(W.bankSum, { b: builtinCount(), n: extraCount() })));
    if (bankNote) main.appendChild(el("p", "note", bankNote));
    var rows = [], sep = PAD.lang === "en" ? ", " : "、";
    allScenes().forEach(function (sc) {
      var ex = S.extra && Array.isArray(S.extra[sc.id]) ? S.extra[sc.id] : [];
      if (!ex.length) return;
      var row = el("div", "listrow"), txt = el("div", "txt");
      txt.appendChild(el("span", "rowline", fill(W.bankRow, { label: sc.label, n: ex.length })));
      txt.appendChild(el("span", "muted", ex.join(sep)));
      row.appendChild(txt);
      rows.push(row);
    });
    if (!rows.length) main.appendChild(el("p", "muted", W.bankEmpty));
    if (canFiles()) {
      main.appendChild(btn(W.exportBank, exportBank, "primary"));
      main.appendChild(btn(W.importBank, importBank, "quiet"));
    } else {
      main.appendChild(el("p", "note", W.noFiles));
    }
    if (typeof POPack === "object" && POPack && POPack.scenes && PAD.lang !== "en") {
      main.appendChild(btn(W.packAdd, addPack, "quiet"));
      main.appendChild(el("p", "muted", W.packNote));
    }
    rows.forEach(function (row) { main.appendChild(row); });
    footer.appendChild(btn(W.back, function () { go("home"); }, "quiet"));
  }
  function logPage(main, footer) {
    main.appendChild(heading(W.logTitle));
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
    if (confirmClear) {
      main.appendChild(el("p", "note", W.confirmClear));
      footer.appendChild(btn(W.cancel, function () { confirmClear = false; render(); }, "primary"));
      footer.appendChild(btn(W.clear, function () {
        S.picks = []; S.last = {}; confirmClear = false; save(); sfx("tap"); render();
      }, "quiet"));
    } else if (S.picks.length) {
      footer.appendChild(btn(W.clear, function () { confirmClear = true; render(); }, "quiet"));
    }
  }
  function helpPage(main, footer) {
    main.appendChild(el("h2", null, W.helpTitle));
    [W.help1, W.help2, W.help3, W.help4, W.help5, W.help6].forEach(function (s) { main.appendChild(el("p", "muted", s)); });
    if (PAD.ai && typeof PAD.ai.openSettings === "function")
      main.appendChild(btn(W.aiLine, function () { openAiLine(); }, "quiet"));
    footer.appendChild(btn(W.back, function () { go("home"); }, "primary"));
  }

  function render() {
    stage.className = (page === "proposal" || page === "done") ? "p-card" : "";
    stage.textContent = "";
    var main = el("main"), footer = el("footer");
    if (statusMsg) main.appendChild(el("p", "note", statusMsg));
    if (page === "home") homePage(main, footer);
    else if (page === "scenes") scenesPage(main, footer);
    else if (page === "sceneNew") sceneNewPage(main, footer);
    else if (page === "proposal") proposalPage(main, footer);
    else if (page === "done") donePage(main, footer);
    else if (page === "mine") minePage(main, footer);
    else if (page === "bank") bankPage(main, footer);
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
        else if (page !== "home") {
          if (session && session.call) { try { session.call.stop(); } catch (e) {} session.call = null; }
          session = null;
          go(backTarget());
        }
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
