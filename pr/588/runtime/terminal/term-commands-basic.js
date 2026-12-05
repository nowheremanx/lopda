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

  registry.add({
    name:"help",
    summary:"term.cmd.help.summary",
    usage:"help",
    input:null,
    output:"text",
    execute:function(argv, ctx){
      var p=ctx.stdout.write({kind:"text", text:tr("term.help.title")+"\n"});
      ctx.registry.list().forEach(function(spec){
        p=p.then(function(){
          return ctx.stdout.write({kind:"text", text:spec.name+"  "+tr(spec.summary)+"\n"});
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
