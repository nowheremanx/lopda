/*
 * Lo-PDA built-in: local scripts. One HTML file (or a JS snippet) edited on the device,
 * pasted from an AI, imported from the phone, and run in the same sandbox as a store app.
 * Each script has its own storage document; editing the code keeps the data.
 * Design: docs/design/scripting.md.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, tr=LP.tr, own=LP.own, toast=LP.toast, put=LP.put, sfx=LP.sfx, show=LP.show, uid=LP.uid;
var K=LP.menu;   /* the menu's parts (menuparts.js), the same as Tape4's */
var PREFIX="local:";
var CODE_MAX=512*1024;
var DATA_MAX=1024*1024;   /* the same 1 MB as a store app (store.js KV_BUDGET) */
/* a script sent for 改一改: past this, editing on a phone is the wrong tool (docs/design/scripts-revise.md) */
var REVISE_MAX=64*1024;
/* a script keeps its last 10 versions, and 1,000,000 characters of code in all */
var VERSIONS_MAX=10;
var VERSIONS_CHARS=1000000;

var M={
  base:null, items:null, data:null, versions:null, asks:null, ideaDoc:null,
  list:[], sizes:{}, cache:{}, schema:{},
  current:null, seq:0, saveTimer:0, dirty:false, seedPromise:null,
  idea:"", ideaLoaded:false, ideaTouched:false, ideaTimer:0, askTimer:0,
  askFor:null, askTouched:false, verPick:null, verSeq:0, reviseBusy:false,
  trouble:{}, untried:null, examples:-1, askedFor:null,   /* what a trial or a run found wrong, by script id: {body, list}; code written while nobody looked */
  vers:null, root:null, redo:null, fine:{}, spent:{},   /* 撤销: the current script's versions, the version its code comes from, what 重做 can bring back; fine: the code a trial liked; spent: what the last job cost */
  tab:"file", open:null, rename:false, got:null, from:"scripts", tryKv:null,   /* the menu's tab; the library row turned out, and whether it is being renamed; the import page's find and where it was opened from; a tried version's copy of the save */
  gone:{}, listed:false   /* gone: ids deleted this session, so a late write cannot bring one back (issues #407, #408) */
};

var ICON=["................","..000000000000..","..033333333330..","..030000000030..","..030333330030..","..030300030030..","..030300330030..","..030333000030..","..030000000030..","..030333300030..","..030000000030..","..033333333330..","..000000000000..","................","................","................"];

function refs(){
  if(!M.base && S.db){
    M.base=S.db.doc("data/users/local/scripts");
    M.items=M.base.collection("items");
    M.data=M.base.collection("data");
    /* a script's earlier code, and the ask draft of its 改一改 page */
    M.versions=M.base.collection("versions");
    M.asks=M.base.collection("asks");
    M.ideaDoc=S.db.doc("data/users/local/script-idea");
  }
  return M.base;
}
function sizeBytes(n){
  n=+n||0;
  if(n<1024) return n+" B";
  return (Math.round(n/102.4)/10)+" KB";
}
function dataLabel(n){ return n ? tr("scripts.data",{size:sizeBytes(n)}) : tr("scripts.nodata"); }
function scriptId(){ return "s"+uid(); }
function setStatus(s){
  var a=$("scripts-status"); if(a) a.textContent=s||"";
  var b=$("idea-status"); if(b) b.textContent=s||"";
}
function setHint(s){ var el=$("script-hint"); if(el){ el.textContent=s||""; el.hidden=!s; } }
/* the line under the name: what the trial said of this very code, then the save (a narrow phone cuts the end) */
function renderSub(){
  var el=$("script-sub"), s=M.current; if(!el || !s) return;
  var t=stateText(s,String($("script-code").value||""));
  el.textContent=(t && !generating() ? t+" · " : "")+dataLabel(M.sizes[s.id]||0);
}
function stateText(s, code){
  var list=troubleOf(s,code);
  return list ? tr("scripts.state.bad",{n:list.length}) : code && M.fine[s.id]===code ? tr("scripts.state.fine") : "";
}
/* today and yesterday in words, a date otherwise */
function when(at){
  var d=new Date(at||0), n=new Date(), day=864e5, t=LP.pad2(d.getHours())+":"+LP.pad2(d.getMinutes());
  var ago=Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/day);
  return ago===0 ? tr("scripts.today",{t:t}) : ago===1 ? tr("scripts.yesterday",{t:t}) : LP.fmt(at);
}

/* ---------- the idea draft: a document of its own, so a long prompt survives HOME and a reload ---------- */
function loadIdea(){
  if(M.ideaLoaded) return Promise.resolve(M.idea);
  if(!refs()) return Promise.resolve(M.idea);
  return M.ideaDoc.get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(d && typeof d.text==="string" && !M.ideaTouched) M.idea=d.text;
    M.ideaLoaded=true;
    return M.idea;
  },function(){ M.ideaLoaded=true; return M.idea; });
}
function saveIdeaNow(){
  clearTimeout(M.ideaTimer);
  if(!refs()) return Promise.resolve(false);
  return put(M.ideaDoc,{v:1, text:M.idea||"", updated:Date.now()});
}
function saveIdeaSoon(){
  clearTimeout(M.ideaTimer);
  M.ideaTimer=setTimeout(saveIdeaNow,600);
}
function updateIdeaButtons(){
  var b=$("idea-clear"); if(b) b.disabled=!M.idea.trim();
  /* with the AI line connected the main button writes the code here; the prompt can still be copied from the editor's 选项 */
  var c=$("idea-copy"); if(c){ c.disabled=false; c.textContent=tr(aiOn() ? "scripts.gen" : "scripts.copy"); }
  var ex=$("idea-example"); if(ex) ex.hidden=!!M.idea.trim() && !isExample(M.idea);
  var n=$("scripts-startnote"); if(n) n.textContent=tr(aiOn() ? "scripts.startnote.ai" : "scripts.startnote");
}
/* 给我一个例子: whole ideas, the way a good one is written; each tap shows the next, and the button goes once the text is the player's own */
function examples(){ return tr("scripts.idea.examples").split("\n---\n"); }
function isExample(text){ return examples().indexOf(String(text||"").trim())>=0; }
function nextExample(){
  var list=examples(), ta=$("scripts-idea");
  M.examples=(M.examples+1)%list.length;
  M.idea=list[M.examples]; M.ideaTouched=true;
  if(ta){ ta.value=M.idea; ta.scrollTop=0; }
  updateIdeaButtons(); saveIdeaSoon(); sfx("tap");
}
function renderIdea(){
  closeQuestion();
  var ta=$("scripts-idea");
  if(ta) ta.value=M.idea;
  updateIdeaButtons();
  var box=$("scripts-prompt-box"); if(box) box.hidden=true;
  setStatus("");
  loadIdea().then(function(){
    if(ta && !M.ideaTouched) ta.value=M.idea;
    updateIdeaButtons();
  });
}
function clearIdea(){
  M.idea=""; M.ideaTouched=true;
  var ta=$("scripts-idea"); if(ta){ ta.value=""; ta.focus(); }
  updateIdeaButtons();
  saveIdeaNow();
  setStatus(tr("scripts.idea.cleared"));
  sfx("ok");
}

/* ---------- script source documents ---------- */
function listScripts(){
  if(!refs()) return Promise.resolve([]);
  return M.items.get().then(function(q){
    M.list=q.docs.map(function(d){ var o=own(d.data())||{}; o.id=d.id; return o; });
    M.listed=true;
    M.list.sort(function(a,b){ return (b.updated||0)-(a.updated||0); });
    return M.list;
  });
}
function loadSizes(){
  if(!refs()) return Promise.resolve({});
  return M.data.get().then(function(q){
    var map={};
    q.docs.forEach(function(d){
      var o=own(d.data())||{};
      map[d.id]=o.bytes!=null ? o.bytes : JSON.stringify(o.kv||{}).length;
    });
    M.sizes=map;
    return map;
  },function(){ return {}; });
}
function loadScript(id){
  if(!refs()) return Promise.resolve(null);
  return M.items.doc(id).get().then(function(sn){
    if(!sn.exists) return null;
    var o=own(sn.data())||{};
    o.id=id;
    return o;
  });
}
function saveScript(s){
  if(!s || !s.id || M.gone[s.id]) return Promise.resolve(false);
  var now=Date.now();
  if(!s.created) s.created=now;
  if(!s.name) s.name=tr("scripts.untitled",{n:M.list.length+1});
  /* a new name is not a new program, and a look or a run changes nothing: both keep the time and the place in the library */
  var was=null;
  M.list.forEach(function(x){ if(x.id===s.id && x!==s) was=x; });
  var same=s.updated && was && was.name===s.name && was.body===(s.body||"");
  if(!(same || (s.keepTime && s.updated))) s.updated=now;
  delete s.keepTime;
  var rec={v:1, id:s.id, name:s.name, body:s.body||"", created:s.created, updated:s.updated};
  if(!refs()) return Promise.resolve(false);
  return put(M.items.doc(s.id), rec).then(function(ok){
    if(ok){
      s.fresh=false;
      var i=-1;
      for(var k=0;k<M.list.length;k++) if(M.list[k].id===s.id){ i=k; break; }
      var copy={v:1,id:s.id,name:s.name,body:s.body||"",created:s.created,updated:s.updated};
      if(i>=0) M.list[i]=copy; else M.list.push(copy);
    }
    return ok;
  });
}
function deleteScript(id){
  if(!refs()) return Promise.resolve();
  /* a script still being written is stopped: its answer has nowhere to go (issue #407) */
  M.gone[id]=true;
  if(G.job && G.s && G.s.id===id) G.job.stop();
  /* the order is the way back: data, versions, ask draft, script last, so a failure leaves the script */
  return M.data.doc(id).delete().then(function(){
    return deleteVersions(id);
  }).then(function(){
    return clearAsk(id);
  }).then(function(){
    return M.items.doc(id).delete();
  }).then(function(){
    M.list=M.list.filter(function(x){ return x.id!==id; });
    delete M.sizes[id]; delete M.cache[id]; delete M.schema[id];
    delete S.kv[PREFIX+id]; delete M.trouble[id];
    /* the sensors, camera and word book it was allowed go with it (issue #409) */
    if(LP.sensorGrants) LP.sensorGrants.revoke(PREFIX+id);
  },function(e){ delete M.gone[id]; throw e; });
}

/* ---------- versions and ask drafts: what a revision must never lose ----------
   A revision first writes the old code as a version, and only a version that landed lets the new code in.
   Doc per script: {v:1, list:[{at, name, body, why}]}, newest first, 10 at most, 1,000,000 body characters
   in all; the newest one is always kept, so an oversized script still has one way back. */
function readVersions(id){
  return M.versions.doc(id).get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(!d) return null;
    if(d.v>1) throw {code:"newer"};
    return d;
  });
}
/* past: the asks that led to this code, oldest first, so the next 改一改 can be told what was asked before (decisions.md
   section 128). Eight at most, 200 characters each; a version without any has no field */
function cleanPast(e, past){
  var p=(Array.isArray(past) ? past : []).filter(function(x){ return typeof x==="string" && x; }).slice(-8).map(function(x){ return x.slice(0,200); });
  if(p.length) e.past=p;
  return e;
}
/* from: when the version this one was made from was made, so 撤销 goes back the way the code came, and not to one already given up */
function cleanFrom(e, from){ if(+from>0) e.from=+from; return e; }
/* is this label an ask of the player's, and not a word of ours? */
function isAsk(why){ return !!why && !/^(orig|edit|paste|restore|fix)$/.test(why); }
/* the asks behind list[i]: its own, or for a version older than the field, the labels up to it */
function pastOf(list, i){
  if(!list[i]) return [];
  if(list[i].past) return list[i].past;
  return list.slice(i).map(function(v){ return v.why; }).filter(isAsk).reverse();
}
function trimVersions(list, keep){
  var all=[], out=[], total=0, count=0, i, e, body;
  /* a damaged doc (list not an array) is nothing to show, never a crash */
  if(!Array.isArray(list) || !list.length) return out;
  keep=keep||[];
  for(i=0;i<list.length;i++){
    e=list[i]||{};
    body=String(e.body==null?"":e.body);
    /* the newest, and the bodies in keep (the code on screen and the code it replaces), are never dropped */
    all.push({e:cleanFrom(cleanPast({at:+e.at||0, name:String(e.name==null?"":e.name), body:body, why:String(e.why==null?"":e.why)},e.past),e.from),
      must:i===0 || keep.indexOf(body)>=0, take:false});
  }
  for(i=0;i<all.length;i++) if(all[i].must){ all[i].take=true; total+=all[i].e.body.length; count++; }
  /* the rest, newest first, while they fit: 10 versions and 1,000,000 characters in all */
  for(i=0;i<all.length;i++){
    if(all[i].take) continue;
    if(count>=VERSIONS_MAX || total+all[i].e.body.length>VERSIONS_CHARS) continue;
    all[i].take=true; total+=all[i].e.body.length; count++;
  }
  for(i=0;i<all.length;i++) if(all[i].take) out.push(all[i].e);
  return out;
}
function loadVersions(id){
  if(!id || !refs()) return Promise.resolve([]);
  return readVersions(id).then(function(d){
    return d && d.list ? trimVersions(d.list) : [];
  },function(e){
    if(e && e.code==="newer") throw e;
    return [];
  });
}
/* Each version is one state of the code, labelled with what made it: "orig" (the code before the first change),
   "edit" (typed by hand), "paste", or the ask of a 改一改. The code in use is the version whose body is the script's
   body, so switching back and forth adds nothing: a body already in the list is never added again (owner,
   2026-11-21). Before a replacement both the code going away and the code coming in are in the list.
   Resolves true when both are safe (added, or already there); only then may the script be written. */
