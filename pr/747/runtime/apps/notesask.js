/*
 * Lo-PDA built-in: 问问 / Ask, asking one's own notes (docs/design/notes-ask.md, decisions.md section 120). Its own page,
 * dark and chat-like, apart from the notes list, whose search box only ever filters: the bar at the foot of the list
 * (or ▼ onto it, or 问问 in the list's options) opens it. runtime/notesask.js does the reading, the categories and the
 * agent's turns; this file is the page, the store and the AI line ("notes" in Settings -> AI 线路 -> 谁用哪条).
 *
 * Notes are the player's own words: the first question opens the sheet of apps/aipick.js, which says what is sent and has the
 * player pick the line (decisions.md section 155). Until then, and after 不用 AI, nothing is sent.
 *
 * Stored under data/users/local/notes-ai: the document itself {v:1, cats} (the categories; until 1.22.23 also the providers
 * agreed to, which nothing reads any more), facts/<noteId> {v:1, hash, at, rows} (a note's fact rows, dropped when
 * the note goes to the trash), chats/<id> {v:1, at, range, turns} (the last 30 chats). All of it is in the backup: the
 * rows cost calls to make again.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, tr=LP.tr, NT=window.LopdaNoteText, NA=window.LopdaNotesAsk;
var put=LP.put, toast=LP.toast, show=LP.show, sfx=LP.sfx, own=LP.own;

var BASE="data/users/local/notes-ai", KEEP=30, FRESH=30*60000, RANGES=["7","30","year","all"];
var ICON=["................","..333333333333..",".33333333333333.",".33333333333333.",".33333333333333.",".33333333333333.",
  ".33003300330033.",".33003300330033.",".33333333333333.",".33333333333333.","..333333333333..","...333..........",
  "...33...........","...3............","................","................"];

var Q={
  meta:{v:1, cats:null}, metaRead:null,   /* the document, and the read of it (a promise) */
  facts:null, factsRead:null,                    /* {noteId: doc} once read */
  chat:null,                                     /* {id, at, range, turns:[{q, a, cites, stray, warn, sum, at, err?, state}]} */
  job:null, live:null,                           /* the run in progress and the turn it answers */
  sheet:"", pick:0, hist:[],                      /* a sheet over the page, its cursor, the chats listed */
  unfold:{}, release:"", follow:true,
  range:"30"                                     /* the span a new chat starts with: the last one picked */
};

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function today(){ return NT.dayKey(Date.now()); }
function ref(){ return S.db ? S.db.doc(BASE) : null; }
/* "none": no line at all, "ask" / "lost": a line has to be picked first, "off": the player wants no AI here, "ready" */
function state(){ return LP.ai && LP.ai.state ? LP.ai.state("notes") : "none"; }
/* may a question be typed? One waits for the sheet when no line is picked yet */
function aiOn(){ var s=state(); return s!=="none" && s!=="off"; }
function line(){ return LP.ai ? LP.ai.line("notes") : null; }
/* the sheet on which the player reads what is sent and picks the line; q: a question waiting for the answer */
function pickLine(q){
  $("nask-q").blur();
  LP.aiPick.open("notes",{back:function(){ show("nask"); }, done:function(got){
    render();
    if(!q) return;
    if(got==="ready") start(q); else $("nask-q").value=q;
  }});
}

