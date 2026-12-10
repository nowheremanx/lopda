/* 发条塔 / Clockwork: the whole game's numbers, as plain data.
   The engine (10-rules.js) knows no tower, enemy or wave of its own: it reads this object.
   Art keys are the contract with 21-art-pack.js and must stay stable. 1.3 adds the two upper floors.
   Retuned with tools/clockwork-sim.mjs; see tests/clockwork-balance.test.mjs for the bands. */
var CLOCK_CONFIG = {
  id: "clockwork",
  version: 1,

  world: { w: 208, h: 240, playY: 24, playH: 192, tile: 16, cols: 13, rows: 12 },
  start: { gold: 75, lives: 12, waveGap: 9 },
  rewind: { secs: 3, speed: 0.35, bossSpeed: 0.6 },
  /* A cleared floor earns one star, two with this many lives left, three with no leak at all. */
  stars: { two: 8, three: 12 },

  maps: {
    floor: {
      name: { zh: "钟楼底层", en: "Clock Floor" },
      art: "floor",
      /* Horizontal / vertical runs of tile centres, inclusive. Each run starts next
         to the previous one, so together they are the 45-cell path from the door
         at the bottom left up into the clock face. */
      path: [[0, 11, 11, 11], [11, 10, 11, 8], [10, 8, 1, 8], [1, 7, 1, 5],
              [2, 5, 11, 5], [11, 4, 11, 3], [10, 3, 6, 3]],
      /* The sparrows' route: up the left wall from the door, along the top edge and down
         into the clock (21 cells against the road's 45). It keeps to the rim of the board,
         away from the middle where the road doubles back, so covering it is a choice. */
      air: [[0, 11, 0, 0], [1, 0, 6, 0], [6, 1, 6, 3]],
      slots: [[8, 0], [10, 0], [4, 1], [8, 2], [10, 2], [12, 2], [5, 3], [0, 4],
              [2, 4], [7, 4], [9, 4], [12, 4], [0, 6], [2, 6], [4, 6], [6, 6],
              [8, 6], [10, 6], [12, 6], [0, 8], [12, 8], [2, 9], [4, 9], [6, 9],
              [8, 9], [10, 9], [0, 10], [12, 10]]
    },
    gallery: {
      name: { zh: "齿轮回廊", en: "Gear Gallery" },
      art: "gallery",
      /* A ring: the road runs the gallery round a central island (bottom, up the right wall,
         back along row 5) before turning up into the clock. Island slots reach two or three
         legs at once; the rim slots outside reach one. */
      path: [[0, 10, 10, 10], [10, 9, 10, 5], [9, 5, 2, 5], [2, 4, 2, 3], [3, 3, 6, 3]],
      /* The sparrows take the empty left wall, the side the road never covers. */
      air: [[0, 9, 0, 1], [1, 1, 4, 1], [4, 2, 4, 2], [5, 2, 5, 3], [6, 3, 6, 3]],
      slots: [[3, 7], [5, 7], [7, 7], [9, 8], [4, 4], [8, 4], [1, 7], [1, 4],
        [3, 11], [7, 11], [11, 11], [12, 8], [12, 5], [11, 3], [9, 2], [2, 1],
        [0, 11]]
    },
    escapement: {
      name: { zh: "擒纵机房", en: "Escapement Room" },
      art: "escapement",
      /* The anchor: a short hook from the right door, down round a pit and straight up the
         middle into the clock. Few slots; the two in the pit reach three legs of the road. */
      path: [[12, 6, 10, 6], [10, 7, 10, 10], [9, 10, 2, 10], [2, 9, 2, 6], [3, 6, 6, 6], [6, 5, 6, 3]],
      /* Ground troops enter at the right; sparrows come up the left wall and cut across row 3. */
      air: [[0, 11, 0, 3], [1, 3, 4, 3], [5, 3, 6, 3]],
      slots: [[4, 8], [6, 8], [8, 8], [12, 8], [11, 11], [10, 4], [8, 4], [12, 3],
        [4, 4], [1, 5], [1, 8], [2, 1], [4, 1], [6, 11], [3, 11], [10, 2]]
    }
  },

  towers: {
    gear: {
      name: { zh: "齿轮", en: "Gear" }, cost: 20, upgrade: [16, 24],
      unlockWave: 1, art: "gear", kind: "single",
      levels: [
        { damage: 7, rate: 1.5, range: 48 },
        { damage: 12, rate: 1.7, range: 52 },
        { damage: 8, shots: 2, rate: 1.8, range: 56 }
      ]
    },
    steam: {
      name: { zh: "蒸汽炮", en: "Steam" }, cost: 35, upgrade: [28, 42],
      unlockWave: 1, art: "steam", kind: "splash",
      levels: [
        { damage: 18, rate: 0.6, range: 56, splash: 18 },
        { damage: 30, rate: 0.65, range: 60, splash: 22 },
        { damage: 45, rate: 0.7, range: 64, splash: 26, push: 2 }
      ]
    },
    pendulum: {
      name: { zh: "钟摆", en: "Swing" }, cost: 30, upgrade: [24, 36],
      unlockWave: 3, art: "pendulum", kind: "pulse",
      levels: [
        { damage: 5, rate: 0.5, range: 44, slow: 0.75, slowFor: 1.2 },
        { damage: 7, rate: 0.55, range: 48, slow: 0.70, slowFor: 1.4 },
        { damage: 9, rate: 0.6, range: 52, slow: 0.62, slowFor: 1.6, stun: 0.3 }
      ]
    },
    bolt: {
      name: { zh: "弩箭", en: "Bolt" }, cost: 40, upgrade: [32, 48],
      unlockWave: 6, art: "bolt", kind: "pierce",
      levels: [
        { damage: 14, rate: 0.8, range: 72, pierce: 3, armorPierce: 0 },
        { damage: 22, rate: 0.85, range: 76, pierce: 4, armorPierce: 0 },
        { damage: 32, rate: 0.9, range: 80, pierce: 99, armorPierce: 2 }
      ]
    }
  },

  enemies: {
    soldier: { name: { zh: "发条兵", en: "Soldier" }, hp: 28, speed: 17, bounty: 3, armor: 0, art: "soldier", size: 6 },
    spring: { name: { zh: "弹簧腿", en: "Springer" }, hp: 16, speed: 30, bounty: 2, armor: 0, art: "spring", size: 5 },
    tin: { name: { zh: "铁皮兵", en: "Tin" }, hp: 68, speed: 9, bounty: 6, armor: 6, splashResist: 0.92, art: "tin", size: 7 },
    twin: {
      name: { zh: "双子兵", en: "Twin" }, hp: 40, speed: 12, bounty: 4, armor: 0, art: "twin", size: 6,
      split: { enemy: "twinling", count: 2 }
    },
    twinling: { name: { zh: "小双子", en: "Twinling" }, hp: 12, speed: 14, bounty: 0, armor: 0, art: "twinling", size: 4 },
    oiler: {
      name: { zh: "上油工", en: "Oiler" }, hp: 48, speed: 10, bounty: 5, armor: 0, art: "oiler", size: 6,
      heal: { every: 2, radius: 24, amount: 3 }
    },
    sparrow: { name: { zh: "钟雀", en: "Cog Sparrow" }, hp: 22, speed: 24, bounty: 3, armor: 0, art: "sparrow", size: 5, fly: true },
    gearling: {
      name: { zh: "齿轮幼兽", en: "Gearling" }, hp: 18, speed: 20, bounty: 2, armor: 0, art: "gearling", size: 5,
      split: { enemy: "twinling", count: 2 }
    },
    marshal: {
      name: { zh: "巡钟将军", en: "Clock Marshal" }, hp: 72, speed: 9, bounty: 8, armor: 2, art: "marshal", size: 7,
      march: { radius: 38, factor: 1.3 }
    },
    secondhand: {
      name: { zh: "秒针虫", en: "Secondhand Crawler" }, hp: 19, speed: 22, bounty: 2, armor: 0, art: "secondhand", size: 5,
      enrage: { below: 0.5, speed: 1.5 }
    },
    /* boss1's 80 raw is plating, not a paper boss: at wave 5 (hp x1.15) it is
       92 raw, and a level-3 steam shell does (45-6)*0.1 = 3.9, so it takes ~24
       shells — the same as ~1060 unmitigated points. It holds the field for
       25-37 s; gears and bolts bring it down faster. */
    boss1: {
      name: { zh: "铜铃巨像", en: "Bell Colossus" }, hp: 80, speed: 16, bounty: 45, armor: 6, slowResist: 0.6, splashResist: 0.9, art: "boss1", size: 12,
      boss: true, ability: { kind: "stun", every: 6, radius: 32, for: 1 }
    },
    /* boss2: 300 raw at wave 10 (hp x3.1 = 930). A level-3 bolt does
       32-(10-2) = 24, i.e. the same as a 1200-HP target, while a level-3 steam
       hit does (45-10)*0.1 = 3.5. That split is the fight: the balanced camp
       leaks it, the expert's bolts put it down. */
    boss2: {
      name: { zh: "齿轮巨像", en: "Gear Colossus" }, hp: 300, speed: 16, bounty: 90, armor: 10, slowResist: 0.6, splashResist: 0.9, art: "boss2", size: 14,
      boss: true, ability: { kind: "disable", every: 8, radius: 48, for: 1.5 },
      spawn: { enemy: "soldier", count: 2, every: 10 }
    },
    /* boss3: Part F made it a fight, not a wall. At armor 12 gears and swings did nothing and steam
       a tenth, so it lost ~6% on its whole walk even against the expert. Now 500 raw (x5.0 = 2500),
       armor 6, half of a splash, a step slower: the balanced camp wears it down at a steady rate and
       kills it at the last stretch; the expert kills it with room. */
    boss3: {
      name: { zh: "时针", en: "Hour Hand" }, hp: 500, speed: 14, bounty: 140, armor: 6, slowResist: 0.6, splashResist: 0.5, art: "boss3", size: 14,
      boss: true, ability: { kind: "sweep", every: 7, radius: 64, for: 1.2 },
      enrage: { below: 0.5, speed: 1.35 }
    }
  },

  /* waves carry an optional hp / speed / bounty multiplier on top of the enemy
     base stats; it is what makes the late waves bite and the endless curve steep. */
  waves: [
    /* waves 1-2 are short lessons (about 20 s each); gaps are 6 s, 8 s before a boss,
       and START calls a wave early for gold. Sparrows come from wave 7. Retuned for
       1.2.0 with tools/clockwork-sim.mjs (docs/design/clockwork-1.2.md, Part D).
       Part F tightened the purse, not the towers or the pace: from wave 6 a kill pays 0.85 of the
       bounty, every wave's reward is 0.9 of D's, the camp starts with 75 gold, and waves 9-10 carry
       hp 3.1. The expert now ends with a bit over half the field built and spends lives at the bosses. */
    { hp: 1.0, reward: 11, gap: 8, groups: [
      { enemy: "soldier", count: 5, gap: 0.6, delay: 0 }] },
    { hp: 1.0, reward: 13, gap: 6, groups: [
      { enemy: "soldier", count: 5, gap: 0.6, delay: 0 },
      { enemy: "spring", count: 4, gap: 0.4, delay: 1.5 }] },
    { hp: 1.0, reward: 14, gap: 6, groups: [
      { enemy: "tin", count: 6, gap: 1.2, delay: 0, armor: 2, splashResist: 0 },
      { enemy: "soldier", count: 5, gap: 0.8, delay: 3 }] },
    { hp: 1.0, reward: 16, gap: 6, groups: [
      { enemy: "spring", count: 14, gap: 0.45, delay: 0 },
      { enemy: "soldier", count: 4, gap: 1.0, delay: 2 }] },
    { hp: 1.15, reward: 27, gap: 8, boss: true, groups: [
      { enemy: "boss1", count: 1, gap: 0, delay: 0 },
      { enemy: "soldier", count: 4, gap: 1.0, delay: 4 }] },
    { hp: 1.15, speed: 1.05, reward: 18, bounty: 0.85, gap: 6, groups: [
      { enemy: "twin", count: 8, gap: 1.0, delay: 0 },
      { enemy: "spring", count: 6, gap: 0.5, delay: 3 }] },
    { hp: 1.3, speed: 1.05, reward: 20, bounty: 0.85, gap: 6, groups: [
      { enemy: "tin", count: 8, gap: 1.1, delay: 0 },
      { enemy: "spring", count: 8, gap: 0.5, delay: 2 },
      { enemy: "sparrow", count: 4, gap: 0.6, delay: 3 }] },
    { hp: 2.4, speed: 1.12, reward: 22, bounty: 0.85, gap: 6, groups: [
      { enemy: "soldier", count: 30, gap: 0.45, delay: 0 },
      { enemy: "tin", count: 4, gap: 1.5, delay: 2 },
      { enemy: "sparrow", count: 3, gap: 0.6, delay: 6 }] },
    { hp: 3.1, speed: 1.15, reward: 23, bounty: 0.85, gap: 6, groups: [
      { enemy: "oiler", count: 3, gap: 2.0, delay: 0 },
      { enemy: "tin", count: 10, gap: 1.0, delay: 2 }] },
    { hp: 3.1, speed: 1.18, reward: 36, bounty: 0.85, gap: 8, boss: true, groups: [
      { enemy: "boss2", count: 1, gap: 0, delay: 0 },
      { enemy: "twin", count: 8, gap: 1.0, delay: 3 }] },
    { hp: 3.4, speed: 1.22, reward: 25, bounty: 0.85, gap: 6, groups: [
      { enemy: "spring", count: 12, gap: 0.4, delay: 0 },
      { enemy: "twin", count: 8, gap: 0.8, delay: 2 },
      { enemy: "sparrow", count: 12, gap: 0.4, delay: 3 }] },
    { hp: 3.8, speed: 1.26, reward: 27, bounty: 0.85, gap: 6, groups: [
      { enemy: "tin", count: 12, gap: 0.8, delay: 0 },
      { enemy: "oiler", count: 4, gap: 2.0, delay: 2 },
      { enemy: "sparrow", count: 12, gap: 0.4, delay: 4 }] },
    { hp: 4.2, speed: 1.3, reward: 29, bounty: 0.85, gap: 6, groups: [
      { enemy: "soldier", count: 30, gap: 0.4, delay: 0 },
      { enemy: "spring", count: 10, gap: 0.45, delay: 2 },
      { enemy: "sparrow", count: 12, gap: 0.4, delay: 5 }] },
    { hp: 4.6, speed: 1.34, reward: 32, bounty: 0.85, gap: 6, groups: [
      { enemy: "oiler", count: 6, gap: 2.0, delay: 0 },
      { enemy: "tin", count: 10, gap: 0.8, delay: 1 },
      { enemy: "spring", count: 10, gap: 0.4, delay: 3 },
      { enemy: "sparrow", count: 12, gap: 0.4, delay: 4 }] },
    { hp: 5.0, speed: 1.4, reward: 54, bounty: 0.85, gap: 8, boss: true, groups: [
      { enemy: "boss3", count: 1, gap: 0, delay: 0 },
      { enemy: "twin", count: 10, gap: 0.9, delay: 3 },
      { enemy: "spring", count: 10, gap: 0.35, delay: 5 }] }
  ],

  endless: { hp: 8, speed: 0.3, bounty: 0.03, bossEvery: 5, sparrowEvery: 3 }
};

