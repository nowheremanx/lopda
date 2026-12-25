/*
 * Lo-PDA runtime: the AI's melody, its development tools and a critic (docs/design/studio.md section 12.20.13).
 * The model writes the melody; this file never invents a note (owner, 2026-10-31: "if the melody is all local, of
 * course it sounds the same every time"). It gives the model the moves a songwriter develops material with, so a
 * small model does not have to spell every bar, and it reads the result the way a teacher would, naming what to fix:
 * a scale run, a bar that only arpeggiates the chord, a bar of even notes, a phrase with no breath, a line that never
 * moves, a section that copies another, a line that keeps circling a note by a semitone, too many ornaments. Wrong notes (off the key) are hard errors; taste is advice, asked at most twice.
 *
 *   LopdaStudioCritic.expand(bars)                     -> {bars:[[[step,deg,vel,acc?,orn?],...],...]} | {error}
 *     a bar is a list of notes, or {"repeat":k, "end":[notes]?}, {"sequence":k, "by":n}, {"invert":k}, {"rest":true}
 *     (k counts bars of this section from 1)
 *   LopdaStudioCritic.review(song, bars, specs, others, id) -> [advice, ...]   specs: the chord of each bar ({..., then}
 *     when it changes on beat 3); others: the notes of the sections already written; id: this section
 *   LopdaStudioCritic.fitToChord(song, notes, spec, lo, hi) -> the notes, the bar's weighty ones moved to the chord
 *   LopdaStudioCritic.endOtherWay(song, notes, spec)   -> the bar with its last note ending the other way
 *
 * Pure, no DOM, no LP; Node tests run it.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var S=window.LopdaSong, T=window.LopdaStudioTools;

function int(n){ return typeof n==="number" && isFinite(n) && Math.floor(n)===n; }
function num(n){ return typeof n==="number" && isFinite(n); }
function plain(x){ return !!x && typeof x==="object" && !Array.isArray(x); }
function pc(n){ return ((n%12)+12)%12; }
function copyBar(b){ return b.map(function(n){ return n.slice(); }); }

/* one written bar: rising steps 0-15 (or a triplet's decimal), degrees -3..12, velocity 0 (a rest) or 0.3-1, then optional acc and ornament */
/* [step, deg, vel, "vib"]: a small model often puts the ornament where acc goes; that is read as meant, not refused */
function lenient(n){
  if(Array.isArray(n) && n.length===4 && (n[3]==="slide" || n[3]==="vib")) return [n[0],n[1],n[2],0,n[3]];
  return n;
}

function checkNotes(bar,where){
  var prev=-1, i, n, vel;
  if(!Array.isArray(bar) || bar.length>12) return where+" must be a list of at most 12 notes";
  for(i=0;i<bar.length;i++){
    n=lenient(bar[i]);
    if(!Array.isArray(n) || n.length<2) return where+" note "+(i+1)+" must be [step, degree, velocity]";
    if(S.stepTick(n[0])===null || n[0]<=prev) return where+": steps must be 0-15 (or a triplet such as 5.33 and 6.67), rising, none twice";
    if(!int(n[1]) || n[1]<-3 || n[1]>12) return where+": degrees must be integers -3..12";
    vel=n.length>2 && n[2]!=null ? n[2] : 0.8;
    if(!num(vel) || (vel!==0 && (vel<0.3 || vel>1))) return where+": velocity 0.3-1, or 0 for a rest";
    if(n.length>3 && n[3]!=null && n[3]!==0 && n[3]!==1 && n[3]!==-1) return where+": the 4th value (acc) is -1, 0 or 1";
    if(n.length>4 && n[4]!=null && n[4]!=="" && n[4]!=="slide" && n[4]!=="vib") return where+": the 5th value is slide or vib";
    prev=n[0];
  }
  return "";
}

function norm(n){
  n=lenient(n);
  var out=[S.tickStep(S.stepTick(n[0])),n[1],n.length>2 && n[2]!=null ? Math.round(n[2]*100)/100 : 0.8];
  if(n.length>3 && n[3]) out.push(n[3]);
  if(n.length>4 && n[4]){ if(out.length<4) out.push(0); out.push(n[4]); }
  return out;
}

