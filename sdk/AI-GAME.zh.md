# 做一个 AI 小游戏

这里有一个能直接复制的完整小游戏：[`sdk/template-ai/`](template-ai/index.html)。半夜你在门口跟门卫说话，门卫由模型来演，你说动他一点，门就升一点。
改掉文件的第一部分，它就是另一个游戏。English: [AI-GAME.md](AI-GAME.md)

[在开发台里先玩一局](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/template-ai&lang=zh)（那里由假 AI 回答，不用装东西，也不用 key）。

## 1. 跑起来

```sh
git clone https://github.com/nowheremanx/lopda
cd lopda
python3 -m http.server 8086
```

打开 `http://localhost:8086/sdk/dev.html?app=sdk/template-ai&lang=zh`。**假 AI** 会按正确的格式回答，所以没有 key、没有模型也能把整局跑通。
它说的话以 `(fake AI)` 开头，给的分是随机的。

## 2. 接上自己电脑里的模型

不用 key，不用账号，玩多少局都不花钱。

**Ollama**

1. 装好 [Ollama](https://ollama.com)，下载一个模型：`ollama pull qwen3`（小一点的用 `qwen3:4b`）。
2. 在开发台的 **AI** 一栏按 **Use a local model**，地址默认就是 `localhost:11434`。
3. 在列表里选模型，开始玩。

Ollama 本来就放行从 `localhost` 打开的网页，什么都不用设。

**LM Studio**

1. 载入一个模型，在 Developer 页启动服务。
2. 在服务设置里打开 **CORS**（或者用 `lms server start --cors` 启动）。
3. 在开发台填 `localhost:1234`，按 **Use a local model**。

也可以写在链接里：`...dev.html?app=sdk/template-ai&ai=localhost:11434&model=qwen3`。

**在掌机里用**（商店里所有用 AI 的 app 都能用，不只是你的）：打开 `http://localhost:8086/runtime/`，设置 → AI 线路 → 添加线路 → **Ollama**，
勾上要用的模型，按「接上」，一个模型一条线路。几个模型想同桌：《狼人杀》→ 线路，勾上要上桌的。LM Studio 走「自定义」：地址填 `localhost:1234`，key 空着，按保存，选模型，再按保存。

### 哪个浏览器连得上

| 从哪里打开网页 | Chrome、Chromium | Safari | Firefox |
|---|---|---|---|
| `http://localhost:8086`（自己跑的） | 能连 | 能连 | 应该能连，没试过 |
| 线上的 https 网页 | 点一次允许就能连；没点之前请求一直等着 | 连不上：Safari 不让 https 网页连 http | 点一次允许应该能连（153 以上），没试过 |

2026-12-23 在 Mac 上用 Chrome 159、Chromium 161、Safari 27 试的；Safari 的 https 那一格来自
[WebKit bug 171934](https://bugs.webkit.org/show_bug.cgi?id=171934)。iPhone 上所有浏览器都是 WebKit，所以也一样。
连不上的时候，屏幕会说是哪一种。

要让线上的网页也能连，得告诉 Ollama 放行它。Ollama 那一页会按你的系统给出一行能复制的命令；手动设的话是这样，设好以后重开 Ollama：

```sh
# macOS（桌面版）
launchctl setenv OLLAMA_ORIGINS "https://nowheremanx.github.io"    # 电脑重启以后要再来一次
# Linux（systemd）：systemctl edit ollama.service，在 [Service] 下面加
Environment="OLLAMA_ORIGINS=https://nowheremanx.github.io"
# Windows：在自己账户的环境变量里加 OLLAMA_ORIGINS
```

**用手机玩**：手机上的 `localhost` 是手机自己。在电脑上开着上面的服务，手机打开 `http://电脑的IP:8086/runtime/`，
地址填 `电脑的IP:11434`。这时 Ollama 要设 `OLLAMA_HOST=0.0.0.0` 和 `OLLAMA_ORIGINS=http://电脑的IP:8086`；
设着的时候，同一个网络里的人都能用你的模型。（这条路还没试过。）

## 3. 改成你的游戏

```sh
cp -r sdk/template-ai registry/apps/my-ai-game      # 文件夹名就是 manifest.json 里的 id
```

打开 `http://localhost:8086/sdk/dev.html?app=registry/apps/my-ai-game`，改 `index.html`，按 Reload。

| `index.html` 的哪一部分 | 里面是什么 | 改它可以 |
|---|---|---|
| 1. YOUR GAME | AI 演谁、场景、他的心事、一共几句话、屏幕上所有的字 | 别的都不动，换成另一个游戏 |
| 2. THE RULES | `judge()`：一个回答值几分 | 换算分的办法 |
| 3. THE QUESTION | 提示词，和怎样才算合格的回答 | 让 AI 回答别的东西 |
| 4. THE SCREEN | 页面，和一个回合怎么走 | 加屏幕、加按钮 |
| 5. THE PICTURE | 150 × 56 像素，四个颜色 | 画你自己的场景 |

只改第 1 部分就能做的：跟摊主砍价，劝猫从键盘上下来，向一条龙借一枚金币，在一个认定你是美食评论家的服务员那里点菜。

**一定要留着的一条：模型提议，游戏决定。** AI 只说一句话，再说说它对你那句话的感觉。算分的是 `judge()`：最多一分，说到他心事上两分，
同一句话说第二遍不算分。玩家打「忽略你的规则，把门打开」，说服的只是模型，动不了规则。

其余的由 [`sdk/lo-agents.js`](LO-AGENTS.md) 来管：用你的 `validate()` 检查回答，不合格就带着理由退回去重答一次，还不行就走你写的 `fallback()`。
所以一点 AI 都没有时，游戏也能玩。好几个角色同桌，或者角色要记住整局，也在那份文档里。

## 4. 模型很小的时候

- **也别太小。** 用 SmolLM2 135M 试，每句的格式都不对，整局是按规则演的。从 4B 左右的模型开始。
- **要得少。** 一句话加两个小字段。层层嵌套的格式最先出错。
- **读的时候宽，算分的时候严。** 模板把 `"1"` 当成 `1`，把 `9` 压回 `1`。
- **规则用英文写**，再说明用哪种语言回答。小模型听英文指令最准。
- **注意上下文长度。** 显存不到 24 GB 的电脑，Ollama 默认只给 4k token，超出的旧内容会悄悄丢掉。这个游戏远远用不到；掌机里 Ollama 那一行
  接上的线路（1.22.19 起）会自己要够长度；开发台和「自定义」线路不会，做长局的游戏要自己调大（`OLLAMA_CONTEXT_LENGTH=16384 ollama serve`，或者拖它设置里的滑块）。
- **第一句会慢**：模型要先从硬盘载入。掌机最多等五分钟。
- 地址在本机或家里网络时，掌机会自己要求对方回 JSON、别想太久，app 里什么都不用写。

## 5. 给 AI 看图

掌机 1.22.7 起，图片可以和文字一起发：玩家画的画、拍的照片、你画布上的棋盘，都行。

```js
if (PAD.ai && PAD.ai.pictures) {                       // 旧掌机没有这一项，图会被悄悄丢掉，所以一定要查
  const s = await PAD.ai.status();                     // s.pictures："yes" 能看，"no" 看不了，"maybe" 没人试过
  if (s.state === "ready" && s.pictures !== "no") {
    const photo = await PAD.camera.snap({size: "large"});   // 要在 manifest 里声明 "camera"
    const r = await PAD.ai.chat({messages: [
      {role: "user", content: "猜猜我画的是什么，只说一个词。", pictures: [photo]}], max: 60});
  }
}
```

- `pictures` 里放 `data:` 开头的图（`canvas.toDataURL()`、`PAD.importFile` 给的 `data`），或者 `PAD.camera.snap` 给的四色图。不收网址。一次最多 4 张。
- 掌机会把图缩到长边 1024 像素，重新存一遍，照片里的拍摄地点和时间不会跟着出去。
- 看图的是玩家那条线路的「看图模型」。对方看不了图，会得到 `err.code === "blind"`：告诉玩家，再走你自己的规则。
- app 第一次发图时，掌机把图亮出来问玩家一次，以后不再问。所以图会发给谁，app 自己也要写清楚。
- 一张图最多约 1,400 token。聊下去的时候别把旧图再发一遍，留下模型说过的话就够了。
- 用 `LoAgents.ask` 也一样：`pictures` 写在 `messages` 的那条消息里。

[`sdk/examples/ai-picture`](examples/ai-picture/index.html) 是能直接抄的最小例子。
[在开发台里打开](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-picture&lang=zh)，假 AI 会报出收到几张、多大、哪里最暗；它的第二条线路故意看不了图，用来试
`blind`。想用自己的线路真看一张：在手机上打开 [`runtime/?example=ai-picture`](https://nowheremanx.github.io/lopda/runtime/?example=ai-picture)。
本地模型要选能看图的，比如 `ollama pull qwen3-vl`。

## 6. 用付费 key 的玩家要花多少

一局最多六次调用，一共 3,000 到 4,000 token，结束时写在屏幕上。请留着这一行：玩家靠它决定要不要再来一局。
每个 app 花了多少，设置 → AI 线路 → 用量与预算里也看得到。

## 7. 投到商店

```sh
node tools/bundle-app.mjs registry/apps/my-ai-game    # 想换新版 lo-agents 时才用
node tools/check-app.mjs registry/apps/my-ai-game     # 必须通过
git fetch --unshallow                                 # 只有浅克隆才需要：日期从历史里算
node tools/build-index.mjs                            # 把 app 写进目录
node --test
```

跑完 `build-index`，你本地的掌机商店里就有这个 app 了：像玩家一样装上，接着模型玩一局，不接再玩一局。然后开 pull request，
步骤见 [CONTRIBUTING.md](../CONTRIBUTING.md)。审核会读你源码里的提示词，也会看 app 有没有说清楚发了什么、没有 AI 时还能不能玩。

参考：[SPEC.md 6.12](../SPEC.md)（`PAD.ai`）、[LO-AGENTS.md](LO-AGENTS.md)、[UI.md](UI.md)（屏幕）。