function copyWaveList(source) {
  var out = [], i, j, key, wave, row, group, groupCopy;
  for (i = 0; i < source.length; i++) {
    wave = source[i];
    row = {};
    for (key in wave) if (Object.prototype.hasOwnProperty.call(wave, key) && key !== "groups") row[key] = wave[key];
    row.groups = [];
    for (j = 0; j < wave.groups.length; j++) {
      group = wave.groups[j];
      groupCopy = {};
      for (key in group) if (Object.prototype.hasOwnProperty.call(group, key)) groupCopy[key] = group[key];
      row.groups.push(groupCopy);
    }
    out.push(row);
  }
  return out;
}

/* The upper floors keep the floor's wave numbers: their difficulty comes from the map
   (a shorter road, fewer slots), plus the floor's own new enemies. A short road leaves an
   armoured boss too little time under fire, so the boss waves there are lighter (gallery)
   or slower (escapement): a clear with no leak must stay possible on every floor.
   Measured with tools/clockwork-sim.mjs: balanced ends with 5 / 3 / 2 lives, and the
   expert camp, or a searched plan on the first floor, keeps all 12 on each. */
var galleryWaves = copyWaveList(CLOCK_CONFIG.waves);
galleryWaves[7].groups.push({ enemy: "gearling", count: 18, gap: 0.9, delay: 4 });
galleryWaves[11].groups.push({ enemy: "marshal", count: 2, gap: 7, delay: 1 });
galleryWaves[13].groups.push({ enemy: "marshal", count: 3, gap: 6, delay: 2 });
galleryWaves[9].hp *= 0.8;
galleryWaves[14].hp *= 0.8;
CLOCK_CONFIG.maps.gallery.waves = galleryWaves;

var escapementWaves = copyWaveList(CLOCK_CONFIG.waves);
escapementWaves[12].groups.push({ enemy: "secondhand", count: 8, gap: 0.75, delay: 3 });
for (var ew = 5; ew < 14; ew++) if (!escapementWaves[ew].boss) escapementWaves[ew].hp *= 1.02;
escapementWaves[9].speed *= 0.6;
escapementWaves[9].hp *= 0.8;
escapementWaves[14].speed *= 0.6;
escapementWaves[14].hp *= 0.8;
CLOCK_CONFIG.maps.escapement.waves = escapementWaves;
