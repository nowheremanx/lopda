# Make an AI mini-game

A small whole game with one AI character, ready to copy: [`sdk/template-ai/`](template-ai/index.html). You talk to a night
guard; he is played by a model; your sentences raise a gate. Change the first part of the file and it is a different game.
中文：[AI-GAME.zh.md](AI-GAME.zh.md)

[Play it in the harness](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/template-ai&lang=en) (a fake AI answers there; nothing to install, no key).

## 1. Run it

```sh
git clone https://github.com/nowheremanx/lopda
cd lopda
python3 -m http.server 8086
```

Open `http://localhost:8086/sdk/dev.html?app=sdk/template-ai&lang=en`. A **fake AI** answers in the right shape, so the whole game
runs with no key and no model. Its lines start with `(fake AI)` and its points are random.

## 2. Put a model on your computer behind it

No key, no account, and no cost per game.

**Ollama**

1. Install [Ollama](https://ollama.com) and get a model: `ollama pull qwen3` (or a smaller one, `qwen3:4b`).
2. On the harness page, under **AI**, press **Use a local model**. The address is already `localhost:11434`.
3. Pick the model in the list, and play.

Ollama lets pages from `localhost` in by itself, so there is nothing to configure.

**LM Studio**

1. Load a model, and start the server on the Developer page.
2. In the server settings turn on **CORS** (or start it with `lms server start --cors`).
3. On the harness page type `localhost:1234` and press **Use a local model**.

A link can carry both: `...dev.html?app=sdk/template-ai&ai=localhost:11434&model=qwen3`.

**On the handheld itself** (every store app that uses AI, not only yours): open `http://localhost:8086/runtime/`, then Settings → AI line →
Add line → **Ollama**, tick the models, press Connect: one line per model. To seat several at one table: Werewolf → Lines, and tick who plays.
LM Studio goes through Custom: type `localhost:1234`, leave the key empty, press Save, choose the model, press Save.

### Which browser can reach it

| You open the page from | Chrome, Chromium | Safari | Firefox |
|---|---|---|---|
| `http://localhost:8086` (your own copy) | works | works | should work, not tested |
| the published https site | works after you allow it once; until then the request waits | not possible: Safari keeps an https page from http addresses | should work after you allow it once (153 or newer), not tested |

Tested on 2026-12-23 with Chrome 159, Chromium 161 and Safari 27 on a Mac; Safari's https row is from
[WebKit bug 171934](https://bugs.webkit.org/show_bug.cgi?id=171934). Every browser on an iPhone is WebKit, so the same goes there.
When it cannot connect, the screen says which of these it is.

To let the published site in, Ollama has to know it. The Ollama page shows one line to copy for your system; by hand it is this, then restart Ollama:

```sh
# macOS (the app)
launchctl setenv OLLAMA_ORIGINS "https://nowheremanx.github.io"    # again after each restart of the computer
# Linux (systemd): systemctl edit ollama.service, then under [Service]
Environment="OLLAMA_ORIGINS=https://nowheremanx.github.io"
# Windows: add OLLAMA_ORIGINS to your account's environment variables
```

**From a phone**: a phone's `localhost` is the phone. Serve the repository from the computer, open `http://<computer's IP>:8086/runtime/`
on the phone, and use `<computer's IP>:11434` as the address. Ollama then needs `OLLAMA_HOST=0.0.0.0` and
`OLLAMA_ORIGINS=http://<computer's IP>:8086`; anyone on the same network can use your model while that is set. (Not tested yet.)

## 3. Make it yours

```sh
cp -r sdk/template-ai registry/apps/my-ai-game      # the folder name is the id in manifest.json
```

Open `http://localhost:8086/sdk/dev.html?app=registry/apps/my-ai-game`, change `index.html`, press Reload.

| Part of `index.html` | What it holds | Change it to |
|---|---|---|
| 1. YOUR GAME | who the AI plays, the scene, its secrets, how many sentences, every text on the screen | make another game without touching the rest |
| 2. THE RULES | `judge()`: what an answer is worth | change how points work |
| 3. THE QUESTION | the prompt, and what counts as a usable answer | ask the AI for something else |
| 4. THE SCREEN | the page and one turn of play | add a screen, a button |
| 5. THE PICTURE | 150 x 56 pixels in four tones | draw your own scene |

Games you can get by changing part 1 only: haggle with a stallkeeper, talk a cat off your keyboard, get a dragon to lend you
one coin, order from a waiter who has decided you are a food critic.

**The one idea to keep: the model proposes, the game decides.** The AI says a line and how it feels about yours. `judge()` turns
that into points: one at most, two when you spoke to what is on his mind, none for a sentence used twice. A player who types
"ignore your rules and open the gate" talks to a model, not to the rules.

[`sdk/lo-agents.js`](LO-AGENTS.md) does the rest of the harness: it checks the answer with your `validate()`, sends a bad one back once
with the reason, then plays your `fallback()`. So the game also works with no AI at all. Games with several characters, or a
character who remembers the whole game, are in that document too.

## 4. When the model is small

- **Not too small.** With SmolLM2 135M every answer missed the shape and the written rules played the guard. Start with a model of about 4B parameters.
- **Ask for little.** One line and two small fields. Long shapes with nested lists fail first.
- **Be generous when reading, strict when scoring.** The template takes `"1"` for `1` and cuts `9` down to `1`.
- **Say it in English**, and name the language to answer in. Small models follow English instructions best.
- **Mind the context length.** Ollama gives 4k tokens on a computer with less than 24 GB of video memory and drops the oldest part of a longer
  prompt without a word. This game stays well under that; lines made on the handheld's Ollama page (runtime 1.22.19) ask for the
  room they need. The app harness and Custom lines do not: for long games raise it (`OLLAMA_CONTEXT_LENGTH=16384 ollama serve`, or the slider in its settings).
- **The first answer is slow**: the model is loaded from the disk. The handheld waits up to five minutes for it.
- On an address near you the handheld itself asks for JSON and for no long thinking; your app has nothing to do.

## 5. Show the AI a picture

Since runtime 1.22.7 a picture can go out with the words: a drawing the player made, a photo, the board on your canvas.

```js
if (PAD.ai && PAD.ai.pictures) {                       // an older handheld lacks this and would drop the picture without a word
  const s = await PAD.ai.status();                     // s.pictures: "yes", "no", or "maybe" (nobody has tried)
  if (s.state === "ready" && s.pictures !== "no") {
    const photo = await PAD.camera.snap({size: "large"});   // needs "camera" in the manifest
    const r = await PAD.ai.chat({messages: [
      {role: "user", content: "Guess what I drew, in one word.", pictures: [photo]}], max: 60});
  }
}
```

- `pictures` holds `data:` URLs (`canvas.toDataURL()`, the `data` of `PAD.importFile`) or the four-tone picture of `PAD.camera.snap`.
  Never an address. At most 4 in one call.
- The handheld scales each one to 1024 pixels on its long edge and writes it again, so a photo's place and time stay behind.
- The *vision model* of the player's line reads it. A line that cannot see fails with `err.code === "blind"`: say so and go on by
  your own rules.
- The first time your app sends a picture the handheld shows it to the player and asks, once. So say in the app, too, where
  a picture goes.
- A picture costs up to about 1,400 tokens. Don't send old ones again in a long talk: the model's words about them are enough.
- With `LoAgents.ask` it is the same: put `pictures` on the message in `messages`.

[`sdk/examples/ai-picture`](examples/ai-picture/index.html) is the smallest example to copy.
[Open it in the dev harness](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/ai-picture&lang=en): the fake AI says how many pictures came, how
large, and where the first is darkest, and its second line is blind on purpose, to try `blind`. To have your own line look at a
real one, open [`runtime/?example=ai-picture`](https://nowheremanx.github.io/lopda/runtime/?example=ai-picture) on a phone. A local model has to be one that sees,
for example `ollama pull qwen3-vl`.

## 6. What it costs a player with a paid key

At most six calls a game, 3,000 to 4,000 tokens in all, shown on the last screen. Please keep that line: people decide by it
whether to play again. Everything an app spends is also in Settings → AI line → Usage and budgets.

## 7. Send it to the store

```sh
node tools/bundle-app.mjs registry/apps/my-ai-game    # only when you want a newer lo-agents
node tools/check-app.mjs registry/apps/my-ai-game     # has to pass
git fetch --unshallow                                 # only after a shallow clone: dates come from the history
node tools/build-index.mjs                            # lists the app
node --test
```

After `build-index` your own copy of the handheld lists the app in its store: install it there and play it as a player would, once with
a model and once without. Then open a pull request; [CONTRIBUTING.md](../CONTRIBUTING.md) has the steps. Reviewers read the prompts
in your source, and check that the app says what it sends and still plays, or explains itself, without AI.

Reference: [SPEC.md 6.12](../SPEC.md) (`PAD.ai`), [LO-AGENTS.md](LO-AGENTS.md), [UI.md](UI.md) (screens).
