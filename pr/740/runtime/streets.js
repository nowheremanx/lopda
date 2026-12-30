/*
 * Lo-PDA runtime: read Shortbread vector tiles (MVT) and turn a place into a street plan in metres,
 * centred on the chosen point. Experimental; no PAD surface yet. Based on experiments/street-game/
 * (tiles.js, index.html's mercator / worldAt / inside, marks.js's FAMOUS).
 *
 *   LopdaStreets.readTile(bytes) -> { streets, lines, water, green, marks, lakes }  (tile units 0-1)
 *   LopdaStreets.tilesFor(lat, lon, reach) -> [{x, y}]                              (z14, wrapped x)
 *   LopdaStreets.join(tiles, lat, lon, reach) -> plan without name and letters      (metres, 0.1 m)
 *   LopdaStreets.load(place, env) -> Promise<plan>                                  (fetch, url, letters, timers; AbortController if there is one;
 *                                                                                    env.signal, an AbortSignal: aborting it stops the load, code "stopped")
 *   LopdaStreets.letters(plan, font) -> {char: hex}                                 (the font's dots for the names in a plan)
 *
 * Plan: {v:1, name, reach, credit, streets, lines, water, green, lakes, marks, letters}.
 * No latitude, longitude, tile number or address is ever put into a plan. Bad tiles throw on bounds
 * errors rather than looping; load turns failed reads into an "offline" error.
 *
 * Street data \u00a9 OpenStreetMap contributors (https://www.openstreetmap.org/copyright).
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function () {
  "use strict";

  var root = typeof window !== "undefined" ? window : this;
  var N = 16384, EARTH = 40075017, TIMEOUT = 15000, MAX_TILES = 64, MAX_JOBS = 4;
  var CREDIT = "\u00a9 OpenStreetMap contributors";
  var GREEN = { park: 1, garden: 1, forest: 1, grass: 1, village_green: 1, recreation_ground: 1, golf_course: 1, cemetery: 1, meadow: 1 };
  var LAYERS = /^(street_labels|ocean|water_polygons|water_polygons_labels|water_lines|water_lines_labels|land|pois|public_transport)$/;
  var TUNNEL = /(隧道|[Tt]unnel)$/;
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  /* [what, name, latitude, longitude] — the list from marks.js, without its pictures */
  var FAMOUS = [
    ["loop", "央视大楼", 39.9153, 116.4642], ["vase", "中国尊", 39.9118, 116.4608], ["gate", "天安门", 39.9087, 116.3975], ["altar", "天坛", 39.8822, 116.4066], ["gate", "前门", 39.8990, 116.3920],
    ["pearl", "东方明珠", 31.2397, 121.4998], ["twist", "上海中心", 31.2335, 121.5055], ["clock", "海关大楼", 31.2378, 121.4855],
    ["waist", "广州塔", 23.1065, 113.3245], ["masts", "赛格广场", 22.5431, 114.0820], ["bell", "西安钟楼", 34.2610, 108.9423], ["pagoda", "大雁塔", 34.2197, 108.9594], ["stele", "解放碑", 29.5575, 106.5772],
    ["iron", "埃菲尔铁塔", 48.8584, 2.2945], ["twins", "巴黎圣母院", 48.8530, 2.3499], ["pyramid", "卢浮宫", 48.8610, 2.3358], ["arch", "凯旋门", 48.8738, 2.2950],
    ["spire", "帝国大厦", 40.7484, -73.9857], ["spire", "克莱斯勒大厦", 40.7516, -73.9755], ["museum", "中央车站", 40.7527, -73.9772], ["clock", "大本钟", 51.5007, -0.1246], ["dome", "圣保罗大教堂", 51.5138, -0.0984], ["iron", "东京塔", 35.6586, 139.7454]
  ];
  var EMPTY_TILE = { streets: [], lines: [], water: [], green: [], marks: [], lakes: [] };
  var running = false;

  function fail(code, msg) {
    var e = new Error(msg || code);
    e.code = code;
    return e;
  }

  function r1(v) {
    var q = Math.round(v * 10) / 10;
    return q === 0 ? 0 : q;
  }

  function dist(a, b) {
    var x = a[0] - b[0], y = a[1] - b[1];
    return Math.sqrt(x * x + y * y);
  }

  function validPos(lat, lon) {
    return typeof lat === "number" && typeof lon === "number" && isFinite(lat) && isFinite(lon) &&
      Math.abs(lat) <= 85.05112878 && Math.abs(lon) <= 180;
  }

  function validReach(reach) {
    return typeof reach === "number" && isFinite(reach) && reach > 0 && reach <= 6400;
  }

  function mercator(lat, lon) {
    var s = Math.sin(lat * Math.PI / 180);
    return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
  }

  /* UTF-8 without TextDecoder, so readTile has no global dependency at all */
  function utf8(bytes, from, to) {
    var s = "", i = from, c, d, e, f, cp;
    if (to > bytes.length) to = bytes.length;
    while (i < to) {
      c = bytes[i++];
      if (c < 0x80) { s += String.fromCharCode(c); continue; }
      if (c >= 0xc2 && c <= 0xdf) {
        if (i >= to) { s += "\uFFFD"; break; }
        d = bytes[i++];
        if ((d & 0xc0) !== 0x80) { s += "\uFFFD"; i--; continue; }
        s += String.fromCharCode(((c & 31) << 6) | (d & 63));
      } else if (c >= 0xe0 && c <= 0xef) {
        if (i + 1 >= to) { s += "\uFFFD"; break; }
        d = bytes[i++]; e = bytes[i++];
        if ((d & 0xc0) !== 0x80 || (e & 0xc0) !== 0x80 || (c === 0xe0 && d < 0xa0) || (c === 0xed && d >= 0xa0)) {
          s += "\uFFFD"; i -= 2; continue;
        }
        s += String.fromCharCode(((c & 15) << 12) | ((d & 63) << 6) | (e & 63));
      } else if (c >= 0xf0 && c <= 0xf4) {
        if (i + 2 >= to) { s += "\uFFFD"; break; }
        d = bytes[i++]; e = bytes[i++]; f = bytes[i++];
        if ((d & 0xc0) !== 0x80 || (e & 0xc0) !== 0x80 || (f & 0xc0) !== 0x80 || (c === 0xf0 && d < 0x90) || (c === 0xf4 && d >= 0x90)) {
          s += "\uFFFD"; i -= 3; continue;
        }
        cp = (((c & 7) << 18) | ((d & 63) << 12) | ((e & 63) << 6) | (f & 63)) - 0x10000;
        s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      } else s += "\uFFFD";
    }
    return s;
  }

  /* readTile(bytes): the same output as experiments/street-game/tiles.js, with bounds checks so that
     truncated or hostile bytes cannot run off the end or spin in a geometry loop. */
  function readTile(bytes) {
    if (!bytes || typeof bytes.length !== "number" || bytes.length > 8 * 1024 * 1024) throw fail("offline", "bad tile");
    var pos = 0, out = { streets: [], lines: [], water: [], green: [], marks: [], lakes: [] };

    function need(n) { if (n < 0 || pos + n > bytes.length) throw fail("offline", "bad tile"); }
    function varint() {
      var b, v = 0, s = 1, k = 0;
      do {
        if (pos >= bytes.length || k++ > 10) throw fail("offline", "bad tile");
        b = bytes[pos++];
        v += (b & 127) * s;
        s *= 128;
      } while (b & 128);
      return v;
    }
    function zigzag(n) { return (n >>> 1) ^ -(n & 1); }
    function skip(wire) {
      var n;
      if (wire === 0) varint();
      else if (wire === 1) { need(8); pos += 8; }
      else if (wire === 2) { n = varint(); need(n); pos += n; }
      else if (wire === 5) { need(4); pos += 4; }
      else throw fail("offline", "bad tile");
    }
    function chunk() {
      var n = varint(), from = pos;
      need(n);
      pos += n;
      return [from, pos];
    }
    function fields(c, fn) {
      var tag, at;
      if (c[0] < 0 || c[1] > bytes.length || c[0] > c[1]) throw fail("offline", "bad tile");
      pos = c[0];
      while (pos < c[1]) {
        tag = varint(); at = pos;
        if (fn(tag >>> 3) !== true) { pos = at; skip(tag & 7); }
      }
    }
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
      var name = "", features = [], keys = [], values = [], extent = 4096, part;
      fields(c, function (field) {
        if (field === 1) { part = chunk(); name = utf8(bytes, part[0], part[1]); }
        else if (field === 2) features.push(chunk());
        else if (field === 3) { part = chunk(); keys.push(utf8(bytes, part[0], part[1])); }
        else if (field === 4) values.push(chunk());
        else if (field === 5) extent = varint();
        else return false;
        return true;
      });
      if (!LAYERS.test(name)) return;
      if (!(extent > 0 && extent <= 1e9)) throw fail("offline", "bad tile");
      function value(c) {
        var v = "", part;
        fields(c, function (field) {
          if (field === 1) { part = chunk(); v = utf8(bytes, part[0], part[1]); }
          else if (field === 7) v = varint() !== 0;
          else return false;
          return true;
        });
        return v;
      }
      features.forEach(function (f) {
        var tags = null, shape = null, p = {}, x = 0, y = 0, parts = [], part = null, here, at, what;
        fields(f, function (field) {
          if (field === 2) tags = chunk();
          else if (field === 4) shape = chunk();
          else return false;
          return true;
        });
        if (!tags) return;
        for (pos = tags[0]; pos < tags[1];) {
          var k = varint(), v = varint(), back = pos;
          if (keys[k] !== undefined && values[v] !== undefined) p[keys[k]] = value(values[v]);
          pos = back;
        }
        if (!shape || p.tunnel === true || name === "street_labels" && TUNNEL.test(p.name || "")) return;
        what = name === "land" ? GREEN[p.kind] : name === "pois" ? sort(p) : name === "public_transport" ? p.kind === "station" : name === "water_polygons" ? p.kind !== "glacier" : true;
        if (!what) return;
        for (pos = shape[0]; pos < shape[1];) {
          var cmd = varint(), n = cmd >>> 3;
          if ((cmd & 7) === 7) continue;
          if (n > 1000000) throw fail("offline", "bad tile");
          for (; n > 0; n--) {
            if (pos >= shape[1]) throw fail("offline", "bad tile");
            x += zigzag(varint()); y += zigzag(varint());
            if ((cmd & 7) === 1) parts.push(part = []);
            if (!part) throw fail("offline", "bad tile");
            part.push([x / extent, y / extent]);
          }
        }
        if (!parts.length || !parts[0].length) return;
        at = parts[0][0]; here = at[0] >= 0 && at[0] < 1 && at[1] >= 0 && at[1] < 1;
        if (name === "street_labels") parts.forEach(function (q) { if (q.length > 1) out.streets.push({ kind: p.kind, name: p.name || "", points: q }); });
        else if (name === "water_lines" || name === "water_lines_labels") { if (p.kind === "river" || p.kind === "canal") parts.forEach(function (q) { if (q.length > 1) out.lines.push({ name: p.name || "", points: q }); }); }
        else if (name === "ocean" || name === "water_polygons") out.water.push({ rings: parts });
        else if (name === "land") out.green.push({ rings: parts });
        else if (name === "water_polygons_labels") { if (here && p.name) out.lakes.push({ name: p.name, at: at }); }
        else if (here && p.name) out.marks.push({ what: name === "pois" ? what : "station", name: p.name, at: at });
      });
    }
    fields([0, bytes.length], function (field) {
      if (field !== 3) return false;
      var c = chunk(), back = pos;
      layer(c);
      pos = back;
      return true;
    });
    return out;
  }

  /* the parts of a line inside the square 0-1, as in index.html's inside() */
  function inside(p) {
    var out = [], run = null;
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i], t0 = 0, t1 = 1, ok = true;
      for (var k = 0; k < 2; k++) {
        var d = b[k] - a[k];
        if (d === 0) { if (a[k] < 0 || a[k] > 1) ok = false; continue; }
        var u = (0 - a[k]) / d, v = (1 - a[k]) / d;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (!ok || t0 >= t1) { run = null; continue; }
      var from = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0];
      var to = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
      if (!run || t0 > 0) { run = [from]; out.push(run); }
      run.push(to); if (t1 < 1) run = null;
    }
    return out;
  }

  function tilesFor(lat, lon, reach) {
    if (!validPos(lat, lon) || !validReach(reach)) return [];
    var n = N, c = mercator(lat, lon), metre = 1 / (EARTH * Math.cos(lat * Math.PI / 180));
    var y0 = Math.floor((c[1] - reach * metre) * n), y1 = Math.floor((c[1] + reach * metre) * n);
    var x0 = Math.floor((c[0] - reach * metre) * n), x1 = Math.floor((c[0] + reach * metre) * n);
    var xs = [], seen = {}, out = [], i, x, y, wx;
    for (i = x0; i <= x1; i++) {
      wx = ((i % n) + n) % n;
      if (!seen[wx]) { seen[wx] = 1; xs.push(wx); }
    }
    for (y = y0; y <= y1; y++) {
      if (y < 0 || y >= n) continue;
      for (i = 0; i < xs.length; i++) { x = xs[i]; out.push({ x: x, y: y }); }
    }
    return out;
  }

  /* tile units of the tile at (x, y) -> metres from the centre c */
  function metres(x, y, c, metre) {
    return function (q) { return [r1(((x + q[0]) / N - c[0]) / metre), r1(((y + q[1]) / N - c[1]) / metre)]; };
  }
  function area(l, to) {
    return l.map(function (a) { return { rings: a.rings.map(function (r) { return r.map(to); }) }; });
  }
  function streetsInto(out, l, to) {
    l.forEach(function (s) {
      inside(s.points).forEach(function (part) { out.push({ kind: s.kind, name: s.name, points: part.map(to) }); });
    });
  }

  function join(tiles, lat, lon, reach) {
    if (!validPos(lat, lon) || !validReach(reach)) throw fail("empty", "invalid position");
    var c = mercator(lat, lon), metre = 1 / (EARTH * Math.cos(lat * Math.PI / 180)), cx = c[0] * N;
    var world = { streets: [], lines: [], water: [], green: [], lakes: [], marks: [] };
    var list = tiles || [], i;
    for (i = 0; i < list.length; i++) {
      var j = list[i];
      if (!j || !j.tile) continue;
      var t = j.tile, dx = j.x - cx;
      /* place a wrapped tile next to the centre, so longitude 179.999 joins -179.999 smoothly */
      if (dx > N / 2) dx -= N; else if (dx < -N / 2) dx += N;
      var to = metres(cx + dx, j.y, c, metre);
      world.lines = world.lines.concat(t.lines.map(function (l) { return { name: l.name, points: l.points.map(to) }; }));
      world.water = world.water.concat(area(t.water, to));
      world.green = world.green.concat(area(t.green, to));
      world.lakes = world.lakes.concat(t.lakes.map(function (l) { return { name: l.name, at: to(l.at) }; }));
      world.marks = world.marks.concat(t.marks.map(function (m) { return { what: m.what, name: m.name, at: to(m.at) }; }));
      streetsInto(world.streets, t.streets, to);
    }
    /* the buildings everybody knows, and nothing small in their place */
    var known = [];
    for (i = 0; i < FAMOUS.length; i++) {
      var f = FAMOUS[i], m = mercator(f[2], f[3]);
      var at = [r1((m[0] - c[0]) / metre), r1((m[1] - c[1]) / metre)];
      if (Math.abs(at[0]) < reach && Math.abs(at[1]) < reach) known.push({ what: f[0], name: f[1], at: at, famous: true });
    }
    world.marks = known.concat(world.marks.filter(function (m) {
      return !known.some(function (k) { return dist(k.at, m.at) < 150; });
    }).sort(function (a, b) { return dist(a.at, [0, 0]) - dist(b.at, [0, 0]); }));
    return { v: 1, name: "", reach: reach, credit: CREDIT,
      streets: world.streets, lines: world.lines, water: world.water, green: world.green,
      lakes: world.lakes, marks: world.marks, letters: {} };
  }

  function decodeBase64(s) {
    var out = "", acc = 0, bits = 0, i, c;
    s = String(s || "");
    for (i = 0; i < s.length; i++) {
      c = B64.indexOf(s.charAt(i));
      if (c < 0) continue;
      acc = (acc << 6) | c; bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((acc >> bits) & 255); }
    }
    return out;
  }

  /* the characters used by the names in the plan that the font has, encoded as generate.js's letter() */
  function lettersFor(plan, font) {
    var out = {}, chars = font && font.chars, raw = decodeBase64(font && font.dots), at = {}, i, k, names, s, c, idx, h;
    if (typeof chars !== "string" || typeof raw !== "string") return out;
    for (i = 0; i < chars.length; i++) {
      c = chars.charAt(i);
      if (at[c] == null) at[c] = i;
    }
    names = [plan.name];
    ["streets", "lines", "lakes", "marks"].forEach(function (key) {
      plan[key].forEach(function (item) { names.push(item.name || ""); });
    });
    for (i = 0; i < names.length; i++) {
      s = names[i] || "";
      for (k = 0; k < s.length; k++) {
        c = s.charAt(k); idx = at[c];
        if (idx == null || out[c] || idx * 8 + 8 > raw.length) continue;
        h = "";
        for (var b = 0; b < 8; b++) h += (256 + raw.charCodeAt(idx * 8 + b)).toString(16).slice(1);
        out[c] = h;
      }
    }
    return out;
  }

  /* job: {over, ends}: a load that has failed stops here, so that nothing more is asked of the map's host */
  function attempt(url, env, job) {
    return new Promise(function (resolve, reject) {
      var done = false, timer = null, p, ctl = typeof env.AbortController === "function" ? new env.AbortController() : null;
      if (job.over) { reject(job.why || fail("offline", "stopped")); return; }
      function end() { settle(true, job.why || fail("offline", "stopped")); }
      job.ends.push(end);
      function settle(rejectIt, val) {
        if (done) return;
        done = true;
        if (timer !== null && env.clearTimeout) env.clearTimeout(timer);
        job.ends.splice(job.ends.indexOf(end), 1);
        if (rejectIt && ctl) ctl.abort();
        if (rejectIt) reject(val); else resolve(val);
      }
      try {
        if (env.setTimeout) timer = env.setTimeout(function () { settle(true, fail("offline", "tile timeout")); }, TIMEOUT);
      } catch (e) { settle(true, fail("offline", "no timer")); return; }
      try { p = ctl ? env.fetch(url, { signal: ctl.signal }) : env.fetch(url); } catch (e) { settle(true, fail("offline", "fetch failed")); return; }
      if (!p || typeof p.then !== "function") { settle(true, fail("offline", "bad fetch")); return; }
      p.then(function (r) {
        if (done) return;
        try {
          if (r && (r.status === 404 || r.status === 204)) { settle(false, EMPTY_TILE); return; }
          if (!r || !r.ok || typeof r.arrayBuffer !== "function") {
            var no = fail("offline", "HTTP " + (r && r.status));
            no.final = !!r && r.status >= 400 && r.status < 500;      // refused or asked to slow down: do not knock again
            settle(true, no); return;
          }
          return r.arrayBuffer();
        } catch (e) { settle(true, fail("offline", "read failed")); }
      }).then(function (buf) {
        if (buf === undefined || done) return;
        try {
          var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
          settle(false, readTile(bytes));
        } catch (e) { settle(true, fail("offline", "bad tile")); }
      }, function () { settle(true, fail("offline", "fetch rejected")); });
    });
  }

  function fetchOne(at, env, job) {
    var url = env.url.replace(/\{x\}/g, String(at.x)).replace(/\{y\}/g, String(at.y));
    return attempt(url, env, job).then(null, function (e) { if (e.final) throw e; return attempt(url, env, job); });
  }

  function fetchAll(jobs, env) {
    var results = new Array(jobs.length), next = 0, job = { over: false, ends: [], why: null };
    /* the player stopped it: nothing more is asked, and what is on its way is let go */
    function stop() {
      if (job.over) return;
      job.over = true; job.why = fail("stopped", "stopped");
      job.ends.slice().forEach(function (end) { end(); });
    }
    if (env.signal) {
      if (env.signal.aborted) return Promise.reject(fail("stopped", "stopped"));
      if (typeof env.signal.addEventListener === "function") env.signal.addEventListener("abort", stop);
    }
    function worker() {
      if (next >= jobs.length) return Promise.resolve();
      var i = next++;
      return fetchOne(jobs[i], env, job).then(function (tile) {
        results[i] = { x: jobs[i].x, y: jobs[i].y, tile: tile };
        return worker();
      });
    }
    var count = Math.min(MAX_JOBS, jobs.length), pool = [], k;
    for (k = 0; k < count; k++) pool.push(worker());
    return Promise.all(pool).then(function () {
      if (job.over) throw job.why || fail("offline", "stopped");
      return results;
    }, function (e) {
      job.over = true;
      job.ends.slice().forEach(function (end) { end(); });
      throw job.why || e;
    });
  }

  function load(place, env) {
    if (running) return Promise.reject(fail("busy", "a streets load is already running"));
    if (!place || typeof place !== "object" || !validPos(place.lat, place.lon) || (place.reach !== 1600 && place.reach !== 3200))
      return Promise.reject(fail("empty", "invalid place"));
    if (!env || typeof env.fetch !== "function" || typeof env.url !== "string" || typeof env.letters !== "function" ||
      typeof env.setTimeout !== "function" || typeof env.clearTimeout !== "function")
      return Promise.reject(fail("offline", "missing environment"));
    var jobs = tilesFor(place.lat, place.lon, place.reach);
    if (jobs.length > MAX_TILES || !jobs.length) return Promise.reject(fail("empty", "too many tiles"));
    running = true;
    function done(v) { running = false; return v; }
    function failed(e) { running = false; throw e; }
    return fetchAll(jobs, env).then(function (tiles) {
      var plan = join(tiles, place.lat, place.lon, place.reach);
      if (!plan.streets.length) throw fail("empty", "no streets here");
      return Promise.resolve().then(env.letters).then(function (font) {
        if (env.signal && env.signal.aborted) throw fail("stopped", "stopped");
        plan.name = typeof place.name === "string" ? place.name : "";
        plan.letters = lettersFor(plan, font);
        return plan;
      }, function () { throw fail("offline", "letters unavailable"); }).then(null, function (e) { throw e && e.code ? e : fail("offline", "letters unavailable"); });
    }).then(done, failed);
  }

  root.LopdaStreets = {
    readTile: readTile, tilesFor: tilesFor, join: join, load: load, letters: lettersFor,
    FAMOUS: FAMOUS, CREDIT: CREDIT, MAX_TILES: MAX_TILES
  };
})();
