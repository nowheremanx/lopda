/*
 * Lo-PDA runtime: the shared parts of a program's menu (docs/decisions.md section 132): a bar of flat tabs on top, one page
 * under it, sub-pages one level deep with a back key, and a few kinds of rows. The tape machine and Scripts use it.
 *
 *   LP.menu.bar(tabs, on, pick, close, closeLabel)   tabs [{id, label}]; the chosen one is ink; the cross closes
 *   LP.menu.head(title, right, back, backLabel)      a sub-page's title row
 *   LP.menu.page()                                   the scrolling part under either
 *   LP.menu.cap(text)                                a small caption with a rule
 *   LP.menu.row(children)                            things side by side, equal widths
 *   LP.menu.btn({label, icon, main, fn, act, id, off})
 *   LP.menu.tiles([{icon, label, badge, fn, act, off}])      three to a row
 *   LP.menu.item({icon, title, small, right, on, fn, act})   a full-width row; without `right` it carries an arrow
 *   LP.menu.seg([{label, small, on, fn, act, aria, off}])    one choice out of a few
 *   LP.menu.field(label, control)                    a setting: its name at the left, its control at the right
 *   LP.menu.step({value, id, minus, plus, minusLabel, plusLabel, bind})
 *   LP.menu.twice(button, label, fn)                 what cannot be undone: the first press only asks again, on the button;
 *                                                    a key of the page itself (kept over a language change) gives label as a function
 *   LP.menu.hint(text)
 *   LP.menu.icon(name)                               a 16 x 16 pixel drawing in the text's colour
 *
 * The rules that go with it: a thing that can be undone is done at once and says how to undo it; a thing that cannot be
 * is pressed twice; a page is never more than one level below its tab; the bar and the tape stay where they are.
 * `act` becomes data-act, the name tests and other code find a control by, whatever it says in either language.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP;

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
  return '<svg class="mn-i mn-i-'+name+'" viewBox="0 0 '+rows[0].length+' '+rows.length+'" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="'+d+'"/></svg>';
}
function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function icon(name){
  var box=el("span");
  box.innerHTML=svg(name);
  return box.firstChild || box;
}
function button(cls,o){
  var b=el("button",cls);
  b.type="button";
  if(o.act) b.setAttribute("data-act",o.act);
  if(o.id) b.id=o.id;
  if(o.aria) b.setAttribute("aria-label",o.aria);
  if(o.off) b.disabled=true;
  if(o.fn) b.onclick=o.fn;
  return b;
}
function bar(tabs,on,pick,close,closeLabel){
  var box=el("div","mn-bar"), i;
  function tab(t){
    var b=button("mn-tab"+(t.id===on?" on":""),{act:"tab-"+t.id, aria:t.aria, fn:function(){ pick(t.id); }});
    b.textContent=t.label;
    b.setAttribute("aria-pressed",t.id===on?"true":"false");
    box.appendChild(b);
  }
  for(i=0;i<tabs.length;i++) tab(tabs[i]);
  var x=button("mn-x",{act:"close", aria:closeLabel, fn:close});
  x.appendChild(icon("x"));
  box.appendChild(x);
  return box;
}
function head(title,right,back,backLabel){
  var box=el("div","mn-head"), b=button("mn-back",{act:"back", aria:backLabel, fn:back});
  b.textContent="\u25c0";
  box.appendChild(b);
  box.appendChild(el("h2","mn-title",title));
  if(right) box.appendChild(el("span","mn-right",right));
  return box;
}
function page(){ return el("div","mn-page"); }
function cap(text){ return el("p","mn-cap",text); }
function hint(text){ return el("p","mn-hint",text); }
function row(children){
  var box=el("div","mn-row"), i;
  for(i=0;i<children.length;i++) if(children[i]) box.appendChild(children[i]);
  return box;
}
function btn(o){
  var b=button("mn-btn"+(o.main?" main":""),o);
  if(o.icon) b.appendChild(icon(o.icon));
  b.appendChild(el("span","mn-label",o.label));
  return b;
}
function tiles(list){
  var box=el("div","mn-tiles"), i, b, t;
  for(i=0;i<list.length;i++){
    t=list[i];
    b=button("mn-tile",t);
    b.appendChild(icon(t.icon));
    b.appendChild(el("span","mn-label",t.label));
    if(t.badge) b.appendChild(el("i","mn-badge",t.badge));
    box.appendChild(b);
  }
  return box;
}
function item(o){
  var b=button("mn-item"+(o.on?" on":""),o), t=el("span","mn-two");
  if(o.icon) b.appendChild(icon(o.icon));
  t.appendChild(el("b","",o.title));
  if(o.small) t.appendChild(el("small","",o.small));
  b.appendChild(t);
  b.appendChild(el("span","mn-end",o.right!=null ? o.right : "\u25b6"));
  if(o.on!=null) b.setAttribute("aria-pressed",o.on?"true":"false");
  return b;
}
function seg(list){
  var box=el("div","mn-seg"), i, b, s;
  for(i=0;i<list.length;i++){
    s=list[i];
    b=button("mn-opt"+(s.on?" on":""),s);
    b.appendChild(el("span","mn-label",s.label));
    if(s.small) b.appendChild(el("small","",s.small));
    b.setAttribute("aria-pressed",s.on?"true":"false");
    box.appendChild(b);
  }
  return box;
}
function field(label,control){
  var box=el("div","mn-field");
  box.appendChild(el("span","mn-name",label));
  box.appendChild(control);
  return box;
}
function step(o){
  var box=el("div","mn-step"), a=button("mn-pm",{act:o.act && o.act+"-minus", aria:o.minusLabel}),
    b=button("mn-pm",{act:o.act && o.act+"-plus", aria:o.plusLabel}), v=el("span","mn-val",o.value);
  a.textContent="\u2212"; b.textContent="+";
  if(o.id) v.id=o.id;
  /* bind(button, fn): the program's own press-and-hold repeat */
  if(o.bind){ o.bind(a,o.minus); o.bind(b,o.plus); }
  else { a.onclick=o.minus; b.onclick=o.plus; }
  box.appendChild(a); box.appendChild(v); box.appendChild(b);
  return box;
}
/* What cannot be taken back wants the same key twice: the first press turns it dark with the words of what is about to go,
   and three seconds without a second one turn it back. */
function twice(b,label,fn){
  var t=b.querySelector(".mn-label")||b, was="", timer=0;
  function calm(){ clearTimeout(timer); timer=0; t.textContent=was; b.classList.remove("armed"); }
  b.onclick=function(e){
    if(e && e.stopPropagation) e.stopPropagation();
    if(timer){ calm(); fn(); return; }
    was=t.textContent; t.textContent=typeof label==="function" ? label() : label; b.classList.add("armed");
    timer=setTimeout(calm,3000);
  };
  return b;
}

LP.menu={icon:icon, svg:svg, bar:bar, head:head, page:page, cap:cap, hint:hint, row:row, btn:btn, tiles:tiles, item:item, seg:seg,
  field:field, step:step, twice:twice, ICONS:ICONS};
})();
