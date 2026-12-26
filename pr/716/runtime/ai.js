/*
 * Lo-PDA runtime: the AI line (decisions.md sections 34, 61, 122, 124 and 147). Six OpenAI-style chat completions providers and
 * Anthropic's own Messages API from a fixed table; the request goes to the chosen provider's own address, called straight from the page with the user's own
 * key, and the key is only ever sent there (never to another provider, never to a URL a caller passes). One more entry,
 * "custom", is an OpenAI-compatible service the user typed the address of: that address is stored with its key in one line and
 * is read for that entry only, so a table provider's key can never follow it. The address may also be a model on the player's
 * own computer or home network (Ollama, LM Studio), over plain http and with no key. Each table provider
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
  THINK_ROOM=4000,          // max_tokens added for the thinking of a turn that may think (ask({room:true}))
  NEAR_IDLE=300000,         // a model on this computer is loaded from the disk and then reads the whole prompt before its first word
  NEAR_MS=60000,            // its model list: the browser may be asking the player whether this page may reach the computer
  OLLAMA="http://localhost:11434",  // where Ollama listens unless it is told otherwise (section 147)
  OLLAMA_CTX=8192, OLLAMA_CTX_MAX=262144,  // the context asked of it, doubled while a prompt does not fit
  PROBE_MS=8000;            // the questions asked after a call that failed without a word: a host that has not answered by then is out of reach

/* The providers, in the order the screens list them (decisions.md sections 61 and 122). The address is the only place the key is sent; providers are never tried in turn.
   models: the provider's own model list, the same OpenAI-compatible shape (the line page's 从列表选 fetches it);
   only OpenRouter's is public, the rest need that line's key. idle: optional, an override of IDLE in milliseconds.
   usageOpt: the provider documents stream_options {include_usage: true}, so the stream ends with the call's token counts
   (decisions.md section 118). Kimi is not sent it; a usage it sends anyway is still read.
   quick: what the request adds for a short turn that needs no long thinking (ask({quick:true}), a store app's game turn),
   from each provider's own docs: OpenRouter reasoning.effort "low" (some models refuse "none"), DeepSeek
   thinking.type "disabled", Kimi reasoning_effort "low" (its thinking cannot be turned off and counts against max_tokens,
   so thinkRoom is added to max_tokens), Qwen and SiliconFlow enable_thinking false. A provider or model that refuses the
   field with HTTP 400 is asked once more without it.
   maxField: the name the output limit goes by when it is not max_tokens. noTemp: the provider's models refuse a temperature.
   listKeep / listDrop: which ids of a mixed model list can chat (listed() below). blind: a refusal may come without the
   headers that let a web page read it, so a call that failed without a word is looked into (reason() below). */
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
    site:"platform.claude.com", keyHint:"sk-ant-", quick:{output_config:{effort:"low"}}, thinkRoom:4000},
  /* https://developers.openai.com/api/docs/models and .../api/docs/pricing (2026-12-23): gpt-6.2-sol is the everyday model,
     reads pictures, $2 / $10 per million tokens, on v1/chat/completions. max_tokens is refused there ("Use
     'max_completion_tokens' instead") and so is any temperature but 1 while the model thinks. Sol refuses effort "none", so a
     short turn asks for "low", which every current model takes; the thinking counts against the limit, so thinkRoom is
     added; an older model that does not think is not sent it. Chat completions streams no thinking: a long think is silent, so the line waits longer (idle). /v1/models lists
     every kind of model; the pattern keeps the ones that chat ("pro" and "codex" models answer on the Responses API only). Measured in Safari 27 and Chromium on 2026-12-23 with a wrong key: the CORS check of
     both addresses passes, the chat address's 401 carries no Access-Control-Allow-Origin (the browser hides it), the model
     list's 401 does: hence blind. */
  {id:"openai", name:{zh:"OpenAI", en:"OpenAI"}, url:"https://api.openai.com/v1/chat/completions",
    models:"https://api.openai.com/v1/models", model:"gpt-6.2-sol", vision:true, visionModel:"gpt-6.2-sol",
    site:"platform.openai.com", keyHint:"sk-", usageOpt:true, maxField:"max_completion_tokens", noTemp:true,
    quick:{reasoning_effort:"low"}, thinkRoom:4000, idle:180000, blind:true,
    listKeep:/^(gpt-|chat-|o\d|ft:)/, listDrop:/image|audio|realtime|live|transcribe|tts|instruct|search|codex|-pro\b|cyber|daybreak|rosalind|-oss-/},
  /* The user's own address (decisions.md section 122): any OpenAI-compatible service over https, often a relay. No address,
     model or site here: they are the line's. What it runs is unknown, so the request follows OpenAI's names for the models
     that need them (thinks() below), and one HTTP 400 is answered with the plainest request there is.
     quickNear: what a short turn adds for a model near by (cleanBase()). Ollama refuses "low" for a model that cannot think
     and takes "none" for every model (0.40.25, 2026-12-23). roomNear: the room for thinking then: gpt-oss thinks whatever it is
     told, and a tiny model that runs on until the limit should not take minutes. keyless: may this address go without a key? */
  {id:"custom", custom:true, name:{zh:"自定义", en:"Custom"}, url:"", models:"", model:"", vision:true, visionModel:"",
    site:"", keyHint:"", usageOpt:true, quick:{reasoning_effort:"low"}, quickNear:{reasoning_effort:"none"}, roomNear:1500, thinkRoom:4000, idle:180000, blind:true,
    listDrop:/embed|rerank/i, keyless:function(url){ return !!cleanBase(url).near; }}
];
var ANTHROPIC_VERSION="2026-10-21", ANTHROPIC_MAX=32000;  // max_tokens is required there; this when a caller gives none (a whole program and its thinking; every current model takes it)

