/*
 * Lo-PDA Terminal: the parser (M2).
 *
 * Turns the lexer's tokens into a small, execution-free AST. It never looks anything up, never
 * expands anything and never runs a command; every problem it finds is a syntax error with the
 * position of the token that broke the grammar.
 *
 *   parse(tokens) -> {ok:true, ast} | {ok:false, error:{code:"syntax", message, at, key?}}
 *   Script   = {type:"script", items:[Pipeline]}
 *   Pipeline = {type:"pipeline", sep:null|";"|"&&", calls:[Call]}
 *   Call     = {type:"call", argv:[string], redirs:[{op:">"|">>", target:string}]}
 *
 * `key` names the message for localization (term.syntax.<key>); message stays the English text.
 *
 * Grammar:
 *   command  := pipeline ((";" | "&&") pipeline)*
 *   pipeline := call ("|" call)*
 *   call     := WORD (WORD | (">" | ">>") WORD)*
 *
 * sep belongs to the pipeline that follows it. A call may carry more than one redirect; the
 * executor writes to each target in order. A redirect on a call followed by `|` is refused here
 * because `a > f | b` has no meaning in this shell (`a | b > f` is the allowed form).
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function bad(message, at, key){
  var error={code:"syntax", message:message, at:at};
  if(key) error.key=key;
  return {ok:false, error:error};
}

function parse(tokens){
  var list=tokens || [];
  var n=list.length, i=0, items=[], first=true;
  if(!n) return bad("empty command", 0, "empty");

  function endAt(){
    return n ? list[n-1].at : 0;
  }

  function parseCall(){
    var t=list[i];
    if(!t || t.type!=="word") return bad("empty command", t ? t.at : endAt(), "empty");
    var argv=[t.value], redirs=[];
    i++;
    while(i<n){
      var u=list[i];
      if(u.type==="word"){ argv.push(u.value); i++; continue; }
      if(u.value===">" || u.value===">>"){
        var op=u.value, at=u.at;
        i++;
        var target=list[i];
        if(!target || target.type!=="word") return bad("a redirect needs a target", at, "redirect");
        redirs.push({op:op, target:target.value});
        i++;
        continue;
      }
      break;
    }
    return {ok:true, call:{type:"call", argv:argv, redirs:redirs}};
  }

  function parsePipeline(){
    var calls=[];
    var got=parseCall();
    if(!got.ok) return got;
    calls.push(got.call);
    while(i<n){
      var t=list[i];
      if(t.type!=="op" || t.value!=="|") break;
      if(got.call.redirs.length) return bad("a redirect cannot be followed by a pipe", t.at, "redirectpipe");
      var pipeAt=t.at;
      i++;
      if(i>=n) return bad("empty command", pipeAt, "empty");
      got=parseCall();
      if(!got.ok) return got;
      calls.push(got.call);
    }
    return {ok:true, pipeline:{type:"pipeline", sep:null, calls:calls}};
  }

  var sep=null;
  while(i<n){
    if(!first){
      var t=list[i];
      if(t.type!=="op" || (t.value!==";" && t.value!=="&&"))
        return bad("expected ; or &&", t.at, "separator");
      sep=t.value;
      i++;
      if(i>=n) return bad("empty command", t.at, "empty");
    }else{
      sep=null;
    }
    var got=parsePipeline();
    if(!got.ok) return got;
    got.pipeline.sep=sep;
    items.push(got.pipeline);
    first=false;
  }
  return {ok:true, ast:{type:"script", items:items}};
}

window.LopdaTermParser={parse:parse};
})();
