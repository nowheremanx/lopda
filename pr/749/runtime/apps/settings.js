/*
 * Lo-PDA built-in: settings. A short menu of volume, system sounds, language, system, permissions, the AI line, backup and restore,
 * sharing and about; the long parts have pages of their own.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, I18N=LP.I18N, tr=LP.tr;
var SND=LP.SND, RUNTIME_VERSION=LP.RUNTIME_VERSION, put=LP.put, sfx=LP.sfx, toast=LP.toast, show=LP.show, setLang=LP.setLang, renderUpdate=LP.renderUpdate;
var SCORE_PAGES=window.LopdaScorePages, SCORE_MODELS_PATH="data/users/local/ai-models", SCORE_MODELS_DAY=86400000;
/* the public site, not location.host: a PR preview or localhost must still share the real address */
var SHARE_URL="https://nowheremanx.github.io/lopda/";
var SHARE_TEXT=SHARE_URL.replace(/^https:\/\//,"").replace(/\/$/,"");

/* 12x12 pixel icons for the menu rows, the same string format as ICONS in core.js: 0-3 are the four tones, "." is clear */
var ROW_ICONS={
  volume:["............",".....0......","....00..0...","...000...0..","000000..0.0.","000000..0.0.","000000..0.0.","...000...0..","....00..0...",".....0......","............","............"],
  language:["............","...00000....","..0.....0...",".0.00000.0..",".0.0...0.0..",".0.00000.0..",".0.......0..","..0.....0...","...00000....",".....0......","....0.......","............"],
  system:["..0..0..0...",".000000000..",".0.......0..","00000000000.","0.0000000.0.","0.0.....0.0.","0.0.....0.0.","0.0000000.0.","00000000000.",".0.......0..",".000000000..","..0..0..0..."],
  permissions:["............","....0000....","...0....0...","...0....0...","..00000000..","..0......0..","..0..00..0..","..0..00..0..","..0......0..","..00000000..","............","............"],
  ai:["............","000000000000","0..........0","0..00..000.0","0.0..0..0..0","0.0000..0..0","0.0..0..0..0","0.0..0.000.0","0..........0","000000000000",".00.........",".0.........."],
  backup:["............","......0.....",".....000....","....00000...","......0.....","......0.....",".0000000000.",".0........0.",".0........0.",".0........0.",".0000000000.","............"],
  saves:["............","..00000000..","..0......0..","..0.0..0.0..","..0......0..","..0.0000.0..","..0......0..","..0......0..","..00000000..","...0....0...","..00000000..","............"],
  key:["............","..000.......",".0...0......",".0...0......","..000.......","....0000000.",".........0..",".........0..",".........00.","............","............","............"],
  loud:["............",".....00.....","....0000....","...0....0...","...0....0...","...0....0...","..0......0..","..0......0..",".0000000000.",".....00.....","............","............"],
  sounds:["............","....0000....","...0....0...","...0....0...","..0......0..","..0......0..","..0......0..",".0........0.",".0........0.","000000000000","....0000....",".....00....."],
  pad:["............","............","..00000000..",".0........0.","0..0.....0.0","0.000...0.00","0..0..0...00","0.......0..0",".0........0.","..00....00..","............","............"],
  share:["............","........000.","........000.",".......0....","......0.....",".000.0......",".0000.......",".000.0......","......0.....",".......0....","........000.","........000."],
  about:["....0000....","..00....00..",".0...00...0.",".0...00...0.","0..........0","0...000....0","0....00....0","0....00....0",".0...00...0.",".0..0000..0.","..00....00..","....0000...."]
};
function drawRowIcons(){
  [["set-vol-ico","volume"],["set-ui-ico","sounds"],["set-loud-ico","loud"],["set-lang-ico","language"],["set-sys-ico","system"],["set-sense-ico","permissions"],
   ["set-ai-ico","ai"],["set-backup-ico","backup"],["set-saves-ico","saves"],["set-key-ico","key"],["set-pad-ico","pad"],["set-share-ico","share"],["set-about-ico","about"]].forEach(function(p){
    var host=$(p[0]), rows=ROW_ICONS[p[1]];
    if(host && rows){ host.textContent=""; host.appendChild(LP.iconCanvas(rows)); }
  });
}
drawRowIcons();
$("set-share-url").textContent=SHARE_TEXT;

function renderSettings(){
  /* one control: five steps, the lowest is off */
  var max=LP.VOL_MAX;
  $("set-vol").textContent=SND.vol ? "▮".repeat(SND.vol)+"▯".repeat(max-SND.vol) : tr("set.off");
  $("set-vol-down").disabled=SND.vol<=0; $("set-vol-up").disabled=SND.vol>=max;
  /* the runtime's and the built-ins' clicks and prompts: off on its own, apps and games unchanged */
  $("set-ui").textContent=tr(SND.uiOn?"set.on":"set.off");
  $("set-ui").setAttribute("aria-pressed",SND.uiOn?"true":"false");
  /* the silent switch: sound anyway (playback), or follow it and mix with other apps (ambient); decisions.md section 114 */
  $("set-loud").textContent=tr(SND.loud?"set.on":"set.off");
  $("set-loud").setAttribute("aria-pressed",SND.loud?"true":"false");
  $("set-loud-note").textContent=tr(SND.loud?"set.loudnote.on":"set.loudnote.off");
  $("set-dev").textContent=tr(S.devMode?"set.on":"set.off");
  $("set-dev").setAttribute("aria-pressed",S.devMode?"true":"false");
  $("set-version").textContent=tr("set.version",{v:RUNTIME_VERSION});
  Array.prototype.forEach.call(document.querySelectorAll("[data-lang]"),function(b){
    var on=b.getAttribute("data-lang")===I18N.lang; b.className=on?"btn":"btn ghost"; b.setAttribute("aria-checked",on?"true":"false");
  });
}
/* the apps allowed tilt, the microphone, the camera or the word book (apps/store.js): one row each, revoked with a tap; the next start() asks again */
function renderSense(){
  var ul=$("set-sense-list"); ul.textContent="";
  var list=LP.sensorGrants ? LP.sensorGrants.list() : [];
  $("set-sense-state").textContent=list.length ? tr("set.sense.some",{n:list.length}) : tr("set.sense.zero");
  $("set-sense-note").hidden=!list.length;
  if(!list.length){ var e=document.createElement("li"); e.className="none"; e.textContent=tr("set.sense.none"); ul.appendChild(e); return; }
  list.forEach(function(g){
    var li=document.createElement("li"), t=document.createElement("span"), b=document.createElement("button");
    t.textContent=g.name+" · "+g.kinds.map(function(k){ return tr("set.sense."+k); }).join(tr("set.sense.and"));
    b.className="btn ghost"; b.type="button"; b.textContent=tr("set.sense.revoke"); b.setAttribute("data-app",g.id);
    b.onclick=function(){ LP.sensorGrants.revoke(g.id); renderSense(); sfx("ok"); };
    li.appendChild(t); li.appendChild(b); ul.appendChild(li);
  });
}
/* ---------- app saves (runtime/appsaves.js, apps/store.js; decisions.md section 43) ----------
   Removing an app keeps its save. This page is the one place that clears saves, installed or not;
   the script saves have their own page in the Scripts app. */
function sizeBytes(n){
  n=+n||0;
  if(n<1024) return n+" B";
  return (Math.round(n/102.4)/10)+" KB";
}
var savesSeq=0;
function renderSavesRow(){
  var el=$("set-saves-state"); if(!el) return;
  if(!LP.appSaves){ el.textContent=""; return; }
  el.textContent="…";
  LP.appSaves.list().then(function(list){
    var total=0;
    list.forEach(function(x){ total+=x.size||0; });
    el.textContent=list.length?tr("set.saves.state",{n:list.length,size:sizeBytes(total)}):tr("set.saves.none");
  },function(e){ el.textContent=e && e.code==="nodb" ? tr("set.saves.nodb") : ""; });
}
function renderSaves(){
  var seq=++savesSeq, ul=$("set-saves-list"), sum=$("set-saves-summary"), wrap=$("set-saves-all-wrap");
  if(!ul) return;
  ul.textContent=""; wrap.textContent=""; sum.textContent=tr("run.loading");
  if(!LP.appSaves){ sum.textContent=tr("saves.readfail"); return; }
  LP.appSaves.list().then(function(list){
    if(seq!==savesSeq) return;
    var total=0, orphans=0;
    list.forEach(function(x){ total+=x.size||0; if(!x.installed) orphans++; });
    sum.textContent=list.length?tr(orphans?"saves.summary":"saves.summaryall",{n:list.length,size:sizeBytes(total),m:orphans}):tr("saves.summarynone");
    if(!list.length){ var none=document.createElement("li"); none.className="none"; none.textContent=tr("saves.summarynone"); ul.appendChild(none); return; }
    list.forEach(function(x,i){
      var li=document.createElement("li"), t=document.createElement("span"), name=document.createElement("b"), tag=document.createElement("span"), meta=document.createElement("small");
      t.className="t"; name.textContent=x.name;
      tag.className="tag";
      tag.textContent=tr(x.bad==="corrupt"||x.bad==="readfail"?"saves.bad":x.bad==="newer"?"saves.newer":x.installed?"saves.installed":"saves.orphan");
      meta.textContent=tr("saves.size",{size:sizeBytes(x.size),when:x.updated?LP.fmt(x.updated):tr("saves.unknown")});
      t.appendChild(name); t.appendChild(tag); t.appendChild(meta); li.appendChild(t);
      var w=document.createElement("span"); w.id="set-saves-del-"+i; li.appendChild(w);
      ul.appendChild(li);
      /* the armed row says which program, how much, and that it cannot be undone (issue #281) */
      var plain=meta.textContent, ask=tr("saves.clearask",{name:x.name,size:sizeBytes(x.size)});
      LP.resetConfirm(w.id,"set-saves-del-btn-"+i,tr("saves.clear"),function(){
        LP.appSaves.clear(x.id).then(function(ok){
          if(ok){ toast(tr("saves.cleared")); sfx("ok"); renderSaves(); renderSavesRow(); }
          else { toast(tr("saves.clearfail")); sfx("err"); }
        },function(e){ toast(tr(e && e.code==="running"?"saves.running":"saves.clearfail")); sfx("err"); });
      },null,function(on){ meta.textContent=on ? ask : plain; });
    });
    LP.resetConfirm("set-saves-all-wrap","set-saves-all",tr("saves.clearall"),function(){
      LP.appSaves.clearAll().then(function(ok){
        toast(tr(ok?"saves.clearedall":"saves.clearallfail")); sfx(ok?"ok":"err"); renderSaves(); renderSavesRow();
      },function(e){ toast(tr(e && e.code==="running"?"saves.running":"saves.clearallfail")); sfx("err"); });
    },tr("saves.clearallask",{n:list.length,size:sizeBytes(total)}));
  },function(e){
    if(seq!==savesSeq) return;
    sum.textContent=tr(e && e.code==="nodb" ? "saves.nodb" : "saves.readfail"); ul.textContent=""; wrap.textContent="";
  });
}

/* ---------- the AI lines (runtime/ai.js, runtime/ailines.js, decisions.md sections 34 and 61) ----------
   The user's keys, one line per key, like a phone's SIM cards, in one document of their own. A key never leaves this
   phone except in a request to its own provider: the document is kept out of the backup, and a restore leaves the one
   already here. Settings shows the last four characters only. LP.ai is what other programs use: on(use), ask(o),
   line(use), err(e, use), watch(fn); `use` is "scripts", "studio", "score", "pet" or "notes". The last two send what the
   player wrote themselves: they have a line only once the player has read what is sent and picked one (state, sheet and
   allow below, the sheet itself in apps/aipick.js, decisions.md section 155).
   Data safety: nothing is written to the document before it has been read. A read that fails (readFailed) or a document
   from a newer Lo-PDA (newer) blocks every write until a later read succeeds, so one new line can never erase the others. */
var AIP="data/users/local/ai", AL=window.LopdaAiLines, PROV=window.LopdaAI.PROVIDERS;
var AI={st:AL.load(null), loaded:false, readFailed:false, seen:[], lastTimer:0};
/* the screens' own state, never the document: which page is open, the line being edited, the use being chosen,
   the line page's last message, and the keyboard ring */
var AIPAGE="main", AILINE="", AIPROV="", AIUSE="", AILINEMSG="", AIDELARMED=false, AISCOREFROM="main";
var AIFOCUS=0, AIFOCUSABLES=[];
/* the line page's two model fields as typed (or picked) before 保存, and the line they belong to: a render must not
   throw an unsaved choice away, but opening another line must not keep it either */
var AIM="", AIMIN=null, AIVM="", AIVMIN=null;
/* the key field as typed before 保存, for the same line (or new line) only: picking a model from the list redraws the
   line page, and a pasted key must survive that (issue #415). It lives in memory only, like the field itself. */
var AIK=null, AIKIN=null;
/* a custom line's address field, the same kind of draft */
var AIU="", AIUIN=null;
/* the model list page, which serves both fields: the provider's models, the search and the ring. OpenRouter's list is
   cached in a document of its own; the other providers' lists hold no prices and stay in memory for this session. */
var SCORE_MODELS_CACHE=null, MODEL_MAX_ROWS=200;
var MODEL_PAGE={open:false, field:"vmodel", prov:null, line:"", list:[], failed:false, error:null, status:""};
var MODEL_ROWS=[], MODEL_FOCUS=0, MODEL_QUERY="", MODEL_SEQ=0, OTHER_MODELS={};
/* A saved key shows as dots in its field (a password field shows any value as dots): this stand-in, never the key itself.
   Tapping the field empties it for a new key; leaving it empty puts the dots back. */
var KEPT="lopda-key-kept!!";
/* WebKit (Safari, and every browser on an iPhone) keeps an https page from http addresses, this computer's own too */
var AIPAGEAT={https:location.protocol==="https:", webkit:/AppleWebKit\//.test(navigator.userAgent) && !/(Chrome|Chromium)\/|Android/.test(navigator.userAgent)};
var AIH=window.LopdaAI.host({fetch:function(u,o){ return fetch(u,o); },
  page:AIPAGEAT,
  permission:function(name){
    if(!navigator.permissions || !navigator.permissions.query) return Promise.resolve("");
    return navigator.permissions.query({name:name}).then(function(s){ return s.state; });
  }});
function aiChanged(){ renderAi(); AI.seen.forEach(function(f){ try{ f(); }catch(e){} }); }
function aiLang(){ return I18N.lang==="en" ? "en" : "zh"; }
function lineName(l){ return AL.name(l,PROV,aiLang()); }
/* the site a line's requests go to: the provider's own, or a custom line's host */
function lineSite(l){
  var p=l && window.LopdaAI.provider(l.provider);
  return !p ? "" : p.custom ? window.LopdaAI.cleanBase(l.url).host || "" : p.site;
}
/* is this custom line's model near the player: "loopback" (this computer), "local" (the home network), or ""? */
function lineNear(l){ return l && l.provider==="custom" ? window.LopdaAI.cleanBase(l.url).near || "" : ""; }
/* a failure's words for one line: the name of the line that failed leads, the site is its own, never a whole key */
function aiErrLine(e,l){
  var p=l && window.LopdaAI.provider(l.provider);
  var code=e && e.code || "http", own=!!(p && p.custom);
  /* a custom line has no site to top up at and an address that may be wrong: a few of its reasons have words of their own */
  if(own && (code==="http" || code==="offline" || code==="credit" || code==="hidden")) code+=".own";
  /* the player runs this one, so the words say what to do there */
  if(own && code==="cors" && lineNear(l)) code+=".near";
  return tr("ai.err."+code,{line:l ? lineName(l) : "AI", model:e && e.model || l && l.model || p && p.model || "", site:lineSite(l), origin:location.origin, run:"http://localhost:8086/runtime/", sec:lineNear(l) ? 60 : 20,
    min:Math.max(1,Math.round(window.LopdaAI.patience(p,l && l.url)/60000))});
}
function aiErr(e,use){ return aiErrLine(e,AL.pick(AI.st,use||"",PROV)); }
/* may the document be written now? Only after a good read of a document this runtime understands. */
function aiWritable(){ return !!(S.db && AI.loaded && !AI.readFailed && !AI.st.newer); }
function saveAiDoc(){ if(!aiWritable()) return false; put(S.db.doc(AIP),AL.toDoc(AI.st)); return true; }
/* (re)read the document; on success the state is replaced by what is stored, on failure every write stays blocked */
function readAi(){
  if(!S.db) return Promise.resolve();
  return S.db.doc(AIP).get().then(function(sn){
    AI.st=AL.load(sn.exists ? LP.own(sn.data()) : null);
    AI.loaded=true; AI.readFailed=false;
    aiChanged();
  },function(e){
    if(window.console) console.error("Lo-PDA: the AI lines could not be read", e);
    AI.readFailed=true; aiChanged();
  });
}
/* the result of the last real request on a line, for the line's status row: one write, a second after the last answer */
function noteLast(id,last){
  if(!aiWritable() || !AL.setLast(AI.st,id,last)) return;
  clearTimeout(AI.lastTimer);
  AI.lastTimer=setTimeout(function(){ saveAiDoc(); renderAi(); },1000);
}
/* The line page's two model fields (an empty field means the provider's default). 保存 writes whatever a field says;
   the list only ever fills one. Field ids and drafts are shared by the line page and the list. */
function modelFieldId(field){ return field==="model" ? "set-ai-model" : "set-ai-vmodel"; }
function modelFieldValue(field){ var el=$(modelFieldId(field)); return el ? el.value.trim() : ""; }
function modelDefaultId(field,prov){
  if(!prov) return "";
  if(field==="model") return prov.model || "";
  return prov.id==="openrouter" ? SCORE_PAGES.DEFAULT_MODEL : (prov.visionModel || "");
}
/* OpenRouter's vision default is its own shared pick (the score reading's model); the others name the provider's default */
function modelDefaultLabel(field,prov){
  if(field==="vmodel" && prov && prov.id==="openrouter") return tr("ai.score.default");
  var id=modelDefaultId(field,prov);
  return tr("ai.model.default")+(id ? " ("+id+")" : "");
}
/* the pick rows' right side: what the field holds, or that it is empty (the default) */
function modelPickLabel(field,prov){
  var v=modelFieldValue(field);
  if(v) return v+" ›";
  if(prov && prov.custom) return "›";
  return (field==="vmodel" && prov && prov.id==="openrouter" ? tr("ai.score.default") : tr("ai.model.default"))+" ›";
}
function cleanScoreModels(list){ return SCORE_PAGES.cleanModels(list); }
/* the cache is versioned: a document without v:2 was written by the vision-only list, so it is fetched again */
function savedScoreModels(data){
  if(!data || data.v!==2 || typeof data.at!=="number" || !Array.isArray(data.list)) return null;
  return {v:2, at:data.at, list:cleanScoreModels(data.list)};
}
function readScoreModelsCache(){
  if(SCORE_MODELS_CACHE) return Promise.resolve(SCORE_MODELS_CACHE);
  if(!S.db) return Promise.resolve(null);
  return S.db.doc(SCORE_MODELS_PATH).get().then(function(sn){
    var cache=sn.exists ? savedScoreModels(LP.own(sn.data())) : null;
    if(cache) SCORE_MODELS_CACHE=cache;
    return cache;
  },function(){ return null; });
}
/* OpenRouter's list is public: ai.js sends no key for it, and the picker keeps it for a day */
function fetchScoreModels(){
  return AIH.models({provider:"openrouter"}).then(function(payload){
    var list=SCORE_PAGES.models(payload), cache={v:2, at:Date.now(), list:cleanScoreModels(list)};
    SCORE_MODELS_CACHE=cache;
    if(S.db) S.db.doc(SCORE_MODELS_PATH).set(cache).catch(function(){});
    return list;
  });
}
function loadScoreModels(){
  return readScoreModelsCache().then(function(cache){
    if(cache && cache.at<=Date.now() && Date.now()-cache.at<SCORE_MODELS_DAY) return {list:cache.list, failed:false};
    return fetchScoreModels().then(function(list){ return {list:list, failed:false}; },
      function(e){ return {list:cache ? cache.list : [], failed:true, error:e}; });
  });
}
/* the other providers answer with ids only, and only for a saved key: one list per line, kept for this session */
function loadLineModels(prov,l){
  if(!prov) return Promise.resolve({list:[], failed:true, error:{code:"http"}});
  if(prov.id==="openrouter") return loadScoreModels();
  if(!AL.ready(l,prov)) return Promise.resolve({list:[], failed:true, error:{code:"nokey"}});
  /* a model near by may have been pulled a moment ago: that list is asked for every time */
  if(OTHER_MODELS[l.id] && !lineNear(l)) return Promise.resolve({list:OTHER_MODELS[l.id], failed:false});
  return AIH.models({provider:prov.id, base:l.url, key:l.key, via:l.via}).then(function(payload){
    if(l.via==="ollama") payload={data:window.LopdaAI.ollamaModels(payload)};
    var list=SCORE_PAGES.cleanModels(SCORE_PAGES.idModels(payload)).filter(function(m){ return window.LopdaAI.listed(prov,m.id); });
    OTHER_MODELS[l.id]=list;
    return {list:list, failed:false};
  },function(e){ return {list:[], failed:true, error:e}; });
}
/* a search is words separated by spaces, every one of them somewhere in the id or the name, case left out */
function modelWords(){
  return MODEL_QUERY.toLowerCase().split(/\s+/).filter(function(w){ return !!w; });
}
function modelMatches(m,words){
  if(!words.length) return true;
  var hay=(m.id+" "+m.name).toLowerCase(), i;
  for(i=0;i<words.length;i++) if(hay.indexOf(words[i])<0) return false;
  return true;
}
/* The default row always leads (it is what an empty field means), then the models the search keeps; the field's own model
   stays visible even when the provider no longer lists it. */
function modelRows(){
  var field=MODEL_PAGE.field, prov=MODEL_PAGE.prov, all=MODEL_PAGE.list||[], words=modelWords();
  var defId=modelDefaultId(field,prov), current=modelFieldValue(field), defModel=null, found=false, shown=0, kept=0, rows=[];
  if(field==="vmodel" && prov && prov.id==="openrouter") all=SCORE_PAGES.visionOnly(all);
  all.forEach(function(m){ if(m.id===defId) defModel=m; });
  /* a custom line has no default model, so no default row */
  if(!(prov && prov.custom)) rows.push({id:defId, name:modelDefaultLabel(field,prov), in:defModel?defModel.in:null, out:defModel?defModel.out:null,
    vision:defModel?!!defModel.vision:false, def:true});
  all.forEach(function(m){
    if(m.id===defId) return;
    if(m.id===current) found=true;
    if(!modelMatches(m,words)) return;
    kept++;
    if(shown>=MODEL_MAX_ROWS) return;
    shown++;
    rows.push(m);
  });
  if(!words.length && current && !found) rows.push({id:current, name:current, in:null, out:null, vision:false});
  return {rows:rows, more:Math.max(0,kept-shown)};
}
function modelFocusPaint(){
  var items=$("set-ai-model-list").children;
  Array.prototype.forEach.call(items,function(li,i){ li.classList.toggle("on",i===MODEL_FOCUS); });
}
function renderModelList(){
  var ul=$("set-ai-model-list"), keep=MODEL_ROWS[MODEL_FOCUS] ? MODEL_ROWS[MODEL_FOCUS].id
    : (modelFieldValue(MODEL_PAGE.field) || modelDefaultId(MODEL_PAGE.field,MODEL_PAGE.prov));
  var got=modelRows(), anyPrice=false, at=0;
  MODEL_ROWS=got.rows; ul.textContent="";
  MODEL_ROWS.forEach(function(m,i){
    var li=document.createElement("li"), label=document.createElement("span"), price=document.createElement("small");
    li.setAttribute("role","button"); li.setAttribute("tabindex","0");
    li.style.minHeight="44px"; li.style.boxSizing="border-box";
    label.textContent=m.name;
    /* a list of ids has no prices: the column stays empty */
    price.textContent=(m.in==null && m.out==null) ? "" : SCORE_PAGES.formatModelPrice(m);
    if(price.textContent) anyPrice=true;
    li.appendChild(label); li.appendChild(price);
    li.onclick=function(){ MODEL_FOCUS=i; chooseModelRow(m); };
    li.onfocus=function(){ MODEL_FOCUS=i; modelFocusPaint(); };
    ul.appendChild(li);
    if(m.id===keep) at=i;
  });
  MODEL_FOCUS=at;
  $("set-ai-model-price").hidden=!anyPrice;
  $("set-ai-model-more").textContent=got.more ? tr("ai.list.more",{n:got.more}) : "";
  $("set-ai-model-status").textContent=MODEL_PAGE.status ? tr(MODEL_PAGE.status)
    : MODEL_PAGE.failed ? tr("ai.score.loadfail")+"\n"+aiErrLine(MODEL_PAGE.error||{},curLine())
    : !MODEL_PAGE.list.length && lineNear(curLine()) ? tr("ai.list.none.near") : "";
  modelFocusPaint();
  var search=$("set-ai-model-search");
  if(search) search.setAttribute("aria-label",tr("ai.list.search"));
}
/* a provider other than OpenRouter wants the line's key before it answers */
function canListModels(prov){ return !!(prov && (prov.models || prov.custom)); }
function modelListReady(prov,l){ return !!(canListModels(prov) && (prov.id==="openrouter" || AL.ready(l,prov))); }
function openModelList(field){
  var l=curLine(), prov=l ? lineProvider(l) : (AIPROV ? window.LopdaAI.provider(AIPROV) : null);
  if(!canListModels(prov)) return;
  if(!modelListReady(prov,l)){ sfx("err"); return; }
  field=field==="model" ? "model" : "vmodel";
  AISCOREFROM=AIPAGE==="model" ? AISCOREFROM : AIPAGE;
  MODEL_PAGE={open:true, field:field, prov:prov, line:l?l.id:"", list:[], failed:false, error:null, status:"ai.score.loading"};
  MODEL_ROWS=[]; MODEL_FOCUS=0; MODEL_QUERY="";
  var seq=++MODEL_SEQ;
  aiPage("model");
  $("set-ai-model-title").textContent=tr(field==="model" ? "ai.model" : "ai.vmodel");
  $("set-ai-model-search").value="";
  $("set-ai-model-search").placeholder=tr("ai.list.search");
  renderModelList();
  sfx("tap");
  loadLineModels(prov,l).then(function(result){
    if(!MODEL_PAGE.open || seq!==MODEL_SEQ) return;
    MODEL_PAGE.list=result.list||[]; MODEL_PAGE.failed=!!result.failed; MODEL_PAGE.error=result.error||null;
    MODEL_PAGE.status="";
    renderModelList();
  });
}
/* the list's ◂ goes back where it was opened from (the line's page) */
function closeModelList(){
  if(!MODEL_PAGE.open) return;
  var back=AISCOREFROM||"main";
  MODEL_PAGE.open=false; MODEL_SEQ++;
  aiPage(back); AISCOREFROM="main";
  renderAi(); sfx("tap");
}
/* leaving the whole AI page puts everything back to the lines list */
function resetModelPage(){
  if(!MODEL_PAGE.open) return;
  MODEL_PAGE.open=false; MODEL_SEQ++;
  aiPage("main"); AISCOREFROM="main";
}
/* Choosing a row only fills the line page's field (the default row empties it): nothing is written until 保存,
   so looking around can never change the document. */
function chooseModelRow(row){
  var field=MODEL_PAGE.field, value=row.def ? "" : row.id, el=$(modelFieldId(field));
  if(el) el.value=value;
  if(field==="model"){ AIM=value; AIMIN=AILINE; } else { AIVM=value; AIVMIN=AILINE; }
  var back=AISCOREFROM||"main";
  MODEL_PAGE.open=false; MODEL_SEQ++;
  aiPage(back); AISCOREFROM="main";
  renderAi(); sfx("ok");
}
$("set-ai-model-pick").onclick=function(){ openModelList("model"); };
$("set-ai-score-model").onclick=function(){ openModelList("vmodel"); };
$("set-ai-model-back").onclick=closeModelList;
$("set-ai-model-search").addEventListener("input",function(){
  MODEL_QUERY=this.value; MODEL_FOCUS=0; renderModelList();
});
/* The model chooser is a normal settings list: arrows move its focus, A chooses, and B returns. The search box keeps
   its own keys: Escape clears it (then leaves), ArrowDown drops the ring onto the first row. */
document.addEventListener("keydown",function(e){
  if(!MODEL_PAGE.open || $("v-set-ai").hidden || e.defaultPrevented) return;
  var t=e.target||{}, key=e.key, search=$("set-ai-model-search"), items=$("set-ai-model-list").children, n=items.length;
  if(t===search){
    if(key==="Escape"){
      if(search.value){ search.value=""; MODEL_QUERY=""; MODEL_FOCUS=0; renderModelList(); }
      else closeModelList();
      e.preventDefault();
    } else if(key==="ArrowDown" && n){
      if(search.blur) search.blur();
      MODEL_FOCUS=0; modelFocusPaint();
      e.preventDefault();
    }
    return;
  }
  if(/^(INPUT|TEXTAREA)$/.test(t.nodeName)) return;
  if(key==="ArrowUp" || key==="ArrowLeft"){ if(!n) return; MODEL_FOCUS=(MODEL_FOCUS+n-1)%n; modelFocusPaint(); }
  else if(key==="ArrowDown" || key==="ArrowRight"){ if(!n) return; MODEL_FOCUS=(MODEL_FOCUS+1)%n; modelFocusPaint(); }
  else if(key==="x" || key==="X" || key==="Enter"){ if(items[MODEL_FOCUS]) items[MODEL_FOCUS].click(); e.preventDefault(); return; }
  else if(key==="z" || key==="Z" || key==="Escape"){ closeModelList(); e.preventDefault(); return; }
  else return;
  e.preventDefault();
});
/* ---------- the lines' pages: the list, a provider, one line, one use (the model list has its page above) ---------- */
var AI_PAGE_IDS={main:"set-ai-main", add:"set-ai-add", ollama:"set-ai-ollama", line:"set-ai-line", use:"set-ai-use", model:"set-ai-model-page",
  usage:"set-ai-usage", app:"set-ai-app"};
/* exactly one sub-page of v-set-ai is visible at a time */
function aiPage(name){
  if(name!=="line") AIDELARMED=false;
  if(name!=="ollama") OLL.seq++;  /* a search or a round of loading under way stops here */
  var k;
  for(k in AI_PAGE_IDS) if(Object.prototype.hasOwnProperty.call(AI_PAGE_IDS,k)){
    var el=$(AI_PAGE_IDS[k]); if(el) el.hidden=k!==name;
  }
  AIPAGE=name; AIFOCUS=0;
  /* each page starts at its top: the click that opened it may have scrolled the previous one */
  var view=$("v-set-ai"); if(view) view.scrollTop=0;
  if(name!=="line" && document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.nodeName)) document.activeElement.blur();
}
function curLine(){ return AILINE ? AL.find(AI.st,AILINE) : null; }
function lineProvider(l){ return l ? window.LopdaAI.provider(l.provider) : null; }
/* the provider whose line page is open: a saved line's, or the one a new line will be */
function pageProvider(){
  var l=curLine();
  return l ? lineProvider(l) : (AIPROV ? window.LopdaAI.provider(AIPROV) : null);
}
function aiFocusPaint(){
  for(var i=0;i<AIFOCUSABLES.length;i++) AIFOCUSABLES[i].classList.toggle("focus",i===AIFOCUS);
}
function aiSetFocus(list){
  AIFOCUSABLES=list;
  if(AIFOCUS>=list.length) AIFOCUS=0;
  aiFocusPaint();
}
function aiBackToMain(){
  AILINE=""; AIPROV=""; AILINEMSG="";
  aiPage("main"); renderAi(); sfx("tap");
}
function aiBack(){
  if(AIPAGE==="model"){ closeModelList(); return; }
  if(AIPAGE==="ollama"){ aiPage("add"); renderAi(); sfx("tap"); return; }
  if(AIPAGE==="app"){ AIAPP=""; aiPage("usage"); renderAi(); sfx("tap"); return; }
  if(AIPAGE!=="main"){ aiBackToMain(); return; }
  sfx("tap"); openSettings();
}
/* the last real request's result, for a line's second row */
function aiLineStatus(l){
  if(!lineProvider(l)) return tr("ai.st.unknown");
  if(!l.on) return tr("ai.st.off");
  if(lineProvider(l).custom && !l.model) return tr("ai.st.nomodel");
  var last=l.last;
  if(last && last.ok) return tr("ai.st.ok",{at:LP.fmt(last.at)});
  if(last && last.code){
    var known={key:1,credit:1,busy:1,server:1,http:1,offline:1,timeout:1,empty:1,region:1,hidden:1,cors:1,model:1,page:1,mixed:1,lna:1,down:1,memory:1,long:1};
    return tr("ai.st."+(known[last.code]?last.code:"http"));
  }
  return tr("ai.st.new");
}
/* the row in Settings: unreadable, a newer document, nothing on, the one line's name, or the count */
function aiRowText(){
  if(AI.readFailed) return tr("ai.row.readfail");
  if(AI.st.newer) return tr("ai.row.newer");
  var on=AL.onLines(AI.st);
  if(!on.length) return tr("ai.row.off");
  if(on.length===1) return lineName(on[0])+" ›";
  return tr("ai.row.n",{n:on.length});
}
/* the switch changes the line only: tapping it never opens the line's page */
function toggleAiLine(id,on){
  if(!aiWritable()){ renderAi(); sfx("err"); return; }
  AL.setOn(AI.st,id,on); saveAiDoc(); aiChanged(); sfx("ok");
}
function openAiLine(id){
  if(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.nodeName)) document.activeElement.blur();
  AILINE=id; AIPROV=""; AILINEMSG=""; AIDELARMED=false; AIMIN=null; AIVMIN=null; AIUIN=null; AIK=AIKIN=null;
  aiPage("line"); renderAi(); sfx("tap");
}
/* a new line: nothing is added until 保存 */
function openAiProvider(id){
  var p=window.LopdaAI.provider(id); if(!p) return;
  if(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.nodeName)) document.activeElement.blur();
  AILINE=""; AIPROV=id; AILINEMSG=""; AIDELARMED=false; AIMIN=null; AIVMIN=null; AIUIN=null; AIK=AIKIN=null;
  aiPage("line"); renderAi(); sfx("tap");
}
function openAiUse(use){ AIUSE=use; aiPage("use"); renderAi(); sfx("tap"); }

