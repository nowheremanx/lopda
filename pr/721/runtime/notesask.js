/*
 * Lo-PDA runtime: 问问 / Ask, asking one's own notes (docs/design/notes-ask.md, decisions.md section 120).
 * Pure functions and one agent run over an env, no DOM and no LP: runtime/apps/notesask.js gives it the notes, the stored
 * fact rows and an ask() down the "notes" AI line; tests/notesask.test.mjs and tools/notes-ask-eval.mjs give it fakes.
 *
 * Not RAG: a person's notes are small. What matters is the quality of the reading, so:
 * - extract: each note, once, becomes a few fact rows {d, t, c, w, tone, q} (day, time, category, what, how it was, the
 *   writer's own words). A row whose quote is not in the note is dropped.
 * - categories: the first time, the model labels freely and one more call groups the labels into at most 12 categories;
 *   from then on rows go only into those (or "other"), so January and March can be compared.
 * - answer: a small agent loop. Each turn the model sends one JSON action (range, facts, count, grep, read, answer) and
 *   this code runs it here. Numbers come from count, which is code. The answer's quotes are checked against the notes:
 *   one that is not there is not shown, and a number that no result gave is marked.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var NT=window.LopdaNoteText;

var BATCH=3000,        /* characters of note text in one extraction call (its rows must fit the answer) */
  NOTE_MAX=6000,       /* a longer note is sent cut to this */
  QUOTE_MAX=40,        /* a quote longer than this keeps its first 40 characters (still the writer's words) */
  WHAT_MAX=20,
  ROWS_NOTE=12,        /* rows one note may give */
  CATS_MAX=12,
  BACK=7,              /* "yesterday" and up to a week back */
  ROUNDS=6,            /* model turns in one answer, the answer included */
  CALLS_MAX=24,        /* extraction calls one question may make */
  POOL=3,              /* extraction calls at once */
  SPAN_MAX=400,        /* days one range may cover */
  ROWS_OUT=150,        /* fact rows in one result */
  READ_MAX=4000,       /* characters of one day's text in a read result */
  GREP_MAX=20,
  CITES_MAX=8,
  HISTORY=4;           /* earlier questions of the same chat sent along */
var TONES=["good","bad","mixed","unclear","neutral"], BY=["day","cat","tone","what"];
var PRIVATE=["私密","private"];
var DAY_RE=/^\d{4}-\d{2}-\d{2}$/;

function str(x){ return typeof x==="string" ? x : ""; }
function chars(s){ return Array.from(str(s)); }
function cut(s,n){ var a=chars(s); return a.length>n ? a.slice(0,n).join("") : str(s); }
function has(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }

/* ---------- days ---------- */
function parseDay(s){
  if(!DAY_RE.test(str(s))) return null;
  var y=+s.slice(0,4), m=+s.slice(5,7), d=+s.slice(8,10), t=new Date(y,m-1,d);
  return t.getFullYear()===y && t.getMonth()===m-1 && t.getDate()===d ? t : null;
}
function addDays(day,k){ var t=parseDay(day); if(!t) return null; t.setDate(t.getDate()+k); return NT.dayKey(t.getTime()); }
function daysBetween(a,b){
  var x=parseDay(a), y=parseDay(b); if(!x || !y) return 0;
  return Math.round((Date.UTC(y.getFullYear(),y.getMonth(),y.getDate())-Date.UTC(x.getFullYear(),x.getMonth(),x.getDate()))/86400000);
}
/* every day from a to b, both included */
function eachDay(a,b){ var out=[], d=a, n=0; while(d && d<=b && n<=SPAN_MAX+1){ out.push(d); d=addDays(d,1); n++; } return out; }
/* "12-03" in a fact row, or "2025-12-03" for another year */
function shortDay(day,today){ return day.slice(0,4)===str(today).slice(0,4) ? day.slice(5) : day; }

/* ---------- which notes take part (design item 3): diaries and the player's own notes. Not quotes from the reader or
   the dictionary, not notes apps wrote, not a note tagged #私密 / #private, not the trash, not an empty note ---------- */
function isPrivate(n){
  var keys=NT.tags(n.body).map(NT.key);
  return PRIVATE.some(function(p){ return keys.indexOf(NT.key(p))>=0; });
}
function askable(n){
  if(!n || n.deleted || !n.id) return false;
  if(NT.quote(n) || NT.appOf(n)) return false;
  if(!str(n.body).trim()) return false;
  return !isPrivate(n);
}
/* the day a note is about: a diary's day, else the day it was made */
function dayOf(n){ return n.day && parseDay(n.day) ? n.day : NT.dayKey(n.created || n.updated || 0); }
function pickNotes(notes,from,to){
  return (notes||[]).filter(function(n){ if(!askable(n)) return false; var d=dayOf(n); return d>=from && d<=to; })
    .sort(function(a,b){ var x=dayOf(a), y=dayOf(b); return x<y?-1:x>y?1:((a.created||a.updated||0)-(b.created||b.updated||0)); });
}
/* the first day anything was written, for the range 全部 */
function firstDay(notes){
  var f="";
  (notes||[]).forEach(function(n){ if(askable(n)){ var d=dayOf(n); if(!f || d<f) f=d; } });
  return f;
}

