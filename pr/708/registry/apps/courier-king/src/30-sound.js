/* 单王: sounds and one short song, all original (MIT). The game reads fine without any of it. */
var SND = {
  /* the road at work: a bass that gallops between kicks, short riffs with air for the effects. G dorian, 32 bars; `last`,
     the last minute, is the same piece a whole step up and faster. The kick is a 16th on the triangle that falls two octaves */
  song: { bpm: 160,
    p1: "@1 v8 l16 @1v6o3ggrggrgrggrgb-rgr | o3ggrggrgr>cr<b-rgr8. | o3ggrggrgrggrgb-rgr | o3ggrggr8.@1v8r>grab-r>cr" +
      "| o5d8re8rdr<arb-8r4 | r4o4grb-r>c8<b-ar4 | o5d8rf8rdrcr<b-8r4 | r4o4gr>cre8dcr4" +
      "| o5d8re8rdr<arb-8r4 | r4o4grb-r>d8c<b-r4 | o4a8r>c8r<arfra8r4 | r4o4ar>crddre8r8." +
      "| @2v5o5f4r8d8r8f8r4 | o5c4r8<a8r8>c8r4 | o5d4r8<b-8r8>d8r4 | o5e4r8g8r8e8r4" +
      "| r1 | @1v7r2r8o5c8r8e8 | o5d8re8rdrererfr8. | v8o5g8ra8rarr2" +
      "| o5d8re8rdr<arb-8r4 | r4o4grb-r>c8<b-ar4 | o5d8rf8rdrcr<b-8r4 | r4o4gr>cre8dcr4" +
      "| o5g8rf8rdrerd8r4 | o5f8rd8rcrdrc8r4 | o5e8rd8rcrerg8r4 | o5a8rg8raraarar4" +
      "| o4b-8r>drrf8e8rcrrg8 | o5g8r4.drcr<b-rar | o4b-8r>drrf8e8rcrrg8 | o5ararr4r2",
    p2: "l16 @0v7o4[g64b-64>d32r8<]2g64b-64>d32r[<g64b-64>d32r8]2<g64b-64>d32r | o4[g64b-64>d32r8<]2g64b-64>d32r[<f64a64>c32r8]2<f64a64>c32r | o4[g64b-64>d32r8<]2g64b-64>d32r[<g64b-64>d32r8]2<g64b-64>d32r | o4[f64a64>c32r8<]2f64a64>c32r[<g64>c64e32r8]2<g64>c64e32r" +
      "| [o4[r8g64b-64>d32r<]3g64b-64>d32r<g64b-64>d32r]2 | o4[r8f64b-64>d32r<]3f64b-64>d32r<f64b-64>d32r | o4[r8g64>c64e32r<]3g64>c64e32r<g64>c64e32r" +
      "| [o4[r8g64b-64>d32r<]3g64b-64>d32r<g64b-64>d32r]2 | o4[r8f64a64>c32r<]3f64a64>c32r<f64a64>c32r | o4[r8f64a64>d32r<]3f64a64>d32r<f64a64>d32r" +
      "| @1v4o4[fb->d<fb->d<fb-]2 | o4[fa>c<fa>c<fa]2 | o4[dgb-dgb-dg]2 | o4[eg>c<eg>c<eg]2" +
      "| o4[fb->d<fb->d<fb-]2 | v5o4[g>ce<g>ce<g>c<]2 | v6o4[a>df<a>df<a>d<]2 | o4a>df<a>df<a>dr2" +
      "| @2v4o4b-8r>c8r<b-rfrg8gab->c | o5d8<b-gr2>dc<b-g | o4b-8r>d8r<b-rarf8b->cdf | o5e8c<gr2>c<b-ge" +
      "| o5d8rd8r<b-r>cr<b-8b->cdf | o5c8r<b-8rarb-ra8ab->ce | o5c8r<b-8rgr>cre8<g>cde | o5d8rc8rdrffrfr4" +
      "| @0v7o4[f64b-64>d32r8<]2f64b-64>d32r[<g64>c64e32r8]2<g64>c64e32r | o4[r8g64b-64>d32r<]3g64b-64>d32r<g64b-64>d32r | o4[f64b-64>d32r8<]2f64b-64>d32r[<g64>c64e32r8]2<g64>c64e32r | o4f64a64>d32r<f64a64>d32rr4r2",
    tri: "v9 l16 [[o4g64d64<g64<g64> g>g<g]4]3 | [o4g64d64<g64<g64> g>g<g]2 o4g64d64<g64<g64> f>f<f o4g64d64<g64<g64> >c<gf" +
      "| [o4g64d64<g64<g64> g>g<g]4 | [o4g64d64<g64<g64> g>g<g]3 o4g64d64<g64<g64> f>f<a | [o4g64d64<g64<g64> b->f<b-]4 | o4g64d64<g64<g64> >c<g>c o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >cc o4g64d64<g64<g64> >c o4g64d64<g64<g64> >c<g>c" +
      "| [o4g64d64<g64<g64> g>g<g]4 | [o4g64d64<g64<g64> g>g<g]3 o4g64d64<g64<g64> f>f<a | [o4g64d64<g64<g64> f>f<f]4 | o4g64d64<g64<g64> >d<a>d o4g64d64<g64<g64> >d<a o4g64d64<g64<g64> >dd o4g64d64<g64<g64> >d o4g64d64<g64<g64> >d<a>d" +
      "| o4g64d64<g64<g64> b-r8b-8r8b-8.>f<b-8r8 | o4g64d64<g64<g64> fr8f8r8f8.>c<f8r8 | o4g64d64<g64<g64> gr8g8r8g8.>d<g8r8 | o4g64d64<g64<g64> >cr8c8r8c8.<g>c8r8" +
      "| [o4g64d64<g64<g64> b-r8]4 | [o4g64d64<g64<g64> >cr8]4 | [o4g64d64<g64<g64> >d<a>d]4 | [o4g64d64<g64<g64> >d<a>d]2 o4g64d64<g64<g64> r o4g64d64<g64<g64> r o4g64d64<g64<g64> o4g64d64<g64<g64> r8" +
      "| [o4g64d64<g64<g64> g>g<g]4 | o4g64d64<g64<g64> g>g<g o4g64d64<g64<g64> g>g o4g64d64<g64<g64> gg o4g64d64<g64<g64> g o4g64d64<g64<g64> g>g<g | [o4g64d64<g64<g64> b->f<b-]4 | o4g64d64<g64<g64> >c<g>c o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >cc o4g64d64<g64<g64> >c o4g64d64<g64<g64> >c<g>c" +
      "| [o4g64d64<g64<g64> g>g<g]4 | o4g64d64<g64<g64> f>f<f o4g64d64<g64<g64> f>f o4g64d64<g64<g64> ff o4g64d64<g64<g64> f o4g64d64<g64<g64> f>f<f | [o4g64d64<g64<g64> >c<g>c]4 | o4g64d64<g64<g64> >d<a>d o4g64d64<g64<g64> >d<a o4g64d64<g64<g64> >dd o4g64d64<g64<g64> >d o4g64d64<g64<g64> >d<a>d" +
      "| o4g64d64<g64<g64> b->b- o4g64d64<g64<g64> b->b- o4g64d64<g64<g64> b- o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >c | [o4g64d64<g64<g64> g>g<g]4 | o4g64d64<g64<g64> b->b- o4g64d64<g64<g64> b->b- o4g64d64<g64<g64> b- o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >c<g o4g64d64<g64<g64> >c | o4g64d64<g64<g64> r o4g64d64<g64<g64> r o4g64d64<g64<g64> >d<a>d o4g64d64<g64<g64> rr o4g64d64<g64<g64> r o4g64d64<g64<g64> >d<a",
    noise: "l16 v6X4X8v4xv2xv5xv2xv4xv2xv7X8v4xv2x | [[v5xv2xv4xv2xv7X8v4xv2x]2]2 | v5xv2xv4xv2xv7X8v4xv2xv5xv3Xv5Xv3Xv7X8v5XX" +
      "| v6X4X8v4xv2xv5xv2xv4xv2xv7X8v4xv2x | [[v5xv2xv4xv2xv7X8v4xv2x]2]2 | v5xv2xv4xv2xv7X8v4xv3Xv2xv3Xv5xv2xv7X8v4xv4x" +
      "| [[v5xv2xv4xv2xv7X8v4xv2x]2]3 | v5xv2xv4xv2xv7X8v4xv2xv5xv3Xv5Xv3Xv7X8v5XX" +
      "| [v5x8v2x8v3x8v2xxv6X4v3x8v2xv3x]4" +
      "| [v5X8v2xv3x]4 | [v5X8v3X8]4 | [v3Xv2X]2[v4Xv3X]2[v5Xv4X]4 | v7X8v3xxv7X8v3xxv5Xv7X8v5Xv7X8XX" +
      "| v6X4X8v4xv2xv5xv2xv4xv2xv7X8v4xv2x | [v5xv2xv4xv2xv7X8v4xv3Xv2xv3Xv5xv2xv7X8v4xv4x]6" +
      "| v5xv2xv4xv2xv7X8v4xv2xv5xv3Xv5Xv3Xv7X8v5XX" +
      "| [v5xv2xxv4Xv7X8v4xv2x]2 | v5xv2xv4xv2xv7X8v4xv3Xv2xv3Xv5xv2xv7X8v4xv4x | [v5xv2xxv4Xv7X8v4xv2x]2 | v7X8X8X8v3xxv5Xv3XXv5Xv3Xv5Xv7XX" },
  last: { bpm: 172,
    p1: "@1 v8 l16 o5e8rf+8rer<br>c8r4 | r4o4ar>crd8c<br4 | o5e8rg8rerdrc8r4 | r4o4ar>drf+8edr4" +
      "| o5a8rg8rerf+re8r4 | o5g8re8rdrerd8r4 | o5f+8re8rdrf+ra8r4 | o5b8ra8rbrbbrbr4" +
      "| o5g8.re8rgr8g8e8r8 | o5d8.r<b8r>dr8d8<b8r8 | o5e8.rc8rer8e8g8r8 | o5f+8.ra8rf+r8f+8a8r8" +
      "| o5ggrergrgr2 | o5aarf+rarar2 | o5bbrarbbrarbbr4 | o5brbrr4r2" +
      "| o5e8rf+8rer<br>c8r4 | r4o4ar>crd8c<br4 | o5e8rg8rerdrc8r4 | r4o4ar>drf+8edr4" +
      "| o5c8rerrg8f+8rdrra8 | o5a8r4.erdrcr<br | o5c8rerrg8f+8rdrra8 | o5brbrr4r2",
    p2: "l16 @2v4o5c8rd8rcr<gra8ab>cd | o5e8c<ar2>edc<a | o5c8re8rcr<brg8>cdeg | o5f+8d<ar2>dc<af+" +
      "| o5e8re8rcrdrc8cdeg | o5d8rc8r<br>cr<b8b>cdf+ | o5d8rc8r<ar>drf+8<a>def+ | o5e8rd8rerggrgr4" +
      "| @1v5o4[g>ce<g>ce<g>c<]2 | o4[gb>d<gb>d<gb]2 | o4[ea>c<ea>c<ea]2 | o4[f+a>d<f+a>d<f+a]2" +
      "| o4[g>ce<g>ce<g>c<]2 | o4[a>df+<a>df+<a>d<]2 | v6o4[b>eg<b>eg<b>e<]2 | o4b>eg<b>eg<b>er2" +
      "| @0v7o4[r8a64>c64e32r<]3a64>c64e32r<a64>c64e32r | o4[r8a64>c64e32r<]3a64>c64e32r<a64>c64e32r | o4[r8g64>c64e32r<]3g64>c64e32r<g64>c64e32r | o4[r8a64>d64f+32r<]3a64>d64f+32r<a64>d64f+32r" +
      "| @0v7o4[g64>c64e32r8<]2g64>c64e32r[<a64>d64f+32r8]2<a64>d64f+32r | o4[r8a64>c64e32r<]3a64>c64e32r<a64>c64e32r | o4[g64>c64e32r8<]2g64>c64e32r[<a64>d64f+32r8]2<a64>d64f+32r | o4g64b64>e32r<g64b64>e32rr4r2",
    tri: "v9 l16 [o4a64e64<a64<a64> a>a<a]4 | o4a64e64<a64<a64> a>a<a o4a64e64<a64<a64> a>a o4a64e64<a64<a64> aa o4a64e64<a64<a64> a o4a64e64<a64<a64> a>a<a | [o4a64e64<a64<a64> >cgc]4 | o4a64e64<a64<a64> >d<a>d o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >dd o4a64e64<a64<a64> >d o4a64e64<a64<a64> >d<a>d" +
      "| [o4a64e64<a64<a64> a>a<a]4 | o4a64e64<a64<a64> g>g<g o4a64e64<a64<a64> g>g o4a64e64<a64<a64> gg o4a64e64<a64<a64> g o4a64e64<a64<a64> g>g<g | [o4a64e64<a64<a64> >d<a>d]4 | o4a64e64<a64<a64> >e<b>e o4a64e64<a64<a64> >e<b o4a64e64<a64<a64> >ee o4a64e64<a64<a64> >e o4a64e64<a64<a64> >e<b>e" +
      "| [o4a64e64<a64<a64> >cgc]4 | o4a64e64<a64<a64> g>g<g o4a64e64<a64<a64> g>g o4a64e64<a64<a64> gg o4a64e64<a64<a64> g o4a64e64<a64<a64> g>g<g | [o4a64e64<a64<a64> a>a<a]4 | o4a64e64<a64<a64> >d<a>d o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >dd o4a64e64<a64<a64> >d o4a64e64<a64<a64> >d<a>d" +
      "| [o4a64e64<a64<a64> >cgc]4 | [o4a64e64<a64<a64> >d<a>d]4 | [o4a64e64<a64<a64> >e<b>e]4 | [o4a64e64<a64<a64> >e<b>e]2 o4a64e64<a64<a64> r o4a64e64<a64<a64> r o4a64e64<a64<a64> o4a64e64<a64<a64> r8" +
      "| [o4a64e64<a64<a64> a>a<a]4 | o4a64e64<a64<a64> a>a<a o4a64e64<a64<a64> a>a o4a64e64<a64<a64> aa o4a64e64<a64<a64> a o4a64e64<a64<a64> a>a<a | [o4a64e64<a64<a64> >cgc]4 | o4a64e64<a64<a64> >d<a>d o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >dd o4a64e64<a64<a64> >d o4a64e64<a64<a64> >d<a>d" +
      "| o4a64e64<a64<a64> >c>c o4a64e64<a64<a64> >c>c o4a64e64<a64<a64> >c o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >d | [o4a64e64<a64<a64> a>a<a]4 | o4a64e64<a64<a64> >c>c o4a64e64<a64<a64> >c>c o4a64e64<a64<a64> >c o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >d<a o4a64e64<a64<a64> >d | o4a64e64<a64<a64> r o4a64e64<a64<a64> r o4a64e64<a64<a64> >e<b>e o4a64e64<a64<a64> rr o4a64e64<a64<a64> r o4a64e64<a64<a64> >e<b",
    noise: "l16 v6X4Xv4Xv6xv3Xv6xv3xv5xv3Xv7Xv4Xv6xv3X | [v6xv3xv5xv4Xv7Xv4Xv5Xv3xv4Xv6xv5xv3Xv7Xv4Xv5Xv5X | [v6xv3xv5xv3Xv7Xv4Xv6xv3X]2]3" +
      "| v5xv2xv4xv2xv7X8v4xv2xv5xv3Xv5Xv3Xv7X8v5XX" +
      "| v6X4Xv4Xv6xv3Xv6xv3xv5xv3Xv7Xv4Xv6xv3X | [[v6xv3xv5xv3Xv7Xv4Xv6xv3X]2]2 | v6xv3xv5xv4Xv7Xv4Xv5Xv3xv4Xv6xv5xv3Xv7Xv4Xv5Xv5X" +
      "| [v5X8v3xv4x]4 | [v5X8v4X8]4 | [v4Xv3X]4[v5Xv4X]4 | v7X8v3xxv7X8v3xxv5Xv7X8v5Xv7X8XX" +
      "| v6X4Xv4Xv6xv3Xv6xv3xv5xv3Xv7Xv4Xv6xv3X | v6xv3xv5xv4Xv7Xv4Xv5Xv3xv4Xv6xv5xv3Xv7Xv4Xv5Xv5X | [v6xv3xv5xv3Xv7Xv4Xv6xv3X]2 | v6xv3xv5xv4Xv7Xv4Xv5Xv3xv4Xv6xv5xv3Xv7Xv4Xv5Xv5X" +
      "| [v5xv2xxv4Xv7X8v4xv2x]2 | v5xv2xv4xv2xv7X8v4xv3Xv2xv3Xv5xv2xv7X8v4xv4x | [v5xv2xxv4Xv7X8v4xv2x]2 | v7X8X8X8v3xxv5Xv3XXv5Xv3Xv5Xv7XX" },
  /* the hand on the throttle, before the start: a short grunt, higher the further it opens */
  throttle: function (x) { game.sfx({ wave: "square", duty: 1, from: 58 + 62 * x, to: 66 + 90 * x, ms: 110, attack: 6, decay: 60, vol: 0.2, vibrato: { depth: 2, rate: 20 } }); },
  /* two revs and away: up, off the gas, up through the gears. The wobble is the engine turning over */
  engine: function () {
    [[0, 70, 230, 270, 0.3], [0.28, 220, 105, 190, 0.24], [0.48, 105, 270, 330, 0.32], [0.82, 175, 330, 620, 0.26]].forEach(function (r, i) {
      game.after(r[0], function () {
        game.sfx({ wave: "square", duty: 1, from: r[1], to: r[2], ms: r[3], attack: 8, decay: i === 3 ? 480 : 60, vol: r[4], vibrato: { depth: 1.6, rate: 20 } });
        if (i !== 1) game.sfx({ wave: "noise", from: 260, to: i === 3 ? 1500 : 900, ms: r[3], attack: 10, decay: r[3] - 20, vol: 0.22 });
      });
    });
  },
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
