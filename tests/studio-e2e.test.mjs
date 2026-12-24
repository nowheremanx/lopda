// The four-track tape machine's drum and melodic synth (runtime/studio-synth.js), rendered offline in headless Chromium.
// Needs Playwright, which the repo does not depend on, so these tests skip without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/studio-e2e.test.mjs
// Kept out of tests/e2e.test.mjs so the big suite is not touched by the studio work.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
let server, base, browser;

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw);
});
after(async () => { await browser?.close(); server?.close(); });

async function page(t) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  return { p, errors };
}

/* a blank page with the two studio scripts, and small offline-render helpers (like chipPage in e2e.test.mjs) */
async function studioPage(t, withChip) {
  const { p, errors } = await page(t);
  await p.setContent("<!doctype html><html><body></body></html>");
  await p.addScriptTag({ content: await readFile(join(ROOT, "runtime/studio-song.js"), "utf8") });
  await p.addScriptTag({ content: await readFile(join(ROOT, "runtime/studio-synth.js"), "utf8") });
  await p.addScriptTag({ content: await readFile(join(ROOT, "runtime/studio-tape.js"), "utf8") });
  if (withChip) {
    await p.addScriptTag({ content: await readFile(join(ROOT, "runtime/chip.js"), "utf8") });
    await p.addScriptTag({ content: await readFile(join(ROOT, "registry/apps/paper-tower/src/music.js"), "utf8") });
  }
  await p.evaluate(() => {
    const SR = 22050;
    window.stats = (d) => {
      let peak = 0, sum = 0, last = -1;
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i]);
        if (a > peak) peak = a;
        sum += d[i] * d[i];
        if (a > 1e-4) last = i;
      }
      return { peak, rms: Math.sqrt(sum / d.length), last: last < 0 ? 0 : last / SR, data: d };
    };
    window.maxDiff = (a, b) => {
      let m = 0;
      for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > m) m = d; }
      return m;
    };
    /* one drum alone, into a gain of 1 */
    window.renderDrum = async (kit, drum) => {
      const oc = new OfflineAudioContext(1, SR, SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out);
      synth.hit(kit, drum, 0.02, 1);
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* all four drums on the same step, into a gain of 1: the worst case for headroom */
    window.renderStep = async (kit, vel = 1) => {
      const oc = new OfflineAudioContext(1, SR, SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out);
      for (const drum of ["kick", "snare", "hat", "perc"]) synth.hit(kit, drum, 0.02, vel);
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* one note of one voice, at 0.02 s, into a gain of 1 */
    window.renderNote = async (voice, midi, dur, vel = 1, seconds = 1, opts) => {
      const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out);
      synth.note(voice, midi, 0.02, dur, vel, opts);
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* the song's events through the same choices soundEvent makes (12.20.5): acc, gate, orn and a chord's q */
    window.renderSongEvents = async (song, events, seconds = 1) => {
      const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out);
      for (const e of events) {
        if (!e.vel) continue;
        const at = e.at == null ? LopdaSong.ticksToSec(e.tick, song.bpm) : e.at;
        if (e.track === "drums") synth.hit(LopdaSong.kitOf(song), e.key, at, e.vel);
        else if (e.track === "chords") {
          const notes = LopdaSong.chordNotes(song, e.deg, e.q, e.acc) || [];
          const voice = LopdaSong.voiceOf(song, "chords");
          const dur = LopdaSong.ticksToSec(e.len, song.bpm) * (e.gate || 1);
          const strum = (LopdaStudioSynth.STRUM && LopdaStudioSynth.STRUM[voice]) || 0;
          notes.slice().sort((a, b) => a - b).forEach((midi, i) => synth.note(voice, midi, at + i * strum, dur, e.vel));
        } else {
          const midi = LopdaSong.noteMidi(song, e.track, e.deg, e.acc);
          if (midi == null) continue;
          const dur = Math.max(0.05, LopdaSong.ticksToSec(e.len, song.bpm) * (e.gate || 1));
          const opts = e.orn === "slide" ? { slide: true } : e.orn === "vib" ? { vib: true } : undefined;
          synth.note(LopdaSong.voiceOf(song, e.track), midi, at, dur, e.vel, opts);
        }
      }
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* drums and notes together; an event is {kit, drum} or {voice, midi, at, dur}, both with at and vel */
    window.renderEvents = async (events, seconds = 1) => {
      const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out);
      for (const e of events) {
        if (e.voice) synth.note(e.voice, e.midi, e.at || 0, e.dur, e.vel == null ? 1 : e.vel);
        else synth.hit(e.kit, e.drum, e.at || 0, e.vel == null ? 1 : e.vel);
      }
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* one snare through the tape chain at a chosen level, and how much the wave moves sample to sample (a cheap
       high-frequency meter: the lowpass and the crush both bring it down) */
    window.renderTape = async (level) => {
      const oc = new OfflineAudioContext(1, Math.ceil(SR * 2), SR);
      const tape = LopdaStudioTape.create(oc, oc.destination);
      tape.set(level);
      tape.start(0, 2);
      const synth = LopdaStudioSynth.create(oc, tape.input);
      synth.hit("soft", "snare", 0.05, 1);
      const d = (await oc.startRendering()).getChannelData(0), s = stats(d);
      let diff = 0, n = 0;
      for (let i = Math.floor(0.05 * SR); i < Math.floor(1.5 * SR); i++) { diff += (d[i] - d[i - 1]) ** 2; n++; }
      tape.dispose(); synth.dispose();
      return { peak: s.peak, rms: s.rms, diff: Math.sqrt(diff / n) };
    };
    /* the largest absolute sample between two times, in seconds */
    window.peakBetween = (d, from, to) => {
      let m = 0;
      for (let i = Math.max(0, Math.floor(from * SR)); i < Math.min(d.length, Math.ceil(to * SR)); i++) m = Math.max(m, Math.abs(d[i]));
      return m;
    };
    /* the fundamental in `d` over [from, to]: normalised autocorrelation, searched around the expected period and
       interpolated between lags. One lag is far too coarse (about 16 cents at 440 Hz / 48 kHz) for a 3-cent check. */
    window.pitchAt = (d, sr, expected, from, to) => {
      const a = Math.max(0, Math.floor(from * sr)), b = Math.min(d.length, Math.floor(to * sr));
      const x = new Float64Array(b - a);
      let mean = 0;
      for (let i = 0; i < x.length; i++) mean += d[a + i];
      mean /= x.length;
      for (let i = 0; i < x.length; i++) x[i] = d[a + i] - mean;
      const period = sr / expected;
      const lo = Math.max(2, Math.floor(period * 0.8)), hi = Math.ceil(period * 1.2);
      const corr = [];
      for (let lag = lo - 1; lag <= hi + 1; lag++) {
        let sum = 0, e0 = 0, e1 = 0;
        for (let i = 0; i + lag < x.length; i++) {
          sum += x[i] * x[i + lag]; e0 += x[i] * x[i]; e1 += x[i + lag] * x[i + lag];
        }
        corr.push(sum / Math.sqrt(e0 * e1 || 1));
      }
      let best = 1;
      for (let i = 1; i < corr.length - 1; i++) if (corr[i] > corr[best]) best = i;
      const y0 = corr[best - 1], y1 = corr[best], y2 = corr[best + 1];
      const denom = y0 - 2 * y1 + y2;
      const delta = Math.abs(denom) > 1e-12 ? 0.5 * (y0 - y2) / denom : 0;
      const freq = sr / (lo - 1 + best + delta);
      return { freq, cents: 1200 * Math.log2(freq / expected) };
    };
    /* `seconds` of the DEMO beat from the song data, swing included; `gain` is the synth's master fader */
    window.renderBeat = async (kit, seconds, gain = 1) => {
      const song = LopdaSong.newSong();
      const ticks = 4 * LopdaSong.STEPS * LopdaSong.STEP;
      const ev = LopdaSong.events(song, 0, 0, ticks);
      const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const synth = LopdaStudioSynth.create(oc, out, gain);
      for (const e of ev) {
        if (e.key) synth.hit(kit, e.key, LopdaSong.ticksToSec(e.tick, song.bpm), e.vel);
      }
      return stats((await oc.startRendering()).getChannelData(0));
    };
    /* the paper tower's title tune through the runtime's own chip, for `seconds` */
    window.renderTune = async (seconds) => {
      const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
      const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      const chip = LopdaChip.create(oc, out, { offline: true });
      chip.play(LopdaChip.parse(PT.MUSIC.title).song, { loop: false, at: 0 });
      chip.pump(1e9);
      return stats((await oc.startRendering()).getChannelData(0));
    };
  });
  return { p, errors };
}

test("studio synth: every drum of both kits sounds, peaks under 0.9, and renders the same twice", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = { drums: [], repeats: {} };
    for (const kit of ["chip", "soft"]) {
      for (const drum of ["kick", "snare", "hat", "perc"]) {
        const a = await renderDrum(kit, drum);
        out.drums.push({ kit, drum, peak: a.peak, last: a.last });
      }
    }
    for (const kit of ["chip", "soft"]) {
      const a = await renderDrum(kit, "snare"), b = await renderDrum(kit, "snare");
      out.repeats[kit] = maxDiff(a.data, b.data);
    }
    return out;
  });
  for (const d of r.drums) {
    t.diagnostic(`${d.kit} ${d.drum}: peak ${d.peak.toFixed(3)}, ends ${d.last.toFixed(3)} s`);
    assert.ok(d.peak > 0.05, `${d.kit} ${d.drum} is audible (peak ${d.peak})`);
    assert.ok(d.peak <= 0.9, `${d.kit} ${d.drum} peak ${d.peak} is under 0.9`);
    assert.ok(d.last < 0.9, `${d.kit} ${d.drum} ends before 0.9 s (${d.last})`);
  }
  /* Chromium's offline renderer can leave a float trace between two identical renders; below 1e-4 it is the same sound */
  for (const kit of ["chip", "soft"]) assert.ok(r.repeats[kit] < 1e-4, `${kit} renders the same twice (max difference ${r.repeats[kit]})`);
  assert.deepEqual(errors, []);
});

test("studio synth: all four drums on one step peak under 0.9", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = {};
    for (const kit of ["chip", "soft"]) out[kit] = await renderStep(kit, 1);
    return out;
  });
  for (const kit of ["chip", "soft"]) {
    t.diagnostic(`${kit} all four: peak ${r[kit].peak.toFixed(3)}`);
    assert.ok(r[kit].peak <= 0.85, `${kit}: all four drums together peak <= 0.85, not just 0.9 (${r[kit].peak})`);
    assert.ok(r[kit].peak > 0.05, `${kit}: the four still sound together (${r[kit].peak})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: the demo beat sits near PAD.music", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, true);
  const r = await p.evaluate(async () => {
    const song = LopdaSong.newSong();
    const seconds = LopdaSong.ticksToSec(4 * LopdaSong.STEPS * LopdaSong.STEP, song.bpm);
    const tune = await renderTune(seconds);
    const soft = await renderBeat("soft", seconds);
    const chip = await renderBeat("chip", seconds);
    return { seconds, tuneRms: tune.rms, tunePeak: tune.peak,
      soft: { rms: soft.rms, peak: soft.peak, ratio: soft.rms / tune.rms },
      chip: { rms: chip.rms, peak: chip.peak, ratio: chip.rms / tune.rms } };
  });
  t.diagnostic(`4 bars at ${r.seconds.toFixed(3)} s; paper-tower title tune rms ${r.tuneRms.toFixed(4)} (peak ${r.tunePeak.toFixed(3)})`);
  for (const kit of ["soft", "chip"]) {
    const b = r[kit];
    t.diagnostic(`${kit} beat: rms ${b.rms.toFixed(4)}, peak ${b.peak.toFixed(3)}, rms ratio ${b.ratio.toFixed(3)}`);
    assert.ok(b.ratio >= 0.5 && b.ratio <= 2, `${kit} beat sits near the tune by rms (${b.ratio})`);
    assert.ok(b.peak <= 0.9, `${kit} beat peak ${b.peak} is under 0.9`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: the master fader lifts a quiet tape and the ceiling catches the loudest one", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t);
  const r = await p.evaluate(async () => {
    const song = LopdaSong.newSong();
    const seconds = LopdaSong.ticksToSec(4 * LopdaSong.STEPS * LopdaSong.STEP, song.bpm);
    const quiet = await renderBeat("soft", seconds, 1);
    const loud = await renderBeat("soft", seconds, 1.35);
    const demo = LopdaSong.demoSong(), ticks = LopdaSong.chainTicks(demo, demo.song), ev = LopdaSong.chainEvents(demo, demo.song, 0, ticks);
    const oc = new OfflineAudioContext(1, Math.ceil(22050 * LopdaSong.ticksToSec(ticks, demo.bpm)), 22050);
    const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
    const synth = LopdaStudioSynth.create(oc, out, 1.35);
    for (const e of ev) {
      if (!e.vel) continue;
      const at = LopdaSong.ticksToSec(e.tick, demo.bpm), dur = LopdaSong.ticksToSec(e.len, demo.bpm);
      if (e.track === "drums") synth.hit(demo.kit, e.key, at, e.vel);
      else if (e.track === "chords") for (const midi of LopdaSong.chordNotes(demo, e.deg)) synth.note(LopdaSong.SOUND.chords, midi, at, dur, e.vel);
      else synth.note(LopdaSong.SOUND[e.track], LopdaSong.noteMidi(demo, e.track, e.deg), at, dur, e.vel);
    }
    const dense = stats((await oc.startRendering()).getChannelData(0));
    return { quiet: { rms: quiet.rms, peak: quiet.peak }, loud: { rms: loud.rms, peak: loud.peak }, dense: dense.peak };
  });
  t.diagnostic(`demo beat at gain 1: rms ${r.quiet.rms.toFixed(4)}, peak ${r.quiet.peak.toFixed(3)}; at 1.35: rms ${r.loud.rms.toFixed(4)}, peak ${r.loud.peak.toFixed(3)}; dense song at 1.35: peak ${r.dense.toFixed(3)}`);
  assert.ok(r.loud.rms > r.quiet.rms * 1.2, `the fader makes the tape clearly louder (${r.loud.rms} vs ${r.quiet.rms})`);
  assert.ok(r.loud.peak <= 0.95, `the fader does not clip the demo beat (${r.loud.peak})`);
  assert.ok(r.dense <= 0.95, `the soft ceiling still holds the dense song (${r.dense})`);
  assert.deepEqual(errors, []);
});

test("studio synth: dispose stops later hits; unknown kit or drum is ignored", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const SR = 22050;
    const out = { threw: false };
    /* disposed before any hit: nothing sounds, nothing throws */
    let oc = new OfflineAudioContext(1, SR, SR);
    let gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
    let synth = LopdaStudioSynth.create(oc, gain);
    synth.dispose();
    try {
      synth.hit("chip", "kick", 0.02, 1);
      synth.hit("soft", "snare", 0.03, 1);
      synth.hit("nope", "kick", 0.04, 1);
      synth.hit("chip", "nope", 0.05, 1);
    } catch (e) { out.threw = true; }
    out.silentPeak = stats((await oc.startRendering()).getChannelData(0)).peak;

    /* velocity 0 schedules nothing at all: no envelope starts, so no exponential ramp from zero */
    oc = new OfflineAudioContext(1, SR, SR);
    gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
    synth = LopdaStudioSynth.create(oc, gain);
    try {
      synth.hit("chip", "kick", 0.02, 0);
      synth.hit("soft", "snare", 0.02, 0);
    } catch (e) { out.threw = true; }
    out.zeroPeak = stats((await oc.startRendering()).getChannelData(0)).peak;

    /* dispose disconnects the master, so a hit already scheduled before it is silenced too, and later hits do nothing */
    oc = new OfflineAudioContext(1, SR, SR);
    gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
    synth = LopdaStudioSynth.create(oc, gain);
    try { synth.hit("chip", "nope", 0.01, 1); } catch (e) { out.threw = true; }
    synth.hit("chip", "kick", 0.05, 1);
    synth.dispose();
    try { synth.hit("chip", "kick", 0.3, 1); } catch (e) { out.threw = true; }
    const d = (await oc.startRendering()).getChannelData(0);
    const at = (from, to) => { let m = 0; for (let i = Math.floor(from * SR); i < Math.min(d.length, to * SR); i++) m = Math.max(m, Math.abs(d[i])); return m; };
    out.whole = stats(d).peak;
    out.after = at(0.3, 1);
    return out;
  });
  assert.equal(r.threw, false, "unknown kit or drum and hits after dispose never throw");
  assert.equal(r.silentPeak, 0, "a disposed synth renders silence");
  assert.equal(r.zeroPeak, 0, "velocity 0 schedules no sound");
  assert.equal(r.whole, 0, "the hit scheduled before dispose is silenced too (the master is disconnected)");
  assert.equal(r.after, 0, "nothing sounds after dispose");
  assert.deepEqual(errors, []);
});

test("studio synth: every melodic voice sounds low and high, under its target, and renders the same twice", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const targets = { bass: 0.30, keys: 0.075, pluck: 0.28 };
  const pitches = { bass: [33, 57], keys: [48, 72], pluck: [57, 84] };
  const r = await p.evaluate(async (pitches) => {
    const out = { notes: [] };
    for (const voice of Object.keys(pitches)) {
      for (const midi of pitches[voice]) {
        const a = await renderNote(voice, midi, 0.4);
        const b = await renderNote(voice, midi, 0.4);
        out.notes.push({ voice, midi, peak: a.peak, last: a.last, diff: maxDiff(a.data, b.data) });
      }
    }
    return out;
  }, pitches);
  for (const n of r.notes) {
    t.diagnostic(`${n.voice} ${n.midi}: peak ${n.peak.toFixed(4)}, ends ${n.last.toFixed(3)} s`);
    assert.ok(n.peak > 0.02, `${n.voice} ${n.midi} is audible (peak ${n.peak})`);
    assert.ok(n.peak <= targets[n.voice] * 1.1, `${n.voice} ${n.midi} peak ${n.peak} is under ${(targets[n.voice] * 1.1).toFixed(3)}`);
    assert.ok(n.diff < 1e-4, `${n.voice} ${n.midi} renders the same twice (max difference ${n.diff})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: every 12.20 voice sounds at two pitches, peaks in its track's window and renders the same twice", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  /* bass 0.2-0.36, one chord note 0.04-0.11, melody 0.15-0.28 (section 12.20.2) */
  const voices = {
    pick: { pitches: [33, 57], lo: 0.2, hi: 0.36, seconds: 1.3 },
    sub: { pitches: [33, 57], lo: 0.2, hi: 0.36, seconds: 1.3 },
    guitar: { pitches: [48, 72], lo: 0.04, hi: 0.11, seconds: 1.3 },
    piano: { pitches: [48, 72], lo: 0.04, hi: 0.11, seconds: 1.3 },
    organ: { pitches: [48, 72], lo: 0.04, hi: 0.11, seconds: 1.3 },
    strings: { pitches: [48, 72], lo: 0.04, hi: 0.11, seconds: 1.3 },
    square: { pitches: [57, 79], lo: 0.15, hi: 0.28, seconds: 1.3 },
    reed: { pitches: [57, 79], lo: 0.15, hi: 0.28, seconds: 1.3 },
    bowed: { pitches: [57, 79], lo: 0.15, hi: 0.28, seconds: 1.3 },
  };
  const r = await p.evaluate(async (voices) => {
    const out = { notes: [], strum: LopdaStudioSynth.STRUM };
    for (const voice of Object.keys(voices)) {
      for (const midi of voices[voice].pitches) {
        const a = await renderNote(voice, midi, 0.4, 1, voices[voice].seconds);
        const b = await renderNote(voice, midi, 0.4, 1, voices[voice].seconds);
        out.notes.push({ voice, midi, peak: a.peak, last: a.last, diff: maxDiff(a.data, b.data) });
      }
    }
    return out;
  }, voices);
  assert.equal(r.strum.guitar, 0.012, "the guitar's strum step is exported (low to high, 12 ms)");
  for (const n of r.notes) {
    const w = voices[n.voice];
    t.diagnostic(`${n.voice} ${n.midi}: peak ${n.peak.toFixed(4)}, ends ${n.last.toFixed(3)} s, repeat diff ${n.diff.toExponential(2)}`);
    assert.ok(n.peak > w.lo, `${n.voice} ${n.midi} peak ${n.peak} is above ${w.lo}`);
    assert.ok(n.peak < w.hi, `${n.voice} ${n.midi} peak ${n.peak} is below ${w.hi}`);
    assert.ok(n.diff < 1e-4, `${n.voice} ${n.midi} renders the same twice (max difference ${n.diff})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: both 12.20 kits sound, each drum alone stays under 0.5, all four under 0.9, and render the same twice", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = { drums: [], steps: {}, repeats: {} };
    for (const kit of ["rock", "electro"]) {
      for (const drum of ["kick", "snare", "hat", "perc"]) {
        const a = await renderDrum(kit, drum);
        out.drums.push({ kit, drum, peak: a.peak, last: a.last });
      }
      out.steps[kit] = (await renderStep(kit, 1)).peak;
      const a = await renderDrum(kit, "snare"), b = await renderDrum(kit, "snare");
      out.repeats[kit] = maxDiff(a.data, b.data);
    }
    return out;
  });
  for (const d of r.drums) {
    t.diagnostic(`${d.kit} ${d.drum}: peak ${d.peak.toFixed(3)}, ends ${d.last.toFixed(3)} s`);
    assert.ok(d.peak > 0.03, `${d.kit} ${d.drum} is audible (peak ${d.peak})`);
    assert.ok(d.peak <= 0.5, `${d.kit} ${d.drum} peak ${d.peak} is at most 0.5`);
  }
  for (const kit of ["rock", "electro"]) {
    t.diagnostic(`${kit} all four on one step: peak ${r.steps[kit].toFixed(3)}`);
    assert.ok(r.steps[kit] < 0.9, `${kit}: all four drums together peak under 0.9 (${r.steps[kit]})`);
    assert.ok(r.repeats[kit] < 1e-4, `${kit} renders the same twice (max difference ${r.repeats[kit]})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: the flute sounds at 57 and 79, peaks at 0.22, renders the same twice and stops after its release", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = { notes: [] };
    for (const midi of [57, 79]) {
      const a = await renderNote("flute", midi, 0.4);
      const b = await renderNote("flute", midi, 0.4);
      out.notes.push({ midi, peak: a.peak, last: a.last, diff: maxDiff(a.data, b.data) });
    }
    /* 40 ms attack, a 120 ms release at at+dur: nothing may be left 50 ms after the release */
    const at = 0.05, dur = 0.3, release = 0.12;
    const s = await renderEvents([{ voice: "flute", midi: 57, at, dur }], 1.5);
    out.after = peakBetween(s.data, at + dur + release + 0.05, 1.4);
    out.cut = at + dur + release + 0.05;
    return out;
  });
  for (const n of r.notes) {
    t.diagnostic(`flute ${n.midi}: peak ${n.peak.toFixed(4)}, ends ${n.last.toFixed(3)} s, repeat diff ${n.diff.toExponential(2)}`);
    assert.ok(n.peak > 0.02, `flute ${n.midi} is audible (peak ${n.peak})`);
    assert.ok(n.peak <= 0.22 * 1.1, `flute ${n.midi} peak ${n.peak} is under 0.242`);
    assert.ok(n.diff < 1e-4, `flute ${n.midi} renders the same twice (max difference ${n.diff})`);
  }
  t.diagnostic(`flute after its release at ${r.cut.toFixed(3)} s: peak ${r.after.toExponential(2)}`);
  assert.ok(r.after < 1e-3, `the flute is silent after at + dur + release + 50 ms (${r.after})`);
  assert.deepEqual(errors, []);
});

