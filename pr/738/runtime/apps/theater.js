/*
 * Lo-PDA built-in: 剧场 / Theater. Plays Ink stories (inkle's scripting language; the engine is inkjs, MIT, loaded from
 * runtime/vendor/inkjs only when the theater opens). Design: docs/design/theater.md, decisions.md section 115.
 *
 * Pages, one view: shelf (the stories as cases on planks, the samples as empty cases until taken down), story (the cover, one
 * big button to go on, then start over, a save, settings, about), about (the story's facts, what the handheld makes of it,
 * delete), play, log (what was said), menu (START while playing: a pause card over the stage), slots (save or load),
 * text (settings: size and font), import (progress), del (asked once). decisions.md section 115.3.
 * A story with backgrounds or figures plays on a 320 x 180 four-tone stage over a text box; one without is a page of words
 * that scrolls, as in a web ink player (runtime/theater-play.js layout()).
 *
 * Kept (decisions.md section 100: what a re-import gives back goes to imports, the player's own progress is always backed up):
 *   doc     data/users/local/theater/stories/<id>   {v:1, title, author, file, added, langs, layout, report, pics, sounds, bytes,
 *                                                     meta: {zh|en: {title, author, license, note}}, cover (the first bg)}
 *           written LAST: a story exists only once its parts are all written
 *   doc     .../stories/<id>/saves/auto|s1..s9      {v:1, lang, at, label, state, stage, cur, log, ended}   (theater-play.js save())
 *   doc     .../stories/<id>/saves/meta             {endings: {title: at}}
 *   imports theater/<id>/s/<lang>                    the compiled story (JSON text)
 *   imports theater/<id>/p/<bg|fig>/<path>           a picture dithered to four tones: 4 header bytes (w, h), then one byte a pixel
 *                                                     (0-3 the tones, 4 clear)
 *   imports theater/<id>/a/<path>                    a sound as it came (mp3, m4a, wav, ogg)
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, tr=LP.tr, P=window.LopdaPlatform;
var T=window.LopdaInkTags, SP=window.LopdaStoryPack, PLAY=window.LopdaTheaterPlay, Z=window.LopdaZip, F=window.LopdaFinder;
var toast=LP.toast, sfx=LP.sfx, own=LP.own, put=LP.put, uid=LP.uid;
var W=320, H=180, FIG_W=200, FIG_H=172, SLOTS=["s1","s2","s3","s4","s5","s6","s7","s8","s9"];   /* the stage: decisions.md section 115.1 */
var TONES=[[0x1f,0x2a,0x14],[0x4a,0x5a,0x32],[0x7d,0x8a,0x58],[0xa3,0xad,0x7e]];

var B={refs:null, loaded:false, loading:null, stories:{}, page:"shelf", pick:0, spick:0, mpick:0, cur:null, live:false,
  busy:null, stopped:false};

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function mb(n){ return n>=1048576 ? (Math.round(n/104857.6)/10)+" MB" : Math.max(1,Math.round(n/1024))+" KB"; }
function ids(){ return Object.keys(B.stories).sort(function(a,b){ return (B.stories[b].played||B.stories[b].added||0)-(B.stories[a].played||B.stories[a].added||0); }); }
function saves(id){ return B.refs.stories.doc(id).collection("saves"); }
function lang(){ return LP.I18N.lang==="en" ? "en" : "zh"; }

/* ---------- the engine, loaded once, only here ---------- */
var inkLoading=null;
function ink(){
  if(window.inkjs) return Promise.resolve(window.inkjs);
  if(inkLoading) return inkLoading;
  inkLoading=new Promise(function(ok,no){
    var sc=document.createElement("script"); sc.src="vendor/inkjs/ink-full.js";
    sc.onload=function(){ window.inkjs ? ok(window.inkjs) : no(new Error("inkjs")); };
    sc.onerror=function(){ inkLoading=null; no(new Error("inkjs")); };
    document.head.appendChild(sc);
  });
  return inkLoading;
}

/* ---------- loading the shelf ---------- */
function load(){
  if(B.loading) return B.loading;
  B.loading=B.refs.stories.get().then(function(q){
    B.stories={};
    q.docs.forEach(function(d){ var r=own(d.data()); if(r && r.v===1 && r.title) B.stories[d.id]=r; });
    B.loaded=true;
    if(B.live) render();
  },function(){ B.loading=null; });
  return B.loading;
}

/* ---------- pages ---------- */
var root=null, keys=null, byKey=false;
function softkeys(k){ LP.softkeys(keys,k); }
function setPage(p){ B.page=p; byKey=false; render(); }
function title(text,small){
  var h=el("div","th-title"); h.appendChild(el("b",null,text));
  if(small) h.appendChild(el("small",null,small));
  root.appendChild(h);
}
function row(list,text,meta,on,fn,off){
  on=on && B.keyNav;   /* the pointer shows only while keys move it; a finger takes the row it taps */
  var li=el("li",(on?"on":"")+(off?" off":"")), b=el("button");
  b.type="button"; b.appendChild(el("span",null,text)); if(meta) b.appendChild(el("small",null,meta));
  b.onclick=fn; li.appendChild(b); list.appendChild(li);
  if(on && byKey) setTimeout(function(){ if(li.scrollIntoView) li.scrollIntoView({block:"nearest"}); },0);
}
function render(){
  if(!root || !B.live) return;
  root.textContent=""; root.className="th-page thp-"+B.page;
  applyText();
  ({shelf:renderShelf, story:renderStory, play:renderPlay, log:renderLog, menu:renderMenu, slots:renderSlots, text:renderText,
    import:renderImport, del:renderDel, about:renderAbout})[B.page]();
  LP.keepAwake(B.page==="play" || B.page==="menu" || B.page==="import");
}

/* ---------- the shelf: the stories as cases on planks, three to a plank, the cover their first picture ---------- */
/* the two samples stand on the shelf as empty cases until they are taken down (imported); one taken down and deleted comes back */
var SAMPLES=[{id:"rain", file:"samples/theater-demo.zip", title:"theater.sample.rain", cover:{zh:"pics/outside.zh.png", en:"pics/outside.en.png"}},
  {id:"intercept", file:"samples/the-intercept.zip", title:"theater.sample.intercept"}];
var PER=3;
function fileOf(s){ return s.file.split("/").pop(); }
function stem(name){ return String(name||"").replace(/\.[^.]*$/,"").toLowerCase(); }
/* the sample a story is, by the name it was imported under with any extension: the first previews took 雨站 down as
   theater-demo.lostory, and an old record must not stand beside its own empty case (owner, 2026-12-20) */
