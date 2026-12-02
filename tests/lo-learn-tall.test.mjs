// sdk/lo-learn.js 0.5.0: one picture band and one speech box for a lesson (views.sceneNeed / sceneBox / scenePlan,
// m.layout), and match's board taking the body's height (m.boardFit). Drawn on a fake canvas under node:vm, the way
// tests/lo-learn.test.mjs does it: whole buffers are never compared, only targets and a few pixels.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";

const SRC = readFileSync(join(ROOT, "sdk", "lo-learn.js"), "utf8");
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));
const plain = (v) => JSON.parse(JSON.stringify(v));

function context() {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  vm.runInContext(SRC, ctx, { filename: "sdk/lo-learn.js" });
  return ctx.LoLearn;
}

/* 331 x 359 is a 165 x 179 LCD, 390 x 844 a 195 x 422 one, 430 x 932 a 215 x 466 one */
function surface(w, h) {
  const api = context();
  let image = null;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData(img) { image = img; }
    })
  };
  const ui = api.ui.create(canvas, { font: FONT });
  ui.fit();
  /* tone 0 is ink, 3 paper: the library's order */
  const tones = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  const tone = (x, y) => {
    if (!image) return -1;
    const q = (Math.floor(y) * ui.u * image.width + Math.floor(x) * ui.u) * 4;
    for (let i = 0; i < 4; i++) if (image.data[q] === tones[i][0] && image.data[q + 1] === tones[i][1] && image.data[q + 2] === tones[i][2]) return i;
    return -1;
  };
  const palette = () => {
    const seen = new Set();
    if (!image) return [];
    for (let q = 0; q < image.data.length; q += 4) seen.add(image.data[q] + "," + image.data[q + 1] + "," + image.data[q + 2]);
    return [...seen].sort();
  };
  return { L: api, ui, tone, palette };
}

const FOUR = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];
const T = {
  next: "NEXT", check: "CHECK", hearWord: "HEAR", askMatch: "MATCH", askBuild: "BUILD",
  askMeaning: "MEANING", quitQ: "QUIT?", quitSub: "SURE?", stay: "STAY", quit: "QUIT", noAudio: "NO AUDIO"
};
const PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96).fill(3).map((v, i) => (Math.floor(i / 160) === 48 ? 1 : 3)) };
const at = (got, id) => got.find((t) => t.id === id).r;

/* a lesson's screens: a short line, a long one that wraps, and the learner's turn with three answers */
const SHORT = { name: "Clerk", en: "Hello.", zh: "你好。" };
const LONG = { name: "Clerk", en: "Can I get a medium latte with oat milk, please?", zh: "请给我一杯中杯燕麦奶拿铁，谢谢。" };
const CHOICES = [{ text: "Yes, please." }, { text: "No, thanks." }, { text: "For here or to go?" }];

test("0.5.0 sceneNeed is the box, the keys and the gap between them, as scene() draws them", () => {
  const s = surface(390, 844);
  const V = s.L.views;
  assert.equal(V.sceneNeed(s.ui, SHORT, []), V.sceneBox(s.ui, SHORT, []) + 4, "a line with no keys: the box and its 4 rows");
  assert.equal(V.sceneNeed(s.ui, SHORT, CHOICES), V.sceneBox(s.ui, SHORT, CHOICES) + 3 * 22 + 2 * 4 + 6,
    "three one-line answers: 22 rows each and 4 between, then 6");
  assert.ok(V.sceneNeed(s.ui, LONG, []) > V.sceneNeed(s.ui, SHORT, []), "a longer line needs more rows: " +
    V.sceneNeed(s.ui, LONG, []) + " vs " + V.sceneNeed(s.ui, SHORT, []));
  const twoLine = [{ text: "Can I get a medium latte with oat milk, please?" }, { text: "No, thanks." }];
  assert.equal(V.sceneNeed(s.ui, SHORT, twoLine) - V.sceneBox(s.ui, SHORT, twoLine), 32 + 22 + 4 + 6, "a two-line answer takes 32 rows");
  /* a box that shows the gloss counts it; the learner's turn (keys, no sentence) is its name strip alone */
  assert.ok(V.sceneBox(s.ui, LONG, []) > V.sceneBox(s.ui, LONG, CHOICES), "the gloss goes when the keys ask what to say");
  assert.equal(V.sceneBox(s.ui, { name: "", en: "", zh: "" }, CHOICES), 17, "no sentence, no gloss: the name strip alone");
  /* the same numbers on the smallest stage, where a one-line key is 20 rows */
  const small = surface(331, 359);
  assert.equal(small.L.views.sceneNeed(small.ui, SHORT, []), small.L.views.sceneBox(small.ui, SHORT, []) + 4);
  assert.equal(small.L.views.sceneNeed(small.ui, SHORT, CHOICES) - small.L.views.sceneBox(small.ui, SHORT, CHOICES), 3 * 20 + 2 * 4 + 6,
    "under 220 rows a one-line key is 20");
});

