/*
 * Lo-PDA runtime: the pet's souvenir recipe kit (design draft docs/design/pet-ai-upgrade.md).
 * Pure functions and data, no DOM, no clock, no random, no storage: a recipe names a hand-drawn base, a wrap, a
 * motif and an optional item-state template, and render() puts them together into a deterministic 16 x 16 four-tone
 * picture. The AI picks and combines; the code draws and validates. Every state frame comes from the same kit and
 * passes LopdaPetState.validate, so an AI gift can grow or answer the weather without a model ever sending pixels.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var TONE_TO_PX={".":"3","k":"0","d":"1","m":"2","p":"3"};

/* Hand-drawn 16 x 16 bases in .kdmp (. is background, paper on a card). box is the interior [x0,y0,x1,y1] where a
   motif may be stamped: never on the outer outline. */
var BASE_DEFS={
  stone:{box:[5,7,10,10],grid:[
    "................",
    "................",
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkppppppppkk..",
    ".kppmmmmmmmmppk.",
    ".kpmmmmmmmmmpk..",
    ".kpmmmmmmmmmpk..",
    ".kpmmmmmmmmmpk..",
    "..kmmmmmmmmmmk..",
    "...kkmmmmmmkk...",
    ".....kkkkkk.....",
    "................",
    "................",
    "................"]},
  key:{box:[3,6,6,9],grid:[
    "................",
    "................",
    "................",
    "................",
    "...kkkkk........",
    "..kmpppmmk......",
    ".kmp...pmkkkkkk.",
    ".kmp...pmmmmmmmk",
    ".kmp...pmk.k.k..",
    "..kmpppmmk......",
    "...kkkkk........",
    "................",
    "................",
    "................",
    "................",
    "................"]},
  bottle:{box:[5,8,10,12],grid:[
    "................",
    "......kkkk......",
    ".....kddddk.....",
    ".....kkkkkk.....",
    "......kddk......",
    "......kddk......",
    "....kkddddkk....",
    "...kddmmmmddk...",
    "...kmppppppmk...",
    "...kmpmmmmmmk...",
    "...kmpmmmmmmk...",
    "...kmpmmmmmmk...",
    "...kmmmmmmmmk...",
    "...kkmmmmmmkk...",
    ".....kkkkkk.....",
    "................"]},
  jar:{box:[4,7,11,11],grid:[
    "................",
    "................",
    "...kkkkkkkkkk...",
    "...kddddddddk...",
    "...kkkkkkkkkk...",
    "..kkmmmmmmmmkk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    "..kkmmmmmmmmkk..",
    "...kkkkkkkkkk...",
    "................",
    "................"]},
  pot:{box:[5,11,10,13],grid:[
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kddddddddddk..",
    "..kkkkkkkkkkkk..",
    "...kmmmmmmmmk...",
    "...kmmmmmmmmk...",
    "....kmmmmmmk....",
    "....kmmmmmmk....",
    ".....kkkkkk.....",
    "................"]},
  box:{box:[4,5,11,11],grid:[
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kppppppppppk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kddddddddddk..",
    "..kkkkkkkkkkkk..",
    "................",
    "................"]},
  bag:{box:[5,7,10,11],grid:[
    "................",
    "................",
    ".....kkkkkk.....",
    "....kmmmmmmk....",
    "....kkkkkkkk....",
    "..kkmmmmmmmmkk..",
    ".kmmmmmmmmmmmmk.",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    ".kmpmmmmmmmmpk..",
    "..kmmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "...kkmmmmmmkk...",
    ".....kkkkkk.....",
    "................"]},
  card:{box:[4,6,11,12],grid:[
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kppppppppppk..",
    "..kpppkkpppppk..",
    "..kpppddpppppk..",
    "..kppppppppppk..",
    "..kppppppppppk..",
    "..kppppppppppk..",
    "..kppppppppppk..",
    "..kppppppppppk..",
    "..kppppppppppk..",
    "..kddddddddddk..",
    "..kkkkkkkkkkkk..",
    "................",
    "................"]},
  shell:{box:[5,7,10,10],grid:[
    "................",
    "................",
    "................",
    "................",
    ".....kkkkkk.....",
    "..kkmmmmmmmmkk..",
    ".kmpmkdmpmkdmpk.",
    ".kmpmkdmpmkdmpk.",
    ".kmpmpmpmpmpmpk.",
    "..kmpmpmpmpmpk..",
    "...kkmmmmmmkk...",
    "....kkddddkk....",
    ".....kkkkkk.....",
    "................",
    "................",
    "................"]},
  acorn:{box:[5,9,10,12],grid:[
    "................",
    ".......kk.......",
    "......kddk......",
    "...kkkddddkkk...",
    ".kkddddddddddkk.",
    ".kdkdkdkdkdkddk.",
    "..kkkkkkkkkkkk..",
    "..kmmmmmmmmmmk..",
    "..kmpmmmmmmmpk..",
    "...kmmmmmmmmk...",
    "...kmmmmmmmmk...",
    "....kmmmmmmk....",
    ".....kkmmkk.....",
    "......kkkk......",
    "................",
    "................"]},
  cup:{box:[3,6,8,11],grid:[
    "................",
    "................",
    "................",
    ".kkkkkkkkkkk....",
    ".kmmmmmmmmmk....",
    ".kmpmmmmmmmk....",
    ".kmpmmmmmmmkkkk.",
    ".kmpmmmmmmmk..k.",
    ".kmpmmmmmmmk..k.",
    ".kmpmmmmmmmkkkk.",
    ".kmpmmmmmmmk....",
    ".kmmmmmmmmmk....",
    "..kddddddddk....",
    "...kkkkkkkk.....",
    "................",
    "................"]},
  lantern:{box:[4,6,11,10],grid:[
    "................",
    ".......kk.......",
    "....kkkkkkkk....",
    "...kddddddddk...",
    "..kkmmmmmmmmkk..",
    ".kmpddddddddpk..",
    ".kmpddddddddpk..",
    ".kmpddddddddpk..",
    ".kmpddddddddpk..",
    ".kmpddddddddpk..",
    "..kkmmmmmmmmkk..",
    "...kddddddddk...",
    "....kkkkkkkk....",
    ".......kk.......",
    "......kddk......",
    ".......kk......."]},
  crystal:{box:[7,5,9,9],grid:[
    "................",
    ".......kk.......",
    "......kppk......",
    "......kpmk......",
    ".....kkpmkk.....",
    ".....kppmddk....",
    "...kkkpmkddk....",
    "..kppkkpmkddkk..",
    "..kpmddkpmddkddk",
    "..kpmdddmddmdddk",
    "..kkmmmmmmmmmmkk",
    "...kkkkkkkkkkkk.",
    "..kkkkkkkkkkkkk.",
    "................",
    "................",
    "................"]},
  mushroom:{box:[4,4,11,7],grid:[
    "................",
    "................",
    "................",
    ".....kkkkkk.....",
    "...kkmmmmmmkk...",
    "..kmppmmmmppmk..",
    ".kmppmmmmmmppmk.",
    ".kmmmmmmmmmmmmk.",
    ".kkkkkkkkkkkkkk.",
    "....kddddddk....",
    "....kddddddk....",
    "....kddddddk....",
    "....kddddddk....",
    "....kkkkkkkk....",
    "................",
    "................"]},
  moon:{box:[4,6,6,9],grid:[
    "................",
    "................",
    "......kkkkk.....",
    "....kkmmmmmkk...",
    "...kmmmmmmmmk...",
    "..kmmmmkkkkkk...",
    "..kmmmmk........",
    ".kmmmmmk........",
    ".kmmmmk.........",
    ".kmmmmk.........",
    "..kmmmmk........",
    "..kmmmmkkkkk....",
    "...kmmmmmmmmk...",
    "....kkmmmmmkk...",
    "......kkkkk.....",
    "................"]},
  star:{box:[6,6,9,9],grid:[
    "................",
    ".......kk.......",
    "......kmmk......",
    "......kmmk......",
    ".kkkkkmmmmkkkkk.",
    "..kmmmmmmmmmmk..",
    "...kmmmmmmmmk...",
    "....kmmmmmmk....",
    "....kmmmmmmk....",
    "...kmmmmmmmmk...",
    "..kmmmmkkmmmmk..",
    ".kmmmk....kmmmk.",
    ".kkk........kkk.",
    "................",
    "................",
    "................"]},
  heart:{box:[5,6,10,9],grid:[
    "................",
    "................",
    "...kkkk..kkkk...",
    "..kmppkkkppmmk..",
    ".kmpmmmmmmmmmpk.",
    ".kpmmmmmmmmmmmk.",
    ".kmmmmmmmmmmmmk.",
    ".kmmmmmmmmmmmmk.",
    "..kmmmmmmmmmmk..",
    "...kmmmmmmmmk...",
    "....kmmmmmmk....",
    ".....kmmmmk.....",
    "......kmmk......",
    ".......kk.......",
    "................",
    "................"]},
  leaf:{box:[5,4,10,7],grid:[
    "................",
    "........kkkkk...",
    "......kkmmmmmk..",
    "....kkmmmmmmmk..",
    "...kmmmmmmmmmk..",
    "..kmmmmmmmmmmk..",
    "..kmmmkmmmmmmk..",
    "...kmk.kmmmmk...",
    "...kk...kkkk....",
    "....k...k.......",
    "....k..k........",
    ".....kk.........",
    "................",
    "................",
    "................",
    "................"]},
  cookie:{box:[4,4,11,11],grid:[
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkmmmmmmmmkk..",
    ".kmmmmmmmmmmmmk.",
    ".kmmmkmmmmkmmmk.",
    ".kmmmmmmmmmmmmk.",
    ".kmmmmmkmmmmmmk.",
    ".kmmmkmmmmmkmmk.",
    ".kmmmmmmmmmmmmk.",
    "..kmmmmmmmmmmk..",
    "...kkmmmmmmkk...",
    "....kkkkkkkk....",
    "................",
    "................",
    "................"]},
  fish:{box:[4,7,9,9],grid:[
    "................",
    "................",
    "................",
    "................",
    "..kkkkk......kk.",
    ".kppmmmkk...kmmk",
    "kppkmmmpmkkmmpmk",
    "kppmmmmmmmkmmmmk",
    ".kmmmmmmmmmkmmmk",
    "..kkkkkkkkkkmmpk",
    "............kkk.",
    "................",
    "................",
    "................",
    "................",
    "................"]},
  bell:{box:[5,6,10,9],grid:[
    "................",
    "......kkkk......",
    ".....kddddk.....",
    ".....kkkkkk.....",
    "....kmmmmmmk....",
    "...kmmmmmmmmk...",
    "...kmpmmmmmpk...",
    "..kmmppppppmmk..",
    "..kmmppppppmmk..",
    "..kmmmmmmmmmmk..",
    ".kddddddddddddk.",
    ".kkkkkkkkkkkkkk.",
    ".....kmmmmk.....",
    "......kkkk......",
    "................",
    "................"]},
  book:{box:[5,5,11,12],grid:[
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kddddddddddk..",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdkmmmmmmmppk.",
    "..kdddddddddppk.",
    "..kkkkkkkkkkkk..",
    "................",
    "................"]},
  radio:{box:[3,6,8,10],grid:[
    "................",
    "..kk............",
    "...k............",
    "..kkkkkkkkkkkkk.",
    ".kdddddddddddddk",
    ".kmmmmmmmmmmmmpk",
    ".kmpkdkdkkmkpppk",
    ".kmpdkdkdkmkpppk",
    ".kmpkdkdkkmkpppk",
    ".kmmmmmmmmmkpmpk",
    ".kmmmmmmmmmmmmpk",
    ".kmmmmmmmmmmmmpk",
    ".kkkkkkkkkkkkkkk",
    "................",
    "................",
    "................"]},
  tape:{box:[3,5,12,6],grid:[
    "................",
    "................",
    "................",
    ".kkkkkkkkkkkkkk.",
    ".kppppppppppppk.",
    ".kpmmmmmmmmmmmk.",
    ".kpmpkkpmpkkpmk.",
    ".kpmpk.kpk.kpmk.",
    ".kppppppppppppk.",
    ".kmpkkkkkkkkkmk.",
    ".kmmkddddddkmmk.",
    ".kkkkkkkkkkkkkk.",
    "................",
    "................",
    "................",
    "................"]}
};


