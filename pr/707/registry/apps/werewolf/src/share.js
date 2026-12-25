/* 狼人杀 / Werewolf: the picture to share after a game. MIT.
 *
 * One line said at the table and what the speaker was thinking when they said it: a werewolf's lie is the point (the
 * owner, 2026-12-23: something to post on a forum or 小红书). WWP.choose(G) picks it by rules, never by a model call:
 * a werewolf's speech with its thought, a fake seer claim first, then one that vouches for someone or calls itself
 * good, then the longest thought; a good player's speech only when no werewolf spoke. The words are quoted as said,
 * never rewritten, only cut with an ellipsis where they do not fit.
 * The player may pick another (src/game.js, the owner, 2026-12-24): any line of the game or after it, or a thought behind a
 * vote or a night's move. pick then also holds label (what stands over the first box), when (the day in words), plain (what
 * was done, not said: no quotation marks), human (the player's own line, which has no thought).
 * WWP.draw(G, pick, T) paints it at 1080 x 1920. Only the cover and the speaker's face are pixel art, whole pixels
 * enlarged; the words are the phone's own font at full size, smooth (the owner, 2026-12-24: the blown-up pixel letters
 * read badly). The four tones stay as the palette. The cover and the letters are as large as the words allow. Pixels go
 * straight onto the one canvas with putImageData and the words on top with fillText: never drawImage of a canvas (Safari
 * swaps red and blue on that path, CLAUDE.md). Returns the canvas, or null.
 */
