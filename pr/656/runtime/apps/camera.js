/*
 * Lo-PDA built-in: the pixel camera. Viewfinder, rolls of film in seven film stocks, and with every frame a latent
 * image: the colour picture behind the four-tone frame, kept for the darkroom (docs/design/darkroom.md sections 1-3).
 * A finished roll is unloaded into the darkroom's film box. The film helpers (stocks, strip and contact-sheet
 * layouts, fonts) are shared with the darkroom as LP.film.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 *
 * The roll in the camera: data/users/local/film {roll, no, stock, seed, size, res, loaded, exposure, contrast, date, lens};
 * its frames: data/users/local/frames/items/<roll>-<nn> {roll, n, px, taken, tz, dated, lens, exposure, contrast, blank, geo?};
 * how many rolls this handheld has loaded: data/users/local/camera {rolls, place} (place missing = on, decisions.md section 83);
 * latent images: LopdaPlatform.files "roll/<roll>/<nn>.jpg" (800x700 JPEG). Unloading moves the roll to
 * data/users/local/rolls/items/<roll> (apps/darkroom.js); the latent images keep their keys.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, I18N=LP.I18N, tr=LP.tr;
var TONES=LP.TONES, own=LP.own, toast=LP.toast, put=LP.put, pad2=LP.pad2, sfx=LP.sfx, show=LP.show, showPad=LP.showPad;
var FILES=window.LopdaPlatform.files, GEOTAG=window.LopdaGeotag;
/* the look of the finder and of every frame: runtime/finder.js, shared with the viewfinder apps open (apps/snap.js) */
var FINDER=window.LopdaFinder, ditherLuma=FINDER.ditherLuma;

/* ---------- pixel camera: a roll of film. Frames are fixed once taken; a finished roll goes to the darkroom. ---------- */
var CW=128, CH=112;
var F={roll:null, no:0, count:0, size:12, res:1, stock:"portrait", seed:0, loaded:0, exposure:0, contrast:0, date:true, place:true, frames:[], ready:false, nostore:false, stale:null, jobs:[]};
var ccv=$("cam-cv"), cctx=ccv.getContext("2d"), cimg=cctx.createImageData(CW,CH);
/* film format: 1 = 128x112 standard, 2 = 256x224 fine grain. Fixed for the life of a roll. */
/* film stocks (docs/design/darkroom.md section 4): a describing word and a speed, never a real film's name. The
   screen calls a stock by its strings.js name ("stock.<id>"); film edges print `print`. The colour belongs to the
   darkroom: on the handheld every stock is the same four greens. */
var STOCKS={
  portrait:{print:"PORTRAIT 400"},
  sunny:   {print:"SUNNY 200"},
  verde:   {print:"VERDE 400"},
  pastel:  {print:"PASTEL 400"},
  tungsten:{print:"TUNGSTEN 800T"},
  noir:    {print:"NOIR 400"},
  expired: {print:"EXPIRED"}
};
var STOCK_ORDER=["portrait","sunny","verde","pastel","tungsten","noir","expired"];
function stockOf(id){ return STOCKS[id]?id:"portrait"; }
/* the stock as the screen calls it: "人像 400" in zh, "PORTRAIT 400" in en */
function stockLabel(id){ return tr("stock."+stockOf(id)); }
/* the stock as film edges print it, the same in both languages */
function stockPrint(id){ return STOCKS[stockOf(id)].print; }
var nextStockId="portrait";
/* the latent image of frame n of a roll: an 800x700 JPEG in LopdaPlatform.files */
var LATENT={W:800, H:700, Q:0.8};
function latentKey(roll,n){ return "roll/"+roll+"/"+pad2(n)+".jpg"; }
function setRes(r){ r=r===2?2:1; F.res=r; CW=128*r; CH=112*r; ccv.width=CW; ccv.height=CH; cimg=cctx.createImageData(CW,CH); }
function stockName(r){ return tr(r===2?"cam.stock2":"cam.stock1"); }
function filmDoc(){ return {roll:F.roll,no:F.no,stock:F.stock,seed:F.seed,size:F.size,res:F.res,loaded:F.loaded,exposure:F.exposure,contrast:F.contrast,date:F.date,lens:LIVE.lens}; }
/* the camera's own document outlives every roll: the roll count and the Place switch (the film doc is deleted on unload).
   Place is on by default (owner, 2026-11-29): a camera that never stored a choice asks the phone for the position the
   first time its finder runs, so the system's own prompt is the question. Off is stored as place:false once chosen. */
function cameraDoc(){ return {rolls:F.count, place:F.place}; }
/* the last two minutes of readings, in memory only, never stored in plain text */
var GEO={fixes:[]};
var PLACE={try:0};
var nextStock=1, nextSize=12;
function drawPx(ctx,img,px){
  var d=img.data;
  for(var i=0;i<px.length;i++){ var t=TONES[px[i]]; d[i*4]=t[0]; d[i*4+1]=t[1]; d[i*4+2]=t[2]; d[i*4+3]=255; }
  ctx.putImageData(img,0,0);
}
function lumaOf(img,w,h){
  var ar=w/h, iw=img.naturalWidth, ih=img.naturalHeight, sw=iw, sh=iw/ar;
  if(sh>ih){ sh=ih; sw=ih*ar; }
  var c=document.createElement("canvas"); c.width=w; c.height=h;
  var x=c.getContext("2d"); x.imageSmoothingEnabled=true; x.imageSmoothingQuality="high";
  x.drawImage(img,(iw-sw)/2,(ih-sh)/2,sw,sh,0,0,w,h);
  var d=x.getImageData(0,0,w,h).data, lum=new Float32Array(w*h);
  for(var i=0;i<lum.length;i++) lum[i]=(0.2126*d[i*4]+0.7152*d[i*4+1]+0.0722*d[i*4+2])/255;
  return lum;
}
function pxFromString(str){ var px=new Uint8Array(str.length); for(var i=0;i<str.length;i++) px[i]=str.charCodeAt(i)-48; return px; }
function stampOf(ts){ var d=new Date(ts); return String(d.getFullYear()).slice(2)+"."+String(d.getMonth()+1).padStart(2,"0")+"."+String(d.getDate()).padStart(2,"0")+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); }
function fileStamp(ts){ var d=new Date(ts); return d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate()); }
function rollFull(){ return F.roll && F.frames.length>=F.size; }
function frameStamp(fr){ return fr.blank==="dark" ? tr("cam.unexposed") : fr.blank==="light" ? tr("cam.fogged") : stampOf(fr.taken); }

function camIdle(){
  var px=new Uint8Array(CW*CH);
  for(var y=0;y<CH;y++) for(var x=0;x<CW;x++){ var band=Math.floor(x/(CW/4)); px[y*CW+x]= (y>CH*0.78) ? ((x>>3)+(y>>3))%2*3 : band; }
  drawPx(cctx,cimg,px);
}

function renderCam(){
  var has=!!F.roll, full=rollFull();
  $("cam-count").textContent= has ? pad2(Math.min(F.frames.length+(full?0:1),F.size))+"/"+pad2(F.size) : "--/--";
  $("cam-film").textContent= has ? tr("cam.lcd",{film:stockLabel(F.stock), stock:tr(F.res===2?"cam.stock.s2":"cam.stock.s1")}) : tr(F.nostore?"status.unsaved":F.ready?"cam.nofilm":"cam.reading");
  var sg=function(v){ return (v>0?"+":v<0?"−":"±")+Math.abs(v); };
  $("cam-exp").textContent=tr("cam.exp",{b:sg(F.exposure), c:sg(F.contrast)});
  $("cam-date").className=F.date?"":"off";
  var shooting=has && !full;
  ["cam-shutter","ck-dark","ck-bright"].forEach(function(id){ $(id).disabled=!shooting; });
  if(F.ready && !has && !F.nostore && CAM.mode!=="load") camSheet("load");
  else if(has && full && CAM.mode!=="menu") camMenu("done");
  else if(has && !full && CAM.mode==="load") camSheet(null);
  camModeLabel(); camLayout();
}

