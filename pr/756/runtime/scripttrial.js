/*
 * Lo-PDA runtime: trying out a script before it is handed over (decisions.md section 128). The AI writes a whole program
 * blind, so the scripts program runs it once in the same sandbox a run uses, for about three seconds, and looks: did it
 * throw, is the screen empty, does the content fit, did it reach for the network. What it finds goes on the screen and, once,
 * back to the AI. Also here: telling a file that stopped halfway, and joining the rest onto it.
 * Pure functions, plus probe(), which runs inside the sandboxed frame (injected with toString, so it must stay
 * self-contained). No LP and no DOM of its own, so Node tests can run it.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
/* messages that say something about the trial, not about the program: a tap that no finger made, sound with no real tap */
var NOISE=/ResizeObserver loop|NotAllowedError|AbortError|PointerCapture|play\(\) request/i;
var MASKED=/^Script error\.?( @0:0)?$/;

/* ---------- inside the frame ---------- */
function probe(){
  var blocked=[];
  function post(m){ m.trial=1; parent.postMessage(m,"*"); }
  /* a synthetic pointer has no capture to give; the real one does */
  try{ Element.prototype.setPointerCapture=Element.prototype.releasePointerCapture=function(){}; }catch(e){}
  window.__lpTell=function(e){ post({op:"top", msg:(e && e.name ? e.name+": " : "")+String((e && e.message) || e), stack:String((e && e.stack) || "")}); };
  document.addEventListener("securitypolicyviolation",function(e){
    if(blocked.length<4) blocked.push({what:String(e.effectiveDirective||e.violatedDirective||""), url:String(e.blockedURI||"").slice(0,120)});
  });
  function box(el){
    var r=el.getBoundingClientRect(), cs;
    if(r.width<2 || r.height<2) return null;
    cs=getComputedStyle(el);
    return cs.visibility==="hidden" || cs.display==="none" || cs.opacity==="0" ? null : r;
  }
  function name(el){
    var t=String(el.innerText||el.value||"").replace(/\s+/g," ").replace(/^ | $/g,"").slice(0,16);
    return el.tagName.toLowerCase()+(el.id ? "#"+el.id : typeof el.className==="string" && el.className ? "."+el.className.split(/\s+/)[0] : "")+(t ? "「"+t+"」" : "");
  }
  /* more than one colour on it; a canvas that cannot be read counts as painted */
  function painted(c){
    var g, d, i, v, first=null, step;
    if(!box(c) || !c.width || !c.height) return false;
    try{ g=c.getContext("2d"); if(!g) return true; d=g.getImageData(0,0,c.width,c.height).data; }catch(e){ return true; }
    step=4*Math.max(1,Math.floor(c.width*c.height/60000));
    for(i=0;i<d.length;i+=step){
      v=d[i+3]<16 ? -1 : d[i]<<16|d[i+1]<<8|d[i+2];
      if(first===null) first=v; else if(v!==first) return true;
    }
    return false;
  }
  function all(sel){ return Array.prototype.slice.call(document.querySelectorAll(sel),0,400); }
  function blank(){
    var body=document.body, back;
    if(!body) return true;
    if(String(body.innerText||"").replace(/\s/g,"")) return false;
    if(all("canvas").some(painted)) return false;
    if(all("svg,img,video,button,input,select,textarea").some(function(el){ return !!box(el); })) return false;
    /* a game drawn with plain boxes: any box with a colour of its own */
    back=getComputedStyle(body).backgroundColor;
    return !all("body *").some(function(el){
      var cs, bg; if(el.tagName==="CANVAS" || el.tagName==="SCRIPT" || !box(el)) return false;
      cs=getComputedStyle(el); bg=cs.backgroundColor;
      return (bg!==back && bg!=="transparent" && !/, 0\)$/.test(bg)) || parseFloat(cs.borderTopWidth)>0 || cs.backgroundImage!=="none";
    });
  }
  /* can a finger scroll to it? moved: it sits in a box shifted on purpose (a drawer waiting outside the screen) */
  function reach(el,axis){
    var p=el, cs, o;
    for(;p && p!==document.documentElement;p=p.parentElement){
      cs=getComputedStyle(p); o=axis==="y" ? cs.overflowY : cs.overflowX;
      if(cs.transform && cs.transform!=="none") return true;
      if(p!==el && p!==document.body && (o==="auto" || o==="scroll")) return true;
    }
    if(axis==="x") return false;
    return getComputedStyle(document.documentElement).overflowY!=="hidden" && getComputedStyle(document.body).overflowY!=="hidden";
  }
  function look(){
    var w=innerWidth, h=innerHeight, de=document.documentElement, body=document.body, low=[], wide=[], far=false, over=0;
    if(body){
      all("button,input,select,textarea,a[href],[onclick],canvas").forEach(function(el){
        var r=box(el); if(!r || r.bottom<=h+6 || reach(el,"y")) return;
        if(el.tagName==="CANVAS"){ if((r.bottom-h)/r.height>0.08) low.push(name(el)); }
        else { low.push(name(el)); if(r.top>h-22) far=true; }
      });
      over=Math.round(Math.max(de.scrollWidth,body.scrollWidth)-w);
      if(over>2) all("body *").forEach(function(el){
        var r=box(el); if(r && r.right>w+2 && !reach(el,"x")) wide.push({n:name(el), r:r.right});
      });
      wide.sort(function(a,b){ return b.r-a.r; });
    }
    return {w:w, h:h, blank:blank(), low:low.slice(0,3), far:far, over:wide.length ? over : 0, wide:wide.slice(0,2).map(function(x){ return x.n; })};
  }
  function fire(el,type,x,y){
    var o={bubbles:true, cancelable:true, composed:true, clientX:x, clientY:y, button:0, buttons:/up|end|click/.test(type) ? 0 : 1, view:window}, t;
    if(/^touch/.test(type)){
      if(!window.Touch || !window.TouchEvent) return;
      try{
        t=new Touch({identifier:1, target:el, clientX:x, clientY:y});
        el.dispatchEvent(new TouchEvent(type,{bubbles:true, cancelable:true, touches:type==="touchend" ? [] : [t], targetTouches:type==="touchend" ? [] : [t], changedTouches:[t]}));
      }catch(e){}
      return;
    }
    if(/^pointer/.test(type) && window.PointerEvent){ o.pointerId=1; o.isPrimary=true; o.pointerType="touch"; el.dispatchEvent(new PointerEvent(type,o)); }
    else if(!/^pointer/.test(type)) el.dispatchEvent(new MouseEvent(type,o));
  }
  function under(x,y){ return document.elementFromPoint(x,y) || document.body || document.documentElement; }
  function tap(x,y){
    var el=under(x,y);
    ["pointerdown","touchstart","mousedown","pointerup","touchend","mouseup","click"].forEach(function(t){ fire(el,t,x,y); });
  }
  function swipe(){
    var x=innerWidth*0.2, y=innerHeight*0.6, el=under(x,y), i;
    fire(el,"pointerdown",x,y); fire(el,"touchstart",x,y);
    for(i=1;i<=5;i++){ x=innerWidth*(0.2+0.12*i); fire(el,"pointermove",x,y); fire(el,"touchmove",x,y); }
    fire(el,"pointerup",x,y); fire(el,"touchend",x,y);
  }
  function press(n){
    var b=all("button").filter(function(el){ var r=box(el); return r && !el.disabled && r.top<innerHeight && r.bottom>0; })[n];
    if(b) b.click();
  }
  function go(){
    post({op:"look", look:look(), blocked:blocked});
    /* past the title: a tap in the middle, a swipe, the first buttons; the chin keys come from outside. A throw in here is
       the program's own handler and reaches the shim's error report by itself */
    var steps=[function(){ tap(innerWidth/2,innerHeight/2); }, swipe, function(){ press(0); }, function(){ press(1); }, function(){ press(2); },
      function(){ tap(innerWidth/2,innerHeight*0.4); }];
    steps.forEach(function(f,i){ setTimeout(f,150+i*180); });
    setTimeout(function(){ post({op:"done", blocked:blocked}); },150+steps.length*180+400);
  }
  addEventListener("load",function(){ setTimeout(go,900); });
}

