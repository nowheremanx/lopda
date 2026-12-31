# 设计草稿：场景课程播放器 lo-course（从英语·旅游篇抽出来）

状态：草稿，2026-12-01，基于 main `965095b`（runtime 1.9.0，lo-learn 0.4.0，english-travel 1.2.0）。
owner 2026-12-01：做中文·旅游篇（CN Trip）之前，先把英语·旅游篇里只有它自己有的课程播放器抽进 SDK，
"以后不用到处 maintain"。中文课在这一轮之后另开 PR，设计见 `docs/design/chinese-travel.md`（后写）。

## 0. 范围

| 做 | 不做（这一轮） |
|---|---|
| 新库 `sdk/lo-course.js` 0.1.0：一个带版本的块 `data-lo-course`，规则同 lo-learn（versions.json 里原样和压缩两个哈希） | 改 `sdk/lo-learn.js`：它的字体、按钮、视图和 SRS 原样用。真有 bug 只修 bug，另记一笔 |
| 把 english-travel 的 play / drill / warmup / parts / coursemap / savedoc / unittest、app.js 的流程和画面、scenes.js 的画笔和小人搬进去 | 改 kana-cards（它不需要场景课，不带这个块） |
| english-travel 1.3.0 换用 lo-course：`src/` 只剩课程数据、场景、封面、文字表和纽约特有的东西（账单、税、小费、收据） | 改英语课的任何一个像素、任何一句话、存档格式或存档键 |
| 为下一门语言留口子：语言档案 `profile`（第 3 节），中文的拼音行和声调题以后加在口子上 | 中文课本身、拼音、声调题（下一轮） |
| bundle-app / check-app / lo-game-lib 认新块；tests/repo 的规则；`sdk/LO-COURSE.md`；decisions.md 新的一节 | runtime、SPEC、learn-course.mjs 的英语检查（课程 JSON 格式不变，`src/course-data.js` 要逐字节相同） |

为什么单独一个块，不塞进 lo-learn：lo-learn 是 kana 和以后所有学习 app 的底层（字体、按钮、SRS），场景课只是其中一种课。
塞进去，kana 每次打包都多背 3,000 多行用不到的代码；分开，kana 和 lo-learn 都不用动。lo-course 依赖 lo-learn
（和 lo-title 的字体块），check-app 要求三个块同时在。

## 1. 现在的代码在哪（main `965095b`）

