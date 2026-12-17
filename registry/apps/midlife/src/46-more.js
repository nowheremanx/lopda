/* 中年修炼手册 / MidLife: the hobbies added after the first play-through, 入门 and 进阶. Each is a light game
   (src/45-kit.js): its picture, its words and its one mechanic. Brands stay out: the earbuds are only cheap.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L;
  /* a wall and a floor, the backdrop most of the home ones share */
  function room(g, wall, floorY) { g.clear(wall); g.dither(0, HUD, 160, floorY - HUD, DARK, 1); g.rect(0, floorY, 160, 144 - floorY, DARK); g.rect(0, floorY, 160, 1, INK); }
  ML.room = room;
  function sky(g, y) { g.clear(MID); g.dither(0, HUD, 160, y - HUD, PAPER, 1); g.rect(0, y, 160, 144 - y, DARK); g.dither(0, y, 160, 144 - y, INK, 1); g.rect(0, y, 160, 1, INK); }
  ML.sky = sky;
  function me(g, x, y, mood) { ML.stand(g, ML.me("street", 0, 0, mood || "calm"), x, y); }
  ML.meAt = me;

  /* ---------------- 入门 ---------------- */
  var CLIPS = [["一只猫在弹琴", "A cat at a piano"], ["三分钟看完一部电影", "A whole film in 3 min"], ["震惊！", "Shocking!"], ["教你做红烧肉", "Braised pork, fast"],
    ["中年人必看", "Must-see after 40"], ["猜猜后面发生了什么", "Guess what happens"], ["空军合集", "Fishing fails"], ["老歌新唱", "An old song, sung new"]];
  ML.light("video", { kind: "mash", time: 15, goal: [20, 40, 60], floor: INK,
    tip: ["睡前刷一会儿短视频，就一会儿。", "A few short videos before bed. Just a few."],
    how: ["一直按 A，往下划。", "Keep pressing A to swipe."],
    art: function (g, R) {
      g.clear(INK); g.dither(0, 100, 160, 44, DARK, 1);
      var off = Math.round(Math.max(0, 0.15 - (R.t - (R.beat == null ? -9 : R.beat))) / 0.15 * 98);
      g.rect(50, 20, 60, 110, DARK); g.frame(49, 19, 62, 112, MID);
      g.clip(52, 24, 56, 98);
      [R.score - 1, R.score].forEach(function (k, j) {
        if (k < 0) return;
        var c = CLIPS[k % CLIPS.length], y = 24 + off - (j ? 0 : 98);
        g.rect(52, y, 56, 98, k % 2 ? MID : PAPER);
        g.circle(80, y + 30, 11, DARK, true); g.rect(70, y + 42, 20, 16, DARK);
        g.wrap(L(c), 52).forEach(function (l, i) { g.text(l, 80, y + 62 + i * 11, { align: "center", color: INK }); });
      });
      g.clip();
    },
    lines: function (R, r) {
      return [t("刷了 {n} 条。", "{n} clips.", { n: R.score }),
        L([["一条都想不起来。", "Not one comes back to you."], ["抬头，天黑了。", "You look up: it's dark."], ["眼睛有点干，一条都想不起来。", "Dry eyes. Not one comes back."]][r - 1])];
    } });

  ML.light("gacha", { kind: "bar", n: 10, zone: 0.07, speed: 1.2, floor: INK,
    tip: ["每天上线签到，顺手十连抽。", "Daily login, and a ten-pull while you're here."],
    how: ["A 停在金色的那一小格，十连。", "Stop on the little gold bit with A. Ten pulls."],
    good: [["出金了！", "Gold!"]], bad: [["蓝的", "Blue"], ["又是蓝的", "Blue again"], ["白的", "Common"]],
    rateBy: function (R) { return R.score >= 2 ? 3 : R.score ? 2 : 1; },
    art: function (g, R) {
      g.clear(INK);
      g.rect(10, 24, 140, 66, DARK); g.frame(9, 23, 142, 68, MID);
      for (var i = 0; i < 10; i++) {
        var x = 16 + (i % 5) * 27, y = 30 + Math.floor(i / 5) * 30, m = R.marks && R.marks[i];
        g.rect(x, y, 20, 26, i < R.n ? (m ? PAPER : MID) : INK); g.frame(x, y, 20, 26, MID);
        if (i < R.n && m) g.sprite(ML.STAR.on, x + 8, y + 10);
      }
    },
    out: [[["十连全蓝。第十抽保底，出了张重复的。", "Ten blues. The pity pull: a duplicate."]],
      [["出了一张金的。明天还来签到。", "One gold. You'll log in tomorrow."]],
      [["出了好几张金的，发到家庭群里。", "Several golds. Posted to the family group."], ["表弟回了个[强]。", "Your cousin: [thumbs up]."]]] });

  ML.light("novel", { kind: "pick", floor: INK,
    tip: ["睡前看两章网文。", "Two chapters of a web novel before sleep."],
    qs: [
      [["主角被退婚了。接下来？", "The hero is jilted. Next?"], [["三十年河东", "Thirty years on..."], ["他其实是隐藏高手", "He's secretly a master"], ["两个都有", "Both"]], 2, ["没错，两个都有。", "Right: both."]],
      [["第 300 章：下一章要付费。", "Chapter 300: the next one costs money."], [["看广告解锁", "Watch an ad"], ["充值", "Pay"], ["睡觉", "Sleep"]], -1, ["看了个广告，又看了一章。", "An ad, then one more chapter."]],
      [["反派出场，他会说？", "The villain says?"], [["你算什么东西", "Who are you?"], ["哈哈哈哈", "Hahaha"], ["两个都说", "Both"]], 2, ["没错，两个都说。", "Right: both."]],
      [["老婆问：几点了？", "Your wife: what time is it?"], [["十一点", "Eleven"], ["一点了", "One a.m."], ["再看一章", "One more chapter"]], 1, ["凌晨一点。明天还上班。", "One a.m. Work tomorrow."]],
      [["女主出场，她是？", "The heroine is?"], [["公主", "A princess"], ["神医", "A healer"], ["都是", "All of these"]], 2, ["没错，都是。", "Right: all of these."]],
      [["这本书一共几章？", "How many chapters?"], [["五百", "500"], ["一千", "1,000"], ["还在更", "Still going"]], 2, ["作者还在更，你也还在追。", "Still going, and so are you."]]],
    art: function (g) { g.clear(INK); g.rect(0, 70, 160, 30, DARK); g.rect(20, 62, 120, 10, MID); g.rect(70, 50, 22, 14, PAPER); g.dither(60, 46, 42, 24, PAPER, 1); },
    out: [[["看到一半睡着了，手机砸脸上。", "Asleep halfway. Phone on the face."]], [["追了几章，套路都猜对了。", "A few chapters. You saw every twist coming."]],
      [["猜什么都对。你也可以去写了。", "Every twist right. You could write one."]]] });

  ML.light("veg", { kind: "pick", floor: DARK,
    tip: ["周末早上去菜市场。", "The market on a weekend morning."],
    qs: [
      [["哪个西瓜熟？", "Which watermelon is ripe?"], [["拍着咚咚响的", "The one that thumps"], ["最大的", "The biggest"], ["老板说保甜的", "The 'guaranteed sweet' one"]], 0, ["回家一切，挺甜。", "Cut at home: sweet."]],
      [["老板说：十二块八。", "Stallholder: twelve-eighty."], [["给十二", "Give twelve"], ["给十三", "Give thirteen"], ["扫码付", "Pay by phone"]], 0, ["抹了零，老板还送了根葱。", "Rounded down, and a spring onion thrown in."]],
      [["老婆说买点青菜。", "Your wife said: some greens."], [["随便拿", "Grab any"], ["买菠菜", "Spinach"], ["问一下是哪种", "Ask which"]], 2, ["问了，是小油菜。差点买错。", "You ask: bok choy. Nearly got it wrong."]],
      [["土豆挑哪种？", "Which potatoes?"], [["发芽的", "Sprouting"], ["最大的", "The biggest"], ["带泥的", "Muddy"]], 2, ["带泥的放得住。妈教的。", "Muddy ones keep. Mum taught you."]],
      [["鱼要哪条？", "Which fish?"], [["游得欢的", "The lively one"], ["最便宜的", "The cheapest"], ["翻白肚的", "The belly-up one"]], 0, ["游得欢的，老板帮你收拾好了。", "The lively one, cleaned for you."]],
      [["回家前，再买点？", "Anything else?"], [["够了", "That's it"], ["再买个西瓜", "Another melon"], ["看什么都想买", "Everything"]], 0, ["够了。手里已经提了五袋。", "That's it. Five bags in hand."]]],
    art: function (g) {
      sky(g, 78);
      g.rect(10, 56, 140, 24, MID); g.frame(10, 56, 140, 24, INK); g.rect(6, 50, 148, 6, INK); g.dither(6, 50, 148, 6, DARK, 2);
      for (var i = 0; i < 9; i++) g.circle(20 + i * 15, 66 + (i % 2) * 4, 6, [PAPER, DARK, MID][i % 3], true);
    },
    out: [[["买错了两样。老婆说下次给你列个单。", "Two things wrong. Next time there'll be a list."]], [["买得差不多，老板记住你了。", "Mostly right. The stallholder knows you now."]],
      [["样样都对，还抹了零。", "All right, and rounded down."]]] });

  ML.light("cook", { kind: "beat", bpm: 120, n: 14, floor: DARK,
    tip: ["切菜，跟着节奏。", "Chopping, to the beat."],
    how: ["刀落在节奏上：圆点到圈里按 A。", "Chop on the beat: A as each dot reaches the ring."],
    art: function (g, R) {
      room(g, MID, 92);
      g.rect(30, 70, 100, 18, PAPER); g.frame(30, 70, 100, 18, INK);
      var down = R.clock - (R.beat || -9) < 0.1;
      for (var i = 0; i < Math.min(14, R.score); i++) g.rect(36 + i * 4, 74, 3, 8, DARK);
      g.rect(92, 72, 30, 10, DARK);
      g.rect(88, down ? 66 : 50, 22, 6, MID); g.frame(88, down ? 66 : 50, 22, 6, INK); g.rect(110, down ? 67 : 51, 12, 4, INK);
    },
    out: [[["切得大小不一，下锅还挺香。", "Uneven cuts, still smells good."]], [["切得整整齐齐。", "Neat cuts."]],
      [["刀工出来了。老婆说今晚你做饭。", "Knife skills. Your wife says you're cooking tonight."]]] });

  ML.light("dishes", { kind: "catch", time: 18, goal: [6, 10, 14], floor: DARK, every: 1.1,
    tip: ["碗架上的碗在往下滑。", "The bowls on the rack are sliding off."], what: ["碗", "the bowls"],
    art: function (g) { room(g, MID, 130); g.rect(0, HUD + 2, 160, 6, INK); for (var x = 4; x < 160; x += 8) g.rect(x, HUD + 8, 1, 6, INK); },
    item: function (g, it) { if (it.k === 2) { g.rect(it.x - 4, it.y - 4, 8, 8, PAPER); g.frame(it.x - 4, it.y - 4, 8, 8, INK); } else ML.disc(g, it.x, it.y, 6, it.k ? 4 : 2, PAPER), ML.ellipse(g, it.x, it.y, 6, it.k ? 4 : 2, INK); },
    me: function (g, R) { g.rect(R.x - 12, 116, 24, 6, MID); g.frame(R.x - 12, 116, 24, 6, INK); g.rect(R.x - 15, 114, 4, 10, PAPER); g.rect(R.x + 11, 114, 4, 10, PAPER); },
    out: [[["摔了两个碗。碎碎平安。", "Two bowls broke. Bits and pieces, peace be."]], [["接住了大半，地上湿了。", "Most caught. The floor is wet."]],
      [["一个没摔。老婆夸了一句。", "None broken. A word of praise from your wife."]]] });

  /* ---------------- 进阶 ---------------- */
  ML.light("moto", { kind: "catch", dodge: true, lanes: true, time: 20, fall: 70, every: 0.85, move: 130, floor: INK,
    tip: ["周末骑摩托出去转一圈。", "A weekend ride."],
    how: ["左右换道，躲开车和坑。", "Left and right: dodge cars and potholes."],
    art: function (g, R) {
      g.clear(DARK); g.rect(8, HUD, 144, 130, MID);
      for (var y = HUD + (Math.floor(R.t * 80) % 20); y < 144; y += 20) { g.rect(55, y, 2, 10, PAPER); g.rect(103, y, 2, 10, PAPER); }
    },
    item: function (g, it) { if (it.k) { g.rect(it.x - 8, it.y - 12, 16, 22, INK); g.rect(it.x - 6, it.y - 8, 12, 5, DARK); } else ML.disc(g, it.x, it.y, 8, 4, INK); },
    me: function (g, R) { g.rect(R.x - 2, 104, 4, 20, INK); g.rect(R.x - 5, 108, 10, 8, DARK); g.circle(R.x, 104, 4, INK, true); },
    out: [[["蹭了一下。回家没敢说。", "A scrape. You don't mention it at home."]], [["骑了一圈，风很大。", "A loop. Windy."]],
      [["骑到郊外，又骑回来。在车库擦了半天车。", "Out of town and back. Polishing it in the garage."]]] });

  ML.light("camp", { kind: "bar", n: 4, zone: 0.18, floor: DARK,
    tip: ["露营。先钉地钉。", "Camping: pegs first."],
    labels: [["第一根", "Peg one"], ["第二根", "Peg two"], ["第三根", "Peg three"], ["第四根", "Peg four"]],
    art: function (g, R) {
      sky(g, 90);
      g.rect(0, 52, 26, 38, INK); g.rect(4, 60, 18, 8, MID);   /* the car park's edge */
      var up = R.score;
      if (up) { var h = 8 + up * 7; g.rect(80 - 4 - up * 6, 90 - h, 8 + up * 12, h, PAPER); g.frame(80 - 4 - up * 6, 90 - h, 8 + up * 12, h, INK); g.rect(78, 90 - h + 4, 4, h - 4, INK); }
      for (var i = 0; i < 4; i++) g.rect(48 + i * 20, 88, 2, i < R.n ? 3 : 6, R.marks && R.marks[i] ? INK : DARK);
    },
    out: [[["帐篷塌了一角，凑合睡。", "One corner sags. It'll do."]], [["帐篷搭起来了，旁边就是停车场。", "Tent up, next to the car park."]],
      [["天幕、灯串、折叠椅，一样不少。", "Tarp, fairy lights, folding chairs: the lot."], ["拍了照，发到家庭群。", "Photo, to the family group."]]] });

  ML.light("stock", { kind: "pick", floor: INK,
    tip: ["打开炒股软件，看一眼。", "Open the trading app. Just a look."],
    qs: [
      [["群里有人推荐一只票。", "Someone in a group tips a share."], [["满仓", "All in"], ["买一点", "A little"], ["不买", "Pass"]], 2, ["没买。它第二天涨，第三天跌回去了。", "You pass. Up the next day, back down the day after."]],
      [["账户一片绿。", "Everything is down."], [["割肉", "Sell at a loss"], ["补仓", "Buy more"], ["关掉不看", "Close the app"]], 2, ["关掉不看，就当没亏。", "Out of sight, no loss."]],
      [["专家说：明年是大年。", "An expert: next year is the big one."], [["信了", "Believe it"], ["他去年也这么说", "He said so last year"], ["转发到群里", "Forward it"]], 1, ["他去年也这么说。", "He said so last year too."]],
      [["老婆问：赚了吗？", "Your wife: made any money?"], [["赚了", "Yes"], ["没亏", "Not lost"], ["长期持有", "Holding long"]], 2, ["长期持有。她听懂了。", "Holding long. She understands."]],
      [["和银行定期比，谁赚得多？", "Against a bank deposit: who made more?"], [["我", "Me"], ["定期", "The deposit"], ["别比了", "Don't compare"]], 1, ["定期。年年都是。", "The deposit. Every year."]],
      [["半夜两点，外盘开了。", "2 a.m.: a market opens abroad."], [["起来看", "Get up and watch"], ["睡觉", "Sleep"], ["定个闹钟", "Set an alarm"]], 1, ["睡觉。反正也改变不了什么。", "Sleep. You change nothing anyway."]]],
    art: function (g) {
      g.clear(INK); g.rect(8, 52, 144, 44, DARK);
      for (var i = 0, y = 60; i < 28; i++) { var ny = clamp(y + (ML.seed(i * 5 + 1).next() * 12 - 5), 56, 92); g.line(10 + i * 5, y, 15 + i * 5, ny, PAPER); y = ny; }
    },
    out: [[["又亏了一点。交学费。", "A bit more lost. Call it tuition."]], [["没赚没亏，心态好了。", "Even. Calmer."]],
      [["不追不割，跑赢了定期。", "No chasing, no panic: you beat the deposit."]]] });

  ML.light("coffee", { kind: "bar", n: 4, zone: 0.15, speed: 0.7, floor: DARK,
    tip: ["在家做一杯咖啡，讲究一点。", "A coffee at home, done properly."],
    labels: [["研磨", "Grind"], ["水温 92 度", "Water at 92"], ["萃取 25 秒", "A 25 s pull"], ["拉花", "Latte art"]],
    art: function (g, R) {
      room(g, MID, 96);
      g.rect(56, 34, 48, 50, INK); g.rect(60, 38, 40, 12, DARK); g.circle(80, 44, 4, MID, true);
      g.line(80, 44, Math.round(80 + Math.cos(Math.PI + R.p * Math.PI) * 4), Math.round(44 + Math.sin(Math.PI + R.p * Math.PI) * 4), PAPER);
      g.rect(72, 72, 16, 12, PAPER); g.frame(72, 72, 16, 12, INK);
      if (R.score >= 4) { g.circle(78, 76, 2, DARK, true); g.circle(82, 76, 2, DARK, true); g.pixel(80, 79, DARK); }
    },
    out: [[["有点苦，加了两包糖。", "Bitter. Two sugars."]], [["还行，有点果酸。", "Not bad. A little fruity."]],
      [["拉出一个心。拍了照，没舍得喝。", "A heart on top. Photographed, not drunk."]]] });

  ML.light("cocktail", { kind: "fill", n: 3, band: [0.22, 0.34], move: true, rate: 0.5, floor: INK,
    tip: ["调一杯三层的，不能混。", "A three-layer drink. No mixing."],
    good: [["分开了", "Clean layer"]], bad: [["混了", "Mixed"]],
    art: function (g, R) {
      g.clear(INK); g.rect(0, 100, 160, 44, DARK);
      g.rect(50, 40, 40, 60, DARK); g.frame(49, 39, 42, 62, MID);
      var y = 100;
      (R.marks || []).forEach(function (m, i) { g.rect(50, y - 18, 40, 18, m ? [PAPER, MID, PAPER][i] : MID); if (!m) g.dither(50, y - 18, 40, 18, DARK, 2); y -= 18; });
      if (R.wait <= 0) g.rect(50, Math.round(y - R.v * 18), 40, Math.round(R.v * 18), MID);
    },
    out: [[["混成一杯浑的。照样喝。", "All mixed: murky. You drink it anyway."]], [["两层分开了，第三层混了。", "Two layers held, the third mixed."]],
      [["三层分明。可惜没人看。", "Three clean layers. Nobody saw."]]] });

  ML.light("earbuds", { kind: "pick", floor: DARK,
    tip: ["网上看到 9.9 包邮的耳机。", "Earbuds online: 9.90, free post."],
    qs: [
      [["三副耳机，哪个音质好？", "Three pairs. Which sounds best?"], [["9.9 包邮", "9.90, free post"], ["19.9 Pro", "19.90 Pro"], ["99 旗舰", "99 flagship"]], -1, ["拆开一看，三副是一样的。", "Unboxed: all three are the same."]],
      [["评论说：低音很足。", "A review: deep bass."], [["信", "Believe it"], ["不信", "Don't"], ["再买一副", "Buy another"]], 2, ["又买了一副。抽屉里第六副。", "Another pair. The sixth in the drawer."]],
      [["左耳没声了。", "The left one went quiet."], [["修", "Fix it"], ["扔了", "Bin it"], ["只用右耳", "Right ear only"]], 2, ["右耳也挺好。", "The right ear is fine."]],
      [["戴上听什么？", "What to listen to?"], [["老歌", "Old songs"], ["相声", "Comedy"], ["什么都不放", "Nothing"]], -1, ["戴着就清净了，放什么都行。", "On, it's quiet. Anything will do."]],
      [["家里人问：多少钱买的？", "Family: how much were they?"], [["九块九", "Nine-ninety"], ["几百", "A few hundred"], ["别问", "Don't ask"]], 0, ["九块九。大家都要了链接。", "Nine-ninety. Everyone wants the link."]]],
    art: function (g) {
      room(g, MID, 100);
      g.rect(46, 50, 68, 36, PAPER); g.frame(46, 50, 68, 36, INK);
      [62, 80, 98].forEach(function (x) { g.circle(x, 64, 5, INK, true); g.circle(x, 64, 2, MID, true); g.rect(x - 1, 68, 2, 10, INK); });
    },
    out: [[["音质一般，毕竟九块九。", "So-so. They were cheap."]], [["听着还行。抽屉又多一副。", "Fine. One more in the drawer."]],
      [["九块九的，听出了九百九的感觉。", "Cheap ones that sound dear. To you."]]] });

  ML.light("charger", { kind: "pick", floor: DARK,
    tip: ["抽屉里一堆充电头和线。", "A drawer of chargers and cables."],
    qs: [
      [["笔记本该插哪个？", "Which one for the laptop?"], [["5W 小方块", "5 W cube"], ["20W", "20 W"], ["65W", "65 W"]], 2, ["65W，充上了。", "65 W. Charging."]],
      [["手表该插哪个？", "Which one for the watch?"], [["65W", "65 W"], ["它自己那根", "Its own puck"], ["随便哪个", "Any"]], 1, ["手表只认自己那根线。", "The watch takes only its own puck."]],
      [["抽屉里有几个充电头？", "How many chargers in the drawer?"], [["三个", "Three"], ["七个", "Seven"], ["数不清", "Too many"]], 2, ["数不清。有一个不知道是谁的。", "Too many. One is nobody's you know."]],
      [["这根线是哪个口？", "Which plug is this cable?"], [["Type-C", "USB-C"], ["Micro", "Micro-USB"], ["不知道，插插看", "Dunno, try"]], 2, ["插了三次才插对。", "Third try, it goes in."]],
      [["新手机不送充电头了。", "The new phone has no charger."], [["买个新的", "Buy one"], ["用抽屉里的", "Use one from the drawer"], ["问表弟借", "Borrow your cousin's"]], 1, ["抽屉里有，还有富余。", "The drawer has plenty."]],
      [["出门带哪个？", "Which for a trip?"], [["每样一个", "One of each"], ["一个氮化镓", "One GaN brick"], ["不带", "None"]], 1, ["一个氮化镓，全都能充。", "One GaN brick charges the lot."]]],
    art: function (g) {
      room(g, MID, 100);
      g.rect(20, 56, 120, 34, DARK); g.frame(20, 56, 120, 34, INK);
      for (var i = 0; i < 7; i++) { var x = 28 + i * 15; g.rect(x, 64 + (i % 2) * 8, 10, 10, i % 3 ? PAPER : MID); g.frame(x, 64 + (i % 2) * 8, 10, 10, INK); g.line(x + 5, 74 + (i % 2) * 8, x + 8, 86, INK); }
    },
    out: [[["插错了一个，手机一晚上没充上。", "Wrong plug: the phone never charged overnight."]], [["大多插对了。", "Mostly right."]],
      [["每样都配上了，抽屉也理了。", "All matched, and the drawer tidied."]]] });

})();
