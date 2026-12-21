# lo-agents.js

The harness kit for Lo-PDA apps whose characters are played by AI (`PAD.ai`, SPEC.md 6.12). MIT. It draws
nothing and stores nothing: the app keeps its own engine, screens and save.

The rule it is built around: **the model proposes, your engine decides.** Each turn one agent is asked one
question with the legal answers spelled out. Its JSON goes through your `validate()`. A wrong answer is sent
back once with the reason; when that fails too, or the line is down, or a budget is spent, your own rule-based
move is played. A game never stalls and never breaks its rules.

## Use

Keep an empty block in `index.html` and run `node tools/bundle-app.mjs <dir>`, which fills it with the released
copy (the checker accepts only released copies, `sdk/lo-agents.versions.json`):

```html
<script data-lo-agents="0.1.0"></script>
```

Declare `"permissions": ["ai"]` in the manifest.

```js
const turn = LoAgents.ask({
  messages: LoAgents.prompt({
    rules: "the game's rules, the same all game",
    persona: "Your name is Pip. You are careful and dry.",
    log: ["Round 1: Pip guarded, Moss struck."],     // what everyone saw, append-only
    secret: "Your word: tea.",                        // what only this agent knows
    memo: "",                                         // its own notes, if you keep them
    question: "Describe your word in one sentence.",
    answer: '{"say": "..."}'
  }),
  game: "g7", who: "seat3", max: 150,
  onRetry: (t) => showThinking("trying again " + t.n + "/" + t.of),
  validate: (j) => j && typeof j.say === "string" ? { value: j.say } : { error: "say must be a sentence." },
  fallback: (why) => "…"                             // your own move: always legal
});
const r = await turn;   // {value, via: "ai" | "fallback", why?, text, usage, tries}
turn.stop();            // rejects with code "stopped": save, and ask the turn again later
```

- `prompt()` puts the rules and persona in the system message (the same every turn, so providers that cache
  prompts can reuse them) and the log, the secrets, the notes and the question after it, in that order.
- `quote(text, n)` puts words you did not write (a player's sentence, a name) into a prompt as one short quoted
  line, so a model reads them as something said, not as an order.
- `checkLine(text, {max, banned})` checks a line a character will say: one line, no emoji, not too long, none of
  the banned words (a secret word, a rude word). Use it inside `validate()` so a bad line is sent back.
- `status()` is `PAD.ai.status()`, or `{state: "none"}` on a runtime without PAD.ai.
- `recorder(chat)` keeps every answer a game got; `replay(tape)` plays them back in order. A recorded game can be
  shipped with the app and shown to players with no AI line, for free.
- `fake(fn)` turns a plain function into a chat, for tests and demos.

## One model per character

`ask({line})` sends that agent's calls down one of the player's own lines, an id from `PAD.ai.lines()`. Give each seat
its own line and different models play at one table (registry/apps/odd-word's setup and model record do this). A line
that was turned off since answers `noline`, and the fallback plays that turn.

## One conversation per agent

For a character that plays a whole game, keep one message list per agent and only ever add to it: a system message that
never changes (the rules, its card, its secret), then for each turn one user message (what happened since its last turn,
where things stand, the question) and its own answer. It then sees every turn and everything it thought, and the
provider's prefix cache reuses the whole list from the turn before. Add a turn only when the AI answered it; a turn your
fallback played is told again in the next user message. registry/apps/odd-word does this (`turn()` in its src/game.js).

## Quick turns

`ask()` sends `quick: true` unless you pass `quick: false`: the runtime then asks the provider to keep its thinking short
(each provider's own switch; one that refuses it is asked again without). A reasoning model left to think can spend a
thousand tokens and half a minute on a one-line game move.

## Who retries what

Two kinds of failure, two places:

- The call failed on the way (the line timed out with nothing arriving for a minute, the connection dropped, the
  provider was overloaded or answered nothing). The runtime sends it again by itself, up to three tries, a few seconds
  apart, each one metered and checked against the budgets. `onRetry({n, of, why})` tells your screen that try `n` is
  starting, so it can say so; the text streamed so far starts over. Only when the last try failed too does `ask()`
  play your fallback, with `why` set to the code and `sent` to the number of tries.
- The answer came but breaks your rules (a wrong seat, the secret word, too long). Only your `validate()` knows that,
  so `ask()` sends it back to the agent with the reason (`retries`, 1), then plays your fallback.

`timeout` is your own limit on one turn, on top of the runtime's; leave it out unless the game has a clock.
While a turn is out, show that the character is thinking (odd-word draws a typing bubble), so a slow model does not
look like a stuck game.

## Parallel and in order

Ask the agents that act at the same time together (`Promise.all` over `ask()`): the runtime runs 3 calls of an
app at once and queues the rest. Ask in order where later speakers hear earlier ones. Start the next question as
soon as a turn is judged, while you still show its result: most of the wait then hides behind the show
(`sdk/examples/ai-duel`).

## Costs

Each call is counted in the player's usage page under your app, and under `game` if you pass it; call
`PAD.ai.endGame(game)` when a game ends. Keep the rules short and stable, keep `max` small, and cap the log you
send: a game of a few dozen calls of 1–3 thousand tokens each costs the player well under one yuan on a cheap model.
