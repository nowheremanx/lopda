/* Odd Word: the models' record. MIT.
 * After a watch game (six AI, nobody human at the table), every seat's line adds to its model's record: as the odd one
 * (n, won) and as one of the table (n, won), how often its votes as one of the table hit the odd one, how often a rule
 * bot had to speak for it, and the tokens it used. One game is mostly luck (who drew the odd word, who sat next to
 * whom), so the page says how many games make a record worth comparing. Pure functions; the app saves the result.
 *   {v:1, models: {key: {level, name, model, games, spy:{n, won}, civ:{n, won}, votes:{n, hit}, turns, bot, tok}}}
 */
var OW_BENCH = (function () {
  var ENOUGH = 20, MAX_MODELS = 40;
  function empty() { return { v: 1, models: {} }; }
  function load(x) {
    if (!x || typeof x !== "object" || x.v !== 1 || !x.models || typeof x.models !== "object") return empty();
    return x;
  }
  /* the AI's level is part of what is compared (0.16.0); older records have none */
  function keyOf(seat, level) { return (seat.lineName || "?") + " / " + (seat.model || "?") + (level == null ? "" : " / " + level); }
  function blank(seat, level) {
    return { level: level == null ? null : level, name: seat.lineName || "?", model: seat.model || "?", games: 0, spy: { n: 0, won: 0 }, civ: { n: 0, won: 0 },
      votes: { n: 0, hit: 0 }, turns: 0, bot: 0, tok: 0 };
  }
  /* one finished game -> the record, changed in place; a game with a person at the table or no winner adds nothing */
  function record(stats, S) {
    if (!S || S.mode !== "watch" || S.phase !== "over" || !S.winner || S.counted) return false;
    var odd = Array.isArray(S.odd) ? S.odd : [S.spy];
    S.seats.forEach(function (seat, i) {
      var k = keyOf(seat, S.level), m = stats.models[k];
      if (!m) {
        if (Object.keys(stats.models).length >= MAX_MODELS) return;
        m = stats.models[k] = blank(seat, S.level);
      }
      m.games++;
      if (odd.indexOf(i) >= 0) { m.spy.n++; if (S.winner === "spy") m.spy.won++; }
      else { m.civ.n++; if (S.winner === "civ") m.civ.won++; }
      S.log.forEach(function (e) {
        if (e.s !== i) return;
        if (e.k === "desc" || e.k === "vote" || e.k === "last") { m.turns++; if (e.bot) m.bot++; }
        if (e.k === "vote" && odd.indexOf(i) < 0 && !e.bot) { m.votes.n++; if (odd.indexOf(e.v) >= 0) m.votes.hit++; }
      });
      m.tok += seat.tok || 0;
    });
    S.counted = true;
    return true;
  }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : null; }
  /* the rows to show, most games first */
  function rows(stats) {
    return Object.keys(stats.models).map(function (k) {
      var m = stats.models[k];
      return { key: k, level: m.level, name: m.name, model: m.model, games: m.games, spy: m.spy, civ: m.civ,
        hit: pct(m.votes.hit, m.votes.n), bot: pct(m.bot, m.turns), tok: m.games ? Math.round(m.tok / m.games) : 0,
        enough: m.games >= ENOUGH };
    }).sort(function (a, b) { return b.games - a.games || a.key.localeCompare(b.key); });
  }
  return { ENOUGH: ENOUGH, empty: empty, load: load, record: record, rows: rows, keyOf: keyOf };
})();
