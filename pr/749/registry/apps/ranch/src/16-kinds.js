/* The animals. One entry is one species, and adding a species is adding an entry: nothing else in the app
   names a species. An entry has two halves.

   How it lives
     pasture   which pasture it belongs in ("meadow", or a climate a pasture lists)
     steps     the group sizes the herd sheet offers; [0, ...]
     room      how much of the pasture one of them takes (DF.ROOM in all)
     habit     how it spends its time: "graze", "peck", "pond" or "guard" (18-minds.js)
     eats      "hay" (comes for a bundle), or "none" (the dog keeps its own counsel)
     flock     true: keeps loosely with its own kind
     speed     calm walking, pixels a second at scale 1; shy, how far a clap drives it
     apart     ids it must not share a pasture with
   How it looks: the fields of DF.look.add (14-look.js). Heights are shares of the body length above the ground.

   The meadow takes all nine: they are peaceful, none needs more room than the field has, and a clap on the
   fence sends the near ones off without emptying the far end. */
var DF = (typeof DF !== "undefined" && DF) || {};
(function () {
  var P = 0, M = 1, D = 2, I = 3;
  DF.KINDS = [];
  function kind(K) {
    K.pasture = K.pasture || "meadow";
    K.apart = K.apart || [];
    K.rays = K.rays || [];
    DF.KINDS.push(DF.look.add(K));
  }

  kind({
    id: "cow", zh: "奶牛", en: "COW",
    steps: [0, 1, 2], room: 4, habit: "graze", eats: "hay", speed: 11, shy: 0.85,
    len: 120, stride: 0.5, body: P, tailRate: 1.6, tailWag: 0.16,
    top: [[0, 0.44], [0.06, 0.58], [0.22, 0.64], [0.5, 0.63], [0.78, 0.67], [0.94, 0.64], [1, 0.56]],
    bot: [[0, 0.42], [0.06, 0.36], [0.25, 0.34], [0.55, 0.35], [0.78, 0.38], [0.94, 0.40], [1, 0.46]],
    neck: { u: 0.42, h: 0.55 },
    head: {
      a: 0.42, graze: -1.1, rest: 0.15, low: 0.06, fwd: 0.04,
      shape: [[-0.06, -0.055], [0.04, -0.075], [0.16, -0.07], [0.28, -0.055], [0.38, -0.035], [0.40, -0.005], [0.37, 0.03], [0.28, 0.05], [0.14, 0.07], [0.02, 0.07], [-0.06, 0.05]]
    },
    eye: { s: 0.15, t: 0.035, r: 0.032 },
    nose: { s: 0.37, t: 0.0, r: 0.016 },
    mouth: [0.36, -0.02, 0.39, -0.008],
    horns: [{ pts: [[0.04, 0.06], [0.015, 0.105], [0.05, 0.145]], w: 0.034, tone: M }],
    rays: [
      { at: "ear", s: 0.04, t: 0.04, a: 1.95, len: 0.12, nodes: 2, stiff: 18, droop: 0.2, w: 0.05, wTip: 0.02, tone: P },
      { at: "tail", a: 3.35, len: 0.42, nodes: 4, stiff: 9, droop: 0.9, w: 0.024, wTip: 0.05, tone: P }
    ],
    legs: { n: 4, u: [-0.30, 0.27], len: 0.34, thick: 0.07, swing: 0.14, lift: 0.05, knee: 0.035, foot: "hoof", farTone: D },
    marks: function (k) {
      k.hpatch(0.33, 0.0, 0.08, 0.045, M);
      k.hpatch(0.06, 0.02, 0.08, 0.055, I);
      k.patch(-0.22, 0.55, 0.17, 0.115, I);
      k.patch(0.2, 0.52, 0.13, 0.095, I);
      k.patch(-0.02, 0.39, 0.09, 0.06, I);
      k.patch(0.34, 0.56, 0.07, 0.07, I);
    }
  });

  kind({
    id: "horse", zh: "马", en: "HORSE",
    steps: [0, 1, 2], room: 4, habit: "graze", eats: "hay", speed: 16, shy: 1.1,
    len: 128, stride: 0.55, body: D, tailRate: 1.5, tailWag: 0.22,
    top: [[0, 0.50], [0.05, 0.64], [0.2, 0.68], [0.5, 0.66], [0.8, 0.72], [0.95, 0.70], [1, 0.60]],
    bot: [[0, 0.46], [0.06, 0.42], [0.25, 0.42], [0.55, 0.42], [0.8, 0.45], [0.95, 0.47], [1, 0.52]],
    neck: { u: 0.44, h: 0.56 },
    head: {
      a: 0.72, graze: -0.95, rest: 0.2, low: 0.08, fwd: 0.05,
      shape: [[-0.08, -0.06], [0.04, -0.08], [0.16, -0.07], [0.30, -0.045], [0.44, -0.028], [0.47, -0.004], [0.44, 0.022], [0.30, 0.045], [0.16, 0.065], [0.03, 0.07], [-0.08, 0.052]]
    },
    eye: { s: 0.17, t: 0.035, r: 0.03 },
    nose: { s: 0.43, t: 0.005, r: 0.014 },
    mouth: [0.42, -0.025, 0.46, -0.01],
    mane: { s0: 0.0, s1: 0.34, t: 0.055, len: 0.075, tone: I },
    rays: [
      { at: "ear", s: 0.02, t: 0.055, a: 1.55, len: 0.10, nodes: 2, stiff: 22, droop: 0.05, w: 0.045, wTip: 0.008, tone: D },
      { at: "ear", s: 0.06, t: 0.05, a: 1.35, len: 0.09, nodes: 2, stiff: 22, droop: 0.05, w: 0.04, wTip: 0.008, tone: D },
      { at: "tail", a: 3.5, len: 0.52, nodes: 5, stiff: 7, droop: 1.0, w: 0.024, wTip: 0.055, tone: I }
    ],
    legs: { n: 4, u: [-0.30, 0.28], len: 0.42, thick: 0.06, swing: 0.17, lift: 0.07, knee: 0.04, foot: "hoof", farTone: I },
    marks: function (k) {
      k.hstripe(0.30, 0.035, 0.45, 0.005, 0.032, P);
      k.stripe(-0.25, 0.47, 0.3, 0.47, 0.05, M);
    }
  });

  kind({
    id: "sheep", zh: "绵羊", en: "SHEEP",
    steps: [0, 1, 2, 3, 4], room: 2, habit: "graze", eats: "hay", flock: true, speed: 13, shy: 1.0,
    len: 82, stride: 0.4, body: P, tailRate: 2.4, tailWag: 0.3,
    wool: { n: 6, amp: 0.045 },
    top: [[0, 0.44], [0.08, 0.60], [0.3, 0.64], [0.62, 0.63], [0.86, 0.60], [1, 0.52]],
    bot: [[0, 0.40], [0.1, 0.34], [0.35, 0.32], [0.65, 0.33], [0.88, 0.36], [1, 0.44]],
    neck: { u: 0.42, h: 0.46 },
    head: {
      a: 0.15, graze: -0.95, rest: 0.1, low: 0.06, fwd: 0.03, tone: D,
      shape: [[-0.04, -0.045], [0.04, -0.06], [0.14, -0.055], [0.22, -0.035], [0.25, -0.01], [0.23, 0.02], [0.16, 0.04], [0.06, 0.05], [-0.04, 0.045]]
    },
    eye: { s: 0.12, t: 0.015, r: 0.036 },
    nose: { s: 0.23, t: -0.005, r: 0.014 },
    rays: [
      { at: "ear", s: 0.02, t: 0.03, a: 1.75, len: 0.13, nodes: 2, stiff: 18, droop: 0.2, w: 0.05, wTip: 0.02, tone: D },
      { at: "tail", a: 3.9, len: 0.16, nodes: 2, stiff: 14, droop: 0.4, w: 0.06, wTip: 0.05, tone: P }
    ],
    legs: { n: 4, u: [-0.26, 0.25], len: 0.2, thick: 0.07, swing: 0.12, lift: 0.04, knee: 0.02, foot: "hoof", farTone: D, tone: D, footTone: I },
    marks: function (k) {
      k.patch(-0.32, 0.47, 0.04, 0.03, M);
      k.patch(-0.12, 0.54, 0.04, 0.03, M);
      k.patch(0.08, 0.47, 0.04, 0.03, M);
      k.patch(0.28, 0.53, 0.04, 0.03, M);
      k.patch(-0.2, 0.39, 0.035, 0.025, M);
      k.patch(0.18, 0.4, 0.035, 0.025, M);
    }
  });

  kind({
    id: "goat", zh: "山羊", en: "GOAT",
    steps: [0, 1, 2], room: 2, habit: "graze", eats: "hay", speed: 15, shy: 1.0,
    len: 86, stride: 0.42, body: M, tailRate: 2.8, tailWag: 0.35,
    top: [[0, 0.44], [0.08, 0.58], [0.3, 0.62], [0.62, 0.61], [0.86, 0.62], [1, 0.54]],
    bot: [[0, 0.42], [0.1, 0.34], [0.35, 0.32], [0.65, 0.33], [0.88, 0.36], [1, 0.44]],
    neck: { u: 0.42, h: 0.52 },
    head: {
      a: 0.55, graze: -1.0, rest: 0.15, low: 0.05, fwd: 0.03,
      shape: [[-0.05, -0.045], [0.04, -0.062], [0.14, -0.055], [0.24, -0.035], [0.29, -0.008], [0.27, 0.022], [0.18, 0.042], [0.06, 0.05], [-0.05, 0.045]]
    },
    eye: { s: 0.13, t: 0.02, r: 0.034 },
    nose: { s: 0.27, t: 0.0, r: 0.014 },
    horns: [{ pts: [[0.02, 0.05], [0.0, 0.11], [-0.04, 0.15]], w: 0.03, tone: I }, { pts: [[0.07, 0.045], [0.06, 0.10], [0.03, 0.135]], w: 0.026, tone: D }],
    rays: [
      { at: "ear", s: 0.02, t: 0.03, a: 1.95, len: 0.12, nodes: 2, stiff: 18, droop: 0.25, w: 0.04, wTip: 0.015, tone: M },
      { at: "ear", s: 0.2, t: -0.05, a: -1.2, len: 0.12, nodes: 2, stiff: 14, droop: 0.5, w: 0.035, wTip: 0.012, tone: I },
      { at: "tail", a: 2.5, len: 0.16, nodes: 2, stiff: 16, droop: 0.1, w: 0.035, wTip: 0.02, tone: M }
    ],
    legs: { n: 4, u: [-0.27, 0.26], len: 0.26, thick: 0.06, swing: 0.13, lift: 0.05, knee: 0.03, foot: "hoof", farTone: D, tone: D, footTone: I },
    marks: function (k) {
      k.stripe(-0.3, 0.36, 0.35, 0.37, 0.07, P);
      k.patch(0.05, 0.5, 0.12, 0.08, D);
      k.patch(-0.25, 0.52, 0.07, 0.06, D);
      k.hpatch(0.25, -0.005, 0.045, 0.03, D);
    }
  });

  kind({
    id: "pig", zh: "猪", en: "PIG",
    steps: [0, 1, 2, 3], room: 3, habit: "graze", eats: "hay", speed: 13, shy: 1.1,
    len: 78, stride: 0.42, body: P, tailRate: 3.0, tailWag: 0.3,
    top: [[0, 0.42], [0.08, 0.60], [0.3, 0.66], [0.6, 0.64], [0.85, 0.62], [1, 0.54]],
    bot: [[0, 0.40], [0.1, 0.33], [0.35, 0.30], [0.65, 0.31], [0.88, 0.35], [1, 0.42]],
    neck: { u: 0.40, h: 0.52 },
    head: {
      a: 0.0, graze: -1.0, rest: 0.1, low: 0.05, fwd: 0.03,
      shape: [[-0.04, -0.05], [0.04, -0.07], [0.15, -0.065], [0.24, -0.045], [0.30, -0.025], [0.31, 0.005], [0.27, 0.03], [0.16, 0.045], [0.04, 0.055], [-0.04, 0.045]]
    },
    eye: { s: 0.12, t: 0.02, r: 0.036 },
    nose: { s: 0.30, t: 0.0, r: 0.016 },
    rays: [
      { at: "ear", s: 0.03, t: 0.055, a: 1.1, len: 0.11, nodes: 2, stiff: 15, droop: 0.5, w: 0.06, wTip: 0.02, tone: P },
      { at: "tail", a: 2.7, len: 0.16, nodes: 3, stiff: 22, droop: -0.4, w: 0.02, wTip: 0.012, tone: P }
    ],
    legs: { n: 4, u: [-0.26, 0.24], len: 0.19, thick: 0.075, swing: 0.11, lift: 0.035, knee: 0.02, foot: "hoof", farTone: D, tone: P, footTone: I },
    marks: function (k) {
      k.hpatch(0.28, 0.0, 0.055, 0.045, M);
      k.patch(-0.18, 0.55, 0.13, 0.09, M);
      k.patch(0.18, 0.42, 0.08, 0.07, M);
    }
  });

  kind({
    id: "chicken", zh: "鸡", en: "HEN",
    steps: [0, 2, 4, 6], room: 1, habit: "peck", eats: "hay", speed: 22, shy: 1.3, flap: true,
    len: 54, stride: 0.5, body: P, tailRate: 2.2, tailWag: 0.25,
    top: [[0, 0.36], [0.1, 0.50], [0.35, 0.56], [0.65, 0.54], [0.9, 0.50], [1, 0.44]],
    bot: [[0, 0.34], [0.12, 0.28], [0.4, 0.26], [0.7, 0.27], [0.9, 0.32], [1, 0.38]],
    neck: { u: 0.36, h: 0.46 },
    head: {
      a: 1.0, graze: -1.5, rest: 0.15, low: 0.08, fwd: 0.04,
      shape: [[-0.06, -0.10], [0.02, -0.13], [0.14, -0.13], [0.24, -0.10], [0.30, -0.05], [0.30, 0.0], [0.24, 0.06], [0.12, 0.10], [0.0, 0.10], [-0.06, 0.08]]
    },
    beak: [[0.29, -0.01], [0.40, 0.0], [0.29, 0.035]],
    comb: [{ s: 0.02, t: 0.11, r: 0.035 }, { s: 0.09, t: 0.13, r: 0.04 }, { s: 0.16, t: 0.11, r: 0.032 }],
    eye: { s: 0.17, t: 0.03, r: 0.05 },
    rays: [
      { at: "tail", a: 2.35, len: 0.30, nodes: 2, stiff: 20, droop: 0.25, w: 0.06, wTip: 0.02, tone: D },
      { at: "tail", a: 2.75, len: 0.34, nodes: 2, stiff: 20, droop: 0.2, w: 0.06, wTip: 0.02, tone: I },
      { at: "tail", a: 3.1, len: 0.28, nodes: 2, stiff: 20, droop: 0.15, w: 0.055, wTip: 0.02, tone: D }
    ],
    legs: { n: 2, u: [0.0], len: 0.24, thick: 0.045, swing: 0.12, lift: 0.06, knee: 0.02, foot: "claw", tone: I, farTone: D },
    marks: function (k) {
      k.patch(0.02, 0.44, 0.14, 0.075, M);
      k.stripe(-0.1, 0.42, 0.12, 0.41, 0.022, D);
    }
  });

  kind({
    id: "duck", zh: "鸭", en: "DUCK",
    steps: [0, 2, 4], room: 1, habit: "pond", eats: "hay", speed: 16, shy: 1.2, flap: true,
    len: 56, stride: 0.45, body: P, tailRate: 2.6, tailWag: 0.3,
    top: [[0, 0.34], [0.08, 0.48], [0.3, 0.54], [0.62, 0.52], [0.86, 0.48], [1, 0.42]],
    bot: [[0, 0.32], [0.12, 0.26], [0.4, 0.24], [0.7, 0.25], [0.9, 0.30], [1, 0.36]],
    neck: { u: 0.38, h: 0.44 },
    head: {
      a: 1.25, graze: -1.75, rest: 0.2, low: 0.06, fwd: 0.04, tone: D,
      shape: [[-0.05, -0.085], [0.02, -0.105], [0.11, -0.10], [0.19, -0.075], [0.24, -0.04], [0.24, 0.0], [0.18, 0.045], [0.08, 0.08], [-0.04, 0.07]]
    },
    beak: [[0.22, -0.015], [0.38, -0.005], [0.39, 0.02], [0.23, 0.045]],
    eye: { s: 0.13, t: 0.025, r: 0.05 },
    rays: [{ at: "tail", a: 2.6, len: 0.22, nodes: 2, stiff: 18, droop: 0.1, w: 0.07, wTip: 0.03, tone: D }],
    legs: { n: 2, u: [0.04], len: 0.14, thick: 0.05, swing: 0.12, lift: 0.04, knee: 0.02, foot: "claw", tone: M, farTone: D },
    marks: function (k) {
      k.patch(-0.02, 0.40, 0.17, 0.085, M);
      k.stripe(-0.12, 0.38, 0.12, 0.42, 0.03, D);
    }
  });

  kind({
    id: "rabbit", zh: "兔子", en: "RABBIT",
    steps: [0, 1, 2, 3], room: 1, habit: "graze", eats: "hay", speed: 20, shy: 1.25,
    len: 50, stride: 0.6, body: P, hop: 0.07, tailRate: 3.0, tailWag: 0.2,
    top: [[0, 0.36], [0.1, 0.54], [0.35, 0.60], [0.65, 0.56], [0.9, 0.50], [1, 0.42]],
    bot: [[0, 0.34], [0.12, 0.26], [0.4, 0.22], [0.7, 0.24], [0.9, 0.30], [1, 0.36]],
    neck: { u: 0.38, h: 0.48 },
    head: {
      a: 0.55, graze: -1.5, rest: 0.15, low: 0.06, fwd: 0.03,
      shape: [[-0.05, -0.08], [0.02, -0.10], [0.12, -0.095], [0.22, -0.065], [0.28, -0.03], [0.28, 0.01], [0.22, 0.045], [0.10, 0.07], [-0.04, 0.06]]
    },
    eye: { s: 0.15, t: 0.02, r: 0.055 },
    nose: { s: 0.27, t: 0.0, r: 0.018 },
    rays: [
      { at: "ear", s: 0.03, t: 0.07, a: 1.75, len: 0.42, nodes: 3, stiff: 15, droop: 0.12, w: 0.07, wTip: 0.03, tone: P },
      { at: "ear", s: 0.07, t: 0.065, a: 1.55, len: 0.38, nodes: 3, stiff: 15, droop: 0.12, w: 0.06, wTip: 0.03, tone: M },
      { at: "tail", a: 2.9, len: 0.12, nodes: 2, stiff: 20, droop: 0.0, w: 0.09, wTip: 0.07, tone: P }
    ],
    legs: { n: 4, u: [-0.28, 0.22], len: 0.14, thick: 0.085, swing: 0.10, lift: 0.03, knee: 0.02, foot: "paw", farTone: D, tone: P },
    marks: function (k) {
      k.stripe(-0.3, 0.55, 0.3, 0.56, 0.06, M);
      k.patch(-0.1, 0.44, 0.08, 0.05, M);
    }
  });

  kind({
    id: "dog", zh: "牧羊犬", en: "SHEEPDOG",
    steps: [0, 1], room: 2, habit: "guard", eats: "none", speed: 26, shy: 0.5,
    len: 68, stride: 0.5, body: P, tailRate: 3.6, tailWag: 0.3,
    top: [[0, 0.44], [0.08, 0.60], [0.3, 0.64], [0.62, 0.62], [0.86, 0.64], [1, 0.56]],
    bot: [[0, 0.42], [0.1, 0.34], [0.35, 0.32], [0.65, 0.33], [0.88, 0.36], [1, 0.44]],
    neck: { u: 0.42, h: 0.54 },
    head: {
      a: 0.6, graze: -1.0, rest: 0.15, low: 0.05, fwd: 0.03,
      shape: [[-0.05, -0.055], [0.04, -0.075], [0.14, -0.07], [0.24, -0.05], [0.32, -0.028], [0.34, 0.0], [0.30, 0.028], [0.18, 0.045], [0.04, 0.055], [-0.05, 0.045]]
    },
    eye: { s: 0.14, t: 0.025, r: 0.04 },
    nose: { s: 0.32, t: 0.0, r: 0.016 },
    mouth: [0.3, -0.03, 0.33, -0.02],
    rays: [
      { at: "ear", s: 0.02, t: 0.05, a: 1.9, len: 0.14, nodes: 2, stiff: 22, droop: 0.1, w: 0.06, wTip: 0.01, tone: D },
      { at: "ear", s: 0.06, t: 0.05, a: 1.7, len: 0.13, nodes: 2, stiff: 22, droop: 0.1, w: 0.055, wTip: 0.01, tone: D },
      { at: "tail", a: 2.2, len: 0.30, nodes: 4, stiff: 14, droop: 0.15, w: 0.05, wTip: 0.035, tone: D }
    ],
    legs: { n: 4, u: [-0.27, 0.26], len: 0.28, thick: 0.06, swing: 0.14, lift: 0.05, knee: 0.03, foot: "paw", farTone: D, tone: P },
    marks: function (k) {
      k.hpatch(0.26, -0.005, 0.09, 0.035, P);
      k.patch(-0.12, 0.58, 0.17, 0.07, D);
      k.patch(0.1, 0.52, 0.1, 0.06, M);
    }
  });
})();