function sampleOf(r){
  var st=stem(r.file);
  for(var i=0;i<SAMPLES.length;i++) if(stem(fileOf(SAMPLES[i]))===st) return SAMPLES[i];
  return null;
}
function nm(r,k){
  var m=r.meta && r.meta[lang()], v=m && m[k];
  /* an old sample record keeps one title: the sample's own name in the language shown */
  if(!v && k==="title" && !r.meta && sampleOf(r)) v=tr(sampleOf(r).title);
  return LP.noEmoji(v || r[k] || "");
}
/* two shelves: the player's own stories with the import case at the end, then the samples, taken down or not */
function shelfItems(){
  var mine=[], taken={};
  ids().forEach(function(id){ var sm=sampleOf(B.stories[id]); if(sm && !taken[sm.id]) taken[sm.id]=id; else mine.push({k:"story", id:id, sec:"mine"}); });
  mine.push({k:"import", sec:"mine"});
  SAMPLES.forEach(function(s){ mine.push(taken[s.id] ? {k:"story", id:taken[s.id], sec:"samples"} : {k:"sample", s:s, sec:"samples"}); });
  return mine;
}
/* the cases in rows as drawn: a row never runs across from one shelf to the other */
function shelfRowsOf(items){
  var rows=[], row=null, sec=null;
  items.forEach(function(it,i){ if(it.sec!==sec || row.length===PER){ row=[]; rows.push(row); sec=it.sec; } row.push(i); });
  return rows;
}
function renderShelf(){
  title(tr("theater.title"));
  if(!B.loaded){ root.appendChild(el("p","th-note",tr("theater.loading"))); softkeys({}); return; }
  var items=shelfItems(); B.pick=Math.max(0,Math.min(items.length-1,B.pick));
  var shelf=el("div","th-shelf"), sec=null;
  shelfRowsOf(items).forEach(function(r){
    var first=items[r[0]];
    if(first.sec!==sec){ sec=first.sec; shelf.appendChild(el("div","th-shelfname",tr(sec==="mine" ? "theater.mine" : "theater.samples"))); }
    var plank=el("div","th-plank");
    r.forEach(function(i){
      var on=B.keyNav && i===B.pick, c=caseOf(items[i],on);
      c.onclick=function(){ B.pick=i; B.keyNav=false; shelfA(); };
      plank.appendChild(c);
      if(on && byKey) setTimeout(function(){ if(c.scrollIntoView) c.scrollIntoView({block:"nearest"}); },0);
    });
    shelf.appendChild(plank);
  });
  root.appendChild(shelf);
  /* the case pointed at and where it stands: only while keys move the pointer, a finger opens the case it taps */
  if(B.keyNav) root.appendChild(caption(items[B.pick]));
  var k={start:{label:tr("theater.sk.import"), fn:pickFile}};
  if(B.keyNav) k.a={label:tr("theater.sk.open"), fn:shelfA};
  softkeys(k);
}
/* one case: a story with pictures shows its first background under a title band; words alone, the title large on the case */
function caseOf(it,on){
  var b=el("button","th-case"+(on?" on":"")); b.type="button";
  if(it.k==="import"){ b.className+=" th-ghost th-add"; b.appendChild(el("b",null,"+")); b.appendChild(el("small",null,tr("theater.importcase"))); return b; }
  if(it.k==="sample"){
    var sp=sampleCover(it.s);
    b.className+=" th-ghost";
    if(sp){ b.appendChild(el("span","th-band",tr(it.s.title))); var sc=el("canvas","th-cover"); paintCover(sc,sp); b.appendChild(sc); }
    else b.appendChild(el("span","th-casetitle",tr(it.s.title)));
    b.appendChild(el("small",null,tr("theater.ghost"))); return b;
  }
  var r=B.stories[it.id], pic=cover(it.id);
  if(pic){
    b.appendChild(el("span","th-band",nm(r,"title")));
    var cv=el("canvas","th-cover"); paintCover(cv,pic); b.appendChild(cv);
  }else b.appendChild(el("span","th-casetitle",nm(r,"title")));
  return b;
}
function caption(it){
  var d=el("div","th-caption");
  if(!it) return d;
  if(it.k==="import"){ d.appendChild(el("b",null,tr("theater.import"))); d.appendChild(el("p",null,tr("theater.importhint"))); return d; }
  if(it.k==="sample"){ d.appendChild(el("b",null,tr(it.s.title))); d.appendChild(el("p",null,tr("theater.samplehint"))); return d; }
  var r=B.stories[it.id], a=lastOf(it.id);
  d.appendChild(el("b",null,nm(r,"title")));
  d.appendChild(el("p",null,a ? tr("theater.cap.last",{label:LP.noEmoji(a.label||"")}) : a===null ? tr("theater.cap.new") : ""));
  return d;
}
/* the pointer starts on the story read last, wherever its shelf: the case a key is most likely for */
function lastPick(){
  var l=ids(), items=shelfItems(), i=-1;
  if(l.length) items.forEach(function(it,k){ if(it.id===l[0]) i=k; });
  return Math.max(0,i);
}
function shelfA(){
  var it=shelfItems()[B.pick]; if(!it) return;
  if(it.k==="story") openStory(it.id); else if(it.k==="sample") sample(it.s); else pickFile();
}
/* where the autosave stands, read once a story is pointed at: {label, at} | null (not started) | undefined (reading) */
function lastOf(id){
  B.last=B.last||{};
  if(!(id in B.last)){
    B.last[id]=undefined;
    saves(id).doc("auto").get().then(function(d){ var v=d && d.exists ? own(d.data()) : null; B.last[id]=v ? {label:v.label||"", at:v.at} : null; if(B.page==="shelf") render(); },function(){ B.last[id]=null; });
  }
  return B.last[id];
}
/* the cover: the story's first background (decisions.md section 115.3), read from imports once */
function coverKey(r){
  if(r.cover && r.pics && r.pics[r.cover]==="bg") return r.cover;
  var k=Object.keys(r.pics||{}).filter(function(p){ return r.pics[p]==="bg"; });
  return k.length ? k[0] : null;
}
function cover(id){
  B.covers=B.covers||{};
  var r=B.stories[id], key=coverKey(r);
  if(!key) return null;
  if(!(id in B.covers)){
    B.covers[id]=null;
    P.imports.get("theater/"+id+"/p/bg/"+key).then(function(b){ return b ? b.arrayBuffer() : null; }).then(function(ab){
      if(!ab) return;
      var u=new Uint8Array(ab); B.covers[id]={w:u[0]|(u[1]<<8), h:u[2]|(u[3]<<8), px:u.subarray(4)};
      if(B.page==="shelf" || B.page==="story") render();
    },function(){});
  }
  return B.covers[id];
}
/* a sample not yet on the shelf shows its cover too: the picture read from the sample's own zip (cached offline) once */
function sampleCover(sm){
  if(!sm.cover) return null;
  B.scovers=B.scovers||{};
  var key=sm.file+"#"+lang(), name=sm.cover[lang()];
  if(!(key in B.scovers)){
    B.scovers[key]=null;
    var src=null;
    fetch(sm.file).then(function(r){ if(!r.ok) throw new Error("HTTP "+r.status); return r.blob(); }).then(function(b){
      src=Z.source(b); return Z.listFrom(src);
    }).then(function(list){
      var e=list.filter(function(x){ return x.name===name; })[0];
      if(!e) return null;
      return Z.readFrom(src,e,inflate).then(function(u8){ return dither(new Blob([u8],{type:picType(name)}),"bg"); });
    }).then(function(px){
      if(!px) return;
      B.scovers[key]={w:px[0]|(px[1]<<8), h:px[2]|(px[3]<<8), px:px.subarray(4)};
      if(B.page==="shelf") render();
    },function(){});
  }
  return B.scovers[key];
}
/* the middle of the picture at the case's shape (17:18), tone for tone */
function paintCover(cv,pic){
  var h=pic.h, w=Math.min(pic.w,Math.round(h*17/18)), x0=(pic.w-w)>>1;
  cv.width=w; cv.height=h;
  var ctx=cv.getContext("2d"), img=ctx.createImageData(w,h), d=img.data;
  for(var y=0;y<h;y++) for(var x=0;x<w;x++){ var v=pic.px[y*pic.w+x0+x], t=TONES[v>3?3:v], i=(y*w+x)*4; d[i]=t[0]; d[i+1]=t[1]; d[i+2]=t[2]; d[i+3]=255; }
  ctx.putImageData(img,0,0);
}

/* ---------- the story's page: the cover, one big button to go on, the rest smaller under it ---------- */
function storyItems(){
  var c=B.cur, items=[{k:c.auto ? "go" : "new", label:tr(c.auto ? "theater.continue" : "theater.start"), main:true}];
  if(c.auto) items.push({k:"new", label:tr("theater.restart")});
  if(c.slots.length) items.push({k:"load", label:tr("theater.load")});
  items.push({k:"settings", label:tr("theater.settings")});
  items.push({k:"about", label:tr("theater.about")});
  return items;
}
function renderStory(){
  var c=B.cur, r=c.rec, pic=cover(c.id);
  title(tr("theater.title")+" · "+nm(r,"title"));
  if(pic){ var cv=el("canvas","th-hero"); cv.width=pic.w; cv.height=pic.h; paintPic(cv,pic); root.appendChild(cv); }
  else { var hb=el("div","th-hero th-herotext"); hb.appendChild(el("b",null,nm(r,"title"))); root.appendChild(hb); }
  var h=el("div","th-head"); h.appendChild(el("b",null,nm(r,"title")));
  if(nm(r,"author")) h.appendChild(el("small",null,nm(r,"author")));
  root.appendChild(h);
  if(c.auto) root.appendChild(el("p","th-line",tr("theater.lastseen",{label:LP.noEmoji(c.auto.label||""), when:when(c.auto.at)})));
  var items=storyItems(); B.spick=Math.max(0,Math.min(items.length-1,B.spick));
  var main=el("button","th-primary"+(B.keyNav && B.spick===0?" on":"")); main.type="button";
  main.appendChild(el("i",null,"\u25b6")); main.appendChild(el("span",null,items[0].label));
  main.onclick=function(){ B.spick=0; storyGo(items[0].k); };
  root.appendChild(main);
  var row2=el("div","th-secs");
  items.slice(1).forEach(function(it,j){
    var b=el("button","th-sec"+(B.keyNav && B.spick===j+1?" on":""),it.label); b.type="button";
    b.onclick=function(){ B.spick=j+1; storyGo(it.k); };
    row2.appendChild(b);
  });
  root.appendChild(row2);
  var e=Object.keys(c.endings||{});
  if(e.length) root.appendChild(el("p","th-line",tr("theater.endings",{n:e.length, list:e.join(lang()==="en" ? ", " : "、")})));
  if(issues(r)) root.appendChild(el("p","th-line",tr("theater.compat.see",{n:issues(r)})));
  softkeys({start:{label:tr("theater.sk.settings"), fn:function(){ storyGo("settings"); }}, b:{label:tr("theater.sk.shelf"), fn:back},
    a:{label:items[B.spick].label, fn:function(){ storyGo(storyItems()[B.spick].k); }}});
}
function storyGo(k){
  if(k==="go") play(B.cur.auto);
  else if(k==="new") play(null);
  else if(k==="load"){ B.slotMode="load"; B.mpick=0; setPage("slots"); }
  else if(k==="settings"){ B.tpick=0; setPage("text"); }
  else if(k==="about"){ B.cur.fold=true; B.apick=0; setPage("about"); }
}

/* ---------- about: what the story is, where it came from, what the handheld makes of it; delete at the bottom ---------- */
function compat(r){
  var rep=r.report||{}, tg=rep.tags||{}, lines=[];
  lines.push(tr("theater.rep.layout."+(r.layout||"book")));
  var unk=Object.keys(rep.unknown||{});
  if(unk.length) lines.push(tr("theater.rep.unknown",{list:unk.slice(0,8).map(function(k){ return k+"×"+rep.unknown[k]; }).join("，")}));
  if(rep.missing && rep.missing.length) lines.push(tr("theater.rep.missing",{list:rep.missing.slice(0,6).join("，")}));
  if(rep.externals && rep.externals.length) lines.push(tr("theater.rep.externals",{list:rep.externals.join("，")}));
  (rep.warnings||[]).forEach(function(w){ if(w==="ogg") lines.push(tr("theater.rep.ogg")); });
  if(tg.class) lines.push(tr("theater.rep.styles"));
  return lines;
}
function issues(r){ return compat(r).length-1; }
function aboutRows(r,c){
  var rows=[], pics=Object.keys(r.pics||{}).length, snd=(r.sounds||[]).length, e=Object.keys(c.endings||{}).length;
  rows.push([tr("theater.ab.title"),nm(r,"title")]);
  if(nm(r,"author")) rows.push([tr("theater.ab.author"),nm(r,"author")]);
  rows.push([tr("theater.ab.file"),LP.noEmoji(r.file||"")]);
  if(r.added) rows.push([tr("theater.ab.added"),day(r.added)]);
  if(r.bytes) rows.push([tr("theater.ab.size"),mb(r.bytes)]);
  if(r.langs && r.langs.length) rows.push([tr("theater.ab.langs"),r.langs.map(function(l){ return tr("theater.lang."+l); }).join(" / ")]);
  rows.push([tr("theater.ab.content"),pics || snd ? tr("theater.ab.media",{p:pics, s:snd}) : tr("theater.ab.words")]);
  rows.push([tr("theater.ab.endings"),e ? tr("theater.ab.seen",{n:e}) : tr("theater.ab.none")]);
  if(nm(r,"license")) rows.push([tr("theater.ab.license"),nm(r,"license")]);
  return rows;
}
function day(at){ var d=new Date(at), z=function(n){ return (n<10?"0":"")+n; }; return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate()); }
function renderAbout(){
  var c=B.cur, r=c.rec;
  title(tr("theater.about")+" · "+nm(r,"title"));
  var dl=el("dl","th-facts");
  aboutRows(r,c).forEach(function(kv){ dl.appendChild(el("dt",null,kv[0])); dl.appendChild(el("dd",null,kv[1])); });
  root.appendChild(dl);
  if(nm(r,"note")) root.appendChild(el("p","th-warn",nm(r,"note")));
  B.apick=Math.max(0,Math.min(1,B.apick||0));
  var n=issues(r), fold=el("button","th-fold"+(B.keyNav && B.apick===0?" on":"")); fold.type="button";
  fold.appendChild(el("i",null,c.fold ? "\u25b6" : "\u25bc"));
  fold.appendChild(el("span",null,n ? tr("theater.compat.n",{n:n}) : tr("theater.compat.ok")));
  fold.onclick=function(){ B.apick=0; aboutGo(); };
  root.appendChild(fold);
  if(!c.fold){ var d=el("div","th-report"); compat(r).forEach(function(t){ d.appendChild(el("p",null,t)); }); root.appendChild(d); }
  else if(!n) root.appendChild(el("p","th-line",tr("theater.compat.okhint")));
  var del=el("button","th-delbtn"+(B.keyNav && B.apick===1?" on":""),tr("theater.delete")+"…"); del.type="button";
  del.onclick=function(){ B.apick=1; aboutGo(); };
  root.appendChild(del);
  if(byKey) setTimeout(function(){ var on=root.querySelector(".th-fold.on,.th-delbtn.on"); if(on && on.scrollIntoView) on.scrollIntoView({block:"nearest"}); },0);
  softkeys({b:{label:tr("theater.sk.back"), fn:back}, a:{label:tr(B.apick===1 ? "theater.sk.delete" : c.fold ? "theater.sk.unfold" : "theater.sk.fold"), fn:aboutGo}});
}
function aboutGo(){
  if(B.apick===1){ setPage("del"); return; }
  B.cur.fold=!B.cur.fold; sfx("tap"); render();
}
function renderDel(){
  title(tr("theater.delete"));
  root.appendChild(el("p","th-ask",tr("theater.delask",{name:nm(B.cur.rec,"title")})));
  softkeys({b:{label:tr("theater.sk.cancel"), fn:function(){ setPage("about"); }}, a:{label:tr("theater.sk.delete"), fn:delStory}});
}
function back(){
  var p=B.page;
  if(p==="story"){ B.cur=null; setPage("shelf"); }
  else if(p==="about" || (p==="slots" && !B.run)) setPage("story");
  else if(p==="del") setPage("about");
  else if(p==="slots") setPage("menu");
  else if(p==="text") setPage(B.run ? "menu" : "story");
  else if(p==="log" || p==="menu") setPage("play");
  else setPage("shelf");
}

