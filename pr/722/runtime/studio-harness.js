/*
 * Lo-PDA runtime: the executor behind the tape machine's AI co-editor (docs/design/studio.md section 12.19.6). Each step
 * asks for one small JSON object, checks it, and sends a rejected answer back with the reason; a new song is planned,
 * laid from local tools and given melodies step by step, and an edit is a short loop of tool calls whose results go back
 * to the model. The model never writes a whole song at once, so a fast, small model can still produce something playable.
 *
 *   LopdaStudioHarness.skeleton({text, ask, rand, now, onStage}) -> job
 *   LopdaStudioHarness.edit({song, focus, text, ask, onStage})   -> job
 *   job: a Promise of {reply, ops, draft, song}; job.stop() stops the current ask and rejects with code "stopped"
 *   ask(messages) -> a Promise of the answer text, with .stop()
 *   onStage({id, n, of, vars}) -> progress; ids: card, plan, lay, melody, listen, read, edit, check
 *
 * ask errors (network, a busy line) pass through unchanged. A step that is still unreadable after MAX_RETRY rewrites
 * rejects with code "unreadable" and the stage id. A tool or apply failure is our bug, not the model's, so it rejects
 * with code "tools".
 *
 * No DOM, no LP; Node tests run a scripted ask through the whole pipeline.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var K=window.LopdaStudioCritic, TH=window.LopdaStudioTheory, AI=window.LopdaStudioAI, P=window.LopdaStudioPrompts, ST=window.LopdaStudioStyles,
    T=window.LopdaStudioTools, E=window.LopdaStudioEdit, S=window.LopdaSong, SCORE=window.LopdaScore;

var MAX_RETRY=2, MAX_TURNS=5, CHORD_STYLES=["triad","seventh","rich"];
/* the AI's own budget stays at 16 patterns, whatever the format now holds (12.22) */
var AI_PATTERNS=16;
var SECTIONS=["intro","verse","pre","chorus","bridge","outro"];

function plain(x){ return !!x && typeof x==="object" && Object.prototype.toString.call(x)==="[object Object]"; }
function int(n){ return typeof n==="number" && isFinite(n) && Math.floor(n)===n; }
function num(n){ return typeof n==="number" && isFinite(n); }
/* The model addresses patterns by number (0-15 in the prompts), so a name that is not the old letter carries its
   number: "C2 (34)". A tape of plain A-P patterns reads exactly as before (12.22). */
function label(song,i){
  var name=S.patName(song,i);
  return i<16 && name===S.defaultPatName(i) ? name : name+" ("+i+")";
}
function cut(s,n){
  var a=Array.from(String(s==null?"":s));
  return a.length>n ? a.slice(0,n).join("") : a.join("");
}
function harnessError(code,stage,message){
  var e=new Error(message||code);
  e.code=code;
  if(stage!=null) e.stage=stage;
  return e;
}
function toolsError(message){ return harnessError("tools",null,message); }
function stoppedError(){ return harnessError("stopped",null,"stopped"); }

/* A progress callback belongs to the screen, not to the job: a broken one must not cancel the music. */
function stage(onStage,id,n,of,vars){
  if(!onStage) return;
  try{ onStage({id:id,n:n,of:of,vars:vars||{}}); }catch(e){}
}

/* The job is the promise itself, with stop() beside it. stop() settles the job at once, so a late answer or a later
   step cannot resolve or ask anything. */
function job(ask,runner){
  var c={stopped:false,settled:false,current:null,ask:ask,resolve:null,reject:null};
  var p=new Promise(function(resolve,reject){ c.resolve=resolve; c.reject=reject; });
  function fail(err){
    if(c.settled) return;
    c.settled=true;
    c.reject(err);
  }
  p.stop=function(){
    if(c.settled) return;
    c.stopped=true;
    if(c.current && typeof c.current.stop==="function"){
      try{ c.current.stop(); }catch(e){}
    }
    fail(stoppedError());
  };
  Promise.resolve().then(function(){ return runner(c); }).then(function(value){
    if(c.settled) return;
    c.settled=true;
    c.resolve(value);
  }, fail);
  return p;
}

/* A dropped line is not the model's fault and costs the steps already done if it ends the job (owner, 2026-10-30):
   a timeout, no network, a busy or failing server or an empty answer is asked again after a pause, AUTO_RETRY times
   in a row; then the screen asks the user (o.onTrouble) whether to keep trying, and only a "no" ends the job. A wrong
   key or no credit cannot get better by waiting, so it ends at once. */
var AUTO_RETRY=3, RETRY_WAIT=[2000,5000,10000], RETRYABLE={timeout:1, offline:1, server:1, busy:1, empty:1, http:1};

function askOnce(c,messages){
  var tries=0;
  function attempt(){
    return askRaw(c,messages).then(null,function(err){
      var code=err && err.code;
      if(c.stopped || code==="stopped" || !RETRYABLE[code]) throw err;
      tries++;
      if(tries<=AUTO_RETRY){
        stage(c.onStage,"retry",tries,AUTO_RETRY,{why:code});
        return pause(c,RETRY_WAIT[tries-1]).then(attempt);
      }
      if(!c.onTrouble) throw err;
      stage(c.onStage,"trouble",tries-1,AUTO_RETRY,{why:code});
      return Promise.resolve(c.onTrouble(err)).then(function(again){
        if(!again || c.stopped) throw c.stopped ? stoppedError() : err;
        tries=0;
        return attempt();
      });
    });
  }
  return attempt();
}

function pause(c,ms){
  return new Promise(function(resolve,reject){
    (c.later||setTimeout)(function(){ if(c.stopped) reject(stoppedError()); else resolve(); },ms);
  });
}

function askRaw(c,messages){
  return new Promise(function(resolve,reject){
    if(c.stopped){ reject(stoppedError()); return; }
    var a;
    try{ a=c.ask(messages); }
    catch(e){ reject(e); return; }
    c.current=a;
    Promise.resolve(a).then(function(text){
      if(c.current===a) c.current=null;
      if(c.stopped){ reject(stoppedError()); return; }
      resolve(text);
    }, function(err){
      if(c.current===a) c.current=null;
      if(c.stopped){ reject(stoppedError()); return; }
      reject(err);
    });
  });
}

