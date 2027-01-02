/*
 * Lo-PDA runtime: the four-track tape machine's edit operations (docs/design/studio.md section 12.16). A small,
 * validated language shared by the AI assistant, the local quick commands and (later) the piano roll: an operation
 * names one musical change, never a whole new song. apply() is pure and atomic: either every operation lands on a valid
 * v1 song, or the input is returned unchanged with an error.
 *
 *   LopdaStudioEdit.apply(song, [{op:"setBpm", value:96}, ...]) -> {song, ops} | {song, error, at}
 *
 * Steps are 0-based 16th steps, or a triplet's place between them (5.33, studio-song.js stepTick), patterns 0-15 (A-P), degrees are the grid's scale degrees, velocities and volumes are
 * 0..1. The operations are deliberately the ones the screens already understand; a track's notes are re-tied by the
 * song helpers, so an edit cannot leave a broken length. setChain replaces the whole song chain (1-96 slots naming
 * patterns 0-15) and fills in any pattern it names that does not exist yet. No DOM, no LP: Node tests run it.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var S=window.LopdaSong;

function plain(x){ return !!x && typeof x==="object" && Object.prototype.toString.call(x)==="[object Object]"; }
function int(n){ return typeof n==="number" && isFinite(n) && Math.floor(n)===n; }
function num(n){ return typeof n==="number" && isFinite(n); }
function has(x,k){ return Object.prototype.hasOwnProperty.call(x,k); }
function copy(x){ return JSON.parse(JSON.stringify(x)); }
function fail(code,at,detail){ return {error:code, at:at, detail:detail||""}; }
function clamp(n,lo,hi){ return Math.max(lo,Math.min(hi,n)); }

var NOTE_TRACKS=["bass","chords","melody"], ALL_TRACKS=["drums","bass","chords","melody"];
var CHORD_KEYS=["drums"].concat(NOTE_TRACKS);  /* the editable tracks; the voice track is not here yet */

function apply(song, ops){
  var out=copy(song), applied=0, i, op, r, at;
  if(!Array.isArray(ops)) return fail("ops",0);
  if(ops.length>64) return fail("many",0);
  for(i=0;i<ops.length;i++){
    op=ops[i]; at=i;
    if(!plain(op) || typeof op.op!=="string") return fail("op",at);
    r=one(out,op,at);
    if(r && r.error) return r;
    out=r.song;
    applied++;
  }
  r=S.validate(out);
  if(!r.song) return fail("validate",applied,r.error);
  return {song:r.song, ops:applied};
}