function keepVersions(id, oldBody, oldName, newBody, newName, why){
  if(!id) return Promise.resolve(false);
  oldBody=String(oldBody==null?"":oldBody); newBody=String(newBody==null?"":newBody);
  if(!refs()) return Promise.resolve(false);
  return readVersions(id).then(function(d){
    var list=(d && Array.isArray(d.list)) ? trimVersions(d.list) : [], changed=false;
    /* `from` names a version by its time, so no two share one, not even written within the same millisecond or after the clock went back */
    var now=list.reduce(function(m,v){ return Math.max(m,v.at+2); },Date.now());
    function has(b){ for(var i=0;i<list.length;i++) if(list[i].body===b) return true; return false; }
    function at(b){ for(var i=0;i<list.length;i++) if(list[i].body===b) return i; return 0; }
    function entry(when, name, body, w, past){ return cleanPast({at:when, name:String(name==null?"":name).slice(0,40), body:body, why:String(w==null?"":w).slice(0,60)},past); }
    /* code typed by hand carries on from the version it was typed over, or else the newest */
    if(oldBody.trim() && !has(oldBody)){
      var root=at(M.root && M.root.id===id ? M.root.body : null);
      list.unshift(cleanFrom(entry(now-1, oldName, oldBody, list.length ? "edit" : "orig", pastOf(list,root)), list.length ? list[root].at : 0)); changed=true;
    }
    if(newBody.trim() && !has(newBody)){
      list.unshift(cleanFrom(entry(now, newName, newBody, why, pastOf(list,at(oldBody)).concat(isAsk(why) ? [String(why)] : [])), has(oldBody) ? list[at(oldBody)].at : 0)); changed=true;
    }
    if(!changed) return true;
    var rec={v:1, list:trimVersions(list,[oldBody,newBody])};
    if(d && typeof d.idea==="string" && d.idea) rec.idea=d.idea;
    return put(M.versions.doc(id),rec).then(function(ok){ return !!ok; });
  });
}
/* A generated script remembers the idea it was written from, next to its versions; whole code is its 原版. Never for a
   script deleted since, never over a document that is already there. */
function keepIdea(id, idea, body, name){
  if(!id || M.gone[id] || !refs()) return Promise.resolve(false);
  return readVersions(id).then(function(d){
    if(M.gone[id]) return false;
    var rec={v:1, idea:String(idea||"").slice(0,8000), list:(d && Array.isArray(d.list)) ? trimVersions(d.list) : []};
    if(body && !rec.list.length) rec.list=[{at:Date.now(), name:String(name||"").slice(0,40), body:body, why:"orig"}];
    return put(M.versions.doc(id),rec);
  }).then(function(ok){ return !!ok; },function(){ return false; });
}
/* what the AI is told about a script besides its code: {idea, asks}; nothing known is not an error */
function history(id, body){
  if(!id || !refs()) return Promise.resolve({idea:"", asks:[]});
  return readVersions(id).then(function(d){
    var list=d && Array.isArray(d.list) ? trimVersions(d.list) : [], i;
    for(i=0;i<list.length;i++) if(list[i].body===body) break;
    return {idea:d && typeof d.idea==="string" ? d.idea : "", asks:pastOf(list, i<list.length ? i : 0)};
  }).then(null,function(){ return {idea:"", asks:[]}; });
}
function deleteVersions(id){
  if(!id || !refs()) return Promise.resolve(false);
  return M.versions.doc(id).delete().then(function(){ return true; });
}
/* The ask of a script's 改一改 page, kept like the idea draft: typed text survives HOME and a reload. */
function loadAsk(id){
  if(!id || !refs()) return Promise.resolve("");
  return M.asks.doc(id).get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(!d || d.v>1 || typeof d.text!=="string") return "";
    return d.text;
  },function(){ return ""; });
}
function saveAskNow(id, text){
  clearTimeout(M.askTimer); M.askTimer=0;
  if(!id || M.gone[id] || !refs()) return Promise.resolve(false);
  text=String(text==null?"":text);
  if(!text) return clearAsk(id);
  return put(M.asks.doc(id),{v:1, text:text, updated:Date.now()});
}
function saveAskSoon(id, text){
  clearTimeout(M.askTimer);
  M.askTimer=setTimeout(function(){ saveAskNow(id, text); },600);
}
function clearAsk(id){
  clearTimeout(M.askTimer); M.askTimer=0;
  if(!id || !refs()) return Promise.resolve(false);
  return M.asks.doc(id).delete().then(function(){ return true; });
}
/* The only way code is replaced: the old body becomes a version first. If that version does not land
   (a refused write, an unreadable or newer versions doc), the script is not touched at all. newName is
   the name of the revised file; it is applied only after the version has landed, in the same write. */
function replaceBody(s, code, why, newName, before){
  if(!s || !s.id) return Promise.resolve(false);
  code=String(code==null?"":code);
  /* before: the body and name a revise started from, so the version never comes from in-memory state */
  var oldBody=String(before ? before.body : s.body==null ? "" : s.body), oldName=(before ? before.name : s.name)||"";
  return keepVersions(s.id, oldBody, oldName, code, newName||oldName, why).then(function(ok){
    if(!ok) return false;
    s.body=code;
    if(newName) s.name=String(newName).slice(0,40);
    return saveScript(s).then(function(saved){
      if(!saved){ s.body=oldBody; s.name=oldName; return false; }
      M.root={id:s.id, body:code};
      if(!M.stepping) M.redo=null;
      if(M.current===s){ var c=$("script-code"); if(c) c.value=code; M.dirty=false; loadUndo(s); }
      return true;
    },function(){ s.body=oldBody; s.name=oldName; return false; });
  },function(){ return false; });
}

/* ---------- 撤销 / 重做: one step back or on through the versions (decisions.md section 130) ----------
   Not the keyboard's undo: a step is a whole change (a 改一改, a repair, a paste, what was typed since). Nothing is lost by it, so
   it never asks: code typed since the last version becomes a version on the way out. */
/* the version 撤销 would bring back for the code on screen, or null (pure) */
function undoTarget(list, body, root){
  var i, k; list=list||[]; body=String(body==null?"":body);
  for(i=0;i<list.length;i++) if(list[i].body===body) break;
  if(i===list.length){
    for(k=0;k<list.length;k++) if(list[k].body===root) return list[k];
    return list[0]||null;
  }
  if(list[i].from) for(k=0;k<list.length;k++) if(list[k].at===list[i].from && k!==i) return list[k];
  return list[i+1]||null;
}
function versOf(s){ return s && M.vers && M.vers.id===s.id ? M.vers.list : []; }
function rootOf(s){ return s && M.root && M.root.id===s.id ? M.root.body : null; }
function loadUndo(s){
  if(!s) return Promise.resolve();
  return loadVersions(s.id).then(null,function(){ return []; }).then(function(list){
    if(M.current!==s) return;
    M.vers={id:s.id, list:list};
    for(var i=0;i<list.length;i++) if(list[i].body===String(s.body||"")) M.root={id:s.id, body:list[i].body};
    if(M.redo && M.redo.id!==s.id) M.redo=null;
    renderUndo();
    if(!$("v-script-menu").hidden) renderMenu();
  });
}
function canUndo(){ return !!M.current && !generating() && !!undoTarget(versOf(M.current),$("script-code").value,rootOf(M.current)); }
function canRedo(){ return !!M.current && !generating() && !!M.redo && M.redo.id===M.current.id && M.redo.list.length>0; }
function renderUndo(){ var b=$("script-undo"); if(b) b.disabled=!canUndo(); }
function stepTo(s, body, name, said){
  M.stepping=true;
  return replaceBody(s,body,"",name).then(function(ok){
    M.stepping=false;
    if(!ok){ toast(tr("scripts.revise.nover")); sfx("err"); return false; }
    if(M.current===s){ $("script-name").value=s.name||""; setHint(""); renderGen(); }
    toast(said); sfx("ok");
    return true;
  });
}
function undo(){
  var s=M.current;
  if(!s || M.stepping || M.reviseBusy) return Promise.resolve(false);
  if(G.job){ toast(tr("scripts.gen.one")); return Promise.resolve(false); }
  return saveCurrent(true).then(function(ok){
    var list=versOf(s), was=String(s.body||""), v=ok && undoTarget(list,was,rootOf(s)), i, name=s.name;
    if(!v) return false;
    /* a name the player gave stays; one that came with the version goes with it */
    for(i=0;i<list.length;i++) if(list[i].body===was && list[i].name===s.name && v.name) name=v.name;
    var back={body:was, name:s.name};
    return stepTo(s,v.body,name,tr("scripts.undone")).then(function(done){
      if(done){ if(!M.redo || M.redo.id!==s.id) M.redo={id:s.id, list:[]}; M.redo.list.push(back); renderUndo(); if(!$("v-script-menu").hidden) renderMenu(); }
      return done;
    });
  });
}
function redo(){
  var s=M.current;
  if(!canRedo() || M.stepping || M.reviseBusy) return Promise.resolve(false);
  if(G.job){ toast(tr("scripts.gen.one")); return Promise.resolve(false); }
  var next=M.redo.list[M.redo.list.length-1];
  return stepTo(s,next.body,next.name,tr("scripts.redone")).then(function(done){
    if(done && M.redo){ M.redo.list.pop(); if(!$("v-script-menu").hidden) renderMenu(); }
    return done;
  });
}

/* First open: put a working Pomodoro in the library. The flag lives in the scripts settings doc,
   so deleting the example is final; it never comes back on its own. */
function ensureSeed(){
  if(M.seedPromise) return M.seedPromise;
  if(!refs()) return Promise.resolve(false);
  M.seedPromise=M.base.get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(d && d.seeded) return false;
    return listScripts().then(function(list){
      if(list.length) return put(M.base,{v:1,seeded:true});
      var tpl=window.LopdaScriptTemplates && window.LopdaScriptTemplates.pomodoro;
      if(!tpl) return false;
      var now=Date.now();
      return saveScript({v:1,id:scriptId(),name:tr("scripts.pomodoro"),body:tpl,created:now,updated:now}).then(function(ok){
        return ok ? put(M.base,{v:1,seeded:true}) : false;
      });
    });
  }).then(function(){ return true; },function(){ M.seedPromise=null; return false; });
  return M.seedPromise;
}

/* ---------- script data (PAD.save/load), one document per script ---------- */
var TRY="~try";   /* a version run from 版本 to have a look: it gets a copy of the save and keeps nothing */
function loadData(id){
  if(!id) return Promise.resolve({});
  if(id===TRY) return Promise.resolve(M.tryKv||{});
  if(M.cache[id]) return Promise.resolve(M.cache[id]);
  if(!refs()) return Promise.resolve({});
  return M.data.doc(id).get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    if(d && d.v>1) throw {code:"newer"};
    M.cache[id]=(d && d.kv)||{};
    /* a setSchema before the first load is kept until the document has one of its own */
    if(d && typeof d.schema==="number") M.schema[id]=d.schema;
    else if(M.schema[id]==null) M.schema[id]=null;
    if(d && d.bytes!=null) M.sizes[id]=d.bytes;
    return M.cache[id];
  });
}
/* The third argument is the app's data schema (PAD.setSchema). Omitted, the schema already known for
   this script is kept, so the store's debounced saves do not erase it. */