/* An interior rectangle where every pixel is body fill (never background . or outer outline k): found around the
   hand-written hint so a stamp never bleeds outside the silhouette. */
function cleanBox(grid, hint){
  var hcx=(hint[0]+hint[2])/2, hcy=(hint[1]+hint[3])/2, best=null, bestScore=-1;
  var x0=Math.max(0,hint[0]-3), x1=Math.min(15,hint[2]+3), y0=Math.max(0,hint[1]-3), y1=Math.min(15,hint[3]+3);
  for(var a=x0;a<=x1;a++) for(var b=a+1;b<=x1;b++){
    for(var c=y0;c<=y1;c++) for(var d=c+1;d<=y1;d++){
      var ok=true;
      for(var y=c;y<=d && ok;y++) for(var x=a;x<=b;x++){
        var ch=String(grid[y]||"").charAt(x);
        if(ch==="." || ch==="k"){ ok=false; break; }
      }
      if(!ok) continue;
      var w=b-a+1, hh=d-c+1, ccx=(a+b)/2, ccy=(c+d)/2;
      var dist=Math.abs(ccx-hcx)+Math.abs(ccy-hcy);
      var score=Math.min(w,5)*Math.min(hh,5)*10 - dist*3 - Math.abs(w-hh)*0.5;
      if(score>bestScore){ bestScore=score; best=[a,c,b,d]; }
    }
  }
  return best || hint;
}
var BASE_ORDER=["stone","bottle","jar","box","bag","card","pot","key","shell","acorn","cup","lantern","crystal","mushroom","moon","star","heart","leaf","cookie","fish","bell","book","radio","tape"];
BASE_ORDER.forEach(function(id){ BASE_DEFS[id].box=cleanBox(BASE_DEFS[id].grid,BASE_DEFS[id].box); });