function renderAiMain(){
  var bad=AI.readFailed ? "ai.readfail" : AI.st.newer ? "ai.newer" : "";
  $("set-ai-state").textContent=bad ? tr(bad) : AI.st.lines.length ? "" : tr("ai.off");
  var ul=$("set-ai-lines"), focus=[];
  ul.textContent="";
  AI.st.lines.forEach(function(l){
    var li=document.createElement("li");
    li.setAttribute("role","button"); li.setAttribute("tabindex","0");
    var top=document.createElement("div"); top.className="set-ai-top";
    var mark=document.createElement("span"); mark.className="set-ai-mark"; mark.setAttribute("aria-hidden","true");
    mark.textContent=l.on ? "▣" : "□";
    var name=document.createElement("span"); name.className="set-ai-name"; name.textContent=lineName(l);
    var key=document.createElement("span"); key.className="set-ai-key"; key.textContent=l.key ? "…"+l.key.slice(-4) : "";
    var sw=document.createElement("button"); sw.type="button"; sw.className="set-ai-sw"; sw.setAttribute("role","switch");
    sw.setAttribute("aria-checked",l.on ? "true" : "false"); sw.textContent=tr(l.on ? "ai.sw.on" : "ai.sw.off");
    sw.disabled=!lineProvider(l);
    sw.onclick=function(ev){ if(ev && ev.stopPropagation) ev.stopPropagation(); toggleAiLine(l.id,!l.on); };
    top.appendChild(mark); top.appendChild(name); top.appendChild(key); top.appendChild(sw);
    var st=document.createElement("small"); st.className="set-ai-status";
    /* "Custom" says little: its host goes first */
    st.textContent=(l.via==="ollama" ? "Ollama · " : l.provider==="custom" && lineSite(l) ? lineSite(l)+" · " : "")+aiLineStatus(l);
    li.appendChild(top); li.appendChild(st);
    li.onclick=function(){ openAiLine(l.id); };
    ul.appendChild(li); focus.push(li);
  });
  focus.push($("set-ai-add-open"));
  var on=AL.onLines(AI.st), uses=$("set-ai-uses");
  /* with one line there is nothing to choose for most programs; the ones the player picks a line for are always here */
  uses.hidden=!on.length;
  $("set-ai-def").hidden=on.length<2;
  if(on.length){
    var def=AL.find(AI.st,AI.st.def);
    $("set-ai-def-value").textContent=(def ? lineName(def) : "")+" ›";
    if(on.length>=2) focus.push($("set-ai-def"));
    var ulu=$("set-ai-use-links"); ulu.textContent="";
    AL.USES.forEach(function(u){
      if(on.length<2 && !AL.own(u)) return;
      var chosen=AI.st.use[u] && AL.find(AI.st,AI.st.use[u].line);
      var li=useRow(u,tr("ai.use."+u),AL.own(u) ? ownWord(u) : chosen && chosen.on ? lineName(chosen) : tr("ai.use.default"),
        AL.own(u) ? function(){ LP.aiPick.open(u); } : function(){ openAiUse(u); });
      ulu.appendChild(li); focus.push(li);
    });
    /* the store apps that say they send personal things: each has a line of its own */
    S.apps.forEach(function(a){
      if(!a.aiSends) return;
      var use="app:"+a.id, row=useRow(use,LP.appName(a),ownWord(use),function(){ LP.aiPick.open(use); });
      ulu.appendChild(row); focus.push(row);
    });
  } else $("set-ai-use-links").textContent="";
  focus.push($("set-ai-usage-open"));
  return focus;
}

