/*
 * Lo-PDA runtime: a flashcard's two faces as safe HTML. Pure functions on strings, no DOM, for the card box and its tests.
 *
 * A note type's templates (Anki's syntax, read as documentation: {{Field}}, {{#Field}}..{{/Field}}, {{^Field}}..{{/Field}},
 * {{FrontSide}}, filters such as {{text:Field}}, {{cloze:Text}}, {{type:Field}}, {{furigana:Field}}) are filled from
 * the note's fields, then the result is cleaned: the deck's HTML comes from anyone, so only a short list of plain tags
 * survives, every attribute is dropped, script, style, iframes and the like go with their content. Colours, fonts and
 * sizes go too: the screen has four tones and its own font. What remains is built again from scratch, so the string can
 * be set as innerHTML.
 *
 *   LopdaCardText.face(type, note, ord, side, extra) -> {html, media: [{name, sound}], empty}
 *     type   {name, cloze, fields, tmpls: [{q, a}]}   note {f: [html], t: [tags]}   ord: the card's template (cloze: number-1)
 *     side   "q" | "a"   extra {deck: "A::B"}
 *   In html a picture is <img data-m="i"> and a sound <button data-m="i"></button>, i an index into media: the card box puts
 *   a dithered picture and a play key there. A cloze gap is <span class="cz">.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  /* ---------- the template ---------- */
  function stripHtml(s) { return String(s).replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " "); }
  function filled(s) { return stripHtml(s).replace(/\[sound:[^\]]*\]/g, "x").trim().length > 0 || /<img\b/i.test(s); }

  /* {{#F}}...{{/F}} and {{^F}}...{{/F}}, innermost first, so nested sections work */
  function sections(t, get) {
    var re = /\{\{([#^])\s*([^}]+?)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/, m, guard = 0;
    while ((m = re.exec(t)) && guard++ < 500) {
      var on = filled(get(m[2]) || "");
      if (m[1] === "^") on = !on;
      t = t.slice(0, m.index) + (on ? m[3] : "") + t.slice(m.index + m[0].length);
    }
    return t;
  }

  /* cloze: {{c1::answer}} or {{c1::answer::hint}}. n is the card's number; side q hides it, side a shows it */
  function cloze(s, n, side, only) {
    var re = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g, out = [], m;
    var r = s.replace(re, function (_, num, ans, hint) {
      if (+num !== n) return only ? "" : ans;
      out.push(ans);
      if (side === "q") return "<lo-cz>[" + (hint ? hint : "...") + "]</lo-cz>";
      return "<lo-cz>" + ans + "</lo-cz>";
    });
    return only ? out.join(", ") : r;
  }
  /* 漢字[かんじ]: a reading in brackets after the word it reads; a space may separate words */
  function furigana(s, mode) {
    return s.replace(/ ?([^ >\[]+?)\[([^\]]+)\]/g, function (_, base, reading) {
      if (mode === "kana") return reading;
      if (mode === "kanji") return base;
      return "<ruby>" + base + "<rt>" + reading + "</rt></ruby>";
    });
  }

  function fill(t, get, ctx) {
    t = sections(t, get);
    return t.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (_, spec) {
      var parts = spec.split(":"), name = parts.pop().trim(), filters = parts.map(function (f) { return f.trim().toLowerCase(); });
      if (name === "FrontSide" && !filters.length) return ctx.front || "";
      var v = get(name);
      if (v == null) return "";
      for (var i = filters.length - 1; i >= 0; i--) {
        var f = filters[i];
        if (f === "text") v = stripHtml(v);
        else if (f === "cloze") v = cloze(v, ctx.n, ctx.side, false);
        else if (f === "cloze-only") v = cloze(v, ctx.n, ctx.side, true);
        else if (f === "type") v = ctx.side === "a" ? v : "";
        else if (f === "furigana" || f === "kana" || f === "kanji") v = furigana(v, f);
        else if (f === "tts" || /^tts\b/.test(f)) v = "";
        /* hint and filters we do not know: the text as it is */
      }
      return v;
    });
  }

  function face(type, note, ord, side, extra) {
    extra = extra || {};
    var fields = {}, i;
    for (i = 0; i < type.fields.length; i++) fields[type.fields[i]] = note.f[i] == null ? "" : note.f[i];
    var deck = extra.deck || "";
    var special = { Tags: (note.t || []).join(" "), Type: type.name || "", Deck: deck, Subdeck: deck.split("::").pop(),
      Card: "Card " + (ord + 1) };
    function get(name) { return Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : Object.prototype.hasOwnProperty.call(special, name) ? special[name] : null; }
    var tmpl = type.cloze ? type.tmpls[0] : type.tmpls[ord];
    if (!tmpl) return { html: "", media: [], empty: true };
    var front = fill(tmpl.q, get, { n: ord + 1, side: "q" }), raw = front;
    /* the back's {{FrontSide}} is the front as it was shown, gaps and all, as in Anki */
    if (side === "a") raw = fill(tmpl.a, get, { n: ord + 1, side: "a", front: front });
    var out = clean(raw);
    out.empty = !filled(front);
    return out;
  }

  /* ---------- cleaning ---------- */
  /* tags kept as they are; others become the tag on the right; anything not listed is dropped but its text kept */
  var KEEP = {}, MAP = { strong: "b", em: "i", del: "s", strike: "s", font: "span", center: "div", a: "span", big: "b",
    h1: "h3", h2: "h3", h4: "h3", h5: "h3", h6: "h3", section: "div", article: "div", main: "div", header: "div", footer: "div",
    tt: "code", kbd: "code", samp: "code", mark: "b", ins: "u", label: "span", dl: "div", dt: "b", dd: "div", "lo-cz": "lo-cz" };
  "b i u s sub sup br hr p div span ruby rt rb rp ul ol li table thead tbody tfoot tr td th h3 blockquote pre code small img".split(" ")
    .forEach(function (t) { KEEP[t] = true; });
  /* their content goes too */
  var DROP = {}; "script style head title iframe object embed noscript template svg math audio video canvas form input textarea select button applet frame frameset link meta base"
    .split(" ").forEach(function (t) { DROP[t] = true; });
  var VOID = { br: 1, hr: 1, img: 1 };

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* text from the deck: entities stay (they are text already), a stray < or > is escaped */
  function text(s) { return s.replace(/&(?![a-zA-Z][a-zA-Z0-9]{0,31};|#\d{1,7};|#x[0-9a-fA-F]{1,6};)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function unescapeHtml(s) {
    return s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, function (_, e) { return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'", nbsp: " " }[e]; });
  }
  function attr(attrs, name) {
    var re = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"), m = re.exec(attrs);
    return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) : null;
  }

  function clean(html) {
    var media = [], index = {}, out = "", open = [], dropping = null, dropDepth = 0, last = 0, m;
    function mediaAt(name, sound) {
      var k = (sound ? "s:" : "i:") + name;
      if (!(k in index)) { index[k] = media.length; media.push({ name: name, sound: !!sound }); }
      return index[k];
    }
    function emitText(t) {
      if (dropping || !t) return;
      /* [sound:name] becomes a play key; the name is plain text in the field (HTML-escaped where needed) */
      var re = /\[sound:([^\]]+)\]/g, at = 0, s;
      while ((s = re.exec(t))) {
        out += text(t.slice(at, s.index));
        out += '<button data-m="' + mediaAt(unescapeHtml(s[1]).trim(), true) + '"></button>';
        at = s.index + s[0].length;
      }
      out += text(t.slice(at));
    }
    var re = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    while ((m = re.exec(html))) {
      emitText(html.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[0].charAt(1) === "!") continue;
      var close = m[1] === "/", tag = m[2].toLowerCase(), attrs = m[3] || "";
      if (dropping) {
        if (tag === dropping) dropDepth += close ? -1 : (/\/\s*$/.test(attrs) ? 0 : 1);
        if (dropDepth <= 0) dropping = null;
        continue;
      }
      if (DROP[tag]) { if (!close && !/\/\s*$/.test(attrs)) { dropping = tag; dropDepth = 1; } continue; }
      var t = KEEP[tag] ? tag : MAP[tag];
      if (!t) continue;
      if (t === "img") {
        if (close) continue;
        var src = attr(attrs, "src");
        /* only the deck's own files: no links out (the screen never reaches the network for a card) */
        if (src && !/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^\/\//.test(src)) out += '<img data-m="' + mediaAt(unescapeHtml(src), false) + '">';
        continue;
      }
      if (VOID[t]) { if (!close) out += "<" + t + ">"; continue; }
      if (!close) {
        out += t === "lo-cz" ? '<span class="cz">' : "<" + t + ">";
        open.push(t);
      } else {
        var at = open.lastIndexOf(t);
        if (at < 0) continue;
        while (open.length > at) { var c = open.pop(); out += c === "lo-cz" ? "</span>" : "</" + c + ">"; }
      }
    }
    emitText(html.slice(last));
    while (open.length) { var c2 = open.pop(); out += c2 === "lo-cz" ? "</span>" : "</" + c2 + ">"; }
    return { html: out, media: media };
  }

  root.LopdaCardText = { face: face, clean: clean, fill: fill, cloze: cloze, furigana: furigana, stripHtml: stripHtml, esc: esc };
})(typeof self !== "undefined" ? self : this);