function one(song,op,at){
  var v, p, tr, step, list, next, id;
  switch(op.op){
    case "setBpm":
      if(!num(op.value)) return fail("value",at);
      song.bpm=S.clampBpm(op.value); return {song:song};
    case "bpm":
      if(!num(op.delta)) return fail("value",at);
      song.bpm=S.clampBpm(song.bpm+op.delta); return {song:song};
    case "setSwing":
      if(!num(op.value)) return fail("value",at);
      song.swing=Math.round(clamp(op.value,S.SWING_MIN,S.SWING_MAX)*100)/100; return {song:song};
    case "swing":
      if(!num(op.delta)) return fail("value",at);
      return one(song,{op:"setSwing",value:song.swing+op.delta},at);
    case "setKey":
      if(!int(op.value) || op.value<0 || op.value>11) return fail("value",at);
      song.key=op.value; return {song:song};
    case "setScale":
      if(typeof op.value!=="string" || !S.SCALES[op.value]) return fail("value",at);
      song.scale=op.value; return {song:song};
    case "setTape":
      if(!num(op.value)) return fail("value",at);
      song.tape=clamp(Math.round(op.value),0,S.TAPE_MAX); return {song:song};
    case "tape":
      if(!num(op.delta)) return fail("value",at);
      return one(song,{op:"setTape",value:song.tape+op.delta},at);
    case "setName":
      if(typeof op.value!=="string" || op.value.length>40*2 || Array.from(op.value).length>40) return fail("value",at);
      song.name=op.value; return {song:song};
    case "setKit":
      if(S.KIT_CHOICES.indexOf(op.value)<0) return fail("value",at);
      song.kit=op.value; return {song:song};
    case "setVoice":
      if(!Object.prototype.hasOwnProperty.call(S.VOICE_CHOICES,op.track)) return fail("track",at);
      if(typeof op.value!=="string" || S.VOICE_CHOICES[op.track].indexOf(op.value)<0) return fail("value",at);
      return {song:S.setTrackVoice(song,op.track,op.value)};
    case "setTrackVolume":
      if(ALL_TRACKS.indexOf(op.track)<0 || !num(op.value) || !trackOf(song,op.track)) return fail("track",at);
      return mix(song,op.track,{vol:op.value},at);
    case "trackVol":
      if(ALL_TRACKS.indexOf(op.track)<0 || !num(op.delta)) return fail("track",at);
      tr=trackOf(song,op.track);
      if(!tr) return fail("track",at);
      return mix(song,op.track,{vol:clamp((typeof tr.vol==="number"?tr.vol:1)+op.delta,0,1)},at);
    case "setTrackMute":
      if(ALL_TRACKS.indexOf(op.track)<0 || typeof op.mute!=="boolean" || !trackOf(song,op.track)) return fail("track",at);
      return mix(song,op.track,{mute:op.mute},at);
    case "setDrum":
      if(!int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX || S.DRUMS.indexOf(op.drum)<0 ||
         S.stepTick(op.step)===null) return fail("value",at);
      if(typeof op.on!=="undefined" && typeof op.on!=="boolean") return fail("value",at);
      next=S.setDrum(song,op.pattern,op.drum,op.step,op.on!==false,op.vel);
      return {song:next};
    case "setNote":
      if(NOTE_TRACKS.indexOf(op.track)<0 || !int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX ||
         S.stepTick(op.step)===null || !int(op.deg)) return fail("value",at);
      if(op.track==="chords" && (op.deg<0 || op.deg>6)) return fail("value",at);
      if(typeof op.vel!=="undefined" && (!num(op.vel) || op.vel<0 || op.vel>1)) return fail("value",at);
      var extra={}, hasExtra=false;
      if(op.track==="chords"){
        if(op.q!=null){ if(typeof op.q!=="string") return fail("value",at); extra.q=op.q; hasExtra=true; }
        if(op.acc!=null){ if(op.acc!==-1 && op.acc!==1) return fail("value",at); extra.acc=op.acc; hasExtra=true; }
        if(op.gate!=null || op.orn!=null) return fail("value",at);
      } else {
        if(op.acc!=null){ if(op.acc!==-1 && op.acc!==1) return fail("value",at); extra.acc=op.acc; hasExtra=true; }
        if(op.gate!=null){ if(!num(op.gate) || op.gate<0.1 || op.gate>1) return fail("value",at); extra.gate=op.gate; hasExtra=true; }
        if(op.orn!=null){
          if(op.orn!=="slide" && op.orn!=="vib") return fail("value",at);
          if(op.orn==="vib" && op.track==="bass") return fail("value",at);
          extra.orn=op.orn; hasExtra=true;
        }
        if(op.q!=null) return fail("value",at);
      }
      if(op.vel===0){
        if(hasExtra) return fail("value",at);
        next=S.setRest(song,op.pattern,op.track,S.stepTick(op.step)); return {song:next};
      }
      next=S.setNote(song,op.pattern,op.track,S.stepTick(op.step),op.deg,op.vel,hasExtra?extra:undefined);
      return {song:next};
    case "setNoteExtra":
      if(NOTE_TRACKS.indexOf(op.track)<0 || !int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX ||
         S.stepTick(op.step)===null) return fail("value",at);
      next=S.noteAt(song,op.pattern,op.track,S.stepTick(op.step));
      if(!next) return fail("value",at);
      var patch={}, any=false, nonNull=false;
      if(op.track==="chords"){
        if(has(op,"q")){ if(op.q!==null && typeof op.q!=="string") return fail("value",at); patch.q=op.q; any=true; if(op.q!==null) nonNull=true; }
        if(has(op,"acc")){ if(op.acc!==null && op.acc!==-1 && op.acc!==1) return fail("value",at); patch.acc=op.acc; any=true; if(op.acc!==null) nonNull=true; }
        if(has(op,"gate") || has(op,"orn")) return fail("value",at);
      } else {
        if(has(op,"acc")){ if(op.acc!==null && op.acc!==-1 && op.acc!==1) return fail("value",at); patch.acc=op.acc; any=true; if(op.acc!==null) nonNull=true; }
        if(has(op,"gate")){ if(op.gate!==null && (!num(op.gate) || op.gate<0.1 || op.gate>1)) return fail("value",at); patch.gate=op.gate; any=true; if(op.gate!==null) nonNull=true; }
        if(has(op,"orn")){
          if(op.orn!==null && op.orn!=="slide" && op.orn!=="vib") return fail("value",at);
          if(op.orn==="vib" && op.track==="bass") return fail("value",at);
          patch.orn=op.orn; any=true; if(op.orn!==null) nonNull=true;
        }
        if(has(op,"q")) return fail("value",at);
      }
      if(!any) return fail("value",at);
      /* a rest has no optional fields; removing fields that are not there is a harmless no-op */
      if(S.isRest(next)) return nonNull ? fail("value",at) : {song:song};
      next=S.setNoteExtra(song,op.pattern,op.track,S.stepTick(op.step),patch);
      return {song:next};
    case "setRest":
      if(NOTE_TRACKS.indexOf(op.track)<0 || !int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX ||
         S.stepTick(op.step)===null) return fail("value",at);
      next=S.setRest(song,op.pattern,op.track,S.stepTick(op.step));
      return {song:next};
    case "removeNote":
      if(NOTE_TRACKS.indexOf(op.track)<0 || !int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX ||
         S.stepTick(op.step)===null) return fail("value",at);
      next=S.removeNote(song,op.pattern,op.track,S.stepTick(op.step));
      return {song:next};
    case "clearTrack":
      if(ALL_TRACKS.indexOf(op.track)<0 || !int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX) return fail("value",at);
      next=S.clearTrack(song,op.pattern,op.track);
      return {song:next};
    case "clearPattern":
      if(!int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX) return fail("value",at);
      song=S.clearTrack(song,op.pattern,"drums");
      song=S.clearTrack(song,op.pattern,"bass");
      song=S.clearTrack(song,op.pattern,"chords");
      song=S.clearTrack(song,op.pattern,"melody");
      return {song:song};
    case "copyPattern":
      if(!int(op.from) || !int(op.to) || op.from<0 || op.from>=S.PATTERNS_MAX || op.to<0 || op.to>=S.PATTERNS_MAX) return fail("value",at);
      if(!song.patterns || !song.patterns[op.from]) return fail("value",at);
      next=S.copyPattern(song,op.from,op.to);
      return {song:next};
    case "setSlot":
      if(!int(op.slot) || !int(op.pattern) || !Array.isArray(song.song) || op.slot<0 || op.slot>=song.song.length || op.pattern<0 || op.pattern>=S.PATTERNS_MAX) return fail("value",at);
      next=S.setSlot(song,op.slot,op.pattern);
      return {song:next};
    case "addSlot":
      if(!int(op.pattern) || op.pattern<0 || op.pattern>=S.PATTERNS_MAX) return fail("value",at);
      if(!Array.isArray(song.song) || song.song.length>=S.SONG_MAX) return fail("full",at);
      next=S.addSlot(song,op.pattern);
      return {song:next};
    case "insertSlot":
      if(!int(op.at) || !int(op.pattern) || !Array.isArray(song.song) || op.at<0 || op.at>song.song.length || op.pattern<0 || op.pattern>=S.PATTERNS_MAX) return fail("value",at);
      if(song.song.length>=S.SONG_MAX) return fail("full",at);
      next=S.insertSlot(song,op.at,op.pattern);
      return {song:next};
    case "removeSlot":
      if(!int(op.at) || !Array.isArray(song.song) || op.at<0 || op.at>=song.song.length) return fail("value",at);
      if(song.song.length<=1) return fail("value",at);
      next=S.removeSlot(song,op.at);
      return {song:next};
    case "setChain":
      if(!Array.isArray(op.song) || op.song.length<1 || op.song.length>S.SONG_MAX) return fail("value",at);
      for(v=0;v<op.song.length;v++) if(!int(op.song[v]) || op.song[v]<0 || op.song[v]>=S.PATTERNS_MAX) return fail("value",at);
      next=op.song.slice();
      /* an empty bar is better than a chain slot that points nowhere: the screens and the player both expect every
         named pattern to exist */
      for(v=0;v<next.length;v++) if(!Array.isArray(song.patterns) || !song.patterns[next[v]]) song=S.ensurePattern(song,next[v]);
      song.song=next;
      return {song:song};
    case "replaceSong":
      if(!plain(op.song)) return fail("value",at);
      next=S.validate(op.song);
      if(!next.song) return fail("song",at,next.error);
      return {song:copy(next.song)};
    default:
      return fail("unknown",at,op.op);
  }
}

