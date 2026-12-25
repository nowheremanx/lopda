/*
 * Lo-PDA built-in: 卡片盒 / Card Box. Flashcards in a Leitner box (runtime/cardbox.js), from decks the player imports as
 * .apkg files, the package format Anki exports (runtime/apkg.js; Lo-PDA is not affiliated with Anki or Ankitects).
 * A card's two faces are the deck's own templates, cleaned to plain tags (runtime/cardtext.js), in four tones: pictures
 * are dithered when shown, sounds play from a key on the card. Design: docs/design/cardbox.md, decisions.md section 103.
 *
 * Pages, one view: shelf (the boxes), box (its five compartments and its decks), card (a sitting), done, menu (START on
 * a box), del (delete, asked once), big (a package over 300 MB, asked once), import (progress), help.
 *
 * Kept (decisions.md section 100: what a re-import gives back goes to imports, the player's own work is always backed up):
 *   doc   data/users/local/cardbox/boxes/<id>   {v:1, name, file, size, added, updated, gen, chunks, notes, cards, mbytes?}
 *         written LAST: a box exists only once its parts are all written
 *         mbytes: the bytes of its pictures and sounds, for the shelf (never summed from the Blobs themselves)
 *   doc   .../boxes/<id>/progress/p<0-15>       {v:1, cards: {"guid/ord": [compartment, due day]}}   (runtime/cardbox.js)
 *   doc   .../boxes/<id>/progress/day           {day, fresh, extra?}: new cards shown today, extra new ones asked for (10 a time)
 *   files cardbox/<id>/<gen>/meta                {types, decks, media: [names kept]}
 *   files cardbox/<id>/<gen>/n<i>                [notes], 1000 a part, in the package's order
 *   imports cardbox/<id>/m/<name>                the pictures and sounds, one Blob each; may be missing after a restore
 * The .apkg itself is not kept. A part with no box, or of an older gen, is a crashed import's or re-import's leftover and
 * is swept on start. Re-importing a package whose notes a box already has (same guids) adds only new notes and missing
 * media to that box; progress stays.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, tr=LP.tr, P=window.LopdaPlatform;
var CB=window.LopdaCardBox, APKG=window.LopdaApkg, TXT=window.LopdaCardText;
var toast=LP.toast, sfx=LP.sfx, own=LP.own, put=LP.put, uid=LP.uid;
var CHUNK=1000, IMG_W=280, IMG_H=200, BATCH_N=64, BATCH_BYTES=4*1024*1024;

var B={refs:null, loaded:false, loading:null, boxes:{}, pend:{}, used:null, today:{}, page:"shelf", pick:0, mpick:0, cur:null, sit:null, side:"q",
  importing:{}, busy:null, pending:null, live:false, stopped:false,
  big:300*1024*1024};   /* over this a package is asked about once (a test lowers it) */

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function mb(n){ return n>=1048576 ? (Math.round(n/104857.6)/10)+" MB" : Math.max(1,Math.round(n/1024))+" KB"; }
function ids(){ return Object.keys(B.boxes).sort(function(a,b){ return (B.boxes[a].added||0)-(B.boxes[b].added||0); }); }
function today(){ return CB.day(Date.now()); }
function prog(id){ return B.refs.boxes.doc(id).collection("progress"); }
function mkey(id,name){ return "cardbox/"+id+"/m/"+name; }

/* ---------- loading ---------- */
function load(){
  if(B.loading) return B.loading;
  B.loading=Promise.all([B.refs.boxes.get(), B.refs.pend.get()]).then(function(a){
    B.boxes={}; B.pend={};
    a[0].docs.forEach(function(d){ var r=own(d.data()); if(r && r.gen) B.boxes[d.id]=r; });
    a[1].docs.forEach(function(d){ var r=own(d.data()); if(r && r.file && !B.boxes[d.id]) B.pend[d.id]=r; });
    B.loaded=true;
    usage();
    return Promise.all(ids().map(countToday));
  }).then(function(){ if(B.live) render(); },function(){ B.loading=null; });
  return B.loading;
}
/* how much the pictures and sounds of every box take, for the shelf's last line */
/* The files are counted by their keys alone and the bytes come from the box documents (mbytes, written at import).
   Reading every Blob value to sum their sizes (imports.usage) was what froze the iPhone after a 400 MB, 10,000-card
   deck: Safari makes a Blob for each of the tens of thousands of records, and the database answers nothing else
   meanwhile (owner, 12-05). */
function usage(){
  return P.imports.keys("cardbox/").then(function(ks){
    var bytes=0, known=true;
    Object.keys(B.boxes).forEach(function(id){ var r=B.boxes[id]; if(r.mbytes!=null) bytes+=r.mbytes; else known=false; });
    B.used={count:ks.length, bytes:known ? bytes : null};
    if(B.live && B.page==="shelf") render();
  },function(){});
}
/* today's number for the shelf, from the progress documents alone (no notes): due cards, plus what is left of the 20 new */
/* how many of the day's 20 new cards are used up: shown ones, less the extra ones asked for (再学 10 张) */
function usedNew(day,t){ return day && day.day===t ? (day.fresh||0)-(day.extra||0) : 0; }
function countToday(id){
  return prog(id).get().then(function(q){
    var seen=0, due=0, fresh=0, t=today();
    q.docs.forEach(function(d){
      var v=own(d.data())||{};
      if(d.id==="day"){ fresh=usedNew(v,t); return; }
      var c=v.cards||{};
      for(var k in c){ seen++; if(c[k][1]<=t) due++; }
    });
    var rec=B.boxes[id];
    B.today[id]=rec ? due+Math.min(Math.max(0,(rec.cards||0)-seen),Math.max(0,CB.NEW_A_DAY-fresh)) : 0;
  }).then(null,function(){});
}
/* one box in full: its notes, progress and which pictures and sounds are here */
function openBox(id){
  var rec=B.boxes[id], base="cardbox/"+id+"/"+rec.gen+"/", parts=[];
  for(var i=0;i<rec.chunks;i++) parts.push(P.files.get(base+"n"+i));
  return Promise.all([P.files.get(base+"meta"), Promise.all(parts), prog(id).get(), P.imports.keys("cardbox/"+id+"/m/")]).then(function(a){
    var meta=a[0]; if(!meta) throw new Error("meta");
    var notes=[]; a[1].forEach(function(p){ if(!Array.isArray(p)) throw new Error("notes"); notes=notes.concat(p); });
    var progress={}, chunks={}, day={day:0, fresh:0};
    a[2].docs.forEach(function(d){
      var v=own(d.data())||{};
      if(d.id==="day"){ day=v; return; }
      chunks[d.id]=v.cards||{};
      for(var k in chunks[d.id]) progress[k]=chunks[d.id][k];
    });
    var have={}, pre=mkey(id,"");
    a[3].forEach(function(k){ have[k.slice(pre.length)]=true; });
    var missing=(meta.media||[]).filter(function(n){ return !have[n]; }).length;
    return {id:id, rec:rec, types:meta.types, decks:meta.decks, notes:notes, progress:progress, chunks:chunks, day:day,
      have:have, missing:missing, only:null, urls:{}};
  });
}

/* ---------- the shelf, the box, the card ---------- */
var root=null, keys=null;
function setPage(p){ B.page=p; render(); }
/* where each page was scrolled: the same page drawn again stays put, the box page comes back where it was left,
   every other page opens at its top (a card never starts scrolled) */
