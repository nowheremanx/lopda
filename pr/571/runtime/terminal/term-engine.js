/*
 * Lo-PDA Terminal: the command engine (M1).
 *
 * The frozen facade the UI calls. M1's inside is deliberately tiny: trim the line, split it on
 * whitespace (quotes and shell metacharacters are literal), look the command up and run it with the
 * full ctx. M2 replaces this inside with the lexer, parser and executor; the facade, the registry
 * spec, the ctx shape and the UI stay the same.
 *
 *   create({registry, session, fs, sys, tr}) -> {run(line, io), abort(why)}
 *   run(line, io) -> Promise<{code, aborted}>; io = {out:Writer, err:Writer, clear}
 *   Chunk = {kind:"text", text} | {kind:"lines", lines} | {kind:"json", value}
 *
 * Exit codes: 0 ok, 1 a command that threw, 127 no such command, 130 interrupted.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function fallbackTr(key, vars){
  return String(key).replace(/\{(\w+)\}/g,function(m,k){ return vars && vars[k]!=null ? String(vars[k]) : ""; });
}
function makeTr(opts){
  if(opts && typeof opts.tr==="function") return opts.tr;
  var lp=window.LP;
  if(lp && typeof lp.tr==="function") return lp.tr;
  return fallbackTr;
}
function messageOf(e){
  if(e==null) return "";
  if(typeof e==="string") return e;
  if(e.message!=null) return String(e.message);
  try{ return String(e); }catch(x){ return "error"; }
}
/* an error line is best effort: if the error writer itself is broken, the exit code still stands */
function writeErr(io, text){
  try{
    if(!io || !io.err || typeof io.err.write!=="function") return Promise.resolve();
    return Promise.resolve(io.err.write({kind:"text", text:text})).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}

function create(opts){
  opts=opts||{};
  var registry=opts.registry || null;
  var session=opts.session || {cwd:"/", env:{}, clear:function(){}};
  var tr=makeTr(opts);
  /* fs and sys are part of the frozen create() contract. M1 runs no filesystem or native command,
     so every command sees ctx.fs = null and ctx.sys = null; M2 supplies them. */
  var current=null;

  function signal(){
    var s={
      aborted:false,
      handlers:[],
      onAbort:function(fn){
        if(typeof fn!=="function") return;
        if(s.aborted) fn(); else s.handlers.push(fn);
      },
      abort:function(why){
        if(s.aborted) return;
        s.aborted=true;
        s.why=why || "abort";
        var list=s.handlers;
        s.handlers=[];
        list.forEach(function(fn){ try{ fn(); }catch(e){} });
      }
    };
    return s;
  }

  function run(line, io){
    var text=String(line==null ? "" : line);
    var trimmed=text.replace(/^\s+|\s+$/g,"");
    if(!trimmed) return Promise.resolve({code:0, aborted:false});

    var sig=signal();
    current=sig;
    var argv=trimmed.split(/\s+/);
    var name=argv[0];
    var spec=null;
    try{ spec=registry && typeof registry.get==="function" ? registry.get(name) : null; }catch(e){ spec=null; }

    if(!spec){
      return writeErr(io, tr("term.err.notfound",{name:name})+"\n").then(function(){
        var aborted=sig.aborted;
        if(current===sig) current=null;
        return aborted ? {code:130, aborted:true} : {code:127, aborted:false};
      });
    }

    var ctx={
      session:session,
      registry:registry,
      fs:null,
      stdin:null,
      stdout:io && io.out,
      stderr:io && io.err,
      signal:sig,
      sys:null
    };

    var result;
    try{ result=spec.execute(argv.slice(1), ctx); }
    catch(e){ result=Promise.reject(e); }

    return Promise.resolve(result).then(function(code){
      var aborted=sig.aborted;
      if(current===sig) current=null;
      if(aborted) return {code:130, aborted:true};
      return {code:typeof code==="number" ? code : 0, aborted:false};
    }, function(e){
      var aborted=sig.aborted;
      if(aborted){
        if(current===sig) current=null;
        return {code:130, aborted:true};
      }
      return writeErr(io, tr("term.err.failed",{name:name, message:messageOf(e)})+"\n").then(function(){
        if(current===sig) current=null;
        return {code:1, aborted:false};
      });
    });
  }

  function abort(why){ if(current) current.abort(why); }

  return {run:run, abort:abort};
}

window.LopdaTermEngine={create:create};
})();
