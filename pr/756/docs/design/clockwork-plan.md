# 发条塔 / Clockwork：实施计划（2026-12-05）

业主确认按 `docs/design/clockwork.md` 的推荐做：发条塔主题、固定黄铜槽、一张图 15 波 8–12 分钟、标准 + 无尽、四座塔、三个 Boss。PR 前 rebase 到最新 main；商店 app，不改 runtime。

这份计划是给实现/审查 subagent 的施工图。所有“必须”都是验收项。

## 0. 交付物

```
registry/apps/clockwork/
  manifest.json
  index.html                     bundled（lo-game 1.5.0 + lo-title 0.3.1 + font + src）
  src/
    00-config.js                 地图、槽、塔、敌人、波次、数值（纯数据）
    10-rules.js                  纯模拟引擎 TD（无 DOM）
    20-art.js                    绘制层：读 art pack，画地板/塔/敌人/特效/HUD/封面
    21-art-pack.js               ★ 美术可替换的全部像素：精灵、地板、封面、图标
    30-ui.js                     场景、输入、选槽、建造/升级面板、暂停、结算
    40-audio.js                  音效表、节流、MML 播放封装
    41-music.js                  三首原创 MML（tick / climb / hour）
    50-game.js                   启动、存档、标题、场景切换
    README.md                  ★ 给后续美工的替换说明和验收命令
docs/design/clockwork-plan.md    本文件
tests/clockwork-rules.test.mjs
tests/clockwork-balance.test.mjs
tests/clockwork-art.test.mjs
tests/e2e-clockwork.test.mjs     （Playwright，可用时跑）
```

不新增 SDK/runtime 文件。lo-game、lo-title 用仓库当前版本，bundle 工具填。

## 1. 世界与一屏

- 世界 208×240；`LoGame.create({width:208,height:240,fill:true,bands})`。
- 顶部 HUD 0–21（22 px），2 px 边框 22–23，战场 24–215（192 px），底部建造条 216–239（24 px）。
- 13×12 格，16 px 一格。
- 主路 45 格，从底部左侧进入，三次折返，顶部中间进钟面。路径由 `00-config.js` 的段列表生成，不手写像素。
- 28 个固定槽，槽间 Chebyshev 距离 ≥ 2 格；触屏命中半径 20–22 CSS px（按最小屏算），不重叠。

路径段：

```js
[[0,11,11,11], [11,10,11,8], [10,8,1,8], [1,7,1,5], [2,5,11,5], [11,4,11,3], [10,3,6,3]]
```

槽（col,row，已验证不在路上、不压钟面、两两隔 ≥2 格）：

```js
[[8,0],[10,0],[4,1],[8,2],[10,2],[12,2],[5,3],[0,4],[2,4],[7,4],[9,4],[12,4],
 [0,6],[2,6],[4,6],[6,6],[8,6],[10,6],[12,6],[0,8],[12,8],[2,9],[4,9],[6,9],
 [8,9],[10,9],[0,10],[12,10]]
```

钟面 48×48，中心 (104,48)，画在战场顶部中间；路终点 (6,3) 的中心 (104,80) 接进钟面。

## 2. `00-config.js`

`var CLOCK_CONFIG = {...}`，一个对象，纯数据。引擎不写死任何塔/敌人/波次。

