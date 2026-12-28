/* fake-yu / music.js — ten public-domain tunes arranged for Lo-PDA's four channels.
 *
 * Every chart is generated from the same note list that writes the melody channel, so what the
 * player hears and what the player hits cannot drift apart. A note is played with A; a note marked
 * ^ is a chime note played with B. A note marked ! is heard but judged only in the encore, and a
 * note marked _ is heard and never judged. The pitch is only a picture on the staff.
 *
 * Sources (all public domain, arrangements written for this app):
 *   小星星 / Twinkle — "Ah! vous dirai-je, maman", French folk song, 1761.
 *   欢乐颂 / Ode to Joy — Beethoven, Symphony No. 9, fourth movement, 1824.
 *   绿袖子 / Greensleeves — English folk song, 16th century.
 *   卡农 / Canon — Pachelbel, Canon in D, c. 1680.
 *   山魔王的宫殿 / Mountain King — Grieg, Peer Gynt Suite No. 1, 1875.
 *   土耳其进行曲 / Turkish March — Mozart, Piano Sonata No. 11, 1783.
 *   天鹅湖 / Swan Lake — Tchaikovsky, Swan Lake, 1876.
 *   匈牙利舞曲 / Hungarian Dance — Brahms, Hungarian Dance No. 5, 1869.
 *   致爱丽丝 / Für Elise — Beethoven, Bagatelle No. 25, 1810.
 *   小夜曲 / Serenade — Schubert, Ständchen, 1828.
 * MML is described in SPEC.md 6.3. The score strings here are original reductions for this chip.
 */