/* date back: a 3x5 digit font burned into the lower right corner, like a quartz-date camera */
var DIGITS={"0":"111101101101111","1":"010110010010111","2":"111001111100111","3":"111001111001111","4":"101101111001001","5":"111100111001111","6":"111100111101111","7":"111001010010010","8":"111101111101111","9":"111101111001111","'":"1100","-":"000000111000000","T":"111010010010010"};
function burnDate(px,w,h,ts,s){
  var d=new Date(ts), text="'"+String(d.getFullYear()).slice(2)+" "+pad2(d.getMonth()+1)+" "+pad2(d.getDate());
  var glyphs=[], width=0;
  text.split("").forEach(function(ch){ var gw = ch==="'" ? 1 : ch===" " ? 2 : 3; glyphs.push([ch,gw]); width+=gw+1; });
  width-=1;
  var x0=w-(4+width)*s, y0=h-(4+5)*s, lit=[];
  var cx=0;
  glyphs.forEach(function(g){
    var bits=DIGITS[g[0]];
    if(bits) for(var r=0;r<5;r++) for(var c=0;c<g[1];c++){ if(bits[r*g[1]+c]==="1") lit.push([cx+c,r]); }
    cx+=g[1]+1;
  });
  var plot=function(ux,uy,tone){ for(var a=0;a<s;a++) for(var b=0;b<s;b++){ var X=x0+ux*s+a, Y=y0+uy*s+b; if(X>=0&&Y>=0&&X<w&&Y<h) px[Y*w+X]=tone; } };
  /* light digits with a shadow on dark ground, dark digits on light ground */
  var sum=0,cnt=0;
  for(var yy=y0;yy<y0+5*s;yy++) for(var xx=x0;xx<x0+width*s;xx++){ if(xx>=0&&yy>=0&&xx<w&&yy<h){ sum+=px[yy*w+xx]; cnt++; } }
  if(cnt && sum/cnt>=1.6){ lit.forEach(function(p){ plot(p[0],p[1],0); }); }
  else { lit.forEach(function(p){ plot(p[0]+1,p[1]+1,0); }); lit.forEach(function(p){ plot(p[0],p[1],3); }); }
}
function toggleDate(){
  F.date=!F.date; renderCam(); saveFilmSoon();
}
function saveFilmSoon(){ if(S.db && F.roll){ clearTimeout(expTimer); expTimer=setTimeout(function(){ put(S.refs.film,filmDoc()); },800); } }
function saveCamera(){ if(S.db) put(S.refs.camera,cameraDoc()); }

/* exposure is a setting for the next frame, never an edit of a taken one */
var expTimer=null;
function setExposure(v){ v=LoClamp(v,-3,3); if(v===F.exposure) return; F.exposure=v; sfx("tick"); renderCam(); saveFilmSoon(); }
function setContrast(v){ v=LoClamp(v,-3,3); if(v===F.contrast) return; F.contrast=v; sfx("tick"); renderCam(); saveFilmSoon(); }
function LoClamp(v,a,b){ return v<a?a:v>b?b:v; }
$("ck-dark").onclick=function(){ setExposure(F.exposure-1); };
$("ck-bright").onclick=function(){ setExposure(F.exposure+1); };
$("ck-menu").onclick=function(){ if(F.roll && !rollFull()) camMenu("body"); };

/* a roll's own randomness (how an expired roll fades, whether frame 1 caught light) is fixed when it is loaded,
   as on real film; the darkroom uses the seed (darkroom.md 4.1). The id takes a few random letters too: it is how
   a negative imported on another handheld is told apart (they need no crypto; tests/runtime-shots.mjs seeds Math.random). */
function random32(){
  var c=window.crypto, a=new Uint32Array(1);
  if(c && c.getRandomValues) c.getRandomValues(a); else a[0]=Math.floor(Math.random()*4294967296);
  return a[0]>>>0;
}
function loadRoll(){
  if(!S.db) return;   /* a roll that cannot be stored is never loaded (issue #291) */
  setRes(nextStock); F.stock=nextStockId; F.contrast=0; F.exposure=0; F.seed=random32();
  F.roll="r"+Date.now().toString(36)+Math.floor(Math.random()*1679616).toString(36); F.size=nextSize; F.loaded=Date.now(); F.frames=[]; F.jobs=[];
  /* the roll's number on this handheld, 1, 2, 3...: it names the negative's file, so a day's rolls never come out as
     "(1)" "(2)" copies. Never reused, even when a roll is thrown away. */
  F.count++; F.no=F.count;
  if(S.db){ put(S.refs.film,filmDoc()); put(S.refs.camera,cameraDoc()); }
  /* the door closes, the film is wound on to frame 1 */
  sfx("tap"); setTimeout(function(){ sfx("tick"); },120); setTimeout(function(){ sfx("tick"); },240); setTimeout(function(){ sfx("ok"); },420);
  camSheet(null); camIdle(); renderCam(); startLive();
  toast(tr("cam.loaded",{film:stockLabel(F.stock), fine:F.res===2?tr("cam.loadedfine"):"", n:F.size}));
}

/* ---- live viewfinder: the camera feed dithered to the LCD in real time (needs HTTPS) ----
   Lenses: the phone's physical cameras (LopdaLenses, runtime/lenses.js), found once after the first permission.
   lens is the id the user last chose ("uw" "w" "t" "f"), kept in the film doc; lenses stays null until found. */
var LENS=window.LopdaLenses;
var LIVE={stream:null, on:false, opening:false, gen:0, raf:0, last:0, lens:"w", lenses:null, hold:0, failed:false, swapping:0,
  why:"", since:0, seen:false, replayed:false, muted:0, restarts:0, watch:null, picker:false, geo:null};