test("studio synth: pluck stays in tune at 44.1 and 48 kHz", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = [];
    for (const sr of [44100, 48000]) {
      for (const midi of [57, 69, 86]) {
        const oc = new OfflineAudioContext(1, Math.ceil(sr * 0.5), sr);
        const gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
        const synth = LopdaStudioSynth.create(oc, gain);
        synth.note("pluck", midi, 0.02, 0.5, 1);
        const d = (await oc.startRendering()).getChannelData(0);
        const expected = 440 * Math.pow(2, (midi - 69) / 12);
        const m = pitchAt(d, sr, expected, 0.1, 0.4);
        out.push({ sr, midi, expected, freq: m.freq, cents: m.cents });
      }
    }
    return out;
  });
  for (const n of r) {
    t.diagnostic(`${n.sr} Hz, midi ${n.midi}: ${n.freq.toFixed(3)} Hz (wanted ${n.expected.toFixed(3)}), ${n.cents.toFixed(2)} cents`);
    assert.ok(Math.abs(n.cents) <= 3, `${n.sr} Hz midi ${n.midi} is within 3 cents (${n.cents.toFixed(2)})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: bass, keys and pluck stop after their release", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const out = {};
    /* after at + dur + release + 50 ms nothing of the note may be left; the source stops at the release end */
    for (const [voice, dur, release] of [["bass", 0.2, 0.08], ["keys", 0.2, 0.25], ["pluck", 0.2, 0.06]]) {
      const at = 0.05;
      const s = await renderEvents([{ voice, midi: 57, at, dur }], 1.5);
      out[voice] = { peak: s.peak, after: peakBetween(s.data, at + dur + release + 0.05, 1.4), cut: at + dur + release + 0.05 };
    }
    return out;
  });
  for (const voice of ["bass", "keys", "pluck"]) {
    t.diagnostic(`${voice}: peak ${r[voice].peak.toFixed(4)}, after ${r[voice].cut.toFixed(3)} s peak ${r[voice].after.toExponential(2)}`);
    assert.ok(r[voice].peak > 0.02, `${voice} note sounds before its release (${r[voice].peak})`);
    assert.ok(r[voice].after < 1e-3, `${voice} is silent after at + dur + release + 50 ms (${r[voice].after})`);
  }
  assert.deepEqual(errors, []);
});

test("studio synth: a dense hit stays under the soft clip, and the melodic parts alone under 0.6", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const drums = ["kick", "snare", "hat", "perc"].map((drum) => ({ kit: "soft", drum, at: 0 }));
    const bass = { voice: "bass", midi: 45, at: 0, dur: 1 };
    const keys = [57, 60, 67, 71].map((midi) => ({ voice: "keys", midi, at: 0, dur: 1 }));
    const pluck = { voice: "pluck", midi: 69, at: 0, dur: 1 };
    const dense = await renderEvents([...drums, bass, ...keys, pluck], 1.5);
    const melodic = await renderEvents([bass, ...keys, pluck], 1.5);
    return { dense: dense.peak, melodic: melodic.peak };
  });
  t.diagnostic(`soft kit + bass 45 + keys 57 60 67 71 + pluck 69: peak ${r.dense.toFixed(3)}`);
  t.diagnostic(`bass 45 + keys 57 60 67 71 + pluck 69: peak ${r.melodic.toFixed(3)}`);
  assert.ok(r.dense <= 0.95, `the dense hit peaks <= 0.95 (${r.dense})`);
  assert.ok(r.melodic <= 0.6, `the melodic parts alone peak <= 0.6 (${r.melodic})`);
  assert.deepEqual(errors, []);
});

test("studio synth: the four-bar demo pattern with the soft kit peaks under 0.9", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const SR = 22050;
    const song = LopdaSong.newSong();
    const ticks = 4 * LopdaSong.STEPS * LopdaSong.STEP;
    const ev = LopdaSong.chainEvents(song, song.song, 0, ticks);
    const seconds = LopdaSong.ticksToSec(ticks, song.bpm);
    const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
    const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
    const synth = LopdaStudioSynth.create(oc, out);
    for (const e of ev) {
      const at = LopdaSong.ticksToSec(e.tick, song.bpm);
      const dur = LopdaSong.ticksToSec(e.len, song.bpm);
      if (e.track === "drums") synth.hit(song.kit, e.key, at, e.vel);
      else if (e.track === "bass") synth.note(LopdaSong.SOUND.bass, LopdaSong.noteMidi(song, "bass", e.deg), at, dur, e.vel);
      else if (e.track === "chords") {
        for (const midi of LopdaSong.chordNotes(song, e.deg)) synth.note(LopdaSong.SOUND.chords, midi, at, dur, e.vel);
      } else if (e.track === "melody") synth.note(LopdaSong.SOUND.melody, LopdaSong.noteMidi(song, "melody", e.deg), at, dur, e.vel);
    }
    return { kit: song.kit, seconds, events: ev.length, peak: stats((await oc.startRendering()).getChannelData(0)).peak };
  });
  t.diagnostic(`${r.events} events over 4 bars (${r.seconds.toFixed(3)} s) with the ${r.kit} kit: peak ${r.peak.toFixed(3)}`);
  assert.ok(r.peak <= 0.9, `the four-bar demo peaks <= 0.9 (${r.peak})`);
  assert.ok(r.peak > 0.2, `the four-bar demo sounds (${r.peak})`);
  assert.deepEqual(errors, []);
});

test("studio synth: the whole example song, 24 bars of every track through SOUND, peaks under 0.9", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const SR = 22050;
    const song = LopdaSong.demoSong();
    const ticks = LopdaSong.chainTicks(song, song.song);
    const ev = LopdaSong.chainEvents(song, song.song, 0, ticks);
    const seconds = LopdaSong.ticksToSec(ticks, song.bpm);
    const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
    const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
    const synth = LopdaStudioSynth.create(oc, out);
    const used = {};
    for (const e of ev) {
      if (e.vel <= 0) continue; // rests: the synth would ignore vel 0 anyway
      used[e.track] = true;
      const at = LopdaSong.ticksToSec(e.tick, song.bpm);
      const dur = LopdaSong.ticksToSec(e.len, song.bpm);
      if (e.track === "drums") synth.hit(song.kit, e.key, at, e.vel);
      else if (e.track === "chords") {
        for (const midi of LopdaSong.chordNotes(song, e.deg)) synth.note(LopdaSong.SOUND.chords, midi, at, dur, e.vel);
      } else synth.note(LopdaSong.SOUND[e.track], LopdaSong.noteMidi(song, e.track, e.deg), at, dur, e.vel);
    }
    const s = stats((await oc.startRendering()).getChannelData(0));
    return { kit: song.kit, seconds, bars: song.song.length, events: ev.length,
      rests: ev.filter((e) => e.vel === 0).length, used: Object.keys(used).sort(), peak: s.peak, rms: s.rms };
  });
  t.diagnostic(`${r.events} events (${r.rests} rests skipped) over ${r.bars} bars (${r.seconds.toFixed(3)} s) with the ${r.kit} kit: peak ${r.peak.toFixed(3)}, rms ${r.rms.toFixed(4)}`);
  assert.equal(r.bars, 24);
  assert.equal(r.kit, "soft");
  assert.deepEqual(r.used, ["bass", "chords", "drums", "melody"]);
  assert.ok(r.rests > 0, "the song has rests (they are skipped, not played)");
  assert.ok(r.peak <= 0.9, `the whole example song peaks <= 0.9 (${r.peak})`);
  assert.ok(r.peak > 0.2, `the whole example song sounds (${r.peak})`);
  assert.deepEqual(errors, []);
});

test("studio synth: the soft clip leaves a single soft kick alone", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const full = await renderDrum("soft", "kick");
    const half = await renderEvents([{ kit: "soft", drum: "kick", at: 0.02, vel: 0.5 }]);
    return { full: full.peak, half: half.peak };
  });
  t.diagnostic(`soft kick at velocity 1: peak ${r.full.toFixed(4)}; at 0.5: ${r.half.toFixed(4)}`);
  assert.ok(r.full < 0.7, `the kick stays below the clip knee (${r.full})`);
  const off = Math.abs(r.half - r.full * 0.5) / (r.full * 0.5);
  t.diagnostic(`half velocity differs from half the peak by ${(off * 100).toFixed(2)}%`);
  assert.ok(off < 0.01, `velocity 0.5 scales the peak by half within 1% (${off * 100}%)`);
  assert.deepEqual(errors, []);
});

test("studio synth: dispose stops later notes; an unknown voice or bad note args is ignored", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const SR = 22050;
    const out = { threw: false };
    /* unknown voice, a non-finite pitch, zero length and zero velocity schedule nothing and never throw */
    let oc = new OfflineAudioContext(1, SR, SR);
    let gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
    let synth = LopdaStudioSynth.create(oc, gain);
    try {
      synth.note("nope", 60, 0.02, 0.2, 1);
      synth.note("bass", NaN, 0.02, 0.2, 1);
      synth.note("bass", Infinity, 0.02, 0.2, 1);
      synth.note("bass", 45, 0.02, 0, 1);
      synth.note("bass", 45, 0.02, -0.1, 1);
      synth.note("bass", 45, 0.02, 0.2, 0);
      synth.note("keys", 60, 0.02, 0.2, -1);
      synth.note("bass", 45, 0.02, Infinity, 1);
      synth.note("keys", 60, 0.02, Infinity, 1);
      synth.note("bass", 1e6, 0.02, 0.2, 1);
      synth.note("bass", -1e6, 0.02, 0.2, 1);
      synth.note("keys", 1e6, 0.02, 0.2, 1);
      synth.note("keys", -1e6, 0.02, 0.2, 1);
    } catch (e) { out.threw = true; }
    out.badPeak = stats((await oc.startRendering()).getChannelData(0)).peak;

    /* a note already scheduled is silenced by dispose (the master is cut), and later notes do nothing */
    oc = new OfflineAudioContext(1, SR, SR);
    gain = oc.createGain(); gain.gain.value = 1; gain.connect(oc.destination);
    synth = LopdaStudioSynth.create(oc, gain);
    synth.note("bass", 45, 0.05, 0.3, 1);
    synth.dispose();
    try {
      synth.note("bass", 52, 0.3, 0.3, 1);
      synth.note("keys", 60, 0.3, 0.3, 1);
    } catch (e) { out.threw = true; }
    const d = (await oc.startRendering()).getChannelData(0);
    out.whole = stats(d).peak;
    out.after = peakBetween(d, 0.3, 1);
    return out;
  });
  assert.equal(r.threw, false, "bad voices and bad note arguments never throw");
  assert.equal(r.badPeak, 0, "an unknown voice or bad arguments schedule no sound");
  assert.equal(r.whole, 0, "the note scheduled before dispose is silenced too");
  assert.equal(r.after, 0, "nothing sounds after dispose");
  assert.deepEqual(errors, []);
});

test("studio synth: the straight pop example peaks under 0.9 and sounds", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await studioPage(t);
  const r = await p.evaluate(async () => {
    const song = LopdaSong.popSong(0), ticks = LopdaSong.chainTicks(song, song.song);
    const seconds = LopdaSong.ticksToSec(ticks, song.bpm);
    const oc = new OfflineAudioContext(1, Math.ceil(seconds * 22050), 22050);
    const out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
    const synth = LopdaStudioSynth.create(oc, out);
    for (const e of LopdaSong.chainEvents(song, song.song, 0, ticks)) {
      if (!e.vel) continue;
      const at = LopdaSong.ticksToSec(e.tick, song.bpm), dur = LopdaSong.ticksToSec(e.len, song.bpm);
      if (e.track === "drums") synth.hit(song.kit, e.key, at, e.vel);
      else if (e.track === "chords") for (const midi of LopdaSong.chordNotes(song, e.deg)) synth.note(LopdaSong.SOUND.chords, midi, at, dur, e.vel);
      else synth.note(LopdaSong.SOUND[e.track], LopdaSong.noteMidi(song, e.track, e.deg), at, dur, e.vel);
    }
    const d = (await oc.startRendering()).getChannelData(0);
    return Object.assign(stats(d), { seconds, bars: song.song.length });
  });
  assert.ok(r.peak > 0.2, `the pop example sounds (${r.peak})`);
  assert.ok(r.peak <= 0.9, `the pop example peaks under the soft ceiling (${r.peak})`);
  assert.ok(Math.abs(r.seconds - 160) < 10, `about two and a half minutes of music (${r.seconds}s)`);
  assert.deepEqual(errors, []);
});

test("studio tape: position 0 is a clean wire, 4 muffles the same hit, and both still sound", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t);
  const r = await p.evaluate(async () => ({ clean: await renderTape(0), worn: await renderTape(4), again: await renderTape(4) }));
  assert.ok(r.clean.peak > 0.05, `the clean chain still sounds (${r.clean.peak})`);
  assert.ok(r.worn.peak > 0.03, `the worn chain still sounds (${r.worn.peak})`);
  assert.ok(r.worn.diff < r.clean.diff * 0.75, `position 4 takes the top off (${r.worn.diff} vs ${r.clean.diff})`);
  assert.equal(r.worn.peak, r.again.peak, "the same level renders the same twice");
  assert.equal(r.worn.diff, r.again.diff);
  assert.deepEqual(errors, []);
});

/* ---------------- the rhythm screen (runtime/apps/studio.js) ---------------- */
/* the runtime at a chosen viewport; each page is its own browser context, so its store starts empty */
async function rtPage(t, viewport, locale) {
  const p = await browser.newPage({ viewport: viewport || { width: 390, height: 844 }, locale: locale || "zh-CN", hasTouch: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  return { p, errors };
}
const studioLabel = (locale) => (locale === "en-US" ? "Tape4" : "四轨机");
/* the tile, then the screen; the tape is read after open, so wait for the demo kick (step 1) */
async function openTile(p, locale = "zh-CN") {
  await p.locator("#home .app", { hasText: studioLabel(locale) }).click();
  await p.waitForSelector("#v-studio:not([hidden])");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-loaded") === "true");
  await p.waitForFunction(() => document.querySelectorAll("#v-studio .st-cell").length === 16);
  await p.waitForFunction(() => {
    const c = document.querySelector('#v-studio .st-cell[data-step="0"]');
    return c && c.classList.contains("on");
  });
}
async function studioOpen(p, locale = "zh-CN") {
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p, locale);
}
/* HOME is held to leave this program (decisions.md section 90); two presses without a pointer are the keyboard's way out */
const goHome = (p) => p.evaluate(() => { const k = document.getElementById("home-key"); k.click(); k.click(); });
const tourBox = (p) => p.locator("#v-studio .st-tour-box");
const tourText = (p) => p.textContent("#v-studio .st-tour-box p");
/* existing tests that need the whole screen press B once; the first open's tour would cover it */
async function skipTour(p) {
  await p.waitForSelector("#v-studio .st-tour-box");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
}
/* screens that another test only passes through: dismiss a per-screen tour it happens to start (12.10) */
async function skipScreenTour(p) {
  if (await p.locator("#v-studio .st-tour-box").count()) {
    await p.keyboard.press("z");
    await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  }
}
/* The panel shows the existing patterns plus the next empty one. Create patterns one at a time until idx can be
   picked, then pick it (the sheet closes). Leaves idx as the edit pattern. */
async function growToPattern(p, idx) {
  for (let guard = 0; guard < 70; guard++) {
    if (await p.isHidden("#studio-sheet")) await p.click("#studio-pat");
    await p.waitForSelector("#studio-sheet:not([hidden])");
    const target = p.locator(`#studio-sheet .st-pat-btn[data-pat="${idx}"]`);
    if (await target.count()) { await target.click(); return; }
    const buttons = p.locator("#studio-sheet .st-pat-btn");
    assert.ok(await buttons.count() > 0, "the pattern sheet always offers a next pattern");
    await buttons.last().click();
  }
  throw new Error(`could not reach pattern ${idx}`);
}
/* The menu (12.27). Its controls are found by data-act, the same in both languages. */
const act = (p, name) => p.locator(`#studio-sheet [data-act="${name}"]`);
const sheetGone = (p) => p.waitForSelector("#studio-sheet", { state: "hidden" });
async function openMenu(p) {
  await p.click("#studio-menu");
  await p.waitForSelector("#studio-sheet:not([hidden])");
}
/* one of the five tabs: m.file, m.edit, m.song, ai, m.help */
async function openTab(p, id) {
  await openMenu(p);
  await act(p, "tab-" + id).click();
  await p.waitForSelector(`#studio-sheet[data-sheet="${id}"]`);
}
/* the page's way out: \u2715 on a tab, \u25c0 on a page below one */
const sheetOut = (p) => p.locator('#studio-sheet [data-act="close"], #studio-sheet [data-act="back"]').click();
async function closeSheets(p) {
  for (let i = 0; i < 4 && !(await p.isHidden("#studio-sheet")); i++) await sheetOut(p);
  await sheetGone(p);
}
/* the screen's own tour again, from the ? tab */
async function replayTour(p) {
  await openTab(p, "m.help");
  await act(p, "tour").click();
  await p.waitForSelector("#v-studio .st-tour-box");
}
/* the tempo, from 歌曲: each press of + is one BPM */
async function setTempo(p, bpm) {
  await p.click("#studio-tempo");
  await p.waitForSelector('#studio-sheet[data-sheet="m.song"]');
  const now = () => p.textContent("#studio-tempo-val").then((x) => parseInt(x, 10));
  for (let at = await now(); at !== bpm; at = await now()) await act(p, at < bpm ? "tempo-plus" : "tempo-minus").click();
  await closeSheets(p);
}
/* 编辑, with its "where" picked: track, pattern or tape */
async function openEdit(p, where) {
  await openTab(p, "m.edit");
  if (where) await act(p, "where-" + where).click();
}
async function undoFromMenu(p) {
  await openEdit(p);
  await act(p, "undo").click();
  await closeSheets(p);
}
async function clearTape(p) {
  await openEdit(p, "tape");
  await act(p, "clear").click();
  await sheetGone(p);
}
async function enableDeep(p) {
  await openTab(p, "m.song");
  await act(p, "deep-on").click();
  assert.equal(await act(p, "deep-on").getAttribute("aria-pressed"), "true");
  await closeSheets(p);
}
async function exportTape(p, kind) {
  await openTab(p, "m.file");
  await act(p, "export").click();
  await act(p, "export-" + kind).click();
  await act(p, "export-go").click();
}
async function openVersions(p) {
  await openTab(p, "m.file");
  await act(p, "versions").click();
  await p.waitForFunction(() => {
    const sh = document.querySelector('#studio-sheet[data-sheet="versions"]');
    return sh && !/读取中/.test(sh.textContent);
  });
}
async function openScore(p) {
  await openTab(p, "m.file");
  await act(p, "import").click();
  await act(p, "score").click();
  await p.waitForSelector("#studio-score-read");
}
/* the library, with one folder's chip picked */
async function openLibrary(p, folder = "我的磁带") {
  if (await p.isHidden("#studio-sheet")) {
    await openTab(p, "m.file");
    await act(p, "lib").click();
  }
  await p.waitForSelector("#studio-sheet .st-chip");
  await folderChip(p, folder).click();
}
const folderChip = (p, name) => p.locator("#studio-sheet .st-chip", { hasText: name }).first();
const chipTexts = (p) => p.locator("#studio-sheet .st-chip").allTextContents();
const tapes = (p) => p.locator("#studio-sheet .st-spine");
async function openTape(p, name) {
  await p.locator("#studio-sheet .st-spine-open", { hasText: name }).first().click();
  await sheetGone(p);
}
/* the "…" beside a tape: rename, copy, move, export or del */
async function tapeAct(p, name, what) {
  await p.locator("#studio-sheet .st-spine", { hasText: name }).first().locator(".st-dots").click();
  await act(p, "tape-" + what).click();
}
async function nameIt(p, text) {
  await p.waitForSelector("#studio-sheet .st-name");
  await p.fill("#studio-sheet .st-name", text);
  await act(p, "name-ok").click();
}
async function newFolder(p, name) {
  await act(p, "folder-new").click();
  await nameIt(p, name);
  await p.waitForSelector("#studio-sheet .st-chip");
}
async function newTape(p) {
  await act(p, "lib-new").click();
  await sheetGone(p);
}
async function useTemplate(p, name) {
  await openLibrary(p, "示例");
  await p.locator('#studio-sheet [data-act="template"]', { hasText: name }).click();
  await sheetGone(p);
}
async function waitTour(p, re) {
  await p.waitForFunction((src) => {
    const t = document.querySelector("#v-studio .st-tour-box p");
    return t && new RegExp(src).test(t.textContent);
  }, re.source);
}
/* Counts every drum hit and melodic note the studio schedules, and every chainEvents call; installed before boot
   because that is when the synth and the song helper are defined. */
async function hitCountingPage(t) {
  const { p, errors } = await rtPage(t);
  await p.addInitScript(() => {
    let synth, song;
    Object.defineProperty(window, "LopdaSong", {
      configurable: true,
      get() { return song; },
      set(v) {
        if (v && typeof v.chainEvents === "function" && !v.__chainWrapped) {
          const chainEvents = v.chainEvents;
          v.chainEvents = function (sg, chain, from, to) {
            const ev = chainEvents.call(v, sg, chain, from, to);
            window.__studioScheduled = to;      /* the scheduler's frontier after this call */
            window.__studioChain.push({
              chain: chain.slice(), from, to,
              events: ev.map((e) => ({ p: e.p, tick: e.tick, track: e.track, key: e.key, vel: e.vel })),
            });
            return ev;
          };
          const chainAt = v.chainAt;
          v.chainAt = function (sg, chain, tick) {
            if (typeof tick === "number") window.__studioHeard = tick;   /* the tick the player asks about */
            return chainAt.call(v, sg, chain, tick);
          };
          v.__chainWrapped = true;
        }
        song = v;
      }
    });
    Object.defineProperty(window, "LopdaStudioSynth", {
      configurable: true,
      get() { return synth; },
      set(v) {
        if (v && typeof v.create === "function" && !v.__hitsWrapped) {
          const create = v.create;
          v.create = function (ctx, out) {
            const s = create.call(v, ctx, out);
            const hit = s.hit;
            s.hit = function (kit, drum, at, vel) {
              window.__studioHits.push({ kit, drum, at, vel, wall: performance.now() });
              return hit.apply(s, arguments);
            };
            const note = s.note;
            s.note = function (voice, midi, at, dur, vel) {
              window.__studioNotes.push({ voice, midi, at, dur, vel, wall: performance.now() });
              return note.apply(s, arguments);
            };
            return s;
          };
          v.__hitsWrapped = true;
        }
        synth = v;
      }
    });
    window.__studioHits = [];
    window.__studioNotes = [];
    window.__studioChain = [];
    window.__studioHeard = 0;
    window.__studioScheduled = 0;
  });
  return { p, errors };
}
const storedKick = (p, step) => p.evaluate(async (n) => {
  const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
  const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
  return !!item.data().patterns[0].notes.drums.some((x) => x.key === "kick" && Math.round(x.t / 24) === n);
}, step);
const storedSong = (p) => p.evaluate(async () => {
  const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
  const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
  return item.data();
});
/* wait for the debounced save to land in IndexedDB: want.song, or want.pat's track as [t, len, deg] rows.
   Polled from Node: page.waitForFunction does not unwrap an async predicate's promise (it reads the promise as
   truthy), so an async predicate there would pass at once. */
function storedMatches(data, want) {
  if (want.song && JSON.stringify(data.song) !== JSON.stringify(want.song)) return false;
  if (want.key != null && data.key !== want.key) return false;
  if (want.scale != null && data.scale !== want.scale) return false;
  if (want.swing != null && data.swing !== want.swing) return false;
  if (want.tape != null && data.tape !== want.tape) return false;
  if (want.kit != null && data.kit !== want.kit) return false;
  if (want.voice) {
    for (const [id, voice] of Object.entries(want.voice)) {
      const tr = (data.tracks || []).find((x) => x.id === id);
      if (!tr) return false;
      if (voice === null ? typeof tr.voice !== "undefined" : tr.voice !== voice) return false;
    }
  }
  if (want.tracks) {
    for (const [id, fields] of Object.entries(want.tracks)) {
      const tr = (data.tracks || []).find((x) => x.id === id);
      if (!tr) return false;
      for (const [k, v] of Object.entries(fields)) if (tr[k] !== v) return false;
    }
  }
  if (want.pat != null) {
    const pat = data.patterns && data.patterns[want.pat];
    if (!pat) return false;
    if (want.notes) {
      const list = (pat.notes && pat.notes[want.track]) || [];
      if (JSON.stringify(list.map((n) => [n.t, n.len, n.deg])) !== JSON.stringify(want.notes)) return false;
    }
  }
  return true;
}
async function waitStored(p, want, timeout = 6000) {
  const end = Date.now() + timeout;
  for (;;) {
    let data = null;
    try { data = await storedSong(p); } catch { /* not written yet */ }
    if (data && storedMatches(data, want)) return;
    if (Date.now() > end) throw new Error("the stored tape never matched " + JSON.stringify(want));
    await p.waitForTimeout(50);
  }
}
/* one stored note with its 12.20.5 extras; an absent field reads as null */
const storedNote = (p, track, t) => p.evaluate(async ({ track, t }) => {
  const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
  const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
  const list = (item.data().patterns[0].notes && item.data().patterns[0].notes[track]) || [];
  const n = list.find((x) => x.t === t);
  return n ? { acc: n.acc ?? null, gate: n.gate ?? null, orn: n.orn ?? null, q: n.q ?? null } : null;
}, { track, t });
async function waitStoredNote(p, track, t, want, timeout = 6000) {
  const end = Date.now() + timeout;
  for (;;) {
    let got = null;
    try { got = await storedNote(p, track, t); } catch { /* not written yet */ }
    if (got && Object.entries(want).every(([k, v]) => got[k] === v)) return got;
    if (Date.now() > end) throw new Error(`stored ${track} note at ${t} never matched ${JSON.stringify(want)} (got ${JSON.stringify(got)})`);
    await p.waitForTimeout(50);
  }
}
/* the kick steps of one stored pattern, as 0-based step numbers */
async function waitKicks(p, pat, steps, timeout = 6000) {
  const end = Date.now() + timeout;
  for (;;) {
    let data = null;
    try { data = await storedSong(p); } catch { /* not written yet */ }
    const list = data && data.patterns[pat] ? data.patterns[pat].notes.drums : null;
    if (list) {
      const got = list.filter((n) => n.key === "kick").map((n) => Math.round(n.t / 24));
      if (JSON.stringify(got) === JSON.stringify(steps)) return;
    }
    if (Date.now() > end) throw new Error(`stored pattern ${pat} kicks never became ${JSON.stringify(steps)}`);
    await p.waitForTimeout(50);
  }
}
const cellOn = (p, step) => p.locator(`#v-studio .st-cell[data-step="${step}"]`).evaluate((c) => c.classList.contains("on"));
async function cellWidths(p) {
  return p.$$eval("#v-studio .st-cell", (cells) => cells.map((c) => {
    const b = c.getBoundingClientRect();
    return { w: b.width, h: b.height };
  }));
}
/* a stored demo tape with a chosen chain and tempo, tours already seen: the four demo bars are distinct, which is
   what the song player's bar tests need */
async function preparedTape(p, chain, bpm) {
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.evaluate(async ({ chain, bpm }) => {
    const song = LopdaSong.demoSong(Date.now());
    song.bpm = bpm;
    song.song = chain.slice();
    await LopdaPlatform.db.doc("data/users/local/studio").set({
      current: "studio-chain", hushTip: true,
      toured: { rhythm: true, notes: true, chords: true, song: true },
    });
    await LopdaPlatform.db.doc("data/users/local/studio/items/studio-chain").set(song);
  }, { chain, bpm });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
}
const chainLetters = (p) => p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
/* open the sheet of slot idx: the first tap selects it, the second opens it (if it was already selected, one tap) */
async function openSlotSheet(p, idx) {
  const cell = p.locator("#studio-chain .st-chain-cell").nth(idx);
  await cell.click();
  if (await p.locator("#studio-sheet").isHidden()) await cell.click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
}
/* Read the synth calls back as one pattern per absolute bar. Every demo bar starts with a kick on tick 0, so the
   earliest kick is bar 0; each event's absolute tick comes from its audio time and the tempo. Drums plus bass and
   melody identify a demo pattern (chords are left out: one chord event expands to several synth notes). */
async function scheduledBarPatterns(p, bpm) {
  return p.evaluate((bpm) => {
    const BAR = LopdaSong.STEPS * LopdaSong.STEP, TPS = bpm * LopdaSong.TPB / 60;
    const hits = window.__studioHits, notes = window.__studioNotes;
    let at0 = Infinity;
    for (const h of hits) if (h.drum === "kick" && h.at < at0) at0 = h.at;
    if (!isFinite(at0)) return { bars: [], at0: null };
    const buckets = new Map();
    const put = (tok, at) => {
      const tick = (at - at0) * TPS;
      const bar = Math.max(0, Math.floor((tick + 0.5) / BAR));
      const step = Math.round((tick - bar * BAR) / LopdaSong.STEP) % LopdaSong.STEPS;
      if (!buckets.has(bar)) buckets.set(bar, new Set());
      buckets.get(bar).add(tok + ":" + ((step + LopdaSong.STEPS) % LopdaSong.STEPS));
    };
    for (const h of hits) put("d:" + h.drum, h.at);
    for (const n of notes) {
      if (n.voice === "keys") continue;
      put((n.voice === "flute" ? "m:" : "b:") + n.midi, n.at);
    }
    const demo = LopdaSong.demoSong(), sigs = [];
    for (let pat = 0; pat < 4; pat++) {
      const set = new Set();
      for (const e of LopdaSong.events(demo, pat, 0, BAR)) {
        if (!e.vel) continue;
        if (e.track === "drums") set.add("d:" + e.key + ":" + Math.round(e.tick / LopdaSong.STEP));
        else if (e.track === "bass" || e.track === "melody") {
          const midi = LopdaSong.noteMidi(demo, e.track, e.deg);
          if (midi != null) set.add((e.track === "bass" ? "b:" : "m:") + midi + ":" + Math.round(e.tick / LopdaSong.STEP));
        }
      }
      sigs.push([...set].sort().join("|"));
    }
    const last = Math.max(...buckets.keys());
    const bars = [];
    for (let bar = 0; bar <= last; bar++) {
      const sig = [...(buckets.get(bar) || [])].sort().join("|");
      bars.push({ bar, sig, pats: sigs.map((s, i) => s === sig ? i : -1).filter((x) => x >= 0) });
    }
    return { bars, at0 };
  }, bpm);
}
function assertBars(bars, expected) {
  assert.ok(bars.length >= expected.length, `saw ${bars.length} bars, wanted ${expected.length}: ${JSON.stringify(bars)}`);
  const seen = bars.slice(0, expected.length);
  for (const b of seen) assert.equal(b.pats.length, 1, `bar ${b.bar} has events of exactly one demo pattern: ${JSON.stringify(b)}`);
  assert.deepEqual(seen.map((b) => b.pats[0]), expected, `bar patterns: ${JSON.stringify(seen)}`);
}

test("studio: the tape opens from home with the demo beat's kick on the grid", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  assert.equal(await p.locator("#v-studio .st-cell").count(), 16);
  const on = await p.$$eval("#v-studio .st-cell", (cells) => cells.map((c, i) => (c.classList.contains("on") ? i + 1 : 0)).filter(Boolean));
  assert.deepEqual(on, [1, 8, 11], "the demo kick: steps 1, 8 and 11");
  assert.equal(await p.locator("#v-studio .st-tab.on").getAttribute("data-drum"), "kick");
  assert.match(await p.textContent("#studio-bpm"), /82 BPM/);
  assert.equal(await p.locator("#studio-tour").count(), 0, "the tour button left the bar");
  assert.equal(await p.locator("#studio-rec").count(), 1, "REC took its place");
  assert.equal(await p.locator("#studio-menu").count(), 1);
  assert.deepEqual(errors, []);
});

test("studio: a tapped cell stays on after leaving and reloading", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  assert.equal(await cellOn(p, 1), false);
  await p.locator('#v-studio .st-cell[data-step="1"]').click();
  assert.equal(await cellOn(p, 1), true, "the cell turned on");
  await goHome(p);
  await p.waitForTimeout(250);   /* leave flushes; give the write a moment before the page goes */
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  assert.equal(await cellOn(p, 1), true, "still on after the reload");
  assert.equal(await cellOn(p, 0), true, "the demo beat is still there");
  assert.deepEqual(errors, []);
});

test("studio: play lights the step being heard, and HOME stops it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await p.click("#studio-play");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true");
  await p.waitForTimeout(600);
  assert.ok(await p.locator("#v-studio .st-cell.playing").count() >= 1, "a step is lit while it sounds");
  await goHome(p);
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");
  assert.equal(await p.locator("#v-studio .st-cell.playing").count(), 0, "no step is lit after HOME");
  assert.equal((await p.textContent("#studio-play-glyph")).trim(), "", "the triangle is drawn in CSS, not a glyph");
  const glyph = await p.locator("#studio-play-glyph").evaluate((g) => {
    const s = getComputedStyle(g);
    return { w: s.width, borderLeft: s.borderLeftWidth, playing: g.parentNode.getAttribute("data-playing") };
  });
  assert.equal(glyph.playing, "false");
  assert.equal(glyph.borderLeft, "14px");
  assert.deepEqual(errors, []);
});

test("studio: a new tape while playing keeps the beat going at the new tempo", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await setTempo(p, 120);
  assert.match(await p.textContent("#studio-bpm"), /120 BPM/);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await p.waitForTimeout(1500);
  const before = await p.evaluate(() => window.__studioHits.length);
  assert.ok(before > 0, "the 120 BPM tape is scheduling hits");

  await clearTape(p);
  const at = Date.now();
  await p.waitForFunction((n) => window.__studioHits.length > n, before, { timeout: 1500 });
  const waited = Date.now() - at;
  t.diagnostic(`first hit after the 82 BPM tape: ${waited} ms`);
  assert.ok(waited < 500, `hits keep coming within 0.5 s (${waited} ms)`);
  assert.match(await p.textContent("#studio-bpm"), /82 BPM/);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");
  assert.deepEqual(errors, []);
});