/* ---------- outside ---------- */
/* the page to try: the program as a run would wrap it, with the probe ahead of its first line. top: every top-level
   script in a try, for Safari, which masks what they throw as "Script error." (decisions.md section 110) */
function page(html, wrap, opts, top){
  if(top) html=String(html).replace(/(<script(?![^>]*\b(?:src|type)\s*=)[^>]*>)([\s\S]*?)(<\/script>)/gi,function(m,a,b,c){
    return b.replace(/\s/g,"") ? a+"try{"+b+"\n}catch(e){window.__lpTell(e);throw e;}"+c : m;
  });
  var doc=wrap(html,opts), mark="<script>("+probe.toString()+")();<\/script>", at=doc.indexOf("<\/script>");
  return at<0 ? mark+doc : doc.slice(0,at+9)+mark+doc.slice(at+9);
}
/* a syntax error said by the engine itself: the source is parsed, never run. A module or a JSON block is left alone */
function syntax(html){
  var re=/<script([^>]*)>([\s\S]*?)<\/script>/gi, m;
  while((m=re.exec(String(html)))){
    if(/\bsrc\s*=/i.test(m[1]) || (/\btype\s*=/i.test(m[1]) && !/javascript/i.test(m[1]))) continue;
    try{ new Function(m[2]); }catch(e){
      if(e && e.name==="SyntaxError") return "SyntaxError: "+e.message;
      return "";   /* a page that forbids it: nothing learned */
    }
  }
  return "";
}
/* where in the program an error points: [line, column], the line 0 when it does not say or lies outside the program.
   shift: how many lines the wrapper put in front */
