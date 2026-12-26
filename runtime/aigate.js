/*
 * Lo-PDA runtime: the AI gateway for store apps (PAD.ai, SPEC.md 6.12, decisions.md section 118). An app sends text, and
 * since 1.22.7 pictures (section 127), and gets text back; the runtime picks the line and the key (an app may name one of the player's lines by its id, from
 * PAD.ai.lines()), so no key or address ever reaches the app. Every call is
 * metered in one ledger (the built-in programs' calls too) and checked against the player's budgets before it goes out.
 * Pure functions plus gate(env), which holds the queue and the calls in flight; the line, the request and the storage
 * come from env, so Node tests run it with fakes (tests/aigate.test.mjs). No DOM, no LP, no addresses.
 *
 * The ledger, `data/users/local/ai-usage`:
 *   {v:1, days:{"YYYY-MM-DD":{<who>:{calls, in, out, cached, est}}}, games:[{app, game, start, last, calls, in, out, end?,
 *     cached?, est?, cost?:{CNY, USD, of}}]}  cached and est since 1.22.21 (a game begun before has none); cost only while
 *     every call of the game went down a line whose price is known (ai.js PRICES)
 *   who is "app:<id>" for a store app, or a built-in use: scripts, studio, score, pet. est counts the calls whose numbers
 *   were estimated because the provider reported none. Days older than KEEP_DAYS and games past KEEP_GAMES are dropped.
 *   It never holds what was said.
 * The budgets, `data/users/local/ai-apps`:
 *   {v:1, all:<tokens a month, all store apps together>, apps:{<id>:{off?, game?, day?, month?}}}
 *   A missing number means the default (DEFAULTS); tokens are input and output together.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LIMITS={inChars:65536, maxOut:1500, defOut:400, messages:64, perAppLive:3, allLive:4, perMinute:60, idLen:24, queue:16, tries:3};
/* a call that failed on the way (the line timed out or dropped, the provider was overloaded, limited the rate or sent nothing) is sent
   again by the gate, up to LIMITS.tries in all, after these waits: the app hears of each try (onRetry) and gets the
   error only when the last one failed too. Its own rules (a wrong answer) stay the app's to retry. */
var RETRY=["timeout","offline","server","rate","empty"], RETRY_WAIT=[2000,5000];
/* "rate": the provider said too many requests (HTTP 429; the line answers "busy", which the gate keeps for its own full
   queue). Its tries wait longer, or as long as the provider's Retry-After asks (60 s at most), and that line then takes one
   call at a time for RATE_COOL ms, RATE_GAP ms apart, so a game whose six seats ask at once on a small account (a few
   calls a minute) slows down instead of failing. Another limit within the cool-down starts it again. */
var RATE_WAIT=[10000,30000], RATE_COOL=60000, RATE_GAP=5000;
/* a game and a day were 500,000 and 1,000,000 until 1.22.2: a measured four-round 谁是卧底 took about 340,000, and a long one
   with ties went past 500,000 by round 3 and finished on rule bots (decisions.md section 119) */
var DEFAULTS={game:2000000, day:3000000, month:10000000, all:20000000};
/* An app's pictures (decisions.md section 127): at most max in one call, each scaled down to side px on its long edge before
   it leaves; a four-tone picture is enlarged to about up px; an edge under thin px is no picture a model can read (Qwen
   refuses 10); chars is a 2 MB file (what PAD.importFile gives at most) as a data: URL. */
var PICTURES={max:4, side:1024, up:512, thin:16, chars:Math.ceil(2*1024*1024*4/3)+64};
var KEEP_DAYS=400, KEEP_GAMES=50, BUILTIN=["scripts","studio","score","pet"];

function own(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }
/* money: a call costs a hundredth of a cent, so no rounding here */
function sum(x){ return typeof x==="number" && isFinite(x) && x>=0 ? x : 0; }
function num(x){ return typeof x==="number" && isFinite(x) && x>=0 ? Math.floor(x) : 0; }
function pad2(n){ return n<10 ? "0"+n : ""+n; }
/* the player's own calendar day and month, as the keys of the ledger */
function dayKey(t){ var d=new Date(t); return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate()); }
function monthKey(t){ return dayKey(t).slice(0,7); }

/* A rough token count, used only before the answer (to reserve the budget) and when a provider reports none. CJK counts
   one token a character (on the high side: a budget should stop early, not late); everything else four characters. */