/* One step: ask, extract, check. A rejected answer is sent back with the model's own words and the reason, at most
   MAX_RETRY times; a network error is not a rewrite and goes straight out. Resolves {value, raw} so a caller can append
   the raw answer to the next turn. */
function step(c,messages,check,stageId){
  var rewrites=0;
  function again(msgs){
    if(c.stopped) return Promise.reject(stoppedError());
    return askOnce(c,msgs).then(function(text){
      var obj=AI.extract(text), r;
      if(obj && obj.error) r={error:obj.error};
      else{
        try{ r=check(obj); }
        catch(e){ r={error:"could not check the answer"}; }
      }
      if(r && !r.error) return {value:r.value, raw:String(text==null?"":text)};
      if(rewrites>=MAX_RETRY)
        return Promise.reject(harnessError("unreadable",stageId,"unreadable: "+(r && r.error || "not the expected object")));
      rewrites++;
      return again(msgs.concat([
        {role:"assistant",content:String(text==null?"":text)},
        {role:"user",content:P.reject(r && r.error || "not the expected object")}
      ]));
    });
  }
  return again(messages);
}

/* Run tools in order and apply each one's ops at once: a failed call leaves the working copy untouched. */
function applyTool(song,call){
  var r=T.run(song,call), a;
  if(r.error) throw toolsError(String(call.tool||"tool")+": "+r.error);
  a=E.apply(song,r.ops);
  if(!a.song) throw toolsError(String(call.tool||"tool")+": "+(a.error||"did not apply"));
  return a.song;
}

/* The edit layer's refusal in words a model can act on: which operation, and what about it. */
function applyWhy(a,ops){
  var op=ops && typeof a.at==="number" ? ops[a.at] : null;
  var what={value:"a value is out of range or the wrong type", unknown:"unknown op", track:"unknown track", full:"the chain is full",
    validate:"the result is not a valid song", op:"not an operation", many:"more than 64 operations"}[a.error]||String(a.error||"invalid edit");
  return what+(op ? " in operation "+(a.at+1)+" "+JSON.stringify(op).slice(0,120) : "")+(a.detail ? " ("+a.detail+")" : "");
}

/* The harmony check over the patterns some operations touched: "" when they stay in the key (12.20.9). A key or
   scale change re-reads every pattern, since it moves every chord. */
function keyIssues(song,ops,named){
  var ps=[], seen={}, i, o, all=false, why;
  for(i=0;i<ops.length;i++){
    o=ops[i];
    if(o.op==="setKey" || o.op==="setScale") all=true;
    if(int(o.pattern) && !seen["$"+o.pattern]){ seen["$"+o.pattern]=true; ps.push(o.pattern); }
    if(o.op==="copyPattern" && int(o.to) && !seen["$"+o.to]){ seen["$"+o.to]=true; ps.push(o.to); }
  }
  /* and a beat the grid could not draw: 16ths and triplets at once (12.26) */
  for(i=0;i<ps.length;i++){ why=S.mixedBeat(song,ps[i]); if(why) return "pattern "+label(song,ps[i])+": "+why; }
  if(!TH) return "";
  why=TH.songIssues(song,all ? null : ps,named);
  return why.length ? why.slice(0,3).join("; ") : "";
}

/* ---------- the plan ---------- */
/* a bar's chords: one, or a pair that changes on beat 3 (12.29) */
function barChords(x){ return Array.isArray(x) ? x : [x]; }
/* how long a song may last, and how often a section may come round at once: a still piece (12.31) has time */
var SECONDS={song:[75,150], still:[60,240]}, TURNS={song:2, still:4};
/* o.named: the chords the request names. They are asked for once; a second answer without them stands, since the words
   may have been read wrongly. */
