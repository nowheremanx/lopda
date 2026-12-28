/* The course: units, lessons and the steps of each lesson, in Chinese and English.

   A step is one screen:
     {t: "card", pic, zh, en}          a picture and a few lines. pic is a still picture by name (src/viz.js pic) or
                                       {algo, vals, mode, at} to draw one frame of a run (at: an index, or "last")
     {t: "play", zh, en, algo, mode, n, c}  the algorithm runs on fresh numbers: play, pause, step, new numbers.
                                       zh/en say what the run will show; it waits on its first frame until play
                                       (owner, 2026-12-12: the learner sees what an animation does before it starts)
                                       c lists the counters shown: "cmp", "swaps", "moves", "looks"
     {t: "try", algo, mode, n, ask}    the learner answers what the algorithm does next, ask questions in a run
     {t: "quiz", zh, en, opts, ans, why}  one question, opts [[zh, en]...], ans the right index, why [zh, en]
     {t: "code", lines}                pseudocode, ASCII only (it is drawn in lopix12)
     {t: "sum", big, zh, en}           the recap: the cost in big type, a few lines under it

   The words are our own, written for this app. The order of topics and the way they are explained follow two
   open textbooks: Pat Morin, "Open Data Structures" (CC BY 2.5) and Jeff Erickson, "Algorithms" (CC BY 4.0).
   Facts are checked against them; no sentence is copied. */