function trackOf(song,id){
  var i;
  for(i=0;i<song.tracks.length;i++) if(song.tracks[i] && song.tracks[i].id===id) return song.tracks[i];
  return null;
}

function mix(song,track,patch,at){
  var next=S.setTrackMix(song,track,patch);
  /* setTrackMix refuses an unchanged unknown track by returning a copy; we already checked the id, so only a broken
     value can leave it unchanged. Either way the value is validated here once more. */
  if(typeof patch.vol!=="undefined" && (!num(patch.vol) || patch.vol<0 || patch.vol>1)) return fail("value",at);
  return {song:next};
}

/* A preview made of several model turns can hold more than one call's 64 operations (an edit that rewrote nine bars
   came to 86). Applied in pieces of 64 on one working copy: still all or nothing for the caller. */
function applyAll(song, ops){
  var out=song, i, r;
  if(!Array.isArray(ops)) return fail("ops",0);
  if(!ops.length) return apply(song,ops);
  for(i=0;i<ops.length;i+=64){
    r=apply(out,ops.slice(i,i+64));
    if(r.error) return {error:r.error, at:i+r.at, detail:r.detail||"", song:song};
    out=r.song;
  }
  return {song:out, ops:ops.length};
}

/* What differs between two tapes, for a person: which tracks and in which patterns, how many notes, which settings. A
   note counts once whether it was added, taken away or changed. */