function planCheck(obj,cards,rolls,o){
  var named=o && o.named || [], still=obj && obj.still===true, turns=still ? TURNS.still : TURNS.song, span=still ? SECONDS.still : SECONDS.song, probe, used2={};
  var bpm, sections, order, seen={}, lens={}, total=0, chain=0, seconds;
  var i, j, s, id, e, used={};
  if(!plain(obj)) return {error:"reply with one JSON object"};
  bpm=obj.bpm; sections=obj.sections; order=obj.order;
  /* card 0: the request names its own style, so no card is used and the plan chooses everything (owner, 2026-10-31:
     "classical" drew a blues card) */
  if(!int(obj.card) || obj.card<0 || obj.card>cards) return {error:"card must be 0 (your own style) or 1-"+cards};
  if(obj.card===0 && (typeof obj.style!=="string" || !obj.style.trim() || Array.from(obj.style.trim()).length>24))
    return {error:"with card 0 write style: a short name for the style in the user's language (at most 24 characters)"};
  if(obj.scale!=null && !S.SCALES[obj.scale])
    return {error:"scale must be one of "+Object.keys(S.SCALES).join(", ")+" (or left out)"};
  if(obj.key!=null && (!int(obj.key) || obj.key<0 || obj.key>11)) return {error:"key must be 0-11 (C=0) or left out"};
  if(obj.chordStyle!=null && CHORD_STYLES.indexOf(obj.chordStyle)<0) return {error:"chordStyle must be one of "+CHORD_STYLES.join(", ")};
  if(obj.kit!=null && S.KIT_CHOICES.indexOf(obj.kit)<0) return {error:"kit must be one of "+S.KIT_CHOICES.join(", ")};
  if(obj.swing!=null && (!num(obj.swing) || obj.swing<S.SWING_MIN || obj.swing>S.SWING_MAX))
    return {error:"swing must be "+S.SWING_MIN+"-"+S.SWING_MAX+" or left out"};
  if(obj.voices!=null){
    if(!plain(obj.voices)) return {error:"voices must be {\"bass\":..., \"chords\":..., \"melody\":...}"};
    for(var vt in obj.voices){
      if(!Object.prototype.hasOwnProperty.call(obj.voices,vt)) continue;
      if(!S.VOICE_CHOICES[vt]) return {error:"voices: unknown track '"+vt+"'; use bass, chords, melody"};
      if(S.VOICE_CHOICES[vt].indexOf(obj.voices[vt])<0) return {error:"voices."+vt+" must be one of "+S.VOICE_CHOICES[vt].join(", ")};
    }
  }
  if(!num(bpm) || bpm<S.BPM_MIN || bpm>S.BPM_MAX)
    return {error:"bpm must be "+S.BPM_MIN+"-"+S.BPM_MAX};
  if(!Array.isArray(sections) || !sections.length) return {error:"sections must be a non-empty list"};
  for(i=0;i<sections.length;i++){
    s=sections[i];
    if(!plain(s)) return {error:"section "+i+" must be an object"};
    id=s.id;
    if(typeof id!=="string" || SECTIONS.indexOf(id)<0)
      return {error:"unknown section id '"+String(id)+"'; use "+SECTIONS.join(", ")};
    if(seen["$"+id]) return {error:"section ids must be unique: '"+id+"' appears twice"};
    seen["$"+id]=true;
    if(!probe){
      probe=S.newSong(0);
      var base=rolls && int(obj.card) ? rolls[Math.max(0,obj.card-1)] : null;
      probe.key=obj.key!=null ? obj.key : base ? base.key : 0;
      probe.scale=obj.scale||(obj.card===0 || !base ? "major" : base.scale);
    }
    if(!Array.isArray(s.chords) || s.chords.length<1 || s.chords.length>4)
      return {error:"section '"+id+"': chords must be 1-4 entries, one per bar"};
    s.laid=[];
    for(j=0;j<s.chords.length;j++){
      var pair=barChords(s.chords[j]), h, one;
      if(pair.length<1 || pair.length>2) return {error:"section '"+id+"' bar "+(j+1)+": one chord, or a pair [a,b] for two in the bar"};
      var cr=T.run(probe,{tool:"chords",pattern:0,roots:pair});
      if(cr.error) return {error:"section '"+id+"' bar "+(j+1)+": "+cr.error};
      /* a name becomes a degree of the key here, once, so nothing after this has to read names */
      pair=pair.map(function(x){ return int(x) ? x : T.chordRoot(x,probe); });
      /* a chord off the key is refused with the chords this key does allow (12.20.9), unless the user named it */
      for(h=0;h<pair.length;h++){
        one=pair[h];
        if(int(one)) continue;
        var pitches=S.chordNotes(probe,one.root,one.q,one.acc);
        used2[pitches[0]%12+(one.q||"")]=true;
        var why=TH && rolls ? TH.chordIssue(probe,one.root,one.q,one.acc,named) : "";
        if(why) return {error:"section '"+id+"' bar "+(j+1)+": "+why};
      }
      s.laid.push(pair.length>1 ? pair : pair[0]);
    }
    if(s.drums!=null && s.groove==null){
      var tried=T.run(S.newSong(0),{tool:"groove",pattern:0,steps:s.drums});
      if(tried.error) return {error:"section '"+id+"': "+tried.error};
    } else if(s.groove!=="none" && (typeof s.groove!=="string" || !ST.GROOVES[s.groove]))
      return {error:"section '"+id+"': unknown groove '"+String(s.groove)+"'; use one of "+Object.keys(ST.GROOVES).join(", ")+", or write drums"};
    if(s.strum!=null && s.strum!=="none" && T.CHORD_RHYTHMS.indexOf(s.strum)<0)
      return {error:"section '"+id+"': strum must be one of "+T.CHORD_RHYTHMS.join(", ")+" or none"};
    if(s.imitate!=null && typeof s.imitate!=="boolean") return {error:"section '"+id+"': imitate must be true or false"};
    if(s.end!=null && s.end!=="stop" && s.end!=="fill" && s.end!=="none") return {error:"section '"+id+"': end must be fill, stop or none"};
    if(s.imitate && !s.melody) return {error:"section '"+id+"': imitate needs melody true (the bass imitates the melody's motif)"};
    if(Array.isArray(s.bass)){
      var br=T.run(S.newSong(0),{tool:"bass",pattern:0,steps:s.bass});
      if(br.error) return {error:"section '"+id+"': "+br.error};
    } else if(typeof s.bass!=="string" || !ST.BASS[s.bass])
      return {error:"section '"+id+"': unknown bass rhythm '"+String(s.bass)+"'; use one of "+Object.keys(ST.BASS).join(", ")+", or write [[step, velocity, move], ...]"};
    if(!int(s.energy) || s.energy<0 || s.energy>2)
      return {error:"section '"+id+"': energy must be 0, 1 or 2"};
    /* a whole note a bar under a verse or chorus is what made the songs drag: it is for intros, outros and ballads */
    if(s.melody && s.energy>=1 && s.bass==="whole" && !still)
      return {error:"section '"+id+"': a whole-note bass drags under a melody; use half, pulse, eighths, walk, boom, syncopated or alberti"};
    if(typeof s.melody!=="boolean")
      return {error:"section '"+id+"': melody must be true or false"};
    lens["$"+id]=s.chords.length;
    total+=s.chords.length;
  }
  if(total>AI_PATTERNS)
    return {error:"the plan uses "+total+" patterns; at most "+AI_PATTERNS};
  if(!Array.isArray(order) || !order.length) return {error:"order must list the sections"};
  for(i=0;i<order.length;i++){
    e=order[i];
    if(!Array.isArray(e) || e.length<2) return {error:"each order entry must be [section id, repeats]"};
    id=e[0];
    if(typeof id!=="string" || !seen["$"+id])
      return {error:"order names an unknown section '"+String(id)+"'"};
    /* two in a row at most: a section played four times running is what made the owner's tapes a loop (12.20.10) */
    if(!int(e[1]) || e[1]<1 || e[1]>turns) return {error:"repeats in order must be 1-"+turns+"; list a section again later in order instead"};
    used["$"+id]=true;
    chain+=lens["$"+id]*e[1];
  }
  for(i=0;i<sections.length;i++){
    if(!used["$"+sections[i].id])
      return {error:"section '"+sections[i].id+"' never plays in order"};
  }
  if(chain>S.SONG_MAX) return {error:"the chain is "+chain+" slots; at most "+S.SONG_MAX};
  seconds=chain*240/bpm;
  /* 75-150 s: the owner found two and a half minutes of a handheld's tape drag (2026-10-31) */
  if(seconds<span[0]) return {error:"the song is "+Math.round(seconds)+" s; add sections so it is "+span.join("-")+" s"};
  if(seconds>span[1]) return {error:"the song is "+Math.round(seconds)+" s; cut repeats so it is "+span.join("-")+" s"};
  var lack=o && !o.asked ? named.filter(function(n){ return !used2[n.pc+n.q]; }) : [];
  if(lack.length){
    o.asked=true;
    return {error:"the request names "+named.map(function(n){ return n.name; }).join(", ")+"; the plan leaves out "+
      lack.map(function(n){ return n.name; }).join(", ")+". Build it on the chords asked for, written by name"};
  }
  /* Keep only the fields the rest of the pipeline uses: a model's extra keys must not leak into the song or a prompt. */
  var kept=[];
  for(i=0;i<sections.length;i++){
    s=sections[i];
    kept.push({id:s.id,chords:s.laid,groove:s.drums!=null && s.groove==null ? null : s.groove,
      drums:s.drums!=null && s.groove==null ? s.drums : null,strum:s.strum||"hold",imitate:s.imitate===true,end:s.end||(still ? "none" : ""),
      energy:s.energy,bass:s.bass,melody:s.melody,patterns:[]});
  }
  var keptOrder=[];
  for(i=0;i<order.length;i++) keptOrder.push([order[i][0],order[i][1]]);
  return {value:{card:obj.card, still:still, named:named, style:typeof obj.style==="string" ? obj.style.trim() : "", scale:obj.scale||"", chordStyle:obj.chordStyle||"triad", key:obj.key, kit:obj.kit||"", swing:obj.swing, voices:obj.voices||{},
    name:typeof obj.name==="string" && obj.name.trim() ? obj.name.trim() : "Tape4",
    bpm:bpm, sections:kept, order:keptOrder}};
}

