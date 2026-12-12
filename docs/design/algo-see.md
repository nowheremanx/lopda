# 算法看得见 / Seeing Algorithms (registry/apps/algo-see)

A store course on common algorithms and data structures, light and picture-first, in Chinese and English.
Version 0.1.0 has all eight units, 0-7 (27 lessons). Units 0-2 were written first; units 3-7 followed the brief kept
below, with the changes noted under it.

## What a lesson is

A lesson is a list of steps in `src/lessons.js` (units 0-2) or `src/lessons2.js` (units 3-7), one screen each:

| step | what the learner sees |
|---|---|
| `card` | a picture in an inked frame and at most 70 Chinese characters (170 English) under it |
| `play` | the algorithm runs on fresh numbers: play / pause by tapping the picture, one step, new numbers; a caption per step and counters |
| `try` | the same run stops where the algorithm makes a choice and asks the learner: two answer keys (`yn`) or a tap on a box (`tap`); the answer is judged against the run itself, so every round has new numbers |
| `quiz` | one question, two to four answers (shuffled), the reason in the answer bar |
| `code` | pseudocode, ASCII, at most 8 lines of at most 149 lopix12 dots (about 21 characters) |
| `sum` | the cost in big type and two or three lines on when to use it |

The order of steps is card, card, play, try, card, quiz, code, sum, give or take. Every lesson ends on `sum`.

## How a moving step works

