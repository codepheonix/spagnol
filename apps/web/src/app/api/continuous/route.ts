import { z } from "zod";
import { saveContinuous } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Saves how the channel runs on its own: what is followed, the mix of levels, the calendar. */
export const PUT = handle(async (req) => { const u = await apiUser(), b = await parseJson(req, z.object({ brandId: z.string().min(1), settings: z.unknown() })); return json({ settings: await saveContinuous(u.id, b.brandId, b.settings) }); });
