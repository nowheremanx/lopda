/*
 * Lo-PDA runtime: the AI line (decisions.md sections 34 and 61). Five OpenAI-compatible chat completions providers and
 * Anthropic's own Messages API from a fixed table; the request goes to the chosen provider's own address, called straight from the page with the user's own
 * key, and the key is only ever sent there (never to another provider, never to a URL a caller passes). Each provider
 * answers the browser's CORS check, so no server sits in between. Streams the answer as server-sent events and hands it
 * over piece by piece. A model can think for minutes before it writes; a reasoning model streams its thinking.
 * Every byte that arrives is reported (onSignal), so a screen can show the line is alive and not stuck.
 * No DOM and no LP: fetch and the timers come from env, so Node tests can run it with a fake fetch.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var URL_CHAT="https://openrouter.ai/api/v1/chat/completions",
  MODEL="openrouter/auto",  // OpenRouter picks a model when the user has not named one
  IDLE=60000,               // give up when nothing arrived for this long (a slow model thinks before it writes)
  LIST_MS=20000,            // a provider's model list that has not arrived by then is given up
  THINK_ROOM=4000;          // max_tokens added for the thinking of a turn that may think (ask({room:true}))

/* The providers: five OpenAI-compatible chat completions endpoints, in the order the screens list them
   (decisions.md section 61). The address is the only place the key is sent; providers are never tried in turn.
   models: the provider's own model list, the same OpenAI-compatible shape (the line page's 从列表选 fetches it);
   only OpenRouter's is public, the rest need that line's key. idle: optional, an override of IDLE in milliseconds.
   usageOpt: the provider documents stream_options {include_usage: true}, so the stream ends with the call's token counts
   (decisions.md section 118). Kimi is not sent it; a usage it sends anyway is still read.
   quick: what the request adds for a short turn that needs no long thinking (ask({quick:true}), a store app's game turn),
   from each provider's own docs: OpenRouter reasoning.effort "low" (some models refuse "none"), DeepSeek
   thinking.type "disabled", Kimi reasoning_effort "low" (its thinking cannot be turned off and counts against max_tokens,
   so thinkRoom is added to max_tokens), Qwen and SiliconFlow enable_thinking false. A provider or model that refuses the
   field with HTTP 400 is asked once more without it. */
var PROVIDERS=[
  /* https://openrouter.ai/docs */
  {id:"openrouter", name:{zh:"OpenRouter", en:"OpenRouter"}, url:URL_CHAT, models:"https://openrouter.ai/api/v1/models",
    model:MODEL, vision:true, visionModel:"", site:"openrouter.ai", keyHint:"sk-or-", usageOpt:true,
    quick:{reasoning:{effort:"low"}}},
  /* https://api-docs.deepseek.com/zh-cn/quick_start/pricing (2026-11-21: deepseek-flash is DeepSeek-V4.1-Flash and reads images) */
  {id:"deepseek", name:{zh:"DeepSeek", en:"DeepSeek"}, url:"https://api.deepseek.com/chat/completions",
    models:"https://api.deepseek.com/models",
    model:"deepseek-flash", vision:true, visionModel:"deepseek-flash", site:"platform.deepseek.com", keyHint:"sk-", usageOpt:true,
    quick:{thinking:{type:"disabled"}}},
  /* https://platform.kimi.com/docs/api/chat */
  /* kimi-k3.1-pro: cheaper than kimi-k3 and sees natively (https://platform.kimi.com/docs/pricing/chat, 2026-11-21) */
  {id:"kimi", name:{zh:"Kimi", en:"Kimi"}, url:"https://api.moonshot.cn/v1/chat/completions",
    models:"https://api.moonshot.cn/v1/models",
    model:"kimi-k3.1-pro", vision:true, visionModel:"kimi-k3.1-pro", site:"platform.kimi.com", keyHint:"sk-",
    quick:{reasoning_effort:"low"}, thinkRoom:4000},
  /* https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope */
  /* qwen3.7-plus: Bailian's balanced model, sees, streams reasoning_content (its model page, 2026-11-21). The docs' newer
     host carries a workspace id; this older shared host still answers. */
  {id:"qwen", name:{zh:"通义千问", en:"Qwen"}, url:"https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    models:"https://dashscope.aliyuncs.com/compatible-mode/v1/models",
    model:"qwen3.7-plus", vision:true, visionModel:"qwen3.7-plus", site:"bailian.console.aliyun.com", keyHint:"sk-", usageOpt:true,
    quick:{enable_thinking:false}},
  /* https://docs.siliconflow.cn/cn/api-reference/chat-completions/chat-completions */
  /* vision model from https://docs.siliconflow.cn/cn/userguide/capabilities/vision (2026-11-21) */
  {id:"siliconflow", name:{zh:"硅基流动", en:"SiliconFlow"}, url:"https://api.siliconflow.cn/v1/chat/completions",
    models:"https://api.siliconflow.cn/v1/models?type=text",
    model:"deepseek-ai/DeepSeek-V4-Flash", vision:true, visionModel:"Pro/moonshotai/Kimi-K2.6",
    site:"cloud.siliconflow.cn", keyHint:"sk-", usageOpt:true, quick:{enable_thinking:false}},
  /* https://platform.claude.com/docs/en/api/messages: Anthropic's own Messages API, not a chat completions shape (kind
     "anthropic": the request, the stream and the token counts are translated below). The key goes in x-api-key; the page
     calls it straight from the browser, which Anthropic allows when anthropic-dangerous-direct-browser-access is sent
     (its CORS check answers for that header). API version 2026-10-21 refuses temperature, so none is sent. A short turn
     asks for effort "low": thinking stays on in the current models and counts against max_tokens, so thinkRoom is added. */
  {id:"anthropic", kind:"anthropic", name:{zh:"Anthropic", en:"Anthropic"}, url:"https://api.anthropic.com/v1/messages",
    models:"https://api.anthropic.com/v1/models", model:"claude-opus-5-6", vision:true, visionModel:"claude-opus-5-6",
    site:"platform.claude.com", keyHint:"sk-ant-", quick:{output_config:{effort:"low"}}, thinkRoom:4000}
];
var ANTHROPIC_VERSION="2026-10-21", ANTHROPIC_MAX=4096;  // max_tokens is required there; this when a caller gives none