var drawn=null, tops={};
function render(){
  if(!root || !B.live) return;
  if(drawn) tops[drawn]=root.scrollTop;
  /* a selection or an entry belongs to the face being drawn over */
  if(SEL.s) SEL.end();
  closeDef(true);
  var keep=B.page===drawn || B.page==="box" || B.page==="shelf" ? tops[B.page]||0 : 0;
  if(B.page==="card" && drawn!=="card") keep=0;
  root.textContent=""; root.className="cb-page cbp-"+B.page;
  ({shelf:renderShelf, box:renderBox, card:renderCard, done:renderDone, menu:renderMenu, del:renderDel, big:renderBig,
    import:renderImport, help:renderHelp, pend:renderPend})[B.page]();
  /* a new card (or its back) starts at the top too */
  if(B.page==="card" && B.cardKey!==cardKey()){ keep=0; B.cardKey=cardKey(); }
  root.scrollTop=keep; drawn=B.page;
  /* the screen stays on for a sitting and for an import: a locked phone stops the page, and an import with it */
  LP.keepAwake(B.page==="card" || B.page==="import");
}
function cardKey(){ var c=B.sit && B.sit.current(); return c ? c.k+"/"+B.side : ""; }
function title(text,small){
  var h=el("div","cb-title"); h.appendChild(el("b",null,text));
  if(small) h.appendChild(el("small",null,small));
  root.appendChild(h);
}
function row(list,text,meta,on,fn){
  var li=el("li",on?"on":null), b=el("button");
  b.type="button"; b.appendChild(el("span",null,text)); if(meta) b.appendChild(el("small",null,meta));
  b.onclick=fn; li.appendChild(b); list.appendChild(li);
  /* only when the d-pad moved the pick: a tap or a page coming back keeps its scroll */
  if(on && byKey) setTimeout(function(){ if(li.scrollIntoView) li.scrollIntoView({block:"nearest"}); },0);
}
function softkeys(k){ LP.softkeys(keys,k); }
/* the page's own buttons for its main choices: the soft keys below say the same, but a finger looks at the page first */
function acts(list){
  var d=el("div","cb-acts");
  list.forEach(function(a){ var b=el("button","btn"+(a.ghost?" ghost":""),a.label); b.type="button"; b.onclick=a.fn; d.appendChild(b); });
  root.appendChild(d);
}

function renderShelf(){
  var list=ids();
  title(tr("cardbox.title"));
  if(!B.loaded){ root.appendChild(el("p","empty",tr("cardbox.loading"))); softkeys({}); return; }
  /* imports that stopped halfway come first: what they stored is kept, to go on or to throw away */
  Object.keys(B.pend).forEach(function(id){
    var r=B.pend[id], d=el("div","cb-pend");
    d.appendChild(el("p",null,tr("cardbox.pending",{file:r.file})+(r.size ? "（"+mb(r.size)+"）" : "")));
    root.appendChild(d);
    acts([{label:tr("cardbox.goon"), fn:function(){ B.pendId=id; pickFile(); }}, {label:tr("cardbox.pendrm"), ghost:true, fn:function(){ B.pendId=id; dropPending(); }}]);
  });
  var ul=el("ul","lcd-menu cb-list");
  B.pick=Math.max(0,Math.min(shelfRows()-1,B.pick));
  list.forEach(function(id,i){
    var r=B.boxes[id], n=B.today[id];
    row(ul,LP.noEmoji(r.name),(n!=null ? tr("cardbox.todayn",{n:n})+" · " : "")+tr("cardbox.cardsn",{n:r.cards}),i===B.pick,function(){ B.pick=i; enter(id); });
  });
  row(ul,tr("cardbox.import"),".apkg",B.pick===list.length,function(){ B.pick=list.length; pickFile(); });
  /* an empty shelf also offers the sample deck: no file to find first (decisions.md section 105) */
  if(!list.length) row(ul,tr("cardbox.sample"),tr("cardbox.samplemeta"),B.pick===1,function(){ B.pick=1; sample(); });
  root.appendChild(ul);
  if(!list.length) root.appendChild(el("p","hint cb-note",tr("cardbox.emptyhint")));
  if(B.used && B.used.count) root.appendChild(el("p","hint cb-note",B.used.bytes ? tr("cardbox.used",{n:B.used.count, size:mb(B.used.bytes)}) : tr("cardbox.usedn",{n:B.used.count})));
  softkeys({select:{label:tr("cardbox.sk.help"), fn:function(){ setPage("help"); }}, start:{label:tr("cardbox.sk.import"), fn:pickFile},
    a:{label:tr("cardbox.sk.open"), fn:shelfA}});
}
function shelfRows(){ var n=ids().length; return n ? n+1 : 2; }
function shelfA(){ var l=ids(); if(B.pick<l.length) enter(l[B.pick]); else if(!l.length && B.pick===1) sample(); else pickFile(); }
/* the sample deck ships with the runtime (runtime/samples/, made by tools/make-cardbox-sample.py from the english-travel
   course, MIT) and goes through the same import as a picked file, so it is an ordinary box: deleted like any other,
   and offered again once the shelf is empty. The same file is on the website, to show importing */
var SAMPLE="samples/cardbox-sample.apkg";
function sample(){
  if(B.busy) return;
  sfx("tap");
  fetch(SAMPLE).then(function(r){ if(!r.ok) throw new Error("HTTP "+r.status); return r.blob(); }).then(function(b){
    var name=SAMPLE.split("/").pop(), f;
    try{ f=new File([b],name,{type:"application/octet-stream"}); }catch(e){ f=b; f.name=name; }
    chosen(f);
  },function(e){ toast(tr("cardbox.importfail",{msg:String((e && e.message)||e).slice(0,80)})); sfx("err"); });
}
function enter(id){
  if(B.busy) return;
  sfx("tap");
  dropUrls(); B.cur=null; B.mpick=0;
  openBox(id).then(function(c){ B.cur=c; setPage("box"); },function(){ toast(tr("cardbox.openfail")); sfx("err"); });
}

/* the box itself: five compartments drawn as stacks of cards, new ones beside them, and the decks inside to pick from */
/* null (all) and the decks to pick from; a lone top-level deck is the same as all, so it is left out */
/* the chapters as a tree: a chapter's own chapters show only while it is open (B.cur.open); the one picked keeps its
   parents open */
