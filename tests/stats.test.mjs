// The website's page counts: site/count.js in a fake page, the endpoint in server/stats/ over a real SQLite table, and the
// promises around them (README, the real site only, nothing from the handheld).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, read } from "./helpers.mjs";
import * as rules from "../server/stats/src/rules.js";
import { onRequestPost } from "../server/stats/functions/count.js";
import { onRequestGet } from "../server/stats/functions/api/weeks.js";

const SITE = "https://nowheremanx.github.io";
const sqlite = await import("node:sqlite").catch(() => null);

/* what the code uses of Cloudflare's D1, over node:sqlite */
function d1() {
  const db = new sqlite.DatabaseSync(":memory:");
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    run: async () => db.prepare(sql).run(...args),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args).map((r) => ({ ...r })) }),
    now: () => db.prepare(sql).run(...args)
  });
  return { prepare: (sql) => prepare(sql), batch: async (list) => { db.exec("BEGIN"); list.forEach((s) => s.now()); db.exec("COMMIT"); }, raw: db };
}
const post = (body, head = {}) => new Request("https://count.example/count", { method: "POST", headers: { Origin: SITE, ...head }, body: typeof body === "string" ? body : JSON.stringify(body) });
const get = (head = {}) => new Request("https://count.example/api/weeks", { headers: head });
const VIEW = { v: 1, what: "view", page: "home", from: "www.v2ex.com", tag: "v2ex-0102", zone: "cn" };

test("a report is taken only exactly as agreed", () => {
  const ok = (o) => rules.parse(JSON.stringify(o));
  assert.deepEqual(ok(VIEW), { what: "view", page: "home", from: "v2ex.com", tag: "v2ex-0102", zone: "cn" });
  assert.deepEqual(ok({ v: 1, what: "open", page: "gallery" }), { what: "open", page: "gallery", from: "", tag: "", zone: "" });
  for (const bad of [{ ...VIEW, v: 2 }, { ...VIEW, what: "click" }, { ...VIEW, page: "admin" }, { ...VIEW, id: "x" }, { ...VIEW, from: "https://a.com/x?token=1" },
    { ...VIEW, from: "a b" }, { ...VIEW, from: 5 }, { ...VIEW, tag: "Wu Hao" }, { ...VIEW, zone: "Asia/Shanghai" }, { ...VIEW, page: "constructor" }, [VIEW], null, 1]) {
    assert.equal(ok(bad), null, JSON.stringify(bad));
  }
  for (const bad of ["", "{", "x".repeat(rules.MAX_BODY + 1), undefined]) assert.equal(rules.parse(bad), null);
});

test("one visit becomes separate +1s, and a press of Open only its own", () => {
  assert.deepEqual(rules.keysOf(rules.parse(JSON.stringify(VIEW))), ["view:home", "from:v2ex.com", "tag:v2ex-0102", "zone:cn"]);
  assert.deepEqual(rules.keysOf(rules.parse(JSON.stringify({ ...VIEW, what: "open" }))), ["open:home"]);
});

test("small numbers are never named, nor left to be worked out from the total", () => {
  assert.deepEqual(rules.shown({ a: 40, b: 5, c: 4, d: 3 }), { rows: [["a", 40], ["b", 5]], few: { names: 2, n: 7 } });
  assert.deepEqual(rules.shown({ a: 40, b: 6, c: 1 }), { rows: [["a", 40]], few: { names: 2, n: 7 } }, "one small count takes the next one with it");
  assert.deepEqual(rules.shown({ a: 2, b: 1 }), { rows: [], few: { names: 2, n: null } });
  assert.deepEqual(rules.shown({ a: 9 }), { rows: [["a", 9]], few: null });
  assert.deepEqual(rules.shown({}), { rows: [], few: null });
});

test("weeks start on Monday, over a new year too", () => {
  assert.equal(rules.weekOf("2026-12-28"), "2026-12-28");
  assert.equal(rules.weekOf("2027-01-03"), "2026-12-28");
  assert.equal(rules.weekOf("2027-01-04"), "2027-01-04");
  const s = rules.summary([{ day: "2026-12-27", key: "view:home", n: 7 }, { day: "2027-01-01", key: "view:home", n: 9 }, { day: "2027-01-01", key: "open:home", n: 6 }, { day: "2020-01-01", key: "view:home", n: 99 }, { day: "2027-01-01", key: "junk", n: 1 }], "2027-01-02", 2);
  assert.deepEqual(s.weeks.map((w) => [w.week, w.end, w.running, w.views, w.opens]), [["2026-12-21", "2026-12-27", false, 7, 0], ["2026-12-28", "2027-01-03", true, 9, 6]]);
});