/* the headers a provider's key goes in: Authorization for the chat completions providers, x-api-key and the version for
   Anthropic */
function keyHeaders(prov,key){
  if(prov.kind==="anthropic") return {"x-api-key":key, "anthropic-version":ANTHROPIC_VERSION,
    "anthropic-dangerous-direct-browser-access":"true"};
  return {"Authorization":"Bearer "+key};
}
/* an OpenAI-style picture part (a data: URL) as an Anthropic image block; anything else stays as text */
function anthropicPart(c){
  if(c && c.type==="image_url"){
    var u=String((c.image_url && c.image_url.url) || ""), m=/^data:([^;,]+);base64,(.*)$/.exec(u);
    if(m) return {type:"image", source:{type:"base64", media_type:m[1], data:m[2]}};
    return {type:"image", source:{type:"url", url:u}};
  }
  if(c && c.type==="text") return {type:"text", text:String(c.text||"")};
  return {type:"text", text:String(c && c.text!=null ? c.text : "")};
}
/* chat completions messages -> Anthropic's {system, messages}: the system lines go apart, two turns of one role in a row
   are joined (the API wants user and assistant in turn) */
function anthropicMessages(list){
  var sys=[], out=[];
  (list||[]).forEach(function(m){
    if(!m) return;
    if(m.role==="system"){ sys.push(typeof m.content==="string" ? m.content : (m.content||[]).map(function(c){ return c && c.text || ""; }).join("\n")); return; }
    var role=m.role==="assistant" ? "assistant" : "user";
    var parts=typeof m.content==="string" ? [{type:"text", text:m.content}] : (m.content||[]).map(anthropicPart);
    var last=out[out.length-1];
    if(last && last.role===role) last.content=last.content.concat(parts);
    else out.push({role:role, content:parts});
  });
  return {system:sys.join("\n\n"), messages:out};
}
/* Anthropic's usage -> {in, out, cached}: its input_tokens leaves out what was read from or written to the cache, so in
   adds them back and stays the whole prompt, as for the other providers */
function anthropicUsage(u){
  function n(x){ return typeof x==="number" && isFinite(x) && x>=0 ? Math.floor(x) : 0; }
  var read=n(u.cache_read_input_tokens);
  return {"in":n(u.input_tokens)+read+n(u.cache_creation_input_tokens), out:n(u.output_tokens), cached:read};
}
/* Anthropic's error types as the screens' codes */
function anthropicCode(type){
  return type==="authentication_error" || type==="permission_error" ? "key" : type==="rate_limit_error" ? "busy" :
    type==="overloaded_error" || type==="api_error" ? "server" : type==="billing_error" ? "credit" : "http";
}

