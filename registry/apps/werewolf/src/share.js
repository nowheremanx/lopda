/* 狼人杀 / Werewolf: the picture to share after a game. MIT.
 *
 * One line said at the table and what the speaker was thinking when they said it: a werewolf's lie is the point (the
 * owner, 2026-12-23: something to post on a forum or 小红书). WWP.choose(G) picks it by rules, never by a model call:
 * a werewolf's speech with its thought, a fake seer claim first, then one that vouches for someone or calls itself
 * good, then the longest thought; a good player's speech only when no werewolf spoke. The words are quoted as said,
 * never rewritten, only cut with an ellipsis where they do not fit.
 * WWP.draw(G, pick, T) paints it in the four tones, 270 x 480, four device pixels to one (1080 x 1920), the cover at
 * the top; the text is the phone's own font drawn once, then turned into whole pixels of one tone. Only putImageData,
 * never drawImage (Safari swaps red and blue on that path, CLAUDE.md). Returns the canvas, or null.
 */
var WWP = (function () {
  "use strict";
  var W = 270, H = 480, K = 4, COVER_H = 130, URL = "nowheremanx.github.io/lopda";
  var TONES = [[0xa3, 0xad, 0x7e], [0x7d, 0x8a, 0x58], [0x4a, 0x5a, 0x32], [0x1f, 0x2a, 0x14]];
  var LIE = /好人|金水|平民|村民|民|信|预言家|good|villager|trust|seer/i;

  function choose(G) {
    var w = G.w, minds = G.minds || [], best = null, bestScore = -1;
    w.events.forEach(function (e, k) {
      if (e.k !== "speak" && e.k !== "pk" && e.k !== "last") return;
      var m = minds.filter(function (x) { return x.at === k && x.s === e.s && x.via === "ai" && x.think; })[0];
      if (!m || !e.text) return;
      var wolf = w.roles[e.s] === "wolf", score = wolf ? 100 : 0;
      if (wolf && e.claim) score += 50;
      if (wolf && LIE.test(e.text)) score += 20;
      score += Math.min(30, m.think.length / 4);
      if (score > bestScore) { bestScore = score; best = { k: k, s: e.s, role: w.roles[e.s], text: e.text, think: m.think, d: e.d, kind: e.k }; }
    });
    return best;
  }

  /* lines that fit width px at the canvas's font: Latin breaks between words, Chinese between characters, closing
     punctuation stays on its line; cut with an ellipsis after max lines */
  var TOK = /[A-Za-z0-9'\u2019.,:;!?\-]+ ?|[\s\S]/g, CLOSE = "，。、；：？！」』）,.;:?!)\u201d";
  function wrap(ctx, text, width, max) {
    var toks = String(text).match(TOK) || [], lines = [], cur = "", i;
    for (i = 0; i < toks.length; i++) {
      var t = cur + toks[i];
      if (ctx.measureText(t.replace(/\s+$/, "")).width > width && cur && CLOSE.indexOf(toks[i]) < 0) {
        lines.push(cur.replace(/\s+$/, "")); cur = toks[i];
        if (lines.length === max) break;
      } else cur = t;
    }
    if (i >= toks.length) { if (cur) lines.push(cur.replace(/\s+$/, "")); return lines; }
    lines[max - 1] = Array.from(lines[max - 1]).slice(0, -1).join("") + "\u2026";
    return lines;
  }

  function draw(G, pick, T, doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !pick) return null;
    var px = new Uint8Array(W * H), x, y;
    function rect(x0, y0, w, h, t) { for (y = y0; y < y0 + h; y++) for (x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = t; }
    var tc = doc.createElement("canvas"); tc.width = W; tc.height = H;
    var g = tc.getContext("2d");
    if (!g || !g.getImageData) return null;
    var font = "'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif";
    function use(size, bold) { g.font = (bold ? "bold " : "") + size + "px " + font; return g; }
    /* the words: drawn with the phone's font on a canvas of their own, read back, each pixel one tone or none */
    function text(str, x0, y0, size, tone, bold) {
      g.clearRect(0, 0, W, H); use(size, bold); g.textBaseline = "top"; g.fillStyle = "#1f2a14";
      g.fillText(str, x0, y0);
      var d = g.getImageData(0, 0, W, H).data;
      for (var i = 0; i < W * H; i++) if (d[i * 4 + 3] > 110) px[i] = tone;
    }
    /* the cover, framed in ink, the title in its sky; its rows below the scene are bare ink, so they stay out and the
       words get the room (the owner's call, 2026-12-23) */
    var cv = typeof WW_COVER !== "undefined" ? WW_COVER : null, cx = (W - 156) >> 1, cy = 10, ch = COVER_H;
    if (cv) {
      rect(cx - 2, cy - 2, 160, ch + 4, 3);
      for (y = 0; y < ch; y++) for (x = 0; x < 156; x++) px[(cy + y) * W + cx + x] = cv.px[y * cv.w + x];
    }
    text(T.title, cx + 8, cy + 8, 22, 0, true);
    /* who, what they said (paper in an ink frame), what they thought (ink), in the middle of the space left */
    var q = T.shareQuote || "\u300c\u300d", say = wrap(use(14), q.charAt(0) + pick.text + q.charAt(1), W - 40, 6),
      think = wrap(use(13), pick.think, W - 40, 8), sayH = say.length * 18 + 14, thH = think.length * 17 + 14,
      total = 24 + 20 + 17 + sayH + 12 + 17 + thH, top = cy + ch + 4 + Math.max(10, (H - 56 - (cy + ch + 4) - total) >> 1);
    text(fmt(T.seat, { n: pick.s + 1, name: G.names[pick.s] }) + " \u00b7 " + T.roleName[pick.role] + " \u00b7 " + fmt(T.day, { d: pick.d || 1 }), 12, top, 14, 3, true);
    top += 22;
    /* every line the picture can pick was a model's (choose() takes AI thoughts only), so it says so, with the model
       where the game knows it: the point of the picture for someone who has never seen the app */
    var ai = pick.role === "wolf" ? T.shareAi.wolf : fmt(T.shareAi.other, { role: T.roleName[pick.role] });
    if (pick.model) ai += " \u00b7 " + fmt(T.shareModel, { m: pick.model });
    var aiW = Math.min(W - 24, use(12, true).measureText(ai).width + 12);
    rect(12, top, aiW, 16, 3);
    text(ai, 18, top + 2, 12, 0, true);
    top += 22;
    text(T.shareSaid, 12, top, 12, 3, true); top += 17;
    rect(10, top, W - 20, sayH, 3); rect(12, top + 2, W - 24, sayH - 4, 0);
    say.forEach(function (l, k) { text(l, 20, top + 8 + k * 18, 14, 3); });
    top += sayH + 12;
    text(T.shareThought, 12, top, 12, 3, true); top += 17;
    rect(10, top, W - 20, thH, 3);
    think.forEach(function (l, k) { text(l, 20, top + 8 + k * 17, 13, 0); });
    /* the result and where it comes from */
    rect(0, H - 56, W, 56, 3);
    text(G.w.winner ? T.win[G.w.winner] : "", 12, H - 50, 14, 0, true);
    text("Lo-PDA \u00b7 " + T.title, 12, H - 30, 12, 1, true);
    text(URL, 12, H - 16, 12, 0, true);
    /* four device pixels to one */
    var big = doc.createElement("canvas"); big.width = W * K; big.height = H * K;
    var bg = big.getContext("2d"), img = bg.createImageData(W * K, H * K), o = img.data;
    for (y = 0; y < H * K; y++) for (x = 0; x < W * K; x++) {
      var t = TONES[px[((y / K) | 0) * W + ((x / K) | 0)]], i = (y * W * K + x) * 4;
      o[i] = t[0]; o[i + 1] = t[1]; o[i + 2] = t[2]; o[i + 3] = 255;
    }
    bg.putImageData(img, 0, 0);
    big.lopdaTones = px;
    return big;
  }
  function fmt(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); }
  return { choose: choose, draw: draw, wrap: wrap, W: W, H: H, K: K, URL: URL };
})();
