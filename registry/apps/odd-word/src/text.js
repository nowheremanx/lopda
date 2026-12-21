/* Odd Word: the screens' words in Chinese and English */
var OW_TEXT = {
  zh: {
    title: "谁是卧底", sub: "六个人里有一个拿到的词不一样。轮流说一句，投票把他找出来。",
    aiNote: "座位上都是 AI 扮演，名字、形象和性格都是随机的。", play: "开一局（你 + 5 个 AI）", watch: "全 AI 观战",
    demo: "看一局录像（不花钱）", resume: "继续上一局", rules: "规则",
    rulesText: "每人拿到一个词，五个人一样，卧底的不一样，而且卧底自己不知道。每轮每人说一句描述，不能说出词本身。说完大家投票，得票最多的出局，平票没人出局。卧底被投出去，平民赢；卧底撑到只剩三个人，卧底赢。",
    ready: "AI 已就绪，今天还剩 {left} token。", nokey: "还没有 AI 线路：去 设置 → AI 线路 接一条，就能开局。先看录像吧。",
    off: "你在设置里关掉了这个 app 的 AI。", over: "这个 app 今天的 AI 额度用完了。", none: "这台掌机还不能给 app 用 AI（要 1.22.0 以上）。可以先看录像。",
    busy: "AI 正在忙，过一会再试。", denied: "没有获准用 AI。",
    you: "你", yourWord: "你的词：{w}", godView: "平民的词：{c} · 卧底的词：{s}", round: "第 {n} 轮", demoTag: "录像",
    yourTurn: "轮到你了：说一句描述你的词。", say: "说", sayPh: "一句话，不超过 30 字", voteNow: "投票：点你觉得是卧底的那个人的头像。", myVote: "你投的",
    thinking: "{name} 在想…", voting: "大家在投票…", tie: "平票，这一轮没人出局。", outCiv: "{name} 出局，是平民。",
    outSpy: "{name} 出局，是卧底！", civWin: "平民赢了！卧底是 {name}。", spyWin: "卧底 {name} 赢了！", lastWords: "{name} 的遗言",
    votedFor: "{a} 投了 {b}", bot: "规则 bot", cost: "这一局用了 {calls} 次 AI，共 {tok} token。", again: "再来一局", menu: "回菜单",
    stop: "停下", cont: "继续", paused: "断开了，按「继续」接着来。", mustNot: "不能说出你的词。", tooLong: "太长了，30 字以内。",
    empty: "说点什么吧。", words: "平民 {c} · 卧底 {s}", spyMark: "卧底", outMark: "出局",
    botClues: ["这个挺常见的。", "我家里就有。", "很多人都喜欢。", "说多了就暴露了。", "大家应该都懂。", "它和日常生活关系很大。"],
    botLast: "我真的是好人啊！"
  },
  en: {
    title: "Odd Word", sub: "One of six got a different word. Give a clue each round, vote the odd one out.",
    aiNote: "Every seat is played by AI, with a random name, face and personality.", play: "Play (you + 5 AI)", watch: "Watch 6 AI",
    demo: "Watch a recording (free)", resume: "Continue the last game", rules: "Rules",
    rulesText: "Everyone gets a word. Five share one, the odd player has another and doesn't know it. Each round everyone gives one clue without saying the word. Then all vote; most votes is out, a tie means nobody. The odd one voted out: the others win. The odd one still in when three are left: the odd one wins.",
    ready: "AI is ready, {left} tokens left today.", nokey: "No AI line yet: add one in Settings → AI lines to play. Watch the recording meanwhile.",
    off: "You turned AI off for this app in Settings.", over: "This app has used today's AI budget.", none: "This handheld cannot give apps AI yet (needs 1.22.0). Watch the recording meanwhile.",
    busy: "AI is busy, try again in a moment.", denied: "Not allowed to use AI.",
    you: "You", yourWord: "Your word: {w}", godView: "Others' word: {c} · odd word: {s}", round: "Round {n}", demoTag: "Recording",
    yourTurn: "Your turn: one clue about your word.", say: "Say", sayPh: "One sentence, 30 characters at most", voteNow: "Vote: tap the face of the one you think is odd.", myVote: "your vote",
    thinking: "{name} is thinking…", voting: "Everyone is voting…", tie: "A tie: nobody is out this round.", outCiv: "{name} is out, and had the common word.",
    outSpy: "{name} is out, and had the odd word!", civWin: "The table wins! The odd one was {name}.", spyWin: "{name}, the odd one, wins!", lastWords: "{name}'s last words",
    votedFor: "{a} votes {b}", bot: "rule bot", cost: "This game: {calls} AI calls, {tok} tokens.", again: "Again", menu: "Menu",
    stop: "Stop", cont: "Continue", paused: "The line dropped. Tap Continue to go on.", mustNot: "Don't say your word.", tooLong: "Too long: 30 characters at most.",
    empty: "Say something.", words: "Common {c} · odd {s}", spyMark: "odd", outMark: "out",
    botClues: ["It's pretty common.", "I have one at home.", "Lots of people like it.", "Saying more would give it away.", "You all know it.", "It's part of daily life."],
    botLast: "I really had the common word!"
  }
};
