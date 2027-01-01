/*
 * Lo-PDA runtime: the built-in pet 宠物 / Pet (briefs/pet/design.md; decisions.md section 37).
 * The rules live in petsim.js (window.LopdaPet) and the art in petart.js (window.LopdaPetArt); this file owns the
 * screen, the keys, the timers and the storage. One IIFE, ES5 style, talks to the rest only through window.LP.
 *
 * Screen: the room is a 162 x 120 canvas at 2 CSS pixels a pixel (324 x 240), then five 44 px icon targets and the
 * soft keys; 328 px of content, so it fits the 331 x 359 LCD with nothing to scroll. Everything on the canvas is
 * putImageData from a Uint8Array of tone indices: never drawImage after putImageData (Safari swaps red and blue).
 * Sub-screens (food, the play pack list, the START menu, look, box, word, the naming panel, the long press's
 * 去看看？ question) open over the room at the same 324 x 240, on paper with ink text. A play pack runs in the room
 * canvas at 20 fps only while its screen is visible (50 ms fixed ticks in petplay.js), from the same putImageData
 * buffer as the room; leaving, pausing or HOME stops it.
 *
 * Storage: data/users/local/pet (design.md 8 plus petsim's lastMeal, awakeHunger, awakeJoy, today, seenUse and aiUse;
 * care — the days-long 0..1 average the souvenir mood comes from — and boxSeen, today's pick/outing
 * phase/remaining/hour/ai/cared/outEmpty/shelf flag, and outSouv — the souvenir a background trip is
 * bringing in — and data/users/local/pet/souvenirs/<id> {name:{zh,en}, line:{zh,en}, px, at, ai, day}. The pet's
 * `name` is fixed at the hatch and `shelf` is the one souvenir shown on the room's shelf (or null). A failed read is
 * not "no pet": the program then keeps an in-memory pet and never writes an egg over a save it could not read (the
 * status bar says 未存档).
 *
 * The day: on the first open of a day (and after hatching) the program asks the read-only summaries for the day's one
 * pick: an upcoming calendar date (a count of days, never a name) or a word from the word book. LopdaPet.pickOfDay
 * chooses (about half the days nothing); the pet holds the matching prop in its room, a flag counting down or a small
 * card. A short tap on the card turns it over on the pet's own screen (the meaning is looked up there); no pick opens
 * another program, and START's small menu is only 状态 / 纪念品箱. The room slowly shows what you did elsewhere, from
 * counts and flags only, never a photo, a title or a note (decisions.md section 63): a small framed picture for each
 * darkroom visit, a book laid flat on the shelf for the reader, bunting on the holiday itself, an open notebook at the
 * foot of the bed when today has a diary (save.saw, today.sawPhoto / sawRead). The AI souvenir, when the line is on, is one call at the day's outing (30 s cap) and silently
 * falls back to the built-in table; a day whose separate mood roll fails is empty-handed instead and makes no call.
 *
 * From boot: the pet lives without its screen. On storage ready, whenever the home screen draws its icon and on resume,
 * it catches up, rolls the day, decides the pick and the outing and, once the outing hour has come, makes the day's one
 * AI call and saves the souvenir. No sound, toast, popup or animation happens outside the pet's screen; growth days
 * (openDay) and the ~8 s hatch still count only time on the screen.
 */
(function(){
"use strict";

var LP=window.LP, $=LP.$, S=LP.S, tr=LP.tr, I18N=LP.I18N;
var Pet=window.LopdaPet, Art=window.LopdaPetArt, Play=window.LopdaPetPlay, PS=window.LopdaPetState, L=window.LopdaLunar, Kit=window.LopdaPetSouvKit;
var Souv=window.LopdaPetSouv;

var HOUR=3600000, DAY=86400000, SCALE=2;
var ROOM_W=162, ROOM_H=120;
var ICON_NAMES=["food", "play", "wash", "light", "call"];
var TONE_OF={k:0,d:1,m:2,p:3, "0":0, "1":1, "2":2, "3":3};
var ICON_ROWS=[
  "................",
  ".......00.......",
  "......0330......",
  "...0000000000...",
  "...0333333330...",
  "..003333333300..",
  "..033003300330..",
  "..033003300330..",
  "..033333333330..",
  "..030333330330..",
  "..033333333330..",
  "...0333333330...",
  "...0000000000...",
  "....0.0..0.0....",
  "................",
  "................"];
/* a short, original four-bar hatch tune: p1 the tune, p2 a third below, tri the floor */
var JINGLE={bpm:180, p1:"o6 l8 e g c8 > c < b g e c4", p2:"o5 l8 c e g8 e d c4", tri:"o4 l4 c g c g c"};
var SWEEP_MS=1000, EGG_MS=8000, EGG_CRACK1=3000, EGG_CRACK2=6000, HATCH_ANIM_MS=1500, OUT_MS=20000, HOLD_MS=600;
/* Where it lies at night, where it stands by day, and the floor spot in front of the bowl all come from the
   species pack's room (petart.js `spots`), so a second room can move them without touching this file. Every
   bed <-> floor move walks the same L (petsim.pathPoint), at two room frames a second, a few seconds across. */
function roomNow(){ var p=packOf(P.save); return (p&&p.room)||Art.PACKS.chip.room; }
function spotAt(name){
  var p=Art.spotPoint ? Art.spotPoint(roomNow(),name) : null;
  return p || {x:0,y:0};
}
function useSpotAt(kind,fallback){
  var p=Art.useSpot ? Art.useSpot(roomNow(),kind,fallback) : null;
  return p || spotAt(fallback);
}
var WALK_MS_PER_PX=30, AWAKE_TICKS=240;                 /* 2 minutes of the 500 ms room tick */
/* the small puff of an angry wake: drawn beside the head for the 1.5 s of the grumble */
var PUFF=[".mm..","mppm.",".mm.."];
/* A regex the engine may not know: \p{...} and \u{...} need the u flag (Chrome 64+, Extended_Pictographic later). As a literal
   it is a syntax error there that kills the whole file, so it is built here and an older engine gets the rough fallback
   (decisions.md section 107). Modern engines get exactly the same regex as the literal. */
function reOr(src,flags,old,oldFlags){ try{ return new RegExp(src,flags); }catch(e){ return new RegExp(old,oldFlags); } }
var NAME_EMOJI=reOr("[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\u{FE0F}\\u{200D}\\u{20E3}]","gu","[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]|[\\u2600-\\u27BF\\uFE0F\\u200D\\u20E3]","g");

var P={
  save:null, loaded:false, nostore:false, writeFailed:false, retryTimer:0, caughtAt:0, aLabel:null, readTried:false, readFailed:false, inView:false,
  refs:null, souv:[], usage:null, resumeOuting:false,
  sub:null, sel:0, menuSel:0, frame:0, go:null,
  anim:0, hold:0, roomHold:0, roomAt:null, holdFired:false,
  eggMs:0, hatching:null, action:null, actionUntil:0, heartUntil:0,
  washUntil:0, washStart:0, flash:null, outing:null, foodSel:0, boxPage:0, boxSel:0, boxItem:null, boxAsk:null,
  naming:null, task:null, at:null, feeds:[], awakeLeft:0, puffUntil:0, pendingNeed:null, lightReturn:false,
  ignoreAUp:false, selDown:false,
  wasAsleep:null, pausedAt:0, lastScene:null, flashSeq:0,
  game:null, gameSel:0, gameTimer:0, gameLabel:"", gameHeld:{left:false,right:false,a:false}, gamePress:{left:false,right:false,a:false}, gameTouch:null,
  gameSeed:null,
  moodClearUntil:0,
  idle:null, idleRng:null,
  confirmStage:0, panelKey:"",
  saveTimer:0, lastWants:null, bringing:false,
  pickSeq:0, wordWord:"", wordMeaning:null, wordBusy:false, aiJob:null,
  boxSlot:"wall", shelfMsg:"", shelfBusy:false, boxBack:null, boxFromRoom:false,
  bookSel:0, bookId:null, sayValue:"", sayMsg:"",
  foodCacheKey:"", foodCache:null, halfWakeUntil:0, sleepTicks:0,
  weatherOverride:null, ambName:null,
  bgTimer:0, bgRun:false, outResolving:null, homeSig:"",
  restoring:false, restoreTimer:0, missing:{}
};
var ctx=null, buf=null, im=null, iconCvs={}, iconBuilt=false;

function now(){ return Date.now(); }
function tz(){ return -new Date().getTimezoneOffset(); }
function isOpen(){ var v=$("v-pet"); return !!v && !v.hidden; }
function isEgg(){ return !!(P.save && P.save.stage==="egg"); }
function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function beep(name){ if(!document.hidden && isOpen() && !inBedSleep()) LP.sfx(name); }
function localDate(t){ return new Date(t+tz()*60000); }
function dayKey(t){ return Pet.dayKey(t,tz()); }
function hourNow(){ return Pet.hourOf(now(),tz()); }
function shift(grid,dy){
  if(!grid || !dy) return grid;
  var h=grid.length, w=String(grid[0]).length, blank="", out=[], y;
  for(var c=0;c<w;c++) blank+=".";
  for(y=0;y<h;y++){
    if(dy>0) out.push(y<dy ? blank : grid[y-dy]);
    else out.push(y-dy>=h ? blank : grid[y-dy]);
  }
  return out;
}
/* a one-pixel sideways shift: the head shake uses the same sprite, never a new drawing */
function shiftX(grid,dx){
  if(!grid || !dx) return grid;
  var w=String(grid[0]).length, blank="", out=[], r;
  for(var c=0;c<w;c++) blank+=".";
  /* move by dx columns, keeping the width: pad on the side it moves away from and cut the other side */
  for(r=0;r<grid.length;r++) out.push(dx>0 ? (blank.slice(0,dx)+grid[r]).slice(0,w) : (String(grid[r]).slice(-dx)+blank).slice(0,w));
  return out;
}
/* ---------- tones and canvases ---------- */
function rgbOf(hex){
  var h=String(hex).replace("#","");
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}
function initCanvas(){
  var cv=$("pet-cv");
  if(!cv || ctx) return;
  ctx=cv.getContext("2d");
  buf=new Uint8Array(ROOM_W*ROOM_H);
  im=ctx.createImageData(ROOM_W,ROOM_H);
}
function paintRoomBuffer(){
  var d=im.data, tones=Art.TONES, rgb=[], i, o, t;
  for(i=0;i<4;i++) rgb.push(rgbOf(tones[i]));
  for(i=0;i<ROOM_W*ROOM_H;i++){
    t=buf[i]|0; if(t<0 || t>3) t=3;
    o=i*4; d[o]=rgb[t][0]; d[o+1]=rgb[t][1]; d[o+2]=rgb[t][2]; d[o+3]=255;
  }
  ctx.putImageData(im,0,0);
}
/* an icon or a souvenir picture: every pixel is paper or one of the four tones, so a canvas holds no stray colours. */
function paintGrid(cv,grid,tone,bg){
  var g=grid||[], w=16, h=16, r, c, line, ch, imd, d, rgb=[], i, t;
  if(g.length && String(g[0]).length===8){ w=8; h=8; }
  if(g.length) h=g.length;
  if(g.length) w=String(g[0]).length;
  cv.width=w; cv.height=h;
  var x=cv.getContext("2d");
  imd=x.createImageData(w,h); d=imd.data;
  for(i=0;i<4;i++) rgb.push(rgbOf(Art.TONES[i]));
  for(r=0;r<h;r++){
    line=String(g[r]||"");
    for(c=0;c<w;c++){
      ch=line.charAt(c);
      t=TONE_OF[ch];
      if(ch==="k" && tone!==undefined) t=tone;      /* the icon grids are all glyph: tone is the icon's state */
      if(t===undefined) t=(bg===undefined?3:bg);
      i=(r*w+c)*4;
      d[i]=rgb[t][0]; d[i+1]=rgb[t][1]; d[i+2]=rgb[t][2]; d[i+3]=255;
    }
  }
  x.putImageData(imd,0,0);
}
function paintSouvenir(cv,px){
  var rows=[], i, r;
  for(r=0;r<16;r++){
    var line="";
    for(i=0;i<16;i++){ var ch=String(px||"").charAt(r*16+i); line+=/[0-3]/.test(ch)?ch:"3"; }
    rows.push(line);
  }
  paintGrid(cv,rows,3,3);
}

/* ---------- the save ---------- */
function defaultSpecies(){
  var ids=Object.keys(Art.PACKS||{});
  return ids.length ? ids[0] : "";
}
function freshSave(){
  var t=now();
  /* marks and trait are rolled from a seed from the clock: a new egg, never the same pet by accident */
  var s=Pet.fresh(t, Pet.rng((t>>>0)^0x9e3779b9), defaultSpecies());
  s.boxSeen=0;
  return s;
}
function sawCount(v,max){
  var n=Math.floor(+v);
  if(!isFinite(n) || n<0) return 0;
  return Math.min(max,n);
}
function normalize(save){
  if(!save || typeof save!=="object") return null;
  if(!save.species) save.species=defaultSpecies();
  if(!save.room){
    var sp=Art.PACKS[save.species];
    save.room=(sp && sp.room && sp.room.id) || save.species;
  }
  if(!save.marks || typeof save.marks!=="object") save.marks={ant:0,eye:0};
  if(save.name===undefined) save.name=null;
  if(save.shelf===undefined) save.shelf=null;
  if(!save.shelves || typeof save.shelves!=="object" || Array.isArray(save.shelves)) save.shelves={sill:null,low:null};
  else {
    ["sill","low"].forEach(function(k){ var v=save.shelves[k]; save.shelves[k]=(typeof v==="string" && v)?v:null; });
  }
  if(save.shelves.sill===save.shelf) save.shelves.sill=null;
  if(save.shelves.low===save.shelf) save.shelves.low=null;
  save.taught=Pet.cleanTaught(save.taught);
  save.notes=Pet.cleanNotes(save.notes);
  if(typeof save.bookSeen!=="number" || !isFinite(save.bookSeen) || save.bookSeen<0) save.bookSeen=0;
  save.bookSeen=Math.min(save.notes.length,Math.floor(save.bookSeen));
  if(!save.likes || typeof save.likes!=="object" || Array.isArray(save.likes)) save.likes={fav:Pet.favDishOf(save.born),known:false};
  else {
    var f=validSpecialDish(save.likes.fav) ? save.likes.fav : Pet.favDishOf(save.born);
    save.likes={fav:f, known:!!save.likes.known};
  }
  if(save.light===undefined) save.light=true;
  if(save.boxSeen==null) save.boxSeen=0;
  if(!save.today || typeof save.today!=="object") save.today={day:null,shown:null,picked:false,pick:null,used:false,rewarded:false,ai:false,out:null,back:false,snacks:0,pats:0,played:0,burp:false,shelf:false};
  var td=save.today;
  if(td.picked===undefined) td.picked=!!td.pick;
  if(td.pick===undefined) td.pick=null;
  if(td.used===undefined) td.used=false;
  if(td.rewarded===undefined) td.rewarded=false;
  if(td.ai===undefined) td.ai=false;
  if(td.shownYesterday===undefined) td.shownYesterday=null;
  if(td.outSouv===undefined) td.outSouv=null;
  if(td.outHour===undefined) td.outHour=null;
  if(td.shelf===undefined) td.shelf=false;
  if(td.cared===undefined) td.cared=false;
  if(td.outEmpty===undefined) td.outEmpty=false;
  if(td.sawPhoto===undefined) td.sawPhoto=false;
  if(td.sawRead===undefined) td.sawRead=false;
  /* what the room keeps of other programs: an optional, additive count, never a name or a picture. A save
     without it opens exactly as before; a field that is not a count becomes 0, and a saw that is not an
     object at all is dropped. */
  if(save.saw!==undefined){
    if(!save.saw || typeof save.saw!=="object" || Array.isArray(save.saw)) delete save.saw;
    else {
      save.saw.photos=sawCount(save.saw.photos,3);
      save.saw.reads=sawCount(save.saw.reads,5);
    }
  }
  /* care is the days-long average the outing's chance comes from: keep a real 0..1 number, drop anything else */
  if(save.care!==undefined){
    if(typeof save.care==="number" && isFinite(save.care) && save.care>=0 && save.care<=1) save.care=+save.care;
    else delete save.care;
  }
  /* best scores are optional (an older save has none); a junk number is no record, never a broken round */
  if(save.best!==undefined){
    if(!save.best || typeof save.best!=="object" || Array.isArray(save.best)) delete save.best;
    else ["catch","run","climb","bounce"].forEach(function(id){
      var n=save.best[id];
      if(n===undefined) return;
      save.best[id]=(typeof n==="number" && isFinite(n) && n>=0) ? Math.floor(n) : 0;
    });
  }
  return save;
}
function packOf(save){
  var sp=save && save.species;
  return Art.PACKS[sp] || Art.PACKS[defaultSpecies()];
}
var WRITE_RETRY_MS=10000;
function saveSoon(){
  if(P.restoring || P.nostore || !P.refs || !P.save) return;
  if(P.saveTimer) return;
  P.saveTimer=setTimeout(function(){ P.saveTimer=0; saveNow(); },1000);
}
function saveNow(){
  if(P.saveTimer){ clearTimeout(P.saveTimer); P.saveTimer=0; }
  if(P.restoring || P.nostore || !P.refs || !P.save) return;
  var data=JSON.parse(JSON.stringify(P.save));
  /* A failed write is not a failed read: nothing on disk is newer than what is in memory, so the next change
     simply writes again (and one retry is queued in case nothing changes). Only a failed read turns saving off,
     because writing then could overwrite a pet we never saw. The status says 未存档 until a write lands. */
  P.refs.doc.set(data).then(function(){
    if(P.writeFailed){ P.writeFailed=false; if(!P.readFailed) LP.setStatus("status.saved"); }
  },function(){
    P.writeFailed=true;
    LP.setStatus("status.unsaved");
    if(!P.retryTimer) P.retryTimer=setTimeout(function(){ P.retryTimer=0; saveSoon(); },WRITE_RETRY_MS);
  });
}
/* A failed plantedAt write can leave a grow item on the shelf with no start; begin now rather than lose it. */
var SLOTS=["wall","sill","low"];
function validSpecialDish(id){
  var list=(Kit && Kit.FOOD_SPECIALS)||[];
  for(var i=0;i<list.length;i++) if(list[i].id===id) return true;
  return false;
}
function dishKindOf(id){
  if(id==="snack") return "snack";
  var list=(Kit && Kit.FOOD_SPECIALS)||[];
  for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i].kind;
  return "meal";
}
function dishNameKey(id){
  var list=(Kit && Kit.FOOD_SPECIALS)||[];
  for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i].nameKey;
  return id==="snack" ? "pet.food.snack" : "pet.food.meal";
}
function slotGet(save,slot){
  if(!save) return null;
  if(slot==="sill" || slot==="low") return (save.shelves && save.shelves[slot]) || null;
  return save.shelf || null;
}
function slotSetLocal(save,slot,id){
  if(!save) return;
  if(slot==="sill" || slot==="low"){
    if(!save.shelves || typeof save.shelves!=="object") save.shelves={sill:null,low:null};
    save.shelves[slot]=id||null;
  } else save.shelf=id||null;
}
function slotOfItem(id){
  if(!id || !P.save) return null;
  for(var i=0;i<SLOTS.length;i++) if(slotGet(P.save,SLOTS[i])===id) return SLOTS[i];
  return null;
}
function isOnShelfAny(id){ return slotOfItem(id)!==null; }
function shelfIdsAll(){
  var out=[], s=P.save;
  for(var i=0;i<SLOTS.length;i++){ var v=slotGet(s,SLOTS[i]); if(v && out.indexOf(v)<0) out.push(v); }
  return out;
}
function repairShelf(){
  var ids=shelfIdsAll(), touched={};
  ids.forEach(function(id){
    var it=findSouv(id);
    if(!it || !it.state || !stateHasGrow(it.state) || it.plantedAt!=null) return;
    it.plantedAt=now(); touched[it.id]=it.plantedAt;
  });
  if(P.nostore || !P.refs) return;
  Object.keys(touched).forEach(function(id){ P.refs.souv.doc(id).update({plantedAt:touched[id]}).catch(function(){}); });
}
function readUsage(){
  if(!S.db) return Promise.resolve(null);
  return S.db.doc("data/users/local/usage").get().then(function(sn){
    var d=sn.exists ? LP.own(sn.data()) : null;
    P.usage=d && d.counts && typeof d.counts==="object" ? d.counts : null;
    return P.usage;
  },function(){ return null; });
}
function backfillForm(){
  if(!P.save || P.save.stage!=="adult" || P.save.form || !P.usage) return;
  P.save.form=Pet.adultForm(P.usage,P.save.species);
  saveSoon();
}
function ensurePet(){
  if(P.save || !P.loaded || P.restoring) return false;
  P.save=freshSave();
  saveNow();
  return true;
}
function loadStorage(){
  if(P.readTried || !S.db) return;
  P.readTried=true;
  var base=S.db.doc("data/users/local/pet"), bad=false;
  P.refs={doc:base, souv:base.collection("souvenirs")};
  var docP=base.get().then(function(sn){
    if(!sn.exists) return;
    var d=normalize(LP.own(sn.data()));
    if(d){ P.save=d; } else { bad=true; }
  },function(){ bad=true; });
  var souvP=P.refs.souv.get().then(function(q){
    var list=[];
    q.docs.forEach(function(doc){
      var o=LP.own(doc.data())||{};
      var name=storedText(o.name), line=storedText(o.line);
      if(!name || !line || typeof o.px!=="string" || o.px.length!==256) return;
      var st=(PS && PS.validate) ? PS.validate(o.state,o.px) : null;
      var it={id:doc.id, name:name, line:line, px:o.px, at:+o.at||0, ai:!!o.ai, day:o.day?String(o.day):""};
      var nt=storedText(o.note); if(nt) it.note=nt;
      if(o.recipe && Kit && Kit.cleanRecipe) it.recipe=Kit.cleanRecipe(o.recipe);
      var ref=souvEntry(o.ref) ? o.ref : null;
      if(ref) it.ref=ref;
      var wh=souvWhere(o.where);
      if(wh) it.where=wh;
      if(!it.ref && !it.ai){
        var oldRef=souvRefForName(name);
        if(oldRef) it.ref=oldRef;
      }
      if(st) it.state=st;
      if(isFinite(+o.grownMs) && +o.grownMs>0) it.grownMs=+o.grownMs;
      if(isFinite(+o.plantedAt) && +o.plantedAt>0) it.plantedAt=+o.plantedAt;
      list.push(it);
    });
    list.sort(function(a,b){ return (a.at||0)-(b.at||0); });
    P.souv=list;
  },function(){ bad=true; });
  Promise.all([docP,souvP]).then(function(){
    P.loaded=true;
    if(bad){
      P.readFailed=true; P.nostore=true;
      LP.setStatus("status.unsaved");
    } else if(P.save){
      P.nostore=false;
      repairShelf();
    }
    readUsage().then(function(){
      backfillForm();
      if(isOpen()){ ensurePet(); refreshTime(); maybeNamePrompt(); renderKeys(); render(); }
      else { backgroundDay(); }
      homeMaybeRender();
    });
  });
}

/* ---------- catching up and the day ---------- */
function flash(i){ if(!inBedSleep()){ P.flashSeq++; P.flash={i:i,left:6}; } }
function wantsOf(){ return P.save ? Pet.wants(P.save) : null; }
/* catch-up events never flash or sound over a sleeping pet: a need that arose during a night is kept and shown
   once when it gets up. A threshold crossed while it was awake is one real change, so one flash. */
function handleEvents(events){
  var sleeping=inBedSleep();
  (events||[]).forEach(function(e){
    if(e==="travel") beep("err");
    else if(e==="hungry"){
      if(sleeping) P.pendingNeed=P.pendingNeed||"food";
      else beep("coin");
    } else if(e==="poop"){
      if(sleeping) P.pendingNeed=P.pendingNeed||"wash";
      else beep("coin");
    } else if(e==="woke" && !sleeping && !P.task && !P.outing){
      P.at=useSpotAt("sleep","sleep");
      startChore("wake","walkRug");
    }
  });
  if(sleeping) noteWants();
  else announceNeed(wantsOf());
}
var CATCH_MS=60000;
function refreshTime(){
  if(!P.save) return;
  P.caughtAt=now();
  if(P.save.stage==="egg"){
    /* an egg is not left alone for days: it does not age, travel or go out before it hatches */
    P.save.travel=false;
    if(P.save.today && P.save.today.back) P.save.today.back=false;
    P.save.last=now();
    P.save=Pet.openDay(P.save,dayKey(now()),P.usage||null);
    saveSoon();
    return;
  }
  var r=Pet.catchUp(P.save,now(),{tz:tz()});
  P.save=r.save;
  P.save=Pet.openDay(P.save,dayKey(now()),P.usage||null);
  if(P.save.stage==="adult" && !P.save.form && P.usage) P.save.form=Pet.adultForm(P.usage,P.save.species);
  handleEvents(r.events);
  settleLamp();                                    /* an old save asleep with the lamp on: off it goes */
  saveSoon();
  checkOuting();
  buildPick();
  ensureTodayLocalNote();
}

