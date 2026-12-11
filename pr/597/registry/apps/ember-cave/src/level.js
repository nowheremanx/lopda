/* Ember Cave: the one level. MIT License. Copyright (c) 2026 Haowei Wu.
   Nine rows of 16 px tiles, the world's 144 px height. The map is written in blocks of 20 columns so each stretch
   of the cave reads as a picture; they are joined row by row at load.
     #  rock            .  air
     P  where you start  K  campfire (checkpoint)   T  wall torch      d  dripping water
     s  slime            b  bat                      B  barrel          F  flame vent (in the floor)
     c  coin             h  heart                    C  the chest at the end
   Things stand on the bottom of their tile (feet at the tile's lower edge); a bat hangs in the middle of its tile. */
var LEVEL = (function () {
  var BLOCKS = [
    [ /* the way in: a torch, three coins to jump for, the first slime */
      "####################",
      "#...................",
      "#...................",
      "#..........c.c.c....",
      "#..T................",
      "#...................",
      "#.P...........s.....",
      "####################",
      "####################"
    ],
    [ /* a step, a pit with a bat over it, a drip */
      "####################",
      "....................",
      ".........b..........",
      "....................",
      ".........c..........",
      "......##............",
      "....s.##.........d..",
      "########...#########",
      "########...#########"
    ],
    [ /* the campfire, then a barrel among slimes */
      "####################",
      "....................",
      "....................",
      "....................",
      ".....T..............",
      "....................",
      "..K......s.B.s..s...",
      "####################",
      "####################"
    ],
    [ /* two flame vents with coins over them, a heart on a ledge */
      "####################",
      "....................",
      "....................",
      "...............h....",
      "....c.....c...###...",
      "....................",
      "..........d.........",
      "####F#####F#########",
      "####################"
    ],
    [ /* a high shelf and two bats, then the long drop */
      "####################",
      "....................",
      "........b.......b...",
      "....................",
      "..########..........",
      "..########......c...",
      "..########.s........",
      "####################",
      "####################"
    ],
    [ /* the last room and the chest */
      "####################",
      "...................#",
      "...................#",
      "...................#",
      "...T...........T...#",
      "...................#",
      "..s.......C........#",
      "####################",
      "####################"
    ]
  ];
  var ROWS = 9, TILE = 16, rows = [];
  for (var r = 0; r < ROWS; r++) {
    var line = "";
    for (var b = 0; b < BLOCKS.length; b++) line += BLOCKS[b][r];
    rows.push(line);
  }
  var cols = rows[0].length, things = [];
  for (r = 0; r < ROWS; r++) for (var c = 0; c < cols; c++) {
    var ch = rows[r].charAt(c);
    if (ch === "#" || ch === ".") continue;
    things.push({ ch: ch, x: c * TILE + TILE / 2, y: ch === "b" ? r * TILE + TILE / 2 : (r + 1) * TILE, col: c, row: r });
    /* a vent is rock with a slot in it; everything else stands in air */
    rows[r] = rows[r].slice(0, c) + (ch === "F" ? "F" : ".") + rows[r].slice(c + 1);
  }
  function solidAt(tx, ty) {
    if (tx < 0 || tx >= cols) return true;
    if (ty < 0) return true;
    if (ty >= ROWS) return false;   /* below the map: the pits go on down */
    var ch = rows[ty].charAt(tx);
    return ch === "#" || ch === "F";
  }
  return { rows: rows, cols: cols, ROWS: ROWS, TILE: TILE, width: cols * TILE, height: ROWS * TILE, things: things, solid: solidAt };
})();