/* ---------- the store ---------- */
function readMeta(){
  if(Q.metaRead) return Q.metaRead;
  var r=ref();
  Q.metaRead=!r ? Promise.resolve() : r.get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(d && d.v===1) Q.meta={v:1, cats:Array.isArray(d.cats) && d.cats.length ? d.cats : null};
  },function(){ Q.metaRead=null; });
  return Q.metaRead;
}
function saveMeta(){ var r=ref(); if(r) put(r,{v:1, cats:Q.meta.cats || []}); }
function readFacts(){
  if(Q.factsRead) return Q.factsRead;
  var r=ref();
  Q.factsRead=!r ? Promise.resolve().then(function(){ Q.facts=Q.facts || {}; }) : r.collection("facts").get().then(function(q){
    var m={};
    q.docs.forEach(function(d){ var o=own(d.data()); if(o && o.v===1) m[d.id]=o; });
    Q.facts=m;
  },function(e){ Q.factsRead=null; throw e; });
  return Q.factsRead;
}
function saveFacts(id,doc){ Q.facts[id]=doc; var r=ref(); if(r) put(r.collection("facts").doc(id),doc); }
/* a note going to the trash takes its rows with it (notes.js calls this); back from the trash it is read again */
function forget(id){
  if(Q.facts) delete Q.facts[id];
  var r=ref(); if(r) r.collection("facts").doc(id).delete().catch(function(){});
}
function saveCats(list){ Q.meta.cats=list; saveMeta(); }
/* the chats, newest first: [{id, at, q}] */
function listChats(){
  var r=ref(); if(!r) return Promise.resolve([]);
  return r.collection("chats").get().then(function(q){
    return q.docs.map(function(d){ var o=own(d.data())||{}; var t=(o.turns||[])[0]; return {id:d.id, at:o.at||0, q:t ? t.q : "", o:o}; })
      .filter(function(c){ return c.q; }).sort(function(a,b){ return b.at-a.at; });
  });
}
function saveChat(){
  var c=Q.chat, r=ref(); if(!c || !r) return;
  c.at=Date.now();
  var turns=c.turns.filter(function(t){ return t.state==="done" || t.state==="stop"; }).map(function(t){
    return {q:t.q, a:t.a||"", cites:t.cites||[], stray:t.stray||[], warn:t.warn||"", sum:t.sum||null, at:t.at, state:t.state};
  });
  if(!turns.length) return;
  put(r.collection("chats").doc(c.id),{v:1, at:c.at, range:c.range, turns:turns});
  listChats().then(function(all){
    NA.prune(all,KEEP).forEach(function(id){ r.collection("chats").doc(id).delete().catch(function(){}); });
  }).catch(function(){});
}
function newChat(range){ return {id:S.db ? ref().collection("chats").doc().id : LP.uid(), at:Date.now(), range:range || Q.range, turns:[]}; }

/* ---------- asking ---------- */
function send(text){
  var q=String(text||"").replace(/\s+/g," ").trim().slice(0,200);
  if(!q || Q.job){ sfx("err"); return; }
  if(!aiOn()){ sfx("err"); render(); return; }
  if(state()!=="ready"){ pickLine(q); return; }
  start(q);
}
function start(q){
  if(!Q.chat) Q.chat=newChat();
  var chat=Q.chat, turn={q:q, at:Date.now(), steps:[], a:"", state:"run"};
  var history=chat.turns.filter(function(t){ return t.state==="done" && t.a; }).map(function(t){ return {q:t.q, a:t.a}; });
  chat.turns.push(turn); Q.live=turn; Q.follow=true;
  var inp=$("nask-q"); inp.value=""; inp.blur();
  sfx("tap"); render();
  try{ if(typeof LP.flushNote==="function") LP.flushNote(); }catch(e){}
  var job=null;
  Q.job={stop:function(){ turn.stopped=true; if(job) job.stop(); }};
  Promise.all([readMeta(),readFacts()]).then(function(){
    if(turn.stopped){ var e=new Error("stopped"); e.code="stopped"; throw e; }
    var notes=S.notes.slice(), d=today(), sp=NA.span(chat.range,d,notes);
    job=NA.run({
      ask:function(messages,o){
        return LP.ai.ask({use:"notes", messages:messages, quick:true, temperature:0.2, max:o.kind==="agent" ? 1600 : 4000, onText:o.onText});
      },
      notes:notes, facts:Q.facts, cats:Q.meta.cats, today:d, lang:LP.I18N.lang==="en" ? "en" : "zh",
      now:function(){ return Date.now(); },
      saveFacts:saveFacts, saveCats:saveCats,
      step:function(steps){ turn.steps=steps; if(Q.live===turn) liveSteps(); },
      text:function(t){ turn.a=t; if(Q.live===turn) liveText(); }
    },{q:q, from:sp.from, to:sp.to, history:history});
    return job;
  }).then(function(r){
    turn.state="done"; turn.a=r.text; turn.cites=r.cites; turn.stray=r.stray; turn.warn=r.warn;
    turn.sum={days:r.seen, empty:r.empty, checked:r.checked, unread:r.unread};
    sfx("ok");
  },function(e){
    if((e && e.code==="stopped") || turn.stopped){ turn.state="stop"; sfx("tap"); return; }
    turn.state="err";
    turn.err=e && e.code && LP.ai && LP.ai.err ? LP.ai.err(e,"notes") : String((e && e.message) || e).slice(0,120);
    sfx("err");
  }).then(function(){
    Q.job=null; Q.live=null;
    saveChat();
    if(!$("v-nask").hidden) render();
  });
}
function stop(){ if(Q.job){ Q.job.stop(); return true; } return false; }