function sectionById(plan,id){
  var i;
  for(i=0;i<plan.sections.length;i++) if(plan.sections[i].id===id) return plan.sections[i];
  return null;
}

/* The chain expanded into one section id per bar: it says both which bars get a fill and what each melody follows. */
function chainSections(plan){
  var out=[], i, j;
  for(i=0;i<plan.order.length;i++)
    for(j=0;j<plan.order[i][1];j++) out.push(plan.order[i][0]);
  return out;
}

/* One bar's chord call: a bare degree gets the scale's own chord in the plan's chord style (12.20.8); two chords in a
   bar ring, whatever the section strums, since a strum pattern has one chord to play. */
function layChords(song,plan,s,p,entry){
  var roots=barChords(entry).map(function(c){
    var q=int(c) ? T.diatonicQ(song,c,plan.chordStyle) : null;
    return q ? {root:c, q:q} : c;
  });
  return {tool:"chords",pattern:p,roots:roots,rhythm:s.strum==="none" || roots.length>1 ? "hold" : s.strum};
}

function laySong(roll,plan,now){
  var song=S.newSong(now), r, i, j, k, s, p, fill, follows={}, seq=chainSections(plan);
  song.key=roll.key; song.scale=roll.scale; song.swing=roll.swing; song.tape=roll.tape; song.kit=roll.kit;
  song.bpm=plan.bpm; song.name=cut(plan.name,S.NAME_MAX);
  /* the sound the plan chose (12.20): a kit and a voice per track, over the card's defaults */
  if(plan.kit) song.kit=plan.kit;
  if(num(plan.swing)) song.swing=Math.round(plan.swing*100)/100;
  for(var vt in plan.voices) if(Object.prototype.hasOwnProperty.call(plan.voices,vt)) song=S.setTrackVoice(song,vt,plan.voices[vt]);
  /* newSong carries one demo bar so the editor is never blank; a planned song starts empty. */
  r=E.apply(song,[{op:"clearPattern",pattern:0}]);
  if(!r.song) throw toolsError("clearPattern: "+(r.error||"did not apply"));
  song=r.song;
  k=0;
  for(i=0;i<plan.sections.length;i++){
    s=plan.sections[i];
    s.patterns=[];
    for(j=0;j<s.chords.length;j++){ s.patterns.push(k); k++; }
  }
  /* A section heard more than once gets a second last bar, while the 16 patterns last: the melody ends the other way
     and the drums fill, so the second hearing answers the first instead of copying it (12.20.10). */
  var heard={};
  for(i=0;i<seq.length;i++) heard["$"+seq[i]]=(heard["$"+seq[i]]||0)+1;
  for(i=0;i<plan.sections.length;i++){
    s=plan.sections[i];
    s.alt=-1;
    if(heard["$"+s.id]>=2 && s.melody && !plan.still && k<AI_PATTERNS){ s.alt=k; k++; }
  }
  for(i=0;i+1<seq.length;i++) if(seq[i]!==seq[i+1]) follows["$"+seq[i]]=true;
  for(i=0;i<plan.sections.length;i++){
    s=plan.sections[i];
    for(j=0;j<s.patterns.length;j++){
      p=s.patterns[j];
      fill=!!follows["$"+s.id] && j===s.patterns.length-1 && s.end!=="none" && s.end!=="stop";
      song=applyTool(song,layChords(song,plan,s,p,s.chords[j]));
      song=applyTool(song,s.drums ? {tool:"groove",pattern:p,steps:s.drums,energy:s.energy,fill:fill}
        : {tool:"groove",pattern:p,style:s.groove,energy:s.energy,fill:fill});
      song=applyTool(song,Array.isArray(s.bass) ? {tool:"bass",pattern:p,steps:s.bass} : {tool:"bass",pattern:p,rhythm:s.bass});
      /* no chord pad: the bass and the melody still follow the chord, which is why it was laid first (12.20.11) */
      if(s.strum==="none") song=applyTool(song,{tool:"ops",ops:[{op:"clearTrack",pattern:p,track:"chords"}]});
    }
    if(s.alt>=0){
      song=applyTool(song,layChords(song,plan,s,s.alt,s.chords[s.patterns.length-1]));
      song=applyTool(song,s.drums ? {tool:"groove",pattern:s.alt,steps:s.drums,energy:s.energy,fill:true}
        : {tool:"groove",pattern:s.alt,style:s.groove,energy:s.energy,fill:true});
      song=applyTool(song,Array.isArray(s.bass) ? {tool:"bass",pattern:s.alt,steps:s.bass} : {tool:"bass",pattern:s.alt,rhythm:s.bass});
      if(s.strum==="none") song=applyTool(song,{tool:"ops",ops:[{op:"clearTrack",pattern:s.alt,track:"chords"}]});
    }
  }
  var chain=[], times={};
  for(i=0;i<plan.order.length;i++){
    s=sectionById(plan,plan.order[i][0]);
    for(j=0;j<plan.order[i][1];j++){
      times["$"+s.id]=(times["$"+s.id]||0)+1;
      for(k=0;k<s.patterns.length;k++)
        chain.push(k===s.patterns.length-1 && s.alt>=0 && times["$"+s.id]%2===0 ? s.alt : s.patterns[k]);
    }
  }
  song=applyTool(song,{tool:"chain",song:chain});
  /* the sections keep their names on the tape (12.28): the song screen shows them, and the next request can say "the chorus" */
  for(i=0;i<plan.sections.length;i++){
    s=plan.sections[i]; r=partName(s.id);
    if(!r) continue;
    for(j=0;j<s.patterns.length;j++) song=S.setPart(song,s.patterns[j],r);
    if(s.alt>=0) song=S.setPart(song,s.alt,r);
  }
  return song;
}
/* the model names its sections itself: "verse 2", "pre-chorus", "hook" */
function partName(id){
  var t=String(id||"").toLowerCase();
  if(/^pre/.test(t)) return "pre";
  if(/chorus|hook|drop|refrain/.test(t)) return "chorus";
  if(/intro/.test(t)) return "intro";
  if(/outro|coda|end/.test(t)) return "outro";
  if(/bridge|break|solo/.test(t)) return "bridge";
  if(/verse|theme|^a\d*$/.test(t)) return "verse";
  return "";
}