`src/algos.js` (units 0-2) and `src/algos2.js` (units 3-7, registered in `Algos.EXTRA`) run the real algorithm and records a frame at each step a learner should see (see the comment at
the top of that file for the frame's fields). Items carry an id, so `src/viz.js` slides a number from its place in
one frame to its place in the next; a number may move between the main row `a` and the buffer row `b`. A question
lives on the frame before the step it asks about (`ask`). `tests/algo-see.test.mjs` proves on hundreds of random
inputs that each run does what its name says and that every answer is what the next frame shows.

Units 0-2 use two drawing modes: `boxes` (squares with the number inside; searches, arrays, merge sort) and `bars`
(heights; the in-place sorts). `src/viz2.js` adds the modes of units 3-7: `list` (nodes and arrows), `stack` (a tube
beside the brackets), `hash` (ten bucket columns), `tree` (by depth, with a row below for what is written down or taken
out), `graph` (seven fixed spots, weights, distances, a strip for the queue or the order), `calls` (the call stack) and
`board` (queens). An item copied into a row (`src`) slides out of the item it came from. `boxes` also takes `idx`
(the box numbers, for the stairs table) and `ring` (the queue's boxes in a circle of indices). A box's tag says how it looks: `cmp` (ink, being compared), `key` (the one being
moved), `min` / `best` (held), `piv` (pivot, striped, with a dotted line across the bars), `done` (settled),
`out` (no longer considered), `found`.

## Rules for content

- Our own words. The order of topics and the explanations follow two open textbooks, credited in the help page:
  Pat Morin, Open Data Structures (CC BY 2.5), and Jeff Erickson, Algorithms (CC BY 4.0). Wikipedia (CC BY-SA) is
  for checking facts only; no sentence is copied from anywhere.
- Light, not exam-like: one everyday picture per idea (a recipe, a dictionary, a hand of cards), the cost as a
  shape (O(n), O(log n)), never proofs.
- Chinese and English say the same thing; check both line by line. Captions fit two lines on a 331 x 359 stage.
- `tests/e2e-algo-see.test.mjs` walks every step at 331 x 359 and 346 x 650 in both languages; run it after any
  lesson change and look at the screenshots (`SHOTS=<dir>`).

## Units 3-7: the brief, as written before they were built

Each unit is one part: new builders in `src/algos.js` (and their tests), new drawing in `src/viz.js` where the
two modes do not fit, words in `src/words.js`, lessons in `src/lessons.js`.

| unit | lessons | new drawing |
|---|---|---|
| 3 链表 / 栈 / 队列 | linked list (insert without shifting: compare with arrays), stack (matching brackets), queue (a line at a counter) | nodes with arrows; a vertical stack; a queue with front and back |
| 4 哈希表 | buckets and collisions (put names into 8 buckets by a simple hash, chain on collision; lookup is O(1) on average) | buckets as columns with chains |
| 5 树 | binary tree traversals (pre / in / post order), binary search tree (insert and search), heap / priority queue (sift up, sift down; heap sort as a recap) | a tree laid out by depth, nodes as circles with numbers |
| 6 图 | storing a graph (adjacency list), BFS, DFS, shortest path (Dijkstra on a small map), topological order (getting dressed) | a small graph with fixed node positions, edge weights |
| 7 思路 | recursion (call stack), divide and conquer (recap of merge sort), greedy (making change), dynamic programming (climbing stairs table), backtracking (4 queens) | a call stack; a DP table; a 4 x 4 board |

Questions in `try` for those units, one or two kinds each: which node comes next (traversals, BFS, DFS), which
bucket (hash), left or right (BST insert), which child swaps (heap), which distance is smallest (Dijkstra), fill
the next table cell (DP), is this square safe (queens).

The size budget: 0.1.0 is about 200 KB of the 512 KB limit; the remaining units should keep the app under 450 KB.

## Units 3-7 as built, and where they differ from the brief

All five units are in 0.1.0 (288 KB). The version stays 0.1.0: it was never in a store release on its own, so the
first release carries all eight units. Where the build differs from the brief:

- Hash tables put two-digit numbers into 10 buckets by their last digit, not names into 8 buckets by a simple hash.
  The learner can work out the bucket in their head, so the `try` question (which bucket?) is a real question.
- Divide and conquer has no `try`: it is the recap the brief asks for, merge sort played again with binary search and
  quick sort named beside it. Its questions are quizzes.
- Topological order shows the clothes as small four-tone pictures (shirt, socks, hat, trousers, coat, shoes) and asks
  "can this go on now?", with the number each one still waits for beside it.
- Greedy change also shows a coin set where greedy loses (1, 3, 4 for 6) on a card, so the lesson says when greedy is
  safe.
- Recursion asks for the value each call returns (two numbers to choose from); the stairs table asks for the next
  cell the same way.
- Queues ask which box a newcomer goes into and who is served next; the `try` hides the in and out pointers.
- Questions in units 3-7 of the tap kind may hit a bucket, a node, a place or any box of the queue, so
  `Viz.hits(g, f)` gives each mode's own targets, each at least 20 dots high and inside the picture.

`tests/algo-see.test.mjs` checks every new builder against a plain reference on hundreds of random runs (list arrows,
brackets, FIFO order, buckets, the three walks, search-tree order, the heap property, BFS and DFS order, Dijkstra
against an all-pairs check, the dressing order, n!, greedy change, the stairs and the queens).
`tests/e2e-algo-see.test.mjs` plays one lesson of each new kind by taps.

## The look (owner's review, 2026-12-11)

The first build typed small labels (min, max, a node's count, the race's names) in a 3 x 5 dot font that was hard to
read, the Replay word ran past its key, and the home icon read badly. What changed:

- Every small label is typed in the phone's font at a fixed small size (`Viz.small`, 7 rows, shrinking to 5 only
  where the space is narrow). The dot font is gone.
- The play keys are New, then three keys with drawn marks (one step, play / pause / replay as a ring with an arrow),
  then Next. Marks never overflow and need no translation; the key ids stay `one` and `toggle`.
- The Big O race draws each class as a bar with its name in a column on the left, its step count at the bar's end and
  dotted quarter lines. The growth chart draws real curves for 1, log n, n, n log n and n squared, names at their ends.
- Graphs show each place's number (distance, waits-for count) as a small ink badge on the node's corner; an unknown
  distance shows as infinity, not a dash.
- The clothes for topological order sit two to a column with bigger pictures. Shirt and coat looked alike, so the coat
  has long sleeves and buttons, and the shirt-before-coat arrow is gone (still four arrows, one order to find).
- The queens board grows to 22 dots a square and draws a bigger queen there.
- A long card on the smallest screen types its words one or two rows smaller instead of running under the Next key.
- The home icon is four bars of rising height, the middle two hollow.
- A long recap does the same: the cost line drops to 18 rows, then the words shrink, and the heading drops
  "Recap" when the lesson's name is long.
- Every unit's first lesson is open from the start (owner, 2026-12-12), drawn with a paper face like the current
  lesson, so a learner can go straight to the part they want. Done lessons keep the ink face.
- Inside a unit the lessons open one by one: a lesson opens once the one before it is done (owner, 2026-12-12, who
  could open every stone). A tap on a locked stone opens nothing; the foot says which lesson to finish first. The
  current stone is the lesson last opened if it is not done, else the one after it, so a learner who jumps to a later
  unit carries on from there. The save keeps that lesson's id as `last` (an added field; older saves read as before).
- Each animation waits on its first frame and says in two or three lines what the run will show; the filled play key
  starts it (owner, 2026-12-12: the list and hash animations ran before anyone knew what they were doing). The play step
  carries those words as its own `zh` / `en`.
- The Big O quiz asks which takes the fewest steps, not which is fastest, which read as "grows fastest". The graph
  quiz asks how many times one road is written down, not how many names the lists hold.
- Every quiz question names what it asks about (owner, 2026-12-12: "do the brackets ([)] match?" did not say whether
  it meant the top of the stack or the whole string). The bracket question says "check left to right with a stack: can
  all four be paired?"; the others now say what is counted (numbers looked at, of the 8 that must move), which tree or
  search, and what the "if" leads to. On the smallest screen a long question is typed smaller so its answers stay on
  the screen.

## What must not change

- No runtime or SDK change (lo-learn, lo-title, lo-course stay as released).
- The save key `algo-see-state` and its shape `{v: 1, prog, at, right}`; lesson ids already released.
- Units 0-2's lessons, except to fix a mistake.
