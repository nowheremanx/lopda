# Anki 读取器：技术验证报告 (spike, 2026-12-04)

只做验证，不是产品。代码全部在 `spikes/anki/`，不碰 runtime、SDK、已有 app 和用户数据格式。

| 文件 | 作用 |
|---|---|
| `sqlite-read.js` | 自写的只读 SQLite 读取器（纯 JS，无 wasm，无 SQL） |
| `apkg.js` | APKG 读取：Blob 分片读 zip、格式识别、Note / Card / Deck / Note Type、media 映射 |
| `apkg-worker.js` | 在 Worker 里导入，一次只处理一个媒体文件 |
| `index.html` | 试验页：选文件 → 导入 → 写入 lopda-files → 新页面读回 |
| `measure.mjs` | Chromium 里量时间和内存（Linux /proc） |
| `make-fixtures.py` | 用 Anki 26.09 自己的导出器生成 fixture |
| `fixtures/*.apkg` | 三种格式的小样本（内容全部自制） |
| `vendor/fzstd/` | fzstd 0.1.1（MIT），zstd 解码 |
| `tests/anki-spike.test.mjs` | 9 个测试，SQLite 读取器逐行和 node:sqlite 对照 |

## 1. 结论（先看这里）

| 问题 | 结论 |
|---|---|
| 能不能读 Anki 包 | 能。三种格式（Anki 2.0、2.1 兼容导出、2.1.50+ 新格式）都读出了 Note、Card、Deck、Note Type、图片和声音，声音能从 lopda-files 读出来播放 |
| 要不要 sql.js | **建议不要**。688 KB wasm，而且读不了新格式的 `decks` 和 `fields` 表（见第 3 节）。自写只读读取器压缩后 3 KB，速度一样 |
| 要不要 fflate | **不要**。runtime 已有 `zip.js` + `inflate.js` + DecompressionStream |
| 要不要 fzstd | **要**。新格式全是 zstd。8.4 KB，gzip 后 3.9 KB，MIT |
| 内存 | 分片读 + Worker：282 MB 的包，页面进程峰值多 104 MB；“全部解压”的常见做法多 660 MB。iPhone 上后者很可能闪退 |
| 最大的风险 | **备份**：设置里的备份一次性把 lopda-files 全部读进内存。导入一个 300 MB 的牌组后，备份很可能让 iPhone 崩溃。正式做之前必须先定规则（第 7 节） |

## 2. Runtime 现状（任务 1）

