// runtime/sqlite-read.js, runtime/apkg.js and runtime/cardtext.js: flashcard packages in the .apkg format, read from
// packages written by Anki 26.09 itself (tools/make-apkg-fixtures.py; content self-made), and the cards' two faces.
// The SQLite reader is checked row by row against node:sqlite.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { ROOT, tempDir } from "./helpers.mjs";

const ctx = vm.createContext({ TextDecoder, TextEncoder, Blob, console });
ctx.window = ctx;
for (const f of ["runtime/negative.js", "runtime/zip.js", "runtime/vendor/fzstd/fzstd.js", "runtime/sqlite-read.js", "runtime/apkg.js", "runtime/cardtext.js"]) {
  vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
}
const { LopdaSqlite: S, LopdaApkg: A, LopdaCardText: T, LopdaZip: Z, fzstd } = ctx;
const fixture = (n) => readFileSync(join(ROOT, "tests/fixtures/apkg", n));
const inflate = (u8) => new Uint8Array(inflateRawSync(u8));
const plain = (v) => JSON.parse(JSON.stringify(v));

/* the collection's SQLite bytes, through zip.js and fzstd only (no apkg.js) */
async function collectionBytes(name) {
  const src = Z.source(new Blob([fixture(name)])), dir = await Z.listFrom(src);
  const e = dir.find((x) => x.name === "collection.anki21b") || dir.find((x) => x.name === "collection.anki21") || dir.find((x) => x.name === "collection.anki2");
  const raw = await Z.readFrom(src, e, inflate);
  return A.isZstd(raw) ? fzstd.decompress(raw) : raw;
}

for (const name of ["modern.apkg", "legacy.apkg", "anki2.apkg"]) {
  test(`sqlite-read gives the same rows as node:sqlite: ${name}`, async (t) => {
    const { DatabaseSync } = await import("node:sqlite");
    const file = join(tempDir(t), "c.sqlite"), u8 = await collectionBytes(name);
    writeFileSync(file, u8);
    const db = S.open(u8), ref = new DatabaseSync(file, { readOnly: true });
    const norm = (r) => JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) =>
      [k, v && typeof v.length === "number" && typeof v !== "string" ? Buffer.from(v).toString("hex") : typeof v === "bigint" ? Number(v) : v])));
    let checked = 0;
    for (const tb of db.tables()) {
      let theirs;
      /* Anki's tables with "collate unicase" need Anki's collation to be read by SQLite itself; checked below instead */
      try { theirs = ref.prepare(`select * from "${tb}"`).all(); } catch { continue; }
      assert.deepEqual(plain(db.rows(tb).map(norm).sort()), theirs.map(norm).sort(), tb);
      checked++;
    }
    assert.ok(checked >= 6, "tables checked: " + checked);
    ref.close();
  });
}

const EXPECT_TYPES = { Basic: ["Front", "Back"], "Basic (and reversed card)": ["Front", "Back"], Cloze: ["Text", "Back Extra"] };

async function readAll(name) {
  const stored = {};
  const r = await A.read(new Blob([fixture(name)]), { inflate, onMedia: async (item, blob) => { stored[item.name] = new Uint8Array(await blob.arrayBuffer()); } });
  return { r, stored };
}

