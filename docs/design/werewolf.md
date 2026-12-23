# 狼人杀 / Werewolf: the six-player board

A trial (decisions.md section 121). The owner asked whether werewolf is worth building on PAD.ai, said to study the
simplest standard game first with no variants and few players, then on 2026-12-23 said to try the six-player game
("可以，先做6人局试水"). Step 1 is in: the rules engine, rule bots and a balance run in Node, no AI and no screen.

## The rules (the simplest standard board)

From the rule pages of hi8.com and langrensha.net (six-player beginner board):

| | |
|---|---|
| Board | 6 seats: 2 wolves, seer, witch, 2 villagers. No sheriff, no hunter |
| Night | wolves agree on one kill, then the witch, then the seer checks one seat (wolf or good) |
| Witch | one save and one poison a game, at most one a night; saves herself on the first night only; once the save is gone she is not told the victim |
| Dawn | the dead are named without the cause; only the first night's dead leave last words |
| Day | speeches in seat order, day d starting at seat (d - 1) mod 6 or the next seat alive; then one vote, abstaining allowed, not for oneself |
| Tie | the tied speak again, the others vote between them; a second tie sends nobody out |
| Out | the voted out leave last words |
| Win (屠边) | all wolves out: good wins; all gods (seer, witch) or all villagers out: wolves win; both at once: good wins; checked after every death |

Choices of mine where the sources differ or say nothing, to revisit with the owner: the wolves must kill a good player
(no self-kill to bait the save, no empty night); the speaking order's starting seat simply moves one seat a day.

## Step 1: what is built

- `tools/werewolf/rules.js` (`WW`): the state is plain JSON. `WW.next(s)` says which decision the game waits for
  (`wolf`, `witch`, `seer`, `last`, `speak`, `vote`, with the seats and the legal options); `WW.act(s, act)` applies one
  or returns an error code and changes nothing; `WW.view(s, seat)` is what that seat may know (its role, the wolves'
  mates and kill, the witch's victim and potions, the seer's checks, everything public). ES5, the dice in the state,
  so a saved game goes on the same way. It moves to `registry/apps/werewolf/src/` when the app is made.
- `tools/werewolf/bots.js` (`WWBots`): rule bots that decide from their own view. Later they are a seat's fallback
  when a model's move fails, as in Odd Word.
- `tools/werewolf-sim.mjs`: plays thousands of games under assumptions about how the players behave.
- `tests/werewolf.test.mjs`: the rules above, private information, refused moves, saved state.

The bots: the seer claims on its reveal day with all its checks, and in its last words; a faking wolf counter-claims
the seer and names the real one (or a good player) as a wolf; good bots believe a single claim, and of two claims the true
one with chance `read`; the witch saves the first night's victim and poisons a wolf she believes in; wolves kill a claimed
seer first and vote together. With no claim to go by, the good side shares one target a vote, a wolf with chance `sense`.
`sense` and `read` stand in for how well the players read each other; they are the only places a bot looks at roles.

## Step 1: what the runs say

`node tools/werewolf-sim.mjs --games 5000`, wolf win rate:

| How the players behave | random | 0.33 | 0.5 | 0.67 | 0.8 |
|---|---|---|---|---|---|
| nobody claims the seer | 94% | 81% | 65% | 45% | 28% |
| the seer claims on day 1, no fake | 77% | 73% | 56% | 37% | 22% |
| the seer claims, a wolf counter-claims | 83% | 89% | 76% | 54% | 34% |
| a wolf claims on day 1, the seer only on day 2 | 97% | 98% | 95% | 92% | 88% |
| a wolf counter-claims, the witch keeps her save | 91% | 96% | 89% | 76% | 62% |

Columns are `sense` (and `read`): how often the good side's talk lands on a wolf.

- The board favours the wolves unless the good side reads well: it takes about 0.6 to 0.67 for an even game. A game
  of chance is about 0.33 on day 1. So the game is only good if the models' talk carries real information; step 2
  measures that number for real models.
- A seer who hides while a wolf claims loses the game for the good side (the bots believe a lone claim), and a witch
  who keeps her save loses ground. These are things the prompts must teach, not rules.
- Length: about 2.3 days a game (2 to 4), about 30 calls with six AI seats (8 night, 10 speeches, 1 last words, 11
  votes; the wolves' kill counted as two calls), 56 at most, with ties in 25 to 40% of games. Deep thinking would add
  about one call a seat a day. That is about half of Odd Word's 78 calls in a four-round game.

## Next

2. Prompts for each role on lo-agents (memory per seat, each seat's private events only), all-AI games in Node and
   then in the app in watch mode, measuring how often good votes land on wolves, fake claims and the seer's timing.
3. A seat for the player, with the night's screens.

Sources: https://hi8.com/g/langrensha/guize, https://www.langrensha.net/strategy/2021092802.html,
https://werewolv.es/small-setups/playing-werewolf-mafia-with-six-players (wolves about 62% at six in their setup),
https://arxiv.org/html/2407.13943v1 (Werewolf Arena: models' seers reveal early; trust differs by model).
