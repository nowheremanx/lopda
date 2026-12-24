# 设计草稿：英语·旅游篇（english-travel）和共享学习库 lo-learn

状态：草稿，2026-11-30，基于 main `6280c98`（runtime 1.8.4，kana-cards 2.0.0）。owner 2026-11-30 批准了学习系列计划
（project files `education/plan.md` v1-v1.2）：先做英语给中文用户，按"篇"分 app，旅游篇第一个，6 单元 24 课；
每课是一场可玩的小场景（像视觉小说），不是背单词。**不改 runtime，不改 SPEC，不动 kana-cards。**

## 0. 范围

| 做（这一轮） | 不做 |
|---|---|
| `sdk/lo-learn.js` 0.1.0：从 kana 2.0 的 src 抽出来、去掉假名，再加场景课的三种画面 | 改 kana-cards（它继续用自己的副本；换库是以后的 P5，要求画面不变） |
| `tools/learn-course.mjs`：课程 JSON + 四色场景图 → app 的 `src/course-data.js`，带检查 | 自动生成对话（对话我们自己写，工具只检查） |
| `registry/apps/english-travel` 1.0.0：先放单元 4「吃」4 课试玩，再补其余 5 单元；场景用代码画，带小动画 | 打字输入、语音识别、考级语法、生词本联动（以后再说） |
| 随身短语本：学过的词句按单元列出，点一下听 | 联网、AI 线（app 不能用 AI 线，SPEC 决定） |

## 0.1 整门课是一趟纽约之旅（owner 2026-11-30）

旅游篇 = 带用户去纽约玩一趟：落地 JFK、坐地铁和黄色出租车、住酒店、咖啡店、diner、街边餐车和披萨店、逛街、遇到麻烦。
场景、价格（$，含纽约的销售税）、小费习惯都按纽约来写，让用户提前"经历"一遍真会遇到的事；英国说法只在小知识里顺带提。
只用真实存在的公共事物（JFK、地铁、黄色出租车、销售税），不用商家的名字和商标。

## 1. app 长什么样

全屏、手指优先（同 kana 2.0，`"buttons": false`），一张画布，四色，lopix12。最小屏 331×359 → LCD 165×179（3 倍）。

| 画面 | 内容 |
|---|---|
| 标题 | lo-title card 布局，owner 出的封面图；两个键并排：**学习** / **短语本**（同 kana 首页的做法） |
| 路线 | 同 kana 的路线页：单元牌子 + 每课一块石头，底栏今日目标、连续天数、复习键（有到期的词句才亮） |
| 场景课 | 见第 3 节：先演一遍对话（轮到你时做选择），再做 6-8 道围着这段对话的题，最后一张"剧照"卡 |
| 单元小关 | 单元最后一块石头：四课的词句混成 10 道题，答错的那题最后再问一次；过关得单元徽章 |
| 短语本 | 学过的课的词句，按单元分组，一行英文一行中文，点一行听（`PAD.say`），手指滚动，无滚动条 |
| 复习 | 到期的词句（不是单词）出 6-10 道题，题型同场景课 |

## 2. 课程数据（作者写的 JSON，工具检查后生成 `src/course-data.js`）

一课一个文件 `registry/apps/english-travel/course/u4-1.json`，场景是代码，在 `src/scenes.js`（第 6 节）。

```json
{
  "id": "u4-1",
  "unit": 4,
  "title": { "zh": "咖啡店点单", "en": "Ordering coffee" },
  "scene": "cafe",
  "cast": { "barista": { "zh": "店员", "en": "Barista" } },
  "lines": [
    { "who": "barista", "en": "Hi, what can I get you?", "zh": "你好，想要点什么？" },
    { "who": "you", "en": "Can I get a medium latte, please?", "zh": "请给我一杯中杯拿铁。",
      "gap": ["medium"],
      "wrong": [
        { "en": "I'd like a pizza, please.", "oops": { "who": "barista", "en": "Sorry, this is a coffee shop!", "zh": "抱歉，我们这儿是咖啡店！" } }
      ] }
  ],
  "phrases": [ { "en": "Can I get ..., please?", "zh": "请给我……", "line": 1 } ],
  "teach": [ { "en": "latte", "zh": "拿铁" }, { "en": "medium", "zh": "中杯" }, { "en": "to go", "zh": "带走" } ],
  "tip": { "zh": "……", "en": "……", "src": "https://…" },
  "drill": [ { "type": "meaning", "line": 0 }, { "type": "order", "line": 1 }, { "type": "fill", "line": 1 } ],
  "extra": ["latte"]
}
```

