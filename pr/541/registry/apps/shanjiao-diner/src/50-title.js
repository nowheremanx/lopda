/* Title and the help screen. */
var TITLE_SEL = 0;
var titleCanvas = null, titleMenu = null, titleActs = [], titleMoved = false, titleSynced = false;

function titleOptions() {
  var opts = [];
  /* a save that cannot be read (or is newer) is kept as it is: no new game over it */
  if (!bootFailed) {
    /* a finished week keeps its record; 结局 shows it again */
    if (bootSave) opts.push({ id: "continue", label: bootSave.phase === "ending" ? "结局" : "继续" });
    opts.push({ id: "new", label: bootSave ? "新局" : "开始" });
  }
  opts.push({ id: "help", label: "说明" });
  return opts;
}

function titleSpec() {
  var opts = titleOptions(), items = [], acts = [], note;
  for (var i = 0; i < opts.length; i++) {
    var item = { label: opts[i].label };
    if (opts[i].id === "continue" && bootSave) {
      item.status = bootSave.phase === "ending" ? "七天已过" : "第" + bootSave.day + "天";
    }
    if (!booted && i === 0) {
      item.locked = true;
      item.reason = "读取中…";
      acts.push("locked");
    } else {
      acts.push(opts[i].id);
    }
    items.push(item);
  }
  /* Keep the menu in the shared title's two-item range without making an unreadable
     save startable: the locked word explains the same restriction as the old warning. */
  if (booted && bootFailed) {
    items.unshift({
      label: bootSave ? "新局" : "开始",
      locked: true,
      reason: bootNewer ? "请先更新程序" : "请在设置里清除旧档"
    });
    acts.unshift("locked");
  }
  if (!booted) note = "读取存档…";
  else if (bootNewer) note = "存档来自新版，请先更新";
  else if (bootFailed) note = "存档读不出，设置里清除";
  else if (bootSave && bootSave.phase === "ending") note = "这一周的故事已经写完";
  else note = "采买 · 备菜 · 开门";
  return { items: items, acts: acts, index: 0, note: note, hint: "选 · A 确定" };
}

function titleRefresh() {
  if (!titleMenu) return;
  /* If a save finishes loading after a move, keep the item rather than its old index. */
  var at = titleMenu.index(), was = titleActs[at], e = titleSpec();
  var next = titleMoved ? e.acts.indexOf(was) : 0;
  titleActs = e.acts;
  TITLE_SEL = next >= 0 ? next : Math.min(at, e.items.length - 1);
  titleMenu.set({ items: e.items, note: e.note, index: TITLE_SEL });
}

/* The shared title canvas sits above the game canvas; dialogs temporarily use the game canvas. */
function titleShow(on) {
  if (!titleCanvas) return;
  titleCanvas.style.display = on ? "block" : "none";
  titleCanvas.style.pointerEvents = on ? "auto" : "none";
}

function titleUnmount() {
  if (titleMenu && titleMenu.destroy) titleMenu.destroy();
  titleMenu = null; titleActs = [];
  if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
  titleCanvas = null;
}

function titlePaint(px, t) {
  /* ART.title is the existing moving postcard; lo-title uses the opposite tone order from lo-game. */
  ART.title(game.g, t);
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    px[y * W + x] = 3 - game.g.get(x, y);
  }
}

function titleMount() {
  if (titleMenu || typeof LoTitle === "undefined") return;
  titleCanvas = document.createElement("canvas");
  titleCanvas.className = "lotitle";
  document.body.appendChild(titleCanvas);
  var e = titleSpec(), px = new Uint8Array(W * H);
  titlePaint(px, 0);
  titleActs = e.acts;
  titleMoved = false;
  titleMenu = LoTitle.mount(titleCanvas, {
    /* the card: the picture framed on paper, the choices as buttons under it */
    layout: "card", menu: "buttons",
    art: { w: W, h: H, px: px, fps: 15, paint: titlePaint, focus: 126 },
    title: { text: "山脚小馆", x: 34, y: 23, w: 104 },
    items: e.items,
    index: e.index,
    note: e.note,
    hint: e.hint,
    onMove: function (i) { TITLE_SEL = i; titleMoved = true; game.sfx("move"); },
    onPick: function (i) { TITLE_SEL = i; titleChoose(i); },
    onLocked: function () { game.sfx("err"); }
  });
}

function newGame() {
  S = fresh();
  startDay(1);
  titleShow(false);
  game.go("morning");
}

/* A, START and a tap on the selected title word all come here. */
function titleChoose(i) {
  if (busy) return;
  var id = titleActs[i];
  if (!id || id === "locked") return;
  game.sfx("tap");
  if (id === "continue") {
    S = bootSave;
    titleShow(false);
    if (S.phase === "night") game.go("night");
    else if (S.phase === "ending") game.go("ending");
    else if (S.phase === "service") game.go("service");
    else game.go("morning");
  } else if (id === "new" && bootSave) {
    /* the only save slot: ask before a new week replaces it */
    busy = true;
    titleShow(false);
    game.choose(["开新局"], { title: "旧存档会被覆盖。开新局？", cancel: true }).then(function (c) {
      busy = false;
      if (c === 0) newGame();
      else {
        titleShow(true);
        if (titleMenu) titleMenu.redraw();
      }
    });
  } else if (id === "new") {
    newGame();
  } else {
    titleShow(false);
    game.go("help", { from: "title" });
  }
}

game.scene("title", {
  enter: function () {
    TITLE_SEL = 0;
    busy = false;
    titleSynced = booted;
    game.ambience(null);
    if (typeof stopMusic === "function") stopMusic(); else game.musicStop();
    titleUnmount();
    titleMount();
  },
  update: function () {
    if (!booted || !titleMenu) return;
    if (!titleSynced) { titleRefresh(); titleSynced = true; }
    if (busy) return;
    if (game.pressed("up")) { titleMenu.press("up"); return; }
    if (game.pressed("down")) { titleMenu.press("down"); return; }
    if (game.pressed("left")) { titleMenu.press("left"); return; }     /* the title's buttons turn left and right */
    if (game.pressed("right")) { titleMenu.press("right"); return; }
    if (game.pressed("a")) { titleMenu.press("a"); return; }
    if (game.pressed("start")) titleMenu.press("start");
  },
  /* The picture remains below the shared canvas for the save confirmation. */
  draw: function (g) { ART.title(g, game.time); },
  exit: function () { titleUnmount(); }
});

game.scene("help", {
  enter: function (args) { this.from = (args && args.from) || "title"; },
  update: function () {
    if (game.pressed("a") || game.pressed("b") || game.pressed("start") || tapWorld()) {
      game.sfx("tap");
      game.go(this.from);
    }
  },
  draw: function (g) { UI.help(g, S || { day: 1, weather: "sunny", rep: 1, money: 0 }); }
});
