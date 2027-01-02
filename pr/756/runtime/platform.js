/*
 * Lo-PDA platform layer for the standalone PWA.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 *
 * The runtime talks to storage and file export only through this object, so the
 * same UI code can later run on a synced backend by swapping this file.
 *
 *   LopdaPlatform.db         a tiny document store on IndexedDB
 *                            doc(path) / collection(path), get / set / update / delete / where
 *   LopdaPlatform.files      a key-value store for large binary data (photos' latent images, books, fonts): get / put / del,
 *                            keys(prefix) -> the keys only, to find parts nothing points to any more
 *   LopdaPlatform.imports    Blobs that a re-import gives back exactly (dictionaries, decks' media), in their own database:
 *                            put (write once) / get / del / delPrefix / keys / usage / all / add; optional in the backup
 *   LopdaPlatform.downloads  save({filename, data}) -> share sheet on phones, download elsewhere;
 *                            saveAll([{filename, data}], label) -> one share sheet with every file
 *   LopdaPlatform.dumpAll()  -> {docs: [{path, data}], files: [{key, value}]}, everything both databases hold
 *   LopdaPlatform.replaceAll({docs, files})  clears both databases and writes these back
 *   LopdaPlatform.restorePending()  -> true when the last replaceAll stopped between its two databases
 */
