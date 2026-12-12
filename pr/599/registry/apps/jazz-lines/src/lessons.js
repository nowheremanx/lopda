/* 爵士乐句 / Jazz Lines: the exercises. Original lines written for this course, the same ones as the website's
   (github.com/nowheremanx/jazz-guitar, core/exercises/). Each bar is one chord and four beats of solo; dur is a note
   value (1 whole, 2 half, 4 quarter, 8 eighth). MIT License. Copyright (c) 2026 Haowei Wu. */
var Lessons = (function () {
  "use strict";
  function eighths(text) { return text.split(" ").map(function (n) { return { note: n, dur: 8 }; }); }
  return [
    { id: "ii-v-i", zh: "ii-V-I", en: "ii-V-I",
      exercises: [
        { id: "guide-tones", zh: "引导音", en: "Guide tones", tempo: 100, comp: "shell",
          tip: { zh: "每个和弦的三音和七音，二分音符。先跟着弹，再关掉 solo 自己来。",
                 en: "The 3rd and 7th of each chord in half notes. Play along, then mute the solo and play it yourself." },
          bars: [
            { chord: "Dm7",   solo: [{ note: "F4", dur: 2 }, { note: "C5", dur: 2 }] },
            { chord: "G7",    solo: [{ note: "B4", dur: 2 }, { note: "F4", dur: 2 }] },
            { chord: "Cmaj7", solo: [{ note: "E4", dur: 2 }, { note: "B4", dur: 2 }] },
            { chord: "Cmaj7", solo: [{ note: "C5", dur: 1 }] }
          ] },
        { id: "arpeggio-line", zh: "琶音与 b9", en: "Arpeggios, b9", tempo: 120, comp: "drop2",
          tip: { zh: "沿和弦琶音走，G7 上加九音和降九音，最后落到 Cmaj7。",
                 en: "Arpeggios of each chord; over G7 the 9th and the flat 9th lead into Cmaj7." },
          bars: [
            { chord: "Dm7",   solo: eighths("D4 F4 A4 C5 E5 D5 C5 A4") },
            { chord: "G7",    solo: eighths("B3 D4 F4 A4 Ab4 F4 D4 B3") },
            { chord: "Cmaj7", solo: eighths("C4 E4 G4 B4 D5 B4 G4 E4") },
            { chord: "Cmaj7", solo: [{ note: "E4", dur: 4 }, { note: "D4", dur: 8 }, { note: "C4", dur: 8 }, { rest: true, dur: 2 }] }
          ] }
      ] }
  ];
})();