- `who: "you"` 是学习者的台词。带 `wrong` 的台词在演的时候变成选择题：正确的那句 + `wrong` 里的 1-2 句，顺序打乱。
  **错的选项要一眼看得出是错的**（答非所问、意思明显不对），不能是"意思对、只是不地道"（owner 2026-11-30：点冰咖啡被判错，让人困惑）。
  选错 → 先演 `oops`（场景里的小后果），再给出正确说法，再选一次。不扣命，不计分，只记"这句错过"。
- 规则（owner 2026-12-01）：**学习者的每一句都是选择**，不会被代表说出来。它要么是 `wrong` 的选择题，要么是 `alts` 分支，
  要么是 `free` 自由屏；三者都没有的 `"who": "you"` 台词会被工具拒绝（"every line the learner says is a choice: add wrong ones or alts"）。

  | 字段 | 位置 | 意思 |
  |---|---|---|
  | `pick` | 分支台词 | 选完写进单元小本子的键，按课取名（`latte-temp`、`latte-where`、`meal-where`），不会和 4-2 的 `drink` / `starter` / `main` / `dessert` 相撞 |
  | `value` | 分支台词和每个 alt | 这一句写进去的值；台词自己的 `value` 是第一个（教的那句），所有值互不相同 |
  | `alts` | 分支台词 | 另外 1 句以上同样正确的说法，每句 `{en, zh, value}`；它们不是词句，没有 id，但英文照常过常用词、字宽和两行限制 |
  | `if` | 任何台词、上菜 `show` 的每一项 | `{pick: value}`：小本子是这个值时，这句才演 / 这盘菜才上。`pick` 必须是本课靠前某句写的，值必须是那个分支的一个值 |

  分支台词自己的 `en` / `zh` 仍是教的那句（词句、挖空、练习继续用它）。演的时候，台词 + `alts` + `wrong` 一起打乱；
  **任何一句对的都往下走**，学习者这句显示选中的英文和中文，`picks[pick] = value`（和菜单一样存），选错的照旧演 `oops` 再选。
  小本子里没有这个 `pick` 时，按它第一个 `value`（教的那句）算，所以旧存档照样能演。
- `free`：自由选择，没有对错（owner 2026-11-30：小费屏、真点菜的菜单）。`{"who": "you", "free": "tip", "en": "...", "zh": "...", "options": [{"label": "$1", "react": {"who": "barista", "en": "Thanks! Have a nice day!", "zh": "..."}, "act": "smile"}]}`。
  `free` 的名字决定画法：`tip` 是面朝你的平板，`menu` 是盖在场景下半部的菜单卡（选项带 `say` 模板和 `act`）。
  你的选择存进这一单元的小本子（`picks`），后面的课可以用（结账的账单、小费按总价算）。
  选项字段：`label`（键上的字）、`react`（对方的反应）、`act`、`item`（填进 `say` 模板的 {item}）、`say`（这一项自己的整句）、
  `more`（下一层选项，例如 Custom tip）、`then`（选了这一项才插进来的台词，例如点了牛排才问熟度）。单元 4 的四课 JSON 在分支的 `.briefs/course/`。选哪个就演对应的 `react`，然后继续，不计入练习和复习。
