/* Packs the repo's pixel font (sdk/fonts/lopix12.json, OFL) for the cores: 32 bytes a letter, in order of letter.
   4 bytes: the letter's code point << 8 | its width; then 14 rows of 2 bytes, the leftmost dot in the lowest bit. */
function packFont(font) {
  "use strict";
  var letters = Object.keys(font.glyphs).sort(function (a, b) { return a.codePointAt(0) - b.codePointAt(0); });
  var out = new DataView(new ArrayBuffer(letters.length * 32));
  letters.forEach(function (letter, i) {
    var parts = font.glyphs[letter].split(":"), width = +parts[0], bits = atob(parts[1]);
    out.setUint32(i * 32, letter.codePointAt(0) * 256 + width, true);
    for (var y = 0; y < 14; y++) {
      var row = 0;
      for (var x = 0; x < width; x++) { var at = y * width + x; if (bits.charCodeAt(at >> 3) >> (7 - (at & 7)) & 1) row |= 1 << x; }
      out.setUint16(i * 32 + 4 + y * 2, row, true);
    }
  });
  return new Uint8Array(out.buffer);
}
if (typeof module === "object") module.exports = packFont;
