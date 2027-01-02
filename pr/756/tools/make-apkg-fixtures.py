#!/usr/bin/env python3
"""Lo-PDA: build the .apkg test fixtures (tests/apkg.test.mjs) with Anki's own exporter, so they are the real formats.
All content here is self-made (words, sentences, the tiny pictures and the beep); nothing comes from a shared deck.
The anki package (AGPL-3.0) is only a tool run on a developer's machine; none of its code is in the repo.
    python3 -m venv /tmp/ankivenv && /tmp/ankivenv/bin/pip install anki==26.9.5
    /tmp/ankivenv/bin/python tools/make-apkg-fixtures.py tests/fixtures/apkg
Writes: modern.apkg (Anki 2.1.50+ default: collection.anki21b, zstd, protobuf media list),
        legacy.apkg  ("support older Anki versions": collection.anki21, schema 11, JSON media map),
        anki2.apkg   (Anki 2.0 era: the same schema-11 collection named collection.anki2, made by renaming),
        big.apkg     (modern, 3000 notes and 300 noisy 256 x 256 pictures, ~60 MB, for the memory test; second argument,
                     kept out of the repo; a third argument sets the number of pictures).
Copyright (c) 2026 Haowei Wu. MIT License."""
import os, sys, struct, zlib, tempfile, zipfile, json, wave
from anki.collection import Collection, ExportAnkiPackageOptions, ExportLimit, DeckIdLimit

TONES = [(0x1f,0x2a,0x14),(0x4a,0x5a,0x32),(0x7d,0x8a,0x58),(0xa3,0xad,0x7e)]
def png(w, h, seed, noise=False):
    rows = b""
    for y in range(h):
        rows += b"\0" + (os.urandom(w*3) if noise else b"".join(bytes(TONES[((x//4) + (y//4) + seed) % 4]) for x in range(w)))
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")

def beep(path):
    import math
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
        w.writeframes(b"".join(struct.pack("<h", int(8000*math.sin(i*2*math.pi*440/8000))) for i in range(1600)))

WORDS = [("apple","苹果"),("bridge","桥"),("cloud","云"),("dragon","龙"),("river","河"),("lantern","灯笼"),("ticket","票"),("window","窗户")]

def build(folder, n_extra=0, pics=4, big_pics=300):
    col = Collection(os.path.join(folder, "c.anki2"))
    media = col.media.dir()
    top = col.decks.id("Lo-PDA Test")
    sub = col.decks.id("Lo-PDA Test::Words")
    basic = col.models.by_name("Basic"); rev = col.models.by_name("Basic (and reversed card)"); cloze = col.models.by_name("Cloze")
    for i in range(pics):
        name = "tile-%d.png" % i if i else "tile 0 &amp; space.png".replace("&amp;", "&")
        open(os.path.join(media, name), "wb").write(png(16 + i*8, 16, i))
    beep(os.path.join(media, "beep.wav"))
    for i, (en, zh) in enumerate(WORDS):
        m = rev if i % 2 else basic
        n = col.new_note(m); n["Front"] = en; n["Back"] = zh
        if i < pics: n["Back"] += ' <img src="%s">' % ("tile-%d.png" % i if i else "tile 0 &amp; space.png")
        if i == 0: n["Back"] += " [sound:beep.wav]"
        n.tags = ["lopda", "word"]
        col.add_note(n, sub)
    n = col.new_note(cloze); n["Text"] = "The {{c1::river}} runs under the {{c2::bridge}}."; n["Back Extra"] = "河 / 桥"
    col.add_note(n, top)
    for i in range(n_extra):
        n = col.new_note(basic); n["Front"] = "word %d" % i; n["Back"] = "第 %d 个" % i
        if i < big_pics:
            name = "big-%03d.png" % i
            open(os.path.join(media, name), "wb").write(png(256, 256, i, True)); n["Back"] += ' <img src="%s">' % name
        col.add_note(n, sub)
    return col, top

def export(col, top, path, legacy):
    opts = ExportAnkiPackageOptions(with_scheduling=False, with_deck_configs=False, with_media=True, legacy=legacy)
    col.export_anki_package(out_path=path, options=opts, limit=DeckIdLimit(deck_id=top))

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
with tempfile.TemporaryDirectory() as d:
    col, top = build(d)
    export(col, top, os.path.join(out, "modern.apkg"), False)
    export(col, top, os.path.join(out, "legacy.apkg"), True)
    col.close()
# Anki 2.0 kept the collection as collection.anki2 and had no anki21 file; same schema 11, so rename inside the zip
with zipfile.ZipFile(os.path.join(out, "legacy.apkg")) as zi, zipfile.ZipFile(os.path.join(out, "anki2.apkg"), "w", zipfile.ZIP_DEFLATED) as zo:
    names = zi.namelist()
    for nm in names:
        if nm == "meta" or (nm == "collection.anki2" and "collection.anki21" in names): continue
        zo.writestr("collection.anki2" if nm == "collection.anki21" else nm, zi.read(nm))
big = sys.argv[2] if len(sys.argv) > 2 else None
if big:
    with tempfile.TemporaryDirectory() as d:
        col, top = build(d, 3000, 4, int(sys.argv[3]) if len(sys.argv) > 3 else 300)
        export(col, top, big, False)
        col.close()
for f in sorted(os.listdir(out)):
    p = os.path.join(out, f)
    with zipfile.ZipFile(p) as z: print(f, os.path.getsize(p), [(i.filename, i.file_size, i.compress_type) for i in z.infolist()])