/* ---------- the day without the screen ---------- */
/* On storage ready, whenever the home screen asks for the icon and on resume, the pet catches up, rolls the day,
   decides its pick and its outing, and makes the day's one AI call at the outing hour. No sound, no toast, no
   animation: only a few promises and a save. Growth days stay with the screen (openDay is not called here). */
function dayWork(){
  if(P.restoring || P.nostore || P.readFailed) return Promise.resolve();
  if(!P.save) return Promise.resolve();
  if(P.save.stage==="egg"){ P.save.last=now(); saveSoon(); return Promise.resolve(); }
  var r=Pet.catchUp(P.save,now(),{tz:tz()});
  P.save=r.save;
  if(P.save.stage==="adult" && !P.save.form && P.usage) P.save.form=Pet.adultForm(P.usage,P.save.species);
  settleLamp();                                    /* the background day leaves a sleeping pet in the dark too */
  noteWants();
  saveSoon();
  buildPick();
  return backgroundOuting();
}
function backgroundDay(){
  if(P.restoring || !P.loaded || !P.save || P.nostore || P.readFailed || isOpen() || document.hidden) return Promise.resolve();
  if(P.bgRun) return P.bgRun;
  P.bgRun=Promise.resolve().then(dayWork).then(function(){
    P.bgRun=null;
    homeMaybeRender();
  },function(){
    P.bgRun=null;
  });
  return P.bgRun;
}
/* The home screen calls icon(): that is the moment the pet notices it is being looked at and runs its day. */
function scheduleBackground(){
  if(P.bgTimer || P.bgRun || !$("v-home") || $("v-home").hidden) return;
  P.bgTimer=setTimeout(function(){ P.bgTimer=0; backgroundDay(); },0);
}

/* ---------- the pick of the day (design.md 6) ---------- */
var USE_KEYS=["reader","dict","notes","darkroom"];
/* the room's diary question is cached for one day; refreshUsage drops the cache when the screen opens */
var sawDiaryDay=null, sawDiaryOn=false;
function activePick(){
  var td=P.save && P.save.today;
  return td && !td.used && td.pick && td.pick.kind ? td.pick : null;
}
function dayNumberNow(){
  try{
    var d=localDate(now());
    if(L && L.dayNumber) return L.dayNumber(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());
  }catch(e){}
  return null;
}
/* The usage counts are re-read when the screen opens. Growth since the last look makes it a little happier, once a
   day (today.rewarded), and seenUse then moves to the fresh counts. The same growth leaves one more mark in its
   room — a small picture, one more book on the shelf — at most once each a day. Never a message. */
function sawGrow(s,td,field,max,flag){
  var saw=s.saw;
  if(!saw || typeof saw!=="object" || Array.isArray(saw)) saw={photos:0,reads:0};
  saw[field]=Math.min(max,sawCount(saw[field],max)+1);
  s.saw=saw;
  td[flag]=true;
}
function rewardUse(){
  var s=P.save, td=s && s.today, counts=P.usage, seen=s && s.seenUse, grew=false, i, marks=false;
  if(!s || !td || !counts || s.stage==="egg") return false;
  if(seen){
    if(!td.sawPhoto && (+counts.darkroom||0)>(+seen.darkroom||0)){ sawGrow(s,td,"photos",3,"sawPhoto"); marks=true; }
    if(!td.sawRead && (+counts.reader||0)>(+seen.reader||0)){ sawGrow(s,td,"reads",5,"sawRead"); marks=true; }
  }
  if(!td.rewarded && seen) for(i=0;i<USE_KEYS.length;i++) if((+counts[USE_KEYS[i]]||0)>(+seen[USE_KEYS[i]]||0)) grew=true;
  if(grew){
    var sp=Pet.SPECIES[s.species]||Pet.SPECIES.chip;
    s.joy=Math.min(sp.joyMax,(+s.joy||0)+1);
    td.rewarded=true;
  }
  s.seenUse={};
  for(i=0;i<USE_KEYS.length;i++) s.seenUse[USE_KEYS[i]]=+counts[USE_KEYS[i]]||0;
  return marks;
}
function usageArrived(){
  if(!P.save || !isOpen()) return;
  var marks=rewardUse();
  saveSoon();
  if(P.save.today && !P.save.today.picked) buildPick();
  if(marks) render();             /* the room shows the new mark at once, not at the next 500 ms tick */
}
/* readUsage is the only way the pet learns what happened in other programs; call it on every enter/resume.
   The diary answer is a notes query, so it is asked again here and cached for the rest of the day. */
function refreshUsage(){
  sawDiaryDay=null;
  return readUsage().then(function(){ usageArrived(); },function(){});
}
/* One candidate per source, each guarded: a missing or broken summary just drops its candidate. */
function pickCandidates(){
  var list=[], key=dayKey(now());
  try{
    if(LP.calendar && typeof LP.calendar.upcoming==="function"){
      var up=LP.calendar.upcoming(7)||[];
      if(up.length && typeof up[0].in==="number" && up[0].in>=0){
        var todayN=dayNumberNow();
        if(todayN!==null) list.push({kind:"date", urgency:up[0].in<=1?0:up[0].in, in:up[0].in, day:todayN+up[0].in});
      }
    }
  }catch(e){}
  try{
    if(LP.dict && typeof LP.dict.bookSummary==="function" && typeof LP.dict.pickWord==="function"){
      var bs=LP.dict.bookSummary();
      if(bs && bs.n>0){
        var word=LP.dict.pickWord((Pet.daySeed(P.save.born,key)^0x51ed270b)>>>0);
        if(word) list.push({kind:"word", urgency:2, word:String(word)});
      }
    }
  }catch(e){}
  return list;
}
function cleanPick(o){
  if(!o || !o.kind) return null;
  var f={kind:o.kind};
  if(typeof o.in==="number") f.in=o.in;
  if(typeof o.day==="number") f.day=o.day;
  if(o.id!=null) f.id=String(o.id);
  if(o.word) f.word=String(o.word);
  return f;
}
/* The candidates are in memory, so the decision is one microtask; a pick forced meanwhile still wins. */
function buildPick(){
  var save=P.save;
  /* away on the long absence: it is not home to find anything, and the return day brings its postcard instead */
  if(!save || save.stage==="egg" || save.travel) return;
  var td=save.today;
  if(!td) return;
  if(td.picked) return;
  var seq=++P.pickSeq;
  Promise.resolve().then(function(){
    if(seq!==P.pickSeq || P.restoring) return;
    var cur=P.save && P.save.today;
    if(!cur || cur.picked || cur.day!==td.day) return;
    cur.picked=true;
    var pick=Pet.pickOfDay(pickCandidates(), cur.shownYesterday||null, Pet.daySeed(P.save.born, cur.day));
    cur.pick=cleanPick(pick);
    cur.shown=cur.pick ? cur.pick.kind : null;
    cur.used=false;
    saveSoon();
    if(isOpen()){ renderKeys(); render(); }
    homeMaybeRender();
  });
}
function finishPick(){
  if(!P.save || !P.save.today) return;
  P.save.today.used=true;
  saveNow(); renderKeys(); render();
}

/* ---------- the day's outing ---------- */
/* Souvenirs are stored in both languages. A document written before the pair (or a built-in entry) may still be one
   string; it is shown as it is, in either language, rather than turned into "[object Object]". */
function textPair(v){
  if(!v || typeof v!=="string" && (typeof v!=="object" || Array.isArray(v))) return null;
  if(typeof v==="string") return null;
  var zh=typeof v.zh==="string" ? v.zh : "", en=typeof v.en==="string" ? v.en : "";
  if(!zh && !en) return null;
  return {zh:zh||en, en:en||zh};
}
function storedText(v){
  var p=textPair(v);
  if(p) return p;
  return typeof v==="string" && v ? v : null;
}
/* The catalogue entry behind a document's ref, or null when the id is missing or unknown (an id is never reused,
   so an unknown one means a damaged or hand-edited document). */
function souvEntry(id){
  if(typeof id!=="string" || !id || !Souv || typeof Souv.byId!=="function") return null;
  return Souv.byId(id);
}
/* A stored AI where is only shown when it is still a pair of two strings; anything else is ignored. */
function souvWhere(v){
  if(typeof v==="string") return v ? v : null;
  if(!v || typeof v!=="object" || Array.isArray(v)) return null;
  var zh=typeof v.zh==="string"?v.zh:"", en=typeof v.en==="string"?v.en:"";
  if(!zh && !en) return null;
  return {zh:zh||en, en:en||zh};
}
/* Old built-in documents have no ref: their name, in either language, is matched back to the catalogue. The table
   is built from both language tables, not only the one on screen, so a document written in the other language
   still finds its place. It stays in memory; the document is never written again. */
var SOUV_NAMES=null;
function souvNameIndex(){
  if(SOUV_NAMES) return SOUV_NAMES;
  var idx={}, str=I18N.STR||{}, table=(Souv && Souv.CATALOG)||[];
  table.forEach(function(e){
    ["zh","en"].forEach(function(lang){
      var n=str[lang] && str[lang]["pet.souv."+e.id];
      if(typeof n==="string" && n) idx[n]=e.id;
    });
  });
  SOUV_NAMES=idx;
  return idx;
}
function souvRefForName(name){
  var idx=souvNameIndex();
  if(typeof name==="string") return idx[name] || null;
  if(!name || typeof name!=="object") return null;
  if(typeof name.zh==="string" && idx[name.zh]) return idx[name.zh];
  if(typeof name.en==="string" && idx[name.en]) return idx[name.en];
  return null;
}
/* The card's one origin line, under the date. A postcard always reads as a trip; an AI find without a place
   still says it was found while out. Anything else has no line. */
function souvFrom(s){
  if(!s) return "";
  if(s.ref){
    if(s.ref==="post") return tr("pet.from.trip");
    var e=souvEntry(s.ref);
    if(e && e.where) return tr("pet.from.found",{where:tr("pet.where."+e.where)});
    return "";
  }
  if(s.ai){
    if(s.where){
      var w=typeof s.where==="string" ? s.where : (s.where[I18N.lang] || s.where.zh || s.where.en || "");
      if(w) return tr("pet.from.out",{where:w});
    }
    return tr("pet.from.outAny");
  }
  return "";
}
function souvText(s,field){
  var v=s && s[field], p=textPair(v);
  if(p) return String(p[I18N.lang] || p.zh || p.en || "");
  return String(v==null ? "" : v);
}
function langText(lang,key,fallback){
  var table=I18N.STR && I18N.STR[lang];
  var s=table ? table[key] : null;
  return s==null ? fallback : s;
}
function recentNames(){
  return P.souv.slice(Math.max(0,P.souv.length-5)).map(function(s){ return souvText(s,"name"); });
}
/* petsim.builtinSouvenir avoids table entries whose `name` is recent; pack entries carry only an id, so give
   each candidate its localized names before choosing (the id stays for the strings and the picture). */
function stateHasGrow(state){
  var layers=(state && state.layers)||[];
  for(var i=0;i<layers.length;i++) if(layers[i] && layers[i].kind==="grow") return true;
  return false;
}
/* The pack writes grids; the document writes the 256-character px strings the rest of the pet uses. */
function packState(st,firstPx){
  if(!PS || !PS.validate || !st || st.v!==1 || !Array.isArray(st.layers)) return null;
  var out={v:1,layers:[]}, i, j, l, r, stages, rules;
  for(i=0;i<st.layers.length;i++){
    l=st.layers[i];
    if(!l || typeof l!=="object") continue;
    if(l.kind==="grow" && Array.isArray(l.stages)){
      stages=[];
      for(j=0;j<l.stages.length;j++){
        var x=l.stages[j];
        if(!x || !x.grid) continue;
        stages.push({id:x.id,px:pxFromGrid(x.grid),hold:x.hold});
      }
      var gl={kind:"grow",stages:stages};
      if(l.when) gl.when=l.when;
      out.layers.push(gl);
    } else if(l.kind==="match" && Array.isArray(l.rules)){
      rules=[];
      for(j=0;j<l.rules.length;j++){
        r=l.rules[j];
        if(!r || !r.grid) continue;
        var rr={px:pxFromGrid(r.grid)};
        if(r.id) rr.id=r.id;
        if(r.when) rr.when=r.when;
        rules.push(rr);
      }
      var ml={kind:"match",rules:rules};
      if(l.when) ml.when=l.when;
      out.layers.push(ml);
    }
  }
  return PS.validate(out, firstPx);
}
function souvenirTable(pack){
  return ((pack && pack.souvenirs)||[]).map(function(e){
    var t=dirText(e,e.id);
    var first=pxFromGrid(e.grid);
    return {id:e.id, season:e.season, where:e.where, grid:e.grid, px:first, name:t.name, line:t.line, state:packState(e.state,first)};
  });
}
function dirText(entry,id){
  var key="pet.souv."+id, lineKey=key+".line";
  var fall = entry && entry.id ? entry.id : id;
  var name={
    zh:langText("zh",key,entry && typeof entry.name==="string" ? entry.name : fall),
    en:langText("en",key,entry && typeof entry.name==="string" ? entry.name : fall)
  };
  var line={
    zh:langText("zh",lineKey,entry && typeof entry.line==="string" ? entry.line : ""),
    en:langText("en",lineKey,entry && typeof entry.line==="string" ? entry.line : "")
  };
  return {name:name, line:line};
}
function pxFromGrid(grid){
  var out="", r, c;
  for(r=0;r<16;r++){
    var line=String((grid||{})[r]||"");
    for(c=0;c<16;c++){ var t=TONE_OF[line.charAt(c)]; out+=t===undefined?"3":String(t); }
  }
  return out;
}
function makeSouvenir(entry){
  var id=(entry && entry.id) || "souv";
  var pairName=textPair(entry && entry.name), pairLine=textPair(entry && entry.line);
  var txt=pairName && pairLine ? {name:pairName, line:pairLine} : dirText(entry,id);
  var s={
    id:LP.uid(), name:txt.name, line:txt.line,
    px:entry && entry.px ? String(entry.px) : pxFromGrid(entry && entry.grid),
    at:now(), ai:!!(entry && entry.ai),
    day:entry && entry.day ? String(entry.day) : dayKey(now())
  };
  if(s.ai){
    var wh=souvWhere(entry && entry.where);
    if(wh) s.where=wh;
  } else if(entry && souvEntry(entry.id)){
    s.ref=entry.id;
  }
  if(entry && entry.state){ s.state=entry.state; s.grownMs=0; }
  var nt=storedText(entry && entry.note); if(nt) s.note=nt;
  if(entry && entry.recipe && Kit && Kit.cleanRecipe) s.recipe=Kit.cleanRecipe(entry.recipe);
  return s;
}
function pushSouvenir(s){
  if(P.restoring) return;
  P.souv.push(s);
  P.souv.sort(function(a,b){ return (a.at||0)-(b.at||0); });
  homeMaybeRender();
}
function findSouv(id){
  for(var i=0;i<P.souv.length;i++) if(P.souv[i].id===id) return P.souv[i];
  return null;
}
function souvForDay(day){
  for(var i=P.souv.length-1;i>=0;i--) if(P.souv[i].day && P.souv[i].day===day) return P.souv[i];
  return null;
}
/* The day's outing is on its way back and the walk-back is left in today for the next visit. souvId is the souvenir
   it brings, or null for an empty-handed outing; both write out / back the same way. */
function markDayBack(hour,day,souvId){
  if(!P.save || !P.save.today || P.save.today.day!==day) return false;
  var td=P.save.today;
  td.out=hour; td.outHour=hour; td.back=false;
  td.outPhase="back"; td.outLeft=4; td.outSouv=souvId==null ? null : souvId;
  saveNow();
  return true;
}
/* The souvenir document can land while the pet save does not (quota, a closed page). The next run finds it by its day
   and only marks the day, instead of bringing a second one. */
function markDayWithSouvenir(s,hour,day){
  if(!s) return false;
  return markDayBack(hour,day,s.id);
}
/* Returns a promise for the saved souvenir, or null when the write failed. The souvenir enters the box only after
   the document landed: the programme marks the trip/outing done on that promise, so a failed write is retried on
   the next visit instead of losing the souvenir with the day marked complete. */
function addSouvenir(entry){
  if(P.restoring) return Promise.resolve(null);
  if(!entry) return Promise.resolve(null);
  var s=makeSouvenir(entry);
  var data={name:s.name, line:s.line, px:s.px, at:s.at, ai:s.ai, day:s.day};
  if(s.ref) data.ref=s.ref;
  if(s.where) data.where=s.where;
  if(s.state){ data.state=s.state; data.grownMs=0; }
  if(s.note) data.note=s.note;
  if(s.recipe) data.recipe=s.recipe;
  var diaryText=entry.diary ? String(typeof entry.diary==="string" ? entry.diary : (entry.diary[I18N.lang] || entry.diary.zh || entry.diary.en || "")) : "";
  function afterSaved(){
    if(diaryText) recordAiNoteForDay(s.day || dayKey(now()), diaryText, s.id);
  }
  if(P.nostore || !P.refs){
    pushSouvenir(s); afterSaved();
    return Promise.resolve(s);
  }
  return P.refs.souv.doc(s.id).set(data).then(function(){
    if(P.restoring) return null;
    pushSouvenir(s); afterSaved();
    return s;
  },function(){
    LP.setStatus("status.unsaved");
    homeMaybeRender();
    return null;
  });
}
/* The refs the box remembers: only catalogue ids, so an AI find or an old unmatched document never counts as seen. */
function souvRefsOf(list){
  var out=[];
  (list||[]).forEach(function(s){ if(s && s.ref && souvEntry(s.ref)) out.push(s.ref); });
  return out;
}
/* An empty-handed outing: the weekly roll said no. This frozen marker is not a souvenir document, so finishOuting
   and decideOuting can tell it from a failed write without a new string or message. */
var EMPTY_SOUV=Object.freeze({empty:true});
function souvIsEmpty(v){ return !!(v && v.empty); }
function outingSouvenir(){
  var seed=(Pet.daySeed(P.save.born,dayKey(now()))^0x5bd1e995)>>>0;
  var r=Pet.rng(seed);
  /* the first draw of the day's own seed decides an empty day, so a reload (or a different box) never turns one
     into a souvenir day; only a yes draws the two pickSouvenir needs. A pet kept well keeps the full weekly chance;
     an unhappy one brings very little (petsim careScore / souvenirMood, decisions.md 45). */
  var chance=Pet.souvenirLocalChance(P.save)*Pet.souvenirMood(P.save.care);
  if(r()>=chance) return EMPTY_SOUV;
  var table=souvenirTable(packOf(P.save));
  var opts={
    season:seasonOf(now()),
    seen:souvRefsOf(P.souv),
    recent:souvRefsOf(P.souv.slice(Math.max(0,P.souv.length-5))),
    newChance:1
  };
  return Pet.pickSouvenir(r,table,opts);
}
/* ---------- the AI souvenir (design.md 7; decisions.md section 34 stays: no PAD.ai for apps) ---------- */
var FORM_WORD={book:"bookish",walk:"walker",scholar:"scholar",diary:"diarist",monster:"player",plain:"plain"};
function formWord(){
  var s=P.save;
  if(!s) return "";
  return s.stage==="adult" ? (FORM_WORD[s.form]||"plain") : s.stage;
}
function seasonWord(){
  var s=seasonOf(now());
  return I18N.lang==="zh" ? ({spring:"春天",summer:"夏天",autumn:"秋天",winter:"冬天"})[s] : s;
}
/* 立冬 is term index 20; the pet wears the scarf on it and the next six days. 中秋 is lunar 8/15. */
function isLidong(t){
  try{
    var d=localDate(t);
    if(d.getUTCMonth()+1!==11 || !L || !L.termDay) return false;
    var day=L.termDay(d.getUTCFullYear(),20);
    return !!day && d.getUTCDate()>=day && d.getUTCDate()<=day+6;
  }catch(e){ return false; }
}
function lunarToday(t){
  try{
    var d=localDate(t);
    return L && L.fromSolar ? L.fromSolar(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()) : null;
  }catch(e){ return null; }
}
function isMidAutumn(t){ var lu=lunarToday(t); return !!lu && !lu.leap && lu.month===8 && lu.day===15; }
/* Today's solar-term name, or 中秋; the calendar's holiday-cn files are not exposed to the pet, so nothing else. */
function termName(t){
  try{
    var d=localDate(t);
    if(L && L.term){
      var i=L.term(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());
      if(i>=0){ var names=tr("cal.terms").split("|"); if(names[i]) return names[i]; }
    }
    if(isMidAutumn(t)) return tr("cal.f.midautumn");
  }catch(e){}
  return "";
}
function copyCounts(c){
  var out={};
  if(c) for(var k in c) if(isFinite(+c[k])) out[k]=+c[k];
  return out;
}
function aiContext(){
  var s=P.save, t=now(), key=dayKey(t), zh=I18N.lang==="zh", word=null;
  try{
    if(LP.dict && typeof LP.dict.bookSummary==="function" && typeof LP.dict.pickWord==="function" && LP.dict.bookSummary().n>0)
      word=LP.dict.pickWord((Pet.daySeed(s.born,key)^0x2545f491)>>>0);
  }catch(e){}
  return {
    form:formWord(),
    age:Math.max(0,Math.floor((t-(+s.born||t))/DAY)),
    mood:Pet.moodWord(s.hunger,s.joy,zh),
    hour:hourNow(), season:seasonWord(), term:termName(t),
    categories:Pet.aiCategories(P.save.aiUse||{},P.usage||{}),
    recent:recentNames(), word:word||"", lang:I18N.lang,
    petName:s.name||defaultPetName(), trait:s.trait||"",
    shelfName:s.shelf && findSouv(s.shelf) ? souvText(findSouv(s.shelf),"name") : "",
    taught:(s.taught||[]).slice(Math.max(0,(s.taught||[]).length-3)).map(function(t){ return t.text; }),
    weather:weatherNow()
  };
}
function stripFence(text){
  var s=String(text==null?"":text).trim();
  if(s.slice(0,3)==="```"){
    var nl=s.indexOf("\n");
    s=nl>=0 ? s.slice(nl+1) : s.slice(3);
    var end=s.lastIndexOf("```");
    if(end>=0) s=s.slice(0,end);
  }
  return s.trim();
}
/* One call a day. today.ai is written first, so a reload never asks twice; the answer may arrive while the pet's
   screen is closed (the day's outing is decided in the background too). Anything other than a valid souvenir becomes
   the built-in one; leaving or pausing the screen does not stop the day's request, only a restore/reset does (the
   job's own 30 s timer caps it, and the outing waits for the answer because it is the day's souvenir). */
function aiAvailable(){
  if(P.restoring || P.nostore || P.readFailed) return false;
  var ai=LP.ai;
  return !!(ai && typeof ai.on==="function" && ai.on("pet") && typeof ai.ask==="function");
}
/* The request carries what the player told it, so the player reads that first and picks the line (apps/aipick.js,
   decisions.md section 155). The sheet opens by itself once, over the room, when there is a line that could carry it;
   until it is answered the pet goes out as it does without AI. */
function openAiPick(auto){
  if(!LP.aiPick || !LP.ai || !LP.ai.sheet) return;
  LP.aiPick.open("pet",{auto:!!auto, back:openPet, done:function(){ P.panelKey=""; render(); }});
}
function maybeAskAi(){
  if(P.sub || P.restoring || P.nostore || P.readFailed || !isOpen() || !P.save || isEgg() || !P.save.name || P.save.travel) return;
  if(!LP.aiPick || LP.aiPick.isOpen() || !LP.ai || !LP.ai.unseen || !LP.ai.unseen("pet")) return;
  openAiPick(true);
}
function stopAiJob(){
  var job=P.aiJob;
  P.aiJob=null;
  if(!job) return;
  if(job.timer){ clearTimeout(job.timer); job.timer=0; }
  if(!job.done){
    job.done=true; job.result=null;
    if(job.stop) job.stop();
    if(job.resolve) job.resolve(null);
  }
}
/* The two tries share one cap; a second one is only sent while it still has time to come back (a request stopped halfway
   is paid for all the same). */