test("studio: an edit whose write failed is still there after HOME and reopen", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.waitForFunction(async () => {
    const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
    if (!meta || !meta.current) return false;
    const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
    return item.exists;
  });
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.__studioFailItemWrites = true;
    IDBObjectStore.prototype.put = function (value, key) {
      if (window.__studioFailItemWrites && value && typeof value.path === "string" && value.path.indexOf("/studio/items/") >= 0) {
        throw new Error("test: the tape write failed");
      }
      return put.call(this, value, key);
    };
  });
  assert.equal(await cellOn(p, 1), false);
  await p.locator('#v-studio .st-cell[data-step="1"]').click();
  assert.equal(await cellOn(p, 1), true);

  await goHome(p);
  await p.waitForSelector("#toast:not([hidden])");
  assert.match(await p.textContent("#toast"), /存档失败/);
  assert.equal(await storedKick(p, 1), false, "the failed write left the stored tape alone");

  await openTile(p);
  assert.equal(await cellOn(p, 1), true, "reopening does not read the stale tape over the edit");
  assert.equal(await cellOn(p, 0), true);
  assert.deepEqual(errors, []);
});

test("studio: a broken tape is kept and a fresh one takes its place", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.evaluate(async () => {
    await LopdaPlatform.db.doc("data/users/local/studio").set({ current: "broken-tape", toured: { kept: true }, hushTip: false, extra: 7 });
    await LopdaPlatform.db.doc("data/users/local/studio/items/broken-tape").set({ v: 99, nope: true });
  });
  await openTile(p);
  await p.waitForSelector("#toast:not([hidden])");
  assert.match(await p.textContent("#toast"), /读不出来/);
  const saved = await p.evaluate(async () => {
    const broken = await LopdaPlatform.db.doc("data/users/local/studio/items/broken-tape").get();
    const meta = await LopdaPlatform.db.doc("data/users/local/studio").get();
    return { broken: broken.data(), meta: meta.data() };
  });
  assert.equal(saved.broken.v, 99, "the broken tape is never written over");
  assert.deepEqual(saved.broken.nope, true);
  assert.notEqual(saved.meta.current, "broken-tape");
  assert.equal(saved.meta.extra, 7, "unknown fields in the studio meta survive");
  assert.equal(saved.meta.toured.kept, true);
  assert.equal(await p.locator("#v-studio .st-cell.on").count() >= 3, true, "the fresh tape has the demo beat");
  assert.deepEqual(errors, []);
});

test("studio: at 375x667 the screen does not scroll and every cell is at least 56 px", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t, { width: 375, height: 667 });
  await studioOpen(p);
  const m = await p.evaluate(() => {
    const v = document.querySelector("#v-studio");
    return { scroll: v.scrollHeight, client: v.clientHeight };
  });
  assert.ok(m.scroll <= m.client, `no scrolling (${m.scroll} <= ${m.client})`);
  const cells = await cellWidths(p);
  assert.equal(cells.length, 16);
  const small = cells.filter((c) => c.w < 56 || c.h < 56);
  assert.deepEqual(small, [], `every cell is at least 56 px: ${JSON.stringify(cells.map((c) => Math.round(c.w)))}`);
  assert.deepEqual(errors, []);
});

/* ---------------- the tour (runtime/apps/studio.js, docs/design/studio.md 11.6) ---------------- */
const touredRhythm = (p) => p.evaluate(async () => {
  const doc = await LopdaPlatform.db.doc("data/users/local/studio").get();
  return !!(doc.exists && doc.data().toured && doc.data().toured.rhythm === true);
});
async function firstOpenTour(p, locale = "zh-CN") {
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p, locale);
  await p.waitForSelector("#v-studio .st-tour-box");
}
const tourHi = (p) => p.locator("#v-studio .st-tour-hi").getAttribute("id");
/* the five steps, visited with the same taps a player uses; visits get the step number */
async function walkTour(p, visit, en) {
  await visit(0);
  await p.click("#studio-play");
  await waitTour(p, en ? /These 16 squares/ : /这 16 格是一小节/);
  await visit(1);
  await p.locator("#v-studio .st-tour-next").click();
  await waitTour(p, en ? /Tap an empty square/ : /点一个空格/);
  await visit(2);
  await p.locator('#v-studio .st-cell[data-step="1"]').click();
  await waitTour(p, en ? /Four drums/ : /四只鼓各有自己的 16 格/);
  await visit(3);
  await p.locator('#studio-tabs .st-tab[data-drum="snare"]').click();
  await waitTour(p, en ? /set the speed/ : /调快慢/);
  await visit(4);
}

test("studio tour: the first open walks five steps from play to Done", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  assert.match(await tourText(p), /按 ▸ 听听这盘磁带。/);
  assert.equal(await tourHi(p), "studio-play");
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), false, "an action step has no Next");
  assert.equal(await p.locator("#v-studio .st-tour-skip").isVisible(), true, "every step can skip");

  await p.click("#studio-play");
  await waitTour(p, /这 16 格是一小节/);
  assert.equal(await tourHi(p), "studio-grid");
  assert.equal(await p.locator("#studio-tabs .st-tab.on").getAttribute("data-drum"), "kick", "the kick grid is the one shown");
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), true, "a Next step has Next");
  assert.equal(await p.locator("#toast").evaluate((e) => getComputedStyle(e).zIndex), "60", "the hush toast rises above the bubble");
  await p.locator("#v-studio .st-tour-next").click();
  await waitTour(p, /点一个空格/);
  assert.equal(await tourHi(p), "studio-grid", "step 3 still frames the grid");
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), false, "step 3 waits for a toggle");

  assert.equal(await cellOn(p, 1), false);
  await p.locator('#v-studio .st-cell[data-step="1"]').click();
  await waitTour(p, /四只鼓各有自己的 16 格/);
  assert.equal(await cellOn(p, 1), true, "the tap that moved the tour on also toggled the cell");
  assert.equal(await tourHi(p), "studio-tabs");

  await p.locator('#studio-tabs .st-tab[data-drum="snare"]').click();
  await waitTour(p, /调快慢/);
  assert.equal(await tourHi(p), "studio-tempo", "step 5 frames the tape's name and tempo");
  assert.equal(await p.textContent("#v-studio .st-tour-next"), "好了", "the last step says Done");

  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal(await p.locator("#toast").evaluate((e) => getComputedStyle(e).zIndex), "5", "the toast goes back to its own layer");
  assert.equal(await touredRhythm(p), true, "Done records the tour");
  assert.deepEqual(errors, []);
});

test("studio tour: at step 3 the play button still stops the beat and the tour stays", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await p.click("#studio-play");
  await waitTour(p, /这 16 格是一小节/);
  await p.locator("#v-studio .st-tour-next").click();
  await waitTour(p, /点一个空格/);
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "the beat is playing at step 3");

  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");
  assert.match(await tourText(p), /点一个空格/, "stopping the beat does not move the tour");
  assert.equal(await tourHi(p), "studio-grid");
  assert.equal(await tourBox(p).count(), 1, "the bubble is still there");
  assert.deepEqual(errors, []);
});

test("studio tour: an untargeted key works at step 2 and does not end the tour", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await p.click("#studio-play");
  await waitTour(p, /这 16 格是一小节/);
  assert.match(await p.textContent("#studio-bpm"), /82 BPM/);
  await p.locator('#studio-tabs .st-tab[data-drum="hat"]').click();
  assert.equal(await p.getAttribute("#studio-tabs .st-tab.on", "data-drum"), "hat", "a tab outside the target still works");
  assert.match(await tourText(p), /这 16 格是一小节/, "the tour stays on step 2");
  assert.equal(await tourHi(p), "studio-grid");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

const intersects = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

test("studio tour: the bubble clears the bar and the target, and the play button stays reachable, both languages", { skip, timeout: 180000 }, async (t) => {
  for (const viewport of [{ width: 375, height: 667 }, { width: 430, height: 932 }]) {
    for (const locale of ["zh-CN", "en-US"]) {
      const { p, errors } = await rtPage(t, viewport, locale);
      await firstOpenTour(p, locale);
      await walkTour(p, async (i) => {
        const m = await p.evaluate(() => {
          const rect = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
          const view = document.querySelector("#v-studio");
          const bar = view.querySelector(".st-bar");
          const box = document.querySelector("#v-studio .st-tour-box");
          const hi = document.querySelector("#v-studio .st-tour-hi");
          const play = document.querySelector("#studio-play").getBoundingClientRect();
          const hit = document.elementFromPoint(play.left + play.width / 2, play.top + play.height / 2);
          return {
            b: rect(box), t: rect(hi), bar: rect(bar), v: rect(view), inBar: bar.contains(hi),
            play: !!(hit && hit.closest && hit.closest("#studio-play")), hit: hit && (hit.id || hit.tagName),
          };
        });
        const where = `step ${i + 1} at ${viewport.width}x${viewport.height} ${locale}`;
        assert.ok(m.b.b <= m.t.t || m.b.t >= m.t.b, `${where}: the bubble is above or below the target (${JSON.stringify(m)})`);
        assert.equal(intersects(m.b, m.t), false, `${where}: the bubble never covers the target (${JSON.stringify(m)})`);
        if (!m.inBar) assert.equal(intersects(m.b, m.bar), false, `${where}: the bubble never covers the bar (${JSON.stringify(m)})`);
        assert.ok(m.play, `${where}: the play button's centre reaches #studio-play, not ${m.hit} (${JSON.stringify(m)})`);
        assert.ok(m.b.l >= m.v.l + 4 - 0.5 && m.b.r <= m.v.r - 4 + 0.5, `${where}: the bubble is inside the view with 4 px margins`);
      }, locale === "en-US");
      assert.equal(await touredRhythm(p), false, "the walk itself did not end the tour");
      await p.keyboard.press("z");
      await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
      assert.deepEqual(errors, []);
    }
  }
});

test("studio tour: a sheet hides the tour, is fully tappable, and the bubble comes back on step 5", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await walkTour(p, async () => {});
  assert.match(await tourText(p), /调快慢/, "step 5 is showing");
  await p.click("#studio-menu");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  /* 文件 is drawn again once the library has been read (the count on its tile): measured before that, a key can be gone mid-look */
  await p.waitForSelector('#studio-sheet [data-act="lib"] .mn-badge');
  if (await p.isVisible("#toast")) await p.waitForSelector("#toast", { state: "hidden" });

  const open = await p.evaluate(() => {
    const box = document.querySelector("#v-studio .st-tour-box");
    const hi = document.querySelector("#v-studio .st-tour-hi");
    const menu = document.querySelector("#studio-sheet .mn-page");
    const sh = menu.getBoundingClientRect();
    const rows = [...menu.querySelectorAll("button:not(:disabled)")].filter((li) => {
      const r = li.getBoundingClientRect();
      return r.top >= sh.top - 1 && r.bottom <= sh.bottom + 1;
    }).map((li) => {
      const r = li.getBoundingClientRect();
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { text: li.textContent.trim(), hit: !!(e && (e === li || li.contains(e))) };
    });
    return { box: getComputedStyle(box).display, outline: getComputedStyle(hi).outlineStyle, z: getComputedStyle(hi).zIndex, rows };
  });
  assert.equal(open.box, "none", "the bubble is hidden while the sheet is open");
  assert.equal(open.outline, "none", "the target's frame is hidden while the sheet is open");
  assert.equal(open.z, "auto", "the framed target cannot sit over the sheet");
  assert.ok(open.rows.length >= 3, `the menu has its rows (${JSON.stringify(open.rows)})`);
  for (const row of open.rows) assert.ok(row.hit, `the row's centre reaches it: ${row.text}`);

  /* the way back is the 44 px \u2715 in the menu's bar, always visible */
  const close = await act(p, "close").boundingBox();
  assert.ok(close.width >= 44 && close.height >= 44, "the menu's close button is a 44 px target");
  await p.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await tourBox(p).isVisible(), true, "the bubble is back after the sheet closes");
  assert.match(await tourText(p), /调快慢/, "still on step 5");
  assert.equal(await tourHi(p), "studio-tempo");
  assert.equal(await p.locator("#v-studio .st-tour-hi").evaluate((e) => getComputedStyle(e).outlineStyle), "solid", "the frame is back");
  assert.deepEqual(errors, []);
});

test("studio tour: every colour it draws is one of the four tones", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  const tones = ["rgb(31, 42, 20)", "rgb(74, 90, 50)", "rgb(125, 138, 88)", "rgb(163, 173, 126)", "rgba(0, 0, 0, 0)", "transparent"];
  await firstOpenTour(p);
  const bad = [];
  await walkTour(p, async (i) => {
    bad.push(...(await p.evaluate((allowed) => {
      const props = ["color", "backgroundColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "outlineColor"];
      const out = [];
      for (const el of document.querySelectorAll('#v-studio [class*="st-tour"]')) {
        const check = (s, pseudo) => {
          for (const prop of props) {
            const v = s[prop];
            if (!allowed.includes(v)) out.push({ cls: String(el.className), tag: el.id || el.tagName, pseudo, prop, v });
          }
        };
        check(getComputedStyle(el), "");
        for (const pseudo of ["::before", "::after"]) {
          const s = getComputedStyle(el, pseudo);
          if (s.content === "none" || s.content === "normal") continue;
          check(s, pseudo);
        }
      }
      return out;
    }, tones)).map((b) => ({ step: i + 1, ...b })));
  });
  assert.deepEqual(bad, [], "the tour paints only ink, dark, mid and paper");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: played before the tour, step 1 offers Next instead of waiting", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await replayTour(p);
  assert.match(await tourText(p), /按 ▸ 听听这盘磁带。/);
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), true, "an already-done play step shows Next");
  assert.equal(await p.textContent("#v-studio .st-tour-next"), "下一步");
  await p.locator("#v-studio .st-tour-next").click();
  await waitTour(p, /这 16 格是一小节/);
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: after Done a reopen has no tour; ? replays it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await p.locator("#v-studio .st-tour-skip").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await p.waitForFunction(async () => {
    const doc = await LopdaPlatform.db.doc("data/users/local/studio").get();
    return !!(doc.exists && doc.data().toured && doc.data().toured.rhythm === true);
  });

  await goHome(p);
  await p.waitForTimeout(250);
  await openTile(p);
  assert.equal(await tourBox(p).count(), 0, "the tour does not come back by itself");

  await replayTour(p);
  assert.match(await tourText(p), /按 ▸ 听听这盘磁带。/, "the menu row starts again from step 1");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: Skip ends it and a reload stays quiet", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await p.locator("#v-studio .st-tour-skip").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await p.waitForFunction(async () => {
    const doc = await LopdaPlatform.db.doc("data/users/local/studio").get();
    return !!(doc.exists && doc.data().toured && doc.data().toured.rhythm === true);
  });

  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  assert.equal(await tourBox(p).count(), 0, "a reload does not bring it back");
  assert.equal(await touredRhythm(p), true);
  assert.deepEqual(errors, []);
});

test("studio tour: z ends it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal(await p.locator("#studio-sheet").isHidden(), true, "B closed the tour, not a sheet");
  assert.equal(await touredRhythm(p), true, "B records the tour");
  assert.deepEqual(errors, []);
});

test("studio tour: HOME ends it unseen, so the next open shows it again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  await goHome(p);
  await p.waitForTimeout(250);
  assert.equal(await touredRhythm(p), false, "HOME does not record the tour as seen");
  await openTile(p);
  await p.waitForSelector("#v-studio .st-tour-box");
  assert.match(await tourText(p), /按 ▸ 听听这盘磁带。/);
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

/* ---------------- the note, chord and song tours (docs/design/studio.md 12.10) ---------------- */
const touredAny = (p) => p.evaluate(async () => {
  const doc = await LopdaPlatform.db.doc("data/users/local/studio").get();
  return (doc.exists && doc.data().toured) || {};
});
async function tourTarget(p) {
  return p.evaluate(() => {
    const e = document.querySelector("#v-studio .st-tour-hi");
    return e ? { id: e.id, cls: String(e.className) } : null;
  });
}
/* each walk assumes its screen is showing and its tour is on step 1 */
async function walkNotesTour(p, visit) {
  await visit(0);
  await p.locator('#studio-grid .st-cell[data-step="5"]').click();
  await waitTour(p, /8 个键|8 keys/);
  await visit(1);
  await p.locator('#studio-keys .st-key[data-deg="2"]').click();
  await waitTour(p, /想让音断开就放「停」|a Rest ends a note/);
  await visit(2);
}
async function walkChordsTour(p, visit) {
  await visit(0);
  /* both demo halves already hold a chord: the first tap selects one and is enough for step 1 */
  await p.locator('.st-chord-cell[data-half="1"]').click();
  await waitTour(p, /点一个和弦|Tap a chord/);
  await visit(1);
}
async function walkSongTour(p, visit) {
  await visit(0);
  await p.locator("#v-studio .st-tour-next").click();
  await waitTour(p, /这一串|This row/);
  await visit(1);
  /* the sheet hides the bubble: tap the selected slot, then a letter in the slot sheet */
  await p.locator("#studio-chain .st-chain-cell").nth(0).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  await waitTour(p, /在前面插一段|insert before it/);
  await visit(2);
}
const NEW_TOURS = [
  { screen: "bass", key: "notes", first: /16 格还是一小节|16 squares are still one bar/, done: /点一个空格|Tap an empty one/ },
  { screen: "chords", key: "chords", first: /一小节两格|Two squares per bar/, done: /点一个和弦|Tap a chord/ },
  { screen: "song", key: "song", first: /每段一小节|Patterns are one bar each/, done: /加一段|adds a slot/ },
];

test("studio tour: the note, chord and song tours walk their steps to Done; a reopen is quiet and ? replays each", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);

  /* the note tour, on bass */
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);
  assert.deepEqual(await tourTarget(p), { id: "studio-grid", cls: "st-grid st-tour-hi" }, "step 1 frames the grid");
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), false, "step 1 waits for a note");
  await walkNotesTour(p, async (i) => {
    if (i === 0) return;
    if (i === 1) {
      assert.deepEqual((await tourTarget(p)).id, "studio-keys-wrap", "step 2 frames the pitch keys");
      assert.match(await tourText(p), /点一个，换这一格的音高|change this square's pitch/);
    } else {
      assert.deepEqual((await tourTarget(p)).id, "studio-grid", "step 3 frames the grid again");
      assert.equal(await p.textContent("#v-studio .st-tour-next"), "好了", "the last note step says Done");
    }
  });
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal((await touredAny(p)).notes, true, "Done records the shared note tour");

  /* the chord tour */
  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[1].first);
  assert.deepEqual((await tourTarget(p)).id, "studio-chord-cells", "step 1 frames the two chord cells");
  assert.match(await tourText(p), /点一格选中它|Tap one to select it/);
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), false, "step 1 waits for a chord cell to be selected");
  await walkChordsTour(p, async (i) => {
    if (i === 1) {
      assert.deepEqual((await tourTarget(p)).id, "studio-chord-keys", "step 2 frames the chord keys");
      assert.match(await tourText(p), /点一个和弦换掉它|Tap a chord to change it/);
      assert.equal(await p.textContent("#v-studio .st-tour-next"), "好了", "the last chord step says Done");
    }
  });
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal((await touredAny(p)).chords, true, "Done records the chord tour");

  /* the song tour */
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[2].first);
  assert.deepEqual((await tourTarget(p)).id, "studio-pat", "step 1 frames the pattern letter");
  assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), true, "step 1 offers Next");
  await walkSongTour(p, async (i) => {
    if (i === 1) {
      assert.deepEqual((await tourTarget(p)).id, "studio-chain", "step 2 frames the chain");
      assert.equal(await tourText(p), "这一串就是整首歌，从左往右放，一行四小节。点一格选中，再点一次换字母。", "step 2's exact text");
      assert.equal(await p.locator("#v-studio .st-tour-next").isVisible(), false, "step 2 waits for a letter tap");
    } else if (i === 2) {
      const target = await tourTarget(p);
      assert.match(target.cls, /st-song-btns/, "step 3 frames the + row");
      assert.equal(await p.locator("#v-studio .st-tour-hi #studio-add").count(), 1, "the framed row is the + button's row");
      assert.match(await tourText(p), /点选中的格|Tap the selected slot/, "the new song step 3 text");
      assert.equal(await p.locator("#v-studio .st-tour-next").textContent(), "好了", "the last song step says Done");
    }
  });
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal((await touredAny(p)).song, true, "Done records the song tour");

  /* every screen is quiet now, and still quiet after a real page reload */
  for (const tour of NEW_TOURS) {
    await p.click(`#studio-screens .st-scr[data-screen="${tour.screen}"]`);
    assert.equal(await p.locator("#v-studio .st-tour-box").count(), 0, `${tour.screen} does not bring its tour back`);
  }
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  for (const tour of NEW_TOURS) {
    await p.click(`#studio-screens .st-scr[data-screen="${tour.screen}"]`);
    assert.equal(await p.locator("#v-studio .st-tour-box").count(), 0, `${tour.screen} stays quiet after a reload`);
  }

  /* the menu row replays the tour of the screen being shown */
  for (const tour of NEW_TOURS) {
    await p.click(`#studio-screens .st-scr[data-screen="${tour.screen}"]`);
    await replayTour(p);
    await waitTour(p, tour.first);
    assert.equal((await tourTarget(p)).id, tour.screen === "song" ? "studio-pat" : tour.screen === "chords" ? "studio-chord-cells" : "studio-grid",
      `${tour.screen}: ? starts its own tour at step 1`);
    await p.keyboard.press("z");
    await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  }
  assert.deepEqual(errors, []);
});

test("studio tour: a tour on bass counts for melody too", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);
  await walkNotesTour(p, async () => {});
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal((await touredAny(p)).notes, true);

  await p.click('#studio-screens .st-scr[data-screen="melody"]');
  assert.equal(await p.locator("#v-studio .st-tour-box").count(), 0, "melody shares the note tour's key");
  await replayTour(p);
  await waitTour(p, NEW_TOURS[0].first);
  assert.deepEqual((await tourTarget(p)).id, "studio-grid");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: switching screen mid-tour ends it unseen, starts the new screen's tour, and going back shows the first again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);
  await p.locator('#studio-grid .st-cell[data-step="5"]').click();
  await waitTour(p, /8 个键|8 keys/);
  assert.deepEqual((await touredAny(p)).notes, undefined, "the unfinished tour is not seen yet");

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await p.waitForFunction(() => {
    const t = document.querySelector("#v-studio .st-tour-box p");
    return t && /一小节两格|Two squares per bar/.test(t.textContent);
  });
  assert.deepEqual((await touredAny(p)).notes, undefined, "switching away leaves the note tour unseen");
  assert.deepEqual((await tourTarget(p)).id, "studio-chord-cells", "the chord tour starts by itself");

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);
  assert.deepEqual((await tourTarget(p)).id, "studio-grid", "going back shows the unfinished note tour from step 1");
  assert.deepEqual((await touredAny(p)).chords, undefined, "the interrupted chord tour is unseen too");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: the pitch step waits for a key that sets a selected note", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);

  await p.locator('#studio-grid .st-cell[data-step="5"]').click();
  await waitTour(p, /8 个键|8 keys/);
  /* tapping the selected cell again removes it and clears the selection */
  await p.locator('#studio-grid .st-cell[data-step="5"]').click();
  assert.equal(await p.locator("#v-studio .st-tour-hi").getAttribute("id"), "studio-keys-wrap", "still on step 2");
  await p.locator('#studio-keys .st-key[data-deg="3"]').click();
  assert.match(await tourText(p), /8 个键|8 keys/, "a key tap with no selected note does not advance");

  /* with a note selected again, a key tap sets its pitch and moves on */
  await p.locator('#studio-grid .st-cell[data-step="5"]').click();
  await p.locator('#studio-keys .st-key[data-deg="3"]').click();
  await waitTour(p, /再点一次|selected square/);
  assert.equal(await p.locator("#v-studio .st-tour-hi").getAttribute("id"), "studio-grid");
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio: the octave key moves the eight keys low / mid / high and follows a selected note (12.23)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="melody"]');
  await skipScreenTour(p);
  const oct = p.locator("#studio-note-oct");
  const key0 = p.locator('#studio-keys .st-key[data-deg="0"]');
  assert.equal(await oct.textContent(), "中");
  const mid = await key0.textContent();
  await oct.click();
  assert.equal(await oct.textContent(), "高");
  assert.equal(await key0.textContent(), mid, "the same note name, one octave up");
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();       /* a new note at the high key's pitch */
  await key0.click();
  assert.equal(await key0.evaluate((e) => e.classList.contains("on")), true, "the new note is lit");
  await oct.click();
  assert.equal(await oct.textContent(), "低");
  assert.equal(await key0.evaluate((e) => e.classList.contains("on")), false, "the high note is not lit in the low window");
  /* selecting it again (tap another cell, then this one) brings the window back to its octave */
  await p.locator('#studio-grid .st-cell[data-step="8"]').click();
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  assert.equal(await oct.textContent(), "高");
  assert.equal(await key0.evaluate((e) => e.classList.contains("on")), true);
  await oct.click();
  assert.equal(await oct.textContent(), "低");
  await oct.click();
  assert.equal(await oct.textContent(), "中", "round again");
  assert.deepEqual(errors, []);
});

test("studio tour: a new tape from a note tour leaves the drums screen untoured and the note tour unseen", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);

  await clearTape(p);

  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "drums", "a new tape opens on the drums screen");
  assert.equal(await p.locator("#v-studio .st-tour-box").count(), 0, "the note tour does not stand on the drums screen");
  assert.deepEqual((await touredAny(p)).notes, undefined, "the unfinished note tour stays unseen");
  assert.deepEqual(errors, []);
});

/* the bubble on every new step: inside the view with its 4 px margin, off its target, and the play button still
   reaches #studio-play (the bar itself may be given up on the 331x359 screen, where there is no room) */
test("studio tour: every new step's bubble sits inside the view, off its target, and leaves play reachable, two sizes and both languages", { skip, timeout: 240000 }, async (t) => {
  for (const viewport of [{ width: 375, height: 667 }, { width: 375, height: 455 }]) {
    for (const locale of ["zh-CN", "en-US"]) {
      const { p, errors } = await rtPage(t, viewport, locale);
      await studioOpen(p, locale);
      await skipTour(p);
      const dims = await p.evaluate(() => {
        const r = document.querySelector("#v-studio").getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height)];
      });
      if (viewport.height === 455) assert.deepEqual(dims, [331, 359], "the short view is 331x359");
      const where = (screen, step) => `${screen} step ${step + 1} at ${viewport.width}x${viewport.height} ${locale}`;
      const check = async (screen, step) => {
        const m = await p.evaluate(() => {
          const rect = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
          const view = document.querySelector("#v-studio");
          const box = document.querySelector("#v-studio .st-tour-box");
          const hi = document.querySelector("#v-studio .st-tour-hi");
          const play = document.querySelector("#studio-play").getBoundingClientRect();
          const hit = document.elementFromPoint(play.left + play.width / 2, play.top + play.height / 2);
          return {
            v: rect(view), b: rect(box), t: rect(hi),
            play: !!(hit && hit.closest && hit.closest("#studio-play")), hit: hit && (hit.id || hit.tagName),
            outline: getComputedStyle(hi).outlineStyle,
          };
        });
        assert.ok(m.b.l >= m.v.l + 4 - 0.5 && m.b.r <= m.v.r - 4 + 0.5, `${where(screen, step)}: the bubble is inside the view horizontally`);
        assert.ok(m.b.t >= m.v.t + 4 - 0.5 && m.b.b <= m.v.b - 4 + 0.5, `${where(screen, step)}: the bubble is inside the view vertically`);
        assert.equal(intersects(m.b, m.t), false, `${where(screen, step)}: the bubble never covers the target`);
        if (screen === "bass") {
          if (step === 1) assert.ok(m.b.b <= m.t.t + 0.5, `${where(screen, step)}: the key bubble sits above the keys`);
          else assert.ok(m.b.t >= m.t.b - 0.5, `${where(screen, step)}: the bubble sits below the grid`);
        }
        assert.ok(m.play, `${where(screen, step)}: the play button's centre reaches #studio-play, not ${m.hit}`);
        assert.equal(m.outline, "solid", `${where(screen, step)}: the target is framed`);
        if (viewport.width === 375 && viewport.height === 667 && !(screen === "song" && step === 1)) {
          const nav = await p.evaluate(() => {
            const reaches = (el) => {
              const r = el.getBoundingClientRect();
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return !!(hit && (hit === el || el.contains(hit)));
            };
            return {
              pat: reaches(document.querySelector("#studio-pat")),
              tabs: [...document.querySelectorAll("#studio-screens .st-scr")].map(reaches),
            };
          });
          assert.equal(nav.pat, true, `${where(screen, step)}: the pattern letter stays tappable`);
          assert.deepEqual(nav.tabs, [true, true, true, true, true, true], `${where(screen, step)}: every screen tab stays tappable`);
        }
      };

      await p.click('#studio-screens .st-scr[data-screen="bass"]');
      await p.waitForSelector("#v-studio .st-tour-box");
      await waitTour(p, NEW_TOURS[0].first);
      await walkNotesTour(p, (i) => check("bass", i));
      await p.locator("#v-studio .st-tour-next").click();
      await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });

      await p.click('#studio-screens .st-scr[data-screen="chords"]');
      await p.waitForSelector("#v-studio .st-tour-box");
      await waitTour(p, NEW_TOURS[1].first);
      await walkChordsTour(p, (i) => check("chords", i));
      await p.locator("#v-studio .st-tour-next").click();
      await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });

      await p.click('#studio-screens .st-scr[data-screen="song"]');
      await p.waitForSelector("#v-studio .st-tour-box");
      await waitTour(p, NEW_TOURS[2].first);
      await walkSongTour(p, (i) => check("song", i));
      await p.locator("#v-studio .st-tour-next").click();
      await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });

      await p.click('#studio-screens .st-scr[data-screen="mixer"]');
      await p.waitForSelector("#v-studio .st-tour-box");
      await waitTour(p, /一行一条轨|One row per track/);
      await check("mixer", 0);
      await p.locator("#v-studio .st-tour-next").click();
      await check("mixer", 1);
      await p.locator("#v-studio .st-tour-next").click();
      await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
      assert.deepEqual(errors, []);
    }
  }
});