var WRAP_LIST=["none","ribbon","twine","tag","snow","glow"];
var DECO_LIST=["none","star","heart","flower","moon","sun","drop","dots","stripes","eyes","snow"];
var TONE_LIST=["keep","warm","light","deep"];
var STATE_LIST=["none","sprout","glow","weather","season"];

/* Chinese and English aliases so a model that answers with a word from its own vocabulary still lands on a valid key. */
var ALIAS={
  base:{
    "石头":"stone","石子":"stone","鹅卵石":"stone","石":"stone","pebble":"stone","rock":"stone",
    "钥匙":"key","瓶子":"bottle","玻璃瓶":"bottle","药剂瓶":"bottle","药水":"bottle","药瓶":"bottle",
    "罐子":"jar","玻璃罐":"jar","罐":"jar","盒子":"box","盒":"box","纸箱":"box","包裹":"box","礼物盒":"box","礼物":"box",
    "袋子":"bag","布袋":"bag","荷包":"bag","锦囊":"bag","香囊":"bag","包":"bag",
    "卡片":"card","卡牌":"card","书签":"card","纸":"card","便签":"card","邮票":"card",
    "花盆":"pot","盆":"pot","盆栽":"pot","贝壳":"shell","海螺":"shell","扇贝":"shell","橡果":"acorn","果子":"acorn","松果":"acorn",
    "杯子":"cup","茶杯":"cup","马克杯":"cup","水杯":"cup","灯":"lantern","灯笼":"lantern","小灯":"lantern","台灯":"lantern",
    "水晶":"crystal","晶石":"crystal","冰晶":"crystal","蘑菇":"mushroom","菌":"mushroom","香菇":"mushroom",
    "月亮":"moon","月":"moon","月牙":"moon","星星":"star","星":"star","五角星":"star","爱心":"heart","心":"heart","桃心":"heart",
    "叶子":"leaf","树叶":"leaf","叶":"leaf","枫叶":"leaf","饼干":"cookie","曲奇":"cookie",
    "鱼":"fish","小鱼":"fish","鱼干":"fish","铃":"bell","铃铛":"bell","书":"book","本子":"book","小书":"book","笔记本":"book",
    "收音机":"radio","电台":"radio","磁带":"tape","卡带":"tape","录像带":"tape"
  },
  wrap:{
    "无":"none","没有":"none","蝴蝶结":"ribbon","丝带":"ribbon","缎带":"ribbon","彩带":"ribbon","线":"twine","绳子":"twine","麻绳":"twine",
    "吊牌":"tag","标签":"tag","纸签":"tag","牌子":"tag","雪":"snow","落雪":"snow","雪顶":"snow","光":"glow","闪光":"glow","星光":"glow"
  },
  deco:{
    "无":"none","星":"star","星星":"star","心":"heart","爱心":"heart","花":"flower","小花":"flower","花朵":"flower",
    "月":"moon","月亮":"moon","太阳":"sun","日":"sun","水滴":"drop","雨":"drop","露":"drop","浪":"wave","水波":"wave","波纹":"wave",
    "点":"dots","圆点":"dots","波点":"dots","斑点":"dots","条纹":"stripes","竖条":"stripes","眼睛":"eyes","表情":"eyes","雪":"snow","雪花":"snow"
  },
  state:{
    "无":"none","生长":"sprout","成长":"sprout","发芽":"sprout","长大":"sprout","种植":"sprout","grow":"sprout","sprout":"sprout",
    "夜光":"glow","发光":"glow","夜晚":"glow","荧光":"glow","天气":"weather","雪":"weather","季节":"season"
  },
  tone:{"暖":"warm","冷":"deep","浅":"light","深":"deep","夜":"deep"}
};
function lookupAlias(group,v){
  if(typeof v!=="string") return "";
  var s=v.trim(), l=s.toLowerCase();
  if(ALIAS[group] && ALIAS[group][s]) return ALIAS[group][s];
  if(ALIAS[group] && ALIAS[group][l]) return ALIAS[group][l];
  return l;
}
function pickEnum(v,list,group,def){
  var k=lookupAlias(group,v);
  return list.indexOf(k)>=0 ? k : def;
}
function cleanRecipe(o){
  o=(o && typeof o==="object" && !Array.isArray(o)) ? o : {};
  return {
    base:pickEnum(o.base,BASE_ORDER,"base","stone"),
    wrap:pickEnum(o.wrap,WRAP_LIST,"wrap","none"),
    deco:pickEnum(o.deco,DECO_LIST,"deco","none"),
    tone:pickEnum(o.tone,TONE_LIST,"tone","keep"),
    state:pickEnum(o.state,STATE_LIST,"state","none")
  };
}

