/* 单王 with another map in it: the game's own page, with the map put in the place of its first, which day one always rides, and
   as the only town there is. The picture is made by the game's own painter; what it does not know (water and grass of any shape,
   the letters of other streets, a few more buildings) goes in beside it. For the test page only, the pocket starts with 1000
   yuan and all three rivals ride, so the shop and a full race can be tried; the store's game is not changed.
   With opts.font === "system" the street names are written with the browser's own fonts instead of the game's 8-dot letters,
   for the test page's comparison only (see withSystem below). */
function gameWith(html, map, art, opts) {
  "use strict";
  if (typeof module === "object") var withSlopes = require("./slopes.js"); else withSlopes = window.withSlopes;
  opts = opts || {};
  function put(where, text) { if (html.split(where).length !== 2) throw new Error("the game has changed: " + where); html = html.replace(where, function () { return text + where; }); }
  function swap(where, text) { if (html.split(where).length !== 2) throw new Error("the game has changed: " + where); html = html.replace(where, function () { return text; }); }
  function data(v) { return JSON.stringify(v).replace(/</g, "\\u003c"); }
  put("CK.TOWNS=[[", "CK.GEN=CK.GUOMAO=" + data(map) + ";");
  html = html.replace(/CK\.TOWNS=\[\[.*?\]\]/, 'CK.TOWNS=[["GUOMAO",1],["GEN",1]]');
  /* the test page starts with 1000 yuan in the pocket and all three rivals on the road, so the shop and a full race can be tried */
  var before = html;
  html = html.replace("var SAVE={v:4,day:1,cash:0,", "var SAVE={v:4,day:1,cash:1000,");
  if (html === before) throw new Error("the game has changed: SAVE");
  /* runs inside the game, next to its own streets: M the map, OWN the pictures it was sent with */
  function build(M, OWN, HAVE, street, tiles, walls, paving, towers) {
    function bit(s, i) { return s ? parseInt(s.charAt(i >> 2), 16) >> 3 - (i & 3) & 1 : 0; }
    return street(M, {
      ground: function (t) {
        (M.look === "old" ? tiles : paving)(t);
        for (var y = 0; y < t.H; y++) for (var x = 0; x < t.W; x++) {
          var i = y * t.W + x, k = (x + y * 5) % 17;
          if (bit(M.wet, i)) {
            var bank = x > 0 && !bit(M.wet, i - 1) || x < t.W - 1 && !bit(M.wet, i + 1) || y > 0 && !bit(M.wet, i - t.W) || y < t.H - 1 && !bit(M.wet, i + t.W);
            /* light, in long waves: the game's own dark water looks like the dark lane that warns of a bus */
            t.put(x, y, bank ? 0 : (x + (y >> 2) * 5) % 10 < 5 ? y % 4 === 0 || y % 4 === 1 && (x + (y >> 2) * 5) % 10 % 4 === 0 ? 2 : 1 : y % 4 === 1 ? 2 : 1); t.take(x, y, 1, 1);
          } else if (bit(M.green, i)) t.put(x, y, (x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0 ? 0 : 1);
        }
      },
      land: function (t) {
        /* a bridge: a rail with posts on either side, and a line across where it starts, where it ends and at its top */
        M.roads.forEach(function (r) {
          if (!r.deck) return;
          var a = M.nodes[r.a], b = M.nodes[r.b], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, half = r.ave ? 9 : r.wide ? 7 : r.path ? 3 : 5;
          for (var d = r.deck[0]; d <= r.deck[1]; d += 0.5) [-1, 1].forEach(function (s) { for (var o = 0; o < 3; o += 0.5) t.put(Math.round(a[0] + ux * d - uy * s * (half + o)), Math.round(a[1] + uy * d + ux * s * (half + o)), o < 1 ? 0 : o < 2 ? 2 : Math.floor(d) % 4 < 2 ? 2 : 0); });
          [r.deck[0], r.deck[1]].forEach(function (d) { for (var o = -half + 1; o < half; o += 0.5) if (Math.floor(o + 20) % 2) t.put(Math.round(a[0] + ux * d - uy * o), Math.round(a[1] + uy * d + ux * o), 1); });
        });
        (M.marks || []).forEach(function (m) { t.stamp(OWN[m.art] || HAVE[m.art], m.x, m.y); }); },
      fill: function (t) {
        for (var y = 0; y < t.H - 9; y += 3) for (var x = y % 2; x < t.W - 8; x += 5) if (bit(M.green, y * t.W + x) && bit(M.green, (y + 8) * t.W + x + 6) && t.free(x, y, 7, 9)) { t.tree(x, y); t.take(x - 1, y - 1, 9 + (x * 3 + y) % 5, 11); }
        for (y = 0; y < t.H; y++) for (x = 0; x < t.W; x++) if (bit(M.green, y * t.W + x)) t.take(x, y, 1, 1);
        if (M.look === "old") walls(t); else { towers(t, 20); towers(t, 16); towers(t, 13); }
      }
    });
  }
  var have = Object.keys(art.OWN).map(function (k) { return k + ":" + art.OWN[k][0]; }).join(",");
  put("function rider(g,r){", ""); html = html.replace("y=Math.round(f.y);if(m.down>0)", "y=Math.round(f.y-(m.lift||0));if(m.down>0)");
  put("M.waters.forEach(function(w){name(", "(M.words||[]).forEach(function(w){name(w[0],w[1],w[2],w[3],w[4],DARK,w[5]);});");
  var sys = opts.font === "system" ? { size: opts.size || 10, weight: opts.weight || 600, threshold: opts.threshold == null ? 0.45 : opts.threshold, ss: opts.ss || 3, slab: !!opts.slab } : null;
  put("STREETS.wuyi=street(", "(" + withSlopes + ")(CK);(" + withSystem + ")(CK," + data(sys) + ");(function(){var d=CK.day;CK.day=function(n,h,t){var r=d(n,h,t);if(r)r.who=[\"fei\",\"zhou\",\"xue\"];return r;};})();Object.keys(CK.GEN.letters||{}).forEach(function(k){CK.NAMES[k]=CK.GEN.letters[k];});STREETS.gen=(" + build + ")(CK.GEN," + data(art.ART) + ",{" + have + "},street,tiles,walls,paving,towers);");
  /* where the game paints the names of the streets: its own 8-dot letters, or with opts.font === "system" the browser's fonts */
  swap("function plates(M){", "function plates(M){if(CK.SYSFONT)return window.sysPlates(M);");
  swap("function plate(g,p){", "function plate(g,p){if(p.sys)return window.sysPlate(g,p);");
  return html;
}
/* Street names in the browser's own fonts, for the test page: each name is drawn whole (so whatever script the system can shape
   comes out as it should), cut to one bit a pixel, and laid into the map's four tones where the game would have put its 8-dot
   letters. Nothing is kept from one name to the next except the cut picture; the font itself is the device's, not the app's. */
function withSystem(CK, opt) {
  if (!opt) return;
  CK.SYSFONT = opt;
  var ALL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. ", DARK = 1, MID = 2, INK = 0;
  var size = opt.size || 10, weight = opt.weight || 600, ss = opt.ss || 3, lim = (opt.threshold == null ? 0.45 : opt.threshold) * 255;
  var font = weight + " " + (size * ss) + "px " + (opt.family || "system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans', 'Noto Sans CJK SC', 'Microsoft YaHei', sans-serif");
  var canvas = null, cache = {};
  /* one name, at one angle, as rows of runs of pixels: [x, length, x, length, ...] for each row of the tight box.
     The name is drawn ss times too big and each map pixel is the share of its own ss x ss square that the letters cover:
     at 9-10 pixels high that keeps the strokes more even than cutting the browser's own anti-aliasing at once. */
  function cut(text, ang) {
    var key = text + "|" + Math.round(ang * 180 / Math.PI), hit = cache[key]; if (hit) return hit;
    /* Latin names come from the map in the game's own letters (private-use codes), lying on their side for a road that runs down */
    var s = "", i, ch, pua = text.length > 0, lying = true;
    for (i = 0; i < text.length; i++) { ch = text.charCodeAt(i); if (ch < 0xE000) { pua = false; break; } if (ch < 0xE040) lying = false; }
    if (pua) for (i = 0; i < text.length; i++) s += ALL.charAt(text.charCodeAt(i) - 0xE000 - (lying ? 64 : 0)) || "?";
    else s = text;
    if (!canvas) canvas = document.createElement("canvas");
    var x = canvas.getContext("2d", { willReadFrequently: true });
    x.font = font;
    var tw = x.measureText(s).width / ss, ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
    var bw = Math.ceil(tw * ca + size * sa) + 8, bh = Math.ceil(tw * sa + size * ca) + 8;
    canvas.width = bw * ss; canvas.height = bh * ss;
    x = canvas.getContext("2d", { willReadFrequently: true });
    x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#000";
    x.translate(bw * ss / 2, bh * ss / 2); x.rotate(ang); x.fillText(s, 0, 0);
    var d = x.getImageData(0, 0, bw * ss, bh * ss).data, sw = bw * ss, x0 = bw, y0 = bh, x1 = -1, y1 = -1, px, py, i2, j2;
    function on(px, py) { var a = 0; for (j2 = 0; j2 < ss; j2++) for (i2 = 0; i2 < ss; i2++) a += d[((py * ss + j2) * sw + px * ss + i2) * 4 + 3]; return a >= lim * ss * ss; }
    for (py = 0; py < bh; py++) for (px = 0; px < bw; px++) if (on(px, py)) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    var out = { w: Math.max(0, x1 - x0 + 1), h: Math.max(0, y1 - y0 + 1), rows: [] };
    for (py = y0; x1 >= 0 && py <= y1; py++) {
      var row = [], run = -1;
      for (px = x0; px <= x1; px++) {
        var ink = on(px, py);
        if (ink && run < 0) run = px;
        if (!ink && run >= 0) { row.push(run - x0, px - run); run = -1; }
      }
      if (run >= 0) row.push(run - x0, x1 - run + 1);
      out.rows.push(row);
    }
    return cache[key] = out;
  }
  /* the same places the game gives its own names: the middle of a sign along its road, the small words, and the names on the water */
  window.sysPlates = function (M) {
    var out = [];
    function name(text, x, y, dx, dy, tone, ave) {
      var ang = Math.atan2(dy, dx); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang <= -Math.PI / 2) ang += Math.PI;
      out.push({ sys: 1, text: text, x: x, y: y, ang: ang, tone: tone, ave: ave, back: tone === DARK ? MID : M.rivers.length ? INK : DARK });
    }
    M.signs.forEach(function (s) {
      var a = M.nodes[s[1][0]], b = M.nodes[s[1][s[1].length - 1]], x = b[0] - a[0], y = b[1] - a[1], l = Math.sqrt(x * x + y * y), steep = Math.abs(y) > Math.abs(x);
      if ((steep ? y : x) < 0) l = -l;
      var step = Math.max(8, Math.min(10, (Math.abs(l) - 10) / s[0].length)) / l, mid = s[1].length > 2 && s[1].length % 2 ? M.nodes[s[1][s[1].length >> 1]] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      name(s[0], mid[0], mid[1], x * step, y * step, DARK, M.roads.some(function (e) { return (e.ave || e.walk) && s[1].indexOf(e.a) >= 0 && s[1].indexOf(e.b) >= 0; }));
    });
    (M.words || []).forEach(function (w) { name(w[0], w[1], w[2], w[3], w[4], DARK, w[5]); });
    M.waters.forEach(function (w) { name(w[0], w[1], w[2], w[3], w[4], MID); });
    return out;
  };
  window.sysPlate = function (g, p) {
    var b = cut(p.text, p.ang); if (!b.w) return;
    var left = Math.round(p.x - b.w / 2), top = Math.round(p.y - b.h / 2);
    if (p.ave || p.tone === MID || opt.slab) g.rect(left - 1, top - 1, b.w + 2, b.h + 2, p.back);
    for (var i = 0; i < b.rows.length; i++) { var r = b.rows[i]; for (var j = 0; j < r.length; j += 2) g.rect(left + r[j], top + i, r[j + 1], 1, p.tone); }
  };
}
if (typeof module === "object") module.exports = gameWith;
