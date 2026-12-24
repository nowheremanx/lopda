/*
 * Lo-PDA runtime: the shared parts of a program's menu (docs/decisions.md section 129): a bar of flat tabs on top, one page
 * under it, sub-pages one level deep with a back key, and a few kinds of rows. The tape machine is the first to use it.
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
 *   LP.menu.twice(button, label, fn)                 what cannot be undone: the first press only asks again, on the button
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

var ICONS={
  "lib":[16,16,"M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h10v1h-10zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h10v1h-10zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM4 7h2v1h-2zM10 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM3 8h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM6 9h1v1h-1zM9 9h1v1h-1zM12 9h1v1h-1zM14 9h1v1h-1zM1 10h1v1h-1zM4 10h2v1h-2zM10 10h2v1h-2zM14 10h1v1h-1zM1 11h1v1h-1zM14 11h1v1h-1zM1 12h1v1h-1zM5 12h6v1h-6zM14 12h1v1h-1zM1 13h14v1h-14z"],
  "ver":[16,16,"M5 1h6v1h-6zM3 2h2v1h-2zM11 2h2v1h-2zM2 3h1v1h-1zM7 3h1v1h-1zM13 3h1v1h-1zM2 4h1v1h-1zM7 4h1v1h-1zM13 4h1v1h-1zM1 5h1v1h-1zM7 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM7 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM7 7h1v1h-1zM14 7h1v1h-1zM1 8h1v1h-1zM7 8h4v1h-4zM14 8h1v1h-1zM1 9h1v1h-1zM14 9h1v1h-1zM2 10h1v1h-1zM13 10h1v1h-1zM2 11h1v1h-1zM13 11h1v1h-1zM3 12h2v1h-2zM11 12h2v1h-2zM5 13h6v1h-6z"],
  "out":[16,16,"M7 1h2v1h-2zM6 2h4v1h-4zM5 3h6v1h-6zM4 4h8v1h-8zM7 5h2v1h-2zM7 6h2v1h-2zM7 7h2v1h-2zM7 8h2v1h-2zM1 9h2v1h-2zM7 9h2v1h-2zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM1 12h14v1h-14zM1 13h14v1h-14z"],
  "in":[16,16,"M7 1h2v1h-2zM7 2h2v1h-2zM7 3h2v1h-2zM7 4h2v1h-2zM4 5h8v1h-8zM5 6h6v1h-6zM6 7h4v1h-4zM7 8h2v1h-2zM1 9h2v1h-2zM13 9h2v1h-2zM1 10h2v1h-2zM13 10h2v1h-2zM1 11h2v1h-2zM13 11h2v1h-2zM1 12h14v1h-14zM1 13h14v1h-14z"],
  "clr":[16,16,"M9 1h4v1h-4zM8 2h2v1h-2zM12 2h2v1h-2zM7 3h2v1h-2zM13 3h2v1h-2zM6 4h4v1h-4zM14 4h1v1h-1zM5 5h2v1h-2zM9 5h2v1h-2zM13 5h2v1h-2zM4 6h2v1h-2zM10 6h4v1h-4zM3 7h2v1h-2zM11 7h2v1h-2zM2 8h4v1h-4zM10 8h2v1h-2zM2 9h7v1h-7zM10 9h1v1h-1zM2 10h8v1h-8zM3 11h6v1h-6zM4 12h4v1h-4zM1 14h14v1h-14z"],
  "ai":[16,16,"M7 0h1v1h-1zM7 1h1v1h-1zM6 2h3v1h-3zM6 3h3v1h-3zM4 4h7v1h-7zM1 5h13v1h-13zM4 6h7v1h-7zM6 7h3v1h-3zM6 8h3v1h-3zM13 8h1v1h-1zM7 9h1v1h-1zM13 9h1v1h-1zM7 10h1v1h-1zM11 10h5v1h-5zM13 11h1v1h-1zM3 12h1v1h-1zM13 12h1v1h-1zM1 13h5v1h-5zM3 14h1v1h-1z"],
  "undo":[16,16,"M4 1h2v1h-2zM3 2h2v1h-2zM2 3h2v1h-2zM1 4h11v1h-11zM1 5h12v1h-12zM2 6h2v1h-2zM11 6h3v1h-3zM3 7h2v1h-2zM13 7h2v1h-2zM4 8h2v1h-2zM13 8h2v1h-2zM13 9h2v1h-2zM13 10h2v1h-2zM12 11h3v1h-3zM4 12h9v1h-9zM4 13h8v1h-8z"],
  "redo":[16,16,"M10 1h2v1h-2zM11 2h2v1h-2zM12 3h2v1h-2zM4 4h11v1h-11zM3 5h12v1h-12zM2 6h3v1h-3zM12 6h2v1h-2zM1 7h2v1h-2zM11 7h2v1h-2zM1 8h2v1h-2zM10 8h2v1h-2zM1 9h2v1h-2zM1 10h2v1h-2zM1 11h3v1h-3zM3 12h9v1h-9zM4 13h8v1h-8z"],
  "new":[16,16,"M1 1h14v1h-14zM1 2h1v1h-1zM14 2h1v1h-1zM1 3h1v1h-1zM3 3h10v1h-10zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM1 5h1v1h-1zM3 5h10v1h-10zM14 5h1v1h-1zM1 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM11 7h2v1h-2zM1 8h1v1h-1zM3 8h2v1h-2zM11 8h2v1h-2zM1 9h1v1h-1zM3 9h2v1h-2zM11 9h2v1h-2zM1 10h1v1h-1zM8 10h8v1h-8zM1 11h1v1h-1zM8 11h8v1h-8zM1 12h1v1h-1zM11 12h2v1h-2zM1 13h7v1h-7zM11 13h2v1h-2zM11 14h2v1h-2z"],
  "copy":[16,16,"M1 1h10v1h-10zM1 2h1v1h-1zM10 2h1v1h-1zM1 3h1v1h-1zM10 3h1v1h-1zM1 4h1v1h-1zM5 4h10v1h-10zM1 5h1v1h-1zM5 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM5 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM5 7h1v1h-1zM7 7h6v1h-6zM14 7h1v1h-1zM1 8h1v1h-1zM5 8h1v1h-1zM14 8h1v1h-1zM1 9h1v1h-1zM5 9h1v1h-1zM7 9h6v1h-6zM14 9h1v1h-1zM1 10h1v1h-1zM5 10h1v1h-1zM14 10h1v1h-1zM1 11h5v1h-5zM7 11h4v1h-4zM14 11h1v1h-1zM5 12h1v1h-1zM14 12h1v1h-1zM5 13h1v1h-1zM14 13h1v1h-1zM5 14h10v1h-10z"],
  "name":[16,16,"M11 1h2v1h-2zM10 2h4v1h-4zM9 3h2v1h-2zM12 3h3v1h-3zM8 4h2v1h-2zM13 4h2v1h-2zM7 5h2v1h-2zM12 5h2v1h-2zM6 6h2v1h-2zM11 6h2v1h-2zM5 7h2v1h-2zM10 7h2v1h-2zM4 8h2v1h-2zM9 8h2v1h-2zM3 9h2v1h-2zM8 9h2v1h-2zM2 10h2v1h-2zM7 10h2v1h-2zM2 11h1v1h-1zM6 11h2v1h-2zM1 12h2v1h-2zM5 12h2v1h-2zM1 13h5v1h-5zM1 14h3v1h-3z"],
  "cam":[16,16,"M5 2h5v1h-5zM4 3h2v1h-2zM9 3h2v1h-2zM1 4h14v1h-14zM1 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM6 6h4v1h-4zM12 6h1v1h-1zM14 6h1v1h-1zM1 7h1v1h-1zM5 7h2v1h-2zM9 7h2v1h-2zM14 7h1v1h-1zM1 8h1v1h-1zM4 8h2v1h-2zM10 8h2v1h-2zM14 8h1v1h-1zM1 9h1v1h-1zM4 9h2v1h-2zM10 9h2v1h-2zM14 9h1v1h-1zM1 10h1v1h-1zM5 10h2v1h-2zM9 10h2v1h-2zM14 10h1v1h-1zM1 11h1v1h-1zM6 11h4v1h-4zM14 11h1v1h-1zM1 12h1v1h-1zM14 12h1v1h-1zM1 13h14v1h-14z"],
  "x":[10,8,"M2 0h2v1h-2zM8 0h2v1h-2zM2 1h3v1h-3zM7 1h3v1h-3zM3 2h6v1h-6zM4 3h4v1h-4zM4 4h4v1h-4zM3 5h6v1h-6zM2 6h3v1h-3zM7 6h3v1h-3zM2 7h2v1h-2zM8 7h2v1h-2z"],
  "play":[8,7,"M0 0h2v1h-2zM0 1h4v1h-4zM0 2h6v1h-6zM0 3h8v1h-8zM0 4h6v1h-6zM0 5h4v1h-4zM0 6h2v1h-2z"],
  "stop":[6,6,"M0 0h6v1h-6zM0 1h6v1h-6zM0 2h6v1h-6zM0 3h6v1h-6zM0 4h6v1h-6zM0 5h6v1h-6z"]
};

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function icon(name){
  var d=ICONS[name], box=el("span");
  if(!d) return box;
  box.innerHTML='<svg class="mn-i" aria-hidden="true" viewBox="0 0 '+d[0]+" "+d[1]+'"><path d="'+d[2]+'"/></svg>';
  return box.firstChild;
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
function twice(b,label,fn){
  b.onclick=function(e){
    if(e && e.stopPropagation) e.stopPropagation();
    if(b.getAttribute("data-armed")){ fn(); return; }
    b.setAttribute("data-armed","1");
    b.classList.add("armed");
    var t=b.querySelector(".mn-label")||b;
    t.textContent=label;
  };
  return b;
}

LP.menu={icon:icon, bar:bar, head:head, page:page, cap:cap, hint:hint, row:row, btn:btn, tiles:tiles, item:item, seg:seg,
  field:field, step:step, twice:twice, ICONS:ICONS};
})();