/* ---------- tiny canvas on 16 x 16 chars ---------- */
function newCanvas(ch){
  var out=[], r, line="";
  for(var i=0;i<16;i++) line+=ch||".";
  for(r=0;r<16;r++) out.push(line);
  return out;
}
function cloneCanvas(rows){
  var out=[], r=0;
  for(;r<16;r++) out.push(String(rows[r]||"................"));
  return out;
}
function setC(g,x,y,ch){
  if(x<0 || y<0 || x>15 || y>15) return;
  var line=g[y], row=line.split("");
  row[x]=ch; g[y]=row.join("");
}
function getC(g,x,y){
  if(x<0 || y<0 || x>15 || y>15) return ".";
  return g[y].charAt(x);
}
function rectC(g,x0,y0,x1,y1,ch){
  for(var y=y0;y<=y1;y++) for(var x=x0;x<=x1;x++) setC(g,x,y,ch);
}
function toPx(g){
  var out="", r, c;
  for(r=0;r<16;r++) for(c=0;c<16;c++) out+=TONE_TO_PX[g[r].charAt(c)] || "3";
  return out;
}
/* Most-frequent interior tone of the motif box: decides whether a stamp draws in ink or in paper. */
function boxBg(g,box){
  var counts={k:0,d:0,m:0,p:0}, x0=box[0], y0=box[1], x1=box[2], y1=box[3];
  for(var y=y0;y<=y1;y++) for(var x=x0;x<=x1;x++){
    var ch=getC(g,x,y); if(ch!==".") counts[ch]=(counts[ch]||0)+1;
  }
  var best="m", bestN=-1;
  ["k","d","m","p"].forEach(function(k){ if(counts[k]>bestN){ bestN=counts[k]; best=k; } });
  return best;
}
var TONE_REMAP={
  keep:{},
  warm:{p:"m",m:"d",d:"k"},
  light:{d:"m",m:"p"},
  deep:{p:"d",m:"d"}
};
function applyTone(g,box,tone){
  var map=TONE_REMAP[tone]||TONE_REMAP.keep;
  if(tone==="keep") return g;
  var out=cloneCanvas(g);
  for(var y=box[1];y<=box[3];y++) for(var x=box[0];x<=box[2];x++){
    var ch=getC(g,x,y);
    if(map[ch]) setC(out,x,y,map[ch]);
  }
  return out;
}

