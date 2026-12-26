/*
 * Lo-PDA runtime: the AI lines (decisions.md section 61), like a phone's SIM cards. Several keys, each for one provider in
 * ai.js's fixed table, each on or off; one default line, and programs that may each be sent down a line of their own.
 * Pure functions over a plain state object, no DOM, no LP and no storage: settings.js reads and writes the document
 * `data/users/local/ai` and hands it here; tests/ailines.test.mjs runs them in Node.
 *
 * The document, v:2:
 *   {v:2, next, lines:[{id, provider, n, key, url?, via?, model, visionModel, on, added, last?, eyes?}], def,
 *    use:{scripts|studio|score|pet|notes|apps: {line, model}}, key, model, scoreModel}
 * - model is what the line writes with, visionModel what it reads pictures with (Tape4's score reading, a store app's pictures); "" means the
 *   provider's default (on OpenRouter the score-model default, Sol).
 * - url is there on a "custom" line only (decisions.md section 122): the address its key belongs to, as ai.js cleanBase() made
 *   it. An address near the player (this computer, the home network) may have key "" (section 124). An older runtime does not know the provider "custom": it keeps the line with its url and key, and cannot use it.
 * - via "ollama" is there on a "custom" line made on the Ollama page (section 147): one line per installed model, called by
 *   the model's name, spoken to in Ollama's own API. An older runtime ignores it and uses the same address the other way.
 * - eyes {model, ok} is what the line test found out about pictures: that model read the letter, or it did not (section 127).
 * - use entries only pick a line. use.score.model is kept only while no OpenRouter line exists to take an old score model.
 * - notes (问问) and pet (跟它说一句) send what the player wrote themselves, so they never follow the default (section 155):
 *   their entry is {line, model, to, told}: the line the player picked after reading what is sent, who runs it
 *   (receiver()) and which edition of the words they read (TOLD); {line:"", off:true, told} is "no AI here"; seen: the
 *   sheet opened by itself once and was left without an answer. Without all of that pick() gives them no line. An entry
 *   from before has no told, and an older runtime that writes the document drops it: both are asked.
 * - "app:<id>" is a store app that says in its manifest ("aiSends") that it sends personal things: the same kind of entry,
 *   plus said, the app's own words as the player read them. Other words later are asked about again. The other store apps
 *   share the use "apps" and have no entry here.
 * - id is "l" + next, never reused after a delete, so a use entry cannot end up on a new line by accident.
 * - n numbers the lines of one provider ("DeepSeek", "DeepSeek 2"), fixed when the line is added.
 * - key / model / scoreModel at the top mirror the first OpenRouter line that is on: a phone still running an older cached
 *   runtime reads only those (v:1) and keeps working.
 * - A v:1 document {key, model, scoreModel} becomes line l1 on OpenRouter. Nothing here ever drops a line it does not
 *   understand (an unknown provider stays, unusable); a document from a newer Lo-PDA (v > 2) is not read at all.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var USES=["scripts","studio","score","pet","notes","apps"];   /* notes: 问问 (decisions.md section 120); apps: every store app that uses PAD.ai (section 118) */
/* the uses the player has to be told about and picks the line of; TOLD goes up when what they send, or the words about it
   (strings.js aipick.*), change enough that an old yes is not a yes to that: everyone is then asked again */
var OWN={notes:true, pet:true}, TOLD=1;

function str(x){ return typeof x==="string" ? x : ""; }
function copy(o){ var r={}, k; for(k in o) if(Object.prototype.hasOwnProperty.call(o,k)) r[k]=o[k]; return r; }
function empty(){ return {lines:[], def:"", use:{}, next:1, newer:false}; }
function num(id){ var m=/^l(\d+)$/.exec(id); return m ? +m[1] : 0; }
function find(st,id){ for(var i=0;i<st.lines.length;i++) if(st.lines[i].id===id) return st.lines[i]; return null; }
function prov(providers,id){ for(var i=0;i<providers.length;i++) if(providers[i].id===id) return providers[i]; return null; }

