/* GET /api/weeks: the board's numbers. Only with the key (the secret VIEW_KEY), until PUBLIC is set to "1".
   Small numbers are already left out here (rules.js shown), so they never leave the server. MIT License, see LICENSE. */
import { summary, dayOf, weekOf, addDays } from "../../src/rules.js";
import { read } from "../../src/store.js";

const WEEKS = 8;
const json = (o, status) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/* compares digests, so the time it takes says nothing about the key */
async function same(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export async function onRequestGet({ request, env }) {
  if (env.PUBLIC !== "1") {
    const got = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    /* no key set means nobody gets in, not everybody */
    if (!env.VIEW_KEY || !got || !(await same(got, env.VIEW_KEY))) return json({ error: "key" }, 401);
  }
  const today = dayOf(Date.now());
  try { return json(summary(await read(env.DB, addDays(weekOf(today), -7 * (WEEKS - 1))), today, WEEKS), 200); }
  catch { return json({ error: "database" }, 503); }
}