/* 5 x 5 stamps drawn whole (never cropped) into a base's interior box; a small box gets a 3 x 3 mini mark. */
var MOTIFS={
  star:["..#..","..#..","#####",".###.",".#.#."],
  heart:[".#.#.","#####","#####",".###.","..#.."],
  flower:[".###.","#...#","#.#.#","#...#",".###."],
  moon:["..###",".##..","##...",".##..","..###"],
  sun:["..#..",".###.","#####",".###.","..#.."],
  drop:["..#..",".###.","#####","#####",".###."],
  dots:["#....",".....","..#..",".....","....#"],
  stripes:["#.#.#","#.#.#","#.#.#","#.#.#","#.#.#"],
  eyes:["#...#",".....",".....",".###.","....."],
  snow:["#...#",".#.#.","..#..",".#.#.","#...#"]
};
var MINIS={
  star:[".#.","###",".#."],
  heart:["#.#","###",".#."],
  flower:["#.#",".#.","#.#"],
  moon:[".##","##.",".##"],
  sun:["#.#",".#.","#.#"],
  drop:[".#.","###",".#."],
  dots:["#..","..#","..."],
  stripes:["#.#","#.#","#.#"],
  eyes:["#.#","...","..."],
  snow:["#.#",".#.","#.#"]
};
function stampPattern(g,box,pat){
  var w=pat[0].length, h=pat.length, bw=box[2]-box[0]+1, bh=box[3]-box[1]+1;
  if(w>bw || h>bh) return false;
  var bg=boxBg(g,box), ink=(bg==="k"||bg==="d")?"p":"k";
  var ox=box[0]+Math.floor((bw-w)/2), oy=box[1]+Math.floor((bh-h)/2);
  for(var y=0;y<h;y++) for(var x=0;x<w;x++){
    if(pat[y].charAt(x)!=="#") continue;
    var ch=getC(g,ox+x,oy+y);
    if(ch!=="." && ch!=="k") setC(g,ox+x,oy+y,ink);
  }
  return true;
}
function stampMini(g,box,deco){
  if(!deco || deco==="none") return g;
  var full=MOTIFS[deco], mini=MINIS[deco]||MINIS.star;
  if(full && stampPattern(g,box,full)) return g;
  stampPattern(g,box,mini);
  return g;
}

/* Wraps sit on top of the gift without caging it. */
function topYOf(g,x){
  for(var y=0;y<16;y++) if(getC(g,x,y)!==".") return y;
  return -1;
}
function drawWrap(g,wrap,box){
  if(wrap==="none" || !wrap) return g;
  var cx=Math.floor((box[0]+box[2])/2), x, y;
  if(wrap==="ribbon"){
    /* a two-pixel ribbon down the body (interior pixels only) plus a small bow at the top */
    for(y=0;y<16;y++){
      for(x=cx;x<=cx+1;x++){
        var ch=getC(g,x,y);
        if(ch!=="." && ch!=="k") setC(g,x,y,(x===cx)?"d":"m");
      }
    }
    /* find top centre of gift */
    var ty=16;
    for(y=0;y<16;y++) if(getC(g,cx,y)!=="." || getC(g,cx+1,y)!=="."){ ty=y; break; }
    if(ty<15){
      /* two small loops and a knot drawn right on the top row of the gift */
      if(getC(g,cx-2,ty)!==".") setC(g,cx-2,ty,"k");
      if(getC(g,cx-1,ty)!==".") setC(g,cx-1,ty,"d");
      if(getC(g,cx+1,ty)!==".") setC(g,cx+1,ty,"d");
      if(getC(g,cx+2,ty)!==".") setC(g,cx+2,ty,"k");
      setC(g,cx,ty+1,"k"); setC(g,cx+1,ty+1,"k");
    }
  } else if(wrap==="twine"){
    for(y=0;y<16;y++){
      var ch2=getC(g,cx,y);
      if(ch2!=="." && ch2!=="k") setC(g,cx,y,"d");
    }
    setC(g,cx-1,1,"k"); setC(g,cx,1,"d"); setC(g,cx+1,1,"k");
  } else if(wrap==="tag"){
    /* a clean little tag at the lower right with a string line */
    for(var i=0;i<4;i++) setC(g,9+i,7+i,"d");
    for(var q=0;q<5;q++) for(var r=0;r<5;r++){
      var border=(q===0||q===4||r===0||r===4);
      setC(g,11+q,10+r,border?"k":"p");
    }
    setC(g,12,11,"d"); setC(g,13,12,"d");
  } else if(wrap==="snow"){
    for(x=3;x<=12;x++){
      var ty2=topYOf(g,x);
      if(ty2>0 && ty2<16){
        setC(g,x,ty2-1,"m");
        if(getC(g,x+1,ty2-1)===".") setC(g,x,ty2-1,"d");
      }
    }
  } else if(wrap==="glow"){
    glowMarks(g,"k");
  }
  return g;
}
function glowMarks(g,ch){
  var pts=[[2,2],[13,2],[2,12],[13,12]];
  pts.forEach(function(p){
    var x=p[0], y=p[1];
    if(getC(g,x,y)===".") setC(g,x,y,ch);
    if(getC(g,x-1,y)===".") setC(g,x-1,y,"d");
    if(getC(g,x+1,y)===".") setC(g,x+1,y,"d");
    if(getC(g,x,y-1)===".") setC(g,x,y-1,"d");
    if(getC(g,x,y+1)===".") setC(g,x,y+1,"d");
  });
}

