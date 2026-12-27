/* Lo-PDA gallery: the data behind gallery/index.html and tools/gallery-shots.mjs.
 *
 * Only the best store apps, chosen by hand (by the owner), in the order the gallery shows them. An app's name, icon, version and
 * category come from registry/index.json; this file adds what the store does not say: a longer note on why it is
 * worth playing, what the platform does for it ("uses"), and the scene the capture tool films.
 *
 * To add an app: add an entry here, run `node tools/gallery-shots.mjs --only=<id>` (both languages), commit the files
 * it writes into gallery/media/<id>/. Nothing else changes, and no promo film needs re-recording.
 *
 * Every text field is {en, zh}. "uses" are keys of LOPDA_GALLERY_USES below.
 * kind (optional): the label on the card when the store's category says too little ("music" for the music tools,
 * which the store files under tools). The first eight or so entries are one of each kind, so the page opens on the
 * whole handheld, not only its games (owner, 2026-11-27 and 2026-12-06).
 *
 * ground (optional): "ink" for an app without the chin pad whose picture is dark at the edges. Its screen is taller than the
 * card, and the strips left at its sides are ink instead of paper.
 *
 * scene: what the capture tool does in the runtime after starting the app (tools/gallery-shots.mjs runs it):
 *   setup  steps before filming (past a title card, into play)
 *   clip   steps while the short loop is filmed (about four seconds; keep it moving)
 *   ai     true: a stand-in AI line is in Settings, so an AI app's menu looks as it does for a player who has one; nothing
 *          is ever sent on it (the films reach no site, and its key is no key)
 *   lead   ms: the film opens on the cover for this long (an app whose play is all words shows its picture first)
 *   after  steps after filming (optional: more stills for the detail page)
 *   steps: ["wait", ms]  ["key", name, holdMs] (x = A, z = B, Enter = START, Shift = SELECT, Arrow*)
 *          ["tap", fx, fy] (a point of the app's screen, 0-1)   ["tapIn", selector, fx, fy] (a point of an element in the app)
 *          ["stroke", selector, [[x, y], ...], size] (a finger drawing through points of a size x size grid over an element)
 *          ["swipe", selector, "word"] (a finger through the elements matching selector that read each letter in turn)
 *          ["eval", code] (run in the app's frame, for an app's own debug hooks)   ["still"] (save a picture for the detail page)
 *          ["hear", hz, ms] (microphone readings of a note at hz, for an app with "mic" whose PAD.mic.start a step stubbed)
 *          ["cover"] (the card's cover, like the picture on a cartridge box: the app's title screen when it is a picture,
 *          otherwise its best moment of play)
 *   Pictures are numbered cover first, then the stills taken during the clip (a clip with no "still" step gives its
 *   last frame), then those from setup and after. With no ["cover"], the first still of the clip is the cover.
 */
window.LOPDA_GALLERY_USES = {
  "lo-game": { en: "lo-game (2D game kit)", zh: "lo-game（2D 游戏框架）" },
  "lo-3d": { en: "lo-3d (3D renderer)", zh: "lo-3d（3D 渲染）" },
  "raycast": { en: "Its own raycaster", zh: "自己写的光线投射" },
  "music": { en: "Chip music", zh: "芯片音乐" },
  "ambience": { en: "Ambience", zh: "环境声" },
  "save": { en: "Saves", zh: "存档" },
  "link": { en: "Sound link between two phones", zh: "两台手机用声音连线" },
  "camera": { en: "Camera", zh: "相机" },
  "wordbook": { en: "Dictionary and word book", zh: "词典和生词本" },
  "files": { en: "Files in and out", zh: "导入导出文件" },
  "notes": { en: "Notes", zh: "记事本" },
  "touch": { en: "Touch", zh: "触摸" },
  "buttons": { en: "The handheld's buttons", zh: "掌机按键" },
  "ai": { en: "AI on your own AI line", zh: "走你自己的 AI 线路" }
};

/* Kana staging (runs in its frame through ["eval"]): a finger on one of the lesson canvas's targets, by the ids its
   debug hook window.__kana lists; KANA_RIGHT answers whatever is asked right (or presses Continue), kanaPair(i, side)
   taps the i-th left kana of a matching board (side 0) or the reading that goes with it (side 1). */
function kanaTap(id) {
  return "(function(){var el=document.querySelector('canvas.learn'),c=el.getBoundingClientRect(),t=window.__kana.targets().filter(function(x){return x.id===" +
    JSON.stringify(id) + "})[0];if(!t)return;var o={clientX:c.left+t.x+t.w/2,clientY:c.top+t.y+t.h/2,bubbles:true,pointerId:1};" +
    "el.dispatchEvent(new PointerEvent('pointerdown',o));el.dispatchEvent(new PointerEvent('pointerup',o))})()";
}
var KANA_RIGHT = "(function(){var L=window.__kana.learn();if(!L||!L.ex)return;var ex=L.ex,tap=function(id){" + kanaTap("@").replace('"@"', "id") + "};" +
  "if(L.phase==='fb'||ex.view==='intro'){tap('next');return}if(ex.view==='pick'){tap('opt'+ex.answer);return}" +
  "if(ex.view==='match'){ex.left.forEach(function(l,i){tap('L'+i);tap('R'+ex.right.map(function(r){return r.key}).indexOf(l.key))});return}" +
  "var used=[];ex.chars.forEach(function(ch){for(var k=0;k<ex.tiles.length;k++)if(ex.tiles[k]===ch&&used.indexOf(k)<0){used.push(k);tap('tile'+k);return}});tap('check')})()";
function kanaPair(i, side) {
  var tap = kanaTap("@").replace('"@"', "id");
  return "(function(){var ex=window.__kana.learn().ex,tap=function(id){" + tap + "};" + (side ? "var k=ex.left[" + i + "].key;tap('R'+ex.right.map(function(r){return r.key}).indexOf(k))" : "tap('L" + i + "')") + "})()";
}

/* Lost Deck staging (runs in its frame through ["eval"]): stand d cells from the nearest foe of a kind, with a clear
   line between, and look at it. Uses the game's own test hook LD.dbg() (the world). */
var LD_FACE = function (type, d) {
  var w = LD.dbg(), P = w.P, e = null;
  w.things.forEach(function (t) { if (t.kind === "foe" && t.type === type && !t.dead && (!e || Math.hypot(t.x - P.x, t.y - P.y) < Math.hypot(e.x - P.x, e.y - P.y))) e = t; });
  if (!e) return;
  for (var k = 0; k < 32; k++) {
    var a = k * Math.PI / 16, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d, ok = true;
    for (var s = 0; s <= 1; s += 0.05) { var px = e.x + (x - e.x) * s, py = e.y + (y - e.y) * s;
      if (w.wallAt(Math.floor(px), Math.floor(py)) || w.wallAt(Math.floor(px + 0.3), Math.floor(py)) || w.wallAt(Math.floor(px - 0.3), Math.floor(py)) ||
          w.wallAt(Math.floor(px), Math.floor(py + 0.3)) || w.wallAt(Math.floor(px), Math.floor(py - 0.3))) { ok = false; break; } }
    if (ok) { P.x = x; P.y = y; P.a = Math.atan2(e.y - y, e.x - x); return; }
  }
};
var ldFace = function (type, d) { return "(" + LD_FACE + ")(" + JSON.stringify(type) + "," + d + ")"; };
/* every hint already seen, every deck open: the films show play, not first-time tips */
var LD_KV = { save: { v: 1, unlocked: 1, best: {}, tips: { move: 1, dark: 1, low: 1, shield: 1, use: 1,
  "foe-crawler": 1, "foe-spore": 1, "foe-sentry": 1, "foe-guard": 1, "foe-node": 1 } } };

/* 矿工老张 staging: keep the run's state where a scene can reach it (GM.startRun is its own public rule function),
   then a steady hand that drops the hook when it points at gold or a gem. GM.fire is the same call the A key makes. */
var LZ_CATCH = "(function(){var o=GM.startRun;GM.startRun=function(s){window.__lz=s;return o.call(this,s,20261126)};})()";
var LZ_AIM = "(function(){clearInterval(window.__lzAim);window.__lzAim=setInterval(function(){var s=window.__lz;" +
  "if(!s||s.screen!=='play'||s.hook.state!=='swing')return;var A=GM.ANCHOR,a=s.hook.angle,ux=Math.sin(a),uy=Math.cos(a);" +
  /* the first thing on the hook's line is what it catches: drop only when that is gold, a gem or a bag */
  "var best=null,bd=1e9;for(var i=0;i<s.items.length;i++){var it=s.items[i],dx=it.x-A.x,dy=it.y-A.y,t=dx*ux+dy*uy,off=Math.abs(dx*uy-dy*ux);" +
  "if(t>0&&off<it.r+7&&t<bd){bd=t;best=it;}}" +
  "if(best&&(best.kind==='gold'||best.kind==='gem')&&best.value>=300)GM.fire(s);},16);})()";

function courseTap(hook, id) {
  return "(function(){var h=window[" + JSON.stringify(hook) + "],t;if(!h||!h.targets)return;" +
    "t=h.targets().filter(function(x){return x.id===" + JSON.stringify(id) + "})[0];if(!t)return;" +
    "var x=t.r.x+t.r.w/2,y=t.r.y+t.r.h/2,el=document.elementFromPoint(x,y);if(!el)return;" +
    "var o={clientX:x,clientY:y,bubbles:true,pointerId:1};el.dispatchEvent(new PointerEvent('pointerdown',o));" +
    "el.dispatchEvent(new PointerEvent('pointerup',o))})()";
}

