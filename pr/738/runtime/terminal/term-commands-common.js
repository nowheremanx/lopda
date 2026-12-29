/*
 * Lo-PDA Terminal: helpers shared by the utility commands (M4).
 *
 *   window.LopdaTermCommandsCommon = {
 *     makeTr, write, text, lines, writeErr, usage, optionErr, noFs, fsFail, fail,
 *     cwdOf, fsOf, resolveIn, readFileText, readText, readLines, chunkText, chunkLines,
 *     utf8Bytes, parseOptions, sortByName
 *   }
 *
 * Nothing here touches the DOM, storage or the network. A chunk is the frozen stream shape
 * ({kind:"text"|"lines"|"json"}); chunkText/chunkLines make the same conversions as
 * LopdaTermStream.reader.text()/lines(), so a command that reads a file and a command that reads a
 * pipe agree.
 *
 * readText(ctx, files, usage) and readLines(ctx, files, usage) read the file arguments (each one
 * resolved against session.cwd through ctx.fs.resolve) or the pipeline's stdin. With neither they
 * reject an error with code "USAGE" that fail() turns into term.err.usage and exit 2; a missing
 * filesystem rejects "NOFS", a provider error keeps its code and path.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function fallbackTr(key, vars){
  return String(key).replace(/\{(\w+)\}/g,function(m,k){ return vars && vars[k]!=null ? String(vars[k]) : ""; });
}
function makeTr(deps){
  if(deps && typeof deps.tr==="function") return deps.tr;
  var lp=window.LP;
  if(lp && typeof lp.tr==="function") return lp.tr;
  return fallbackTr;
}

function fsError(code, message){
  var e=new Error(message || code);
  e.code=code;
  return e;
}
function usageError(usage){
  var e=new Error("usage");
  e.code="USAGE";
  e.usage=usage==null ? "" : String(usage);
  return e;
}
function noFsError(){
  var e=new Error("no filesystem");
  e.code="NOFS";
  return e;
}
/* a provider error carries the path the player typed or the resolved one; the shell prints both */
function annotate(e, path){
  if(e && typeof e==="object"){
    try{ if(e.path==null) e.path=path; }catch(x){}
    if(!e.code) e.code="EIO";
    return e;
  }
  var out=fsError("EIO", e==null ? "error" : String(e));
  out.path=path;
  return out;
}

/* ---------- writing ---------- */
function write(ctx, chunk){
  try{ return Promise.resolve(ctx.stdout.write(chunk)); }catch(e){ return Promise.reject(e); }
}
function text(ctx, value){
  return write(ctx, {kind:"text", text:String(value==null ? "" : value)});
}
function lines(ctx, arr){
  var out=[], i;
  arr=arr || [];
  for(i=0;i<arr.length;i++) out.push(String(arr[i]==null ? "" : arr[i]));
  /* no lines means no chunk: an empty lines chunk would read as one blank line downstream */
  if(!out.length) return Promise.resolve();
  return write(ctx, {kind:"lines", lines:out});
}
/* stderr is best effort: a broken error writer must not hide the exit code */
function writeErr(ctx, value){
  try{
    if(ctx && ctx.stderr && typeof ctx.stderr.write==="function")
      return Promise.resolve(ctx.stderr.write({kind:"text", text:String(value==null ? "" : value)})).then(function(){}, function(){});
  }catch(e){}
  return Promise.resolve();
}

