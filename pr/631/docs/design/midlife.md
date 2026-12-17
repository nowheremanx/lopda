# 中年修炼手册 / MidLife

A store game (`registry/apps/midlife`, category game) about middle-aged hobbies, built as a draft on one branch in
seven slices (2026-12-15 to 2026-12-16). The owner asked for it after a joke picture about "middle-aged hobbies";
only the idea is used, never the picture. It stays a draft until the owner says to release it.

## What the owner decided (2026-12-16, "都按照你推荐的来")

- A day has three free slots. Each slot is one hobby, and each hobby is a small game of a minute or less.
- Five tiers, 入门 / Novice to 神级 / Sage. From 高手 to 神级 the shelf must also be cleared down to three things (断舍离).
  (Since 0.8.0 a tier holds 12 to 15 hobbies and any six with a star open the next one; see below.)
- The joke points at the hobby, never at a person: no chat-app names, no brand names (plain 白酒), no real places.
- The family group on the phone (messages, three canned replies, red envelopes) runs between slots and is warm:
  nobody in it is the joke.
- At 神级 the hobbies are about doing less (silence, chess, stars, a garden that grows by the phone's real day, tea
  again, sending visitors off without a reason). Once every Sage hobby has a star, the night ends with a short
  river scene, a choice for the family group (send a picture back, or mute it) and the credits; then the days go on.

## More hobbies, the six-star rule and the hobby book (0.8.0, 2026-12-17)

After playing it to the end the owner asked for three things: names in the family group you can tell apart, the rest
of the joke list plus four of his own (soft router, bargain earbuds, chargers, stroking an old phone), and a better way
to see what each tier holds than SELECT.

- **Family group**: each avatar keeps one distinct mark (妈 爸 姨 姑 弟 妻) and the full name stands over every bubble.
- **38 more hobbies**, 65 in all (tiers of 12, 12, 13, 13 and 15). The new ones are light games on a shared kit
  (`src/45-kit.js`: bar, fill, pick, beat, catch, mash, still, fly), scenes in `src/46-48-more.js`, icons in
  `src/49-icons.js`. Brands stay out: the earbuds are 9.9 包邮耳机, not a named maker. Hobbies the list repeats
  under other names (花草, 品茶) are the garden and the tea already there.
- **Six stars open the next tier** (`ML.NEED = 6`), since a tier is too big to finish. The Sage ending needs six Sage
  stars. The rise page names the new tier's count and first four hobbies.
- **Browsing**: home shows the tier six to a page; LEFT and RIGHT walk the whole tier and wrap, UP and DOWN move a row.
  SELECT (or a tap on the tier name) opens 修炼册, a grid of one tier with stars; LEFT and RIGHT past the edge turn to
  the tier before or after, tiers ahead shown dark and closed. A on an earlier tier's hobby takes it home to play.

## People

The faces and walkers come from the night market's people engine: `src/60-people.js` is a byte-identical copy of
`registry/apps/night-market/src/60-people.js` (a test checks this). Forum people who said they may appear in other
Lo-PDA apps (`npc: true` in the night market's list) visit in the shrug game with their forum ID over the head and
their own line, and are thanked by ID in the credits. `src/18-folk.js` keeps that copy of their entries (no stall
fields); the test checks every one against the night market's entry. Anyone not on that list is a seeded passer-by.

## Music

Two original tunes in MML (`src/15-music.js`): the title plays once in F major pentatonic, the ending plays slower
with a held last note. No transcriptions.

## Cheats

For testing only, never hinted in the game (as in the night market): `fresh-day`, `day N`, `stars`, `gloss N`,
`tier N`, `group N`, `teapet N`, `garden N`. `stars` covers all 65 hobbies.

## Size

About 386 KB bundled (0.8.0). Most of it is the hobby scenes; the people engine is about 60 KB.

## Later

- A store category for simulators (模拟器), proposed by the owner, when this ships; the delivery game would join it.
- More forum visitors as more forum people say yes.