/* ---------- the page ---------- */
function rangeName(k){ return tr("nask.range."+(RANGES.indexOf(k)>=0 ? k : "30")); }
function shortDay(d){ var t=NT.parseDay(d); return t ? t.m+"/"+t.d : d; }
function stepText(s){
  if(s.k==="extract") return tr("nask.step.extract",{n:s.n})+(s.done ? "" : " "+s.got+"/"+s.n);
  if(s.k==="cats") return s.done ? (s.n ? tr("nask.step.catsn",{n:s.n}) : tr("nask.step.catsnone")) : tr("nask.step.cats");
  if(s.k==="range") return tr("nask.step.range",{from:shortDay(s.from), to:shortDay(s.to)});
  if(s.k==="facts") return s.cat ? tr("nask.step.factscat",{name:s.name}) : tr("nask.step.facts");
  if(s.k==="count") return s.cat ? tr("nask.step.countcat",{name:s.name}) : tr("nask.step.count");
  if(s.k==="grep") return tr("nask.step.grep",{q:s.q});
  if(s.k==="read") return tr("nask.step.read",{day:shortDay(s.day)});
  if(s.k==="check") return tr("nask.step.check",{n:s.n});
  return s.k;
}
function sumText(t){
  var s=t.sum, out=tr("nask.sum",{days:s.days, n:s.checked});
  if(s.unread) out+=" · "+tr("nask.unread",{n:s.unread});
  return out;
}
function stepsEl(t,i){
  var box=el("div","nask-steps");
  if(t.state==="done" && t.sum){
    var open=!!Q.unfold[i], head=el("button","nask-sum",sumText(t)+(open ? " ▾" : " ▸"));
    head.type="button";
    head.onclick=function(){ Q.unfold[i]=!Q.unfold[i]; sfx("tap"); render(); };
    box.appendChild(head);
    if(!open || !t.steps || !t.steps.length) return box;
  }
  (t.steps||[]).forEach(function(s){
    box.appendChild(el("p","nask-step"+(s.done ? " done" : " run"),(s.done ? "✓ " : "▸ ")+stepText(s)));
  });
  if(t.state==="run" && !(t.steps||[]).length) box.appendChild(el("p","nask-step run","▸ "+tr("nask.step.start")));
  return box;
}
function citesEl(t){
  var row=el("div","nask-cites");
  (t.cites||[]).forEach(function(c){
    var b=el("button","nask-cite",shortDay(c.day));
    b.type="button"; b.title=c.quote;
    b.onclick=function(){ openCite(c); };
    row.appendChild(b);
  });
  return row;
}
function turnEl(t,i){
  var box=el("div","nask-turn");
  box.appendChild(el("p","nask-q",t.q));
  box.appendChild(stepsEl(t,i));
  if(t.warn==="nocite") box.appendChild(el("p","nask-warn",tr("nask.nocite")));
  if(t.state==="err"){
    var e=el("div","nask-err"); e.appendChild(el("p","",tr("nask.fail",{why:t.err||""})));
    var again=el("button","nask-chip",tr("nask.again")); again.type="button";
    again.onclick=function(){ retry(i); };
    e.appendChild(again); box.appendChild(e);
    return box;
  }
  var a=el("div","nask-a"+(t.state==="run" ? " run" : ""),t.a || "");
  if(t.state==="run") a.id="nask-live";
  if(t.a || t.state!=="run") box.appendChild(a);
  else { a.textContent=""; box.appendChild(a); }
  if(t.state==="stop") box.appendChild(el("p","nask-note",tr("nask.stopped")));
  if(t.stray && t.stray.length) box.appendChild(el("p","nask-note",tr("nask.stray",{n:t.stray.join(LP.I18N.lang==="en" ? ", " : "、")})));
  if(t.cites && t.cites.length) box.appendChild(citesEl(t));
  return box;
}
function intro(main){
  var box=el("div","nask-intro");
  box.appendChild(el("p","nask-title",tr("nask.title")));
  if(!aiOn()){
    var off=state()==="off";
    box.appendChild(el("p","",tr(off ? "nask.off" : "nask.noline")));
    var go=el("button","nask-chip",tr(off ? "nask.repick" : "nask.toset")); go.type="button";
    go.onclick=function(){ sfx("tap"); needLine(); };
    box.appendChild(go);
    main.appendChild(box);
    return;
  }
  box.appendChild(el("p","",tr("nask.intro")));
  /* who gets the notes, always in sight before a question; a tap changes it */
  var l=line(), to=el("button","nask-to",l ? tr("nask.to",{line:l.name}) : tr("nask.pick")); to.type="button";
  to.onclick=function(){ sfx("tap"); pickLine(""); };
  box.appendChild(to);
  var list=el("div","nask-sugg");
  suggestions().forEach(function(s){
    var b=el("button","nask-chip",s); b.type="button";
    b.onclick=function(){ send(s); };
    list.appendChild(b);
  });
  box.appendChild(list);
  main.appendChild(box);
}
/* nothing can be asked now: a first line is made in Settings, a 不用 AI is taken back on the sheet */
function needLine(){
  if(state()==="off") pickLine(""); else LP.openAiSettings(function(){ show("nask"); });
}
function suggestions(){
  var out=[tr("nask.s1"),tr("nask.s2"),tr("nask.s3")];
  var cats=Q.meta.cats;
  if(cats && cats.length) out.push(tr("nask.scat",{name:cats[0].name}));
  return out;
}
function render(){
  if($("v-nask").hidden) return;
  var main=$("nask-main"), c=Q.chat, turns=c ? c.turns : [];
  $("nask-range").textContent=rangeName(c ? c.range : Q.range)+" ▾";
  main.textContent="";
  if(!turns.length) intro(main);
  turns.forEach(function(t,i){ main.appendChild(turnEl(t,i)); });
  $("nask-send").textContent=tr(Q.job ? "nask.stop" : "nask.send");
  $("nask-q").disabled=!aiOn();
  main.scrollTop=!turns.length ? 0 : Q.follow ? main.scrollHeight : main.scrollTop;
  renderSheet();
}
/* while an answer comes in, only its own parts are redrawn */
function liveSteps(){
  if($("v-nask").hidden) return;
  var main=$("nask-main"), turns=main.querySelectorAll(".nask-turn"), last=turns[turns.length-1];
  if(!last){ render(); return; }
  var old=last.querySelector(".nask-steps");
  old.parentNode.replaceChild(stepsEl(Q.live,Q.chat.turns.length-1),old);
  if(Q.follow) main.scrollTop=main.scrollHeight;
}
function liveText(){
  var a=$("nask-live"); if(!a){ render(); return; }
  a.textContent=Q.live.a;
  var main=$("nask-main"); if(Q.follow) main.scrollTop=main.scrollHeight;
}
function retry(i){
  var t=Q.chat && Q.chat.turns[i]; if(!t || Q.job) return;
  Q.chat.turns.splice(i,1);
  send(t.q);
}
function openCite(c){
  sfx("tap");
  if(!LP.notes.openId(c.id,function(){ show("nask"); })) toast(tr("nask.gone"));
}