test("0.5.1 a screen the lesson's tallest line left without a picture takes its own band back", () => {
  /* 331 x 473: the long line + three answers fill the body, so the plan gives the picture up; the short line's own
     box leaves plenty of room and must not be drawn as half a screen of blank paper (owner 2026-12-02) */
  const s = surface(331, 473);
  const V = s.L.views, ui = s.ui;
  const READ = [{ text: "Yes, please.", py: "shì" }, { text: "No, thanks.", py: "bù" }, { text: "For here or to go?", py: "zǒu" }];
  const screens = [{ line: SHORT, choices: [] }, { line: LONG, choices: [] }, { line: SHORT, choices: READ }];
  const plan = V.scenePlan(ui, screens, PIC);
  assert.equal(plan.band, 0, "the lesson's one geometry has no band at this stage");
  const short = at(V.scene(ui, { pic: PIC, line: SHORT, choices: [], layout: plan, total: 8, done: 2 }, T), "next");
  assert.ok(short.y > 28 + 48, "the short line packs itself under its own band");
  const picTop = short.y - 96 - 1;
  assert.ok(picTop >= 28, "the picture starts under the top bar");
  s.ui.present();
  assert.equal(s.tone(80, picTop + 48), 1, "the picture's own row is drawn (tone 1 at row 48 of the crop)");
  /* the answer screen fits too, with its own shorter box (the learner's turn before a hint is 17 rows) */
  const choice = at(V.scene(ui, { pic: PIC, line: { name: "You", en: "", zh: "" }, choices: READ, layout: plan, total: 8, done: 2 }, T), "opt0");
  assert.ok(choice.y > short.y - 96, "the keys stay under a picture");
  /* the smallest stage cannot hold both this screen's keys and a band: no sliver, no picture */
  const tiny = surface(331, 359);
  const tplan = tiny.L.views.scenePlan(tiny.ui, [{ line: LONG, choices: READ }], PIC);
  assert.equal(tplan.band, 0);
  const tinyShort = at(tiny.L.views.scene(tiny.ui, { pic: PIC, line: SHORT, choices: [], layout: tplan, total: 8, done: 2 }, T), "next");
  assert.ok(tinyShort.y > 28 + 48, "a short line still packs its own band at 331 x 359: " + tinyShort.y);
  /* 346 x 518 is 250 rows or more: the packed line keeps 45 rows under its box for "tap to go on" and the name */
  const tall = surface(346, 518);
  const tallPlan = tall.L.views.scenePlan(tall.ui, screens, PIC);
  assert.equal(tallPlan.band, 0);
  const tallShort = at(tall.L.views.scene(tall.ui, { pic: PIC, line: SHORT, choices: [], layout: tallPlan, total: 8, done: 2 }, T), "next");
  assert.ok(tallShort.y + tallShort.h + 6 + 19 + 13 <= tall.ui.H, "the tap row and the name still fit under the box");
});

