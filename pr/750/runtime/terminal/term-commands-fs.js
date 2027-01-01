/*
 * Lo-PDA Terminal: the filesystem commands (M3).
 *
 *   LopdaTermCommandsFs.register(registry, {tr}) -> undefined
 *
 * Adds pwd, cd, ls, cat, stat, file and tree. They speak only to ctx.fs (the VFS facade), never to
 * IndexedDB or a provider. A missing filesystem is one clear notice (term.err.nofs); a provider
 * error is term.err.fs with its code and path, exit 1; a wrong argument count is term.err.usage,
 * exit 2. Usage lines are syntax, summaries are strings.js keys, and the stable field names that
 * stat and file print are deliberately not translated.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var TREE_MAX=500, TREE_DEPTH=16;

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
function write(ctx, chunk){
  try{ return Promise.resolve(ctx.stdout.write(chunk)); }catch(e){ return Promise.reject(e); }
}
function text(ctx, value){ return write(ctx, {kind:"text", text:String(value==null ? "" : value)}); }
function writeErr(ctx, value){
  try{
    if(ctx && ctx.stderr && typeof ctx.stderr.write==="function")
      return Promise.resolve(ctx.stderr.write({kind:"text", text:String(value==null ? "" : value)})).then(function(){}, function(){});
  }catch(e){}
  return Promise.resolve();
}
function usage(ctx, tr, line){
  return writeErr(ctx, tr("term.err.usage",{usage:line})+"\n").then(function(){ return 2; });
}
function noFs(ctx, tr){
  return writeErr(ctx, tr("term.err.nofs")+"\n").then(function(){ return 1; });
}
function fsFail(ctx, tr, path, e){
  /* EPIPE means the reader hung up; the executor treats it as a normal early close */
  if(e && e.code==="EPIPE") return Promise.reject(e);
  var code=e && e.code ? String(e.code) : "EIO";
  return writeErr(ctx, tr("term.err.fs",{code:code, path:String(path==null ? "" : path)})+"\n").then(function(){ return 1; });
}
function cwdOf(ctx){ return ctx && ctx.session && typeof ctx.session.cwd==="string" ? ctx.session.cwd : "/"; }
function fsOf(ctx){ return ctx && ctx.fs && typeof ctx.fs.resolve==="function" ? ctx.fs : null; }
function resolveIn(ctx, arg){
  var fs=fsOf(ctx);
  if(!fs) return {ok:false, error:fsError("EINVAL","no filesystem")};
  var r;
  try{ r=fs.resolve(cwdOf(ctx), arg); }
  catch(e){ return {ok:false, error:e}; }
  if(!r || !r.ok) return {ok:false, error:r || fsError("EINVAL","invalid path")};
  return r;
}
function displayName(entry){
  return entry && entry.name!=null ? String(entry.name) : "";
}
function byName(a,b){
  var x=String(a && a.name || ""), y=String(b && b.name || "");
  return x<y ? -1 : x>y ? 1 : 0;
}
function statLine(entry, path){
  var lines=[
    "path: "+(entry && entry.path ? entry.path : path),
    "type: "+(entry && entry.type==="dir" ? "dir" : "file"),
    "size: "+(entry && typeof entry.size==="number" ? entry.size : 0),
    "mtime: "+(entry && typeof entry.mtime==="number" ? entry.mtime : 0),
    "readonly: "+(entry && entry.readonly ? "true" : "false"),
    "provider: "+(entry && entry.provider ? entry.provider : "")
  ];
  return lines.join("\n")+"\n";
}

