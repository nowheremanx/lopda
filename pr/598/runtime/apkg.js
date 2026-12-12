/*
 * Lo-PDA runtime: reading a flashcard package in the .apkg format that Anki exports (Lo-PDA is not affiliated with Anki or
 * Ankitects). Pure functions, no DOM: a picked File is read a slice at a time through zip.js, so a 300 MB package never
 * sits in memory whole: the zip's directory, the collection (an SQLite file, read by sqlite-read.js), then one picture or
 * sound at a time. Packages from Anki 2.1.50 on are zstd-compressed inside: vendor/fzstd decodes them.
 *
 * The three layouts Anki has written (from its importer, rslib/src/import_export/package/meta.rs, read as documentation):
 *   anki2   Anki 2.0 and early 2.1: collection.anki2 (schema 11), "media" a JSON map {"0": "a.png"}, no "meta" file
 *   legacy  2.1 "support older versions": collection.anki21 (schema 11) beside a dummy collection.anki2, JSON media map,
 *           "meta" says version 1 or 2
 *   modern  2.1.50+ default: collection.anki21b (schema 18, zstd), "media" a zstd protobuf list (MediaEntries), each
 *           media file zstd too, "meta" says version 3, plus the dummy collection.anki2 that tells old Anki to update
 * In schema 11 note types and decks are JSON in the col row; in schema 18 they are tables (notetypes, fields, templates,
 * decks) with protobuf configs. Review history and Anki's scheduling are not read: the card box keeps its own.
 *
 *   LopdaApkg.read(file, {inflate, ready(res) -> Promise (the notes are read, no media yet), onMedia(item, blob) -> Promise,
 *                         wantMedia(item) -> bool, progress(done, total)})
 *     -> Promise of {layout, deck: compact(...), media: [{name, type, size, stored|skipped|missing|other}]}
 *   LopdaApkg.compact(collection) -> {types, decks, notes}: what the card box stores (see compact below)
 * Errors carry a code: badapkg, notanki, newer, zip64, nozstd, badsqlite, badzip.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  function fail(msg, code) { var e = new Error("apkg: " + msg); e.code = code || "badapkg"; return e; }
  var dec = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  function utf8(u8) { return dec.decode(u8); }
  function Zip() { return root.LopdaZip; }

  /* ---------- small protobuf reader: {field: [values]}, varints as numbers, length-delimited as Uint8Array ---------- */
  function pb(u8) {
    var out = {}, p = 0;
    function varint() {
      var v = 0, m = 1, b;
      do { if (p >= u8.length) throw fail("protobuf ends inside a number"); b = u8[p++]; v += (b & 0x7f) * m; m *= 128; } while (b & 0x80);
      return v;
    }
    while (p < u8.length) {
      var key = varint(), f = Math.floor(key / 8), wt = key & 7, val;
      if (wt === 0) val = varint();
      else if (wt === 2) { var n = varint(); if (p + n > u8.length) throw fail("protobuf field out of range"); val = u8.subarray(p, p + n); p += n; }
      else if (wt === 1) { val = u8.subarray(p, p + 8); p += 8; }
      else if (wt === 5) { val = u8.subarray(p, p + 4); p += 4; }
      else throw fail("protobuf wire type " + wt);
      (out[f] = out[f] || []).push(val);
    }
    return out;
  }
  function pbStr(m, f) { return m[f] ? utf8(m[f][0]) : ""; }
  function pbNum(m, f) { return m[f] ? m[f][0] : 0; }

  /* zstd frames start 28 b5 2f fd; checked per file rather than trusted from the layout */
  function isZstd(u8) { return u8.length >= 4 && u8[0] === 0x28 && u8[1] === 0xb5 && u8[2] === 0x2f && u8[3] === 0xfd; }
  function unzstd(u8) {
    if (!isZstd(u8)) return u8;
    if (!root.fzstd) throw fail("zstd package but no zstd decoder", "nozstd");
    return root.fzstd.decompress(u8);
  }

  /* ---------- layout ---------- */
  /* names: the zip's entry names; meta: the "meta" entry's bytes or null */
  function layout(names, meta) {
    var has = {}; names.forEach(function (n) { has[n] = true; });
    var version = meta ? pbNum(pb(unzstd(meta)), 1) : 0;
    if (version >= 4) throw fail("package from a newer Anki (meta version " + version + ")", "newer");
    if (version === 3 || (!version && has["collection.anki21b"])) {
      if (!has["collection.anki21b"]) throw fail("meta says version 3 but there is no collection.anki21b");
      return { kind: "modern", version: 3, collection: "collection.anki21b", media: "protobuf" };
    }
    if (has["collection.anki21"]) return { kind: "legacy", version: version || 2, collection: "collection.anki21", media: "json" };
    if (has["collection.anki2"]) return { kind: "anki2", version: version || 1, collection: "collection.anki2", media: "json" };
    throw fail("no flashcard collection in this zip", "notanki");
  }

  /* [{zip: "0", name: "a.png"}] in the package's order */
  function mediaList(bytes, lay) {
    if (!bytes || !bytes.length) return [];
    if (lay.media === "protobuf") {
      var list = pb(unzstd(bytes))[1] || [];
      return list.map(function (m, i) {
        var e = pb(m);
        return { zip: String(e[255] ? e[255][0] : i), name: pbStr(e, 1) };
      });
    }
    var map, out = [];
    try { map = JSON.parse(utf8(bytes)); } catch (e) { throw fail("media list is not JSON"); }
    Object.keys(map || {}).forEach(function (k) { out.push({ zip: k, name: String(map[k]) }); });
    out.sort(function (a, b) { return a.zip - b.zip; });
    return out;
  }

  /* ---------- the collection ---------- */
  function byOrd(a) { return (a || []).slice().sort(function (x, y) { return x.ord - y.ord; }); }
  function readCollection(db) {
    var tables = db.tables(), col = db.rows("col")[0] || {}, out = { schema: col.ver, decks: [], notetypes: [], notes: [], cards: [] };
    if (tables.indexOf("notetypes") >= 0) {
      /* schema 15+: tables; deck names use \x1f between levels */
      db.each("decks", function (d) { out.decks.push({ id: d.id, name: String(d.name).split("\x1f").join("::") }); });
      var fields = {}, tmpls = {};
      db.each("fields", function (f) { (fields[f.ntid] = fields[f.ntid] || []).push({ ord: f.ord, name: f.name }); });
      db.each("templates", function (t) {
        var c = pb(t.config);
        (tmpls[t.ntid] = tmpls[t.ntid] || []).push({ ord: t.ord, name: t.name, qfmt: pbStr(c, 1), afmt: pbStr(c, 2) });
      });
      db.each("notetypes", function (n) {
        var c = pb(n.config);
        out.notetypes.push({ id: n.id, name: n.name, kind: pbNum(c, 1) === 1 ? "cloze" : "normal",
          fields: byOrd(fields[n.id]).map(function (f) { return f.name; }),
          templates: byOrd(tmpls[n.id]).map(function (t) { return { name: t.name, qfmt: t.qfmt, afmt: t.afmt }; }) });
      });
    } else {
      /* schema 11: JSON in the col row */
      var models, decks;
      try { models = JSON.parse(col.models || "{}"); decks = JSON.parse(col.decks || "{}"); } catch (e) { throw fail("collection settings are not JSON"); }
      Object.keys(decks).forEach(function (k) { out.decks.push({ id: decks[k].id, name: String(decks[k].name) }); });
      Object.keys(models).forEach(function (k) {
        var m = models[k];
        out.notetypes.push({ id: m.id, name: m.name, kind: m.type === 1 ? "cloze" : "normal",
          fields: byOrd(m.flds).map(function (f) { return f.name; }),
          templates: byOrd(m.tmpls).map(function (t) { return { name: t.name, qfmt: t.qfmt, afmt: t.afmt }; }) });
      });
    }
    db.each("notes", function (n) {
      out.notes.push({ id: n.id, guid: String(n.guid), mid: n.mid, tags: String(n.tags || "").trim().split(/\s+/).filter(Boolean),
        fields: String(n.flds == null ? "" : n.flds).split("\x1f") });
    });
    db.each("cards", function (c) { out.cards.push({ id: c.id, nid: c.nid, did: c.did, ord: c.ord, due: c.due }); });
    return out;
  }

  /* What the card box keeps, small and plain (JSON-able):
       types: {<mid>: {name, cloze, fields: [names], tmpls: [{q, a}]}}   the note types the notes use (CSS dropped: four tones)
       decks: {<did>: "Parent::Child"}                                    the decks the cards are in
       notes: [{g: guid, m: mid, f: [field html], t: [tags], c: [[ord, did], ...]}]  in the package's order (note id)
     A card is known by its note's guid and its ord, which stay the same when a newer copy of the same deck is exported:
     re-imports and progress use that pair, never Anki's ids. Notes without cards are dropped. */
  function compact(c) {
    var types = {}, decks = {}, notes = [], byId = {}, usedTypes = {}, usedDecks = {};
    c.notes.forEach(function (n) { byId[n.id] = { g: n.guid, m: String(n.mid), f: n.fields, t: n.tags, c: [] }; notes.push(byId[n.id]); });
    c.cards.slice().sort(function (a, b) { return a.ord - b.ord; }).forEach(function (k) {
      var n = byId[k.nid]; if (!n) return;
      if (n.c.some(function (x) { return x[0] === k.ord; })) return;
      n.c.push([k.ord, String(k.did)]); usedDecks[k.did] = true;
    });
    notes = notes.filter(function (n) { if (n.c.length) usedTypes[n.m] = true; return n.c.length > 0; });
    c.notetypes.forEach(function (t) {
      if (!usedTypes[t.id]) return;
      types[t.id] = { name: t.name, cloze: t.kind === "cloze", fields: t.fields,
        tmpls: t.templates.map(function (x) { return { q: x.qfmt || "", a: x.afmt || "" }; }) };
    });
    c.decks.forEach(function (d) { if (usedDecks[d.id]) decks[d.id] = d.name; });
    return { types: types, decks: decks, notes: notes };
  }

  /* the media a field refers to: <img src="..."> (HTML-escaped) and [sound:...] */
  function mediaRefs(html) {
    var out = [], m, re = /<img[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, snd = /\[sound:([^\]]+)\]/g;
    while ((m = re.exec(html))) out.push(unescapeHtml(m[1] || m[2] || m[3]));
    while ((m = snd.exec(html))) out.push(m[1]);
    return out;
  }
  function unescapeHtml(s) {
    return s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, function (_, e) { return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'" }[e]; });
  }
  var IMAGE = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" };
  /* sound: what language decks carry (mp3 most of all); whether Safari plays ogg / opus / webm the phone decides */
  var SOUND = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", flac: "audio/flac" };
  function ext(name) { var m = /\.([a-z0-9]+)$/i.exec(name); return m ? m[1].toLowerCase() : ""; }
  /* pictures and sounds are kept; video, svg (it could carry script) and anything else is listed only */
  function mediaType(name) { var e = ext(name); return IMAGE[e] || SOUND[e] || null; }
  function isSound(name) { return !!SOUND[ext(name)]; }

  /* ---------- the whole read ---------- */
  function read(file, opts) {
    opts = opts || {};
    var Z = Zip(), src = Z.source(file), dir, by = {}, res = { media: [] };
    function entry(name) { return Z.readFrom(src, by[name], opts.inflate); }
    return Z.listFrom(src).then(function (d) {
      dir = d; d.forEach(function (e) { by[e.name] = e; });
      return by.meta ? entry("meta") : null;
    }, function (e) {
      if (e && /ZIP64/.test(e.message)) throw fail("ZIP64 package (over 4 GB or 65535 files)", "zip64");
      throw e;
    }).then(function (meta) {
      res.layout = layout(dir.map(function (e) { return e.name; }), meta);
      return entry(res.layout.collection);
    }).then(function (raw) {
      var u8 = unzstd(raw); raw = null;
      res.deck = compact(readCollection(root.LopdaSqlite.open(u8)));
      /* the caller may look at the notes and decide where the media goes before any of it is read */
      return opts.ready ? opts.ready(res) : null;
    }).then(function () {
      return by.media ? entry("media") : null;
    }).then(function (mb) {
      var list = mediaList(mb, res.layout), total = list.length, done = 0, want = [];
      res.media = list.map(function (m) { return { name: m.name, zip: m.zip, type: mediaType(m.name) }; });
      res.media.forEach(function (item) {
        var e = by[item.zip];
        /* the directory's size, known before (or without) reading it: a skipped file still counts in a box's total */
        if (e) item.zsize = e.size;
        if (!e) item.missing = true;
        else if (!item.type) item.other = true;
        else if (opts.wantMedia && !opts.wantMedia(item)) item.skipped = true;
        else want.push(item);
      });
      done = total - want.length;
      if (opts.progress) opts.progress(done, total);
      /* in the file's order, a few MB of neighbouring files per read: the phone's file reads are slow one by one */
      var ends = ends_(dir, src.size);
      want.sort(function (x, y) { return by[x.zip].offset - by[y.zip].offset; });
      var groups = [], g = null;
      want.forEach(function (item) {
        var e = by[item.zip], end = ends[e.offset];
        if (!g || end - g.start > GROUP) { g = { start: e.offset, end: end, items: [] }; groups.push(g); }
        g.end = end; g.items.push(item);
      });
      /* one group in memory at a time; each file handed over (and written) before the next is decoded */
      return groups.reduce(function (pr, grp) {
        return pr.then(function () { return src.read(grp.start, grp.end); }).then(function (buf) {
          return grp.items.reduce(function (p2, item) {
            return p2.then(function () {
              var e = by[item.zip];
              /* one damaged file (CRC, header) costs that file only: the card shows it missing, the rest goes on */
              return entryFrom(Z, buf, grp.start, e, opts.inflate).then(function (u8) {
                return new Blob([unzstd(u8)], { type: item.type });
              }).then(function (blob) {
                item.size = blob.size;
                return Promise.resolve(opts.onMedia ? opts.onMedia(item, blob) : null).then(function () { item.stored = true; });
              }, function (err) {
                if (!err || err.code !== "badzip") throw err;
                item.broken = true;
              }).then(function () { done++; if (opts.progress) opts.progress(done, total); });
            });
          }, Promise.resolve());
        });
      }, Promise.resolve()).then(function () { return opts.flush ? opts.flush() : null; });
    }).then(function () {
      res.media.forEach(function (m) { delete m.zip; });
      return res;
    });
  }
  /* Media files become Blobs of their own bytes (read, CRC-checked, inflated or zstd-decoded), never slices of the picked
     file: Safari on the iPhone, storing a slice of a big picked file in IndexedDB, took seconds for each one and the storage
     grew far past the file's size (owner's iPhone, 12-05). */
  var GROUP = 8 * 1024 * 1024;
  /* where each entry's bytes end at the latest: the next entry's start (the central directory, or the file's end, after the last) */
  function ends_(dir, size) {
    var offs = dir.map(function (e) { return e.offset; }).sort(function (a, b) { return a - b; }), out = {};
    var cd = Math.min.apply(null, [size].concat(dir.map(function (e) { return e.cdAt || size; })));
    offs.forEach(function (o, i) { out[o] = i + 1 < offs.length ? offs[i + 1] : cd; });
    return out;
  }
  /* one entry out of a buffer that holds the file's bytes from base on: its local header, then zip.js checks size and CRC */
  function entryFrom(Z, buf, base, e, inflate) {
    return Promise.resolve().then(function () {
      var o = e.offset - base, v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      if (o < 0 || o + 30 > buf.length || v.getUint32(o, true) !== 0x04034b50) throw fail("bad local header for " + e.name, "badzip");
      var start = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true);
      if (start + e.csize > buf.length) throw fail("entry out of range: " + e.name, "badzip");
      return Z.read(buf.subarray(start, start + e.csize), e, inflate, null, true);
    });
  }

  root.LopdaApkg = { read: read, layout: layout, mediaList: mediaList, readCollection: readCollection, compact: compact,
    mediaRefs: mediaRefs, mediaType: mediaType, isSound: isSound, isZstd: isZstd, pb: pb };
})(typeof self !== "undefined" ? self : this);
