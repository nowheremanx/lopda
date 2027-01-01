/*
 * Lo-PDA built-in part: the handheld's own page for picking a place, over the app that called PAD.streets.pick()
 * (docs/design/street-maps.md, decisions.md section 165). Three ways to a place: 我这里 (the phone's location, asked only
 * when that row is pressed, rounded to about 100 m and kept nowhere), 名城 (a list that ships with the runtime, readable
 * offline) and 贴坐标 (latitude, longitude typed or pasted). Nothing leaves the phone until a place is picked here: only
 * then runtime/streets.js asks the map's host for the tiles round it. The page says, every time, what goes out and to whom.
 * The app gets the plan in metres from the chosen point: no latitude, longitude, tile number or address, and a pasted
 * spot is named "贴的坐标", never its numbers. The dialog that asks once per app lives with the other app requests in
 * apps/store.js; the font of the street names (streets/letters8.js) is loaded the first time a map is fetched.
 * An app with a map of its own may name one of these places by its id (decisions.md section 167): then only a small card
 * asks, over the app, with the same words on what goes out. It names the place by the handheld's own table, which is also what
 * is fetched, so an app cannot show one place and get another; until its 取图 is pressed nothing is sent and nobody is located.
 *
 * LP.placePick.open({name, reach, place, agreed, owner, done}):
 *   name    the app's name for the title and the notes
 *   reach   1600 or 3200: half the side of the square, in metres
 *   place   "here" or a city's id: the small card for that place. Anything else, or nothing: the whole page
 *   agreed() called when the card's 取图 is pressed: that yes says all the first-use dialog does, so it counts as one
 *   owner() false once the app is no longer in front: the page closes with done(null, null)
 *   done(code, plan) exactly once: (null, plan) a map; (null, null) left without one; (code, null) left after a try that
 *           failed, code "offline" | "empty" | "busy"
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, tr=LP.tr, sfx=LP.sfx;
/* where the tiles come from (decisions.md section 165): OpenStreetMap's vector tiles. It changes with the website, never
   in an app; a relay of our own would take its place here, and the page's words would name it too */
var TILES="https://vector.openstreetmap.org/shortbread_v1/14/{x}/{y}.mvt";
/* at most six maps a minute: the tile host's rules ask for no bulk downloads */
var PER_MINUTE=6, STILL=400, WATCH_MS=500;
/* the places that ship with the runtime: [id, latitude, longitude]; their names are place.c.<id> in strings.js */
var CITIES=[
  ["guomao",39.9087,116.4610], ["qianmen",39.8990,116.3920], ["bund",31.2400,121.4850], ["lujiazui",31.2380,121.5010],
  ["zhujiang",23.1190,113.3220], ["huaqiang",22.5430,114.0850], ["chunxi",30.6560,104.0810], ["jiefangbei",29.5575,106.5772],
  ["xian",34.2610,108.9423], ["hubin",30.2590,120.1630], ["xinjiekou",32.0410,118.7840], ["central",22.2820,114.1580],
  ["taipei",25.0420,121.5080],
  ["shibuya",35.6595,139.7005], ["midtown",40.7549,-73.9840], ["paris",48.8560,2.3470], ["london",51.5007,-0.1246]
];
var K={o:null, ask:null, pick:-1, at:0, arm:"", busy:"", ctl:null, err:"", msg:"", typed:"", watch:null, focusWas:null}, sent=[], lettersP=null;