/* 地板夜市 staging (runs in its frame through ["eval"]): the app's own NM object, as tests/night-market.test.mjs drives it.
   A 除夕 night (fireworks and the lion dance), then one moment of each: the yard, a board into the yo-yo kid, the
   goose at the ring toss, a claw go that holds, the coin pusher, the sugar painter's wheel. No cheat is typed. */
var NM_NIGHT = "NM.today=function(){return new Date(2027,1,5,20)};NM.startNight();NM.S.coins=20;" +
  "var p=NM.streetState().p;p.x=520;p.y=NM.WALK[1].y+14";
var NM_YARD = "(function(){var p=NM.streetState().p;p.x=676;p.y=16})()";
var NM_BUMP = "(function(){var st=NM.streetState(),p=st.p,k=st.yard.filter(function(w){return w.kid&&w.kid.does==='grab'})[0];" +
  "NM.S.wheels='board';NM.S.wheelsOn=true;p.x=(k?k.x:300)-60;p.y=k?k.y:-24;p.fall=0;p.safe=0;p.v={x:110,y:0}})()";
var NM_GO = function (scene) { return "(function(){NM.S.coins=20;game.go('" + scene + "',{})})()"; };
var NM_GOOSE = "(function(){var g=NM.hoopGoose();if(g)NM.hoopThrowAt(g.x,g.z)})()";
var NM_CLAW = "(function(){var c=NM.clawState(),t=c.toys.slice().sort(function(a,b){return a.y-b.y})[0];c.set(t.x);" +
  "var r=NM.rnd;NM.rnd={next:function(){return 0}};setTimeout(function(){NM.rnd=r},4000)})()";
/* every first-time tip already seen, so the film shows play */
var NM_KV = { save: { v: 1, night: 1, tips: { hoop: 1, claw: 1, pusher: 1, candy: 1 } } };

/* 劲肛团 staging: the save `cheat kegel-crew sessions 26` leaves (save.days.total), on 1 号楼 9 层 · 研发部 with two of its
   three classes done (cls 2: four of five already in), so this class is the one where the floor's crew is complete.
   KC_SKIP(f, sec) moves the song's clock (the app's own P.start) to fraction f of the class plus sec seconds: the fifth coworker joins at half
   way (src/40-game.js tick), the class ends at 1. The film is silent, so the music running on behind does not matter. */
var KC_KV = { save: { v: 1, runs: { standup: 6, cubicle: 6, report: 5, commute: 5, overtime: 4 }, last: 1, floor: 9, cls: 2, members: 44,
  days: { last: "", streak: 0, today: 0, total: 26 } } };
var KC_SKIP = function (f, sec) { return "P.start-=(P.end*" + f + "+(" + sec + "))-songNow()"; };

/* 狼人杀 staging: the twelve-seat game that comes with the app (看一局), a real one, from the third night on: the witch is
   attacked and takes a werewolf with her, then a werewolf claims to be the seer and the table votes out a villager. The
   film stops before the game does. WW_NEXT(n) presses the replay's own 下一句 n times. The game was played in Chinese;
   for the English film the lines on screen are put into English (WW_EN, a translation by event: t the speech, m the
   thoughts by seat), the moves and votes stay as they were. */
var WW_NEXT = function (n) { return "for(var i=0;i<" + n + ";i++)document.querySelector('[data-v=\"rp-next\"]').click()"; };
/* 想法 开 / 关, the key above the seats */
var WW_THINK = "document.getElementById('thinkBtn').click()";
var WW_EN = {
  names: ["Otto", "Hana", "Cleo", "Nia", "Bo", "Jun", "Ash", "Moe", "Dov", "Kit", "Lux", "Gus"],
  at: {
    48: {}, 49: { t: "I'm a villager, not a werewolf. Nia started it today, and Otto and the seats after her piled on. Look at the votes: the pack is in there.", m: { 1: "Voted out, and I'm a villager. The pack steered today. I suspect Nia and Otto." } },
    50: { m: { 0: "Ash talks sense and hasn't claimed the seer: reads as good. 9 left, 4 of us, 5 of them. Take 7 tonight, see what tomorrow brings." } },
    51: { m: { 6: "Moe suspected Cleo on day 1, defended Hana on day 2 and still voted for her. Lux pointed at Moe and died. I'll poison Moe tonight." } },
    53: { t: "So many dead in two days. I suspect Bo: he always goes along with the others. Vote 5 today.", m: { 3: "Otto only agrees with the majority. Bo has not spoken yet today, and I suspect him most." } },
    54: { t: "Nia, you led the vote on Hana, and now you name me. You're the one in a hurry for a target.", m: { 4: "She has nothing solid. Say she's the one steering today." } },
    55: { t: "I suspect Nia: two days in a row she's first to push someone, on thin reasons. I vote 4.", m: { 5: "Nia and Bo voted alike, then Nia turns on Bo. More like a werewolf looking for a scapegoat." } },
    56: { t: "7 and 8 both died last night. Poison, or the hunter? I had 8 down as a werewolf, now I'm lost. Why is there no seer in this game? Come out and lead us!" },
    57: { t: "I suspect Nia. She and Bo vote the same, but today she bites him first. Leaning 4.", m: { 9: "Nia and Bo may be faking a fight. Leaning 4: she has steered two days running." } },
    58: { t: "I suspect Nia too: first to push, twice, on thin reasons. Let's hear Otto, but I lean 4.", m: { 11: "She keeps steering with no real evidence. I want to hear Otto before I decide." } },
    59: { t: "I'm the seer. I kept quiet so I wouldn't be killed. Night 1: 5 is good. Night 2: 4 is a werewolf. Night 3: 12 is good. Vote Nia out today.",
      m: { 0: "Nia does sound like a good player. Seven left, three of us, four of them: I can't wait any longer. I'll claim the seer and call Nia a werewolf. She goes out today, we kill one more tonight, and it's nearly won." } },
    60: { m: { 3: "He says he checked me and found a werewolf. I know I'm good, so he's a fake seer. I vote Otto.", 0: "I called her a werewolf, so I have to vote for her, or I give myself away.",
      4: "Nobody has backed Otto's claim, but voting Nia out moves our plan along.", 9: "He knew 4 was a werewolf on day 2 and voted for 2 anyway? Odd. Still, nobody disputes him. I'll trust Otto.",
      11: "Otto has been consistent. I'll go with his check.", 5: "A seer who found 4 on night 2 would have voted 4 on day 2. But he finally came out... I'll trust him." } },
    62: { t: "I'm a villager. Otto is a fake seer and made up my check. 5, 6 and 12 went along with him. Good side, vote 1.", m: { 3: "Otto made it up. My last words have to say so." } }
  }
};
var WW_FILM = "if(PAD.lang==='en')(function(E){var g=WW_SHOWCASE[1].game;g.names=E.names;g.lang='en';" +
  "g.events.forEach(function(e,k){if(E.at[k]&&E.at[k].t)e.text=E.at[k].t;else if(k<48&&e.text)e.text='...'});" +
  "g.minds.forEach(function(m){var x=E.at[m.at];if(x&&x.m&&x.m[m.s])m.think=x.m[m.s];else if(m.at<48)m.think=''})})(" + JSON.stringify(WW_EN) + ")";

/* 单王 staging (runs in its frame through ["eval"]): the days are set up by hand and a scripted rider holds the bars, the one
   tests/courier-king.test.mjs plays with, told to stop short of a bus. CK_CITY(map, day, kind, seed, skip) starts a run in one
   quarter and rides its first `skip` seconds before the picture is seen. Nothing of the story's end is filmed: the save is a
   rider in the third year. */
var CK_BOT = function () {
  var make = CK.run;
  CK.run = function (o) {
    o.seed = window.__seed || 1;
    var R = make(o), G = R.G, me = R.me, step = R.step, next = 0;
    function look() {
      var goal = null, least = 1e9, way = null, best = 1e9;
      R.orders.forEach(function (q) {
        if (q.on ? me.bag.length >= CK.TUNE.bag || q.junk : q.by !== me) return;
        var p = q.on ? q.shop : q.home, d = R.far(me, p) - (q.nag && !q.on ? 40 : 0); if (d < least) { least = d; goal = p; }
      });
      if (!goal) return;
      var via = function (n) { return Math.min(G.D[n][goal.a] + goal.at, G.D[n][goal.b] + goal.len - goal.at); };
      var here = me.from === goal.a && me.to === goal.b ? goal.at - me.d : me.from === goal.b && me.to === goal.a ? goal.len - goal.at - me.d : null;
      if (here !== null) { if (here < 0) R.steer(-me.hx, -me.hy); return; }
      if (via(me.from) + me.d + 14 < via(me.to) + me.len - me.d) { R.steer(-me.hx, -me.hy); return; }
      G.out[me.to].forEach(function (w) {
        if (w.to === me.from) return;
        var c = me.to === goal.a && w.to === goal.b ? goal.at : me.to === goal.b && w.to === goal.a ? goal.len - goal.at : w.len + via(w.to);
        if (c < best) { best = c; way = w; }
      });
      if (way && me.d > 8) R.steer(way.x, way.y);
    }
    R.step = function (dt) {
      if (R.t >= next && me.down <= 0) { next = R.t + 0.2; look(); }
      var left = me.len - me.d; me.braking = left > 6 && left < 22 && !R.clear(me.to, me.hx, me.hy);
      step(dt);
    };
    return R;
  };
};
var CK_CITY = function (map, day, kind, seed, skip) {
  return "(function(){window.__seed=" + seed + ";SAVE.day=" + day + ";SAVE.year=CK.year(" + day + ");SAVE.test={map:'" + map + "',kind:'" + kind + "',secs:0};fresh();S.phase='ready';setOff();" +
    "while(S.run.t<" + skip + ")S.run.step(1/60);S.run.events.length=0;S.later=null;if(" + skip + ")S.toast=null;S.show=[S.run.me].concat(S.run.rivals).map(face);S.puffs=[]})()";
};
/* the third year: a guard on the bike, some money in the pocket, every page of the story so far read. Put in after the cover,
   which then shows what a new player sees. */
