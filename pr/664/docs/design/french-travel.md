# 设计草稿：法语·旅游篇（french-travel，FR Trip）

状态：草稿，2026-12-03，基于 main `32fc883`（runtime 1.9.0，lo-learn 0.5.3，lo-course 0.2.4，chinese-travel 1.0.0）。
目标：给第一次去法国玩的人预习，界面和解释跟手机语言走（中文或英文），和 EN Trip / CN Trip 一个样子。
先有零基础的 0 单元（发音、拼写怎么读、救命短语、谐音记忆），再 6 个场景单元。城市选巴黎。
owner 2026-12-04：他不懂法语，大纲按这份推荐的走，用 Navigo；先发 0.1 试用版，找网友核对后再标 1.0；法语课先于日语课发。
课程播放器用 SDK 的 lo-course，这门课只写数据、场景和封面；只有法语真缺的东西才动 SDK 和 runtime（第 3 节）。

## 0. 范围

| 做 | 不做 |
|---|---|
| `registry/apps/french-travel` 0.1.0（试用版，说明里写明）：先上 0 单元和 3 单元（吃），owner 试玩后补 1、2、4-6 单元；懂法语的网友核对过再标 1.0 | 改 EN Trip、CN Trip、五十音图的任何像素、文字、存档（截图对比证明） |
| `PAD.say` 加 `"fr"`（runtime 1.11.0，SPEC 6.5 只加不改） | 语音识别、打字输入、动词变位表、语法课 |
| lopix12 补法语字母（从上游 Fusion Pixel 取，同一份 OFL） | 魁北克、比利时法语（小知识里提一句） |
| `profiles.fr`，加在日语课那个共用的 lo-course 新版上（解释跟界面走，`gloss: "ui"`，日语课的线程做） | 自己再做一套"解释跟界面走" |
| learn-course 的法语检查：字形、长度、两份解释都在 | 用许可不清的词表或课本 |

## 1. app 长什么样

和 EN Trip 一样：标题（lo-title card，Learn / Phrasebook）、路线、热身（教卡 + 配对）、场景、练习、剧照、短语本、复习、单元小关。

**每句法语两行**：法语（大，lopix12）、解释（小，界面语言）。不加拼读行：法语是拉丁字母，读音靠声音和教卡上的谐音。
**解释跟界面走**：中文界面的人看中文解释、中文谐音（bonjour 像"蹦猪"）；英文界面的人看英文解释、英文谐音（"bohn-ZHOOR"）。
不加"解释用哪种语言"的开关（CLAUDE.md 设计规则：少一个决定）。代价是每句多存一份解释，见第 4 节的大小估算。

**谐音（hook）**：只给真正难的词，永远和声音一起出现。中文谐音照中国人熟悉的老梗写（merci 梅西、bonjour 蹦猪），
英文谐音用美式拼读（"mair-SEE"）。写不出自然的就不写。

## 2. 课程

一趟巴黎之旅：戴高乐机场落地、坐 RER 进城、住小旅馆、面包店和咖啡馆、坐地铁、逛市场、博物馆、遇到小麻烦。
钱用"euros"写在句子里（"deux euros"），价格数字用 `2,50 €`（lopix12 要补 €）。不用商家名字和商标（地铁卡 Navigo 是公共交通卡的名字，
算地名一类，拿不准见第 7 节）。

| 单元 | 课 | 场景 | 对照 EN Trip |
|---|---|---|---|
| 0 法语打底 | 0-1 Bonjour 先说：打招呼、谢谢、请 | 面包店门口 | 无 |
| | 0-2 怎么读：不发音的词尾、鼻音 on / an / in、u 和 ou、法语的 r | 塞纳河边的书摊 | |
| | 0-3 数字和价钱：un 到 dix、euros、C'est combien ? | 市场水果摊 | |
| | 0-4 救命八句 | 街角 | |
| 1 抵达 | 1-1 入境（护照、来玩一周）· 1-2 买去巴黎的车票（RER B）· 1-3 出租车去酒店（固定价） | 机场 | 1 Arrival |
| 2 酒店 | 2-1 入住（预订、名字、早餐含不含）· 2-2 前台（Wi-Fi、毛巾、电梯）· 2-3 退房、寄存行李 | | 3 Hotel |
| 3 吃 | 3-1 面包店：一根法棍、两个可颂 · 3-2 咖啡馆：一杯咖啡、一壶自来水 · 3-3 小馆点菜：套餐、几分熟 · 3-4 买单：服务费已含 | | 4 Eating |
| 4 出行 | 4-1 地铁：方向、换乘 · 4-2 问路：远吗、直走、左转 · 4-3 坐火车去凡尔赛 | | 2 Getting around |
| 5 买 | 5-1 市场：一公斤、尝一尝 · 5-2 买衣服：尺码、试衣间 · 5-3 纪念品和退税 | | 5 Shopping |
| 6 景点和麻烦 | 6-1 博物馆买票 · 6-2 药店 · 6-3 丢了手机 | | 6 Trouble |