/* ---------- the melody ---------- */
/* The machine writes no melody notes of its own: 12.20.10's phrase writer was removed with the quick commands
   (owner, 2026-10-31). */
/* a bar's chord for the melody and the critic; a pair carries its second half as `then` */
function barSpec(song,plan,entry){
  var pair=barChords(entry), a=chordSpec(song,plan,pair[0]);
  if(pair.length<2) return a;
  return {root:a.root, q:a.q, acc:a.acc, then:chordSpec(song,plan,pair[1])};
}
function chordSpec(song,plan,c){
  if(!int(c)) return c;
  var q=T.diatonicQ(song,c,plan.chordStyle);
  return q ? {root:c, q:q} : {root:c};
}

/* a bar for the bass track: replace the bar's bass with these notes (degrees count from the bass's own tonic) */
function bassOps(p,notes){
  var ops=[{op:"clearTrack",pattern:p,track:"bass"}], i, n, o;
  for(i=0;i<notes.length;i++){
    n=notes[i];
    o={op:"setNote",pattern:p,track:"bass",step:n[0],deg:Math.max(-3,Math.min(9,n[1])),vel:n[2]};
    if(n[3] && n[2]>0) o.acc=n[3];
    ops.push(o);
  }
  return ops;
}

/* The melody, one ask per section: the model writes the notes, may develop its own bars with repeat / sequence /
   invert / rest, and the critic (studio-critic.js) sends it back with what to fix. Notes off the key are refused
   every time; taste is advice, asked at most twice, and the third answer stands (12.20.13). If the line fails
   anyway, the job ends as unreadable: the machine writes no notes of its own (owner, 2026-10-31). */
function melodyCheck(song,s,specs,others,tries,plan){
  return function(obj){
    var r=melodyRead(song,s,specs,others,obj,plan||{});
    tries.n++;
    if(r.bars && (!tries.best || r.advice.length<tries.best.advice.length)) tries.best=r;
    /* the last answer may break a rule an earlier one kept: the best playable one stands, not the last (12.29) */
    if(tries.n>MAX_RETRY) return tries.best ? {value:tries.best.bars} : r;
    if(r.error) return r;
    /* a second rewrite costs the player as much as the first, so it is asked only while a good deal is still wrong */
    if(r.advice.length>(tries.n>1 ? 1 : 0)) return {error:"a teacher's notes: "+r.advice.slice(0,3).join("; ")};
    return {value:tries.best.bars};
  };
}
function melodyRead(song,s,specs,others,obj,plan){
    var ex, k, tried=song, issues=[];
    if(!plain(obj)) return {error:"reply with {\"bars\":[...]}"};
    ex=K.expand(obj.bars);
    if(ex.error) return {error:ex.error};
    if(ex.bars.length!==specs.length) return {error:"write exactly "+specs.length+" bar"+(specs.length===1?"":"s")+", one per chord"};
    for(k=0;k<ex.bars.length;k++){
      var tr=T.run(tried,{tool:"melody",pattern:s.patterns[k],notes:ex.bars[k]});
      if(tr.error) return {error:"bar "+(k+1)+": "+tr.error};
      var ap=E.apply(tried,tr.ops);
      if(!ap.song) return {error:"bar "+(k+1)+" cannot be written: "+applyWhy(ap,tr.ops)};
      tried=ap.song;
      var mixed=S.mixedBeat(tried,s.patterns[k]);
      if(mixed) issues.push("bar "+(k+1)+": "+mixed);
      if(TH) issues=issues.concat(TH.patternIssues(tried,s.patterns[k],plan.named).map(function(m){ return m.replace(/pattern [A-P] /,"bar "+(k+1)+" "); }));
    }
    if(issues.length) return {error:issues.slice(0,3).join("; ")};
    return {bars:ex.bars, advice:K.review(song,ex.bars,specs,others,s.id,plan.still)};
}