var AI_CAP_MS=30000, AI_RETRY_MS=12000;
/* The job stays in P.aiJob until P.aiJob=null by its caller, so the out phase can see the answer. */
function startAiJob(td){
  var ai=LP.ai;
  if(!td || td.ai || !aiAvailable()) return null;
  td.ai=true;
  saveNow();
  var job={day:td.day,done:false,result:null,timer:0,stop:null,resolve:null,tries:0};
  job.promise=new Promise(function(resolve){ job.resolve=resolve; });
  P.aiJob=job;
  var finish=function(result){
    if(job.done) return;
    if(job.timer){ clearTimeout(job.timer); job.timer=0; }
    job.done=true; job.result=result;
    if(job.resolve) job.resolve(result);
    if(isOpen()) render();
  };
  /* one context for both tries: the categories are what happened since the last request, so they are read before
     aiUse moves on, and the answer is checked against the very words the prompt gave */
  var askCtx=null, askedAt=0;
  var askOnce=function(prevText,prevErr){
    if(job.done || P.restoring || P.aiJob!==job || !P.save || !P.save.today || P.save.today.day!==td.day){ finish(null); return; }
    var prompt;
    try{ prompt=Pet.aiPrompt(askCtx); }catch(e){ finish(null); return; }
    var messages=prompt.messages.slice();
    if(prevText) messages.push({role:"assistant",content:String(prevText).slice(0,900)},{role:"user",content:Pet.retryHint(askCtx.lang,prevErr)});
    job.tries++;
    var pr;
    try{
      var req={}, k;
      for(k in prompt){ if(Object.prototype.hasOwnProperty.call(prompt,k)) req[k]=prompt[k]; }
      req.messages=messages; req.use="pet";
      pr=ai.ask(req);
    }catch(e){ finish(null); return; }
    var stoppedOne=false;
    job.stop=function(){ if(stoppedOne) return; stoppedOne=true; try{ if(pr && typeof pr.stop==="function") pr.stop(); }catch(e){} };
    if(!job.timer){
      askedAt=now();
      job.timer=setTimeout(function(){
        job.timer=0;
        if(job.stop) job.stop();
        finish(null);
      },AI_CAP_MS);
    }
    Promise.resolve(pr).then(function(text){
      if(job.done) return;
      var v=null;
      try{ v=Pet.parseAiGift ? Pet.parseAiGift(text,{lang:askCtx.lang==="zh"?"zh":"en",ctx:askCtx}) : Pet.validateSouvenir(stripFence(text)); }
      catch(e){ v={err:"exception"}; }
      if(v && !v.err){
        finish(v);
      } else if(job.tries<2 && !job.done && AI_CAP_MS-(now()-askedAt)>=AI_RETRY_MS){
        askOnce(text, v && v.err);
      } else finish(null);
    },function(){ finish(null); });
  };
  var fire=function(){
    if(P.aiJob!==job || job.done || !P.save || !P.save.today || P.save.today.day!==td.day){ finish(null); return; }
    try{ askCtx=aiContext(); }catch(e){ finish(null); return; }
    P.save.aiUse=copyCounts(P.usage);
    saveNow();
    askOnce("", "");
  };
  readUsage().then(fire, fire);
  return job;
}
function beginAiSouvenir(){
  startAiJob(P.save && P.save.today);
}
/* The AI line is only tried on a day whose separate mood roll passes; the same seed on every reload. A failed gate is
   an empty-handed outing, not the built-in roll: the pet stays home with nothing and the player's AI credit is kept. */
function aiMoodOpen(day){
  return !!P.save && Pet.aiSouvenirAllowed(P.save.born,day,P.save.care);
}
/* The outing's phase lives in today so leaving or reloading during the ~20 s does not eat the day's souvenir:
   `outPhase`/`outLeft`/`outHour` are resumed on the next visit; `out`/`back` are written only once the souvenir
   document has landed. `outSouv` names the souvenir a background trip is bringing in. */
function persistOuting(){
  if(!P.save || !P.save.today) return;
  if(P.outing){
    P.save.today.outPhase=P.outing.phase;
    P.save.today.outLeft=P.outing.left;
    if(P.outing.hour!=null) P.save.today.outHour=P.outing.hour;
  }
}
function startOuting(hour){
  if(P.restoring || P.nostore || P.readFailed) return;
  if(!P.save) return;
  var day=dayKey(now());
  /* the day's care is decided once, before any roll; the same today.cared keeps a reload from moving it again */
  Pet.updateCare(P.save,day);
  saveSoon();
  var had=souvForDay(day);
  if(had){
    if(markDayWithSouvenir(had,hour,day) && !P.outing) resumeOuting();
    render();
    return;
  }
  if(!P.save.today) P.save.today={day:day,shown:null,picked:false,pick:null,used:false,rewarded:false,ai:false,out:null,back:false,snacks:0,pats:0,played:0,burp:false};
  var td=P.save.today;
  var left=Math.max(1,Math.round(OUT_MS/500));
  td.outPhase="out"; td.outLeft=left; td.outHour=hour;
  stopAiJob();
  P.outing={phase:"out", left:left, souv:null, hour:hour, done:false, saved:false, day:day};
  P.resumeOuting=false;
  if(!td.ai && aiAvailable()){
    if(aiMoodOpen(day)) beginAiSouvenir();
    /* the mood gate said no to the AI line today: it simply stays home without a call and brings whatever the
       ordinary weekly local roll gives (petsim souvenirLocalChance * souvenirMood), never worse than no AI line */
  }
  saveSoon();
  render();
}
function resumeOuting(){
  var td=P.save && P.save.today;
  if(!td || !td.outPhase || td.back || td.day!==dayKey(now())) return false;
  /* an outing decided before the upgrade may have no care yet; on a new save this is the guarded no-op */
  if(Pet.updateCare(P.save,td.day)) saveSoon();
  var left=Math.max(1,+td.outLeft||1), back=td.outPhase==="back";
  var souv=null, saved=false;
  if(back){
    souv=findSouv(td.outSouv);
    saved=!!souv;
    if(!souv) souv=td.outEmpty ? EMPTY_SOUV : outingSouvenir();
    left=4;
  }
  P.outing={phase:back?"back":"out", left:left, souv:souv, hour:+td.outHour||hourNow(),
    done:false, saved:saved, day:td.day};
  render();
  return true;
}
function markOutingDone(o){
  if(P.save && P.save.today){
    P.save.today.out=o.hour;
    P.save.today.back=true;
    P.save.today.outPhase=""; P.save.today.outLeft=0; P.save.today.outSouv=null;
  }
  P.outing=null;
  P.action="happy"; P.actionUntil=now()+2000;
  beep("coin"); saveNow(); render(); homeMaybeRender();
}
function finishOuting(){
  var o=P.outing; if(!o || o.done) return;
  o.done=true;
  if(o.saved || souvIsEmpty(o.souv)){ markOutingDone(o); return; }
  /* a write already started when the walk began: wait for it rather than write the same day twice */
  function write(){
    addSouvenir(o.souv).then(function(saved){
      if(saved) markOutingDone(o);
      else {
        /* leave the phase in today: the next visit tries the write again */
        P.outing=null; P.resumeOuting=false; render();
      }
    });
  }
  if(o.write) o.write.then(function(saved){ if(saved) markOutingDone(o); else write(); });
  else write();
}
function stepOuting(){
  if(!P.outing || P.outing.done) return;
  if(P.outing.left>0) P.outing.left--;
  if(P.outing.phase==="out" && P.outing.left<=0){
    /* the room stays empty until the one AI answer is in (or its 30 s cap is up) */
    if(P.aiJob && !P.aiJob.done){ persistOuting(); render(); return; }
    var job=P.aiJob;
    P.outing.phase="back"; P.outing.left=4;
    var empty=P.save && P.save.today && P.save.today.outEmpty;
    P.outing.souv=(job && job.result) ? job.result : (empty ? EMPTY_SOUV : outingSouvenir());
    P.outing.saved=false;
    P.aiJob=null;
    persistOuting(); saveSoon(); render();
    /* The souvenir is written when the walk home starts, not when it ends: leaving during these two seconds
       keeps the day's find (the walk-back resumes it from today.outSouv). */
    if(!souvIsEmpty(P.outing.souv)){
      var out=P.outing;
      out.write=addSouvenir(out.souv).then(function(saved){
        if(!saved) return null;
        if(P.outing===out) out.saved=true;
        if(P.save && P.save.today && P.save.today.day===out.day) P.save.today.outSouv=saved.id;
        saveSoon(); render();
        return saved;
      });
      /* the background day waits for this write, so leaving now can never roll a second souvenir for the day */
      P.outWrite={day:out.day,promise:out.write};
    }
  } else if(P.outing.phase==="back" && P.outing.left<=0){
    persistOuting();
    finishOuting();
  } else {
    persistOuting(); render();
  }
}
/* The day's souvenir decided without the screen: the AI (one call, 30 s cap) or the built-in table, saved through the
   same addSouvenir, then a short walk-back is left in today for the next visit. */
function decideOuting(hour, day){
  if(P.restoring || P.nostore || P.readFailed) return Promise.resolve(false);
  if(P.outResolving) return P.outResolving;
  /* A walk-back that started on the screen writes the day's souvenir first: decide only after that write,
     so the two paths cannot both bring one. */
  var walk=(P.outWrite && P.outWrite.day===day) ? P.outWrite.promise : null;
  P.outResolving=(walk||Promise.resolve()).then(function(){
    var td=P.save && P.save.today;
    if(!td || td.day!==day || td.out!=null || td.back) return {skip:true};
    /* once per day, before the AI gate or the built-in roll; the guard keeps a reload from moving it again */
    Pet.updateCare(P.save,day);
    td=P.save.today;
    var had=souvForDay(day);
    if(had) return {skip:true, done:markDayWithSouvenir(had,hour,day)};
    td.outHour=hour;
    saveSoon();
    /* A request started on the screen is still the day's one: leaving the screen no longer aborts it (its own
       30 s cap ends it), so the background path waits for that answer instead of rolling a second souvenir. */
    var pending=P.aiJob;
    if(pending && pending.day===day && (!pending.done || pending.result)){
      return pending.promise.then(function(entry){
        if(P.aiJob===pending) P.aiJob=null;
        return {entry:entry};
      });
    }
    if(!td.ai && aiAvailable()){
      if(aiMoodOpen(day)){
        var job=startAiJob(td);
        if(job) return job.promise.then(function(entry){
          if(P.aiJob===job) P.aiJob=null;
          return {entry:entry};
        });
      }
    }
    return {entry:null};
  }).then(function(res){
    if(res && res.skip) return !!res.done;
    if(P.restoring || P.nostore || P.readFailed) return false;
    var entry=res ? res.entry : null;
    var td=P.save && P.save.today;
    if(!td || td.day!==day || td.out!=null || td.back) return false;
    if(!entry){
      /* a failed AI call falls back to the weekly built-in roll; a failed mood gate does not */
      if(td.outEmpty) return markDayBack(hour,day,null);
      entry=outingSouvenir();
      /* an empty day is marked done at once: no document, and the next visit plays the normal walk-back */
      if(souvIsEmpty(entry)) return markDayBack(hour,day,null);
      if(!entry) return false;
    }
    /* the wait above may have let the screen's walk-back write the day's souvenir: never a second one */
    var again=souvForDay(day);
    if(again) return markDayWithSouvenir(again,hour,day);
    entry.day=day;
    return addSouvenir(entry).then(function(saved){
      if(!saved){
        td.outPhase=""; td.outLeft=0;
        saveSoon();
        return false;
      }
      return markDayWithSouvenir(saved,hour,day);
    });
  }).then(function(ok){
    P.outResolving=null;
    if(ok && isOpen() && !P.outing && P.resumeOuting){ resumeOuting(); render(); }
    homeMaybeRender();
    return ok;
  },function(){
    P.outResolving=null;
    return false;
  });
  return P.outResolving;
}
function backgroundOuting(){
  if(P.restoring || P.nostore || P.readFailed) return Promise.resolve(false);
  if(!P.save || P.save.travel || P.save.stage==="egg" || P.outResolving) return P.outResolving||Promise.resolve();
  var td=P.save.today||{};
  if(td.back || td.out!=null) return Promise.resolve();
  var key=dayKey(now()), hour=null, o=null;
  if(td.outPhase){
    /* an outing started on the screen, then left: the souvenir is decided now, not after another empty wait */
    if(td.outPhase==="back" && td.outSouv && findSouv(td.outSouv)) return Promise.resolve();
    hour=(+td.outHour>=0) ? +td.outHour : null;
    if(hour==null){ o=Pet.outingToday(P.save,key); hour=o?o.hour:hourNow(); }
  } else {
    o=Pet.outingToday(P.save,key);
    if(!o || hourNow()<o.hour) return Promise.resolve();
    hour=o.hour;
  }
  return decideOuting(hour,key);
}
function checkOuting(){
  if(P.restoring || P.nostore || P.readFailed) return;
  if(!P.save || P.outing || P.save.travel || P.save.stage==="egg" || P.outResolving) return;
  var td=P.save.today||{};
  if(td.outPhase && !td.back){
    if(P.resumeOuting){ P.resumeOuting=false; resumeOuting(); }
    return;
  }
  if(td.out!=null) return;
  var key=dayKey(now()), t=localDate(now());
  var o=Pet.outingToday(P.save,key);
  if(!o) return;
  var mins=t.getUTCHours()*60+t.getUTCMinutes();
  if(mins>o.hour*60){ decideOuting(o.hour,key); return; }        /* already decided: a short walk-back, never a wait */
  if(mins===o.hour*60) startOuting(o.hour);
}

/* ---------- the walk, the waking and the short chores ---------- */
/* The room's one clock is 500 ms; the path is sampled on that clock, so the legs alternate at 2 fps. Any care
   action that would move the pet while it is on its way is queued and happens at the bowl, never at once. */
function naturalAsleep(){
  if(!P.save || P.save.stage==="egg") return false;
  return Pet.asleep(P.save,hourNow(),localDate(now()).getUTCMinutes());
}
/* the pet is in bed and nothing (a wake walk, the forced two minutes) is holding it up */
function inBedSleep(){ return naturalAsleep() && !P.task && !(P.awakeLeft>0); }
/* The lamp belongs to the pet's day, not to a mode: a sleeping pet never lies in a lit room (written here, not
   through setLight, so an automatic switch is not a care action and leaves close alone). */
function settleLamp(){
  if(!P.save || P.save.stage==="egg" || P.save.light===false || !inBedSleep()) return false;
  P.save.light=false;
  saveSoon();
  renderKeys();
  return true;
}
/* Leaving it up at night is not a state the room keeps: it is asleep in bed. The lamp goes off with it. */
function putToBed(){
  if(!naturalAsleep()) return false;
  P.task=null; P.awakeLeft=0; P.feeds=[];
  P.action=""; P.actionUntil=0; P.puffUntil=0; P.lightReturn=false;
  P.at=useSpotAt("sleep","sleep");
  if(P.save && P.save.light!==false){ P.save.light=false; saveSoon(); }
  return true;
}
function atBed(){ var b=useSpotAt("sleep","sleep"); return !!P.at && Math.abs(P.at.x-b.x)<=2 && Math.abs(P.at.y-b.y)<=2; }
function spotNow(){
  if(P.task && P.task.pos) return {x:P.task.pos.x,y:P.task.pos.y};
  if(P.at) return {x:P.at.x,y:P.at.y};
  return naturalAsleep() ? useSpotAt("sleep","sleep") : useSpotAt("rest","stand");
}
function walkMs(from,to){
  var d=Math.abs(from.x-to.x)+Math.abs(from.y-to.y);
  return Math.max(700,Math.round(d*WALK_MS_PER_PX));
}
function walkFrame(pack,save,left){
  var g=petFrame(pack,save.stage,markNames(save,pack),"side",P.frame?"walk2":"walk1");
  return left && Art.mirror ? Art.mirror(g) : g;
}
function taskAwake(){
  var kind=P.task ? P.task.kind : "";
  P.task=null; P.action=""; P.actionUntil=0; P.puffUntil=0;
  P.at=useSpotAt("rest","stand");
  if(P.feeds.length){ P.awakeLeft=0; startChore("feed","walkBowl"); return; }
  if(kind==="grumpy"){
    if(P.lightReturn){ P.lightReturn=false; P.awakeLeft=0; startChore("bed","walkBed"); return; }
    P.awakeLeft=AWAKE_TICKS;                 /* two minutes on the screen, then back to bed */
  } else {
    P.awakeLeft=0;
    P.lightReturn=false;
  }
  flushPendingNeed();
}
function feedAtBowl(){
  if(P.feeds.length){
    var did=P.feeds.shift(), kind=dishKindOf(did), sp=Pet.SPECIES[P.save.species]||Pet.SPECIES.chip;
    if(kind==="meal" && (+P.save.hunger||0)>=sp.hungerMax){
      /* full: it still got up, shakes its head at the bowl and goes back */
      beep("err"); taskEnter("shake"); return;
    }
    var burp=false;
    P.save=Pet.feed(P.save,kind,now(),dayKey(now()));
    afterDish(did);
    if(kind==="snack" && P.save.today && P.save.today.burp){ burp=true; P.save.today.burp=false; }
    P.moodClearUntil=now()+8000; P.idle=null;
    beep(burp?"err":"ok");
    taskEnter(burp?"burp":"eat");
    saveSoon(); renderKeys();
    return;
  }
  taskEnter(naturalAsleep()?"walkBed":"walkRug");
}
function taskEnter(phase){
  var task=P.task;
  if(!task) return;
  task.phase=phase; task.t=now();
  if(phase==="walkBowl" || phase==="walkRug" || phase==="walkBed"){
    var to=phase==="walkBowl"?useSpotAt("feed","eat"):phase==="walkRug"?useSpotAt("rest","stand"):useSpotAt("sleep","sleep");
    task.from=spotNow(); task.to={x:to.x,y:to.y};
    task.pos=task.from; task.dur=walkMs(task.from,to);
    P.action=""; P.actionUntil=0;
  } else if(phase==="angry"){ P.action="angry"; P.actionUntil=now()+1500; P.puffUntil=now()+1500; beep("err"); }
  else if(phase==="eat"){ P.action="eat"; P.actionUntil=now()+1800; }
  else if(phase==="burp"){ P.action="burp"; P.actionUntil=now()+1200; }
  else if(phase==="shake"){ P.action="shake"; P.actionUntil=now()+1200; }
  else if(phase==="awake"){ taskAwake(); }
  else if(phase==="settle"){
    P.task=null; P.action=""; P.actionUntil=0; P.puffUntil=0; P.lightReturn=false;
    if(P.feeds.length) startChore("feed","walkBowl");
    else flushPendingNeed();
  }
}
function taskBusy(){
  var task=P.task;
  if(!task) return false;
  var t=now();
  if(task.phase==="walkBowl" || task.phase==="walkRug" || task.phase==="walkBed"){
    var k=task.dur ? Math.min(1,(t-task.t)/task.dur) : 1;
    task.pos=Pet.pathPoint(task.from,task.to,k);
    if(k>=1){
      /* the walk is over, so the pet now stands at its destination. The sleep transition later in the same
         tick reads P.at: leaving it at the last point sampled one frame ago made a completed bed walk start a
         second one from a few pixels short of the bed (and so miss the night's Zz for another second). */
      P.at={x:task.to.x,y:task.to.y};
      if(task.phase==="walkBowl") taskEnter("atBowl");
      else if(task.phase==="walkRug") taskEnter("awake");
      else taskEnter("settle");
    }
    return true;
  }
  if(task.phase==="atBowl"){ feedAtBowl(); return true; }
  if(task.phase==="angry"){ if(t-task.t>=1500) taskEnter("walkRug"); return true; }
  if(task.phase==="eat"){ if(t-task.t>=1800) taskEnter("atBowl"); return true; }
  if(task.phase==="burp" || task.phase==="shake"){ if(t-task.t>=1200) taskEnter("atBowl"); return true; }
  return true;
}
function startChore(kind,phase){
  var from=spotNow();
  P.task={kind:kind, phase:"", t:now(), pos:from, from:null, to:null, dur:0};
  P.action=""; P.actionUntil=0; P.idle=null;
  taskEnter(phase);
}
/* Leaving the screen in the middle of a chore: no animation runs off screen, so the queued food is taken and the
   pet is put at the place the chore was heading for. The two minutes only count while the screen is showing it. */
function finishTaskOnLeave(){
  var task=P.task;
  if(!task){ putToBed(); return; }               /* already in bed at night: the lamp goes off with us */
  if(task.kind==="feed"){
    while(P.feeds.length){
      var did=P.feeds.shift(), kind=dishKindOf(did), sp=Pet.SPECIES[P.save.species]||Pet.SPECIES.chip;
      if(!(kind==="meal" && (+P.save.hunger||0)>=sp.hungerMax)){ P.save=Pet.feed(P.save,kind,now(),dayKey(now())); afterDish(did); }
      if(kind==="snack" && P.save.today && P.save.today.burp) P.save.today.burp=false;
    }
    P.feeds=[];
    if(putToBed()) return;
    P.awakeLeft=0; P.at=useSpotAt("rest","stand");
  } else if(putToBed()){
    return;                                      /* asleep at night: no chore leaves it standing awake all night */
  } else if(task.kind==="grumpy" || task.kind==="wake"){
    P.awakeLeft=Math.max(P.awakeLeft,AWAKE_TICKS); P.at=useSpotAt("rest","stand");
  } else {
    P.awakeLeft=0; P.at=useSpotAt("sleep","sleep");
  }
  P.feeds=[];                                    /* a meal queued during a night wake is not eaten later on its own */
  P.task=null; P.action=""; P.actionUntil=0; P.puffUntil=0; P.lightReturn=false;
}
/* One flash per real change of need. While the pet is asleep nothing flashes or sounds; the need is kept and
   announced once when it gets up, not lost when the home screen's background day looks at it. */
function announceNeed(w){
  if(!w){ P.lastWants=null; P.pendingNeed=null; return; }
  if(w===P.lastWants){ P.pendingNeed=null; return; }
  if(inBedSleep()){ P.pendingNeed=w; return; }
  P.pendingNeed=null;
  P.lastWants=w;
  flash(w==="food"?0:2);
}
function flushPendingNeed(){
  var w=wantsOf();
  if(!w){ P.pendingNeed=null; P.lastWants=null; return; }
  if(P.pendingNeed && w===P.pendingNeed && w!==P.lastWants){
    P.lastWants=w;
    flash(w==="food"?0:2);
  }
  P.pendingNeed=null;
}
function noteWants(){
  var w=wantsOf();
  if(w && w!==P.lastWants) P.pendingNeed=w;
  else if(!w) P.pendingNeed=null;
}

/* ---------- actions ---------- */
function patPet(){
  if(document.hidden || !P.save || P.save.travel || P.outing || P.save.stage==="egg") return;
  /* A sleeping pet is woken by the touch: no joy for that pat, a short grumble, then it walks to the rug. */
  if(inBedSleep()){
    P.at=useSpotAt("sleep","sleep");
    startChore("grumpy","angry");
    return;
  }
  var before=P.save.today ? P.save.today.pats : 0;
  P.save=Pet.pat(P.save,dayKey(now()));
  if((P.save.today ? P.save.today.pats : 0)!==before){
    if(!P.task){ P.action="happy"; P.actionUntil=now()+2000; }
    P.heartUntil=now()+2000;
    P.moodClearUntil=now()+8000; P.idle=null;   /* a pat lifts the low mood at once */
    beep("ok"); saveSoon(); render();
  }
}
function feed(kind,dishId){
  if(!P.save || isEgg()) return;
  kind=dishKindOf(kind);
  dishId=dishId||kind;
  var t=now(), burp=false, sp=Pet.SPECIES[P.save.species]||Pet.SPECIES.chip;
  /* A sleeping pet is not fed: the light is the way up, and its food icon is disabled in bed. If the food
     panel was already open when it fell asleep, close it instead of queuing a meal. */
  if(inBedSleep()){ P.sub=null; renderKeys(); render(); return; }
  /* A second press while it is walking is accepted and waits for the bowl; nothing jumps there. */
  if(P.task){
    P.feeds.push(dishId);
    P.sub=null;
    renderKeys(); render();
    return;
  }
  /* a full pet does not eat a meal: it shakes its head once and the panel closes. A snack still counts at joy 5. */
  if(kind==="meal" && (+P.save.hunger||0)>=sp.hungerMax){
    P.sub=null;
    P.action="shake"; P.actionUntil=t+1200;
    beep("err"); renderKeys(); render();
    return;
  }
  P.save=Pet.feed(P.save,kind,t,dayKey(t));
  if(kind==="snack" && P.save.today && P.save.today.burp){ burp=true; P.save.today.burp=false; }
  P.sub=null; P.action=burp?"burp":"eat"; P.actionUntil=t+(burp?1200:2000);
  P.moodClearUntil=t+8000; P.idle=null;       /* a meal lifts the low mood at once */
  afterDish(dishId);
  beep(burp?"err":"ok");
  saveSoon(); renderKeys(); render();
}
function washPet(){
  if(!P.save) return;
  P.save=Pet.wash(P.save);
  P.washStart=now(); P.washUntil=now()+SWEEP_MS; P.action="wash"; P.actionUntil=now()+SWEEP_MS;
  beep("ok"); saveSoon(); render();
}
function toggleLight(){
  if(!P.save) return;
  var t=now(), h=hourNow(), mins=localDate(t).getUTCMinutes();
  var wasAsleep=inBedSleep();
  if(wasAsleep){
    /* On a sleeping pet in bed any press of the lamp wakes it, and the lamp is on (the grumpy wake from the bed). */
    P.save=Pet.setLight(P.save,true);
    P.action=null; P.actionUntil=0; P.idle=null;
    P.at=useSpotAt("sleep","sleep");
    startChore("grumpy","angry");
    beep("tick"); saveSoon(); renderKeys(); render();
    return;
  }
  P.save=Pet.setLight(P.save,!P.save.light);
  P.action=null; P.actionUntil=0; P.idle=null;
  if(P.task){
    /* a light-off during the grumble: it never got up, so it just keeps sleeping; during the walk it turns back */
    if(P.save.light===false && (P.task.kind==="grumpy" || P.task.kind==="wake")){
      if(P.task.phase==="angry"){
        P.task=null; P.awakeLeft=0; P.puffUntil=0; P.action=""; P.actionUntil=0;
      } else if(P.task.phase==="walkRug"){
        startChore("bed","walkBed");
      }
    } else if(P.task.kind==="bed" && P.save.light===true){
      /* the lamp on during the walk to bed turns it back to the rug, awake (from where it stands) */
      startChore("grumpy","walkRug");
    } else if(P.save.light===false){
      P.lightReturn=true;
    }
  } else if(P.save.light===false && Pet.asleep(P.save,h,mins)){
    /* light off: back to bed at once, walking */
    P.awakeLeft=0;
    startChore("bed","walkBed");
  } else {
    P.lightReturn=false;
  }
  beep("tick"); saveSoon(); renderKeys(); render();
}
function callPet(){
  var t=now(), w=wantsOf();
  if(!w){
    /* 叫它 when it wants nothing: it looks up for a moment. No hidden anger for tapping again. */
    P.idle=null; P.action="surprised"; P.actionUntil=t+1500;
    beep("tick"); render();
    return;
  }
  if(w==="food"){ P.lookAt="food"; P.action="wait"; }
  else { P.lookAt="wash"; P.action="wait"; }
  P.actionUntil=t+3000;
  beep("tick"); render();
}
function bringBack(){
  if(!P.save || !P.save.travel || P.save.stage==="egg" || P.bringing) return;
  P.bringing=true;
  var post=null, list=packOf(P.save).souvenirs||[];
  for(var i=0;i<list.length;i++) if(list[i].id==="post"){ post=list[i]; break; }
  addSouvenir(post).then(function(saved){
    P.bringing=false;
    if(!saved) return;                       /* stays travelling: A can try the write again */
    P.save.travel=false;
    if(P.save.today) P.save.today.back=true;
    P.action="happy"; P.actionUntil=now()+2500;
    beep("ok"); saveNow(); render();
  });
}
/* the pack's default name in the language the pet is hatched in: 芯仔 / Chip for chip */
function defaultPetName(){
  var pack=packOf(P.save), n=pack && pack.name;
  if(!n) return "";
  if(typeof n==="string") return n;
  return String(n[I18N.lang] || n.zh || n.en || "");
}
/* 6 CJK characters or 12 Latin letters: a CJK character costs 2, everything else 1. Emoji are stripped, never
   counted; the field is trimmed only when the name is confirmed, so a space can be typed between words. */
