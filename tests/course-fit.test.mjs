// course-fit: every line of a lo-course app stays inside the box it was drawn into, on every screen, at every
// stage and in both UI languages. It reads the kit's own fit guard (sdk/lo-learn.js, window.LOLEARN_FIT_DEBUG):
// with the flag set, present() records each line's drawn ink — a typed line's real mask, not its lopix12 box — and
// the key, card or speech box it went into, every face drawn over it (a key, a card, the answer bar, an icon), and any
// text cut with "…" or left out for want of room. Each of those fails the walk. The walk drives the app through its own test hook (window.__et /
// window.__ct) in one evaluate per lesson, with a faked clock so the 400 ms tap guards do not cost real seconds.
// A second pass types every line in a wide serif: if a line measured in one font and drawn in another, that pass
// would overflow.
// Needs Playwright, which the repo does not depend on, so this test skips without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/course-fit.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchChromium } from "./helpers.mjs";
import { serveRepo, walkApp } from "./course-walk.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

let srv, base, browser;

before(async () => {
  if (skip) return;
  srv = await serveRepo();
  base = srv.base;
  /* without this flag, sandboxed iframes render blank in headless Chromium */
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); srv?.close(); });

/* the stages the runtime really gives an app (sdk/UI.md): an iPhone SE with and without the chin pad, a 6.1" iPhone
   and a Pro Max. The course apps run without the pad, so 346 x 650 is the owner's own screen; 331 x 359 is the floor */
const STAGES = [[331, 359], [331, 473], [346, 650], [386, 738]];
const APPS = [{ id: "english-travel", hook: "__et" }, { id: "chinese-travel", hook: "__ct" }, { id: "french-travel", hook: "__ft" }, { id: "japanese-travel", hook: "__jt" }];

/* every app, stage and UI language: the walk, and what it found */
async function fitRun(wide) {
  const found = [];
  for (const app of APPS) {
    for (const [w, h] of STAGES) {
      for (const lang of ["zh", "en"]) {
        const { res, errors, stops } = await walkApp(browser, base, app, w, h, lang, { wide });
        assert.deepEqual(errors, [], `${app.id} ${w}x${h} ${lang}: no page errors`);
        assert.deepEqual(res.log, [], `${app.id} ${w}x${h} ${lang}: the walk reached every lesson`);
        assert.equal(res.stops, stops.length, `${app.id} ${w}x${h} ${lang}: every stop opened (${res.stops}/${stops.length}) ${JSON.stringify(res.why || null)}`);
        assert.equal(res.photos, stops.length, `${app.id} ${w}x${h} ${lang}: every lesson reached its photo card (${res.photos})`);
        assert.ok(res.cards >= 4 * stops.length, `${app.id} ${w}x${h} ${lang}: the teach cards were walked (${res.cards})`);
        assert.ok(res.drills >= 4 * stops.length, `${app.id} ${w}x${h} ${lang}: the drills were walked (${res.drills})`);
        for (const pr of res.problems) if (pr.hidden) found.push(`${app.id} ${w}x${h} ${lang}: "${pr.s}" (${pr.line.join(",")}) is hidden under a ${pr.hidden} (${pr.box.join(",")}) at "${pr.where}"`); else if (pr.lost) found.push(`${app.id} ${w}x${h} ${lang}: "${pr.s}" is ${pr.lost === "clip" ? "cut short" : pr.lost === "no room" ? "left out (no room)" : "wrong: " + pr.lost} at "${pr.where}"`); else found.push(`${app.id} ${w}x${h} ${lang}: "${pr.s}" (${pr.line.join(",")}) leaves its box (${pr.box.join(",")}) by ${pr.over} px at "${pr.where}"`);
        if (!res.problems.length) found.push(`ok ${app.id} ${w}x${h} ${lang}: ${res.screens} screens, ${res.lines} lines`);
      }
    }
  }
  return found;
}

test("course-fit: no line leaves its box, in either course, at three stages, in both languages", { skip, timeout: 900000 }, async () => {
  const found = await fitRun(false);
  const bad = found.filter((s) => !s.startsWith("ok "));
  assert.deepEqual(bad, [], "every line stays inside its box:\n" + found.join("\n"));
  assert.equal(found.filter((s) => s.startsWith("ok ")).length, APPS.length * STAGES.length * 2, "every walk ran:\n" + found.join("\n"));
});

test("course-fit: the same walk with a wide serif fallback face", { skip, timeout: 900000 }, async () => {
  const found = await fitRun(true);
  const bad = found.filter((s) => !s.startsWith("ok "));
  assert.deepEqual(bad, [], "the measuring follows the drawing font:\n" + found.join("\n"));
});