test("studio tour: every colour on the new screens and their tours is one of the four tones", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  const tones = ["rgb(31, 42, 20)", "rgb(74, 90, 50)", "rgb(125, 138, 88)", "rgb(163, 173, 126)", "rgba(0, 0, 0, 0)", "transparent"];
  await studioOpen(p);
  await skipTour(p);
  const bad = [];
  const scan = async (where) => {
    bad.push(...(await p.evaluate((allowed) => {
      const props = ["color", "backgroundColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "outlineColor"];
      const out = [];
      for (const el of document.querySelectorAll("#v-studio *")) {
        const check = (s, pseudo) => {
          for (const prop of props) {
            const v = s[prop];
            if (!allowed.includes(v)) out.push({ cls: String(el.className).slice(0, 40), tag: el.id || el.tagName, pseudo, prop, v });
          }
        };
        check(getComputedStyle(el), "");
        for (const pseudo of ["::before", "::after"]) {
          const s = getComputedStyle(el, pseudo);
          if (s.content === "none" || s.content === "normal") continue;
          check(s, pseudo);
        }
      }
      return out;
    }, tones)).map((b) => ({ where, ...b })));
  };

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[0].first);
  await walkNotesTour(p, (i) => scan(`bass step ${i + 1}`));
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await scan("bass screen");

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[1].first);
  await walkChordsTour(p, (i) => scan(`chords step ${i + 1}`));
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await scan("chords screen");

  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, NEW_TOURS[2].first);
  await walkSongTour(p, (i) => scan(`song step ${i + 1}`));
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await scan("song screen");

  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  await waitTour(p, /一行一条轨|One row per track/);
  await scan("mixer step 1");
  await p.locator("#v-studio .st-tour-next").click();
  await scan("mixer step 2");
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  await scan("mixer screen");
  await p.click("#studio-mix-key");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await scan("key sheet");
  await sheetOut(p);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.click("#studio-mix-sound");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await scan("sound sheet");
  await sheetOut(p);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });

  assert.deepEqual(bad, [], "the new screens and tours paint only ink, dark, mid and paper");
  assert.deepEqual(errors, []);
});

/* ---------------- the sixteen patterns, the note / chord / song screens and the player (docs/design/studio.md 12) ---------------- */
test("studio tour: selecting a rest cell advances the chord tour's first step and auditions nothing", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);

  /* a rest on the second half, then select the first half again, so the rest is not the selected cell */
  await p.locator('.st-chord-cell[data-half="1"]').click();
  await p.locator("#studio-chord-rest").click();
  await p.locator('.st-chord-cell[data-half="0"]').click();
  await replayTour(p);
  await waitTour(p, /一小节两格|Two squares per bar/);
  assert.equal(await p.locator("#v-studio .st-tour-hi").getAttribute("id"), "studio-chord-cells");

  const before = await p.evaluate(() => window.__studioNotes.length);
  await p.locator('.st-chord-cell[data-half="1"]').click();
  await waitTour(p, /点一个和弦|Tap a chord/);
  assert.equal(await p.evaluate(() => window.__studioNotes.length), before, "selecting a rest auditions nothing");
  assert.equal(await p.locator("#v-studio .st-tour-hi").getAttribute("id"), "studio-chord-keys", "the tour moved to step 2");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio tour: B closes a visible sheet first, then the tour", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await firstOpenTour(p);
  assert.equal(await tourHi(p), "studio-play");
  await p.click("#studio-menu");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await p.locator("#v-studio .st-tour-box").count(), 1, "the sheet closed, the tour stays");
  assert.equal(await tourHi(p), "studio-play", "still on the same step");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal(await touredRhythm(p), true, "the second B ends the tour");
  assert.deepEqual(errors, []);
});

test("studio: the navigation row carries the pattern letter and six screens, and the demo's bass and chords show", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "drums", "opening lands on drums");
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "0", "opening lands on pattern A");
  assert.equal(await p.textContent("#studio-pat"), "A");
  assert.equal(await p.getAttribute("#studio-pat", "aria-label"), "第 A 段");
  const patBox = await p.locator("#studio-pat").boundingBox();
  assert.ok(patBox.width >= 44 && patBox.height >= 44, "the letter button is 44x44");

  const tabs = await p.$$eval("#studio-screens .st-scr", (els) => els.map((e) => [e.dataset.screen, e.textContent.trim()]));
  assert.deepEqual(tabs.map((x) => x[0]), ["drums", "bass", "chords", "melody", "song", "mixer"]);
  assert.deepEqual(tabs.map((x) => x[1]), ["鼓", "贝斯", "和弦", "旋律", "歌曲", "调音台"]);

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "bass");
  assert.equal(await p.locator("#v-studio .st-cell").count(), 16);
  assert.equal(await p.locator("#studio-keys .st-key").count(), 8);
  const bass = await p.$$eval("#v-studio .st-cell", (els) => els.map((e) => e.textContent));
  assert.equal(bass[0], "A", "bass step 1 is A");
  assert.equal(bass[8], "D", "bass step 9 is D");
  assert.equal(bass[10], "E", "bass step 11 is E");
  assert.equal(await p.locator('#studio-screens .st-scr[data-screen="bass"] .st-dot.on').count(), 1, "the bass tab has a dot");

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);
  const chords = await p.$$eval("#studio-chord-cells .st-chord-cell", (els) => els.map((e) => e.textContent));
  assert.match(chords[0], /i/, "first half is i");
  assert.match(chords[0], /Am9/, "first half is Am9");
  assert.match(chords[1], /iv/, "second half is iv");
  assert.match(chords[1], /Dm9/, "second half is Dm9");
  assert.deepEqual(errors, []);
});

test("studio: the mixer sets a track's level and mute, and they survive a reload", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  assert.equal(await p.locator("#studio-mix-rows .st-mix-row").count(), 4, "four instrument rows");
  assert.deepEqual(await p.$$eval("#studio-mix-rows .st-mix-track", (els) => els.map((e) => e.textContent)), ["鼓", "贝斯", "和弦", "旋律"]);
  assert.deepEqual(await p.$$eval("#studio-mix-rows .st-mix-voice", (els) => els.map((e) => e.textContent)), ["软鼓", "合成", "电钢", "长笛"], "a fresh tape's default voices");
  assert.match(await p.textContent("#studio-mix-key"), /调式 A · 小调五声/);
  assert.match(await p.textContent("#studio-mix-sound"), /磁带 2 · 摇摆 55%/);

  const drums = p.locator('#studio-mix-rows .st-mix-row[data-track="drums"]');
  assert.equal(await drums.locator(".st-mix-vol").textContent(), "10", "a fresh tape is at full level");
  await drums.locator(".st-mix-minus").click();
  await drums.locator(".st-mix-minus").click();
  assert.equal(await drums.locator(".st-mix-vol").textContent(), "8");
  await drums.locator(".st-mix-mute").click();
  assert.equal(await drums.locator(".st-mix-mute").getAttribute("aria-pressed"), "true");
  assert.equal(await drums.evaluate((e) => e.classList.contains("muted")), true);
  await waitStored(p, { tracks: { drums: { vol: 0.8, mute: true } } });

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const back = p.locator('#studio-mix-rows .st-mix-row[data-track="drums"]');
  assert.equal(await back.locator(".st-mix-vol").textContent(), "8", "the level survives the reload");
  assert.equal(await back.locator(".st-mix-mute").getAttribute("aria-pressed"), "true", "the mute survives too");
  assert.deepEqual(errors, []);
});

test("studio: the mixer's name button cycles a track's voice, saves it, and undo takes it back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);

  const bass = p.locator('#studio-mix-rows .st-mix-row[data-track="bass"]');
  assert.equal(await bass.locator(".st-mix-voice").textContent(), "合成", "a fresh tape plays the default bass");
  await bass.locator(".st-mix-name").click();
  assert.equal(await bass.locator(".st-mix-voice").textContent(), "拨弦", "the name button takes the next voice");
  assert.equal(await bass.locator(".st-mix-name").getAttribute("aria-label"), "换贝斯的音色（现在：拨弦）");
  await waitStored(p, { voice: { bass: "pick" } });

  /* undo is one editable step back: the default voice comes back */
  await undoFromMenu(p);
  assert.equal(await bass.locator(".st-mix-voice").textContent(), "合成", "undo brings the default voice back");
  await waitStored(p, { voice: { bass: null } });

  /* pick it again and carry it through a reload */
  await bass.locator(".st-mix-name").click();
  assert.equal(await bass.locator(".st-mix-voice").textContent(), "拨弦");
  await waitStored(p, { voice: { bass: "pick" } });

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const back = p.locator('#studio-mix-rows .st-mix-row[data-track="bass"]');
  assert.equal(await back.locator(".st-mix-voice").textContent(), "拨弦", "the voice survives the reload");
  assert.deepEqual(errors, []);
});

test("studio: the mixer's drum row cycles all four kits and saves each", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const drums = p.locator('#studio-mix-rows .st-mix-row[data-track="drums"]');
  const kitOrder = [["芯片", "chip"], ["原声", "rock"], ["电子", "electro"], ["软鼓", "soft"]];
  for (const [label, id] of kitOrder) {
    await drums.locator(".st-mix-name").click();
    assert.equal(await drums.locator(".st-mix-voice").textContent(), label, `the drum row shows ${label}`);
    assert.equal(await drums.locator(".st-mix-name").getAttribute("aria-label"), `换鼓的音色（现在：${label}）`);
    await waitStored(p, { kit: id });
  }
  assert.deepEqual(errors, []);
});

test("studio: the guitar voice strums a chord 12 ms apart, low to high", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const chords = p.locator('#studio-mix-rows .st-mix-row[data-track="chords"]');
  assert.equal(await chords.locator(".st-mix-voice").textContent(), "电钢");
  await chords.locator(".st-mix-name").click();
  assert.equal(await chords.locator(".st-mix-voice").textContent(), "吉他");
  await waitStored(p, { voice: { chords: "guitar" } });

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);
  await p.evaluate(() => { window.__studioNotes.length = 0; });
  await p.click("#studio-play");
  await p.waitForTimeout(800);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");
  const r = await p.evaluate(() => {
    const g = window.__studioNotes.filter((n) => n.voice === "guitar");
    if (!g.length) return { count: 0, notes: [] };
    const base = Math.min(...g.map((n) => n.at));
    const first = g.filter((n) => n.at - base < 0.2).sort((a, b) => a.midi - b.midi);
    return { count: g.length, notes: first.map((n) => ({ midi: n.midi, dt: Math.round((n.at - base) * 1e6) / 1e6 })) };
  });
  assert.ok(r.count > 0, "the guitar chord sounds");
  assert.ok(r.notes.length >= 3, `the chord has its notes: ${JSON.stringify(r.notes)}`);
  for (let i = 1; i < r.notes.length; i++) {
    assert.ok(r.notes[i].midi > r.notes[i - 1].midi, `low to high: ${JSON.stringify(r.notes)}`);
    assert.ok(Math.abs(r.notes[i].dt - r.notes[i - 1].dt - 0.012) < 1e-6, `12 ms apart: ${JSON.stringify(r.notes)}`);
  }
  assert.deepEqual(errors, []);
});

test("studio: the mixer rows fit 331x359 with the name, level and mute buttons", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t, { width: 375, height: 455 });
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const m = await p.evaluate(() => {
    const v = document.querySelector("#v-studio").getBoundingClientRect();
    const rows = [...document.querySelectorAll("#studio-mix-rows .st-mix-row")].map((r) => {
      const b = r.getBoundingClientRect();
      return { l: b.left - v.left, r: b.right - v.left, t: b.top - v.top, b: b.bottom - v.top };
    });
    const names = [...document.querySelectorAll("#studio-mix-rows .st-mix-name")].map((e) => {
      const b = e.getBoundingClientRect();
      return { w: b.width, h: b.height, scroll: e.scrollWidth, client: e.clientWidth };
    });
    const box = document.querySelector("#studio-mix-rows"), view = document.querySelector("#v-studio");
    return { vw: v.width, vh: v.height, rows, names,
      boxScroll: box.scrollWidth, boxClient: box.clientWidth,
      viewScroll: view.scrollHeight, viewClient: view.clientHeight };
  });
  assert.ok(m.vw >= 330 && m.vw <= 332 && m.vh >= 358 && m.vh <= 360, `the view is 331x359 (${m.vw}x${m.vh})`);
  for (const row of m.rows) assert.ok(row.l >= -1 && row.r <= m.vw + 1 && row.t >= -1 && row.b <= m.vh + 1,
    `the row stays in the view: ${JSON.stringify(row)}`);
  for (const n of m.names) {
    assert.ok(n.w >= 44 && n.h >= 44, `the name is a 44 px target: ${JSON.stringify(n)}`);
    assert.ok(n.scroll <= n.client + 1, `the name's two lines fit: ${JSON.stringify(n)}`);
  }
  assert.ok(m.boxScroll <= m.boxClient + 1, `the rows do not scroll sideways (${m.boxScroll} <= ${m.boxClient})`);
  assert.ok(m.viewScroll <= m.viewClient, `the mixer screen does not scroll (${m.viewScroll} <= ${m.viewClient})`);
  assert.deepEqual(errors, []);
});

test("studio: the mixer's level scales the scheduled hits and a muted track schedules nothing", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  const drums = p.locator('#studio-mix-rows .st-mix-row[data-track="drums"]');
  for (let i = 0; i < 5; i++) await drums.locator(".st-mix-minus").click();       /* 10 -> 5 */
  await p.locator('#studio-mix-rows .st-mix-row[data-track="bass"] .st-mix-mute').click();
  assert.equal(await drums.locator(".st-mix-vol").textContent(), "5");
  await p.evaluate(() => { window.__studioHits.length = 0; window.__studioNotes.length = 0; });
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "pattern");
  await p.waitForTimeout(700);
  const r = await p.evaluate(() => ({
    hits: window.__studioHits.map((h) => ({ drum: h.drum, vel: h.vel })),
    voices: [...new Set(window.__studioNotes.map((n) => n.voice))],
  }));
  assert.ok(r.hits.length > 0, "the drum track still plays");
  assert.ok(r.hits.every((h) => h.vel <= 0.5001), `every hit is at half velocity: ${JSON.stringify(r.hits.slice(0, 6))}`);
  assert.ok(r.hits.some((h) => h.drum === "kick" && h.vel > 0.49), "the kick is at 0.5");
  assert.equal(r.voices.includes("bass"), false, "the muted bass scheduled no notes");
  assert.equal(r.voices.includes("keys"), true, "the unmuted chords still sound");
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assert.deepEqual(errors, []);
});

test("studio: the key sheet sets the key and scale, and the mixer shows both", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  await p.click("#studio-mix-key");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.textContent("#studio-sheet .mn-title"), "调");
  assert.equal(await p.locator("#studio-sheet .st-key-btn").count(), 12, "twelve keys");
  assert.equal(await p.locator("#studio-sheet .st-scale-btn").count(), 8, "eight scales");
  const close = await act(p, "back").boundingBox();
  assert.ok(close.width >= 44 && close.height >= 44, "the sheet's back button is a 44 px target");
  await p.locator('#studio-sheet .st-key-btn[data-key="0"]').click();
  await p.locator('#studio-sheet .st-scale-btn[data-scale="major"]').click();
  assert.match(await p.textContent("#studio-mix-key"), /调式 C · 大调/);
  assert.equal(await p.isHidden("#studio-sheet"), false, "picking a key leaves the sheet open");
  await waitStored(p, { key: 0, scale: "major" });
  await sheetOut(p);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.deepEqual(errors, []);
});

test("studio: the sound sheet sets the tape colour and the swing, and the mixer shows both", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  await p.click("#studio-mix-sound");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "m.song", "the mixer's sound key opens 歌曲");
  assert.equal(await p.locator('#studio-sheet [data-act^="tape-"]').count(), 5, "positions 0 to 4");
  assert.equal(await p.textContent("#studio-swing-val"), "55%");
  await act(p, "tape-4").click();
  await act(p, "swing-plus").click();
  assert.equal(await p.textContent("#studio-swing-val"), "56%");
  assert.match(await p.textContent("#studio-mix-sound"), /磁带 4 · 摇摆 56%/);
  assert.equal(await act(p, "tape-4").evaluate((e) => e.classList.contains("on")), true);
  await waitStored(p, { tape: 4, swing: 0.56 });
  await sheetOut(p);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.deepEqual(errors, []);
});

test("studio: the key and sound sheets fit the 331x359 screen with 44 px controls", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t, { width: 375, height: 455 });
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await skipScreenTour(p);
  for (const which of ["studio-mix-key", "studio-mix-sound"]) {
    await p.click("#" + which);
    await p.waitForSelector("#studio-sheet:not([hidden])");
    const sheet = await p.evaluate(() => {
      const sh = document.querySelector("#studio-sheet");
      return { scroll: sh.scrollHeight, client: sh.clientHeight, small: [...sh.querySelectorAll("button")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
      }).map((e) => ({ text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })) };
    });
    assert.ok(sheet.scroll <= sheet.client, `${which}: the sheet does not scroll (${sheet.scroll} <= ${sheet.client})`);
    assert.deepEqual(sheet.small, [], `${which}: every button is at least 44 px`);
    await sheetOut(p);
    await p.waitForSelector("#studio-sheet", { state: "hidden" });
  }
  assert.deepEqual(errors, []);
});

test("studio: 导出 WAV writes a mono 16-bit 22.05 kHz WAV with sound in it", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    window.__wav = null;
    LopdaPlatform.downloads.save = async ({ filename, data }) => {
      const b = new Uint8Array(await data.arrayBuffer()), v = new DataView(b.buffer);
      let sum = 0;
      for (let i = 44; i + 1 < b.length; i += 2) { const s = v.getInt16(i, true) / 32768; sum += s * s; }
      window.__wav = {
        filename, type: data.type, size: b.length,
        riff: String.fromCharCode(...b.slice(0, 4)), wave: String.fromCharCode(...b.slice(8, 12)),
        format: v.getUint16(20, true), channels: v.getUint16(22, true), rate: v.getUint32(24, true),
        bits: v.getUint16(34, true), data: v.getUint32(40, true),
        rms: Math.sqrt(sum / ((b.length - 44) / 2)),
      };
      return { status: "saved" };
    };
  });
  await exportTape(p, "wav");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.waitForFunction(() => window.__wav, null, { timeout: 60000 });
  const w = await p.evaluate(() => window.__wav);
  assert.match(w.filename, /^tape4-\d{8}-\d{4}\.wav$/, "a dated tape4 name");
  assert.equal(w.type, "audio/wav");
  assert.equal(w.riff, "RIFF");
  assert.equal(w.wave, "WAVE");
  assert.equal(w.format, 1, "PCM");
  assert.equal(w.channels, 1, "mono");
  assert.equal(w.rate, 22050);
  assert.equal(w.bits, 16);
  assert.equal(w.data, w.size - 44, "the data chunk is the whole rest of the file");
  assert.ok(w.size > 44 + 22050, `at least a second of audio (${w.size} bytes)`);
  assert.ok(w.rms > 0.01, `the render is not silence (${w.rms})`);
  assert.deepEqual(errors, []);
});

test("studio: export this tape as JSON downloads the stored v1 song", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    window.__json = null;
    LopdaPlatform.downloads.save = async ({ filename, data }) => {
      window.__json = { filename, type: data.type, text: await data.text() };
      return { status: "saved" };
    };
  });
  await exportTape(p, "json");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.waitForFunction(() => window.__json, null, { timeout: 15000 });
  const got = await p.evaluate(() => window.__json);
  assert.match(got.filename, /^tape4-\d{8}-\d{4}\.json$/, "a dated tape4 name");
  assert.equal(got.type, "application/json");
  const checked = await p.evaluate(() => {
    const song = JSON.parse(window.__json.text);
    const out = LopdaSong.validate(song);
    return { v: song.v, error: out.error || null, name: out.song && out.song.name };
  });
  assert.equal(checked.v, 1);
  assert.equal(checked.error, null, "the JSON parses and validates as a v1 song");
  assert.deepEqual(errors, []);
});

test("studio: export this tape as MIDI downloads a format 1 Standard MIDI File", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    window.__midi = null;
    LopdaPlatform.downloads.save = async ({ filename, data }) => {
      const b = new Uint8Array(await data.arrayBuffer());
      window.__midi = {
        filename, type: data.type, size: b.length,
        header: String.fromCharCode(...b.slice(0, 4)),
        format: (b[8] << 8) | b[9], ntracks: (b[10] << 8) | b[11], division: (b[12] << 8) | b[13],
      };
      return { status: "saved" };
    };
  });
  await exportTape(p, "midi");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.waitForFunction(() => window.__midi, null, { timeout: 15000 });
  const midi = await p.evaluate(() => window.__midi);
  assert.match(midi.filename, /^tape4-\d{8}-\d{4}\.mid$/, "a dated tape4 name");
  assert.equal(midi.type, "audio/midi");
  assert.equal(midi.header, "MThd");
  assert.equal(midi.format, 1);
  assert.equal(midi.ntracks, 5, "one conductor and four instrument tracks");
  assert.equal(midi.division, 96);
  assert.ok(midi.size > 20, `a real file (${midi.size} bytes)`);
  assert.deepEqual(errors, []);
});

test("studio tour: the mixer tour walks two steps to Done and a reopen is quiet", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  await p.waitForSelector("#v-studio .st-tour-box");
  assert.match(await tourText(p), /一行一条轨|One row per track/);
  assert.deepEqual(await tourTarget(p), { id: "", cls: "st-mix-row st-tour-hi" }, "step 1 frames the first track row");
  await p.locator("#v-studio .st-tour-next").click();
  assert.match(await tourText(p), /磁带味和摇摆|tape colour and the swing/);
  assert.deepEqual(await tourTarget(p), { id: "studio-mix-top", cls: "st-mix-top st-tour-hi" }, "step 2 frames the top row");
  await p.locator("#v-studio .st-tour-next").click();
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.equal((await touredAny(p)).mixer, true, "Done records the mixer tour");
  await p.click('#studio-screens .st-scr[data-screen="drums"]');
  await p.click('#studio-screens .st-scr[data-screen="mixer"]');
  assert.equal(await p.locator("#v-studio .st-tour-box").count(), 0, "the mixer tour does not come back");
  assert.deepEqual(errors, []);
});

test("studio: a note is added, its pitch changed, removed, and the lengths re-tied; it survives a reload", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);

  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "");
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "A", "an empty cell takes the last degree (A)");
  await p.locator('#studio-keys .st-key[data-deg="2"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "D", "the pitch key changes the selected cell");
  await waitStored(p, { pat: 0, track: "bass", notes: [[0, 24, 0], [24, 168, 2], [192, 48, 2], [240, 144, 3]] });

  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "", "tapping the selected cell removes it");
  await waitStored(p, { pat: 0, track: "bass", notes: [[0, 192, 0], [192, 48, 2], [240, 144, 3]] });

  /* put one back so the reload has something of this edit to show */
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  await p.locator('#studio-keys .st-key[data-deg="2"]').click();
  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "D", "the note is still there after the reload");
  assert.deepEqual(errors, []);
});