function nameCost(cp){
  return /[\u3400-\u9fff]/.test(cp) ? 2 : 1;
}
function limitName(v){
  var s=String(v==null?"":v).replace(NAME_EMOJI,""), cp=Array.from(s), out="", cost=0, i, w;
  for(i=0;i<cp.length;i++){
    w=nameCost(cp[i]);
    if(cost+w>12) break;
    out+=cp[i];
    cost+=w;
  }
  return out;
}
function nameFinal(){
  var v=limitName(P.naming ? P.naming.value : "").replace(/\s+/g," ").trim();
  return v || defaultPetName();
}
function openNaming(){
  if(!P.save || P.save.stage==="egg") return;
  P.sub="name";
  P.boxAsk=null;
  P.naming={value:P.save.name || defaultPetName(), confirm:false};
  P.panelKey="";
  renderKeys(); render();
}
/* A/OK from the field: ask once more, then keep the name forever. B from the question goes back to the field. */
function nameNext(){
  if(!P.naming) return;
  if(P.naming.confirm){ finishNaming(); return; }
  P.naming.value=limitName(P.naming.value);
  P.naming.confirm=true;
  P.panelKey="";
  beep("tap"); renderKeys(); render();
}
function nameEdit(){
  if(!P.naming) return;
  P.naming.confirm=false;
  P.panelKey="";
  beep("tap"); renderKeys(); render();
}
function finishNaming(){
  if(!P.save) return;
  P.save.name=nameFinal();
  P.naming=null;
  P.sub=null;
  P.action="happy"; P.actionUntil=now()+2000;
  beep("ok"); saveNow(); renderKeys(); render(); homeMaybeRender();
}
function maybeNamePrompt(){
  if(P.save && P.save.stage!=="egg" && !P.save.name && !P.naming && !P.sub) openNaming();
}
function hatchNow(silent){
  if(!P.save || P.save.stage!=="egg") return;
  P.save=Pet.hatch(P.save);
  P.eggMs=0; P.hatching=null; P.action="happy"; P.actionUntil=now()+3000;
  if(silent && !P.save.name) P.save.name=defaultPetName();
  if(!silent){
    beep("ok");
    if(isOpen() && LP.chip && LP.chip.music){ LP.chip.music({action:"play",song:JINGLE,loop:false}); P.jingle=true; }
  }
  saveNow();
  pushNote("day",tr("pet.note.firstDay"));
  if(!silent && !P.save.name) openNaming();
  else { renderKeys(); render(); }
  buildPick();
  homeMaybeRender();
}
function restartPet(){
  var old=P.save, shelf=(old && old.shelf && findSouv(old.shelf)) ? old.shelf : null;
  var extraShelves=old && old.shelves ? {sill:findSouv(old.shelves.sill)?old.shelves.sill:null, low:findSouv(old.shelves.low)?old.shelves.low:null} : null;
  P.save=freshSave();
  P.save.shelf=shelf;
  P.save.shelves=extraShelves || {sill:null,low:null};                        /* the souvenirs and the one on the shelf are kept */
  P.save.boxSeen=P.souv.length;              /* the box is kept and already seen */
  P.eggMs=0; P.sub=null; P.confirmStage=0; P.action=null; P.outing=null; P.game=null;
  P.hatching=null; P.naming=null; P.boxAsk=null; P.wasAsleep=null;
  P.task=null; P.feeds=[]; P.awakeLeft=0; P.puffUntil=0; P.pendingNeed=null; P.lightReturn=false; P.at=null;
  stopGameTimer();
  P.lastWants=null; P.boxPage=0; P.boxSel=0; P.boxItem=null; P.bringing=false;
  stopAiJob();
  saveNow(); beep("ok"); LP.toast(tr("pet.restart.done")); renderKeys(); render();
}

/* ---------- the four sub-screens ---------- */
function openLook(){ P.sub="look"; P.confirmStage=0; renderKeys(); beep("tap"); render(); }
/* The box is a month index: newest month first, 5 x 3 pictures a page, A opens one. The newest souvenir
   is the first picture, so opening the box after an outing shows what was brought back. */
/* 5 x 3 a page: each picture sits in a 44 px button with 8 px between them (sdk/UI.md 3), which is what the
   room's 240 px panel holds under its title and footer; a month of daily finds is two or three pages */
var SOUV_COLS=5, SOUV_ROWS=3, SOUV_PER_PAGE=SOUV_COLS*SOUV_ROWS;
function souvDay(s){
  if(s && s.day && /^\d{4}-\d{2}-\d{2}$/.test(s.day)) return s.day;
  return dayKey((s && s.at) || now());
}
function boxPages(){
  var list=P.souv.slice().sort(function(a,b){ return (b.at||0)-(a.at||0); });
  var groups=[], g=null, pages=[], i, n;
  list.forEach(function(s){
    var m=souvDay(s).slice(0,7);
    if(!g || g.key!==m){ g={key:m,items:[]}; groups.push(g); }
    g.items.push(s);
  });
  groups.forEach(function(grp){
    n=Math.ceil(grp.items.length/SOUV_PER_PAGE);
    for(i=0;i<n;i++) pages.push({key:grp.key,items:grp.items.slice(i*SOUV_PER_PAGE,i*SOUV_PER_PAGE+SOUV_PER_PAGE)});
  });
  return pages;
}
function openBoxItem(){
  var pages=boxPages(), pg=pages[P.boxPage], s=pg && pg.items[P.boxSel];
  if(!s) return;
  P.boxItem=s.id; P.boxAsk=null; P.boxSlot=slotOfItem(s.id)||"wall"; P.shelfMsg=""; P.boxBack=null; P.boxFromRoom=false; P.panelKey="";
  beep("tap"); renderKeys(); render();
}
function openBox(){
  P.sub="box"; P.boxPage=0; P.boxSel=0; P.boxItem=null; P.boxAsk=null; P.boxBack=null; P.boxFromRoom=false; P.shelfMsg=""; P.boxSlot="wall";
  if(P.save){ P.save.boxSeen=P.souv.length; saveNow(); }
  homeMaybeRender();
  renderKeys(); beep("tap"); render();
}
function openFood(){ P.sub="food"; P.foodSel=0; renderKeys(); beep("tap"); render(); }
function openGames(){
  if(P.outing) return;                       /* the pet is out: the icon does nothing, and so does A */
  stopGameTimer();
  P.sub="games"; P.gameSel=0; P.game=null; renderKeys(); beep("tap"); render();
}
/* A play pack runs on the room canvas: the 20 fps interval exists only while this screen is visible. */
function gameById(id){
  var list=(Play && Play.GAMES)||[];
  for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i];
  return null;
}
function gameState(){ return P.game && P.game.state ? P.game.state : null; }
function gameDone(){ var st=gameState(); return !!(st && st.done); }
function startGameTimer(){ stopGameTimer(); P.gameTimer=setInterval(gameTick,50); }
function startGame(id){
  if(P.outing) return;
  var g=gameById(id) || ((Play && Play.GAMES)||[])[0];
  if(!g) return;
  stopGameTimer();
  P.sub="game";
  /* The round waits on its start card: no timer runs until the first key. The card names the game and one line
     of how to play, so a player never has to remember the pack list's labels. */
  P.game={id:g.id, state:g.init(P.gameSeed!=null ? (P.gameSeed>>>0) : (now()>>>0)), applied:false, started:false};
  P.gameHeld={left:false,right:false,a:false};
  P.gamePress={left:false,right:false,a:false};
  P.gameLabel="";
  silenceWeather();
  if(LP.keepAwake) LP.keepAwake(true);
  beep("tap"); renderKeys(); render();
}
function startRound(){
  if(!P.game || P.game.started) return;
  P.game.started=true;
  P.gameHeld={left:false,right:false,a:false};
  P.gamePress={left:false,right:false,a:false};
  P.panelKey="";
  if(LP.keepAwake) LP.keepAwake(true);
  beep("tap"); renderKeys(); render();
  startGameTimer();
}
function gameTick(){
  if(!isOpen() || document.hidden){ stopGameTimer(); return; }
  if(P.sub!=="game" || !P.game || !P.game.started) return;
  var g=gameById(P.game.id), st=gameState();
  if(!g || !st || st.done) return;
  var input={left:P.gameHeld.left, right:P.gameHeld.right, a:P.gameHeld.a,
    press:{left:P.gamePress.left, right:P.gamePress.right, a:P.gamePress.a}};
  P.gamePress={left:false,right:false,a:false};
  g.step(st,input,50);
  gameSounds(st.events);
  if(st.done){
    stopGameTimer();
    if(!P.game.applied){ P.game.applied=true; applyGameJoy(st); }
    renderKeys();
  }
  render();
}
/* the packs name moments, the program names the short original sounds from the four-tone chip */
function gameSounds(events){
  (events||[]).forEach(function(e){
    if(e==="nut") beep("coin");
    else if(e==="jump" || e==="flap") beep("tap");
    else if(e==="fly" || e==="swim" || e==="lightson") beep("ok");
    else if(e==="dark") beep("tick");
    /* a stage's one-line hint, so a player who still thinks A jumps learns the new rule before it matters */
    if(e==="intro_fly" || e==="intro_swim" || e==="dark" || e==="back"){
      var key={intro_fly:"pet.run.fly", intro_swim:"pet.run.swim", dark:"pet.run.dark", back:"pet.run.back"}[e];
      if(LP.toast) LP.toast(tr(key));
    }
    else if(e==="lightsout") beep("miss");
    else if(e==="splash") beep("hit");
    else if(e==="hit") beep("miss");
    else if(e==="land") beep("tick");
  });
}
/* The best of a game, 0 when an older save has no best field yet. */
function bestScore(id){
  var b=P.save && P.save.best, n=b && typeof b==="object" ? b[id] : 0;
  return typeof n==="number" && isFinite(n) && n>0 ? Math.floor(n) : 0;
}
function applyGameJoy(st){
  if(!P.save || !st) return;
  var id=st.id || (P.game && P.game.id);
  var score=Math.max(0,Math.floor(+st.score||0));
  if(id && score>bestScore(id)){
    if(!P.save.best || typeof P.save.best!=="object" || Array.isArray(P.save.best)) P.save.best={run:0,climb:0};
    P.save.best[id]=score;
    if(P.game && P.game.id===id) P.game.newBest=true;
  }
  /* a round with no progress earns nothing; the best score above is still kept */
  if(st.joy>0){
    P.save=Pet.play(P.save,st.joy,dayKey(now()));
    P.action="happy"; P.actionUntil=now()+2500; P.heartUntil=now()+2500;
    beep(st.joy>1?"win":"ok");
  } else beep("tap");
  saveSoon();
}
function stopGameTimer(){ if(P.gameTimer){ clearInterval(P.gameTimer); P.gameTimer=0; } }
function exitGame(swallowAUp){
  stopGameTimer();
  if(LP.keepAwake) LP.keepAwake(false);
  P.game=null;
  P.gameHeld={left:false,right:false,a:false};
  P.gamePress={left:false,right:false,a:false};
  P.gameTouch=null;
  P.sub=null;
  /* A leaves the game on keydown; the keyup must not fall through to the selected 玩 icon and open the
     play list with a second sound. A tap on the result card passes no flag. */
  if(swallowAUp) P.ignoreAUp=true;
  beep("tap"); renderKeys(); render();
}
function openRestart(){
  if(P.sub!=="look") return;
  P.confirmStage=1;
  render();
}
function confirmNext(){
  if(P.confirmStage===1){
    var b=$("pet-confirm-btn");
    if(b){ P.confirmStage=2; b.click(); }
  } else if(P.confirmStage===2){
    var wrap=$("pet-confirm"), yes=wrap ? wrap.querySelector(".btn:not(.ghost)") : null;
    if(yes) yes.click();
    else { P.confirmStage=0; render(); }
  } else {
    /* the look screen's A is the long press; a tap alone does nothing */
  }
}
/* A souvenir on the room's shelf: one at a time, replaced from the box; the first change of a day is +1 joy.
   The pet turns happy for a moment when something new is put up. No note is written anywhere. */
function shelfGainJoy(){
  var s=P.save;
  if(!s) return;
  if(!s.today) s.today={shelf:false};
  if(s.today.shelf) return;
  var sp=Pet.SPECIES[s.species]||Pet.SPECIES.chip;
  s.today.shelf=true;
  s.joy=Math.min(sp.joyMax,(+s.joy||0)+1);
}
function applySouvPatch(s,patch){
  if(!s) return;
  for(var k in patch) if(Object.prototype.hasOwnProperty.call(patch,k)) s[k]=patch[k];
}
/* Only the fields we own, never a whole-document set: an older runtime must not wipe a newer field. */
function updateSouv(s,patch,then){
  if(!s || !patch){ if(then) then(true); return; }
  if(P.nostore || !P.refs){ applySouvPatch(s,patch); if(then) then(true); return; }
  P.refs.souv.doc(s.id).update(patch).then(function(){
    applySouvPatch(s,patch);
    if(then) then(true);
  },function(){
    LP.setStatus("status.unsaved");
    if(then) then(false);
  });
}
function shelfTake(s,then){
  if(!s || !s.state || !stateHasGrow(s.state)){ if(then) then(true); return; }
  var grown=(+s.grownMs||0) + (s.plantedAt!=null ? Math.max(0,now()-s.plantedAt) : 0);
  updateSouv(s,{grownMs:grown,plantedAt:null},then);
}
function shelfPut(s,then){
  if(!s || !s.state || !stateHasGrow(s.state)){ if(then) then(true); return; }
  updateSouv(s,{plantedAt:now(),grownMs:+s.grownMs||0},then);
}
/* Put item nextId on `slot` (or take null down from it) at once: placing on a shelf can be undone with one press,
   so it never asks a yes/no question. Only the items that actually leave every spot bank their grow time. The items'
   own documents are written first and the spots change only when all of them landed: a failed write leaves the room as
   it was and says so, instead of losing what a plant has grown. */
function setShelfSlot(slot,nextId,then){
  if(!P.save || P.shelfBusy){ if(then) then(false); return; }
  slot=SLOTS.indexOf(slot)>=0 ? slot : "wall"; nextId=nextId||null;
  var before=shelfIdsAll(), after={}, kept={}, steps=[], i=0;
  SLOTS.forEach(function(k){ var v=slotGet(P.save,k); after[k]=v===nextId ? null : v; });
  after[slot]=nextId;
  SLOTS.forEach(function(k){ if(after[k]) kept[after[k]]=true; });
  before.forEach(function(id){ if(!kept[id]) steps.push([shelfTake,id]); });
  if(nextId && before.indexOf(nextId)<0) steps.push([shelfPut,nextId]);
  P.shelfBusy=true;
  function end(ok){
    P.shelfBusy=false;
    var cur=P.save;                    /* a care action may have cloned the save while the souvenirs were written */
    if(!cur){ if(then) then(false); return; }
    if(ok){
      SLOTS.forEach(function(k){ slotSetLocal(cur,k,after[k]); });
      shelfGainJoy();
      if(nextId){ P.action="happy"; P.actionUntil=now()+2500; P.idle=null; }
    } else repairShelf();              /* one taken down before the write that failed is still on show: it grows on */
    P.boxAsk=null; P.panelKey="";
    if(then) then(ok);
    beep(ok?"ok":"err");
    if(ok) saveNow();
    renderKeys(); render(); homeMaybeRender();
  }
  (function next(){
    if(i>=steps.length){ end(true); return; }
    var st=steps[i++];
    st[0](findSouv(st[1]),function(ok){ if(ok) next(); else end(false); });
  })();
}
function setShelf(id){
  setShelfSlot("wall",id||null);
}
function toggleShelfOnSlot(){
  var s=findSouv(P.boxItem);
  if(!s || !P.save) return;
  if(P.shelfBusy) return;                      /* a second press while the first is being written */
  var slot=P.boxSlot||"wall", next=slotGet(P.save,slot)===s.id ? null : s.id;
  var done=!next ? "pet.shelf.takeDone" : slotOfItem(s.id) ? "pet.shelf.movedDone" : "pet.shelf.putDone";
  setShelfSlot(slot,next,function(ok){
    if(P.boxItem===s.id) P.shelfMsg=tr(ok ? done : "pet.shelf.failed");
  });
}
function askShelfAction(){ toggleShelfOnSlot(); }
function answerShelf(yes){ if(yes) toggleShelfOnSlot(); else { P.boxAsk=null; P.panelKey=""; render(); } }
function pickFood(idx){
  var items=foodItems(), it=items[idx];
  if(!it) return;
  feed(it.kind,it.id);
}

/* ---------- 小本本 (the pet's notebook), its taught memories and the little stove ---------- */
function notesArray(){
  return (P.save && P.save.notes) ? P.save.notes : [];
}
function pushNote(kind,text,itemId){
  if(!P.save || P.restoring) return null;
  if(!P.save.notes || !Array.isArray(P.save.notes)) P.save.notes=[];
  var day=dayKey(now());
  var clean=Pet.cleanNotes([{day:day,kind:kind,text:text}]);
  if(!clean.length) return null;
  var e=clean[0];
  e.id=LP.uid(); e.day=day; e.kind=kind;
  if(itemId) e.itemId=itemId;
  P.save.notes.push(e);
  /* bookSeen counts entries from the front: when an old one goes, what is unread stays unread */
  while(P.save.notes.length>60){ P.save.notes.shift(); if(P.save.bookSeen>0) P.save.bookSeen--; }
  saveSoon(); homeMaybeRender();
  return e;
}
function recordAiNoteForDay(day,text,itemId){
  if(!P.save || !day) return;
  if(!P.save.notes || !Array.isArray(P.save.notes)) P.save.notes=[];
  for(var i=0;i<P.save.notes.length;i++){
    var n=P.save.notes[i];
    if(n.kind==="ai" && n.day===day){ if(itemId && !n.itemId){ n.itemId=itemId; saveSoon(); } return; }
  }
  pushNote("ai",text,itemId);
}
function ensureTodayLocalNote(){
  if(!P.save || P.save.stage==="egg" || P.save.travel || P.nostore || P.restoring) return;
  var today=dayKey(now()), list=notesArray();
  for(var i=0;i<list.length;i++) if(list[i].day===today) return;
  var w=weatherNow(), key="pet.note.day."+w;
  var text=tr(key);
  if(text===key) text=tr("pet.note.day.sun");
  pushNote("day",text);
}
function unreadBookCount(){
  if(!P.save) return 0;
  return Math.max(0,notesArray().length-(+P.save.bookSeen||0));
}
function bookDisplay(){
  /* newest day first; within one day, the entry written last sits on top */
  return notesArray().slice().reverse().sort(function(a,b){ return a.day<b.day ? 1 : (a.day>b.day ? -1 : 0); });
}
function findBookNote(id){
  var list=notesArray();
  for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i];
  return null;
}
function openBook(){
  P.sub="book"; P.bookSel=0; P.bookId=null; P.boxBack=null;
  if(P.save){
    ensureTodayLocalNote();
    P.save.bookSeen=notesArray().length;
    saveNow();
  }
  renderKeys(); beep("tap"); render();
}
function openBookItem(){
  var list=bookDisplay(), n=list[P.bookSel];
  if(!n) return;
  P.bookId=n.id; P.panelKey="";
  beep("tap"); renderKeys(); render();
}
function bookLinkedNote(){
  return P.bookId ? findBookNote(P.bookId) : null;
}
function openLinkedFromNote(){
  var n=bookLinkedNote();
  if(!n || !n.itemId || !findSouv(n.itemId)){ beep("err"); return; }
  openSouvCardFrom(n.itemId,"book");
}
function openSouvCardFrom(id,from){
  var s=findSouv(id);
  if(!s) return;
  P.sub="box"; P.boxItem=id; P.boxAsk=null;
  P.boxSlot=slotOfItem(id)||"wall"; P.shelfMsg="";
  P.boxBack=from||null; P.boxFromRoom=from==="room";
  beep("tap"); renderKeys(); render();
}
/* the notebook's line for a sentence it was told, in either language: the interface may have changed since */
function isTaughtNote(n,text){
  return !!n && n.kind==="taught" && I18N.LANGS.some(function(l){
    return n.text===langText(l,"pet.note.taught","").split("{text}").join(text);
  });
}
/* Forgetting is whole: the sentence leaves its memory (and so every later request) and the notebook. */
function forgetTaught(text){
  var s=P.save, kept=[], seen=+s.bookSeen||0;
  s.taught=(s.taught||[]).filter(function(t){ return t.text!==text; });
  notesArray().forEach(function(n,i){
    if(!isTaughtNote(n,text)) kept.push(n);
    else if(i<(+s.bookSeen||0)) seen--;
  });
  s.notes=kept; s.bookSeen=seen;
}
function forgetLastTaught(){
  var list=(P.save && P.save.taught)||[];
  if(!list.length){ beep("err"); return; }
  forgetTaught(list[list.length-1].text);
  saveNow(); P.panelKey=""; beep("tap"); renderKeys(); render();
}
/* SELECT on one 你的话 entry of the notebook: any sentence can go, not only the last one */
function forgetOpenNote(){
  var n=bookLinkedNote(), list=(P.save && P.save.taught)||[], i;
  if(!n || n.kind!=="taught"){ beep("err"); return; }
  for(i=0;i<list.length;i++) if(isTaughtNote(n,list[i].text)){ forgetTaught(list[i].text); break; }
  /* the memory may have let it go long ago (it keeps twelve); the notebook's line goes all the same */
  i=notesArray().indexOf(n);
  if(i>=0){ P.save.notes.splice(i,1); if(i<(+P.save.bookSeen||0)) P.save.bookSeen--; }
  P.bookId=null; P.bookSel=Math.max(0,Math.min(P.bookSel,notesArray().length-1));
  saveNow(); P.panelKey=""; beep("tap"); renderKeys(); render();
}
function openSay(){
  P.sub="say"; P.sayValue=""; P.sayMsg="";
  renderKeys(); beep("tap"); render();
}
function cleanWhisperText(v){
  var s=Array.from(Pet.tidyWords(v)).slice(0,40).join("");
  var clean=Pet.cleanTaught([{text:s,day:dayKey(now())}]);
  return clean.length ? clean[0].text : "";
}
function saveTaughtFromInput(){
  if(!P.save) return;
  var inp=$("pet-say-input");
  var raw=inp ? inp.value : P.sayValue;
  var t=cleanWhisperText(raw);
  if(!t){
    /* nothing to keep: what was typed stays in the field, and the line says why (only emoji, or empty) */
    P.sayValue=raw||""; P.sayMsg=tr(String(raw||"").trim() ? "pet.say.nowords" : "pet.say.hint");
    P.panelKey=""; beep("err"); renderKeys(); render(); return;
  }
  if(!Array.isArray(P.save.taught)) P.save.taught=[];
  var cleaned=Pet.cleanTaught(P.save.taught.concat([{text:t,day:dayKey(now())}]));
  /* if it was already at 12 distinct other items, cleanTaught drops the oldest; tell which happened */
  P.save.taught=cleaned;
  P.sayValue=""; P.sayMsg=tr("pet.say.saved"); P.panelKey="";
  pushNote("taught",tr("pet.note.taught",{text:t}));
  P.action="happy"; P.actionUntil=now()+1500;
  beep("ok"); saveSoon(); renderKeys(); render();
}
function foodItems(){
  if(!P.save) return [];
  var key=dayKey(now())+"|"+weatherNow();
  if(P.foodCacheKey!==key || !P.foodCache){
    P.foodCache=Pet.dailyFoods(P.save.born,dayKey(now()),seasonOf(now()),weatherNow(),{midAutumn:isMidAutumn(now())});
    P.foodCacheKey=key;
  }
  return P.foodCache;
}
function afterDish(dishId){
  if(!P.save || !dishId || dishId==="meal" || dishId==="snack") return;
  if(!P.save.likes) P.save.likes={fav:Pet.favDishOf(P.save.born),known:false};
  if(P.save.likes.fav===dishId){
    P.heartUntil=now()+4000;
    if(!P.save.likes.known){
      P.save.likes.known=true;
      pushNote("food",tr("pet.note.favFound",{name:tr(dishNameKey(dishId))}));
    }
  }
}