- `gap`：挖空填词用的词（一句最多两个），题库里另放 2 个干扰词（工具从同课其他词里挑）。
- `scene` 台词：`{"who": "scene", "act": "serve", "show": ["drink", "starter", "main"]}` 是"上菜"这一下，不是谁说的话：
  没有 `en` / `zh`，只有画面和桌上的菜。`show` 每项要么是一个小本子的键（`drink` / `starter` / `main` / `dessert`，
  学习者在菜单里点的那道；点了"不用了"就没有这一项），要么是一个具体的菜 `{"item": "cheeseburger", "if": {...}}`（4-4 这种没有菜单的课；
  `if` 让这一项只在某个分支上出现，例如 here 的托盘或 togo 的纸袋）。
  菜名必须是 `src/scenes.js` 里 `Scenes.dishes` 的键；小本子的键必须由本课或同单元靠前的某一课的自由选择（带 `item` 的选项）
  真的能填上（4-2 点的菜在 4-3 的账单上，是因为 4-3 在后面）。工具检查：`act` 是 `"serve"`、`show` 列出 1-8 项（同一分支上一次最多 4 样）、键合法、菜有画法、
  键有出处、`if` 指向本课靠前的分支、指向它的 `drill` / `phrases` 报错；`act: "serve"` 只能出现在 `who: "scene"` 的一句上（普通台词和选项上都不行）；
  它算一句台词（多一次点，仍在 4-20 内）。
- `phrases`：这一课收进短语本的词句，`line` 指向对话里的出处。复习的单位是词句，id = `<课 id>.<序号>`，永不重用。
- `tip`：一条文化/用语小知识，只写事实，用自己的话，**必须有 `src` 链接**。
- `teach`：课前热身（owner 2026-11-30：零基础的人不能一进来就演对话）。3-6 个本课关键词或短语，按教的顺序；
  每个先一张词卡（英文、中文、读一遍），最后一个连线题，然后才进场景。重学已学完的课时第一张卡上有"跳过"。
  工具检查：3-6 项，每个词都在本课出现过，常用词规则同上。
- `extra`：允许超出常用词表的词（latte、cappuccino 这种专有的），一课最多 4 个。

工具 `node tools/learn-course.mjs registry/apps/english-travel` 做的检查（任何一条不过就失败，不写文件）：

| 检查 | 规则 |
|---|---|
| 结构 | 字段齐全、id 唯一、`line` / `who` 指向存在的东西、每课 4-20 句台词（自由选择一句、上菜的一句都算）、1-4 个词句 |
| 选择 | 每个 `who: "you"` 的台词都是选择题（`wrong`）、分支（`alts` + `pick` + `value`）或自由屏（`free`）；`alts` 要有 `pick`、台词和每个 alt 都有 `value`（互不相同）、每个 alt 有 `en` / `zh`，英文走常用词、字形和两行限制 |
| 分支 | 台词和 `show` 的每一项都可以有 `if`（`{pick: value}`）：`pick` 必须是本课靠前某句分支写的，值必须是那个分支的一个值 |
| 上菜 | `who: "scene"` 的一句只能 `act: "serve"`，`show` 列出 1-8 项（同一分支上一次最多 4 样）：小本子的键（须由本课或同单元靠前的自由选择里带 `item` 的选项填得上）或 `{"item": 画过的菜, "if"?: 分支}`，不重复，没有 `en`/`zh`；`act: "serve"` 只许出现在这种句子上；没有 `drill` / `phrases` 指向它 |
| 常用词 | 英文每个词（小写、去掉 's / n't）在 ECDICT 词表（`runtime/vendor/ecdict/ecdict.words.gz`）前 5000 个里，或在本课 `extra` 里 |
| 字形 | 所有文字的每个字符都在 `sdk/fonts/lopix12.json` 里（现在没有 £ € ¢ 和 –，所以价格写 $，破折号不用） |
| 长度 | 一句英文 ≤ 60 字符，中文 ≤ 24 字；选项 ≤ 40 字符（最小屏两行放得下） |
| 来源 | 每课 `tip.src` 是 https 链接 |
| 场景 | `scene` 在 `src/scenes.js` 的 `Scenes` 里（工具在 `node:vm` 里载入它），每个 `act` 在那个场景的 `acts` 里；`course/cover.png` 若有，160×160 且只有四个色值 |

输出：`src/course-data.js`（`var COURSE = {...}`），以及打在终端上的一张报告
（每课词数、超出 2000 常用词的词、句长最大值），方便 Claude 审稿。工具是 Node ESM、无依赖，PNG 用 `node:zlib` 解。

## 3. 场景课怎么玩（一课约 3 分钟）

