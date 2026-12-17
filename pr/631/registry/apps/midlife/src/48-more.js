/* 中年修炼手册 / MidLife: more added hobbies, 神级, and the icons of 熟练 to 神级. Light games, src/45-kit.js.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, room = ML.room, sky = ML.sky;
  /* a clock of the still games: how long you have kept still */
  function stillBar(g, R) { var f = Math.min(1, R.t / R.s.time); g.rect(20, 136, 120, 3, INK); g.rect(20, 136, Math.round(f * 120), 3, PAPER); }

  ML.light("aquarium", { kind: "fill", n: 3, band: [0.18, 0.3], rate: 0.5, floor: INK,
    tip: ["喂鱼。少喂一点，鱼才活得长。", "Feeding the fish. A little, so they live long."],
    how: ["按住 A 撒饲料，少一点就松开。", "Hold A to feed; let go early."],
    good: [["刚好", "Just right"]], bad: [["喂多了", "Too much"], ["太少", "Too little"]],
    art: function (g, R) {
      g.clear(INK); g.rect(14, 34, 118, 84, DARK); g.frame(13, 33, 120, 86, MID); g.dither(14, 34, 118, 84, MID, 2);
      for (var i = 0; i < 4; i++) { var x = Math.round(30 + ((R.t * (12 + i * 5) + i * 40) % 90)), y = 56 + i * 14; g.rect(x, y, 8, 4, PAPER); g.rect(x - 3, y, 3, 4, MID); }
      for (i = 0; i < Math.round(R.v * 20); i++) g.pixel(30 + (i * 37) % 90, 36 + (i * 13) % 30, PAPER);
      g.rect(30, 112, 6, 6, MID); g.rect(100, 108, 10, 10, MID);
    },
    out: [[["鱼吃撑了，换了一缸水。", "Overfed. A whole tank of new water."]], [["鱼还活着。", "The fish are alive."]],
      [["鱼都好好的。水比鱼贵。", "All fine. The water cost more than the fish."]]] });

  ML.light("bird", { kind: "still", time: 14, moments: 2, floor: DARK,
    tip: ["早上提着鸟笼去公园。", "To the park with the birdcage, early."], amb: ["wind", 0.2],
    how: ["别动。它叫的时候按 A 跟一声。", "Keep still. When it sings, press A to whistle back."],
    good: [["叫得好", "Lovely"]],
    art: function (g, R) {
      sky(g, 120);
      g.line(10, 40, 150, 34, INK);
      g.rect(70, 36, 1, 6, INK); g.circle(70, 60, 16, MID); g.rect(54, 60, 33, 18, MID); g.frame(54, 44, 33, 34, INK);
      for (var x = 58; x < 86; x += 5) g.rect(x, 46, 1, 31, INK);
      var sing = R.mom >= 0;
      g.circle(70, 66, 4, PAPER, true); g.rect(74, sing ? 63 : 65, 3, 2, INK);
      if (sing) { g.text("♪", 84, 50, { color: PAPER }); }
      stillBar(g, R);
    },
    out: [[["你一动，鸟就不叫了。", "You moved; the bird went quiet."]], [["鸟叫了几声，你听着。", "It sang a little. You listened."]],
      [["你和鸟对了几句。鸟比人懂事。", "A few lines back and forth. The bird understands."]]] });

  ML.light("gecko", { kind: "still", time: 15, moments: 1, floor: INK,
    tip: ["看你的爬宠。它不动。", "Watching your reptile. It doesn't move."],
    how: ["别动。它眨眼的时候按 A。", "Keep still. Press A when it blinks."],
    good: [["它眨眼了", "It blinked"]],
    art: function (g, R) {
      g.clear(INK); g.rect(16, 40, 128, 74, DARK); g.frame(15, 39, 130, 76, MID);
      g.rect(16, 100, 128, 14, MID); g.rect(90, 92, 30, 8, INK);
      g.rect(46, 88, 40, 8, PAPER); g.rect(86, 86, 12, 9, PAPER); g.rect(30, 92, 16, 3, PAPER);
      g.rect(48, 96, 3, 4, PAPER); g.rect(80, 96, 3, 4, PAPER);
      g.rect(92, 88, 2, R.mom >= 0 ? 1 : 2, INK);
      stillBar(g, R);
    },
    out: [[["你先动了。它赢了。", "You moved first. It won."]], [["它没动，你也没动。", "It didn't move. Nor did you."]],
      [["它眨了一下眼。你们算认识了。", "It blinked once. You've met."]]] });

  ML.light("bugs", { kind: "catch", time: 18, goal: [5, 9, 13], every: 1, bad: 0.3, fall: 32, floor: DARK,
    tip: ["带个网兜去河边抓蝴蝶。", "To the river with a net, for butterflies."], what: ["蝴蝶，躲开蜜蜂", "butterflies, not bees"],
    bad2: [["被叮了", "Stung"]],
    art: function (g) { sky(g, 124); for (var i = 0; i < 8; i++) g.rect(6 + i * 20, 118 - (i % 3) * 4, 2, 10, INK); },
    item: function (g, it, R) {
      var x = Math.round(it.x + Math.sin(R.t * 3 + it.k) * 5), y = Math.round(it.y), f = Math.floor(R.t * 6) % 2;
      if (it.bad) { g.rect(x - 3, y - 2, 6, 4, MID); g.rect(x - 1, y - 2, 1, 4, INK); g.rect(x + 1, y - 2, 1, 4, INK); g.rect(x - 2, y - 5, 4, 2, PAPER); }
      else { g.rect(x - 4, y - (f ? 3 : 1), 3, f ? 4 : 2, PAPER); g.rect(x + 1, y - (f ? 3 : 1), 3, f ? 4 : 2, PAPER); g.rect(x, y - 2, 1, 4, INK); }
    },
    me: function (g, R) { var x = Math.round(R.x); g.circle(x, 112, 8, PAPER); g.line(x, 120, x + 10, 140, INK); },
    out: [[["抓到一只，看了看，放了。", "One caught, looked at, let go."]], [["抓了一盒，回家做了标本。", "A box of them. Pinned at home."]],
      [["抓了一大兜，都放生了。", "A netful. All let go."]]] });

  ML.light("sun", { kind: "still", time: 16, floor: DARK,
    tip: ["冬天下午，在墙根晒太阳。", "A winter afternoon, sunning by the wall."],
    art: function (g, R) {
      g.clear(MID); g.rect(0, HUD, 104, 100, DARK);
      for (var y = HUD + 4; y < 114; y += 10) g.rect(0, y, 104, 1, INK);
      g.rect(104, HUD, 56, 100, PAPER); g.dither(104, HUD, 56, 100, MID, 2);
      g.circle(146, 30, 8, PAPER, true); g.circle(146, 30, 8, INK);
      g.rect(0, 114, 160, 30, DARK);
      var x = 112 + Math.min(20, Math.round(R.t)); ML.meAt(g, x, 114, "calm");
      stillBar(g, R);
    },
    out: [[["没坐住，起来看手机。", "Couldn't sit. Phone out."]], [["晒了一会，背也晒了。", "Front and back, warm."]],
      [["太阳挪，你也跟着挪。一下午就过去了。", "The sun moved and you moved with it. The afternoon went."]]] });

  ML.light("philo", { kind: "pick", floor: INK,
    tip: ["睡不着，想点大问题。", "Can't sleep. Big questions."],
    qs: [
      [["人为什么要上班？", "Why do we work?"], [["为了钱", "For money"], ["为了不在家", "To be out of the house"], ["不知道", "Don't know"]], -1, ["想了半天，还是要上班。", "A long think. Still work tomorrow."]],
      [["我是谁？", "Who am I?"], [["一个中年人", "A middle-aged man"], ["一个儿子", "Someone's son"], ["都是", "All of these"]], -1, ["都是。也都不全是。", "All of these, and none quite."]],
      [["钱是什么？", "What is money?"], [["纸", "Paper"], ["数字", "Numbers"], ["老婆管着的东西", "What your wife looks after"]], -1, ["想通了。睡吧。", "Got it. Sleep."]],
      [["时间去哪了？", "Where did the time go?"], [["上班了", "To work"], ["刷手机了", "To the phone"], ["孩子长大了", "Into the children"]], -1, ["时间就是这么去的。", "That's where it went."]],
      [["幸福是什么？", "What is happiness?"], [["有钱", "Money"], ["没病", "Health"], ["周末睡到自然醒", "A weekend lie-in"]], -1, ["周末睡到自然醒。", "A weekend lie-in."]],
      [["人生有意义吗？", "Does life mean anything?"], [["有", "Yes"], ["没有", "No"], ["先睡觉", "Sleep first"]], -1, ["先睡觉。明天再想。", "Sleep first. Think tomorrow."]]],
    art: function (g) { g.clear(INK); g.rect(0, 96, 160, 48, DARK); g.rect(30, 88, 100, 10, MID); g.circle(60, 84, 5, PAPER, true); for (var i = 0; i < 12; i++) g.pixel(10 + i * 13, 30 + (i * 7) % 24, MID); },
    out: [[["想了想，睡着了。", "You thought, then slept."]], [["问了几个为什么。", "A few whys."]],
      [["想通了。早上就忘了。", "It all made sense. Gone by morning."]]] });

  ML.light("zen", { kind: "beat", bpm: 20, n: 5, rest: 0, px: 18, floor: DARK, note: "tick",
    tip: ["坐下来，冥想。一呼一吸。", "Sit. Meditate. Breathe in, breathe out."],
    how: ["很慢。圆点到圈里再按 A。", "Very slowly. A when each dot reaches the ring."],
    art: function (g, R) {
      g.clear(DARK); g.dither(0, HUD, 160, 100, MID, 1); g.rect(0, 100, 160, 44, INK);
      var b = 1 + Math.sin(R.clock * Math.PI / 3) * 0.08;
      g.circle(80, 58, Math.round(6 * b), PAPER, true); g.rect(72, 64, 17, Math.round(22 * b), PAPER); g.rect(62, 86, 37, 8, PAPER);
      g.circle(80, 70, Math.round(34 + Math.sin(R.clock * Math.PI / 3) * 4), MID);
    },
    out: [[["坐了一会，想起了明天的会。", "A while. Then tomorrow's meeting."]], [["一呼一吸，坐住了。", "In, out. You stayed."]],
      [["空。腿麻了也没发现。", "Empty. You didn't notice your legs go numb."]]] });

  ML.light("quantum", { kind: "still", time: 14, floor: INK,
    tip: ["看量子纠缠的科普视频。", "A science video on quantum entanglement."],
    how: ["别看它。什么都别按。", "Don't look. Press nothing."],
    art: function (g, R) {
      g.clear(INK);
      var a = R.t * 2;
      [[50, 1], [110, -1]].forEach(function (p) {
        g.circle(p[0], 70, 12, DARK); g.circle(p[0], 70, 2, PAPER, true);
        g.circle(Math.round(p[0] + Math.cos(a * p[1]) * 12), Math.round(70 + Math.sin(a * p[1]) * 12), 3, PAPER, true);
      });
      for (var x = 64; x < 98; x += 4) g.pixel(x, 70 + Math.round(Math.sin(x / 4 + a) * 3), MID);
      stillBar(g, R);
    },
    out: [[["一看，它就定了。", "You looked; it settled."]], [["既在这里，又不在这里。", "Here and not here."]],
      [["你没观测，它也就一直在。看懂了吗？没有。", "You never looked, so it stayed. Understood? No."]]] });

  ML.light("oldphone", { kind: "still", hold: true, time: 14, floor: INK,
    tip: ["抽屉里翻出一台旧手机。", "An old phone from the drawer."],
    how: ["按住 A 摸着它，别松手。", "Hold A to hold it. Don't let go."],
    art: function (g, R) {
      g.clear(INK); g.rect(0, 100, 160, 44, DARK);
      g.rect(62, 34, 36, 64, DARK); g.frame(61, 33, 38, 66, MID); g.rect(66, 40, 28, 40, R.t > 2 ? MID : INK);
      if (R.t > 2) { g.text(t("相册", "Photos"), 80, 50, { align: "center", color: INK }); g.rect(70, 64, 9, 9, PAPER); g.rect(81, 64, 9, 9, DARK); }
      for (var i = 0; i < 9; i++) g.rect(68 + (i % 3) * 9, 84 + Math.floor(i / 3) * 4, 6, 2, MID);
      if (R.t > 1) { g.rect(98, 50, 2, 30, MID); }
      stillBar(g, R);
    },
    out: [[["放回抽屉了。", "Back in the drawer."]], [["还能开机。翻了翻以前的照片。", "It still turns on. Old photos."]],
      [["电池鼓了，还是舍不得扔。", "The battery's swollen. You still can't throw it away."]]] });
})();