/* dir -1 is up / left and +1 is down / right: the food list is vertical, so both pairs move it, the icon row is
   horizontal but a thumb on the cross may use either pair */
function nav(dir,btn){
  if(P.sub==="food"){
    var nf=foodItems().length||2;
    P.foodSel=Math.max(0,Math.min(nf-1,P.foodSel+dir)); beep("move"); render(); return;
  }
  if(P.sub==="games"){
    var list=(Play && Play.GAMES)||[];
    if(!list.length) return;
    P.gameSel=(P.gameSel+dir+list.length)%list.length;
    beep("move"); render(); return;
  }
  if(P.sub==="game" || P.sub==="say" || P.sub==="name" || P.sub==="word" || P.sub==="go") return;
  if(P.sub==="book"){
    if(P.bookId) return;
    var bn=bookDisplay().length;
    if(!bn) return;
    P.bookSel=Math.max(0,Math.min(bn-1,P.bookSel+dir));
    beep("move"); render(); return;
  }
  if(P.sub==="box"){
    if(P.boxItem){
      var cur=SLOTS.indexOf(P.boxSlot); if(cur<0) cur=0;
      P.boxSlot=SLOTS[(cur+(dir>0?1:-1)+SLOTS.length)%SLOTS.length];
      P.shelfMsg=""; beep("move"); renderKeys(); render(); return;
    }
    var pages=boxPages();
    if(!pages.length) return;
    P.boxPage=Math.max(0,Math.min(pages.length-1,P.boxPage));
    var pg=pages[P.boxPage], n=pg.items.length, idx, row, col;
    P.boxSel=Math.max(0,Math.min(n-1,P.boxSel));
    row=Math.floor(P.boxSel/SOUV_COLS); col=P.boxSel%SOUV_COLS;
    if(btn==="up" || btn==="down"){
      row+=btn==="down"?1:-1;
      idx=row*SOUV_COLS+col;
      if(row>=0 && row<SOUV_ROWS && idx<n) P.boxSel=idx;
    } else {
      idx=P.boxSel+(btn==="left"?-1:(btn==="right"?1:dir));
      if(idx<0){
        if(P.boxPage>0){ P.boxPage--; P.boxSel=Math.min(SOUV_PER_PAGE-1,boxPages()[P.boxPage].items.length-1); }
      } else if(idx>=n){
        if(P.boxPage<pages.length-1){ P.boxPage++; P.boxSel=0; }
      } else P.boxSel=idx;
    }
    P.boxAsk=null; beep("move"); render(); return;
  }
  if(P.sub==="menu"){
    var items=menuItems(), i=P.menuSel, n=items.length;
    for(var k=0;k<n;k++){ i=(i+dir+n)%n; if(items[i].enabled){ P.menuSel=i; break; } }
    beep("move"); render(); return;
  }
  if(P.sub) return;
  if(isEgg()) return;
  P.sel=(P.sel+dir+ICON_NAMES.length)%ICON_NAMES.length;
  beep("move"); renderKeys(); render();
}
function useSelected(){
  if(!P.save || isEgg()) return;
  /* the state decides: in bed only food and the light answer; traveling only the call; an outing none */
  if(!iconUsable(ICON_NAMES[P.sel])){ beep("err"); return; }
  switch(P.sel){
    case 0: openFood(); break;
    case 1: openGames(); break;
    case 2: washPet(); break;
    case 3: toggleLight(); break;
    case 4: callPet(); break;
  }
}
function pressA(){
  if(P.holdFired){ P.holdFired=false; return; }
  if(!P.save) return;
  if(isEgg()) return;
  if(P.sub==="food"){ pickFood(P.foodSel); return; }
  if(P.sub==="games"){
    var list=(Play && Play.GAMES)||[], g=list[P.gameSel];
    if(g) startGame(g.id);
    return;
  }
  if(P.sub==="game"){
    if(!P.game) return;
    if(gameDone()){ exitGame(); return; }
    if(!P.game.started){ startRound(); return; }
    P.gamePress.a=true;
    return;
  }
  if(P.sub==="menu"){ chooseMenuItem(P.menuSel); return; }
  if(P.sub==="look"){ confirmNext(); return; }
  if(P.sub==="book"){
    if(P.bookId) openLinkedFromNote();
    else openBookItem();
    return;
  }
  if(P.sub==="say"){ saveTaughtFromInput(); return; }
  if(P.sub==="box"){
    if(!P.boxItem) openBoxItem();
    else toggleShelfOnSlot();
    return;
  }
  if(P.sub==="name"){ nameNext(); return; }
  if(P.sub==="word"){ lookupWord(); return; }
  if(P.sub==="go"){ goNow(); return; }
  if(P.sub) return;
  if(P.save.travel){ bringBack(); return; }
  useSelected();
}
function back(){
  if(P.sub==="game"){ exitGame(); return; }
  if(P.sub==="go"){ closeGo(); return; }
  if(P.sub==="name"){
    if(P.naming && P.naming.confirm) nameEdit();
    return;
  }
  if(P.sub==="box" && P.boxItem){
    if(P.boxBack==="book"){ P.sub="book"; P.boxItem=null; P.boxBack=null; P.panelKey=""; beep("tap"); renderKeys(); render(); return; }
    if(P.boxFromRoom){ P.sub=null; P.boxItem=null; P.boxFromRoom=false; P.panelKey=""; beep("tap"); renderKeys(); render(); return; }
    P.boxItem=null; P.boxAsk=null; P.shelfMsg=""; P.panelKey=""; beep("tap"); renderKeys(); render(); return;
  }
  if(P.sub==="book" && P.bookId){ P.bookId=null; P.panelKey=""; beep("tap"); renderKeys(); render(); return; }
  if(P.sub==="look" && P.confirmStage){
    P.confirmStage=0; P.panelKey=""; beep("tap"); renderKeys(); render(); return;
  }
  if(P.sub==="book" || P.sub==="look" || P.sub==="box" || P.sub==="say"){
    /* pages of START's menu are one level down: B returns to that menu with the cursor on its own row */
    var backId=P.sub, menuIdx=0, mi=menuItems();
    for(var m=0;m<mi.length;m++) if(mi[m].id===backId){ menuIdx=m; break; }
    if(backId==="say"){ var inp=$("pet-say-input"); if(inp && inp.blur) inp.blur(); P.sayValue=""; P.sayMsg=""; }
    P.menuSel=menuIdx;
    P.sub="menu"; P.confirmStage=0; P.boxAsk=null; P.boxBack=null; P.boxFromRoom=false; P.bookId=null;
    P.panelKey="";
    beep("tap"); renderKeys(); render();
    return;
  }
  if(P.sub){
    P.sub=null; P.confirmStage=0; P.boxAsk=null; P.boxBack=null; P.boxFromRoom=false; P.bookId=null;
    P.wordWord=""; P.wordMeaning=null; P.wordBusy=false;
    beep("tap"); renderKeys(); render();
  }
}
/* START opens the small menu over the room: how it is, and its keepsakes. Nothing takes you anywhere. */
function menuItems(){
  /* which AI line, and the way to change or stop it: only for a player who has one */
  var ai=LP.ai && LP.ai.state && LP.ai.state("pet")!=="none";
  return [
    {id:"book", enabled:true},
    {id:"look", enabled:true},
    {id:"box", enabled:true},
    {id:"say", enabled:true}
  ].concat(ai ? [{id:"ai", enabled:true, value:LP.ai.word("pet")}] : []);
}
function openMenu(){
  if(P.sub || !P.save || isEgg()) return;
  P.sub="menu"; P.menuSel=0; P.confirmStage=0;
  beep("tap"); renderKeys(); render();
}
function chooseMenuItem(i){
  var item=menuItems()[i];
  if(!item || !item.enabled){ beep("err"); return; }
  if(item.id==="book") openBook();
  else if(item.id==="look") openLook();
  else if(item.id==="box") openBox();
  else if(item.id==="say") openSay();
  else if(item.id==="ai"){ beep("tap"); openAiPick(); }
}

/* ---------- the day's pick: the word card, opened in the room ---------- */
function usePick(){
  var pick=activePick();
  if(P.sub || !pick || !P.save || P.save.travel || P.outing || P.save.stage==="egg"){ beep("err"); return; }
  /* a date flag and an old book or film pick from before the update draw and do nothing: no program is opened */
  if(pick.kind!=="word") return;
  P.sub="word"; P.wordWord=pick.word||""; P.wordMeaning=null; P.wordBusy=false;
  finishPick(); beep("tap"); renderKeys(); render();
}
function fitText(text,max){
  var s=String(text==null?"":text).replace(/\s+/g," ").trim(), cp=Array.from(s);
  return cp.length>max ? cp.slice(0,max).join("")+"…" : s;
}
function lookupWord(){
  if(!P.wordWord || P.wordBusy) return;
  if(P.wordMeaning!=null) return;
  P.wordBusy=true; render();
  var done=function(text){
    P.wordBusy=false; P.wordMeaning=text; render();
  };
  if(!LP.dict || typeof LP.dict.lookup!=="function"){ done(tr("pet.word.none")); return; }
  LP.dict.lookup(P.wordWord).then(function(results){
    var text=results && results.length ? fitText(results[0].text,260) : "";
    done(text || tr("pet.word.none"));
  },function(){ done(tr("pet.word.none")); });
}

/* ---------- room ---------- */
function seasonOf(t){
  var m=localDate(t).getUTCMonth()+1;
  if(m>=3 && m<=5) return "spring";
  if(m>=6 && m<=8) return "summer";
  if(m>=9 && m<=11) return "autumn";
  return "winter";
}
/* The day's weather by season, seeded by the pet and the day; the debug hook may pin it for a picture.
   A real weather source can replace the seed here later (a system GPS/weather API), once there is one. */
function weatherNow(){
  if(P.weatherOverride) return P.weatherOverride;
  if(!P.save) return "sun";
  return Pet.weatherOf(P.save.born,dayKey(now()),seasonOf(now()));
}
/* Rain and wind have a voice, each its own chip preset. The sound is asked for with the weather of the exact frame
   that was drawn (P.lastScene), never a second reading of the clock, so what you hear is what the window shows,
   and only while the room (and so the window) is on screen: a sub-screen covers it. The
   sound stops on the same frame the weather changes, when it leaves, and while the page is hidden. */
function silenceWeather(){
  if(!P.ambName) return;
  P.ambName=null;
  if(LP.chip && typeof LP.chip.ambience==="function") LP.chip.ambience({name:null,level:0});
}
function syncWeatherSound(weather){
  if(!isOpen() || document.hidden){ silenceWeather(); return; }
  /* the drawn weather and its own preset: rain plays rain, wind plays wind, the rest are quiet */
  var name=weather==="rain" ? "rain" : weather==="wind" ? "wind" : null;
  if(name===P.ambName) return;
  P.ambName=name;
  if(LP.chip && typeof LP.chip.ambience==="function")
    LP.chip.ambience(name ? {name:name,level:0.16} : {name:null,level:0});
}
function markNames(save,pack){
  var m=save.marks||{}, out={};
  out.ant=(pack.marks.ant||["orb"])[m.ant|0] || "orb";
  out.eye=(pack.marks.eye||["round"])[m.eye|0] || "round";
  return out;
}
/* A missing frame must never empty the screen: the stage's idle frame stands in, and ?debug names it once. */
function missingFrame(stage,view,name){
  var key=String(stage)+"|"+String(view)+"|"+String(name);
  if(P.missing[key]) return;
  P.missing[key]=1;
  if(window.LOPDA_DEBUG && window.console) window.console.warn("pet: missing frame "+key);
}
function petFrame(pack,stage,marks,view,name){
  var g=Art.stagePose(pack,stage,marks,view,name);
  if(g && g.length && (!Art.frameInk || Art.frameInk(g)>0)) return g;
  missingFrame(stage,view,name);
  g=Art.stagePose(pack,stage,marks,view,view==="side"?"walk1":"idle");
  if(g && g.length && (!Art.frameInk || Art.frameInk(g)>0)) return g;
  return Art.stagePose(pack,stage,marks,"front","idle");
}
/* the egg over its ~8 visible seconds: whole, a small crack at 3 s, a big crack at 6 s, then the split */
function eggGrid(pack){
  var cracks=(pack && pack.eggCrack)||[], g=(pack && pack.egg) || null;
  if(P.eggMs>=EGG_CRACK2 && cracks[1]) g=cracks[1];
  else if(P.eggMs>=EGG_CRACK1 && cracks[0]) g=cracks[0];
  return g;
}
/* The short hatch: the top of the shell lifts away, then the baby stands in the bottom half. A pure picture made of
   the pack's own egg and baby grids, so a second species hatches without a single new frame name. */
function splitEgg(egg,frame){
  if(!egg || !egg.length) return egg;
  var n=egg.length, w=String(egg[0]).length, out=[], r, lift=frame?4:2, mid=Math.floor(n/2);
  for(r=0;r<n;r++) out.push(new Array(w+1).join("."));
  for(r=0;r<mid;r++){ var to=r-lift; if(to>=0 && to<n) out[to]=String(egg[r]); }
  for(r=mid;r<n;r++) out[r]=String(egg[r]);
  return out;
}
function hatchGrid(pack,elapsed){
  var phone=(pack && pack.eggCrack && pack.eggCrack[1]) || (pack && pack.egg);
  if(elapsed<250) return splitEgg(phone,0);
  if(elapsed>=750){
    var g=Art.stagePose(pack,"baby",markNames(P.save,pack),"front","happy");
    return g || phone;
  }
  return splitEgg(phone,1);
}
/* Moods are read from the two numbers the pet already has, plus the short anger timers. They never last: a pat or
   a meal lifts the low mood at once, and anger is only ever a second and a half. */
function moodFace(t){
  if(!P.save || P.save.stage==="egg") return null;
  if(!P.task && !(P.awakeLeft>0) && Pet.asleep(P.save,Pet.hourOf(t,tz()),localDate(t).getUTCMinutes())) return null;
  if(P.moodClearUntil>t) return null;
  if((+P.save.hunger||0)<=1) return "sad";
  if((+P.save.joy||0)<=1) return "sulk";
  return null;
}
function idleFace(){
  if(!P.idle) return null;
  if(P.idle.kind==="blink") return "blink";
  if(P.idle.kind==="sit") return "idle2";
  return "idle1";
}
function petGrid(save,pack,t,asleepNow){
  if(save.stage==="egg"){
    if(P.hatching) return hatchGrid(pack, t-P.hatching.start);
    return shift(eggGrid(pack), P.frame?1:0);
  }
  var marks=markNames(save,pack), a=P.action || "idle";
  var idle=idleFace(), mood=null;
  var face="idle1";
  if(a==="eat") face=P.frame?"eat2":"eat1";
  else if(a==="happy" || a==="burp") face="happy";
  else if(a==="sleep") face="sleep";
  else if(asleepNow) face=(P.halfWakeUntil>t ? "blink" : "sleep");
  else if(a==="wait") face="wait";
  else if(a==="blink") face="blink";
  else if(a==="angry" || a==="sulk") face=a;
  else if(a==="wash" || a==="woke") face=P.frame?"surprised":"happy";
  else {
    mood=(a==="idle") ? moodFace(t) : null;
    face=mood || (P.idle ? (idle||"idle1") : (P.frame?"idle2":"idle1"));
  }
  var look=(P.idle && (P.idle.kind==="lookL"||P.idle.kind==="lookR")) ? (P.idle.kind==="lookL"?-1:1) : 0;
  /* Baby and child have their own small bodies, but the same face vocabulary: moods, blinks and game poses all
     read there too (the owner sees these stages for the first ten days). */
  if(save.stage==="baby" || save.stage==="child"){
    var smallStage=petFrame(pack,save.stage,marks,"front",face);
    if(a==="shake") return shiftX(smallStage,P.frame?1:-1);
    return look ? shiftX(smallStage,look) : smallStage;
  }
  if(save.stage==="adult"){
    var opts={ant:marks.ant, eye:marks.eye, face:face};
    if(mood) opts.face=mood;
    if(face==="blink" && !mood) opts.face="blink";
    var g=pack.adult(save.form||"plain",opts);
    if(!g || !g.length || (Art.frameInk && !Art.frameInk(g))){
      missingFrame("adult",save.form||"plain",face);
      g=Art.stagePose(pack,"adult",marks,"front","idle");
    }
    if(a==="shake") return shiftX(g,P.frame?1:-1);
    if(face==="happy") return shift(g,-1);
    if(face==="sleep" || face==="wait" || mood) return look?shiftX(g,look):g;
    return look?shiftX(g,look):shift(g,P.frame?1:0);
  }
  var small=pack.frames({
    ant:marks.ant, eye:marks.eye, face:face
  });
  if(a==="shake") return shiftX(small,P.frame?1:-1);
  return look ? shiftX(small,look) : shift(small,0);
}
function overlayGrid(base,top,x,y){
  if(!base || !top) return base;
  var out=[], r, c, row, ch;
  for(r=0;r<base.length;r++) out.push(String(base[r]).split(""));
  for(r=0;r<top.length;r++){
    row=String(top[r]);
    if(!out[y+r]) out[y+r]=[];
    for(c=0;c<row.length;c++){
      ch=row.charAt(c);
      if(ch!==".") out[y+r][x+c]=ch;
    }
  }
  return out.map(function(a){ return a.join(""); });
}
/* turn a frame a quarter turn: the sleeping pet lies across the bed, the antenna/head to the left */
function rotateCCW(g){
  if(!g || !g.length) return g;
  var h=g.length, w=String(g[0]).length, out=[], r, c, row;
  for(r=0;r<w;r++){
    row="";
    for(c=0;c<h;c++) row+=String(g[c]).charAt(w-1-r);
    out.push(row);
  }
  return out;
}
/* 立冬's scarf is worn, not held: it is laid over the pet grid, so a pick's prop can sit beside it. */
function wearScarf(pet){
  var scarf=((packOf(P.save).props)||Art.PROPS||{}).scarf;
  if(!pet || !scarf) return pet;
  var w=Art.gridWidth ? Art.gridWidth(pet) : String(pet[0]||"").length;
  var x=Math.max(0,Math.floor((w-String(scarf[0]).length)/2));
  return overlayGrid(pet,scarf,x,Math.floor(pet.length*0.55));
}
/* the little flag: flagBlank with numberGrid laid in its paper; two digits may touch the border, the paper shows */
function flagWithNumber(n){
  var props=(packOf(P.save).props)||Art.PROPS||{};
  var base=props.flagBlank||props.flag;
  if(!base) return null;
  var num=Art.numberGrid ? Art.numberGrid(Math.max(0,Math.min(99,+n||0))) : null;
  if(!num) return base;
  var w=String(num[0]).length, x=1+Math.floor((10-w)/2);
  if(x<1) x=1;
  if(x+w>16) x=16-w;
  return overlayGrid(base,num,x,2);
}
function gridFromPx(px){
  var rows=[], r, c, line, out, map="kdmp";
  for(r=0;r<16;r++){
    line=String(px||""); out="";
    for(c=0;c<16;c++){
      var ch=line.charAt(r*16+c);
      out+=/[0-3]/.test(ch)?map.charAt(+ch):"p";
    }
    rows.push(out);
  }
  return rows;
}
/* The one place the pet builds the item-state context; the room already owns these values. */
function souvenirCtx(onShelf){
  var t=now(), h=hourNow(), lu=null;
  try{ if(L && L.fromSolar) lu=lunarToday(t); }catch(e){}
  return {
    now:t, hour:h, minute:localDate(t).getUTCMinutes(),
    night:h<6 || h>=19, weather:weatherNow(), season:seasonOf(t),
    lunar:lu, onShelf:!!onShelf
  };
}
function souvenirView(s,onShelf){
  if(!s) return null;
  var fallback={px:s.px, id:"still", layer:null, stage:null};
  if(!PS || !PS.stateOf) return fallback;
  try{ return PS.stateOf(s,souvenirCtx(onShelf)); }catch(e){ return fallback; }
}
/* kind -> prop; the date flag counts the days, the rest are single grids */
function pickProp(pick){
  var props=(packOf(P.save).props)||Art.PROPS||{};
  if(!pick || !pick.kind) return null;
  if(pick.kind==="date") return flagWithNumber(typeof pick.in==="number"?pick.in:0);
  if(pick.kind==="word") return props.card||null;
  if(pick.kind==="book") return props.books||null;
  if(pick.kind==="film") return props.film||null;
  return null;
}
/* whether today has a diary: a read-only note to the notes' index, asked once a day and guarded like the picks */
function diaryToday(){
  var key=dayKey(now());
  if(sawDiaryDay===key) return sawDiaryOn;
  sawDiaryDay=key; sawDiaryOn=false;
  try{
    if(LP.notes && typeof LP.notes.diaryDays==="function"){
      var d=localDate(now());
      var days=LP.notes.diaryDays(d.getUTCFullYear(),d.getUTCMonth()+1);
      sawDiaryOn=!!(days && days[d.getUTCDate()]);
    }
  }catch(e){ sawDiaryOn=false; }
  return sawDiaryOn;
}
/* What the room keeps of what you did elsewhere: counts and flags only, never a photo, a title or a note.
   The date flag hangs its bunting on the holiday itself, whether the pick is used or not. */