test("the endpoint counts, keeps only totals, and turns the rest away", { skip: !sqlite && "node:sqlite is not in this Node" }, async () => {
  const DB = d1(), env = { DB, VIEW_KEY: "a long key" };
  for (let i = 0; i < 6; i++) assert.equal((await onRequestPost({ request: post(VIEW, { "CF-Connecting-IP": "203.0.113.9", "User-Agent": "UA-MARK" }), env })).status, 204);
  assert.equal((await onRequestPost({ request: post({ v: 1, what: "open", page: "home" }), env })).status, 204);
  assert.equal((await onRequestPost({ request: post(VIEW, { Origin: "https://someone.github.io" }), env })).status, 403);
  assert.equal((await onRequestPost({ request: post({ ...VIEW, extra: 1 }), env })).status, 400);
  assert.equal((await onRequestPost({ request: post(VIEW), env: {} })).status, 503, "no database: says so, throws nothing");
  const rows = DB.raw.prepare("SELECT * FROM counts ORDER BY key").all().map((r) => [r.key, r.n]);
  assert.deepEqual(rows, [["from:v2ex.com", 6], ["open:home", 1], ["tag:v2ex-0102", 6], ["view:home", 6], ["zone:cn", 6]]);
  assert.deepEqual(DB.raw.prepare("SELECT name FROM pragma_table_info('counts')").all().map((r) => r.name), ["day", "key", "n"]);
  assert.doesNotMatch(JSON.stringify(DB.raw.prepare("SELECT * FROM counts").all()), /203\.0\.113|UA-MARK|:\d\d/, "no address, no browser, no time of day");

  assert.equal((await onRequestGet({ request: get(), env })).status, 401);
  assert.equal((await onRequestGet({ request: get({ Authorization: "Bearer wrong" }), env })).status, 401);
  assert.equal((await onRequestGet({ request: get({ Authorization: "Bearer " }), env: { DB } })).status, 401, "no key set lets nobody in");
  const r = await onRequestGet({ request: get({ Authorization: "Bearer a long key" }), env }), d = await r.json();
  assert.equal(r.status, 200); assert.equal(r.headers.get("Cache-Control"), "no-store");
  const w = d.weeks[d.weeks.length - 1];
  assert.deepEqual([w.views, w.opens, w.from.rows], [6, 1, [["v2ex.com", 6]]]);
  assert.equal((await onRequestGet({ request: get(), env: { DB, PUBLIC: "1" } })).status, 200);
});

test("made-up hosts cannot fill the table", { skip: !sqlite && "node:sqlite is not in this Node" }, async () => {
  const DB = d1(), env = { DB };
  for (let i = 0; i < rules.HOSTS_A_DAY + 20; i++) await onRequestPost({ request: post({ ...VIEW, from: `h${i}.example.com` }), env });
  await onRequestPost({ request: post({ ...VIEW, from: "h3.example.com" }), env });
  const n = (k) => (DB.raw.prepare("SELECT n FROM counts WHERE key = ?").get(k) || {}).n;
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS c FROM counts WHERE key LIKE 'from:%'").get().c, rules.HOSTS_A_DAY + 1);
  assert.equal(n("from:other"), 20); assert.equal(n("from:h3.example.com"), 2, "a known one still counts");
});

/* site/count.js in a fake page; to replaces the empty address */
function page({ url = SITE + "/lopda/", ref = "", to = "https://count.example/count", nav = {}, store = {}, lang = "en" } = {}) {
  const sent = [], on = {}, u = new URL(url);
  const node = () => ({ children: [], attrs: {}, set href(v) { this.h = v; }, appendChild(c) { this.children.push(c); }, addEventListener(k, f) { this["on" + k] = f; } });
  const foot = node();
  const ctx = {
    document: { currentScript: { getAttribute: () => "home" }, referrer: ref, querySelector: () => foot, createElement: node, body: node(), addEventListener: (k, f) => { on[k] = f; } },
    location: { origin: u.origin, pathname: u.pathname, search: u.search, hostname: u.hostname },
    navigator: nav, LopdaSite: { lang, onLang() {} }, Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: "Asia/Shanghai" }) }) },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    fetch: (to, o) => { sent.push([to, o]); return Promise.resolve(); }
  };
  ctx.window = ctx;
  vm.runInNewContext(read("site/count.js").replace(/var TO = "[^"]*";/, `var TO = ${JSON.stringify(to)};`), ctx);
  const line = foot.children[0];
  return { sent, bodies: sent.map((s) => JSON.parse(s[1].body)), would: JSON.parse(JSON.stringify(ctx.LopdaCount.would)), C: ctx.LopdaCount, store, text: () => line.children[0].textContent, button: line.children[2],
    click: (href) => { const a = new URL(href, url); on.click({ target: { closest: () => ({ origin: a.origin, pathname: a.pathname }) } }); return sent.map((s) => JSON.parse(s[1].body)); } };
}

