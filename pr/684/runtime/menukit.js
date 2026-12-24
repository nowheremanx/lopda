/*
 * Lo-PDA runtime: the pieces of a program's menu, shared by the built-ins (Scripts first, then Tape4), so every menu walks and
 * looks the same (decisions.md section 130): a bar of tabs that stays, with an X at its end; pages one level deep; tiles for the
 * places to go, two-line rows for what goes in and out, a key that wants a second press for what cannot be taken back.
 * Look: the .mk- block of lopda.css. No state of its own and no strings: the program brings its words.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
/* one bit a dot, 16 x 16 for the pictures and smaller for the signs; they take the colour of the words beside them */
var ICONS={
  lib:["................",".##############.",".#............#.",".#.##########.#.",".#.#........#.#.",".#.##########.#.",".#............#.",".#..##....##..#.",".#.#..#..#..#.#.",".#.#..#..#..#.#.",".#..##....##..#.",".#............#.",".#...######...#.",".##############.","................","................"],
  new:["................",".##############.",".#............#.",".#.##########.#.",".#.#........#.#.",".#.##########.#.",".#............#.",".#.........##...",".#.##......##...",".#.##......##...",".#......########",".#......########",".#.........##...",".#######...##...","...........##...","................"],
  ver:["................",".....######.....","...##......##...","..#....#.....#..","..#....#.....#..",".#.....#......#.",".#.....#......#.",".#.....#......#.",".#.....####...#.",".#............#.","..#..........#..","..#..........#..","...##......##...",".....######.....","................","................"],
  out:["................",".......##.......","......####......",".....######.....","....########....",".......##.......",".......##.......",".......##.......",".......##.......",".##....##....##.",".##..........##.",".##..........##.",".##############.",".##############.","................","................"],
  in:["................",".......##.......",".......##.......",".......##.......",".......##.......","....########....",".....######.....","......####......",".......##.......",".##..........##.",".##..........##.",".##..........##.",".##############.",".##############.","................","................"],
  undo:["................","....##..........","...##...........","..##............",".###########....",".############...","..##.......###..","...##........##.","....##.......##.",".............##.",".............##.","............###.","....#########...","....########....","................","................"],
  redo:["................","..........##....","...........##...","............##..","....###########.","...############.","..###.......##..",".##........##...",".##.......##....",".##.............",".##.............",".###............","...#########....","....########....","................","................"],
  name:["................","...........##...","..........####..",".........##.###.","........##...##.",".......##...##..","......##...##...",".....##...##....","....##...##.....","...##...##......","..##...##.......","..#...##........",".##..##.........",".#####..........",".###............","................"],
  copy:["................",".##########.....",".#........#.....",".#........#.....",".#...##########.",".#...#........#.",".#...#........#.",".#...#.######.#.",".#...#........#.",".#...#.######.#.",".#...#........#.",".#####.####...#.",".....#........#.",".....#........#.",".....##########.","................"],
  clr:["................",".........####...","........##..##..",".......##....##.","......####....#.",".....##..##..##.","....##....####..","...##......##...","..####....##....","..#######.#.....","..########......","...######.......","....####........","................",".##############.","................"],
  ai:[".......#........",".......#........","......###.......","......###.......","....#######.....",".#############..","....#######.....","......###.......","......###....#..",".......#.....#..",".......#...#####",".............#..","...#.........#..",".#####..........","...#............","................"],
  cam:["................","................",".....#####......","....##...##.....",".##############.",".#............#.",".#....####..#.#.",".#...##..##...#.",".#..##....##..#.",".#..##....##..#.",".#...##..##...#.",".#....####....#.",".#............#.",".##############.","................","................"],
  wav:["................",".......#........",".......#........",".......#....#...","...#...#....#...","...#...##...#...","...#.#.##.#.#...",".#.#.#.##.#.#.#.",".#.#.#.##.#.#.#.","...#.#.##.#.#...","...#...##...#...","...#...#....#...",".......#....#...",".......#........",".......#........","................"],
  help:["................",".....######.....","....##....##....","...##......##...","...##......##...","...........##...","..........##....","........###.....",".......##.......",".......##.......",".......##.......","................",".......##.......",".......##.......","................","................"],
  x:["..##....##","..###..###","...######.","....####..","....####..","...######.","..###..###","..##....##"],
  play:["##......","####....","######..","########","######..","####....","##......"],
  stop:["######","######","######","######","######","######"]
};
/* a picture as an SVG path of its dots: sharp at any size, and it follows the text colour when a key turns dark */
function svg(name){
  var rows=ICONS[name], d="", x, y, from;
  if(!rows) return "";
  for(y=0;y<rows.length;y++) for(x=0;x<rows[y].length;x++){
    if(rows[y].charAt(x)!=="#") continue;
    from=x; while(rows[y].charAt(x+1)==="#") x++;
    d+="M"+from+" "+y+"h"+(x-from+1)+"v1h-"+(x-from+1)+"z";
  }
  return '<svg viewBox="0 0 '+rows[0].length+' '+rows.length+'" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="'+d+'"/></svg>';
}
function make(tag, cls, text){
  var el=document.createElement(tag);
  if(cls) el.className=cls;
  if(tag==="button") el.type="button";
  if(text!=null) el.textContent=text;
  return el;
}
function icon(name){ var el=make("span","mk-icon mk-i-"+name); el.innerHTML=svg(name); return el; }
/* the bar: o = {tabs:[[key, label, name?]], on, pick(key), close(), closeLabel}. name: said aloud where the label is only a sign */
function bar(el, o){
  el.textContent=""; el.className="mk-bar";
  o.tabs.forEach(function(t){
    var b=make("button","mk-tab"+(t[0]===o.on ? " on" : ""),t[1]);
    b.setAttribute("data-tab",t[0]); b.setAttribute("aria-pressed",t[0]===o.on ? "true" : "false");
    if(t[2]) b.setAttribute("aria-label",t[2]);
    b.onclick=function(){ o.pick(t[0]); };
    el.appendChild(b);
  });
  var x=make("button","mk-x"); x.setAttribute("aria-label",o.closeLabel||""); x.appendChild(icon("x")); x.onclick=function(){ o.close(); };
  el.appendChild(x);
}
/* a small line over a group, with a rule behind it */
function cap(text){ return make("div","mk-cap",text); }
/* a place to go: picture, word, and how many are there. o = {icon, label, n?, off?, act} */
function tile(o){
  var b=make("button","mk-tile"); b.appendChild(icon(o.icon)); b.appendChild(make("span","mk-l",o.label));
  if(o.n) b.appendChild(make("i","mk-n",String(o.n)));
  b.disabled=!!o.off; if(o.act) b.onclick=function(){ o.act(b); };
  return b;
}
function tiles(list){ var el=make("div","mk-tiles"); list.forEach(function(o){ el.appendChild(o.nodeType ? o : tile(o)); }); return el; }
/* a row of two lines, a picture before them, an arrow when it leads to a page. o = {icon, t, s, page?, off?, act} */
function row(o){
  var b=make("button","mk-row"), w=make("span","mk-two");
  if(o.icon) b.appendChild(icon(o.icon));
  w.appendChild(make("b","",o.t)); if(o.s) w.appendChild(make("small","",o.s));
  b.appendChild(w); if(o.page) b.appendChild(make("i","mk-go"));
  b.disabled=!!o.off; if(o.act) b.onclick=function(){ o.act(b); };
  return b;
}
/* a plain key, picture first. o = {icon?, label, dark?, off?, act} */
function key(o){
  var b=make("button","btn mk-key"+(o.dark ? "" : " ghost"));
  if(o.icon) b.appendChild(icon(o.icon));
  b.appendChild(make("span","mk-l",o.label));
  b.disabled=!!o.off; if(o.act) b.onclick=function(){ o.act(b); };
  return b;
}
function pair(list){ var el=make("div","mk-pair"); list.forEach(function(b){ el.appendChild(b); }); return el; }
/* What cannot be taken back wants the same key twice: the first press turns it dark with the words of what is about to go, and
   three seconds without a second one turn it back. No question over the page, nothing else to find. */
function twice(b, sure, act){
  var l=b.querySelector(".mk-l")||b, was=l.textContent, timer=0;
  function calm(){ clearTimeout(timer); timer=0; l.textContent=was; b.classList.remove("sure"); }
  b.onclick=function(){
    if(timer){ calm(); act(b); return; }
    was=l.textContent; l.textContent=typeof sure==="function" ? sure() : sure; b.classList.add("sure");
    timer=setTimeout(calm,3000);
  };
  return b;
}
window.LopdaMenu={ICONS:ICONS, svg:svg, icon:icon, bar:bar, cap:cap, tile:tile, tiles:tiles, row:row, key:key, pair:pair, twice:twice};
})();
