/*
 * Lo-PDA Voice Lab: the pure parts. Microphone samples to 16 kHz mono, and what the clock can tell about a talk
 * (when it began, how long the voice was on, where it stopped). No DOM, so Node can run it.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var RATE=16000, FRAME=0.02, GAP=0.25, PAUSE=0.6, BLIP=0.08;

/* each output sample is the mean of the input samples it covers: enough of a low-pass for speech */
function to16k(x,rate){
  if(rate===RATE) return Float32Array.from(x);
  var step=rate/RATE, n=Math.floor(x.length/step), out=new Float32Array(n), i, j, a, b, s;
  for(i=0;i<n;i++){
    a=Math.floor(i*step); b=Math.max(a+1,Math.min(x.length,Math.floor((i+1)*step))); s=0;
    for(j=a;j<b;j++) s+=x[j];
    out[i]=s/(b-a);
  }
  return out;
}
/* -> {ms, voice: false} when nobody spoke, else {ms, voice: true, first, talk, tail, pauses: [{at, ms}]}, all in ms.
   first: silence before the first word; talk: voice on, pauses under 0.6 s included; tail: silence after the last word.
   The line between voice and room is set from the recording itself, a third of the way from its quiet to its loud frames. */
function timing(x,rate){
  var size=Math.round(rate*FRAME), n=Math.floor(x.length/size), db=[], i, j, s, sorted, lo, hi, line, runs=[], cur=null;
  var ms=Math.round(x.length/rate*1000);
  for(i=0;i<n;i++){
    s=0; for(j=i*size;j<(i+1)*size;j++) s+=x[j]*x[j];
    db.push(10*Math.log10(s/size+1e-10));
  }
  if(!n) return {ms:ms, voice:false};
  sorted=db.slice().sort(function(a,b){ return a-b; });
  lo=sorted[Math.floor(n*0.1)]; hi=sorted[Math.floor(n*0.95)];
  if(hi<-50 || hi-lo<10) return {ms:ms, voice:false};
  line=lo+(hi-lo)*0.35;
  for(i=0;i<n;i++){
    if(db[i]<line) continue;
    if(cur && (i-cur[1])*FRAME<=GAP) cur[1]=i+1;
    else { cur=[i,i+1]; runs.push(cur); }
  }
  runs=runs.filter(function(r){ return (r[1]-r[0])*FRAME>=BLIP; });
  if(!runs.length) return {ms:ms, voice:false};
  function t(f){ return Math.round(f*FRAME*1000); }
  var pauses=[], first=t(runs[0][0]), end=t(runs[runs.length-1][1]), lost=0;
  for(i=1;i<runs.length;i++){
    s=runs[i][0]-runs[i-1][1];
    if(s*FRAME>=PAUSE){ pauses.push({at:t(runs[i-1][1]), ms:t(s)}); lost+=t(s); }
  }
  return {ms:ms, voice:true, first:first, talk:end-first-lost, tail:Math.max(0,ms-end), pauses:pauses};
}
var root=typeof window!=="undefined" ? window : globalThis;
root.VoiceLab={RATE:RATE, to16k:to16k, timing:timing};
})();
