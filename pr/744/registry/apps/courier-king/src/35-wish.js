/* 单王: what the money is for. The wishes come one after the other (CK.GOALS), paid from the pocket: home in the country, and ten
   suppers in town. The house (CK.HOUSE) grows beside the old one by itself, a step or two at a year's end, from the bankbook. A wish is what it is, why, and what happened then.
   More story goes on at the end: a line in CK.GOALS, its words here, its picture in scene(). The game loop is in 40-game.js. */
var WISH = {
  roof: [T0("修老家的屋顶", "Mend the roof at home"), T0("一下雨就漏", "It leaks when it rains"), T0("爸：雨下了一夜，没漏", "Dad: it poured. All dry")],
  phone: [T0("给爸妈换部手机", "A phone for the folks"), T0("屏幕碎了两年了", "Cracked for two years"), T0("妈：看见你了，瘦了", "Mum: I see you. So thin!")],
  supper: [T0("和主播吃夜宵 {n}/10", "Supper with host {n}/10"), T0("十顿饭，够认识一个人", "Ten to know somebody"), ""],
  base: [T0("盖房：打地基", "House: the footing"), T0("老屋旁边那块空地", "The plot by the old one"), T0("爸放的第一块砖", "Dad laid the first brick")],
  ground: [T0("盖房：一楼", "House: ground floor"), T0("给爸妈住，不用爬楼", "For the folks. No stairs"), T0("爸搬了把椅子坐进去", "Dad moved a chair in")],
  upper: [T0("盖房：二楼", "House: upstairs"), T0("给你留的房间，朝南", "Your room, facing south"), T0("站在上面看得见河", "You can see the river")],
  top: [T0("盖房：封顶", "House: the roof"), T0("放鞭炮，请全村吃饭", "Crackers and a feast"), T0("全村都来了", "The whole village came")],
  tiles: [T0("盖房：贴瓷砖", "House: white tiles"), T0("大白砖，村里最亮", "Brightest for miles"), T0("路过的人都停下来看", "People stop to look")],
  yard: [T0("盖房：围院子", "House: the yard"), T0("门口要停得下电驴", "With room for the bike"), T0("盖完了，就差人回来", "Done. Now come home")],
  home: [T0("带主播回老家", "Take the host home"), T0("两张回家的票", "Two tickets"), T0("妈：快进屋，饭好了", "Mum: come in, let's eat")],
  all: [T0("心愿都了了", "Every wish came true"), T0("城里还有人不服你", "The city wants a rematch")]
};
/* what the ten suppers were about */
var TALK = [T0("原来主播白天也送外卖", "The host rides by day too"), T0("聊到路灯都灭了", "You talked till dawn"), T0("主播知道你爱多放醋", "The host knows your order"), T0("下雨了，共打一把伞", "Rain. One umbrella"),
  T0("主播也是一个人来城里", "Both came here alone"), T0("头盔上多了张贴纸", "A sticker on your helmet"), T0("老板：你俩老样子？", "Cook: the usual, you two?"), T0("一下播，先找你", "Off air, you come first"),
  T0("谁都没说要走", "Nobody said goodnight"), T0("从今天起，两个人了", "From today, a couple")];
function T0(zh, en) { return { zh: zh, en: en }; }
var FOLK = LoGame.sprite(["..00000..", ".0000000.", ".0033300.", ".0303030.", ".0333330.", "..03330..", ".0022200.", "022222220", "022222220", "022222220", "030222030", ".0022200.", "..01110..", "..01110..", "..01010..", "..01010..", "..00.00.."]);

/* the picture that goes with `n` wishes paid and `k` steps of the house: town while the suppers last, home before and after. What
   comes next is a dashed line */