/* the document as read (null when there is none) -> the state. Never throws. */
function load(doc){
  var st=empty();
  if(!doc || typeof doc!=="object" || Array.isArray(doc)) return st;
  if(typeof doc.v==="number" && doc.v>2){ st.newer=true; return st; }
  if(doc.v===2 || Array.isArray(doc.lines)){
    var seen={}, top=0;
    (Array.isArray(doc.lines) ? doc.lines : []).forEach(function(l){
      if(!l || typeof l!=="object" || typeof l.id!=="string" || !l.id || seen[l.id] || typeof l.provider!=="string") return;
      /* every field the line has is kept, the ones we use are made sane */
      var c=copy(l);
      c.key=str(l.key); c.model=str(l.model); c.visionModel=str(l.visionModel); c.on=l.on!==false; c.n=+l.n>0 ? Math.floor(+l.n) : 1;
      seen[c.id]=true; top=Math.max(top,num(c.id));
      st.lines.push(c);
    });
    st.next=Math.max(+doc.next>0 ? Math.floor(+doc.next) : 1, top+1);
    st.def=str(doc.def);
    var u=doc.use && typeof doc.use==="object" ? doc.use : {};
    for(var k in u) if(Object.prototype.hasOwnProperty.call(u,k) && u[k] && typeof u[k]==="object")
      st.use[k]=useEntry(k,u[k]);
    adoptScoreModel(st);
    fixDef(st);
    return st;
  }
  /* v:1 (or no v at all): one OpenRouter key, its model and Tape4's score model */
  var key=str(doc.key), model=str(doc.model), score=str(doc.scoreModel);
  if(key){
    st.lines.push({id:"l1", provider:"openrouter", n:1, key:key, model:model, visionModel:score, on:true, added:0});
    st.next=2; st.def="l1";
  } else if(score) st.use.score={line:"", model:score};
  return st;
}

/* a use entry with only the fields it may have */
function useEntry(use,u){
  var e={line:str(u.line), model:str(u.model)};
  if(!own(use)) return e;
  if(+u.told>0){ e.told=+u.told; if(u.off===true) e.off=true; else e.to=str(u.to); if(typeof u.said==="string") e.said=u.said; }
  if(+u.seen>0) e.seen=+u.seen;
  return e;
}
function own(use){ return OWN[use]===true || /^app:/.test(use); }

/* An old score model (v:1 scoreModel, or an earlier v:2 use.score.model) belongs to an OpenRouter line's visionModel:
   the line the score use names, else the first OpenRouter line. Without one it waits in use.score.model. */
function adoptScoreModel(st){
  var u=st.use.score, l, i;
  if(!u || !u.model) return;
  l=u.line ? find(st,u.line) : null;
  if(!l) for(i=0;i<st.lines.length;i++) if(st.lines[i].provider==="openrouter"){ l=st.lines[i]; break; }
  if(!l || l.provider!=="openrouter") return;
  if(!l.visionModel) l.visionModel=u.model;
  u.model="";
  if(!u.line) delete st.use.score;
}

/* the state -> the document to write (with the v:1 mirror fields) */
function toDoc(st){
  var mirror=null;
  st.lines.forEach(function(l){ if(!mirror && l.on && l.provider==="openrouter" && l.key) mirror=l; });
  var use={}, k;
  for(k in st.use) use[k]=useEntry(k,st.use[k]);
  return {v:2, next:st.next, lines:st.lines.map(copy), def:st.def, use:use,
    key:mirror ? mirror.key : "", model:mirror ? mirror.model : "",
    scoreModel:mirror ? mirror.visionModel || "" : ""};
}

/* does this line have what it needs to call: a key, or an address near the player that asks for none (ai.js keyless) */
function ready(l,p){ return !!(l && (l.key || (p && p.keyless && p.keyless(l.url)))); }
/* a line can carry requests: on, with a key, for a provider in the table (and one that can see, when asked); a custom
   line also needs its address and a model, since there is no default for either */
