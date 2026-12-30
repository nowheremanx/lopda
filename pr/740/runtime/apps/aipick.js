/*
 * Lo-PDA built-in part: the sheet on which a program that sends the player's own words says so, and the player picks the AI
 * line for it (decisions.md section 155). Two built-ins do: 问问 ("notes") and the pet ("pet"); and every store app that says in
 * its manifest what personal things it sends ("app:<id>", section 156), whose own words the sheet shows as the author's.
 * Generic ones (scripts, Tape4, the other store apps) follow the default line and never come here.
 *
 * One sheet for all three ways in (the program's first use, the program's own row, Settings -> AI 线路 -> 谁用哪条), so what
 * is sent is said in one place: strings.js aipick.<use>.when / .out / .not. Those words are a promise. A change to what
 * runtime/notesask.js or petsim.js aiPrompt() sends changes them, in both languages, and raises TOLD in ailines.js, which
 * asks everyone again. tests/aipick.test.mjs holds the pet's words to its prompt field by field.
 *
 * LP.aiPick.open(use, {done, back, auto}):
 *   done(state)   the sheet closed: "ready", "off", or "" (left without an answer: nothing changed, nothing is sent)
 *   back()        shows the program again after a visit to Settings for a first line; the sheet then opens once more
 *   again         false: back() starts the program over (a store app), so the sheet waits to be asked for
 *   auto          it opened by itself: leaving it without an answer is remembered, so it does so once
 * Nothing is chosen for the player: no row is marked when it opens, and A does nothing until ▼ or a finger picked one.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, tr=LP.tr, sfx=LP.sfx;
/* a tap meant for the screen underneath must not land on a line when the sheet opens by itself */
var STILL=500;
var K={use:"", o:null, data:null, pick:-1, at:0, arm:"", bad:""};

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function isOpen(){ return !!K.use; }
function rows(){
  var d=K.data, out=d.lines.map(function(l){
    return {k:"line", id:l.id, l:l.name, s:l.to, tag:l.id===d.now ? tr("aipick.now") : l.id===d.before ? tr("aipick.before") : "", on:l.id===d.now};
  });
  if(!out.length) out.push({k:"go", l:tr("aipick.go"), s:tr("aipick.go.s")});
  out.push({k:"off", l:tr("aipick.off"), s:tr("aipick."+(d.app ? "app" : K.use)+".off"), tag:d.state==="off" ? tr("aipick.now") : "", on:d.state==="off"});
  return out;
}
function open(use,o){
  if(!LP.ai || !LP.ai.sheet) return;
  var a=document.activeElement;
  /* an app's frame too: with the focus in there its keys would not come here */
  if(a && /^(INPUT|TEXTAREA|IFRAME)$/.test(a.nodeName)) a.blur();
  K={use:use, o:o||{}, data:LP.ai.sheet(use), pick:-1, at:Date.now(), arm:"", bad:""};
  render(true);
}
/* the program underneath goes away (HOME): the sheet goes with it, and nobody hears of it */
function close(){ if(!K.use) return; K.use=""; $("ai-pick").hidden=true; $("ai-pick").textContent=""; }
function finish(state){
  var o=K.o, use=K.use;
  close();
  if(!state && o.auto) LP.ai.setSeen(use);
  if(o.done) o.done(state);
}
function leave(){ sfx("tap"); finish(""); }
function act(i){
  var r=rows()[i], use=K.use, o=K.o;
  if(!r || Date.now()-K.at<STILL) return;
  if(r.k==="go"){
    close();
    LP.openAiSettings(o.back ? function(){ o.back(); if(o.again!==false) open(use,o); } : null);
    return;
  }
  if(!LP.ai.allow(use,r.k==="off" ? "" : r.id)){ K.pick=i; K.bad=LP.ai.whyNot(); sfx("err"); render(); return; }
  sfx("ok"); finish(r.k==="off" ? "off" : "ready");
}
function part(box,head,text){
  var p=el("p","ai-pick-part"); p.appendChild(el("b","",head)); p.appendChild(document.createTextNode(text)); box.appendChild(p);
}
function render(fresh){
  var host=$("ai-pick"), old=host.querySelector(".ai-pick-body"), top=old && !fresh ? old.scrollTop : 0, d=K.data;
  host.textContent=""; host.hidden=false;
  var app=d.app, says=app && app.says, own=function(k){ return says ? says[k] || "" : tr("aipick."+K.use+"."+k); };
  host.appendChild(el("p","sheet-title",app ? tr("aipick.app.title",{name:app.name}) : own("title")));
  var body=el("div","ai-pick-body"), ul=el("ul","ai-pick-list");
  if(d.state==="lost") body.appendChild(el("p","ai-pick-note",tr("aipick.lost")));
  else if(app && app.changed) body.appendChild(el("p","ai-pick-note",tr("aipick.app.changed")));
  else if(d.state==="ask" && d.ran) body.appendChild(el("p","ai-pick-note",tr("aipick.ran")));
  body.appendChild(el("p","ai-pick-part",own("when")));
  part(body,tr("aipick.out"),own("out"));
  part(body,tr("aipick.not"),own("not"));
  if(app) body.appendChild(el("p","ai-pick-by",tr("aipick.app.by")));
  body.appendChild(el("p","ai-pick-head",tr(d.lines.length ? "aipick.who" : "aipick.none")));
  rows().forEach(function(r,i){
    var li=el("li",i===K.pick ? "on" : ""), t=el("span","ai-pick-name",r.l);
    li.setAttribute("role","button"); li.setAttribute("tabindex","0"); li.setAttribute("data-row",r.id || r.k);
    var line=el("div","ai-pick-top"); line.appendChild(el("i","ai-pick-mark",r.k==="go" ? "" : r.on ? "▣" : "□")); line.appendChild(t);
    if(r.tag) line.appendChild(el("small","ai-pick-tag",r.tag));
    li.appendChild(line);
    if(r.s) li.appendChild(el("small","ai-pick-to",r.s));
    li.onclick=function(){ act(i); };
    ul.appendChild(li);
  });
  body.appendChild(ul);
  if(K.bad) body.appendChild(el("p","ai-pick-note",K.bad));
  host.appendChild(body);
  var keys=el("div");
  LP.softkeys(keys,{select:null, start:null, b:{label:tr("sk.back"), fn:leave},
    a:K.pick>=0 ? {label:tr("aipick.use"), fn:function(){ act(K.pick); }} : null});
  host.appendChild(keys);
  body.scrollTop=top;
}
/* ▼ first brings the rows into view a page at a time (the words above them are to be read), then steps through them */
function move(dir){
  var body=$("ai-pick").querySelector(".ai-pick-body"), li=body.querySelectorAll("li"), n=li.length, i=K.pick;
  if(i<0){
    if(dir<0){ if(!body.scrollTop){ sfx("err"); return; } body.scrollTop-=body.clientHeight-40; sfx("move"); return; }
    if(li[0].getBoundingClientRect().bottom>body.getBoundingClientRect().bottom+1){
      body.scrollTop+=Math.min(body.clientHeight-40, li[0].getBoundingClientRect().bottom-body.getBoundingClientRect().bottom);
      sfx("move"); return;
    }
    i=0;
  } else if(i===0 && dir<0){ K.pick=-1; render(); $("ai-pick").querySelector(".ai-pick-body").scrollTop=0; sfx("move"); return; }
  else i+=dir;
  if(i>=n){ sfx("err"); return; }
  K.pick=i; render(); sfx("move");
  li=$("ai-pick").querySelectorAll(".ai-pick-body li")[i];
  if(li.scrollIntoView) li.scrollIntoView({block:"nearest"});
}
/* A and B act when let go, so the rest of the press never reaches the program underneath. START is a keyboard's Enter. */
LP.padRoute("aipick",function(b,down){
  if(!isOpen()) return false;
  if(b==="start") b="a";
  if(b==="a" || b==="b"){
    if(down){ K.arm=b; return true; }
    if(K.arm!==b) return true;
    K.arm="";
    if(b==="b") leave(); else if(K.pick>=0) act(K.pick); else sfx("err");
    return true;
  }
  if(down && (b==="up" || b==="down")) move(b==="up" ? -1 : 1);
  return true;
});
/* Escape is not one of the handheld's keys; ahead of the page underneath, which has its own use for it */
document.addEventListener("keydown",function(e){
  if(!isOpen() || e.key!=="Escape") return;
  e.preventDefault(); e.stopImmediatePropagation(); leave();
},true);

LP.aiPick={open:open, close:close, isOpen:isOpen};
/* no view of its own, but every show() tells the views it did not open to leave: the sheet goes with the page under it */
LP.builtin({id:"aipick", view:"aipick", leave:close, lang:function(){ if(isOpen()){ K.data=LP.ai.sheet(K.use); render(); } }, restore:close});
})();
