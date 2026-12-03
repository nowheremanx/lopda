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

  /* The five chapters of v1, in the order they are taught. */
  var CHAPTERS = [
    { n: 1, zh: "稳拍", en: "Steady beat" },
    { n: 2, zh: "基础扫弦", en: "Basic strums" },
    { n: 3, zh: "空拍和切分", en: "Gaps and syncopation" },
    { n: 4, zh: "闷音", en: "Chucks" },
    { n: 5, zh: "十六分", en: "Sixteenths" }
  ];

  /* A bar of 4/4 is a string of directions: D down, U up, X a muted strum (a chuck: the palm lands as the pick
     crosses), "-" the hand passes without touching the strings. An 8-letter bar is eighths (down on the beat, up on
     the "and"), a 16-letter bar is sixteenths (down/up/down/up on every "1 e & a"). The letter's place says its
     direction, so even slots are down and odd slots are up.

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
      chords: ["Em", "Em", "G", "G"], bpm: 65, pass: 65 }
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

  /* every slot of a run from audio time t0: {t, slot, bar, len, dir, kind, chord}. Slot numbers restart every bar.
     An 8-letter bar steps 30/bpm (eighths); a 16-letter bar steps 15/bpm (sixteenths). */
  function timeline(ls, bpm, t0, bars, seed) {
    var strs = barsFor(ls, bars, seed), len = strs[0].length;
    var gap = len === 16 ? 15 / bpm : 30 / bpm, out = [], b, s;
    for (b = 0; b < bars; b++) {
      var str = strs[b];
      for (s = 0; s < len; s++) {
        var c = str.charAt(s);
        out.push({ t: t0 + (b * len + s) * gap, slot: s, bar: b, len: len, dir: s % 2 ? "u" : "d",
          kind: c === "-" ? "ghost" : c === "X" ? "mute" : "strum", chord: ls.chords[b % ls.chords.length] });
      }
    }
    return out;
  }

  /* Hit windows, seconds. Wide on purpose: a phone's touch and audio add tens of ms of jitter that no calibration
     removes (decided with the owner: about +-60 ms; on time is +-45, early/late counts up to +-90). Never wider than
     45% of the gap between two slots, so one tap can never be near two notes. `len` is the bar's slot count; the
     default 8 keeps every 0.1.x result identical. */
  function windows(bpm, len) {
    var gap = len === 16 ? 15 / bpm : 30 / bpm;
    return { good: Math.min(0.090, gap * 0.45), perfect: Math.min(0.045, gap * 0.25) };
  }

  /* The judge of one run. notes: the timeline's strum and mute slots. tap(t, kind) takes a tap already moved by the
     calibration; it hits the nearest note of the same kind still open within the window, else it is "extra". sweep(now)
     closes notes whose window has passed as "miss". dir(i, d) records the stroke's direction once the finger moved.
     The bar length follows the notes themselves, so a sixteenth run is judged on sixteenth windows. */
  function judge(notes, bpm) {
    var len = notes.length && notes[0].len === 16 ? 16 : 8;
    var w = windows(bpm, len), open = notes.map(function () { return true; }), res = notes.map(function () { return null; });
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
     (slots 0, 2, 4, 6) and the in-between strokes stay even. */
  var ACCENT = [1, 0.84, 0.86, 0.84, 0.94, 0.84, 0.86, 0.84];
  function feel(slot, r, len) {
    var v = len === 16 ? (slot % 4 === 0 ? ACCENT[slot / 2] : 0.84) : ACCENT[slot & 7], dt = 0;
    if (r) { v *= 0.94 + 0.12 * r(); dt = (r() - 0.5) * 0.012; }
    return { vol: v, dt: dt };
  }

  /* the count's text for a slot: eighths "1 & 2 &", sixteenths "1 e & a 2 e & a" */
  function count(slot, len) {
    if (len === 16) return slot % 4 === 0 ? String(slot / 4 + 1) : ["e", "&", "a"][slot % 4 - 1];
    return slot % 2 ? "&" : String(slot / 2 + 1);
  }

  /* Unlocking is a pure function of the save: the first level is always open, a level you already passed stays
     open, and otherwise a level opens when the one just before it in the teaching order has a star. That single
     rule also covers chapter tests and the first level of the next chapter. */
  function unlocked(best, id) {
    var idx = -1, i;
    for (i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) { idx = i; break; }
    if (idx < 0) return false;
    if (idx === 0) return true;
    best = best || {};
    if (best[id] && best[id].stars >= 1) return true;
    var prev = LEVELS[idx - 1];
    return !!(best[prev.id] && best[prev.id].stars >= 1);
  }

  /* The first open level without a star, or null once every level has one. */
  function nextLevel(best) {
    best = best || {};
    for (var i = 0; i < LEVELS.length; i++) {
      var id = LEVELS[i].id;
      if (unlocked(best, id) && !(best[id] && best[id].stars >= 1)) return id;
    }
    return null;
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

  /* ---- listening to a real guitar (0.2.1, a prototype to try on the iPhone) ----
     The player strums a real guitar and PAD.mic reports how loud the room is: a level 0-1 in steps of 1/32 (about
     1.9 dB a step, -60 dB is 0), at most 20 times a second and only when it changed. That is all we get: no samples,
     no time stamps. So the judge here is rough on purpose and leans towards giving credit, because a judge that marks
     a good player down would train a good rhythm bad (owner, 2026-12-03). It does not tell down from up, and a chuck
     slot asks for nothing: a chuck may sound or not, it is never a miss and never an extra.

     A strum is a jump in loudness: the level rises at least MIC.rise above the quietest reading of the last
     MIC.look seconds (a strum over a chord still ringing jumps less than one out of silence, so the window looks back
     past the ringing's own small wobbles), above a floor so the room's noise never counts. After a strum the next one
     can only come after half a slot, so the two or three readings of one attack count once. */
  var MIC = { rise: 2 / 32, floor: 8 / 32, look: 0.16 };
  function listener(slotGap) {
    var hist = [], held = null, last = -Infinity, refractory = Math.max(0.09, slotGap * 0.5);
    /* feed(t, level): t the audio-clock time the reading arrived. Returns t when it is a strum, else null.
       A reading only comes when the level changed, so the last one that left the window still holds until this
       one: out of silence the reading before a strum may be seconds old, and it is the base of the jump. */
    function feed(t, level) {
      while (hist.length && t - hist[0].t > MIC.look) held = hist.shift().v;
      var base = held === null ? level : Math.min(level, held);
      hist.forEach(function (h) { if (h.v < base) base = h.v; });
      hist.push({ t: t, v: level });
      if (level < MIC.floor || level - base < MIC.rise - 1e-9 || t - last < refractory) return null;
      last = t;
      return t;
    }
    return { feed: feed };
  }

  /* Judge a run from the strums heard. notes: the whole timeline (ghost and chuck slots too); onsets: the strum times
     already moved by the microphone's calibration. Each onset goes to the nearest slot within the window: a strum slot
     not yet hit is a hit, a chuck slot takes it quietly, a ghost slot makes it an extra, a slot already hit lets it go
     (an echo of the same attack). The window is wide (+-150 ms, never more than 45% of a slot so slots never share
     one), since 50 ms readings, the level's own averaging and the calibration each add their error.
     Stars: the share of strums heard; past one free extra per four bars each extra counts as two misses (strumming
     every gap is not the pattern): 1 star 75%, 2 stars 88%, 3 stars 95%. */
  function micJudge(notes, onsets) {
    if (!notes.length) return null;
    var len = notes[0].len || 8, gap = notes.length > 1 ? notes[1].t - notes[0].t : 0.4;
    var w = Math.min(0.15, gap * 0.45), hit = notes.map(function () { return null; }), extra = 0;
    onsets.forEach(function (t) {
      var best = -1, bd = Infinity;
      notes.forEach(function (n, i) { var d = Math.abs(t - n.t); if (d <= w && d < bd) { bd = d; best = i; } });
      if (best < 0) return;
      var n = notes[best];
      if (n.kind === "ghost") extra++;
      else if (n.kind === "strum" && !hit[best]) hit[best] = { dt: t - n.t };
    });
    /* In a sixteenth bar the up strokes on "e" and "a" come 1/4 beat after a down, inside the strum still ringing:
       at 20 readings a second the level often has no room to jump between the two. So there they count when heard
       and are never a miss; the strokes on the beat and on "&" are judged as usual. */
    function asked(n) { return n.kind === "strum" && !(len === 16 && n.slot % 2); }
    var strums = 0, hits = 0, sum = 0, slotMiss = [], bars = 0, i;
    for (i = 0; i < len; i++) slotMiss.push(0);
    notes.forEach(function (n, k) {
      bars = Math.max(bars, n.bar + 1);
      if (!asked(n)) return;
      strums++;
      if (hit[k]) { hits++; sum += hit[k].dt; } else slotMiss[n.slot]++;
    });
    var free = Math.floor(bars / 4), score = hits / ((strums + 2 * Math.max(0, extra - free)) || 1);
    var stars = score >= 0.95 ? 3 : score >= 0.88 ? 2 : score >= 0.75 ? 1 : 0;
    var worst = -1, wc = 1;
    slotMiss.forEach(function (m, s) { if (m > wc) { wc = m; worst = s; } });
    return { hits: hits, total: strums, extra: extra, rate: hits / (strums || 1), score: score, stars: stars,
      meanMs: hits ? Math.round(sum / hits * 1000) : 0, worstSlot: worst, hit: hit, window: w };
  }

  return { CHORDS: CHORDS, CHAPTERS: CHAPTERS, LEVELS: LEVELS, LESSONS: LESSONS, OLD_IDS: OLD_IDS,
    MIC: MIC, listener: listener, micJudge: micJudge,
    lesson: lesson, firstBar: firstBar, voicing: voicing, timeline: timeline, barsFor: barsFor,
    windows: windows, judge: judge, calibrate: calibrate, count: count, feel: feel, rand: rand,
    unlocked: unlocked, nextLevel: nextLevel, passed: passed, mapOldSave: mapOldSave };
})();
