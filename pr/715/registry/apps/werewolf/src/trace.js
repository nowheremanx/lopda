/* 狼人杀 / Werewolf: what went wrong, kept with the game. MIT.
 *
 * iPhone Safari tells a sandboxed page only "Script error." at 0:0 for an error that did not come through a callback the
 * runtime's shim holds (docs/decisions.md section 110), so the words alone cannot be traced (the owner's nine-seat game,
 * 2026-12-24). Each error is kept with the time, the app's version, whether it was masked and the last few things that
 * happened before it: which kind of event on which element, never what was typed. The export carries them. Loaded first.
 */
var WWT = (function () {
  "use strict";
  var VERSION = "0.10.11", KEEP = 8, MAX = 10, recent = [], errors = [], hear = null;
  function now() { return Date.now(); }
  /* what: a few plain words ("click #run", "ask vote"); the same thing again and again (typing) counts once, at its last time */
  function note(what) {
    var l = recent[recent.length - 1];
    if (l && l.w === what) { l.t = now(); l.n = (l.n || 1) + 1; return; }
    recent.push({ w: what, t: now() });
    if (recent.length > KEEP) recent.shift();
  }
  function error(kind, msg, stack) {
    var t = now(), text = String(msg || "").slice(0, 200);
    var e = { t: new Date(t).toISOString(), v: VERSION, kind: kind, msg: text, masked: /^Script error\.?$/.test(text),
      before: recent.map(function (r) { return r.w + (r.n ? " x" + r.n : "") + " -" + (t - r.t) + "ms"; }) };
    if (stack) e.stack = String(stack).split("\n").slice(0, 4).join("\n").slice(0, 400);
    if (errors.length < MAX) { errors.push(e); if (hear) hear(e); }
    return e;
  }
  function where(e) {
    var x = e && e.target;
    if (!x || !x.nodeName) return "";
    return " " + (x.id ? "#" + x.id : String(x.nodeName).toLowerCase());
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    ["click", "input", "compositionstart", "compositionend", "focusin", "focusout"].forEach(function (k) {
      document.addEventListener(k, function (e) { note(k + where(e)); }, true);
    });
    document.addEventListener("visibilitychange", function () { note(document.hidden ? "hidden" : "visible"); });
  }
  if (typeof addEventListener === "function") {
    addEventListener("error", function (e) { error("error", e && e.message, e && e.error && e.error.stack); });
    addEventListener("unhandledrejection", function (e) { var r = e && e.reason; error("promise", (r && r.message) || r, r && r.stack); });
  }
  return { VERSION: VERSION, note: note, error: error, errors: errors, on: function (f) { hear = f; } };
})();