function expand(bars){
  var out=[], i, b, k, src, why, j, first, cut;
  if(!Array.isArray(bars) || !bars.length) return {error:"bars must be a list, one entry per bar"};
  for(i=0;i<bars.length;i++){
    b=bars[i];
    if(Array.isArray(b)){
      why=checkNotes(b,"bar "+(i+1));
      if(why) return {error:why};
      out.push(b.map(norm));
      continue;
    }
    if(!plain(b)) return {error:"bar "+(i+1)+" must be notes or a move such as {\"repeat\":1}"};
    if(b.rest===true){ out.push([]); continue; }
    k=b.repeat!=null ? b.repeat : b.sequence!=null ? b.sequence : b.invert;
    if(!int(k) || k<1 || k>i) return {error:"bar "+(i+1)+": a move names an earlier bar of this section, 1-"+i};
    src=copyBar(out[k-1]);
    if(b.repeat!=null){
      if(b.end!=null){
        why=checkNotes(b.end,"bar "+(i+1)+" end");
        if(why) return {error:why};
        if(!b.end.length) return {error:"bar "+(i+1)+": end needs at least one note"};
        first=b.end[0][0];
        cut=src.filter(function(n){ return n[0]<first; });
        src=cut.concat(b.end.map(norm));
      }
    } else if(b.sequence!=null){
      if(!int(b.by) || b.by<-4 || b.by>4 || !b.by) return {error:"bar "+(i+1)+": sequence needs by: -4..4 scale steps, not 0"};
      for(j=0;j<src.length;j++) if(src[j][2]>0) src[j][1]=Math.max(-3,Math.min(12,src[j][1]+b.by));
    } else {
      var axis=src.length ? src[0][1] : 0;
      for(j=0;j<src.length;j++) if(src[j][2]>0) src[j][1]=Math.max(-3,Math.min(12,2*axis-src[j][1]));
    }
    out.push(src);
  }
  return {bars:out};
}

/* ---------- the critic ---------- */
function midiOf(song,n){ return S.noteMidi(song,"melody",n[1],n.length>3 ? n[3] : 0); }
function chordSet(song,spec,step){
  if(spec.then && step>=8) spec=spec.then;
  var notes=S.chordNotes(song,spec.root,spec.q,spec.acc)||[], set={}, i;
  for(i=0;i<notes.length;i++) set[pc(notes[i])]=true;
  return set;
}
function mean(song,bars){
  var sum=0, n=0, i, j;
  for(i=0;i<bars.length;i++) for(j=0;j<bars[i].length;j++) if(bars[i][j][2]>0){ sum+=midiOf(song,bars[i][j]); n++; }
  return n ? sum/n : null;
}
function rhythmOf(bar){ return bar.map(function(x){ return x[0]; }).join(","); }

/* 12.29: what makes a tune ordinary though every note is right (owner, 2026-12-24: "it keeps going up and down around the
   chords"). Read over the whole section, and asked before the smaller things. */
function lineAdvice(song,bars,specs,others,id,advice){
  var all=[], i, j, s, inChord=0, leap=0, square=true, onBeat=0, top=-1, topBars=0, prev=null, m, tops=[], verse=null, a, b, same;
  for(i=0;i<bars.length;i++){
    s=sounding(bars[i]); tops.push(-1);
    if(s.length && s[0][0]===0) onBeat++;
    for(j=0;j<s.length;j++){
      m=midiOf(song,s[j]); all.push(m);
      if(chordSet(song,specs[i]||specs[0],s[j][0])[pc(m)]) inChord++;
      if(s[j][0]%2) square=false;
      if(prev!==null) leap=Math.max(leap,Math.abs(m-prev));
      if(m>tops[i]) tops[i]=m;
      prev=m;
    }
    if(tops[i]>top) top=tops[i];
  }
  for(i=0;i<tops.length;i++) if(tops[i]===top) topBars++;
  /* the chorus against the verse: the same height and the same rhythm is the same section twice */
  for(i=0;i<others.length;i++) if(others[i].id==="verse") verse=others[i];
  if(id==="chorus" && verse && all.length){
    a=mean(song,bars); b=mean(song,verse.bars);
    if(b!==null && a<b+2) advice.push("the chorus sits no higher than the verse; move its centre up a third or more, with its top note above the verse's");
    same=0;
    for(i=0;i<bars.length;i++) for(j=0;j<verse.bars.length;j++) if(bars[i].length && rhythmOf(bars[i])===rhythmOf(verse.bars[j])){ same++; break; }
    if(same>=bars.length-1 && bars.length>1) advice.push("the chorus uses the verse's rhythm; give it its own, simpler and with longer notes");
  }
  /* a five-note scale has few notes that are not in the chord, so it is not asked */
  if(all.length>=10 && S.SCALES[song.scale].length>5 && inChord/all.length>0.88)
    advice.push("almost every note is a tone of the chord under it, so the line only follows the chords up and down; hold a colour tone "+
      "on a long note, or keep one note while the chord changes");
  if(all.length>=10 && square && onBeat===bars.length && bars.length>1)
    advice.push("the rhythm is square: every bar starts on beat 1 and no note leaves the eighths; come in late once, or lean a note ahead of the beat");
  if(all.length>=10 && leap<5) advice.push("the line only moves by small steps; leap a fourth or more once, then step back into the gap");
  if(bars.length>=4 && topBars===bars.length) advice.push("the highest note comes in every bar; keep it for one place");
}

