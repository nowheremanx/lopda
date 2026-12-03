// The walk shared by tests/course-fit.test.mjs and tools/course-atlas.mjs: it opens a lo-course app in sdk/dev.html at a
// given stage and UI language, with every lesson seeded as done, and drives it through every lesson (teach cards, the
// board, every line, one wrong key, the drill, the photo card) and the phrase book, reading the kit's fit guard
// (sdk/lo-learn.js, window.LOLEARN_FIT_DEBUG) on every screen. With shots, it also keeps each new screen as a PNG.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { ROOT } from "./helpers.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };

/* the repo over http on a free port: { base, close } */
export async function serveRepo() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try {
      /* no-store: the walk reloads the same app after every seed, and a cached bundle would test the old one */
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(await readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* the course's stops, read from the app's own data (the trip's numbering, so the stones are n<num>) */
export function stopsOf(app) {
  const dir = "registry/apps/" + app;
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const f of ["sdk/lo-learn.js", "sdk/lo-course.js", dir + "/src/course-data.js", dir + "/src/trip.js"]) {
    vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  const map = ctx.CourseMap || (ctx.LoCourse && ctx.LoCourse.map);
  const units = map.units(ctx.COURSE);
  return map.flat(units, units.map((u) => u.unit).sort((a, b) => a - b)).filter((s) => !s.test);
}

/* the walk itself: installed in the app's frame and run once per app, stage and language */
export function installWalker() {
  window.__courseFit = async function (o) {
    const sleepHere = (ms) => new Promise((r) => setTimeout(r, ms));
    const st = () => window[o.hook].state();
    const tg = () => window[o.hook].targets();
    const out = { shots: [], lastShot: "", screens: 0, lines: 0, problems: [], log: [], stops: 0, photos: 0, cards: 0, board: 0, cuts: 0, drills: 0 };
    let guard = 0;
    /* time runs only when the walk says so: the 400 ms tap guard and the warm-up's go-on timer then cost nothing */
    const realNow = Date.now.bind(Date);
    window.__fitSkew = 0;
    Date.now = () => realNow() + window.__fitSkew;
    const realTimeout = window.setTimeout;
    window.setTimeout = function (fn) { if (typeof fn === "function") fn(); return 0; };
    function boxOf(id) {
      const t = tg().find((x) => x.id === id);
      return t ? t.r : null;
    }
    function tap(id) {
      const r = boxOf(id);
      if (!r) return false;
      window.__fitSkew += 2000;
      const el = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2);
      if (!el) return false;
      const e = { clientX: r.x + r.w / 2, clientY: r.y + r.h / 2, bubbles: true, pointerId: 1 };
      el.dispatchEvent(new PointerEvent("pointerdown", e));
      el.dispatchEvent(new PointerEvent("pointerup", e));
      return true;
    }
    /* a chin key, as the shim delivers it (the app listens to PAD.on("press"), fed by the frame's own keydown) */
    function key(k) {
      window.__fitSkew += 2000;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      document.dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
    }
    function grab(where) {
      const rep = window.LOLEARN_FIT;
      if (!rep) return;
      out.screens++;
      const W = rep.W, H = rep.H;
      /* the atlas keeps each new screen (the board's key-by-key walk only at its start) */
      if (o.shots && !(/ warm board/.test(where) && out.board > 1)) {
        const c = document.querySelector("canvas.learn"), url = c && c.toDataURL("image/png");
        if (url && url !== out.lastShot) { out.shots.push({ where, url }); out.lastShot = url; }
      }
      /* text cut with "…" or left out of a box with no room is lost to the learner: as bad as an overflow */
      /* a wrong answer left out on a short stage is the kit's planned give-way (lo-learn columnKeys): counted, not failed */
      for (const l of rep.lost || []) if (l.why === "dropped") out.dropped = (out.dropped || 0) + 1;
      for (const l of (rep.lost || []).filter((x) => x.why !== "dropped")) out.problems.push({ where, shot: out.shots.length - 1, s: l.s, lost: l.why, screen: [W, H] });
      for (const l of rep.lines) {
        out.lines++;
        const b = l.box || { x: 0, y: 0, w: W, h: H };
        /* a scrolled list draws its off-screen rows and clips them: nothing there is seen, so nothing to judge */
        if (l.x + l.w <= 0 || l.y + l.h <= 0 || l.x >= W || l.y >= H) continue;
        /* a key, card or answer bar drawn over the line, or an icon on it: the learner cannot read it */
        for (const c of rep.covers || []) {
          /* the answer bar rises over the keys once an answer is in: it shows the answer whole itself (lo-learn's design) */
          if (c.kind === "bar") continue;
          if ((rep.covers || []).some((bar) => bar.kind === "bar" && c.y >= bar.y && c.y + c.h <= bar.y + bar.h)) continue;
          if (c.kind !== "icon" && !(c.ord > (l.ord || 0))) continue;
          if (c.x === b.x && c.y === b.y && c.w === b.w && c.h === b.h) continue;
          const ox = Math.min(l.x + l.w, c.x + c.w) - Math.max(l.x, c.x), oy = Math.min(l.y + l.h, c.y + c.h) - Math.max(l.y, c.y);
          if (ox > 0.6 && oy > 0.6) {
            out.problems.push({ where, shot: out.shots.length - 1, s: l.s, hidden: c.kind, screen: [W, H],
              line: [l.x, l.y, l.w, l.h].map(Math.round), box: [c.x, c.y, c.w, c.h].map(Math.round) });
            break;
          }
        }
        const over = Math.max(b.x - l.x, b.y - l.y, l.x + l.w - (b.x + b.w), l.y + l.h - (b.y + b.h));
        if (over > 0.6) {
          out.problems.push({ where, shot: out.shots.length - 1, s: l.s, over: Math.round(over), screen: [W, H],
            line: [l.x, l.y, l.w, l.h].map(Math.round), box: [b.x, b.y, b.w, b.h].map(Math.round) });
        }
      }
    }
    function step(where) {
      if (++guard > 6000) throw new Error("the walk did not end: " + where);
      grab(where);
      return st();
    }
    /* a finger dragged a few rows up the screen (dir 1: the rows below come into view) */
    function drag(dir) {
      const c = document.querySelector("canvas.learn"), rr = c.getBoundingClientRect();
      const yy = rr.top + rr.height / 2, hh = Math.max(8, Math.round(rr.height / 16));
      window.__fitSkew += 2000;
      const e1 = (y) => ({ clientX: rr.left + rr.width / 2, clientY: y, bubbles: true, pointerId: 3 });
      c.dispatchEvent(new PointerEvent("pointerdown", e1(yy - dir * hh)));
      for (let j = 1; j <= 4; j++) c.dispatchEvent(new PointerEvent("pointermove", e1(yy - dir * hh + dir * hh * 2 * j / 4)));
      c.dispatchEvent(new PointerEvent("pointerup", e1(yy + dir * hh)));
    }
    /* the road to a stop: scroll to the top, then down it a few rows at a time until the stone is wholly in view */
    function showStop(id) {
      /* no "the row set stopped changing" test here: a drag smaller than one stone's pitch moves the road without
         changing what is wholly in view. A fixed run up and back is cheap and always finds the stone. */
      for (let k = 0; k < 130; k++) drag(-1);
      for (let k = 0; k < 170 && !boxOf(id); k++) drag(1);
      return !!boxOf(id);
    }
    /* one lesson from its stone to its photo card: every card, the board, every line, a wrong key, the drill */
    function playLesson(stop) {
      if (st().screen !== "path" && !tap("back")) return;
      const id = "n" + stop.n;
      if (!showStop(id) || !tap(id)) throw new Error("stop " + id + " never showed");
      out.stops++;
      let wrong = false, dragDir = 1, boardChecked = false;
      for (let i = 0; i < 400; i++) {
        const s = step("lesson " + stop.id + " " + st().step + " " + (st().phase || ""));
        if (s.screen !== "run") break;
        if (s.step === "photo" || s.step === "done") { if (s.step === "photo") out.photos++; tap("next"); continue; }
        if (s.step === "part") { tap("next"); continue; }
        if (s.step === "warm") {
          if (s.warm.phase === "card") { out.cards++; tap("next"); continue; }
          /* the board: A alone walks and pairs it, as the e2e drives it (a pair's two keys are on rows too far
             apart to be tapped on the smallest stage, and the keys are drawn either way) */
          out.board++;
          if (out.board > 40 * o.lessons.length) throw new Error("the board never finished");
          /* a cell half scrolled out still takes a tap, and its row then comes wholly into view (owner, 2026-12-02:
             such a cell did nothing on the iPhone). Checked once per board, on the first partial cell. */
          const part = s.warm.matched === 0 && !boardChecked ? tg().find((t) => /^[LR]\d+$/.test(t.id) && t.partial) : null;
          if (part) {
            boardChecked = true;
            const sc0 = s.warm.scroll;
            tap(part.id);
            const s2 = st();
            if (s2.warm.scroll === sc0) out.problems.push({ where: "lesson " + stop.id + " warm board", s: part.id, lost: "a half-shown match cell did not scroll into view on a tap", screen: [innerWidth, innerHeight] });
          }
          key("x");
          continue;
        }
        /* every answer key of a play or drill screen is wholly on the screen (a menu's third key once fell off the
           foot of the smallest stage, with nothing cut to tell the fit guard) */
        if (s.step === "play" || s.step === "drill") {
          for (const t of tg()) {
            if (!/^opt\d+$/.test(t.id)) continue;
            if (t.r.y < -0.5 || t.r.x < -0.5 || t.r.y + t.r.h > innerHeight + 0.5 || t.r.x + t.r.w > innerWidth + 0.5) {
              out.problems.push({ where: "lesson " + stop.id + " " + s.step + " " + (s.phase || ""), s: t.id, lost: "a key off the screen", screen: [innerWidth, innerHeight] });
            }
          }
        }
        if (s.step === "play") {
          if (s.phase === "line" || s.phase === "oops") { tap("next"); continue; }
          if (s.phase === "cut") { out.cuts++; tap("anywhere"); continue; }
          if (s.phase === "serve") { tap("dish0"); tap("next"); continue; }
          if (s.phase === "free") { tap("opt0"); continue; }
          if (s.phase === "choice") {
            /* the screen after a wrong answer, then the right key */
            const wi = (s.labels || []).findIndex((t, j) => j !== s.answer);
            if (!wrong && wi >= 0) { wrong = true; tap("opt" + wi); continue; }
            tap("opt" + s.answer);
            continue;
          }
          throw new Error("unknown play phase " + s.phase);
        }
        if (s.step === "drill") {
          if (!s.phase || s.phase === "ask") out.drills++;
          const ex = s.ex;
          if (s.phase === "fb") { tap("next"); continue; }
          if (!ex) throw new Error("a drill with no exercise");
          /* a question by ear always shows its way out (the "can't listen now" key), while a voice can speak */
          if ((!s.phase || s.phase === "ask") && ex.autoSay && !ex.big && s.voice && !s.noAudio && !tg().some((t) => t.id === "noaudio")) {
            out.problems.push({ where: "lesson " + stop.id + " drill " + ex.type, s: ex.say || ex.type, lost: "a listening question with no skip key", screen: [innerWidth, innerHeight] });
          }
          if (!wrong && ex.view === "pick" && (ex.options || []).length > 1) {
            wrong = true; tap("opt" + ((ex.answer + 1) % ex.options.length)); continue;
          }
          if (ex.view === "pick" || ex.view === "reply") { tap("opt" + ex.answer); continue; }
          if (ex.view === "fill") {
            const used = [];
            for (const g of ex.gapWords) {
              const j = ex.tiles.findIndex((t, k) => !used.includes(k) && t.toLowerCase() === g.toLowerCase());
              used.push(j); tap("tile" + j);
            }
            tap("check");
            continue;
          }
          if (ex.view === "build") {
            const used = [];
            for (const w of ex.seq) {
              const j = ex.tiles.findIndex((t, k) => !used.includes(k) && t === w);
              used.push(j); tap("tile" + j);
            }
            tap("check");
            continue;
          }
          throw new Error("unknown view " + ex.view);
        }
        break;
      }
      for (let k = 0; k < 12 && st().screen !== "path"; k++) if (!tap("next") && !tap("back")) { out.why = (out.why || []).concat([stop.id + ":" + st().step + ":" + st().phase + ":" + tg().map((t) => t.id).join("|")]); break; }
    }

    if (st().screen === "title") { grab("title"); tap("learn"); }
    /* the title's menu rolls to a small word before it picks one: that part waits in real time */
    for (let k = 0; k < 8 && st().screen !== "path"; k++) { await sleepHere(260); if (!tap("learn")) break; }
    if (st().screen !== "path") throw new Error("the title never opened the path");
    grab("path");
    for (const stop of o.lessons) {
      if (st().screen !== "path" && !tap("back")) break;
      try {
        playLesson(stop);
      } catch (e) {
        out.log.push(String(e.message || e));
        if (st().screen !== "path" && !tap("back")) break;
      }
    }
    if (st().screen === "path") { tap("back"); await sleepHere(140); }
    if (st().screen === "title") {
      for (let k = 0; k < 4 && st().screen === "title"; k++) { tap("phrases"); await sleepHere(280); }
    }
    if (st().screen === "phrases") { grab("phrasebook"); tap("back"); await sleepHere(140); }
    window.setTimeout = realTimeout;
    return out;
  };
}

export async function appFrame(p, w, h, hook) {
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => !!window.PAD, null, { timeout: 300 }); frame = f; } catch {} }
    if (!frame) await sleep(50);
  }
  assert.ok(frame, "the app frame loads");
  await p.locator("#app").evaluate((el, size) => {
    el.style.width = size[0] + "px"; el.style.height = size[1] + "px"; el.style.flex = "none";
  }, [w, h]);
  await frame.waitForFunction((size) => document.documentElement.clientWidth === size[0] &&
    document.documentElement.clientHeight === size[1], [w, h], { timeout: 5000 });
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await frame.waitForFunction((hk) => window[hk] && window[hk].state && window[hk].state().ready, hook, { timeout: 5000 });
  return frame;
}


