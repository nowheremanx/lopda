/* A made-up city as one zoom 14 vector tile, for trying the cores with no network and for check.mjs. Nothing here comes
   from OpenStreetMap: a turned street grid, a river and a park, about as much work as a tile of Midtown Manhattan, whose
   buildings are also a single feature holding thousands of outlines. The same bytes every time. */
function makeDemoTile() {
  "use strict";
  var seed = 1986;
  function random() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  /* writing protobuf */
  function varint(out, n) { while (n > 127) { out.push(n % 128 + 128); n = Math.floor(n / 128); } out.push(n); }
  function append(out, bytes) { for (var i = 0; i < bytes.length; i++) out.push(bytes[i]); }
  function field(out, number, bytes) { varint(out, number * 8 + 2); varint(out, bytes.length); append(out, bytes); }
  function str(s) { return Array.from(new TextEncoder().encode(s)); }
  function geometry(parts, closed) {
    var out = [], x = 0, y = 0;
    function to(p) { var dx = p[0] - x, dy = p[1] - y; varint(out, dx < 0 ? -dx * 2 - 1 : dx * 2); varint(out, dy < 0 ? -dy * 2 - 1 : dy * 2); x = p[0]; y = p[1]; }
    parts.forEach(function (part) {
      varint(out, 1 << 3 | 1); to(part[0]);
      varint(out, (part.length - 1) << 3 | 2); part.slice(1).forEach(to);
      if (closed) varint(out, 1 << 3 | 7);
    });
    return out;
  }
  var tile = [];
  /* features: [{ kind, parts, tunnel, name }, ...]; `key` is what the layer calls its kind */
  function layer(name, type, features, key) {
    var body = [], strings = [];
    function index(s) { var i = strings.indexOf(s); return i < 0 ? strings.push(s) - 1 : i; }
    field(body, 1, str(name));
    var written = features.map(function (f) {
      var one = [], tags = [];
      varint(tags, 0); varint(tags, index(f.kind));
      if (f.tunnel) { varint(tags, 1); varint(tags, index(true)); }
      if (f.name) { varint(tags, 2); varint(tags, index(f.name)); }
      field(one, 2, tags);
      one.push(3 * 8, type);
      field(one, 4, geometry(f.parts, type === 3));
      return one;
    });
    written.forEach(function (one) { field(body, 2, one); });
    [key || "kind", "tunnel", "name"].forEach(function (k) { field(body, 3, str(k)); });
    strings.forEach(function (s) { var v = []; if (s === true) v.push(7 * 8, 1); else field(v, 1, str(s)); field(body, 4, v); });
    varint(body, 5 * 8); varint(body, 4096);
    varint(body, 15 * 8); varint(body, 2);
    field(tile, 3, body);
  }

  /* the city, in its own turned coordinates: u along the avenues' numbers, v along the streets' */
  var C = Math.cos(0.5), S = Math.sin(0.5), LO = -200, HI = 4296, AVENUE = 520, STREET = 170;
  function at(u, v) { return [Math.round(u * C - v * S + 1400), Math.round(u * S + v * C - 400)]; }
  function inside(p) { return p[0] > LO && p[0] < HI && p[1] > LO && p[1] < HI; }
  function river(v) { return -520 + 60 * Math.sin(v / 500); }     // the bank, as u

  var bank = [], v, u, i;
  for (v = -3000; v <= 6000; v += 120) bank.push(at(river(v), v));
  layer("water_polygons", 3, [{ kind: "river", parts: [bank.concat([at(-4000, 6000), at(-4000, -3000)])] }]);
  layer("land", 3, [{ kind: "park", parts: [[at(1040, 1020), at(2080, 1020), at(2080, 2380), at(1040, 2380)]] }]);

  var houses = [];
  for (u = -520; u < 6000; u += AVENUE) for (v = -3000; v < 6000; v += STREET) {
    if (u >= 1040 && u < 2080 && v >= 1020 && v < 2380) continue;
    // two rows of houses back to back in every block
    for (var side = 0; side < 2; side++) {
      var from = u + 40;
      while (from < u + AVENUE - 40) {
        var w = 16 + random() * 34, to = Math.min(from + w, u + AVENUE - 34), y0 = v + (side ? 88 : 22), y1 = y0 + 40 + random() * 22;
        if (inside(at(from, y0))) {
          var ring = [at(from, y0), at(to, y0)], notch = random() * 12;
          if (random() < 0.8) ring.push(at(to, y1 - notch - 6), at(to - w * 0.3, y1 - notch - 6), at(to - w * 0.3, y1), at(from + w * 0.2, y1), at(from + w * 0.2, y1 - notch - 3), at(from, y1 - notch - 3));
          else ring.push(at(to, y1), at(from, y1));
          houses.push(ring);
        }
        from = to + (random() < 0.15 ? 9 : 2);
      }
    }
  }
  layer("buildings", 3, [{ kind: "", parts: houses }]);

  var streets = [];
  function line(kind, a, b, n, name) {
    var parts = [], run = [];
    for (i = 0; i <= n; i++) {
      var p = at(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
      if (inside(p)) run.push(p); else { if (run.length > 1) parts.push(run); run = []; }
    }
    if (run.length > 1) parts.push(run);
    if (parts.length) streets.push({ kind: kind, parts: parts, name: name });
  }
  var row = 0, avenue = 0, AVENUES = ["钟楼路", "Harbor Avenue", "图书馆大街", "Mill Road", "东环路", "Garden Avenue", "学院路", "Station Road", "灯塔路"];
  for (v = -3060; v < 6000; v += STREET) {
    var called = ++row % 2 ? "第" + row + "街" : "East " + row + " Street";
    if (v > 1020 && v < 2300) { line("residential", [-480, v], [1040, v], 24, called); line("residential", [2080, v], [6000, v], 48, called); }
    else line((v + 3060) % (STREET * 8) ? "residential" : "secondary", [-480, v], [6000, v], 80, called);
  }
  for (u = -520 + AVENUE; u < 6000; u += AVENUE) {
    called = AVENUES[avenue++ % AVENUES.length];
    if (u > 1040 && u < 2080) { line("primary", [u, -3000], [u, 1020], 40, called); line("primary", [u, 2380], [u, 6000], 40, called); }
    else line(u % (AVENUE * 2) ? "primary" : "tertiary", [u, -3000], [u, 6000], 90, called);
  }
  line("primary", [3200, -3000], [300, 6000], 120, "斜街");
  line("motorway", [-440, -3000], [-440, 6000], 90, "滨河快速路");
  var named = streets.slice();
  for (i = 0; i < 9; i++) line("footway", [1040 + random() * 1040, 1020], [1040 + random() * 1040, 2380], 12);
  streets.push({ kind: "trunk", parts: [[at(-1700, 1870), at(-480, 1870)]], tunnel: true });
  layer("streets", 2, streets);
  layer("street_labels", 2, named);
  function spot(kind, name, u, v) { return { kind: kind, name: name, parts: [[at(u, v)]] }; }
  layer("public_transport", 1, [spot("station", "钟楼站", 0, 1700), spot("station", "Harbor Avenue", 520, 850), spot("station", "公园东门", 2080, 1700), spot("bus_stop", "不该出现", 900, 900)]);
  layer("pois", 1, [spot("museum", "造船厂旧址博物馆", 300, 400), spot("attraction", "Old Clock Tower", 1560, 1700), spot("museum", "Museum of Unsent Letters", 2400, 500),
    spot("museum", "\u0e01\u0e02 not in the font", 2500, 1500)], "tourism");
  layer("place_labels", 1, [spot("suburb", "河滨区", 900, 3000), spot("neighbourhood", "Old Town", 3000, 200)]);
  return new Uint8Array(tile);
}
if (typeof module === "object") module.exports = makeDemoTile;