var FAKE_SONGS = (function () {
  "use strict";

  var CH = {
    C: ["c4", "e4", "g4"], G: ["g3", "b3", "d4"], Am: ["a3", "c4", "e4"],
    F: ["f3", "a3", "c4"], Dm: ["d4", "f4", "a4"], Em: ["e4", "g4", "b4"],
    Bm: ["b3", "d4", "f+4"], A: ["a3", "c+4", "e4"], D: ["d4", "f+4", "a4"],
    E: ["e4", "g+4", "b4"], B: ["b3", "d+4", "f+4"], Gm: ["g3", "b-3", "d4"],
    Bb: ["b-3", "d4", "f4"], Cm: ["c4", "e-4", "g4"],
    "F#m": ["f+3", "a3", "c+4"], "C#m": ["c+4", "e4", "g+4"], "G#m": ["g+3", "b3", "d+4"],
    "F#": ["f+3", "a+3", "c+4"], "C#": ["c+4", "e+4", "g+4"], "G#": ["g+3", "b+3", "d+4"]
  };

  var P2_PAT = {
    sparse: [0, "r", 2, "r", 1, "r", 2, "r"],
    alberti: [0, 2, 1, 2, 0, 2, 1, 2],
    offbeat: [0, 0, 1, 2, 0, 0, 1, 2],
    rolling: [0, 1, 2, 1, 0, 1, 2, 1],
    cascade: [0, 1, 2, 1, 2, 1, 0, 1],
    clock: [0, 2, 0, 2, 0, 2, 1, 2],
    waltz: [0, 1, 2, 1, 0, 1, 2, 1]
  };
  var TRI_PAT = {
    soft: [0, 2, 0, 2], walk: [0, 2, 0, 2], pump: [0, 0, 2, 2], low: [0, 0, 0, 2],
    oom: [0, 1, 2, 1], drone: [0, 0, 0, 0], march: [0, 2, 0, 1]
  };
  var NOISE_PAT = {
    soft: ["X", "r", "x", "r", "X", "r", "x", "x"],
    march: ["X", "x", "x", "x", "X", "x", "x", "x"],
    gallop: ["X", "x", "x", "x", "X", "x", "x", "x"],
    wild: ["X", "x", "X", "x", "X", "x", "X", "x"],
    brush: ["x", "r", "x", "r", "x", "r", "x", "r"],
    fanfare: ["X", "r", "x", "r", "X", "x", "X", "r"],
    storm: ["X", "x", "X", "x", "x", "x", "X", "x"]
  };
  /* shorter forms for 3/4 bars and for two chords in one 4/4 bar */
  var P2_SHORT = {
    6: {
      sparse: [0, "r", 2, "r", 1, "r"], alberti: [0, 1, 2, 2, 1, 0],
      offbeat: [0, 1, 2, 0, 1, 2], rolling: [0, 1, 2, 1, 2, 0],
      cascade: [0, 1, 2, 1, 0, 1], clock: [0, 2, 1, 2, 0, 1], waltz: [0, 1, 2, 1, 0, 1]
    },
    4: {
      sparse: [0, "r", 1, "r"], alberti: [0, 2, 1, 2], offbeat: [0, 1, 2, 1],
      rolling: [0, 1, 2, 1], cascade: [0, 1, 2, 1], clock: [0, 2, 0, 2], waltz: [0, 1, 2, 1]
    }
  };
  var NOISE_SHORT = {
    6: {
      soft: ["X", "r", "x", "r", "X", "r"], march: ["X", "x", "x", "X", "x", "x"],
      gallop: ["X", "x", "x", "X", "x", "x"], wild: ["X", "x", "X", "x", "X", "x"],
      brush: ["x", "r", "x", "r", "x", "r"], fanfare: ["X", "r", "x", "X", "x", "r"],
      storm: ["X", "x", "X", "x", "x", "x"]
    }
  };
  function patternFor(name, slots, table, short) {
    var p = table[name] || table.alberti || table.soft;
    if (p.length === slots) return p;
    if (short && short[slots] && short[slots][name]) return short[slots][name];
    var out = [];
    for (var i = 0; i < slots; i++) out.push(p[i % p.length]);
    return out;
  }
  function triPattern(name, slots) {
    if (slots === 4) return TRI_PAT[name] || TRI_PAT.walk;
    if (slots === 3) return [0, 1, 2];
    if (slots === 2) return [0, 2];
    if (slots === 1) return [0];
    var out = [];
    for (var i = 0; i < slots; i++) out.push(i % 3);
    return out;
  }
  function repeatChords(prog, times) {
    var out = [];
    for (var i = 0; i < times; i++) out = out.concat(prog);
    return out;
  }

  var LEN = { 0.125: "32", 0.25: "16", 0.5: "8", 0.75: "8.", 1: "4", 1.5: "4.", 1.75: "4..", 2: "2", 3: "2.", 4: "1", 6: "1." };

  function noteParts(n) {
    var m = /^([a-g])([+-]?)(\d)$/.exec(n);
    if (!m) throw new Error("bad note " + n);
    return { letter: m[1], acc: m[2], oct: +m[3] };
  }
  function semitone(letter) {
    return { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[letter];
  }
  function midi(n) {
    var p = noteParts(n);
    return (p.oct + 1) * 12 + semitone(p.letter) + (p.acc === "+" ? 1 : p.acc === "-" ? -1 : 0);
  }
  function freq(n) { return 440 * Math.pow(2, (midi(n) - 69) / 12); }
  function shift(n, octaves) {
    var p = noteParts(n);
    return p.letter + p.acc + (p.oct + octaves);
  }
  /* triplets: a third of a beat is an MML "12", two thirds a "6" */
  var THIRDS = { 1: "12", 2: "6" };
  function tone(t, def) {
    if (t === def) return "";
    var s = LEN[t];
    if (!s && Math.abs(t * 3 - Math.round(t * 3)) < 1e-9) s = THIRDS[Math.round(t * 3)];
    if (!s) throw new Error("unsupported length " + t);
    return s;
  }
  function beats(text) {
    var f = /^(\d+)\/(\d+)$/.exec(text);
    return f ? +f[1] / +f[2] : +text;
  }
  function event(s) {
    var m = /^([a-gr])([+-]?)(\d)?:([0-9.]+(?:\/\d+)?)([!~^_]?)$/.exec(s);
    if (!m) throw new Error("bad event " + s);
    return {
      n: m[1] === "r" ? "r" : m[1] + m[2] + m[3],
      d: beats(m[4]),
      chart: m[5] === "_" ? -1 : m[5] === "!" ? 0 : 1,
      hold: m[5] === "~",
      lane: m[5] === "^" ? "b" : "a"
    };
  }
  function events(text) { return text.trim().split(/\s+/).map(event); }

  /* melody channel: one octave command only when the octave changes */
  function melodyMML(evs, header) {
    var out = header, oct = null;
    evs.forEach(function (e) {
      if (e.n === "r") { out += " r" + tone(e.d, 0.5); return; }
      var p = noteParts(e.n);
      if (p.oct !== oct) { out += " o" + p.oct; oct = p.oct; }
      out += " " + p.letter + p.acc + tone(e.d, 0.5);
    });
    return out;
  }

  /* a list of [note, beats] pairs to MML, for the backing channels */
  function channelMML(list, header, def) {
    var out = header, oct = null;
    list.forEach(function (it) {
      var n = it[0], d = it[1];
      if (n === "r") { out += " r" + tone(d, def); return; }
      if (n === "x" || n === "X") { out += " " + n + tone(d, def); return; }
      var p = noteParts(n);
      if (p.oct !== oct) { out += " o" + p.oct; oct = p.oct; }
      out += " " + p.letter + p.acc + tone(d, def);
    });
    return out;
  }

  function backing(bars, style, meter, chordsPerBar) {
    meter = meter || 4; chordsPerBar = chordsPerBar || 1;
    var p2 = [], tri = [], noise = [];
    var barsCount = bars.length / chordsPerBar;
    var slotsPerChord = Math.round(meter * 2 / chordsPerBar);
    var triSlots = Math.round(meter / chordsPerBar);
    var p2pat = patternFor(style.p2, slotsPerChord, P2_PAT, P2_SHORT);
    var npat = patternFor(style.noise, meter * 2, NOISE_PAT, NOISE_SHORT);
    for (var bar = 0; bar < barsCount; bar++) {
      for (var k = 0; k < chordsPerBar; k++) {
        var name = bars[bar * chordsPerBar + k];
        var c = CH[name];
        if (!c) throw new Error("unknown chord " + name);
        p2pat.forEach(function (i) { p2.push(i === "r" ? ["r", 0.5] : [c[i], 0.5]); });
        if (style.tri === "bass") {
          tri.push([shift(c[0], -2), meter / chordsPerBar]);
        } else {
          var tp = triPattern(style.tri, triSlots);
          tp.forEach(function (i) { tri.push([shift(c[i], -2), meter / chordsPerBar / triSlots]); });
        }
      }
      npat.forEach(function (t, i) {
        if (t === "r") noise.push(["r", 0.5, 0]);
        else noise.push([t, 0.5, i === 0 || i === 4 ? (style.loud || 5) : 3]);
      });
    }
    return {
      p2: channelMML(p2, "@0 v" + (style.p2vol || 7) + " l8", 0.5),
      tri: channelMML(tri, "v" + (style.trivol || 11) + " l4", 1),
      noise: noiseMML(noise)
    };
  }
  function noiseMML(list) {
    var out = "l8";
    list.forEach(function (it) {
      if (it[0] === "r") out += " r" + tone(it[1], 0.5);
      else out += " v" + it[2] + " " + it[0] + tone(it[1], 0.5);
    });
    return out;
  }

  function inWatch(t, d, watch) {
    return watch.some(function (w) { return t < w[1] && t + d > w[0]; });
  }

  function build(def) {
    /* positions count in 48ths of a beat, so triplets and sixteenths add up exactly */
    var evs = events(def.events), ticks = 0;
    evs.forEach(function (e) { e.t = ticks / 48; ticks += Math.round(e.d * 48); });
    var beat = ticks / 48;
    var meter = def.meter || 4;
    var chordsPerBar = def.chordsPerBar || 1;
    if (Math.abs(beat % meter) > 1e-9) throw new Error(def.id + ": " + beat + " beats is not a whole number of " + meter + "/4 bars");
    if (Math.abs(def.bars.length * meter / chordsPerBar - beat) > 1e-9) {
      throw new Error(def.id + ": " + def.bars.length + " chords for " + beat + " beats at " + chordsPerBar + "/bar");
    }
    var bpm = def.bpm, beatSec = 60 / bpm;
    var watch = def.watch || [];
    function makeChart(all) {
      var out = [];
      evs.forEach(function (e) {
        if (e.n === "r") return;
        if (e.chart < 0 || (!all && !e.chart)) return;
        if (inWatch(e.t, e.d, watch)) return;
        out.push({ t: e.t * beatSec, end: (e.t + e.d) * beatSec, d: e.d, hold: e.hold, lane: e.lane, note: e.n, f: freq(e.n) });
      });
      /* The gaze sits on a musical boundary: the last note before it is a hold that ends
         when the eye opens, and the first note after it is a hold that begins when the
         eye closes. That gives the player a release cue and a re-entry cue without any
         extra sensor. */
      watch.forEach(function (w) {
        var ws = w[0] * beatSec, we = w[1] * beatSec;
        var pre = null, post = null;
        out.forEach(function (n) {
          if (n.lane !== "a") return;
          if (n.end <= ws + 0.001 && n.end >= ws - 0.08) pre = n;
          if (Math.abs(n.t - we) <= 0.02) post = n;
        });
        if (pre) { pre.hold = true; pre.end = ws; }
        if (post) post.hold = true;
      });
      for (var i = 1; i < out.length; i++) {
        if (out[i].t < out[i - 1].end - 0.001) throw new Error(def.id + ": notes overlap at chart " + i);
      }
      return out;
    }
    var chart = makeChart(false);
    /* Encore keeps the notes that the normal chart leaves as decoration (`!`). The music
       is the same; the player has to play more of it. */
    var encore = makeChart(true);
    var back = backing(def.bars, def.style, meter, chordsPerBar);
    var header = "@" + (def.duty == null ? 1 : def.duty) + " v" + (def.sound || 11) + " l8";
    function resumeAt(startBeat) {
      startBeat = Math.max(0, Math.min(beat - meter, Math.floor(startBeat / meter) * meter));
      var rest = evs.filter(function (e) { return e.t >= startBeat; });
      var bars = def.bars.slice(startBeat / meter * chordsPerBar);
      var b2 = backing(bars, def.style, meter, chordsPerBar);
      return { bpm: bpm, p1: melodyMML(rest, header), p2: b2.p2, tri: b2.tri, noise: b2.noise };
    }
    var music = { bpm: bpm, p1: melodyMML(evs, header), p2: back.p2, tri: back.tri, noise: back.noise };
    var mmlLen = music.p1.length + music.p2.length + music.tri.length + music.noise.length;
    if (mmlLen > 8192) throw new Error(def.id + ": MML is " + mmlLen + " characters (limit 8192)");
    return {
      id: def.id, act: def.act || 1, venue: def.venue || "hall",
      name: def.name, short: def.short, credit: def.credit, bpm: bpm,
      difficulty: def.difficulty, seconds: beat * beatSec,
      meter: meter, chordsPerBar: chordsPerBar,
      tag: def.tag || { zh: "", en: "" },
      music: music,
      resumeAt: resumeAt,
      chart: chart, encoreChart: encore, watch: watch.map(function (w) { return [w[0] * beatSec, w[1] * beatSec]; }), totalBeats: beat
    };
  }

  /* ---- 1. Twinkle, 100 bpm, 20 bars: 2 intro + 12 melody + 4 high verse + 2 outro.
     Every quarter note is a press; the phrase ends are short holds. The high verse is the
     same tune an octave up, all of it (before 2.6.0 only its first two notes went up). ---- */
  var twinkle = build({
    id: "twinkle", act: 1, venue: "hall", bpm: 100, difficulty: 1, duty: 1, sound: 11,
    name: { zh: "小星星", en: "Twinkle" }, short: { zh: "小星星", en: "Twinkle" },
    credit: { zh: "法国童谣 1761", en: "French folk 1761" },
    tag: { zh: "第一课", en: "First lesson" },
    watch: [[31.5, 36]],
    chordsPerBar: 2,
    bars: ["C", "C", "G", "G"].concat(
      ["C", "C", "F", "C", "F", "C", "G", "C"],
      ["C", "F", "C", "G", "C", "F", "C", "G"],
      ["C", "C", "F", "C", "F", "C", "G", "C"],
      ["C", "C", "F", "C", "F", "C", "G", "C"],
      ["C", "C", "C", "C"]),
    style: { p2: "sparse", tri: "soft", noise: "soft", p2vol: 6, trivol: 11, loud: 4 },
    events: [
      "r:4 r:4",
      "c4:1 c4:1 g4:1 g4:1 a4:1 a4:1 g4:1.5~ r:0.5",
      "f4:1 f4:1 e4:1 e4:1 d4:1 d4:1 c4:1.5~ r:0.5",
      "g4:1 g4:1 f4:1 f4:1 e4:1 e4:1 d4:1.5~ r:0.5",
      "g4:1 g4:1 f4:1 f4:1 e4:1 e4:1 d4:1.5~ r:0.5",
      "c4:1 c4:1 g4:1 g4:1 a4:1 a4:1 g4:1.5~ r:0.5",
      "f4:1 f4:1 e4:1 e4:1 d4:1 d4:1 c4:1.5~ r:0.5",
      "c5:1 c5:1 g5:1 g5:1 a5:1 a5:1 g5:1.5~ r:0.5",
      "f5:1 f5:1 e5:1 e5:1 d5:1 d5:1 c5:1.5~ r:0.5",
      "c4:1! e4:1! g4:2! c5:4!"
    ].join(" ")
  });

  /* ---- 2. Ode to Joy, 112 bpm, 36 bars: Beethoven's form, ||: A A' :||: B A' :||.
     The B phrase is his (D D E C | D E-F E C | D E-F E D | C D G), and its last E comes a
     beat early, tied over the bar line into A', as in the symphony. The quarter notes are
     the presses; the quick F of each E-F pair joins in the encore. ---- */
  var ODE_A = "e4:1 e4:1 f4:1 g4:1 g4:1 f4:1 e4:1 d4:1 c4:1 c4:1 d4:1 e4:1 e4:1.5 d4:0.5 d4:1.5~ r:0.5";
  var ODE_A2 = "e4:1 e4:1 f4:1 g4:1 g4:1 f4:1 e4:1 d4:1 c4:1 c4:1 d4:1 e4:1 d4:1.5 c4:0.5 c4:1.5~ r:0.5";
  var ODE_B = "d4:1 d4:1 e4:1 c4:1 d4:1 e4:0.5 f4:0.5! e4:1 c4:1 d4:1 e4:0.5 f4:0.5! e4:1 d4:1 " +
    "c4:1 d4:1 g3:1 e4:2 e4:1 f4:1 g4:1 g4:1 f4:1 e4:1 d4:1 c4:1 c4:1 d4:1 e4:1 d4:1.5 c4:0.5 c4:1.5~ r:0.5";
  var ODE_CH_A = ["C", "C", "G", "G", "C", "C", "G", "G"];
  var ODE_CH_A2 = ["C", "C", "G", "G", "C", "C", "G", "C"];
  var ODE_CH_B = ["G", "C", "G", "C", "G", "G", "C", "G"];
  var ode = build({
    id: "ode", act: 1, venue: "hall", bpm: 112, difficulty: 3, duty: 2, sound: 12,
    name: { zh: "欢乐颂", en: "Ode to Joy" }, short: { zh: "欢乐颂", en: "Ode" },
    credit: { zh: "贝多芬 1824", en: "Beethoven 1824" },
    tag: { zh: "长音", en: "Holds" },
    watch: [[55.5, 60], [103.5, 108]],
    chordsPerBar: 2,
    bars: ["C", "C", "G", "G"].concat(ODE_CH_A, ODE_CH_A2, ODE_CH_A, ODE_CH_A2,
      ODE_CH_B, ODE_CH_A2, ODE_CH_B, ODE_CH_A2, ["C", "C", "C", "C"]),
    style: { p2: "alberti", tri: "walk", noise: "march", p2vol: 7, trivol: 11, loud: 5 },
    events: ["r:4 r:4", ODE_A, ODE_A2, ODE_A, ODE_A2, ODE_B, ODE_B, "c4:1! e4:1! g4:2! c5:4!"].join(" ")
  });

  /* ---- 3. Greensleeves, 104 bpm, 3/4, 48 bars: verse, refrain, verse; the first chime notes.
     The tune is the folk song's own long-short lilt (C2 D | E. F E | D2 B | G. A B), one 3/4
     bar to each half of the 6/8 original; before 2.6.0 it was squeezed into 4/4 and lost its
     shape. Presses fall on the beats; the short note of each dotted pair joins in the encore.
     The chimes are the long D of each verse line and the high G that opens each refrain. ---- */
  var GREEN_VERSE = [
    "c5:2 d5:1", "e5:1.5 f5:0.5! e5:1", "d5:2^ b4:1", "g4:1.5 a4:0.5! b4:1",
    "c5:2 a4:1", "a4:1.5 g+4:0.5! a4:1", "b4:2 g+4:1", "e4:2 a4:1",
    "c5:2 d5:1", "e5:1.5 f5:0.5! e5:1", "d5:2^ b4:1", "g4:1.5 a4:0.5! b4:1",
    "c5:1 b4:1 a4:1", "g+4:1.5 f+4:0.5! g+4:1", "a4:3"
  ].join(" ");
  var GREEN_REFRAIN = [
    "g5:3^", "g5:1.5 f+5:0.5! e5:1", "d5:2 b4:1", "g4:1.5 a4:0.5! b4:1",
    "c5:2 a4:1", "a4:1.5 g+4:0.5! a4:1", "b4:2 g+4:1", "e4:3",
    "g5:3^", "g5:1.5 f+5:0.5! e5:1", "d5:2 b4:1", "g4:1.5 a4:0.5! b4:1",
    "c5:1 b4:1 a4:1", "g+4:1.5 f+4:0.5! g+4:1", "a4:2 a4:1"
  ].join(" ");
  var green = build({
    id: "greensleeves", act: 1, venue: "garden", bpm: 104, difficulty: 3, duty: 1, sound: 11,
    meter: 3,
    name: { zh: "绿袖子", en: "Greensleeves" }, short: { zh: "绿袖子", en: "Greensleeves" },
    credit: { zh: "英国民谣 16 世纪", en: "English folk, 16th c." },
    tag: { zh: "新键 B", en: "New key B" },
    watch: [[26, 30], [116, 120]],
    bars: ["Am", "E"].concat(
      ["Am", "C", "G", "Em", "Am", "E", "E", "E", "Am", "C", "G", "Em", "Am", "E", "Am"],
      ["C", "C", "G", "Em", "Am", "E", "E", "E", "C", "C", "G", "Em", "Am", "E", "Am"],
      ["Am", "C", "G", "Em", "Am", "E", "E", "E", "Am", "C", "G", "Em", "Am", "E", "Am"],
      ["Am"]),
    style: { p2: "rolling", tri: "oom", noise: "brush", p2vol: 6, trivol: 11, loud: 4 },
    events: ["r:3 r:2 a4:1", GREEN_VERSE, GREEN_REFRAIN, GREEN_VERSE, "r:3"].join(" ")
  });

  /* ---- 4. Canon, 108 bpm, 36 bars: the act-one finale. Pachelbel's own first-violin
     variations over the eight-chord ground, one variation to each pass: the long notes
     (F# E D C# B A B C#), the second long line (D C# B A G F# G E), the walking quarters
     (D F# A G F# D F# E ...) and the eighths (D C# D d c# A E F# ...). The eighths are
     pressed on the beat and in full in the encore, all but the last, which leaves the
     next chime a clear beat. ---- */
  var CANON_HALF1 = "f+5:2 e5:2 d5:2 c+5:2 b4:2 a4:2 b4:2 c+5:2";
  var CANON_HALF2 = "d5:2 c+5:2 b4:2 a4:2 g4:2 f+4:2 g4:2 e4:2";
  function canonQuarters(o) {
    return ["d", "f+", "a", "g", "f+", "d", "f+", "e", "d", "b", "d", "a", "g", "b", "a", "g"]
      .map(function (n, i) { return n + (i === 9 ? o - 1 : o) + ":1"; }).join(" ");
  }
  var CANON_EIGHTHS = ("d5 c+5 d5 d4 c+4 a3 e4 f+4 d4 d5 c+5 b4 c+5 f+5 a5 b5 " +
    "g5 f+5 e5 g5 f+5 e5 d5 c+5 b4 a4 g4 f+4 e4 g4 f+4 e4").split(" ")
    .map(function (n, i) { return n + ":0.5" + (i === 31 ? "_" : i % 2 ? "!" : ""); }).join(" ");
  var canon = build({
    id: "canon", act: 1, venue: "hall", bpm: 108, difficulty: 3, duty: 2, sound: 12,
    name: { zh: "卡农", en: "Canon" }, short: { zh: "卡农", en: "Canon" },
    credit: { zh: "帕赫贝尔 约 1680", en: "Pachelbel c. 1680" },
    tag: { zh: "第二声部", en: "Second voice" },
    watch: [[56, 60], [88, 92]],
    chordsPerBar: 2,
    bars: ["D", "A", "D", "A"].concat(
      repeatChords(["D", "A", "Bm", "F#m", "G", "D", "G", "A"], 8),
      ["D", "D", "D", "D"]),
    style: { p2: "cascade", tri: "bass", noise: "march", p2vol: 7, trivol: 11, loud: 5 },
    events: [
      "r:4 r:4",
      CANON_HALF1,
      CANON_HALF2,
      canonQuarters(4),
      CANON_EIGHTHS,
      "f+5:2^ e5:2 d5:2^ c+5:2 b4:2^ a4:2 b4:2^ c+5:2",
      canonQuarters(5),
      CANON_EIGHTHS,
      CANON_HALF1,
      "d5:4~ r:4"
    ].join(" ")
  });

  /* ---- 5. Mountain King, 144 bpm, 46 bars: Grieg's march, phrase by phrase.
     The theme (B C# D E F# D F# | E# C# E# E C E | B C# D E F# D F# B | A F# D F# A) in
     eighths, then its answer on F# (F# G# A# B C# A# C# | D A# D C# A# C#), each low and
     then an octave up, as in the score; the last answer climbs to D#. Grieg speeds the
     whole march up; here the presses do: half notes first, then every quarter, then (in
     the encore) the eighths between them. The chime is the long note that ends a phrase. ---- */
  var MTN_A = ["b3 .5 B", "c+4 .5 o", "d4 .5 Q", "e4 .5 o", "f+4 .5 B", "d4 .5 o", "f+4 1 Q",
    "e+4 .5 B", "c+4 .5 o", "e+4 1 Q", "e4 .5 B", "c4 .5 o", "e4 1 Q",
    "b3 .5 B", "c+4 .5 o", "d4 .5 Q", "e4 .5 o", "f+4 .5 B", "d4 .5 o", "f+4 .5 Q", "b4 .5 o",
    "a4 .5 B", "f+4 .5 o", "d4 .5 Q", "f+4 .5 p", "a4 2 E"];
  var MTN_A_END = MTN_A.slice(0, 21).concat(["f+4 .5 B", "d4 .5 o", "f+4 .5 Q", "b4 .5 p", "b3 2 E"]);
  function mtnAnswer(d) {
    var run = ["f+4 .5 B", "g+4 .5 o", "a+4 .5 Q", "b4 .5 o", "c+5 .5 B", "a+4 .5 o", "c+5 1 Q"];
    var turn = [d + "5 .5 B", "a+4 .5 o", d + "5 1 Q"];
    return run.concat(turn, ["c+5 .5 B", "a+4 .5 o", "c+5 1 Q"], run, turn, ["c+5 2 E"]);
  }
  /* pulse "half": the downbeats and the middle of the bar; "quarter": every beat;
     "eighth": every beat, and the eighths in the encore. end: the phrase's last long note. */
  function mountainPhrase(list, octaves, pulse, end) {
    var mark = {
      half: { B: "", Q: "!", o: "_", p: "_" },
      quarter: { B: "", Q: "", o: "_", p: "_" },
      eighth: { B: "", Q: "", o: "!", p: "_" }
    }[pulse];
    return list.map(function (it) {
      var f = it.split(" "), d = +f[1];
      return shift(f[0], octaves) + ":" + d + (f[2] === "E" ? end : mark[f[2]]);
    }).join(" ");
  }
  var mountain = build({
    id: "mountain", act: 2, venue: "throne", bpm: 144, difficulty: 4, duty: 1, sound: 12,
    name: { zh: "山魔王的宫殿", en: "Mountain King" }, short: { zh: "山魔王", en: "Mountain" },
    credit: { zh: "格里格 1875", en: "Grieg 1875" },
    tag: { zh: "加速", en: "Accelerando" },
    watch: [[72, 80], [136, 144]],
    bars: ["Bm", "Bm"].concat(
      repeatChords(["Bm", "Bm", "Bm", "Bm"], 2), repeatChords(["F#", "F#", "F#", "F#"], 2),
      repeatChords(["Bm", "Bm", "Bm", "Bm"], 3), ["F#", "F#", "F#", "F#"],
      repeatChords(["Bm", "Bm", "Bm", "Bm"], 2), ["Bm", "F#", "Bm", "Bm"]),
    style: { p2: "offbeat", tri: "pump", noise: "gallop", p2vol: 7, trivol: 11, loud: 6 },
    events: [
      "r:4 r:4",
      mountainPhrase(MTN_A, 0, "half", "^"),
      mountainPhrase(MTN_A, 1, "quarter", "^"),
      mountainPhrase(mtnAnswer("d"), 0, "quarter", "^"),
      mountainPhrase(mtnAnswer("d"), 1, "quarter", "~"),
      mountainPhrase(MTN_A, 0, "quarter", "^"),
      mountainPhrase(MTN_A_END, 0, "quarter", "^"),
      mountainPhrase(MTN_A, 1, "eighth", "^"),
      mountainPhrase(mtnAnswer("d+"), 1, "eighth", "~"),
      mountainPhrase(MTN_A, 1, "eighth", "^"),
      mountainPhrase(MTN_A_END, 1, "eighth", "^"),
      /* the coda: one more run, then the stamps */
      "b4:0.5 c+5:0.5! d5:0.5 e5:0.5! f+5:0.5 d5:0.5! f+5:0.5 b5:0.5!",
      "a+5:0.5 f+5:0.5_ a+5:0.5 c+6:0.5_ b5:2^",
      "b5:1 r:1 b4:1 r:1",
      "b3:2 r:2"
    ].join(" ")
  });

  /* ---- 6. Turkish March, 132 bpm, 45 bars ----
     Mozart's 2/4 measures, two to a 4/4 bar, note for note from the right hand of K. 331/iii
     (top line of each chord, the lower note of the march's octaves; grace notes left out, the
     trill in m. 23 and m. 87 written out in 32nds from the main note):
     A minor section m. 1-24 an octave down, A-major march m. 25-32, F-sharp-minor run
     m. 33-40 an octave down, march again (m. 57-64), the A minor section m. 65-88 at its own
     pitch, the broken-octave coda m. 89-96 and the closing chords m. 123-128. */
  var turkish = build({
    id: "turkish", act: 2, venue: "throne", bpm: 132, difficulty: 4, duty: 2, sound: 12,
    name: { zh: "土耳其进行曲", en: "Turkish March" }, short: { zh: "土耳其", en: "Turkish" },
    credit: { zh: "莫扎特 1783", en: "Mozart 1783" },
    tag: { zh: "八分音符", en: "Eighths" },
    watch: [[32, 36], [96, 100], [128, 132]],
    chordsPerBar: 2,
    bars: ["Am", "Am", "Am", "Am",
           /* A minor section, low: m. 1-8, 9-16, 17-24 */
           "Am", "Am", "Am", "Am", "Em", "Em", "Em", "Em",
           "C", "G", "C", "G", "Am", "E", "Am", "E",
           "Am", "Am", "Am", "F", "Am", "Dm", "E", "Am",
           /* march m. 25-32, F-sharp minor m. 33-40, march m. 57-64 */
           "A", "A", "D", "E", "A", "A", "E", "A",
           "F#m", "C#", "F#m", "C#", "F#m", "C#m", "G#", "C#m",
           "A", "A", "D", "E", "A", "A", "E", "A",
           /* A minor section at pitch: m. 65-72, 73-80, 81-88 */
           "Am", "Am", "Am", "Am", "Em", "Em", "Em", "Em",
           "C", "G", "C", "G", "Am", "E", "Am", "E",
           "Am", "Am", "Am", "F", "Am", "Dm", "E", "Am",
           /* coda m. 89-96 and the last chords */
           "A", "A", "D", "E", "A", "A", "E", "A",
           "A", "A", "A", "A", "A", "A"],
    style: { p2: "clock", tri: "march", noise: "fanfare", p2vol: 7, trivol: 11, loud: 5 },
    events: [
      "r:4",
      /* the one-beat pickup, at the end of the second intro bar */
      "r:3 b3:0.25 a3:0.25_ g+3:0.25! a3:0.25_",
      /* The judged notes keep one pulse: every beat in the normal chart, with the melody's own
         eighth pickups (E F, A B, A C); every eighth in the encore. A sixteenth is judged only
         when it falls on the beat (the first of a turn) or, in the encore, on the half beat; the
         ones between are heard and never judged (`_`). Chimes sit on the long notes (D, B, the
         march's cadence A), a beat clear of the notes on either side. */
      /* m. 1-8: C (rest) D C B C | E (rest) F E D# E | B A G# A x2 | C A C | B A G A x2 | B A G F# | E, E F */
      "c4:0.5 r:0.5 d4:0.25 c4:0.25_ b3:0.25! c4:0.25_ e4:0.5 r:0.5 f4:0.25 e4:0.25_ d+4:0.25! e4:0.25_",
      "b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_ b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_ c5:1 a4:0.5 c5:0.5",
      "b4:0.5 a4:0.5! g4:0.5 a4:0.5! b4:0.5 a4:0.5! g4:0.5 a4:0.5!",
      "b4:0.5 a4:0.5! g4:0.5 f+4:0.5! e4:1 e4:0.5 f4:0.5",
      /* m. 9-16: G G A G F E | D, E F | G G A G F E | D, C D | E E F E D C | B, C D | E E F E D C | B */
      "g4:0.5 g4:0.5 a4:0.25 g4:0.25_ f4:0.25_ e4:0.25_ d4:1^ e4:0.5 f4:0.5",
      "g4:0.5 g4:0.5 a4:0.25 g4:0.25_ f4:0.25_ e4:0.25_ d4:1^ c4:0.5 d4:0.5",
      "e4:0.5 e4:0.5 f4:0.25 e4:0.25_ d4:0.25! c4:0.25_ b3:1 c4:0.5 d4:0.5",
      "e4:0.5 e4:0.5 f4:0.25 e4:0.25_ d4:0.25_ c4:0.25_ b3:1^ b3:0.25 a3:0.25_ g+3:0.25! a3:0.25_",
      /* m. 17-24: the opening again, then C A B | C B A G# | A E F D | C B(tr) A | A */
      "c4:0.5 r:0.5 d4:0.25 c4:0.25_ b3:0.25! c4:0.25_ e4:0.5 r:0.5 f4:0.25 e4:0.25_ d+4:0.25! e4:0.25_",
      "b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_ b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_ c5:1 a4:0.5 b4:0.5",
      "c5:0.5 b4:0.5! a4:0.5 g+4:0.5! a4:0.5 e4:0.5! f4:0.5 d4:0.5!",
      "c4:1 b3:0.125 c4:0.125_ b3:0.125_ c4:0.125_ b3:0.125_ c4:0.125_ a3:0.125_ b3:0.125_ a3:1 a4:0.5 b4:0.5",
      /* m. 25-32, the A-major march: C# A B | C# B A G# | F# G# A B | G# E A B | ... | F# B G# E | A */
      "c+5:1 a4:0.5 b4:0.5 c+5:0.5 b4:0.5! a4:0.5 g+4:0.5!",
      "f+4:0.5 g+4:0.5! a4:0.5 b4:0.5! g+4:0.5 e4:0.5! a4:0.5 b4:0.5",
      "c+5:1 a4:0.5 b4:0.5 c+5:0.5 b4:0.5! a4:0.5 g+4:0.5!",
      "f+4:0.5 b4:0.5! g+4:0.5 e4:0.5_ a4:1^ c+5:0.25 d5:0.25_ c+5:0.25! b4:0.25_",
      /* m. 33-40, the F-sharp-minor sixteenths, an octave down: each beat is judged, each eighth in the encore */
      "a4:0.25 b4:0.25_ a4:0.25! g+4:0.25_ f+4:0.25 a4:0.25_ g+4:0.25! f+4:0.25_ e+4:0.25 f+4:0.25_ g+4:0.25! e+4:0.25_ c+4:0.25 d+4:0.25_ e+4:0.25! c+4:0.25_",
      "f+4:0.25 e+4:0.25_ f+4:0.25! g+4:0.25_ a4:0.25 g+4:0.25_ a4:0.25! b4:0.25_ c+5:0.25 b+4:0.25_ c+5:0.25! b+4:0.25_ c+5:0.25 d5:0.25_ c+5:0.25! b4:0.25_",
      "a4:0.25 b4:0.25_ a4:0.25! g+4:0.25_ f+4:0.25 a4:0.25_ g+4:0.25! f+4:0.25_ e4:0.25 f+4:0.25_ g+4:0.25! e4:0.25_ c+4:0.25 d+4:0.25_ e4:0.25! c+4:0.25_",
      "d+4:0.25 e4:0.25_ f+4:0.25! d+4:0.25_ b+3:0.25 c+4:0.25_ d+4:0.25! b+3:0.25_ c+4:1 a4:0.5 b4:0.5",
      /* m. 57-64, the march again */
      "c+5:1 a4:0.5 b4:0.5 c+5:0.5 b4:0.5! a4:0.5 g+4:0.5!",
      "f+4:0.5 g+4:0.5! a4:0.5 b4:0.5! g+4:0.5 e4:0.5! a4:0.5 b4:0.5",
      "c+5:1 a4:0.5 b4:0.5 c+5:0.5 b4:0.5! a4:0.5 g+4:0.5!",
      "f+4:0.5 b4:0.5! g+4:0.5 e4:0.5_ a4:1^ b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_",
      /* m. 65-88, the whole A minor section at Mozart's pitch */
      "c5:0.5 r:0.5 d5:0.25 c5:0.25_ b4:0.25! c5:0.25_ e5:0.5 r:0.5 f5:0.25 e5:0.25_ d+5:0.25! e5:0.25_",
      "b5:0.25 a5:0.25_ g+5:0.25! a5:0.25_ b5:0.25 a5:0.25_ g+5:0.25! a5:0.25_ c6:1 a5:0.5 c6:0.5",
      "b5:0.5 a5:0.5! g5:0.5 a5:0.5! b5:0.5 a5:0.5! g5:0.5 a5:0.5!",
      "b5:0.5 a5:0.5! g5:0.5 f+5:0.5! e5:1 e5:0.5 f5:0.5",
      "g5:0.5 g5:0.5 a5:0.25 g5:0.25_ f5:0.25_ e5:0.25_ d5:1^ e5:0.5 f5:0.5",
      "g5:0.5 g5:0.5 a5:0.25 g5:0.25_ f5:0.25_ e5:0.25_ d5:1^ c5:0.5 d5:0.5",
      "e5:0.5 e5:0.5 f5:0.25 e5:0.25_ d5:0.25! c5:0.25_ b4:1 c5:0.5 d5:0.5",
      "e5:0.5 e5:0.5 f5:0.25 e5:0.25_ d5:0.25_ c5:0.25_ b4:1^ b4:0.25 a4:0.25_ g+4:0.25! a4:0.25_",
      "c5:0.5 r:0.5 d5:0.25 c5:0.25_ b4:0.25! c5:0.25_ e5:0.5 r:0.5 f5:0.25 e5:0.25_ d+5:0.25! e5:0.25_",
      "b5:0.25 a5:0.25_ g+5:0.25! a5:0.25_ b5:0.25 a5:0.25_ g+5:0.25! a5:0.25_ c6:1 a5:0.5 b5:0.5",
      "c6:0.5 b5:0.5! a5:0.5 g+5:0.5! a5:0.5 e5:0.5! f5:0.5 d5:0.5!",
      "c5:1 b4:0.125 c5:0.125_ b4:0.125_ c5:0.125_ b4:0.125_ c5:0.125_ a4:0.125_ b4:0.125_ a4:1 a4:0.25 a5:0.25_ b4:0.25! b5:0.25_",
      /* m. 89-96, the march tune in broken octaves; the upper note of each pair is never judged */
      "c+5:0.25 c+6:0.25_ r:0.5 a4:0.25 a5:0.25_ b4:0.25! b5:0.25_ c+5:0.25 c+6:0.25_ b4:0.25! b5:0.25_ a4:0.25 a5:0.25_ g+4:0.25! g+5:0.25_",
      "f+4:0.25 f+5:0.25_ g+4:0.25! g+5:0.25_ a4:0.25 a5:0.25_ b4:0.25! b5:0.25_ g+4:0.25 g+5:0.25_ e4:0.25! e5:0.25_ a4:0.25 a5:0.25_ b4:0.25! b5:0.25_",
      "c+5:0.25 c+6:0.25_ r:0.5 a4:0.25 a5:0.25_ b4:0.25! b5:0.25_ c+5:0.25 c+6:0.25_ b4:0.25! b5:0.25_ a4:0.25 a5:0.25_ g+4:0.25! g+5:0.25_",
      "f+4:0.25 f+5:0.25_ b4:0.25! b5:0.25_ g+4:0.25 g+5:0.25_ e4:0.25! e5:0.25_ a4:2~",
      /* m. 123-128, the closing A-major chords */
      "a4:1.5 c+5:0.5 a4:1.5 e5:0.5",
      "a4:1.5 c+5:0.5 a4:0.5 c+5:0.5 a4:0.5 e5:0.5",
      "a4:1 a4:1 a4:1 r:1"
    ].join(" ")
  });

  /* ---- 7. Swan Lake, 80 bpm, 28 bars: long holds under the king's eye.
     Tchaikovsky's oboe theme from the Act II scene, in B minor: F# (long) B C# D E |
     F#. D F#. D | F#. B D B G D | B ..., twice; the rising answer that climbs to a high C#;
     the theme once more and its fading close. The long notes are holds; the eighths that run
     between them are pressed on the beat, all of them in the encore. ---- */
  var SWAN_A1 = "f+5:2~ b4:0.5 c+5:0.5! d5:0.5 e5:0.5! f+5:1.5 d5:0.5 f+5:1.5 d5:0.5 " +
    "f+5:1.5 b4:0.5! d5:0.5 b4:0.5! g4:0.5 d5:0.5!";
  var SWAN_TURN = "b4:2~ r:0.5 e5:0.5! d5:0.5 c+5:0.5!";
  var SWAN_RISE = "c+5:1 d5:1 e5:1 f+5:0.5 g5:0.5! a5:1.5 g5:0.5 f+5:1 g5:0.5 a5:0.5_";
  var swan = build({
    id: "swan", act: 2, venue: "moon", bpm: 80, difficulty: 3, duty: 1, sound: 11,
    name: { zh: "天鹅湖", en: "Swan Lake" }, short: { zh: "天鹅湖", en: "Swan Lake" },
    credit: { zh: "柴可夫斯基 1876", en: "Tchaikovsky 1876" },
    tag: { zh: "长音与注视", en: "Holds & eyes" },
    watch: [[22, 28], [56, 60], [98, 104]],
    chordsPerBar: 2,
    bars: ["Bm", "Bm", "Bm", "Bm"].concat(
      ["Bm", "Bm", "Bm", "Bm", "Bm", "G", "Bm", "F#"],
      ["Bm", "Bm", "Bm", "Bm", "Bm", "G", "Bm", "Bm"],
      ["A", "A", "F#m", "F#m", "Em", "G", "F#", "Bm"],
      ["A", "A", "F#m", "F#m", "Em", "G", "C", "C", "F#", "F#"],
      ["Bm", "Bm", "Bm", "Bm", "Bm", "G", "Bm", "F#"],
      ["Bm", "G", "Bm", "F#", "Bm", "F#", "Bm", "Bm", "Bm", "Bm"]),
    style: { p2: "waltz", tri: "soft", noise: "brush", p2vol: 5, trivol: 10, loud: 3 },
    events: [
      "r:4 r:4",
      SWAN_A1, SWAN_TURN,
      SWAN_A1, "b4:3~ b4:1",
      /* the answer: up the scale to the high C#, twice, the second time darker */
      SWAN_RISE.replace("c+5:1", "c+5:1^"),
      "b5:1.5^ a5:0.5 g5:1 a5:0.5 b5:0.5!", "c+6:1.5 b5:0.5 f+5:2~",
      SWAN_RISE,
      "b5:1.5^ a5:0.5 g5:1 a5:0.5 b5:0.5!", "c6:1.5 g5:0.5 e5:1 g5:0.5! c6:0.5",
      "c+6:1.5 g+5:0.5 c+6:1.5 f+5:0.5_",
      SWAN_A1.replace("f+5:2~", "f+5:2^"), SWAN_TURN,
      /* the close */
      "f+5:1.5 b4:0.5! d5:0.5 b4:0.5! g4:0.5 d5:0.5!",
      SWAN_TURN, SWAN_TURN,
      "b4:1 r:1 b4:1 b4:1",
      "b4:1 r:1 b4:2"
    ].join(" ")
  });

  /* ---- 8. Hungarian Dance, 160 bpm, 35 bars: Brahms's No. 5, from G minor to A minor.
     His theme (E. A | C. A | G#. A B | A, the sixteenth-note runs F G A F E F G E ...) and the
     quick middle section (E E | F. E | D C# D ...), each 2/4 bar half of a 4/4 bar here.
     The presses keep to the eighths; a sixteenth that falls between them is heard and left
     alone. The chimes are the long notes that end a phrase. ---- */
  function hungA(end8) {
    return [
      "e4:1.5 a4:0.5", "c5:1.5 a4:0.5", "g+4:1.5 a4:0.25 b4:0.25_", "a4:2",
      "f4:1.5 g4:0.25 a4:0.25_", "e4:2", "d4:0.25 c4:0.25_ c4:0.25 b3:0.25_ b3:0.75 e4:0.25_", "a3:2" + end8,
      "e4:1.5 a4:0.25 c5:0.25_", "e5:1.5 c5:0.5", "b4:1.5 c5:0.25 d5:0.25_", "c5:2",
      "f5:0.25 g5:0.25_ a5:0.25 f5:0.25_ e5:0.25 f5:0.25_ g5:0.25 e5:0.25_",
      "d5:0.25 e5:0.25_ f5:0.25 d5:0.25_ c5:0.25 d5:0.25_ e5:0.25 c5:0.25_",
      "d5:0.25 c5:0.25_ c5:0.25 b4:0.25_ b4:0.75 e5:0.25_", "a4:1.5^ r:0.5"
    ].join(" ");
  }
  var HUNG_B = [
    "e5:1 e5:1", "f5:1.5^ e5:0.5",
    "r:0.5 d5:1 c+5:0.25 d5:0.25_", "e5:0.25 d5:0.25_ c+5:0.25 e5:0.25_ d5:0.5 r:0.5",
    "d5:1 d5:1", "e5:1.5^ d5:0.5",
    "r:0.5 c5:1 b4:0.25 c5:0.25_", "d5:0.25 c5:0.25_ b4:0.25 d5:0.25_ c5:0.5 r:0.5",
    "b4:1 b4:1", "d5:0.5 c5:1 b4:1 a4:1 g+4:0.25 a4:0.25_",
    "b4:0.25 a4:0.25_ g+4:0.25 b4:0.25_ a4:0.5 r:0.5",
    "e5:0.5 r:1 r:0.25 e4:0.25_", "f+4:0.5 r:0.5 g+4:0.5 r:0.5",
    "a4:0.5 a4:1 g+4:0.25 a4:0.25_", "b4:0.25 a4:0.25_ g+4:0.25 b4:0.25_ a4:0.5 r:0.5",
    "f5:0.5 r:0.5 e5:0.5 r:0.5", "a5:0.5^ r:1.5"
  ].join(" ");
  var HUNG_CH_A = ["Am", "Am", "Dm", "Am", "Dm", "Am", "E", "Am",
    "Am", "Am", "Dm", "Am", "F", "Dm", "E", "Am"];
  var hungarian = build({
    id: "hungarian", act: 2, venue: "throne", bpm: 160, difficulty: 4, duty: 1, sound: 12,
    name: { zh: "匈牙利舞曲", en: "Hungarian Dance" }, short: { zh: "匈牙利", en: "Hungarian" },
    credit: { zh: "勃拉姆斯 1869", en: "Brahms 1869" },
    tag: { zh: "最快", en: "Fastest" },
    watch: [[20, 24], [86, 92], [120, 124]],
    chordsPerBar: 2,
    bars: ["Am", "E"].concat(HUNG_CH_A, HUNG_CH_A,
      ["A", "A", "Dm", "Dm", "G", "G", "C", "C", "E", "E", "F", "F", "E", "E", "Am", "Am", "Dm", "Am"],
      HUNG_CH_A, ["Am", "Am"]),
    style: { p2: "offbeat", tri: "pump", noise: "storm", p2vol: 7, trivol: 11, loud: 6 },
    events: ["r:4", hungA("~"), hungA("^"), HUNG_B, hungA("~"), "a4:0.5 r:0.5 e4:0.5 r:0.5 a3:0.5 r:1.5"].join(" ")
  });

  /* ---- 9. Für Elise, 126 bpm (eighth notes), 3/8, 46 bars: the night escape.
     Beethoven's bagatelle in its own 3/8: the E-D# figure and its broken chords (A, A2, then
     the C-major episode E. G F E | D. F E D | C. E D C and the high E that calls the theme
     back), A B A B A. Before 2.6.0 it was stretched into 4/4 and its middle was made up.
     The presses fall on the eighths; the sixteenths between them join in the encore. ---- */
  var ELISE_E = "e5:0.5 d+5:0.5! e5:0.5 b4:0.5! d5:0.5 c5:0.5!";
  var ELISE_A = [ELISE_E, "a4:1 r:0.5 c4:0.5! e4:0.5 a4:0.5!", "b4:1 r:0.5 e4:0.5! g+4:0.5 b4:0.5!",
    "c5:1 r:0.5 e4:0.5! e5:0.5 d+5:0.5!", ELISE_E, "a4:1 r:0.5 c4:0.5! e4:0.5 a4:0.5!",
    "b4:1 r:0.5 e4:0.5! c5:0.5 b4:0.5!"].join(" ");
  var ELISE_B = ["e5:1.5 g4:0.5! f5:0.5 e5:0.5!", "d5:1.5 f4:0.5! e5:0.5 d5:0.5!",
    "c5:1.5 e4:0.5! d5:0.5 c5:0.5!", "b4:1 r:0.5 e4:0.5! e5:0.5 r:0.5",
    "r:0.5 e5:0.5_ e6:0.5^ r:1 d+5:0.5!", "e5:1 r:0.5 d+5:0.5! e5:0.5 d+5:0.5!"].join(" ");
  var ELISE_TO_B = "a4:1 r:0.5 b4:0.5! c5:0.5 d5:0.5!";
  var ELISE_CH_A = ["E", "Am", "E", "Am", "E", "Am", "E", "Am"];
  var ELISE_CH_B = ["C", "G", "Am", "E", "E", "E"];
  var elise = build({
    id: "elise", act: 3, venue: "night", bpm: 126, difficulty: 3, duty: 2, sound: 12,
    meter: 3,
    name: { zh: "致爱丽丝", en: "Für Elise" }, short: { zh: "致爱丽丝", en: "Für Elise" },
    credit: { zh: "贝多芬 1810", en: "Beethoven 1810" },
    tag: { zh: "一支真曲", en: "A real tune" },
    watch: [[29, 33], [82, 87], [106, 111]],
    bars: ["Am", "E"].concat(ELISE_CH_A, ELISE_CH_A, ELISE_CH_B, ELISE_CH_A, ELISE_CH_B, ELISE_CH_A),
    style: { p2: "rolling", tri: "soft", noise: "brush", p2vol: 6, trivol: 10, loud: 4 },
    events: [
      "r:3 r:2 e5:0.5 d+5:0.5!",
      ELISE_A, "a4:2 e5:0.5 d+5:0.5!",
      ELISE_A, ELISE_TO_B,
      ELISE_B,
      ELISE_A, ELISE_TO_B,
      ELISE_B,
      ELISE_A, "a4:3"
    ].join(" ")
  });

  /* ---- 10. Serenade, 80 bpm, 3/4, 36 bars: the honest song at dawn.
     Schubert's Ständchen (D 957/4) in its own D minor, bar for bar: the triplet turns
     (A Bb A, as triplets again since 2.6.0), the answering phrases, the turn to D major and
     the last climb. The first note of each turn is pressed; its second joins in the encore. ---- */
  function turn(a, b, c) { return a + ":1/3 " + b + ":1/3! " + c + ":1/3_"; }
  var serenade = build({
    id: "serenade", act: 3, venue: "dawn", bpm: 80, difficulty: 3, duty: 1, sound: 11,
    meter: 3,
    name: { zh: "小夜曲", en: "Serenade" }, short: { zh: "小夜曲", en: "Serenade" },
    credit: { zh: "舒伯特 1828", en: "Schubert 1828" },
    tag: { zh: "终曲", en: "Finale" },
    watch: [[42, 45], [66, 69], [90, 93]],
    bars: ["Dm", "A",
           "Dm", "Gm", "A", "Dm", "Dm", "Gm", "C", "F",
           "A", "Dm", "Bb", "F", "C", "F", "A", "D", "G", "D", "A", "D",
           "A", "A", "A", "A", "F#", "Bm", "G", "D", "A", "D",
           "Dm", "Gm", "A", "D"],
    style: { p2: "rolling", tri: "bass", noise: "brush", p2vol: 5, trivol: 9, loud: 2 },
    events: [
      "r:3 r:3",
      /* Leise flehen meine Lieder */
      turn("a4", "b-4", "a4") + " d5:1.5 a4:0.5",
      turn("g4", "a4", "g4") + " d5:1 g4:0.5 r:0.5",
      "a4:1.5 g4:0.5 " + turn("g4", "f4", "e4"),
      "f4:2 r:1",
      /* durch die Nacht zu dir */
      turn("a4", "b-4", "a4") + " f5:1.5 a4:0.5",
      turn("g4", "a4", "g4") + " e5:1.5 d5:0.5",
      "c5:1.5 b-4:0.5 " + turn("b-4", "a4", "g4"),
      "a4:2 r:1",
      "a4:0.75 c+5:0.25_ f5:1.5 e5:0.5",
      "d5:0.75 a4:0.25_ f4:1.5 d4:0.5",
      turn("b-4", "a4", "b-4") + " d5:1.5 b-4:0.5",
      "a4:3",
      turn("g4", "f+4", "g4") + " b-4:1.5 g4:0.5",
      "f4:3",
      "a4:0.75 c+5:0.25_ f5:1.5 e5:0.5",
      "d5:0.75 a4:0.25_ f+4:1.5 d4:0.5",
      turn("b4", "b-4", "b4") + " d5:1.5 b4:0.5",
      "a4:3",
      turn("e5", "d+5", "e5") + " g5:1.5 c+5:0.5",
      "d5:3",
      /* the turn to D major and the climb */
      "a4:0.75 a4:0.25_ c+5:0.75 c+5:0.25_ e5:0.75 e5:0.25_",
      "d5:1 c+5:1 r:1",
      "a4:1.5 c+5:0.5 e5:0.75 d5:0.25_",
      "c+5:2 r:1",
      "f+5:1.5 e5:0.5 " + turn("e5", "d5", "c+5"),
      "b4:0.75 c+5:0.25_ d5:1 b4:0.5 r:0.5",
      turn("b4", "b-4", "b4") + " d5:1.5 b4:0.5",
      "a4:3",
      turn("e5", "d+5", "e5") + " g5:1.5 c+5:0.5",
      "d5:3",
      "d5:1 r:1 d5:1",
      "b-4:3",
      "a4:3",
      "f+4:3"
    ].join(" ")
  });

  return [twinkle, ode, green, canon, mountain, turkish, swan, hungarian, elise, serenade];
})();

if (typeof module !== "undefined" && module.exports) module.exports = { FAKE_SONGS: FAKE_SONGS };