function saveData(id,kv,schema){
  if(!id) return Promise.resolve(false);
  if(id===TRY) return Promise.resolve(true);
  var clean;
  try { clean=own(kv||{}); } catch(e){ return Promise.resolve(false); }
  var json;
  try { json=JSON.stringify(clean); } catch(e){ return Promise.resolve(false); }
  if(json.length>DATA_MAX){ toast(tr("run.toobig")); return Promise.resolve(false); }
  M.cache[id]=clean;
  M.sizes[id]=json.length;
  if(schema!==undefined && typeof schema==="number" && isFinite(schema) && schema>=0) M.schema[id]=Math.floor(schema);
  if(!refs()) return Promise.resolve(false);
  var rec={v:1, kv:clean, updated:Date.now(), bytes:json.length};
  if(M.schema[id]!=null) rec.schema=M.schema[id];
  return put(M.data.doc(id),rec);
}
function deleteData(id){
  delete M.cache[id]; delete M.sizes[id]; delete M.schema[id]; delete S.kv[PREFIX+id];
  if(!refs()) return Promise.resolve();
  return M.data.doc(id).delete();
}
function dataInfo(id){
  if(!id || id===TRY || !refs()) return Promise.resolve(null);
  return M.data.doc(id).get().then(function(sn){
    if(!sn.exists) return M.schema[id]!=null ? {schema:M.schema[id], version:null, updated:0, bytes:0} : null;
    var d=own(sn.data())||{};
    if(d.v>1) throw {code:"newer"};
    if(!Object.keys(d.kv||{}).length && typeof d.schema!=="number") return null;   /* an empty document is no save (store.js saveInfo) */
    return {schema:typeof d.schema==="number"?d.schema:null, version:null, updated:d.updated||0, bytes:d.bytes!=null?d.bytes:0};
  });
}
function setDataSchema(id,n){
  if(id===TRY) return Promise.resolve(true);
  if(!id || typeof n!=="number" || !isFinite(n) || n<0) return Promise.resolve(false);
  M.schema[id]=Math.floor(n);
  if(M.cache[id]) return saveData(id,M.cache[id],M.schema[id]);
  if(!refs()) return Promise.resolve(false);
  return M.data.doc(id).get().then(function(sn){
    if(!sn.exists) return true;
    var d=own(sn.data())||{};
    if(d.v>1) throw {code:"newer"};
    d.schema=M.schema[id]; d.updated=Date.now();
    return put(M.data.doc(id),d);
  });
}

/* Metadata for other built-ins (the Terminal, M3). listScripts() works before the Scripts app
   has ever been opened; the body never leaves this function. */
function listScriptInfo(){
  return listScripts().then(function(list){
    return (list || []).map(function(s){
      return {id:s.id, name:s.name==null ? "" : String(s.name), updated:s.updated||0,
        bodyLength:String(s.body==null ? "" : s.body).length};
    });
  });
}

LP.scripts={
  loadData:loadData,
  saveData:saveData,
  flush:saveData,
  deleteData:deleteData,
  info:dataInfo,
  setSchema:setDataSchema,
  /* a running script's error (store.js): kept, and whether 让 AI 修 on the error box can do something about it */
  runError:runError, canFix:canFix, fix:fixNow, fixLabel:function(){ return tr(aiOn() ? "scripts.fix.go" : "scripts.fix.copy"); },
  list:listScriptInfo,
  size:function(id){ return M.sizes[id]||0; },
  /* for Settings' list of allowed programs (issue #409): a script's name, or null; whether it still exists, or null
     before the library has been read */
  nameOf:function(id){ for(var k=0;k<M.list.length;k++) if(M.list[k].id===id) return M.list[k].name||null; return null; },
  exists:function(id){ if(M.gone[id] || id===TRY) return false; if(!M.listed) return null; return M.list.some(function(x){ return x.id===id; }); }
};

/* ---------- library ---------- */
function el(tag, cls, text){ var e=document.createElement(tag); if(cls) e.className=cls; if(tag==="button") e.type="button"; if(text!=null) e.textContent=text; return e; }
/* one script: ▶ runs it and ◂ comes back here, the middle opens it, … turns out what else can be done with it */
function libraryRow(s, size){
  var li=el("li"), row=el("div","lib-row"), name=s.name||tr("app.unnamed");
  var play=el("button","lib-play"), open=el("button","lib-open"), more=el("button","lib-more"), out=M.open===s.id;
  play.setAttribute("aria-label",tr("scripts.lib.run",{name:name})); play.appendChild(K.icon("play"));
  play.onclick=function(){ runFromLibrary(s.id); };
  open.appendChild(el("span","t",name)); open.appendChild(el("span","d",when(s.updated)+" · "+dataLabel(size)));
  open.onclick=function(){ openScript(s.id); };
  more.setAttribute("aria-label",tr("scripts.lib.more",{name:name})); more.setAttribute("aria-expanded",out ? "true" : "false"); more.appendChild(el("i"));
  more.onclick=function(){ M.open=out ? null : s.id; M.rename=false; sfx("tap"); renderLibrary(); };
  row.appendChild(play); row.appendChild(open); row.appendChild(more); li.appendChild(row);
  if(out) li.appendChild(M.rename ? renameStrip(s) : libraryActs(s,size));
  return li;
}
/* is the AI writing this one right now? Then it is left alone */
function busyWith(id){ if(G.job && G.s && G.s.id===id){ toast(tr("scripts.gen.one")); return true; } return false; }
function libraryActs(s, size){
  var acts=el("div","lib-acts");
  function key(label, off, act){ var b=el("button","",label); b.disabled=off; if(act) b.onclick=act; acts.appendChild(b); return b; }
  key(tr("scripts.rename"),false,function(){ if(busyWith(s.id)) return; M.rename=true; renderLibrary(); });
  key(tr("scripts.lib.copy"),!s.body,function(){ if(busyWith(s.id)) return; duplicate(s).then(function(c){ if(c){ M.open=null; renderLibrary(); } }); });
  key(tr("scripts.export"),!s.body,function(){ if(!busyWith(s.id)) exportScript(s.name,s.body); });
  K.twice(key(tr("scripts.clear"),!size),tr("scripts.sure"),function(){ clearSave(s.id).then(renderLibrary); });
  K.twice(key(tr("scripts.delete"),false),tr("scripts.sure"),function(){ removeScript(s.id).then(renderLibrary); });
  return acts;
}
function renameStrip(s){
  var strip=el("div","lib-acts"), box=el("input"), ok=el("button","lib-ok",tr("scripts.ok"));
  box.type="text"; box.maxLength=40; box.value=s.name||""; box.setAttribute("aria-label",tr("scripts.name"));
  function done(){
    var name=LP.noEmoji(box.value).slice(0,40).trim();
    M.rename=false; M.open=null;
    if(!name || name===s.name || busyWith(s.id)){ renderLibrary(); return; }
    loadScript(s.id).then(function(d){
      if(!d) return false;
      d.name=name; d.keepTime=true;
      return saveScript(d);
    }).then(function(ok){ if(!ok){ toast(tr("common.savefail",{code:tr("common.unknown")})); sfx("err"); } renderLibrary(); });
  }
  ok.onclick=done;
  box.addEventListener("keydown",function(e){ if(e.key==="Enter"){ e.preventDefault(); done(); } });
  strip.appendChild(box); strip.appendChild(ok);
  setTimeout(function(){ if(strip.parentNode){ box.focus(); box.select(); } },0);
  return strip;
}
/* a second script with the same code; its save and its versions start empty */
function duplicate(s){
  var c={id:scriptId(), name:(s.name||tr("app.unnamed")).slice(0,34)+tr("scripts.copyof"), body:String(s.body||"")};
  return saveScript(c).then(function(ok){
    if(!ok){ toast(tr("common.savefail",{code:tr("common.unknown")})); sfx("err"); return null; }
    toast(tr("scripts.copydone",{name:c.name})); sfx("ok");
    return c;
  });
}
function clearSave(id){
  return deleteData(id).then(function(){ toast(tr("scripts.cleared")); sfx("ok"); },function(){ toast(tr("scripts.clearfail")); sfx("err"); });
}
function removeScript(id){
  return deleteScript(id).then(function(){
    if(M.current && M.current.id===id){ M.current=null; M.dirty=false; }
    if(M.open===id) M.open=null;
    toast(tr("scripts.deleted")); sfx("ok");
    return true;
  },function(){ toast(tr("common.savefail",{code:tr("common.unknown")})); sfx("err"); return false; });
}
function renderLibrary(){
  var seq=++M.seq;
  var ul=$("scripts-list"); if(!ul) return;
  var empty=$("scripts-empty");
  if(!refs()){
    ul.textContent="";
    empty.hidden=false; empty.textContent=tr("scripts.nodb");
    return;
  }
  listScripts().then(function(list){
    return loadSizes().then(function(sizes){ return {list:list, sizes:sizes}; });
  }).then(function(r){
    if(seq!==M.seq) return;
    ul.textContent="";
    r.list.forEach(function(s){ ul.appendChild(libraryRow(s,r.sizes[s.id]||0)); });
    empty.hidden=r.list.length>0;
    if(!r.list.length) empty.textContent=tr(aiOn() ? "scripts.empty.ai" : "scripts.empty");
    var total=0; r.list.forEach(function(s){ total+=String(s.body||"").length+(r.sizes[s.id]||0); });
    $("scripts-count").textContent=r.list.length ? tr("scripts.count",{n:r.list.length, size:sizeBytes(total)}) : "";
  }).catch(function(){ if(seq===M.seq) toast(tr("common.readfail",{msg:tr("common.unknown")})); });
}

function newScript(focus){
  var now=Date.now();
  /* fresh: never stored yet. Left with no code and its default name, it is not kept (#411) */
  var s={v:1,id:scriptId(),name:tr("scripts.untitled",{n:M.list.length+1}),body:"",created:now,updated:now,fresh:true};
  M.current=s; M.dirty=false;
  show("script-edit");
  if(focus) setTimeout(function(){ var c=$("script-code"); if(c){ c.focus(); c.setSelectionRange(c.value.length,c.value.length); } },80);
  return s;
}
function openScript(id){
  /* a script being generated or revised is opened as the job's own object: the editor shows the answer arriving
     (read-only while it writes), the revise save guard still holds, and there is never a second copy that could be
     saved over the finished answer (issue #405) */
  if(G.job && G.s && G.s.id===id){ M.current=G.s; M.dirty=false; show("script-edit"); return; }
  loadScript(id).then(function(s){
    if(!s){ toast(tr("common.readfail",{msg:tr("common.unknown")})); return; }
    M.current=s; M.dirty=false;
    show("script-edit");
  });
}

function renderEditor(){
  if(!M.current){ show("scripts"); return; }
  /* during a revise the textarea shows the incoming answer, never the stored code */
  $("script-name").value=M.current.name||"";
  $("script-code").value=revising(M.current) ? (G.text||"") : (M.current.body||"");
  renderGen();
  if(generating()){ genHint(); return; }
  var id=M.current.id;
  setHint("");
  readPast(M.current); loadUndo(M.current);
  loadData(id).then(function(){
    if(M.current && M.current.id===id) renderSub();
  },function(){ setHint(tr("scripts.newer")); });
  /* written while nobody was looking: its trial is now */
  var u=M.untried;
  if(u && u.id===id && !G.job && canTry()){
    if(u.body===M.current.body) tryOut(M.current,u.sp,u.msg); else M.untried=null;
  }
}

/* a script made with 新建 and left as it came: no code, the default name or none. Leaving it keeps nothing, so a
   look at the editor or a stray tap does not leave an empty row in the library (#411) */
function blankNew(s){
  if(!s || !s.fresh || generating()) return false;
  var code=$("script-code").value, name=($("script-name").value||"").trim();
  return !String(code||"").trim() && (!name || /^(程序|Script) \d+$/.test(name));
}
function flushSource(){
  if(!M.current || !M.dirty) return Promise.resolve(true);
  if(blankNew(M.current)){ clearTimeout(M.saveTimer); M.dirty=false; return Promise.resolve(true); }
  /* the ◂ back button and leaving the editor go through here: a revise must not move the stored code */
  if(revising(M.current)) return Promise.resolve(true);
  clearTimeout(M.saveTimer);
  return saveCurrent(true);
}
function saveCurrent(quiet){
  if(!M.current) return Promise.resolve(false);
  var s=M.current;
  /* While a revise of this script streams, the textarea holds the incoming answer: skip every write,
     so the timer, ◂ back, leaving the editor and 运行 all leave the document alone. */
  if(revising(s)) return Promise.resolve(true);
  var name=$("script-name").value;
  if(name!=null) s.name=LP.noEmoji(name).slice(0,40).trim();
  s.body=$("script-code").value;
  if(s.body.length>CODE_MAX){ toast(tr("scripts.toobig")); return Promise.resolve(false); }
  if(!s.name || /^(程序|Script) \d+$/.test(s.name)){
    var derived=deriveName(s.body,"");
    if(derived) s.name=derived;
  }
  if(!s.name) s.name=tr("scripts.untitled",{n:M.list.length+1});
  var nameEl=$("script-name"); if(nameEl) nameEl.value=s.name;
  return saveScript(s).then(function(ok){
    if(ok){ M.dirty=false; if(!quiet) toast(tr("scripts.saved")); }
    return ok;
  });
}
function scheduleSave(){
  if(revising(M.current)) return;
  M.dirty=true;
  clearTimeout(M.saveTimer);
  M.saveTimer=setTimeout(function(){ if(M.current) saveCurrent(true); },700);
}

