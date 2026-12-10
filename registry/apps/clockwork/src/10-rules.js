/* 发条塔 / Clockwork: the pure simulation.
   No DOM, no PAD, no Date, no Math.random. Fixed 1/60 s steps.
   Events are for the presentation only and never feed back into the simulation. */
var TD = (function () {
  "use strict";

  var VERSION = "1.0.0";
  var STEP = 1 / 60;

  /* ------------------------------------------------------------------ */
  /* small helpers                                                      */
  /* ------------------------------------------------------------------ */

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function wavesFor(config, mapId) {
    var map = config.maps && config.maps[mapId];
    return map && map.waves != null ? map.waves : config.waves;
  }

  function cloneObj(o) {
    var out = {}, k;
    for (k in o) if (Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
    return out;
  }
  function cloneList(list, keys) {
    var out = [], i, j, row;
    for (i = 0; i < list.length; i++) {
      row = {};
      for (j = 0; j < keys.length; j++) row[keys[j]] = list[i][keys[j]];
      out.push(row);
    }
    return out;
  }

  /* xorshift32: small, integer, and part of the snapshot. */
  function rand(state) {
    var x = state.rng | 0;
    x ^= x << 13; x |= 0;
    x ^= x >>> 17;
    x ^= x << 5; x |= 0;
    state.rng = x;
    return (x >>> 0) / 4294967296;
  }

  /* ------------------------------------------------------------------ */
  /* map: the tile path and the fixed slots                              */
  /* ------------------------------------------------------------------ */

  var MAP_CACHE = [];

  function buildMapData(config, mapId) {
    var i, j, k, entry;
    for (i = 0; i < MAP_CACHE.length; i++) {
      entry = MAP_CACHE[i];
      if (entry.config === config && entry.mapId === mapId) return entry.data;
    }
    var map = config.maps[mapId];
    var tile = config.world.tile, playY = config.world.playY;
    function routeData(segs) {
      var cells = [], points = [], cum = [0], total = 0;
      for (var ri = 0; ri < segs.length; ri++) {
        var seg = segs[ri];
        var x0 = seg[0], y0 = seg[1], x1 = seg[2], y1 = seg[3];
        var sx = x1 === x0 ? 0 : (x1 > x0 ? 1 : -1);
        var sy = y1 === y0 ? 0 : (y1 > y0 ? 1 : -1);
        var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (var rj = 0; rj <= n; rj++) {
          var c = x0 + sx * rj, r = y0 + sy * rj;
          if (cells.length) {
            var last = cells[cells.length - 1];
            if (last.c === c && last.r === r) continue;
          }
          cells.push({ c: c, r: r });
        }
      }
      for (var rk = 0; rk < cells.length; rk++) {
        var px = cells[rk].c * tile + tile / 2;
        var py = playY + cells[rk].r * tile + tile / 2;
        points.push({ x: px, y: py });
        if (rk > 0) {
          total += Math.sqrt(dist2(points[rk - 1].x, points[rk - 1].y, px, py));
          cum.push(total);
        }
      }
      return { cells: cells, points: points, cum: cum, length: total };
    }
    var ground = routeData(map.path);
    var air = map.air && map.air.length ? routeData(map.air) : null;
    var slotPoints = [];
    for (k = 0; k < map.slots.length; k++) {
      slotPoints.push({
        x: map.slots[k][0] * tile + tile / 2,
        y: playY + map.slots[k][1] * tile + tile / 2
      });
    }
    var data = {
      cells: ground.cells, points: ground.points, cum: ground.cum, length: ground.length,
      air: air, slots: slotPoints
    };
    MAP_CACHE.push({ config: config, mapId: mapId, data: data });
    return data;
  }

  function mapData(state) { return buildMapData(state.config, state.mapId); }

  function routeDataFor(data, fly) { return fly && data.air ? data.air : data; }

  function pathPointFor(data, s) {
    var points = data.points, n = points.length;
    if (n === 0) return { x: 0, y: 0 };
    if (s <= 0) return { x: points[0].x, y: points[0].y };
    if (s >= data.length) return { x: points[n - 1].x, y: points[n - 1].y };
    var lo = 1, hi = n - 1;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (data.cum[mid] < s) lo = mid + 1; else hi = mid;
    }
    var a = data.cum[lo - 1], b = data.cum[lo];
    var t = b > a ? (s - a) / (b - a) : 0;
    return {
      x: points[lo - 1].x + (points[lo].x - points[lo - 1].x) * t,
      y: points[lo - 1].y + (points[lo].y - points[lo - 1].y) * t
    };
  }

  /* ------------------------------------------------------------------ */
  /* validation                                                         */
  /* ------------------------------------------------------------------ */

  function validate(config) {
    var errors = [];
    function bad(msg) { errors.push(msg); }
    if (!config || typeof config !== "object") {
      return { ok: false, errors: ["config: not an object"] };
    }
    var w = config.world;
    if (!w || !isNum(w.w) || !isNum(w.h) || !isNum(w.tile) || w.tile <= 0 ||
        !isNum(w.cols) || !isNum(w.rows) || !isNum(w.playY) || !isNum(w.playH)) {
      bad("world: needs positive w, h, tile, cols, rows, playY, playH");
    }
    var st = config.start;
    if (!st || !isNum(st.gold) || st.gold < 0 || !isNum(st.lives) || st.lives <= 0 ||
        !isNum(st.waveGap) || st.waveGap < 0) {
      bad("start: needs gold >= 0, lives > 0, waveGap >= 0");
    }
    if (!config.rewind || !isNum(config.rewind.secs) || config.rewind.secs <= 0 ||
        !isNum(config.rewind.speed) || config.rewind.speed <= 0 || config.rewind.speed > 1 ||
        !isNum(config.rewind.bossSpeed) || config.rewind.bossSpeed <= 0 || config.rewind.bossSpeed > 1) {
      bad("rewind: needs secs > 0 and speed factors between 0 and 1");
    }

    /* maps */
    if (!config.maps || typeof config.maps !== "object") {
      bad("maps: missing");
    } else {
      var mapIds = Object.keys(config.maps);
      if (!mapIds.length) bad("maps: at least one map is needed");
      for (var mi = 0; mi < mapIds.length; mi++) {
        var mapId = mapIds[mi], map = config.maps[mapId], pre = "maps." + mapId;
        if (!map || typeof map !== "object") { bad(pre + ": not an object"); continue; }
        if (!map.art) bad(pre + ".art: missing art key");
        if (!map.path || !map.path.length) { bad(pre + ".path: empty"); continue; }
        var cells = [], cellKeys = {}, duplicate = false, contiguous = true;
        for (var si = 0; si < map.path.length; si++) {
          var seg = map.path[si];
          if (!seg || seg.length !== 4 || !isNum(seg[0]) || !isNum(seg[1]) || !isNum(seg[2]) || !isNum(seg[3])) {
            bad(pre + ".path[" + si + "]: needs four numbers");
            contiguous = false;
            continue;
          }
          if (seg[0] !== seg[2] && seg[1] !== seg[3]) {
            bad(pre + ".path[" + si + "]: must be horizontal or vertical");
            contiguous = false;
          }
          var x0 = seg[0], y0 = seg[1], x1 = seg[2], y1 = seg[3];
          var sx = x1 === x0 ? 0 : (x1 > x0 ? 1 : -1);
          var sy = y1 === y0 ? 0 : (y1 > y0 ? 1 : -1);
          var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
          var firstOfSeg = true;
          for (var j = 0; j <= n; j++) {
            var c = x0 + sx * j, r = y0 + sy * j;
            if (firstOfSeg && cells.length) {
              var last = cells[cells.length - 1];
              if (Math.abs(last.c - c) + Math.abs(last.r - r) !== 1) contiguous = false;
            }
            firstOfSeg = false;
            var key = c + "," + r;
            if (cellKeys[key]) duplicate = true;
            cellKeys[key] = true;
            cells.push({ c: c, r: r });
          }
        }
        if (duplicate) bad(pre + ".path: crosses itself");
        if (!contiguous) bad(pre + ".path: segments must meet at adjacent tiles");
        for (var ci = 0; ci < cells.length; ci++) {
          if (w && (cells[ci].c < 0 || cells[ci].c >= w.cols || cells[ci].r < 0 || cells[ci].r >= w.rows)) {
            bad(pre + ".path: leaves the " + w.cols + "x" + w.rows + " board");
            break;
          }
        }
        if (map.air != null) {
          var airCells = [], airKeys = {}, airDuplicate = false, airContiguous = true;
          if (!Array.isArray(map.air) || !map.air.length) {
            bad(pre + ".air: empty");
          } else {
            for (var ai = 0; ai < map.air.length; ai++) {
              var aseg = map.air[ai];
              if (!aseg || aseg.length !== 4 || !isNum(aseg[0]) || !isNum(aseg[1]) ||
                  !isNum(aseg[2]) || !isNum(aseg[3])) {
                bad(pre + ".air[" + ai + "]: needs four numbers");
                airContiguous = false;
                continue;
              }
              if (aseg[0] !== aseg[2] && aseg[1] !== aseg[3]) {
                bad(pre + ".air[" + ai + "]: must be horizontal or vertical");
                airContiguous = false;
              }
              var ax0 = aseg[0], ay0 = aseg[1], ax1 = aseg[2], ay1 = aseg[3];
              var asx = ax1 === ax0 ? 0 : (ax1 > ax0 ? 1 : -1);
              var asy = ay1 === ay0 ? 0 : (ay1 > ay0 ? 1 : -1);
              var an = Math.max(Math.abs(ax1 - ax0), Math.abs(ay1 - ay0));
              for (var aj = 0; aj <= an; aj++) {
                var ac = ax0 + asx * aj, ar = ay0 + asy * aj;
                if (aj === 0 && airCells.length) {
                  var alast = airCells[airCells.length - 1];
                  if (Math.abs(alast.c - ac) + Math.abs(alast.r - ar) !== 1) airContiguous = false;
                }
                var akey = ac + "," + ar;
                if (airKeys[akey]) airDuplicate = true;
                airKeys[akey] = true;
                airCells.push({ c: ac, r: ar });
              }
            }
            if (Object.keys(airKeys).length < 2) bad(pre + ".air: needs at least two distinct cells");
            if (airDuplicate) bad(pre + ".air: crosses itself");
            if (!airContiguous) bad(pre + ".air: segments must meet at adjacent tiles");
            for (var aci = 0; aci < airCells.length; aci++) {
              if (w && (airCells[aci].c < 0 || airCells[aci].c >= w.cols ||
                  airCells[aci].r < 0 || airCells[aci].r >= w.rows)) {
                bad(pre + ".air: leaves the " + w.cols + "x" + w.rows + " board");
                break;
              }
            }
          }
        }
        if (!map.slots || !map.slots.length) { bad(pre + ".slots: empty"); continue; }
        var slotSeen = {};
        for (var li = 0; li < map.slots.length; li++) {
          var slot = map.slots[li], sPre = pre + ".slots[" + li + "]";
          if (!slot || slot.length !== 2 || !isNum(slot[0]) || !isNum(slot[1]) ||
              slot[0] !== Math.floor(slot[0]) || slot[1] !== Math.floor(slot[1])) {
            bad(sPre + ": needs two integer tile coordinates");
            continue;
          }
          if (w && (slot[0] < 0 || slot[0] >= w.cols || slot[1] < 0 || slot[1] >= w.rows)) {
            bad(sPre + ": outside the board");
          }
          var sk = slot[0] + "," + slot[1];
          if (slotSeen[sk]) bad(sPre + ": duplicate slot");
          slotSeen[sk] = true;
          if (cellKeys[sk]) bad(sPre + ": sits on the path");
          for (var lj = 0; lj < li; lj++) {
            var other = map.slots[lj];
            if (!other || other.length !== 2) continue;
            var cheb = Math.max(Math.abs(slot[0] - other[0]), Math.abs(slot[1] - other[1]));
            if (cheb < 2) bad(sPre + ": less than two tiles from slot " + lj);
          }
        }
      }
    }

    /* towers */
    var towerIds = [];
    if (!config.towers || typeof config.towers !== "object") {
      bad("towers: missing");
    } else {
      towerIds = Object.keys(config.towers);
      if (!towerIds.length) bad("towers: at least one tower is needed");
      for (var ti = 0; ti < towerIds.length; ti++) {
        var tid = towerIds[ti], tower = config.towers[tid], tp = "towers." + tid;
        if (!tower || typeof tower !== "object") { bad(tp + ": not an object"); continue; }
        if (!tower.art) bad(tp + ".art: missing art key");
        if (!tower.name || !tower.name.zh || !tower.name.en) bad(tp + ".name: needs zh and en");
        if (!isNum(tower.cost) || tower.cost <= 0) bad(tp + ".cost: must be positive");
        if (!tower.upgrade || tower.upgrade.length !== 2 || !isNum(tower.upgrade[0]) ||
            !isNum(tower.upgrade[1]) || tower.upgrade[0] <= 0 || tower.upgrade[1] <= 0) {
          bad(tp + ".upgrade: needs two positive prices");
        }
        if (!isNum(tower.unlockWave) || tower.unlockWave < 1) bad(tp + ".unlockWave: must be >= 1");
        if (!tower.kind || ["single", "splash", "pulse", "pierce"].indexOf(tower.kind) < 0) {
          bad(tp + ".kind: unknown kind " + tower.kind);
        }
        if (!tower.levels || tower.levels.length !== 3) {
          bad(tp + ".levels: exactly three levels are required");
        } else {
          for (var lv = 0; lv < 3; lv++) {
            var L = tower.levels[lv], lp = tp + ".levels[" + lv + "]";
            if (!L || typeof L !== "object") { bad(lp + ": not an object"); continue; }
            if (!isNum(L.damage) || L.damage < 0) bad(lp + ".damage: must be >= 0");
            if (!isNum(L.rate) || L.rate <= 0) bad(lp + ".rate: must be positive");
            if (!isNum(L.range) || L.range <= 0) bad(lp + ".range: must be positive");
            if (tower.kind === "splash" && (!isNum(L.splash) || L.splash <= 0)) bad(lp + ".splash: required");
            if (tower.kind === "pierce" && (!isNum(L.pierce) || L.pierce <= 0)) bad(lp + ".pierce: required");
            if (tower.kind === "pulse" && (!isNum(L.slow) || L.slow <= 0 || L.slow > 1)) bad(lp + ".slow: required");
            if (L.shots != null && (!isNum(L.shots) || L.shots < 1 || L.shots !== Math.floor(L.shots))) bad(lp + ".shots: must be a positive integer");
          }
        }
      }
    }

    /* enemies */
    var enemyIds = [];
    if (!config.enemies || typeof config.enemies !== "object") {
      bad("enemies: missing");
    } else {
      enemyIds = Object.keys(config.enemies);
      if (!enemyIds.length) bad("enemies: at least one enemy is needed");
      for (var ei = 0; ei < enemyIds.length; ei++) {
        var eid = enemyIds[ei], enemy = config.enemies[eid], ep = "enemies." + eid;
        if (!enemy || typeof enemy !== "object") { bad(ep + ": not an object"); continue; }
        if (!enemy.art) bad(ep + ".art: missing art key");
        if (!enemy.name || !enemy.name.zh || !enemy.name.en) bad(ep + ".name: needs zh and en");
        if (!isNum(enemy.hp) || enemy.hp <= 0) bad(ep + ".hp: must be positive");
        if (!isNum(enemy.speed) || enemy.speed <= 0) bad(ep + ".speed: must be positive");
        if (!isNum(enemy.bounty) || enemy.bounty < 0) bad(ep + ".bounty: must be >= 0");
        if (!isNum(enemy.armor) || enemy.armor < 0) bad(ep + ".armor: must be >= 0");
        if (!isNum(enemy.size) || enemy.size <= 0) bad(ep + ".size: must be positive");
        if (enemy.slowResist != null && (!isNum(enemy.slowResist) || enemy.slowResist < 0 || enemy.slowResist > 1)) bad(ep + ".slowResist: must be between 0 and 1");
        if (enemy.splashResist != null && (!isNum(enemy.splashResist) || enemy.splashResist < 0 || enemy.splashResist > 1)) bad(ep + ".splashResist: must be between 0 and 1");
        if (enemy.split) {
          if (!enemy.split.enemy || !config.enemies[enemy.split.enemy]) bad(ep + ".split.enemy: unknown enemy");
          if (!isNum(enemy.split.count) || enemy.split.count < 1) bad(ep + ".split.count: must be >= 1");
        }
        if (enemy.heal) {
          if (!isNum(enemy.heal.every) || enemy.heal.every <= 0) bad(ep + ".heal.every: must be positive");
          if (!isNum(enemy.heal.radius) || enemy.heal.radius <= 0) bad(ep + ".heal.radius: must be positive");
          if (!isNum(enemy.heal.amount) || enemy.heal.amount <= 0) bad(ep + ".heal.amount: must be positive");
        }
        if (enemy.ability) {
          if (!isNum(enemy.ability.every) || enemy.ability.every <= 0) bad(ep + ".ability.every: must be positive");
          if (!isNum(enemy.ability.radius) || enemy.ability.radius <= 0) bad(ep + ".ability.radius: must be positive");
          if (!isNum(enemy.ability.for) || enemy.ability.for <= 0) bad(ep + ".ability.for: must be positive");
        }
        if (enemy.march) {
          if (!isNum(enemy.march.radius) || enemy.march.radius <= 0) bad(ep + ".march.radius: must be positive");
          if (!isNum(enemy.march.factor) || enemy.march.factor < 1) bad(ep + ".march.factor: must be >= 1");
        }
        if (enemy.spawn) {
          if (!enemy.spawn.enemy || !config.enemies[enemy.spawn.enemy]) bad(ep + ".spawn.enemy: unknown enemy");
          if (!isNum(enemy.spawn.count) || enemy.spawn.count < 1) bad(ep + ".spawn.count: must be >= 1");
          if (!isNum(enemy.spawn.every) || enemy.spawn.every <= 0) bad(ep + ".spawn.every: must be positive");
        }
        if (enemy.enrage) {
          if (!isNum(enemy.enrage.below) || enemy.enrage.below <= 0 || enemy.enrage.below >= 1) bad(ep + ".enrage.below: must be between 0 and 1");
          if (!isNum(enemy.enrage.speed) || enemy.enrage.speed <= 0) bad(ep + ".enrage.speed: must be positive");
        }
      }
    }

    /* waves */
    function validateWaveList(waves, prefix) {
      if (!Array.isArray(waves) || !waves.length) {
        bad(prefix + ": at least one wave is needed");
        return;
      }
      for (var wi = 0; wi < waves.length; wi++) {
        var wave = waves[wi], wp = prefix + "[" + wi + "]";
        if (!wave || typeof wave !== "object") { bad(wp + ": not an object"); continue; }
        if (!isNum(wave.reward) || wave.reward < 0) bad(wp + ".reward: must be >= 0");
        if (!isNum(wave.gap) || wave.gap < 0) bad(wp + ".gap: must be >= 0");
        if (wave.hp != null && (!isNum(wave.hp) || wave.hp <= 0)) bad(wp + ".hp: must be positive");
        if (wave.speed != null && (!isNum(wave.speed) || wave.speed <= 0)) bad(wp + ".speed: must be positive");
        if (wave.bounty != null && (!isNum(wave.bounty) || wave.bounty < 0)) bad(wp + ".bounty: must be >= 0");
        if (!wave.groups || !wave.groups.length) { bad(wp + ".groups: empty"); continue; }
        for (var gi = 0; gi < wave.groups.length; gi++) {
          var group = wave.groups[gi], gp = wp + ".groups[" + gi + "]";
          if (!group || !group.enemy) { bad(gp + ".enemy: missing"); continue; }
          if (!config.enemies || !config.enemies[group.enemy]) bad(gp + ".enemy: unknown enemy " + group.enemy);
          if (!isNum(group.count) || group.count < 1 || group.count !== Math.floor(group.count)) bad(gp + ".count: must be a positive integer");
          if (!isNum(group.gap) || group.gap < 0) bad(gp + ".gap: must be >= 0");
          if (!isNum(group.delay) || group.delay < 0) bad(gp + ".delay: must be >= 0");
          if (group.count > 1 && group.gap <= 0) bad(gp + ".gap: a group of more than one needs a gap");
          if (group.armor != null && (!isNum(group.armor) || group.armor < 0)) bad(gp + ".armor: must be >= 0");
          if (group.splashResist != null && (!isNum(group.splashResist) || group.splashResist < 0 || group.splashResist > 1)) bad(gp + ".splashResist: must be between 0 and 1");
          if (group.slowResist != null && (!isNum(group.slowResist) || group.slowResist < 0 || group.slowResist > 1)) bad(gp + ".slowResist: must be between 0 and 1");
        }
      }
    }
    validateWaveList(wavesFor(config), "waves");
    if (config.maps && typeof config.maps === "object") {
      var waveMapIds = Object.keys(config.maps);
      for (var wmi = 0; wmi < waveMapIds.length; wmi++) {
        var waveMapId = waveMapIds[wmi], waveMap = config.maps[waveMapId];
        if (waveMap && waveMap.waves != null) {
          validateWaveList(wavesFor(config, waveMapId), "maps." + waveMapId + ".waves");
        }
      }
    }

    /* endless */
    if (!config.endless || !isNum(config.endless.hp) || !isNum(config.endless.speed) ||
        !isNum(config.endless.bounty) || !isNum(config.endless.bossEvery) ||
        config.endless.bossEvery < 1) {
      bad("endless: needs hp, speed, bounty and bossEvery >= 1");
    }

    return errors.length ? { ok: false, errors: errors } : { ok: true, errors: [] };
  }

  /* ------------------------------------------------------------------ */
  /* state                                                              */
  /* ------------------------------------------------------------------ */

  var TOWER_KEYS = ["slot", "id", "level", "cd", "disabledFor", "phase"];
  var ENEMY_KEYS = ["uid", "id", "s", "fly", "hp", "maxHp", "speed", "slow", "slowFor",
    "stunFor", "healCd", "abilityCd", "spawnCd", "hitFlash", "x", "y",
    "hpMul", "spdMul", "bountyMul", "enraged", "dead",
    "armor", "splashResist", "slowResist"];
  var SHOT_KEYS = ["id", "x", "y", "tx", "ty", "t", "dur", "kind", "tower", "slot",
    "target", "damage", "splash", "push", "pierce", "armorPierce", "resolve", "dead"];
  var PENDING_KEYS = ["enemyId", "at", "count", "gap", "hpMul", "spdMul", "bountyMul", "boss",
    "armor", "splashResist", "slowResist"];

  function newRun(config, mapId, opts) {
    opts = opts || {};
    var seed = opts.seed == null ? 1 : (opts.seed | 0);
    if (seed === 0) seed = 0x9e3779b9;
    return {
      config: config,
      mapId: mapId,
      time: 0,
      phase: "between",
      gold: config.start.gold,
      lives: config.start.lives,
      wave: 0,
      rewindReady: true,
      rewindFor: 0,
      nextIn: config.start.waveGap,
      towers: [],
      enemies: [],
      shots: [],
      pending: [],
      rng: seed,
      stats: { kills: 0, leaks: 0, goldEarned: 0, damage: 0, startedAt: 0, played: 0 },
      events: [],
      result: null,
      endless: !!opts.endless,
      nextUid: 1,
      nextShotId: 1
    };
  }

  /* ------------------------------------------------------------------ */
  /* wave plans                                                         */
  /* ------------------------------------------------------------------ */

  function wavePlan(state, index) {
    var cfg = state.config;
    var waves = wavesFor(cfg, state.mapId);
    var written = waves.length;
    var base, n = 0;
    if (index < written) {
      base = waves[index];
    } else {
      if (!state.endless) return null;
      base = waves[index % written];
      n = index + 1 - written;
    }
    var hpMul = isNum(base.hp) ? base.hp : 1;
    var spdMul = isNum(base.speed) ? base.speed : 1;
    var bountyMul = isNum(base.bounty) ? base.bounty : 1;
    if (n > 0) {
      hpMul *= 1 + cfg.endless.hp * n;
      spdMul *= 1 + cfg.endless.speed * n;
      bountyMul *= 1 + cfg.endless.bounty * n;
    }
    var groups = [], i, g, boss = !!base.boss;
    for (i = 0; i < base.groups.length; i++) {
      g = base.groups[i];
      if (cfg.enemies[g.enemy] && cfg.enemies[g.enemy].boss) boss = true;
      groups.push({
        enemy: g.enemy, count: g.count, gap: g.gap, delay: g.delay,
        armor: g.armor, splashResist: g.splashResist, slowResist: g.slowResist
      });
    }
    if (n > 0 && !boss && n % cfg.endless.bossEvery === 0) {
      var order = ["boss1", "boss2", "boss3"];
      var bossId = order[(Math.floor(n / cfg.endless.bossEvery) - 1) % order.length];
      if (cfg.enemies[bossId]) {
        groups.push({ enemy: bossId, count: 1, gap: 0, delay: 1 });
        boss = true;
      }
    }
    if (n > 0 && cfg.endless.sparrowEvery && n % cfg.endless.sparrowEvery === 0 &&
        cfg.enemies.sparrow && !groups.some(function (group) { return group.enemy === "sparrow"; })) {
      groups.push({ enemy: "sparrow", count: 5, gap: 1.2, delay: 4 });
    }
    return {
      groups: groups, reward: base.reward, gap: base.gap,
      boss: boss, hpMul: hpMul, spdMul: spdMul, bountyMul: bountyMul
    };
  }

  function waveGroups(state, index) {
    var plan = wavePlan(state, index);
    if (!plan) return [];
    var groups = [];
    for (var i = 0; i < plan.groups.length; i++) groups.push(cloneObj(plan.groups[i]));
    return groups;
  }

  /* ------------------------------------------------------------------ */
  /* events                                                             */
  /* ------------------------------------------------------------------ */

  function addEvent(state, ev) { state.events.push(ev); }

  function statLine(state) {
    return {
      kills: state.stats.kills, leaks: state.stats.leaks,
      goldEarned: state.stats.goldEarned, damage: state.stats.damage,
      played: state.stats.played
    };
  }

  function finish(state, won) {
    state.phase = won ? "won" : "lost";
    state.result = {
      won: won, wave: state.wave + 1, lives: state.lives, gold: state.gold,
      time: state.time, kills: state.stats.kills, leaks: state.stats.leaks
    };
    addEvent(state, { type: won ? "win" : "lose", stats: statLine(state) });
  }

  /* ------------------------------------------------------------------ */
  /* spawning                                                           */
  /* ------------------------------------------------------------------ */

  function spawnEnemy(state, enemyId, s, hpMul, spdMul, bountyMul, overrides) {
    var cfg = state.config, def = cfg.enemies[enemyId];
    var data = mapData(state), route = routeDataFor(data, !!def.fly);
    var at = pathPointFor(route, clamp(s, 0, route.length));
    overrides = overrides || {};
    var armor = overrides.armor != null ? overrides.armor : (def.armor || 0);
    var splashResist = overrides.splashResist != null ? overrides.splashResist : (def.splashResist || 0);
    var slowResist = overrides.slowResist != null ? overrides.slowResist : (def.slowResist || 0);
    var e = {
      uid: state.nextUid++,
      id: enemyId,
      s: clamp(s, 0, route.length),
      fly: !!def.fly,
      hp: def.hp * hpMul,
      maxHp: def.hp * hpMul,
      speed: def.speed * spdMul,
      slow: 1, slowFor: 0, stunFor: 0,
      healCd: def.heal ? def.heal.every : 0,
      abilityCd: def.ability ? def.ability.every : 0,
      spawnCd: def.spawn ? def.spawn.every : 0,
      hitFlash: 0,
      x: at.x, y: at.y,
      hpMul: hpMul, spdMul: spdMul,
      bountyMul: bountyMul,
      enraged: false,
      dead: false,
      armor: armor, splashResist: splashResist, slowResist: slowResist
    };
    state.enemies.push(e);
    addEvent(state, { type: "spawn", enemy: enemyId, x: at.x, y: at.y, uid: e.uid, boss: !!def.boss, hp: e.maxHp });
    return e;
  }

  /* ------------------------------------------------------------------ */
  /* damage, death, split                                               */
  /* ------------------------------------------------------------------ */

  function addBounty(state, amount) {
    amount = Math.max(0, Math.round(amount));
    if (!amount) return 0;
    state.gold += amount;
    state.stats.goldEarned += amount;
    return amount;
  }

  function killEnemy(state, e) {
    if (e.dead) return;
    var def = state.config.enemies[e.id];
    e.dead = true;
    var bounty = addBounty(state, (def.bounty || 0) * e.bountyMul);
    state.stats.kills++;
    addEvent(state, {
      type: "kill", enemy: e.id, uid: e.uid, x: e.x, y: e.y,
      bounty: bounty, boss: !!def.boss
    });
    if (def.split && def.split.count > 0) {
      for (var i = 0; i < def.split.count; i++) {
        spawnEnemy(state, def.split.enemy, e.s - 4 * (i + 1), e.hpMul, e.spdMul, 0);
      }
    }
  }

  function damageEnemy(state, e, damage, armorPierce, kind) {
    if (e.dead) return false;
    var def = state.config.enemies[e.id];
    var armor = Math.max(0, (e.armor || 0) - (armorPierce || 0));
    var dealt = Math.max(0, damage - armor);
    /* Bosses may shrug off part of a splash hit; a kind-specific shield is the
       hard counter to a steam-only camp without touching single-target towers. */
    if (kind === "splash" && e.splashResist) dealt *= 1 - e.splashResist;
    dealt = Math.max(1, dealt);
    e.hp -= dealt;
    e.hitFlash = 0.12;
    state.stats.damage += dealt;
    /* blocked: armour or a shield took more than half the blow, so the UI can say why the bar barely moves */
    addEvent(state, { type: "hit", enemy: e.id, uid: e.uid, x: e.x, y: e.y, damage: dealt, kind: kind || "hit",
      blocked: dealt * 2 < damage });
    if (e.hp <= 0) {
      killEnemy(state, e);
      return true;
    }
    if (def.enrage && !e.enraged && e.hp / e.maxHp < def.enrage.below) {
      e.enraged = true;
      e.speed *= def.enrage.speed;
      addEvent(state, { type: "enrage", enemy: e.id, uid: e.uid, x: e.x, y: e.y });
    }
    return false;
  }

  function healEnemies(state, source) {
    var def = state.config.enemies[source.id], heal = def.heal;
    var r2 = heal.radius * heal.radius, healed = false, i, e;
    for (i = 0; i < state.enemies.length; i++) {
      e = state.enemies[i];
      if (e.dead || e.hp >= e.maxHp) continue;
      if (dist2(source.x, source.y, e.x, e.y) > r2) continue;
      e.hp = Math.min(e.maxHp, e.hp + heal.amount);
      healed = true;
    }
    if (healed) addEvent(state, { type: "heal", enemy: source.id, uid: source.uid, x: source.x, y: source.y, amount: heal.amount });
  }

  function marchMultiplier(state, e) {
    var factor = 1;
    for (var i = 0; i < state.enemies.length; i++) {
      var ally = state.enemies[i];
      if (ally === e || ally.dead) continue;
      var march = state.config.enemies[ally.id].march;
      if (!march || dist2(e.x, e.y, ally.x, ally.y) > march.radius * march.radius) continue;
      factor = Math.max(factor, march.factor);
    }
    return factor;
  }

  /* ------------------------------------------------------------------ */
  /* towers                                                             */
  /* ------------------------------------------------------------------ */

  function towerCenter(state, tower) {
    var data = mapData(state);
    return data.slots[tower.slot];
  }

  function towerLevel(state, tower) {
    var def = state.config.towers[tower.id];
    return def.levels[tower.level - 1];
  }

  /* Towers prioritize a Boss in range, then the enemy with least route left. Bosses are slow
     and lag behind their escort, so without the exception they could walk past untouched. */
  function pickTarget(state, x, y, range) {
    var best = null, bestRemaining = Infinity, bestBoss = false, r2 = range * range, i, e;
    var data = mapData(state);
    for (i = 0; i < state.enemies.length; i++) {
      e = state.enemies[i];
      if (e.dead || e.hp <= 0) continue;
      if (dist2(x, y, e.x, e.y) > r2) continue;
      var boss = !!state.config.enemies[e.id].boss;
      /* Remaining distance compares when mixed-route enemies will reach the clock; raw
         progress would treat a short-route flier as equally urgent too early. */
      var route = routeDataFor(data, !!e.fly);
      var remaining = route.length - e.s;
      if (boss && !bestBoss) { best = e; bestRemaining = remaining; bestBoss = true; }
      else if (boss === bestBoss && remaining < bestRemaining) { best = e; bestRemaining = remaining; }
    }
    return best;
  }

  function findEnemy(state, uid) {
    for (var i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i].uid === uid && !state.enemies[i].dead) return state.enemies[i];
    }
    return null;
  }

  function fireTower(state, tower) {
    var def = state.config.towers[tower.id], L = towerLevel(state, tower);
    var c = towerCenter(state, tower);
    var target = pickTarget(state, c.x, c.y, L.range);
    if (!target) return false;

    if (def.kind === "pulse") {
      addEvent(state, { type: "pulse", slot: tower.slot, x: c.x, y: c.y, range: L.range });
      var r2 = L.range * L.range, i, e;
      for (i = 0; i < state.enemies.length; i++) {
        e = state.enemies[i];
        if (e.dead || e.hp <= 0) continue;
        if (dist2(c.x, c.y, e.x, e.y) > r2) continue;
        damageEnemy(state, e, L.damage, 0, "pulse");
        if (e.dead) continue;
        if (L.slow != null) {
          var factor = L.slow + (1 - L.slow) * (e.slowResist || 0);
          if (e.fly) factor = 1 - (1 - factor) / 2;
          if (e.slowFor <= 0 || factor < e.slow) e.slow = factor;
          e.slowFor = Math.max(e.slowFor, L.slowFor || 1.5);
        }
        if (L.stun != null) e.stunFor = Math.max(e.stunFor, L.stun * (e.fly ? 0.5 : 1));
      }
      return true;
    }

    if (def.kind === "pierce") {
      var dx = target.x - c.x, dy = target.y - c.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len, uy = dy / len;
      var hits = [];
      for (var pi = 0; pi < state.enemies.length; pi++) {
        var pe = state.enemies[pi];
        if (pe.dead || pe.hp <= 0) continue;
        var ox = pe.x - c.x, oy = pe.y - c.y;
        var proj = ox * ux + oy * uy;
        if (proj < 0 || proj > len + pe.size) continue;
        var perp = Math.abs(-ox * uy + oy * ux);
        var peDef = state.config.enemies[pe.id];
        if (perp > peDef.size) continue;
        hits.push({ e: pe, at: proj });
      }
      hits.sort(function (a, b) { return a.at - b.at; });
      var max = Math.min(L.pierce, hits.length);
      for (var hi = 0; hi < max; hi++) damageEnemy(state, hits[hi].e, L.damage, L.armorPierce || 0, "pierce");
      addEvent(state, {
        type: "shot", slot: tower.slot, tower: tower.id, x: c.x, y: c.y,
        tx: target.x, ty: target.y, kind: "pierce"
      });
      state.shots.push({
        id: state.nextShotId++, x: c.x, y: c.y, tx: target.x, ty: target.y,
        t: 0, dur: 0.12, kind: "pierce", tower: tower.id, slot: tower.slot,
        target: -1, damage: 0, splash: 0, push: 0, pierce: 0, armorPierce: 0,
        resolve: false, dead: false
      });
      return true;
    }

    /* single and splash: a projectile that follows its target until it dies */
    var shots = L.shots || 1;
    for (var si = 0; si < shots; si++) {
      var dirx = target.x - c.x, diry = target.y - c.y;
      var dur = Math.max(0.03, Math.sqrt(dirx * dirx + diry * diry) / (def.kind === "splash" ? 170 : 260));
      addEvent(state, {
        type: "shot", slot: tower.slot, tower: tower.id, x: c.x, y: c.y,
        tx: target.x, ty: target.y, kind: def.kind
      });
      state.shots.push({
        id: state.nextShotId++, x: c.x, y: c.y, tx: target.x, ty: target.y,
        t: 0, dur: dur, kind: def.kind, tower: tower.id, slot: tower.slot,
        target: target.uid, damage: L.damage, splash: L.splash || 0,
        push: L.push || 0, pierce: 0, armorPierce: 0, resolve: true, dead: false
      });
    }
    return true;
  }

  function resolveShot(state, shot) {
    var i, e;
    if (shot.splash > 0) {
      var r2 = shot.splash * shot.splash;
      for (i = 0; i < state.enemies.length; i++) {
        e = state.enemies[i];
        if (e.dead || e.hp <= 0) continue;
        if (dist2(shot.tx, shot.ty, e.x, e.y) > r2) continue;
        damageEnemy(state, e, shot.damage, 0, "splash");
        if (!e.dead && shot.push > 0) {
          e.s = Math.max(0, e.s - shot.push);
          var p = pathPointFor(routeDataFor(mapData(state), !!e.fly), e.s);
          e.x = p.x; e.y = p.y;
        }
      }
    } else {
      e = findEnemy(state, shot.target);
      if (e) damageEnemy(state, e, shot.damage, 0, shot.kind);
    }
  }

  function updateTowers(state, dt) {
    var i;
    for (i = 0; i < state.towers.length; i++) {
      var t = state.towers[i];
      t.phase += dt;
      if (t.disabledFor > 0) {
        t.disabledFor -= dt;
        if (t.disabledFor < 0) t.disabledFor = 0;
      }
      if (t.cd > 0) t.cd -= dt;
      if (t.disabledFor > 0 || t.cd > 0) continue;
      var L = towerLevel(state, t);
      if (fireTower(state, t)) t.cd = 1 / L.rate;
    }
  }

  /* ------------------------------------------------------------------ */
  /* enemies                                                            */
  /* ------------------------------------------------------------------ */

  function updateEnemies(state, dt) {
    var cfg = state.config, data = mapData(state);
    var i, e;
    for (i = 0; i < state.enemies.length; i++) {
      e = state.enemies[i];
      if (e.dead) continue;
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        if (e.hitFlash < 0) e.hitFlash = 0;
      }
      if (e.slowFor > 0) {
        e.slowFor -= dt;
        if (e.slowFor <= 0) { e.slowFor = 0; e.slow = 1; }
      }
      if (e.stunFor > 0) {
        e.stunFor -= dt;
        if (e.stunFor < 0) e.stunFor = 0;
      }
      var def = cfg.enemies[e.id];

      if (def.heal) {
        e.healCd -= dt;
        if (e.healCd <= 0) {
          e.healCd += def.heal.every;
          healEnemies(state, e);
        }
      }

      if (def.ability) {
        e.abilityCd -= dt;
        if (e.abilityCd <= 0) {
          e.abilityCd += def.ability.every;
          var ab = def.ability, r2 = ab.radius * ab.radius;
          addEvent(state, {
            type: "bossAbility", enemy: e.id, kind: ab.kind,
            x: e.x, y: e.y, radius: ab.radius, for: ab.for
          });
          for (var ti = 0; ti < state.towers.length; ti++) {
            var tw = state.towers[ti], tp = towerCenter(state, tw);
            if (dist2(e.x, e.y, tp.x, tp.y) > r2) continue;
            tw.disabledFor = Math.max(tw.disabledFor, ab.for);
            addEvent(state, { type: "stun", slot: tw.slot, until: state.time + ab.for });
          }
        }
      }

      if (def.spawn) {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0) {
          e.spawnCd += def.spawn.every;
          for (var si = 0; si < def.spawn.count; si++) {
            spawnEnemy(state, def.spawn.enemy,
              Math.max(0, e.s - (4 + rand(state) * 10)), e.hpMul, e.spdMul, e.bountyMul);
          }
        }
      }

      if (e.stunFor <= 0) {
        var factor = (e.slowFor > 0 ? e.slow : 1) * marchMultiplier(state, e);
        if (state.rewindFor > 0) {
          factor *= def.boss ? cfg.rewind.bossSpeed : cfg.rewind.speed;
        }
        e.s = e.s + e.speed * factor * dt;
      }
      var route = routeDataFor(data, !!e.fly), L = route.length;
      if (e.s >= L) {
        e.s = L;
        var p = pathPointFor(route, L);
        e.x = p.x; e.y = p.y;
        e.dead = true;
        var cost = def.boss ? 3 : 1;
        state.lives = Math.max(0, state.lives - cost);
        state.stats.leaks++;
        addEvent(state, {
          type: "leak", enemy: e.id, uid: e.uid, x: e.x, y: e.y,
          lives: state.lives, boss: !!def.boss
        });
        if (state.lives <= 0) { finish(state, false); return; }
      } else {
        var at = pathPointFor(route, e.s);
        e.x = at.x; e.y = at.y;
      }
    }
  }

  function updateShots(state, dt) {
    var i, s;
    for (i = 0; i < state.shots.length; i++) {
      s = state.shots[i];
      if (s.dead) continue;
      s.t += dt;
      if (s.resolve && s.target >= 0) {
        var e = findEnemy(state, s.target);
        if (e) { s.tx = e.x; s.ty = e.y; }
      }
      if (s.t >= s.dur) {
        if (s.resolve) resolveShot(state, s);
        s.dead = true;
      }
    }
  }

  function cleanup(state) {
    var enemies = [], shots = [], i;
    for (i = 0; i < state.enemies.length; i++) if (!state.enemies[i].dead) enemies.push(state.enemies[i]);
    state.enemies = enemies;
    for (i = 0; i < state.shots.length; i++) if (!state.shots[i].dead) shots.push(state.shots[i]);
    state.shots = shots;
  }

  /* ------------------------------------------------------------------ */
  /* waves                                                              */
  /* ------------------------------------------------------------------ */

  function startWave(state) {
    var cfg = state.config;
    if (!state.endless && state.wave >= wavesFor(cfg, state.mapId).length) {
      finish(state, true);
      return;
    }
    var plan = wavePlan(state, state.wave);
    if (!plan) { finish(state, true); return; }
    state.phase = "wave";
    state.rewindReady = true;
    state.rewindFor = 0;
    state.pending = [];
    for (var i = 0; i < plan.groups.length; i++) {
      var g = plan.groups[i];
      var gdef = cfg.enemies[g.enemy] || {};
      state.pending.push({
        enemyId: g.enemy,
        at: state.time + g.delay,
        count: g.count,
        gap: g.gap,
        hpMul: plan.hpMul,
        spdMul: plan.spdMul,
        bountyMul: plan.bountyMul,
        boss: plan.boss,
        armor: g.armor != null ? g.armor : (gdef.armor || 0),
        splashResist: g.splashResist != null ? g.splashResist : (gdef.splashResist || 0),
        slowResist: g.slowResist != null ? g.slowResist : (gdef.slowResist || 0)
      });
    }
    addEvent(state, { type: "waveStart", wave: state.wave + 1, index: state.wave, boss: plan.boss });
  }

  function spawnPending(state) {
    var i;
    for (i = state.pending.length - 1; i >= 0; i--) {
      var p = state.pending[i];
      while (p.count > 0 && state.time >= p.at) {
        spawnEnemy(state, p.enemyId, 0, p.hpMul, p.spdMul, p.bountyMul,
          { armor: p.armor, splashResist: p.splashResist, slowResist: p.slowResist });
        p.count--;
        if (p.count <= 0) { state.pending.splice(i, 1); break; }
        p.at += p.gap > 0 ? p.gap : 0.05;
      }
    }
  }

  function completeWave(state) {
    var cfg = state.config;
    var waves = wavesFor(cfg, state.mapId);
    var clearIndex = state.wave;
    state.rewindFor = 0;
    var def = wavePlan(state, clearIndex);
    var reward = Math.max(0, Math.round(def ? def.reward : 0));
    state.gold += reward;
    state.stats.goldEarned += reward;
    addEvent(state, { type: "waveClear", wave: clearIndex + 1, index: clearIndex, reward: reward });
    if (!state.endless && clearIndex >= waves.length - 1) {
      finish(state, true);
      return;
    }
    state.wave = clearIndex + 1;
    var next = wavePlan(state, state.wave);
    state.phase = "between";
    state.nextIn = next ? next.gap : cfg.start.waveGap;
  }

  /* ------------------------------------------------------------------ */
  /* public API                                                         */
  /* ------------------------------------------------------------------ */

  function step(state) {
    var mark = state.events.length;
    if (state.phase === "won" || state.phase === "lost") return [];
    var dt = STEP;
    state.time += dt;
    state.stats.played++;

    if (state.phase === "between") {
      state.nextIn -= dt;
      if (state.nextIn <= 0) {
        state.nextIn = 0;
        startWave(state);
      }
    }

    if (state.phase === "wave") {
      spawnPending(state);
      updateEnemies(state, dt);
      if (state.rewindFor > 0) {
        state.rewindFor = Math.max(0, state.rewindFor - dt);
        if (state.rewindFor < dt) state.rewindFor = 0;
      }
      if (state.phase !== "lost") {
        updateTowers(state, dt);
        updateShots(state, dt);
        cleanup(state);
        if (state.phase === "wave" && state.pending.length === 0 && state.enemies.length === 0) {
          completeWave(state);
        }
      }
    }
    return state.events.slice(mark);
  }

  function callWave(state) {
    if (state.phase !== "between") return 0;
    var bonus = Math.min(10, Math.floor(state.nextIn / 2));
    bonus = Math.max(0, bonus);
    if (bonus > 0) {
      state.gold += bonus;
      state.stats.goldEarned += bonus;
    }
    addEvent(state, { type: "call", bonus: bonus });
    state.nextIn = 0;
    startWave(state);
    return bonus;
  }

  function rewind(state) {
    if (state.phase !== "wave") return { ok: false, reason: "not-wave" };
    if (!state.rewindReady) return { ok: false, reason: "used" };
    state.rewindReady = false;
    state.rewindFor = state.config.rewind.secs;
    addEvent(state, { type: "rewind" });
    return { ok: true };
  }

  function invested(def, level) {
    var total = def.cost, i;
    for (i = 0; i < level - 1; i++) total += def.upgrade[i];
    return total;
  }

  function build(state, slotIndex, towerId) {
    if (state.phase === "won" || state.phase === "lost") return { ok: false, reason: "phase" };
    var cfg = state.config, map = cfg.maps[state.mapId];
    if (!isNum(slotIndex) || slotIndex !== Math.floor(slotIndex) || !map.slots[slotIndex]) {
      return { ok: false, reason: "bad-slot" };
    }
    var def = cfg.towers[towerId];
    if (!def) return { ok: false, reason: "bad-tower" };
    for (var i = 0; i < state.towers.length; i++) {
      if (state.towers[i].slot === slotIndex) return { ok: false, reason: "occupied" };
    }
    if (state.wave + 1 < def.unlockWave) return { ok: false, reason: "locked" };
    if (state.gold < def.cost) return { ok: false, reason: "gold" };
    state.gold -= def.cost;
    var t = { slot: slotIndex, id: towerId, level: 1, cd: 0, disabledFor: 0, phase: 0 };
    state.towers.push(t);
    addEvent(state, { type: "build", slot: slotIndex, tower: towerId });
    return { ok: true };
  }

  function upgrade(state, slotIndex) {
    if (state.phase === "won" || state.phase === "lost") return { ok: false, reason: "phase" };
    var t = null, i;
    for (i = 0; i < state.towers.length; i++) if (state.towers[i].slot === slotIndex) t = state.towers[i];
    if (!t) return { ok: false, reason: "none" };
    var def = state.config.towers[t.id];
    if (t.level >= 3) return { ok: false, reason: "max" };
    var price = def.upgrade[t.level - 1];
    if (state.gold < price) return { ok: false, reason: "gold" };
    state.gold -= price;
    t.level++;
    addEvent(state, { type: "upgrade", slot: t.slot, level: t.level });
    return { ok: true };
  }

  function sell(state, slotIndex) {
    if (state.phase === "won" || state.phase === "lost") return { ok: false, reason: "phase" };
    var t = null, index = -1, i;
    for (i = 0; i < state.towers.length; i++) {
      if (state.towers[i].slot === slotIndex) { t = state.towers[i]; index = i; }
    }
    if (!t) return { ok: false, reason: "none" };
    var refund = Math.floor(invested(state.config.towers[t.id], t.level) * 0.7);
    state.gold += refund;
    state.stats.goldEarned += refund;
    state.towers.splice(index, 1);
    addEvent(state, { type: "sell", slot: slotIndex, refund: refund });
    return { ok: true, refund: refund };
  }

  function waveInfo(state) {
    var cfg = state.config;
    var waves = wavesFor(cfg, state.mapId);
    var index = state.wave;
    var plan = wavePlan(state, index);
    var pending = 0, i;
    for (i = 0; i < state.pending.length; i++) pending += state.pending[i].count;
    return {
      phase: state.phase,
      wave: index,
      no: index + 1,
      total: state.endless ? null : waves.length,
      nextIn: state.nextIn,
      boss: !!(plan && plan.boss),
      endless: !!state.endless,
      lives: state.lives,
      gold: state.gold,
      time: state.time,
      enemies: state.enemies.length,
      pending: pending
    };
  }

  function slotInfo(state) {
    var cfg = state.config, map = cfg.maps[state.mapId];
    var data = mapData(state), out = [], i, bySlot = {};
    for (i = 0; i < state.towers.length; i++) bySlot[state.towers[i].slot] = state.towers[i];
    for (i = 0; i < map.slots.length; i++) {
      var t = bySlot[i] || null, tw = null;
      if (t) {
        var def = cfg.towers[t.id], L = def.levels[t.level - 1];
        tw = {
          id: t.id, level: t.level, kind: def.kind, range: L.range, damage: L.damage,
          rate: L.rate, cost: invested(def, t.level),
          upgradeCost: t.level < 3 ? def.upgrade[t.level - 1] : 0,
          sellValue: Math.floor(invested(def, t.level) * 0.7),
          disabledFor: t.disabledFor
        };
      }
      var options = [];
      var ids = Object.keys(cfg.towers);
      for (var oi = 0; oi < ids.length; oi++) {
        var od = cfg.towers[ids[oi]];
        options.push({
          id: ids[oi], cost: od.cost,
          unlocked: state.wave + 1 >= od.unlockWave,
          unlockWave: od.unlockWave
        });
      }
      out.push({
        slot: i, x: data.slots[i].x, y: data.slots[i].y,
        tower: tw, options: options,
        locked: state.phase === "won" || state.phase === "lost"
      });
    }
    return out;
  }

  function pathPoint(state, s, fly) {
    var data = routeDataFor(mapData(state), !!fly);
    return pathPointFor(data, clamp(isNum(s) ? s : 0, 0, data.length));
  }

  function routeLength(state, fly) {
    return routeDataFor(mapData(state), !!fly).length;
  }

  function snapshot(state) {
    return {
      mapId: state.mapId,
      wave: state.wave,
      phase: state.phase,
      rewindReady: state.rewindReady,
      rewindFor: state.rewindFor,
      gold: state.gold,
      lives: state.lives,
      nextIn: state.nextIn,
      towers: cloneList(state.towers, TOWER_KEYS),
      enemies: cloneList(state.enemies, ENEMY_KEYS),
      shots: cloneList(state.shots, SHOT_KEYS),
      pending: cloneList(state.pending, PENDING_KEYS),
      rng: state.rng,
      stats: cloneObj(state.stats),
      endless: !!state.endless,
      time: state.time,
      nextUid: state.nextUid,
      nextShotId: state.nextShotId,
      result: state.result ? cloneObj(state.result) : null
    };
  }

  function restore(config, snap, opts) {
    if (!snap || typeof snap !== "object") throw new Error("TD.restore: snapshot missing");
    if (!snap.mapId || !config.maps[snap.mapId]) throw new Error("TD.restore: unknown map " + snap.mapId);
    opts = opts || {};
    var state = newRun(config, snap.mapId, {
      endless: opts.endless != null ? opts.endless : !!snap.endless,
      seed: isNum(snap.rng) ? snap.rng : 1
    });
    var phases = { between: 1, wave: 1, won: 1, lost: 1 };
    if (!phases[snap.phase]) throw new Error("TD.restore: bad phase " + snap.phase);
    if (!isNum(snap.wave) || snap.wave < 0) throw new Error("TD.restore: bad wave");
    if (!isNum(snap.gold) || snap.gold < 0) throw new Error("TD.restore: bad gold");
    if (!isNum(snap.lives) || snap.lives < 0) throw new Error("TD.restore: bad lives");
    state.phase = snap.phase;
    state.wave = Math.floor(snap.wave);
    state.rewindReady = typeof snap.rewindReady === "boolean" ? snap.rewindReady : true;
    state.rewindFor = isNum(snap.rewindFor) && snap.rewindFor >= 0 &&
      snap.rewindFor <= config.rewind.secs ? snap.rewindFor : 0;
    state.gold = snap.gold;
    state.lives = snap.lives;
    state.nextIn = isNum(snap.nextIn) ? Math.max(0, snap.nextIn) : 0;
    state.time = isNum(snap.time) ? Math.max(0, snap.time) : 0;
    if (!isNum(state.rng)) state.rng = 1;
    state.towers = cloneList(snap.towers || [], TOWER_KEYS);
    state.enemies = cloneList(snap.enemies || [], ENEMY_KEYS);
    state.shots = cloneList(snap.shots || [], SHOT_KEYS);
    state.pending = cloneList(snap.pending || [], PENDING_KEYS);
    var maxUid = 0, maxShot = 0, i, data = mapData(state);
    if (snap.stats && typeof snap.stats === "object") {
      var statKeys = ["kills", "leaks", "goldEarned", "damage", "startedAt", "played"];
      for (i = 0; i < statKeys.length; i++) {
        var sk = statKeys[i];
        state.stats[sk] = isNum(snap.stats[sk]) ? snap.stats[sk] : 0;
      }
    }
    state.result = snap.result ? cloneObj(snap.result) : null;
    for (i = 0; i < state.towers.length; i++) {
      var t = state.towers[i];
      if (!config.towers[t.id] || !config.maps[state.mapId].slots[t.slot]) {
        throw new Error("TD.restore: bad tower at slot " + t.slot);
      }
      t.level = clamp(isNum(t.level) ? Math.floor(t.level) : 1, 1, 3);
      t.cd = isNum(t.cd) && t.cd > 0 ? t.cd : 0;
      t.disabledFor = isNum(t.disabledFor) && t.disabledFor > 0 ? t.disabledFor : 0;
      t.phase = isNum(t.phase) ? t.phase : 0;
    }
    for (i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!config.enemies[e.id]) throw new Error("TD.restore: unknown enemy " + e.id);
      if (!isNum(e.hp)) throw new Error("TD.restore: enemy without hp");
      e.uid = isNum(e.uid) ? e.uid : (maxUid + 1);
      e.fly = e.fly === true;
      var enemyRoute = routeDataFor(data, e.fly);
      e.s = clamp(isNum(e.s) ? e.s : 0, 0, enemyRoute.length);
      e.maxHp = isNum(e.maxHp) && e.maxHp > 0 ? e.maxHp : Math.max(1, e.hp);
      e.hp = Math.min(e.hp, e.maxHp);
      e.speed = isNum(e.speed) && e.speed > 0 ? e.speed : config.enemies[e.id].speed;
      e.slow = isNum(e.slow) && e.slow > 0 && e.slow <= 1 ? e.slow : 1;
      e.slowFor = isNum(e.slowFor) && e.slowFor > 0 ? e.slowFor : 0;
      e.stunFor = isNum(e.stunFor) && e.stunFor > 0 ? e.stunFor : 0;
      e.healCd = isNum(e.healCd) ? e.healCd : 0;
      e.abilityCd = isNum(e.abilityCd) ? e.abilityCd : 0;
      e.spawnCd = isNum(e.spawnCd) ? e.spawnCd : 0;
      e.hitFlash = isNum(e.hitFlash) && e.hitFlash > 0 ? e.hitFlash : 0;
      e.hpMul = isNum(e.hpMul) && e.hpMul > 0 ? e.hpMul : 1;
      e.spdMul = isNum(e.spdMul) && e.spdMul > 0 ? e.spdMul : 1;
      e.bountyMul = isNum(e.bountyMul) && e.bountyMul >= 0 ? e.bountyMul : 1;
      e.armor = isNum(e.armor) ? e.armor : (config.enemies[e.id].armor || 0);
      e.splashResist = isNum(e.splashResist) ? e.splashResist : (config.enemies[e.id].splashResist || 0);
      e.slowResist = isNum(e.slowResist) ? e.slowResist : (config.enemies[e.id].slowResist || 0);
      e.enraged = !!e.enraged;
      e.dead = !!e.dead;
      var ep = pathPointFor(enemyRoute, e.s);
      if (!isNum(e.x) || !isNum(e.y)) { e.x = ep.x; e.y = ep.y; }
      if (e.uid > maxUid) maxUid = e.uid;
    }
    for (i = 0; i < state.shots.length; i++) {
      var sh = state.shots[i];
      sh.id = isNum(sh.id) ? sh.id : (maxShot + 1);
      sh.t = isNum(sh.t) ? sh.t : 0;
      sh.dur = isNum(sh.dur) && sh.dur > 0 ? sh.dur : 0.1;
      sh.resolve = sh.resolve !== false;
      sh.dead = !!sh.dead;
      if (sh.id > maxShot) maxShot = sh.id;
    }
    for (i = 0; i < state.pending.length; i++) {
      var p = state.pending[i];
      if (!config.enemies[p.enemyId]) throw new Error("TD.restore: unknown pending enemy " + p.enemyId);
      p.at = isNum(p.at) ? p.at : state.time;
      p.count = isNum(p.count) && p.count > 0 ? Math.floor(p.count) : 0;
      p.gap = isNum(p.gap) && p.gap > 0 ? p.gap : 0.05;
      p.hpMul = isNum(p.hpMul) && p.hpMul > 0 ? p.hpMul : 1;
      p.spdMul = isNum(p.spdMul) && p.spdMul > 0 ? p.spdMul : 1;
      p.bountyMul = isNum(p.bountyMul) && p.bountyMul >= 0 ? p.bountyMul : 1;
      p.boss = !!p.boss;
      if (p.armor == null) p.armor = config.enemies[p.enemyId].armor || 0;
      if (p.splashResist == null) p.splashResist = config.enemies[p.enemyId].splashResist || 0;
      if (p.slowResist == null) p.slowResist = config.enemies[p.enemyId].slowResist || 0;
    }
    state.nextUid = isNum(snap.nextUid) ? Math.max(snap.nextUid, maxUid + 1) : maxUid + 1;
    state.nextShotId = isNum(snap.nextShotId) ? Math.max(snap.nextShotId, maxShot + 1) : maxShot + 1;
    return state;
  }

  function drainEvents(state) {
    var events = state.events;
    state.events = [];
    return events;
  }

  return {
    VERSION: VERSION,
    STEP: STEP,
    validate: validate,
    wavesFor: wavesFor,
    newRun: newRun,
    step: step,
    callWave: callWave,
    rewind: rewind,
    build: build,
    upgrade: upgrade,
    sell: sell,
    waveInfo: waveInfo,
    waveGroups: waveGroups,
    slotInfo: slotInfo,
    snapshot: snapshot,
    restore: restore,
    pathPoint: pathPoint,
    routeLength: routeLength,
    drainEvents: drainEvents
  };
})();
