/* Paper Tower: original music and sounds, written for this game (MIT, like the rest of it).
   Only the title has a tune; the climb itself is quiet but for its sound effects and the zone's
   ambience (owner, 2026-11-29: a tune under every page was tiring on a phone speaker). MML is
   described in SPEC.md section 6.3. Nothing here comes from another game.
     title  D minor pentatonic, 64 bpm, 8 bars: the tower breathing.
   The voices are soft for a phone speaker: the triangle sings the tune in octave 4, the second
   pulse keeps a quiet arpeggio at 50 % duty, the hats stay light, and there is no bass line
   (a low pulse only buzzes on a phone speaker; the arpeggio's roots carry the harmony). */
var PT = PT || {};
PT.MUSIC = {
  title: {
    bpm: 64,
    tri: "v12 o4 l8" +
      "| d4. c8 a4 g4 | f4 e4 d4. r | d4 f4 g4 a4 | c4. a8 g4 f4" +
      "| d4 f4 a4 >c4 | <a4 g4 f4. r | e4 g4 f4 e4 | d2. r4",
    p2: "@2 v3 o3 l8" +
      "| r d f a r f a f | r d f a r f a f | r d g b- r g b- g | r e g >c< r g >c< g" +
      "| r d f a r f a f | r d f a r f a f | r c e g r e g e | r d f a r d f d",
    noise: "l8 [v1 x r v1 x v1 x r]7 | v2 X4 r2"
  }
};
/* the tower's own sounds, soft for a phone speaker: mostly triangles, nothing that starts above
   about 1 kHz, no 12.5 % or 25 % pulses. tick, tap, move, miss and coin share their names with the
   runtime's sounds on purpose: game.js plays these instead, the lo-game dialogs' blips too. */
PT.SFX = {
  tick: { wave: "triangle", from: 880, to: 880, ms: 16, attack: 1, decay: 14, vol: 0.2 },
  tap: { wave: "triangle", from: 660, to: 523, ms: 45, attack: 2, decay: 40, vol: 0.4 },
  move: { wave: "triangle", from: 523, to: 523, ms: 32, attack: 2, decay: 28, vol: 0.32 },
  miss: { wave: "triangle", from: 330, to: 220, ms: 120, attack: 3, decay: 110, vol: 0.45 },
  coin: { wave: "triangle", from: 660, to: 988, ms: 130, attack: 3, decay: 120, vol: 0.45 },
  step: { wave: "noise", from: 500, to: 220, ms: 45, attack: 1, decay: 40, vol: 0.22 },
  bump: { wave: "square", duty: 2, from: 160, to: 110, ms: 55, vol: 0.3 },
  door: { wave: "triangle", from: 220, to: 440, ms: 180, attack: 4, decay: 150, vol: 0.5 },
  secret: { wave: "triangle", from: 440, to: 698, ms: 220, attack: 3, decay: 210, vol: 0.45, vibrato: { depth: 0.4, rate: 9 } },
  gem: { wave: "triangle", from: 523, to: 880, ms: 130, attack: 3, decay: 120, vol: 0.45 },
  potion: { wave: "triangle", from: 300, to: 700, ms: 240, attack: 10, decay: 200, vol: 0.5 },
  key: { wave: "triangle", from: 587, to: 880, ms: 110, attack: 2, decay: 100, vol: 0.42 },
  gold: { wave: "triangle", from: 622, to: 932, ms: 90, attack: 2, decay: 82, vol: 0.4 },
  hit: { wave: "noise", from: 800, to: 180, ms: 130, attack: 1, decay: 110, vol: 0.45 },
  hurt: { wave: "noise", from: 300, to: 90, ms: 260, attack: 2, decay: 240, vol: 0.55 },
  bossHurt: { wave: "noise", from: 420, to: 60, ms: 500, attack: 10, decay: 450, vol: 0.7 },
  win: { wave: "triangle", from: 392, to: 784, ms: 300, attack: 5, decay: 270, vol: 0.55 },
  lose: { wave: "triangle", from: 320, to: 80, ms: 700, attack: 10, decay: 650, vol: 0.55 },
  heal: { wave: "triangle", from: 440, to: 880, ms: 380, attack: 30, decay: 330, vol: 0.5, vibrato: { depth: 0.3, rate: 5 } },
  save: { wave: "triangle", from: 523, to: 784, ms: 200, attack: 5, decay: 170, vol: 0.45 },
  buy: { wave: "triangle", from: 587, to: 880, ms: 120, attack: 3, decay: 110, vol: 0.42 },
  denied: { wave: "square", duty: 2, from: 196, to: 147, ms: 160, attack: 2, decay: 140, vol: 0.3 },
  flame: { wave: "noise", from: 700, to: 160, ms: 800, attack: 80, decay: 700, vol: 0.45 },
  page: { wave: "noise", from: 1000, to: 400, ms: 120, attack: 2, decay: 100, vol: 0.25 },
  encounter: { wave: "triangle", from: 220, to: 660, ms: 220, attack: 3, decay: 190, vol: 0.5 }
};
