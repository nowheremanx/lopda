/* 和弦大全 / Chords: the screens. The main screen shows one chord's voicings one at a time (box or neck); the picker
   chooses a root, a quality and a bass; the finder names the chord your fingers make. docs/design/chord-book.md 3-8.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var EN = PAD.lang === "en";
  var T = EN ? {
    strum: "Strum", arp: "Arpeggio", prev: "Prev", next: "Next", prevScale: "Prev scale", nextScale: "Next scale",
    whyTitle: "About the scale", common: "Common", pos: "Position", box: "Box", neck: "Neck", degrees: "Degrees", improv: "Improv",
    open: "open", fret: "fret {n}", of: "{i} / {n}", back: "Back", ok: "OK", pick: "Pick a chord", find: "Find", help: "Help",
    search: "C#m7b5, D/F#, Bbmaj7", unknown: "This book has {n} qualities ({q} is not one)", unknownEmpty: "Type a chord name", root: "Root", bass: "Bass", none: "none", recent: "Recent",
    byFrets: "Find by frets", sound: "Sound", vol: ["Off", "Low", "Mid"], tone: "Tone", tones: ["Steel", "Nylon", "Electric"], see: "Show chord",
    listen: "Play", noChord: "Not one of this book's {n} qualities", also: "also ", posLabel: "fret {n}",
    bassLab: "bass", order: "Shape order", orders: ["Common first", "By fret"],
    capo: "Capo", sounds: "sounds {c}", shapes: "Shapes", jazz: "Jazz",
    progs: "Progs", backProgs: "Back", progTitle: "Progressions with {c}", keyMaj: "{k} major", keyMin: "{k} minor", play: "Play", stopIt: "Stop",
    useTitle: "In use", where: "Where", feel: "Feel", how: "How",
    fingerings: "Practice", tonicShort: "Tonic", allCards: "All",
    start: "Start", bpm: "BPM", countIn: "Count-in {n}", lap: "Lap {n}", slower: "Slower", faster: "Faster",
    role: "{c} is {rn} here", spelled: "{c} is written {s} in this key: {rn}", loose: "{c} without its bass: {rn}",
    legend: "■ root ● chord ○ tension × avoid", inKey: "Picked for {k} plus this chord's notes. ",
    noVoicing: "No voicing for this chord"
  } : {
    strum: "扫弦", arp: "分解", prev: "上一个", next: "下一个", prevScale: "上一种音阶", nextScale: "下一种音阶",
    whyTitle: "音阶说明", common: "常用", pos: "把位", box: "框图", neck: "指板", degrees: "度数", improv: "即兴",
    open: "开放", fret: "第 {n} 把位", of: "{i} / {n}", back: "返回", ok: "好", pick: "选和弦", find: "找", help: "说明",
    search: "C#m7b5、D/F#、Bbmaj7", unknown: "这个版本只收 {n} 种和弦（认不出 {q}）", unknownEmpty: "先输入一个和弦名", root: "根音", bass: "低音（斜线和弦）", none: "无", recent: "最近看过",
    byFrets: "在指板上点出和弦", sound: "声音", vol: ["关", "小", "中"], tone: "音色", tones: ["钢弦", "尼龙", "电 clean"], see: "看这个和弦",
    listen: "听", noChord: "不是这一版的 {n} 种和弦", also: "也读作 ", posLabel: "{n} 品起",
    bassLab: "低音", order: "按法顺序", orders: ["常用在前", "按把位"],
    capo: "变调夹", sounds: "实际 {c}", shapes: "指型", jazz: "爵士",
    progs: "进行", backProgs: "返回", progTitle: "{c} 的和弦进行", keyMaj: "{k} 大调", keyMin: "{k} 小调", play: "听", stopIt: "停",
    useTitle: "现实用法", where: "场景", feel: "感觉", how: "怎么弹",
    fingerings: "练习", tonicShort: "主和弦", allCards: "全部",
    start: "开始", bpm: "拍 / 分", countIn: "预备 {n}", lap: "第 {n} 遍", slower: "慢一点", faster: "快一点",
    role: "{c} 在这里是 {rn}", spelled: "{c} 在这个调里写作 {s}，是 {rn}", loose: "按不带低音的 {c} 算，是 {rn}",
    legend: "■ 根音 ● 和弦音 ○ 延伸音 × 避免音", inKey: "按 {k}和这个和弦的音选的。",
    noVoicing: "这个和弦没有按法"
  };
  /* the help screen's words (1.5.3): ten short sections in the UI's own terms. Nothing here changes the book; it
     only says what the screens already do (docs/design/chord-book.md 17). A row is [label, sentence], or with a
     third true an unlabelled muted line. */
  var HELP = EN ? [
    { h: "Reading the picture", rows: [
      ["Box", "a dot is a fretted note and its number is the finger; a square is the root, a bar is a barre."],
      ["Neck", "the shape on 15 frets; its notes are big dots (the root a square), the chord's other notes small ones."],
      ["Degrees", "every place in the box's five frets is named by its degree; the notes being held are reversed."],
      ["Improv", "a scale over 15 frets; root square, chord tone dot, tension ring, avoid cross."],
      ["Tapping", "a tap on the picture plays just that note; a tap on a sounding string below plays that string alone."],
      ["", "■ root · ● chord tone · ○ tension · × avoid", true]
    ] },
    { h: "Chord names", rows: [
      ["Name", "root + quality, like Cmaj7; the note after a slash is another bass, like D/F#."],
      ["Enharmonics", "C#/Db and Eb/D# appear only in the picker's root and bass grids; names, degrees and saves use the book's spelling (C#, Eb)."],
      ["Scope", "32 qualities in 6 groups; this book has these, in standard tuning (EADGBE)."],
      ["Keyboard", "Picker: SELECT switches the arrows between root and bass; ←→ change the selected group, ↑↓ the quality."]
    ] },
    { h: "Shapes", rows: [
      ["Common / Position", "two orders of the same shapes; at most 24 per chord."],
      ["Position", "fret N is counted from the capo; with capo 2, fret 1 on the picture is fret 3 on the guitar."],
      ["Open", "open strings are played; an open shape sits near the nut."],
      ["No shape", "some root / quality / bass combinations have no shape in this book; it says \"No voicing for this chord\" and the screen stays."]
    ] },
    { h: "Degrees and scales", rows: [
      ["Degrees", "R root; 3 / b3 third; 5 / b5 / #5 fifth; 7 / b7 seventh; 9 / b9 / #9, 11 / #11, 13 / b13 are extensions."],
      ["Tension / avoid", "a tension is colour you can hold; an avoid note is a half step over a chord tone (or the 3 over a sus4): pass through it."],
      ["Improv", "square root, filled dot chord tone, ring tension, cross avoid; chord tones missing from a pentatonic or blues scale are added."]
    ] },
    { h: "Capo", rows: [
      ["Shape stays", "you pick a shape; with capo 2, C's shape sounds D."],
      ["Follows the capo", "the info line reads \"Capo 2 · sounds D\"; scales, progressions and the note under each string use the sounding pitch."],
      ["Picture stays", "the picture and shape list do not move with the capo; capo 0 is the same as no capo."]
    ] },
    { h: "Jazz shapes", rows: [
      ["Filter", "All / Jazz in the picker; it only changes the shapes you see, not the chord, search, finder or sound."],
      ["Five families", "Shell (3 strings: root + third + seventh, or a sixth / added 9 / 11 when there is no seventh), Drop 2 / Drop 3 (4-string drop voicings), Rootless (4 strings, no root), Triad (3 strings)."],
      ["No Shell", "a 9, 13 or 7b9 must sound its extension, so it has no Shell; three strings cannot hold it."],
      ["The finder's name", "a Rootless shape leaves out the root, so the finder names it by its notes; it may read as another chord (Cmaj9's xx2433 reads as Em7)."]
    ] },
    { h: "Progressions", rows: [
      ["Roman numerals", "I (or i) is the tonic, ii, IV and V are degrees; the 6 in V6 / I6 is the first inversion (third in the bass), 6/4 the second (fifth in the bass)."],
      ["Tonic", "keeps only the cards where this chord is I (or i) in its key; the button sits in the progressions header, and every visit starts with all of them."],
      ["Play", "one chord a bar; tap again to stop. A chord chip opens it; the header's Back returns to the same cards, filter and scroll."],
      ["Practice", "each card's Practice page shows every chord's shape in that card; a tap opens it, and Back returns to the same card."],
      ["Metronome", "Start counts one bar in, then lights the card's chords bar by bar and loops; - / + set the tempo (40-160). While it runs a tap strums that chord. The phone's silent switch silences it; the squares still keep the beat."],
      ["In use", "each card's In use page gives where it is common, how it feels and how to play it; no songs are named."]
    ] },
    { h: "Finder", rows: [
      ["x / o / ·", "x is muted, o open, · a held string (tap to mute)."],
      ["Position", "- / + move the whole shape; open and muted strings stay."],
      ["Name", "named by the sounding notes; it may have more than one reading (\"also …\")."],
      ["Temporary shape", "a shape not in the book is shown first as a temporary one and goes when the chord changes."],
      ["Keyboard", "Finder: SELECT enters the grid, arrows move, A changes the cell, START shows the chord, B leaves the grid."]
    ] },
    { h: "Sound", rows: [
      ["Strum / arpeggio", "the footer reads Prev, Arpeggio, Strum, Next: Strum plays every sounding string at once and Arpeggio picks them one after another. A finger slid across the string row strums the strings it crosses: left to right down, right to left up."],
      ["Sound off", "the picker's Sound row (Off / Low / Mid) sets the level; the phone's silent switch mutes the guitar too."],
      ["One note", "a tap on the picture or on a sounding string below plays just that note."],
      ["Tone", "Steel is a picked acoustic: bright, ringing, with a slow shimmer; Nylon is a classical played with the fingers: warm, soft and short; Electric clean is a pickup through a clean amp: round, even and the longest. A change takes effect at once, and an old save is Steel."]
    ] },
    { h: "Scope", rows: [
      ["This book", "32 qualities, standard tuning EADGBE, capo 0–12; other tunings and a left-handed layout are not covered."],
      ["Examples", "the progressions are common harmonic patterns; no songs are named."]
    ] }
  ] : [
    { h: "读图", rows: [
      ["框图", "点是指按的品，点里的数字是手指；方块是根音，横条是横按。"],
      ["指板", "15 品上的按法；按的是大点，和弦的其他音是小点。"],
      ["度数", "五个品上每个位置写音级；在按的音反白。"],
      ["即兴", "15 品的音阶；方块根音，实心点和弦音，空心圈延伸音，叉避免音。"],
      ["点图", "点一个位置只放那个音；底下一排响的弦也能点。"],
      ["", "■ 根音 · ● 和弦音 · ○ 延伸音 · × 避免音", true]
    ] },
    { h: "和弦名", rows: [
      ["名字", "根音 + 性质，如 Cmaj7；斜线后的低音是另一个音，如 D/F#。"],
      ["等音", "C#/Db、Eb/D# 只写在选和弦的根音和低音格子里；和弦名、音级和存档用书里的名字（C#、Eb）。"],
      ["范围", "32 种性质分 6 组；这一版只收这些，标准调弦 EADGBE。"],
      ["键盘", "选和弦：SELECT 在根音 / 低音之间切换，←→ 改选中的一组，↑↓ 换性质。"]
    ] },
    { h: "按法", rows: [
      ["常用 / 把位", "同一批按法的两种顺序；每个和弦最多 24 条。"],
      ["把位", "第 N 把位从变调夹算起；capo 2 时，图上的第 1 品是琴上的第 3 品。"],
      ["开放", "空弦参与；开放按法通常就在琴枕附近。"],
      ["没有按法", "有些根音 / 性质 / 低音组合这一版没有按法，会提示「这个和弦没有按法」，主屏不动。"]
    ] },
    { h: "音级和音阶", rows: [
      ["音级", "R 根音；3 / b3 三音；5 / b5 / #5 五音；7 / b7 七音；9 / b9 / #9、11 / #11、13 / b13 是延伸音。"],
      ["延伸音 / 避免音", "延伸音是色彩，可以停；避免音是和弦音上方半音（挂四上的 3 也算），只能经过。"],
      ["即兴", "方块根音，实心点和弦音，空心圈延伸音，叉避免音；五声和布鲁斯缺的和弦音会补上。"]
    ] },
    { h: "变调夹", rows: [
      ["手型不变", "选的是手型；capo 2 时 C 的按法实际响 D。"],
      ["跟着走", "信息行写「变调夹 2 · 实际 D」；音阶、进行和底部每根弦的音名都按实际音算。"],
      ["图不变", "图和按法列表不随 capo 变；capo 0 和没有变调夹时一样。"]
    ] },
    { h: "爵士层", rows: [
      ["指型", "选和弦里的「全部 / 爵士」；只换看的按法，不改和弦、搜索、反查和声音。"],
      ["五个家族", "Shell（3 根弦：根音 + 三音 + 七音；没有七音时用六音或加的 9 / 11）、Drop 2 / Drop 3（4 根弦的 drop 排列）、Rootless（4 根弦，不弹根音）、Triad（3 根弦的三和弦）。"],
      ["没有 Shell 的", "9、13、7b9 这类必须响延伸音的性质没有 Shell，三根弦放不下。"],
      ["反查的名字", "Rootless 故意不弹根音，反查按它的音命名，可能读出另一个和弦（Cmaj9 的 xx2433 读作 Em7）。"]
    ] },
    { h: "进行", rows: [
      ["罗马数字", "I（或 i）是主和弦，ii、IV、V 是级数；V6 / I6 的 6 是第一转位（三音在低音），6/4 是第二转位（五音在低音）。"],
      ["主和弦", "只留下这个和弦在它调里是 I（或 i）的卡；按钮在进行一屏的头部；每次打开都从全部开始。"],
      ["听", "一小节一个和弦；再点「停」。点卡上的和弦打开它；头部的「返回」回到刚才那一屏、同一个筛选和滚动位置。"],
      ["练习", "每张卡的「练习」打开这张卡所有和弦的按法；点一格打开它，返回回到同一张卡。"],
      ["节拍器", "「开始」先数一小节预备拍，然后按卡上的小节数一个个亮出和弦，一直循环；- / + 改速度（40-160）。打拍子时点一格是扫这个和弦。手机的静音键开着时没有声音，方块照样跳。"],
      ["现实用法", "每张卡的「现实用法」打开场景、感觉和怎么弹；不写歌名。"]
    ] },
    { h: "反查", rows: [
      ["x / o / ·", "x 不弹，o 空弦，· 是按住的弦（点一下变静音）。"],
      ["移把位", "- / + 把整个指型一起移，空弦和静音弦不动。"],
      ["名字", "按实际音命名，可能有多个读法（也读作 …）。"],
      ["临时按法", "不在书里的按法作为临时按法排在第一，换和弦就消失。"],
      ["键盘", "SELECT 进入格子，方向键移动，A 改这一格，START 看这个和弦，B 退出格子。"]
    ] },
    { h: "声音", rows: [
      ["扫弦 / 分解", "底部是「上一个 / 分解 / 扫弦 / 下一个」：「扫弦」一次扫响所有响的弦，「分解」一根一根拨；手指横着滑过底下那一排就是扫弦，从左往右往下扫，从右往左往上扫。"],
      ["关声", "选和弦里的「声音 关 / 小 / 中」调音量；手机的静音开关也会关掉吉他。"],
      ["单音", "点图上一个位置或底下一根响的弦，只放那个音。"],
      ["音色", "钢弦是用拨片弹的民谣吉他：亮、余音长、带一点闪；尼龙是用手指弹的古典吉他：暖、软、短；电 clean 是拾音器接干净的音箱：圆、匀、延音最长。换了立即生效，旧存档是钢弦。"]
    ] },
    { h: "范围", rows: [
      ["这一版", "32 种性质、标准调弦 EADGBE、capo 0–12；其他定弦和左手布局不做。"],
      ["例子", "进行是常见的和声套路，不写歌名。"]
    ] }
  ];
  function t(k, vars) { var s = T[k]; if (vars) for (var v in vars) s = s.split("{" + v + "}").join(vars[v]); return s; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function sfx(n) { try { PAD.sfx(n); } catch (e) {} }

  /* ---------------- state and save (section 5) ---------------- */
  var set = { v: 1, cur: { root: 0, q: "", bass: null, i: 0 }, sort: "common", view: "box", vol: 2, capo: 0, filter: "all", tone: 0, bpm: Metro.DEFAULT, recent: [] };
  var lastVol = 2;          /* the last level that made a sound: what the picker's 声音 row remembers (1.4.3) */
  var temp = null;          /* a voicing from the finder that is not in the chord's list: shown first until the chord changes */
  var spelledName = null;   /* the chord opened from a progression, as that key writes it (1.4.4) */
  var saveTimer = 0, VIEWS = ["box", "neck", "map", "scale"];
  function store() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { PAD.save("set", set); }, 300); }
  function adopt(s) {
    if (!s || s.v !== 1 || !s.cur) return;
    var c = s.cur;
    if (typeof c.root === "number" && c.root >= 0 && c.root < 12 && Chords.qual(c.q) &&
      (c.bass === null || (typeof c.bass === "number" && c.bass >= 0 && c.bass < 12)))
      set.cur = { root: c.root, q: c.q, bass: c.bass === c.root ? null : c.bass, i: Math.max(0, c.i | 0) };
    /* a save from before 1.4.4 may hold a combination with no voicing (Ab9/B and seventeen others): show C instead */
    if (!Chords.voicings(chord()).length) set.cur = { root: 0, q: "", bass: null, i: 0 };
    if (s.sort === "pos" || s.sort === "common") set.sort = s.sort;
    if (VIEWS.indexOf(s.view) >= 0) set.view = s.view;
    if (s.map === true) set.view = "map";   /* 1.2.0 kept the degree map as its own switch */
    if (s.vol === 0 || s.vol === 1 || s.vol === 2) set.vol = s.vol;
    if (s.lastVol === 1 || s.lastVol === 2) set.lastVol = s.lastVol;
    /* the guitar's voice (1.6.1): 0 Steel, 1 Nylon, 2 Electric clean; an old save, or any other value, is Steel */
    if (s.tone === 0 || s.tone === 1 || s.tone === 2) set.tone = s.tone;
    /* the practice page's tempo (1.9.0): one of the metronome's marks; an old save, or any other value, is 72 */
    if (Metro.valid(s.bpm)) set.bpm = s.bpm;
    /* the capo (1.4.10): a whole number 0-12; a save from before it, or any other value, is 0 */
    if (typeof s.capo === "number" && s.capo === Math.floor(s.capo) && s.capo >= 0 && s.capo <= 12) set.capo = s.capo;
    /* the picker's 指型 filter (1.5.0): only all / jazz; an old save, or any other value, is all. It stays jazz even
       when the chord in view has no jazz shapes: the main screen falls back to all until a chord with some comes up. */
    set.filter = s.filter === "jazz" ? "jazz" : "all";
    /* a save from before 1.4.2 may hold Ammaj7: show it as Am(maj7), once */
    if (Array.isArray(s.recent)) {
      var seen = {};
      set.recent = [];
      s.recent.forEach(function (n) {
        var c = typeof n === "string" ? Chords.parse(n) : null;
        if (!c) return;
        var name = Chords.name(c);
        if (seen[name]) return;
        seen[name] = true;
        set.recent.push(name);
      });
      set.recent = set.recent.slice(0, 8);
    }
  }
  function chord() { return { root: set.cur.root, q: set.cur.q, bass: set.cur.bass }; }
  /* the chord the strings actually sound: the shape chord moved up by the capo (15.2). Everything that is played, or
     worked out by key (the info line's real name, the scales, the progressions), uses it; the shape stays what the header,
     the picker, the voicings and the save hold. */
  function sounding(c) { return Chords.transpose(c, set.capo); }
  /* the real chord's name in the info line: the key's spelling when this chord came from a progression, else the book's */
  function soundingName(c) { return spelledName || Chords.name(sounding(c)); }
  function capoText() { return t("capo") + " " + set.capo; }
  /* the jazz layer is a second list, picked by the 指型 row (1.5.0). A chord with no jazz shape always shows the all
     list, even when the saved filter is jazz (section 16.4). */
  function jazzOn() { return set.filter === "jazz" && Chords.canJazz(chord()); }
  function pool(c) {
    var l = set.filter === "jazz" && Chords.canJazz(c) ? Chords.jazzVoicings(c) : Chords.voicings(c);
    return set.sort === "pos" ? Chords.byPosition(l) : l;
  }
  function list() {
    var all = pool(chord());
    /* a temp is only prepended when the pool does not already hold those frets: the jazz layer can make a shape
       temporary in one list while it is a normal member of the other, and All must stay 24 distinct shapes (1.5.0) */
    if (temp && temp.name === Chords.name(chord()) && !all.some(function (v) { return v.frets.join(",") === temp.v.frets.join(","); }))
      all = [temp.v].concat(all);
    return all;
  }
  function remember() {
    var n = Chords.name(chord());
    set.recent = [n].concat(set.recent.filter(function (r) { return r !== n; })).slice(0, 8);
  }
  function go(c, i) {
    /* eighteen root / quality / bass combinations have no voicing in this book (Ab9/B and the m9 family, the altered
       and ninth colours over some basses, C7b9/B and Cm13/B): refuse rather than blank the main screen (1.4.4, 1.4.7,
       1.4.8, 1.4.9) */
    if (!Chords.voicings(c).length) { sfx("err"); return false; }
    if (Chords.name(c) !== Chords.name(chord())) { temp = null; progBack = null; }
    spelledName = null;
    set.cur = { root: c.root, q: c.q, bass: c.bass === undefined ? null : c.bass, i: i || 0 };
    remember(); store(); show();
    return true;
  }

  /* ---------------- the improv view's scale (version 1.4) ---------------- */
  /* the scale shown for the chord in view: back to the chord's default whenever the chord changes (owner, 1.4.0), and
     picked by the key when the chord was opened from a progression (ctx: {key, minor, name}) */
  var md = { name: "", i: 0, ctx: null, sc: null };
  function modes() {
    var n = Chords.name(chord());
    if (md.name !== n) md = { name: n, i: -1, ctx: null, sc: null };
    if (!md.sc) md.sc = Scales.forChord(sounding(chord()), md.ctx);
    if (md.i < 0) md.i = md.sc.def;
    return md;
  }
  function stepMode(d) {
    var m = modes(), n = m.sc.list.length;
    if (n < 2) return false;
    m.i = (m.i + d + n) % n;
    sfx("move"); show();
    return true;
  }

  /* ---------------- the main screen ---------------- */
  var cv = $("pic"), wrap = $("pwrap");
  function current() {
    var l = list();
    /* belt and braces: a combination with no voicing never stays in view; C does (1.4.4) */
    if (!l.length && !(set.cur.root === 0 && set.cur.q === "" && set.cur.bass === null)) {
      set.cur = { root: 0, q: "", bass: null, i: 0 };
      l = list();
    }
    if (set.cur.i >= l.length) set.cur.i = l.length - 1;
    if (set.cur.i < 0) set.cur.i = 0;
    return { list: l, v: l[set.cur.i] };
  }
  /* The runtime's back key (runtime 1.9.0+, UI.md 8.1). The chord page is the main screen: there ◂ is not taken, so it
     closes the app (B keeps 1.5.2's way back to a progression list). From every page over it (the picker, the finder,
     the progressions, a card's shapes or notes, help, the why page) ◂ closes them all at once, back to the chord. */
  var backOn = false;
  function backSync() {
    if (typeof PAD.guard !== "function") return;
    var want = !!(whyOpen || helpOpen || inUseOpen || shapesOpen || gl || fs || pick);
    if (want === backOn) return;
    backOn = want;
    if (want) PAD.on("back", toChord); else PAD.off("back", toChord);
  }
  function toChord() {
    if (whyOpen) { whyOpen = false; $("whyfull").classList.remove("open"); }
    if (helpOpen) { helpOpen = false; $("help").classList.remove("open"); }
    if (inUseOpen) { inUseOpen = false; $("inuse").classList.remove("open"); $("ibody").innerHTML = ""; }
    if (shapesOpen) closeShapes(true);
    if (gl) { stopSeq(); progs.classList.remove("open"); gl = null; gshown = []; }
    if (fs) { finder.classList.remove("open"); fs = null; finderFromPicker = false; }
    if (pick) { picker.classList.remove("open"); pick = null; }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    sfx("tap");
    show();
  }
  function show() {
    backSync();
    var cur = current(), c = chord(), Q = Chords.qual(c.q), v = cur.v, sv = set.view === "scale";
    /* in the improv view the footer steps through scales, and a chord with a single scale leaves both off (1.4.3) */
    var one = sv && modes().sc.list.length < 2;
    $("prev").textContent = t(sv ? "prevScale" : "prev");
    $("next").textContent = t(sv ? "nextScale" : "next");
    $("prev").classList.toggle("sc", sv);
    $("next").classList.toggle("sc", sv);
    $("prev").disabled = one;
    $("next").disabled = one;
    /* the header keeps the shape's name: the capo moves the hand, not the chord's name (15.2). The key's spelling of a
       chord opened from a progression moves to the real name in the info line while a capo is on (capo 0 is unchanged). */
    $("cname").textContent = set.capo ? Chords.name(c) : (spelledName || Chords.name(c));
    var fixed = Chords.name(c);
    $("qname").textContent = EN ? Q.en : Q.zh;
    if (!set.capo && spelledName && spelledName !== fixed) $("qname").textContent += " · " + fixed;
    $("view").textContent = t(set.view === "map" ? "degrees" : set.view === "scale" ? "improv" : set.view);
    $("prog").textContent = t("progs");
    $("back").textContent = t("backProgs");
    $("back").style.display = progBack ? "block" : "none";
    if (set.view === "scale") { showScale(); paint(); return; }
    /* one row only: a long line (frets past 9 in brackets) takes a smaller font, and if even that is too wide it drops the
       fret position, which the picture shows anyway; a second row would shrink the picture. With a capo the frets, the capo
       and the real chord never drop, so the voicing's index goes first (15.1); capo 0 never reaches that last step. */
    $("line").classList.remove("deg");
    var line = $("line"), head = "", idx = "";
    if (v) {
      head = Chords.fretText(v.frets);
      if (set.capo) head += " · " + capoText() + " · " + t("sounds", { c: soundingName(c) });
      idx = t("of", { i: set.cur.i + 1, n: cur.list.length });
    }
    /* the family name is the last word, only in the jazz list: a temporary finder or progression shape has no family.
       The fallback order is .tight, then the family, then the position, then (with a capo) i / n; the frets, capo and
       real chord never go (section 16.4). */
    var fam = jazzOn() && v && v.fam ? " · " + Chords.JAZZ_LABEL[v.fam] : "";
    var pos = v ? (v.pos === 0 ? t("open") : t("fret", { n: v.pos })) : "";
    line.classList.remove("tight");
    line.textContent = v ? head + " · " + idx + " · " + pos + fam : "";
    if (line.scrollWidth > line.clientWidth) line.classList.add("tight");
    if (line.scrollWidth > line.clientWidth && fam) line.textContent = v ? head + " · " + idx + " · " + pos : "";
    if (line.scrollWidth > line.clientWidth) line.textContent = v ? head + " · " + idx : "";
    if (line.scrollWidth > line.clientWidth && set.capo) line.textContent = head;
    /* one cell per string, low E first, so what the hand plays can be read off: the note it sounds at this capo and its
       degree in the shape chord, the name spelled from the root's letter (1.7.0). A sounding cell keeps the string it plays for the row's swipe (1.7.0); its own click
       only answers the keyboard, because a tap or a swipe was already played on the pointer */
    var row = $("tones"), rootName = (/^[A-G][#b]?/.exec(soundingName(c)) || [""])[0];
    row.innerHTML = "";
    (v ? Chords.strings(v.frets, c, set.capo) : []).forEach(function (x) {
      if (!x) { row.appendChild(el("span", "tone mute", "x")); return; }
      var cell = el("button", "tone");
      cell.snd = x;
      cell.appendChild(el("b", "", Chords.spell(rootName, x.lab, x.pc)));   /* F# major's third is A# (1.7.0) */
      cell.appendChild(el("span", "", x.lab === "/" ? t("bassLab") : x.lab));
      cell.addEventListener("click", function (e) { if (e.detail === 0) playString(x); });
      row.appendChild(cell);
    });
    paint();
  }
  /* the improv view's words: the scale and how far through the list, its notes by kind, why it works and the legend */
  function showScale() {
    var m = modes(), o = m.sc.list[m.i], c = chord(), line = $("line"), row = $("tones");
    /* the scale is named after the chord the strings sound (the shape moved up by the capo), as the key writes it when the
       chord came from a progression: G#dim7 from a progression shows G#, not Ab (1.4.4) */
    var spelledRoot = spelledName ? (/^[A-G][#b]?/.exec(spelledName) || [""])[0] : "";
    $("qname").textContent = (spelledRoot || Chords.NAMES[sounding(c).root]) + " " + (EN ? o.en : o.zh) +
      (set.capo ? " · " + capoText() : "") + (m.sc.list.length > 1 ? " · " + t("of", { i: m.i + 1, n: m.sc.list.length }) : "");
    line.classList.remove("tight");
    line.classList.add("deg");
    line.innerHTML = "";
    o.line.forEach(function (n, i) {
      if (i) line.appendChild(document.createTextNode(" "));
      line.appendChild(el(n.kind === "a" ? "s" : n.kind === "t" ? "span" : "b", "", n.lab));
    });
    if (line.scrollWidth > line.clientWidth) line.classList.add("tight");
    row.innerHTML = "";
    var text = (m.sc.inKey && m.i === m.sc.def ? t("inKey", { k: m.ctx.label }) : "") + (EN ? o.why.en : o.why.zh);
    var why = el("div", "why2");
    why.appendChild(el("p", "", text));
    why.appendChild(el("p", "legend", t("legend")));
    why.title = t("whyTitle");
    why.addEventListener("click", function () { openWhy(text); });
    row.appendChild(why);
  }
  /* the why line is clamped to two lines beside the picture; a tap opens all of it, the legend under it (1.4.3) */
  var whyOpen = false;
  function openWhy(text) {
    $("wtitle").textContent = t("whyTitle");
    $("wtext").textContent = text;
    $("wlegend").textContent = t("legend");
    $("whyfull").classList.add("open");
    $("whyfull").querySelector(".body").scrollTop = 0;
    whyOpen = true;
    sfx("tap");
    backSync();
  }
  function closeWhy() { whyOpen = false; $("whyfull").classList.remove("open"); sfx("tap"); backSync(); }
  /* the help screen (1.5.3): opened from the picker's last row, one scrolling page of the terms the UI uses. The
     picker stays open behind it, so B (or 返回) goes back there and a second B closes the picker. */
  var helpOpen = false;
  function buildHelp() {
    var body = $("hbody");
    body.innerHTML = "";
    HELP.forEach(function (sec) {
      var box = el("div", "hsec");
      box.appendChild(el("h3", "", sec.h));
      sec.rows.forEach(function (r) {
        var p = el("p", "hrow" + (r[2] ? " muted" : ""));
        if (r[0]) p.appendChild(el("b", "", r[0] + (EN ? ": " : "：")));
        p.appendChild(document.createTextNode(r[1]));
        box.appendChild(p);
      });
      body.appendChild(box);
    });
  }
  function openHelp() {
    helpOpen = true;
    $("help").classList.add("open");
    $("hbody").scrollTop = 0;
    sfx("tap");
    backSync();
  }
  function closeHelp() { helpOpen = false; $("help").classList.remove("open"); sfx("tap"); backSync(); }
  $("phelp").addEventListener("click", openHelp);
  /* the runtime's ⋯ menu offers 说明 / Help while an app listens (runtime 1.8.0, SPEC.md 6.9); the picker's 说明 stays
     the way in on older runtimes. #help is the last screen, so it opens over whichever one is showing. */
  if (PAD.on) PAD.on("help", function () { if (!helpOpen) openHelp(); });
  $("hback").addEventListener("click", closeHelp);
  function paint() {
    var cur = current(), c = chord();
    if (!cur.v) return;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var b = set.view === "scale" ? Draw.scale(modes().sc.list[md.i].notes, set.capo) : set.view === "map" ? Draw.map(cur.v, c) :
      set.view === "neck" ? Draw.neck(cur.v, Chords.tones(c), c.root) : Draw.box(cur.v, c.root);
    Draw.paint(cv, b, Math.max(1, w), Math.max(1, h));
    prevBuf = lastBuf; lastBuf = b;
  }
  /* the swipe's animation (1.4.0): the picture that was there slides out the way the finger went and the new one slides
     in behind it, in whole css pixels so every pixel stays one of the four tones. The new picture is already painted, so
     the words and a tap see the new voicing at once. A ghost canvas carries the old picture (put with putImageData,
     never drawImage, sdk/UI.md). No animation when the system asks for reduced motion. */
  var lastBuf = null, prevBuf = null, ghost = null, anim = 0;
  function slide(d) {
    cancelAnimationFrame(anim);
    if (ghost) { ghost.remove(); ghost = null; }
    cv.style.transform = "";
    var W = wrap.clientWidth;
    if (!prevBuf || !W || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    ghost = el("canvas", "ghost");
    Draw.paint(ghost, prevBuf, Math.max(1, wrap.clientWidth), Math.max(1, wrap.clientHeight));
    ghost.style.left = cv.offsetLeft + "px"; ghost.style.top = cv.offsetTop + "px";
    ghost.style.imageRendering = "pixelated";
    wrap.appendChild(ghost);
    var t0 = 0, dir = d > 0 ? -1 : 1, dur = 180;
    function frame(now) {
      if (!t0) t0 = now;
      var p = Math.min(1, (now - t0) / dur), e = 1 - (1 - p) * (1 - p);
      ghost.style.transform = "translateX(" + Math.round(dir * e * W) + "px)";
      cv.style.transform = "translateX(" + Math.round(-dir * (1 - e) * W) + "px)";
      if (p < 1) anim = requestAnimationFrame(frame);
      else { ghost.remove(); ghost = null; cv.style.transform = ""; }
    }
    cv.style.transform = "translateX(" + Math.round(-dir * W) + "px)";
    anim = requestAnimationFrame(frame);
  }
  /* left and right: the next voicing, or in the improv view the next scale; the picture slides the way the finger went */
  function step(d) {
    if (set.view === "scale") { if (stepMode(d)) slide(d); return; }
    var n = list().length;
    if (!n) return;
    set.cur.i = (set.cur.i + d + n) % n;
    sfx("move"); store(); show(); slide(d);
  }
  function stepQual(d) {
    var qi = Chords.QUALS.indexOf(Chords.qual(set.cur.q)), n = Chords.QUALS.length;
    /* a quality stepped into may have no voicing with this root and bass: stay on the chord you had (1.4.4) */
    if (go({ root: set.cur.root, q: Chords.QUALS[(qi + d + n) % n].id, bass: set.cur.bass }, 0)) sfx("tick");
  }
  function notesOf(v) { return Chords.midiOf(v.frets, set.capo); }
  /* one string on its own, at the pitch it sounds in this voicing; strings tapped one after another ring together (at
     most 8), so the intervals between them can be heard as melody and as harmony */
  function playString(x) {
    if (!Guitar.play([x.midi], 0, true) && Guitar.level()) sfx("tap");
  }
  function strum(arp) {
    var v = current().v;
    if (!v) return;
    if (!Guitar.play(notesOf(v), arp ? 0.18 : 0.012) && Guitar.level()) sfx("tap");
  }

  /* the diagram: in every view a tap plays the one note under the finger (string and fret, played or not), ringing with
     what was strummed, so a note can be found and heard against the chord; a swipe changes the voicing. Strumming is the
     扫弦 button's job, and the view is the header button's (owner, 1.3.0). */
  function tapPicture(e) {
    var v = current().v, r = cv.getBoundingClientRect();
    if (!v || !r.width) return;
    var bx = (e.clientX - r.left) * cv.width / r.width, by = (e.clientY - r.top) * cv.height / r.height;
    var hit = set.view === "neck" || set.view === "scale" ? Draw.neckAt(bx, by) : Draw.boxAt(v, bx, by);
    if (hit && !Guitar.play([Chords.OPEN[hit.s] + hit.f + set.capo], 0, true) && Guitar.level()) sfx("tap");
  }
  (function () {
    var x0 = null, y0 = 0;
    wrap.addEventListener("pointerdown", function (e) { x0 = e.clientX; y0 = e.clientY; });
    wrap.addEventListener("pointercancel", function () { x0 = null; });
    wrap.addEventListener("pointerup", function (e) {
      if (x0 === null) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) tapPicture(e);
    });
  })();
  /* the string row (1.7.0): a finger sliding across it plays each sounding string as it enters the cell, so left to right
     is a down strum and right to left an up strum, and one pass over a cell plays it once. A tap plays the one cell it
     lands on. The cell is found from clientX alone, so a finger that drifts up or down still counts. A swipe never plays
     the tap sound: a pass over six strings would spend the app's 20 sounds a second. */
  (function () {
    var row = $("tones"), down = false, id = null, from = -1, at = -1, fromFired = false;
    function cellAt(x) {
      var list = row.children, i, r;
      for (i = 0; i < list.length; i++) {
        r = list[i].getBoundingClientRect();
        if (x >= r.left && x < r.right) return i;
      }
      return -1;
    }
    /* one string, no tap sound: Guitar.play is all a swipe asks for */
    function strike(i) {
      var x = i >= 0 ? row.children[i].snd : null;
      if (x) Guitar.play([x.midi], 0, true);
    }
    function reset() { down = false; id = null; from = -1; at = -1; fromFired = false; }
    row.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      reset();
      down = true; id = e.pointerId; from = at = cellAt(e.clientX);
      /* the capture keeps the moves coming after the finger leaves the row, so the strum still ends on its own pointerup */
      if (row.setPointerCapture) { try { row.setPointerCapture(id); } catch (err) {} }
    });
    row.addEventListener("pointermove", function (e) {
      if (!down || e.pointerId !== id) return;
      var i = cellAt(e.clientX);
      if (i < 0 || i === at) return;
      /* the first move into another cell plays the string the finger started on, then the one it is on */
      if (!fromFired) { fromFired = true; if (i !== from) strike(from); }
      at = i;
      strike(i);
    });
    function end(e, cancelled) {
      if (!down || e.pointerId !== id) return;
      var i = from, tap = !fromFired, x;
      reset();
      if (row.releasePointerCapture) { try { row.releasePointerCapture(e.pointerId); } catch (err) {} }
      /* a tap that never crossed into another cell plays that one cell, as its click always did: ring true, and a tap
         sound when the guitar cannot sound at all */
      x = tap && !cancelled && i >= 0 ? row.children[i].snd : null;
      if (x) playString(x);
    }
    row.addEventListener("pointerup", function (e) { end(e, false); });
    row.addEventListener("pointercancel", function (e) { end(e, true); });
  })();
  /* the footer's two plays: Strum at once, Arpeggio one string after another. A click starts the sound on a real tap
     (iPhone only lets audio start in a gesture that ends), and the keyboard's own click works the same. */
  $("arp").addEventListener("click", function () { strum(true); });
  $("strum").addEventListener("click", function () { strum(false); });
  $("prev").addEventListener("click", function () { step(-1); });
  $("next").addEventListener("click", function () { step(1); });
  function setSort(to) {
    var v = current().v;
    set.sort = to;
    /* stay on the same voicing in the new order */
    var l = list(), id = v ? v.frets.join(",") : "";
    set.cur.i = Math.max(0, l.map(function (x) { return x.frets.join(","); }).indexOf(id));
    sfx("tick"); store(); show();
  }
  /* 全部 / 爵士 takes effect at once, like the order and the sound: keep the same frets when the new list has them,
     else the first shape; the saved filter is not undone by Back (1.5.0). */
  function setFilter(to) {
    progBack = null;
    var v = current().v;
    set.filter = to;
    var l = list(), id = v ? v.frets.join(",") : "";
    set.cur.i = Math.max(0, l.map(function (x) { return x.frets.join(","); }).indexOf(id));
    sfx("tick"); store(); show();
  }
  /* the header's view button cycles the four pictures: box, neck, degree map, improv */
  function nextView() { set.view = VIEWS[(VIEWS.indexOf(set.view) + 1) % VIEWS.length]; sfx("tick"); store(); show(); }
  $("view").addEventListener("click", nextView);
  $("cname").parentNode.addEventListener("click", function () { openPicker(); });

  /* ---------------- the picker (section 3.3) ---------------- */
  var pick = null;   /* {root, q, bass} while the picker is open */
  var pickFocus = 0; /* 0 root, 1 bass: which row SELECT's arrows change (1.6.4) */
  var picker = $("picker");
  function openPicker() {
    pick = chord();
    pickFocus = 0;
    picker.classList.add("open");
    $("q").value = "";
    $("msg").textContent = "";
    buildPicker();
    $("pmain").scrollTop = 0;
    sfx("tap");
    backSync();
  }
  function closePicker() { picker.classList.remove("open"); pick = null; show(); }
  /* the bass row's keys (1.6.4): 无 then every pitch class but the root, in the row's own order; the root can never
     become the bass, and a root change that would do so clears it, as a tap does */
  function pickBassStep(d) {
    var opts = [null];
    Chords.PICK_NAMES.forEach(function (n, pc) { if (pc !== pick.root) opts.push(pc); });
    var at = Math.max(0, opts.indexOf(pick.bass));
    pick.bass = opts[(at + d + opts.length) % opts.length];
  }
  function pickScroll() {
    var g = $(pickFocus ? "basses" : "roots");
    if (g.scrollIntoView) g.scrollIntoView({ block: "nearest" });
  }
  function choice(label, on, fn, cls) {
    var b = el("button", (cls || "") + (on ? " sel" : ""), label);
    b.addEventListener("click", fn);
    return b;
  }
  function buildPicker() {
    $("ptitle").textContent = Chords.name(pick);
    $("roots").classList.toggle("pickfocus", pickFocus === 0);
    $("basses").classList.toggle("pickfocus", pickFocus === 1);
    var roots = $("roots"); roots.innerHTML = "";
    Chords.PICK_NAMES.forEach(function (n, pc) {
      roots.appendChild(choice(n, pick.root === pc, function () { pick.root = pc; if (pick.bass === pc) pick.bass = null; $("msg").textContent = ""; sfx("tick"); buildPicker(); }));
    });
    var quals = $("quals"); quals.innerHTML = "";
    Chords.GROUPS.forEach(function (g, gi) {
      quals.appendChild(el("h3", "", EN ? g.en : g.zh));
      var grid = el("div", "grid3");
      Chords.QUALS.forEach(function (Q) {
        if (Q.group !== gi) return;
        var b = choice("", pick.q === Q.id, function () { pick.q = Q.id; $("msg").textContent = ""; sfx("tick"); buildPicker(); }, "qual");
        b.appendChild(el("b", "", Q.show || Q.id || "maj"));
        b.appendChild(el("span", "", EN ? Q.en : Q.zh));
        grid.appendChild(b);
      });
      quals.appendChild(grid);
    });
    var bass = $("basses"); bass.innerHTML = "";
    bass.appendChild(choice(t("none"), pick.bass === null, function () { pick.bass = null; $("msg").textContent = ""; sfx("tick"); buildPicker(); }));
    Chords.PICK_NAMES.forEach(function (n, pc) {
      if (pc === pick.root) return;
      bass.appendChild(choice(n, pick.bass === pc, function () { pick.bass = pc; $("msg").textContent = ""; sfx("tick"); buildPicker(); }));
    });
    var rec = $("recent"); rec.innerHTML = "";
    set.recent.forEach(function (n) {
      rec.appendChild(choice(n, false, function () {
        var c = Chords.parse(n); if (!c) return;
        if (!go(c, 0)) { $("msg").textContent = t("noVoicing"); return; }
        sfx("ok"); closePicker();
      }));
    });
    $("recentH").style.display = set.recent.length ? "" : "none";
    /* 指型 / Shapes: only a chord with jazz shapes gets the row; the saved choice stays underneath when it hides */
    var hasJazz = Chords.canJazz(pick);
    $("jbar").style.display = hasJazz ? "" : "none";
    $("jbarH").textContent = t("shapes");
    var jb = $("jbarCells"); jb.innerHTML = "";
    if (hasJazz) {
      jb.appendChild(choice(t("allCards"), set.filter === "all", function () {
        if (set.filter === "all") { sfx("tick"); return; }
        setFilter("all"); buildPicker();
      }));
      jb.appendChild(choice(t("jazz"), set.filter === "jazz", function () {
        if (set.filter === "jazz") { sfx("tick"); return; }
        setFilter("jazz"); buildPicker();
      }));
    }
    var ord = $("sorts"); ord.innerHTML = "";
    ["common", "pos"].forEach(function (id, i) {
      ord.appendChild(choice(T.orders[i], set.sort === id, function () { if (set.sort !== id) setSort(id); else sfx("tick"); buildPicker(); }));
    });
    var vol = $("vol"); vol.innerHTML = "";
    T.vol.forEach(function (label, i) {
      vol.appendChild(choice(label, set.vol === i, function () {
        set.vol = i; if (i) { lastVol = i; set.lastVol = i; }
        Guitar.setLevel(i); store(); buildPicker();
        if (i) Guitar.play([52, 59, 64], 0.012); else sfx("tick");
      }));
    });
    /* the voice (1.6.1): like the sound and the capo, it is immediate; a whole E major is the preview, and at level 0
       just a tick, because a silent guitar has nothing to hear */
    var tn = $("tone"); tn.innerHTML = "";
    T.tones.forEach(function (label, i) {
      tn.appendChild(choice(label, set.tone === i, function () {
        set.tone = i; Guitar.setTone(i); store(); buildPicker();
        if (Guitar.level()) Guitar.play([40, 47, 52, 56, 59, 64], 0.012); else sfx("tick");
      }));
    });
    /* the capo takes effect at once, like the order and the sound: the pictures and the voicing stay, the pitch and
       everything worked out by key move. A new capo is a new real chord and a new real scale, so the key's spelling and
       the chosen scale go too, as they do on a new chord (15.1). */
    var cp = $("capo"); cp.innerHTML = "";
    for (var n = 0; n <= 12; n++) (function (n) {
      cp.appendChild(choice(String(n), set.capo === n, function () {
        if (set.capo === n) { sfx("tick"); return; }
        set.capo = n;
        progBack = null;
        md = { name: "", i: 0, ctx: null, sc: null };
        spelledName = null;
        sfx("ok"); store(); buildPicker(); show();
      }));
    })(n);
  }
  function applyPick() {
    if (!go(pick, 0)) { $("msg").textContent = t("noVoicing"); return; }
    sfx("ok"); closePicker();
  }
  function search() {
    var q = $("q").value.trim(), c = Chords.parse(q);
    if (!c) { $("msg").textContent = q ? t("unknown", { q: q, n: Chords.QUALS.length }) : t("unknownEmpty"); sfx("err"); return; }
    $("q").blur();
    pick = c; applyPick();
    /* still open: the combination has no voicing, and the picker shows what it refused (1.4.4) */
    if (pick) buildPicker();
  }
  $("pback").addEventListener("click", function () { sfx("tap"); closePicker(); });
  $("pok").addEventListener("click", applyPick);
  $("qgo").addEventListener("click", search);
  $("q").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); search(); } });
  /* the pending pick is applied first, so the finder starts from that chord's first voicing (1.4.3); a chord with
     no voicing keeps the picker open and says so (1.4.4) */
  $("tofind").addEventListener("click", function () {
    var c = pick;
    if (!go(c, 0)) { $("msg").textContent = t("noVoicing"); return; }
    picker.classList.remove("open"); pick = null;
    openFinder(true);
  });

  /* ---------------- the progressions (和弦连接, version 1.2) ---------------- */
  var progs = $("progs"), gl = null, gfocus = 0, gkeyed = false, gtonic = false, gshown = [];
  var seq = { timer: 0, card: -1, i: -1 };
  /* one level of "back to the list I came from": a chip opens its chord's main screen, and 返回 / B goes back to the
     same cards, filter and scroll instead of looking the old chord up again (1.5.2). It is cleared by a real chord,
     capo or 指型 change, so it never points at a different board. */
  var progBack = null;
  /* a card where the chord is the tonic of its key: the filter keeps only these (1.4.5) */
  function isTonic(r) { return r.p.ch[r.at][0] === 0; }
  function tonicCount() { return gl ? gl.filter(isTonic).length : 0; }
  /* the cards on screen, in their order; a display index is what the sequence and the focus use */
  function shownProgs() { return gtonic ? gl.filter(isTonic) : gl; }
  function openProgs() {
    progBack = null;
    $("back").style.display = "none";
    var c = sounding(chord());
    gl = Progs.forChord(c);
    gtonic = false;   /* every visit starts with all of them: the filter is not a remembered setting */
    gfocus = 0; gkeyed = false;
    /* the real key and chord: a shape C under capo 2 shows D's progressions, and says why (15.1) */
    $("gtitle").textContent = t("progTitle", { c: Chords.name(c) });
    if (set.capo) {
      $("gtitle").appendChild(document.createTextNode(" · "));
      $("gtitle").appendChild(el("span", "nowrap", capoText()));
    }
    buildProgs();
    progs.classList.add("open");
    $("glist").scrollTop = 0;
    sfx("tap");
    backSync();
  }
  function closeProgs() { stopSeq(); progs.classList.remove("open"); gl = null; gshown = []; show(); }
  /* back to the exact list a jumped chord came from: the original shape and voicing, its tonic filter and scroll */
  function backToProgs() {
    var b = progBack;
    if (!b) return;
    set.cur = b.cur; spelledName = b.spelled; temp = b.temp;
    var l = list(), at = l.map(function (v) { return v.frets.join(","); }).indexOf(b.fret);
    if (at >= 0) set.cur.i = at;
    openProgs();
    gtonic = b.tonic;
    buildProgs();
    $("glist").scrollTop = b.scroll;
    remember(); store(); show();
  }
  /* the voicing each chord of a progression is played with: the shapes are chosen for the whole card at once
     (Progs.pickVoicings: familiar shapes, close together, easy to change between), with the chord you came from kept on
     the shape in view so the hand starts there. A card's chords are the real ones, so each is taken back below the capo
     to find the shape the hand holds (15.4). Worked out once per card, capo and shape in view. */
  var cardShapes = { id: "", list: null };
  function voicingFor(r, i) {
    var v = current().v, mine = r.exact && v ? v : null;
    var id = r.p.id + ":" + r.key + ":" + r.at + ":" + set.capo + ":" + (mine ? mine.frets.join(",") : "");
    if (cardShapes.id !== id) {
      var cs = r.chords.map(shapeOf);
      cardShapes = { id: id, list: Progs.pickVoicings(cs, cs.map(function (x) { return Chords.voicings(x); }), mine ? r.at : -1, mine) };
    }
    return cardShapes.list[i];
  }
  /* a card's chord that has no shape once the capo is taken off would blank the main screen: it is drawn disabled, and
     Play skips it (15.5). The table has none today; the guard costs nothing. */
  function shapeOf(x) { return Chords.transpose(x, -set.capo); }
  function buildProgs() {
    var box = $("glist"); box.innerHTML = "";
    gshown = gl ? shownProgs() : [];
    gshown.forEach(function (r, n) {
      var p = r.p, card = el("div", "card" + (gkeyed && n === gfocus ? " focus" : ""));
      var head = el("div", "ghead");
      head.appendChild(el("b", "", EN ? p.en : p.zh));
      head.appendChild(el("span", "", t(p.key === "min" ? "keyMin" : "keyMaj", { k: r.keyName })));
      card.appendChild(head);
      card.appendChild(el("div", "grn", p.rn.join(" - ")));
      if (p.legend) card.appendChild(el("div", "grn", EN ? p.legend.en : p.legend.zh));
      if (p.bars) card.appendChild(el("div", "grn", (EN ? "bars: " : "小节：") + p.bars.join(" ")));
      var chips = el("div", "chips grid4");
      r.chords.forEach(function (x, i) {
        var b = choice(r.names[i], seq.card === n && seq.i === i, function () { jumpTo(r, i); });
        if (!Chords.voicings(shapeOf(x)).length) b.disabled = true;
        if (i === r.at) b.className += " me";
        chips.appendChild(b);
      });
      card.appendChild(chips);
      var row = el("div", "grow"), sc = sounding(chord()), here = Chords.name(sc), rn = p.rn[r.at];
      row.appendChild(el("div", "grole", !r.exact ? t("loose", { c: Chords.name({ root: sc.root, q: sc.q, bass: null }), rn: rn }) :
        r.names[r.at] !== here ? t("spelled", { c: here, s: r.names[r.at], rn: rn }) : t("role", { c: here, rn: rn })));
      row.appendChild(choice(seq.card === n ? t("stopIt") : t("play"), false, function () { playProg(n); }, "gplay"));
      row.appendChild(choice(t("fingerings"), false, function () { openShapes(n); }, "gshapes"));
      card.appendChild(row);
      card.appendChild(el("p", "why", EN ? p.why.en : p.why.zh));
      card.appendChild(choice(t("useTitle"), false, function () { openInUse(n); }, "guse"));
      box.appendChild(card);
    });
    showFilter();
  }
  /* the header's filter button is the action (show only where the chord is the tonic, or show all of them), and it is
     in the on style while the list is filtered. It appears only when there is a mix to choose between: a chord with no
     tonic card (Bdim's only progression has it on vii°) would filter to nothing, and one whose cards are all tonic
     (Cmaj7's two) would filter to the same list, so both hide the button (1.4.5, moved to the header in 1.6.3). */
  function canFilter() { return !!gl && tonicCount() > 0 && tonicCount() < gl.length; }
  function showFilter() {
    var ok = canFilter();
    $("gfilter").style.display = ok ? "" : "none";
    $("gfilter").disabled = !ok;
    $("gfilter").textContent = t(gtonic ? "allCards" : "tonicShort");
    $("gfilter").classList.toggle("on", gtonic);
  }
  function toggleTonic() {
    if (!canFilter()) return;
    gtonic = !gtonic;
    stopSeq(); Guitar.stop();
    gfocus = 0; gkeyed = false;
    sfx("tick");
    buildProgs();
    $("glist").scrollTop = 0;
  }
  function stopSeq() { clearTimeout(seq.timer); seq = { timer: 0, card: -1, i: -1 }; }
  /* a hidden page cuts the sound (owner, 2026-11-29); the card must not keep saying 停 or a chip stay filled */
  function stopSeqUI() {
    var was = seq.card >= 0;
    stopSeq(); Guitar.stop();
    if (was && gl) buildProgs();
  }
  /* one strum a bar, a second a bar; a chord holds for its p.bars[i] bars (the twelve-bar blues has four bars of I7),
     the chord sounding is filled. A second tap on Play stops it. */
  function playProg(n) {
    var again = seq.card === n;
    stopSeq(); Guitar.stop();
    if (again) { buildProgs(); return; }
    var r = gshown[n];
    /* the switch at Off means silence, not an error (1.4.1) */
    if (!Guitar.level()) return;
    function at(i, bar) {
      if (!gl || document.hidden) { stopSeqUI(); return; }
      if (i >= r.chords.length) { stopSeq(); buildProgs(); return; }
      seq.card = n; seq.i = i;
      var v = voicingFor(r, i);
      if (v) Guitar.play(Chords.midiOf(v.frets, set.capo), 0.012);
      buildProgs();
      var bars = (r.p.bars && r.p.bars[i]) || 1;
      seq.timer = setTimeout(function () { if (bar + 1 < bars) at(i, bar + 1); else at(i + 1, 0); }, 1000);
    }
    at(0, 0);
  }
  /* a chord in a progression opens it on the main screen, on the voicing it was played with, as the shape the hand holds
     below the capo; its real name is written the key's way and goes in the info line (1.4.4, 15.4) */
  function jumpTo(r, i) {
    var v = voicingFor(r, i), actual = r.chords[i], spelled = r.names[i], c = shapeOf(actual);
    var cur = current();
    var back = { cur: { root: set.cur.root, q: set.cur.q, bass: set.cur.bass, i: set.cur.i },
      fret: cur.v ? cur.v.frets.join(",") : "", spelled: spelledName, temp: temp, tonic: gtonic, scroll: $("glist").scrollTop };
    stopSeq();
    progs.classList.remove("open"); gl = null; gshown = []; gtonic = false;
    if (!go(c, 0)) { show(); return; }   /* unreachable: every progression chord has a shape */
    progBack = back;
    spelledName = spelled && spelled !== Chords.name(actual) ? spelled : null;
    md = { name: Chords.name(c), i: -1, ctx: { key: r.key, minor: r.p.key === "min", label: t(r.p.key === "min" ? "keyMin" : "keyMaj", { k: r.keyName }) }, sc: null };
    /* under the jazz filter the card played a shape that may not be in the jazz list: start clean, then add that
       shape first as a temporary one (no family name). Under All, keep 1.4.10's behavior: a finder temp on the same
       chord stays and list() still puts it first. */
    var jazz = set.filter === "jazz" && Chords.canJazz(c);
    if (jazz) temp = null;
    var l = jazz ? pool(c) : list(), id = v ? v.frets.join(",") : "";
    var at = l.map(function (x) { return x.frets.join(","); }).indexOf(id);
    if (at < 0 && v) {
      temp = { name: Chords.name(c), v: { frets: v.frets.slice(), fingers: v.fingers || Chords.assignFingers(v.frets), tier: v.tier || 0,
        rank: v.rank || 0, pos: v.pos === undefined ? Chords.position(v.frets) : v.pos,
        barre: v.barre === undefined ? Chords.fingerCount(v.frets).barre : v.barre } };
      at = 0;
    }
    set.cur.i = Math.max(0, at);
    sfx("ok"); store(); show();
  }
  /* the shapes overview (1.6.0): a card's 指法 opens every chord in that card, each on the exact voicing the card's Play
     uses (voicingFor), so the box and the sound are one hand. A cell opens that chord; the main screen's 返回 then comes
     back to this list, filter and scroll, because the overview is closed first and only 1.5.2's progBack is used. */
  var shapesOpen = false, shapeCard = -1;
  function openShapes(n) {
    if (!gl || !gshown[n]) return;
    stopSeq(); Guitar.stop();
    buildProgs();              /* a stopped sequence's card must say 听 again */
    shapeCard = n;
    shapesOpen = true;
    buildShapes();
    metroUI();
    $("progshapes").classList.add("open");
    $("sbody").scrollTop = 0;
    sfx("tap");
    backSync();
  }
  function closeShapes(quiet) {
    stopMetro();
    shapesOpen = false; shapeCard = -1;
    $("progshapes").classList.remove("open");
    $("sbody").innerHTML = "";
    if (quiet !== true) sfx("tap");
    backSync();
  }
  function buildShapes() {
    var r = gshown[shapeCard], body = $("sbody");
    if (!r) return;
    body.innerHTML = "";
    var sub = el("div", "ssub slap");
    sub.appendChild(el("span", "", (EN ? r.p.en : r.p.zh) + " · " +
      t(r.p.key === "min" ? "keyMin" : "keyMaj", { k: r.keyName }) + (set.capo ? " · " + capoText() : "")));
    var lap = el("span");
    lap.id = "mlap";
    sub.appendChild(lap);
    body.appendChild(sub);
    var grid = el("div", "sgrid");
    r.chords.forEach(function (x, i) {
      var v = voicingFor(r, i);
      var cell = el("button", "scell" + (i === r.at ? " me" : ""));
      var head = el("div", "shead");
      head.appendChild(el("b", "sname", r.names[i]));
      head.appendChild(el("span", "srn", r.p.rn[i]));
      cell.appendChild(head);
      if (v) {
        /* the hand the card plays: the shape's root below the capo, as Draw.box takes it (15.2) */
        var canvas = el("canvas");
        canvas.width = 104; canvas.height = 104;
        Draw.paint(canvas, Draw.box(v, shapeOf(x).root), 128, 128);
        cell.appendChild(canvas);
        cell.appendChild(el("span", "sfret", Chords.fretText(v.frets)));
        /* while the metronome runs the page is for playing: a tap strums the chord with the clicks; stopped, it opens
           the chord as before (1.9.0) */
        cell.addEventListener("click", function () {
          if (metro.running()) { if (Guitar.level()) Guitar.play(Chords.midiOf(v.frets, set.capo), 0.012); return; }
          closeShapes(true); jumpTo(r, i);
        });
      } else {
        cell.appendChild(el("span", "sfret", t("noVoicing")));
        cell.disabled = true;
      }
      grid.appendChild(cell);
    });
    body.appendChild(grid);
  }
  $("sback").addEventListener("click", function () { closeShapes(); });
  /* ---------------- the practice page's metronome (1.9.0, docs/design/chord-book.md 22) ----------------
     Start counts one bar in, then the card's chords light bar by bar, looping, until Stop, Back or a hidden page. The
     clicks are on the audio clock (Metro.Runner); the screen follows each beat as its time comes. With the sound off
     or no audio to be had it runs on the page's clock, silent, and the squares still keep the beat. */
  var audioCtx = null, mbeat = -1, starting = false;
  var metro = Metro.Runner({
    now: function () { return audioCtx ? audioCtx.currentTime : performance.now() / 1000; },
    click: function (t, accent) { if (audioCtx) Guitar.click(t, accent); },
    bpm: function () { return set.bpm; },
    onBeat: function (n) { mbeat = n; metroUI(); }
  });
  function cardBars() {
    var r = gshown[shapeCard];
    return r ? r.chords.map(function (x, i) { return (r.p.bars && r.p.bars[i]) || 1; }) : [1];
  }
  function startMetro() {
    if (metro.running() || starting || shapeCard < 0) return;
    stopSeq(); Guitar.stop();
    starting = true;
    Guitar.clock(function (c) {
      starting = false;
      if (!shapesOpen || document.hidden) return;
      audioCtx = c; mbeat = -1;
      metro.start();
      metroUI();
    });
  }
  function stopMetro() {
    starting = false;
    if (!metro.running()) return;
    metro.stop(); Guitar.stopClicks();
    mbeat = -1;
    if (shapesOpen) metroUI();
  }
  function toggleMetro() { sfx("tap"); if (metro.running()) stopMetro(); else startMetro(); }
  function tempo(d) {
    var b = Metro.step(set.bpm, d);
    if (b === set.bpm) return false;
    set.bpm = b; store();
    $("mbpm").firstChild.textContent = String(b);
    return true;
  }
  function metroUI() {
    var on = metro.running(), w = on && mbeat >= 0 ? Metro.at(mbeat, cardBars()) : null;
    var sq = $("mbeats").querySelectorAll("i"), k;
    for (k = 0; k < sq.length; k++) sq[k].className = (k === 0 ? "one" : "") + (w && w.beat === k ? " on" : "");
    if ($("mlap")) $("mlap").textContent = !w ? "" : w.count ? t("countIn", { n: Metro.COUNT - w.beat }) : t("lap", { n: w.lap });
    $("mbpm").firstChild.textContent = String(set.bpm);
    $("mgo").textContent = t(on ? "stopIt" : "start");
    $("mgo").classList.toggle("on", on);
    /* the count-in already frames the first chord as the one to hold (owner, 2026-12-03: a dashed "next" with nothing
       sounding read oddly), and the lap line counts down 4 3 2 1; the dashed next frame starts with the first chord */
    var cells = $("sbody").querySelectorAll(".scell"), now = w ? (w.count ? 0 : w.chord) : -1;
    var next = w && !w.count && cells.length > 1 ? w.next : -1;
    for (k = 0; k < cells.length; k++) {
      cells[k].classList.toggle("now", k === now);
      cells[k].classList.toggle("next", k === next && k !== now);
    }
    if (w && w.beat === 0 && cells[now] && cells[now].scrollIntoView) cells[now].scrollIntoView({ block: "nearest" });
  }
  /* - and + step on a press and keep stepping while held, like a real metronome's weight slid along its rod */
  function holdStep(id, d) {
    var b = $(id), wait = 0;
    function end() { clearTimeout(wait); wait = 0; }
    function again() { if (tempo(d)) { sfx("tick"); wait = setTimeout(again, 110); } else end(); }
    b.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      end();
      if (tempo(d)) { sfx("tick"); wait = setTimeout(again, 400); }
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (k) { b.addEventListener(k, end); });
    /* a keyboard's Enter or Space on the focused button is a click with no pointer */
    b.addEventListener("click", function (e) { if (e.detail === 0 && tempo(d)) sfx("tick"); });
  }
  holdStep("mslow", -1);
  holdStep("mfast", 1);
  $("mgo").addEventListener("click", toggleMetro);
  /* the real-world notes (1.6.2, #529): a card's 现实用法 opens where / feel / how on a scrolling page. The card list
     stays open behind it, so 返回 or B comes back to the same cards, filter and scroll; a running sequence is left
     playing and nothing is rebuilt. */
  var inUseOpen = false;
  function openInUse(n) {
    var r = gshown[n];
    if (!r || !r.p.use) return;
    var p = r.p;
    $("ititle").textContent = (EN ? p.en : p.zh) + " · " +
      t(p.key === "min" ? "keyMin" : "keyMaj", { k: r.keyName }) + (set.capo ? " · " + capoText() : "");
    var body = $("ibody");
    body.innerHTML = "";
    ["where", "feel", "how"].forEach(function (f) {
      body.appendChild(el("h3", "", t(f)));
      body.appendChild(el("p", "", EN ? p.use[f].en : p.use[f].zh));
    });
    $("inuse").classList.add("open");
    body.scrollTop = 0;
    inUseOpen = true;
    sfx("tap");
    backSync();
  }
  function closeInUse() {
    inUseOpen = false;
    $("inuse").classList.remove("open");
    $("ibody").innerHTML = "";
    sfx("tap");
    backSync();
  }
  $("iback").addEventListener("click", closeInUse);
  function focusProg(d) {
    if (!gshown.length) return;
    if (gkeyed) gfocus = (gfocus + d + gshown.length) % gshown.length;
    gkeyed = true;
    sfx("tick"); buildProgs();
    var card = $("glist").children[gfocus];
    if (card && card.scrollIntoView) card.scrollIntoView({ block: "nearest" });
  }
  $("back").addEventListener("click", backToProgs);
  $("prog").addEventListener("click", openProgs);
  $("gfilter").addEventListener("click", toggleTonic);
  $("gback").addEventListener("click", function () { sfx("tap"); closeProgs(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) { stopSeqUI(); stopMetro(); } });

  /* ---------------- the finder (section 3.4) ---------------- */
  var fs = null;     /* {frets, base, cur} */
  var finderFromPicker = false;   /* back from a finder opened by the picker returns there (1.4.3) */
  var finderFrom = null;          /* the chord the finder was opened from, for a rootless shape it owns (1.5.0) */
  var finder = $("finder");
  function openFinder(fromPicker) {
    finderFromPicker = fromPicker === true;
    finderFrom = chord();
    var v = current().v, frets = v ? v.frets.slice() : [-1, 3, 2, 0, 1, 0];
    fs = { frets: frets, base: Math.min(12, Draw.baseFret(frets)), cur: null };
    finder.classList.add("open");
    buildFinder();
    sfx("tap");
    backSync();
  }
  function closeFinder() {
    finder.classList.remove("open"); fs = null;
    if (finderFromPicker) { finderFromPicker = false; openPicker(); return; }
    sfx("tap"); show();
  }
  function buildFinder() {
    var cur = fs.cur;
    var xo = $("xo"); xo.innerHTML = "";
    fs.frets.forEach(function (f, s) {
      /* a fretted string has no x or o: the grid below says which fret it holds (1.4.1). Tapping cycles x -> o -> x,
         and a fretted string goes to x (the grid puts a fret back on a string). */
      var b = choice(f < 0 ? "x" : f === 0 ? "o" : "·", f <= 0, function () {
        fs.frets[s] = fs.frets[s] < 0 ? 0 : -1; sfx("tick"); buildFinder();
      }, "xo" + (cur && cur.r === 0 && cur.c === s ? " cursor" : ""));
      xo.appendChild(b);
    });
    $("fpos").textContent = t("posLabel", { n: fs.base }) + (set.capo ? " · " + capoText() : "");
    var grid = $("frets"); grid.innerHTML = "";
    for (var r = 0; r < 5; r++) for (var s = 0; s < 6; s++) (function (s, f, row) {
      var b = choice(String(f), fs.frets[s] === f, function () {
        fs.frets[s] = fs.frets[s] === f ? 0 : f; sfx("tick"); buildFinder();
      }, "cell" + (cur && cur.r === row + 1 && cur.c === s ? " cursor" : ""));
      grid.appendChild(b);
    })(s, fs.base + r, r);
    /* the shape is under the capo: the names are the chords the strings really sound, so x32010 under capo 2 is D (15.3) */
    var ids = Chords.identify(fs.frets, set.capo), out = $("fname"), alt = $("falt");
    if (ids.length) {
      out.textContent = Chords.name(ids[0]);
      alt.textContent = ids.length > 1 ? t("also") + ids.slice(1).map(Chords.name).join(", ") : "";
    } else {
      out.textContent = t("noChord", { n: Chords.QUALS.length });
      var seen = {}, names = [];
      Chords.midiOf(fs.frets, set.capo).forEach(function (m) { var n = Chords.NAMES[m % 12]; if (!seen[n]) { seen[n] = 1; names.push(n); } });
      alt.textContent = names.join(" ");
    }
    $("fsee").disabled = !ids.length;
  }
  /* Moving the position moves the shape (1.4.1): the frets on screen and the shape move together, so no note can hide
     outside the five frets and still sound. Open and muted strings stay as they are. A move that would take a fretted
     note below fret 1 or past MAX_FRET, or the position past 12, is refused. */
  function moveBase(d) {
    var b = fs.base + d, next = fs.frets.slice(), i;
    if (b < 1 || b > 12) { sfx("err"); return; }
    for (i = 0; i < 6; i++) if (fs.frets[i] > 0) {
      next[i] = fs.frets[i] + d;
      if (next[i] < 1 || next[i] > Chords.MAX_FRET) { sfx("err"); return; }
    }
    fs.frets = next;
    fs.base = b;
    sfx("tick"); buildFinder();
  }
  /* the cursor's A (1.6.4): the same change a tap on that control makes, so the x / o row and the five frets agree.
     A fretted string in the x / o row becomes x; a grid cell toggles between that fret and the open string. */
  function toggleCell(c) {
    var f = fs.frets[c.c];
    if (c.r === 0) fs.frets[c.c] = f < 0 ? 0 : -1;
    else {
      var fr = fs.base + c.r - 1;
      fs.frets[c.c] = f === fr ? 0 : fr;
    }
    sfx("tick"); buildFinder();
  }
  function seeFound() {
    var ids = Chords.identify(fs.frets, set.capo);
    if (!ids.length) { sfx("err"); return; }
    /* the finder names the real chord; the main screen holds the shape under the capo, so it comes back down (15.3) */
    var c = Chords.transpose({ root: ids[0].root, q: ids[0].q, bass: ids[0].bass }, -set.capo), frets = fs.frets.slice();
    /* A rootless shape names another chord by its notes (Cmaj9's xx2433 reads as Em7, section 16.4). Under the jazz
       filter, when the shape is one the finder was opened from, that chord is what "看这个和弦" means: the finder's
       name stays the notes' name, but the main screen keeps the intent. */
    if (set.filter === "jazz" && finderFrom && Chords.canJazz(finderFrom) &&
      Chords.jazzVoicings(finderFrom).some(function (v) { return v.frets.join(",") === frets.join(","); }))
      c = finderFrom;
    var l = pool(c);
    var i = l.map(function (v) { return v.frets.join(","); }).indexOf(frets.join(","));
    temp = null;
    spelledName = null;
    if (i < 0) {
      var fingers = Chords.assignFingers(frets);
      /* a guessed shape is fingered by fingerCount, like a generated voicing: assignFingers clamps at finger 4, and
         two strings left on that guess are not a barre (1.4.4) */
      temp = { name: Chords.name(c), v: { frets: frets, fingers: fingers, tier: 0, rank: 0,
        pos: Chords.position(frets), barre: Chords.fingerCount(frets).barre } };
      i = 0;
    }
    sfx("ok");
    finder.classList.remove("open"); fs = null;
    finderFromPicker = false;
    finderFrom = null;
    progBack = null;
    set.cur = { root: c.root, q: c.q, bass: c.bass, i: i };
    remember(); store(); show();
  }
  $("fback").addEventListener("click", function () { closeFinder(); });
  $("wback").addEventListener("click", closeWhy);
  $("fdown").addEventListener("click", function () { moveBase(-1); });
  $("fup").addEventListener("click", function () { moveBase(1); });
  $("fplay").addEventListener("click", function () {
    var n = Chords.midiOf(fs.frets, set.capo);
    if (!n.length) { if (Guitar.level()) sfx("err"); return; }
    if (!Guitar.play(n, 0.012) && Guitar.level()) sfx("err");
  });
  $("fsee").addEventListener("click", seeFound);

  /* ---------------- keys (section 7) ---------------- */
  PAD.on("press", function (k) {
    if (whyOpen) { if (k === "b") closeWhy(); return; }
    if (helpOpen) { if (k === "b") closeHelp(); return; }
    if (inUseOpen) { if (k === "b") closeInUse(); return; }
    if (shapesOpen) {
      if (k === "b") closeShapes();
      else if (k === "a") toggleMetro();
      else if (k === "left" || k === "down") { if (tempo(-1)) sfx("tick"); }
      else if (k === "right" || k === "up") { if (tempo(1)) sfx("tick"); }
      return;
    }
    if (gl) {
      if (k === "b") { sfx("tap"); closeProgs(); }
      else if (k === "up" || k === "left") focusProg(-1);
      else if (k === "down" || k === "right") focusProg(1);
      else if (k === "a") playProg(gfocus);
      return;
    }
    if (fs) {
      var fc = fs.cur;
      if (k === "b") {
        if (fc) { fs.cur = null; sfx("tap"); buildFinder(); }
        else closeFinder();
      } else if (k === "select") {
        if (fc) { fs.cur = null; sfx("tap"); }
        else { fs.cur = { r: 0, c: 0 }; sfx("tick"); }
        buildFinder();
      } else if (!fc) {
        if (k === "a" || k === "start") seeFound();
        else if (k === "left") moveBase(-1);
        else if (k === "right") moveBase(1);
      } else if (k === "start") seeFound();
      else if (k === "a") toggleCell(fc);
      else if (k === "left" || k === "right" || k === "up" || k === "down") {
        if (k === "left") fc.c = (fc.c + 5) % 6;
        else if (k === "right") fc.c = (fc.c + 1) % 6;
        else if (k === "up") fc.r = (fc.r + 5) % 6;
        else fc.r = (fc.r + 1) % 6;
        sfx("tick"); buildFinder();
      }
      return;
    }
    if (pick) {
      if (document.activeElement === $("q")) return;
      if (k === "b") { sfx("tap"); closePicker(); }
      else if (k === "a" || k === "start") applyPick();
      else if (k === "select") { pickFocus = pickFocus ? 0 : 1; sfx("tick"); buildPicker(); pickScroll(); }
      else if (k === "left" || k === "right") {
        var pd = k === "left" ? -1 : 1;
        if (pickFocus === 0) {
          pick.root = (pick.root + pd + 12) % 12;
          if (pick.bass === pick.root) pick.bass = null;
        } else pickBassStep(pd);
        sfx("tick"); buildPicker();
      }
      else if (k === "up" || k === "down") {
        var n = Chords.QUALS.length, qi = Chords.QUALS.indexOf(Chords.qual(pick.q));
        pick.q = Chords.QUALS[(qi + (k === "up" ? n - 1 : 1)) % n].id; sfx("tick"); buildPicker();
      }
      return;
    }
    if (k === "b" && progBack) { backToProgs(); return; }
    if (k === "left") step(-1);
    else if (k === "right") step(1);
    else if (k === "up") stepQual(-1);
    else if (k === "down") stepQual(1);
    else if (k === "a") strum(false);
    else if (k === "start") openPicker();
    else if (k === "select") nextView();
  });

  var resizeTimer = 0;
  window.addEventListener("resize", function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(paint, 60); });

  /* fixed words */
  $("prev").textContent = t("prev"); $("next").textContent = t("next");
  $("arp").textContent = t("arp"); $("strum").textContent = t("strum");
  $("pback").textContent = t("back"); $("pok").textContent = t("ok"); $("qgo").textContent = t("find");
  $("q").placeholder = t("search"); $("rootH").textContent = t("root"); $("bassH").textContent = t("bass");
  $("recentH").textContent = t("recent"); $("tofind").textContent = t("byFrets"); $("volH").textContent = t("sound");
  $("toneH").textContent = t("tone");
  $("sortH").textContent = t("order"); $("capoH").textContent = t("capo");
  $("prog").textContent = t("progs"); $("back").textContent = t("backProgs"); $("gback").textContent = t("back");
  $("gfilter").textContent = t("tonicShort");
  $("fback").textContent = t("back"); $("wback").textContent = t("back");
  $("fplay").textContent = t("listen"); $("fsee").textContent = t("see");
  $("phelp").textContent = t("help"); $("hback").textContent = t("back"); $("htitle").textContent = t("help");
  $("sback").textContent = t("back"); $("stitle").textContent = t("fingerings");
  $("mslow").setAttribute("aria-label", t("slower")); $("mfast").setAttribute("aria-label", t("faster"));
  $("mbpm").lastChild.textContent = t("bpm");
  $("iback").textContent = t("back");
  buildHelp();
  document.documentElement.lang = EN ? "en" : "zh";

  function begin(s) {
    adopt(s);
    lastVol = set.lastVol || set.vol || 2;
    set.lastVol = lastVol;
    Guitar.setTone(set.tone);
    Guitar.setLevel(set.vol);
    show();
    /* the first paint can come before the layout settles */
    requestAnimationFrame(paint);
  }
  PAD.load("set").then(begin, function () { begin(null); });
})();
