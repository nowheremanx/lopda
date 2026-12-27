/* Units 3-7 of the course: lists, stacks and queues; hash tables; trees; graphs; ways of thinking. The steps are
   written as in src/lessons.js (read its comment first); the runs come from src/algos2.js and are drawn by
   src/viz2.js's modes. The words are our own; the order and the explanations follow the same two open textbooks. */
(function () {
  "use strict";
  COURSE.UNITS.push(
    { zh: "链表、栈与队列", en: "Lists, stacks, queues" },
    { zh: "哈希表", en: "Hash tables" },
    { zh: "树", en: "Trees" },
    { zh: "图", en: "Graphs" },
    { zh: "解题思路", en: "Ways of thinking" }
  );

  /* the fixed pictures the cards draw */
  var LIST = [3, 8, 12, 5, 9];
  var QUEUE = [{ t: "in", x: 4 }, { t: "in", x: 9 }, { t: "in", x: 2 }, { t: "in", x: 7 }, { t: "in", x: 5 }, { t: "in", x: 11 },
    { t: "out" }, { t: "out" }, { t: "out" }, { t: "out" }, { t: "in", x: 3 }, { t: "in", x: 8 }, { t: "in", x: 6 }];
  var HASH = [12, 47, 33, 85, 27, 60, 35];
  var TREE = [8, 3, 12, 1, 6, null, 15];
  var BST = [15, 8, 22, 4, 11, 19, 27];
  var HEAP = [9, 4, 14, 2, 11, 6, 17];
  var MAP = [[0, 1, 0], [1, 2, 0], [0, 3, 0], [1, 4, 0], [2, 4, 0], [3, 4, 0], [3, 5, 0], [4, 6, 0], [5, 6, 0]];
  var ROADS = [[0, 1, 4], [1, 2, 3], [0, 3, 1], [1, 3, 2], [1, 4, 5], [2, 4, 1], [3, 4, 6], [3, 5, 7], [0, 5, 9]];

  COURSE.LESSONS.push(
    /* ================= unit 3 ================= */
    { id: "list", unit: 3, zh: "链表", en: "Linked lists", steps: [
      { t: "card", pic: { algo: "list", vals: LIST, ops: [], mode: "list", at: 0 },
        zh: "链表的节点不用挨着放，每个节点记着下一个在哪：就是这些箭头。",
        en: "The nodes of a linked list need not sit side by side. Each one remembers where the next one is: these arrows." },
      { t: "card", pic: { algo: "list", vals: LIST, ops: [{ t: "ins", k: 1, x: 20 }], mode: "list", after: "ll.link2" },
        zh: "在中间插一个：新节点指向后一个，前一个改指新节点。只改两个箭头，谁也不用挪。",
        en: "To insert in the middle, the new node points to the next one and the one before points to it. Two arrows change; nothing moves." },
      { t: "play", zh: "在链表里插入、删掉几个节点。看每次改了哪几个箭头，节点有没有挪。", en: "A few nodes are inserted and deleted. Watch which arrows change, and whether any node moves.", algo: "list", mode: "list", c: ["links"] },
      { t: "try", algo: "list", mode: "list", ask: 3, count: 3,
        zh: "插入：新节点先指向后一个。删除：改前一个的箭头。", en: "Insert: the new node points on first. Delete: change the arrow of the one before." },
      { t: "quiz", zh: "按编号读第 k 个，数组和链表哪个快？", en: "Reading item number k: which is faster, an array or a linked list?",
        opts: [["数组", "The array"], ["链表", "The linked list"], ["一样快", "Both the same"]], ans: 0,
        why: ["链表只能从头顺着箭头数过去：O(n)。数组一步就到：O(1)。", "A list has to follow the arrows from the head: O(n). An array jumps there: O(1)."] },
      { t: "quiz", zh: "位置已经找到了，在链表中间插入，要挪几个节点？", en: "Once you are at the right place, how many nodes move to insert into a linked list?",
        opts: [["0 个", "None"], ["1 个", "One"], ["后面所有的", "All the ones after it"]], ans: 0,
        why: ["只改箭头，节点都待在原地。", "Only arrows change; every node stays where it is."] },
      { t: "code", lines: ["# insert x after p:", "x.next = p.next", "p.next = x", "", "# delete after p:", "p.next = p.next.next"] },
      { t: "sum", big: "O(1) / O(n)",
        zh: "找到位置后，插入和删除都是 O(1)；可按编号找第 k 个要从头走，O(n)。和数组正好相反。",
        en: "Once at the place, insert and delete are O(1); but finding item k means walking from the head, O(n). The opposite of an array." }
    ] },

    { id: "stack", unit: 3, zh: "栈", en: "Stacks", steps: [
      { t: "card", pic: { algo: "brackets", str: "([]{})", mode: "stack", after: "st.push", nth: 1 },
        zh: "栈像一摞盘子：只能动最上面那个。后放上去的，先拿下来。",
        en: "A stack is like a pile of plates: you can only touch the top one. The last one on is the first one off." },
      { t: "card", pic: { algo: "brackets", str: "([]{})", mode: "stack", after: "st.pair" },
        zh: "查括号配不配：左括号压进栈；右括号要和栈顶配成一对，配上了就一起拿走。",
        en: "To check brackets: push each opener. A closer must pair with the top; if it does, both come off." },
      { t: "play", zh: "用栈检查一串括号配不配：左括号压进栈，右括号和栈顶配成一对。", en: "Check brackets with a stack: openers go on top, and each closer must pair with the top.", algo: "brackets", mode: "stack", c: ["cmp"] },
      { t: "try", algo: "brackets", mode: "stack", ask: 4,
        zh: "( 配 )，[ 配 ]，{ 配 }。只看栈顶。", en: "( pairs with ), [ with ], { with }. Only the top counts." },
      { t: "quiz", zh: "用栈从左往右检查这串括号：([)]。四个括号能全部配成对吗？", en: "Check these brackets left to right with a stack: ([)]. Can all four be paired?",
        opts: [["不能", "No"], ["能", "Yes"]], ans: 0,
        why: ["读到 ) 时，栈顶是 [，配不成一对，检查到这里就失败了。", "When ) comes, [ is on top. They do not pair, so the check fails there."] },
      { t: "quiz", zh: "从栈里拿，先拿出来的是哪个？", en: "Which comes off a stack first?",
        opts: [["最后放进去的", "The last one put on"], ["最先放进去的", "The first one put on"], ["最小的", "The smallest"]], ans: 0,
        why: ["只能拿栈顶，栈顶就是最后放上去的。", "Only the top comes off, and the top is the last one put on."] },
      { t: "code", lines: ["for c in text:", "  if c opens: push(c)", "  else if empty or", "    top != pair of c:", "    return false", "  else: pop()", "return empty"] },
      { t: "sum", big: "LIFO",
        zh: "后进先出。放和拿都只碰栈顶，各 O(1)。撤销、浏览器的后退、函数调用，都靠栈。",
        en: "Last in, first out. Push and pop touch only the top: O(1) each. Undo, the browser's Back and function calls all use a stack." }
    ] },

    { id: "queue", unit: 3, zh: "队列", en: "Queues", steps: [
      { t: "card", pic: { algo: "queue", ops: QUEUE.slice(0, 6), mode: "boxes", at: "last" },
        zh: "队列像柜台前排队：新来的排在队尾（in），办事从队头（out）开始。先来先办。",
        en: "A queue is a line at a counter: newcomers join at the back (in), and service starts at the front (out). First come, first served." },
      { t: "card", pic: { algo: "queue", ops: QUEUE, mode: "boxes", at: "last" },
        zh: "人不挪，只有 out 和 in 往后走；走到最后一格，就绕回第 0 格。",
        en: "Nobody moves: only out and in step forward, and after the last box they wrap round to box 0." },
      { t: "play", zh: "有人来排队，有人办完走：看队头和队尾怎么在一圈格子里往前转。", en: "People join the line and leave once served: the front and back go round the ring.", algo: "queue", mode: "boxes", c: [] },
      { t: "try", algo: "queue", mode: "boxes", hide: true, ask: 6,
        zh: "这回不标 in 和 out 了：你记着谁先来。", en: "This time in and out are hidden: keep track of who came first." },
      { t: "quiz", zh: "用数组排队，每办完一个，后面的人都往前挪一格。办一个要挪几个？", en: "If everyone stepped forward in an array after each person is served, how many move each time?",
        opts: [["后面所有的", "Everyone behind"], ["1 个", "One"], ["0 个", "None"]], ans: 0,
        why: ["那就是 O(n)。所以队列让 out 往后走，人不动：O(1)。", "That is O(n). So a queue moves out instead and nobody steps: O(1)."] },
      { t: "code", lines: ["join(x):", "  a[back] = x", "  back = (back+1)%n", "serve():", "  x = a[front]", "  front = (front+1)%n", "  return x"] },
      { t: "sum", big: "FIFO",
        zh: "先进先出。进队和出队都是 O(1)。打印任务、消息、后面「图」单元的广度优先，都用队列。",
        en: "First in, first out. Join and serve are both O(1). Print jobs, messages and the breadth-first search ahead all use a queue." }
    ] },

    /* ================= unit 4 ================= */
    { id: "hash", unit: 4, zh: "哈希表", en: "Hash tables", steps: [
      { t: "card", pic: { algo: "hash", vals: HASH, finds: [], mode: "hash", at: 0 },
        zh: "哈希表：由数自己算出该放哪个桶。这里的算法最简单：看个位数。",
        en: "A hash table works out from each number which bucket it goes in. Ours is the simplest rule: the last digit." },
      { t: "card", pic: { algo: "hash", vals: HASH, finds: [], mode: "hash", after: "h.chain" },
        zh: "两个数个位一样，就进同一个桶：这叫冲突。它们挂成一串。",
        en: "Two numbers with the same last digit share a bucket: a collision. They hang in a chain." },
      { t: "play", zh: "先把几个数按个位放进 10 个桶，再找几个数：每次只看一个桶。", en: "Numbers go into 10 buckets by their last digit, then a few are looked up, one bucket each.", algo: "hash", mode: "hash", c: ["looks"] },
      { t: "try", algo: "hash", mode: "hash", ask: 6,
        zh: "个位是几，就是几号桶。", en: "The last digit is the bucket number." },
      { t: "card", pic: { algo: "hash", vals: HASH, finds: [27], mode: "hash", after: "h.found" },
        zh: "查找不用一个个看：算一下就知道去哪个桶，只看那一串。",
        en: "A search does not look at every number: one sum names the bucket, and only its chain is checked." },
      { t: "quiz", zh: "桶够多、数分得匀，查一个数大约看几个？", en: "With enough buckets and numbers spread evenly, about how many looks does a search take?",
        opts: [["一两个", "One or two"], ["一半", "Half of them"], ["全部", "All of them"]], ans: 0,
        why: ["每个桶平均一两个数：O(1)。", "Each bucket holds one or two on average: O(1)."] },
      { t: "quiz", zh: "如果所有数的个位都是 7，查一个数要看几个？", en: "If every number ends in 7, how many looks does a search take?",
        opts: [["全挤在 7 号桶，最坏要看全部：O(n)", "All are in bucket 7, so up to all of them: O(n)"], ["还是一两个：O(1)", "Still one or two: O(1)"]], ans: 0,
        why: ["所以好的哈希函数要把数分散开。", "That is why a good hash function spreads the numbers out."] },
      { t: "code", lines: ["put(x):", "  b = x % 10", "  bucket[b].add(x)", "", "find(x):", "  b = x % 10", "  look in bucket[b]"] },
      { t: "sum", big: "O(1)",
        zh: "平均 O(1)：算出桶号，直接去拿。字典、集合、缓存常常就是哈希表。冲突太多就会变慢。",
        en: "O(1) on average: work out the bucket and go straight there. Dictionaries, sets and caches are often hash tables. Too many collisions slow them down." }
    ] },

    /* ================= unit 5 ================= */
    { id: "traverse", unit: 5, zh: "二叉树的遍历", en: "Walking a tree", steps: [
      { t: "card", pic: { algo: "traverse", vals: TREE, order: "pre", mode: "tree", at: 0 },
        zh: "二叉树像倒过来的家谱：最上面是根，每个节点最多两个孩子，没有孩子的叫叶子。",
        en: "A binary tree is a family tree upside down: the root on top, each node with at most two children, and the ones without children are leaves." },
      { t: "card", pic: { algo: "traverse", vals: TREE, order: "pre", mode: "tree", at: "last" },
        zh: "前序遍历：先记下自己，再走左边，再走右边。",
        en: "Pre-order: write yourself down first, then walk the left side, then the right." },
      { t: "play", zh: "前序遍历这棵树：先记下自己，再走左边，再走右边。每个节点记一次。", en: "Walk this tree in pre-order: write the node down, then go left, then right. Each node once.", algo: "traverse", order: "pre", mode: "tree", c: [] },
      { t: "card", pic: { algo: "traverse", vals: TREE, order: "in", mode: "tree", at: "last" },
        zh: "中序：先左边，再自己，再右边。后序：先左右两边，最后才是自己。",
        en: "In-order: left side, then yourself, then right. Post-order: both sides first, yourself last." },
      { t: "try", algo: "traverse", order: "in", mode: "tree", ask: 5,
        zh: "中序：左边走完才轮到自己。", en: "In-order: a node waits until its left side is done." },
      { t: "quiz", zh: "后序遍历，最后记下的是哪个？", en: "In post-order, which node is written down last?",
        opts: [["根", "The root"], ["最左边的叶子", "The leftmost leaf"], ["最右边的叶子", "The rightmost leaf"]], ans: 0,
        why: ["后序先走完两边，自己最后；根是所有节点的“自己”。", "Post-order finishes both sides before itself, and the root is last of all."] },
      { t: "code", lines: ["visit(t):  # pre-order", "  if t is empty:", "    return", "  write(t.value)", "  visit(t.left)", "  visit(t.right)"] },
      { t: "sum", big: "O(n)",
        zh: "每个节点走一次。三种遍历只差在：什么时候记下自己。",
        en: "Each node is visited once. The three orders differ only in when a node writes itself down." }
    ] },

    { id: "bst", unit: 5, zh: "二叉搜索树", en: "Binary search trees", steps: [
      { t: "card", pic: { algo: "bst", vals: BST, finds: [], mode: "tree", at: "last" },
        zh: "二叉搜索树：每个节点左边的都比它小，右边的都比它大。",
        en: "In a binary search tree, everything left of a node is smaller and everything right of it is bigger." },
      { t: "card", pic: { algo: "bst", vals: BST.concat([13]), finds: [], mode: "tree", after: "bst.right", nth: 6 },
        zh: "放新数：从根往下走，小就往左，大就往右，走到空处就放下。",
        en: "To add a number, go down from the root: left if smaller, right if bigger, until there is a free place." },
      { t: "play", zh: "把几个数一个个放进二叉搜索树：小的往左，大的往右。再在树里找数。", en: "Numbers go into a search tree one by one, smaller left and bigger right. Then a few are looked up.", algo: "bst", mode: "tree", c: ["cmp"] },
      { t: "try", algo: "bst", mode: "tree", ask: 6,
        zh: "比它小往左，比它大往右。", en: "Smaller goes left, bigger goes right." },
      { t: "quiz", zh: "在二叉搜索树里找数，每和一个节点比一次，就可以不再看哪些？", en: "Searching a search tree, each compare with a node lets you skip what?",
        opts: [["另一边的整棵子树", "The whole subtree on the other side"], ["只有这一个节点", "Only that one node"], ["什么都不能跳过", "Nothing"]], ans: 0,
        why: ["和二分查找一样：比一次，另一边全不用看。", "Like binary search: one compare and the other side is out."] },
      { t: "quiz", zh: "按 1、2、3、4、5 的顺序放进去，树会长成什么样？", en: "Put in 1, 2, 3, 4, 5 in that order. What does the tree look like?",
        opts: [["一条往右的长线", "One long line to the right"], ["左右很平衡", "Nicely balanced"]], ans: 0,
        why: ["每个都比前一个大，一直往右。这时找数就退成了 O(n)。", "Each is bigger than the last, so it always goes right. Searching it is O(n)."] },
      { t: "code", lines: ["t = root", "while t is not empty:", "  if x == t.value:", "    return t", "  if x < t.value:", "    t = t.left", "  else: t = t.right", "return none"] },
      { t: "sum", big: "O(log n)",
        zh: "树长得平衡时，查找和插入都是 O(log n)；长歪了就会退成 O(n)。",
        en: "When the tree is balanced, search and insert are O(log n); a lopsided tree slows to O(n)." }
    ] },

    { id: "heap", unit: 5, zh: "堆与优先队列", en: "Heaps", steps: [
      { t: "card", pic: { algo: "heap", vals: HEAP, take: 0, mode: "tree", at: "last" },
        zh: "堆是一棵填得满满的树：一层放满了才放下一层。这里每个爸爸都比孩子小。",
        en: "A heap is a tree filled level by level, with no gaps. In this one every parent is smaller than its children." },
      { t: "card", pic: { algo: "heap", vals: HEAP, take: 0, mode: "tree", after: "hp.up" },
        zh: "新数放进最后一个空位；比爸爸小就往上换，像气泡上浮。",
        en: "A new number goes into the last free place, and swaps up while it is smaller than its parent, like a bubble rising." },
      { t: "play", zh: "先把数一个个放进堆，小的往上换；再一次次拿出最小的，看堆怎么补好。", en: "Numbers go into a heap, small ones swapping up; then the smallest comes out, again and again.", algo: "heap", mode: "tree", c: ["cmp", "swaps"] },
      { t: "try", algo: "heap", mode: "tree", ask: 6,
        zh: "往上：比爸爸小就换。往下：和最小的孩子换。", en: "Going up: swap if smaller than the parent. Going down: swap with the smallest child." },
      { t: "card", pic: { algo: "heap", vals: HEAP, take: 3, mode: "tree", at: "last" },
        zh: "拿走顶上最小的，最后一个补上去，再往下沉。一个个拿出来，就从小到大排好了：堆排序。",
        en: "Take the smallest off the top, move the last one up and let it sink. Take them all and they come out sorted: heap sort." },
      { t: "quiz", zh: "拿出最小的以后，补到顶上的数最多要往下换几次？", en: "After the smallest comes out, at most how many times does the number moved to the top swap down?",
        opts: [["树的层数，约 log n", "The levels: about log n"], ["n 次", "n"], ["0 次", "None"]], ans: 0,
        why: ["它只沿一条路往下，树一共 log n 层。", "It sinks along one path, and the tree has log n levels."] },
      { t: "code", lines: ["push(x):", "  put x at the end", "  while x < parent:", "    swap x, parent", "pop():", "  take the top", "  move last to top", "  sink while bigger"] },
      { t: "sum", big: "O(log n)",
        zh: "放进去、拿最小，都是 O(log n)；看最小的只要 O(1)。急诊按轻重排号就是这种“优先队列”。",
        en: "Push and take-smallest are O(log n); peeking at the smallest is O(1). A priority queue, like a clinic seeing the most urgent first." }
    ] },

    /* ================= unit 6 ================= */
    { id: "graph", unit: 6, zh: "图的存法", en: "Storing a graph", steps: [
      { t: "card", pic: { algo: "adj", n: 7, edges: MAP, asks: [], mode: "graph", at: 0 },
        zh: "图：一些地方（节点）用路（边）连起来。地铁线路、朋友关系，都是图。",
        en: "A graph is places (nodes) joined by roads (edges). A metro map and a circle of friends are both graphs." },
      { t: "card", pic: { algo: "adj", n: 7, edges: MAP, asks: [], mode: "graph", after: "g.adj", nth: 1 },
        zh: "怎么存？每个地方记一张名单，写上和它直接相连的地方。这叫邻接表。",
        en: "To store one, give each place a list of the places it is joined to directly. That is an adjacency list." },
      { t: "play", zh: "一个个地方看过去，把和它直接相连的地方写进它的名单：这就是邻接表。", en: "Go through the places one by one and list the places each is joined to: that is an adjacency list.", algo: "adj", mode: "graph", c: [] },
      { t: "try", algo: "adj", mode: "graph", ask: 4,
        zh: "有路直接连着的才算邻居。", en: "Only places joined by one road count." },
      { t: "quiz", zh: "邻接表里，一条路会被写进名单几次？", en: "In an adjacency list, how many times is each road written down?",
        opts: [["2 次", "Twice"], ["1 次", "Once"], ["要看有几个地方", "It depends on the places"]], ans: 0,
        why: ["A 和 B 之间有一条路：A 的名单上写 B，B 的名单上也写 A。所以 9 条路一共写 18 个名字。", "A road between A and B puts B on A's list and A on B's list. So 9 roads make 18 names."] },
      { t: "code", lines: ["adj = {", "  A: [B, D],", "  B: [A, C, E],", "  ...", "}", "for y in adj[x]:", "  # each neighbour"] },
      { t: "sum", big: "O(n + m)",
        zh: "n 个地方、m 条路，邻接表占 n + 2m 个位置。找一个地方的邻居，翻它的名单就行。",
        en: "With n places and m roads the lists hold n + 2m entries. A place's neighbours are just its list." }
    ] },

    { id: "bfs", unit: 6, zh: "广度优先搜索", en: "Breadth-first search", steps: [
      { t: "card", pic: { algo: "bfs", n: 7, edges: MAP, mode: "graph", after: "bfs.add", nth: 2 },
        zh: "广度优先：先走一步能到的，再走两步能到的，像水波一圈圈散开。要去的地方排在队列里。",
        en: "Breadth first: first every place one road away, then two, spreading like ripples. The places to visit wait in a queue." },
      { t: "play", zh: "从 A 出发，先走完一步能到的地方，再走两步能到的，一圈圈往外。", en: "From A, visit every place one road away, then two roads away, ring by ring.", algo: "bfs", mode: "graph", c: [] },
      { t: "try", algo: "bfs", mode: "graph", ask: 4,
        zh: "下面那排就是队列：先进先出。", en: "The row below is the queue: first in, first out." },
      { t: "quiz", zh: "广度优先搜索第一次走到一个地方时，走的是什么样的路线？", en: "When BFS first reaches a place, what kind of route got it there?",
        opts: [["经过的路最少", "The one with the fewest roads"], ["经过的路最多", "The one with the most roads"], ["说不准", "No way to tell"]], ans: 0,
        why: ["一圈一圈往外，所以它能找出“最少走几条路”。", "It spreads ring by ring, so it finds the fewest roads to each place."] },
      { t: "code", lines: ["queue = [start]", "seen = {start}", "while queue:", "  x = queue.serve()", "  for y in adj[x]:", "    if y not in seen:", "      seen.add(y)", "      queue.push(y)"] },
      { t: "sum", big: "O(n + m)",
        zh: "每个地方进队一次，每条路看两次。问“最少几步”时，就用它。",
        en: "Each place joins the queue once and each road is looked at twice. Use it to ask for the fewest steps." }
    ] },

    { id: "dfs", unit: 6, zh: "深度优先搜索", en: "Depth-first search", steps: [
      { t: "card", pic: { algo: "dfs", n: 7, edges: MAP, mode: "graph", after: "dfs.back" },
        zh: "深度优先：一条路走到底，走不通就退回上一个岔口，像走迷宫。走过的路记在栈里。",
        en: "Depth first: follow one road as far as it goes, and at a dead end step back to the last fork, as in a maze. The path is a stack." },
      { t: "play", zh: "从 A 出发，一条路走到底；走不通了，退回来换一条。", en: "From A, go as deep as you can; at a dead end, step back and try another road.", algo: "dfs", mode: "graph", c: [] },
      { t: "try", algo: "dfs", mode: "graph", ask: 4,
        zh: "有几条新路时，先走字母小的。", en: "With several new roads, take the lowest letter first." },
      { t: "quiz", zh: "深度优先搜索走到死路时，退回到哪个地方？", en: "When DFS hits a dead end, which place does it go back to?",
        opts: [["上一个地方", "The place before"], ["起点", "The start"], ["随便一个", "Anywhere"]], ans: 0,
        why: ["路线在栈里，退回就是从栈顶拿走一个。", "The path is a stack: stepping back pops the top."] },
      { t: "code", lines: ["visit(x):", "  seen.add(x)", "  for y in adj[x]:", "    if y not in seen:", "      visit(y)"] },
      { t: "sum", big: "O(n + m)",
        zh: "和广度优先一样快，只是顺序不同。走迷宫、找环都用它；后面的拓扑排序也可以用它来做。",
        en: "As fast as BFS, in a different order. Mazes and finding cycles use it, and it can also give the order in the topological lesson ahead." }
    ] },

    { id: "dijkstra", unit: 6, zh: "最短路径", en: "Shortest paths", steps: [
      { t: "card", pic: { algo: "dijkstra", n: 6, edges: ROADS, mode: "graph", at: 0 },
        zh: "路有长有短时，经过的地方少，路程不一定短。Dijkstra 算法找出起点到每个地方的最短路程。",
        en: "When roads have lengths, fewer stops is not always shorter. Dijkstra's algorithm finds the shortest distance from the start to every place." },
      { t: "card", pic: { algo: "dijkstra", n: 6, edges: ROADS, mode: "graph", after: "dj.up", nth: 2 },
        zh: "每次把最近的那个定下来，再看经过它，邻居能不能更近。地方旁边的数是目前的路程。",
        en: "Each time, settle the closest place, then see whether going through it brings its neighbours closer. The numbers by the places are the distances so far." },
      { t: "play", zh: "从 A 出发，每次定下最近的地方，再看经过它，别的地方能不能更近。", en: "From A, settle the closest place each time, then see if going through it brings others closer.", algo: "dijkstra", mode: "graph", c: [] },
      { t: "try", algo: "dijkstra", mode: "graph", ask: 4,
        zh: "只看还没定下来的地方。", en: "Only places not yet settled count." },
      { t: "quiz", zh: "还没定下的地方里，离起点最近的那个，为什么可以直接定下它的最短路程？", en: "Of the places not yet settled, why can the one closest to the start be settled at once?",
        opts: [["绕别的路只会更远", "Any other way round is longer"], ["运气好", "Luck"]], ans: 0,
        why: ["路程不会是负数，从更远的地方绕过来只会更远。", "No road is negative, so a detour through a farther place is longer."] },
      { t: "code", lines: ["d[start] = 0", "while places left:", "  x = closest left", "  settle x", "  for y, w in adj[x]:", "    if d[x]+w < d[y]:", "      d[y] = d[x]+w"] },
      { t: "sum", big: "O(m log n)",
        zh: "用上一单元的堆来挑最近的，就是 O(m log n)。导航找路也是从这个思路出发的。",
        en: "With the heap from the last unit to pick the closest, it is O(m log n). Route finding in maps builds on this idea." }
    ] },

    { id: "topo", unit: 6, zh: "拓扑排序", en: "Topological order", steps: [
      { t: "card", pic: { algo: "topo", mode: "graph", at: 0 },
        zh: "有些事有先后：先穿袜子才能穿鞋。箭头从先做的指向后做的。",
        en: "Some things come first: socks before shoes. Each arrow points from what goes first to what comes after." },
      { t: "card", pic: { algo: "topo", mode: "graph", at: 0 },
        zh: "旁边的数是还要等几件。等到 0 就能穿了；穿上后，划掉它出发的箭头。",
        en: "The numbers say how many things each one still waits for. At 0 it can go on; once it is on, its arrows are crossed out." },
      { t: "play", zh: "排出穿衣服的顺序：每次挑一件，它要等的衣服都已经穿好了。", en: "Put the clothes in an order: each time, pick a piece whose earlier pieces are all on.", algo: "topo", mode: "graph", c: [] },
      { t: "try", algo: "topo", mode: "graph", ask: 5,
        zh: "看它旁边的数：是 0 才能穿。", en: "Look at its number: only 0 can go on." },
      { t: "quiz", zh: "帽子为什么什么时候都能戴？", en: "Why can the hat go on at any time?",
        opts: [["没有箭头指向它", "No arrow points to it"], ["它最轻", "It is the lightest"]], ans: 0,
        why: ["它不用等任何东西。", "It waits for nothing."] },
      { t: "code", lines: ["while things left:", "  x = one with need 0", "  put on x", "  for y after x:", "    need[y] -= 1"] },
      { t: "sum", big: "O(n + m)",
        zh: "先做谁也不等的，做完再划掉它的箭头。选课的先修、程序的编译都这样排。顺序常常不止一种。",
        en: "Do what waits for nothing, then cross out its arrows. Course prerequisites and build steps are ordered this way. There is often more than one order." }
    ] },

    /* ================= unit 7 ================= */
    { id: "recursion", unit: 7, zh: "递归", en: "Recursion", steps: [
      { t: "card", pic: { algo: "fact", n: 4, mode: "calls", after: "rc.base" },
        zh: "递归：一个函数为了算出答案，又去调用自己，只是问题小了一号。这里 f(n) = n × f(n-1)。",
        en: "Recursion: a function calls itself on a smaller problem to get its answer. Here f(n) = n × f(n-1)." },
      { t: "card", pic: { algo: "fact", n: 4, mode: "calls", at: 2 },
        zh: "每次调用都压进栈里等着。f(1) 不用再调用，这叫出口；没有出口，就会一直压下去。",
        en: "Each call waits on the stack. f(1) calls nobody: that is the base case. Without one, calls would pile up forever." },
      { t: "play", zh: "算 f(n) = n × f(n-1)：看调用一层层压进栈，到 f(1) 后再一层层算回来。", en: "Work out f(n) = n \u00d7 f(n-1): the calls stack up to f(1), then the answers come back down.", algo: "fact", mode: "calls", c: [] },
      { t: "try", algo: "fact", n: 5, mode: "calls", ask: 4,
        zh: "栈顶的算完了，下面那层才能接着算。", en: "The call below goes on only when the one on top is done." },
      { t: "quiz", zh: "只写 f(n) = n × f(n-1)，忘了写 f(1) = 1，会怎样？", en: "What if f(n) = n × f(n-1) is written but f(1) = 1 is left out?",
        opts: [["一直调用下去，停不下来", "It never stops calling"], ["返回 0", "It returns 0"], ["返回 1", "It returns 1"]], ans: 0,
        why: ["没有出口，f(0)、f(-1)……没完没了，直到栈放不下。", "With no base case it goes on to f(0), f(-1)... until the stack runs out."] },
      { t: "code", lines: ["f(n):", "  if n == 1:", "    return 1", "  return n * f(n - 1)"] },
      { t: "sum", big: "f(n) = n × f(n-1)",
        zh: "大问题交给小一号的自己，一直到出口。电脑用栈记住每一层还在等的计算。",
        en: "Hand the problem to a smaller copy of yourself until you reach the base case. The computer keeps each waiting call on a stack." }
    ] },

    { id: "divide", unit: 7, zh: "分而治之", en: "Divide and conquer", steps: [
      { t: "card", pic: "split",
        zh: "分而治之：把问题切成几个一样的小问题，各自解决，再把答案合起来。",
        en: "Divide and conquer: cut the problem into smaller ones of the same kind, solve each, then combine the answers." },
      { t: "card", pic: { algo: "merge", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "boxes", after: "ms.merge", nth: 3 },
        zh: "归并排序就是这样：拆到只剩一个，再两两合并。",
        en: "Merge sort is exactly that: split until single numbers are left, then merge in pairs." },
      { t: "play", zh: "分而治之：把大问题拆成两半，各自解决，再合起来。这里用归并排序来看。", en: "Divide and conquer: split the job in half, solve each half, then combine. Here, merge sort.", algo: "merge", mode: "boxes", n: 8, c: ["cmp"] },
      { t: "card", pic: { algo: "binary", vals: [2, 5, 8, 12, 16, 21, 25, 29], x: 21, mode: "boxes", at: 3 },
        zh: "二分查找也是：每次只留一半。快速排序也是：按基准分成两边。",
        en: "Binary search is too: keep one half each time. So is quick sort: split around a pivot." },
      { t: "quiz", zh: "n 个数每次对半分，分几层后每份只剩一个数？", en: "Halving n numbers again and again, how many levels until each part holds one number?",
        opts: [["log n 层", "log n"], ["n 层", "n"], ["n/2 层", "n/2"]], ans: 0,
        why: ["8 → 4 → 2 → 1：3 层，log 8 = 3。", "8 → 4 → 2 → 1: 3 levels, and log 8 = 3."] },
      { t: "quiz", zh: "哪个不是分而治之？", en: "Which is not divide and conquer?",
        opts: [["线性查找", "Linear search"], ["归并排序", "Merge sort"], ["二分查找", "Binary search"], ["快速排序", "Quick sort"]], ans: 0,
        why: ["线性查找一个个看，没有把问题切小。", "Linear search looks at one box after another; it never cuts the problem down."] },
      { t: "code", lines: ["solve(p):", "  if p is small:", "    solve it directly", "  split p into parts", "  solve each part", "  combine the answers"] },
      { t: "sum", big: "O(n log n)",
        zh: "拆 log n 层，每层合并 n 个：归并排序。小问题互不相干时，分而治之最好用。",
        en: "log n levels with n to merge on each: merge sort. It works best when the smaller problems do not depend on each other." }
    ] },

    { id: "greedy", unit: 7, zh: "贪心", en: "Greedy choices", steps: [
      { t: "card", pic: { algo: "change", x: 68, mode: "boxes", at: 0 },
        zh: "贪心：每一步都挑眼下最好的，不回头。比如找零：每次拿放得下的最大的硬币。",
        en: "Greedy: at each step take what looks best right now, and never look back. Making change: always take the biggest coin that fits." },
      { t: "card", pic: { algo: "change", x: 68, mode: "boxes", at: "last" },
        zh: "68 = 50 + 10 + 5 + 2 + 1，五枚，正是最少的。",
        en: "68 = 50 + 10 + 5 + 2 + 1: five coins, and that is the fewest." },
      { t: "play", zh: "凑一笔钱：每次都拿一枚不超过剩下钱数的最大硬币。", en: "Make an amount: each time, take the biggest coin that still fits.", algo: "change", mode: "boxes", c: ["coins"] },
      { t: "try", algo: "change", mode: "boxes", hint: false, ask: 5,
        zh: "挑不超过“还差”的最大硬币。", en: "Pick the biggest coin no bigger than what is left." },
      { t: "card", pic: { algo: "change", vals: [1, 3, 4], x: 6, mode: "boxes", at: "last" },
        zh: "可贪心不总是对：硬币只有 1、3、4 时凑 6，贪心拿 4 + 1 + 1 三枚，其实 3 + 3 两枚就够。",
        en: "But greedy is not always right: with coins 1, 3 and 4, greedy makes 6 as 4 + 1 + 1, three coins, while 3 + 3 needs only two." },
      { t: "quiz", zh: "什么时候可以放心用贪心？", en: "When can you trust a greedy choice?",
        opts: [["能证明每步最好，合起来也最好", "When it is proven to give the best total"], ["什么时候都行", "Always"]], ans: 0,
        why: ["像上面的 1、3、4，一步最好，合起来不一定最好。", "As with 1, 3 and 4, the best step is not always part of the best answer."] },
      { t: "code", lines: ["while x > 0:", "  c = biggest <= x", "  take c", "  x = x - c"] },
      { t: "sum", big: "68 = 50+10+5+2+1",
        zh: "贪心又快又简单，但先要想清楚它对不对。常见面值找零、排活动时间表，都能用贪心。",
        en: "Greedy is quick and simple, but first make sure it is right. Change in everyday coins and packing a timetable both work greedily." }
    ] },

    { id: "dp", unit: 7, zh: "动态规划", en: "Dynamic programming", steps: [
      { t: "card", pic: { algo: "stairs", n: 6, mode: "boxes", at: 0 },
        zh: "爬楼梯，一次走 1 级或 2 级。走到第 i 级的最后一步，要么从 i-1 上来，要么从 i-2 上来。",
        en: "Climb stairs 1 or 2 at a time. The last step to stair i comes either from stair i-1 or from stair i-2." },
      { t: "card", pic: { algo: "stairs", n: 6, mode: "boxes", after: "dp.fill", nth: 1 },
        zh: "所以 ways(i) = ways(i-1) + ways(i-2)。算过的写进表里，用到时直接查，不再重算。",
        en: "So ways(i) = ways(i-1) + ways(i-2). Each answer goes into the table and is looked up when needed, never worked out twice." },
      { t: "play", zh: "从下往上数走法：每一级的走法，等于下面一级加下面两级的走法。", en: "Count from the bottom: the ways to each stair add up the ways to the two stairs below it.", algo: "stairs", mode: "boxes", c: [] },
      { t: "try", algo: "stairs", n: 7, mode: "boxes", ask: 5,
        zh: "前面两格加起来。", en: "Add the two boxes before it." },
      { t: "quiz", zh: "不用表，直接递归算 ways(30)，会怎样？", en: "What if ways(30) is worked out by plain recursion, with no table?",
        opts: [["同样的格子算无数遍，非常慢", "Very slow: the same stairs, over and over"], ["一样快", "Just as fast"]], ans: 0,
        why: ["ways(28) 算两遍，ways(27) 三遍……次数成倍地涨。", "ways(28) is worked out twice, ways(27) three times... and it keeps multiplying."] },
      { t: "code", lines: ["w[0] = 1; w[1] = 1", "for i in 2..n:", "  w[i]=w[i-1]+w[i-2]", "return w[n]"] },
      { t: "sum", big: "O(n)",
        zh: "动态规划：大问题由小问题拼成、小问题又会反复用到时，把答案存进表里，每个只算一次。",
        en: "Dynamic programming: when a big problem is built from small ones that come up again and again, keep their answers in a table and work each out once." }
    ] },

    { id: "backtrack", unit: 7, zh: "回溯", en: "Backtracking", steps: [
      { t: "card", pic: { algo: "queens", n: 4, mode: "board", after: "qn.hit" },
        zh: "皇后能吃同一行、同一列和斜线上的棋子。要在 4×4 棋盘上放 4 个皇后，谁也吃不到谁。",
        en: "A queen attacks along its row, its column and its diagonals. Place 4 queens on a 4x4 board so that none attacks another." },
      { t: "card", pic: { algo: "queens", n: 4, mode: "board", after: "qn.back" },
        zh: "一行一行放。哪一行都放不下了，就退回上一行，把那个皇后挪到下一格：这叫回溯。",
        en: "Go row by row. When a row has no safe square, go back to the row before and move that queen on: that is backtracking." },
      { t: "play", zh: "一行放一个皇后；哪一格都放不下时，退回上一行，把那个皇后挪一挪。", en: "Place one queen per row; when no square is safe, go back a row and move that queen.", algo: "queens", n: 4, mode: "board", c: ["cmp"] },
      { t: "try", algo: "queens", n: 4, mode: "board", hint: false, ask: 6,
        zh: "看同一列和两条斜线上有没有皇后。", en: "Check the column and both diagonals for a queen." },
      { t: "card", pic: { algo: "queens", n: 4, mode: "board", at: "last" },
        zh: "找到了！4×4 只有两种放法，这是其中一种。",
        en: "Found! A 4x4 board has only two ways, and this is one of them." },
      { t: "quiz", zh: "回溯比把所有放法都试一遍好在哪？", en: "How is backtracking better than trying every way to place them?",
        opts: [["一走不通就掉头，不再往下试", "It turns back as soon as a way fails"], ["保证一定有解", "It always finds a solution"]], ans: 0,
        why: ["一行放坏了，后面几行都不用试，剪掉了一大片。", "Once a row fails, the rows below it are never tried: whole branches are cut off."] },
      { t: "code", lines: ["place(row):", "  if row == n: done", "  for col in 0..n-1:", "    if safe(row, col):", "      put a queen", "      place(row + 1)", "      take it back"] },
      { t: "sum", big: "O(n!)",
        zh: "最坏很慢，但走不通就掉头，剪掉了大部分不可能的放法。数独、迷宫、排座位都能用回溯。",
        en: "Slow at worst, but turning back at every dead end cuts away most of the impossible tries. Sudoku, mazes and seating plans can all be solved this way." }
    ] }
  );
})();
