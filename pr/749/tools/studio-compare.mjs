#!/usr/bin/env node
// Tape4's songwriting, old prompts against new, with a real model and your own key (docs/design/studio.md 12.29):
//
//   node tools/studio-compare.mjs --ref 18095897 --base https://api.deepseek.com --model deepseek-flash
//       [--briefs 3] [--seed 7] [--text "a request of your own"] [--out tape4-compare] [--yes]
//   node tools/studio-compare.mjs --ref 18095897 --fake        (no key: a stand-in model, to try the script)
//
// It writes the same requests twice, with the same dice: once with the runtime/studio-*.js of a git ref, once with the
// working tree's. First it prints a rough token count and asks. Then --out holds every tape as JSON (Tape4 opens them)
// and listen.html: open it in a browser, each request has two songs in an unknown order, pick, then see which was which.
//
// Any chat completions API works. The key is read from TAPE4_KEY (or the variable --key-env names), or typed at a hidden
// prompt; it is sent only to --base and never written or printed. The harness runs in node:vm exactly as on the phone.
import vm from "node:vm";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { askHidden, askYes } from "./werewolf-ai.mjs";

const ROOT = join(import.meta.dirname, "..");
const FILES = ["song", "edit", "styles", "tools", "theory", "critic", "prompts", "ai", "score", "harness"];
const BRIEFS = ["夏天晚上骑车回家，城市流行的感觉", "失恋后的雨夜，慢一点", "an upbeat song for a morning walk"];

/* ref: a git ref to load the files as they were there, or null for the working tree */
export function loadTape4(ref = null, root = ROOT) {
  const ctx = { console, setTimeout, clearTimeout };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of FILES) {
    const path = `runtime/studio-${f}.js`;
    const text = ref ? execFileSync("git", ["show", ref + ":" + path], { cwd: root, encoding: "utf8", maxBuffer: 1 << 24 }) : readFileSync(join(root, path), "utf8");
    vm.runInContext(text, ctx, { filename: path });
  }
  return ctx;
}

/* a stand-in model whose answers pass every check, for --fake and the estimate */
export function fakeChat() {
  return async (messages) => {
    const step = /TAPE4 STEP: (\w+)/.exec(messages[0].content)[1], user = messages[1].content;
    let a;
    if (step === "plan") a = { card: 1, name: "Stand-in", bpm: 80, sections: [
      { id: "intro", chords: [0], groove: "lofi-a", energy: 0, bass: "half", melody: false },
      { id: "verse", chords: [0, 5, 3, 4], groove: "lofi-a", energy: 1, bass: "pulse", melody: true },
      { id: "chorus", chords: [3, 4, 0, 5], groove: "lofi-b", energy: 2, bass: "eighths", melody: true }],
      order: [["intro", 1], ["verse", 2], ["chorus", 2], ["verse", 2], ["chorus", 2]] };
    else if (step === "melody") a = { bars: /SECTION: chorus/.test(user)
      ? [[[2, 7, 0.9], [6, 8, 0.8], [11, 6, 0.8]], [[0, 5, 0.9], [10, 9, 0.8]], { sequence: 1, by: -1 }, [[0, 6, 0.9], [6, 5, 0.8]]]
      : [[[0, 2, 0.9], [3, 3, 0.7], [4, 4, 0.8], [8, 2, 0.8], [12, 1, 0.7]], { repeat: 1, end: [[8, 4, 0.9]] }, { sequence: 1, by: 1 }, [[0, 2, 0.9], [6, -2, 0.7], [8, 0, 0.9]]] };
    else a = { reply: "ok", calls: [] };
    const text = JSON.stringify(a);
    return { text, usage: { in: rough(messages.map((m) => m.content).join("")), out: rough(text), cached: 0 } };
  };
}
/* English prompts run about four characters a token, Chinese about one and a half: close enough for a warning */
export function rough(s) {
  const zh = (s.match(/[\u3400-\u9fff]/g) || []).length;
  return Math.round(zh / 1.5 + (s.length - zh) / 4);
}

/* as the phone asks (runtime/ai.js, use "studio"): the model and the messages, no limit and no quick fields, so a model
   that thinks by default thinks here too; its thinking is in the tokens reported */
function httpChat({ base, key, model }) {
  return async (messages) => {
    const res = await fetch(base.replace(/\/$/, "") + "/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(300000),
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({ model, messages }),
    }).catch((e) => { throw Object.assign(new Error(String(e.message || e)), { code: e.name === "TimeoutError" ? "timeout" : "offline" }); });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error("HTTP " + res.status + " " + (j.error?.message || "")), { code: res.status === 429 ? "busy" : res.status >= 500 ? "server" : "refused" });
    const u = j.usage || {};
    return { text: j.choices?.[0]?.message?.content || "", usage: { in: u.prompt_tokens || 0, out: u.completion_tokens || 0,
      cached: u.prompt_tokens_details?.cached_tokens ?? u.prompt_cache_hit_tokens ?? 0 } };
  };
}

