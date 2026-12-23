import { apiTokenSchema, createApiToken, listApiTokens } from "@sm/core";
import { apiBrand, apiUser, apiUserRecentAuth, handle, json, parseJson } from "@/lib/api";

/** The keys of the active workspace. The key itself is never returned here. */
export const GET = handle(async (req) => { const u = await apiUser(), b = await apiBrand(u, new URL(req.url).searchParams.get("brandId")); return json({ tokens: await listApiTokens(u.id, b.id) }); });
/** Creates a key. Needs a recently entered password; the key is shown once in the answer and never again. */
export const POST = handle(async (req) => { const u = await apiUserRecentAuth(), r = await createApiToken(u.id, await parseJson(req, apiTokenSchema)); return json(r, { status: 201, headers: { "cache-control": "no-store" } }); });