function sawOf(save){
  var saw=(save && save.saw) || {}, pick=save && save.today && save.today.pick;
  return {
    photos:sawCount(saw.photos,3),
    reads:sawCount(saw.reads,5),
    bunting:!!(pick && pick.kind==="date" && pick.in===0),
    diary:diaryToday()
  };
}
function roomScene(){
  var save=P.save, t=now(), pack=packOf(save), h=hourNow(), min=localDate(t).getUTCMinutes();
  var night=h<6 || h>=19;
  var asleepNow=!!(save && save.stage!=="egg" && Pet.asleep(save,h,min));
  if(P.task || P.awakeLeft>0) asleepNow=false;      /* woken for food, by a pat or by the light: it is up */
  var scene={
    pack:pack, night:night, season:seasonOf(t), weather:weatherNow(), phase:Math.floor(t/500),
    dayOfMonth:localDate(t).getUTCDate(),
    lightOff:!!(save && save.light===false && night),
    bowlFull:save ? save.hunger>=2 : true,
    mess:save ? save.mess : 0
  };
  if(save && save.shelf){
    var onShelf=findSouv(save.shelf);
    if(onShelf){
      var shelfView=souvenirView(onShelf,true);
      if(shelfView) scene.shelf=gridFromPx(shelfView.px);
      scene.shelfId=shelfView ? shelfView.id : "";
    }
  }
  if(!save) return scene;
  /* the room keeps a little of what you did elsewhere; an egg has not seen anything and a travelling pet
     leaves the room as it is, so neither draws the marks */
  if(save.stage!=="egg" && !save.travel) scene.saw=sawOf(save);
  if(save.travel){ scene.sign=true; return scene; }
  if(P.outing && P.outing.phase==="out") return scene;

  var stand=useSpotAt("rest","stand"), px=stand.x, py=stand.y, w=Pet.wants(save);
  scene.pet=petGrid(save,pack,t,asleepNow);
  if(save.stage==="baby"){ px+=2; }
  else if(save.stage==="child"){ px+=1; }
  else if(save.stage==="egg"){ py=71; }

  if(P.outing && P.outing.phase==="back"){
    px=16+(4-P.outing.left)*18;
    if(save.stage==="egg"){
      scene.pet=P.hatching ? hatchGrid(pack,t-P.hatching.start) : shift(eggGrid(pack), P.frame?1:0);
    } else if(save.stage==="baby" || save.stage==="child"){
      scene.pet=petFrame(pack,save.stage,markNames(save,pack),"front",P.frame?"walk1":"walk2");
    } else {
      scene.pet=shift(pack.frames({
        ant:markNames(save,pack).ant, eye:markNames(save,pack).eye,
        face:P.frame?"walk2":"walk1"
      }),0);
    }
    scene.prop=P.outing.souv && !souvIsEmpty(P.outing.souv) ? (P.outing.souv.grid || gridFromPx(P.outing.souv.px)) : null;
    if(scene.prop) scene.propFollow=true;
    px=Math.max(0,px);
  } else {
    var pick=activePick();
    if(pick){
      scene.prop=pickProp(pick);
      /* a pick's small prop has a named slot beside the rug; it stands still while the pet walks */
      if(scene.prop){ scene.propSlot="pick"; scene.propPick=pick.kind; }
    }
    if(!P.task){
      /* a want points it at the bowl or the piles */
      if(!(P.awakeLeft>0)){
        var eatSpot=useSpotAt("feed","eat"), washSpot=useSpotAt("wash","wash");
        if(w==="food" || P.lookAt==="food"){ px=eatSpot.x; py=eatSpot.y; }
        else if(w==="wash" || P.lookAt==="wash"){ px=washSpot.x; py=washSpot.y; }
      }
    }
  }
  /* The bed <-> floor move: one reusable path, sampled on the room tick; the walking legs use the side frames.
     An upright phase (the grumble, eating) keeps its own face at the current spot.
     The side frames face right; walking left mirrors them (heading to bed used to moonwalk). */
  if(P.task){
    px=Math.round(P.task.pos ? P.task.pos.x : px);
    py=Math.round(P.task.pos ? P.task.pos.y : py);
    if(P.task.phase==="walkBowl" || P.task.phase==="walkRug" || P.task.phase==="walkBed"){
      var left=!!(P.task.from && P.task.to && P.task.to.x < P.task.from.x);
      scene.pet=walkFrame(pack,save,left);
      scene.dir=left?"left":"right";
    } else scene.pet=petGrid(save,pack,t,false);
  }
  /* Night: it lies across its bed, head to the left, with Zz above the bed. */
  if(asleepNow && save.stage!=="egg" && !P.task){
    scene.pet=rotateCCW(scene.pet);
    var bedSpot=useSpotAt("sleep","sleep"); px=bedSpot.x; py=bedSpot.y;
    scene.zz=true; scene.zzSlot="zz";
  }
  scene.petX=px; scene.petY=py;
  if(save.stage!=="egg") P.at={x:px,y:py};
  if(save.stage!=="egg" && isLidong(t)) scene.pet=wearScarf(scene.pet);
  if(P.heartUntil>t){ scene.prop=(pack.props||{}).heart; scene.propSlot=null; scene.propFollow=true; scene.propPick=null; }
  else if(P.puffUntil>t){ scene.prop=PUFF; scene.propSlot=null; scene.propX=px+24; scene.propY=py+4; scene.propPick=null; }
  else if(!scene.prop && isMidAutumn(t)){ scene.prop=(pack.props||{}).mooncake; scene.propSlot=null; scene.propFollow=true; }
  if(asleepNow && save.stage!=="egg") scene.zz=true;
  return scene;
}
/* the water sweeps across the floor where the piles are, from the first to the last, never over the bowl */
function drawSweep(){
  var room=(packOf(P.save)||{}).room||{}, spots=room.poops||[[50,107],[57,108],[64,107]];
  var x0=spots[0][0]-4, x1=spots[spots.length-1][0]+16;
  var done=Math.max(0,Math.min(SWEEP_MS,now()-(P.washStart||P.washUntil-SWEEP_MS)));
  var x=Math.round(x0+(x1-x0)*(done/SWEEP_MS)), y;
  for(y=90;y<118;y++){
    if(x>=0 && x<ROOM_W) buf[y*ROOM_W+x]=3;
    if(x+4>=0 && x+4<ROOM_W) buf[y*ROOM_W+x+4]=0;
  }
}
function renderRoom(){
  initCanvas();
  if(!ctx) return;
  var scene=roomScene();
  P.lastScene=scene;
  Art.drawRoom(buf,ROOM_W,ROOM_H,scene);
  drawExtraShelves();
  if(P.washUntil>now()) drawSweep();
  paintRoomBuffer();
}
/* The other two display spots on the room: an item on the windowsill and one on the bookshelf's first shelf.
   Both use petstate's current frame for that item, so a growing seed or a weather piece placed here lives too. */
function drawExtraShelves(){
  var save=P.save;
  if(!save || save.stage==="egg" || save.travel || (P.outing && P.outing.phase==="out")) return;
  var sill=slotGet(save,"sill"), low=slotGet(save,"low"), i, it, v;
  if(sill){
    it=findSouv(sill); v=it && souvenirView(it,true);
    if(v) Art.blit(buf,ROOM_W,ROOM_H,gridFromPx(v.px),14,30);
  }
  if(low){
    it=findSouv(low); v=it && souvenirView(it,true);
    if(v){
      /* a small wooden board under the item on the bookshelf side */
      for(i=0;i<20;i++){ if(117+i<ROOM_W){ buf[50*ROOM_W+117+i]=1; buf[51*ROOM_W+117+i]=0; } }
      Art.blit(buf,ROOM_W,ROOM_H,gridFromPx(v.px),118,34);
    }
  }
}
/* a play pack paints the same 162 x 120 buffer as the room; the pack's own poses come through Art.pose */
function renderGame(){
  initCanvas();
  if(!ctx || !P.game) return;
  var g=gameById(P.game.id), st=gameState();
  if(!g || !st) return;
  var pack=packOf(P.save), marks=P.save ? markNames(P.save,pack) : {};
  g.draw(st,buf,ROOM_W,ROOM_H,pack,function(view,name){
    return petFrame(pack,P.save ? P.save.stage : "adult",marks,view,name);
  });
  paintRoomBuffer();
}

/* ---------- icons ---------- */
/* A normal icon is dark, an unavailable one mid (lighter but still a whole, readable glyph), a lit one
   (a need flashing, or 呼唤 when it wants something) ink. Selected is the frame, not a tone.
   `petsim.actionReady` owns which action a state answers. */
function iconTone(i,usable){
  var name=ICON_NAMES[i];
  if(!usable) return 2;
  if(P.flash && P.flash.i===i) return P.flash.left%2===0 ? 0 : 2;
  if(name==="call") return wantsOf()?0:1;
  return 1;
}
function iconUsable(name){
  return Pet.actionReady(P.save,name,{asleep:inBedSleep(),outing:!!P.outing});
}
function buildIcons(){
  var wrap=$("pet-icons");
  if(!wrap) return;
  wrap.textContent=""; iconCvs={};
  ICON_NAMES.forEach(function(name,i){
    var b=el("button","pet-ikey"); b.type="button";
    b.setAttribute("aria-label",tr("pet.icon."+name));
    b.setAttribute("aria-pressed","false");
    var cv=el("canvas","pet-icv"); cv.width=8; cv.height=8; cv.setAttribute("aria-hidden","true");
    iconCvs[name]=cv; b.appendChild(cv);
    b.onclick=function(){
      if(P.sub) return;                     /* a sub-screen owns A/B; an icon must not act behind it */
      if(isEgg()){ beep("err"); return; }   /* an egg has nothing to choose yet */
      P.sel=i; beep("move"); renderKeys();
      if(!iconUsable(name)){ beep("err"); return; }   /* asleep: only the light answers */
      if(P.save && P.save.travel){ bringBack(); return; }
      if(P.outing) return;
      useSelected();
    };
    wrap.appendChild(b);
  });
  iconBuilt=true;
}
function renderIcons(){
  var wrap=$("pet-icons"); if(!wrap) return;
  if(inBedSleep()) P.flash=null;                /* a leftover flash never survives a nap */
  /* An egg has no icon row at all: no buttons. The naming panel owns the screen too. */
  if(isEgg() || P.sub==="name"){ wrap.hidden=true; wrap.textContent=""; iconBuilt=false; iconCvs={}; return; }
  wrap.hidden=false;
  if(!iconBuilt) buildIcons();
  var pack=packOf(P.save), icons=(pack&&pack.icons)||{};
  var kids=wrap.children;
  ICON_NAMES.forEach(function(name,i){
    var cv=iconCvs[name]; if(!cv) return;
    var usable=iconUsable(name);
    paintGrid(cv,icons[name]||[],iconTone(i,usable),3);
    var b=kids[i]; if(!b) return;
    b.setAttribute("aria-disabled",usable?"false":"true");
    if(i===P.sel) b.classList.add("on"); else b.classList.remove("on");
    b.setAttribute("aria-pressed",i===P.sel?"true":"false");
  });
}

/* ---------- sub-screen panels ---------- */
function boxes(n){
  var wrap=el("span","pet-boxes");
  for(var i=0;i<5;i++){ var b=el("i",i<n?"pet-box on":"pet-box"); wrap.appendChild(b); }
  return wrap;
}
function panelKey(){
  /* a panel with a field is rebuilt only for its own reasons: a new field under the finger closes the keyboard */
  if(P.sub==="name") return ["name",P.naming&&P.naming.confirm?1:0,I18N.lang].join("|");
  if(P.sub==="say") return ["say",P.sayMsg,aiAvailable()?LP.ai.word?LP.ai.word("pet"):1:0,I18N.lang].join("|");
  var s=P.save||{}, st=gameState();
  var shelvesKey=s.shelves?String(s.shelves.sill||"")+"/"+String(s.shelves.low||""):"";
  return [P.sub,P.foodSel,P.boxPage,P.menuSel,P.confirmStage,I18N.lang,P.souv.length,P.boxSel,P.boxItem||"",activePick()?activePick().kind:"",
    P.go?P.go.name:"",
    P.naming?(P.naming.confirm?1:0):-1,
    P.gameSel,P.game?P.game.id:"",st?st.score:-1,st&&st.done?1:0,P.game&&P.game.applied?1:0,P.game&&P.game.started?1:0,P.game&&P.game.newBest?1:0,
    P.wordWord,P.wordMeaning,P.wordBusy,
    P.boxSlot,P.shelfMsg,P.boxBack,P.bookSel,P.bookId||"",P.sayMsg,
    s.shelf||"",shelvesKey,s.taught?s.taught.length:0,s.notes?s.notes.length:0,s.likes?s.likes.known?1:0:0,
    P.foodCacheKey,LP.ai && LP.ai.word ? LP.ai.word("pet") : "",
    s.stage,s.name,s.hunger,s.joy,s.opened,s.born,s.close,s.travel,s.light].join("|");
}
var MENU_ICON_GRIDS={
  book:["................",".kkkkkkkkkkkk...",".kppppppppppk...",".kpkkkkkkkppk...",".kppppppppppk...",".kpkkkkkkpppk...",".kppppppppppk...",".kpkkkkkkkppk...",".kppppppppppk...",".kpkkkkpppppk...",".kppppppppppk...","..kkkkkkkkkkkk..","................","................","................","................"],
  look:["................","......kk........","....kkkkkkkk....","..kkmmmmmmmmkk..","..kmmmmmmmmmmk..",".kmkmmmmmmkmk...",".kmmmmmmmmmmmmk.",".kmmmmkmmkmmmmk.","..kmmmmmmmmmmk..","..kmmmmmmmmmmk..","...kkkkkkkkkk...","................","................","................","................","................"],
  box:["................","....kkkkkkkk....","...kppppppppk...","..kkddddddddkk..",".kkkkkkkkkkkkkk.",".kmmmmmddmmmmmk.",".kmmmmmddmmmmmk.",".kddddddddddddk.",".kmmmmmddmmmmmk.",".kmmmmmddmmmmmk.","..kkkkkkkkkkkk..","................","................","................","................","................"],
  ai:["................","......kkkk......","....kk....kk....","...k........k...","......kkkk......",".....k....k.....","................",".......kk.......",".......kk.......","................","..kkkkkkkkkkkk..","..kppppppppppk..","..kpkpkppppkpk..","..kppppppppppk..","..kkkkkkkkkkkk..","................"],
  say:["................","..kkkkkkkkkkkk..",".kppppppppppppk.",".kpkkkkkkkkpppk.",".kppppppppppppk.",".kpkkkkkkpppppk.",".kppppppppppppk.","..kkkkkkkkkkkk..","....kpkkkk......",".....k..........","................","................","................","................","................","................"]
};
function smallIconCanvas(grid,cls){
  var cv=el("canvas",cls||"pet-mcv"); cv.width=16; cv.height=16; cv.setAttribute("aria-hidden","true");
  paintGrid(cv,grid,undefined,3);
  return cv;
}
function buildMenu(panel){
  var items=menuItems();
  /* the shortest screen has room for five rows of 44 px and nothing else */
  var h=panel.clientHeight;
  panel.className="pet-panel pet-menupanel"+(h && h<290 ? " tight" : "");
  if(!h || h>=262 || items.length<5) panel.appendChild(el("p","pet-ptitle",tr("pet.menu.title")));
  items.forEach(function(it,i){
    var b=el("button","pet-menu"+(i===P.menuSel?" on":"")+(it.enabled?"":" dim"));
    b.type="button";
    b.setAttribute("data-sub",it.id);
    b.setAttribute("aria-disabled",it.enabled?"false":"true");
    b.appendChild(smallIconCanvas(MENU_ICON_GRIDS[it.id]||MENU_ICON_GRIDS.box));
    b.appendChild(el("span","pet-mlabel",it.label || tr("pet.menu."+it.id)));
    if(it.value) b.appendChild(el("span","pet-mvalue",it.value));
    if(it.id==="book" && unreadBookCount()>0) b.appendChild(el("i","pet-dot"));
    b.onclick=function(){ if(!it.enabled) return; P.menuSel=i; chooseMenuItem(i); };
    panel.appendChild(b);
  });
}
function buildFood(panel){
  panel.className="pet-panel pet-foodpanel";
  panel.appendChild(el("p","pet-ptitle",tr("pet.food.title")));
  var items=foodItems();
  P.foodSel=Math.max(0,Math.min(items.length-1,P.foodSel));
  items.forEach(function(it,i){
    var b=el("button","pet-choice pet-foodrow"+(P.foodSel===i?" on":""));
    b.type="button";
    b.setAttribute("data-dish",it.id);
    var fav=P.save && P.save.likes && P.save.likes.known && P.save.likes.fav===it.id;
    b.appendChild(smallIconCanvas((Kit && Kit.FOOD_ICONS && Kit.FOOD_ICONS[it.icon])||MENU_ICON_GRIDS.box,"pet-foodcv"));
    b.appendChild(el("span","pet-flabel",tr(it.nameKey)));
    if(fav) b.appendChild(el("i","pet-dot"));
    b.onclick=function(){ P.foodSel=i; pickFood(i); };
    panel.appendChild(b);
  });
  panel.appendChild(el("p","pet-phint",tr("pet.food.hint")));
}
function buildGames(panel){
  panel.appendChild(el("p","pet-ptitle",tr("pet.game.title")));
  var list=(Play && Play.GAMES)||[];
  list.forEach(function(g,i){
    var b=el("button","pet-menu"+(i===P.gameSel?" on":""));
    b.type="button";
    b.appendChild(el("span","",tr(g.labelKey)));
    b.onclick=function(){ P.gameSel=i; startGame(g.id); };
    panel.appendChild(b);
  });
  panel.appendChild(el("p","pet-phint",tr("pet.game.hint")));
}
/* The start card and the result are HTML cards over the canvas, so their words are the strings' own pixel
   font; the pet's face and the score are painted into small canvases with the same four tones as the room. */
function gameFace(){
  var pack=packOf(P.save), st=gameState();
  var marks=P.save ? markNames(P.save,pack) : {};
  return petFrame(pack,P.save ? P.save.stage : "adult",marks,"front",st&&st.joy>=2?"happy":"idle1");
}
function paintScore(cv,n){
  var num=Art.numberGrid ? Art.numberGrid(n) : null;
  if(!num || !num.length) return;
  paintGrid(cv,num,undefined,3);
  var gw=String(num[0]).length;
  cv.style.width=(gw*6)+"px";
  cv.style.height=(num.length*6)+"px";
}
function buildGameStart(panel){
  panel.className="pet-panel pet-gcard";
  panel.onclick=function(){ startRound(); };
  var g=P.game ? gameById(P.game.id) : null, box=el("div","pet-gbox");
  box.appendChild(el("p","pet-gname",g?tr(g.labelKey):tr("pet.game.title")));
  box.appendChild(el("p","pet-ghow",tr("pet.game.how."+(P.game?P.game.id:"run"))));
  box.appendChild(el("p","pet-gbest",tr("pet.game.best",{n:bestScore(P.game?P.game.id:"")})));
  panel.appendChild(box);
}
function buildGameOver(panel){
  var st=gameState(), g=P.game ? gameById(P.game.id) : null;
  if(!st) return;
  panel.className="pet-panel pet-gcard";
  panel.onclick=function(){ exitGame(); };            /* any tap, any key: back to the room */
  var box=el("div","pet-gbox");
  box.appendChild(el("p","pet-gname",g?tr(g.labelKey):tr("pet.game.title")));
  var face=el("canvas","pet-gface");
  face.setAttribute("aria-hidden","true");
  paintGrid(face,gameFace(),undefined,3);
  box.appendChild(face);
  box.appendChild(el("p","pet-gscorelabel",tr("pet.game.scorelabel")));
  var score=el("canvas","pet-gscore");
  score.setAttribute("aria-label",tr("pet.game.score",{n:st.score}));
  paintScore(score,st.score);
  box.appendChild(score);
  box.appendChild(el("p","pet-gbest",tr("pet.game.best",{n:bestScore(P.game?P.game.id:"")})));
  if(P.game && P.game.newBest) box.appendChild(el("p","pet-gbest",tr("pet.game.newbest")));
  box.appendChild(el("p","pet-gcomment",tr(st.joy>=2?"pet.game.result.fun":st.joy>=1?"pet.game.result.ok":"pet.game.result.again")));
  box.appendChild(el("p","pet-ganykey",tr("pet.game.anykey")));
  panel.appendChild(box);
}
function buildLook(panel){
  var s=P.save||{}, age=Math.max(0,Math.floor((now()-(+s.born||now()))/DAY));
  panel.className="pet-panel pet-look";
  var pack=packOf(s), marks=markNames(s,pack);
  var head=el("div","pet-lookhead");
  var pcv=el("canvas","pet-lookface"); pcv.width=32; pcv.height=32; pcv.setAttribute("aria-hidden","true");
  paintGrid(pcv,petFrame(pack,s.stage||"baby",marks,"front","idle1"),undefined,3);
  head.appendChild(pcv);
  var ht=el("div","pet-lookhtext");
  ht.appendChild(el("p","pet-pname",s.name || defaultPetName()));
  var trait=(s.trait && tr("pet.look.trait."+s.trait)!=="pet.look.trait."+s.trait) ? tr("pet.look.trait."+s.trait) : tr("pet.look.trait.curious");
  ht.appendChild(el("p","pet-looksub",tr("pet.look.trait")+" · "+trait));
  head.appendChild(ht);
  panel.appendChild(head);
  function row(label,value,isNode){
    var a=el("p","pet-prow"); a.appendChild(el("span","",label));
    if(isNode) a.appendChild(value); else a.appendChild(el("b","",value));
    panel.appendChild(a); return a;
  }
  row(tr("pet.look.age"),tr("pet.look.agedays",{n:age}));
  var favTxt=(s.likes && s.likes.known && s.likes.fav) ? tr(dishNameKey(s.likes.fav)) : tr("pet.look.favUnknown");
  row(tr("pet.look.fav"),favTxt);
  row(tr("pet.look.hunger"),boxes(+s.hunger||0),true);
  row(tr("pet.look.joy"),boxes(+s.joy||0),true);
  var lastT=(s.taught && s.taught.length) ? s.taught[s.taught.length-1].text : "";
  var mem=el("p","pet-lookmem",tr("pet.look.mem")+"："+(lastT ? fitText(lastT,20) : tr("pet.look.memEmpty")));
  panel.appendChild(mem);
  panel.appendChild(el("p","pet-phint",tr("pet.look.hint")));
  var c=el("div","pet-confirm"); c.id="pet-confirm"; panel.appendChild(c);
}
function buildWord(panel){
  panel.appendChild(el("p","pet-ptitle",tr("pet.word.title")));
  panel.appendChild(el("p","pet-wordbig",P.wordWord||""));
  if(P.wordBusy) panel.appendChild(el("p","pet-pinfo",tr("pet.word.loading")));
  else if(P.wordMeaning!=null) panel.appendChild(el("p","pet-meaning",P.wordMeaning));
  panel.appendChild(el("p","pet-phint",tr(P.wordMeaning!=null?"pet.word.back":"pet.word.hint")));
}
/* the long press's one question, with its own two buttons: B (or 不去) stays, A (or 去) goes */
function buildGo(panel){
  var target=P.go;
  panel.appendChild(el("p","pet-ptitle",tr("pet.go.ask",{v:target?tr(target.name):""})));
  var row=el("div","pet-askrow");
  var yes=el("button","btn",tr("pet.go.yes")); yes.type="button"; yes.id="pet-go-yes"; yes.onclick=function(){ goNow(); };
  var no=el("button","btn ghost",tr("pet.go.no")); no.type="button"; no.id="pet-go-no"; no.onclick=function(){ closeGo(); };
  row.appendChild(yes); row.appendChild(no); panel.appendChild(row);
}
function buildBox(panel){
  if(!P.souv.length){ panel.appendChild(el("p","pet-ptitle",tr("pet.box.title"))); panel.appendChild(el("p","pet-pempty",tr("pet.box.empty"))); return; }
  if(P.boxItem){
    var one=findSouv(P.boxItem);
    if(!one){ P.boxItem=null; }
    else {
      panel.className="pet-panel pet-boxcard";
      panel.textContent="";
      var card=el("div","pet-souv");
      var cv=el("canvas","pet-souvcv"); cv.width=16; cv.height=16; cv.setAttribute("aria-hidden","true");
      var oneView=souvenirView(one,isOnShelfAny(one.id));
      paintSouvenir(cv,oneView ? oneView.px : one.px);
      /* the date goes under the picture and 摆着 beside the name: the fullest card (a note, a state, on show) is one
         line from the edge of the smallest LCD */
      var side=el("div","pet-souvside");
      side.appendChild(cv);
      side.appendChild(el("p","pet-souvdate",LP.fmt(one.at)));
      card.appendChild(side);
      var body=el("div","pet-souvtext"), title=el("p","pet-souvtitle");
      title.appendChild(el("b","pet-souvname",souvText(one,"name")));
      if(isOnShelfAny(one.id)) title.appendChild(el("span","pet-souvtag",tr("pet.shelf.on")));
      body.appendChild(title);
      body.appendChild(el("p","pet-souvline",souvText(one,"line")));
      var from=souvFrom(one);
      if(from) body.appendChild(el("p","pet-souvfrom",from));
      if(one.state) body.appendChild(el("p","pet-souvstate",tr(stateHasGrow(one.state)?"pet.souv.grows":"pet.souv.changes")));
      card.appendChild(body);
      panel.appendChild(card);
      var noteTxt=souvText(one,"note");
      if(noteTxt){
        var np=el("p","pet-souvnote",noteTxt); panel.appendChild(np);
      }
      var slotRow=el("div","pet-slotrow");
      SLOTS.forEach(function(sl){
        var b=el("button","pet-slotbtn"+(P.boxSlot===sl?" on":"")+(slotGet(P.save,sl)?" filled":""),tr("pet.slot."+sl));
        b.type="button"; b.setAttribute("data-slot",sl);
        b.setAttribute("aria-pressed",P.boxSlot===sl?"true":"false");
        b.onclick=function(){ P.boxSlot=sl; P.shelfMsg=""; P.panelKey=""; renderKeys(); render(); };
        slotRow.appendChild(b);
      });
      var cb=el("button","pet-slotbtn pet-slotcard",tr("pet.shelf.card"));
      cb.type="button"; cb.id="pet-card-btn"; cb.setAttribute("data-act","card");
      cb.onclick=function(e){ if(e && e.stopPropagation) e.stopPropagation(); exportSouvCard(); };
      slotRow.appendChild(cb);
      panel.appendChild(slotRow);
      panel.appendChild(el("p","pet-phint",P.shelfMsg || tr("pet.shelf.tip")));
      return;
    }
  }
  panel.appendChild(el("p","pet-ptitle",tr("pet.box.title")));
  var pages=boxPages();
  if(!pages.length){ panel.appendChild(el("p","pet-pempty",tr("pet.box.empty"))); return; }
  P.boxPage=Math.max(0,Math.min(pages.length-1,P.boxPage));
  var pg=pages[P.boxPage];
  P.boxSel=Math.max(0,Math.min(pg.items.length-1,P.boxSel));
  var grid=el("div","pet-souv-grid");
  pg.items.forEach(function(s,i){
    var b=el("button","pet-tile"+(i===P.boxSel?" on":""));
    b.type="button";
    b.setAttribute("aria-label",souvText(s,"name")+" · "+LP.fmt(s.at));
    var cv=el("canvas",""); cv.width=16; cv.height=16; cv.setAttribute("aria-hidden","true");
    var tileView=souvenirView(s,isOnShelfAny(s.id));
    paintSouvenir(cv,tileView ? tileView.px : s.px);
    b.appendChild(cv);
    if(s.state) b.appendChild(el("span","pet-tile-mark"));
    b.onclick=function(){ P.boxSel=i; openBoxItem(); };
    grid.appendChild(b);
  });
  panel.appendChild(grid);
  var foot=el("p","pet-souvfoot");
  foot.appendChild(el("span","",tr("pet.box.month",{y:pg.key.slice(0,4),m:+pg.key.slice(5,7)})));
  foot.appendChild(el("span","",tr("pet.box.page",{i:P.boxPage+1,n:pages.length})));
  panel.appendChild(foot);
}
function buildBook(panel){
  panel.className="pet-panel pet-bookpanel";
  panel.appendChild(el("p","pet-ptitle",tr("pet.book.title")));
  var list=bookDisplay();
  if(!list.length){
    panel.appendChild(el("p","pet-pempty",tr("pet.book.empty")));
    panel.appendChild(el("p","pet-phint",tr("pet.book.hint")));
    return;
  }
  if(P.bookId){
    var n=findBookNote(P.bookId);
    if(!n){ P.bookId=null; }
    else {
      var head=el("p","pet-bookmeta",(n.day?n.day.slice(5).replace("-","/"):"")+" · "+tr("pet.note.kind."+n.kind));
      panel.appendChild(head);
      panel.appendChild(el("p","pet-bookfull",n.text));
      if(n.itemId && findSouv(n.itemId)){
        var rb=el("button","btn pet-bookitembtn",tr("pet.book.item"));
        rb.type="button"; rb.id="pet-book-item"; rb.onclick=function(){ openLinkedFromNote(); };
        panel.appendChild(rb);
      }
      return;
    }
  }
  P.bookSel=Math.max(0,Math.min(list.length-1,P.bookSel));
  var start=Math.max(0,Math.min(P.bookSel-1,list.length-4));
  if(start<0) start=0;
  var box=el("div","pet-booklist");
  for(var i=start;i<Math.min(list.length,start+4);i++){
    (function(e,idx){
      var r=el("button","pet-bookrow"+(idx===P.bookSel?" on":""));
      r.type="button"; r.setAttribute("data-note",e.id);
      r.appendChild(el("span","pet-bookdate",e.day ? e.day.slice(5).replace("-","/") : ""));
      r.appendChild(el("span","pet-booktxt",fitText(e.text,20)));
      r.onclick=function(){ P.bookSel=idx; openBookItem(); };
      box.appendChild(r);
    })(list[i],i);
  }
  panel.appendChild(box);
  panel.appendChild(el("p","pet-phint",tr("pet.book.hint")));
}
function buildSay(panel){
  panel.className="pet-panel pet-saypanel";
  panel.appendChild(el("p","pet-ptitle",tr("pet.say.title")));
  var inp=el("input","pet-nameinput pet-sayinput");
  inp.id="pet-say-input"; inp.type="text"; inp.maxLength=40;
  inp.setAttribute("autocomplete","off"); inp.setAttribute("enterkeyhint","done");
  inp.setAttribute("placeholder",tr("pet.say.ph"));
  inp.setAttribute("aria-label",tr("pet.say.title"));
  inp.value=P.sayValue||"";
  inp.addEventListener("input",function(){ P.sayValue=inp.value; });
  inp.addEventListener("keydown",function(e){
    if(e.isComposing || e.keyCode===229) return;       /* Enter that only confirms the pinyin is not the end */
    if(e.key==="Enter"){ e.preventDefault(); e.stopPropagation(); saveTaughtFromInput(); }
  });
  panel.appendChild(inp);
  var b=el("button","btn pet-saybtn",tr("pet.say.save"));
  b.type="button"; b.id="pet-say-save"; b.onclick=function(){ saveTaughtFromInput(); };
  panel.appendChild(b);
  /* these words leave the phone with the day's request: whether, and to whom, is said here, where they are typed */
  var to=el("button","pet-saynote",aiAvailable() ? tr("pet.say.aiOn",{line:LP.ai.line ? LP.ai.line("pet").name : "AI"}) : tr("pet.say.aiOff"));
  to.type="button"; to.id="pet-say-ai"; to.onclick=function(){ beep("tap"); openAiPick(); };
  panel.appendChild(to);
  panel.appendChild(el("p","pet-phint",P.sayMsg || tr("pet.say.hint")));
}
/* Export one souvenir and its note as a four-tone keepsake card PNG through the runtime's download sheet.
   Pixel art is drawn with exact integer fillRects in the four tones (never drawImage after putImageData). */
