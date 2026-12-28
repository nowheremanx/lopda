/*
 * Lo-PDA runtime: the built-in pet's rules (briefs/pet/design.md, sections 3-8). Pure functions, no DOM, no storage,
 * no clock and no Math.random: the program passes the time, the time zone and a seeded rng in, so a Node test and a
 * phone show the same pet. The program (apps/pet.js) owns pixels, sounds, keys and storage; this file owns only the save.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 *
 * The save is design.md section 8 plus these documented additions:
 *   lastMeal    the time of the last meal, for the poop 2-3 hours after it; null when nothing is waiting.
 *   awakeHunger, awakeJoy  awake minutes already counted toward the next hunger / joy loss. They are carried in the
 *               save so opening every two hours loses the same as one long catch-up; travel zeroes both.
 *   today       {day, shown, shownYesterday, picked, pick, used, ai, out, back, snacks, pats, played, burp}: the day's
 *               pick (kind, in, day, id, word), whether it was decided/used and whether the day's one AI call was made,
 *               its outing and counters, and a one-shot burp flag the program clears after its animation. Everything
 *               under today resets on a new day; shownYesterday carries the kind across the reset so it is not repeated.
 *   seenUse     {reader, dict, notes, darkroom}: the usage counts at the last first-open of a day, for the day's joy.
 *   aiUse       the usage counts at the last AI call, so categories are only what happened since (null before one).
 *   name        the name chosen at the hatch (null in an egg, or in a pet hatched before naming); never changed later.
 *   shelf       the id of the one souvenir on the room's shelf, or null.
 *   today.shelf whether changing the shelf already gave the day's +1 joy (reset with the other today counters).
 *   care        0..1, how well the pet has been kept over the last days: an exponential average of careScore, updated
 *               once on each outing day when the outing is decided (today.cared guards a second update that day).
 *               Missing on a new pet or an old save; the first outing starts it at careScore.
 *
 * API (the save-taking functions return new saves and never change the input one, except updateCare, which edits the
 * live save in place and reports whether it changed it):
 *   rng(seed)                    deterministic floats in [0,1), mulberry32
 *   daySeed(born, dayKey)        an integer seed for one pet and one local day
 *   dayKey(now, tzOffsetMin)     "YYYY-MM-DD" in local time; tzOffsetMin is minutes east of UTC
 *   hourOf(now, tzOffsetMin)     local hour 0-23
 *   weatherOf(born, dayKey, season)  "sun", "cloud", "rain", "snow" or "wind", by season and the day's seed
 *   fresh(now, rnd, species)     a new egg; marks and trait rolled from rnd
 *   hatch(save)                  egg -> baby (the program calls it after the ~8 s hatch)
 *   asleep(save, hour, minute)   the sleep window by trait, or the light off after 20:00
 *   actionReady(save, action, ctx) whether food / play / wash / light / call answers now; ctx = {asleep, outing}
 *   pathPoint(from, to, t)      a point on the bed <-> floor L-walk, t 0..1
 *   catchUp(save, now, ctx)      {save, events}, 1-hour steps from save.last; ctx = {tz}
 *   openDay(save, dayKey, counts) counts a day opened and grows baby -> child -> adult; counts feeds adultForm
 *   adultForm(counts, species)   book / walk / scholar / diary / monster / plain
 *   feed(save, kind, now, dayKey)      "meal" or "snack"; the 4th snack in a day burps (today.burp)
 *   play(save, joy, dayKey)      joy +1 or +2 as the play pack ended (clamped to 1-2)
 *   wash(save) / pat(save, dayKey) / setLight(save, on)
 *   wants(save)                  "food", "wash" or null, for the call icon
 *   outingToday(save, dayKey)    {hour} or null; the caller stores the hour in today.out
 *   pickOfDay(candidates, yesterdayKind, seed) one candidate or null, about half the days nothing
 *   validateSouvenir(input)      a clean {name:{zh,en}, line:{zh,en}, px: 256 chars, where?} or null
 *   builtinSouvenir(rnd, recentNames, table) one entry of table, avoiding recent names when possible
 *   pickSouvenir(rnd, table, opts)  one in-season entry: unseen first, else seen avoiding recent; always two draws
 *   souvenirLocalChance(save)    min(1, souvenirLocalRate / trait.outing), the chance an outing brings one back
 *   careScore(save)              0..1 from joy, hunger and mess: 0.5 * joy + 0.3 * hunger + 0.2 * (1 - mess)
 *   souvenirMood(care)           clamp((care - 0.2) / 0.6, 0.1, 1), the multiplier a happy pet keeps
 *   aiSouvenirAllowed(born, day, care)  the AI line's separate day roll; false means an empty-handed outing
 *   updateCare(save, dayKey)     the one in-place helper: moves care toward careScore once that day, returns true when
 *                                it changed care (the program calls it on its live save, before the outing's roll)
 *   aiPrompt(ctx)                {messages, max} for one LP.ai.ask call, with only design.md 7's allowed facts
 *   moodWord(hunger, joy, zh)    the one mood word the prompt may carry
 *   aiCategories(before, after)  the fixed category words whose usage counts grew
 *
 * SPECIES holds every number a species owns. Adding a pack means adding an entry there; no id below is special-cased.
 */