/* ---------- sheets: the menu, the range, the chats ---------- */
function sheetRows(){
  if(Q.sheet==="menu") return [{k:"new", l:tr("nask.new")},{k:"range", l:tr("nask.rangeh")},{k:"hist", l:tr("nask.hist")},{k:"ai", l:tr("nask.line"), s:LP.ai ? LP.ai.word("notes") : ""}];
  if(Q.sheet==="range") return RANGES.map(function(k){ return {k:k, l:rangeName(k)}; });
  if(Q.sheet==="hist") return Q.hist.map(function(c){ return {k:c.id, l:c.q, s:NT.when(c.at,"list",tr), c:c}; });
  return [];
}
function openSheet(name){
  Q.sheet=name; Q.pick=0; Q.release="";
  if(name==="range"){ var k=Q.chat ? Q.chat.range : Q.range; Q.pick=Math.max(0,RANGES.indexOf(k)); }
  if(name==="hist"){
    Q.hist=[]; renderSheet();
    listChats().then(function(l){ Q.hist=l; if(Q.sheet==="hist") renderSheet(); },function(){ toast(tr("nask.histfail")); });
  }
  $("nask-q").blur();
  sfx("tap"); renderSheet();
}
function closeSheet(){ Q.sheet=""; Q.release=""; renderSheet(); }
function renderSheet(){
  var sh=$("nask-sheet"); sh.hidden=!Q.sheet; sh.textContent="";
  if(!Q.sheet) return;
  var t=el("p","sheet-title"), rows=sheetRows();
  t.appendChild(el("span","",tr(Q.sheet==="menu" ? "sk.options" : Q.sheet==="range" ? "nask.rangeh" : "nask.hist")));
  sh.appendChild(t);
  Q.pick=Math.max(0,Math.min(Q.pick,rows.length-1));
  var ul=el("ul","lcd-menu");
  rows.forEach(function(r,i){
    var li=el("li",i===Q.pick ? "on" : "");
    li.appendChild(el("span","",r.l));
    if(r.s) li.appendChild(el("small","",r.s));
    li.onclick=function(){ Q.pick=i; sheetAct(); };
    ul.appendChild(li);
  });
  sh.appendChild(ul);
  if(Q.sheet==="hist" && !rows.length) sh.appendChild(el("p","hint",tr("nask.histnone")));
  var keys=el("div"), k=function(name,label){ return {label:tr(label), fn:function(){ button(name,true); button(name,false); }}; };
  LP.softkeys(keys,{select:null, start:null, b:k("b","sk.back"), a:k("a","sk.confirm")});
  sh.appendChild(keys);
  var on=ul.querySelector("li.on"); if(on && on.scrollIntoView) on.scrollIntoView({block:"nearest"});
}
function sheetAct(){
  var r=sheetRows()[Q.pick]; if(!r) return;
  if(Q.sheet==="menu"){
    if(r.k==="new"){ if(Q.job){ sfx("err"); return; } Q.chat=null; Q.unfold={}; closeSheet(); sfx("ok"); render(); }
    else if(r.k==="ai"){ closeSheet(); sfx("tap"); pickLine(""); }
    else openSheet(r.k);
    return;
  }
  if(Q.sheet==="range"){
    if(Q.chat) Q.chat.range=r.k;
    Q.range=r.k; closeSheet(); sfx("ok"); render(); return;
  }
  if(Q.sheet==="hist"){
    if(Q.job){ sfx("err"); return; }
    var o=r.c.o;
    Q.chat={id:r.k, at:o.at||0, range:RANGES.indexOf(o.range)>=0 ? o.range : "30", turns:(o.turns||[]).map(function(t){
      return {q:t.q, a:t.a, cites:t.cites||[], stray:t.stray||[], warn:t.warn||"", sum:t.sum, at:t.at, state:t.state==="stop" ? "stop" : "done", steps:[]};
    })};
    Q.unfold={}; Q.follow=true; closeSheet(); sfx("ok"); render();
  }
}