var CK_LIFE = "Object.assign(SAVE," + JSON.stringify({ v: 4, day: 24, cash: 386, book: 41200, house: 1, tens: 900, own: false, wins: 9, best: 402, heat: 0, goal: 2, year: 2, last: null,
  sum: { from: 1, orders: 480, km: 1840, earned: 6200, cut: 372, crashes: 14, doctor: 260 }, gear: { guard: 1, helmet: 1, motor: 2, early: 1, food: 0, mood: 0 } }) + ")";

/* 两张饼 staging: four weeks of somebody's life up to Friday 2026-12-25 (work heavy, sport slipping), on a clock that stands on
   that day (TPModel.today, which every page asks), so the week on the screen is never empty. The words are in the film's language. */
var TP_TODAY = "TPModel.today=function(){return TPModel.num('2026-12-25')}";
var TP_KV = function (zh) {
  var w = function (a, b) { return zh ? a : b; }, notes = [], add = function (d, a, s, t) { notes.push({ i: notes.length + 1, d: "2026-12-" + (d < 10 ? "0" : "") + d, a: a, s: s, w: t }); };
  add(1, "work", 3); add(2, "work", 2); add(3, "hobby", 2, w("练琴", "guitar")); add(4, "work", 3); add(5, "body", 3, w("爬山", "hike")); add(6, "family", 3, w("包饺子", "dumplings"));
  add(7, "work", 3); add(8, "work", 2); add(9, "work", 2); add(10, "body", 1); add(11, "friends", 2, w("火锅", "hotpot")); add(13, "family", 2);
  add(14, "work", 3); add(15, "work", 3); add(16, "work", 2); add(17, "work", 3); add(18, "hobby", 1); add(19, "friends", 1); add(20, "family", 2, w("和爸妈视频", "called home"));
  add(21, "work", 3); add(22, "work", 2); add(23, "work", 3, w("赶进度", "deadline")); add(24, "family", 2, w("做了顿饭", "cooked")); add(24, "friends", 1);
  notes.forEach(function (n) { if (!n.w) delete n.w; });
  return { save: { v: 1, plans: [{ from: "2026-11-30", a: [["work", 3], ["body", 2], ["family", 2], ["friends", 1], ["hobby", 2]] }], names: {}, notes: notes, next: notes.length + 1, seen: "2026-12-21",
    todo: [{ i: 1, a: "body", t: w("跑步三公里", "run 3 km"), s: 2, r: 1 }, { i: 2, a: "hobby", t: w("学一首新歌", "a new song"), steps: [{ i: 3, t: w("练熟前奏", "the intro"), s: 2 }, { i: 4, t: w("合上人声", "sing along"), s: 2 }] },
      { i: 5, a: "friends", t: w("约老同学", "call a friend"), s: 1 }], tn: 6 } };
};