test("studio: the key beside a row cuts that beat in triplets, a hit there survives a reload, and going round gives the beat back (12.26)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const cells = () => p.locator("#studio-grid .st-cell").count();
  const key = (n) => p.locator("#studio-beats .st-beat").nth(n);
  const kicks = async () => (await storedSong(p)).patterns[0].notes.drums.filter((n) => n.key === "kick").map((n) => n.t);
  const waitKicks = async (want) => {
    const end = Date.now() + 6000;
    for (;;) {
      let got = null;
      try { got = await kicks(); } catch { /* not written yet */ }
      if (JSON.stringify(got) === JSON.stringify(want)) return;
      if (Date.now() > end) throw new Error(`stored kicks are ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
      await p.waitForTimeout(50);
    }
  };

  /* beat 2 holds the demo kick on step 8: 4, 3, 6 and back to the beat that was there */
  for (const [div, n] of [["3", 15], ["6", 18], ["4", 16]]) {
    await key(1).click();
    assert.equal(await key(1).getAttribute("data-div"), div);
    assert.equal(await cells(), n, `a beat cut in ${div}`);
  }
  assert.ok(await cellOn(p, 7), "the kick is back on step 8");

  /* beat 4 is empty: cut it in 3 and put a hit in the middle */
  await key(3).click();
  assert.equal(await cells(), 15);
  await p.locator('#studio-grid .st-cell[data-step="13.33"]').click();
  await waitKicks([0, 168, 240, 320]);
  const wide = await cellWidths(p);
  assert.ok(wide[14].w > wide[0].w + 8, "three cells share the row that four share");
  await p.locator('#studio-tabs .st-tab[data-drum="snare"]').click();
  assert.equal(await cells(), 16, "only the kick's beat is cut");
  await p.locator('#studio-tabs .st-tab[data-drum="kick"]').click();

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "四轨机" }).click();
  await p.waitForFunction(() => document.querySelectorAll("#studio-grid .st-cell").length === 15);
  assert.ok(await cellOn(p, 13.33), "the triplet hit is still there after the reload");
  assert.deepEqual(errors, []);
});

test("studio: the second chord becomes VI/Fmaj9 and removing it re-ties the first to the whole bar", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);

  await p.locator('.st-chord-cell[data-half="1"]').click();
  await p.locator('.st-chord-key[data-deg="5"]').click();
  const second = await p.textContent('.st-chord-cell[data-half="1"]');
  assert.match(second, /VI/, "the second half reads VI");
  assert.match(second, /Fmaj9/, "the second half reads Fmaj9");
  await waitStored(p, { pat: 0, track: "chords", notes: [[0, 192, 0], [192, 192, 5]] });

  await p.locator('.st-chord-cell[data-half="1"]').click();
  assert.equal(await p.textContent('.st-chord-cell[data-half="1"]'), "", "tapping the selected chord removes it");
  await waitStored(p, { pat: 0, track: "chords", notes: [[0, 384, 0]] });
  assert.deepEqual(errors, []);
});

/* ---------------- deep mode, the sixth column and the two deep sheets (docs/design/studio.md 12.20.5) ---------------- */
test("studio: deep mode is off by default, 歌曲 switches it, and only then do the sixth-column keys appear", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);

  await openTab(p, "m.song");
  assert.equal(await act(p, "deep-off").getAttribute("aria-pressed"), "true", "the switch starts off");
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  assert.equal(await p.locator("#studio-note-acc").count(), 0, "deep off has no acc key");
  assert.equal(await p.locator("#studio-note-play").count(), 0, "deep off has no play key");
  assert.equal(await p.locator("#studio-keys .st-key").count(), 8, "the eight pitch keys only");

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);
  assert.equal(await p.locator("#studio-chord-acc").count(), 0, "deep off has no chord acc key");
  assert.equal(await p.locator("#studio-chord-type").count(), 0, "deep off has no chord type key");
  assert.equal(await p.locator("#studio-chord-keys .st-chord-key").count(), 6, "the six chord keys only");

  await enableDeep(p);
  assert.equal(await p.locator("#studio-chord-acc").isVisible(), true, "deep on grows the chord keys");
  assert.equal(await p.isDisabled("#studio-chord-acc"), true, "with no chord selected the acc key is disabled");
  assert.equal(await p.isDisabled("#studio-chord-type"), true, "with no chord selected the type key is disabled");
  await p.locator('.st-chord-cell[data-half="0"]').click();
  assert.equal(await p.isDisabled("#studio-chord-acc"), false, "a selected chord enables the acc key");
  assert.equal(await p.isDisabled("#studio-chord-type"), false, "a selected chord enables the type key");

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  assert.equal(await p.locator("#studio-keys .st-key").count(), 10, "eight pitch keys plus acc and play");
  assert.equal(await p.locator("#studio-note-play").isVisible(), true);
  assert.equal(await p.isDisabled("#studio-note-acc"), true, "with no note selected the acc key is disabled");
  assert.equal(await p.isDisabled("#studio-note-play"), true, "with no note selected the play key is disabled");
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  assert.equal(await p.isDisabled("#studio-note-acc"), false, "a selected note enables the acc key");
  assert.equal(await p.isDisabled("#studio-note-play"), false, "a selected note enables the play key");
  assert.deepEqual(errors, []);
});

test("studio: deep mode's acc key cycles a melody note through sharp, flat and natural, and undo takes one change back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await enableDeep(p);

  await p.click('#studio-screens .st-scr[data-screen="melody"]');
  await skipScreenTour(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  const cell = p.locator('#studio-grid .st-cell[data-step="0"]');
  const accKey = p.locator("#studio-note-acc");
  assert.equal(await cell.textContent(), "A", "the new melody note is A");
  assert.equal(await accKey.textContent(), "♮", "nothing is sharpened or flattened yet");

  await accKey.click();
  assert.equal(await cell.textContent(), "Bb", "a sharp is written Bb, as the repo's names do");
  assert.equal(await accKey.textContent(), "♯");
  assert.equal(await p.textContent('#studio-keys .st-key[data-deg="0"] .st-key-name'), "A", "the pitch keys stay scale notes");
  await waitStoredNote(p, "melody", 0, { acc: 1 });

  await p.keyboard.press("Control+z");
  assert.equal(await cell.textContent(), "A", "undo puts the pitch name back");
  assert.equal(await accKey.textContent(), "♮");
  await waitStoredNote(p, "melody", 0, { acc: null });

  await accKey.click();
  assert.equal(await cell.textContent(), "Bb");
  await waitStoredNote(p, "melody", 0, { acc: 1 });
  await accKey.click();
  assert.equal(await cell.textContent(), "Ab", "the second tap is a flat");
  assert.equal(await accKey.textContent(), "♭");
  await waitStoredNote(p, "melody", 0, { acc: -1 });
  await accKey.click();
  assert.equal(await cell.textContent(), "A", "the third tap is natural again");
  assert.equal(await accKey.textContent(), "♮");
  await waitStoredNote(p, "melody", 0, { acc: null });
  assert.deepEqual(errors, []);
});

test("studio: the deep play sheet stores gate 0.5 and slide, stays open, and the bass shows no vibrato", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await enableDeep(p);

  await p.click('#studio-screens .st-scr[data-screen="melody"]');
  await skipScreenTour(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  await p.click("#studio-note-play");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.match(await p.textContent("#studio-sheet .mn-title"), /演奏/);

  await p.locator('#studio-sheet .st-deep-btn[data-gate="0.5"]').click();
  assert.equal(await p.isVisible("#studio-sheet"), true, "a gate pick keeps the sheet open");
  assert.match(await p.getAttribute('#studio-sheet .st-deep-btn[data-gate="0.5"]', "class"), /\bon\b/);
  await waitStoredNote(p, "melody", 0, { gate: 0.5 });

  await p.locator('#studio-sheet .st-deep-btn[data-orn="slide"]').click();
  assert.equal(await p.isVisible("#studio-sheet"), true, "an ornament pick keeps the sheet open");
  assert.match(await p.getAttribute('#studio-sheet .st-deep-btn[data-orn="slide"]', "class"), /\bon\b/);
  await waitStoredNote(p, "melody", 0, { gate: 0.5, orn: "slide" });
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  await p.click("#studio-note-play");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.locator('#studio-sheet .st-deep-btn[data-orn="vib"]').count(), 0, "the bass offers no vibrato");
  assert.equal(await p.locator('#studio-sheet .st-deep-btn[data-orn]').count(), 2, "the bass offers none and slide");
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.deepEqual(errors, []);
});

test("studio: the deep chord type sheet sets m7, 自动 clears it, and the root acc writes a flat roman numeral", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  /* a stored chord on the seventh degree: the six chord keys only reach I-VI, but a tape (or the AI) may carry VII */
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.evaluate(async () => {
    const song = LopdaSong.newSong(Date.now());
    song.patterns[0].notes.chords = [
      { t: 0, len: 192, deg: 0, vel: LopdaSong.NOTE_VEL },
      { t: 192, len: 192, deg: 6, vel: LopdaSong.NOTE_VEL },
    ];
    await LopdaPlatform.db.doc("data/users/local/studio").set({
      current: "studio-deep-chord", hushTip: true, toured: { rhythm: true, notes: true, chords: true },
    });
    await LopdaPlatform.db.doc("data/users/local/studio/items/studio-deep-chord").set(song);
  });
  await openTile(p);
  await enableDeep(p);

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await p.locator('.st-chord-cell[data-half="0"]').click();
  await p.click("#studio-chord-type");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.locator("#studio-sheet .st-q-btn").count(), 32, "自动 plus the 31 qualities");
  assert.equal(await p.locator("#studio-sheet .mn-cap").count(), 5, "in five families, each with its heading");
  assert.equal(await p.locator('#studio-sheet .st-q-btn[data-q=""]').evaluate((e) => e.classList.contains("on")), true, "a chord without q marks 自动");

  await p.locator('#studio-sheet .st-q-btn[data-q="m7"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /Am7/, "the cell reads Am7");
  await waitStoredNote(p, "chords", 0, { q: "m7" });

  await p.click("#studio-chord-type");
  await p.locator('#studio-sheet .st-q-btn[data-q=""]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /Am9/, "自动 goes back to the automatic voicing");
  assert.doesNotMatch(await p.textContent('.st-chord-cell[data-half="0"]'), /m7/);
  await waitStoredNote(p, "chords", 0, { q: null });

  /* 12.31: the chord book's fuller chords */
  await p.click("#studio-chord-type");
  await p.locator('#studio-sheet .st-q-btn[data-q="6/9"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /A6\/9/);
  await waitStoredNote(p, "chords", 0, { q: "6/9" });
  await p.keyboard.press("Control+z");

  await p.click("#studio-chord-type");
  await p.locator('#studio-sheet .st-q-btn[data-q="sus4"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /Asus4/);
  await waitStoredNote(p, "chords", 0, { q: "sus4" });
  await p.keyboard.press("Control+z");
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /Am9/, "undo removes the one q change");
  await waitStoredNote(p, "chords", 0, { q: null });

  await p.locator('.st-chord-cell[data-half="1"]').click();
  assert.match(await p.textContent('.st-chord-cell[data-half="1"]'), /VII/, "the stored chord is on VII");
  await p.click("#studio-chord-acc");
  const flat = await p.textContent('.st-chord-cell[data-half="1"]');
  assert.match(flat, /♭VII/, "the flat seventh is written ♭VII");
  await waitStoredNote(p, "chords", 192, { acc: -1 });
  assert.deepEqual(errors, []);
});

test("studio: the deep mode setting survives a reload", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await enableDeep(p);
  await p.waitForTimeout(150);

  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await openTab(p, "m.song");
  assert.equal(await act(p, "deep-on").getAttribute("aria-pressed"), "true", "the switch is still on after the reload");
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  assert.equal(await p.locator("#studio-note-acc").isVisible(), true, "the deep keys are back too");
  assert.deepEqual(errors, []);
});

test("studio: deep mode's note keys, chord keys and both sheets fit 331x359 with 44 px targets", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t, { width: 375, height: 455 });
  await studioOpen(p);
  await skipTour(p);
  await enableDeep(p);
  const measureKeys = (p, which) => p.evaluate((id) => {
    const view = document.querySelector("#v-studio"), box = document.querySelector(id);
    const small = [...box.querySelectorAll("button")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
    }).map((e) => ({ id: e.id, text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));
    return { viewOverflow: view.scrollWidth - view.clientWidth, overflow: box.scrollWidth - box.clientWidth, small };
  }, which);
  const measureSheet = (p) => p.evaluate(() => {
    const sh = document.querySelector("#studio-sheet");
    return { scroll: sh.scrollHeight, client: sh.clientHeight,
      small: [...sh.querySelectorAll("button")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
      }).map((e) => ({ text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })) };
  });

  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  const noteKeys = await measureKeys(p, "#studio-keys");
  assert.ok(noteKeys.viewOverflow <= 0, `the note screen does not overflow (${noteKeys.viewOverflow})`);
  assert.ok(noteKeys.overflow <= 0, `the six-column key grid does not overflow (${noteKeys.overflow})`);
  assert.deepEqual(noteKeys.small, [], "every note key is at least 44 px");

  await p.click("#studio-note-play");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  const playSheet = await measureSheet(p);
  assert.ok(playSheet.scroll <= playSheet.client, `the play sheet fits (${playSheet.scroll} <= ${playSheet.client})`);
  assert.deepEqual(playSheet.small, [], "every play-sheet button is at least 44 px");
  await p.keyboard.press("z");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });

  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);
  await p.locator('.st-chord-cell[data-half="0"]').click();
  const chordKeys = await measureKeys(p, "#studio-chord-keys");
  assert.ok(chordKeys.viewOverflow <= 0, `the chord screen does not overflow (${chordKeys.viewOverflow})`);
  assert.ok(chordKeys.overflow <= 0, `the five-column chord grid does not overflow (${chordKeys.overflow})`);
  assert.deepEqual(chordKeys.small, [], "every chord key is at least 44 px");

  await p.click("#studio-chord-type");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.locator("#studio-sheet .st-q-btn").count(), 32);
  const typeSheet = await measureSheet(p);
  assert.ok(typeSheet.scroll <= typeSheet.client, `the type sheet fits (${typeSheet.scroll} <= ${typeSheet.client})`);
  assert.deepEqual(typeSheet.small, [], "every type-sheet button is at least 44 px");
  assert.deepEqual(errors, []);
});


test("studio: the rest key makes a bass cell a silent event, ends the note before it, and keeps the last degree", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);

  /* no selected cell: the rest key does nothing and auditions nothing */
  const before = await p.evaluate(() => window.__studioNotes.length);
  await p.locator("#studio-note-rest").click();
  assert.equal(await p.evaluate(() => window.__studioNotes.length), before, "the rest key auditions nothing");
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="0"]'), "A", "with no selection the grid is unchanged");

  /* last used degree becomes D (2): step 1 is selected and a pitch key sets it */
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  await p.locator('#studio-keys .st-key[data-deg="2"]').click();
  await waitStored(p, { pat: 0, track: "bass", notes: [[0, 192, 2], [192, 48, 2], [240, 144, 3]] });

  /* select step 9 (D) and put a rest there */
  await p.locator('#studio-grid .st-cell[data-step="8"]').click();
  await p.locator("#studio-note-rest").click();
  const cell = p.locator('#studio-grid .st-cell[data-step="8"]');
  assert.equal(await cell.textContent(), "–", "the cell shows an en dash");
  assert.equal(await cell.evaluate((c) => c.classList.contains("rest")), true);
  assert.equal(await cell.evaluate((c) => c.classList.contains("on")), false, "a rest is not a filled note");
  assert.equal(await cell.getAttribute("aria-label"), "第 9 步：停");
  const paint = await cell.evaluate((c) => {
    const s = getComputedStyle(c);
    return { bg: s.backgroundColor, ink: s.color, border: parseFloat(s.borderTopWidth) };
  });
  assert.equal(paint.bg, "rgb(163, 173, 126)", "paper");
  assert.equal(paint.ink, "rgb(31, 42, 20)", "ink");
  assert.ok(paint.border >= 3, `a heavy frame (${paint.border}px)`);

  /* the previous note now ends at the rest; the rest itself is vel 0 */
  await waitStored(p, { pat: 0, track: "bass", notes: [[0, 192, 2], [192, 48, 0], [240, 144, 3]] });
  const restRow = await p.evaluate(async () => {
    const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
    const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
    return item.data().patterns[0].notes.bass.find((n) => n.t === 192);
  });
  assert.deepEqual(restRow, { t: 192, len: 48, deg: 0, vel: 0 }, "stored as a vel-0 note");

  /* the rest key did not change the last used degree: an empty cell takes D, not A */
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="1"]'), "D", "the last-used degree is still D");
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();   /* remove it again */

  /* while playing, no bass note sounds for the rest (it is the only degree-0 bass event) */
  const midis = await p.evaluate(() => ({
    a: LopdaSong.noteMidi(LopdaSong.newSong(), "bass", 0),
  }));
  await p.evaluate(() => { window.__studioNotes.length = 0; });
  await p.click("#studio-play");
  await p.waitForTimeout(1600);
  const played = await p.evaluate(() => ({
    bass: window.__studioNotes.filter((n) => n.voice === "bass").map((n) => n.midi),
    rest: window.__studioChain.some((c) => c.events.some((e) => e.track === "bass" && e.vel === 0)),
    playing: document.querySelectorAll("#v-studio .st-cell.playing").length,
  }));
  assert.ok(played.rest, "the player schedules the rest event");
  assert.equal(played.bass.includes(midis.a), false, `no A (degree 0) bass note is auditioned while the rest is scheduled: ${JSON.stringify(played.bass)}`);
  assert.ok(played.playing >= 1, "the playhead still paints");
  await p.waitForFunction(() => document.querySelector('#studio-grid .st-cell[data-step="8"]').classList.contains("playing"), null, { timeout: 4000 });
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");

  /* a rest cell selects and removes like a note */
  await p.locator('#studio-grid .st-cell[data-step="8"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="8"]'), "–", "a tap selects the rest");
  assert.equal(await p.getAttribute('#studio-grid .st-cell[data-step="8"]', "aria-pressed"), "true");
  await p.locator('#studio-grid .st-cell[data-step="8"]').click();
  assert.equal(await p.textContent('#studio-grid .st-cell[data-step="8"]'), "", "tapping the selected rest removes it");
  await waitStored(p, { pat: 0, track: "bass", notes: [[0, 240, 2], [240, 144, 3]] });
  assert.deepEqual(errors, []);
});

test("studio: the rest key makes a chord cell a silent event, and no chord sounds there while playing", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="chords"]');
  await skipScreenTour(p);

  /* both demo halves are full; the second (iv) becomes VI first, so the last-used chord is not the default */
  await p.locator('.st-chord-cell[data-half="1"]').click();
  await p.locator('.st-chord-key[data-deg="5"]').click();
  assert.match(await p.textContent('.st-chord-cell[data-half="1"]'), /VI/);
  await waitStored(p, { pat: 0, track: "chords", notes: [[0, 192, 0], [192, 192, 5]] });

  /* the selection is still the second half: the rest key replaces VI with a rest */
  await p.locator("#studio-chord-rest").click();
  const cell = p.locator('.st-chord-cell[data-half="1"]');
  assert.equal(await cell.textContent(), "–", "the chord cell shows an en dash");
  assert.equal(await cell.evaluate((c) => c.classList.contains("rest")), true);
  assert.equal(await cell.evaluate((c) => c.classList.contains("has-chord")), false, "a rest is not a filled chord");
  assert.equal(await cell.getAttribute("aria-label"), "第 9 步：停");
  const paint = await cell.evaluate((c) => {
    const s = getComputedStyle(c);
    return { bg: s.backgroundColor, ink: s.color, border: parseFloat(s.borderTopWidth) };
  });
  assert.equal(paint.bg, "rgb(163, 173, 126)", "paper");
  assert.equal(paint.ink, "rgb(31, 42, 20)", "ink");
  assert.ok(paint.border >= 3, `a heavy frame (${paint.border}px)`);
  await waitStored(p, { pat: 0, track: "chords", notes: [[0, 192, 0], [192, 192, 0]] });
  const restRow = await p.evaluate(async () => {
    const meta = (await LopdaPlatform.db.doc("data/users/local/studio").get()).data();
    const item = await LopdaPlatform.db.doc("data/users/local/studio/items/" + meta.current).get();
    return item.data().patterns[0].notes.chords.find((n) => n.t === 192);
  });
  assert.deepEqual(restRow, { t: 192, len: 192, deg: 0, vel: 0 }, "stored as a vel-0 chord event");

  /* the rest key did not change the last used chord: rest the first half, clear it, and it comes back as VI */
  await p.locator('.st-chord-cell[data-half="0"]').click();
  await p.locator("#studio-chord-rest").click();
  await p.locator('.st-chord-cell[data-half="0"]').click();       /* selected rest: remove */
  await p.locator('.st-chord-cell[data-half="0"]').click();       /* empty: the last-used chord comes back */
  assert.match(await p.textContent('.st-chord-cell[data-half="0"]'), /Fmaj9/, "the last-used chord is still VI");
  await waitStored(p, { pat: 0, track: "chords", notes: [[0, 192, 5], [192, 192, 0]] });

  /* only the first chord's notes may sound: the i-only pitches of a skipped rest never reach the synth */
  const only = await p.evaluate(() => {
    const song = LopdaSong.newSong();
    const first = LopdaSong.chordNotes(song, 0), second = LopdaSong.chordNotes(song, 5);
    return first.filter((m) => !second.includes(m));
  });
  assert.ok(only.length > 0, "Am9 has pitches Fmaj9 does not");
  await p.evaluate(() => { window.__studioNotes.length = 0; });
  await p.click("#studio-play");
  await p.waitForTimeout(1600);
  const keys = await p.evaluate(() => window.__studioNotes.filter((n) => n.voice === "keys").map((n) => n.midi));
  assert.ok(keys.length > 0, "the first chord still sounds");
  assert.deepEqual(keys.filter((m) => only.includes(m)), [], `no rest chord note sounds: ${JSON.stringify(keys)}`);
  await p.waitForFunction(() => document.querySelector('.st-chord-cell[data-half="1"]').classList.contains("playing"), null, { timeout: 4000 });
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "false");
  assert.deepEqual(errors, []);
});

test("studio: the pattern sheet switches to C, and copying A over a full C is one undo away", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);

  await p.click("#studio-pat");
  assert.equal(await p.textContent("#studio-sheet .mn-title"), "第 A 段");
  assert.equal(await p.locator("#studio-sheet .st-pat-btn").count(), 2, "A and the next pattern");
  await growToPattern(p, 2);
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "2", "picked C");
  assert.equal(await p.isHidden("#studio-sheet"), true, "the sheet closes after a pick");
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 0, "C starts empty");

  /* give C one kick, for the copy to cover */
  await p.locator('#studio-grid .st-cell[data-step="2"]').click();
  await waitKicks(p, 2, [2]);

  /* edit A again, then copy A to C */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  await p.click("#studio-pat");
  await act(p, "pat-copy").click();
  assert.equal(await p.textContent("#studio-sheet .mn-title"), "把 A 复制到哪一段？");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "2", "the copy switches to C");
  assert.match(await p.textContent("#toast"), /已复制到 C/);
  const on = await p.$$eval("#studio-grid .st-cell.on", (els) => els.map((e) => Number(e.dataset.step)));
  assert.deepEqual(on, [0, 7, 10], "C now has A's kicks");
  await waitKicks(p, 2, [0, 7, 10]);
  await undoFromMenu(p);
  await waitKicks(p, 2, [2]);
  assert.deepEqual(errors, []);
});

test("studio: the pattern panel, renaming a pattern, and undo restoring the old name", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click("#studio-pat");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.locator("#studio-sheet .st-pat-btn").count(), 2, "A and the next pattern");
  assert.equal(await p.textContent("#studio-pat"), "A");

  await act(p, "pat-rename").click();
  await p.waitForSelector("#studio-sheet .st-name");
  assert.equal(await p.inputValue("#studio-sheet .st-name"), "A", "the input starts with the current name");
  await p.fill("#studio-sheet .st-name", "c2");
  assert.equal(await p.inputValue("#studio-sheet .st-name"), "C2", "lower case is upper-cased");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /已改名为 C2/.test(document.querySelector("#toast").textContent));
  assert.equal(await p.textContent("#studio-pat"), "C2", "the pattern button shows the new name");

  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.textContent("#studio-chain .st-chain-cell"), "C2", "the chain cell shows the new name");

  /* undo brings the default name back everywhere, redo returns the rename */
  await p.keyboard.press("Control+z");
  assert.equal(await p.textContent("#studio-pat"), "A", "undo puts the default name back");
  assert.equal(await p.textContent("#studio-chain .st-chain-cell"), "A", "the chain follows the undo");
  await p.keyboard.press("Control+Shift+z");
  assert.equal(await p.textContent("#studio-pat"), "C2", "redo returns the name");
  assert.equal(await p.textContent("#studio-chain .st-chain-cell"), "C2");

  /* pattern B cannot take the same name */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  await p.click("#studio-pat");
  await act(p, "pat-rename").click();
  await p.waitForSelector("#studio-sheet .st-name");
  await p.fill("#studio-sheet .st-name", "C2");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /已经有 C2 段了/.test(document.querySelector("#toast").textContent));
  assert.equal(await p.locator("#studio-sheet .st-name").count(), 1, "a taken name leaves the sheet open");
  assert.equal(await p.textContent("#studio-pat"), "B", "the failed rename did not change the pattern");
  assert.deepEqual(errors, []);
});

test("studio: picking pattern P in the sheet and editing it survives a reload", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click("#studio-pat");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.locator("#studio-sheet .st-pat-btn").count(), 2);
  await growToPattern(p, 15);
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "15", "picked P");
  assert.equal(await p.textContent("#studio-pat"), "P", "the sixteenth letter is P");
  assert.equal(await p.isHidden("#studio-sheet"), true);
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 0, "P starts empty");
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();
  await waitKicks(p, 15, [0]);

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="15"]').click();
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "15", "P is still the edit pattern");
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 1, "P's kick is still there");
  assert.equal(await cellOn(p, 0), true);
  assert.deepEqual(errors, []);
});

test("studio: the song chain renders four equal slots a row at 375x667 and 331x359", { skip, timeout: 120000 }, async (t) => {
  for (const viewport of [{ width: 375, height: 667 }, { width: 375, height: 455 }]) {
    const { p, errors } = await rtPage(t, viewport);
    await studioOpen(p);
    await skipTour(p);
    await p.click('#studio-screens .st-scr[data-screen="song"]');
    await skipScreenTour(p);
    for (let i = 0; i < 7; i++) await p.click("#studio-add");   /* 8 slots: two rows of four */
    const rows = await p.evaluate(() => {
      const chain = document.querySelector("#studio-chain");
      const out = [];
      for (const e of chain.querySelectorAll(".st-chain-cell")) {
        const r = e.getBoundingClientRect();
        const row = out.find((x) => Math.abs(x.top - r.top) < 1);
        const item = { l: r.left, w: r.width, h: r.height };
        if (row) row.items.push(item);
        else out.push({ top: r.top, items: [item] });
      }
      return { rows: out.map((r) => r.items), width: chain.getBoundingClientRect().width };
    });
    const where = `${viewport.width}x${viewport.height}`;
    assert.equal(rows.rows.length, 2, `${where}: two rows`);
    assert.deepEqual(rows.rows.map((r) => r.length), [4, 4], `${where}: four slots a row`);
    const widths = rows.rows.flat().map((r) => r.w);
    assert.ok(Math.max(...widths) - Math.min(...widths) < 1, `${where}: every slot is the same width (${widths})`);
    assert.ok(widths[0] >= 44 && widths[0] <= rows.width / 4 + 0.5, `${where}: a slot fills a quarter (${widths[0]} of ${rows.width})`);
    for (const r of rows.rows.flat()) assert.ok(r.h >= 44, `${where}: a slot is at least 44 px tall (${r.h})`);
    for (let c = 1; c < 4; c++) {
      assert.ok(Math.abs(rows.rows[0][c].l - rows.rows[1][c].l) < 1, `${where}: column ${c + 1} lines up across the rows`);
    }
    assert.deepEqual(errors, []);
  }
});

test("studio: + appends the edit letter, a letter in the slot sheet changes the selected slot, and the slot sheet inserts, copies and deletes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 1);
  assert.equal(await p.locator("#studio-drop").count(), 0, "the − button is gone");
  const add = await p.locator("#studio-add").boundingBox();
  const songBox = await p.locator("#studio-song").boundingBox();
  const top = await p.locator("#studio-top").boundingBox();
  assert.ok(add.width + top.width >= songBox.width - 24, `+ and 从头播放 share the row (${add.width} + ${top.width} of ${songBox.width})`);

  await p.click("#studio-add");
  let chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "A"], "+ appends the edit pattern (A)");

  await openSlotSheet(p, 1);
  assert.equal(await p.textContent("#studio-sheet .mn-title"), "第 2 格：A", "the slot's sheet names the slot and its letter");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B"], "a letter in the slot sheet changes the selected slot");
  await waitStored(p, { song: [0, 1] });

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B"], "the chain survives a reload");

  /* slot 1 (B): select it, then tap it again for its sheet */
  await p.locator(".st-chain-cell").nth(1).click();
  assert.equal(await p.isHidden("#studio-sheet"), true, "a tap on another slot only selects it");
  await p.locator(".st-chain-cell").nth(1).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await p.textContent("#studio-sheet .mn-title"), "第 2 格：B");
  const rows = await p.$$eval("#studio-sheet .mn-tile", (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(rows, ["前面插一段", "后面复制一段", "删掉这一格"]);
  assert.equal(await act(p, "slot-del").isDisabled(), false, "delete is enabled at two slots");

  /* insert before keeps B and puts a B at the same index, selected */
  await act(p, "slot-insert").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B", "B"]);
  assert.equal(await p.getAttribute("#v-studio .st-chain-cell.sel", "data-slot"), "1", "the inserted slot is selected");
  await waitStored(p, { song: [0, 1, 1] });

  /* copy after puts a copy at i+1 and selects it */
  await p.locator(".st-chain-cell").nth(1).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-copy").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B", "B", "B"]);
  assert.equal(await p.getAttribute("#v-studio .st-chain-cell.sel", "data-slot"), "2");
  await waitStored(p, { song: [0, 1, 1, 1] });

  /* delete the selected slot and select min(i, length - 1) */
  await p.locator(".st-chain-cell").nth(2).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B", "B"]);
  assert.equal(await p.getAttribute("#v-studio .st-chain-cell.sel", "data-slot"), "2");
  await waitStored(p, { song: [0, 1, 1] });

  /* at one slot delete is disabled and leaves the chain alone */
  await p.locator(".st-chain-cell").nth(2).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "B"], "a second delete leaves two slots");
  await p.locator(".st-chain-cell").nth(1).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A"], "three deletes, then one slot");
  await p.locator(".st-chain-cell").first().click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  assert.equal(await act(p, "slot-del").isDisabled(), true, "delete is disabled at one slot");
  await act(p, "slot-del").click({ force: true });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A"], "a disabled delete does nothing");
  assert.equal(await p.isHidden("#studio-sheet"), false, "the sheet stays for 返回");
  await sheetOut(p);
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.deepEqual(errors, []);
});

test("studio: a tape that names its parts shows them beside the chain, each part on rows of its own, and 从头播放 starts at the top (12.28)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await useTemplate(p, "夜色");
  await skipScreenTour(p);
  const parts = () => p.$$eval("#studio-chain .st-part", (els) => els.map((e) => [e.textContent, e.style.gridRow.replace(/\s/g, "")]));
  assert.deepEqual(await parts(), [["主歌", "1/span2"], ["副歌", "3/span2"], ["主歌", "5/span1"], ["副歌", "6/span1"]]);
  assert.equal(await p.locator("#studio-chain .st-chain-cell svg").count(), 24, "every slot shows what is in its pattern");

  /* play from the top, whatever slot is selected */
  await p.locator("#studio-chain .st-chain-cell").nth(9).click();
  await p.click("#studio-top");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-play-slot") === "0");
  await p.click("#studio-play");

  /* pattern A becomes the bridge: the run splits where the part changes */
  await p.click("#studio-pat");
  assert.equal(await act(p, "part-verse").getAttribute("aria-pressed"), "true");
  await act(p, "part-bridge").click();
  await sheetOut(p);
  const now = await parts();
  assert.deepEqual(now.slice(0, 4).map((x) => x[0]), ["桥段", "主歌", "桥段", "主歌"]);
  assert.equal(await p.locator('#studio-chain .st-chain-cell[data-slot="1"]').evaluate((e) => e.style.gridRow), "2", "the slot after a one-bar part starts a new row");
  await p.click("#studio-undo");
  assert.deepEqual((await parts())[0], ["主歌", "1/span2"], "one undo brings the part back");
  assert.deepEqual(errors, []);
});

test("studio: the bar has undo and AI, and a drum's tab draws its bar (12.28)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const hits = (d) => p.getAttribute(`#studio-tabs .st-tab[data-drum="${d}"] svg`, "data-hits");
  assert.equal(await p.isDisabled("#studio-undo"), true, "nothing to undo yet");
  assert.equal(await p.isHidden("#studio-hint"), false, "the line about the beat keys shows until one is used");
  assert.equal(await hits("kick"), "3");
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  assert.equal(await hits("kick"), "4");
  await p.click("#studio-undo");
  assert.equal(await hits("kick"), "3");
  assert.equal(await cellOn(p, 1), false);
  await p.locator("#studio-beats .st-beat").first().click();
  assert.equal(await p.isHidden("#studio-hint"), true);
  await p.click("#studio-ai");
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "ai");
  await closeSheets(p);
  await p.click("#studio-tempo");
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "m.song", "the name and tempo open 歌曲");
  assert.deepEqual(errors, []);
});

test("studio: 96 slots is the limit, and the slot sheet's insert toasts rather than adding a 97th", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  for (let i = 0; i < 95; i++) await p.click("#studio-add");
  assert.equal(await p.locator(".st-chain-cell").count(), 96);
  const selected = await p.getAttribute("#v-studio .st-chain-cell.sel", "data-slot");
  assert.equal(selected, "95", "+ selects the new last slot");
  await p.locator(".st-chain-cell").nth(95).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-insert").click();
  await p.waitForSelector("#toast:not([hidden])");
  assert.match(await p.textContent("#toast"), /最多 96 段/);
  assert.equal(await p.locator(".st-chain-cell").count(), 96, "still 96 slots");
  assert.equal(await p.isHidden("#studio-sheet"), false, "the sheet stays open at the limit");
  await act(p, "slot-copy").click();
  assert.equal(await p.locator(".st-chain-cell").count(), 96, "copy after is refused too");
  assert.deepEqual(errors, []);
});