function boxRows(){
  var c=B.cur, list=CB.deckList(c), tops=list.filter(function(d){ return !d.depth; }), shift=tops.length===1 ? 1 : 0;
  if(shift) list=list.filter(function(d){ return d.depth; });
  var open=c.open||(c.open={}), kids={};
  list.forEach(function(d){ var i=d.name.lastIndexOf("::"); if(i>0) kids[d.name.slice(0,i)]=true; });
  if(c.only) c.only.split("::").forEach(function(_,i,a){ if(i<a.length-1) open[a.slice(0,i+1).join("::")]=true; });
  var out=[null];
  list.forEach(function(d){
    var parts=d.name.split("::"), shown=true;
    for(var i=1+shift;i<parts.length;i++) if(!open[parts.slice(0,i).join("::")]){ shown=false; break; }
    if(shown) out.push(d.name);
  });
  boxRows.kids=kids; boxRows.shift=shift;
  return out;
}
function toggle(name,on){
  var o=B.cur.open||(B.cur.open={});
  if(!boxRows.kids || !boxRows.kids[name]) return false;
  if(on==null) on=!o[name];
  if(!!o[name]===on) return false;
  if(on) o[name]=true; else delete o[name];
  /* closing a chapter that holds the picked one picks the chapter itself */
  if(!on && B.cur.only && B.cur.only.indexOf(name+"::")===0) B.cur.only=name;
  sfx("move"); render(); return true;
}
function renderBox(){
  var c=B.cur, t=today(), all=CB.cards(c.notes,c.decks,c.only), n=CB.count(all,c.progress,t);
  var first=CB.plan(all,c.progress,t,usedNew(c.day,t)), todayN=first.length;
  /* the first two cards' sounds, so 开始 can play them in its own tap */
  first.slice(0,2).forEach(function(card){ soundsOf(card,"q").concat(soundsOf(card,"a")).forEach(urlOf); });
  B.today[c.id]=c.only ? B.today[c.id] : todayN;
  title(LP.noEmoji(c.rec.name),tr("cardbox.cardsn",{n:c.rec.cards}));
  var box=el("div","cb-box"), max=Math.max(1,n.fresh,Math.max.apply(null,n.box));
  function stack(label,count,sub){
    var s=el("div","cb-slot"), pile=el("i","cb-pile");
    pile.style.height=(count ? 8+Math.round(52*Math.sqrt(count/max)) : 0)+"px";
    s.appendChild(el("b",null,String(count))); s.appendChild(pile); s.appendChild(el("span",null,label));
    if(sub) s.appendChild(el("small",null,sub));
    box.appendChild(s);
  }
  stack(tr("cardbox.new"),n.fresh,"");
  for(var i=1;i<=5;i++) stack(String(i),n.box[i],tr("cardbox.wait",{d:CB.WAIT[i]}));
  root.appendChild(box);
  root.appendChild(el("p","cb-today",todayN ? tr("cardbox.today",{n:todayN, due:n.due, fresh:todayN-Math.min(n.due,todayN)})
    : tr(n.fresh ? "cardbox.nothingmore" : "cardbox.nothing")));
  if(todayN) acts([{label:tr("cardbox.start"), fn:start}]);
  else if(n.fresh) acts([{label:tr("cardbox.sk.more"), fn:more}]);
  if(c.missing) root.appendChild(el("p","hint cb-warn",tr("cardbox.missing",{n:c.missing, file:c.rec.file})));
  var rows=boxRows(), shift=boxRows.shift, kids=boxRows.kids;
  if(rows.length>1){
    var ul=el("ul","lcd-menu cb-list cb-decks");
    rows.forEach(function(name){
      var depth=name ? name.split("::").length-1-shift : 0, on=(c.only||null)===name;
      row(ul,(name ? new Array(depth+1).join("  ")+name.split("::").pop() : tr("cardbox.alldecks")),null,on,function(){ c.only=name; sfx("move"); render(); });
      var li=ul.lastChild, t=el("button","cb-fold",name && kids[name] ? (c.open[name] ? "-" : "+") : "");
      t.type="button";
      if(name && kids[name]) t.onclick=function(){ toggle(name); }; else t.disabled=true;
      li.insertBefore(t,li.firstChild);
    });
    root.appendChild(ul);
  }
  softkeys({b:{label:tr("cardbox.sk.back"), fn:back}, start:{label:tr("cardbox.sk.menu"), fn:function(){ B.mpick=0; setPage("menu"); }},
    a:todayN || !n.fresh ? {label:tr("cardbox.sk.start"), fn:start, disabled:!todayN} : {label:tr("cardbox.sk.more"), fn:more}});
}
function boxA(){
  var c=B.cur, t=today();
  if(CB.plan(CB.cards(c.notes,c.decks,c.only),c.progress,t,usedNew(c.day,t)).length || !freshLeft(c)) start(); else more();
}
function back(){ sfx("tap"); stopSound(); if(B.page==="card"||B.page==="done"||B.page==="menu"||B.page==="del") setPage("box"); else { dropUrls(); B.cur=null; setPage("shelf"); } }

function start(){
  var c=B.cur, t=today(); if(!c) return;
  if(c.day.day!==t) c.day={day:t, fresh:0};
  var list=CB.plan(CB.cards(c.notes,c.decks,c.only),c.progress,t,usedNew(c.day,t));
  if(!list.length){ sfx("err"); return; }
  B.sit=CB.sitting(list,c.progress,t); B.side="q"; B.sitDay=t;
  sfx("ok"); setPage("card"); playFace();
}
function faceOf(card,side){
  var c=B.cur, note=c.notes[card.n], type=c.types[note.m];
  if(!type) return {html:"", media:[]};
  return TXT.face(type,note,card.o,side,{deck:c.decks[card.d]||""});
}
function renderCard(){
  var s=B.sit, card=s.current(); if(!card){ setPage("done"); return; }
  var f=faceOf(card,B.side), c=B.cur;
  var head=el("div","cb-head");
  head.appendChild(el("span",null,LP.noEmoji(c.only ? c.only.split("::").pop() : c.rec.name)));
  head.appendChild(el("b",null,tr("cardbox.left",{n:s.left()})));
  root.appendChild(head);
  var face=el("div","cb-face"+(B.side==="a"?" back":""));
  face.innerHTML=f.html;   /* built by cardtext.js from scratch: only plain tags, no attributes but data-m numbers */
  dress(face,f.media,B.side==="a" ? faceOf(card,"q").media : []);
  touchFace(face);
  root.appendChild(face);
  preload(s);
  B.hasSound=f.media.some(function(m){ return m.sound && c.have[m.name]; });
  cardKeys();
}
/* the card page's soft keys: a selection's own while there is one (as in the reader), else the card's */
function cardKeys(){
  if(SEL.s){
    softkeys({select:{label:tr("sk.unit."+SEL.s.unit), fn:function(){ lookKey("select",true); lookKey("select",false); }},
      start:{label:tr("sk.quote"), fn:function(){ lookKey("start",true); lookKey("start",false); }},
      b:{label:tr("sk.cancel"), fn:function(){ lookKey("b",true); lookKey("b",false); }},
      a:{label:tr("sk.lookup"), fn:function(){ lookKey("a",true); lookKey("a",false); }}});
    return;
  }
  var snd={label:tr("cardbox.sk.sound"), fn:replay, disabled:!B.hasSound};
  if(B.side==="q") softkeys({select:snd, b:{label:tr("cardbox.sk.back"), fn:back}, a:{label:tr("cardbox.sk.flip"), fn:flip}});
  else softkeys({select:snd, start:{label:tr("cardbox.forgot"), fn:function(){ answer(false); }}, b:{label:tr("cardbox.sk.back"), fn:back},
    a:{label:tr("cardbox.knew"), fn:function(){ answer(true); }}});
}
function flip(){ if(B.page!=="card" || B.side!=="q") return; sfx("tick"); B.side="a"; render(); playFace(); }
function answer(known){
  if(B.page!=="card" || B.side!=="a" || B.stopped) return;
  var c=B.cur, card=B.sit.current(), t=B.sitDay, wasNew=!c.progress[card.k];
  var entry=B.sit.answer(known);
  sfx(known ? "ok" : "miss");
  if(entry){
    var g=card.k.slice(0,card.k.lastIndexOf("/")), k="p"+CB.chunkOf(g);
    (c.chunks[k]=c.chunks[k]||{})[card.k]=entry;
    put(prog(c.id).doc(k),{v:1, cards:c.chunks[k]});
    if(wasNew){ if(c.day.day!==t) c.day={day:t, fresh:0}; c.day.fresh++; saveDay(c); }
  }
  B.side="q"; render(); playFace();
}
/* the day's 20 new cards are done and more are left: 10 more for today, only when asked (the box never pushes them) */
var MORE=10;
function more(){
  var c=B.cur, t=today(); if(!c || B.stopped) return;
  if(c.day.day!==t) c.day={day:t, fresh:0};
  c.day.extra=(c.day.extra||0)+MORE; saveDay(c);
  start();
}
function saveDay(c){ var d={day:c.day.day, fresh:c.day.fresh||0}; if(c.day.extra) d.extra=c.day.extra; put(prog(c.id).doc("day"),d); }
function freshLeft(c){ return CB.count(CB.cards(c.notes,c.decks,c.only),c.progress,today()).fresh; }
function renderDone(){
  var c=B.cur, t=today(), all=CB.cards(c.notes,c.decks,c.only), n=0;
  all.forEach(function(x){ var p=c.progress[x.k]; if(p && p[1]===t+1) n++; });
  B.today[c.id]=0; countToday(c.id);
  title(LP.noEmoji(c.rec.name));
  var d=el("div","cb-done");
  d.appendChild(el("b",null,tr("cardbox.done",{n:B.sit ? B.sit.done() : 0})));
  d.appendChild(el("p",null,tr("cardbox.tomorrow",{n:n})));
  var left=freshLeft(c);
  if(left) d.appendChild(el("p","hint",tr("cardbox.morehint",{n:left})));
  root.appendChild(d);
  acts(left ? [{label:tr("cardbox.sk.more"), fn:more}, {label:tr("cardbox.sk.ok"), ghost:true, fn:back}] : [{label:tr("cardbox.sk.ok"), fn:back}]);
  softkeys(left ? {b:{label:tr("cardbox.sk.back"), fn:back}, a:{label:tr("cardbox.sk.more"), fn:more}}
    : {b:{label:tr("cardbox.sk.back"), fn:back}, a:{label:tr("cardbox.sk.ok"), fn:back}});
}

