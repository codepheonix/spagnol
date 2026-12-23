import { assertApiRate, authenticateApiToken, callApiTool } from "@sm/core";
import { handle, json } from "@/lib/api";

export const maxDuration = 60;
/** The same tools as /api/mcp, as plain HTTP: POST /api/v1/tools/<name> with the arguments as JSON and the key as a Bearer token. */
export const POST = handle(async (req, ctx) => {
  const c = await authenticateApiToken(req.headers.get("authorization")), { name } = await ctx.params;
  await assertApiRate(c);
  let args: unknown = {}; const text = await req.text(); if (text.length > 100_000) return json({ error: "Request too large.", code: "too_large" }, { status: 413 });
  if (text.trim()) { try { args = JSON.parse(text); } catch { return json({ error: "Not JSON.", code: "bad_json" }, { status: 400 }); } }
  const r = await callApiTool(c, name!, args, (process.env.PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, ""));
  return json(r.result, { status: r.ok ? 200 : r.result.code === "scope_missing" ? 403 : r.result.code === "bad_arguments" ? 422 : 409, headers: { "cache-control": "no-store" } });
});
