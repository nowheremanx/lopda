/* lo-learn.js 0.2.1: the shared learning kit for Lo-PDA apps. MIT License. See sdk/LO-LEARN.md.
 *
 * Five parts, one file, no DOM outside a canvas and no PAD: the app keeps its own buttons and passes in plain models.
 *
 *   LoLearn.srs       Leitner boxes for any string ids, the daily due list and the streak days
 *   LoLearn.progress  the lessons done, today's goal and the 14-day log
 *   LoLearn.ex        the exercises: a type registry, a seeded rng, make / check / scored
 *   LoLearn.ui        one canvas in the four tones, the lopix12 letters, text wrapping and the parts of a screen
 *   LoLearn.views     the screens: intro, pick, match, build, done, path, and the new scene, reply and fill
 *
 * 0.2.0, the lesson screens' fixes from the kana course (docs/decisions.md section 86): a line drawn at scale 2
 * or more (or at scale 1 when the call asks for {fine: true}) is typed in the phone's own font at the device's
 * resolution and cut to one tone, over the LCD picture in present(); the bitmaps stay for measuring. cover() hides
 * only the part of such a line under something drawn later (the answer bar, the path's bands), and only the dimmed
 * dialog stamps the letters back to dots (flatten), since the dim must show through them. The keys at the foot of a
 * screen stand off the bottom edge (bottomGap), where a thumb going for the phone's HOME would land; views with a
 * continue key also return a full-screen "anywhere" target, listed last, that hit() takes only when no other part
 * is under the point; pick offers a "noaudio" way out of a listening question; and LoLearn.ui.guard(ms) keeps a
 * tap from counting just after a screen changed.
 *
 * The letters come from the shared font block: lo-learn needs lo-title's data-lo-title block for its font block.
 * tools/bundle-app.mjs still writes that font block after the later of the lo-game and lo-title blocks; an app
 * keeps an empty data-lo-learn block and that title block, runs the bundler, and LoLearn.ui.create() reads
 * LoTitle.fontData() when the app passes no font of its own.
 *
 *   var ui = LoLearn.ui.create(canvas, {});                  // the canvas is sized by the app's CSS
 *   ui.fit();                                                // true when the LCD grid changed
 *   var targets = LoLearn.views.pick(ui, model, T);          // draws the whole screen, returns [{id, r}]
 *   ui.present();
 *   PAD.on("press", function (b) { ... LoLearn.ui.nav(targets, cur, b) ... });
 *
 * Every screen reads a plain model (m) and a table of words (T) and returns the targets it drew, so a tap
 * (LoLearn.ui.hit) and a key (LoLearn.ui.nav) reach the same parts. Nothing here knows a language, a course or a
 * kind of exercise: an app registers its own exercise types and gives the words.
 *
 * ES5 on purpose: the file is pasted into an app's script tag with no module loader, like lo-game and lo-title.
 */
