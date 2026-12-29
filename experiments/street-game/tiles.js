/* What a game map needs of a vector tile (MVT, Shortbread schema: https://shortbread-tiles.org/schema/1.0/), nothing else.
   readTile(bytes) -> { streets: [{ kind, name, points }], lines: [{ name, points }] rivers and canals,
                        water: [{ rings }], green: [{ rings }], marks: [{ what, name, at }], lakes: [{ name, at }] }
   Points are in tile units, 0-1 across the tile. */
function readTile(bytes) {
  "use strict";
  var pos = 0, utf8 = new TextDecoder(), out = { streets: [], lines: [], water: [], green: [], marks: [], lakes: [] };
  var GREEN = { park: 1, garden: 1, forest: 1, grass: 1, village_green: 1, recreation_ground: 1, golf_course: 1, cemetery: 1, meadow: 1 };
  function varint() { var b, v = 0, s = 1; do { b = bytes[pos++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v; }
  function zigzag(n) { return (n >>> 1) ^ -(n & 1); }
  function skip(wire) { if (wire === 0) varint(); else if (wire === 1) pos += 8; else if (wire === 2) { var n = varint(); pos += n; } else pos += 4; }
  function chunk() { var n = varint(), from = pos; pos += n; return [from, pos]; }
  function text(c) { return utf8.decode(bytes.subarray(c[0], c[1])); }
  function fields(c, fn) { pos = c[0]; while (pos < c[1]) { var tag = varint(), at = pos; if (fn(tag >>> 3) !== true) { pos = at; skip(tag & 7); } } }
  /* what a point of interest would be drawn as, if as anything */
  function sort(p) {
    if (p.amenity === "place_of_worship") return p.religion === "christian" ? "church" : p.religion === "buddhist" || p.religion === "taoist" ? "temple" : "";
    if (p.tourism === "museum" || p.amenity === "theatre" || p.amenity === "arts_centre" || p.amenity === "townhall") return "hall";
    if (p.historic === "monument" || p.historic === "memorial" && p.tourism) return "stele";
    if (p.historic === "castle" || p.historic === "city_gate") return "gate";
    if (p.leisure === "stadium") return "stadium";
    if (p.man_made === "tower" && p["tower:type"] !== "communication") return "pagoda";
    if (p.shop === "mall" || p.shop === "department_store") return "mall";
    return "";
  }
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
    if (!/^(street_labels|ocean|water_polygons|water_polygons_labels|water_lines|water_lines_labels|land|pois|public_transport)$/.test(name)) return;
    function value(c) { var v = ""; fields(c, function (field) { if (field === 1) v = text(chunk()); else if (field === 7) v = varint() !== 0; else return false; return true; }); return v; }
    features.forEach(function (f) {
      var tags = [], shape = null, p = {}, x = 0, y = 0, parts = [], part = null;
      fields(f, function (field) { if (field === 2) tags = chunk(); else if (field === 4) shape = chunk(); else return false; return true; });
      for (pos = tags[0]; pos < tags[1];) { var k = varint(), v = varint(), back = pos; p[keys[k]] = value(values[v]); pos = back; }
      if (!shape || p.tunnel === true || name === "street_labels" && /(隧道|[Tt]unnel)$/.test(p.name || "")) return;       // the data does not always say that a tunnel is one
      var what = name === "land" ? GREEN[p.kind] : name === "pois" ? sort(p) : name === "public_transport" ? p.kind === "station" : name === "water_polygons" ? p.kind !== "glacier" : true;
      if (!what) return;
      for (pos = shape[0]; pos < shape[1];) {
        var cmd = varint(), n = cmd >>> 3;
        if ((cmd & 7) === 7) continue;
        for (; n > 0; n--) {
          x += zigzag(varint()); y += zigzag(varint());
          if ((cmd & 7) === 1) parts.push(part = []);
          part.push([x / extent, y / extent]);
        }
      }
      var at = parts[0][0], here = at[0] >= 0 && at[0] < 1 && at[1] >= 0 && at[1] < 1;
      if (name === "street_labels") parts.forEach(function (q) { if (q.length > 1) out.streets.push({ kind: p.kind, name: p.name || "", points: q }); });
      else if (name === "water_lines" || name === "water_lines_labels") { if (p.kind === "river" || p.kind === "canal") parts.forEach(function (q) { if (q.length > 1) out.lines.push({ name: p.name || "", points: q }); }); }
      else if (name === "ocean" || name === "water_polygons") out.water.push({ rings: parts });
      else if (name === "land") out.green.push({ rings: parts });
      else if (name === "water_polygons_labels") { if (here && p.name) out.lakes.push({ name: p.name, at: at }); }
      else if (here && p.name) out.marks.push({ what: name === "pois" ? what : "station", name: p.name, at: at });
    });
  }
  var end = [0, bytes.length];
  fields(end, function (field) { if (field !== 3) return false; var c = chunk(), back = pos; layer(c); pos = back; return true; });
  return out;
}
if (typeof module === "object") module.exports = readTile;