function estimate(text){
  if(typeof text!=="string" || !text) return 0;
  var wide=0, other=0, i, c;
  for(i=0;i<text.length;i++){
    c=text.charCodeAt(i);
    if((c>=0x2e80 && c<=0x9fff) || (c>=0xac00 && c<=0xd7af) || (c>=0xf900 && c<=0xfaff) || (c>=0xff00 && c<=0xffef)) wide++;
    else other++;
  }
  return wide+Math.ceil(other/4);
}
/* the text of messages, also when a built-in sends a picture (only the text parts count) */
function messagesText(msgs){
  var out="";
  (Array.isArray(msgs) ? msgs : []).forEach(function(m){
    if(!m) return;
    if(typeof m.content==="string") out+=m.content+"\n";
    else if(Array.isArray(m.content)) m.content.forEach(function(p){ if(p && typeof p.text==="string") out+=p.text+"\n"; });
  });
  return out;
}

/* What one picture costs, on the high side: one token a 28 x 28 patch, Anthropic's rule. OpenAI and Qwen count 32 x 32
   patches (OpenAI times 1.2), which comes to less (their docs, 2026-12-23). A picture whose size is unknown counts as a
   whole side x side one. */
function pictureTokens(w,h){
  if(!(w>0 && h>0)) w=h=PICTURES.side;
  return Math.ceil(w/28)*Math.ceil(h/28);
}
/* text and pictures together, for a call whose provider reported no counts */
function estimateMessages(msgs){
  var n=estimate(messagesText(msgs));
  (Array.isArray(msgs) ? msgs : []).forEach(function(m){
    if(m && Array.isArray(m.content)) m.content.forEach(function(p){ if(p && p.type==="image_url") n+=pictureTokens(0,0); });
  });
  return n;
}
/* the size a picture is sent at, never larger than it is; null for a sliver */
function fit(w,h){
  var k=Math.min(1,PICTURES.side/Math.max(w,h)), s={w:Math.round(w*k), h:Math.round(h*k)};
  return s.w>=PICTURES.thin && s.h>=PICTURES.thin ? s : null;
}
/* how many times a four-tone picture (the camera's 128 x 112, an app's own screen) is enlarged */
function enlarge(w,h){ return Math.max(1,Math.ceil(PICTURES.up/Math.max(w,h))); }
/* One picture as an app hands it over: a data: URL of a picture (PAD.importFile, canvas.toDataURL) or a four-tone picture
   {w, h, px} (PAD.camera.snap). An address is refused, so the runtime never fetches for an app. -> null or "bad" | "big" */
function pictureWhy(p){
  var i, n;
  if(typeof p==="string"){
    if(!/^data:image\/(jpeg|jpg|png|webp|gif|heic|heif);base64,/i.test(p.slice(0,40))) return "bad";
    return p.length>PICTURES.chars ? "big" : null;
  }
  if(!p || typeof p!=="object" || typeof p.w!=="number" || typeof p.h!=="number" || Math.floor(p.w)!==p.w || Math.floor(p.h)!==p.h) return "bad";
  if(p.w>PICTURES.side || p.h>PICTURES.side) return "big";
  n=p.w*p.h;
  if(p.w<PICTURES.thin || p.h<PICTURES.thin || !p.px || typeof p.px!=="object" || p.px.length!==n) return "bad";
  for(i=0;i<n;i++) if(p.px[i]!==0 && p.px[i]!==1 && p.px[i]!==2 && p.px[i]!==3) return "bad";
  return null;
}
/* does this request, unchecked, carry pictures? (store.js: which question to ask the player) */
function hasPictures(req){
  return !!(req && Array.isArray(req.messages) && req.messages.some(function(m){ return m && Array.isArray(m.pictures) && m.pictures.length; }));
}
/* checked messages plus the pictures made ready ([{url}], in order) -> the messages for the line, pictures before the
   words, as the providers advise */
function withPictures(msgs,ready){
  var at=0;
  return msgs.map(function(m){
    if(!m.pictures) return m;
    var parts=m.pictures.map(function(){ return {type:"image_url", image_url:{url:ready[at++].url}}; });
    if(m.content) parts.push({type:"text", text:m.content});
    return {role:m.role, content:parts};
  });
}

/* ---- what an app says it sends (SPEC.md 6.12, manifest "aiSends"; decisions.md section 156) ----
   {zh:{when, out, not}, en:{...}}: an app that sends personal things has it, and its player reads it and picks the line.
   sends(x): what the runtime keeps of it. An app that says anything at all is a declared one, however badly it says it, so a
   mistake here never sends a declared app down the default line: null only when there is nothing. A language that is
   missing is read in the other one. sendsWhy(x): what tools/check-app.mjs says is wrong, or "". */
