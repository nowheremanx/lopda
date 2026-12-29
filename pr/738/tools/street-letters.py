"""experiments/street-game/letters.js: every character of GB 2312, JIS X 0208, Traditional Chinese (every CJK ideograph the
font has beyond the first two) and printable ASCII, as 8-dot bitmaps, from Fusion Pixel Font 8px (TakWolf, SIL OFL 1.1):
Simplified Chinese from the zh_hans BDF, Japanese kana and kanji from the ja BDF, Traditional Chinese from the zh_hant BDF.

    python3 tools/street-letters.py <zh_hans.bdf> <ja.bdf> <zh_hant.bdf> <its OFL.txt>

A one-off tool with no dependencies. Same letters as the game's own street names (tools/courier-names.py), only all of them.
"""
import base64, sys
from pathlib import Path

def jis0208():
    out = set()
    for hi in list(range(0xA1, 0xDD)) + list(range(0xE0, 0xFF)):          # rows 1-84: symbols, kana, Greek, Cyrillic, kanji
        for lo in range(0xA1, 0xFF):
            try: out.add(bytes([hi, lo]).decode("euc_jp"))
            except UnicodeDecodeError: pass
    return out

gb = {bytes([h, l]).decode("gb2312") for h in range(0xB0, 0xF8) for l in range(0xA1, 0xFF) if not (h == 0xD7 and l > 0xF9)}
want = gb | jis0208() | {chr(c) for c in range(0x20, 0x7F)}

def read_bdf(path):
    glyphs, code, box, rows, ascent = {}, 0, None, None, 7
    for line in Path(path).read_text("utf8").splitlines():
        w = line.split()
        if not w: continue
        if w[0] == "FONT_ASCENT": ascent = int(w[1])
        elif w[0] == "ENCODING": code = int(w[1])
        elif w[0] == "BBX": box = list(map(int, w[1:]))
        elif w[0] == "BITMAP": rows = []
        elif w[0] == "ENDCHAR":
            if code > 0:
                out, top = [0] * 8, ascent - 1 - box[1] - box[3]          # one row up: where the game has them
                for j, r in enumerate(rows):
                    v, wide = int(r, 16), len(r) * 4
                    for i in range(box[0]):
                        if v >> (wide - 1 - i) & 1 and 0 <= top + j < 8 and 0 <= box[2] + i < 8: out[top + j] |= 128 >> (box[2] + i)
                glyphs[chr(code)] = bytes(out)
            rows = None
        elif rows is not None: rows.append(w[0])
    return glyphs

zh, ja, hant = read_bdf(sys.argv[1]), read_bdf(sys.argv[2]), read_bdf(sys.argv[3])
glyphs = {}
for c in want:
    if c in gb and c in zh: glyphs[c] = zh[c]          # Simplified Chinese as the Simplified Chinese font draws it
    elif c in ja: glyphs[c] = ja[c]                    # Japanese kana and kanji as the Japanese font draws them
    elif c in zh: glyphs[c] = zh[c]
before = len(glyphs)
for c, g in hant.items():                              # Traditional Chinese: every ideograph the font has beyond the above
    if "\u4e00" <= c <= "\u9fff" and c not in glyphs: glyphs[c] = g
chars = "".join(sorted(glyphs))
chars_js = chars.replace("\\", "\\\\").replace('"', '\\"')
dots = base64.b64encode(b"".join(glyphs[c] for c in chars)).decode()
licence = Path(sys.argv[4]).read_text("utf8").strip().replace("*/", "* /")
(Path(__file__).resolve().parent.parent / "experiments/street-game/letters.js").write_text("""/* The characters of street names, 8 dots high, made by tools/street-letters.py (do not edit by hand): eight bytes for each of CHARS.
   These bitmaps are a modified version of Fusion Pixel Font 8px and stay under its licence, the SIL Open Font License 1.1,
   copied in full below; the rest of the page is MIT.

""" + licence + '\n*/\nvar STREET_LETTERS = { chars: "' + chars_js + '",\n  dots: "' + dots + '" };\nif (typeof module === "object") module.exports = STREET_LETTERS;\n', "utf8")
missing = sorted(want - set(glyphs))
print(len(chars), "characters;", len(missing), "of the wanted sets not in the font:", "".join(missing)[:80], ";", len(glyphs) - before, "Traditional Chinese ideographs added")
