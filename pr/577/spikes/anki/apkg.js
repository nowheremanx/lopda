/*
 * Lo-PDA spike: reading an Anki package (.apkg, also .colpkg) without loading the whole file. Works in a page, a Worker
 * and node:vm. Needs LopdaSqlite (sqlite-read.js) and, for packages from Anki 2.1.50 on, fzstd (vendor/fzstd).
 *
 * The three layouts Anki has written (from Anki's own importer, rslib/src/import_export/package/meta.rs):
 *   anki2   Anki 2.0 and early 2.1: collection.anki2 (schema 11), "media" a JSON map {"0": "a.png"}, no "meta" file
 *   legacy  2.1 "support older versions": collection.anki21 (schema 11) beside a dummy collection.anki2, JSON media map,
 *           "meta" says version 1 or 2
 *   modern  2.1.50+ default: collection.anki21b (schema 18, zstd), "media" a zstd protobuf list (MediaEntries), each
 *           media file zstd too, "meta" says version 3, plus the dummy collection.anki2 that tells old Anki to update
 * In schema 11 note types and decks are JSON in the col row; in schema 18 they are tables (notetypes, fields, templates,
 * decks) with protobuf configs.
 *
 * Zip access goes through Blob.slice, so a 300 MB package never sits in memory whole: only the directory, then one
 * entry at a time. Deflate goes through the inflateRaw the caller passes (DecompressionStream in browsers).
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  function fail(msg, code) { var e = new Error("apkg: " + msg); e.code = code || "badapkg"; return e; }
  var dec = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  function utf8(u8) { return dec.decode(u8); }
  function bytesOf(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(new Uint8Array(r.result)); }; r.onerror = no; r.readAsArrayBuffer(blob); });
  }

  /* ---------- zip over a Blob ---------- */
  /* the central directory, read from the file's tail: [{name, method, flags, csize, size, offset}] */
  function zipDirectory(blob) {
    var tail = Math.min(blob.size, 65535 + 22);
    return bytesOf(blob.slice(blob.size - tail)).then(function (u8) {
      var v = new DataView(u8.buffer), at = -1, i;
      for (i = u8.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { at = i; break; }
      if (at < 0) throw fail("not a zip (no end of central directory)");
      var count = v.getUint16(at + 10, true), size = v.getUint32(at + 12, true), off = v.getUint32(at + 16, true);
      if (count === 0xffff || off === 0xffffffff || size === 0xffffffff) throw fail("ZIP64 package (over 4 GB or 65535 files) is not supported", "zip64");
      if (off + size > blob.size) throw fail("central directory out of range");
      return bytesOf(blob.slice(off, off + size)).then(function (cd) {
        var w = new DataView(cd.buffer), p = 0, out = [], k;
        for (k = 0; k < count; k++) {
          if (p + 46 > cd.length || w.getUint32(p, true) !== 0x02014b50) throw fail("bad central directory");
          var nl = w.getUint16(p + 28, true), xl = w.getUint16(p + 30, true), cl = w.getUint16(p + 32, true);
          out.push({ name: utf8(cd.subarray(p + 46, p + 46 + nl)), flags: w.getUint16(p + 8, true), method: w.getUint16(p + 10, true),
            csize: w.getUint32(p + 20, true), size: w.getUint32(p + 24, true), offset: w.getUint32(p + 42, true) });
          p += 46 + nl + xl + cl;
        }
        return out;
      });
    });
  }
  /* one entry's bytes: the local header tells where the data starts (its name and extra lengths may differ) */
  function zipEntry(blob, e, inflateRaw) {
    if (e.flags & 1) return Promise.reject(fail("encrypted entry " + e.name));
    return bytesOf(blob.slice(e.offset, e.offset + 30)).then(function (h) {
      var v = new DataView(h.buffer);
      if (v.getUint32(0, true) !== 0x04034b50) throw fail("bad local header for " + e.name);
      var start = e.offset + 30 + v.getUint16(26, true) + v.getUint16(28, true);
      return bytesOf(blob.slice(start, start + e.csize));
    }).then(function (raw) {
      if (e.method === 0) return raw;
      if (e.method === 8) return inflateRaw(raw);
      throw fail("zip method " + e.method + " in " + e.name);
    }).then(function (data) {
      if (data.length !== e.size) throw fail("wrong size for " + e.name);
      return data;
    });
  }

  /* ---------- small protobuf reader: {field: [values]}, varints as numbers, length-delimited as Uint8Array ---------- */
  function pb(u8) {
    var out = {}, p = 0;
    function varint() { var v = 0, m = 1, b; do { b = u8[p++]; v += (b & 0x7f) * m; m *= 128; } while (b & 0x80); return v; }
    while (p < u8.length) {
      var key = varint(), f = Math.floor(key / 8), wt = key & 7, val;
      if (wt === 0) val = varint();
      else if (wt === 2) { var n = varint(); val = u8.subarray(p, p + n); p += n; }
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
  function isZstd(u8) { return u8.length > 4 && u8[0] === 0x28 && u8[1] === 0xb5 && u8[2] === 0x2f && u8[3] === 0xfd; }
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
    throw fail("no Anki collection in this zip", "notanki");
  }

  /* [{zip: "0", name: "a.png", size?}] in the package's order */
  function mediaList(bytes, lay) {
    if (!bytes || !bytes.length) return [];
    if (lay.media === "protobuf") {
      var list = pb(unzstd(bytes))[1] || [];
      return list.map(function (m, i) {
        var e = pb(m);
        return { zip: String(e[255] ? e[255][0] : i), name: pbStr(e, 1), size: pbNum(e, 2) };
      });
    }
    var map = JSON.parse(utf8(bytes)), out = [];
    Object.keys(map).forEach(function (k) { out.push({ zip: k, name: map[k] }); });
    out.sort(function (a, b) { return a.zip - b.zip; });
    return out;
  }

  /* ---------- the collection ---------- */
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
        out.notetypes.push({ id: n.id, name: n.name, kind: pbNum(c, 1) === 1 ? "cloze" : "normal", css: pbStr(c, 3),
          fields: byOrd(fields[n.id]).map(function (f) { return f.name; }), templates: byOrd(tmpls[n.id]).map(strip) });
      });
    } else {
      /* schema 11: JSON in the col row */
      var models = JSON.parse(col.models || "{}"), decks = JSON.parse(col.decks || "{}");
      Object.keys(decks).forEach(function (k) { out.decks.push({ id: decks[k].id, name: decks[k].name }); });
      Object.keys(models).forEach(function (k) {
        var m = models[k];
        out.notetypes.push({ id: m.id, name: m.name, kind: m.type === 1 ? "cloze" : "normal", css: m.css || "",
          fields: byOrd(m.flds).map(function (f) { return f.name; }),
          templates: byOrd(m.tmpls).map(function (t) { return { name: t.name, qfmt: t.qfmt, afmt: t.afmt }; }) });
      });
    }
    db.each("notes", function (n) {
      out.notes.push({ id: n.id, guid: n.guid, mid: n.mid, tags: String(n.tags || "").trim().split(/\s+/).filter(Boolean),
        fields: String(n.flds).split("\x1f") });
    });
    db.each("cards", function (c) { out.cards.push({ id: c.id, nid: c.nid, did: c.did, ord: c.ord }); });
    return out;
  }
  function byOrd(a) { return (a || []).slice().sort(function (x, y) { return x.ord - y.ord; }); }
  function strip(t) { return { name: t.name, qfmt: t.qfmt, afmt: t.afmt }; }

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
  var IMAGE = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
  /* sound: what language decks carry (mp3 most of all); whether Safari plays ogg / opus / webm is for the phone to say */
  var SOUND = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", flac: "audio/flac" };
  function ext(name) { var m = /\.([a-z0-9]+)$/i.exec(name); return m ? m[1].toLowerCase() : ""; }
  function imageType(name) { return IMAGE[ext(name)] || null; }
  function soundType(name) { return SOUND[ext(name)] || null; }
  /* what gets stored: pictures and sounds; video and anything else is listed only */
  function mediaType(name) { return imageType(name) || soundType(name); }

  /* ---------- the whole read, one entry at a time ----------
     opts: {inflateRaw(u8) -> Promise<u8>, onMedia(item, bytes) -> Promise (write it, then the next one is read)}
     -> {layout, collection, media: [{zip, name, type, size, stored}] (pictures and sounds stored), bytes: {collection, largestMedia}} */
  function read(blob, opts) {
    var res = { bytes: { collection: 0, largestMedia: 0 } }, dir, by = {};
    return zipDirectory(blob).then(function (d) {
      dir = d; d.forEach(function (e) { by[e.name] = e; });
      return by.meta ? zipEntry(blob, by.meta, opts.inflateRaw) : null;
    }).then(function (meta) {
      res.layout = layout(dir.map(function (e) { return e.name; }), meta);
      return zipEntry(blob, by[res.layout.collection], opts.inflateRaw);
    }).then(function (raw) {
      var u8 = unzstd(raw); raw = null;
      res.bytes.collection = u8.length;
      res.collection = readCollection(root.LopdaSqlite.open(u8));
      return by.media ? zipEntry(blob, by.media, opts.inflateRaw) : null;
    }).then(function (mb) {
      res.media = mediaList(mb, res.layout);
      return res.media.reduce(function (pr, item) {
        return pr.then(function () {
          item.type = mediaType(item.name);
          var e = by[item.zip];
          if (!e) { item.missing = true; return; }
          if (!item.type || !opts.onMedia) return;
          return zipEntry(blob, e, opts.inflateRaw).then(function (raw) {
            var u8 = unzstd(raw);
            item.size = u8.length; if (u8.length > res.bytes.largestMedia) res.bytes.largestMedia = u8.length;
            return opts.onMedia(item, u8);
          }).then(function () { item.stored = true; });
        });
      }, Promise.resolve());
    }).then(function () { return res; });
  }

  root.LopdaApkg = { zipDirectory: zipDirectory, zipEntry: zipEntry, layout: layout, mediaList: mediaList, readCollection: readCollection,
    mediaRefs: mediaRefs, imageType: imageType, soundType: soundType, mediaType: mediaType, isZstd: isZstd, pb: pb, read: read };
})(typeof self !== "undefined" ? self : this);
