/*
 * Lo-PDA Terminal: the text commands (M4).
 *
 *   LopdaTermCommandsText.register(registry, {tr}) -> undefined
 *
 * Adds head, tail, wc, grep, sort, uniq, find and diff. Input is either file arguments (resolved by
 * readText/readLines in term-commands-common.js) or the pipeline's stdin. Line commands answer
 * with a {kind:"lines"} chunk so the next stage sees real lines; scalars are text. head reads its
 * input piece by piece and closes stdin once it has N lines, so a live producer gets EPIPE instead
 * of running forever. No regex engine: grep matches a literal substring.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var FIND_MAX=1000, FIND_DEPTH=64, DIFF_MAX=400;

function emit(ctx, arr){
  return window.LopdaTermCommandsCommon.lines(ctx, arr).then(function(){ return 0; });
}
function readOnce(reader){
  return Promise.resolve().then(function(){ return reader.read(); });
}
function toCount(value){
  var s=String(value);
  if(!/^\d+$/.test(s)) return -1;
  var n=parseInt(s,10);
  return isFinite(n) && n>=0 ? n : -1;
}
function isOption(arg){
  return arg.length>1 && arg.charAt(0)==="-";
}

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);
  var HEAD_USAGE="head [-n N] [file...]";
  var TAIL_USAGE="tail [-n N] [file...]";
  var WC_USAGE="wc [-l] [-w] [-c] [file...]";
  var GREP_USAGE="grep [-i] [-n] [-v] pattern [file...]";
  var SORT_USAGE="sort [-r] [-n] [file...]";
  var UNIQ_USAGE="uniq [-c] [file...]";
  var FIND_USAGE="find [path] [pattern] [-type f|d]";
  var DIFF_USAGE="diff file1 file2";

  /* ---------- head ---------- */
  function parseHead(argv){
    var n=10, files=[], i=0, a, v, num;
    while(i<argv.length){
      a=String(argv[i]);
      if(a==="-n"){
        i++;
        if(i>=argv.length) return {ok:false, error:{code:"usage"}};
        num=toCount(argv[i]);
        if(num<0) return {ok:false, error:{code:"usage"}};
        n=num; i++;
        continue;
      }
      if(/^-n\d+$/.test(a)){ n=parseInt(a.slice(2),10); i++; continue; }
      if(/^-\d+$/.test(a)){ n=parseInt(a.slice(1),10); i++; continue; }
      if(isOption(a)) return {ok:false, error:{code:"option", option:a}};
      files=argv.slice(i);
      break;
    }
    return {ok:true, n:n, files:files};
  }
  function headStdin(ctx, n){
    var stdin=ctx.stdin, out=[], buf="", closed=false, finished=false;
    function closeOnce(){
      if(closed) return;
      closed=true;
      try{
        var done=stdin.close();
        if(done && typeof done.then==="function") done.then(function(){}, function(){});
      }catch(e){}
    }
    function take(chunk){
      var i, s, parts, json;
      if(!chunk) return;
      if(chunk.kind==="lines"){
        if(!chunk.lines) return;
        for(i=0;i<chunk.lines.length && out.length<n;i++) out.push(String(chunk.lines[i]==null ? "" : chunk.lines[i]));
        return;
      }
      if(chunk.kind==="text"){
        s=buf+String(chunk.text==null ? "" : chunk.text);
        parts=s.split("\n");
        buf=parts.pop();
        for(i=0;i<parts.length && out.length<n;i++) out.push(parts[i]);
        return;
      }
      if(chunk.kind==="json" && out.length<n){
        try{ json=JSON.stringify(chunk.value); }catch(e){ json="null"; }
        out.push(json==null ? "null" : json);
      }
    }
    function step(){
      if(finished) return Promise.resolve();
      if(out.length>=n){
        /* the producer is still running: hang up now so its next write is EPIPE */
        finished=true;
        closeOnce();
        return Promise.resolve();
      }
      return readOnce(stdin).then(function(chunk){
        if(chunk===null || chunk===undefined){
          finished=true;
          if(buf!=="" && out.length<n) out.push(buf);
          buf="";
          return;
        }
        take(chunk);
        return step();
      });
    }
    return step().then(function(){ return emit(ctx, out.slice(0,n)); });
  }
  registry.add({
    name:"head", summary:"term.cmd.head.summary", usage:HEAD_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var p=parseHead(argv);
      if(!p.ok) return p.error.code==="option" ? C.optionErr(ctx, tr, p.error.option) : C.usage(ctx, tr, HEAD_USAGE);
      if(p.files.length)
        return C.readLines(ctx, p.files, HEAD_USAGE).then(function(all){
          return emit(ctx, all.slice(0, p.n));
        }, function(e){ return C.fail(ctx, tr, e); });
      if(!ctx.stdin) return C.usage(ctx, tr, HEAD_USAGE);
      return headStdin(ctx, p.n);
    }
  });

  /* ---------- tail ---------- */
  function parseTail(argv){
    var n=10, files=[], i=0, a, num;
    while(i<argv.length){
      a=String(argv[i]);
      if(a==="-n"){
        i++;
        if(i>=argv.length) return {ok:false, error:{code:"usage"}};
        num=toCount(argv[i]);
        if(num<0) return {ok:false, error:{code:"usage"}};
        n=num; i++;
        continue;
      }
      if(/^-n\d+$/.test(a)){ n=parseInt(a.slice(2),10); i++; continue; }
      if(isOption(a)) return {ok:false, error:{code:"option", option:a}};
      files=argv.slice(i);
      break;
    }
    return {ok:true, n:n, files:files};
  }
  registry.add({
    name:"tail", summary:"term.cmd.tail.summary", usage:TAIL_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var p=parseTail(argv);
      if(!p.ok) return p.error.code==="option" ? C.optionErr(ctx, tr, p.error.option) : C.usage(ctx, tr, TAIL_USAGE);
      return C.readLines(ctx, p.files, TAIL_USAGE).then(function(all){
        return emit(ctx, p.n===0 ? [] : all.slice(Math.max(0, all.length-p.n)));
      }, function(e){ return C.fail(ctx, tr, e); });
    }
  });

  /* ---------- wc ---------- */
  function countsOf(str){
    var s=String(str==null ? "" : str), parts=s.split(/\s+/), w=0, i;
    for(i=0;i<parts.length;i++) if(parts[i]) w++;
    return {l:C.chunkLines({kind:"text", text:s}).length, w:w, c:C.utf8Bytes(s)};
  }
  function rowOf(counts, showL, showW, showC, label){
    var parts=[];
    if(showL) parts.push(String(counts.l));
    if(showW) parts.push(String(counts.w));
    if(showC) parts.push(String(counts.c));
    var line=parts.join(" ");
    if(label!=null) line+=" "+label;
    return line;
  }
  registry.add({
    name:"wc", summary:"term.cmd.wc.summary", usage:WC_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var po=C.parseOptions(argv, {flags:{l:true, w:true, c:true}});
      if(!po.ok) return C.optionErr(ctx, tr, po.error.option);
      var showL=!!po.opts.l, showW=!!po.opts.w, showC=!!po.opts.c;
      if(!showL && !showW && !showC) showL=showW=showC=true;
      var files=po.rest, rows=[], code=0;
      if(!files.length){
        return C.readText(ctx, [], WC_USAGE).then(function(s){
          return emit(ctx, [rowOf(countsOf(s), showL, showW, showC, null)]);
        }, function(e){ return C.fail(ctx, tr, e); });
      }
      var total={l:0, w:0, c:0};
      var p=Promise.resolve();
      files.forEach(function(file){
        p=p.then(function(){
          return C.readFileText(ctx, file).then(function(s){
            var n=countsOf(s);
            total.l+=n.l; total.w+=n.w; total.c+=n.c;
            rows.push(rowOf(n, showL, showW, showC, file));
          }, function(e){
            return C.fail(ctx, tr, e).then(function(c){ if(c) code=c; });
          });
        });
      });
      return p.then(function(){
        if(files.length>1) rows.push(rowOf(total, showL, showW, showC, "total"));
        return C.lines(ctx, rows).then(function(){ return code; });
      });
    }
  });

  /* ---------- grep ---------- */
  registry.add({
    name:"grep", summary:"term.cmd.grep.summary", usage:GREP_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var po=C.parseOptions(argv, {flags:{i:true, n:true, v:true}});
      if(!po.ok) return C.optionErr(ctx, tr, po.error.option);
      if(!po.rest.length) return C.usage(ctx, tr, GREP_USAGE);
      var pattern=String(po.rest[0]), files=po.rest.slice(1);
      var fold=!!po.opts.i, number=!!po.opts.n, invert=!!po.opts.v;
      return C.readLines(ctx, files, GREP_USAGE).then(function(all){
        var needle=fold ? pattern.toLowerCase() : pattern;
        var out=[], hit=false, i, line, hay, match, take;
        for(i=0;i<all.length;i++){
          line=all[i];
          hay=fold ? line.toLowerCase() : line;
          match=hay.indexOf(needle)>=0;
          take=invert ? !match : match;
          if(!take) continue;
          hit=true;
          out.push(number ? (i+1)+":"+line : line);
        }
        return C.lines(ctx, out).then(function(){ return hit ? 0 : 1; });
      }, function(e){ return C.fail(ctx, tr, e); });
    }
  });

  /* ---------- sort ---------- */
  registry.add({
    name:"sort", summary:"term.cmd.sort.summary", usage:SORT_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var po=C.parseOptions(argv, {flags:{r:true, n:true}});
      if(!po.ok) return C.optionErr(ctx, tr, po.error.option);
      var reverse=!!po.opts.r, numeric=!!po.opts.n;
      return C.readLines(ctx, po.rest, SORT_USAGE).then(function(all){
        var rows=[], i;
        for(i=0;i<all.length;i++) rows.push({s:all[i], at:i, num:numOf(all[i])});
        rows.sort(function(a, b){
          var d;
          if(numeric) d=a.num-b.num;
          else d=a.s<b.s ? -1 : a.s>b.s ? 1 : 0;
          if(d===0) return a.at-b.at;   /* stable, even when reversed */
          return reverse ? -d : d;
        });
        var out=[];
        for(i=0;i<rows.length;i++) out.push(rows[i].s);
        return emit(ctx, out);
      }, function(e){ return C.fail(ctx, tr, e); });
    }
  });
  function numOf(str){
    var n=parseFloat(str);
    return isFinite(n) ? n : 0;
  }

  /* ---------- uniq ---------- */
  registry.add({
    name:"uniq", summary:"term.cmd.uniq.summary", usage:UNIQ_USAGE,
    input:["text","lines","json"], output:"lines",
    execute:function(argv, ctx){
      var po=C.parseOptions(argv, {flags:{c:true}});
      if(!po.ok) return C.optionErr(ctx, tr, po.error.option);
      var counted=!!po.opts.c;
      return C.readLines(ctx, po.rest, UNIQ_USAGE).then(function(all){
        var out=[], last=null, count=0, i, line;
        function flush(){
          if(last===null) return;
          out.push(counted ? count+" "+last : last);
        }
        for(i=0;i<all.length;i++){
          line=all[i];
          if(last!==null && line===last){ count++; continue; }
          flush();
          last=line; count=1;
        }
        flush();
        return emit(ctx, out);
      }, function(e){ return C.fail(ctx, tr, e); });
    }
  });

  /* ---------- find ---------- */
  function globRe(pattern){
    var p=String(pattern), out="^", i, c;
    for(i=0;i<p.length;i++){
      c=p.charAt(i);
      if(c==="*") out+="[\\s\\S]*";
      else if(c==="?") out+="[\\s\\S]";
      else out+=c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    return new RegExp(out+"$");
  }
  function parseFind(argv){
    var args=[], type=null, i=0, a;
    while(i<argv.length){
      a=String(argv[i]);
      if(a==="-type"){
        i++;
        if(i>=argv.length) return {ok:false, error:{code:"usage"}};
        type=String(argv[i]);
        if(type!=="f" && type!=="d") return {ok:false, error:{code:"usage"}};
        i++;
        continue;
      }
      if(isOption(a)) return {ok:false, error:{code:"option", option:a}};
      if(args.length>=2) return {ok:false, error:{code:"usage"}};
      args.push(a);
      i++;
    }
    return {ok:true, path:args.length ? args[0] : null, pattern:args.length>1 ? args[1] : "*", type:type};
  }
  registry.add({
    name:"find", summary:"term.cmd.find.summary", usage:FIND_USAGE,
    input:null, output:"lines",
    execute:function(argv, ctx){
      var p=parseFind(argv);
      if(!p.ok) return p.error.code==="option" ? C.optionErr(ctx, tr, p.error.option) : C.usage(ctx, tr, FIND_USAGE);
      if(!C.fsOf(ctx)) return C.noFs(ctx, tr);
      var start=p.path==null ? C.cwdOf(ctx) : p.path;
      var r=C.resolveIn(ctx, start);
      if(!r || r.ok!==true){
        var bad=r && r.error ? r.error : r;
        return C.fsFail(ctx, tr, start, bad);
      }
      var re=globRe(p.pattern), out=[], done=false;
      function wantType(type){
        return !p.type || (p.type==="f" ? type==="file" : type==="dir");
      }
      function consider(entry, fallback){
        if(done || !entry) return;
        var name=entry.name!=null ? String(entry.name) : fallback;
        var path=entry.path!=null ? String(entry.path) : fallback;
        if(!wantType(entry.type)) return;
        if(!re.test(name)) return;
        out.push(path);
        if(out.length>=FIND_MAX){ out.push("..."); done=true; }
      }
      function walk(path, depth){
        if(done) return Promise.resolve();
        return Promise.resolve().then(function(){ return ctx.fs.list(path); }).then(function(entries){
          entries=C.sortByName(entries || []);
          var chain=Promise.resolve();
          entries.forEach(function(entry){
            chain=chain.then(function(){
              if(done) return;
              consider(entry, path+"/"+(entry && entry.name!=null ? entry.name : ""));
              if(done) return;
              if(entry && entry.type==="dir" && depth+1<FIND_DEPTH) return walk(entry.path, depth+1);
            });
          });
          return chain;
        });
      }
      return Promise.resolve().then(function(){ return ctx.fs.stat(r.path); }).then(function(entry){
        if(!entry) throw {code:"ENOENT", message:"no such entry: "+r.path, path:r.path};
        consider(entry, r.path);
        if(done || entry.type!=="dir") return;
        return walk(r.path, 0);
      }).then(function(){
        return emit(ctx, out);
      }, function(e){
        if(done) return emit(ctx, out);
        return C.fsFail(ctx, tr, e && e.path ? e.path : r.path, e);
      });
    }
  });

  /* ---------- diff ---------- */
  function lcs(a, b){
    var m=a.length, n=b.length, dp=[], i, j, out=[];
    for(i=0;i<=m;i++){
      dp.push([]);
      for(j=0;j<=n;j++) dp[i].push(0);
    }
    for(i=m-1;i>=0;i--){
      for(j=n-1;j>=0;j--){
        dp[i][j]=a[i]===b[j] ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j], dp[i][j+1]);
      }
    }
    i=0; j=0;
    while(i<m || j<n){
      if(i<m && j<n && a[i]===b[j]){ out.push(" "+a[i]); i++; j++; continue; }
      if(j<n && (i>=m || dp[i][j+1]>=dp[i+1][j])){ out.push("+"+b[j]); j++; continue; }
      out.push("-"+a[i]); i++;
    }
    return out;
  }
  function replacement(a, b){
    var out=[], i;
    for(i=0;i<a.length;i++) out.push("-"+a[i]);
    for(i=0;i<b.length;i++) out.push("+"+b[i]);
    return out;
  }
  registry.add({
    name:"diff", summary:"term.cmd.diff.summary", usage:DIFF_USAGE,
    input:null, output:"lines",
    execute:function(argv, ctx){
      var i;
      for(i=0;i<argv.length;i++){
        if(isOption(String(argv[i]))) return C.optionErr(ctx, tr, String(argv[i]));
      }
      if(argv.length!==2) return C.usage(ctx, tr, DIFF_USAGE);
      var one=String(argv[0]), two=String(argv[1]);
      return C.readLines(ctx, [one], DIFF_USAGE).then(function(a){
        return C.readLines(ctx, [two], DIFF_USAGE).then(function(b){
          var same=a.length===b.length;
          var k;
          if(same){ for(k=0;k<a.length;k++) if(a[k]!==b[k]){ same=false; break; } }
          if(same) return emit(ctx, []);
          var body=a.length>DIFF_MAX || b.length>DIFF_MAX ? replacement(a, b) : lcs(a, b);
          return emit(ctx, ["--- "+one, "+++ "+two].concat(body)).then(function(){ return 1; });
        });
      }).then(null, function(e){ return C.fail(ctx, tr, e); });
    }
  });
}

window.LopdaTermCommandsText={register:register};
})();
