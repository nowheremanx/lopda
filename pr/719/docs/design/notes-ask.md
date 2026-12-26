# 问问 / Ask: asking one's own notes

Built in runtime 1.22.x (decisions.md section 120). Step 1 of 3 is in: the bar, the chat page and its history, extraction,
the first categories, the agent loop, the cite and number checks, the "notes" AI line and the eval script. Steps 2 and 3 are
below. The owner confirmed every item of the draft on 2026-12-22 ("全按推荐"), then asked for the entry to look modern and
clearly apart from search, because typing in the notes box already filters notes; the revised entry was confirmed the same
day ("就这样"), with chat history.

The owner's aim: built in, so none of a store app's limits (store apps cannot read notes, keep 1 MB, and PAD.ai has no
tools); it should make people write more notes. A person's notes are small (a year is a few hundred thousand characters), so
this is not RAG: the hard part is the quality of the reading (triage, clustering), not finding text.

## Decisions (owner, 2026-12-22)

| # | Question | Decided |
|---|---|---|
| 1 | Entry | Apart from search. The search box only filters. An ink bar at the foot of the list, 「问问我的笔记…」 with a speech-bubble icon, opens a page of its own: dark, chat-like, suggested questions, steps shown as they run, the answer streaming, the days it rests on as chips |
| 2 | When notes are sent | Only when asked. The notes of the asked span are read into rows the first time; later only new and changed notes. Nothing runs in the background |
| 3 | Which notes | Diaries and the player's own notes. Not quotes (reader, dictionary), not notes apps wrote, not a note tagged `#私密` (or `#private`), not the trash |
| 4 | Categories | The first time, the model proposes at most 12 from the rows; then they stay fixed and new rows go only into them or `other`. Renaming and merging on a categories page is step 2, so is proposing a new one once `other` holds 10 rows |
| 5 | Numbers | Counted by code over the rows; the model only writes the conclusion |
| 6 | Grounds | Every point carries a day and the writer's words; the code checks the words are in that day's note and drops any that are not |
| 7 | Views | Month calendar, table, bars, drawn by code (step 2); START can save one as a script (step 3) |
| 8 | Quick notes | Opening today's diary 30 minutes after the last write starts a line `HH:MM ` (step 3) |
| 9 | Line | A new use 「记事本」 in Settings -> AI 线路 -> 谁用哪条, counted in the same ledger. Since 1.22.23 it never follows the default: the player reads what is sent and picks the line (decisions.md section 155) |
| + | History | The last 30 chats are kept and can be opened again |

## What was built differently from the draft

- **SELECT stays the search key.** The draft said SELECT was free on the list; it is the key that focuses the search box
  (notes 2.0, `notes.h.keys`). Taking it would change a key people already use. The page opens instead from the bar (tap,
  or ▼ past the last row, which puts the cursor on the bar), and from 「问问」 at the end of the list's options (START).
  On the 问问 page itself SELECT opens the chat history.
- **The range picks the span read up front.** Before the first turn the notes of the chosen span (最近 7 天 / 30 天 / 今年 /
  全部, at most 400 days) are read into rows, so most questions need no `range` turn. The agent can still ask for another
  span; its notes are read, and sent, then. The sheet says so.
- **A row's quote longer than 40 characters keeps its first 40.** Those are still the writer's own, unbroken words, and
  models often copy a whole sentence; dropping such rows lost real facts.
- **Rows go with a note to the trash** (as drafted), and a note restored from it is read again when next asked.

## How it works

Files: `runtime/notesask.js` (pure functions and `run(env, o)`, no DOM, `tests/notesask.test.mjs`), `runtime/apps/notesask.js`
(the page, the store, the line), the bar and the options row in `runtime/apps/notes.js`.

Store, under `data/users/local/notes-ai`:

- the document itself: `{v:1, cats:[{id, name, note}]}`: the fixed categories (until 1.22.23 also `ok`, the providers agreed
  to; the player's pick is now `use.notes` in the AI lines' document, made on the sheet of `runtime/apps/aipick.js`, which
  opens on the first question);
- `facts/<noteId>`: `{v:1, hash, at, rows:[{d, t, c, w, tone, q}]}`: the day it happened, the time if written, the category
  id, what (a few words), `good | bad | mixed | unclear | neutral` (「还行」 is `unclear`), and the quote. `hash` is the note's
  text: a changed note is read again;
- `chats/<id>`: `{v:1, at, range, turns:[{q, a, cites, stray, warn, sum, at, state}]}`, the newest 30 kept.

All of it is in the backup: rows cost calls to make again.

Extraction: notes in calls of about 3,000 characters, three calls at once, at most 24 calls a question; JSON keyed `n1, n2…`.
A row is dropped when a field is bad, the day is more than a week back or in the future, or the quote is not in the note
(compared without case, width or spaces). A broken answer is asked once more; a note still unread is counted and said in the
summary. The first time, `c` is a free label and one more call groups the labels into categories; if that fails, the rows
serve this question with their labels and nothing is kept, so the next question tries again.

The agent: each turn one JSON action, run here, its result sent back as the next user message, at most 6 turns:

| Action | The code |
|---|---|
| `{"do":"range","from","to"}` | sets the span, reads its notes into rows, says how many days have notes and lists the days without |
| `{"do":"facts","cat"?,"tone"?}` | the rows in the span, one line each |
| `{"do":"count","by":"day|cat|tone|what","cat"?,"tone"?}` | counts, and the days with and without notes |
| `{"do":"grep","q"}` | `notetext.search` over the notes in the span |
| `{"do":"read","day"}` | that day's text |
| `{"do":"answer","cites":[{day, quote}]}` | then the answer itself after the JSON line, streamed as it comes |

Checks on the answer: every cite is looked up in that day's notes (or, for a 「昨天…」 row, the note that said so); those not
found are not shown, and if none of the given cites is found the answer says 「没找到依据，这个回答不可信」. Every number in the
answer that no result gave (dates and times aside) is listed under it as worked out by the AI.

Calls go down the "notes" line with `quick: true` (thinking off where the provider allows), temperature 0.2. A month's first
question is about 1–3 extraction calls, 1 for categories and 2–4 agent turns; a follow-up only the agent turns.

## Quality check

`tools/notes-ask-eval.mjs` builds made-up diaries (45 days by default, with bad, good and vague days, 「昨天…」 lines, times
and days not written), runs `run()` from scratch through a real line (key from the environment, never in the repo) and
reports recall, tone and day accuracy, rows thrown away by the checks, category purity and stability across two runs, then
three fixed questions scored against the truth. `--dry` runs it on a scripted model to check the plumbing. Use it to compare
lines and to decide whether extraction needs a stronger model than the default.

## Steps

1. **Ask (text answers and grounds)**: done. Bar, page, history, extraction, first categories, agent, checks, eval.
2. **Categories page and three views** (calendar, table, bars) drawn in four tones from the rows; the answer action's
   `view` field; 「AI 建议加一个类别」 when `other` holds 10 rows or more.
3. **Save as script** (`LP.scripts.add`, a fixed template with the data in it) and the quick-note time line.

## Not in this version

Embeddings and vector search; reading in the background; rewriting the notes or adding tags; any of this for store apps
(PAD gets nothing new); voice input (the keyboard's dictation is enough).
