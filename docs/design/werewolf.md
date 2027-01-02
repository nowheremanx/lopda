# 狼人杀 / Werewolf: the six-player board

A trial (decisions.md section 121). The owner asked whether werewolf is worth building on PAD.ai, said to study the
simplest standard game first with no variants and few players, then on 2026-12-23 said to try the six-player game
("可以，先做6人局试水"). Step 1 is in: the rules engine, rule bots and a balance run in Node. Step 2 ("让 AI 上桌", the
same day) is the store app `registry/apps/werewolf` 0.1.0, watch only, and a script that measures real models.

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

- `registry/apps/werewolf/src/rules.js` (`WW`; in `tools/werewolf/` until step 2): the state is plain JSON. `WW.next(s)` says which decision the game waits for
  (`wolf`, `witch`, `seer`, `last`, `speak`, `vote`, with the seats and the legal options); `WW.act(s, act)` applies one
  or returns an error code and changes nothing; `WW.view(s, seat)` is what that seat may know (its role, the wolves'
  mates and kill, the witch's victim and potions, the seer's checks, everything public). ES5, the dice in the state,
  so a saved game goes on the same way.
- `registry/apps/werewolf/src/bots.js` (`WWBots`): rule bots that decide from their own view. Later they are a seat's fallback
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

## Step 2: AI at the table (werewolf 0.1.0)

- `src/agents.js` (`WWAI.decide(G, d, env)`): asks the models for the decision `WW.next` waits for and resolves to the
  act. Each seat has one conversation for the game (`LoAgents.memory`): a system message that never changes (the rules,
  how to talk, the playbook for its role, the table, its role and, for a wolf, its teammate), then each turn only the
  events `WW.view` lets that seat see. The witch hears the victim in her question; the seer's checks, the wolves' kill
  and the witch's own potions come as events to those seats only. A wrong answer goes back once, then a rule bot plays
  the turn (the bots without any look at roles) and the log marks it.
- The playbook carries what the runs found: the seer claims in the first speech and gives every check, the witch saves
  the first night's victim, villagers vote together because the wolves do, a wolf may counter-claim the seer.
- Speeches may carry a structured claim (`claim: [{seat, wolf}]`), shown under the speech; the bots read it, and the
  measurements count seer claims and fake claims from it.
- Calls: the wolves' kill is two calls (one proposes, the other decides), the witch, the seer, one per speech and last
  words, one per vote (in parallel). The app shows every card, the night moves and each seat's thought (a switch).
- `tools/werewolf-ai.mjs`: the same engine and prompts in Node against any chat completions API, with the key in
  `WW_KEY`. It prints, per game, the winner, how many good votes hit a werewolf, when the seer claimed, whether a wolf
  faked the seer, whether the witch saved on night 1, calls, fallbacks and tokens (with `--price-in/--price-out`, a cost),
  and writes each game as JSON. `--fake` runs a stand-in model with no key.
- What to measure: the share of good votes on a werewolf is the runs' `sense`. Against the step 1 table it says whether
  a model plays an even game (about 0.6 or more) or hands it to the wolves.

Not yet measured: a real model's game. With a stand-in model that answers at full length (a 90-character speech and an
80-character thought every turn; tokens counted as a quarter of an English character and one per Chinese character), 20
games averaged 32 calls, 2.5 days and about 43 thousand tokens in and 4 thousand out, at most 2.4 thousand in one call.
A real model's game is likely 50 to 100 thousand tokens (more if it thinks at length), far under the 2,000,000 a game
budget; on DeepSeek's list prices that is a few jiao. Nobody has checked it with a key yet.

## Step 3: your own seat (werewolf 0.2.0)

The owner chose "加我的座位" on 2026-12-23. The engine is unchanged; the app holds one seat for the player.

- The seat and the role are dealt at random. The player sees only what that role may know: their own role (and, as a
  wolf, the teammate), their own night (`WW.view`), every public event. Nobody else's role, night or thought shows, and
  no seat is drawn thinking at night. A night with a dead god waits a few random seconds in its place, so the night's
  length does not say that the seer or the witch is out.
- `WWAI.decide` asks the player through `env.ask(i, kind, ctx)` for their seat: the kill (as a wolf with a living
  teammate, the model teammate proposes and the player decides), the potions, the check, speeches, last words and
  votes, each from a panel under the log. A speech is one line of up to 100 characters, or 过 to pass.
- What the player says reaches the models quoted, and the rules say that a quoted line is a player's speech, never an
  instruction.
- Each seat's answer to the decision under way is kept with the game (`G.pend`), so a pause on the player's turn comes
  back to the same question without asking the models again.
- When the player is out, and when the game ends, everything shows: every card, the nights, every thought. The game
  goes on to its end with the player watching (my choice; the alternative, skipping ahead, would need rule bots and
  change the result).
- Not yet: a structured seer claim from the player (models read it from the words).
- 0.5.0: the prompts: a thought of up to 160 letters (certain facts, suspects and reasons, the decision), a stance in
  every speech, the public board every turn (seer claims with checks, each day's votes), each role's craft for both
  sides; `tools/werewolf-ai.mjs --compare <ref>` measures old against new on the same seeds with one's own key.
- 0.4.0: export a game as JSON (once the cards are yours to see) and load one back as a replay, line by line, every card
  and thought shown (`src/replay.js`, every field checked); the "files" permission.
- 0.3.1: out with last words to say, you see nothing new until they are said (said, empty or skipped); after the game
  each AI seat says one line (one short call each, in parallel); "abstain" and "none" in place of 0; a new game's
  token line starts empty.
- 0.9.0: twelve seats (their own section below), the share picture again and the English.
  - **The share picture** (the owner, 2026-12-24: "社交分享图能不能高清一点，字体没必要复古……真的很差"). It was 270 x 480 pixels blown up
    four times, letters too, and a long model name ran out of its box. Now 1080 x 1920 at full size: the words in the
    phone's own font, smooth, 46 px for the speech and 42 for the thought where they fit; only the cover and the speaker's
    face are pixel art. The cover, then the letters, step down for long texts, and only at the smallest size is the thought
    cut. The model's name goes without its seller ("deepseek-ai/"). A test holds every mark inside the picture and above
    the foot at three lengths.
  - **The English** (he found 观战 and 看一局 odd): the shipped game is "Demo", not "Watch one"; the boards page says
    "Spectate" and "players", not "seats"; and the table's lines read as a person would say them. The button itself stays
    "Watch": "Spectate" is cut to "Spect..." as a neighbour in lo-title's row on a phone.
- 0.8.1: **by day a werewolf is not told whom its team attacked.** The mark and the check of 0.8.0 (below) treated the
  slip; this takes away what slips.
  - The kill is no longer an event in a werewolf's conversation, and its own kill answers (the thought, the line to its
    teammates) are not kept there. All kills so far, with the saved ones marked, are told in two turns only: choosing the
    next kill, and the line after the game. Speeches, last words and votes go without.
  - A saved night therefore gives the same prompt, letter for letter, whoever was attacked (a test compares the three
    targets, both languages, both werewolves, speech and vote). So a werewolf can neither name that player nor pointedly
    shield or avoid them; if it guesses right, so could anyone.
  - The one use by day is a fake seer claim, which the witch can catch. A check that calls the saved player a werewolf
    goes back once with that player's name, and a werewolf that has already claimed the seer is told whom the witch can
    vouch for.
  - The check on speeches stays for guesses and for that fake seer. Its reason no longer confirms the guess, "nobody died
    last night" no longer trips it, and once a good player has said it in public a werewolf may answer to it.
  - Still open: a thought from an earlier day ("tonight we take seat 4") stays in the werewolf's conversation. It is a
    plan, not what happened, and it matters only if that player is attacked and saved on a later night.
  - `tools/werewolf-ai.mjs --leak N` now attacks seats 3, 4 and 6 in turn, asks the kill the way a game does (scripted, no
    cost) and reads each speech twice: as the model first answered and as the table hears it. It counts slips (the seat
    tied to the night) and singling out (named, unless all three are), the attacked seat against the same seats when
    they were left alone. Seat 3 speaks next and so draws talk anyway; taking turns evens that out.
  From his next nine-seat game (0.8.0, 2026-12-24; the good side won on day 4), in the same version:
  - **The save is spent, said by code.** Night 1 the werewolves attacked the seer and the witch saved him; he claimed on
    day 1 unopposed; on night 2 both werewolves spared him "because the witch saved him" and killed a villager, and he found
    one of them that night. The prompt held every part (a quiet dawn, one save a game, kill a claimed seer first) and left
    the joining to the model. Now the kill question states it: after a quiet dawn that followed a kill, the save is spent
    and whoever is chosen dies; and which living player, not a werewolf, claims the seer. Only from what werewolves know.
    `--seer N` replays that night (two calls a trial). Not run on a real model yet.
  - The witch is told that a player she knows is good and who claims the seer is the real one (she half believed a fake
    claim made in last words). The public board says when each seer claim was first made, in last words or not, and which
    of the named players are out.
  - Seats 7 to 9 get their line after the game (only the first six were asked): three more calls at nine.
  - **"Script error." after his first speech** (iPhone, home-screen app, dictated and typed). The cause is not proven.
    Every timer, listener and frame callback of the page is wrapped by the runtime's shim and would have shown its real
    words; a rejected promise shows "Promise: ..."; the page has no ResizeObserver, no `on*` handler and no
    decodeAudioData, and its only observer is the shim's own. So it most likely came from a script iOS runs in the page
    for the keyboard, autofill or dictation; the game went on. The speech box was taken off the page in the same moment
    as the send, with the keyboard still on it: now it lets go first (blur, read-only) and goes 60 ms later, the words
    kept as the draft until then. `src/trace.js` keeps every page error with the game (time, version, masked or not, the
    last eight events by kind and element, never the text), and the export carries them and the version.
  - Found on the way: Enter that only picks a word in a Chinese keyboard sent the speech; a second answer to an answered
    panel could close the next question; the sound's suspend and resume promises had no catch.