var WWP = (function () {
  "use strict";
  var W = 1080, H = 1920, M = 72, FOOT = 196, COVER_H = 130, URL = "nowheremanx.github.io/lopda";
  var TONES = [[0xa3, 0xad, 0x7e], [0x7d, 0x8a, 0x58], [0x4a, 0x5a, 0x32], [0x1f, 0x2a, 0x14]];
  var PAPER = "#a3ad7e", MID = "#7d8a58", DARK = "#4a5a32", INK = "#1f2a14";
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

  /* "deepseek-ai/DeepSeek-V4-Flash" is DeepSeek-V4-Flash to a reader: the part before the slash is the seller's */
  function modelName(m) { return String(m || "").split("/").pop(); }

  /* the sizes to try, the largest first: the cover's pixels, then the two texts */
  var SIZES = [[6, 46, 42], [5, 46, 42], [5, 42, 38], [4, 42, 38], [4, 38, 34], [3, 36, 32]];

  function draw(G, pick, T, doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !pick) return null;
    var c = doc.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d");
    if (!g || !g.fillText || !g.createImageData) return null;
    var font = "-apple-system,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif";
    function use(size, bold) { g.font = (bold ? "bold " : "") + size + "px " + font; return g; }
    function rect(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
    function text(str, x, y, size, col, bold) { use(size, bold); g.textBaseline = "middle"; g.fillStyle = col; g.fillText(str, x, y); }
    /* one line that must fit width: smaller first, then cut */
    function line(str, x, y, size, min, width, col, bold) {
      while (size > min && use(size, bold).measureText(str).width > width) size -= 2;
      use(size, bold);
      if (g.measureText(str).width > width) {
        var cs = Array.from(str);
        while (cs.length && g.measureText(cs.join("") + "\u2026").width > width) cs.pop();
        str = cs.join("") + "\u2026";
      }
      text(str, x, y, size, col, bold);
    }
    /* a small picture of tone indices (0 paper .. 3 ink, below 0 left alone), k x k pixels to one */
    function pixels(px, w, h, x0, y0, k, bg) {
      var img = g.createImageData(w * k, h * k), o = img.data;
      for (var y = 0; y < h * k; y++) for (var x = 0; x < w * k; x++) {
        var v = px[((y / k) | 0) * w + ((x / k) | 0)], t = TONES[v < 0 || v == null ? bg : v], i = (y * w * k + x) * 4;
        o[i] = t[0]; o[i + 1] = t[1]; o[i + 2] = t[2]; o[i + 3] = 255;
      }
      g.putImageData(img, x0, y0);
    }
    var q = T.shareQuote || "\u300c\u300d", said = pick.plain ? pick.text : q.charAt(0) + pick.text + q.charAt(1), inW = W - M * 2 - 72, room = H - FOOT, z, L;
    for (z = 0; z < SIZES.length; z++) {
      var S = SIZES[z], last = z === SIZES.length - 1;
      L = { k: S[0], a: S[1], b: S[2], say: wrap(use(S[1]), said, inW, last ? 8 : 99) };
      L.la = Math.round(S[1] * 1.45); L.lb = Math.round(S[2] * 1.45);
      L.cover = COVER_H * S[0] + 12; L.sayH = L.say.length * L.la + 56;
      var rest = L.cover + 36 + 112 + 28 + 60 + 32 + 50 + L.sayH + (pick.think ? 30 + 50 + 56 : 0);
      /* at the smallest sizes the thought is cut to the lines there is room for */
      L.think = pick.think ? wrap(use(S[2]), pick.think, inW, last ? Math.max(1, Math.floor((room - 72 - rest) / L.lb)) : 99) : [];
      L.thH = L.think.length * L.lb + 56; L.total = rest + L.think.length * L.lb;
      if (L.total + 72 <= room) break;
    }
    rect(0, 0, W, H, PAPER);
    var top = Math.max(36, Math.round((room - L.total) / 2)), i;
    /* the cover, framed in ink, the title in its sky; its rows below the scene are bare ink, so they stay out */
    var cv = typeof WW_COVER !== "undefined" ? WW_COVER : null, cw = 156 * L.k, cx = (W - cw) >> 1;
    rect(cx - 6, top, cw + 12, L.cover, INK);
    if (cv) pixels(cv.px, cv.w, COVER_H, cx, top + 6, L.k, 3);
    text(T.title, cx + 9 * L.k, top + 6 + 21 * L.k, (T.title.length > 4 ? 17 : 24) * L.k, PAPER, true);
    top += L.cover + 36;
    /* who: the face from the table, the name, the role and the day */
    var fx = M;
    if (typeof WW_FACE === "function" && G.faces && G.faces[pick.s] != null) {
      /* a face counts its tones from ink (0) to paper (3) */
      pixels(Array.prototype.map.call(WW_FACE(G.faces[pick.s]), function (t) { return t < 0 ? -1 : 3 - t; }), 16, 16, M, top, 7, 0);
      fx = M + 112 + 28;
    }
    line(fmt(T.seat, { n: pick.s + 1, name: G.names[pick.s] }), fx, top + 32, 52, 40, W - M - fx, INK, true);
    line(T.roleName[pick.role] + " \u00b7 " + (pick.when || fmt(T.day, { d: pick.d || 1 })), fx, top + 88, 38, 30, W - M - fx, DARK, false);
    top += 112 + 28;
    /* a line that was a model's says so (a line of the player's own says that), with the model
       where the game knows it: the point of the picture for someone who has never seen the app */
    var ai = pick.human ? fmt(T.shareAi.human, { role: T.roleName[pick.role] }) : pick.role === "wolf" ? T.shareAi.wolf : fmt(T.shareAi.other, { role: T.roleName[pick.role] }), size = 34;
    if (pick.model && !pick.human) ai += " \u00b7 " + modelName(pick.model);
    while (size > 24 && use(size, true).measureText(ai).width > W - M * 2 - 48) size -= 2;
    rect(M, top, Math.min(W - M * 2, Math.ceil(use(size, true).measureText(ai).width) + 48), 60, INK);
    line(ai, M + 24, top + 31, size, 24, W - M * 2 - 48, PAPER, true);
    top += 60 + 32;
    text(pick.label || T.shareSaid, M, top + 18, 34, DARK, true); top += 50;
    rect(M, top, W - M * 2, L.sayH, INK); rect(M + 5, top + 5, W - M * 2 - 10, L.sayH - 10, PAPER);
    for (i = 0; i < L.say.length; i++) text(L.say[i], M + 36, top + 28 + (i + 0.5) * L.la, L.a, INK, false);
    top += L.sayH + 30;
    if (pick.think) { text(T.shareThought, M, top + 18, 34, DARK, true); top += 50; rect(M, top, W - M * 2, L.thH, INK); }
    for (i = 0; i < L.think.length; i++) text(L.think[i], M + 36, top + 28 + (i + 0.5) * L.lb, L.b, PAPER, false);
    /* the result and where it comes from */
    rect(0, H - FOOT, W, FOOT, INK);
    line(G.w.winner ? T.win[G.w.winner] : "", M, H - FOOT + 58, 46, 32, W - M * 2, PAPER, true);
    text("Lo-PDA \u00b7 " + T.title, M, H - 58, 34, MID, true);
    use(34, true); g.textAlign = "right"; text(URL, W - M, H - 58, 34, PAPER, true); g.textAlign = "left";
    return c;
  }
  function fmt(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); }
  return { choose: choose, draw: draw, wrap: wrap, modelName: modelName, W: W, H: H, URL: URL };
})();
