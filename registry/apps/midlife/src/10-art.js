/* 中年修炼手册 / MidLife: shared art. The hobbies' 16 x 16 icons, small stars, and you: a middle-aged man drawn
   by the people engine (src/60-people.js, a copy of the Night Market's), so his look is a look code like anyone's.
   MIT License. Copyright (c) 2026 Haowei Wu. */
ML.ICON = LoGame.sprites({

fish: [
"................",
"................",
"................",
"................",
".....000000....0",
"...0033333300.00",
"..03033333333000",
"..03333333333300",
"..03333333333300",
"...033333333300.",
"....0033333300.0",
".....000000....0",
"................",
"................",
"................",
"................"],
tea: [
"................",
"......1..1......",
".....1..1.......",
"......1..1......",
".....1..1.......",
"................",
"...0000000000...",
"...0333333330000",
"...0322222230..0",
"...0333333330..0",
"...0333333330000",
"....03333330....",
".....000000.....",
"..000000000000..",
"................",
"................"],
foot: [
"................",
"....1...1...1...",
"...1...1...1....",
"....1...1...1...",
"................",
"..000000000000..",
"..022222222220..",
"..011111111110..",
"..002020202000..",
"..021212121210..",
"..000000000000..",
"..021212121210..",
"..021212121210..",
"..000000000000..",
"...0........0...",
"................"],
cup: [
"................",
"......0000......",
".....033330.....",
".....000000.....",
".....022220.....",
".....033330.....",
".....023320.....",
".....023320.....",
".....023320.....",
".....023320.....",
".....023320.....",
".....023320.....",
".....022220.....",
".....000000.....",
"................",
"................"],
quit: [
"................",
"..0..........0..",
"...0........0...",
"....0......0....",
".....0....0.....",
"......0..0......",
".......00.......",
"0000000000000000",
"0333333333330110",
"0000000000000000",
"......0..0......",
".....0....0.....",
"....0......0....",
"...0........0...",
"..0..........0..",
"................"],
lock: [
"................",
"................",
"......0000......",
".....0....0.....",
".....0....0.....",
".....0....0.....",
"....00000000....",
"....01111110....",
"....01100110....",
"....01100110....",
"....01111110....",
"....01111110....",
"....00000000....",
"................",
"................",
"................"]
});
/* the beads' icon: eight beads round a ring, drawn from the ring's maths so it stays round */
ML.ICON.beads = (function () {
  var rows = [], x, y, k;
  for (y = 0; y < 16; y++) rows.push("................".split(""));
  var bead = [".00.", "0320", "0220", ".00."];
  for (k = 0; k < 8; k++) {
    var a = k / 8 * Math.PI * 2 - Math.PI / 2, cx = Math.round(7.5 + Math.cos(a) * 5.2), cy = Math.round(7.5 + Math.sin(a) * 5.2);
    for (y = 0; y < 4; y++) for (x = 0; x < 4; x++) if (bead[y][x] !== ".") {
      var px = cx - 2 + x, py = cy - 2 + y;
      if (px >= 0 && px < 16 && py >= 0 && py < 16) rows[py][px] = bead[y][x];
    }
  }
  return LoGame.sprite(rows.map(function (r) { return r.join(""); }));
})();
ML.STAR = LoGame.sprites({
  on: ["..0..", ".000.", "00000", ".000.", ".0.0."],
  off: ["..1..", ".1.1.", "11.11", ".1.1.", ".1.1."]
});
/* n of three stars in a row from x, y; tone for the filled ones on a dark ground */
ML.drawStars = function (g, x, y, n, light) {
  for (var i = 0; i < 3; i++) {
    if (i < n) g.sprite(ML.STAR.on, x + i * 6, y, light ? { color: PAPER } : null);
    else g.sprite(ML.STAR.off, x + i * 6, y, light ? { color: MID } : null);
  }
};

/* ---------------- you ----------------
   A fixed look, built from the engine's fields: a side parting going thin, square glasses, tired eyes, stubble,
   a light polo shirt, dark trousers and slippers. Moods change only the face, for the moment. */
ML.ME = (function () {
  var l = NMPeople.defaults();
  l.height = 3; l.build = 6; l.head = 3; l.hair = 2; l.hairTone = 1; l.eyes = 9; l.brows = 1; l.mouth = 1;
  l.beard = 1; l.glasses = 2; l.top = 2; l.topTone = 2; l.bottom = 0; l.bottomTone = 1; l.shoes = 4; l.shoeTone = 1;
  return l;
})();
ML.MOODS = {
  calm: {},
  happy: { eyes: 2, mouth: 0 },
  hot: { eyes: 4, brows: 4, mouth: 6 },
  cold: { eyes: 3, brows: 5, mouth: 1 },
  proud: { eyes: 5, mouth: 5 }
};
var meCache = {};
/* size "street" (27 x 40) or "full" (64 x 96), dir 0 front 1 back 2 right, frame 0-2, mood a key of ML.MOODS */
ML.me = function (size, dir, frame, mood) {
  var key = size + dir + "." + (frame | 0) + "." + (mood || "calm");
  if (!meCache[key]) {
    var l = {}, m = ML.MOODS[mood || "calm"] || {}, k;
    for (k in ML.ME) l[k] = ML.ME[k];
    for (k in m) l[k] = m[k];
    meCache[key] = NMPeople.render(l, { size: size, dir: dir | 0, frame: frame | 0 });
  }
  return meCache[key];
};
/* draw a picture from the engine standing on (x, footY), x under the person's middle */
ML.stand = function (g, f, x, footY, flip) {
  g.sprite(f, Math.round(flip ? x - (f.w - 1 - f.ax) : x - f.ax), Math.round(footY) - f.h, flip ? { flip: true } : null);
};
