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
/* a few sounds of our own; the named ones (tap, move, hit, ...) are in the runtime */
PT.SFX = {
  step: { wave: "noise", from: 500, to: 220, ms: 45, attack: 1, decay: 40, vol: 0.22 },
  bump: { wave: "square", duty: 0, from: 180, to: 120, ms: 55, vol: 0.4 },
  door: { wave: "square", duty: 2, from: 220, to: 520, ms: 180, attack: 4, decay: 150, vol: 0.5 },
  secret: { wave: "square", duty: 1, from: 650, to: 1047, ms: 220, attack: 3, decay: 210, vol: 0.4, vibrato: { depth: 0.4, rate: 9 } },
  gem: { wave: "triangle", from: 660, to: 1100, ms: 130, attack: 3, decay: 120, vol: 0.5 },
  potion: { wave: "triangle", from: 300, to: 800, ms: 240, attack: 10, decay: 200, vol: 0.55 },
  key: { wave: "triangle", from: 740, to: 1100, ms: 110, attack: 2, decay: 100, vol: 0.45 },
  gold: { wave: "triangle", from: 784, to: 1175, ms: 90, attack: 2, decay: 82, vol: 0.42 },
  hit: { wave: "noise", from: 1200, to: 220, ms: 130, attack: 1, decay: 110, vol: 0.55 },
  hurt: { wave: "noise", from: 300, to: 90, ms: 260, attack: 2, decay: 240, vol: 0.65 },
  bossHurt: { wave: "noise", from: 420, to: 60, ms: 500, attack: 10, decay: 450, vol: 0.8 },
  win: { wave: "square", duty: 2, from: 520, to: 1040, ms: 300, attack: 5, decay: 270, vol: 0.55 },
  lose: { wave: "triangle", from: 320, to: 80, ms: 700, attack: 10, decay: 650, vol: 0.6 },
  heal: { wave: "triangle", from: 500, to: 1200, ms: 380, attack: 30, decay: 330, vol: 0.5, vibrato: { depth: 0.3, rate: 5 } },
  save: { wave: "square", duty: 1, from: 660, to: 990, ms: 200, attack: 5, decay: 170, vol: 0.4 },
  buy: { wave: "square", duty: 3, from: 740, to: 1109, ms: 120, attack: 3, decay: 110, vol: 0.4 },
  denied: { wave: "square", duty: 0, from: 220, to: 160, ms: 160, attack: 2, decay: 140, vol: 0.45 },
  flame: { wave: "noise", from: 900, to: 200, ms: 800, attack: 80, decay: 700, vol: 0.5 },
  page: { wave: "noise", from: 1800, to: 700, ms: 120, attack: 2, decay: 100, vol: 0.3 },
  encounter: { wave: "square", duty: 2, from: 260, to: 880, ms: 220, attack: 3, decay: 190, vol: 0.48 }
};