```js
{
  id: "clockwork", version: 1,
  world: { w: 208, h: 240, playY: 24, playH: 192, tile: 16, cols: 13, rows: 12 },
  start: { gold: 80, lives: 12, waveGap: 9 },
  maps: {
    floor: {
      name: { zh: "钟楼底层", en: "Clock Floor" },
      art: "floor",
      path: [[...段...]],
      slots: [[8,0], ...]
    }
  },
  towers: {
    gear: {
      name: { zh: "齿轮", en: "Gear" }, cost: 20, upgrade: [16, 24],
      unlockWave: 1, art: "gear", kind: "single",
      levels: [
        { damage: 7,  rate: 1.5, range: 48 },
        { damage: 12, rate: 1.7, range: 52 },
        { damage: 8,  shots: 2, rate: 1.8, range: 56 }
      ]
    },
    steam: {
      name: { zh: "蒸汽炮", en: "Steam" }, cost: 35, upgrade: [28, 42],
      unlockWave: 1, art: "steam", kind: "splash",
      levels: [
        { damage: 18, rate: 0.6, range: 56, splash: 18 },
        { damage: 30, rate: 0.65, range: 60, splash: 22 },
        { damage: 45, rate: 0.7, range: 64, splash: 26, push: 3 }
      ]
    },
    pendulum: {
      name: { zh: "钟摆", en: "Pendulum" }, cost: 30, upgrade: [24, 36],
      unlockWave: 3, art: "pendulum", kind: "pulse",
      levels: [
        { damage: 5, rate: 0.5, range: 44, slow: 0.70, slowFor: 1.5 },
        { damage: 7, rate: 0.55, range: 48, slow: 0.60, slowFor: 1.8 },
        { damage: 9, rate: 0.6, range: 52, slow: 0.55, slowFor: 2.0, stun: 0.3 }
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
    soldier: { name: {...}, hp: 14, speed: 13, bounty: 3, armor: 0, art: "soldier", size: 6 },
    spring:  { hp: 8,  speed: 30, bounty: 2, armor: 0, art: "spring", size: 5 },
    tin:     { hp: 34, speed: 9,  bounty: 6, armor: 2, art: "tin", size: 7 },
    twin:    { hp: 20, speed: 12, bounty: 4, armor: 0, art: "twin", size: 6,
               split: { enemy: "twinling", count: 2 } },
    twinling:{ hp: 6,  speed: 14, bounty: 0, armor: 0, art: "twinling", size: 4 },
    oiler:   { hp: 24, speed: 10, bounty: 5, armor: 0, art: "oiler", size: 6,
               heal: { every: 2, radius: 24, amount: 3 } },
    boss1:   { hp: 700, speed: 7, bounty: 45, armor: 2, art: "boss1", size: 12,
               boss: true, ability: { kind: "stun", every: 6, radius: 32, for: 1 } },
    boss2:   { hp: 1400, speed: 8, bounty: 90, armor: 4, art: "boss2", size: 14,
               boss: true, ability: { kind: "disable", every: 8, radius: 48, for: 1.5 },
               spawn: { enemy: "soldier", count: 2, every: 10 } },
    boss3:   { hp: 2400, speed: 8, bounty: 140, armor: 6, art: "boss3", size: 14,
               boss: true, ability: { kind: "sweep", every: 7, radius: 64, for: 1.2 },
               enrage: { below: 0.5, speed: 1.35 } }
  },
  waves: [ ... 15 条，见 §3 ... ],
  endless: { hp: 0.12, speed: 0.03, bounty: 0.03, bossEvery: 5 }
}
```

配置校验（`TD.validate(config)`）要检查：路径连通、槽不重叠/不在路上、每座塔有 3 级、每波引用的敌人存在、至少一条波、数字为正。

## 3. `10-rules.js`：纯模拟引擎

浏览器全局 `var TD = (function(){...})();`，ES5，无 DOM、无 `PAD`、无 `Date`、无 `Math.random`。

### 3.1 API

```js
TD.VERSION = "1.0.0";
TD.STEP = 1/60;
TD.validate(config) -> {ok:true} | {ok:false, errors:[...]}
TD.newRun(config, mapId, opts) -> state   // opts: {endless:false, seed:1}
TD.step(state) -> events                  // 推进固定 1/60 秒；事件同时 push 到 state.events
TD.callWave(state) -> bonus | 0           // 只在 between 阶段
TD.build(state, slotIndex, towerId) -> {ok, reason?}
TD.upgrade(state, slotIndex) -> {ok, reason?}
TD.sell(state, slotIndex) -> {ok, refund?}
TD.waveInfo(state) -> {phase, wave, total, nextIn, boss, endless, ...}
TD.slotInfo(state) -> [{slot, tower, locked, ...}]
TD.snapshot(state) -> plain JSON
TD.restore(config, snapshot, opts) -> state
TD.pathPoint(state, s) -> {x, y}
TD.drainEvents(state) -> events[]
```

`step` 必须确定：同一个 snapshot + 同样的调用序列，结果逐字节一致。事件只记录给 UI；不影响模拟。

### 3.2 state

