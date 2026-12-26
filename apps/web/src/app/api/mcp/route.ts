import { AppError, assertApiRate, authenticateApiToken, challengeHeader, mcpAnswer } from "@sm/core";
import { handle, json } from "@/lib/api";

export const maxDuration = 60;
const app = (req: Request) => (process.env.PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
const HEADERS = { "cache-control": "no-store" };

/**
 * Model Context Protocol over HTTP for an outside assistant (Claude). The caller is known only by its key
 * (Authorization: Bearer igr_…), never by a browser session, so the same-origin rule does not apply here.
 * No session is kept: every message is answered on its own.
 */
export const POST = handle(async (req) => {
  let c: Awaited<ReturnType<typeof authenticateApiToken>>;
  // Without a valid key the answer says where the owner can say yes: this is how Claude and ChatGPT open the sign-in.
  try { c = await authenticateApiToken(req.headers.get("authorization")); } catch (e) { if (e instanceof AppError && e.status === 401) return json({ error: e.message, code: e.code }, { status: 401, headers: { ...HEADERS, "www-authenticate": challengeHeader() } }); throw e; }
  if (Number(req.headers.get("content-length") ?? 0) > 100_000) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large." } }, { status: 413, headers: HEADERS });
  let body: unknown; try { body = JSON.parse(await req.text()); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not JSON." } }, { status: 400, headers: HEADERS }); }
  await assertApiRate(c);
  const many = Array.isArray(body), msgs = (many ? body : [body]) as Parameters<typeof mcpAnswer>[1][];
  if (msgs.length > 10) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "At most 10 messages at once." } }, { status: 400, headers: HEADERS });
  const out: object[] = []; for (const m of msgs) { const r = await mcpAnswer(c, m ?? {}, app(req)); if (r) out.push(r); }
  if (!out.length) return new Response(null, { status: 202, headers: HEADERS });
  return json(many ? out : out[0], { headers: HEADERS });
});
/** This server keeps no stream open. */
export const GET = () => new Response(null, { status: 405, headers: { allow: "POST" } });