var SENDS={when:120, out:400, not:200};
function sendsText(x,l,k){ var t=x && x[l] && x[l][k]; return typeof t==="string" ? t.replace(/\s+/g," ").trim() : ""; }
function sends(x){
  if(x===undefined || x===null || x===false) return null;
  var r={zh:{},en:{}}, k;
  for(k in SENDS){
    r.zh[k]=(sendsText(x,"zh",k) || sendsText(x,"en",k)).slice(0,SENDS[k]);
    r.en[k]=(sendsText(x,"en",k) || sendsText(x,"zh",k)).slice(0,SENDS[k]);
  }
  return r;
}
function sendsWhy(x){
  var l, k, i, langs=["zh","en"], t;
  if(!x || typeof x!=="object" || Array.isArray(x)) return 'aiSends must be {"zh": {"when", "out", "not"}, "en": {...}}';
  for(l in x) if(own(x,l) && langs.indexOf(l)<0) return 'aiSends."'+l+'" is unknown (zh and en only)';
  for(i=0;i<2;i++){
    l=langs[i];
    if(!x[l] || typeof x[l]!=="object") return "aiSends needs both languages: "+l+" is missing";
    for(k in x[l]) if(own(x[l],k) && !own(SENDS,k)) return "aiSends."+l+'."'+k+'" is unknown (when, out, not)';
    for(k in SENDS){
      t=sendsText(x,l,k);
      if(!t) return "aiSends."+l+"."+k+" is missing";
      if(t.length>SENDS[k]) return "aiSends."+l+"."+k+" is too long ("+t.length+" of "+SENDS[k]+" characters)";
    }
  }
  return "";
}
/* one string that changes with any of the words, kept with the player's answer (ailines.js said) */
function words(s){ return s ? JSON.stringify([s.zh.when,s.zh.out,s.zh.not,s.en.when,s.en.out,s.en.not]) : ""; }

function idOk(s){ return typeof s==="string" && s.length>=1 && s.length<=LIMITS.idLen && /^[A-Za-z0-9_.-]+$/.test(s); }
/* An app's request, checked and copied: only what the gateway knows survives. -> {ok:true, r} | {ok:false, code}
   code "bad": not a request; "big": too long. Nothing an app sends can name a model, an address or tools. Pictures go on a
   user message as pictures:[...] (pictureWhy above); r.pictures counts them and is there only when there are some.
   line: one of the player's own lines by its id ("l3"), as PAD.ai.lines() listed it; the runtime checks it is still on. */
function clean(req){
  if(!req || typeof req!=="object") return {ok:false, code:"bad"};
  var msgs=req.messages, out=[], chars=0, pics=0, i, j, m, c, why;
  if(!Array.isArray(msgs) || !msgs.length) return {ok:false, code:"bad"};
  if(msgs.length>LIMITS.messages) return {ok:false, code:"big"};
  for(i=0;i<msgs.length;i++){
    m=msgs[i];
    if(!m || typeof m!=="object" || typeof m.content!=="string") return {ok:false, code:"bad"};
    if(m.role!=="system" && m.role!=="user" && m.role!=="assistant") return {ok:false, code:"bad"};
    chars+=m.content.length;
    c={role:m.role, content:m.content};
    if(m.pictures!=null){
      if(!Array.isArray(m.pictures)) return {ok:false, code:"bad"};
      if(m.pictures.length){
        if(m.role!=="user") return {ok:false, code:"bad"};
        pics+=m.pictures.length;
        if(pics>PICTURES.max) return {ok:false, code:"big"};
        for(j=0;j<m.pictures.length;j++) if((why=pictureWhy(m.pictures[j]))) return {ok:false, code:why};
        c.pictures=m.pictures.slice();
      }
    }
    out.push(c);
  }
  if(chars>LIMITS.inChars) return {ok:false, code:"big"};
  var max=req.max==null ? LIMITS.defOut : req.max;
  if(typeof max!=="number" || !isFinite(max) || max<1) return {ok:false, code:"bad"};
  if(max>LIMITS.maxOut) return {ok:false, code:"big"};
  var r={messages:out, max:Math.floor(max), json:req.json===true, game:"", who:""};
  if(pics) r.pictures=pics;
  if(req.temperature!=null){
    if(typeof req.temperature!=="number" || !(req.temperature>=0 && req.temperature<=1.5)) return {ok:false, code:"bad"};
    r.temperature=req.temperature;
  }
  if(req.game!=null){ if(!idOk(req.game)) return {ok:false, code:"bad"}; r.game=req.game; }
  if(req.who!=null){ if(!idOk(req.who)) return {ok:false, code:"bad"}; r.who=req.who; }
  /* quick: a short turn (a game move): the runtime asks the provider to keep its thinking short (ai.js quick) */
  if(req.quick===true) r.quick=true;
  if(req.line!=null){ if(typeof req.line!=="string" || !/^l\d{1,6}$/.test(req.line)) return {ok:false, code:"bad"}; r.line=req.line; }
  return {ok:true, r:r};
}

