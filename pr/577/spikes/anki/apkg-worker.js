/*
 * Lo-PDA spike: the APKG import in a Worker, so a big package never blocks the page.
 * In:  {file: File, prefix: "spike-anki/<id>/"}       (a File is a Blob: posting it copies no bytes)
 * Out: {type: "media", key, blob}  one picture or sound; the page writes it to lopda-files and answers {type: "ack"} before the
 *                                  next one is read, so at most one file is in flight (memory stays flat)
 *      {type: "done", result}      layout, the collection as plain data, the media list, byte counts, timings
 *      {type: "error", code, message}
 * {naive: true} (measure.mjs only) imitates the usual "unzip everything" reader for comparison: it also reads the whole
 * file into memory and keeps every picture until the end.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
/* global importScripts, LopdaApkg, LopdaInflate */
importScripts("vendor/fzstd/fzstd.js", "sqlite-read.js", "apkg.js", "../../runtime/inflate.js");

var waiting = null;
self.onmessage = function (ev) {
  var m = ev.data;
  if (m.type === "ack") { var w = waiting; waiting = null; if (w) w(); return; }
  if (m.type !== "import") return;
  var t0 = Date.now(), prefix = m.prefix, keep = [];
  (m.naive ? m.file.arrayBuffer().then(function (b) { keep.push(b); }) : Promise.resolve()).then(function () { return LopdaApkg.read(m.file, {
    inflateRaw: LopdaInflate.raw,
    onMedia: function (item, u8) {
      if (m.naive) keep.push(u8);
      return new Promise(function (resolve) {
        waiting = resolve;
        self.postMessage({ type: "media", key: prefix + "media/" + item.name, blob: new Blob([u8], { type: item.type }) });
      });
    }
  }); }).then(function (r) {
    keep = null;
    r.ms = Date.now() - t0;
    self.postMessage({ type: "done", result: r });
  }, function (e) {
    self.postMessage({ type: "error", code: (e && e.code) || "error", message: String((e && e.message) || e) });
  });
};
