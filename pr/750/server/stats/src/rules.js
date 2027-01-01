/*
 * Lo-PDA page counts: the rules, without a server or a database. Pure functions; tests/stats.test.mjs runs them.
 *
 * One request says one thing: "this page was opened" or "somebody pressed Open Lo-PDA here". It becomes a few separate
 * +1s in a table of (day, key, n) and is then gone: nothing keeps two facts about one visit together, so the table cannot
 * say "the visitor from V2EX was in Europe". No IP address, no User-Agent and no time of day is read or stored.
 * What a page may send is this list, and server/stats/README.md says it in words: change one, change the other.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
export const PAGES = ["home", "gallery", "events", "special", "courier", "floor-market"];
/* five steps, worked out on the page from the time zone's name (site/count.js zoneOf) */
export const ZONES = ["cn", "asia", "europe", "america", "other"];
/* below this many in a week a number is not shown, only "fewer than" */
export const FEW = 5;
/* new addresses a day, so a stranger cannot fill the table with made-up ones */
export const HOSTS_A_DAY = 200;
export const MAX_BODY = 1000;

const HOST = /^(?=.{3,60}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const TAG = /^[a-z0-9][a-z0-9-]{0,19}$/;
const FIELDS = ["v", "what", "page", "from", "tag", "zone"];

/* the body as sent -> {what, page, from, tag, zone}, or null when anything about it is not as agreed */
export function parse(text) {
  let o;
  if (typeof text !== "string" || !text || text.length > MAX_BODY) return null;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o) || o.v !== 1) return null;
  if (Object.keys(o).some((k) => !FIELDS.includes(k))) return null;
  if ((o.what !== "view" && o.what !== "open") || !PAGES.includes(o.page)) return null;
  const from = o.from === undefined ? "" : o.from, tag = o.tag === undefined ? "" : o.tag;
  if (typeof from !== "string" || (from && !HOST.test(from))) return null;
  if (typeof tag !== "string" || (tag && !TAG.test(tag))) return null;
  if (o.zone !== undefined && !ZONES.includes(o.zone)) return null;
  return { what: o.what, page: o.page, from: from.replace(/^www\./, ""), tag, zone: o.zone || "" };
}

/* the keys a report adds one to. A press of Open adds one key only: the rest was said when the page was opened */
export function keysOf(r) {
  if (r.what === "open") return ["open:" + r.page];
  const out = ["view:" + r.page];
  if (r.from) out.push("from:" + r.from);
  if (r.tag) out.push("tag:" + r.tag);
  if (r.zone) out.push("zone:" + r.zone);
  return out;
}

/* ---------- days and weeks, all in UTC; a week starts on Monday ---------- */
const DAY = 86400000;
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export function weekOf(day) {
  const t = Date.parse(day + "T00:00:00Z"), back = (new Date(t).getUTCDay() + 6) % 7;
  return dayOf(t - back * DAY);
}
export const addDays = (day, n) => dayOf(Date.parse(day + "T00:00:00Z") + n * DAY);

/* a group of counts, largest first; the small ones are added up into one line that names none of them. That line is a
   small number itself when there are few of them, and could be worked out from the total anyway, so the smallest named
   ones join it until it is not. When the whole group is small, n is null: "fewer than FEW". */
export function shown(map) {
  const all = Object.keys(map).filter((k) => map[k] > 0).map((k) => [k, map[k]]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const rows = all.filter((r) => r[1] >= FEW), small = all.slice(rows.length);
  let n = small.reduce((t, r) => t + r[1], 0), names = small.length;
  while (names && n < FEW && rows.length) { n += rows.pop()[1]; names++; }
  return { rows, few: names ? { names, n: n >= FEW ? n : null } : null };
}

/* rows of {day, key, n} -> what the board shows: this many whole weeks, oldest first, the running week last */
export function summary(rows, today, weeks) {
  const last = weekOf(today), list = [];
  for (let i = weeks - 1; i >= 0; i--) list.push(addDays(last, -7 * i));
  const raw = {};
  list.forEach((w) => { raw[w] = { view: {}, open: {}, from: {}, tag: {}, zone: {} }; });
  rows.forEach((r) => {
    const w = raw[weekOf(r.day)], at = r.key.indexOf(":"), kind = r.key.slice(0, at), name = r.key.slice(at + 1);
    if (!w || !Object.prototype.hasOwnProperty.call(w, kind)) return;
    w[kind][name] = (w[kind][name] || 0) + r.n;
  });
  const sum = (m) => Object.keys(m).reduce((t, k) => t + m[k], 0);
  return {
    v: 1, few: FEW, today,
    weeks: list.map((w) => ({
      week: w, end: addDays(w, 6), running: w === last,
      views: sum(raw[w].view), opens: sum(raw[w].open),
      pages: shown(raw[w].view), openedFrom: shown(raw[w].open), from: shown(raw[w].from), tags: shown(raw[w].tag), zones: shown(raw[w].zone)
    }))
  };
}