/* ---------- looking a word up on a card: runtime/textsel.js and LP.dict, as in the reader (decisions.md section 104) ----------
   A long press on a word, or ▲ / ▼, starts a selection over the face's text; A (let go) opens the word in the lower
   sheet through LP.dict (the built-in dictionary and every StarDict book imported in 词典, so other languages work once
   their dictionary is there), and START there adds the headword to the word book the dictionary and the reader share.
   The face is one block. Its text is the DOM's text with the sound keys, the missing-picture boxes and furigana
   readings blanked to spaces of the same length (offsets still match the DOM), so the cursor never lands on them.
   Nothing here is kept, and nothing about the card, its answer or the schedule changes. */
var TS=window.LopdaTextSel, LINE=24, LOOK={def:null}, flipTap=false;
function faceEl(){ return root && root.querySelector(".cb-face"); }
function faceText(){
  var e=faceEl(); if(!e) return "";
  var w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT), n, s="";
  while((n=w.nextNode())) s+=n.parentNode.closest("button,.cb-missing,rt") ? n.data.replace(/[\s\S]/g," ") : n.data;
  return s;
}
var SEL=TS.create({
  root:faceEl,
  el:function(){ return faceEl(); },
  text:function(){ return faceText(); },
  blocks:function(){ return faceEl() ? [0] : []; },
  frame:function(){ var r=faceEl().getBoundingClientRect(); return {left:r.left, top:r.top}; },
  edge:function(){ sfx("err"); },
  moved:function(t){ reveal(t); },
  changed:function(){ if(B.page==="card") cardKeys(); },
  lookup:function(){ lookUp(); },
  menuBox:function(){ return $("cb-selmenu"); },
  quote:function(){ quoteSel(); },
  done:function(){ endSel(); },
  scroll:function(back){ var top=root.scrollTop; root.scrollTop=top+(back?-LINE:LINE); return root.scrollTop!==top; }
});
/* where the face starts inside the scrolling page */
function faceTop(){ var f=faceEl(); return f ? f.getBoundingClientRect().top-root.getBoundingClientRect().top+root.scrollTop : 0; }
function reveal(t){
  var y=faceTop()+t.y, top=root.scrollTop, h=root.clientHeight;
  if(y<top) root.scrollTop=y-8; else if(y+t.h>top+h) root.scrollTop=y+t.h-h+8;
}
/* a tap on the question side turns it over (on the click that follows, so that click cannot land on the back's sound
   key); a long press selects the word under the finger; with a selection or an entry up, a tap only puts it away */
function touchFace(face){
  SEL.touch(face,{
    down:function(e){ flipTap=false; if(e.target.closest && e.target.closest("button")) return false; },
    canHold:function(){ return B.page==="card"; },
    hold:function(x,y){
      closeDef(true);
      if(!SEL.select(x,y)){ SEL.end(); cardKeys(); toast(tr("cardbox.nowords")); }
    },
    up:function(e,g){
      if(Math.abs(g.dx)>12 || Math.abs(g.dy)>12) return;
      if(LOOK.def){ closeDef(); return; }
      if(SEL.s){ endSel(); sfx("tap"); return; }
      if(B.side==="q") flipTap=true;
    }
  });
  face.addEventListener("click",function(e){ if(flipTap && !e.target.closest("button")){ flipTap=false; flip(); } });
}
/* ▲ / ▼: the cursor on the first word on screen */
function enterSel(){
  if(B.page!=="card" || !faceEl()) return;
  SEL.start(false);
  var t=SEL.s.toks;
  if(!t.length){ SEL.end(); cardKeys(); sfx("err"); toast(tr("cardbox.nowords")); return; }
  var top=root.scrollTop-faceTop();
  for(var i=0;i<t.length;i++) if(t[i].y>=top-1){ SEL.s.cur=i; break; }
  SEL.paint(); reveal(t[SEL.s.cur]); sfx("tap");
}
function endSel(){ SEL.end(); closeDef(true); if(B.page==="card") cardKeys(); }
/* the keys while a selection or an entry is up; the entry's act on the release, so no release falls through to the card */
function lookKey(b,down){
  if(LOOK.def){
    var pg=$("cb-def").querySelector(".dict-page");
    if(down) return;
    if(b==="a"||b==="b") closeDef();
    else if(b==="start") toggleWord();
    else if((b==="up"||b==="down") && pg) pg.scrollTop+=b==="up" ? -LINE : LINE;
    return;
  }
  if(SEL.key(b,down)) return;
  if(!down && b==="b"){ endSel(); sfx("tap"); }
}
function lookUp(){
  var w=SEL.word(); if(!w) return;
  if(!LP.dict){ toast(tr("reader.nodict")); return; }
  var d={word:w, results:null};
  LOOK.def=d; drawDef(); sfx("tap");
  LP.dict.lookup(w).then(function(r){ if(LOOK.def===d){ d.results=r; drawDef(); } },
    function(e){ if(LOOK.def===d){ d.results=[]; d.error=String((e && e.message)||e).slice(0,100); drawDef(); } });
}
/* the headword the book keeps: the entry's own word when the lookup went to a base form or a near match */
function headOf(d){ var r=d.results; return r && r.length && r[0].how!=="exact" ? r[0].word : d.word; }
function toggleWord(){
  var d=LOOK.def; if(!d || !d.results || !d.results.length || !LP.dict) return;
  LP.dict.toggleWord(headOf(d)); sfx("tap"); drawDef();
}
function closeDef(quiet){
  var sh=$("cb-def"); if(!LOOK.def && sh.hidden) return;
  LOOK.def=null; sh.hidden=true; sh.textContent="";
  if(!quiet) sfx("tap");
}
/* the entry in the lower half, as in the reader: the dictionaries' names, their senses, START for the word book */
function drawDef(){
  var sh=$("cb-def"), d=LOOK.def; sh.textContent=""; sh.hidden=!d; if(!d) return;
  var word=headOf(d), title=el("p","sheet-title"), page=el("div","dict-page"), keysEl=el("div");
  title.appendChild(el("span",null,word));
  sh.appendChild(title); sh.appendChild(page); sh.appendChild(keysEl);
  if(!d.results) page.appendChild(document.createTextNode(tr("dict.loading")));
  else if(!d.results.length) page.appendChild(document.createTextNode(d.error ? tr("dict.loadfail",{msg:d.error}) : tr("dict.notfound",{w:d.word})));
  else {
    if(d.results[0].how==="lemma") page.appendChild(document.createTextNode(tr("dict.lemma",{w:d.word, base:d.results[0].word})+"\n"));
    if(d.results[0].how==="prefix") page.appendChild(document.createTextNode(tr("dict.notfound",{w:d.word})+" · "+tr("dict.near")+"\n"));
    var last=null;
    d.results.forEach(function(r){
      var label=r.name+(r.word!==word ? " · "+r.word : "")+(r.head && r.head!==r.word ? " → "+r.head : "");
      if(label!==last){ page.appendChild(el("b",null,label)); page.appendChild(document.createTextNode("\n")); last=label; }
      page.appendChild(document.createTextNode(r.text+"\n"));
    });
  }
  var has=d.results && d.results.length && LP.dict;
  LP.softkeys(keysEl,{select:null,
    start:has ? {label:tr(LP.dict.inBook(word) ? "sk.saved" : "sk.addword"), fn:toggleWord} : null,
    b:{label:tr("sk.back"), fn:function(){ closeDef(); }},
    a:{label:tr("sk.back"), fn:function(){ closeDef(); }}});
}
/* 摘抄 (START's menu): the selection into the note 《卡片盒》 under the box's name; the clipboard is 复制's job */
function quoteSel(){
  var text=SEL.text().replace(/[ \t]+/g," ").trim(); if(!text) return;
  var name=tr("cardbox.notename"), c=B.cur;
  if(!LP.notes){ toast(tr("sel.quotefail",{msg:"notes"})); return; }
  LP.notes.append(name,name+" "+LP.noEmoji(c ? c.rec.name : "")+"\n「"+text+"」").then(function(){
    endSel(); toast(tr("sel.quoted")); sfx("ok");
  },function(e){ toast(tr("sel.quotefail",{msg:String((e && e.message)||e).slice(0,100)})); sfx("err"); });
}

