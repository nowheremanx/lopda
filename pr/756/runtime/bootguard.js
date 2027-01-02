/*
 * Lo-PDA runtime: the boot guard. Loaded first, in <head>, before every other script.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 *
 * Some phone browsers run an old engine of their own (Android browsers built on an old Chromium). When one of them
 * cannot parse or run core.js, nothing else starts and the screen stayed on 启动中 for good, with no word of why.
 * This file notices that and says it, in both languages, with the first error for a bug report (decisions.md
 * section 107). It is plain ES3 and needs nothing else: strings.js may be the very file that failed, so its two
 * sentences live here and not in strings.js. On a browser where the runtime starts it does nothing at all.
 */
(function(){
var first="", box=null, LOAD_MS=30000;
function on(el,ev,fn){ if(el.addEventListener) el.addEventListener(ev,fn,false); }
/* the first script error, before boot.js has run: the cause, the later ones are its echoes */
on(window,"error",function(e){
  if(first || window.LOPDA_BOOTED) return;
  first=String((e && e.message) || "error")+(e && e.filename ? " ("+String(e.filename).replace(/^.*\//,"")+":"+e.lineno+")" : "");
});
function engine(){
  var ua=navigator.userAgent||"", m=ua.match(/(Chrome|Firefox|Version)\/[\d.]+/);
  return m ? m[0] : ua.slice(0,80);
}
function show(slow){
  if(window.LOPDA_BOOTED) return;
  if(box && box.parentNode) box.parentNode.removeChild(box);
  var d=box=document.createElement("div"), ink="#1f2a14";
  d.id="bootguard";
  d.setAttribute("role","alert");
  d.style.cssText="position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;overflow:auto;background:#a3ad7e;color:"+ink+
    ";font:16px/1.5 sans-serif;padding:24px 20px;box-sizing:border-box;-webkit-text-size-adjust:100%";
  function p(text,size,color){
    var e=document.createElement("p"); e.style.cssText="margin:0 0 14px;font-size:"+size+"px;color:"+(color||ink);
    e.appendChild(document.createTextNode(text)); d.appendChild(e); return e;
  }
  p("Lo-PDA",20).style.fontWeight="bold";
  if(slow){
    p("没有加载完。网络可能太慢，请稍后刷新再试。",16);
    p("Lo-PDA did not finish loading. The network may be slow: please reload in a moment.",16);
  }else{
    p("这个浏览器启动不了 Lo-PDA。请复制网址，换用最新版 Chrome、Edge、Firefox 或 Safari 打开。",16);
    p("This browser cannot start Lo-PDA. Please open the same address in a recent Chrome, Edge, Firefox or Safari.",16);
  }
  var b=document.createElement("button");
  b.type="button";
  b.style.cssText="min-height:44px;padding:0 18px;margin:0 0 18px;font:inherit;color:#a3ad7e;background:"+ink+";border:0;border-radius:6px";
  b.appendChild(document.createTextNode("刷新 / Reload"));
  b.onclick=function(){ location.reload(); };
  d.appendChild(b);
  p("详情 / Details: "+(first || (slow ? "timeout" : "no error"))+" · "+engine(),12,"#4a5a32");
  p(location.href,12,"#4a5a32");
  (document.body || document.documentElement).appendChild(d);
}
/* every script in index.html is parser-blocking, so by DOMContentLoaded they have all run: boot.js has set
   LOPDA_BOOTED, or the runtime did not start */
on(document,"DOMContentLoaded",function(){ setTimeout(function(){
  if(!window.LOPDA_BOOTED){ show(false); return; }
  if(box && box.parentNode) box.parentNode.removeChild(box);   /* the slow note, and the runtime came up after all */
},0); });
/* a script that never arrives holds DOMContentLoaded back for good */
setTimeout(function(){ if(document.readyState==="loading") show(true); },LOAD_MS);
})();
