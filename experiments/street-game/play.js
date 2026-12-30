/* 单王 with another map in it: the game's own page, with the map put in the place of its first, which day one always rides, and
   as the only town there is. The picture is made by the game's own painter (STREETS.away). For the test page only, the pocket starts with 1000
   yuan and all three rivals ride, so the shop and a full race can be tried; the store's game is not changed. */
function gameWith(html, map) {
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
  /* since 0.18.0 the game rides real streets itself (去别处骑): it paints such a map, writes its signs and lifts a rider on a bridge */
  put("var TRIP=(function(){", "(" + withSlopes + ")(CK);(function(){var d=CK.day;CK.day=function(n,h,t){var r=d(n,h,t);if(r)r.who=[\"fei\",\"zhou\",\"xue\"];return r;};})();STREETS.gen=STREETS.away(CK.GEN);");
  return html;
}
if (typeof module === "object") module.exports = gameWith;