var SCENE = { y: 18, h: 108 };
function scene(g, n, fresh, k) {
  g.clip(0, SCENE.y, W, SCENE.h);
  if (fresh ? n > 2 && n <= CK.LOVE : n > 1 && n < CK.LOVE) supper(g, fresh ? n - 2 : 0, n - 2); else country(g, n, k, n > CK.LOVE);
  g.clip();
}
/* `both`: the two of you are home */
function country(g, n, k, both) {
  var x, y, i, h, t = game.time, wet = n === 0, floor = 104;
  g.rect(0, 18, W, 64, wet ? DARK : MID);
  if (!wet) g.circle(24, 34, 6, PAPER, true);
  for (x = 0; x < W; x++) { h = Math.round(16 + 7 * Math.sin(x / 19 + 1) + 4 * Math.sin(x / 8)); g.rect(x, 82 - h, 1, h, wet ? INK : DARK); }
  g.rect(0, 82, W, 46, MID); for (y = 86; y < 128; y += 6) for (x = (y * 7) % 11; x < W; x += 11) g.rect(x, y, 3, 1, DARK);
  /* the old house */
  g.rect(8, 74, 42, 28, INK); g.rect(9, 75, 40, 26, wet ? MID : PAPER); g.rect(9, 95, 40, 6, DARK);
  g.rect(24, 82, 11, 19, INK); g.rect(25, 83, 9, 18, DARK); g.rect(13, 82, 7, 7, INK); g.rect(39, 82, 7, 7, INK); if (n > 0) { g.rect(14, 83, 5, 5, MID); g.rect(40, 83, 5, 5, MID); }
  for (i = 0; i < 12; i++) { g.rect(3 + i, 75 - i, 52 - i * 2, 1, INK); if (i && i < 11) for (x = 5 + i; x < 52 - i; x += 1) if (x % 4) g.rect(x, 75 - i, 1, 1, DARK); }
  if (wet) {
    g.rect(16, 68, 6, 3, MID); g.rect(34, 70, 5, 3, MID);
    for (i = 0; i < 40; i++) { x = (i * 37 + Math.floor(t * 40)) % 170; y = 18 + (i * 23 + Math.floor(t * 150)) % 110; g.rect(x, y, 1, 4, MID); }
    y = Math.floor(t * 22) % 24; g.rect(18, 76 + y, 1, 3, INK); g.rect(37, 76 + (y + 12) % 24, 1, 3, INK);
  } else { g.rect(15, 67, 8, 4, PAPER); g.rect(33, 69, 7, 4, PAPER); }
  /* the folks, in front of whichever house is theirs by now */
  if (n > 0) { x = k >= 6 ? 62 : 54; g.sprite(FOLK, x, 90, { map: [0, 1, 1, 3] }); g.sprite(FOLK, x - 11 + 21, 91, { map: [0, 2, 3, 3] }); if (n > 1 && Math.floor(t * 2) % 8) { g.rect(x + 7, 97, 5, 7, INK); g.rect(x + 8, 98, 3, 5, PAPER); } }
  if (k || n > 1) house(g, k, floor);
  /* and at last the two of you, by the gate */
  if (both) { g.sprite(FOLK, 112, 98, { map: [0, 1, 2, 3] }); g.sprite(FOLK, 122, 98, { map: [0, 1, 3, 3] }); heart(g, 119, 90 - Math.floor(t * 2) % 2, PAPER); }
}
function brick(g, x, y, w, h, tiled) {
  var i, j; g.rect(x, y, w, h, INK); g.rect(x + 1, y + 1, w - 2, h - 2, tiled ? PAPER : DARK);
  for (j = y + 4; j < y + h - 1; j += 4) { g.rect(x + 1, j, w - 2, 1, tiled ? MID : INK); if (!tiled) for (i = x + 3 + (j % 8 ? 4 : 0); i < x + w - 2; i += 8) g.rect(i, j + 1, 1, 3, INK); }
  if (tiled) for (i = x + 6; i < x + w - 2; i += 6) g.rect(i, y + 1, 1, h - 2, MID);
}
function pane(g, x, y, lit) { g.rect(x, y, 11, 11, INK); g.rect(x + 1, y + 1, 9, 9, lit ? MID : DARK); g.rect(x + 5, y + 1, 1, 9, INK); if (lit) { g.rect(x + 2, y + 2, 2, 2, PAPER); } }
function dashes(g, x, y, w, h) { var i, o = Math.floor(game.time * 8) % 6; for (i = o; i < w; i += 6) { g.rect(x + i, y, Math.min(3, w - i), 1, PAPER); g.rect(x + w - i - 1, y + h - 1, 3, 1, PAPER); } for (i = o; i < h; i += 6) { g.rect(x + w - 1, y + i, 1, Math.min(3, h - i), PAPER); g.rect(x, y + h - i - 1, 1, 3, PAPER); } }
/* `k` of the six payments are made */
function house(g, k, floor) {
  var L = 84, w = 66, i, x, tiled = k >= 5, t = game.time;
  if (k > 0) { g.rect(L - 3, floor - 3, w + 6, 5, INK); g.rect(L - 2, floor - 2, w + 4, 2, MID); }
  if (k > 1) {
    brick(g, L, floor - 27, w, 25, tiled); pane(g, L + 6, floor - 21, tiled); pane(g, L + 49, floor - 21, tiled);
    g.rect(L + 25, floor - 21, 16, 19, INK); g.rect(L + 26, floor - 20, 14, 18, k > 4 ? MID : DARK); g.rect(L + 32, floor - 20, 2, 18, INK);
    if (tiled) { g.rect(L + 21, floor - 20, 3, 14, DARK); g.rect(L + 42, floor - 20, 3, 14, DARK); }
  }
  if (k > 2) {
    brick(g, L, floor - 52, w, 26, tiled); pane(g, L + 6, floor - 47, tiled); pane(g, L + 49, floor - 47, tiled); pane(g, L + 27, floor - 47, tiled);
    g.rect(L - 2, floor - 31, w + 4, 5, INK); for (i = 0; i < w; i += 4) g.rect(L + i, floor - 30, 2, 3, tiled ? PAPER : MID);
  }
  if (k > 3) { for (i = 0; i < 9; i++) { g.rect(L - 4 + i, floor - 52 - i, w + 8 - i * 2, 1, INK); if (i && i < 8) for (x = L - 2 + i; x < L + w + 2 - i; x++) if (x % 4) g.rect(x, floor - 52 - i, 1, 1, DARK); } }
  /* not finished yet: the bars stand out of the top, and there are bricks and poles about */
  if (k > 0 && k < 4) { var top = floor - [0, 3, 27, 52][k]; for (i = 2; i < w; i += 20) g.rect(L + i, top - 6, 1, 6, INK); for (i = 0; i < 3; i++) g.rect(L - 16 + i * 2, floor - 2 - i * 3, 11 - i * 4, 2, INK); }
  if (k > 1 && k < 5) { g.rect(L + w + 4, floor - 56, 1, 56, INK); g.rect(L + w + 9, floor - 56, 1, 56, INK); for (i = 6; i < 56; i += 12) g.rect(L + w + 2, floor - i, 9, 1, INK); }
  /* what comes next */
  if (k === 0) dashes(g, L - 3, floor - 6, w + 6, 8); else if (k === 1) dashes(g, L, floor - 27, w, 25); else if (k === 2) dashes(g, L, floor - 52, w, 26); else if (k === 3) dashes(g, L - 4, floor - 61, w + 8, 10); else if (k === 4) dashes(g, L, floor - 52, w, 50); else if (k === 5) dashes(g, L - 22, floor + 4, w + 28, 12);
  if (k > 5) {
    /* the yard: a wall, a gate with two lanterns, and the bike, which stands still for once */
    g.sprite(ART.bike, L + 44, floor - 7);
    for (i = 0; i < 2; i++) { x = i ? L + 24 : 58; var len = i ? 78 : 26; g.rect(x, floor + 9, len, 11, INK); g.rect(x + 1, floor + 10, len, 8, PAPER); g.rect(x, floor + 13, len, 1, MID); }
    g.rect(L, floor + 3, 4, 17, INK); g.rect(L + 20, floor + 3, 4, 17, INK); g.rect(L - 2, floor + 1, 28, 3, INK);
    g.circle(L + 2, floor + 7, 2, PAPER, true); g.circle(L + 21, floor + 7, 2, PAPER, true);
    for (i = 0; i < 3; i++) { var a = (t * 0.7 + i / 3) % 1, cx = 40 + i * 38, cy = 34 + (i % 2) * 8, r = a * 13, q; if (a < 0.85) for (q = 0; q < 10; q++) g.rect(cx + Math.cos(q * 0.628) * r, cy + Math.sin(q * 0.628) * r, 2, 2, a < 0.6 ? PAPER : DARK); }
  }
}
/* a stall by the road at midnight: two stools, and one of them has been empty for a long time */
function heart(g, x, y, tone) { g.rect(x, y, 2, 3, tone); g.rect(x + 3, y, 2, 3, tone); g.rect(x + 1, y + 1, 3, 3, tone); g.rect(x + 2, y + 4, 1, 1, tone); }
/* somebody sitting at the table, twice the size: the head, the shoulders, and a stool under them */
function sit(g, x, map, flip) {
  var a, b, v, w = FOLK.w;
  g.rect(x + 2, 99, 14, 3, INK); g.rect(x + 4, 102, 2, 12, INK); g.rect(x + 12, 102, 2, 12, INK);
  if (map) for (b = 0; b < 12; b++) for (a = 0; a < w; a++) { v = FOLK.px[b * w + (flip ? w - 1 - a : a)]; if (v < 4) g.rect(x + a * 2, 75 + b * 2, 2, 2, map[v]); }
}
/* `met`: which supper this is, 0 while the other stool is still empty; `n` have been eaten. A stall by the road, a lit window of
   a scene in a dark town: every supper leaves one more bulb burning */
