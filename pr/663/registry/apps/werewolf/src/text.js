/* Werewolf: the screens' words, zh and en. MIT. */
var WW_TEXT = {
  zh: {
    title: "狼人杀", sub: "试玩版：六个 AI 一桌，6 人局，2 狼、预言家、女巫、2 平民。你用上帝视角看。",
    watch: "开始观战", resume: "继续上局", rules: "规则", back: "返回", line: "所有座位用", lineDef: "默认线路", lineMix: "轮流用我的各条线路",
    cost: "一局大约 25 到 60 次 AI 调用，每次都带上这一局到目前为止的经过，走你自己的 AI 线路和预算。",
    noAi: "这台掌机还不支持商店 app 用 AI，请更新掌机。", notReady: "还没有可用的 AI 线路：{why}。没有线路时由规则机器人代打。", toSettings: "去设置 AI 线路",
    rulesText: "6 人：2 狼人、预言家、女巫、2 平民，预言家和女巫是神。夜里狼人一起刀一个人；女巫一瓶解药一瓶毒药，一晚最多用一瓶，只有第一晚能救自己，解药用掉后不再知道刀口；预言家查验一人是不是狼。天亮只说谁死了不说死因；第一晚死的和被投出的有遗言。白天按座位轮流发言，然后一起投票，可以弃票；平票的人再说一次、其余人在他们之间重投，再平没人出局。狼人全部出局好人赢；两个神或两个平民都出局狼人赢（同时发生算好人赢）。",
    night: "第 {d} 夜", day: "第 {d} 天", pause: "暂停", go: "继续", newGame: "新一局", think: "想法", on: "开", off: "关", menu: "菜单",
    role: { wolf: "狼", seer: "预", witch: "女巫", villager: "民" },
    roleName: { wolf: "狼人", seer: "预言家", witch: "女巫", villager: "平民" },
    seat: "{n} 号{name}",
    knife: "狼人刀了 {who}。", saved: "女巫用解药救了 {who}。", poison: "女巫毒了 {who}。", noPotion: "女巫没有用药。",
    check: "预言家查验 {who}：{res}。", isWolf: "狼人", isGood: "好人",
    dawnDead: "天亮了，昨晚死的是 {who}。", dawnNone: "天亮了，昨晚是平安夜。",
    lastW: "遗言", pkW: "平票再发言", votes: "投票：", runoff: "平票重投：", abst: "弃票", tie: "{who} 平票，再发言后重投。",
    out: "{who} 被投出局。", nobody: "又平票，今天没人出局。", claimSeer: "跳预言家：", claimWolf: "{n} 号是狼", claimGood: "{n} 号是好人",
    bot: "规则机器人代打（{why}）", win: { good: "好人赢了。", wolf: "狼人赢了。", draw: "打到第 12 天，平局。" },
    read: "好人的票有 {pct}% 投在狼身上（{hit}/{all}）。", used: "这一局用了 {calls} 次调用、{tok} 个 token。",
    paused: "暂停了，点继续接着打。", thinking: "{name} 在想", retry: "{name} 的线路没回应，重试 {n}/{of}",
    why: { none: "没有 AI", nokey: "没有线路", off: "线路关了", over: "预算用完", busy: "太忙", offline: "连不上", timeout: "超时", invalid: "回答不合规则", badjson: "回答格式不对", noline: "线路不在了" }
  },
  en: {
    title: "Werewolf", sub: "Trial: six AI at one table, 2 werewolves, the seer, the witch, 2 villagers. You watch with every card shown.",
    watch: "Watch a game", resume: "Resume", rules: "Rules", back: "Back", line: "Every seat uses", lineDef: "Default line", lineMix: "My lines in turn",
    cost: "A game is about 25 to 60 AI calls, each with the game so far, on your own AI line and budget.",
    noAi: "This handheld cannot give apps AI yet: please update it.", notReady: "No AI line ready ({why}). Rule bots play without one.", toSettings: "AI line settings",
    rulesText: "Six: 2 werewolves, the seer, the witch, 2 villagers; the seer and the witch are the gods. At night the werewolves kill one player; the witch has one save and one poison, at most one a night, saves herself on the first night only, and is not told the victim once the save is gone; the seer checks one player. At dawn the dead are named, not how. The first night's dead and the voted out say last words. By day everyone speaks in seat order, then all vote at once (abstaining allowed); on a tie the tied speak again and the others vote between them, a second tie sends nobody out. The good side wins when both werewolves are out; the werewolves win when both gods or both villagers are out (both at once: good wins).",
    night: "Night {d}", day: "Day {d}", pause: "Pause", go: "Go on", newGame: "New game", think: "Thoughts", on: "on", off: "off", menu: "Menu",
    role: { wolf: "W", seer: "S", witch: "Wi", villager: "V" },
    roleName: { wolf: "Werewolf", seer: "Seer", witch: "Witch", villager: "Villager" },
    seat: "{n} {name}",
    knife: "The werewolves kill {who}.", saved: "The witch saves {who}.", poison: "The witch poisons {who}.", noPotion: "The witch uses no potion.",
    check: "The seer checks {who}: {res}.", isWolf: "werewolf", isGood: "good",
    dawnDead: "Dawn. Died in the night: {who}.", dawnNone: "Dawn. Nobody died in the night.",
    lastW: "last words", pkW: "tied, again", votes: "Votes: ", runoff: "Runoff: ", abst: "abstains", tie: "A tie between {who}: they speak again, then a runoff.",
    out: "{who} is voted out.", nobody: "A tie again: nobody is out today.", claimSeer: "claims the seer: ", claimWolf: "{n} werewolf", claimGood: "{n} good",
    bot: "a rule bot played this ({why})", win: { good: "The good side wins.", wolf: "The werewolves win.", draw: "Day 12: a draw." },
    read: "{pct}% of the good side's votes hit a werewolf ({hit}/{all}).", used: "This game used {calls} calls and {tok} tokens.",
    paused: "Paused. Tap Go on.", thinking: "{name} is thinking", retry: "{name}'s line did not answer, try {n}/{of}",
    why: { none: "no AI", nokey: "no line", off: "line off", over: "budget spent", busy: "busy", offline: "offline", timeout: "timed out", invalid: "broke a rule", badjson: "bad format", noline: "line gone" }
  }
};
