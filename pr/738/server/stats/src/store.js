/* Lo-PDA page counts: the one table, in a Cloudflare D1 database bound as DB. MIT License, see LICENSE. */
import { HOSTS_A_DAY } from "./rules.js";

const TABLE = "CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, key)) WITHOUT ROWID";
const ADD = "INSERT INTO counts (day, key, n) VALUES (?1, ?2, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1";
const HOSTS = "SELECT COUNT(*) AS c, SUM(key = ?2) AS known FROM counts WHERE day = ?1 AND key >= 'from:' AND key < 'from;'";

const made = new WeakSet();   /* the table is made on a database's first use, so setting up needs no SQL by hand */
async function ready(db) {
  if (made.has(db)) return;
  await db.prepare(TABLE).run();
  made.add(db);
}

export async function add(db, day, keys) {
  await ready(db);
  const host = keys.find((k) => k.startsWith("from:"));
  if (host) {
    const r = await db.prepare(HOSTS).bind(day, host).first();
    if (r && r.c >= HOSTS_A_DAY && !r.known) keys = keys.map((k) => (k === host ? "from:other" : k));
  }
  await db.batch(keys.map((k) => db.prepare(ADD).bind(day, k)));
}

export async function read(db, fromDay) {
  await ready(db);
  const r = await db.prepare("SELECT day, key, n FROM counts WHERE day >= ?1").bind(fromDay).all();
  return r.results;
}