function openStory(id){
  if(B.busy) return;
  sfx("tap");
  var rec=B.stories[id];
  Promise.all([saves(id).get()]).then(function(a){
    var c={id:id, rec:rec, auto:null, slots:[], endings:{}};
    a[0].docs.forEach(function(d){
      var v=own(d.data()); if(!v) return;
      if(d.id==="auto") c.auto=v; else if(d.id==="meta") c.endings=v.endings||{}; else if(SLOTS.indexOf(d.id)>=0) c.slots.push(d.id);
    });
    B.cur=c; B.spick=0; B.last=B.last||{}; B.last[id]=c.auto ? {label:c.auto.label||"", at:c.auto.at} : null;
    var i=-1; shelfItems().forEach(function(it,k){ if(it.id===id) i=k; }); if(i>=0) B.pick=i;
    setPage("story");
  },function(){ toast(tr("theater.openfail")); sfx("err"); });
}
/* ---------- playing ---------- */
/* B.run: {story, runner, step (what is on screen), pick (choice), pics: {path: {w,h,px}}, urls: {path: url}, lang} */
function play(saved){
  var c=B.cur, r=c.rec, want=saved && saved.lang ? saved.lang : lang();
  var l=r.langs.indexOf(want)>=0 ? want : (r.langs.indexOf(lang())>=0 ? lang() : r.langs[0]);
  sfx("ok");
  Promise.all([ink(), P.imports.get("theater/"+c.id+"/s/"+l)]).then(function(a){
    if(!a[1]) throw new Error("missing");
    return a[1].text().then(function(json){
      var story=new a[0].Story(json);
      story.onError=function(){};
      var run=PLAY.runner(story);
      B.run={story:story, runner:run, step:null, pick:0, pics:{}, lang:l, page:[], anim:null, slide:{}};
      var first;
      if(saved){ try{ first=run.load(saved); }catch(e){ first=null; } }
      if(!first){ run.restart(); first=run.next(); }
      return preload(r).then(function(){ show(first); setPage("play"); applySound(true); });
    });
  }).then(null,function(e){ toast(tr("theater.playfail",{msg:String((e&&e.message)||e).slice(0,60)})); sfx("err"); });
}
/* every picture of the story, read once when it opens: a few KB each */
function preload(r){
  var id=B.cur.id, list=Object.keys(r.pics||{});
  return Promise.all(list.map(function(path){
    return P.imports.get("theater/"+id+"/p/"+r.pics[path]+"/"+path).then(function(b){
      if(!b) return;
      return b.arrayBuffer().then(function(ab){
        var u=new Uint8Array(ab), pic={w:u[0]|(u[1]<<8), h:u[2]|(u[3]<<8), px:u.subarray(4)};
        /* imported on the first preview's 160 x 90 stage: doubled, so it still fills the stage until imported again */
        B.run.pics[path]=r.res===W ? pic : twice(pic);
      });
    },function(){});
  }));
}
function twice(p){
  var w=p.w*2, h=p.h*2, px=new Uint8Array(w*h);
  for(var y=0;y<h;y++) for(var x=0;x<w;x++) px[y*w+x]=p.px[(y>>1)*p.w+(x>>1)];
  return {w:w, h:h, px:px};
}
function show(step){
  /* choices come up with none picked: A pressed (or the stage tapped) to go on through the lines only points at the first,
     a second A takes it, so going on fast never makes a choice by itself (owner, 2026-12-20). A tap on a choice takes it */
  var R=B.run; R.step=step; R.pick=-1;
  if(step.type==="line"){
    if(step.fade) R.fade={out:/out$/.test(step.fade), t0:Date.now(), ms:/^slow/.test(step.fade) ? FADE_SLOW_MS : FADE_MS};
    if(step.clear) R.page=[];
    if(step.sfx) step.sfx.forEach(playSfx);
    if(step.gone) step.gone.forEach(function(f){ R.slide["-"+f.who]={f:f, t0:Date.now()}; });
    if(step.end) endingSeen(step.end);
    R.card=stageLayout() ? (step.chapter || null) : null;
    if(!stageLayout() && step.chapter) R.page.push({chapter:step.chapter});
    var img=step.image && step.image!==R.lastImg ? step.image : null; R.lastImg=step.image;
    R.page.push({who:step.who, runs:step.runs, sms:step.sms, image:img});
    if(R.page.length>80) R.page.splice(0,R.page.length-80);
  }
  if(step.type==="end"){ endingSeen(step.title || tr("theater.theend")); saveAuto(true); }
  if(step.type==="choices") saveAuto(false);
  /* figures that slide in start from the side now */
  B.run.runner.stage.figs.forEach(function(f){ if(f.slide && !R.slide[f.who+"@"+f.at]){ R.slide[f.who+"@"+f.at]={f:f, t0:Date.now(), inn:true}; f.slide=false; } });
  applySound(false);
}
function stageLayout(){ return B.cur.rec.layout==="stage"; }

function renderPlay(){
  var R=B.run; if(!R) return setPage("shelf");
  var step=R.step;
  if(stageLayout()) renderStage(step); else renderBook(step);
  var k={b:{label:tr("theater.sk.log"), fn:function(){ setPage("log"); }}, start:{label:tr("theater.sk.menu"), fn:function(){ B.mpick=0; setPage("menu"); }}};
  k.a={label:tr(step.type==="choices" ? "theater.sk.pick" : step.type==="end" ? "theater.sk.done" : "theater.sk.next"), fn:advance};
  softkeys(k);
}
function renderStage(step){
  var R=B.run, wrap=el("div","th-stagewrap"), cv=el("canvas","th-stage");
  cv.width=W; cv.height=H; wrap.appendChild(cv); root.appendChild(wrap);
  R.canvas=cv; drawStage();
  cv.onclick=advance;
  if(R.card){
    var card=el("div","th-card"); card.appendChild(el("b",null,R.card.title)); if(R.card.sub) card.appendChild(el("small",null,R.card.sub));
    card.onclick=advance; wrap.appendChild(card);
  }
  var box=el("div","th-box"+(step.type==="line" && step.sms ? " sms" : ""));
  if(step.type==="line"){
    if(step.who) box.appendChild(el("b","th-who",LP.noEmoji(step.who)));
    box.appendChild(words(step.runs,"th-say"));
    box.onclick=advance;
  }else if(step.type==="choices"){ box.className="th-box th-picking"; box.appendChild(choiceList(step)); }
  else box.appendChild(endCard(step));
  root.appendChild(box);
}
/* a page of words, like a web ink player: what was said stays above, the choices below */
function renderBook(step){
  var R=B.run, page=el("div","th-book");
  R.page.forEach(function(p){
    if(p.chapter){ var h=el("div","th-end"); h.appendChild(el("b",null,LP.noEmoji(p.chapter.title))); if(p.chapter.sub) h.appendChild(el("small",null,LP.noEmoji(p.chapter.sub))); page.appendChild(h); return; }
    if(p.image && R.pics[p.image]){ var cv=el("canvas","th-pic"); cv.width=R.pics[p.image].w; cv.height=R.pics[p.image].h; paintPic(cv,R.pics[p.image]); page.appendChild(cv); }
    var para=words(p.runs,"th-para"+(p.choice?" picked":"")+(p.sms?" sms":""));
    if(p.who){ var w=el("b","th-who",LP.noEmoji(p.who)); para.insertBefore(w,para.firstChild); }
    page.appendChild(para);
  });
  if(step.type==="choices") page.appendChild(choiceList(step));
  else if(step.type==="end") page.appendChild(endCard(step));
  else { var more=el("button","th-more",tr("theater.more")); more.type="button"; more.onclick=advance; page.appendChild(more); }
  root.appendChild(page);
  setTimeout(function(){ page.scrollTop=page.scrollHeight; },0);
}
function words(runs,cls){
  var p=el("p",cls);
  (runs||[]).forEach(function(r){
    if(r.br){ p.appendChild(el("br")); return; }
    var s=el("span",(r.em?"em ":"")+(r.strong?"strong ":"")+(r.u?"u":""),LP.noEmoji(r.t));
    p.appendChild(s);
  });
  return p;
}
/* the choices as numbered cards apart from the words: the one pointed at turns over (ink ground) with an arrow */
function choiceList(step){
  var R=B.run, ol=el("ol","th-choices");
  step.list.forEach(function(c,i){
    var li=el("li"), on=i===R.pick, b=el("button","th-opt"+(on?" on":"")+(c.off?" off":""));
    b.type="button"; b.appendChild(el("i",null,on ? "\u25b8" : String(i+1))); b.appendChild(el("span",null,LP.noEmoji(c.text)));
    b.onclick=function(){ if(c.off){ sfx("err"); return; } R.pick=i; choose(); };
    li.appendChild(b); ol.appendChild(li);
    if(on && byKey) setTimeout(function(){ if(li.scrollIntoView) li.scrollIntoView({block:"nearest"}); },0);
  });
  return ol;
}
function endCard(step){
  var d=el("div","th-end"); d.appendChild(el("b",null,tr("theater.theend")));
  if(step.title) d.appendChild(el("small",null,LP.noEmoji(step.title)));
  return d;
}
function advance(){
  var R=B.run; if(!R) return;
  if(R.card){ R.card=null; sfx("tap"); render(); return; }
  var s=R.step;
  if(s.type==="choices"){
    if(R.pick<0){ R.pick=firstOpen(s.list,0,1); sfx("move"); render(); return; }
    choose(); return;
  }
  if(s.type==="end"){ stopAll(); B.run=null; openStory(B.cur.id); return; }
  /* a long line scrolls first, then goes on */
  var say=root.querySelector(".th-box");
  if(say && say.scrollHeight>say.clientHeight+2 && say.scrollTop+say.clientHeight<say.scrollHeight-2){ say.scrollTop+=say.clientHeight-20; return; }
  sfx("tap");
  step();
}
function step(){
  var R=B.run;
  try{ show(R.runner.next()); }catch(e){ toast(tr("theater.playfail",{msg:String((e&&e.message)||e).slice(0,60)})); sfx("err"); return; }
  render();
}
/* the next choice one can take from i, going by d (1 or -1), round the list */
function firstOpen(list,i,d){
  var n=list.length;
  for(var g=0;g<n;g++){ var k=((i+d*g)%n+n)%n; if(!list[k].off) return k; }
  return -1;
}
function choose(){
  var R=B.run, c=R.step.list[R.pick];
  if(!c || c.off){ sfx("err"); return; }
  sfx("ok");
  R.page.push({runs:[{t:c.text}], choice:true});
  R.runner.choose(c.i);
  step();
}