function melodyRun(c,song,plan,roll,text,onStage,rand){
  var list=[], written=[], i, idx=0, tri=false, deals;
  for(i=0;i<plan.sections.length;i++) if(plan.sections[i].melody){
    list.push(plan.sections[i]);
    if(ST.GROOVES[plan.sections[i].groove] && ST.GROOVES[plan.sections[i].groove].tri) tri=true;
  }
  /* the dice's exercise for each section, so two songs, and two sections, do not start from the same habit (12.29) */
  deals=plan.still ? ST.stillBriefs(rand,list.length) : ST.briefs(rand,list.length,tri);
  function finish(s,specs,bars){
    var k;
    for(k=0;k<bars.length;k++) song=applyTool(song,{tool:"melody",pattern:s.patterns[k],notes:bars[k]});
    /* imitation: the bass answers each melody bar a bar later and lower, its weighty notes moved onto the chord it
       now sounds over, so the two lines are a small canon in the harmony (12.20.11) */
    if(s.imitate && specs.length>1){
      for(k=1;k<bars.length;k++)
        song=applyTool(song,{tool:"ops",ops:bassOps(s.patterns[k],K.fitToChord(song,bars[k-1],specs[k],-3,9))});
    }
    if(s.alt>=0){
      song=applyTool(song,{tool:"melody",pattern:s.alt,notes:K.endOtherWay(song,bars[bars.length-1],specs[specs.length-1])});
      /* the second hearing ends with the band stopping on beat 3 (12.20.12) */
      song=applyTool(song,{tool:"stop",pattern:s.alt});
    }
    if(s.end==="stop") song=applyTool(song,{tool:"stop",pattern:s.patterns[s.patterns.length-1]});
    written.push({id:s.id, bars:bars});
  }
  function next(){
    if(idx>=list.length) return Promise.resolve(song);
    var s=list[idx], at=idx, specs, names=[], k, tries={n:0};
    idx++;
    specs=s.chords.map(function(x){ return barSpec(song,plan,x); });
    for(k=0;k<specs.length;k++){
      var halves=[specs[k]].concat(specs[k].then ? [specs[k].then] : []);
      names.push(halves.map(function(h){
        var cn=S.chordName(song,h.root,h.q,h.acc);
        return {chord:cn ? cn.name : "?", tones:T.chordToneText(song,h), colour:T.colourText(song,h)};
      }));
    }
    stage(onStage,"melody",at+1,list.length,{section:s.id});
    var msgs=P.melody({text:text, style:P.lang(text)==="Chinese"?roll.card.zh:roll.card.en,
      keyName:S.NAMES[song.key], scale:song.scale, bpm:song.bpm, section:s.id, energy:s.energy, bars:names,
      brief:deals[at], still:plan.still, range:sectionRange(song,s.id),
      before:written.map(function(w){ return w.id+": "+JSON.stringify(w.bars); }).join("\n")});
    return step(c,msgs,melodyCheck(song,s,specs,written,tries,plan),"melody").then(function(ans){
      finish(s,specs,ans.value);
      return next();
    });
  }
  return next();
}

/* Where a section's tune should live, in degrees: a chorus above the verse is half of what makes it a chorus. */
var RANGES={intro:[-1,6], verse:[-2,5], pre:[0,7], chorus:[3,10], bridge:[0,9], outro:[-2,5]};
function sectionRange(song,id){
  var r=RANGES[id]||[-1,8], n=S.SCALES[song.scale].length;
  return [Math.round(r[0]*n/7), Math.round(r[1]*n/7)];
}

/* ---------- the listen-back ---------- */
function listenCheck(obj,song,named){
  var work=song, i, call, r, a;
  if(!plain(obj)) return {error:"reply with one JSON object"};
  if(typeof obj.reply!=="string" || !obj.reply.trim())
    return {error:"reply must be a non-empty sentence for the user"};
  if(Array.from(obj.reply.trim()).length>120) return {error:"reply must be at most 120 characters"};
  if(!Array.isArray(obj.calls)) return {error:"calls must be a list of tool calls"};
  if(obj.calls.length>8) return {error:"at most 8 calls"};
  for(i=0;i<obj.calls.length;i++){
    call=obj.calls[i];
    if(!plain(call) || typeof call.tool!=="string")
      return {error:"call "+(i+1)+": give a tool name"};
    if(call.tool==="chain" || call.tool==="set" || call.tool==="read")
      return {error:"call "+(i+1)+": the "+call.tool+" tool is not allowed here"};
    r=T.run(work,call);
    if(r.error) return {error:"call "+(i+1)+" ("+call.tool+") failed: "+r.error};
    a=E.apply(work,r.ops);
    if(!a.song)
      return {error:"call "+(i+1)+" ("+call.tool+") did not apply: "+applyWhy(a,r.ops)};
    var off=keyIssues(a.song,r.ops,named);
    if(off) return {error:"call "+(i+1)+" ("+call.tool+"): "+off};
    work=a.song;
  }
  return {value:{reply:obj.reply.trim(),song:work}};
}