window.LOPDA_GALLERY = [
  {
    id: "werewolf",
    title: { en: "One seat is yours, the other eleven are AI", zh: "你坐一席，另外十一个是 AI" },
    note: {
      en: "Werewolf for six, nine or twelve, roles dealt at random. At night the werewolves pick a victim, the seer checks a player and the witch has one save and one poison; nine seats add a hunter, twelve an idiot. By day everyone speaks, then votes. A referee in code keeps the rules and decides what each seat may know; what to say and whom to vote for, the AI players work out for themselves, on your own AI line, at one of three levels. Once you are out, or the game is over, every role, night move and private thought is laid open. Export a game and load it back to replay it line by line. Two real games of one person among AI players come with it and need no AI line. The film is one of them, put into English; in the app they are in Chinese.",
      zh: "六人、九人、十二人三种局，身份随机。夜里狼人刀人，预言家查验，女巫手里一瓶解药一瓶毒药；九人局多一个猎人，十二人局再多一个白痴。天亮了挨个发言，然后投票。规则和谁能知道什么由裁判程序管，说什么、投谁，AI 自己想，走你自己的 AI 线路，分初级、中级、高级。你出局了，或者一局打完，所有人的身份、夜里干了什么、心里怎么想的，全部亮出来。一局能导出，再载入一句句重放。自带两局真人和 AI 打完的真局，不接 AI 线路也能看，影片里就是其中一局。"
    },
    uses: ["ai", "files", "save"],
    scene: {
      /* the cover menu as a player with an AI line sees it (scene.ai), 看一局, the twelve-seat game up to the third night */
      ai: true, lead: 2000,
      setup: [["wait", 2400], ["cover"], ["eval", WW_FILM], ["tap", 0.83, 0.713], ["wait", 500], ["tap", 0.83, 0.713], ["wait", 500], ["tap", 0.5, 0.713], ["wait", 700],
        ["tapIn", "[data-v=\"show1\"]", 0.5, 0.5], ["wait", 500], ["eval", "document.querySelector('[data-v=\"rp-pause\"]').click()"], ["wait", 200], ["eval", WW_NEXT(35)], ["wait", 1200]],
      /* the night with every thought shown; the morning's talk without; then the claim, and a moment later what its speaker
         thinks; the vote, and the villager's last words */
      clip: [["wait", 700], ["eval", WW_NEXT(1)], ["wait", 2600], ["eval", WW_NEXT(1)], ["wait", 2800], ["eval", WW_NEXT(1)], ["wait", 1600], ["eval", WW_THINK],
        ["eval", WW_NEXT(1)], ["wait", 450], ["eval", WW_NEXT(1)], ["wait", 450], ["eval", WW_NEXT(1)], ["wait", 450], ["eval", WW_NEXT(1)], ["wait", 450], ["eval", WW_NEXT(1)], ["wait", 450],
        ["eval", WW_NEXT(1)], ["wait", 450], ["eval", WW_NEXT(1)], ["wait", 2800], ["eval", WW_THINK], ["wait", 4200], ["still"], ["eval", WW_THINK],
        ["eval", WW_NEXT(1)], ["wait", 1600], ["eval", WW_NEXT(1)], ["wait", 900], ["eval", WW_NEXT(1)], ["wait", 2800]]
    }
  },
  {
    id: "courier-king",
    ground: "ink",
    title: { en: "Ten years on a delivery bike", zh: "一根拇指，送十年外卖" },
    note: {
      en: "Two minutes of lunch rush, one thumb: swipe to turn, hold still to brake, ride past a shop to take its order. Three other riders are after the same ones, buses cut across, and in the last thirty seconds every delivery pays double. Thirteen quarters of nine Chinese cities, from Guomao in Beijing and the Bund in Shanghai to Jiefangbei in Chongqing and the Bell Tower in Xi'an, are drawn by hand after the real streets: which roads there are, how they cross, where the river and the bridges lie, with their names written on them. Only the distances are squeezed, so a thumb can take the corners. Every ten days is a year, 2017 to 2026, and each year opens with something that really happened to the people who do this work. In the evening comes the bill: the platform's cut, the rented bike, the insurance, the room.",
      zh: "两分钟一局午高峰：划一下转弯，按住刹车，从店门口骑过去就接单。三个对手和你抢，公交横着开过来，最后三十秒送到的都是双倍。九座城市，十三个街区，国贸、外滩、华强北、春熙路、解放碑、西安钟楼……都对着真实的街道手画：有哪些路，谁和谁相交，河和桥在哪一边，路名就写在路上。只有距离是缩过的，不然拇指转不过弯。骑十天是一年，从 2017 到 2026，每年开头是那一年外卖骑手真遇上的事。晚上回去看账单：平台抽成、租车换电、保险、房租，剩下的才是你的。"
    },
    uses: ["lo-game", "music", "save", "touch"],
    scene: {
      /* the cover, then the slider that starts a day in Beijing; Shanghai; Chongqing in the rain; Xi'an as the last thirty
         seconds begin; the evening's bill */
      lead: 1500,
      setup: [["wait", 2400], ["cover"], ["eval", "(" + CK_BOT + ")()"], ["eval", CK_LIFE], ["eval", "enter()"], ["wait", 300],
        ["eval", "window.__seed=25;SAVE.test={map:'GUOMAO',kind:'',secs:0};fresh();S.phase='ready';keyed=false"], ["wait", 500]],
      clip: [["wait", 700], ["eval", "S.slide.auto=true"], ["wait", 5600],
        ["eval", CK_CITY("BUND", 25, "", 26, 18)], ["wait", 5000],
        ["eval", CK_CITY("JIEFANG", 26, "rain", 6, 42)], ["wait", 5000],
        ["eval", CK_CITY("ZHONGLOU", 27, "", 9, 86)], ["wait", 7000], ["still"],
        ["eval", "S.run.t=CK.TUNE.time"], ["wait", 4200]]
    }
  },
  {
    id: "night-market",
    title: { en: "A night market to wander, stall by stall", zh: "一条可以慢慢逛的夜市" },
    note: {
      en: "Twenty coins a night and a street of stalls: ring toss (some nights a goose walks the mat), a coin pusher, a claw machine, goldfish, balloons, a sugar painter's wheel, food carts. A little train loops the market; kids play in the backyard, a juggler throws clubs, and at New Year a lion dances. Fireworks on weekends and holidays, tickets for the prize shelf, and toys you can play with at home.",
      zh: "每晚二十个币，一条街的摊位：套圈（有的晚上垫子上走着一只鹅）、推币机、抓娃娃、捞金鱼、扎气球、转糖画、小吃车。小火车绕着夜市跑，后院有小孩在玩，有人耍杂技，过年还有舞狮。周末和节日放烟花，攒的票去换奖品，奖品架上的玩具回家还能玩。"
    },
    uses: ["lo-game", "music", "save", "buttons", "touch"],
    scene: {
      /* a 除夕 night (NM.today, the app's own date hook): the street under fireworks, the yard's lion, a board into the
         yo-yo kid, the goose, the claw (the cover: a toy on its way to the chute), the pusher, the sugar painter.
         The first films were drawn in Node by the app's own frames (tests/app-vm.mjs, the same moments) where no browser
         ran; tools/gallery-shots.mjs films these steps again in Chromium. */
      kv: NM_KV,
      setup: [["wait", 1800], ["key", "x", 80], ["wait", 4200], ["key", "z", 80], ["wait", 300], ["key", "z", 80], ["wait", 300],
        ["eval", NM_NIGHT], ["wait", 3200], ["eval", "NM.fwStart()"], ["wait", 2000]],
      clip: [["wait", 2600], ["eval", NM_YARD], ["wait", 2400], ["eval", NM_BUMP], ["key", "ArrowRight", 80], ["wait", 1800],
        ["eval", NM_GO("hoop")], ["wait", 2000], ["eval", NM_GOOSE], ["wait", 2400],
        ["eval", NM_GO("claw")], ["wait", 900], ["eval", NM_CLAW], ["key", "x", 80], ["wait", 2600], ["cover"], ["wait", 1200],
        ["eval", NM_GO("pusher")], ["wait", 600], ["key", "x", 80], ["wait", 400], ["key", "x", 80], ["wait", 400], ["key", "x", 80], ["wait", 1200],
        ["eval", NM_GO("candy")], ["wait", 600], ["key", "x", 500], ["wait", 4000], ["still"]]
    }
  },
  {
    id: "midlife",
    title: { en: "Middle age, one free slot at a time", zh: "人到中年，一个空档一个空档地修炼" },
    note: {
      en: "Seventy hobbies in five tiers and three free slots a day to fit them in: fishing and tea, hoarding films on a cloud drive that keeps filling up, coding an app until the credits run out, matching chargers to phones by port, watts and protocol, solar panels on the balcony that pay back in a hundred years, and at the top doing nothing at all. Every hobby is a small game, and the family group keeps buzzing in between.",
      zh: "七十个爱好分五个段位，一天三个空档：钓鱼喝茶、网盘囤片囤到续费扩容、手搓 App 搓到额度用完、充电头对口子对瓦数对协议、阳台光伏一百年回本，修到最高一级就是什么都不做。每个爱好都是一个小游戏，家庭群在中间一直响。"
    },
    uses: ["lo-game", "music", "save", "buttons", "touch"],
    scene: {
      /* the films are drawn in Node by the app's own frames (tests/app-vm.mjs, where no browser ran): home, a fish on the
         river (the long wait cut), the cloud drive filling up, the app coded until the credits run out (a message about every second, slow enough to read), the chargers with a
         wrong first try on each device, then the balcony panels and their result card; the cover is the full cloud drive
         ("full, pay for more space", seen 0) with the title in the bands. These steps film the title and the first morning
         in Chromium. */
      setup: [["wait", 2400], ["cover"]],
      clip: [["key", "x", 80], ["wait", 1600], ["key", "x", 80], ["wait", 2600], ["still"], ["key", "x", 80], ["wait", 4000]]
    }
  },
  {
    id: "chord-book",
    kind: "music",
    title: { en: "A guitar chord dictionary that plays", zh: "会出声的吉他和弦字典" },
    note: {
      en: "Thirty-two chord qualities in every key, slash chords, a capo, jazz shapes and common progressions. Every shape shows its fingers on the neck; strum it with a swipe or hear it note by note.",
      zh: "三十二种和弦性质、所有调、斜线和弦、变调夹、爵士指型和常用进行。每个指型都画在指板上，手指一划就扫弦，也可以一个音一个音地听。"
    },
    uses: ["touch"],
    scene: {
      /* a tool with no title: its main screen, C major, is the cover; then Next and a strum */
      setup: [["wait", 1500], ["cover"]],
      clip: [["tapIn", "#next", 0.5, 0.5], ["wait", 500], ["tapIn", "#strum", 0.5, 0.5], ["wait", 900], ["tapIn", "#next", 0.5, 0.5], ["wait", 500],
        ["tapIn", "#arp", 0.5, 0.5], ["wait", 1200], ["still"], ["tapIn", "#next", 0.5, 0.5], ["wait", 500], ["tapIn", "#strum", 0.5, 0.5], ["wait", 900]]
    }
  },
  {
    id: "english-travel",
    title: { en: "English for a New York trip", zh: "跟着纽约之旅学英语" },
    note: {
      en: "Six units follow an English-language trip: play each scene, then practise its phrases.",
      zh: "六个单元跟着一趟旅程学英语：先演一段对话，再练这一课的词句。"
    },
    uses: ["save", "touch"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["eval", courseTap("__et", "learn")], ["wait", 250],
        ["eval", courseTap("__et", "learn")], ["wait", 800], ["eval", courseTap("__et", "n0")], ["wait", 1100],
        ["eval", courseTap("__et", "next")], ["wait", 900]],
      clip: [["eval", courseTap("__et", "next")], ["wait", 1100], ["still"], ["eval", courseTap("__et", "next")], ["wait", 1500]]
    }
  },
  {
    id: "two-pies",
    title: { en: "The life you want, the week you got", zh: "想要的生活，和这一周的生活" },
    note: {
      en: "Pick three to five parts of your life and cut them into a pie: that is how you wish it were. The pie beside it is this week. Tap a part, tap how much it took, and it is noted. Things you mean to do go on a list, and ticking one off is a note too, so there is nothing to keep twice. On Monday it opens on the week that ended, with one line about what found no room. No score, no streak, no reminder, and nothing leaves the handheld. Still a beta.",
      zh: "从生活里挑三到五块，切成一张饼，这是你想要的。旁边那张是这一周。点一块，再点大小，就记下了。想做的事写进「要做的」，做完打个勾也算一笔，不用记两遍。每周一打开先看上一周，一句话告诉你哪一块没排上。不打分，不算连续天数，也不提醒你；记的东西只留在这台掌机里。现在是测试版。"
    },
    uses: ["save", "touch"],
    scene: {
      /* the week as two pies is the cover. A slice of sport in two taps, a tick on what was planned, then the week before */
      kv: { zh: TP_KV(true), en: TP_KV(false) },
      setup: [["eval", TP_TODAY], ["wait", 1800], ["cover"]],
      clip: [["wait", 1200], ["tapIn", ".rows .key:nth-child(2)", 0.3, 0.5], ["wait", 1500], ["tapIn", ".size1:nth-child(3)", 0.5, 0.5], ["wait", 2400],
        ["tapIn", "footer .key:nth-child(2)", 0.5, 0.5], ["wait", 1600], ["tapIn", ".tick", 0.5, 0.5], ["wait", 1500], ["tapIn", "footer .key", 0.5, 0.5], ["wait", 2000], ["still"],
        ["tapIn", ".step .key", 0.5, 0.5], ["wait", 2800]]
    }
  },
  {
    id: "luck-compass",
    title: { en: "An old almanac shop", zh: "一间小小的旧历书铺" },
    note: {
      en: "The day's almanac, a fortune stick, a compass that points to the lucky directions, and the eight trigrams: write down what is on your mind, cast, and read what the old book says. On your own AI line the shopkeeper reads the cast for you. What the old books said, for fun.",
      zh: "老黄历、每日一签、指着喜神财神方位的罗盘，还有八卦：先写下想问的事，再起卦，看书上怎么说；接上自己的 AI 线路，掌柜替你解。旧书上的说法，图个吉利。"
    },
    uses: ["buttons", "notes", "ai"],
    scene: {
      /* the shop's own front is the cover; then the almanac, turned a day on and on (the stick and the compass ask for motion) */
      setup: [["wait", 1500], ["cover"]],
      clip: [["key", "x", 80], ["wait", 1400], ["still"], ["key", "ArrowRight", 80], ["wait", 1100], ["key", "ArrowRight", 80], ["wait", 1100], ["key", "ArrowRight", 80], ["wait", 1100]]
    }
  },
  {
    id: "fake-yu",
    title: { en: "Play along, and freeze when the king looks", zh: "跟着吹，国王一睁眼就停手" },
    note: {
      en: "The old tale of the man who could not play the yu and hid in the king's orchestra. A rhythm game in three acts: A blows the yu, B strikes the chime, and when the king opens his eyes you stop. Ten classical tunes, four endings.",
      zh: "滥竽充数的老故事：不会吹竽的南郭先生混在国王的乐队里。三幕的节奏游戏：A 吹竽，B 敲磬，国王一睁眼就得停手。十首古典曲子，四种结局。"
    },
    uses: ["lo-game", "music", "save", "buttons"],
    scene: {
      /* the title is the cover; then into the first act (as tools/launch-video.mjs does) and a few notes */
      setup: [["wait", 1800], ["cover"], ["key", "ArrowDown", 80], ["key", "x", 80], ["wait", 800], ["key", "x", 80], ["wait", 4000]],
      clip: [["wait", 900], ["key", "x", 80], ["wait", 600], ["key", "z", 80], ["wait", 600], ["key", "x", 80], ["wait", 700], ["key", "x", 80], ["wait", 900]]
    }
  },
  {
    id: "kana-cards",
    title: { en: "Japanese kana, a lesson a day", zh: "每天一课学假名" },
    note: {
      en: "Hiragana and katakana on a path of short lessons: meet a few kana, hear them, pick their sounds, match pairs, trace them stroke by stroke and spell real words. The kana you miss come back for review when they are due.",
      zh: "平假名和片假名排成一条课程小路，一课几分钟：认新字、听发音、选读音、配对、描红，用假名拼真词。答错的假名到期会回来复习。"
    },
    uses: ["save", "touch"],
    scene: {
      /* the title card is the cover; then 学习, the first lesson on the path, and on through its new kana and quick picks
         to the matching board, which the film pairs off by finger before the next pick */
      setup: [["wait", 1500], ["cover"], ["tap", 0.28, 0.71], ["wait", 900], ["eval", kanaTap("n0")], ["wait", 700]]
        .concat(Array(12).fill([["eval", KANA_RIGHT], ["wait", 350]]).flat()),
      clip: [["wait", 500], ["eval", kanaPair(0, 0)], ["wait", 300], ["eval", kanaPair(0, 1)], ["wait", 450],
        ["eval", kanaPair(1, 0)], ["wait", 300], ["eval", kanaPair(1, 1)], ["wait", 450],
        ["eval", kanaPair(2, 0)], ["wait", 300], ["eval", kanaPair(2, 1)], ["wait", 450],
        ["eval", kanaPair(3, 0)], ["wait", 300], ["eval", kanaPair(3, 1)], ["wait", 1100], ["still"],
        ["eval", KANA_RIGHT], ["wait", 1300], ["eval", KANA_RIGHT], ["wait", 800], ["eval", KANA_RIGHT], ["wait", 1200]]
    }
  },
  {
    id: "string-tuner",
    kind: "music",
    title: { en: "A needle tuner for strings", zh: "带指针的调弦器" },
    note: {
      en: "Guitar, bass, ukulele, violin, erhu, pipa and more, in standard and open tunings. Pluck a string and the needle swings to it; the lamp lights when it is in tune.",
      zh: "吉他、贝斯、尤克里里、小提琴、二胡、琵琶等等，标准定弦和各种开放定弦。拨一根弦，指针就摆过去；调准了，灯就亮。"
    },
    uses: ["touch"],
    scene: {
      /* no microphone here: PAD (frozen) is swapped for a copy whose mic.start answers "on", and the steps hear a low E
         that comes up to pitch, then an A; the app's sound listener is already on the real PAD, so the readings reach it */
      setup: [["wait", 1500], ["cover"], ["eval", "window.PAD=Object.assign({},PAD,{mic:{start:function(){return Promise.resolve('on')},stop:function(){}}})"], ["tap", 0.5, 0.716], ["wait", 800]],
      clip: [["hear", 79.5, 500], ["hear", 81.2, 400], ["hear", 82.41, 1100], ["still"], ["wait", 600], ["hear", 108.6, 500], ["hear", 110, 1000]]
    }
  },
  {
    id: "odd-word",
    title: { en: "Who's the undercover, at a table of AI", zh: "和一桌 AI 玩谁是卧底" },
    note: {
      en: "Six seats, one or two undercovers with a word next to everyone else's. Each round a clue, a talk, a vote. The AI players run on your own AI line, at one of three levels: they weigh each clue against their own word, keep a private note of who they suspect, and after the game say what fooled them. Play a seat, or watch six AI play with every word and thought open; export a game and load it back to replay it line by line. A recorded game plays with no AI at all.",
      zh: "六个座位，一两个卧底拿到和别人挨着的另一个词。每轮一句描述、一轮讨论、一次投票。AI 玩家走你自己的 AI 线路，分初级、中级、高级：拿每条线索和自己的词比一比，各自记着怀疑谁，打完还会说说自己被什么骗了。你可以坐一个位子，也可以看六个 AI 打，词和心里话全亮着；一局能导出，再载入一句句复盘。录像局不用 AI 也能看。"
    },
    uses: ["ai", "files", "save"],
    scene: {
      /* cover menu as a player with an AI line sees it (scene.ai): 开一局, 观战, 看录像. Two taps on the right-hand label turn
         to the recorded game, a tap on the middle one starts it; the recording needs no AI. No chin pad in this app, so
         the runtime passes no keys. */
      ai: true,
      setup: [["wait", 2400], ["cover"], ["tap", 0.83, 0.713], ["wait", 500]],
      /* the table waits for the reader (0.16.0): a tap on the talk goes on to the next clue */
      clip: [["tap", 0.83, 0.713], ["wait", 700], ["tap", 0.5, 0.713], ["wait", 2200]].concat(Array(7).fill([["tap", 0.5, 0.8], ["wait", 1300]]).flat(), [["still"], ["wait", 1200]])
    }
  },
  {
    id: "kegel-crew",
    title: { en: "Kegels at your desk, and the office joins in", zh: "工位上悄悄提肛，整栋楼跟着练" },
    note: {
      en: "Coach Lift calls every squeeze like a spin-class instructor over five original dance tracks: quick squeezes on the kick, slow lifts, holds and letting go, each with a soft cue sound, so nothing needs a tap. Class by class the coworkers behind the partitions join in, one department a floor, and the office tower never tops out.",
      zh: "提教练像动感单车教练一样喊口令，配五首原创舞曲：踩着鼓点快收，慢慢提、保持、放松，每一下都有轻轻的提示音，不用按屏幕。一节一节练下去，隔板后面的同事一个个跟上，一层一个部门，这栋写字楼永远盖不到顶。"
    },
    uses: ["lo-game", "music", "save"],
    scene: {
      /* the title (the cover: Coach Lift and the whole crew; clean since 0.1.1, which paints its 240-row picture in full),
         a track, the class under way with four of R&D in, then a jump to the fifth joining: 劲肛团 成团！ over the office
         and the coach's "研发部全员到齐！", then the class's end card */
      kv: KC_KV,
      setup: [["wait", 2400], ["cover"], ["tap", 0.27, 0.773], ["wait", 900], ["eval", "SEL.i=1;newPlay(1);game.go('play')"], ["wait", 900],
        ["tap", 0.5, 0.5], ["wait", 1500], ["eval", KC_SKIP(0.3, 0)], ["wait", 300]],
      clip: [["wait", 2200], ["eval", KC_SKIP(0.5, -1.2)], ["wait", 2000], ["still"], ["wait", 1600], ["eval", KC_SKIP(1, -0.3)], ["wait", 3000]]
    }
  },
  {
    id: "rain-station",
    title: { en: "A rainy night, a late train, and Dad", zh: "雨夜，晚点的车，和爸爸" },
    note: {
      en: "A short visual novel: a small station in the rain, the train fifty minutes late, and a father seeing his child off to university. Ten minutes to read, with rain on the roof the whole time. In Chinese and English.",
      zh: "一篇短短的视觉小说：雨夜的小站，车晚点五十分钟，爸爸送你去上大学。十分钟读完，雨一直下在站台的棚顶上。"
    },
    uses: ["lo-game", "music", "ambience", "save", "buttons"],
    scene: {
      /* the title (the station in the rain) is the cover; past the chapter card, the first lines of the story */
      setup: [["wait", 1500], ["cover"], ["key", "x", 80], ["wait", 2000], ["key", "x", 80], ["wait", 600]],
      clip: [["wait", 1800], ["key", "x", 80], ["wait", 2000], ["still"], ["key", "x", 80], ["wait", 2000], ["key", "x", 80], ["wait", 2000]]
    }
  },
  {
    id: "lost-deck",
    title: { en: "A first-person shooter on a four-tone screen", zh: "四色屏幕上的第一人称射击" },
    note: {
      en: "A space station has gone quiet. Fourteen decks down to the core: find key cards, sidestep bolts, turn the power back on in the dark decks. Every wall and robot is drawn by a raycaster the app carries itself, in four tones. A bot that plays every deck tuned how hard each one is.",
      zh: "空间站失联了。一层层往下，十四层到核心：找门卡、躲光弹，在停电的楼层摸黑找电闸。墙和机器人都由应用自带的光线投射画出来，只用四种颜色。每一层的难度，都让一个会自己玩的机器人试过。"
    },
    uses: ["raycast", "lo-game", "music", "save", "buttons"],
    scene: {
      /* a guard in a lit corridor (deck 9) for the film and the cover; then the shielded core, a dark deck by torchlight */
      kv: LD_KV,
      setup: [["wait", 1600], ["cover"], ["eval", "LD.dbgStart(8)"], ["wait", 2600], ["eval", ldFace("guard", 3.2)], ["wait", 900]],
      clip: [["key", "x", 80], ["wait", 220], ["key", "x", 80], ["wait", 220], ["still"], ["key", "x", 80], ["key", "ArrowLeft", 260], ["key", "x", 80], ["wait", 300],
        ["key", "ArrowRight", 300], ["key", "x", 80], ["wait", 250], ["key", "x", 80], ["wait", 250], ["key", "x", 80], ["wait", 700]],
      after: [["eval", "LD.dbgStart(13)"], ["wait", 2600], ["eval", ldFace("core", 3.4)], ["wait", 600], ["key", "x", 80], ["wait", 120], ["still"],
        ["eval", "LD.dbgStart(10)"], ["wait", 2600], ["eval", ldFace("crawler", 2.6)], ["wait", 500], ["still"]]
    }
  },
  {
    id: "zhenyao-tower",
    title: { en: "A 3D xianxia prologue on a 1986 chip", zh: "1986 年芯片上的三维仙侠序章" },
    note: {
      en: "A cartridge with its own 3D coprocessor: walk a little town, climb the mountain path into the tower, and fight its demons with spells in turn-based duels. A whole prologue you can finish, with weather and a score of its own. In Chinese.",
      zh: "卡带里装了一块三维协处理器：在小镇里走走，沿山道上塔，用法术和塔里的妖怪回合制斗法。一段能打通的完整序章，有天气，有自己的配乐。"
    },
    uses: ["lo-3d", "lo-game", "music", "save", "buttons"],
    scene: {
      /* the title (the camera circling the tower) is the cover; the town by night; the film is a fight inside the tower
         (four braziers), started with the game's own hook ZT.fight as tests/zhenyao-play.js does; then the boss */
      setup: [["wait", 2200], ["cover"], ["key", "x", 80], ["wait", 1200], ["key", "x", 80], ["wait", 1200], ["key", "x", 80], ["wait", 1500],
        ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "ArrowUp", 900], ["key", "ArrowLeft", 500], ["key", "ArrowUp", 700], ["still"],
        ["eval", "ZT.fight(1, 2)"], ["wait", 2600]],
      clip: [["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500], ["key", "x", 80], ["wait", 500]],
      after: [["eval", "ZT.fight(3, 0)"], ["wait", 3500], ["still"]]
    }
  },
  {
    id: "chinese-travel",
    title: { en: "Chinese for a Shanghai trip", zh: "跟着上海之旅学中文" },
    note: {
      en: "Follow a Shanghai trip: build a pinyin base, then practise phrases for getting around, staying, eating, shopping and asking for help.",
      zh: "跟着一趟上海之旅学中文：先打拼音底子，再练交通、住宿、吃饭、购物和求助的词句。"
    },
    uses: ["save", "touch"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["eval", courseTap("__ct", "learn")], ["wait", 250],
        ["eval", courseTap("__ct", "learn")], ["wait", 800], ["eval", courseTap("__ct", "n0")], ["wait", 1100],
        ["eval", courseTap("__ct", "next")], ["wait", 900]],
      clip: [["eval", courseTap("__ct", "next")], ["wait", 1100], ["still"], ["eval", courseTap("__ct", "next")], ["wait", 1500]]
    }
  },
  {
    id: "clockwork",
    title: { en: "Tower defense in a clocktower", zh: "钟楼里的塔防" },
    note: {
      en: "Place gears, steam cannons, pendulums and crossbows in brass slots around a moving clock face. Three floors to climb, from the mainspring to the escapement, with fifteen waves on each, to get the clock going again.",
      zh: "在会走时的钟面周围，把齿轮、蒸汽炮、钟摆和弩箭摆进黄铜槽。从主发条、齿轮传动到擒纵轮，一层一层往上守，每层十五波，把停了的钟修好。"
    },
    uses: ["lo-game", "music", "save", "buttons"],
    scene: {
      setup: [["wait", 1700], ["cover"], ["key", "x", 80], ["wait", 550],
        ["key", "x", 80], ["wait", 220], ["key", "x", 80], ["wait", 220], ["key", "x", 80], ["wait", 650],
        ["key", "x", 80], ["wait", 250], ["key", "x", 80], ["wait", 250], ["key", "Enter", 80], ["wait", 700]],
      clip: [["wait", 1700], ["still"], ["key", "ArrowRight", 100], ["wait", 900], ["key", "ArrowDown", 100], ["wait", 1400]]
    }
  },
  {
    id: "metronome",
    kind: "music",
    title: { en: "A metronome you program beat by beat", zh: "每一拍都能编的节拍器" },
    note: {
      en: "Each beat has its own accent and one to eight on/off cells. Start with a preset, then change the pattern as it plays.",
      zh: "每一拍都能设重音和一到八格的开关。先选一个预设，再边听边改节奏。"
    },
    uses: ["touch"],
    scene: {
      setup: [["wait", 1200], ["cover"]],
      clip: [["tapIn", "#presets", 0.5, 0.5], ["wait", 350], ["tapIn", "#presetList [data-id=\"triplets\"]", 0.5, 0.5],
        ["wait", 350], ["tapIn", "#go", 0.5, 0.5], ["wait", 900], ["still"], ["wait", 2200]]
    }
  },
  {
    id: "daily-box",
    title: { en: "One box puzzle a day", zh: "每天一关推箱子" },
    note: {
      en: "The same new level for everyone each day. Push, never pull; there is undo, a fewest-pushes mark, and an answer that plays itself if you give up. A calendar keeps the days you solved.",
      zh: "每天一关，大家都是同一关。只能推不能拉；可以撤销，有最少推数，实在不会还能看答案自己走一遍。日历记着你解开的每一天。"
    },
    uses: ["lo-game", "buttons", "save"],
    scene: {
      /* today's level, and its answer playing (the film is not the player's day: this browser is thrown away) */
      setup: [["wait", 1500], ["cover"], ["tap", 0.27, 0.67], ["wait", 1200], ["eval", "startReplay()"], ["wait", 300]],
      clip: [["wait", 2200], ["still"], ["wait", 2200]]
    }
  },
  {
    id: "guitar-strum",
    title: { en: "Strumming lessons for your own guitar", zh: "拿起自己的吉他学扫弦" },
    note: {
      en: "Six chapters of strumming rhythms, from a steady beat to sixteenths and three-time. Play along on your own guitar; screen practice is optional.",
      zh: "六章扫弦节奏，从稳拍到十六分和三拍子。拿自己的吉他跟着弹，屏幕练习可选。"
    },
    uses: ["save", "touch"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["eval", "document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))"],
        ["wait", 700], ["tapIn", "#lessons .lesson", 0.5, 0.5], ["wait", 800]],
      clip: [["tapIn", "#demo", 0.5, 0.5], ["wait", 1200], ["still"], ["wait", 1800]]
    }
  },
  {
    id: "ear-drills",
    kind: "music",
    title: { en: "Ear training: name the chord you hear", zh: "练耳：听出是什么和弦" },
    note: {
      en: "Five drills of ten questions: name a chord or an interval by ear, find the one that matches a name, and hear scale degrees after a cadence sets the key. Levels go from major and minor triads to jazz extensions, and a round of only the ones you miss most is a tap away.",
      zh: "五种练法，每轮十题：听和弦、听音程说出名字，看名字找声音，定调后听级数。从大小三和弦一路练到爵士延伸，常错的几个可以单独练一轮。"
    },
    uses: ["save", "touch"],
    scene: {
      /* the title is the cover (the owner's ear listening to a chord); the film starts on the menu, then Hear a chord
         at All sevenths and a chord named right through the app's own hooks (window.__ear), the answer marked */
      setup: [["wait", 1500], ["cover"], ["eval", "__ear.enter()"], ["wait", 800]],
      clip: [["wait", 600], ["tapIn", "[data-drill=chordHear]", 0.5, 0.5], ["wait", 600],
        ["eval", "__ear.level(3)"], ["wait", 400], ["eval", "__ear.start()"], ["wait", 1000],
        ["eval", "__ear.tap(__ear.round().q.answer)"], ["wait", 1300], ["still"], ["wait", 500]]
    }
  },
  {
    id: "lao-zhang",
    title: { en: "Sixty seconds a level, one hook", zh: "六十秒一关，一只钩子" },
    note: {
      en: "The hook swings, A drops it. Gold pays, rocks only slow you down, and each level asks for a little more. Between levels a shop sells dynamite and luck. Its difficulty was set by an auto-player that runs thousands of games.",
      zh: "钩子来回摆，按 A 放下去。金子值钱，石头只会拖慢你，每一关的目标都更高一点。关与关之间有个小店，卖炸药和运气。难度是一个自动玩家跑了几千局定下来的。"
    },
    uses: ["lo-game", "music", "save", "buttons"],
    scene: {
      /* the title screen is the cover; then level 11, where old Wang digs beside you, played by a steady hand;
         then the shop between levels */
      setup: [["eval", LZ_CATCH], ["wait", 900], ["cover"], ["key", "x", 80], ["wait", 700],
        ["eval", "GM.startLevel(__lz,11);__lz.bank=Math.round(GM.targetFor(11)*0.6/10)*10;__lz.dynamite=2;__lz.strength=3;GM.ui.enter('intro')"], ["wait", 900],
        ["key", "x", 80], ["wait", 900], ["eval", LZ_AIM], ["wait", 800]],
      clip: [["wait", 1600], ["still"], ["wait", 2600]],
      after: [["wait", 2500], ["still"], ["eval", "clearInterval(window.__lzAim);GM.openShop(__lz);GM.ui.enter('shop')"], ["wait", 900], ["still"]]
    }
  },
  {
    id: "crossing",
    title: { en: "A crossword spelled on a letter wheel", zh: "在字母盘上拼出小字谜" },
    note: {
      en: "Draw words on the letter wheel to fill a small crossword. Each word you find shows its Chinese meaning under the grid and is read aloud. Words come from the handheld's built-in dictionary, and new ones can go into your word book.",
      zh: "在字母盘上划出单词，填满小小的字谜格。拼对一个，中文意思就显示在格子下面，再读一遍英文。单词来自掌机内置的词典，生词可以收进你的生词本。"
    },
    uses: ["wordbook", "touch", "buttons", "save"],
    scene: {
      /* the title screen is the cover; then round 1 (past the first-time demo): two words before the film, three during it */
      setup: [["wait", 1200], ["cover"], ["key", "x", 80], ["wait", 1500], ["tapIn", "#wheel", 0.5, 0.5], ["wait", 800], ["key", "x", 80], ["wait", 1200],
        ["swipe", "#wheel .key", "sea"], ["wait", 900], ["swipe", "#wheel .key", "lace"], ["wait", 1100]],
      clip: [["swipe", "#wheel .key", "case"], ["wait", 1000], ["still"], ["swipe", "#wheel .key", "sale"], ["wait", 1000], ["still"], ["swipe", "#wheel .key", "scale"], ["wait", 900]]
    }
  },
  {
    id: "whack-a-mole",
    title: { en: "Ten fields of moles", zh: "十关打地鼠" },
    note: {
      en: "Ten levels, a sixty-second sprint or endless survival. Helmets take two hits, the gold mole is worth more, and the mines are best left alone.",
      zh: "十关闯关、六十秒冲分，或者无尽生存。戴头盔的要打两下，金色的分高，地雷别碰。"
    },
    uses: ["touch", "save"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["tap", 0.40, 0.716], ["wait", 900], ["tap", 0.11, 0.45], ["wait", 1800]],
      clip: [["tap", 0.5, 0.5], ["wait", 300], ["tap", 0.3, 0.45], ["wait", 300], ["tap", 0.7, 0.6], ["wait", 300], ["still"], ["tap", 0.5, 0.7], ["wait", 300],
        ["tap", 0.3, 0.6], ["wait", 300], ["tap", 0.7, 0.45], ["wait", 300], ["tap", 0.5, 0.5], ["wait", 300], ["tap", 0.3, 0.7], ["wait", 300]]
    }
  },
  {
    id: "gomoku",
    title: { en: "Five in a row, against the phone or a friend's phone", zh: "五子棋，和手机下，或者和朋友的手机下" },
    note: {
      en: "Play the computer, or put two phones side by side: they pair with sound, like an old modem, and every move crosses the table as a little chirp. No network, no account.",
      zh: "可以和电脑下，也可以把两台手机放在一起：它们用声音配对，像老式调制解调器，每一步棋都是桌上的一声啾啾。不联网，不用账号。"
    },
    uses: ["link", "touch", "save"],
    scene: {
      /* the cover is its title picture; then into a game */
      setup: [["wait", 1600], ["cover"], ["tapIn", "#title", 0.25, 0.71], ["wait", 1200], ["tapIn", "#c", 7.5 / 15, 7.5 / 15], ["wait", 1100], ["tapIn", "#c", 7.5 / 15, 8.5 / 15], ["wait", 1100]],
      /* two moves before the film, two in it: four black stones in all, so the computer cannot have five yet */
      clip: [["tapIn", "#c", 6.5 / 15, 8.5 / 15], ["wait", 1200], ["tapIn", "#c", 8.5 / 15, 8.5 / 15], ["wait", 2200]]
    }
  },
  {
    id: "sisyphus",
    title: { en: "Push the stone up the hill", zh: "推石上山" },
    note: {
      en: "Hold A to push. The stone rolls back. Push again. A quiet game about doing it anyway, with sixteen lines from Camus waiting at the summit, saved to your notes as you reach them.",
      zh: "按住 A 往上推。石头滚下去。再推。一个关于「还是要推」的安静小游戏，山顶有加缪的十六句话在等你，走到了就记进你的记事本。"
    },
    uses: ["lo-game", "notes", "music", "save", "buttons"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["key", "x", 80], ["wait", 1200]],
      clip: [["key", "x", 1900], ["still"], ["key", "x", 1900]],
      after: []
    }
  },
  {
    id: "shanjiao-diner",
    title: { en: "Seven days of keeping a mountain diner open", zh: "七天，守住山脚的小馆" },
    note: {
      en: "Each morning you gather in the forest and fight what lives there, at noon you prepare dishes, in the evening guests walk in with orders and stories. Seven days, several endings. In Chinese.",
      zh: "早上进山采买，顺手打打山里的怪；中午备菜；晚上客人推门进来，点菜，也讲讲他们的事。七天，几种结局。"
    },
    uses: ["lo-game", "music", "save", "buttons"],
    scene: {
      /* the title is the cover; the forest on day one; the film is a fight with a boar, the game's own
         battle scene pushed as the forest pushes it (game and DATA are the game's globals) */
      setup: [["wait", 1800], ["cover"], ["key", "x", 80], ["wait", 1000], ["key", "x", 80], ["wait", 1000], ["key", "x", 80], ["wait", 1000],
        ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["still"], ["eval", "void game.go('forest')"], ["wait", 1500],
        ["eval", "void game.push('battle', { enemy: 'boar', from: 'forest' })"], ["wait", 1800]],
      clip: [["key", "x", 80], ["wait", 700], ["key", "x", 80], ["wait", 900], ["still"], ["key", "x", 80], ["wait", 700], ["key", "x", 80], ["wait", 900], ["key", "x", 80], ["wait", 700]],
      after: []
    }
  },
  {
    id: "paper-tower",
    title: { en: "A tower climb in twelve pages, in ten minutes", zh: "十二页的爬塔，十分钟一局" },
    note: {
      en: "Keys, doors, shops and monsters, and every fight is plain arithmetic you can read before you take it. Twelve pages, three keepers, a tight purse: the question is always what to leave behind. A fall folds you back to the page's door, not to the start.",
      zh: "钥匙、门、商店、怪物，每一场战斗都是摆在眼前的算术，打之前就算得清。十二页，三个守关的，钱永远不够：每一步都在想该放弃什么。倒下了只是折回本页门口，不用从头来。"
    },
    uses: ["lo-game", "music", "save", "buttons"],
    scene: {
      /* the title (its tower of paper) is the cover; then a new game past the three opening lines: page 1, take the
         yellow key, walk up to the ink drop in the doorway and fight it */
      setup: [["wait", 1500], ["cover"], ["key", "x", 80], ["wait", 700], ["key", "x", 80], ["wait", 1400],
        ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450], ["key", "x", 80], ["wait", 450]],
      clip: [["key", "ArrowRight", 80], ["wait", 260], ["key", "ArrowRight", 80], ["wait", 260], ["key", "ArrowRight", 80], ["wait", 260], ["still"],
        ["key", "ArrowUp", 80], ["wait", 260], ["key", "ArrowUp", 80], ["wait", 260], ["key", "ArrowUp", 80], ["wait", 260], ["key", "ArrowUp", 80], ["wait", 260], ["key", "x", 80], ["wait", 600], ["key", "x", 80], ["wait", 1600]]
    }
  },
  {
    id: "klotski",
    title: { en: "Slide Cao Cao out of Huarong Pass", zh: "让曹操从华容道脱身" },
    note: {
      en: "The old sliding-block puzzle: the big block has to reach the gap at the bottom. Every level is open, steps are recorded, and eight short lessons teach the moves the masters use. Stuck? One hint, or a whole demo that hands the board back when it ends.",
      zh: "老的滑块谜题：大块要挪到底下的出口。所有关卡都开着，记录步数，还有八节小课讲高手的走法。卡住了，可以看一步提示，或者看整段演示，演完把棋盘还给你。"
    },
    uses: ["lo-game", "touch", "save", "buttons"],
    scene: {
      /* the title picture is the cover; then 横刀立马 (k27, four up from the top of the list, wrapping), played by the
         game's own demo (START, 演示) */
      setup: [["wait", 1200], ["cover"], ["key", "x", 80], ["wait", 700],
        ["key", "ArrowUp", 80], ["wait", 120], ["key", "ArrowUp", 80], ["wait", 120], ["key", "ArrowUp", 80], ["wait", 120], ["key", "ArrowUp", 80], ["wait", 300],
        ["key", "x", 80], ["wait", 1200],
        ["key", "Enter", 80], ["wait", 300], ["key", "ArrowDown", 80], ["key", "ArrowDown", 80], ["key", "ArrowDown", 80], ["key", "x", 80], ["wait", 600]],
      clip: [["wait", 2500], ["still"], ["wait", 2500]]
    }
  },
  {
    id: "photo-puzzle",
    title: { en: "Take a photo, slide it back together", zh: "拍一张照片，再一块块拼回来" },
    note: {
      en: "The handheld's camera takes a four-tone photo and cuts it into tiles. Or pick one of six built-in pictures. Normal mode for a quiet puzzle, arcade mode against the clock, and a solver that shows you how.",
      zh: "用掌机的相机拍一张四色照片，切成滑块。也可以从六张内置图片里挑。普通模式慢慢拼，街机模式和时间赛跑，还有一个会演示解法的帮手。"
    },
    uses: ["camera", "buttons", "save"],
    scene: {
      /* the main screen is the title: the name over a built-in picture that solves itself (the film never uses a camera) */
      setup: [["wait", 1200], ["cover"], ["wait", 300]],
      clip: [["wait", 2400], ["still"], ["wait", 2400]]
    }
  }
];

