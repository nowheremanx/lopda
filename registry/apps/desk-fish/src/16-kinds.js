/* The creatures. One entry is one species, and adding a species is adding an entry: nothing else in the app
   names a species. An entry has two halves.

   How it lives
     water     which tank it belongs in ("fresh"; a salt tank would list its own), and temp, the range in °C
     steps     the group sizes the fish sheet offers; one means it must live alone
     room      how much of the tank one of them takes (DF.ROOM in all)
     level     the part of the water it keeps to, 0 surface .. 1 gravel
     habit     how it spends its time: "roam", "school", "gravel", "eel" or "graze" (18-minds.js)
     eats      "water" (takes food on its way down), "gravel" (what has sunk) or "algae" (cleans the glass)
     speed     calm swimming, CSS pixels a second; shy, how far a knock drives it
     apart     ids it must not share a tank with
   How it looks: the fields of DF.look.add (14-look.js).

   The first six share one tank: soft, slightly acid water at 24-25 °C suits them all, they are peaceful, and none
   fits in another's mouth. The betta is the only one that fights, and only its own kind, so there is one of it. */
var DF = (typeof DF !== "undefined" && DF) || {};
(function () {
  var P = 0, M = 1, D = 2, I = 3, fan = DF.look.fan, row = DF.look.row;
  DF.KINDS = [];
  function kind(K) { K.apart = K.apart || []; DF.KINDS.push(DF.look.add(K)); }

  kind({
    id: "neon", zh: "红绿灯", en: "NEON TETRA",
    water: "fresh", temp: [20, 26], steps: [0, 6, 10], room: 1, level: [0.22, 0.62],
    habit: "school", eats: "water", speed: 30, shy: 1.0,
    len: 44, beat: 2.0, wave: 0.085, sway: 0.08, wide: 0.55,
    top: [[0, 0.02], [0.06, 0.070], [0.20, 0.130], [0.42, 0.150], [0.68, 0.112], [0.88, 0.060], [1, 0.050]],
    bot: [[0, 0.02], [0.06, 0.070], [0.20, 0.140], [0.42, 0.165], [0.68, 0.110], [0.88, 0.060], [1, 0.050]],
    body: P,
    fins: [
      { rays: fan(5, 0.66, -0.66, [0.30, 0.17, 0.12, 0.17, 0.30], 0.98, 0.6, -0.6), stiff: 15, tone: P, ink: D },
      { rays: row(3, 0.44, 0.58, 0.6, 1.1, 0.5, [0.21, 0.12]), stiff: 16, tone: P, ink: D },
      { rays: row(4, 0.56, 0.80, -0.6, -1.0, -0.45, [0.17, 0.08]), stiff: 16, tone: P, ink: D }
    ],
    eye: { u: 0.15, v: 0.18, r: 0.06 },
    marks: function (k) {
      k.band(0.42, 1, 0, 1, D);
      k.band(0.30, 0.46, 0.24, 0.9, I);
      k.band(-1, function (u) { return -0.10 - 0.1 * u; }, 0.46, 1, I);
      k.band(-1, -0.55, 0.14, 0.46, M);
    }
  });

  kind({
    id: "harlequin", zh: "三角灯", en: "HARLEQUIN",
    water: "fresh", temp: [22, 27], steps: [0, 6], room: 1, level: [0.12, 0.48],
    habit: "school", eats: "water", speed: 26, shy: 0.8,
    len: 52, beat: 1.8, wave: 0.080, sway: 0.08, wide: 0.5,
    top: [[0, 0.02], [0.06, 0.080], [0.22, 0.165], [0.46, 0.210], [0.70, 0.140], [0.88, 0.068], [1, 0.056]],
    bot: [[0, 0.02], [0.06, 0.085], [0.22, 0.180], [0.44, 0.220], [0.70, 0.140], [0.88, 0.066], [1, 0.056]],
    body: P,
    fins: [
      { rays: fan(7, 0.70, -0.70, [0.36, 0.25, 0.16, 0.14, 0.16, 0.25, 0.36], 0.98, 0.7, -0.7), nodes: 3, stiff: 14, tone: P, ink: I },
      { rays: row(4, 0.46, 0.62, 0.7, 1.1, 0.5, [0.25, 0.22, 0.12]), stiff: 16, tone: M, ink: I },
      { rays: row(4, 0.62, 0.82, -0.7, -1.0, -0.5, [0.19, 0.10]), stiff: 16, tone: M, ink: I },
      { rays: row(3, 0.42, 0.50, -0.8, -1.0, -0.6, [0.15, 0.10]), stiff: 14, tone: M, ink: I }
    ],
    eye: { u: 0.14, v: 0.16, r: 0.062 },
    marks: function (k) {
      k.band(0.62, 1, 0.04, 0.6, D);
      k.band(-1, -0.66, 0.14, 0.56, M);
      k.band(function (u) { return -0.70 + (u - 0.46) * 1.2; }, function (u) { return Math.min(0.46 - (u - 0.46) * 0.5, -0.70 + (u - 0.46) * 11); }, 0.46, 1, I);
      k.gill(0.27, 0.5, -0.6, 0.05, M);
    }
  });

  kind({
    id: "betta", zh: "斗鱼", en: "BETTA",
    water: "fresh", temp: [22, 30], steps: [0, 1], room: 4, level: [0.10, 0.60],
    habit: "roam", eats: "water", speed: 17, shy: 0.6, gulps: true,
    len: 74, beat: 0.95, wave: 0.085, sway: 0.16, wide: 0.6,
    top: [[0, 0.01], [0.05, 0.065], [0.20, 0.145], [0.42, 0.178], [0.66, 0.150], [0.88, 0.098], [1, 0.084]],
    bot: [[0, 0.01], [0.05, 0.060], [0.20, 0.150], [0.40, 0.188], [0.66, 0.150], [0.88, 0.096], [1, 0.084]],
    body: D,
    fins: [
      { rays: fan(12, 1.02, -1.12, [0.78, 0.98, 1.08, 1.12, 1.10, 1.00, 0.80], 0.965, 0.9, -0.9), nodes: 5, stiff: 8, tone: D, band: 0.52, bandTone: P, ray: I, ray2: M, scallop: 0.07 },
      { rays: row(9, 0.42, 0.82, 0.72, 1.55, 0.80, [0.34, 0.50, 0.62, 0.70]), nodes: 4, stiff: 9, tone: D, band: 0.50, bandTone: P, ray: I, ray2: M, scallop: 0.06 },
      { rays: row(11, 0.40, 0.92, -0.72, -1.50, -0.85, [0.24, 0.40, 0.54, 0.68]), nodes: 4, stiff: 9, tone: D, band: 0.50, bandTone: P, ray: I, ray2: M, scallop: 0.06 },
      { rays: row(3, 0.30, 0.335, -0.85, -1.35, -1.0, [0.50, 0.56, 0.40]), nodes: 4, stiff: 9, tone: P, ray: M },
      { rays: fan(7, 0.50, -0.75, [0.20, 0.27, 0.26, 0.16], 0.285, -0.22, -0.28), stiff: 9, tone: P, ray: M, flank: 1, flap: 0.8 }
    ],
    eye: { u: 0.105, v: 0.22, r: 0.040 },
    marks: function (k) {
      k.band(-1, function (u) { return -0.55 + 0.25 * u; }, 0, 0.9, M);
      k.scales(0.30, 0.96, 0.062, 0.26, P, M);
      k.band(-0.9, -0.30, 0.02, 0.13, P);
      k.gill(0.235, 0.58, -0.70, 0.05, P);
      k.gill(0.215, 0.58, -0.70, 0.05, I);
      k.mouth(0, 0, 0.055, -0.22);
    }
  });

  kind({
    id: "panda", zh: "熊猫鼠", en: "PANDA CORY",
    water: "fresh", temp: [20, 25], steps: [0, 3, 5], room: 2, level: [0.90, 1],
    habit: "gravel", eats: "gravel", speed: 34, shy: 1.0, gulps: true,
    len: 64, beat: 1.5, wave: 0.075, sway: 0.08, wide: 0.75,
    top: [[0, 0.03], [0.06, 0.095], [0.18, 0.190], [0.36, 0.245], [0.60, 0.180], [0.84, 0.092], [1, 0.070]],
    bot: [[0, 0.06], [0.05, 0.100], [0.18, 0.125], [0.42, 0.130], [0.66, 0.104], [0.86, 0.066], [1, 0.062]],
    body: P,
    fins: [
      { rays: fan(7, 0.60, -0.60, [0.34, 0.27, 0.20, 0.27, 0.34], 0.98, 0.7, -0.7), nodes: 3, stiff: 13, tone: P, ray: M },
      { rays: row(5, 0.32, 0.54, 0.75, 1.25, 0.55, [0.33, 0.29, 0.16]), stiff: 16, tone: I, ray: D },
      { rays: row(3, 0.78, 0.86, 0.75, 0.9, 0.5, [0.10, 0.07]), stiff: 16, tone: P },
      { rays: row(4, 0.66, 0.78, -0.8, -1.0, -0.5, [0.15, 0.10]), stiff: 14, tone: P, ray: M },
      { rays: row(4, 0.44, 0.54, -0.8, -0.85, -0.45, [0.17, 0.10]), stiff: 13, tone: P, ray: M },
      { rays: fan(5, -0.28, -1.05, [0.30, 0.25, 0.13], 0.245, -0.62, -0.70), stiff: 10, tone: P, ray: M, flank: 1, flap: 0.35 }
    ],
    feelers: [{ u: 0.02, v: -0.60, a: -2.30, len: 0.17 }, { u: 0.05, v: -0.85, a: -1.70, len: 0.14 }],
    eye: { u: 0.165, v: 0.36, r: 0.050 },
    marks: function (k) {
      k.band(-1, -0.74, 0.12, 1, M);
      k.plates(0.34, 0.86, 0.075, 0.05, M);
      k.stripe(0.32, 0.86, 0, 0, 0.004, M);
      k.band(function (u) { return -0.10 - (u - 0.12) * 2; }, 1, 0.115, 0.225, I);
      k.band(-1, 1, 0.86, 0.97, I);
      k.gill(0.275, 0.55, -0.80, 0.03, D);
      k.mouth(0, -0.62, 0.06, -0.80);
    }
  });

  kind({
    id: "loach", zh: "苦力鳅", en: "KUHLI LOACH",
    water: "fresh", temp: [24, 30], steps: [0, 2], room: 2, level: [0.92, 1],
    habit: "eel", eats: "gravel", speed: 22, shy: 1.3, night: true,
    len: 118, joints: 21, beat: 1.0, wave: 0.075, sway: 0.95, bend: 9.5, wide: 0.9,
    top: [[0, 0.012], [0.04, 0.034], [0.14, 0.046], [0.50, 0.047], [0.80, 0.042], [1, 0.034]],
    bot: [[0, 0.016], [0.04, 0.036], [0.14, 0.046], [0.50, 0.047], [0.80, 0.042], [1, 0.034]],
    body: P,
    fins: [
      { rays: fan(5, 0.42, -0.42, [0.070, 0.080, 0.070], 0.985, 0.8, -0.8), stiff: 14, tone: P, ray: M },
      { rays: row(3, 0.62, 0.69, 0.7, 1.0, 0.5, [0.058, 0.040]), stiff: 16, tone: P },
      { rays: row(3, 0.76, 0.82, -0.7, -1.0, -0.5, [0.050, 0.034]), stiff: 16, tone: P },
      { rays: fan(3, -0.35, -1.0, [0.060, 0.045], 0.115, -0.5, -0.7), stiff: 11, tone: P, flank: 1, flap: 0.4 }
    ],
    feelers: [{ u: 0.005, v: -0.2, a: -2.7, len: 0.045 }, { u: 0.01, v: -0.8, a: -2.1, len: 0.045 }],
    eye: { u: 0.050, v: 0.30, r: 0.016 },
    marks: function (k) {
      k.band(-1, -0.45, 0.02, 1, M);
      for (var i = 0; i < 10; i++) {
        var u = 0.105 + i * 0.092;
        k.band(function (x) { return -0.62 + Math.abs(x - u - 0.024) * 14; }, 1, u, u + 0.050, I);
      }
      k.band(0.05, 1, 0.022, 0.040, I);
    }
  });

  kind({
    id: "oto", zh: "小精灵", en: "OTOCINCLUS",
    water: "fresh", temp: [22, 28], steps: [0, 2, 4], room: 1, level: [0.30, 1],
    habit: "graze", eats: "algae", speed: 42, shy: 0.9,
    len: 52, beat: 1.8, wave: 0.080, sway: 0.08, wide: 0.8,
    top: [[0, 0.03], [0.06, 0.075], [0.20, 0.120], [0.40, 0.125], [0.70, 0.082], [0.90, 0.050], [1, 0.044]],
    bot: [[0, 0.05], [0.06, 0.085], [0.20, 0.100], [0.42, 0.098], [0.70, 0.066], [0.90, 0.046], [1, 0.044]],
    body: P,
    fins: [
      { rays: fan(6, 0.55, -0.55, [0.27, 0.22, 0.20, 0.22, 0.27], 0.98, 0.7, -0.7), stiff: 14, tone: P, ray: D },
      { rays: row(4, 0.34, 0.48, 0.75, 1.15, 0.55, [0.24, 0.20, 0.12]), stiff: 16, tone: P, ray: M },
      { rays: row(3, 0.62, 0.72, -0.8, -1.0, -0.5, [0.12, 0.08]), stiff: 14, tone: P },
      { rays: fan(4, -0.25, -0.95, [0.24, 0.18], 0.235, -0.55, -0.68), stiff: 11, tone: P, ray: M, flank: 1, flap: 0.3 }
    ],
    eye: { u: 0.17, v: 0.30, r: 0.052 },
    marks: function (k) {
      k.band(0.40, 1, 0, 1, D);
      k.band(-0.12, 0.40, 0.02, 1, I);
      for (var i = 0; i < 5; i++) k.spot(0.34 + i * 0.12, 0.74, 0.014, M);
      k.band(-1, -0.70, 0.16, 0.8, M);
    }
  });
})();
