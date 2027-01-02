/*
 * Lo-PDA runtime: pictures on their way between the player, an app and the AI line (SPEC.md 6.2 and 6.12, decisions.md
 * section 127). Everything here needs a canvas; the rules that need none (how many, how large, what a picture is, its
 * tokens) are in aigate.js. Shared by apps/store.js, apps/settings.js and sdk/dev.html.
 *   shrink(file)        a picked picture over the 2 MB file limit, scaled down until it fits
 *   ready(list)         an app's pictures for the AI line, as checked by aigate.js clean(): each opened, scaled down to
 *                       aigate's side and written again as a JPEG, so where and when a photo was taken (its Exif) stays behind
 *   thumb(url, w, h)    a canvas of one of those in the four tones, for the runtime's dialog
 *   pixels(url, w, h)   its RGBA at that size (the dev harness's fake AI looks at it)
 * A picture is only ever opened from a data: or blob: URL made on this page: nothing is fetched.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var FILE_MAX=2*1024*1024;
var T=[[31,42,20],[74,90,50],[125,138,88],[163,173,126]];   /* the four tones, ink to paper (PAD.TONES) */
var MAX_PIXELS=60000000;   /* a small file can unpack into gigabytes: a 48-megapixel phone photo fits, a bomb does not */

function fail(code){ var e=new Error(code); e.code=code; return e; }
function open(url){
  return new Promise(function(resolve,reject){
    var img=new Image();
    img.onload=function(){
      if(!img.naturalWidth || !img.naturalHeight) reject(fail("bad"));
      else if(img.naturalWidth*img.naturalHeight>MAX_PIXELS) reject(fail("big"));
      else resolve(img);
    };
    img.onerror=function(){ reject(fail("bad")); };
    img.src=url;
  });
}
function canvas(w,h){ var c=document.createElement("canvas"); c.width=w; c.height=h; return c; }
/* an <img> onto a canvas, never a canvas onto a canvas (Safari swaps red and blue on that path). A see-through picture
   lies on white: a JPEG would make it black */
function draw(img,w,h){
  var c=canvas(w,h), x=c.getContext("2d");
  x.fillStyle="#fff"; x.fillRect(0,0,w,h);
  x.imageSmoothingEnabled=true; x.imageSmoothingQuality="high";
  x.drawImage(img,0,0,w,h);
  return c;
}

function shrink(f){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(f), img=new Image();
    img.onerror=function(){ URL.revokeObjectURL(url); reject(new Error("read")); };
    img.onload=function(){
      URL.revokeObjectURL(url);
      var type=f.type==="image/png"?"image/png":"image/jpeg", side=2048;
      var attempt=function(){
        var k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));
        var c=canvas(Math.max(1,Math.round(img.naturalWidth*k)),Math.max(1,Math.round(img.naturalHeight*k)));
        c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        var url2=c.toDataURL(type,0.9), bytes=Math.floor((url2.length-url2.indexOf(",")-1)*3/4);
        if(bytes<=FILE_MAX) resolve({name:f.name.replace(/\.(heic|heif)$/i,".jpg"), type:type, data:url2});
        else if(side>256){ side=side/2; attempt(); }
        else reject(new Error("toobig"));
      };
      attempt();
    };
    img.src=url;
  });
}

/* a four-tone picture as pixels k times as large: a model sees 128 x 112 dots badly, and whole steps keep them sharp */
function tonesOf(p,k){
  var w=p.w*k, h=p.h*k, c=canvas(w,h), x=c.getContext("2d"), im=x.createImageData(w,h), d=im.data;
  for(var j=0;j<h;j++){
    var row=Math.floor(j/k)*p.w;
    for(var i=0;i<w;i++){ var t=T[p.px[row+Math.floor(i/k)]], o=(j*w+i)*4; d[o]=t[0]; d[o+1]=t[1]; d[o+2]=t[2]; d[o+3]=255; }
  }
  x.putImageData(im,0,0);
  return c;
}
function jpeg(c){
  var out={url:c.toDataURL("image/jpeg",0.85), w:c.width, h:c.height};
  c.width=c.height=1;   /* give the memory back now: iPhone Safari counts every canvas */
  if(out.url.indexOf("data:image/jpeg;base64,")!==0) throw fail("bad");
  return out;
}
function one(p){
  var G=window.LopdaAiGate;
  if(typeof p!=="string") return Promise.resolve().then(function(){ return jpeg(tonesOf(p,G.enlarge(p.w,p.h))); });
  return open(p).then(function(img){
    var s=G.fit(img.naturalWidth,img.naturalHeight);
    if(!s) throw fail("bad");
    return jpeg(draw(img,s.w,s.h));
  });
}
/* -> Promise<[{url, w, h}]>, one after another so that several photos are never open at once; rejects with e.code
   "bad" (not a picture this browser opens, or a sliver) or "big" */
function ready(list){
  var out=[], chain=Promise.resolve();
  list.forEach(function(p){ chain=chain.then(function(){ return one(p); }).then(function(r){ out.push(r); }); });
  return chain.then(function(){ return out; });
}
function pixels(url,w,h){
  return open(url).then(function(img){ return draw(img,w,h).getContext("2d").getImageData(0,0,w,h); });
}
function thumb(url,maxW,maxH){
  return open(url).then(function(img){
    var k=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight,1), F=window.LopdaFinder;
    var w=Math.max(1,Math.round(img.naturalWidth*k)), h=Math.max(1,Math.round(img.naturalHeight*k));
    var c=draw(img,w,h), x=c.getContext("2d"), im=x.getImageData(0,0,w,h), t=F.ditherLuma(F.luma(im.data,w*h),w,h,0,0);
    for(var i=0;i<t.length;i++){ im.data[i*4]=T[t[i]][0]; im.data[i*4+1]=T[t[i]][1]; im.data[i*4+2]=T[t[i]][2]; im.data[i*4+3]=255; }
    x.putImageData(im,0,0);
    return c;
  });
}

window.LopdaPictures={FILE_MAX:FILE_MAX, shrink:shrink, ready:ready, thumb:thumb, pixels:pixels};
})();
