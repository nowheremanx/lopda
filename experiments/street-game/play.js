/* 单王 with another map in it: the game's own page, with the map put in the place of its first, which day one always rides, and
   as the only town there is. The picture is made by the game's own painter; what it does not know (water and grass of any shape,
   the letters of other streets, a few more buildings) goes in beside it. For the test page only, the pocket starts with 1000
   yuan and all three rivals ride, so the shop and a full race can be tried; the store's game is not changed. */
function gameWith(html, map, art) {
  "use strict";
  if (typeof module === "object") var withSlopes = require("./slopes.js"); else withSlopes = window.withSlopes;
  function put(where, text) { if (html.split(where).length !== 2) throw new Error("the game has changed: " + where); html = html.replace(where, function () { return text + where; }); }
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
  put("STREETS.wuyi=street(", "(" + withSlopes + ")(CK);(function(){var d=CK.day;CK.day=function(n,h,t){var r=d(n,h,t);if(r)r.who=[\"fei\",\"zhou\",\"xue\"];return r;};})();Object.keys(CK.GEN.letters||{}).forEach(function(k){CK.NAMES[k]=CK.GEN.letters[k];});STREETS.gen=(" + build + ")(CK.GEN," + data(art.ART) + ",{" + have + "},street,tiles,walls,paving,towers);");
  return html;
}
if (typeof module === "object") module.exports = gameWith;