/* ---------- the stage: 320 x 180, four tones, putImageData only (Safari swaps red and blue through drawImage) ---------- */
var POS={left:68, center:160, right:252};
function drawStage(){
  var R=B.run; if(!R || !R.canvas) return;
  var st=R.runner.stage, buf=new Uint8Array(W*H), now=Date.now(), moving=false;
  var base=st.image && R.pics[st.image] ? R.pics[st.image] : (st.bg && R.pics[st.bg] ? R.pics[st.bg] : null);
  /* a fade under way: the picture is drawn and darkened, k of the way to black */
  var fa=R.fade, fk=1;
  if(fa){ fk=Math.min(1,(now-fa.t0)/fa.ms); if(fk>=1) R.fade=fa=null; else moving=true; }
  if(st.fade==="out" && !(fa && fa.out)){ buf.fill(0); }
  else {
    if(base) blit(buf,base,0,0,false); else buf.fill(3);
    if(!st.image){
      st.figs.forEach(function(f){
        var pic=figPic(f.who); if(!pic) return;
        var x=POS[f.at]||80, s=R.slide[f.who+"@"+f.at];
        if(s){ var k=Math.min(1,(now-s.t0)/450); var from=f.at==="left" ? -pic.w/2 : W+pic.w/2; x=Math.round(from+(x-from)*ease(k)); if(k<1) moving=true; else delete R.slide[f.who+"@"+f.at]; }
        blit(buf,pic,Math.round(x-pic.w/2),H-pic.h,f.dim);
      });
      Object.keys(R.slide).forEach(function(k){
        if(k.charAt(0)!=="-") return;
        var s=R.slide[k], pic=figPic(s.f.who); if(!pic){ delete R.slide[k]; return; }
        var t=Math.min(1,(now-s.t0)/450), x0=POS[s.f.at]||80, to=s.f.at==="left" ? -pic.w/2 : W+pic.w/2;
        if(t>=1){ delete R.slide[k]; return; }
        moving=true; blit(buf,pic,Math.round(x0+(to-x0)*ease(t)-pic.w/2),H-pic.h,s.f.dim);
      });
    }
    if(st.weather){ rain(buf,st.weather.level,now,st.weather.name); moving=true; }
    if(fa) darken(buf,fa.out ? fk : 1-fk);
  }
  var ctx=R.canvas.getContext("2d"), img=ctx.createImageData(W,H), d=img.data;
  for(var i=0;i<W*H;i++){ var t=TONES[buf[i]]; d[i*4]=t[0]; d[i*4+1]=t[1]; d[i*4+2]=t[2]; d[i*4+3]=255; }
  ctx.putImageData(img,0,0);
  if(moving && !R.anim) R.anim=setTimeout(function(){ R.anim=null; if(B.run===R && B.page==="play") drawStage(); },60);
}
function ease(k){ return 1-Math.pow(1-k,3); }
/* every pixel k of the way down to ink (0 none, 1 all black), through the tones in an ordered dither, so a fade stays four-tone */
var BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function darken(buf,k){
  var s=k*3;
  for(var y=0;y<H;y++) for(var x=0;x<W;x++){
    var i=y*W+x, d=Math.floor(s+BAYER[((y&3)<<2)|(x&3)]/16);
    if(d>0) buf[i]=buf[i]>d ? buf[i]-d : 0;
  }
}
/* "# fade: out" / "in" take about half a second; the slow ones about a second and a half */
var FADE_MS=450, FADE_SLOW_MS=1400;
/* a figure's picture: a picture named after them anywhere in the pack (cast/爸.png), else none (the name still shows) */
function figPic(who){
  var R=B.run, r=B.cur.rec, path=r.cast && r.cast[who];
  return path ? R.pics[path] : null;
}
function blit(buf,pic,x0,y0,dim){
  for(var y=0;y<pic.h;y++){
    var yy=y0+y; if(yy<0||yy>=H) continue;
    for(var x=0;x<pic.w;x++){
      var xx=x0+x; if(xx<0||xx>=W) continue;
      var v=pic.px[y*pic.w+x]; if(v>3) continue;
      /* one listening: drawn on every other pixel, so the speaker stands out */
      if(dim && ((xx+yy)&1)) continue;
      buf[yy*W+xx]=v;
    }
  }
}
/* rain (or snow) over the picture: short slanting streaks, ink on light places and paper on dark ones */
function rain(buf,level,now,kind){
  var n=level*40, snow=kind==="snow";
  for(var i=0;i<n;i++){
    var sp=snow ? 0.024 : 0.18+(i%5)*0.02, x=(i*53+Math.floor(now*(snow?0.008:0.06)))%(W+20)-10, y=Math.floor((now*sp+i*37)%(H+10))-5;
    for(var k=0;k<(snow?2:5);k++){
      var xx=x-k, yy=y+k*2; if(xx<0||xx>=W||yy<0||yy>=H) continue;
      var under=buf[yy*W+xx]; buf[yy*W+xx]=under>=2 ? 1 : 3;
    }
  }
}
function paintPic(cv,pic){
  var ctx=cv.getContext("2d"), img=ctx.createImageData(pic.w,pic.h), d=img.data;
  for(var i=0;i<pic.w*pic.h;i++){ var v=pic.px[i], t=TONES[v>3?3:v]; d[i*4]=t[0]; d[i*4+1]=t[1]; d[i*4+2]=t[2]; d[i*4+3]=255; }
  ctx.putImageData(img,0,0);
}

/* ---------- sound: the pack's own mp3s through <audio>, named sounds and ambience through the runtime's chip ---------- */
var AU={music:null, src:null, urls:{}, chips:{}, mood:null, gen:0, cgen:0};
/* the chip's mood songs, for "# music: calm" and the rest: original, four bars each, looped under the story */
var MOODS={
  calm:{bpm:72, p1:"v6 @2 o5 l4 e g a g e2 d2 c e d c d1", tri:"o3 l1 c a f g"},
  tense:{bpm:132, p1:"v5 @1 o4 l8 [a a > c < a g+ a > d < a]4", tri:"o2 l4 [a a a a]2 f f g g e e e e", noise:"v4 l8 [x r x r X r x x]4"},
  sad:{bpm:66, p1:"v6 @2 o5 l4 a2 g f e2. r4 d e f d e1", tri:"o3 l1 a d f e"},
  night:{bpm:84, p1:"v5 @3 o5 l8 r4 a f d4 c4 r4 a f e2 r4 g e c4 d4 r4 f d < a2 >", tri:"o3 l2 d d < b- b- g g a a >"},
  spy:{bpm:112, p1:"v5 @1 o4 l8 [e r e g r e a g]2 [e r e b- r a g f+]2", tri:"o2 l8 [e e e e e e d d]4", noise:"v3 l8 [r x r x]8"},
  warm:{bpm:96, p1:"v6 @2 o5 l4 c f a g f2 e2 d f e c f1", p2:"v4 @2 o4 l2 a > c < g b- a > c < a g", tri:"o3 l1 f b- d c"}
};
/* mood: a mood's name, or "@" and the path of a chip file whose song is `song` */
function chipMusic(mood,song){
  if(mood===AU.mood) return;
  AU.mood=mood;
  if(!LP.chip || typeof LP.chip.music!=="function") return;
  var s=mood && MOODS[mood];
  if(song){ s={}; ["bpm","p1","p2","tri","noise"].forEach(function(k){ if(song[k]!=null) s[k]=song[k]; }); }
  if(s){ LP.claimAudio("theater"); LP.chip.music({action:"play", song:s, loop:song ? song.loop!==false : true}); }
  else LP.chip.music({action:"stop"});
}
/* a chip file (.mml) in the pack: JSON, either a song as PAD.music.play takes it ({bpm, p1, p2, tri, noise}, and
   "loop": false to play it once) or an effect as PAD.sfx takes it ({wave, from, to, ms, ...}). Read once, kept */
