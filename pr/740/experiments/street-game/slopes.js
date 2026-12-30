/* Bridges one can feel: slower on the way up, and a short push on the way down. It goes round the game's own rules (CK.run)
   without touching them, for everyone who rides. A road that has a bridge carries `deck`: from where to where along it, in
   pixels from its corner a. A rider gets `lift`, how high up the bridge he is, for the picture. */
function withSlopes(CK) {
  "use strict";
  var run = CK.run, UP = 0.68, DOWN = 1.45;                     // of the speed he came with
  CK.run = function (opt) {
    var R = run(opt), M = R.G.map, step = R.step; if (!M.roads.some(function (r) { return r.deck; })) return R;
    var known = {}; M.roads.forEach(function (r) { if (r.deck) { known[r.a + ">" + r.b] = r.deck; } });
    function deck(m) {
      var d = known[m.from + ">" + m.to]; if (d) return d;
      d = known[m.to + ">" + m.from]; return d ? [m.len - d[1], m.len - d[0]] : null;
    }
    function slope(m, dt) {
      var d = m.walk || m.down > 0 ? null : deck(m);
      if (!d || m.d < d[0] || m.d > d[1]) { m.came = 0; m.lift = 0; return; }
      var mid = (d[0] + d[1]) / 2, half = mid - d[0]; if (!m.came) m.came = Math.max(24, m.v);
      m.lift = 3 * Math.cos((m.d - mid) / half * Math.PI / 2);
      if (m.braking) return;
      /* the rules pull him back to his own speed meanwhile (150 a second up, 90 down): these are stronger by a little */
      if (m.d < mid) m.v = Math.max(m.came * UP, m.v - 300 * dt); else m.v = Math.min(m.came * DOWN, m.v + 260 * dt);
    }
    R.step = function (dt) { step(dt); if (R.over) return; slope(R.me, dt); R.rivals.forEach(function (m) { slope(m, dt); }); };
    return R;
  };
}
if (typeof module === "object") module.exports = withSlopes;