/* ---------- the standard failures ---------- */
function usage(ctx, tr, line){
  return writeErr(ctx, tr("term.err.usage",{usage:line})+"\n").then(function(){ return 2; });
}
function optionErr(ctx, tr, option){
  return writeErr(ctx, tr("term.err.option",{option:option})+"\n").then(function(){ return 2; });
}
function noFs(ctx, tr){
  return writeErr(ctx, tr("term.err.nofs")+"\n").then(function(){ return 1; });
}
function fsFail(ctx, tr, path, e){
  /* a closed reader is the pipeline hanging up, not a filesystem failure: let EPIPE reject so the
     executor treats it as a silent early close */
  if(e && e.code==="EPIPE") return Promise.reject(e);
  var code=e && e.code ? String(e.code) : "EIO";
  return writeErr(ctx, tr("term.err.fs",{code:code, path:String(path==null ? "" : path)})+"\n").then(function(){ return 1; });
}
/* turn a readText/readLines rejection into the command's exit code */
function fail(ctx, tr, e){
  if(e && e.code==="EPIPE") return Promise.reject(e);
  if(e && e.code==="USAGE") return usage(ctx, tr, e.usage);
  if(e && e.code==="NOFS") return noFs(ctx, tr);
  return fsFail(ctx, tr, e && e.path, e);
}

/* ---------- paths ---------- */
function cwdOf(ctx){
  return ctx && ctx.session && typeof ctx.session.cwd==="string" ? ctx.session.cwd : "/";
}
function fsOf(ctx){
  return ctx && ctx.fs && typeof ctx.fs.resolve==="function" ? ctx.fs : null;
}
function resolveIn(ctx, arg){
  var fs=fsOf(ctx);
  if(!fs) return {ok:false, error:fsError("EINVAL","no filesystem")};
  var r;
  try{ r=fs.resolve(cwdOf(ctx), arg); }
  catch(e){ return {ok:false, error:e}; }
  if(!r || r.ok!==true) return {ok:false, error:r || fsError("EINVAL","invalid path")};
  return r;
}
function resolvedError(r, arg){
  return annotate(r && r.error ? r.error : r, arg);
}

/* ---------- chunks ---------- */
function chunkText(chunk){
  var i, out="";
  if(!chunk) return "";
  if(chunk.kind==="text") return String(chunk.text==null ? "" : chunk.text);
  if(chunk.kind==="lines"){
    if(!chunk.lines) return "";
    for(i=0;i<chunk.lines.length;i++) out+=String(chunk.lines[i]==null ? "" : chunk.lines[i])+"\n";
    return out;
  }
  if(chunk.kind==="json"){
    try{
      var s=JSON.stringify(chunk.value);
      return s==null ? "null" : s;
    }catch(e){ return ""; }
  }
  return "";
}
function chunkLines(chunk){
  var out=[], i, parts;
  if(!chunk) return out;
  if(chunk.kind==="text"){
    parts=String(chunk.text==null ? "" : chunk.text).split("\n");
    if(parts.length && parts[parts.length-1]==="") parts.pop();
    for(i=0;i<parts.length;i++) out.push(parts[i]);
    return out;
  }
  if(chunk.kind==="lines"){
    if(!chunk.lines) return out;
    for(i=0;i<chunk.lines.length;i++) out.push(String(chunk.lines[i]==null ? "" : chunk.lines[i]));
    return out;
  }
  if(chunk.kind==="json"){
    try{
      var s=JSON.stringify(chunk.value);
      out.push(s==null ? "null" : s);
    }catch(e){ out.push("null"); }
  }
  return out;
}