```js
{
  config, mapId, time, phase: "between" | "wave" | "won" | "lost",
  gold, lives, wave,               // wave = 当前波下标（0-based）；between 时是下一波
  nextIn,                          // between 倒计时
  towers: [{slot, id, level, cd, disabledFor, phase}],
  enemies: [{uid, id, s, hp, maxHp, speed, slow, slowFor, stunFor, healCd,
             abilityCd, spawnCd, hitFlash}],
  shots: [{id, x, y, tx, ty, t, dur, kind, target, damage, splash, pierce, ...}],
  pending: [{enemyId, at, count}], // 本波还没出生的组
  rng, stats: {kills, leaks, goldEarned, damage, startedAt, played},
  events: [], result: null, endless: false
}
```

`uid` 是递增整数。`s` 是沿路距离（px），`pathPoint` 把 `s` 变成像素坐标。

### 3.3 规则

- **移动**：`s += speed * (slow ? slowFactor : 1) * dt`；`stunFor > 0` 时不走。到终点 → 扣 1 命（Boss 扣 3），事件 `leak`，移除。
- **减速**：取最强（`slow` 越小越强），刷新 `slowFor`；到期恢复。
- **伤害**：`max(1, damage - max(0, armor - armorPierce))`；Boss 也吃。命中事件 `hit`。
- **目标**：范围内（塔中心到敌人坐标 ≤ range）且 `hp > 0`；默认选 `s` 最大（最接近钟）的。
- **single**：一颗弹，到目标后伤害；目标死了也飞到原位置。
- **splash**：到目标点后对半径内所有敌人伤害；`push` 把 `s` 往回推（不小于 0）。
- **pierce**：从塔到目标画线，命中线段附近 `size` 内的敌人，按距离排序，最多 `pierce` 个；无视 `armorPierce` 点护甲。
- **pulse**：不发射弹，冷却到了就对范围内所有敌人造成伤害并上减速/眩晕；事件 `pulse`，UI 画一圈网点。
- **治疗**：`healCd` 每 `every` 秒，范围内敌人回 `amount`（不超过 max）。
- **分裂**：死亡时在 `s - 4*i` 处生成 `count` 个 `split.enemy`；不给分裂体赏金。
- **Boss 技能**：`stun` 让范围内塔 `disabledFor`（停火）；`disable` 同上但范围更大；`sweep` 让一条线上的塔停火（引擎用半径即可，视觉画横扫）；事件 `bossAbility`。
- **召唤**：`spawnCd` 每 `every` 秒生成 `count` 个 `spawn.enemy`，在 Boss 当前 `s` 附近。
- **狂怒**：`hp/max < below` 时速度乘 `speed`（只一次）。
- **波次**：`between` 时 `nextIn -= dt`；到 0 自动开波。`callWave` 立即开波，奖励 `min(10, floor(nextIn / 2))`，事件 `call`。
- **生成**：开波时把 `waves[wave].groups` 展开成 `pending`（每条 `{enemyId, at, count, gap}`），按时间出生；全部出生且敌人清空 → 清波，给 `reward`，`phase="between"`，`nextIn=waveGap`，事件 `waveClear`；最后一波 → `won`。
- **无尽**：第 15 波之后不 `won`，生成第 16+ 波：循环使用 15 波的 composition，HP × `(1 + hp*(n-15))`，速度 × `(1 + speed*(n-15))`，赏金 × `(1 + bounty*(n-15))`，每 `bossEvery` 波加一个 Boss。`won` 永不发生；`lost` 记录。
- **经济**：击杀加 bounty；清波加 reward；建造/升级扣钱；卖出返还 `floor(totalInvested * 0.7)`。
- **失败**：`lives <= 0` → `lost`，事件 `lose`；停止生成/移动（仍可绘制最后一帧）。
- **暂停/2 倍速**：引擎不管；UI 决定调用 0/1/2 次 `step`。

### 3.4 事件

`{type, ...}`，至少：

```
waveStart {wave, boss}
waveClear {wave, reward}
call {bonus}
build {slot, tower}
upgrade {slot, level}
sell {slot, refund}
shot {slot, tower, x, y, tx, ty, kind}
hit {x, y, enemy, damage, kind}
kill {x, y, enemy, bounty, boss}
leak {enemy, lives}
pulse {slot, x, y, range}
bossAbility {enemy, kind, x, y, radius}
spawn {enemy, x, y, boss}
stun {slot, until}
win {stats}
lose {stats}
```