/* every lesson done and seen: the path is open, the warm-up may be replayed, and the drill still runs */
export const SEED = { v: 1, srs: { boxes: {}, days: { last: "", streak: 0 } }, prog: { les: [], goal: { day: "", n: 0 }, log: [] }, picks: {}, seen: [] };

/* one app at one stage and UI language: { res, errors, stops }. opts.wide types every line in a wide serif;
   opts.shots keeps a PNG data URL of each new screen in res.shots */
export async function walkApp(browser, base, app, w, h, lang, opts = {}) {
  const stops = stopsOf(app.id);
  const seed = Object.assign({}, SEED, {
    prog: { les: stops.map((s) => s.id), goal: { day: "", n: 0 }, log: [] },
    seen: stops.map((s) => s.id)
  });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: opts.scale || 1 });
  try {
    /* a fixed clock for the seeding, the fit guard on, and the wide face when asked */
    await p.addInitScript((o) => {
      let s = 12345;
      Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
      window.LOLEARN_FIT_DEBUG = 1;
      if (o.wide) window.LOLEARN_FIT_FONTS = {
        latin: '"Times New Roman",Georgia,serif',
        kana: '"Hiragino Mincho ProN","Yu Mincho",serif',
        han: '"Songti SC","Noto Serif CJK SC","SimSun",serif'
      };
    }, { wide: !!opts.wide });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await p.goto(`${base}/sdk/dev.html?app=registry/apps/${app.id}&lang=${lang}`, { waitUntil: "load" });
    let frame = await appFrame(p, w, h, app.hook);
    await p.evaluate(([key, doc]) => {
      localStorage.setItem("lopda-dev:" + key, JSON.stringify({ [key + "-state"]: doc }));
    }, [app.id, seed]);
    await p.reload({ waitUntil: "load" });
    frame = await appFrame(p, w, h, app.hook);
    await frame.evaluate("(" + installWalker.toString() + ")()");
    const lessons = opts.only ? stops.filter((s) => opts.only.includes(s.id)) : stops;
    const res = await frame.evaluate((o) => window.__courseFit(o), { lessons, hook: app.hook, shots: !!opts.shots });
    return { res, errors, stops: lessons };
  } finally {
    await p.close();
  }
}
