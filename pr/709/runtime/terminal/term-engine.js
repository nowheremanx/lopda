/*
 * Lo-PDA Terminal: the command engine (M2).
 *
 * The frozen facade the UI calls. M2 replaces M1's whitespace split with the real command language:
 * the line is lexed, parsed into an AST, and executed. The UI, the registry spec, the ctx shape and
 * this signature do not change.
 *
 *   create({registry, session, fs, sys, tr}) -> {run(line, io, opts?), split(text), abort(why)}
 *   run(line, io, opts?) -> Promise<{code, aborted}>; io = {out:Writer, err:Writer, clear}
 *     opts.script: read the text as a file is read (newlines separate commands, # begins a comment)
 *   split(text) -> [string]: several lines cut into whole commands, in order. A line that leaves a
 *     quote, a for or an if open, or ends in a backslash, `|`, `&&` or `||`, keeps the next with it.
 *   Chunk = {kind:"text", text} | {kind:"lines", lines} | {kind:"json", value}
 *
 * run is lex -> parse -> exec. An empty or all-whitespace line runs nothing and succeeds. A lexer
 * or parser error is reported through term.err.syntax (a term.syntax.<key> translation when one
 * exists, else the internal message) and returns 2; it never throws at the UI. Exit codes of the
 * language itself are 0/1/2/126/127/130. M9: the line is lexed with parts, so `$` expansion,
 * assignments, `||`, for and if work at the prompt (terminal-progress.md 13).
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
function writeErr(io, text){
  try{
    if(!io || !io.err || typeof io.err.write!=="function") return Promise.resolve();
    return Promise.resolve(io.err.write({kind:"text", text:text})).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}

function create(opts){
  opts=opts||{};
  var tr=makeTr(opts);
  var exec=null;

  function executor(){
    if(exec) return exec;
    var E=window.LopdaTermExec;
    if(!E) throw new Error("the terminal executor is not loaded");
    exec=E.create(opts);
    return exec;
  }

  function syntax(io, error){
    var message=error && error.message ? String(error.message) : "syntax error";
    /* the lexer/parser name the message; the runtime may have a translation, and a fake tr or an
       older strings table that has no such key leaves the English message in place */
    if(error && error.key){
      var key="term.syntax."+String(error.key);
      var localized=tr(key);
      if(typeof localized==="string" && localized && localized!==key) message=localized;
    }
    return writeErr(io, tr("term.err.syntax",{message:message})+"\n").then(function(){
      return {code:2, aborted:false};
    });
  }

  /* one text read as a file is read: {ok, error?, ast?}; ast is null when only comments are in it */
  function read(text){
    var L=window.LopdaTermLexer, P=window.LopdaTermParser;
    if(!L || !P) throw new Error("the terminal parser is not loaded");
    var lexed=L.lex(text+"\n", {parts:true, script:true}), i;
    if(!lexed.ok) return lexed;
    for(i=0;i<lexed.tokens.length;i++)
      if(lexed.tokens[i].type!=="op" || lexed.tokens[i].value!=="\n") return P.parse(lexed.tokens);
    return {ok:true, ast:null};
  }
  function open(text){
    /* the newline that read() adds would hide a backslash at the end of the line */
    if(/(^|[^\\])(\\\\)*\\$/.test(text)) return true;
    var r=read(text), e=r.error;
    return !r.ok && !!e && (e.more===true || e.key==="squote" || e.key==="dquote");
  }
  function split(text){
    var lines=String(text==null ? "" : text).split(/\r\n|\r|\n/), out=[], held=[], i;
    for(i=0;i<lines.length;i++){
      if(!held.length && !/\S/.test(lines[i])) continue;
      held.push(lines[i]);
      /* a block nobody closes would be read again for every line: past 200 lines the rest goes as one */
      if(held.length>200){ held=held.concat(lines.slice(i+1)); break; }
      if(!open(held.join("\n"))){ out.push(held.join("\n")); held=[]; }
    }
    if(held.length) out.push(held.join("\n"));
    return out;
  }

  function run(line, io, how){
    var text=String(line==null ? "" : line);
    if(!text.replace(/^\s+|\s+$/g,"")) return Promise.resolve({code:0, aborted:false});

    if(how && how.script){
      var r=read(text);
      if(!r.ok) return syntax(io, r.error);
      return r.ast ? executor().run(r.ast, io) : Promise.resolve({code:0, aborted:false});
    }

    var lexer=window.LopdaTermLexer;
    if(!lexer) throw new Error("the terminal lexer is not loaded");
    var lexed=lexer.lex(text, {parts:true});
    if(!lexed || !lexed.ok) return syntax(io, lexed && lexed.error);

    var parser=window.LopdaTermParser;
    if(!parser) throw new Error("the terminal parser is not loaded");
    var parsed=parser.parse(lexed.tokens);
    if(!parsed || !parsed.ok) return syntax(io, parsed && parsed.error);

    return executor().run(parsed.ast, io);
  }

  function abort(why){ if(exec) exec.abort(why); }

  return {run:run, split:split, abort:abort};
}

window.LopdaTermEngine={create:create};
})();