1. **演**：场景图在上（160×96；最小屏从中间裁到 160×72），下面是台词框：说话人名字牌 + 英文 + 一行小字中文。
   点一下下一句；店员的台词自动读一遍（手机有英文语音时，`PAD.say`，间隔 ≥ 1 秒）；台词框右上角的小喇叭再听一次。
   轮到你：台词框换成"你说："+ 2-3 个选项键。选对 → 这句成为你的台词，继续；选错 → 演 `oops` → 显示正确说法 → 再选。
   **上菜**（owner 2026-11-30：点完菜直接跳到"吃得还好吗"很突兀）：主菜点完（4-2 在第 8、9 句之间）或点的东西到手时
   （4-4 叫号之后、4-1 递咖啡之后），整屏换成俯视的桌面特写：格子桌布 / 托盘 / 台面上，菜一样一样放上来（约 3 秒），
   然后停住等。每样菜画得很大（36-50 px 宽），看得清是什么。4-1 的台面是木色的：两块板、一两条缝、一张折好的餐巾，
   上面一杯带杯套、盖子和热气的纸杯（owner 2026-11-30：原来的条纹台面里，杯子只有一个小方块）。
   每样菜都能点：点一下 → 旁边一张小标签写英文 / 中文（"cheeseburger / 芝士汉堡"），英文读一遍；
   方向键在菜之间移动，A 看名字。右下角"继续"（或 START）才走下一句，B / 左上角的叉和别处一样是退出对话框。
2. **练**：6-7 道题，都是这段对话里的句子。练习不出"你下一句怎么说"——选台词是演的部分的事：

   | 题型 | 画面 | 来自 |
   |---|---|---|
   | meaning | 听/看店员一句，3 个中文意思选一个 | kana 的 pick，选项变成多行文字键 |
   | english | 看一句中文，3 句同一课的英文里选一句；答对后把这句英文读一遍 | kana 的 pick；错的两句也是这一课的句子，英文和中文都和题目不同、彼此也不同（两句都叫"热的。"的，只能留一句当错项），所以只有一句对 |
   | fill | 你的一句，挖掉 1-2 个词，下面 4 个词块 | 新：句子里的空格 + 词块 |
   | order | 把打乱的词块拼回这句话 | kana 的 build，词块按词宽 |
   | listen | 听一个词，4 个词里选 | kana 的 pick（listen） |

   错题在本课最后再出一遍（同 kana 的 `again`）。`reply`（选你下一句怎么说）只为老存档留在注册表里，新 `drill` 里写它会被
   工具拒绝并提示用 `english`；旧文件的 `reply` 项由 app 当成同一行的 `english` 出题。每天的复习出 meaning / english /
   fill / order 四种。
3. **剧照**：场景图做成一张卡（同 kana 完成页的 stat + week，再加图），写"学会 N 个词句"，这些词句进短语本，进复习盒子。
   图取这一课最后一个"房间"动作（上菜那一下的近景不算），所以看到的是人，不是盘子的特写。

## 4. `sdk/lo-learn.js` 0.1.0

一个文件，一个全局 `LoLearn`，ES5，无 DOM 之外的依赖，按 lo-title 的方式发布：app 里留空的
`<script data-lo-learn="0.1.0"></script>`，`tools/bundle-app.mjs` 填进去，`sdk/lo-learn.versions.json` 记每个版本的哈希，
`tools/check-app.mjs` 只认发布过的副本。字体照旧由 lo-title 的 font 块提供（`LoTitle.fontData()`）。

| 模块 | 来自 kana-cards/src | 改动 |
|---|---|---|
| `LoLearn.srs` | srs.js | 盒子的键从假名下标变成任意字符串 id；`{id: [box, dueDay]}`；dayKey / addDays / dueList / applyAnswer / streakAfter / liveStreak；不带 kana 的迁移函数 |
| `LoLearn.progress` | lesson.js 的后半 | 完成的课（字符串 id）、今日目标、14 天日志、一周格子；`next(order, done)` / `open(...)` 吃课的顺序表 |
| `LoLearn.ex` | exercises.js 的框架 | `shuffle(list, rng)`、`rng(seed)`（种子随机）、`register(type, {make, check, scored})`、`make` / `check` |
| `LoLearn.ui` | learn-ui.js | 原样，加：`wrap(str, w, s)`（英文按词、中文按字断行，返回行数组）、`image(x, y, img, crop)`（画 2 bit 的图）、`bubble(r, name, lines)` |
| `LoLearn.views` | learn-views.js | intro / pick / match / build / done / path 去掉假名字样；pick 和 build 支持多行文字键和按词宽的词块；新加 `scene`（图 + 台词框 / 选项）、`reply`、`fill` |