function register(registry, deps){
  var tr=makeTr(deps);

  registry.add({
    name:"pwd", summary:"term.cmd.pwd.summary", usage:"pwd", input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length) return usage(ctx, tr, "pwd");
      return text(ctx, cwdOf(ctx)+"\n").then(function(){ return 0; });
    }
  });

  registry.add({
    name:"cd", summary:"term.cmd.cd.summary", usage:"cd [dir]", input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length>1) return usage(ctx, tr, "cd [dir]");
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var arg=argv.length ? argv[0] : "/";
      var r=resolveIn(ctx, arg);
      if(!r || !r.ok) return fsFail(ctx, tr, arg, r && (r.error || r));
      return ctx.fs.stat(r.path).then(function(entry){
        if(!entry) throw fsError("ENOENT","no such directory: "+r.path);
        if(entry.type!=="dir") throw fsError("ENOTDIR","not a directory: "+r.path);
        ctx.session.cwd=r.path;
        return 0;
      }).then(function(code){ return code; }, function(e){ return fsFail(ctx, tr, r.path, e); });
    }
  });

  registry.add({
    name:"ls", summary:"term.cmd.ls.summary", usage:"ls [path...]", input:null, output:"text",
    execute:function(argv, ctx){
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var targets=argv.length ? argv : [cwdOf(ctx)];
      var code=0;
      var p=Promise.resolve();
      targets.forEach(function(target){
        p=p.then(function(){
          var r=resolveIn(ctx, target);
          if(!r || !r.ok) return fsFail(ctx, tr, target, r && (r.error || r)).then(function(c){ code=c; });
          return ctx.fs.stat(r.path).then(function(entry){
            if(entry && entry.type==="dir"){
              return ctx.fs.list(r.path).then(function(entries){
                entries=entries.slice().sort(byName);
                if(!entries.length) return 0;
                return text(ctx, entries.map(displayName).join("\n")+"\n").then(function(){ return 0; });
              });
            }
            return text(ctx, displayName({name:entry && entry.name, type:entry && entry.type})+"\n").then(function(){ return 0; });
          }).then(function(c){ if(c) code=c; }, function(e){
            return fsFail(ctx, tr, r.path, e).then(function(c){ code=c; });
          });
        });
      });
      return p.then(function(){ return code; });
    }
  });

  registry.add({
    name:"cat", summary:"term.cmd.cat.summary", usage:"cat [file...]", input:null, output:"text",
    execute:function(argv, ctx){
      if(!argv.length) return usage(ctx, tr, "cat [file...]");
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var code=0;
      var p=Promise.resolve();
      argv.forEach(function(file){
        p=p.then(function(){
          var r=resolveIn(ctx, file);
          if(!r || !r.ok) return fsFail(ctx, tr, file, r && (r.error || r)).then(function(c){ code=c; });
          return ctx.fs.read(r.path).then(function(chunk){
            if(!chunk) throw fsError("ENOENT","no such file: "+r.path);
            return write(ctx, chunk);
          }).then(function(){ return 0; }, function(e){
            return fsFail(ctx, tr, r.path, e).then(function(c){ code=c; });
          });
        });
      });
      return p.then(function(){ return code; });
    }
  });

  registry.add({
    name:"stat", summary:"term.cmd.stat.summary", usage:"stat path", input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length!==1) return usage(ctx, tr, "stat path");
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var r=resolveIn(ctx, argv[0]);
      if(!r || !r.ok) return fsFail(ctx, tr, argv[0], r && (r.error || r));
      return ctx.fs.stat(r.path).then(function(entry){
        if(!entry) throw fsError("ENOENT","no such entry: "+r.path);
        return text(ctx, statLine(entry, r.path)).then(function(){ return 0; });
      }, function(e){ return fsFail(ctx, tr, r.path, e); });
    }
  });

  registry.add({
    name:"file", summary:"term.cmd.file.summary", usage:"file path", input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length!==1) return usage(ctx, tr, "file path");
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var r=resolveIn(ctx, argv[0]);
      if(!r || !r.ok) return fsFail(ctx, tr, argv[0], r && (r.error || r));
      return ctx.fs.stat(r.path).then(function(entry){
        if(!entry) throw fsError("ENOENT","no such entry: "+r.path);
        if(entry.type==="dir") return text(ctx, r.path+": directory\n").then(function(){ return 0; });
        return ctx.fs.read(r.path).then(function(chunk){
          return text(ctx, r.path+": "+(chunk && chunk.kind==="json" ? "JSON data" : "text data")+"\n");
        }).then(function(){ return 0; });
      }, function(e){ return fsFail(ctx, tr, r.path, e); });
    }
  });

  registry.add({
    name:"tree", summary:"term.cmd.tree.summary", usage:"tree [dir]", input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length>1) return usage(ctx, tr, "tree [dir]");
      if(!fsOf(ctx)) return noFs(ctx, tr);
      var arg=argv.length ? argv[0] : cwdOf(ctx);
      var r=resolveIn(ctx, arg);
      if(!r || !r.ok) return fsFail(ctx, tr, arg, r && (r.error || r));
      var shown=0, capped=false;
      function walk(path, depth){
        return ctx.fs.list(path).then(function(entries){
          entries=entries.slice().sort(byName);
          var seq=Promise.resolve();
          entries.forEach(function(entry){
            seq=seq.then(function(){
              if(shown>=TREE_MAX){
                if(capped) return 0;
                capped=true;
                return text(ctx, "...\n").then(function(){ return 0; });
              }
              shown++;
              var indent=""; for(var i=0;i<=depth;i++) indent+="  ";
              return text(ctx, indent+displayName(entry)+"\n").then(function(){
                if(entry.type==="dir" && depth+1<TREE_DEPTH) return walk(entry.path, depth+1);
                return 0;
              });
            });
          });
          return seq;
        });
      }
      return ctx.fs.stat(r.path).then(function(entry){
        if(!entry) throw fsError("ENOENT","no such entry: "+r.path);
        if(entry.type!=="dir") return text(ctx, r.path+"\n").then(function(){ return 0; });
        return text(ctx, r.path+"\n").then(function(){ return walk(r.path, 0); }).then(function(){ return 0; });
      }, function(e){ return fsFail(ctx, tr, r.path, e); });
    }
  });
}

window.LopdaTermCommandsFs={register:register};
})();