test("a page sends exactly the agreed fields, and the endpoint takes them", () => {
  const p = page({ url: SITE + "/lopda/?from=v2ex-0102", ref: "https://www.v2ex.com/t/1?p=2" });
  assert.deepEqual(p.bodies, [{ v: 1, what: "view", page: "home", from: "www.v2ex.com", tag: "v2ex-0102", zone: "cn" }]);
  assert.ok(rules.parse(p.sent[0][1].body));
  const o = p.sent[0][1];
  assert.deepEqual([o.credentials, o.mode, o.referrerPolicy], ["omit", "no-cors", "strict-origin"]);
  assert.equal(p.click("gallery/").length, 1);
  assert.deepEqual(p.click("runtime/?app=werewolf")[1], { v: 1, what: "open", page: "home" }, "which app is not said");
});

test("the referrer is a host at most, and our own pages are not one", () => {
  const { C } = page();
  assert.equal(C.hostOf("https://user:pw@mail.example.com/inbox?q=secret"), "");
  assert.equal(C.hostOf("https://www.4d4y.com:443/forum/viewthread.php?tid=3480857"), "www.4d4y.com");
  assert.equal(C.hostOf(SITE + "/lopda/gallery/"), ""); assert.equal(C.hostOf("android-app://com.x"), ""); assert.equal(C.hostOf(""), "");
  assert.deepEqual(["Asia/Shanghai", "Asia/Tokyo", "Europe/Paris", "America/New_York", "US/Pacific", "Australia/Perth", "UTC", undefined].map(C.zoneOf), ["cn", "asia", "europe", "america", "america", "other", "other", "other"]);
  assert.equal(C.tagOf("?from=Wu+Hao"), ""); assert.equal(C.tagOf("?x=1&from=hn&y"), "hn");
});

test("nothing is sent without an address, from a preview, a fork or localhost, or for a browser that asked", () => {
  for (const o of [{ to: "" }, { url: SITE + "/lopda/pr/12/" }, { url: "https://someone.github.io/lopda/" }, { url: "http://localhost:8086/" }]) {
    const p = page(o); assert.equal(p.sent.length, 0, JSON.stringify(o)); assert.equal(p.would.length, 1);
  }
  for (const nav of [{ globalPrivacyControl: true }, { doNotTrack: "1" }]) {
    const p = page({ nav }); assert.equal(p.sent.length + p.would.length, 0); assert.match(p.text(), /not counted/); assert.equal(p.button.hidden, true);
  }
});

test("Don't count me holds until it is taken back, and leaves nothing behind", () => {
  const store = {}, p = page({ store, lang: "zh" });
  assert.deepEqual(store, {}, "nothing is kept in the browser before a press");
  p.button.onclick(); assert.deepEqual(store, { "lopda-no-count": "1" });
  assert.equal(p.click("runtime/").length, 1, "the press of Open after it is not sent");
  const again = page({ store }); assert.equal(again.sent.length, 0);
  again.button.onclick(); assert.deepEqual(store, {});
});

test("every page of the site has the line, with a name the endpoint knows", () => {
  const files = { home: "index.html", gallery: "gallery/index.html", events: "events/index.html", special: "special/index.html", courier: "special/courier/index.html", "floor-market": "special/floor-market/index.html" };
  assert.deepEqual(Object.keys(files), rules.PAGES);
  for (const [id, f] of Object.entries(files)) assert.match(read(f), new RegExp(`site/count\\.js" data-page="${id}"`), f);
});

test("the handheld loads no counter and knows no address of one", () => {
  const walk = (d) => readdirSync(join(ROOT, d)).flatMap((n) => (n === "vendor" ? [] : statSync(join(ROOT, d, n)).isDirectory() ? walk(d + "/" + n) : [d + "/" + n]));
  const TO = /var TO = "([^"]*)"/.exec(read("site/count.js"))[1];
  for (const f of walk("runtime").filter((n) => /\.(js|html)$/.test(n))) {
    const s = read(f); assert.doesNotMatch(s, /site\/count\.js/, f); if (TO) assert.ok(!s.includes(new URL(TO).host), f);
  }
  if (TO) assert.match(TO, /^https:\/\/[a-z0-9.-]+\/count$/);
});

test("the words the project says about counting stay true", () => {
  assert.doesNotMatch(read("README.md"), /no tracking|no analytics/i);
  assert.doesNotMatch(read("README.zh.md"), /没有广告，没有统计/);
  assert.doesNotMatch(read("index.html"), /there is no analytics/);
  const doc = read("server/stats/README.md");
  for (const f of ["what", "page", "from", "tag", "zone"]) assert.ok(doc.includes("`" + f + "`"), `server/stats/README.md names ${f}`);
});
