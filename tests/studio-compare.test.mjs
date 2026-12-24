// tools/studio-compare.mjs: two songs from one request, the measures, and a listening page that really plays (studio.md 12.29).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadTape4, song, fakeChat, measure, page, rough } from "../tools/studio-compare.mjs";

/* an AudioContext that swallows everything: any property is a callable that returns more of the same; it counts what starts */
function deafAudio(clock) {
  const seen = { starts: 0 };
  const node = () => new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : k === "currentTime" ? clock.t : k === "sampleRate" ? 22050
      : k === "start" ? () => { seen.starts++; } : k === "getChannelData" ? () => new Float32Array(8) : node()),
    set: () => true, apply: () => node(), construct: () => node(),
  });
  return { seen, AudioContext: node() };
}

test("song and measure: a whole tape from the stand-in model, its tokens counted", async () => {
  const ctx = loadTape4();
  const r = await song(ctx, { text: "a walk", seed: 3, chat: fakeChat() });
  assert.equal(ctx.LopdaSong.validate(r.song).error, undefined);
  assert.equal(r.tok.calls, 4);
  assert.ok(r.tok.in > 1000 && r.tok.out > 50);
  const m = measure(ctx, r.song);
  assert.ok(m.notes > 20 && m.chordTones > 0 && m.chordTones <= 100, JSON.stringify(m));
  assert.equal(rough("abcd"), 1);
});

test("the listening page: names neither side before the answer, and its button plays the tape", async () => {
  const ctx = loadTape4(), r = await song(ctx, { text: "a walk", seed: 3, chat: fakeChat() });
  const html = page([{ text: "a </script> walk", songs: [{ side: "new", song: r.song, note: "n" }, { side: "old", song: r.song, note: "o" }] }]);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 4, "a request cannot close the script");
  const clock = { t: 0 }, { seen, AudioContext } = deafAudio(clock), timers = [], all = [];
  const el = () => {
    const e = { childNodes: [], cls: new Set(), append(...x) { this.childNodes.push(...x); } };
    e.classList = { add: (c) => e.cls.add(c), remove: (c) => e.cls.delete(c), toggle: (c, on) => (on ? e.cls.add(c) : e.cls.delete(c)) };
    all.push(e);
    return e;
  };
  const byId = {}, w = { console, AudioContext, setInterval: (f) => timers.push(f), clearInterval: () => { timers.length = 0; },
    document: { createElement: el, getElementById: (id) => all.find((e) => e.id === id) || (byId[id] ||= el()) } };
  w.window = w;
  vm.createContext(w);
  for (const s of scripts) vm.runInContext(s, w);
  const listen = all.find((e) => e.textContent === "▸ 听甲");
  assert.equal(all.some((e) => /新写法|旧写法/.test(e.textContent || "")), false);
  listen.onclick();
  const first = seen.starts;
  assert.ok(first > 0 && listen.cls.has("on"), "the first notes are scheduled");
  clock.t = 5; timers[0]();
  assert.ok(seen.starts > first, "and the tape goes on");
  listen.onclick();
  assert.equal(listen.cls.has("on"), false, "a second tap stops it");
  byId.show.onclick();
  assert.match(all.find((e) => e.id === "key0").textContent, /甲是新写法.*乙是旧写法/);
});