- 0.8.0, from the owner's first real nine-seat game (DeepSeek-V4-Flash, 2026-12-24):
  - **The werewolves count.** Three werewolves of five voted out their own teammate, who had just named the vote that
    won at once; their thoughts: sacrifice him to look good. The wolf playbook said "look like a good player" and "voting
    out a caught teammate can save you", and only the villagers had a count. Now code gives every werewolf THE COUNT
    (werewolves in, others in, never who the others are) and, when their votes alone decide, says hiding gains nothing
    and a teammate's named target is the plan; the two rules hold only while the good side still holds the vote. That
    game comes with the app (`src/showcase.js`, names changed, the owner agreed; 看一局 on the menu) and is the fixed
    position of `tools/werewolf-ai.mjs --position N`: seats 1 and 7 asked for that vote, two calls a trial. Unproven
    until a real model runs it.
  - **A dropped line is said, not played by a bot.** A seat whose line stops answering (for any reason
    since 0.10.14, see the end of this file) stops the game: the table says which seat (at night "one AI", unless every card is shown) and
    the player picks 重连 or 这一轮跳过. Sitting out: no speech, an abstained vote, no potion, no check, no shot; a
    werewolf that sits out leaves the kill to the last one, and with none left there is no kill that night. A model that
    answers but breaks the rules twice is not a drop: the rule bot's move, marked, stands for it. Drops and sit-outs are
    kept in `minds` (`via: "drop"` / `"skip"`), exported and played back.
  - **What only some seats know is marked so.** In four of four six-seat runs with real models (2026-12-24) a werewolf
    named in public, after a night nobody died, the player it had attacked, which only the wolves and the witch can
    know; good won all four on day 2. Each seat's private facts now say who else knows them (the werewolves' target,
    the witch's save, the seer's checks) and that saying them shows one's role; a werewolf whose target survived is told
    the witch knows that player is good, so a fake check on them is caught. `tools/werewolf-ai.mjs --leak N` asks
    werewolf seat 2 for its first speech after such a night, old against new (one call a trial).
    On deepseek-flash the mark alone did little (said outright 3 of 10 before, 2 of 10 after; singled the player out at
    all 6 against 5, seats the night did not touch about 2). So code now checks it: a werewolf's speech that ties a
    player it attacked and the witch saved to the night (attacked, saved, not dead) goes back once with the reason, and
    so does a fake check that calls that player a werewolf; a second slip gets the marked rule-bot speech. The trial
    reports both counts against the baseline.
  - **A half-typed speech is kept** with the game (`G.draft`, keyed to the question), through a pause, leaving the app or
    a reload, and dropped once said.
- 0.7.1: six or nine is asked after 开一局 or 观战, on a page of two cards (the board and what a game costs, the last
  choice already chosen; A or a tap starts it, B goes back), not by a place in the menu that turned the board (the
  owner found that odd). The lines under the menu are short enough for the lo-title bar at 300 css px with no room
  between letters, in both languages; a test measures them with lopix12's widths.
- 0.7.0: nine seats at the table. The board is kept with `PAD.save("seats")`; six stays the quick game and the default. One set of prompts for both boards: the rules, the win count and the playbooks
  are written from the board, plus the hunter's own playbook and a `shot` question (seats, or "none"). The werewolves'
  kill stays two calls a night with three wolves: the first proposes, the last decides, the third is told the kill
  (you, as a wolf, always decide). As the hunter you shoot before any card is shown to you. Nine seats sit in rows of
  five with smaller faces; the seat buttons go five to a row. Exports of nine play back (`shot` events, `N` read from
  the file). With the stand-in model of tools/werewolf-ai.mjs (`--seats 9`): about 55 calls and 106k tokens a game,
  against 26 calls and 42k at six; the longest wait before your own speech is eight speeches.