事件里带 `x/y`，UI 不用再算。UI 每步 `TD.drainEvents`，放音效/粒子/抖动。

### 3.5 数值与波次（起点，可调）

15 波（`groups`: `{enemy, count, gap, delay}`）：

| 波 | 内容 | 清波奖励 |
|---|---|---|
| 1 | 8 soldier | 12 |
| 2 | 10 soldier + 4 spring (delay 4) | 14 |
| 3 | 6 tin + 6 soldier | 16 |
| 4 | 14 spring + 4 soldier | 18 |
| 5 | boss1 + 6 soldier | 30 |
| 6 | 8 twin + 6 spring | 20 |
| 7 | 8 tin + 8 spring | 22 |
| 8 | 30 soldier + 4 tin | 24 |
| 9 | 3 oiler + 10 tin | 26 |
| 10 | boss2 + 8 twin | 40 |
| 11 | 12 spring + 8 twin | 28 |
| 12 | 14 tin + 4 oiler | 30 |
| 13 | 30 soldier + 10 spring | 32 |
| 14 | 6 oiler + 12 tin + 10 spring | 36 |
| 15 | boss3 + 10 twin + 10 spring | 60 |

每波间隔 9 秒；Boss 波间隔 12 秒。开局 80 金、12 命。塔解锁：1 / 1 / 3 / 6 波。

调参目标（见 §6）：新手只建齿轮、不升级，约第 8–12 波停钟；均衡策略剩 4–6 命通关；优化策略剩 8–10 命；无尽到 20–24 波。

### 3.6 平衡模拟

`tests/clockwork-balance.test.mjs` 用纯引擎跑三种自动玩家（不靠随机）：

1. **naive**：只建齿轮，不升级，金币够就建最近槽；提前开波。
2. **balanced**：前 2 波齿轮；第 3 波起蒸汽炮；第 4 波钟摆；第 6 波弩箭；金币 > 80 就升级最靠近路的塔；开波前留 20 金。
3. **expert**：按每波克制选塔（甲多弩箭/蒸汽，快多钟摆），优先升级核心，提前开波。

断言区间，防止“太简单/太难”。允许 ±1 波；如果数值改了，测试跟着改并说明原因。

## 4. 美术可替换契约

### 4.1 文件边界

- 后续美工**只改 `src/21-art-pack.js`**（以及 `README.md` 里的说明），不改 `10-rules.js`、`00-config.js`、`30-ui.js`。
- `src/20-art.js` 是绘制层，只认 art pack 的键；不写死任何精灵。
- 配置里的 `tower.art` / `enemy.art` / `map.art` 是 art pack 的键。
- `30-ui.js` 只调用 `ART.tower()/ART.enemy()/ART.floor()/ART.cover()/ART.icon()/ART.fx()`，不直接读 `LoGame.sprites`。

### 4.2 键与锚点

```js
var CLOCK_ART = {
  version: 1,
  towers: {
    gear: {
      name: "齿轮",
      levels: [
        { frames: [rows1, rows2], anchor: [10, 22] }, // 1 级，2 帧
        { frames: [...], anchor: [10, 22] },
        { frames: [...], anchor: [10, 22] }
      ]
    }, ...
  },
  enemies: {
    soldier: { frames: [rows1, rows2], anchor: [6, 14] }, ...
  },
  fx: {
    spark: { frames: [...], anchor: [2, 2] },
    smoke: { frames: [...], anchor: [8, 8] },
    coin: { frames: [...], anchor: [4, 4] },
    ring: { frames: [...], anchor: [16, 16] }
  },
  icons: { gear: rows, steam: rows, pendulum: rows, bolt: rows, clock: rows, coin: rows, ... },
  floor: {
    floor: function (px, w, h, map) { /* 208x192 网点底色，只写 0-3 */ }
  },
  cover: {
    w: 160, h: 240,
    px: new Uint8Array(160 * 240),   // 0 paper, 1 mid, 2 dark, 3 ink（lo-title 的顺序）
    paint: function (px, t) { /* 可选：钟针/齿轮动 */ }
  }
};
```