/* FNV-1a over the UTF-16 units, with the length: a note's text changed since its rows were made */
function hash(s){
  s=str(s);
  var h=0x811c9dc5;
  for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; }
  return ("0000000"+h.toString(16)).slice(-8)+":"+s.length;
}

/* ---------- a quote must be the writer's own words: one piece of the note, compared without case, width or spaces ---------- */
function squash(s){ return NT.fold(str(s)).s.replace(/\s+/g,""); }
function inText(body,q){ var n=squash(q); return !!n && squash(body).indexOf(n)>=0; }

/* ---------- extraction ---------- */
/* notes cut into calls of about BATCH characters; a long note alone, cut to NOTE_MAX */
function batches(notes,max){
  max=max||BATCH;
  var out=[], cur=[], size=0;
  notes.forEach(function(n){
    var len=Math.min(str(n.body).length,NOTE_MAX);
    if(cur.length && size+len>max){ out.push(cur); cur=[]; size=0; }
    cur.push(n); size+=len;
  });
  if(cur.length) out.push(cur);
  return out;
}
function catLines(cats){
  return cats.map(function(c){ return c.id+" = "+c.name+(c.note ? " ("+c.note+")" : ""); }).concat(["other = anything else"]).join("\n");
}
/* one extraction call: [{role, content}]. cats null: the first time, "c" is a free topic label */
function extractMessages(batch,cats,lang){
  var notes=batch.map(function(n,i){
    var body=cut(NT.dropEmoji(n.body),NOTE_MAX);
    return "[n"+(i+1)+"] "+dayOf(n)+(n.day ? " (diary)" : " (note)")+"\n"+body;
  }).join("\n\n");
  var c=cats ? "\"c\": the category id from this list:\n"+catLines(cats)
    : "\"c\": a short topic label of one to four characters (or one or two words) in "+(lang==="en" ? "English" : "Chinese")+", such as "+(lang==="en" ? "health, work, sleep, family" : "身体, 工作, 睡眠, 家人")+". Reuse the same label for the same topic.";
  return [
    {role:"system", content:"You read a person's own notes and diaries and turn each note into short fact rows, so later questions can be answered from them. Reply with JSON only, no other text."},
    {role:"user", content:[
      "For each note, list what is worth remembering about the writer's days: what happened, what they did, how they felt, health and sleep, people, plans. Skip the date line at the top of a diary.",
      "Each row is an object:",
      "\"d\": 0 for the note's own day; -1 when the text says it happened the day before, down to -7.",
      "\"t\": \"HH:MM\" when the text gives the time (a line may start with one), else \"\".",
      c,
      "\"w\": what it is, in a few words of the note's language (at most 20 characters).",
      "\"tone\": how it was for the writer: \"good\", \"bad\", \"mixed\", \"unclear\" (vague words such as 还行, 一般, okay, so-so) or \"neutral\" (a plain fact with no feeling).",
      "\"q\": the writer's own words for it, copied exactly from the note, one unbroken piece of at most 40 characters. Never reword.",
      "At most "+ROWS_NOTE+" rows a note. A note with nothing to record gets [].",
      "Reply: {\"n1\":[{\"d\":0,\"t\":\"\",\"c\":\"...\",\"w\":\"...\",\"tone\":\"...\",\"q\":\"...\"}], \"n2\":[...]} with every note's key.",
      "",
      "Notes:",
      notes
    ].join("\n")}
  ];
}

/* the first JSON object or array in a model's text (fences and a thinking block around it allowed), or null */
function parseJSON(text){
  var s=str(text), i=s.toLowerCase().lastIndexOf("</think");
  if(i>=0) s=s.slice(s.indexOf(">",i)+1);
  var span=firstObject(s,0);
  if(!span || span.open) return null;
  try{ return JSON.parse(s.slice(span.from,span.to)); }catch(e){ return null; }
}
/* the span of the first {...} or [...] from `from` on, counting brackets outside strings: {from, to} or {from, open:true} */
function firstObject(s,from){
  var a=-1, i, c, depth=0, inStr=false, esc=false;
  for(i=from;i<s.length;i++){ c=s.charAt(i); if(c==="{" || c==="["){ a=i; break; } }
  if(a<0) return null;
  for(i=a;i<s.length;i++){
    c=s.charAt(i);
    if(inStr){ if(esc) esc=false; else if(c==="\\") esc=true; else if(c==="\"") inStr=false; continue; }
    if(c==="\"") inStr=true;
    else if(c==="{" || c==="[") depth++;
    else if(c==="}" || c==="]"){ depth--; if(!depth) return {from:a, to:i+1}; }
  }
  return {from:a, open:true};
}

