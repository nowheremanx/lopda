/* Cogfall / 发条塔: three original tunes, written for this game. Nothing here is transcribed from
   another game or song; the reviewer is invited to compare. MML is described in SPEC.md 6.3.

   tick  (D minor, 76 bpm, 16 bars)  the intermission. A slow clock: the triangle carries a plain
         folk-like melody, the second pulse keeps a quiet broken chord, a distant pulse answers on
         the bar line, and the noise channel is the escapement: tick, tock, tick, tock.
   climb (D minor, 122 bpm, 16 bars)  the wave. Driving eighth-note bass, snare on two and four,
         a syncopated lead, off-beat chords: the tower's mainspring winding tighter each bar.
   hour  (D minor with a flat fifth, 92 bpm, 16 bars)  the bosses. Low triangle pedal, a slow
         chromatic lead, a bell-like upper pulse and a heavy drum; it should feel like a weight
         coming up the stairs.

   Channels: p1/p2 pulse (duty 0-3), tri triangle, noise x/X. Each tune loops. */
var CLOCK_MUSIC = {
  tick: {
    bpm: 76,
    p1: "@1 v2 o4 l1 a1 | b-1 | >c1 | <a1 | a1 | b-1 | >c1 | <a1 | >c1 | d1 | <b-1 | a1 | a1 | b-1 | >c1 | <a1",
    p2: "@2 v3 o3 l8 d f a >c < a f r r | g b- >d < b- g r r r | f a >c < a >c < f r r | a >c e < c a r r r |" +
        " d f a >c < a f r r | g b- >d < b- g r r r | f a >c < a f r r r | a >c e < c a r r r |" +
        " f a >c < a f a r r | g b- >d < b- g b- r r | e g b- >c < b- g r r | a >c e < c a r r r |" +
        " d f a >c < a f r r | g b- >d < b- g r r r | f a >c < a f r r r | d f a >c < a f r r",
    tri: "v11 o4 l4 d4 f4 a4 r | g4 f4 e4 d4 | f4 a4 >c4 d4 | <a2. r4 |" +
         " d4 f4 a4 r | g4 a4 b-4 a4 | g4 f4 e4 d4 | d2. r4 |" +
         " f4 g4 a4 >c4 | <b-4 a4 g4 f4 | e4 g4 b-4 a4 | g2. r4 |" +
         " d4 f4 a4 r | g4 f4 e4 d4 | f4 e4 d4 c4 | d2. r4",
    noise: "l8 [v2 X v1 x v2 x v1 x v2 x v1 x v2 x v1 x]4 | [v2 X v1 x v2 x v1 x v2 x v1 x v2 x v1 x]4 | [v2 X v1 x v2 x v1 x v2 x v1 x v2 x v1 x]4 | [v2 X v1 x v2 x v1 x v2 x v1 x v2 x v1 x]4"
  },
  climb: {
    bpm: 122,
    p1: "@2 v7 o4 l8 d r f a >c < a f r | g r b- >d < b- g r r | f r a >c < a f r r | a r >c e < c a r r |" +
        " d r f a >c < a f r | g r b- >d < b- g r r | f r a >c < a f r r | a r >c e < c a r r |" +
        " d f a >c d >c < a f | g b- >d < b- >d < b- g r | f a >c < a >c < a f r | e g b- >c < b- g r r |" +
        " d f a >c d >c < a f | g b- >d < b- >d < b- g r | f a >c < a f e d | d4 r4 d4 r4",
    p2: "@1 v3 o3 l8 o3 d a d a d a d a | o3 g d g d g d g d | o3 f >c < f >c < f >c < f >c | o3 a >c < a >c < a >c < a >c |" +
        " o3 d a d a d a d a | o3 g d g d g d g d | o3 f >c < f >c < f >c < f >c | o3 a >c < a >c < a >c < a >c |" +
        " o3 d a d a d a d a | o3 g d g d g d g d | o3 f >c < f >c < f >c < f >c | o3 a >c < a >c < a >c < a >c |" +
        " o3 d a d a d a d a | o3 g d g d g d g d | o3 f >c < f >c < f >c < f >c | o3 d a d a d a d a",
    tri: "v12 o2 l8 d d a d d d a d | g g d g g g d g | f f >c < f f f >c < f | a a e a a a e a |" +
         " d d a d d d a d | g g d g g g d g | f f >c < f f f >c < f | a a e a a a e a |" +
         " d d a d d d a d | g g d g g g d g | f f >c < f f f >c < f | a a e a a a e a |" +
         " d d a d d d a d | g g d g g g d g | f f >c < f f f >c < f | d d a d d d a d",
    noise: "l8 [v5 X v2 x v4 X v2 x v5 X v2 x v4 X v2 x]4 | [v5 X v2 x v4 X v2 x v5 X v2 x v4 X v2 x]4 | [v5 X v2 x v4 X v2 x v5 X v2 x v4 X v2 x]4 | [v5 X v2 x v4 X v2 x v5 X v2 x v4 X v2 x]4"
  },
  hour: {
    bpm: 92,
    p1: "@1 v4 o4 l8 d r e- r f r e r | d r e- r f r g- r | d r e- r f r e r | a r g- r f r e r |" +
        " d r e- r f r e r | d r e- r f r g- r | b- r a r g- r f r | e4 r2. |" +
        " d r e- r f r e r | d r e- r f r g- r | a r b- r >c r b- r | <a r g- r f r e r |" +
        " d r e- r f r e r | b- r a r g- r f r | e r f r g- r a r | d4 r2.",
    p2: "@3 v2 o3 l4 d4 r d4 r | g-4 r g-4 r | d4 r d4 r | a4 r a4 r |" +
        " d4 r d4 r | g-4 r g-4 r | b-4 r b-4 r | a4 r a4 r |" +
        " d4 r d4 r | g-4 r g-4 r | a4 r a4 r | f4 r f4 r |" +
        " d4 r d4 r | b-4 r b-4 r | e4 r e4 r | d4 r d4 r",
    tri: "v13 o2 l4 d2 r2 | g-2 r2 | d2 r2 | a2 r2 | d2 r2 | g-2 r2 | b-2 r2 | a2 r2 |" +
         " d2 r2 | g-2 r2 | a2 r2 | f2 r2 | d2 r2 | b-2 r2 | e2 r2 | d2 r2",
    noise: "l4 [v4 X r v2 x r]4 | [v4 X r v2 x r]4 | [v5 X r v2 x r]4 | [v4 X r v2 x r]4"
  }
};
