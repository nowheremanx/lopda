/*
 * Lo-PDA runtime: the theater's (剧场) story runner. Drives an inkjs Story (runtime/vendor/inkjs, MIT) one step at a time
 * and keeps what is on stage, so the view (apps/theater.js) only draws. No DOM, no storage: the tests run it with the
 * real engine. docs/design/theater.md sections 3-5.
 *
 *   var run = LopdaTheaterPlay.runner(story, {cast})     story: an inkjs Story; cast: {name: true} names with a picture
 *   run.next() -> {type: "line", who, runs, sms, image, tags, end}
 *               | {type: "choices", list: [{i, text, runs, off}]}
 *               | {type: "end", title}
 *   run.choose(i)           pick a choice (its index in the engine's list); then next() again
 *   run.stage               {bg, image, figs: [{who, at, dim, slide}], music: {src|mood}, ambience: {name, level}, weather,
 *                            fade: "out"|"in"|null, chapter: {title, sub}|null, sfx: [..] for this step, clear}
 *   run.save() -> {v: 1, state, stage, cur, log}      run.load(saved)      run.log: the last lines, for the backlog
 *   LopdaTheaterPlay.reduce(stage, tag) -> stage       one parsed tag (runtime/inktags.js) applied to a stage
 *   LopdaTheaterPlay.layout(report) -> "stage" | "book" a story with backgrounds or figures plays on the stage
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  var LOG_MAX = 60;

  function blank() {
    return { bg: null, image: null, figs: [], music: null, ambience: null, weather: null, fade: null, chapter: null };
  }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function figAt(st, who) { for (var i = 0; i < st.figs.length; i++) if (st.figs[i].who === who) return i; return -1; }

  /* one tag applied to the stage; transient things (sounds, a chapter card, a fade) come back on the step, not the stage */
  function reduce(st, t, step) {
    step = step || {};
    switch (t.kind) {
      case "bg": st.bg = t.src; st.image = null; if (t.src) st.fade = st.fade === "out" ? "in" : st.fade; break;
      case "image": st.image = t.src; break;
      case "show": {
        var at = figAt(st, t.who), f = { who: t.who, at: t.at || "center", dim: false, slide: !!t.slide };
        /* one figure to a place: whoever stood there steps off */
        for (var i = st.figs.length - 1; i >= 0; i--) if (i !== at && st.figs[i].at === f.at) st.figs.splice(i, 1);
        at = figAt(st, t.who);
        if (at >= 0) st.figs[at] = f; else st.figs.push(f);
        break;
      }
      case "hide":
        if (t.who == null) st.figs = [];
        else {
          var h = figAt(st, t.who);
          /* "hide: left" with nobody called left: whoever stands there */
          if (h < 0 && /^(left|center|right)$/.test(t.who)) for (var q = 0; q < st.figs.length; q++) if (st.figs[q].at === t.who) h = q;
          if (h >= 0) { if (t.slide) (step.gone = step.gone || []).push(st.figs[h]); st.figs.splice(h, 1); }
        }
        break;
      case "dim": { var d = figAt(st, t.who); if (d >= 0) st.figs[d].dim = true; break; }
      case "fade": st.fade = /out$/.test(t.mode) ? "out" : "in"; step.fade = t.mode; break;
      case "music": st.music = t.src || t.mood ? { src: t.src || null, mood: t.mood || null } : null; break;
      case "sfx": (step.sfx = step.sfx || []).push({ name: t.name, src: t.src }); break;
      case "ambience": st.ambience = t.name ? { name: t.name, level: t.level } : null; break;
      case "weather": st.weather = t.name ? { name: t.name, level: t.level } : null; break;
      case "chapter": step.chapter = { title: t.title, sub: t.sub }; break;
      case "clear": step.clear = true; st.image = null; break;
      case "restart": step.restart = true; break;
      case "end": step.end = t.title; break;
      case "sms": step.sms = t.who === undefined ? true : (t.who || true); break;
      case "speaker": step.who = t.who; break;
      default: break;
    }
    return st;
  }

  /* a story with backgrounds or figures plays on the stage; one with words (and maybe pictures between them) as a page */
  function layout(report) {
    var t = (report && report.tags) || {};
    return t.bg || t.show ? "stage" : "book";
  }

  function runner(story) {
    var T = root.LopdaInkTags;
    /* an EXTERNAL with an Ink function of the same name runs that function: nothing outside the story is ever bound */
    story.allowExternalFunctionFallbacks = true;
    var self = { stage: blank(), log: [], cur: null, ended: null };

    function tagsOf(list) { var out = []; for (var i = 0; i < (list || []).length; i++) out.push(T.parse(list[i])); return out; }
    function pushLog(e) { self.log.push(e); if (self.log.length > LOG_MAX) self.log.splice(0, self.log.length - LOG_MAX); }

    function choices() {
      var cs = story.currentChoices, list = [];
      for (var i = 0; i < cs.length; i++) {
        var tg = tagsOf(cs[i].tags), off = false;
        for (var k = 0; k < tg.length; k++) if (tg[k].kind === "unclickable") off = true;
        list.push({ i: cs[i].index != null ? cs[i].index : i, text: T.plain(cs[i].text), runs: T.runs(cs[i].text), off: off });
      }
      return { type: "choices", list: list };
    }

    self.next = function () {
      for (var guard = 0; guard < 2000; guard++) {
        if (story.canContinue) {
          var text = story.Continue();
          var step = {};
          var tg = tagsOf(story.currentTags);
          for (var i = 0; i < tg.length; i++) reduce(self.stage, tg[i], step);
          if (step.restart) { story.ResetState(); self.stage = blank(); self.log = []; continue; }
          if (step.end) self.ended = step.end;
          var body = String(text).replace(/\s+$/, "");
          if (!body.replace(/\s+/g, "")) {
            /* a line of nothing but tags: its effects stay on the stage, and the next line shows them */
            if (step.chapter || step.clear || step.sfx || step.fade || step.gone) { self.pending = merge(self.pending, step); }
            continue;
          }
          step = merge(self.pending, step); self.pending = null;
          var sp = T.speaker(body), who = step.who !== undefined ? step.who : sp.who, words = step.who !== undefined ? body : sp.text;
          /* "# sms: 妈": a text from 妈, unless the line names its own speaker */
          if (!who && step.who === undefined && typeof step.sms === "string") who = step.sms;
          var line = { type: "line", who: who || null, text: T.plain(words), runs: T.runs(words), sms: step.sms || null,
            image: self.stage.image, chapter: step.chapter || null, fade: step.fade || null, sfx: step.sfx || null,
            clear: !!step.clear, gone: step.gone || null, end: step.end || null };
          pushLog({ who: line.who, text: line.text });
          self.cur = { type: "line", who: line.who, text: words, sms: line.sms };
          return line;
        }
        if (story.currentChoices.length) {
          var c = choices();
          if (self.pending) { c.pending = self.pending; self.pending = null; }
          self.cur = { type: "choices" };
          return c;
        }
        self.cur = { type: "end" };
        return { type: "end", title: self.ended || null };
      }
      throw new Error("theater: the story did not stop");
    };
    function merge(a, b) {
      if (!a) return b; if (!b) return a;
      var o = {}, k;
      for (k in a) o[k] = a[k];
      for (k in b) {
        if ((k === "sfx" || k === "gone") && o[k]) o[k] = o[k].concat(b[k]);
        else o[k] = b[k];
      }
      return o;
    }

    self.choose = function (i) {
      var list = story.currentChoices, picked = null;
      for (var k = 0; k < list.length; k++) if ((list[k].index != null ? list[k].index : k) === i) picked = list[k];
      if (!picked) throw new Error("theater: no such choice");
      pushLog({ who: null, text: "> " + T.plain(picked.text), choice: true });
      story.ChooseChoiceIndex(i);
    };

    self.save = function () {
      return { v: 1, state: story.state.toJson(), stage: copy(self.stage), cur: copy(self.cur), log: copy(self.log.slice(-30)), ended: self.ended };
    };
    self.load = function (s) {
      story.state.LoadJson(s.state);
      self.stage = s.stage ? copy(s.stage) : blank();
      self.log = s.log ? copy(s.log) : [];
      self.cur = s.cur ? copy(s.cur) : null;
      self.ended = s.ended || null;
      self.pending = null;
      /* what was on screen when it was saved: the same line again, or the same choices */
      if (self.cur && self.cur.type === "line") {
        var sp = { type: "line", who: self.cur.who, text: T.plain(self.cur.text), runs: T.runs(self.cur.text), sms: self.cur.sms || null,
          image: self.stage.image, chapter: null, fade: null, sfx: null, clear: false, gone: null, end: null };
        return sp;
      }
      return self.next();
    };
    self.restart = function () { story.ResetState(); self.stage = blank(); self.log = []; self.cur = null; self.ended = null; self.pending = null; };
    return self;
  }

  root.LopdaTheaterPlay = { runner: runner, reduce: reduce, layout: layout, blank: blank };
})(typeof self !== "undefined" ? self : this);