function paintToneRect(cv,x,y,w,h,hex){
  var c=cv.getContext("2d");
  c.fillStyle=hex; c.fillRect(x,y,w,h);
}
function paintPixelGrid(cv,gridOrPx,x,y,scale,isPx){
  var tones=["#1f2a14","#4a5a32","#7d8a58","#a3ad7e"], map={"k":0,"d":1,"m":2,"p":3,".":3}, r, c, t, line;
  var h=isPx ? 16 : gridOrPx.length, w=isPx ? 16 : String(gridOrPx[0]||"").length;     /* the pet is 32 x 32 */
  for(r=0;r<h;r++){
    line=isPx ? String(gridOrPx).substr(r*16,16) : String(gridOrPx[r]||"");
    for(c=0;c<w;c++){
      var ch=line.charAt(c);
      t=isPx ? (+ch>=0 && +ch<=3 ? +ch : 3) : (map[ch]!==undefined ? map[ch] : 3);
      paintToneRect(cv,x+c*scale,y+r*scale,scale,scale,tones[t]);
    }
  }
}
function exportSouvCard(){
  var s=findSouv(P.boxItem);
  if(!s || P.cardBusy) return;
  P.cardBusy=true;
  P.shelfMsg=tr("pet.shelf.cardBusy"); P.panelKey=""; render();
  try{
    var cv=document.createElement("canvas");
    cv.width=360; cv.height=520;
    paintToneRect(cv,0,0,360,520,"#a3ad7e");
    paintToneRect(cv,10,10,340,500,"#1f2a14");
    paintToneRect(cv,14,14,332,492,"#a3ad7e");
    paintToneRect(cv,20,20,320,480,"#4a5a32");
    paintToneRect(cv,22,22,316,476,"#a3ad7e");
    var view=souvenirView(s,isOnShelfAny(s.id));
    paintPixelGrid(cv,view?view.px:s.px,100,44,10,true);
    paintToneRect(cv,96,40,168,3,"#1f2a14"); paintToneRect(cv,96,205,168,3,"#1f2a14");
    paintToneRect(cv,96,43,3,162,"#1f2a14"); paintToneRect(cv,261,43,3,162,"#1f2a14");
    var c2=cv.getContext("2d");
    c2.textAlign="center"; c2.fillStyle="#1f2a14";
    var width=function(t){ return c2.measureText(t).width; }, i, size=25, nm=souvText(s,"name");
    do c2.font='600 '+size+'px "DotGothic16", sans-serif'; while(width(nm)>300 && --size>=18);
    c2.fillText(Pet.wrapText(width,nm,300,1)[0]||"",180,250);
    c2.font='17px "DotGothic16", sans-serif';
    var lns=Pet.wrapText(width,souvText(s,"line"),296,3);
    for(i=0;i<lns.length;i++) c2.fillText(lns[i],180,280+i*23);
    var note=souvText(s,"note"), pack=packOf(P.save), marks=P.save?markNames(P.save,pack):{ant:0,eye:0};
    if(note){
      paintPixelGrid(cv,petFrame(pack,P.save?P.save.stage:"adult",marks,"front","idle1"),32,356,2,false);
      c2.textAlign="left"; c2.font='15px "DotGothic16", sans-serif'; c2.fillStyle="#4a5a32";
      var nl=Pet.wrapText(width,note,222,5);
      for(i=0;i<nl.length;i++) c2.fillText(nl[i],110,364+i*20);
    }
    c2.textAlign="center"; c2.fillStyle="#4a5a32"; c2.font='15px "DotGothic16", sans-serif';
    c2.fillText(souvDay(s),180,464);
    var from=souvFrom(s);
    if(from) c2.fillText(fitText(from,22),180,488);
    var done=function(){
      P.cardBusy=false; P.shelfMsg=tr("pet.shelf.cardDone"); P.panelKey="";
      beep("ok"); render();
    }, fail=function(e){
      P.cardBusy=false;
      if(e && e.code==="declined"){ P.shelfMsg=""; }
      else { P.shelfMsg=LP.saveErr(e); beep("err"); }
      P.panelKey=""; render();
    };
    Promise.resolve(LP.saveCanvas(cv,"lopda-pet-card-"+souvDay(s)+".png")).then(done,fail);
  }catch(e){
    P.cardBusy=false; P.shelfMsg=LP.saveErr(e); P.panelKey=""; beep("err"); render();
  }
}
function buildName(panel){
  var confirming=!!(P.naming && P.naming.confirm);
  panel.appendChild(el("p","pet-ptitle",tr("pet.name.title")));
  if(!confirming){
    var inp=el("input","pet-nameinput");
    inp.id="pet-name"; inp.type="text"; inp.maxLength=24;
    inp.setAttribute("autocomplete","off"); inp.setAttribute("autocorrect","off");
    inp.setAttribute("autocapitalize","off"); inp.setAttribute("spellcheck","false");
    inp.setAttribute("enterkeyhint","done");
    inp.setAttribute("aria-label",tr("pet.name.title"));
    inp.value=P.naming ? P.naming.value : defaultPetName();
    inp.addEventListener("input",function(){
      var v=limitName(inp.value);
      if(v!==inp.value) inp.value=v;
      if(P.naming) P.naming.value=v;
    });
    inp.addEventListener("keydown",function(e){
      if(e.key!=="Enter") return;
      e.preventDefault(); e.stopPropagation();
      nameNext();
    });
    panel.appendChild(inp);
    panel.appendChild(el("p","pet-phint",tr("pet.name.hint")));
    var row=el("div","pet-name-actions");
    var ok=el("button","btn",tr("pet.name.ok"));
    ok.type="button"; ok.id="pet-name-ok"; ok.onclick=function(){ nameNext(); };
    row.appendChild(ok);
    panel.appendChild(row);
  } else {
    panel.appendChild(el("p","pet-pinfo",tr("pet.name.confirm",{name:nameFinal()})));
    panel.appendChild(el("p","pet-phint",tr("pet.name.hint")));
    var crow=el("div","pet-name-actions");
    var yes=el("button","btn",tr("pet.name.yes"));
    yes.type="button"; yes.id="pet-name-yes"; yes.onclick=function(){ finishNaming(); };
    var edit=el("button","btn ghost",tr("pet.name.edit"));
    edit.type="button"; edit.id="pet-name-edit"; edit.onclick=function(){ nameEdit(); };
    crow.appendChild(yes); crow.appendChild(edit);
    panel.appendChild(crow);
  }
}
function layoutPanel(panel){
  var stage=$("pet-stage"), room=stage && stage.querySelector(".pet-room");
  if(!stage || !room) return;
  room.classList.add("has-panel");
  var extra=Math.max(0,Math.min(112,Math.floor((stage.clientHeight - ROOM_CSS_H)/2)));
  var wantTop=extra ? (-extra)+"px" : "";
  if(panel.style.top!==wantTop){ panel.style.top=wantTop; panel.style.bottom=wantTop; }
}
function unlayoutPanel(){
  var stage=$("pet-stage"), room=stage && stage.querySelector(".pet-room");
  var panel=$("pet-panel");
  if(room) room.classList.remove("has-panel");
  if(panel && panel.style.top){ panel.style.top=""; panel.style.bottom=""; }
}
function renderPanel(){
  var panel=$("pet-panel");
  if(!panel) return;
  if(!P.sub){ panel.hidden=true; P.panelKey=""; unlayoutPanel(); return; }
  var startCard=P.sub==="game" && P.game && !P.game.started;
  if(P.sub==="game" && !startCard && !gameDone()){ panel.hidden=true; P.panelKey=""; unlayoutPanel(); return; }
  panel.hidden=false;
  layoutPanel(panel);
  var key=panelKey();
  if(key===P.panelKey) return;
  P.panelKey=key;
  panel.className="pet-panel";
  panel.onclick=null;
  panel.textContent="";
  if(P.sub==="food") buildFood(panel);
  else if(P.sub==="games") buildGames(panel);
  else if(P.sub==="game" && startCard) buildGameStart(panel);
  else if(P.sub==="game") buildGameOver(panel);
  else if(P.sub==="menu") buildMenu(panel);
  else if(P.sub==="look") buildLook(panel);
  else if(P.sub==="box") buildBox(panel);
  else if(P.sub==="book") buildBook(panel);
  else if(P.sub==="say") buildSay(panel);
  else if(P.sub==="name") buildName(panel);
  else if(P.sub==="word") buildWord(panel);
  else if(P.sub==="go") buildGo(panel);
  if(P.sub==="look" && P.confirmStage){
    LP.resetConfirm("pet-confirm","pet-confirm-btn",tr("pet.look.restart"),restartPet,undefined,function(armed){
      P.confirmStage=armed ? 2 : 1;
    });
    if(P.confirmStage===2){
      var arm=$("pet-confirm-btn");
      if(arm) arm.click();
    }
  }
}

/* ---------- the screen ---------- */
function render(){
  /* the A label follows the room: an outing that starts or ends on the clock changes it without a key press */
  if(P.inView && P.aLabel!==null && aKeyLabel()!==P.aLabel) renderKeys();
  if(P.sub==="game" && P.game) renderGame();
  else { renderRoom(); renderIcons(); }
  renderEggLine();
  renderPanel();
  fitRoom();                                   /* the egg line and the keys come and go: the room's height follows */
  var away=$("pet-away");
  if(away){
    /* the room is empty in two cases, and each says why: away on a trip (A calls it home) or out for the day's
       walk (nothing to do but wait; it walks back in on its own) */
    var trv=!!(P.save && P.save.travel), out=!trv && !!(P.outing && P.outing.phase==="out");
    away.hidden=!(trv || out) || !!P.sub;
    if(trv) away.textContent=tr("pet.away")+" · "+tr("pet.away.hint");
    else if(out) away.textContent=tr("pet.out")+" · "+tr("pet.out.hint");
  }
  if(P.sub==="game") silenceWeather();
  else if(!P.sub && P.lastScene) syncWeatherSound(P.lastScene.weather);
  else silenceWeather();
}
/* The main screen's A names what the selected icon will do; a sub-screen keeps its own A. */
function aKeyLabel(){
  if(P.sub==="food") return "pet.sk.pick";
  if(P.sub==="games") return "pet.sk.start";
  if(P.sub==="game"){
    if(gameDone()) return "pet.game.room";
    if(P.game && !P.game.started) return "pet.sk.start";
    return P.game && P.game.id==="run" ? "pet.game.jump" : "";
  }
  if(P.sub==="menu") return "pet.sk.open";
  if(P.sub==="look") return "pet.sk.hold";
  if(P.sub==="box"){
    if(!P.boxItem) return "pet.sk.open";
    var onIt=findSouv(P.boxItem);
    return onIt && slotGet(P.save,P.boxSlot||"wall")===onIt.id ? "pet.sk.take" : "pet.sk.put";
  }
  if(P.sub==="book"){
    if(!P.bookId) return "pet.book.open";
    var bn=bookLinkedNote();
    return bn && bn.itemId && findSouv(bn.itemId) ? "pet.book.item" : "";
  }
  if(P.sub==="say") return "pet.say.save";
  if(P.sub==="name") return P.naming && P.naming.confirm ? "pet.name.yes" : "pet.name.ok";
  if(P.sub==="word") return "pet.sk.lookup";
  if(P.sub==="go") return "pet.go.yes";
  if(!P.save || isEgg()) return "";
  if(P.save.travel) return "pet.act.call";
  if(P.outing) return "";                  /* out or walking back: no icon acts, so A promises nothing */
  switch(P.sel){
    case 0: return "pet.act.feed";
    case 1: return "pet.act.play";
    case 2: return "pet.act.wash";
    case 3: return P.save.light===false ? "pet.act.lighton" : "pet.act.lightoff";
    case 4: return "pet.act.call";
  }
  return "pet.sk.use";
}
function renderEggLine(){
  var line=$("pet-eggline");
  if(!line) return;
  var egg=isEgg();
  line.hidden=!egg;
  line.textContent=egg ? tr("pet.eggline") : "";
}
function renderKeys(){
  var wrap=$("pet-keys");
  if(!wrap) return;
  var label=aKeyLabel(), egg=isEgg();
  P.aLabel=label;
  /* While it is an egg the soft keys are hidden, not greyed: a calm screen with HOME as the only way out. The
     naming field needs the room for the phone's keyboard, so the keys only come back on the confirm question. */
  var hide=egg || (P.sub==="name" && !(P.naming && P.naming.confirm));
  if(hide){ wrap.hidden=true; wrap.textContent=""; return; }
  wrap.hidden=false;
  var inGame=P.sub==="game" && !gameDone();
  var blabel=tr(inGame?"pet.game.exit":"sk.back");
  if(P.sub==="box" && P.boxAsk) blabel=tr("pet.shelf.no");
  else if(P.sub==="name") blabel=tr("pet.name.edit");
  else if(P.sub==="go") blabel=tr("pet.go.no");
  var selKey=selectKey();
  LP.softkeys(wrap,{
    select:selKey ? {label:selKey.label, fn:pressSelect} : null,
    start:{label:egg ? "" : tr("pet.sk.menu"),disabled:!!P.sub || egg,fn:openMenu},
    b:{label:blabel,fn:back},
    a:{label:label?tr(label):"",disabled:egg,fn:function(){
      if(P.holdFired){ P.holdFired=false; clearHold(); return; }
      clearHold(); pressA();
    }}
  });
  var a=wrap.querySelector(".sk-a");
  if(a){
    a.addEventListener("pointerdown",startHold);
    ["pointerup","pointercancel","pointerleave"].forEach(function(t){ a.addEventListener(t,clearHold); });
  }
}
function startHold(){
  clearHold();
  if(P.sub && P.sub!=="look") return;
  P.hold=setTimeout(function(){
    P.hold=0;
    if(document.hidden){ return; }
    P.holdFired=true;
    if(P.sub==="look") openRestart();
    else if(!P.sub) patPet();
  },HOLD_MS);
}
function clearHold(){ if(P.hold){ clearTimeout(P.hold); P.hold=0; } }

function selectKey(){
  if(P.sub==="say") return {label:tr("pet.menu.ai"),fn:function(){ beep("tap"); openAiPick(); }};
  if(P.sub==="look" && P.save && (P.save.taught||[]).length) return {label:tr("pet.look.forget"),fn:forgetLastTaught};
  if(P.sub==="book" && P.bookId && (bookLinkedNote()||{}).kind==="taught") return {label:tr("pet.look.forget"),fn:forgetOpenNote};
  if(P.sub==="box" && P.boxItem) return {label:tr("pet.shelf.card"),fn:exportSouvCard};
  return null;
}
function pressSelect(){
  var k=selectKey();
  if(!k || P.cardBusy) return false;
  k.fn(); return true;
}

/* ---------- timers ---------- */
/* Idle variety: a blink, a look to one side, or a short sit, seeded from the pet so a session has its own rhythm.
   The room tick is 500 ms (2 fps), and every action is one or two frames, so nothing ever flickers. */
function idleAllowed(){
  return !!(P.save && P.save.stage!=="egg" && !P.sub && !P.action && !P.idle && !P.save.travel && !P.outing &&
    !P.task && !inBedSleep());
}
function idleRoll(t){
  if(!idleAllowed()) return;
  if(!P.idleRng) P.idleRng=Pet.rng(((+P.save.born||1)^0x6d2b79f5)>>>0);
  if(P.idleRng()>=0.22) return;
  var r=P.idleRng();
  var kind=r<0.45?"blink":r<0.7?"lookL":r<0.9?"lookR":"sit";
  P.idle={kind:kind, until:t+(kind==="blink"?500:1000)};
}
function startTimer(){
  stopTimer();
  P.anim=setInterval(tick,500);
}
function stopTimer(){ if(P.anim){ clearInterval(P.anim); P.anim=0; } }
function tick(){
  if(!isOpen() || document.hidden) return;
  maybeAskAi();
  if(P.sub==="game"){ render(); return; }      /* the play pack's own 20 fps tick is the only clock it needs */
  P.frame=1-P.frame;
  if(inBedSleep()) P.flash=null;               /* nothing flashes while it is asleep */
  if(P.flash){ P.flash.left--; if(P.flash.left<=0) P.flash=null; }
  var t=now();
  if(P.save && P.save.today && P.save.today.day!==dayKey(t)){
    if(P.outing) P.outing=null;              /* the previous day's outing does not spill into the new one */
    refreshTime();
  } else if(P.save && t-P.caughtAt>=CATCH_MS){
    /* time passes while you watch too: the same catch-up as coming back, once a minute, so hunger, joy and a
       mess arrive on screen when they are due and not only on the next visit (catchUp counts minutes exactly,
       so a minute's steps add up to the same numbers as one long absence) */
    refreshTime();
  }
  if(P.save && P.save.stage==="egg" && !P.sub && !P.save.travel){
    if(!P.hatching){
      P.eggMs+=500;
      if(P.eggMs>=EGG_MS) P.hatching={start:t};
    } else if(t-P.hatching.start>=HATCH_ANIM_MS){
      hatchNow(false);
    }
  }
  if(P.actionUntil && t>=P.actionUntil){ P.action=""; P.actionUntil=0; P.lookAt=""; }
  if(P.action) P.idle=null;
  if(P.idle && t>=P.idle.until) P.idle=null;
  idleRoll(t);
  /* 生命感的小扰动: after lying asleep on screen for a while it may half-open its eyes for a second without ever
     getting up, lighting the lamp, flashing or making a sound. Screen-visible ticks only. */
  if(inBedSleep() && !P.sub && !P.task){
    P.sleepTicks++;
    if(P.halfWakeUntil && t>=P.halfWakeUntil) P.halfWakeUntil=0;
    if(P.sleepTicks>50 && P.sleepTicks%43===0 && !P.halfWakeUntil){
      if(!P.idleRng) P.idleRng=Pet.rng(((+P.save.born||1)^0x6d2b79f5)>>>0);
      if(P.idleRng()<0.28) P.halfWakeUntil=t+1500;
    }
  } else { P.sleepTicks=0; P.halfWakeUntil=0; }
  if(P.heartUntil && t>=P.heartUntil) P.heartUntil=0;
  if(P.washUntil && t>=P.washUntil) P.washUntil=0;
  if(P.outing){ stepOuting(); }
  else checkOuting();
  if(P.task) taskBusy();
  if(!P.task && P.awakeLeft>0){
    if(!naturalAsleep()) P.awakeLeft=0;        /* morning came: it stays up */
    else if(--P.awakeLeft<=0) startChore("bed","walkBed");
  }
  /* Falling asleep walks to the bed; waking in bed walks back to the rug (never a teleport). */
  var sleepNow=inBedSleep();
  if(P.save && P.save.stage!=="egg"){
    if(P.wasAsleep===null) P.wasAsleep=sleepNow;
    else if(P.wasAsleep && !sleepNow && !P.task && !P.outing){
      P.at=useSpotAt("sleep","sleep");
      /* the morning comes: the lamp goes back on, so last night's switch-off is not tonight's bedtime */
      if(!naturalAsleep() && P.save.light===false){ P.save.light=true; saveSoon(); renderKeys(); }
      startChore("wake","walkRug");
      P.wasAsleep=false;
    } else if(!P.wasAsleep && sleepNow && !P.task && !P.outing && !atBed()){
      startChore("bed","walkBed");
      P.wasAsleep=false;
    } else {
      P.wasAsleep=sleepNow;
    }
  }
  /* a sleeping pet never lies in a lit room; on screen the switch happens in the same tick it settles */
  settleLamp();
  render();
}

/* The room is 324 x 240 CSS px (2 px a room pixel). On a window narrower or shorter than the smallest LCD it
   would be cut at the edges, panels and their buttons too, so it shrinks as one piece, like a smaller screen:
   nothing moves, the pointer mapping reads the drawn box (roomPoint). At normal sizes the scale is 1 and no
   transform is set. */
var ROOM_CSS_W=324, ROOM_CSS_H=240;
function fitRoom(){
  var stage=$("pet-stage"), room=stage && stage.firstElementChild;
  if(!room || !P.inView) return;
  var w=stage.clientWidth, h=stage.clientHeight;
  if(!w || !h) return;
  var k=Math.min(1,w/ROOM_CSS_W,h/ROOM_CSS_H);
  var tf=k<0.999 ? "scale("+k.toFixed(4)+")" : "";
  if(room.style.transform!==tf) room.style.transform=tf;
}
window.addEventListener("resize",function(){ if(P.inView) fitRoom(); });

