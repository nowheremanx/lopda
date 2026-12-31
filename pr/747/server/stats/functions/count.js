/* POST /count: one page opened, or one press of Open Lo-PDA. The answer is always empty and never says more than the
   status. The IP address (CF-Connecting-IP), the User-Agent and cookies are not read, and nothing is logged.
   MIT License, see LICENSE. */
import { parse, keysOf, dayOf, MAX_BODY } from "../src/rules.js";
import { add } from "../src/store.js";

const SITE = "https://nowheremanx.github.io";

export async function onRequestPost({ request, env }) {
  /* a fork's site and a test page do not count here; anyone with curl still can, which no public counter can stop */
  if (request.headers.get("Origin") !== SITE) return new Response(null, { status: 403 });
  if (+(request.headers.get("Content-Length") || 0) > MAX_BODY) return new Response(null, { status: 413 });
  const r = parse(await request.text());
  if (!r) return new Response(null, { status: 400 });
  try { await add(env.DB, dayOf(Date.now()), keysOf(r)); } catch { return new Response(null, { status: 503 }); }
  return new Response(null, { status: 204 });
}
