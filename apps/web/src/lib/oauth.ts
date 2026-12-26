import { AppError, OAuthError, assertEnvironment } from "@sm/core";
import { json } from "./api";

/** Form fields or JSON, whichever the assistant sends. Small on purpose. */
export async function readForm(req: Request): Promise<{ fields: Record<string, string | undefined>; json: unknown }> {
  const text = await req.text(); if (text.length > 20_000) throw new OAuthError("invalid_request", "Too large.", 413);
  if ((req.headers.get("content-type") ?? "").includes("json")) { try { const j = JSON.parse(text) as Record<string, unknown>; return { json: j, fields: Object.fromEntries(Object.entries(j ?? {}).filter((e): e is [string, string] => typeof e[1] === "string")) }; } catch { throw new OAuthError("invalid_request", "Not JSON."); } }
  return { json: null, fields: Object.fromEntries(new URLSearchParams(text)) };
}
/** Errors in the words the OAuth standard uses. Nothing internal is said. */
export const oauthAnswer = (fn: (req: Request) => Promise<Response>) => async (req: Request): Promise<Response> => {
  try { await assertEnvironment(); return await fn(req); }
  catch (e) {
    const o = e instanceof OAuthError ? { s: e.status, b: { error: e.error, error_description: e.message } } : e instanceof AppError ? { s: e.status, b: { error: "invalid_request", error_description: e.message } } : { s: 500, b: { error: "server_error" } };
    if (o.s === 500) console.error("[connect]", e);
    return json(o.b, { status: o.s, headers: { "cache-control": "no-store" } });
  }
};
