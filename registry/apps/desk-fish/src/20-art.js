/* The desk, the tank and everything in it. One tone buffer for the whole stage, written with putImageData.
   Layout fills the phone: extra height becomes more wall above the desk; the control keys live in the desk front. */
DF.art = (function () {
  var P = DF.PAPER, M = DF.MID, D = DF.DARK, I = DF.INK;
  var B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

  function buf(w, h) { return new Uint8Array(w * h); }
  function dot(b, W, H, x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H) b[y * W + x] = c;
  }
  function rect(b, W, H, x, y, w, h, c) {
    var x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    var x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
    for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) b[yy * W + xx] = c;
  }
  function dith(b, W, H, x, y, w, h, c0, c1, lv) {
    var x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    var x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
    for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) {
      var on = (B8[(yy & 7) * 8 + (xx & 7)] + 0.5) / 64 < lv;
      b[yy * W + xx] = on ? c1 : c0;
    }
  }
  function line(b, W, H, x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) {
      dot(b, W, H, x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }

  /* lopix12 glyphs, shared with the title screen by the bundler's font block */
  var GLYPHS = {}, CELL = 13;
  function glyph(ch) {
    if (GLYPHS[ch]) return GLYPHS[ch];
    var F = (typeof LoTitle !== "undefined" && LoTitle.fontData) ? LoTitle.fontData() : null;
    CELL = F ? F.cell : 13;
    var src = F && (F.glyphs[ch] || F.glyphs["?"]), adv = 5, m = null, i;
    if (src) {
      var cut = src.indexOf(":");
      adv = +src.slice(0, cut);
      var raw = atob(src.slice(cut + 1));
      m = new Uint8Array(CELL * adv);
      for (i = 0; i < m.length; i++) m[i] = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    }
    return (GLYPHS[ch] = { w: adv, h: CELL, m: m });
  }
  function textWidth(str, k) {
    var w = 0, a = Array.from(String(str));
    for (var i = 0; i < a.length; i++) w += glyph(a[i]).w * (k || 1);
    return w;
  }
  function text(b, W, H, str, x, y, c, k) {
    k = k || 1;
    var a = Array.from(String(str)), cx = Math.round(x);
    for (var n = 0; n < a.length; n++) {
      var g = glyph(a[n]);
      for (var yy = 0; yy < g.h; yy++) for (var xx = 0; xx < g.w; xx++) {
        if (g.m && g.m[yy * g.w + xx]) rect(b, W, H, cx + xx * k, y + yy * k, k, k, c);
      }
      cx += g.w * k;
    }
    return cx;
  }

  /* whole-stage geometry; W is 160, H grows with the phone's aspect */
  function layout(W, H, arrange) {
    var T = DF.T;
    var deskY = H - 48;
    var tx = 14, tw = 132, th = DF.clamp(Math.round(H * 0.34), 66, 104), ty = deskY - th - 2;
    var keys = [];
    var ids = arrange
      ? ["pGrass", "pFern", "pTall", "pRemove", "pDone"]
      : ["feed", "change", "wipe", "arrange", "add"];
    var labels = arrange
      ? [T.grass, T.fern, T.tall, T.removePlant, T.done]
      : [T.feed, T.change, T.wipe, T.arrange, T.add];
    var kw = 30, gap = 2, kx = Math.round((W - (kw * 5 + gap * 4)) / 2), ky = deskY + 7;
    for (var i = 0; i < 5; i++) keys.push({ id: ids[i], label: labels[i], x: kx + i * (kw + gap), y: ky, w: kw, h: 25 });
    var hudY = Math.max(2, ty - 46);
    var winY = 0, calY = 0, hasWall = ty > 78;
    if (hasWall) {
      winY = Math.max(ty > 158 ? 45 : 8, ty - 108);
      calY = ty > 158 ? 45 : Math.max(8, ty - 100);
      /* a short wall leaves no gap between the window and the HUD: move the line to the top edge
         and tuck the window and calendar just below it, clear of the lamp */
      if (hudY < winY + 47) {
        hudY = 2;
        winY = Math.max(winY, hudY + 17);
        calY = Math.max(calY, hudY + 17);
      }
    }
    var lampY = Math.max(hudY + 16, ty - 28);
    return {
      W: W, H: H, deskY: deskY, hudY: hudY, arrange: !!arrange,
      tx: tx, ty: ty, tw: tw, th: th,
      wx: tx + 3, wy: ty + 6, ww: tw - 6, wh: th - 15,
      hasWall: hasWall, winY: winY, calY: calY,
      lamp: { x: tx + tw - 42, y: lampY, w: 28, h: ty - lampY },
      keys: keys
    };
  }

  /* tone shifts for a dim lamp or cloudy water: never add contrast that isn't there */
  function shade(t, dim, pale) {
    if (dim) t = Math.min(3, t + 1);
    if (pale && t <= 1) t = Math.min(3, t + 1);
    return t;
  }
  function oval(b, W, H, cx, cy, rx, ry, fill, edge) {
    cx = Math.round(cx); cy = Math.round(cy);
    for (var y = -ry; y <= ry; y++) {
      var f = Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.4) * (ry + 0.4))));
      var half = Math.max(1, Math.round(rx * f));
      var c = (y === -ry || y === ry) ? edge : (y > ry * 0.4 ? shade(fill, false, true) : fill);
      rect(b, W, H, cx - half, cy + y, half * 2 + 1, 1, c);
      if (y > -ry && y < ry) dot(b, W, H, cx - half, cy + y, edge);
      if (y > -ry && y < ry) dot(b, W, H, cx + half, cy + y, edge);
    }
  }

  /* Fine four-tone fish: 2x2 subpixel coverage + Bayer thresholds give smooth, finer pixels
     at a smaller size; a 1px ink contour and contrasting tail keep each fish legible in the water. */
  function fish(b, W, H, f, L, t, dim, pale) {
    var sp = DF.species(f.kind);
    var stage = DF.fishStage(f);
    var grow = stage === 1 ? 0.78 : (stage === 2 ? 0.90 : 1.0);
    var bodyLen = Math.max(10, Math.round((sp.id === "lantern" ? 14 : sp.id === "veil" ? 13 : 16) * grow));
    var ry = (sp.id === "lantern" ? 4.8 : sp.id === "veil" ? 3.7 : 3.4) * grow;
    var tailLen = Math.max(4, Math.round((sp.id === "veil" ? 11 : 6) * grow));
    var spread = (sp.id === "veil" ? 5.4 : sp.id === "lantern" ? 3.8 : sp.id === "whisker" ? 4.0 : 3.4) * grow;
    var wag = Math.sin(t * 5.2 + f.phase) * (sp.id === "veil" ? 1.5 : 0.9);

    var ox = tailLen + 4;                  /* local x of the tail root */
    var gw = ox + bodyLen + 6;
    var cy = Math.ceil(ry + spread + 4);
    var gh = cy * 2 + 1;
    var g = new Int8Array(gw * gh);
    for (var gi = 0; gi < g.length; gi++) g[gi] = -1;

    function set(x, y, c) {
      x = Math.round(x); y = Math.round(y);
      if (x >= 0 && x < gw && y >= 0 && y < gh) g[y * gw + x] = c;
    }
    function get(x, y) {
      return (x >= 0 && x < gw && y >= 0 && y < gh) ? g[y * gw + x] : -1;
    }
    var SUB = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
    function paint(inside, toneAt, x0, y0, x1, y1) {
      for (var y = Math.max(0, y0 | 0); y <= Math.min(gh - 1, y1 | 0); y++) {
        for (var x = Math.max(0, x0 | 0); x <= Math.min(gw - 1, x1 | 0); x++) {
          var hit = 0;
          for (var s = 0; s < 4; s++) if (inside(x + SUB[s][0], y + SUB[s][1])) hit++;
          if (!hit) continue;
          var lv = (B8[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
          if (lv < hit / 4) set(x, y, toneAt(x, y));
        }
      }
    }
    function strokeMask(x0, y0, x1, y1, c) {
      for (var y = Math.max(0, y0 | 0); y <= Math.min(gh - 1, y1 | 0); y++) {
        for (var x = Math.max(0, x0 | 0); x <= Math.min(gw - 1, x1 | 0); x++) {
          if (get(x, y) >= 0 && (get(x - 1, y) < 0 || get(x + 1, y) < 0 || get(x, y - 1) < 0 || get(x, y + 1) < 0)) set(x, y, c);
        }
      }
    }

    /* Highlights never pale-shift with cloudy water, so a fish stays legible in murky tanks. */
    var ink = I;
    var body = shade(P, dim, false);
    var mid = shade(M, dim, false);
    var dark = shade(D, dim, false);
    var tailFill = sp.id === "whisker" ? body : dark;   /* paper tail over dark bottom, dark tail over mid water */
    var tailRay = sp.id === "whisker" ? dark : body;

    function bodyHalf(u) {
      var p = sp.id === "lantern" ? 0.62 : (sp.id === "whisker" ? 0.96 : 0.78);
      var s = Math.sin(Math.PI * Math.pow(DF.clamp(u, 0, 1), p));
      return ry * (0.10 + 0.90 * s) * (1 - 0.14 * u);
    }
    function tailSpan(u) { return spread * (0.18 + 0.82 * Math.pow(u, sp.id === "veil" ? 0.60 : 0.72)); }
    function tailNotch(u) {
      if (sp.id === "veil") return spread * 0.24 * Math.pow(u, 2.2);
      if (sp.id === "minnow") return spread * 0.44 * Math.pow(u, 1.6);
      return spread * 0.14 * Math.pow(u, 2.2);
    }
    function bend(u) { return cy + wag * u * u; }
    function inTail(x, y) {
      var u = (ox - x) / tailLen;
      if (u < 0 || u > 1) return false;
      var dy = Math.abs(y - bend(u));
      return dy <= tailSpan(u) && (u < 0.22 || dy >= tailNotch(u));
    }
    function inDorsal(x, y) {
      var u = (x - ox) / bodyLen, end = sp.id === "veil" ? 0.74 : 0.64;
      if (u < 0.16 || u > end) return false;
      var peak = Math.sin(Math.PI * (u - 0.16) / (end - 0.16));
      var h = (sp.id === "veil" ? ry * 1.15 : sp.id === "lantern" ? ry * 0.55 : ry * 0.60) * peak;
      return y >= cy - bodyHalf(u) - h && y <= cy - bodyHalf(u) + 0.6;
    }
    function inAnal(x, y) {
      var u = (x - ox) / bodyLen, end = sp.id === "veil" ? 0.66 : 0.50;
      if (u < 0.18 || u > end) return false;
      var peak = Math.sin(Math.PI * (u - 0.18) / (end - 0.18));
      var h = (sp.id === "veil" ? ry * 0.95 : ry * 0.50) * peak;
      return y <= cy + bodyHalf(u) + h && y >= cy + bodyHalf(u) - 0.6;
    }
    function inPectoral(x, y) {
      var u = (x - ox) / bodyLen;
      if (u < 0.52 || u > 0.79) return false;
      var t = (u - 0.52) / 0.27;
      var drop = (sp.id === "whisker" ? ry * 1.15 : ry * 0.72) * Math.sin(Math.PI * t);
      return y >= cy + 0.6 && y <= cy + bodyHalf(u) + drop;
    }
    function inBody(x, y) {
      var u = (x - ox) / bodyLen;
      return u >= 0 && u <= 1 && Math.abs(y - cy) <= bodyHalf(u);
    }
    function finTone(fi) {
      return function (x, y) {
        var u = fi === 0 ? (ox - x) / tailLen : (x - ox) / bodyLen;
        var rayOn = u > 0.26 && Math.abs((u * (sp.id === "veil" ? 6 : 4) + y * 0.16) % 1 - 0.5) > 0.44;
        return rayOn ? tailRay : tailFill;
      };
    }

    /* tail, dorsal, anal and pectoral fins: contrasting fill, fine rays, ink contour */
    var fins = [inTail, inDorsal, inAnal, inPectoral];
    for (var fi = 0; fi < fins.length; fi++) paint(fins[fi], finTone(fi), 0, 0, gw - 1, gh - 1);
    strokeMask(0, 0, gw - 1, gh - 1, ink);

    /* body: dark back, paper flank, structured mid belly */
    var bx0 = ox - 1, bx1 = ox + bodyLen + 1, by0 = cy - ry - 2, by1 = cy + ry + 2;
    paint(inBody, function (x, y) {
      var bu = (x - ox) / bodyLen, hh = Math.max(0.6, bodyHalf(bu));
      var v = (y - cy) / hh;
      var c = body;
      if (v < -0.58) c = dark;
      else if (v > 0.62) c = (sp.id === "whisker" ? body : mid);
      else if (v > 0.30 && (B8[(y & 7) * 8 + (x & 7)] + 0.5) / 64 < 0.33) c = mid;
      if (sp.id === "minnow" && Math.abs(v + 0.10) < 0.14 && bu > 0.14 && bu < 0.80) c = dark;
      if (sp.id === "veil" && bu > 0.26 && bu < 0.66 && (x % 4 === 0) && Math.abs(v - 0.12) < 0.22) c = mid;
      if (sp.id === "whisker" && v > 0.20 && v < 0.62) c = body;
      return c;
    }, bx0, by0, bx1, by1);
    /* gill arc and mouth */
    var gx = ox + Math.round(0.68 * bodyLen);
    for (var gv = -0.50; gv <= 0.50; gv += 0.20) {
      var gy = cy + gv * bodyHalf(0.68);
      set(gx + Math.round(Math.abs(gv)), gy, sp.id === "whisker" ? body : dark);
    }
    set(ox + bodyLen, cy + 1, ink);
    /* eye: one ink pixel with a paper glint (paper pixel with ink pupil on the dark whisker) */
    var ex = ox + Math.round(0.80 * bodyLen), ey = cy - Math.max(1, Math.round(ry * 0.26));
    if (sp.id === "whisker") { set(ex, ey, body); set(ex + 1, ey, ink); }
    else { set(ex, ey, ink); set(ex + 1, ey - 1, body); }
    /* species ornaments */
    if (sp.id === "lantern") {
      var lx0 = ox + Math.round(0.78 * bodyLen), ly0 = cy - bodyHalf(0.78);
      var lx1 = ox + bodyLen + 2, ly1 = ly0 - 3;
      line(g, gw, gh, lx0, ly0, lx0 + 2, ly1 + 2, ink);
      line(g, gw, gh, lx0 + 2, ly1 + 2, lx1, ly1, ink);
      rect(g, gw, gh, lx1 - 1, ly1 - 1, 3, 3, ink);
      set(lx1, ly1, body);
    } else if (sp.id === "whisker") {
      var mx0 = ox + bodyLen;
      line(g, gw, gh, mx0, cy + 1, mx0 + 3, cy + 3, ink);
      line(g, gw, gh, mx0, cy + 1, mx0 + 3, cy + 4, ink);
      for (var sc = 0.18; sc <= 0.62; sc += 0.12) set(ox + Math.round(sc * bodyLen), cy - bodyHalf(sc), ink);
    }
    strokeMask(bx0 - 1, by0 - 1, bx1 + 1, by1 + 1, ink);

    /* place the local buffer into the tank, mirrored by direction and clipped to the glass */
    var fx = Math.round(L.wx + f.x * L.ww), fy = Math.round(L.wy + f.y * (L.wh - 7));
    var dir = f.dir < 0 ? -1 : 1;
    var x0 = fx - (dir > 0 ? ox : gw - 1 - ox);
    if (f.y > 0.62) rect(b, W, H, fx - bodyLen / 2, L.wy + L.wh + 1, bodyLen, 1, I);
    for (var ly2 = 0; ly2 < gh; ly2++) {
      var py = fy - cy + ly2;
      if (py < L.wy + 3 || py > L.wy + L.wh - 3) continue;
      for (var lx2 = 0; lx2 < gw; lx2++) {
        var tone = g[ly2 * gw + lx2];
        if (tone < 0) continue;
        var px = x0 + (dir > 0 ? lx2 : gw - 1 - lx2);
        if (px < L.wx + 2 || px > L.wx + L.ww - 3) continue;
        dot(b, W, H, px, py, tone);
      }
    }
  }

  function plant(b, W, H, L, pl, t, dim) {
    var px = L.wx + (typeof pl.x === "number" ? pl.x : 0.5) * L.ww;
    var base = L.wy + L.wh + 4;
    var h = Math.round((pl.kind === "tall" ? 34 : pl.kind === "fern" ? 24 : 18) * (0.5 + pl.growth * 0.5));
    var sway = Math.sin(t * 0.9 + pl.phase) * 1.6;
    var tone = shade(pl.kind === "fern" ? D : M, dim, false);
    var hi = shade(P, dim, false);
    if (pl.kind === "grass") {
      for (var i = -2; i <= 2; i++) {
        var bx = px + i * 2, hh = h - Math.abs(i) * 2;
        for (var y = 0; y < hh; y++) {
          dot(b, W, H, bx + sway * y / hh, base - y, i % 2 ? tone : hi);
        }
      }
    } else if (pl.kind === "fern") {
      line(b, W, H, px, base, px + sway, base - h, tone);
      for (var j = 3; j < h; j += 4) {
        var lx = px + sway * j / h, ly = base - j;
        line(b, W, H, lx, ly, lx - 4, ly - 2, tone);
        line(b, W, H, lx, ly, lx + 4, ly - 2, hi);
      }
    } else {
      for (var s = -1; s <= 1; s += 2) {
        var topx = px + sway + s * 5, topy = base - h + (s > 0 ? 3 : 0);
        line(b, W, H, px, base, topx, topy, tone);
        oval(b, W, H, topx, topy, 3, 2, tone, shade(I, dim, false));
        dot(b, W, H, topx - 1, topy - 1, hi);
      }
    }
  }

  function wall(b, W, H, L, s, t, on) {
    var hour = new Date(s.t).getHours();
    var night = !on && (hour < 6 || hour >= 19);
    /* wallpaper: paper with faint vertical seams and a shaded top edge, no all-over grain */
    rect(b, W, H, 0, 0, W, L.deskY, P);
    for (var x = 8; x < W; x += 54) rect(b, W, H, x, 0, 1, L.deskY, M);
    dith(b, W, H, 0, 0, W, 8, P, M, 0.22);
    rect(b, W, H, 0, L.deskY - 5, W, 5, M);
    dith(b, W, H, 0, L.deskY - 8, W, 3, P, M, 0.30);

    /* a shelf above the window on tall screens: three books, a clock, a trailing plant */
    if (L.ty > 158) {
      var sy = 14;
      rect(b, W, H, 10, sy + 14, 94, 3, I);
      rect(b, W, H, 12, sy + 12, 90, 2, D);
      rect(b, W, H, 16, sy + 2, 6, 12, D);
      rect(b, W, H, 17, sy + 3, 4, 1, P);
      rect(b, W, H, 23, sy, 7, 14, I);
      rect(b, W, H, 24, sy + 2, 5, 1, P);
      rect(b, W, H, 31, sy + 4, 6, 10, M);
      rect(b, W, H, 32, sy + 5, 4, 1, I);
      /* small round clock */
      oval(b, W, H, 60, sy + 6, 7, 7, P, I);
      line(b, W, H, 60, sy + 6, 60, sy + 2, I);
      line(b, W, H, 60, sy + 6, 63, sy + 7, I);
      /* a pot with a hanging vine */
      rect(b, W, H, 82, sy + 6, 12, 8, D);
      rect(b, W, H, 81, sy + 4, 14, 3, I);
      for (var v = 0; v < 16; v++) {
        var vx = 88 + Math.round(Math.sin(v * 0.4 + t * 0.5) * 3);
        dot(b, W, H, vx, sy + 14 + v, v % 3 === 0 ? I : D);
        if (v % 4 === 1) dot(b, W, H, vx - 2, sy + 14 + v, M);
      }
    }
    /* window, anchored above the tank when there is room */
    if (L.hasWall) {
      var wy = L.winY, wx = 12, ww = 38, wh = 40;
      rect(b, W, H, wx - 2, wy - 2, ww + 4, wh + 4, I);
      var sky = night ? I : (hour >= 17 || hour < 8 ? D : M);
      rect(b, W, H, wx, wy, ww, wh, sky);
      if (night) {
        dith(b, W, H, wx, wy, ww, wh, I, D, 0.16);
        dot(b, W, H, wx + 29, wy + 8, P); dot(b, W, H, wx + 31, wy + 8, P);
        dot(b, W, H, wx + 30, wy + 6, P); dot(b, W, H, wx + 30, wy + 10, P);
        dot(b, W, H, wx + 8, wy + 10, P); dot(b, W, H, wx + 18, wy + 24, P);
      } else {
        dith(b, W, H, wx, wy, ww, wh - 14, sky, P, hour >= 17 || hour < 8 ? 0.35 : 0.55);
        rect(b, W, H, wx, wy + wh - 12, ww, 12, D);
        rect(b, W, H, wx + 4, wy + wh - 15, 10, 3, D);
        rect(b, W, H, wx + 22, wy + wh - 17, 12, 5, D);
        dot(b, W, H, wx + 27, wy + wh - 15, P);
      }
      rect(b, W, H, wx + ww / 2 - 1, wy, 2, wh, P);
      rect(b, W, H, wx, wy + wh / 2 - 1, ww, 2, P);
      rect(b, W, H, wx - 4, wy + wh + 2, ww + 8, 3, D);
      rect(b, W, H, wx - 4, wy + wh + 2, ww + 8, 1, P);
      /* a small plant on the sill */
      if (L.ty > 100) {
        rect(b, W, H, wx + 28, wy + wh - 4, 7, 6, I);
        for (var lf = 0; lf < 6; lf++) {
          var lx = wx + 31 + Math.round(Math.sin(lf * 1.7 + t * 0.6) * 2), ly = wy + wh - 5 - lf;
          dot(b, W, H, lx, ly, D);
          if (lf % 2) dot(b, W, H, lx + 2, ly - 1, M);
        }
      }
    }
    /* calendar on the wall, right */
    if (L.hasWall) {
      var cx = W - 30, cy = L.calY;
      rect(b, W, H, cx, cy, 20, 24, I);
      rect(b, W, H, cx + 1, cy + 1, 18, 22, P);
      rect(b, W, H, cx + 1, cy + 1, 18, 6, on ? D : M);
      rect(b, W, H, cx + 8, cy - 2, 3, 3, I);
      text(b, W, H, String(new Date(s.t).getDate()), cx + 5, cy + 9, I, 1);
    }
    /* a thin cable from the lamp down the wall to a socket */
    if (L.ty > 48) {
      line(b, W, H, L.lamp.x + L.lamp.w + 1, L.lamp.y + 8, W - 7, L.lamp.y + 8, I);
      line(b, W, H, W - 7, L.lamp.y + 8, W - 7, L.deskY - 12, I);
      rect(b, W, H, W - 10, L.deskY - 12, 6, 7, M);
      rect(b, W, H, W - 9, L.deskY - 11, 2, 3, I);
    }
    /* the day's HUD line, clear of the lamp */
    var hudY = L.hudY;
    var left = s.days + (DF.LANG === "en" ? "D  " : "天 ") + s.fish.length + (DF.LANG === "en" ? "F" : "尾");
    text(b, W, H, left, L.tx, hudY, I, 1);
    var lampLabel = s.lamp === "auto" ? (DF.LANG === "en" ? "AUTO" : "自动") : (on ? DF.T.on : DF.T.off);
    var lw = textWidth(lampLabel, 1);
    text(b, W, H, lampLabel, L.tx + L.tw - lw, hudY, on ? I : D, 1);
    /* water gauge */
    var gx = L.tx + 48, gy = hudY + 4, gw = 24;
    rect(b, W, H, gx, gy, gw, 6, I);
    rect(b, W, H, gx + 1, gy + 1, gw - 2, 4, P);
    rect(b, W, H, gx + 1, gy + 1, Math.round((gw - 2) * DF.quality(s)), 4, s.water > 45 ? I : D);
  }

  function desk(b, W, H, L, t, dim) {
    /* surface, front and grain */
    rect(b, W, H, 0, L.deskY, W, 2, P);
    rect(b, W, H, 0, L.deskY + 2, W, 4, D);
    rect(b, W, H, 0, L.deskY + 6, W, H - L.deskY - 6, D);
    dith(b, W, H, 0, L.deskY + 6, W, 4, D, I, 0.35);
    for (var y = L.deskY + 15; y < H; y += 12) rect(b, W, H, (y * 23) % 46, y, 34 + (y % 3) * 13, 1, I);
    /* two books and a pencil on the right */
    rect(b, W, H, 148, L.deskY - 4, 11, 4, I);
    rect(b, W, H, 149, L.deskY - 3, 9, 2, P);
    rect(b, W, H, 149, L.deskY - 8, 10, 4, M);
    rect(b, W, H, 149, L.deskY - 8, 10, 1, I);
    rect(b, W, H, 150, L.deskY - 7, 7, 1, P);
    line(b, W, H, 147, L.deskY - 10, 158, L.deskY - 10, I);
    /* keys engraved in the desk front */
    for (var i = 0; i < L.keys.length; i++) {
      var k = L.keys[i], down = !L.arrange && DF.art.pressed === k.id;
      rect(b, W, H, k.x, k.y, k.w, k.h, down ? P : I);
      rect(b, W, H, k.x + 1, k.y + 1, k.w - 2, k.h - 2, down ? I : P);
      var tw = textWidth(k.label, 1);
      text(b, W, H, k.label, k.x + Math.round((k.w - tw) / 2), k.y + 7, down ? P : I, 1);
    }
  }

  function tank(b, W, H, L, s, t, on) {
    var tx = L.tx, ty = L.ty, tw = L.tw, th = L.th, wx = L.wx, wy = L.wy, ww = L.ww, wh = L.wh;
    var dim = !on, pale = s.water < 42;
    /* shadow on the desk */
    dith(b, W, H, tx - 3, L.deskY - 1, tw + 6, 5, P, I, 0.55);
    /* soft spill from the shade mouth down to the rim, leaning toward the water like the cover */
    var lx = L.lamp.x, ly = L.lamp.y;
    if (on) {
      var mouthX = lx + 14, mouthY = ly + 11;
      for (var cy = mouthY; cy < ty; cy++) {
        var cs = cy - mouthY;
        var ch = 4 + cs * 0.20, ccx = mouthX - cs * 0.14;
        dith(b, W, H, Math.round(ccx - ch), cy, Math.round(ch * 2), 1, P, M, 0.22 * (1 - cs / 60));
      }
    }
    /* water: flat mid body, one paper band at the surface, one dark band at depth, narrow Bayer transitions */
    var baseTone = dim ? D : M;
    rect(b, W, H, wx, wy, ww, wh, baseTone);
    rect(b, W, H, wx, wy, ww, 7, dim ? M : P);
    dith(b, W, H, wx, wy + 7, ww, 5, dim ? M : P, baseTone, 0.5);
    var deepY = wy + wh - 14;
    dith(b, W, H, wx, deepY, ww, 5, baseTone, dim ? I : D, 0.5);
    rect(b, W, H, wx, deepY + 5, ww, 9, dim ? I : D);
    if (s.water < 60) dith(b, W, H, wx, wy + 12, ww, wh - 26, baseTone, D, (60 - s.water) / 180);
    if (on) {
      /* one shaft of lamp light in the water: starts under the shade, slants down-left, widens and fades
         with depth, clipped inside the glass — same construction as the cover's caustic shaft */
      for (var sy = wy + 8; sy < deepY; sy++) {
        var st = sy - (wy + 8);
        var scx = lx + 9 - st * 0.15, shw = 6.5 + st * 0.26;
        var sx0 = Math.max(wx + 3, Math.round(scx - shw));
        var sx1 = Math.min(wx + ww - 4, Math.round(scx + shw));
        dith(b, W, H, sx0, sy, sx1 - sx0, 1, baseTone, P, 0.48 * (1 - st / 44));
      }
    }
    /* waterline ripple */
    for (var x = wx; x < wx + ww; x++) {
      var y = wy + Math.round(Math.sin(x * 0.16 + t * 1.6) * 0.7);
      dot(b, W, H, x, y, dim ? M : P);
      dot(b, W, H, x, y + 1, D);
    }
    /* algae on the glass and back pane */
    if (s.algae > 8) {
      var wipeX = -1;
      if (s.anim && s.anim.kind === "wipe") {
        var u = DF.clamp((t - s.anim.start) / s.anim.dur, 0, 1);
        wipeX = wx + u * ww;
      }
      var specks = Math.floor(s.algae * 0.9);
      for (var a = 0; a < specks; a++) {
        var side = a % 2;
        var ax = side ? wx + 2 + (a * 7) % 10 : wx + ww - 12 + (a * 11) % 10;
        var ay = wy + 3 + ((a * 29 + a * a * 11) % (wh - 5));
        if (s.algae > 60 && a % 5 === 0) ax = wx + 8 + ((a * 23) % (ww - 16));
        if (wipeX >= 0 && ax < wipeX + 6 && ax > wipeX - 22) continue;
        dot(b, W, H, ax, ay, a % 4 === 0 ? I : D);
      }
    }
    /* plants */
    L.plants = s.plants;
    if (L.arrange) for (var ag = wx + 3; ag < wx + ww - 2; ag += 4) dot(b, W, H, ag, wy + wh - 9, dim ? P : I);
    for (var pi = 0; pi < s.plants.length; pi++) plant(b, W, H, L, s.plants[pi], t, dim);
    /* gravel and stones */
    rect(b, W, H, wx, wy + wh - 2, ww, 7, D);
    for (var gx = wx; gx < wx + ww; gx++) {
      var hh = (gx * 37 + gx * gx * 13) % 11;
      dot(b, W, H, gx, wy + wh - 2 + (hh % 3), hh > 7 ? shade(M, dim, false) : I);
      if (hh > 5) dot(b, W, H, gx, wy + wh + 2, hh > 8 ? shade(P, dim, false) : M);
    }
    rect(b, W, H, wx + 76, wy + wh - 5, 9, 4, I);
    rect(b, W, H, wx + 77, wy + wh - 5, 4, 1, M);
    rect(b, W, H, wx + 30, wy + wh - 4, 6, 3, I);
    if (L.arrange) for (var mk = 0; mk < s.plants.length; mk++) {
      var mxp = Math.round(wx + s.plants[mk].x * ww);
      rect(b, W, H, mxp - 2, wy + wh + 3, 5, 2, P);
      dot(b, W, H, mxp, wy + wh + 3, I);
    }
    /* air tube and stone */
    rect(b, W, H, wx + 3, wy + 2, 2, wh - 6, I);
    rect(b, W, H, wx + 2, wy + wh - 5, 6, 4, I);
    rect(b, W, H, wx + 3, wy + wh - 5, 4, 1, M);
    /* bubbles */
    for (var bi = 0; bi < 5; bi++) {
      var bu = (t * 0.34 + bi * 0.21) % 1;
      var bx = wx + 5 + Math.round(Math.sin(bu * 9 + bi) * 1.6), by = Math.round(wy + wh - 6 - bu * (wh - 9));
      dot(b, W, H, bx, by, dim ? M : P);
      dot(b, W, H, bx - 1, by + 1, D);
    }
    /* sinking pellets and feeding ripples, kept inside the glass */
    for (var pe = 0; pe < s.pellets.length; pe++) {
      var p = s.pellets[pe];
      var ppx = Math.round(wx + 3 + p.x * (ww - 6)), ppy = Math.round(wy + 2 + p.y * (wh - 5));
      dot(b, W, H, ppx, ppy, I);
      dot(b, W, H, ppx + 1, ppy, D);
    }
    if (s.anim && s.anim.kind === "feed") {
      var fu = DF.clamp((t - s.anim.start) / s.anim.dur, 0, 1);
      var rx2 = Math.round(wx + 4 + s.anim.x * (ww - 8)), ry2 = wy + 3;
      var rad = Math.round(fu * 9);
      if (rx2 - rad >= wx + 2) dot(b, W, H, rx2 - rad, ry2, P);
      if (rx2 + rad <= wx + ww - 3) dot(b, W, H, rx2 + rad, ry2, P);
    }
    /* fish, back to front: deeper fish first */
    var order = s.fish.slice().sort(function (a, b) { return b.y - a.y; });
    for (var fi = 0; fi < order.length; fi++) fish(b, W, H, order[fi], L, t, dim, pale);
    /* a tap on the glass: two quick rings spreading from the knuckle, kept on the pane */
    if (s.anim && s.anim.kind === "knock") {
      var ku = DF.clamp((t - s.anim.start) / s.anim.dur, 0, 1);
      var kcx = wx + s.anim.x * ww, kcy = wy + s.anim.y * wh;
      for (var ring = 0; ring < 2; ring++) {
        var kr = 2 + ku * (8 + ring * 5);
        for (var ka = 0; ka < 24; ka++) {
          if (ring === 1 && ka % 2) continue;
          var ang = ka * Math.PI / 12;
          var kx = Math.round(kcx + Math.cos(ang) * kr);
          var ky = Math.round(kcy + Math.sin(ang) * kr * 0.8);
          if (kx < wx + 2 || kx > wx + ww - 3 || ky < wy + 2 || ky > wy + wh - 3) continue;
          dot(b, W, H, kx, ky, ring === 0 ? P : M);
        }
      }
    }
    /* glass frame, rim, reflections, water-change level */
    var levelDrop = 0;
    if (s.anim && s.anim.kind === "change") {
      var cu = DF.clamp((t - s.anim.start) / s.anim.dur, 0, 1);
      levelDrop = Math.round(Math.sin(cu * Math.PI) * 12);
      /* fresh water pouring in from the right */
      if (cu > 0.35) for (var dy = wy; dy < wy + wh - levelDrop; dy += 2) dot(b, W, H, wx + ww - 5 + Math.round(Math.sin(dy + t * 9)), dy, P);
    }
    if (levelDrop > 0) {
      rect(b, W, H, wx, wy, ww, levelDrop, dim ? M : P);
      rect(b, W, H, wx, wy + levelDrop, ww, 1, I);
    }
    rect(b, W, H, tx, ty, tw, 4, I);
    rect(b, W, H, tx + 2, ty, tw - 4, 1, M);
    rect(b, W, H, tx, ty + 4, 2, th - 4, I);
    rect(b, W, H, tx + tw - 2, ty + 4, 2, th - 4, I);
    rect(b, W, H, tx, ty + th - 2, tw, 3, I);
    rect(b, W, H, tx + 1, ty + th - 2, tw - 2, 1, D);
    /* 1px reflections on the glass */
    rect(b, W, H, tx + 3, ty + 8, 1, 26, dim ? M : P);
    rect(b, W, H, tx + 5, ty + 8, 1, 10, dim ? M : P);
    rect(b, W, H, tx + tw - 5, ty + 12, 1, 22, dim ? M : P);
    /* wipe scraper */
    if (s.anim && s.anim.kind === "wipe") {
      var wu = DF.clamp((t - s.anim.start) / s.anim.dur, 0, 1);
      var sx2 = Math.round(wx + wu * (ww - 4));
      rect(b, W, H, sx2, ty + 5, 2, th - 9, I);
      rect(b, W, H, sx2 + 2, ty + 5, 1, th - 9, P);
      for (var bw = 0; bw < 4; bw++) dot(b, W, H, sx2 - 2 - bw * 2, ty + 12 + ((bw * 17) % (th - 20)), P);
    }
    /* the clamp lamp on the rim */
    rect(b, W, H, lx + 14, ty - 4, 12, 4, I);
    line(b, W, H, lx + 20, ty - 4, lx + 20, ly + 8, I);
    line(b, W, H, lx + 20, ly + 8, lx + 10, ly + 2, I);
    for (var sr = 0; sr < 8; sr++) {
      var sw = 7 + sr * 2;
      rect(b, W, H, lx + 6 - Math.floor(sr / 2), ly + sr, sw, 1, sr < 2 ? I : D);
      rect(b, W, H, lx + 6 - Math.floor(sr / 2), ly + sr, 2, 1, I);
    }
    rect(b, W, H, lx + 3, ly + 8, 22, 2, on ? P : I);
    rect(b, W, H, lx + 3, ly + 10, 22, 1, I);
    dot(b, W, H, lx + 14, ly + 11, on ? P : M);
  }

  /* a paper sheet over the tank for counting fish, help or the away note.
     No cursor highlight: this is a touch-first app; keyboard keys still navigate silently. */
  function sheet(b, W, H, L, box, title, rows, button) {
    var x = box.x, y = box.y, w = box.w, h = box.h;
    dith(b, W, H, 0, 0, W, H, I, I, 0.5);
    rect(b, W, H, x, y, w, h, I);
    rect(b, W, H, x + 2, y + 2, w - 4, h - 4, P);
    rect(b, W, H, x + 2, y + 2, w - 4, 2, D);
    text(b, W, H, title, x + 7, y + 7, I, 1);
    rect(b, W, H, x + 5, y + 21, w - 10, 1, D);
    for (var i = 0; i < rows.length; i++) {
      var ry = y + 25 + i * rows[i].h;
      var fg = I, bg = P;
      if (rows[i].dots != null) {
        for (var d = 0; d < 2; d++) {
          var dx = x + 10 + d * 8, dy = ry + 8;
          rect(b, W, H, dx - 2, dy - 2, 5, 5, fg);
          rect(b, W, H, dx - 1, dy - 1, 3, 3, d < rows[i].dots ? fg : bg);
        }
        text(b, W, H, rows[i].label, x + 24, ry + 2, fg, 1);
      } else {
        text(b, W, H, rows[i].label, x + 8, ry + 2, fg, 1);
      }
    }
    /* one centred ink button closes the sheet, with a paper label and a soft dark shadow */
    if (button) {
      var bw = Math.max(46, textWidth(button.label, 1) + 22), bh = 15;
      var bx = Math.round(x + (w - bw) / 2), by = y + 25 + rows.length * 18 + 4;
      rect(b, W, H, bx + 1, by + 2, bw, bh, D);
      rect(b, W, H, bx - 1, by - 1, bw + 2, bh + 2, I);
      rect(b, W, H, bx, by, bw, bh, I);
      var tw2 = textWidth(button.label, 1);
      text(b, W, H, button.label, bx + Math.round((bw - tw2) / 2), by + 1, P, 1);
    }
  }

  return {
    pressed: null,
    layout: layout, buf: buf, rect: rect, dot: dot, dith: dith, line: line,
    text: text, textWidth: textWidth, sheet: sheet, fish: fish,
    miniFish: function (b, W, H, kind, x, y) {
      var fake = { wx: x - 22, wy: y - 10, ww: 100, wh: 60 };
      var f = { kind: kind, x: 0.22, y: 0.17, dir: 1, phase: 0, age: 4 * 864e5, fed: 0.9 };
      fish(b, W, H, f, fake, 0, false, false);
    },
    frame: function (s, W, H, t, arrange) {
      var L = layout(W, H, arrange);
      var on = DF.lampOn(s);
      var b = buf(W, H);
      wall(b, W, H, L, s, t, on);
      desk(b, W, H, L, t, !on);
      tank(b, W, H, L, s, t, on);
      return { px: b, L: L };
    }
  };
})();