function diff(a,b){
  var out={tracks:[], set:[], chain:false}, ids=["drums","bass","chords","melody"], i, p, n, max, t;
  function key(x){ return [x.t,x.key||"",x.vel===0 ? "r" : x.deg==null ? "" : x.deg,x.acc||0,x.q||"",x.gate||1,x.orn||""].join("|"); }
  function list(song,p,id){ var pat=song.patterns && song.patterns[p]; return pat && pat.notes && pat.notes[id] || []; }
  function changed(la,lb){
    var seen={}, at={}, k, c=0;
    for(k=0;k<la.length;k++) seen[key(la[k])]=1;
    for(k=0;k<lb.length;k++){ if(seen[key(lb[k])]) delete seen[key(lb[k])]; else at[lb[k].t+(lb[k].key||"")]=1; }
    for(k=0;k<la.length;k++) if(seen[key(la[k])]) at[la[k].t+(la[k].key||"")]=1;
    for(k in at) if(Object.prototype.hasOwnProperty.call(at,k)) c++;
    return c;
  }
  max=Math.max((a.patterns||[]).length,(b.patterns||[]).length);
  for(i=0;i<ids.length;i++){
    t={id:ids[i], n:0, patterns:[]};
    for(p=0;p<max;p++){ n=changed(list(a,p,ids[i]),list(b,p,ids[i])); if(n){ t.n+=n; t.patterns.push(p); } }
    if(t.n) out.tracks.push(t);
  }
  if(a.bpm!==b.bpm) out.set.push("bpm");
  if(a.key!==b.key || a.scale!==b.scale) out.set.push("key");
  if(a.swing!==b.swing) out.set.push("swing");
  if(a.tape!==b.tape || a.kit!==b.kit || JSON.stringify(a.tracks)!==JSON.stringify(b.tracks)) out.set.push("sound");
  out.chain=JSON.stringify(a.song)!==JSON.stringify(b.song);
  return out;
}

/* What an edit may touch (12.30): {patterns:[index] | null, tracks:[id] | null}, null meaning all. The words in the prompt
   ask for it; this holds it. Returns "" or the reason, in English for the model. Whole-song settings go with a whole
   song: the tempo of one verse does not exist here, and a new key moves a locked track too. */
function outside(a,b,scope){
  var d, i, j, t, pats=scope && scope.patterns, tracks=scope && scope.tracks, whole=!pats, all=!tracks;
  if(!pats && !tracks) return "";
  d=diff(a,b);
  for(i=0;i<d.tracks.length;i++){
    t=d.tracks[i];
    if(tracks && tracks.indexOf(t.id)<0) return "the "+t.id+" track is locked, leave it as it is";
    if(pats) for(j=0;j<t.patterns.length;j++) if(pats.indexOf(t.patterns[j])<0)
      return "pattern "+t.patterns[j]+" is outside what the user chose ("+pats.join(", ")+")";
  }
  if(!whole && (d.chain || d.set.length)) return "only the notes of the chosen patterns may change, not the "+(d.chain ? "chain" : d.set[0]==="bpm" ? "tempo" : d.set[0]);
  if(!all){
    if(d.set.indexOf("key")>=0) return "a new key would move the locked tracks";
    if(a.kit!==b.kit && tracks.indexOf("drums")<0) return "the drums track is locked, leave its kit as it is";
    for(i=0;i<ALL_TRACKS.length;i++)
      if(tracks.indexOf(ALL_TRACKS[i])<0 && JSON.stringify(trackOf(a,ALL_TRACKS[i]))!==JSON.stringify(trackOf(b,ALL_TRACKS[i])))
        return "the "+ALL_TRACKS[i]+" track is locked, leave its sound as it is";
  }
  return "";
}

