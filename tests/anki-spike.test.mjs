// spikes/anki: the read-only SQLite reader and the APKG reader, on packages written by Anki 26.09 itself
// (spikes/anki/make-fixtures.py). The SQLite reader is checked row by row against node:sqlite.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { ROOT, tempDir } from "./helpers.mjs";

const ctx = vm.createContext({ TextDecoder, console });
for (const f of ["spikes/anki/vendor/fzstd/fzstd.js", "spikes/anki/sqlite-read.js", "spikes/anki/apkg.js"]) {
  vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
}
const { LopdaSqlite: S, LopdaApkg: A, fzstd } = ctx;
const fixture = (n) => readFileSync(join(ROOT, "spikes/anki/fixtures", n));
const inflateRaw = (u8) => Promise.resolve(new Uint8Array(inflateRawSync(u8)));
const plain = (v) => JSON.parse(JSON.stringify(v));

/* the collection's SQLite bytes, through node's own unzip (an independent path from apkg.js) */
async function collectionBytes(name) {
  const blob = new Blob([fixture(name)]), dir = await A.zipDirectory(blob);
  const meta = dir.find((e) => e.name === "meta");
  const lay = A.layout(dir.map((e) => e.name), meta ? await A.zipEntry(blob, meta, inflateRaw) : null);
  const raw = await A.zipEntry(blob, dir.find((e) => e.name === lay.collection), inflateRaw);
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

for (const [name, kind] of [["modern.apkg", "modern"], ["legacy.apkg", "legacy"], ["anki2.apkg", "anki2"]]) {
  test(`reads notes, cards, decks, note types and pictures: ${name}`, async () => {
    const stored = {};
    const r = await A.read(new Blob([fixture(name)]), { inflateRaw, onMedia: (item, u8) => { stored[item.name] = u8; return Promise.resolve(); } });
    assert.equal(r.layout.kind, kind);
    const c = r.collection;
    assert.equal(c.schema, kind === "modern" ? 18 : 11);
    assert.deepEqual(plain(c.decks.map((d) => d.name).sort()), ["Default", "Lo-PDA Test", "Lo-PDA Test::Words"]);
    assert.deepEqual(Object.fromEntries(c.notetypes.map((n) => [n.name, plain(n.fields)])), EXPECT_TYPES);
    assert.equal(c.notetypes.find((n) => n.name === "Cloze").kind, "cloze");
    const rev = c.notetypes.find((n) => n.name === "Basic (and reversed card)");
    assert.deepEqual(plain(rev.templates.map((t) => t.qfmt)), ["{{Front}}", "{{Back}}"]);
    assert.equal(c.notes.length, 9);
    /* 4 basic + 4 reversed x 2 + 1 cloze with c1 and c2 */
    assert.equal(c.cards.length, 4 + 8 + 2);
    const apple = c.notes.find((n) => n.fields[0] === "apple");
    assert.deepEqual(plain(apple.tags), ["lopda", "word"]);
    assert.deepEqual(plain(A.mediaRefs(apple.fields[1])), ["tile 0 & space.png", "beep.wav"]);
    const words = c.decks.find((d) => d.name === "Lo-PDA Test::Words");
    assert.ok(c.cards.filter((k) => k.nid === apple.id).every((k) => k.did === words.id));
    /* media: 4 pictures and the sound stored; every file a note names is there, pictures are PNGs, the sound a WAV */
    assert.deepEqual(plain(r.media.map((m) => m.name).sort()), ["beep.wav", "tile 0 & space.png", "tile-1.png", "tile-2.png", "tile-3.png"]);
    assert.deepEqual(Object.keys(stored).sort(), ["beep.wav", "tile 0 & space.png", "tile-1.png", "tile-2.png", "tile-3.png"]);
    for (const n of c.notes) for (const f of n.fields) for (const ref of A.mediaRefs(f)) assert.ok(stored[ref], "media " + ref);
    for (const [k, u8] of Object.entries(stored)) {
      if (k.endsWith(".png")) assert.equal(Buffer.from(u8.subarray(1, 4)).toString(), "PNG");
      else assert.equal(Buffer.from(u8.subarray(8, 12)).toString(), "WAVE");
    }
    assert.equal(r.media.find((m) => m.name === "beep.wav").type, "audio/wav");
  });
}

test("media types: pictures and sounds are stored, anything else only listed", () => {
  assert.equal(A.mediaType("a.MP3"), "audio/mpeg");
  assert.equal(A.mediaType("b.ogg"), "audio/ogg");
  assert.equal(A.mediaType("c.jpeg"), "image/jpeg");
  assert.equal(A.mediaType("d.mp4"), null);
  assert.equal(A.mediaType("noext"), null);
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
  await assert.rejects(A.read(new Blob([fixture("modern.apkg").subarray(0, 5000)]), { inflateRaw }), (e) => e.code === "badapkg");
});