/* the first whole JSON object in a model's answer (models wrap it in words or a ``` fence), parsed; null when there is none */
function extractJson(text){
  if(typeof text!=="string") return null;
  /* a local model may write its thinking into the answer: only what follows it counts */
  var past=text.toLowerCase().lastIndexOf("</think>");
  if(past>=0) text=text.slice(past+8);
  var start=text.indexOf("{");
  while(start>=0){
    var depth=0, inStr=false, esc=false, i, c;
    for(i=start;i<text.length;i++){
      c=text.charAt(i);
      if(inStr){ if(esc) esc=false; else if(c==="\\") esc=true; else if(c==="\"") inStr=false; continue; }
      if(c==="\"") inStr=true;
      else if(c==="{") depth++;
      else if(c==="}" && --depth===0){
        try{ var v=JSON.parse(text.slice(start,i+1)); if(v && typeof v==="object" && !Array.isArray(v)) return v; }catch(e){}
        break;
      }
    }
    start=text.indexOf("{",start+1);
  }
  return null;
}

/* ---- the ledger ---- */
function emptyLedger(){ return {v:1, days:{}, games:[]}; }
function entry(e){ return {calls:num(e && e.calls), "in":num(e && e["in"]), out:num(e && e.out), cached:num(e && e.cached), est:num(e && e.est)}; }
/* the document as read -> a ledger this runtime can trust (anything odd is dropped, never thrown on) */
function loadLedger(doc){
  var led=emptyLedger(), d, w;
  if(!doc || typeof doc!=="object" || doc.v!==1) return led;
  if(doc.days && typeof doc.days==="object") for(d in doc.days) if(own(doc.days,d) && /^\d{4}-\d\d-\d\d$/.test(d)){
    var day=doc.days[d], copy={};
    if(!day || typeof day!=="object") continue;
    for(w in day) if(own(day,w) && typeof w==="string" && w.length<=40) copy[w]=entry(day[w]);
    led.days[d]=copy;
  }
  if(Array.isArray(doc.games)) doc.games.forEach(function(g){
    if(!g || typeof g!=="object" || typeof g.app!=="string" || !idOk(g.game)) return;
    var c={app:g.app, game:g.game, start:num(g.start), last:num(g.last), calls:num(g.calls), "in":num(g["in"]), out:num(g.out)};
    if(g.end) c.end=num(g.end);
    if(typeof g.cached==="number"){ c.cached=num(g.cached); c.est=num(g.est); }
    if(g.cost && typeof g.cost==="object" && typeof g.cost.of==="string") c.cost={CNY:sum(g.cost.CNY), USD:sum(g.cost.USD), of:g.cost.of.slice(0,20)};
    led.games.push(c);
  });
  return led;
}
function toDoc(led){ return {v:1, days:led.days, games:led.games}; }
/* drop days past KEEP_DAYS, games past KEEP_GAMES (the most recent kept) */
function prune(led,now){
  var cut=dayKey(now-KEEP_DAYS*86400000), d;
  for(d in led.days) if(own(led.days,d) && d<cut) delete led.days[d];
  if(led.games.length>KEEP_GAMES){
    led.games.sort(function(a,b){ return b.last-a.last; });
    led.games.length=KEEP_GAMES;
  }
}
function findGame(led,app,game){
  for(var i=0;i<led.games.length;i++) if(led.games[i].app===app && led.games[i].game===game) return led.games[i];
  return null;
}
/* what tokens cost at a price from ai.js priceOf() -> {CNY, USD, of}, or null without one */
function costOf(use,price){
  if(!price) return null;
  var c=Math.min(num(use.cached),num(use["in"])), n=num(use["in"])-c, o=num(use.out);
  function at(p){ return (c*p.cached+n*p["in"]+o*p.out)/1e6; }
  return {CNY:at(price.CNY), USD:at(price.USD), of:price.of};
}
/* one finished call: use {in, out, cached, est, cost?} where est is true when the numbers are estimates */
function record(led,who,use,now,app,game){
  var d=dayKey(now), day=led.days[d] || (led.days[d]={}), e=day[who] || (day[who]=entry(null));
  e.calls++; e["in"]+=num(use["in"]); e.out+=num(use.out); e.cached+=num(use.cached); if(use.est) e.est++;
  if(app && game){
    var g=findGame(led,app,game);
    if(!g){ g={app:app, game:game, start:now, last:now, calls:0, "in":0, out:0, cached:0, est:0, cost:{CNY:0, USD:0, of:""}}; led.games.push(g); }
    g.last=now; g.calls++; g["in"]+=num(use["in"]); g.out+=num(use.out);
    if(typeof g.cached==="number"){ g.cached+=num(use.cached); if(use.est) g.est++; }
    /* one call at an unknown price and the sum would be short: the game has none from then on */
    if(g.cost && use.cost){
      g.cost.CNY+=use.cost.CNY; g.cost.USD+=use.cost.USD;
      if(use.cost.of) g.cost.of=!g.cost.of || g.cost.of===use.cost.of ? use.cost.of : "-";
    } else delete g.cost;
  }
  prune(led,now);
}
function endGame(led,app,game,now){ var g=findGame(led,app,game); if(g && !g.end){ g.end=now; return true; } return false; }
/* tokens (in + out) one who spent on the days whose key starts with prefix ("2026-12" for a month, a whole day key for a day) */
function spentBy(led,who,prefix){
  var t=0, d, e;
  for(d in led.days) if(own(led.days,d) && d.indexOf(prefix)===0){ e=led.days[d][who]; if(e) t+=e["in"]+e.out; }
  return t;
}
function appsMonth(led,now){
  var m=monthKey(now), t=0, d, w, day;
  for(d in led.days) if(own(led.days,d) && d.indexOf(m)===0){
    day=led.days[d];
    for(w in day) if(own(day,w) && w.indexOf("app:")===0) t+=day[w]["in"]+day[w].out;
  }
  return t;
}
/* one game's totals as the app gets them (PAD.ai.usage): cached, est and cost only where the ledger has them */
function gameUse(led,app,game){
  var g=findGame(led,app,game), u={calls:0, "in":0, out:0};
  if(!g) return u;
  u.calls=g.calls; u["in"]=g["in"]; u.out=g.out;
  if(typeof g.cached==="number"){ u.cached=g.cached; u.est=g.est; }
  if(g.cost) u.cost={CNY:g.cost.CNY, USD:g.cost.USD, of:g.cost.of==="-" ? "" : g.cost.of};
  return u;
}
function gameSpent(led,app,game){ var g=findGame(led,app,game); return g ? g["in"]+g.out : 0; }
/* the month's and today's totals for each who, for the usage page: [{who, today:{calls,in,out}, month:{calls,in,out,est}}] */
function rows(led,now){
  var today=dayKey(now), m=monthKey(now), by={}, d, w, day, e, r;
  for(d in led.days) if(own(led.days,d) && d.indexOf(m)===0){
    day=led.days[d];
    for(w in day) if(own(day,w)){
      e=day[w];
      r=by[w] || (by[w]={who:w, today:{calls:0,"in":0,out:0}, month:{calls:0,"in":0,out:0,est:0}});
      r.month.calls+=e.calls; r.month["in"]+=e["in"]; r.month.out+=e.out; r.month.est+=e.est;
      if(d===today){ r.today.calls+=e.calls; r.today["in"]+=e["in"]; r.today.out+=e.out; }
    }
  }
  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a,b){
    return (b.month["in"]+b.month.out)-(a.month["in"]+a.month.out) || (a.who<b.who ? -1 : 1);
  });
}

