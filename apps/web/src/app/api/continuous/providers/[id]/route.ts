import { z } from "zod";
import { runProviderNow } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

export const maxDuration = 300;
/** Runs one discovery provider now and returns what it really said. */
export const POST = handle(async (req, ctx) => { const u = await apiUser(), { id } = await ctx.params, b = await parseJson(req, z.object({ brandId: z.string().min(1) })), r = await runProviderNow(u.id, b.brandId, id!); return json({ status: r.status, found: r.found, added: r.added, error: r.error }); });