(function(){
"use strict";

var HOUR=3600000, MINUTE=60000, DAY=86400000;

/* One pack per species: markings, traits, sleep, growth and the adult forms' program groups. A trait without its own
   sleep window uses "normal", so a pack only spells out the traits that differ. */
var SPECIES={
  chip:{
    id:"chip", room:"chip",
    marks:{ant:6, eye:3},
    traits:{lively:{outing:0.70, idle:2}, sleepy:{outing:0.30, idle:3}, curious:{outing:0.55, idle:2}},
    sleep:{normal:[1320, 420], sleepy:[1290, 450]},
    lightOff:1200,
    hungerHours:4, joyHours:6,
    hungerMax:5, joyMax:5, messMax:3,
    growth:{child:3, adult:10},
    forms:[["book",["reader"]], ["walk",["camera","darkroom"]], ["scholar",["dict"]], ["diary",["notes"]], ["monster",["cart","apps"]]],
    formMinPct:30,
    souvenirLocalRate:1/7,
    outingHours:[10, 17]
  }
};

/* ---------- numbers, seeds, local time ---------- */
function num(v){ var n=+v; return isFinite(n) ? n : 0; }
function int(v,lo,hi){ v=Math.floor(num(v)); return v<lo ? lo : v>hi ? hi : v; }
function clampInt(v,lo,hi){ v=Math.round(num(v)); return v<lo ? lo : v>hi ? hi : v; }

/* mulberry32: four lines, no state outside the closure, and the same seed gives the same pet on every device */
function rng(seed){
  var a=seed>>>0;
  return function(){
    a=(a+0x6D2B79F5)>>>0;
    var t=a;
    t=Math.imul(t^(t>>>15), t|1);
    t^=t+Math.imul(t^(t>>>7), t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
/* FNV-1a over the birth time and the day: stable, and a different pet or day moves the story */
function hash(s){
  var h=2166136261, i;
  for(i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); }
  return h>>>0;
}
function daySeed(born,key){ return hash(String(born)+"|"+String(key)); }

/* Everything below reads local time through UTC getters on a shifted date, so the machine's own zone is irrelevant */
function local(now,tz){
  var d=new Date(num(now)+num(tz)*MINUTE);
  return {y:d.getUTCFullYear(), m:d.getUTCMonth()+1, d:d.getUTCDate(), h:d.getUTCHours(), mi:d.getUTCMinutes()};
}
function pad2(n){ return (n<10?"0":"")+n; }
function dayKey(now,tz){
  var p=local(now,tz);
  return p.y+"-"+pad2(p.m)+"-"+pad2(p.d);
}
function hourOf(now,tz){ return local(now,tz).h; }

/* ---------- the day's weather ---------- */
/* One weather a day, seeded by the pet and the day, with the season's own odds. Snow never falls outside winter;
   every table adds up to 100, and the last entry catches the rounding edge. */
var WEATHER_ODDS={
  spring:[["sun",35],["cloud",25],["rain",25],["wind",15]],
  summer:[["sun",50],["cloud",15],["rain",25],["wind",10]],
  autumn:[["sun",30],["cloud",25],["rain",15],["wind",30]],
  winter:[["sun",20],["cloud",25],["rain",10],["snow",25],["wind",20]]
};
function seasonOf(season){
  var s=String(season||"").toLowerCase();
  if(/春|spring/.test(s)) return "spring";
  if(/夏|summer/.test(s)) return "summer";
  if(/秋|autumn|fall/.test(s)) return "autumn";
  return "winter";
}
function weatherOf(born,key,season){
  var table=WEATHER_ODDS[seasonOf(season)], r=rng((daySeed(born,key)^0x27d4eb2d)>>>0);
  var v=r()*100, acc=0, i;
  for(i=0;i<table.length;i++){
    acc+=table[i][1];
    if(v<acc) return table[i][0];
  }
  return table[table.length-1][0];
}

/* ---------- the species pack and the empty day ---------- */
function pack(sp){
  if(sp && typeof sp==="object") return sp.id && SPECIES[sp.id] ? SPECIES[sp.id] : sp;
  return SPECIES[sp] || SPECIES.chip;
}
function speciesOf(save){ return pack(save && save.species); }
function traitsOf(sp){ return Object.keys(sp.traits || {normal:{outing:0.5, idle:2}}); }
function traitOf(sp,trait){ return (sp.traits && sp.traits[trait]) || sp.traits[traitsOf(sp)[0]]; }
function blankToday(day,shownYesterday){
  return {day:day, shown:null, shownYesterday:shownYesterday||null, picked:false, pick:null, used:false,
    rewarded:false, ai:false, out:null, back:false, snacks:0, pats:0, played:0, burp:false, shelf:false, cared:false};
}
function clone(s){ return s==null ? s : JSON.parse(JSON.stringify(s)); }
function ensureToday(s,key){
  if(!s.today || (key && s.today.day!==key)) s.today=blankToday(key || null, s.today && s.today.shown);
  return s.today;
}
function rollToday(s,tz){
  var k=dayKey(s.last,tz);
  if(!s.today || s.today.day!==k) s.today=blankToday(k, s.today && s.today.shown);
}
function roll(r,n){ var i=Math.floor(num(r())*n); return i<0 ? 0 : i>=n ? n-1 : i; }

/* ---------- a new pet ---------- */
function fresh(now,rnd,species){
  var sp=pack(species);
  var r=typeof rnd==="function" ? rnd : rng(isFinite(+rnd) ? +rnd : daySeed(now,"fresh"));
  var traits=traitsOf(sp), trait=traits[roll(r,traits.length)] || "curious";
  return {
    v:1, species:sp.id, room:sp.room, born:num(now), last:num(now),
    hunger:sp.hungerMax, joy:sp.joyMax, mess:0, close:0, opened:0, lastDay:null,
    awakeHunger:0, awakeJoy:0,
    stage:"egg", form:null, name:null,
    marks:{ant:roll(r,sp.marks.ant), eye:roll(r,sp.marks.eye)},
    trait:trait, light:true, today:blankToday(null), lastMeal:null, travel:false, shelf:null,
    seenUse:null, aiUse:null
  };
}
function hatch(save){
  var s=clone(save);
  if(s && s.stage==="egg"){
    s.stage="baby";
    /* the egg's days were not growth days: the hatch day can be opened again as day one */
    s.opened=0;
    s.lastDay=null;
    /* a fresh pet is a little hungry and a little bored, so the first meal visibly does something */
    s.hunger=2;
    s.joy=3;
    s.awakeHunger=0;
    s.awakeJoy=0;
  }
  return s;
}

/* ---------- sleep ---------- */
/* The light-off rule is the clock's, not the switch's: a light left off all evening wakes the pet with the sun, so a
   dark room at 10:00 is a dark room, not a nap. */
function asleep(save,hour,minute){
  if(!save) return false;
  var sp=speciesOf(save), mins=((int(hour,0,23)*60)+int(minute,0,59))%1440;
  if(save.light===false && mins>=sp.lightOff) return true;
  var w=(sp.sleep && (sp.sleep[save.trait] || sp.sleep.normal)) || [1320,420];
  return mins>=w[0] || mins<w[1];
}

/* ---------- the five icons and the pet's state ---------- */
var ACTIONS=["food","play","wash","light","call"];
/* Whether the pet will answer an action right now. A sleeping pet answers only the light (which wakes it);
   a meal, play and wash need it up. Travel keeps only the call (it brings the pet home); an outing keeps none. */
function actionReady(save,action,ctx){
  var c=ctx||{};
  if(!save || save.stage==="egg") return false;
  if(save.travel) return action==="call";
  if(c.outing) return false;
  if(c.asleep) return action==="light";
  return ACTIONS.indexOf(action)>=0;
}

/* ---------- the bed <-> floor walk ---------- */
/* One L-shaped route between the bed and a floor spot: leave the bed downwards first and climb back up at the
   bed's own column, so the pet never slides through the bed's head or the wall. t is 0..1 along the whole route;
   the caller animates it at the room's own frame rate, and the program uses the same helper for every such walk. */
function pathPoint(from,to,t){
  var a=from||{}, b=to||{}, ax=num(a.x), ay=num(a.y), bx=num(b.x), by=num(b.y);
  var dx=bx-ax, dy=by-ay, vx=Math.abs(dx), vy=Math.abs(dy), total=vx+vy, d;
  if(!total) return {x:bx,y:by};
  d=Math.max(0,Math.min(1,num(t)))*total;
  if(dy>=0){
    if(d<=vy) return {x:ax, y:Math.round(ay+(vy?dy/vy:0)*d)};
    return {x:Math.round(ax+(vx?dx/vx:0)*(d-vy)), y:by};
  }
  if(d<=vx) return {x:Math.round(ax+(vx?dx/vx:0)*d), y:ay};
  return {x:bx, y:Math.round(ay+(vy?dy/vy:0)*(d-vx))};
}

/* ---------- catching up ---------- */
/* 2 or 3 hours, decided by the meal's own time: a replayed open after the same meal always poops at the same hour */
function poopDelay(s,meal){
  var r=rng(daySeed(s.born,"meal:"+meal));
  return (2+Math.floor(r()*2))*HOUR;
}
function clampValues(s){
  var sp=speciesOf(s);
  s.hunger=clampInt(s.hunger,0,sp.hungerMax);
  s.joy=clampInt(s.joy,0,sp.joyMax);
  s.mess=clampInt(s.mess,0,sp.messMax);
}
/* An absence of three days or more is the travel branch; the room is empty until the program clears travel. The
   return values are applied here in one go because the program has no separate "press A" call to make. */
function catchUp(save,now,ctx){
  var s=clone(save), events=[], tz=num(ctx && ctx.tz);
  if(!s) return {save:s, events:events};
  now=num(now);
  if(now<s.last){
    /* the clock was set back: no time passes, but last follows it, or every later check is an absence of hours.
       the day is rolled again so the day's counters are the new clock's */
    s.last=now;
    rollToday(s,tz);
    return {save:s, events:events};
  }
  if(now===s.last){ rollToday(s,tz); return {save:s, events:events}; }
  var sp=speciesOf(s), gap=now-s.last;
  if(gap>=3*DAY){
    s.travel=true;
    s.hunger=3; s.joy=3; s.mess=0;
    s.awakeHunger=0; s.awakeJoy=0;
    s.lastMeal=null; s.last=now;
    s.today=blankToday(dayKey(now,tz), s.today && s.today.shown); s.today.back=true;
    events.push("travel");
    return {save:s, events:events};
  }

  /* The hour is the step, but awake minutes inside it are counted exactly: a 21:30 start must not lose a whole
     night's sleep, and the sleep window rarely lines up with save.last. The residue rides in the save, so two-hour
     opens and one long open reach the same numbers. */
  var hungerMin=num(s.awakeHunger), joyMin=num(s.awakeJoy), woke=false, wasAsleep=null, hungry=false;
  var hungerEvery=Math.max(1,sp.hungerHours)*60, joyEvery=Math.max(1,sp.joyHours)*60;
  /* a valid save keeps both below one interval; the modulo also protects an old or damaged save from a long loop */
  hungerMin=Math.max(0,hungerMin)%hungerEvery;
  joyMin=Math.max(0,joyMin)%joyEvery;
  for(var t=s.last; t<now; t+=HOUR){
    var end=Math.min(t+HOUR,now), awake=0, m, part, p, slp;
    for(m=t; m<end; m+=MINUTE){
      part=Math.min(MINUTE,end-m);
      p=local(m+part/2,tz);
      slp=asleep(s,p.h,p.mi);
      if(wasAsleep===null) wasAsleep=slp;
      else if(wasAsleep && !slp){
        if(!woke){ woke=true; events.push("woke"); }
        s.light=true;                                   /* the morning sun: a new day starts with the lamp on */
      } else if(!wasAsleep && slp){
        s.light=false;                                  /* in bed asleep: the pet turns its own lamp off */
      }
      wasAsleep=slp;
      if(!slp) awake+=part;
    }
    hungerMin+=awake/MINUTE; joyMin+=awake/MINUTE;
    while(hungerMin>=hungerEvery){
      hungerMin-=hungerEvery;
      if(s.hunger>0){
        s.hunger--;
        /* the call lights once, when hunger first reaches 1; another 4 awake hours at 0/1 is not a new need */
        if(s.hunger===1 && !hungry){ hungry=true; events.push("hungry"); }
      }
    }
    while(joyMin>=joyEvery){
      joyMin-=joyEvery;
      if(s.joy>0) s.joy--;
    }
    if(s.lastMeal!=null && end>=num(s.lastMeal)+poopDelay(s,s.lastMeal)){
      if(s.mess<sp.messMax){ s.mess++; events.push("poop"); }
      s.lastMeal=null;                                      /* one meal, one pile: never the same meal again */
    }
  }
  clampValues(s);
  s.awakeHunger=Math.max(0,hungerMin);
  s.awakeJoy=Math.max(0,joyMin);
  s.last=now;
  rollToday(s,tz);
  return {save:s, events:events};
}

/* ---------- growth ---------- */
/* A day counts when the program opens on a new dayKey. Days opened as an egg are not growth days: hatch() resets the
   counter and lastDay, so the hatch day (or the next open) is day one. */
function openDay(save,key,counts){
  var s=clone(save);
  if(!s || !key) return s;
  var sp=speciesOf(s);
  if(!s.today || s.today.day!==key) s.today=blankToday(key, s.today && s.today.shown);
  if(s.lastDay===key) return s;
  if(s.lastDay && key<s.lastDay) return s;    /* keys sort as text: a clock set back is not a growth day */
  s.lastDay=key;
  s.close=(s.close||0)+1;
  if(s.stage!=="egg"){
    s.opened=(s.opened||0)+1;
    if(s.stage!=="adult" && s.opened>=sp.growth.adult){
      s.stage="adult";
      if(counts) s.form=adultForm(counts,sp);
    } else if(s.stage==="baby" && s.opened>=sp.growth.child){
      s.stage="child";
    }
    if(s.stage==="adult" && !s.form && counts) s.form=adultForm(counts,sp);
  }
  return s;
}
/* The largest group of program uses, only when it is at least formMinPct of the counted uses. Only the forms' own
   programs count (settings or the pet itself must not water down a reader). A tie goes to the earlier form:
   book, walk, scholar, diary, monster. */
function useCount(v){ var n=+v; return isFinite(n) && n>0 ? n : 0; }
function adultForm(counts,species){
  var sp=pack(species), best=null, bestN=0, total=0;
  if(!counts || typeof counts!=="object") return "plain";
  sp.forms.forEach(function(f){
    var n=0;
    f[1].forEach(function(k){ n+=useCount(counts[k]); total+=useCount(counts[k]); });
    if(n>bestN){ best=f[0]; bestN=n; }
  });
  if(!bestN || !total) return "plain";
  return bestN*100>=total*sp.formMinPct ? best : "plain";
}

/* ---------- care ---------- */
function feed(save,kind,now,key){
  var s=clone(save);
  if(!s) return s;
  if(kind!=="meal" && kind!=="snack") return s;
  var sp=speciesOf(s), t=ensureToday(s,key);
  if(kind==="meal"){
    s.hunger=Math.min(sp.hungerMax,num(s.hunger)+2);
    if(isFinite(+now)) s.lastMeal=+now;
  } else {
    if(t.snacks<3) s.joy=Math.min(sp.joyMax,num(s.joy)+1);
    else t.burp=true;                                       /* the 4th snack and after: a burp, no joy */
    t.snacks++;
  }
  s.close=num(s.close)+1;
  return s;
}
function play(save,joy,key){
  var s=clone(save);
  if(!s) return s;
  var sp=speciesOf(s), t=ensureToday(s,key);
  var gain=clampInt(joy,1,2);
  s.joy=Math.min(sp.joyMax,num(s.joy)+gain);
  t.played++;
  s.close=num(s.close)+1;
  return s;
}
function wash(save){
  var s=clone(save);
  if(!s) return s;
  s.mess=0;
  s.close=num(s.close)+1;
  return s;
}
function pat(save,key){
  var s=clone(save);
  if(!s) return s;
  var sp=speciesOf(s), t=ensureToday(s,key);
  if(t.pats>=3) return s;
  t.pats++;
  s.joy=Math.min(sp.joyMax,num(s.joy)+1);
  s.close=num(s.close)+1;
  return s;
}
function setLight(save,on){
  var s=clone(save);
  if(!s) return s;
  s.light=!!on;
  s.close=num(s.close)+1;
  return s;
}
function wants(save){
  if(!save) return null;
  if(num(save.hunger)<=1) return "food";                    /* food first: an empty bowl is the louder call */
  if(num(save.mess)>=2) return "wash";
  return null;
}

/* ---------- how well the pet is kept ---------- */
/* The pet's mood over days: half joy, a third hunger and a fifth a clean room. The maxima come from the species pack,
   so a pack with another range needs no change here. A damaged value outside the range is clamped, never trusted. */
function careScore(save){
  var sp=speciesOf(save);
  function part(v,max){ var n=num(v)/(num(max)||1); return n<0 ? 0 : n>1 ? 1 : n; }
  var score=0.5*part(save && save.joy,sp.joyMax)+0.3*part(save && save.hunger,sp.hungerMax)+
    0.2*(1-part(save && save.mess,sp.messMax));
  return score<0 ? 0 : score>1 ? 1 : score;
}
/* care 0.8 and above is a full chance, 0.5 halves it, and 0.26 or less is the floor of 0.1. The epsilon only snaps
   the binary rounding of (0.26 - 0.2) / 0.6 back onto the table. */
function souvenirMood(care){
  var v=(num(care)-0.2)/0.6;
  return v<=0.1+1e-9 ? 0.1 : v>=1-1e-9 ? 1 : v;
}
/* The one save-taking helper that edits in place: the program's live save is the thing being decided, and the caller
   needs to know whether this day already moved care. care is the average of the days, not the one bad hour. */
function updateCare(save,key){
  if(!save || !key) return false;
  var t=ensureToday(save,key);
  if(t.cared) return false;
  var score=careScore(save), care=+save.care;
  save.care=isFinite(care) ? Math.max(0,Math.min(1,0.5*care+0.5*score)) : score;
  t.cared=true;
  return true;
}
/* The AI line's own gate (pet.js, decisions.md 45): a separate day-seeded roll decides whether the outing even tries.
   It does not consume the built-in roll's seed. A care below 0.26 is the 0.1 floor, so most such days are empty. */
var AI_MOOD_SEED=0x7f4a7c15;
function aiSouvenirAllowed(born,key,care){
  var r=rng((daySeed(born,key)^AI_MOOD_SEED)>>>0);
  return r()<souvenirMood(care);
}

/* ---------- the day's outing ---------- */
function outingToday(save,key){
  if(!save || !key || save.travel) return null;
  var sp=speciesOf(save), today=save.today || {};
  if(today.day===key && today.back) return null;            /* the postcard is the day's one souvenir */
  if(today.day===key && today.out!=null){
    return typeof today.out==="number" ? {hour:today.out} : null;
  }
  var trait=traitOf(sp,save.trait), r=rng(daySeed(save.born,key));
  if(r()>=trait.outing) return null;
  var a=sp.outingHours[0], b=sp.outingHours[1];
  return {hour:a+Math.floor(r()*(b-a+1))};
}

/* ---------- the pick of the day ---------- */
var KIND_ORDER={date:0, word:1, book:2, film:3};
function kindRank(c){
  var k=typeof c==="string" ? c : c && c.kind;
  return KIND_ORDER.hasOwnProperty(k) ? KIND_ORDER[k] : 99;
}
function asCandidate(c){ return typeof c==="string" ? {kind:c} : c; }
/* Yesterday's kind is out; the day's seed first decides whether there is a pick at all (about half the days), then
   picks between the first two by design.md 6's order. Same kind: the lower numeric urgency wins. */
function pickOfDay(candidates,yesterdayKind,seed){
  var list=[];
  (candidates||[]).forEach(function(c){
    var o=asCandidate(c);
    if(!o || !o.kind) return;
    if(yesterdayKind && o.kind===yesterdayKind) return;
    list.push(o);
  });
  if(!list.length) return null;
  list.sort(function(a,b){
    var ka=kindRank(a), kb=kindRank(b);
    if(ka!==kb) return ka-kb;
    var ua=typeof a.urgency==="number" ? a.urgency : 0;
    var ub=typeof b.urgency==="number" ? b.urgency : 0;
    return ua-ub;
  });
  var r=rng(seed);
  if(r()<0.5) return null;
  var n=list.length>1 ? 2 : 1;
  return list[Math.min(n-1,Math.floor(r()*n))];
}

/* ---------- souvenirs ---------- */
function plainText(v,max){
  if(typeof v!=="string") return null;
  /* the forbidden marks are checked before trimming: trim() would quietly eat a BOM or a line separator at an edge */
  for(var j=0;j<v.length;){
    var c0=v.codePointAt(j);
    if(emojiCp(c0)) return null;
    j+=c0>0xFFFF ? 2 : 1;
  }
  var s=v.trim(), cp=Array.from(s);
  if(!cp.length || cp.length>max) return null;
  for(var i=0;i<cp.length;i++){
    var c=cp[i].codePointAt(0);
    if(c===60 || c===62) return null;                       /* no markup, ever */
    if(c<32 || (c>=0x7f && c<=0x9f) || c===0x2028 || c===0x2029) return null;
    if(emojiCp(c)) return null;
  }
  return s;
}
/* The pictograph, symbol and emoji blocks, invisible markers and lone surrogates: a pixel drawing has no use for
   them, and a title-like string must not smuggle a bidi override or a zero-width character into the box. */
function emojiCp(c){
  return (c>=0x1F000 && c<=0x1FAFF) || (c>=0x2300 && c<=0x23FF) || (c>=0x2194 && c<=0x2199) ||
    (c>=0x21A9 && c<=0x21AA) || (c>=0x25AA && c<=0x25FE) || (c>=0x2600 && c<=0x27BF) || (c>=0x2B00 && c<=0x2BFF) ||
    c===0x3030 || c===0x303D || c===0x3297 || c===0x3299 || c===0x203C || c===0x2049 || c===0x2122 || c===0x2139 ||
    c===0x00A9 || c===0x00AE ||
    (c>=0x200B && c<=0x200F) || (c>=0x202A && c<=0x202E) || (c>=0x2060 && c<=0x2064) || (c>=0x2066 && c<=0x2069) ||
    c===0xFE0F || c===0xFE0E || c===0xFEFF || c===0x20E3 || (c>=0xD800 && c<=0xDFFF);
}
/* A souvenir's name and line exist in both languages: zh in Chinese characters, en in Latin letters (spaces and
   basic punctuation only). A one-language answer is rejected, so a German or English-only name cannot slip in. */
var EN_TEXT=/^[A-Za-z][A-Za-z .,!?'"()\-:;]*$/;
var CJK_TEXT=/[\u3400-\u9fff]/;
function bilingualText(v,maxZh,maxEn){
  if(!v || typeof v!=="object" || Array.isArray(v)) return null;
  var zh=plainText(v.zh,maxZh), en=plainText(v.en,maxEn);
  if(zh===null || en===null) return null;
  if(!CJK_TEXT.test(zh) || /[A-Za-z]/.test(zh)) return null;
  if(!EN_TEXT.test(en)) return null;
  return {zh:zh, en:en};
}
/* name {zh,en}, line {zh,en}, 16 rows of exactly 16 of "0"-"3". The rows are joined into the 256-character string
   design.md 8 stores, so the caller never has to decide what a "row" is again. where is the one optional field: a
   made-up place the AI may add. A missing or bad where is dropped on its own; it never rejects the souvenir. */
function validateSouvenir(input){
  var o=input;
  if(typeof input==="string"){
    try{ o=JSON.parse(input); }catch(e){ return null; }
  }
  if(!o || typeof o!=="object" || Array.isArray(o)) return null;
  var name=bilingualText(o.name,8,16), line=bilingualText(o.line,40,80);
  if(name===null || line===null) return null;
  if(!Array.isArray(o.px) || o.px.length!==16) return null;
  var rows=[];
  for(var i=0;i<16;i++){
    var row=o.px[i];
    if(typeof row!=="string" || row.length!==16 || !/^[0-3]{16}$/.test(row)) return null;
    rows.push(row);
  }
  var where=bilingualText(o.where,6,20), out={name:name, line:line, px:rows.join("")};
  if(where!==null) out.where=where;
  return out;
}
/* Aim for a name the box does not already show; when every entry repeats, a repeat is better than nothing. The
   table comes from the species pack (Part B), so this file never carries the art. rnd may be a function or a seed. */
function builtinSouvenir(rnd,recentNames,table){
  if(!table || !table.length) return null;
  var r=typeof rnd==="function" ? rnd : rng(isFinite(+rnd) ? +rnd : 0);
  var seen={};
  (recentNames||[]).forEach(function(n){ seen[String(n)]=true; });
  var pool=[];
  for(var i=0;i<table.length;i++){
    var e=table[i], nm=e && typeof e==="object" ? e.name : null;
    var names=[];
    if(nm && typeof nm==="object"){ if(nm.zh) names.push(nm.zh); if(nm.en) names.push(nm.en); }
    else if(nm) names.push(nm);
    var repeated=false;
    names.forEach(function(n){ if(seen[String(n)]) repeated=true; });
    if(!names.length || !repeated) pool.push(e);
  }
  if(!pool.length) pool=table.slice();
  return pool[Math.min(pool.length-1,Math.floor(num(r())*pool.length))];
}

/* ---------- picking from the catalogue ---------- */
/* The fallback for a species pack without souvenirLocalRate: one built-in souvenir a week per trait, on average. */
var SOUV_LOCAL_RATE=1/7;
/* A table entry's season: "any" is always in season, and a missing season is treated as "any". Ids are strings. */
function inSeason(e,season){
  var s=e && e.season;
  return !s || s==="any" || s===season;
}
function idSet(list){
  var set={};
  (list||[]).forEach(function(id){ if(id!=null) set[String(id)]=true; });
  return set;
}
/* One entry of table ({id, season, ...}) or null for an empty pool. opts = {season, seen, recent, newChance};
   seen and recent are catalogue ids. The pool never leaves the season. With unseen entries left and r() < newChance
   the pick is unseen; otherwise it comes from the seen part, avoiding recent when possible, and the unseen part
   stands in when the seen part is empty (a first find is never refused).
   Exactly two r() values are drawn on every path, even for an empty pool: the first decides new vs. seen, the second
   the index as Math.floor(r2 * candidates.length). Adding a catalogue entry therefore shifts only the index inside
   the affected part of the pool, never the decision before it. */
function pickSouvenir(rnd,table,opts){
  var r=typeof rnd==="function" ? rnd : rng(isFinite(+rnd) ? +rnd : 0);
  var o=opts||{};
  var r1=r(), r2=r();
  var chance=num(o.newChance);
  if(chance<0) chance=0;
  if(chance>1) chance=1;
  var seen=idSet(o.seen), recent=idSet(o.recent);
  var unseen=[], seenPart=[];
  (Array.isArray(table) ? table : []).forEach(function(e){
    if(!e || !inSeason(e,o.season)) return;
    if(seen[String(e.id)]) seenPart.push(e); else unseen.push(e);
  });
  var candidates;
  if(unseen.length && r1<chance) candidates=unseen;
  else if(seenPart.length){
    candidates=seenPart.filter(function(e){ return !recent[String(e.id)]; });
    if(!candidates.length) candidates=seenPart;
  } else candidates=unseen;
  if(!candidates.length) return null;
  var i=Math.floor(r2*candidates.length);
  return candidates[i<0 ? 0 : i>=candidates.length ? candidates.length-1 : i];
}
/* The chance that one outing brings a built-in souvenir home: min(1, souvenirLocalRate / outing), about one a week
   for every trait, so a lively pet does not empty the catalogue sooner than a sleepy one. The rate comes from the
   species pack, 1/7 when the pack has none; an outing chance of zero gives a certain souvenir. */
function souvenirLocalChance(save){
  var sp=speciesOf(save), trait=traitOf(sp, save && save.trait);
  var rate=num(sp && sp.souvenirLocalRate);
  if(!(rate>0)) rate=SOUV_LOCAL_RATE;
  var outing=num(trait && trait.outing);
  return outing>0 ? Math.min(1, rate/outing) : 1;
}

/* ---------- the AI's one call ---------- */
/* Only these six category words may leave the device. They are a fixed vocabulary, not whatever the caller passes. */
var AI_CATS=["read", "took photos", "studied words", "wrote a diary", "developed film", "played"];
function shortText(v,max){
  if(typeof v!=="string") return "";
  var cp=Array.from(v.replace(/\s+/g," ").trim());
  return cp.slice(0,max).join("");
}
function timeWord(h,zh){
  if(h<6) return zh ? "深夜" : "late night";
  if(h<11) return zh ? "早上" : "morning";
  if(h<14) return zh ? "中午" : "midday";
  if(h<18) return zh ? "下午" : "afternoon";
  if(h<22) return zh ? "晚上" : "evening";
  return zh ? "夜里" : "night";
}
/* What the owner types for the pet: emoji and control marks are taken out and <> become their full-width twins, so a
   sentence is never lost over one of them. "" when nothing readable is left. */
function tidyWords(v){
  var out="";
  Array.from(String(v==null?"":v)).forEach(function(ch){
    var c=ch.codePointAt(0);
    if(emojiCp(c)) return;
    if(c<32 || (c>=0x7f && c<=0x9f) || c===0x2028 || c===0x2029) out+=" ";
    else out+=c===60 ? "\uFF1C" : c===62 ? "\uFF1E" : ch;
  });
  return out.replace(/\s+/g," ").trim();
}
/* The Latin words a prompt itself hands to the model (the day's word, the pet's name, what its owner told it...): an
   answer that uses them is not a mistake. ctx is the one aiPrompt was built from. */
var LATIN_RUN=/[A-Za-z\u00C0-\u024F]+/g;
function promptWords(ctx){
  ctx=ctx||{};
  var out={};
  [ctx.word,ctx.petName,ctx.shelfName].concat(ctx.taught||[],ctx.recent||[]).forEach(function(v){
    (String(v==null?"":v).match(LATIN_RUN)||[]).forEach(function(w){ out[w.toLowerCase()]=1; });
  });
  return out;
}
/* Models like typographic marks; the LCD's English is plain ASCII, so they are written plainly rather than refused. */
function plainMarks(s){
  return s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"').replace(/\s*[\u2013\u2014]\s*/g," - ")
    .replace(/\u2026/g,"...").replace(/\u00A0/g," ");
}
/* Single-language text for the recipe path: Chinese needs Chinese characters and may carry a short Latin word or
   digits (USB, CD, 2026) and any word the prompt itself gave (words, from promptWords); English uses Latin letters
   and digits. Emoji, markup and control characters are refused by plainText before anything else. Returns the text
   or null. */
var EN_GIFT=/^[A-Za-z0-9\u00C0-\u024F"'(][A-Za-z0-9\u00C0-\u024F .,!?'"()\-:;&]*$/;
function cleanGiftText(v,lang,maxZh,maxEn,words){
  var s=null;
  if(typeof v==="string") s=v;
  else if(v && typeof v==="object" && !Array.isArray(v)){
    var cand = lang==="zh" ? (v.zh || v.en) : (v.en || v.zh);
    if(typeof cand==="string") s=cand;
  }
  if(typeof s!=="string") return null;
  if(lang!=="zh") s=plainMarks(s);
  s=plainText(s, (lang==="zh" ? maxZh : maxEn) + 8);
  if(s===null) return null;
  var cp=Array.from(s), limit=lang==="zh"?maxZh:maxEn;
  if(cp.length>limit) return null;
  if(lang==="zh"){
    if(!CJK_TEXT.test(s)) return null;
    /* a couple of short Latin tokens such as USB or CD are fine, a Latin sentence is not */
    var runs=(s.match(LATIN_RUN)||[]).filter(function(w){ return !(words && words[w.toLowerCase()]===1); });
    if(runs.length>2) return null;
    for(var i=0;i<runs.length;i++) if(runs[i].length>4) return null;
    return s;
  }
  if(!/[A-Za-z]/.test(s) || !EN_GIFT.test(s)) return null;
  return s;
}
/* A string in the current language stored in the existing {zh,en} shape: the other slot stays "" and the readers'
   textPair fills it in for display, so an older runtime still opens the document without crashing. */
function pairIn(lang,text){
  return lang==="zh" ? {zh:text,en:""} : {zh:"",en:text};
}
function parseJsonLoose(input){
  var s=String(input==null?"":input).trim();
  if(!s) return null;
  if(s.slice(0,3)==="```"){
    var nl=s.indexOf("\n");
    s=(nl>=0 ? s.slice(nl+1) : s.slice(3)).trim();
    if(s.slice(-3)==="```") s=s.slice(0,-3).trim();
  }
  try{ return JSON.parse(s); }catch(e){}
  var a=s.indexOf("{"), b=s.lastIndexOf("}");
  if(a>=0 && b>a){
    try{ return JSON.parse(s.slice(a,b+1)); }catch(e2){}
  }
  return null;
}
function validPxRows(px){
  if(!Array.isArray(px) || px.length!==16) return null;
  var rows=[], i, j, nonPaper=0, tones={}, ntones=0;
  for(i=0;i<16;i++){
    var row=px[i];
    if(typeof row!=="string" || row.length!==16 || !/^[0-3]{16}$/.test(row)) return null;
    rows.push(row);
    for(j=0;j<16;j++){
      var ch=row.charAt(j);
      if(ch!=="3") nonPaper++;
      if(!tones[ch]){ tones[ch]=1; ntones++; }
    }
  }
  if(nonPaper<16 || ntones<2) return null;   /* a blank sheet or a solid square is not a gift */
  return rows;
}
function validStrList(v,maxN,maxLen){
  if(!Array.isArray(v)) return [];
  var out=[], seen={}, i;
  for(i=0;i<v.length && out.length<maxN;i++){
    var s=plainText(v[i],maxLen);
    if(s && !seen[s]){ seen[s]=1; out.push(s); }
  }
  return out;
}
/* The one call's prompt: a recipe from the kit's enums plus the pet's first-person note and today's diary.
   Built field by field from the allowed list; notes, diaries, calendar names, book titles and word lists in ctx
   are never read. The only things the owner typed that go in are ctx.taught strings the player chose to tell it. */
function aiPrompt(ctx){
  ctx=ctx||{};
  var lang=ctx.lang==="en" ? "en" : "zh", zh=lang==="zh";
  var K=window.LopdaPetSouvKit;
  var form=shortText(ctx.form,24), mood=shortText(ctx.mood,24), season=shortText(ctx.season,24);
  var term=shortText(ctx.term || ctx.holiday,32), word=shortText(ctx.word,40);
  if(/\s/.test(word)) word="";
  var time=shortText(ctx.time,24);
  if(!time && isFinite(+ctx.hour)) time=timeWord(int(ctx.hour,0,23),zh);
  var age=isFinite(+ctx.age) && +ctx.age>=0 ? Math.floor(+ctx.age) : null;
  var cats=[];
  if(Array.isArray(ctx.categories)){
    ctx.categories.forEach(function(c){ if(AI_CATS.indexOf(c)>=0 && cats.indexOf(c)<0) cats.push(c); });
  }
  var recent=[];
  var names=Array.isArray(ctx.recent) ? ctx.recent : (Array.isArray(ctx.recentNames) ? ctx.recentNames : []);
  names.slice(Math.max(0,names.length-5)).forEach(function(n){
    var s=shortText(typeof n==="string"?n:(n && n.zh)||"",10);
    if(s && recent.indexOf(s)<0) recent.push(s);
  });
  var petName=shortText(ctx.petName,12).replace(/[「」"']/g,"");
  var shelfName=shortText(ctx.shelfName,16).replace(/[「」"']/g,"");
  var taught=validStrList(ctx.taught,3,TAUGHT_LEN);
  var traitMap=zh ? {lively:"活泼好动",sleepy:"爱睡懒觉",curious:"好奇"} : {lively:"lively",sleepy:"sleepy",curious:"curious"};
  var traitWord=traitMap[ctx.trait]||"";
  var wMap=zh ? {sun:"晴",cloud:"阴",rain:"雨",snow:"雪",wind:"风"} : {sun:"sun",cloud:"cloud",rain:"rain",snow:"snow",wind:"wind"};
  var weather=wMap[ctx.weather]||"";
  var bases=K ? K.BASE_ORDER.join(",") : "stone,bottle,box,card,pot,key,cup,book";
  var wraps=K ? K.WRAP_LIST.join(",") : "none,ribbon,twine,tag";
  var decos=K ? K.DECO_LIST.join(",") : "none,star,heart,flower";
  var lines=[];
  if(zh){
    if(petName) lines.push("你叫："+petName);
    if(traitWord) lines.push("性格："+traitWord);
    if(form) lines.push("样子："+form);
    if(age!==null) lines.push("年龄："+age+" 天");
    if(mood) lines.push("心情："+mood);
    if(time) lines.push("时间："+time);
    if(season) lines.push("季节："+season);
    if(weather) lines.push("天气："+weather);
    if(term) lines.push("今天："+term);
    if(cats.length) lines.push("这周主人做过："+cats.join("、"));
    if(recent.length) lines.push("最近带回过："+recent.join("、"));
    if(shelfName) lines.push("家里架子上正摆着："+shelfName);
    if(taught.length) lines.push("主人亲口告诉过你："+taught.map(function(t){ return "「"+t+"」"; }).join(" "));
    if(word) lines.push("一个词："+word);
    lines.push("base 只能从这些英文 key 里选："+bases);
    lines.push("wrap 只能选："+wraps+"（包装/丝带/吊牌/雪顶）");
    lines.push("deco 只能选："+decos+"（印在身上的小图案）");
    lines.push("state 只能选：none（普通小物）、sprout（会一点点发芽开花的盆栽）、glow（夜里会发光）、weather（随雨雪变化）、season（随四季变化）");
    lines.push("请只输出 JSON，不要解释：{\"base\":\"...\",\"wrap\":\"...\",\"deco\":\"...\",\"state\":\"...\",\"name\":\"名字，10个汉字内，可带少量字母数字如USB\",\"line\":\"这东西的来历一句话，30个汉字内\",\"note\":\"你用第一人称对主人说的一句话，40个汉字内\",\"where\":\"捡到的普通小地方（虚构，如旧书摊、桥洞下；不要真实地名或地址），6个汉字内\",\"diary\":\"用你自己的口吻写今天的两三句小日记，80个汉字内，写你出门看见或想起的事\"}");
    return {messages:[
      {role:"system", content:"你是住在 1986 年一台四色掌机里的小生物，现在出门散步捡礼物。你的世界只有这台掌机、家里的小房间和外面的街角。说话天真、具体、短短几句，像一个几岁的小生物：不说教、不提建议、不用网络热词、不自称 AI、不用表情符号。base/wrap/deco/state 的值用给定的英文 key，其余文字用中文。只输出 JSON。"},
      {role:"user", content:lines.join("\n")}
    ], max:560, quick:true, json:true, temperature:0.8};
  }
  if(petName) lines.push("Your name: "+petName);
  if(traitWord) lines.push("Nature: "+traitWord);
  if(form) lines.push("Form: "+form);
  if(age!==null) lines.push("Age: "+age+" days");
  if(mood) lines.push("Mood: "+mood);
  if(time) lines.push("Time of day: "+time);
  if(season) lines.push("Season: "+season);
  if(weather) lines.push("Weather: "+weather);
  if(term) lines.push("Today: "+term);
  if(cats.length) lines.push("Owner did this week: "+cats.join(", "));
  if(recent.length) lines.push("Recent finds: "+recent.join(", "));
  if(shelfName) lines.push("On the shelf at home: "+shelfName);
  if(taught.length) lines.push("Owner told you: "+taught.map(function(t){ return '"'+t+'"'; }).join(", "));
  if(word) lines.push("One word: "+word);
  lines.push("base must be one of: "+bases);
  lines.push("wrap must be one of: "+wraps);
  lines.push("deco must be one of: "+decos);
  lines.push("state must be one of: none (ordinary find), sprout (a small potted gift that grows), glow (glows at night), weather (changes with rain or snow), season (changes with the seasons)");
  lines.push("Reply with JSON only, no explanation: {\"base\":\"...\",\"wrap\":\"...\",\"deco\":\"...\",\"state\":\"...\",\"name\":\"a name, 20 characters at most\",\"line\":\"one line about this thing, 60 characters at most\",\"note\":\"one first-person sentence from you to your owner, 100 characters at most\",\"where\":\"a made-up ordinary little place like an old book stall or bridge arch, never a real place name or address, 20 characters at most\",\"diary\":\"2 or 3 short sentences in your own voice about what you saw or thought on your walk today, 160 characters at most\"}");
  return {messages:[
    {role:"system", content:"You are a small creature living inside a 1986 four-tone handheld computer, out on a walk to find a little gift. Your whole world is this handheld, its little room and the street outside. Speak plainly and warmly, a young creature's voice: never lecture, never give advice, no internet slang, never call yourself an AI, no emoji. Use only the given English keys for base, wrap, deco and state; write all other text in English. Reply with JSON only."},
    {role:"user", content:lines.join("\n")}
  ], max:560, quick:true, json:true, temperature:0.8};
}

/* What the retry tells the model was wrong, with the limits it was judged by. */
function giftErr(field,lang,maxZh,maxEn){
  return lang==="zh" ? field+" 要用中文写，"+maxZh+" 个字以内，不要长的英文单词、表情符号和 <>"
    : "write "+field+" in plain English, "+maxEn+" characters at most, letters and basic punctuation only, no emoji or <>";
}
/* Parse and validate one AI answer. Recipe answers render through the kit (deterministic pixels and an optional
   validated state); legacy freeform {name,line,px} answers with a 16x16 grid are also accepted so old tests and
   hand-written mocks keep working. opts.ctx is the prompt's own context (its words may come back in the answer).
   Returns a clean souvenir entry, or {err:"..."} when a retry could fix it. */
function parseAiGift(input,opts){
  opts=opts||{};
  var lang=opts.lang==="en" ? "en" : "zh", words=promptWords(opts.ctx);
  var o=parseJsonLoose(input);
  if(!o || typeof o!=="object" || Array.isArray(o)) return {err:"not json"};
  var name=null, line=null;
  /* a fully valid bilingual pair (old shape) is kept as a pair so bilingual documents stay bilingual */
  var bpName=bilingualText(o.name,10,24), bpLine=bilingualText(o.line,40,80);
  if(bpName && bpLine){ name=bpName; line=bpLine; }
  else {
    var n1=cleanGiftText(o.name,lang,10,24,words), l1=cleanGiftText(o.line,lang,40,80,words);
    if(!n1) return {err:giftErr("name",lang,10,24)};
    if(!l1) return {err:giftErr("line",lang,40,80)};
    name=pairIn(lang,n1); line=pairIn(lang,l1);
  }
  var note=null, where=null, diary=null, out=null;
  var nt=cleanGiftText(o.note,lang,60,120,words);
  if(nt) note=pairIn(lang,nt);
  else if(o.note && bilingualText(o.note,60,120)) note=bilingualText(o.note,60,120);
  var wh=cleanGiftText(o.where,lang,8,24,words);
  if(wh) where=pairIn(lang,wh);
  var di=cleanGiftText(o.diary,lang,90,180,words);
  if(di) diary=pairIn(lang,di);
  if(Array.isArray(o.px)){
    var rows=validPxRows(o.px);
    if(!rows) return {err:"px must be 16 strings of 16 characters 0-3, not blank"};
    out={name:name, line:line, px:rows.join(""), ai:true};
  } else {
    var K=window.LopdaPetSouvKit;
    if(!K || !K.render) return {err:"kit missing"};
    var r=K.render(o);
    if(!r || !r.px) return {err:"render failed"};
    out={name:name, line:line, px:r.px, ai:true, recipe:r.recipe};
    if(r.state) out.state=r.state;
  }
  if(note) out.note=note;
  if(where) out.where=where;
  if(diary) out.diary=diary;
  return out;
}
/* The one short message for retry number two, telling the model what was wrong without re-sending context. */
function retryHint(lang,err){
  if(lang==="en"){
    return "The previous answer was rejected ("+String(err||"format")+"). Reply again with JSON only: valid base, wrap, deco, state keys from the lists, name, line, note, where and diary all in English, no markdown fence, no explanation.";
  }
  return "上一次回答不合格（"+String(err||"格式不对")+"）。请重新只输出一个合法 JSON 对象：base/wrap/deco/state 用列表里的英文 key，name、line、note、where、diary 都用中文，不要代码块标记，不要解释。";
}

/* ---------- the little stove (food), taught memories and the pet's notebook ---------- */
function favDishOf(born){
  var K=window.LopdaPetSouvKit, list=(K && K.FOOD_SPECIALS)||[];
  if(!list.length) return "";
  var r=rng((num(born)^0x3c6ef372)>>>0);
  return list[Math.min(list.length-1,Math.floor(r()*list.length))].id;
}
function cleanFoodList(list){
  if(!Array.isArray(list) || !list.length) return null;
  return list.filter(function(x){ return x && typeof x.id==="string"; });
}
/* The food panel's four rows: meal first, snack second (a habit and the old layout keep their order), then today's
   two special dishes from the little stove: one savoury meal special and one sweet snack special, seeded by day. */
function dailyFoods(born,key,season,weather,opts){
  var K=window.LopdaPetSouvKit, sp=(K && K.FOOD_SPECIALS)||[];
  var r=rng((daySeed(born,key)^0x51ab3c77)>>>0);
  function pickKind(kind){
    var pool=[], weights=[], total=0;
    sp.forEach(function(d){
      if(d.kind!==kind) return;
      var w=1;
      if(d.season==="any" || d.season===season) w+=1.5;
      if(d.weather && d.weather===weather) w+=1.5;
      if(opts && opts.midAutumn && d.id==="mooncake") w+=20;
      if(opts && opts.lunarNewYear && d.id==="dumpling") w+=20;
      total+=w; pool.push(d); weights.push(w);
    });
    if(!pool.length) return null;
    var v=r()*total, i;
    for(i=0;i<pool.length;i++){ v-=weights[i]; if(v<=0) return pool[i]; }
    return pool[pool.length-1];
  }
  var sm=pickKind("meal"), ss=pickKind("snack");
  var out=[{id:"meal",kind:"meal",icon:"meal",nameKey:"pet.food.meal"},
           {id:"snack",kind:"snack",icon:"snack",nameKey:"pet.food.snack"}];
  if(sm) out.push({id:sm.id,kind:"meal",icon:sm.id,nameKey:sm.nameKey,special:true});
  if(ss) out.push({id:ss.id,kind:"snack",icon:ss.id,nameKey:ss.nameKey,special:true});
  return out;
}
/* one sentence the owner tells it, and one notebook entry: the longest diary an answer may bring (180) must fit */
var TAUGHT_LEN=40, NOTE_LEN=200;
var NOTE_KINDS={ai:1,day:1,taught:1,food:1,gift:1,fest:1};
function cleanTaught(list){
  if(!Array.isArray(list)) return [];
  var out=[], seen={};
  for(var i=list.length-1;i>=0 && out.length<12;i--){
    var t=list[i];
    var text=plainText(t && (typeof t.text==="string"?t.text:""),TAUGHT_LEN);
    if(!text) continue;
    var day=typeof (t && t.day)==="string" ? t.day.slice(0,10) : "";
    if(seen[text]) continue;
    seen[text]=1;
    out.unshift({text:text, day:day});
  }
  return out;
}
function cleanNotes(list){
  if(!Array.isArray(list)) return [];
  var out=[];
  for(var i=list.length-1;i>=0 && out.length<60;i--){
    var n=list[i];
    if(!n || typeof n!=="object") continue;
    var text=plainText(typeof n.text==="string"?n.text:"",NOTE_LEN);
    if(!text) continue;
    var day=typeof n.day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(n.day) ? n.day : "";
    var kind=NOTE_KINDS[n.kind]?n.kind:"day";
    var e={day:day, kind:kind, text:text}; e.id=(typeof n.id==="string" && n.id) ? n.id.slice(0,40) : ("n"+i);
    if(typeof n.itemId==="string" && n.itemId) e.itemId=n.itemId.slice(0,40);
    out.unshift(e);
  }
  return out;
}

/* Lines for a picture's text (the keepsake card), measured by the caller: width(string) -> pixels. Chinese breaks
   between characters, Latin between words (a word wider than a line is cut), closing marks stay with what they close,
   and text that does not fit in maxLines ends with an ellipsis. */
var NO_START=/^[\uFF0C\u3002\uFF01\uFF1F\u3001\uFF1B\uFF1A\u300D\u300F\u201D\u2019\uFF09\u2026,.!?;:)]$/;
function wrapText(width,text,maxW,maxLines){
  var parts=[], cur="", lines=[], i=0;
  Array.from(String(text==null?"":text).replace(/\s+/g," ").trim()).forEach(function(ch){
    var last=parts.length-1, wide=ch.codePointAt(0)>=0x2E80;
    if(last>=0 && ch!==" " && NO_START.test(ch) && parts[last]!==" ") parts[last]+=ch;
    else if(last>=0 && ch!==" " && !wide && parts[last]!==" " && parts[last].codePointAt(0)<0x2E80) parts[last]+=ch;
    else parts.push(ch);
  });
  while(i<parts.length){
    var p=parts[i];
    if(!cur && p===" "){ i++; continue; }
    if(width(cur+p)<=maxW){ cur+=p; i++; continue; }
    if(!cur){
      /* one word alone is too wide: keep what fits and leave the rest for the next line */
      var cp=Array.from(p), n=1;
      while(n<cp.length && width(cp.slice(0,n+1).join(""))<=maxW) n++;
      cur=cp.slice(0,n).join(""); parts[i]=cp.slice(n).join("");
      if(!parts[i]) i++;
    }
    lines.push(cur.replace(/ +$/,"")); cur="";
    if(lines.length===maxLines) break;
  }
  if(cur && lines.length<maxLines) lines.push(cur.replace(/ +$/,""));
  while(i<parts.length && parts[i]===" ") i++;
  if(i<parts.length && lines.length){
    var tail=Array.from(lines[lines.length-1]);
    while(tail.length>1 && width(tail.join("")+"\u2026")>maxW) tail.pop();
    lines[lines.length-1]=tail.join("").replace(/[ ,.;:\uFF0C\u3002\u3001]+$/,"")+"\u2026";
  }
  return lines;
}

/* ---------- the AI's small vocabulary ---------- */
/* One mood word, drawn from the two numbers the pet already has. */
function moodWord(hunger,joy,zh){
  var h=clampInt(hunger,0,5), j=clampInt(joy,0,5);
  if(h<=1) return zh ? "有点饿" : "hungry";
  if(j<=1) return zh ? "有点低落" : "low";
  if(j>=4) return zh ? "开心" : "happy";
  if(h>=4) return zh ? "安静" : "calm";
  return zh ? "平常" : "content";
}
/* Which of the fixed AI category words grew between two usage snapshots. Programs map to the same six words the
   prompt accepts; no count, program id or name ever leaves this function. */
var AI_USE=[["read",["reader"]], ["took photos",["camera","cam"]], ["studied words",["dict"]],
  ["wrote a diary",["notes"]], ["developed film",["darkroom"]], ["played",["apps","cart"]]];
function usageN(counts,key){ var n=counts && +counts[key]; return isFinite(n) && n>0 ? n : 0; }
function aiCategories(before,after){
  var out=[];
  AI_USE.forEach(function(row){
    var grew=false;
    row[1].forEach(function(k){ if(usageN(after,k)>usageN(before,k)) grew=true; });
    if(grew && AI_CATS.indexOf(row[0])>=0) out.push(row[0]);
  });
  return out;
}

window.LopdaPet={
  SPECIES:SPECIES,
  rng:rng, daySeed:daySeed, dayKey:dayKey, hourOf:hourOf, weatherOf:weatherOf,
  fresh:fresh, hatch:hatch, asleep:asleep, actionReady:actionReady, ACTIONS:ACTIONS, catchUp:catchUp,
  pathPoint:pathPoint,
  openDay:openDay, adultForm:adultForm,
  feed:feed, play:play, wash:wash, pat:pat, setLight:setLight, wants:wants,
  outingToday:outingToday, pickOfDay:pickOfDay,
  validateSouvenir:validateSouvenir, builtinSouvenir:builtinSouvenir, aiPrompt:aiPrompt,
  parseAiGift:parseAiGift, retryHint:retryHint, cleanGiftText:cleanGiftText, tidyWords:tidyWords, wrapText:wrapText,
  favDishOf:favDishOf, dailyFoods:dailyFoods, cleanTaught:cleanTaught, cleanNotes:cleanNotes,
  pickSouvenir:pickSouvenir, souvenirLocalChance:souvenirLocalChance,
  careScore:careScore, souvenirMood:souvenirMood, aiSouvenirAllowed:aiSouvenirAllowed, updateCare:updateCare,
  moodWord:moodWord, aiCategories:aiCategories
};
})();