- `rows` 是 `"0123."` 字符串数组，交给 `LoGame.sprite`。
- `anchor` 是精灵脚底中心到左上角的偏移；塔画在槽中心 `(c*16+8, r*16+16)`，敌人画在路径点；换精灵尺寸不改位置。
- 动画帧数由数组长度决定；塔的帧按 `time*4` 循环，开火时用第 0 帧 + 炮口闪（`ART.muzzle`）。
- 所有像素只能是 0/1/2/3/`.`；`tests/clockwork-art.test.mjs` 检查。
- 缺键时 `20-art.js` 画一个 8×8 的斜纹占位并 `console.warn` 一次；测试不允许缺键。

### 4.3 地板

- `ART.floor(mapId)` 返回 208×192 的 `Uint8Array`，由 art pack 的 `floor[mapId]` 画；只画一次，之后每帧 `g.sprite({w:208,h:192,px}, 0, 24)`。
- 地板包含：木板/铆钉/管道/大齿轮/钟面/槽圈/角落柱子/窗户；槽圈由 art pack 画，颜色和塔位一致。
- 美工换地板后，塔位/路径/钟面坐标不变；`README.md` 写清楚坐标。

### 4.4 封面与标题

- 封面 160×240（lo-title 会按屏幕宽度整数缩放/裁切），夜色钟楼、巨大钟面、守钟人剪影；`paint` 让钟针和齿轮转。
- 标题字用 lo-title 的 `title` 选项，不画进封面；菜单项：继续 / 新的一局 / 无尽 / 玩法。
- lo-title 的色调顺序是 0=paper、1=mid、2=dark、3=ink；`20-art.js` 负责把 lo-game 的 0=ink 顺序转过去。

### 4.5 验收

- `tests/clockwork-art.test.mjs`：所有塔/敌人/地图/FX/图标键存在；每级 1–4 帧；行等宽；只有 0-3；floor 208×192；cover 160×240；锚点在精灵内。
- `index.html?artcheck`（开发用，不放进标题菜单）画一张精灵表：每个塔的 3 级、每个敌人的帧、FX、图标，附名字；换 art pack 后打开它就能看全。
- `README.md` 写：文件、键名、锚点、帧、色调、坐标、如何 bundle、如何跑测试/截图。

## 5. UI / 场景 / 存档

### 5.1 场景

- `title`：lo-title 覆盖整个舞台；游戏画布在下面。标题菜单见 §4.4。
- `play`：主战场。
- `pause`：压暗 + 面板：继续 / 重新开始 / 回标题；`PAD.guard("这一波会重新开始")`。
- `help`：两页，方向键翻页，B 回标题。
- `results`：胜利/失败/无尽统计；A 回标题，B 再来一局。
- 标题是主屏，不监听 `PAD.on("back")`；其他屏监听，◂ 回标题（UI.md 8.1）。

### 5.2 操作

- 十字键：槽之间跳（同方向最近的槽，不逐格）。
- A：空槽 → 建造面板；已建塔 → 升级/卖出面板；面板里 A 确认。
- B：关面板 / 取消。
- START：开下一波 / 点钟面。
- SELECT：×1 / ×2 / ×3。
- 触屏：点槽（44 px 命中圈）→ 点 48×48 卡；点塔（基座或机器）→ 两行 44 px；点钟面开波；点 ×1/×2/×3 倍速。
- 第一波开场提示一行：“方向选槽 A 建造 START 开波 SELECT 倍速”，4 秒淡出。
- 新的一局前三页故事；第 3/5/6/9/10/15 波开始时一张短提示（冻结、A 开始、B 跳过）。
- 建造面板底部 2×2 四张卡（48×48），显示图标/名字/价格/锁（第几波解锁）；选中卡在槽上显示范围圈；金币不够 `err`。
- 打开建造/升级面板时冻结模拟（面板会盖住出兵口），关闭继续；帮助里写明。这比设计稿原来的“建塔不暂停”更安全。
- 升级面板：名字、等级、伤害/射程、升级价、卖出价；两行 44 px。
- 顶部 HUD：`波 3/15`、小钟 + 命、齿轮 + 金币、`×1`。Boss 时下面 2 px 血条。
- 底部条：不显示面板时，四张卡的紧凑版 + 选中的槽名/价格？面板打开时用 2×2 大卡；紧凑条只作提示。

