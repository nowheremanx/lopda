/* 吉他扫弦课 / Guitar Strum: the levels, the timeline and the judge. No DOM, no PAD, no audio, so
   tests/guitar-strum.test.mjs runs it in Node. Times are seconds on the audio clock.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Rhythm = (function () {
  "use strict";

  /* Open chords a beginner learns first, low E string first, null for a string not played. Only shapes with one to
     three fingers, so the left hand never gets in the way of what the right hand is learning (owner, 2026-12-03).
     Chops that stop the sound with the left hand need closed shapes; those lessons come later and bring their own. */
  var CHORDS = {
    Em: [40, 47, 52, 55, 59, 64],   /* 0 2 2 0 0 0 */
    G:  [43, 47, 50, 55, 59, 67],   /* 3 2 0 0 0 3 */
    C:  [null, 48, 52, 55, 60, 64], /* x 3 2 0 1 0 */
    D:  [null, null, 50, 57, 62, 66], /* x x 0 2 3 2 */
    Am: [null, 45, 52, 57, 60, 64]  /* x 0 2 2 1 0 */
  };
  function voicing(name) { return (CHORDS[name] || CHORDS.Em).filter(function (m) { return m !== null; }); }

  /* The chapters in the order they are taught; 0.3.2 adds the threes (3/4 and 6/8) after the sixteenths. */
  var CHAPTERS = [
    { n: 1, zh: "稳拍", en: "Steady beat" },
    { n: 2, zh: "基础扫弦", en: "Basic strums" },
    { n: 3, zh: "空拍和切分", en: "Gaps and syncopation" },
    { n: 4, zh: "闷音", en: "Chucks" },
    { n: 5, zh: "十六分", en: "Sixteenths" },
    { n: 6, zh: "三拍子", en: "Threes" }
  ];

  /* A bar is a string of directions: D down, U up, X a muted strum (a chuck: the palm lands as the pick crosses),
     "-" the hand passes without touching the strings. A 4/4 bar of 8 letters is eighths (down on the beat, up on
     the "and"), a 16-letter bar is sixteenths (down/up/down/up on every "1 e & a"); there the letter's place says
     its direction, so even slots are down and odd slots are up. A 6-letter bar is one bar of 3/4 (counted 1 & 2 & 3 &)
     or of 6/8 (counted 1 2 3 4 5 6), and there the letter itself rules: D is always down, U always up, which is how
     6/8 gets its D D U.

     A level's chord list cycles one chord per bar, so the left hand changes every two bars at most (the lists below
     repeat each chord twice). `bpm` is where a new player starts, `pass` is the slowest tempo whose stars are kept.

     A test (`test: true`) has no bar of its own: it mixes the bars of its `from` levels, switching every two bars,
     and is always 8 bars long. */
  var LEVELS = [
    /* chapter 1: the hand and the beat, Em only, plenty of room to think */
    { id: "1-1", chapter: 1, zh: "四分", en: "Quarters",
      tipZh: "一拍一下，手腕放松。数着 1 2 3 4，让每一下都落在拍子上。",
      tipEn: "One strum per beat, wrist loose. Count 1 2 3 4 and let each strum land on the beat.",
      bar: "D-D-D-D-", chords: ["Em"], bpm: 60, pass: 80 },
    { id: "1-2", chapter: 1, zh: "八分", en: "Eighths",
      tipZh: "每一拍分成上下两下：拍子上下扫，拍子中间上扫。手一直动，别停。",
      tipEn: "Each beat is down then up: down on the beat, up between. Keep the hand moving.",
      bar: "DUDUDUDU", chords: ["Em"], bpm: 60, pass: 80 },
    { id: "1-3", chapter: 1, zh: "只扫下", en: "Downs first",
      tipZh: "先在拍子上扫，第 3 拍开始加两个上扫。空着的地方手照样往下走。",
      tipEn: "Stay on the beats, then add ups on beat 3. The hand still moves through the gaps.",
      bar: "D-D-DUDU", chords: ["Em"], bpm: 60, pass: 80 },
    { id: "1-4", chapter: 1, zh: "数出来", en: "Count it",
      tipZh: "嘴里数“1 & 2 & 3 & 4 &”，手上跟着数扫。数得稳，扫得就稳。",
      tipEn: "Count “1 & 2 & 3 & 4 &” aloud and strum with your voice. Steady counting, steady hand.",
      bar: "DUDUDUDU", countsOnly: true, chords: ["Em", "Em", "G", "G"], bpm: 60, pass: 80 },

    /* chapter 2: the common folk strums. The first chord changes live here, still every two bars. */
    { id: "2-1", chapter: 2, zh: "下 下上", en: "Down, down-up",
      tipZh: "下 下上 下 下上。第二个下扫之后马上抬手，上扫别省。",
      tipEn: "Down, down-up, down, down-up. Lift right after the down so the up is not skipped.",
      bar: "D-DUD-DU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "2-2", chapter: 2, zh: "民谣扫弦", en: "Folk strum",
      tipZh: "下 下上 空上 下上。第 3 拍的空当手往下走，不碰弦。",
      tipEn: "Down, down-up, gap-up, down-up. On beat 3 the hand passes down without touching.",
      bar: "D-DU-UDU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "2-3", chapter: 2, zh: "下下 下上下上", en: "Two downs",
      tipZh: "换到 G 和弦也别慌：两个下扫开头，后面是下上、下上。",
      tipEn: "G chord too: two downs to start, then down-up, down-up.",
      bar: "D-D-DUDU", chords: ["G", "G", "Em", "Em"], bpm: 70, pass: 90 },
    { id: "2-4", chapter: 2, zh: "下 三个下上", en: "Down and three",
      tipZh: "一个下扫接三个下上，像走路一样均匀，别越扫越快。",
      tipEn: "One down then three down-ups, as even as footsteps; don't speed up.",
      bar: "D-DUDUDU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "2-T", chapter: 2, test: true, from: ["2-1", "2-2", "2-3", "2-4"],
      zh: "第二章测验", en: "Chapter test",
      tipZh: "把这一章的四种扫法连起来，每两小节换一种。先在慢速看清再弹。",
      tipEn: "The chapter's four strums in turn, changing every two bars. Read it slowly first.",
      chords: ["Em", "Em", "G", "G"], bpm: 80, pass: 80 },

    /* chapter 3: the hand must keep moving when the strings are silent */
    { id: "3-1", chapter: 3, zh: "空两拍", en: "Two gaps",
      tipZh: "前两拍只扫一下，空出来的地方手继续上下摆，只是不碰弦。",
      tipEn: "One strum in the first two beats; the hand keeps swinging through the gaps.",
      bar: "D--U-UDU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "3-2", chapter: 3, zh: "反拍上", en: "Off-beat ups",
      tipZh: "拍子中间的上扫是主角。空拍时手照常摆，上扫要扫到弦。",
      tipEn: "The off-beat ups lead here. Keep swinging on the gaps, and let the ups touch the strings.",
      bar: "DU-UDU-U", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "3-3", chapter: 3, zh: "跨小节", en: "Across the bar",
      tipZh: "第 4 拍后的上扫一直带到下小节：手在第 1 拍上方经过，不碰弦，到第 2 拍再下扫。",
      tipEn: "The up after beat 4 carries into the next bar: the hand passes over beat 1 without touching, then strums down on beat 2.",
      bar: "--DU-UDU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 85 },

    /* chapter 4: the palm chuck, still on open chords */
    { id: "4-1", chapter: 4, zh: "闷音", en: "Chuck",
      tipZh: "第 2、4 拍用手掌外侧压在弦上扫一下，发出“嚓”，左手不用动。",
      tipEn: "On beats 2 and 4 the side of the palm lands on the strings for a “chk”; the left hand stays put.",
      bar: "D-X-D-X-", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "4-2", chapter: 4, zh: "民谣闷音", en: "Folk chuck",
      tipZh: "闷音也能带上扫：下 嚓上 空上 嚓上。轻一点，别砸琴。",
      tipEn: "Chucks can take an up too: down, chuck-up, gap-up, chuck-up. Keep it light.",
      bar: "D-XU-UXU", chords: ["Em", "Em", "G", "G"], bpm: 70, pass: 90 },
    { id: "4-3", chapter: 4, zh: "闷音在三", en: "Chuck on three",
      tipZh: "第 3 拍是闷音上扫，接着马上回到下上。闷音要短。",
      tipEn: "Beat 3 is a muted up, then straight back to down-up. Keep the chuck short.",
      bar: "D-DUXUDU", chords: ["G", "G", "Em", "Em"], bpm: 75, pass: 95 },

    /* chapter 5: sixteenths, half the slot length of eighths at the same BPM */
    { id: "5-1", chapter: 5, zh: "十六分", en: "Sixteenths",
      tipZh: "现在手快一倍：每一拍四下，下 上 下 上，嘴里数 1 e & a。",
      tipEn: "The hand moves twice as fast: four per beat, down-up-down-up, counting 1 e & a.",
      bar: "DUDUDUDUDUDUDUDU", chords: ["Em"], bpm: 50, pass: 70 },
    { id: "5-2", chapter: 5, zh: "下 空 下上", en: "Down, gap, down-up",
      tipZh: "十六分里留一个空：下 空 下上，每一拍都一样，手不能停。",
      tipEn: "One gap in the sixteenths: down, gap, down-up, the same every beat. The hand never stops.",
      bar: "D-DUD-DUD-DUD-DU", chords: ["Em", "Em", "G", "G"], bpm: 55, pass: 75 },
    { id: "5-3", chapter: 5, zh: "第二拍切分", en: "Syncopated two",
      tipZh: "第 2 拍切分：空 空 下上，后半拍才扫。数清楚再加速。",
      tipEn: "Beat 2 is syncopated: gap, gap, down-up, landing late in the beat. Count it before going faster.",
      bar: "D----UDUD----UDU", chords: ["Em", "Em", "G", "G"], bpm: 55, pass: 75 },
    { id: "5-T", chapter: 5, test: true, from: ["5-1", "5-2", "5-3"],
      zh: "第五章测验", en: "Chapter test",
      tipZh: "三种十六分扫法每两小节换一种。慢一点，先把每拍四下的手感弹稳。",
      tipEn: "Three sixteenth patterns, changing every two bars. Slow down until four per beat feels even.",
      chords: ["Em", "Em", "G", "G"], bpm: 65, pass: 65 },

    /* chapter 6: three beats to the bar. 3/4 is six eighths over three beats, 6/8 is six eighths over two dotted
       quarters: same six slots, a different pulse (0.3.2). */
    { id: "6-1", chapter: 6, meter: "3/4", zh: "三拍下扫", en: "Three downs",
      tipZh: "三拍子一小节三下，嘴里数 1 2 3，第 1 拍重一点。空着的地方手轻轻抬起，别碰弦。",
      tipEn: "Three beats to the bar: count 1 2 3 with the weight on 1. Lift the hand through the gaps without touching.",
      bar: "D-D-D-", chords: ["G", "G", "Em", "Em"], bpm: 80, pass: 110 },
    { id: "6-2", chapter: 6, meter: "3/4", zh: "华尔兹", en: "Waltz",
      tipZh: "华尔兹：第 1 拍下扫，第 2、3 拍各一个下上。数 1 2 3，第 1 拍最重。",
      tipEn: "The waltz: down on 1, then a down-up on 2 and on 3. Count 1 2 3 with the weight on 1.",
      bar: "D-DUDU", chords: ["G", "G", "Em", "Em"], bpm: 80, pass: 110 },
    { id: "6-3", chapter: 6, meter: "6/8", zh: "六八拍", en: "Six-eight",
      tipZh: "六个八分分成两组，手是 下下上 下下上。这里的速度数的是两个大拍，不是六个八分。",
      tipEn: "Six eighths in two groups of three: down-down-up twice. The tempo counts the two big beats, not the six.",
      bar: "DDUDDU", chords: ["Em", "Em", "G", "G"], bpm: 50, pass: 70 },
    { id: "6-4", chapter: 6, meter: "6/8", zh: "六八抒情", en: "Six-eight ballad",
      tipZh: "每组三个八分里，第二个是空拍，手照样划过去：下 空 上，下 空 上。",
      tipEn: "The second eighth of each group is a gap; the hand still passes through it: down, gap, up, down, gap, up.",
      bar: "D-UD-U", chords: ["Em", "Em", "G", "G"], bpm: 50, pass: 70 }
  ];
  /* The prototype called this list LESSONS; other code and old tests may still ask for it. */
  var LESSONS = LEVELS;

  /* The three prototype ids, so a save (and a reader) from 0.1.x still finds its level. */
  var OLD_IDS = { eighths: "1-2", folk: "2-2", chuck: "4-2" };

  function lesson(id) {
    var key = OLD_IDS[id] || id;
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === key) return LEVELS[i];
    return null;
  }

  /* Meters (0.3.2). A level may name one; 4/4 is the default and keeps the old rule that a 16-letter bar steps at
     15/bpm and an 8-letter bar at 30/bpm. 3/4 is six eighths over three beats (30/bpm a slot), 6/8 is six eighths
     over two dotted quarters, so the BPM counts the big beat and a slot is 60/bpm/3 = 20/bpm. Every helper takes a
     level or a timeline note, whichever the caller has. */
  function meterOf(x) { var m = x && x.meter; return m === "3/4" || m === "6/8" ? m : "4/4"; }
  /* the bar's slot count: a note carries its own, a level its first bar */
  function slotsOf(x) {
    if (x && x.len) return x.len;
    var bar = x ? (x.bar || firstBar(x)) : null;
    return bar ? bar.length : 8;
  }
  function beatSlots(x) {
    var m = meterOf(x);
    return m === "3/4" ? 2 : m === "6/8" ? 3 : slotsOf(x) === 16 ? 4 : 2;
  }
  function beatsPerBar(x) {
    var m = meterOf(x);
    return m === "3/4" ? 3 : m === "6/8" ? 2 : 4;
  }
  /* seconds per slot, the one place that knows how a bar is spaced */
  function slotGap(x, bpm) {
    var m = meterOf(x);
    return m === "6/8" ? 20 / bpm : m === "3/4" ? 30 / bpm : slotsOf(x) === 16 ? 15 / bpm : 30 / bpm;
  }
  /* a letter's stroke: D down, U up; a gap or a chuck follows the slot's place */
  function dirAt(c, s) { return c === "D" ? "d" : c === "U" ? "u" : s % 2 ? "u" : "d"; }

  /* The bar a level teaches on a practice grid: its own bar, or for a test the first pattern of a run (seed 1, the
     same seed timeline uses by default, so the grid and the demo agree). */
  function firstBar(ls) { return ls.bar || barsFor(ls, 2, 1)[0]; }

  function rand(seed) {
    var x = seed >>> 0 || 1;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }

  /* The n bars of a run. A plain level repeats its bar. A test shuffles its `from` patterns once (seed) and holds
     each for two bars; a permutation can never repeat a pattern back to back, and the extra block of a three-pattern
     test over 8 bars reuses the first one after the other two, not straight after itself. */
  function barsFor(ls, n, seed) {
    n = n || (ls.test ? 8 : 4);
    var out = [], i;
    if (!ls.test) {
      for (i = 0; i < n; i++) out.push(ls.bar);
      return out;
    }
    var order = ls.from.map(function (id) { return lesson(id).bar; });
    var r = rand(seed === undefined ? 1 : seed);
    for (i = order.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = order[i];
      order[i] = order[j]; order[j] = t;
    }
    for (i = 0; i < n; i++) {
      var bar = order[Math.floor(i / 2) % order.length];
      /* two ids could in theory share a bar; never let a new block start on the bar that just played */
      if (i > 0 && i % 2 === 0 && bar === out[i - 1]) {
        for (var k = 0; k < order.length; k++) if (order[k] !== out[i - 1]) { bar = order[k]; break; }
      }
      out.push(bar);
    }
    return out;
  }

  /* every slot of a run from audio time t0: {t, slot, bar, len, gap, meter, dir, kind, chord}. Slot numbers restart
     every bar. The gap comes from the meter (see slotGap), so a 6/8 bar's slots are 20/bpm apart and its letters
     decide the stroke. */
  function timeline(ls, bpm, t0, bars, seed) {
    var strs = barsFor(ls, bars, seed), len = strs[0].length;
    var meter = meterOf(ls), gap = slotGap(ls, bpm), out = [], b, s;
    for (b = 0; b < bars; b++) {
      var str = strs[b];
      for (s = 0; s < len; s++) {
        var c = str.charAt(s);
        out.push({ t: t0 + (b * len + s) * gap, slot: s, bar: b, len: len, gap: gap, meter: meter,
          dir: dirAt(c, s), kind: c === "-" ? "ghost" : c === "X" ? "mute" : "strum",
          chord: ls.chords[b % ls.chords.length] });
      }
    }
    return out;
  }

  /* Hit windows, seconds, from the gap between two slots. Wide on purpose: a phone's touch and audio add tens of ms of
     jitter that no calibration removes (decided with the owner: about +-60 ms; on time is +-45, early/late counts up to
     +-90). Never wider than 45% of the gap, so one tap can never be near two notes. `len` and `meter` are the bar's,
     default 8 slots of 4/4, which keeps every 0.1.x result identical. */
  function windowsOfGap(gap) {
    return { good: Math.min(0.090, gap * 0.45), perfect: Math.min(0.045, gap * 0.25) };
  }
  function windows(bpm, len, meter) {
    return windowsOfGap(slotGap({ len: len === 16 ? 16 : 8, meter: meter }, bpm));
  }

  /* The judge of one run. notes: the timeline's strum and mute slots. tap(t, kind) takes a tap already moved by the
     calibration; it hits the nearest note of the same kind still open within the window, else it is "extra". sweep(now)
     closes notes whose window has passed as "miss". dir(i, d) records the stroke's direction once the finger moved.
     The windows follow the notes' own gap, so a 6/8 run is judged on 6/8 windows; the bar length fallback keeps a run
     built by hand (no gap field) judged as before. */
  function judge(notes, bpm) {
    var len = notes.length && notes[0].len === 16 ? 16 : 8;
    var w = notes.length && notes[0].gap !== undefined ? windowsOfGap(notes[0].gap) : windows(bpm, len);
    var open = notes.map(function () { return true; }), res = notes.map(function () { return null; });
    var extra = 0, wrongDir = 0;
    function tap(t, kind) {
      var best = -1, bestD = Infinity;
      for (var i = 0; i < notes.length; i++) {
        if (!open[i] || notes[i].kind !== kind) continue;
        var d = t - notes[i].t;
        if (Math.abs(d) <= w.good && Math.abs(d) < Math.abs(bestD)) { best = i; bestD = d; }
      }
      if (best < 0) { extra++; return { grade: "extra" }; }
      open[best] = false;
      var grade = Math.abs(bestD) <= w.perfect ? "perfect" : bestD < 0 ? "early" : "late";
      res[best] = { grade: grade, dt: bestD };
      return { grade: grade, dt: bestD, i: best };
    }
    function sweep(now) {
      var missed = [];
      for (var i = 0; i < notes.length; i++) {
        if (open[i] && now > notes[i].t + w.good) { open[i] = false; res[i] = { grade: "miss" }; missed.push(i); }
      }
      return missed;
    }
    function dir(i, d) {
      if (i === undefined || i < 0 || !res[i]) return;
      res[i].dir = d;
      if (d !== notes[i].dir) wrongDir++;
    }
    function summary() {
      var c = { perfect: 0, early: 0, late: 0, miss: 0 }, sum = 0, n = 0, slotMiss = [], i;
      for (i = 0; i < 16; i++) slotMiss.push(0);
      res.forEach(function (r, k) {
        var g = r ? r.grade : "miss";
        c[g]++;
        if (r && r.dt !== undefined) { sum += r.dt; n++; }
        if (g !== "perfect") slotMiss[notes[k].slot]++;
      });
      var hits = c.perfect + c.early + c.late, total = notes.length || 1, rate = hits / total;
      var stars = 0;
      if (rate >= 0.8 && extra <= 2) stars = 1;
      if (stars && rate >= 0.9 && c.perfect / total >= 0.6) stars = 2;
      if (stars === 2 && rate >= 0.95 && extra === 0 && wrongDir === 0 && c.perfect / total >= 0.75) stars = 3;
      var worst = -1, wc = 1;
      slotMiss.forEach(function (m, s) { if (m > wc) { wc = m; worst = s; } });
      return { counts: c, extra: extra, wrongDir: wrongDir, total: notes.length, rate: rate, stars: stars,
        meanMs: n ? Math.round(sum / n * 1000) : 0, worstSlot: worst };
    }
    return { tap: tap, sweep: sweep, dir: dir, summary: summary, windows: w };
  }

  /* Calibration: taps against clicks. Each tap is paired with the nearest click; the first two are warm-up. The
     offset is the median of the rest, so one stray tap does not move it. null when fewer than four taps count. */
  function calibrate(clicks, taps) {
    var d = [];
    taps.slice(2).forEach(function (t) {
      var best = Infinity;
      clicks.forEach(function (c) { if (Math.abs(t - c) < Math.abs(best)) best = t - c; });
      if (Math.abs(best) < 0.4) d.push(best);
    });
    if (d.length < 4) return null;
    d.sort(function (a, b) { return a - b; });
    var m = d.length >> 1, med = d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2;
    var spread = d[d.length - 1] - d[0];
    return { offset: med, spread: spread };
  }

  /* How hard a stroke lands, as a player's hand does it: beat 1 strongest, beat 3 next, the other downs a little
     lighter (the up strokes are already lighter in the guitar itself). With a random source r (0-1), a demo stroke
     also drifts by up to +-6% in loudness and +-6 ms in time, so the demo does not sound like a machine; a stroke
     the player makes gets no drift, since the player's own hand already gives it. -> {vol, dt}

     In a sixteenth bar the four beats are slots 0, 4, 8 and 12; they take the accents of an eighth bar's beats
     (slots 0, 2, 4, 6) and the in-between strokes stay even. 3/4 leans on 1 and, less, on 2 and 3; 6/8 leans on 1 and
     a little on the second group's first eighth. */
  var ACCENT = [1, 0.84, 0.86, 0.84, 0.94, 0.84, 0.86, 0.84];
  function feel(slot, r, len, meter) {
    var v;
    if (meter === "3/4") v = slot === 0 ? 1 : slot % 2 ? 0.84 : 0.86;
    else if (meter === "6/8") v = slot === 0 ? 1 : slot === 3 ? 0.94 : 0.84;
    else v = len === 16 ? (slot % 4 === 0 ? ACCENT[slot / 2] : 0.84) : ACCENT[slot & 7];
    var dt = 0;
    if (r) { v *= 0.94 + 0.12 * r(); dt = (r() - 0.5) * 0.012; }
    return { vol: v, dt: dt };
  }

  /* the count's text for a slot: 3/4 "1 & 2 & 3 &", 6/8 "1 2 3 4 5 6", 4/4 eighths "1 & 2 &" and sixteenths
     "1 e & a 2 e & a" */
  function count(slot, len, meter) {
    if (meter === "6/8") return String(slot + 1);
    if (len === 16) return slot % 4 === 0 ? String(slot / 4 + 1) : ["e", "&", "a"][slot % 4 - 1];
    return slot % 2 ? "&" : String(slot / 2 + 1);
  }

  /* Does this run's result count? The player must be at the level's pass tempo and have earned a star; below it the
     run is scored and shown, but nothing is saved (so a fast, sloppy run cannot skip a level's work). */
  function passed(level, bpm, stars) {
    return !!level && stars >= 1 && bpm >= level.pass;
  }

  /* Move a 0.1.x best object to the new ids. New keys win when they already exist (keep the higher stars); every
     other key is passed through. Returns a new object, never mutates the save. */
  function mapOldSave(best) {
    var out = {};
    Object.keys(best || {}).forEach(function (k) {
      var nk = OLD_IDS[k] || k, v = best[k];
      if (!out[nk] || (v && v.stars > out[nk].stars)) out[nk] = v;
    });
    return out;
  }

  return { CHORDS: CHORDS, CHAPTERS: CHAPTERS, LEVELS: LEVELS, LESSONS: LESSONS, OLD_IDS: OLD_IDS,
    lesson: lesson, firstBar: firstBar, voicing: voicing, timeline: timeline, barsFor: barsFor,
    windows: windows, judge: judge, calibrate: calibrate, count: count, feel: feel, rand: rand,
    meterOf: meterOf, slotsOf: slotsOf, beatSlots: beatSlots, beatsPerBar: beatsPerBar, slotGap: slotGap,
    dirAt: dirAt, passed: passed, mapOldSave: mapOldSave };
})();
