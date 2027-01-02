/* 和弦大全 / Chords: chord progressions (和弦连接). A hand-written table of common progressions, each in degrees of its key
   with a short note on why it works and, since 1.6.2, where / feel / how notes on playing it in real music; forChord()
   finds the ones a chord belongs to and spells them in that chord's key.
   Every one of the 32 qualities appears in at least one of the 32 progressions (tests/chord-book.test.mjs). Pure: no DOM, no PAD.
   A progression is not anyone's property; the notes are our own words. Pachelbel's canon (1680s) is public domain.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Progs = (function () {
  "use strict";
  function mod12(n) { return ((n % 12) + 12) % 12; }

  /* ch: [semitones from the key's tonic, quality id, bass in semitones from the tonic (slash chords only)];
     rn: each chord's Roman numeral; bassStep: the 0-based key degree of a slash bass, so V6 is spelled from the numeral
     itself; legend: a line under the numerals when it teaches their inversions; key: "maj" or "min" (the tonic of a
     minor key is its i) */
  var LIST = [
    { id: "pop", key: "maj", zh: "流行四和弦", en: "Pop four",
      ch: [[0, ""], [7, ""], [9, "m"], [5, ""]], rn: ["I", "V", "vi", "IV"],
      why: {
        zh: "四个都是大调自己的三和弦，相邻两个至少共用一个音，所以换得顺。V 不回 I 而去 vi，留个悬念；IV 再把耳朵推回 I，于是能一直循环。",
        en: "All four are the key's own triads, and each pair shares at least one note, so the changes are smooth. V goes to vi instead of home, which keeps you waiting; IV then leads back to I, so it loops forever."
      },
      use: {
        where: { zh: "2000 年代以来的流行、摇滚民谣和电影插曲，这一圈最常听见。", en: "Pop, rock ballads and film songs since the 2000s: the loop you hear most." },
        feel: { zh: "中速，一小节一个和弦，四小节一圈；扫弦或分解都行。", en: "Medium, one chord a bar and four bars a loop; strummed or picked." },
        how: { zh: "从 vi 起就是下一张卡；把 V 换成 V7 再回 vi，同一圈会拐个弯。", en: "Start on vi (the next card), or make V a V7 so the loop leans to vi instead of home." }
      } },
    { id: "sad", key: "maj", zh: "从 vi 开始的四和弦", en: "Pop four from vi",
      ch: [[9, "m"], [5, ""], [0, ""], [7, ""]], rn: ["vi", "IV", "I", "V"],
      why: {
        zh: "和流行四和弦是同一组和弦，只是从小和弦 vi 开始。耳朵先把 vi 当成家，整段听着更伤感；V 最后又把它拉回 vi。",
        en: "The same four chords as the pop four, started on the minor vi. The ear takes vi as home, so it sounds sadder, and V at the end pulls back to vi."
      },
      use: {
        where: { zh: "抒情的流行、片尾曲和慢摇滚，小调那一面听起来更伤感。", en: "Sad pop, end-credit songs and soft rock: the same loop from its minor side." },
        feel: { zh: "慢到中速，一小节一个；分解比扫弦更贴这种情绪。", en: "Slow to medium, a chord a bar; picking suits the mood better than strumming." },
        how: { zh: "最后停在 V7 回 vi（假终止），不落回 I，伤感就一直悬着。", en: "End on V7 back to vi, a deceptive turn; the loop avoids landing on I and stays open." }
      } },
    { id: "fifties", key: "maj", zh: "五十年代进行", en: "Fifties progression",
      ch: [[0, ""], [9, "m"], [5, ""], [7, ""]], rn: ["I", "vi", "IV", "V"],
      why: {
        zh: "I 和 vi 共用两个音，像同一个和弦换了颜色。IV、V 一级一级往上走，V 里的导音（大调第七级）离主音只差半音，所以又想回到 I 重新开始。",
        en: "I and vi share two notes, like one chord changing colour. IV and V climb step by step, and V holds the leading tone, a half step below the tonic, so it wants to start again on I."
      },
      use: {
        where: { zh: "五十年代的流行、嘟哇普和早期摇滚慢歌。", en: "1950s pop, doo-wop and the slow side of early rock and roll." },
        feel: { zh: "中速，一小节一个，鼓点稳，扫弦整齐。", en: "Medium, a chord a bar over a steady backbeat, with even strums." },
        how: { zh: "把 I 弹成 I(add6) 再进 vi，声部几乎不动，年代感更足。", en: "Play I as I(add6) before the vi: the voices barely move and the era comes through." }
      } },
    { id: "three", key: "maj", zh: "三个主要和弦", en: "The three primary chords",
      ch: [[0, ""], [5, ""], [7, ""], [0, ""]], rn: ["I", "IV", "V", "I"],
      why: {
        zh: "I、IV、V 三个和弦合起来正好是大调的七个音。V 带着导音，最想回家，所以 V 到 I 是最有力的结束（正格终止）。",
        en: "Together I, IV and V hold all seven notes of the major scale. V carries the leading tone and wants home most, so V to I is the strongest ending (an authentic cadence)."
      },
      use: {
        where: { zh: "民谣、乡村和儿歌里最基础的三和弦循环。", en: "Folk, country and simple songs: the first three chords anyone learns." },
        feel: { zh: "中速偏快，一小节一个；也可以两拍一个，催着走。", en: "Medium to fast, a bar each, or two beats each to push it along." },
        how: { zh: "最后一次用 V7 回 I；想收得柔和就去掉最后的 V，直接 IV 回 I（变格终止）。", en: "Use V7 for the last return; for a softer close drop the final V and go straight from IV to I." }
      } },
    { id: "plagal", key: "maj", zh: "变格终止", en: "Plagal cadence",
      ch: [[0, ""], [5, ""], [0, ""]], rn: ["I", "IV", "I"],
      why: {
        zh: "IV 回 I 没有导音，两个和弦又共用主音，所以结束得比 V 到 I 柔和。教堂里唱的「阿门」就是这一下。",
        en: "IV back to I has no leading tone, and the two chords share the tonic, so it ends more gently than V to I. It is the sung \"Amen\" at the end of a hymn."
      },
      use: {
        where: { zh: "赞美诗、福音和民谣里的「阿门」尾声。", en: "Hymns, gospel and folk: the Amen ending." },
        feel: { zh: "慢，一小节一个和弦，长音或整和弦扫下去。", en: "Slow, a chord a bar, held long or strummed as whole chords." },
        how: { zh: "把 IV 弹成 IVmaj7，或在它前面加 I(add6)，收尾更开阔；它当结尾比当循环更常见。", en: "Play the IV as IVmaj7, or put an I(add6) before it; it works better as an ending than as a loop." }
      } },
    { id: "circle", key: "maj", zh: "五度圈", en: "Circle of fifths",
      ch: [[0, ""], [5, ""], [11, "dim"], [4, "m"], [9, "m"], [2, "m"], [7, ""], [0, ""]],
      rn: ["I", "IV", "vii°", "iii", "vi", "ii", "V", "I"],
      why: {
        zh: "根音每次往下五度（IV 到 vii° 那一步是减五度，好留在调里），走遍大调的七个和弦再回家。每一步都是最有力的根音进行，所以听着顺理成章。vii° 是减三和弦，因为大调里它的五音比纯五度少半音。",
        en: "Each root falls a fifth (IV to vii° is a diminished fifth, to stay in the key), through all seven chords of the key and home. Every step is the strongest root move there is, so it sounds inevitable. vii° is diminished because, in the key, its fifth is a half step short."
      },
      use: {
        where: { zh: "爵士标准曲和老流行里，转调时常常走一圈五度。", en: "Jazz standards and old pop: a circle often turns up when a tune modulates." },
        feel: { zh: "中速，两拍或一小节一个；一小节一个时八小节一圈，和声走得快。", en: "Medium, two beats or a bar each; a bar each makes an eight-bar circle, and the harmony moves fast." },
        how: { zh: "根音每步往下五度，和弦音尽量留在同一把位；vii° 只经过，别停。", en: "Each root falls a fifth; keep the chord tones near one hand position and pass through vii° without stopping." }
      } },
    { id: "canon", key: "maj", zh: "卡农进行", en: "Canon progression",
      ch: [[0, ""], [7, "", 11], [9, "m"], [4, "m", 7], [5, ""], [0, "", 4], [5, ""], [7, ""]],
      rn: ["I", "V6", "vi", "iii6", "IV", "I6", "IV", "V"], bassStep: [null, 6, null, 4, null, 2, null, null],
      legend: { zh: "6 = 第一转位（三音在低音），6/4 = 第二转位（五音在低音）", en: "6 = first inversion (third in the bass), 6/4 = second inversion (fifth in the bass)" },
      why: {
        zh: "低音从主音一级一级往下走（do、ti、la、sol、fa、mi），上面的和弦跟着换；斜线和弦就是为了把低音排成这一条线。这是帕赫贝尔《卡农》（17 世纪，公有领域）的骨架。",
        en: "The bass walks down the scale from the tonic (do, ti, la, sol, fa, mi) while the chords change above it; the slash chords are there to keep that line. It is the frame of Pachelbel's Canon (17th century, public domain)."
      },
      use: {
        where: { zh: "十七世纪传下来的和声骨架，婚礼、流行和配乐里仍在用。", en: "A 17th-century frame still heard at weddings, in pop and in film cues." },
        feel: { zh: "慢到中速，一小节一个；低音从主音下到 mi，最后接 IV–V。", en: "Slow to medium, a chord a bar; the bass walks from the tonic down to mi, then IV–V." },
        how: { zh: "斜线和弦是为了那条低音线：让最低音单独走，上面的和弦少动。", en: "The slash chords exist for that bass line: let the lowest note walk and keep the top still." }
      } },
    { id: "ii-V-I", key: "maj", zh: "二五一", en: "ii–V–I",
      ch: [[2, "m7"], [7, "7"], [0, "maj7"]], rn: ["ii7", "V7", "Imaj7"],
      why: {
        zh: "根音每次往下五度。更妙的是三音和七音（引导音 guide tones）：ii7 的七音降半音成 V7 的三音，V7 的七音降半音成 Imaj7 的三音，另一个音不动。声部几乎不用走，所以爵士里到处都是。",
        en: "Each root falls a fifth. Better still, the 3rds and 7ths (guide tones): the 7th of ii7 falls a half step to the 3rd of V7, the 7th of V7 falls a half step to the 3rd of Imaj7, and the other note stays. The voices barely move, which is why jazz is full of it."
      },
      use: {
        where: { zh: "爵士标准曲、bossa nova 和灵魂乐最先学的三个和弦。", en: "Jazz standards, bossa nova and soul: the three chords a jazz player meets first." },
        feel: { zh: "中速，一小节一个或两拍一个；琶音或四分音符伴奏。", en: "Medium, a bar or two beats each; arpeggios or quarter-note comping." },
        how: { zh: "只弹三音和七音（引导音），根音交给贝斯；V7 上加 b9 或 13。", en: "Play the 3rds and 7ths and leave the root to the bass; add a b9 or 13 on V7." }
      } },
    { id: "minor-ii-V-i", key: "min", zh: "小调二五一", en: "Minor ii–V–i",
      ch: [[2, "m7b5"], [7, "7"], [0, "m"]], rn: ["iiø7", "V7", "i"],
      why: {
        zh: "小调里 ii 自然是半减七。V 借了和声小调升高的第七级，成了属七，带着导音，所以 V7 到 i 和大调一样有力，落下来却是小和弦。",
        en: "In a minor key ii is naturally half-diminished. V borrows the raised 7th of the harmonic minor and becomes a dominant 7th with a leading tone, so V7 to i is as strong as in major but lands on a minor chord."
      },
      use: {
        where: { zh: "小调爵士和拉丁曲里，进小调主和弦前的标准三步。", en: "Minor jazz and Latin tunes: the standard three steps into a minor tonic." },
        feel: { zh: "中速，一小节一个或两拍一个；iiø7 分解，V7 停一下。", en: "Medium, a bar or two beats each; arpeggiate iiø7 and let V7 hang." },
        how: { zh: "V7 加 b9 或 b13；b13 正好是 i 的小三音，解决时不用挪。", en: "Add b9 or b13 to V7; the b13 is already the minor 3rd of i, so it stays put." }
      } },
    { id: "minor-cadence", key: "min", zh: "小调终止", en: "Minor cadence",
      ch: [[0, "m"], [5, "m"], [7, ""], [0, "m"]], rn: ["i", "iv", "V", "i"],
      why: {
        zh: "小调本来的 v 是小和弦，没有导音，回 i 的劲不够。把它换成大三和弦 V（借和声小调的升七级），才有半音往上落到主音的拉力。",
        en: "The minor key's own v is a minor chord with no leading tone, so it pulls weakly. Making it major (borrowing the harmonic minor's raised 7th) gives the half step up into the tonic."
      },
      use: {
        where: { zh: "小调民歌、古典小调和摇滚小调的收尾。", en: "Minor folk, classical music and minor-key rock: the plain closing step." },
        feel: { zh: "慢到中速，一小节一个，V 停久一点再落回 i。", en: "Slow to medium, a chord a bar; hold the V a while before landing on i." },
        how: { zh: "V 用大三和弦才有导音；结尾前加 V7 或 iv6 更有古典味。", en: "Keep V major for its leading tone; a V7 or iv6 before the end sounds more classical." }
      } },
    { id: "andalusian", key: "min", zh: "安达卢西亚终止", en: "Andalusian cadence",
      ch: [[0, "m"], [10, ""], [8, ""], [7, ""]], rn: ["i", "bVII", "bVI", "V"],
      why: {
        zh: "低音沿着小调音阶一级一级往下走（la、sol、fa、mi），最后停在大三和弦 V 上；V 的导音想回 i，所以能一圈一圈转下去。弗拉门戈常用。",
        en: "The bass steps down the minor scale (la, sol, fa, mi) and stops on a major V, whose leading tone wants i again, so it can go round and round. Flamenco lives on it."
      },
      use: {
        where: { zh: "弗拉门戈、西班牙音乐和拉丁摇滚的下行低音。", en: "Flamenco, Spanish music and Latin rock: the falling bass line." },
        feel: { zh: "中速偏快，一小节一个，扫弦有劲，V 可以拖长。", en: "Medium to fast, a chord a bar with a hard strum; the V can stretch out." },
        how: { zh: "低音一直走 la-sol-fa-mi；把最后的 V 换成 V7 推回 i。", en: "Keep the bass walking la-sol-fa-mi; make the last V a V7 to push back to i." }
      } },
    { id: "minor-iv", key: "maj", zh: "借来的小四级", en: "Borrowed minor iv",
      ch: [[0, ""], [5, ""], [5, "m"], [0, ""]], rn: ["I", "IV", "iv", "I"],
      why: {
        zh: "iv 是从同名小调借来的：IV 的三音降半音（C 调里 F 和弦的 A 变成 Ab），再往下半音落到 I 的五音（G）。就这一个半音下行，听着带点伤感。",
        en: "iv is borrowed from the parallel minor: the 3rd of IV drops a half step (in C, the A of F becomes Ab), then falls another half step to the 5th of I (G). That one creeping line is the bittersweet sound."
      },
      use: {
        where: { zh: "六十年代流行、独立摇滚和慢歌里借小四级的那一下。", en: "1960s pop, indie rock and ballads: the borrowed minor iv." },
        feel: { zh: "中速偏慢，一小节一个；iv 停久一点，让半音听得见。", en: "Medium-slow, a chord a bar; hold the iv so the half step is heard." },
        how: { zh: "IV 的三音降半音进 iv，再降半音落到 I 的五音，一条线走完。", en: "The 3rd of IV falls a half step into iv, then another into the 5th of I: one line does it." }
      } },
    { id: "sus", key: "maj", zh: "挂留与解决", en: "Suspensions resolving",
      ch: [[0, "sus2"], [0, "sus4"], [0, ""]], rn: ["Isus2", "Isus4", "I"],
      why: {
        zh: "挂留和弦没有三音，听不出大小，像悬在半空。挂二的二音往上、挂四的四音往下，最后都落到三音上，和弦才「落地」。",
        en: "A sus chord has no 3rd, so it is neither major nor minor and seems to hang. The 2 rises and the 4 falls, both onto the 3rd, and only then does the chord land."
      },
      use: {
        where: { zh: "民谣、氛围流行和配乐的开头，悬着不落的地方。", en: "Folk, ambient pop and film cues: an intro that hangs in the air." },
        feel: { zh: "慢，一小节一个或更长，整和弦扫，别急着换。", en: "Slow, a bar or longer each; strum whole chords and don't rush the change." },
        how: { zh: "挂二先来、挂四再落回三音；这一串来回一次就是好引子。", en: "Start on sus2, pass through sus4, land on the 3rd; the same walk makes an intro." }
      } },
    { id: "dom-sus", key: "maj", zh: "属七挂四", en: "Dominant sus",
      ch: [[7, "7sus4"], [7, "7"], [0, ""]], rn: ["V7sus4", "V7", "I"],
      why: {
        zh: "V7sus4 把导音换成了主音，属和弦的张力先压着；挂四落到三音（导音），张力出来，再解决到 I。等于解决了两次。",
        en: "V7sus4 swaps the leading tone for the tonic, holding the dominant's tension back; the 4 falls to the 3rd (the leading tone), the tension arrives, and then it resolves to I. Two resolutions in a row."
      },
      use: {
        where: { zh: "福音、灵魂乐和爵士里进主和弦前的两次解决。", en: "Gospel, soul and jazz: a two-step arrival at the tonic." },
        feel: { zh: "中速，V7sus4 停一拍或一小节，再落 V7、落 I。", en: "Medium; sit on the V7sus4 a beat or a bar, then V7, then I." },
        how: { zh: "让挂四的音晚一点落到三音（导音），两次解决就听得清了。", en: "Let the 4 fall to the 3rd late, so the two resolutions are heard one after the other." }
      } },
    { id: "cliche", key: "maj", zh: "半音线（大调）", en: "Line cliché (major)",
      ch: [[0, ""], [0, "aug"], [0, "6"], [0, "7"], [5, ""]], rn: ["I", "I+", "I(add6)", "I7", "IV"],
      why: {
        zh: "根音不动，只有一个声部从五音半音往上爬（C 调里 G、G#、A、Bb），一条线把四个和弦串起来；最后 Bb 落到 IV 的三音 A。常用来做过门。",
        en: "The root stays while one voice climbs from the 5th in half steps (in C: G, G#, A, Bb), threading four chords on one line; the Bb then falls to the A of IV. A favourite way into a new section."
      },
      use: {
        where: { zh: "爵士标准曲和三十年代流行里进新段落的半音线。", en: "Jazz standards and 1930s pop: the half-step line into a new section." },
        feel: { zh: "中速，四个和弦各两拍或一小节，线要连起来。", en: "Medium; two beats or a bar each, and keep the moving line joined." },
        how: { zh: "根音按住不动，只听 G-G#-A-Bb 那条线；到 IV 时 Bb 落 A。", en: "Hold the root and follow G-G#-A-Bb; at IV the Bb falls to A." }
      } },
    { id: "minor-cliche", key: "min", zh: "半音线（小调）", en: "Line cliché (minor)",
      ch: [[0, "m"], [0, "mmaj7"], [0, "m7"], [0, "m6"]], rn: ["i", "i(maj7)", "i7", "i(add6)"],
      why: {
        zh: "根音不动，一个声部 G#→G→F# 半音下行（A 小调里）；四个和弦名字变了，其实只有一个音在动。小大七那一下最紧张，很像电影里的悬疑配乐。",
        en: "The root stays while one voice falls G#-G-F# in half steps (in A minor): four chord names, one moving note. The minor-major 7th is the tense one, the sound of a film's suspense scene."
      },
      use: {
        where: { zh: "黑色电影、悬疑配乐和小调标准曲里的下行半音。", en: "Film noir, suspense cues and minor standards: the falling half-step." },
        feel: { zh: "慢，一小节一个或更长，让每个和弦都停住。", en: "Slow, a bar or longer each, so every chord can be heard." },
        how: { zh: "根音不动，只让 G#-G-F# 往下走；停在 m(maj7) 最紧张。", en: "Keep the root and move G#-G-F#; stop on the minor-major 7th for the tightest sound." }
      } },
    { id: "dim-passing", key: "maj", zh: "减七经过", en: "Passing diminished",
      ch: [[0, ""], [1, "dim7"], [2, "m"], [7, ""]], rn: ["I", "#I°7", "ii", "V"],
      why: {
        zh: "#I°7 夹在 I 和 ii 中间，低音半音往上走（C、C#、D）。减七和弦全是小三度叠起来的，哪个音都想往外走半音，正好推进 ii。",
        en: "#I°7 sits between I and ii with the bass rising in half steps (C, C#, D). A diminished 7th is stacked minor thirds and every note wants to move a half step, which pushes straight into ii."
      },
      use: {
        where: { zh: "拉格泰姆、老爵士和歌舞片里连接 I 和 ii 的经过和弦。", en: "Ragtime, old jazz and show tunes: a passing chord between I and ii." },
        feel: { zh: "中速，经过的减七只占一拍或半拍，别停。", en: "Medium; the diminished 7th gets a beat or half a beat and never stops." },
        how: { zh: "低音走 C-C#-D；减七可当没有根音的 7b9，就近解决到 ii。", en: "Bass C-C#-D; think of it as a 7b9 without its root and resolve by the nearest step." }
      } },
    { id: "blues", key: "maj", zh: "十二小节布鲁斯", en: "Twelve-bar blues",
      ch: [[0, "7"], [5, "7"], [0, "7"], [7, "7"], [5, "7"], [0, "7"]], rn: ["I7", "IV7", "I7", "V7", "IV7", "I7"],
      bars: [4, 2, 2, 1, 1, 2],
      why: {
        zh: "四小节 I7、两小节 IV7、两小节 I7、一小节 V7、一小节 IV7、两小节 I7。三个都是属七和弦，按规矩都该解决，布鲁斯偏不解决，这股一直绷着的劲就是它的味道。",
        en: "Four bars of I7, two of IV7, two of I7, one of V7, one of IV7 and two of I7. All three are dominant 7ths that by the rules should resolve, and the blues never lets them: that unrelieved pull is its flavour."
      },
      use: {
        where: { zh: "十二小节布鲁斯、早期摇滚和爵士即兴的底子。", en: "Twelve-bar blues, early rock and jazz jams: the common ground." },
        feel: { zh: "中速，一小节一个，按 4 2 2 1 1 2 数；shuffle 或直八分。", en: "Medium, a chord a bar with the 4-2-2-1-1-2 count; shuffle or straight eighths." },
        how: { zh: "最后两小节用 I7-IV7-I7-V7 转回来；三音和降七音别急着解决。", en: "For a turnaround, use I7-IV7-I7-V7 in the last two bars; the 3rd and flat 7th keep rubbing." }
      } },
    { id: "power", key: "maj", zh: "强力和弦摇滚", en: "Power-chord rock",
      ch: [[0, "5"], [10, "5"], [5, "5"]], rn: ["I5", "bVII5", "IV5"],
      why: {
        zh: "强力和弦只有根音和五音，没有三音，不分大小，所以可以随便借 bVII（混合利底亚 Mixolydian 的味道）。开了失真也不会糊，摇滚的标准配置。",
        en: "A power chord is just root and 5th with no 3rd, neither major nor minor, so the bVII (a Mixolydian colour) slots right in. It stays clear under distortion, the rock standard."
      },
      use: {
        where: { zh: "七十年代以后的摇滚、朋克和金属 riff 的底子。", en: "Rock, punk and metal since the 1970s: the riff under everything." },
        feel: { zh: "快，两拍或四拍一个和弦，全下扫、开失真。", en: "Fast, two or four beats a chord, all downstrokes and distortion." },
        how: { zh: "bVII 给混合利底亚的味道；IV 跳回 I 一下，riff 就立住了。", en: "bVII gives a Mixolydian lift; the jump from IV back to I is what makes the riff." }
      } },
    { id: "maj7-float", key: "maj", zh: "大七漂浮", en: "Floating major 7ths",
      ch: [[0, "maj7"], [5, "maj7"]], rn: ["Imaj7", "IVmaj7"],
      why: {
        zh: "两个大七和弦来回，Cmaj7 和 Fmaj7 共用 C 和 E 两个音，换的时候几乎不动；大七度那点不协和让它一直有点飘，不想落地。",
        en: "Two major 7ths back and forth: Cmaj7 and Fmaj7 share C and E, so little moves, and the slight rub of the major 7th keeps it floating instead of landing."
      },
      use: {
        where: { zh: "七十年代的软摇滚和城市流行，九十年代以后的 neo-soul。", en: "1970s soft rock and city pop, and neo-soul since the 1990s." },
        feel: { zh: "慢，一小节一个或两小节一个，整和弦按住轻轻扫。", en: "Slow, a bar or two each; hold whole chords and strum lightly." },
        how: { zh: "两个和弦只差一两个音，让共同的 E 一直响；加 9 音更飘。", en: "Only a note or two move, so keep the shared E ringing; a 9th makes it float more." }
      } },
    { id: "add9-pop", key: "maj", zh: "加了颜色的流行四和弦", en: "Pop four with colour",
      ch: [[0, "add9"], [7, ""], [9, "m7"], [5, "add9"]], rn: ["Iadd9", "V", "vi7", "IVadd9"],
      why: {
        zh: "就是流行四和弦，只在 I、IV 上加九音、vi 上加七音。这些音都在大调音阶里，加了不改和弦的作用，只让声音更亮、更开阔。",
        en: "The pop four again with a 9th on I and IV and a 7th on vi. Those notes are all in the key, so they change no chord's job, only make the sound brighter and more open."
      },
      use: {
        where: { zh: "2000 年代以后的流行、影视插曲和独立流行。", en: "Pop, film songs and indie pop since the 2000s." },
        feel: { zh: "中速，一小节一个，扫弦要轻，让九音响出来。", en: "Medium, a chord a bar, a light strum so the 9ths can ring." },
        how: { zh: "九音放在三音上面，别放低音；换和弦时留一个共同音响着。", en: "Keep the 9th above the 3rd, never in the bass, and leave a common note ringing across changes." }
      } },
    { id: "funk9", key: "maj", zh: "九和弦律动", en: "Ninth-chord groove",
      ch: [[0, "9"], [5, "9"]], rn: ["I9", "IV9"],
      why: {
        zh: "九和弦是属七再加九音，不急着解决，只想律动。I9 和 IV9 之间好几个音只移半音（C 调里 E 到 Eb、Bb 到 A），所以放克常常一整首就靠这两个。",
        en: "A 9th chord is a dominant 7th plus the 9th: in no hurry to resolve, made to groove. Several notes move only a half step between I9 and IV9 (in C, E to Eb and Bb to A), so a funk tune can run on these two alone."
      },
      use: {
        where: { zh: "六十年代末以来的放克、灵魂乐和 disco。", en: "Funk, soul and disco since the late 1960s." },
        feel: { zh: "快，两拍一个或更短，切分、闷音，只弹高音几根弦。", en: "Fast, two beats or less a chord, syncopated and muted on the top strings." },
        how: { zh: "右手 16 分音符切着走，别解决；I9 和 IV9 就够了。", en: "Let a 16th-note right hand do the work and never resolve; I9 and IV9 are enough." }
      } },
    { id: "minor9", key: "min", zh: "小九和弦", en: "Minor ninths",
      ch: [[0, "m9"], [5, "m9"]], rn: ["im9", "ivm9"],
      why: {
        zh: "九音给小和弦加了一点亮色，听着柔。根音往上四度是最常见的进行之一，但两个都是小和弦，没有 V 到 I 那种结束感，适合一直反复，neo-soul 常用。",
        en: "The 9th brightens a minor chord and softens it. Up a fourth is one of the commonest root moves, but with two minor chords there is no V-to-I sense of ending, so it can repeat for ever, as neo-soul does."
      },
      use: {
        where: { zh: "九十年代以后的 R&B、neo-soul 和 lo-fi。", en: "R&B, neo-soul and lo-fi since the 1990s." },
        feel: { zh: "慢到中速，一小节一个，拖着弹，留白比音符多。", en: "Slow to medium, a chord a bar, lazy and sparse." },
        how: { zh: "两个和弦有三个共同音；九音放高，根音交给贝斯。", en: "Three notes stay put; keep the 9 high and leave the root to the bass." }
      } },
    { id: "colours", key: "maj", zh: "九与十三", en: "Ninths and thirteenths",
      ch: [[0, "maj9"], [9, "m11"], [5, "6/9"], [7, "13"]], rn: ["Imaj9", "vim11", "IV6/9", "V13"],
      why: {
        zh: "四个和弦都带着九音或十三音：maj9 的九音、m11 的九音和十一音、6/9 的六音和九音、13 的十三音。它们共用的音很多：m11 把 maj9 的五个音全包了进去，6/9 和 m11 共用四个音，13 的三音又正是 maj9 的七音。换和弦时只动一两个音，颜色像在慢慢移动。V13 的十三音正好是 I 的三音，回到 I 时那个音不用挪，一直亮着。",
        en: "Every chord here carries a 9th or a 13th: the 9 of maj9, the 9 and 11 of m11, the 6 and 9 of 6/9, the 13 of 13. They share plenty: m11 contains all five notes of maj9, 6/9 and m11 share four, and the 3rd of 13 is the 7th of maj9. A change moves only a note or two, so the colour seems to glide rather than switch. The 13th of V13 is the 3rd of I, so it stays put when the progression comes home, still ringing."
      },
      use: {
        where: { zh: "bossa nova、爵士流行和动画配乐里挑颜色的和弦。", en: "Bossa nova, jazz-pop and animation scores: chords chosen for colour." },
        feel: { zh: "中速，一小节一个，轻扫或分解，让延伸音都听得见。", en: "Medium, a chord a bar, light strums or arpeggios so every extension is heard." },
        how: { zh: "用省根音的四弦按法，根音交给贝斯；V13 的 13 就是 I 的三音。", en: "Use rootless four-string shapes and leave the root to the bass; the 13 of V13 is the 3rd of I." }
      } },
    { id: "add11", key: "maj", zh: "加十一", en: "Add 11",
      ch: [[0, "add11"], [5, "add11"]], rn: ["Iadd11", "IVadd11"],
      why: {
        zh: "加十一和弦把四音放在大三音上面，两个音只隔半音，像挂留一样磨着，却从不落到三音上解决。它没有七音的重量，也没有属和弦的拉力，所以更像一种颜色，而不是一个句号。",
        en: "An add11 puts the 4th on top of the major 3rd. The two are a half step apart and rub like a suspension, but the 4 never falls to the 3rd and settles. With no 7th and no dominant pull it is a colour rather than a full stop."
      },
      use: {
        where: { zh: "民谣摇滚、独立流行和配乐里做铺垫的颜色和弦。", en: "Folk rock, indie pop and film cues: a colour chord to pad with." },
        feel: { zh: "慢，一小节一个或更慢，整和弦扫，别加七音。", en: "Slow, a bar or slower; strum whole chords and leave the 7th out." },
        how: { zh: "让四音一直磨着三音、不解决；到 IV 时指型整体上移四度。", en: "Let the 4th rub the 3rd and never resolve; on IV the same grip moves up a fourth." }
      } },
    { id: "altered9", key: "maj", zh: "变化属七（升九）", en: "Altered dominant (sharp 9)",
      ch: [[0, "7#9"], [5, "7#9"]], rn: ["I7#9", "IV7#9"],
      why: {
        zh: "升九音其实就是小三音，和大三音一起响：同一个和弦里同时有大三度和小三度，磨得很厉害。它仍然是个属七和弦，解决到主和弦时那股拉力还在；停在 I 或 IV 上不解决，就成了一大块悬着的颜色。",
        en: "The sharp 9 is really a minor 3rd sounding at the same time as the major 3rd: one chord holding both, a hard rub. It is still a dominant 7th, so the pull is there when it resolves; left unresolved on I or IV it becomes a large suspended colour."
      },
      use: {
        where: { zh: "六十年代末的迷幻摇滚、放克和爵士摇滚。", en: "Psychedelic rock, funk and jazz rock since the late 1960s." },
        feel: { zh: "中速，两拍或一小节一个，clean 或失真都行。", en: "Medium, two beats or a bar each, clean or dirty." },
        how: { zh: "大三音和 #9 一起响才是那个味道；要解决就落到卡上的 IV7#9。", en: "Sound the major 3rd and the #9 together; if it resolves, it goes to the card's IV7#9." }
      } },
    { id: "altered-b9", key: "maj", zh: "变化属七（降九）", en: "Altered dominant (flat 9)",
      ch: [[0, "7b9"], [5, "7b9"]], rn: ["I7b9", "IV7b9"],
      why: {
        zh: "降九音就在根音上方半音，耳朵一直听它想往下落到根音上。放在 I 或 IV 上，这个小二度的摩擦只是颜色，不是真要解决，所以两个和弦可以来回挂着。",
        en: "The flat 9 sits a half step above the root and leans down onto it. On I or IV that rub is colour rather than a cadence, so the two chords can hang there without settling."
      },
      use: {
        where: { zh: "爵士、歌舞片和悬疑配乐里带小二度摩擦的属和弦。", en: "Jazz, show tunes and suspense cues: a dominant with a flat 9 rubbing." },
        feel: { zh: "慢到中速，一小节一个，停住别急着走。", en: "Slow to medium, a chord a bar; sit on it and don't hurry away." },
        how: { zh: "b9 就在根音上方半音，两个音一起留着；当颜色就不用解决。", en: "The b9 sits a half step over the root, so keep both; as colour it never has to resolve." }
      } },
    { id: "altered-fifth", key: "maj", zh: "变化属七（降五、升五）", en: "Altered dominant (flat/sharp 5)",
      ch: [[0, "7b5"], [5, "7#5"]], rn: ["I7b5", "IV7#5"],
      why: {
        zh: "降五和升五只是把五音换掉，三音和降七音不动，属七的骨架还在。五音降或升半音，和弦一会儿像减三和弦、一会儿像增三和弦，颜色变了，拉力没变。",
        en: "The flat and sharp 5 change only the fifth while the 3rd and flat 7th stay, so the dominant frame is intact. Lowered or raised by a half step, the fifth turns the chord diminished or augmented in colour; the pull stays."
      },
      use: {
        where: { zh: "爵士、融合和现代配乐里换掉五音的颜色。", en: "Jazz, fusion and modern scores: the fifth bent either way." },
        feel: { zh: "中速，一小节一个，琶音比扫弦更清楚。", en: "Medium, a chord a bar; arpeggios show the altered fifth better than strums." },
        how: { zh: "三音和降七音不动，只把五音降或升半音；两个和弦来回挂着。", en: "Keep the 3rd and flat 7th and move only the fifth; the pair can hang back and forth." }
      } },
    { id: "sharp11", key: "maj", zh: "升十一", en: "Sharp 11",
      ch: [[0, "maj7#11"], [5, "maj7#11"]], rn: ["Imaj7#11", "IVmaj7#11"],
      why: {
        zh: "大七和弦把十一音升高半音：自然的十一音比三音高半音，听着挤，所以常被避开；升高以后离开三音，成了 Lydian 调式那块很亮的颜色（#11 在五音下方半音，五音通常放在它上面或省掉）。I 和 IV 两个和弦之间只换一两个音，亮色却一直留着，所以听着开阔，不急着落地。",
        en: "Raising the 11th of a major 7th by a half step takes it off the major 3rd, where the natural 11 rubs, and turns it into the bright Lydian colour (the #11 sits a half step below the 5th, so the 5th is usually voiced above it or left out). Between I and IV only a note or two change, yet the brightness stays, so it sounds open and in no hurry to land."
      },
      use: {
        where: { zh: "六十年代以后的爵士、bossa 和配乐的开阔和声。", en: "Jazz, bossa and film scores since the 1960s: an open, bright colour." },
        feel: { zh: "慢，一小节一个或更长，整和弦按住让它亮着。", en: "Slow, a bar or longer; hold whole chords and let them ring." },
        how: { zh: "#11 放在五音下面半音或省掉五音；两个和弦只换一两个音。", en: "Put the #11 just under the 5th or leave the 5th out; only a note or two change." }
      } },
    { id: "m13", key: "min", zh: "小十三", en: "Minor 13",
      ch: [[0, "m13"], [5, "m13"]], rn: ["im13", "ivm13"],
      why: {
        zh: "十三音是根音上方的大六度，正好把忧伤的小三音托住，听着柔和不发闷。根音往上四度换到 iv，两个都是小和弦，没有属和弦那股要回家的劲，所以可以一圈一圈地转，停在哪儿都像还没说完。",
        en: "The 13th is a major 6th above the root, and it lifts the sad minor 3rd instead of thickening it. Moving up a fourth to iv keeps both chords minor, with no dominant pull home, so the pair can circle for as long as you like and never feels finished."
      },
      use: {
        where: { zh: "现代爵士、neo-soul 和配乐里的小调和弦。", en: "Modern jazz, neo-soul and film scores: the minor chord with a 13th." },
        feel: { zh: "慢，一小节一个，分解或轻扫，根音可以留给贝斯。", en: "Slow, a chord a bar; arpeggiate or strum lightly, root to the bass." },
        how: { zh: "十三音（大六度）放最上面最柔；两个和弦转起来没有结尾。", en: "Keep the 13th on top for the softest sound; the pair can circle with no ending." }
      } },
    { id: "sus9", key: "maj", zh: "九挂四", en: "9sus4",
      ch: [[0, "9sus4"], [5, "9sus4"]], rn: ["I9sus4", "IV9sus4"],
      why: {
        zh: "四音把三音挂起来，和弦因此既不大也不小；九音和降七音又给它加上属和弦的重量，所以它不是普通的挂留，而是一个能自己站住的颜色。I 和 IV 是同一个和弦性质往上移四度，指型不变，根音往上走四度；四音、降七音和九音把挂留的颜色留住。",
        en: "The 4th suspends the 3rd, so the chord is neither major nor minor, while the 9th and flat 7th give it a dominant's weight: not a plain sus, but a colour that can stand on its own. I and IV are the same chord quality a fourth higher: the grip stays the same and the root moves up a fourth, while the 4th, flat 7th and 9th keep the suspended colour."
      },
      use: {
        where: { zh: "七十年代灵魂乐、城市流行和现代 R&B 的铺底。", en: "1970s soul, city pop and modern R&B: a pad that stands on its own." },
        feel: { zh: "中速，一小节一个，整和弦按住，轻轻切分。", en: "Medium, a chord a bar; hold whole chords with a light syncopation." },
        how: { zh: "挂四不落到三音，颜色一直留着；两个和弦同一个指型上移四度。", en: "Leave the 4th hanging instead of falling to the 3rd; the same grip moves up a fourth." }
      } },
    { id: "minor-add9", key: "min", zh: "小加九", en: "Minor add9",
      ch: [[0, "madd9"], [5, "madd9"]], rn: ["imadd9", "ivmadd9"],
      why: {
        zh: "九音只是加在小三和弦上面，没有七音，所以不带属和弦的拉力，也不像小九那样厚。它把小三和弦照亮一点，却还留着空处，两个和弦来回时听着轻，可以一直重复。",
        en: "The 9th is added to the minor triad with no 7th, so there is no dominant pull and none of the thickness of a minor 9. It brightens the triad while leaving space around it, and the two chords pass back and forth lightly enough to repeat indefinitely."
      },
      use: {
        where: { zh: "独立流行、民谣和 lo-fi 里轻的小调和弦。", en: "Indie pop, folk and lo-fi: a light minor chord." },
        feel: { zh: "慢到中速，一小节一个，分解或很轻的扫弦。", en: "Slow to medium, a chord a bar; fingerpicking or a very light strum." },
        how: { zh: "九音放高、不加七音，留着空处；换和弦时让共同音一直响。", en: "Keep the 9th high, skip the 7th for space, and hold the common tone across the change." }
      } }
  ];

  function bassOk(slot, c, strict) {
    if (!strict) return true;
    if (c.bass === null || c.bass === undefined) return slot[2] === undefined;
    return slot[2] !== undefined && mod12(slot[2] - slot[0]) === mod12(c.bass - c.root);
  }
  /* the slot a chord takes in a progression: its tonic slot if it has one there, else the first that fits */
  function find(p, c, strict) {
    var first = -1;
    for (var i = 0; i < p.ch.length; i++) {
      if (p.ch[i][1] !== c.q || !bassOk(p.ch[i], c, strict)) continue;
      if (p.ch[i][0] === 0) return i;
      if (first < 0) first = i;
    }
    return first;
  }

  /* spelling in the key: the tonic's name from the usual key signature, then each chord's letter counted up the scale from
     its Roman numeral (so #I°7 in G is G#°7, not Ab°7); the app's fixed names if that would need a double sharp or flat */
  var LET = "CDEFGAB", NAT = [0, 2, 4, 5, 7, 9, 11];
  var MAJ_KEY = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  var MIN_KEY = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  var DEG = ["I", "II", "III", "IV", "V", "VI", "VII"];
  function stepOf(rn) { return DEG.indexOf(/^[b#]?(VII|VI|IV|V|III|II|I)/i.exec(rn)[1].toUpperCase()); }
  function letter(tonic, step, pc) {
    var L = (LET.indexOf(tonic.charAt(0)) + step) % 7, acc = mod12(pc - NAT[L]);
    return acc === 0 ? LET.charAt(L) : acc === 1 ? LET.charAt(L) + "#" : acc === 11 ? LET.charAt(L) + "b" : null;
  }
  var ALT = { 1: ["C#", "Db"], 3: ["D#", "Eb"], 6: ["F#", "Gb"], 8: ["G#", "Ab"], 10: ["A#", "Bb"] };
  function keyName(key, mode) { return (mode === "min" ? MIN_KEY : MAJ_KEY)[key]; }
  /* the key's name: the usual one, unless the other spelling is the one that keeps the chord you looked up spelled as
     you looked it up (Ebm as vi is in Gb major, not F#) */
  function tonicFor(p, key, at, c) {
    var usual = keyName(key, p.key), want = Chords.NAMES[c.root], step = stepOf(p.rn[at]);
    if (letter(usual, step, c.root) === want || !ALT[key]) return usual;
    var other = ALT[key][0] === usual ? ALT[key][1] : ALT[key][0];
    return letter(other, step, c.root) === want ? other : usual;
  }
  function spell(p, tonic, i, c) {
    var rn = p.rn[i];
    var root = letter(tonic, stepOf(rn), c.root) || Chords.NAMES[c.root];
    var out = root + Chords.name({ root: 0, q: c.q, bass: null }).slice(1);
    if (c.bass !== null) {
      var step = p.bassStep && p.bassStep[i] != null ? p.bassStep[i] : null;
      out += "/" + ((step !== null && letter(tonic, step, c.bass)) || Chords.NAMES[c.bass]);
    }
    return out;
  }

  /* the progressions a chord appears in, each spelled in the key that puts the chord in its slot (find). A slash chord
     takes slots with the same bass; failing that, any slot of its quality, listed after the exact ones. Then
     progressions where the chord is the tonic come first, otherwise the table's order. */
  function forChord(c) {
    var out = [];
    LIST.forEach(function (p, n) {
      var at = find(p, c, true), exact = true;
      if (at < 0 && c.bass !== null && c.bass !== undefined) { at = find(p, c, false); exact = false; }
      if (at < 0) return;
      var key = mod12(c.root - p.ch[at][0]);
      var chords = p.ch.map(function (s) {
        return { root: mod12(key + s[0]), q: s[1], bass: s[2] === undefined ? null : mod12(key + s[2]) };
      });
      var tonic = tonicFor(p, key, at, c);
      out.push({
        p: p, key: key, keyName: tonic, at: at, n: n, exact: exact, chords: chords,
        names: chords.map(function (x, i) { return spell(p, tonic, i, x); })
      });
    });
    out.sort(function (a, b) {
      return (a.exact ? 0 : 1) - (b.exact ? 0 : 1) || (a.p.ch[a.at][0] === 0 ? 0 : 1) - (b.p.ch[b.at][0] === 0 ? 0 : 1) || a.n - b.n;
    });
    return out;
  }
  /* The shapes a progression is played with, chosen together (1.9.1). Picking each chord's nearest common shape on its
     own gave hands nobody plays: in C, 1-5-6-4 got F as 10x211, because an open string made it count as "open
     position". Songbooks and method books voice a progression as one hand: open chords in the open keys (C G D A E),
     with the usual barres (F 133211, Bm x24432, F#m 244222) where a chord has no open shape; in the other keys E- and
     A-shape barres on the low two strings, all within a few frets (I on the 6th string, IV and V on the 5th at the same
     place). So every chord picks from its familiar shapes (the hand-written ones: open chords, then the E and A barres,
     then the C and D shapes; computed ones only for a chord with too few of those), and the whole set is scored at once:
     how unfamiliar each shape is, plus how far the hand moves from each chord to the next, round the loop. A chord that
     comes back takes the same shape. The chord you came from keeps the shape in view (anchor), so the hand starts there.
     Pure; at most 7 distinct chords of 6 shapes each, so trying every set is cheap. */
  var POOL = 9;
  /* how far a shape is from the ones guitarists learn: tier 100 open, 80 E/A barre, 60 C/D shape, 0 computed (with a
     charge for what no book prints: a muted string inside the chord, open strings ringing under a hand at the 5th fret
     or higher, fewer than four strings); i is its place in the chord's own list, so the commoner of two wins */
  var CORE = { "": 1, m: 1, "7": 1, m7: 1, maj7: 1 };
  function unfamiliar(v, i, q) {
    var f = v.frets, s, n = 0, hi = 0, open = false, first = -1, last = -1, holes = 0;
    for (s = 0; s < 6; s++) if (f[s] >= 0) { n++; if (first < 0) first = s; last = s; if (f[s] === 0) open = true; else hi = Math.max(hi, f[s]); }
    for (s = first; s <= last; s++) if (f[s] < 0) holes++;
    var c = v.tier >= 100 ? 0 : v.tier >= 80 ? 1 : v.tier >= 70 ? 2 : v.tier > 0 ? 4.5 : CORE[q] ? 8 : 3.5;
    if (v.tier === 0) c += 3 * holes + (open && hi >= 5 ? hi - 3 : 0) + (n < 4 ? 1 : 0);
    return c + 0.2 * Math.max(0, v.pos - 7) + (v.tier > 0 ? 0.5 : 0.1) * Math.min(i, 6);
  }
  /* the cost of a change: the hand's move along the neck (an open chord sits at the nut, a closed one at its lowest
     fret; two frets is still the same place), then how far the fingers travel and how many strings start or stop
     sounding, so neighbours share a shape and a sound */
  function move(a, b) {
    var d = Math.abs(a.pos - b.pos), c = d <= 2 ? 0.25 * d : d <= 4 ? 0.5 + 0.6 * (d - 2) : 1.7 + 1.2 * (d - 4), s;
    for (s = 0; s < 6; s++) {
      var x = a.frets[s], y = b.frets[s];
      if ((x < 0) !== (y < 0)) c += 0.3;
      else if (x >= 0) c += 0.07 * Math.abs(x - y);
    }
    return c;
  }
  /* Movable shapes every barre-chord chart prints next to the E and A shapes, but which the single-chord pages leave
     out of a chord's 24 (they are ranked there by their own rules, which this file does not touch): the small dim,
     m7b5, dim7 and aug grips on the top four strings (D-string root), and the E-shape aug, 6, sus4, m(maj7) and m6, so
     a line cliché or a passing chord can stay in the hand the rest of the progression is in. Same rows as MOVABLE in
     chords.js: [quality, root string, offsets from the root's fret (null = muted), fingers]. */
  var MORE = [
    ["dim", 2, [null, null, 0, 1, 3, 1], "001243"], ["m7b5", 2, [null, null, 0, 1, 1, 1], "001222"],
    ["dim7", 2, [null, null, 0, 1, 0, 1], "001324"], ["aug", 2, [null, null, 0, 3, 3, 2], "001342"],
    ["aug", 0, [0, 3, 2, 1, 1, 0], "143221"], ["6", 0, [0, 2, 2, 1, 2, 0], "133241"],
    ["sus4", 0, [0, 2, 2, 2, 0, 0], "123411"], ["mmaj7", 0, [0, 2, 1, 0, 0, 0], "132111"],
    ["m6", 0, [0, 2, 2, 0, 2, 0], "123141"]
  ];
  function more(c) {
    var out = [];
    if (c.bass !== null && c.bass !== undefined) return out;
    MORE.forEach(function (m) {
      if (m[0] !== c.q) return;
      var hi = 0;
      m[2].forEach(function (o) { if (o !== null) hi = Math.max(hi, o); });
      for (var r = mod12(c.root - Chords.OPEN[m[1]]); r + hi <= Chords.MAX_FRET; r += 12) {
        var frets = m[2].map(function (o) { return o === null ? -1 : r + o; });
        var fingers = m[3].split("").map(function (x, i) { return frets[i] === 0 ? 0 : +x; });
        out.push({ frets: frets, fingers: fingers, tier: 70, rank: 0, pos: Chords.position(frets),
          barre: Chords.barreFromFingers(frets, fingers) });
      }
    });
    return out;
  }
  /* a chord's candidates: its own list and the shapes above, the cheapest few by unfamiliar() */
  function pool(list, c) {
    var q = c.bass === null || c.bass === undefined ? c.q : "/", seen = {}, out = [];
    list.forEach(function (v, i) { seen[v.frets.join(",")] = true; out.push({ v: v, cost: unfamiliar(v, i, q) }); });
    more(c).forEach(function (v) { if (!seen[v.frets.join(",")]) out.push({ v: v, cost: unfamiliar(v, 0, q) }); });
    out.sort(function (a, b) { return a.cost - b.cost; });
    return out.slice(0, POOL);
  }
  function ckey(c) { return c.root + ":" + c.q + ":" + (c.bass === null || c.bass === undefined ? "" : c.bass); }
  /* lists[i]: the voicings of chord i (most common first); at: the chord the player came from, or -1; anchor: its
     shape in view, or null. Returns one voicing per chord (null where a chord has none). */
  function pickVoicings(chords, lists, at, anchor) {
    var ids = [], slot = [], opts = [], i;
    chords.forEach(function (c, n) {
      var k = ckey(c), j = ids.indexOf(k);
      if (j < 0) {
        j = ids.length; ids.push(k);
        opts.push(n === at && anchor ? [{ v: anchor, cost: 0 }] : pool(lists[n] || [], c));
      } else if (n === at && anchor) opts[j] = [{ v: anchor, cost: 0 }];
      slot.push(j);
    });
    /* the changes round the loop, counted once per pair of distinct chords with how often they happen; each pair's
       costs for every two shapes worked out once, so the search below only adds numbers */
    var n = chords.length, pairs = {}, links = [];
    for (i = 0; n > 1 && i < n; i++) {
      var x = slot[i], y = slot[(i + 1) % n];
      if (x === y) continue;
      var pk = x < y ? x + "," + y : y + "," + x;
      if (pairs[pk]) { pairs[pk].times++; continue; }
      var m = opts[x].map(function (a) { return opts[y].map(function (b) { return move(a.v, b.v); }); });
      links.push(pairs[pk] = { a: x, b: y, m: m, times: 1 });
    }
    var choice = [], best = null, bestCost = Infinity;
    /* the links are checked as soon as both of their chords have a shape, so a set already dearer than the best is cut */
    function walk(j, sum) {
      if (sum >= bestCost - 1e-9) return;
      if (j === ids.length) { bestCost = sum; best = choice.slice(); return; }
      if (!opts[j].length) { choice[j] = -1; walk(j + 1, sum); return; }
      for (var k = 0; k < opts[j].length; k++) {
        choice[j] = k;
        var add = opts[j][k].cost;
        for (var l = 0; l < links.length; l++) {
          var L = links[l], other = L.a === j ? L.b : L.b === j ? L.a : -1;
          if (other < 0 || other > j || choice[other] < 0) continue;
          add += L.times * (L.a === j ? L.m[k][choice[other]] : L.m[choice[other]][k]);
        }
        walk(j + 1, sum + add);
      }
    }
    walk(0, 0);
    return slot.map(function (j) { return best && best[j] >= 0 ? opts[j][best[j]].v : null; });
  }

  return { LIST: LIST, forChord: forChord, pickVoicings: pickVoicings, keyName: keyName };
})();
