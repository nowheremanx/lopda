/* The map core in plain JS. rust/src/lib.rs is the same program in Rust: same steps, same names, same order, so the two
   can be read side by side and their timings compared. Neither calls the canvas: a core turns the bytes of a vector tile
   (MVT, the protobuf format) into one byte per pixel, 0 ink .. 3 paper, and the page pastes that on the screen.

   addTile(bytes) -> id     decode one tile
   setSteps(numbers)        what to paint, in order (style.js): 5 numbers a step, [class, radius, toneA, toneB, mask]
   clear(w, h, px, py)      a paper-coloured screen; px, py shift the patterns so they stay put on the ground
   drawTile(id, left, top, size, x0, y0, x1, y1, useTable)   one tile as a square of `size` pixels, cut to x0..x1, y0..y1
   pixels() -> Uint8Array */
function makeJsCore() {
  "use strict";

  // Feature classes, the same numbers as in style.js and lib.rs.
  var GREEN = 0, WATER = 1, RIVER = 2, PIER = 3, BUILDING = 4, PLAZA = 5, PATH = 6, SERVICE = 7, MINOR = 8, MEDIUM = 9,
      MAJOR = 10, MOTORWAY = 11, RAIL = 12, BORDER = 13, TUNNEL = 14, CLASSES = 15, SKIP = -1;

  /* ---------- 1. decoding ---------- */

  // Protobuf is a row of fields: a varint tag (field number << 3 | wire type), then the value.
  var buf, pos;
  function varint() {
    var b, value = 0, scale = 1;
    do { b = buf[pos++]; value += (b & 127) * scale; scale *= 128; } while (b & 128);
    return value;
  }
  function skip(wire) {
    if (wire === 0) varint();
    else if (wire === 1) pos += 8;
    else if (wire === 2) { var n = varint(); pos += n; }
    else pos += 4;
  }
  function zigzag(n) { return (n >>> 1) ^ -(n & 1); }
  function text(from, to) {
    var s = "";
    for (var i = from; i < to; i++) s += String.fromCharCode(buf[i]);
    return s;
  }

  function classify(layer, kind, tunnel, rail, level, maritime) {
    switch (layer) {
      case "ocean": return WATER;
      case "water_polygons": return kind === "glacier" ? SKIP : WATER;
      case "water_lines": return tunnel ? SKIP : RIVER;
      case "pier_polygons": return PIER;
      case "buildings": return BUILDING;
      case "street_polygons": return tunnel ? SKIP : PLAZA;
      case "boundaries": return level === 2 && !maritime ? BORDER : SKIP;
      case "land":
        switch (kind) {
          case "forest": case "grass": case "meadow": case "orchard": case "vineyard": case "allotments":
          case "village_green": case "recreation_ground": case "heath": case "scrub": case "grassland":
          case "golf_course": case "park": case "garden": case "cemetery": return GREEN;
        }
        return SKIP;
      case "streets":
        if (rail) return tunnel ? SKIP : RAIL;
        if (tunnel) {
          switch (kind) {
            case "motorway": case "trunk": case "primary": case "secondary": case "tertiary": return TUNNEL;
          }
          return SKIP;
        }
        switch (kind) {
          case "motorway": return MOTORWAY;
          case "trunk": case "primary": return MAJOR;
          case "secondary": case "tertiary": return MEDIUM;
          case "unclassified": case "residential": case "living_street": case "pedestrian": case "busway": return MINOR;
          case "service": return SERVICE;
          case "footway": case "path": case "cycleway": case "steps": case "track": return PATH;
        }
        return SKIP;
    }
    return SKIP;
  }
  function wanted(layer) {
    return layer === "ocean" || layer === "water_polygons" || layer === "water_lines" || layer === "pier_polygons" ||
      layer === "buildings" || layer === "street_polygons" || layer === "boundaries" || layer === "land" || layer === "streets";
  }

  // One property value: a string, or a number (booleans are 0 and 1). Floats are not needed and read as 0.
  function readValue(end) {
    var value = 0;
    while (pos < end) {
      var tag = varint(), field = tag >>> 3, wire = tag & 7;
      if (field === 1) { var n = varint(); value = text(pos, pos + n); pos += n; }
      else if (wire === 0) { value = varint(); if (field === 6) value = zigzag(value); }
      else skip(wire);
    }
    return value;
  }

  /* A decoded tile: `points` holds x, y, x, y ... for everything; a part (a ring or a line) is a run of points, and a
     feature is a run of parts. partEnds[i] is where part i stops. */
  function decode(bytes) {
    buf = bytes; pos = 0;
    // A coordinate takes at least one byte, so this is always long enough.
    var tile = { points: new Int32Array(bytes.length), partEnds: [], byClass: [] }, used = { points: 0 };
    for (var c = 0; c < CLASSES; c++) tile.byClass.push([]);
    while (pos < bytes.length) {
      var tag = varint();
      if (tag >>> 3 === 3) { var n = varint(), end = pos + n; decodeLayer(tile, used, end); pos = end; }
      else skip(tag & 7);
    }
    tile.points = tile.points.slice(0, used.points);
    return tile;
  }

  // The keys and values a feature refers to come after the features, so a layer is read twice: first where things are.
  function decodeLayer(tile, used, end) {
    var name = "", features = [], keys = [], values = [], extent = 4096, n;
    while (pos < end) {
      var tag = varint(), field = tag >>> 3;
      if (field === 1) {
        n = varint(); name = text(pos, pos + n); pos += n;
        if (!wanted(name)) return;
      } else if (field === 2) { n = varint(); features.push(pos, pos + n); pos += n; }
      else if (field === 3) { n = varint(); keys.push(text(pos, pos + n)); pos += n; }
      else if (field === 4) { n = varint(); values.push(readValue(pos + n)); }
      else if (field === 5) extent = varint();
      else skip(tag & 7);
    }
    for (var i = 0; i < features.length; i += 2) {
      pos = features[i];
      decodeFeature(tile, used, features[i + 1], name, keys, values, extent);
    }
  }

  function decodeFeature(tile, used, end, layer, keys, values, extent) {
    var kind = "", tunnel = false, rail = false, level = 0, maritime = false, geometry = 0, geometryEnd = 0, n;
    while (pos < end) {
      var tag = varint(), field = tag >>> 3;
      if (field === 2) {
        n = varint();
        for (var tagsEnd = pos + n; pos < tagsEnd;) {
          var key = keys[varint()], value = values[varint()];
          if (key === "kind") kind = value;
          else if (key === "tunnel") tunnel = !!value;
          else if (key === "rail") rail = !!value;
          else if (key === "admin_level") level = value;
          else if (key === "maritime") maritime = !!value;
        }
      } else if (field === 4) { n = varint(); geometry = pos; geometryEnd = pos += n; }
      else skip(tag & 7);
    }
    var cls = classify(layer, kind, tunnel, rail, level, maritime);
    if (cls === SKIP) return;

    var f = { extent: extent, firstPoint: used.points, firstPart: tile.partEnds.length, lastPart: 0,
      minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    var x = 0, y = 0, points = tile.points, at = used.points;
    pos = geometry;
    while (pos < geometryEnd) {
      var command = varint(), count = command >>> 3;
      if ((command & 7) === 7) continue;                       // ClosePath: rings are always closed when they are filled
      if ((command & 7) === 1 && at > f.firstPoint) tile.partEnds.push(at);   // MoveTo starts a new part
      for (; count > 0; count--) {
        x += zigzag(varint()); y += zigzag(varint());
        points[at++] = x; points[at++] = y;
        if (x < f.minX) f.minX = x;
        if (x > f.maxX) f.maxX = x;
        if (y < f.minY) f.minY = y;
        if (y > f.maxY) f.maxY = y;
      }
    }
    if (at > f.firstPoint) tile.partEnds.push(at);
    used.points = at;
    f.lastPart = tile.partEnds.length;
    tile.byClass[cls].push(f);
  }

  /* ---------- 2. painting ---------- */

  var SKIP_TONE = 255, SOLID = 0xffff;
  var width = 0, height = 0, patternX = 0, patternY = 0, out = new Uint8Array(0);
  var clipX0, clipY0, clipX1, clipY1, toneA, toneB, mask;

  // The first pixel whose centre is at or right of (below) v.
  function pixel(v) { return Math.ceil(v - 0.5); }

  // One row of pixels from x = from up to, not including, x = to. The mask is a 4 x 4 pattern: 1 is toneA, 0 is toneB.
  function span(y, from, to) {
    if (from < clipX0) from = clipX0;
    if (to > clipX1) to = clipX1;
    var at = y * width + from, end = y * width + to;
    if (mask === SOLID) { for (; at < end; at++) out[at] = toneA; return; }
    var row = mask >> (((y + patternY) & 3) * 4) & 15;
    for (var x = from + patternX; at < end; at++, x++) {
      var tone = row >> (x & 3) & 1 ? toneA : toneB;
      if (tone !== SKIP_TONE) out[at] = tone;
    }
  }

  /* Filling. An edge is a side of a ring that crosses at least one row of pixel centres; it is good for the rows
     from..to and at row y it stands at x + (y + 0.5 - its y) * slope. */
  var edges = 0, eX, eY, eSlope, eFrom, eTo, eDir, nextEdge;
  var crossings = 0, cX, cEdge, firstEdge = new Int32Array(0);
  function room(n) {
    if (eX && eX.length >= n) return;
    n = Math.max(1024, n * 2);
    eX = new Float64Array(n); eY = new Float64Array(n); eSlope = new Float64Array(n);
    eFrom = new Int32Array(n); eTo = new Int32Array(n); eDir = new Int32Array(n); nextEdge = new Int32Array(n);
    cX = new Float64Array(n); cEdge = new Int32Array(n);
  }

  function addEdge(ax, ay, bx, by) {
    var dir = 1, t;
    if (ay > by) { t = ax; ax = bx; bx = t; t = ay; ay = by; by = t; dir = -1; }
    var from = Math.max(pixel(ay), clipY0), to = Math.min(pixel(by), clipY1);
    if (from >= to || (ax >= clipX1 && bx >= clipX1)) return;   // between two rows, off the screen, or right of it
    eX[edges] = ax; eY[edges] = ay; eSlope[edges] = (bx - ax) / (by - ay);
    eFrom[edges] = from; eTo[edges] = to; eDir[edges] = dir;
    edges++;
  }
  function edgeX(e, y) { return eX[e] + (y + 0.5 - eY[e]) * eSlope[e]; }

  function fill(tile, f, left, top, scale, useTable) {
    var points = tile.points, from = f.firstPoint, i, p, y, e;
    edges = 0;
    room((tile.partEnds[f.lastPart - 1] - from) / 2);
    for (p = f.firstPart; p < f.lastPart; p++) {
      var end = tile.partEnds[p];
      var ax = left + points[end - 2] * scale, ay = top + points[end - 1] * scale;   // the last point joins the first
      for (i = from; i < end; i += 2) {
        var bx = left + points[i] * scale, by = top + points[i + 1] * scale;
        addEdge(ax, ay, bx, by);
        ax = bx; ay = by;
      }
      from = end;
    }
    var y0 = clipY1, y1 = clipY0;
    for (e = 0; e < edges; e++) { if (eFrom[e] < y0) y0 = eFrom[e]; if (eTo[e] > y1) y1 = eTo[e]; }
    if (useTable) fillTable(y0, y1); else fillNaive(y0, y1);
  }

  // The plain way: for every row, ask every edge whether it crosses.
  function fillNaive(y0, y1) {
    var n = edges, from = eFrom, to = eTo;                     // locals: V8 reads them faster
    for (var y = y0; y < y1; y++) {
      crossings = 0;
      for (var e = 0; e < n; e++) {
        if (from[e] <= y && y < to[e]) { cX[crossings] = edgeX(e, y); cEdge[crossings] = e; crossings++; }
      }
      sortAndPaint(y);
    }
  }

  /* The edge table: edges are first filed under the row they start on (a linked list per row). Going down the rows,
     only the edges in play are kept, still in order from the row above; the ones that start here join at the end. */
  function fillTable(y0, y1) {
    var y, e, i, kept;
    if (firstEdge.length < height) firstEdge = new Int32Array(height);
    for (y = y0; y < y1; y++) firstEdge[y] = -1;
    for (e = 0; e < edges; e++) { nextEdge[e] = firstEdge[eFrom[e]]; firstEdge[eFrom[e]] = e; }
    crossings = 0;
    for (y = y0; y < y1; y++) {
      for (i = 0, kept = 0; i < crossings; i++) if (eTo[cEdge[i]] > y) cEdge[kept++] = cEdge[i];
      for (e = firstEdge[y]; e !== -1; e = nextEdge[e]) cEdge[kept++] = e;
      crossings = kept;
      for (i = 0; i < crossings; i++) cX[i] = edgeX(cEdge[i], y);
      sortAndPaint(y);
    }
  }

  // Sort the crossings of a row left to right, then paint where the winding number is not zero (so holes stay open).
  function sortAndPaint(y) {
    var xs = cX, es = cEdge, n = crossings, i, j, x, e, winding = 0, start = 0;
    for (i = 1; i < n; i++) {
      x = xs[i]; e = es[i];
      for (j = i; j > 0 && xs[j - 1] > x; j--) { xs[j] = xs[j - 1]; es[j] = es[j - 1]; }
      xs[j] = x; es[j] = e;
    }
    for (i = 0; i < n; i++) {
      if (winding === 0) start = xs[i];
      winding += eDir[es[i]];
      if (winding === 0) span(y, pixel(start), pixel(xs[i]));
    }
    if (winding !== 0) span(y, pixel(start), clipX1);          // its other side was dropped: it is right of the screen
  }

  /* Lines. Every piece of a line is a capsule: all the points within `r` of it. Round ends make the corners fit.
     On one row a capsule is one span, from the leftmost to the rightmost of its two circles and two long sides. */
  function capsule(ax, ay, bx, by, r) {
    var t;
    if (ay > by) { t = ax; ax = bx; bx = t; t = ay; ay = by; by = t; }
    if (Math.max(ax, bx) + r < clipX0 || Math.min(ax, bx) - r > clipX1) return;
    var y0 = Math.max(pixel(ay - r), clipY0), y1 = Math.min(pixel(by + r), clipY1);
    if (y0 >= y1) return;
    var dx = bx - ax, dy = by - ay, len = Math.sqrt(dx * dx + dy * dy);
    var nx = 0, ny = 0, slope = 0;
    if (dy > 0) { nx = dy / len * r; ny = dx / len * r; slope = dx / dy; }
    for (var y = y0; y < y1; y++) {
      var yc = y + 0.5, lo = Infinity, hi = -Infinity, d, h, x;
      d = yc - ay;
      if (d > -r && d < r) { h = Math.sqrt(r * r - d * d); lo = ax - h; hi = ax + h; }
      d = yc - by;
      if (d > -r && d < r) { h = Math.sqrt(r * r - d * d); if (bx - h < lo) lo = bx - h; if (bx + h > hi) hi = bx + h; }
      if (dy > 0) {
        d = yc - (ay - ny);                                    // the side on the right: starts at (ax + nx, ay - ny)
        if (d >= 0 && d <= dy) { x = ax + nx + d * slope; if (x < lo) lo = x; if (x > hi) hi = x; }
        d = yc - (ay + ny);                                    // the side on the left: starts at (ax - nx, ay + ny)
        if (d >= 0 && d <= dy) { x = ax - nx + d * slope; if (x < lo) lo = x; if (x > hi) hi = x; }
      }
      if (lo < hi) span(y, pixel(lo), pixel(hi));
    }
  }

  function stroke(tile, f, left, top, scale, r) {
    var points = tile.points, from = f.firstPoint;
    for (var p = f.firstPart; p < f.lastPart; p++) {
      var end = tile.partEnds[p], ax = left + points[from] * scale, ay = top + points[from + 1] * scale;
      for (var i = from + 2; i < end; i += 2) {
        var bx = left + points[i] * scale, by = top + points[i + 1] * scale;
        capsule(ax, ay, bx, by, r);
        ax = bx; ay = by;
      }
      from = end;
    }
  }

  /* ---------- 3. what the page calls ---------- */

  var tiles = [], steps = [];
  return {
    addTile: function (bytes) { tiles.push(decode(bytes)); return tiles.length - 1; },
    freeTile: function (id) { tiles[id] = null; },
    setSteps: function (numbers) { steps = numbers; },
    clear: function (w, h, px, py) {
      if (out.length !== w * h) out = new Uint8Array(w * h);
      width = w; height = h; patternX = px; patternY = py;
      out.fill(3);
    },
    drawTile: function (id, left, top, size, x0, y0, x1, y1, useTable) {
      var tile = tiles[id];
      clipX0 = x0; clipY0 = y0; clipX1 = x1; clipY1 = y1;
      for (var s = 0; s < steps.length; s += 5) {
        var features = tile.byClass[steps[s]], r = steps[s + 1];
        toneA = steps[s + 2]; toneB = steps[s + 3]; mask = steps[s + 4];
        for (var i = 0; i < features.length; i++) {
          var f = features[i], scale = size / f.extent;
          if (left + f.maxX * scale + r < x0 || left + f.minX * scale - r > x1 ||
              top + f.maxY * scale + r < y0 || top + f.minY * scale - r > y1) continue;
          if (r > 0) stroke(tile, f, left, top, scale, r); else fill(tile, f, left, top, scale, useTable);
        }
      }
    },
    pixels: function () { return out; },
    /* for the page's facts line */
    count: function (id) {
      var t = tiles[id], n = 0;
      for (var c = 0; c < CLASSES; c++) n += t.byClass[c].length;
      return { features: n, points: t.points.length / 2 };
    }
  };
}
if (typeof module === "object") module.exports = makeJsCore;