/* ---------- pictures and sounds ---------- */
/* <img data-m> becomes a dithered picture (or a dashed placeholder when the file is missing), <button data-m> a sound key */
function dress(face,media,frontMedia){
  var c=B.cur;
  Array.prototype.forEach.call(face.querySelectorAll("img[data-m]"),function(im){
    var m=media[+im.getAttribute("data-m")], name=m && m.name;
    if(!name || !c.have[name]){ im.replaceWith(el("span","cb-missing",tr("cardbox.nopic"))); return; }
    var cv=el("canvas","cb-pic"); im.replaceWith(cv);
    P.imports.get(mkey(c.id,name)).then(function(blob){ if(blob) return dither(blob,cv,Math.min(IMG_W,face.clientWidth-16||IMG_W)); }).then(null,function(){
      if(cv.parentNode) cv.replaceWith(el("span","cb-missing",tr("cardbox.badpic")));
    });
  });
  Array.prototype.forEach.call(face.querySelectorAll("button[data-m]"),function(b){
    var m=media[+b.getAttribute("data-m")], name=m && m.name;
    b.type="button"; b.className="cb-sound";
    if(!name || !c.have[name]){ b.disabled=true; b.textContent=tr("cardbox.nosound"); return; }
    b.textContent="▶ "+tr("cardbox.sound");
    b.onclick=function(e){ e.stopPropagation(); play([name]); };
  });
}
/* a picture drawn on paper (transparent parts are paper), dithered like the reader's pictures; written with putImageData */
function dither(blob,cv,maxW){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(blob), img=new Image();
    img.onload=function(){
      URL.revokeObjectURL(url);
      var nw=img.naturalWidth||1, nh=img.naturalHeight||1, w=Math.min(maxW,nw), h=Math.round(w*nh/nw);
      if(h>IMG_H){ h=IMG_H; w=Math.round(h*nw/nh); }
      w=Math.max(1,w); h=Math.max(1,h); cv.width=w; cv.height=h;
      /* a small picture (an icon, a pixel drawing) is shown bigger in whole steps, its dots kept square */
      var up=Math.max(1,Math.min(8,Math.floor(96/Math.max(w,h)),Math.floor(maxW/w)));
      if(up>1){ cv.style.width=(w*up)+"px"; cv.style.height=(h*up)+"px"; }
      var x=cv.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,w,h); x.drawImage(img,0,0,w,h);
      var d=x.getImageData(0,0,w,h).data, lum=new Float32Array(w*h), i;
      for(i=0;i<lum.length;i++) lum[i]=(0.2126*d[i*4]+0.7152*d[i*4+1]+0.0722*d[i*4+2])/255;
      var px=window.LopdaFinder.ditherLuma(lum,w,h,0,0), out=x.createImageData(w,h), o=out.data;
      for(i=0;i<px.length;i++){ var t=LP.TONES[px[i]]; o[i*4]=t[0]; o[i*4+1]=t[1]; o[i*4+2]=t[2]; o[i*4+3]=255; }
      x.putImageData(out,0,0);
      resolve();
    };
    img.onerror=function(){ URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src=url;
  });
}
/* sounds start in the same tap that shows the face (iOS plays only there), so the next faces' sounds are fetched ahead */
var AU={el:null, queue:[]};
function urlOf(name){
  var c=B.cur; if(!c || !c.have[name]) return Promise.resolve(null);
  if(c.urls[name]) return Promise.resolve(c.urls[name]);
  return P.imports.get(mkey(c.id,name)).then(function(blob){
    if(!blob || !B.cur || B.cur!==c) return null;
    return (c.urls[name]=c.urls[name]||URL.createObjectURL(blob));
  },function(){ return null; });
}
function soundsOf(card,side){
  var f=faceOf(card,side), front=side==="a" ? faceOf(card,"q").media : [], heard={};
  front.forEach(function(m){ if(m.sound) heard[m.name]=true; });
  return f.media.filter(function(m){ return m.sound && !heard[m.name]; }).map(function(m){ return m.name; });
}
/* this card's sounds and the next card's (forgotten or known, the card after this one is the second in the queue) */
function preload(s){
  [s.current(), s.peek(1)].forEach(function(card){ if(card) soundsOf(card,"q").concat(soundsOf(card,"a")).forEach(urlOf); });
}
function playFace(){
  if(B.page!=="card") return;
  var card=B.sit.current(); if(!card) return;
  var list=soundsOf(card,B.side);
  if(list.length) play(list);
}
function replay(){ var card=B.sit && B.sit.current(); if(card) play(faceOf(card,B.side).media.filter(function(m){ return m.sound; }).map(function(m){ return m.name; })); }
function play(names){
  var c=B.cur; if(!c) return;
  if(!AU.el){
    AU.el=new Audio(); AU.el.preload="auto";
    AU.el.addEventListener("ended",function(){ if(AU.next) AU.next(); });
    AU.el.addEventListener("error",function(){ if(AU.next) AU.next(); });
  }
  LP.claimAudio("cardbox");
  AU.queue=names.filter(function(n){ return c.urls[n]; }).slice();
  var late=names.filter(function(n){ return !c.urls[n] && c.have[n]; });
  /* a sound not fetched yet (the first card): fetched now and played when it arrives; iOS may refuse that one */
  AU.next=next;
  if(!AU.queue.length && late.length){ urlOf(late[0]).then(function(u){ if(u && B.cur===c){ AU.queue=[late[0]]; next(); } }); return; }
  next();
  function next(){
    var n=AU.queue.shift(); if(!n || !B.cur) return;
    try{
      AU.el.src=B.cur.urls[n];
      AU.el.volume=LP.SND.vol ? Math.min(1,(LP.VOL_GAIN[LP.SND.vol]||0)/LP.VOL_GAIN[LP.VOL_MAX]) : 0;
      var p=AU.el.play(); if(p && p.catch) p.catch(function(e){ if(e && e.name==="NotAllowedError") toast(tr("cardbox.tapsound")); });
    }catch(e){}
  }
}
function stopSound(){ AU.queue=[]; if(AU.el) try{ AU.el.pause(); }catch(e){} }
function dropUrls(){ stopSound(); var c=B.cur; if(c) for(var k in c.urls) URL.revokeObjectURL(c.urls[k]); if(c) c.urls={}; }

