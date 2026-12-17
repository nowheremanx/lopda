/* 中年修炼手册 / MidLife: more added hobbies, 熟练 and 高手. Light games, src/45-kit.js.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, room = ML.room, sky = ML.sky;

  /* ---------------- 熟练 ---------------- */
  ML.light("hifi", { kind: "pick", floor: INK,
    tip: ["换了一根新线，听听有什么不同。", "A new cable. Listen for the difference."],
    qs: [
      [["A 线和 B 线，哪个声音好？", "Cable A or cable B: which sounds better?"], [["A", "A"], ["B", "B"], ["一样", "The same"]], 2, ["老婆偷偷换回来了，你没听出来。", "Your wife swapped them back. You never noticed."]],
      [["这根线多少钱？", "What did this cable cost?"], [["二十", "Twenty"], ["两千", "Two thousand"], ["别告诉老婆", "Don't tell your wife"]], 2, ["对，别告诉老婆。", "Right. Don't tell your wife."]],
      [["音箱下面垫什么？", "What goes under the speakers?"], [["脚钉", "Spikes"], ["书", "Books"], ["随便", "Anything"]], 1, ["垫了两本书，声音好像正了一点。", "Two books. It seems a touch better."]],
      [["听什么试音？", "What to test with?"], [["老歌", "Old songs"], ["鼓", "Drums"], ["一首听了一千遍的", "One you've heard a thousand times"]], 2, ["那首老歌。每个字都会。", "That old one. You know every word."]],
      [["邻居敲门。", "The neighbour knocks."], [["开大点", "Turn it up"], ["关小点", "Turn it down"], ["戴耳机", "Headphones"]], 1, ["关小点。低音还在心里。", "Down. The bass is still in you."]],
      [["电源要不要换？", "A new power cable?"], [["换", "Yes"], ["不换", "No"], ["听不出来", "Can't hear it"]], 2, ["说实话，听不出来。", "Honestly: you can't hear it."]]],
    art: function (g) {
      room(g, DARK, 104);
      [[18, 40], [120, 40]].forEach(function (p) { g.rect(p[0], p[1], 22, 58, INK); g.circle(p[0] + 11, p[1] + 16, 7, MID); g.circle(p[0] + 11, p[1] + 16, 2, PAPER, true); g.circle(p[0] + 11, p[1] + 40, 9, MID); g.circle(p[0] + 11, p[1] + 40, 3, PAPER, true); });
      g.rect(56, 76, 48, 22, INK); g.rect(60, 80, 20, 6, MID); g.circle(94, 86, 4, PAPER);
    },
    out: [[["听了一晚上，好像都一样。", "All evening, and it all sounds the same."]], [["听出了一点点不同，也可能是心理作用。", "A slight difference. Or in your head."]],
      [["你说听得出来，就听得出来。", "If you say you can hear it, you can."]]] });

  var FILES = [["电影", "Films"], ["剧", "Shows"], ["照片", "Photos"], ["教程", "Tutorials"]];
  ML.light("nas", { kind: "catch", time: 18, goal: [6, 10, 14], floor: INK, every: 0.9, bad: 0.2,
    tip: ["NAS 在下载，硬盘快满了。", "The NAS is downloading. The disk is nearly full."], what: ["文件", "the files"],
    bad2: [["重复的", "A duplicate"]],
    art: function (g, R) {
      g.clear(INK); g.rect(0, 128, 160, 16, DARK);
      var full = Math.min(1, R.score / 14);
      g.rect(150, 30, 6, 90, DARK); g.rect(150, Math.round(120 - full * 90), 6, Math.round(full * 90), full > 0.85 ? PAPER : MID);
    },
    item: function (g, it) {
      g.rect(it.x - 6, it.y - 7, 12, 14, it.bad ? DARK : PAPER); g.frame(it.x - 6, it.y - 7, 12, 14, it.bad ? MID : INK);
      g.rect(it.x - 3, it.y - 3, 6, 1, it.bad ? MID : DARK); g.rect(it.x - 3, it.y, 6, 1, it.bad ? MID : DARK);
    },
    me: function (g, R) { g.rect(R.x - 12, 112, 24, 16, DARK); g.frame(R.x - 12, 112, 24, 16, MID); for (var i = 0; i < 4; i++) g.rect(R.x - 9 + i * 5, 116, 3, 8, INK); g.pixel(R.x + 9, 125, PAPER); },
    lines: function (R, r) {
      return [t("存了 {n} 个{w}。", "{n} {w} saved.", { n: R.score, w: L(ML.one(FILES)) }),
        L([["存了不少，一个没看。", "Plenty saved, none watched."], ["8T 满了，再买一块硬盘。", "8 TB full. Another disk."], ["整整齐齐，从来没看过。", "All in order, never once watched."]][r - 1])];
    } });

  ML.light("router", { kind: "pick", floor: INK,
    tip: ["给家里装个软路由。", "A soft router for home."],
    qs: [
      [["插件装几个？", "How many plugins?"], [["全装上", "All of them"], ["装两个", "Two"], ["一个不装", "None"]], 1, ["两个。网还通着。", "Two. The internet still works."]],
      [["老婆说：网又断了。", "Your wife: the internet's down again."], [["重启", "Reboot"], ["换回原来的", "Put the old one back"], ["研究一晚上", "Study it all night"]], 0, ["重启。好了。别问为什么。", "Reboot. Fixed. Don't ask why."]],
      [["固件更新了。", "New firmware is out."], [["马上刷", "Flash it now"], ["周末再说", "Weekend"], ["不动", "Leave it"]], 2, ["能用就不动。", "It works: leave it."]],
      [["机器放哪？", "Where does the box go?"], [["电视柜里", "In the TV cabinet"], ["书桌上", "On the desk"], ["老婆看不见的地方", "Out of your wife's sight"]], 2, ["放在看不见的地方，指示灯也贴住了。", "Out of sight, its lights taped over."]],
      [["表弟问：这个有啥用？", "Your cousin: what's it for?"], [["网快一点", "Faster internet"], ["说不清", "Hard to say"], ["好玩", "For fun"]], 2, ["说实话，好玩。", "Honestly: for fun."]],
      [["测个速。", "A speed test."], [["比以前快", "Faster than before"], ["一样", "Same"], ["不测了", "Skip it"]], 1, ["一样。但是你知道它为什么一样了。", "Same. But now you know why."]]],
    art: function (g) {
      room(g, DARK, 108);
      g.rect(46, 78, 68, 20, INK); g.frame(46, 78, 68, 20, MID);
      for (var i = 0; i < 6; i++) g.rect(52 + i * 9, 84, 5, 4, i % 2 ? PAPER : MID);
      g.line(60, 98, 50, 108, MID); g.line(80, 98, 82, 108, MID); g.line(100, 98, 112, 108, MID);
    },
    out: [[["网断了一晚上。老婆用手机流量追完了剧。", "Down all evening. Your wife used her phone data."]], [["网还通着，多了几个用不上的插件。", "Still online, with a few plugins you won't use."]],
      [["稳稳的，家里没人知道它在。", "Rock steady. Nobody at home knows it's there."]]] });

  ML.light("wire", { kind: "bar", n: 4, zone: 0.16, floor: DARK,
    tip: ["自己换个插座。先拉闸。", "Changing a socket yourself. Breaker first."],
    labels: [["拉闸", "Breaker off"], ["火线", "Live"], ["零线", "Neutral"], ["地线", "Earth"]],
    art: function (g, R) {
      room(g, MID, 112);
      g.rect(60, 46, 40, 40, PAPER); g.frame(60, 46, 40, 40, INK);
      [[70, 0], [80, 1], [90, 2]].forEach(function (w, i) { g.rect(w[0] - 1, 86, 3, 26, [INK, DARK, MID][i]); if (i < R.score - 1) g.rect(w[0] - 2, 82, 5, 4, INK); });
      g.rect(14, 40, 20, 30, DARK); g.rect(20, R.score ? 54 : 46, 8, 10, PAPER);
    },
    out: [[["插座装歪了，好在能用。", "Crooked, but it works."]], [["换好了，灯亮了。", "Done. The light comes on."]],
      [["一次装好。合闸，什么都没跳。", "First time. Breaker on, nothing trips."]]] });

  ML.light("wood", { kind: "bar", n: 5, zone: 0.14, speed: 0.9, floor: DARK,
    tip: ["阳台上做个小板凳。", "A little stool on the balcony."],
    labels: [["锯", "Saw"], ["锯", "Saw"], ["凿", "Chisel"], ["装", "Fit"], ["磨", "Sand"]],
    art: function (g, R) {
      room(g, MID, 104);
      for (var i = 0; i < 30; i++) { var r = ML.seed(i).next(); g.pixel(Math.round(10 + r * 140), 104 + (i % 4) * 2 + Math.min(R.score, 5) - 2, PAPER); }
      g.rect(46, 62, 68, 8, PAPER); g.frame(46, 62, 68, 8, INK);
      if (R.score >= 2) { g.rect(52, 70, 6, 30, PAPER); g.rect(102, 70, 6, 30, PAPER); g.frame(52, 70, 6, 30, INK); g.frame(102, 70, 6, 30, INK); }
      if (R.score >= 4) g.rect(58, 88, 44, 4, MID);
    },
    out: [[["板凳有点晃，垫了张纸。", "It wobbles. A folded paper under one leg."]], [["板凳能坐，一屋子锯末。", "You can sit on it. Sawdust everywhere."]],
      [["榫卯，一颗钉子都没用。", "Joints, not one nail."]]] });

  ML.light("fix", { kind: "pick", floor: DARK,
    tip: ["家里的东西坏了，你来修。", "Something broke. You'll fix it."],
    qs: [
      [["洗衣机不转了。先？", "The washer won't spin. First?"], [["拆开", "Open it up"], ["看插头", "Check the plug"], ["买新的", "Buy a new one"]], 1, ["插头松了。插好就转了。", "The plug was loose."]],
      [["修完多出两颗螺丝。", "Two screws left over."], [["拆了重装", "Take it apart again"], ["收起来", "Keep them"], ["能用就行", "If it works"]], 2, ["能用就行。螺丝进了抽屉。", "It works. The screws go in a drawer."]],
      [["遥控器不灵了。", "The remote's dead."], [["换电池", "New batteries"], ["使劲按", "Press harder"], ["拍两下", "Smack it"]], 0, ["换了电池，好了。", "New batteries. Fixed."]],
      [["水龙头滴水。", "A dripping tap."], [["换胶圈", "New washer"], ["拧紧点", "Tighter"], ["放个碗", "A bowl under it"]], 0, ["换了个胶圈，一块钱。", "A new washer. Pennies."]],
      [["电脑开不了机。", "The computer won't start."], [["重装系统", "Reinstall"], ["拔了电再插", "Unplug and replug"], ["找表弟", "Call your cousin"]], 1, ["拔了再插，开了。", "Unplug, replug: on."]],
      [["门吱呀响。", "A squeaky door."], [["上点油", "Oil it"], ["换门", "A new door"], ["习惯就好", "Get used to it"]], 0, ["上了点油，安静了。", "A drop of oil. Quiet."]]],
    art: function (g) {
      room(g, MID, 104);
      g.rect(40, 50, 80, 52, PAPER); g.frame(40, 50, 80, 52, INK); g.circle(80, 78, 16, DARK); g.circle(80, 78, 10, MID, true);
      g.line(124, 96, 140, 80, INK); g.rect(138, 76, 6, 6, DARK);
    },
    out: [[["修坏了一样，又修好一样。", "One fixed, one broken."]], [["大多修好了。", "Most of it fixed."]],
      [["家里的东西都听你的。", "Everything at home does as you say."]]] });

  ML.light("reno", { kind: "pick", floor: DARK,
    tip: ["家里要重新装修，你来拿主意。", "The flat's being redone. Your call."],
    qs: [
      [["墙刷什么颜色？", "What colour for the walls?"], [["白色", "White"], ["灰色", "Grey"], ["听老婆的", "Whatever your wife says"]], 2, ["听老婆的。", "Whatever your wife says."]],
      [["工人说：还要加钱。", "The builder: it'll cost more."], [["加", "Pay"], ["不加", "Refuse"], ["问为什么", "Ask why"]], 2, ["问了为什么。他说了半小时。", "You ask why. Half an hour of reasons."]],
      [["沙发要哪个？", "Which sofa?"], [["真皮的", "Leather"], ["布的", "Fabric"], ["听老婆的", "Whatever your wife says"]], 2, ["听老婆的。", "Whatever your wife says."]],
      [["你的书房呢？", "Your study?"], [["要一间", "Want one"], ["改成衣帽间", "It's a walk-in wardrobe now"], ["阳台一角", "A corner of the balcony"]], 2, ["阳台一角，挺好。", "A corner of the balcony. Nice."]],
      [["工期说两个月。", "Two months, they say."], [["两个月", "Two months"], ["半年", "Six months"], ["别问", "Don't ask"]], 1, ["半年。", "Six months."]],
      [["插座留几个？", "How many sockets?"], [["够用就行", "Enough"], ["每面墙都留", "On every wall"], ["多留几个", "A few spare"]], 2, ["多留几个。以后的你会感谢现在的你。", "A few spare. Future you says thanks."]]],
    art: function (g) {
      room(g, PAPER, 106);
      g.rect(20, 30, 40, 76, MID); g.dither(20, 30, 40, 76, PAPER, 1);
      g.rect(100, 40, 4, 66, DARK); g.line(104, 40, 130, 106, DARK); g.rect(108, 60, 18, 2, DARK);
      g.rect(70, 92, 20, 14, DARK);
    },
    out: [[["吵了几架，墙还是刷了。", "A few rows. The walls got painted."]], [["装完了，比想的晚。", "Done, later than planned."]],
      [["听老婆的，一次都没吵。", "Your wife decided. Not one row."]]] });

  ML.light("plane", { kind: "fly", time: 20, floor: DARK,
    tip: ["周末去空地飞航模。", "Model planes in the field on a weekend."],
    art: function (g, R) {
      sky(g, 128);
      R.obs.forEach(function (o) { var x = Math.round(o.x); g.rect(x - 1, 128 - o.h, 3, o.h, INK); g.circle(x, 128 - o.h, 6, DARK, true); g.circle(x, 128 - o.h, 6, INK); });
      var y = Math.round(R.y);
      g.rect(38, y - 1, 16, 3, PAPER); g.rect(44, y - 5, 4, 11, MID); g.rect(38, y - 3, 3, 3, MID); g.frame(38, y - 1, 16, 3, INK);
      g.text(t("{n} 棵", "{n} trees", { n: R.score }), 156, HUD + 3, { align: "right", color: INK });
    },
    out: [[["炸机了。捡了半天零件。", "Crashed. Picking up pieces for ages."]], [["飞了一会儿，挂树上了。", "A good flight, then a tree."]],
      [["飞满了一整箱电。", "A whole battery, still flying."]]] });

  /* ---------------- 高手 ---------------- */
  ML.light("forum", { kind: "pick", floor: INK,
    tip: ["晚上逛军事论坛。", "The military forum, in the evening."],
    qs: [
      [["有人说他错了。", "Someone says he's wrong."], [["回一千字", "A thousand-word reply"], ["点个踩", "Downvote"], ["不回", "Let it go"]], 2, ["不回。睡觉。", "Let it go. Sleep."]],
      [["帖子：如果打起来……", "Thread: if war came..."], [["写个推演", "Post a war game"], ["看看就好", "Just read"], ["转发", "Share it"]], 1, ["看看就好。打起来你也去不了。", "Just read. You wouldn't be going."]],
      [["有人问你：你当过兵吗？", "Someone asks: did you serve?"], [["当过", "Yes"], ["没有", "No"], ["换个话题", "Change the subject"]], 1, ["没有。大家也都没有。", "No. Nobody here did."]],
      [["新型号发布了。", "A new model is unveiled."], [["记参数", "Learn the specs"], ["看看图", "Look at the pictures"], ["跟老婆讲", "Tell your wife"]], 1, ["看看图，挺好看。", "Pictures. Handsome."]],
      [["吵到半夜十二点。", "Arguing at midnight."], [["接着吵", "Keep going"], ["睡觉", "Sleep"], ["拉黑", "Block him"]], 1, ["睡觉。明天他也还在。", "Sleep. He'll be there tomorrow."]]],
    art: function (g) {
      g.clear(INK); g.rect(10, 48, 140, 60, DARK);
      for (var i = 0; i < 6; i++) g.rect(16, 54 + i * 9, 60 + (i * 37) % 70, 3, i % 3 ? MID : PAPER);
    },
    out: [[["吵了一晚上，没吵赢。", "Argued all night. Didn't win."]], [["看了很多，回了很少。", "Read a lot, replied little."]],
      [["运筹帷幄，一句没回。", "A master strategist. Not one reply."]]] });

  var CODE = ["print", "if", "for", "def", "else", "return", "while", "import", "try", "pass"];
  ML.light("code", { kind: "mash", time: 15, goal: [24, 45, 65], floor: INK,
    tip: ["报了个网课，学编程。", "An online course: coding."],
    how: ["一直按 A 敲代码。", "Keep pressing A to type."],
    art: function (g, R) {
      g.clear(INK); g.rect(12, HUD + 6, 136, 92, DARK); g.frame(12, HUD + 6, 136, 92, MID);
      var lines = Math.floor(R.score / 4), show = Math.max(0, lines - 6);
      for (var i = show; i <= lines; i++) {
        var w = i < lines ? CODE[i % CODE.length] + " " + "xxxxxxx".slice(0, i % 5 + 2) : (CODE[i % CODE.length] + " " + "xxxxxxx".slice(0, i % 5 + 2)).slice(0, R.score % 4 * 3);
        g.text(w, 18 + (i % 3) * 8, HUD + 10 + (i - show) * 11, { color: i % 4 === 3 ? PAPER : MID });
      }
      if (R.t % 1 < 0.5) g.rect(18, HUD + 10 + (lines - show) * 11 + 9, 6, 1, PAPER);
    },
    lines: function (R, r) {
      return [t("敲了 {n} 下。", "{n} keystrokes.", { n: R.score }),
        L([["报错了，复制到网上一查，好了。", "An error. Searched it, pasted the fix."], ["能跑了。不知道为什么能跑。", "It runs. No idea why."], ["能跑，谁也别动它。", "It runs. Nobody touch it."]][r - 1])];
    } });

  ML.light("lang", { kind: "pick", floor: INK,
    tip: ["每天学一点外语，打卡。", "A little language every day. Check in."],
    qs: [
      [["“你好”怎么说？", "How do you say hello?"], [["Hello", "Hello"], ["Bonjour", "Bonjour"], ["都对", "Both"]], 2, ["都对。你会两种你好了。", "Both. Two hellos."]],
      [["今天打卡了吗？", "Checked in today?"], [["打了", "Yes"], ["忘了", "Forgot"], ["明天补", "Tomorrow"]], 0, ["打了。连续第一百天。", "Yes. Day 100 in a row."]],
      [["外国人问路。", "A tourist asks the way."], [["说外语", "Answer in it"], ["指一指", "Point"], ["笑一笑", "Smile"]], 1, ["指了指。他听懂了。", "You point. He understands."]],
      [["“谢谢”怎么说？", "How do you say thank you?"], [["Thank you", "Thank you"], ["Merci", "Merci"], ["都对", "Both"]], 2, ["都对。学到这儿了。", "Both. That far, so far."]],
      [["学了一百天，能说什么？", "A hundred days. What can you say?"], [["你好", "Hello"], ["谢谢", "Thank you"], ["你好和谢谢", "Hello and thank you"]], 2, ["你好和谢谢。够用了。", "Hello and thank you. Enough."]]],
    art: function (g) {
      g.clear(MID); g.dither(0, HUD, 160, 130, PAPER, 1);
      g.rect(56, 64, 48, 70, INK); g.rect(60, 70, 40, 54, DARK);
      for (var i = 0; i < 5; i++) g.rect(64 + (i % 3) * 12, 76 + Math.floor(i / 3) * 12, 8, 8, i < 4 ? PAPER : MID);
    },
    out: [[["打卡断了。从头再来。", "The streak broke. Day one again."]], [["打卡一百天，会说你好。", "A hundred days. You can say hello."]],
      [["会说你好和谢谢，打卡没断。", "Hello and thank you, and the streak holds."]]] });

  ML.light("instr", { kind: "beat", bpm: 84, n: 12, floor: DARK, note: "click",
    tip: ["中年开始学乐器，先弹首小星星。", "An instrument at your age. Twinkle twinkle first."],
    art: function (g, R) {
      room(g, MID, 108);
      g.rect(44, 52, 72, 40, INK); g.rect(48, 56, 64, 30, DARK);
      for (var i = 0; i < 8; i++) g.rect(48 + i * 8, 76, 7, 10, (R.clock - (R.beat || -9) < 0.15 && i === R.score % 8) ? MID : PAPER);
      for (i = 0; i < 7; i++) if (i !== 2 && i !== 6) g.rect(54 + i * 8, 76, 4, 6, INK);
    },
    out: [[["弹得磕磕绊绊，自己听着挺好。", "Halting, but it sounds fine to you."]], [["小星星弹完一整首。", "Twinkle twinkle, all the way through."]],
      [["弹给自己听，也弹给空房间听。", "You play for yourself, and the empty room."]]] });

  ML.light("brush", { kind: "bar", n: 4, zone: 0.16, speed: 0.6, floor: DARK,
    tip: ["写毛笔字，一笔一画。", "Brush writing, one stroke at a time."],
    labels: [["横", "Across"], ["竖", "Down"], ["撇", "Sweep left"], ["捺", "Sweep right"]],
    art: function (g, R) {
      g.clear(DARK); g.rect(40, HUD + 8, 80, 90, PAPER); g.frame(40, HUD + 8, 80, 90, INK);
      (R.marks || []).forEach(function (ok, i) {
        var c = ok ? INK : MID;
        if (i === 0) g.rect(54, 46, 52, 4, c);
        if (i === 1) g.rect(78, 32, 4, 50, c);
        if (i === 2) for (var k = 0; k < 24; k++) g.rect(78 - k, 58 + k, 3, 3, c);
        if (i === 3) for (k = 0; k < 24; k++) g.rect(81 + k, 58 + k, 3, 3, c);
      });
    },
    out: [[["写了个字，像个木头人。", "A character. It looks like a stick figure."]], [["横平竖直，写了个福。", "Level and straight. A 'fortune' for the door."]],
      [["自成一体，别人看不懂。", "Your own style. Nobody else can read it."]]] });

  ML.light("draw", { kind: "fill", n: 3, band: [0.62, 0.78], rate: 0.45, floor: DARK,
    tip: ["学画画，先画鸡蛋。", "Drawing lessons: eggs first."],
    how: ["按住 A 画圈，到两条线中间松开。", "Hold A to draw; let go between the lines."],
    good: [["圆了", "Round"]], bad: [["扁了", "Flat"], ["歪了", "Lopsided"]],
    art: function (g, R) {
      g.clear(MID); g.rect(14, HUD + 6, 116, 108, PAPER); g.frame(14, HUD + 6, 116, 108, INK);
      (R.marks || []).forEach(function (ok, i) { var cx = 40 + i * 32; ML.ellipse(g, cx, 60, ok ? 9 : 12, ok ? 12 : 6, INK); });
      if (R.wait <= 0) { var a = R.v * Math.PI * 2 / 0.7, cx = 40 + (R.n % 3) * 32; for (var k = 0; k < a; k += 0.08) g.pixel(Math.round(cx + Math.sin(k) * 9), Math.round(100 - Math.cos(k) * 12), INK); }
    },
    out: [[["鸡蛋画成了土豆。", "The eggs came out as potatoes."]], [["画了一页鸡蛋，有两个像。", "A page of eggs. Two look right."]],
      [["鸡蛋画得像鸡蛋了。", "Your eggs look like eggs."]]] });

  ML.light("dance", { kind: "beat", bpm: 112, n: 14, floor: DARK, note: "tick",
    tip: ["晚饭后，小区广场跳舞。", "After dinner, dancing in the square."], amb: ["wind", 0.2],
    art: function (g, R) {
      sky(g, 100);
      g.rect(130, 70, 18, 30, INK); g.circle(139, 80, 5, MID); g.circle(139, 92, 4, MID);
      var up = R.clock - (R.beat || -9) < 0.2;
      for (var i = 0; i < 5; i++) { var x = 18 + i * 22, y = 98 - (up && i === 2 ? 3 : (i + Math.floor(R.clock * 2)) % 2); g.circle(x, y - 22, 4, i === 2 ? PAPER : MID, true); g.rect(x - 3, y - 18, 7, 12, i === 2 ? PAPER : DARK); g.rect(x - 3, y - 6, 2, 6, INK); g.rect(x + 2, y - 6, 2, 6, INK); }
    },
    out: [[["站在后排，跟不上。阿姨们没嫌弃。", "In the back row, behind the beat. Nobody minds."]], [["跟上了节奏，往前挪了一排。", "On the beat. One row forward."]],
      [["站到了第一排。音响归你管了。", "Front row. You're in charge of the speaker now."]]] });

  ML.light("taichi", { kind: "beat", bpm: 40, n: 8, rest: 0, floor: DARK, px: 30,
    tip: ["清早公园，打一套太极。", "Early morning, tai chi in the park."], amb: ["wind", 0.25],
    how: ["慢。圆点到圈里再按 A。", "Slowly. A when each dot reaches the ring."],
    art: function (g, R) {
      sky(g, 104);
      var a = R.clock * 0.6, x = 80;
      g.circle(x, 52, 6, PAPER, true); g.rect(x - 5, 58, 11, 24, PAPER);
      g.line(x - 5, 62, Math.round(x - 14 - Math.sin(a) * 6), Math.round(70 - Math.cos(a) * 8), PAPER);
      g.line(x + 5, 62, Math.round(x + 14 + Math.sin(a) * 6), Math.round(70 + Math.cos(a) * 8), PAPER);
      g.rect(x - 5, 82, 3, 22, PAPER); g.rect(x + 2, 82, 3, 22, PAPER);
    },
    out: [[["打了一半，忘了下一招。", "Halfway, the next move is gone."]], [["一套打完，出了点汗。", "The whole form. A light sweat."]],
      [["起势到收势，鸟都没飞。", "Start to finish. Not even the birds took off."]]] });
})();
