/*
 * Lo-PDA runtime: a small read-only SQLite file reader (for flashcard packages, apkg.js). Pure functions on one Uint8Array (the whole database file), no DOM,
 * no WebAssembly, no SQL: it walks a table's b-tree and decodes its records, which is all an Anki import needs.
 * Works in a page, a Worker and node:vm. Written from the public file format description (sqlite.org/fileformat2.html);
 * SQLite itself is public domain, and no SQLite code is copied here.
 *
 *   var db = LopdaSqlite.open(u8)        throws {code:"badsqlite"} on a file it cannot read
 *   db.tables()                          -> ["col", "notes", ...]
 *   db.columns("notes")                  -> ["id", "guid", "mid", ...] (declared order)
 *   db.each("notes", function (row) {})  rows as objects, in key order; return false to stop
 *   db.rows("notes")                     -> [row, ...]
 *
 * What it does not do: write, indexes (they are skipped; a table is always read whole), a WAL file next to the
 * database (an .apkg holds a checkpointed file, so its header's WAL flag is harmless), UTF-16 databases, and integers
 * beyond 2^53 (Anki's ids are milliseconds, about 2^41; a bigger one comes back as the nearest double). A row written
 * before an ALTER TABLE ADD COLUMN gives null for the new column, not its DEFAULT.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  function fail(msg) { var e = new Error("sqlite: " + msg); e.code = "badsqlite"; return e; }
  var decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  function utf8(u8, a, b) {
    if (decoder) return decoder.decode(u8.subarray(a, b));
    var s = ""; for (var i = a; i < b; i++) s += String.fromCharCode(u8[i]);
    return decodeURIComponent(escape(s));
  }

  function open(u8) {
    if (!u8 || typeof u8.subarray !== "function" || u8.length < 512) throw fail("too short");
    if (utf8(u8, 0, 15) !== "SQLite format 3") throw fail("not a database");
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var pageSize = dv.getUint16(16); if (pageSize === 1) pageSize = 65536;
    if (pageSize < 512 || (pageSize & (pageSize - 1))) throw fail("bad page size");
    var usable = pageSize - u8[20];
    if (dv.getUint32(56) > 1) throw fail("only UTF-8 databases");
    var pages = Math.floor(u8.length / pageSize);

    function pageAt(n) {
      if (n < 1 || n > pages) throw fail("page " + n + " out of range");
      return (n - 1) * pageSize;
    }
    /* a varint is 1-9 bytes, big-endian, 7 bits each, the ninth byte all 8; doubles keep it exact up to 2^53 */
    function varint(p) {
      var v = 0, i;
      for (i = 0; i < 8; i++) { var b = u8[p + i]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return [v, i + 1]; }
      return [v * 256 + u8[p + 8], 9];
    }
    /* a cell's payload: local bytes, then a chain of overflow pages (4 bytes "next", then usable-4 bytes of data) */
    function payload(p, size, isTable) {
      var max = isTable ? usable - 35 : Math.floor((usable - 12) * 64 / 255) - 23;
      if (size <= max) return u8.subarray(p, p + size);
      var min = Math.floor((usable - 12) * 32 / 255) - 23, k = min + (size - min) % (usable - 4);
      var local = k <= max ? k : min, out = new Uint8Array(size), got = local;
      out.set(u8.subarray(p, p + local), 0);
      var next = dv.getUint32(p + local), guard = 0;
      while (got < size) {
        if (!next || ++guard > pages) throw fail("broken overflow chain");
        var o = pageAt(next), n = Math.min(size - got, usable - 4);
        out.set(u8.subarray(o + 4, o + 4 + n), got); got += n; next = dv.getUint32(o);
      }
      return out;
    }
    function record(buf) {
      var h = varintIn(buf, 0), hdr = h[0], p = h[1], types = [], vals = [], q = hdr;
      var bdv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      while (p < hdr) { var t = varintIn(buf, p); types.push(t[0]); p += t[1]; }
      for (var i = 0; i < types.length; i++) {
        var t2 = types[i], v = null, n = 0;
        if (t2 === 0) v = null;
        else if (t2 >= 1 && t2 <= 6) { n = [0, 1, 2, 3, 4, 6, 8][t2]; v = signed(buf, q, n); }
        else if (t2 === 7) { v = bdv.getFloat64(q); n = 8; }
        else if (t2 === 8) v = 0;
        else if (t2 === 9) v = 1;
        else if (t2 >= 12 && t2 % 2 === 0) { n = (t2 - 12) / 2; v = buf.slice(q, q + n); }
        else if (t2 >= 13) { n = (t2 - 13) / 2; v = utf8(buf, q, q + n); }
        else throw fail("reserved serial type");
        vals.push(v); q += n;
      }
      return vals;
      function varintIn(b, at) { var v2 = 0, j; for (j = 0; j < 8; j++) { var c = b[at + j]; v2 = v2 * 128 + (c & 0x7f); if (!(c & 0x80)) return [v2, j + 1]; } return [v2 * 256 + b[at + 8], 9]; }
    }
    /* two's complement, n bytes big-endian, as a double (exact up to 2^53) */
    function signed(b, at, n) {
      var neg = b[at] & 0x80, v = 0, i;
      for (i = 0; i < n; i++) v = v * 256 + (neg ? 255 - b[at + i] : b[at + i]);
      return neg ? -v - 1 : v;
    }
    /* walk a b-tree in key order; fn(rowid or null, record values) */
    function walk(root, fn) {
      var stack = [root], seen = 0;
      while (stack.length) {
        var n = stack.pop();
        if (++seen > pages * 2) throw fail("b-tree loop");
        var o = pageAt(n), h = n === 1 ? o + 100 : o, type = u8[h];
        var cells = dv.getUint16(h + 3), ptrs = h + (type === 2 || type === 5 ? 12 : 8), i, c, v;
        if (type === 13 || type === 10) {
          for (i = 0; i < cells; i++) {
            c = o + dv.getUint16(ptrs + i * 2);
            v = varint(c); var size = v[0]; c += v[1];
            var rowid = null;
            if (type === 13) { v = varint(c); rowid = v[0]; c += v[1]; }
            if (fn(rowid, record(payload(c, size, type === 13))) === false) return false;
          }
        } else if (type === 5 || type === 2) {
          /* children right to left on the stack, so the left-most comes off first */
          stack.push(dv.getUint32(h + 8));
          for (i = cells - 1; i >= 0; i--) {
            c = o + dv.getUint16(ptrs + i * 2);
            if (type === 2) {
              /* an index interior cell carries a key of its own, between its left child and the next one */
              var left = dv.getUint32(c); c += 4; v = varint(c); c += v[1];
              stack.push({ key: record(payload(c, v[0], false)) }); stack.push(left);
            } else stack.push(dv.getUint32(c));
          }
        } else throw fail("bad page type " + type + " on page " + n);
        while (stack.length && typeof stack[stack.length - 1] === "object") {
          if (fn(null, stack.pop().key) === false) return false;
        }
      }
    }

    /* the schema: page 1 is sqlite_master (type, name, tbl_name, rootpage, sql) */
    var schema = {};
    walk(1, function (rowid, r) {
      if (r[0] === "table") schema[r[1]] = describe(r[1], r[3], r[4] || "");
    });

    /* columns, which one is the rowid ("integer primary key"), and for WITHOUT ROWID tables the primary key's order */
    function describe(name, rootpage, sql) {
      sql = sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
      var body = sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")")), parts = [], depth = 0, cur = "", i, ch;
      for (i = 0; i < body.length; i++) {
        ch = body[i];
        if (ch === "(") depth++; else if (ch === ")") depth--;
        if (ch === "," && !depth) { parts.push(cur); cur = ""; } else cur += ch;
      }
      parts.push(cur);
      var cols = [], rowidCol = -1, pk = null;
      parts.forEach(function (p) {
        p = p.trim(); if (!p) return;
        var m = /^primary\s+key\s*\(([^)]*)\)/i.exec(p);
        if (m) { pk = m[1].split(",").map(function (s) { return unquote(s.trim().split(/\s+/)[0]); }); return; }
        if (/^(constraint|unique|check|foreign)\b/i.test(p)) return;
        var nm = unquote(p.split(/\s+/)[0]);
        if (/^\S+\s+integer\b/i.test(p) && /\bprimary\s+key\b/i.test(p) && !/\bdesc\b/i.test(p)) rowidCol = cols.length;
        else if (/primary\s+key/i.test(p)) pk = [nm];
        cols.push(nm);
      });
      var withoutRowid = /\)\s*without\s+rowid\s*$/i.test(sql.trim());
      return { root: rootpage, cols: cols, rowid: withoutRowid ? -1 : rowidCol, pk: withoutRowid ? pk : null };
    }
    function unquote(s) { return s.replace(/^["`\[]|["`\]]$/g, ""); }

    function table(name) {
      var t = schema[name]; if (!t) throw fail("no table " + name); return t;
    }
    function each(name, fn) {
      var t = table(name), order = null;
      /* WITHOUT ROWID: the record is the primary key's columns first, then the rest in declared order */
      if (t.pk) {
        order = t.pk.map(function (c) { return t.cols.indexOf(c); });
        t.cols.forEach(function (c, i) { if (order.indexOf(i) < 0) order.push(i); });
      }
      walk(t.root, function (rowid, vals) {
        var row = {}, i;
        for (i = 0; i < t.cols.length; i++) {
          var at = order ? order.indexOf(i) : i, v = at < vals.length ? vals[at] : null;
          if (i === t.rowid) v = rowid;
          row[t.cols[i]] = v;
        }
        return fn(row);
      });
    }
    return {
      pageSize: pageSize,
      tables: function () { return Object.keys(schema); },
      columns: function (name) { return table(name).cols.slice(); },
      each: each,
      rows: function (name) { var out = []; each(name, function (r) { out.push(r); }); return out; }
    };
  }

  root.LopdaSqlite = { open: open };
})(typeof self !== "undefined" ? self : this);