每个画面函数照旧：吃一个普通的模型对象，画整屏，返回 `[{id, r}]`，点击（`hit`）和键（`nav`）都走它。
`tests/lo-learn.test.mjs` 在 `node:vm` 里跑纯函数（srs、progress、ex、wrap）和画面（假 canvas，比较 targets 和几个像素，
**不 deepEqual 整个像素数组**）。

## 5. 单元 4「吃」：四课内容（Claude 初稿，待 DeepSeek 挑"不地道"、owner 看中文）

纽约场景（价格用 $），英国说法放在小知识里。小知识的链接是查到的页面，正式进 JSON 前再打开核对一次。

### 4-1 咖啡店点单（scene: cafe）

| 谁 | 英文 | 中文 |
|---|---|---|
| 店员 | Hi, what can I get you? | 你好，想要点什么？ |
| 你 | Can I get a medium latte, please? | 请给我一杯中杯拿铁。 |
| 店员 | Hot or iced? | 热的还是冰的？ |
| 你 | Hot, please. | 热的，谢谢。 |
| 店员 | For here or to go? | 在这儿喝还是带走？ |
| 你 | To go, please. | 带走。 |
| 店员 | Can I get a name for that? | 请问怎么称呼？（写在杯子上） |
| 你 | It's Lin. | 叫我 Lin。 |
| 店员 | That's $4.50. | 一共 4.5 美元。 |
| 你 | Can I pay by card? | 可以刷卡吗？ |

- 选择（错句 → 小后果）：
  - "Can I get a medium latte?" ← "I want big cold coffee." → 店员："One extra large iced coffee, coming up!"（一杯超大杯冰咖啡，马上好！）
  - "To go, please." ← "Go, please." → 店员："Uh... you want to leave?"（呃……你要走了？）
  - "It's Lin." ← "I'm fine, thank you." → 店员："Great! And your name is...?"（好呀！那你叫什么？）
- **小费屏（owner 2026-11-30，有点讽刺现在的小费风气）**：付款时店员把平板转过来，屏上 "Add a tip?"，咖啡 $4.50，
  小费键两列排（$1 / $2 / $3 / Custom tip / No tip；每键上行标签、下行金额，键高 30 像素，小屏上平板图先让位，
  "Custom tip" 和 "15% / $4.65" 都不截断），真的可以点：

  | 你点 | 店员的反应 |
  |---|---|
  | No tip | 照样热情："No problem! Have a nice day!"（没关系！祝你愉快！） |
  | $1 | "Thanks! Have a nice day!" |
  | $2 / $3 | "Aw, thank you so much!"（哇，太谢谢了！）眼睛笑成弯弯 |
  | Custom tip | 平板换成 $5 / $10 / $20：$5 "Wow, thanks!"；$10 / $20 "Oh my gosh! You're the best!"（天哪！你最好了！），头顶冒小星星 |

  这一步没有对错，不进练习。小知识里顺带说一句：柜台点单的小费是自愿的。
- 词句：Can I get ..., please? · For here or to go? · To go, please. · Can I pay by card?
- 小知识：美国说 to go / takeout，英国常说 take away，店员会问 "Eat in or take away?"。
  来源：https://www.oxfordlearnersdictionaries.com/definition/english/takeaway
- extra：latte, iced
- 题：meaning ×2（0, 4）· english ×2（4, 6）· fill（1: medium）· order（9）· listen（"card"）
- 上菜：店员递过咖啡以后，柜台上就放着这杯拿铁（第 13 句）：点一下看 "latte / 拿铁"，再继续 "Thanks!"。

### 4-2 餐厅点餐（scene: diner）：真的点一顿饭（owner 2026-11-30）

领位和入座照旧是选择题（有对错）；点菜部分是可以真点的菜单（`free: "menu"`）：一张菜单卡盖在场景下半部，每道 3 样，
点哪样，你的台词就是那样（"I'll have the {item}, please."），点完桌上就摆上那道菜（场景的 act）。没有对错，句型和菜名进练习。