/* one song: the tape, what the critic of the NEW code says of its melodies, and the tokens it took */
export async function song(ctx, { text, seed, chat }) {
  const tok = { in: 0, out: 0, cached: 0, calls: 0, rewrites: 0 }, log = [];
  const ask = (messages) => {
    const p = chat(messages).then(({ text: t, usage: u }) => {
      const last = messages.at(-1).content;
      tok.in += u.in; tok.out += u.out; tok.cached += u.cached; tok.calls++;
      if (/^That JSON was rejected: /.test(last)) tok.rewrites++;
      log.push({ step: /TAPE4 STEP: (\w+)/.exec(messages[0].content)?.[1], asked: messages.slice(1), answer: t });
      return t;
    });
    p.stop = () => {};
    return p;
  };
  const out = await ctx.LopdaStudioHarness.skeleton({ text, ask, rand: ctx.LopdaStudioStyles.seeded(seed), now: Date.now() });
  return { song: JSON.parse(JSON.stringify(out.song)), reply: out.reply, tok, log };
}

/* two plain measures of the complaint: how many melody notes are tones of the chord under them, and how many of a melody's
   notes leave the eighths */
export function measure(ctx, tape) {
  const S = ctx.LopdaSong, seen = [...new Set(tape.song)];
  let notes = 0, inChord = 0, off = 0, leaps = 0;
  for (const p of seen) {
    const N = tape.patterns[p].notes, mel = N.melody.filter((n) => n.vel > 0);
    mel.forEach((n, i) => {
      const ch = N.chords.filter((c) => c.vel > 0 && c.t <= n.t).at(-1) || N.chords.find((c) => c.vel > 0);
      const m = S.noteMidi(tape, "melody", n.deg, n.acc);
      notes++;
      if (ch && Array.from(S.chordNotes(tape, ch.deg, ch.q, ch.acc)).some((x) => (x - m) % 12 === 0)) inChord++;
      if (n.t % (2 * S.STEP)) off++;
      if (i && Math.abs(m - S.noteMidi(tape, "melody", mel[i - 1].deg, mel[i - 1].acc)) >= 5) leaps++;
    });
  }
  const pct = (x) => (notes ? Math.round(100 * x / notes) : 0);
  return { notes, chordTones: pct(inChord), offEighths: pct(off), leaps: pct(leaps) };
}