/* has this one ever sent anything, as far back as the ledger goes? */
function used(led,who){ for(var d in led.days) if(own(led.days,d) && own(led.days[d],who)) return true; return false; }

/* ---- the budgets ---- */
function cap(x){ return typeof x==="number" && isFinite(x) && x>=0 ? Math.floor(x) : null; }
function loadBudget(doc){
  var b={v:1, all:null, apps:{}}, id, a;
  if(!doc || typeof doc!=="object" || doc.v!==1) return b;
  b.all=cap(doc.all);
  if(doc.apps && typeof doc.apps==="object") for(id in doc.apps) if(own(doc.apps,id) && /^[a-z0-9-]{3,32}$/.test(id)){
    a=doc.apps[id];
    if(!a || typeof a!=="object") continue;
    var c={};
    if(a.off===true) c.off=true;
    ["game","day","month"].forEach(function(k){ var v=cap(a[k]); if(v!=null) c[k]=v; });
    b.apps[id]=c;
  }
  return b;
}
function budgetDoc(b){ var o={v:1, apps:b.apps}; if(b.all!=null) o.all=b.all; return o; }
/* one app's caps with the defaults filled in */
function limitsFor(b,app){
  var a=b.apps[app] || {};
  return {off:a.off===true, game:a.game!=null ? a.game : DEFAULTS.game, day:a.day!=null ? a.day : DEFAULTS.day,
    month:a.month!=null ? a.month : DEFAULTS.month, all:b.all!=null ? b.all : DEFAULTS.all};
}
/* What is left for an app now, held = tokens reserved by calls in flight {app:{id:n}, game:{"id/game":n}, all:n}. */
function left(led,b,app,game,held,now){
  var L=limitsFor(b,app), h=held || {}, ha=(h.app && h.app[app]) || 0;
  var day=L.day-spentBy(led,"app:"+app,dayKey(now))-ha;
  var month=L.month-spentBy(led,"app:"+app,monthKey(now))-ha;
  var all=L.all-appsMonth(led,now)-(h.all || 0);
  var out={day:Math.max(0,day), month:Math.max(0,Math.min(month,all))};
  if(game) out.game=Math.max(0,L.game-gameSpent(led,app,game)-((h.game && h.game[app+"/"+game]) || 0));
  return out;
}
/* may a call that needs `need` tokens go out? null, or "off" (the player turned this app's AI off) or "over" */
function allow(led,b,app,game,need,held,now){
  if(limitsFor(b,app).off) return "off";
  var l=left(led,b,app,game,held,now);
  if(l.day<need || l.month<need || (game && l.game<need)) return "over";
  return null;
}