function place(html, err, shift){
  var n=+err.line||0, col=0, m=/about:srcdoc:(\d+)(?::(\d+))?/.exec(err.stack||"");
  if(m && (!n || n===+m[1])){ n=+m[1]; col=+m[2]||0; }
  n=n ? n-shift : 0;
  return [n>0 && n<=String(html).split("\n").length ? n : 0, col];
}
function lineNo(html, err, shift){ return place(html,err,shift)[0]; }
/* the words of that line. A long one (a program on one line) is cut to the part around the error's column, or the end that is
   thrown away may be the broken one */
function lineOf(html, err, shift){
  var at=place(html,err,shift), col=at[1], s, from;
  if(!at[0]) return "";
  s=String(html).split("\n")[at[0]-1];
  from=s.length>120 && col>90 ? Math.min(col-90,s.length-120) : 0;
  return s.slice(from,from ? from+120 : undefined).replace(/^\s+|\s+$/g,"").slice(0,120);
}
/* is this a whole page that stopped halfway? One that ends on </script> or </body> only left its last tag out */
function isCut(code){
  var s=String(code==null ? "" : code);
  if(!/<!doctype\s+html|<html[\s>]/i.test(s) || /<\/html\s*>/i.test(s)) return false;
  return !/<\/(?:script|body)\s*>\s*(?:```)?\s*$/i.test(s);
}
/* the rest of a file joined onto its first half: a fence or a repeated tail is dropped; an answer that started over
   replaces the half */
function stitch(head, rest){
  head=String(head==null ? "" : head); rest=String(rest==null ? "" : rest).replace(/^\s*```[a-z]*[ \t]*\n/i,"");
  if(/^\s*(?:<!doctype\s+html|<html[\s>])/i.test(rest)) return rest;
  for(var n=Math.min(600,head.length,rest.length);n>=6;n--) if(head.slice(-n)===rest.slice(0,n)) return head+rest.slice(n);
  return head+rest;
}
/* what a trial saw -> its problems, worst first: {kind, auto, ...}. auto: the program cannot be used like this, so it is
   worth one more call without asking. The rest is said, and left to the player. */