function useRow(use,name,word,go){
  var li=document.createElement("li"); li.className="set-ai-use";
  li.setAttribute("role","button"); li.setAttribute("tabindex","0"); li.setAttribute("data-use",use);
  var label=document.createElement("span"); label.className="set-ai-name"; label.textContent=name;
  var value=document.createElement("span"); value.className="set-ai-value"; value.textContent=word+" ›";
  li.appendChild(label); li.appendChild(value); li.onclick=go;
  return li;
}
/* where a program that sends the player's own words stands, in a word or two: its line, 不用 AI, or 还没选 */
function ownWord(u){
  if(appOff(u)) return tr("aipick.w.off");
  var c=choiceOf(u);
  return c.line ? lineName(c.line) : tr("aipick.w."+c.state);
}
function renderAiAdd(){
  var ul=$("set-ai-providers"), focus=[];
  ul.textContent="";
  PROV.forEach(function(p){
    /* above 自定义, which takes the same address by hand */
    if(p.custom) renderOllamaRow(ul,focus);
    var li=document.createElement("li");
    li.setAttribute("role","button"); li.setAttribute("tabindex","0"); li.setAttribute("data-provider",p.id);
    var name=document.createElement("span"); name.className="set-ai-name"; name.textContent=p.name[aiLang()] || p.name.en;
    var d=document.createElement("small"); d.className="set-ai-status"; d.textContent=tr("ai.prov."+p.id);
    li.appendChild(name); li.appendChild(d);
    li.onclick=function(){ openAiProvider(p.id); };
    ul.appendChild(li); focus.push(li);
  });
  return focus;
}

/* ---------- Ollama on this computer (decisions.md section 147) ----------
   One row in 添加线路. Pressing it, and nothing before that, asks this computer for its Ollama (the browser asks the player once
   whether the page may); then a list to tick, one line per model, each loaded once so the page can say from measurement
   whether they stay in memory together. When Ollama is there but keeps this page out, the page shows the line to paste for
   this system. OLL.phase: "look" | "list" | "cors" | "lna" | "down" | "none" | "err". */
var OLL={seq:0, phase:"look", list:[], cloud:0, picked:{}, busy:false, res:{}, end:"", copied:false, error:null};
var OLLBASE=window.LopdaAI.cleanBase(window.LopdaAI.OLLAMA).base, OLLOS=AL.ollamaOs(navigator.userAgent);
function ollamaRow(){
  return AL.ollamaRow({ua:navigator.userAgent, touch:navigator.maxTouchPoints||0, https:AIPAGEAT.https, webkit:AIPAGEAT.webkit});
}
function renderOllamaRow(ul,focus){
  var can=ollamaRow();
  if(!can) return;
  var li=document.createElement("li"), name=document.createElement("span"), d=document.createElement("small");
  li.setAttribute("role","button"); li.setAttribute("tabindex","0"); li.setAttribute("data-provider","ollama");
  name.className="set-ai-name"; name.textContent="Ollama";
  d.className="set-ai-status"; d.textContent=tr(can==="yes" ? "ai.prov.ollama" : "ai.prov.ollama.no");
  li.appendChild(name); li.appendChild(d); ul.appendChild(li);
  if(can!=="yes"){ li.className="off"; li.setAttribute("aria-disabled","true"); return; }
  li.onclick=openOllama; focus.push(li);
}
function openOllama(){
  OLL.picked={}; OLL.res={}; OLL.end=""; OLL.list=[];
  aiPage("ollama"); sfx("tap"); lookForOllama();
}
/* quiet: the player came back to this window; what the page says stays until the answer is another */
function lookForOllama(quiet){
  var seq=++OLL.seq;
  OLL.looking=true; OLL.copied=false;
  if(!quiet) OLL.phase="look";
  renderAi();
  AIH.models({provider:"custom", base:OLLBASE, key:"", via:"ollama"}).then(function(json){
    var list=window.LopdaAI.ollamaModels(json);
    return {phase:list.length ? "list" : "none", list:list, cloud:list.cloud};
  },function(e){
    var c=e && e.code;
    return {phase:c==="cors" || c==="lna" || c==="down" ? c : "err", list:[], cloud:0, error:e};
  }).then(function(r){
    if(seq!==OLL.seq) return;
    OLL.looking=false;
    OLL.phase=r.phase; OLL.list=r.list; OLL.cloud=r.cloud; OLL.error=r.error||null;
    renderAi();
  });
}
/* the player ran the line, opened Ollama or pulled a model somewhere else and is back: no need to press 再找一次 */
window.addEventListener("focus",function(){
  if(AIPAGE==="ollama" && !$("v-set-ai").hidden && !OLL.looking && /^(cors|down|none)$/.test(OLL.phase)) lookForOllama(true);
});
function ollamaLines(){ return AI.st.lines.filter(function(l){ return l.via==="ollama" && l.url===OLLBASE && l.on; }); }
function ollamaPicked(){ return OLL.list.filter(function(m){ return OLL.picked[m.id] && !AL.lineTo(AI.st,OLLBASE,m.id); }); }
function fmtSize(n){ return !n ? "" : n<1e9 ? Math.round(n/1e6)+" MB" : (n/1e9).toFixed(1)+" GB"; }
function fmtSec(ms){ return ms<9950 ? (ms/1000).toFixed(1) : String(Math.round(ms/1000)); }
function renderOllama(){
  var ph=OLL.phase, focus=[], ul=$("set-ai-oll-list"), cmd="", n=ollamaPicked().length, site=window.LopdaAI.cleanBase(OLLBASE).host;
  $("set-ai-oll-say").textContent=ph==="look" ? tr("ai.oll.look") : ph==="list" ? tr("ai.oll.pick",{n:OLL.list.length})+(OLL.cloud ? tr("ai.oll.cloud",{n:OLL.cloud}) : "")
    : ph==="cors" ? tr("ai.oll.cors."+OLLOS) : ph==="down" ? tr("ai.oll.down") : ph==="none" ? tr("ai.oll.none")
    : ph==="lna" ? tr("ai.err.lna",{site:site}) : aiErrLine(OLL.error,{provider:"custom", via:"ollama", url:OLLBASE, model:"", key:""});
  if(ph==="cors") cmd=AL.ollamaLetIn(OLLOS,location.origin);
  if(ph==="none") cmd="ollama pull qwen3:4b";
  $("set-ai-oll-cmd").hidden=!cmd; $("set-ai-oll-cmd").textContent=cmd;
  ul.textContent="";
  if(ph==="list") OLL.list.forEach(function(m){
    var have=AL.lineTo(AI.st,OLLBASE,m.id), on=!!(have || OLL.picked[m.id]), res=OLL.res[m.id];
    var li=document.createElement("li"), top=document.createElement("div"), mark=document.createElement("span"),
      name=document.createElement("span"), size=document.createElement("span"), st=document.createElement("small");
    li.setAttribute("role","checkbox"); li.setAttribute("tabindex","0"); li.setAttribute("aria-checked",on ? "true" : "false"); li.setAttribute("data-model",m.id);
    top.className="set-ai-top"; mark.className="set-ai-mark"; mark.setAttribute("aria-hidden","true"); mark.textContent=on ? "▣" : "□";
    name.className="set-ai-name"; name.textContent=m.id;
    size.className="set-ai-key"; size.textContent=fmtSize(m.size);
    st.className="set-ai-status"; st.textContent=res || (have ? tr("ai.oll.have") : [m.params,m.pictures ? tr("ai.oll.see") : ""].filter(Boolean).join(" · "));
    top.appendChild(mark); top.appendChild(name); top.appendChild(size); li.appendChild(top);
    if(st.textContent) li.appendChild(st);
    if(have || OLL.busy) li.setAttribute("aria-disabled","true");
    else li.onclick=function(){ OLL.picked[m.id]=!OLL.picked[m.id]; AIFOCUS=OLL.list.indexOf(m); renderAi(); sfx("tick"); };
    ul.appendChild(li); focus.push(li);
  });
  $("set-ai-oll-note").textContent=OLL.end;
  var go=$("set-ai-oll-go"), copy=$("set-ai-oll-copy"), again=$("set-ai-oll-again");
  go.hidden=ph!=="list" || OLL.busy || !OLL.list.some(function(m){ return !AL.lineTo(AI.st,OLLBASE,m.id); });
  go.textContent=n ? tr("ai.oll.go",{n:n}) : tr("ai.oll.go0"); go.disabled=!n;
  copy.hidden=!cmd; copy.textContent=tr(OLL.copied ? "ai.oll.copied" : "ai.oll.copy");
  again.hidden=ph==="look" || ph==="list"; again.disabled=!!OLL.looking;
  if(!go.hidden) focus.push(go);
  if(cmd) focus.push(copy);
  if(!again.hidden) focus.push(again);
  return focus;
}
/* the ticked models become lines, then every Ollama line is loaded once, one after the other, as a game will */
function connectOllama(){
  var add=ollamaPicked(), seq=OLL.seq, now=Date.now(), slow=0;
  if(!add.length || OLL.busy) return;
  if(!aiWritable()){ OLL.end=tr(AI.st.newer ? "ai.newer" : "ai.readfail"); renderAi(); sfx("err"); return; }
  add.forEach(function(m){
    var l=AL.add(AI.st,"custom","",m.id,now,"",OLLBASE,"ollama");
    if(m.pictures!==null) AL.setEyes(AI.st,l.id,m.id,m.pictures);
  });
  saveAiDoc(); OLL.picked={}; OLL.busy=true; OLL.end=""; OLL.res={};
  var all=ollamaLines();
  function short(l){ return String(l.model).replace(/:latest$/,""); }
  all.forEach(function(l){ OLL.res[short(l)]=tr("ai.oll.wait"); });
  aiChanged(); sfx("ok");
  function stopped(){ if(seq===OLL.seq) return false; OLL.busy=false; return true; }
  function one(i){
    if(stopped()) return;
    var l=all[i], load=0;
    if(!l) return verdict();
    OLL.res[short(l)]=tr("ai.oll.load"); renderAi();
    meterBuiltin("test",{messages:[{role:"user", content:"What is 1+1? Reply with the number only."}], max:200, quick:true, onLoad:function(ms){ load=ms; }},
      function(q){ return askLine(l,q,l.model); }).then(function(t){
      slow=Math.max(slow,load);
      t=t.replace(/[\s\S]*<\/think>/i,"").trim();
      return !AL.checkAnswer("math",t,2) ? tr("ai.oll.wrong",{text:t.slice(0,20)}) : load>=100 ? tr("ai.oll.ok",{s:fmtSec(load)}) : tr("ai.oll.ok0");
    },function(e){ return aiErrLine(e,l); }).then(function(words){
      OLL.res[short(l)]=words;
      if(!stopped()){ renderAi(); one(i+1); }
    });
  }
  function verdict(){
    if(all.length<2){ OLL.busy=false; renderAi(); sfx("ok"); return; }
    AIH.models({provider:"custom", base:OLLBASE, key:"", via:"ollama", loaded:true}).then(function(json){
      var mine={}, n=0;
      all.forEach(function(l){ mine[short(l)]=true; });
      (json && json.models || []).forEach(function(m){ if(mine[String(m.model || m.name).replace(/:latest$/,"")]) n++; });
      return n;
    },function(){ return 0; }).then(function(n){
      if(stopped()) return;
      OLL.busy=false;
      OLL.end=!n ? "" : n>=all.length ? tr("ai.oll.fit",{n:n}) : tr("ai.oll.swap",{n:n, s:fmtSec(slow)});
      renderAi(); sfx("ok");
    });
  }
  one(0);
}
$("set-ai-oll-go").onclick=connectOllama;
$("set-ai-oll-again").onclick=function(){ sfx("tap"); lookForOllama(); };
$("set-ai-oll-back").onclick=function(){ aiPage("add"); renderAi(); sfx("tap"); };
$("set-ai-oll-copy").onclick=function(){
  var text=$("set-ai-oll-cmd").textContent, p=null;
  try{ if(navigator.clipboard && navigator.clipboard.writeText) p=navigator.clipboard.writeText(text); }catch(e){ p=null; }
  (p || Promise.reject()).then(function(){ OLL.copied=true; renderAi(); sfx("ok"); },function(){
    /* no clipboard here: the line is selected, ready for the keyboard's copy */
    try{ var r=document.createRange(), s=getSelection(); r.selectNodeContents($("set-ai-oll-cmd")); s.removeAllRanges(); s.addRange(r); }catch(e){}
    sfx("err");
  });
};