for (const [name, kind] of [["modern.apkg", "modern"], ["legacy.apkg", "legacy"], ["anki2.apkg", "anki2"]]) {
  test(`reads notes, cards, decks, note types, pictures and sounds: ${name}`, async () => {
    const { r, stored } = await readAll(name), d = r.deck;
    assert.equal(r.layout.kind, kind);
    assert.deepEqual(plain(Object.values(d.decks).sort()), ["Lo-PDA Test", "Lo-PDA Test::Words"]);
    assert.deepEqual(Object.fromEntries(Object.values(d.types).map((n) => [n.name, plain(n.fields)])), EXPECT_TYPES);
    assert.equal(Object.values(d.types).find((n) => n.name === "Cloze").cloze, true);
    assert.equal(d.notes.length, 9);
    /* 4 basic + 4 reversed x 2 + 1 cloze with c1 and c2 */
    assert.equal(d.notes.reduce((s, n) => s + n.c.length, 0), 4 + 8 + 2);
    const apple = d.notes.find((n) => n.f[0] === "apple");
    assert.deepEqual(plain(apple.t), ["lopda", "word"]);
    assert.match(apple.g, /\S/);
    assert.deepEqual(plain(A.mediaRefs(apple.f[1])), ["tile 0 & space.png", "beep.wav"]);
    assert.equal(d.decks[apple.c[0][1]], "Lo-PDA Test::Words");
    /* media: 4 pictures and the sound stored, each a real PNG or WAV; every file a note names is there */
    const names = ["beep.wav", "tile 0 & space.png", "tile-1.png", "tile-2.png", "tile-3.png"];
    assert.deepEqual(plain(r.media.map((m) => m.name).sort()), names);
    assert.deepEqual(Object.keys(stored).sort(), names);
    for (const n of d.notes) for (const f of n.f) for (const ref of A.mediaRefs(f)) assert.ok(stored[ref], "media " + ref);
    for (const [k, u8] of Object.entries(stored)) {
      if (k.endsWith(".png")) assert.equal(Buffer.from(u8.subarray(1, 4)).toString(), "PNG");
      else assert.equal(Buffer.from(u8.subarray(8, 12)).toString(), "WAVE");
    }
    assert.ok(r.media.every((m) => m.stored && m.size > 0));
    assert.equal(r.media.find((m) => m.name === "beep.wav").type, "audio/wav");
    /* the same notes and guids whatever the layout: a re-import of a newer export matches them */
    const ref = (await readAll("modern.apkg")).r.deck;
    assert.deepEqual(d.notes.map((n) => n.g).sort(), ref.notes.map((n) => n.g).sort());
  });
}

test("wantMedia skips files already kept, and progress counts every file", async () => {
  const seen = [], got = [];
  const r = await A.read(new Blob([fixture("modern.apkg")]), { inflate, wantMedia: (m) => m.name !== "beep.wav",
    onMedia: (m) => { got.push(m.name); }, progress: (a, b) => seen.push([a, b]) });
  assert.ok(!got.includes("beep.wav") && got.length === 4);
  assert.equal(r.media.find((m) => m.name === "beep.wav").skipped, true);
  assert.deepEqual(seen.at(-1), [5, 5]);
});

test("media types: pictures and sounds are stored, anything else only listed", () => {
  assert.equal(A.mediaType("a.MP3"), "audio/mpeg");
  assert.equal(A.mediaType("b.ogg"), "audio/ogg");
  assert.equal(A.mediaType("c.jpeg"), "image/jpeg");
  assert.equal(A.mediaType("d.mp4"), null);
  assert.equal(A.mediaType("e.svg"), null);
  assert.equal(A.mediaType("noext"), null);
  assert.equal(A.isSound("x.m4a"), true);
});

test("layout detection follows meta first, then the collection files present", () => {
  const meta = (v) => new Uint8Array([0x08, v]);
  assert.equal(A.layout(["meta", "collection.anki21b", "collection.anki2"], meta(3)).kind, "modern");
  assert.equal(A.layout(["meta", "collection.anki21", "collection.anki2"], meta(2)).kind, "legacy");
  assert.equal(A.layout(["collection.anki2", "media"], null).kind, "anki2");
  assert.equal(A.layout(["collection.anki21b"], null).kind, "modern");
  assert.throws(() => A.layout(["meta", "collection.anki21b"], meta(4)), (e) => e.code === "newer");
  assert.throws(() => A.layout(["readme.txt"], null), (e) => e.code === "notanki");
  assert.throws(() => A.layout(["meta", "collection.anki2"], meta(3)), (e) => e.code === "badapkg");
});

test("a damaged database or zip fails with a code, not a hang", async () => {
  const u8 = await collectionBytes("modern.apkg");
  const bad = u8.slice(); bad.fill(0xff, 4096);
  assert.throws(() => S.open(bad).rows("notes"), (e) => e.code === "badsqlite");
  assert.throws(() => S.open(new Uint8Array(1000)), (e) => e.code === "badsqlite");
  await assert.rejects(A.read(new Blob([fixture("modern.apkg").subarray(0, 5000)]), { inflate }), (e) => e.code === "badzip");
  await assert.rejects(A.read(new Blob([new Uint8Array(100)]), { inflate }), (e) => e.code === "badzip");
});