### 5.3 打击感

实现并逐项验收：

- 命中：敌人 `hitFlash` 2 帧 paper；3–5 px 火花；同类音 60 ms 冷却。
- 死亡：6–8 个网点碎片 + 金币沿弧线飞进 HUD；`coin`。
- 蒸汽炮：炮口闪、烟圈、屏幕抖 1 px；`boom`。
- 钟摆：范围圈网点脉冲；被减速的敌人脚下 mid 网点。
- 漏怪：抖 3 px、整屏反相 0.08 s、钟面灭一格、裂纹、低钟声。
- 建造：槽里冒网点、棘轮声；升级：齿轮爆、三音上行、范围圈脉冲。
- Boss：出场换曲、压暗、每步抖 1 px；技能前 0.5 秒 telegraph（网点圈/线）；死亡 0.6 秒慢动作 + 钟声 + 金币雨。
- 胜利：钟针飞转、钟声、统计；失败：钟停、画面暗、最后一格裂纹。
- 命中停顿：大伤害/ Boss 死亡 0.06–0.1 秒不推进模拟（只冻结模拟，粒子照常）；不要太频繁。
- 所有效果可被 `settings.fx = "full" | "calm"` 降级（calm 去掉屏幕抖动和反相，粒子减半）；默认 full。

### 5.4 存档

`PAD.save("clockwork", {...})`，在每波开始、暂停、页面隐藏时写；`PAD.setSchema(1)`。

```js
{v:1, run: TD.snapshot(state), best:{floor:bestWave, endless:bestWave},
 unlocked:{endless:true}, helpSeen:true, settings:{speed:1, fx:"full"}}
```

- 读档校验 `v`、`mapId`、槽位、塔/敌人 id；坏档不覆盖，标题显示“存档读不出”。
- 波中读档：从这一波开头重来（`snapshot` 在波开始时写；暂停时如果波中，也写波开始时的快照，不写半波）。简单做法：只在 `between`/波开始时快照；波中暂停保存“上一波结束”的状态。
- 新版本存档不覆盖。

### 5.5 声音

- `40-audio.js`：`SFX(name)`、`MUSIC(track)`、`MUSIC.stop()`；全局 12–14 个/秒，同类 60 ms；`PAD.music` 不存在时退回命名音效，不崩。
- `41-music.js`：三首原创 MML，开头注释写调式/速度/结构/用途；`tick`（休整）、`climb`（波次）、`hour`（Boss）。
- 音效全部 `PAD.sfx({wave, from, to, ms, attack, decay, vol})` 合成；名字：`gear` `steam` `pendulum` `bolt` `hit` `kill` `coin` `build` `upgrade` `sell` `leak` `wave` `boss` `ui`。
- 音乐必须原创，不能抄任何游戏/歌曲；审查时看这一点。

## 6. 数值目标（验收）

用 `tests/clockwork-balance.test.mjs` 的三种自动玩家，对 `floor` 跑完整 15 波：

| 策略 | 目标 |
|---|---|
| naive（只齿轮、不升级、提前开波） | 第 8–12 波失败；不能通关 |
| balanced（按波次建四塔、适度升级） | 通关，剩 4–6 命；金币不溢出 |
| expert（克制选塔、优先升级、控制开波） | 通关，剩 8–10 命 |
| endless（balanced 继续） | 20–24 波 |

另外：

- 一波最长不超过 55 秒（1×），总时长 8–12 分钟。
- 前 3 波不能无聊：第 1 波 8 只，第二波有快兵；第 5 波 Boss 要有存在感。
- 不允许“只建一种塔”成为最优；三种策略的存活波数差 ≥ 2。
- 金币曲线：前 5 波紧，6–10 波能升级，10 波后能补塔；不能出现“钱多到随便建”。
- 每波漏 0–2 只是常态，Boss 波允许 1–3。

调参时优先改 `00-config.js` 的 HP/速度/价格/波次，不改引擎规则；每次改完跑平衡测试并记录原因。

## 7. 测试与验收

