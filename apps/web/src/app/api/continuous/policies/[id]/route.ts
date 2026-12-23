import { z } from "zod";
import { hasRecentAuth, savePolicy } from "@sm/core";
import { apiSession, handle, json, parseJson } from "@/lib/api";

/** How far one account may go on its own. Letting it publish without approval needs a recently entered password. */
export const PUT = handle(async (req, ctx) => { const { user, session } = await apiSession(), { id } = await ctx.params, b = await parseJson(req, z.object({ policy: z.unknown() })); const p = await savePolicy(user.id, id!, b.policy, { recentAuth: hasRecentAuth(session) }); return json({ policy: { mode: p.mode, paused: p.paused, maxPerDay: p.maxPerDay, autoCategories: p.autoCategories } }); });
