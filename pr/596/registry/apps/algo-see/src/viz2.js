/* The pictures of units 3-7: a linked list's nodes and arrows, a stack as a tube, a hash table's buckets, a tree by
   depth, a small map of places and roads, a stack of calls and a chess board. It adds these modes to Viz.draw and
   draws three extras on the old boxes mode (index numbers over the boxes, the arrow of a ring, empty boxes that may
   be tapped). The frames' own fields are listed at the top of src/algos2.js.

   Every mode lays a frame out as a list of items placed by id; the slide from one frame to the next moves each item
   from its old place to its new one (an item copied from another starts where that one was), exactly as the boxes
   do. A mode's draw returns {hits: [{k, r}]}: what a tap may hit, k as the question counts it. ES5. */
(function () {
  "use strict";
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;
  var small = Viz.small, smallW = Viz.smallW, smallFit = Viz.smallFit;

  /* ---- small drawing helpers ---- */
  function line(s, x0, y0, x1, y1, t, dot) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (var k = 0; k <= n; k++) if (!dot || k % 2 === 0) s.dot(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), t);
  }
  /* an arrowhead at (x, y) pointing along (dx, dy) */
  function head(s, x, y, dx, dy, t) {
    var len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    for (var side = -1; side <= 1; side += 2) {
      var ax = -ux * 0.8 - uy * 0.6 * side, ay = -uy * 0.8 + ux * 0.6 * side;
      line(s, x, y, Math.round(x + ax * 4), Math.round(y + ay * 4), t);
    }
  }
  /* where the line from a box's centre toward (tx, ty) leaves the box */
  function edgePoint(b, tx, ty) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = tx - cx, dy = ty - cy;
    var k = Math.min(dx ? (b.w / 2 + 1) / Math.abs(dx) : 1e9, dy ? (b.h / 2 + 1) / Math.abs(dy) : 1e9);
    return { x: Math.round(cx + dx * k), y: Math.round(cy + dy * k) };
  }
  function link(s, a, b, t, o) {
    o = o || {};
    var p = edgePoint(a, b.x + b.w / 2, b.y + b.h / 2), q = edgePoint(b, a.x + a.w / 2, a.y + a.h / 2);
    line(s, p.x, p.y, q.x, q.y, t, o.dot);
    if (o.thick) line(s, p.x + (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) ? 1 : 0), p.y + (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) ? 0 : 1),
      q.x + (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) ? 1 : 0), q.y + (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) ? 0 : 1), t);
    if (o.arrow) head(s, q.x, q.y, q.x - p.x, q.y - p.y, t);
    return { x: Math.round((p.x + q.x) / 2), y: Math.round((p.y + q.y) / 2) };
  }
  /* a short label on a paper patch, so it reads over a line */
  function tag(s, str, x, y, t) {
    var w = smallW(s, str);
    s.rect(x - 1, y - 1, w + 2, 7, PAPER);
    small(s, str, x, y, t === undefined ? INK : t);
  }

  /* 12 x 12 pictures for the getting-dressed lesson, and the queen: 7 x 7 for small squares, 11 x 11 for big ones */
  var ICONS = {
    shirt: ["............", "...##..##...", ".####..####.", "#####..#####", "############", "##.######.##",
      "..########..", "..########..", "..########..", "..########..", "..########..", "............"],
    /* long sleeves, two buttons: not the shirt (owner, 2026-12-11: the two read alike) */
    coat: ["..##....##..", ".####..####.", "#####..#####", "############", "##.######.##", "##.##..##.##",
      "##.######.##", "##.######.##", "##.##..##.##", "##.######.##", "..########..", "..########.."],
    pants: ["............", "..########..", "..########..", "..########..", "..###..###..", "..###..###..",
      "..###..###..", "..###..###..", "..###..###..", "..###..###..", "..###..###..", "............"],
    socks: ["...###......", "...###......", "...###......", "...###......", "...###......", "...###......",
      "...####.....", "...######...", "...#######..", "....######..", "............", "............"],
    hat: ["............", "............", "....####....", "...######...", "...######...", "...######...",
      "...######...", ".##########.", "############", "............", "............", "............"],
    shoes: ["............", "............", "............", "............", "..###.......", "..###.......",
      "..######....", "..#########.", ".##########.", ".##########.", "............", "............"],
    queen: ["#..#..#", "##.#.##", "#######", "#######", ".#####.", ".......", "#######"],
    queen2: ["#....#....#", "##..###..##", "###.###.###", "###########", "###########", ".#########.", ".#########.",
      "..#######..", "...........", ".#########.", "###########"]
  };
  function icon(s, name, x, y, t) {
    var g = ICONS[name];
    if (!g) return;
    for (var j = 0; j < g.length; j++) for (var i = 0; i < g[j].length; i++) if (g[j].charAt(i) === "#") s.dot(x + i, y + j, t);
  }

  /* one item: a box with its number or letter, a rounded node, or a box with a picture */
  function item(s, p, x, y) {
    var label = p.label !== undefined ? p.label : p.it.v, str = String(label);
    if (str.charAt(0) === "@") {
      var L = Viz.LOOK[p.tag] || Viz.LOOK[""];
      Viz.box(s, x, y, p.w, p.h, "", p.tag);
      icon(s, str.slice(1), x + Math.floor((p.w - 12) / 2), y + Math.floor((p.h - 12) / 2), L[2]);
    } else if (p.h < 14) {
      /* too short for lopix12's 13 rows: the phone's font, as big as the box allows */
      var L2 = Viz.LOOK[p.tag] || Viz.LOOK[""], n = smallFit(s, str, p.w - 2, Math.max(5, p.h - 3));
      Viz.box(s, x, y, p.w, p.h, "", p.tag);
      s.fineText(str, x + Math.floor((p.w - smallW(s, str, n)) / 2), y + Math.floor((p.h - n) / 2), L2[2], n);
    } else Viz.box(s, x, y, p.w, p.h, str, p.tag);
    if (p.round) {
      /* cut the corners: a node, not a box */
      var bg = PAPER, e = (Viz.LOOK[p.tag] || Viz.LOOK[""])[1];
      s.dot(x, y, bg); s.dot(x + p.w - 1, y, bg); s.dot(x, y + p.h - 1, bg); s.dot(x + p.w - 1, y + p.h - 1, bg);
      s.dot(x + 1, y + 1, e); s.dot(x + p.w - 2, y + 1, e); s.dot(x + 1, y + p.h - 2, e); s.dot(x + p.w - 2, y + p.h - 2, e);
    }
  }
  /* a tap target around a drawn item, at least 20 rows tall */
  /* a tap target round a drawn box: at least 20 dots high, kept inside the picture r */
  function pad(b, r) {
    var py = Math.max(3, Math.ceil((20 - b.h) / 2)), h = b.h + 2 * py, y = b.y - py;
    if (r) { y = Math.max(r.y, Math.min(y, r.y + r.h - h)); }
    return { x: b.x - 2, y: y, w: b.w + 4, h: h };
  }

  /* ---- the slide: lay out both frames, move every item from its old place to its new one ---- */
  function slide(s, r, prev, f, t, M) {
    var L = M.layout(s, r, f), O = prev && t < 1 && prev.a ? M.layout(s, r, prev) : null;
    var e = t < 1 ? Viz.ease(t) : 1, old = {}, P = {};
    if (O) O.items.forEach(function (p) { old[p.it.id] = p; });
    L.items.forEach(function (p) {
      var q = O ? old[p.it.id] || (p.it.src !== undefined ? old[p.it.src] : null) : null, x = p.x, y = p.y;
      if (q) { x = Math.round(q.x + (p.x - q.x) * e); y = Math.round(q.y + (p.y - q.y) * e); }
      else if (O) y = p.y - Math.round((1 - e) * 6);
      P[p.it.id] = { x: x, y: y, w: p.w, h: p.h, moving: !!q && (q.x !== p.x || q.y !== p.y) };
    });
    if (M.under) M.under(s, L, P, f);
    var still = L.items.filter(function (p) { return !P[p.it.id].moving; }), moving = L.items.filter(function (p) { return P[p.it.id].moving; });
    still.concat(moving).forEach(function (p) { item(s, p, P[p.it.id].x, P[p.it.id].y); });
    if (M.over) M.over(s, L, P, f);
    return { hits: L.hits || [] };
  }
  function tagOf(f, it) { return (f.tg && f.tg[it.id]) || ""; }

  /* ================= a linked list ================= */
  var LIST = {
    layout: function (s, r, f) {
      var n = Math.max(1, f.a.length), ag = 7, cw = Math.min(18, Math.floor((r.w - ag * (n - 1)) / n));
      if (cw < 13) { ag = 4; cw = Math.floor((r.w - ag * (n - 1)) / n); }
      var h = Math.min(16, cw + 1), x0 = r.x + Math.floor((r.w - (n * cw + (n - 1) * ag)) / 2);
      var drop = Math.min(18, Math.max(8, Math.floor((r.h - 2 * h) / 3)));
      var y = r.y + Math.floor((r.h - (2 * h + drop)) / 2), items = [], hits = [];
      f.a.forEach(function (it, i) {
        var b = { it: it, x: x0 + i * (cw + ag), y: y, w: cw, h: h, tag: tagOf(f, it) };
        items.push(b);
        hits.push({ k: i, r: pad(b, r) });
      });
      if (f.nw) items.push({ it: f.nw.it, x: Math.round(x0 + f.nw.at * (cw + ag) + (cw - cw) / 2), y: y + h + drop, w: cw, h: h, tag: tagOf(f, f.nw.it) });
      return { items: items, hits: hits, ag: ag, cw: cw };
    },
    under: function (s, L, P, f) {
      (f.ln || []).forEach(function (l) {
        var a = P[l[0]], b = P[l[1]];
        if (!a || !b) return;
        if (Math.abs(a.y - b.y) < 2 && b.x - a.x > a.w + L.ag + 1) {
          /* past a node: under it */
          var y2 = a.y + a.h + 3, x1 = a.x + Math.floor(a.w / 2), x2 = b.x + Math.floor(b.w / 2);
          line(s, x1, a.y + a.h, x1, y2, INK); line(s, x1, y2, x2, y2, INK); line(s, x2, y2, x2, b.y + b.h + 1, INK);
          head(s, x2, b.y + b.h + 1, 0, -1, INK);
          return;
        }
        link(s, a, b, INK, { arrow: true });
      });
      /* the head: an arrow into the first node */
      if (L.items.length && f.a.length) {
        var p = P[f.a[0].id], hx = p.x - 5;
        if (hx > 0) { line(s, hx - 3, p.y + Math.floor(p.h / 2), p.x - 2, p.y + Math.floor(p.h / 2), DARK); head(s, p.x - 2, p.y + Math.floor(p.h / 2), 1, 0, DARK); }
      }
    }
  };

  /* ================= a stack of brackets ================= */
  var STACK = {
    layout: function (s, r, f) {
      var bs = Math.min(18, Math.floor((r.h - 4) / 4)), tx = r.x + 2, items = [];
      var n = Math.max(1, f.a.length), x0 = tx + bs + 14, room = r.x + r.w - x0;
      var cw = Math.min(bs, Math.floor((room - 2 * (n - 1)) / n)), rowX = x0 + Math.floor((room - (n * cw + 2 * (n - 1))) / 2);
      var rowY = r.y + Math.floor((r.h - bs) / 2);
      f.a.forEach(function (it, i) { if (it) items.push({ it: it, x: rowX + i * (cw + 2), y: rowY, w: cw, h: bs, tag: tagOf(f, it) }); });
      (f.b || []).forEach(function (it, j) { items.push({ it: it, x: tx + 3, y: r.y + r.h - 3 - (j + 1) * bs, w: bs, h: bs, tag: tagOf(f, it) }); });
      return { items: items, hits: [], tube: { x: tx, y: r.y + r.h - 4 * bs - 4, w: bs + 6, h: 4 * bs + 4 }, row: { x: rowX, y: rowY, cw: cw, h: bs, n: n } };
    },
    under: function (s, L, P, f) {
      var tb = L.tube;
      s.rect(tb.x, tb.y, 1, tb.h, INK); s.rect(tb.x + tb.w - 1, tb.y, 1, tb.h, INK); s.rect(tb.x, tb.y + tb.h - 1, tb.w, 1, INK);
      /* the empty places a bracket left in the row */
      for (var i = 0; i < L.row.n; i++) if (!f.a[i]) Viz.dashed(s, L.row.x + i * (L.row.cw + 2), L.row.y + L.row.h - 3, L.row.cw, 3);
    }
  };

  /* ================= a hash table: ten buckets ================= */
  var HASH = {
    layout: function (s, r, f) {
      var nk = Math.max(1, f.a.length), kh = Math.min(15, Math.max(11, Math.floor(r.h / 5))), kw = Math.min(18, Math.floor((r.w - 2 * (nk - 1)) / nk));
      var kx = r.x + Math.floor((r.w - (nk * kw + 2 * (nk - 1))) / 2), items = [], hits = [];
      var cw = Math.floor((r.w - 9 * 2) / 10), bx = r.x + Math.floor((r.w - (10 * cw + 18)) / 2);
      var labY = r.y + kh + 4, chainY = labY + 7, bh = Math.max(8, Math.min(13, Math.floor((r.y + r.h - chainY) / 3) - 2));
      f.a.forEach(function (it, i) { if (it) items.push({ it: it, x: kx + i * (kw + 2), y: r.y, w: kw, h: kh, tag: tagOf(f, it) }); });
      if (f.hand) items.push({ it: f.hand, x: r.x + Math.floor((r.w - kw) / 2), y: r.y, w: kw, h: kh, tag: tagOf(f, f.hand) });
      f.bu.forEach(function (chain, k) {
        var x = bx + k * (cw + 2);
        chain.forEach(function (it, j) { items.push({ it: it, x: x, y: chainY + j * (bh + 2), w: cw, h: bh, tag: tagOf(f, it) }); });
        hits.push({ k: k, r: { x: x - 1, y: labY - 3, w: cw + 2, h: r.y + r.h - labY + 3 } });
      });
      return { items: items, hits: hits, cw: cw, bx: bx, labY: labY, chainY: chainY, bh: bh, bottom: r.y + r.h };
    },
    under: function (s, L, P, f) {
      for (var k = 0; k < 10; k++) {
        var x = L.bx + k * (L.cw + 2), str = String(k), lit = f.hb === k;
        var lx = x + Math.floor((L.cw - smallW(s, str)) / 2);
        if (lit) { s.rect(x - 1, L.labY - 2, L.cw + 2, 8, INK); small(s, str, lx, L.labY - 1, PAPER); }
        else small(s, str, lx, L.labY - 1, DARK);
        /* the bucket: a dotted floor under its chain */
        for (var i = 0; i < L.cw; i += 2) s.dot(x + i, L.bottom - 1, lit ? INK : MID);
        s.dot(x, L.bottom - 2, lit ? INK : MID); s.dot(x + L.cw - 1, L.bottom - 2, lit ? INK : MID);
        var chain = f.bu[k];
        for (var j = 1; j < chain.length; j++) {
          var p = P[chain[j].id];
          if (p) s.rect(x + Math.floor(L.cw / 2), p.y - 2, 1, 2, INK);
        }
      }
    }
  };

  /* ================= a tree laid out by depth ================= */
  function depth(k) { return Math.floor(Math.log(k + 1) / Math.LN2 + 1e-9); }
  var TREE = {
    layout: function (s, r, f) {
      var levels = f.a.length > 7 ? 4 : 3, items = [], hits = [], bh = 14, th = r.h - (f.b ? bh + 4 : 0);
      var nh = Math.min(16, Math.max(10, Math.floor(th / (levels + (levels - 1) * 0.45))));
      var step = (th - nh) / (levels - 1), nw = Math.max(nh, Math.min(20, Math.floor(r.w / Math.pow(2, levels - 1)) - 2));
      var place = {};
      f.a.forEach(function (it, k) {
        if (!it) return;
        var d = depth(k), pos = k - (Math.pow(2, d) - 1), cx = r.x + (pos + 0.5) * r.w / Math.pow(2, d);
        var b = { it: it, x: Math.round(cx - nw / 2), y: Math.round(r.y + d * step), w: nw, h: nh, tag: tagOf(f, it), round: true };
        place[k] = b;
        items.push(b);
        hits.push({ k: k, r: pad(b, r) });
      });
      if (f.hand) items.push({ it: f.hand, x: r.x, y: r.y, w: nw, h: nh, tag: tagOf(f, f.hand) });
      var row = null;
      if (f.b) {
        var n = f.b.length, cw = Math.min(18, Math.floor((r.w - 2 * (n - 1)) / Math.max(1, n)));
        row = { x: r.x + Math.floor((r.w - (n * cw + 2 * (n - 1))) / 2), y: r.y + r.h - bh, cw: cw, n: n };
        f.b.forEach(function (it, i) { if (it) items.push({ it: it, x: row.x + i * (cw + 2), y: row.y, w: cw, h: bh, tag: tagOf(f, it) }); });
      }
      return { items: items, hits: hits, place: place, row: row, bh: bh };
    },
    under: function (s, L, P, f) {
      f.a.forEach(function (it, k) {
        if (!it || k === 0) return;
        var pk = (k - 1) >> 1, par = f.a[pk];
        if (!par) return;
        /* the line stays between the slots, even while two numbers trade places */
        var a = L.place[pk], b = L.place[k];
        line(s, a.x + Math.floor(a.w / 2), a.y + a.h, b.x + Math.floor(b.w / 2), b.y - 1, DARK);
      });
      if (L.row) for (var i = 0; i < L.row.n; i++) if (!f.b[i]) Viz.dashed(s, L.row.x + i * (L.row.cw + 2), L.row.y, L.row.cw, L.bh);
    }
  };

  /* ================= a small map: places and roads ================= */
  var GRAPH = {
    layout: function (s, r, f) {
      /* a map of letters keeps its places small; a map of pictures (f.spots: two to a column) lets them grow */
      var sh = f.q ? 14 : 0, gh = r.h - (f.q ? sh + 3 : 0), ns = Math.max(12, Math.min(16, Math.floor(gh / 4)));
      if (f.spots) ns = Math.max(14, Math.min(20, Math.floor(gh / 3)));
      var spots = f.spots || Algos.more.SPOTS, items = [], hits = [];
      f.a.forEach(function (it, k) {
        var sp = spots[k], b = { it: it, x: r.x + Math.round(sp[0] * (r.w - ns)), y: r.y + Math.round(sp[1] * (gh - ns)), w: ns, h: ns, tag: tagOf(f, it), round: true };
        items.push(b);
        hits.push({ k: k, r: pad(b, r) });
      });
      return { items: items, hits: hits, r: r, sh: sh, gh: gh };
    },
    under: function (s, L, P, f) {
      var nodes = f.a;
      (f.e || []).forEach(function (e) {
        var a = P[nodes[e[0]].id], b = P[nodes[e[1]].id], t = e[3];
        var mid = link(s, a, b, t === "out" ? MID : t === "" ? DARK : INK, { arrow: e[4], thick: t === "tree" || t === "cmp", dot: t === "out" });
        if (e[2]) tag(s, String(e[2]), mid.x - 1, mid.y - 2, t === "out" ? MID : INK);
      });
    },
    over: function (s, L, P, f) {
      var r = L.r;
      if (f.d) for (var k in f.d) {
        var p = P[f.a[k].id], str = f.d[k], w = smallW(s, str);
        /* a place's count (what a thing still waits for, a distance so far) is a badge on its top right corner, so
           it can only belong to that place */
        var bw = w + 4, bx = Math.min(r.x + r.w - bw, p.x + p.w - 5), by = Math.max(r.y, p.y - 4);
        s.rect(bx, by, bw, 9, INK);
        small(s, str, bx + 2, by + 2, PAPER);
      }
      if (!f.q) return;
      /* the strip under the map: the queue, the path, the order so far, or one place's neighbours */
      var items = f.q.items, y0 = r.y + r.h - L.sh, x = r.x, w = L.sh;
      items.forEach(function (v, i) {
        var t = f.q.t === "list" && i === 0 ? "key" : f.q.t === "stack" && i === items.length - 1 ? "key" : f.q.t === "queue" && i === 0 ? "cmp" : "";
        item(s, { it: { v: v }, w: w, h: L.sh, tag: t }, x, y0);
        x += w + 2;
        if (f.q.t === "list" && i === 0) { s.rect(x, y0 + Math.floor(L.sh / 2), 3, 1, INK); x += 6; }
        if (f.q.t === "order" && i < items.length - 1) { s.dot(x - 1, y0 + Math.floor(L.sh / 2), DARK); }
      });
      if (!items.length) Viz.dashed(s, x, y0, w, L.sh);
    }
  };

  /* ================= a stack of calls ================= */
  var CALLS = {
    layout: function (s, r, f) {
      var cap = f.cap || f.a.length || 1, bh = Math.max(9, Math.min(18, Math.floor((r.h - 2) / cap))), w = 44;
      var x = r.x + Math.floor((r.w - w - 46) / 2), items = [];
      f.a.forEach(function (it, j) { items.push({ it: it, x: x, y: r.y + r.h - 1 - (j + 1) * bh, w: w, h: bh - 1, tag: tagOf(f, it) }); });
      return { items: items, hits: [], x: x, w: w, base: r.y + r.h - 1 };
    },
    under: function (s, L) { s.rect(L.x - 4, L.base, L.w + 8, 1, INK); },
    over: function (s, L, P, f) {
      f.a.forEach(function (it) {
        var p = P[it.id], v = f.ret && f.ret[it.id];
        if (v === undefined || p.moving) return;
        var str = "= " + v, tw = s.measure(str, 1), x = p.x + p.w + 6;
        if (p.h >= 13) s.text(str, x, p.y + Math.floor((p.h - 13) / 2) + 1, v === "?" ? MID : INK, 1);
        else small(s, str, x, p.y + Math.floor((p.h - 5) / 2), v === "?" ? MID : INK);
      });
    }
  };

  /* ================= a chess board ================= */
  var BOARD = {
    layout: function (s, r, f) {
      var n = f.board, cs = Math.max(6, Math.min(22, Math.floor((r.h - 2) / n), Math.floor((r.w - 2) / n)));
      var x0 = r.x + Math.floor((r.w - n * cs) / 2), y0 = r.y + Math.floor((r.h - n * cs) / 2);
      return { items: [], hits: [], n: n, cs: cs, x0: x0, y0: y0 };
    },
    under: function (s, L, P, f) {
      var n = L.n, cs = L.cs;
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var k = y * n + x, bx = L.x0 + x * cs, by = L.y0 + y * cs, t = f.mk[k] || "";
        s.rect(bx, by, cs, cs, (x + y) % 2 ? MID : PAPER);
        if (t === "out") s.dither(bx + 1, by + 1, cs - 2, cs - 2, DARK);
        if (t === "cmp") { s.rect(bx, by, cs, cs, INK); s.dither(bx + 2, by + 2, cs - 4, cs - 4, DARK); }
        if (t === "no") { s.rect(bx, by, cs, cs, PAPER); line(s, bx + 2, by + 2, bx + cs - 3, by + cs - 3, INK); line(s, bx + cs - 3, by + 2, bx + 2, by + cs - 3, INK); }
        /* the big crown once a square has room for it and a margin */
        var qn = cs >= 15 ? "queen2" : "queen", qw = ICONS[qn][0].length;
        if (f.a[k]) icon(s, qn, bx + Math.floor((cs - qw) / 2), by + Math.floor((cs - ICONS[qn].length) / 2), INK);
        if (t === "found") s.corners({ x: bx, y: by, w: cs, h: cs });
      }
      s.frame(L.x0 - 1, L.y0 - 1, n * cs + 2, n * cs + 2, INK);
    }
  };

  var MODES = { list: LIST, stack: STACK, hash: HASH, tree: TREE, graph: GRAPH, calls: CALLS, board: BOARD };

  /* ---- the boxes mode's extras ---- */
  function extras(s, g, f) {
    var i, x;
    if (f.idx) for (i = 0; i < g.n; i++) {
      x = Viz.cellX(g, i) + Math.floor((g.cw - smallW(s, String(i))) / 2);
      small(s, String(i), x, g.rowY - 7, DARK);
    }
    if (f.ring && g.n > 1) {
      /* the last box leads back to the first */
      var y = g.rowY + g.rowH + 13, xa = Viz.cellX(g, g.n - 1) + Math.floor(g.cw / 2), xb = Viz.cellX(g, 0) + Math.floor(g.cw / 2);
      for (x = xb; x <= xa; x += 2) s.dot(x, y, DARK);
      s.rect(xa, g.rowY + g.rowH + 11, 1, 2, DARK);
      s.rect(xb, g.rowY + g.rowH + 11, 1, 2, DARK);
      s.dot(xb - 1, g.rowY + g.rowH + 12, DARK); s.dot(xb + 1, g.rowY + g.rowH + 12, DARK);
    }
  }

  var base = Viz.draw;
  Viz.draw = function (s, r, prev, f, t, mode) {
    if (MODES[mode]) return slide(s, r, prev, f, t, MODES[mode]);
    var g = base(s, r, prev, f, t, mode);
    if (g && mode === "boxes") extras(s, g, f);
    return g;
  };
  /* what a tap may hit: [{k, r}] */
  Viz.hits = function (g, f) {
    if (!g) return [];
    if (g.hits) return g.hits;
    var out = [];
    for (var k = 0; k < f.a.length; k++) if (f.a[k] || f.tapAll) out.push({ k: k, r: Viz.cellRect(g, k) });
    return out;
  };
  Viz.icon = icon;
})();
