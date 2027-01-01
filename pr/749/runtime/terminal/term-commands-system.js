/*
 * Lo-PDA Terminal: the native system and app information commands (M5).
 *
 *   LopdaTermCommandsSystem.register(registry, {tr, LP}) -> undefined
 *
 * Adds system and apps. Both read through ctx.fs (/system and /apps are projections of the
 * handheld's own data), so they never touch storage directly and never print app source, HTML or
 * a secret: /apps exposes metadata and the manifest only. system status reads the running
 * runtime in memory (LP.S and LP.I18N) and needs no filesystem.
 *
 * Errors: a missing filesystem is term.err.nofs (1), a provider error is term.err.fs (1), an
 * unknown app id is term.err.app (1), and a wrong subcommand or option is usage (2).
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var SYSTEM_USAGE="system info|version|storage|status";
var APPS_USAGE="apps list [--json] | apps info <id> | apps inspect <id> | apps saves <id>";

function withPath(e, path){
  if(e && typeof e==="object"){
    try{
      if(e.path==null) e.path=path;
      if(!e.code) e.code="EIO";
    }catch(x){}
    return e;
  }
  var out=new Error(e==null ? "error" : String(e));
  out.code="EIO";
  out.path=path;
  return out;
}
function cloneJson(v){
  if(v==null || typeof v!=="object") return v;
  try{ return JSON.parse(JSON.stringify(v)); }catch(e){ return null; }
}
/* the manifest as /apps presents it: metadata only, never html/source or any future field */
function manifestView(m, id){
  m=m || {};
  var out={id:String(m.id==null ? id : m.id)};
  if(typeof m.name==="string" && m.name) out.name=m.name;
  if(m.i18n && typeof m.i18n==="object" && !Array.isArray(m.i18n)) out.i18n=cloneJson(m.i18n);
  if(typeof m.description==="string" && m.description) out.description=m.description;
  if(typeof m.version==="string" && m.version) out.version=m.version;
  if(typeof m.author==="string" && m.author) out.author=m.author;
  if(typeof m.category==="string" && m.category) out.category=m.category;
  if(Array.isArray(m.permissions)) out.permissions=m.permissions.slice();
  if(Array.isArray(m.icon)) out.icon=cloneJson(m.icon);
  if(m.buttons===true) out.buttons=true;
  out.builtin=!!m.builtin;
  return out;
}

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);
  var lp=(deps && deps.LP) || window.LP || {};

  function readPath(ctx, path){
    var r=C.resolveIn(ctx, path);
    if(!r || r.ok!==true) return Promise.reject(withPath(r && r.error ? r.error : r, path));
    return Promise.resolve().then(function(){ return ctx.fs.read(r.path); }).then(function(chunk){
      if(chunk==null) throw withPath({code:"ENOENT", message:"no such file: "+r.path}, r.path);
      return chunk;
    }, function(e){ throw withPath(e, r.path); });
  }
  function chunkValue(chunk){
    if(!chunk) return null;
    if(chunk.kind==="json") return chunk.value;
    try{ return JSON.parse(C.chunkText(chunk)); }catch(e){ return null; }
  }
  function badApp(ctx, id){
    return C.writeErr(ctx, tr("term.err.app",{id:String(id)})+"\n").then(function(){ return 1; });
  }
  function validId(id){
    return typeof id==="string" && id.length>0 && id.indexOf("/")<0 && id!=="." && id!=="..";
  }
  function readApps(ctx){
    if(!C.fsOf(ctx)) return Promise.reject({code:"NOFS"});
    return readPath(ctx, "/apps/index.json").then(function(chunk){
      var value=chunkValue(chunk);
      if(Array.isArray(value)) return value;
      if(value && Array.isArray(value.apps)) return value.apps;
      throw withPath({code:"EIO", message:"bad apps index"}, "/apps/index.json");
    });
  }
  function readManifest(ctx, id){
    if(!C.fsOf(ctx)) return Promise.reject({code:"NOFS"});
    return readPath(ctx, "/apps/"+id+"/manifest.json").then(function(chunk){
      var value=chunkValue(chunk);
      if(!value || typeof value!=="object" || Array.isArray(value)) throw withPath({code:"EIO", message:"bad manifest"}, "/apps/"+id+"/manifest.json");
      return value;
    });
  }
  function saveApi(){
    return lp.appSaves && typeof lp.appSaves.read==="function" ? lp.appSaves : null;
  }
  function savesUnavailable(ctx){
    return C.writeErr(ctx, tr("term.err.saves")+"\n").then(function(){ return 1; });
  }
  /* the same read refusals the saves command reports, so `apps saves` does not flatten damage
     into one generic message */
  function saveReadFail(ctx, id, e){
    var code=e && e.code ? String(e.code) : "";
    if(code==="corrupt") return C.writeErr(ctx, tr("term.err.savecorrupt",{id:id})+"\n").then(function(){ return 1; });
    if(code==="newer") return C.writeErr(ctx, tr("term.err.savenewer",{id:id})+"\n").then(function(){ return 1; });
    if(code==="running") return C.writeErr(ctx, tr("term.err.saverunning",{id:id})+"\n").then(function(){ return 1; });
    return savesUnavailable(ctx);
  }
  function cell(v){
    return v==null ? "-" : String(v);
  }

  /* ---------- system ---------- */
  function systemRead(ctx, path){
    if(!C.fsOf(ctx)) return C.noFs(ctx, tr);
    return readPath(ctx, path).then(function(chunk){
      return C.write(ctx, chunk).then(function(){ return 0; });
    }, function(e){ return C.fail(ctx, tr, e); });
  }

  registry.add({
    name:"system", summary:"term.cmd.system.summary", usage:SYSTEM_USAGE,
    input:null, output:"text",
    execute:function(argv, ctx){
      var sub=argv.length ? String(argv[0]) : "";
      if(argv.length>1) return C.usage(ctx, tr, SYSTEM_USAGE);
      if(sub==="info") return systemRead(ctx, "/system/info");
      if(sub==="version") return systemRead(ctx, "/system/version");
      if(sub==="storage") return systemRead(ctx, "/system/storage");
      if(sub==="status"){
        var S=lp.S || {};
        var running=S.running && S.running.id ? String(S.running.id) : "none";
        var lang=lp.I18N && lp.I18N.lang ? String(lp.I18N.lang) : "";
        if(!lang && ctx.session && ctx.session.lang) lang=String(ctx.session.lang);
        var out=[
          "runtime: "+(lp.RUNTIME_VERSION==null ? "" : String(lp.RUNTIME_VERSION)),
          "storage: "+(S.db ? "ready" : "unavailable"),
          "language: "+(lang || "-"),
          "cwd: "+C.cwdOf(ctx),
          "running: "+running
        ];
        return C.lines(ctx, out).then(function(){ return 0; });
      }
      return C.usage(ctx, tr, SYSTEM_USAGE);
    }
  });

  /* ---------- apps ---------- */
  registry.add({
    name:"apps", summary:"term.cmd.apps.summary", usage:APPS_USAGE,
    input:null, output:"text",
    execute:function(argv, ctx){
      var sub=argv.length ? String(argv[0]) : "";
      var rest=argv.slice(1);
      if(sub==="list"){
        var json=false;
        if(rest.length===1 && rest[0]==="--json") json=true;
        else if(rest.length===1 && rest[0].length>1 && rest[0].charAt(0)==="-") return C.optionErr(ctx, tr, rest[0]);
        else if(rest.length) return C.usage(ctx, tr, APPS_USAGE);
        if(!C.fsOf(ctx)) return C.noFs(ctx, tr);
        return readApps(ctx).then(function(rows){
          var view=[], i;
          for(i=0;i<rows.length;i++) view.push(manifestView(rows[i] || {}, rows[i] && rows[i].id));
          if(json) return C.write(ctx, {kind:"json", value:view}).then(function(){ return 0; });
          var out=[];
          for(i=0;i<view.length;i++){
            var a=view[i];
            out.push(String(a.id==null ? "" : a.id)+"  "+
              String(a.name==null ? "" : a.name)+"  "+
              cell(a.version)+"  "+
              (a.builtin ? "builtin" : "installed"));
          }
          return C.lines(ctx, out).then(function(){ return 0; });
        }, function(e){
          if(e && e.code==="NOFS") return C.noFs(ctx, tr);
          return C.fail(ctx, tr, e);
        });
      }
      if(sub==="info" || sub==="inspect" || sub==="saves"){
        if(rest.length!==1) return C.usage(ctx, tr, APPS_USAGE);
        var id=String(rest[0]);
        if(!validId(id)) return badApp(ctx, id);
        if(!C.fsOf(ctx) && sub!=="saves") return C.noFs(ctx, tr);
        if(sub==="saves"){
          var api=saveApi();
          if(!api) return savesUnavailable(ctx);
          return Promise.resolve().then(function(){ return api.read(id); }).then(function(rec){
            if(!rec) return C.text(ctx, tr("term.save.nosave",{id:id})+"\n").then(function(){ return 0; });
            var out=[
              "id: "+String(rec.id==null ? id : rec.id),
              "schema: "+cell(rec.schema),
              "updated: "+cell(rec.updated),
              "bytes: "+cell(rec.bytes)
            ];
            return C.lines(ctx, out).then(function(){ return 0; });
          }, function(e){ return saveReadFail(ctx, id, e); });
        }
        if(sub==="inspect"){
          return readManifest(ctx, id).then(function(manifest){
            return C.write(ctx, {kind:"json", value:manifestView(manifest, id)}).then(function(){ return 0; });
          }, function(e){
            if(e && e.code==="NOFS") return C.noFs(ctx, tr);
            if(e && e.code==="ENOENT") return badApp(ctx, id);
            return C.fail(ctx, tr, e);
          });
        }
        return readManifest(ctx, id).then(function(raw){
          var manifest=manifestView(raw, id);
          var perms=Array.isArray(manifest.permissions) ? manifest.permissions.join(", ") : "none";
          var out=[
            "id: "+String(manifest.id),
            "name: "+String(manifest.name==null ? "" : manifest.name),
            "version: "+cell(manifest.version),
            "builtin: "+(manifest.builtin ? "true" : "false"),
            "kind: "+(manifest.builtin ? "builtin" : "installed"),
            "permissions: "+(perms || "none")
          ];
          return C.lines(ctx, out).then(function(){ return 0; });
        }, function(e){
          if(e && e.code==="NOFS") return C.noFs(ctx, tr);
          if(e && e.code==="ENOENT") return badApp(ctx, id);
          return C.fail(ctx, tr, e);
        });
      }
      return C.usage(ctx, tr, APPS_USAGE);
    }
  });
}

window.LopdaTermCommandsSystem={register:register};
})();
