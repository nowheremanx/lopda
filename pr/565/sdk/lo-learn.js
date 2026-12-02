/* lo-learn.js 0.5.1: the shared learning kit for Lo-PDA apps. MIT License. See sdk/LO-LEARN.md.
 *
 * Five parts, one file, no DOM outside a canvas and no PAD but LoLearn.leave: the app keeps its own buttons and passes in
 * plain models.
 *
 *   LoLearn.srs       Leitner boxes for any string ids, the daily due list and the streak days
 *   LoLearn.progress  the lessons done, today's goal and the 14-day log
 *   LoLearn.ex        the exercises: a type registry, a seeded rng, make / check / scored
 *   LoLearn.ui        one canvas in the four tones, the lopix12 letters, text wrapping and the parts of a screen
 *   LoLearn.views     the screens: intro, pick, match, build, done, path, and the new scene, reply and fill
 *
 * 0.2.0, the lesson screens' fixes from the kana course (docs/decisions.md section 86): a line drawn at scale 2
 * or more (or at scale 1 when the call asks for {fine: true}) is typed in the phone's own font at the device's
 * resolution and cut to one tone, over the LCD picture in present(); the bitmaps stay for measuring. cover() hides
 * only the part of such a line under something drawn later (the answer bar, the path's bands), and only the dimmed
 * dialog stamps the letters back to dots (flatten), since the dim must show through them. The keys at the foot of a
 * screen stand off the bottom edge (bottomGap), where a thumb going for the phone's HOME would land; views with a
 * continue key also return a full-screen "anywhere" target, listed last, that hit() takes only when no other part
 * is under the point; pick offers a "noaudio" way out of a listening question; and LoLearn.ui.guard(ms) keeps a
 * tap from counting just after a screen changed.
 *
 * 0.4.0 (runtime 1.9.0, SPEC.md 6.10): LoLearn.leave(back, guard) makes the runtime's ◂ the app's back key and has
 * HOME held while a lesson is half done; m.noQuit then drops the lesson screens' own quit cross. Nothing changes for an
 * app that does not call it.
 *
 * 0.5.0 (a pure addition) adds a reading line for a course whose target is written in the phone's font: fineMeasure,
 * fineText and fineWrap, READ {hanzi: 13, py: 10}, and the optional view fields line.py, choices[i].py / options[i].py,
 * ex.py, ex.hook and the two-line tiles ex.tilesPy / m.tilesPy. A field absent is 0.4.0's exact path. See LO-LEARN.md.
 * 0.5.0 also gives a lesson one picture band and one speech box: views.sceneNeed / sceneBox / scenePlan work the
 * numbers out once per lesson and screen size, and scene and reply take m.layout {band, boxH, keysY, keyH}. match
 * with m.boardFit uses the body's height (rows up to 56, the answer bar's room only while it shows) and says when
 * more is below. A view without those model fields draws what it drew before.
 *
 * 0.3.0 is a pure addition, so an app on 0.2.1 draws exactly the same screens (same pixels, same targets). Two
 * options come from the kana course:
 *
 *   opts.big        a second bitmap font for some characters, {cell: 16, glyphs: {ch: "width:base64"}} in the font
 *                   block's own format (a 16-dot kana set today, a Hangul one later). A letter it has is used wherever
 *                   it appears: the line is lineH(str) dots tall (the cell, 16, instead of lopix12's 13), it is typed
 *                   in the phone's font even at scale 1, and its lopix12 letters drop 2 dots so the baselines meet.
 *                   A key whose one-line text holds one of its letters takes kana's quarter-step scale (up to 2,
 *                   0.25 down while it does not fit): a typed 16-dot kana is drawn at 1.25 on a 28-row key.
 *   m.ex.look       the parts of kana's screens an app keeps, one object on the exercise it makes:
 *                     keyScale2At  a one-line key's text goes to scale 2 from this row height (default 36; kana 28):
 *                                  pick's grid and match's board (a label with a big letter uses the steps above)
 *                     buildTiles   true draws kana's build screen: every tile the same width and height from the
 *                                  line's own height, at scale 2 when the screen is wide or tall enough
 *                     buildAsk     true draws the line that asks for the sentence above build's card on a screen
 *                                  220 dots tall or more (T.askBuild, or T.askSeq for a sequence)
 *                     buildLang    true picks build's prompt by the UI's language (T.lang === "en" ? ex.en : ex.zh)
 *                                  and puts ex.romaji under it, as kana does
 *                   A field absent is that screen's 0.2.1 layout, untouched.
 *
 * The letters come from the shared font block: lo-learn needs lo-title's data-lo-title block for its font block.
 * tools/bundle-app.mjs still writes that font block after the later of the lo-game and lo-title blocks; an app
 * keeps an empty data-lo-learn block and that title block, runs the bundler, and LoLearn.ui.create() reads
 * LoTitle.fontData() when the app passes no font of its own.
 *
 *   var ui = LoLearn.ui.create(canvas, {});                  // the canvas is sized by the app's CSS
 *   ui.fit();                                                // true when the LCD grid changed
 *   var targets = LoLearn.views.pick(ui, model, T);          // draws the whole screen, returns [{id, r}]
 *   ui.present();
 *   PAD.on("press", function (b) { ... LoLearn.ui.nav(targets, cur, b) ... });
 *
 * Every screen reads a plain model (m) and a table of words (T) and returns the targets it drew, so a tap
 * (LoLearn.ui.hit) and a key (LoLearn.ui.nav) reach the same parts. Nothing here knows a language, a course or a
 * kind of exercise: an app registers its own exercise types and gives the words.
 *
 * ES5 on purpose: the file is pasted into an app's script tag with no module loader, like lo-game and lo-title.
 */
