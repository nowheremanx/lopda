/* 单王: the first screen. The cover from edge to edge, the name in the sky, and one way in (lo-title, sdk/LO-TITLE.md). The
   street underneath waits; what comes after it is decided in 40-game.js (enter). */
var titleCanvas = null, titleMenu = null;
function titleUp() {
  if (titleMenu || typeof LoTitle === "undefined") return;
  var n = COVER.w * COVER.h, raw = atob(COVER.data), base = new Uint8Array(n), px = new Uint8Array(n), i;
  for (i = 0; i < n; i++) base[i] = 3 - (raw.charCodeAt(i >> 2) >> (i % 4) * 2 & 3);
  px.set(base);
  titleCanvas = document.createElement("canvas"); titleCanvas.className = "lotitle"; document.body.appendChild(titleCanvas);
  titleMenu = LoTitle.mount(titleCanvas, {
    /* the wet road moves a little: its rows slide a pixel left and right */
    art: { w: COVER.w, h: COVER.h, px: px, focus: 164, calm: 236, fps: 6, paint: function (p, t) {
      for (var y = 236; y < COVER.h; y++) { var d = Math.round(Math.sin(t * 1.6 + y * 0.9) * 1.2), at = y * COVER.w; for (var x = 0; x < COVER.w; x++) p[at + x] = base[at + Math.max(0, Math.min(COVER.w - 1, x + d))]; }
    } },
    title: { text: WORDS.title, y: 12, scale: 6 }, theme: "light", base: "plate", menu: "buttons",
    items: [{ label: WORDS.enter }], index: 0, note: titleNote(), hint: T({ zh: "A 进入", en: "A: play" }),
    onPick: function () { game.sfx("ok"); enter(); }
  });
}
function titleNote() { return SAVE.day > 1 ? CK.FIRST + CK.year(SAVE.day) + "  " + WORDS.day.replace("{n}", SAVE.day) + "  " + WORDS.cash + SAVE.cash : WORDS.pitch; }
function titleDown() {
  if (titleMenu && titleMenu.destroy) titleMenu.destroy();
  if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
  titleMenu = titleCanvas = null;
}