/* ---------- state templates: every frame built from the recipe ---------- */
function growPotFrame(recipe,stage){
  /* A small clay pot with a clean paper label; the sprout grows above it in stages 0..3. */
  var g=newCanvas(".");
  rectC(g,2,7,13,8,"k");
  for(var q=3;q<=12;q++) setC(g,q,7,"d");
  for(var y=9;y<=13;y++) for(var x=3;x<=12;x++) setC(g,x,y,"m");
  for(y=9;y<=13;y++){ setC(g,2,y,"k"); setC(g,13,y,"k"); }
  for(var q2=3;q2<=12;q2++) setC(g,q2,14,"k");
  rectC(g,5,10,10,12,"p");
  var dec=recipe.deco;
  if(dec==="heart"){ setC(g,5,10,"d"); setC(g,10,10,"d"); setC(g,6,10,"d"); setC(g,9,10,"d"); setC(g,5,11,"d"); setC(g,10,11,"d"); setC(g,6,12,"d"); setC(g,7,12,"d"); setC(g,8,12,"d"); setC(g,9,12,"d"); }
  else if(dec && dec!=="none"){ setC(g,7,10,"d"); setC(g,8,10,"d"); setC(g,6,11,"d"); setC(g,7,11,"d"); setC(g,8,11,"d"); setC(g,9,11,"d"); setC(g,7,12,"d"); setC(g,8,12,"d"); }
  var cx=8;
  if(stage===1){
    setC(g,cx,7,"k"); setC(g,cx,6,"k"); setC(g,cx,5,"k");
    setC(g,cx-1,5,"d"); setC(g,cx-2,4,"d"); setC(g,cx+1,6,"d");
  } else if(stage===2){
    for(var s=2;s<=7;s++) setC(g,cx,s,"k");
    setC(g,cx-1,5,"d"); setC(g,cx-2,4,"d"); setC(g,cx-1,4,"d");
    setC(g,cx+1,6,"d"); setC(g,cx+2,5,"d"); setC(g,cx+1,4,"d");
    setC(g,cx,1,"k"); setC(g,cx-1,2,"d"); setC(g,cx,2,"d"); setC(g,cx+1,2,"d"); setC(g,cx,3,"k");
  } else if(stage===3){
    for(var s2=5;s2<=7;s2++) setC(g,cx,s2,"k");
    setC(g,cx-1,6,"d"); setC(g,cx-2,5,"d"); setC(g,cx+1,7,"d"); setC(g,cx+2,6,"d");
    var bloom=[".kk.kk.","kppkppk","kpppppk",".kdddk.","..kkk.."];
    for(var r=0;r<bloom.length;r++) for(var c=0;c<bloom[r].length;c++){
      var ch=bloom[r].charAt(c);
      if(ch!==".") setC(g,cx-3+c,r,ch);
    }
  }
  return g;
}
function growCrystalFrame(recipe,stage){
  /* A dark rock at the bottom; crystal shards grow upward in four steps. */
  var g=newCanvas(".");
  rectC(g,2,12,13,13,"m");
  for(var x=2;x<=13;x++){ setC(g,x,11,"k"); setC(g,x,14,"k"); }
  for(var y=12;y<=13;y++){ setC(g,2,y,"k"); setC(g,13,y,"k"); }
  rectC(g,3,12,12,13,"m"); setC(g,5,12,"d"); setC(g,10,13,"d");
  /* seed chip on rock (present in stage 0 too so px === stage 0) */
  setC(g,8,11,"k"); setC(g,8,10,"m"); setC(g,7,11,"m"); setC(g,9,11,"k");
  if(stage>=1){
    rectC(g,7,8,9,10,"p"); setC(g,8,7,"k"); setC(g,8,8,"p"); setC(g,8,9,"m"); setC(g,7,9,"p");
    setC(g,6,9,"k"); setC(g,10,9,"k");
  }
  if(stage>=2){
    rectC(g,4,9,6,11,"p"); setC(g,5,8,"k"); setC(g,4,9,"k"); setC(g,5,9,"p"); setC(g,6,10,"m");
    rectC(g,10,8,12,11,"p"); setC(g,11,7,"k"); setC(g,11,8,"p"); setC(g,12,9,"m"); setC(g,11,9,"p");
    for(var q=10;q<=11;q++){ setC(g,10,q,"k"); setC(g,12,q,"k"); }
  }
  if(stage>=3){
    setC(g,8,5,"k"); setC(g,7,6,"k"); setC(g,7,7,"p"); setC(g,9,6,"k"); setC(g,9,7,"m"); setC(g,8,6,"p");
    setC(g,3,10,"k"); setC(g,3,11,"p"); setC(g,12,9,"p");
    glowMarks(g,"k");
  }
  return g;
}
function stateSpecFor(recipe,baseRows,box){
  var st=recipe.state, PS=window.LopdaPetState;
  if(!st || st==="none") return null;
  var spec=null;
  if(st==="sprout"){
    var s0=growPotFrame(recipe,0), s1=growPotFrame(recipe,1), s2=growPotFrame(recipe,2), s3=growPotFrame(recipe,3);
    spec={v:1,layers:[{kind:"grow",stages:[
      {id:"seed",px:toPx(s0),hold:86400},
      {id:"sprout",px:toPx(s1),hold:86400},
      {id:"bud",px:toPx(s2),hold:86400},
      {id:"bloom",px:toPx(s3),hold:0}
    ]}]};
    return {spec:spec, firstPx:toPx(s0)};
  }
  if(st==="glow"){
    var day=cloneCanvas(baseRows), night=cloneCanvas(baseRows);
    glowMarks(night,"k");
    for(var x=5;x<=10;x++) setC(night,x,15,"d");
    spec={v:1,layers:[{kind:"match",rules:[
      {when:{night:true},id:"night",px:toPx(night)},
      {id:"day",px:toPx(day)}
    ]}]};
    return {spec:spec, firstPx:toPx(day)};
  }
  if(st==="weather"){
    var fine=cloneCanvas(baseRows), rain=cloneCanvas(baseRows), snow=cloneCanvas(baseRows);
    [[1,3],[14,5],[1,9],[14,11]].forEach(function(p){ setC(rain,p[0],p[1],"d"); setC(rain,p[0],p[1]+1,"k"); });
    drawWrap(snow,"snow",box||[4,4,11,11]);
    [[2,2],[13,3],[2,13],[13,13]].forEach(function(p){ if(getC(snow,p[0],p[1])===".") setC(snow,p[0],p[1],"d"); });
    spec={v:1,layers:[{kind:"match",rules:[
      {when:{weather:["rain"]},id:"rain",px:toPx(rain)},
      {when:{weather:["snow"]},id:"snow",px:toPx(snow)},
      {id:"fine",px:toPx(fine)}
    ]}]};
    return {spec:spec, firstPx:toPx(fine)};
  }
  if(st==="season"){
    var plain=cloneCanvas(baseRows), spring=cloneCanvas(baseRows), autumn=cloneCanvas(baseRows), winter=cloneCanvas(baseRows);
    [[3,12],[12,12],[4,14],[11,14]].forEach(function(p){ if(getC(spring,p[0],p[1])===".") setC(spring,p[0],p[1],"d"); });
    rectC(autumn,2,13,4,14,"k"); setC(autumn,3,13,"m"); rectC(autumn,12,13,14,14,"k"); setC(autumn,13,13,"m");
    drawWrap(winter,"snow",box||[4,4,11,11]);
    spec={v:1,layers:[{kind:"match",rules:[
      {when:{season:["spring"]},id:"spring",px:toPx(spring)},
      {when:{season:["autumn"]},id:"autumn",px:toPx(autumn)},
      {when:{season:["winter"]},id:"winter",px:toPx(winter)},
      {id:"summer",px:toPx(plain)}
    ]}]};
    return {spec:spec, firstPx:toPx(plain)};
  }
  return null;
}

