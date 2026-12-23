/*
 * Lo-PDA Terminal: the first commands (M1): help, clear, echo.
 *
 * They register through the shared registry, so `help` lists whatever else is registered. All words
 * come from runtime/strings.js; a command's summary is a key there.
 *
 *   LopdaTermCommandsBasic.register(registry, {tr}) -> undefined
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

function register(registry, deps){
  var tr=makeTr(deps);

  function write(ctx, chunk){
    try{ return Promise.resolve(ctx.stdout.write(chunk)); }
    catch(e){ return Promise.reject(e); }
  }
  function writeErr(ctx, value){
    try{
      if(ctx && ctx.stderr && typeof ctx.stderr.write==="function")
        return Promise.resolve(ctx.stderr.write({kind:"text", text:String(value==null ? "" : value)}))
          .then(function(){}, function(){});
    }catch(e){}
    return Promise.resolve();
  }
  function usage(ctx, line){
    return writeErr(ctx, tr("term.err.usage",{usage:line})+"\n").then(function(){ return 2; });
  }
  function byName(a, b){
    var x=String(a && a.name || ""), y=String(b && b.name || "");
    return x<y ? -1 : x>y ? 1 : 0;
  }

  registry.add({
    name:"help",
    summary:"term.cmd.help.summary",
    usage:"help [command]",
    input:null,
    output:"text",
    execute:function(argv, ctx){
      if(argv.length>1) return usage(ctx, "help [command]");
      if(argv.length===1){
        var name=String(argv[0]);
        var spec=ctx.registry && typeof ctx.registry.get==="function" ? ctx.registry.get(name) : null;
        if(!spec)
          return writeErr(ctx, tr("term.err.notfound",{name:name})+"\n").then(function(){ return 1; });
        return write(ctx, {kind:"text",
          text:String(spec.name)+"\n  "+tr(spec.summary || "")+"\n  "+String(spec.usage || "")+"\n"})
          .then(function(){ return 0; });
      }
      var p=write(ctx, {kind:"text", text:tr("term.help.title")+"\n"});
      ctx.registry.list().slice().sort(byName).forEach(function(spec){
        p=p.then(function(){
          return write(ctx, {kind:"text", text:spec.name+"  "+tr(spec.summary)+"\n"});
        });
      });
      return p.then(function(){ return 0; });
    }
  });

  registry.add({
    name:"clear",
    summary:"term.cmd.clear.summary",
    usage:"clear",
    input:null,
    output:"text",
    execute:function(argv, ctx){
      if(ctx.session && typeof ctx.session.clear==="function") ctx.session.clear();
      return Promise.resolve(0);
    }
  });

  registry.add({
    name:"echo",
    summary:"term.cmd.echo.summary",
    usage:"echo [text...]",
    input:null,
    output:"text",
    execute:function(argv, ctx){
      return Promise.resolve(ctx.stdout.write({kind:"text", text:argv.join(" ")+"\n"})).then(function(){ return 0; });
    }
  });
}

window.LopdaTermCommandsBasic={register:register};
})();