test("studio: the slot sheet's edits work while the whole song plays", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await growToPattern(p, 2);
  await growToPattern(p, 0);          /* the chain's + appends the edit pattern: keep it on A */
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  await p.click("#studio-add");
  await p.click("#studio-add");
  assert.equal(await p.locator(".st-chain-cell").count(), 3);
  let chain;
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "song");

  /* the selected slot is the last one: copy it after itself without stopping */
  await p.locator(".st-chain-cell").nth(2).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-copy").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await p.locator(".st-chain-cell").count(), 4, "the chain grew while playing");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "the song keeps playing");
  assert.equal(await p.getAttribute("#v-studio", "data-mode"), "song");
  await p.waitForTimeout(400);
  assert.ok(await p.locator("#v-studio .st-chain-cell.playing").count() >= 1, "the playhead still paints");
  await waitStored(p, { song: [0, 0, 0, 0] });

  await p.locator(".st-chain-cell").nth(3).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await p.locator(".st-chain-cell").count(), 3, "the chain shrank while playing");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true");
  await waitStored(p, { song: [0, 0, 0] });

  /* the letters in the slot sheet change a slot while the song plays too */
  await p.locator(".st-chain-cell").nth(2).click();
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await waitStored(p, { song: [0, 0, 2] });
  chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain, ["A", "A", "C"], "the slot sheet's letter changed the slot while playing");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "the song still plays");
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assert.deepEqual(errors, []);
});

test("studio: a chain edit while the song plays freezes the heard bar and acts from the next one", { skip, timeout: 180000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  const BPM = 140, EDITED = [0, 1, 2];
  const play = async () => {
    await p.evaluate(() => { window.__studioHits.length = 0; window.__studioNotes.length = 0; window.__studioChain.length = 0; });
    await p.click("#studio-play");
    await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "song");
  };
  const heard = (slot, pat) => p.waitForFunction(({ slot, pat }) => {
    const d = document.querySelector("#v-studio").dataset;
    return d.playSlot === slot && d.playPat === pat;
  }, { slot, pat }, { timeout: 15000 });
  const stop = async () => {
    await p.click("#studio-play");
    await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  };
  const attr = (name) => p.getAttribute("#v-studio", name);

  /* (a) insert before the heard slot: the heard B keeps sounding and moves to index 2; the next bar is C */
  await preparedTape(p, EDITED, BPM);
  await play();
  await heard("1", "1");
  await openSlotSheet(p, 0);
  await act(p, "slot-insert").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await attr("data-play-slot"), "2", "insert before the heard slot moves the playhead to index 2");
  assert.equal(await attr("data-play-pat"), "1", "the heard bar keeps its pattern");
  assert.deepEqual(await chainLetters(p), ["A", "A", "B", "C"]);
  await heard("0", "0");                       /* bar 3, after the next one has played */
  await stop();
  assertBars((await scheduledBarPatterns(p, BPM)).bars, [0, 1, 2]);

  /* (b) delete before the heard slot: the heard B stays at index 0; the chain's C follows it */
  await preparedTape(p, EDITED, BPM);
  await play();
  await heard("1", "1");
  await openSlotSheet(p, 0);
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await attr("data-play-slot"), "0", "delete before the heard slot moves the playhead to index 0");
  assert.equal(await attr("data-play-pat"), "1", "the heard bar keeps its pattern");
  assert.deepEqual(await chainLetters(p), ["B", "C"]);
  await heard("1", "2");                       /* the next bar is C */
  await heard("0", "1");                       /* and then B again */
  await stop();
  assertBars((await scheduledBarPatterns(p, BPM)).bars, [0, 1, 2]);

  /* (c) delete the heard slot: B finishes at index 1, whose letter is now C; the next bar is that C */
  await preparedTape(p, EDITED, BPM);
  await play();
  await heard("1", "1");
  await openSlotSheet(p, 1);
  await act(p, "slot-del").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await attr("data-play-slot"), "1", "the following slot slides into the heard index");
  assert.equal(await attr("data-play-pat"), "1", "the deleted slot's bar still finishes with its own pattern");
  assert.deepEqual(await chainLetters(p), ["A", "C"]);
  await heard("1", "2");                       /* the following C, at the same index */
  await heard("0", "0");
  await stop();
  assertBars((await scheduledBarPatterns(p, BPM)).bars, [0, 1, 2]);

  /* (d) change the heard slot's letter: B's bar finishes, C follows, and the new letter plays on the next pass */
  await preparedTape(p, EDITED, BPM);
  await play();
  await heard("1", "1");
  await openSlotSheet(p, 1);                                        /* select slot 1, then its sheet */
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await attr("data-play-slot"), "1");
  assert.equal(await attr("data-play-pat"), "1", "the heard B is not replaced mid-bar");
  assert.deepEqual(await chainLetters(p), ["A", "C", "C"]);
  await heard("2", "2");                       /* C, the following slot */
  await heard("0", "0");                       /* A, the next pass's first slot */
  await heard("1", "2");                       /* the changed letter, now on its next pass */
  await heard("0", "0");
  await stop();
  assertBars((await scheduledBarPatterns(p, BPM)).bars, [0, 1, 2, 0, 2]);

  assert.deepEqual(errors, []);
});

test("studio: the demo tape loads 24 slots and survives a reload", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openMenu(p);
  const tabs = await p.$$eval("#studio-sheet .mn-tab", (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(tabs, ["文件", "编辑", "歌曲", "AI", "?"], "the menu's five tabs");
  await sheetOut(p);
  await sheetGone(p);
  await useTemplate(p, "夜色");

  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "song", "the demo opens on the song screen (decisions.md 53)");
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "0", "pattern A");
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 24, "the demo tape is 24 slots");
  const chain = await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent));
  assert.deepEqual(chain.join(""), "ABCDABCDEFGHEFGHABCDEFGH");
  await waitStored(p, { song: [0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7] });

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 24, "still 24 slots after the reload");
  assert.deepEqual(errors, []);
});

test("studio: the demo template opens with its own patterns, not the old C", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  /* give C a kick, then load the demo tape: C is the demo's own third pattern now */
  await growToPattern(p, 2);
  await p.locator('#studio-grid .st-cell[data-step="2"]').click();
  await waitKicks(p, 2, [2]);
  await useTemplate(p, "夜色");
  await p.click("#studio-pat");
  assert.equal(await p.locator("#studio-sheet .st-pat-btn").count(), 9, "the demo's eight patterns and the next one");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  const kicks = await p.$$eval("#studio-grid .st-cell.on", (els) => els.map((e) => Number(e.dataset.step)));
  assert.deepEqual(kicks, [0, 7, 10], "C is the demo's third bar, not the old edit");
  assert.deepEqual(errors, []);
});

test("studio: playing the song [A, B] at 140 BPM walks slot 0 -> 1 -> 0 and schedules both patterns", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  /* B is a pattern of its own: one kick, no demo notes */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 0, "B starts empty");
  await p.locator('#studio-grid .st-cell[data-step="2"]').click();
  await setTempo(p, 140);
  assert.match(await p.textContent("#studio-bpm"), /140 BPM/);

  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.deepEqual(await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent)), ["A"]);
  await p.click("#studio-add");
  assert.deepEqual(await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent)), ["A", "B"]);
  /* ▸ on the song screen starts at the selected slot: pick the first one to hear the whole chain from the top */
  await p.locator(".st-chain-cell").first().click();
  await p.evaluate(() => { window.__studioChain.length = 0; window.__studioHits.length = 0; window.__studioNotes.length = 0; });

  await p.click("#studio-play");
  assert.equal(await p.getAttribute("#v-studio", "data-mode"), "song");
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "0");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playSlot === "1", null, { timeout: 15000 });
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "1");
  assert.deepEqual(await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.classList.contains("playing"))), [false, true]);
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playSlot === "0", null, { timeout: 15000 });
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0");

  const pats = await p.evaluate(() => {
    const seen = new Set();
    for (const call of window.__studioChain) for (const e of call.events) seen.add(e.p);
    return [...seen];
  });
  assert.deepEqual(pats.sort(), [0, 1], "chainEvents scheduled both patterns");
  assert.ok(await p.evaluate(() => window.__studioHits.length > 0), "drum hits were scheduled");
  assert.ok(await p.evaluate(() => window.__studioNotes.length > 0), "melodic notes were scheduled");
  assert.deepEqual(errors, []);
});

test("studio: ▸ on the song screen starts at the selected slot and wraps after the last one", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  const BPM = 140;
  await preparedTape(p, [0, 1, 2, 3], BPM);
  await p.locator("#studio-chain .st-chain-cell").nth(2).click();
  assert.equal(await p.getAttribute("#v-studio .st-chain-cell.sel", "data-slot"), "2", "slot 3 is selected");
  assert.equal(await p.getAttribute("#studio-play", "aria-label"), "从第 3 格播放", "the play button says where it starts");
  await p.evaluate(() => { window.__studioChain.length = 0; window.__studioHits.length = 0; window.__studioNotes.length = 0; });

  await p.click("#studio-play");
  assert.equal(await p.getAttribute("#v-studio", "data-mode"), "song");
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "2", "the selected slot is heard first");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "2");
  assert.deepEqual(await p.$$eval(".st-chain-cell", (els) => els.map((e) => e.classList.contains("playing"))), [false, false, true, false]);
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playSlot === "3", null, { timeout: 15000 });
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "3");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playSlot === "0", null, { timeout: 15000 });
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0", "after the last slot the chain wraps to the top");
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assertBars((await scheduledBarPatterns(p, BPM)).bars, [2, 3]);
  assert.deepEqual(errors, []);
});

test("studio: the slot sheet's play button starts the chain at that slot", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await preparedTape(p, [0, 1, 2, 3], 140);
  await openSlotSheet(p, 1);
  assert.equal(await p.getAttribute("#studio-sheet .st-slot-play", "aria-label"), "从这里播放");
  const box = await p.locator("#studio-sheet .st-slot-play").boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, `the slot play button is a 44 px target (${box.width}x${box.height})`);
  await p.click("#studio-sheet .st-slot-play");
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "song");
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "1", "the sheet's slot is heard first");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "1");
  assert.equal(await p.getAttribute("#studio-play", "aria-label"), "停止", "the play button is now Stop");
  assert.deepEqual(errors, []);
});

test("studio: a pattern picked while A plays waits for the bar boundary and never schedules B early", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  /* make B distinct: one kick on step 3 */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  await p.locator('#studio-grid .st-cell[data-step="2"]').click();
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  await p.evaluate(() => { window.__studioChain.length = 0; });

  await p.click("#studio-play");
  assert.equal(await p.getAttribute("#v-studio", "data-mode"), "pattern");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0");
  await p.waitForTimeout(300);

  await p.click("#studio-pat");
  /* what the scheduler knew at the instant B was tapped: the last scheduled tick and the heard tick */
  await p.evaluate(() => {
    window.__queueClick = null;
    document.querySelector("#studio-sheet").addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest(".st-pat-btn");
      if (!btn || btn.dataset.pat !== "1" || window.__queueClick) return;
      window.__queueClick = { heard: window.__studioHeard, scheduled: window.__studioScheduled };
    }, true);
  });
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  const click = await p.evaluate(() => window.__queueClick);
  assert.ok(click, "the B tap was recorded");
  const boundary = Math.ceil(Math.max(click.scheduled, click.heard + 1) / 384) * 384;
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "1", "the edit view is B at once");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0", "the ears are still on A");
  assert.equal(await p.locator("#studio-pat.queued").count(), 1, "the letter blinks while it waits");
  const period = await p.locator("#studio-pat").evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
  assert.ok(Math.abs(period - 120 / 82) < 0.02, `two beats at 82 BPM, got ${period}s`);
  await p.waitForTimeout(100);
  assert.equal(await p.locator("#v-studio .st-cell.playing").count(), 0, "no playhead until the ears reach B");

  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playPat === "1", null, { timeout: 15000 });
  assert.equal(await p.locator("#studio-pat.queued").count(), 0, "the blink stops at the boundary");
  /* the scheduler runs 0.1 s ahead; wait until B's first event has been scheduled, then look at where it landed */
  await p.waitForFunction(() => window.__studioChain.some((c) => c.chain.length === 1 && c.chain[0] === 1 && c.events.some((e) => e.p === 1)), null, { timeout: 5000 });

  const sched = await p.evaluate(() => {
    const out = { b: [], a: [] };
    for (const call of window.__studioChain) {
      const p = call.chain.length === 1 ? call.chain[0] : null;
      for (const e of call.events) {
        if (p === 1 && e.track === "drums" && e.key === "kick") out.b.push({ from: call.from, tick: e.tick });
        if (p === 0) out.a.push({ from: call.from, tick: e.tick });
      }
    }
    return out;
  });
  assert.ok(sched.b.length > 0, "B's kick was scheduled");
  /* B's kick is step 3 (tick 48, an even step, so no swing), placed from the boundary */
  assert.equal(sched.b[0].tick, boundary + 48, `B starts exactly at the boundary ${boundary}`);
  assert.ok(sched.b.every((e) => e.from >= boundary && e.tick >= boundary), `no B event before bar tick ${boundary}: ${JSON.stringify(sched.b.slice(0, 5))}`);
  assert.deepEqual(sched.a.filter((e) => e.tick >= boundary), [], "A has no event at or after the boundary");
  assert.deepEqual(errors, []);
});

test("studio: a second shot while queued replaces the first, and stop clears a waiting queue", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  /* B: a kick on step 2; C: a kick on step 4 */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  await p.locator('#studio-grid .st-cell[data-step="3"]').click();
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  await p.evaluate(() => { window.__studioChain.length = 0; });

  await p.click("#studio-play");
  await p.waitForTimeout(250);
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  assert.equal(await p.locator("#studio-pat.queued").count(), 1, "B is queued");
  /* before the scheduler crosses the boundary, a second pick replaces the first */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  assert.equal(await p.locator("#studio-pat.queued").count(), 1, "C is now the queued one");
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "2");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0", "the ears are still on A");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.playPat === "2", null, { timeout: 15000 });
  assert.equal(await p.evaluate(() => window.__studioChain.some((c) => c.chain.length === 1 && c.chain[0] === 1)), false,
    "the replaced B pick was never scheduled");

  /* a queue that is still waiting dies with stop */
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  await p.click("#studio-play");
  await p.waitForTimeout(200);
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  assert.equal(await p.locator("#studio-pat.queued").count(), 1, "B is queued again");
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assert.equal(await p.locator("#studio-pat.queued").count(), 0, "stop clears the blink");
  const scheduled = await p.evaluate(() => window.__studioChain.length);
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.__studioChain.length), scheduled, "nothing is scheduled after stop");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "");
  assert.deepEqual(errors, []);
});

test("studio: picking the pattern the ears hear cancels a queue the scheduler has not crossed", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await hitCountingPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await skipTour(p);
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  await p.locator('#studio-grid .st-cell[data-step="1"]').click();
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  await p.evaluate(() => { window.__studioChain.length = 0; });

  await p.click("#studio-play");
  await p.waitForTimeout(250);
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  assert.equal(await p.locator("#studio-pat.queued").count(), 1, "B is queued");
  /* A is what the ears hear and the scheduler has not crossed: picking A cancels the queue */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  assert.equal(await p.locator("#studio-pat.queued").count(), 0, "the blink is gone");
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "0");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0");
  await p.waitForTimeout(3400);                 /* past the boundary it would have used */
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "0", "A kept playing");
  assert.equal(await p.evaluate(() => window.__studioChain.some((c) => c.chain.length === 1 && c.chain[0] === 1)), false,
    "B was never scheduled after the cancel");
  assert.deepEqual(errors, []);
});

test("studio: every screen fits at 375x667 with 44 px buttons and 56 px grid cells, and stays in the view at 331x359", { skip, timeout: 120000 }, async (t) => {
  const screens = ["drums", "bass", "chords", "melody", "song", "mixer"];
  const { p, errors } = await rtPage(t, { width: 375, height: 667 });
  await studioOpen(p);
  await skipTour(p);
  for (const screen of screens) {
    await p.click(`#studio-screens .st-scr[data-screen="${screen}"]`);
    await skipScreenTour(p);
    const m = await p.evaluate(() => {
      const v = document.querySelector("#v-studio");
      return { scroll: v.scrollHeight, client: v.clientHeight };
    });
    assert.ok(m.scroll <= m.client, `${screen}: no page scroll (${m.scroll} <= ${m.client})`);
    const small = await p.$$eval("#v-studio button", (els) => els.filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
    }).map((e) => ({ id: e.id || e.className, text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })));
    assert.deepEqual(small, [], `${screen}: every button is at least 44 px`);
    if (screen === "drums" || screen === "bass" || screen === "melody") {
      const cells = await cellWidths(p);
      assert.equal(cells.length, 16);
      assert.deepEqual(cells.filter((c) => c.w < 56 || c.h < 56), [], `${screen}: every cell is at least 56 px`);
    }
  }

  /* the same view made 331x359 tall (375 x 455: under 570 px the case drops its nameplate, lopda.css, and keeps 96 px) must not spill */
  const { p: q, errors: errors2 } = await rtPage(t, { width: 375, height: 455 });
  await studioOpen(q);
  await skipTour(q);
  const view = await q.evaluate(() => {
    const r = document.querySelector("#v-studio").getBoundingClientRect();
    return { w: r.width, h: r.height };
  });
  assert.ok(view.w >= 330 && view.w <= 332 && view.h >= 358 && view.h <= 360, `the view is 331x359 (${view.w}x${view.h})`);
  const cellsAt331 = {};
  for (const screen of screens) {
    await q.click(`#studio-screens .st-scr[data-screen="${screen}"]`);
    await skipScreenTour(q);
    const bad = await q.evaluate(() => {
      const v = document.querySelector("#v-studio");
      const vr = v.getBoundingClientRect();
      const out = [];
      for (const e of v.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (r.left < vr.left - 1 || r.right > vr.right + 1 || r.top < vr.top - 1 || r.bottom > vr.bottom + 1) {
          out.push({ tag: e.tagName, cls: String(e.className).slice(0, 40), id: e.id,
            l: Math.round(r.left - vr.left), t: Math.round(r.top - vr.top),
            r: Math.round(r.right - vr.left), b: Math.round(r.bottom - vr.top) });
        }
      }
      return { out: out.slice(0, 8), scroll: v.scrollHeight, client: v.clientHeight, sw: v.scrollWidth, cw: v.clientWidth };
    });
    assert.deepEqual(bad.out, [], `${screen}: nothing overflows the 331x359 view: ${JSON.stringify(bad)}`);
    assert.ok(bad.scroll <= bad.client && bad.sw <= bad.cw, `${screen}: the view does not scroll at 331x359`);
    /* the 44 px rule holds for every button that is not one of the grid cells, or a beat key, as tall as its row of cells */
    const small = await q.$$eval("#v-studio button", (els) => els.filter((e) => {
      const r = e.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || e.classList.contains("st-cell") || e.classList.contains("st-beat")) return false;
      return r.width < 44 - 0.5 || r.height < 44 - 0.5;
    }).map((e) => ({ id: e.id || e.className, text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })));
    assert.deepEqual(small, [], `${screen}: every non-cell button is at least 44 px at 331x359: ${JSON.stringify(small)}`);
    if (screen === "drums" || screen === "bass" || screen === "melody") {
      const cells = await cellWidths(q);
      assert.equal(cells.length, 16);
      cellsAt331[screen] = { minW: Math.min(...cells.map((c) => c.w)), minH: Math.min(...cells.map((c) => c.h)),
        maxW: Math.max(...cells.map((c) => c.w)), maxH: Math.max(...cells.map((c) => c.h)) };
      assert.deepEqual(cells.filter((c) => c.w < 40 - 0.5 || c.h < 40 - 0.5), [],
        `${screen}: every cell is at least 40 px at 331x359: ${JSON.stringify(cellsAt331[screen])}`);
    }
  }
  t.diagnostic(`331x359 grid cells: ${JSON.stringify(cellsAt331)}`);
  t.diagnostic(`331x359 view: ${view.w}x${view.h}`);
  const clippedTabs = await q.$$eval("#studio-screens .st-scr-name", (els) => els
    .filter((e) => e.scrollWidth > e.clientWidth + 1)
    .map((e) => ({ text: e.textContent, scroll: e.scrollWidth, client: e.clientWidth })));
  assert.deepEqual(clippedTabs, [], `331x359: every screen label fits (${JSON.stringify(clippedTabs)})`);

  /* "+" brings the new last slot into the chain's own viewport; the view itself never scrolls */
  await q.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(q);
  for (let i = 0; i < 30; i++) await q.click("#studio-add");
  const chainScroll = await q.evaluate(() => {
    const chain = document.querySelector("#studio-chain");
    const cells = chain.children, last = cells[cells.length - 1];
    const cr = chain.getBoundingClientRect(), lr = last.getBoundingClientRect();
    const v = document.querySelector("#v-studio");
    return { count: cells.length, top: chain.scrollTop, lastVisible: lr.top >= cr.top - 1 && lr.bottom <= cr.bottom + 1,
      viewTop: v.scrollTop, viewHeight: v.scrollHeight, viewClient: v.clientHeight };
  });
  assert.equal(chainScroll.count, 31);
  assert.ok(chainScroll.top > 0, "the chain scrolled");
  assert.ok(chainScroll.lastVisible, `the new last slot is in view: ${JSON.stringify(chainScroll)}`);
  assert.equal(chainScroll.viewTop, 0, "only the chain area scrolled");
  assert.ok(chainScroll.viewHeight <= chainScroll.viewClient);

  /* the sheets have to fit too, each with an on-screen way back */
  const sheetState = () => q.evaluate(() => {
    const v = document.querySelector("#v-studio"), vr = v.getBoundingClientRect();
    const sh = document.querySelector("#studio-sheet"), out = [];
    for (const e of sh.querySelectorAll("*")) {
      const r = e.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const box = e.closest(".mn-page");
      const scrolls = box && box !== e && box.scrollHeight > box.clientHeight + 1;
      /* a tall menu is a scroll box: its off-screen rows are allowed, but a row that spills sideways is not */
      if (scrolls && !(r.left < vr.left - 1 || r.right > vr.right + 1)) continue;
      if (r.left < vr.left - 1 || r.right > vr.right + 1 || r.top < vr.top - 1 || r.bottom > vr.bottom + 1) {
        out.push({ tag: e.tagName, cls: String(e.className).slice(0, 40) });
      }
    }
    return { out: out.slice(0, 8), hidden: sh.hidden, scroll: sh.scrollHeight, client: sh.clientHeight };
  });
  /* every button and row a sheet offers is a 44 px target */
  const sheetSmall = () => q.$$eval("#studio-sheet button", (els) => els.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
  }).map((e) => ({ text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })));
  await q.click('#studio-screens .st-scr[data-screen="drums"]');
  await skipScreenTour(q);
  await q.click("#studio-pat");
  let sheet = await sheetState();
  assert.equal(sheet.hidden, false);
  assert.deepEqual(sheet.out, [], `the pattern sheet fits at 331x359: ${JSON.stringify(sheet)}`);
  assert.ok(sheet.scroll <= sheet.client);
  assert.deepEqual(await sheetSmall(), [], "the pattern sheet's buttons are at least 44 px");
  await sheetOut(q);
  assert.equal(await q.isHidden("#studio-sheet"), true, "the pattern sheet's back button closes it");

  /* the copy page, one level below it, goes back to it */
  await q.click("#studio-pat");
  await act(q, "pat-copy").click();
  sheet = await sheetState();
  assert.deepEqual(sheet.out, [], `the copy page fits at 331x359: ${JSON.stringify(sheet)}`);
  assert.deepEqual(await sheetSmall(), [], "the copy page's buttons are at least 44 px");
  await sheetOut(q);
  assert.equal(await q.getAttribute("#studio-sheet", "data-sheet"), "pattern", "back is one level, to the pattern sheet");
  await sheetOut(q);
  assert.equal(await q.isHidden("#studio-sheet"), true);
  /* A goes to B, so the slot sheet below has two patterns to offer */
  await q.click("#studio-pat");
  await act(q, "pat-copy").click();
  await q.locator('#studio-sheet .st-pat-btn[data-pat="1"]').click();
  assert.equal(await q.getAttribute("#v-studio", "data-pat"), "1");

  for (const id of ["m.file", "m.edit", "m.song", "ai", "m.help"]) {
    await openTab(q, id);
    sheet = await sheetState();
    assert.equal(sheet.hidden, false);
    assert.deepEqual(sheet.out, [], `the ${id} tab fits at 331x359: ${JSON.stringify(sheet)}`);
    assert.ok(sheet.scroll <= sheet.client, `the ${id} tab's sheet does not scroll as a whole`);
    assert.deepEqual(await sheetSmall(), [], `every button on ${id} is at least 44 px`);
    await sheetOut(q);
    assert.equal(await q.isHidden("#studio-sheet"), true, "the bar's \u2715 closes the menu");
  }

  /* the slot sheet: the existing names plus one more, then the three edits in a row; every button is 44 px */
  await q.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(q);
  await q.locator(".st-chain-cell").first().click();
  assert.equal(await q.isHidden("#studio-sheet"), true, "a tap on another slot only selects it");
  await q.locator(".st-chain-cell").first().click();
  await q.waitForSelector("#studio-sheet:not([hidden])");
  sheet = await sheetState();
  assert.deepEqual(sheet.out, [], `the slot sheet fits at 331x359: ${JSON.stringify(sheet)}`);
  assert.ok(sheet.scroll <= sheet.client);
  const shot = await q.evaluate(() => {
    const letters = [...document.querySelectorAll("#studio-sheet .st-pat-btn")];
    const actions = [...document.querySelectorAll("#studio-sheet .mn-tile")];
    const rect = (e) => e.getBoundingClientRect();
    const rows = (els) => {
      const out = [];
      for (const e of els) {
        const r = rect(e);
        const row = out.find((x) => Math.abs(x.top - r.top) < 1);
        if (row) row.items.push(e);
        else out.push({ top: r.top, items: [e] });
      }
      return out;
    };
    return {
      letters: letters.length,
      play: !!document.querySelector("#studio-sheet .st-slot-play"),
      letterRows: rows(letters).map((r) => r.items.length),
      inverted: letters.filter((e) => e.classList.contains("on")).map((e) => e.dataset.pat),
      actions: actions.map((e) => e.textContent.trim()),
      actionRows: rows(actions).map((r) => r.items.length),
      actionH: Math.min(...actions.map((e) => rect(e).height)),
    };
  });
  assert.equal(shot.letters, 3, "the slot sheet shows the two existing patterns and the next one");
  assert.equal(shot.play, true, "the slot sheet's title has the play-from-here button");
  assert.deepEqual(shot.letterRows, [3], "the three names sit in one row");
  assert.deepEqual(shot.inverted, ["0"], "the slot's own letter is inverted");
  assert.deepEqual(shot.actions, ["前面插一段", "后面复制一段", "删掉这一格"]);
  assert.deepEqual(shot.actionRows, [3], "the three edits sit in one row");
  assert.ok(shot.actionH >= 44, `each slot action is 44 px (${shot.actionH})`);
  const smallSheet = await sheetSmall();
  assert.deepEqual(smallSheet, [], `every slot sheet button is at least 44 px: ${JSON.stringify(smallSheet)}`);
  await q.locator('#studio-sheet .st-pat-btn[data-pat="2"]').click();
  await q.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.deepEqual((await q.$$eval(".st-chain-cell", (els) => els.map((e) => e.textContent.slice(0, 1)))).slice(0, 3), ["C", "A", "A"],
    "the slot sheet's letter works at 331x359");

  assert.deepEqual(errors, []);
  assert.deepEqual(errors2, []);
});

