/* Lo-PDA website: counts how often a page is opened, and says so at the foot of the page.
 *
 * A page puts this at the end of its body:  <script src="site/count.js" data-page="home"></script>
 * What is sent, all of it: the page's name; the site the visitor came from (its host only, when it is another site);
 * the word after ?from= in our own posts' links; and one of five parts of the world, from the time zone's name. Then, on a
 * press of a link to the handheld, that it was pressed. No cookie, no ID. server/stats/ is the other end and README.md
 * there says it in words. The handheld (runtime/) does not load this file and sends nothing.
 *
 * TO is the only address; empty, nothing is sent anywhere. Only the real site sends: a PR preview, a fork and
 * a local copy show the line and keep what they would have sent in LopdaCount.would, for a look and for the tests.
 * A browser that asks not to be tracked (Global Privacy Control, Do Not Track) is not counted, nor is one whose visitor
 * pressed "Don't count me" (the one thing kept in this browser, and only then). MIT License, see LICENSE.
 */
(function () {
  var TO = "https://lopda.pages.dev/count";
  var me = document.currentScript, page = me.getAttribute("data-page") || "";
  var SITE = "https://nowheremanx.github.io", ROOT = "/lopda/", KEY = "lopda-no-count";
  var T = {
    en: { on: "This site counts how often its pages are opened. No cookies, no ID.", off: "You are not counted here.",
      asked: "Your browser asks not to be tracked, so you are not counted.", what: "What is counted", no: "Don't count me", yes: "Count me again" },
    zh: { on: "这个网站数页面被打开了多少次，不用 cookie，也没有编号。", off: "这里不再数你。",
      asked: "你的浏览器要求不被跟踪，所以这里不数你。", what: "数了什么", no: "别数我", yes: "重新数我" }
  };

  function real() { return location.origin === SITE && location.pathname.indexOf(ROOT) === 0 && location.pathname.indexOf(ROOT + "pr/") !== 0; }
  function asked() { return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1"; }
  function off() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }

  /* five steps are enough to choose when to post and where the counter should live; the zone's name itself stays here */
  function zoneOf(name) {
    if (/^(Asia\/(Shanghai|Urumqi|Chongqing|Harbin|Kashgar)|PRC)$/.test(name)) return "cn";
    var area = String(name || "").split("/")[0];
    return area === "Asia" ? "asia" : area === "Europe" ? "europe" : area === "America" || area === "US" || area === "Canada" ? "america" : "other";
  }
  function hostOf(ref) {
    var m = /^https?:\/\/([^\/:?#@]+)(?::\d+)?(?:[\/?#]|$)/i.exec(ref || ""), h = m ? m[1].toLowerCase() : "";
    return h && h !== location.hostname && /^(?=.{3,60}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? h : "";
  }
  function tagOf(search) {
    var m = /[?&]from=([a-z0-9][a-z0-9-]{0,19})(?:&|$)/.exec(search || "");
    return m ? m[1] : "";
  }

  var would = [];
  function send(o) {
    if (asked() || off() || navigator.webdriver && real()) return;
    if (!TO || !real()) { would.push(o); return; }
    try {
      fetch(TO, { method: "POST", mode: "no-cors", credentials: "omit", referrerPolicy: "strict-origin", keepalive: true,
        headers: { "Content-Type": "text/plain" }, body: JSON.stringify(o) }).catch(function () {});
    } catch (e) {}
  }

  var view = { v: 1, what: "view", page: page }, tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
  var from = hostOf(document.referrer), tag = tagOf(location.search);
  if (from) view.from = from;
  if (tag) view.tag = tag;
  view.zone = zoneOf(tz);
  send(view);

  /* the way into the handheld: any link to runtime/, whichever page and button */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (a && a.origin === location.origin && /\/runtime\/$/.test(a.pathname)) send({ v: 1, what: "open", page: page });
  }, true);

  /* the line at the foot */
  var foot = document.querySelector("footer");
  if (!foot) { foot = document.createElement("footer"); foot.className = "count-foot"; document.body.appendChild(foot); }
  var p = document.createElement("p"), text = document.createElement("span"), link = document.createElement("a"), b = document.createElement("button");
  p.className = "count-line"; b.type = "button";
  link.href = "https://github.com/nowheremanx/lopda/blob/main/server/stats/README.md";
  p.appendChild(text); p.appendChild(link); p.appendChild(b); foot.appendChild(p);
  function draw() {
    var t = T[window.LopdaSite && window.LopdaSite.lang === "zh" ? "zh" : "en"];
    text.textContent = asked() ? t.asked : off() ? t.off : t.on;
    link.textContent = t.what;
    b.textContent = off() ? t.yes : t.no; b.hidden = asked();
  }
  b.addEventListener("click", function () {
    try { if (off()) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "1"); } catch (e) {}
    draw();
  });
  draw();
  if (window.LopdaSite) window.LopdaSite.onLang(draw);

  window.LopdaCount = { would: would, zoneOf: zoneOf, hostOf: hostOf, tagOf: tagOf };
})();