function judge(seen){
  var out=[], l=seen.look, errs=[], net=[];
  (seen.errors||[]).forEach(function(e){
    if(!e || NOISE.test(e.msg) || errs.length>=3) return;
    if(!errs.some(function(x){ return x.msg===e.msg; })) errs.push(e);
  });
  errs.forEach(function(e){ out.push({kind:"error", auto:true, msg:e.msg, src:e.src||"", stack:e.stack||""}); });
  (seen.blocked||[]).forEach(function(b){
    if(!/^https?:/i.test(b.url) || net.some(function(x){ return x.url===b.url; })) return;
    net.push(b); out.push({kind:"net", auto:/^(script|connect)/.test(b.what), url:b.url});
  });
  if(!l){ if(!errs.length) out.push({kind:"hang", auto:true}); return out; }
  if(l.blank) out.push({kind:"blank", auto:true, w:l.w, h:l.h});
  if(l.low.length) out.push({kind:"low", auto:!!l.far, what:l.low.join("、"), w:l.w, h:l.h});
  if(l.over>2) out.push({kind:"wide", auto:false, n:l.over, what:l.wide.join("、"), w:l.w, h:l.h});
  return out;
}
/* the answer to a question PAD asks during a trial: nothing is kept, opened or sent. kv is a copy of the script's save */
function answer(d, kv){
  var i=d.i;
  if(d.op==="load") return {op:"loaded", i:i, v:Object.prototype.hasOwnProperty.call(kv,d.k) ? kv[d.k] : null};
  if(d.op==="save"){ try{ kv[d.k]=JSON.parse(JSON.stringify(d.v)); }catch(e){} return null; }
  if(d.op==="remove"){ delete kv[d.k]; return null; }
  if(d.op==="info") return {op:"infoed", i:i, v:null};
  if(d.op==="file") return {op:"filed", i:i, v:d.kind==="export" ? "cancelled" : null};
  if(d.op==="sense") return d.action==="start" ? {op:"sensed", i:i, v:"none"} : null;
  if(d.op==="notes") return {op:"noted", i:i, v:"denied"};
  if(d.op==="say") return {op:"said", i:i, v:"unavailable"};
  if(d.op==="snap") return {op:"snapped", i:i, v:null};
  if(d.op==="dict") return {op:"dicted", i:i, v:null};
  if(d.op==="link") return i ? {op:"linked", i:i, v:d.action==="open" ? "none" : "closed"} : null;
  if(d.op==="ai") return i ? {op:"aied", i:i, error:"nokey"} : null;
  return null;
}
/* Is an idea so short that a program made from it is a guess? Chinese characters and words, counted alike */
function vague(idea){
  var s=String(idea||""), n=(s.match(/[\u3400-\u9fff\u3040-\u30ff]/g)||[]).length+(s.replace(/[\u3400-\u9fff\u3040-\u30ff]/g," ").match(/[A-Za-z0-9]+/g)||[]).length;
  return n<14;
}
/* the one question the AI may ask back: {q, a:[2 or 3 short answers]}, or null when it has none or did not answer in form */
function question(text){
  var m=/\{[\s\S]*\}/.exec(String(text||"")), j, a;
  try{ j=m && JSON.parse(m[0]); }catch(e){ j=null; }
  if(!j || typeof j.q!=="string" || !Array.isArray(j.a)) return null;
  a=j.a.filter(function(x){ return typeof x==="string" && x.replace(/\s/g,""); }).map(function(x){ return x.replace(/\s+/g," ").slice(0,40); }).slice(0,3);
  return j.q.replace(/\s/g,"") && a.length>=2 ? {q:j.q.replace(/\s+/g," ").slice(0,80), a:a} : null;
}

window.LopdaTrial={page:page, syntax:syntax, lineOf:lineOf, lineNo:lineNo, isCut:isCut, stitch:stitch, judge:judge, answer:answer, vague:vague,
  question:question, probe:probe, MASKED:MASKED, NOISE:NOISE};
})();
