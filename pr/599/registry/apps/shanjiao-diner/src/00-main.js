/* 山脚小馆 — the game object and a few globals. */
/* The world stays 216 x 240; on a phone the canvas grows around it and
 * paintBands (src/26-bands.js, loaded after this file) paints the diner's
 * walls, shelf and floor outside it (sdk/UI.md 13).  The wrapper only calls
 * paintBands at draw time, so the name is there by then. */
var game = LoGame.create({
  width: 216, height: 240, lang: "zh", fill: true,
  bands: function (s, stage) { paintBands(s, stage); }
});

/* Which screen's scenery the bands paint.  Set by the scene wrapper below; a
 * dialog or a choice leaves it alone, so its room stays behind it.  The event
 * overlay (dawn, shop, forest) keeps the diner around it too. */
var bandScreen = "title";

/* SELECT opens the codex from any playable scene.  It used to toggle a
 * layout grid, which looked like a bug to players; the grid is still in
 * UI.debug for development, but no key in the game reaches it. */
var sceneBase = game.scene;
game.scene = function (name, def) {
  var update = def.update, enter = def.enter;
  /* backSync in enter too: a scene can open with a dialog (the morning's story), and lo-game's own dialog
   * overlays never run this wrapper */
  def.enter = function (args) { backSync(name); if (enter) return enter.call(this, args); };
  def.update = function (dt) {
    bandScreen = name;
    backSync(name);
    var canCodex = !busy && name !== "title" && name !== "help" && name !== "ending" &&
                   name !== "event" && name !== "battle" && name !== "codex";
    if (canCodex && game.pressed("select")) {
      game.sfx("tap");
      game.push("codex", { from: name });
      return;
    }
    if (update) update.call(this, dt);
  };
  return sceneBase.call(game, name, def);
};

/* ◂ (runtime 1.9.0, SPEC.md 6.10, UI.md 8.1): the title does not take it, so there ◂ closes the app.  On any other
 * screen ◂ goes back to the title, except during the evening (held HOME, see setServiceLive): there it pauses the
 * service first, and ◂ in that pause goes to the title.  While a dialog or a choice is up (busy) it waits.  The
 * scene wrapper above calls backSync with the scene that is updating. */
var backOn = false, backScene = "title";
function backSync(name) {
  backScene = name;
  var want = name !== "title";
  if (want === backOn || typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  backOn = want;
  if (want) PAD.on("back", onBack); else PAD.off("back", onBack);
}
function onBack() {
  if (busy || backScene === "title") return;
  if (serviceLive) {
    if (backScene !== "service" || !SERV || SERV.done) return;   /* a guest's scene over the evening: it ends on its own */
    if (!SERV.paused) { SERV.paused = true; SERV.pauseSel = 0; game.sfx("tap"); return; }
  }
  toTitle();
}
/* The title's 继续 must start from the save, not from this run's memory: an evening left half way was never written,
 * and it starts again from its own save (#421).  So read the save again before the title shows. */
function toTitle() {
  busy = true;
  game.sfx("tap");
  var go = function () { if (serviceLive) setServiceLive(false); game.go("title"); };
  game.load(SAVE_KEY).then(function (v) { if (!bootFailed && v && v.v === SAVE_VERSION) bootSave = v; }, function () {}).then(go);
}

var T = game.t;
var W = 216, H = 240;
var SAVE_KEY = "diner";
var SAVE_VERSION = 1;
var busy = false;
var toast = { text: "", until: 0 };
function sayToast(text) { toast.text = text; toast.until = game.time + 2.6; }
document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
