/* Two Pies: pixel text and the pies. One picture dot is 2 x 2 CSS pixels everywhere. Text is a small canvas a line of
   lopix12 is drawn into, inside ordinary HTML (real buttons, one real scrolling area), so the layout and a screen reader
   (aria-label) work as on any page. A word with a character the packed font lacks is shown in the system font instead. */
var TPx = (function () {
  "use strict";
  var K = 2, HI = TP_FONT.h, map = {}, RGB = PAD.TONES.map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); });
  var bits = atob(TP_FONT.bits);
  (function () {
    var at = 0;
    for (var i = 0; i < TP_FONT.chars.length; i++) { var w = parseInt(TP_FONT.widths[i], 16); map[TP_FONT.chars[i]] = [w, at]; at += w * HI; }
  })();
  function has(s) { for (var i = 0; i < s.length; i++) if (!map[s[i]]) return false; return true; }
  function width(s) { var n = 0; for (var i = 0; i < s.length; i++) n += map[s[i]] ? map[s[i]][0] : 12; return n; }
  function put(d, x, y, c) { var o = (y * d.width + x) * 4, t = RGB[c]; d.data[o] = t[0]; d.data[o + 1] = t[1]; d.data[o + 2] = t[2]; d.data[o + 3] = 255; }

  /* break a text into lines no wider than max dots: at a space, or before a Chinese character that may start a line */
  var NOSTART = "，。、！？：；」』）,.!?:;)%";
  function wrap(s, max) {
    var lines = [], line = "", brk = -1;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === "\n") { lines.push(line); line = ""; brk = -1; continue; }
      if (line && c.charCodeAt(0) > 0x2e7f && NOSTART.indexOf(c) < 0) brk = line.length;
      line += c;
      if (width(line) > max && brk > 0) { lines.push(line.slice(0, brk).replace(/ +$/, "")); line = line.slice(brk).replace(/^ +/, ""); brk = -1; for (var k = 1; k < line.length; k++) if (line[k - 1] === " " || line.charCodeAt(k) > 0x2e7f && NOSTART.indexOf(line[k]) < 0) brk = k; }
      if (c === " ") brk = line.length;
    }
    if (line) lines.push(line);
    return lines;
  }
  function paint(cv) {
    var o = cv.tp, ls = o.lines, k = o.k, tone = o.inv ? 3 : o.tone, g = cv.getContext("2d"), d = g.createImageData(cv.width, cv.height);
    ls.forEach(function (s, n) {
      var w = width(s), x = o.mid ? Math.floor((cv.width / k - w) / 2) : 0, y = n * (HI + 1);
      for (var i = 0; i < s.length; i++) {
        var m = map[s[i]] || map["?"];
        for (var b = 0; b < m[0] * HI; b++) {
          var p = m[1] + b;
          if (!(bits.charCodeAt(p >> 3) & (128 >> (p & 7)))) continue;
          var px = (x + b % m[0]) * k, py = (y + Math.floor(b / m[0])) * k;
          for (var j = 0; j < k; j++) for (var q = 0; q < k; q++) if (px + q < cv.width) put(d, px + q, py + j, tone);
        }
        x += m[0];
      }
    });
    g.putImageData(d, 0, 0);
  }
  /* text(s, {tone, k, max, mid, inv}) -> an element. tone 0 ink, 1 dark; k: 2 for a double-size line; max: dots per line */
  function text(s, o) {
    o = o || {};
    s = String(s);
    if (!has(s.replace(/\n/g, ""))) {
      var e = document.createElement("span");
      e.className = "sys" + (o.tone === 1 ? " dim" : "");
      e.textContent = s;
      return e;
    }
    var k = o.k || 1, ls = o.max || s.indexOf("\n") >= 0 ? wrap(s, Math.floor((o.max || 999) / k)) : [s], w = 1;
    ls.forEach(function (l) { w = Math.max(w, width(l)); });
    var cv = document.createElement("canvas");
    cv.tp = { lines: ls, k: k, tone: o.tone || 0, mid: o.mid, inv: o.inv };
    cv.width = w * k; cv.height = (ls.length * (HI + 1) - 1) * k;
    size(cv);
    cv.setAttribute("role", "img"); cv.setAttribute("aria-label", s.replace(/\n/g, ", "));
    paint(cv);
    return cv;
  }
  function size(cv) { cv.style.width = cv.width * K + "px"; cv.style.height = cv.height * K + "px"; }
  /* a pressed, chosen or focused key is ink with paper letters: its texts and little pictures are drawn again */
  function invert(el, on) {
    var a = el.querySelectorAll("canvas");
    for (var i = 0; i < a.length; i++) if (a[i].tp && !a[i].tp.inv !== !on) { a[i].tp.inv = on; (a[i].tp.draw || paint)(a[i]); }
  }

  /* the five fills of the slices, by their place in the plan: ink, dark, mid, dots, stripes */
  function fill(i, x, y) { return i === 0 ? 0 : i === 1 ? 1 : i === 2 ? 2 : i === 3 ? (((x + y) % 4 + 4) % 4 === 0 && (x & 1) === 0 ? 0 : 3) : ((((x - y) % 4) + 4) % 4 < 2 ? 0 : 3); }
  /* pie(cv, shares, r): shares add up to 1, from the top, clockwise; with none, an empty dashed plate */
  function pie(cv, v, r) {
    var n = r * 2 + 1;
    if (cv.width !== n) { cv.width = cv.height = n; size(cv); }
    var g = cv.getContext("2d"), d = g.createImageData(n, n), a = [], t = 0, last = 0;
    v.forEach(function (x, i) { t += x; a.push(t); if (x > 0) last = i; });
    for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
      var e = Math.sqrt(x * x + y * y), u = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
      if (e > r + 0.3) continue;
      if (!(t > 0)) { if (e > r - 0.8 && (u * 40) % 2 < 1.1) put(d, x + r, y + r, 1); continue; }
      if (e > r - 0.8) { put(d, x + r, y + r, 0); continue; }
      var i = 0;
      while (i < last && u * t >= a[i]) i++;
      var near = false;
      if (e > 1) for (var k = 0; k <= last; k++) if (v[k] > 0 && v[k] < t) { var z = Math.abs(u - a[k] / t) % 1; z = Math.min(z, 1 - z); if (z * 2 * Math.PI * e < 0.9) { near = true; break; } }
      put(d, x + r, y + r, near ? 3 : fill(i, x, y));
    }
    g.putImageData(d, 0, 0);
  }
  /* a 13-dot square of one fill, the key to the pies */
  function swatch(i) {
    var cv = document.createElement("canvas");
    cv.width = cv.height = 13; size(cv); cv.setAttribute("aria-hidden", "true");
    cv.tp = { draw: function (c) {
      var g = c.getContext("2d"), d = g.createImageData(13, 13);
      for (var y = 0; y < 13; y++) for (var x = 0; x < 13; x++) { var e = !x || !y || x > 11 || y > 11; put(d, x, y, e ? (c.tp.inv ? 3 : 0) : fill(i, x, y)); }
      g.putImageData(d, 0, 0);
    } };
    cv.tp.draw(cv);
    return cv;
  }
  /* the box of a thing to do, 13 dots, ticked or not */
  var MARK = ["..........1", ".........11", "........11.", "1......11..", "11....11...", ".11..11....", "..1111.....", "...11......"];
  function check(done) {
    var cv = document.createElement("canvas");
    cv.width = cv.height = 13; size(cv); cv.setAttribute("aria-hidden", "true");
    cv.tp = { draw: function (c) {
      var g = c.getContext("2d"), d = g.createImageData(13, 13), a = c.tp.inv ? 3 : 0;
      for (var i = 0; i < 13; i++) { put(d, i, 0, a); put(d, i, 12, a); put(d, 0, i, a); put(d, 12, i, a); }
      if (done) MARK.forEach(function (r, y) { for (var x = 0; x < 11; x++) if (r[x] === "1") put(d, x + 1, y + 3, a); });
      g.putImageData(d, 0, 0);
    } };
    cv.tp.draw(cv);
    return cv;
  }
  /* the bar of one area: what it got, and a mark where the wish is; top: the share at the right end; w dots wide */
  function bar(w, real, want, top) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = 13; size(cv); cv.setAttribute("aria-hidden", "true");
    cv.tp = { draw: function (c) {
      var g = c.getContext("2d"), d = g.createImageData(w, 13), on = c.tp.inv, a = on ? 3 : 0, b = on ? 0 : 3, n = Math.round((w - 2) * Math.min(1, real / top)), m = Math.min(w - 2, 1 + Math.round((w - 2) * Math.min(1, want / top)));
      for (var y = 3; y < 10; y++) for (var x = 0; x < w; x++) { var e = !x || y === 3 || x === w - 1 || y === 9; put(d, x, y, e ? (on ? 2 : 1) : x - 1 < n && y > 3 ? a : b); }
      for (y = 0; y < 13; y++) { put(d, m - 1, y, b); put(d, m, y, a); if (m + 1 < w) put(d, m + 1, y, b); }
      g.putImageData(d, 0, 0);
    } };
    cv.tp.draw(cv);
    return cv;
  }
  /* a piece of pie as big as the size says: 1, 2 or 3; 25 dots */
  function piece(s) {
    var cv = document.createElement("canvas"), n = 27, h = [0, 0.16, 0.36, 0.72][s];
    cv.width = n; cv.height = n; size(cv); cv.setAttribute("aria-hidden", "true");
    cv.tp = { draw: function (c) {
      var g = c.getContext("2d"), d = g.createImageData(n, n), on = c.tp.inv, a = on ? 3 : 0;
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var dx = x - 13, dy = y - 13, e = Math.sqrt(dx * dx + dy * dy), u = Math.abs(Math.atan2(dx, -dy));
        if (e > 13.3) continue;
        if (e > 12.3 && (x + y) % 3 === 0) put(d, x, y, on ? 2 : 1);
        if (u <= h * Math.PI) { var side = (h * Math.PI - u) * e; put(d, x, y, e > 12.2 || side < 1 ? a : e > 10.4 ? (on ? 0 : 3) : (dx + dy * 2 + 90) % 7 === 0 ? a : (on ? 2 : 1)); }
      }
      g.putImageData(d, 0, 0);
    } };
    cv.tp.draw(cv);
    return cv;
  }
  return { K: K, text: text, width: width, has: has, invert: invert, pie: pie, swatch: swatch, check: check, bar: bar, piece: piece, wrap: wrap };
})();