var LoLearn = (function () {
  "use strict";
  var VERSION = "0.5.1";
  var DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  /* a day is YYYY-MM-DD of a day that exists: a damaged save's "2026-13-01" or "2026-02-31" is junk */
  function isDay(s) {
    if (typeof s !== "string" || !DAY_RE.test(s)) return false;
    var y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10));
    var t = new Date(y, m - 1, d);
    return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
  }
  function isInt(n) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n; }
  function isCount(n) { return isInt(n) && n >= 0; }
  function isId(s) { return typeof s === "string" && s.length > 0; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /* ---------- srs: the boxes, the day they come back, the streak ----------
     A key sits in a Leitner box: 0 is new, boxes 1-5 come back after 1, 2, 4, 8 or 16 days.
     The document is {boxes: {id: [box, "YYYY-MM-DD"]}, days: {last, streak}}; the caller passes today, so the
     app and the tests run this same copy. */

  var CAP = 8;                   /* new keys a day, at most */
  var WAIT = [1, 2, 4, 8, 16];

  /* the phone's own calendar day, never the UTC one: at 07:00 in Tokyo the review is due today */
  function dayKey(dateObj) {
    if (!dateObj || typeof dateObj.getFullYear !== "function") return "";
    var y = dateObj.getFullYear(), m = dateObj.getMonth() + 1, d = dateObj.getDate();
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return "";
    return y + "-" + pad2(m) + "-" + pad2(d);
  }

  /* local Y/M/D arithmetic: adding 86,400,000 ms lands on the wrong day when the clocks change */
  function addDays(day, n) {
    if (!isDay(day)) return "";
    var y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
    return dayKey(new Date(y, m - 1, d + (isInt(n) ? n : 0)));
  }

  /* a box entry is [box 0-5, due day]; anything else is junk from a damaged save and the key becomes new again */
  function readBoxes(src, into) {
    for (var k in src) {
      if (!has(src, k) || !isId(k)) continue;
      var v = src[k];
      if (!Array.isArray(v) || v.length < 2) continue;
      if (typeof v[0] !== "number" || !isFinite(v[0]) || !isDay(v[1])) continue;
      var box = Math.floor(v[0]);
      into[k] = [box < 0 ? 0 : box > 5 ? 5 : box, v[1]];
    }
    return into;
  }

  function readDays(src) {
    if (!isObj(src)) return { last: "", streak: 0 };
    var last = isDay(src.last) ? src.last : "";
    /* a streak without a day it stands on cannot be continued, so it resets */
    return { last: last, streak: last && isCount(src.streak) ? src.streak : 0 };
  }

  /* the current shape from any save: {boxes, days}; a bare boxes map (an older save) is read as boxes */
  function readSrs(src) {
    var out = { boxes: {}, days: { last: "", streak: 0 } };
    if (!isObj(src)) return out;
    var boxes = isObj(src.boxes) ? src.boxes : (has(src, "boxes") || has(src, "days") ? null : src);
    if (boxes) readBoxes(boxes, out.boxes);
    out.days = readDays(src.days);
    return out;
  }

  /* what the day's review asks: every started key whose day has come, oldest first; a tie goes to an id the
     course still lists (in course order), then by id, so a key the course dropped is still reviewed; then the
     never-answered ids in course order, at most cap new ones a day counting the ones answered today */
  function dueList(boxes, today, ids, newUsedToday, cap) {
    var src = isObj(boxes) ? boxes : {}, t = isDay(today) ? today : "";
    var list = Array.isArray(ids) ? ids.filter(isId) : [];
    var limit = isCount(cap) ? cap : CAP, order = {}, seen = {}, started = [], fresh = [], i, id, e, k;
    for (i = 0; i < list.length; i++) if (!has(order, list[i])) order[list[i]] = i;
    /* every started key, listed or not: a phrase the course dropped keeps coming back until it is learned */
    for (k in src) {
      if (!has(src, k) || !isId(k)) continue;
      e = src[k];
      if (!(Array.isArray(e) && isCount(e[0]) && e[0] > 0)) continue;
      if (!(t && isDay(e[1]) && e[1] <= t)) continue;
      started.push([k, e[1], has(order, k) ? 0 : 1, has(order, k) ? order[k] : 0]);
    }
    for (i = 0; i < list.length; i++) {
      id = list[i];
      if (has(seen, id)) continue;
      seen[id] = true;
      e = src[id];
      if (!(Array.isArray(e) && isCount(e[0]) && e[0] > 0)) fresh.push(id);
    }
    started.sort(function (a, b) {
      if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
      if (a[2] !== b[2]) return a[2] - b[2];
      if (a[2] === 0 && a[3] !== b[3]) return a[3] - b[3];
      return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
    });
    var due = started.map(function (x) { return x[0]; });
    var room = limit - (isCount(newUsedToday) ? newUsedToday : 0);
    return { due: due, fresh: room > 0 ? fresh.slice(0, room) : [] };
  }

  /* a right answer moves one box on and waits its box's days; a miss goes back to the first box */
  function applyAnswer(entry, right, today) {
    var t = isDay(today) ? today : "";
    if (!right) return [1, addDays(t, 1)];
    var box = Array.isArray(entry) && isCount(entry[0]) ? entry[0] : 0;
    box = box < 1 ? 1 : box + 1;
    if (box > 5) box = 5;
    return [box, addDays(t, WAIT[box - 1])];
  }

  /* finishing a review today continues yesterday's streak, leaves today's alone, or starts at 1 */
  function streakAfter(days, today) {
    var t = isDay(today) ? today : "";
    var last = days && isDay(days.last) ? days.last : "";
    var streak = days && isCount(days.streak) ? days.streak : 0;
    if (!t) return { last: last, streak: streak };
    if (last === t) return { last: t, streak: streak };
    if (last && last === addDays(t, -1)) return { last: t, streak: streak + 1 };
    return { last: t, streak: 1 };
  }

  /* the streak still alive today: a run that was not kept up yesterday is over, even before the next review is
     finished (the stored number is not rewritten, only what the home claims) */
  function liveStreak(days, today) {
    var t = isDay(today) ? today : "";
    if (!t || !days || !isDay(days.last) || !isCount(days.streak)) return 0;
    if (days.last === t || days.last === addDays(t, -1)) return days.streak;
    return 0;
  }

  /* ---------- progress: the lessons done, today's goal, the log ----------
     A lesson has a string id; the course's order table says which one comes first. */

  var GOAL = 1;                                /* lessons a day; a review also keeps the streak */
  var LOG = 14;                                /* the days kept */

  function readIds(src) {
    var seen = {}, out = [];
    if (!Array.isArray(src)) return out;
    src.forEach(function (id) { if (isId(id) && !seen[id]) { seen[id] = true; out.push(id); } });
    return out.sort();
  }

  /* the current shape from any save: {les: [id...], goal: {day, n}, log: [day...]} */
  function readProgress(saved) {
    var s = isObj(saved) ? saved : {};
    var goal = isObj(s.goal) && isDay(s.goal.day) && isCount(s.goal.n) ? { day: s.goal.day, n: s.goal.n } : { day: "", n: 0 };
    var log = Array.isArray(s.log) ? s.log.filter(isDay).slice(-LOG) : [], seen = {}, clean = [];
    log.forEach(function (d) { if (!seen[d]) { seen[d] = true; clean.push(d); } });
    return { les: readIds(s.les), goal: goal, log: clean };
  }

  /* the first lesson not done is the one the path offers; "" when every one is done */
  function next(order, done) {
    var list = Array.isArray(order) ? order : [], d = Array.isArray(done) ? done : [];
    for (var i = 0; i < list.length; i++) if (isId(list[i]) && d.indexOf(list[i]) < 0) return list[i];
    return "";
  }

  /* a done lesson opens again (to take it again); the next one opens; later ones wait */
  function open(order, done, id) {
    var d = Array.isArray(done) ? done : [];
    if (d.indexOf(id) >= 0) return true;
    return isId(id) && next(order, d) === id;
  }

  function goalToday(goal, today) { return goal && goal.day === today ? goal.n : 0; }

  /* the days the learner was here, newest last, at most LOG of them */
  function logDay(log, today) {
    var out = (Array.isArray(log) ? log : []).filter(function (d) { return d !== today && isDay(d); });
    if (isDay(today)) out.push(today);
    return out.slice(-LOG);
  }

  /* a finished lesson: marked done, counted for today's goal, and the day logged */
  function finishLesson(prog, id, today) {
    var p = isObj(prog) ? prog : {}, les = readIds(p.les);
    if (isId(id) && les.indexOf(id) < 0) { les.push(id); les.sort(); }
    return {
      les: les,
      goal: { day: isDay(today) ? today : "", n: goalToday(p.goal, today) + 1 },
      log: logDay(p.log, today)
    };
  }

  /* the last seven days, oldest first, each true when a lesson or review was finished that day */
  function week(log, today) {
    var out = [];
    for (var i = 6; i >= 0; i--) out.push((Array.isArray(log) ? log : []).indexOf(addDays(today, -i)) >= 0);
    return out;
  }

  /* ---------- ex: the exercises ----------
     A type is {make(ctx, target), check(ex, answer), scored}. make builds an exercise as a plain object with a
     `type` and the view that shows it; check answers whether an answer is right and what the right one was. The
     rng is passed in, so a seeded rng gives the same exercise (and the same lesson) every time. */

  /* mulberry32: small, fast, and the same sequence everywhere */
  function rng(seed) {
    var a = (isFinite(seed) ? Math.floor(seed) : 0) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    if (!Array.isArray(list)) return [];
    var r = typeof rand === "function" ? rand : rng(0);
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = list[i];
      list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  var TYPES = {};

  function register(type, spec) {
    if (!isId(type)) throw new TypeError("LoLearn.ex.register needs a type name");
    if (!isObj(spec) || typeof spec.make !== "function" || typeof spec.check !== "function")
      throw new TypeError('LoLearn.ex.register("' + type + '") needs make and check');
    TYPES[type] = { make: spec.make, check: spec.check, scored: spec.scored !== false };
    return TYPES[type];
  }

  function make(type, ctx, target) {
    var t = TYPES[type];
    if (!t) throw new Error('LoLearn.ex: no type "' + type + '" is registered');
    return t.make(ctx, target);
  }

  function check(ex, answer) {
    var t = ex && TYPES[ex.type];
    if (!t) throw new Error('LoLearn.ex: no type "' + (ex && ex.type) + '" is registered');
    return t.check(ex, answer);
  }

  function scored(ex) { var t = ex && TYPES[ex.type]; return !!(t && t.scored); }

  /* ---------- ui: one canvas, four tones, the letters and the parts of a screen ----------
     The screen is drawn in LCD pixels, each an exact block of device pixels (never stretched by a fraction), at
     the biggest whole size that keeps at least MIN_W x MIN_H LCD pixels: 165 x 179 on a 331 x 359 stage at 2x.
     Everything is written with putImageData (sdk/UI.md: Safari swaps red and blue on the drawImage path). */

  var ui = (function () {
    var INK = 0, DARK = 1, MID = 2, PAPER = 3;
    var RGB = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
    var MIN_W = 160, MIN_H = 176;
    /* the two row sizes of a reading line (0.5.0): a hanzi line is 13 LCD rows, its pinyin 10 */
    var READ = { hanzi: 13, py: 10 };
    var CACHE = {};                 /* the glyphs decoded so far; the exported GLYPHS is another thing entirely */

    /* ---- letters: lopix12 is "width:base64" per character, 13 rows of bits, row by row ---- */
    function glyph(font, ch) {
      if (CACHE[ch]) return CACHE[ch];
      var g;
      if (font && font.glyphs && font.glyphs[ch]) {
        var parts = font.glyphs[ch].split(":"), w = parseInt(parts[0], 10), h = font.cell || 13;
        var raw = atob(parts[1]), bits = [];
        for (var b = 0; b < w * h; b++) bits.push((raw.charCodeAt(b >> 3) >> (7 - (b & 7))) & 1);
        g = { w: w, h: h, bits: bits };
      } else g = { w: 6, h: 13, bits: null };
      CACHE[ch] = g;
      return g;
    }

    /* ---- a second bitmap font for some characters (opts.big) ----
       A course whose own letters are not in lopix12 hands in {cell: 16, glyphs: {ch: "width:base64"}}, the same
       entry format as the font block, cell rows of bits: the 16-dot kana of kana-cards today, a Hangul set later.
       A character it has is used wherever it appears and nothing else changes; without opts.big both helpers are
       quiet, so every screen keeps its 0.2.1 layout. */
    function unpack(entry, h) {
      var parts = entry.split(":"), w = parseInt(parts[0], 10), raw = atob(parts[1]), bits = [];
      for (var b = 0; b < w * h; b++) bits.push((raw.charCodeAt(b >> 3) >> (7 - (b & 7))) & 1);
      return { w: w, h: h, bits: bits };
    }
    /* the big font's glyph for ch, or null when it has none; cache is the surface's own (see ui.create), so two
       surfaces with different big fonts never share a letter */
    function bigGlyph(big, ch, cache) {
      if (!big || !big.glyphs || !big.glyphs[ch]) return null;
      if (!cache[ch]) cache[ch] = unpack(big.glyphs[ch], big.cell || 16);
      return cache[ch];
    }

    /* a closing mark may not start a line: the breaker pulls the piece before it down with the mark */
    var CLOSE = "，。！？、；：,.;:!?%)]}）】」』”’…";
    function isCJK(ch) { return ch.charCodeAt(0) >= 0x2e80; }
    function isSpace(ch) { return ch === " " || ch === "\u3000" || ch === "\t" || ch === "\r"; }
    function isClose(ch) { return CLOSE.indexOf(ch) >= 0; }

    /* the paragraph as pieces: a run of Latin letters and digits, one CJK character, or a space */
    function piecesOf(para) {
      var chars = Array.from(String(para)), out = [], word = "";
      function flush() { if (word) { out.push({ t: word }); word = ""; } }
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        if (isSpace(ch)) { flush(); out.push({ sp: true }); }
        else if (isCJK(ch)) { flush(); out.push({ t: ch }); }
        else word += ch;
      }
      flush();
      return out;
    }

    function create(canvas, opts) {
      var o = opts || {};
      var font = o.font || (typeof LoTitle !== "undefined" && LoTitle.fontData ? LoTitle.fontData() : null);
      /* the extra bitmap font for some characters, or null: every helper below stays on the 0.2.1 path without it */
      var big = o.big || null, bigCache = {};   /* its letters, decoded once, never per frame */
      /* ---- the fit guard (tests only; window.LOLEARN_FIT_DEBUG) ----
         Every line is recorded with the ink it really draws (a typed line's own mask, not the bitmaps) and the box it
         was drawn into, so tests/course-fit.test.mjs can prove that no line leaves its key, card or speech box. The
         whole thing is off unless a test sets the flag: then DBG is false and each call below returns at once. It
         changes no pixel either way, and window.LOLEARN_FIT_FONTS lets a test type the lines in another face. */
      var DBG = typeof window !== "undefined" && !!window.LOLEARN_FIT_DEBUG;
      var FIT = { box: null, list: [], lost: [], covers: [], ord: 0 };
      function fitScreen() { return { x: 0, y: 0, w: S.W, h: S.H }; }
      function fitBox(r) { if (DBG) FIT.box = r ? { x: r.x, y: r.y, w: r.w, h: r.h } : fitScreen(); }
      function fitReset() { if (DBG) { FIT.box = fitScreen(); FIT.list = []; FIT.lost = []; FIT.covers = []; FIT.ord = 0; } }
      /* an opaque face drawn over the screen (a key, a card, the answer bar) or an icon: a line whose ink falls under
         a face drawn after it, or under any icon, is hidden; tests/course-fit.test.mjs checks both */
      function fitCover(r, kind, partial) {
        if (DBG && !partial) FIT.covers.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: kind, ord: ++FIT.ord });
      }
      /* text that was cut ("…") or left out because its box had no room: the guard fails on it as on an overflow */
      function fitLost(str, why) { if (DBG) FIT.lost.push({ s: String(str), why: why }); }
      function fitNote(str, x, y, w, h) { if (DBG) FIT.list.push({ s: String(str), x: x, y: y, w: w, h: h, box: FIT.box || fitScreen(), ord: ++FIT.ord }); }
      /* a fine line's box is taken when it is queued; its ink is only known once mask() has typed it (fineOut) */
      function fitAttach() { if (DBG && S.fine.length) { S.fine[S.fine.length - 1].box = FIT.box || fitScreen(); S.fine[S.fine.length - 1].ord = ++FIT.ord; } }
      function fitMask(f, m, x0, y0) {
        if (!DBG) return;
        var minX = m.w, maxX = -1, minY = m.h, maxY = -1, u = S.u || 1, i, j;
        for (j = 0; j < m.h; j++) for (i = 0; i < m.w; i++) if (m.bits[j * m.w + i]) {
          if (i < minX) minX = i;
          if (i > maxX) maxX = i;
          if (j < minY) minY = j;
          if (j > maxY) maxY = j;
        }
        if (maxX < 0) return;                      /* no ink at all (" " and the like) cannot leave anything */
        FIT.list.push({ s: f.str, x: (x0 + minX) / u, y: (y0 + minY) / u,
          w: (maxX - minX + 1) / u, h: (maxY - minY + 1) / u, box: f.box || fitScreen(), ord: f.ord || 0 });
      }
      function fitPublish() { if (DBG && typeof window !== "undefined") window.LOLEARN_FIT = { W: S.W, H: S.H, lines: FIT.list, lost: FIT.lost, covers: FIT.covers }; }
      /* the faces fine text is typed in, a CSS font-family list each: a course may pass its own three; Latin is
         never a Japanese face by default, since the kit serves any course */
      var FF = (DBG && typeof window !== "undefined" && isObj(window.LOLEARN_FIT_FONTS) ? window.LOLEARN_FIT_FONTS : null) || o.fineFonts || {}, FINE = {
        latin: typeof FF.latin === "string" && FF.latin ? FF.latin : '"Helvetica Neue","Arial",sans-serif',
        kana: typeof FF.kana === "string" && FF.kana ? FF.kana : '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif',
        han: typeof FF.han === "string" && FF.han ? FF.han : '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Microsoft YaHei",sans-serif'
      };
      /* a long press on the screen must not select text or open the iPhone's callout (0.2.1): the kit draws every
         word itself, so nothing on the page is text to copy. Once per page, before the first drawing. */
      if (typeof document !== "undefined" && document.head && document.createElement && !document.getElementById("lo-learn-css")) {
        var css = document.createElement("style");
        css.id = "lo-learn-css";
        css.textContent = "html,body,canvas{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}";
        document.head.appendChild(css);
      }
      var ctx = canvas.getContext("2d");
      var S = { W: 0, H: 0, u: 1, devW: 0, devH: 0, cssW: 0, cssH: 0, buf: null, img: null, px: null, fine: [] };
      var MASKS = {}, scratch = null, scratchCtx = null;
      var COLORS = RGB.map(function (c) { return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; });
      /* size the canvas to its box; true when the LCD grid changed and everything must be drawn again */
      function fit() {
        var box = (canvas.parentNode || canvas).getBoundingClientRect();
        var dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
        var devW = Math.max(1, Math.round(box.width * dpr)), devH = Math.max(1, Math.round(box.height * dpr));
        if (devW === S.devW && devH === S.devH) return false;
        var u = Math.max(1, Math.floor(Math.min(devW / MIN_W, devH / MIN_H)));
        S.u = u; S.devW = devW; S.devH = devH; S.cssW = box.width; S.cssH = box.height;
        S.W = Math.floor(devW / u); S.H = Math.floor(devH / u);
        canvas.width = devW; canvas.height = devH;
        /* the CSS size is the box's own, unrounded: a rounded width leaves a line of the page showing */
        canvas.style.width = box.width + "px"; canvas.style.height = box.height + "px";
        S.buf = new Uint8Array(S.W * S.H);
        S.img = ctx.createImageData(devW, devH);
        S.px = new Uint32Array(S.img.data.buffer);
        return true;
      }

      /* the LCD pixels out to the device pixels; the last column and row take up the few device pixels left over */
      function present() {
        if (!S.img) return;
        var W = S.W, u = S.u, row = new Uint32Array(S.devW), y, x, ly;
        for (ly = 0; ly < S.H; ly++) {
          for (x = 0; x < S.devW; x++) row[x] = COLORS[S.buf[ly * W + Math.min(W - 1, Math.floor(x / u))]];
          var y0 = ly * u, y1 = ly === S.H - 1 ? S.devH : y0 + u;
          for (y = y0; y < y1; y++) S.px.set(row, y * S.devW);
        }
        S.fine.forEach(fineOut);
        fitPublish();
        ctx.putImageData(S.img, 0, 0);
      }

      /* ---- fine letters: a whole line typed at the device's resolution, kept as a one-bit mask ----
         The LCD is only about 165 dots wide, so a letter drawn two or three times its size is a block of device
         pixels to a dot and reads as blocks. Such a line is typed in the phone's own font over the LCD picture in
         present(), thresholded at alpha 128 into one tone: still four tones, no grey edges, just finer strokes.
         The bitmaps stay for measuring, so centring and wrapping do not change. */
      var KANA_RE = /[\u3040-\u30ff]/, HAN_RE = /[\u3400-\u9fff\uff00-\uffef]/;
      function fineFont(str, px) {
        /* the line's face by its script: kana, else Han, else Latin */
        var fam = KANA_RE.test(str) ? FINE.kana : HAN_RE.test(str) ? FINE.han : FINE.latin;
        return "600 " + px + "px " + fam;
      }
      /* the line's mask: typed at w x h device pixels in the phone font's own spacing (letter by letter, the narrow
         ones came out spaced and sized unlike the rest), centred on the box lopix12 measures for it, or left-aligned
         at x = 0 when `left` (fineText's lines, 0.5.0). slack is the room on each side a centred line may spill into;
         past that it is scaled down. */
      function mask(str, w, h, slack, left) {
        var key = (left ? "L|" : "") + str + "|" + w + "|" + h + "|" + slack;
        if (MASKS[key]) return MASKS[key];
        if (!scratch) { scratch = document.createElement("canvas"); scratch.width = 8; scratch.height = 8; }
        var cw = left ? Math.max(1, w) : w + 2 * slack;
        if (scratch.width < cw || scratch.height < h) { scratch.width = Math.max(scratch.width, cw); scratch.height = Math.max(scratch.height, h); scratchCtx = null; }
        /* read back often: on iPhone a canvas kept on the GPU makes every getImageData a slow trip */
        var c = scratchCtx || (scratchCtx = scratch.getContext("2d", { willReadFrequently: true }));
        c.clearRect(0, 0, cw, h);
        /* a kana fills most of its square cell; a Latin letter's cell is a lopix12 cell, whose letters stand about 9 of 13 */
        var kana = KANA_RE.test(str) || HAN_RE.test(str), px = Math.round(h * (kana ? 0.86 : 0.92));
        c.font = fineFont(str, px);
        var tw = c.measureText(str).width;
        if (tw > cw) { px = Math.max(1, Math.floor(px * cw / tw)); c.font = fineFont(str, px); }
        c.textAlign = left ? "left" : "center"; c.textBaseline = "middle"; c.fillStyle = "#1f2a14";
        /* the ink must stay inside the h rows: a Latin descender ("g", "y") ran past the bottom and was cut off on
           a phone (owner, 2026-11-30). Lift the line by what overflows, and only if it then overflows the top too,
           make it smaller */
        var yc = h / 2 + (kana ? 0 : h * 0.04), mt = c.measureText(str);
        var asc = mt.actualBoundingBoxAscent || 0, desc = mt.actualBoundingBoxDescent || 0;
        if (yc + desc > h - 1) yc = h - 1 - desc;
        if (yc - asc < 0 && asc + desc > 0) {
          px = Math.max(1, Math.floor(px * (h - 1) / (asc + desc + 1)));
          c.font = fineFont(str, px);
          mt = c.measureText(str); asc = mt.actualBoundingBoxAscent || 0; desc = mt.actualBoundingBoxDescent || 0;
          yc = Math.round((h - 1 - desc + asc) / 2);
        }
        c.fillText(str, left ? 0 : cw / 2, yc);
        var d = c.getImageData(0, 0, cw, h).data, bits = new Uint8Array(cw * h);
        for (var i = 0; i < cw * h; i++) bits[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
        MASKS[key] = { w: cw, h: h, bits: bits, ox: left ? 0 : slack };
        return MASKS[key];
      }
      function fineOut(f) {
        var u = S.u, x0 = Math.round(f.x * u), y0 = Math.round(f.y * u), slack = Math.round((f.slack === undefined ? f.k : f.slack) * u);
        var m = mask(f.str, Math.max(1, Math.round(f.w * u)), Math.max(1, Math.round(f.h * u)), f.left ? 0 : slack, f.left);
        var col = COLORS[f.t], cuts = (f.cuts || []).map(function (r) {
          return { x0: Math.round(r.x * u), y0: Math.round(r.y * u), x1: Math.round((r.x + r.w) * u), y1: Math.round((r.y + r.h) * u) };
        });
        x0 -= m.ox;
        fitMask(f, m, x0, y0);
        for (var j = 0; j < m.h; j++) {
          var yy = y0 + j;
          if (yy < 0 || yy >= S.devH) continue;
          for (var i = 0; i < m.w; i++) {
            var xx = x0 + i;
            if (!m.bits[j * m.w + i] || xx < 0 || xx >= S.devW) continue;
            var hidden = false;
            for (var q = 0; q < cuts.length; q++) { var c = cuts[q]; if (xx >= c.x0 && xx < c.x1 && yy >= c.y0 && yy < c.y1) { hidden = true; break; } }
            if (!hidden) S.px[yy * S.devW + xx] = col;
          }
        }
      }
      /* something drawn over a rect hides the fine letters' part under it, and the rest stays fine: a key half
         under the answer bar keeps its smooth letters above the bar */
      function cover(x, y, w, h) {
        S.fine.forEach(function (f) {
          if (f.x - f.k < x + w && f.x + f.w + f.k > x && f.y < y + h && f.y + f.h > y) (f.cuts || (f.cuts = [])).push({ x: x, y: y, w: w, h: h });
        });
      }
      /* the fine letters inside a rect go back to dots, so what is drawn next covers them: only the dimmed dialog
         does this, since its dim must show through the letters */
      function flatten(x, y, w, h) {
        var keep = [];
        S.fine.forEach(function (f) {
          if (f.x < x + w && f.x + f.w > x && f.y < y + h && f.y + f.h > y) f.dots.forEach(function (d) { stamp(d.g, d.bx, d.by, f.k, f.t); });
          else keep.push(f);
        });
        S.fine = keep;
      }
      function stamp(g, x, y, k, t) {
        if (g.bits) for (var r = 0; r < g.h; r++) for (var q = 0; q < g.w; q++) if (g.bits[r * g.w + q]) rect(x + q * k, y + r * k, k, k, t);
      }

      /* a pointer event to LCD pixels */
      function point(e) {
        var r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (S.devW / r.width) / S.u, y: (e.clientY - r.top) * (S.devH / r.height) / S.u };
      }

      function clear(t) { S.buf.fill(t === undefined ? PAPER : t); S.fine = []; fitReset(); }
      function rect(x, y, w, h, t) {
        var x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
        var x1 = Math.min(S.W, Math.floor(x + w)), y1 = Math.min(S.H, Math.floor(y + h));
        for (var j = y0; j < y1; j++) S.buf.fill(t, j * S.W + x0, j * S.W + Math.max(x0, x1));
      }
      function frame(x, y, w, h, t, th) {
        var k = th || 1;
        rect(x, y, w, k, t); rect(x, y + h - k, w, k, t); rect(x, y, k, h, t); rect(x + w - k, y, k, h, t);
      }
      /* every other pixel: the LCD's grey without a fifth tone */
      function dither(x, y, w, h, t) {
        x = Math.floor(x); y = Math.floor(y);
        for (var j = Math.max(0, y); j < Math.min(S.H, y + h); j++)
          for (var i = Math.max(0, x); i < Math.min(S.W, x + w); i++) if (((i + j) & 1) === 0) S.buf[j * S.W + i] = t;
      }
      /* whole pixels only: the path scrolls by fractions of a pixel under a finger, and a fractional index into the
         buffer writes nothing (dither too), so the dotted road blinked in and out while scrolling (owner, iPhone, 0.1.1) */
      function dot(x, y, t) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < S.W && y < S.H) S.buf[y * S.W + x] = t; }

      /* a line's letters: the big font's letter where it has one, lopix12's otherwise */
      function letter(ch) { return bigGlyph(big, ch, bigCache) || glyph(font, ch); }
      /* does any character of the line use the big font (which sets the line's height)? */
      function hasBig(str) {
        if (!big) return false;
        var chars = Array.from(String(str));
        for (var i = 0; i < chars.length; i++) if (bigGlyph(big, chars[i], bigCache)) return true;
        return false;
      }
      /* a line's height at scale s: lopix12's 13 dots, or the big font's cell (16) when the line holds one of its
         letters; bigCard and the even build tiles are laid out with it */
      function lineH(str, s) { return (hasBig(str) ? (big.cell || 16) : 13) * (s || 1); }
      function measure(str, s) {
        var k = s || 1, w = 0, chars = Array.from(String(str));
        chars.forEach(function (ch) { w += (letter(ch).w + 1) * k; });
        return chars.length ? w - k : 0;
      }
      /* the fine line's room and the letter gap it may spill into: the caller's box width (opts.w, LCD px) when it
         gives one, else the bitmap box plus its k-pixel gaps. A typed line is centred on the bitmap box either way,
         so a wider room moves no pixel: it only stops mask() shrinking a line that fits its box and stops one that
         does not from spilling past the box's edge (C1d: a said line and its gloss left their speech box). */
      function fineRoom(bw, k, opts) {
        var room = isFinite(opts && opts.w) && opts.w > 0 ? opts.w : bw + 2 * k;
        /* never more than the letter gaps the 0.2.0 look already gave the line: a roomier box does not make the
           type bigger, it only stops a line that is too wide from spilling past the box */
        return { room: room, gap: Math.max(0, Math.min(k, Math.floor((room - bw) / 2))) };
      }
      function text(str, x, y, t, s, opts) {
        var k = s || 1, x0 = Math.round(x), cx = x0, o = opts || {}, dots = [];
        var tall = hasBig(str), lh = lineH(str, k);
        /* fine letters need a document to type in; the tests' fake one has none, and get the dots. Scale 2 and up
           is fine by default, a line holding a big letter at any scale (a single kana at scale 1 in kana-cards), and
           at scale 1 the call may ask ({fine: true}) */
        var fine = typeof document !== "undefined" && !!document.createElement && (k >= 2 || tall || o.fine) && String(str).trim() !== "";
        Array.from(String(str)).forEach(function (ch) {
          var g = letter(ch);
          /* in a 16-dot line a lopix12 letter drops 2 dots, so its baseline meets the big font's */
          var gy = y + (tall && g.h < (big.cell || 16) ? 2 * k : 0);
          if (fine) dots.push({ g: g, bx: cx, by: gy });
          else stamp(g, cx, gy, k, t);
          cx += (g.w + 1) * k;
        });
        /* the dots are kept for flatten(), which turns the line back into them; the record is on whole LCD pixels,
           as the dot path's rect() is. Its height is the line's own (16 dots with a big letter in it), because
           mask() types the line to fill it */
        if (fine) {
          /* a line the bitmap makes wider than its box is cut to the box (mask() then types it smaller), kept on the
             bitmap box's centre: the fraction is left in x, so the device-pixel centring is the same as before */
          var bw0 = Math.max(1, cx - k - x0), fr = fineRoom(bw0, k, o), fw = Math.max(1, Math.min(bw0, fr.room));
          S.fine.push({ str: String(str), x: fw === bw0 ? Math.floor(x0) : x0 + (bw0 - fw) / 2, y: Math.floor(y), w: fw, h: lh, t: t, k: k,
            slack: fw === bw0 ? fr.gap : 0, dots: dots });
        }
        if (fine) fitAttach();
        else fitNote(String(str), x0, Math.floor(y), Math.max(1, cx - k - x0), lh);
        return cx;
      }
      function center(str, x, w, y, t, s, opts) {
        var o = opts || {};
        /* the box, so a typed line can never be wider than what it is centred in (text() reads opts.w) */
        text(str, x + Math.floor((w - measure(str, s)) / 2), y, t, s, { fine: o.fine, w: w });
      }
      /* the biggest whole scale (up to max) at which str fits in w */
      function scaleFor(str, w, max) {
        for (var k = max; k > 1; k--) if (measure(str, k) <= w) return k;
        return 1;
      }
      /* the first part of str that fits in w, with "…" when it was cut */
      function clip(str, w, s) {
        if (measure(str, s) <= w) return str;
        fitLost(str, "clip");
        var chars = Array.from(String(str));
        while (chars.length && measure(chars.join("") + "…", s) > w) chars.pop();
        return chars.join("") + "…";
      }

      /* ---- a line in the phone font, at a given number of LCD rows (0.5.0) ----
         A course whose letters are not in lopix12 (Chinese today) draws its target and reading with these three.
         fineMeasure says how wide the line is when typed at device resolution; fineText records a left-aligned fine
         line that present() types, so cover() and flatten() treat it like every other fine line; fineWrap breaks it
         into lines no wider than w, CJK by character and Latin at spaces, as wrap() does. Without a document (the
         Node tests) the width is the bitmap measure scaled to the rows and fineText stamps the bitmap letters. */
      function fineFontPx(str, sizeDev) {
        var wide = KANA_RE.test(str) || HAN_RE.test(str);
        return Math.max(1, Math.round(sizeDev * (wide ? 0.86 : 0.92)));
      }
      function fineMeasure(str, size) {
        var n = isFinite(size) && size > 0 ? size : READ.hanzi;
        var txt = String(str === undefined || str === null ? "" : str);
        if (!txt) return 0;
        if (typeof document === "undefined" || !document.createElement) return measure(txt, 1) * n / 13;
        var u = S.u || 1;
        if (!scratch) { scratch = document.createElement("canvas"); scratch.width = 8; scratch.height = 8; scratchCtx = null; }
        var c = scratchCtx || (scratchCtx = scratch.getContext("2d", { willReadFrequently: true }));
        c.font = fineFont(txt, fineFontPx(txt, Math.round(n * u)));
        return c.measureText(txt).width / u;
      }
      function fineText(str, x, y, t, size) {
        var n = isFinite(size) && size > 0 ? size : READ.hanzi;
        var txt = String(str === undefined || str === null ? "" : str);
        var x0 = Math.round(x), y0 = Math.floor(y), wide = fineMeasure(txt, n), chars, g, i, bx;
        if (!txt) return x;
        chars = Array.from(txt);
        if (typeof document !== "undefined" && !!document.createElement) {
          /* the dots are only for flatten(): the dialog's dim turns them back into a coarse bitmap line */
          var dots = [];
          bx = x0;
          for (i = 0; i < chars.length; i++) { g = letter(chars[i]); dots.push({ g: g, bx: bx, by: y0 }); bx += g.w + 1; }
          S.fine.push({ str: txt, x: Math.floor(x), y: y0, w: Math.max(1, Math.ceil(wide)), h: n, t: t, k: 1, left: true, size: n, dots: dots });
          fitAttach();
        } else {
          bx = x0;
          for (i = 0; i < chars.length; i++) { g = letter(chars[i]); stamp(g, bx, y0, 1, t); bx += g.w + 1; }
        }
        return x + wide;
      }
      /* a closing mark's word is split off so the mark can pull it down, as piecesOf() leaves a whole run */
      function splitClose(items) {
        var out = [], i;
        for (i = 0; i < items.length; i++) {
          var it = items[i];
          if (it.sp) { out.push(it); continue; }
          var chars = Array.from(it.t), cut = chars.length;
          while (cut > 1 && isClose(chars[cut - 1])) cut--;
          if (cut === chars.length) { out.push({ t: it.t }); continue; }
          out.push({ t: chars.slice(0, cut).join("") });
          for (var q = cut; q < chars.length; q++) out.push({ t: chars[q] });
        }
        return out;
      }
      /* the text as lines no wider than w at `size` LCD rows; "\n" starts a new line */
      /* the headroom a typed line keeps inside its column: a canvas measures the whole line, layout() adds the
         pieces up (kerning is not additive), and a phone's face may round a hair wider than the canvas that measured
         it. 6% of the column, at least 2 LCD px */
      function fineRoomOf(w) { return Math.max(2, Math.round(w * 0.06)); }
      function fineWrap(str, w, size) {
        var n = isFinite(size) && size > 0 ? size : READ.hanzi;
        var width = Math.max(1, Math.floor(isFinite(w) ? w : 0));
        width = Math.max(1, width - fineRoomOf(width));
        var text = String(str === undefined || str === null ? "" : str), out = [];
        if (!text) return out;
        var paras = text.split("\n");
        for (var p = 0; p < paras.length; p++) {
          if (!paras[p]) { if (paras.length > 1) out.push(""); continue; }
          var lines = layout(splitClose(piecesOf(paras[p])), width, 0, function (t) { return fineMeasure(t, n); });
          for (var i = 0; i < lines.length; i++) out.push(lineText(lines[i]));
        }
        return out;
      }

      /* the first part of str that fits w typed at `size` rows, with "…" when it was cut (fineWrap's font, so a
         line typed at scale 1 keeps its whole sentence when the phone font has room for it) */
      function fineClip(str, w, size) {
        var n = isFinite(size) && size > 0 ? size : READ.hanzi;
        var width = Math.max(1, isFinite(w) ? w : 0), txt = String(str === undefined || str === null ? "" : str);
        if (fineMeasure(txt, n) <= width) return txt;
        fitLost(txt, "clip");
        var chars = Array.from(txt);
        while (chars.length && fineMeasure(chars.join("") + "…", n) > width) chars.pop();
        return chars.join("") + "…";
      }

      /* ---- text wrapping ---- */

      /* the greedy line breaker. Items are pieces: {t} is text, {gap} is a fixed-width blank, {sp} a space.
         Latin text breaks at spaces, but a word longer than the line breaks by letters, one CJK character is a
         piece of its own so Chinese breaks anywhere, and a closing mark brings the piece before it down. */
      function layout(items, width, k, mw) {
        /* text() puts a letter gap of k between any two letters, so a join costs k and a space costs its width + 2k
           (measure("a b") = measure("a") + k + measure(" ") + k + measure("b")). mw measures a piece in the caller's
           own font (fineWrap's phone-font line, 0.5.0); without it the bitmap measure at scale k is used. */
        var M = typeof mw === "function" ? mw : function (t) { return measure(t, k); };
        var space = Math.max(0, M(" ")) + 2 * k, lines = [], line = [], pending = false, i;
        function join(sp) { return sp ? space : k; }
        function lw() { var n = 0; for (var j = 0; j < line.length; j++) n += line[j].w + (j ? join(line[j].sp) : 0); return n; }
        function flush() { if (line.length) lines.push(line); line = []; pending = false; }
        for (i = 0; i < items.length; i++) {
          var it = items[i];
          if (it.sp) { if (line.length) pending = true; continue; }
          var tw = it.gap !== undefined ? it.w : M(it.t), sp = pending && line.length > 0;
          pending = false;
          if (lw() + (line.length ? join(sp) : 0) + tw <= width) { line.push({ t: it.t, gap: it.gap, w: tw, sp: sp }); continue; }
          if (it.gap === undefined && isClose(it.t) && line.length > 1) {
            var last = line.pop();
            flush();
            line = [{ t: last.t, gap: last.gap, w: last.w, sp: false }, { t: it.t, gap: it.gap, w: tw, sp: false }];
            continue;
          }
          /* a line that is one piece of a word split letter by letter: its last letter goes down with the mark */
          if (it.gap === undefined && isClose(it.t) && line.length === 1 && line[0].gap === undefined && !sp) {
            var ch = Array.from(line[0].t);
            if (ch.length > 1) {
              var tail = ch.pop(), head = ch.join("");
              line = [{ t: head, gap: undefined, w: M(head), sp: false }];
              flush();
              line = [{ t: tail, gap: undefined, w: M(tail), sp: false }, { t: it.t, gap: it.gap, w: tw, sp: false }];
              continue;
            }
          }
          flush();
          if (tw <= width || it.gap !== undefined) { line = [{ t: it.t, gap: it.gap, w: tw, sp: false }]; continue; }
          var chars = Array.from(it.t), piece = "", pw = 0;
          for (var c = 0; c < chars.length; c++) {
            var cw = M(chars[c]);
            if (piece && pw + k + cw > width) { lines.push([{ t: piece, gap: undefined, w: pw, sp: false }]); piece = ""; pw = 0; }
            pw += (piece ? k : 0) + cw; piece += chars[c];
          }
          if (piece) line = [{ t: piece, gap: undefined, w: pw, sp: false }];
        }
        flush();
        return lines;
      }

      function lineText(line) {
        return line.map(function (x, j) { return (j && x.sp ? " " : "") + x.t; }).join("");
      }

      /* the text as lines no wider than w at scale s; "\n" starts a new line */
      function wrap(str, w, s) {
        var k = s || 1, width = Math.max(1, Math.floor(isFinite(w) ? w : 0));
        var text = String(str === undefined || str === null ? "" : str), out = [];
        if (!text) return out;
        var paras = text.split("\n");
        for (var p = 0; p < paras.length; p++) {
          if (!paras[p]) { if (paras.length > 1) out.push(""); continue; }
          var lines = layout(piecesOf(paras[p]), width, k);
          for (var i = 0; i < lines.length; i++) out.push(lineText(lines[i]));
        }
        return out;
      }

      /* ---- parts ---- */

      /* the cursor: four ink corners just outside a part, like a viewfinder's */
      function corners(r, t) {
        var x0 = r.x - 3, y0 = r.y - 3, x1 = r.x + r.w + 2, y1 = r.y + r.h + 2, n = 4, c = t === undefined ? INK : t;
        rect(x0, y0, n, 1, c); rect(x0, y0, 1, n, c);
        rect(x1 - n + 1, y0, n, 1, c); rect(x1, y0, 1, n, c);
        rect(x0, y1, n, 1, c); rect(x0, y1 - n + 1, 1, n, c);
        rect(x1 - n + 1, y1, n, 1, c); rect(x1, y1 - n + 1, 1, n, c);
      }

      /* a pressable key: an ink outline and a 2-pixel ink edge under the face, like the handheld's own rubber keys.
         st: { focus, primary (ink face), off (dithered, cannot be pressed), down (sunk), right (a tick in the corner),
         wrong (struck out), scale } */
      function button(r, label, st) {
        var s = st || {}, k = s.scale || 1;
        fitBox(r); fitCover(r, "key", s.partial);
        if (s.off) {
          frame(r.x, r.y, r.w, r.h - 2, MID);
          dither(r.x + 1, r.y + 1, r.w - 2, r.h - 4, MID);
          if (label) center(label, r.x, r.w, r.y + Math.floor((r.h - 2 - lineH(label, k)) / 2), MID, k);
          if (s.focus) corners(r, DARK);
          return;
        }
        /* an answer that was right is marked like a wrong one, mid face, with a tick in its corner instead of the
           strike (owner, 2026-11-30: an ink face for right was too heavy) */
        var sunk = s.down ? 2 : 0, inkFace = s.primary;
        var fy = r.y + sunk, fh = r.h - 2;
        rect(r.x, fy, r.w, fh + (sunk ? 0 : 2), INK);
        if (!inkFace) rect(r.x + 1, fy + 1, r.w - 2, fh - 2, s.wrong || s.right ? MID : PAPER);
        /* one pixel lower looks centred, as the rule under the face weighs on it; a tight face (under 5 spare rows)
           goes without it, or a descender ("g", "y") sits on the rule. A line with an opts.big letter in it is
           that font's height (lineH), so a 16-dot kana sits in the middle too */
        var pad = fh - lineH(label || "", k), ty = fy + Math.floor(pad / 2) + (pad >= 5 ? 1 : 0);
        if (label) center(label, r.x, r.w, ty, inkFace ? PAPER : INK, k);
        /* the marks go over the label, and cover() keeps a fine label from painting over them in present() */
        if (s.right && fh >= 16) { icon("check", r.x + r.w - 15, fy + 4, INK); cover(r.x + r.w - 15, fy + 4, 10, 8); }
        if (s.wrong) { rect(r.x + 3, fy + Math.floor(fh / 2), r.w - 6, 1, INK); cover(r.x + 3, fy + Math.floor(fh / 2), r.w - 6, 1); }
        if (s.focus) corners(r);
      }

      /* a key whose text may be long: one line at scale 1..2, or two lines at scale 1, wrapped inside the key
         (st.lines overrides the wrapping when the caller already has the lines) */
      function choice(r, str, st) {
        var s = st || {}, lines = s.lines;
        if (!lines) lines = wrap(str, r.w - 10, 1);
        if (!lines.length) lines = [""];
        if (lines.length > 2) lines = lines.slice(0, 2);
        if (lines.length === 1) { var one = {}; for (var k in s) if (has(s, k) && k !== "lines") one[k] = s[k]; return button(r, lines[0], one); }
        var face = {};
        for (var j in s) if (has(s, j) && j !== "lines") face[j] = s[j];
        button(r, "", face);
        /* centred on the face: one ink line on top, the 3 px rule under it (button()) */
        var lh = 13, y = r.y + 1 + Math.max(0, Math.floor((r.h - 5 - lh * lines.length) / 2));
        /* a right answer is INK on the MID face, as button() draws a one-line one; only a primary key's face is ink */
        var fg = s.primary ? PAPER : s.off ? MID : INK;
        for (var i = 0; i < lines.length; i++) center(clip(lines[i], r.w - 10, 1), r.x, r.w, y + i * lh, fg, 1);
        return lines;
      }

      /* the lesson's progress: one cell per exercise, ink when done */
      function pips(r, total, done) {
        var n = Math.max(1, total), gap = 1, w = Math.floor((r.w - gap * (n - 1)) / n);
        if (w < 3) {
          /* too many to count: one bar */
          frame(r.x, r.y, r.w, r.h, INK);
          rect(r.x + 1, r.y + 1, Math.round((r.w - 2) * Math.min(done, n) / n), r.h - 2, INK);
          return;
        }
        var x = r.x + Math.floor((r.w - (w * n + gap * (n - 1))) / 2);
        for (var i = 0; i < n; i++) {
          if (i < done) rect(x, r.y, w, r.h, INK);
          else frame(x, r.y, w, r.h, DARK);
          x += w + gap;
        }
      }

      /* a card: a 2-pixel ink border round paper */
      function card(r, t) {
        fitBox(r); fitCover(r, "card");
        rect(r.x, r.y, r.w, r.h, t === undefined ? PAPER : t);
        frame(r.x, r.y, r.w, r.h, INK, 2);
      }

      /* small marks, drawn rather than typed: the quit cross, the speaker and the back arrow */
      function icon(name, x, y, t) {
        var c = t === undefined ? INK : t, i;
        if (name === "speaker") fitCover({ x: x, y: y, w: 11, h: 11 }, "icon");
        if (name === "x") for (i = 0; i < 9; i++) { dot(x + i, y + i, c); dot(x + i + 1, y + i, c); dot(x + 8 - i, y + i, c); dot(x + 9 - i, y + i, c); }
        if (name === "speaker") {
          rect(x, y + 3, 3, 5, c); rect(x + 3, y + 2, 1, 7, c); rect(x + 4, y + 1, 1, 9, c); rect(x + 5, y, 1, 11, c);
          rect(x + 8, y + 3, 1, 5, c); rect(x + 10, y + 1, 1, 9, c);
        }
        /* a "<" of pixels: the path's back key, so no glyph has to be in the font block */
        if (name === "back") for (i = 0; i < 6; i++) { rect(x + 6 - i, y + i, 2, 1, c); rect(x + 1 + i, y + 5 + i, 2, 1, c); }
        /* a tick, two dots thick, in a 10 x 8 box: the corner of an answer that was right */
        if (name === "check") for (i = 0; i < 4; i++) { rect(x + i, y + 3 + i, 2, 2, c); rect(x + 3 + i * 2, y + 6 - i * 2, 2, 2, c); rect(x + 4 + i * 2, y + 5 - i * 2, 2, 2, c); }
      }

      /* tiles laid left to right, wrapping, centred on each row; returns each tile's rect */
      function flow(labels, area, tileW, tileH, gap) {
        var out = [], perRow = Math.max(1, Math.floor((area.w + gap) / (tileW + gap)));
        var rows = Math.ceil(labels.length / perRow);
        for (var r = 0; r < rows; r++) {
          var n = Math.min(perRow, labels.length - r * perRow), x = area.x + Math.floor((area.w - (n * tileW + (n - 1) * gap)) / 2);
          for (var i = 0; i < n; i++) out.push({ x: x + i * (tileW + gap), y: area.y + r * (tileH + gap), w: tileW, h: tileH });
        }
        return out;
      }

      /* a framed number with its label on an ink strip */
      function stat(r, label, value) {
        fitBox(r);
        rect(r.x, r.y, r.w, r.h, INK);
        center(clip(label, r.w - 4, 1), r.x, r.w, r.y + 2, PAPER, 1);
        rect(r.x + 2, r.y + 17, r.w - 4, r.h - 19, PAPER);
        var k = measure(value, 2) <= r.w - 6 && r.h >= 47 ? 2 : 1;
        center(value, r.x, r.w, r.y + 17 + Math.floor((r.h - 19 - 13 * k) / 2) + 1, INK, k);
      }

      /* seven days, oldest first: ink squares for the days a session was finished */
      function weekRow(x, y, flags, labels, size) {
        var w = size || 14;
        flags.forEach(function (on, i) {
          var bx = x + i * (w + 2);
          fitBox({ x: bx, y: y, w: w, h: w + 2 });
          if (on) { rect(bx, y, w, w + 2, INK); center(labels[i], bx, w, y + 2, PAPER, 1); }
          else { frame(bx, y, w, w + 2, MID); center(labels[i], bx, w, y + 2, MID, 1); }
        });
        return 7 * (w + 2) - 2;
      }

      /* the answer bar: rises over the bottom of the screen after a check. Right and wrong are both paper under an
         ink top line, since an ink bar for right was too heavy (owner, 2026-11-30); right has a tick before its
         word, wrong a dithered edge, so the two read apart at a glance. Returns the continue key's rect. */
      function feedback(ok, title, line, keyLabel, focus) {
        /* the key stands off the bottom edge, where a thumb going for the phone's own HOME would land; the bar
           still reaches the edge */
        /* the right answer is shown whole: on the title's row when it fits, else on up to two rows of its own under
           it, and the bar grows by a row for each (a clipped "Did you save r..." taught nothing; owner, 2026-11-30) */
        var col = column(), lead = (ok ? 16 : 0) + measure(title, 1) + 6;
        var rows = !line ? [] : measure(line, 1) <= col.w - lead ? null : wrap(line, col.w, 1);
        if (rows && rows.length > 2) rows = [rows[0], clip(rows.slice(1).join(" "), col.w, 1)];
        var gap = bottomGap(), h = 52 + gap + (rows ? 13 * rows.length : 0), y = S.H - h;
        cover(0, y, S.W, h);
        rect(0, y, S.W, h, PAPER); rect(0, y, S.W, 2, INK);
        fitBox({ x: 0, y: y, w: S.W, h: h }); fitCover({ x: 0, y: y, w: S.W, h: h }, "bar");
        if (!ok) dither(0, y + 2, S.W, 2, INK);
        var tx = col.x;
        if (ok) { icon("check", tx, y + 8, INK); tx += 16; }
        tx = text(title, tx, y + 6, INK, 1);
        if (line && !rows) text(line, tx + 6, y + 6, DARK, 1);
        if (rows) rows.forEach(function (r, i) { text(r, col.x, y + 19 + i * 13, DARK, 1); });
        var key = { x: col.x, y: S.H - gap - 22, w: col.w, h: 22 };
        button(key, keyLabel, { primary: true, focus: focus });
        return key;
      }

      /* how far the keys at the foot of a screen stand off its bottom edge: on a phone the HOME key sits just
         below, and a key flush with the edge sends a hurried thumb out of the app (owner, 2026-11-30) */
      function bottomGap() { return S.H >= 240 ? 18 : 4; }

      /* the content column: the whole width on a phone, never wider than 220 on a big window */
      function column() {
        var w = Math.min(S.W - 6, 220);
        return { x: Math.floor((S.W - w) / 2), w: w };
      }

      /* a box over the dimmed screen with a line or two and a row of keys; returns the keys' rects */
      function dialog(lines, keys, focus) {
        flatten(0, 0, S.W, S.H);
        dither(0, 0, S.W, S.H, MID);
        var col = column(), w = Math.min(col.w, 150), h = 22 + lines.length * 15 + 24, x = Math.floor((S.W - w) / 2), y = Math.floor((S.H - h) / 2);
        card({ x: x, y: y, w: w, h: h });
        lines.forEach(function (l, i) { center(clip(l, w - 8, 1), x, w, y + 8 + i * 15, INK, 1); });
        var kw = Math.floor((w - 12 - 4 * (keys.length - 1)) / keys.length), out = [];
        keys.forEach(function (kk, i) {
          var r = { x: x + 6 + i * (kw + 4), y: y + h - 28, w: kw, h: 22 };
          button(r, kk.label, { primary: kk.primary, focus: focus === i });
          out.push(r);
        });
        return out;
      }

      /* a picture in tone indices, one LCD pixel a picture pixel: img {w, h, px}, crop {y, h} takes a band.
         Tone values outside 0-3 leave the screen alone, so a hollow picture (255) shows paper. */
      function image(x, y, img, crop) {
        var cx = Math.floor(x), cy = Math.floor(y);
        if (!img || !isInt(img.w) || !isInt(img.h) || !img.px || img.w < 1 || img.h < 1) return { x: cx, y: cy, w: 0, h: 0 };
        var top = crop && isFinite(crop.y) ? Math.max(0, Math.floor(crop.y)) : 0;
        var rows = crop && isFinite(crop.h) ? Math.floor(crop.h) : img.h;
        rows = Math.max(0, Math.min(rows, img.h - top));
        var i, j, dx, dy, t;
        for (j = 0; j < rows; j++) {
          dy = cy + j;
          if (dy < 0 || dy >= S.H) continue;
          for (i = 0; i < img.w; i++) {
            dx = cx + i;
            if (dx < 0 || dx >= S.W) continue;
            t = img.px[(top + j) * img.w + i];
            if (t === 0 || t === 1 || t === 2 || t === 3) S.buf[dy * S.W + dx] = t;
          }
        }
        return { x: Math.max(0, cx), y: Math.max(0, cy), w: Math.min(img.w, S.W - Math.max(0, cx)), h: Math.min(rows, S.H - Math.max(0, cy)) };
      }

      /* a speech box: the speaker's name on an ink strip, then the lines on paper; opts.icon puts the speaker at
         the strip's right end. lines may be a string (it is wrapped) or lines already wrapped.
         Returns the body's rect, where the caller can put a smaller line under the text. */
      function bubble(r, name, lines, opts) {
        var o = opts || {}, box = { x: Math.round(r.x), y: Math.round(r.y), w: Math.max(12, Math.floor(r.w)), h: Math.max(17, Math.floor(r.h)) };
        var strip = name ? 15 : 0;
        card(box);
        if (strip) {
          /* a lopix12 hanzi's bottom stroke, and a Latin descender (g j p q y , ;), reach the strip's last ink row, so
             the letter touched the paper of the box under it and looked cut (owner, iPhone, zh UI, 2026-12-02): such a
             name gets two more ink rows (a descender reaches one row lower than a hanzi), still above the box's text.
             A name without them draws as before. */
          rect(box.x + 2, box.y + 2, box.w - 4, strip - 2 + (/[gjpqy,;\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(String(name)) ? 2 : 0), INK);
          text(clip(String(name), box.w - 14, 1), box.x + 6, box.y + 3, PAPER, 1);
        }
        if (o.icon) icon("speaker", box.x + box.w - 17, box.y + (strip ? 2 : 4), strip ? PAPER : DARK);
        var body = { x: box.x + 6, y: box.y + strip + 4, w: box.w - 12, h: box.h - strip - 8 };
        fitBox({ x: body.x, y: body.y, w: body.w, h: Math.max(0, box.y + box.h - 2 - body.y) });
        var list = Array.isArray(lines) ? lines : wrap(lines, body.w, 1), i;
        for (i = 0; i < list.length && body.y + i * 13 + 13 <= box.y + box.h - 2; i++) text(list[i], body.x, body.y + i * 13, INK, 1);
        for (; i < list.length; i++) fitLost(list[i], "no room");
        return body;
      }

      return {
        INK: INK, DARK: DARK, MID: MID, PAPER: PAPER,
        get W() { return S.W; }, get H() { return S.H; }, get u() { return S.u; },
        get devW() { return S.devW; }, get cssW() { return S.cssW; },
        fit: fit, present: present, point: point, clear: clear, rect: rect, frame: frame, dither: dither, dot: dot,
        measure: measure, lineH: lineH, text: text, center: center, scaleFor: scaleFor, clip: clip, wrap: wrap, corners: corners,
        /* the phone-font line at a given number of LCD rows (0.5.0): width in LCD px, a left-aligned fine line and
           its wrapping; READ holds the two row sizes a reading line uses */
        fineMeasure: fineMeasure, fineText: fineText, fineWrap: fineWrap, fineClip: fineClip, READ: READ,
        /* the parts of a wrapped sentence: piecesOf() splits text into words and CJK characters, layout() breaks
           those pieces (plus fixed-width blanks) into lines, for a view that draws a sentence with gaps in it */
        pieces: piecesOf, layout: layout,
        button: button, choice: choice, pips: pips, card: card, icon: icon, flow: flow, stat: stat, fitBox: fitBox, fitLost: fitLost,
        week: weekRow, feedback: feedback, column: column, dialog: dialog, image: image, bubble: bubble,
        bottomGap: bottomGap, flatten: flatten, cover: cover
      };
    }

    /* the target the d-pad reaches from cur in dir: the nearest one that way, a sideways step costing double */
    function nav(targets, cur, dir) {
      var from = targets[cur];
      if (!from) return targets.length ? 0 : -1;
      var fx = from.r.x + from.r.w / 2, fy = from.r.y + from.r.h / 2, best = cur, score = Infinity;
      targets.forEach(function (t, i) {
        if (i === cur || t.skip) return;
        var dx = t.r.x + t.r.w / 2 - fx, dy = t.r.y + t.r.h / 2 - fy;
        var main = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
        var side = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
        if (main <= 0.5) return;
        var sc = main + side * 2;
        if (sc < score) { score = sc; best = i; }
      });
      return best;
    }

    /* the target under an LCD point, a little forgiving at the edges. "anywhere" is the screen-wide way on that
       views with a continue key add last: a real key under the point wins, and "anywhere" answers only when
       nothing else does. */
    function hit(targets, p) {
      var anywhere = -1;
      for (var i = targets.length - 1; i >= 0; i--) {
        var t = targets[i], r = t.r;
        if (!(p.x >= r.x - 2 && p.x < r.x + r.w + 2 && p.y >= r.y - 2 && p.y < r.y + r.h + 2)) continue;
        if (t.id === "anywhere") { if (anywhere < 0) anywhere = i; continue; }
        return i;
      }
      return anywhere;
    }

    /* a tap just after the screen changed does not count: the second tap of a hurried learner would skip the
       next question. guard(ms) starts the clock now and returns a function that says whether a tap may count;
       the second argument is a clock, for tests. */
    function guard(ms, clock) {
      var wait = isFinite(ms) && ms >= 0 ? ms : 400;
      var now = typeof clock === "function" ? clock : function () { return Date.now(); };
      var t0 = now();
      return function () { return now() - t0 >= wait; };
    }

    /* a flick (0.2.1): a list let go while moving keeps going and slows down, like a phone's (owner, 2026-12-01: a
       path stopped dead under the finger). Pure: the app passes the times and drives the frames.
         var f = LoLearn.ui.fling();
         down: f.down(y, t)   move: f.move(y, t)   up: f.up(y, t)   (y in screen pixels, t in ms)
         each frame while f.moving(): pos = f.step(dt, pos, max)     a touch or a key: f.stop()
       The speed is the finger's over its last 100 ms (none for a drag shorter than 24 ms, whose speed would be
       noise; at most 3 px a ms); the list loses about a quarter of it every 100 ms and stops at either end or
       under 0.02 px a ms. */
    var FLING = { KEEP: 0.997, MIN: 0.02, START: 0.08, WINDOW: 100, SHORT: 24, MAX: 3 };
    function fling() {
      var track = [], v = 0;
      function add(y, t) { track.push({ y: y, t: t }); if (track.length > 12) track.shift(); }
      return {
        down: function (y, t) { track = []; v = 0; add(y, t); },
        move: function (y, t) { add(y, t); },
        /* the list's speed when the finger lifts (against the finger: a finger going up scrolls down) */
        up: function (y, t) {
          add(y, t);
          var last = track[track.length - 1], first = last, i;
          for (i = track.length - 1; i >= 0 && last.t - track[i].t <= FLING.WINDOW; i--) first = track[i];
          var dt = last.t - first.t, fv = dt >= FLING.SHORT ? (last.y - first.y) / dt : 0;
          v = -Math.max(-FLING.MAX, Math.min(FLING.MAX, fv));
          if (Math.abs(v) < FLING.START) v = 0;
          return v;
        },
        /* where the list is dt ms later */
        step: function (dt, pos, max) {
          var d = Math.max(1, Math.min(64, dt || 16)), p = pos + v * d;
          v *= Math.pow(FLING.KEEP, d);
          if (p <= 0 || p >= max) { p = Math.max(0, Math.min(max, p)); v = 0; }
          if (Math.abs(v) < FLING.MIN) v = 0;
          return p;
        },
        moving: function () { return v !== 0; },
        speed: function () { return v; },
        stop: function () { v = 0; }
      };
    }

    return { INK: INK, DARK: DARK, MID: MID, PAPER: PAPER, MIN_W: MIN_W, MIN_H: MIN_H, READ: READ, create: create, nav: nav, hit: hit, guard: guard,
      fling: fling, FLING: FLING };
  })();

  /* ---------- views: one function a screen ----------
     Each draws the whole screen from a plain model m and the app's words T, and returns its targets,
     [{id, r: {x, y, w, h}}], so a tap (LoLearn.ui.hit) and a key (LoLearn.ui.nav) reach the same parts.
     m.total / m.done are the progress row, m.phase ("ask" | "fb") and m.fb {ok, title, line} the answer bar,
     m.focus / m.keys the key cursor, m.dialog the quit box. */

  var views = (function () {
    var BAR = 52;   /* the answer bar's height (ui.feedback) */

    function words(T) { return T || {}; }

    /* an exercise's optional look (m.ex.look; see the header): the parts of kana's screens an app keeps. Absent or
       false leaves the 0.2.1 layout exactly as it was, so an app that never sets it sees no change. */
    function lookOf(ex) { return isObj(ex && ex.look) ? ex.look : {}; }
    /* the row height at which a one-line key's text goes to scale 2 (0.2.1's 36; the kana course's 28) */
    function scale2At(look) {
      return typeof look.keyScale2At === "number" && isFinite(look.keyScale2At) ? look.keyScale2At : 36;
    }
    /* the scale of a one-line key's text. A label of lopix12 letters takes scale 2 when it fits and the key is tall
       enough (keyScale2At). A label holding a big-font letter (opts.big) is typed rather than blown up, so it takes
       kana's quarter steps instead: as large as the key's height allows, up to 2, 0.25 down while it does not fit,
       never under 1 — at a 28-row key a 16-dot kana is drawn at 1.25. Without opts.big every line is 13 dots, so this
       is the plain rule and 0.2.1's output does not change. */
    function keyScaleAt(s, text, w, h, thr) {
      var lh = s.lineH(text, 1);
      if (lh === 13) return s.measure(text, 2) <= w - 8 && h >= thr ? 2 : 1;
      var k = Math.min(2, Math.floor((h - 8) / (lh * 0.86) * 4) / 4);
      while (k > 1 && s.measure(text, k) > w - 8) k -= 0.25;
      return Math.max(1, k);
    }

    /* ---- reading lines (0.5.0) ----
       A course whose target is written in the phone font gives each target line its reading (pinyin today) and the
       teach card its hook. Every helper below is quiet unless such a field is set, so the old path keeps its pixels. */
    function anyPy(list) {
      if (!Array.isArray(list)) return false;
      for (var i = 0; i < list.length; i++) {
        var v = list[i];
        if (v && (typeof v === "string" ? v : v.py)) return true;
      }
      return false;
    }
    /* the largest whole scale up to max at which str's phone-font line fits w (hanzi are wider than lopix12's blanks) */
    function scaleForFine(s, str, w, max) {
      for (var k = max; k > 1; k--) if (s.fineMeasure(str, s.READ.hanzi * k) <= w) return k;
      return 1;
    }
    /* a key with a reading: the target in the phone font and its reading under it (0.5.0). button() still draws the
       face, the tick and the strike; the typed lines are kept out of the marks' boxes with cover(). */
    function pyKey(s, r, text, py, st) {
      s.button(r, "", st);
      var fh = r.h - 2, sunk = st && st.down ? 2 : 0, fy = r.y + sunk;
      var inner = st && isFinite(st.pad) ? Math.max(2, Math.floor(st.pad / 2)) : 5;
      var fg = st && st.primary ? s.PAPER : st && st.off ? s.MID : s.INK;
      /* a key is sized to its word's measured width (rowsOf): give fineWrap back the safety margin it keeps inside
         the width it is handed, or a reading as wide as the key wraps and its end is lost ("táng" drawn "tán") */
      var inW = r.w - 2 * inner, wrapW = inW + Math.max(2, Math.round(inW * 0.07)) + 1;
      var txtAll = s.fineWrap(String(text || ""), wrapW, s.READ.hanzi), txt = txtAll.slice(0, 2);
      var rdAll = s.fineWrap(String(py || ""), wrapW, s.READ.py), rd = rdAll.slice(0, 2);
      var contentH = txt.length * s.READ.hanzi + rd.length * s.READ.py;
      var y = fy + Math.max(0, Math.floor((fh - contentH) / 2)), x = r.x + inner, i, shownT = 0, shownR = 0;
      for (i = 0; i < txt.length; i++) {
        if (y + s.READ.hanzi > fy + fh) break;
        s.fineText(txt[i], x, y, fg, s.READ.hanzi);
        y += s.READ.hanzi; shownT++;
      }
      for (i = 0; i < rd.length; i++) {
        if (y + s.READ.py > fy + fh) break;
        s.fineText(rd[i], x, y, st && st.primary ? s.PAPER : s.DARK, s.READ.py);
        y += s.READ.py; shownR++;
      }
      /* a line of the word or its reading the key had no rows for is text lost: the fit guard hears of it (a tile
         whose reading wrapped used to drop the rest silently) */
      if (s.fitLost) {
        if (shownT < txtAll.length) s.fitLost(String(text || ""), "no room");
        if (shownR < rdAll.length) s.fitLost(String(py || ""), "no room");
      }
      if (st && st.right && fh >= 16) s.cover(r.x + r.w - 15, fy + 4, 10, 8);
      if (st && st.wrong) s.cover(r.x + 3, fy + Math.floor(fh / 2), r.w - 6, 1);
    }
    /* the answer keys: a reading under the target when that answer has one, else the 0.4.0 key. right is the index
       of the right answer (ex.answer in pick, m.answer in scene/reply). */
    function drawChoices(s, m, choices, keys, out, right) {
      (keys.idx || choices.map(function (c, i) { return i; })).forEach(function (i, k) {
        var c = choices[i], b = keys.rects[k], st = { focus: focusOn(m, "opt" + i) };
        if (m.phase === "fb") { if (i === right) st.right = true; else if (i === m.sel) st.wrong = true; }
        if (c.py) pyKey(s, b, c.text, c.py, st);
        else { st.lines = keys.lines[k]; s.choice(b, c.text, st); }
        out.push({ id: "opt" + i, r: b });
      });
    }
    /* scene/reply's speech box: with line.py the target is typed in the phone font with its reading under it;
       otherwise bubble() draws the target exactly as before */
    function speechBox(s, br, line, en, py, zh, voice) {
      var bot = br.y + br.h - 2;          /* the box's last row a line's letters may reach (as bubble() measures it) */
      if (!line.py) {
        var bd0 = s.bubble(br, line.name || "", en, { icon: !!voice });
        /* the gloss is drawn by this call, not by bubble(): a box too short for it shows the lines that fit, and
           never a line below the box (a said sentence and its gloss did; owner, iPhone) */
        zh.forEach(function (l, i) {
          var yy = bd0.y + en.length * 13 + i * 13;
          if (yy + 13 <= bot) s.text(l, bd0.x, yy, s.DARK, 1);
          else if (s.fitLost) s.fitLost(l, "no room");
        });
        return bd0;
      }
      var bd = s.bubble(br, line.name || "", [], { icon: !!voice }), yy = bd.y, i;
      var lost = function (l) { if (s.fitLost) s.fitLost(l, "no room"); };
      for (i = 0; i < en.length; i++) { if (yy + s.READ.hanzi <= bot) s.fineText(en[i], bd.x, yy, s.INK, s.READ.hanzi); else lost(en[i]); yy += s.READ.hanzi; }
      for (i = 0; i < py.length; i++) { if (yy + s.READ.py <= bot) s.fineText(py[i], bd.x, yy, s.DARK, s.READ.py); else lost(py[i]); yy += s.READ.py; }
      for (i = 0; i < zh.length; i++) { if (yy + i * 13 + 13 <= bot) s.text(zh[i], bd.x, yy + i * 13, s.DARK, 1); else lost(zh[i]); }
      return bd;
    }

    /* m.noQuit (0.4.0): the runtime's ◂ is the lesson's way out (LoLearn.leave), so the screen draws no cross of its
       own under it (two backs a finger apart were mixed up; owner, 2026-12-01) and the pips take the whole row */
    function topBar(s, m, out) {
      var col = s.column(), q = { x: col.x, y: 2, w: 22, h: 22 };
      if (m.noQuit) { s.pips({ x: col.x, y: 10, w: col.w, h: 6 }, m.total, m.done); return; }
      s.icon("x", q.x + 6, q.y + 6, s.DARK);
      out.push({ id: "quit", r: q });
      s.pips({ x: col.x + 28, y: 10, w: col.w - 28, h: 6 }, m.total, m.done);
    }

    /* the area left for the exercise: under the top bar, above the bottom keys (and above the bar on a tall screen).
       noBar leaves the answer bar's room to a screen that only shows the bar when it has an answer (0.5.0's match). */
    function body(s, keyRow, noBar) {
      var col = s.column(), top = 28, gap = s.bottomGap(), bottom = s.H - (keyRow ? 26 + gap : 4);
      if (s.H >= 250 && !noBar) bottom = Math.min(bottom, s.H - BAR - gap - 4);
      return { x: col.x, y: top, w: col.w, h: bottom - top };
    }

    function ask(s, a, line) {
      if (line) s.text(s.clip(line, a.w, 1), a.x, a.y, s.DARK, 1);
      return 17;
    }

    /* a card with one big line (the largest scale that fits) and an optional small line under it; with py or hook
       the reading and the hook take their rows first and the big line's scale shrinks to fit (0.5.0) */
    function bigCard(s, r, big, small, hear, py, hook) {
      s.card(r);
      var read = !!(py || hook);
      /* lh: the big line's height at scale 1 — 13 dots of lopix12, or the cell of an extra font (opts.big) */
      var lh = big ? s.lineH(big, 1) : 13;
      var pySize = py ? Math.max(s.READ.py, 12) : 0, pyH = py ? pySize + 3 : 0;
      /* a short card keeps the big line big and tucks the small line into its corner (only without a reading) */
      var tuck = !read && small && big && Math.floor((r.h - 26) / lh) < 2 && Math.floor((r.h - 8) / lh) >= 2;
      /* a hook too wide for the card ("like \"dwaw-shaow chyen\"") takes a second row rather than an ellipsis */
      var hookLines = hook ? (s.measure(hook, 1) <= r.w - 12 ? [hook] : s.wrap(hook, r.w - 12, 1).slice(0, 2)) : [];
      var smallH = small && !tuck ? 18 : 0, hookH = hookLines.length ? 15 + 13 * (hookLines.length - 1) : 0;
      var k = Math.max(1, Math.min(s.scaleFor(big, r.w - 12 - (tuck ? 2 * s.measure(small, 1) : 0), 7),
        Math.floor((r.h - 8 - smallH - pyH - hookH) / lh)));
      if (read && big && k >= 2) k = Math.max(1, Math.min(k, scaleForFine(s, big, r.w - 12, k)));
      var bh = big ? lh * k : 0;
      var y = r.y + (read ? Math.max(2, Math.floor((r.h - bh - smallH - pyH - hookH) / 2)) : Math.floor((r.h - bh - smallH) / 2));
      /* a big word that would reach the speaker in the corner (its rows and its columns) takes the next scale down */
      while (hear && big && lh === 13 && k > 1 && y < r.y + 17 && (read ? s.fineMeasure(big, s.READ.hanzi * k) : s.measure(big, k)) > r.w - 12 - 36) {
        k--; bh = lh * k;
        y = r.y + (read ? Math.max(2, Math.floor((r.h - bh - smallH - pyH - hookH) / 2)) : Math.floor((r.h - bh - smallH) / 2));
      }
      if (big) {
        /* a Han word is typed, so it is centred on the card itself: text() puts the typed line on the bitmap box's
           centre, and center() puts that centre on the card's (a fineMeasure offset here left it off-centre). A dots
           line too wide for the card even at scale 1 is cut with "…", never drawn past its edge */
        /* a sentence too wide even at scale 1 takes two rows when the card has them (a build drill's meaning) */
        var two = !read && k === 1 && !small && s.measure(big, 1) > r.w - 12 && r.h >= 34 ? s.wrap(big, r.w - 12, 1).slice(0, 2) : null;
        if (two && two.length === 2) {
          var y2 = r.y + Math.floor((r.h - 26) / 2);
          two.forEach(function (l, i) { s.center(s.clip(l, r.w - 12, 1), r.x, r.w, y2 + i * 13, s.INK, 1); });
        } else s.center(!read && s.measure(big, k) > r.w - 12 ? s.clip(big, r.w - 12, k) : big, r.x, r.w, y, s.INK, k, read ? { fine: true } : undefined);
      }
      if (py) {
        var yy = y + bh, psz = pySize, pw = s.fineMeasure(py, psz);
        if (pw > r.w - 12 && pw > 0) psz = Math.max(8, Math.floor(psz * (r.w - 12) / pw));
        pw = s.fineMeasure(py, psz);
        s.fineText(py, r.x + Math.floor((r.w - pw) / 2), yy + 1, s.DARK, psz);
      }
      var sy = read ? y + bh + pyH : y + bh + 4;
      if (small && tuck) s.text(small, r.x + r.w - 5 - s.measure(small, 1), r.y + r.h - 16, s.DARK, 1);
      else if (small) {
        if (read) s.center(s.clip(small, r.w - 12, 1), r.x, r.w, sy, s.DARK, 1);
        else s.center(small, r.x, r.w, sy, s.DARK, 1);
        hookLines.forEach(function (l, i) { s.center(s.clip(l, r.w - 12, 1), r.x, r.w, sy + smallH + i * 13, s.DARK, 1); });
      } else hookLines.forEach(function (l, i) { s.center(s.clip(l, r.w - 12, 1), r.x, r.w, sy + i * 13, s.DARK, 1); });
      if (hear) s.icon("speaker", r.x + r.w - 17, r.y + 5, s.DARK);
    }

    /* the answer bar after a check, and the quit box: both take every target away while they show */
    function finish(s, m, T, out) {
      if (m.phase === "fb" && m.fb) {
        var key = s.feedback(m.fb.ok, m.fb.title || "", m.fb.line || "", T.next || "", m.keys && m.focus === "next");
        /* while the bar is up only the bar answers; a tap anywhere else on the screen goes on too, so the learner
           need not find the key, and the bar's key still wins where it is (hit() tries "anywhere" last) */
        out.length = 0;
        out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
      }
      if (m.dialog) {
        var keys = s.dialog([T.quitQ || "", T.quitSub || ""], [{ label: T.stay || "", primary: true }, { label: T.quit || "" }], m.keys ? (m.focus === "dlg1" ? 1 : 0) : -1);
        out.length = 0;
        out.push({ id: "dlg0", r: keys[0] }, { id: "dlg1", r: keys[1] });
      }
      return out;
    }

    function focusOn(m, id) { return !!m.keys && m.focus === id; }

    /* a question by ear's way out: the "tap to hear" word and the learner's key under it, both inside the card
       (the key is a target the app may answer; the view only draws it). The word is lifted for a short card so the
       two never overlap. */
    function noAudioKey(s, card, T, asKey) {
      var w = Math.min(card.w - 8, s.measure(T.noAudio, 1) + (asKey ? 16 : 12));
      var r = { x: card.x + Math.floor((card.w - w) / 2), y: card.y + card.h - (asKey ? 24 : 22), w: w, h: 20 };
      var wy = card.y + Math.floor((card.h - 13) / 2) - 7;
      if (wy + (asKey ? 15 : 13) > r.y) wy = r.y - (asKey ? 15 : 13);
      s.center(T.hearWord || "", card.x, card.w, wy, s.INK, 1);
      /* m.earKey (0.5.0): a real key, framed like Skip, so the way out of a listening question is seen as one
         (owner, 2026-12-02: an underlined word read as no skip at all); without it, 0.4.0's underlined word */
      if (asKey) { s.button(r, s.clip(T.noAudio, w - 8, 1), {}); return r; }
      s.center(s.clip(T.noAudio, w - 8, 1), r.x, r.w, r.y + 3, s.DARK, 1);
      s.rect(r.x + 6, r.y + 15, w - 12, 1, s.DARK);
      return r;
    }

    /* tiles of different widths (a word is its text plus 10) flowed into the column and wrapped; with pys a tile is
       as wide as the wider of its text and reading (0.5.0) */
    function rowsOf(s, labels, areaW, gap, pad, pys) {
      var rows = [], row = [], w = 0, i, tw, pureW, read = anyPy(pys), padv = pad === undefined ? 10 : pad;
      for (i = 0; i < labels.length; i++) {
        if (read) {
          pureW = s.measure(String(labels[i] === undefined ? "" : labels[i]), 1);
          if (labels[i] !== undefined && String(labels[i]) !== "") pureW = Math.max(pureW, s.fineMeasure(String(labels[i]), s.READ.hanzi));
          if (pys[i] !== undefined && String(pys[i]) !== "") pureW = Math.max(pureW, s.fineMeasure(String(pys[i]), s.READ.py));
          tw = Math.min(areaW, Math.ceil(pureW) + padv);
        } else tw = Math.min(areaW, s.measure(String(labels[i]), 1) + padv);
        if (row.length && w + gap + tw > areaW) { rows.push({ items: row, w: w }); row = []; w = 0; }
        row.push({ i: i, w: tw });
        w += (row.length > 1 ? gap : 0) + tw;
      }
      if (row.length) rows.push({ items: row, w: w });
      return rows;
    }

    /* the rect of every label, rows centred in area; {rects, rows} */
    function tilesOf(s, labels, area, gap, h, pad, pys) {
      var rows = rowsOf(s, labels, area.w, gap, pad, pys), out = [];
      rows.forEach(function (row, ry) {
        var x = area.x + Math.floor((area.w - row.w) / 2), y = area.y + ry * (h + gap);
        row.items.forEach(function (it) {
          out[it.i] = { x: x, y: y, w: it.w, h: h };
          x += it.w + gap;
        });
      });
      return { rects: out, rows: rows.length };
    }

    /* how tall a column of option keys is: a two-line answer gets 26 px, a one-line one baseH, plus the gaps */
    /* a key with two lines of answer: two 13 px lines, the face's edges and the 3 px rule under it */
    var KEY2 = 32;
    /* the match board's vanish (m.vanish): the flash and burst, then the slide of the keys under it, in ms */
    var VANISH_POP = 260, VANISH_SLIDE = 180;

    function keysHeight(s, choices, w, baseH) {
      var total = 4 * Math.max(0, choices.length - 1);
      choices.forEach(function (c) {
        if (c.py) {
          var t = s.fineWrap(c.text || "", w - 10, s.READ.hanzi).slice(0, 2);
          var r = s.fineWrap(String(c.py), w - 10, s.READ.py).slice(0, 2);
          total += Math.max(baseH || 22, t.length * s.READ.hanzi + r.length * s.READ.py + 7);
          return;
        }
        var l = s.wrap(c.text || "", w - 10, 1);
        total += l.length > 1 ? KEY2 : (baseH || 22);
      });
      return total;
    }

    /* full-width option keys in a column, each as tall as its answer needs (plus READ.py when it has a reading).
       When the column is too short, in this order: the gaps and the two-line keys tighten (30 rows, the least a
       two-line face holds), then wrong answers are left out, the last first, down to two keys (answer: the right
       one's index, never left out). Only past that do the keys share the column, one cut line each, and the fit
       guard reports it. idx lists the shown answers' own indices: a key's id is "opt" + its own index. */
    function columnKeys(s, choices, area, gap, baseH, answer) {
      var n = choices.length, per = [], rdl = [], i;
      for (i = 0; i < n; i++) {
        if (choices[i].py) {
          per.push(s.fineWrap(choices[i].text || "", area.w - 10, s.READ.hanzi).slice(0, 2));
          rdl.push(s.fineWrap(String(choices[i].py), area.w - 10, s.READ.py).slice(0, 2));
        } else {
          per.push(s.wrap(choices[i].text || "", area.w - 10, 1));
          rdl.push(null);
        }
      }
      function needOf(j, tight) {
        if (rdl[j]) return Math.max(baseH || 22, per[j].length * s.READ.hanzi + rdl[j].length * s.READ.py + (tight ? 5 : 7));
        return per[j].length > 1 ? (tight ? 30 : KEY2) : (baseH || 22);
      }
      var idx = [], g = gap, tight = false, need, total;
      for (i = 0; i < n; i++) idx.push(i);
      function measureAll() {
        need = idx.map(function (j) { return needOf(j, tight); });
        total = g * Math.max(0, idx.length - 1);
        need.forEach(function (h) { total += h; });
      }
      measureAll();
      if (total > area.h && n) { tight = true; g = Math.min(gap, 2); measureAll(); }
      while (total > area.h && idx.length > 2) {
        for (i = idx.length - 1; i >= 0 && idx[i] === answer; i--) {}
        if (i < 0 || typeof answer !== "number") break;
        if (s.fitLost) s.fitLost(choices[idx[i]].text || "", "dropped");
        idx.splice(i, 1);
        measureAll();
      }
      if (total > area.h && idx.length) {
        var each = Math.max(1, Math.floor((area.h - g * (idx.length - 1)) / idx.length));
        need = need.map(function (h) { return Math.min(each, h); });
        total = g * (idx.length - 1);
        need.forEach(function (h) { total += h; });
      }
      var y = area.y + Math.max(0, area.h - total), rects = [], lines = [];
      idx.forEach(function (j, k) {
        rects.push({ x: area.x, y: y, w: area.w, h: need[k] });
        if (rdl[j]) lines.push(per[j].slice(0, 2));
        else lines.push(need[k] >= 30 ? per[j].slice(0, 2) : [s.clip(choices[j].text || "", area.w - 10, 1)]);
        y += need[k] + g;
      });
      return { rects: rects, lines: lines, h: total, idx: idx };
    }

    /* a new word: big, with its small line, a speaker; continue at the bottom */
    function intro(s, m, T) {
      T = words(T);
      var out = [], ex = m.ex || {};
      s.clear();
      topBar(s, m, out);
      var a = body(s, true);
      a.y += ask(s, a, T.newWord); a.h -= 17;
      var r = { x: a.x, y: a.y, w: a.w, h: a.h - 4 };
      bigCard(s, r, ex.big, ex.small, m.voice, ex.py, ex.hook);
      out.push({ id: "hear", r: r });
      var key = { x: a.x, y: s.H - s.bottomGap() - 22, w: a.w, h: 22 };
      /* m.skip (0.5.0): a Skip key shares the Continue row, a third of it on the left, so the card keeps its
         whole height (a Skip key stacked above Continue shrank the first card's big word to the small size) */
      if (m.skip) {
        var sw = Math.max(60, Math.floor(a.w / 3)), sk = { x: a.x, y: key.y, w: sw, h: 22 };
        key = { x: a.x + sw + 5, y: key.y, w: a.w - sw - 5, h: 22 };
        s.button(sk, String(m.skip), { focus: focusOn(m, "skip") });
        out.push({ id: "skip", r: sk });
      }
      s.button(key, T.next, { primary: true, focus: focusOn(m, "next") });
      out.push({ id: "next", r: key });
      /* a tap anywhere off the card goes on too; listed last, and hit() takes it only when no other part is there */
      out.push({ id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
      if (focusOn(m, "hear")) s.corners(r);
      return finish(s, m, T, out);
    }

    /* the prompt card: a short line big, a long one wrapped into one line (a short card) or two (a tall one); with py
       the target's reading is typed under it (0.5.0) */
    function promptCard(s, r, text, fallback, hear, py) {
      var body = String(text || fallback || "");
      /* the speaker sits in the card's top right: a centred sentence keeps clear of it on both sides */
      var tw = r.w - 14 - (hear ? 28 : 0);
      var pyLines = py ? s.fineWrap(String(py), r.w - 14, s.READ.py) : [];
      /* only the first row shares its height with the speaker; the rows under it have the card's whole width */
      var wrapW = function (str, w) { return py ? s.fineWrap(str, w, s.READ.hanzi) : s.wrap(str, w, 1); };
      var lines = wrapW(body, tw);
      if (hear && lines.length > 1) {
        var rest = body.slice(body.indexOf(lines[0]) + lines[0].length).replace(/^\s+/, "");
        lines = [lines[0]].concat(rest ? wrapW(rest, r.w - 14) : []);
      }
      if (lines.length <= 1 && (py
          ? scaleForFine(s, body, r.w - 14, 7) >= 2 && r.h >= 26 + s.READ.hanzi + (pyLines.length ? s.READ.py : 0)
          : s.measure(body, 1) <= r.w - 14 && r.h >= 30)) {
        bigCard(s, r, body, "", hear, py, "");    /* a short prompt keeps the big letters */
        return;
      }
      s.card(r);
      /* as many lines as the card holds (three on a 43 px card), so a long line is not cut while there is room */
      var lh = py ? s.READ.hanzi : 13;
      var pyN = py ? Math.min(pyLines.length, Math.max(0, Math.floor((r.h - 26) / s.READ.py))) : 0;
      var rows = Math.max(1, Math.min(3, lines.length, Math.floor((r.h - 4 - pyN * s.READ.py) / lh)));
      var y = r.y + Math.max(2, Math.floor((r.h - rows * lh - pyN * s.READ.py) / 2)), shown = lines.slice(0, rows), i;
      if (!shown.length) shown = [""];
      if (lines.length > shown.length) { shown[shown.length - 1] += "…"; if (s.fitLost) s.fitLost(body, "no room"); }
      for (i = 0; i < rows; i++) {
        if (py) s.fineText(shown[i], r.x + 7, y + i * lh, s.INK, lh);
        else s.center(s.clip(shown[i], i ? r.w - 14 : tw, 1), r.x, r.w, y + i * lh, s.INK, 1);
      }
      if (py) for (i = 0; i < pyN; i++) s.fineText(pyLines[i], r.x + 7, y + rows * lh + i * s.READ.py, s.DARK, s.READ.py);
      if (hear) s.icon("speaker", r.x + r.w - 17, r.y + 5, s.DARK);
    }

    /* a prompt card and its answers. Long answers take the whole width, one to a row with two lines each;
       the card always shows (it shrinks first, then the question line goes), so a "meaning" exercise keeps its
       English line and its speaker. A grid of five or six answers is three rows tall, sized to fit. */
    function pick(s, m, T) {
      T = words(T);
      var out = [], ex = m.ex || {}, opts = ex.options || [], i, n = opts.length, look = lookOf(ex), s2 = scale2At(look);
      var hasOptPy = anyPy(opts), readPrompt = !!ex.py && !!String(ex.big || "");
      s.clear();
      topBar(s, m, out);
      var a = body(s, false), gap = 5;
      var half = Math.max(40, Math.floor((a.w - gap) / 2));
      var long = hasOptPy || opts.some(function (o) { return s.measure(o.text || "", 1) > half - 10; });
      var rows = Math.max(1, Math.ceil(n / 2));
      var askH = T[ex.ask] ? 17 : 0;
      /* the grid may not fit: a key under 22 px sends the answers to one column */
      if (Math.floor((a.h - askH - 8 - 30 - (rows - 1) * gap) / rows) < 22) long = true;
      var card = { x: a.x, y: a.y, w: a.w, h: 0 }, hear = !!ex.autoSay && m.voice;
      if (long) {
        /* one column: the card keeps its room and only shrinks to its smallest, the ask line goes after it.
           A reading under an answer makes that key READ.py rows taller (0.5.0). */
        var lines = opts.map(function (o) {
          return hasOptPy ? s.fineWrap(o.text || "", a.w - 10, s.READ.hanzi).slice(0, 2) : s.wrap(o.text || "", a.w - 10, 1).slice(0, 2);
        });
        var rd = opts.map(function (o) { return hasOptPy ? s.fineWrap(o.py || "", a.w - 10, s.READ.py).slice(0, 2) : []; });
        var want = opts.map(function (o, j) {
          if (hasOptPy) return Math.max(KEY2, lines[j].length * s.READ.hanzi + rd[j].length * s.READ.py + 7);
          return lines[j].length > 1 ? KEY2 : 22;
        });
        var keysH = gap * Math.max(0, n - 1);
        want.forEach(function (h0) { keysH += h0; });
        /* the card's least height is the prompt's own rows (up to three), so a sentence is not cut to one row
           with "…" while the ask line takes room above it: the ask line goes first */
        var pBody = String(ex.big || T.hearWord || ""), pMin = 26;
        if (readPrompt) pMin = Math.max(26, Math.min(3, s.fineWrap(pBody, a.w - 14, s.READ.hanzi).length) * s.READ.hanzi + (ex.py ? s.READ.py : 0) + 8);
        else if (!ex.autoSay || ex.big) pMin = Math.max(26, Math.min(3, s.wrap(pBody, a.w - 14 - (hear ? 28 : 0), 1).length) * 13 + 8);
        /* m.earKey: a question by ear keeps room in its card for "tap to hear" over the way-out key, so the key is
           never left out on a short stage (the keys give way instead, wrong answers first) */
        if (m.earKey && ex.autoSay && !ex.big && m.voice) pMin = Math.max(pMin, 46);
        var askY = askH && a.h >= Math.max(26, pMin) + keysH + 17 + 8 ? 17 : 0;
        var cardH = Math.min(s.H >= 280 ? 84 : 64, Math.max(pMin, a.h - askY - keysH - 8));
        card = { x: a.x, y: a.y + askY, w: a.w, h: cardH };
        if (askY) ask(s, a, T[ex.ask]);    /* the ask above the card, as in the grid (it was reserved, never drawn) */
        /* the way out is drawn here too, under the same rule as the grid: no big prompt, a voice, no bar yet */
        var noEar = !ex.big && ex.autoSay && m.voice && m.phase !== "fb" && card.h >= (m.earKey ? 44 : 40) && T.noAudio;
        promptCard(s, card, ex.big, noEar ? "" : T.hearWord, hear, readPrompt ? ex.py : undefined);
        if (ex.autoSay) out.push({ id: "hear", r: card });
        if (noEar) out.push({ id: "noaudio", r: noAudioKey(s, card, T, !!m.earKey) });
        /* the keys under the card, at the body's foot; a column too short tightens, then leaves wrong answers out
           (columnKeys), rather than cut an answer to one line */
        var ky = card.y + cardH + 8;
        drawChoices(s, m, opts, columnKeys(s, opts, { x: a.x, y: ky, w: a.w, h: a.y + a.h - ky }, gap, 22, ex.answer), out, ex.answer);
        if (focusOn(m, "hear")) s.corners(card);
        return finish(s, m, T, out);
      }
      /* the two-column grid, its rows sized to the room left under the card */
      var earRoom = m.earKey && !ex.big && ex.autoSay && m.voice ? 46 : 30;
      var bh = Math.min(s.H >= 240 ? 44 : 36, Math.max(22, Math.floor((a.h - askH - 8 - earRoom - (rows - 1) * gap) / rows)));
      var gridH = rows * bh + (rows - 1) * gap;
      a.y += ask(s, a, T[ex.ask] || ""); a.h -= 17;
      var r = { x: a.x, y: a.y, w: a.w, h: Math.max(30, a.h - gridH - 8) };
      /* a question by ear has a way out under "tap to hear", for a quiet room or a voice that will not speak. The
         view only draws it: the app decides what the session does next (the later listening questions become
         reading ones, and nothing is saved) */
      var noEar = !ex.big && ex.autoSay && m.voice && m.phase !== "fb" && r.h >= (m.earKey ? 44 : 40) && T.noAudio;
      promptCard(s, r, ex.big, noEar ? "" : T.hearWord, hear, readPrompt ? ex.py : undefined);
      if (ex.autoSay) out.push({ id: "hear", r: r });
      if (noEar) out.push({ id: "noaudio", r: noAudioKey(s, r, T, !!m.earKey) });
      var gy = a.y + a.h - gridH;
      opts.forEach(function (o, j) {
        var b = { x: a.x + (j % 2) * (half + gap), y: gy + Math.floor(j / 2) * (bh + gap), w: half, h: bh };
        var st = { scale: keyScaleAt(s, o.text || "", half, bh, s2), focus: focusOn(m, "opt" + j) };
        if (m.phase === "fb") { if (j === ex.answer) st.right = true; else if (j === m.sel) st.wrong = true; }
        s.choice(b, o.text, st);
        out.push({ id: "opt" + j, r: b });
      });
      if (focusOn(m, "hear")) s.corners(r);
      return finish(s, m, T, out);
    }

    /* two columns to pair up; a pair found turns into a dithered blank, a wrong one is struck out for a moment.
       The longer side sets the rows, and each row shrinks (to 14 px) so a six-pair board still fits. */
    /* m.ex: { left: [{text}], right: [{text}] }, m.matched {L0: true...}, m.wrong, m.selL / m.selR, m.scroll.
       A pair's two keys share a row. A text too long for one line takes two on a taller row, and a board taller than
       the screen scrolls by m.scroll (owner, 2026-11-30: a phrase cut with "..." was worse than a scroll). Returns the
       targets, with .scrollMax (0 when it fits) and .rows ([{y, h}] on the unscrolled board, for a cursor to bring a
       row into view). */
    function match(s, m, T) {
      T = words(T);
      var ex = m.ex || {}, left = ex.left || [], right = ex.right || [];
      var out = [], n = Math.max(left.length, right.length), look = lookOf(ex), s2 = scale2At(look);
      s.clear();
      /* m.boardFit (0.5.0): the board takes the body's height, and the answer bar's room only while it shows */
      var a = body(s, false, !!(m.boardFit && m.phase !== "fb"));
      a.y += 17; a.h -= 17;
      var cap = m.boardFit ? 56 : 44, gap = 6, bw = Math.floor((a.w - 10) / 2);
      var fit = function (g) { return Math.min(cap, Math.max(1, Math.floor((a.h - g * Math.max(0, n - 1)) / Math.max(1, n)))); };
      var bh = fit(gap);
      /* six pairs on the smallest screen: narrower gaps give the keys back the rows a line of text needs */
      if (bh < 19) { gap = 3; bh = Math.max(19, fit(gap)); }
      /* the two columns share the width by need: a long word ("cheeseburger") takes what the short Chinese side can
         spare, so a key breaks between words, never inside one (owner's audit, 2026-11-30) */
      var longest = function (list) {
        var most = 0;
        list.forEach(function (o) { String((o && o.text) || "").split(/\s+/).forEach(function (wd) { most = Math.max(most, s.measure(wd, 1)); }); });
        return most + 10;
      };
      var widths = [bw, bw], room = a.w - 6, needL = longest(left), needR = longest(right);
      if (needL > bw && needL + needR <= room) widths = [needL, room - needL];
      else if (needR > bw && needL + needR <= room) widths = [room - needR, needR];
      /* a key holds two lines; a third would be dropped without a mark, so the fit guard hears of it when drawn */
      var linesOf = function (o, c, drawn) {
        var all = s.wrap((o && o.text) || "", widths[c] - 8, 1);
        if (drawn && all.length > 2 && s.fitLost) s.fitLost(all.slice(2).join(" "), "no room");
        return all.slice(0, 2);
      };
      var rows = [], y = 0, i;
      for (i = 0; i < n; i++) {
        var two = linesOf(left[i], 0).length > 1 || linesOf(right[i], 1).length > 1;
        rows.push({ y: y, h: two ? Math.max(bh, KEY2) : bh });
        y += rows[i].h + gap;
      }
      var total = Math.max(0, y - gap);
      /* m.vanish (0.5.0, owner 2026-12-01: "消消乐"): a pair found flashes, bursts and leaves the board, and the keys
         under it in each column float up to close the gap, so a long board gets shorter as it is solved instead of
         keeping dead cells to scroll past. Each column stacks its own keys (a pair no longer shares a row once the
         columns have lost different rows); m.pop {id: ms since that key was matched} drives the flash (VANISH_POP)
         and the slide (VANISH_SLIDE). The board keeps the top it had when full, so the first keys do not jump. */
      var slots = null, full = total;
      if (m.vanish) {
        slots = {};
        var pop = m.pop || {}, colH = [0, 0];
        full = 0;
        ["L", "R"].forEach(function (side, c) {
          var list = c ? right : left, yy = 0, fy = 0;
          list.forEach(function (o, k) {
            var id = side + k, h = linesOf(o, c).length > 1 ? Math.max(bh, KEY2) : bh, take = h, age = pop[id];
            if (m.matched && m.matched[id]) {
              if (age === undefined || age >= VANISH_POP + VANISH_SLIDE) take = 0;
              else if (age > VANISH_POP) { var e = (age - VANISH_POP) / VANISH_SLIDE; take = Math.round(h * (1 - e * (2 - e))); }
            }
            slots[id] = { y: yy, h: h, take: take, age: age };
            if (take) yy += take + Math.round(gap * take / h);
            fy += h + gap;
          });
          colH[c] = Math.max(0, yy - gap);
          full = Math.max(full, fy - gap);
        });
        total = Math.max(colH[0], colH[1]);
      }
      var scrollMax = Math.max(0, total - a.h);
      var sc = Math.max(0, Math.min(scrollMax, Math.round(m.scroll || 0)));
      var y0 = a.y + (scrollMax ? -sc : Math.max(0, Math.floor((a.h - full) / 2)));
      ["L", "R"].forEach(function (side, c) {
        var list = c ? right : left;
        list.forEach(function (o, i) {
          var bwc = widths[c], row = slots ? slots[side + i] : rows[i], id = side + i;
          var b = { x: a.x + (c ? a.w - widths[1] : 0), y: y0 + row.y, w: bwc, h: row.h };
          if (b.y + b.h <= a.y || b.y >= a.y + a.h) return;
          var done = m.matched && m.matched[id];
          if (slots && done) {
            /* a vanishing key draws only its flash and burst; once sliding, its shrinking slot stays paper */
            if (row.age !== undefined && row.age < VANISH_POP && row.take) vanishKey(s, b, o, c, row.age);
            return;
          }
          var lines = linesOf(o, c, true);
          if (b.h < KEY2) lines = [s.clip(o.text || "", bwc - 8, 1)];
          var st = { scale: lines.length === 1 ? keyScaleAt(s, o.text || "", bwc, b.h, s2) : 1, focus: focusOn(m, id), lines: lines,
            partial: b.y < a.y || b.y + b.h > a.y + a.h };
          if (done) st.off = true;
          else if (m.wrong && m.wrong[id]) st.wrong = true;
          else if (m.selL === i && !c || m.selR === i && c) st.primary = true;
          s.choice(b, done ? "" : o.text, st);
          /* with m.boardFit (0.5.0) a key partly scrolled out answers a tap on the part in view (owner, 2026-12-02: a half-shown cell did
             nothing on the iPhone); the app then scrolls its row fully into view. A sliver under 8 rows is not a
             target, so a tap on the rule at the board's edge does not pick it. */
          var vy0 = Math.max(b.y, a.y), vy1 = Math.min(b.y + b.h, a.y + a.h);
          if (!m.boardFit) { if (!done && b.y >= a.y && b.y + b.h <= a.y + a.h) out.push({ id: id, r: b }); }
          else if (!done && vy1 - vy0 >= Math.min(8, b.h)) out.push({ id: id, r: { x: b.x, y: vy0, w: b.w, h: vy1 - vy0 }, partial: vy1 - vy0 < b.h });
        });
      });
      /* the flash and burst of a key leaving the board: first the found key on its "right" face, then its frame
         shrinking to the middle while four sparks fly out of the corners */
      function vanishKey(s, b, o, c, age) {
        var half = VANISH_POP / 2;
        if (age < half) { s.choice(b, o.text, { right: true, lines: linesOf(o, c, true), scale: 1 }); return; }
        var p = (age - half) / half, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        var hw = Math.max(1, Math.round(b.w / 2 * (1 - p))), hh = Math.max(1, Math.round(b.h / 2 * (1 - p)));
        s.rect(Math.round(cx - hw), Math.round(cy - hh), hw * 2, 1, s.INK);
        s.rect(Math.round(cx - hw), Math.round(cy + hh) - 1, hw * 2, 1, s.INK);
        s.rect(Math.round(cx - hw), Math.round(cy - hh), 1, hh * 2, s.INK);
        s.rect(Math.round(cx + hw) - 1, Math.round(cy - hh), 1, hh * 2, s.INK);
        var fly = Math.round(4 + 10 * p);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) {
          var x = Math.round(cx + d[0] * (hw + fly)), yy = Math.round(cy + d[1] * (hh + fly / 2));
          if (yy >= a.y && yy + 2 <= a.y + a.h) s.rect(x - 1, yy - 1, 2, 2, p < 0.5 ? s.INK : s.DARK);
        });
      }
      /* the top bar and the ask line over keys scrolled up under them, and paper under the board */
      if (scrollMax) {
        s.cover(0, 0, s.W, a.y); s.rect(0, 0, s.W, a.y, s.PAPER);
        s.cover(0, a.y + a.h, s.W, s.H - a.y - a.h); s.rect(0, a.y + a.h, s.W, s.H - a.y - a.h, s.PAPER);
        /* a thin rule where the board goes on, above or below */
        if (sc > 0) s.rect(a.x, a.y - 2, a.w, 1, s.MID);
        if (sc < scrollMax) s.rect(a.x, a.y + a.h + 1, a.w, 1, s.MID);
        /* more below: a small chevron at the board's foot until the last row is in view (m.boardFit's board) */
        if (m.boardFit && sc < scrollMax) {
          var mx = a.x + Math.floor(a.w / 2), my = a.y + a.h - 8, k;
          s.cover(mx - 7, my, 15, 9); s.rect(mx - 7, my, 15, 9, s.PAPER);
          for (k = 0; k < 4; k++) s.rect(mx - 4 + k, my + 1 + k, 9 - 2 * k, 1, s.DARK);
        }
      }
      topBar(s, m, out);
      s.fitBox({ x: a.x, y: a.y - 17, w: a.w, h: 17 });
      ask(s, { x: a.x, y: a.y - 17, w: a.w }, T.askMatch);
      /* the quit key first, as the other views list it */
      if (!m.noQuit) out.unshift(out.pop());
      var res = finish(s, m, T, out);
      res.scrollMax = scrollMax;
      res.rows = rows.map(function (r) { return { y: r.y, h: r.h }; });
      /* with m.vanish the columns stack apart: where each key sits now, by id, for a cursor or a tap to scroll to */
      if (slots) { res.slots = {}; for (var sid in slots) if (has(slots, sid)) res.slots[sid] = { y: slots[sid].y, h: slots[sid].h }; }
      res.view = a.h;
      return res;
    }

    /* a sentence's tiles, the answer line, the bank and the check key.
       m.ex: { tiles: [word...], seq: [word in the right order...], zh, en, hint, romaji, say, look },
       m.placed: [tile indices]. ex.look (see the header) may draw kana's build screen instead (buildTiles), keep the
       ask line on a tall screen (buildAsk) and pick the prompt by the UI's language with the romaji (buildLang). */
    function build(s, m, T) {
      T = words(T);
      var out = [], ex = m.ex || {}, placed = m.placed || [], col = s.column(), look = lookOf(ex);
      var seq = (ex.seq || ex.chars || []).map(String), tiles = (ex.tiles || []).map(String);
      var tilesPy = Array.isArray(ex.tilesPy) ? ex.tilesPy : [], twoLine = anyPy(tilesPy);
      s.clear();
      topBar(s, m, out);
      var a = body(s, true), key = { x: col.x, y: s.H - s.bottomGap() - 22, w: col.w, h: 22 };
      var lang = !!look.buildLang;
      /* the prompt: without buildLang the sentence to build is asked in Chinese in both UIs (the English is the
         answer) and the small line is ex.hint; buildLang names the meaning by the UI's language and puts the romaji
         under it, as kana does */
      var meaning = lang ? (ex.zh ? (T.lang === "en" ? ex.en : ex.zh) || "" : "") : (ex.zh || "");
      var small = lang ? (meaning ? ex.romaji || "" : "") : (ex.hint || "");
      var big = meaning || (lang ? ex.romaji : ex.big) || "";
      /* the line asking for the sentence, on a screen tall enough to give it 17 rows (kana's rule) */
      if (look.buildAsk && s.H >= 220) { a.y += ask(s, a, (ex.zh ? T.askBuild : T.askSeq) || ""); a.h -= 17; }
      if (look.buildTiles && !twoLine) return buildEven(s, m, T, out, a, key, seq, tiles, placed, meaning, small, big);
      var gap = 3, join = twoLine && ex.join === "" ? 0 : gap, k = s.H >= 280 ? 2 : 1;
      var minH = twoLine ? s.READ.hanzi + s.READ.py : 13 * k + 4;
      var th0 = twoLine ? s.READ.hanzi + s.READ.py + 7 : 13 * k + (s.H >= 220 ? 12 : 8), th = th0;
      var bodyH = a.h;
      /* the answer line is laid out for the whole sentence, so the prompt card above it keeps its height while tiles
         are placed (owner, 2026-12-01: the card grew with the first word); the placed words are drawn in it */
      var lineLabels = seq.length ? seq : tiles, linePys = twoLine && !seq.length ? tilesPy : [];
      var placedLabels = placed.map(function (i) { return tiles[i] === undefined ? "" : tiles[i]; });
      var placedPys = placed.map(function (i) { return tilesPy[i] === undefined ? "" : tilesPy[i]; });
      var line, bank, put, pad = 10;
      function layout() {
        line = tilesOf(s, lineLabels, { x: a.x, y: 0, w: a.w }, join, th, pad, linePys);
        bank = tilesOf(s, tiles, { x: a.x, y: 0, w: a.w }, gap, th, pad, tilesPy);
        put = tilesOf(s, placedLabels, { x: a.x, y: 0, w: a.w }, join, th, pad, placedPys);
      }
      function rowsNow() { return (twoLine ? Math.max(line.rows, put.rows) : line.rows) + bank.rows; }
      function fits(h) { return rowsNow() * (th + gap) + 6 <= h; }
      /* a two-line tile needs its reading whole: squeeze the side padding before letting rows fall off the body; the
         body holds a card (22 rows and its 6) or, failing that, the one-line prompt above the tiles */
      var PADS = twoLine ? [10, 8, 6, 4] : [10], pi;
      function acceptable() {
        var need0 = rowsNow() * (th + gap) + 6;
        if (!big) return need0 <= bodyH;
        if (need0 + 6 + 22 <= bodyH) return true;
        return 16 + (rowsNow() - 1) * (th + gap) + 6 + th <= bodyH;
      }
      for (pi = 0; pi < PADS.length; pi++) {
        pad = PADS[pi]; th = th0; layout();
        for (;;) {
          if ((twoLine ? acceptable() : fits(bodyH)) || th <= minH) break;
          th = Math.max(minH, th - 2); layout();
        }
        if (!twoLine || acceptable()) break;
      }
      var rowH = th + gap, need = rowsNow() * rowH + 6;
      var cardH = Math.max(0, Math.min(s.H >= 280 ? 84 : 64, bodyH - need - 6));
      /* a card too short for a two-row sentence gives way to the prompt lines over the tiles, which wrap */
      if (cardH < 22 || (cardH < 34 && big && !(meaning && small) && s.measure(big, 1) > a.w - 12)) cardH = 0;
      var y = a.y;
      if (cardH) {
        bigCard(s, { x: a.x, y: y, w: a.w, h: cardH }, big, meaning ? small : "", false);
        y += cardH + 6;
      } else if (big) {
        /* no room for the card (six or seven tiles on the smallest screen): the prompt still shows, as one line over
           the tiles, and the tiles shrink for it. Without it the learner had no idea which sentence to build. */
        /* a prompt wider than the screen takes two rows, never an ellipsis */
        var bigLines = s.measure(big, 1) <= a.w ? [big] : s.wrap(big, a.w, 1).slice(0, 2), bigH = 16 + 13 * (bigLines.length - 1);
        if (!twoLine) {
          th = th0; layout();
          for (;;) { if (fits(bodyH - bigH) || th <= minH) break; th = Math.max(minH, th - 2); layout(); }
          rowH = th + gap;
        }
        bigLines.forEach(function (l, i) { s.text(s.clip(l, a.w, 1), a.x, y + 1 + i * 13, s.INK, 1); });
        y += bigH;
      }
      var bottom = twoLine ? a.y + bodyH : a.y + a.h;
      /* the answer line: what was placed, on ruled slots (more rows only if extra words overflow the sentence's) */
      var lineRows = Math.max(line.rows, put.rows);
      s.rect(a.x, y + lineRows * rowH, a.w, 1, s.INK);
      placed.forEach(function (ti, i) {
        var sr = put.rects[i];
        if (!sr) return;
        var r = { x: sr.x, y: y + sr.y, w: sr.w, h: sr.h };
        var st = { focus: focusOn(m, "slot" + i) };
        /* a right sentence is told once, by the answer bar's tick: a tick on every word filled the screen (owner,
           2026-11-30). A wrong one strikes only the words out of place. */
        if (m.phase === "fb" && !(m.fb && m.fb.ok) && String(tiles[ti]).toLowerCase() !== String(seq[i] === undefined ? "" : seq[i]).toLowerCase()) st.wrong = true;
        if (twoLine) { st.pad = pad; pyKey(s, r, tiles[ti], tilesPy[ti], st); }
        else s.choice(r, tiles[ti], st);
        if (m.phase !== "fb") out.push({ id: "slot" + i, r: r });
      });
      /* the bank: a used tile leaves its dithered place behind, so the others never move */
      var bankY = y + lineRows * rowH + 6;
      tiles.forEach(function (label, j) {
        var tr = bank.rects[j];
        if (!tr) return;
        var b = { x: tr.x, y: bankY + tr.y, w: tr.w, h: tr.h };
        var used = placed.indexOf(j) >= 0;
        if (twoLine) pyKey(s, b, used ? "" : label, used ? "" : tilesPy[j], { off: used, focus: focusOn(m, "tile" + j), pad: pad });
        else s.button(b, used ? "" : label, { off: used, focus: focusOn(m, "tile" + j) });
        /* a bank taller than the screen keeps the rows that fit: a course keeps its sentences short */
        if (!used && b.y + b.h <= bottom) out.push({ id: "tile" + j, r: b });
      });
      var placedOK = placed.length > 0;
      s.button(key, T.check, { primary: placedOK, off: !placedOK, focus: focusOn(m, "check") });
      if (placedOK) out.push({ id: "check", r: key });
      return finish(s, m, T, out);
    }

    /* kana's build screen (ex.look.buildTiles): every tile the same width and height, worked out from the line's own
       height (16 dots with a 16-dot letter in it), at scale 2 when the screen is wide or tall enough, and the block
       sat a third of the way down the room that is left. A tile the bank cannot show on the screen is drawn but is no
       target, as in the other build; the marks after a check stay lo-learn's (a right sentence carries no ticks). */
    function buildEven(s, m, T, out, a, key, seq, tiles, placed, meaning, small, big) {
      var gap = 3, k = s.W >= 250 || s.H >= 280 ? 2 : 1;
      var lh = s.lineH(tiles.join(""), 1);
      var tw = lh * k + 12 - (lh - 12), th = lh * k + (s.H >= 220 ? 13 : 9) - (lh - 13);
      var perRow = Math.max(1, Math.floor((a.w + gap) / (tw + gap)));
      var bankRows = Math.ceil(tiles.length / perRow);
      var lineRows = Math.max(1, Math.ceil(Math.max(placed.length, seq.length) / perRow));
      var rest = lineRows * (th + gap) + 8 + bankRows * (th + gap) + 6;
      var cardH = Math.max(30, Math.min(s.H >= 280 ? 84 : 64, a.h - rest - 6));
      a.y += Math.max(0, Math.floor((a.h - cardH - 6 - rest) / 3));
      var r = { x: a.x, y: a.y, w: a.w, h: cardH };
      bigCard(s, r, big, meaning ? small : "", false);
      var lineY = r.y + r.h + 6;
      var slots = s.flow(placed.map(function () { return ""; }), { x: a.x, y: lineY, w: a.w }, tw, th, gap);
      s.rect(a.x, lineY + lineRows * (th + gap), a.w, 1, s.INK);
      placed.forEach(function (ti, i) {
        var sr = slots[i];
        if (!sr) return;
        var st = { focus: focusOn(m, "slot" + i), scale: k };
        if (m.phase === "fb" && !(m.fb && m.fb.ok) && String(tiles[ti]).toLowerCase() !== String(seq[i] === undefined ? "" : seq[i]).toLowerCase()) st.wrong = true;
        s.choice(sr, tiles[ti], st);
        if (m.phase !== "fb") out.push({ id: "slot" + i, r: sr });
      });
      var bankY = lineY + lineRows * (th + gap) + 6, bank = s.flow(tiles, { x: a.x, y: bankY, w: a.w }, tw, th, gap);
      tiles.forEach(function (label, j) {
        var b = bank[j];
        if (!b) return;
        var used = placed.indexOf(j) >= 0;
        s.choice(b, used ? "" : label, { off: used, scale: k, focus: focusOn(m, "tile" + j) });
        if (!used && b.y + b.h <= a.y + a.h) out.push({ id: "tile" + j, r: b });
      });
      var placedOK = placed.length > 0;
      s.button(key, T.check, { primary: placedOK, off: !placedOK, focus: focusOn(m, "check") });
      if (placedOK) out.push({ id: "check", r: key });
      return finish(s, m, T, out);
    }

    /* the end of a lesson or review: a title, three numbers, the week and a continue key.
       m.end: { title, sub, stats: [[label, value] x3], week: [7 flags], weekLabels: [7], goal } */
    function done(s, m, T) {
      T = words(T);
      var out = [], e = m.end || {}, col = s.column();
      s.clear();
      var y = Math.max(6, Math.floor((s.H - 176) / 3));
      s.center(e.title || "", col.x, col.w, y, s.INK, 2); y += 30;
      if (e.sub) { s.center(s.clip(e.sub, col.w, 1), col.x, col.w, y, s.DARK, 1); y += 20; }
      var bw = Math.floor((col.w - 8) / 3), bh = s.H >= 240 ? 48 : 38;
      (e.stats || []).forEach(function (st, i) { s.stat({ x: col.x + i * (bw + 4), y: y, w: bw, h: bh }, st[0], st[1]); });
      y += bh + 8;
      var cw = Math.min(14, Math.floor((col.w - 12) / 7)), ww = 7 * (cw + 2) - 2;
      s.week(col.x + Math.floor((col.w - ww) / 2), y, e.week || [], e.weekLabels || [], cw); y += cw + 8;
      s.fitBox({ x: col.x, y: y, w: col.w, h: 13 });
      if (e.goal) s.center(s.clip(e.goal, col.w, 1), col.x, col.w, y, s.INK, 1);
      var key = { x: col.x, y: s.H - s.bottomGap() - 22, w: col.w, h: 22 };
      s.button(key, T.next, { primary: true, focus: focusOn(m, "next") });
      out.push({ id: "next", r: key }, { id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
      return out;
    }

    /* the path: the lessons as stones on a winding road, unit by unit, scrolled by m.scroll.
       m.path: { tabs: [{ id, label, on, dot }], foot, review: { n, label }, units: [{ name, lessons: [{ n, label, state: "done" | "now" | "open" | "lock" }] }] },
       m.blink: the current stone's tag shows on even ticks. Returns { targets, height (the road's full height), nowY (the current stone's place on it), view (the height shown) }. */
    function path(s, m, T) {
      T = words(T);
      var out = [], p = m.path || {}, col = s.column(), head = 24, foot = 24, cx = col.x + Math.floor(col.w / 2);
      var nowY = 0, y = head + 6 - (m.scroll || 0), sway = [0, -26, 0, 26], stoneW = 30, stoneH = 26, step = 34, i = 0;
      s.clear();
      (p.units || []).forEach(function (u) {
        /* the unit's sign across the road */
        s.rect(col.x, y + 4, col.w, 1, s.MID);
        var nw = s.measure(u.name, 1) + 10;
        s.rect(cx - Math.floor(nw / 2), y, nw, 15, s.PAPER);
        s.fitBox({ x: col.x, y: y, w: col.w, h: 15 });
        s.center(u.name, col.x, col.w, y + 1, s.DARK, 1);
        y += 22;
        u.lessons.forEach(function (l) {
          var x = cx + sway[i % 4] - Math.floor(stoneW / 2), r = { x: x, y: y, w: stoneW, h: stoneH };
          /* the dotted road to the next stone */
          var nx = cx + sway[(i + 1) % 4];
          for (var t = 3; t < 8; t++) s.dot(Math.round(cx + sway[i % 4] + (nx - cx - sway[i % 4]) * t / 10), y + stoneH + Math.round((step - stoneH) * t / 10) - 1, s.DARK);
          s.fitBox(r);
          if (l.state === "lock") { s.frame(r.x, r.y, r.w, r.h - 2, s.MID); s.dither(r.x + 1, r.y + 1, r.w - 2, r.h - 4, s.MID); s.center(l.label, r.x, r.w, r.y + 6, s.MID, 1); }
          else if (l.state === "now") {
            nowY = y + (m.scroll || 0) - head;
            s.button(r, l.label, { focus: true });
            var tag = T.start || "START", tw = s.measure(tag, 1) + 8, tx = sway[i % 4] > 0 ? r.x - tw - 6 : r.x + r.w + 6;
            if (m.blink) { s.rect(tx, r.y + 4, tw, 16, s.INK); s.fitBox({ x: tx, y: r.y + 4, w: tw, h: 16 }); s.text(tag, tx + 4, r.y + 6, s.PAPER, 1); }
          } else s.button(r, l.label, { primary: true, focus: focusOn(m, "n" + l.n) });
          /* only a stone wholly on the road is a target: a partly hidden one could sit off the screen */
          if (r.y >= head && r.y + r.h <= s.H - foot) out.push({ id: "n" + l.n, r: r });
          y += step; i++;
        });
        y += 6;
      });
      var height = y + (m.scroll || 0) - head + foot;
      /* stones scrolled under the bands hide there, and keep their fine letters where they show */
      s.cover(0, 0, s.W, head); s.cover(0, s.H - foot, s.W, foot);
      /* the bands over the road: the back key and the tabs on top, today's goal and the streak below */
      s.rect(0, 0, s.W, head, s.INK);
      var back = { x: col.x, y: 1, w: 26, h: 22 };
      s.icon("back", back.x + 4, back.y + 6, s.PAPER);
      /* the tabs share the room right of the back key, however many the app gives */
      var tabList = p.tabs || [], tw2 = Math.max(8, Math.floor((col.w - 30 - 2 * Math.max(0, tabList.length - 1)) / Math.max(1, tabList.length))), tabs = [];
      tabList.forEach(function (t, k) {
        var r = { x: col.x + 30 + k * (tw2 + 2), y: 2, w: tw2, h: head - 2 };
        if (r.x + r.w > s.W) return;    /* more tabs than the band holds: the rest are not drawn */
        s.fitBox(r);
        if (t.on) { s.rect(r.x, r.y, r.w, r.h, s.PAPER); s.center(s.clip(t.label, r.w - 4, 1), r.x, r.w, 6, s.INK, 1); }
        else {
          s.frame(r.x, r.y + 1, r.w, r.h - 3, s.MID);
          if (focusOn(m, t.id)) s.frame(r.x + 1, r.y + 2, r.w - 2, r.h - 5, s.PAPER);
          s.center(s.clip(t.label, r.w - 4, 1), r.x, r.w, 6, s.PAPER, 1);
          tabs.push({ id: t.id, r: r, skip: true });
        }
        /* something due in that tab: a small square in its corner */
        if (t.dot) s.rect(r.x + r.w - 5, r.y + 3, 3, 3, t.on ? s.INK : s.PAPER);
      });
      out.unshift.apply(out, [{ id: "back", r: back, skip: true }].concat(tabs));
      s.rect(0, s.H - foot, s.W, foot, s.DARK);
      /* the review key at the right of the bottom band, faint when nothing is due; today's goal and the streak beside it */
      var review = p.review || {}, rlabel = String(review.label || "");
      var rw = rlabel ? s.measure(rlabel, 1) + 12 : 12, rr = { x: col.x + col.w - rw, y: s.H - foot + 2, w: rw, h: foot - 3 };
      s.fitBox(rr);
      if (review.n && rlabel) { s.rect(rr.x, rr.y, rr.w, rr.h, s.PAPER); s.center(rlabel, rr.x, rr.w, rr.y + 4, s.INK, 1); }
      else if (rlabel) s.center(rlabel, rr.x, rr.w, rr.y + 4, s.MID, 1);
      if (review.n && rlabel) out.push({ id: "review", r: rr });
      s.fitBox({ x: col.x, y: s.H - foot + 6, w: Math.max(1, col.w - rw - 4), h: 13 });
      s.text(s.clip(p.foot || "", col.w - rw - 4, 1), col.x, s.H - foot + 6, s.PAPER, 1);
      return { targets: out, height: height, nowY: nowY, view: s.H - head - foot };
    }

    /* ---------- one lesson's one geometry (0.5.0) ----------
       A scene worked its picture band out line by line, so the picture changed height and the box and keys moved up
       and down between two lines of one lesson. A course now gives the lesson's lines to scenePlan once per screen
       size and passes the answer as m.layout: every line keeps one band, one box and one keys row. A view without
       m.layout draws what it drew before. */

    /* the rows a speech box takes: the name strip (15), the target's lines (13 each, and at least one), the reading's
       (s.READ.py each) and the gloss's (13 each), and the 4 rows under them; a box that holds no sentence at all (the
       learner's turn, before a mistake) is its name strip alone (17) */
    function speechRows(s, read, en, py, zh, nameOnly) {
      if (nameOnly) return 17;
      return 15 + Math.max(13, en.length * (read ? s.READ.hanzi : 13) + py.length * s.READ.py) + zh.length * 13 + 8;
    }

    /* one scene line's box, its keys and the gap between them: {box, keys, gap} and the wrapped lines themselves.
       scene() draws exactly these numbers, so a lesson's layout and its screens cannot drift apart. */
    function sceneParts(s, line, choices) {
      var col = s.column(), l = line || {}, list = choices || [], read = !!l.py;
      var en = read ? s.fineWrap(l.en || "", col.w - 12, s.READ.hanzi).slice(0, 2) : s.wrap(l.en || "", col.w - 12, 1).slice(0, 2);
      var py = read ? s.fineWrap(l.py || "", col.w - 12, s.READ.py).slice(0, 2) : [];
      var zh = list.length ? [] : s.wrap(l.zh || "", col.w - 12, 1).slice(0, 2);
      var keys = list.length ? keysHeight(s, list, col.w, s.H >= 220 ? 22 : 20) : 0;
      var nameOnly = !!(list.length && !en.length && !py.length && !zh.length);
      return { box: speechRows(s, read, en, py, zh, nameOnly), keys: keys, gap: keys ? 6 : 4, en: en, py: py, zh: zh };
    }

    /* the rows one line of a lesson needs: its speech box, its keys and the gap between them */
    function sceneNeed(s, line, choices) {
      var p = sceneParts(s, line, choices);
      return p.box + p.keys + p.gap;
    }

    /* the rows its speech box alone needs: what a lesson's one box is the tallest of */
    function sceneBox(s, line, choices) { return sceneParts(s, line, choices).box; }

    /* a lesson's one geometry for this screen size, from every screen it may draw with scene():
       screens = [{line, choices}] (in any order; see LO-LEARN.md), pic = the scene picture {w, h} or null for a
       lesson without a picture (a reply screen). Returns the m.layout the views take plus where it sits:
         {band, boxH, keysY, keyH}  band: the picture's rows (0 under 24, and 0 with no picture); boxH: the tallest
                                    speech box; keysY: where the keys start; keyH: a one-line key's height
         {top, block}               the block's top row and its height
       band = clamp(body height - (the tallest box + the tallest keys) - 8, 0, pic.h), but never under MINBAND while
       the body has 120 rows (the picture is the lesson); the rows a tall screen still leaves go to the keys first (up
       to 30 each) and then above and below the block alike. A block taller than the body is drawn from the body's top
       and each screen packs itself (scene's own give-way), so `block > body height` tells scene to do that.
       A scene line never shows the answer bar, so the body keeps no room for it. */
    function scenePlan(s, screens, pic) {
      var col = s.column(), a = body(s, false, true), list = Array.isArray(screens) ? screens : [];
      var picH = pic && pic.h ? Math.floor(pic.h) : 0, base = s.H >= 220 ? 22 : 20;
      var minBand = picH ? Math.min(48, picH) : 0;
      var boxH = 17, gap = 0, count = 0, i, b, n, c;
      for (i = 0; i < list.length; i++) {
        b = sceneBox(s, list[i] && list[i].line, list[i] && list[i].choices);
        n = sceneNeed(s, list[i] && list[i].line, list[i] && list[i].choices);
        if (b > boxH) boxH = b;
        if (n - b > gap) gap = n - b;
        c = list[i] && list[i].choices;
        if (c && c.length > count) count = c.length;
      }
      /* the keys' rows with a given one-line height: the tallest stack of them the lesson shows (no gap) */
      function keysRoom(h) {
        var most = 0, j, ch;
        for (j = 0; j < list.length; j++) {
          ch = list[j] && list[j].choices;
          if (ch && ch.length) most = Math.max(most, keysHeight(s, ch, col.w, h));
        }
        return most;
      }
      /* the picture never goes while the body has room for it: at least MINBAND rows, whatever the lines need (the
         screens that do not fit under it give way instead, in scene's own order) */
      var band = 0;
      if (picH) {
        band = Math.min(picH, Math.max(0, a.h - boxH - gap - 8));
        /* the picture keeps MINBAND rows only while every line still fits whole under it: words are never cut to
           keep a picture (owner, 2026-12-02), so a lesson too long for the smallest stage gets a thinner band for
           all its lines, or none */
        if (a.h >= 120 && band < minBand && minBand + 1 + boxH + gap <= a.h) band = minBand;
        /* a band thinner than MINBAND is a sliver of the picture with the speech box on the faces (owner, 2026-12-02:
           "the picture is covered by the dialogue box"): the whole picture, a crop of at least MINBAND rows, or none */
        if (band < minBand) band = 0;
      }
      var keyH = base, room = a.h - (band + (band ? 1 : 0) + boxH + gap);
      if (room > 0 && count) keyH = Math.min(30, base + Math.floor(room / count));
      var keysHigh = keysRoom(keyH), block = band + (band ? 1 : 0) + boxH + 6 + keysHigh;
      var top = a.y + Math.max(0, Math.floor((a.h - block) / 2));
      return {
        band: band, boxH: boxH, keyH: keyH,
        keysY: top + band + (band ? 1 : 0) + boxH + 6,
        top: top, block: block
      };
    }

    /* a scene: the picture band on top (cropped from the middle when the screen is short), the speech box under
       it, and the learner's option keys under that when m.choices is set.
       m: { pic: {w, h, px}, line: {name, en, zh}, choices: [{text}], voice, total, done, phase, fb, focus, keys, dialog }
       m.layout (0.5.0, from scenePlan) fixes the band, the box and where the keys start for the whole lesson. */
    function scene(s, m, T) {
      T = words(T);
      var out = [], col = s.column(), line = m.line || {}, choices = m.choices || [], pic = m.pic;
      var read = !!line.py, lay = isObj(m.layout) ? m.layout : null;
      s.clear();
      topBar(s, m, out);
      var a = lay ? body(s, false, !(m.phase === "fb")) : body(s, false), gap = 4, baseH = lay && isFinite(lay.keyH) ? Math.max(s.H >= 220 ? 22 : 20, Math.min(30, Math.round(lay.keyH))) : (s.H >= 220 ? 22 : 20);
      var parts = sceneParts(s, line, choices);
      var keysH = choices.length ? keysHeight(s, choices, col.w, baseH) : 0;
      var en = parts.en, py = parts.py, zh = parts.zh, bh = parts.box;
      var need = bh + keysH + parts.gap;
      var band = 0, picH = pic && pic.h ? pic.h : 0, y = a.y, keysTop = a.y + a.h - keysH, keysArea = keysH;
      if (lay) {
        /* the lesson's own band, box and keys row. The box's text sits at the top of it; the learner's turn with no
           hint yet is its name strip alone (17 rows) at the same top, the paper under it. Every screen of the lesson
           that cannot fit under the band gives way in the old order (the gloss line, then the target to one line,
           then the keys), never the picture. */
        band = picH ? Math.min(picH, Math.max(0, Math.round(lay.band || 0))) : 0;
        if (band < Math.min(48, picH)) band = 0;
        var planBox = Math.max(17, Math.round(lay.boxH || 0));
        var strip = !!(choices.length && !en.length && !py.length && !zh.length);
        keysTop = isFinite(lay.keysY) ? Math.round(lay.keysY) : a.y + a.h - keysH;
        y = Math.max(a.y + (band ? band + 1 : 0), keysTop - 6 - planBox);
        bh = strip ? 17 : planBox;
        /* the lesson's one geometry gives the picture up for its tallest line; this screen's own line and keys may
           still leave it room (owner 2026-12-02: "I can't see the picture, there is space enough"). Then it packs
           itself: its own box, a band of at least 48 rows, the keys under it, the whole block in the middle, and
           the "tap to go on" row and the lesson's name under the box (45 rows) kept on the screen. */
        var ownBand = 0, tail = (!choices.length && s.H >= 250) ? 45 : 0;
        if (!band && picH) {
          ownBand = Math.min(picH, Math.max(0, a.h - (strip ? 17 : parts.box) - keysH - (keysH ? 6 : parts.gap) - 8 - tail));
          if (ownBand >= Math.min(48, picH)) { band = ownBand; bh = strip ? 17 : parts.box; }
          else ownBand = 0;
        }
        if (ownBand) {
          var ownH = band + 1 + bh + (keysH ? 6 : 0) + keysH + tail;
          y = a.y + Math.max(0, Math.round((a.h - ownH) / 2)) + band + 1;
          keysTop = y + bh + 6;
          keysArea = Math.max(1, Math.min(keysH, a.y + a.h - keysTop));
        } else if (lay.block > a.h) {
          /* the lesson's own block is taller than the body: this screen packs itself under the band */
          bh = strip ? 17 : Math.min(planBox, speechRows(s, read, en, py, zh, false));
          keysTop = y + bh + 6;
          if (bh + 6 + keysH > a.y + a.h - y) {
            if (zh.length) { zh = []; bh = Math.min(planBox, speechRows(s, read, en, py, zh, false)); }
            if (bh + 6 + keysH > a.y + a.h - y && en.length > 1) { en = en.slice(0, 1); bh = Math.min(planBox, speechRows(s, read, en, py, zh, false)); }
            keysTop = y + bh + 6;
          }
        }
        keysArea = Math.max(1, Math.min(keysH, a.y + a.h - keysTop));
      } else {
        /* make room in order: the gloss line, then the target to one line, then the keys share what is left */
        if (need > a.h && zh.length) { zh = []; bh = speechRows(s, read, en, py, zh, choices.length && !en.length && !py.length); need = bh + keysH + 6; }
        if (need > a.h && en.length > 1) { en = en.slice(0, 1); bh = speechRows(s, read, en, py, zh, choices.length && !en.length && !py.length); need = bh + keysH + 6; }
        if (need > a.h && keysH) { keysH = Math.max(14, a.h - bh - 4); need = bh + keysH + 4; }
        if (picH) { band = Math.min(picH, Math.max(0, a.h - need - 8)); if (band < 24) band = 0; }
        if (band) y += band + 1;
        keysTop = a.y + a.h - keysH; keysArea = keysH;
      }
      if (lay && band && band < Math.min(48, picH) && s.fitLost) s.fitLost("picture band " + band + " rows", "no room");
      if (band) {
        /* a short band keeps the upper part, where the faces are, or centres on pic.fy when the scene names a row */
        var cy = typeof pic.fy === "number" ? Math.round(pic.fy - band / 2) : Math.floor((picH - band) / 3);
        s.image(Math.floor((s.W - pic.w) / 2), y - band - 1, pic, { y: Math.max(0, Math.min(picH - band, cy)), h: band });
        s.rect(0, y - 1, s.W, 1, s.INK);
      }
      var br = { x: col.x, y: y, w: col.w, h: lay ? bh : Math.min(bh, Math.max(17, a.y + a.h - y - keysH - (keysH ? 6 : 0))) };
      speechBox(s, br, line, en, py, zh, m.voice);
      if (!choices.length) out.push({ id: "next", r: br });
      if (m.voice) out.push({ id: "hear", r: { x: br.x + br.w - 18, y: br.y + (line.name ? 2 : 4), w: 15, h: 13 } });
      drawChoices(s, m, choices, columnKeys(s, choices, { x: col.x, y: keysTop, w: col.w, h: keysArea }, gap, baseH, m.answer), out, m.answer);
      /* a line to go on from: the speech box and, last, a tap anywhere else on the screen */
      if (!choices.length) out.push({ id: "anywhere", r: { x: 0, y: 0, w: s.W, h: s.H }, skip: true });
      return finish(s, m, T, out);
    }

    /* another's line in a speech box, the learner's three replies under it.
       m: { line: {name, en, zh, py?}, choices: [{text, py?}], voice, total, done, phase, fb, answer, sel, focus, keys, dialog }
       m.layout (0.5.0, from scenePlan with no picture) fixes the box and where the keys start for the whole lesson. */
    function reply(s, m, T) {
      T = words(T);
      var out = [], col = s.column(), line = m.line || {}, choices = m.choices || [];
      var read = !!line.py, lay = isObj(m.layout) ? m.layout : null;
      s.clear();
      topBar(s, m, out);
      var a = lay ? body(s, false, !(m.phase === "fb")) : body(s, false), gap = 4, baseH = lay && isFinite(lay.keyH) ? Math.max(s.H >= 220 ? 22 : 20, Math.min(30, Math.round(lay.keyH))) : (s.H >= 220 ? 22 : 20);
      var keysH = choices.length ? keysHeight(s, choices, col.w, baseH) : 0;
      var en = read ? s.fineWrap(line.en || "", col.w - 12, s.READ.hanzi).slice(0, 2) : s.wrap(line.en || "", col.w - 12, 1).slice(0, 2);
      var py = read ? s.fineWrap(line.py || "", col.w - 12, s.READ.py).slice(0, 2) : [];
      var zh = s.wrap(line.zh || "", col.w - 12, 1).slice(0, 2);
      var bh = speechRows(s, read, en, py, zh, false), y = a.y, keysTop = a.y + a.h - keysH, keysArea = keysH;
      if (lay) {
        var planBox = Math.max(17, Math.round(lay.boxH || 0));
        keysTop = isFinite(lay.keysY) ? Math.round(lay.keysY) : keysTop;
        y = Math.max(a.y, keysTop - 6 - planBox);
        bh = planBox;
        if (lay.block > a.h) {
          /* the lesson's block is taller than the body: this screen packs itself and gives way, as scene does */
          bh = Math.min(planBox, speechRows(s, read, en, py, zh, false));
          keysTop = y + bh + 6;
          if (bh + 6 + keysH > a.y + a.h - y) {
            if (zh.length) { zh = []; bh = Math.min(planBox, speechRows(s, read, en, py, zh, false)); }
            if (bh + 6 + keysH > a.y + a.h - y && en.length > 1) { en = en.slice(0, 1); bh = Math.min(planBox, speechRows(s, read, en, py, zh, false)); }
            keysTop = y + bh + 6;
          }
        }
        keysArea = Math.max(1, Math.min(keysH, a.y + a.h - keysTop));
      } else {
        /* the speech box gives way first, then the keys share the rest */
        if (bh + keysH + 6 > a.h && zh.length) { zh = []; bh = speechRows(s, read, en, py, zh, false); }
        if (bh + keysH + 6 > a.h && en.length > 1) { en = en.slice(0, 1); bh = speechRows(s, read, en, py, zh, false); }
        bh = Math.min(bh, Math.max(17, a.h - keysH - 6));
        keysTop = a.y + a.h - keysH; keysArea = keysH;
      }
      var br = { x: col.x, y: y, w: col.w, h: bh };
      speechBox(s, br, line, en, py, zh, m.voice);
      if (m.voice) out.push({ id: "hear", r: { x: br.x + br.w - 18, y: br.y + (line.name ? 2 : 4), w: 15, h: 13 } });
      drawChoices(s, m, choices, columnKeys(s, choices, { x: col.x, y: keysTop, w: col.w, h: keysArea }, gap, baseH, m.answer), out, m.answer);
      return finish(s, m, T, out);
    }

    /* a sentence with 1-2 gaps drawn as ruled blanks and the word tiles under it, then the check key.
       m: { parts: ["Can I get a ", null, ", please?"], tiles: [word...], filled: [tile index or null per gap],
            ask, gapW, total, done, phase, fb, focus, keys, dialog };
       m.tilesPy, parallel to m.tiles, gives each tile its reading (0.5.0). */
    function fill(s, m, T) {
      T = words(T);
      var out = [], col = s.column(), tiles = m.tiles || [], filled = m.filled || [], parts = m.parts || [];
      var tilesPy = Array.isArray(m.tilesPy) ? m.tilesPy : [], twoLine = anyPy(tilesPy);
      s.clear();
      topBar(s, m, out);
      var a = body(s, true), key = { x: col.x, y: s.H - s.bottomGap() - 22, w: col.w, h: 22 };
      var tgap = 3, minTile = twoLine ? s.READ.hanzi + s.READ.py : 14;
      var tileH0 = twoLine ? s.READ.hanzi + s.READ.py + 7 : (s.H >= 220 ? 26 : 20);
      /* the sentence's words and its blanks, wrapped once: no line is ever dropped, so no gap loses its target */
      var gw = isFinite(m.gapW) && m.gapW > 0 ? Math.floor(m.gapW) : Math.min(56, Math.max(32, Math.floor(a.w / 3)));
      gw = Math.max(8, Math.min(a.w - 8, gw));
      var items = [], gaps = 0, p, i;
      for (p = 0; p < parts.length; p++) {
        if (parts[p] === null) { items.push({ gap: gaps, w: gw }); gaps++; continue; }
        var ps = s.pieces(String(parts[p]));
        for (i = 0; i < ps.length; i++) items.push(ps[i]);
      }
      var lines = s.layout(items, a.w, 1);
      /* make room in order: the ask line goes, then the tiles shrink (and the bank drops closer to the key) */
      /* an ask wider than the screen (a course's meaning line) takes two rows, never an ellipsis */
      var askLines = m.ask ? (s.measure(m.ask, 1) <= a.w ? [m.ask] : s.wrap(m.ask, a.w, 1).slice(0, 2)) : [];
      var askH = m.ask ? 17 + 13 * (askLines.length - 1) : 0, tileH = tileH0, bank = null, bankH = 0, bankY = 0, room = 0;
      var place = function () {
        bank = tilesOf(s, tiles.map(String), { x: a.x, y: 0, w: a.w }, tgap, tileH, 10, tilesPy);
        bankH = bank.rows * tileH + (bank.rows ? (bank.rows - 1) * tgap : 0);
        bankY = key.y - 6 - bankH;
        room = bankY - 6 - (a.y + askH);
      };
      place();
      if (lines.length * 18 > room && askH) { askH = 0; place(); if (s.fitLost) s.fitLost(m.ask, "no room"); }
      while (lines.length * 18 > room && tileH > minTile) { tileH -= 2; if (tileH < minTile) tileH = minTile; place(); }
      /* the line height follows the room that is left, so even a long sentence stays above the tiles */
      var lineH = Math.max(1, Math.min(18, Math.floor(room / Math.max(1, lines.length))));
      if (m.ask && askH) askLines.forEach(function (l, i) { s.text(s.clip(l, a.w, 1), a.x, a.y + i * 13, s.DARK, 1); });
      var space = s.measure(" ", 1), gapRects = [], sentenceH = lines.length * lineH;
      var offset = Math.max(0, Math.floor((room - sentenceH) / 3));
      lines.forEach(function (row, li) {
        var cx = a.x, ly = a.y + askH + offset + li * lineH;
        row.forEach(function (it) {
          if (it.sp) cx += space;
          if (it.gap !== undefined) {
            var gr = { x: cx, y: ly, w: it.w, h: lineH };
            var pickIdx = filled[it.gap];
            s.rect(cx, ly + Math.min(14, lineH - 3), it.w - 4, 1, s.INK);
            if (pickIdx !== undefined && pickIdx !== null && tiles[pickIdx] !== undefined) s.text(s.clip(String(tiles[pickIdx]), it.w - 4, 1), cx, ly, s.INK, 1);
            gapRects.push({ id: "gap" + it.gap, r: gr });
          } else s.text(it.t, cx, ly, s.INK, 1);
          cx += it.w;
        });
      });
      gapRects.forEach(function (g) { out.push(g); });
      tiles.forEach(function (label, j) {
        var br = bank.rects[j];
        if (!br) return;
        var b = { x: br.x, y: bankY + br.y, w: br.w, h: br.h };
        var used = filled.indexOf(j) >= 0;
        if (twoLine) pyKey(s, b, used ? "" : String(label), used ? "" : (tilesPy[j] === undefined ? "" : String(tilesPy[j])), { off: used, focus: focusOn(m, "tile" + j) });
        else s.button(b, String(label), { off: used, focus: focusOn(m, "tile" + j) });
        if (!used && b.y >= 0 && b.y + b.h <= s.H) out.push({ id: "tile" + j, r: b });
      });
      var filledAny = filled.some(function (v) { return v !== null && v !== undefined; });
      s.button(key, T.check, { primary: filledAny, off: !filledAny, focus: focusOn(m, "check") });
      if (filledAny) out.push({ id: "check", r: key });
      return finish(s, m, T, out);
    }

    return { BAR: BAR, intro: intro, pick: pick, match: match, build: build, done: done, path: path, scene: scene, reply: reply, fill: fill,
      /* 0.5.0: one lesson's one picture band and speech box */
      sceneNeed: sceneNeed, sceneBox: sceneBox, scenePlan: scenePlan };
  })();

  /* ---------- leaving (0.4.0; runtime 1.9.0, SPEC.md 6.10) ----------
     leave(back, guard): call it whenever the screen changes (it only tells the runtime what changed).
       back: a function while the app has a step back to take (the runtime's ◂ then runs it, as B would), or null on
             the app's top screen, where ◂ closes the app as before.
       guard: the line under "Hold HOME to leave" while a sudden exit would lose progress (a lesson half done), or
             null. Not for a review that keeps each answer, or a finished lesson: nothing is lost there.
     Returns true when the runtime has both (its views may then draw no quit cross: m.noQuit), false on an older
     runtime or outside one, where the app keeps its own cross. */
  var leaving = { fn: null, on: false, guard: null };
  function leaveBack() { if (leaving.fn) leaving.fn(); }
  function leaveSupported() { return typeof PAD !== "undefined" && !!PAD && typeof PAD.guard === "function" && typeof PAD.on === "function"; }
  function leave(back, guard) {
    if (!leaveSupported()) return false;
    leaving.fn = typeof back === "function" ? back : null;
    var want = !!leaving.fn;
    if (want !== leaving.on) { leaving.on = want; if (want) PAD.on("back", leaveBack); else PAD.off("back", leaveBack); }
    var g = typeof guard === "string" ? guard : null;
    if (g !== leaving.guard) { leaving.guard = g; PAD.guard(g); }
    return true;
  }
  leave.supported = leaveSupported;

  return {
    VERSION: VERSION,
    leave: leave,
    /* every character this file draws or measures from its own literals: the word space, the wrapping ellipsis
       and the path's START tag. The app's font block is built from the app's text with this copy left out, so
       tools/lo-game-lib.mjs reads this line and adds these characters to it. */
    GLYPHS: " …START",
    srs: {
      CAP: CAP, WAIT: WAIT, dayKey: dayKey, addDays: addDays, read: readSrs, dueList: dueList,
      applyAnswer: applyAnswer, streakAfter: streakAfter, liveStreak: liveStreak
    },
    progress: {
      GOAL: GOAL, LOG: LOG, next: next, open: open, finishLesson: finishLesson, logDay: logDay,
      goalToday: goalToday, week: week, readProgress: readProgress
    },
    ex: {
      rng: rng, shuffle: shuffle, register: register, make: make, check: check, scored: scored
    },
    ui: ui,
    views: views
  };
})();
if (typeof window !== "undefined") window.LoLearn = LoLearn;
