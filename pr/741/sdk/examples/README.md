# Examples / 示例

Small apps that show one part of the `PAD` API each, with nothing else in the way. They follow every store
rule (`node tools/check-app.mjs sdk/examples/*/` passes) but are not in the store: players do not need them, developers
and their AI agents do. Copy one, or point your agent at it.

这几个小 app，每个只示范 `PAD` 的一部分。它们守商店的全部规矩（检查能过），但不在商店里：玩家用不上，开发者和
AI 助手用得上。可以整个复制，也可以让助手照着写。

| Example | Shows | Open in the harness |
|---|---|---|
| `save-book/` 存档本 | `PAD.load` / `save` / `remove`, `PAD.saveInfo`, `PAD.setSchema` and reading a schema 0 save as schema 1 (SPEC.md 6 and 8) | [dev.html?app=sdk/examples/save-book](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/save-book) |
| `sound-board/` 声音样本 | every named sound, chip music in MML, custom sound effects and ambience, with the code for each (SPEC.md 6.3) | [dev.html?app=sdk/examples/sound-board](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/sound-board) |
| `sensor-desk/` 传感器台 | `PAD.motion` and `PAD.mic`: live tilt, shake, heading and sound, and what allowed, refused and missing look like (SPEC.md 6.4) | [dev.html?app=sdk/examples/sensor-desk](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/sensor-desk) |
| `blow-candles/` 吹蜡烛 | a whole lo-game game on `PAD.mic`: blow (loudness) and sing (pitch), the mic on only while a round listens, holding A when it is refused (SPEC.md 6.4; in the store until 1.7) | [dev.html?app=sdk/examples/blow-candles](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/blow-candles) |
| `ai-echo/` AI 回声 | `PAD.ai`: the status, one question streaming in, stop, what it cost (SPEC.md 6.12) | [dev.html?app=sdk/examples/ai-echo](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-echo) |
| `ai-picture/` 看图说话 | pictures in `PAD.ai`: take or pick one, check that the line can see, send it, and words for every refusal (SPEC.md 6.12, runtime 1.22.7) | [dev.html?app=sdk/examples/ai-picture](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-picture) |
| `ai-diary/` 今天一句 | an app that sends something personal: `aiSends` in the manifest, `PAD.ai.choose`, saying who gets the text, and an app that is whole without AI (SPEC.md 6.12, runtime 1.22.24) | [dev.html?app=sdk/examples/ai-diary](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-diary) |
| `street-peek/` 街道一瞥 | `PAD.streets.pick`: the handheld's own place page, a plan in metres with no coordinates, drawn in the four tones (SPEC.md 6.14, runtime 1.22.26, experimental) | [dev.html?app=sdk/examples/street-peek](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/street-peek) |
| `ai-duel/` 小人对打 | a two-fighter game on `sdk/lo-agents.js`, asking both sides at once | [dev.html?app=sdk/examples/ai-duel](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-duel) |

**On a phone**, `runtime/?example=<id>` (runtime 1.22.7) runs one of these in the handheld itself, not installed: the real viewfinder, dialogs
and AI line instead of the harness's stand-ins. 在手机上用 `runtime/?example=<id>` 打开，就在掌机里直接运行，不用安装。

Locally: `python3 -m http.server 8086` from the repository root, then
`http://localhost:8086/sdk/dev.html?app=sdk/examples/<id>`.

To start an app of your own from one: `cp -r sdk/examples/save-book registry/apps/my-app`, then change `"id"` in its
`manifest.json` to `my-app`, and its name and description. For a blank start use `sdk/template/` (or
`sdk/template-game/`, `sdk/template-vn/`, `sdk/template-ai/`).

Players who installed one of these from the store before it moved here keep it: it stays on their home screen and
runs as before, with its saves; it just gets no more updates (docs/decisions.md sections 72 and 75).

已经从商店装过的玩家不受影响：主屏上还在，照常运行，存档都在，只是不再更新。