/* what the address means for the player: a stranger's service, their own computer, or their own network */
function paintAiNear(own){
  var by=own ? window.LopdaAI.cleanBase($("set-ai-url").value).near || "" : "", l=curLine();
  $("set-ai-url-hint").textContent=tr(by ? "ai.url."+by : "ai.url.warn");
  if(by && !(l && l.key)) $("set-ai-key").placeholder=tr("ai.key.near");
  if(own) $("set-ai-model-hint").textContent=tr(by ? "ai.model.near" : "ai.model.own");
}
function renderAiLine(){
  var l=curLine(), prov=l ? lineProvider(l) : (AIPROV ? window.LopdaAI.provider(AIPROV) : null);
  $("set-ai-line-title").textContent=l ? lineName(l) : (prov ? (prov.name[aiLang()] || prov.name.en) : "");
  $("set-ai-key").placeholder=(l && l.key) ? tr("ai.key.saved",{key:l.key.slice(-4)}) : prov ? (prov.keyHint || "sk-")+"…" : tr("ai.key.ph");
  var own=!!(prov && prov.custom);
  /* an Ollama line has its address from the page that made it and needs no key: only its model is left to change */
  var oll=!!(l && l.via==="ollama");
  $("set-ai-url-row").hidden=$("set-ai-url-hint").hidden=!own || oll;
  $("set-ai-key-row").hidden=oll;
  if(AIUIN!==AILINE){ AIUIN=AILINE; AIU=l && l.url || ""; }
  if(document.activeElement!==$("set-ai-url")) $("set-ai-url").value=own ? AIU : "";
  if(AIKIN!==aiDraftOwner()) AIK=AIKIN=null;
  if(document.activeElement!==$("set-ai-key")) $("set-ai-key").value=AIK ? AIK : (l && l.key) ? KEPT : "";
  if(AIMIN!==AILINE){ AIMIN=AILINE; AIM=l ? l.model : ""; }
  if(document.activeElement!==$("set-ai-model")) $("set-ai-model").value=AIM;
  $("set-ai-model").placeholder=prov ? prov.model : "";
  $("set-ai-model-hint").textContent=!prov ? "" : own ? tr("ai.model.own") : (prov.id==="openrouter" ? tr("ai.model.hint") : tr("ai.model.def",{model:prov.model}));
  paintAiNear(own);
  /* a line that cannot see has no pictures to read: no field, no list. Every provider with a model list gets a 从列表选
     row under each field; the ones that want a key stay greyed until this line has one saved. */
  /* a custom line has one model for both: address, key and model are all it asks for */
  var seeing=!!(prov && prov.vision && !own), canList=canListModels(prov);
  var needKey=canList && prov.id!=="openrouter" && !AL.ready(l,prov);
  $("set-ai-vmodel-row").hidden=!seeing;
  $("set-ai-vmodel-hint").hidden=!seeing;
  if(AIVMIN!==AILINE){ AIVMIN=AILINE; AIVM=l ? l.visionModel : ""; }
  if(document.activeElement!==$("set-ai-vmodel")) $("set-ai-vmodel").value=AIVM;
  $("set-ai-vmodel").placeholder=prov ? (prov.id==="openrouter" ? SCORE_PAGES.DEFAULT_MODEL : prov.visionModel) : "";
  aiPickRow($("set-ai-model-pick"),canList,needKey);
  aiPickRow($("set-ai-score-model"),canList && seeing,needKey);
  $("set-ai-list-needkey").hidden=!needKey || !!(own && window.LopdaAI.cleanBase(AIU).near);
  $("set-ai-model-pick-value").textContent=modelPickLabel("model",prov);
  $("set-ai-score-model-value").textContent=modelPickLabel("vmodel",prov);
  $("set-ai-line-state").textContent=AILINEMSG;
  $("set-ai-test").hidden=!l; $("set-ai-del").hidden=!l;
  $("set-ai-del").textContent=tr(AIDELARMED ? "ai.del.sure" : "ai.del");
  var focus=[$("set-ai-save")];
  if(l){ focus.push($("set-ai-test")); focus.push($("set-ai-del")); }
  if(!$("set-ai-model-pick").hidden && !needKey) focus.push($("set-ai-model-pick"));
  if(seeing) focus.push($("set-ai-vmodel"));
  if(!$("set-ai-score-model").hidden && !needKey) focus.push($("set-ai-score-model"));
  return focus;
}
/* a pick row: hidden for a provider with no model list, greyed (and never opened) until the line has a saved key */
function aiPickRow(el,shown,disabled){
  el.hidden=!shown;
  el.classList.toggle("off",!!disabled);
  if(disabled) el.setAttribute("aria-disabled","true"); else el.removeAttribute("aria-disabled");
}

function aiUseRow(labelText,secondText,disabled,current,go,extra){
  var li=document.createElement("li");
  li.setAttribute("role","radio"); li.setAttribute("tabindex","0");
  li.setAttribute("aria-checked",current ? "true" : "false");
  if(disabled){ li.setAttribute("aria-disabled","true"); li.className="off"; }
  else if(current) li.className="on";
  if(extra) li.className+=(li.className ? " " : "")+extra;
  var top=document.createElement("div"); top.className="set-ai-top";
  var name=document.createElement("span"); name.className="set-ai-name"; name.textContent=labelText;
  top.appendChild(name); li.appendChild(top);
  if(secondText){ var st=document.createElement("small"); st.className="set-ai-status"; st.textContent=secondText; li.appendChild(st); }
  li.onclick=function(){ if(disabled){ sfx("err"); return; } go(); };
  return li;
}
function renderAiUse(){
  var use=AIUSE;
  $("set-ai-use-title").textContent=use==="def" ? tr("ai.def") : tr("ai.use."+use);
  var ul=$("set-ai-use-list"), focus=[], on=AL.onLines(AI.st);
  ul.textContent="";
  var chosen=use==="def" ? AI.st.def : (AI.st.use[use] && AI.st.use[use].line || "");
  var chosenLine=chosen ? AL.find(AI.st,chosen) : null;
  var chosenProv=chosenLine ? lineProvider(chosenLine) : null;
  var valid=!!(chosenLine && chosenLine.on && (use!=="score" || (chosenProv && chosenProv.vision)));
  if(use!=="def"){
    var d=aiUseRow(tr("ai.use.followdef"),"",false,!valid,function(){ chooseUseLine(""); },"set-ai-follow");
    ul.appendChild(d); focus.push(d);
  }
  on.forEach(function(l){
    var p=lineProvider(l), dis=use==="score" && !(p && p.vision);
    /* each line is one key: its last four characters say which, as in the lines list */
    var keyHint=(l.via==="ollama" ? "Ollama · " : l.provider==="custom" && lineSite(l) ? lineSite(l)+" · " : "")+(l.key ? "…"+l.key.slice(-4) : "");
    var li=aiUseRow(lineName(l), dis ? keyHint+(keyHint ? " · " : "")+tr("ai.novision") : keyHint, dis, valid && !dis && l.id===chosen,
      function(){ chooseUseLine(l.id); });
    ul.appendChild(li); focus.push(li);
  });
  /* the ring starts on the choice, as in the score model list, not on the first row */
  if(AIPAGE==="use" && focus.length){
    var at=0;
    for(var i=0;i<focus.length;i++) if(focus[i].classList.contains("on")){ at=i; break; }
    AIFOCUS=at;
  }
  return focus;
}
function chooseUseLine(id){
  if(!aiWritable()){ renderAi(); sfx("err"); return; }
  if(AIUSE==="def") AL.setDef(AI.st,id);
  else AL.choose(AI.st,AIUSE,id);
  saveAiDoc();
  aiPage("main"); aiChanged(); sfx("ok");
}

/* ---------- the usage page and one store app's budgets (decisions.md section 118) ---------- */
var AIAPP="", AIAPPMSG="";
/* a token count the way the page says it: 万 in Chinese, k and M in English */
function fmtTok(n){
  n=Math.max(0,Math.round(n||0));
  if(aiLang()==="zh") return n<10000 ? String(n) : (Math.round(n/1000)/10)+" 万";
  return n<1000 ? String(n) : n<1e6 ? (Math.round(n/100)/10)+"k" : (Math.round(n/1e5)/10)+"M";
}
function whoName(who){
  if(who.indexOf("app:")===0){
    var id=who.slice(4), a=appBy(id);
    return a ? LP.appName(a) : id;
  }
  if(who==="test") return tr("ai.usage.test");
  return AL.USES.indexOf(who)>=0 ? tr("ai.use."+who) : tr("ai.usage.other");
}
/* the store apps the page lists: every installed app that asks for "ai", and any app that spent this month */
function aiAppIds(){
  var ids=[];
  S.apps.forEach(function(a){ if(a.permissions && a.permissions.indexOf("ai")>=0 && ids.indexOf(a.id)<0) ids.push(a.id); });
  AG.rows(MET.led,Date.now()).forEach(function(r){ if(r.who.indexOf("app:")===0 && ids.indexOf(r.who.slice(4))<0) ids.push(r.who.slice(4)); });
  return ids;
}
function aiUsageRowText(){
  if(MET.failed) return tr("ai.usage.readfail")+" ›";
  var t=0;
  AG.rows(MET.led,Date.now()).forEach(function(r){ t+=r.month["in"]+r.month.out; });
  return tr("ai.usage.month",{n:fmtTok(t)})+" ›";
}
function plainRow(main,second,go){
  var li=document.createElement("li");
  if(go){ li.setAttribute("role","button"); li.setAttribute("tabindex","0"); li.onclick=go; }
  var top=document.createElement("div"); top.className="set-ai-top";
  var name=document.createElement("span"); name.className="set-ai-name"; name.textContent=main;
  top.appendChild(name); li.appendChild(top);
  if(second){ var st=document.createElement("small"); st.className="set-ai-status"; st.textContent=second; li.appendChild(st); }
  return li;
}
function renderAiUsage(){
  var now=Date.now(), rows=AG.rows(MET.led,now), focus=[], total=0;
  rows.forEach(function(r){ total+=r.month["in"]+r.month.out; });
  $("set-ai-usage-sum").textContent=MET.failed ? tr("ai.usage.readfail") : !MET.loaded ? "" :
    rows.length ? tr("ai.usage.sum",{n:fmtTok(total), m:AG.monthKey(now)}) : tr("ai.usage.none");
  var ul=$("set-ai-usage-list"); ul.textContent="";
  rows.forEach(function(r){
    var month=r.month["in"]+r.month.out, today=r.today["in"]+r.today.out;
    ul.appendChild(plainRow(whoName(r.who), tr(r.month.est ? "ai.usage.line.est" : "ai.usage.line",
      {month:fmtTok(month), today:fmtTok(today), calls:r.month.calls})));
  });
  var ua=$("set-ai-usage-apps"); ua.textContent="";
  var ids=aiAppIds();
  if(!ids.length) ua.appendChild(plainRow(tr("ai.usage.noapps"),"",null));
  ids.forEach(function(id){
    var L=AG.limitsFor(MET.budget,id), l=AG.left(MET.led,MET.budget,id,"",null,now);
    var second=L.off || appNo(id) ? tr("ai.app.isoff") : tr("ai.app.left",{day:fmtTok(l.day), month:fmtTok(l.month)});
    var li=plainRow(whoName("app:"+id),second,function(){ openAiApp(id); });
    ua.appendChild(li); focus.push(li);
  });
  var all=$("set-ai-budget-all");
  if(document.activeElement!==all) all.value=MET.budget.all!=null ? String(Math.round(MET.budget.all/10000)) : "";
  all.placeholder=String(AG.DEFAULTS.all/10000);
  focus.push(all, $("set-ai-budget-all-save"));
  return focus;
}
/* did the player answer 不用 AI on this app's sheet? */
function appNo(id){ return !!saidBy(id) && choiceOf("app:"+id).state==="off"; }
/* is this use a store app whose AI is switched off on its own page? */
function appOff(use){ return use.indexOf("app:")===0 && AG.limitsFor(MET.budget,use.slice(4)).off; }
function openAiApp(id){ AIAPP=id; AIAPPMSG=""; aiPage("app"); renderAi(); sfx("tap"); }
var APP_FIELDS=[["game","set-ai-app-game"],["day","set-ai-app-day"],["month","set-ai-app-month"]];
function renderAiApp(){
  var id=AIAPP;
  if(!id) return [];
  var L=AG.limitsFor(MET.budget,id), mine=MET.budget.apps[id] || {}, now=Date.now();
  var today=AG.spentBy(MET.led,"app:"+id,AG.dayKey(now)), month=AG.spentBy(MET.led,"app:"+id,AG.monthKey(now));
  $("set-ai-app-title").textContent=whoName("app:"+id);
  var no=L.off || appNo(id);
  $("set-ai-app-on").setAttribute("aria-checked",no ? "false" : "true");
  $("set-ai-app-on-value").textContent=tr(no ? "ai.app.offv" : "ai.app.onv");
  $("set-ai-app-used").textContent=tr("ai.app.used",{today:fmtTok(today), month:fmtTok(month)});
  APP_FIELDS.forEach(function(f){
    var el=$(f[1]);
    if(document.activeElement!==el) el.value=mine[f[0]]!=null ? String(Math.round(mine[f[0]]/10000)) : "";
    el.placeholder=String(AG.DEFAULTS[f[0]]/10000);
  });
  $("set-ai-app-state").textContent=AIAPPMSG;
  return [$("set-ai-app-on"),$("set-ai-app-game"),$("set-ai-app-day"),$("set-ai-app-month"),$("set-ai-app-save"),$("set-ai-app-reset")];
}
/* a field in 万 tokens: empty is the default (null); anything else a whole number, or false when it is not one */
function wanField(el){
  var v=el.value.trim();
  if(!v) return null;
  if(!/^\d{1,6}$/.test(v)) return false;
  return +v*10000;
}
$("set-ai-usage-open").onclick=function(){ aiPage("usage"); if(MET.failed) readMeter(); renderAi(); sfx("tap"); };
$("set-ai-usage-back").onclick=aiBackToMain;
$("set-ai-app-back").onclick=function(){ AIAPP=""; aiPage("usage"); renderAi(); sfx("tap"); };
$("set-ai-budget-all-save").onclick=function(){
  var v=wanField($("set-ai-budget-all"));
  if(v===false || !MET.loaded){ sfx("err"); return; }
  MET.budget.all=v; saveBudget(); $("set-ai-budget-all").blur(); renderAi(); sfx("ok");
};
$("set-ai-app-on").onclick=function(){
  if(!MET.loaded || !AIAPP){ sfx("err"); return; }
  /* 不用 AI was the player's answer on the sheet: on again means picking a line there */
  if(appNo(AIAPP)){ LP.aiPick.open("app:"+AIAPP); return; }
  var a=MET.budget.apps[AIAPP] || (MET.budget.apps[AIAPP]={});
  if(a.off){ delete a.off; } else { a.off=true; GATE.stopApp(AIAPP); }
  saveBudget(); renderAi(); sfx("ok");
};
$("set-ai-app-save").onclick=function(){
  if(!MET.loaded || !AIAPP){ sfx("err"); return; }
  var a=MET.budget.apps[AIAPP] || {}, bad=false, vals={};
  APP_FIELDS.forEach(function(f){ var v=wanField($(f[1])); if(v===false) bad=true; vals[f[0]]=v; });
  if(bad){ AIAPPMSG=tr("ai.app.bad"); renderAi(); sfx("err"); return; }
  APP_FIELDS.forEach(function(f){ if(vals[f[0]]==null) delete a[f[0]]; else a[f[0]]=vals[f[0]]; });
  MET.budget.apps[AIAPP]=a; saveBudget();
  AIAPPMSG=tr("ai.app.saved"); APP_FIELDS.forEach(function(f){ $(f[1]).blur(); }); renderAi(); sfx("ok");
};
$("set-ai-app-reset").onclick=function(){
  if(!MET.loaded || !AIAPP){ sfx("err"); return; }
  delete MET.budget.apps[AIAPP]; saveBudget();
  AIAPPMSG=tr("ai.app.isreset"); renderAi(); sfx("ok");
};