function supper(g, met, n) {
  var i, j, q, x, y, t = game.time, near = met > 9 ? 14 : met > 4 ? 6 : 0;
  g.rect(0, 18, W, 110, INK);
  for (i = 0; i < 9; i++) { x = i * 18 - 2; y = 24 + (i * 13) % 17; g.rect(x, y, 16, 90, DARK); for (j = y + 4; j < 100; j += 7) for (q = x + 3; q < x + 13; q += 5) if ((i * 5 + j * 3 + q) % 7 < 2) g.rect(q, j, 2, 3, MID); }
  if (met === 4) for (i = 0; i < 50; i++) { x = (i * 37) % 162; y = 18 + (i * 23 + Math.floor(t * 120)) % 110; g.rect(x, y, 1, 4, MID); }
  g.rect(0, 112, W, 16, DARK); g.rect(0, 112, W, 1, INK);
  /* the light under the awning */
  g.rect(24, 52, 112, 60, MID);
  g.rect(20, 40, 120, 3, INK); for (i = 0; i < 15; i++) { g.rect(20 + i * 8, 43, 8, 9, i % 2 ? PAPER : DARK); g.rect(22 + i * 8, 52, 4, 2, i % 2 ? PAPER : DARK); } g.rect(24, 52, 2, 62, INK); g.rect(134, 52, 2, 62, INK);
  for (i = 0; i < 10; i++) { x = 31 + i * 11; g.rect(x, 54, 1, 3, INK); g.rect(x - 1, 57, 3, 4, INK); if (i < n) g.rect(x - 1, 57, 3, 3, Math.floor(t * 3 + i) % 11 ? PAPER : DARK); }
  sit(g, 38 + near, [INK, DARK, DARK, PAPER]); sit(g, 104 - near, met ? [INK, DARK, PAPER, PAPER] : null, true);
  if (met > 9) for (i = 0; i < 3; i++) heart(g, 70 + i * 8, 78 - (Math.floor(t * 6) + i * 5) % 15, PAPER);
  /* the table: a bowl each, and the steam */
  g.rect(58, 95, 44, 4, INK); g.rect(59, 96, 42, 1, PAPER); g.rect(63, 99, 2, 15, INK); g.rect(95, 99, 2, 15, INK);
  for (j = 0; j < (met ? 2 : 1); j++) { x = j ? 84 : 65; g.rect(x, 89, 11, 3, INK); g.rect(x + 1, 90, 9, 2, PAPER); g.rect(x + 2, 92, 7, 3, INK); for (i = 0; i < 3; i++) { y = Math.floor(t * 8 + i * 5 + j * 3) % 12; g.rect(x + 3 + i * 2 + (y >> 2) % 2, 87 - y, 1, 2, DARK); } }
  /* a helmet and a bike each: that is how you found out */
  g.sprite(ART.bike, 3, 108); if (met) g.sprite(ART.bike, 141, 108, { flip: true });
}