| 谁 | 英文 | 中文 |
|---|---|---|
| 领位 | Hi! How many? | 你好！几位？ |
| 你 | Two, please. | 两位。 |
| 领位 | Right this way. Here are your menus. | 这边请。这是菜单。 |
| 服务员 | Hi, I'm Sam. Can I get you something to drink? | 你好，我是 Sam。先喝点什么？ |
| 你（菜单：饮料） | Lemonade / Iced tea / Just water | 柠檬水 / 冰红茶 / 白水就好 |
| 服务员 | Would you like a starter? | 要来个前菜吗？ |
| 你（菜单：前菜） | Soup of the day / Garlic bread / No, thanks | 例汤 / 蒜香面包 / 不用了 |
| 服务员 | And for your main? | 主菜呢？ |
| 你（菜单：主菜） | Chicken salad / Burger / Steak | 鸡肉沙拉 / 汉堡 / 牛排 |
| 服务员（点了牛排才有） | How would you like your steak? | 牛排要几分熟？ |
| 你（菜单：熟度） | Medium rare / Medium / Well done | 三分熟 / 五分熟 / 全熟 |
| 服务员（上菜后） | How is everything? | 吃得还好吗？ |
| 你 | It's great, thanks. | 很好吃，谢谢。 |
| 服务员 | Did you save room for dessert? | 还吃得下甜点吗？ |
| 你（菜单：甜点） | Apple pie / Ice cream / I'm full, thanks | 苹果派 / 冰淇淋 / 吃饱了，谢谢 |

- 选择（有对错）：
  - "Two, please." ← "I am two." → 领位："You are... two years old?"（你……两岁？）
  - "It's great, thanks." ← "Yes, everything." → 服务员："...All of it? Okay!"（全部……？好吧！）
- 你点的东西会记住：下一课结账时账单上就是你点的那几样，总价跟着变，小费屏的百分比也按它算。
- 词句：Two, please. · Can I get you something to drink? · I'll have the ..., please. · How would you like your steak? · I'm full, thanks.
- 小知识：美国菜单上前菜多叫 appetizer，英国叫 starter；牛排熟度常用 rare / medium rare / medium / well done。
  在英国有酒牌的餐厅和酒吧，要自来水（tap water）店家必须免费给。
  来源：https://www.oxfordlearnersdictionaries.com/definition/english/appetizer 、
  https://www.islington.gov.uk/business/licences-permits-registration/alcohol-and-entertainment-licences/premises-licences-for-alcohol-entertainment-and-late-night-refreshment/mandatory-conditions
- extra：lemonade, appetizer, burger（工具查出的其他超纲词再定）
- 题：meaning ×2（3, 12）· english ×2（0, 10）· order（12）· listen（"dessert"）
- 上菜：主菜点完（第 8、9 句之间），服务员把饮料、前菜、主菜一样一样放下（约 3 秒），停了等你点：
  每样一个英文 / 中文小标签；"继续"之后才是 "How is everything?"。桌上没有点的那几样（例如前菜点了"不用了"）就不摆。

### 4-3 结账和小费（scene: diner，同一张图的另一时刻可复用）

| 谁 | 英文 | 中文 |
|---|---|---|
| 你 | Excuse me, can we get the check, please? | 你好，麻烦结账。 |
| 服务员 | Sure. Here you go. | 好的，给您。 |
| 你 | Can I pay by card? | 可以刷卡吗？ |
| 服务员 | Of course. | 当然。 |
| 服务员 | Would you like to add a tip? | 要加小费吗？ |
| 你 | Yes, twenty percent. | 加，百分之二十。 |
| 服务员 | Do you need a receipt? | 要小票吗？ |
| 你 | Yes, please. Thank you! | 要，谢谢！ |

- 选择：
  - "Can we get the check, please?" ← "Money, please." → 服务员："You want me to give you money?"（你要我给你钱？）
  - "Yes, please." ← "Yes, I receipt." → 服务员笑："Okay... here's your receipt."（好吧……这是小票。）
