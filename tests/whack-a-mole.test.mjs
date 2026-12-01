// 打地鼠 / whack-a-mole: the fixed 120 x 150 field grows into a whole stage (UI.md 13) and the overlay is the
// stage, not a box inside the canvas. The layout is pure, so the coverage numbers run without a browser; the
// touch cursor runs the app's own click handlers (tests/dom-vm.mjs). The browser checks are
// tests/e2e-whack-a-mole.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { read, ROOT } from "./helpers.mjs";
import { bootDom } from "./dom-vm.mjs";

const APP = join(ROOT, "registry/apps/whack-a-mole/index.html");
const SIZES = [[331, 359], [331, 473], [346, 518], [346, 650], [386, 650], [386, 606], [348, 323], [386, 738], [1200, 800]];

function bootApp() {
  const handlers = {};
  const pad = {
    lang: "zh",
    on(name, fn) { handlers[name] = fn; }, off() {}, isDown() { return false; }, sfx() {}, exit() {},
    load() { return Promise.resolve(null); }, save() {}, remove() {}
  };
  const t = bootDom(APP, { pad, seed: 7 });
  return { t, state: () => t.get("window").__mole(), advance: t.advance, press: (key) => handlers.press && handlers.press(key) };
}

test("whack-a-mole: the canvas covers every stage, with the field still 120 x 150", () => {
  const { t } = bootApp();
  const layout = t.get("window").__moleLayout;
  assert.equal(typeof layout, "function");
  for (const [w, h] of SIZES) {
    const L = layout(w, h), tag = `${w}x${h}`;
    assert.equal(L.fw, 120, `${tag}: the field keeps its width`);
    assert.equal(L.fh, 150, `${tag}: the field keeps its height`);
    assert.ok(L.W * L.k >= w - 1e-9, `${tag}: ${L.W * L.k} does not reach ${w} across`);
    assert.ok(L.H * L.k >= h - 1e-9, `${tag}: ${L.H * L.k} does not reach ${h} down`);
    assert.ok(L.W * L.k - w < L.k + 1e-9, `${tag}: more than one canvas pixel of paper to the right`);
    assert.ok(L.H * L.k - h < L.k + 1e-9, `${tag}: more than one canvas pixel of paper below`);
    assert.ok(L.hud >= 22, `${tag}: no sky band for the scoreboard`);
    assert.ok(L.dirt === 0 || L.dirt >= 24, `${tag}: a soil band too thin to hold roots`);
    assert.ok(Math.abs(L.W - 120 - L.x0 - L.x0) <= 1, `${tag}: the field is not centred`);
    assert.equal(L.slim, L.hud < 44, `${tag}: slim means under 44 rows`);
  }
});

test("whack-a-mole: the title uses lo-title and the remaining overlay covers the stage", () => {
  const html = read("registry/apps/whack-a-mole/index.html");
  assert.ok(!/id="hud"/.test(html), "no HTML HUD row");
  assert.ok(/id="ovbody"/.test(html), "the overlay scrolls its body");
  assert.ok(!/id="ovhint"/.test(html), "no separate HTML key hint");
  assert.match(html, /<script data-lo-title="0\.3\.\d+">[\s\S]*?<\/script>/, "the released title framework is bundled");
  assert.match(html, /PAD\.on\("press"/, "the title forwards its menu keys");
  assert.ok(!/id="title-art"|id="title-name"|id="title-slot"/.test(html), "no separate title picture or name");
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  const rule = (sel) => {
    const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}").exec(css);
    return m ? m[1] : "";
  };
  assert.match(rule("#stage"), /position:\s*absolute/, "the stage is the app box");
  assert.match(rule("#stage"), /inset:\s*0/);
  assert.match(rule("#ov"), /position:\s*absolute/);
  assert.match(rule("#ov"), /inset:\s*0/, "the overlay covers the stage, not the canvas box");
  assert.ok(!/canvas\s*\{[^}]*border/.test(css), "no 3 px frame around the canvas");
});

test("whack-a-mole: title keys move the lo-title selection and start the chosen mode", () => {
  const { t, state, press } = bootApp();
  assert.deepEqual([state().screen, state().sel], ["title", 0]);
  assert.equal(t.els.stage.children.filter((el) => el.className === "lotitle").length, 1, "the full-stage title is mounted");
  assert.deepEqual(state().buttons.map((it) => it.label), ["闯关", "60 秒", "无尽"]);
  press("down");
  press("a");
  assert.equal(state().sel, 1, "the chosen mode stays selected");
  assert.equal(state().screen, "play");
  assert.equal(state().mode, "60");
  assert.equal(state().playing, true);
});