(function () {
  "use strict";

  /* ---------------- document store ---------------- */
  /* A GitHub Pages PR preview (/lopda/pr/12/runtime/) shares the origin nowheremanx.github.io with the real
     site, so it gets its own database and never reads or writes the real handheld's data. */
  var PR = typeof location !== "undefined" && /\/pr\/(\d+)\//.exec(location.pathname || "");
  var DB_NAME = PR ? "lopda-pr-" + PR[1] : "lopda", STORE = "docs";
  var opening = null;
  /* iOS can drop a home-screen app's IndexedDB connection while it sits in the background. The dead connection then either
     throws on transaction() or, worse, takes requests that never answer: an app's tile stayed on 载入中… until a relaunch.
     So the connection is forgotten when it closes or throws, and a transaction that does not finish in time is given up
     (decisions.md section 67). A read is tried once more on a fresh connection; a write never is, because a late first
     attempt could land after a newer write and put old data back: it is aborted, reported, and the next call reconnects. */
  var READ_MS = 5000, WRITE_MS = 10000;
  var timer = typeof setTimeout === "function" ? setTimeout : null;
  var untimer = typeof clearTimeout === "function" ? clearTimeout : function () {};
  /* opening itself has no time limit: boot waits on it, and giving up there would leave the whole session unsaved */
  function open() {
    if (opening) return opening;
    var mine = opening = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var os = req.result.createObjectStore(STORE, { keyPath: "path" });
        os.createIndex("parent", "parent", { unique: false });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onclose = function () { forget(mine, db); };
        db.onversionchange = function () { forget(mine, db); };
        resolve(db);
      };
      /* forget a failed open, as openFiles does: a cached rejection would fail every later call until a reload */
      req.onerror = function () { if (opening === mine) opening = null; reject(err("unavailable", req.error)); };
    });
    return mine;
  }
  function err(code, e) { return { code: code, message: String((e && e.message) || e || code) }; }
  /* drop a connection; the next call opens a new one */
  function forget(p, db) {
    if (opening === p) opening = null;
    try { db.close(); } catch (e) {}
  }
  /* wait: how long the transaction may take before it is given up (0: no limit, for the whole-device backup) */
  function tx(mode, fn, wait) {
    if (wait == null) wait = mode === "readonly" ? READ_MS : WRITE_MS;
    return attempt(mode, fn, wait, mode === "readonly" ? 1 : 0, true);
  }
  /* again: retries left after a timeout (reads only); fresh: one retry left after a closed connection threw */
  function attempt(mode, fn, wait, again, fresh) {
    var p = open();
    return p.then(function (db) {
      return new Promise(function (resolve, reject) {
        var t, os, out, done = false, watch;
        /* a closed connection throws here, before anything is queued: safe to reconnect and retry, a write too */
        try { t = db.transaction(STORE, mode); os = t.objectStore(STORE); }
        catch (e) {
          forget(p, db);
          if (fresh && e && e.name === "InvalidStateError") { resolve(attempt(mode, fn, wait, again, false)); return; }
          reject(err("unavailable", e)); return;
        }
        var end = function (fnEnd) { if (done) return; done = true; untimer(watch); fnEnd(); };
        /* a request that throws at once (a value that cannot be stored) must not let the rest commit */
        try { out = fn(os); } catch (e) { end(function () { try { t.abort(); } catch (x) {} reject(err("unavailable", e)); }); return; }
        t.oncomplete = function () { end(function () { resolve(out && "result" in out ? out.result : undefined); }); };
        t.onerror = function () { end(function () { reject(err("unavailable", t.error)); }); };
        t.onabort = function () { end(function () { reject(err(t.error && t.error.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable", t.error)); }); };
        if (wait && timer) watch = timer(function () {
          end(function () {
            try { t.abort(); } catch (x) {}
            forget(p, db);
            if (again > 0) resolve(attempt(mode, fn, wait, again - 1, fresh));
            else reject(err("timeout", "the database did not answer"));
          });
        }, wait);
      });
    });
  }
  var clone = function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };
  function snapDoc(path, rec) {
    var id = path.split("/").pop();
    return { id: id, exists: !!rec, data: function () { return rec ? clone(rec.data) : undefined; } };
  }
  function checkPath(path, wantEven) {
    var n = String(path).split("/").filter(Boolean).length;
    if (!n || (n % 2 === 0) !== wantEven) throw err("invalid_argument", "bad path: " + path);
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  function docRef(path) {
    checkPath(path, true);
    var parent = path.slice(0, path.lastIndexOf("/"));
    return {
      id: path.split("/").pop(),
      path: path,
      get: function () { return tx("readonly", function (os) { return os.get(path); }).then(function (rec) { return snapDoc(path, rec); }); },
      set: function (data) {
        var rec = { path: path, parent: parent, data: clone(data) };
        return tx("readwrite", function (os) { return os.put(rec); }).then(function () {});
      },
      update: function (data) {
        return tx("readwrite", function (os) {
          var r = os.get(path);
          r.onsuccess = function () {
            var cur = r.result ? r.result.data : null;
            if (!cur) return;
            Object.keys(data).forEach(function (k) { cur[k] = clone(data[k]); });
            os.put({ path: path, parent: parent, data: cur });
          };
          return r;
        }).then(function () {});
      },
      delete: function () { return tx("readwrite", function (os) { return os.delete(path); }).then(function () {}); },
      collection: function (name) { return collRef(path + "/" + name); }
    };
  }
  function query(path, filters) {
    return {
      where: function (field, op, value) {
        if (op !== "==") throw err("invalid_argument", "only == is supported");
        return query(path, filters.concat([[field, value]]));
      },
      get: function () {
        return tx("readonly", function (os) { return os.index("parent").getAll(path); }).then(function (recs) {
          recs = (recs || []).filter(function (r) { return filters.every(function (f) { return r.data && r.data[f[0]] === f[1]; }); });
          recs.sort(function (a, b) { return a.path < b.path ? -1 : 1; });
          return { docs: recs.map(function (r) { return snapDoc(r.path, r); }), size: recs.length };
        });
      }
    };
  }
  function collRef(path) {
    checkPath(path, false);
    var q = query(path, []);
    q.path = path;
    q.doc = function (id) { return docRef(path + "/" + (id || newId())); };
    return q;
  }
  /* coming back from the background, start on a fresh connection instead of finding out a request later that iOS
     closed the old one: the old one is closed once its last transaction ends (close() lets them finish), so nothing
     already sent is lost, and each document's writes stay in order (core.js sends them one at a time) */
  function reconnect() {
    var p = opening; opening = null;
    if (p) p.then(function (d) { try { d.close(); } catch (e) {} }, function () {});
    filesDB.close(); importsDB.close();
  }
  var db = { doc: docRef, collection: collRef, ready: function () { return open().then(function () { return true; }); }, reconnect: reconnect };

  /* ---------------- binary store ----------------
     Dictionaries are megabytes of Blobs and typed arrays, which the document store's JSON copies would break.
     They get their own database, so adding it needs no version upgrade of the documents database. */
  /* one small key-value database of its own: open(), tx(mode, fn), close(). Used twice: lopda-files and lopda-imports */
  function binDB(name, store) {
    var opening = null;
    function openIt() {
      if (opening) return opening;
      var mine = opening = new Promise(function (resolve, reject) {
        var req = indexedDB.open(name, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(store); };
        req.onsuccess = function () {
          var fdb = req.result;
          /* as the documents: a connection iOS closed is forgotten (no time limit here, files can be megabytes) */
          fdb.onclose = fdb.onversionchange = function () { if (opening === mine) opening = null; try { fdb.close(); } catch (e) {} };
          resolve(fdb);
        };
        req.onerror = function () { if (opening === mine) opening = null; reject(err("unavailable", req.error)); };
      });
      return mine;
    }
    function run(mode, fn, retried) {
      var p = openIt();
      return p.then(function (fdb) {
        return new Promise(function (resolve, reject) {
          var t, r;
          try { t = fdb.transaction(store, mode); }
          catch (e) {
            if (opening === p) opening = null;
            try { fdb.close(); } catch (x) {}
            if (!retried && e && e.name === "InvalidStateError") resolve(run(mode, fn, true)); else reject(err("unavailable", e));
            return;
          }
          try { r = fn(t.objectStore(store)); } catch (e) { try { t.abort(); } catch (x) {} reject(err("unavailable", e)); return; }
          t.oncomplete = function () {
            /* fn may refuse after reading (imports.put's write-once rule) without failing the transaction */
            if (r && r.refused) reject(err(r.refused)); else resolve(r && "result" in r ? r.result : undefined);
          };
          t.onerror = function () { reject(err("unavailable", t.error)); };
          t.onabort = function () { reject(err(t.error && t.error.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable", t.error)); };
        });
      });
    }
    function close() {
      var p = opening; opening = null;
      if (p) p.then(function (d) { try { d.close(); } catch (e) {} }, function () {});
    }
    return { tx: run, close: close };
  }
  var filesDB = binDB(DB_NAME + "-files", "files"), filesTx = filesDB.tx;
  var files = {
    get: function (key) { return filesTx("readonly", function (os) { return os.get(key); }); },
    put: function (key, value) { return filesTx("readwrite", function (os) { return os.put(value, key); }).then(function () {}); },
    del: function (key) { return filesTx("readwrite", function (os) { return os.delete(key); }).then(function () {}); },
    /* the keys alone (no values read, so no megabytes), those that start with prefix */
    keys: function (prefix) {
      return filesTx("readonly", function (os) { return os.getAllKeys(); }).then(function (ks) {
        return (ks || []).filter(function (k) { return typeof k === "string" && (!prefix || k.indexOf(prefix) === 0); });
      });
    }
  };

  /* ---------------- imported files (docs/design/imported-files.md, decisions.md section 100) ----------------
     What can be got back exactly from a file the player imported (a dictionary's text and index, a deck's pictures and
     sounds) lives here, in its own database lopda-imports; everything else (photos, progress, notes) stays in files or the
     documents. The backup leaves these out unless the player asks for them, and a restore only ever adds them, so the rule
     is: put a thing here only if losing it costs a re-import, never the player's own work. When unsure, use files.
     Only Blobs (a backup reads them a slice at a time), and a key is written once: a second put of the same key and size is
     a no-op, another size is refused ("exists"), so a backup and a restore can never mix two versions of one key. To
     replace a thing, write it under a new key (or del the old one first). */
  var importsDB = binDB(DB_NAME + "-imports", "imports"), importsTx = importsDB.tx;
  function isBlob(v) { var t = Object.prototype.toString.call(v); return t === "[object Blob]" || t === "[object File]"; }
  function under(prefix) { return function (k) { return typeof k === "string" && (!prefix || k.indexOf(prefix) === 0); }; }
  var imports = {
    put: function (key, blob) {
      if (typeof key !== "string" || !key) return Promise.reject(err("bad_request"));
      if (!isBlob(blob)) return Promise.reject(err("not_blob"));
      return importsTx("readwrite", function (os) {
        var out = {}, g = os.get(key);
        g.onsuccess = function () {
          var cur = g.result;
          if (cur != null) { if (!isBlob(cur) || cur.size !== blob.size) out.refused = "exists"; return; }
          os.put(blob, key);
        };
        return out;
      }).then(function () {});
    },
    /* several puts in one transaction (an import's media, a few MB at a time: the iPhone pays for every transaction), each
       with put's write-once rule. -> {written: [keys], kept: [keys], exists: [keys]}; fails as a whole like put (quota) */
    putMany: function (list) {
      list = list || [];
      for (var i = 0; i < list.length; i++) {
        if (typeof list[i].key !== "string" || !list[i].key) return Promise.reject(err("bad_request"));
        if (!isBlob(list[i].value)) return Promise.reject(err("not_blob"));
      }
      var res = { written: [], kept: [], exists: [] };
      if (!list.length) return Promise.resolve(res);
      return importsTx("readwrite", function (os) {
        list.forEach(function (f) {
          var g = os.get(f.key);
          g.onsuccess = function () {
            var cur = g.result;
            if (cur == null) { os.put(f.value, f.key); res.written.push(f.key); }
            else if (isBlob(cur) && cur.size === f.value.size) res.kept.push(f.key);
            else res.exists.push(f.key);
          };
        });
        return { result: res };
      });
    },
    get: function (key) { return importsTx("readonly", function (os) { return os.get(key); }); },
    del: function (key) { return importsTx("readwrite", function (os) { return os.delete(key); }).then(function () {}); },
    /* every key that starts with prefix, in one transaction */
    delPrefix: function (prefix) {
      if (typeof prefix !== "string" || !prefix) return Promise.reject(err("bad_request"));
      return importsTx("readwrite", function (os) {
        var r = os.getAllKeys();
        r.onsuccess = function () { (r.result || []).filter(under(prefix)).forEach(function (k) { os.delete(k); }); };
      }).then(function () {});
    },
    keys: function (prefix) {
      return importsTx("readonly", function (os) { return os.getAllKeys(); }).then(function (ks) { return (ks || []).filter(under(prefix)); });
    },
    /* -> {count, bytes} of the keys under prefix (all when none). The values read are the database's Blob handles: their
       size is known without reading a byte */
    usage: function (prefix) {
      return importsTx("readonly", function (os) {
        var keys = os.getAllKeys(), vals = os.getAll();
        return { get result() {
          var n = 0, b = 0, ok = under(prefix);
          (keys.result || []).forEach(function (k, i) { if (ok(k)) { n++; b += (vals.result[i] && vals.result[i].size) || 0; } });
          return { count: n, bytes: b };
        } };
      });
    },
    /* -> [{key, value}] every imported file, for the backup (Blob handles, not bytes) */
    all: function () {
      return importsTx("readonly", function (os) {
        var keys = os.getAllKeys(), vals = os.getAll();
        return { get result() { return (keys.result || []).map(function (k, i) { return { key: k, value: vals.result[i] }; }); } };
      });
    },
    /* a restore's imported files, added one at a time (each its own transaction, so the phone holds one at a time).
       Nothing is cleared: a key already here with the same size is left alone, another size is replaced by the backup's.
       Never fails as a whole: -> {written, kept, failed}, and a quota error stops the rest (they count as failed) */
    add: function (list) {
      var res = { written: 0, kept: 0, failed: 0 }, full = false;
      return (list || []).reduce(function (p, f) {
        return p.then(function () {
          if (full || typeof f.key !== "string" || !isBlob(f.value)) { res.failed++; return; }
          return importsTx("readwrite", function (os) {
            var out = { result: "kept" }, g = os.get(f.key);
            g.onsuccess = function () {
              var cur = g.result;
              if (isBlob(cur) && cur.size === f.value.size) return;
              os.put(f.value, f.key); out.result = "written";
            };
            return out;
          }).then(function (how) { res[how]++; }, function (e) { res.failed++; if (e && e.code === "quota_exceeded") full = true; });
        });
      }, Promise.resolve()).then(function () { return res; });
    }
  };

  /* ---------------- whole-device dump and load (the backup in Settings) ----------------
     One transaction per database: a dump reads every document, or every file, at one moment; a load clears a store and
     writes it back in the same transaction, so each database is either all old or all new. The two databases cannot share
     a transaction; when the second one fails, the caller writes its own copy of the old data back (apps/settings.js). */
  function dumpAll() {
    var docs = tx("readonly", function (os) { return os.getAll(); }, 0).then(function (recs) {
      return (recs || []).map(function (r) { return { path: r.path, data: r.data }; });
    });
    var fl = filesTx("readonly", function (os) {
      var keys = os.getAllKeys(), vals = os.getAll();
      return { get result() { return (keys.result || []).map(function (k, i) { return { key: k, value: vals.result[i] }; }); } };
    });
    return Promise.all([docs, fl]).then(function (r) { return { docs: r[0], files: r[1] }; });
  }
  /* A page ended between the two transactions (iOS ends background pages) would leave new documents over old files, with
     nothing to say so. The documents' transaction therefore also writes this marker, and only a finished files transaction
     takes it away: found at boot, it means the last restore stopped half way (issue #278). */
  var PENDING = "data/users/local/restore-pending";
  function replaceAll(all) {
    var docs = ((all && all.docs) || []).filter(function (d) { return d && d.path !== PENDING; }), fl = (all && all.files) || [];
    try { docs.forEach(function (d) { checkPath(d.path, true); }); } catch (e) { return Promise.reject(e); }
    return tx("readwrite", function (os) {
      os.clear();
      docs.forEach(function (d) { os.put({ path: d.path, parent: d.path.slice(0, d.path.lastIndexOf("/")), data: d.data }); });
      os.put({ path: PENDING, parent: PENDING.slice(0, PENDING.lastIndexOf("/")), data: { at: Date.now() } });
    }, 0).then(function () {
      return filesTx("readwrite", function (os) {
        os.clear();
        fl.forEach(function (f) { os.put(f.value, f.key); });
      });
    }).then(function () {
      /* both databases are whole: a marker left behind only costs a needless notice, so its removal cannot fail the restore */
      return tx("readwrite", function (os) { os.delete(PENDING); }).catch(function () {});
    }).then(function () {});
  }
  /* -> true when a restore began and did not finish (see PENDING above) */
  function restorePending() {
    return tx("readonly", function (os) { return os.get(PENDING); }).then(function (rec) { return !!rec; });
  }

  /* ---------------- file export ---------------- */
  var MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", txt: "text/plain", md: "text/markdown", zip: "application/zip", json: "application/json", html: "text/html", m3u: "audio/x-mpegurl" };
  function toFile(req) {
    var ext = (req.filename.split(".").pop() || "").toLowerCase(), type = MIME[ext] || "application/octet-stream";
    var blob = req.data instanceof Blob ? req.data : new Blob([req.data], { type: type });
    try { return new File([blob], req.filename, { type: type }); } catch (e) { blob.name = req.filename; return blob; }
  }
  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  function download(file) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    return Promise.resolve({ status: "saved" });
  }
  function share(files) {
    /* files only: with a title as well, iOS "Save to Files" saves the title as a text file next to the file */
    return navigator.share({ files: files }).then(function () { return { status: "saved" }; });
  }
  /* Safari only allows share() during a tap. When the file took a moment to build, the tap is
     gone, so we show a one-tap "save" button and share from that tap instead. */
  function askForTap(files, label) {
    return new Promise(function (resolve, reject) {
      var box = document.createElement("div");
      box.className = "save-sheet";
      box.innerHTML = '<p></p><div class="row"><button class="btn" type="button"></button><button class="btn ghost" type="button"></button></div>';
      var t = window.LopdaStrings ? window.LopdaStrings.t : function (k) { return k; };
      box.querySelector("p").textContent = label || t("common.ready", { name: files[0].name });
      var btns = box.querySelectorAll("button");
      btns[0].textContent = t("common.save"); btns[1].textContent = t("common.cancel");
      btns[0].onclick = function () { box.remove(); share(files).then(resolve, function (e) { reject(err(e && e.name === "AbortError" ? "declined" : "unavailable", e)); }); };
      btns[1].onclick = function () { box.remove(); reject(err("declined")); };
      (document.getElementById("screen") || document.body).appendChild(box);
    });
  }
  /* one click per file; a breath apart, so a browser does not read the whole run as a pop-up */
  function downloadAll(files) {
    return files.reduce(function (pr, file, i) {
      return pr.then(function () {
        return new Promise(function (resolve) { if (i) setTimeout(resolve, 150); else resolve(); }).then(function () { return download(file); });
      });
    }, Promise.resolve()).then(function () { return { status: "saved" }; });
  }
  var downloads = {
    save: function (req) {
      if (!req || typeof req.filename !== "string" || req.data == null) return Promise.reject(err("bad_request"));
      var file = toFile(req);
      var canShare = coarse && navigator.canShare && navigator.share && navigator.canShare({ files: [file] });
      if (!canShare) return download(file);
      return share([file]).catch(function (e) {
        if (e && e.name === "AbortError") throw err("declined", e);
        if (e && e.name === "NotAllowedError") return askForTap([file]);
        throw err("unavailable", e);
      });
    },
    /* a batch (the darkroom's all singles) goes to the share sheet in one go, so iOS can save every
       picture at once; where that is not there, each file downloads on its own */
    saveAll: function (reqs, label) {
      if (!Array.isArray(reqs) || !reqs.length) return Promise.reject(err("bad_request"));
      var files = [];
      for (var i = 0; i < reqs.length; i++) {
        var req = reqs[i];
        if (!req || typeof req.filename !== "string" || req.data == null) return Promise.reject(err("bad_request"));
        files.push(toFile(req));
      }
      var canShare = coarse && navigator.canShare && navigator.share && navigator.canShare({ files: files });
      if (!canShare) return downloadAll(files);
      return share(files).catch(function (e) {
        if (e && e.name === "AbortError") throw err("declined", e);
        if (e && e.name === "NotAllowedError") return askForTap(files, label);
        throw err("unavailable", e);
      });
    }
  };

  /* ---------------- persistence hint ---------------- */
  function persist() {
    try { if (navigator.storage && navigator.storage.persist) return navigator.storage.persist(); } catch (e) {}
    return Promise.resolve(false);
  }

  window.LopdaPlatform = { db: db, files: files, imports: imports, downloads: downloads, persist: persist, dumpAll: dumpAll, replaceAll: replaceAll, restorePending: restorePending, restorePath: PENDING, user: { id: function () { return Promise.resolve("local"); } } };
})();