function usable(l,providers,vision){
  var p=l && prov(providers,l.provider);
  return !!(p && l.on && ready(l,p) && (!vision || p.vision) && (!p.custom || (str(l.url) && l.model)));
}
/* the default is a line that is on; when it is turned off or deleted, the first line that is on takes over */
function fixDef(st){
  var d=find(st,st.def);
  if(d && d.on) return;
  st.def="";
  for(var i=0;i<st.lines.length;i++) if(st.lines[i].on){ st.def=st.lines[i].id; return; }
}

/* who a line's requests go to: a provider, or the host of an address the player typed */
function receiver(l){
  if(l.provider!=="custom") return l.provider;
  var m=/^[a-z]+:\/\/([^\/]+)/i.exec(str(l.url));
  return "custom:"+(m ? m[1].toLowerCase() : "");
}
/* Where a program that sends the player's own words stands -> {state, line}:
   "none": no line could carry it; "ask": the player has not been told and has not picked; "lost": they picked, and that
   line is gone, off, or goes to someone else now; "off": they said no AI here; "ready": line is the one they picked.
   said: a store app's words as they stand now (words() of aigate.js sends()); nothing for the built-in ones. */
function choice(st,use,providers,said){
  var u=st.use[use], l=u && u.line ? find(st,u.line) : null, any=false, i;
  var told=!!(u && u.told===TOLD && str(u.said)===str(said));
  /* no AI stays no AI, whatever the app says it sends now */
  if(u && u.off && (told || str(u.said))) return {state:"off", line:null};
  if(told && usable(l,providers,false) && receiver(l)===u.to) return {state:"ready", line:l};
  for(i=0;i<st.lines.length && !any;i++) any=usable(st.lines[i],providers,false);
  return {state:!any ? "none" : told ? "lost" : "ask", line:null};
}
/* the player's answer on the sheet: a line, or "" for no AI here */
function allow(st,use,id,said){
  var l=id ? find(st,id) : null, u;
  if(!own(use) || (id && !l)) return null;
  u=st.use[use]=l ? {line:id, model:"", to:receiver(l), told:TOLD} : {line:"", model:"", off:true, told:TOLD};
  if(said) u.said=str(said);
  return u;
}
/* the app is gone from this handheld, and so is what the player picked for it */
function forget(st,use){ if(!st.use[use]) return false; delete st.use[use]; return true; }
/* the sheet opened by itself and was left without an answer: it stays shut from now on, the program's own rows open it */
function setSeen(st,use){
  if(!own(use)) return null;
  var u=st.use[use] || (st.use[use]={line:"", model:""});
  u.seen=TOLD;
  return u;
}
function seen(st,use){ return !!(st.use[use] && st.use[use].seen===TOLD); }

/* the line a program's requests go down: its own choice if usable, else the default, else the first usable line.
   "score" (Tape4 reading a photo of a score) needs a line that can see. A program that sends the player's own words has
   the line they picked for it or none, whoever asks. */
function pick(st,use,providers,said){
  if(own(use)) return choice(st,use,providers,said).line;
  var vision=use==="score", u=st.use[use], l, i;
  if(u && u.line && usable(l=find(st,u.line),providers,vision)) return l;
  if(usable(l=find(st,st.def),providers,vision)) return l;
  for(i=0;i<st.lines.length;i++) if(usable(st.lines[i],providers,vision)) return st.lines[i];
  return null;
}
/* the model for that program on that line ("" lets ai.js use the provider's default). Reading a score uses the line's
   visionModel, else the provider's vision model (on OpenRouter scoreDefault, Tape4's default score model). */