/* redraws every sub-page from AI.st, so whichever one is open is current after any change; msg is the line page's status */
function renderAi(msg){
  if(typeof msg==="string") AILINEMSG=msg;
  var focus={main:renderAiMain(), add:renderAiAdd(), ollama:renderOllama(), line:renderAiLine(), use:renderAiUse(), usage:renderAiUsage(), app:renderAiApp()};
  $("set-ai-usage-value").textContent=aiUsageRowText();
  $("set-ai-open").textContent=aiRowText();
  if(AIPAGE!=="model") aiSetFocus(focus[AIPAGE] || []);
}
/* a read that failed is tried again whenever the page opens; it always opens on the list */
function openAiMain(){
  sfx("tap"); AILINE=""; AIPROV=""; AIUSE=""; AILINEMSG=""; AIDELARMED=false;
  aiPage("main"); show("set-ai"); if(AI.readFailed) readAi(); renderAi();
}
$("set-ai-row").onclick=openAiMain;
/* PAD.ai.openSettings() (runtime 1.22.1, SPEC.md 6.12): a store app with "ai" opens this page straight away, so a player
   with no line finds it in one tap. The page's back key then goes back into the app, started again (it reads the new
   state on start); HOME goes home as ever. Leaving the page any other way forgets the way back. */
var AIRETURN=null;
LP.openAiSettings=function(back){ openAiMain(); AIRETURN=typeof back==="function" ? back : null; };
$("set-ai-back").onclick=function(){
  resetModelPage(); sfx("tap");
  var r=AIRETURN; AIRETURN=null;
  if(r){ r(); return; }
  openSettings();
};
$("set-ai-add-open").onclick=function(){ aiPage("add"); renderAi(); sfx("tap"); };
$("set-ai-add-back").onclick=aiBackToMain;
$("set-ai-line-back").onclick=aiBackToMain;
$("set-ai-use-back").onclick=aiBackToMain;
$("set-ai-def").onclick=function(){ openAiUse("def"); };

function saveAi(){
  if(!aiWritable()){ renderAi(); sfx("err"); return; }
  var v=$("set-ai-key").value.trim(), key=v===KEPT ? "" : v, model=$("set-ai-model").value.trim(), l=curLine();
  var prov=l ? lineProvider(l) : (AIPROV ? window.LopdaAI.provider(AIPROV) : null);
  /* a blind provider has no field to read: leave whatever an older line carries alone */
  var vmodel=prov && prov.vision && !prov.custom ? $("set-ai-vmodel").value.trim() : undefined;
  var own=!!(prov && prov.custom), url="", fresh=false;
  if(own){
    var at=window.LopdaAI.cleanBase($("set-ai-url").value);
    if(at.err){ renderAi(tr("ai.url."+at.err)); sfx("err"); return; }
    url=at.base;
    /* a key belongs to the host it was typed for: a line that moves to another host wants its key again */
    var moved=!!(l && l.key && !key && window.LopdaAI.cleanBase(l.url).host!==at.host);
    /* near the player no key is needed, so the old one is dropped instead: it never goes to another host */
    if(moved && at.near) key=null;
    else if(moved){ renderAi(tr("ai.url.newkey",{host:at.host})); sfx("err"); return; }
    /* the first model of a line saved without one: it is tried like a new line */
    fresh=!!(l && !l.model && model);
    if(!at.near && !key && !(l && l.key)){ renderAi(tr("ai.nokey")); sfx("err"); return; }
    if(l && (l.url!==url || key)) delete OTHER_MODELS[l.id];
  }
  if(l && l.via==="ollama"){
    /* these lines are called by their model: two of one name could not be told apart */
    var twin=model && AL.lineTo(AI.st,l.url,model);
    if(twin && twin!==l){ renderAi(tr("ai.oll.twin",{model:model})); sfx("err"); return; }
  }
  if(l){
    AL.edit(AI.st,l.id,key,model,vmodel,url); saveAiDoc(); AILINEMSG=own && !l.model ? tr("ai.own.nomodel") : "";
    AIU=l.url || ""; AIUIN=l.id;
    AIM=l.model || ""; AIMIN=l.id; AIVM=l.visionModel || ""; AIVMIN=l.id; AIK=AIKIN=null;
    $("set-ai-key").blur(); aiChanged(); sfx("ok");
    if(fresh) runAiTest(); else if(own) pickNearModel(l);
    return;
  }
  if(!prov){ renderAi(); sfx("err"); return; }
  if(!key && !(own && at.near)){ renderAi(tr("ai.nokey")); sfx("err"); return; }
  l=AL.add(AI.st,prov.id,key,model,Date.now(),vmodel || "",url);
  AILINE=l.id; AIPROV=""; AILINEMSG=own && !model ? tr("ai.own.nomodel") : ""; AIU=l.url || ""; AIUIN=l.id; AIM=l.model || ""; AIMIN=l.id; AIVM=l.visionModel || ""; AIVMIN=l.id; AIK=AIKIN=null;
  $("set-ai-key").blur();
  saveAiDoc();
  aiChanged(); sfx("ok");
  /* a new line is tried on the spot: a failure still keeps it, with the reason in its status line. A custom line without
     a model waits for one: its list can be asked now that its key is saved */
  if(!own || model) runAiTest(); else pickNearModel(l);
}
/* a model near by and no name typed: its own list opens at once, so nobody has to know what it is called */
function pickNearModel(l){ if(!l.model && lineNear(l)) openModelList("model"); }
$("set-ai-save").onclick=saveAi;
$("set-ai-key").addEventListener("focus",function(){ if(this.value===KEPT) this.value=""; });
$("set-ai-key").addEventListener("blur",function(){ var l=curLine(); if(!this.value && l && l.key) this.value=KEPT; });
/* the line page's owner of a key draft: the saved line, or the provider of a line not yet added */
function aiDraftOwner(){ return AILINE ? "line:"+AILINE : "new:"+AIPROV; }
$("set-ai-key").addEventListener("input",function(){
  var v=this.value.trim();
  if(v && v!==KEPT){ AIK=this.value; AIKIN=aiDraftOwner(); } else AIK=AIKIN=null;
});
/* what is typed stays a draft until 保存, even when the line's status redraws the page; the pick rows follow it */
$("set-ai-vmodel").addEventListener("input",function(){
  AIVM=this.value; AIVMIN=AILINE;
  $("set-ai-score-model-value").textContent=modelPickLabel("vmodel",pageProvider());
});
$("set-ai-url").addEventListener("input",function(){
  var l=curLine();
  AIU=this.value; AIUIN=AILINE;
  if(!(l && l.key)) $("set-ai-key").placeholder="sk-…";
  paintAiNear(true);
  $("set-ai-list-needkey").hidden=AL.ready(l,lineProvider(l)) || !!window.LopdaAI.cleanBase(AIU).near;
});
$("set-ai-model").addEventListener("input",function(){
  AIM=this.value; AIMIN=AILINE;
  $("set-ai-model-pick-value").textContent=modelPickLabel("model",pageProvider());
});
/* a capital letter drawn large on a small white picture: the vision step of the line test, and what it should read */
function aiTestPicture(){
  var letters="ACEFHKMNPRTWXY", ch=letters.charAt(Math.floor(Math.random()*letters.length));
  var cv=document.createElement("canvas"), g;
  cv.width=cv.height=96;
  g=cv.getContext("2d");
  g.fillStyle="#fff"; g.fillRect(0,0,96,96);
  g.fillStyle="#000"; g.font="bold 64px sans-serif"; g.textAlign="center"; g.textBaseline="middle";
  g.fillText(ch,48,48);
  var url=cv.toDataURL("image/jpeg",0.9);
  cv.width=cv.height=1;
  return {letter:ch, url:url};
}
/* what can be told about the failure besides our own words, for the test only, so a screenshot says enough: the HTTP
   status, or that the browser gave none, and what the service itself said in one short line. Keys (whole or half hidden)
   and addresses are cut out of it: people pass these screenshots on. */