| 文件 | 行数 | 去处 |
|---|---|---|
| `src/play.js` | 358 | `LoCourse.play`；价格、税、`bill` / `money` / `tipPctOf`、菜单的 `COURSE_OF` 留在 app（第 4 节的 `ext`） |
| `src/drill.js` | 509 | `LoCourse.drill`；分词、比较、"英文"题的字段名经过 `profile` |
| `src/warmup.js` | 110 | `LoCourse.warm` |
| `src/parts.js` | 43 | `LoCourse.parts` |
| `src/coursemap.js` | 105 | `LoCourse.map`；`optionSub` 里的小费钱数经过 `ext.money` |
| `src/savedoc.js` | 61 | `LoCourse.save`（存档 v1 不变） |
| `src/unittest.js` | 55 | `LoCourse.quiz` |
| `src/app.js` | 2224 | 画面、流程、声音、路线、短语本、复习、单元小关、剧照：`LoCourse.app(opts)`；纽约的东西（DEFAULT_PICKS、账单、收据、菜名标签的价格）经过 `ext`；文字表 TXT 留在 app 传进去 |
| `src/scenes.js` 的 `pen`、`person`、`restArm`、`reach`、`steam`、`stars`、`ellipse`、`serveBoxes/Place/Spots/Draw`、数字 | 约 150 | `LoCourse.art`；`Scenes.pen` 和 `Scenes.kit` 继续存在（指向 LoCourse.art），scenes-u1..u6 一行不改 |
| 其余 scenes、cover.js、course-data.js、course/*.json | | 留在 app |

## 2. 库的样子

```js
var LoCourse = (function () { var VERSION = "0.1.0"; ...
  return { VERSION, play, drill, warm, parts, map, save, quiz, art, app };
})();
```

- ES5，一个 IIFE，不碰 DOM 之外的东西，PAD 只在 `app` 里用（和现在的 app.js 一样）。
- 纯的部分（play、drill、warm、parts、map、save、quiz、art）和现在一样能在 `node:vm` 里跑，tests/english-travel.test.mjs
  改成读 `sdk/lo-course.js` 后断言一条不改。
- `LoCourse.app(opts)` 接管现在 app.js 的全部：画布、lo-title 首页、路线、课、短语本、复习、小关、保存、`LoLearn.leave`。

```js
LoCourse.app({
  key: "english-travel-state",          // PAD.save 的键，不变
  course: COURSE,                       // src/course-data.js
  trip: [{ n: 1, zh: "...", en: "..." }, ...],   // 现在 app.js 的 TRIP
  words: { zh: {...}, en: {...} },      // 现在 app.js 的 TXT，原样
  scenes: Scenes, cover: Cover,         // 场景和封面
  profile: LoCourse.profiles.en,        // 第 3 节
  ext: { ... }                          // 第 4 节，这门课独有的
});
```

## 3. 语言档案 profile：英语课的写死处变成一张表

英语课里"目标语言是英语、解释是中文"散在 drill、play、app 里。抽的时候收进一张表，英语那张的行为和现在完全一样：

| 字段 | 英语（`LoCourse.profiles.en`，现在的行为） | 中文以后会填的 |
|---|---|---|
| `target` / `gloss` | 句子里的目标语言字段 `"en"`、解释字段 `"zh"` | `"zh"` / `"en"` |
| `reading` | 无 | `"py"`（拼音行，画在汉字下面） |
| `words(text)` | 按空格分词（drill.js `wordsOf`） | 按作者写好的词界 |
| `norm(word)` / `textKey(text)` | 去标点、小写、弯引号变直（drill.js `norm`、`textKey`） | 去标点，不分大小写 |
| `join(tokens)` | 用空格连 | 不加空格 |
| `fits` | 排序题 ≤ 7 词、≤ 36 字符；中文提示 ≤ 12 字（drill.js `BUILD_*`） | 中文自己的上限 |
| `say` | `PAD.say(text, {lang: "en"})` | `{lang: "zh"}` |
| `first(text)` | play.js 第 102 行取第一个词当 pick 名 | 同 |

这一轮只做英语这张表，不写中文那张；但所有用到这些的地方都必须从 profile 读，不能再出现 `.en` / `.zh` 字面量去拿目标语言或解释。
UI 语言（`T.lang`、人物名的 zh/en）和目标语言是两回事，别混：`castName` 按 UI 语言取名字，不经过 profile。

## 4. ext：这门课独有的东西

英语课的纽约部分不进库，app 通过 `ext` 传进去。库只知道"有个钩子"，不知道美元、税和小费：

| 钩子 | 英语课里是什么 |
|---|---|
| `ext.pickKey(line)` | 菜单那一行存进笔记本的键（现在的 `COURSE_OF` + `courseOf`）；没有钩子时用 `line.pick` |
| `ext.defaultPicks` | `DEFAULT_PICKS`（饮料、前菜、主菜的默认值） |
| `ext.money(cents)`、`ext.bill(picks)`、`ext.tipPct(picks)` | `Play.money`、`Play.bill`、`Play.tipPctOf`，纽约 8.875% 销售税 |
| `ext.receipt` | app.js 的 `receiptOn / receiptData / drawReceipt` |
| `ext.dishLabel(item)` | 菜名标签上的字（现在的 `dishLabel`） |

判断标准：一段代码里出现价格、税、小费、收据、纽约或某道菜的名字，就留在 app 走 `ext`；别的都进库。
拿不准的列在 PR 描述里，由 Claude 审的时候定。

## 5. 怎么证明一个像素都没变

1. **课程数据逐字节相同**：`node tools/learn-course.mjs` 重新生成的 `src/course-data.js` 和 main 的一样。
2. **单元测试不改断言**：tests/english-travel.test.mjs、learn-course.test.mjs、lo-learn.test.mjs 只改读文件的路径。
3. **e2e 不改**：tests/e2e-english-travel.test.mjs 原样通过（它点的 target id 也不能变）。
4. **截图对比**：新工具 `tests/course-shots.mjs`，同 runtime-shots 的用法：
   `capture <repoRoot> <outDir>` 在 dev.html 里用固定时钟和固定随机数，把 english-travel 走一遍，每个画面截一张
   （首页、路线、热身卡、配对板、场景每种 kind：line / choice / oops / free 的小费和菜单 / serve、练习六种题、剧照、
   短语本、复习、单元小关、退出对话框），331×359 和 390×844 两种尺寸；`compare <dirA> <dirB>` 逐像素比。
   先在 main 的 worktree 抓一份，再在分支抓一份，必须全部相同。工具留在仓库里，以后中文课和 lo-course 每次升级都用它。
5. **存档**：用 main 版本存过档的 localStorage 塞给新版本，路线、短语本、复习的到期都一样（e2e 加一条）。

## 6. 分步（每步提交并推送，第一步后开草稿 PR）

| 步 | 内容 | 谁 |
|---|---|---|
| P0 | 这份设计；`tests/course-shots.mjs` 先在 main 上写好并抓基准图 | Claude 设计，opencode 写工具 |
| P1 | 纯模块进 `sdk/lo-course.js` + profile.en + ext 的 play/map 部分；打包工具、check-app、versions.json、repo 测试认新块；english-travel 删掉对应的 src 文件改用 LoCourse | opencode |
| P2 | `LoCourse.app`：app.js 的流程和画面进库，`src/app.js` 只剩配置、TXT、TRIP、ext；`LoCourse.art`，`Scenes.kit` 指过去 | opencode |
| P3 | 截图对比全同；`sdk/LO-COURSE.md`（给别的 agent 照着做一门新课：课程 JSON、场景、profile、ext、该跑哪些检查）；decisions.md 新一节；english-travel 版本 1.3.0，build-index | opencode 写，Claude 审 |

**不许改的（每份任务说明里都抄一遍）**：kana-cards 和 `sdk/lo-learn.js`；runtime/ 和 SPEC.md；english-travel 的
course/*.json、`src/course-data.js`、scenes-u*.js、cover.js、文字、存档键和存档格式、任何画面的像素、任何 target 的 id；
现有测试的断言。

## 7. 风险

- app.js 2,224 行，流程和纽约的东西缠在一起（剧照、上菜、收据），P2 是最容易出错的一步：先搬再分，别边搬边"改好"。
- 打包后的大小：english-travel 只是代码换了位置，压缩后应该差不多；check-app 打印的大小写进 PR。
- lo-course 以后每次改都要像 lo-learn 一样发新版本、加哈希、重新打包用到它的 app。