/* ---------- keys: ▲▼ scroll, A on release writes (or asks what is typed), B stops an answer or goes back to the list,
   START the menu (新对话, 范围, 记录, AI 线路), SELECT the chats. On a sheet: ▲▼ move, A confirm, B back ---------- */
function button(b,down){
  if(Q.sheet){
    if(b==="a"){ if(down){ Q.release="sheet"; return; } if(Q.release==="sheet"){ Q.release=""; sheetAct(); } return; }
    if(!down) return;
    if(b==="up" || b==="down"){
      var n=sheetRows().length, i=Math.max(0,Math.min(n-1,Q.pick+(b==="up"?-1:1)));
      if(i===Q.pick){ sfx("err"); return; }
      Q.pick=i; sfx("move"); renderSheet();
    } else if(b==="b" || b==="start"){
      sfx("tap");
      if(Q.sheet==="range" || Q.sheet==="hist") openSheet("menu"); else closeSheet();
    }
    return;
  }
  var inp=$("nask-q");
  if(b==="a"){
    if(down){ Q.release="a"; return; }
    if(Q.release!=="a") return;
    Q.release="";
    if(inp.value.trim()) send(inp.value);
    else if(aiOn()) inp.focus();
    else { sfx("tap"); needLine(); }
    return;
  }
  if(!down) return;
  if(b==="up" || b==="down"){
    if(document.activeElement===inp) inp.blur();
    var main=$("nask-main"), before=main.scrollTop;
    main.scrollTop=before+(b==="up"?-1:1)*Math.max(24,main.clientHeight-48);
    Q.follow=main.scrollTop+main.clientHeight>=main.scrollHeight-4;
    sfx(main.scrollTop===before ? "err" : "move");
  }
  else if(b==="b"){ if(stop()) return; back(); }
  else if(b==="start") openSheet("menu");
  else if(b==="select") openSheet("hist");
}
function back(){ $("nask-q").blur(); sfx("tap"); LP.notes.show(); }

