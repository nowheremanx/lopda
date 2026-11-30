/* English travel: the save document's reader. MIT License.
   No DOM, no PAD and no clock: the app hands in what PAD.load gave it, the course's order and its lesson ids,
   and gets back a clean document plus whether it may ever be written over. ES5 on purpose: it is inlined. */
var SaveDoc = (function () {
  var V = 1;

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  function blank() {
    return {
      srs: { boxes: {}, days: { last: "", streak: 0 } },
      prog: { les: [], goal: { day: "", n: 0 }, log: [] },
      picks: {}, seen: []
    };
  }

  function readSeen(saved, lessonIds) {
    var out = [], allowed = Array.isArray(lessonIds) ? lessonIds : [];
    (Array.isArray(saved) ? saved : []).forEach(function (id) {
      if (typeof id === "string" && allowed.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  function readPicks(saved) {
    var out = {};
    if (!isObj(saved)) return out;
    for (var u in saved) {
      if (!has(saved, u) || !/^u\d+$/.test(u) || !isObj(saved[u])) continue;
      var nb = {}, k, n = 0;
      for (k in saved[u]) {
        if (!has(saved[u], k)) continue;
        if (typeof saved[u][k] === "string" && saved[u][k] !== "") { nb[k] = saved[u][k]; n++; }
      }
      if (n) out[u] = nb;
    }
    return out;
  }

  /* the current shape from any save. `failed` is PAD.load's rejection: the caller must not guess or write.
     A save from a newer build is read as far as this one knows and canWrite is false, so it is never written
     over; a save that is not an object (junk) reads as blank and may be written over, as before. */
  function load(saved, failed, order, lessonIds) {
    var out = blank();
    if (failed) return { doc: out, newer: false, unreadable: true, canWrite: false };
    if (!isObj(saved)) return { doc: out, newer: false, unreadable: false, canWrite: true };
    var newer = typeof saved.v === "number" && saved.v > V;
    out.srs = LoLearn.srs.read(saved.srs);
    out.prog = LoLearn.progress.readProgress(saved.prog);
    /* an id this build's course does not have is junk (a dropped lesson would otherwise never stop counting) */
    var ord = Array.isArray(order) ? order : [];
    out.prog.les = out.prog.les.filter(function (id) { return ord.indexOf(id) >= 0; });
    out.picks = readPicks(saved.picks);
    out.seen = readSeen(saved.seen, lessonIds);
    return { doc: out, newer: newer, unreadable: false, canWrite: !newer };
  }

  return { V: V, blank: blank, load: load };
})();
if (typeof module !== "undefined") module.exports = SaveDoc;