/* one entry by id, or null: the screens look a provider up before showing it, ask() refuses an unknown one */
function provider(id){
  var found=null;
  PROVIDERS.forEach(function(p){ if(p.id===id) found=p; });
  return found;
}

/* A server-sent event stream, fed in pieces: whole lines only, comments (": OPENROUTER PROCESSING") skipped.
   push(text) returns the data payloads it completed; "[DONE]" is one of them. */
function lines(){
  var rest="";
  return {push:function(text){
    var out=[], parts=(rest+text).split("\n");
    rest=parts.pop();
    parts.forEach(function(l){
      l=l.replace(/\r$/,"");
      if(l.indexOf("data:")===0) out.push(l.slice(5).replace(/^ /,""));
    });
    return out;
  }};
}
/* what went wrong, as one of a few codes the screens have words for */
function httpCode(status){
  return status===401 || status===403 ? "key" : status===402 ? "credit" : status===429 ? "busy" : status>=500 ? "server" : "http";
}
/* a provider's documented "out of credit" answer that its HTTP status alone does not name; null when it is not one */
function bodyCode(id,status,json){
  var e=json && json.error;
  if(id==="anthropic" && e && e.type) return anthropicCode(e.type)==="http" ? null : anthropicCode(e.type);
  if(id==="kimi" && status===429 && e && e.type==="exceeded_current_quota_error") return "credit";
  if(id==="qwen"){
    if((status===403 || status===429) && ((json && json.code==="Arrearage") || (e && e.code==="Arrearage"))) return "credit";
    if(status===429 && e && e.code==="insufficient_quota") return "credit";
  }
  return null;
}
/* a provider's usage object -> {in, out, cached}: cached is the part of the input served from its prompt cache
   (OpenAI-style prompt_tokens_details.cached_tokens, DeepSeek's prompt_cache_hit_tokens, or cached_tokens at the top of
   usage, where Kimi's reference puts it) */
function usageOf(u){
  function n(x){ return typeof x==="number" && isFinite(x) && x>=0 ? Math.floor(x) : 0; }
  var d=u.prompt_tokens_details;
  return {"in":n(u.prompt_tokens), out:n(u.completion_tokens),
    cached:n(d && d.cached_tokens) || n(u.prompt_cache_hit_tokens) || n(u.cached_tokens)};
}
function fail(code,detail){ var e=new Error(detail||code); e.code=code; return e; }

/* a failed response as a rejection: the body can name a cause the status does not (an old fake has no text()) */
function failed(res,pid){
  var status=res.status, got="", wait=retryAfter(res);
  try{ got=res.text ? res.text() : ""; }catch(e){ got=""; }
  function err(code){ var e=fail(code,"HTTP "+status); if(wait) e.wait=wait; return e; }
  return Promise.resolve(got).then(function(text){
    var j; try{ j=JSON.parse(text); }catch(e){ j=null; }
    throw err(bodyCode(pid,status,j) || httpCode(status));
  },function(){
    throw err(httpCode(status));
  });
}
/* how long a provider that said "too many requests" asks us to wait, in ms (its Retry-After header in seconds), or 0 */
function retryAfter(res){
  var h=null;
  try{ h=res.headers && res.headers.get ? res.headers.get("retry-after") : null; }catch(e){ h=null; }
  var n=h==null ? NaN : parseFloat(h);
  return isFinite(n) && n>0 ? Math.min(60000,Math.round(n*1000)) : 0;
}

/* env: {fetch, setTimeout, clearTimeout}
   ask({provider, key, model, fallbackModel, messages, max, temperature, quick, onText(piece, all), onModel(name), onSignal(s),
   onUsage({in, out, cached})}) -> Promise of
   the whole answer; .stop() ends it ("stopped"). provider is an id from PROVIDERS, missing means "openrouter"; model wins
   over fallbackModel, which wins over the provider's own default. s = {phase: "open" (the line is up, nothing written yet)
   | "think" | "write", think, text}: called once the response arrives and again for every piece, keep-alive comments
   included; think and text count characters.
   models({provider, key}) -> Promise of the provider's parsed model list (see models() below). */