function render(input){
  var recipe=cleanRecipe(input), def=BASE_DEFS[recipe.base]||BASE_DEFS.stone;
  var baseGrid=cloneCanvas(def.grid), box=def.box.slice();
  if(recipe.state==="sprout"){
    /* a sprouting gift is always drawn as a pot so the shoot has sky above it; the motif colours its label */
    var s0=growPotFrame(recipe,0);
    var specObj=stateSpecFor(recipe,s0,[6,11,9,12]);
    var out={px:toPx(s0), grid:s0, recipe:recipe, state:null};
    if(specObj && window.LopdaPetState){
      var valid=window.LopdaPetState.validate(specObj.spec, out.px);
      if(valid) out.state=valid;
    }
    return out;
  }
  baseGrid=applyTone(baseGrid,box,recipe.tone);
  if(recipe.deco && recipe.deco!=="none"){
    var after=cloneCanvas(baseGrid);
    stampMini(after,box,recipe.deco);
    /* never paint motif pixels outside box */
    baseGrid=cloneCanvas(baseGrid);
    for(var y=box[1];y<=box[3];y++) for(var x=box[0];x<=box[2];x++) setC(baseGrid,x,y,getC(after,x,y));
  }
  baseGrid=drawWrap(baseGrid,recipe.wrap,box);
  var stObj=stateSpecFor(recipe,baseGrid,box), out2={px:toPx(baseGrid), grid:baseGrid, recipe:recipe, state:null};
  if(stObj && window.LopdaPetState){
    /* make sure the non-grow base px matches the state's default frame so off-shelf / in-box previews agree */
    var valid2=window.LopdaPetState.validate(stObj.spec, stObj.firstPx);
    if(valid2) out2.state=valid2;
  }
  return out2;
}