test("0.5.0 scenePlan: one band and one box for a lesson, and m.layout keeps the box where it was", () => {
  const s = surface(390, 844);
  const V = s.L.views, ui = s.ui;
  const screens = [{ line: SHORT, choices: [] }, { line: LONG, choices: [] }, { line: SHORT, choices: CHOICES }];
  const plan = V.scenePlan(ui, screens, PIC);
  const boxH = Math.max(...screens.map((sc) => V.sceneBox(ui, sc.line, sc.choices)));
  assert.equal(plan.boxH, boxH, "the box is the lesson's tallest");
  assert.equal(plan.band, 96, "the picture takes its whole height on a tall screen");
  assert.equal(plan.keysY, plan.top + plan.band + 1 + plan.boxH + 6, "the keys stand 6 rows under the box");
  assert.ok(plan.keyH > 22 && plan.keyH <= 30, "the keys grew into the room left: " + plan.keyH);
  assert.ok(plan.top > 28 && plan.top + plan.block < ui.H, "the block is centred in the body: " + JSON.stringify(plan));

  /* the band, the box's top and the box's height are the same for a short line and a long one */
  const boxes = screens.slice(0, 2).map((sc) => {
    const got = V.scene(ui, { pic: PIC, line: sc.line, choices: sc.choices, layout: plan, total: 8, done: 2 }, T);
    ui.present();
    return at(got, "next");
  });
  assert.equal(boxes[0].y, boxes[1].y, "the box does not move between two lines: " + JSON.stringify(boxes));
  assert.equal(boxes[0].h, boxes[1].h, "and it keeps one height");
  assert.equal(boxes[0].h, plan.boxH);
  /* the picture's ink rule sits right over the box, the same row for both lines */
  assert.equal(s.tone(80, boxes[0].y - 1), 0, "the ink rule under the picture");
  assert.equal(s.tone(80, boxes[1].y - 1), 0);
  assert.ok(boxes[0].y - 1 - plan.band >= 28, "the band starts under the top bar");

  /* without m.layout the long line's box moves: the old per-line arithmetic, kept for other apps (the smallest stage,
     where the picture band follows each line's own need) */
  const tiny = surface(331, 359);
  const oldShort = at(tiny.L.views.scene(tiny.ui, { pic: PIC, line: SHORT, choices: [], total: 8, done: 2 }, T), "next");
  const oldLong = at(tiny.L.views.scene(tiny.ui, { pic: PIC, line: LONG, choices: [], total: 8, done: 2 }, T), "next");
  assert.notEqual(oldShort.y, oldLong.y, "0.4.0's box follows the line's own height: " + oldShort.y + " vs " + oldLong.y);

  /* reply takes the same plan with no picture: one box, the keys under it */
  const rplan = V.scenePlan(ui, screens, null);
  assert.equal(rplan.band, 0, "a reply screen has no picture");
  const one = V.reply(ui, { line: SHORT, choices: CHOICES, layout: rplan, voice: true, total: 8, done: 2 }, T);
  const two = V.reply(ui, { line: LONG, choices: CHOICES, layout: rplan, voice: true, total: 8, done: 2 }, T);
  assert.equal(at(one, "hear").y, at(two, "hear").y, "the reply's box does not move either");
  assert.equal(at(one, "opt0").y, at(two, "opt0").y, "and neither do its keys");
});

test("0.5.0 scenePlan on the smallest stage keeps every key on the screen", () => {
  for (const size of [[331, 359], [390, 844], [430, 932]]) {
    const s = surface(size[0], size[1]);
    const V = s.L.views, ui = s.ui;
    const screens = [{ line: SHORT, choices: [] }, { line: LONG, choices: CHOICES }, { line: LONG, choices: [] }];
    const plan = V.scenePlan(ui, screens, PIC);
    for (const sc of screens) {
      const got = V.scene(ui, { pic: PIC, line: sc.line, choices: sc.choices, layout: plan, total: 8, done: 2 }, T);
      ui.present();
      for (const t of got) {
        assert.ok(t.r.y >= 0 && t.r.y + t.r.h <= ui.H, size.join("x") + " " + t.id + " is off the screen: " + JSON.stringify(t.r));
        assert.ok(t.r.x >= 0 && t.r.x + t.r.w <= ui.W);
      }
    }
    assert.ok(s.palette().every((c) => FOUR.includes(c)), size.join("x") + ": the four tones only");
  }
});

test("0.5.0 scenePlan: the picture gives way only to keep every line whole, and the block is centred", () => {
  for (const size of [[331, 359], [390, 844], [430, 932]]) {
    const s = surface(size[0], size[1]);
    const V = s.L.views, ui = s.ui;
    /* a lesson whose tallest lines and three two-line answers do not fit the smallest body */
    const screens = [{ line: LONG, choices: [] }, { line: LONG, choices: CHOICES }, { line: SHORT, choices: CHOICES }];
    const plan = V.scenePlan(ui, screens, PIC);
    /* 48 rows of picture at least, unless that would cut a line: words before pictures (owner, 2026-12-02), so a
       lesson too long for the smallest stage keeps a thinner band, or none, and every line whole */
    const bodyH = ui.H - 4 - 28;
    const rest = plan.block - plan.band - (plan.band ? 1 : 0);
    assert.ok(plan.band <= 96 && (plan.band >= 48 || 48 + 1 + rest > bodyH), size.join("x") + ": at least 48 rows of picture, unless they would cut a line: " + plan.band + ", " + plan.block);
    const bottom = ui.H - 4;
    if (plan.top + plan.block <= bottom) {
      const above = plan.top - 28, below = bottom - (plan.top + plan.block);
      assert.ok(Math.abs(above - below) <= 1, size.join("x") + ": the block is centred: " + above + " above, " + below + " below");
    }
    /* the band is drawn: the picture's own ink row (48) is inside the crop for a 48-row band */
    const got = V.scene(ui, { pic: PIC, line: LONG, choices: [], layout: plan }, T);
    ui.present();
    const bandTop = at(got, "next").y - (plan.band ? plan.band + 1 : 0);
    assert.ok(bandTop >= 28, size.join("x") + ": the band starts under the top bar: " + bandTop);
    let ink = 0;
    for (let y = bandTop; y < bandTop + plan.band; y++) for (let x = 0; x < ui.W; x++) if (s.tone(x, y) === 1) ink++;
    if (plan.band) assert.ok(ink > 100, size.join("x") + ": the picture is there: " + ink + " dark pixels");
  }
});

