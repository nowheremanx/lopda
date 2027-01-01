/*
 * Lo-PDA Terminal: the virtual filesystem router (M3).
 *
 * Providers expose existing Lo-PDA data under a mount; the VFS validates a path, picks the provider
 * whose mount is the longest whole-segment prefix, and normalizes every answer into one Entry shape.
 * `/` is synthetic: it lists the mounts and belongs to no provider.
 *
 *   LopdaTermVFS.create({providers}) -> {
 *     resolve(cwd,path), stat(path), list(path), read(path,opts), write(path,value,opts),
 *     remove(path), mkdir(path), exists(path), resetTmp()
 *   }
 *   Entry    = {name, path, type:"file"|"dir", size, mtime, readonly, provider}
 *   Value    = Chunk: {kind:"text", text} | {kind:"lines", lines} | {kind:"json", value}
 *   Provider = {id, mount, caps:{read,write,remove,mkdir,list}, list, read, stat, write, remove, mkdir}
 *
 * Errors reject with {code, message}: ENOENT, EACCES, EISDIR, ENOTDIR, EEXIST, EINVAL or EIO. The
 * router does not stat before it routes: a provider owns its own type errors, and an unknown path
 * is ENOENT. Only `/tmp` declares write; every other mount is read-only.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function fsError(code, message){
  var e=new Error(message || code);
  e.code=code;
  return e;
}
function pathError(res){
  return fsError((res && res.code) || "EINVAL", (res && res.message) || "invalid path");
}
function clone(v){
  if(v==null || typeof v!=="object") return v;
  try{ return JSON.parse(JSON.stringify(v)); }catch(e){ return v; }
}
function baseName(path){
  if(path==="/") return "";
  var i=String(path).lastIndexOf("/");
  return i<0 ? String(path) : String(path).slice(i+1);
}
function ownEntry(provider, parent, raw){
  if(!raw || typeof raw!=="object") throw fsError("EIO","the provider returned no entry");
  var path=typeof raw.path==="string" && raw.path.charAt(0)==="/" ? raw.path : null;
  var name=typeof raw.name==="string" && raw.name ? raw.name : null;
  if(!path){
    if(!name) throw fsError("EIO","the provider returned an entry without a name");
    path=(parent==="/" ? "" : parent)+"/"+name;
  }
  if(!name) name=baseName(path);
  var type=raw.type==="dir" ? "dir" : "file";
  var size=typeof raw.size==="number" && isFinite(raw.size) && raw.size>=0 ? raw.size : 0;
  var mtime=typeof raw.mtime==="number" && isFinite(raw.mtime) ? raw.mtime : 0;
  var readonly=raw.readonly===true || !provider.caps.write;
  return {name:name, path:path, type:type, size:size, mtime:mtime, readonly:readonly, provider:provider.id};
}
function ownChunk(value){
  if(value==null) throw fsError("ENOENT","no such file");
  if(typeof value==="string") return {kind:"text", text:value};
  if(value && (value.kind==="text" || value.kind==="lines" || value.kind==="json")) return value;
  if(value && typeof value.text==="string") return {kind:"text", text:value.text};
  throw fsError("EIO","the provider returned no value");
}

function create(options){
  options=options||{};
  var paths=window.LopdaTermPaths;
  var providers=(options.providers || []).filter(function(p){ return p && typeof p==="object" && typeof p.id==="string"; });
  var mounts=[];

  providers.forEach(function(p){
    if(typeof p.mount!=="string" || p.mount.charAt(0)!=="/") return;
    var r=paths.resolve("/", p.mount);
    if(!r.ok || r.path==="/") return;   /* "/" is the synthetic root, never a provider */
    p.mount=r.path;
    p.caps=p.caps || {};
    mounts.push(p);
  });
  /* longest mount first: route() takes the first whole-segment match */
  mounts.sort(function(a,b){ return b.mount.length-a.mount.length; });

  function normalize(path){
    if(typeof path!=="string") return {ok:false, error:fsError("EINVAL","path must be a string")};
    var r=paths.resolve("/", path);
    if(!r.ok) return {ok:false, error:pathError(r)};
    return {ok:true, path:r.path};
  }
  function route(path){
    for(var i=0;i<mounts.length;i++){
      var m=mounts[i].mount;
      if(path===m || path.indexOf(m+"/")===0) return mounts[i];
    }
    return null;
  }
  function rootList(){
    var seen={}, out=[];
    mounts.forEach(function(p){
      var seg=p.mount.split("/")[1];
      if(!seg || seen[seg]) return;
      var own=p.mount==="/"+seg;
      seen[seg]=true;
      out.push({name:seg, path:"/"+seg, type:"dir", size:0, mtime:0,
        readonly:!(own && p.caps.write), provider:own ? p.id : "root"});
    });
    out.sort(function(a,b){ return a.name<b.name ? -1 : a.name>b.name ? 1 : 0; });
    return out;
  }

  function stat(path){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/")
      return Promise.resolve({name:"", path:"/", type:"dir", size:0, mtime:0, readonly:true, provider:"root"});
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such file or directory: "+n.path));
    if(!p.caps.read && !p.caps.list) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.stat(n.path); }).then(function(raw){
      if(raw==null) throw fsError("ENOENT","no such file or directory: "+n.path);
      return ownEntry(p, baseName(n.path)==="" ? "/" : n.path.slice(0,Math.max(1,n.path.lastIndexOf("/"))) || "/", raw);
    });
  }

  function list(path){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/") return Promise.resolve(rootList());
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such directory: "+n.path));
    if(!p.caps.list) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.list(n.path); }).then(function(rows){
      if(!Array.isArray(rows)) throw fsError("EIO","the provider returned no list");
      return rows.map(function(raw){ return ownEntry(p, n.path, raw); });
    });
  }

  function read(path, opts){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/") return Promise.reject(fsError("EISDIR","is a directory: /"));
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such file: "+n.path));
    if(!p.caps.read) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.read(n.path, opts || {}); }).then(ownChunk);
  }

  function write(path, value, opts){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/") return Promise.reject(fsError("EACCES","permission denied: /"));
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such directory: "+n.path));
    if(!p.caps.write) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.write(n.path, value, opts || {}); });
  }

  function remove(path){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/") return Promise.reject(fsError("EACCES","permission denied: /"));
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such entry: "+n.path));
    if(!p.caps.remove) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.remove(n.path); });
  }

  function mkdir(path){
    var n=normalize(path);
    if(!n.ok) return Promise.reject(n.error);
    if(n.path==="/") return Promise.reject(fsError("EEXIST","already exists: /"));
    var p=route(n.path);
    if(!p) return Promise.reject(fsError("ENOENT","no such directory: "+n.path));
    if(!p.caps.mkdir) return Promise.reject(fsError("EACCES","permission denied: "+n.path));
    return Promise.resolve().then(function(){ return p.mkdir(n.path); });
  }

  function exists(path){
    var n=normalize(path);
    if(!n.ok) return Promise.resolve(false);
    return stat(n.path).then(function(){ return true; }, function(e){
      if(e && (e.code==="ENOENT" || e.code==="ENOTDIR")) return false;
      throw e;
    });
  }

  function resetTmp(){
    for(var i=0;i<mounts.length;i++){
      var p=mounts[i];
      if(p.mount==="/tmp" || p.id==="tmp"){
        if(typeof p.resetTmp==="function") return p.resetTmp();
        return undefined;
      }
    }
    return undefined;
  }

  function resolve(cwd, path){ return paths.resolve(cwd, path); }

  return {
    resolve:resolve, stat:stat, list:list, read:read, write:write,
    remove:remove, mkdir:mkdir, exists:exists, resetTmp:resetTmp
  };
}

window.LopdaTermVFS={create:create};
})();