/* at most LIMITS.perMinute starts a minute per app. take(app, now) -> true and counts it, or false;
   take.wait(app, now) -> ms until the next start may go (0: now), counting nothing */
function limiter(){
  var seen={};
  function recent(app,now){ var list=(seen[app] || []).filter(function(t){ return now-t<60000; }); seen[app]=list; return list; }
  function take(app,now){
    var list=recent(app,now);
    if(list.length>=LIMITS.perMinute) return false;
    list.push(now); return true;
  }
  take.wait=function(app,now){
    var list=recent(app,now);
    return list.length<LIMITS.perMinute ? 0 : Math.max(1, list[list.length-LIMITS.perMinute]+60000-now);
  };
  return take;
}

/* The gate: one per runtime. env = {now(), ledger(), budget(), changed(), ask(q) -> Promise with .stop(), later?(fn, ms)}
   A call over the per-minute rate waits in the queue for its turn (later, else setTimeout) rather than failing: a game
   that asks in bursts slows down instead of losing its turns to the fallback.
   ledger() and budget() return the live objects (changed() is called after the ledger changes, so the caller can save);
   ask(q) sends q = {app, messages, max, temperature, line?, quick?, pictures?, onText, onUsage} down the store apps' line (or the player's line
   q.line, which ask checks) and is the only way out.
   near(line) -> is that line ("" for the runtime's own pick) a model on the player's own computer? Those take turns by
   model: a vote of twelve seats over three models that do not fit in memory together loaded a model twelve times, and
   three times this way (decisions.md section 147). Lines elsewhere are never held up by it.
   price(r) -> what the model that answers costs now (ai.js priceOf()), or null.
   For a call with pictures, env also has sees(r) -> null or the code that refuses it before anything is opened ("blind":
   the line cannot read pictures) and pictures(list) -> Promise<[{url, w, h}]> (pictures.js ready). consent(ready) ->
   Promise<boolean> is the caller's question to the player, asked with the very pictures that would go out; without one the
   answer is no. Such a call is in no queue until then and costs nothing; a call without pictures never comes near this.
   chat(app, req, onText, onRetry, consent) -> Promise of {text, json?, usage:{in, out, cached, est}} with .stop(); rejects with
   e.code and e.tries (how many times it went out). onRetry({n, of, why}) is called before try n of `of` goes out, after
   try n-1 failed with why: the text streamed so far is void, the next try starts it again. */