var COURSE = (function () {
  "use strict";
  var UNITS = [
    { zh: "入门", en: "Basics" },
    { zh: "数组与查找", en: "Arrays and search" },
    { zh: "排序", en: "Sorting" }
  ];

  var LESSONS = [
    { id: "algo", unit: 0, zh: "什么是算法", en: "What is an algorithm", steps: [
      { t: "card", pic: "recipe",
        zh: "算法就是一份做事的步骤，像菜谱：照着顺序一步步做，最后一定能做完。",
        en: "An algorithm is a list of steps, like a recipe: follow them in order and you are sure to finish." },
      { t: "card", pic: { algo: "findMax", vals: [7, 3, 12, 5, 9, 15, 2, 8], mode: "boxes", at: 0 },
        zh: "比如：一排数里哪个最大？电脑一次只能看一个数，所以步骤要写清楚。",
        en: "Say we want the largest number in a row. A computer looks at one number at a time, so the steps must be clear." },
      { t: "card", pic: { algo: "findMax", vals: [7, 3, 12, 5, 9, 15, 2, 8], mode: "boxes", at: 5 },
        zh: "先记住第一个；往后每看一个，比记住的大，就改记它。看完时，记住的就是最大的。",
        en: "Hold the first. For each next one, if it is bigger, hold it instead. At the end you are holding the largest." },
      { t: "play", zh: "找出最大的数：从左往右一个个比，手里一直记着目前最大的那个。", en: "Find the biggest number: go left to right, always holding the biggest so far.", algo: "findMax", mode: "boxes", n: 8, c: ["cmp"] },
      { t: "try", algo: "findMax", mode: "boxes", n: 6, ask: 5,
        zh: "你来当电脑：每看一个新数，它比记住的大吗？", en: "You are the computer: is each new number bigger than the one you hold?" },
      { t: "quiz", zh: "用这个方法在 8 个数里找最大的，一共要比较几次？", en: "Finding the largest of 8 numbers this way, how many comparisons does it take?",
        opts: [["7 次", "7"], ["8 次", "8"], ["1 次", "1"], ["64 次", "64"]], ans: 0,
        why: ["第一个不用比，后面 7 个各比一次。", "The first needs none; each of the other 7 is compared once."] },
      { t: "code", lines: ["best = a[0]", "for x in a[1..n-1]:", "  if x > best:", "    best = x", "return best"] },
      { t: "sum", big: "n - 1",
        zh: "n 个数比 n - 1 次，看一遍就够。好算法要做到三点：步骤清楚，一定会停，答案正确。",
        en: "n numbers take n - 1 comparisons: one look at each. A good algorithm has clear steps, always stops, and gives the right answer." }
    ] },

    { id: "bigo", unit: 0, zh: "大O：步数赛跑", en: "Big O: a race of steps", steps: [
      { t: "card", pic: "growth",
        zh: "同一件事，换个算法，步数可以差很多。大O 说的是：数据变多时，步数怎么涨。",
        en: "The same job done two ways can take very different numbers of steps. Big O says how the steps grow as the data grows." },
      { t: "card", pic: "growth",
        zh: "n 是数据的个数。O(1) 不管 n 多大，步数都一样；O(n) 跟着 n 涨；O(n²) 涨得飞快。",
        en: "n is how many items there are. O(1) takes the same steps however big n is, O(n) grows with n, O(n²) grows very fast." },
      { t: "play", zh: "n 一点点变大，看每种大O 要走多少步：有的几乎不动，有的一下子冲上去。", en: "n grows bit by bit. Watch each Big O's steps: some barely move, some shoot up.", algo: "race", c: [] },
      { t: "card", pic: "growth",
        zh: "只看大趋势，常数和小项都不算：3n + 5 也记作 O(n)。",
        en: "Only the trend counts; constants and small terms drop out. 3n + 5 is still O(n)." },
      { t: "quiz", zh: "n 从 10 变成 20，O(n²) 的步数大约变成几倍？", en: "If n goes from 10 to 20, about how many times more steps does O(n²) take?",
        opts: [["4 倍", "4 times"], ["2 倍", "2 times"], ["20 倍", "20 times"], ["不变", "The same"]], ans: 0,
        why: ["(2n)² = 4n²：n 翻倍，步数变 4 倍。", "(2n)² = 4n²: double n, four times the steps."] },
      { t: "quiz", zh: "n 很大的时候，哪个步数最少？", en: "When n is large, which takes the fewest steps?",
        opts: [["O(log n)", "O(log n)"], ["O(n)", "O(n)"], ["O(n log n)", "O(n log n)"], ["O(n²)", "O(n²)"]], ans: 0,
        why: ["log n 涨得最慢，所以步数最少、跑得最快：n 是 100 万时，log n 才 20。", "log n grows slowest, so it takes the fewest steps: when n is a million, log n is only 20."] },
      { t: "sum", big: "O(1) < O(log n) < O(n)",
        zh: "再往后是 O(n log n) 和 O(n²)。比较算法时，先看它是哪一档。",
        en: "Then come O(n log n) and O(n²). To compare algorithms, first ask which of these they are." }
    ] },

    { id: "array", unit: 1, zh: "数组", en: "Arrays", steps: [
      { t: "card", pic: { algo: "index", vals: [4, 9, 2, 15, 7, 11, 3, 8], asks: [], mode: "boxes", at: 0 },
        zh: "数组是一排挨着的格子。格子从 0 开始编号，第一个是 a[0]，最后一个是 a[n-1]。",
        en: "An array is a row of boxes side by side. They are numbered from 0: the first is a[0], the last a[n-1]." },
      { t: "card", pic: { algo: "index", vals: [4, 9, 2, 15, 7, 11, 3, 8], asks: [5], mode: "boxes", at: "last" },
        zh: "格子一样大、挨着放，电脑能直接算出 a[k] 在哪。读哪一格都只要一步：O(1)。",
        en: "Same-size boxes side by side let the computer work out where a[k] is. Reading any box takes one step: O(1)." },
      { t: "try", algo: "index", mode: "boxes", n: 8, ask: 3,
        zh: "编号从 0 开始，别数错。", en: "Numbering starts at 0. Count carefully." },
      { t: "card", pic: { algo: "insertAt", vals: [4, 9, 2, 15, 7, 11, 3], p: 2, x: 25, mode: "boxes", at: 0 },
        zh: "可是在中间插一个数，后面每一个都得往右挪一格，才能空出位置。",
        en: "But to insert in the middle, every box after it has to move one place right to make room." },
      { t: "play", zh: "把一个数插进数组中间：它后面的数都要往后挪一格。数一数挪了几次。", en: "Insert a number in the middle of an array: everything after it shifts one box along. Count the moves.", algo: "insertAt", mode: "boxes", n: 8, c: ["moves"] },
      { t: "quiz", zh: "数组里有 8 个数，在最前面插入一个新数，原来的数要挪几个？", en: "An array holds 8 numbers. To insert a new one at the front, how many of the 8 must move?",
        opts: [["8 个", "8"], ["1 个", "1"], ["0 个", "0"], ["4 个", "4"]], ans: 0,
        why: ["全部往右挪一格。插入最坏要挪 n 个：O(n)。", "All of them move one place. At worst an insert moves n: O(n)."] },
      { t: "code", lines: ["v = a[k]     # O(1)", "", "# insert x at p:", "for j = n down to p+1:", "  a[j] = a[j-1]", "a[p] = x     # O(n)"] },
      { t: "sum", big: "O(1) / O(n)",
        zh: "按编号读写：O(1)，飞快。在中间插入或删除：要挪后面的格子，O(n)。",
        en: "Reading or writing by number: O(1), instant. Inserting or deleting in the middle moves the rest: O(n)." }
    ] },

    { id: "linear", unit: 1, zh: "线性查找", en: "Linear search", steps: [
      { t: "card", pic: { algo: "linear", vals: [6, 14, 3, 9, 17, 1, 11, 5], x: 11, mode: "boxes", at: 3 },
        zh: "数没有排过序，要找一个数，就只能从头一个个看，直到找到为止。",
        en: "When the numbers are not sorted, the only way is to look from the start, one by one, until you find it." },
      { t: "play", zh: "在没排好序的数里找一个数：只能从头一个个看，直到找到。", en: "Find a number in an unsorted row: look from the start, one by one, until it turns up.", algo: "linear", mode: "boxes", n: 8, c: ["looks"] },
      { t: "card", pic: { algo: "linear", vals: [6, 14, 3, 9, 17, 1, 11, 5], x: 5, mode: "boxes", at: "last" },
        zh: "运气好，第一格就是；运气不好，要看完全部。最坏看 n 次，所以是 O(n)。",
        en: "With luck it is in the first box; without, you look at every one. At worst n looks: O(n)." },
      { t: "quiz", zh: "在 1000 个没排序的数里找一个数，最坏要看几个数？", en: "Searching 1000 unsorted numbers for one, how many numbers do you look at in the worst case?",
        opts: [["1000 次", "1000"], ["500 次", "500"], ["10 次", "10"], ["1 次", "1"]], ans: 0,
        why: ["要找的可能在最后一格，也可能根本不在。", "It may be in the last box, or not there at all."] },
      { t: "quiz", zh: "要找的数根本不在里面，要看几个？", en: "The number is not there at all. How many boxes do you look at?",
        opts: [["全部", "All of them"], ["一半", "Half"], ["一个", "One"]], ans: 0,
        why: ["没看到最后一格之前，谁也不敢说没有。", "Until the last box is checked, you cannot say it is missing."] },
      { t: "code", lines: ["for i in 0..n-1:", "  if a[i] == x:", "    return i", "return -1   # not here"] },
      { t: "sum", big: "O(n)",
        zh: "最简单，什么数据都能用；数据一多就慢。",
        en: "The simplest search, and it works on any data, but it slows down as the data grows." }
    ] },

    { id: "binary", unit: 1, zh: "二分查找", en: "Binary search", steps: [
      { t: "card", pic: "book",
        zh: "查字典时，你不会从第一页翻起：翻到中间，看要找的字在前还是在后，再翻一半。",
        en: "With a dictionary you never start at page one: open the middle, see whether your word is before or after, then halve again." },
      { t: "card", pic: { algo: "binary", vals: [2, 5, 8, 12, 16, 21, 25, 29], x: 21, mode: "boxes", at: 2 },
        zh: "二分查找就是这样。但有个前提：数必须已经排好序。",
        en: "Binary search does just that. But there is a catch: the numbers must already be sorted." },
      { t: "play", zh: "在排好序的数里找一个数：每次看中间那个，一下去掉一半。", en: "Find a number in a sorted row: look at the middle each time and drop half.", algo: "binary", mode: "boxes", n: 8, c: ["looks"] },
      { t: "try", algo: "binary", mode: "boxes", n: 8, ask: 5,
        zh: "中间那格：(lo + hi) ÷ 2，有小数就去掉。", en: "The middle box: (lo + hi) / 2, dropping any fraction." },
      { t: "card", pic: "book",
        zh: "每看一次扔掉一半：8 → 4 → 2 → 1。1000 个数最多看 10 次，100 万个也只要 20 次。",
        en: "Each look throws half away: 8 → 4 → 2 → 1. 1000 numbers take at most 10 looks; a million, only 20." },
      { t: "quiz", zh: "在 100 万个排好序的数里二分查找，最多看几个数？", en: "Binary search through a million sorted numbers: at most how many numbers does it look at?",
        opts: [["20 次", "20"], ["1000 次", "1000"], ["50 万次", "500,000"], ["100 万次", "1,000,000"]], ans: 0,
        why: ["2 的 20 次方约是 100 万：对半分 20 次就只剩一个。", "2 to the 20th is about a million: 20 halvings leave one."] },
      { t: "quiz", zh: "数没有排过序，能用二分查找吗？", en: "Can you use binary search on unsorted numbers?",
        opts: [["不能", "No"], ["能", "Yes"]], ans: 0,
        why: ["不知道要找的在哪边，就不能扔掉一半。", "You cannot tell which side it is on, so you cannot drop a half."] },
      { t: "code", lines: ["lo = 0; hi = n-1", "while lo <= hi:", "  m = (lo+hi) / 2", "  if a[m] == x:", "    return m", "  if a[m] < x: lo=m+1", "  else: hi = m-1", "return -1"] },
      { t: "sum", big: "O(log n)",
        zh: "数据翻一倍，只多看一次。先排序，再查找，查得越多越划算。",
        en: "Double the data and it takes just one more look. Sort once, then every search is fast." }
    ] },

    { id: "bubble", unit: 2, zh: "冒泡排序", en: "Bubble sort", steps: [
      { t: "card", pic: { algo: "bubble", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "bars", at: 1 },
        zh: "冒泡排序：从左到右，相邻两个比一比，左边大就交换。",
        en: "Bubble sort: go left to right comparing neighbours, and swap when the left one is bigger." },
      { t: "card", pic: { algo: "bubble", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "bars", after: "bub.pass" },
        zh: "一轮下来，最大的数像气泡一样浮到最右边。再来一轮，第二大的也到位了。",
        en: "After one pass the largest has bubbled up to the right end. One more pass, and the second largest is in place too." },
      { t: "play", zh: "冒泡排序：相邻两个比，大的往后换。每一轮把最大的推到最后。", en: "Bubble sort: compare neighbours and swap the bigger one back. Each pass pushes the biggest to the end.", algo: "bubble", mode: "bars", n: 8, c: ["cmp", "swaps"] },
      { t: "try", algo: "bubble", mode: "bars", n: 7, ask: 6,
        zh: "左边比右边大，才交换。", en: "Swap only when the left one is bigger." },
      { t: "quiz", zh: "8 个数，冒泡排序最多要几轮？", en: "With 8 numbers, how many passes can bubble sort need?",
        opts: [["7 轮", "7"], ["8 轮", "8"], ["3 轮", "3"], ["64 轮", "64"]], ans: 0,
        why: ["每轮至少一个数到位；7 个到位了，剩下那个自然也对。", "Each pass settles at least one; once 7 are settled, the last one is too."] },
      { t: "code", lines: ["for i in 0..n-2:", "  for j in 0..n-2-i:", "    if a[j] > a[j+1]:", "      swap(j, j+1)"] },
      { t: "sum", big: "O(n²)",
        zh: "最好懂的排序。比较约 n²/2 次，数据多了就慢。一轮没有交换，就能提前结束。",
        en: "The easiest sort to follow. About n²/2 comparisons, so it is slow on lots of data. A pass with no swaps means it can stop early." }
    ] },

    { id: "selection", unit: 2, zh: "选择排序", en: "Selection sort", steps: [
      { t: "card", pic: { algo: "selection", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "bars", at: 1 },
        zh: "选择排序：每轮把剩下的数看一遍，挑出最小的，换到前面。",
        en: "Selection sort: each pass looks over what is left, picks the smallest, and swaps it to the front." },
      { t: "play", zh: "选择排序：每一轮找出剩下的数里最小的，换到前面。", en: "Selection sort: each pass finds the smallest of the rest and swaps it to the front.", algo: "selection", mode: "bars", n: 8, c: ["cmp", "swaps"] },
      { t: "try", algo: "selection", mode: "bars", n: 7, ask: 5,
        zh: "只看框里的数。", en: "Only the bars in the bracket count." },
      { t: "card", pic: { algo: "selection", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "bars", after: "sel.swap" },
        zh: "它换得很少，每轮最多一次；可比较一次也省不了，总是约 n²/2 次。",
        en: "It swaps very little, at most once a pass, but it never saves a comparison: always about n²/2." },
      { t: "quiz", zh: "数已经排好序了，选择排序要比较的次数会变少吗？", en: "If the numbers are already sorted, does selection sort make fewer comparisons?",
        opts: [["不会，和乱序时一样多", "No, just as many as when shuffled"], ["会，一次都不用比", "Yes, none at all"]], ans: 0,
        why: ["它不看完剩下的数，就不知道谁最小。", "It cannot know which is smallest until it has looked at all that is left."] },
      { t: "code", lines: ["for i in 0..n-2:", "  m = i", "  for j in i+1..n-1:", "    if a[j] < a[m]:", "      m = j", "  swap(i, m)"] },
      { t: "sum", big: "O(n²)",
        zh: "交换最少（最多 n - 1 次），比较总是 n²/2 次左右。交换很贵的时候可以考虑它。",
        en: "The fewest swaps (n - 1 at most), always about n²/2 comparisons. Worth it when swapping is costly." }
    ] },

    { id: "insertion", unit: 2, zh: "插入排序", en: "Insertion sort", steps: [
      { t: "card", pic: "hand",
        zh: "像打牌时理牌：手里的牌已经排好，摸到一张新牌，就插到合适的位置。",
        en: "Like sorting a hand of cards: the cards you hold are in order, and each new card slides into its place." },
      { t: "play", zh: "插入排序：像理牌，每次拿起一个数，往左插到合适的位置。", en: "Insertion sort: like sorting cards, take one number at a time and slide it left into place.", algo: "insertion", mode: "bars", n: 8, c: ["cmp", "moves"] },
      { t: "try", algo: "insertion", mode: "bars", n: 7, ask: 5,
        zh: "它会越过左边所有比它大的数。", en: "It slides past every bigger bar on its left." },
      { t: "card", pic: { algo: "insertion", vals: [2, 4, 6, 9, 7, 11, 14, 17], mode: "bars", at: 4 },
        zh: "如果数本来就差不多排好了，每张牌只挪一两步，插入排序会非常快。",
        en: "If the numbers are nearly sorted already, each card moves only a step or two, and insertion sort is very fast." },
      { t: "quiz", zh: "8 个数已经完全排好，插入排序要比较几次？", en: "8 numbers are already sorted. How many comparisons does insertion sort make?",
        opts: [["7 次", "7"], ["28 次", "28"], ["0 次", "0"], ["64 次", "64"]], ans: 0,
        why: ["每张新牌比一次就停下：只要 n - 1 次。", "Each new card stops after one comparison: just n - 1."] },
      { t: "code", lines: ["for i in 1..n-1:", "  j = i", "  while j > 0 and", "        a[j-1] > a[j]:", "    swap(j-1, j)", "    j = j - 1"] },
      { t: "sum", big: "O(n²)",
        zh: "最坏 O(n²)，但差不多排好的数据只要 O(n)。数据少的时候，它常常是最快的。",
        en: "O(n²) at worst, but nearly sorted data takes only O(n). On small inputs it is often the fastest of all." }
    ] },

    { id: "merge", unit: 2, zh: "归并排序", en: "Merge sort", steps: [
      { t: "card", pic: "split",
        zh: "归并排序用的是分而治之：一堆数拆成两半，两半各自排好，再合起来。",
        en: "Merge sort is divide and conquer: split the pile in two, sort each half, then merge them." },
      { t: "card", pic: { algo: "merge", vals: [9, 4, 14, 2, 11, 6, 17, 7], mode: "boxes", after: "ms.take", nth: 12 },
        zh: "合并两组排好的数很容易：只比两组排头，小的先放下去。",
        en: "Merging two sorted groups is easy: compare only the two fronts and put the smaller one down first." },
      { t: "play", zh: "归并排序：先把数拆成一个一个，再两段两段地合成排好序的一段。", en: "Merge sort: split the numbers into single ones, then merge them back into sorted runs.", algo: "merge", mode: "boxes", n: 8, c: ["cmp", "moves"] },
      { t: "try", algo: "merge", mode: "boxes", n: 8, ask: 6,
        zh: "两个排头里，小的先下去；一样大时左边先。", en: "The smaller front goes first; on a tie, the left one." },
      { t: "card", pic: "split",
        zh: "拆的层数是 log n，每一层合并一共要动 n 个数，所以是 O(n log n)，比 n² 快得多。",
        en: "There are log n levels of splitting, and each level moves n numbers in all: O(n log n), far less than n²." },
      { t: "quiz", zh: "1024 个数：n² 约 100 万步，n log n 约多少步？", en: "1024 numbers: n² is about a million steps. And n log n?",
        opts: [["约 1 万", "~10,000"], ["约 100 万", "~1 million"], ["约 1000", "~1000"], ["约 10", "~10"]], ans: 0,
        why: ["log 1024 = 10，1024 × 10 ≈ 1 万。", "log 1024 = 10, and 1024 × 10 is about 10,000."] },
      { t: "code", lines: ["msort(a):", "  if len(a) <= 1:", "    return a", "  L = msort(left)", "  R = msort(right)", "  return merge(L, R)"] },
      { t: "sum", big: "O(n log n)",
        zh: "又快又稳，什么数据都是 n log n。代价是合并时要多用一排同样长的空间。",
        en: "Fast and steady: n log n on any data. The price is an extra row of the same length while merging." }
    ] },

    { id: "quick", unit: 2, zh: "快速排序", en: "Quick sort", steps: [
      { t: "card", pic: { algo: "quick", vals: [9, 4, 14, 2, 11, 6, 17, 10], mode: "bars", at: 1 },
        zh: "快速排序：挑一个数当基准，比它小的都放左边，其他的放右边。",
        en: "Quick sort: pick one number as the pivot. Everything smaller goes to its left, the rest to its right." },
      { t: "card", pic: { algo: "quick", vals: [9, 4, 14, 2, 11, 6, 17, 10], mode: "bars", after: "qs.place" },
        zh: "分完以后，基准就站在了最终的位置。左右两边再各自这样做，直到只剩一个数。",
        en: "After the split the pivot stands in its final place. Do the same to each side until only single numbers are left." },
      { t: "play", zh: "快速排序：选一个基准，比它小的放左边，大的放右边，再分别排两边。", en: "Quick sort: pick a pivot, smaller numbers go left and bigger right, then sort each side.", algo: "quick", mode: "bars", n: 8, c: ["cmp", "swaps"] },
      { t: "try", algo: "quick", mode: "bars", n: 7, ask: 6,
        zh: "虚线就是基准的高度。", en: "The dotted line is the pivot's height." },
      { t: "card", pic: { algo: "quick", vals: [9, 4, 14, 2, 11, 6, 17, 10], mode: "bars", at: "last" },
        zh: "平均 O(n log n)，又不用多开一排空间，所以最常用。可要是基准每次都挑到最大或最小，就会慢成 O(n²)。",
        en: "On average O(n log n) with no extra row, so it is the most used. But if the pivot is always the largest or smallest, it slows to O(n²)." },
      { t: "quiz", zh: "数已经排好，每次都拿最后一个当基准，会怎样？", en: "The numbers are already sorted and the pivot is always the last one. What happens?",
        opts: [["很慢：O(n²)", "Slow: O(n²)"], ["很快：O(n)", "Fast: O(n)"]], ans: 0,
        why: ["基准每次都是最大的，左边 n - 1 个，右边是空的。", "The pivot is always the largest: n - 1 on the left, nothing on the right."] },
      { t: "code", lines: ["qsort(a, lo, hi):", "  if lo >= hi: return", "  p = split(a,lo,hi)", "  qsort(a, lo, p - 1)", "  qsort(a, p + 1, hi)"] },
      { t: "sum", big: "O(n log n)",
        zh: "平均最快的通用排序。随机挑基准，就很难碰上最坏的情况。",
        en: "On average the fastest general sort. Pick the pivot at random and the worst case becomes very unlikely." }
    ] }
  ];

  return { UNITS: UNITS, LESSONS: LESSONS };
})();