/* Waiting for a later batch (owner, 2026-11-26). Their text and scenes are ready: move an
   entry up into LOPDA_GALLERY and film it. The page and the tool ignore this list.
   The Japanese and French courses wait here while they are 0.1 trials (filmed already). */
window.LOPDA_GALLERY_NEXT = [
  {
    id: "japanese-travel",
    title: { en: "JP Trip", zh: "日语·旅游篇" },
    note: {
      en: "Trial 0.1.0. Follow a Tokyo trip through greetings, trains, hotels, food, shopping and asking for help, with romaji readings.",
      zh: "0.1.0 试用版。跟着东京之旅学日语，配罗马字注音：问候、坐车、住店、吃饭、购物和求助。"
    },
    uses: ["save", "touch"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["eval", courseTap("__jt", "learn")], ["wait", 250],
        ["eval", courseTap("__jt", "learn")], ["wait", 800], ["eval", courseTap("__jt", "n0")], ["wait", 1100],
        ["eval", courseTap("__jt", "next")], ["wait", 900]],
      clip: [["eval", courseTap("__jt", "next")], ["wait", 1100], ["still"], ["eval", courseTap("__jt", "next")], ["wait", 1500]]
    }
  },
  {
    id: "french-travel",
    title: { en: "FR Trip", zh: "法语·旅游篇" },
    note: {
      en: "Trial 0.1.0. Start with French sounds, then practise at a bakery, café and bistro. The course is still being checked.",
      zh: "0.1.0 试用版。先打发音底子，再去面包店、咖啡馆和小馆练习；课程内容仍在核对。"
    },
    uses: ["save", "touch"],
    scene: {
      setup: [["wait", 1500], ["cover"], ["eval", courseTap("__ft", "learn")], ["wait", 250],
        ["eval", courseTap("__ft", "learn")], ["wait", 800], ["eval", courseTap("__ft", "n0")], ["wait", 1100],
        ["eval", courseTap("__ft", "next")], ["wait", 900]],
      clip: [["eval", courseTap("__ft", "next")], ["wait", 1100], ["still"], ["eval", courseTap("__ft", "next")], ["wait", 1500]]
    }
  },
  {
    id: "vector-dream",
    title: { en: "A 3D renderer written by hand", zh: "手写的三维渲染器" },
    note: {
      en: "No WebGL: every triangle is projected, lit and dithered into four tones by the app's own code. A knot, a flyover across hills at dusk, a crystal. Turn the view, switch to wireframe, or let it tour by itself.",
      zh: "不用 WebGL：每个三角形都由应用自己的代码投影、打光，再抖动成四种颜色。环结、黄昏时飞越山地、一颗晶体。可以转视角、切线框，也可以让它自己巡游。"
    },
    uses: ["lo-3d", "buttons"],
    scene: {
      /* the flyover across the hills (its second scene) is the film and the cover; then the crystal, the knot, the wireframe */
      setup: [["wait", 1500], ["key", "x", 80], ["wait", 1200]],
      clip: [["wait", 1500], ["still"], ["wait", 2600]],
      after: [["key", "x", 80], ["wait", 1500], ["still"], ["key", "x", 80], ["wait", 1500], ["still"], ["key", "z", 80], ["wait", 800], ["still"]]
    }
  },
  {
    id: "paint",
    title: { en: "A 96 x 96 pixel canvas in four tones", zh: "96×96 的四色点阵画板" },
    note: {
      en: "Draw with the pen, fill, undo and redo. Import any picture and it comes in dithered to the four tones; export your drawing as a PNG. Every file in or out goes through the handheld's own dialog.",
      zh: "画笔、填充、撤销、重做。导入任何图片，它会抖动成四种颜色；画好了可以导出 PNG。每一次进出文件，都要经过掌机自己的确认框。"
    },
    uses: ["files", "touch"],
    scene: {
      setup: [["wait", 600], ["tapIn", "#size", 0.5, 0.5], ["wait", 400]],
      clip: [["stroke", "#cv", [[30, 12], [66, 12], [66, 84], [30, 84], [30, 12]], 96], ["stroke", "#cv", [[36, 18], [60, 18], [60, 42], [36, 42], [36, 18]], 96],
        ["stroke", "#cv", [[42, 32], [45, 35], [51, 35], [54, 32]], 96], ["stroke", "#cv", [[35, 60], [47, 60]], 96], ["stroke", "#cv", [[41, 54], [41, 66]], 96], ["still"], ["wait", 600]],
      after: [["cover"]]
    }
  }
];

