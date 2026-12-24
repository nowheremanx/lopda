/* 单王: sounds and one short song, all original (MIT). The game reads fine without any of it. */
var SND = {
  /* C major, eight bars: a walking bass, off-beat chords, a small tune that leaves room for the effects */
  song: { bpm: 126,
    p1: "@1 v7 o5 l8 r e g e >c4 <b a | g4 e4 r d e f | a4 a b >c <a f4 | g4. f e4 d4 | r e g e >c4 d c | <b4 g+4 r e g+ b | >c4 <a f a4 >c4 | <b a g f d4 r4",
    p2: "@0 v4 o4 l8 [r c r c r c r c | r <a> r <a> r <a> r <a> | r f r f r f r f | r d r d r d r d]2",
    tri: "v10 o2 l8 c4 g c c g >c <g | a4 >e <a a >e <a >e< | f4 >c <f f >c <f >c< | g4 >d <g g b >d <b | c4 g c c g >c <g | e4 b e e g+ b g+ | f4 >c <f f a >c <a | g4 >d <g g b >d <b",
    noise: "l8 [v5 x r v3 x r v6 X r v3 x x]8" },
  pick: function () { game.sfx({ wave: "triangle", from: 392, to: 587, ms: 90, attack: 4, decay: 84, vol: 0.7 }); },
  /* a drop climbs one step for every order in the run */
  drop: function (n) {
    var step = [523, 587, 659, 698, 784, 880, 988, 1047][Math.min(7, n - 1)];
    game.sfx({ wave: "triangle", from: step, to: step, ms: 200, attack: 3, decay: 190, vol: 0.85 });
    game.sfx({ wave: "triangle", from: step / 2, to: step * 0.75, ms: 130, attack: 3, decay: 120, vol: 0.5 });
  },
  /* the road is yours: a bright climb, under the drop that earned it */
  wave: function () { [0, 1, 2, 3].forEach(function (i) { game.after(0.09 * i, function () { game.sfx({ wave: "triangle", from: [523, 659, 784, 1047][i], to: [523, 659, 784, 1047][i], ms: i === 3 ? 420 : 110, attack: 3, decay: i === 3 ? 410 : 100, vol: 0.8 }); }); }); },
  /* gold: two bright calls */
  gold: function () { [0, 1, 2, 3].forEach(function (i) { game.after(0.11 * i, function () { var f = [784, 1175, 784, 1175][i]; game.sfx({ wave: "triangle", from: f, to: f, ms: 130, attack: 3, decay: 120, vol: 0.75 }); }); }); },
  bus: function () { game.sfx({ wave: "square", duty: 1, from: 196, to: 196, ms: 160, attack: 10, decay: 140, vol: 0.18 }); },
  late: function () { game.sfx({ wave: "triangle", from: 330, to: 262, ms: 220, attack: 5, decay: 200, vol: 0.6 }); },
  turn: function () { game.sfx({ wave: "noise", from: 1500, to: 900, ms: 45, attack: 3, decay: 40, vol: 0.1 }); },
  brake: function () { game.sfx({ wave: "noise", from: 2600, to: 1200, ms: 140, attack: 6, decay: 130, vol: 0.16 }); },
  crash: function () { game.sfx({ wave: "noise", from: 700, to: 90, ms: 320, attack: 2, decay: 310, vol: 0.7 }); game.sfx({ wave: "triangle", from: 180, to: 60, ms: 260, attack: 2, decay: 250, vol: 0.7 }); },
  stolen: function () { game.sfx({ wave: "triangle", from: 440, to: 247, ms: 190, attack: 5, decay: 180, vol: 0.55 }); },
  rush: function () { game.sfx({ wave: "triangle", from: 659, to: 659, ms: 110, attack: 4, decay: 100, vol: 0.6 }); game.sfx({ wave: "square", duty: 1, from: 330, to: 330, ms: 240, attack: 8, decay: 220, vol: 0.2 }); }
};