/* What a million tokens costs: for the words an app shows its player ("about 0.2 yuan"), never for a bill (decisions.md
   section 152). Change the figures and the date here and nowhere else. Only DeepSeek's own price list so far: its flash is
   what most players run, on DeepSeek's line or through a relay, whose own price is not known here, so the words always
   name whose price it is. A model that is not listed has no price, and the app then speaks of tokens only.
   Each price is [input read from the cache, input, output]. peak: these figures times this at DeepSeek's busy hours. */
var PRICES={at:"2026-12-25", list:[
  /* https://api-docs.deepseek.com/zh-cn/quick_start/pricing (yuan), .../quick_start/pricing (dollars) */
  {of:"DeepSeek", model:/(^|\/)deepseek-(v4(\.1)?-)?flash(-(vision-exp|\d{4}))?$/i, CNY:[0.02,1,4], USD:[0.003,0.15,0.6], peak:2},
  {of:"DeepSeek", model:/(^|\/)deepseek-v4-pro(-\d{4})?$/i, CNY:[0.15,4.5,13.5], USD:[0.022,0.66,1.98], peak:2}
]};
/* 9:00-12:00 and 14:00-18:00 in Beijing, Monday to Friday. Chinese holidays are cheaper too; they are not looked up, so on
   those the figure is too high rather than too low. */
function busyHour(now){
  var d=new Date(now+8*3600000), h=d.getUTCHours(), w=d.getUTCDay();
  return w>0 && w<6 && ((h>=9 && h<12) || (h>=14 && h<18));
}
/* the price of a model right now -> {of, at, peak, CNY:{cached, in, out}, USD:{...}} a million tokens; near is a model on the
   player's own computer, which costs nothing (of ""); null when nobody told us */
function priceOf(model,near,now){
  function row(p,k){ return {cached:p[0]*k, "in":p[1]*k, out:p[2]*k}; }
  var m=String(model||"").trim(), i, p, k;
  /* Ollama passes its "cloud" models on to its own servers, on the player's plan there */
  if(near) return /[:-]cloud$/i.test(m) ? null : {of:"", at:"", peak:false, CNY:row([0,0,0],1), USD:row([0,0,0],1)};
  for(i=0;i<PRICES.list.length;i++) if((p=PRICES.list[i]).model.test(m)){
    k=p.peak && busyHour(now) ? p.peak : 1;
    return {of:p.of, at:PRICES.at, peak:k>1, CNY:row(p.CNY,k), USD:row(p.USD,k)};
  }
  return null;
}

/* the headers a provider's key goes in: Authorization for the chat completions providers, x-api-key and the version for
   Anthropic */