/* ---------- a new song ---------- */
function skeleton(o){
  o=o||{};
  var text=o.text==null?"":String(o.text);
  var rand=typeof o.rand==="function"?o.rand:Math.random;
  var now=num(o.now)?o.now:Date.now();
  return job(o.ask,function(c){
    c.onStage=o.onStage; c.onTrouble=o.onTrouble; c.later=o.later;
    /* Card 1 is the dice's pick, for a vague request ("a skeleton"); every other card follows with its own key, so a
       request that names a mood or a style can take the card that fits it. */
    var rolls=[ST.roll(rand)], zh=P.lang(text)==="Chinese", roll, cardName, i;
    for(i=0;i<ST.CARDS.length;i++) if(ST.CARDS[i].id!==rolls[0].card.id) rolls.push(ST.rollCard(rand,ST.CARDS[i]));
    stage(o.onStage,"plan",1,1,{});
    /* the chords the user named, and the key they sit in: worked out here, so a small model need not (12.31) */
    var named=S.chordsIn(text), home=TH ? TH.keyFor(named) : null, asked={named:named}, still=false;
    var planMsgs=P.plan({
      text:text, named:named.map(function(n){ return n.name; }), home:home, cards:rolls.map(function(x){
        return {name:zh?x.card.zh:x.card.en, keyName:S.NAMES[x.key], scale:x.scale, bpm:x.card.bpm,
          grooves:x.grooves, bass:x.bass, form:ST.FORMS[x.form] ? ST.FORMS[x.form].order.join(" ") : ""};
      }),
      harmony:ST.harmony(rand),
      allGrooves:Object.keys(ST.GROOVES), allBass:Object.keys(ST.BASS)
    });
    return step(c,planMsgs,function(obj){ return planCheck(obj,rolls.length,rolls,asked); },"plan").then(function(ans){
      var plan=ans.value, song;
      still=plan.still;
      if(plan.card===0){
        /* the plan's own style: the dice give only the key (a fresh one each time); the rest is neutral unless the
           plan set it */
        roll={card:{id:"own", zh:plan.style, en:plan.style}, key:rolls[0].key, scale:"major", swing:0.5, tape:1, kit:"soft",
          grooves:[], bass:[], form:""};
      } else roll=rolls[plan.card-1];
      if(plan.scale) roll.scale=plan.scale;
      if(plan.key!=null) roll.key=plan.key;
      cardName=zh?roll.card.zh:roll.card.en;
      stage(o.onStage,"card",1,1,{card:cardName,own:plan.card===0,key:S.NAMES[roll.key],scale:roll.scale,bpm:plan.bpm});
      stage(o.onStage,"lay",1,1,{});
      song=laySong(roll,plan,now);
      return melodyRun(c,song,plan,roll,text,o.onStage,rand);
    }).then(function(song){
      stage(o.onStage,"listen",1,1,{});
      var msgs=P.listen({text:text,overview:AI.overview(song),still:still});
      return step(c,msgs,function(obj){ return listenCheck(obj,song,named); },"listen").then(function(ans){
        var final=ans.value.song;
        return {reply:ans.value.reply,draft:true,
          ops:[{op:"replaceSong",song:final}],song:final,card:roll.card};
      });
    });
  });
}

/* ---------- an edit to the current song ---------- */
function editCheck(obj,may){
  var opts, none=!!obj && obj.none===true;
  if(!plain(obj)) return {error:"reply with one JSON object"};
  if(typeof obj.ask==="string" && obj.ask.trim()){
    if(!may.ask) return {error:"you cannot ask now; choose the likelier meaning and make the calls"};
    opts=(Array.isArray(obj.options)?obj.options:[]).filter(function(x){ return typeof x==="string" && x.trim(); });
    if(opts.length<2) return {error:"a question needs options, 2 or 3 short answers"};
    return {value:{calls:[],done:true,reply:"",none:true,ask:cut(obj.ask.trim(),120),options:opts.slice(0,3).map(function(x){ return cut(x.trim(),40); })}};
  }
  if(!Array.isArray(obj.calls)) return {error:"calls must be a list"};
  if(obj.calls.length>12) return {error:"at most 12 calls per turn"};
  if(typeof obj.done!=="boolean") return {error:"done must be true or false"};
  if(obj.done && typeof obj.reply!=="string") return {error:"reply must be a string when done is true"};
  /* "done" over a song nothing touched: the sentence would tell the user of a change that is not there */
  if(obj.done && !none && !obj.calls.length && !may.changed) return {error:"nothing has changed yet; make the calls, or add \"none\":true and say why in the reply"};
  return {value:{calls:obj.calls,done:obj.done,reply:typeof obj.reply==="string"?obj.reply.trim():"",none:none}};
}

function runCalls(song,calls,scope,base,named){
  var work=song, ops=[], lines=[], failed=false, read=false, i, call, n, r, a, off;
  for(i=0;i<calls.length;i++){
    n=i+1; call=calls[i];
    if(!plain(call) || typeof call.tool!=="string"){
      lines.push(n+" error: give a tool name");
      failed=true;
      continue;
    }
    if(call.tool==="read"){
      if(!int(call.pattern) || call.pattern<0 || call.pattern>=S.PATTERNS_MAX){
        lines.push(n+" error: read: use a pattern number 0-15");
        failed=true;
        continue;
      }
      read=true;
      lines.push(n+" read "+label(work,call.pattern)+": "+AI.patternView(work,call.pattern));
      continue;
    }
    r=T.run(work,call);
    if(r.error){
      lines.push(n+" error: "+r.error);
      failed=true;
      continue;
    }
    a=E.apply(work,r.ops);
    if(!a.song){
      lines.push(n+" error: "+call.tool+" did not apply: "+applyWhy(a,r.ops));
      failed=true;
      continue;
    }
    off=keyIssues(a.song,r.ops,named) || E.outside(base||song,a.song,scope);
    if(off){
      lines.push(n+" error: "+off);
      failed=true;
      continue;
    }
    work=a.song;
    ops=ops.concat(r.ops);
    lines.push(n+" ok");
  }
  return {song:work,ops:ops,lines:lines,failed:failed,read:read};
}

/* what the edit has done so far, counted here and not told by the model */
function changedLine(a,b){
  var d=E.diff(a,b), out=d.tracks.map(function(t){ return t.id+" in "+t.patterns.slice(0,8).map(function(p){ return label(b,p); }).join(", ")+" ("+t.n+" notes)"; });
  if(d.chain) out.push("the chain");
  return out.concat(d.set).join("; ") || "nothing";
}
function historyText(list){
  return (list||[]).slice(-3).map(function(h){
    return "- \""+cut(String(h.text||""),160)+"\" -> "+(h.used==="yes"?"used":h.used==="some"?"partly used":"not used")+(h.reply?": "+cut(String(h.reply),120):"");
  }).join("\n");
}