- 账单上是上一课你点的那几样。刷卡机上同样是可以点的小费屏（`free: "tip"`）：15% / 18% / 20% / Custom tip / No tip，
  服务员的态度跟着变（owner 2026-11-30）：

  | 你点 | 服务员 |
  |---|---|
  | No tip | 笑容僵住，停一拍："...Okay. Have a good night."（……好吧，晚安。） |
  | 15% | 嘴角往下："Thanks."（谢谢。）就一个词 |
  | 18% | 普通："Thank you, have a good night!" |
  | 20% | 非常好："Thank you so much! Come back soon!"（太感谢了！常来！） |
  | Custom tip（25% / 30%） | 双手合十："You're amazing! Dessert's on me next time!"（你太好了！下次甜点我请！） |

  小知识讲清楚：美国坐下吃饭的餐厅，小费是常规（15-20%），和咖啡柜台不一样。
- 账单上有一行 Tax：纽约市的销售税是 8.875%，菜单上的价格不含税，结账才加上。
  来源：https://www.nyc.gov/site/finance/business/business-nys-sales-tax.page
- 词句：Can we get the check, please? · Here you go. · Do you need a receipt?
- 小知识：美国有人坐下点菜、服务员上菜的餐厅，小费一般是税前 15-20%；英国说 bill 不说 check，账单上常已经加了服务费（service charge），看清楚再给。
  来源：https://emilypost.com/advice/general-tipping-guide 、https://www.which.co.uk/news/article/tipping-do-you-know-where-your-money-really-goes-aPE9G4P9jaoA
- extra：receipt, tip（tip 应在 5000 内，以工具为准）
- 题：meaning ×2（5, 3）· english ×2（1, 5）· fill（0: check）· order（0）· listen（"receipt"）

### 4-4 快餐店（scene: burger）：柜台点餐，没有小费屏（owner 2026-11-30）

| 谁 | 英文 | 中文 |
|---|---|---|
| 店员 | Hi, what can I get for you? | 你好，要点什么？ |
| 你 | Can I get a cheeseburger meal? | 我要一个芝士汉堡套餐。 |
| 店员 | What would you like to drink? | 喝什么？ |
| 你 | An iced tea, please. | 冰红茶，谢谢。 |
| 店员 | For here or to go? | 在这儿吃还是带走？ |
| 你 | For here. | 在这儿吃。 |
| 店员 | Is that everything? | 就这些吗？ |
| 你 | Yes, that's it. | 对，就这些。 |
| 店员 | Number fifty-two! | 52 号！ |
| 你 | That's me. Thanks! | 是我，谢谢！ |

- 选择：
  - "An iced tea, please." ← "Tea ice." → 店员端来一杯冰块："Uh... just ice?"（呃……只要冰？）
  - "That's me." ← "I am fifty-two." → 店员："You look great for fifty-two!"（52 岁？您保养得真好！）
- 词句：What would you like to drink? · For here. · That's it. · That's me.
- 小知识：英国说 chips，美国说 fries；美国的 chips 是英国的 crisps（薯片）。
  来源：https://www.oxfordlearnersdictionaries.com/definition/english/chip_1
- extra：cheeseburger, iced
- 题：meaning ×2（2, 6）· english ×2（4, 8）· fill（1: iced）· order（1）· listen（"meal"）
- 上菜：叫号（第 8 句）之后托盘端上来：芝士汉堡、薯条、冰红茶，点一样看名字，再继续 "That's me. Thanks!"。

### 单元 4 小关：四课的词句混在一起考（owner 2026-11-30：拼两段戏不成故事）

路线上的第 5 块石头不是把几段场景拼起来（咖啡店接着餐厅账单，讲不通），而是一场**单元测验**：
先一张卡"单元测验 / Unit quiz"（一行"四课的词句混在一起考 / Phrases from all four lessons"，没有三段的那一行），
然后 10 道题（种子随开始时间，同一种子同一份卷）：四课的词句轮流抽，每课都考到；题型用练习/复习那四种
（english / meaning / fill / order，各至少一道），都从词句的出处那一句出；答错的那题在这一轮最后再问一次；
不演场景、不显示中文、没有小费屏和账单。过关得单元徽章（答对 N/M、连续天数，路线上的单元牌变成墨色）。
`src/unittest.js` 只做"抽哪些词句、配哪种题"（纯函数）；答题、错题再问、徽章是 app 的事。