function gate(env){
  var live=[], queue=[], waits=[], prep=[], opening=Promise.resolve(), cool={}, lastGo={}, lastNear=null, held={app:{}, game:{}, all:0}, rate=limiter();
  function liveOf(app){ var n=0; live.forEach(function(c){ if(c.app===app) n++; }); return n; }
  /* the line a call goes down ("" for the runtime's own pick), for the provider's rate limit */
  function lane(c){ return c.r.line || ""; }
  function laneLive(l){ var n=0; live.forEach(function(c){ if(lane(c)===l) n++; }); return n; }
  function isNear(l){ return !!(env.near && env.near(l)); }
  /* another model of the player's own computer is at work */
  function crossed(c){ return isNear(lane(c)) && live.some(function(x){ return lane(x)!==lane(c) && isNear(lane(x)); }); }
  /* the queue in the order it is served: calls for the model that is in memory first, the rest as they came */
  function inTurn(){
    if(lastNear===null) return queue.slice();
    return queue.filter(function(c){ return lane(c)===lastNear; }).concat(queue.filter(function(c){ return lane(c)!==lastNear; }));
  }
  function hold(c,sign){
    held.app[c.app]=(held.app[c.app] || 0)+sign*c.need;
    if(c.r.game) held.game[c.app+"/"+c.r.game]=(held.game[c.app+"/"+c.r.game] || 0)+sign*c.need;
    held.all+=sign*c.need;
  }
  function fail(code){ var e=new Error(code); e.code=code; return e; }
  var timer=null, timerAt=0;
  function wake(ms){
    var at=env.now()+ms;
    if(timer && timerAt<=at) return;
    timerAt=at;
    var later=env.later || function(fn,d){ return setTimeout(fn,d); };
    timer=later(function(){ timer=null; pump(); },ms);
  }
  function pump(){
    var list=inTurn();
    for(var i=0;i<list.length && live.length<LIMITS.allLive;i++){
      var c=list[i];
      if(queue.indexOf(c)<0) continue;
      if(liveOf(c.app)>=LIMITS.perAppLive || crossed(c)) continue;
      var cl=cool[lane(c)];
      if(cl && cl>env.now()){
        if(laneLive(lane(c))>=1) continue;
        var gap=(lastGo[lane(c)] || 0)+RATE_GAP-env.now();
        if(gap>0){ wake(gap); continue; }
      }
      var w=rate.wait(c.app,env.now());
      if(w>0){ wake(w); continue; }
      rate(c.app,env.now());
      lastGo[lane(c)]=env.now();
      queue.splice(queue.indexOf(c),1);
      if(isNear(lane(c))) lastNear=lane(c);
      start(c);
    }
  }
  /* the try failed on the way: wait, then back to the head of the queue (the rate and the budget are checked again) */
  function again(c,why,asked){
    var n=c.tries+1;
    if(c.onRetry) try{ c.onRetry({n:n, of:LIMITS.tries, why:why}); }catch(e){}
    c.waiting=true; waits.push(c);
    var later=env.later || function(fn,d){ return setTimeout(fn,d); };
    later(function(){
      var k=waits.indexOf(c); if(k>=0) waits.splice(k,1);
      if(!c.waiting) return;
      c.waiting=false;
      queue.unshift(c); pump();
    },why==="rate" ? Math.max(asked || 0,RATE_WAIT[Math.min(c.tries,RATE_WAIT.length)-1]) : RETRY_WAIT[Math.min(c.tries,RETRY_WAIT.length)-1]);
  }
  function start(c){
    /* the budget is checked when the call really goes out: calls queued together cannot overspend it */
    var why=allow(env.ledger(),env.budget(),c.app,c.r.game,c.need,held,env.now());
    if(why){ var e0=fail(why); e0.tries=c.tries; c.reject(e0); return; }
    c.tries++;
    hold(c,1); live.push(c);
    var usage=null, text="";
    var q={app:c.app, messages:c.r.messages, max:c.r.max, onUsage:function(u){ usage=u; },
      onText:function(piece,all){ text=all; if(c.onText) try{ c.onText(piece,all); }catch(e){} }};
    if(c.r.temperature!=null) q.temperature=c.r.temperature;
    if(c.r.line) q.line=c.r.line;
    if(c.r.json) q.json=true;  /* only a model near the player is told so (ai.js) */
    if(c.r.pictures) q.pictures=true;  /* the line's vision model reads it */
    if(c.r.quick) q.quick=true;
    else q.room=true;  /* a turn that may think gets room for its thinking in max_tokens (ai.js) */
    var p=env.ask(q);
    c.call=p;
    if(c.stopped && p.stop) p.stop();
    function settle(got,err){
      var i=live.indexOf(c); if(i>=0) live.splice(i,1);
      hold(c,-1);
      /* a provider that reported nothing is estimated; a call that failed before any text cost nothing to meter */
      var u=usage ? {"in":num(usage["in"]), out:num(usage.out), cached:num(usage.cached), est:false}
        : (got || text) ? {"in":c.inEst, out:estimate(got || text), cached:0, est:true} : null;
      if(u){
        var m={"in":u["in"], out:u.out, cached:u.cached, est:u.est, cost:costOf(u,env.price ? env.price(c.r) : null)};
        record(env.ledger(),"app:"+c.app,m,env.now(),c.app,c.r.game || ""); if(env.changed) env.changed();
      }
      if(err && err.code==="busy"){ var e2=fail("rate"); if(err.wait) e2.wait=err.wait; err=e2; }
      if(err && err.code==="rate") cool[lane(c)]=env.now()+RATE_COOL;
      if(err && !c.stopped && RETRY.indexOf(err.code)>=0 && c.tries<LIMITS.tries){ again(c,err.code,err.wait); pump(); return; }
      pump();
      if(err){ err.tries=c.tries; c.reject(err); }
      else {
        var res={text:got, usage:u || {"in":0, out:0, cached:0, est:true}};
        if(c.r.json){
          var j=extractJson(got);
          if(!j){ var e=fail("badjson"); e.text=got; e.usage=res.usage; c.reject(e); return; }
          res.json=j;
        }
        c.resolve(res);
      }
    }
    p.then(function(got){ settle(got,null); },function(e){ settle("",e && typeof e.code==="string" ? e : fail("offline")); });
  }
  /* open the pictures (one call at a time), ask the player, then into the queue like any other call */
  function prepare(c,consent){
    var list=[];
    function out(){ var i=prep.indexOf(c); if(i<0) return false; prep.splice(i,1); return true; }
    c.r.messages.forEach(function(m){ if(m.pictures) list=list.concat(m.pictures); });
    prep.push(c);
    var open=opening.then(function(){ return prep.indexOf(c)<0 ? null : env.pictures(list); });
    opening=open.then(function(){},function(){});
    open.then(function(ready){
      if(!ready || prep.indexOf(c)<0) return false;
      c.r.messages=withPictures(c.r.messages,ready);
      ready.forEach(function(p){ c.inEst+=pictureTokens(p.w,p.h); });
      c.need=c.inEst+c.r.max;
      /* asked last: the player is not bothered about a call that the budget refuses anyway */
      var why=allow(env.ledger(),env.budget(),c.app,c.r.game,c.need,held,env.now());
      if(why) throw fail(why);
      return consent ? consent(ready) : false;
    }).then(function(yes){
      if(!out()) return;
      if(yes!==true){ c.reject(fail("denied")); return; }
      queue.push(c); pump();
    },function(e){ if(out()) c.reject(e && typeof e.code==="string" ? e : fail("bad")); });
  }
  function chat(app,req,onText,onRetry,consent){
    var c={app:app, onText:onText, onRetry:typeof onRetry==="function" ? onRetry : null, stopped:false, tries:0}, ok=clean(req);
    var pr=new Promise(function(resolve,reject){ c.resolve=resolve; c.reject=reject; });
    pr.stop=function(){
      c.stopped=true;
      if(c.waiting){ c.waiting=false; waits.splice(waits.indexOf(c),1); c.reject(fail("stopped")); return; }
      var i=queue.indexOf(c);
      if(i>=0){ queue.splice(i,1); c.reject(fail("stopped")); return; }
      i=prep.indexOf(c);
      if(i>=0){ prep.splice(i,1); c.reject(fail("stopped")); return; }
      if(c.call && c.call.stop) c.call.stop();
    };
    if(!ok.ok){ c.reject(fail(ok.code)); return pr; }
    c.r=ok.r;
    c.inEst=estimate(messagesText(c.r.messages));
    c.need=c.inEst+c.r.max;
    var why=allow(env.ledger(),env.budget(),app,c.r.game,c.need,held,env.now());
    if(why){ c.reject(fail(why)); return pr; }
    if(queue.length+prep.length>=LIMITS.queue){ c.reject(fail("busy")); return pr; }
    if(c.r.pictures){
      why=env.sees ? env.sees(c.r) : null;
      if(why){ c.reject(fail(why)); return pr; }
      prepare(c,consent);
      return pr;
    }
    queue.push(c); pump();
    return pr;
  }
  /* every call of one app, queued or in flight, stops (the app closed or the page went away) */
  function stopApp(app){
    queue=queue.filter(function(c){ if(c.app!==app) return true; c.reject(fail("stopped")); return false; });
    prep=prep.filter(function(c){ if(c.app!==app) return true; c.stopped=true; c.reject(fail("stopped")); return false; });
    live.forEach(function(c){ if(c.app===app){ c.stopped=true; if(c.call && c.call.stop) c.call.stop(); } });
    waits=waits.filter(function(c){
      if(c.app!==app) return true;
      c.waiting=false; c.stopped=true; c.reject(fail("stopped")); return false;
    });
  }
  return {chat:chat, stopApp:stopApp, busy:function(){ return live.length+queue.length+waits.length+prep.length; }, held:function(){ return held; }};
}