0 单元每课仍是一个小场景（三四句对话），重心在教卡：
- 0-1 Bonjour 先说。法国人进店先说 bonjour，不说会被当成没礼貌：这是全课第一条小知识。教卡：bonjour（蹦猪 / bohn-ZHOOR）、
  merci（梅西 / mair-SEE）、s'il vous plaît（西尔伍普雷 / seel voo PLEH）、au revoir（欧赫瓦 / oh ruh-VWAHR）、oui、non。
- 0-2 拼写到读音的四条规矩，每条配一个旅途里真要说的词：词尾的辅音多半不读（Paris 读 "pa-ri"，不读 s）；
  on / an / in 是鼻音（pain 面包、vin 葡萄酒、bon 好）；u 嘴唇撅圆（rue 街）和 ou（où 哪里）不一样，说错就是另一个词；
  r 在喉咙里（merci 里的 r）。新题型不加，用现成的听力题"听一个词，选它"。
- 0-3 一到十、euros、C'est combien ?；小知识：法语里小数点是逗号（2,50 €）。
- 0-4 救命八句（初稿，待逐句审）：Excusez-moi · Je ne comprends pas · Vous parlez anglais ? · Où sont les toilettes ? ·
  L'addition, s'il vous plaît · C'est combien ? · Je cherche… · Aidez-moi ! 学完在短语本顶上。

3 单元和 EN Trip 的吃一一对照：咖啡（中杯、热冰）↔ 咖啡馆（un café 就是一小杯浓缩、un crème 带奶）；diner 点菜 ↔ 小馆的
套餐（entrée + plat + dessert）和牛排几分熟（saignant / à point / bien cuit），3-3 点的菜带进 3-4 的账单（同 EN Trip 4-2 → 4-3）；
小费 ↔ 服务费已含（"service compris"），多给几块零钱随意。

**内容来源**：对话我们自己写，不抄课本；每条文化小知识附官方或主流来源，写之前先查（2026-12-03 已查的）：