function modelFor(st,use,line,providers,scoreDefault){
  var p=prov(providers,line.provider);
  if(use==="score"){
    if(line.visionModel) return line.visionModel;
    if(line.provider==="openrouter") return scoreDefault || "";
    return p && p.visionModel || line.model;
  }
  return line.model;
}
/* Can this line's vision model (as modelFor("score") names it) read a picture? "yes": the line test saw it read one, or it
   is the provider's own pick from the table; "no": the test saw it fail, or the provider has none; "maybe": nobody has
   tried a model the player typed. */
function eyes(line,model,providers){
  var p=line && prov(providers,line.provider), e=line && line.eyes;
  if(!p || !p.vision) return "no";
  if(e && typeof e==="object" && e.model===model && typeof e.ok==="boolean") return e.ok ? "yes" : "no";
  return !p.custom && (!line.visionModel || line.visionModel===p.visionModel) ? "yes" : "maybe";
}
function setEyes(st,id,model,ok){ var l=find(st,id); if(!l) return null; l.eyes={model:str(model), ok:!!ok}; return l; }
/* what a line is called: the provider's name, then 2, 3... for the second and third key of the same provider; an Ollama
   line is called by its model, which is all that tells it from the next one */
function name(line,providers,lang){
  if(line.via==="ollama") return line.model || "Ollama";
  var p=prov(providers,line.provider), base=p ? (p.name[lang] || p.name.en) : line.provider;
  return line.n>1 ? base+" "+line.n : base;
}

/* ---- changes; each returns the line touched (or true) and edits st in place ---- */
function add(st,provider,key,model,now,visionModel,url,via){
  var n=0;
  st.lines.forEach(function(l){ if(l.provider===provider && (l.via||"")===(via||"")) n=Math.max(n,l.n); });
  var l={id:"l"+st.next, provider:provider, n:n+1, key:str(key), model:str(model), visionModel:str(visionModel), on:true, added:now||0};
  if(url) l.url=str(url);
  if(via) l.via=via;
  st.next++; st.lines.push(l);
  adoptScoreModel(st);
  fixDef(st);
  return l;
}
/* the line that already goes to this model at this address, however it was made, or null */
function lineTo(st,url,model){
  function tag(m){ return String(m).replace(/:latest$/,""); }
  for(var i=0;i<st.lines.length;i++) if(st.lines[i].url===url && tag(st.lines[i].model)===tag(model)) return st.lines[i];
  return null;
}
/* an empty key keeps the old one, null drops it (a line that moves to a model near by); visionModel undefined leaves it as it is, and so does an empty url */
function edit(st,id,key,model,visionModel,url){
  var l=find(st,id); if(!l) return null;
  if(key) l.key=key; else if(key===null) l.key="";
  l.model=str(model);
  if(visionModel!==undefined) l.visionModel=str(visionModel);
  if(url){ if(l.url!==url){ delete l.eyes; delete l.via; } l.url=str(url); }   /* the same model name at another service is another model */
  return l;
}
/* turning a line off keeps its key */
function setOn(st,id,on){
  var l=find(st,id); if(!l) return null;
  l.on=!!on;
  if(!on) unsee(st,id);
  if(on && !find(st,st.def)) st.def=id;
  fixDef(st);
  return l;
}
/* a program lost its line: its sheet may open by itself once more */
function unsee(st,id){ for(var k in st.use) if(own(k) && st.use[k].line===id) delete st.use[k].seen; }
/* deleting a line drops its key, its models and every use entry that named it (a program that sends the player's own words
   keeps the entry: a line id is never used again, and "lost" is what its sheet then says) */
function remove(st,id){
  var i, k;
  for(i=0;i<st.lines.length;i++) if(st.lines[i].id===id){ st.lines.splice(i,1); break; }
  unsee(st,id);
  for(k in st.use) if(st.use[k].line===id && !(own(k) && st.use[k].told)){
    if(st.use[k].model) st.use[k].line=""; else delete st.use[k];
  }
  fixDef(st);
  return true;
}
function setDef(st,id){ var l=find(st,id); if(!l || !l.on) return null; st.def=id; return l; }
/* line "" means "follow the default"; the uses in OWN have allow() instead */
function choose(st,use,id){
  if(own(use)) return null;
  var u=st.use[use], model=u ? u.model : "";
  if(id) st.use[use]={line:id, model:model};
  else if(model) st.use[use]={line:"", model:model};
  else delete st.use[use];
  return true;
}
function setLast(st,id,last){ var l=find(st,id); if(!l) return null; l.last=last; return l; }
/* lines that are on, in order */
function onLines(st){ return st.lines.filter(function(l){ return l.on; }); }

