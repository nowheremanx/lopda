// tools/strip-js.mjs: what the bundler ships. Comments and spare whitespace go; every token stays, byte for byte.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";
import { strip } from "../tools/strip-js.mjs";

test("comments, indentation and spaces between tokens go", () => {
  assert.equal(strip("/* head */\nfunction f(a, b) {\n  // why\n  return a + b; /* sum */\n}\n"), "function f(a,b){return a+b;}\n");
  assert.equal(strip(""), "");
  assert.equal(strip("  \n// only a comment\n"), "");
});

test("strings, templates and regexes are kept byte for byte", () => {
  assert.equal(strip('s = "a // b /* c */ d";'), 's="a // b /* c */ d";\n');
  assert.equal(strip("s = 'it\\'s  //';"), "s='it\\'s  //';\n");
  assert.equal(strip("r = /a b\\/[/ ]c/gi.test(x);"), "r=/a b\\/[/ ]c/gi.test(x);\n");
  assert.equal(strip("t = `a  ${ x + `b  ${ \"}\" }` }  c // d`;"), 't=`a  ${x+`b  ${"}"}`}  c // d`;\n');
  assert.equal(strip("t = `${ {a: 1}.a }`;"), "t=`${{a:1}.a}`;\n", "braces inside an expression");
});

test("a slash after a value divides; after an operator, a keyword or if (...) it starts a regex", () => {
  assert.equal(strip("a = b / c / d;"), "a=b/c/d;\n");
  assert.equal(strip("a = (b) / 2 + x[1] / 3;"), "a=(b)/2+x[1]/3;\n");
  assert.equal(strip("a = i++ / 2;"), "a=i++/2;\n");
  assert.equal(strip("return / x /.test(s);"), "return/ x /.test(s);\n");
  assert.equal(strip("if (ok) / x /.test(s);"), "if(ok)/ x /.test(s);\n");
  assert.equal(strip("x = [/ a /, / b /];"), "x=[/ a /,/ b /];\n");
  assert.equal(strip("x = a.return / 2;"), "x=a.return/2;\n", "a property named like a keyword");
});

test("spaces that keep tokens apart stay", () => {
  assert.equal(strip("var x = typeof y in z;"), "var x=typeof y in z;\n");
  assert.equal(strip("a = b - -c + +d - --e;"), "a=b- -c+ +d- --e;\n");
  assert.equal(strip("a = 1 .toFixed(2);"), "a=1 .toFixed(2);\n");
  assert.equal(strip("a = b / /re/.source.length;"), "a=b/ /re/.source.length;\n");
  assert.equal(strip("if (a < !b) c-- > d;"), "if(a< !b)c-- >d;\n", "no <!-- or --> comments made");
  assert.equal(strip("x = 1.5e-3 + 2E+8;"), "x=1.5e-3+2E+8;\n");
});

test("line breaks that can end a statement stay", () => {
  assert.equal(strip("a = b\n++c\nreturn\nx"), "a=b\n++c\nreturn\nx\n");
  assert.equal(strip("var a = [\n  1,\n  2\n];\nf(\n  a\n)\n"), "var a=[1,2\n];f(a\n)\n");
});

test("a comment that names a licence or copyright stays whole", () => {
  const head = "/* x.js. MIT License. Copyright (c) 2026 Someone. */";
  assert.equal(strip(head + "\nvar a = 1; /* not this */\n"), head + "\nvar a=1;\n");
  assert.equal(strip("var a; // SPDX-License-Identifier: MIT\nvar b;"), "var a;// SPDX-License-Identifier: MIT\nvar b;\n");
});

test("unterminated literals throw instead of guessing", () => {
  for (const s of ['a = "x', "a = `x", "a = /x", "/* x", "a = `${ x `"]) assert.throws(() => strip(s), undefined, s);
});

/* every script the bundler strips today: the SDK libraries and each registry app's src/ files */
function sources() {
  const out = ["sdk/lo-game.js", "sdk/lo-3d.js", "sdk/lo-title.js"];
  for (const lib of ["sdk/lo-learn.js", "sdk/lo-course.js"]) if (existsSync(join(ROOT, lib))) out.push(lib);
  const walk = (rel) => {
    for (const e of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk(rel + "/" + e.name);
      else if (e.name.endsWith(".js")) out.push(rel + "/" + e.name);
    }
  };
  for (const id of readdirSync(join(ROOT, "registry", "apps"))) if (existsSync(join(ROOT, "registry", "apps", id, "src"))) walk(`registry/apps/${id}/src`);
  return out;
}

test("every SDK library and app source still compiles once stripped, and stripping twice changes nothing", () => {
  const files = sources();
  assert.ok(files.length > 20);
  let before = 0, after = 0;
  for (const f of files) {
    const src = readFileSync(join(ROOT, f), "utf8");
    const out = strip(src);
    assert.doesNotThrow(() => new vm.Script(out, { filename: f }), f);
    assert.equal(strip(out), out, f + ": idempotent");
    assert.doesNotMatch(out, /<\/script/i, f);
    before += src.length; after += out.length;
  }
  assert.ok(after < before * 0.8, `stripping saves at least a fifth (${before} -> ${after})`);
});