/* ---------- hooks ---------- */
function enter(){
  P.inView=true;
  initCanvas();
  P.resumeOuting=true;
  /* the save decides the A label and the egg state, so it is read before the keys are built */
  ensurePet();
  refreshTime();
  P.wasAsleep=inBedSleep();
  maybeNamePrompt();
  if(P.save && P.save.stage!=="egg" && !P.save.travel && !P.outing && !inBedSleep() && !P.task && !P.sub)
    P.idle={kind:P.save.trait==="sleepy"?"blink":"lookR",until:now()+1400};
  renderKeys();
  buildIcons();
  render();
  startTimer();
  refreshUsage();
}
/* show() calls every built-in's leave when any view opens: only the pet's own leaving does anything */
function leave(){
  if(!P.inView) return;
  P.inView=false;
  persistOuting();
  stopTimer(); stopGameTimer(); clearHold();
  if(P.roomHold){ clearTimeout(P.roomHold); P.roomHold=0; }
  P.holdFired=false; P.selDown=false;
  P.sub=null; P.confirmStage=0; P.game=null; P.outing=null;
  P.go=null; P.roomAt=null;
  P.naming=null; P.boxAsk=null; P.wasAsleep=null; P.boxBack=null; P.boxFromRoom=false; P.bookId=null; P.halfWakeUntil=0;
  finishTaskOnLeave();
  P.gameHeld={left:false,right:false,a:false};
  P.gamePress={left:false,right:false,a:false};
  P.gameTouch=null;
  P.wordWord=""; P.wordMeaning=null; P.wordBusy=false;
  /* the day's AI request is not the screen's: it keeps running to today's answer (its own 30 s cap) */
  if(LP.keepAwake) LP.keepAwake(false);
  silenceWeather();
  saveNow();
  stopJingle();
}
/* only the pet's own jingle: music calls are rate-limited, and another program's song is not the pet's to stop */
function stopJingle(){
  if(!P.jingle) return;
  P.jingle=false;
  if(LP.chip && LP.chip.music) LP.chip.music({action:"stop"});
}
function pause(){
  if(!P.inView) return;
  P.pausedAt=now();
  if(P.roomHold){ clearTimeout(P.roomHold); P.roomHold=0; }
  P.holdFired=false; clearHold();
  persistOuting();
  stopTimer(); stopGameTimer(); saveNow();
  /* a paused screen keeps the day's AI request: its answer belongs to the outing, not to the view */
  if(LP.keepAwake) LP.keepAwake(false);
  silenceWeather();
  stopJingle();
}
function resume(){
  P.resumeOuting=true;
  if(isOpen()){
    refreshTime();
    /* a long stay in the background is no way to hold a pet up at night; a short app switch keeps the two minutes */
    if(P.pausedAt && now()-P.pausedAt>=120000 && naturalAsleep()) putToBed();
    P.pausedAt=0;
    P.wasAsleep=inBedSleep(); maybeNamePrompt(); render(); startTimer(); refreshUsage();
    if(P.sub==="game" && P.game && P.game.started && !gameDone()){
      startGameTimer();
      if(LP.keepAwake) LP.keepAwake(true);
    }
  } else {
    backgroundDay();
  }
}
function openPet(){
  LP.show("pet");
  LP.showPad(true);
}
function lang(){
  renderKeys();
  buildIcons();
  P.panelKey="";
  render();
}

/* ---------- home icon and the background day ---------- */
function iconState(){
  var s=P.save;
  if(!s || s.stage==="egg") return "egg";
  if(s.travel) return "away";
  if(inBedSleep()) return "sleep";
  if(Pet.wants(s)) return "need";
  if(P.souv.length > (+s.boxSeen||0)) return "parcel";
  return "face";
}
/* The pack's grids are k/d/m/p; the home screen's icon function wants 0-3 and dots. */
function coreRows(grid){
  var out=[], r, c, ch, t;
  if(!grid || grid.length!==16) return null;
  for(r=0;r<16;r++){
    var line=String(grid[r]), row="";
    if(line.length!==16) return null;
    for(c=0;c<16;c++){
      ch=line.charAt(c);
      t=ch==="." ? "." : TONE_OF[ch];
      if(t===undefined) t=".";
      row+=String(t);
    }
    out.push(row);
  }
  return out;
}
function homeState(){
  var s=P.save;
  if(!s) return "none";
  /* the adult form is part of the picture: a new form must redraw the tile */
  return [s.stage,s.travel,iconState(),P.souv.length,+s.boxSeen||0,s.form||""].join("|");
}
function homeMaybeRender(){
  var h=$("v-home");
  if(!h || h.hidden) return;
  var sig=homeState();
  if(sig===P.homeSig) return;
  P.homeSig=sig;
  LP.renderHome();
}
function icon(){
  var pack=packOf(P.save), set=(pack && pack.homeIcons)||{};
  var state=iconState(), own=set[state]||null;
  var rows=own;
  if(!rows || rows.length!==16) rows=ICON_ROWS;
  /* the adult's awake face wears its accessory, a few pixels over the plain icon */
  if(own && state==="face" && P.save && P.save.stage==="adult" && typeof pack.homeForm==="function")
    rows=pack.homeForm(P.save.form||"plain", rows);
  P.homeSig=homeState();
  scheduleBackground();
  return coreRows(rows) || ICON_ROWS.slice();
}
function tag(){
  if(!P.save) return "";
  return P.souv.length > (+P.save.boxSeen||0) ? tr("pet.tag") : "";
}
/* One mapping from a pointer event to a pixel of the room canvas: the card's tap and the long press both use it,
   never coordinates typed in here. */
function roomPoint(e){
  var cv=$("pet-cv");
  if(!cv || !e) return null;
  var r=cv.getBoundingClientRect();
  if(!r.width || !r.height) return null;
  return {x:(e.clientX-r.left)*cv.width/r.width, y:(e.clientY-r.top)*cv.height/r.height};
}
function inRoomBox(x,y,b){
  if(!b) return false;
  /* the room's own furniture boxes are [x,y,w,h]; the resolver's prop box is {x,y,w,h} */
  var bx, by, bw, bh;
  if(typeof b.length==="number"){ bx=b[0]; by=b[1]; bw=b[2]; bh=b[3]; }
  else { bx=b.x; by=b.y; bw=b.w; bh=b.h; }
  return x>=bx && x<bx+bw && y>=by && y<by+bh;
}
/* A short tap on the word card in the room turns it over. The box comes from the same Art.resolve the room
   draws with; the long hold on a thing asks 去看看？, anywhere else it pats as it always did. */
function tapPickCard(e){
  var pick=activePick(), scene=P.lastScene;
  if(!pick || pick.kind!=="word" || !scene || scene.propPick!=="word" || !Art.resolve) return false;
  var at;
  try{ at=Art.resolve(scene,roomNow()); }catch(err){ return false; }
  if(!at || !at.prop) return false;
  var pt=roomPoint(e);
  if(!pt || !inRoomBox(pt.x,pt.y,at.prop)) return false;
  usePick();
  return true;
}
/* A short tap (issue #375): the word card turns over as before; the pet, drawn in front of everything, is patted (asleep in
   bed only the long press wakes it); a thing in the room asks 去看看？ as the long press does (asking is the confirmation, so
   a tap takes no one anywhere). The empty floor and the egg stay still. */
var SHELF_HIT_BOXES={wall:[90,28,23,20], sill:[12,28,20,20], low:[116,32,20,20]};
function shortTap(e){
  if(tapPickCard(e)) return;
  var pt=roomPoint(e);
  if(!pt || !P.save || P.save.stage==="egg") return;
  if(!P.sub && !P.save.travel && !P.outing){
    for(var i=0;i<SLOTS.length;i++){
      var sid=slotGet(P.save,SLOTS[i]);
      if(sid && inRoomBox(pt.x,pt.y,SHELF_HIT_BOXES[SLOTS[i]]) && findSouv(sid)){ openSouvCardFrom(sid,"room"); return; }
    }
  }
  var at=null;
  try{ at=P.lastScene && Art.resolve ? Art.resolve(P.lastScene,roomNow()) : null; }catch(err){ at=null; }
  if(at && inRoomBox(pt.x,pt.y,at.pet)){ if(!inBedSleep()) patPet(); return; }
  if(!inBedSleep() && !P.task && inRoomBox(pt.x,pt.y,[10,14,42,32])){
    P.idle={kind:"lookL",until:now()+2000}; beep("tick"); render(); return;
  }
  if(goAllowed()){
    var target=roomTarget(pt.x,pt.y);
    if(target) askGo(target);
  }
}
/* ---------- 去看看？: a long press on a thing in the room asks before it takes you anywhere ----------
   The boxes are the art's own: the day's pick's prop through Art.resolve (the same resolver the room draws with),
   then pack.roomThings in its order. A long press anywhere else still pats. Going changes nothing in the save: the
   pick is not used, no day is marked, and the program opened is the player's own (decisions.md section 37). */
function goAllowed(){
  return !!(P.save && !P.sub && P.save.stage!=="egg" && !P.save.travel && !P.outing && !inBedSleep());
}
/* a built-in by id, opened the way its own home tile opens it; every caller guards with try/catch */
function openBuiltin(id){
  var list=LP.builtins||[], i;
  for(i=0;i<list.length;i++){
    var b=list[i];
    if(b && b.id===id && typeof b.open==="function"){ b.open(); return true; }
  }
  return false;
}
function openReaderGo(){
  try{
    if(LP.reader && typeof LP.reader.current==="function" && typeof LP.reader.open==="function"){
      var cur=LP.reader.current();
      if(cur && cur.id && LP.reader.open(cur.id)) return true;
    }
  }catch(e){}
  return openBuiltin("reader");
}
function openDiaryGo(){
  /* the notes' own "YYYY-MM-DD" key for today; an earlier day with no diary would open a fresh one, which is fine */
  try{
    if(LP.notes && typeof LP.notes.openDiary==="function" && LP.notes.openDiary(dayKey(now()))) return true;
  }catch(e){}
  return openBuiltin("notes");
}
function openCalendarGo(day){
  try{
    if(typeof day==="number" && LP.calendar && typeof LP.calendar.open==="function" && LP.calendar.open(day)) return true;
  }catch(e){}
  return openBuiltin("calendar");
}
function goTargetFor(id){
  if(id==="photo") return {name:"app.darkroom", go:function(){ return openBuiltin("darkroom"); }};
  if(id==="books" || id==="bookshelf") return {name:"app.reader", go:openReaderGo};
  if(id==="diary") return {name:"app.notes", go:openDiaryGo};
  if(id==="calendar") return {name:"app.calendar", go:function(){ return openCalendarGo(dayNumberNow()); }};
  return null;
}
/* the thing under a room pixel, first hit wins; null is the empty floor, which pats */
function roomTarget(x,y){
  var scene=P.lastScene, pick=activePick(), pack=packOf(P.save), things, i, at;
  if(!scene) return null;
  if(pick && (pick.kind==="date" || pick.kind==="word") && scene.propPick===pick.kind && Art && typeof Art.resolve==="function"){
    at=null;
    try{ at=Art.resolve(scene,roomNow()); }catch(err){ at=null; }
    if(at && inRoomBox(x,y,at.prop)){
      if(pick.kind==="date"){
        var day=pick.day;
        return {name:"app.calendar", go:function(){ return openCalendarGo(day); }};
      }
      return {name:"app.dict", go:function(){ return openBuiltin("dict"); }};
    }
  }
  if(!pack || typeof pack.roomThings!=="function") return null;
  try{ things=pack.roomThings(scene.saw)||[]; }catch(err){ things=[]; }
  for(i=0;i<things.length;i++){
    if(!things[i] || !inRoomBox(x,y,things[i].box)) continue;
    var hit=goTargetFor(things[i].id);
    if(hit) return hit;
  }
  return null;
}
function askGo(target){
  if(!target) return;
  P.sub="go"; P.go=target; P.panelKey="";
  beep("tap"); renderKeys(); render();
}
function closeGo(){
  if(P.sub!=="go") return;
  P.sub=null; P.go=null; P.panelKey="";
  beep("tap"); renderKeys(); render();
}
/* A opens the program and the panel closes with it. A target that cannot be opened (no built-in, a broken
   summary) gives the error tone and puts the room back, never a dead key. */
function goNow(){
  var target=P.go;
  if(!target) return;
  P.sub=null; P.go=null; P.panelKey="";
  var ok=false;
  try{ ok=typeof target.go==="function" && target.go()!==false; }catch(err){ ok=false; }
  if(!ok){
    beep("err"); renderKeys(); render();
    return;
  }
  /* a program that opened has shown its own view, and this screen has left; nothing to draw here */
  if(isOpen()){ renderKeys(); render(); }
}
function longRoomPress(){
  if(goAllowed()){
    var pt=P.roomAt, target=pt ? roomTarget(pt.x,pt.y) : null;
    if(target){ P.roomAt=null; askGo(target); return; }
  }
  P.roomAt=null;
  patPet();
}
function bindRoom(){
  var cv=$("pet-cv");
  if(!cv || cv.getAttribute("data-bound")) return;
  cv.setAttribute("data-bound","1");
  cv.addEventListener("pointerdown",function(e){
    if(document.hidden || !isOpen() || P.sub || P.save && (P.save.travel || P.outing)) return;
    if(P.roomHold){ clearTimeout(P.roomHold); }
    P.roomAt=roomPoint(e);
    P.roomHold=setTimeout(function(){
      P.roomHold=0;
      if(!document.hidden) longRoomPress();
    },HOLD_MS);
  });
  ["pointerup","pointercancel","pointerleave"].forEach(function(t){
    cv.addEventListener(t,function(e){
      var tap=t==="pointerup" && !!P.roomHold;
      if(P.roomHold){ clearTimeout(P.roomHold); P.roomHold=0; }
      if(tap) shortTap(e);
    });
  });
  /* The play field itself moves climb: hold the left or right half, in addition to the chin pad. */
  cv.style.touchAction="none";
  function gameSide(e){
    var r=cv.getBoundingClientRect();
    var left=e.clientX < r.left + r.width/2;
    P.gameHeld.left=left; P.gameHeld.right=!left;
  }
  function gameTouch(e){
    if(document.hidden || !isOpen() || P.sub!=="game" || !P.game) return;
    if(gameDone()){ exitGame(); return; }
    if(!P.game.started){ startRound(); return; }
    P.gameTouch=e.pointerId;
    /* the runner has one button: a finger anywhere on the field is A, pressed and held */
    if(P.game.id==="run"){ P.gamePress.a=true; P.gameHeld.a=true; }
    else gameSide(e);
    try{ if(cv.setPointerCapture) cv.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  }
  function gameTouchEnd(e){
    if(P.gameTouch==null || (e && e.pointerId!==P.gameTouch)) return;
    P.gameTouch=null;
    P.gameHeld.left=false; P.gameHeld.right=false; P.gameHeld.a=false;
  }
  cv.addEventListener("pointerdown",gameTouch);
  cv.addEventListener("pointermove",function(e){
    if(P.gameTouch==null || e.pointerId!==P.gameTouch) return;
    if(P.game && P.game.id!=="run") gameSide(e);
    e.preventDefault();
  });
  ["pointerup","pointercancel","pointerleave"].forEach(function(t){ cv.addEventListener(t,gameTouchEnd); });
  cv.addEventListener("contextmenu",function(e){ e.preventDefault(); });
}
bindRoom();
/* normal boots also get pause/resume from core; this keeps a game's 20 fps loop stopped in nostore mode too */
document.addEventListener("visibilitychange",function(){
  if(document.hidden){ stopGameTimer(); return; }
  if(P.inView && isOpen() && P.sub==="game" && P.game && P.game.started && !gameDone()) startGameTimer();
});

LP.padRoute("pet",function(b,down){
  if(!isOpen()) return false;
  if(P.sub==="game"){
    if(gameDone()){ if(down) exitGame(b==="a"); return true; } /* any key: back to the room */
    if(!P.game || !P.game.started){
      if(b==="b"){ if(down) exitGame(); return true; }         /* B is still back, not a start */
      if(down) startRound();                                   /* any other first key starts the round */
      return true;
    }
    /* A is held as well as pressed: the runner's jump goes higher while A stays down */
    if(b==="a"){ P.gameHeld.a=!!down; if(down) pressA(); return true; }
    if(b==="b"){ if(down) exitGame(); return true; }
    if(b==="left" || b==="right"){ P.gameHeld[b]=!!down; return true; }
    return true;                                  /* up/down/start/select do nothing in a play pack */
  }
  if(b==="a"){
    if(down){ P.ignoreAUp=false; clearHold(); startHold(); }
    else {
      if(P.ignoreAUp){ P.ignoreAUp=false; return true; }
      clearHold();
      if(P.holdFired){ P.holdFired=false; return true; }
      pressA();
    }
    return true;
  }
  /* SELECT is the current card's extra key (export card, or forget a sentence). On release: the export opens the share
     sheet, which a touch only allows then; and only for a press that began on this screen. */
  if(b==="select"){
    if(down) P.selDown=true;
    else if(P.selDown){ P.selDown=false; pressSelect(); }
    return true;
  }
  if(!down) return true;
  if(b==="up" || b==="left" || b==="down" || b==="right"){ nav(b==="up" || b==="left"?-1:1,b); return true; }
  if(b==="b"){ back(); return true; }
  if(b==="start"){ openMenu(); return true; }
  return true;
});

/* The home screen stays visible across 22:00 and the day's outing hour; the runtime's existing clock tick is the
   only timer, and on it we ask for the pet's day only when the icon or the day has actually changed. No new timer. */
function clockHome(){
  if(P.restoring || P.bgRun || !$("v-home") || $("v-home").hidden) return;
  var s=P.save;
  if(!s || s.stage==="egg") return;
  var key=dayKey(now()), td=s.today||{}, need=false;
  if(td.day!==key) need=true;
  /* one hour of the background day is a real step of hunger and mess: without it the tile keeps its old face for as
     long as the home screen sits there */
  if(!need && typeof s.last==="number" && now()-s.last>=HOUR) need=true;
  if(!need && !P.outing && !td.back && td.out==null){
    var o=Pet.outingToday(s,key);
    if(o && hourNow()>=o.hour) need=true;
  }
  if(!need && homeState()!==P.homeSig) need=true;
  if(!need) return;
  backgroundDay();
  homeMaybeRender();
}

/* a round under way is lost with its joy: HOME wants a hold until it is over (decisions.md section 131) */
if(LP.addLeaveGuard) LP.addLeaveGuard(function(key){
  return key==="home" && P.inView && P.game && P.game.started && !P.game.applied ? tr("pet.guard") : null;
});
LP.builtin({
  id:"pet", label:"app.pet", icon:icon, view:"pet", quick:true,
  open:openPet, enter:enter, leave:leave, tag:tag, lang:lang,
  ready:function(){
    /* a yes taken back while the day's request is out ends it: the outing goes on with the built-in finds */
    if(LP.ai && LP.ai.watch) LP.ai.watch(function(){ if(P.aiJob && !P.aiJob.done && !aiAvailable()) stopAiJob(); if(isOpen()) render(); });
    loadStorage();
  }, nostore:function(){
    P.nostore=true; P.readFailed=true; P.loaded=true; P.readTried=true;
    LP.setStatus("status.unsaved");
    if(isOpen()){ ensurePet(); render(); }
    homeMaybeRender();
  },
  clock:clockHome,
  pause:pause, resume:resume,
  restore:function(){
    /* the restore is about to replace every document: nothing may write the old or a fresh pet over it */
    P.restoring=true;
    if(P.restoreTimer) clearTimeout(P.restoreTimer);
    /* a successful restore reloads at once; if it fails instead, let writes come back rather than leave the pet mute forever */
    P.restoreTimer=setTimeout(function(){ P.restoring=false; P.restoreTimer=0; },60000);
    if(P.saveTimer){ clearTimeout(P.saveTimer); P.saveTimer=0; }
    if(P.bgTimer){ clearTimeout(P.bgTimer); P.bgTimer=0; }
    P.pickSeq++;
    P.outing=null;
    stopAiJob();
  }
});

/* ---------- ?debug: see every state without waiting days ---------- */
if(/[?&]debug\b/.test(location.search)){
  window.LOPDA_DEBUG=window.LOPDA_DEBUG||{};
  window.LOPDA_DEBUG.pet={
    advance:function(hours){
      if(!P.save) return null;
      var h=+hours||0;
      P.save.last=now()-h*HOUR;
      if(P.save.today) P.save.today.day=dayKey(P.save.last);
      P.eggMs=0;
      refreshTime(); render();
      return P.save;
    },
    setDay:function(n){
      if(!P.save) return null;
      n=Math.max(0,Math.floor(+n||0));
      var key=dayKey(now()), sp=Pet.SPECIES[P.save.species]||null;
      P.save.opened=n;
      P.save.lastDay=key;
      if(sp && sp.growth && P.save.stage!=="egg"){
        if(n>=sp.growth.adult){
          P.save.stage="adult";
          if(!P.save.form) P.save.form=Pet.adultForm(P.usage||{},P.save.species);
        } else if(n>=sp.growth.child && P.save.stage==="baby"){
          P.save.stage="child";
        }
      }
      saveNow(); render();
      return P.save;
    },
    hatch:function(){ hatchNow(true); return P.save; },
    /* a fixed seed for a play pack (tests and the owner can replay the same round) */
    gameSeed:function(n){ P.gameSeed=(n==null?null:(+n>>>0)); return P.gameSeed; },
    gameState:function(){ var st=gameState(); return st?JSON.parse(JSON.stringify(st)):null; },
    mood:function(){ return moodFace(now()); },
    setStats:function(h,j,awakeH,awakeJ){
      if(!P.save) return null;
      if(h!=null) P.save.hunger=Math.max(0,Math.min(5,Math.floor(+h||0)));
      if(j!=null) P.save.joy=Math.max(0,Math.min(5,Math.floor(+j||0)));
      if(awakeH!=null) P.save.awakeHunger=Math.max(0,+awakeH||0);
      if(awakeJ!=null) P.save.awakeJoy=Math.max(0,+awakeJ||0);
      P.moodClearUntil=0; saveSoon(); render();
      return P.save;
    },
    forceOuting:function(){
      if(!P.save || P.save.stage==="egg") return P.save;
      startOuting(hourNow());
      if(P.outing) P.outing.left=2;
      return P.save;
    },
    forcePick:function(kind){
      if(!P.save) return null;
      P.pickSeq++;
      var td=P.save.today;
      if(!td) return null;
      td.picked=true; td.used=false; td.shown=null; td.pick=null;
      if(kind==="date" || kind==="word" || kind==="book" || kind==="film"){
        var pick={kind:kind};
        if(kind==="date"){
          var n=dayNumberNow();
          pick.in=2; pick.day=(n===null?0:n+2);
        } else if(kind==="word"){
          var w=null;
          try{ if(LP.dict && LP.dict.bookSummary && LP.dict.bookSummary().n>0 && LP.dict.pickWord) w=LP.dict.pickWord(1); }catch(e){}
          pick.word=w||tr("pet.word.demo");
        } else if(kind==="book"){
          try{ var cur=LP.reader && LP.reader.current && LP.reader.current(); if(cur && cur.id) pick.id=cur.id; }catch(e){}
          if(!pick.id) pick.id="demo";
        }
        td.pick=pick; td.shown=kind;
      }
      saveSoon(); renderKeys(); render();
      return P.save;
    },
    setWeather:function(w){
      P.weatherOverride=(w==="sun"||w==="cloud"||w==="rain"||w==="snow"||w==="wind") ? w : null;
      render();
      return weatherNow();
    },
    souv:function(id){
      var s=findSouv(id);
      return s ? JSON.parse(JSON.stringify(s)) : null;
    },
    souvShelf:function(id){ setShelf(id||null); return P.save ? P.save.shelf : null; },
    souvShelfAt:function(id,slot){ setShelfSlot(slot||"wall",id||null); return slotGet(P.save,slot||"wall"); },
    foods:function(){ return foodItems().map(function(x){ return x.id; }); },
    notes:function(){ return JSON.parse(JSON.stringify(notesArray())); },
    souvState:function(id){
      var s=findSouv(id);
      if(!s) return null;
      var v=souvenirView(s,isOnShelfAny(s.id));
      return v ? JSON.parse(JSON.stringify(v)) : null;
    },
    /* Move one souvenir's shelf age without waiting days; e2e and the owner's debug screen use this. */
    souvAge:function(id,hours){
      var s=findSouv(id);
      if(!s) return null;
      var ms=Math.round((+hours||0)*HOUR);
      if(s.plantedAt!=null && isOnShelfAny(s.id)) s.plantedAt-=ms;
      else s.grownMs=Math.max(0,(+s.grownMs||0)+ms);
      if(P.refs && !P.nostore) P.refs.souv.doc(s.id).update({grownMs:+s.grownMs||0,plantedAt:s.plantedAt!=null?s.plantedAt:null}).catch(function(){});
      render();
      return JSON.parse(JSON.stringify(s));
    },
    finishGame:function(score){
      if(P.sub!=="game" || !P.game) return null;
      var st=gameState();
      if(!st) return null;
      st.score=Math.max(0,Math.floor(+score||0));
      st.done=true;
      st.joy=Play && Play.joyFor ? Play.joyFor(P.game.id,st.score) : 1;
      stopGameTimer();
      if(!P.game.applied){ P.game.applied=true; applyGameJoy(st); }
      renderKeys(); render();
      return st;
    },
    save:function(){ return P.save ? JSON.parse(JSON.stringify(P.save)) : null; },
    spot:function(){
      var s=P.lastScene;
      if(!s) return null;
      var out={x:s.petX,y:s.petY,zz:!!s.zz,stage:P.save?P.save.stage:null,act:P.action||"",phase:P.task?P.task.phase:"",dir:s.dir||"",awake:P.awakeLeft,flashes:P.flashSeq,outing:!!P.outing};
      var at=Art.resolve ? Art.resolve(s,roomNow()) : null;
      if(at && at.prop) out.prop={x:at.prop.x,y:at.prop.y,w:at.prop.w,h:at.prop.h};
      if(at && at.pet) out.pet={x:at.pet.x,y:at.pet.y,w:at.pet.w,h:at.pet.h};
      return out;
    },
    room:function(){
      var r=roomNow();
      return {id:r.id,spots:r.spots,slots:r.slots,solids:r.solids};
    },
    flag:function(n){ return flagWithNumber(n); }
  };
}
})();
