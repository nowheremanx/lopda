#!/usr/bin/env python3
"""Lo-PDA: build Card Box's sample deck, runtime/samples/cardbox-sample.apkg (decisions.md section 105), with Anki's own
exporter so it is the format people import. Everything in it is ours and MIT: the words, phrases and sentences come from
the english-travel course (registry/apps/english-travel/src/course-data.js), the pictures are that course's code-drawn
scenes (tools/cardbox-sample-art.mjs). The anki package (AGPL-3.0) is only a tool run on a developer's machine; none of
its code is in the repo. The same file is what the website offers for download, to show importing.
Each note's guid is fixed ("lopda-sample/<lesson>/<kind><n>"): a later version of the file, imported over a box made
from this one, is matched by guid like any re-import (decisions.md section 103): new notes are added, progress stays.
    python3 -m venv /tmp/ankivenv && /tmp/ankivenv/bin/pip install anki==26.9.5
    /tmp/ankivenv/bin/python tools/make-cardbox-sample.py
Copyright (c) 2026 Haowei Wu. MIT License."""
import os, re, json, subprocess, tempfile, zipfile
from anki.collection import Collection, ExportAnkiPackageOptions, DeckIdLimit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "runtime", "samples", "cardbox-sample.apkg")
TOP = "旅行英语示例 Sample"
LESSONS = ["u1-1", "u2-1", "u3-1", "u4-1", "u5-1", "u6-1"]   # one lesson of each unit

src = open(os.path.join(ROOT, "registry/apps/english-travel/src/course-data.js"), encoding="utf-8").read()
course = json.loads(re.search(r"var COURSE = (\{.*\});", src, re.S).group(1))
lessons = {l["id"]: l for l in course["lessons"]}
def guid(lesson, kind, key): return "lopda-sample/%s/%s/%s" % (lesson, kind, re.sub(r"[^a-z0-9.-]+", "-", key.lower()))

with tempfile.TemporaryDirectory() as d:
    col = Collection(os.path.join(d, "c.anki2"))
    media = col.media.dir()
    scenes = sorted({lessons[i]["scene"] for i in LESSONS})
    subprocess.run(["node", os.path.join(ROOT, "tools/cardbox-sample-art.mjs"), ROOT, media] + scenes, check=True)
    top = col.decks.id(TOP)
    basic = col.models.by_name("Basic"); rev = col.models.by_name("Basic (and reversed card)"); cloze = col.models.by_name("Cloze")
    for n_, lid in enumerate(LESSONS):
        l = lessons[lid]
        deck = col.decks.id("%s::%d %s %s" % (TOP, n_ + 1, l["title"]["zh"], l["title"]["en"]))
        pic = '<br><img src="%s.png">' % l["scene"]
        tags = ["sample", "unit%d" % l["unit"]]
        # the lesson's words, both ways, the scene on the Chinese side
        for w in l["teach"]:
            n = col.new_note(rev); n["Front"] = w["en"]; n["Back"] = w["zh"] + pic; n.tags = tags; n.guid = guid(lid, "w", w["en"])
            col.add_note(n, deck)
        # its phrases, English to Chinese
        for ph in l["phrases"]:
            n = col.new_note(basic); n["Front"] = ph["en"]; n["Back"] = ph["zh"]; n.tags = tags; n.guid = guid(lid, "p", ph["id"])
            col.add_note(n, deck)
        # one line as a cloze: the word the course blanks out
        line = next((x for x in l["lines"] if x.get("gap")), None)
        if line:
            g = line["gap"][0]
            text = re.sub(r"\b(%s)\b" % re.escape(g), r"{{c1::\1}}", line["en"], count=1, flags=re.I)
            if "{{c1::" in text:
                n = col.new_note(cloze); n["Text"] = text; n["Back Extra"] = line["zh"]; n.tags = tags; n.guid = guid(lid, "c", g)
                col.add_note(n, deck)
    opts = ExportAnkiPackageOptions(with_scheduling=False, with_deck_configs=False, with_media=True, legacy=False)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    col.export_anki_package(out_path=OUT, options=opts, limit=DeckIdLimit(deck_id=top))
    print(OUT, os.path.getsize(OUT), "notes", col.note_count(), "cards", col.card_count())
    col.close()