test("0.5.0 scene with m.layout: the learner's turn with no hint is the 17-row strip at the box's top", () => {
  const s = surface(390, 844);
  const V = s.L.views, ui = s.ui, col = ui.column();
  const plan = V.scenePlan(ui, [{ line: LONG, choices: [] }, { line: SHORT, choices: CHOICES }], null);
  const top = plan.keysY - 6 - plan.boxH;
  const paper = (y) => {
    for (let x = col.x + 3; x < col.x + col.w - 3; x++) if (s.tone(x, y) !== 3) return false;
    return true;
  };
  const strip = V.scene(ui, { line: { name: "You say:", en: "", zh: "" }, choices: CHOICES, layout: plan }, T);
  ui.present();
  assert.equal(s.tone(col.x + 1, top + 1), 0, "the strip's frame is at the box's top");
  for (let y = top + 21; y < top + 30; y++) assert.ok(paper(y), "plain paper under the strip at row " + (y - top));
  assert.equal(at(strip, "opt0").y, plan.keysY, "the keys stay at the plan's keysY");
  /* the hint after a mistake draws the box whole, the keys where they were */
  const hinted = V.scene(ui, { line: { name: "You say:", en: "Can I get a latte?", zh: "" }, choices: CHOICES, layout: plan }, T);
  ui.present();
  let ink = 0;
  for (let y = top + 21; y < top + 30; y++) for (let x = col.x + 3; x < col.x + col.w - 3; x++) if (s.tone(x, y) !== 3) ink++;
  assert.ok(ink > 0, "the hinted box reaches further down: " + ink);
  assert.equal(at(hinted, "opt0").y, plan.keysY, "and the keys do not move");
});

const pairs = (n) => {
  const left = [], right = [];
  for (let i = 0; i < n; i++) { left.push({ text: "word " + i }); right.push({ text: "字" + i }); }
  return { left, right };
};

test("0.5.0 match m.boardFit: the rows grow with the screen, up to 56", () => {
  const rows = (size, fit, n) => {
    const s = surface(size[0], size[1]);
    const got = s.L.views.match(s.ui, { ex: pairs(n), boardFit: fit, total: 8, done: 2 }, T);
    s.ui.present();
    return { h: at(got, "L0").h, y: at(got, "L0").y, scrollMax: got.scrollMax, view: got.view, s };
  };
  const small = rows([331, 359], true, 6), tall = rows([390, 844], true, 6), bigger = rows([430, 932], true, 3);
  assert.equal(small.h, 19, "165 x 179 keeps 0.4.0's 19-row board: " + small.h);
  assert.equal(tall.h, 56, "a tall phone's board takes 56 rows: " + tall.h);
  assert.equal(bigger.h, 56, "and never more: " + bigger.h);
  assert.equal(tall.scrollMax, 0, "six pairs fit a tall phone with no scroll");
  assert.ok(tall.y > 28 + 17, "and the board is centred in the body: " + tall.y);
  /* without boardFit the tall screen keeps 0.4.0's 44-row rows and the answer bar's room */
  const old = rows([390, 844], false, 6);
  assert.equal(old.h, 44, "0.4.0's board: " + old.h);
  assert.ok(old.view < tall.view, "0.4.0's body left the bar's room: " + old.view + " vs " + tall.view);
});

