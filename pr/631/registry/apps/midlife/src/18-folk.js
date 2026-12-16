/* 中年修炼手册 / MidLife: people from the forum. These are the Night Market's forum people who ticked "happy to be an
   NPC in other Lo-PDA apps too" (npc: true), copied from registry/apps/night-market/src/18-crowd.js without their
   stall. Nobody without that tick is here. Anyone who asks to be taken out of the Night Market comes out of this
   list too (a test checks that every one here is still there, with the tick). They come by in 不解释 and are named
   in the credits; passers-by drawn from seeds come between them. MIT License. */
ML.FORUM = [
  {"v": 1, "id": "yxqs", "look": "N1-21CJ8T40AG489A", "lines": ["醉后不知天在水", "满船清梦压星河"], "npc": true, "k": "4379"},
  {"v": 1, "id": "foolray", "look": "N1-364T4T2DDHJMB9", "lines": [], "npc": true, "k": "5923"},
  {"v": 1, "id": "Jeyha", "look": "N1-B7085JT35M06AT", "lines": ["爱与和平", "冷静……慢点……", "嘘……"], "npc": true, "k": "7294"},
  {"v": 1, "id": "qironghua", "look": "N1-1H4AMMA22HG6ET", "lines": ["慢慢来，比较快！"], "npc": true, "k": "7b15"},
  {"v": 1, "id": "wang3756", "look": "N1-SKHR2G03KHEM3B", "lines": ["想起了小学门口的糖稀摊", "故乡八十年代的牛肉拉面", "妈妈做的红焖羊肉太香了"], "npc": true, "k": "c808"},
  {"v": 1, "id": "admin01", "look": "N1-32CJ80000GB46Z", "lines": ["来自地板带着爱"], "npc": true, "k": "da74"},
  {"v": 1, "id": "zerofire", "look": "N1-41ES5G971HW79V", "lines": ["我还是想你和你和你", "天啦噜", "笑不活了"], "npc": true, "k": "8f44"},
  {"v": 1, "id": "Bo0o", "look": "N1-2050GG62G62YSG", "lines": ["无尘贴膜", "自助体验，包贴包会", "bo0o"], "npc": true, "k": "c519"},
  {"v": 1, "id": "huojianyjy", "look": "N1-A106A0CS69FE41", "lines": ["糖葫芦先生", "恭喜发财", "吉祥如意"], "npc": true, "k": "2fa7"},
  {"v": 1, "id": "foreverkeo", "look": "N1-9QAE166AP872YN", "lines": ["这位小伙，您面有凶相", "过来我和你聊聊", "保你逢凶化吉"], "npc": true, "k": "4268"},
  {"v": 1, "id": "iamark", "look": "N1-M024RRB8FMJ176", "lines": ["好了好了", "坏了坏了", "这下好了"], "npc": true, "k": "c96e"},
  {"v": 1, "id": "zhukerberg", "look": "N1-234894T4N50GE3", "lines": ["天地玄黄，宇宙洪荒", "弹得个天雷滚滚", "弹得个琴声朗朗"], "npc": true, "k": "bc72"}
];
(function () {
  var list = null, pics = {};
  /* the forum people who pass the engine's check, in list order */
  ML.folk = function () {
    if (list) return list;
    list = [];
    ML.FORUM.forEach(function (e) {
      var r = NMPeople.checkEntry(e);
      if (!r.err && r.npc) list.push({ id: r.entry.id, look: r.look, lines: r.entry.lines, forum: true });
    });
    return list;
  };
  /* visitor n of a round: two forum people, then a passer-by from a seed, and so on; seed picks where to start */
  ML.visitor = function (n, seed) {
    var f = ML.folk();
    if (f.length && n % 3 !== 2) return f[(seed + n - Math.floor(n / 3)) % f.length];
    return { id: "", look: NMPeople.seeded(seed * 31 + n + 1), lines: [], forum: false, seed: seed * 31 + n + 1 };
  };
  /* a visitor's picture, with a mood laid over the face like your own */
  ML.folkPic = function (p, size, dir, frame, mood) {
    var key = (p.forum ? "f" + p.id : "s" + p.seed) + size + dir + "." + (frame | 0) + "." + (mood || "calm");
    if (!pics[key]) {
      var l = {}, m = ML.MOODS[mood || "calm"] || {}, k;
      for (k in p.look) l[k] = p.look[k];
      for (k in m) l[k] = m[k];
      pics[key] = NMPeople.render(l, { size: size, dir: dir | 0, frame: frame | 0 });
    }
    return pics[key];
  };
})();