function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function isOpen(){ return !!K.o; }
/* to about 100 metres: the map is kilometres across, and no more of the spot is needed */
function near(v){ return Math.round(v*1000)/1000; }
function parse(s){
  var m=/(-?\d+(?:\.\d+)?)\s*[,\uff0c\s]\s*(-?\d+(?:\.\d+)?)/.exec(String(s||""));
  if(!m) return null;
  var lat=near(+m[1]), lon=near(+m[2]);
  return Math.abs(lat)<=85 && Math.abs(lon)<=180 ? {lat:lat, lon:lon} : null;
}
function rows(){
  var out=[{k:"here", l:tr("place.here"), s:tr("place.here.s")}];
  CITIES.forEach(function(c){ out.push({k:"city", id:c[0], l:tr("place.c."+c[0]), lat:c[1], lon:c[2]}); });
  out.push({k:"typed", l:tr("place.typed")});
  return out;
}
/* the places an app may name: {id, name}, the phone's own spot first */
function list(){ return rows().filter(function(r){ return r.k!=="typed"; }).map(function(r){ return {id:r.id || r.k, name:r.l}; }); }
/* the street names' font: a script of the runtime's own, in the offline cache, loaded only once a map is fetched */
function letters(){
  if(window.LopdaStreetLetters) return Promise.resolve(window.LopdaStreetLetters);
  if(!lettersP) lettersP=new Promise(function(ok,no){
    var s=document.createElement("script"); s.src="streets/letters8.js";
    s.onload=function(){ if(window.LopdaStreetLetters) ok(window.LopdaStreetLetters); else no(new Error("no letters")); };
    s.onerror=function(){ lettersP=null; no(new Error("no letters")); };
    document.head.appendChild(s);
  });
  return lettersP;
}
function open(o){
  if(K.o){ o.done("busy",null); return; }
  var a=document.activeElement;
  var i=o.place ? list().map(function(p){ return p.id; }).indexOf(o.place) : -1;
  K={o:o, ask:i>=0 ? rows()[i] : null, pick:i, at:Date.now(), arm:"", busy:"", ctl:null, err:"", msg:"", typed:"", watch:null, focusWas:a};
  /* the app's frame keeps a keyboard's keys while it has the focus: the page takes them */
  if(a && /^(INPUT|TEXTAREA|IFRAME)$/.test(a.nodeName)) a.blur();
  K.watch=setInterval(function(){ if(K.o && !K.o.owner()) finish(null,null); },WATCH_MS);
  render(true);
}
function close(){
  if(!K.o) return;
  var ctl=K.ctl;
  clearInterval(K.watch);
  K.o=null; K.ctl=null; K.busy="";
  if(ctl) try{ ctl.abort(); }catch(e){}
  $("place-pick").hidden=true; $("place-pick").textContent=""; $("place-pick").classList.remove("small");
}
function finish(code,plan){
  var o=K.o; if(!o) return;
  close();
  o.done(code,plan);
}
/* B: a fetch on its way stops and the page stays; otherwise the page closes. After a try that failed the app hears why */
function back(){
  if(K.busy==="load"){ if(K.ctl) try{ K.ctl.abort(); }catch(e){} return; }
  sfx("tap"); finish(K.err||null,null);
}
function say(msg,err){ K.msg=msg; if(err!==undefined) K.err=err; render(); }
function here(){
  var o=K.o;
  if(!navigator.geolocation){ sfx("err"); say(tr("place.loc.none")); return; }
  K.busy="locate"; say(tr("place.locating"));
  try{
    navigator.geolocation.getCurrentPosition(function(pos){
      if(K.o!==o || K.busy!=="locate") return;
      K.busy="";
      fetchMap({lat:near(pos.coords.latitude), lon:near(pos.coords.longitude), name:tr("place.here.name")});
    },function(e){
      if(K.o!==o || K.busy!=="locate") return;
      K.busy=""; sfx("err");
      say(tr(e && e.code===1 ? "place.loc.denied" : "place.loc.fail"));
    },{enableHighAccuracy:false, timeout:10000, maximumAge:300000});
  }catch(e){ K.busy=""; sfx("err"); say(tr("place.loc.fail")); }
}
function typed(){
  var inp=$("place-pick").querySelector("input"), v=inp ? inp.value : K.typed, p=parse(v);
  K.typed=v;
  if(!p){ sfx("err"); say(tr("place.typed.bad")); return; }
  fetchMap({lat:p.lat, lon:p.lon, name:tr("place.typed.name")});
}
/* the one place anything leaves: the tiles round the picked point, from TILES */
function fetchMap(place){
  var o=K.o, now=Date.now(), S=window.LopdaStreets;
  if(!o || K.busy) return;
  sent=sent.filter(function(t){ return now-t<60000; });
  if(sent.length>=PER_MINUTE){ sfx("err"); say(tr("place.err.busy"),"busy"); return; }
  if(!S){ sfx("err"); say(tr("place.err.offline"),"offline"); return; }
  sent.push(now);
  var ctl=typeof AbortController==="function" ? new AbortController() : null;
  K.ctl=ctl; K.busy="load"; K.msg=tr("place.loading",{place:place.name}); render();
  var env={url:TILES, letters:letters, AbortController:window.AbortController, signal:ctl ? ctl.signal : undefined,
    setTimeout:function(f,ms){ return setTimeout(f,ms); }, clearTimeout:function(t){ clearTimeout(t); },
    /* no cookie; the referrer is the site's origin alone, which the tile host's rules ask for, never a page or a query */
    fetch:function(u,opt){ return fetch(u,{signal:opt && opt.signal, credentials:"omit", referrerPolicy:"origin", mode:"cors"}); }};
  S.load({lat:place.lat, lon:place.lon, name:place.name, reach:o.reach===3200 ? 3200 : 1600},env).then(function(plan){
    if(K.o!==o) return;
    sfx("ok"); finish(null,plan);
  },function(e){
    if(K.o!==o) return;
    K.ctl=null; K.busy="";
    var code=e && e.code;
    if(code==="stopped"){ sfx("tap"); say(tr("place.stopped")); return; }
    sfx("err");
    code=code==="empty" || code==="busy" ? code : "offline";
    say(tr("place.err."+code),code);
  });
}
function act(i){
  var r=rows()[i];
  if(!r || !K.o || Date.now()-K.at<STILL) return;
  if(K.busy) { sfx("err"); return; }
  K.pick=i;
  if(r.k==="here") here();
  else if(r.k==="city") fetchMap({lat:r.lat, lon:r.lon, name:r.l});
  else { render(); var inp=$("place-pick").querySelector("input"); if(inp) inp.focus(); }
}
function part(box,head,text){
  var p=el("p","ai-pick-part"); p.appendChild(el("b","",head)); p.appendChild(document.createTextNode(text)); box.appendChild(p);
}
/* the small card for the place the app named: the page's own words on what goes out and what the app gets, and two keys */
function yes(){
  if(!K.o || K.busy || Date.now()-K.at<STILL) return;
  if(K.o.agreed) K.o.agreed();
  act(K.pick);
}
function card(){
  var host=$("place-pick"), old=host.querySelector(".ai-pick-body"), top=old ? old.scrollTop : 0, r=K.ask, here=r.k==="here";
  host.textContent=""; host.hidden=false; host.classList.add("small");
  var box=el("div","place-box"), body=el("div","ai-pick-body"), keys=el("div");
  box.appendChild(el("p","sheet-title",here ? tr("place.ask.you") : tr("place.ask",{place:r.l})));
  if(K.msg) body.appendChild(el("p","ai-pick-note place-msg",K.msg));
  body.appendChild(el("p","ai-pick-part",tr(here ? "place.ask.here" : "place.ask.intro")));
  if(here) body.appendChild(el("p","ai-pick-part",r.s));
  part(body,tr("place.out.b"),tr("place.out"));
  part(body,tr("place.app.b",{name:K.o.name}),tr("place.app"));
  body.appendChild(el("p","ai-pick-by",tr("place.credit")));
  box.appendChild(body);
  LP.softkeys(keys,{select:null, start:null, b:{label:tr(K.busy==="load" ? "place.stop" : "common.cancel"), fn:back},
    a:K.busy ? null : {label:tr(K.err ? "place.again" : "place.fetch"), fn:yes}});
  box.appendChild(keys); host.appendChild(box);
  body.scrollTop=K.msg ? 0 : top;
}
function render(fresh){
  if(K.ask){ card(); return; }
  var host=$("place-pick"), old=host.querySelector(".ai-pick-body"), top=old && !fresh ? old.scrollTop : 0;
  var had=document.activeElement && host.contains(document.activeElement) && document.activeElement.nodeName==="INPUT";
  var inpWas=host.querySelector("input");
  if(inpWas) K.typed=inpWas.value;
  host.textContent=""; host.hidden=false;
  host.appendChild(el("p","sheet-title",tr("place.title",{name:K.o.name})));
  var body=el("div","ai-pick-body"), ul=el("ul","ai-pick-list");
  body.appendChild(el("p","ai-pick-part",tr("place.intro")));
  part(body,tr("place.out.b"),tr("place.out"));
  part(body,tr("place.app.b",{name:K.o.name}),tr("place.app"));
  if(K.msg) body.appendChild(el("p","ai-pick-note place-msg",K.msg));
  body.appendChild(el("p","ai-pick-head",tr("place.choose")));
  rows().forEach(function(r,i){
    var li=el("li",i===K.pick ? "on" : ""), t=el("span","ai-pick-name",r.l);
    li.setAttribute("data-row",r.id || r.k);
    var line=el("div","ai-pick-top"); line.appendChild(t); li.appendChild(line);
    if(r.s) li.appendChild(el("small","ai-pick-to",r.s));
    if(r.k==="typed"){
      var f=el("div","place-typed"), inp=el("input"), go=el("button","ck",tr("place.typed.go"));
      inp.type="text"; inp.setAttribute("inputmode","text"); inp.setAttribute("autocomplete","off"); inp.setAttribute("spellcheck","false");
      inp.placeholder=tr("place.typed.ph"); inp.setAttribute("aria-label",tr("place.typed")); inp.value=K.typed;
      inp.onfocus=function(){ K.pick=i; li.className="on"; };
      inp.onkeydown=function(e){ if(e.key==="Enter"){ e.preventDefault(); typed(); } else if(e.key==="Escape"){ e.preventDefault(); inp.blur(); } };
      go.type="button"; go.disabled=!!K.busy;
      go.onclick=function(e){ e.stopPropagation(); if(K.busy){ sfx("err"); return; } K.pick=i; typed(); };
      f.appendChild(inp); f.appendChild(go); li.appendChild(f);
    } else {
      li.setAttribute("role","button"); li.setAttribute("tabindex","0");
      li.onclick=function(){ act(i); };
    }
    ul.appendChild(li);
  });
  body.appendChild(ul);
  body.appendChild(el("p","ai-pick-by",tr("place.credit")));
  host.appendChild(body);
  var keys=el("div");
  LP.softkeys(keys,{select:null, start:null, b:{label:tr(K.busy==="load" ? "place.stop" : "common.cancel"), fn:back},
    a:K.pick>=0 && !K.busy ? {label:tr("place.use"), fn:function(){ act(K.pick); }} : null});
  host.appendChild(keys);
  body.scrollTop=top;
  if(had){ var ni=host.querySelector("input"); if(ni) try{ ni.focus({preventScroll:true}); }catch(e){} }
}
/* ▼ ▲ step through the rows; the words above them stay in view at the start */
function move(dir){
  if(K.ask){ $("place-pick").querySelector(".ai-pick-body").scrollTop+=dir*60; return; }
  var n=rows().length, i=K.pick<0 ? (dir>0 ? 0 : -1) : K.pick+dir;
  if(i<0 || i>=n){ sfx("err"); return; }
  K.pick=i; render(); sfx("move");
  var li=$("place-pick").querySelectorAll(".ai-pick-body li")[i];
  if(li && li.scrollIntoView) li.scrollIntoView({block:"nearest"});
}
/* A and B act when let go, so the rest of the press never reaches the app underneath. START is a keyboard's Enter. */
LP.padRoute("places",function(b,down){
  if(!isOpen()) return false;
  if(b==="start") b="a";
  if(b==="a" || b==="b"){
    if(down){ K.arm=b; return true; }
    if(K.arm!==b) return true;
    K.arm="";
    if(b==="b") back(); else if(K.ask) yes(); else if(K.pick>=0) act(K.pick); else sfx("err");
    return true;
  }
  if(down && (b==="up" || b==="down")) move(b==="up" ? -1 : 1);
  return true;
});
document.addEventListener("keydown",function(e){
  if(!isOpen() || e.key!=="Escape" || /INPUT|TEXTAREA/.test(e.target.nodeName)) return;
  e.preventDefault(); e.stopImmediatePropagation(); back();
},true);

LP.placePick={open:open, isOpen:isOpen, list:list, cancel:function(){ finish(null,null); }, parse:parse, CITIES:CITIES, TILES:TILES};
/* every show() tells the views it did not open to leave: the page goes with the app under it */
LP.builtin({id:"places", view:"places", leave:function(){ finish(null,null); }, lang:function(){ if(!isOpen()) return; if(K.ask) K.ask=rows()[K.pick]; render(); }, restore:function(){ finish(null,null); }});
})();