function said(e,l){
  var t=String(e && e.said || "").replace(/\s+/g," ").trim(), host=l.provider==="custom" ? lineSite(l) : "";
  if(l.key) t=t.split(l.key).join("…");
  t=t.replace(/\b(sk|key)-[\w*.\-]+/gi,"…").replace(/https?:\/\/[^\s"'<>)）]+/gi,"…");
  if(host) t=t.split(host).join("…");
  var out=[e && e.status ? tr("ai.t.status",{n:e.status}) : tr("ai.t.nostatus")];
  if(t) out.push(tr("ai.t.said",{text:t.length>120 ? t.slice(0,120)+"…" : t}));
  return out;
}
/* The words went through and the same line refused the picture: most likely a model that cannot see. Only when the picture
   went to the same model (another name may simply be wrong) or the service speaks of pictures; no credit, busy, no answer
   and the like keep their own reason. */
function blindModel(e,same){
  var c=e && e.code;
  if(saysBlind(e)) return true;
  return same && (c==="http" || c==="hidden");
}
/* the service itself speaks of pictures in its refusal, and not of one being too large or damaged */
function saysBlind(e){
  var c=e && e.code, t=String(e && e.said || "");
  return (c==="http" || c==="server" || c==="model") && /image|vision|visual|multi-?modal|图片|图像|看图|多模态/i.test(t) && !/too (large|big|many)|exceed|decod|corrupt|过大|超过/i.test(t);
}
/* What is known about a line and pictures: "yes" | "no" | "maybe" (ailines.js eyes), and what a refused picture told us
   since this page opened. The refusal is not written down: the service may have meant something else, and the line test is
   the way to say so. */
var BLIND={};
function visionModelOf(l){ return AL.modelFor(AI.st,"score",l,PROV,SCORE_PAGES.DEFAULT_MODEL) || ""; }
function lineSees(l){
  if(!l) return "no";
  var m=visionModelOf(l);
  return BLIND[l.id+" "+(l.url||"")+" "+m] ? "no" : AL.eyes(l,m,PROV);
}
function noteEyes(l,model,ok){
  delete BLIND[l.id+" "+(l.url||"")+" "+model];
  if(AL.setEyes(AI.st,l.id,model,ok)) saveAiDoc();
}
function runAiTest(){
  var b=$("set-ai-test"), l=curLine();
  if(!l || b.disabled) return;
  if(l.provider==="custom" && !l.model){ renderAi(tr("ai.own.nomodel")); sfx("err"); return; }
  b.disabled=true; renderAi(tr("ai.testing")); sfx("tap");
  var used="", prov=lineProvider(l), id=l.id;
  function model(){ return used || l.model || (prov ? prov.model : window.LopdaAI.MODEL); }
  function done(parts,ok){
    if(AILINE===id){ AILINEMSG=parts.join("\n"); renderAi(); }
    sfx(ok ? "ok" : "err"); b.disabled=false;
  }
  /* the line test is metered too, as "test": it can cost up to 2 x 2048 tokens on a model that thinks */
  meterBuiltin("test",{messages:[{role:"user", content:"What is 1+1? Reply with the number only."}], max:2048, onModel:function(m){ used=m; }},
    function(q){ return askLine(l,q,l.model); }).then(function(t){
    var textOk=AL.checkAnswer("math",t,2),
      textPart=textOk ? tr("ai.t.text.ok",{model:model()}) : tr("ai.t.text.bad",{text:t.trim().slice(0,40)});
    if(!prov || !prov.vision){ done([tr(textOk ? "ai.t.ok" : "ai.t.some"), textPart], textOk); return; }
    var pic=aiTestPicture();
    var vmodel=AL.modelFor(AI.st,"score",l,PROV,SCORE_PAGES.DEFAULT_MODEL);
    meterBuiltin("test",{messages:[{role:"user", content:[{type:"image_url", image_url:{url:pic.url}},
        {type:"text", text:"Which capital letter is in this picture? Reply with the letter only."}]}], max:2048,
      onModel:function(m){ used=m; }}, function(q){ return askLine(l,q,vmodel); }).then(function(v){
      var visOk=AL.checkAnswer("letter",v,pic.letter);
      noteEyes(l,vmodel,visOk);
      done([tr(textOk && visOk ? "ai.t.ok" : textOk ? "ai.t.novis" : "ai.t.some"), textPart,
        visOk ? tr("ai.t.vis.ok",{letter:pic.letter, model:model()})
          : tr("ai.t.vis.bad",{text:v.trim().slice(0,40), letter:pic.letter})], textOk && visOk);
    },function(e){
      var blind=blindModel(e,(vmodel || prov.visionModel)===(l.model || prov.model));
      /* a line that writes works: its row in the list must not read as refused because of the picture */
      if(blind){ noteEyes(l,vmodel,false); noteLast(id,{ok:true, at:Date.now()}); }
      done([tr(!textOk ? "ai.t.some" : blind ? "ai.t.blind" : "ai.t.novis"), textPart,
        blind ? tr("ai.t.vis.blind",{model:e.model || vmodel}) : tr("ai.t.vis.err",{why:aiErrLine(e,l)})].concat(said(e,l)), false);
    });
  },function(e){
    if(AILINE===id){ AILINEMSG=[aiErrLine(e,l)].concat(said(e,l)).join("\n"); renderAi(); }
    sfx("err"); b.disabled=false;
  });
}
$("set-ai-test").onclick=runAiTest;
/* deleting a line removes its key (the score-model choice stays); two presses, and leaving the page forgets the first */
function deleteAiLine(){
  if(!aiWritable()){ renderAi(); sfx("err"); return; }
  var l=curLine(); if(!l) return;
  if(!AIDELARMED){ AIDELARMED=true; renderAi(); sfx("tap"); return; }
  AL.remove(AI.st,l.id); saveAiDoc();
  AIDELARMED=false; AILINE=""; AIPROV=""; AILINEMSG="";
  aiPage("main"); aiChanged(); sfx("ok");
}
$("set-ai-del").onclick=deleteAiLine;
/* the pages' keys, like the score model list: arrows move the ring, A/Enter chooses, B/Escape goes back */
document.addEventListener("keydown",function(e){
  if($("v-set-ai").hidden || AIPAGE==="model") return;
  var t=e.target || {};
  if(/^(INPUT|TEXTAREA)$/.test(t.nodeName)){
    if(e.key==="Escape"){ t.blur(); e.preventDefault(); }
    return;
  }
  if(e.defaultPrevented) return;
  var items=AIFOCUSABLES, key=e.key, n=items.length;
  if(key==="ArrowUp" || key==="ArrowLeft"){
    if(!n) return;
    AIFOCUS=(AIFOCUS+n-1)%n; aiFocusPaint(); e.preventDefault();
  } else if(key==="ArrowDown" || key==="ArrowRight"){
    if(!n) return;
    AIFOCUS=(AIFOCUS+1)%n; aiFocusPaint(); e.preventDefault();
  } else if(key==="x" || key==="X" || key==="Enter"){
    if(items[AIFOCUS]) items[AIFOCUS].click();
    e.preventDefault();
  } else if(key==="z" || key==="Z" || key==="Escape"){
    aiBack(); e.preventDefault();
  }
});
/* one request down one line: the key goes only to that line's own provider (ai.js looks the address up in its table, or
   takes a custom line's own); an address from the caller is never passed on */
function askLine(l,o,model){
  var q={}, k;
  for(k in o) if(k!=="use" && k!=="key" && k!=="provider" && k!=="url" && k!=="base" && k!=="via") q[k]=o[k];
  q.provider=l.provider; q.base=l.url; q.via=l.via; q.key=l.key; q.model=o.model || model;
  var p=AIH.ask(q), id=l.id;
  p.then(function(){ noteLast(id,{ok:true, at:Date.now()}); },function(e){
    var c=e && e.code;
    if(c && c!=="stopped" && c!=="nokey") noteLast(id,{ok:false, code:c, at:Date.now()});
  });
  return p;
}
/* ---------- the AI meter and the store apps' gateway (runtime/aigate.js, SPEC.md 6.12, decisions.md section 118) ----------
   Every call down a line is counted in one ledger, the built-in programs' calls too, so the usage page can say where the
   tokens went. Store apps reach AI only through LP.ai.apps (PAD.ai in store.js): the gate checks the request, the app's
   budgets and the rate, picks the "apps" line (or the player's line the app named, if it is still usable) and meters the
   answer. Nothing an app sends can name a model, a key or an address. The ledger and the budgets are read before anything is written; calls metered before the read finish wait. */
var AG=window.LopdaAiGate, AUP="data/users/local/ai-usage", ABP="data/users/local/ai-apps";
var MET={led:AG.emptyLedger(), budget:AG.loadBudget(null), loaded:false, failed:false, timer:0, pending:[]};
function readMeter(){
  if(!S.db) return Promise.resolve();
  return Promise.all([S.db.doc(AUP).get(), S.db.doc(ABP).get()]).then(function(r){
    MET.led=AG.loadLedger(r[0].exists ? LP.own(r[0].data()) : null);
    MET.budget=AG.loadBudget(r[1].exists ? LP.own(r[1].data()) : null);
    MET.loaded=true; MET.failed=false;
    if(MET.pending.length){
      MET.pending.forEach(function(x){ AG.record(MET.led,x.who,x.use,x.at); });
      MET.pending=[]; meterChanged();
    }
    renderAi();
  },function(e){
    if(window.console) console.error("Lo-PDA: the AI usage could not be read", e);
    MET.failed=true; renderAi();
  });
}
function saveMeter(){
  clearTimeout(MET.timer); MET.timer=0;
  if(MET.loaded && S.db) put(S.db.doc(AUP),AG.toDoc(MET.led));
}
/* one write a second at most while calls stream in; the page going away writes at once (pause below) */
function meterChanged(){
  if(!MET.timer) MET.timer=setTimeout(saveMeter,1000);
  if(AIPAGE==="usage" || AIPAGE==="app") renderAi();
}
function saveBudget(){ if(MET.loaded && S.db) put(S.db.doc(ABP),AG.budgetDoc(MET.budget)); }
function meterRecord(who,use){
  if(!MET.loaded){ MET.pending.push({who:who, use:use, at:Date.now()}); return; }
  AG.record(MET.led,who,use,Date.now()); meterChanged();
}
/* a built-in's call, metered under its use name: the provider's counts, or an estimate when it sent none */
function meterBuiltin(use,o,go){
  var usage=null, text="", q={}, k;
  for(k in o) if(Object.prototype.hasOwnProperty.call(o,k)) q[k]=o[k];
  q.onUsage=function(u){ usage=u; if(o.onUsage) o.onUsage(u); };
  q.onText=function(piece,all){ text=all; if(o.onText) o.onText(piece,all); };
  var p=go(q);
  function done(got){
    var u=usage ? {"in":usage["in"], out:usage.out, cached:usage.cached, est:false}
      : (got || text) ? {"in":AG.estimateMessages(o.messages), out:AG.estimate(got || text), cached:0, est:true} : null;
    if(u) meterRecord(use,u);
  }
  p.then(done,function(){ done(""); });
  return p;
}
var GATE=AG.gate({
  now:function(){ return Date.now(); },
  ledger:function(){ return MET.led; },
  budget:function(){ return MET.budget; },
  changed:meterChanged,
  ask:function(q){
    /* an app may name one of the player's lines (PAD.ai.lines); it has to be usable now, or the call fails as "noline" */
    var said=saidBy(q.app), mine=said ? AL.pick(AI.st,"app:"+q.app,PROV,said) : null;
    /* an app that sends personal things (aiSends): the player's own pick for it or nothing, checked again here, where every
       try of every call goes out, since a yes may have been taken back while it waited */
    if(said && (!mine || (q.line && q.line!==mine.id))) return gateFail(mine ? "noline" : "denied");
    var l=mine || (q.line ? AL.find(AI.st,q.line) : AL.pick(AI.st,"apps",PROV));
    if(q.line && !AL.usable(l,PROV,false)) return gateFail("noline");
    if(!l) return AIH.ask({key:"", messages:[]});
    if(q.pictures) return appWords(blindWords(l,visionModelOf(l),function(m){ return askLine(l,q,m); }));
    return appWords(askLine(l,q,q.line ? l.model : AL.modelFor(AI.st,"apps",l,PROV,"")));
  },
  /* pictures (decisions.md section 127): the line's vision model reads them, on the line the call would take anyway. A line
     known to be blind refuses at once: the picture never goes to another line the player did not choose for it. */
  sees:function(r){
    var l=appLine(r.line);
    return !l ? (r.line ? "noline" : "nokey") : lineSees(l)==="no" ? "blind" : null;
  },
  pictures:function(list){ return window.LopdaPictures.ready(list); },
  near:function(id){ return !!lineNear(appLine(id)); },
  price:function(r){ return linePrice(appLine(r.line),r.pictures); }
});
/* What a store app says it sends, as one string (aigate.js words()), or "" for the ones that follow the shared line. The
   app in front counts before an installed one of the same name (an example is not installed). */
function appBy(id){
  if(S.running && S.running.id===id) return S.running;
  for(var i=0;i<S.apps.length;i++) if(S.apps[i].id===id) return S.apps[i];
  return null;
}
function saidBy(id){ var a=appBy(id); return a ? AG.words(a.aiSends) : ""; }
function useSaid(use){ return use.indexOf("app:")===0 ? saidBy(use.slice(4)) : ""; }
function choiceOf(use){ return AL.choice(AI.st,use,PROV,useSaid(use)); }
/* the line an app's calls go down, "" for its own word: the one the player picked for it, else the shared one */
function lineForApp(id){ var said=saidBy(id); return said ? AL.pick(AI.st,"app:"+id,PROV,said) : appLine(""); }
/* the price of the model this line would answer an app with, or read its pictures with (ai.js PRICES) */
function linePrice(l,pictures){
  var p=l && window.LopdaAI.provider(l.provider);
  return l ? window.LopdaAI.priceOf((pictures && visionModelOf(l)) || l.model || (p && p.model) || "",!!lineNear(l),Date.now()) : null;
}
function appLine(id){
  var l=id ? AL.find(AI.st,id) : AL.pick(AI.st,"apps",PROV);
  return AL.usable(l,PROV,false) ? l : null;
}
/* a call with pictures: a refusal that speaks of pictures is "blind", remembered until the page closes; the line itself
   still writes, so its row in the list must not read as refused */
function blindWords(l,model,go){
  var p=go(model), q=p.then(null,function(e){
    if(!saysBlind(e)) throw e;
    BLIND[l.id+" "+(l.url||"")+" "+model]=true;
    noteLast(l.id,{ok:true, at:Date.now()});
    throw gateError("blind");
  });
  q.stop=p.stop;
  return q;
}
/* the reasons newer than SPEC.md 6.12's list, in its words: refused where trying again cannot help, offline where it may */
var APP_CODES={region:"http", cors:"http", model:"http", page:"http", hidden:"offline", mixed:"http", lna:"http", down:"offline", memory:"http", long:"http"};
function appWords(p){
  var q=p.then(null,function(e){ var c=e && APP_CODES[e.code]; if(!c) throw e; var f=new Error(c); f.code=c; throw f; });
  q.stop=p.stop;
  return q;
}
/* the lines an app may pick from: names and models only, never a key or a custom line's address; the one the "apps" use would take comes first. An app with aiSends hears of the one line picked for it, or of none */
function appLines(id){
  var d=lineForApp(id), own=!!saidBy(id), out=[];
  AI.st.lines.forEach(function(l){
    if(own ? l!==d : !AL.usable(l,PROV,false)) return;
    var p=window.LopdaAI.provider(l.provider);
    var e={id:l.id, name:AL.name(l,PROV,I18N.lang), model:l.model || (p && p.model) || "", def:!!(d && d.id===l.id), pictures:lineSees(l), price:linePrice(l)};
    if(e.def) out.unshift(e); else out.push(e);
  });
  return out;
}
function gateError(code){ var e=new Error(code); e.code=code; return e; }
function gateFail(code){ var p=Promise.reject(gateError(code)); p.stop=function(){}; return p; }

/* who gets what goes down a line, in words: the address the requests really go to, and whether it is passed on from there */
function lineTo(l){
  var p=lineProvider(l), near=lineNear(l), m=/^https?:\/\/([^\/]+)/.exec(p && p.url || "");
  if(!p || !p.custom) return tr(l.provider==="openrouter" ? "aipick.to.relay" : "aipick.to",{host:m ? m[1] : ""});
  var host=lineSite(l);
  /* Ollama hands its "cloud" models on to its own servers */
  if(near && /[:-]cloud$/i.test(l.model)) return tr("aipick.to.cloud",{host:host});
  if(near==="local") return tr(/^http:/i.test(l.url) ? "aipick.to.home.http" : "aipick.to.home",{host:host});
  return tr(near ? "aipick.to.here" : "aipick.to.own",{host:host});
}
LP.ai={
  PATH:AIP,
  /* is there a line this program can use? ("score" needs one that can see) */
  on:function(use){ return !!AL.pick(AI.st,use||"",PROV); },
  /* o: {use, messages, max, onText, onModel, onSignal, model}; the line, its key, provider and model are added here */
  ask:function(o){
    var use=o && o.use || "", l=AL.pick(AI.st,use,PROV);
    /* a line is there, the player has not picked it for this program: nothing goes out */
    if(!l && AL.own(use) && AL.choice(AI.st,use,PROV).state!=="none") return gateFail("choose");
    if(!l) return AIH.ask({key:"", messages:[]});
    var model=AL.modelFor(AI.st,use,l,PROV,SCORE_PAGES.DEFAULT_MODEL);
    return meterBuiltin(use || "other",o,function(q){ return askLine(l,q,model); });
  },
  /* the store apps' gateway, for store.js only: an app id is the runtime's own (the running app), never the app's word */
  apps:{
    /* {state: "ready" | "off" | "nokey" | "over" | "busy", and "ask" for an app with aiSends the player has not picked a line for, left:{day, month}, pictures: "yes" | "no" | "maybe"} */
    status:function(id){
      var line=lineForApp(id), own=saidBy(id) ? AL.choice(AI.st,"app:"+id,PROV,saidBy(id)).state : "", sees=lineSees(line);
      if(!MET.loaded) return {state:"busy", left:{day:0, month:0}, pictures:sees};
      var lim=AG.limitsFor(MET.budget,id), l=AG.left(MET.led,MET.budget,id,"",GATE.held(),Date.now());
      var st=lim.off || own==="off" ? "off" : own==="ask" || own==="lost" ? "ask" : !line ? "nokey" : (l.day<=0 || l.month<=0) ? "over" : "ready";
      return {state:st, left:{day:l.day, month:l.month}, pictures:sees};
    },
    /* consent(ready, to): store.js asks the player before an app's first picture; to is the line it would go down, by the
       name the player knows, with a custom line's host */
    chat:function(id,req,onText,onRetry,consent){
      if(!MET.loaded) return gateFail("busy");
      if(AG.limitsFor(MET.budget,id).off) return gateFail("off");
      var own=saidBy(id), line=lineForApp(id);
      if(own && !line){
        var st=AL.choice(AI.st,"app:"+id,PROV,own).state;
        return gateFail(st==="none" ? "nokey" : st==="off" ? "off" : "denied");
      }
      if(!line) return gateFail("nokey");
      /* its calls name the picked line, so the queue, the price and the pictures go by that one; another line is refused */
      if(own && req && typeof req==="object"){
        if(req.line!=null && req.line!==line.id) return gateFail("noline");
        var r={}, k; for(k in req) if(Object.prototype.hasOwnProperty.call(req,k)) r[k]=req[k];
        r.line=line.id; req=r;
      }
      return GATE.chat(id,req,onText,onRetry,consent ? function(ready){
        var l=appLine(req && req.line);
        return consent(ready,l ? lineName(l)+(l.provider==="custom" && lineSite(l) ? " · "+lineSite(l) : "") : "AI");
      } : null);
    },
    stop:function(id){ GATE.stopApp(id); },
    forget:function(id){ if(aiWritable() && AL.forget(AI.st,"app:"+id)){ saveAiDoc(); aiChanged(); } },
    lines:appLines,
    /* one game's total, or the app's today */
    usage:function(id,game){
      var e;
      if(game) return AG.gameUse(MET.led,id,game);
      var day=MET.led.days[AG.dayKey(Date.now())];
      e=day && day["app:"+id];
      return e ? {calls:e.calls, "in":e["in"], out:e.out} : {calls:0, "in":0, out:0};
    },
    endGame:function(id,game){ if(MET.loaded && AG.endGame(MET.led,id,game,Date.now())) meterChanged(); }
  },
  /* ---- the programs that send the player's own words ("notes", "pet"; AL.choice) ----
     "none" | "ask" | "lost" | "off" | "ready" */
  state:function(use){ return !AI.loaded ? "none" : appOff(use) ? "off" : choiceOf(use).state; },
  word:ownWord,
  /* may the sheet open by itself? Once for each time the program is without an answer */
  unseen:function(use){ var s=this.state(use); return (s==="ask" || s==="lost") && aiWritable() && !AL.seen(AI.st,use); },
  setSeen:function(use){ if(aiWritable()){ AL.setSeen(AI.st,use); saveAiDoc(); } },
  /* everything apps/aipick.js shows: the lines that can carry it, each with who gets the text; now: the one in use, before:
     the one picked for this program before it had to be asked; ran: it has sent something down a line by itself */
  sheet:function(use){
    var c=choiceOf(use), u=AI.st.use[use], off=appOff(use), id=use.indexOf("app:")===0 ? use.slice(4) : "";
    return {state:off ? "off" : c.state, now:c.line && !off ? c.line.id : "", before:u && !u.told ? u.line : "", ran:AG.used(MET.led,use),
      app:id ? {name:whoName(use), says:(appBy(id).aiSends || {})[aiLang()] || {}, changed:!!(u && u.said && u.said!==useSaid(use))} : null,
      lines:AI.st.lines.filter(function(l){ return AL.usable(l,PROV,false); }).map(function(l){ return {id:l.id, name:lineName(l), to:lineTo(l)}; })};
  },
  /* the player's answer: a line's id, or "" for no AI here. false: nothing could be written, so nothing changed */
  allow:function(use,id){
    if(!aiWritable() || !AL.allow(AI.st,use,id,useSaid(use))) return false;
    if(use.indexOf("app:")===0){
      var a=use.slice(4);
      GATE.stopApp(a);   /* what is on its way down the line it had stops here */
      /* a line picked for it turns its AI back on, if the switch on its page had it off */
      if(id && appOff(use)){ delete MET.budget.apps[a].off; saveBudget(); }
    }
    saveAiDoc(); aiChanged(); return true;
  },
  whyNot:function(){ return tr(AI.st.newer ? "ai.newer" : "ai.readfail"); },
  /* the line a program would use, for its status line and messages: never the key */
  line:function(use){
    var l=AL.pick(AI.st,use||"",PROV), p=l && window.LopdaAI.provider(l.provider);
    return l ? {id:l.id, name:lineName(l), provider:l.provider, vision:!!(p && p.vision)} : null;
  },
  /* the model Tape4's score reading would use: the picked line's vision model, else the default */
  scoreModel:function(){ var l=AL.pick(AI.st,"score",PROV); return l ? AL.modelFor(AI.st,"score",l,PROV,SCORE_PAGES.DEFAULT_MODEL) : SCORE_PAGES.DEFAULT_MODEL; },
  err:aiErr,
  watch:function(f){ AI.seen.push(f); },
  /* the whole document as it should be stored, or null when there is nothing in it */
  saved:function(){ return AI.loaded && (AI.st.lines.length || Object.keys(AI.st.use).length) ? AL.toDoc(AI.st) : null; },
  /* for the tests */
  _test:{state:function(){ return {st:AI.st, loaded:AI.loaded, readFailed:AI.readFailed}; }, reread:readAi}
};

/* ---------- the darkroom key (runtime/geotag.js, decisions.md section 40) ----------
   The random 128-bit key that seals each negative's place. Only this handheld's darkroom prints can open what it
   sealed, and whoever holds the key reads every negative's place: so the key stays inside the runtime, never through
   PAD, pad-shim, the sandboxed app iframe or any postMessage. The ring is one document of the user's own; the camera's
   place switch makes the first key (ensure), and a restore only ever adds keys to it. */
var DKP="data/users/local/darkroom-key", DK={text:"", count:0, shown:false, err:false};
var DKPENDING=null, G=window.LopdaGeotag;
/* read the document fresh every time: a restore may have replaced it since the page opened */
function keyDoc(){
  if(!S.db) return Promise.reject({code:"unavailable"});
  return S.db.doc(DKP).get().then(function(sn){
    return sn.exists ? G.cleanRing(LP.own(sn.data())) : null;
  });
}
function docKey(doc){
  if(!doc) return null;
  for(var i=0;i<doc.keys.length;i++) if(doc.keys[i].id===doc.current) return G.fromHex(doc.keys[i].key);
  return null;
}
/* current first, then the rest in the order stored (the one old negatives still need may be any of them) */
function ringList(doc){
  var out=[], i, k, e;
  if(!doc) return out;
  for(i=0;i<doc.keys.length;i++){
    k=doc.keys[i];
    e={id:k.id, bytes:G.fromHex(k.key)};
    if(k.id===doc.current) out.unshift(e); else out.push(e);
  }
  return out;
}
function ensureKey(){
  if(DKPENDING) return DKPENDING;
  DKPENDING=keyDoc().then(function(doc){
    var have=docKey(doc);
    if(have) return have;
    var bytes=new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return G.keyId(crypto.subtle,bytes).then(function(id){
      var d={keys:[{id:id, key:G.toHex(bytes), added:Date.now()}], current:id};
      return S.db.doc(DKP).set(d).then(function(){ return bytes; });
    });
  });
  DKPENDING.then(function(){ DKPENDING=null; },function(){ DKPENDING=null; });
  return DKPENDING;
}
LP.darkroomKey={
  current:function(){ return keyDoc().then(docKey); },
  ensure:ensureKey,
  ring:function(){ return keyDoc().then(ringList); },
  add:function(text){
    var bytes=G.parseKey(text);
    if(!bytes) return Promise.resolve("bad");
    return G.keyId(crypto.subtle,bytes).then(function(id){
      var hex=G.toHex(bytes);
      return keyDoc().then(function(doc){
        var keys=doc ? doc.keys.slice() : [], i, found=false;
        for(i=0;i<keys.length;i++){
          if(keys[i].id!==id) continue;
          found=true; keys[i]={id:id, key:hex, added:keys[i].added || Date.now()};
        }
        if(!found) keys.push({id:id, key:hex, added:Date.now()});
        return S.db.doc(DKP).set({keys:keys, current:id}).then(function(){ return found ? "same" : "added"; });
      });
    });
  },
  info:function(){
    return keyDoc().then(function(doc){
      var bytes=docKey(doc);
      return bytes ? {text:G.keyText(bytes), count:doc.keys.length} : null;
    });
  }
};
function keyMask(text){ return "••••-••••-…-"+text.slice(-4); }
function paintKey(){
  var on=!!DK.text;
  /* a key that cannot be read now is not a missing key (issue #417) */
  $("set-key-state").textContent=on ? (DK.shown ? DK.text : keyMask(DK.text)) : tr(DK.err ? "key.readfail" : "key.none");
  $("set-key-show").textContent=tr(DK.shown ? "key.hide" : "key.show");
  $("set-key-show-row").hidden=!on;
  $("set-key-old").hidden=!(on && DK.count>1);
  if(on && DK.count>1) $("set-key-old").textContent=DK.count===2 ? tr("key.old1") : tr("key.old",{n:DK.count-1});
}
function loadKey(){
  return LP.darkroomKey.info().then(function(i){
    DK.text=i ? i.text : ""; DK.count=i ? i.count : 0; DK.shown=false; DK.err=false; paintKey();
  },function(){ DK.text=""; DK.count=0; DK.shown=false; DK.err=true; paintKey(); });
}
function selectKeyText(){
  var el=$("set-key-state"), sel=window.getSelection && window.getSelection();
  if(!el || !sel) return;
  var r=document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
}
$("set-key-open").onclick=function(){ sfx("tap"); show("set-key"); };
$("set-key-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-key-show").onclick=function(){ DK.shown=!DK.shown; paintKey(); sfx("tap"); };
/* the clipboard needs a real click, never pointerdown (CLAUDE.md); the fallback shows the key so it can be selected */
$("set-key-copy").onclick=function(){
  if(!DK.text) return;
  var p=null;
  try{ if(navigator.clipboard && navigator.clipboard.writeText) p=navigator.clipboard.writeText(DK.text); }catch(e){ p=null; }
  if(!p){ DK.shown=true; paintKey(); selectKeyText(); toast(tr("key.copy.manual")); sfx("err"); return; }
  p.then(function(){ toast(tr("set.share.copied")); sfx("ok"); },function(){
    DK.shown=true; paintKey(); selectKeyText(); toast(tr("key.copy.manual")); sfx("err");
  });
};
function useKey(){
  var b=$("set-key-use"), input=$("set-key-input");
  if(b.disabled) return;
  b.disabled=true;
  LP.darkroomKey.add(input.value).then(function(r){
    if(r!=="added" && r!=="same"){ $("set-key-result").textContent=tr("key.bad"); sfx("err"); return; }
    input.value="";
    $("set-key-result").textContent=tr(r==="added" ? "key.added" : "key.same");
    sfx("ok");
    return loadKey();
  },function(){ $("set-key-result").textContent=tr("key.savefail"); sfx("err"); }).then(function(){ b.disabled=false; });
}
$("set-key-use").onclick=useKey;
$("set-key-input").addEventListener("keydown",function(e){ if(e.key==="Enter"){ e.preventDefault(); useKey(); } });
LP.builtin({id:"set-key", view:"set-key", quick:true,
  enter:function(){ loadKey(); },
  lang:function(){ loadKey(); },
  /* the key text is shown only while the page is open */
  leave:function(){ DK.shown=false; if(DK.text) paintKey(); $("set-key-input").value=""; $("set-key-result").textContent=""; }
});

/* `sound` is still written for runtimes before 0.12.0, which had a separate switch */
function saveSettings(){
  renderSettings();
  if(S.db){
    var data={sound:SND.vol>0, volume:SND.vol, ui:SND.uiOn, loud:SND.loud, lang:I18N.lang};
    if(S.homeTipDismissed) data.homeTipDismissed=true;
    if(S.devMode) data.dev=true;
    put(S.refs.settings,data);
  }
}
Array.prototype.forEach.call(document.querySelectorAll("[data-lang]"),function(b){
  b.onclick=function(){ setLang(b.getAttribute("data-lang")); saveSettings(); sfx("ok"); };
});
function setVol(v){ SND.vol=v; LP.applyLevel(); saveSettings(); sfx("tap"); }
$("set-vol-down").onclick=function(){ if(SND.vol>0) setVol(SND.vol-1); };
$("set-vol-up").onclick=function(){ if(SND.vol<LP.VOL_MAX) setVol(SND.vol+1); };
/* turning the clicks off is itself silent, like a real volume control; turning them back on gives the click */
$("set-ui").onclick=function(){ SND.uiOn=!SND.uiOn; LP.applyLevel(); saveSettings(); sfx("tap"); };
$("set-loud").onclick=function(){ LP.setLoud(!SND.loud); saveSettings(); sfx("tap"); };
/* developer mode: the experimental built-ins (the terminal) get their home tiles; nothing else changes
   (decisions.md section 106). Switching it off hides the tiles and keeps every program's data. */
$("set-dev").onclick=function(){ S.devMode=!S.devMode; saveSettings(); sfx("tap"); };

/* ---------- the whole-device backup and restore (decisions.md section 24) ----------
   Backup: dump both databases, pack them (backup.js), show the size, save the zip from the tap on 保存.
   Restore: read and check the whole file first; only a backup that passes every check is offered, twice; then the current
   data is kept in memory, the backup written over it, and written back if any write fails. Success restarts the runtime. */
var P=window.LopdaPlatform, BK=window.LopdaBackup, ZIP=window.LopdaZip, DAY=86400000, BIG=200*1024*1024;
var BMETA="data/users/local/backup-meta";
/* imp: whether the player wants imported files (LopdaPlatform.imports) in the backup, kept in backup-meta; off by default.
   impBytes: how much there is, counted when the page opens (null: none, so the switch is hidden) */
var BS={last:0, busy:false, backup:null, file:null, imp:false, impBytes:null};
function saveMeta(){ if(S.db) put(S.db.doc(BMETA),{last:BS.last, imports:BS.imp}); }
function renderImp(){
  var has=BS.impBytes!=null && BS.impBytes>0;
  $("set-imp-row").hidden=$("set-imp-note").hidden=!has;
  if(!has) return;
  $("set-imp").textContent=tr(BS.imp ? "set.on" : "set.off");
  $("set-imp").setAttribute("aria-pressed",BS.imp ? "true" : "false");
  $("set-imp-note").textContent=tr(BS.imp ? "bk.imp.on" : "bk.imp.off",{size:sizeText(BS.impBytes)});
}
function countImp(){
  if(!P.imports) return;
  P.imports.usage().then(function(u){ BS.impBytes=u.count ? u.bytes : null; renderImp(); },function(){ BS.impBytes=null; renderImp(); });
}
$("set-imp").onclick=function(){ if(BS.busy) return; BS.imp=!BS.imp; renderImp(); saveMeta(); sfx("tap"); };
function sizeText(bytes){
  var kb=Math.max(1,Math.round((bytes||0)/1024));
  return kb<1024 ? kb+" KB" : kb<10240 ? (kb/1024).toFixed(1)+" MB" : Math.round(kb/1024)+" MB";
}
/* calendar days on this phone's clock, not 24-hour periods: last night's backup is 昨天 in the morning (issue #418) */
function dayNo(t){ var d=new Date(t); return Math.round(new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()/DAY); }
function renderLast(){
  var t=BS.last, n=t ? Math.max(0,dayNo(Date.now())-dayNo(t)) : 0;
  $("set-backup-last").textContent=!t ? tr("bk.never") : n<1 ? tr("bk.today") : n===1 ? tr("bk.yesterday") : tr("bk.days",{n:n});
  $("set-backup-state").textContent=!t ? tr("bk.row.never") : n<1 ? tr("bk.row.today") : n===1 ? tr("bk.row.yesterday") : tr("bk.row.days",{n:n});
}
/* the dialog under the 全部数据 row: a message, a warning line, buttons [{label, go, main}] (a click: the release of a tap) */
function box(msg,buttons,warn){
  $("set-backup-box").hidden=false;
  $("set-backup-msg").textContent=msg;
  $("set-backup-warn").hidden=!warn; $("set-backup-warn").textContent=warn||"";
  var row=$("set-backup-btns"); row.textContent="";
  (buttons||[]).forEach(function(bt){
    var b=document.createElement("button"); b.type="button"; b.className=bt.main?"btn":"btn ghost"; b.textContent=bt.label;
    b.onclick=bt.go; row.appendChild(b);
  });
  $("set-backup-go").disabled=$("set-restore-go").disabled=BS.busy;
  var el=$("set-backup-box"); if(el.scrollIntoView) el.scrollIntoView({block:"nearest"});
}
function closeBox(){ BS.busy=false; BS.backup=null; BS.file=null; $("set-backup-box").hidden=true; $("set-backup-go").disabled=$("set-restore-go").disabled=false; }
function okBox(msg,then){ BS.busy=false; box(msg,[{label:tr("bk.ok"), main:true, go:function(){ sfx("tap"); (then||closeBox)(); }}]); }

/* a backup of `dump` (the current data unless given); `after(saved)` runs once it is saved (true) or cancelled or failed (false) */
/* Gathering everything has no time limit (a big backup takes long), so the box offers 取消 meanwhile: a read that never
   answers (iOS can leave IndexedDB requests unanswered, platform.js) must not leave 备份 and 恢复 grey for the session.
   A cancelled read that answers late is ignored (issue #279). */
var backupSeq=0;
function startBackup(after,dump){
  var done=after||closeBox, now=Date.now(), seq=++backupSeq;
  function live(){ return seq===backupSeq; }
  BS.busy=true; box(tr("bk.reading"),[{label:tr("common.cancel"), go:function(){ sfx("tap"); backupSeq++; done(false); }}]);
  /* imported files go in only when the player switched them on (and never into the copy of a failed restore's old data,
     which is about what the restore replaced: imports are never replaced). Left out, their size is said once */
  var withImp=!dump && BS.imp && !!P.imports, left=0;
  var gather=dump ? Promise.resolve(dump) : Promise.all([P.dumpAll(), withImp ? P.imports.all() : null, !withImp && P.imports ? P.imports.usage().catch(function(){ return null; }) : null]).then(function(r){
    if(r[2]) left=r[2].bytes;
    return r[1] ? {docs:r[0].docs, files:r[0].files, imports:r[1]} : r[0];
  });
  gather.then(function(d){
    if(!live()) return null;
    /* the backup carries its own time, so a restored handheld says when its data was saved */
    var docs=d.docs.filter(function(x){ return x.path!==BMETA && x.path!==AIP && x.path!==SCORE_MODELS_PATH && x.path!==P.restorePath; }).concat([{path:BMETA, data:{last:now, imports:BS.imp}}]);
    var all={docs:docs, files:d.files};
    if(d.imports) all.imports=d.imports;
    return BK.pack(all,{runtime:RUNTIME_VERSION, now:now});
  }).then(function(pk){
    if(!pk || !live()) return;
    var warn=[pk.size>BIG ? tr("bk.big") : "", left>0 ? tr("bk.noimp",{size:sizeText(left)}) : ""].filter(Boolean).join(" ");
    box(tr("bk.ready",{size:sizeText(pk.size)}),[
      {label:tr("bk.save"), main:true, go:function(){
        var blob=new Blob(ZIP.writeParts(pk.entries),{type:"application/zip"});
        S.downloads.save({filename:BK.fileName(now), data:blob}).then(function(){
          BS.last=now; if(!dump) saveMeta();
          renderLast(); toast(tr("bk.saved")); sfx("ok"); done(true);
        },function(e){ toast(LP.saveErr(e)); sfx("err"); done(false); });
      }},
      {label:tr("common.cancel"), go:function(){ sfx("tap"); done(false); }}
    ],warn);
  }).catch(function(e){
    if(!live()) return;
    if(window.console) console.error("Lo-PDA backup failed", e);
    sfx("err"); okBox(tr(e && e.code==="toolarge" ? "bk.toolarge" : "bk.failed"),after ? function(){ after(false); } : null);
  });
}
/* without storage there is nothing to back up and nowhere to restore to: say so instead of doing nothing (issue #280) */
function noStore(){ if(S.db) return false; sfx("err"); okBox(tr("bk.nodb")); return true; }
$("set-backup-go").onclick=function(){ if(BS.busy || noStore()) return; sfx("tap"); startBackup(); };

$("set-restore-go").onclick=function(){ if(BS.busy || noStore()) return; sfx("tap"); $("set-restore-file").click(); };
$("set-restore-file").onchange=function(){
  var f=this.files && this.files[0]; this.value="";
  if(!f || BS.busy) return;
  BS.busy=true; box(tr("rs.checking"));
  /* the file itself, not its bytes: backup.js reads the small parts and leaves every picture, sound or dictionary in the
     file, checked a slice at a time, so a backup of hundreds of MB is never in memory twice (decisions.md section 100) */
  BK.unpack(f).then(function(bk){ BS.backup=bk; BS.file=f; askRestore(); },function(e){
    sfx("err"); okBox(tr(e && e.code==="newer" ? "rs.newer" : e && e.code==="corrupt" ? "rs.bad" : "rs.unreadable"));
  });
};
/* saved: the answer of a 先备份 just before. Once the player asked for a copy first, the restore waits for one: after a
   cancelled or failed backup only 先备份 (again) and 取消 are offered, with a line saying why (issue #414, owner 2026-11-27) */
function askRestore(saved){
  var bk=BS.backup, when=new Date(bk.manifest.created), msg;
  BS.busy=true;
  msg=tr("rs.ask",{when:isNaN(when) ? "?" : when.getFullYear()+"/"+LP.fmt(when.getTime()), docs:bk.docs.length, files:bk.files.length, size:sizeText(BS.file.size)});
  if(bk.imports && bk.imports.length) msg+=" "+tr("rs.askimp",{n:bk.imports.length});
  var first={label:tr("rs.first"), go:function(){ sfx("tap"); startBackup(askRestore); }}, cancel={label:tr("common.cancel"), go:function(){ sfx("tap"); closeBox(); }};
  if(saved===false){ first.main=true; box(msg,[first,cancel],tr("rs.nocopy")); return; }
  box(msg,[{label:tr("rs.go"), main:true, go:function(){ sfx("tap"); sureRestore(); }},first,cancel]);
}
function sureRestore(){
  box(tr("rs.sure"),[
    {label:tr("rs.yes"), main:true, go:function(){ sfx("tap"); doRestore(BS.backup); }},
    {label:tr("common.cancel"), go:function(){ sfx("tap"); askRestore(); }}
  ]);
}
/* Blobs read from IndexedDB may be backed by the database's own files; copied into memory they outlive the clear */
function detach(dump){
  return Promise.all(dump.files.map(function(f){
    var v=f.value, t=Object.prototype.toString.call(v);
    if(t!=="[object Blob]" && t!=="[object File]") return f;
    return v.arrayBuffer().then(function(ab){ return {key:f.key, value:t==="[object File]" ? new File([ab],v.name,{type:v.type}) : new Blob([ab],{type:v.type})}; });
  })).then(function(files){ return {docs:dump.docs, files:files}; });
}
function doRestore(bk){
  box(tr("rs.working"));
  /* the AI key is never in a backup: the one on this phone stays, whatever the file holds. The darkroom key does go
     in (without it a restored phone could not read its own photos' places), and a restore only ever adds keys. */
  /* the AI document is read again here and written back exactly as stored, whatever its version: a restore must never
     lose a key, not even after an earlier read failed or when a newer Lo-PDA wrote it. If it cannot be read, no restore. */
  Promise.all([S.db.doc(DKP).get(),S.db.doc(AIP).get()]).then(function(r){
    var sn=r[0], mineDark=sn.exists ? LP.own(sn.data()) : null, theirsDark=null, i;
    for(i=0;i<bk.docs.length;i++) if(bk.docs[i].path===DKP) theirsDark=bk.docs[i].data;
    var dark=G.mergeRing(mineDark,theirsDark);
    var mine=r[1].exists ? LP.own(r[1].data()) : null, docs=bk.docs.filter(function(x){ return x.path!==AIP && x.path!==DKP; });
    if(mine) docs.push({path:AIP, data:mine});
    if(dark) docs.push({path:DKP, data:dark});
    /* programs stop their own writes before anything is replaced; the page reloads straight after a successful restore */
    LP.each("restore");
    P.dumpAll().then(detach).then(function(old){
      return P.replaceAll({docs:docs, files:bk.files}).then(function(){
        /* imported files are only ever added, after the rest is safely in: what this phone has stays, a missing one costs
           a re-import, never the restore (decisions.md section 100) */
        var imp=bk.imports && bk.imports.length && P.imports ? (box(tr("rs.imports")), P.imports.add(bk.imports)) : Promise.resolve(null);
        return imp.then(null,function(){ return {failed:bk.imports.length}; }).then(function(res){
          /* the page paints the line before it goes: a reload in the same turn would never show it (issue #283) */
          sfx("ok");
          if(res && res.failed){ BS.busy=true; box(tr("rs.impfail",{n:res.failed}),[{label:tr("bk.ok"), main:true, go:function(){ location.reload(); }}]); return; }
          box(tr("rs.done"));
          setTimeout(function(){ location.reload(); },800);
        });
      },function(e){
        if(window.console) console.error("Lo-PDA restore failed, writing the old data back", e);
        return P.replaceAll(old).then(function(){ sfx("err"); okBox(tr("rs.failed")); },function(e2){
          if(window.console) console.error("Lo-PDA rollback failed", e2);
          sfx("err"); BS.busy=false; renderLostRetry(old);
        });
      });
    },function(){ sfx("err"); okBox(tr("rs.failed")); });
  },function(){ sfx("err"); okBox(tr("rs.failed")); });
}
/* after the old data was saved (or not), keep offering to save it again until the user leaves */
function renderLostRetry(old){
  box(tr("rs.lost"),[{label:tr("bk.save"), main:true, go:function(){ sfx("tap"); startBackup(function(){ renderLostRetry(old); },old); }},
    {label:tr("bk.ok"), go:function(){ sfx("tap"); closeBox(); }}]);
}
/* the notes reminder counts a full backup as an export (apps/notes.js) */
LP.backup={last:function(){ return BS.last; }};

/* the storage line, on the backup page: the phone's usage plus the darkroom's film box (apps/darkroom.js) */
function renderStorage(){
  var el=$("set-storage"); el.textContent=tr("set.counting");
  var film=LP.darkroom ? LP.darkroom.summary().then(function(b){ return tr("set.box",{n:b.n, size:LP.darkroom.size(b.bytes)}); },function(){ return ""; }) : Promise.resolve("");
  if(navigator.storage && navigator.storage.estimate){
    Promise.all([navigator.storage.estimate(), navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false), film]).then(function(r){
      var kb=Math.max(1,Math.round((r[0].usage||0)/1024));
      el.textContent=tr("set.storage",{size:kb>1024?(kb/1024).toFixed(1)+" MB":kb+" KB"})+r[2]+tr(r[1]?"set.locked":"set.unlocked");
    }).catch(function(){ el.textContent=tr("set.nousage"); });
  } else film.then(function(t){ el.textContent=tr("set.nousage")+t; });
}
function openSettings(){
  show("settings"); renderSettings(); renderSense(); renderAi(); renderUpdate(); renderLast(); renderSavesRow();
}
function selectShareText(){
  var el=$("set-share-url"), sel=window.getSelection && window.getSelection();
  if(!el || !sel) return;
  var r=document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
}
var SHARE={drawn:false};
function openShare(){
  $("set-share-send").hidden=!navigator.share;
  /* the address never changes: draw once, the first time the page opens */
  if(SHARE.drawn) return;
  try{ window.LopdaQR.draw($("set-share-qr"),SHARE_URL,4); SHARE.drawn=true; }
  catch(e){ if(window.console) console.error("Lo-PDA QR failed",e); }
}
$("set-sense-open").onclick=function(){ sfx("tap"); show("set-sense"); };
$("set-sense-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-backup-open").onclick=function(){ sfx("tap"); show("set-backup"); };
$("set-backup-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-saves-open").onclick=function(){ sfx("tap"); show("set-saves"); };
$("set-saves-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-pad-open").onclick=function(){ sfx("tap"); show("set-pad"); };   /* gamepad.js fills the page */
$("set-pad-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-share-open").onclick=function(){ sfx("tap"); show("set-share"); };
$("set-share-back").onclick=function(){ sfx("tap"); openSettings(); };
$("set-about-open").onclick=function(){ sfx("tap"); show("set-about"); };
$("set-about-back").onclick=function(){ sfx("tap"); openSettings(); };
/* the share sheet and the clipboard need a real click, never pointerdown (CLAUDE.md) */
$("set-share-send").onclick=function(){
  sfx("tap");
  if(!navigator.share) return;
  try{
    var p=navigator.share({title:"Lo-PDA",url:SHARE_URL});
    if(p && p.catch) p.catch(function(e){ if(!(e && e.name==="AbortError") && window.console) console.error("Lo-PDA share failed",e); });
  }catch(e){}
};
$("set-share-copy").onclick=function(){
  var p=null;
  try{ if(navigator.clipboard && navigator.clipboard.writeText) p=navigator.clipboard.writeText(SHARE_URL); }catch(e){ p=null; }
  if(!p){ selectShareText(); toast(tr("set.share.manual")); sfx("err"); return; }
  p.then(function(){ toast(tr("set.share.copied")); sfx("ok"); },function(){ selectShareText(); toast(tr("set.share.manual")); sfx("err"); });
};

LP.builtin({id:"set-ai", view:"set-ai", quick:true,
  enter:function(){ renderAi(); },
  leave:function(){ resetModelPage(); AIRETURN=null; },
  lang:function(){ renderAi(); }
});
LP.builtin({id:"set-sense", view:"set-sense", quick:true,
  enter:function(){ renderSense(); },
  lang:function(){ renderSense(); }
});
LP.builtin({id:"set-backup", view:"set-backup", quick:true,
  enter:function(){ renderLast(); renderStorage(); countImp(); if(!BS.busy) $("set-backup-box").hidden=true; },
  lang:function(){ renderLast(); renderStorage(); renderImp(); }
});
LP.builtin({id:"set-saves", view:"set-saves", quick:true,
  enter:function(){ renderSaves(); },
  lang:function(){ renderSaves(); }
});
LP.builtin({id:"set-share", view:"set-share", quick:true,
  enter:function(){ openShare(); }
});
LP.builtin({id:"set-pad", view:"set-pad", quick:true});
LP.builtin({id:"set-about", view:"set-about", quick:true,
  enter:function(){ renderSettings(); },
  lang:function(){ renderSettings(); }
});
LP.builtin({id:"settings", label:"app.settings", icon:"settings", view:"settings", quick:true,
  open:function(){ openSettings(); },
  lang:function(){ renderSettings(); renderSense(); renderAi(); renderLast(); renderSavesRow(); },
  /* the page going away may be its last moment: the usage counted since the last write is written now */
  pause:function(){ if(MET.timer) saveMeter(); },
  /* a restore replaces the ledger and the budgets: nothing of ours may be written over them before the reload */
  restore:function(){ MET.loaded=false; clearTimeout(MET.timer); MET.timer=0; },
  ready:function(){
    readAi(); readMeter();
    /* a restore the page did not live to finish: say so on every start until a restore completes (platform.js, issue #278) */
    if(P.restorePending) P.restorePending().then(function(on){ if(on) toast(tr("rs.half")); },function(){});
    S.db.doc(BMETA).get().then(function(sn){ var d=sn.exists ? LP.own(sn.data()) : null; BS.last=d && +d.last || 0; BS.imp=!!(d && d.imports===true); renderLast(); renderImp(); }).catch(function(){});
  }});
})();
