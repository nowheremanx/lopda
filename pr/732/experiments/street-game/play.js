/* 单王 with another map in it: the game's own page, with the map put in the place of its first, which day one
   always rides, and as the only town there is. */
function gameWith(html, map) {
  "use strict";
  function put(where, text) { if (html.split(where).length !== 2) throw new Error("the game has changed: " + where); html = html.replace(where, function () { return text + where; }); }
  var json = JSON.stringify(map).replace(/</g, "\\u003c");
  put("CK.TOWNS=[[", "CK.GEN=CK.GUOMAO=" + json + ";");
  html = html.replace(/CK\.TOWNS=\[\[.*?\]\]/, 'CK.TOWNS=[["GUOMAO",1],["GEN",1]]');
  put("STREETS.bund=street(", "STREETS.gen=street(CK.GEN,{ground:paving,land:function(t){},fill:function(t){towers(t,20);}});");
  return html;
}
if (typeof module === "object") module.exports = gameWith;
