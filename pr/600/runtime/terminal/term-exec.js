/*
 * Lo-PDA Terminal: the executor (M2).
 *
 * Walks the parser's AST, runs commands through the registry, connects pipeline stages with
 * bounded pipes, applies `;` / `&&`, and writes a redirect once at the end.
 *
 *   create({registry, session, fs, sys, tr}) ->
 *     {run(ast, io) -> Promise<{code, aborted}>, abort(why)}
 *   io = {out:Writer, err:Writer, clear}
 *
 * Per command the ctx is the frozen shape:
 *   {session:{cwd, env, clear}, registry, fs, stdin:Reader|null, stdout:Writer,
 *    stderr:Writer, signal:{aborted, onAbort, abort}, sys}
 * `fs` and `sys` are the M2 placeholders (null from the UI); only redirection looks at `fs`.
 *
 * Exit codes: 0 ok, 1 general/error, 2 usage/syntax, 126 cannot execute, 127 not found,
 * 130 interrupted. A pipeline's code is its last stage's; a skipped `&&` chain keeps the code that
 * failed until a `;` resets it. Every run gets a fresh signal; abort(why) reaches the running one.
 *
 * Stages run concurrently. A pipe writer closes when its stage finishes (EOF); a pipe reader closes
 * when its consumer finishes, so a producer parked on backpressure is let go (EPIPE, which is a
 * normal early close: silent, code 0). Redirection buffers the last stage's output up to 1 MiB and
 * calls fs.write once per target with a text chunk (the VFS Value, §4.3); a failed write is never
 * reported as success.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var HIGH_WATER=64*1024;
var OUT_CAP=1024*1024;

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
function isEpipe(e){
  return !!(e && e.code==="EPIPE");
}
/* an error line is best effort: if the error writer itself is broken, the exit code still stands */
function writeErr(errWriter, text){
  try{
    if(!errWriter || typeof errWriter.write!=="function") return Promise.resolve();
    return Promise.resolve(errWriter.write({kind:"text", text:text})).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}
function closeQuietly(writerOrReader){
  try{
    if(!writerOrReader || typeof writerOrReader.close!=="function") return Promise.resolve();
    return Promise.resolve(writerOrReader.close()).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}
/* the stderr a command sees: once the run is aborted, a late write (a timer, a lingering promise)
   must not reach the screen; the executor's own errors do not use this gate. */
function gatedErr(errWriter, sig){
  return {
    write:function(chunk){
      if(sig.aborted) return Promise.resolve();
      if(!errWriter || typeof errWriter.write!=="function") return Promise.resolve();
      try{ return Promise.resolve(errWriter.write(chunk)); }catch(e){ return Promise.reject(e); }
    },
    close:function(){ return Promise.resolve(); }
  };
}

function create(opts){
  opts=opts||{};
  var registry=opts.registry || null;
  var session=opts.session || {cwd:"/", env:{}, clear:function(){}};
  var fs=opts.fs==null ? null : opts.fs;
  var sys=opts.sys==null ? null : opts.sys;
  var tr=makeTr(opts);
  var current=null;

  function stream(){
    var s=window.LopdaTermStream;
    if(!s) throw new Error("the terminal stream module is not loaded");
    return s;
  }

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
        for(var i=0;i<list.length;i++){ try{ list[i](); }catch(e){} }
      }
    };
    return s;
  }

  function runCall(call, stdin, stdout, sig, io){
    var errWriter=io && io.err;
    var argv=call && call.argv ? call.argv : [];
    var name=argv.length ? String(argv[0]) : "";
    if(sig.aborted) return Promise.resolve(130);

    var spec=null;
    try{ spec=registry && typeof registry.get==="function" ? registry.get(name) : null; }catch(e){ spec=null; }

    if(!spec){
      return writeErr(errWriter, tr("term.err.notfound",{name:name})+"\n").then(function(){
        return sig.aborted ? 130 : 127;
      });
    }

    var ctx={
      session:session,
      registry:registry,
      fs:fs,
      stdin:stdin || null,
      stdout:stdout,
      stderr:gatedErr(errWriter, sig),
      signal:sig,
      sys:sys
    };

    /* a command that ignores ctx.signal must still settle: race its promise with the abort, and
       keep handlers on its promise so a later rejection is observed rather than unhandled */
    var abortedResolve=null;
    var aborted=new Promise(function(resolve){ abortedResolve=resolve; });
    sig.onAbort(function(){ if(abortedResolve) abortedResolve(130); });

    var result;
    try{ result=spec.execute(argv.slice(1), ctx); }
    catch(e){ result=Promise.reject(e); }

    var done=Promise.resolve(result).then(function(code){
      if(sig.aborted) return 130;
      return typeof code==="number" && isFinite(code) ? code : 0;
    }, function(e){
      if(sig.aborted) return 130;
      if(isEpipe(e)) return 0;
      return writeErr(errWriter, tr("term.err.failed",{name:name, message:messageOf(e)})+"\n").then(function(){
        return sig.aborted ? 130 : 1;
      });
    });
    return Promise.race([done, aborted]);
  }

  /* the last stage of a non-redirected pipeline: pass chunks to the screen until the pipeline has
     produced OUT_CAP code units, then drop the crossing chunk and say so once. Same whole-chunk
     truncation as the redirect buffer; the exit code is still the command's. Once the run is
     aborted nothing more reaches io.out, even from a timer the command left behind. */
  function cappedOutput(io, sig){
    var total=0, truncated=false, noticed=false, closed=false;
    function sizeOf(chunk){
      var i, n=0;
      if(!chunk) return 0;
      if(chunk.kind==="text") return String(chunk.text==null ? "" : chunk.text).length;
      if(chunk.kind==="lines"){
        if(!chunk.lines || typeof chunk.lines.length!=="number") return 0;
        /* every line is shown with its newline, the same count as LopdaTermStream's lines() */
        for(i=0;i<chunk.lines.length;i++) n+=String(chunk.lines[i]==null ? "" : chunk.lines[i]).length+1;
        return n;
      }
      if(chunk.kind==="json"){
        /* the UI prints a json chunk pretty-printed with two spaces and a newline */
        try{
          var pretty=JSON.stringify(chunk.value, null, 2);
          return pretty==null ? 0 : pretty.length+1;
        }catch(e){ return 0; }
      }
      return 0;
    }
    function notice(){
      if(noticed) return Promise.resolve();
      noticed=true;
      return writeErr(io && io.err, tr("term.err.truncated")+"\n");
    }
    sig.onAbort(function(){ closed=true; });
    return {
      write:function(chunk){
        if(closed || truncated) return Promise.resolve();
        var n=sizeOf(chunk);
        if(n>0 && total+n>OUT_CAP){
          truncated=true;
          return notice();
        }
        total+=n;
        var out=io && io.out;
        if(!out || typeof out.write!=="function")
          return Promise.reject(new TypeError("the terminal has no output writer"));
        try{ return Promise.resolve(out.write(chunk)); }catch(e){ return Promise.reject(e); }
      },
      close:function(){ closed=true; return Promise.resolve(); }
    };
  }

  function writeRedirects(redirs, outText, sig, io){
    if(!redirs.length) return Promise.resolve(true);
    if(fs==null){
      return writeErr(io && io.err, tr("term.err.nofs")+"\n").then(function(){ return false; });
    }
    function failed(target, e){
      return writeErr(io && io.err, tr("term.err.failed",{name:target, message:messageOf(e)})+"\n").then(function(){
        return false;
      });
    }
    /* the frozen VFS write contract takes a Value, which is a Chunk (§4.3), not a bare string */
    var S=window.LopdaTermStream;
    var value=S && typeof S.text==="function" ? S.text(outText) : {kind:"text", text:outText};
    /* every target is resolved against the session's cwd first: a provider only ever sees a
       normalized absolute path. When the injected fs has no resolve (the M2 fake shape), the
       target is handed over as written, which is the M2 behavior. */
    function targetOf(target){
      if(fs && typeof fs.resolve==="function"){
        var r;
        try{ r=fs.resolve(session.cwd, target); }
        catch(e){ return {ok:false, error:e}; }
        if(!r || !r.ok) return {ok:false, error:r || {code:"EINVAL", message:"invalid path"}};
        return {ok:true, path:r.path};
      }
      return {ok:true, path:target};
    }
    var p=Promise.resolve(true);
    redirs.forEach(function(r){
      p=p.then(function(ok){
        if(!ok || sig.aborted) return ok;
        var resolved=targetOf(r.target);
        if(!resolved.ok) return failed(r.target, resolved.error);
        var written;
        try{ written=fs.write(resolved.path, value, {append:r.op===">>"}); }
        catch(e){ return failed(r.target, e); }
        return Promise.resolve(written).then(function(res){
          if(res===false) return failed(r.target, new Error("write failed"));
          return true;
        }, function(e){
          return failed(r.target, e);
        });
      });
    });
    return p;
  }

  function runPipeline(pipeline, io, sig){
    var calls=pipeline && pipeline.calls ? pipeline.calls : [];
    if(!calls.length) return Promise.resolve(0);
    var S=stream();
    var lastIdx=calls.length-1;
    var last=calls[lastIdx];
    var redirs=last.redirs || [];
    var buf=redirs.length ? S.buffer(OUT_CAP) : null;
    var capped=redirs.length ? null : cappedOutput(io, sig);
    var pipes=[], i;

    for(i=0;i<lastIdx;i++) pipes.push(S.pipe(HIGH_WATER));

    /* cancellation reaches every pipe at once, so no stage can stay parked forever */
    sig.onAbort(function(){
      for(var k=0;k<pipes.length;k++){
        closeQuietly(pipes[k].reader);
        closeQuietly(pipes[k].writer);
      }
      if(buf){
        closeQuietly(buf.reader);
        closeQuietly(buf.writer);
      }
    });

    var stages=[];
    function startStage(idx){
      var call=calls[idx];
      var stdin=idx>0 ? pipes[idx-1].reader : null;
      var stdout=idx<lastIdx ? pipes[idx].writer : (buf ? buf.writer : capped);
      var p=runCall(call, stdin, stdout, sig, io);
      return p.then(function(code){
        var waits=[];
        if(idx<lastIdx) waits.push(closeQuietly(pipes[idx].writer));
        if(idx>0) waits.push(closeQuietly(pipes[idx-1].reader));
        return Promise.all(waits).then(function(){ return code; });
      });
    }
    for(i=0;i<calls.length;i++) stages.push(startStage(i));

    return Promise.all(stages).then(function(codes){
      if(sig.aborted) return 130;
      var code=codes[lastIdx];
      if(!buf) return code;
      return closeQuietly(buf.writer).then(function(){
        return buf.reader.text();
      }).then(function(outText){
        if(sig.aborted) return 130;
        /* the cap kept only a prefix: say so once, but the command's code stands (a warning, not a failure) */
        var notice=buf.truncated ? writeErr(io && io.err, tr("term.err.truncated")+"\n") : Promise.resolve();
        return notice.then(function(){
          return writeRedirects(redirs, outText, sig, io);
        }).then(function(ok){
          if(sig.aborted) return 130;
          return ok ? code : 1;
        });
      });
    }, function(){
      return sig.aborted ? 130 : 1;
    });
  }

  function run(ast, io){
    var sig=signal();
    current=sig;
    var items=ast && ast.items ? ast.items : [];

    function settle(code){
      var aborted=sig.aborted;
      if(current===sig) current=null;
      return {code:aborted ? 130 : code, aborted:aborted};
    }

    function next(idx, lastCode){
      /* a skipped && chain is walked in this loop, not by recursion, so a very long failing
         chain cannot overflow the stack */
      while(idx<items.length){
        if(sig.aborted) return Promise.resolve(lastCode);
        var item=items[idx];
        if(item.sep==="&&" && lastCode!==0){ idx++; continue; }
        var at=idx;
        return runPipeline(item, io, sig).then(function(code){
          if(sig.aborted) return code;
          return next(at+1, code);
        });
      }
      return Promise.resolve(lastCode);
    }

    return next(0, 0).then(function(code){
      return settle(code);
    }, function(e){
      if(sig.aborted) return settle(130);
      return writeErr(io && io.err, tr("term.err.failed",{name:"", message:messageOf(e)})+"\n").then(function(){
        return settle(1);
      });
    });
  }

  function abort(why){ if(current) current.abort(why); }

  return {run:run, abort:abort};
}

window.LopdaTermExec={create:create};
})();