var lumaFrom=FINDER.grabber();
function liveSupported(){ return !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
/* The finder's state, decided here and nowhere else (decisions.md section 4): "live" pictures are coming; "starting" the
   stream is opening (the phone's prompt may be up) or is on with no picture yet; "none" this phone has no live finder (no
   HTTPS, no getUserMedia, or it failed for good after one restart). Only "none" may open the system camera: a finder that
   is not ready yet is never a phone without one. */
function liveState(){
  if(!liveSupported() || LIVE.failed) return "none";
  var v=$("cam-video");
  return LIVE.on && v.readyState>=2 && v.videoWidth ? "live" : "starting";
}
/* ?debug: what the finder did, for a test or a look on the phone (LOPDA_DEBUG.cam) */
function camLog(s){ var d=window.LOPDA_DEBUG; if(d) (d.cam=d.cam||[]).push(s); }
/* The watchdog: a stream that gives no picture is asked to play again after REPLAY_MS (iOS can refuse play() while its
   prompt or a transition is up) and restarted once after NOFRAME_MS; a track that ends, or stays muted for MUTE_MS (the
   system camera took the hardware), restarts it too. A second failure is "none". */
var WATCH_MS=250, REPLAY_MS=1500, NOFRAME_MS=3000, MUTE_MS=1000;
function playLive(why){
  var v=$("cam-video"), pl;
  if(!LIVE.on) return;
  try{ pl=v.play(); }catch(e){ pl=Promise.reject(e); }
  Promise.resolve(pl).then(function(){ camLog("play ok: "+why); },function(e){ camLog("play refused: "+why+" "+((e&&e.name)||"")); });
}
function watchLive(gen){
  clearInterval(LIVE.watch);
  LIVE.watch=setInterval(function(){
    if(gen!==LIVE.gen || !LIVE.on){ clearInterval(LIVE.watch); return; }
    if(LIVE.muted && Date.now()-LIVE.muted>=MUTE_MS){ restartLive("muted"); return; }
    if(LIVE.seen) return;
    var t=Date.now()-LIVE.since;
    if(t>=NOFRAME_MS) restartLive("no frame");
    else if(t>=REPLAY_MS && !LIVE.replayed){ LIVE.replayed=true; playLive("watchdog"); }
  },WATCH_MS);
}
function restartLive(why){
  if(LIVE.restarts>=1){
    camLog("none: "+why);
    stopLive(); LIVE.failed=true; LIVE.why=why; camModeLabel(); camIdle();
    return;
  }
  LIVE.restarts++; camLog("restart: "+why);
  stopLive(); startLive();
}
function camModeLabel(){
  var has=!!F.roll && !rollFull();
  $("cam-mode").textContent = !has ? "" : LIVE.on ? "" :
    (liveSupported() ? (LIVE.failed ? tr("cam.nolive") : "") : tr("cam.needhttps"));
  $("cam-live-tag").hidden=!LIVE.on;
  $("cam-live-tag").textContent="LIVE "+lensName(lensNow());
}
function lensNow(){ return LENS.pick(LIVE.lenses,LIVE.lens); }
function mirrored(){ return lensNow().id==="f"; }
/* what the screen calls a lens: its focal length; the plain back/front pair has none to tell */
function lensName(L){ return L.id==="f" ? tr("cam.lens.front") : L.fallback ? tr("cam.lens.back") : tr("cam.lens.mm",{mm:LENS.MM[L.id]}); }
function videoFor(L){
  /* the latent image wants detail: an iPhone answers 1280x960 with 960x1280 at 30 fps (darkroom.md section 3) */
  var v={width:{ideal:1280}, height:{ideal:960}};
  if(L.deviceId) v.deviceId={exact:L.deviceId}; else v.facingMode=L.facing;
  return {video:v, audio:false};
}
function stopStream(s){ if(s) s.getTracks().forEach(function(t){ t.stop(); }); }
function capsOf(o){ try{ return o && typeof o.getCapabilities==="function" ? o.getCapabilities() : null; }catch(e){ return null; } }
/* Find the physical lenses. Names only come once the camera is allowed, so if they are blank, open the
   plain back camera first. Names in another language with no capabilities on the device list: open each
   camera for a moment and read its track's capabilities. Never use the virtual cameras (Dual Wide,
   Triple): they switch lenses by themselves when something comes close. */
function findLenses(alive){
  var md=navigator.mediaDevices;
  var list=function(){ return md.enumerateDevices ? md.enumerateDevices().then(function(ds){ return ds.filter(function(d){ return d.kind==="videoinput"; }); }) : Promise.resolve([]); };
  var named=function(ds){ return ds.length>0 && ds.every(function(d){ return !!d.label; }); };
  var info=function(d,caps){ return {deviceId:d.deviceId, label:d.label, caps:caps}; };
  return list().then(function(ds){
    if(named(ds) || !alive()) return alive() ? ds : null;
    return md.getUserMedia(videoFor(LENS.pick(null,LIVE.lens))).then(function(s){ stopStream(s); return list(); });
  }).then(function(ds){
    if(!ds) return undefined;   /* left before the names came: look again next time */
    var found=LENS.identify(ds.map(function(d){ return info(d,capsOf(d)); }));
    if(found || ds.length<2 || !named(ds) || !alive()) return found;
    return ds.reduce(function(pr,d){ return pr.then(function(seen){
      return md.getUserMedia(videoFor({deviceId:d.deviceId})).then(function(s){
        var caps=capsOf(s.getVideoTracks()[0]); stopStream(s); return seen.concat([info(d,caps)]);
      },function(){ return seen.concat([info(d,null)]); });
    }); },Promise.resolve([])).then(LENS.identify);
  }).then(function(found){ if(found!==undefined) LIVE.lenses=found||LENS.FALLBACK; });
}
function startLive(){
  if(LIVE.on || LIVE.opening || !liveSupported() || !F.roll || rollFull()) { camModeLabel(); return; }
  /* every stopLive starts a new generation: an answer for an older one is thrown away */
  var gen=++LIVE.gen; LIVE.opening=true; LIVE.failed=false; camLog("starting");
  /* a stream that comes while the page is hidden is let go: the next resume opens one, and the phone has said yes by then */
  var alive=function(){ return gen===LIVE.gen && !document.hidden && !$("v-cam").hidden && !!F.roll && !rollFull(); };
  (LIVE.lenses ? Promise.resolve() : findLenses(alive)).then(function(){
    return alive() ? navigator.mediaDevices.getUserMedia(videoFor(lensNow())) : null;
  }).then(function(stream){
    if(!stream) return;
    if(!alive()){ stopStream(stream); return; }
    LIVE.opening=false; LIVE.stream=stream; LIVE.on=true; LIVE.failed=false;
    LIVE.since=Date.now(); LIVE.seen=false; LIVE.replayed=false; LIVE.muted=0; camLog("stream on");
    stream.getVideoTracks().forEach(function(k){
      k.addEventListener("ended",function(){ if(gen===LIVE.gen){ camLog("track ended"); restartLive("ended"); } });
      k.addEventListener("mute",function(){ if(gen===LIVE.gen){ camLog("track muted"); LIVE.muted=Date.now(); } });
      k.addEventListener("unmute",function(){ if(gen===LIVE.gen){ camLog("track unmuted"); LIVE.muted=0; } });
    });
    $("cam-video").srcObject=stream; playLive("start");
    if(F.place) geoWatch(gen);
    camModeLabel(); LIVE.raf=requestAnimationFrame(liveTick); watchLive(gen);
  }).catch(function(e){
    if(gen!==LIVE.gen) return;
    camLog("open failed: "+((e&&e.name)||""));
    /* the remembered camera list is stale (a camera went away): find the lenses again */
    if(e && (e.name==="OverconstrainedError" || e.name==="NotFoundError")) LIVE.lenses=null;
    if(e && e.name==="NotAllowedError"){ LIVE.failed=true; LIVE.why=e.name; camModeLabel(); toast(tr("cam.denied")); return; }
    restartLive((e&&e.name)||"error");
  }).then(function(){ if(gen===LIVE.gen) LIVE.opening=false; });
}
function stopLive(){
  stopGeo();
  cancelAnimationFrame(LIVE.raf); clearInterval(LIVE.watch); LIVE.on=false; LIVE.opening=false; LIVE.gen++; LIVE.muted=0;
  if(LIVE.stream){ stopStream(LIVE.stream); LIVE.stream=null; }
  var v=$("cam-video"); if(v) v.srcObject=null;
  if(!$("v-cam").hidden) camModeLabel();
}
/* Place (地点): the watch runs only while the finder's stream is on. A fix stays two minutes in memory; a new
   watch starts with every new stream (a lens swap, a resume). The fix itself is never stored here. */
function geoWatch(gen){
  if(!F.place || !navigator.geolocation || !navigator.geolocation.watchPosition) return;
  try{
    LIVE.geo=navigator.geolocation.watchPosition(function(pos){
      if(gen!==LIVE.gen || !LIVE.on || !F.place) return;   /* an answer for a stream that is gone */
      var c=pos.coords, at=typeof pos.timestamp==="number" ? pos.timestamp : Date.now();
      GEO.fixes.push({lat:c.latitude,lon:c.longitude,acc:c.accuracy,at:at});
      var cut=Date.now()-120000;
      GEO.fixes=GEO.fixes.filter(function(f){ return f.at>=cut; });
      if(GEO.fixes.length>30) GEO.fixes=GEO.fixes.slice(GEO.fixes.length-30);
    }, function(e){
      if(gen!==LIVE.gen || !F.place) return;
      /* the phone said no (the first prompt, or later in its settings): Place goes off and stays off until the menu */
      if(e && e.code===1){ stopGeo(); F.place=false; saveCamera(); toast(tr("cam.place.off")); }
    }, {enableHighAccuracy:true,maximumAge:0,timeout:30000});
  }catch(e){ LIVE.geo=null; }
}
function stopGeo(){
  if(LIVE.geo!==null){
    if(navigator.geolocation && navigator.geolocation.clearWatch){ try{ navigator.geolocation.clearWatch(LIVE.geo); }catch(e){} }
    LIVE.geo=null;
  }
  GEO.fixes=[];
}
function liveTick(t){
  if(!LIVE.on) return;
  LIVE.raf=requestAnimationFrame(liveTick);
  if(t-LIVE.last<80) return;          /* about 12 frames a second is plenty for an LCD */
  LIVE.last=t;
  var v=$("cam-video");
  if(Date.now()<LIVE.hold || v.readyState<2 || !v.videoWidth) return;
  var lum=lumaFrom(v,v.videoWidth,v.videoHeight,CW,CH,mirrored());
  drawPx(cctx,cimg,ditherLuma(lum,CW,CH,F.exposure,F.contrast));
  if(!LIVE.seen){ LIVE.seen=true; LIVE.restarts=0; camLog("live"); }
  if(LIVE.swapping) endSwap();
}
/* SELECT: the next lens. The finder goes dark, as for the shutter, until the new lens gives a picture. */
function nextLens(){
  if(!LIVE.on || LIVE.swapping) return;
  LIVE.lens=LENS.next(LIVE.lenses,LIVE.lens).id; sfx("tap");
  $("cam-shut").hidden=false; LIVE.swapping=Date.now()+160;
  clearTimeout(LIVE.swapTimer); LIVE.swapTimer=setTimeout(function(){ LIVE.swapping=Date.now(); endSwap(); },2500);
  stopLive(); startLive(); renderCam(); saveFilmSoon();
}
function endSwap(){
  if(Date.now()<LIVE.swapping) return;
  LIVE.swapping=0; clearTimeout(LIVE.swapTimer); $("cam-shut").hidden=true;
  if(!LIVE.on && !LIVE.opening) camIdle();
}
/* The latent image: the finder's 8:7 crop of the full picture, 800x700, mirrored like the finder for the front lens,
   with no other change (exposure and contrast are recorded, the darkroom applies them). The drawing is done at once,
   while the picture is the one the shutter saw; the JPEG is encoded and stored in the background. */
function latentFrom(src,sw,sh,mirror){
  var ar=LATENT.W/LATENT.H, cw=sw, ch=sw/ar; if(ch>sh){ ch=sh; cw=sh*ar; }
  var c=document.createElement("canvas"); c.width=LATENT.W; c.height=LATENT.H;
  var x=c.getContext("2d"); x.imageSmoothingEnabled=true; x.imageSmoothingQuality="high";
  if(mirror){ x.translate(LATENT.W,0); x.scale(-1,1); }
  x.drawImage(src,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,LATENT.W,LATENT.H);
  return c;
}
function keepLatent(roll,n,c){
  var job=new Promise(function(resolve){ c.toBlob(resolve,"image/jpeg",LATENT.Q); }).then(function(blob){
    if(!blob) throw new Error("encode");
    return FILES.put(latentKey(roll,n),blob);
  }).catch(function(){ if(F.roll===roll) toast(tr("cam.lost")); });
  F.jobs.push(job);
}
/* The shutter's place: one fix from the last two minutes, sealed with the darkroom key before the frame is written
   again. The job catches its own errors (unloadRoll waits for every job, and a rejected one would fail the unload). */
function sealPlace(fr,now){
  var at=GEOTAG.pick(GEO.fixes,now);
  if(!at) return;
  var job=Promise.resolve().then(function(){
    return LP.darkroomKey.ensure();   /* the first sealed place makes the key (Place is on before any menu tap) */
  }).then(function(key){
    if(!key) throw new Error("nokey");
    return GEOTAG.seal(crypto.subtle,key,crypto.getRandomValues(new Uint8Array(12)),{lat:at.lat,lon:at.lon,acc:at.acc});
  }).then(function(sealed){
    fr.geo=sealed;
    camLog("geo sealed, acc "+Math.round(at.acc)+" m");
    if(S.db) return put(S.refs.frames.doc(fr.roll+"-"+pad2(fr.n)),fr);
  }).catch(function(){ camLog("geo failed"); });
  F.jobs.push(job);
}
function takeFrame(px,latent){
  var n=F.frames.length+1, now=Date.now(), roll=F.roll;
  if(F.date) burnDate(px,CW,CH,now,F.res);
  var fr={roll:roll, n:n, px:Array.prototype.join.call(px,""), taken:now, tz:-new Date(now).getTimezoneOffset(), dated:F.date, exposure:F.exposure, contrast:F.contrast};
  if(LIVE.on) fr.lens=lensNow().id;   /* for the lab to print later; the system camera's lens is unknown */
  F.frames.push(fr);
  /* film: you never see the frame. The shutter blinks, the film winds on. */
  sfx("shutter"); $("cam-shut").hidden=false; LIVE.hold=Date.now()+320;
  setTimeout(function(){ $("cam-shut").hidden=true; if(!LIVE.on) camIdle(); },160);
  setTimeout(function(){ sfx("tick"); },260); setTimeout(function(){ sfx("tick"); },360);
  /* the latent first: on the last frame renderCam opens the unload menu, which stops the stream */
  if(latent && S.db) keepLatent(roll,n,latent());
  /* the place job before renderCam: the unload menu must already see it (the stream, and its fix, stop there) */
  if(latent && LIVE.on && S.db) sealPlace(fr,now);
  renderCam();
  /* a job too: unloading deletes the frame documents, and a late write landing after that delete would leave a stray frame */
  if(S.db) F.jobs.push(put(S.refs.frames.doc(roll+"-"+pad2(n)),fr).then(function(ok){ if(!ok) toast(tr("cam.lost")); }));
  if(rollFull()){ toast(tr("cam.last")); stopLive(); }
}
$("cam-shutter").onclick=function(){ shoot(); };
function shoot(){
  if(!F.roll || rollFull() || !$("cam-shut").hidden) return;
  var v=$("cam-video"), st=liveState();
  if(st==="live"){
    camLog("shutter: live");
    var w=v.videoWidth, h=v.videoHeight, m=mirrored();
    var lum=lumaFrom(v,w,h,CW,CH,m);
    takeFrame(ditherLuma(lum,CW,CH,F.exposure,F.contrast),function(){ return latentFrom(v,w,h,m); });
    return;
  }
  /* starting: the shutter is not cocked yet; a tick, and the press is a gesture to ask the stream to play */
  if(st==="starting"){ camLog("shutter: starting"); sfx("tick"); if(LIVE.on && !LIVE.seen) playLive("shutter"); return; }
  camLog("shutter: system camera");
  LIVE.picker=true; $("cam-file").click();
}
/* Back from the system camera (a photo, cancel, or the page getting focus again): iOS may have taken the hardware, so a
   stream that was on restarts, and a finder that failed the way the system camera makes it fail tries again. */
var PICKER_TOOK={ended:1, muted:1, NotReadableError:1, AbortError:1};
function pickerBack(why){
  if(!LIVE.picker) return;
  LIVE.picker=false; camLog("system camera closed: "+why);
  if($("v-cam").hidden || CAM.mode || LIVE.opening) return;
  if(LIVE.on){ LIVE.restarts=0; stopLive(); startLive(); }
  else if(LIVE.failed && PICKER_TOOK[LIVE.why]){ LIVE.restarts=0; startLive(); }
}
$("cam-file").addEventListener("cancel",function(){ pickerBack("cancel"); });
window.addEventListener("focus",function(){ pickerBack("focus"); });
/* iOS may refuse play() outside a gesture: any tap or key while the stream waits for its first picture asks again */
["pointerup","keydown"].forEach(function(ev){
  document.addEventListener(ev,function(){ if(LIVE.on && !LIVE.seen && !$("v-cam").hidden) playLive("gesture"); },true);
});
$("cam-file").addEventListener("change",function(){
  var f=this.files && this.files[0]; this.value="";
  pickerBack("photo");
  if(!f || !F.roll || rollFull()) return;
  $("cam-dev").hidden=false;
  var url=URL.createObjectURL(f), img=new Image();
  img.onload=function(){
    var px=ditherLuma(lumaOf(img,CW,CH),CW,CH,F.exposure,F.contrast), lat=latentFrom(img,img.naturalWidth,img.naturalHeight,false);
    URL.revokeObjectURL(url);
    $("cam-dev").hidden=true; takeFrame(px,function(){ return lat; });
  };
  img.onerror=function(){ URL.revokeObjectURL(url); $("cam-dev").hidden=true; toast(tr("cam.badphoto")); };
  img.src=url;
});

/* ---- the strip: one wide picture laid out like a 35mm negative strip, frames left to right.
   Frame pixels are written straight into ImageData: Safari can swap red/blue when a
   canvas is drawn onto another canvas right after putImageData.
   o: {pal (four [r,g,b] tones), res, size, loaded, out (when it left the camera), lead (the stock word on the
   leader), edges (the edge print under even and odd frames)}. The darkroom draws negatives with it (apps/darkroom.js).
   Developed film (darkroom step 2) adds {colour (per frame an RGBA {data, w, h} of FW x FH, drawn instead of px through
   pal), edgeInk (a CSS colour for the edge print), marks (per frame a short text after its number, the focal length)};
   pal then only colours the base, the holes and the leader. Without them the strip is exactly the negative's. ---- */
var STRIP={S:2, H:320, LEAD:200, TRAIL:64, PITCH:272, FW:256, FH:224, FY:48};
function stripWidth(n){ return STRIP.LEAD + n*STRIP.PITCH - (STRIP.PITCH-STRIP.FW) + STRIP.TRAIL; }
function buildStrip(frames,o){
  var PAL=o.pal, rgb=function(t){ return "rgb("+PAL[t].join(",")+")"; }, fw=128*o.res;
  var n=frames.length, c=document.createElement("canvas"); c.width=stripWidth(n); c.height=STRIP.H;
  var x=c.getContext("2d",{willReadFrequently:true});
  x.fillStyle=rgb(0); x.fillRect(0,0,c.width,c.height);
  for(var hx=0;hx<c.width;hx+=30){ x.fillStyle=rgb(1); x.fillRect(hx+9,8,12,14); x.fillRect(hx+9,STRIP.H-22,12,14); }
  x.textBaseline="top";
  var fit=function(text,px,y,tone){ var sz=px; do{ x.font=sz+'px "VT323", monospace'; sz--; } while(x.measureText(text).width>STRIP.LEAD-40 && sz>8); x.fillStyle=rgb(tone); x.fillText(text,24,y); };
  fit("LO-PDA",30,70,2); fit(o.lead,22,104,2); fit(o.size+" EXP",22,130,2);
  fit("LOADED "+stampOf(o.loaded).slice(0,8),16,172,1); fit("OUT    "+stampOf(o.out).slice(0,8),16,192,1);
  frames.forEach(function(fr,k){
    var fx=STRIP.LEAD+k*STRIP.PITCH;
    x.fillStyle=rgb(2); x.font='16px "VT323", monospace'; x.fillText(pad2(k+1),fx,26);
    if(o.marks && o.marks[k]) x.fillText(o.marks[k],fx+40,26);
  });
  x.fillStyle=rgb(1); x.font='18px "VT323", monospace'; x.fillText("END",c.width-STRIP.TRAIL+12,STRIP.H/2-9);
  /* edge print in the bottom rebate, as on real film: maker, stock, and a frame number every frame */
  x.font='15px "VT323", monospace';
  frames.forEach(function(fr,k){
    var fx=STRIP.LEAD+k*STRIP.PITCH;
    x.fillStyle=o.edgeInk||rgb(1); x.fillText(o.edges[k%2],fx+4,STRIP.FY+STRIP.FH+5);
    x.fillStyle=rgb(2); x.fillText(String(k+1)+"▸",fx+STRIP.FW-26,STRIP.FY+STRIP.FH+5);
  });
  /* frames last, as raw pixels at 2x */
  var sc=STRIP.FW/fw;   /* 2 for standard film, 1 for fine grain: the strip geometry stays the same */
  frames.forEach(function(fr,k){
    var img=x.createImageData(STRIP.FW,STRIP.FH), d=img.data;
    if(o.colour){ d.set(o.colour[k].data); x.putImageData(img,STRIP.LEAD+k*STRIP.PITCH,STRIP.FY); return; }
    var px=pxFromString(fr.px);
    for(var y=0;y<STRIP.FH;y++) for(var xx=0;xx<STRIP.FW;xx++){
      var t=PAL[px[Math.floor(y/sc)*fw+Math.floor(xx/sc)]], q=(y*STRIP.FW+xx)*4;
      d[q]=t[0]; d[q+1]=t[1]; d[q+2]=t[2]; d[q+3]=255;
    }
    x.putImageData(img,STRIP.LEAD+k*STRIP.PITCH,STRIP.FY);
  });
  return c;
}

/* ---- the 3:4 contact-sheet card: a whole roll laid out on photo paper ---- */
var CARD={W:1080, H:1440, PAPER:[241,236,225], INK:"#2b2a26", SOFT:"#8a857a"};
function fontsReady(){
  try{ if(document.fonts && document.fonts.load) return Promise.all([document.fonts.load('40px "VT323"'),document.fonts.load('28px "DotGothic16"')]).catch(function(){}); }catch(e){}
  return Promise.resolve();
}
/* draw a frame's pixels into a w x h block of the card (nearest neighbour, no canvas-to-canvas copy) */
function putFrame(x,px,pw,ph,pal,dx,dy,w,h){
  var img=x.createImageData(w,h), d=img.data;
  for(var y=0;y<h;y++){ var sy=Math.min(ph-1,Math.floor(y*ph/h)); for(var xx=0;xx<w;xx++){
    var t=pal[px[sy*pw+Math.min(pw-1,Math.floor(xx*pw/w))]], o=(y*w+xx)*4; d[o]=t[0]; d[o+1]=t[1]; d[o+2]=t[2]; d[o+3]=255; } }
  x.putImageData(img,dx,dy);
}
/* The contact sheet, made the way a lab makes one: the strip is cut into pieces of a few frames, the pieces
   are laid side by side on paper, and the paper is printed. Frame numbers and edge print come from the film
   itself; a short last piece simply leaves paper showing.
   o: the strip's options, plus {paper, ink, soft (CSS colours), head (top left), sub (the line under it), foot}. */
function buildCard(frames,o){
  var n=frames.length;
  var strip=buildStrip(frames,o), sw=strip.width, sd=strip.getContext("2d").getImageData(0,0,sw,STRIP.H).data;
  var c=document.createElement("canvas"); c.width=CARD.W; c.height=CARD.H;
  var x=c.getContext("2d",{willReadFrequently:true});
  x.fillStyle=o.paper; x.fillRect(0,0,c.width,c.height);
  var MX=72, TOP=236, BOTTOM=110, GAP=26, avail=CARD.H-TOP-BOTTOM, innerW=CARD.W-2*MX;
  /* frames per piece: whichever lets the pieces be printed largest */
  var per=3, s=0;
  [3,4,5,6].forEach(function(k){
    var rows=Math.ceil(n/k), sc=Math.min(innerW/(k*STRIP.PITCH), (avail-(rows-1)*GAP)/(rows*STRIP.H));
    if(sc>s+1e-6){ s=sc; per=k; }
  });
  var rows=Math.ceil(n/per), pieceH=Math.round(STRIP.H*s), blockW=Math.round(per*STRIP.PITCH*s);
  var ox=Math.round((CARD.W-blockW)/2), oy=TOP+Math.round((avail-(rows*pieceH+(rows-1)*GAP))/2);
  var day=new Date(o.loaded);
  x.textBaseline="alphabetic";
  x.fillStyle=o.ink; x.font='76px "VT323", monospace'; x.fillText(o.head,MX,128);
  x.font='30px "VT323", "DotGothic16", monospace'; x.textAlign="right";
  x.fillText(String(day.getFullYear())+"."+pad2(day.getMonth()+1)+"."+pad2(day.getDate()),CARD.W-MX,126);
  x.textAlign="left"; x.fillStyle=o.soft; x.font='26px "DotGothic16", "VT323", monospace';
  x.fillText(o.sub,MX,176);
  x.fillStyle=o.ink; x.fillRect(MX,200,CARD.W-2*MX,3);
  x.textAlign="center"; x.fillStyle=o.soft; x.font='24px "VT323", monospace';
  x.fillText(o.foot,CARD.W/2,CARD.H-56);
  x.textAlign="left";
  /* pieces last, copied pixel by pixel (never drawImage: Safari swaps red and blue on that path) */
  var seed=(o.loaded|0)>>>0;
  for(var r=0;r<rows;r++){
    var first=r*per, count=Math.min(per,n-first);
    var sx0=STRIP.LEAD+first*STRIP.PITCH-(STRIP.PITCH-STRIP.FW)/2, srcW=count*STRIP.PITCH;
    var dw=Math.round(srcW*s), dh=pieceH;
    seed=(seed*1103515245+12345)>>>0;
    var jx=(seed>>>16)%7-3;                    /* hand-laid: each piece sits a little off */
    var img=x.createImageData(dw,dh), d=img.data;
    for(var yy=0;yy<dh;yy++){
      var sy=Math.min(STRIP.H-1,Math.floor(yy/s));
      for(var xx=0;xx<dw;xx++){
        var sxp=Math.min(sw-1,Math.floor(sx0+xx/s)), so=(sy*sw+sxp)*4, q=(yy*dw+xx)*4;
        d[q]=sd[so]; d[q+1]=sd[so+1]; d[q+2]=sd[so+2]; d[q+3]=255;
      }
    }
    x.putImageData(img,ox+jx,oy+r*(pieceH+GAP));
  }
  return c;
}

/* Taking the roll out: it goes into the darkroom's film box (data/users/local/rolls) once every latent image is
   stored, then the camera is empty. The latent images keep their keys. */
function rollDoc(frames,bytes){
  return {id:F.roll, no:F.no, stock:F.stock, seed:F.seed, size:F.size, res:F.res, loaded:F.loaded, out:Date.now(), name:"", bytes:bytes,
    frames:frames.map(function(fr){
      var f={n:fr.n, px:fr.px, taken:fr.taken};
      if(typeof fr.tz==="number") f.tz=fr.tz;   /* the shooting time zone travels with the negative */
      if(fr.blank) f.blank=fr.blank;
      else { f.dated=!!fr.dated; f.exposure=fr.exposure|0; f.contrast=fr.contrast|0; if(fr.lens) f.lens=fr.lens; if(fr.geo) f.geo=fr.geo; }
      return f;
    })};
}
function unloadRoll(){
  if(CAM.busy || !rollFull()) return;
  var roll=F.roll, frames=F.frames.slice();
  var clear=function(){
    F.roll=null; F.frames=[]; F.jobs=[];
    if(S.db){
      S.refs.film.delete().catch(function(){});
      frames.reduce(function(pr,fr){ return pr.then(function(){ return S.refs.frames.doc(roll+"-"+pad2(fr.n)).delete().catch(function(){}); }); },Promise.resolve());
    }
    stopLive(); camIdle(); camSheet(null); renderCam();
  };
  if(!S.db){ clear(); return; }
  CAM.busy=true; drawMenu();
  Promise.all(F.jobs).then(function(){
    return Promise.all(frames.map(function(fr){ return fr.blank ? null : FILES.get(latentKey(roll,fr.n)).catch(function(){ return null; }); }));
  }).then(function(blobs){
    var bytes=0;
    blobs.forEach(function(b){ if(b) bytes+=b.size||b.byteLength||0; });
    frames.forEach(function(fr){ bytes+=fr.px.length; });
    return put(S.refs.rolls.doc(roll),rollDoc(frames,bytes));
  }).then(function(ok){
    CAM.busy=false;
    if(!ok){ drawMenu(); sfx("err"); return; }
    sfx("ok"); toast(tr("cam.unloaded")); clear();
  },function(){ CAM.busy=false; drawMenu(); sfx("err"); toast(tr("cam.lost")); });
}

/* rewind early: the unshot frames get fogged and develop white */
function rewindEarly(){
  if(!F.roll || rollFull()) return;
  var fill=new Array(CW*CH+1).join("3"), now=Date.now(), writes=[];
  for(var n=F.frames.length+1;n<=F.size;n++){
    var fr={roll:F.roll, n:n, px:fill, taken:now, tz:-new Date(now).getTimezoneOffset(), blank:"light"};
    F.frames.push(fr);
    if(S.db) writes.push([S.refs.frames.doc(F.roll+"-"+pad2(n)),fr]);
  }
  stopLive(); camIdle(); camSheet(null);
  for(var k=0;k<6;k++) setTimeout(function(){ sfx("tick"); },k*70);
  toast(tr("cam.rewound")); renderCam();
  writes.reduce(function(pr,w){ return pr.then(function(){ return put(w[0],w[1]); }); },Promise.resolve());
}

function loadFilm(){
  /* Storage not open yet: the camera stays at 读取中… with no film to load, so nothing can be shot into a roll the
     ready hook would then read as "no film" and drop. Storage that failed for good (nostore): no film at all, the
     LCD says so, and nothing is shot that could never reach the darkroom (issue #291). */
  if(!S.db){ if(F.nostore){ F.ready=true; renderCam(); } return Promise.resolve(); }
  return S.refs.camera.get().then(function(sn){ var c=sn.exists?own(sn.data()):null; F.count=Math.max(F.count,(c&&c.rolls)|0); F.place=!(c&&c.place===false); },function(){})
  .then(function(){ return S.refs.film.get(); }).then(function(sn){
    var d=sn.exists?own(sn.data()):null;
    if(!d || !d.roll){ F.roll=null; F.frames=[]; F.ready=true; return; }
    /* a roll from before 0.14.0 (a tint, no stock, no latent images) cannot be developed in colour: it is void.
       Opening the camera clears it (voidStale); nothing is made up for it (darkroom.md, decision 7). */
    if(!STOCKS[d.stock] || typeof d.seed!=="number"){ F.stale=d.roll; F.roll=null; F.frames=[]; F.ready=true; return; }
    F.roll=d.roll; F.size=Math.min(d.size||12,16); F.loaded=d.loaded||Date.now(); F.exposure=d.exposure|0; F.contrast=d.contrast|0; F.date=d.date!==false;
    F.stock=d.stock; F.seed=d.seed>>>0; F.no=d.no|0; F.jobs=[]; setRes(d.res||1);
    LIVE.lens=LENS.ORDER.indexOf(d.lens)>=0?d.lens:"w";
    return S.refs.frames.where("roll","==",F.roll).get().then(function(q){
      var list=q.docs.map(function(x){ return own(x.data()); }).filter(function(fr){ return fr && fr.px && fr.px.length===CW*CH; });
      list.sort(function(a,b){ return a.n-b.n; });
      F.frames=list; F.ready=true;
    });
  }).catch(function(e){ F.ready=true; toast(tr("cam.readfail",{code:(e&&e.code)||tr("common.unknown")})); });
}

/* the boot screen's timers. Leaving mid-boot (HOME) and coming back starts a new run: stopBoot clears the old
   run's timeout and interval and bumps bootRun, so a callback from an old run sees it is stale and stops. */
var camLinked=false, bootTimer=null, bootIv=null, bootRun=0;
function stopBoot(){ clearTimeout(bootTimer); clearInterval(bootIv); bootTimer=bootIv=null; bootRun++; }
function camBoot(){
  stopBoot();
  var run=bootRun, box=$("cam-boot"), reduce=window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(camLinked || reduce){ camLinked=true; return; }
  var film = F.roll ? tr("cam.boot.filmof",{name:stockLabel(F.stock), stock:stockName(F.res), n:F.frames.length, size:F.size}) : tr("cam.boot.nofilm");
  var shake=tr("cam.boot.shake"), sep=I18N.lang==="zh"?" ： ":": ";
  var lines=[[tr("cam.boot.slot"),"…",380],[tr("cam.boot.found"),tr("cam.boot.lens"),420],[shake,"",0],[tr("cam.boot.fw"),"CAM-OS 1.03",300],[tr("cam.boot.film"),film,360],["",tr("cam.boot.done"),500]];
  box.textContent=""; box.hidden=false;
  var skip=document.createElement("div"); skip.className="skip"; skip.textContent=tr("cam.boot.skip");
  var done=function(){ stopBoot(); camLinked=true; box.hidden=true; box.onclick=null; };
  box.onclick=done;
  var i=0;
  (function next(){
    if(box.hidden || run!==bootRun) return;
    if(i>=lines.length){ bootTimer=setTimeout(done,700); return; }
    var L=lines[i++], d=document.createElement("div"); d.className="ln";
    box.insertBefore(d,skip.parentNode?skip:null);
    if(!skip.parentNode) box.appendChild(skip);
    if(L[0]===shake){
      var n=0; d.className="ln bar8";
      bootIv=setInterval(function(){
        if(run!==bootRun) return;
        n++; if(n===1) sfx("modem"); d.textContent=shake+" ["+"█".repeat(n)+"░".repeat(10-n)+"]";
        if(n>=10){ clearInterval(bootIv); bootIv=null; d.textContent=shake+" [██████████] OK"; bootTimer=setTimeout(next,240); sfx("ok"); }
      },70);
      return;
    }
    d.textContent=L[0] ? L[0]+" … " : "";
    bootTimer=setTimeout(function(){ if(run!==bootRun) return; d.textContent=(L[0]?L[0]+(L[1]!=="…"?sep:" "):"")+L[1]; bootTimer=setTimeout(next,L[2]); },260);
  })();
}
/* the old roll and every frame left from it go, with one line to say so */
function voidStale(){
  if(!F.stale) return;
  F.stale=null;
  if(S.db){
    S.refs.film.delete().catch(function(){});
    S.refs.frames.get().then(function(q){
      return q.docs.reduce(function(pr,x){ return pr.then(function(){ return S.refs.frames.doc(x.id).delete().catch(function(){}); }); },Promise.resolve());
    }).catch(function(){});
  }
  toast(tr("cam.void"));
}
function openCam(){
  CAM.mode=null; camSheet(null); LIVE.restarts=0;
  show("cam"); showPad(true); renderCam(); camIdle();
  LP.keepAwake(true);   /* the viewfinder keeps the screen on */
  var go=function(){ voidStale(); camBoot(); renderCam(); startLive(); };
  if(F.ready) go(); else loadFilm().then(go);
}

/* ---- camera controls: the screen is one fixed panel; the back opens for rolls and menus.
   Chin buttons, after the Game Boy Camera: A shutter, up/down brightness, left/right contrast,
   START body menu, SELECT the next lens. The key strip on screen does the same by touch. ---- */
var CAM={mode:null, menu:null, sel:0, busy:false, roll:0, aNone:false};
function camSheet(name){
  CAM.mode=name;
  $("cam-load").hidden=name!=="load";
  $("cam-menu").hidden=name!=="menu";
  if(name) stopLive();
  if(name==="load") buildRolls();
}
/* Place (地点): the one prompt must run inside the tap, so getCurrentPosition is called before the key is waited for;
   the key is chained alongside. The menu note lives on M.note, which drawMenu already reads (and CAM.busy still wins). */
function pickPlace(M){
  M.note=""; PLACE.try++;
  if(F.place){
    F.place=false; stopGeo(); saveCamera(); drawMenu(); return;
  }
  if(!navigator.geolocation || !navigator.geolocation.getCurrentPosition){ M.note="cam.place.none"; drawMenu(); return; }
  var tok=PLACE.try, g=navigator.geolocation;
  F.place=true; saveCamera(); drawMenu();
  try{
    g.getCurrentPosition(function(){},function(e){
      if(tok!==PLACE.try || !F.place) return;
      if(e && e.code===1){ F.place=false; stopGeo(); saveCamera(); M.note="cam.place.denied"; sfx("err"); drawMenu(); }
    },{enableHighAccuracy:true,maximumAge:0,timeout:30000});
  }catch(e){ /* other errors leave Place on, with no note */ }
  LP.darkroomKey.ensure().then(function(){},function(){
    if(tok!==PLACE.try || !F.place) return;
    F.place=false; stopGeo(); saveCamera(); M.note="cam.place.nokey"; sfx("err"); drawMenu();
  });
}
function camMenu(kind){
  var left=F.size-F.frames.length, M;
  /* titles, labels and notes are keys, so an open menu redraws in the new language */
  if(kind==="body") M={title:"cam.menu.body", note:"", back:function(){ camSheet(null); renderCam(); startLive(); }, items:[
    {label:"cam.menu.date", value:function(){ return tr(F.date?"set.on":"set.off"); }, pick:function(){ toggleDate(); }},
    {label:"cam.menu.place", value:function(){ return tr(F.place?"set.on":"set.off"); }, pick:function(){ pickPlace(M); }},
    {label:"cam.menu.lens", value:function(){ return lensName(lensNow()); }, pick:function(){ LIVE.lens=LENS.next(LIVE.lenses,LIVE.lens).id; saveFilmSoon(); }},
    {label:"cam.menu.rewind", value:function(){ return tr("cam.menu.left",{n:left}); }, pick:function(){ camMenu("rewind"); }},
    {label:"cam.menu.finder", pick:function(){ M.back(); }}
  ]};
  else if(kind==="rewind") M={title:"cam.menu.rewind", note:"cam.menu.rewindnote", back:function(){ camMenu("body"); }, items:[
    {label:"cam.menu.rewindgo", pick:function(){ rewindEarly(); }},
    {label:"common.cancel", pick:function(){ camMenu("body"); }}
  ]};
  /* a finished roll has one way to go: out, into the darkroom's film box */
  else if(kind==="done") M={title:"cam.menu.done", note:"cam.menu.donenote", back:null, items:[
    {label:"cam.menu.unload", pick:function(){ unloadRoll(); }}
  ]};
  M.left=left; CAM.menu=M; CAM.sel=0; camSheet("menu"); drawMenu();
}
function drawMenu(){
  var M=CAM.menu; $("menu-title").textContent=tr(M.title); $("menu-note").textContent=CAM.busy?tr("cam.unloading"):M.note?tr(M.note,{n:M.left}):"";
  var ul=$("menu-list"); ul.textContent="";
  M.items.forEach(function(it,i){
    var li=document.createElement("li"); li.className=i===CAM.sel?"on":"";
    li.appendChild(document.createTextNode(tr(it.label)));
    if(it.value){ var v=document.createElement("small"); v.textContent=it.value(); li.appendChild(v); }
    li.onclick=function(){ CAM.sel=i; drawMenu(); menuPick(); };
    ul.appendChild(li);
  });
  document.querySelector("#cam-menu .menu-keys").textContent=tr("cam.menu.keys")+(M.back?tr("cam.menu.keysback"):"");
}
function menuPick(){ if(CAM.busy) return; var it=CAM.menu.items[CAM.sel]; sfx("tap"); it.pick(); if(CAM.mode==="menu" && CAM.menu && CAM.menu.items.indexOf(it)>=0) drawMenu(); }

/* the roll picker: canisters on a shelf, slide them sideways. Each stock's label has its own four-tone pattern and
   its speed printed on it; no maker's logo, no real film's packaging. */
var ROLL_PATTERN={
  portrait:function(x,y){ return ((x+y)>>2)%2 ? 2 : 3; },
  sunny:   function(x,y){ var dx=x-24, dy=y-25, r=dx*dx+dy*dy; return r<20 ? 3 : r<30 ? 2 : (dx===0||dy===0||dx===dy||dx===-dy) ? 2 : 1; },
  verde:   function(x,y){ return ((x-(y>>1))%6+6)%6<3 ? 1 : 2; },
  pastel:  function(x,y){ var a=x%8, b=y%8; return (a===3&&b===3) ? 3 : (a===2&&b===3)||(a===4&&b===3)||(a===3&&b===2)||(a===3&&b===4) ? 1 : 2; },
  tungsten:function(x,y){ return y>28 ? 1 : (x*7+y*13)%23===0 ? 3 : 0; },
  noir:    function(x,y){ return ((x>>1)+(y>>1))%2 ? 0 : 2; },
  expired: function(x,y){ return (x*x*3+y*7+x*y)%5<2 ? 2 : 3; }
};
function drawCanister(cv,id){
  var W=48,H=64, x=cv.getContext("2d"), img=x.createImageData(W,H), d=img.data, px=new Uint8Array(W*H).fill(255);
  var put=function(X,Y,t){ if(X>=0&&Y>=0&&X<W&&Y<H) px[Y*W+X]=t; };
  var rect=function(x0,y0,w,h,t){ for(var Y=y0;Y<y0+h;Y++) for(var X=x0;X<x0+w;X++) put(X,Y,t); };
  rect(19,0,10,6,0); rect(21,1,6,4,2);                 /* spool knob */
  rect(7,6,34,5,0); rect(8,7,32,3,1);                  /* top cap */
  rect(8,11,32,44,0); rect(9,11,30,44,2);              /* body */
  rect(9,15,30,36,3);                                  /* label */
  for(var Y=17;Y<33;Y++) for(var X=10;X<38;X++) put(X,Y,ROLL_PATTERN[id](X,Y));
  /* the speed in the date back's digits, then printed lines */
  var iso=stockPrint(id).split(" ")[1]||"", cx=11;
  iso.split("").forEach(function(ch){ var bits=DIGITS[ch]; if(bits) for(var r=0;r<5;r++) for(var c=0;c<3;c++) if(bits[r*3+c]==="1") put(cx+c,35+r,0); cx+=4; });
  if(!iso) rect(10,37,28,2,0);
  rect(10,42,18,2,1); rect(10,46,12,2,1);
  rect(40,30,8,16,0); for(var k=0;k<3;k++) rect(42,32+k*5,3,3,2);                   /* film tongue */
  rect(7,55,34,5,0); rect(8,56,32,3,1);                /* bottom cap */
  rect(21,60,6,4,0);
  for(var i=0;i<W*H;i++){ var o=i*4; if(px[i]===255){ d[o+3]=0; continue; } var t=TONES[px[i]]; d[o]=t[0]; d[o+1]=t[1]; d[o+2]=t[2]; d[o+3]=255; }
  x.putImageData(img,0,0);
}
function buildRolls(){
  var box=$("rolls");
  if(!box.children.length){
    STOCK_ORDER.forEach(function(id,i){
      var b=document.createElement("button"); b.type="button"; b.className="roll"; b.setAttribute("data-stock",id);
      var cv=document.createElement("canvas"); cv.width=48; cv.height=64; drawCanister(cv,id);
      var lab=document.createElement("span"); lab.className="lab";
      b.appendChild(cv); b.appendChild(lab);
      b.onclick=function(){ if(CAM.roll===i) return; pickRoll(i,true); };
      box.appendChild(b);
    });
    var t=null;
    box.addEventListener("scroll",function(){
      clearTimeout(t); t=setTimeout(function(){
        var mid=box.scrollLeft+box.clientWidth/2, best=0, bd=1e9;
        Array.prototype.forEach.call(box.children,function(c,i){ var cx=c.offsetLeft+c.offsetWidth/2, dd=Math.abs(cx-mid); if(dd<bd){ bd=dd; best=i; } });
        if(best!==CAM.roll){ CAM.roll=best; sfx("move"); paintRolls(); }
      },90);
    });
  }
  CAM.roll=Math.max(0,STOCK_ORDER.indexOf(nextStockId));
  paintRolls();
  requestAnimationFrame(function(){ fitRolls(); pickRoll(CAM.roll,false); });
}
/* the chosen roll is drawn at full size, so canister + label must fit the strip's height; on a short screen
   (iPhone SE in Safari, 320 wide) the canister shrinks instead of the label being cut (sdk/UI.md) */
function fitRolls(){
  var box=$("rolls"), c=box.children[0]; if(!c || !box.clientHeight) return;
  var lab=c.querySelector(".lab").offsetHeight;
  var h=Math.max(48,Math.min(128,Math.floor(box.clientHeight-lab-6-2)));
  box.style.setProperty("--can-h",h+"px");
}
window.addEventListener("resize",function(){ if(!$("cam-load").hidden) fitRolls(); });
function pickRoll(i,smooth){
  var box=$("rolls"), c=box.children[i]; if(!c) return;
  CAM.roll=i; paintRolls();
  box.scrollTo({left:c.offsetLeft+c.offsetWidth/2-box.clientWidth/2, behavior:smooth?"smooth":"auto"});
}
function paintRolls(){
  if(!$("rolls").children.length) return;
  nextStockId=STOCK_ORDER[CAM.roll];
  Array.prototype.forEach.call($("rolls").children,function(c,i){
    var id=c.getAttribute("data-stock");
    c.className="roll"+(i===CAM.roll?" on":"");
    c.querySelector(".lab").innerHTML="";
    c.querySelector(".lab").appendChild(document.createTextNode(stockLabel(id)));
    var sm=document.createElement("small"); sm.textContent=tr("cam.load.label",{n:nextSize, fine:nextStock===2?tr("cam.load.fine"):""}); c.querySelector(".lab").appendChild(sm);
  });
  $("roll-count").lastChild.textContent=tr("cam.load.exp",{n:nextSize});
  $("roll-stock").lastChild.textContent=stockName(nextStock);
  $("roll-note").textContent=tr("stock."+nextStockId+".note")+tr(nextStock===2?"cam.load.note2":"cam.load.note1");
}
function rollSize(step){ var S3=[8,12,16], i=S3.indexOf(nextSize); nextSize=S3[(i+step+3)%3]; sfx("tick"); paintRolls(); }
function rollStock(){ nextStock=nextStock===2?1:2; sfx("tick"); paintRolls(); }
$("roll-count").onclick=function(){ rollSize(1); };
$("roll-stock").onclick=function(){ rollStock(); };
$("roll-prev").onclick=function(){ pickRoll(Math.max(0,CAM.roll-1),true); };
$("roll-next").onclick=function(){ pickRoll(Math.min(STOCK_ORDER.length-1,CAM.roll+1),true); };
$("roll-go").onclick=function(){ if(CAM.mode==="load") loadRoll(); };

function camButton(b,down){
  var boot=$("cam-boot");
  if(!boot.hidden){ if(down && (b==="a"||b==="b"||b==="start") && boot.onclick) boot.onclick(); return; }
  /* actions that open the share sheet or the system camera wait for the release: phones only
     count a finger lifting as permission to open those */
  if(CAM.mode==="menu"){
    if(!down){ if(b==="a") menuPick(); return; }
    var n=CAM.menu.items.length;
    if(b==="up"||b==="down"){ CAM.sel=(CAM.sel+(b==="down"?1:n-1))%n; sfx("move"); drawMenu(); }
    else if(b==="b" && CAM.menu.back){ sfx("miss"); CAM.menu.back(); }
    return;
  }
  if(CAM.mode==="load"){
    if(!down) return;
    if(b==="left") pickRoll(Math.max(0,CAM.roll-1),true);
    else if(b==="right") pickRoll(Math.min(STOCK_ORDER.length-1,CAM.roll+1),true);
    else if(b==="up") rollSize(1); else if(b==="down") rollSize(-1);
    else if(b==="select") rollStock();
    else if(b==="a"||b==="start") loadRoll();
    return;
  }
  if(!F.roll || rollFull()) return;
  /* A: the live finder shoots on the press; the system camera opens on the release, and only if the press found no
     finder either (liveState); while the finder starts, the press only ticks */
  if(b==="a"){
    if(down){ CAM.aNone=liveState()==="none"; if(!CAM.aNone) shoot(); }
    else if(CAM.aNone){ CAM.aNone=false; if(liveState()==="none") shoot(); }
    return;
  }
  if(!down) return;
  if(b==="up") setExposure(F.exposure+1); else if(b==="down") setExposure(F.exposure-1);
  else if(b==="right") setContrast(F.contrast+1); else if(b==="left") setContrast(F.contrast-1);
  else if(b==="start"){ sfx("tap"); camMenu("body"); }
  else if(b==="select") nextLens();
}
function camLayout(){
  var box=$("finder-box"), f=$("finder"); if($("v-cam").hidden || !box.clientWidth) return;
  var w=box.clientWidth-16, h=box.clientHeight-16, k=Math.min(w/128,h/112);
  f.style.width=Math.floor(128*k)+"px"; f.style.height=Math.floor(112*k)+"px";
}
if(window.ResizeObserver) new ResizeObserver(function(){ camLayout(); }).observe($("finder-box"));
window.addEventListener("resize",camLayout);

LP.film={STOCKS:STOCKS, STOCK_ORDER:STOCK_ORDER, stockLabel:stockLabel, stockPrint:stockPrint, LATENT:LATENT, latentKey:latentKey,
  STRIP:STRIP, stripWidth:stripWidth, buildStrip:buildStrip, CARD:CARD, buildCard:buildCard, putFrame:putFrame, fontsReady:fontsReady,
  stampOf:stampOf, fileStamp:fileStamp,
  ditherLuma:ditherLuma,   /* the reader dithers book pictures with the same look */
  /* the snap viewfinder (apps/snap.js) starts from the lenses found so far (or null), names them and opens them the same way */
  lenses:function(){ return LIVE.lenses; }, lensName:lensName, videoFor:videoFor};
LP.padRoute("cam",function(b,down){ if($("v-cam").hidden) return false; camButton(b,down); return true; });
LP.builtin({id:"camera", label:"app.camera", icon:"camera", view:"cam",
  open:function(){ openCam(); },
  tag:function(){ return F.roll?(F.frames.length+"/"+F.size):""; },
  leave:function(){ stopBoot(); stopLive(); LP.keepAwake(false); },
  lang:function(){ paintRolls(); fitRolls(); if(!$("v-cam").hidden) renderCam(); },
  padLayout:function(){ if(!$("v-cam").hidden) camLayout(); },
  ready:function(){ loadFilm().then(function(){ if(!$("v-home").hidden) LP.renderHome(); if(!$("v-cam").hidden) renderCam(); }); },
  nostore:function(){ F.nostore=true; F.ready=true; if(!$("v-cam").hidden) renderCam(); },
  /* hidden while getUserMedia is pending (the phone's prompt): the request is left to finish, so the phone is not asked
     twice; a stream that comes while hidden is let go (startLive's alive) */
  pause:function(){ if(LIVE.opening){ camLog("hidden while opening"); return; } stopLive(); },
  resume:function(){ if(!$("v-cam").hidden && !CAM.mode){ LIVE.restarts=0; startLive(); } }});
})();
