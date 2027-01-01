"""The street names of registry/apps/courier-king as 8-dot bitmaps, from Fusion Pixel Font 8px (TakWolf, SIL OFL 1.1).

    python3 tools/courier-names.py <fusion-pixel-8px-proportional-sc-extra-400-normal.woff2> <its LICENSE>

A one-off tool: needs `pip install fonttools brotli pillow`. The font is the npm package @fontsource/fusion-pixel-8px-proportional-sc.
It reads the names out of src/00-map.js and writes src/08-names.js; run it again when a map gets a new name.
"""
import io, re, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

APP = Path(__file__).resolve().parent.parent / "registry/apps/courier-king/src"
text = (APP / "00-map.js").read_text("utf8")
used = "".join(re.findall(r'\["([\u4e00-\u9fff]+)", (?:"[a-z]\d|\d)', text))
chars = sorted(set(used))
font = TTFont(sys.argv[1]); font.flavor = None
buf = io.BytesIO(); font.save(buf); buf.seek(0)
missing = [c for c in chars if ord(c) not in font.getBestCmap()]
if missing: sys.exit("not in the font: " + "".join(missing))
face, out = ImageFont.truetype(buf, 8), []
probe = ImageDraw.Draw(Image.new("1", (8, 24))); probe.fontmode = "1"
top = min(probe.textbbox((0, 0), c, font=face)[1] for c in chars)      # the empty rows the font leaves above every character
for c in chars:
    im = Image.new("1", (8, 8)); d = ImageDraw.Draw(im); d.fontmode = "1"
    d.text((0, -top), c, fill=1, font=face)
    out.append('"%s":"%s"' % (c, "".join("%02x" % sum(bool(im.getpixel((x, y))) << (7 - x) for x in range(8)) for y in range(8))))
licence = Path(sys.argv[2]).read_text("utf8").strip().replace("*/", "* /")
(APP / "08-names.js").write_text("""/* 单王: the characters of the street names, 8 dots high, made by tools/courier-names.py (do not edit by hand). Each is eight rows of
   eight bits in hex. These bitmaps are a modified version of Fusion Pixel Font 8px and stay under its licence, the SIL Open Font
   License 1.1, copied in full below; the rest of the app is MIT.

""" + licence + "\n*/\nCK.NAMES = {" + ",\n  ".join(", ".join(out[i:i + 6]) for i in range(0, len(out), 6)) + "};\n", "utf8")
print(len(chars), "characters")