| 机制 | 现状 | 对 Anki 的影响 |
|---|---|---|
| Builtin 注册 | `runtime/apps/<id>.js` 调 `LP.builtin({id, label, icon, view, open, ...})`；首页顺序由 homeorder.js 决定，新 builtin 加到末尾 | 正式版加一个 `apps/anki.js` 即可 |
| 脚本加载 | index.html 依次 `<script>` 加载 core.js → apps/*.js → boot.js，全靠 `window.LP` 通信，ES5 | 共享库（zstd、sqlite）按同样方式加到 runtime/ |
| 仓库规则 | `tests/repo.test.mjs` 要求每个 `runtime/*.js` **都被 index.html 加载**，并且在 SHELL 里 | Worker 脚本不该被页面加载，所以要放进子目录（如 `runtime/workers/`）或者给规则加例外 |
| Service Worker | `sw.js` 的 SHELL 在每次版本号变化时**全部重新下载**（`cache: "reload"`） | 放进 SHELL 的每个字节，每次更新都要再下一遍。sql.js 会让每次更新多 688 KB；fzstd + sqlite-read 只多约 18 KB |
| zip.js | 只能读整个 Uint8Array（`list(u8)`），末尾用 `window.LopdaZip` | 大文件得先整个读进内存；在 Worker 里没有 `window`，直接报错。正式版要加 `listBlob / readBlob` 并改成 `self` |
| inflate.js | 优先 DecompressionStream，没有就用 JS 解码；用的是 `this`，Worker 里能用 | 直接复用（spike 已经在 Worker 里用了） |
| platform.js | `files.get/put/del/keys`，Blob 和对象都能存；导出 `window.LopdaPlatform` | Worker 里不能直接用。spike 让 Worker 把图片和声音交给页面写入，每次写完再读下一个 |

## 3. 库：许可证与实际体积（任务 2）

体积是实测的：raw 是文件字节，gz 是 `gzip -9`（GitHub Pages 传输时用 gzip）。

| 库 | 版本 | 许可证 | 文件 | raw | gz | 需要吗 |
|---|---|---|---|---:|---:|---|
| fflate | 0.8.3 | MIT | umd/index.js（完整） | 33,044 | 12,613 | 不需要 |
| | | | 只取 unzipSync + inflateSync（esbuild 摇树） | 6,008 | 3,011 | |
| | | | 流式 Unzip + inflate | 10,714 | 4,773 | |
| fzstd | 0.1.1 | MIT | umd/index.js（已压缩） | 8,394 | 3,860 | **需要** |
| sql.js | 1.17.0 | MIT（内含 SQLite，公有领域） | sql-wasm.wasm | 688,280 | 336,410 | 不建议 |
| | | | sql-wasm-browser.js（胶水代码） | 62,144 | 21,492 | |
| | | | sql-asm.js（无 wasm 后备） | 1,439,089 | 480,224 | |
| 自写 sqlite-read.js | spike | MIT | 带注释 / strip-js 后 | 9,549 / 6,629 | 3,065 | **建议** |
| 自写 apkg.js | spike | MIT | 带注释 / strip-js 后 | 12,363 / 9,149 | 3,684 | 正式版改写 |
| 已有 zip.js + inflate.js | runtime | MIT | | 15,936 | 6,113 | 已在 runtime |
| 参照：binjgb.wasm | runtime | MIT | | 88,269 | 31,343 | 现在 runtime 里最大的 wasm |

**sql.js 的硬伤（实测）**：Anki 新格式（schema 18）的 `decks`、`fields`、`notetypes`、`templates`、`tags` 建表时用了 Anki 自定义的 `collate unicase`。sql.js 1.17 没有 `create_collation`，所以 `select * from decks` 和 `select * from fields` 报 `no such collation sequence: unicase`。可以绕：`PRAGMA writable_schema=ON` 改掉 schema，再 `export()` 重开一次，但这又多复制一份整个数据库。node:sqlite 也是同样的报错。

**自写读取器**：只读表的 b-tree 和记录，不跑 SQL，所以不在乎 collation，也不在乎文件头里的 WAL 标记。它和 node:sqlite 在三种格式的所有可比表上**逐行一致**（测试 1–3）。30,009 条笔记、7.5 MB 的 collection：读取 148 ms，sql.js 151 ms（Node，桌面机，不含 wasm 初始化）。不支持的：写入、索引查询、UTF-16 库、超过 2^53 的整数（Anki 的 id 约 2^41，不受影响）。

Anki 本身（pip 包 `anki`）是 **AGPL-3.0**。spike 只在开发机上用它生成 fixture，代码一行没抄，仓库里也没有它的代码。读取器是按 sqlite.org 公开的文件格式文档写的。

## 4. Fixture（任务 3）

用 Anki 26.09.5 自己的导出器生成，所以是“真”格式。内容全部自制：8 个英文单词和中文释义、1 条完形填空、4 张自己画的四色小图、1 段自己合成的 440 Hz 提示音。仓库里没有任何别人的牌组。

| 文件 | 字节 | 格式 | 内容 |
|---|---:|---|---|
| `modern.apkg` | 59,279 | 2.1.50+ 默认：`collection.anki21b`（zstd，schema 18），meta v3，media 是 zstd protobuf，每个媒体文件也是 zstd | 9 条笔记、14 张卡、3 个牌组（含子牌组）、3 种笔记类型、5 个媒体 |
| `legacy.apkg` | 66,413 | 勾“支持旧版”：`collection.anki21`（schema 11）+ 假 `collection.anki2`，meta v2，JSON 媒体表 | 同上 |
| `anki2.apkg` | 12,065 | Anki 2.0：只有 `collection.anki2`，没有 meta | 同上（把 legacy 的数据库改名得到。数据库格式完全一样，但不是 Anki 2.0 真机导出的） |
| 大包（不进仓库） | 56.6 MB / 282 MB | 新格式 | 3,009 条笔记，300 / 1,500 张 256×256 噪点 PNG（不可压缩） |

特意放进去的坑：文件名带空格和 `&`（`tile 0 & space.png`，HTML 里写成 `&amp;`），声音文件（`[sound:beep.wav]`），子牌组（新格式用 `\x1f` 分隔，旧格式用 `::`）。

## 5. 格式兼容（任务 4–6）

| | anki2 | legacy | modern |
|---|---|---|---|
| 判定依据 | 没有 meta，只有 `collection.anki2` | meta v1/2 或有 `collection.anki21` | meta v3，或没有 meta 但有 `collection.anki21b` |
| 数据库 | 原样 | 原样 | zstd → SQLite |
| 牌组 / 笔记类型 | `col` 行里的 JSON | 同左 | `decks`、`notetypes`、`fields`、`templates` 表，配置是 protobuf |
| 媒体表 | JSON `{"0": "a.png"}` | 同左 | zstd protobuf `MediaEntries`，第 i 条对应 zip 里的文件 `i` |
| 媒体文件 | 原样 | 原样 | 每个都是 zstd（按文件头 `28 b5 2f fd` 判断，不靠格式猜） |
| 存哪些媒体 | 图片（png jpg gif webp svg）和声音（mp3 m4a aac wav ogg opus webm flac）；视频等其他文件只列出来不存 | 同左 | 同左 |
| 测试 | ✓ | ✓ | ✓ |

- meta 版本 ≥ 4（将来更新的 Anki）明确报 `newer`，不乱读。
- `.colpkg`（整库备份）的结构一样，理论上能读，但没测。
- 大于 4 GB 或超过 65,535 个文件的包要 ZIP64，现在会报 `zip64`。
- 读出的字段：笔记（id、guid、笔记类型、标签、各字段 HTML）；卡片（id、笔记、牌组、ord）；牌组（id、全名）；笔记类型（名字、普通或完形填空、字段名、模板的正面和背面、CSS）。复习记录和排程**没读**，spike 用不到。

## 6. Worker、内存与持久化（任务 7–8）

流程：页面把 File 交给 Worker（不复制字节）→ Worker 用 `Blob.slice` 只读 zip 目录 → 读 collection 并解析 → 每个图片或声音解压后交回页面 → 页面用 `LopdaPlatform.files.put` 写进 lopda-files → 写完才读下一个。最后把整个牌组作为一个对象写进 `spike-anki/<id>/deck`。另开一个新页面，从 lopda-files 读回，显示卡片和图片，点“播放”键能播放声音（三种格式都测过）。

Chromium 实测（Linux，headless，每次全新浏览器；RSS 是 /proc 采样峰值减基线）：

| 包 | 方式 | 用时 | 页面 + Worker 进程 | 浏览器进程 | 读回 |
|---|---|---:|---:|---:|---|
| modern / legacy / anki2（小） | 分片 | 41–88 ms | +9–25 MB | — | 6 张卡、4 张图、声音能播 ✓ |
| 56.6 MB，300 图 | 分片 | 1.9 s | 合计 +209 MB | | ✓ |
| 56.6 MB，300 图 | 全部解压 | 2.0 s | 合计 +249 MB | | ✓ |
| 282 MB，1,500 图 | **分片** | 10.1 s | **+104 MB** | +639 MB | ✓ |
| 282 MB，1,500 图 | 全部解压 | 10.4 s | **+660 MB** | +637 MB | ✓ |

怎么看：

- 页面进程是我们代码能管的部分，分片方式少了 84%。“全部解压”是常见 JS Anki 读取器的做法（整个文件 + 所有解压后的文件同时在内存）。
- 浏览器进程那 +639 MB 两种方式一样，主要是 Playwright 通过调试协议把整个文件塞进浏览器（真机从文件选择器拿到的 File 在磁盘上）以及 Chromium 的 IndexedDB 写缓冲。这部分在 iPhone 上会是什么样，**桌面测不出来**。
- 页面里还剩 +104 MB，大部分是还没回收的垃圾（每张图的压缩、解压、Blob 三份）。正式版可以每 N 张让出一次，再小一点。

持久化：lopda-files 的数据库版本不变（仍是 1），只是多了一组键前缀，所以旧数据完全兼容；数据里没有新的结构，备份和恢复照常工作（但见下面的风险）。试验页的“清除试验数据”会删掉 `spike-anki/` 下的全部键。

## 7. 正式版的存储设计（建议）

| 内容 | 放哪 | 理由 |
|---|---|---|
| 牌组清单（名字、来源文件名、导入时间、数量） | docs `anki/decks/<id>` | 小，列表一次读完 |
| 笔记类型、牌组树 | files `anki/<id>/meta` | 一个对象 |
| 笔记和卡片 | files `anki/<id>/notes/<n>`，每块 500 条 | 3 万条一个对象约 5–10 MB，打开一次全部反序列化；分块后只读需要的部分 |
| 图片 | files `anki/<id>/media/<文件名>`（Blob） | 和 reader 的书图片一样；按笔记引用的文件名取 |
| 声音 | files `anki/<id>/media/<文件名>`（Blob） | 语言类牌组主要靠发音，第一版就要有。播放用 audio 元素，先调 `LP.claimAudio`，收音机会让开 |
| 复习进度（我们自己的排程） | docs `anki/review/<id>`，或每块一个文档 | 小而且要进备份；Anki 的排程不导入，从新卡开始 |
| 原始 SQLite | 不存 | 读完就扔，省一倍空间 |

**备份（数据安全，必须先定）**：`dumpAll()` 在一个事务里把 lopda-files **全部**读进内存，再打成一个 zip。现在用户的数据都不大，没问题；导入一个 300 MB 的牌组后，在 iPhone 上备份很可能崩溃，崩溃就等于没有备份。建议二选一：

1. Anki 的图片和声音**不进备份**（用户手里有原来的 .apkg，可以重新导入），复习进度照常进备份。恢复后提示“这些牌组需要重新导入图片和声音”。这和“不丢数据”不冲突，因为丢的只是能重新得到的副本。
2. 把备份改成流式写入（一个文件一个文件地读写）。改动大，涉及恢复时的原子性，1.0 前不建议做。

**主人 12-04 选了 1。**

## 8. iOS Safari 兼容性与剩余风险（任务 9）

| 用到的功能 | iOS Safari | 说明 |
|---|---|---|
| Worker + `importScripts` | 支持 | |
| 把 File/Blob 发给 Worker | 支持 | 不复制字节 |
| `Blob.slice` / `Blob.arrayBuffer` | 14.1+ | spike 在没有 `arrayBuffer` 时用 FileReader 后备（FileReader 在 Worker 里也能用） |
| DecompressionStream `deflate-raw` | 16.4+ | 没有就用 inflate.js；新格式的 zip 本身不压缩，只有 zstd |
| WebAssembly | 支持 | 方案不用 wasm |
| IndexedDB 存 Blob | 支持 | runtime 的冲洗店和阅读器已经在用，主人的 iPhone 上没问题 |
| `TextDecoder` | 支持 | |
| audio 元素播放 Blob URL | 支持 | 必须在点按的同一个事件里调用 `play()`。所以 spike 在显示卡片时就先从 IndexedDB 取出声音，点按时不用再等 |
| mp3 / m4a / aac / wav | 支持 | |
| ogg / opus / webm 声音 | 要真机确认 | 新版 Safari 支持一部分，旧系统可能不支持。播不了时 spike 会在日志里写出错误名 |

还没验证、需要真机确认的风险：

| 风险 | 程度 | 说明 |
|---|---|---|
| iPhone 的内存上限 | 高 | 网页进程超过大约 1–1.5 GB（旧机型更低）会被系统直接杀掉，没有提示。桌面数字只能参考。**真机导入 50 MB 和 300 MB 两个包才算数** |
| 备份崩溃 | 高 | 见第 7 节 |
| 存储空间和清理 | 中 | 加到主屏幕的 PWA 不会被 7 天规则清掉；空间配额大致是磁盘的一大部分。导入前应该先用 `navigator.storage.estimate()` 检查空间 |
| 导入一半被打断 | 中 | 锁屏或切走，iOS 会挂起页面。正式版要像词典导入那样：最后才写清单文档，开机时清理没有清单的残留键（dict.js 已有这个模式） |
| 速度 | 中 | 桌面 282 MB 要 10 秒，iPhone 估计慢 2–4 倍，需要进度条 |
| 声音格式 | 中 | 共享牌组里大多是 mp3，但也有 ogg。iPhone 播不了的格式要提示用户，或者导入时跳过 |
| 模板渲染 | 中 | 这次没做。Anki 模板有 `{{FrontSide}}`、`{{cloze:Text}}`、`{{#Field}}`、`{{type:}}`、各种过滤器，而且卡片是 HTML + CSS（常有彩色、大图）。要转成四色像素屏，取舍很多，这才是产品的主要工作量 |
| 卡片 HTML 的安全 | 中 | 牌组里的 HTML 可能带 `<script>` 和外链，必须清洗，或在沙盒 iframe 里显示 |
| 字段里的大整数 | 低 | 只有超过 2^53 的整数会失真，Anki 的数据里没有 |
| 很老的包（Anki 2.0 真机导出） | 低 | 数据库格式和测过的一样，但没有真机导出的样本 |

## 9. 建议的下一步（等主人决定）

1. 先在 iPhone 上打开试验页，导入两个大包，确认不闪退（清单见 PR）。
2. 备份规则已定（主人 12-04）：Anki 的图片和声音不进备份，复习进度进备份。
3. 共享库进 runtime：`runtime/vendor/fzstd/`、`runtime/sqlite-read.js`、`zip.js` 加 Blob 读法并改成能在 Worker 里用。这些对已有功能零影响。
4. 再做产品：牌组列表、四色卡片渲染、简单排程。这是 1.0 之后的新功能，还是 1.0 前做，由主人决定。