/* ---------- paste, clipboard, prompt ---------- */
function execCopy(text){
  return new Promise(function(resolve,reject){
    var ta=document.createElement("textarea");
    ta.value=text; ta.setAttribute("readonly","readonly");
    ta.style.position="fixed"; ta.style.left="-999px"; ta.style.top="0";
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0,ta.value.length);
    var ok=false;
    try{ ok=document.execCommand("copy"); }catch(e){}
    document.body.removeChild(ta);
    if(ok) resolve(); else reject(new Error("copy"));
  });
}
function copyText(text){
  if(navigator.clipboard && navigator.clipboard.writeText){
    return navigator.clipboard.writeText(text).catch(function(){ return execCopy(text); });
  }
  return execCopy(text);
}
function readClipboard(){
  if(navigator.clipboard && navigator.clipboard.readText) return navigator.clipboard.readText();
  return Promise.reject(new Error("clipboard"));
}
function promptIdea(){
  return (M.idea||"").trim() || tr("scripts.idea.default");
}
/* The chin pad is opt-in for local scripts: showing it costs about 120 px of height, and a
   touch-only game (fruit ninja) does not need it. It appears only when the code reads the pad.
   PAD.on("tilt"/"shake"/"sound") is not a button, so it leaves the pad hidden. */
/* whether a script uses the buttons, so its run shows the chin pad. Loose on purpose: PAD may be aliased (var K=PAD),
   read with brackets or destructured, so any isDown or BUTTONS, or a "press" / "release" string, counts. A pad shown
   for nothing costs a little room; a game with no pad cannot be played at all (issue #410) */
