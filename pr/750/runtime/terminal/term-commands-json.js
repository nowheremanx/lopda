/*
 * Lo-PDA Terminal: the json command (M4).
 *
 *   LopdaTermCommandsJson.register(registry, {tr}) -> undefined
 *
 * Adds one command with two subcommands:
 *   json pretty [file]        parse one JSON value and print it 2-space indented
 *   json get <path> [file]    print the selected value as a json chunk (a.b[0].c, 0.id)
 *
 * Input is a file argument or the pipeline's stdin. An unreadable document is term.err.json, exit
 * 1; a path that does not exist is term.err.jsonpath, exit 1; a wrong shape or a missing path is
 * term.err.usage, exit 2. A json chunk from cat is compacted by readText and parsed here; the value
 * a command selects stays a json chunk, so it never becomes a string on the way out.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);
  var USAGE="json pretty [file] | json get <path> [file]";

  function isOption(arg){
    return arg.length>1 && arg.charAt(0)==="-";
  }
  function parseError(ctx, e){
    var message=e && e.message ? String(e.message) : "invalid";
    return C.writeErr(ctx, tr("term.err.json",{message:message})+"\n").then(function(){ return 1; });
  }
  function badPath(ctx, path){
    return C.writeErr(ctx, tr("term.err.jsonpath",{path:path})+"\n").then(function(){ return 1; });
  }
  /* "a.b[0].c" and "0.id" become ["a","b","0","c"]; an invalid path is null */
  function parsePath(path){
    if(typeof path!=="string" || !path.length) return null;
    var norm=path.replace(/\[(\d+)\]/g, ".$1");
    if(/[\[\]]/.test(norm)) return null;
    if(norm.charAt(0)===".") norm=norm.slice(1);
    if(!norm.length) return null;
    var parts=norm.split("."), i;
    for(i=0;i<parts.length;i++) if(!parts[i]) return null;
    return parts;
  }
  function pick(value, tokens){
    var cur=value, i, t;
    for(i=0;i<tokens.length;i++){
      t=tokens[i];
      if(cur==null || typeof cur!=="object") return {ok:false};
      if(!Object.prototype.hasOwnProperty.call(cur, t)) return {ok:false};
      cur=cur[t];
    }
    return {ok:true, value:cur};
  }
  function parsed(text){
    try{ return {ok:true, value:JSON.parse(String(text))}; }
    catch(e){ return {ok:false, error:e}; }
  }

  function pretty(args, ctx){
    if(args.length>1) return C.usage(ctx, tr, "json pretty [file]");
    return C.readText(ctx, args, USAGE).then(function(text){
      var r=parsed(text, ctx);
      if(!r.ok) return parseError(ctx, r.error);
      var out;
      try{ out=JSON.stringify(r.value, null, 2); }
      catch(e){ return parseError(ctx, e); }
      if(out===undefined) out="null";
      return C.text(ctx, out+"\n").then(function(){ return 0; });
    }, function(e){ return C.fail(ctx, tr, e); });
  }

  function get(args, ctx){
    if(args.length<1 || args.length>2) return C.usage(ctx, tr, "json get <path> [file]");
    var path=String(args[0]);
    var tokens=parsePath(path);
    if(!tokens) return badPath(ctx, path);
    return C.readText(ctx, args.slice(1), USAGE).then(function(text){
      var r=parsed(text, ctx);
      if(!r.ok) return parseError(ctx, r.error);
      var got=pick(r.value, tokens);
      if(!got.ok) return badPath(ctx, path);
      return C.write(ctx, {kind:"json", value:got.value}).then(function(){ return 0; });
    }, function(e){ return C.fail(ctx, tr, e); });
  }

  registry.add({
    name:"json", summary:"term.cmd.json.summary", usage:USAGE,
    input:["text","lines","json"], output:"json",
    execute:function(argv, ctx){
      var sub=argv.length ? String(argv[0]) : "";
      if(sub==="pretty") return pretty(argv.slice(1), ctx);
      if(sub==="get") return get(argv.slice(1), ctx);
      if(isOption(sub)) return C.optionErr(ctx, tr, sub);
      return C.usage(ctx, tr, USAGE);
    }
  });
}

window.LopdaTermCommandsJson={register:register};
})();