/* the page: Tape4's own synth and tape colour, inlined, so what is heard is what the phone plays */
export function page(rows, root = ROOT) {
  const read = (f) => readFileSync(join(root, "runtime", f), "utf8");
  const app = read("apps/studio.js"), from = app.indexOf("function soundEvent("), to = app.indexOf("\n}\n", from);
  if (from < 0 || to < 0) throw new Error("runtime/apps/studio.js has no soundEvent");
  const safe = (s) => s.replace(/<\/(script)/gi, "<\\/$1");
  return `<!DOCTYPE html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>四轨机：旧写法和新写法</title>
<style>
body{margin:0 auto;max-width:560px;padding:20px 16px;background:#a3ad7e;color:#1f2a14;font:17px/1.6 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px} section{border-top:2px solid #1f2a14;padding:14px 0} h2{font-size:17px;margin:0 0 8px}
button{min-height:44px;margin:0 6px 6px 0;padding:0 16px;font:inherit;color:#1f2a14;background:#a3ad7e;border:2px solid #1f2a14}
button.on{background:#1f2a14;color:#a3ad7e} p{margin:6px 0} .key{color:#4a5a32}
</style></head><body>
<h1>哪一首更好听？</h1><p>每一题两首歌，要求和骰子都一样，一首用旧写法，一首用新写法，顺序是打乱的。听完选一个，再看答案。</p>
<div id="list"></div><p><button id="show">看答案</button></p>
<script>${safe(read("studio-song.js"))}</script>
<script>${safe(read("studio-synth.js"))}</script>
<script>${safe(read("studio-tape.js"))}</script>
<script>
var SONGS=LopdaSong, SYNTH=LopdaStudioSynth, TAPE=LopdaStudioTape, ROWS=${safe(JSON.stringify(rows))};
${app.slice(from, to + 2)}
var ac=null, now=null, picks={};
function stop(){ if(!now) return; clearInterval(now.timer); now.synth.dispose(); now.tape.dispose(); now.button.classList.remove("on"); now=null; }
function play(song,button){
  var same=now && now.button===button;
  stop(); if(same) return;
  ac=ac||new (window.AudioContext||window.webkitAudioContext)(); ac.resume();
  var tape=TAPE.create(ac,ac.destination), synth=SYNTH.create(ac,tape.input,1.35), at=ac.currentTime+0.15, done=0, total=SONGS.chainTicks(song,song.song), vols={};
  tape.set(song.tape); tape.start(ac.currentTime,SONGS.ticksToSec(total,song.bpm)+3);
  song.tracks.forEach(function(t){ vols[t.id]=t.mute ? 0 : typeof t.vol==="number" ? t.vol : 1; });
  function more(){
    var to=Math.min(total,done+SONGS.TPB*2);
    while(done<total && at+SONGS.ticksToSec(done,song.bpm)<ac.currentTime+1){
      SONGS.chainEvents(song,song.song,done,to).forEach(function(e){ soundEvent(song,e,at+SONGS.ticksToSec(e.tick,song.bpm),song.bpm,synth,vols[e.track]); });
      done=to; to=Math.min(total,done+SONGS.TPB*2);
    }
    if(done>=total && ac.currentTime>at+SONGS.ticksToSec(total,song.bpm)+2) stop();
  }
  now={button:button,synth:synth,tape:tape,timer:setInterval(more,200)}; button.classList.add("on"); more();
}
ROWS.forEach(function(r,i){
  var s=document.createElement("section"), h=document.createElement("h2"), a=document.createElement("p"), b=document.createElement("p"), k=document.createElement("p");
  h.textContent=(i+1)+". "+r.text; k.className="key"; k.id="key"+i; s.append(h,a,b,k);
  r.songs.forEach(function(x,j){ var e=document.createElement("button"); e.textContent="▸ 听"+"甲乙"[j]; e.onclick=function(){ play(x.song,e); }; a.append(e); });
  ["甲好","乙好","差不多"].forEach(function(t,j){ var e=document.createElement("button"); e.textContent=t; e.onclick=function(){ picks[i]=j; b.childNodes.forEach(function(n){ n.classList.toggle("on",n===e); }); }; b.append(e); });
  document.getElementById("list").append(s);
});
document.getElementById("show").onclick=function(){
  ROWS.forEach(function(r,i){
    document.getElementById("key"+i).textContent=r.songs.map(function(x,j){ return "甲乙"[j]+"是"+(x.side==="new" ? "新" : "旧")+"写法："+x.note; }).join("；")+
      (picks[i]==null ? "" : picks[i]===2 ? "。你觉得差不多。" : "。你选了"+(r.songs[picks[i]].side==="new" ? "新" : "旧")+"写法。");
  });
};
</script></body></html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const fake = process.argv.includes("--fake"), ref = arg("--ref", null), out = arg("--out", "tape4-compare");
  if (!ref) { console.error("need --ref <git ref of the old version>"); process.exit(2); }
  const seed = +arg("--seed", Date.now() % 100000), own = arg("--text", "");
  const briefs = own ? [own] : BRIEFS.slice(0, +arg("--briefs", 3));
  const sides = [["old", loadTape4(ref)], ["new", loadTape4()]];
  /* before anything is spent: a stand-in run, and half as much again for the rewrites a real model needs */
  let total = 0;
  for (const [name, ctx] of sides) {
    const r = await song(ctx, { text: briefs[0], seed, chat: fakeChat() });
    console.log(`${name}: at least ${r.tok.calls} calls and about ${r.tok.in + r.tok.out} tokens a song`);
    total += (r.tok.in + r.tok.out) * 1.5 * briefs.length;
  }
  console.log(`${briefs.length * 2} songs: roughly ${Math.round(total / 1000)}k tokens in all, more if the model thinks at length. Seed ${seed}.`);
  let chat = fakeChat();
  if (!fake) {
    const base = arg("--base", ""), model = arg("--model", "");
    if (!base || !model) { console.error("need --base and --model (or --fake)"); process.exit(2); }
    if (!process.argv.includes("--yes") && !(await askYes(`Spend that on ${base} (${model})? [y/N] `))) process.exit(0);
    let key = process.env[arg("--key-env", "TAPE4_KEY")];
    if (!key) key = (await askHidden("API key (not shown, not saved): ")).trim();
    if (!key) { console.error("no key"); process.exit(2); }
    chat = httpChat({ base, key, model });
  }
  mkdirSync(out, { recursive: true });
  const rows = [], ctx = sides[1][1];
  for (let i = 0; i < briefs.length; i++) {
    const made = await Promise.all(sides.map(async ([side, c]) => {
      try {
        const r = await song(c, { text: briefs[i], seed: seed + i, chat }), m = measure(ctx, r.song);
        writeFileSync(join(out, `${i + 1}-${side}.tape.json`), JSON.stringify(r.song, null, 1));
        writeFileSync(join(out, `${i + 1}-${side}.log.json`), JSON.stringify(r.log, null, 1));
        console.log(`${i + 1} ${side}: ${r.song.name} | notes on the chord ${m.chordTones}% | off the eighths ${m.offEighths}% | leaps ${m.leaps}% | ` +
          `${r.tok.calls} calls (${r.tok.rewrites} rewrites), tokens ${r.tok.in}+${r.tok.out}, cached ${r.tok.cached}`);
        return { side, song: r.song, note: `和弦音 ${m.chordTones}%，切分 ${m.offEighths}%，大跳 ${m.leaps}%，${r.tok.in + r.tok.out} token` };
      } catch (e) {
        console.log(`${i + 1} ${side}: failed, ${e.code || ""} ${e.message}`);
        return null;
      }
    }));
    if (made[0] && made[1]) rows.push({ text: briefs[i], songs: Math.random() < 0.5 ? made : made.reverse() });
  }
  if (!rows.length) { console.error("no pair to listen to"); process.exit(1); }
  writeFileSync(join(out, "listen.html"), page(rows));
  console.log(`\nOpen ${join(out, "listen.html")} in a browser.`);
}