var PAD_USE=/\b(?:isDown|BUTTONS)\b|['"`](?:press|release)['"`]/;
function usesPad(code){ return PAD_USE.test(String(code||"")); }
/* the idea page's key with no AI line */
function copyPrompt(){
  if(M.ideaTouched || M.idea) saveIdeaSoon();
  var text=tr("scripts.prompt",{idea:promptIdea()});
  copyText(text).then(function(){
    var box=$("scripts-prompt-box"); if(box) box.hidden=true;
    setStatus(tr("scripts.copied")); sfx("ok");
    if($("v-script-idea").hidden) toast(tr("scripts.copied"));
  },function(){
    var box=$("scripts-prompt-box");
    if(box){
      if($("v-script-idea").hidden) show("script-idea");
      box.value=text; box.hidden=false; box.focus(); box.select();
    }
    setStatus(tr("scripts.copyfail")); sfx("err");
  });
}
function cleanCode(raw){
  var s=String(raw||"").replace(/\r\n/g,"\n").replace(/\r/g,"\n").trim();
  /* an AI reply often has prose and more than one fence: take the block that
     starts a document, otherwise the longest one */
  var re=/```(?:html|htm|javascript|js)?\s*\n?([\s\S]*?)```/gi, m, best="";
  while((m=re.exec(s))){
    var b=m[1].trim();
    if(/<!doctype\s+html|<html[\s>]/i.test(b)){ best=b; break; }
    if(b.length>best.length) best=b;
  }
  if(best) s=best;
  s=s.replace(/^```[a-z]*\s*/i,"").replace(/```\s*$/i,"").trim();
  var doc=/<!doctype\s+html|<html[\s>]/i.exec(s);
  if(doc && doc.index>0) s=s.slice(doc.index);
  else {
    var start=/<(?:head|body|div|main|section|canvas|style|script|svg)\b/i.exec(s);
    if(start && start.index>0 && !/^\s*[<!(]/.test(s)) s=s.slice(start.index);
  }
  var end=s.toLowerCase().lastIndexOf("</html>");
  if(end>=0) s=s.slice(0,end+7);
  return s.trim();
}
function isHtml(s){
  return /<(?:!doctype|html|head|body|div|main|section|canvas|style|script|svg|button|input|p|h1|h2|ul|li|table)\b/i.test(s);
}
function jsShell(s){
  var safe=s.replace(/<\/script/gi,"<\\/script");
  return '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#a3ad7e}canvas{display:block;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}</style></head><body><canvas id="lp" width="160" height="144"></canvas><script>'+safe+'<\/script></body></html>';
}
function toHtml(code){
  code=cleanCode(code);
  if(!code) return "";
  return isHtml(code) ? code : jsShell(code);
}
function deriveName(code,fallback){
  var m=/<title[^>]*>([^<]{1,40})<\/title>/i.exec(code);
  if(m) return LP.noEmoji(m[1]).trim().slice(0,40);
  m=/^\s*<!--\s*name:\s*(.{1,40}?)\s*-->/i.exec(code);
  if(m) return LP.noEmoji(m[1]).trim().slice(0,40);
  m=/^\s*\/\/\s*name:\s*(.{1,40})$/im.exec(code);
  if(m) return LP.noEmoji(m[1]).trim().slice(0,40);
  return fallback;
}
/* ---------- 改一改: the prompt and the checks (pure) ----------
   The rules are the 生成 prompt's own words, cut before its 「我想做的是」 line, so 生成 and 改一改
   never drift apart and scripts.prompt stays exactly as it is. The code goes in by concatenation: tr()
   fills every {word} it finds, and a program is full of braces. */
var IDEA_MARK="\u0001IDEA\u0001", CODE_MARK="\u0001CODE\u0001";
function revisePrompt(code, ask, past){
  var full=tr("scripts.prompt",{idea:IDEA_MARK});
  var at=full.indexOf(IDEA_MARK);
  var rules=at<0 ? full : full.slice(0,full.lastIndexOf("\n",at)+1);
  rules=rules.replace(/\s+$/,"");
  var text=tr("scripts.revise",{ask:ask==null?"":String(ask), code:CODE_MARK});
  text=text.replace(CODE_MARK,function(){ return code==null?"":String(code); });
  return rules+"\n\n"+(past ? past+"\n\n" : "")+text;
}
/* the script's past in words: the idea it began with, the asks since, and what went wrong when it last ran */
function pastText(h, trouble){
  var out=[];
  if(h.idea) out.push(tr("scripts.past.idea",{idea:h.idea.slice(0,1500)}));
  if(h.asks.length) out.push(tr("scripts.past.asks",{list:h.asks.map(function(a,i){ return (i+1)+". "+a; }).join("\n")}));
  if(trouble) out.push(tr("scripts.past.trouble",{list:trouble}));
  return out.join("\n\n");
}
/* cleanCode (above) first; then the four ways an answer is not the whole revised file */
function checkRevision(oldBody, raw){
  var old=String(oldBody==null?"":oldBody).trim();
  var code=cleanCode(raw);
  if(!code) return {ok:false, why:"empty"};
  if(/<\/html\s*>/i.test(old) && !/<\/html\s*>/i.test(code)) return {ok:false, why:"cut"};
  if(code.length<old.length*0.4) return {ok:false, why:"partial"};
  if(/其余(部分)?(代码)?(不变|同上|省略)|此处省略|rest (of the code )?(is )?unchanged|\.\.\.\s*existing code|\/\/\s*\.\.\.\s*$/im.test(code)) return {ok:false, why:"partial"};
  if(code===old) return {ok:false, why:"same"};
  return {ok:true, code:code};
}

function pasteNew(){
  readClipboard().then(function(text){
    var code=cleanCode(text);
    if(!code) throw new Error("empty");
    var s=newScript(false);
    s.body=code;
    s.name=deriveName(code,s.name);
    M.current=s; M.dirty=true;
    renderEditor();
    saveCurrent(true);
    show("script-edit");
    setStatus("");
    toast(tr("scripts.pasted"));
  },function(){
    newScript(true);
    toast(tr("scripts.pastefail"));
  }).catch(function(){
    newScript(true);
    toast(tr("scripts.pastefail"));
  });
}
/* paste into the editor: an empty editor takes the code as it always did (the old body is empty, nothing to
   keep); over existing code the old body becomes a version first, through replaceBody */
function pasteEditor(){
  if(!M.current) newScript(true);
  var s=M.current;
  readClipboard().then(function(text){
    var code=cleanCode(text);
    if(!code) throw new Error("empty");
    /* while this script is being revised the editor may be blank (the model is still thinking): never paste into it */
    if(revising(s)){ toast(tr("scripts.gen.one")); return; }
    if(String($("script-code").value||"").trim()){ editPaste(s, code); return; }
    $("script-code").value=code;
    s.body=code;
    if(!$("script-name").value || /^程序 |^Script /.test($("script-name").value)){
      s.name=deriveName(code,s.name);
      $("script-name").value=s.name;
    }
    renderGen();
    scheduleSave();
    toast(tr("scripts.pasted"));
  },function(){
    $("script-code").focus();
    toast(tr("scripts.pastefail"));
  }).catch(function(){
    $("script-code").focus();
    toast(tr("scripts.pastefail"));
  });
}
function editPaste(s, code){
  if(G.job){ toast(tr("scripts.gen.one")); return; }
  saveCurrent(true).then(function(ok){
    if(!ok) return;
    var name=$("script-name").value;
    var newName=(!name || /^程序 |^Script /.test(name)) ? deriveName(code,s.name) : "";
    return replaceBody(s, code, "paste", newName).then(function(done){
      if(!done){ toast(tr("scripts.revise.nover")); sfx("err"); return; }
      if(M.current===s){ $("script-code").value=code; $("script-name").value=s.name; M.dirty=false; }
      toast(tr("scripts.pasted")); sfx("ok");
    });
  });
}
/* the editor row's left key: 停止 while the AI writes, 改一改 with code, 粘贴代码 when the editor is empty */
function editorAction(){
  if(!M.current || revising(M.current)) return;
  if(hasCode()) openMenu("ai"); else pasteEditor();
}

/* ---------- generate: the idea sent down the AI line, the code streamed into a new script (decisions.md section 34) ----------
   One at a time. The answer goes into the editor as it arrives, read-only, with 粘贴 turned into 停止; the script is saved
   as it comes in, a copy every few seconds, and once the whole answer is in, even if the user has left the editor meanwhile.
   A stop or a failure keeps what came in, and 接着写 has the AI go on from there.
   A program often takes minutes, most of it the model thinking, so the hint line never sits still: a clock that counts
   every second, what the line is doing (dialling, connected, thinking, writing), a mark that flips on every signal
   that really arrives, and how long it has been quiet. The clock shows the screen is alive; the mark and the quiet
   count show whether the line is (ai.js hangs up after a minute of nothing). Leaving the page drops the line on iPhone,
   so the hint asks the user to stay, and a failure after leaving says so. */
var G={job:null, s:null, t0:0, last:0, sig:null, mark:false, tick:0, left:false, mode:"gen", text:"", old:null, ask:"", note:"", kept:0};
var KEEP_MS=8000;   /* how often the half that has arrived is saved: iOS may throw the page away with the line */
function aiOn(){ return !!(LP.ai && LP.ai.on("scripts")); }
function generating(){ return !!G.job && !!M.current && M.current===G.s; }
/* A revise of s is streaming: the editor shows the answer, and nothing may read it into s or write it out. */
function revising(s){ return !!(G.job && G.mode==="revise" && s && G.s===s); }
function hasCode(){ var c=$("script-code"); return !!(c && String(c.value||"").trim()); }
function renderGen(){
  var on=generating();
  $("script-code").readOnly=on;
  $("script-run").disabled=on; $("script-menu").disabled=on;
  $("script-undo").disabled=!canUndo();
  /* the row's left key: stop while the AI writes, 改一改 with code in the editor, 粘贴代码 when it is empty */
  $("script-paste").textContent=tr(on ? "scripts.gen.stop" : hasCode() ? "scripts.revise.button" : "scripts.paste");
  $("script-code").placeholder=tr(on ? "scripts.gen.ph" : "scripts.code");
  renderTrouble(); renderSub();
}
function clock(ms){ var t=Math.floor(Math.max(0,ms)/1000); return Math.floor(t/60)+":"+LP.pad2(t%60); }
function genHint(){
  if(!generating() || $("v-script-edit").hidden) return;
  var now=Date.now(), q=G.sig, t=clock(now-G.t0), quiet=Math.floor((now-G.last)/1000);
  var line=!q ? tr("scripts.gen.dial",{t:t})
    : q.phase==="write" ? tr("scripts.gen.busy",{n:q.text, t:t})
    : q.phase==="think" ? tr("scripts.gen.think",{n:q.think, t:t})
    : tr("scripts.gen.wait",{t:t});
  if(q && quiet>=10) line+=" · "+tr("scripts.gen.quiet",{s:quiet});
  setHint((G.mark ? "▮ " : "▯ ")+line+"\n"+(G.note || tr("scripts.gen.stay")));
}
/* what a job has cost so far. The player pays for every call, so a job makes one, and at most two more by itself: the rest
   of an answer that was cut off (more), and one repair after a trial that found the program unusable (fixes) */
function newSpent(fixes){ return {calls:0, "in":0, out:0, more:0, fixes:fixes||0}; }
function spentText(sp){
  var n=sp["in"]+sp.out;
  return n ? "\n"+tr("scripts.spent",{c:sp.calls, n:String(n).replace(/\B(?=(\d{3})+$)/g,",")}) : "";
}
/* One answer from the AI, whole: messages go out, show(all) hears the text as it grows. An answer that stops in the middle of
   the file is asked for its rest, once. base: a half that is already here; only its rest is asked for. */
function converse(o){
  var T=window.LopdaTrial, sp=o.spent, cur=null, stopped=false;
  function ask(messages, base){
    var use=null;
    function count(){ if(use){ sp["in"]+=use["in"]; sp.out+=use.out; use=null; } }
    sp.calls++; if(G.s) M.spent[G.s.id]=sp;
    cur=LP.ai.ask({use:"scripts", messages:messages,
      onUsage:function(u){ use=u; },
      onSignal:function(q){ G.sig=q; G.last=Date.now(); G.mark=!G.mark; genHint(); },
      onText:function(piece,all){ o.show(base ? T.stitch(base,all) : all); }});
    return cur.then(function(all){ count(); return base ? T.stitch(base,all) : all; },function(e){ count(); throw e; });
  }
  function rest(half){ sp.more=1; return ask(o.messages.concat([{role:"assistant", content:half},{role:"user", content:tr("scripts.more")}]),half); }
  var p=(o.base ? rest(o.base) : ask(o.messages,"")).then(function(all){
    if(stopped || sp.more || !T || !T.isCut(all)) return all;
    G.sig=null; G.last=Date.now(); G.note=tr("scripts.gen.more"); genHint();
    return rest(all).then(null,function(e){ if(stopped) throw e; return all; });
  });
  p.stop=function(){ stopped=true; if(cur) cur.stop(); };
  return p;
}
/* o: {s, base, idea} goes on with a half that is already in the library; nothing: a new script from the idea page */
function generate(o){
  if(G.job){ toast(tr("scripts.gen.one")); M.current=G.s; show("script-edit"); return; }
  if(!o && (M.ideaTouched || M.idea)) saveIdeaNow();
  var s=o ? o.s : newScript(false), idea=o ? o.idea : promptIdea(), sp=newSpent();
  G.s=s; G.mode="gen"; G.t0=G.last=G.kept=Date.now(); G.sig=null; G.left=false; G.note="";
  G.job=converse({spent:sp, base:o ? o.base : "", messages:[{role:"user", content:tr("scripts.prompt",{idea:idea})}],
    show:function(all){
      s.body=all;
      /* a copy every few seconds, so a page that iOS throws away leaves the half behind */
      if(Date.now()-G.kept>KEEP_MS && all.length>400 && !M.gone[s.id]){
        G.kept=Date.now(); s.name=deriveName(all,s.name);
        saveScript(s); keepIdea(s.id,idea);
      }
      if(M.current!==s || $("v-script-edit").hidden) return;
      var c=$("script-code"); c.value=all; c.scrollTop=c.scrollHeight;
    }});
  renderGen(); genHint(); sfx("tap");
  G.tick=setInterval(genHint,1000);
  LP.keepAwake(true);   /* a phone that sleeps drops the line */
  function end(){
    clearInterval(G.tick);
    G.job=null; G.s=null; G.note="";
    if(!$("v-script-edit").hidden){ renderGen(); LP.keepAwake(false); }
  }
  G.job.then(function(all){
    if(M.gone[s.id]){ end(); return; }
    var code=cleanCode(all), cut=!!window.LopdaTrial && LopdaTrial.isCut(code);
    if(!code) throw {code:"empty"};
    if(cut) code+=/\s*$/.exec(all)[0];   /* cleanCode trims; the rest is joined onto the very last character, a space too */
    s.body=code; s.name=deriveName(code,s.name);
    return saveScript(s).then(function(){ return keepIdea(s.id,idea,cut ? "" : code,s.name); }).then(function(){
      var here=M.current===s && !$("v-script-edit").hidden, msg=tr(cut ? "scripts.gen.cut" : "scripts.gen.done",{t:clock(Date.now()-G.t0)});
      if(here){ $("script-code").value=code; $("script-name").value=s.name; M.dirty=false; }
      end();
      /* half a program is not worth a trial: the strip over the keys offers 接着写 */
      if(cut){ if(here) setHint(msg+spentText(sp)); else toast(msg); sfx("err"); return; }
      finished(s,sp,msg,here);
    });
  }).catch(function(e){
    if(M.gone[s.id]){ end(); return; }
    var code=e && e.code, why=tr("scripts.gen.fail",{why:G.left && code!=="stopped" ? tr("scripts.gen.left") : LP.ai.err(e,"scripts")}),
      here=M.current===s && !$("v-script-edit").hidden;
    end();
    /* what came in is kept like any edit (decisions.md section 34): leaving the editor saves it, by ◂ or by HOME alike;
       if the editor was already left while it wrote, that leave is now, so it is saved at once (issue #406) */
    if(String(s.body||"").trim()){
      keepIdea(s.id,idea);
      if(here) M.dirty=true;
      else { s.name=deriveName(s.body,s.name); saveScript(s); }
    }
    if(here) setHint(why); else toast(why);
    sfx("err");
  });
}
/* iOS suspends a hidden page, and the request with it */
document.addEventListener("visibilitychange",function(){ if(document.hidden){ if(G.job) G.left=true; if(TR.stop) TR.stop(null); } });

/* ---------- one question before a guess (decisions.md section 128) ----------
   「做个游戏」 leaves everything to chance, and a guess costs minutes and thousands of tokens. So an idea of a few words is
   first sent alone, a short call: the AI says it is clear, or asks the one thing that matters with answers to tap. No answer in
   time, or none in form, and the program is written as before. Each text is asked about once. */
var ASK_MS=15000;
function closeQuestion(){ var el=$("idea-q"); if(el) el.hidden=true; }
function startIdea(){
  var T=window.LopdaTrial, idea=promptIdea();
  if(G.job || !T || !T.vague(idea) || M.askedFor===idea){ generate(); return; }
  if(M.asking) return;
  M.asking=true; M.askedFor=idea; saveIdeaNow();
  setStatus(tr("scripts.q.wait")); $("idea-copy").disabled=true; sfx("tap");
  var job=LP.ai.ask({use:"scripts", quick:true, json:true, max:400, messages:[{role:"user", content:tr("scripts.q.prompt",{idea:idea})}]}), timer=0;
  function next(q){
    if(!M.asking) return;
    M.asking=false; clearTimeout(timer);
    setStatus(""); updateIdeaButtons();
    if($("v-script-idea").hidden) return;   /* left meanwhile: nothing was started */
    if(q) showQuestion(q); else generate();
  }
  timer=setTimeout(function(){ if(job.stop) job.stop(); next(null); },ASK_MS);
  job.then(function(all){ next(T.question(all)); },function(){ next(null); });
}
function showQuestion(q){
  var list=$("idea-q-list");
  $("idea-q-msg").textContent=LP.noEmoji(q.q);
  list.textContent="";
  q.a.forEach(function(a){
    var b=document.createElement("button"); b.type="button"; b.className="btn ghost"; b.textContent=LP.noEmoji(a);
    /* the answer joins the idea, where the player can see and change it */
    b.onclick=function(){
      M.idea=promptIdea()+"\n"+LP.noEmoji(q.q)+" "+LP.noEmoji(a); M.ideaTouched=true; M.askedFor=M.idea.trim();
      $("scripts-idea").value=M.idea; closeQuestion(); generate();
    };
    list.appendChild(b);
  });
  $("idea-q").hidden=false;
}

/* ---------- 试跑: a finished program runs once before it is handed over (decisions.md section 128) ----------
   For about three seconds over the editor, at the size of a real run, in the same sandbox: runtime/scripttrial.js looks and
   taps, PAD answers from a copy of the save, so nothing is written, asked, opened or heard. A program that cannot be used like
   this goes back to the AI once with what was seen; anything else is said on the strip over the keys, one tap from 让 AI 修.
   The code is saved before its trial, so a program that hangs the page is still there afterwards. */
var TR={stop:null}, PAD_PX=114, TRIAL_MS=9000;
function canTry(){ return !!(window.LopdaTrial && window.lopdaWrapApp && document.createElement && $("script-trial-box") && $("script-trial-box").clientWidth!==undefined); }
function lines(s){ return String(s).split("\n").length; }
function wrapOpts(){ return {lang:LP.I18N && LP.I18N.lang, music:true, ambience:true, sensors:true, notes:true, say:true, camera:true, dict:true, link:true, ai:true, roster:[]}; }
/* an error as it arrived -> {msg, src: the line of the program it points at, stack} */
function errorOf(html, d, shift){
  return {msg:String(d.msg||"").replace(/ @\d+:\d+$/,"").replace(/^Uncaught /,"").slice(0,240), src:LopdaTrial.lineOf(html,d,shift), stack:String(d.stack||"").slice(0,400)};
}
/* -> {errors, top, look, blocked}, {skip:true} when the player skipped it, null when the editor was left */
function attempt(s, html, save, top){
  return new Promise(function(resolve){
    var T=window.LopdaTrial, box=$("script-trial-box"), view=$("script-trial"), f=document.createElement("iframe");
    var kv=JSON.parse(JSON.stringify(save||{})), seen={errors:[], top:[], look:null, blocked:[]}, timer=0, pad=usesPad(s.body);
    var doc=T.page(html,window.lopdaWrapApp,wrapOpts(),top), shift=lines(doc)-lines(html);
    function end(v){
      if(!TR.stop) return;
      TR.stop=null; clearTimeout(timer); window.removeEventListener("message",hear);
      view.hidden=true; if(f.parentNode) f.parentNode.removeChild(f);
      resolve(v);
    }
    function keys(){
      ["start","a","right","a","b"].forEach(function(b,i){
        [true,false].forEach(function(down){
          setTimeout(function(){ if(TR.stop && f.contentWindow) f.contentWindow.postMessage({pad:1, op:"button", b:b, down:down},"*"); },200+i*220+(down ? 0 : 90));
        });
      });
    }
    function hear(e){
      var d=e.data, a;
      if(!f.contentWindow || e.source!==f.contentWindow || !d) return;
      if(d.trial){
        if(d.op==="look" && !seen.look){ seen.look=d.look; seen.blocked=d.blocked||[]; clearTimeout(timer); timer=setTimeout(function(){ end(seen); },3000); if(pad) keys(); }
        else if(d.op==="top") seen.top.push(errorOf(html,d,shift));
        else if(d.op==="done"){ seen.blocked=d.blocked||seen.blocked; end(seen); }
      } else if(d.pad){
        if(d.op==="error"){ if(seen.errors.length<20) seen.errors.push(errorOf(html,d,shift)); return; }
        a=T.answer(d,kv); if(a){ a.pad=1; f.contentWindow.postMessage(a,"*"); }
      }
    }
    TR.stop=end;
    view.hidden=false;
    f.setAttribute("sandbox","allow-scripts"); f.setAttribute("tabindex","-1"); f.title=tr("scripts.try.title");
    f.style.height=(pad ? Math.max(320,box.clientHeight-PAD_PX) : box.clientHeight)+"px";
    f.srcdoc=doc;
    window.addEventListener("message",hear);
    timer=setTimeout(function(){ end(seen); },TRIAL_MS);
    box.appendChild(f);
  });
}
function trial(s){
  var T=window.LopdaTrial, html=toHtml(s.body);
  return loadData(s.id).then(null,function(){ return {}; }).then(function(save){
    return attempt(s,html,save,false).then(function(seen){
      if(!seen || seen.skip || !seen.errors.length || !seen.errors.every(function(e){ return T.MASKED.test(e.msg); })) return seen;
      /* Safari hides what a page's own script threw: ask the parser, then run it once more with the throw caught */
      var said=T.syntax(html);
      if(said){ seen.errors=[{msg:said, src:"", stack:""}]; return seen; }
      return attempt(s,html,save,true).then(function(again){
        if(again && again.top.length) seen.errors=again.top.slice(0,1);
        return again && !again.skip ? seen : again;
      });
    });
  });
}
/* new code is in the script: try it, now or when the editor is next opened */
function finished(s, sp, msg, here){
  sfx("ok");
  if(here) setHint(msg+spentText(sp)); else toast(msg);
  if(!canTry()) return;
  if(!here || document.hidden){ M.untried={id:s.id, body:s.body, sp:sp, msg:msg}; return; }
  tryOut(s,sp,msg);
}
function tryOut(s, sp, msg){
  var body=s.body;
  M.untried=null;
  trial(s).then(function(seen){
    if(M.gone[s.id]) return;
    if(!seen){ M.untried={id:s.id, body:body, sp:sp, msg:msg}; return; }
    if(seen.skip || M.current!==s || s.body!==body || $("v-script-edit").hidden) return;
    var list=LopdaTrial.judge(seen), bad=list.some(function(p){ return p.auto; });
    delete M.fine[s.id];
    if(list.length) M.trouble[s.id]={body:body, list:list}; else { delete M.trouble[s.id]; M.fine[s.id]=body; }
    if(bad && !sp.fixes && aiOn() && !G.job && !M.reviseBusy && !M.dirty && body.length<=REVISE_MAX){ sp.fixes=1; repair(s,sp); return; }
    renderTrouble(); renderSub();
    setHint((list.length ? tr(sp.fixes ? "scripts.try.still" : "scripts.try.bad") : msg+tr("scripts.try.fine"))+spentText(sp));
  });
}
/* the problems in words, one a line. ai: with what only the AI can use */
function troubleText(list, ai){
  return list.map(function(p){
    var t=tr("scripts.bad."+p.kind,{msg:p.msg||"", url:p.url||"", what:p.what||"", n:p.n||0, w:p.w||0, h:p.h||0});
    if(!ai) return t;
    if(p.src) t+="\n  "+tr("scripts.bad.line",{src:p.src});
    if(p.stack) t+="\n  "+p.stack.split("\n").slice(0,3).join("\n  ");
    return "- "+t;
  }).join("\n");
}
function troubleOf(s, code){ var t=s && M.trouble[s.id]; return t && t.body===code ? t.list : null; }
/* the strip over the keys: what is wrong with this very code, and the one key that sees to it */
function renderTrouble(){
  var box=$("script-trouble"), s=M.current, code=String($("script-code").value||""), list=generating() ? null : troubleOf(s,code);
  var cut=!list && !generating() && aiOn() && !!window.LopdaTrial && LopdaTrial.isCut(code);
  if(!box) return;
  box.hidden=!list && !cut;
  if(box.hidden) return;
  $("script-trouble-msg").textContent=list ? troubleText(list.slice(0,1)) : tr("scripts.cut");
  $("script-trouble-go").textContent=tr(cut ? "scripts.cut.go" : aiOn() ? "scripts.fix.go" : "scripts.fix.copy");
  $("script-trouble-go").hidden=code.length>REVISE_MAX;
}
function goTrouble(){
  var s=M.current, code=String($("script-code").value||""), list=troubleOf(s,code);
  if(!s) return;
  if(G.job || M.reviseBusy){ toast(tr("scripts.gen.one")); return; }
  if(!list && !aiOn()) return;
  if(list && aiOn()){ repair(s,newSpent(1)); return; }
  if(list){
    copyText(revisePrompt(code,tr("scripts.fix.ask",{list:troubleText(list,true)}),pastNow(s,""))).then(function(){
      toast(tr("scripts.revise.copied")); sfx("ok");
    },function(){ toast(tr("scripts.copyfail")); sfx("err"); });
    return;
  }
  M.reviseBusy=true;
  saveCurrent(true).then(function(ok){
    return ok ? history(s.id,s.body) : null;
  }).then(function(h){
    M.reviseBusy=false;
    if(h && M.current===s && !G.job) generate({s:s, base:s.body, idea:h.idea || promptIdea()});
  }).then(null,function(){ M.reviseBusy=false; });
}
/* 改一改 with the problem as the ask */
function repair(s, sp){
  var list=troubleOf(s,String(s.body||""));
  if(!list) return;
  M.reviseBusy=true;
  history(s.id,s.body).then(function(h){
    M.reviseBusy=false;
    if(G.job || M.current!==s || M.gone[s.id]) return;
    startRevise(s,{body:String(s.body||""), name:s.name||""},tr("scripts.fix.ask",{list:troubleText(list,true)}),{fix:true, spent:sp, past:pastText(h,"")});
  });
}
/* a real run reported an error (store.js): kept for the strip, for 让 AI 修 on the error box and for the next 改一改 */
var runShift=0;
function runError(id, d){
  var s=M.current, html, e, said;
  if(!s || s.id!==id || !window.LopdaTrial) return 0;
  html=toHtml(s.body);
  if(!runShift) runShift=lines(window.lopdaWrapApp("<html><head></head></html>",{}))-1;
  e=errorOf(html,d,runShift);
  if(LopdaTrial.NOISE.test(e.msg)) return 0;
  if(LopdaTrial.MASKED.test(e.msg) && (said=LopdaTrial.syntax(html))) e.msg=said;
  M.trouble[id]={body:s.body, list:[{kind:"error", auto:true, msg:e.msg, src:e.src, stack:e.stack}]};
  delete M.fine[id];
  return LopdaTrial.lineNo(html,d,runShift);
}
function canFix(id){ return !!(M.current && M.current.id===id && troubleOf(M.current,M.current.body) && M.current.body.length<=REVISE_MAX && !G.job); }
/* the error box's key: back to the editor, and the repair starts there */
function fixNow(id){
  if(!canFix(id)) return;
  show("script-edit"); goTrouble();
}

/* ---------- 改一改: the ask page and the revise job (decisions.md section 60) ----------
   Same machinery as 生成 (one job, the clock, keepAwake, stop), but the answer is only a candidate:
   it never touches s.body, and it replaces the script only after checkRevision passes and the old body
   is safe as a version. The editor shows the answer as it arrives; the ask draft outlives the page. */
function askText(){ var ta=$("revise-ask"); return ta ? ta.value : ""; }
function setReviseStatus(s){ var el=$("revise-status"); if(el) el.textContent=s||""; }
function renderReviseButtons(){
  var go=$("revise-go"), pa=$("revise-paste"), co=$("revise-copy"), note=$("revise-note"), body=String(M.current && M.current.body || "");
  var on=aiOn(), over=body.length>REVISE_MAX, none=!body.trim();
  if(go){ go.textContent=tr(on ? "scripts.revise.button" : "scripts.copy"); go.disabled=over || none; }
  if(pa){ pa.hidden=on; pa.disabled=over || none; }
  if(co){ co.hidden=!on; co.disabled=over || none; }
  if(note){
    var l=on && LP.ai.line ? LP.ai.line("scripts") : null, sp=M.current && M.spent[M.current.id], cost=sp ? spentText(sp) : "";
    note.style.whiteSpace="pre-line";
    note.textContent=none ? tr("scripts.revise.none") : over ? tr("scripts.revise.toolong",{size:sizeBytes(body.length)})
      : tr(on ? "scripts.revise.note" : "scripts.revise.note.copy")+(l ? "\n"+tr("scripts.line",{name:l.name}) : "")+(cost ? "\n"+tr("scripts.spent.last")+cost.slice(1) : "");
  }
}
/* what was asked for so far: the first idea and the changes since, so the next ask can lean on it */
function renderPast(){
  var box=$("script-past"), h=M.past && M.current && M.past.id===M.current.id ? M.past.h : null;
  if(!box) return;
  box.textContent="";
  if(!h) return;
  if(h.idea){ box.appendChild(K.cap(tr("scripts.past.first"))); box.appendChild(el("p","",h.idea)); }
  if(h.asks.length){
    box.appendChild(K.cap(tr("scripts.past.since")));
    h.asks.slice(-4).forEach(function(a,i){ box.appendChild(el("p","",(h.asks.length-Math.min(4,h.asks.length)+i+1)+". "+a)); });
  }
}
function renderRevise(){
  var s=M.current;
  if(!s){ show("scripts"); return; }
  M.askFor=s.id; M.askTouched=false;
  var ta=$("revise-ask"); if(ta) ta.value="";
  var box=$("revise-prompt-box"); if(box) box.hidden=true;
  setReviseStatus("");
  renderReviseButtons();
  renderPast(); readPast(s);
  loadAsk(s.id).then(function(text){
    if(M.askFor!==s.id || M.askTouched) return;
    if(ta) ta.value=text;
    renderReviseButtons();
  });
}
/* read ahead of a copy, which must start inside the tap itself or iOS refuses it */
function readPast(s){
  M.past=null;
  history(s.id, String(s.body||"")).then(function(h){ M.past={id:s.id, h:h}; if(M.askFor===s.id) renderPast(); });
}
function pastNow(s, trouble){ return M.past && M.past.id===s.id ? pastText(M.past.h, trouble) : trouble ? pastText({idea:"", asks:[]}, trouble) : ""; }
function askEmpty(){
  setReviseStatus(tr("scripts.revise.ask"));
  var ta=$("revise-ask"); if(ta) ta.focus();
}
function reviseCopy(){
  var s=M.current; if(!s) return;
  if(G.job){ toast(tr("scripts.gen.one")); return; }
  var ask=askText().trim();
  if(!ask){ askEmpty(); return; }
  var code=String(s.body||"");
  if(code.length>REVISE_MAX){ setReviseStatus(tr("scripts.revise.toolong",{size:sizeBytes(code.length)})); return; }
  saveAskNow(s.id, ask);
  var bad=troubleOf(s, code), text=revisePrompt(code, ask, pastNow(s, bad ? troubleText(bad,true) : ""));
  copyText(text).then(function(){
    var box=$("revise-prompt-box"); if(box) box.hidden=true;
    setReviseStatus(tr("scripts.revise.copied")); sfx("ok");
    if($("v-script-menu").hidden) toast(tr("scripts.revise.copied"));
  },function(){
    var box=$("revise-prompt-box");
    if(box){ box.value=text; box.hidden=false; box.focus(); box.select(); }
    setReviseStatus(tr("scripts.copyfail")); sfx("err");
  });
}
function reviseJob(){
  if(G.job || M.reviseBusy){ toast(tr("scripts.gen.one")); return; }
  var s=M.current; if(!s) return;
  var ask=askText().trim();
  if(!ask){ askEmpty(); return; }
  saveAskNow(s.id, ask);
  /* the latest typing becomes the old version, so save it before anything else; the flag keeps a
     second tap from starting a second job in the gap before G.job exists */
  M.reviseBusy=true;
  saveCurrent(true).then(function(ok){
    M.reviseBusy=false;
    if(!ok) return;
    if(G.job){ toast(tr("scripts.gen.one")); return; }
    var old={body:String(s.body||""), name:s.name||""};
    if(old.body.length>REVISE_MAX){ setReviseStatus(tr("scripts.revise.toolong",{size:sizeBytes(old.body.length)})); return; }
    M.reviseBusy=true;
    return history(s.id, old.body).then(function(h){
      var bad=troubleOf(s, old.body);
      M.reviseBusy=false;
      if(G.job || M.current!==s || M.gone[s.id]) return;
      startRevise(s, old, ask, {spent:newSpent(), past:pastText(h, bad ? troubleText(bad,true) : "")});
    });
  },function(){}).then(null,function(){}).then(function(){ M.reviseBusy=false; });
}
/* the name of the revised file: a default name or one derived from the old <title> may follow the new <title> */
function revisedName(old, code){
  var derived=deriveName(code,"");
  if(!old.name || /^(程序|Script) \d+$/.test(old.name) || old.name===deriveName(old.body,"")) return derived||old.name;
  return old.name;
}
/* o: {spent, past: what is known of the script besides its code, fix: a repair after a trial or a run, not an ask of the player's} */
function startRevise(s, old, ask, o){
  var sp=o.spent;
  G.mode="revise"; G.s=s; G.text=""; G.old=old; G.ask=ask;
  G.t0=G.last=Date.now(); G.sig=null; G.left=false; G.note=o.fix ? tr("scripts.fix.busy") : "";
  G.job=converse({spent:sp, messages:[{role:"user", content:revisePrompt(old.body, ask, o.past)}],
    show:function(all){
      /* the answer is a candidate, never s.body; it lives in G.text so a re-entered editor shows it */
      G.text=all;
      if(M.current!==s || $("v-script-edit").hidden) return;
      var c=$("script-code"); c.value=all; c.scrollTop=c.scrollHeight;
    }});
  M.current=s;
  show("script-edit");
  renderGen(); genHint(); sfx("tap");
  G.tick=setInterval(genHint,1000);
  LP.keepAwake(true);
  function here(){ return M.current===s && !$("v-script-edit").hidden; }
  /* every way out (ok, refused, stop, left) puts the stored code and name back on screen */
  function end(){
    clearInterval(G.tick);
    G.job=null; G.s=null; G.mode="gen"; G.note="";
    if(here()){ $("script-code").value=s.body||""; $("script-name").value=s.name||""; renderGen(); }
    if(!$("v-script-edit").hidden) LP.keepAwake(false);
  }
  G.job.then(function(all){
    var res=checkRevision(old.body, all);
    if(!res.ok) throw {code:"revise", why:res.why};
    return replaceBody(s, res.code, o.fix ? "fix" : ask, revisedName(old, res.code), old).then(function(done){
      if(done && !o.fix){
        clearAsk(s.id); M.askTouched=false;
        var ta=$("revise-ask"); if(ta) ta.value="";
      }
      var msg=tr(!done ? "scripts.revise.nover" : o.fix ? "scripts.fix.done" : "scripts.revise.done",{t:clock(Date.now()-G.t0)});
      end();
      if(done){ finished(s, sp, msg, here()); return; }
      if(here()) setHint(msg); else toast(msg);
      sfx("err");
    });
  }).catch(function(e){
    var code=e && e.code, why;
    if(code==="revise") why=tr("scripts.revise.fail",{why:tr("scripts.revise.why."+e.why)});
    else why=tr("scripts.gen.fail",{why:G.left && code!=="stopped" ? tr("scripts.gen.left") : LP.ai.err(e,"scripts")});
    end();
    if(here()) setHint(why+spentText(sp)); else toast(why);
    sfx("err");
  });
}
/* 粘贴新版本: the whole file came back from a chat window, not down the line */
function revisePaste(){
  var s=M.current; if(!s) return;
  if(G.job || M.reviseBusy){ toast(tr("scripts.gen.one")); return; }
  M.reviseBusy=true;
  function finish(){ M.reviseBusy=false; }
  readClipboard().then(function(text){
    var code=cleanCode(text);
    if(!code) throw new Error("empty");
    var res=checkRevision(String(s.body||""), code);
    if(!res.ok){ setReviseStatus(tr("scripts.revise.fail",{why:tr("scripts.revise.why."+res.why)})); sfx("err"); finish(); return; }
    var ask=askText().trim();
    return saveCurrent(true).then(function(ok){
      if(!ok){ finish(); return; }
      return replaceBody(s, res.code, ask||"paste").then(function(done){
        finish();
        if(!done){ setReviseStatus(tr("scripts.revise.nover")); sfx("err"); return; }
        clearAsk(s.id); M.askTouched=false;
        var ta=$("revise-ask"); if(ta) ta.value="";
        show("script-edit");
        toast(tr("scripts.revise.pasted")); sfx("ok");
      });
    });
  },function(){
    finish(); setReviseStatus(tr("scripts.pastefail")); sfx("err");
  }).catch(function(){
    finish(); setReviseStatus(tr("scripts.pastefail")); sfx("err");
  });
}

/* ---------- 以前的版本: each earlier body, read-only, with 换回这个 ---------- */
function whyLabel(why){
  if(why==="orig") return tr("scripts.versions.orig");
  if(why==="edit") return tr("scripts.versions.edit");
  if(why==="paste") return tr("scripts.versions.paste");
  if(why==="fix") return tr("scripts.versions.fix");
  if(why==="restore") return tr("scripts.versions.restore");
  return tr("scripts.versions.revise",{ask:why||""});
}
function showVersionList(){
  M.verPick=null;
  $("versions-list-wrap").hidden=false;
  $("versions-code-wrap").hidden=true;
  $("versions-actions").hidden=true;
}
function renderVersions(keepPick){
  var seq=++M.verSeq, s=M.current, keep=keepPick ? M.verPick : null;
  var ul=$("versions-list"), empty=$("versions-empty");
  if(!ul || !empty) return;
  ul.textContent="";
  $("versions-who").textContent=s ? s.name||"" : "";
  showVersionList();
  if(!s || !refs()){ empty.hidden=false; empty.textContent=tr("scripts.nodb"); return; }
  loadVersions(s.id).then(function(list){
    if(seq!==M.verSeq) return;
    list.forEach(function(v){
      var li=document.createElement("li"), now=v.body===String(s.body||"");
      /* the code in use is highlighted; picking another one moves the highlight, it adds no row */
      if(now){ li.className="on"; li.setAttribute("aria-current","true"); }
      var b=el("button");
      b.appendChild(el("span","t",whyLabel(v.why))); b.appendChild(el("span","w",when(v.at)));
      b.appendChild(el("span","d",(now ? tr("scripts.versions.now")+" · " : "")+(v.why==="fix" ? tr("scripts.versions.byai")+" · " : "")+sizeBytes(v.body.length)));
      b.onclick=function(){ pickVersion(v); };
      li.appendChild(b); ul.appendChild(li);
    });
    empty.hidden=list.length>0;
    $("versions-note").hidden=!list.length;
    if(!list.length) empty.textContent=tr("scripts.versions.empty");
    /* a language switch redraws the list only; the version being read stays on screen */
    if(keep) for(var i=0;i<list.length;i++) if(list[i].at===keep.at && list[i].body===keep.body){ pickVersion(list[i]); break; }
  },function(e){
    if(seq!==M.verSeq) return;
    empty.hidden=false;
    empty.textContent=tr(e && e.code==="newer" ? "scripts.newer" : "scripts.versions.fail");
  });
}
function pickVersion(v){
  if(!v) return;
  M.verPick=v;
  var box=$("versions-code");
  if(box){ box.value=v.body||""; box.scrollTop=0; }
  $("versions-list-wrap").hidden=true;
  $("versions-code-wrap").hidden=false;
  $("versions-actions").hidden=false;
  /* the code in use has nothing to switch to */
  $("versions-use").hidden=!!M.current && v.body===String(M.current.body||"");
  sfx("tap");
}
function versionsBack(){
  if(M.verPick){ showVersionList(); return; }
  show("script-menu");
}
/* a look at how a version runs: a copy of the save goes with it, and nothing it does is kept */
function tryVersion(){
  var s=M.current, v=M.verPick, html=v ? toHtml(v.body) : "";
  if(!s || !html){ toast(tr("scripts.emptycode")); return; }
  loadData(s.id).then(null,function(){ return {}; }).then(function(kv){
    if(M.current!==s || M.verPick!==v) return;
    M.tryKv=JSON.parse(JSON.stringify(kv||{})); delete S.kv[PREFIX+TRY]; M.keepPick=true;
    LP.runApp({id:PREFIX+TRY, local:true, scriptId:TRY, name:v.name||s.name, html:html, buttons:usesPad(v.body), permissions:PERMS, back:"script-versions"});
    toast(tr("scripts.versions.trying"));
  });
}
function restoreVersion(){
  var s=M.current, v=M.verPick;
  if(!s || !v || !v.body) return;
  if(G.job){ toast(tr("scripts.gen.one")); return; }
  saveCurrent(true).then(function(ok){
    if(!ok) return;
    return replaceBody(s, v.body, "", v.name||s.name||"").then(function(done){
      if(!done){ toast(tr("scripts.revise.nover")); sfx("err"); return; }
      show("script-edit");
      toast(tr("scripts.versions.restored")); sfx("ok");
    });
  });
}
function openVersions(){
  if(!M.current) return;
  if(G.job){ toast(tr("scripts.gen.one")); return; }
  M.verPick=null;
  show("script-versions");
}

/* ---------- run ---------- */
function runCurrent(){
  if(!M.current) return;
  if(revising(M.current)) return;   /* the textarea holds the answer, not the code to run */
  saveCurrent(true).then(function(ok){
    if(!ok) return;
    runScript(M.current,"script-edit");
  });
}
var PERMS=["files","motion","mic","notes","camera","wordbook"];
function runScript(s, back){
  return loadData(s.id).then(function(){
    if(M.current!==s) return;
    delete M.trouble[s.id];   /* this run says for itself what is wrong */
    var html=toHtml(s.body);
    if(!html){ toast(tr("scripts.emptycode")); return; }
    LP.runApp({id:PREFIX+s.id, local:true, scriptId:s.id, name:s.name, html:html, buttons:usesPad(s.body), permissions:PERMS, back:back});
  },function(){ toast(tr("scripts.newer")); });
}
/* ▶ in the library: no stop at the editor on the way in or out */
function runFromLibrary(id){
  if(busyWith(id)) return;
  loadScript(id).then(function(s){
    if(!s){ toast(tr("common.readfail",{msg:tr("common.unknown")})); return; }
    M.current=s; M.dirty=false; M.vers=null;
    return runScript(s,"scripts");
  });
}

/* ---------- the menu: 文件 / 编辑 / AI / ? (menuparts.js, decisions.md section 130) ----------
   One walk for every program: the bar stays, a page is at most one level down, in and out have one door each, what 撤销 can take
   back is done at once and what it cannot wants the key twice. */
function openMenu(tab){ M.tab=tab||"file"; show("script-menu"); sfx("tap"); }
function closeMenu(){ show("script-edit"); }
function leaveAsk(){ if(!M.askFor) return; var id=M.askFor; M.askFor=null; saveAskNow(id, askText()); }
function pickTab(k){
  if(k===M.tab) return;
  leaveAsk(); M.tab=k; sfx("tap"); renderMenu(); if(k==="ai") renderRevise();
}
function renderMenu(){
  var s=M.current, page=$("script-page");
  if(!s){ show("scripts"); return; }
  var bar=$("script-bar"), names=[["file",tr("scripts.menu.file")],["edit",tr("scripts.menu.edit")],["ai","AI"],["help","?",tr("scripts.menu.help")]];
  bar.textContent="";
  bar.appendChild(K.bar(names.map(function(t){ return {id:t[0], label:t[1], aria:t[2]}; }),M.tab,pickTab,closeMenu,tr("scripts.menu.close")));
  $("script-ai").hidden=M.tab!=="ai"; page.hidden=M.tab==="ai";
  if(M.tab==="ai"){ renderReviseButtons(); return; }
  var top=page.scrollTop;
  page.textContent="";
  if(M.tab==="help") helpPage(page); else { page.appendChild(disk(s)); if(M.tab==="edit") editPage(page,s); else filePage(page,s); }
  page.scrollTop=top;
}
/* the script's own label, like the tape on top of Tape4's menu */
function disk(s){
  var d=el("div","script-disk"), lab=el("div","lab"), n=Math.max(0,versOf(s).length-1), said=stateText(s,String(s.body||""));
  lab.appendChild(el("b","",s.name||tr("app.unnamed")));
  lab.appendChild(el("span","",sizeBytes(String(s.body||"").length)+" · "+dataLabel(M.sizes[s.id]||0)));
  d.appendChild(lab); d.appendChild(el("i","slide")); d.appendChild(el("i","hole"));
  d.appendChild(el("span","foot",[n ? tr("scripts.disk.changed",{n:n}) : "",said].filter(Boolean).join(" · ")));
  return d;
}
function filePage(page, s){
  var none=!String(s.body||"").trim();
  page.appendChild(K.tiles([
    {icon:"lib", label:tr("scripts.lib"), badge:M.list.length, fn:goLibrary},
    {icon:"new", label:tr("scripts.menu.new"), fn:function(){ flushSource().then(function(){ newScript(false); }); }},
    {icon:"ver", label:tr("scripts.versions.title"), badge:versOf(s).length, fn:openVersions}]));
  page.appendChild(K.cap(tr("scripts.menu.inout")));
  page.appendChild(K.item({icon:"out", title:tr("scripts.export"), small:tr("scripts.export.sub"), right:"", off:none, fn:exportCurrent}));
  page.appendChild(K.item({icon:"in", title:tr("scripts.import"), small:tr("scripts.import.sub"), fn:function(){ openImport("script-menu"); }}));
}
function editPage(page, s){
  var none=!String(s.body||"").trim(), size=M.sizes[s.id]||0;
  page.appendChild(K.row([K.btn({icon:"undo", label:tr("scripts.undo"), off:!canUndo(), fn:undo}), K.btn({icon:"redo", label:tr("scripts.redo"), off:!canRedo(), fn:redo})]));
  page.appendChild(K.cap(tr("scripts.menu.this")));
  var three=K.tiles([
    {icon:"name", label:tr("scripts.rename"), fn:function(){ show("script-edit"); var n=$("script-name"); n.focus(); n.select(); }},
    {icon:"copy", label:tr("scripts.menu.copy"), off:none, fn:function(){
      flushSource().then(function(){ return duplicate(s); }).then(function(c){ if(c) openScript(c.id); });
    }},
    {icon:"clr", label:tr("scripts.clear"), off:!size}]);
  K.twice(three.lastChild,tr("scripts.sure"),function(){ clearSave(s.id).then(renderMenu); });
  page.appendChild(three);
  page.appendChild(K.cap(tr("scripts.menu.rid")));
  page.appendChild(K.twice(K.btn({label:tr("scripts.menu.delete"), act:"delete"}),tr("scripts.menu.deletesure",{name:s.name||tr("app.unnamed")}),function(){
    removeScript(s.id).then(function(ok){ if(ok) show("scripts"); });
  }));
  page.appendChild(el("p","hint",tr("scripts.menu.undonote")));
}
function helpPage(page){
  tr("scripts.help").split("\n").forEach(function(line){
    var at=line.indexOf("|");
    page.appendChild(K.cap(line.slice(0,at))); page.appendChild(el("p","script-help",line.slice(at+1)));
  });
}
/* the library, from the editor's ◂ and from the menu. A new script with nothing in it leaves no trace */
function goLibrary(){
  if(blankNew(M.current)){ clearTimeout(M.saveTimer); M.dirty=false; M.current=null; show("scripts"); return; }
  saveCurrent(true).then(function(){ show("scripts"); });
}

/* ---------- import / export: one door each ---------- */
function baseName(name){
  return String(name||"").replace(/\.[^.]+$/,"").replace(/[\/\\:*?"<>|]/g,"").trim().slice(0,40);
}
function openImport(from){ M.from=from; M.got=null; M.typing=false; show("script-import"); sfx("tap"); }
/* 换掉 is only offered where there is something to replace: a script open in the menu, with code in it */
function canReplace(){ return M.from==="script-menu" && !!M.current && !!String(M.current.body||"").trim(); }
function renderImport(){
  var page=$("import-page"), g=M.got;
  page.textContent="";
  page.appendChild(K.item({icon:"in", title:tr("scripts.import.file"), small:tr("scripts.import.filesub"), right:"", fn:function(){ var f=$("scripts-file"); if(f){ f.value=""; f.click(); } }}));
  page.appendChild(K.item({icon:"copy", title:tr("scripts.paste"), small:tr("scripts.import.pastesub"), right:"", act:"paste", fn:importPaste}));
  if(M.typing){
    /* the clipboard could not be read (a refusal, or an old phone): a box to paste into by hand */
    var box=el("textarea"); box.id="import-box"; box.spellcheck=false; box.placeholder=tr("scripts.import.box");
    box.addEventListener("input",function(){ if(cleanCode(box.value)) got(box.value,""); });
    page.appendChild(box); setTimeout(function(){ if(box.parentNode) box.focus(); },0);
  }
  if(!g) return;
  page.appendChild(K.cap(tr("scripts.import.got")));
  var card=el("div","import-got");
  card.appendChild(el("b","",g.name)); card.appendChild(el("small","",(g.file ? g.file+" · " : "")+sizeBytes(g.code.length)));
  page.appendChild(card);
  page.appendChild(K.btn({label:tr("scripts.import.new"), main:true, fn:importAdd}));
  page.appendChild(K.btn({label:tr("scripts.import.over",{name:M.current.name||tr("app.unnamed")}), fn:importOver}));
  page.appendChild(el("p","hint",tr("scripts.import.note")));
}
/* code has arrived. With nothing to replace it simply becomes a new script: no question */
function got(text, file){
  var code=cleanCode(text);
  if(!code){ toast(tr("scripts.readfail")); sfx("err"); return; }
  if(code.length>CODE_MAX){ toast(tr("scripts.toobig")); sfx("err"); return; }
  M.typing=false;
  M.got={code:code, file:file, name:deriveName(code,baseName(file)||tr("scripts.untitled",{n:M.list.length+1}))};
  sfx("ok");
  if(canReplace()) renderImport(); else importAdd();
}
function importAdd(){
  var g=M.got; if(!g) return;
  var s={v:1, id:scriptId(), name:g.name, body:g.code};
  M.got=null;
  saveScript(s).then(function(ok){
    if(!ok){ toast(tr("common.savefail",{code:tr("common.unknown")})); sfx("err"); return; }
    M.current=s; M.dirty=false; M.vers=null; M.redo=null;
    show("script-edit"); toast(tr("scripts.import.added",{name:s.name}));
  });
}
function importOver(){
  var g=M.got, s=M.current; if(!g || !s) return;
  if(G.job){ toast(tr("scripts.gen.one")); return; }
  var auto=!s.name || /^(程序|Script) \d+$/.test(s.name);
  replaceBody(s,g.code,"paste",auto ? g.name : "").then(function(done){
    if(!done){ toast(tr("scripts.revise.nover")); sfx("err"); return; }
    M.got=null;
    show("script-edit"); toast(tr("scripts.import.replaced")); sfx("ok");
  });
}
function importPaste(){
  readClipboard().then(function(text){ if(!cleanCode(text)) throw new Error("empty"); got(text,""); }).catch(function(){
    M.typing=true; M.got=null; renderImport(); toast(tr("scripts.pastefail"));
  });
}
function importFile(f){
  if(!f) return;
  if(f.size>CODE_MAX){ toast(tr("scripts.toobig")); return; }
  var r=new FileReader();
  r.onload=function(){ got(r.result,f.name); };
  r.onerror=function(){ toast(tr("scripts.readfail")); };
  r.readAsText(f,"utf-8");
}
function exportCurrent(){
  if(!M.current) return;
  if(revising(M.current)){ toast(tr("scripts.gen.one")); return; }
  exportScript(M.current.name,$("script-code").value);
}
function exportScript(name, body){
  if(!body){ toast(tr("scripts.emptycode")); return; }
  if(!LP.S.downloads){ toast(tr("scripts.exportfail")); return; }
  name=(LP.noEmoji(name)||"script").replace(/[\/\\:*?"<>|]/g,"").slice(0,40);
  if(!/\.html?$/i.test(name)) name+=".html";
  LP.S.downloads.save({filename:name,data:new Blob([body],{type:"text/html"})}).then(function(r){
    toast(r && r.status==="saved" ? tr("scripts.exported") : tr("scripts.exportfail"));
  },function(e){ toast(LP.saveErr(e)); });
}

/* ---------- wiring ---------- */
function init(){
  refs();
  $("scripts-new").onclick=function(){ newScript(true); };
  $("scripts-write").onclick=function(){ show("script-idea"); };
  $("idea-back").onclick=function(){ saveIdeaNow(); show("scripts"); };
  $("idea-copy").onclick=function(){ if(aiOn()) startIdea(); else copyPrompt(); };
  $("idea-example").onclick=nextExample;
  $("idea-q-skip").onclick=function(){ closeQuestion(); generate(); };
  $("script-trouble-go").onclick=goTrouble;
  $("script-trial-skip").onclick=function(){ if(TR.stop) TR.stop({skip:true}); };
  $("idea-paste").onclick=function(){ pasteNew(); };
  K.twice($("idea-clear"),function(){ return tr("scripts.sure"); },clearIdea);
  $("scripts-idea").addEventListener("input",function(){
    M.idea=this.value; M.ideaTouched=true;
    updateIdeaButtons();
    saveIdeaSoon();
  });
  $("scripts-idea").addEventListener("blur",function(){ saveIdeaNow(); });
  $("scripts-import").onclick=function(){ openImport("scripts"); };
  $("import-back").onclick=function(){ show(M.from); };
  $("scripts-file").addEventListener("change",function(){ var f=this.files && this.files[0]; this.value=""; if(f) importFile(f); });

  $("script-back").onclick=goLibrary;
  $("script-undo").appendChild(K.icon("undo")); $("script-undo").onclick=undo;
  $("script-menu").onclick=function(){ openMenu("file"); };
  $("script-paste").onclick=function(){ if(generating()) G.job.stop(); else editorAction(); };
  $("script-run").onclick=runCurrent;

  $("script-name").addEventListener("input",function(){
    if(!M.current || revising(M.current)) return;
    M.current.name=LP.noEmoji(this.value).slice(0,40); scheduleSave();
  });
  $("script-code").addEventListener("input",function(){
    if(!M.current || revising(M.current)) return;
    M.current.body=this.value; M.redo=null; setHint(""); scheduleSave(); renderGen();
  });

  /* the menu's AI page */
  $("revise-go").onclick=function(){ if(aiOn()) reviseJob(); else reviseCopy(); };
  $("revise-copy").onclick=reviseCopy;
  $("revise-new").onclick=function(){ show("script-idea"); };
  $("revise-paste").onclick=revisePaste;
  $("revise-ask").addEventListener("input",function(){
    M.askTouched=true;
    if(M.current) saveAskSoon(M.current.id,this.value);
  });
  $("revise-ask").addEventListener("blur",function(){ if(M.current) saveAskNow(M.current.id,this.value); });

  /* 以前的版本 page */
  $("versions-back").onclick=versionsBack;
  $("versions-try").onclick=tryVersion;
  $("versions-use").onclick=restoreVersion;
}

/* ---------- built-in registration ---------- */
LP.builtin({id:"scripts", label:"app.scripts", icon:function(){ return ICON; }, view:"scripts", quick:true,
  open:function(){ show("scripts"); },
  ready:function(){ if(LP.ai) LP.ai.watch(updateIdeaButtons); refs(); loadIdea(); ensureSeed().then(function(){ return listScripts().catch(function(){}); }).then(function(){ if(!$("v-scripts").hidden) renderLibrary(); }); },
  enter:function(){ refs(); loadIdea(); ensureSeed().then(function(){ if(!$("v-scripts").hidden) renderLibrary(); }); renderLibrary(); updateIdeaButtons(); },
  leave:function(){ setStatus(""); M.open=null; M.rename=false; },
  lang:function(){ updateIdeaButtons(); if(!$("v-scripts").hidden) renderLibrary(); }
});
/* a script that is open is left by holding HOME (core.js holdToLeave, decisions.md section 131): a brush of the key ended a trial, a
   page of the menu and the 重做 stack. The library and the idea page let go at once; a running script is held by the runner (store.js) */
if(LP.addLeaveGuard) LP.addLeaveGuard(function(key){
  if(key!=="home") return null;
  if(!$("v-script-import").hidden) return M.got || ($("import-box")||{}).value ? tr("scripts.guard.paste") : null;
  if($("v-script-edit").hidden && $("v-script-menu").hidden && $("v-script-versions").hidden) return null;
  return tr(generating() ? "scripts.guard.ai" : "scripts.guard");
});
LP.builtin({id:"script-idea", view:"script-idea", quick:true, keepPad:false,
  enter:function(){ renderIdea(); },
  leave:function(){ closeQuestion(); if(M.ideaTouched || M.idea) saveIdeaNow(); },
  lang:function(){ if(!$("v-script-idea").hidden) renderIdea(); }
});
LP.builtin({id:"script-edit", view:"script-edit", keepPad:false,
  enter:function(){ renderEditor(); },
  leave:function(){ if(TR.stop) TR.stop(null); flushSource(); if(G.job) LP.keepAwake(false); },
  lang:function(){ if($("v-script-edit").hidden || !M.current) return; renderGen(); if(generating()) genHint(); else setHint(""); }
});
LP.builtin({id:"script-menu", view:"script-menu", keepPad:false,
  enter:function(){
    if(!M.current){ show("scripts"); return; }
    renderMenu(); loadUndo(M.current); if(M.tab==="ai") renderRevise();
  },
  /* the ask draft outlives the page; an empty ask removes it */
  /* every show() calls every leave hook: only the first leave after this page saves, so a later screen change cannot
     write the draft of a script deleted since (issue #408) */
  leave:leaveAsk,
  lang:function(){ if(!$("v-script-menu").hidden) renderMenu(); }
});
LP.builtin({id:"script-import", view:"script-import", quick:true, keepPad:false,
  enter:function(){ renderImport(); },
  lang:function(){ if(!$("v-script-import").hidden) renderImport(); }
});
LP.builtin({id:"script-versions", view:"script-versions", keepPad:false,
  enter:function(){ renderVersions(!!M.keepPick); M.keepPick=false; },   /* back from 运行试试: the same version is still open */
  /* a language switch redraws the list in place; the version being read stays on screen */
  lang:function(){ if(!$("v-script-versions").hidden) renderVersions(true); }
});
/* pure helpers and the store's write path, for tests/scripts-revise.test.mjs; after every declaration,
   so state and stream point at the real objects */
LP.scripts._test={
  pastText:pastText, history:history, keepIdea:keepIdea, troubleText:troubleText, goTrouble:goTrouble, runError:runError,
  trial:trial, startIdea:startIdea, isExample:isExample, examples:examples, reviseJob:reviseJob,
  revisePrompt:revisePrompt, checkRevision:checkRevision, trimVersions:trimVersions,
  keepVersions:keepVersions, loadVersions:loadVersions, deleteVersions:deleteVersions,
  loadAsk:loadAsk, saveAskNow:saveAskNow, clearAsk:clearAsk,
  replaceBody:replaceBody, deleteScript:deleteScript,
  undoTarget:undoTarget, undo:undo, redo:redo, duplicate:duplicate, got:got, importOver:importOver, openImport:openImport, when:when,
  revising:revising, saveCurrent:saveCurrent, state:M, stream:G,
  generate:generate, openScript:openScript, flushSource:flushSource,
  usesPad:usesPad, listScripts:listScripts, newScript:newScript, blankNew:blankNew
};

init();
})();