test("0.5.0 match m.boardFit: more below shows a chevron at the board's foot until the last row is in view", () => {
  const s = surface(390, 844);
  const V = s.L.views, ui = s.ui;
  const model = (scroll) => ({ ex: pairs(20), boardFit: true, scroll: scroll, total: 8, done: 2 });
  const top = V.match(ui, model(0), T);
  ui.present();
  assert.ok(top.scrollMax > 0, "twenty pairs scroll: " + top.scrollMax);
  /* the board's area sits under the ask line; its foot is where the chevron goes */
  const first = at(top, "L0"), area = { y: 28 + 17, h: top.view };
  const foot = area.y + area.h - 8;
  const dark = () => {
    let n = 0;
    for (let x = first.x; x < first.x + 2 * first.w + 10; x++) for (let y = foot; y < foot + 7; y++) if (s.tone(x, y) === 1) n++;
    return n;
  };
  const down = dark();
  assert.ok(down > 10, "a chevron at the bottom centre: " + down);
  V.match(ui, model(top.scrollMax), T);
  ui.present();
  assert.ok(dark() < down, "the chevron goes at the end: " + dark() + " vs " + down);
  assert.ok(s.palette().every((c) => FOUR.includes(c)), "the four tones only");
  /* 0.4.0's board (no boardFit) draws none and keeps its own plan */
  const quiet = V.match(ui, { ex: pairs(6), total: 8, done: 2 }, T);
  ui.present();
  assert.equal(plain(quiet.scrollMax), 0, "six pairs fit 0.4.0's body");
  assert.ok(s.tone(10, 10) >= 0, "the screen is drawn");
});

/* The owner's iPhone (zh UI, 2026-12-02): after a choice the speaker's strip (值机员, 你说：) looked cut: a lopix12 hanzi's
   bottom stroke sat on the strip's last ink row, right against the paper of the box under it. A Chinese name now gets
   one more ink row under it; a Latin name already had one. */
test("0.5.0 a speech box's name strip keeps an ink row under the name, and the text box starts below the strip", () => {
  for (const [w, h] of [[331, 359], [390, 844]]) {
    for (const name of ["值机员", "你说：", "你", "Barista", "You say:"]) {
      const { ui, tone } = surface(w, h);
      ui.clear();
      const box = { x: 3, y: 40, w: 150, h: 60 };
      const body = ui.bubble(box, name, ["Hello there."], {});
      ui.present();
      const x0 = box.x + 6, x1 = x0 + ui.measure(name, 1);
      /* the strip's last ink row, measured right of the name (where no letter is) */
      let stripBottom = box.y + 2;
      while (tone(box.x + box.w - 6, stripBottom + 1) === 0) stripBottom++;
      /* the name's lowest row that holds a letter (paper on the ink strip) */
      let low = -1;
      for (let y = box.y + 2; y <= stripBottom; y++) for (let x = x0; x < x1; x++) if (tone(x, y) === 3) low = Math.max(low, y);
      assert.ok(low > box.y + 2, `${name} at ${w}x${h}: the name is drawn`);
      assert.ok(stripBottom > low, `${name} at ${w}x${h}: an ink row lies under the name's lowest letter row (${low}); the strip ends at ${stripBottom}`);
      for (let x = x0; x < x1; x++) assert.equal(tone(x, low + 1), 0, `${name} at ${w}x${h}: the row under the name is ink at x ${x}`);
      assert.ok(body.y > stripBottom, `${name} at ${w}x${h}: the text box (y ${body.y}) starts below the strip (last ink row ${stripBottom})`);
    }
  }
});

test("0.5.0 match m.vanish: a found pair flashes, leaves, and the keys under it float up", () => {
  const draw = (matched, pop, vanish = true) => {
    const s = surface(390, 844);
    const got = s.L.views.match(s.ui, { ex: pairs(5), boardFit: true, vanish, matched, pop, total: 8, done: 2 }, T);
    s.ui.present();
    return got;
  };
  const full = draw({}, {});
  assert.ok(full.slots && full.slots.L4, "the result says where each key sits");
  const has = (got, id) => got.some((t) => t.id === id);
  /* the flash: the pair is still drawn but no longer a target */
  const flash = draw({ L1: true, R1: true }, { L1: 50, R1: 50 });
  assert.ok(!has(flash, "L1") && !has(flash, "R1"), "a found pair is never a target");
  assert.equal(at(flash, "L2").y, at(full, "L2").y, "nothing moves while the pair flashes");
  /* the slide, then gone: the key under it rises by a whole row */
  const mid = draw({ L1: true, R1: true }, { L1: 350, R1: 350 });
  const gone = draw({ L1: true, R1: true }, { L1: 2000, R1: 2000 });
  assert.ok(at(mid, "L2").y < at(full, "L2").y && at(mid, "L2").y > at(gone, "L2").y, "half way up mid-slide");
  assert.equal(at(gone, "L2").y, at(full, "L1").y, "then it takes the found key's place");
  assert.equal(at(gone, "L0").y, at(full, "L0").y, "the keys above stay put");
  /* without the field the board keeps its dithered blanks where the pair was */
  const old = draw({ L1: true, R1: true }, {}, false);
  assert.equal(at(old, "L2").y, at(full, "L2").y, "without vanish nothing moves");
});