/* ---------- the box's menu, delete ---------- */
function menuItems(){ return [["reimport",tr("cardbox.reimport")],["del",tr("cardbox.delete")],["help",tr("cardbox.sk.help")]]; }
function renderMenu(){
  var c=B.cur; title(LP.noEmoji(c.rec.name));
  var info=el("p","hint cb-note",tr("cardbox.info",{file:c.rec.file, size:mb(c.rec.size||0), date:LP.fmt(c.rec.updated||c.rec.added), notes:c.rec.notes}));
  var ul=el("ul","lcd-menu cb-list"), items=menuItems();
  items.forEach(function(it,i){ row(ul,it[1],null,i===B.mpick,function(){ B.mpick=i; menuGo(); }); });
  root.appendChild(ul); root.appendChild(info);
  softkeys({b:{label:tr("cardbox.sk.back"), fn:back}, a:{label:tr("cardbox.sk.ok"), fn:menuGo}});
}
function menuGo(){
  var it=menuItems()[B.mpick][0]; sfx("tap");
  /* the sample deck comes back from the runtime's own copy: no file to find */
  if(it==="reimport"){ if(B.cur && B.cur.rec.file===SAMPLE.split("/").pop()) sample(); else pickFile(); }
  else if(it==="del") setPage("del");
  else setPage("help");
}
function renderDel(){
  var c=B.cur; title(tr("cardbox.delete"));
  root.appendChild(el("p","cb-ask",tr("cardbox.delask",{name:LP.noEmoji(c.rec.name), n:c.rec.cards})));
  acts([{label:tr("cardbox.sk.delete"), fn:delBox}, {label:tr("cardbox.sk.cancel"), ghost:true, fn:back}]);
  softkeys({b:{label:tr("cardbox.sk.cancel"), fn:back}, a:{label:tr("cardbox.sk.delete"), fn:delBox}});
}
/* progress first, then the box's document (it leaves the shelf), then its parts; what a killed page leaves is swept */
function delBox(){
  var c=B.cur, id=c.id, jobs=[];
  for(var i=0;i<CB.CHUNKS;i++) jobs.push(prog(id).doc("p"+i).delete());
  jobs.push(prog(id).doc("day").delete());
  dropUrls();
  Promise.all(jobs).then(function(){ return B.refs.boxes.doc(id).delete(); }).then(function(){
    delete B.boxes[id]; delete B.today[id]; B.cur=null; B.pick=0;
    toast(tr("cardbox.deleted",{name:LP.noEmoji(c.rec.name)})); sfx("ok"); setPage("shelf");
    return dropParts(id,null);
  }).then(null,function(){ toast(tr("cardbox.delfail")); sfx("err"); });
}
/* every files and imports key of a box but those of gen keep (null: all of them) */
function dropParts(id,keep){
  return P.files.keys("cardbox/"+id+"/").then(function(ks){
    return Promise.all(ks.filter(function(k){ return !keep || k.split("/")[2]!==keep; }).map(function(k){ return P.files.del(k); }));
  }).then(function(){ if(!keep) return P.imports.delPrefix("cardbox/"+id+"/"); });
}
/* a crashed import's leftovers: parts with no box, or of a gen the box no longer uses. Not while a restore is half done,
   never a box being imported now */
function sweep(){
  /* only over a shelf that was read: an unread one would make every box look like a leftover */
  if(!B.loaded) return Promise.resolve();
  var half=P.restorePending ? P.restorePending() : Promise.resolve(false);
  return half.then(function(on){
    if(on) return;
    return Promise.all([P.files.keys("cardbox/"), P.imports.keys("cardbox/")]).then(function(r){
      r[0].forEach(function(k){
        var p=k.split("/"), rec=B.boxes[p[1]];
        if(B.importing[p[1]]) return;
        if(!rec || rec.gen!==p[2]) P.files.del(k).then(null,function(){});
      });
      var gone={};
      r[1].forEach(function(k){ var id=k.split("/")[1]; if(!B.boxes[id] && !B.pend[id] && !B.importing[id]) gone[id]=true; });
      return Promise.all(Object.keys(gone).map(function(id){ return P.imports.delPrefix("cardbox/"+id+"/"); }));
    });
  }).then(null,function(){});
}