/* ---------- the faces ---------- */
const BASIC = { name: "Basic", cloze: false, fields: ["Front", "Back"], tmpls: [{ q: "{{Front}}", a: "{{FrontSide}}<hr id=answer>{{Back}}" }] };
const CLOZE = { name: "Cloze", cloze: true, fields: ["Text", "Back Extra"], tmpls: [{ q: "{{cloze:Text}}", a: "{{cloze:Text}}<br>{{Back Extra}}" }] };

test("faces: fields, FrontSide, sections and the special fields", () => {
  const n = { f: ["apple", "苹果 <img src=\"tile 0 &amp; space.png\"> [sound:beep.wav]"], t: ["word"] };
  const q = T.face(BASIC, n, 0, "q");
  assert.equal(q.html, "apple");
  const a = T.face(BASIC, n, 0, "a");
  assert.equal(a.html, 'apple<hr>苹果 <img data-m="0"> <button data-m="1"></button>');
  assert.deepEqual(plain(a.media), [{ name: "tile 0 & space.png", sound: false }, { name: "beep.wav", sound: true }]);
  const t = { name: "T", cloze: false, fields: ["A", "B"], tmpls: [{ q: "{{#B}}has {{B}}{{/B}}{{^B}}no B{{/B}} {{Tags}} {{Subdeck}}", a: "" }] };
  assert.equal(T.face(t, { f: ["x", ""], t: ["k"] }, 0, "q", { deck: "Top::Sub" }).html, "no B k Sub");
  assert.equal(T.face(t, { f: ["x", "<b>y</b>"], t: [] }, 0, "q").html, "has <b>y</b>  ");
  assert.equal(T.face(t, { f: ["x", "<br>"], t: [] }, 0, "q").html.startsWith("no B"), true);
  assert.equal(T.face(BASIC, { f: ["", "b"], t: [] }, 0, "q").empty, true);
});

test("faces: cloze gaps, hints and the other filters", () => {
  const n = { f: ["{{c1::Paris}} is in {{c2::France::country}}", "extra"], t: [] };
  assert.equal(T.face(CLOZE, n, 0, "q").html, '<span class="cz">[...]</span> is in France');
  assert.equal(T.face(CLOZE, n, 1, "q").html, 'Paris is in <span class="cz">[country]</span>');
  assert.equal(T.face(CLOZE, n, 1, "a").html, 'Paris is in <span class="cz">France</span><br>extra');
  const f = { name: "F", cloze: false, fields: ["W"], tmpls: [{ q: "{{furigana:W}}|{{kana:W}}|{{kanji:W}}|{{text:W}}|{{type:W}}|{{tts en_US:W}}", a: "{{type:W}}" }] };
  assert.equal(T.face(f, { f: ["日本[にほん]"] }, 0, "q").html, "<ruby>日本<rt>にほん</rt></ruby>|にほん|日本|日本[にほん]||");
  assert.equal(T.face(f, { f: ["x"] }, 0, "a").html, "x");
});

test("faces: the deck's HTML is cleaned (no script, no attributes, no links out)", () => {
  const evil = '<script>alert(1)</script><style>b{color:red}</style><b onclick="x()" style="color:red">B</b>' +
    '<img src="https://e.com/x.png" onerror="x()"><img src=a.png><a href="javascript:x()">L</a><iframe src=x>i</iframe>' +
    '<div><span>open<!-- c --><svg><script>y</script></svg> & 1 < 2 &amp; <font color=red>f</font>';
  const r = T.clean(evil);
  assert.equal(r.html, '<b>B</b><img data-m="0"><span>L</span><div><span>open &amp; 1 &lt; 2 &amp; <span>f</span></span></div>');
  assert.deepEqual(plain(r.media), [{ name: "a.png", sound: false }]);
  assert.doesNotMatch(r.html, /script|style|on\w+=|href|iframe|http/);
  /* stray closing tags and unclosed tags stay balanced */
  assert.equal(T.clean("</b>x<i>y").html, "x<i>y</i>");
  assert.equal(T.clean("<b>x<i>y</b>z").html, "<b>x<i>y</i></b>z");
});