/* An edit laid on the tape as it is now (12.30). base is the tape the edit was asked of, after what came out of it, now
   may have been played on by hand since: only what the edit changed is taken, so those later notes stay unless the edit
   rewrote the same track of the same pattern. keep = {drums, bass, chords, melody, set}, the ticks; set is the tempo,
   key, swing, tape colour, name and order. A track brings its notes, its cuts and its own sound. */
var SETTINGS=["bpm","key","scale","swing","tape","name"];
function same(x,y){ return JSON.stringify(x)===JSON.stringify(y); }
function cutsOf(pat,id){
  var lanes=id==="drums" ? S.DRUMS : [id], out={}, i;
  for(i=0;i<lanes.length;i++) if(pat && pat.div && pat.div[lanes[i]]) out[lanes[i]]=pat.div[lanes[i]];
  return out;
}
function carry(base,after,now,keep){
  var out=copy(now), max=after.patterns.length, p, i, j, id, lanes, pa, pb, po, r;
  keep=keep||{};
  for(p=0;p<max;p++){
    pb=after.patterns[p]; po=base.patterns[p];
    if(!pb) continue;
    for(i=0;i<ALL_TRACKS.length;i++){
      id=ALL_TRACKS[i];
      if(!keep[id] || (po && same(po.notes[id]||[],pb.notes[id]||[]) && same(cutsOf(po,id),cutsOf(pb,id)))) continue;
      if(!po && !(pb.notes[id]||[]).length) continue;
      if(!out.patterns[p]) out=S.ensurePattern(out,p);
      pa=out.patterns[p];
      pa.notes[id]=copy(pb.notes[id]||[]);
      lanes=id==="drums" ? S.DRUMS : [id];
      for(j=0;j<lanes.length;j++){
        if(pb.div && pb.div[lanes[j]]){ if(!pa.div) pa.div={}; pa.div[lanes[j]]=copy(pb.div[lanes[j]]); }
        else if(pa.div) delete pa.div[lanes[j]];
      }
      if(pa.div && !Object.keys(pa.div).length) delete pa.div;
    }
  }
  for(i=0;i<ALL_TRACKS.length;i++){
    id=ALL_TRACKS[i];
    if(keep[id] && !same(trackOf(base,id),trackOf(after,id)))
      for(j=0;j<out.tracks.length;j++) if(out.tracks[j] && out.tracks[j].id===id) out.tracks[j]=copy(trackOf(after,id));
  }
  if(keep.drums && base.kit!==after.kit) out.kit=after.kit;
  if(keep.set){
    for(i=0;i<SETTINGS.length;i++) if(!same(base[SETTINGS[i]],after[SETTINGS[i]])) out[SETTINGS[i]]=copy(after[SETTINGS[i]]);
    if(!same(base.song,after.song)) out.song=copy(after.song);
  }
  /* a pattern the order plays but no kept track filled still has to be there */
  for(i=0;i<out.song.length;i++) if(!out.patterns[out.song[i]]) out=S.ensurePattern(out,out.song[i]);
  r=S.validate(out);
  return r.song ? {song:r.song} : {error:r.error||"validate", song:now};
}
/* the ticks an edit has: the tracks it touched, notes, cuts or sound, and "set" for the rest */
function parts(base,after){
  var d=diff(base,after), out=[], i, id, t;
  for(i=0;i<ALL_TRACKS.length;i++){
    id=ALL_TRACKS[i];
    t=d.tracks.filter(function(x){ return x.id===id; })[0];
    if(t) out.push(t);
    else if(!same(trackOf(base,id),trackOf(after,id)) || (id==="drums" && base.kit!==after.kit) ||
      after.patterns.some(function(pt,k){ return pt && !same(cutsOf(pt,id),cutsOf(base.patterns[k],id)); })) out.push({id:id, n:0, patterns:[]});
  }
  if(d.chain || SETTINGS.some(function(k){ return !same(base[k],after[k]); })) out.push({id:"set", n:0, patterns:[], chain:d.chain});
  return out;
}

window.LopdaStudioEdit={diff:diff, outside:outside, carry:carry, parts:parts, apply:apply, applyAll:applyAll, NOTE_TRACKS:NOTE_TRACKS, ALL_TRACKS:ALL_TRACKS};
})();
