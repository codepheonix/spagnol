import { listApiCalls, revokeApiToken } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** What was done with this key, newest first. */
export const GET = handle(async (_req, ctx) => { const u = await apiUser(), { id } = await ctx.params; return json({ calls: await listApiCalls(u.id, id!) }); });
/** Revokes the key at once. Revoking needs no password: stopping access must always be easy. */
export const DELETE = handle(async (_req, ctx) => { const u = await apiUser(), { id } = await ctx.params; return json(await revokeApiToken(u.id, id!)); });