var LoLearn=(function(){"use strict";var VERSION="0.2.1";var DAY_RE=/^\d{4}-\d{2}-\d{2}$/;function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function isObj(o){return!!o&&typeof o==="object"&&!Array.isArray(o);}
function isDay(s){if(typeof s!=="string"||!DAY_RE.test(s))return false;var y=Number(s.slice(0,4)),m=Number(s.slice(5,7)),d=Number(s.slice(8,10));var t=new Date(y,m-1,d);return t.getFullYear()===y&&t.getMonth()===m-1&&t.getDate()===d;}
function isInt(n){return typeof n==="number"&&isFinite(n)&&Math.floor(n)===n;}
function isCount(n){return isInt(n)&&n>=0;}
function isId(s){return typeof s==="string"&&s.length>0;}
function pad2(n){return(n<10?"0":"")+n;}
var CAP=8;var WAIT=[1,2,4,8,16];function dayKey(dateObj){if(!dateObj||typeof dateObj.getFullYear!=="function")return"";var y=dateObj.getFullYear(),m=dateObj.getMonth()+1,d=dateObj.getDate();if(!isFinite(y)||!isFinite(m)||!isFinite(d))return"";return y+"-"+pad2(m)+"-"+pad2(d);}
function addDays(day,n){if(!isDay(day))return"";var y=Number(day.slice(0,4)),m=Number(day.slice(5,7)),d=Number(day.slice(8,10));return dayKey(new Date(y,m-1,d+(isInt(n)?n:0)));}
function readBoxes(src,into){for(var k in src){if(!has(src,k)||!isId(k))continue;var v=src[k];if(!Array.isArray(v)||v.length<2)continue;if(typeof v[0]!=="number"||!isFinite(v[0])||!isDay(v[1]))continue;var box=Math.floor(v[0]);into[k]=[box<0?0:box>5?5:box,v[1]];}
return into;}
function readDays(src){if(!isObj(src))return{last:"",streak:0};var last=isDay(src.last)?src.last:"";return{last:last,streak:last&&isCount(src.streak)?src.streak:0};}
function readSrs(src){var out={boxes:{},days:{last:"",streak:0}};if(!isObj(src))return out;var boxes=isObj(src.boxes)?src.boxes:(has(src,"boxes")||has(src,"days")?null:src);if(boxes)readBoxes(boxes,out.boxes);out.days=readDays(src.days);return out;}
function dueList(boxes,today,ids,newUsedToday,cap){var src=isObj(boxes)?boxes:{},t=isDay(today)?today:"";var list=Array.isArray(ids)?ids.filter(isId):[];var limit=isCount(cap)?cap:CAP,order={},seen={},started=[],fresh=[],i,id,e,k;for(i=0;i<list.length;i++)if(!has(order,list[i]))order[list[i]]=i;for(k in src){if(!has(src,k)||!isId(k))continue;e=src[k];if(!(Array.isArray(e)&&isCount(e[0])&&e[0]>0))continue;if(!(t&&isDay(e[1])&&e[1]<=t))continue;started.push([k,e[1],has(order,k)?0:1,has(order,k)?order[k]:0]);}
for(i=0;i<list.length;i++){id=list[i];if(has(seen,id))continue;seen[id]=true;e=src[id];if(!(Array.isArray(e)&&isCount(e[0])&&e[0]>0))fresh.push(id);}
started.sort(function(a,b){if(a[1]!==b[1])return a[1]<b[1]?-1:1;if(a[2]!==b[2])return a[2]-b[2];if(a[2]===0&&a[3]!==b[3])return a[3]-b[3];return a[0]<b[0]?-1:a[0]>b[0]?1:0;});var due=started.map(function(x){return x[0];});var room=limit-(isCount(newUsedToday)?newUsedToday:0);return{due:due,fresh:room>0?fresh.slice(0,room):[]};}
function applyAnswer(entry,right,today){var t=isDay(today)?today:"";if(!right)return[1,addDays(t,1)];var box=Array.isArray(entry)&&isCount(entry[0])?entry[0]:0;box=box<1?1:box+1;if(box>5)box=5;return[box,addDays(t,WAIT[box-1])];}
function streakAfter(days,today){var t=isDay(today)?today:"";var last=days&&isDay(days.last)?days.last:"";var streak=days&&isCount(days.streak)?days.streak:0;if(!t)return{last:last,streak:streak};if(last===t)return{last:t,streak:streak};if(last&&last===addDays(t,-1))return{last:t,streak:streak+1};return{last:t,streak:1};}
function liveStreak(days,today){var t=isDay(today)?today:"";if(!t||!days||!isDay(days.last)||!isCount(days.streak))return 0;if(days.last===t||days.last===addDays(t,-1))return days.streak;return 0;}
var GOAL=1;var LOG=14;function readIds(src){var seen={},out=[];if(!Array.isArray(src))return out;src.forEach(function(id){if(isId(id)&&!seen[id]){seen[id]=true;out.push(id);}});return out.sort();}
function readProgress(saved){var s=isObj(saved)?saved:{};var goal=isObj(s.goal)&&isDay(s.goal.day)&&isCount(s.goal.n)?{day:s.goal.day,n:s.goal.n}:{day:"",n:0};var log=Array.isArray(s.log)?s.log.filter(isDay).slice(-LOG):[],seen={},clean=[];log.forEach(function(d){if(!seen[d]){seen[d]=true;clean.push(d);}});return{les:readIds(s.les),goal:goal,log:clean};}
function next(order,done){var list=Array.isArray(order)?order:[],d=Array.isArray(done)?done:[];for(var i=0;i<list.length;i++)if(isId(list[i])&&d.indexOf(list[i])<0)return list[i];return"";}
function open(order,done,id){var d=Array.isArray(done)?done:[];if(d.indexOf(id)>=0)return true;return isId(id)&&next(order,d)===id;}
function goalToday(goal,today){return goal&&goal.day===today?goal.n:0;}
function logDay(log,today){var out=(Array.isArray(log)?log:[]).filter(function(d){return d!==today&&isDay(d);});if(isDay(today))out.push(today);return out.slice(-LOG);}
function finishLesson(prog,id,today){var p=isObj(prog)?prog:{},les=readIds(p.les);if(isId(id)&&les.indexOf(id)<0){les.push(id);les.sort();}
return{les:les,goal:{day:isDay(today)?today:"",n:goalToday(p.goal,today)+1},log:logDay(p.log,today)
};}
function week(log,today){var out=[];for(var i=6;i>=0;i--)out.push((Array.isArray(log)?log:[]).indexOf(addDays(today,-i))>=0);return out;}
function rng(seed){var a=(isFinite(seed)?Math.floor(seed):0)>>>0;return function(){a=(a+0x6D2B79F5)>>>0;var t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function shuffle(list,rand){if(!Array.isArray(list))return[];var r=typeof rand==="function"?rand:rng(0);for(var i=list.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=list[i];list[i]=list[j];list[j]=t;}
return list;}
var TYPES={};function register(type,spec){if(!isId(type))throw new TypeError("LoLearn.ex.register needs a type name");if(!isObj(spec)||typeof spec.make!=="function"||typeof spec.check!=="function")
throw new TypeError('LoLearn.ex.register("'+type+'") needs make and check');TYPES[type]={make:spec.make,check:spec.check,scored:spec.scored!==false};return TYPES[type];}
function make(type,ctx,target){var t=TYPES[type];if(!t)throw new Error('LoLearn.ex: no type "'+type+'" is registered');return t.make(ctx,target);}
function check(ex,answer){var t=ex&&TYPES[ex.type];if(!t)throw new Error('LoLearn.ex: no type "'+(ex&&ex.type)+'" is registered');return t.check(ex,answer);}
function scored(ex){var t=ex&&TYPES[ex.type];return!!(t&&t.scored);}
var ui=(function(){var INK=0,DARK=1,MID=2,PAPER=3;var RGB=[[0x1f,0x2a,0x14],[0x4a,0x5a,0x32],[0x7d,0x8a,0x58],[0xa3,0xad,0x7e]];var MIN_W=160,MIN_H=176;var CACHE={};function glyph(font,ch){if(CACHE[ch])return CACHE[ch];var g;if(font&&font.glyphs&&font.glyphs[ch]){var parts=font.glyphs[ch].split(":"),w=parseInt(parts[0],10),h=font.cell||13;var raw=atob(parts[1]),bits=[];for(var b=0;b<w*h;b++)bits.push((raw.charCodeAt(b>>3)>>(7-(b&7)))&1);g={w:w,h:h,bits:bits};}else g={w:6,h:13,bits:null};CACHE[ch]=g;return g;}
var CLOSE="，。！？、；：,.;:!?%)]}）】」』”’…";function isCJK(ch){return ch.charCodeAt(0)>=0x2e80;}
function isSpace(ch){return ch===" "||ch==="\u3000"||ch==="\t"||ch==="\r";}
function isClose(ch){return CLOSE.indexOf(ch)>=0;}
function piecesOf(para){var chars=Array.from(String(para)),out=[],word="";function flush(){if(word){out.push({t:word});word="";}}
for(var i=0;i<chars.length;i++){var ch=chars[i];if(isSpace(ch)){flush();out.push({sp:true});}
else if(isCJK(ch)){flush();out.push({t:ch});}
else word+=ch;}
flush();return out;}
function create(canvas,opts){var o=opts||{};var font=o.font||(typeof LoTitle!=="undefined"&&LoTitle.fontData?LoTitle.fontData():null);var FF=o.fineFonts||{},FINE={latin:typeof FF.latin==="string"&&FF.latin?FF.latin:'"Helvetica Neue","Arial",sans-serif',kana:typeof FF.kana==="string"&&FF.kana?FF.kana:'"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif',han:typeof FF.han==="string"&&FF.han?FF.han:'"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Microsoft YaHei",sans-serif'
};if(typeof document!=="undefined"&&document.head&&document.createElement&&!document.getElementById("lo-learn-css")){var css=document.createElement("style");css.id="lo-learn-css";css.textContent="html,body,canvas{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}";document.head.appendChild(css);}
var ctx=canvas.getContext("2d");var S={W:0,H:0,u:1,devW:0,devH:0,cssW:0,cssH:0,buf:null,img:null,px:null,fine:[]};var MASKS={},scratch=null,scratchCtx=null;var COLORS=RGB.map(function(c){return(255<<24)|(c[2]<<16)|(c[1]<<8)|c[0];});function fit(){var box=(canvas.parentNode||canvas).getBoundingClientRect();var dpr=(typeof window!=="undefined"&&window.devicePixelRatio)||1;var devW=Math.max(1,Math.round(box.width*dpr)),devH=Math.max(1,Math.round(box.height*dpr));if(devW===S.devW&&devH===S.devH)return false;var u=Math.max(1,Math.floor(Math.min(devW/MIN_W,devH/MIN_H)));S.u=u;S.devW=devW;S.devH=devH;S.cssW=box.width;S.cssH=box.height;S.W=Math.floor(devW/u);S.H=Math.floor(devH/u);canvas.width=devW;canvas.height=devH;canvas.style.width=box.width+"px";canvas.style.height=box.height+"px";S.buf=new Uint8Array(S.W*S.H);S.img=ctx.createImageData(devW,devH);S.px=new Uint32Array(S.img.data.buffer);return true;}
function present(){if(!S.img)return;var W=S.W,u=S.u,row=new Uint32Array(S.devW),y,x,ly;for(ly=0;ly<S.H;ly++){for(x=0;x<S.devW;x++)row[x]=COLORS[S.buf[ly*W+Math.min(W-1,Math.floor(x/u))]];var y0=ly*u,y1=ly===S.H-1?S.devH:y0+u;for(y=y0;y<y1;y++)S.px.set(row,y*S.devW);}
S.fine.forEach(fineOut);ctx.putImageData(S.img,0,0);}
var KANA_RE=/[\u3040-\u30ff]/,HAN_RE=/[\u3400-\u9fff\uff00-\uffef]/;function fineFont(str,px){var fam=KANA_RE.test(str)?FINE.kana:HAN_RE.test(str)?FINE.han:FINE.latin;return"600 "+px+"px "+fam;}
function mask(str,w,h,slack){var key=str+"|"+w+"|"+h+"|"+slack;if(MASKS[key])return MASKS[key];if(!scratch){scratch=document.createElement("canvas");scratch.width=8;scratch.height=8;}
var cw=w+2*slack;if(scratch.width<cw||scratch.height<h){scratch.width=Math.max(scratch.width,cw);scratch.height=Math.max(scratch.height,h);scratchCtx=null;}
var c=scratchCtx||(scratchCtx=scratch.getContext("2d",{willReadFrequently:true}));c.clearRect(0,0,cw,h);var kana=KANA_RE.test(str)||HAN_RE.test(str),px=Math.round(h*(kana?0.86:0.92));c.font=fineFont(str,px);var tw=c.measureText(str).width;if(tw>cw){px=Math.max(1,Math.floor(px*cw/tw));c.font=fineFont(str,px);}
c.textAlign="center";c.textBaseline="middle";c.fillStyle="#1f2a14";var yc=h/2+(kana?0:h*0.04),mt=c.measureText(str);var asc=mt.actualBoundingBoxAscent||0,desc=mt.actualBoundingBoxDescent||0;if(yc+desc>h-1)yc=h-1-desc;if(yc-asc<0&&asc+desc>0){px=Math.max(1,Math.floor(px*(h-1)/(asc+desc+1)));c.font=fineFont(str,px);mt=c.measureText(str);asc=mt.actualBoundingBoxAscent||0;desc=mt.actualBoundingBoxDescent||0;yc=Math.round((h-1-desc+asc)/2);}
c.fillText(str,cw/2,yc);var d=c.getImageData(0,0,cw,h).data,bits=new Uint8Array(cw*h);for(var i=0;i<cw*h;i++)bits[i]=d[i*4+3]>=128?1:0;MASKS[key]={w:cw,h:h,bits:bits,ox:slack};return MASKS[key];}
function fineOut(f){var u=S.u,x0=Math.round(f.x*u),y0=Math.round(f.y*u),slack=Math.round(f.k*u);var m=mask(f.str,Math.max(1,Math.round(f.w*u)),Math.max(1,Math.round(f.h*u)),slack);var col=COLORS[f.t],cuts=(f.cuts||[]).map(function(r){return{x0:Math.round(r.x*u),y0:Math.round(r.y*u),x1:Math.round((r.x+r.w)*u),y1:Math.round((r.y+r.h)*u)};});x0-=m.ox;for(var j=0;j<m.h;j++){var yy=y0+j;if(yy<0||yy>=S.devH)continue;for(var i=0;i<m.w;i++){var xx=x0+i;if(!m.bits[j*m.w+i]||xx<0||xx>=S.devW)continue;var hidden=false;for(var q=0;q<cuts.length;q++){var c=cuts[q];if(xx>=c.x0&&xx<c.x1&&yy>=c.y0&&yy<c.y1){hidden=true;break;}}
if(!hidden)S.px[yy*S.devW+xx]=col;}
}
}
function cover(x,y,w,h){S.fine.forEach(function(f){if(f.x-f.k<x+w&&f.x+f.w+f.k>x&&f.y<y+h&&f.y+f.h>y)(f.cuts||(f.cuts=[])).push({x:x,y:y,w:w,h:h});});}
function flatten(x,y,w,h){var keep=[];S.fine.forEach(function(f){if(f.x<x+w&&f.x+f.w>x&&f.y<y+h&&f.y+f.h>y)f.dots.forEach(function(d){stamp(d.g,d.bx,d.by,f.k,f.t);});else keep.push(f);});S.fine=keep;}
function stamp(g,x,y,k,t){if(g.bits)for(var r=0;r<g.h;r++)for(var q=0;q<g.w;q++)if(g.bits[r*g.w+q])rect(x+q*k,y+r*k,k,k,t);}
function point(e){var r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*(S.devW/r.width)/S.u,y:(e.clientY-r.top)*(S.devH/r.height)/S.u};}
function clear(t){S.buf.fill(t===undefined?PAPER:t);S.fine=[];}
function rect(x,y,w,h,t){var x0=Math.max(0,Math.floor(x)),y0=Math.max(0,Math.floor(y));var x1=Math.min(S.W,Math.floor(x+w)),y1=Math.min(S.H,Math.floor(y+h));for(var j=y0;j<y1;j++)S.buf.fill(t,j*S.W+x0,j*S.W+Math.max(x0,x1));}
function frame(x,y,w,h,t,th){var k=th||1;rect(x,y,w,k,t);rect(x,y+h-k,w,k,t);rect(x,y,k,h,t);rect(x+w-k,y,k,h,t);}
function dither(x,y,w,h,t){x=Math.floor(x);y=Math.floor(y);for(var j=Math.max(0,y);j<Math.min(S.H,y+h);j++)
for(var i=Math.max(0,x);i<Math.min(S.W,x+w);i++)if(((i+j)&1)===0)S.buf[j*S.W+i]=t;}
function dot(x,y,t){x=Math.floor(x);y=Math.floor(y);if(x>=0&&y>=0&&x<S.W&&y<S.H)S.buf[y*S.W+x]=t;}
function measure(str,s){var k=s||1,w=0,chars=Array.from(String(str));chars.forEach(function(ch){w+=(glyph(font,ch).w+1)*k;});return chars.length?w-k:0;}
function text(str,x,y,t,s,opts){var k=s||1,x0=Math.round(x),cx=x0,o=opts||{},dots=[];var fine=typeof document!=="undefined"&&!!document.createElement&&(k>=2||o.fine)&&String(str).trim()!=="";Array.from(String(str)).forEach(function(ch){var g=glyph(font,ch);if(fine)dots.push({g:g,bx:cx,by:y});else stamp(g,cx,y,k,t);cx+=(g.w+1)*k;});if(fine)S.fine.push({str:String(str),x:Math.floor(x0),y:Math.floor(y),w:Math.max(1,cx-k-x0),h:13*k,t:t,k:k,dots:dots});return cx;}
function center(str,x,w,y,t,s,opts){text(str,x+Math.floor((w-measure(str,s))/2),y,t,s,opts);}
function scaleFor(str,w,max){for(var k=max;k>1;k--)if(measure(str,k)<=w)return k;return 1;}
function clip(str,w,s){if(measure(str,s)<=w)return str;var chars=Array.from(String(str));while(chars.length&&measure(chars.join("")+"…",s)>w)chars.pop();return chars.join("")+"…";}
function layout(items,width,k){var space=Math.max(0,measure(" ",k))+2*k,lines=[],line=[],pending=false,i;function join(sp){return sp?space:k;}
function lw(){var n=0;for(var j=0;j<line.length;j++)n+=line[j].w+(j?join(line[j].sp):0);return n;}
function flush(){if(line.length)lines.push(line);line=[];pending=false;}
for(i=0;i<items.length;i++){var it=items[i];if(it.sp){if(line.length)pending=true;continue;}
var tw=it.gap!==undefined?it.w:measure(it.t,k),sp=pending&&line.length>0;pending=false;if(lw()+(line.length?join(sp):0)+tw<=width){line.push({t:it.t,gap:it.gap,w:tw,sp:sp});continue;}
if(it.gap===undefined&&isClose(it.t)&&line.length>1){var last=line.pop();flush();line=[{t:last.t,gap:last.gap,w:last.w,sp:false},{t:it.t,gap:it.gap,w:tw,sp:false}];continue;}
if(it.gap===undefined&&isClose(it.t)&&line.length===1&&line[0].gap===undefined&&!sp){var ch=Array.from(line[0].t);if(ch.length>1){var tail=ch.pop(),head=ch.join("");line=[{t:head,gap:undefined,w:measure(head,k),sp:false}];flush();line=[{t:tail,gap:undefined,w:measure(tail,k),sp:false},{t:it.t,gap:it.gap,w:tw,sp:false}];continue;}
}
flush();if(tw<=width||it.gap!==undefined){line=[{t:it.t,gap:it.gap,w:tw,sp:false}];continue;}
var chars=Array.from(it.t),piece="",pw=0;for(var c=0;c<chars.length;c++){var cw=measure(chars[c],k);if(piece&&pw+k+cw>width){lines.push([{t:piece,gap:undefined,w:pw,sp:false}]);piece="";pw=0;}
pw+=(piece?k:0)+cw;piece+=chars[c];}
if(piece)line=[{t:piece,gap:undefined,w:pw,sp:false}];}
flush();return lines;}
function lineText(line){return line.map(function(x,j){return(j&&x.sp?" ":"")+x.t;}).join("");}
function wrap(str,w,s){var k=s||1,width=Math.max(1,Math.floor(isFinite(w)?w:0));var text=String(str===undefined||str===null?"":str),out=[];if(!text)return out;var paras=text.split("\n");for(var p=0;p<paras.length;p++){if(!paras[p]){if(paras.length>1)out.push("");continue;}
var lines=layout(piecesOf(paras[p]),width,k);for(var i=0;i<lines.length;i++)out.push(lineText(lines[i]));}
return out;}
function corners(r,t){var x0=r.x-3,y0=r.y-3,x1=r.x+r.w+2,y1=r.y+r.h+2,n=4,c=t===undefined?INK:t;rect(x0,y0,n,1,c);rect(x0,y0,1,n,c);rect(x1-n+1,y0,n,1,c);rect(x1,y0,1,n,c);rect(x0,y1,n,1,c);rect(x0,y1-n+1,1,n,c);rect(x1-n+1,y1,n,1,c);rect(x1,y1-n+1,1,n,c);}
function button(r,label,st){var s=st||{},k=s.scale||1;if(s.off){frame(r.x,r.y,r.w,r.h-2,MID);dither(r.x+1,r.y+1,r.w-2,r.h-4,MID);if(label)center(label,r.x,r.w,r.y+Math.floor((r.h-2-13*k)/2),MID,k);if(s.focus)corners(r,DARK);return;}
var sunk=s.down?2:0,inkFace=s.primary;var fy=r.y+sunk,fh=r.h-2;rect(r.x,fy,r.w,fh+(sunk?0:2),INK);if(!inkFace)rect(r.x+1,fy+1,r.w-2,fh-2,s.wrong||s.right?MID:PAPER);var pad=fh-13*k,ty=fy+Math.floor(pad/2)+(pad>=5?1:0);if(label)center(label,r.x,r.w,ty,inkFace?PAPER:INK,k);if(s.right&&fh>=16){icon("check",r.x+r.w-15,fy+4,INK);cover(r.x+r.w-15,fy+4,10,8);}
if(s.wrong){rect(r.x+3,fy+Math.floor(fh/2),r.w-6,1,INK);cover(r.x+3,fy+Math.floor(fh/2),r.w-6,1);}
if(s.focus)corners(r);}
function choice(r,str,st){var s=st||{},lines=s.lines;if(!lines)lines=wrap(str,r.w-10,1);if(!lines.length)lines=[""];if(lines.length>2)lines=lines.slice(0,2);if(lines.length===1){var one={};for(var k in s)if(has(s,k)&&k!=="lines")one[k]=s[k];return button(r,lines[0],one);}
var face={};for(var j in s)if(has(s,j)&&j!=="lines")face[j]=s[j];button(r,"",face);var lh=13,y=r.y+1+Math.max(0,Math.floor((r.h-5-lh*lines.length)/2));var fg=s.primary?PAPER:s.off?MID:INK;for(var i=0;i<lines.length;i++)center(clip(lines[i],r.w-10,1),r.x,r.w,y+i*lh,fg,1);return lines;}
function pips(r,total,done){var n=Math.max(1,total),gap=1,w=Math.floor((r.w-gap*(n-1))/n);if(w<3){frame(r.x,r.y,r.w,r.h,INK);rect(r.x+1,r.y+1,Math.round((r.w-2)*Math.min(done,n)/n),r.h-2,INK);return;}
var x=r.x+Math.floor((r.w-(w*n+gap*(n-1)))/2);for(var i=0;i<n;i++){if(i<done)rect(x,r.y,w,r.h,INK);else frame(x,r.y,w,r.h,DARK);x+=w+gap;}
}
function card(r,t){rect(r.x,r.y,r.w,r.h,t===undefined?PAPER:t);frame(r.x,r.y,r.w,r.h,INK,2);}
function icon(name,x,y,t){var c=t===undefined?INK:t,i;if(name==="x")for(i=0;i<9;i++){dot(x+i,y+i,c);dot(x+i+1,y+i,c);dot(x+8-i,y+i,c);dot(x+9-i,y+i,c);}
if(name==="speaker"){rect(x,y+3,3,5,c);rect(x+3,y+2,1,7,c);rect(x+4,y+1,1,9,c);rect(x+5,y,1,11,c);rect(x+8,y+3,1,5,c);rect(x+10,y+1,1,9,c);}
if(name==="back")for(i=0;i<6;i++){rect(x+6-i,y+i,2,1,c);rect(x+1+i,y+5+i,2,1,c);}
if(name==="check")for(i=0;i<4;i++){rect(x+i,y+3+i,2,2,c);rect(x+3+i*2,y+6-i*2,2,2,c);rect(x+4+i*2,y+5-i*2,2,2,c);}
}
function flow(labels,area,tileW,tileH,gap){var out=[],perRow=Math.max(1,Math.floor((area.w+gap)/(tileW+gap)));var rows=Math.ceil(labels.length/perRow);for(var r=0;r<rows;r++){var n=Math.min(perRow,labels.length-r*perRow),x=area.x+Math.floor((area.w-(n*tileW+(n-1)*gap))/2);for(var i=0;i<n;i++)out.push({x:x+i*(tileW+gap),y:area.y+r*(tileH+gap),w:tileW,h:tileH});}
return out;}
function stat(r,label,value){rect(r.x,r.y,r.w,r.h,INK);center(clip(label,r.w-4,1),r.x,r.w,r.y+2,PAPER,1);rect(r.x+2,r.y+17,r.w-4,r.h-19,PAPER);var k=measure(value,2)<=r.w-6&&r.h>=47?2:1;center(value,r.x,r.w,r.y+17+Math.floor((r.h-19-13*k)/2)+1,INK,k);}
function weekRow(x,y,flags,labels,size){var w=size||14;flags.forEach(function(on,i){var bx=x+i*(w+2);if(on){rect(bx,y,w,w+2,INK);center(labels[i],bx,w,y+2,PAPER,1);}
else{frame(bx,y,w,w+2,MID);center(labels[i],bx,w,y+2,MID,1);}
});return 7*(w+2)-2;}
function feedback(ok,title,line,keyLabel,focus){var col=column(),lead=(ok?16:0)+measure(title,1)+6;var rows=!line?[]:measure(line,1)<=col.w-lead?null:wrap(line,col.w,1);if(rows&&rows.length>2)rows=[rows[0],clip(rows.slice(1).join(" "),col.w,1)];var gap=bottomGap(),h=52+gap+(rows?13*rows.length:0),y=S.H-h;cover(0,y,S.W,h);rect(0,y,S.W,h,PAPER);rect(0,y,S.W,2,INK);if(!ok)dither(0,y+2,S.W,2,INK);var tx=col.x;if(ok){icon("check",tx,y+8,INK);tx+=16;}
tx=text(title,tx,y+6,INK,1);if(line&&!rows)text(line,tx+6,y+6,DARK,1);if(rows)rows.forEach(function(r,i){text(r,col.x,y+19+i*13,DARK,1);});var key={x:col.x,y:S.H-gap-22,w:col.w,h:22};button(key,keyLabel,{primary:true,focus:focus});return key;}
function bottomGap(){return S.H>=240?18:4;}
function column(){var w=Math.min(S.W-6,220);return{x:Math.floor((S.W-w)/2),w:w};}
function dialog(lines,keys,focus){flatten(0,0,S.W,S.H);dither(0,0,S.W,S.H,MID);var col=column(),w=Math.min(col.w,150),h=22+lines.length*15+24,x=Math.floor((S.W-w)/2),y=Math.floor((S.H-h)/2);card({x:x,y:y,w:w,h:h});lines.forEach(function(l,i){center(clip(l,w-8,1),x,w,y+8+i*15,INK,1);});var kw=Math.floor((w-12-4*(keys.length-1))/keys.length),out=[];keys.forEach(function(kk,i){var r={x:x+6+i*(kw+4),y:y+h-28,w:kw,h:22};button(r,kk.label,{primary:kk.primary,focus:focus===i});out.push(r);});return out;}
function image(x,y,img,crop){var cx=Math.floor(x),cy=Math.floor(y);if(!img||!isInt(img.w)||!isInt(img.h)||!img.px||img.w<1||img.h<1)return{x:cx,y:cy,w:0,h:0};var top=crop&&isFinite(crop.y)?Math.max(0,Math.floor(crop.y)):0;var rows=crop&&isFinite(crop.h)?Math.floor(crop.h):img.h;rows=Math.max(0,Math.min(rows,img.h-top));var i,j,dx,dy,t;for(j=0;j<rows;j++){dy=cy+j;if(dy<0||dy>=S.H)continue;for(i=0;i<img.w;i++){dx=cx+i;if(dx<0||dx>=S.W)continue;t=img.px[(top+j)*img.w+i];if(t===0||t===1||t===2||t===3)S.buf[dy*S.W+dx]=t;}
}
return{x:Math.max(0,cx),y:Math.max(0,cy),w:Math.min(img.w,S.W-Math.max(0,cx)),h:Math.min(rows,S.H-Math.max(0,cy))};}
function bubble(r,name,lines,opts){var o=opts||{},box={x:Math.round(r.x),y:Math.round(r.y),w:Math.max(12,Math.floor(r.w)),h:Math.max(17,Math.floor(r.h))};var strip=name?15:0;card(box);if(strip){rect(box.x+2,box.y+2,box.w-4,strip-2,INK);text(clip(String(name),box.w-14,1),box.x+6,box.y+3,PAPER,1);}
if(o.icon)icon("speaker",box.x+box.w-17,box.y+(strip?2:4),strip?PAPER:DARK);var body={x:box.x+6,y:box.y+strip+4,w:box.w-12,h:box.h-strip-8};var list=Array.isArray(lines)?lines:wrap(lines,body.w,1),i;for(i=0;i<list.length&&body.y+i*13+13<=box.y+box.h-2;i++)text(list[i],body.x,body.y+i*13,INK,1);return body;}
return{INK:INK,DARK:DARK,MID:MID,PAPER:PAPER,get W(){return S.W;},get H(){return S.H;},get u(){return S.u;},get devW(){return S.devW;},get cssW(){return S.cssW;},fit:fit,present:present,point:point,clear:clear,rect:rect,frame:frame,dither:dither,dot:dot,measure:measure,text:text,center:center,scaleFor:scaleFor,clip:clip,wrap:wrap,corners:corners,pieces:piecesOf,layout:layout,button:button,choice:choice,pips:pips,card:card,icon:icon,flow:flow,stat:stat,week:weekRow,feedback:feedback,column:column,dialog:dialog,image:image,bubble:bubble,bottomGap:bottomGap,flatten:flatten,cover:cover
};}
function nav(targets,cur,dir){var from=targets[cur];if(!from)return targets.length?0:-1;var fx=from.r.x+from.r.w/2,fy=from.r.y+from.r.h/2,best=cur,score=Infinity;targets.forEach(function(t,i){if(i===cur||t.skip)return;var dx=t.r.x+t.r.w/2-fx,dy=t.r.y+t.r.h/2-fy;var main=dir==="left"?-dx:dir==="right"?dx:dir==="up"?-dy:dy;var side=dir==="left"||dir==="right"?Math.abs(dy):Math.abs(dx);if(main<=0.5)return;var sc=main+side*2;if(sc<score){score=sc;best=i;}
});return best;}
function hit(targets,p){var anywhere=-1;for(var i=targets.length-1;i>=0;i--){var t=targets[i],r=t.r;if(!(p.x>=r.x-2&&p.x<r.x+r.w+2&&p.y>=r.y-2&&p.y<r.y+r.h+2))continue;if(t.id==="anywhere"){if(anywhere<0)anywhere=i;continue;}
return i;}
return anywhere;}
function guard(ms,clock){var wait=isFinite(ms)&&ms>=0?ms:400;var now=typeof clock==="function"?clock:function(){return Date.now();};var t0=now();return function(){return now()-t0>=wait;};}
var FLING={KEEP:0.997,MIN:0.02,START:0.08,WINDOW:100,SHORT:24,MAX:3};function fling(){var track=[],v=0;function add(y,t){track.push({y:y,t:t});if(track.length>12)track.shift();}
return{down:function(y,t){track=[];v=0;add(y,t);},move:function(y,t){add(y,t);},up:function(y,t){add(y,t);var last=track[track.length-1],first=last,i;for(i=track.length-1;i>=0&&last.t-track[i].t<=FLING.WINDOW;i--)first=track[i];var dt=last.t-first.t,fv=dt>=FLING.SHORT?(last.y-first.y)/dt:0;v=-Math.max(-FLING.MAX,Math.min(FLING.MAX,fv));if(Math.abs(v)<FLING.START)v=0;return v;},step:function(dt,pos,max){var d=Math.max(1,Math.min(64,dt||16)),p=pos+v*d;v*=Math.pow(FLING.KEEP,d);if(p<=0||p>=max){p=Math.max(0,Math.min(max,p));v=0;}
if(Math.abs(v)<FLING.MIN)v=0;return p;},moving:function(){return v!==0;},speed:function(){return v;},stop:function(){v=0;}
};}
return{INK:INK,DARK:DARK,MID:MID,PAPER:PAPER,MIN_W:MIN_W,MIN_H:MIN_H,create:create,nav:nav,hit:hit,guard:guard,fling:fling,FLING:FLING};})();var views=(function(){var BAR=52;function words(T){return T||{};}
function topBar(s,m,out){var col=s.column(),q={x:col.x,y:2,w:22,h:22};s.icon("x",q.x+6,q.y+6,s.DARK);out.push({id:"quit",r:q});s.pips({x:col.x+28,y:10,w:col.w-28,h:6},m.total,m.done);}
function body(s,keyRow){var col=s.column(),top=28,gap=s.bottomGap(),bottom=s.H-(keyRow?26+gap:4);if(s.H>=250)bottom=Math.min(bottom,s.H-BAR-gap-4);return{x:col.x,y:top,w:col.w,h:bottom-top};}
function ask(s,a,line){if(line)s.text(s.clip(line,a.w,1),a.x,a.y,s.DARK,1);return 17;}
function bigCard(s,r,big,small,hear){s.card(r);var tuck=small&&big&&Math.floor((r.h-26)/13)<2&&Math.floor((r.h-8)/13)>=2;var smallH=small&&!tuck?18:0,k=Math.max(1,Math.min(s.scaleFor(big,r.w-12-(tuck?2*s.measure(small,1):0),7),Math.floor((r.h-8-smallH)/13)));var bh=big?13*k:0,y=r.y+Math.floor((r.h-bh-smallH)/2);if(big)s.center(big,r.x,r.w,y,s.INK,k);if(small&&tuck)s.text(small,r.x+r.w-5-s.measure(small,1),r.y+r.h-16,s.DARK,1);else if(small)s.center(small,r.x,r.w,y+bh+4,s.DARK,1);if(hear)s.icon("speaker",r.x+r.w-17,r.y+5,s.DARK);}
function finish(s,m,T,out){if(m.phase==="fb"&&m.fb){var key=s.feedback(m.fb.ok,m.fb.title||"",m.fb.line||"",T.next||"",m.keys&&m.focus==="next");out.length=0;out.push({id:"next",r:key},{id:"anywhere",r:{x:0,y:0,w:s.W,h:s.H},skip:true});}
if(m.dialog){var keys=s.dialog([T.quitQ||"",T.quitSub||""],[{label:T.stay||"",primary:true},{label:T.quit||""}],m.keys?(m.focus==="dlg1"?1:0):-1);out.length=0;out.push({id:"dlg0",r:keys[0]},{id:"dlg1",r:keys[1]});}
return out;}
function focusOn(m,id){return!!m.keys&&m.focus===id;}
function noAudioKey(s,card,T){var w=Math.min(card.w-8,s.measure(T.noAudio,1)+12);var r={x:card.x+Math.floor((card.w-w)/2),y:card.y+card.h-22,w:w,h:20};var wy=card.y+Math.floor((card.h-13)/2)-7;if(wy+13>r.y)wy=r.y-13;s.center(T.hearWord||"",card.x,card.w,wy,s.INK,1);s.center(s.clip(T.noAudio,w-8,1),r.x,r.w,r.y+3,s.DARK,1);s.rect(r.x+6,r.y+15,w-12,1,s.DARK);return r;}
function rowsOf(s,labels,areaW,gap,pad){var rows=[],row=[],w=0,i,tw;for(i=0;i<labels.length;i++){tw=Math.min(areaW,s.measure(String(labels[i]),1)+(pad===undefined?10:pad));if(row.length&&w+gap+tw>areaW){rows.push({items:row,w:w});row=[];w=0;}
row.push({i:i,w:tw});w+=(row.length>1?gap:0)+tw;}
if(row.length)rows.push({items:row,w:w});return rows;}
function tilesOf(s,labels,area,gap,h,pad){var rows=rowsOf(s,labels,area.w,gap,pad),out=[];rows.forEach(function(row,ry){var x=area.x+Math.floor((area.w-row.w)/2),y=area.y+ry*(h+gap);row.items.forEach(function(it){out[it.i]={x:x,y:y,w:it.w,h:h};x+=it.w+gap;});});return{rects:out,rows:rows.length};}
var KEY2=32;function keysHeight(s,choices,w,baseH){var total=4*Math.max(0,choices.length-1);choices.forEach(function(c){var l=s.wrap(c.text||"",w-10,1);total+=l.length>1?KEY2:(baseH||22);});return total;}
function columnKeys(s,choices,area,gap,baseH){var n=choices.length,per=[],need=[],i,total=gap*Math.max(0,n-1);for(i=0;i<n;i++){per.push(s.wrap(choices[i].text||"",area.w-10,1));need.push(per[i].length>1?KEY2:(baseH||22));total+=need[i];}
if(total>area.h&&n){var each=Math.max(1,Math.floor((area.h-gap*(n-1))/n));for(i=0;i<n;i++)need[i]=Math.min(each,need[i]);total=gap*(n-1);for(i=0;i<n;i++)total+=need[i];}
var y=area.y+Math.max(0,area.h-total),rects=[],lines=[];for(i=0;i<n;i++){rects.push({x:area.x,y:y,w:area.w,h:need[i]});lines.push(need[i]>=KEY2?per[i].slice(0,2):[s.clip(choices[i].text||"",area.w-10,1)]);y+=need[i]+gap;}
return{rects:rects,lines:lines,h:total};}
function intro(s,m,T){T=words(T);var out=[],ex=m.ex||{};s.clear();topBar(s,m,out);var a=body(s,true);a.y+=ask(s,a,T.newWord);a.h-=17;var r={x:a.x,y:a.y,w:a.w,h:a.h-4};bigCard(s,r,ex.big,ex.small,m.voice);out.push({id:"hear",r:r});var key={x:a.x,y:s.H-s.bottomGap()-22,w:a.w,h:22};s.button(key,T.next,{primary:true,focus:focusOn(m,"next")});out.push({id:"next",r:key});out.push({id:"anywhere",r:{x:0,y:0,w:s.W,h:s.H},skip:true});if(focusOn(m,"hear"))s.corners(r);return finish(s,m,T,out);}
function promptCard(s,r,text,fallback,hear){var body=String(text||fallback||"");var lines=s.wrap(body,r.w-14,1);if(lines.length<=1&&s.measure(body,1)<=r.w-14&&r.h>=30){bigCard(s,r,body,"",hear);return;}
s.card(r);var lh=13,rows=Math.max(1,Math.min(3,lines.length,Math.floor((r.h-4)/lh)));var y=r.y+Math.max(2,Math.floor((r.h-rows*lh)/2)),shown=lines.slice(0,rows);if(!shown.length)shown=[""];if(lines.length>shown.length)shown[shown.length-1]+="…";shown.forEach(function(l,i){s.center(s.clip(l,r.w-14,1),r.x,r.w,y+i*lh,s.INK,1);});if(hear)s.icon("speaker",r.x+r.w-17,r.y+5,s.DARK);}
function pick(s,m,T){T=words(T);var out=[],ex=m.ex||{},opts=ex.options||[],i,n=opts.length;s.clear();topBar(s,m,out);var a=body(s,false),gap=5;var half=Math.max(40,Math.floor((a.w-gap)/2));var long=opts.some(function(o){return s.measure(o.text||"",1)>half-10;});var rows=Math.max(1,Math.ceil(n/2));var askH=T[ex.ask]?17:0;if(Math.floor((a.h-askH-8-30-(rows-1)*gap)/rows)<22)long=true;var card={x:a.x,y:a.y,w:a.w,h:0},hear=!!ex.autoSay&&m.voice;if(long){var lines=opts.map(function(o){return s.wrap(o.text||"",a.w-10,1).slice(0,2);});var want=lines.map(function(l){return l.length>1?KEY2:22;});var keysH=gap*Math.max(0,n-1);want.forEach(function(h0){keysH+=h0;});var askY=askH&&a.h>=26+keysH+17+8?17:0;var cardH=Math.min(s.H>=280?84:64,Math.max(26,a.h-askY-keysH-8));var room=a.h-askY-cardH-keysH-8,h=0;if(room<0){h=Math.floor((a.h-askY-cardH-8-gap*(n-1))/Math.max(1,n));h=Math.max(1,Math.min(h,22));}
card={x:a.x,y:a.y+askY,w:a.w,h:cardH};if(askY)ask(s,a,T[ex.ask]);var noEar=!ex.big&&ex.autoSay&&m.voice&&m.phase!=="fb"&&card.h>=40&&T.noAudio;promptCard(s,card,ex.big,noEar?"":T.hearWord,hear);if(ex.autoSay)out.push({id:"hear",r:card});if(noEar)out.push({id:"noaudio",r:noAudioKey(s,card,T)});var y=a.y+a.h,rects=[];if(h){y-=h*n+gap*(n-1);for(i=0;i<n;i++)rects.push({x:a.x,y:y+i*(h+gap),w:a.w,h:h});}else{y-=keysH;for(i=0;i<n;i++){rects.push({x:a.x,y:y,w:a.w,h:want[i]});y+=want[i]+gap;}
}
for(i=0;i<n;i++){var st={focus:focusOn(m,"opt"+i),lines:h&&h<KEY2?[s.clip(opts[i].text||"",a.w-10,1)]:lines[i]};if(m.phase==="fb"){if(i===ex.answer)st.right=true;else if(i===m.sel)st.wrong=true;}
s.choice(rects[i],opts[i].text,st);out.push({id:"opt"+i,r:rects[i]});}
if(focusOn(m,"hear"))s.corners(card);return finish(s,m,T,out);}
var bh=Math.min(s.H>=240?44:36,Math.max(22,Math.floor((a.h-askH-8-30-(rows-1)*gap)/rows)));var gridH=rows*bh+(rows-1)*gap;a.y+=ask(s,a,T[ex.ask]||"");a.h-=17;var r={x:a.x,y:a.y,w:a.w,h:Math.max(30,a.h-gridH-8)};var noEar=!ex.big&&ex.autoSay&&m.voice&&m.phase!=="fb"&&r.h>=40&&T.noAudio;promptCard(s,r,ex.big,noEar?"":T.hearWord,hear);if(ex.autoSay)out.push({id:"hear",r:r});if(noEar)out.push({id:"noaudio",r:noAudioKey(s,r,T)});var gy=a.y+a.h-gridH;opts.forEach(function(o,j){var b={x:a.x+(j%2)*(half+gap),y:gy+Math.floor(j/2)*(bh+gap),w:half,h:bh};var st={scale:bh>=36&&s.measure(o.text||"",2)<=half-8?2:1,focus:focusOn(m,"opt"+j)};if(m.phase==="fb"){if(j===ex.answer)st.right=true;else if(j===m.sel)st.wrong=true;}
s.choice(b,o.text,st);out.push({id:"opt"+j,r:b});});if(focusOn(m,"hear"))s.corners(r);return finish(s,m,T,out);}
function match(s,m,T){T=words(T);var ex=m.ex||{},left=ex.left||[],right=ex.right||[];var out=[],n=Math.max(left.length,right.length);s.clear();var a=body(s,false);a.y+=17;a.h-=17;var gap=6,bw=Math.floor((a.w-10)/2);var fit=function(g){return Math.min(44,Math.max(1,Math.floor((a.h-g*Math.max(0,n-1))/Math.max(1,n))));};var bh=fit(gap);if(bh<19){gap=3;bh=Math.max(19,fit(gap));}
var longest=function(list){var most=0;list.forEach(function(o){String((o&&o.text)||"").split(/\s+/).forEach(function(wd){most=Math.max(most,s.measure(wd,1));});});return most+10;};var widths=[bw,bw],room=a.w-6,needL=longest(left),needR=longest(right);if(needL>bw&&needL+needR<=room)widths=[needL,room-needL];else if(needR>bw&&needL+needR<=room)widths=[room-needR,needR];var linesOf=function(o,c){return s.wrap((o&&o.text)||"",widths[c]-8,1).slice(0,2);};var rows=[],y=0,i;for(i=0;i<n;i++){var two=linesOf(left[i],0).length>1||linesOf(right[i],1).length>1;rows.push({y:y,h:two?Math.max(bh,KEY2):bh});y+=rows[i].h+gap;}
var total=Math.max(0,y-gap),scrollMax=Math.max(0,total-a.h);var sc=Math.max(0,Math.min(scrollMax,Math.round(m.scroll||0)));var y0=a.y+(scrollMax?-sc:Math.max(0,Math.floor((a.h-total)/2)));["L","R"].forEach(function(side,c){var list=c?right:left;list.forEach(function(o,i){var bwc=widths[c],row=rows[i],b={x:a.x+(c?a.w-widths[1]:0),y:y0+row.y,w:bwc,h:row.h},id=side+i;if(b.y+b.h<=a.y||b.y>=a.y+a.h)return;var lines=linesOf(o,c);if(b.h<KEY2)lines=[s.clip(o.text||"",bwc-8,1)];var done=m.matched&&m.matched[id];var st={scale:b.h>=36&&lines.length===1&&s.measure(o.text||"",2)<=bwc-8?2:1,focus:focusOn(m,id),lines:lines};if(done)st.off=true;else if(m.wrong&&m.wrong[id])st.wrong=true;else if(m.selL===i&&!c||m.selR===i&&c)st.primary=true;s.choice(b,done?"":o.text,st);if(!done&&b.y>=a.y&&b.y+b.h<=a.y+a.h)out.push({id:id,r:b});});});if(scrollMax){s.cover(0,0,s.W,a.y);s.rect(0,0,s.W,a.y,s.PAPER);s.cover(0,a.y+a.h,s.W,s.H-a.y-a.h);s.rect(0,a.y+a.h,s.W,s.H-a.y-a.h,s.PAPER);if(sc>0)s.rect(a.x,a.y-2,a.w,1,s.MID);if(sc<scrollMax)s.rect(a.x,a.y+a.h+1,a.w,1,s.MID);}
topBar(s,m,out);ask(s,{x:a.x,y:a.y-17,w:a.w},T.askMatch);out.unshift(out.pop());var res=finish(s,m,T,out);res.scrollMax=scrollMax;res.rows=rows.map(function(r){return{y:r.y,h:r.h};});res.view=a.h;return res;}
function build(s,m,T){T=words(T);var out=[],ex=m.ex||{},placed=m.placed||[],col=s.column();var seq=(ex.seq||ex.chars||[]).map(String),tiles=(ex.tiles||[]).map(String);s.clear();topBar(s,m,out);var a=body(s,true),key={x:col.x,y:s.H-s.bottomGap()-22,w:col.w,h:22};var gap=3,k=s.H>=280?2:1,minH=13*k+4,th=13*k+(s.H>=220?12:8);var lineLabels=seq.length?seq:tiles;var placedLabels=placed.map(function(i){return tiles[i]===undefined?"":tiles[i];});var line,bank,th0=th;function fit(h){th=th0;line=tilesOf(s,lineLabels,{x:a.x,y:0,w:a.w},gap,th);bank=tilesOf(s,tiles,{x:a.x,y:0,w:a.w},gap,th);for(;;){if((line.rows+bank.rows)*(th+gap)+6<=h||th<=minH)break;th=Math.max(minH,th-2);line=tilesOf(s,lineLabels,{x:a.x,y:0,w:a.w},gap,th);bank=tilesOf(s,tiles,{x:a.x,y:0,w:a.w},gap,th);}
}
fit(a.h);var rowH=th+gap,need=(line.rows+bank.rows)*rowH+6;var meaning=ex.zh||"",small=ex.hint||"";var cardH=Math.max(0,Math.min(s.H>=280?84:64,a.h-need-6));if(cardH<22)cardH=0;var y=a.y;if(cardH){bigCard(s,{x:a.x,y:y,w:a.w,h:cardH},meaning||ex.big||"",meaning?small:"",false);y+=cardH+6;}else if(meaning||ex.big){var ph=16;fit(a.h-ph);rowH=th+gap;s.text(s.clip(meaning||ex.big,a.w,1),a.x,y+1,s.INK,1);y+=ph;}
var put=tilesOf(s,placedLabels,{x:a.x,y:0,w:a.w},gap,th);if(put.rows>line.rows)line={rows:put.rows,rects:put.rects};line.rects=put.rects;s.rect(a.x,y+line.rows*rowH,a.w,1,s.INK);placed.forEach(function(ti,i){var sr=line.rects[i];if(!sr)return;var r={x:sr.x,y:y+sr.y,w:sr.w,h:sr.h};var st={focus:focusOn(m,"slot"+i)};if(m.phase==="fb"&&!(m.fb&&m.fb.ok)&&String(tiles[ti]).toLowerCase()!==String(seq[i]===undefined?"":seq[i]).toLowerCase())st.wrong=true;s.choice(r,tiles[ti],st);if(m.phase!=="fb")out.push({id:"slot"+i,r:r});});var bankY=y+line.rows*rowH+6;tiles.forEach(function(label,j){var tr=bank.rects[j];if(!tr)return;var b={x:tr.x,y:bankY+tr.y,w:tr.w,h:tr.h};var used=placed.indexOf(j)>=0;s.button(b,used?"":label,{off:used,focus:focusOn(m,"tile"+j)});if(!used&&b.y+b.h<=a.y+a.h)out.push({id:"tile"+j,r:b});});var placedOK=placed.length>0;s.button(key,T.check,{primary:placedOK,off:!placedOK,focus:focusOn(m,"check")});if(placedOK)out.push({id:"check",r:key});return finish(s,m,T,out);}
function done(s,m,T){T=words(T);var out=[],e=m.end||{},col=s.column();s.clear();var y=Math.max(6,Math.floor((s.H-176)/3));s.center(e.title||"",col.x,col.w,y,s.INK,2);y+=30;if(e.sub){s.center(s.clip(e.sub,col.w,1),col.x,col.w,y,s.DARK,1);y+=20;}
var bw=Math.floor((col.w-8)/3),bh=s.H>=240?48:38;(e.stats||[]).forEach(function(st,i){s.stat({x:col.x+i*(bw+4),y:y,w:bw,h:bh},st[0],st[1]);});y+=bh+8;var cw=Math.min(14,Math.floor((col.w-12)/7)),ww=7*(cw+2)-2;s.week(col.x+Math.floor((col.w-ww)/2),y,e.week||[],e.weekLabels||[],cw);y+=cw+8;if(e.goal)s.center(s.clip(e.goal,col.w,1),col.x,col.w,y,s.INK,1);var key={x:col.x,y:s.H-s.bottomGap()-22,w:col.w,h:22};s.button(key,T.next,{primary:true,focus:focusOn(m,"next")});out.push({id:"next",r:key},{id:"anywhere",r:{x:0,y:0,w:s.W,h:s.H},skip:true});return out;}
function path(s,m,T){T=words(T);var out=[],p=m.path||{},col=s.column(),head=24,foot=24,cx=col.x+Math.floor(col.w/2);var nowY=0,y=head+6-(m.scroll||0),sway=[0,-26,0,26],stoneW=30,stoneH=26,step=34,i=0;s.clear();(p.units||[]).forEach(function(u){s.rect(col.x,y+4,col.w,1,s.MID);var nw=s.measure(u.name,1)+10;s.rect(cx-Math.floor(nw/2),y,nw,15,s.PAPER);s.center(u.name,col.x,col.w,y+1,s.DARK,1);y+=22;u.lessons.forEach(function(l){var x=cx+sway[i%4]-Math.floor(stoneW/2),r={x:x,y:y,w:stoneW,h:stoneH};var nx=cx+sway[(i+1)%4];for(var t=3;t<8;t++)s.dot(Math.round(cx+sway[i%4]+(nx-cx-sway[i%4])*t/10),y+stoneH+Math.round((step-stoneH)*t/10)-1,s.DARK);if(l.state==="lock"){s.frame(r.x,r.y,r.w,r.h-2,s.MID);s.dither(r.x+1,r.y+1,r.w-2,r.h-4,s.MID);s.center(l.label,r.x,r.w,r.y+6,s.MID,1);}
else if(l.state==="now"){nowY=y+(m.scroll||0)-head;s.button(r,l.label,{focus:true});var tag=T.start||"START",tw=s.measure(tag,1)+8,tx=sway[i%4]>0?r.x-tw-6:r.x+r.w+6;if(m.blink){s.rect(tx,r.y+4,tw,16,s.INK);s.text(tag,tx+4,r.y+6,s.PAPER,1);}
}else s.button(r,l.label,{primary:true,focus:focusOn(m,"n"+l.n)});if(r.y>=head&&r.y+r.h<=s.H-foot)out.push({id:"n"+l.n,r:r});y+=step;i++;});y+=6;});var height=y+(m.scroll||0)-head+foot;s.cover(0,0,s.W,head);s.cover(0,s.H-foot,s.W,foot);s.rect(0,0,s.W,head,s.INK);var back={x:col.x,y:1,w:26,h:22};s.icon("back",back.x+4,back.y+6,s.PAPER);var tabList=p.tabs||[],tw2=Math.max(8,Math.floor((col.w-30-2*Math.max(0,tabList.length-1))/Math.max(1,tabList.length))),tabs=[];tabList.forEach(function(t,k){var r={x:col.x+30+k*(tw2+2),y:2,w:tw2,h:head-2};if(r.x+r.w>s.W)return;if(t.on){s.rect(r.x,r.y,r.w,r.h,s.PAPER);s.center(s.clip(t.label,r.w-4,1),r.x,r.w,6,s.INK,1);}
else{s.frame(r.x,r.y+1,r.w,r.h-3,s.MID);if(focusOn(m,t.id))s.frame(r.x+1,r.y+2,r.w-2,r.h-5,s.PAPER);s.center(s.clip(t.label,r.w-4,1),r.x,r.w,6,s.PAPER,1);tabs.push({id:t.id,r:r,skip:true});}
if(t.dot)s.rect(r.x+r.w-5,r.y+3,3,3,t.on?s.INK:s.PAPER);});out.unshift.apply(out,[{id:"back",r:back,skip:true}].concat(tabs));s.rect(0,s.H-foot,s.W,foot,s.DARK);var review=p.review||{},rlabel=String(review.label||"");var rw=rlabel?s.measure(rlabel,1)+12:12,rr={x:col.x+col.w-rw,y:s.H-foot+2,w:rw,h:foot-3};if(review.n&&rlabel){s.rect(rr.x,rr.y,rr.w,rr.h,s.PAPER);s.center(rlabel,rr.x,rr.w,rr.y+4,s.INK,1);}
else if(rlabel)s.center(rlabel,rr.x,rr.w,rr.y+4,s.MID,1);if(review.n&&rlabel)out.push({id:"review",r:rr});s.text(s.clip(p.foot||"",col.w-rw-4,1),col.x,s.H-foot+6,s.PAPER,1);return{targets:out,height:height,nowY:nowY,view:s.H-head-foot};}
function scene(s,m,T){T=words(T);var out=[],col=s.column(),line=m.line||{},choices=m.choices||[],pic=m.pic;s.clear();topBar(s,m,out);var a=body(s,false),gap=4,baseH=s.H>=220?22:20;var keysH=choices.length?keysHeight(s,choices,col.w,baseH):0;var en=s.wrap(line.en||"",col.w-12,1).slice(0,2);var zh=choices.length?[]:s.wrap(line.zh||"",col.w-12,1).slice(0,2);var boxH=function(e,z){return choices.length&&!e.length&&!z.length?17:15+Math.max(13,e.length*13)+z.length*13+8;};var bh=boxH(en,zh),need=bh+keysH+(keysH?6:4);if(need>a.h&&zh.length){zh=[];bh=boxH(en,zh);need=bh+keysH+6;}
if(need>a.h&&en.length>1){en=en.slice(0,1);bh=boxH(en,zh);need=bh+keysH+6;}
if(need>a.h&&keysH){keysH=Math.max(14,a.h-bh-4);need=bh+keysH+4;}
var band=0,picH=pic&&pic.h?pic.h:0;if(picH){band=Math.min(picH,Math.max(0,a.h-need-8));if(band<24)band=0;}
var y=a.y;if(band){var cy=typeof pic.fy==="number"?Math.round(pic.fy-band/2):Math.floor((picH-band)/3);s.image(Math.floor((s.W-pic.w)/2),y,pic,{y:Math.max(0,Math.min(picH-band,cy)),h:band});s.rect(0,y+band,s.W,1,s.INK);y+=band+1;}
var br={x:col.x,y:y,w:col.w,h:Math.min(bh,Math.max(17,a.y+a.h-y-keysH-(keysH?6:0)))};var bd=s.bubble(br,line.name||"",en,{icon:!!m.voice});zh.forEach(function(l,i){s.text(l,bd.x,bd.y+en.length*13+i*13,s.DARK,1);});if(!choices.length)out.push({id:"next",r:br});if(m.voice)out.push({id:"hear",r:{x:br.x+br.w-18,y:br.y+(line.name?2:4),w:15,h:13}});var keys=columnKeys(s,choices,{x:col.x,y:a.y+a.h-keysH,w:col.w,h:keysH},gap,baseH);choices.forEach(function(c,i){var b=keys.rects[i],st={focus:focusOn(m,"opt"+i),lines:keys.lines[i]};if(m.phase==="fb"){if(i===m.answer)st.right=true;else if(i===m.sel)st.wrong=true;}
s.choice(b,c.text,st);out.push({id:"opt"+i,r:b});});if(!choices.length)out.push({id:"anywhere",r:{x:0,y:0,w:s.W,h:s.H},skip:true});return finish(s,m,T,out);}
function reply(s,m,T){T=words(T);var out=[],col=s.column(),line=m.line||{},choices=m.choices||[];s.clear();topBar(s,m,out);var a=body(s,false),gap=4,baseH=s.H>=220?22:20;var keysH=choices.length?keysHeight(s,choices,col.w,baseH):0;var en=s.wrap(line.en||"",col.w-12,1).slice(0,2),zh=s.wrap(line.zh||"",col.w-12,1).slice(0,2);var boxH=function(e,z){return 15+Math.max(13,e.length*13)+z.length*13+8;};var bh=boxH(en,zh);if(bh+keysH+6>a.h&&zh.length){zh=[];bh=boxH(en,zh);}
if(bh+keysH+6>a.h&&en.length>1){en=en.slice(0,1);bh=boxH(en,zh);}
bh=Math.min(bh,Math.max(17,a.h-keysH-6));var br={x:col.x,y:a.y,w:col.w,h:bh},bd=s.bubble(br,line.name||"",en,{icon:!!m.voice});zh.forEach(function(l,i){s.text(l,bd.x,bd.y+en.length*13+i*13,s.DARK,1);});if(m.voice)out.push({id:"hear",r:{x:br.x+br.w-18,y:br.y+(line.name?2:4),w:15,h:13}});var keys=columnKeys(s,choices,{x:col.x,y:a.y+a.h-keysH,w:col.w,h:keysH},gap,baseH);choices.forEach(function(c,i){var b=keys.rects[i],st={focus:focusOn(m,"opt"+i),lines:keys.lines[i]};if(m.phase==="fb"){if(i===m.answer)st.right=true;else if(i===m.sel)st.wrong=true;}
s.choice(b,c.text,st);out.push({id:"opt"+i,r:b});});return finish(s,m,T,out);}
function fill(s,m,T){T=words(T);var out=[],col=s.column(),tiles=m.tiles||[],filled=m.filled||[],parts=m.parts||[];s.clear();topBar(s,m,out);var a=body(s,true),key={x:col.x,y:s.H-s.bottomGap()-22,w:col.w,h:22};var tgap=3,baseTileH=s.H>=220?26:20;var gw=isFinite(m.gapW)&&m.gapW>0?Math.floor(m.gapW):Math.min(56,Math.max(32,Math.floor(a.w/3)));gw=Math.max(8,Math.min(a.w-8,gw));var items=[],gaps=0,p,i;for(p=0;p<parts.length;p++){if(parts[p]===null){items.push({gap:gaps,w:gw});gaps++;continue;}
var ps=s.pieces(String(parts[p]));for(i=0;i<ps.length;i++)items.push(ps[i]);}
var lines=s.layout(items,a.w,1);var askH=m.ask?17:0,tileH=baseTileH,bank=null,bankH=0,bankY=0,room=0;var place=function(){bank=tilesOf(s,tiles.map(String),{x:a.x,y:0,w:a.w},tgap,tileH,10);bankH=bank.rows*tileH+(bank.rows?(bank.rows-1)*tgap:0);bankY=key.y-6-bankH;room=bankY-6-(a.y+askH);};place();if(lines.length*18>room&&askH){askH=0;place();}
while(lines.length*18>room&&tileH>14){tileH-=2;place();}
var lineH=Math.max(1,Math.min(18,Math.floor(room/Math.max(1,lines.length))));if(m.ask&&askH)s.text(s.clip(m.ask,a.w,1),a.x,a.y,s.DARK,1);var space=s.measure(" ",1),gapRects=[],sentenceH=lines.length*lineH;var offset=Math.max(0,Math.floor((room-sentenceH)/3));lines.forEach(function(row,li){var cx=a.x,ly=a.y+askH+offset+li*lineH;row.forEach(function(it){if(it.sp)cx+=space;if(it.gap!==undefined){var gr={x:cx,y:ly,w:it.w,h:lineH};var pickIdx=filled[it.gap];s.rect(cx,ly+Math.min(14,lineH-3),it.w-4,1,s.INK);if(pickIdx!==undefined&&pickIdx!==null&&tiles[pickIdx]!==undefined)s.text(s.clip(String(tiles[pickIdx]),it.w-4,1),cx,ly,s.INK,1);gapRects.push({id:"gap"+it.gap,r:gr});}else s.text(it.t,cx,ly,s.INK,1);cx+=it.w;});});gapRects.forEach(function(g){out.push(g);});tiles.forEach(function(label,j){var br=bank.rects[j];if(!br)return;var b={x:br.x,y:bankY+br.y,w:br.w,h:br.h};var used=filled.indexOf(j)>=0;s.button(b,String(label),{off:used,focus:focusOn(m,"tile"+j)});if(!used&&b.y>=0&&b.y+b.h<=s.H)out.push({id:"tile"+j,r:b});});var filledAny=filled.some(function(v){return v!==null&&v!==undefined;});s.button(key,T.check,{primary:filledAny,off:!filledAny,focus:focusOn(m,"check")});if(filledAny)out.push({id:"check",r:key});return finish(s,m,T,out);}
return{BAR:BAR,intro:intro,pick:pick,match:match,build:build,done:done,path:path,scene:scene,reply:reply,fill:fill};})();return{VERSION:VERSION,GLYPHS:" …START",srs:{CAP:CAP,WAIT:WAIT,dayKey:dayKey,addDays:addDays,read:readSrs,dueList:dueList,applyAnswer:applyAnswer,streakAfter:streakAfter,liveStreak:liveStreak
},progress:{GOAL:GOAL,LOG:LOG,next:next,open:open,finishLesson:finishLesson,logDay:logDay,goalToday:goalToday,week:week,readProgress:readProgress
},ex:{rng:rng,shuffle:shuffle,register:register,make:make,check:check,scored:scored
},ui:ui,views:views
};})();if(typeof window!=="undefined")window.LoLearn=LoLearn;
