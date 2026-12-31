/*
 * Lo-PDA Terminal: the command registry (M1).
 *
 * Every command is one spec. The registry keeps the first spec registered for a name, refuses a
 * second one, and never copies the spec: the execute function is the command's own.
 *
 *   create() -> {add(spec), get(name), list(), names()}
 *
 * A spec is {name, summary, usage, input, output, execute}; summary is a key in runtime/strings.js,
 * usage is the syntax itself, and execute(argv, ctx) returns a Promise of an exit code.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

function refuse(message){ throw new TypeError(message); }

function create(){
  var all=[], byName=Object.create(null);

  function add(spec){
    if(!spec || typeof spec!=="object") refuse("a command needs a spec");
    if(typeof spec.name!=="string") refuse("a command needs a name");
    if(!spec.name || spec.name!==spec.name.replace(/^\s+|\s+$/g,"") || /\s/.test(spec.name))
      refuse("a command name has no spaces: "+spec.name);
    if(typeof spec.execute!=="function") refuse("a command needs an execute function: "+spec.name);
    if(byName[spec.name]) refuse("a command is already registered: "+spec.name);
    byName[spec.name]=spec;
    all.push(spec);
    return spec;
  }

  return {
    add:add,
    get:function(name){ return byName[name] || null; },
    list:function(){ return all.slice(); },
    names:function(){ return all.map(function(spec){ return spec.name; }); }
  };
}

window.LopdaTermRegistry={create:create};
})();