/* o.scope {patterns, tracks, name}: what may change; o.history [{text, reply, used}]: the last requests on this tape;
   o.base with o.song: go on from a preview, the scope and the counting still against the tape it came from; o.answer
   {ask, text}: the reply to a question of ours. Resolves {reply, ops, song, draft} or {ask, options}. */
function edit(o){
  o=o||{};
  var text=o.text==null?"":String(o.text), song=o.song, base=o.base||o.song, onStage=o.onStage, scope=o.scope||null;
  return job(o.ask,function(c){
    c.onStage=o.onStage; c.onTrouble=o.onTrouble; c.later=o.later;
    var work=song, allOps=[], turn=1, named=S.chordsIn(text), pats=scope && scope.patterns;
    var notes=pats && pats.length<=4 ? pats.map(function(p){ return AI.patternView(song,p); }).join("\n") : "";
    var msgs=P.edit({text:text,overview:AI.overview(song),focus:o.focus,song:song,scope:scope,notes:notes,history:historyText(o.history),answer:o.answer});
    function again(){
      if(c.stopped) return Promise.reject(stoppedError());
      if(turn===1) stage(onStage,"read",1,MAX_TURNS,{});
      else stage(onStage,"edit",turn,MAX_TURNS,{turn:turn});
      var may={ask:turn===1 && !o.answer && !o.noAsk, changed:allOps.length>0};
      return step(c,msgs,function(x){ return editCheck(x,may); },turn===1?"read":"edit").then(function(ans){
        if(ans.value.ask) return {ask:ans.value.ask,options:ans.value.options,reply:"",ops:[],draft:false,song:song};
        var res=runCalls(work,ans.value.calls,scope,base,named), note;
        work=res.song;
        allOps=allOps.concat(res.ops);
        if(!res.failed && !res.read && ans.value.done){
          stage(onStage,"check",1,1,{});
          if(!S.validate(work).song) throw toolsError("the edited song does not validate");
          return {reply:ans.value.reply,ops:allOps,draft:false,song:work};
        }
        /* The fifth turn is the last: return what already landed. The model's sentence was about more than that. */
        if(turn>=MAX_TURNS) return {reply:"",cut:true,ops:allOps,draft:false,song:work};
        note="RESULTS\n"+(res.lines.length?res.lines.join("\n"):"(no calls)")+"\nCHANGED so far: "+changedLine(song,work)+"\n\nContinue.";
        if(res.failed) note+=" Fix the failed calls.";
        msgs=msgs.concat([
          {role:"assistant",content:ans.raw},
          {role:"user",content:note}
        ]);
        turn++;
        return again();
      });
    }
    return again();
  });
}

/* A single transcription and one corrected pass. The final pass may keep readable bars and report what was lost. */
function readScore(o){
  o=o||{};
  var now=num(o.now)?o.now:Date.now(), onStage=o.onStage, text=o.text==null?"":String(o.text), images=o.images,
    note=o.note==null?"":String(o.note).trim(), opts=note?{notes:true}:undefined;
  return job(o.ask,function(c){
    c.onStage=onStage; c.onTrouble=o.onTrouble; c.later=o.later;
    var messages=P.score({text:text,images:images,note:note}), firstObj=null, lastObj=null;
    function inspect(answer){
      var obj=AI.extract(answer), checked, made, reason, at;
      if(!obj || obj.error) return {answer:answer,obj:null,reason:"not one JSON object"};
      try{
        checked=SCORE.check(obj,opts);
        if(!checked.error){
          made=SCORE.toSong(obj,now,opts);
          if(made.song) return {answer:answer,obj:obj,made:made};
          checked=made;
        }
      }catch(e){
        return {answer:answer,obj:obj,reason:"could not check the answer"};
      }
      reason=checked.error==="key"?'key: write the 1= key as a note name like "G", "Bb" or "F#m"':
        checked.error==="pick"?"pick: 8 characters of R 3 5 8 -, the first not -, or null":
        checked.error==="shift"?"shift: a whole number of semitones from -12 to 12":(checked.error||"invalid score");
      at=checked.at;
      if(at){
        if(typeof at.bar==="number") reason+=" at bar "+(at.bar+1);
        if(typeof at.beat==="number") reason+=" beat "+(at.beat+1);
      }
      return {answer:answer,obj:obj,reason:reason};
    }
    stage(onStage,"score");
    return askOnce(c,messages).then(function(first){
      var res=inspect(first);
      if(res.made) return {song:res.made.song,lost:res.made.lost,bars:res.made.song.song.length};
      firstObj=res.obj;
      stage(onStage,"score",2,2,{});
      return askOnce(c,messages.concat([
        {role:"assistant",content:String(first==null?"":first)},
        {role:"user",content:P.reject(res.reason)}
      ])).then(function(second){
        var retry=inspect(second), fallback;
        if(retry.made) return {song:retry.made.song,lost:retry.made.lost,bars:retry.made.song.song.length};
        lastObj=retry.obj||firstObj;
        if(lastObj){
          try{
            fallback=SCORE.toSong(lastObj,now,{lenient:true,notes:!!note});
            if(fallback.song) return {song:fallback.song,lost:fallback.lost,bars:fallback.song.song.length};
          }catch(e){}
        }
        throw harnessError("unreadable","score","unreadable");
      });
    });
  });
}

/* No guessing from the words whether a request wants a new song or an edit: the AI page has a button for each and the
   user's press decides (decisions.md section 57). The guesser read "请在这首曲子上加和弦和贝斯" as a new song (owner, 2026-11-21). */
window.LopdaStudioHarness={skeleton:skeleton, edit:edit, readScore:readScore, MAX_RETRY:MAX_RETRY, MAX_TURNS:MAX_TURNS, AUTO_RETRY:AUTO_RETRY};
})();
