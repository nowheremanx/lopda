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
      goalDone: "今天的课学完了", goalNext: "下一课：{t}", locked: "先学完第 {t} 课",
      codeTitle: "伪代码", sumTitle: "小结",
      helpTitle: "说明", week: ["日", "一", "二", "三", "四", "五", "六"],
      note: "{d}/{n} 课",
      tapNode: "点一个节点作答", tapBucket: "点一个桶作答", links: "改箭头", coins: "硬币"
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
      goalDone: "Today's lesson is done", goalNext: "Next: {t}", locked: "Finish lesson {t} first",
      codeTitle: "Pseudocode", sumTitle: "Recap",
      helpTitle: "Help", week: ["S", "M", "T", "W", "T", "F", "S"],
      note: "{d}/{n} lessons",
      tapNode: "Tap a node", tapBucket: "Tap a bucket", links: "Arrows", coins: "Coins"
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

    "race.n": ["n = {n} 时，各要多少步", "Steps needed when n = {n}"],

    "ll.start": ["链表：每个节点记着下一个在哪。共 {n} 个。", "A linked list: each node points to the next. {n} nodes."],
    "ll.head": ["从头开始：{a}。", "Start at the head: {a}."],
    "ll.walk": ["顺着箭头走到 {a}。", "Follow the arrow to {a}."],
    "ll.new": ["新节点 {x} 要接在 {a} 后面。", "New node {x} goes after {a}."],
    "ll.qins": ["新节点 {x} 的箭头该指向谁？点它。", "Where should {x}'s arrow point? Tap that node."],
    "ll.ans": ["{a} 那个节点", "the node {a}"],
    "ll.link1": ["先让 {x} 指向 {b}。", "First, {x} points to {b}."],
    "ll.link2": ["再让 {a} 改指 {x}。只改了两个箭头。", "Then {a} points to {x}. Only two arrows changed."],
    "ll.tidy": ["{x} 接上了，别的节点一个都没挪。", "{x} is in, and no other node moved."],
    "ll.del": ["要删掉 {x}：它前面是 {a}。", "Delete {x}: the node before it is {a}."],
    "ll.qdel": ["删掉 {x}，谁的箭头要改？点它。", "To delete {x}, whose arrow changes? Tap it."],
    "ll.skip": ["{a} 改指 {b}，跳过 {x}。", "{a} now points to {b}, skipping {x}."],
    "ll.gone": ["没有箭头指向 {x} 了，它就删掉了。", "Nothing points to {x} now: it is gone."],
    "ll.done": ["改了 {m} 个箭头，没挪过一个节点。", "{m} arrows changed, and not one node moved."],

    "st.start": ["{n} 个括号配得上吗？用栈来查。", "{n} brackets: do they match? A stack will tell."],
    "st.open": ["{c} 是左括号。", "{c} opens."],
    "st.push": ["{c} 压到栈顶，等它的右括号。", "Push {c} on top; it waits for its partner."],
    "st.close": ["{c} 是右括号，栈顶是 {t}。", "{c} closes. The top is {t}."],
    "st.closeE": ["{c} 是右括号，可栈是空的。", "{c} closes, but the stack is empty."],
    "st.q": ["{c} 和栈顶的 {t} 配得上吗？", "Does {c} match {t} on top?"],
    "st.qE": ["栈是空的，{c} 有搭档吗？", "The stack is empty. Does {c} have a partner?"],
    "st.pair": ["{t} 配 {c}，正好一对。", "{t} and {c} make a pair."],
    "st.pop": ["这一对从栈顶拿走。", "The pair comes off the top."],
    "st.bad": ["{t} 配不上 {c}：括号写错了！", "{t} does not match {c}: the brackets are wrong!"],
    "st.badE": ["{c} 没有搭档：括号写错了！", "{c} has no partner: the brackets are wrong!"],
    "st.left": ["读完了，栈里还剩 {n} 个：不对！", "All read, but {n} still wait: wrong!"],
    "st.ok": ["读完了，栈也空了：全都配上了！", "All read and the stack is empty: they all match!"],

    "q.start": ["{n} 个格子围成一圈，像柜台前排队。", "{n} boxes in a ring, like a line at a counter."],
    "q.come": ["{x} 来排队。", "{x} joins the line."],
    "q.qin": ["{x} 来排队，排在哪一格？点它。", "{x} joins. Which box? Tap it."],
    "q.box": ["第 {k} 格", "box {k}"],
    "q.in": ["{x} 排在队尾，第 {k} 格。", "{x} waits at the back, box {k}."],
    "q.who": ["柜台空了，下一个是谁？", "The counter is free. Who is next?"],
    "q.qout": ["下一个轮到谁？点他。", "Who is served next? Tap them."],
    "q.serve": ["{x} 来得最早，先办。", "{x} came first, so {x} goes first."],
    "q.left": ["{x} 办完走了，队头往后一格。", "{x} leaves; the front moves on one box."],
    "q.done": ["谁也没挪过：只有 in 和 out 在转圈。", "Nobody moved: only in and out went round."],

    "h.start": ["{n} 个数放进 10 个桶：看个位数。", "{n} numbers into 10 buckets, by the last digit."],
    "h.take": ["{x} 的个位是几，就进几号桶。", "{x} goes to the bucket of its last digit."],
    "h.q": ["{x} 进几号桶？点它。", "Which bucket does {x} go to? Tap it."],
    "h.ans": ["{b} 号桶", "bucket {b}"],
    "h.put": ["{x} 进 {b} 号桶。", "{x} goes into bucket {b}."],
    "h.chain": ["{b} 号桶有数了，{x} 挂在后面：冲突。", "Bucket {b} is taken: {x} hangs below. A collision."],
    "h.find": ["找 {x}：看个位，直接去那个桶。", "Find {x}: its last digit names the bucket."],
    "h.empty": ["{b} 号桶是空的：没有 {x}。", "Bucket {b} is empty: no {x}."],
    "h.cmp": ["{a} 不是 {x}，看下一个。", "{a} is not {x}. Next."],
    "h.found": ["找到 {x}，只看了 {n} 个。", "Found {x} after just {n} looks."],
    "h.none": ["{b} 号桶看完了，没有 {x}。", "Bucket {b} is done: no {x}."],
    "h.done": ["数再多，找一个也只看一个桶。", "However many numbers, a search looks in one bucket."],

    "tr.start": ["{o}遍历：每个节点走一次。", "{o}: visit every node once."],
    "tr.q": ["下一个记下的是哪个？点它。", "Which node is written down next? Tap it."],
    "tr.ans": ["{a} 那个节点", "the node {a}"],
    "tr.first": ["第一个记下 {a}。", "{a} is written down first."],
    "tr.visit": ["记下 {a}，这是第 {n} 个。", "Write down {a}: number {n}."],
    "tr.done": ["{o}遍历完了，{n} 个节点各记一次。", "{o} done: each of the {n} nodes once."],

    "bst.start": ["二叉搜索树：左边小，右边大。放 {n} 个数。", "A search tree: smaller left, bigger right. {n} numbers."],
    "bst.root": ["{x} 是第一个，当树根。", "{x} comes first: it is the root."],
    "bst.take": ["放 {x}：从树根开始比。", "Place {x}: start at the root."],
    "bst.cmp": ["{x} 和 {a} 比。", "Compare {x} with {a}."],
    "bst.q": ["{x} 往 {a} 的哪边走？", "Does {x} go left or right of {a}?"],
    "bst.left": ["{x} 比 {a} 小，往左。", "{x} is smaller than {a}: go left."],
    "bst.right": ["{x} 比 {a} 大，往右。", "{x} is bigger than {a}: go right."],
    "bst.put": ["这里是空的：{x} 放在这儿。", "This place is free: {x} goes here."],
    "bst.find": ["找 {x}：也从树根往下走。", "Find {x}: again from the root down."],
    "bst.found": ["找到 {x}，比了 {n} 次。", "Found {x} after {n} compares."],
    "bst.none": ["走到头了：没有 {x}，比了 {n} 次。", "A dead end: no {x}, after {n} compares."],

    "hp.start": ["堆：爸爸总比孩子小，最小的在顶上。", "A heap: every parent is smaller than its children."],
    "hp.add": ["{x} 先放进最后一个空位。", "{x} goes into the last free place."],
    "hp.cmp": ["{a} 和它的爸爸 {p} 比。", "Compare {a} with its parent {p}."],
    "hp.q": ["{a} 要和爸爸 {p} 交换吗？", "Swap {a} with its parent {p}?"],
    "hp.up": ["{a} 比 {p} 小，往上换。", "{a} is smaller than {p}: swap up."],
    "hp.top": ["{a} 换到了堆顶。", "{a} has reached the top."],
    "hp.stay": ["{a} 不比 {p} 小，停下。", "{a} is not smaller than {p}: it stays."],
    "hp.min": ["最小的 {a} 就在顶上。", "The smallest, {a}, is on top."],
    "hp.out": ["把 {a} 拿出来。", "Take {a} out."],
    "hp.last": ["最后一个 {a} 补到顶上。", "The last one, {a}, fills the top."],
    "hp.down": ["{a} 和孩子里谁最小？", "Which is smallest: {a} or a child?"],
    "hp.q2": ["{a} 和它的孩子，谁最小？点它。", "{a} and its children: which is smallest? Tap it."],
    "hp.sink": ["{b} 更小，{a} 往下换。", "{b} is smaller: {a} sinks."],
    "hp.ok": ["{a} 最小，停下：又是一个堆了。", "{a} is smallest and stays: a heap again."],
    "hp.done": ["拿出来的 {n} 个从小到大：这就是堆排序。", "The {n} taken out are in order: that is heap sort."],

    "g.start": ["{n} 个地方，{m} 条路。", "{n} places, {m} roads."],
    "g.node": ["从 {x} 能直接走到哪？", "Where can you go straight from {x}?"],
    "g.q": ["点一个和 {x} 直接相连的地方。", "Tap a place joined to {x} by a road."],
    "g.any": ["{l} 中的任何一个", "any of {l}"],
    "g.one": ["{x}", "{x}"],
    "g.adj": ["{x} 的邻居：{l}，记在 {x} 的名单上。", "{x}'s neighbours: {l}. They go on {x}'s list."],
    "g.done": ["每个地方一张邻居名单，整张图就存下了。", "One list of neighbours per place stores the whole map."],

    "bfs.start": ["从 {x} 出发，一圈一圈往外走。", "Start at {x} and spread out ring by ring."],
    "bfs.q": ["下一个去哪？点它。", "Where next? Tap it."],
    "bfs.visit": ["走到 {x}，这是第 {n} 个。", "Visit {x}: number {n}."],
    "bfs.add": ["{y} 是 {x} 的新邻居，排到队尾。", "{y} is new next to {x}: it joins the queue."],
    "bfs.done": ["广度优先的顺序：{l}。", "Breadth first: {l}."],
    "dfs.start": ["从 {x} 出发，一条路走到底。", "Start at {x} and go as deep as you can."],
    "dfs.q": ["下一步走到哪？点它。", "Where next? Tap it."],
    "dfs.go": ["从 {x} 走到 {y}：字母小的先走。", "From {x} on to {y}: the lowest letter first."],
    "dfs.back": ["{x} 没有新路了，退回 {y}。", "No new road from {x}: back to {y}."],
    "dfs.done": ["深度优先的顺序：{l}。", "Depth first: {l}."],

    "dj.start": ["从 {x} 出发，路上的数是路程。", "From {x}; the numbers on the roads are distances."],
    "dj.q": ["还没定下的地方里，哪个最近？点它。", "Of the places not settled, which is closest? Tap it."],
    "dj.pick": ["{x} 最近，路程 {d}，定下来。", "{x} is closest, {d} away: settle it."],
    "dj.up": ["经 {x} 到 {y} 只要 {d}，更近，改成 {d}。", "Via {x}, {y} is {d} away: closer, so {d}."],
    "dj.keep": ["经 {x} 到 {y} 要 {d}，不比 {o} 近。", "Via {x}, {y} is {d}: no better than {o}."],
    "dj.done": ["每个地方的最短路程都找到了。", "Every place now has its shortest distance."],

    "tp.start": ["穿衣服：箭头从先穿的指向后穿的。", "Getting dressed: arrows point to what goes on later."],
    "tp.look": ["现在能穿{x}吗？", "Can the {x} go on now?"],
    "tp.q": ["{x}现在能穿吗？", "Can the {x} go on now?"],
    "tp.wait": ["还不行，{y}还没穿。", "Not yet: the {y} must go on first."],
    "tp.ready": ["能：它要等的都穿好了。", "Yes: everything it needs is on."],
    "tp.put": ["穿上{x}，这是第 {n} 件。", "On goes the {x}: number {n}."],
    "tp.done": ["一个能行的顺序：{l}。", "One order that works: {l}."],

    "rc.first": ["算 f({k})：得先算 f({j})。", "Work out f({k}): first we need f({j})."],
    "rc.call": ["f({k}) 又得先算 f({j})，压到栈顶。", "f({k}) needs f({j}) first: on top it goes."],
    "rc.base0": ["f(1) 不用再往下算。", "f(1) needs nothing more."],
    "rc.base": ["f(1) = 1，直接返回。", "f(1) = 1: it returns at once."],
    "rc.q": ["f({j}) = {r}，那 f({k}) = {k} × {r} 等于几？", "f({j}) = {r}. So f({k}) = {k} × {r} is?"],
    "rc.back": ["f({k}) = {k} × {r} = {v}，交回给下面。", "f({k}) = {k} × {r} = {v}, back to the caller."],
    "rc.done": ["栈空了：f({n}) = {v}。", "The stack is empty: f({n}) = {v}."],

    "gr.start": ["要凑 {x}，硬币越少越好。", "Make {x} with as few coins as you can."],
    "gr.q": ["还差 {r}，下一枚拿哪个？点它。", "{r} to go. Which coin next? Tap it."],
    "gr.ans": ["{c} 那枚", "the {c}"],
    "gr.take": ["拿 {c}，还差 {r}。", "Take {c}; {r} to go."],
    "gr.done": ["凑齐 {x}，用了 {n} 枚：每次都拿最大的。", "{x} made with {n} coins, the biggest each time."],

    "dp.start": ["{n} 级台阶，一次走 1 级或 2 级，几种走法？", "{n} stairs, 1 or 2 at a time: how many ways?"],
    "dp.zero": ["站在地上，第 0 级：1 种。", "Standing at the bottom, step 0: 1 way."],
    "dp.one": ["到第 1 级：只有 1 种。", "To step 1: just 1 way."],
    "dp.look": ["到第 {i} 级：从第 {j} 级或第 {k} 级上来。", "To step {i}: from step {j} or step {k}."],
    "dp.q": ["第 {i} 格该填几？", "What goes in box {i}?"],
    "dp.fill": ["{a} + {b} = {s}，填进去。", "{a} + {b} = {s}: write it in."],
    "dp.done": ["第 {n} 级有 {s} 种。每格只算了一次。", "Step {n}: {s} ways. Each box was worked out once."],

    "qn.start": ["{n} 个皇后放进 {n}×{n} 的棋盘，谁也不能吃谁。", "{n} queens on a {n}x{n} board, none attacking another."],
    "qn.try": ["第 {r} 行，试第 {c} 格。", "Row {r}: try square {c}."],
    "qn.q": ["第 {r} 行第 {c} 格安全吗？", "Is row {r}, square {c} safe?"],
    "qn.hit": ["会被吃：同一列或斜线上有皇后。", "Attacked: a queen shares its column or diagonal."],
    "qn.put": ["安全，放下皇后，去下一行。", "Safe: place a queen, on to the next row."],
    "qn.back": ["这一行哪格都不行：退回第 {r} 行，换下一格。", "No square works here: back to row {r}, move that queen on."],
    "qn.none": ["无解。", "No solution."],
    "qn.done": ["{n} 个皇后都放好了！走不通就退回：这就是回溯。", "All {n} queens placed! Step back at a dead end: that is backtracking."]
  };

  var OPT = {
    yes: ["大", "Bigger"], no: ["不大", "Not bigger"],
    swap: ["交换", "Swap"], keep: ["不换", "Keep"],
    left: ["左边", "Left"], right: ["右边", "Right"],
    small: ["比它小", "Smaller"], big: ["不比它小", "Not smaller"],
    match: ["配得上", "Match"], nomatch: ["配不上", "No match"],
    can: ["能穿", "Yes"], cannot: ["还不能", "Not yet"],
    safe: ["安全", "Safe"], unsafe: ["会被吃", "Attacked"]
  };

  /* names a frame passes as "@name": the three orders, the clothes */
  var NAMES = {
    pre: ["前序", "Pre-order"], "in": ["中序", "In-order"], post: ["后序", "Post-order"],
    shirt: ["衬衫", "shirt"], socks: ["袜子", "socks"], hat: ["帽子", "hat"], pants: ["裤子", "trousers"],
    coat: ["外套", "coat"], shoes: ["鞋", "shoes"]
  };

  function fill(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined ? String(vars[k]) : m; });
  }
  function name(v, lang) {
    var e = typeof v === "string" && v.charAt(0) === "@" ? NAMES[v.slice(1)] : null;
    return e ? e[lang === "en" ? 1 : 0] : v;
  }
  /* a var may be a name ("@shirt") or a list of them, joined the way each language lists things */
  function say(key, vars, lang) {
    var e = SAY[key], v = {};
    if (!e) return key;
    for (var k in vars) {
      var x = vars[k];
      v[k] = Object.prototype.toString.call(x) === "[object Array]" ? x.map(function (y) { return name(y, lang); }).join(lang === "en" ? ", " : "、") : name(x, lang);
    }
    return fill(e[lang === "en" ? 1 : 0], v);
  }
  function opt(key, lang) { var e = OPT[key]; return e ? e[lang === "en" ? 1 : 0] : key; }

  return { UI: UI, SAY: SAY, OPT: OPT, NAMES: NAMES, fill: fill, say: say, opt: opt, name: name };
})();