test("studio: at iPhone width only the chosen screen's tab is solid ink, and the names on the tabs keep apart, in both languages", { skip, timeout: 120000 }, async (t) => {
  for (const locale of ["zh-CN", "en-US"]) {
    const { p, errors } = await rtPage(t, { width: 393, height: 760 }, locale);
    await studioOpen(p, locale);
    await skipTour(p);
    for (const screen of ["drums", "bass", "chords", "melody", "song", "mixer"]) {
      await p.click(`#studio-screens .st-scr[data-screen="${screen}"]`);
      await skipScreenTour(p);
      const m = await p.evaluate(() => {
        const bg = (e) => getComputedStyle(e).backgroundColor, box = (e) => e.getBoundingClientRect();
        const names = [...document.querySelectorAll("#studio-screens .st-scr-name")].map(box);
        const pat = document.querySelector("#studio-pat"), on = document.querySelector("#studio-screens .st-scr.on"), drum = document.querySelector("#studio-tabs .st-tab.on");
        return { ink: bg(on), pat: bg(pat), drum: drum && box(drum).width ? bg(drum) : "", h: box(pat).height, w: box(pat).width,
          tabs: [...document.querySelectorAll("#studio-screens .st-scr")].map((e) => box(e).width),
          gaps: names.slice(1).map((r, i) => r.left - names[i].right) };
      });
      assert.equal(m.ink, "rgb(31, 42, 20)", `${locale} ${screen}: the chosen tab is ink`);
      assert.notEqual(m.pat, m.ink, `${locale} ${screen}: the pattern key is not`);
      assert.equal(m.drum, screen === "drums" ? "rgb(125, 138, 88)" : "", `${locale} ${screen}: the chosen drum is mid tone`);
      assert.ok(m.h >= 44 && m.w >= 44 && Math.min(...m.tabs) >= 43.9, `${locale} ${screen}: the targets keep their size ${JSON.stringify(m)}`);
      if (screen === "chords") assert.equal(await p.$eval(".st-chord-cell .st-chord-name", (e) => getComputedStyle(e).borderTopWidth), "0px", "a chord's name is words, not a text field");
      assert.ok(Math.min(...m.gaps) >= 10, `${locale} ${screen}: names 10 px apart: ${JSON.stringify(m.gaps)}`);
    }
    assert.deepEqual(errors, []);
  }
});

test("studio: a tap on HOME stays and says why, a hold leaves", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const r = await p.locator("#home-key").boundingBox();
  const hold = async (ms) => { await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };
  await p.click("#studio-play");
  await hold(150);
  assert.equal(await p.isVisible("#v-studio"), true, "a tap does not leave");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "and the music goes on");
  assert.match(await p.textContent("#toast"), /按住 HOME[\s\S]*磁带已经存好/);
  await hold(800);
  await p.waitForSelector("#v-studio", { state: "hidden" });
  assert.deepEqual(errors, []);
});

test("studio: edits made before the tape read lands are refused, and the late song is still intact", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  /* hold the studio meta read for three seconds, so the demo screen is up while T.loaded is still false */
  await p.addInitScript(() => {
    let platform;
    Object.defineProperty(window, "LopdaPlatform", {
      configurable: true,
      get() { return platform; },
      set(v) {
        if (v && v.db && !v.db.__slowStudio) {
          const db = v.db, doc = db.doc;
          db.doc = function (path) {
            const d = doc.call(db, path);
            if (path === "data/users/local/studio" && d && typeof d.get === "function") {
              const get = d.get;
              d.get = function () {
                const started = get.apply(d, arguments);
                return new Promise((resolve, reject) => setTimeout(() => started.then(resolve, reject), 3000));
              };
            }
            return d;
          };
          db.__slowStudio = true;
        }
        platform = v;
      }
    });
  });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: studioLabel("zh-CN") }).click();
  await p.waitForSelector("#v-studio:not([hidden])");
  await p.waitForFunction(() => document.querySelectorAll("#v-studio .st-cell").length === 16);
  assert.notEqual(await p.getAttribute("#v-studio", "data-loaded"), "true", "the read is still in flight");

  /* the pattern pick does nothing and closes the sheet */
  await p.click("#studio-pat");
  await p.locator('#studio-sheet .st-pat-btn[data-pat="0"]').click();
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "0", "the pattern pick was refused");
  assert.equal(await p.isHidden("#studio-sheet"), true);

  /* "+" on the song screen does nothing either */
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 1);
  await p.click("#studio-add");
  assert.equal(await p.locator(".st-chain-cell").count(), 1, "+ was refused before the read");

  /* tapping the selected slot / its sheet is refused before the read too */
  await p.locator(".st-chain-cell").first().click();
  assert.equal(await p.isHidden("#studio-sheet"), true, "the slot sheet does not open before the read");
  assert.equal(await p.getAttribute("#v-studio .st-chain-cell", "data-slot"), "0", "the selection did not move");

  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.loaded === "true", null, { timeout: 10000 });
  await p.waitForTimeout(100);                  /* the tour may open once the tape is in */
  if (await p.locator("#v-studio .st-tour-box").count()) await p.keyboard.press("z");
  assert.equal(await p.getAttribute("#v-studio", "data-pat"), "0", "the real tape still shows pattern A");
  assert.equal(await p.locator(".st-chain-cell").count(), 1, "the late tape still has its one slot");
  assert.deepEqual(errors, []);
});

test("studio: a hidden page stops song playback and flushes the chain", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  await p.click("#studio-add");                 /* A, A: a dirty change for pause to flush */
  assert.equal(await p.locator(".st-chain-cell").count(), 2);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "song");
  await p.waitForTimeout(250);
  assert.ok(await p.locator("#v-studio .st-chain-cell.playing").count() >= 1);

  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "false");
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "");
  assert.equal(await p.locator("#v-studio .st-chain-cell.playing").count(), 0);
  await waitStored(p, { song: [0, 0] });        /* pause flushed; the debounce would not have fired yet */
  assert.deepEqual(errors, []);
});

test("studio: HOME stops the song player too", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "song");
  await p.waitForTimeout(300);
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "0");
  assert.ok(await p.locator("#v-studio .st-chain-cell.playing").count() >= 1, "the playing slot is inverted");
  await goHome(p);
  await p.waitForFunction(() => document.querySelector("#v-studio").dataset.mode === "");
  assert.equal(await p.getAttribute("#v-studio", "data-play-slot"), "");
  assert.equal(await p.getAttribute("#v-studio", "data-play-pat"), "");
  assert.equal(await p.locator("#v-studio .st-chain-cell.playing").count(), 0);
  assert.deepEqual(errors, []);
});

/* ---------------- 12.15/12.16: projects, undo, versions, the workspace, the guide and the AI ---------------- */
test("studio: undo and redo from the menu put an edit back and take it away again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const cell = p.locator('#studio-grid .st-cell[data-step="0"]');
  assert.equal(await cell.evaluate((e) => e.classList.contains("on")), true, "the demo kick starts on");
  await cell.click();
  assert.equal(await cell.evaluate((e) => e.classList.contains("on")), false);
  await openEdit(p);
  assert.equal(await act(p, "redo").isDisabled(), true, "nothing to redo yet");
  await act(p, "undo").click();
  assert.equal(await cell.evaluate((e) => e.classList.contains("on")), true, "undo brings the kick back");
  await act(p, "redo").click();
  assert.equal(await cell.evaluate((e) => e.classList.contains("on")), false, "redo removes it again");
  assert.deepEqual(errors, []);
});

test("studio: the tape library renames, opens, copies and deletes tapes", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const count = (n) => p.waitForFunction((want) => document.querySelectorAll("#studio-sheet .st-spine").length === want, n);
  await openLibrary(p);
  assert.equal(await tapes(p).count(), 1, "one tape at first");
  await tapeAct(p, "未命名磁带", "rename");
  await nameIt(p, "第一盘");
  await p.waitForSelector("#studio-sheet .st-spine");
  assert.match(await tapes(p).first().textContent(), /第一盘/);

  await newTape(p);
  await p.locator('#studio-grid .st-cell[data-step="3"]').click();      /* step 4, not in the demo */
  await waitKicks(p, 0, [0, 3, 7, 10]);
  await openLibrary(p);
  assert.equal(await tapes(p).count(), 2, "the library holds both tapes");
  await openTape(p, "第一盘");
  assert.equal(await cellOn(p, 3), false, "the first tape did not get the second tape's step 4");
  await openLibrary(p);
  await openTape(p, "未命名磁带");
  assert.equal(await cellOn(p, 3), true, "the second tape still has its step 4");

  /* a tape that is not the open one is copied, renamed and deleted where it stands */
  await openLibrary(p);
  await tapeAct(p, "第一盘", "copy");
  await count(3);
  assert.equal(await p.isVisible("#studio-sheet"), true, "a copy stays on the shelf");
  await tapeAct(p, "第一盘 副本", "rename");
  await nameIt(p, "第二盘");
  await p.waitForFunction(() => /第二盘/.test(document.querySelector("#studio-sheet").textContent));
  await tapeAct(p, "第二盘", "del");
  assert.equal(await tapes(p).count(), 3, "one press only arms the key");
  await act(p, "tape-del").click();
  await count(2);
  assert.doesNotMatch(await p.textContent("#studio-sheet"), /第二盘/);

  /* 整盘 on 编辑 copies the open tape and opens the copy */
  await closeSheets(p);
  await openEdit(p, "tape");
  await act(p, "copy").click();
  await sheetGone(p);
  assert.equal(await cellOn(p, 3), true, "the copy holds the same bar");
  await openLibrary(p);
  assert.equal(await tapes(p).count(), 3);
  assert.match(await p.textContent("#studio-sheet .st-spine.on"), /未命名磁带 副本/, "the copy is the open tape");
  assert.deepEqual(errors, []);
});

test("studio: under a delete the keyboard's A presses the key it is on, twice, and START does not start the music", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openLibrary(p);
  await tapeAct(p, "未命名磁带", "copy");
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-spine").length === 2);
  await tapeAct(p, "副本", "del");
  await act(p, "tape-del").focus();
  await p.keyboard.press("x");
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-spine").length === 1);
  assert.doesNotMatch(await p.textContent("#studio-sheet"), /副本/, "A was the second press");
  await p.locator("#studio-sheet .st-dots").first().focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(150);
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "false", "START on a menu's key plays nothing (issue #452)");
  /* the arrows walk the tabs; B steps back until the menu closes */
  await p.keyboard.press("z");
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "m.file", "back from the library is its tab");
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "m.edit");
  await p.keyboard.press("z");
  await sheetGone(p);
  await openMenu(p);
  assert.equal(await p.getAttribute("#studio-sheet", "data-sheet"), "m.edit", "the menu opens on the tab it was left on");
  await p.keyboard.press("z");
  await sheetGone(p);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await p.keyboard.press("Enter");
  assert.deepEqual(errors, []);
});

test("studio: a version is heard before it is taken back, and comes back across a reload", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const rows = () => p.locator('#studio-sheet [data-act="version"]');
  await setTempo(p, 86);
  assert.match(await p.textContent("#studio-bpm"), /86 BPM/);
  await openVersions(p);
  assert.equal(await rows().count(), 0);
  await act(p, "version-save").click();
  await p.waitForFunction(() => document.querySelectorAll('#studio-sheet [data-act="version"]').length === 1);
  assert.match(await rows().first().textContent(), /和现在一样/);
  await closeSheets(p);

  await setTempo(p, 90);
  assert.match(await p.textContent("#studio-bpm"), /90 BPM/);
  await openVersions(p);
  assert.match(await rows().first().textContent(), /速度/, "the row says what differs from now");
  await rows().first().click();
  await act(p, "version-listen").click();
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await p.waitForTimeout(500);
  await act(p, "version-listen").click();
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "false");
  assert.match(await p.textContent("#studio-bpm"), /90 BPM/, "listening leaves the tape as it was");
  assert.equal((await storedSong(p)).bpm, 90, "and saves nothing of the version");
  await act(p, "version-restore").click();
  await sheetGone(p);
  assert.match(await p.textContent("#studio-bpm"), /86 BPM/, "the version's tempo is back");
  await waitStored(p, { bpm: 86 });

  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  assert.match(await p.textContent("#studio-bpm"), /86 BPM/, "the restored tempo survives the reload");
  await openVersions(p);
  assert.equal(await rows().count(), 2, "going back kept the 90 BPM tape as a version too");
  assert.deepEqual(errors, []);
});

test("studio: the workspace zip comes back with every tape and version", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    window.__ws = null;
    LopdaPlatform.downloads.save = async ({ filename, data }) => {
      window.__ws = { filename, bytes: Array.from(new Uint8Array(await data.arrayBuffer())) };
      return { status: "saved" };
    };
  });
  await openTab(p, "m.file");
  await act(p, "export").click();
  await act(p, "export-all").click();
  await act(p, "export-go").click();
  await p.waitForFunction(() => window.__ws, null, { timeout: 30000 });
  const ws = await p.evaluate(() => window.__ws);
  assert.match(ws.filename, /^tape4-workspace-\d{8}\.zip$/);
  await closeSheets(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();       /* a change the import should undo */
  assert.equal(await cellOn(p, 0), false);
  const zip = { name: "workspace.zip", mimeType: "application/zip", buffer: Buffer.from(ws.bytes) };
  await p.setInputFiles("#studio-import-file", zip);
  await act(p, "import-replace").waitFor({ timeout: 30000 });
  assert.match(await p.textContent("#studio-sheet"), /里面有 1 盘磁带/);
  await act(p, "import-replace").click();
  assert.equal(await cellOn(p, 0), false, "one press replaces nothing");
  await act(p, "import-replace").click();
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-loaded") === "true"
    && document.querySelector('#studio-grid .st-cell[data-step="0"]').classList.contains("on"), null, { timeout: 30000 });

  /* what was replaced waits on 导入 and can be put back the same way */
  await openTab(p, "m.file");
  await act(p, "import").click();
  await act(p, "import-kept").click();
  await act(p, "import-replace").waitFor({ timeout: 30000 });
  await act(p, "import-replace").click();
  await act(p, "import-replace").click();
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-loaded") === "true"
    && !document.querySelector('#studio-grid .st-cell[data-step="0"]').classList.contains("on"), null, { timeout: 30000 });

  /* adding is the main key: the zip's tape joins the shelf, this one stays open and untouched */
  await p.setInputFiles("#studio-import-file", zip);
  await act(p, "import-add").waitFor({ timeout: 30000 });
  await act(p, "import-add").click();
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-spine").length === 2);
  await closeSheets(p);
  assert.equal(await cellOn(p, 0), false, "the open tape is still the open tape");
  assert.deepEqual(errors, []);
});

test("studio: a tape's JSON comes back as a new tape and keeps the one it came from", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    window.__json = null;
    LopdaPlatform.downloads.save = async ({ filename, data }) => {
      window.__json = { filename, text: await data.text() };
      return { status: "saved" };
    };
  });
  await exportTape(p, "json");
  await p.waitForFunction(() => window.__json, null, { timeout: 30000 });
  const out = await p.evaluate(() => window.__json);
  const doc = JSON.parse(out.text);
  doc.name = "imported";
  doc.template = "demo";                                                   /* a demo copy from another machine */
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();       /* this tape changes; the import must not touch it */
  assert.equal(await cellOn(p, 0), false);
  await p.setInputFiles("#studio-import-file", { name: "t.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
  await p.waitForFunction(() => /imported/.test(document.body.textContent) && document.querySelector('#studio-screens .st-scr[data-screen="song"]').classList.contains("on"), null, { timeout: 30000 });
  const items = await p.evaluate(async () => {
    const got = await LopdaPlatform.db.doc("data/users/local/studio").collection("items").get();
    return got.docs.map((d) => ({ name: d.data().name, template: d.data().template, step0: (d.data().patterns[0].notes.drums || []).some((n) => n.t === 0 && n.key === "kick") }));
  });
  assert.equal(items.length, 2, "the import adds a tape");
  const imp = items.find((x) => x.name === "imported"), old = items.find((x) => x.name !== "imported");
  assert.ok(imp && imp.step0 && imp.template === undefined, "the imported tape is the exported one, as the user's own");
  assert.ok(old && !old.step0, "the tape it came from keeps its edit");

  await p.setInputFiles("#studio-import-file", { name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"v":99}') });
  await p.waitForFunction(() => /更新的版本/.test(document.body.textContent), null, { timeout: 10000 });
  const many = JSON.parse(JSON.stringify(doc));
  while (many.patterns.length < 65) many.patterns.push(JSON.parse(JSON.stringify(doc.patterns[0])));
  await p.setInputFiles("#studio-import-file", { name: "many.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(many)) });
  await p.waitForFunction(() => /这盘有 65 段，四轨机最多 64 段/.test(document.body.textContent), null, { timeout: 10000 });
  await p.setInputFiles("#studio-import-file", { name: "bad.json", mimeType: "application/json", buffer: Buffer.from("not json") });
  await p.waitForFunction(() => /不是能读的磁带/.test(document.body.textContent), null, { timeout: 10000 });
  assert.deepEqual(errors, []);
});

test("studio: the guide, the demo and clear-track", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openTab(p, "m.help");
  await act(p, "guide").click();
  await p.waitForSelector("#studio-sheet .st-guide");
  assert.match(await p.textContent("#studio-sheet .mn-title"), /怎么玩 1\/5/);
  for (let i = 0; i < 4; i++) await act(p, "guide-next").click();
  assert.match(await p.textContent("#studio-sheet .mn-title"), /怎么玩 5\/5/);
  await act(p, "guide-next").click();
  await sheetGone(p);

  await useTemplate(p, "夜色");
  assert.match(await p.textContent("#studio-bpm"), /78 BPM/);
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 24, "the demo is 24 bars");

  await p.click('#studio-screens .st-scr[data-screen="drums"]');
  await skipScreenTour(p);
  assert.ok(await p.locator("#studio-grid .st-cell.on").count() > 0);
  await openEdit(p, "track");
  await act(p, "clear").click();
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 0, "the drum track is empty");
  await undoFromMenu(p);
  assert.ok(await p.locator("#studio-grid .st-cell.on").count() > 0, "undo brings the drums back");
  assert.deepEqual(errors, []);
});

test("studio: with no key nothing changes the tape; an AI reply is previewed and undoable", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  /* the local phrase matcher is gone (owner, 2026-10-31): with no key a request only says so, the tempo stays */
  const before = await p.textContent("#studio-bpm");
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await p.fill("#studio-ai-input", "来一首 E 大调 12 bar blues");
  await p.click("#studio-ai-new");
  assert.match(await p.textContent("#toast"), /没接上 AI/);
  assert.equal(await p.textContent("#studio-bpm"), before);
  await closeSheets(p);

  /* the harness' first ask is held open: the sheet shows the stage and the link line, and a signal flips the mark */
  await p.evaluate(() => {
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    window.__aiSignal = null;
    LP.ai.ask = (o) => {
      window.__aiSignal = o.onSignal;
      return new Promise((resolve) => { window.__aiResolve = resolve; });
    };
  });
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await p.fill("#studio-ai-input", "改成 100");
  await p.click("#studio-ai-edit");
  await p.waitForFunction(() => /看谱子|轮/.test((document.querySelector("#studio-ai-stage") || {}).textContent || ""));
  const link1 = await p.textContent("#studio-ai-link");
  assert.match(link1, /^[▮▯] /, "the link line starts with the mark");
  assert.equal(await p.isDisabled("#studio-ai-input"), true, "the input is disabled while busy");
  assert.equal(await p.locator('#studio-ai-edit, #studio-ai-new, #studio-sheet .st-ai-chip, #studio-sheet [data-act="ai-song"]').count(), 0, "only stop is offered while busy");
  await p.evaluate(() => window.__aiSignal({ phase: "think", think: 12, text: 0 }));
  const link2 = await p.textContent("#studio-ai-link");
  assert.notEqual(link2[0], link1[0], "a signal flips the mark");
  assert.match(link2, /在想/);
  await p.evaluate(() => window.__aiResolve('{"reply":"改到 100","calls":[{"tool":"set","bpm":100}],"done":true}'));
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  assert.match(await p.textContent("#studio-sheet .st-ai-reply"), /改到 100/);
  assert.equal(await p.textContent("#studio-bpm"), before, "a preview is not on the tape yet");
  await act(p, "ai-use").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.match(await p.textContent("#studio-bpm"), /100 BPM/);
  await undoFromMenu(p);
  assert.equal(await p.textContent("#studio-bpm"), before, "the AI edit is one undo step");
  assert.deepEqual(errors, []);
});

test("studio: a dropped AI line is dialled again, then the user decides; a long AI edit (over 64 changes) applies", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    window.__aiCalls = 0;
    /* 86 hat changes in two ops calls, like the owner's nine-bar rewrite (2026-10-30) */
    const ops = [];
    for (let i = 0; i < 86; i++) ops.push({ op: "setDrum", pattern: 0, drum: "hat", step: i % 16, on: i % 2 === 0, vel: 0.4 });
    const answer = JSON.stringify({ reply: "改好了很多处", calls: [{ tool: "ops", ops: ops.slice(0, 43) }, { tool: "ops", ops: ops.slice(43) }], done: true });
    LP.ai.ask = () => {
      window.__aiCalls++;
      /* the first four asks fail like a dead line: three automatic redials, then the user is asked */
      if (window.__aiCalls <= 4) { const e = new Error("offline"); e.code = "offline"; const r = Promise.reject(e); r.stop = () => {}; return r; }
      const ok = Promise.resolve(answer); ok.stop = () => {}; return ok;
    };
  });
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await p.fill("#studio-ai-input", "把踩镲改密一点");
  await p.click("#studio-ai-edit");
  await p.waitForFunction(() => /重拨/.test((document.querySelector("#studio-ai-stage") || {}).textContent || ""));
  await p.waitForSelector("#studio-ai-again", { timeout: 40000 });
  assert.equal(await p.evaluate(() => window.__aiCalls), 4, "three automatic redials after the first try");
  assert.match(await p.textContent("#studio-sheet .st-ai-trouble"), /做好的步骤都还在/);
  await p.click("#studio-ai-again");
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  assert.match(await act(p, "ai-keep-drums").textContent(), /鼓.*A，\d+ 处/);
  await act(p, "ai-use").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.doesNotMatch(await p.textContent("#toast"), /不合法/, "a preview of 86 changes applies");
  assert.deepEqual(errors, []);
});

test("studio: an AI draft becomes a new tape and leaves the current one alone", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    const plan = {
      card: 1, name: "雨夜测试", bpm: 100,
      sections: [
        { id: "intro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
        { id: "verse", chords: [0, 5, 3, 4], groove: "lofi-a", energy: 1, bass: "pulse", melody: true },
        { id: "chorus", chords: [3, 4, 0, 5], groove: "lofi-a", energy: 2, bass: "eighths", melody: true },
        { id: "outro", chords: [0], groove: "lofi-a", energy: 0, bass: "whole", melody: false },
      ],
      order: [["intro", 1], ["verse", 2], ["chorus", 2], ["verse", 2], ["chorus", 2], ["verse", 1], ["chorus", 1], ["outro", 1]],
    };
    const melody = { bars: [
      [[0, 2, 0.9], [3, 3, 0.7], [4, 4, 0.8], [8, 2, 0.8], [12, 1, 0.7]],
      { repeat: 1, end: [[8, 4, 0.9]] },
      { sequence: 1, by: 1 },
      [[0, 2, 0.9], [6, 1, 0.7], [8, 0, 0.9]],
    ] };
    const answers = { plan: JSON.stringify(plan), melody: JSON.stringify(melody),
      listen: JSON.stringify({ reply: "这盘磁带写好了", calls: [] }) };
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    window.__aiSteps = [];
    LP.ai.ask = (o) => {
      const m = /TAPE4 STEP: (\w+)/.exec(o.messages[0].content);
      const step = m ? m[1] : "";
      window.__aiSteps.push(step);
      return Promise.resolve(answers[step] || "{}");
    };
  });
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await p.fill("#studio-ai-input", "来个雨夜骨架");
  await p.click("#studio-ai-new");
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  assert.match(await p.textContent("#studio-sheet .st-sheet-label"), /新磁带/);
  assert.match(await p.textContent("#studio-sheet .st-ai-card"), /抽到风格卡.*BPM/);
  assert.match(await p.textContent("#studio-sheet .st-ai-reply"), /这盘磁带写好了/);
  /* the fake answers the chorus with the verse's notes, so the critic asks again: plan, melodies, listen */
  const steps = await p.evaluate(() => window.__aiSteps);
  assert.equal(steps[0], "plan");
  assert.equal(steps.at(-1), "listen");
  assert.ok(steps.filter((x) => x === "melody").length >= 2);
  await act(p, "ai-use").click();
  await p.waitForFunction(() => /100 BPM/.test((document.querySelector("#studio-bpm") || {}).textContent || ""));
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "song", "use and listen plays the whole song on the song screen");
  await openLibrary(p);
  assert.match(await p.textContent("#studio-sheet"), /雨夜测试/);
  assert.equal(await tapes(p).count(), 2, "the original tape is still there");
  assert.deepEqual(errors, []);
});

test("studio: the guide, library, versions and AI sheets fit 331x359 with 44 px controls", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t, { width: 375, height: 455 });
  await studioOpen(p);
  await skipTour(p);
  const check = async (where) => {
    const m = await p.evaluate(() => {
      const v = document.querySelector("#v-studio"), vr = v.getBoundingClientRect();
      const sh = document.querySelector("#studio-sheet"), sr = sh.getBoundingClientRect(), out = [];
      for (const e of sh.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const box = e.closest(".mn-page");
        const scrolls = box && box !== e && box.scrollHeight > box.clientHeight + 1;
        if (scrolls && !(r.left < vr.left - 1 || r.right > vr.right + 1)) continue;
        if (r.left < vr.left - 1 || r.right > vr.right + 1 || r.top < vr.top - 1 || r.bottom > vr.bottom + 1) out.push({ tag: e.tagName, cls: String(e.className).slice(0, 30), id: e.id });
      }
      const small = [...sh.querySelectorAll("button")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5);
      }).map((e) => ({ text: e.textContent.trim().slice(0, 20), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));
      const input = sh.querySelector("input");
      return { out: out.slice(0, 8), small, scroll: sh.scrollHeight, client: sh.clientHeight,
        input: input ? { w: input.getBoundingClientRect().width, h: input.getBoundingClientRect().height } : null };
    });
    assert.deepEqual(m.out, [], `${where}: nothing spills sideways or out of the view`);
    assert.deepEqual(m.small, [], `${where}: every button is at least 44 px`);
    assert.ok(m.scroll <= m.client + 1, `${where}: the sheet itself does not scroll (${m.scroll} <= ${m.client})`);
    if (m.input) assert.ok(m.input.h >= 44 - 0.5 && m.input.w >= 44 - 0.5, `${where}: the text field is a 44 px target`);
  };

  await openTab(p, "m.help");
  await act(p, "guide").click();
  await check("guide");
  await closeSheets(p);

  await openLibrary(p);
  await check("library");
  await tapes(p).first().locator(".st-dots").click();
  await check("a tape's keys");
  await act(p, "tape-move").click();
  await check("move");
  await sheetOut(p);
  await act(p, "tape-rename").click();
  await p.waitForSelector("#studio-sheet .st-name");
  await check("rename");
  await sheetOut(p);
  await folderChip(p, "示例").click();
  await check("the demo folder");
  await closeSheets(p);

  await openVersions(p);
  await act(p, "version-save").click();
  await p.locator('#studio-sheet [data-act="version"]').first().click();
  await check("versions");
  await sheetOut(p);
  await act(p, "export").click();
  await check("export");
  await sheetOut(p);
  await act(p, "import").click();
  await check("import");
  await closeSheets(p);

  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await check("AI");

  /* a job in progress: the card, the stage and the link line stay inside the screen */
  await p.evaluate(() => {
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    LP.ai.ask = () => new Promise(() => {});
  });
  await p.fill("#studio-ai-input", "改一下");
  await p.click("#studio-ai-edit");
  await p.waitForFunction(() => /[▮▯]/.test((document.querySelector("#studio-ai-link") || {}).textContent || ""));
  await p.waitForFunction(() => /看谱子|轮/.test((document.querySelector("#studio-ai-stage") || {}).textContent || ""));
  const spill = await p.evaluate(() => {
    const sh = document.querySelector("#studio-sheet"), sr = sh.getBoundingClientRect(), out = [];
    for (const e of sh.querySelectorAll("*")) {
      const r = e.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.left < sr.left - 1 || r.right > sr.right + 1) out.push({ tag: e.tagName, cls: String(e.className).slice(0, 30), id: e.id });
    }
    return out;
  });
  assert.deepEqual(spill, [], "AI progress: nothing spills sideways");
  assert.deepEqual(errors, []);
});

test("studio: the Demo folder holds only 夜色 and copies it without touching the current tape", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openLibrary(p);
  assert.deepEqual(await chipTexts(p), ["我的磁带 1", "示例 1", "+"]);
  await folderChip(p, "示例").click();
  const names = await p.$$eval('#studio-sheet [data-act="template"] b', (els) => els.map((e) => e.textContent));
  assert.deepEqual(names, ["夜色（neo-soul）"], "decisions.md 53: the other demos wait for Tape4 2.0");
  await closeSheets(p);

  await useTemplate(p, "夜色");
  assert.match(await p.textContent("#studio-bpm"), /78 BPM/);
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "song", "a song opens on the song screen");
  await p.click('#studio-screens .st-scr[data-screen="song"]');
  await skipScreenTour(p);
  assert.equal(await p.locator(".st-chain-cell").count(), 24);
  assert.equal(await p.locator(".st-chain-cell.same").count(), 2, "the selected pattern marks its two repeats");
  assert.deepEqual(errors, []);
});

test("studio: a copy of a demo that no longer ships stays in the library", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  /* a player who copied 茉莉花 before 1.0.2: the copy is their own tape and must not vanish */
  await p.evaluate(async () => {
    const s = LopdaSong.jasmineSong(Date.now());
    s.template = "jasmine";
    await LopdaPlatform.db.doc("data/users/local/studio/items/old-jasmine").set(s);
  });
  await studioOpen(p);
  if (await tourBox(p).count()) await skipTour(p);
  await openLibrary(p, "示例副本");
  assert.equal(await tapes(p).count(), 1);
  await openTape(p, "茉莉花");
  assert.match(await p.textContent("#studio-bpm"), /84 BPM/);
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "song");
  /* a new tape is a one-pattern beat: it opens on the drums */
  await openLibrary(p);
  await newTape(p);
  assert.equal(await p.getAttribute("#v-studio", "data-screen"), "drums");
  assert.deepEqual(errors, []);
});

