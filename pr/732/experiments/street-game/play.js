/* 单王 with another map in it: the game's own page, with the map put in the place of its first, which day one always rides, and
   as the only town there is. The picture is made by the game's own painter; what it does not know (water and grass of any shape,
   the letters of other streets, a few more buildings) goes in beside it. */
function gameWith(html, map, art) {
  "use strict";
  function put(where, text) { if (html.split(where).length !== 2) throw new Error("the game has changed: " + where); html = html.replace(where, function () { return text + where; }); }
  function data(v) { return JSON.stringify(v).replace(/</g, "\\u003c"); }
  put("CK.TOWNS=[[", "CK.GEN=CK.GUOMAO=" + data(map) + ";");
  html = html.replace(/CK\.TOWNS=\[\[.*?\]\]/, 'CK.TOWNS=[["GUOMAO",1],["GEN",1]]');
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
            t.put(x, y, bank ? 2 : y % 3 === 0 && k < 5 ? k === 2 ? 2 : 1 : 0); t.take(x, y, 1, 1);
          } else if (bit(M.green, i)) t.put(x, y, (x * 7 + y * 5) % 23 === 0 || (x * 5 + y * 11) % 31 === 0 ? 0 : 1);
        }
      },
      land: function (t) { (M.marks || []).forEach(function (m) { t.stamp(OWN[m.art] || HAVE[m.art], m.x, m.y); }); },
      fill: function (t) {
        for (var y = 0; y < t.H - 9; y += 3) for (var x = y % 2; x < t.W - 8; x += 5) if (bit(M.green, y * t.W + x) && bit(M.green, (y + 8) * t.W + x + 6) && t.free(x, y, 7, 9)) { t.tree(x, y); t.take(x - 1, y - 1, 9 + (x * 3 + y) % 5, 11); }
        for (y = 0; y < t.H; y++) for (x = 0; x < t.W; x++) if (bit(M.green, y * t.W + x)) t.take(x, y, 1, 1);
        if (M.look === "old") walls(t); else { towers(t, 20); towers(t, 16); towers(t, 13); }
      }
    });
  }
  var have = Object.keys(art.OWN).map(function (k) { return k + ":" + art.OWN[k][0]; }).join(",");
  put("STREETS.wuyi=street(", "Object.keys(CK.GEN.letters||{}).forEach(function(k){CK.NAMES[k]=CK.GEN.letters[k];});STREETS.gen=(" + build + ")(CK.GEN," + data(art.ART) + ",{" + have + "},street,tiles,walls,paving,towers);");
  return html;
}
if (typeof module === "object") module.exports = gameWith;