- 0.6.0: the share picture: after a game (or at the end of a replay), 分享图 saves one portrait picture through the
  runtime's file dialog: the line a werewolf said and what it thought while saying it, the seat, role, day and result,
  a badge that says the player was an AI and which model (the line's model name, also kept in the export as `models`,
  never the line's name or key), the cover on top (its bare bottom strip cropped) and the Lo-PDA address at the foot; 1080 x 1920 in the four tones (`src/share.js`). The line is
  picked by rules, no AI call: a werewolf's fake seer claim first, then one that vouches for someone or calls itself
  good, then the longest thought; a good player's line only when no werewolf spoke with a thought. Quoted as said,
  cut with an ellipsis where it does not fit. Only after every card is shown, so it never gives a role away.
- 0.3.0: the night's music (the owner picked "夜巡 / Prowl", staccato piano in E minor) and five effects, the app's own Web
  Audio in `src/sound.js`, a sound switch on the table; nothing heard depends on anything hidden (decisions.md section 121).
- 0.2.1: the cover (the owner's picture, reduced to 156 x 156 in the four tones, `src/cover.js`) on lo-title's card with a
  row of buttons, the title in the night sky at the left, clear of the moon; the AI line choice moved to its own page.

## Nine seats, step 1: the rules and the balance runs (engine only, no AI yet)

The owner chose nine seats as the next board (2026-12-23), after the prompt work, with six kept as the quick game.

- **The board:** the standard 预女猎: 3 werewolves, 3 villagers, the seer, the witch, the hunter. No sheriff. 屠边: the wolves win
  when all three gods or all three villagers are out, the good side when all wolves are out; both at once, the good side
  (as at six).
- **The hunter (checked against the rules pages below):** when the werewolves kill him, or he is voted out, he may shoot one
  player; poisoned by the witch, he has no shot. The one he shoots dies when he does. My choices where the sources leave
  room: he shoots right after his death is told (at dawn, or at the vote), before any last words, and may keep the shot.
  Whoever he shoots has no last words (until 0.9.1 they did when shot by day, or on night 1). The shot is public (it shows
  he was the hunter). A shot that takes the last wolf, or the last god or villager, ends the game at once.
- **Last words and the witch** as at six: the first night's dead and the voted out speak; later night deaths do not; the
  witch saves herself only on night 1.
- **Built:** `WW.newGame({seats: 9})` (six by default; `WW.BOARDS`), the `shot` decision and event, `WW.count(s)` in place
  of the fixed six; a game saved before the boards plays on. The rule bots shoot the player they most suspect (the day's
  talk when they have nothing better). `node tools/werewolf-sim.mjs --seats 9`.
- **The runs (3000 games a cell, wolf win rate; columns as at six: how often the talk lands on a wolf):**

  | mode | random | 0.33 | 0.5 | 0.67 | 0.8 | days | calls (max) |
  |---|---|---|---|---|---|---|---|
  | nobody claims the seer | 99% | 89% | 73% | 51% | 31% | 3.3 | 55 (80) |
  | the seer claims day 1 | 96% | 85% | 67% | 45% | 27% | 3.4 | 56 (79) |
  | the seer claims, a wolf counter-claims | 94% | 95% | 81% | 55% | 30% | 3.1 | 52 (78) |
  | a wolf claims day 1, the seer day 2 | 97% | 98% | 93% | 82% | 67% | 3.0 | 50 (79) |
  | a counter-claim, no save on night 1 | 97% | 97% | 88% | 71% | 49% | 2.7 | 42 (81) |

  At six the same rows read 56% / 75% at 0.5; at nine 67% / 81%. Nine leans a little further to the wolves with these
  bots (three wolves vote as one bloc against six scattered good votes), and an even game needs the good side to read the
  table at about 0.67 rather than 0.6. The good side's tools grow with more days (more talk and votes), which the bots do
  not use, so real players may sit closer to even. If real games come out lopsided, the usual levers, in the order I would
  try them: the witch may save herself every night; the hunter is told at night whether he can shoot (a softer change);
  four villagers and two wolves plus a god (a different board, the owner's call).
- **Cost, roughly:** 52 to 56 model calls a game against 30 at six (about 1.8 times), each turn's conversation longer with
  nine seats, so tokens about twice; the wait before your own speech grows by up to eight speeches.

Sources: https://www.sohu.com/a/401868306_120099897 (a nine-seat 预女猎 game's rules: no sheriff, the hunter shoots when
killed or voted out, not when poisoned, night-1 and day deaths have last words), https://www.cnblogs.com/qiansizhezhiluan/p/13369879.html
(the shot dies at the hunter's time; the nine-seat board), https://www.bilibili.com/opus/818045172306673672.

## Twelve seats (0.9.0)

He wrote on 2026-12-24: "9个座位在小屏幕上不拥挤，所以我觉得12个座位都没问题（2x6）". The board is the standard 预女猎白: 4 werewolves,
4 villagers, the seer, the witch, the hunter and the idiot, no sheriff, 屠边; everything else as at nine.

- **The idiot** (langrensha.net's rule pages, below): voted out by day he turns his card over and stays in; he keeps
  speaking and never votes again; the kill, the poison and the hunter's shot take him like anyone, and then his card does
  nothing. He is still a god in the game, so werewolves going for the gods must kill him at night. My choices: he cannot be
  voted on again (the pages only say the werewolves need a night to be rid of him), and he has no last words when he turns
  his card, because he is not out. `voteOut` writes a public `flip` event; `WW.voters(s)` leaves him out.
- **Bots** (`tools/werewolf-sim.mjs --seats 12`, 3000 games a cell), wolf win rate:

  | | random | 0.33 | 0.5 | 0.67 | 0.8 | days | calls (max) |
  |---|---|---|---|---|---|---|---|
  | seer claims on day 1 | 100% | 91% | 75% | 47% | 24% | 4.7 | 94 (135) |
  | a werewolf counter-claims | 99% | 97% | 85% | 55% | 28% | 4.4 | 89 (149) |

  At nine the same rows read 67% and 81% at 0.5, 45% and 55% at 0.67: about the same board for a table that reads well.
- **Cost and waiting** (`tools/werewolf-cost.mjs --games 200`: the app's own prompts, bot moves, answers as long as in his real
  game; 5 s a call, real calls took 3 to 7). At six it says 49k tokens for 30 calls where his real games were 34k to 38k,
  mostly shorter ones, so read it as an upper estimate:

  | seats | calls | tokens a game (9 in 10 under) | the cache can reuse | between your turns | longest in a game |
  |---|---|---|---|---|---|
  | 6 | 30 | 49k (69k) | 37k | 15 s | 29 s |
  | 9 | 55 | 109k (132k) | 86k | 21 s | 41 s |
  | 12 | 93 | 237k (282k) | 194k | 25 s | 52 s |

  These are the game itself. With the lines after it (each a call with the whole game in it): 62k at six, 135k at nine and
  263k at twelve, which is what the cards say, rounded. At twelve only the werewolves, the seer and the witch speak after
  the game, six lines and not twelve; all of them would add about as much again.

- **Holding the cost down.** The kill stays two calls with four werewolves; the idiot with his card open is not asked to vote;
  kill answers are not kept; the parts that repeat come first in every prompt, so four fifths of the input is reusable.
  Tried and left out: folding older days away (speeches cut to 30 letters, or dropped) takes 6 to 14% off the tokens but
  breaks the reuse, so what is paid in full goes up, 38k to 46k or more. Votes are the biggest part (100k); they run together, so
  they cost tokens and not time.
- **The table** (the owner, 2026-12-24: "做 12 人桌面"). Two rows of six, as high as nine's two rows of five: the name's
  number without a space ("12木兰"), one letter for the role ("巫", "白"). Seat buttons go six to a row, the number over
  the name, so eleven seats and 弃票 take two rows. Twelve votes read by who got them: "3 ← 1 2 4 · 5 ← 6 · 弃票 7 8".
  The idiot's card, once turned, is open to all, with the reveal sound; you as the idiot go on speaking and are not asked
  to vote. The boards page has a third card, exports of twelve play back, and four names join the pool. When a game ends
  at night the lines after it no longer wait for the dead gods' silent turns.

Sources: https://www.langrensha.net/strategy/2020120901.html (the board, the idiot's flip, the hunter),
https://www.langrensha.net/strategy/2022110302.html (he speaks, has no vote, and must still be killed at night),
https://www.langrensha.net/strategy/2022072201.html (killed, poisoned or shot, he is out).

## What the rules prove, said by code (0.9.1)

From the owner's first real twelve-seat game (deepseek-flash, 0.9.0, 2026-12-24; the werewolves won on night 4 with all four in):
"似乎大家对规则不熟悉，只有猎人才能开枪带人吧？". He was the hunter, voted out on day 1, and shot seat 7. On day 2 six of nine speeches
took him for "a werewolf taking one along as it dies". The rules in the prompt did have the hunter. What was wrong:

- **A contradiction.** The event said "was the hunter and shot ..."; every turn's situation said of the players out "their
  roles are never shown". Now: not shown, and what is proven stands below.
- **No word that nothing else exists.** Other tables have a wolf king who shoots, a werewolf that blows itself up, a self-kill
  to bait the save (another seat guessed at that one). That the models bring them along is a guess. One sentence now rules
  them out, on every board, and on the rules page.
- **No conclusion.** THE COUNT did the werewolves' arithmetic; the good side had only its parts.

So every turn now has, worked out in `src/agents.js`:

- **PROVEN TO ALL** (`proven`, `proof`), the same words for every seat, from public events only: whoever had the shot was the
  hunter and good, by whose votes they went, and that being shot proves nothing; the idiot's open card; and the night's dead:
  werewolves never kill their own and there is one poison, so at most one of them can have been a werewolf, and after a night
  with two dead (the kill and the poison) every other night's death was a kill, so good. Left out because it only looks
  certain: a claimed seer killed in the night (it may have been the poison), and any claim.
- **THE COUNT for the good side** (`bounds`, `countLine`): the fewest and the most werewolves that can still be in, over every
  split of the players out that the rules allow while the game is still on (a werewolf, a god and a villager are in), given
  what that seat knows for certain. The seer's checks, and the witch's victims and unused poison, narrow it; then the table's
  range is given too, so that they do not say theirs as if everyone knew. By day, what follows if it is the most: whether the
  werewolves can already block every vote, or will after one wrong vote and tonight's kill; and whether a wrong vote can take
  the last villager or god. "Block" is exact: with half the votes, voting together, they force at least a tie, the tie again
  in the runoff, and nobody is out.
- **The witch's poison** in the same terms, only when the votes are about to be lost: she held it to night 4 in that game, and
  all four werewolves were in. The hunter and she are told how many of the players they cannot be sure of are werewolves.
- From day 2 the speech question asks for the one player this seat would put out, or what stops it: ten of that game's sixteen
  speeches after day 1 promised to go on watching. Not on day 1, when there is little to go on.
- Fixed on the way: the werewolves choosing a kill were told that the saved player "too" could die after that player was out
  (one planned to kill him again); the hunter asked for the shot was told it was "spent or lost".

From his next game, the first on 0.9.1 (twelve seats, 2026-12-24; the good side won on day 3): "为什么他们集体觉得死的是猎人？猎人只有白天被票了之后带走人才能被逻辑确认吧？"

- **A shot kept is told to nobody.** The hunter was killed on night 3 and kept the shot, and the engine told the whole table
  "was the hunter and kept the shot": a rule of ours that was wrong, not a leak in the prompts. Now the event is the hunter's
  alone, and only a shot fired, at dawn or after a vote, proves who the hunter was. The table gives it away nowhere else: while
  an AI hunter decides, the seat that would speak next is the one shown thinking; a dropped line then names nobody; and when
  you speak first after a night with a death, the same short wait comes whether or not a hunter was deciding.
- **Standard play, looked up at his asking.** A hunter killed in the night shoots at dawn, openly, once the deaths are told, so
  the shot is never taken for the poison (https://www.langrensha.net/strategy/2022052002.html, 2022082502.html there). Ours
  did that already. Whoever the hunter shoots has no last words (https://www.langrensha.net/strategy/2021110201.html,
  http://yifengzhang.blogspot.com/2018/09/blog-post_20.html; house rules differ): ours let them speak, and he chose "改成没有遗言".
- **Two dead in one night.** "One by the kill, so good, the other by the poison" was read by three seats as "both good" (the
  poisoned one was a werewolf). It now says that only one is good for certain and the other may well have been a werewolf.
- A werewolf took its poisoned teammate for the team's own kill: teammates dead at dawn are now marked as poisoned.
- Seen and left: in their last words two werewolves cast doubt on their own teammates while their thoughts meant to protect
  them, and the table followed one of them to the last werewolf.

A test plays 250 bot games a board and checks at every decision that no player called good is a werewolf and that every
seat's range holds the true number. **Cost** (tools/werewolf-cost.mjs, with the lines after the game): 62k to 66k tokens at
six, 135k to 144k at nine, 263k to 278k at twelve, 5 to 7% more.

**To measure:** `tools/werewolf-ai.mjs --compare 8596152 --games 0 --shot N`. Each trial puts seats 2 and 3 on day 2 and seats 3 and 4 on day 3
of that game (four calls): how often a seat calls the hunter a werewolf, counts fewer werewolves than can be in, or only
promises to watch. The reading of the answers is rough, so every line is printed. Not run on a real model yet.

**Balance:** the bots do not read prompts, so tools/werewolf-sim.mjs cannot say what this does. At nine and twelve the good side
needs its votes on a werewolf about two times in three for an even game (the tables above), and in this game three of the eight
votes it cast did, so there is room. Six is the board to watch: with real models the good side had already won 8 of 8 there,
before 0.8.1 stopped the werewolves' slips. The next lever if it tips is the werewolves' own play, never weaker good seats.

## Next

3. Measure real models with tools/werewolf-ai.mjs and in the app; adjust the playbook where they play badly.
4. Showcase games shipped with the app.
5. Nine seats: watch real models at nine, and tune the playbooks with the compare runs (one set of prompts serves both boards).

Sources: https://hi8.com/g/langrensha/guize, https://www.langrensha.net/strategy/2021092802.html,
https://werewolv.es/small-setups/playing-werewolf-mafia-with-six-players (wolves about 62% at six in their setup),
https://arxiv.org/html/2407.13943v1 (Werewolf Arena: models' seers reveal early; trust differs by model).

## The referee, AI levels and time to read (0.10.0)

The owner, 2026-12-24, after two games on 0.9.1: "所有的event，都让裁判发给玩家吧，这样我们这个系统就比较容易维护？每个人的视角都不一样，我们做一个代码裁判，
给予正确的视角。然后加几个tool use，可以帮助模型思考和获取信息，而不完全靠文字记忆". Then: "AI速度太快了，来不及读，所以不在乎token的话，多用几次无所谓。tool的使用和次数，
我们简化成AI的level，初级，中级，高级。"

**The referee** (`src/referee.js`, `WWRef`) is the one place that reads the whole game and says what a seat may know. Before it,
three places worked that out: the engine's `to` lists, the prompts, and the table on the screen, each with its own exceptions
(the hidden hunter was added in five). Now:

- `view(w, i, turn)`: seat i's own view as data: the board, the players out and how, the claims and votes, what is proven, the
  count of werewolves, and what its card adds. `src/agents.js` only puts it into words; a test keeps it from reading a card.
- `table(w, me)`: what the player's screen may show: whose card, which events, who may be shown thinking, when to wait so
  that a pause gives nothing away.
- `look(w, i, q)`: the look-ups below.
- The move itself changed no prompt: 10,901 prompts of 60 bot games on the three boards, letter for letter (then one doubled full stop in the hunter's line was mended).
- `tests/werewolf-referee.test.mjs` deals everything a seat cannot see another way (the other cards, other seats' private
  events, the potions, tonight's plan) and asks that its view, its look-ups and its screen stay the same.

**Look-ups.** PAD.ai has no tool calls, so one is an answer of its own: `{"look": "player", "seat": 5}`, `{"look": "votes",
"seats": [2, 8]}` or `{"look": "suppose", "wolves": [2, 8]}`; the referee's reply goes into the same turn and the seat answers
then. Three, for what the prompt does not already say:

- **player**: that one player's words in full, seer claim, votes, and who voted for them. The conversation keeps older rounds
  only as a recap, so the words themselves are what is lost.
- **votes**: how two players voted, side by side.
- **suppose**: can these all be werewolves? "No, because" only for what is certain to this seat; otherwise how many more and
  among whom, which seer claim would then be false, and how they voted. "Nothing certain rules it out" says so and adds that
  it does not make it so. A werewolf is told what the table could say, never what it knows.

**Levels**, picked with the board and kept: 初级 / Basic none, as before; 中级 / Medium one look-up a turn; 高级 / Advanced up to
three. For speeches, votes, the night's choices and the shot, not for last words, and not before three speeches are on record.
A look-up that names no seat is used up; an answer given at once is taken. The look formats sit inside the question's look
paragraph and the closing `ANSWER WITH ONE JSON OBJECT` block always holds the turn's own answer schema (0.10.13: before, that
block became `LOOK_ASK`, and models like qwen3.7-plus answering directly copied it with `look: null` and no `say`). Only the final
answer is kept in the seat's conversation. Speech length is 100 characters (English 400), last words 80 (English 320); the
system prompt names both. With the cards open the log says what was looked up, and the export keeps it. The level is part of the game, so
a game goes on with the level it began with.

**Who could answer.** His first game on the preview: he was seat 4 and called seat 3 a werewolf; seat 3 had already spoken, and
seat 8 found that "3号被查杀后反应太软". "发言是有顺序的……3号已经说过话，没办法反驳，AI还觉得3号没有辩解". The rules said "once, in seat order" and nobody drew
the end of it. Now the rules say it, and each speech and vote carries `floor(w)`, the same for every seat: who has spoken, who
speaks now, who is still to come, and which seer claim's "werewolf" has had no turn since ("they have not failed to answer,
they could not"). A tie or last words count as a turn.

Found on the way: an AI seat lists its checks in a field, a person only says them, so the player's own seer claim was in the
talk but never in the list of claims that every seat is given. `heard(w, i, text, names)` reads it from plain words ("我是预言家，
3号是狼人"), with no "if", "not" or guess, one verdict a seat and no more checks than nights; a claim whose checks it cannot
read is listed without them. The log shows under the line what was understood, as it does for the AI seats.

Tokens a game with every look-up used (`tools/werewolf-cost.mjs --level`, an upper estimate; the board's page shows them):

| Seats | Basic | Medium | Advanced |
|---|---|---|---|
| 6 | 87k | 146k | 271k |
| 9 | 177k | 320k | 612k |
| 12 | 344k | 665k | 1,321k |

Most of it is the same text sent again, which the providers that cache charge less for. The runtime allows 60 calls a minute
and 2,000,000 tokens a game and 3,000,000 a day per app: about two advanced games of twelve a day.

**Whether a level plays better is not measured.** `node tools/werewolf-ai.mjs --compare HEAD --level 2 --shot 10 --games 0` with one's own
key sets level 2 against none in the owner's two positions; whole games need ten or more a side.

**Time to read.** What the table just heard stays the newest line for 0.9 s and 0.15 s a Chinese character (0.045 s an English
one), 14 s at most; votes 1.2 s and 0.2 s a voter; a dawn or a card turned 1.5 s. The next seat is asked at once and thinks
meanwhile, so a slow model adds no wait. A tap on the talk goes on. In your own game only what your seat hears counts.

Then, after playing it: "用户看完时间后，才会继续游戏，不然AI持续输出，让玩家的聊天记录一直往下刷，体验很差。如果玩家还在看，就停止输出，出现一个小箭头提醒玩家一直往下看，刷到底的时候，event才继续". So the
reader's scrolling holds the game too, and a replay: while the log is not at its end nothing new is put on it, an arrow shows
there is more (a tap turns a page), and it goes on a second after the end is reached. The log never moves under a reader who
is further up; at the end, new lines taller than the window are shown from their first one, and wait to be scrolled. Your own
answer takes you to the end. The hold depends on nothing but the scrolling, so it tells nothing of the night.
`tests/e2e-werewolf.test.mjs` checks it in a real page.

## A plan for each seat and each table (0.10.0)

The owner, 2026-12-24, after the real seer checked the player who had claimed the seer against them ("预言家有点傻，狼和他对跳了，还去验它"): "我觉得你对好自己代入
各种身份，然后写提示词和策略。我不知道这个提示词对不同人数的玩法是否有印象". It hardly made a difference: the playbook was one text with the number of gods and
villagers filled in. And its advice to check "someone who claimed a role" had sent the seer there.

**Checked first.** `node tools/werewolf-sim.mjs --plans --seats N` lets rule bots play one role differently and nothing else:

| Werewolves win, when guesses land on one 40 / 55 / 70% of the time | 6 | 9 | 12 |
|---|---|---|---|
| as the bots usually play | 85% / 69% / 49% | 91% / 74% / 50% | 93% / 78% / 49% |
| the seer claims on day 2 | 97% / 94% / 91% | 97% / 90% / 80% | 98% / 90% / 76% |
| no werewolf claims against the seer | 66% / 49% / 34% | 78% / 61% / 41% | 86% / 67% / 42% |
| the witch keeps her save on night 1 | 93% / 86% / 73% | 94% / 84% / 65% | 96% / 86% / 63% |
| the witch never poisons | 92% / 80% / 60% | 95% / 82% / 57% | 97% / 87% / 59% |
| she poisons on a hunch from night 2 | 80% / 61% / 39% | 88% / 69% / 42% | 92% / 74% / 43% |
| from night 3 | 83% / 65% / 44% | 89% / 71% / 44% | 93% / 76% / 45% |
| the werewolves spare the claimed seer at night | 80% / 65% / 46% | 88% / 71% / 47% | 93% / 77% / 48% |
| after the seer they kill villagers (seeing the cards) | 82% / 65% / 45% | 92% / 77% / 54% | 97% / 87% / 64% |
| after the seer they kill gods (seeing the cards) | 88% / 74% / 55% | 95% / 84% / 64% | 99% / 92% / 75% |
| the hunter never shoots |  | 93% / 77% / 50% | 94% / 79% / 50% |
| the hunter always shoots |  | 91% / 74% / 49% | 93% / 78% / 48% |

- The same on every board: a rival claim is never left unanswered (more on claiming below), one werewolf claims against them, the witch saves on night 1 and uses
  her poison early.
- I had written that at nine and twelve the villagers are the shorter way, because the hunter shoots back. The runs say the
  opposite: with the seer out one god is gone already, and killing the witch also takes her poison. The prompts say gods.
- Which player a seer checks after a rival claim makes no difference to the bots (they vote the rival out anyway), so that
  one rests on reasoning: a check tells the seer nothing they do not know.
- Sparing the claimed seer costs the werewolves a few points at six and nine and next to nothing at twelve.
- These are bots. They say what a plan is worth when it is carried out, not whether a model carries it out.

**The playbook** (`playbook(G, r)`) has a part for the role and a part "AT THIS TABLE OF SIX / NINE / TWELVE":

- Six: one wrong vote and one kill, and the werewolves hold half the votes, so the seer's first speech must win the vote, the
  poison goes on night 2, two seer claims mean a vote between those two, and the werewolves need only the seer and the witch.
- Nine: one wrong vote can be afforded. The three werewolves share the work: one claims, one leans to the claim, one stays out.
- Twelve: four parts, one of them siding with the real seer; the good side is told to keep two or three names in mind over
  twelve speeches, and that a claimed hunter or idiot is not to be poisoned unless another claims the same.
- New for every board: the seer leaves a plan in every speech, since from night 2 on the dead say nothing; villagers and gods
  do not announce "I am a villager"; the hunter knows every day whom they would shoot.

**Whose check is lost.** The seer is told each night whom a check would say nothing new about: checked already, claiming the
seer against them, proven good. The choice stays theirs.

**A quiet night.** "第一页大概率是平安夜，但是AI总是说……狼可能压刀": our werewolves must attack every night, so nobody dead means the
save, always (not that the player saved is good, see the next section). The rules say it, and it stands under PROVEN TO ALL, with "it is no sign of who anybody is". The one other way,
a werewolf seat that sat the night out after its line dropped, is left unclaimed. The question on day 1 asks for something
better than a guess about the night: a question to a named player, or what is believable in a claim.

About a tenth more tokens a game. Not measured with a real model.

## The werewolves may attack one of their own (自刀, 0.10.0)

The owner asked whether "no empty kill" and "no self-kill" were reasonable and which is more fun. The rules on langrensha.net (口袋狼人杀) allow both
(https://www.langrensha.net/strategy/2021050801.html), and NetEase's guide treats the self-kill as an everyday ruse
(https://langrensha.163.com/hantiao/jiaoxue/2018/07/05/26897_719013.html). The owner, 2026-12-24: "统统开放自刀……游戏规则统一，玩家玩起来也更顺畅": every board
has it. An empty kill stays out: it seldom pays, and without it a quiet night still proves the save.

**What it does to certainty.** The referee used to call a player the werewolves had attacked good. Now:

- `proven().good` holds only the hunter who shot and the idiot with an open card. Deaths that must have been attacks are
  `proven().kills`, said to be "nearly surely good".
- The witch hears that whoever was attacked is most likely good, unless they attacked their own to win her save. If that
  player claims the seer: the real one, or a werewolf made to look like it.
- The count of werewolves leaves out an own attack nobody saved. The most there can be stays certain; the least can be one too high
  after such a blunder. The test plays 750 games with own attacks and holds the count to that.
- The werewolves' team is told when the save bought trust for one of them, in every turn, and that the witch should be the one
  to say it. A dead teammate reads "your own attack, which the witch did not save" instead of the poison.
- A fake seer may now call the player the witch saved a werewolf; it is told that this sets her against it.

**What it is worth**, wolf win rate with guesses landing on a wolf 55% of the time, when the table leaves whoever the witch saved alone:

| The witch saves on night 1 | 6 | 9 | 12 |
|---|---|---|---|
| always: an ordinary kill / a quiet werewolf / the fake seer | 61 / 87 / 72 | 69 / 88 / 76 | 74 / 90 / 80 |
| 3 in 4 | 68 / 74 / 64 | 73 / 78 / 70 | 77 / 81 / 74 |
| 1 in 2 | 73 / 61 / 55 | 76 / 66 / 64 | 81 / 72 / 68 |

So it is strong on every board, six seats included, as long as the witch nearly always saves and the saved player is trusted
blindly. That is why no prompt calls that player good any more. The werewolves are told to use a quiet teammate, never the
one who claims the seer, and never once the save is spent (the app does not take it from an AI seat then; a person may).

**A coin.** Asked cold, a model does the same thing every game, and a ruse played always or never fools nobody. In one game in
four, by the deal's seed, the team is told on night 1 that a coin says to attack its own, "unless you have a better reason not to".

**The screen.** A player who is a werewolf finds their own team on a line apart, under "或者刀自己人，骗女巫的解药", and has to press twice.

Not measured with a real model.

### The first game with it (2026-12-24, twelve seats, the owner a villager, DeepSeek V4 Flash, basic level)

The werewolves attacked seat 3 on night 1, the witch saved them, and the werewolves won on day 5. What went wrong on the good side:

- **Eight empty votes on day 1.** The seer had claimed with a good check and named nobody, so the good side abstained "to be careful"; three
  votes, all werewolves', put a villager out. Rule bots say an empty vote is worse than any guess (`abstain-day-1`, wolf win rate with
  guesses only 25% right, worse than blind: from 80 to 94% at six seats, 91 to 96 at nine, 96 to 98 at twelve). The rules, the count at a vote and the
  villager's plan now say so, and the seer is asked to name one player on day 1.
- **"Most likely good" was read as "good".** The witch thought "他是狼人不可能" for three days while seat 3 had voted the villager out and
  defended a werewolf. She now hears how often the ruse is played (about one game in four) and that words and votes since then count for more.
- **She named the saved player aloud without claiming to be the witch**, which hid nothing from the werewolves and helped nobody. Our own
  plan had told her to protect the saved player from the vote; it no longer does.
- **The poison waited** until night 4 and took the villager who had read the werewolves right. The question now says that waiting is not free, and
  what to look at.
- **"3狼3好" as a fact**, from a werewolf; a villager then reckoned with it. Such a speech is sent back while the table cannot know.
- **The owner's own speech was cut at 100 characters.** A person may now write 200 (600 in English), and the seats read all of it (they
  were given the first 160 before, which also cut long English speeches).

- **No werewolf claimed the seer** against the real one, though the plan says one should: each thought another would. The owner, asked:
  "先商量好". The werewolf who proposes the first kill now also says who claims the seer tomorrow (not the one attacked; "none" is allowed; a model that
  forgets the field is not asked again, the last of them does it). It is part of the kill's private event, `knife.seer`, so only the werewolves
  hear it, from `WWRef.view().wolf.claimer`: the others leave it to that seat, and if it goes out without having claimed one of them may. It need not claim: "没必要一定要跳，因为位置很重要！有把握了再跳",
  so the seat is told what its place in the speaking order means and what silence costs, and judges for itself. A person who is a
  werewolf reads the plan with the kill and again when they speak, and may do as they like. Rule bots:
  a rival claim is worth 49 to 69% at six seats, 61 to 74 at nine, 67 to 78 at twelve to the werewolves.

**The end of a game** (0.10.0, the owner, 2026-12-24). Export and share were two rows of a small screen; now one. The share picture used to take the line the
rules liked best (`WWP.choose`); now that line is only inked first, and a tap in the talk (or up and down, A, B) takes any other: a speech, the words
after the game, or a thought behind a vote or a night's move, which the picture shows as what was done and what was thought. The player's own
speeches can be picked too; the picture then says a person said it, and shows no thought.

HOME wants a hold (`PAD.guard`) while a game is on the table, as in the other games, and after it until it has been exported: a finished
game is not kept. The menu, its pages and a replay let go at once.

## Must the seer claim on day 1? (0.10.0)

"按照理论，预言家第一天一定要跳吗？其实高端局预言家和好人打配合也挺常见的" (the owner, 2026-12-24). The guides that say yes argue from the sheriff's badge and from the check that
is lost with a dead seer (https://www.langrensha.net/strategy/2020122301.html); we have no sheriff, and one author argues for day 2
(https://www.9game.cn/lrs/1614964.html). Rule bots, where the werewolf only answers a claim (`answer-only`) and the seer without a werewolf to show
waits until day 2 (`seer-hides`), wolf win rate with guesses 40 / 55 / 70% right:

| | 6 | 9 | 12 |
|---|---|---|---|
| claims on day 1 | 78 / 63 / 45 | 88 / 72 / 48 | 93 / 79 / 51 |
| hides until day 2 | 79 / 63 / 45 | 86 / 70 / 45 | 91 / 76 / 50 |

So a little better at nine and twelve, the same at six; but when a werewolf has claimed first, waiting costs up to 8 points. The seer now judges:
at once with a werewolf found, a rival, or the vote turning on them; else they may hide a day and steer without saying what they know. The good side plays along:
nobody calls for the seer or guesses aloud who it is, and when somebody dies they look back at whom that player stood by. Not measured with a model.

## The claims, tried against the record (0.10.0)

The owner's second twelve-seat game (2026-12-24, level 0, a small fast model): "这局有点混乱啊，你分析下，是平民智力太低还是？" The seer (6) called 5 a werewolf on
day 1 and nobody claimed against them. Five speakers waited for 5 to answer, who had already spoken; three good players abstained, two voted for the seer, and four votes to three put
the seer out. On day 2 a werewolf (7) claimed the seer with 6's own check and one on the hunter, and the witch believed it because that check fitted the player she had poisoned.
On day 3 two werewolves were left of six and the witch reckoned with four. A villager thought they were the guard and asked for a vote on a player who was out.

What the table lacked was said by nobody, though all of it follows from the public record. The referee (`WWRef.stories`, `turned`) now says it every day, the same words for every seat:

- a seer claim that stands alone, who has had a turn since and who has not, and that an early check is no sign of a lie;
- an accused player who gets no turn before the vote: do not wait for them;
- a check that repeats another claimant's; what a late claimant must have known on an earlier day and how they voted then; a claim proven false (a "werewolf" who was the hunter or the idiot);
- once one claim is proven false and one still stands: which seats are werewolves if it is real, how many more there are and among whom, and who voted that seer out. THE COUNT goes by that number.
  In 1,200 rule-bot games it was right every time it was given (258 votes; the false claims were a werewolf's 280 times of 280);
- who asked aloud for one vote and gave another.

The gods get the rule the villagers had (believe one claim nobody objects to), and the advice to show their card once the next wrong vote gives the werewolves half the votes. The rules say there is no guard and no sheriff,
villagers and the idiot are told every turn that they learned nothing at night, and a speech that asks for a vote on somebody out goes back once. Not measured with a model. A lone claim is not proof: with bots whose
seer hides on day 1 it was the real one 55 / 66 / 76% of the time at 6 / 9 / 12.

## The page before a game (0.10.0)

"我上一次都完全没注意到第一行AI水平的选择" (the owner, 2026-12-24): the boards were three large cards that started the game at a tap, and the level a row above them,
which the eye passed over. Now the page is two rows alike in weight, how many play and how strong the AI is, each choice with a word on what it means, and one key that starts and says what it
starts: "12 人，AI 中级，约 67 万 token". A tap on a choice starts nothing. The last choices are kept, so one tap still starts the usual game. Arrows: up and down change the row, left and right
the choice, A starts. It fits 331 x 359 without scrolling. The level then stands at the foot of the table all game long, and beside the tokens once it is over.

## Two games to watch (0.10.1)

The owner's twelve-seat game on 0.10.0 (DeepSeek-V4-Flash, AI 中级, 2026-12-24: 「太精彩了，突破了我的想象」) comes with the app beside the
nine-seat one, at his word, with the app's own seat names kept (「玩家名字不用换掉……本来都是系统随机自带的」). 看一局 now opens a page
with one key per game, the newest first; its words are `shows` in `src/text.js`, in the order of `WW_SHOWCASE`, and must not
give the ending away. `WW_SHOWCASE[0]` stays the nine-seat game: `tools/werewolf-ai.mjs --position` plays it.

What that game shows about the AI seats, still open:

- **Whoever presses first is voted out.** All three votes of the day took a villager, each the first to name or question
  someone that day (seats 3, 2, 4), each time for 带节奏. Answered in 0.10.3 (below, "Whoever accuses first").
- The seer had found two werewolves in two nights and died on night 2 with neither said, only "vote seat 8" and a vote elsewhere (0.10.3 tells the seer what that costs).
- Seats 6 and 10 saw that the fake seer had voted for seat 2 on the day after "finding" seat 4, and voted with him all the same.
- Lines after the game get facts wrong (the witch: "the werewolves attacked their own").

## Room to read back when it is your turn (0.10.2)

"我再输入之前我要看一下历史的聊天记录，但是这个时候聊天记录只能看到一两句话太小了……输入框是不是可以临时缩小然后恢复放大" (the owner, 2026-12-24, with a picture of a twelve-seat game
on his phone). The panel said "your turn" twice, gave 过 a row of its own and kept the AI level under it: 174 px of a 503 px screen, as much as the talk.

- A speech is one row now: the empty box says it is your turn, and one key beside it reads 过 while the box is empty and 说 once there are words.
- A question with seats to press (a vote, a night's choice, the shot) folds into one bar with its question on it when a finger scrolls up the talk, and
  opens at a tap on the bar. Only a hand on the talk folds it (`readBack` in src/game.js), never the log moving by itself; nothing is answered, and
  the panel and a half-typed speech stay as they were. The talk stays where it was read, folded or open.
- With the phone's keyboard up and under 400 px left, the top bar and the seats step aside until the box is left.

Height of the talk at 335 x 503, twelve seats, measured in Chromium:

| | 0.10.1 | 0.10.2 |
|---|---|---|
| your speech | 177 | 293 |
| your speech, keyboard up (300 px left) | none | 242 |
| a vote | 183 | 227, folded 293 |

## Whoever accuses first (0.10.3)

Why it happened, seat by seat in the owner's twelve-seat game (`WW_SHOWCASE[1]`):

- **The harness asks for it and the table punishes it.** Every speech is told to name somebody. Seats 1 and 2 opened with "watch who steers the talk", seat 3 put a question
  to seat 4 as asked, and that was the whole case against seat 3, repeated by seven players.
- **The crowd was the evidence.** Votes come after all the speeches, and the thoughts behind them read 「投3号符合多数人方向」, 「跟主流」, 「避免空票」. The playbook's own
  "join the best case made" and "do not abstain" pushed the same way.
- **Nobody looked back.** Werewolf seat 5 opened or joined the case every day. No turn said so, and none said that the last player put out had probably been good.
- **Day 3 rested on a claim nobody could answer.** The fake seer spoke last; the referee still told the table that the claim "stands ALONE", and the playbook says to believe such a claim.

What changed. The facts come from the referee (`WWRef.cases`), in the same words for every seat:

- WHO PRESSED WHOM, day by day and in the order they spoke, so the opener and the followers show; how many of today's most pressed player's voices can be werewolves';
  if every werewolf can still be in, that the players voted out were then good, and who pressed more than one of them; whom a player who died in the night had pressed the day before.
- A speech carries `against`, the seats it presses, as it carries `claim`. The code keeps only seats the words name. A person's words are read by `WWRef.charged`, only where plain.
- A claim nobody has had a turn to answer is called that, and one whose own checks say it kept a werewolf quiet no longer reads "came early is nothing against it".
- The rules say once that pressing first, hard or along with others shows no side, that a werewolf may press first too, and what counts: what the table can check.
- A good seat's vote is asked to weigh two players. The seer is told while a werewolf they found has not been named with its check.

It does not say "trust whoever accuses". The record speaks against accusers as well: in that game it lists seats 4, 5 and 10 as having pressed two players voted out before, and seat 4 is a villager.

**Tokens**, estimated with `tools/werewolf-cost.mjs`, 6 / 9 / 12 seats: 85k / 177k / 344k to 94k / 194k / 374k at 初级, 146k / 320k / 665k to 161k / 350k / 720k at 中级, about 9% more. No more calls.

**How to measure it.** `tools/werewolf-ai.mjs --compare 07e9c0da --games 0 --press N` asks only the good seats at ten votes of four real games: eight where the crowd was after a good player (in one of them
two werewolves had opened the case), and two controls where the crowd, or a seer who speaks first and says why, is right. It counts votes with the crowd, on a werewolf, and abstentions.
Rule bots cannot show any of this.

Measured by the owner on 2026-12-25, `deepseek-flash`, both sides at 中级, four trials each:

| | crowd | a werewolf | another good player | failed answers |
|---|---|---|---|---|
| wrong crowds, 0.10.1 | 93 of 140 | 29 | 18 | 4 |
| wrong crowds, 0.10.3 | 61 of 140 | 39 | 40 | 11 |
| controls, 0.10.1 | 34 of 36 | 35 | | 11 |
| controls, 0.10.3 | 34 of 36 | 35 | | 9 |

A failed answer is replaced by the rule bots' vote and counted with the rest. The good side follows a wrong crowd less, also if every failed vote is taken the worst way (72 against 89).
**It does not find the werewolves better yet:** a vote cast blindly lands on one about 58 times in 140, and of the votes that left the crowd about half did. 29 to 39 may be luck.
The controls did not drop, but with so many of their votes from the rule bots that is weak evidence; why those answers failed is open.

### A review of the harness, and a claim nobody heard

The owner sent a code review written by ChatGPT with a nine-seat game he lost as the seer (2026-12-25). Checked against the code and that game:

- **The seer claim was not read. True, and it hit his game.** He said 「这边全场唯一预言家，我昨天查了2号是好人」 and `WWRef.heard` gave nothing: it wanted 我是 before the role.
  No seat had the claim on its list, seven of nine votes went to seat 2, the player he had checked good, and seat 2, the hunter, shot him.
  `heard` now reads a self word (我, 本人, 这边...) followed only by words that may stand before the role, and an own check told as done with its result. While a person types, the panel
  says what will go on record, or that no claim was read, so no separate claim form is needed. Under a lone claim the referee adds that nobody can trust the seer and vote for a player that seer
  called good; a good player who was called good or a werewolf is told what they themselves know about that.
- **The prompt pushes everybody to be sure. Partly.** A speech now says how sure it is, a weak suspicion stays weak, and "that charge does not convince me, because..." is as good as a charge.
  "I'll wait and listen" stays out: the owner asked for that.
- **"Memory loses the context." No.** Everything a seat heard and its own answers with their thoughts are kept; only the referee's summary of the moment is replaced by a tag, because it is computed
  again every turn and an old count beside a new one is wrong. Keeping the old ones costs about 45% more tokens (12 seats at 中级: 706k to 1020k) and doubles the biggest call.
- **An evidence list with ids for every judgement: not now.** It is output on every turn from a small model; who pressed whom, the votes and the tested claims are computed for nothing.
- **Compare versions on the same model and the same games: yes**, that is `--press`; his game is its tenth position ("checked good, day 1"), names changed and his words reworded.

## Finding them (0.10.4)

The owner ran `--press` on 0.10.3 (above) and sent every vote and thought. What they show:

- **The failed answers were the test's own doing.** All 35 were calls the provider turned away because 44 went out at once, cast by the rule bots instead. Without them the controls are 25 of 25 and 27 of 27,
  and the wrong crowds 93 of 136 against 61 of 129. The tool now asks eight at a time, waits when turned away, and leaves a failed answer out of the count.
- **"Whoever accuses first" became "whoever follows".** Freed votes went to the player who had repeated the case with the least reason, mostly good players. Every reason is thin on day 1, and thin was read as guilty.
- **The votes that were right used an act, not a tone.** On day 2 of the twelve-seat game all five votes on seat 8, a werewolf, say that the player killed in the night had been after him.
- **A claim that does not fit was seen and followed all the same.** Most of the twelve thoughts say what does not fit in seat 1's story, and eleven of them vote with him, "since nobody contradicts".

Counted over the public record of twelve real games (six, nine and twelve seats; the voters still in, day 2 on):

| | werewolves | blind |
|---|---|---|
| whom the night's dead had pressed or voted for the day before | 5 of 6 | 2.5 |
| who had voted for the night's dead | 10 of 13 | 5.7 |
| who had voted a good player out, when they were the few | 9 of 11 | 4.4 |
| who had not, when they were the few | 3 of 9 | 4.1 |
| who had pressed the night's dead in words | 8 of 17 | 6.1 |

Small numbers, and several come from one game. So the referee tells them as facts, and the rules call them a lean: the werewolves may kill to point at somebody, and their own playbook now says that a kill is read.

- WHOM THE NIGHT TOOK: for each of the night's dead, whom still in they had been after the day before, and who still in had voted for them. A dead seer claim's own votes are left out: they were killed for the claim.
- Of a vote that was wrong if every werewolf is still in, the shorter list: who voted so, or who did not.
- A claim whose checks say it kept a werewolf quiet: "one of the two is a werewolf: seat 4 if the claim is true, seat 1 if it is false. Judge the claim first."
- The rules: on day 1 nearly every reason is thin and proves nothing. A vote weighs what two players did before how they sound.

About 4% more tokens (6 / 9 / 12 seats: 98k / 202k / 388k at 初级, 169k / 364k / 746k at 中级).

`--press` has five more votes, from two more real games (`tools/werewolf-games.json`): four where the crowd was wrong, which no prompt was worded on, and one control. It prints what a blind vote would hit. The two games are among the twelve counted above.
**Not measured with a real model yet.**

## Knowing what is won, and who the seer was (0.10.5)

A real twelve-seat game of the owner's (2026-12-25, 中级; he was a werewolf and his side won on day 6), with three complaints: a werewolf did not know that the idiot has no vote, somebody believed in a guard, and nobody
ever looked for the seer. The game is `hushed` in `tools/werewolf-games.json`, names changed and his speeches reworded.

- **Four good speeches were voided by our own check.** "Seat 4 voted for 石头 on day 1, then for 团子" was read as a call to vote for 团子, who was dead, and sent back; the seat said it again, as it was true, and the program
  spoke in its place: 「我先听听大家的，没有更多要说的。」 Three seats said that line on day 3, and six of seven votes put the witch out, most of them naming it. `WWRef.pledge` now stays in the past once a sentence has gone there,
  and what another player votes is theirs. The day-by-day record of who asked for one vote and gave another used the same reading, so it had accused players wrongly too.
- **No canned speech any more.** A speech wrong twice is said without the wrong sentences. When nothing is left, the seat is silent, and the table reads that this was a fault and no choice. The export now says why an answer went back (`minds[].wrong`, `raw`).
- **A won game was given up.** One werewolf, one villager and the idiot with an open card: a tie, a runoff with no voters, nobody out, and the kill ends it. The werewolf thought 「平票后冬瓜再投我则我被出」, said 「我认了」 and named its dead teammate.
  The referee now works it out: with half of the votes or more, all on one player, no vote can put a werewolf out. A speech in which a werewolf gives up, admits it or ties a teammate to itself goes back.
  A tie that nobody is left to break ends the day at once, without another round of speeches.
- **The guard was in the closing lines.** Asked to think the game over, a werewolf remembered killing 「真守卫」 and another a seer claim of its own side that never was. The question now lists every card by its Chinese name, what happened each night
  and who claimed the seer. A role this game does not have sends any speech or closing line back.
- **Looking for the seer.** The word was in no speech. The seer had found two players good, never said so, and died in the night. From day 2, while nobody has claimed: the seer is told which checks nobody has heard and that they die with it;
  every seat is told that the seer is hiding or among the night's dead, by seat, and to look back at whom those stood by and pressed; the werewolves are told to work out who it is before they choose a kill, and their own claimer that a claim now stands alone.
  Who among the living may be the seer stays a thought: the good side does not call the seer out.
- **Whoever opens day 1 is no suspect for it.** Seat 1 was asked to press somebody before anybody had spoken, asked seat 7 why they 「带节奏」, and was voted out for that by nine of twelve. The opener is now asked what they will judge by, or for one question to all.

About 1.5% more tokens (6 / 9 / 12 seats: 100k / 205k / 396k at 初级, 171k / 369k / 760k at 中级, 315k / 702k / 1504k at 高级). `--press` has two more votes from this game; the prompts were worded on it, so they show only that it is fixed there.
**Not measured with a real model yet.**

## Reading a vote both ways (0.10.6)

The owner's first game on 0.10.5 (2026-12-25, twelve seats, 中级; he was a werewolf, his side won on night 4; `kept` in `tools/werewolf-games.json`). No speech was voided, and two good players said aloud that the player
killed on night 2 was most likely the seer. The good side still lost, in two places:

- **The seer kept a werewolf quiet.** It had checked seat 8 on night 1, said 「我暂时怀疑你」, found another werewolf on night 2 and was killed the same night. "Claim at once if your check is a werewolf still in" stood in its instructions,
  while the question of the turn said "if you are not going to claim". The question now says it: claim, with the check, and ask for the vote. A seer with good checks only still chooses.
- **The vote was read backwards, half of it our doing.** All six votes that put seat 8 out were good players'; of the five who had not voted for it three were werewolves. The referee told only one reading: "if all 4 werewolves
  are still in, seat 8 was good and the case against them was wrong". So the table chased a player who had voted for seat 8, and it was the witch. It now adds the other reading: if seat 8 was a werewolf, look first at those who did not
  vote for it, and last at those who did; and it was one, if the player killed the night after, who had been after it, was the seer. "Reckon with 4" now ends "and nothing that none did".
- Who abstained in every vote so far is told, and a look-up of two players' votes counts the times both abstained: the three werewolves had abstained together on both days.

Counted over fourteen real games (this one among them), for the werewolves a vote put out:

| | werewolves | blind |
|---|---|---|
| who had not voted for them | 13 of 16 | 4.3 |
| who had | 9 of 84 | 17.7 |

When the night's dead had been after the player who went out, that player was a werewolf 14 times of 27, no better than any player voted out (17 of 36); when that dead player was the seer, 8 of 10. So the referee ties the
second reading to the seer, not to the death. Whoever abstained in the first two votes was a werewolf 4 times of 5, too few to say more than the fact.

About 1.5% more tokens (6 / 9 / 12 seats: 101k / 208k / 402k at 初级, 172k / 373k / 772k at 中级, 316k / 710k / 1527k at 高级). **Not measured with a real model yet.**

## The witch keeps her secret (0.10.7)

In the owner's game on 0.10.6 (2026-12-25, twelve seats; he was the idiot and the good side won) the witch, third to speak on day 1, said 「老马被救是好事，但别因此认定谁」 without saying who she was. Only she and the werewolves
could know it, she had no turn left to explain, and seven good votes put her out while the four werewolves abstained. Her prompt called the night private, but only a werewolf's speech was checked for it.

- A witch who has not said that she is the witch gets a speech back that ties the player she saved to the night, or says 「我救了…」 or 「我手里有毒药」. With 「我是女巫」 in the same speech, once she has said it, or in last words, it is hers to say.
  Somebody else having said it first makes it public, as for the werewolves.
- For both: once a player has died in a later night, that they were attacked is no secret any more; that they had been saved before still is.

Run over the 167 speeches of the witches and werewolves in fifteen real games, it sends back two of the witches', this one and 「阿树首夜被救，不该是狼」, both real slips, and nine of the werewolves'. The prompt is unchanged, so a game costs no more, but for the odd second answer.

## Who sits at the table (0.10.8)

The lines page has a tick for every AI line instead of one list (one line for all, or every line in turn): the ticked ones take the seats in turn, kept in `lines` {on: [ids]}. Until the player ticks
one, the default line alone plays, since another may cost money. At a table of several models each line of talk names its model where the cards are open anyway (watching, after the game, a replay). decisions.md section 147.

## One player's page, and marks (0.10.11)

A tap on a face, in the row at the top or in the talk, opens that player's page: every event about them the screen may show, by day and night. Which events those are is the referee's word,
`WWRef.table(w, me).record(i)` (places in `w.events`), next to `hears` and held to the same test: deal the cards a seat cannot see another way, and every page must stay the same. `src/game.js` only words them. With every
card open their night moves and thoughts are in it too. The page lies over the bar, the talk and the foot, under the row of faces, which stays live to go from one player to the next; the game waits as under the rules (0.10.9).

Marks are the player's own guesses, `G.marks` {seat: "wolf" | "good" | "odd" | "seer" | "witch" | "hunter" | "idiot" | "villager"}, saved with the game. Nothing in `src/agents.js` or `src/replay.js` reads them: a test plays one
game with and one without and compares every prompt. decisions.md section 150.

## Every failed line is a drop, and careless stand-ins (0.10.14)

**Drops.** `call()` in `src/agents.js` listed six codes as drops; the rest (`rate`, `server`, `credit`, `key`, `empty`, `http`) had the seat say the rule bot's canned line, unmarked. `isDrop(G, why)` now goes the other way round:

| what `PAD.ai` answered | the game |
|---|---|
| `offline` `timeout` `busy` `over` `off` `noline` `rate` `server` `credit` `key` `empty` `http` `big` `bad`, or a code not known yet | a drop: it stops, says who (at night "one AI") and why, reconnect or sit the turn out |
| `nokey`, `denied`, no `PAD.ai` | a bot game, as the menu says, as long as no AI has answered in it; after that a drop |
| `badjson`, an answer that breaks the rules | sent back once; twice, the marked rule bot, or silence for a speech |
| `stopped` | the app's own pause |

`T.why` has words for each; a test reads the codes from `sdk/pad-shim.js`, so a new one there fails until it has a place and words here. At night the kill, the potions and the check give the same words. One thing a drop can still tell:
at a table of several lines where one of them is broken for good, the seats on it drop by day by name, so a drop at night points at one of those. The line has to be declared, so this stays.

**Stand-ins.** `carelessChat(habit)` in `tools/werewolf-ai.mjs`: `atonce`, `literal` (only the fields of the format shown last), `long`, `runon` (over the limit in one sentence of commas), `wrong` (the first answer to everything is no good), `mixed`.
`tests/werewolf-models.test.mjs` plays 54 whole games with them (three boards, three levels, both languages, about 4 s) and wants no turn for a rule bot and no speech lost; `atonce` and `literal` may not even be sent back. On 0.10.12
`literal` fails all six games with look-ups. By hand: `node tools/werewolf-ai.mjs --fake --habit literal --seats 12 --level 1`.

`runon` found one more: `mend()` keeps whole sentences, so a speech of one sentence over 100 letters, twice, was lost. It is now cut at a comma. The prompts did not change, so a game costs what it did (tools/werewolf-cost.mjs, 20 games).
**Not tried with a real model.**

## A fake seer stays the seer (0.10.15, issue 734)

In a twelve-seat game a werewolf claimed the seer on day 1 and won the vote; on day 2 it said 「我是预言家，昨晚没查，因为想再听一轮发言」, and when asked, 「查验时机由我定」. Nothing in its prompt forbade it: "the same checks every
day plus one new one" says what to give, not what never to say when it has nothing to give. Three things now:

- **The playbook** says that a seer checks every night and that it costs no listening, so a claimed seer never says that it did not check; with nothing to make up it says that it keeps last night's result back, and why a seer would.
- **YOUR SEER STORY**, every speech and in last words: the checks it gave, from the public record, and whether the nights have outrun them. Its own old answers fold into a recap, and the story went with them.
- **`skipsCheck()`** reads the speech. Said of oneself and of the night (「昨晚没查」, 「忘了验」, 「查验时机由我定」, "I skipped my check") by a seat that is the seer to the table, it goes back once with the reason. Of others, of a named seat, of a supposed
  case it passes: none of 232 speeches of seven real games trips it. The checks listed in the answer sent back are kept if the second one leaves them out; wrong twice, that sentence is dropped and the rest is said with its checks.
  A real seer that says so by mistake is held to it too, unless its line really sat the night out.

2 to 3% more tokens (6 / 9 / 12 seats: 106k / 209k / 398k to 109k / 213k / 404k at 初级). **Not tried with a real model**: `node tools/werewolf-ai.mjs --compare 3041336 --games 0 --story 10` with one's own key plays that second day, one call a trial.

## Playing a part (假装, 0.11.0)

The owner, 2026-12-29: 「平民可以装神，神可以装平民，狼可以装神或者平民。。。反正有好处的都可以去伪装，前后一致就可以。如果害怕一致性崩塌，就多一个字段记录自己在假装什么角色」. Until then it hardly happened: of the 19 cards named in the seven real games kept here, 15 were true, two were a werewolf's seer claim, one a werewolf and one the witch saying villager.

**What it is worth.** `node tools/werewolf-sim.mjs --bluffs --seats N`, 3000 to 6000 bot games a cell, wolf win rate with guesses landing on one 40 / 55 / 70% of the time. Unlike in `--plans` the werewolves look for the gods here: with no seer claim left to kill, half of their picks find one.

| | 6 | 9 | 12 |
|---|---|---|---|
| nobody bluffs | 87 / 71 / 52 | 93 / 80 / 56 | 96 / 85 / 60 |
| gods hide well (villager when asked): the kill is a guess | 85 / 68 / 48 | 91 / 77 / 50 | 94 / 80 / 53 |
| villagers say so honestly: every god stands out | 89 / 74 / 55 | 95 / 86 / 64 | 98 / 92 / 73 |
| from day 2 a villager shows as a god while villagers can be spared, half believed, for one night | 86 / 70 / 50 | 92 / 77 / 52 | 95 / 80 / 54 |
| the same without looking at who can be spared, always believed | 85 / 68 / 48 | 90 / 75 / 51 | 96 / 83 / 59 |
| a werewolf about to be voted out names a god, half believed | 87 / 74 / 58 | 94 / 82 / 60 | 96 / 87 / 68 |
| so does a villager | 87 / 73 / 56 | 93 / 79 / 57 | 96 / 85 / 64 |
| a villager fakes the seer on day 1, takes it back on day 2 | 77 / 66 / 50 | 90 / 78 / 59 | 93 / 82 / 63 |
| all that the prompts ask for, together | 86 / 71 / 54 | 91 / 76 / 54 | 94 / 79 / 55 |

- Hiding which card is a god's is worth most, and more the larger the table. A villager's own "I am a villager" is what gives the gods away, so gods may say it too.
- Drawing the kill (挡刀) helps, but a villager every night at twelve finishes the villagers for the werewolves: one night, one at a time, never the last one. Player guides say the same: it depends on which side is nearer (https://www.bilibili.com/read/cv3283522).
- Together the sides about cancel out at six; at nine and twelve the good side gains 2 to 6 games in a hundred, on boards that lean to the werewolves.
- These are bots with a knob for "how often believed". They say what a bluff is worth when it is carried off, not whether a model carries it off.

**One thing stays off for the good side: faking the seer.** At nine and twelve it is worth 2 or 3 points at best, and it costs 3 once the table reads well; at six it is worth more, on the one board where the good side already wins with real models. Guides know it as 诈身份, done in the sheriff's round and taken back before the vote; we have no such round, and everybody speaks once a day.
And everything the referee works out about seer claims (which one is proven false, how many werewolves are left if one is true) rests on a false one being a werewolf's. `drifts()` sends such a speech of an AI back; a person may still do it.

**How it is done.**

- **The field.** A speech answers `as` (good, villager, seer, witch, hunter, idiot) and `story`, one line. They are kept with the thought in `G.minds`, so they have the thought's rules: no other seat, no public event, on the screen only with the cards open, in the export and the replay.
  Missing or nonsense counts as "good" and is never a reason to ask again. `part()` reads the seat's last one, and THE PART YOU PLAY gives it back every turn with what the table really heard.
- **The public record.** `WWRef.card(text)` reads the card somebody names from the words, a person's too; `cards(w)` lists who said what on which day, for every seat alike: "their word and no proof", and two of one kind.
- **Kept or taken back.** A speech that names another card than the seat named before, with no word about it, goes back once. A villager who drew a night and lived is told the next day to say so; last words of the good side are for the truth.
- **Who does it.** A coin by the deal and the seat asks about one villager a game, from day 2 at nine and twelve, while villagers can be spared and nobody else shows as a god. It goes by nothing a seat could not know, so it tells nothing.
- **Who hears of it.** The real witch, hunter or idiot is told who else says that card, and not to poison or shoot for it alone. The werewolves choosing a kill are told who says a god, and that it may be bait. A werewolf playing the witch learns by day whom she saved, and may say it.
- **The rules on the screen** say that anyone may lie about their card, the AI too, and that a good AI never fakes the seer. The level makes no difference: it is about look-ups.

8 to 11% more tokens than 0.10.15, on `tools/werewolf-cost.mjs` (20 games; 6 / 9 / 12 seats): 118k / 229k / 432k at 初级, 205k / 416k / 837k at 中级, 379k / 791k / 1652k at 高级, nine in ten of the last under 1,883k (a game may use 2,000k). Most of it is in the part a cache reuses.

**Not tried with a real model.** To see: `node tools/werewolf-ai.mjs --compare 3041336 --games 10 --seats 12` with one's own key prints, for each game, how many seats played a part and who said aloud what was not true.
What to look for: gods who still never hide, a table that stops believing real gods, and villagers voted out for a bluff.

## Whole thoughts, and a hunter who stands by the shot (0.11.1)

From the owner's twelve-seat game of 2026-12-30 (0.11.0, deepseek-flash): 13 of 84 thoughts broke off in mid-sentence, one speech lost sentences, three more were sent back only for their length,
and the hunter, who had shot a werewolf on purpose and with a reason, said in its last words that the shot was a mistake; another seat then took that for a fact.

- **More is taken than is asked.** The prompt still asks for a thought of 160 letters (560 in English) and a speech of 100 (400): asking for more would cost tokens. A model counts badly, and what runs over has been
  written and paid for, so a thought is kept up to 480 (1400) and a speech said as it is up to 140 (520). Past that a speech goes back once, told its length and the number asked for, and the second one may run
  to 200 (600), as a person's may. What is still too long ends at a whole sentence (`whole()`, `mend()`); with none to be had, at a comma and a mark that it broke off.
- **A seat remembers its own words.** Its conversation keeps 600 letters of an answer, cut from the end: in English a full thought pushed the speech out, so the seat forgot what it had just said. Now the
  thought gives way (`remembered()`), at the same length.
- **The hunter's last words** are asked for with whom it shot, the reason it had then (its own thought, which nobody else gets), and that nothing has shown the shot to be wrong: stand by it, give the reason, name
  the next one. It still is not told the card, and the words are the same whatever the card was. Calling the shot a mistake goes back once; said again, that sentence is left out (`disowns()`). Only a shot at an
  idiot whose card is open may be owned as one.
- **The table** used to be told that the shot "was a guess and proves nothing". It is now "their choice for a reason of their own", and proves neither a hit nor a mistake.
- **No name holds a number**: a model took 七七 for seat 7. The games that come with the app keep their names; they are shown as played.

Tokens a game do not change (`tools/werewolf-cost.mjs`, 20 games: 118k / 229k / 432k, as before); a speech a little over its length no longer costs a second call. **Not tried with a real model.**

## A draw, and seats with two digits (0.11.2)

- **A game with no winner by the end of day 12 is a draw** (`MAX_DAYS`). The werewolves must attack every night, so ordinary play always ends sooner (day 11 at the latest in 20,000 twelve-seat games played only to
  last, with no votes and the save used); it takes werewolves whose lines are down and who sit out several nights. The draw is now called on day 12 itself, an exported draw plays back as one, and the seats'
  closing lines are asked for with "a draw, neither side won" (issue 751: it used to say that the werewolves had won, on a night 13).
- **A werewolf naming its teammate** is looked for with the seat's number whole: "我和10号" and "11号和我" are not seat 1 (issue 753). In English "werewolves" counts as "wolves" always did.
