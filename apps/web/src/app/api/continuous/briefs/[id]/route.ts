import { produceBrief } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** Starts the content engine on one researched brief. */
export const POST = handle(async (_req, ctx) => { const u = await apiUser(), { id } = await ctx.params; return json(await produceBrief(u.id, id!)); });