/* Whether the line test's answer is right. "math": the number expect appears as a whole number (not next to another
   digit), ignoring anything before a final closing think tag; "letter": expect as a standalone ASCII letter,
   case-insensitive (not next to another letter). */
function checkAnswer(kind,text,expect){
  text=str(text);
  if(kind==="math"){
    var n=String(expect==null ? "" : expect), i=text.toLowerCase().lastIndexOf("</think");
    if(!/^\d+$/.test(n)) return false;
    if(i>=0) text=text.slice(i+7).replace(/^\s*>?/,"");
    return new RegExp("(^|[^0-9])"+n+"([^0-9]|$)").test(text);
  }
  if(kind==="letter"){
    var c=str(expect).toUpperCase();
    if(!/^[A-Z]$/.test(c)) return false;
    return new RegExp("(^|[^A-Za-z])"+c+"([^A-Za-z]|$)","i").test(text);
  }
  return false;
}

/* ---- the Ollama page (section 147) ----
   What this browser can do for the row in 添加线路. env: {ua, touch: navigator.maxTouchPoints, https, webkit} -> "": no row (a
   phone or a tablet: localhost is the phone itself), "no": a row that says to use Chrome (a WebKit browser keeps an https
   page from http addresses; the same browser on a page served over http is fine), "yes". */
function ollamaRow(env){
  var ua=String(env.ua||"");
  if(/iPhone|iPad|iPod|Android|Mobile/.test(ua) || (/Macintosh/.test(ua) && env.touch>1)) return "";
  return env.https && env.webkit ? "no" : "yes";
}
function ollamaOs(ua){ ua=String(ua||""); return /Windows/.test(ua) ? "win" : /Macintosh|Mac OS X/.test(ua) ? "mac" : "linux"; }
/* The one line that lets this page in, from Ollama's own FAQ (docs/faq.mdx of 0.40.26): launchctl for the Mac app, which
   forgets it at the next restart of the computer; a user variable on Windows; a drop-in for the systemd service on Linux,
   which is what "systemctl edit" writes. */
function ollamaLetIn(os,origin){
  if(!/^https?:\/\/[A-Za-z0-9.:\[\]-]+$/.test(origin)) return "";
  if(os==="mac") return 'launchctl setenv OLLAMA_ORIGINS "'+origin+'"';
  if(os==="win") return 'setx OLLAMA_ORIGINS "'+origin+'"';
  return "sudo mkdir -p /etc/systemd/system/ollama.service.d && printf '[Service]\\nEnvironment=\"OLLAMA_ORIGINS="+origin+
    "\"\\n' | sudo tee /etc/systemd/system/ollama.service.d/lopda.conf && sudo systemctl daemon-reload && sudo systemctl restart ollama";
}

window.LopdaAiLines={ollamaRow:ollamaRow, ollamaOs:ollamaOs, ollamaLetIn:ollamaLetIn, USES:USES, load:load, toDoc:toDoc, pick:pick, modelFor:modelFor, name:name, usable:usable, ready:ready, find:find,
  add:add, lineTo:lineTo, edit:edit, setOn:setOn, remove:remove, setDef:setDef, choose:choose, setLast:setLast, onLines:onLines,
  checkAnswer:checkAnswer, eyes:eyes, setEyes:setEyes, TOLD:TOLD, own:own, receiver:receiver, choice:choice, allow:allow, forget:forget, setSeen:setSeen, seen:seen};
})();