/* ---------- import ---------- */
var fileInput=null;
function pickFile(){
  if(B.busy) return;
  if(!fileInput){
    fileInput=el("input"); fileInput.type="file"; fileInput.accept=".apkg,.colpkg"; fileInput.hidden=true;
    fileInput.addEventListener("change",function(){ var f=this.files && this.files[0]; this.value=""; if(f) chosen(f); });
    $("v-cardbox").appendChild(fileInput);
  }
  fileInput.click();
}
function chosen(f){
  if(!/\.(apkg|colpkg)$/i.test(f.name)){ toast(tr("cardbox.notapkg")); sfx("err"); return; }
  var est=navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(null,function(){ return null; }) : Promise.resolve(null);
  est.then(function(e){
    /* pictures and sounds as they are, the notes as text, and a margin: about one and a half times the package */
    var need=Math.round(f.size*1.5)+20*1048576;
    if(e && e.quota && e.quota-(e.usage||0)<need){ toast(tr("cardbox.nospace",{need:mb(need), free:mb(Math.max(0,e.quota-(e.usage||0)))}),6000); sfx("err"); return; }
    if(f.size>B.big){ B.pending=f; B.back=B.page; setPage("big"); return; }
    run(f);
  });
}
function renderBig(){
  title(tr("cardbox.bigtitle"));
  root.appendChild(el("p","cb-ask",tr("cardbox.big",{size:mb(B.pending.size)})));
  acts([{label:tr("cardbox.sk.goon"), fn:function(){ var f=B.pending; B.pending=null; run(f); }},
    {label:tr("cardbox.sk.cancel"), ghost:true, fn:function(){ B.pending=null; setPage(B.back||"shelf"); }}]);
  softkeys({b:{label:tr("cardbox.sk.cancel"), fn:function(){ B.pending=null; setPage(B.back||"shelf"); }},
    a:{label:tr("cardbox.sk.goon"), fn:function(){ var f=B.pending; B.pending=null; run(f); }}});
}
function renderImport(){
  var b=B.busy; title(tr("cardbox.importing"),b.file);
  var p=el("div","cb-progress"), bar=el("i");
  bar.style.width=(b.total ? Math.round(100*b.done/b.total) : 0)+"%"; p.appendChild(bar);
  root.appendChild(el("p","cb-ask",b.total ? tr("cardbox.media",{n:b.done, of:b.total}) : tr("cardbox.reading")));
  root.appendChild(p);
  root.appendChild(el("p","hint cb-note",tr(b.cancel ? "cardbox.stopping" : "cardbox.stay")));
  if(!b.cancel) acts([{label:tr("cardbox.sk.cancel"), ghost:true, fn:cancelImport}]);
  softkeys(b.cancel ? {} : {b:{label:tr("cardbox.sk.cancel"), fn:cancelImport}});
}
function cancelImport(){ if(B.busy && !B.busy.cancel){ B.busy.cancel=true; sfx("tap"); busyShow(true); } }
function cancelled(){ var e=new Error("cancelled"); e.code="cancelled"; return e; }
/* the progress at most five times a second: a page drawn for every file costs the phone time too */
var shown=0;
function busyShow(now){
  if(!B.live || B.page!=="import") return;
  var t=Date.now(), b=B.busy;
  if(now===true || !b || b.done===b.total || t-shown>200){ shown=t; render(); }
}
/* the notes of every kept box, by guid, to find the box a package belongs to */
function guidsOf(id){
  var rec=B.boxes[id], parts=[];
  for(var i=0;i<rec.chunks;i++) parts.push(P.files.get("cardbox/"+id+"/"+rec.gen+"/n"+i));
  return Promise.all(parts).then(function(a){
    var notes=[]; a.forEach(function(p){ if(Array.isArray(p)) notes=notes.concat(p); });
    return notes;
  });
}
function run(file){
  if(B.busy) return;
  B.busy={file:file.name, done:0, total:0}; setPage("import");
  P.persist().catch(function(){});
  var id=null, isNew=true, gen=uid(), old=null, have={}, res=null, got=0, kept=0, notesOf={}, batch=[], batchBytes=0;
  var job=APKG.read(file,{inflate:function(u8){ return window.LopdaInflate.raw(u8); },
    ready:function(r){
      res=r;
      if(B.busy.cancel) throw cancelled();
      if(!r.deck.notes.length){ var e=new Error("empty"); e.code="empty"; throw e; }
      var list=ids();
      return Promise.all(list.map(guidsOf)).then(function(all){
        var sets={};
        list.forEach(function(k,i){ notesOf[k]=all[i]; sets[k]=all[i].map(function(n){ return n.g; }); });
        var m=CB.match(sets,r.deck.notes.map(function(n){ return n.g; }));
        if(m){ id=m; isNew=false; old=notesOf[m]; B.importing[id]=true; return P.imports.keys("cardbox/"+id+"/m/"); }
        /* a new box: an import of the same file that stopped halfway goes on where it stopped (its media are kept) */
        Object.keys(B.pend).forEach(function(k){ if(!id && B.pend[k].file===file.name && B.pend[k].size===file.size) id=k; });
        id=id||uid();
        B.importing[id]=true;
        var mark={file:file.name, size:file.size, started:(B.pend[id] && B.pend[id].started)||Date.now()};
        B.pend[id]=mark;
        /* written before any media: the media of a stopped import stay listed (and can be thrown away) instead of hidden */
        return B.refs.pend.doc(id).set(mark).then(function(){ return P.imports.keys("cardbox/"+id+"/m/"); });
      }).then(function(ks){ var pre=mkey(id,""); ks.forEach(function(k){ have[k.slice(pre.length)]=true; }); });
    },
    wantMedia:function(item){ return !have[item.name]; },
    /* a few MB at a time in one transaction: on the iPhone every IndexedDB transaction costs, one per file was far too slow */
    onMedia:function(item,blob){
      if(B.busy.cancel) return Promise.resolve(flush()).then(function(){ throw cancelled(); });
      batch.push({key:mkey(id,item.name), value:blob, name:item.name}); batchBytes+=blob.size;
      if(batch.length>=BATCH_N || batchBytes>=BATCH_BYTES) return flush().then(stopIfCancelled);
    },
    flush:function(){ return Promise.resolve(flush()).then(stopIfCancelled); },
    progress:function(done,total){ B.busy.done=done; B.busy.total=total; busyShow(); }});
  function stopIfCancelled(){ if(B.busy && B.busy.cancel) throw cancelled(); }
  function flush(){
    var list=batch; batch=[]; batchBytes=0;
    if(!list.length) return null;
    return P.imports.putMany(list.map(function(x){ return {key:x.key, value:x.value}; })).then(function(r){
      /* write once: a file of that name and another size already kept stays (exists) */
      got+=r.written.length; kept+=r.exists.length;
      list.forEach(function(x){ have[x.name]=true; });
    });
  }
  job.then(function(r){
    var deck=r.deck, added=deck.notes.length, metaOld=null;
    var prev=isNew ? Promise.resolve(null) : P.files.get("cardbox/"+id+"/"+B.boxes[id].gen+"/meta");
    return prev.then(function(m){
      metaOld=m;
      if(!isNew){ var mg=CB.merge({types:m.types, decks:m.decks, notes:old},deck); deck=mg.deck; added=mg.added; }
      var names={}, bytes=isNew ? 0 : B.boxes[id].mbytes;
      ((metaOld && metaOld.media)||[]).forEach(function(n){ names[n]=true; });
      r.media.forEach(function(x){
        if(!(x.stored || x.skipped || have[x.name])) return;
        if(isNew) bytes+=x.size||x.zsize||0; else if(x.stored && bytes!=null) bytes+=x.size||0;
        names[x.name]=true;
      });
      return writeBox(id,gen,deck,Object.keys(names),file,isNew,bytes);
    }).then(function(rec){
      var oldGen=isNew ? null : B.boxes[id].gen;
      B.boxes[id]=rec; delete B.importing[id];
      if(B.pend[id]){ delete B.pend[id]; B.refs.pend.doc(id).delete().then(null,function(){}); }
      usage();
      if(oldGen) dropParts(id,gen);
      var name=LP.noEmoji(rec.name);
      if(isNew) toast(tr("cardbox.imported",{name:name, n:rec.cards}),4000);
      else if(added || got) toast(tr("cardbox.updated",{name:name, n:added, m:got}),5000);
      else toast(tr("cardbox.same",{name:name}),4000);
      sfx("ok");
      B.busy=null; B.pick=ids().indexOf(id);
      return countToday(id).then(function(){ if(B.live) enter(id); else B.page="shelf"; });
    });
  }).catch(function(e){
    /* a package found bad before any media was written is thrown away; once media are stored (the 未完成 document is
       written first), nothing is: whatever stopped it, what was stored waits to go on or to be deleted */
    var code=e && e.code, mine=id, bad=/^(newer|notanki|empty|zip64|badzip|badapkg|badsqlite|nozstd)$/.test(code||"") && !(mine && B.pend[mine]);
    if(mine){
      delete B.importing[mine];
      if(!isNew) dropParts(mine,B.boxes[mine] && B.boxes[mine].gen);
      /* a broken package is thrown away whole; anything else (the page left, a full phone) keeps the media stored so far,
         and choosing the same file again goes on from there */
      else if(bad){ delete B.pend[mine]; B.refs.pend.doc(mine).delete().then(null,function(){}); dropParts(mine,null); }
      else dropParts(mine,"-");
    }
    B.busy=null; usage();
    var left=isNew && mine && !bad && B.pend[mine];
    var msg=code==="cancelled" ? tr("cardbox.cancelled")
      : code==="quota_exceeded" || (e && e.name==="QuotaExceededError") ? tr("cardbox.full")
      : code==="newer" ? tr("cardbox.newer") : code==="notanki" ? tr("cardbox.notdeck") : code==="empty" ? tr("cardbox.empty")
      : code==="zip64" ? tr("cardbox.zip64") : tr("cardbox.importfail",{msg:String((e&&e.message)||code||e).slice(0,80)});
    sfx(code==="cancelled" ? "tap" : "err");
    /* stopped with media stored: straight to the page that goes on or deletes, the reason on it */
    if(left){ B.pend[mine].why=msg; B.pendId=mine; if(B.live) setPage("pend"); else B.page="shelf"; return; }
    toast(msg,6000);
    if(B.live) setPage(B.cur ? "box" : "shelf"); else B.page="shelf";
  });
}
/* the parts first, under a new gen; the box's document last: only then the box (or its new version) exists */
function writeBox(id,gen,deck,media,file,isNew,mbytes){
  var base="cardbox/"+id+"/"+gen+"/", chunks=Math.ceil(deck.notes.length/CHUNK), jobs=[], cards=0;
  deck.notes.forEach(function(n){ cards+=n.c.length; });
  return P.files.put(base+"meta",{types:deck.types, decks:deck.decks, media:media}).then(function(){
    for(var i=0;i<chunks;i++) jobs.push(P.files.put(base+"n"+i,deck.notes.slice(i*CHUNK,(i+1)*CHUNK)));
    return Promise.all(jobs);
  }).then(function(){
    var was=isNew ? null : B.boxes[id], now=Date.now();
    var rec={v:1, name:was ? was.name : CB.nameOf(deck,file.name), file:file.name, size:file.size, added:was ? was.added : now, updated:now,
      gen:gen, chunks:chunks, notes:deck.notes.length, cards:cards};
    if(mbytes!=null) rec.mbytes=mbytes;
    return B.refs.boxes.doc(id).set(rec).then(function(){ return rec; });
  });
}