/* one note's rows as the model gave them -> clean rows {d, t, c, w, tone, q}. cats null: "c" is a free label kept as it is;
   else an id not in the list becomes "other". A row with a bad field, or a quote not in the note, is dropped */
function checkRows(list,note,cats){
  var out=[], seen={}, ids={}, base=dayOf(note);
  if(cats) cats.forEach(function(c){ ids[c.id]=true; });
  if(!Array.isArray(list)) return out;
  list.forEach(function(r){
    if(out.length>=ROWS_NOTE || !r || typeof r!=="object") return;
    var d=typeof r.d==="number" ? r.d : r.d==null || r.d==="" ? 0 : +r.d;
    if(!isFinite(d) || Math.floor(d)!==d || d>0 || d<-BACK) return;
    var t=str(r.t).trim(), m=/^(\d{1,2}):(\d{2})$/.exec(t);
    t=m && +m[1]<24 && +m[2]<60 ? (m[1].length<2 ? "0" : "")+t : "";
    var tone=str(r.tone).trim().toLowerCase();
    if(TONES.indexOf(tone)<0) return;
    var w=cut(str(r.w).replace(/\s+/g," ").trim(),WHAT_MAX);
    var q=str(r.q).replace(/\s+/g," ").trim();
    if(!w || !q) return;
    q=cut(q,QUOTE_MAX);
    if(!inText(note.body,q)) return;
    var c=str(r.c).trim();
    if(cats) c=ids[c] ? c : "other";
    else c=cut(c,12) || "other";
    var k=d+"|"+squash(q);
    if(seen[k]) return;
    seen[k]=true;
    out.push({d:addDays(base,d), t:t, c:c, w:w, tone:tone, q:q});
  });
  return out;
}
/* a call's answer -> {noteIndex: rows} for the notes it covered, or null when it cannot be read */
function readExtract(text,batch,cats){
  var j=parseJSON(text);
  if(!j || typeof j!=="object" || Array.isArray(j)) return null;
  var out={}, any=false;
  batch.forEach(function(n,i){
    var list=j["n"+(i+1)];
    if(list===undefined) return;
    any=true;
    out[i]=checkRows(list,n,cats);
  });
  return any ? out : null;
}

/* ---------- categories (design item 4) ---------- */
function clusterMessages(labels,lang){
  var lines=Object.keys(labels).sort(function(a,b){ return labels[b]-labels[a] || (a<b?-1:1); })
    .map(function(l){ return l+" ("+labels[l]+")"; }).join("\n");
  return [
    {role:"system", content:"You sort the topics of a person's notes into a small, stable set of categories. Reply with JSON only."},
    {role:"user", content:[
      "Topic labels from a person's notes, each with how many rows have it:",
      lines,
      "",
      "Group them into at most "+CATS_MAX+" categories that will stay fixed for this person's future notes, so pick broad, lasting ones (health, work, family...), not one-off events.",
      "Each category: \"id\" (2 to 12 lowercase ASCII letters), \"name\" (1 to 6 characters in "+(lang==="en" ? "English, one or two words" : "Chinese")+"), \"note\" (a few words on what goes in it), \"labels\" (the labels above that belong to it).",
      "A label that fits nowhere may be left out; it goes to \"other\".",
      "Reply: {\"cats\":[{\"id\":\"health\",\"name\":\""+(lang==="en" ? "Health" : "身体")+"\",\"note\":\"...\",\"labels\":[\"...\"]}]}"
    ].join("\n")}
  ];
}
/* the answer -> {list:[{id, name, note}], map:{label: id}} or null */
function readCats(text,labels){
  var j=parseJSON(text), list=[], map={}, ids={other:true};
  var cats=j && (Array.isArray(j) ? j : j.cats);
  if(!Array.isArray(cats)) return null;
  cats.forEach(function(c){
    if(list.length>=CATS_MAX || !c || typeof c!=="object") return;
    var id=str(c.id).trim().toLowerCase(), name=cut(str(c.name).trim(),8), note=cut(str(c.note).trim(),40);
    if(!/^[a-z]{2,12}$/.test(id) || ids[id]) id="c"+(list.length+1);
    if(ids[id] || !name) return;
    ids[id]=true;
    list.push({id:id, name:name, note:note});
    (Array.isArray(c.labels) ? c.labels : []).forEach(function(l){ l=str(l).trim(); if(has(labels,l) && !map[l]) map[l]=id; });
  });
  return list.length ? {list:list, map:map} : null;
}
function catName(cats,id){
  for(var i=0;i<(cats||[]).length;i++) if(cats[i].id===id) return cats[i].name;
  return id;
}

