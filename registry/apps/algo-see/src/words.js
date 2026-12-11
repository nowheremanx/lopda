/* Every word the app shows, in Chinese and English: the screens' own words (UI), the captions a running algorithm
   speaks at each step (SAY, keyed by src/algos.js's frame.say[0]), and the labels of the two-way answers (OPT).
   {name} is filled from the frame's vars. */
var WORDS = (function () {
  "use strict";
  var UI = {
    zh: {
      title: "算法看得见", start: "开始学习", finish: "完成", resume: "继续学习", next: "继续", check: "检查",
      quitQ: "先离开？", quitSub: "下次从这一步接着学。", stay: "留下", quit: "离开",
      pathFoot: "已学 {d}/{n} 课", stepCard: "看", stepPlay: "动画", stepTry: "你来试", stepQuiz: "想一想",
      stepCode: "伪代码", stepSum: "小结",
      play: "播放", pause: "暂停", again: "重来", newData: "换数", stepOne: "一步",
      tapHint: "点一格作答", right: "对！", wrong: "不对", answerIs: "答案：{a}",
      score: "答对 {r}/{n}", tryStart: "开始", tryAgain: "再来一组",
      cmp: "比较", swaps: "交换", moves: "移动", looks: "查看",
      doneTitle: "学完了！", doneRight: "答对", doneSteps: "步骤", doneLessons: "已学",
      goalDone: "今天的课学完了", goalNext: "下一课：{t}",
      codeTitle: "伪代码", sumTitle: "小结",
      helpTitle: "说明", week: ["日", "一", "二", "三", "四", "五", "六"],
      note: "{d}/{n} 课"
    },
    en: {
      title: "Seeing Algorithms", start: "Start", finish: "Finish", resume: "Continue", next: "Next", check: "Check",
      quitQ: "Leave now?", quitSub: "You will start here next time.", stay: "Stay", quit: "Leave",
      pathFoot: "{d}/{n} lessons", stepCard: "Look", stepPlay: "Watch", stepTry: "Try", stepQuiz: "Think",
      stepCode: "Code", stepSum: "Recap",
      play: "Play", pause: "Pause", again: "Replay", newData: "New", stepOne: "Step",
      tapHint: "Tap a box", right: "Right!", wrong: "Not quite", answerIs: "Answer: {a}",
      score: "{r}/{n} right", tryStart: "Start", tryAgain: "Again",
      cmp: "Compares", swaps: "Swaps", moves: "Moves", looks: "Looks",
      doneTitle: "Lesson done!", doneRight: "Right", doneSteps: "Steps", doneLessons: "Lessons",
      goalDone: "Today's lesson is done", goalNext: "Next: {t}",
      codeTitle: "Pseudocode", sumTitle: "Recap",
      helpTitle: "Help", week: ["S", "M", "T", "W", "T", "F", "S"],
      note: "{d}/{n} lessons"
    }
  };

  var SAY = {
    "fm.start": ["先记住第一个数 {a}。", "Remember the first number, {a}."],
    "fm.cmp": ["{a} 比记住的 {b} 大吗？", "Is {a} bigger than {b}, the one we hold?"],
    "fm.q": ["{a} 比记住的 {b} 大吗？", "Is {a} bigger than {b}, the one we hold?"],
    "fm.new": ["大！改记 {a}。", "Bigger! Now hold {a}."],
    "fm.keep": ["不大，还记着 {b}。", "Not bigger. Keep {b}."],
    "fm.done": ["看完了：最大的是 {a}，比了 {n} 次。", "Done: the largest is {a}, after {n} comparisons."],

    "arr.start": ["{n} 个格子，编号从 0 到 {last}。", "{n} boxes, numbered 0 to {last}."],
    "arr.q": ["a[{k}] 是哪一格？点它。", "Which box is a[{k}]? Tap it."],
    "arr.at": ["a[{k}] 是 {a}：直接跳过去，一步就到。", "a[{k}] is {a}: jump straight there, one step."],
    "ins0.start": ["要把 {x} 插进第 {p} 格。", "Insert {x} at box {p}."],
    "ins0.shift": ["{a} 往右挪一格。", "{a} moves one box right."],
    "ins0.put": ["第 {p} 格空出来了，放进 {x}。", "Box {p} is free: in goes {x}."],
    "ins0.cost": ["插一个数，挪了 {m} 个。", "One insert cost {m} moves."],

    "lin.start": ["要找 {x}：从头一个个看。", "Find {x}: look from the start, one by one."],
    "lin.cmp": ["第 {i} 格是 {a}，是 {x} 吗？", "Box {i} holds {a}. Is it {x}?"],
    "lin.found": ["找到了！在第 {i} 格，看了 {n} 次。", "Found it in box {i}, after {n} looks."],
    "lin.none": ["看完了也没有 {x}，看了 {n} 次。", "No {x} anywhere, after {n} looks."],

    "bs.start": ["数已经排好序了。要找 {x}。", "The numbers are sorted. Find {x}."],
    "bs.range": ["还剩第 {lo} 到 {hi} 格，看中间那格。", "Boxes {lo} to {hi} are left: look in the middle."],
    "bs.q": ["还剩 {lo} 到 {hi} 格，下一个看哪格？", "Boxes {lo} to {hi} are left. Which one next?"],
    "bs.mid": ["中间是 {m}，要找 {x}。", "The middle holds {m}. We want {x}."],
    "bs.q2": ["{x} 在 {m} 的左边还是右边？", "Is {x} to the left or right of {m}?"],
    "bs.right": ["{m} 比 {x} 小，左边一半全扔掉。", "{m} is less than {x}: drop the left half."],
    "bs.left": ["{m} 比 {x} 大，右边一半全扔掉。", "{m} is more than {x}: drop the right half."],
    "bs.found": ["找到 {x}！只看了 {n} 次。", "Found {x} in just {n} looks!"],
    "bs.none": ["没有 {x}，看了 {n} 次就知道。", "No {x}: {n} looks were enough to tell."],

    "bub.start": ["从左到右，相邻两个比一比。", "Left to right, compare each pair of neighbours."],
    "bub.cmp": ["比较 {a} 和 {b}。", "Compare {a} and {b}."],
    "bub.q": ["{a} 和 {b} 要交换吗？", "Swap {a} and {b}?"],
    "bub.swap": ["{a} 比 {b} 大，交换！", "{a} is bigger than {b}: swap!"],
    "bub.keep": ["{a} 不比 {b} 大，不动。", "{a} is not bigger than {b}: leave them."],
    "bub.pass": ["第 {p} 轮结束，{a} 浮到了右边。", "Pass {p} done: {a} has bubbled to the right."],
    "bub.early": ["第 {p} 轮一次都没换：已经排好了！", "No swaps in pass {p}: it is sorted!"],
    "bub.done": ["排好了！比较 {c} 次，交换 {m} 次。", "Sorted! {c} comparisons, {m} swaps."],

    "sel.start": ["每轮挑出最小的，放到前面。", "Each pass picks the smallest and puts it in front."],
    "sel.pass": ["第 {p} 轮：在框里找最小的。", "Pass {p}: find the smallest in the bracket."],
    "sel.q": ["框里最小的是哪个？点它。", "Which is the smallest in the bracket? Tap it."],
    "sel.first": ["先当 {a} 是最小的。", "Say {a} is the smallest for now."],
    "sel.cmp": ["{a} 比 {b} 小吗？", "Is {a} smaller than {b}?"],
    "sel.new": ["更小！最小的改成 {a}。", "Smaller! Now {a} is the smallest."],
    "sel.swap": ["把 {a} 换到第 {i} 格。", "Swap {a} into box {i}."],
    "sel.stay": ["{a} 已经在前面，不用动。", "{a} is already in front."],
    "sel.done": ["排好了！比较 {c} 次，交换 {m} 次。", "Sorted! {c} comparisons, {m} swaps."],

    "ins.start": ["像理牌：左边只有 {a} 一张，算排好了。", "Like a hand of cards: {a} alone on the left is sorted."],
    "ins.take": ["拿起 {k}，往左插。", "Pick up {k} and slide it left."],
    "ins.q": ["{k} 最后会停在哪一格？点它。", "Where will {k} stop? Tap that box."],
    "ins.cmp": ["{a} 比 {k} 大，{k} 要越过它。", "{a} is bigger, so {k} moves past it."],
    "ins.shift": ["{k} 越过了 {a}。", "{k} slides past {a}."],
    "ins.stop": ["{a} 不比 {k} 大，停在这里。", "{a} is not bigger: {k} stops here."],
    "ins.front": ["{k} 到了最前面。", "{k} reached the front."],
    "ins.done": ["排好了！比较 {c} 次，挪动 {m} 次。", "Sorted! {c} comparisons, {m} moves."],

    "ms.start": ["归并排序：先拆开，再合起来。", "Merge sort: split apart, then merge back."],
    "ms.split": ["拆成两半：{l} 个和 {r} 个。", "Split in two: {l} and {r}."],
    "ms.merge": ["合并两组排好的：{l} 个和 {r} 个。", "Merge two sorted groups: {l} and {r}."],
    "ms.cmp": ["两组的排头：{a} 和 {b}，小的先下去。", "The two fronts: {a} and {b}. The smaller goes down."],
    "ms.q": ["下一个放下去的是哪个？点它。", "Which one goes down next? Tap it."],
    "ms.take": ["{a} 放进下面一排。", "{a} goes to the row below."],
    "ms.rest": ["一组空了，另一组剩下的直接跟上。", "One group is empty: the rest follow as they are."],
    "ms.back": ["放回上面：这 {n} 个排好了。", "Back up: these {n} are sorted."],
    "ms.done": ["全部合并完！比较了 {c} 次。", "All merged! {c} comparisons."],

    "qs.start": ["快速排序：选一个基准，小的放左边。", "Quick sort: pick a pivot, smaller ones go left."],
    "qs.piv": ["基准是这段最后一个数 {p}。", "The pivot is the last number here, {p}."],
    "qs.cmp": ["{a} 比基准 {p} 小吗？", "Is {a} smaller than the pivot {p}?"],
    "qs.q": ["{a} 和基准 {p} 比，算哪边？", "{a} against the pivot {p}: which side?"],
    "qs.left": ["{a} 小，换到左边那堆。", "{a} is smaller: swap it into the left pile."],
    "qs.stay": ["{a} 小，正好已经在左边。", "{a} is smaller and already on the left."],
    "qs.right": ["{a} 不小，留在右边。", "{a} is not smaller: it stays on the right."],
    "qs.place": ["基准 {p} 归位：左边 {l} 个都比它小。", "Pivot {p} lands: the {l} to its left are all smaller."],
    "qs.one": ["{a} 只剩一个，自己就排好了。", "{a} is alone: sorted by itself."],
    "qs.done": ["排好了！比较 {c} 次，交换 {m} 次。", "Sorted! {c} comparisons, {m} swaps."],

    "race.n": ["n = {n} 时，各要多少步", "Steps needed when n = {n}"]
  };

  var OPT = {
    yes: ["大", "Bigger"], no: ["不大", "Not bigger"],
    swap: ["交换", "Swap"], keep: ["不换", "Keep"],
    left: ["左边", "Left"], right: ["右边", "Right"],
    small: ["比它小", "Smaller"], big: ["不比它小", "Not smaller"]
  };

  function fill(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined ? String(vars[k]) : m; });
  }
  function say(key, vars, lang) {
    var e = SAY[key];
    return e ? fill(e[lang === "en" ? 1 : 0], vars) : key;
  }
  function opt(key, lang) { var e = OPT[key]; return e ? e[lang === "en" ? 1 : 0] : key; }

  return { UI: UI, SAY: SAY, OPT: OPT, fill: fill, say: say, opt: opt };
})();
