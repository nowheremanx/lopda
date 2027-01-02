/* Odd Word: one watch game written out in advance, so a player with no AI line can see how a game goes, for free.
   The table, the words and every answer are fixed here; OW_DEMO_CHAT answers each question by who asks (seat and
   round), through the same lo-agents checks as a live game. Written for this app (MIT). */
var OW_DEMO_STATE = {
  zh: { v: 1, lang: "zh", game: "demo", mode: "demo", pair: ["火锅", "麻辣烫"], spy: 3, round: 1, phase: "desc", start: 0, turn: 0,
    log: [], votes: {}, winner: null,
    seats: [{ name: "豆豆", card: 0, av: 11, alive: true }, { name: "老周", card: 4, av: 22, alive: true }, { name: "阿珂", card: 5, av: 33, alive: true },
      { name: "大壮", card: 3, av: 44, alive: true }, { name: "小满", card: 2, av: 55, alive: true }, { name: "糖糖", card: 15, av: 66, alive: true }] },
  en: { v: 1, lang: "en", game: "demo", mode: "demo", pair: ["coffee", "tea"], spy: 3, round: 1, phase: "desc", start: 0, turn: 0,
    log: [], votes: {}, winner: null,
    seats: [{ name: "Pip", card: 0, av: 11, alive: true }, { name: "Otto", card: 4, av: 22, alive: true }, { name: "Cleo", card: 5, av: 33, alive: true },
      { name: "Gus", card: 3, av: 44, alive: true }, { name: "Nina", card: 2, av: 55, alive: true }, { name: "Milo", card: 15, av: 66, alive: true }] }
};
var OW_DEMO_ANSWERS = {
  zh: {
    "s1.d1": { say: "上次和朋友吃到半夜，汤底续了三次！" }, "s2.d1": { say: "一个人吃也行，不过人多更热闹。" },
    "s3.d1": { say: "关键在锅底，红的白的都有人爱。" }, "s4.d1": { say: "冬天来一份，自己挑菜，很暖和。" },
    "s5.d1": { say: "热气腾腾，仿佛人生在锅里翻滚！" }, "s6.d1": { say: "毛肚七上八下，我能吃三盘。" },
    "s1.t1": { say: "大壮说「一份」，我们吃的可是一锅啊。" }, "s2.t1": { say: "我觉得大家都挺正常的，先别急着投。" },
    "s3.t1": { say: "老周说一个人吃，这个有点奇怪。" }, "s4.t1": { say: "老周那句一个人吃，我也觉得怪。" },
    "s5.t1": { say: "老周说得太含糊了，像在躲什么。" }, "s6.t1": { say: "一个人吃多没意思，老周你说是吧？" },
    "s1.t2": { say: "大壮说端一碗就走，可我们都是围着吃的。" }, "s3.t2": { say: "大壮两次都是一份一碗，我更怀疑他了。" },
    "s4.t2": { say: "小满的江湖说法太飘了，我看小满。" }, "s5.t2": { say: "大壮，路边端一碗？那是另一种东西吧。" },
    "s6.t2": { say: "我跟阿珂一样，盯着大壮。" },
    "s1.v1": { vote: 4, jab: "「一份」？我们都是一锅！" }, "s2.v1": { vote: 4, jab: "自己挑菜？听着不太对。" },
    "s3.v1": { vote: 2, jab: "「一个人吃」有点可疑。" }, "s4.v1": { vote: 2, jab: "人多热闹？谁不是呢。" },
    "s5.v1": { vote: 2, jab: "孤独的食客，就是你！" }, "s6.v1": { vote: 2, jab: "一个人吃？太浪费了。" },
    "s2.l1": { say: "我真是好人，一个人也能涮啊！" },
    "s3.d2": { say: "围着桌子坐一圈，中间咕嘟咕嘟冒泡。" }, "s4.d2": { say: "端一碗就走，路边也能吃。" },
    "s5.d2": { say: "一圈人，一口锅，一场江湖！" }, "s6.d2": { say: "鸳鸯的我也可以，两边都吃。" },
    "s1.d2": { say: "中间那口锅是灵魂，我说完了。" },
    "s1.v2": { vote: 4, jab: "端一碗？锅呢？" }, "s3.v2": { vote: 4, jab: "「一碗」，这下实锤了。" },
    "s4.v2": { vote: 5, jab: "江湖？你才最可疑！" }, "s5.v2": { vote: 4, jab: "路边？我们在包厢！" },
    "s6.v2": { vote: 4, jab: "一碗不够我吃的。" }
  },
  en: {
    "s1.d1": { say: "Two cups before I can talk." }, "s2.d1": { say: "Great with a biscuit." },
    "s3.d1": { say: "Goes bitter if you wait." }, "s4.d1": { say: "Hot, in a mug, every morning." },
    "s5.d1": { say: "The fuel of every hero!" }, "s6.d1": { say: "Perfect with cake, iced too." },
    "s1.t1": { say: "Otto's biscuit line bugs me a little." }, "s2.t1": { say: "Relax, biscuits go with lots of drinks." },
    "s3.t1": { say: "Otto, biscuits? That's not what I'd say." }, "s4.t1": { say: "I agree, the biscuit thing sounds off." },
    "s5.t1": { say: "Otto is hiding something, I can feel it!" }, "s6.t1": { say: "Otto, who dunks biscuits these days?" },
    "s1.t2": { say: "Gus said leaves in hot water. Leaves?" }, "s3.t2": { say: "Gus, ours starts as beans, not leaves." },
    "s4.t2": { say: "Nina's potion talk is too vague to trust." }, "s5.t2": { say: "Gus, leaves sounds like another drink." },
    "s6.t2": { say: "I'm with Cleo: watch Gus." },
    "s1.v1": { vote: 2, jab: "A biscuit? Really?" }, "s2.v1": { vote: 3, jab: "Bitter? Not mine." },
    "s3.v1": { vote: 2, jab: "Biscuits? Shady." }, "s4.v1": { vote: 2, jab: "Biscuit person, hmm." },
    "s5.v1": { vote: 2, jab: "The villain dunks!" }, "s6.v1": { vote: 2, jab: "Sharing biscuits?" },
    "s2.l1": { say: "Everybody dunks things!" },
    "s3.d2": { say: "Beans first, then grinding." }, "s4.d2": { say: "Leaves in hot water, simple." },
    "s5.d2": { say: "A dark potion at dawn!" }, "s6.d2": { say: "With milk foam on top." },
    "s1.d2": { say: "Espresso, latte, all good." },
    "s1.v2": { vote: 4, jab: "Leaves? Odd." }, "s3.v2": { vote: 4, jab: "Beans, not leaves." },
    "s4.v2": { vote: 5, jab: "Potion? Sure." }, "s5.v2": { vote: 4, jab: "Leafy suspect!" },
    "s6.v2": { vote: 4, jab: "No leaves in mine." }
  }
};
/* the demo's chat: the answer written for this seat and round, after a short pause so it reads like a live game */
var OW_DEMO_CHAT = LoAgents.fake(function (req) {
  var lang = PAD.lang === "en" ? "en" : "zh", a = OW_DEMO_ANSWERS[lang][req.who];
  return new Promise(function (resolve) { setTimeout(function () { resolve(a ? JSON.stringify(a) : "{}"); }, 500); });
});