/* ---------- the stored rows of one note: {v:1, hash, at, rows} ---------- */
function factDoc(note,rows,now){ return {v:1, hash:hash(note.body), at:now||0, rows:rows}; }
function fresh(doc,note){ return !!(doc && doc.v===1 && doc.hash===hash(note.body) && Array.isArray(doc.rows)); }

/* ---------- the agent's results, from the notes and the rows in the span ---------- */
function spanOf(ctx){
  var notes=pickNotes(ctx.notes,ctx.range.from,ctx.range.to), seen={}, rows=[];
  notes.forEach(function(n){
    seen[dayOf(n)]=true;
    var doc=ctx.facts[n.id];
    if(doc && fresh(doc,n)) doc.rows.forEach(function(r){ if(r.d>=ctx.range.from && r.d<=ctx.range.to) rows.push(r); });
  });
  rows.sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:(a.t<b.t?-1:a.t>b.t?1:0); });
  var all=eachDay(ctx.range.from,ctx.range.to), empty=all.filter(function(d){ return !seen[d]; });
  return {notes:notes, rows:rows, days:all, seen:Object.keys(seen).sort(), empty:empty};
}
function rowLine(r,today){ return shortDay(r.d,today)+(r.t ? " "+r.t : "")+" "+r.c+" "+r.tone+" "+r.w+" 「"+r.q+"」"; }
function filterRows(rows,a){
  return rows.filter(function(r){ return (!a.cat || r.c===a.cat) && (!a.tone || r.tone===a.tone); });
}
function listDays(days,today){
  var s=days.slice(0,60).map(function(d){ return shortDay(d,today); }).join(", ");
  return days.length>60 ? s+" (+"+(days.length-60)+")" : s;
}
function rangeText(ctx,sp){
  var t=[ "Span "+ctx.range.from+" to "+ctx.range.to+": "+sp.days.length+" days, notes on "+sp.seen.length+" of them, "+sp.empty.length+" without any note.",
    "Fact rows in the span: "+sp.rows.length+"." ];
  if(sp.empty.length) t.push("Days without notes (not written, which is not the same as fine): "+listDays(sp.empty,ctx.today));
  if(ctx.unread) t.push(ctx.unread+" notes in the span could not be read into rows; use grep or read for them.");
  return t.join("\n");
}
function factsText(ctx,sp,a){
  var rows=filterRows(sp.rows,a);
  if(!rows.length) return "No fact rows"+(a.cat ? " in "+a.cat : "")+(a.tone ? " with tone "+a.tone : "")+" in the span.";
  var lines=rows.slice(-ROWS_OUT).map(function(r){ return rowLine(r,ctx.today); });
  return (rows.length>ROWS_OUT ? "The last "+ROWS_OUT+" of "+rows.length+" rows:\n" : rows.length+" rows:\n")+lines.join("\n");
}
/* counts made here: the numbers the answer may use */
function countText(ctx,sp,a){
  var rows=filterRows(sp.rows,a), by=BY.indexOf(a.by)>=0 ? a.by : "day", out=[], tally={}, days={};
  rows.forEach(function(r){
    var k=by==="day" ? r.d : by==="cat" ? r.c : by==="tone" ? r.tone : r.w;
    if(!tally[k]) tally[k]={rows:0, days:{}};
    tally[k].rows++; tally[k].days[r.d]=true; days[r.d]=true;
  });
  var nd=Object.keys(days).length;
  out.push("Matching rows: "+rows.length+", on "+nd+" of the "+sp.days.length+" days ("+sp.seen.length+" days have notes, "+sp.empty.length+" have none).");
  var keys=Object.keys(tally);
  if(by==="day") keys.sort();
  else keys.sort(function(x,y){ return tally[y].rows-tally[x].rows || (x<y?-1:1); });
  keys.slice(0,40).forEach(function(k){
    var e=tally[k];
    out.push(by==="day" ? shortDay(k,ctx.today)+": "+e.rows+" rows"
      : k+(by==="cat" ? " ("+catName(ctx.cats,k)+")" : "")+": "+e.rows+" rows on "+Object.keys(e.days).length+" days");
  });
  if(keys.length>40) out.push("(+"+(keys.length-40)+" more)");
  return out.join("\n");
}
function grepText(ctx,sp,a){
  var q=str(a.q).trim().slice(0,40), hits=[];
  if(!q) return "grep needs \"q\".";
  sp.notes.forEach(function(n){
    if(hits.length>=GREP_MAX) return;
    var h=NT.search(n.body,q);
    if(h) hits.push(shortDay(dayOf(n),ctx.today)+": "+(h.lead?"…":"")+h.before+h.hit+h.after+(h.tail?"…":""));
  });
  return hits.length ? hits.length+" notes mention \""+q+"\""+(hits.length>=GREP_MAX ? " (the first "+GREP_MAX+")" : "")+":\n"+hits.join("\n") : "No note in the span mentions \""+q+"\".";
}
function readText(ctx,a){
  var d=str(a.day);
  if(!parseDay(d)) return "read needs \"day\" as YYYY-MM-DD.";
  var notes=pickNotes(ctx.notes,d,d);
  if(!notes.length) return d+": no notes that day.";
  var t=notes.map(function(n){ return NT.dropEmoji(n.body); }).join("\n\n---\n\n");
  return d+":\n"+cut(t,READ_MAX)+(chars(t).length>READ_MAX ? "\n(cut)" : "");
}