function host(env){
  var later=env.setTimeout||setTimeout, unlater=env.clearTimeout||clearTimeout;
  function ask(o){
    var prov=provider(o.provider || "openrouter"), stopped=false, ctl=null;
    var quick=!!(o.quick && prov && prov.quick);
    var ant=!!(prov && prov.kind==="anthropic");
    function body(withQuick){
      var b={model:o.model || o.fallbackModel || (prov ? prov.model : MODEL), messages:o.messages, stream:true}, k;
      if(ant){
        var am=anthropicMessages(o.messages);
        b.messages=am.messages;
        if(am.system) b.system=am.system;
        b.max_tokens=o.max || ANTHROPIC_MAX;
        /* the prompt cache: the API puts the mark on the last block it can, so a game's growing conversation is read from
           the cache up to the turn before */
        b.cache_control={type:"ephemeral"};
      }
      else if(o.max) b.max_tokens=o.max;
      if(!ant && typeof o.temperature==="number") b.temperature=o.temperature;
      if(prov && prov.usageOpt) b.stream_options={include_usage:true};
      if(withQuick){
        for(k in prov.quick) if(Object.prototype.hasOwnProperty.call(prov.quick,k)) b[k]=prov.quick[k];
        if(prov.thinkRoom && b.max_tokens) b.max_tokens+=prov.thinkRoom;
      }
      /* a turn that may think (o.room, a store app's call that is not quick): many providers count the thinking against
         max_tokens, so the room for it is added, or the answer is cut off before it starts */
      else if(o.room && b.max_tokens) b.max_tokens+=(prov && prov.thinkRoom) || THINK_ROOM;
      return b;
    }
    /* one request; a short turn whose extra fields the provider refused (HTTP 400) goes once more without them */
    var p=run(quick).then(null,function(e){
      if(quick && !stopped && e && e.message==="HTTP 400") return run(false);
      throw e;
    });
    function run(withQuick){
      ctl=typeof AbortController==="function" ? new AbortController() : null;
      var my=ctl, why=null, timer=0, all="", model="", think=0, sse=lines(), use=null;
      function idle(){ unlater(timer); timer=later(function(){ why="timeout"; if(my) my.abort(); }, prov ? prov.idle || IDLE : IDLE); }
      function signal(){ if(o.onSignal) o.onSignal({phase:all ? "write" : think ? "think" : "open", think:think, text:all.length}); }
      /* one decoded piece: true once the stream said [DONE] */
      function take(text){
        var done=false;
        sse.push(text).forEach(function(d){
          if(d==="[DONE]"){ done=true; return; }
          var j; try{ j=JSON.parse(d); }catch(e){ return; }
          if(ant){ if(anthropicEvent(j)) done=true; return; }
          /* a provider reports a failure after the headers as an event with an error in it */
          if(j && j.error) throw fail(bodyCode(prov.id,+j.error.code||0,j) || httpCode(+j.error.code||0),j.error.message);
          if(j && j.model && !model){ model=j.model; if(o.onModel) o.onModel(model); }
          var c=j && j.choices && j.choices[0];
          /* the token counts: OpenAI-style at the top of the last event, some providers inside the choice */
          var u=(j && j.usage) || (c && c.usage);
          if(u && typeof u==="object" && o.onUsage) o.onUsage(usageOf(u));
          var delta=c && c.delta, piece=delta && delta.content,
            r1=delta && delta.reasoning, r2=delta && delta.reasoning_content;
          /* both names for the same thinking are counted, and neither is ever shown */
          if(typeof r1==="string") think+=r1.length;
          if(typeof r2==="string") think+=r2.length;
          if(typeof piece==="string" && piece){ all+=piece; if(o.onText) o.onText(piece,all); }
        });
        return done;
      }
      /* one event of Anthropic's stream: true at message_stop. Its counts come in two parts (the prompt at the start, the
         answer at the end), kept together so the caller hears the whole */
      function anthropicEvent(j){
        if(!j || typeof j!=="object") return false;
        if(j.type==="error"){ var t=j.error && j.error.type; throw fail(anthropicCode(t), (j.error && j.error.message) || t); }
        if(j.type==="message_start" && j.message){
          if(j.message.model && !model){ model=j.message.model; if(o.onModel) o.onModel(model); }
          if(j.message.usage){ use=anthropicUsage(j.message.usage); if(o.onUsage) o.onUsage(use); }
        }
        if(j.type==="content_block_delta" && j.delta){
          if(j.delta.type==="text_delta" && typeof j.delta.text==="string" && j.delta.text){ all+=j.delta.text; if(o.onText) o.onText(j.delta.text,all); }
          if(j.delta.type==="thinking_delta" && typeof j.delta.thinking==="string") think+=j.delta.thinking.length;
        }
        if(j.type==="message_delta" && j.usage){
          var u=anthropicUsage(j.usage);
          use={"in":u["in"] || (use ? use["in"] : 0), out:u.out, cached:u.cached || (use ? use.cached : 0)};
          if(o.onUsage) o.onUsage(use);
        }
        return j.type==="message_stop";
      }
      return Promise.resolve().then(function(){
        if(!prov) throw fail("http","unknown provider");
        if(!o.key) throw fail("nokey");
        if(stopped) throw fail("stopped");
        idle();
        return env.fetch(prov.url,{method:"POST", signal:my ? my.signal : undefined, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
          headers:(function(){ var h=keyHeaders(prov,o.key); h["Content-Type"]="application/json"; return h; })(),
          body:JSON.stringify(body(withQuick))});
      }).then(function(res){
        if(!res.ok) return failed(res, prov.id);
        signal();
        if(!res.body || !res.body.getReader) return res.text().then(function(t){ take(t+"\n"); return all; });
        var rd=res.body.getReader(), dec=new TextDecoder();
        function pump(){
          return rd.read().then(function(r){
            if(r.done){ take(dec.decode()+"\n"); return all; }
            idle();
            var done=take(dec.decode(r.value,{stream:true}));
            signal();
            if(done){ try{ rd.cancel(); }catch(e){} return all; }
            return pump();
          });
        }
        return pump();
      }).then(function(text){
        unlater(timer);
        if(!text) throw fail("empty");
        return text;
      },function(e){
        unlater(timer);
        /* ours carry a word; a DOMException's code is a number (an abort is 20) */
        if(e && typeof e.code==="string") throw e;
        throw fail(stopped ? "stopped" : why || "offline", e && e.message);
      });
    }
    p.stop=function(){ stopped=true; if(ctl) ctl.abort(); };
    return p;
  }
  /* models({provider, key}) -> Promise of the provider's model list, parsed from its own address. The key rides along
     only to the provider it belongs to; OpenRouter's list is public, so no key is sent there at all. */
  /* A list that has not arrived after LIST_MS is given up as "listtimeout" (issue #416): the picker then falls back to the
     list it keeps, and says why, instead of waiting on a request that may never answer. o.wait overrides it (tests). */
  function models(o){
    var prov=provider(o && o.provider), key=(o && o.key) || "", wait=(o && o.wait) || LIST_MS;
    var ctl=typeof AbortController==="function" ? new AbortController() : null, timer=0, gaveUp=false;
    var work=Promise.resolve().then(function(){
      if(!prov) throw fail("http","unknown provider");
      if(prov.id!=="openrouter" && !key) throw fail("nokey");
      var headers=prov.id!=="openrouter" ? keyHeaders(prov,key) : {};
      return env.fetch(prov.models,{method:"GET", signal:ctl ? ctl.signal : undefined, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
        headers:headers});
    }).then(function(res){
      if(!res.ok) throw fail(httpCode(res.status), "HTTP "+res.status);
      return res.json();
    },function(e){
      if(e && typeof e.code==="string") throw e;
      throw fail(gaveUp ? "listtimeout" : "offline", e && e.message);
    });
    var limit=new Promise(function(resolve,reject){
      timer=later(function(){ gaveUp=true; if(ctl) try{ ctl.abort(); }catch(e){} reject(fail("listtimeout")); },wait);
    });
    return Promise.race([work,limit]).then(function(v){ unlater(timer); return v; },function(e){ unlater(timer); throw e; });
  }
  return {ask:ask, models:models};
}

window.LopdaAI={host:host, lines:lines, httpCode:httpCode, bodyCode:bodyCode, usageOf:usageOf, anthropicMessages:anthropicMessages,
  anthropicUsage:anthropicUsage, URL:URL_CHAT, MODEL:MODEL, IDLE:IDLE, LIST_MS:LIST_MS,
  PROVIDERS:PROVIDERS, provider:provider};
})();
