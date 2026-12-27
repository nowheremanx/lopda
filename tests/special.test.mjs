// The special projects pages: the lead's table of contents matches the article's headings and anchors in both languages,
// every year of the article has a picture and a source, and every local file the pages name exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, read } from "./helpers.mjs";

const list = read("special/index.html"), art = read("special/courier/index.html");

test("special: the table of contents is the article's own headings", () => {
  const toc = new Function("return " + /var TOC = (\[[\s\S]*?\]);/.exec(list)[1])();
  assert.equal(toc.length, 10);
  toc.forEach(([zh, en], i) => {
    const y = 2017 + i, at = art.indexOf(`id="y${y}"`); assert.ok(at > 0, `no section for ${y}`);
    const part = art.slice(at, art.indexOf("</section>", at));
    assert.ok(part.includes(zh) && part.includes(en), `${y}: ${zh} / ${en}`);
    assert.ok(part.includes(`art/${y}.png`), `${y} has no picture`);
    assert.ok(new RegExp(`<li><i>${y}</i>`).test(art), `${y} has no source`);
  });
});

test("special: every local file the pages name exists", () => {
  for (const [dir, html] of [["special", list], ["special/courier", art]])
    for (const [, url] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
      if (/^https?:/.test(url)) continue;
      const p = join(ROOT, dir, url.replace(/[?#].*$/, "")); assert.ok(existsSync(p), `${dir}: ${url}`);
    }
  for (const l of ["zh", "en"]) for (const f of [`courier/courier-${l}.mp4`, `courier/courier-${l}.jpg`, `floor-market/night-${l}.png`]) assert.ok(existsSync(join(ROOT, "special", f)), f);
});
