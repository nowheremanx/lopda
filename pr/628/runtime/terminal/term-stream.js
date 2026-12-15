/*
 * Lo-PDA Terminal: streams (M2).
 *
 * The one shape every command produces and consumes:
 *   Chunk = {kind:"text", text} | {kind:"lines", lines:[string]} | {kind:"json", value}
 *
 * Builders: text(str), lines(arr), json(value).
 *
 * Two kinds of pipe:
 *   buffer(capBytes) -> {writer, reader, size, truncated}
 *     Collects everything a command writes, up to capBytes characters (1 MiB by default). Once the
 *     cap is reached the whole chunk that would cross it is dropped and `truncated` becomes true, so
 *     memory stays bounded; a chunk is never cut in half. `size` and `truncated` are live fields.
 *     Used for redirection, where the executor wants the text once at the end.
 *   pipe(highWater) -> {writer, reader}
 *     A live, bounded queue between two concurrently running stages. `writer.write(chunk)` resolves
 *     when the queue has room (queued size below highWater, 64 KiB by default), so a fast producer
 *     parks until the consumer reads; the promise is the backpressure. `writer.close()` queues end
 *     of file, and `reader.read()` resolves with the next chunk or null at EOF.
 *     `reader.close()` is how an early consumer (head, cancellation) hangs up: it clears the queue,
 *     wakes its own read, rejects writes still parked with {code:"EPIPE"}, and makes every later
 *     write reject the same way. A producer treats EPIPE as an ordinary early close.
 *
 * Every reader also converts the stream for a command that does not want chunks:
 *   text()  concatenates: text chunks as text; each lines chunk as its lines followed by "\n";
 *           json chunks as JSON.stringify (compact).
 *   lines() splits text chunks on "\n", dropping one trailing empty (so "a\nb\n" is ["a","b"] and
 *           "" is []); lines chunks pass through as they are; a json chunk is one JSON line.
 *   json()  returns the last json chunk's value if the stream had one; otherwise JSON.parse of
 *           text(). The stream is consumed either way.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var DEFAULT_CAP=1024*1024;
var DEFAULT_WATER=64*1024;

function text(str){
  return {kind:"text", text:str==null ? "" : String(str)};
}
function lines(arr){
  if(!arr || typeof arr.length!=="number") throw new TypeError("lines() wants an array");
  var out=[], i;
  for(i=0;i<arr.length;i++) out.push(arr[i]==null ? "" : String(arr[i]));
  return {kind:"lines", lines:out};
}
function json(value){
  return {kind:"json", value:value};
}

function chunkSize(chunk){
  var i, n=0;
  if(!chunk) return 0;
  if(chunk.kind==="text") return String(chunk.text==null ? "" : chunk.text).length;
  if(chunk.kind==="lines"){
    if(!chunk.lines || typeof chunk.lines.length!=="number") return 0;
    for(i=0;i<chunk.lines.length;i++) n+=String(chunk.lines[i]==null ? "" : chunk.lines[i]).length+1;
    return n;
  }
  if(chunk.kind==="json"){
    try{ return JSON.stringify(chunk.value).length; }catch(e){ return 0; }
  }
  return 0;
}
function epipe(){
  return {code:"EPIPE", message:"the reader is closed"};
}

/* read the whole stream once; the conversions all use this */
function drain(reader){
  var chunks=[];
  function step(){
    return Promise.resolve(reader.read()).then(function(chunk){
      if(chunk===null || chunk===undefined) return chunks;
      chunks.push(chunk);
      return step();
    });
  }
  return step();
}
function textOf(chunks){
  var out="", i, j;
  for(i=0;i<chunks.length;i++){
    var c=chunks[i];
    if(!c) continue;
    if(c.kind==="text") out+=String(c.text==null ? "" : c.text);
    else if(c.kind==="lines"){
      if(!c.lines) continue;
      for(j=0;j<c.lines.length;j++) out+=String(c.lines[j]==null ? "" : c.lines[j])+"\n";
    }else if(c.kind==="json"){
      out+=JSON.stringify(c.value);
    }
  }
  return out;
}
function linesOf(chunks){
  var out=[], i, j, parts;
  for(i=0;i<chunks.length;i++){
    var c=chunks[i];
    if(!c) continue;
    if(c.kind==="text"){
      parts=String(c.text==null ? "" : c.text).split("\n");
      if(parts.length && parts[parts.length-1]==="") parts.pop();
      for(j=0;j<parts.length;j++) out.push(parts[j]);
    }else if(c.kind==="lines"){
      if(!c.lines) continue;
      for(j=0;j<c.lines.length;j++) out.push(String(c.lines[j]==null ? "" : c.lines[j]));
    }else if(c.kind==="json"){
      out.push(JSON.stringify(c.value));
    }
  }
  return out;
}
function jsonOf(chunks){
  var last=null, found=false, i;
  for(i=0;i<chunks.length;i++){
    if(chunks[i] && chunks[i].kind==="json"){ last=chunks[i].value; found=true; }
  }
  if(found) return last;
  return JSON.parse(textOf(chunks));
}