function isChip(path){ return /\.mml$/i.test(path||""); }
function chipFile(path){
  if(AU.chips[path]!==undefined) return Promise.resolve(AU.chips[path]);
  return P.imports.get("theater/"+B.cur.id+"/a/"+path).then(function(b){
    if(!b) return null;
    return new Promise(function(ok){ var r=new FileReader(); r.onload=function(){ ok(String(r.result)); }; r.onerror=function(){ ok(""); }; r.readAsText(b); });
  }).then(function(t){
    var o=null; try{ o=t ? JSON.parse(t) : null; }catch(e){}
    if(!o || typeof o!=="object") o=null;
    AU.chips[path]=o; return o;
  });
}
function vol(){ var g=LP.VOL_GAIN||[], v=LP.SND ? LP.SND.vol : 1; return Math.max(0,Math.min(1,(g[v]||0)/(g[LP.VOL_MAX]||1))); }
function urlOf(path){
  if(AU.urls[path]) return Promise.resolve(AU.urls[path]);
  return P.imports.get("theater/"+B.cur.id+"/a/"+path).then(function(b){ if(!b) return null; AU.urls[path]=URL.createObjectURL(b); return AU.urls[path]; });
}
function applySound(fresh){
  var R=B.run; if(!R) return;
  var st=R.runner.stage, want=st.music && st.music.src ? st.music.src : null;
  if(fresh) AU.mood=null;
  if(isChip(want)){
    /* a song for the chip from the pack: played like a mood, never through <audio> */
    var cw=want; want=null;
    if(AU.mood!=="@"+cw){ var cg=++AU.cgen; chipFile(cw).then(function(song){ if(cg===AU.cgen && B.run===R) chipMusic("@"+cw,song && (song.p1!=null || song.tri!=null) ? song : null); }); }
  } else { AU.cgen++; chipMusic(st.music && st.music.mood ? st.music.mood : null); }
  /* one song at a time: every change of song gets a new number, and a song whose file arrives after a newer change
     (or after a restart asked for the same song again) is never started */
  if(want!==AU.src || fresh){
    AU.src=want;
    var gen=++AU.gen;
    if(AU.music){ try{ AU.music.pause(); }catch(e){} AU.music=null; }
    if(want) urlOf(want).then(function(u){
      if(!u || gen!==AU.gen || !B.run) return;
      LP.claimAudio("theater");
      if(AU.music){ try{ AU.music.pause(); }catch(e){} }
      var a=new Audio(u); a.loop=true; a.volume=vol(); AU.music=a;
      var p=a.play(); if(p && p.catch) p.catch(function(){});
    },function(){});
  }
  if(LP.chip && typeof LP.chip.ambience==="function"){
    var amb=st.ambience;
    var key=amb ? amb.name+" "+amb.level : "";
    if(key!==AU.amb || fresh){ AU.amb=key; LP.chip.ambience(amb ? {name:amb.name, level:amb.level} : {name:null, level:0}); }
  }
}
function playSfx(s){
  if(s.name){ if(LP.APP_SFX && LP.APP_SFX.indexOf(s.name)>=0) LP.appSfx(s.name); return; }
  if(isChip(s.src)){ chipFile(s.src).then(function(o){ if(o && o.wave && LP.sfxCustom) LP.sfxCustom(o); }); return; }
  if(s.src) urlOf(s.src).then(function(u){ if(!u) return; var a=new Audio(u); a.volume=vol(); var p=a.play(); if(p && p.catch) p.catch(function(){}); },function(){});
}
function stopAll(){
  if(AU.music){ try{ AU.music.pause(); }catch(e){} AU.music=null; }
  AU.src=null; AU.amb=""; AU.gen++; AU.cgen++; AU.chips={}; chipMusic(null);
  if(LP.chip && typeof LP.chip.ambience==="function") LP.chip.ambience({name:null, level:0});
  Object.keys(AU.urls).forEach(function(k){ URL.revokeObjectURL(AU.urls[k]); });
  AU.urls={};
  if(B.run && B.run.anim){ clearTimeout(B.run.anim); B.run.anim=null; }
}

/* ---------- saves and endings ---------- */
function label(){
  var R=B.run, l=R.runner.log, last=l.length ? l[l.length-1].text : "";
  return last.length>24 ? last.slice(0,24)+"…" : last;
}
function snapshot(){ var s=B.run.runner.save(); s.lang=B.run.lang; s.at=Date.now(); s.label=label(); return s; }
function saveAuto(done){
  if(!B.run || !B.cur) return;
  var ref=saves(B.cur.id).doc("auto");
  if(done){ ref.delete().then(null,function(){}); B.cur.auto=null; if(B.last) B.last[B.cur.id]=null; return; }
  var s=snapshot(); B.cur.auto=s; put(ref,s);
  var rec=B.stories[B.cur.id]; if(rec){ rec.played=s.at; } B.last=B.last||{}; B.last[B.cur.id]={label:s.label, at:s.at};
}
function endingSeen(name){
  var c=B.cur; if(!c || !name || c.endings[name]) return;
  c.endings[name]=Date.now();
  put(saves(c.id).doc("meta"),{v:1, endings:c.endings});
  var rec=B.stories[c.id]; if(rec){ rec.endings=Object.keys(c.endings).length; put(B.refs.stories.doc(c.id),rec); }
}
/* START while playing: a pause card over the stage, which stays where it was, dimmed */
function renderMenu(){
  var R=B.run; if(!R) return setPage("shelf");
  if(stageLayout()) renderStage(R.step); else renderBook(R.step);
  var dim=el("div","th-dim"), card=el("div","th-pause");
  card.appendChild(el("b",null,tr("theater.pause")));
  var items=menuItems(), ul=el("ul","th-pauselist");
  B.mpick=Math.max(0,Math.min(items.length-1,B.mpick));
  items.forEach(function(it,i){
    var li=el("li",B.keyNav && i===B.mpick ? "on" : ""), b=el("button",null,it.label); b.type="button";
    b.onclick=function(){ B.mpick=i; it.fn(); }; li.appendChild(b); ul.appendChild(li);
  });
  card.appendChild(ul); card.appendChild(el("p","th-pausenote",tr("theater.guard"))); dim.appendChild(card);
  dim.onclick=function(e){ if(e.target===dim) setPage("play"); };
  root.appendChild(dim);
  softkeys({start:{label:tr("theater.sk.resume"), fn:function(){ setPage("play"); }}, b:{label:tr("theater.sk.resume"), fn:back},
    a:{label:tr("theater.sk.pick"), fn:function(){ menuItems()[B.mpick].fn(); }}});
}
function menuItems(){
  return [
    {label:tr("theater.resume"), fn:function(){ setPage("play"); }},
    {label:tr("theater.save"), fn:function(){ B.slotMode="save"; B.mpick=0; setPage("slots"); }},
    {label:tr("theater.load"), fn:function(){ B.slotMode="load"; B.mpick=0; setPage("slots"); }},
    {label:tr("theater.log"), fn:function(){ setPage("log"); }},
    {label:tr("theater.settings"), fn:function(){ B.tpick=0; setPage("text"); }},
    /* straight back to the shelf: the place is already kept, so leaving needs no stop on the story's page (owner, 2026-12-20) */
    {label:tr("theater.toshelf"), fn:function(){ saveAuto(false); stopAll(); B.run=null; B.cur=null; setPage("shelf"); }}
  ];
}
function renderSlots(){
  title(tr(B.slotMode==="save" ? "theater.save" : "theater.load"));
  var ul=el("ul","lcd-menu th-list"), c=B.cur;
  B.mpick=Math.max(0,Math.min(SLOTS.length-1,B.mpick));
  B.slotInfo=B.slotInfo||{};
  SLOTS.forEach(function(s,i){
    var info=B.slotInfo[c.id+"/"+s];
    row(ul,tr("theater.slot",{n:i+1}),info ? when(info.at)+"  "+info.label : (info===null ? tr("theater.slotempty") : "…"),i===B.mpick,function(){ B.mpick=i; slotGo(); });
  });
  root.appendChild(ul);
  SLOTS.forEach(function(s){
    var k=c.id+"/"+s; if(B.slotInfo[k]!==undefined) return;
    saves(c.id).doc(s).get().then(function(d){ var v=d && d.exists ? own(d.data()) : null; B.slotInfo[k]=v ? {label:v.label||"", at:v.at} : null; if(B.page==="slots") render(); },function(){});
  });
  softkeys({b:{label:tr("theater.sk.back"), fn:back}, a:{label:tr("theater.sk.ok"), fn:slotGo}});
}
/* when a slot was saved: 12-20 23:05 */
function when(at){
  if(!at) return "";
  var d=new Date(at), z=function(n){ return (n<10?"0":"")+n; };
  return z(d.getMonth()+1)+"-"+z(d.getDate())+" "+z(d.getHours())+":"+z(d.getMinutes());
}
function slotGo(){
  var c=B.cur, s=SLOTS[B.mpick], k=c.id+"/"+s;
  if(B.slotMode==="save"){
    if(!B.run) return;
    var v=snapshot(); put(saves(c.id).doc(s),v).then(function(ok){ if(ok){ B.slotInfo[k]={label:v.label, at:v.at}; if(c.slots.indexOf(s)<0) c.slots.push(s); toast(tr("theater.saved",{n:B.mpick+1})); sfx("ok"); setPage("play"); } });
    return;
  }
  saves(c.id).doc(s).get().then(function(d){
    var v=d && d.exists ? own(d.data()) : null;
    if(!v){ sfx("err"); return; }
    stopAll(); B.run=null; play(v);
  },function(){ sfx("err"); });
}
function renderLog(){
  title(tr("theater.log"));
  var R=B.run, d=el("div","th-book th-log");
  (R ? R.runner.log : []).forEach(function(l){
    var p=el("p","th-para"+(l.choice?" picked":""));
    if(l.who) p.appendChild(el("b","th-who",LP.noEmoji(l.who)));
    p.appendChild(el("span",null,LP.noEmoji(l.text)));
    d.appendChild(p);
  });
  root.appendChild(d);
  setTimeout(function(){ d.scrollTop=d.scrollHeight; },0);
  softkeys({b:{label:tr("theater.sk.back"), fn:back}});
}