/* The built-ins: what every handheld comes with, shown in a section of their own after the store's apps (owner,
 * 2026-12-10). They are not installed, so their page opens the handheld itself. Names are the home screen's labels.
 * Their films are cut from tools/launch-video.mjs's clips by tools/gallery-builtins.mjs (the LCD alone):
 *   clip  the launch-video scene    from, len  the part of it, in seconds    cover  the second the cover is taken at
 *   colors  the cover's palette (default 32, enough for the four tones)
 * Icons come from the runtime too, into gallery/builtin-icons.js. */
window.LOPDA_GALLERY_BUILTINS = [
  {
    id: "studio", name: { en: "Tape4", zh: "四轨机" }, src: "runtime/apps/studio.js",
    title: { en: "A four-track tape machine", zh: "一台四轨录音机" },
    note: {
      en: "Drums, bass, chords and melody on four tracks, 64 patterns chained into a song, swing and tape colour, triplets, a mixer, real-time recording and WAV export. On your own AI line it writes a song with you or changes the one you have, and you hear it before you keep it.",
      zh: "鼓、贝斯、和弦、旋律四条轨，64 段串成一首歌，有三连音、摇摆和磁带音色、调音台、实时录音，能导出 WAV。接上自己的 AI 线路，它能和你一起写歌、改歌，先听过再决定要不要。"
    },
    clip: "studio", from: 0, len: 3, cover: 1.5
  },
  {
    id: "darkroom", name: { en: "Camera and Darkroom", zh: "点阵相机和冲洗店" }, src: "runtime/apps/darkroom.js",
    title: { en: "Film you develop once, in colour", zh: "一卷胶卷，只冲洗一次，冲出来是彩色的" },
    note: {
      en: "Load a roll of 8, 12 or 16 frames in one of seven stocks. The viewfinder is four tones and there is no preview. In the darkroom the roll is developed once, in colour, with grain, halation and the odd light leak, then printed as a single, a contact sheet or a film strip.",
      zh: "装一卷 8、12 或 16 张，七种胶片任选。取景器只有四种颜色，拍完不能回看。拿到冲洗店只冲一次，冲出来是彩色的，带颗粒、光晕和偶尔的漏光，可以出单张、接触印相或胶片条。"
    },
    clip: "darkroom", from: 1, len: 7.5, cover: 6, colors: 256
  },
  {
    id: "pet", name: { en: "Pet", zh: "宠物" }, src: "runtime/apps/pet.js",
    title: { en: "A small creature that never dies", zh: "一只养不死的小东西" },
    note: {
      en: "It hatches once and gets a name for life. It eats, plays, sleeps in its bed at night and walks back to the rug in the morning, grows up, and some days comes home with a souvenir for its shelf.",
      zh: "孵出来时起好名字，一辈子不改。吃饭、玩耍，晚上躺进小床，早上走回地毯，慢慢长大，有些日子出门带回一件纪念品放上架子。"
    },
    clip: "pet", from: 0, len: 4, cover: 2
  },
  {
    id: "cardbox", name: { en: "Card Box", zh: "卡片盒" }, src: "runtime/apps/cardbox.js",
    title: { en: "Flashcards in a five-compartment box", zh: "五格的卡片箱，每天背几张" },
    note: {
      en: "Import .apkg decks; pictures come in four tones. Two answers, Forgot and Knew it, and a card moves along the box. Hold a word on a card to look it up. An empty shelf offers a sample travel-English deck.",
      zh: "导入 .apkg 卡组，图片变成四色点阵。只有「忘了」「记得」两个答案，卡片在五个格子里往后挪。长按卡上的字能查词典。书架空着时可以试一盒旅行英语示例卡。"
    },
    clip: "cardbox", from: 1.5, len: 8, cover: 2.6
  },
  {
    id: "reader", name: { en: "Reader", zh: "阅读器" }, src: "runtime/apps/reader.js",
    title: { en: "Books, a dictionary under your finger", zh: "看书，不认识的词按住就查" },
    note: {
      en: "TXT and EPUB books, your own fonts, an e-ink style full refresh. Hold a word to look it up in the built-in English-Chinese dictionary, or quote a passage into Notes. Two public-domain books come with it.",
      zh: "看 TXT 和 EPUB，可以用自己的字体，有墨水屏式的全屏刷新。按住一个词就在内置英汉词典里查，也能把一段摘抄进记事本。自带两本公版书。"
    },
    clip: "reader", from: 0, len: 4.7, cover: 3.5
  },
  {
    id: "theater", name: { en: "Theater", zh: "剧场" }, src: "runtime/apps/theater.js",
    title: { en: "Interactive stories on a four-tone stage", zh: "四色舞台上的互动故事" },
    note: {
      en: "Plays stories written in Ink. A story with pictures gets a stage; one of words alone reads like a book, page by page. Import .ink, compiled .json or a .zip with its pictures and sounds. It keeps your place as you go, with nine more saves. Two samples come with it: Rain Station, and inkle's The Intercept.",
      zh: "演用 Ink 写的故事。带图的上舞台，只有文字的像书一样一页页读。可以导入 .ink、编译好的 .json，或者连图片声音一起打包的 .zip。看到哪里自动记着，另外还有九个存档。自带两个示例：《雨站》，和 inkle 的《截获》。"
    },
    clip: "theater", from: 3.4, len: 11, cover: 11
  },
  {
    id: "tuner", name: { en: "Tuner", zh: "收音机" }, src: "runtime/apps/tuner.js",
    title: { en: "Internet radio on a dial", zh: "拨着刻度盘听网络电台" },
    note: {
      en: "Turn the dial with a finger or the D-pad, with hiss between stations. It keeps playing when you leave it or lock the phone, with lock-screen controls and a sleep timer. Find stations in a public directory, or import a playlist.",
      zh: "手指或十字键拨台，两台之间是沙沙声。离开程序、锁屏都接着响，锁屏上能控制，还有睡眠定时。可以在公开的电台目录里找台，也能导入播放列表。"
    },
    clip: "tuner", from: 0, len: 6.5, cover: 2
  }
];