- `node tools/bundle-app.mjs registry/apps/clockwork`
- `node tools/check-app.mjs registry/apps/clockwork`
- `node tools/build-index.mjs`（index.json 与 released/updated 日期）
- `node --test tests/clockwork-*.test.mjs` 全过
- `node --test`（至少 app 相关；完整套件在干净环境跑）
- `tests/e2e.test.mjs` 包含新 app 的启动；`tests/e2e-clockwork.test.mjs`：
  - 331×359、348×323、386×606 三种舞台，画布盖满、无纸边、HUD 不裁切；
  - 标题 → 新的一局 → 建塔 → 开波 → 暂停 → 存档 → 回标题 → 继续；
  - 每个画布像素只有四色；
  - 点槽/卡片/钟面能操作。
- 性能：331×359 上 60 fps；SELECT 显示帧时间（开发用）≤ 12 ms on iPhone SE（真机由业主测）。
- 商店规则：单文件 ≤ 512 KB，无外部请求，无 eval，无 emoji，manifest 权限 `[]`，`buttons: true`。

## 8. 实施顺序与 subagent 分工

### 8.1 轮次

1. **Engine**（一个 subagent）：`00-config.js` + `10-rules.js` + 规则/平衡测试。只写引擎和配置；不写 index/art/UI。
2. **Presentation**（一个 subagent）：`20-art.js` + `21-art-pack.js` + `30-ui.js` + `40-audio.js` + `41-music.js` + `50-game.js` + `index.html` + `manifest.json` + `README.md`；接引擎；先跑通一局，再做演出。
3. **Reviewer**（独立 subagent，不改代码）：读 diff、跑测试/模拟、截图、检查 UI.md/SPEC/数值/美术契约；输出按严重度编号的问题。
4. **Fix**（回到对应 implementer 的 session）：逐条修；修完再跑测试。
5. **Final review**（同一 reviewer）：只确认问题关闭；有新问题继续打回。
6. Coordinator：bundle、build-index、check-app、完整测试、截图、commit、rebase、push、PR。

### 8.2 文件 ownership（避免冲突）

- Engine agent 只碰 `00-config.js`、`10-rules.js`、`tests/clockwork-rules.test.mjs`、`tests/clockwork-balance.test.mjs`。
- Presentation agent 只碰 `index.html`、`manifest.json`、`20-art.js`、`21-art-pack.js`、`30-ui.js`、`40-audio.js`、`41-music.js`、`50-game.js`、`README.md`、`tests/clockwork-art.test.mjs`、`tests/e2e-clockwork.test.mjs`。
- 需要跨边界修改时先报告，不直接改。
- 不 commit、不 push、不改 runtime/SDK/其他 app。

### 8.3 审查清单

- 数值：三种策略的波数/余命是否在 §6 区间；有没有“只建一种塔”通关。
- 手感：命中闪、金币、抖动、Boss 技能 telegraph、慢动作、钟面反馈是否都在。
- 可替换美术：换 `21-art-pack.js` 是否能不改代码换皮；锚点/帧/键是否完整；`?artcheck` 是否可用。
- 触屏：331×359 和 348×323 的槽命中、卡片、面板、开波、倍速。
- 存档：波中暂停/继续、坏档、新版本档、无尽记录。
- 声音：是否超 20/s、是否刺耳、音乐是否原创。
- 规则：无软锁、金币不为负、塔不叠、波次可重开、无尽可结束。
- UI.md：标题、暂停、结算、提示、四色、无 emoji、无 HTML 覆盖层（标题 canvas 除外）。
- 性能：实体上限、静态地板、帧时间。

## 9. PR

- rebase 到最新 `origin/main`；不 push main。
- 分支 `tower-defense-research`（沿用）→ PR 标题 `发条塔 / Clockwork: a four-tone clocktower tower defense`。
- PR 描述：玩法、数值目标/实测、截图（331×359、386×606、Boss/群怪）、性能、美术替换契约、测试命令、未做（更多地图）。
- 截图放 `docs/images/` 还是 PR 附件？repo 规则：不能附件就写进 PR 描述并留在仓库外；可以放 `docs/design/` 的 3 张研究图已经在了。最终游戏截图可放 `docs/design/clockwork-*.png`（覆盖研究图或新增 `clockwork-play-*.png`）。
- 不合并；留给业主 review。