/* ---------- text: one size and one font for every story (the reader's imported fonts are the same library) ---------- */
var SIZES=[14,16,19,22], TX={size:1, font:"", family:null, loading:null};
function applyText(){
  if(!root) return;
  root.style.setProperty("--th-size",SIZES[TX.size]+"px");
  var f=TX.font==="sys" ? "system-ui, -apple-system, \"PingFang SC\", \"Hiragino Sans GB\", sans-serif"
    : TX.font && TX.family ? "\""+TX.family+"\", var(--f-lcd)" : "";
  if(f) root.style.setProperty("--th-font",f); else root.style.removeProperty("--th-font");
  /* an imported font is loaded once, then the page is drawn again with it */
  if(TX.font && TX.font!=="sys" && !TX.family && !TX.loading && LP.fonts){
    if(!LP.fonts.has(TX.font)){ TX.font=""; return; }
    var want=TX.font;
    TX.loading=LP.fonts.family(want).then(function(fam){ TX.loading=null; if(TX.font===want){ TX.family=fam; render(); } },
      function(){ TX.loading=null; if(TX.font===want){ TX.font=""; saveText(); toast(tr("theater.fontfail")); render(); } });
  }
}
function saveText(){ if(B.refs) put(B.refs.set,{v:1, size:TX.size, font:TX.font}); }
function setSize(n){ n=Math.max(0,Math.min(SIZES.length-1,n)); if(n===TX.size){ sfx("err"); return; } TX.size=n; saveText(); sfx("move"); render(); }
function setFont(id){ if(id===TX.font){ sfx("tap"); return; } TX.font=id; TX.family=null; saveText(); sfx("ok"); render(); }
function textRows(){
  var rows=[{label:tr("theater.size"), meta:"◀ "+tr("theater.size"+TX.size)+" ▶", fn:function(){ setSize(TX.size+1>=SIZES.length ? 0 : TX.size+1); }},
    {label:tr("theater.fontlcd"), on:!TX.font, fn:function(){ setFont(""); }},
    {label:tr("theater.fontsys"), on:TX.font==="sys", fn:function(){ setFont("sys"); }}];
  (LP.fonts ? LP.fonts.list() : []).forEach(function(f){ rows.push({label:LP.noEmoji(f.name), on:TX.font===f.id, fn:function(){ setFont(f.id); }}); });
  rows.push({label:tr(B.fontBusy ? "theater.fontadding" : "theater.fontadd"), fn:pickFont});
  return rows;
}
function renderText(){
  title(tr("theater.settings"));
  var demo=el("p","th-para th-demo",tr("theater.textdemo"));
  root.appendChild(demo);
  var rows=textRows(), ul=el("ul","lcd-menu th-list");
  B.tpick=Math.max(0,Math.min(rows.length-1,B.tpick||0));
  rows.forEach(function(r,i){ row(ul,r.label,r.meta || (r.on ? tr("theater.inuse") : ""),i===B.tpick,function(){ B.tpick=i; r.fn(); }); });
  root.appendChild(ul);
  root.appendChild(el("p","hint th-note",tr("theater.texthint")));
  softkeys({b:{label:tr("theater.sk.back"), fn:back}, a:{label:tr("theater.sk.ok"), fn:function(){ textRows()[B.tpick].fn(); }}});
}
var fontInput=null;
function pickFont(){
  if(B.fontBusy || !LP.fonts) return;
  if(!fontInput){
    fontInput=el("input"); fontInput.type="file"; fontInput.accept=".ttf,.otf,.woff,.woff2"; fontInput.hidden=true;
    fontInput.addEventListener("change",function(){
      var f=this.files && this.files[0]; this.value=""; if(!f) return;
      B.fontBusy=true; render();
      LP.fonts.add(f).then(function(id){ B.fontBusy=false; toast(tr("theater.fontadded",{name:LP.fonts.name(f)})); setFont(id); },
        function(e){ B.fontBusy=false; toast(String((e&&e.message)||e)); sfx("err"); render(); });
    });
    $("v-theater").appendChild(fontInput);
  }
  fontInput.click();
}

/* ---------- import ---------- */
var fileInput=null;
function pickFile(){
  if(B.busy) return;
  if(!fileInput){
    fileInput=el("input"); fileInput.type="file"; fileInput.hidden=true;   /* no accept: iOS greys out every extension it does not know (.ink, .lostory), decisions.md section 15 */
    fileInput.addEventListener("change",function(){ var f=this.files && this.files[0]; this.value=""; if(f) importFile(f); });
    $("v-theater").appendChild(fileInput);
  }
  fileInput.click();
}
function sample(sm){
  if(B.busy) return;
  var have=null; ids().forEach(function(id){ if(!have && sampleOf(B.stories[id])===sm) have=id; });
  if(have){ openStory(have); return; }
  sfx("tap");
  /* busy from the tap on: a second tap while the zip comes would take it down twice */
  B.busy={file:fileOf(sm), done:0, total:0, stage:"theater.reading"};
  fetch(sm.file).then(function(r){ if(!r.ok) throw new Error("HTTP "+r.status); return r.blob(); }).then(function(b){
    var name=fileOf(sm), f;
    try{ f=new File([b],name,{type:"application/zip"}); }catch(e){ f=b; f.name=name; }
    B.busy=null; importFile(f);
  },function(e){ B.busy=null; toast(tr("theater.importfail",{msg:String((e&&e.message)||e).slice(0,80)})); sfx("err"); });
}
function renderImport(){
  var b=B.busy; title(tr("theater.importing"),b.file);
  root.appendChild(el("p","th-ask",tr(b.stage||"theater.reading",{n:b.done||0, of:b.total||0})));
  var p=el("div","th-progress"), bar=el("i"); bar.style.width=(b.total ? Math.round(100*b.done/b.total) : 10)+"%"; p.appendChild(bar);
  root.appendChild(p);
  root.appendChild(el("p","hint th-note",tr("theater.stay")));
  softkeys({});
}
var inflate=function(u8){ return window.LopdaInflate.raw(u8); };
function textOf(u8){ return new TextDecoder("utf-8").decode(u8).replace(/^\uFEFF/,""); }
function isText(name){ return /\.(json|ink|js)$/i.test(name); }

/* what a picked file is, by what is in it rather than its name: phones rename files (iOS saves a downloaded .ink as .txt,
   and a rename keeps the hidden .txt). A zip by its first bytes; compiled Ink JSON, an Inky web export's story.js, or
   else words, read as Ink source (plain words are a story too). -> {name, zip, text} or null for something else */