| 事实 | 来源 | 状态 |
|---|---|---|
| 机场到巴黎的车票 14 €（Paris Région-Aéroports），普通地铁票 2,55 €（2026 年起） | [IDFM](https://www.iledefrance-mobilites.fr/en/titres-et-tarifs/detail/ticket-paris-region-aeroports)、[IDFM 2026 fares](https://tzen4.iledefrance-mobilites.fr/en/tarifs-titre-de-transport-en-commun-2026) | 已查 |
| 纸票 2026 年停用，改用 Navigo Easy 卡（2 €）或手机 | [IDFM Navigo Easy](https://www.iledefrance-mobilites.fr/titres-et-tarifs/supports/passe-navigo-easy) | 已查；纸票停用日期各家说法不一，课里不写日期 |
| 机场出租车固定价：右岸 56 €，左岸 65 € | [service-public](https://www.service-public.gouv.fr/particuliers/actualites/A15396?lang=en) | 已查（2026 价） |
| 饭店价格已含服务费（"service compris"），小费随意 | [DGCCRF 小费](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pourboire) | 已查 |
| 自来水（carafe d'eau）免费 | [DGCCRF 饭店](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/restaurants-droits-et-obligations-des-professionnels) | 法律依据有争议，课里只说"可以要一壶自来水，通常不收钱" |
| 退税：欧盟外游客，同一家店买满 100 € 以上 | [法国海关 PABLO](https://www.douane.gouv.fr/en/fiche/tax-exemption-france-tourists-pablo) | 同一天还是三天内，官方两页说法不一：课里只说"买满 100 € 可以问 détaxe" |
| 药店绿十字、急救电话 112 / 15 | 待查 | |
| 博物馆周一 / 周二闭馆、预约时段 | 待查，可能不写具体馆名 | |

## 3. SDK 和 runtime 要加的（都是只加不改）

| 加什么 | 在哪 | 别的 app |
|---|---|---|
| `PAD.say(text, {lang: "fr"})`，`PAD.say.languages` 多一个 `"fr"`；speech.js 挑 fr-FR 的声音 | runtime 1.11.0，SPEC 6.5 | 像素不变；没有法语声音的手机照样退到"不方便听" |
| lopix12 补字：â ç ô œ û î ï ë É È Ê À Â Ç Ô Î Œ € « »（é è ê à ù ü ’ 已有） | `sdk/fonts/lopix12.json`，从上游 Fusion Pixel 12px 按原尺寸栅格化，同 OFL | 已有字形一个点都不动（逐字比对） |
| 解释跟界面走：`gloss: "ui"`、hook `{zh, en}`。日语课的线程做成一个小 PR 先合（docs/design/japanese-travel.md 第 3 节），这门课不另做 | lo-course 0.3.0 | 不写 "ui" 的行为不变 |
| `profiles.fr`（在上面那版之后）：target `fr`，gloss `"ui"`；按空格切词，问号叹号前的法语空格不算一块词；撇号算词的一部分（l'addition 是一块）；`say {lang: "fr"}`；hook 是 `{zh, en}`，按界面取 | lo-course 0.3.0 | EN Trip 48/48 截图相同，CN Trip 截图相同 |
| `fits`：排序题 7 块词、36 个字母；解释的长度按解释语言（中文 12 字、英文 40 字母） | lo-course | |

课程数据里一句是 `{who, fr, zh, en}`，库内部照旧把目标语言放进 `en`、解释放进 `zh`（LO-COURSE.md 已写明）。

## 4. 课程数据

`course/course.json` 写 `{"target": "fr", "gloss": ["zh", "en"]}`。一课一个 `course/u3-2.json`：

```json
{ "who": "you", "fr": "Un café, s'il vous plaît.", "zh": "一杯咖啡，谢谢。", "en": "A coffee, please.",
  "gap": ["café"],
  "wrong": [ { "fr": "Un cadeau, s'il vous plaît.", "zh": "一个礼物，谢谢。", "en": "A gift, please.",
               "oops": { "who": "waiter", "fr": "Un cadeau ? Ici, c'est un café !",
                         "zh": "礼物？这儿是咖啡馆！", "en": "A gift? This is a café!" } } ] }
```

learn-course 的法语检查：每个字都在 lopix12 里；对话一句 ≤ 40 个字母（331 宽上两行放下，C1 量过再定）；中文解释和英文解释都在、
都不空；问号、叹号、冒号前是一个普通空格（法语排版），不准有不换行空格；谐音 `{zh, en}` 两个都写或都不写。

**大小**：CN Trip 26 课，课程数据 143 KB（拼音和分词占了不少），整个 app 468 KB，超了 450 KB 的警告线。
这门课 23 课、没有拼音和分词，但每句两份解释，估课程数据 100-120 KB、整个 app 400-440 KB。
超了就先砍每课的换说法和错句，不砍课。

## 5. 场景和封面

场景代码画，160 × 96，同 EN Trip（LoCourse.art 的笔和 person()）。0 单元：面包店门口、河边书摊、水果摊、街角。
3 单元：面包店（法棍竖在篮子里）、咖啡馆露天座（小圆桌、藤椅）、小馆（黑板菜单）、买单（小碟子上的账单）。
封面：一根法棍、一杯小咖啡、一本护照，窗外铁塔的剪影（建筑轮廓，不是商标）；上面三分之一留给标题。

## 6. 分步

| 步 | 内容 | 谁 |
|---|---|---|
| F1 | runtime 1.11.0：`PAD.say` 的 fr；SPEC 6.5；decisions.md 第 95 节 | opencode，Claude 审 |
| F2 | lopix12 补字（工具脚本 + 逐字比对旧字形不变） | opencode，Claude 看字 |
| F3 | lo-course 0.3.0 `profiles.fr` + learn-course 法语检查；EN / CN Trip 截图不变 | opencode，Claude 审 |
| F4 | app 骨架 + 0 单元 + 3 单元：对话、教卡、谐音、小知识由 Claude 写并逐句审；场景和封面 opencode 画 | Claude 写内容，opencode 写代码 |
| F5 | owner 手机试玩 0、3 单元，改完补 1、2、4-6 单元 | |

**不许改的（每份任务说明里都抄一遍）**：english-travel、chinese-travel、kana-cards 的任何像素、文字、存档；
lopix12 已有的字形；lo-learn、lo-course 已有的行为（只加不改）；SPEC.md 只加 fr 一处。

## 7. 风险

- **iPhone 的法语声音**：iOS 自带法语声音（Thomas / Amélie），但用户的"朗读"里可能没下载。手机上要确认；没有就退到"不方便听"。
- **两份解释**：每句要写两遍解释，中英文意思和长度都要对得上；EN Trip 的教训是中英对不上（decisions.md 第 88 节），给 owner 试玩前 Claude 逐句过。
- **lopix12 补字**：上游 Fusion Pixel 的 12px 有没有这些字母要先确认；没有的（比如 œ）照现有字母拼出来，标在工具里。
- **Navigo**：公共交通卡的名字，owner 2026-12-04 同意用。
- **价格会变**：14 €、2,55 €、56 / 65 € 都是 2026 年的价，小知识里写"2026 年"，不写成永远。
