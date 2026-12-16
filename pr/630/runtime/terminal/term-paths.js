/*
 * Lo-PDA Terminal: the virtual path resolver (M3).
 *
 * One pure function. It turns the shell's working directory and the path the player typed into one
 * normalized absolute path: absolute or relative, `.` and `..`, repeated slashes and a trailing
 * slash all collapse, and `..` can never climb above `/`. `~` is an ordinary character.
 *
 *   LopdaTermPaths.resolve(cwd, path) ->
 *     {ok:true, path} | {ok:false, code:"EINVAL", message}
 *
 * A non-string path, a NUL byte or a path longer than 1024 characters is EINVAL. An unusual cwd
 * falls back to `/`; the cwd is the shell's own, never player input.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var MAX_PATH=1024;

function fail(message){
  return {ok:false, code:"EINVAL", message:String(message || "invalid path")};
}

/* segments of a path, with `.` and `..` applied; never empty, so the join is always a path */
function segments(path){
  var out=[], parts=String(path).split("/"), i;
  for(i=0;i<parts.length;i++){
    var part=parts[i];
    if(!part || part===".") continue;
    if(part===".."){
      if(out.length) out.pop();
      continue;
    }
    out.push(part);
  }
  return out;
}

function resolve(cwd, path){
  if(typeof path!=="string") return fail("path must be a string");
  if(path.length>MAX_PATH) return fail("path is too long");
  if(path.indexOf("\u0000")>=0) return fail("path contains a NUL byte");

  var base="/";
  if(typeof cwd==="string" && cwd.charAt(0)==="/" && cwd.length<=MAX_PATH && cwd.indexOf("\u0000")<0)
    base="/"+segments(cwd).join("/");

  var whole = path.charAt(0)==="/" ? path : (base==="/" ? "/" : base+"/")+path;
  return {ok:true, path:"/"+segments(whole).join("/")};
}

window.LopdaTermPaths={resolve:resolve, MAX_PATH:MAX_PATH};
})();