/* add text/lines/json to a reader built on read() */
function readable(reader){
  reader.text=function(){ return drain(reader).then(textOf); };
  reader.lines=function(){ return drain(reader).then(linesOf); };
  reader.json=function(){ return drain(reader).then(jsonOf); };
  return reader;
}

function buffer(capBytes){
  var cap=typeof capBytes==="number" && capBytes>=0 ? capBytes : DEFAULT_CAP;
  var chunks=[], size=0, truncated=false;
  var readerClosed=false, writerClosed=false;
  var box={writer:null, reader:null, size:0, truncated:false};

  function sync(){ box.size=size; box.truncated=truncated; }
  function canWrite(){ return !readerClosed && !writerClosed; }

  box.writer={
    write:function(chunk){
      if(!canWrite()) return Promise.reject(epipe());
      var n=chunkSize(chunk);
      if(!chunk) return Promise.resolve();
      if(n>0 && size+n>cap){
        truncated=true;
        sync();
        return Promise.resolve();
      }
      chunks.push(chunk);
      size+=n;
      sync();
      return Promise.resolve();
    },
    close:function(){
      writerClosed=true;
      return Promise.resolve();
    }
  };

  box.reader=readable({
    read:function(){
      if(!chunks.length) return Promise.resolve(null);
      return Promise.resolve(chunks.shift());
    },
    close:function(){
      readerClosed=true;
      chunks=[];
      size=0;
      sync();
      return Promise.resolve();
    }
  });

  sync();
  return box;
}

function pipe(highWater){
  var water=typeof highWater==="number" && highWater>0 ? highWater : DEFAULT_WATER;
  var queue=[], queued=0, waitingReads=[], waitingWrites=[];
  var eof=false, writerClosed=false, readerClosed=false;

  function wakeReads(){
    while(waitingReads.length && queue.length){
      var resolve=waitingReads.shift();
      var chunk=queue.shift();
      queued-=chunkSize(chunk);
      resolve(chunk);
    }
    if(!queue.length && eof){
      while(waitingReads.length) waitingReads.shift()(null);
    }
    pumpWrites();
  }
  function push(chunk){
    if(waitingReads.length){
      waitingReads.shift()(chunk);
      pumpWrites();
      return;
    }
    queue.push(chunk);
    queued+=chunkSize(chunk);
  }
  function pumpWrites(){
    while(waitingWrites.length && !readerClosed && !writerClosed){
      if(queue.length && queued>=water) break;
      var w=waitingWrites.shift();
      push(w.chunk);
      w.resolve();
    }
  }
  function rejectWrites(){
    var list=waitingWrites;
    waitingWrites=[];
    for(var i=0;i<list.length;i++) list[i].reject(epipe());
  }

  var writer={
    write:function(chunk){
      if(readerClosed || writerClosed) return Promise.reject(epipe());
      if(!chunk) return Promise.resolve();
      if(!queue.length && !waitingWrites.length){
        push(chunk);
        return Promise.resolve();
      }
      if(!waitingWrites.length && queued<water){
        push(chunk);
        return Promise.resolve();
      }
      return new Promise(function(resolve, reject){
        waitingWrites.push({chunk:chunk, resolve:resolve, reject:reject});
        pumpWrites();
      });
    },
    close:function(){
      if(writerClosed) return Promise.resolve();
      writerClosed=true;
      /* a command that closed without awaiting every write keeps its output */
      while(waitingWrites.length){
        var w=waitingWrites.shift();
        push(w.chunk);
        w.resolve();
      }
      eof=true;
      wakeReads();
      return Promise.resolve();
    }
  };

  var reader=readable({
    read:function(){
      if(queue.length){
        var chunk=queue.shift();
        queued-=chunkSize(chunk);
        pumpWrites();
        return Promise.resolve(chunk);
      }
      if(eof || readerClosed) return Promise.resolve(null);
      return new Promise(function(resolve){ waitingReads.push(resolve); });
    },
    close:function(){
      if(readerClosed) return Promise.resolve();
      readerClosed=true;
      queue=[];
      queued=0;
      while(waitingReads.length) waitingReads.shift()(null);
      rejectWrites();
      return Promise.resolve();
    }
  });

  return {writer:writer, reader:reader};
}

window.LopdaTermStream={text:text, lines:lines, json:json, buffer:buffer, pipe:pipe};
})();