/* ---------- small stove dishes: 16 x 16 icons and their base kind ---------- */
var FOOD_ICONS={
  meal:["................",".....k..k.......","......kk........",".....k..k.......","..kkkkkkkkkkkk..",".kppppppppppppk.",".kmmmmmmmmmmmmk.",".kddddddddddddk.","..kkkkkkkkkkkk..","...kddddddddk...","....kkkkkkkk....","................","................","................","................","................"],
  snack:["................","................","....kkkkkkkk....","..kkmmmmmmmmkk..",".kmmmmkmmmmmmmk.",".kmmmkmmmkmmmmk.",".kmmmmmmmmmmkmk.",".kmmkmmmmkmmmmk.","..kmmmmmmmmmmk..","...kkmmmmmmkk...","....kkkkkkkk....","................","................","................","................","................"],
  dumpling:["................","................","................",".....kkkkkk.....","...kkddddddkk...","..kdmkdkdkdmmdk.",".kdmkkkkkkkdmmdk",".kdmmmmmmmmmmmdk","..kddddddddddk..","...kkkkkkkkkk...","................","................","................","................","................","................"],
  fish:["................","................","................","..kkkkk......kk.",".kppmmmkk...kmmk","kppkmmmpmkkmmpmk","kppmmmmmmmkmmmmk",".kmmmmmmmmmkmmmk","..kkkkkkkkkkmmpk","............kkk.","................","................","................","................","................","................"],
  riceball:["................","................","......kkkk......",".....kppppk.....","....kppppppk....","...kppppppppk...","..kppppppppppk..","..kddddddddddk..","..kkkkkkkkkkkk..","..kddddddddddk..","..kkkkkkkkkkkk..","................","................","................","................","................"],
  bun:["................","................","................","....kkkkkkkk....","..kkmmmmmmmmkk..",".kmmkpkpkpkmmmk.",".kmmmpkkkpmmmmk.",".kmmmmmmmmmmmmk.","..kmmmmmmmmmmk..","...kkkkkkkkkk...","................","................","................","................","................","................"],
  soup:["................",".....k...k......","......k.k.......",".....k...k......","..kkkkkkkkkkkk..",".kddddddddddddk.",".kmmmmmmmmmmmmk.","..kmmmmmmmmmmk..","..kmmmmmmmmmmk..","...kkmmmmmmkk...","....kkkkkkkk....","................","................","................","................","................"],
  stew:["................","................","................","..kkkkkkkkkkkk..",".kddddddddddddk.","kmmmkdmmmmkdmmmk","kmdmmmmkdmmdmmmk","kmmmmmmmmmmmmmmk",".kkkkkkkkkkkkkk.","..kmmmmmmmmmmk..","...kkkkkkkkkk...","................","................","................","................","................"],
  cake:["................","................",".......k........","......kdk.......","....kkkkkkkk....","...kppppppppk...","..kppppppppppk..","..kddddddddddk..","..kmmmmmmmmmmk..","..kddddddddddk..","..kkkkkkkkkkkk..","................","................","................","................","................"],
  chestnut:["................","................","................","....kkkkkkkk....","..kkddddddddkk..",".kddddddddddddk.",".kdmmmmmmmmmdk..",".kdmppppppmpdk..","..kmmmmmmmmmk...","...kkmmmmmmkk...",".....kkkkkk.....","................","................","................","................","................"],
  mooncake:["................","................","................","...kkkkkkkkkk...","..kddddddddddk..",".kddddddddddddk.",".kdmkmmddmmkmdk.",".kdmmmmkkmmmkdk.",".kdmkmmddmmkmdk.","..kddddddddddk..","...kkkkkkkkkk...","................","................","................","................","................"],
  cocoa:["................","................","................","..kkkkkkkkk.....","..kpppppppk.....","..kmmmmmmmk.....","..kmmmmmmmkkkk..","..kmmmmmmmk..k..","..kmmmmmmmk..k..","..kmmmmmmmkkkk..","..kdddddddk.....","..kkkkkkkkk.....","................","................","................","................"],
  pudding:["................","................","................",".....kkkkkk.....","....kddddddk....","...kkppppppkk...","...kppppppppk...","..kppppppppppk..","..kppppppppppk..",".kkkkkkkkkkkkkk.",".kddddddddddddk.","..kkkkkkkkkkkk..","................","................","................","................"],
  orange:["................","................","........kk......","......kkddk.....","....kkkkkkk.....","...kmmmmmmmk....","..kmpmmmmmmmk...","..kmpmmmmmmmk...","..kmmmmmmmmmk...","...kmmmmmmmk....",".....kkkkk......","................","................","................","................","................"]
};
var FOOD_DEFS=[
  {id:"meal",kind:"meal",nameKey:"pet.food.meal"},
  {id:"snack",kind:"snack",nameKey:"pet.food.snack"}
];
var FOOD_SPECIALS=[
  {id:"dumpling",kind:"meal",season:"winter",weather:"snow",nameKey:"pet.dish.dumpling"},
  {id:"fish",kind:"meal",season:"any",weather:"rain",nameKey:"pet.dish.fish"},
  {id:"riceball",kind:"meal",season:"spring",weather:"sun",nameKey:"pet.dish.riceball"},
  {id:"bun",kind:"meal",season:"any",weather:"wind",nameKey:"pet.dish.bun"},
  {id:"soup",kind:"meal",season:"autumn",weather:"rain",nameKey:"pet.dish.soup"},
  {id:"stew",kind:"meal",season:"winter",weather:"cloud",nameKey:"pet.dish.stew"},
  {id:"cake",kind:"snack",season:"spring",weather:"sun",nameKey:"pet.dish.cake"},
  {id:"chestnut",kind:"snack",season:"autumn",weather:"wind",nameKey:"pet.dish.chestnut"},
  {id:"mooncake",kind:"snack",season:"autumn",weather:"sun",nameKey:"pet.dish.mooncake"},
  {id:"cocoa",kind:"snack",season:"winter",weather:"snow",nameKey:"pet.dish.cocoa"},
  {id:"pudding",kind:"snack",season:"summer",weather:"sun",nameKey:"pet.dish.pudding"},
  {id:"orange",kind:"snack",season:"autumn",weather:"cloud",nameKey:"pet.dish.orange"}
];
FOOD_SPECIALS.forEach(function(d){ FOOD_DEFS.push(d); });

window.LopdaPetSouvKit={
  BASE_ORDER:BASE_ORDER, BASE_DEFS:BASE_DEFS,
  WRAP_LIST:WRAP_LIST, DECO_LIST:DECO_LIST, TONE_LIST:TONE_LIST, STATE_LIST:STATE_LIST,
  cleanRecipe:cleanRecipe, render:render, toPx:toPx,
  FOOD_ICONS:FOOD_ICONS, FOOD_DEFS:FOOD_DEFS, FOOD_SPECIALS:FOOD_SPECIALS,
  _test:{newCanvas:newCanvas, cloneCanvas:cloneCanvas, growPotFrame:growPotFrame}
};
})();