window.LopdaAiGate={LIMITS:LIMITS, DEFAULTS:DEFAULTS, BUILTIN:BUILTIN, KEEP_DAYS:KEEP_DAYS, KEEP_GAMES:KEEP_GAMES,
  PICTURES:PICTURES, pictureTokens:pictureTokens, estimateMessages:estimateMessages, fit:fit, enlarge:enlarge, hasPictures:hasPictures, withPictures:withPictures,
  dayKey:dayKey, monthKey:monthKey, estimate:estimate, messagesText:messagesText, clean:clean, extractJson:extractJson,
  emptyLedger:emptyLedger, loadLedger:loadLedger, toDoc:toDoc, record:record, used:used, endGame:endGame, spentBy:spentBy,
  appsMonth:appsMonth, gameSpent:gameSpent, gameUse:gameUse, costOf:costOf, rows:rows, loadBudget:loadBudget, budgetDoc:budgetDoc, limitsFor:limitsFor,
  left:left, allow:allow, limiter:limiter, gate:gate, sends:sends, sendsWhy:sendsWhy, words:words, RETRY:RETRY, RETRY_WAIT:RETRY_WAIT, RATE_WAIT:RATE_WAIT, RATE_COOL:RATE_COOL, RATE_GAP:RATE_GAP};
})();