/* ---------- the model's turn: one JSON action first, and for "answer" the answer's text after it ---------- */
/* text so far -> {act, rest, open}: act the parsed action or null, rest the text after it (the answer as it streams),
   open while the action is not closed yet */
function splitTurn(text){
  var s=str(text), i=s.toLowerCase().lastIndexOf("</think");
  if(i>=0){ var g=s.indexOf(">",i); s=g>=0 ? s.slice(g+1) : ""; }
  var lead=/^\s*(```[a-zA-Z]*\s*)?/.exec(s)[0], from=lead.length;
  if(s.charAt(from)!=="{") return {act:null, rest:s.slice(from), open:!s.slice(from).trim()};
  var span=firstObject(s,from);
  if(!span || span.open) return {act:null, rest:"", open:true};
  var act=null;
  try{ act=JSON.parse(s.slice(span.from,span.to)); }catch(e){ act=null; }
  var rest=s.slice(span.to).replace(/^\s*```\s*/,"").replace(/\s*```\s*$/,"");
  if(act && typeof act.text==="string" && !rest.trim()) rest=act.text;
  return {act:act && typeof act==="object" && !Array.isArray(act) ? act : null, rest:rest.replace(/^\s+/,""), open:false};
}

function weekday(day,lang){
  var t=parseDay(day); if(!t) return "";
  return (lang==="en" ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] : ["周日","周一","周二","周三","周四","周五","周六"])[t.getDay()];
}
function systemPrompt(ctx,sp){
  return [
    "You answer a person's questions about their own notes and diaries, on a small handheld with a small screen.",
    "Today is "+ctx.today+" ("+weekday(ctx.today,"en")+"). The person picked the span "+ctx.range.from+" to "+ctx.range.to+".",
    "",
    "Each turn, reply with exactly one action as JSON, first thing, nothing before it:",
    "{\"do\":\"range\",\"from\":\"YYYY-MM-DD\",\"to\":\"YYYY-MM-DD\"}  another span of days (at most "+SPAN_MAX+"); its notes are read into fact rows",
    "{\"do\":\"facts\",\"cat\":\"id\",\"tone\":\"bad\"}  the fact rows in the span; cat and tone are optional filters",
    "{\"do\":\"count\",\"by\":\"day|cat|tone|what\",\"cat\":\"id\",\"tone\":\"bad\"}  counts made by code",
    "{\"do\":\"grep\",\"q\":\"words\"}  search the note texts in the span, for anything the rows may have missed",
    "{\"do\":\"read\",\"day\":\"YYYY-MM-DD\"}  the full text of that day's notes",
    "{\"do\":\"answer\",\"cites\":[{\"day\":\"YYYY-MM-DD\",\"quote\":\"...\"}]}  then, after that JSON line, the answer itself",
    "",
    "A fact row reads: day, time if any, category id, tone (good, bad, mixed, unclear, neutral), what, and the writer's words in 「」.",
    "Categories: "+(ctx.cats && ctx.cats.length ? ctx.cats.map(function(c){ return c.id+" = "+c.name; }).join(", ")+", other" : "free labels (none fixed yet)")+".",
    "",
    "Rules:",
    "- Every number in the answer must come from a count or range result. Do not add up or work out numbers yourself.",
    "- A day without notes is \"not written\", never \"fine\". When it matters, say how many days had no notes.",
    "- \"unclear\" rows (还行, 一般) are neither good nor bad; keep them apart.",
    "- Each cite's quote is copied exactly from a fact row's 「」 or a note's text, with its day. Give 1 to 6 cites when the notes back the answer.",
    "- At most "+(ROUNDS-1)+" actions before the answer. Use only what the results say; if the notes do not say, say so.",
    "- The answer: short and plain, a few sentences or a short list, in the language of the question. No headings, no tables, no markdown.",
    "",
    "The span now: "+rangeText(ctx,sp)
  ].join("\n");
}

/* numbers in the answer that no result gave (dates and times taken out first); [] when all are known */
var DATE_PARTS=[/\d{4}-\d{1,2}-\d{1,2}/g, /\d{1,2}-\d{1,2}/g, /\d{1,2}\/\d{1,2}/g, /\d{1,2}:\d{2}/g, /\d{4}\s*年/g, /\d{1,2}\s*月\s*\d{1,2}\s*[日号]?/g, /\d{1,2}\s*月/g, /\d{1,2}\s*[日号]/g,
  /(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{1,2}/gi];
function numbersIn(s){ var m=str(s).match(/\d+(\.\d+)?/g); return m || []; }
function strayNumbers(text,known){
  var s=str(text), ok={}, out=[];
  DATE_PARTS.forEach(function(re){ s=s.replace(re," "); });
  known.forEach(function(k){ numbersIn(k).forEach(function(n){ ok[+n]=true; }); });
  numbersIn(s).forEach(function(n){ if(!ok[+n] && out.indexOf(n)<0) out.push(n); });
  return out;
}
/* the answer's cites -> those found in a note of that day: [{day, quote, id}] */
function checkCites(cites,ctx){
  var ok=[], seen={}, given=0;
  (Array.isArray(cites) ? cites : []).forEach(function(c){
    if(!c || typeof c!=="object") return;
    given++;
    var d=str(c.day), q=str(c.quote).replace(/\s+/g," ").trim();
    if(!parseDay(d) || !q || ok.length>=CITES_MAX) return;
    var hit=null;
    pickNotes(ctx.notes,d,d).forEach(function(n){ if(!hit && inText(n.body,q)) hit=n; });
    /* a row's day may be the day before its note ("昨天…"): look in the next week's notes too */
    if(!hit) pickNotes(ctx.notes,d,addDays(d,BACK)).forEach(function(n){
      var doc=ctx.facts[n.id];
      if(!hit && doc && doc.rows.some(function(r){ return r.d===d && squash(r.q)===squash(q); }) && inText(n.body,q)) hit=n;
    });
    var k=d+"|"+squash(q);
    if(!hit || seen[k]) return;
    seen[k]=true;
    ok.push({day:d, quote:q, id:hit.id});
  });
  ok.sort(function(a,b){ return a.day<b.day?-1:a.day>b.day?1:0; });
  return {cites:ok, given:given, dropped:given-ok.length};
}

/* ---------- one question, start to end ----------
   env: {
     ask(messages, {kind:"extract"|"cats"|"agent", onText}) -> Promise of the whole text, with .stop()
     notes: every note (as in S.notes), facts: {noteId: doc} as stored, cats: [{id, name, note}] or null,
     saveFacts(id, doc), dropFacts(id), saveCats(list): the store (may return promises; not waited on),
     today: "YYYY-MM-DD", lang: "zh" | "en", now(): ms,
     step(steps): the steps so far, after every change, text(answer): the answer as it streams
   }
   o: {q, from, to, history:[{q, a}]}
   -> Promise of {text, cites, dropped, stray, warn, seen, empty, checked, unread, rounds, range}, with .stop() */
function run(env,o){
  var stopped=false, cur=null, steps=[], known=[str(o.q)], rounds=0, nudged=false;
  var ctx={notes:env.notes||[], facts:env.facts||{}, cats:env.cats || null, today:env.today, range:{from:o.from, to:o.to}, unread:0, calls:0, failed:{}};
  function stopErr(){ var e=new Error("stopped"); e.code="stopped"; return e; }
  function ask(messages,kind,onText){
    if(stopped) return Promise.reject(stopErr());
    var p=env.ask(messages,{kind:kind, onText:onText});
    cur=p;
    return p.then(function(t){ if(stopped) throw stopErr(); return t; });
  }
  function step(s){ s.done=false; steps.push(s); emit(); return s; }
  function emit(){ if(env.step) env.step(steps.map(function(s){ var c={}, k; for(k in s) c[k]=s[k]; return c; })); }
  function done(s,extra){ for(var k in extra||{}) s[k]=extra[k]; s.done=true; emit(); }

  /* read the notes of a span into rows: the ones with no rows yet or whose text changed */
  function ensure(){
    var notes=pickNotes(ctx.notes,ctx.range.from,ctx.range.to);
    var need=notes.filter(function(n){ return !fresh(ctx.facts[n.id],n) && !ctx.failed[n.id]; });
    if(!need.length) return Promise.resolve();
    var loose=!ctx.cats, groups=batches(need), left=Math.max(0,CALLS_MAX-ctx.calls);
    if(groups.length>left){
      groups.slice(left).forEach(function(g){ g.forEach(function(n){ ctx.failed[n.id]=true; ctx.unread++; }); });
      groups=groups.slice(0,left);
    }
    if(!groups.length) return Promise.resolve();
    var s=step({k:"extract", n:need.length, got:0}), fresh_={}, next=0, ok=0, lastErr=null;
    function one(g){
      ctx.calls++;
      return ask(extractMessages(g,loose ? null : ctx.cats,env.lang),"extract").then(function(t){
        var r=readExtract(t,g,loose ? null : ctx.cats);
        if(r) return r;
        /* a bad answer is asked once more */
        ctx.calls++;
        return ask(extractMessages(g,loose ? null : ctx.cats,env.lang),"extract").then(function(t2){ return readExtract(t2,g,loose ? null : ctx.cats); });
      },function(e){ if(e && e.code==="stopped") throw e; lastErr=e; return null; }).then(function(r){
        if(r) ok++;
        g.forEach(function(n,i){
          if(r && r[i]) fresh_[n.id]={n:n, rows:r[i]};
          else { ctx.failed[n.id]=true; ctx.unread++; }
        });
        s.got+=g.length; emit();
      });
    }
    function worker(){ if(next>=groups.length) return Promise.resolve(); var g=groups[next++]; return one(g).then(worker); }
    var pool=[]; for(var i=0;i<Math.min(POOL,groups.length);i++) pool.push(worker());
    return Promise.all(pool).then(function(){
      /* the line itself failed (no key, offline, out of credit): that is the answer, not a question with no notes */
      if(!ok && lastErr) throw lastErr;
      done(s);
      if(!loose) return keep(fresh_);
      return cluster(fresh_);
    });
  }
  function keep(got){
    Object.keys(got).forEach(function(id){
      var doc=factDoc(got[id].n,got[id].rows,env.now ? env.now() : 0);
      ctx.facts[id]=doc;
      if(env.saveFacts) env.saveFacts(id,doc);
    });
  }
  /* the first time: the free labels grouped into categories, the rows moved onto them, then everything stored */
  function cluster(got){
    var labels={};
    Object.keys(got).forEach(function(id){ got[id].rows.forEach(function(r){ labels[r.c]=(labels[r.c]||0)+1; }); });
    if(!Object.keys(labels).length){ keep(got); return; }
    var s=step({k:"cats"});
    var msgs=clusterMessages(labels,env.lang);
    return ask(msgs,"cats").then(function(t){
      var c=readCats(t,labels);
      if(c) return c;
      return ask(msgs,"cats").then(function(t2){ return readCats(t2,labels); });
    },function(e){ if(e && e.code==="stopped") throw e; return null; }).then(function(c){
      if(!c){
        /* no categories this time: the rows serve this question with their free labels and are not kept, so the next
           question tries again */
        Object.keys(got).forEach(function(id){ ctx.facts[id]=factDoc(got[id].n,got[id].rows,0); });
        done(s,{n:0});
        return;
      }
      Object.keys(got).forEach(function(id){ got[id].rows.forEach(function(r){ r.c=c.map[r.c] || "other"; }); });
      ctx.cats=c.list;
      if(env.saveCats) env.saveCats(c.list);
      keep(got);
      done(s,{n:c.list.length});
    });
  }

  function exec(a){
    var d=str(a["do"]), sp, s, t;
    if(d==="range"){
      var f=str(a.from), to=str(a.to);
      if(!parseDay(f) || !parseDay(to)) return Promise.resolve("range needs from and to as YYYY-MM-DD.");
      if(to>ctx.today) to=ctx.today;
      if(f>to){ var x=f; f=to; to=x; }
      if(daysBetween(f,to)>SPAN_MAX) f=addDays(to,-SPAN_MAX);
      ctx.range={from:f, to:to};
      s=step({k:"range", from:f, to:to});
      return ensure().then(function(){ sp=spanOf(ctx); t=rangeText(ctx,sp); done(s,{days:sp.seen.length}); return t; });
    }
    sp=spanOf(ctx);
    if(d==="facts"){ s=step({k:"facts", cat:str(a.cat), name:catName(ctx.cats,str(a.cat)), tone:str(a.tone)}); t=factsText(ctx,sp,{cat:str(a.cat), tone:str(a.tone)}); }
    else if(d==="count"){ s=step({k:"count", cat:str(a.cat), name:catName(ctx.cats,str(a.cat)), by:str(a.by)}); t=countText(ctx,sp,{cat:str(a.cat), tone:str(a.tone), by:str(a.by)}); }
    else if(d==="grep"){ s=step({k:"grep", q:str(a.q).slice(0,20)}); t=grepText(ctx,sp,a); }
    else if(d==="read"){ s=step({k:"read", day:str(a.day)}); t=readText(ctx,a); }
    else return Promise.resolve("Unknown action \""+d+"\". Use range, facts, count, grep, read or answer.");
    done(s);
    return Promise.resolve(t);
  }

  function base(){
    var sp=spanOf(ctx), m=[{role:"system", content:systemPrompt(ctx,sp)}];
    (o.history||[]).slice(-HISTORY).forEach(function(h){
      m.push({role:"user", content:str(h.q)});
      m.push({role:"assistant", content:"{\"do\":\"answer\",\"cites\":[]}\n"+str(h.a)});
    });
    m.push({role:"user", content:str(o.q)});
    return m;
  }
  var trace=[];
  function turn(){
    rounds++;
    var last=rounds>=ROUNDS, m=base().concat(trace);
    if(last) m.push({role:"user", content:"That was the last action. Answer now: {\"do\":\"answer\",\"cites\":[...]} and then the answer."});
    var streaming=false;
    return ask(m,"agent",function(piece,all){
      var sp=splitTurn(all);
      if(sp.act && sp.act["do"]==="answer"){ streaming=true; if(env.text) env.text(sp.rest); }
    }).then(function(t){
      var sp=splitTurn(t), a=sp.act;
      if(a && a["do"]==="answer") return finish(a,sp.rest);
      /* plain text with no action: taken as the answer, with nothing to back it */
      if(!a && sp.rest.trim() && (last || nudged)) return finish({cites:[]},sp.rest);
      if(!a){
        if(last) return finish({cites:[]},"");
        nudged=true;
        trace.push({role:"assistant", content:str(t).slice(0,400)});
        trace.push({role:"user", content:"Reply with one JSON action first, such as {\"do\":\"facts\"} or {\"do\":\"answer\",\"cites\":[]}."});
        return turn();
      }
      if(last) return finish({cites:[]},sp.rest);
      return exec(a).then(function(res){
        known.push(res);
        trace.push({role:"assistant", content:JSON.stringify(a)});
        trace.push({role:"user", content:"Result:\n"+res});
        return turn();
      });
    });
  }
  function finish(a,text){
    text=str(text).trim();
    if(env.text) env.text(text);
    var s=step({k:"check", n:Array.isArray(a.cites) ? a.cites.length : 0});
    var c=checkCites(a.cites,ctx), sp=spanOf(ctx);
    known.push(rangeText(ctx,sp));
    c.cites.forEach(function(x){ known.push(x.quote); });
    var stray=strayNumbers(text,known);
    done(s,{ok:c.cites.length});
    return {text:text, cites:c.cites, dropped:c.dropped, stray:stray,
      warn:c.given>0 && !c.cites.length ? "nocite" : "",
      seen:sp.seen.length, empty:sp.empty.length, checked:c.cites.length, unread:ctx.unread, rounds:rounds,
      range:{from:ctx.range.from, to:ctx.range.to}, cats:ctx.cats, steps:steps};
  }

  var p=Promise.resolve().then(function(){
    if(!parseDay(ctx.range.from) || !parseDay(ctx.range.to)) throw new Error("bad range");
    return ensure();
  }).then(turn);
  var out=p.then(null,function(e){ if(stopped){ throw stopErr(); } throw e; });
  out.stop=function(){ stopped=true; if(cur && cur.stop) try{ cur.stop(); }catch(e){} };
  return out;
}

/* the span for a range choice: "7" | "30" | "year" | "all" */
function span(k,today,notes){
  if(k==="7") return {from:addDays(today,-6), to:today};
  if(k==="year") return {from:today.slice(0,4)+"-01-01", to:today};
  if(k==="all"){ var f=firstDay(notes) || today; if(daysBetween(f,today)>SPAN_MAX) f=addDays(today,-SPAN_MAX); return {from:f, to:today}; }
  return {from:addDays(today,-29), to:today};
}

/* the chats kept (design: the last 30): ids to drop, oldest first, from [{id, at}] */
function prune(list,keep){
  return list.slice().sort(function(a,b){ return (b.at||0)-(a.at||0); }).slice(keep).map(function(c){ return c.id; });
}

window.LopdaNotesAsk={run:run, span:span, prune:prune, askable:askable, isPrivate:isPrivate, dayOf:dayOf, pickNotes:pickNotes, firstDay:firstDay,
  hash:hash, inText:inText, batches:batches, extractMessages:extractMessages, readExtract:readExtract, checkRows:checkRows,
  clusterMessages:clusterMessages, readCats:readCats, parseJSON:parseJSON, splitTurn:splitTurn, checkCites:checkCites,
  strayNumbers:strayNumbers, countText:countText, factsText:factsText, rangeText:rangeText, spanOf:spanOf, systemPrompt:systemPrompt,
  addDays:addDays, factDoc:factDoc, fresh:fresh, catName:catName,
  ROUNDS:ROUNDS, CALLS_MAX:CALLS_MAX, CATS_MAX:CATS_MAX, QUOTE_MAX:QUOTE_MAX, TONES:TONES};
})();