function sounding(bar){ return bar.filter(function(n){ return n[2]>0; }); }

/* A still piece (12.31: ambient, a drone, a bed of sound) is not a tune, and a songwriter's advice would ruin it: no
   leaps, syncopation or high point are asked for, only room. */
function stillAdvice(bars){
  var advice=[], i, s, busy=0, longest=0, j, b;
  for(i=0;i<bars.length;i++){
    b=bars[i]; s=sounding(b);
    if(s.length>5) busy++;
    for(j=0;j<b.length;j++) if(b[j][2]>0) longest=Math.max(longest,(j+1<b.length ? b[j+1][0] : 16)-b[j][0]);
  }
  if(busy) advice.push("this is a still piece and "+busy+(busy===1 ? " bar has" : " bars have")+" more than five notes; let one to four long notes hang in each bar");
  else if(longest && longest<6) advice.push("nothing is held; let a note ring for half a bar or more");
  return advice;
}

function review(song,bars,specs,others,id,still){
  var advice=[];
  if(still) return stillAdvice(bars);
  lineAdvice(song,bars,specs,others||[],id,advice);
  return advice.concat(barAdvice(song,bars,specs,others));
}

/* the older notes, bar by bar and about ornaments (12.20.13, 12.25) */
function barAdvice(song,bars,specs,others){
  var advice=[], all=[], i, j, b, s, n, run, dir, longest=0, rests=0, lo=99, hi=-99, rhythms={}, distinct=0;
  for(i=0;i<bars.length;i++){
    b=bars[i]; s=sounding(b);
    for(j=0;j<b.length;j++){
      var len=(j+1<b.length ? b[j+1][0] : 16)-b[j][0];
      if(b[j][2]===0) rests++;
      else if(len>longest) longest=len;
    }
    var key=b.map(function(x){ return x[0]; }).join(",");
    if(!rhythms[key]){ rhythms[key]=true; distinct++; }
    /* a bar of only chord tones with leaps between them is a broken chord, not a tune */
    if(s.length>=4){
      var allChord=true, leaps=0;
      for(j=0;j<s.length;j++){
        if(!chordSet(song,specs[i]||specs[0],s[j][0])[pc(midiOf(song,s[j]))]) allChord=false;
        if(j && Math.abs(s[j][1]-s[j-1][1])>=2) leaps++;
      }
      if(allChord && leaps>=s.length-2) advice.push("bar "+(i+1)+" only arpeggiates the chord; let the line step through a passing note or two");
    }
    /* five or more notes the same distance apart is a metronome */
    if(s.length>=5){
      var gap=-1, even=true;
      for(j=1;j<b.length;j++){ var g=b[j][0]-b[j-1][0]; if(gap<0) gap=g; else if(Math.abs(g-gap)>0.05) even=false; }
      if(even) advice.push("bar "+(i+1)+" is all even notes; mix long and short (a dotted note, a held note, a syncopation)");
    }
    for(j=0;j<s.length;j++){ all.push(s[j]); if(s[j][1]<lo) lo=s[j][1]; if(s[j][1]>hi) hi=s[j][1]; }
  }
  /* six or more notes in one direction by step is a scale exercise */
  run=1; dir=0;
  for(i=1;i<all.length;i++){
    var d=all[i][1]-all[i-1][1];
    if(Math.abs(d)===1 && (dir===0 || d===dir)){ run++; dir=d; }
    else { run=Math.abs(d)===1 ? 2 : 1; dir=Math.abs(d)===1 ? d : 0; }
    if(run>=6){ advice.push("the line climbs or falls by step for six notes or more; turn it around sooner or leap once"); break; }
  }
  /* a note circled by a semitone (A Bb A, E F E) is the maqam's turn: in a pop tune it reads as Middle Eastern
     (12.25, owner 2026-11-01: "AI songs often sound Arabic"); once a section is colour, more is the whole sound */
  var turns=0;
  for(i=2;i<all.length;i++){
    var m0=midiOf(song,all[i-2]), m1=midiOf(song,all[i-1]), m2=midiOf(song,all[i]);
    if(m0===m2 && Math.abs(m1-m0)===1) turns++;
  }
  if(turns>1) advice.push("the line circles a note by a semitone "+turns+" times, which sounds Middle Eastern; keep it to once, "+
    "or step a whole tone away instead");
  /* ornaments are seasoning: at most one per two bars, and only on a held note (a beat or longer) */
  var orns=0, shortOrn=0;
  for(i=0;i<bars.length;i++){
    b=bars[i];
    for(j=0;j<b.length;j++){
      if(b[j][2]>0 && b[j].length>4 && (b[j][4]==="vib" || b[j][4]==="slide")){
        orns++;
        if((j+1<b.length ? b[j+1][0] : 16)-b[j][0]<4) shortOrn++;
      }
    }
  }
  if(orns>Math.max(1,Math.floor(bars.length/2)))
    advice.push(orns+" ornaments in "+bars.length+" bars is too many; keep at most one per two bars, on a held note");
  else if(shortOrn) advice.push("an ornament sits on a short note; put slide or vib only on a note held a beat or longer");
  var halfEnds=true;
  for(i=1;i<bars.length;i+=2){
    var lb=bars[i], ln=lb.length ? 16-lb[lb.length-1][0] : 16;
    if(ln<4) halfEnds=false;
  }
  if(bars.length>=2 && !rests && longest<6 && !halfEnds)
    advice.push("the phrase never breathes; hold one note for at least a beat and a half, or leave a rest, near the middle or the end");
  if(all.length>=6 && hi-lo<4) advice.push("the line stays within "+(hi-lo+1)+" notes; give it a high point (a leap up, then step back down)");
  if(bars.length>=3 && distinct===1) advice.push("every bar has the same rhythm; let at least one bar answer with another rhythm");
  /* a chorus that copies the verse note for note is no chorus */
  for(i=0;i<(others||[]).length;i++){
    if(JSON.stringify(others[i].bars)===JSON.stringify(bars))
      advice.push("this section repeats the "+others[i].id+" exactly; make it its own (another register or rhythm)");
  }
  return advice;
}