$("nask-back").onclick=function(){ back(); };
$("nask-range").onclick=function(){ openSheet("range"); };
$("nask-hist").onclick=function(){ openSheet("hist"); };
$("nask-send").onclick=function(){ if(stop()) return; var inp=$("nask-q"); if(inp.value.trim()) send(inp.value); else if(aiOn()) inp.focus(); };
$("nask-q").addEventListener("keydown",function(e){
  if(e.key==="Enter"){ e.preventDefault(); send(this.value); }
  else if(e.key==="Escape"){ e.preventDefault(); this.blur(); }
});
$("nask-main").addEventListener("scroll",function(){ var m=this; Q.follow=m.scrollTop+m.clientHeight>=m.scrollHeight-4; });

/* opened from the notes list: the chat that is going on (or was used in the last half hour), else a new one */
function open(){
  Q.sheet=""; Q.release="";
  if(!Q.job && Q.chat && Date.now()-Q.chat.at>FRESH && Q.chat.turns.length) Q.chat=null;
  Q.follow=true;
  show("nask");
  readMeta().then(function(){ if(!$("v-nask").hidden) render(); });
}
/* the bar's 16 x 16 icon: a speech bubble with three dots, in paper on the ink bar (mid when there is no line) */
function icon(host,off){
  host.textContent="";
  host.appendChild(LP.iconCanvas(off ? ICON.map(function(r){ return r.replace(/3/g,"2"); }) : ICON));
}

LP.notesAsk={open:open, forget:forget, icon:icon, on:aiOn};
LP.padRoute("nask",function(b,down){
  if(!$("v-nask").hidden){ button(b,down); return true; }
  return false;
});
LP.builtin({id:"nask", view:"nask", quick:true, keepPad:true,
  enter:function(){ LP.showPad(true); render(); },
  leave:function(){ $("nask-q").blur(); Q.sheet=""; Q.release=""; renderSheet(); },
  lang:function(){ render(); },
  ready:function(){ if(LP.ai && LP.ai.watch) LP.ai.watch(function(){
    /* the yes was taken back, or the line went away, while an answer is being made: the rest is not sent */
    if(Q.job && state()!=="ready") stop();
    render(); if(LP.notesAskBar) LP.notesAskBar();
  }); }});
})();
