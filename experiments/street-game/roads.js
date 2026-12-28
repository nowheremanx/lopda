/* The named streets of a vector tile (MVT, Shortbread schema: https://shortbread-tiles.org/schema/1.0/), nothing else.
   readStreets(bytes) -> [{ kind, name, points: [[x, y], ...] }], the points in tile units, 0-1 across the tile. */
function readStreets(bytes) {
  "use strict";
  var pos = 0, utf8 = new TextDecoder(), out = [];
  function varint() { var b, v = 0, s = 1; do { b = bytes[pos++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v; }
  function zigzag(n) { return (n >>> 1) ^ -(n & 1); }
  function skip(wire) { if (wire === 0) varint(); else if (wire === 1) pos += 8; else if (wire === 2) { var n = varint(); pos += n; } else pos += 4; }
  function chunk() { var n = varint(), from = pos; pos += n; return [from, pos]; }
  function text(c) { return utf8.decode(bytes.subarray(c[0], c[1])); }
  function fields(c, fn) { pos = c[0]; while (pos < c[1]) { var tag = varint(), at = pos; if (fn(tag >>> 3) !== true) { pos = at; skip(tag & 7); } } }
  function layer(c) {
    var name = "", features = [], keys = [], values = [], extent = 4096;
    fields(c, function (field) {
      if (field === 1) name = text(chunk());
      else if (field === 2) features.push(chunk());
      else if (field === 3) keys.push(text(chunk()));
      else if (field === 4) values.push(chunk());
      else if (field === 5) extent = varint();
      else return false;
      return true;
    });
    if (name !== "street_labels") return;
    function value(c) { var v = ""; fields(c, function (field) { if (field === 1) v = text(chunk()); else if (field === 7) v = varint() !== 0; else return false; return true; }); return v; }
    features.forEach(function (f) {
      var tags = [], shape = null, p = {}, x = 0, y = 0, line = null;
      fields(f, function (field) { if (field === 2) tags = chunk(); else if (field === 4) shape = chunk(); else return false; return true; });
      for (pos = tags[0]; pos < tags[1];) { var k = varint(), v = varint(), back = pos; p[keys[k]] = value(values[v]); pos = back; }
      if (!shape || p.tunnel === true) return;
      for (pos = shape[0]; pos < shape[1];) {
        var cmd = varint(), n = cmd >>> 3;
        if ((cmd & 7) === 7) continue;
        for (; n > 0; n--) {
          x += zigzag(varint()); y += zigzag(varint());
          if ((cmd & 7) === 1) { line = { kind: p.kind, name: p.name || "", points: [] }; out.push(line); }
          line.points.push([x / extent, y / extent]);
        }
      }
    });
  }
  var end = [0, bytes.length];
  fields(end, function (field) { if (field !== 3) return false; var c = chunk(), back = pos; layer(c); pos = back; return true; });
  return out.filter(function (l) { return l.points.length > 1; });
}
if (typeof module === "object") module.exports = readStreets;