/* ---------- changing the AI's melody where the song needs it ---------- */
/* The weighty notes (the bar's first, beat 3, a long last one) moved to the nearest tone of another chord: the bass's
   imitation of a melody bar over the chord a bar later stays in the harmony. */
function fitToChord(song,notes,spec,lo,hi){
  var set, out=[], i, n, len, cand, best, bd, d, g;
  for(i=0;i<notes.length;i++){
    n=notes[i].slice();
    set=chordSet(song,spec,n[0]);
    len=(i+1<notes.length ? notes[i+1][0] : 16)-n[0];
    if(n[2]>0 && (i===0 || n[0]===8 || len>=6) && !set[pc(midiOf(song,n))]){
      best=null; bd=99;
      for(d=-3;d<=3;d++){
        for(g=0;g<=1;g++){
          cand=[n[0],n[1]+d,n[2],g];
          if(cand[1]<lo || cand[1]>hi) continue;
          if(set[pc(midiOf(song,cand))] && Math.abs(d)<bd){ bd=Math.abs(d); best=cand; }
        }
      }
      if(best){ n=[best[0],best[1],best[2]]; if(best[3]) n.push(best[3]); }
    }
    n[1]=Math.max(lo,Math.min(hi,n[1]));
    out.push(n);
  }
  return out;
}

/* The second ending: the last note goes home if it was open, and to the chord's third if it was home. */
function endOtherWay(song,notes,spec){
  if(spec.then) spec=spec.then;
  var out=copyBar(notes), i, last=-1, n, len=S.SCALES[song.scale].length, tonic;
  for(i=out.length-1;i>=0;i--) if(out[i][2]>0){ last=i; break; }
  if(last<0) return out;
  n=out[last];
  tonic=pc(midiOf(song,n))===pc(song.key);
  if(!tonic){
    var t=Math.round(n[1]/len)*len;
    out[last]=[n[0],t,n[2]];
  } else {
    var notes=S.chordNotes(song,spec.root,spec.q,spec.acc)||[], g=notes.length>1 ? T.pcToGrid(song,notes[1],"melody") : {deg:n[1]+2,acc:0};
    var d=g.deg; while(d<n[1]-3) d+=len; while(d>n[1]+3) d-=len;
    out[last]=g.acc ? [n[0],d,n[2],g.acc] : [n[0],d,n[2]];
  }
  return out;
}

window.LopdaStudioCritic={expand:expand, review:review, fitToChord:fitToChord, endOtherWay:endOtherWay};
})();
