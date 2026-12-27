/*
 * Lo-PDA Terminal: the small utilities (M4).
 *
 *   LopdaTermCommandsUtil.register(registry, {tr}) -> undefined
 *
 * Adds date, sleep, count, history, whoami, env, version, man and tee. They read only the session
 * (cwd, env, language, command history) and the registry; tee copies stdin to stdout and to the
 * given paths through ctx.fs.write, so /tmp is the only mount that can accept a write. sleep listens
 * to ctx.signal and answers 130 when the player stops it; history is memory only.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function two(n){ return n<10 ? "0"+n : String(n); }

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);
  var lp=(deps && deps.LP) || window.LP;

  function emit(ctx, arr){
    return C.lines(ctx, arr).then(function(){ return 0; });
  }

  registry.add({
    name:"date", summary:"term.cmd.date.summary", usage:"date",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length) return C.usage(ctx, tr, "date");
      var d=new Date();
      var s=d.getFullYear()+"-"+two(d.getMonth()+1)+"-"+two(d.getDate())+" "+
        two(d.getHours())+":"+two(d.getMinutes())+":"+two(d.getSeconds());
      return C.text(ctx, s+"\n").then(function(){ return 0; });
    }
  });

  registry.add({
    name:"sleep", summary:"term.cmd.sleep.summary", usage:"sleep <seconds>",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length!==1) return C.usage(ctx, tr, "sleep <seconds>");
      var raw=String(argv[0]);
      if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return C.usage(ctx, tr, "sleep <seconds>");
      var sec=parseFloat(raw);
      if(!isFinite(sec) || sec<0 || sec>3600) return C.usage(ctx, tr, "sleep <seconds>");
      var sig=ctx.signal;
      if(sig && sig.aborted) return Promise.resolve(130);
      return new Promise(function(resolve){
        var done=false, timer=null;
        function finish(code){
          if(done) return;
          done=true;
          if(timer){ clearTimeout(timer); timer=0; }
          resolve(code);
        }
        if(sig && typeof sig.onAbort==="function") sig.onAbort(function(){ finish(130); });
        if(done) return;
        timer=setTimeout(function(){ finish(0); }, Math.round(sec*1000));
      });
    }
  });

  registry.add({
    name:"count", summary:"term.cmd.count.summary", usage:"count [file...]",
    input:["text","lines","json"], output:"text",
    execute:function(argv, ctx){
      return C.readLines(ctx, argv, "count [file...]").then(function(all){
        return C.text(ctx, all.length+"\n").then(function(){ return 0; });
      }, function(e){ return C.fail(ctx, tr, e); });
    }
  });

  registry.add({
    name:"history", summary:"term.cmd.history.summary", usage:"history",
    input:null, output:"lines",
    execute:function(argv, ctx){
      if(argv.length) return C.usage(ctx, tr, "history");
      var hist=ctx.session && ctx.session.history;
      var out=[], i, num;
      if(hist && hist.length){
        for(i=0;i<hist.length;i++){
          num=String(i+1);
          while(num.length<3) num=" "+num;
          out.push(num+"  "+String(hist[i]==null ? "" : hist[i]));
        }
      }
      return emit(ctx, out);
    }
  });

  registry.add({
    name:"whoami", summary:"term.cmd.whoami.summary", usage:"whoami",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length) return C.usage(ctx, tr, "whoami");
      return C.text(ctx, "player\n").then(function(){ return 0; });
    }
  });

  registry.add({
    name:"env", summary:"term.cmd.env.summary", usage:"env",
    input:null, output:"lines",
    execute:function(argv, ctx){
      if(argv.length) return C.usage(ctx, tr, "env");
      var sess=ctx.session || {};
      var lang=sess.lang || (lp && lp.I18N && lp.I18N.lang) || "en";
      var out=["PWD="+C.cwdOf(ctx), "LANG="+String(lang)];
      var values=sess.env || {};
      Object.keys(values).sort().forEach(function(key){
        if(key==="PWD" || key==="LANG") return;
        out.push(key+"="+String(values[key]==null ? "" : values[key]));
      });
      return emit(ctx, out);
    }
  });

  registry.add({
    name:"version", summary:"term.cmd.version.summary", usage:"version",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length) return C.usage(ctx, tr, "version");
      var v=lp && lp.RUNTIME_VERSION ? String(lp.RUNTIME_VERSION) : "";
      return C.text(ctx, v ? "Lo-PDA "+v+"\n" : "Lo-PDA\n").then(function(){ return 0; });
    }
  });

  registry.add({
    name:"man", summary:"term.cmd.man.summary", usage:"man <command>",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(argv.length!==1) return C.usage(ctx, tr, "man <command>");
      var name=String(argv[0]);
      var spec=ctx.registry && typeof ctx.registry.get==="function" ? ctx.registry.get(name) : null;
      if(!spec)
        return C.writeErr(ctx, tr("term.err.notfound",{name:name})+"\n").then(function(){ return 1; });
      var out=String(spec.name)+"\n  "+tr(spec.summary || "")+"\n  "+String(spec.usage || "")+"\n";
      return C.text(ctx, out).then(function(){ return 0; });
    }
  });

  registry.add({
    name:"tee", summary:"term.cmd.tee.summary", usage:"tee [-a] [file...]",
    input:["text","lines","json"], output:"text",
    execute:function(argv, ctx){
      var po=C.parseOptions(argv, {flags:{a:true}});
      if(!po.ok) return C.optionErr(ctx, tr, po.error.option);
      var append=!!po.opts.a, files=po.rest;
      if(!ctx.stdin) return C.usage(ctx, tr, "tee [-a] [file...]");
      if(files.length && !C.fsOf(ctx)) return C.noFs(ctx, tr);
      var targets=[], code=0, pre=Promise.resolve();
      files.forEach(function(file){
        var r=C.resolveIn(ctx, file);
        if(r && r.ok===true){ targets.push({path:r.path, ok:true}); return; }
        var bad=r && r.error ? r.error : r;
        pre=pre.then(function(){
          code=1;
          return C.writeErr(ctx, tr("term.err.fs",{code:(bad && bad.code)||"EINVAL", path:file})+"\n");
        });
      });
      var first=true, stdoutClosed=false;
      function writeTargets(chunk){
        var at=append || !first;
        first=false;
        var chain=pre;
        targets.forEach(function(target){
          chain=chain.then(function(){
            if(!target.ok) return;
            return Promise.resolve().then(function(){ return ctx.fs.write(target.path, chunk, {append:at}); }).then(function(res){
              if(res===false) throw {code:"EIO", message:"write failed", path:target.path};
            });
          }).then(null, function(e){
            if(!target.ok) return;
            /* a refused mount is one error line, not one per chunk; stdout keeps flowing */
            target.ok=false;
            code=1;
            var err=e && typeof e==="object" ? e : {code:"EIO", message:String(e)};
            return C.writeErr(ctx, tr("term.err.fs",{code:err.code||"EIO", path:err.path||target.path})+"\n");
          });
        });
        return chain;
      }
      function readStep(){
        return Promise.resolve().then(function(){ return ctx.stdin.read(); }).then(function(chunk){
          if(chunk===null || chunk===undefined) return;
          var sent;
          if(stdoutClosed) sent=Promise.resolve();
          else sent=C.write(ctx, chunk).then(null, function(e){
            if(e && e.code==="EPIPE"){ stdoutClosed=true; return; }   /* the reader hung up; keep copying to files */
            throw e;
          });
          return sent.then(function(){ return writeTargets(chunk); }).then(readStep);
        });
      }
      return readStep().then(function(){
        /* an empty stdin still creates or truncates the files, as tee does */
        if(first && targets.length) return writeTargets({kind:"text", text:""});
      }).then(function(){ return pre; }).then(function(){ return code; });
    }
  });
}

window.LopdaTermCommandsUtil={register:register};
})();