test("studio: folders can be made, renamed and deleted, and their tapes return to My tapes", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openLibrary(p);
  await newFolder(p, "Ideas");
  assert.equal(await p.textContent("#studio-sheet .st-chip.on"), "Ideas 0", "the new folder is the open one");
  await newTape(p);
  await openLibrary(p, "Ideas");
  assert.equal(await tapes(p).count(), 1);

  await act(p, "folder-rename").click();
  await nameIt(p, "Songs");
  await p.waitForFunction(() => /Songs 1/.test((document.querySelector("#studio-sheet .st-chip.on") || {}).textContent || ""));

  /* a tape moves to another folder and back */
  await tapeAct(p, "未命名磁带", "move");
  await p.locator('#studio-sheet [data-act="move-to"]', { hasText: "我的磁带" }).click();
  await p.waitForFunction(() => /我的磁带 2/.test((document.querySelector("#studio-sheet .st-chip.on") || {}).textContent || ""));
  await tapes(p).first().locator(".st-dots").click();
  await act(p, "tape-move").click();
  await p.locator('#studio-sheet [data-act="move-to"]', { hasText: "Songs" }).click();
  await p.waitForFunction(() => /Songs 1/.test((document.querySelector("#studio-sheet .st-chip.on") || {}).textContent || ""));

  await act(p, "folder-del").click();
  assert.equal(await folderChip(p, "Songs").count(), 1, "one press deletes nothing");
  await act(p, "folder-del").click();
  await p.waitForFunction(() => /我的磁带 2/.test((document.querySelector("#studio-sheet .st-chip.on") || {}).textContent || ""));
  assert.equal(await folderChip(p, "Songs").count(), 0, "the folder is gone and its tape is back in My tapes");
  assert.deepEqual(errors, []);
});

test("studio: demo copies stay out of My tapes and clear in one go", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await useTemplate(p, "夜色");
  await useTemplate(p, "夜色");
  await openLibrary(p);
  assert.equal(await tapes(p).count(), 1, "the two template copies are not in My tapes");
  assert.doesNotMatch(await tapes(p).first().textContent(), /夜色/);
  assert.deepEqual(await chipTexts(p), ["我的磁带 1", "示例 1", "示例副本 2", "+"]);
  await folderChip(p, "示例副本").click();
  assert.equal(await tapes(p).count(), 2);
  await act(p, "copies-clear").click();
  await act(p, "copies-clear").click();
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-spine").length === 1);
  assert.match(await tapes(p).first().textContent(), /未命名磁带/, "the empty copies view falls back to My tapes");
  assert.deepEqual(await chipTexts(p), ["我的磁带 1", "示例 1", "+"]);
  assert.deepEqual(errors, []);
});

test("studio: editing a demo copy turns it into a normal tape in My tapes", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await useTemplate(p, "夜色");
  await openLibrary(p);
  assert.equal(await tapes(p).count(), 1, "the copy is not in My tapes yet");
  await folderChip(p, "示例副本").click();
  await openTape(p, "夜色");
  await setTempo(p, 80);                            /* the first real edit clears the template tag */
  await openLibrary(p);
  assert.deepEqual(await chipTexts(p), ["我的磁带 2", "示例 1", "+"], "the copies folder is gone");
  assert.deepEqual(errors, []);
});

/* ---------- 12.20.5: the twelve semitones, gate and the ornaments, offline ---------- */
test("studio synth: a melody note with acc 1 sounds a semitone higher", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const SR = 22050;
    const song = LopdaSong.newSong();
    song.patterns[0].notes.drums = [];
    song.patterns[0].notes.bass = [];
    song.patterns[0].notes.chords = [];
    song.patterns[0].notes.melody = [{ t: 0, len: 96, deg: 0, vel: 0.8 }];
    const ev = () => LopdaSong.events(song, 0, 0, 16 * LopdaSong.STEP);
    const low = await renderSongEvents(song, ev(), 1);
    song.patterns[0].notes.melody[0].acc = 1;
    const high = await renderSongEvents(song, ev(), 1);
    const f0 = 440 * Math.pow(2, (LopdaSong.noteMidi(song, "melody", 0, 0) - 69) / 12);
    const a = pitchAt(low.data, SR, f0, 0.15, 0.5);
    const b = pitchAt(high.data, SR, f0 * Math.pow(2, 1 / 12), 0.15, 0.5);
    return { peakLow: low.peak, peakHigh: high.peak, freqLow: a.freq, freqHigh: b.freq, cents: 1200 * Math.log2(b.freq / a.freq) };
  });
  t.diagnostic(`acc 0 ${r.freqLow.toFixed(1)} Hz, acc 1 ${r.freqHigh.toFixed(1)} Hz, ${r.cents.toFixed(1)} cents apart`);
  assert.ok(r.peakLow > 0.05 && r.peakHigh > 0.05, "both notes sound");
  assert.ok(Math.abs(r.cents - 100) < 15, `acc 1 is a semitone higher (${r.cents.toFixed(1)} cents)`);
  assert.deepEqual(errors, []);
});

test("studio synth: gate 0.25 falls silent after a quarter of the length plus the release", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const song = LopdaSong.newSong();
    song.patterns[0].notes.drums = [];
    song.patterns[0].notes.bass = [];
    song.patterns[0].notes.chords = [];
    song.patterns[0].notes.melody = [{ t: 0, len: 96, deg: 0, vel: 0.8, gate: 0.25 }];
    const ev = () => LopdaSong.events(song, 0, 0, 16 * LopdaSong.STEP);
    const short = await renderSongEvents(song, ev(), 1.2);
    song.patterns[0].notes.melody[0].gate = 1;
    const long = await renderSongEvents(song, ev(), 1.2);
    return {
      shortLast: short.last, longLast: long.last,
      shortTail: peakBetween(short.data, 0.36, 1.15), longMid: peakBetween(long.data, 0.4, 0.6),
    };
  });
  t.diagnostic(`gate 0.25 last ${r.shortLast.toFixed(3)} s, gate 1 last ${r.longLast.toFixed(3)} s`);
  assert.ok(r.shortLast < 0.4, `the short note ends after its quarter plus release (${r.shortLast})`);
  assert.ok(r.shortTail < 1e-4, `nothing sounds after it (${r.shortTail})`);
  assert.ok(r.longLast > 0.7, "the full-length note still rings");
  assert.ok(r.longMid > 0.01, "the full-length note sounds at 0.5 s");
  assert.deepEqual(errors, []);
});

test("studio synth: every bass and melody voice honours slide and vib and renders the same twice", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await studioPage(t, false);
  const r = await p.evaluate(async () => {
    const voices = { bass: 45, pick: 45, sub: 45, flute: 69, square: 69, pluck: 69, reed: 69, bowed: 69 };
    const out = [];
    for (const voice of Object.keys(voices)) {
      for (const kind of ["slide", "vib"]) {
        const opts = kind === "slide" ? { slide: true } : { vib: true };
        const a = await renderNote(voice, voices[voice], 0.4, 1, 1, opts);
        const b = await renderNote(voice, voices[voice], 0.4, 1, 1, opts);
        out.push({ voice, kind, peak: a.peak, diff: maxDiff(a.data, b.data) });
      }
    }
    return out;
  });
  for (const n of r) {
    assert.ok(n.peak > 0.01, `${n.voice} ${n.kind} sounds (peak ${n.peak})`);
    assert.ok(n.diff < 1e-4, `${n.voice} ${n.kind} renders the same twice (max difference ${n.diff})`);
  }
  assert.deepEqual(errors, []);
});

/* ---------------- real-time recording (docs/design/studio.md 12.24) ---------------- */
test("studio rec: REC counts one bar in, a melody key writes a note, and one undo takes the take back", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="melody"]');
  await skipScreenTour(p);
  assert.equal(await p.locator("#v-studio .st-cell.has-note").count(), 0, "the demo melody starts empty");
  assert.equal(await p.locator("#studio-tour").count(), 0, "the tour button is not in the bar");

  await p.click("#studio-rec");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "REC starts the pattern loop");
  assert.equal(await p.getAttribute("#v-studio", "data-rec"), "count", "the first pass is the count-in");
  assert.equal(await p.locator("#studio-rec").getAttribute("aria-pressed"), "true", "REC shows it is armed");

  /* one bar at the demo's 82 BPM is about 2.9 s; wait on the player's own state, not a guessed timeout */
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-rec") === "on", null, { timeout: 15000 });
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "the pattern keeps playing from the count-in");

  await p.locator('#studio-keys .st-key[data-deg="2"]').click();
  assert.equal(await p.locator("#v-studio .st-cell.has-note").count(), 1, "some step got the note");
  assert.equal(await p.locator("#v-studio .st-cell.rest").count(), 1, "the release ended it with a rest (12.24.2)");

  await p.click("#studio-rec");
  assert.equal(await p.getAttribute("#v-studio", "data-rec"), null, "a second REC stops recording");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true", "stopping REC keeps the loop playing");
  assert.equal(await p.locator("#v-studio .st-cell.has-note").count(), 1, "the take stays on the grid");

  await undoFromMenu(p);
  assert.equal(await p.locator("#v-studio .st-cell.has-note").count(), 0, "one undo removes the whole take");
  assert.deepEqual(errors, []);
});

test("studio rec: a drum tab tap while recording adds a hit", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);

  /* an empty drum bar makes "some step got a hit" unambiguous */
  await openEdit(p, "track");
  await act(p, "clear").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await p.locator("#v-studio .st-cell.on").count(), 0, "the drum track is empty");

  await p.click("#studio-rec");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-rec") === "on", null, { timeout: 15000 });
  await p.locator('#studio-tabs .st-tab[data-drum="snare"]').click();
  assert.equal(await p.locator('#studio-tabs .st-tab.on').getAttribute("data-drum"), "snare", "the tab still selects its drum");
  assert.ok(await p.locator("#v-studio .st-cell.on").count() >= 1, "the tap wrote a snare hit");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true");
  await p.click("#studio-rec");
  assert.equal(await p.getAttribute("#v-studio", "data-rec"), null);
  assert.deepEqual(errors, []);
});

test("studio rec: holding REC clears this pattern's track and starts a fresh count-in (12.24.1)", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  assert.ok(await p.locator("#v-studio .st-cell.on").count() > 0, "the demo bar has drums");
  const rec = p.locator("#studio-rec");
  const box = await rec.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(900);
  await p.mouse.up();
  assert.equal(await p.locator("#v-studio .st-cell.on").count(), 0, "the drums of this pattern are gone");
  assert.equal(await p.getAttribute("#v-studio", "data-rec"), "count", "a fresh take counts in; the release did not toggle REC off");
  assert.equal(await p.getAttribute("#v-studio", "data-playing"), "true");
  await rec.click();
  assert.equal(await p.getAttribute("#v-studio", "data-rec"), null);
  await undoFromMenu(p);
  assert.ok(await p.locator("#v-studio .st-cell.on").count() > 0, "undo brings the drums back");
  assert.deepEqual(errors, []);
});

test("studio rec: the ≡ menu replays the current screen's tour and the bar has no tour button", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click('#studio-screens .st-scr[data-screen="bass"]');
  await skipScreenTour(p);

  assert.equal(await p.locator("#studio-tour").count(), 0, "the ? button is gone from the bar");
  assert.equal(await p.locator("#studio-rec").count(), 1, "REC is the bar's second mini button");
  await openTab(p, "m.help");
  const row = act(p, "tour");
  assert.equal(await row.count(), 1, "the ? tab has the replay row");
  await row.click();
  await p.waitForSelector("#v-studio .st-tour-box");
  assert.equal(await p.locator("#studio-sheet").isHidden(), true, "the row closes the sheet");
  assert.equal(await p.locator("#v-studio .st-tour-hi").getAttribute("id"), "studio-grid", "the note screen's tour starts");
  assert.match(await tourText(p), /16 格还是一小节|16 squares are still one bar/);
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });
  assert.deepEqual(errors, []);
});

test("studio: score page tray imports, reorders and sends images down the score line", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    LP.ai = {
      on: () => true,
      line: () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true }),
      err: () => "test error",
      ask: (o) => {
        const user = [...o.messages].reverse().find((m) => m.role === "user");
        window.__scoreAsk = { use: o.use, model: o.model, parts: user.content.filter((part) => part.type === "image_url").map((part) => part.image_url.url) };
        return Promise.resolve(JSON.stringify({ title: "Test", key: "C", capo: 0, meter: "4/4", bpm: 96,
          bars: [{ chords: ["C"], beats: ["1", "1", "1", "1"] }] }));
      },
    };
  });
  await openScore(p);
  await p.setInputFiles("#studio-score-import", [
    { name: "first.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="white"/><rect width="50" height="50" fill="black"/></svg>') },
    { name: "second.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="black"/><rect width="50" height="50" fill="white"/></svg>') },
  ]);
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-score-thumb").length === 2);
  await p.click("#studio-score-left");
  await p.click("#studio-score-read");
  await p.waitForFunction(() => window.__scoreAsk && window.__scoreAsk.parts.length === 2);
  await p.waitForSelector("#studio-score-read", { state: "detached" });
  const result = await p.evaluate(async () => {
    async function leftPixel(url) {
      const image = new Image(); image.src = url; await image.decode();
      const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0);
      return ctx.getImageData(10, 25, 1, 1).data[0];
    }
    return { use: window.__scoreAsk.use, model: window.__scoreAsk.model, urls: window.__scoreAsk.parts,
      left: await Promise.all(window.__scoreAsk.parts.map(leftPixel)) };
  });
  /* the photos go down the score line; LP.ai picks that line's score model itself */
  assert.equal(result.use, "score");
  assert.equal(result.model, undefined);
  assert.ok(result.urls.every((url) => url.startsWith("data:image/jpeg;")), "pages are sent as JPEG data URLs");
  assert.ok(result.left[0] > 200, "the former second (white-left) page is now first");
  assert.ok(result.left[1] < 50, "the former first (black-left) page is now second");
  assert.deepEqual(errors, []);
});

test("studio: score notes go to the AI with the photos, and what they changed leads the result", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.evaluate(() => {
    LP.ai = {
      on: () => true,
      line: () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true }),
      err: () => "test error",
      ask: (o) => {
        const user = [...o.messages].reverse().find((m) => m.role === "user");
        window.__scoreText = user.content[0].text;
        return Promise.resolve(JSON.stringify({ title: "Test", key: "C", capo: 3, meter: "4/4", bpm: 96, accomp: "arpeggio", pick: "R5838583",
          bars: [{ chords: ["C"], beats: ["1", "1", "1", "1"] }] }));
      },
    };
  });
  await openScore(p);
  await p.setInputFiles("#studio-score-import", [
    { name: "page.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="white"/></svg>') },
  ]);
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-score-thumb").length === 1);
  await p.fill("#studio-score-note", "夹 3 品，照六线谱弹分解和弦");
  await p.click("#studio-score-read");
  await p.waitForFunction(() => typeof window.__scoreText === "string");
  assert.match(await p.evaluate(() => window.__scoreText), /NOTES: 夹 3 品，照六线谱弹分解和弦$/);
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  const lines = await p.locator("#studio-sheet .st-ai-preview .st-ai-card").allTextContents();
  assert.equal(lines[0], "变调夹 3 品，整首已升 3 个半音");
  assert.match(lines[1], /分解和弦/);
  assert.deepEqual(errors, []);
});

/* ---------- the DeepSeek review's P0 issues (#444-#449) ---------- */
/* an AI line that answers one edit, setting the tempo to bpm */
async function fakeAiTempo(p, bpm) {
  await p.evaluate((n) => {
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    LP.ai.ask = () => Promise.resolve(JSON.stringify({ reply: "改到 " + n, calls: [{ tool: "set", bpm: n }], done: true }));
  }, bpm);
}
async function askAiEdit(p, text) {
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  await p.fill("#studio-ai-input", text);
  await p.click("#studio-ai-edit");
  await p.waitForSelector("#studio-sheet .st-ai-preview");
}

test("studio: an AI edit preview belongs to its tape; after another tape is opened it is gone (#444)", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await fakeAiTempo(p, 100);
  await askAiEdit(p, "改成 100");
  await p.keyboard.press("z");                                           /* the preview waits in the sheet */
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await openLibrary(p);
  await newTape(p);
  const before = await p.textContent("#studio-bpm");
  await openTab(p, "ai");
  await p.waitForSelector("#studio-ai-input");
  assert.equal(await p.locator("#studio-sheet .st-ai-preview").count(), 0, "the other tape's preview is not offered here");
  assert.equal(await p.textContent("#studio-bpm"), before, "the new tape is untouched");
  assert.deepEqual(errors, []);
});

test("studio: an AI edit used while a pattern loops stops it first, and 听改后 plays the song (#449)", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.click("#studio-play");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-mode") === "pattern");
  await fakeAiTempo(p, 100);
  await askAiEdit(p, "改成 100");
  const view = (k) => p.getAttribute("#v-studio", k);
  assert.notEqual(await view("data-playing"), "true", "asking stops the loop");
  const before = await p.textContent("#studio-bpm");
  await act(p, "ai-after").click();
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-mode") === "song"
    && document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await act(p, "ai-use").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.notEqual(await view("data-playing"), "true");
  assert.notEqual(await p.textContent("#studio-bpm"), before);
  assert.match(await p.textContent("#studio-bpm"), /100 BPM/);
  assert.deepEqual(errors, []);
});

/* an AI line that keeps what it was asked and answers from a list */
async function fakeAi(p, answers) {
  await p.evaluate((list) => {
    LP.ai.on = () => true;
    LP.ai.line = () => ({ id: "l1", name: "Test", provider: "openrouter", vision: true });
    window.__aiAsked = [];
    LP.ai.ask = (o) => {
      window.__aiAsked.push(o.messages.map((m) => m.content));
      if (o.onUsage) o.onUsage({ in: 1200, out: 34 });
      const ok = Promise.resolve(JSON.stringify(list[Math.min(window.__aiAsked.length, list.length) - 1])); ok.stop = () => {}; return ok;
    };
  }, answers);
}
const lastAsk = (p) => p.evaluate(() => window.__aiAsked.at(-1)[1]);

test("studio AI: where and which tracks go with the request and are held; what comes back is ticked track by track", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const before = await p.textContent("#studio-bpm"), kicks = [0, 7, 10];
  const two = { reply: "底鼓踩满，贝斯小了", done: true, calls: [{ tool: "ops", ops: [{ op: "setDrum", pattern: 0, drum: "kick", step: 4, on: true, vel: 0.9 }] }, { tool: "mix", track: "bass", vol: 0.5 }] };
  await fakeAi(p, [{ reply: "", done: false, calls: [{ tool: "set", bpm: 120 }, { tool: "mix", track: "melody", vol: 0.2 }] }, two]);
  await openTab(p, "ai");
  await act(p, "ai-pat").click();
  await p.fill("#studio-ai-input", "鼓满一点");
  await act(p, "ai-track-melody").click();
  assert.equal(await p.inputValue("#studio-ai-input"), "鼓满一点", "a tick keeps the words");
  assert.match(await p.textContent("#studio-sheet"), /旋律锁住了，不会动/);
  await act(p, "ai-song").click();
  await p.click("#studio-ai-edit");
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  assert.match(await p.evaluate(() => window.__aiAsked[0][1]), /SCOPE: only the tracks drums, bass, chords\n/);
  assert.match(await p.evaluate(() => window.__aiAsked[1].at(-1)), /2 error: the melody track is locked/);
  assert.match(await p.textContent("#studio-sheet"), /用了 2,468 token/);
  assert.equal(await p.textContent("#studio-bpm"), before);

  /* only the drums are kept: the tempo and the bass stay as they were */
  for (const id of ["bass", "set"]) await act(p, "ai-keep-" + id).click();
  await act(p, "ai-after").click();
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-playing") === "true");
  await act(p, "ai-before").click();
  await p.waitForFunction(() => /停|听改前/.test(document.querySelector('[data-act="ai-before"]').textContent));
  await act(p, "ai-use").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  assert.equal(await p.textContent("#studio-bpm"), before);
  await waitKicks(p, 0, [0, 4, 7, 10]);
  await undoFromMenu(p);
  await waitKicks(p, 0, kicks);

  /* the request is remembered with what became of it, through a reload, and goes along with the next */
  await p.reload({ waitUntil: "networkidle" });
  await studioOpen(p);
  await openTab(p, "ai");
  await p.waitForSelector('#studio-sheet [data-act="ai-asked"]');
  assert.match(await act(p, "ai-asked").first().textContent(), /鼓满一点.*用了一部分/);
  await fakeAi(p, [{ reply: "不动", done: true, none: true, calls: [] }]);
  await p.fill("#studio-ai-input", "再少一点");
  await p.click("#studio-ai-edit");
  await p.waitForSelector("#studio-sheet .st-ai-preview");
  assert.match(await lastAsk(p), /EARLIER REQUESTS[^\n]*\n- "鼓满一点" -> partly used: 底鼓踩满，贝斯小了/);
  assert.equal(await act(p, "ai-use").count(), 0, "nothing changed, nothing to use");
  assert.deepEqual(errors, []);
});

test("studio AI: a question comes back with answers to tap, and 接着改 goes on from the preview", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const kick = (step) => ({ tool: "ops", ops: [{ op: "setDrum", pattern: 0, drum: "kick", step, on: true, vel: 0.9 }] });
  await fakeAi(p, [
    { calls: [], done: true, ask: "哪种更满？", options: ["鼓更密", "和弦更厚"] },
    { reply: "加了一脚", calls: [kick(4)], done: true },
    { reply: "又加一脚", calls: [kick(12)], done: true },
  ]);
  await askAiEdit(p, "更满");
  assert.match(await p.textContent("#studio-sheet .st-ai-reply"), /哪种更满/);
  await p.locator('#studio-sheet [data-act="ai-option"]', { hasText: "鼓更密" }).click();
  await p.waitForSelector('#studio-sheet [data-act="ai-use"]');
  assert.match(await lastAsk(p), /REQUEST: 更满\nYou asked: 哪种更满？\nThe user answered: 鼓更密/);
  await act(p, "ai-more").click();
  assert.match(await p.textContent("#studio-sheet"), /接着这一版改：更满/);
  await p.fill("#studio-ai-input", "再来一脚");
  await p.click("#studio-ai-edit");
  await p.waitForSelector('#studio-sheet [data-act="ai-use"]');
  assert.match(await act(p, "ai-keep-drums").textContent(), /A，2 处/, "both changes against the tape");
  await act(p, "ai-use").click();
  await p.waitForSelector("#studio-sheet", { state: "hidden" });
  await waitKicks(p, 0, [0, 4, 7, 10, 12]);
  assert.deepEqual(errors, []);
});

test("studio: clearing a tape keeps its folder and its versions, and saves what it held first (#445)", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openLibrary(p);
  await newFolder(p, "Ideas");
  await newTape(p);
  const rows = () => p.locator('#studio-sheet [data-act="version"]');
  await openVersions(p);
  await act(p, "version-save").click();
  await p.waitForFunction(() => document.querySelectorAll('#studio-sheet [data-act="version"]').length === 1);
  await closeSheets(p);

  await clearTape(p);
  assert.equal(await p.locator("#studio-grid .st-cell.on").count(), 3, "a cleared tape is the starting beat");
  await openVersions(p);
  assert.equal(await rows().count(), 2, "the saved version is still there, plus one from before the clear");
  assert.match(await p.textContent("#studio-sheet"), /清空之前/);
  await closeSheets(p);
  await p.waitForTimeout(400);                                           /* the cleared tape's save */
  await openLibrary(p, "Ideas");
  assert.equal(await tapes(p).count(), 1, "the cleared tape stays in its folder");
  assert.deepEqual(errors, []);
});

test("studio: copies is not a folder name, and tapes already filed under it show in My tapes (#446)", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await openLibrary(p);
  await newFolder(p, "Ideas");
  await act(p, "folder-rename").click();
  await nameIt(p, "copies");
  await p.waitForFunction(() => /这个名字不能用/.test(document.querySelector("#toast").textContent));

  /* a tape and a folder name from before the fix, as a workspace from elsewhere would bring them */
  await p.evaluate(async () => {
    const base = LopdaPlatform.db.doc("data/users/local/studio");
    const meta = (await base.get()).data();
    meta.folders = ["copies"];
    await base.set(meta);
    const s = LopdaSong.newSong(Date.now());
    s.name = "lost tape";
    s.folder = "copies";
    await base.collection("items").doc("lost1").set(s);
  });
  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await openTile(p);
  await openLibrary(p);
  assert.deepEqual(await chipTexts(p), ["我的磁带 2", "示例 1", "+"], "no user folder called copies");
  assert.match(await p.textContent("#studio-sheet"), /lost tape/, "the tape is back in My tapes");
  assert.deepEqual(errors, []);
});

test("studio: a workspace import that fails halfway puts every tape back (#447)", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  await p.locator('#studio-grid .st-cell[data-step="0"]').click();       /* this tape's own edit, to find again */
  assert.equal(await cellOn(p, 0), false);
  await p.waitForTimeout(400);
  const zip = await p.evaluate(() => {
    const s = LopdaSong.newSong(Date.now());
    s.name = "boom";
    const parts = LopdaZip.writeParts([
      { name: "workspace.json", data: JSON.stringify({ v: 1, current: "boom1", meta: { toured: {}, folders: [] } }) },
      { name: "items/boom1.json", data: JSON.stringify(s) },
      { name: "versions/boom1.json", data: JSON.stringify({ v: 1, versions: [] }) }
    ]);
    return new Blob(parts).arrayBuffer().then((b) => Array.from(new Uint8Array(b)));
  });
  /* the zip's tape cannot be stored (as when the phone is out of space) */
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (rec) {
      if (rec && rec.data && rec.data.name === "boom") throw new DOMException("full", "QuotaExceededError");
      return put.apply(this, arguments);
    };
  });
  await p.setInputFiles("#studio-import-file", { name: "workspace.zip", mimeType: "application/zip", buffer: Buffer.from(zip) });
  await act(p, "import-replace").waitFor({ timeout: 30000 });
  await act(p, "import-replace").click();
  await act(p, "import-replace").click();
  await p.waitForFunction(() => /存不了|失败/.test(document.querySelector("#toast").textContent), null, { timeout: 30000 });
  const items = await p.evaluate(async () => {
    const got = await LopdaPlatform.db.doc("data/users/local/studio").collection("items").get();
    return got.docs.map((d) => ({ id: d.id, name: d.data().name, step0: (d.data().patterns[0].notes.drums || []).some((n) => n.t === 0 && n.key === "kick") }));
  });
  assert.equal(items.length, 1, "only the old tape is stored");
  assert.notEqual(items[0].name, "boom");
  assert.equal(items[0].step0, false, "the old tape is back with its edit");
  assert.deepEqual(errors.filter((e) => !/full|Quota/.test(e)), []);
});

test("studio: with the version list unread, nothing can be saved over it and leaves the ten stored versions alone (#448)", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await rtPage(t);
  await studioOpen(p);
  await skipTour(p);
  const id = await p.evaluate(async () => (await LopdaPlatform.db.doc("data/users/local/studio").get()).data().current);
  /* ten versions already stored for this tape */
  await p.evaluate(async (tid) => {
    const s = (await LopdaPlatform.db.doc("data/users/local/studio").collection("items").doc(tid).get()).data();
    const versions = [];
    for (let i = 0; i < 10; i++) versions.push({ at: 2000 - i, name: "v" + i, song: s });
    await LopdaPlatform.db.doc("data/users/local/studio").collection("versions").doc(tid).set({ v: 1, versions });
  }, id);
  await goHome(p);
  await p.waitForTimeout(250);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  /* the versions document cannot be read on this open */
  await p.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (typeof key === "string" && /\/studio\/versions\//.test(key) && !window.__letVersions) throw new DOMException("broken", "UnknownError");
      return get.apply(this, arguments);
    };
  });
  await openTile(p);
  await openTab(p, "m.file");
  await act(p, "versions").click();
  await act(p, "version-save").click();
  await p.waitForFunction(() => /版本没读出来/.test(document.querySelector("#toast").textContent));
  await p.evaluate(() => { window.__letVersions = true; });
  const names = await p.evaluate(async (tid) => {
    const v = await LopdaPlatform.db.doc("data/users/local/studio").collection("versions").doc(tid).get();
    return v.data().versions.map((x) => x.name);
  }, id);
  assert.deepEqual(names, ["v0", "v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8", "v9"], "the ten versions are untouched");
  /* the versions row reads again instead of staying on 读取中 */
  await sheetOut(p);
  await act(p, "versions").click();
  await p.waitForFunction(() => document.querySelectorAll('#studio-sheet [data-act="version"]').length === 10);
  assert.deepEqual(errors, []);
});