/* ---------- an import that stopped halfway ---------- */
function renderPend(){
  var r=B.pend[B.pendId]; if(!r){ setPage("shelf"); return; }
  title(tr("cardbox.pendtitle"));
  if(r.why) root.appendChild(el("p","hint cb-warn",r.why));
  root.appendChild(el("p","cb-ask",tr("cardbox.pendask",{file:r.file, size:mb(r.size||0)})));
  acts([{label:tr("cardbox.goon"), fn:pickFile}, {label:tr("cardbox.pendrm"), ghost:true, fn:dropPending}]);
  softkeys({b:{label:tr("cardbox.sk.back"), fn:function(){ setPage("shelf"); }}, start:{label:tr("cardbox.sk.delete"), fn:dropPending},
    a:{label:tr("cardbox.sk.goon"), fn:pickFile}});
}
function dropPending(){
  var id=B.pendId; if(!id || B.busy) return;
  delete B.pend[id];
  B.refs.pend.doc(id).delete().then(function(){ return dropParts(id,null); }).then(function(){ toast(tr("cardbox.pendgone")); sfx("ok"); usage(); },function(){ toast(tr("cardbox.delfail")); sfx("err"); });
  setPage("shelf");
}

/* ---------- help ---------- */
function renderHelp(){
  title(tr("cardbox.sk.help"));
  var d=el("div","cb-help");
  for(var i=1;i<=6;i++) d.appendChild(el("p",null,tr("cardbox.help."+i)));
  root.appendChild(d);
  softkeys({b:{label:tr("cardbox.sk.back"), fn:function(){ setPage(B.cur ? "box" : "shelf"); }}});
}

/* ---------- keys (on release, see below): A confirms, B goes back, START the screen's extra action, SELECT the guide / the sound ---------- */
var byKey=false;
function key(b){
  byKey=b==="up"||b==="down"||b==="left"||b==="right";
  try{ key_(b); } finally { byKey=false; }
}
function key_(b){
  var p=B.page, n;
  if(p==="shelf"){
    n=shelfRows();
    if(b==="up"||b==="down"){ B.pick=Math.max(0,Math.min(n-1,B.pick+(b==="up"?-1:1))); sfx("move"); render(); }
    else if(b==="a") shelfA();
    else if(b==="start") pickFile();
    else if(b==="select") setPage("help");
  } else if(p==="box"){
    var rows=boxRows(), at=rows.indexOf(B.cur.only||null);
    if((b==="up"||b==="down") && rows.length>1){ B.cur.only=rows[Math.max(0,Math.min(rows.length-1,at+(b==="up"?-1:1)))]; sfx("move"); render(); }
    else if((b==="right"||b==="left") && B.cur.only) toggle(B.cur.only,b==="right");
    else if(b==="a") boxA();
    else if(b==="b") back();
    else if(b==="start"){ B.mpick=0; setPage("menu"); }
  } else if(p==="card"){
    if(b==="up"||b==="down") enterSel();
    else if(b==="b") back();
    else if(b==="select") replay();
    else if(B.side==="q"){ if(b==="a") flip(); }
    else if(b==="a"||b==="right") answer(true);
    else if(b==="start"||b==="left") answer(false);
  } else if(p==="menu"){
    if(b==="up"||b==="down"){ B.mpick=Math.max(0,Math.min(menuItems().length-1,B.mpick+(b==="up"?-1:1))); sfx("move"); render(); }
    else if(b==="a") menuGo(); else if(b==="b") back();
  } else if(p==="del"){ if(b==="a") delBox(); else if(b==="b") back(); }
  else if(p==="done"){ if(b==="a" && freshLeft(B.cur)) more(); else if(b==="a"||b==="b") back(); }
  else if(p==="big"){ if(b==="a"){ var f=B.pending; B.pending=null; run(f); } else if(b==="b"){ B.pending=null; setPage(B.back||"shelf"); } }
  else if(p==="import"){ if(b==="b") cancelImport(); }
  else if(p==="pend"){ if(b==="a") pickFile(); else if(b==="start") dropPending(); else if(b==="b") setPage("shelf"); }
  else if(p==="help"){ if(b==="b"||b==="a") setPage(B.cur ? "box" : "shelf"); }
}
if(window.LOPDA_DEBUG) window.LOPDA_DEBUG.cardbox={B:B, AU:AU, sweep:sweep, SEL:SEL, LOOK:LOOK};
/* on the release, as the dictionary's A: iOS opens the file picker and lets a sound start only there */
LP.padRoute("cardbox",function(b,down){
  if($("v-cardbox").hidden) return false;
  /* a selection takes the press too (A held extends it); everything else acts on the release */
  if(B.page==="card" && (SEL.s || LOOK.def)) lookKey(b,down); else if(!down) key(b);
  return true;
});

/* while a card is up, HOME leaves only when held (core.js holdToLeave), as in a guarded app: a thumb on its way to 记得
   costs nothing. Every answer is already saved; what a brush of HOME would lose is the sitting itself. */
LP.addLeaveGuard(function(key){
  return key==="home" && B.live && B.page==="card" && !$("v-cardbox").hidden ? tr("cardbox.guard") : null;
});

/* ---------- home icon: a card box, its lid open, cards standing in it ---------- */
var ICON=["................","................","...0000000000...","...0333333330...","..003333333300..","..033033033030..","..030030030030..","..0000000000000.","..0222222222220.","..0233333333320.","..0232222222320.","..0233333333320.","..0222222222220.","..0000000000000.","................","................"];

LP.builtin({id:"cardbox", label:"app.cardbox", icon:function(){ return ICON; }, view:"cardbox", quick:true,
  open:function(){
    B.live=true;
    root=$("cb-root"); keys=$("cb-keys");
    if(!B.busy && B.page!=="import"){ B.page="shelf"; B.cur=null; }
    LP.show("cardbox");
    render();
    if(B.refs) load().then(function(){ return Promise.all(ids().map(countToday)); }).then(function(){ if(B.live && B.page==="shelf") render(); });
  },
  leave:function(){ if(!B.live) return; B.live=false; stopSound(); if(SEL.s) SEL.end(); closeDef(true); LP.keepAwake(false); },
  lang:function(){ if(B.live) render(); },
  pause:function(){ stopSound(); },
  claim:function(who){ if(who!=="cardbox") stopSound(); },
  restore:function(){ B.stopped=true; stopSound(); },
  ready:function(){
    var base=LP.S.db.doc("data/users/local/cardbox");
    B.refs={boxes:base.collection("boxes"), pend:base.collection("pending")};
    load().then(sweep);
  }});
})();