## 6. 图：场景用代码画，带小动画（owner 2026-11-30）

场景不用图片，用代码画：`registry/apps/english-travel/src/scenes.js`，一个全局 `Scenes`，每个场景一项：

```js
Scenes.cafe = { acts: ["machine", "hand", "counter", "serve"], draw: function (g, t, st) { ... }, spots: function (show, t) { ... } };
```

- `g` = `{W: 160, H: 96, buf: Uint8Array}`，四个色号 0-3；只用矩形、线、圆、抖动这几种笔（文件里自带）。
- `t` = 这一幕开始后的毫秒数，用来做循环的小动画：说话的人嘴一张一合、隔几秒眨眼、热气、灯闪、车开过。
- `st` = `{talk: 说话的人 id 或 null, act: 当前动作, show: 上菜时桌上的菜名数组}`。台词可以带 `"act": "hand"`，从这句起场景换成这个动作（店员递杯子），直到下一个 act。
- `serve`：上菜这一幕是一张特写：整幅 160×96 就是桌面（餐厅的格子桌布、快餐店的托盘、咖啡店的台面），
  菜一样一样落下（第 0、0.75、1.5、2.25 秒，落下时降低 6 px），汤和咖啡冒热气；3 秒后停住。
  每样菜 36-50 px 宽，画法在 `Scenes.dishes` 里（`{zh, w, h, hot?, draw(p, cx, base, t)}`，画在自己的 w×h 框里，
  框底中心在 `(cx, base)`）；1-3 样一排、4 样两排，框互不重叠、都在图内。
  `spots(show, t)` 给 app 每样已经放下的菜在哪里 `[{i, item, x, y, w, h}]`（160×96 图内），app 用这个框做点击区
  （已经在 22 LCD px 以上）。菜单上能点的每道菜（饮料、前菜、主菜、甜点，4-4 的套餐三样）都有画法。
- app 每帧把场景画进 160×96 的缓冲，交给 lo-learn 的 `scene` 画面当 `m.pic`（`{w, h, px}`）。lo-learn 不需要知道场景是画的还是图片。
- 样板：咖啡店（cafe，Claude 画，原型在 project files `education/english-travel/cafe.js`）、餐厅（diner）、快餐店（burger）由 Claude 画；
  后面单元的场景由 DeepSeek 照样板画，Claude 把关。人物在右半边，重要的东西在中间一条（最小屏上下各裁 12 px）。
- 封面（160×160，2 px 墨边，上方留标题）仍由 owner 在 ChatGPT 出，Claude 量化。

## 7. 分工和顺序

| 部分 | 谁 | 内容 | 不能动 |
|---|---|---|---|
| P1 | DeepSeek（Mac） | `sdk/lo-learn.js` 0.1.0 + versions.json + bundle-app / check-app / lo-game-lib 支持 `data-lo-learn` + `tests/lo-learn.test.mjs` | `registry/apps/kana-cards/**`、`runtime/**`、`SPEC.md`、`sdk/lo-game.js` / `lo-title.js` / `lo-3d.js` 和它们的 versions.json、其他 app |
| P2 | DeepSeek（Mac） | `tools/learn-course.mjs` + `tests/learn-course.test.mjs` | 同上，外加 `sdk/lo-learn.js`（P1 发布后只读） |
| P3a | Claude + DeepSeek 挑错 | 单元 4 的 JSON（第 5 节），DeepSeek 只挑不地道的句子，Claude 定稿 | — |
| P3b | DeepSeek（Mac） | `registry/apps/english-travel` 1.0.0：标题、路线、场景课、练习、剧照、短语本、复习；先用占位图 | 同 P1 |
| P3c | Claude | 画三个样板场景、量化 owner 的封面、真机尺寸试玩（331×359 和 390×844），iPhone 检查清单 | — |
| P4 | 同 P3 | 单元 1、2、3、5、6，每单元一批图 | — |

测试：每部分只跑自己的测试，Mac 上一律 `timeout 120 node --max-old-space-size=2048 --test <file>`；全套 `node --test` 交给 CI。