/* ---------- input ---------- */
function readFileText(ctx, file){
  if(!fsOf(ctx)) return Promise.reject(noFsError());
  var r=resolveIn(ctx, file);
  if(!r || r.ok!==true) return Promise.reject(resolvedError(r, file));
  return Promise.resolve().then(function(){ return ctx.fs.read(r.path); }).then(function(chunk){
    if(chunk==null) throw annotate(fsError("ENOENT","no such file: "+r.path), r.path);
    return chunkText(chunk);
  }, function(e){
    throw annotate(e, r.path);
  });
}
function readerText(reader){
  if(reader && typeof reader.text==="function") return Promise.resolve(reader.text());
  var out="";
  function step(){
    return Promise.resolve(reader.read()).then(function(chunk){
      if(chunk===null || chunk===undefined) return out;
      out+=chunkText(chunk);
      return step();
    });
  }
  return step();
}
function readerLines(reader){
  if(reader && typeof reader.lines==="function") return Promise.resolve(reader.lines());
  var out=[];
  function step(){
    return Promise.resolve(reader.read()).then(function(chunk){
      if(chunk===null || chunk===undefined) return out;
      out=out.concat(chunkLines(chunk));
      return step();
    });
  }
  return step();
}
function readText(ctx, files, usageLine){
  files=files || [];
  if(files.length){
    if(!fsOf(ctx)) return Promise.reject(noFsError());
    var p=Promise.resolve("");
    files.forEach(function(file){
      p=p.then(function(out){
        return readFileText(ctx, file).then(function(s){ return out+s; });
      });
    });
    return p;
  }
  if(ctx && ctx.stdin) return readerText(ctx.stdin);
  return Promise.reject(usageError(usageLine));
}
function readLines(ctx, files, usageLine){
  files=files || [];
  if(files.length){
    if(!fsOf(ctx)) return Promise.reject(noFsError());
    var p=Promise.resolve([]);
    files.forEach(function(file){
      p=p.then(function(all){
        return readFileText(ctx, file).then(function(s){
          return all.concat(chunkLines({kind:"text", text:s}));
        });
      });
    });
    return p;
  }
  if(ctx && ctx.stdin) return readerLines(ctx.stdin);
  return Promise.reject(usageError(usageLine));
}

/* ---------- small shared pieces ---------- */
/* UTF-8 byte length of a string: wc -c counts bytes, not UTF-16 code units */
function utf8Bytes(str){
  var s=String(str==null ? "" : str), n=0, i, c, d;
  for(i=0;i<s.length;i++){
    c=s.charCodeAt(i);
    if(c<0x80) n+=1;
    else if(c<0x800) n+=2;
    else if(c>=0xD800 && c<=0xDBFF && i+1<s.length){
      d=s.charCodeAt(i+1);
      if(d>=0xDC00 && d<=0xDFFF){ n+=4; i++; }
      else n+=3;
    }else n+=3;
  }
  return n;
}
/* short options only: -i true flags, -n 5 or -n5 values, -- ends them. Unknown -> {ok:false} */
function parseOptions(argv, spec){
  spec=spec || {};
  var flags=spec.flags || {}, values=spec.values || {};
  var opts={}, rest=[], i, j, a, c, v;
  for(i=0;i<argv.length;i++){
    a=String(argv[i]);
    if(a==="--"){
      for(j=i+1;j<argv.length;j++) rest.push(argv[j]);
      break;
    }
    if(a.length>1 && a.charAt(0)==="-"){
      if(a.charAt(1)==="-" ) return {ok:false, error:{code:"option", option:a}};
      for(j=1;j<a.length;j++){
        c=a.charAt(j);
        if(flags[c]){ opts[c]=true; continue; }
        if(values[c]){
          v=a.slice(j+1);
          if(!v){
            i++;
            if(i>=argv.length) return {ok:false, error:{code:"option", option:a}};
            v=String(argv[i]);
          }
          opts[c]=v;
          j=a.length;
          break;
        }
        return {ok:false, error:{code:"option", option:"-"+c}};
      }
      continue;
    }
    rest.push(argv[i]);
  }
  return {ok:true, opts:opts, rest:rest};
}
function sortByName(rows){
  return (rows || []).slice().sort(function(a,b){
    var x=String(a && a.name!=null ? a.name : a), y=String(b && b.name!=null ? b.name : b);
    return x<y ? -1 : x>y ? 1 : 0;
  });
}

window.LopdaTermCommandsCommon={
  makeTr:makeTr,
  write:write, text:text, lines:lines, writeErr:writeErr,
  usage:usage, optionErr:optionErr, noFs:noFs, fsFail:fsFail, fail:fail,
  cwdOf:cwdOf, fsOf:fsOf, resolveIn:resolveIn,
  readFileText:readFileText, readText:readText, readLines:readLines,
  chunkText:chunkText, chunkLines:chunkLines,
  utf8Bytes:utf8Bytes, parseOptions:parseOptions, sortByName:sortByName
};
})();