function sniff(f){
  var name=f.name||"story";
  if(/\.(lostory|zip)$/i.test(name)) return Promise.resolve({name:name, zip:true});
  return f.slice(0,4).arrayBuffer().then(function(b){
    var h=new Uint8Array(b);
    if(h.length===4 && h[0]===0x50 && h[1]===0x4b && h[2]===3 && h[3]===4) return {name:name, zip:true};
    if(f.size>16*1048576) return null;
    return f.text().then(function(t){
      t=t.replace(/^\uFEFF/,"");
      if(t.indexOf("\u0000")>=0) return null;
      var base=name.replace(/\.txt$/i,"");
      if(!isText(base)){
        var head=t.slice(0,4096);
        base+= /^\s*\{/.test(head) && /"inkVersion"\s*:/.test(t) ? ".json" : /storyContent\s*=/.test(head) ? ".js" : ".ink";
      }
      return {name:base, zip:false, text:t};
    });
  });
}
function importFile(f){
  if(B.busy) return;
  B.busy={file:f.name||"", done:0, total:0, stage:"theater.reading"};
  sniff(f).then(function(k){
    B.busy=null;
    if(!k){ toast(tr("theater.notstory")); sfx("err"); return; }
    importAs(f,k);
  },function(){ B.busy=null; toast(tr("theater.notstory")); sfx("err"); });
}
function importAs(f,k){
  var name=k.name, zip=k.zip;
  B.busy={file:name, done:0, total:0, stage:"theater.reading"}; B.back=B.page; setPage("import");
  var src=null, byPath={};
  var files=zip ? (function(){
    src=Z.source(f);
    return Z.listFrom(src).then(function(list){
      var out=[];
      return list.reduce(function(p,e){
        return p.then(function(){
          if(/\/$/.test(e.name)) return;
          var item={path:e.name}; byPath[SP.norm(e.name)]=e; out.push(item);
          if(isText(e.name) && e.size<32*1048576) return Z.readFrom(src,e,inflate).then(function(u8){ item.text=textOf(u8); });
        });
      },Promise.resolve()).then(function(){ return out; });
    });
  })() : Promise.resolve([{path:name, text:k.text}]);
  files.then(function(list){
    var pack=SP.fromFiles(list);
    if(!pack.stories.zh && !pack.stories.en && !pack.stories.any){
      var old=pack.issues.filter(function(i){ return i.code==="ink-old"; })[0];
      throw new Error(old ? tr("theater.inkold") : tr("theater.nostory"));
    }
    B.busy.stage="theater.compiling"; busyShow();
    return ink().then(function(inkjs){ return compileAll(inkjs,pack); }).then(function(comp){ return keep(f,name,pack,comp,src,byPath); });
  }).then(function(id){
    B.busy=null; sfx("win");
    openStory(id);
  },function(e){
    B.busy=null; setPage("shelf");
    toast(tr("theater.importfail",{msg:String((e&&e.message)||e).slice(0,90)}),6000); sfx("err");
  });
}
var shown=0;
function busyShow(){ var t=Date.now(); if(B.live && B.page==="import" && t-shown>200){ shown=t; render(); } }

/* every language's story as compiled JSON; .ink is compiled here, its INCLUDEs from the pack */
function compileAll(inkjs,pack){
  var out={};
  ["zh","en","any"].forEach(function(l){
    var s=pack.stories[l]; if(!s) return;
    var json=s.text;
    if(s.kind==="ink"){
      var dir=s.path.indexOf("/")>=0 ? s.path.slice(0,s.path.lastIndexOf("/")+1) : "", files={};
      Object.keys(pack.inks).forEach(function(p){ if(p.indexOf(dir)===0) files[p.slice(dir.length)]=pack.inks[p]; });
      var errs=[], opts=new inkjs.CompilerOptions(s.path.slice(dir.length),[],false,function(m,t){ if(t===2) errs.push(m); },new inkjs.JsonFileHandler(files));
      var c=new inkjs.Compiler(s.text,opts), story=null;
      try{ story=c.Compile(); }catch(e){}
      if(!story) throw new Error(tr("theater.inkerr",{msg:String(errs[0]||c.errors[0]||"").slice(0,80)}));
      json=story.ToJson();
    }
    var test=new inkjs.Story(json);
    out[l==="any" ? "" : l]={path:s.path, json:json, globals:test.globalTags||[]};
  });
  /* a lone story is shown in both languages */
  if(out[""]){ if(!out.zh) out.zh=out[""]; if(!out.en) out.en=out[""]; delete out[""]; }
  return out;
}

/* what the story uses, the pictures dithered, everything written; the story document last */
function keep(f,name,pack,comp,src,byPath){
  var id=uid(), langs=Object.keys(comp).sort(), main=comp[lang()]||comp[langs[0]];
  var sc=SP.scan(main.json), rep=SP.report(sc,{parse:T.parse, assets:pack.assets, from:main.path});
  /* title, author, licence and a content note from each language's global tags (# title: 截获) */
  var metas={}, META={title:"title", author:"author", license:"license", licence:"license", note:"note"};
  langs.forEach(function(l){
    var m={}; comp[l].globals.forEach(function(g){ var t=T.parse(g), k=t.kind==="meta" && META[t.name]; if(k && !m[k] && t.value) m[k]=String(t.value).slice(0,200); });
    metas[l]=m;
  });
  var meta=metas[comp[lang()] ? lang() : langs[0]];
  var pics={}, sounds={}, cast={}, need=[], allTags=[];
  langs.forEach(function(l){ allTags=allTags.concat(SP.scan(comp[l].json).tags); });
  allTags.forEach(function(raw){
    var t=T.parse(raw), from=main.path;
    if((t.kind==="bg"||t.kind==="image") && t.src){ var p=SP.resolve(from,t.src,pack.assets); if(p && !pics[t.src]){ pics[t.src]="bg"; need.push({key:t.src, path:p, kind:"bg"}); } }
    if((t.kind==="music"||t.kind==="sfx") && t.src){ var a=SP.resolve(from,t.src,pack.assets); if(a && !sounds[t.src]){ sounds[t.src]=a; need.push({key:t.src, path:a, kind:"sound"}); } }
    if(t.kind==="show" && !cast[t.who]){
      /* a figure by name (cast/司机.png) or by its picture's path (show: half/anna_smile.png left) */
      var fp=/\.(png|gif|webp|jpe?g)$/i.test(t.who) ? SP.resolve(from,t.who,pack.assets) : findCast(t.who,pack.assets);
      if(fp){ cast[t.who]="cast:"+t.who; pics["cast:"+t.who]="fig"; need.push({key:"cast:"+t.who, path:fp, kind:"fig"}); }
    }
  });
  B.busy.stage="theater.media"; B.busy.total=need.length; B.busy.done=0; busyShow();
  var writes=[], bytes=0;
  langs.forEach(function(l){ var b=new Blob([comp[l].json],{type:"application/json"}); bytes+=b.size; writes.push({key:"theater/"+id+"/s/"+l, value:b}); });
  return need.reduce(function(p,n){
    return p.then(function(){
      var e=byPath[n.path]; if(!e){ delete pics[n.key]; delete sounds[n.key]; return; }
      return Z.readFrom(src,e,inflate).then(function(u8){
        if(n.kind==="sound"){
          var blob=new Blob([u8],{type:soundType(n.path)}); bytes+=blob.size; writes.push({key:"theater/"+id+"/a/"+n.key, value:blob}); return;
        }
        return dither(new Blob([u8],{type:picType(n.path)}),n.kind).then(function(px){
          if(!px){ delete pics[n.key]; return; }
          var blob=new Blob([px]); bytes+=blob.size; writes.push({key:"theater/"+id+"/p/"+n.kind+"/"+n.key, value:blob});
        });
      }).then(function(){ B.busy.done++; busyShow(); },function(){ delete pics[n.key]; delete sounds[n.key]; B.busy.done++; });
    });
  },Promise.resolve()).then(function(){
    return P.imports.putMany(writes);
  }).then(function(){
    /* the cover: the first background the story names that came through */
    var cov=null; sc.tags.some(function(raw){ var t=T.parse(raw); if((t.kind==="bg"||t.kind==="image") && t.src && pics[t.src]==="bg"){ cov=t.src; return true; } return false; });
    var rec={v:1, title:meta.title || name.replace(/\.[^.]+$/,""), author:meta.author||"", file:name, added:Date.now(), langs:langs,
      layout:PLAY.layout(rep), report:rep, res:W, pics:pics, sounds:Object.keys(sounds), cast:cast, bytes:bytes, meta:metas, cover:cov};
    return B.refs.stories.doc(id).set(rec).then(function(){ B.stories[id]=rec; return id; });
  });
}
function findCast(who,assets){
  var hits=assets.filter(function(a){ return /\.(png|gif|webp|jpe?g)$/i.test(a) && a.split("/").pop().replace(/\.[^.]+$/,"")===who; });
  hits.sort(function(a,b){ return (/(^|\/)(cast|figures?|chars?|characters)\//i.test(b)?1:0)-(/(^|\/)(cast|figures?|chars?|characters)\//i.test(a)?1:0); });
  return hits[0]||null;
}
function picType(p){ return /\.png$/i.test(p) ? "image/png" : /\.gif$/i.test(p) ? "image/gif" : /\.webp$/i.test(p) ? "image/webp" : "image/jpeg"; }
function soundType(p){ return /\.mp3$/i.test(p) ? "audio/mpeg" : /\.(m4a|aac)$/i.test(p) ? "audio/mp4" : /\.wav$/i.test(p) ? "audio/wav" : "audio/ogg"; }

/* a picture to four tones: a background fills the stage (centre crop), a figure is cut to what is not transparent and
   stands at most FIG_W x FIG_H. Bytes: w, h (little-endian 16 bits each), then a tone a pixel, 4 for clear */
function decode(blob){
  if(window.createImageBitmap) return createImageBitmap(blob);
  return new Promise(function(ok,no){ var u=URL.createObjectURL(blob), im=new Image(); im.onload=function(){ ok(im); setTimeout(function(){ URL.revokeObjectURL(u); },0); }; im.onerror=function(){ URL.revokeObjectURL(u); no(new Error("picture")); }; im.src=u; });
}
function dither(blob,kind){
  return decode(blob).then(function(im){
    var sw=im.width, sh=im.height, cv=document.createElement("canvas"), ctx, ex=exact(im);
    var kept=ex && (kind==="bg" ? exactBg(ex) : exactFig(ex));
    if(kept) return kept;
    if(kind==="bg"){
      var c=F.crop(sw,sh,W,H), d=shrink(im,c[0],c[1],c[2],c[3],W,H);
      return pack(W,H,diffuse(F.luma(d,W*H),W,H,null),null);
    }
    /* the figure: find its opaque box on a small copy first */
    var k=Math.min(1,480/Math.max(sw,sh)), tw=Math.max(1,Math.round(sw*k)), th=Math.max(1,Math.round(sh*k));
    cv.width=tw; cv.height=th; ctx=cv.getContext("2d",{willReadFrequently:true}); ctx.drawImage(im,0,0,tw,th);
    var a=ctx.getImageData(0,0,tw,th).data, x0=tw, y0=th, x1=-1, y1=-1;
    for(var y=0;y<th;y++) for(var x=0;x<tw;x++) if(a[(y*tw+x)*4+3]>=128){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
    if(x1<0) return null;
    var bw=(x1-x0+1)/k, bh=(y1-y0+1)/k, s=Math.min(FIG_W/bw,FIG_H/bh), ow=Math.max(1,Math.round(bw*s)), oh=Math.max(1,Math.round(bh*s));
    var dd=shrink(im,x0/k,y0/k,bw,bh,ow,oh), mask=new Uint8Array(ow*oh), i;
    for(i=0;i<ow*oh;i++) mask[i]=dd[i*4+3]>=128 ? 1 : 0;
    return pack(ow,oh,diffuse(F.luma(dd,ow*oh),ow,oh,mask),dd);
  }).then(null,function(){ return null; });
}
/* a picture drawn in the four tones already (pixel art made for this screen) keeps every pixel: no stretch, no dither.
   -> {w, h, t: tones, 4 for clear} or null. Only small pictures are looked at; a tone may be off by a few levels */
function exact(im){
  var w=im.width, h=im.height;
  if(!w || !h || w>W || h>H) return null;
  var cv=document.createElement("canvas"); cv.width=w; cv.height=h;
  var ctx=cv.getContext("2d",{willReadFrequently:true}); ctx.drawImage(im,0,0);
  var d=ctx.getImageData(0,0,w,h).data, t=new Uint8Array(w*h);
  for(var i=0;i<w*h;i++){
    if(d[i*4+3]<128){ t[i]=4; continue; }
    var hit=-1;
    for(var k=0;k<4;k++){ var c=TONES[k]; if(Math.abs(d[i*4]-c[0])<=8 && Math.abs(d[i*4+1]-c[1])<=8 && Math.abs(d[i*4+2]-c[2])<=8){ hit=k; break; } }
    if(hit<0) return null;
    t[i]=hit;
  }
  return {w:w, h:h, t:t};
}
/* whole pixels only: a background the stage's size or a whole fraction of it (160 x 90 shown at twice the size); any
   other size goes through the dither like a photo */
function exactBg(ex){
  var k=W/ex.w;
  if(k!==Math.floor(k) || ex.h*k!==H) return null;
  var out=new Uint8Array(W*H);
  for(var y=0;y<H;y++) for(var x=0;x<W;x++){ var v=ex.t[((y/k)|0)*ex.w+((x/k)|0)]; out[y*W+x]=v>3 ? 3 : v; }
  return pack(W,H,out,null);
}
/* a figure: cut to its opaque box, grown by the largest whole number that still fits FIG_W x FIG_H, its own outline */
function exactFig(ex){
  var x0=ex.w, y0=ex.h, x1=-1, y1=-1, x, y;
  for(y=0;y<ex.h;y++) for(x=0;x<ex.w;x++) if(ex.t[y*ex.w+x]<4){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
  if(x1<0) return null;
  var bw=x1-x0+1, bh=y1-y0+1, k=Math.max(1,Math.floor(Math.min(FIG_W/bw,FIG_H/bh))), ow=Math.min(FIG_W,bw*k), oh=Math.min(FIG_H,bh*k), out=new Uint8Array(ow*oh);
  for(y=0;y<oh;y++) for(x=0;x<ow;x++) out[y*ow+x]=ex.t[(y0+((y/k)|0))*ex.w+x0+((x/k)|0)];
  return pack(ow,oh,out,null);
}
/* a part of a picture scaled down to w x h as RGBA: halved a step at a time, so a big picture keeps its fine lines
   instead of the few pixels one bilinear pass would sample */
function shrink(im,sx,sy,sw,sh,w,h){
  var src=im, cw=sw, ch=sh, x=sx, y=sy;
  while(cw>w*2.2 || ch>h*2.2){
    var nw=Math.max(w,Math.round(cw/2)), nh=Math.max(h,Math.round(ch/2)), c=document.createElement("canvas");
    c.width=nw; c.height=nh;
    var g=c.getContext("2d"); g.imageSmoothingEnabled=true; if("imageSmoothingQuality" in g) g.imageSmoothingQuality="high";
    g.drawImage(src,x,y,cw,ch,0,0,nw,nh);
    src=c; x=0; y=0; cw=nw; ch=nh;
  }
  var out=document.createElement("canvas"); out.width=w; out.height=h;
  var o=out.getContext("2d",{willReadFrequently:true}); o.imageSmoothingEnabled=true; if("imageSmoothingQuality" in o) o.imageSmoothingQuality="high";
  o.drawImage(src,x,y,cw,ch,0,0,w,h);
  return o.getImageData(0,0,w,h).data;
}
/* luma to the four tones by error diffusion (Atkinson's kernel: it passes on three quarters of the error, so dark and
   light areas stay clean and detail stays sharp), after stretching the levels between the 2nd and 98th percentile of the
   pixels that count (a figure's clear pixels do not) */
function diffuse(lum,w,h,mask){
  var n=w*h, hist=new Uint32Array(256), N=0, i;
  for(i=0;i<n;i++) if(!mask || mask[i]){ hist[Math.min(255,Math.max(0,(lum[i]*255)|0))]++; N++; }
  var pct=function(f){ var want=N*f, acc=0; for(var b=0;b<256;b++){ acc+=hist[b]; if(acc>want) return b/255; } return 1; };
  var lo=pct(0.02), hi=pct(0.98), span=Math.max(0.05,hi-lo), a=new Float32Array(n), out=new Uint8Array(n);
  for(i=0;i<n;i++) a[i]=Math.max(0,Math.min(1,(lum[i]-lo)/span))*3;
  var DX=[1,2,-1,0,1,0], DY=[0,0,1,1,1,2];
  for(var y=0;y<h;y++) for(var x=0;x<w;x++){
    i=y*w+x;
    if(mask && !mask[i]) continue;
    var q=Math.max(0,Math.min(3,Math.round(a[i]))), e=(a[i]-q)/8;
    out[i]=q;
    for(var k=0;k<6;k++){ var xx=x+DX[k], yy=y+DY[k]; if(xx>=0 && xx<w && yy<h){ var j=yy*w+xx; if(!mask || mask[j]) a[j]+=e; } }
  }
  return out;
}
function pack(w,h,tones,rgba){
  var out=new Uint8Array(4+w*h); out[0]=w&255; out[1]=w>>8; out[2]=h&255; out[3]=h>>8;
  for(var i=0;i<w*h;i++){
    var v=tones[i];
    if(rgba){
      if(rgba[i*4+3]<128) v=4;
      /* the outline: an opaque pixel next to a clear one is ink, so the figure reads on any background */
      else { var x=i%w, y=(i/w)|0;
        if(x===0||y===0||x===w-1||(x>0&&rgba[(i-1)*4+3]<128)||(x<w-1&&rgba[(i+1)*4+3]<128)||(y>0&&rgba[(i-w)*4+3]<128)||(y<h-1&&rgba[(i+w)*4+3]<128)) v=0; }
    }
    out[4+i]=v;
  }
  return out;
}

function delStory(){
  var id=B.cur.id;
  sfx("ok");
  saves(id).get().then(function(q){ return Promise.all(q.docs.map(function(d){ return saves(id).doc(d.id).delete(); })); })
    .then(function(){ return B.refs.stories.doc(id).delete(); })
    .then(function(){ return P.imports.delPrefix("theater/"+id+"/"); })
    .then(function(){ delete B.stories[id]; B.cur=null; B.pick=0; setPage("shelf"); },function(){ toast(tr("theater.delfail")); sfx("err"); });
}
/* a story whose document never got written (a crash in the middle of an import) leaves parts in imports: swept on start */
function sweep(){
  P.imports.keys("theater/").then(function(ks){
    var gone={};
    ks.forEach(function(k){ var id=k.split("/")[1]; if(!B.stories[id] && !(B.busy)) gone[id]=true; });
    return Promise.all(Object.keys(gone).map(function(id){ return P.imports.delPrefix("theater/"+id+"/"); }));
  }).then(null,function(){});
}

/* ---------- keys ---------- */
function move(d,n,cur){ return Math.max(0,Math.min(n-1,cur+d)); }
function key(b){
  var p=B.page; byKey=true;
  if(p!=="shelf") B.keyNav=true;
  if(p==="shelf"){
    var items=shelfItems(), rows=shelfRowsOf(items), r0=0, c0=0;
    if(!B.keyNav && /^(up|down|left|right|a)$/.test(b)){ B.keyNav=true; sfx("move"); render(); return; }   /* the first key only shows the pointer */
    rows.forEach(function(r,ri){ var ci=r.indexOf(B.pick); if(ci>=0){ r0=ri; c0=ci; } });
    var to=-1;
    if(b==="left") to=c0>0 ? rows[r0][c0-1] : r0>0 ? rows[r0-1][rows[r0-1].length-1] : -1;
    else if(b==="right") to=c0<rows[r0].length-1 ? rows[r0][c0+1] : r0<rows.length-1 ? rows[r0+1][0] : -1;
    else if(b==="up") to=r0>0 ? rows[r0-1][Math.min(c0,rows[r0-1].length-1)] : -1;
    else if(b==="down") to=r0<rows.length-1 ? rows[r0+1][Math.min(c0,rows[r0+1].length-1)] : -1;
    if(b==="left"||b==="right"||b==="up"||b==="down"){ if(to<0){ sfx("err"); return; } B.pick=to; sfx("move"); render(); }
    else if(b==="a") shelfA(); else if(b==="start") pickFile();
  }else if(p==="story"){
    var it=storyItems(), sp=B.spick;
    if(b==="up") sp=0; else if(b==="down") sp=sp===0 ? Math.min(1,it.length-1) : sp;
    else if(b==="left") sp=sp>1 ? sp-1 : sp; else if(b==="right") sp=sp>=1 ? Math.min(it.length-1,sp+1) : sp;
    if(b==="up"||b==="down"||b==="left"||b==="right"){ if(sp===B.spick){ sfx("err"); return; } B.spick=sp; sfx("move"); render(); }
    else if(b==="a") storyGo(it[B.spick].k); else if(b==="b") back(); else if(b==="start") storyGo("settings");
  }else if(p==="about"){
    if(b==="up"||b==="down"){ B.apick=b==="up" ? 0 : 1; sfx("move"); render(); }
    else if(b==="a") aboutGo(); else if(b==="b") back();
  }else if(p==="play"){
    var R=B.run; if(!R) return;
    if(R.step.type==="choices" && (b==="up"||b==="down")){
      var d=b==="up"?-1:1, l=R.step.list;
      R.pick=R.pick<0 ? firstOpen(l,d>0?0:l.length-1,d) : firstOpen(l,R.pick+d,d);
      sfx("move"); render();
    }
    else if(b==="a") advance(); else if(b==="b") setPage("log");
    else if(b==="start"){ B.mpick=0; setPage("menu"); }
  }else if(p==="menu"){
    var m=menuItems();
    if(b==="up"||b==="down"){ B.mpick=move(b==="up"?-1:1,m.length,B.mpick); sfx("move"); render(); }
    else if(b==="a") m[B.mpick].fn(); else if(b==="b"||b==="start") setPage("play");
  }else if(p==="slots"){
    if(b==="up"||b==="down"){ B.mpick=move(b==="up"?-1:1,SLOTS.length,B.mpick); sfx("move"); render(); }
    else if(b==="a") slotGo(); else if(b==="b") back();
  }else if(p==="log"){
    var lg=root.querySelector(".th-log");
    if(b==="up"&&lg) lg.scrollTop-=40; else if(b==="down"&&lg) lg.scrollTop+=40; else if(b==="a"||b==="b") back();
  }else if(p==="del"){ if(b==="a") delStory(); else if(b==="b") setPage("about"); }
  else if(p==="text"){
    var rows=textRows();
    if(b==="up"||b==="down"){ B.tpick=move(b==="up"?-1:1,rows.length,B.tpick); sfx("move"); render(); }
    else if(b==="left"||b==="right"){ if(B.tpick===0) setSize(TX.size+(b==="left"?-1:1)); }
    else if(b==="a") rows[B.tpick].fn(); else if(b==="b") back();
  }
}
/* on the release, as elsewhere: iOS lets a file picker or a sound start only from the press's end */
LP.padRoute("theater",function(b,down){
  if($("v-theater").hidden) return false;
  if(!down) key(b);
  return true;
});
/* while a story plays, HOME leaves only when held: a thumb on its way to A costs nothing */
LP.addLeaveGuard(function(k){
  return k==="home" && B.live && B.page==="play" && !$("v-theater").hidden ? tr("theater.guard") : null;
});
if(window.LOPDA_DEBUG) window.LOPDA_DEBUG.theater={B:B, AU:AU, importFile:importFile, ink:ink};

/* ---------- home icon: a stage, its curtains open ---------- */
var ICON=["................","0000000000000000","0111111111111110","0100000000000010","0110222222220110","0110233333320110","0110233003320110","0110230000320110","0110233003320110","0110233333320110","0100222222220010","0100000000000010","0000000000000000","..0..........0..","..0..........0..","................"];

LP.builtin({id:"theater", label:"app.theater", icon:function(){ return ICON; }, view:"theater", quick:true,
  open:function(){
    B.live=true; B.stopped=false;
    root=$("th-root"); keys=$("th-keys");
    if(!B.touchHooked){ B.touchHooked=true; $("v-theater").addEventListener("pointerdown",function(){ B.keyNav=false; },true); }
    if(!B.busy){ if(B.run){ stopAll(); B.run=null; } B.page="shelf"; B.cur=null; B.pick=lastPick(); }
    LP.show("theater");
    render();
    if(B.refs) load();
  },
  leave:function(){ if(!B.live) return; if(B.run && B.page!=="story") saveAuto(B.run.step && B.run.step.type==="end"); B.live=false; stopAll(); LP.keepAwake(false); },
  lang:function(){ if(B.live) render(); },
  pause:function(){ if(AU.music) try{ AU.music.pause(); }catch(e){} },
  resume:function(){ if(AU.music && B.live && B.page==="play"){ var p=AU.music.play(); if(p && p.catch) p.catch(function(){}); } },
  level:function(){ if(AU.music) AU.music.volume=vol(); },
  claim:function(who){ if(who!=="theater" && AU.music){ try{ AU.music.pause(); }catch(e){} AU.music=null; AU.src=null; } },
  /* the AudioContext was replaced: the chip's own rebuild carries the song on */
  restore:function(){ B.stopped=true; stopAll(); },
  ready:function(){
    var base=LP.S.db.doc("data/users/local/theater");
    B.refs={stories:base.collection("stories"), set:base};
    base.get().then(function(d){
      var v=d && d.exists ? own(d.data()) : null;
      if(v && v.v===1){ TX.size=v.size>=0 && v.size<SIZES.length ? v.size|0 : 1; TX.font=typeof v.font==="string" ? v.font : ""; }
    },function(){});
    load().then(sweep);
  }});
})();