function keyHeaders(prov,key){
  if(prov.kind==="anthropic") return {"x-api-key":key, "anthropic-version":ANTHROPIC_VERSION,
    "anthropic-dangerous-direct-browser-access":"true"};
  return key ? {"Authorization":"Bearer "+key} : {};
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

/* ---- Ollama's own API (decisions.md section 147) ----
   A line made on the Ollama page (ailines.js via:"ollama") speaks Ollama's /api/chat instead of the OpenAI-compatible
   /v1: only there can a call say how much context it needs. Left alone, Ollama gives 4k tokens on a machine with less
   than 24 GB of video memory and drops the oldest messages of a longer conversation without a word (0.40.26, 2026-12-26:
   3,466 of 9,858 tokens arrived), so a player at the table forgets the first days of the game. */
/* chat completions messages -> Ollama's: a picture's base64 goes in images, the words stay one string */
function ollamaMessages(list){
  return (list||[]).map(function(m){
    if(!m || typeof m.content==="string" || !Array.isArray(m.content)) return m;
    var o={role:m.role, content:""}, pics=[];
    m.content.forEach(function(c){
      if(c && c.type==="image_url") pics.push(String((c.image_url && c.image_url.url) || "").replace(/^data:[^,]*,/,""));
      else if(c && typeof c.text==="string") o.content+=(o.content ? "\n" : "")+c.text;
    });
    if(pics.length) o.images=pics;
    return o;
  });
}
/* the smallest step of the context that holds need tokens; few steps, because a model is loaded again for each new size */
function ollamaCtx(need){ var n=OLLAMA_CTX; while(n<need && n<OLLAMA_CTX_MAX) n*=2; return n; }
/* a prompt in tokens, roughly: 0.8 a character of Chinese or Japanese, 0.3 any other. Too low is no harm, Ollama then
   says the right number (tooLong() below) */
function roughTokens(list){
  var n=0;
  (list||[]).forEach(function(m){
    var t=!m ? "" : typeof m.content==="string" ? m.content : (m.content||[]).map(function(c){ if(c && c.type==="image_url") n+=1500; return c && c.text || ""; }).join(" ");
    var wide=t.replace(/[^\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/g,"").length;
    n+=Math.ceil(wide*0.8+(t.length-wide)*0.3)+8;
  });
  return n;
}
/* "request (9858 tokens) exceeds the available context size (4096 tokens)" -> {need, had}, or null */
function tooLong(said){
  var m=/request \((\d+) tokens\) exceeds the available context size \((\d+) tokens\)/.exec(String(said||""));
  return m ? {need:+m[1], had:+m[2]} : null;
}
/* Ollama's list of installed models (/api/tags) -> [{id, size, params, pictures}] of the ones that can chat, the last
   installed first as it sends them, plus cloud: how many it would run on ollama.com instead of here (left out: they are
   neither free nor on this computer). An older Ollama names no capabilities: then the name has to do. */
function ollamaModels(json){
  var out=[]; out.cloud=0;
  (json && Array.isArray(json.models) ? json.models : []).forEach(function(m){
    var id=m && (m.model || m.name), cap=m && Array.isArray(m.capabilities) ? m.capabilities : null;
    if(typeof id!=="string" || !id) return;
    if(m.remote_host || /[:-]cloud$/.test(id)){ out.cloud++; return; }
    if(cap && cap.length ? cap.indexOf("completion")<0 : /embed|rerank/i.test(id)) return;
    out.push({id:id.replace(/:latest$/,""), size:+m.size>0 ? +m.size : 0, params:String((m.details && m.details.parameter_size) || ""),
      pictures:cap && cap.length ? cap.indexOf("vision")>=0 : null});
  });
  return out;
}

/* Is this host near the player? "loopback": the same machine; "local": the home network, a private IPv4 address or a
   .local name, which no public site can hold; "": anywhere else. Only what the name itself proves: a bare "nas" may be anybody. */
function near(hostname){
  var h=String(hostname||"").toLowerCase().replace(/\.$/,""), m;
  if(h==="localhost" || /\.localhost$/.test(h) || h==="[::1]") return "loopback";
  m=/^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h);
  if(m){
    if(m[1]==="127") return "loopback";
    if(m[1]==="10" || (m[1]==="192" && m[2]==="168") || (m[1]==="169" && m[2]==="254") || (m[1]==="172" && +m[2]>=16 && +m[2]<=31)) return "local";
    return "";
  }
  return /[^.]\.local$/.test(h) ? "local" : "";
}
/* The address of a custom line as typed -> {base, host, near?} or {err: "none" | "http" | "bad"}. https, except near the
   player (near() above): there the words and the key never cross the internet, and these servers speak http only. No
   user:password, query or fragment. A whole endpoint (…/chat/completions) is cut back to its base; a bare host gets /v1,
   where these services listen. */
function cleanBase(text){
  var s=String(text==null ? "" : text).replace(/^\s+|\s+$/g,""), u, path, by, out;
  if(!s) return {err:"none"};
  if(!/^[a-z][a-z0-9+.\-]*:\/\//i.test(s)){
    /* no scheme typed: http for a near one, https for the rest */
    try{ u=new URL("http://"+s); }catch(e){ return {err:"bad"}; }
    s=(near(u.hostname) || u.hostname==="0.0.0.0" ? "http" : "https")+"://"+s;
  }
  try{ u=new URL(s); }catch(e){ return {err:"bad"}; }
  /* 0.0.0.0 is where a server listens ("everywhere"), not where to find it */
  if(u.hostname==="0.0.0.0") u.hostname="127.0.0.1";
  by=near(u.hostname);
  if(u.protocol==="http:" && !by) return {err:"http"};
  if(!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password || u.search || u.hash) return {err:"bad"};
  if(!/[.:]/.test(u.hostname) && !by) return {err:"bad"};
  path=u.pathname.replace(/\/+$/,"").replace(/\/(chat\/completions|completions|models)$/,"").replace(/\/+$/,"");
  /* Ollama's own API is at /api on the same port; the OpenAI-compatible one is what is spoken here */
  if(by) path=path.replace(/^\/api(\/(chat|generate|tags))?$/,"");
  out={base:u.origin+(path || "/v1"), host:u.host};
  if(by) out.near=by;
  return out;
}
/* how long a line may stay silent: a provider's own idle, longer for a model near the player */
function patience(prov,base){
  return prov && prov.custom && cleanBase(base).near ? NEAR_IDLE : prov && prov.idle || IDLE;
}
/* where one request goes: the table's own addresses, or for "custom" (and only there) the line's */
function target(prov,base,via){
  if(!prov.custom) return {url:prov.url, models:prov.models};
  var b=cleanBase(base), at;
  if(!b.base) return null;
  if(via==="ollama" && b.near){ at=b.base.replace(/\/v1$/,"")+"/api"; return {url:at+"/chat", models:at+"/tags", loaded:at+"/ps"}; }
  return {url:b.base+"/chat/completions", models:b.base+"/models"};
}
/* OpenAI's thinking models by name, also behind a relay ("openai/gpt-6-luna"): they want max_completion_tokens and no
   temperature, and take reasoning_effort */
function thinks(model){ model=String(model||""); return /(^|\/)(gpt-([5-9]|\d\d)|o\d)/i.test(model) && !/chat/i.test(model); }
/* may this id of the provider's list be offered as a chat model? */
function listed(prov,id){
  if(prov && prov.listDrop && prov.listDrop.test(id)) return false;
  return !(prov && prov.listKeep) || prov.listKeep.test(id);
}

/* one entry by id, or null: the screens look a provider up before showing it, ask() refuses an unknown one */
function provider(id){
  var found=null;
  PROVIDERS.forEach(function(p){ if(p.id===id) found=p; });
  return found;
}

/* A server-sent event stream, fed in pieces: whole lines only, comments (": OPENROUTER PROCESSING") skipped.
   push(text) returns the data payloads it completed; "[DONE]" is one of them. bare: every line is a payload (Ollama's
   own stream, one JSON object a line). */
function lines(bare){
  var rest="";
  return {push:function(text){
    var out=[], parts=(rest+text).split("\n");
    rest=parts.pop();
    parts.forEach(function(l){
      l=l.replace(/\r$/,"");
      if(bare){ if(l) out.push(l); return; }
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
  /* https://developers.openai.com/api/docs/guides/error-codes (2026-12-23): out of money is a 429 like too many requests,
     told apart by its type or code; a country it does not serve is a 403 */
  if(id==="openai" && e){
    if(e.code==="model_not_found") return "model";
    if(e.type==="insufficient_quota" || /^(insufficient_quota|credit_balance_exhausted|(organization|project|api_key)_spend_limit_exceeded|organization_usage_limit_exceeded)$/.test(String(e.code||""))) return "credit";
    if(e.code==="unsupported_country_region_territory") return "region";
  }
  /* the relays people run (one-api, new-api) say these with a 401, 403 or 503 and words of their own */
  if(id==="custom" && e){
    var w=[e.type,e.code,e.message].join(" ");
    /* Ollama: "model requires more system memory (18.1 GiB) than is available (9.6 GiB)" */
    if(/requires more (system |gpu |video )?memory|out of memory|insufficient memory|unable to allocate/i.test(w)) return "memory";
    if(tooLong(e.message)) return "long";
    if(/insufficient_(user_)?quota|insufficient balance|额度不足|额度已用尽|余额不足/i.test(w)) return "credit";
    if(e.code==="model_not_found" || /无可用渠道|无权访问.{0,8}模型|模型.{0,40}不存在|model\b.{0,80}(does not exist|not found)/i.test(w)) return "model";
    if(e.code==="unsupported_country_region_territory") return "region";
  }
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
  /* said: the service's own words, for the line test only (settings.js); an app never hears them. otherMax: it named the
     newer field for the output limit, so the custom line's second try uses the other name */
  function more(e,text,j){
    var m=j && ((j.error && j.error.message) || j.message);
    if(typeof m==="string" && m) e.said=m;
    if(text && text.indexOf("max_completion_tokens")>=0) e.otherMax=true;
    return e;
  }
  return Promise.resolve(got).then(function(text){
    var j; try{ j=JSON.parse(text); }catch(e){ j=null; }
    if(j && typeof j.error==="string") j={error:{message:j.error}};  /* LM Studio says some of them this way */
    throw more(err(bodyCode(pid,status,j) || httpCode(status)),text,j);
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

/* env: {fetch, setTimeout, clearTimeout, page?: {https, webkit}, permission?(name) -> Promise of "granted" | "prompt" |
   "denied" | ""}: page and permission say why a near address did not answer (reason() below).
   ask({provider, base, key, model, fallbackModel, messages, max, temperature, quick, onText(piece, all), onModel(name), onSignal(s),
   onUsage({in, out, cached})}) -> Promise of
   the whole answer; .stop() ends it ("stopped"). provider is an id from PROVIDERS, missing means "openrouter"; model wins
   over fallbackModel, which wins over the provider's own default. s = {phase: "open" (the line is up, nothing written yet)
   | "think" | "write", think, text}: called once the response arrives and again for every piece, keep-alive comments
   included; think and text count characters.
   json: the answer should be a JSON object; only a model near the player is held to it.
   base: the address of a "custom" line (cleanBase()), ignored for every other provider. via: "ollama" speaks Ollama's own
   API there (section 147), and onLoad(ms) then says how long the model took to load, 0 when it was in memory.
   models({provider, base, key}) -> Promise of the provider's parsed model list (see models() below).
   probe({base}) -> Promise of whether a custom line's host answers at all (see probe() below). */
function host(env){
  var later=env.setTimeout||setTimeout, unlater=env.clearTimeout||clearTimeout;
  var ctxOf={};  // the context each Ollama model was last asked for: it only grows, since every other size loads the model again
  function ask(o){
    var prov=provider(o.provider || "openrouter"), stopped=false, ctl=null;
    var quick=!!(o.quick && prov && prov.quick);
    /* OpenAI's older models refuse the field with a 400 a web page cannot read, so it goes only to those that think */
    if(prov && prov.id==="openai" && !thinks(o.model || o.fallbackModel || prov.model)) quick=false;
    var ant=!!(prov && prov.kind==="anthropic"), own=!!(prov && prov.custom), otherMax=false, halt=null;
    var by=own ? cleanBase(o.base).near : "", oll=!!(by && o.via==="ollama"), full=false, extra=(by && prov.quickNear) || (prov && prov.quick);
    /* plain (a custom line's second try after HTTP 400): the model, the messages and the limit, nothing optional */
    function body(withQuick,plain){
      var openai=own && thinks(o.model), maxField=(prov && prov.maxField) || (openai ? "max_completion_tokens" : "max_tokens");
      if(otherMax) maxField=maxField==="max_tokens" ? "max_completion_tokens" : "max_tokens";
      var b={model:o.model || o.fallbackModel || (prov ? prov.model : MODEL), messages:o.messages, stream:true}, k;
      if(oll) return ollamaBody(b,withQuick,plain);
      if(ant){
        var am=anthropicMessages(o.messages);
        b.messages=am.messages;
        if(am.system) b.system=am.system;
        b.max_tokens=o.max || ANTHROPIC_MAX;
        /* the prompt cache: the API puts the mark on the last block it can, so a game's growing conversation is read from
           the cache up to the turn before */
        b.cache_control={type:"ephemeral"};
      }
      else if(o.max) b[maxField]=o.max;
      if(!ant && !plain && !openai && !(prov && prov.noTemp) && typeof o.temperature==="number") b.temperature=o.temperature;
      if(prov && prov.usageOpt && !plain) b.stream_options={include_usage:true};
      /* a small local model often forgets to answer in JSON; Ollama and LM Studio can hold it to that. (json_object, the
         older way to say it, is refused by LM Studio.) The services far away differ too much, and are not asked. */
      if(by && o.json && !plain) b.response_format={type:"json_schema", json_schema:{name:"answer", schema:{type:"object"}}};
      if(withQuick){
        for(k in extra) if(Object.prototype.hasOwnProperty.call(extra,k)) b[k]=extra[k];
        if(prov.thinkRoom && b[maxField]) b[maxField]+=(by && prov.roomNear) || prov.thinkRoom;
      }
      /* a turn that may think (o.room, a store app's call that is not quick): many providers count the thinking against
         max_tokens, so the room for it is added, or the answer is cut off before it starts */
      else if((o.room || (plain && quick)) && b[maxField]) b[maxField]+=(by && quick && prov.roomNear) || (prov && prov.thinkRoom) || THINK_ROOM;
      return b;
    }
    /* Ollama's own names for the same things. truncate:false: a conversation that does not fit is refused (and asked again
       with more room, below) instead of losing its oldest messages; full: the model itself cannot hold more, so the
       oldest go after all */
    function ollamaBody(b,withQuick,plain){
      var room=withQuick ? prov.roomNear : o.room || (plain && quick) ? prov.thinkRoom : 0, key=o.base+" "+b.model;
      b.messages=ollamaMessages(o.messages);
      b.options={num_ctx:ctxOf[key]=Math.max(ctxOf[key]||0,ollamaCtx(roughTokens(o.messages)+(o.max ? o.max+room : THINK_ROOM)))};
      if(o.max) b.options.num_predict=o.max+room;
      if(typeof o.temperature==="number") b.options.temperature=o.temperature;
      b.truncate=full;
      if(withQuick) b.think=false;
      if(o.json && !plain) b.format={type:"object"};
      return b;
    }
    /* the prompt did not fit: what is to be asked again, or null when more room is no help */
    function roomier(e){
      var t=oll && e && e.message==="HTTP 400" && tooLong(e.said), key=o.base+" "+o.model, now=ctxOf[key];
      if(!t || full) return false;
      /* it got less than it was asked for: that is all this model can hold */
      if(t.had<now || now>=OLLAMA_CTX_MAX) full=true;
      else ctxOf[key]=Math.max(now*2,ollamaCtx(t.need+(o.max||0)+1000));
      return true;
    }
    /* one request; a short turn whose extra fields the provider refused (HTTP 400) goes once more without them, and a
       custom line's request goes once more as plain as it can be */
    var p=run(quick).then(null,function(e){
      /* the player has just allowed this page to reach the computer: the same request once more */
      if(e && e.code==="again" && !stopped) return run(quick);
      throw e;
    }).then(null,function again(e){
      if(!stopped && roomier(e)) return run(quick).then(null,again);
      throw e;
    }).then(null,function(e){
      if((quick || own) && !stopped && e && e.message==="HTTP 400"){ otherMax=own && !!e.otherMax; return run(false,own); }
      throw e;
    });
    function run(withQuick,plain){
      ctl=typeof AbortController==="function" ? new AbortController() : null;
      var my=ctl, why=null, timer=0, all="", model="", think=0, sse=lines(oll), use=null, answered=false, status=0, asked="";
      function idle(){ unlater(timer); timer=later(function(){ why="timeout"; if(my) my.abort(); }, patience(prov,o.base)); }
      function signal(){ if(o.onSignal) o.onSignal({phase:all ? "write" : think ? "think" : "open", think:think, text:all.length}); }
      /* one decoded piece: true once the stream said [DONE] */
      function take(text){
        var done=false;
        sse.push(text).forEach(function(d){
          if(d==="[DONE]"){ done=true; return; }
          var j; try{ j=JSON.parse(d); }catch(e){ return; }
          if(ant){ if(anthropicEvent(j)) done=true; return; }
          if(oll){ if(ollamaEvent(j)) done=true; return; }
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
      /* a service that did not stream: the whole answer, or an error under a 200, in one JSON body */
      function whole(text){
        var j, c; try{ j=JSON.parse(text); }catch(e){ j=null; }
        if(!j || j.error) throw fail(j && bodyCode(prov.id,0,j) || "http","an error under a 200");
        c=j.choices && j.choices[0];
        if(j.model && o.onModel) o.onModel(j.model);
        if(j.usage && typeof j.usage==="object" && o.onUsage) o.onUsage(usageOf(j.usage));
        all=c && c.message && typeof c.message.content==="string" ? c.message.content : "";
        if(all && o.onText) o.onText(all,all);
        return all;
      }
      /* one line of Ollama's stream: true at the last, which carries the counts and how long the model took to load */
      function ollamaEvent(j){
        if(!j || typeof j!=="object") return false;
        if(j.error) throw fail(bodyCode(prov.id,0,{error:{message:String(j.error.message || j.error)}}) || "server",String(j.error.message || j.error));
        var m=j.message || {};
        if(j.model && !model){ model=j.model; if(o.onModel) o.onModel(model); }
        if(typeof m.thinking==="string") think+=m.thinking.length;
        if(typeof m.content==="string" && m.content){ all+=m.content; if(o.onText) o.onText(m.content,all); }
        if(j.done!==true) return false;
        if(o.onUsage) o.onUsage(usageOf({prompt_tokens:j.prompt_eval_count, completion_tokens:j.eval_count, cached_tokens:j.prompt_eval_cached_count}));
        if(o.onLoad) o.onLoad(Math.round((+j.load_duration||0)/1e6));
        return true;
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
      /* for the line test's words: the HTTP status that was read (0: none), and the model that was asked for */
      function mark(x){ if(status) x.status=status; x.model=asked; return x; }
      return Promise.resolve().then(function(){
        if(!prov) throw fail("http","unknown provider");
        if(!o.key && !(own && prov.keyless(o.base))) throw fail("nokey");
        var to=target(prov,o.base,o.via);
        if(!to || (own && !o.model)) throw fail("http","no address or model");
        if(stopped) throw fail("stopped");
        idle();
        var send=body(withQuick,plain); asked=send.model;
        /* a custom address may not hand the request on: the key and the words stay with the host the user typed */
        return env.fetch(to.url,{method:"POST", redirect:own ? "error" : "follow", signal:my ? my.signal : undefined, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
          headers:(function(){ var h=keyHeaders(prov,o.key); h["Content-Type"]="application/json"; return h; })(),
          body:JSON.stringify(send)});
      }).then(function(res){
        answered=true; status=res.status;
        if(!res.ok) return failed(res, prov.id);
        signal();
        if(own){
          var type=""; try{ type=String(res.headers.get("content-type")||""); }catch(e){ type=""; }
          /* a web page is not an answer: the address leads to the service's site, not its API */
          if(/text\/html/i.test(type)) throw fail("page","a web page");
          if(!oll && /application\/json/i.test(type)) return res.text().then(whole);
        }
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
        if(!text) throw mark(fail("empty"));
        return text;
      },function(e){
        unlater(timer);
        /* ours carry a word; a DOMException's code is a number (an abort is 20) */
        if(e && typeof e.code==="string") throw mark(e);
        if(why==="timeout" && by && !stopped && !answered) return unasked(o).then(function(yes){ throw mark(fail(stopped ? "stopped" : yes ? "lna" : why)); });
        if(stopped || why || answered || !prov.blind) throw mark(fail(stopped ? "stopped" : why || "offline", e && e.message));
        /* 停止 does not wait for the reason */
        return Promise.race([reason(prov,o),new Promise(function(done){ halt=function(){ done("stopped"); }; })]).then(function(code){ throw mark(fail(stopped ? "stopped" : code, e && e.message)); });
      });
    }
    p.stop=function(){ stopped=true; if(ctl) ctl.abort(); if(halt) halt(); };
    return p;
  }
  /* models({provider, key}) -> Promise of the provider's model list, parsed from its own address. The key rides along
     only to the provider it belongs to; OpenRouter's list is public, so no key is sent there at all. */
  /* A custom line's list is often the first thing asked of it, so when nobody answers the reason is looked for here too. */
  function models(o){
    var prov=provider(o && o.provider);
    return list(o).then(null,function(e){
      if(prov && prov.custom && e && e.code==="listtimeout") return unasked(o).then(function(yes){ throw yes ? fail("lna") : e; });
      if(!(prov && prov.custom && e && e.code==="offline")) throw e;
      return silent(o).then(function(code){
        if(code==="again") return list(o);
        throw fail(code, e.message);
      });
    });
  }
  /* A list that has not arrived after LIST_MS is given up as "listtimeout" (issue #416): the picker then falls back to the
     list it keeps, and says why, instead of waiting on a request that may never answer. o.wait overrides it (tests). */
  /* o.via "ollama": Ollama's own list, with sizes and what each model can do (ollamaModels()); o.loaded: the models in its
     memory now. */
  function list(o){
    var prov=provider(o && o.provider), key=(o && o.key) || "", free=!!(prov && prov.keyless && prov.keyless(o.base));
    var wait=(o && o.wait) || (free ? NEAR_MS : LIST_MS);
    var ctl=typeof AbortController==="function" ? new AbortController() : null, timer=0, gaveUp=false;
    var work=Promise.resolve().then(function(){
      if(!prov) throw fail("http","unknown provider");
      if(prov.id!=="openrouter" && !key && !free) throw fail("nokey");
      var to=target(prov,o.base,o.via);
      if(!to) throw fail("http","no address");
      var headers=prov.id!=="openrouter" ? keyHeaders(prov,key) : {};
      return env.fetch(o.loaded && to.loaded || to.models,{method:"GET", redirect:prov.custom ? "error" : "follow", signal:ctl ? ctl.signal : undefined, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
        headers:headers});
    }).then(function(res){
      if(!res.ok) return failed(res, prov.id);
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
  /* A chat request that failed before any answer could be read. The browser says no more than "failed", so the model list,
     which costs nothing, is asked with the same key: what it answers is the reason. -> "key", "credit", "region", "busy",
     "server": it said so; "hidden": the list is fine, so the chat address refused in words a web page may not read (no
     credit, or not this model, most of the time); for a custom line nobody answered on, what silent() finds; "offline":
     nobody answered. */
  function reason(prov,o){
    return list({provider:prov.id, base:o.base, key:o.key, wait:prov.custom && cleanBase(o.base).near==="loopback" ? NEAR_MS : PROBE_MS}).then(function(){ return "hidden"; },function(e){
      var c=e && e.code;
      if(c==="offline" || c==="listtimeout") return prov.custom ? silent(o) : "offline";
      return typeof c==="string" && c!=="http" && c!=="model" ? c : prov.custom ? "http" : "hidden";
    });
  }
  /* the browser's own permission for a near address: "granted", "prompt", "denied", or "" where there is none */
  function may(o){
    var by=cleanBase(o && o.base).near;
    if(!by || !env.permission) return Promise.resolve("");
    return Promise.resolve().then(function(){ return env.permission(by==="loopback" ? "loopback-network" : "local-network"); }).then(function(s){ return s || ""; },function(){ return ""; });
  }
  /* A request to a near address waits for as long as the browser's question stands there unanswered (Chrome 159; with nothing
     listening it fails at once instead, whatever the permission): a wait that ran out then means nobody said yes. A page
     served over http asks nothing. */
  function unasked(o){
    return env.page && env.page.https ? may(o).then(function(s){ return s==="prompt" || s==="denied"; }) : Promise.resolve(false);
  }
  /* Why a custom line's host said nothing at all. -> "cors": it is there but lets no web page call it; "offline": out of
     reach. Near the player (cleanBase()) there is more to tell: "mixed": this browser (WebKit) keeps an https page from
     every http address, this computer's too; "lna": the player, or a setting, told the browser to keep this page off the
     computer or the home network (Local Network Access: Chrome since 142, Firefox since 153); "down": nobody listens
     there; "again": the player said yes to that question only just now. */
  function silent(o){
    var at=cleanBase(o && o.base), by=at.near, page=env.page || {};
    if(by && page.https && page.webkit && /^http:/.test(at.base)) return Promise.resolve("mixed");
    return may(o).then(function(before){
      if(before==="denied") return "lna";
      return probe(o).then(function(there){
        return may(o).then(function(after){
          if(after==="denied") return "lna";
          if(there) return before==="prompt" && after==="granted" ? "again" : "cors";
          return by ? "down" : "offline";
        });
      });
    });
  }
  /* A browser says the same nothing for "no such host" and "that host does not let web pages call it" (CORS). So
     a custom line's host is asked once more in no-cors mode, without the key and without a word of ours: an answer nobody
     may read still says the host is there. -> true: it answers, so the web page is what it refuses; false: out of reach. */
  function probe(o){
    var to=target(provider("custom"),o && o.base), timer=0;
    if(!to) return Promise.resolve(false);
    var ctl=typeof AbortController==="function" ? new AbortController() : null;
    return Promise.race([
      Promise.resolve().then(function(){
        return env.fetch(to.models,{method:"GET", mode:"no-cors", signal:ctl ? ctl.signal : undefined, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store"});
      }).then(function(){ return true; },function(){ return false; }),
      new Promise(function(done){ timer=later(function(){ if(ctl) try{ ctl.abort(); }catch(e){} done(false); },cleanBase(o && o.base).near==="loopback" ? NEAR_MS : PROBE_MS); })
    ]).then(function(v){ unlater(timer); return v; });
  }
  return {ask:ask, models:models, probe:probe};
}

window.LopdaAI={host:host, lines:lines, httpCode:httpCode, bodyCode:bodyCode, usageOf:usageOf, anthropicMessages:anthropicMessages,
  anthropicUsage:anthropicUsage, URL:URL_CHAT, MODEL:MODEL, IDLE:IDLE, LIST_MS:LIST_MS,
  PROVIDERS:PROVIDERS, provider:provider, cleanBase:cleanBase, listed:listed, patience:patience, PRICES:PRICES, priceOf:priceOf, busyHour:busyHour, OLLAMA:OLLAMA, OLLAMA_CTX:OLLAMA_CTX, ollamaModels:ollamaModels, ollamaMessages:ollamaMessages, ollamaCtx:ollamaCtx};
})();
